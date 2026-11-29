"""Pruebas de la interfaz en Chrome, con un simulador de la parte Android (pruebas/simulador.js).
Ejecutar desde la carpeta del proyecto:  python3 pruebas/probar_interfaz.py
No prueban el código Java ni un teléfono real."""
import base64, json, pathlib, re, shutil, tempfile, traceback, io, itertools
from playwright.sync_api import sync_playwright
from PIL import Image

RAIZ = pathlib.Path(__file__).resolve().parent.parent
URL = (RAIZ / "app/src/main/assets/www/index.html").as_uri()
SAL = RAIZ / "pruebas/salida"; SAL.mkdir(exist_ok=True)
resultados, errores = [], []

def prueba(nombre):
    def deco(f):
        try:
            f(); resultados.append(("OK", nombre))
        except Exception as ex:
            lineas = [m.lineno for m in traceback.extract_tb(ex.__traceback__) if m.filename == __file__]
            resultados.append(("FALLA", f"{nombre} :: {(str(ex).splitlines() or [repr(ex)])[0]} (líneas {lineas})"))
            try:                                                 # que un fallo no arrastre a las siguientes
                pg.screenshot(path=str(SAL / f"falla_{len(resultados)}.png"))
                pg.evaluate("Datos.fijarAjuste('borrador',null)"); pg.reload()
            except Exception: pass
        return f
    return deco

def igual(a, b, m=""):
    assert a == b, f"{m} esperado {b!r}, obtenido {a!r}"

perfil = tempfile.mkdtemp()
with sync_playwright() as p:
    def abrir(w=360, h=780):
        c = p.chromium.launch_persistent_context(perfil, channel="chrome", headless=True,
            viewport={"width": w, "height": h}, device_scale_factor=2, has_touch=True,
            args=["--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required"])
        c.add_init_script(path=str(RAIZ / "pruebas/simulador.js"))
        pg = c.pages[0] if c.pages else c.new_page()
        pg.on("pageerror", lambda e: errores.append(str(e) + " | " + (e.stack or "")[:600]))
        pg.on("console", lambda m: m.type == "error" and errores.append(m.text))
        pg.set_default_timeout(5000)
        pg.goto(URL)
        return c, pg

    ctx, pg = abrir()
    def esperar(js, ms=5000):
        # La aplicación prohíbe eval (CSP), así que se consulta periódicamente.
        for _ in range(ms // 50):
            if pg.evaluate(js): return
            pg.wait_for_timeout(50)
        raise AssertionError("no se cumplió: " + js)
    boton = lambda t: pg.get_by_role("button", name=t, exact=True)
    ventana = lambda: pg.locator(".capa").last
    registros = lambda: pg.evaluate("[...Datos.registros.values()]")
    foto = lambda n: pg.screenshot(path=str(SAL / (n + ".png")))
    # «Atrás» se prueba ejecutando exactamente la expresión que usa MainActivity.onBackPressed.
    JAVA = (RAIZ / "app/src/main/java/com/mirepertorio/trompeta/MainActivity.java").read_text()
    EXPR_ATRAS = re.search(r'onBackPressed\(\) \{.*?evaluateJavascript\("([^"]+)"', JAVA, re.S).group(1)
    def atras(): return pg.evaluate(EXPR_ATRAS)
    def piston(i, dentro="#app .tarjeta-posiciones"):
        pg.locator(dentro).locator(".toque").nth(i).click()
    def agregar(*ps):
        for i in ps: piston(i - 1)
        boton("+ Agregar posición").click()
    def abrir_pos(i): pg.locator("#app .cuadricula .posicion").nth(i).click()
    def listo(): ventana().get_by_role("button", name="Listo", exact=True).click()
    def rango(loc, v): loc.evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}", v)
    def color(hexa):
        ventana().locator(".hex").fill(hexa); ventana().get_by_role("button", name="Aceptar").click()

    @prueba("Primera apertura: título, tres categorías exactas, buscador, botón y mensaje, sin tarjetas")
    def _():
        igual(pg.locator(".barra h1").inner_text(), "Mi Repertorio de Trompeta")
        igual(pg.locator(".pestanas button").all_inner_texts(), ["Himnos", "Alabanzas", "Otros"])
        igual(pg.locator(".registro").count(), 0)
        assert "Todavía no hay registros guardados" in pg.locator(".vacio").inner_text()
        assert boton("+ Añadir Himno").is_visible() and pg.locator(".buscador").is_visible()
        h1 = pg.locator(".barra h1").bounding_box(); assert h1["height"] < 30, "el título ocupa dos líneas"
        foto("01_inicio_vacio")

    @prueba("1. Crear registro: título obligatorio y opcionales vacíos")
    def _():
        boton("+ Añadir Himno").click()
        boton("Guardar").click()
        igual(len(registros()), 0)
        assert pg.locator(".titulo-registro.invalido").count() == 1
        pg.locator(".titulo-registro").fill("N° 175 un poco, poquito de tiempo")
        boton("Guardar").click()
        r = registros(); igual(len(r), 1)
        igual((r[0]["audio"], r[0]["video"], r[0]["enlace"], r[0]["apuntes"], r[0]["posiciones"]), (None, None, "", "", []))

    @prueba("2. Editar título y guardar")
    def _():
        boton("Editar").click(); pg.locator(".titulo-registro").fill("N° 175 Un poco, poquito de tiempo"); boton("Guardar").click()
        igual(pg.locator(".cabecera-registro h2").inner_text(), "N° 175 Un poco, poquito de tiempo")
        igual(pg.locator(".barra h1").inner_text(), "Himno")

    @prueba("3-4. Agregar 12 posiciones tocando los tres pistones (incluida una sin ninguno)")
    def _():
        boton("Editar").click()
        combos = [(2,), (1,), (1,), (2,), (1,2), (1,2), (2,), (), (1,2,3), (3,), (1,3), (2,3)]
        for c in combos: agregar(*c)
        pg.wait_for_timeout(50)
        igual(pg.locator("#app .cuadricula .posicion").count(), 12)
        abrir_pos(0); piston(0, ".capa"); piston(0, ".capa"); piston(2, ".capa"); listo()
        boton("Guardar").click()
        got = [[i+1 for i in range(3) if q["p"][i]] for q in registros()[0]["posiciones"]]
        igual(got, [[2,3]] + [list(c) for c in combos[1:]])

    @prueba("Sin flecha ni repetición no se muestra ni reserva nada; no hay número duplicado")
    def _():
        s = pg.locator(".cuadricula svg").first
        textos = s.locator("text").all_inner_texts() if False else s.evaluate("s=>[...s.querySelectorAll('text')].map(t=>t.textContent)")
        igual(textos, ["0", "2", "3"], "textos del dibujo")
        igual(pg.locator(".cuadricula [data-parte=flecha]").count(), 0)
        igual(s.get_attribute("viewBox"), "0 0 136 147")
        cuerpo = pg.locator("#app").inner_text()
        for t in ["Ninguna", "Sin flecha", "Sin repetición"]: assert t not in cuerpo, t
        foto("02_detalle")

    @prueba("5. Cambiar el orden (antes, después y mover a un lugar)")
    def _():
        boton("Editar").click()
        orig = pg.evaluate("document.querySelectorAll('#app .posicion').length")
        abrir_pos(0); ventana().get_by_role("button", name="Después ▶").click(); listo()
        pg.wait_for_timeout(400)
        ids = lambda: pg.evaluate("Datos.ajuste('borrador').registro.posiciones.map(p=>p.id)")
        base_ = [q["id"] for q in registros()[0]["posiciones"]]
        igual(ids()[:2], [base_[1], base_[0]])
        abrir_pos(1); ventana().get_by_role("button", name="◀ Antes").click(); listo(); igual(ids(), base_)
        abrir_pos(0); ventana().locator(".mover-a").select_option("11"); listo(); igual(ids(), base_[1:] + base_[:1])
        abrir_pos(11); ventana().locator(".mover-a").select_option("0"); listo(); igual(ids(), base_)

    @prueba("Cancelar en el editor de posición revierte los cambios; eliminar posición funciona")
    def _():
        abrir_pos(2); ventana().locator(".sel-rep").select_option("5"); ventana().get_by_role("button", name="Cancelar").click()
        igual(pg.evaluate("Datos.ajuste('borrador').registro.posiciones[2].rep"), None)
        agregar(1); igual(pg.locator("#app .cuadricula .posicion").count(), 13)
        abrir_pos(12); ventana().get_by_role("button", name="Eliminar posición").click(); ventana().get_by_role("button", name="Eliminar", exact=True).click()
        igual(pg.locator("#app .cuadricula .posicion").count(), 12)

    @prueba("6-8, 12. Flechas: tres diseños, dos direcciones, color, tamaño y eliminación")
    def _():
        abrir_pos(0)
        igual(ventana().locator(".sel-flecha option").all_inner_texts(), ["Ninguna", "Flecha hacia arriba", "Flecha hacia abajo"])
        igual(ventana().locator(".disenos").count(), 0)
        ventana().locator(".sel-flecha").select_option("arriba")
        trazos = []
        for d, nombre in enumerate(["Sólida", "Fina", "Doble"]):
            ventana().get_by_role("radio", name=nombre).click()
            trazos.append(ventana().locator(".previa [data-parte=flecha]").get_attribute("d"))
        igual(len(set(trazos)), 3)
        arriba = ventana().locator(".previa [data-parte=flecha]").get_attribute("transform")
        ventana().locator(".sel-flecha").select_option("abajo")
        assert ventana().locator(".previa [data-parte=flecha]").get_attribute("transform") != arriba
        ventana().get_by_role("button", name="Color de la flecha").click(); color("#C0392B")
        igual(ventana().locator(".previa [data-parte=flecha]").get_attribute("stroke"), "#C0392B")
        rango(ventana().get_by_label("Tamaño de la flecha"), 140)
        assert "scale(1.4" in ventana().locator(".previa [data-parte=flecha]").get_attribute("transform")
        listo()
        abrir_pos(1); ventana().locator(".sel-flecha").select_option("arriba"); ventana().locator(".sel-flecha").select_option("")
        igual(ventana().locator("[data-parte=flecha]").count(), 0); igual(ventana().locator(".disenos").count(), 0); listo()
        f = pg.evaluate("Datos.ajuste('borrador').registro.posiciones.map(p=>p.flecha)")
        igual(f[0], {"dir": "abajo", "diseno": 3, "color": "#C0392B", "tam": 1.4}); igual(f[1], None)

    @prueba("9-10, 12. Repeticiones: X2–X10, color, tamaño independiente y eliminación")
    def _():
        abrir_pos(0)
        igual(ventana().locator(".sel-rep option").all_inner_texts(), ["Ninguna"] + [f"X{i}" for i in range(2, 11)])
        ventana().locator(".sel-rep").select_option("10")
        ventana().get_by_role("button", name="Color de la repetición").click(); color("#2980B9")
        rango(ventana().get_by_label("Tamaño de la repetición"), 140)
        t = ventana().locator(".previa text", has_text="X10")
        igual(t.get_attribute("fill"), "#2980B9"); igual(round(float(t.get_attribute("font-size")), 1), 36.4)
        # Ni superposición ni recorte con ambos elementos al máximo
        cajas = ventana().locator(".previa svg").evaluate("""s=>{const f=s.querySelector('[data-parte=flecha]');const r=[...s.querySelectorAll('text')].find(t=>t.textContent=='X10');
           const pist=[...s.querySelectorAll('rect')];const b=e=>e.getBoundingClientRect().toJSON();return {f:b(f),r:b(r),s:b(s),p:Math.max(...pist.map(e=>b(e).right))}}""")
        f, r, s = cajas["f"], cajas["r"], cajas["s"]
        assert f["bottom"] <= r["top"], "flecha y repetición se superponen"
        for c in (f, r):
            assert c["left"] >= cajas["p"] and c["right"] <= s["right"] + .5 and c["top"] >= s["top"] - .5 and c["bottom"] <= s["bottom"] + .5, c
        assert f["top"] < s["top"] + s["height"]/2 < r["bottom"]
        foto("03_editor_posicion"); listo()
        abrir_pos(2); ventana().locator(".sel-rep").select_option("2"); rango(ventana().get_by_label("Tamaño de la repetición"), 70); listo()
        abrir_pos(3); ventana().locator(".sel-rep").select_option("4"); ventana().locator(".sel-rep").select_option(""); listo()
        abrir_pos(4); ventana().locator(".sel-flecha").select_option("arriba"); listo()
        reps = pg.evaluate("Datos.ajuste('borrador').registro.posiciones.map(p=>p.rep)")
        igual(reps[0], {"n": 10, "color": "#2980B9", "tam": 1.4}); igual(reps[2], {"n": 2, "color": None, "tam": 0.7}); igual(reps[3], None)

    @prueba("11. Colores de pistones: por canción y globales, predeterminado, sin cambiar estados")
    def _():
        estados = lambda: pg.evaluate("Datos.ajuste('borrador').registro.posiciones.map(p=>p.p)")
        antes = estados()
        boton("Colores de los pistones").click()
        for nombre, c in [("Pistones levantados", "#27AE60"), ("Pistones presionados", "#8E44AD"), ("Contornos", "#000000"), ("Detalles internos", "#E67E22")]:
            ventana().get_by_role("button", name=nombre).click(); color(c)
        igual(pg.evaluate("Datos.ajuste('pistones')"), {"levantado": "#27AE60", "presionado": "#8E44AD", "contorno": "#000000", "detalle": "#E67E22", "circulo": None})
        assert "#000000" in pg.locator("#app .cuadricula svg").first.inner_html()
        ventana().get_by_role("button", name="Color predeterminado").click()
        igual(set(pg.evaluate("Datos.ajuste('pistones')").values()), {None})
        ventana().get_by_role("radio", name="Solo esta canción").click()
        ventana().get_by_role("button", name="Pistones presionados").click(); color("#C0392B")
        listo()
        igual(pg.evaluate("Datos.ajuste('borrador').registro.coloresPistones.presionado"), "#C0392B")
        igual(pg.evaluate("Datos.ajuste('pistones').presionado"), None)
        igual(estados(), antes)

    @prueba("13. Audio (interfaz): grabar, detener, reproducir, pausar, repetir, eliminar y volver a grabar")
    def _():
        boton("● Grabar audio").click(); boton("■ Detener grabación").wait_for()
        boton("Guardar").click(); assert pg.locator("#app[data-pantalla=editor]").count() == 1
        igual(atras(), True); assert pg.locator("#app[data-pantalla=editor]").count() == 1
        boton("■ Detener grabación").click(); pg.locator("audio").wait_for(state="attached")
        esperar("document.querySelector('audio').readyState>=1")
        boton("Reproducir").click(); esperar("document.querySelector('audio').currentTime>0.3")
        boton("Pausar").click(); assert pg.evaluate("document.querySelector('audio').paused")
        pg.get_by_label("Repetir", exact=True).check(); assert pg.evaluate("document.querySelector('audio').loop")
        rango(pg.get_by_label("Progreso del audio"), 500); assert 1.5 < pg.evaluate("document.querySelector('audio').currentTime") < 2.5
        assert "/ 0:04" in pg.locator(".reloj").inner_text()
        a1 = pg.evaluate("Datos.ajuste('borrador').registro.audio.archivo")
        boton("Eliminar grabación").click(); ventana().get_by_role("button", name="Eliminar", exact=True).click()
        igual(pg.evaluate("Datos.ajuste('borrador').registro.audio"), None); igual(pg.evaluate("a=>Android.urlMedio(a)", a1), "")
        boton("● Grabar audio").click(); boton("■ Detener grabación").click()
        boton("Volver a grabar").first.click(); ventana().get_by_role("button", name="Volver a grabar").click(); boton("■ Detener grabación").click()
        pg.locator("audio").wait_for(state="attached")

    @prueba("14. Video (interfaz): recibir grabación, reproducir, eliminar y volver a grabar")
    def _():
        boton("● Grabar video").click(); pg.locator("video").wait_for()
        esperar("document.querySelector('video').readyState>=2")
        boton("▶ Reproducir video").click(); esperar("document.querySelector('video').currentTime>0.3"); boton("❚❚ Pausar video").click()
        boton("Eliminar video").click(); ventana().get_by_role("button", name="Eliminar", exact=True).click(); igual(pg.locator("video").count(), 0)
        boton("● Grabar video").click(); pg.locator("video").wait_for()

    @prueba("15-16. Enlace (validación y apertura) y apuntes")
    def _():
        pg.locator(".enlace-campo").fill("javascript:alert(1)"); boton("Guardar").click(); assert pg.locator(".enlace-campo.invalido").count() == 1
        pg.locator(".enlace-campo").fill("youtu.be/abc123")
        pg.locator(".apuntes-campo").fill("Entrada suave.\nRitmo <b>lento</b> en el coro.")
        boton("Guardar").click()
        boton("Abrir enlace").click()
        igual([c for c in pg.evaluate("__llamadas") if c[0] == "abrirEnlace"][-1][1], "https://youtu.be/abc123")
        igual(pg.locator(".apuntes").inner_text(), "Entrada suave.\nRitmo <b>lento</b> en el coro.")
        boton("Editar").click(); pg.locator(".apuntes-campo").fill("Apuntes editados."); boton("Guardar").click()
        igual(pg.locator(".apuntes").inner_text(), "Apuntes editados.")

    @prueba("Orden de la información en el detalle y marca de posición actual")
    def _():
        igual(pg.locator("#app .contenido h2").all_inner_texts(),
              ["N° 175 Un poco, poquito de tiempo", "Audio grabado", "Enlace al video de la canción", "Posiciones (12)", "Video grabado", "Apuntes"])
        pg.locator(".posicion").nth(4).click(); assert "marcada" in pg.locator(".posicion").nth(4).get_attribute("class")
        foto("04_detalle_completo")
        pg.locator(".tarjeta", has_text="Posiciones (12)").scroll_into_view_if_needed(); foto("05_posiciones")

    @prueba("Categorías separadas y búsqueda limitada a la categoría (sin acentos)")
    def _():
        atras()
        for cat, titulo in [("Alabanzas", "Cuán grande es Él"), ("Otros", "Escala de práctica")]:
            boton("+ Añadir Himno").click(); pg.get_by_role("radio", name=cat).click(); pg.locator(".titulo-registro").fill(titulo); boton("Guardar").click(); atras()
        for cat, esperado in [("Himnos", ["N° 175 Un poco, poquito de tiempo"]), ("Alabanzas", ["Cuán grande es Él"]), ("Otros", ["Escala de práctica"])]:
            pg.get_by_role("tab", name=cat).click(); igual(pg.locator(".registro-titulo").all_inner_texts(), esperado)
        pg.get_by_role("tab", name="Himnos").click(); pg.locator(".buscador").fill("cuan"); igual(pg.locator(".registro").count(), 0)
        pg.get_by_role("tab", name="Alabanzas").click(); pg.locator(".buscador").fill("cuan"); igual(pg.locator(".registro").count(), 1)
        pg.locator(".buscador").fill("poquito"); igual(pg.locator(".registro").count(), 0); pg.locator(".buscador").fill("")
        pg.get_by_role("tab", name="Himnos").click(); pg.locator(".buscador").fill("")
        t = pg.locator(".registro").inner_text(); assert "Con audio" in t and "12 posiciones" in t and "Creado el" in t, t
        foto("06_lista")

    def presentar():
        pg.get_by_role("tab", name="Himnos").click(); pg.locator(".registro").first.click(); boton("Presentar").click(); pg.locator(".celda").first.wait_for()
    def orden_columnas():
        c = pg.evaluate("[...document.querySelectorAll('.celda')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),r.right,r.bottom]})")
        claves = [(x, y) for x, y, *_ in c]
        assert claves == sorted(claves), "no sigue orden arriba→abajo, izquierda→derecha"
        esc = pg.locator(".escenario").bounding_box()
        assert all(b <= esc["y"] + esc["height"] + 1 for *_, b in c), "hay celdas fuera por abajo"
        assert abs(c[0][0] - esc["x"]) < 2 and abs(c[0][1] - esc["y"]) < 2, "no empieza arriba a la izquierda"
        assert pg.evaluate("(()=>{const z=document.querySelector('.escenario');return z.scrollHeight<=z.clientHeight+1})()")

    @prueba("17. Presentar: pantalla completa, sin edición, columnas de arriba abajo en vertical y horizontal")
    def _():
        presentar(); pg.wait_for_timeout(150)
        igual([c for c in pg.evaluate("__llamadas") if c[0] == "pantallaCompleta"][-1][1], True)
        t = pg.locator("#app").inner_text(); assert "Editar" not in t and "Eliminar" not in t
        orden_columnas(); foto("07_presentar")
        for w, h in [(780, 360), (320, 568), (800, 1280)]:
            pg.set_viewport_size({"width": w, "height": h}); pg.wait_for_timeout(250); orden_columnas()
            if w == 780: foto("08_presentar_horizontal")
        pg.set_viewport_size({"width": 360, "height": 780}); pg.wait_for_timeout(200)

    ELEMENTOS = ["numero", "pistones", "numeros", "flechas"]
    NOMBRES = ["Número de orden", "Dibujo de los pistones", "Números de los pistones", "Flechas de movimiento"]
    def menu(item):
        boton("Opciones").click(); pg.get_by_role("menuitem", name=item).click()
    def ver(**valores):
        menu("Visualización")
        for k, v in valores.items():
            b = ventana().locator(f"[data-elemento={k}]")
            if (b.get_attribute("aria-checked") == "true") != v: b.click()
        ventana().get_by_role("button", name="Cerrar", exact=True).click()
    def lectura(nombre):
        menu("Orden de lectura"); ventana().get_by_role("radio", name=nombre).click(); pg.wait_for_timeout(80)
    COL, FIL = "Vertical por columnas", "Horizontal por filas"
    def cajas(): return pg.evaluate("[...document.querySelectorAll('.celda')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]})")
    def orden_filas():
        c = cajas()
        claves = [(y, x) for x, y, *_ in c]
        assert claves == sorted(claves), "no sigue orden izquierda→derecha, arriba→abajo"
        esc = pg.locator(".escenario").bounding_box()
        assert abs(c[0][0] - esc["x"]) < 2 and abs(c[0][1] - esc["y"]) < 2, "no empieza arriba a la izquierda"
        assert all(x + w <= esc["x"] + esc["width"] + 1 for x, y, w, h in c), "hay celdas fuera por la derecha"
        assert pg.evaluate("(()=>{const z=document.querySelector('.escenario');return z.scrollWidth<=z.clientWidth+1})()"), "hay desplazamiento horizontal"
    def alineadas():
        malas = pg.evaluate("""[...document.querySelectorAll('.celda')].filter(c=>Math.abs(c.querySelector('svg').getBoundingClientRect().x-c.getBoundingClientRect().x)>1).length""")
        igual(malas, 0, "celdas no pegadas a la izquierda:")
        # En una misma columna, el primer elemento de los pistones empieza siempre en la misma x.
        xs = pg.evaluate("""(()=>{const g={};document.querySelectorAll('.celda').forEach(c=>{const e=c.querySelector('rect,[data-parte=circulo],[data-parte=numero]');if(!e)return;
          const k=Math.round(c.getBoundingClientRect().x);(g[k]=g[k]||new Set()).add(Math.round((e.matches('rect')?e:c.querySelector('[data-parte=numero]')).getBoundingClientRect().x))});return Object.values(g).map(s=>[...s])})()""")
        assert all(max(v) - min(v) <= 7 for v in xs), xs

    @prueba("16.3 Visualización: ventana cuadrada, 4 interruptores con ejemplo, sin interruptor para repeticiones")
    def _():
        menu("Visualización")
        caja = pg.locator(".cuadrada .ventana").bounding_box()
        assert abs(caja["width"] - caja["height"]) < 2 and abs(caja["x"] + caja["width"]/2 - 180) < 2, caja
        s = ventana().get_by_role("switch"); igual(s.count(), 4)
        igual([s.nth(i).get_attribute("aria-label") for i in range(4)], NOMBRES)
        igual([s.nth(i).get_attribute("aria-checked") for i in range(4)], ["true"] * 4)
        igual(ventana().locator(".ejemplo").count(), 4)
        igual(ventana().locator(".ej-orden").inner_text(), "1"); igual(ventana().locator(".ej-numeros").inner_text(), "0 0 0")
        igual(ventana().locator(".ejemplo .icono-flecha").count(), 2)
        def sin_cortes(): assert pg.evaluate("(()=>{const e=document.querySelector('.cuadrada .ventana-cuerpo');return e.scrollHeight<=e.clientHeight+1&&[...e.querySelectorAll('button')].every(b=>b.scrollHeight<=b.clientHeight+1)})()"), "contenido cortado"
        sin_cortes(); foto("09_visualizacion")
        pg.set_viewport_size({"width": 320, "height": 568}); pg.wait_for_timeout(150); sin_cortes(); foto("09b_visualizacion_320")
        pg.set_viewport_size({"width": 780, "height": 360}); pg.wait_for_timeout(150); sin_cortes()
        pg.set_viewport_size({"width": 360, "height": 780}); pg.wait_for_timeout(150)
        for i in range(4): s.nth(i).click()
        igual([s.nth(i).get_attribute("aria-checked") for i in range(4)], ["false"] * 4)
        ventana().get_by_role("button", name="Restablecer visualización").click()
        igual([s.nth(i).get_attribute("aria-checked") for i in range(4)], ["true"] * 4)
        ventana().get_by_role("button", name="Cerrar", exact=True).click()

    @prueba("16.3 Las 16 combinaciones en ambos órdenes: X2–X10 siempre visibles, números 0 y círculos, sin tocar datos")
    def _():
        antes = registros()
        pos = [r for r in antes if len(r["posiciones"]) == 12][0]["posiciones"]
        for orden, comprobar_orden in ((COL, orden_columnas), (FIL, orden_filas)):
            lectura(orden)
            for combo in itertools.product([True, False], repeat=4):
                v = dict(zip(ELEMENTOS, combo)); ver(**v); pg.wait_for_timeout(60)
                datos = pg.evaluate("""[...document.querySelectorAll('.celda')].map(e=>{const q=s=>[...e.querySelectorAll(s)];
                    return {orden:q('[data-parte=orden]').map(t=>t.textContent), numeros:q('[data-parte=numero]').map(t=>t.textContent),
                    circulos:q('[data-parte=circulo]').length, flecha:q('[data-parte=flecha]').length, dibujo:q('rect').length>0,
                    reps:q('text').map(t=>t.textContent).filter(t=>/^X[0-9]+$/.test(t)),
                    xy:q('[data-parte=numero]').map(t=>[+t.getAttribute('x'),+t.getAttribute('y')])}})""")
                igual(len(datos), 12)
                for i, (d, p) in enumerate(zip(datos, pos)):
                    m = f"{orden} {v} posición {i+1}:"
                    igual(d["orden"], [str(i+1)] if v["numero"] else [], m)
                    igual(d["numeros"], [str(k+1) if on else "0" for k, on in enumerate(p["p"])] if v["numeros"] else [], m)
                    igual(d["circulos"], sum(p["p"]) if v["numeros"] else 0, m)
                    igual(d["dibujo"], v["pistones"], m)
                    igual(d["flecha"], 1 if v["flechas"] and p["flecha"] else 0, m)
                    igual(d["reps"], [f"X{p['rep']['n']}"] if p["rep"] else [], m)
                    if v["numeros"]:  # siempre de izquierda a derecha y en una sola fila
                        assert d["xy"][0][0] < d["xy"][1][0] < d["xy"][2][0] and len({y for _, y in d["xy"]}) == 1, d["xy"]
                comprobar_orden(); alineadas()
                # Nada se corta ni se superpone dentro de cada posición
                mal = pg.evaluate("""[...document.querySelectorAll('.celda svg')].filter(s=>{const R=s.getBoundingClientRect();
                    const q=[...s.querySelectorAll('[data-parte=flecha],text')].map(e=>({t:e.textContent,p:e.getAttribute('data-parte'),r:e.getBoundingClientRect()}));
                    const fuera=q.some(a=>a.r.left<R.left-1||a.r.right>R.right+1);
                    const f=q.find(a=>a.p==='flecha'), x=q.find(a=>/^X/.test(a.t));
                    const n=q.filter(a=>a.p==='numero');
                    const choca=(a,b)=>a.r.left<b.r.right-1&&b.r.left<a.r.right-1&&a.r.top<b.r.bottom-3&&b.r.top<a.r.bottom-3;
                    return fuera||(f&&x&&f.r.bottom>x.r.top+x.r.height*.3)||(x&&n.some(k=>choca(k,x)))||(f&&n.some(k=>choca(k,f)))}).length""")
                igual(mal, 0, f"{orden} {v} elementos cortados o superpuestos:")
                clave = "".join("1" if x else "0" for x in combo)
                if clave in ("1111","1011","0011","0111","1010","1001","0000","0100") : foto(f"20_{'col' if orden==COL else 'fil'}_{clave}")
        igual(registros(), antes, "los datos cambiaron")
        menu("Visualización"); ventana().get_by_role("button", name="Restablecer visualización").click(); ventana().get_by_role("button", name="Cerrar", exact=True).click()
        lectura(COL)

    @prueba("16.4 Orden de lectura: columnas por defecto, filas, zoom, giro de pantalla y preferencia guardada")
    def _():
        antes = registros()
        menu("Orden de lectura")
        igual(ventana().get_by_role("radio").count(), 2)
        igual(ventana().get_by_role("radio", name=COL).get_attribute("aria-checked"), "true"); foto("21_orden_lectura")
        igual(ventana().locator(".mini-orden").nth(0).locator("i").all_inner_texts(), list("147258369"))
        ventana().get_by_role("radio", name=FIL).click(); pg.wait_for_timeout(80)
        igual(pg.evaluate("Datos.ajuste('presentar').orden"), "filas")
        for w, h in [(360, 780), (780, 360), (320, 568), (800, 1280)]:
            pg.set_viewport_size({"width": w, "height": h}); pg.wait_for_timeout(250); orden_filas(); alineadas()
        pg.set_viewport_size({"width": 360, "height": 780}); pg.wait_for_timeout(200)
        menu("Zoom"); z = pg.get_by_label("Zoom", exact=True)
        rango(z, 50); orden_filas()
        assert pg.evaluate("(()=>{const z=document.querySelector('.escenario');return z.scrollHeight>z.clientHeight})()")
        pg.evaluate("document.querySelector('.escenario').scrollTop=1e6")
        u = pg.locator(".celda").last.bounding_box(); assert u["y"] + u["height"] <= 781
        pg.evaluate("document.querySelector('.escenario').scrollTop=0"); rango(z, -50); orden_filas(); rango(z, 0); boton("Cerrar zoom").click()
        lectura(COL); orden_columnas(); alineadas()
        igual(registros(), antes)

    @prueba("16.3 La elección de visualización de la versión anterior se conserva al actualizar")
    def _():
        previo = pg.evaluate("Datos.ajustes.presentar")
        atras()
        for vista, esperado in {1: [1,1,1,1], 2: [1,0,1,1], 3: [1,0,1,0], 4: [0,1,1,1], 5: [0,1,1,0]}.items():
            pg.evaluate("v=>Datos.fijarAjuste('presentar',{vista:v,zoom:0})", vista)
            boton("Presentar").click(); menu("Visualización")
            igual([1 if ventana().get_by_role("switch").nth(i).get_attribute("aria-checked") == "true" else 0 for i in range(4)], esperado, f"vista {vista}")
            ventana().get_by_role("button", name="Cerrar", exact=True).click(); atras()
        pg.evaluate("t=>{Datos.ajustes.presentar=t;Android.guardarAjuste('presentar',t)}", previo)
        boton("Presentar").click(); pg.locator(".celda").first.wait_for()

    @prueba("19. Zoom en columnas: centro = normal, amplía y reduce al instante; solo desplazamiento horizontal")
    def _():
        menu("Zoom")
        z = pg.get_by_label("Zoom", exact=True); esc = lambda: float(pg.locator(".escenario").get_attribute("data-escala"))
        igual(z.input_value(), "0"); medio = esc()
        rango(z, -50); menor = esc(); orden_columnas()
        rango(z, 50); mayor = esc(); orden_columnas()
        assert menor < medio < mayor, (menor, medio, mayor)
        assert pg.evaluate("(()=>{const z=document.querySelector('.escenario');return z.scrollWidth>z.clientWidth})()")
        pg.evaluate("document.querySelector('.escenario').scrollLeft=1e6")
        u = pg.locator(".celda").last.bounding_box(); assert u["x"] + u["width"] <= 361
        igual(pg.evaluate("Datos.ajuste('presentar').zoom"), 50); foto("11_zoom_max")
        rango(z, 0); boton("Cerrar zoom").click()

    @prueba("20. Metrónomo: activar, BPM, iniciar, pulso estable, detener y desactivar")
    def _():
        boton("Opciones").click(); pg.get_by_role("menuitem", name="Activar metrónomo").click()
        b = pg.get_by_label("Tempo en BPM"); igual(b.input_value(), "90")
        boton("Subir 5 BPM").click(); boton("Bajar 1 BPM").click(); igual(b.input_value(), "94")
        b.fill("999"); b.dispatch_event("change"); igual(b.input_value(), "240")
        b.fill("120"); b.dispatch_event("change")
        pg.wait_for_timeout(150); pg.evaluate("document.querySelector('.escenario').scrollLeft=0"); orden_columnas()
        boton("Iniciar").click(); pg.evaluate("Metronomo.estado.pulsos=0"); pg.wait_for_timeout(3000)
        n = pg.evaluate("Metronomo.estado.pulsos"); assert 5 <= n <= 8, f"pulsos en 3 s a 120 BPM: {n}"
        foto("12_metronomo")
        pg.get_by_role("button", name="Detener", exact=True).click(); m = pg.evaluate("Metronomo.estado.pulsos"); pg.wait_for_timeout(800); igual(pg.evaluate("Metronomo.estado.pulsos"), m)
        boton("Iniciar").click(); pg.evaluate("onNativo({tipo:'pausaApp'})"); assert not pg.evaluate("Metronomo.sonando()")
        boton("Iniciar").click(); boton("Opciones").click(); pg.get_by_role("menuitem", name="Desactivar metrónomo").click()
        assert not pg.evaluate("Metronomo.sonando()") and pg.locator(".metronomo").is_hidden()
        igual(pg.evaluate("Datos.ajuste('metronomo')"), {"bpm": 120, "activo": False})
        atras(); igual([c for c in pg.evaluate("__llamadas") if c[0] == "pantallaCompleta"][-1][1], False)

    @prueba("21. Imagen para compartir: PNG válido, guardar y compartir")
    def _():
        boton("Compartir").click(); pg.locator(".vista-imagen img").wait_for()
        boton("Guardar en galería").click(); png = base64.b64decode(pg.evaluate("__imagen"))
        im = Image.open(io.BytesIO(png)); igual(im.format, "PNG"); assert im.width >= 1000
        (SAL / "13_imagen_compartida.png").write_bytes(png)
        pg.evaluate("window.__imagen=null"); pg.locator(".enviar").click(); assert pg.evaluate("__imagen.length>1000")
        foto("14_compartir"); atras()

    @prueba("21b. Imagen con 1, 40 y 600 posiciones: se adapta y no corta elementos")
    def _():
        for n in (1, 40, 600):
            r = pg.evaluate("""n=>{const base=[...Datos.registros.values()].find(r=>r.posiciones.length);
              const r=normalizarRegistro({id:'x',titulo:'Un título muy largo para comprobar el ajuste de líneas en la imagen compartida del repertorio',
              posiciones:Array.from({length:n},(_,i)=>Object.assign({},base.posiciones[i%12],{id:'q'+i}))});
              const g=Compartir.generar(r);return {w:g.lienzo.width,h:g.lienzo.height,c:g.columnas,f:g.filas,url:g.lienzo.toDataURL()}}""", n)
            assert r["c"] * r["f"] >= n and r["w"] * r["h"] <= 14.2e6 and max(r["w"], r["h"]) <= 8000, {k: r[k] for k in "whcf"}
            (SAL / f"imagen_{n}.png").write_bytes(base64.b64decode(r["url"].split(",")[1]))

    @prueba("22. Temas: oscuro, personalizado con 11 colores, restablecer y predeterminado exacto")
    def _():
        atras()
        css = lambda v: pg.evaluate("v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim().toUpperCase()", v)
        def exacto(): igual([css("--encabezado"), css("--fondo"), css("--primario"), css("--tarjeta")], ["#14293E", "#F3F2EE", "#E5BD66", "#FFFFFF"])
        exacto(); boton("Personalizar apariencia").click()
        igual(pg.locator(".modo b").all_inner_texts(), ["Tema predeterminado", "Tema oscuro", "Tema personalizado"])
        foto("15_apariencia")
        pg.get_by_role("radio", name="Tema oscuro").click(); assert css("--fondo") != "#F3F2EE"
        atras(); foto("16_oscuro_lista"); pg.locator(".registro").first.click(); foto("17_oscuro_detalle"); atras()
        boton("Personalizar apariencia").click(); pg.get_by_role("radio", name="Tema personalizado").click()
        igual(pg.locator(".tarjeta", has_text="Colores del tema").locator(".campo-color").count(), 11)
        variables = ["--fondo","--tarjeta","--encabezado","--primario","--secundario","--titulos","--textos","--bordes","--indicadores","--menus","--seleccion"]
        for i, v in enumerate(variables):
            pg.locator(".tarjeta", has_text="Colores del tema").locator(".campo-color").nth(i).click(); color(f"#1234{i+16:02X}"); igual(css(v), f"#1234{i+16:02X}")
        boton("Restablecer colores predeterminados").click(); ventana().get_by_role("button", name="Restablecer").click(); exacto()
        pg.locator(".tarjeta", has_text="Colores del tema").locator(".campo-color").nth(0).click(); color("#DDEEFF")

    @prueba("Respaldo (interfaz): exportar, borrar, combinar sin pérdida y reemplazar")
    def _():
        todos = registros()
        boton("Crear copia de seguridad").click()
        pg.evaluate("[...Datos.registros.keys()].forEach(i=>Datos.borrar(i))"); igual(len(registros()), 0)
        boton("Restaurar una copia").click(); ventana().get_by_role("button", name="Combinar").click(); esperar("Datos.registros.size===3")
        k = lambda l: sorted((r["id"], r["titulo"], json.dumps(r["posiciones"], sort_keys=True)) for r in l)
        igual(k(registros()), k(todos))
        pg.evaluate("(()=>{const r=copiar([...Datos.registros.values()][0]);r.titulo='MÁS NUEVO';r.modificado=Date.now()+1000;Datos.guardar(r);Datos.guardar(normalizarRegistro({id:'extra',titulo:'Extra'}))})()")
        boton("Personalizar apariencia").click(); boton("Restaurar una copia").click(); ventana().get_by_role("button", name="Combinar").click(); pg.wait_for_timeout(200)
        igual(len(registros()), 4); assert any(r["titulo"] == "MÁS NUEVO" for r in registros())
        boton("Personalizar apariencia").click(); boton("Restaurar una copia").click(); ventana().get_by_role("button", name="Reemplazar todo").click(); ventana().get_by_role("button", name="Reemplazar", exact=True).click(); esperar("Datos.registros.size===3")
        pg.evaluate("localStorage.setItem('copia','{\"app\":\"otra\"}')"); boton("Personalizar apariencia").click(); boton("Restaurar una copia").click(); pg.wait_for_timeout(200); igual(len(registros()), 3)
        atras()

    @prueba("Borrador: se recupera si la app se cierra en medio de la edición")
    def _():
        global ctx, pg
        boton("+ Añadir Himno").click(); pg.locator(".titulo-registro").fill("Sin guardar"); agregar(1, 3); pg.wait_for_timeout(500)
        ctx.close(); ctx, pg = abrir()
        igual(pg.locator(".titulo-registro").input_value(), "Sin guardar"); igual(pg.locator("#app .posicion").count(), 1)
        atras(); ventana().get_by_role("button", name="Descartar cambios").click(); igual(pg.evaluate("Datos.ajuste('borrador')"), None)

    @prueba("23-24. Cerrar del todo y volver a abrir conserva datos, colores, tema y preferencias (almacén simulado)")
    def _():
        global ctx, pg
        foto_antes = pg.evaluate("JSON.stringify([[...Datos.registros.values()].sort((a,b)=>a.id<b.id?-1:1), Datos.ajustes.tema, Datos.ajustes.pistones, Datos.ajustes.presentar, Datos.ajustes.metronomo])")
        ctx.close(); ctx, pg = abrir()
        igual(pg.evaluate("JSON.stringify([[...Datos.registros.values()].sort((a,b)=>a.id<b.id?-1:1), Datos.ajustes.tema, Datos.ajustes.pistones, Datos.ajustes.presentar, Datos.ajustes.metronomo])"), foto_antes)
        igual(pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--fondo').trim()"), "#DDEEFF")

    @prueba("Eliminar un registro borra sus grabaciones")
    def _():
        pg.get_by_role("tab", name="Himnos").click(); pg.locator(".registro").first.click(); boton("Editar").click()
        m = pg.evaluate("mediosDe([...Datos.registros.values()].find(r=>r.audio))"); igual(len(m), 2)
        boton("Eliminar registro").click(); ventana().get_by_role("button", name="Eliminar", exact=True).click()
        igual(pg.locator(".registro").count(), 0); igual([pg.evaluate("a=>Android.urlMedio(a)", x) for x in m], ["", ""])

    # ================================================================ actualización: canciones, retroceso, círculos
    def estado(): return pg.evaluate("document.querySelector('#app').dataset.pantalla")
    def dialogo(): return pg.locator(".capa .confirmacion").inner_text() if pg.locator(".capa .confirmacion").count() else ""
    def ventanas(): return pg.locator(".capa").count()
    def borrador(): return pg.evaluate("Datos.ajuste('borrador')")
    def elegir(valor): pg.evaluate("v=>window.__selector=v", valor)
    def medios(): return pg.evaluate("JSON.parse(localStorage.getItem('sim')).medios")
    def campo(t): return pg.locator(".campo-color", has_text=t).last
    def ir_a(cat, titulo):
        pg.get_by_role("tab", name=cat).click(); pg.locator(".registro", has_text=titulo).first.click()
    def reg(titulo): return pg.evaluate("t=>[...Datos.registros.values()].find(r=>r.titulo===t)", titulo)
    CANCION = ".tarjeta:has(h2:text-is('Canción'))"

    def preparar():
        pg.set_viewport_size({"width": 360, "height": 780})
        pg.evaluate("""(()=>{Datos.fijarAjuste('tema',{modo:'predeterminado'});Datos.fijarAjuste('pistones',null);Datos.fijarAjuste('presentar',{});Datos.fijarAjuste('metronomo',{bpm:90,activo:false});
          [...Datos.registros.keys()].forEach(i=>Datos.borrar(i));
          const p=[[],[1],[1,2],[2],[],[1],[1,2,3],[3]];
          const pos=n=>Array.from({length:n},(_,i)=>({p:[1,2,3].map(k=>p[i%8].includes(k)),rep:[0,1,5].includes(i%8)?{n:2}:null,flecha:i%8===3?{dir:'arriba'}:null}));
          for(const [id,cat,titulo,n] of [['h','himnos','N° 192 Me hirió el pecado',15],['a','alabanzas','Alabanza de prueba',4],['o','otros','Otro de prueba',3]])
            Datos.guardar(normalizarRegistro({id,categoria:cat,titulo,posiciones:pos(n),apuntes:'Apunte',enlace:'https://youtu.be/x'}));
          Temas.aplicar();App.inicio();})()""")

    @prueba("PDF: «0» en pistones sin presionar y color de los círculos configurable en el menú principal")
    def _():
        preparar(); ir_a("Himnos", "192")
        textos = lambda sel: pg.locator(sel).evaluate("s=>[...s.querySelectorAll('[data-parte=numero]')].map(t=>t.textContent)")
        igual(textos(".posicion:nth-child(1) svg"), ["0","0","0"]); igual(textos(".posicion:nth-child(3) svg"), ["1","2","0"]); foto("22_lista_ceros")
        circ = lambda: pg.evaluate("[...new Set([...document.querySelectorAll('#app [data-parte=circulo]')].map(e=>e.getAttribute('fill').toUpperCase()))]")
        igual(circ(), ["#14293E"])
        boton("Editar").click(); igual(textos("#app .interactivo svg"), ["0","0","0"]); piston(1); igual(textos("#app .interactivo svg"), ["0","2","0"]); piston(1)
        atras(); atras()
        igual((estado(), ventanas()), ("lista", 0))
        boton("Personalizar apariencia").click(); campo("Círculos de los números").click(); color("#C0392B")
        igual(circ(), ["#C0392B"]); atras(); ir_a("Himnos", "192"); igual(circ(), ["#C0392B"])
        boton("Presentar").click(); ver(pistones=False); igual(circ(), ["#C0392B"]); ver(pistones=True); atras()
        # Una canción con colores propios sigue usando el color de círculo del menú principal
        boton("Editar").click(); boton("Colores de los pistones").click(); ventana().get_by_role("radio", name="Solo esta canción").click()
        igual(ventana().locator(".campo-color", has_text="Círculos de los números").count(), 0)
        ventana().get_by_role("button", name="Color predeterminado").click(); listo(); igual(circ(), ["#C0392B"])
        igual(pg.evaluate("Datos.ajuste('pistones').circulo"), "#C0392B")
        boton("Guardar").click(); igual(circ(), ["#C0392B"]); atras()
        boton("Personalizar apariencia").click(); boton("Color predeterminado").click(); igual(pg.evaluate("Datos.ajuste('pistones').circulo"), None); igual(circ(), ["#14293E"]); atras()

    @prueba("18. Agregar Canción: sin reproductor si no hay, cancelar el selector, importar, reproducir y pausar")
    def _():
        ir_a("Himnos", "192"); igual(pg.locator(CANCION).count(), 0); boton("Editar").click()
        z = pg.locator(CANCION); assert boton("Agregar Canción").is_visible()
        igual((z.locator("audio").count(), z.locator("p").count(), z.locator("button").count()), (0, 0, 1)); foto("23_sin_cancion")
        elegir("cancelar"); boton("Agregar Canción").click(); pg.wait_for_timeout(120); igual(z.locator("audio").count(), 0); igual(medios(), [])
        elegir({"formato": "mp3", "nombre": "Himno 192 pista.mp3"}); boton("Agregar Canción").click(); z.locator("audio").wait_for(state="attached")
        igual(z.locator(".nombre-cancion").inner_text(), "Himno 192 pista.mp3")
        z.get_by_role("button", name="Reproducir").click(); esperar("document.querySelector('audio').currentTime>0.3")
        z.get_by_role("button", name="Pausar").click(); assert pg.evaluate("document.querySelector('audio').paused")
        assert boton("Reemplazar canción").is_visible() and boton("Eliminar canción").is_visible(); foto("24_con_cancion")
        boton("Guardar").click(); assert borrador() is None
        r = reg("N° 192 Me hirió el pecado"); igual((r["cancion"]["nombre"], r["audio"]), ("Himno 192 pista.mp3", None)); assert r["cancion"]["duracion"] > 2000

    @prueba("18. La canción sigue disponible y suena tras cerrar por completo la aplicación")
    def _():
        global ctx, pg
        ctx.close(); ctx, pg = abrir(); ir_a("Himnos", "192")
        z = pg.locator(CANCION); z.get_by_role("button", name="Reproducir").click(); esperar("document.querySelector('audio').currentTime>0.3")
        igual(pg.locator("#app .contenido h2").all_inner_texts()[1:4], ["Audio grabado", "Canción", "Enlace al video de la canción"])
        atras(); assert "Con audio" in pg.locator(".registro").inner_text()

    @prueba("18. Formatos MP3, M4A, WAV, AAC, OGG, Opus y FLAC: se importan y reproducen; reemplazar y descartar")
    def _():
        ir_a("Himnos", "192"); boton("Editar").click(); z = pg.locator(CANCION)
        original_ = reg("N° 192 Me hirió el pecado")["cancion"]["archivo"]
        for f in ["m4a", "wav", "aac", "ogg", "opus", "flac", "mp3", "wav"]:
            antes = borrador()["registro"]["cancion"]["archivo"]
            elegir({"formato": f, "nombre": f"pista.{f}"}); boton("Reemplazar canción").click()
            esperar(f"Datos.ajuste('borrador').registro.cancion.archivo!=='{antes}'")
            igual(z.locator(".nombre-cancion").inner_text(), f"pista.{f}")
            z.get_by_role("button", name="Reproducir").click(); esperar("document.querySelector('audio').currentTime>0.2"); z.get_by_role("button", name="Pausar").click()
            if antes != original_: assert antes not in medios(), "quedó la copia anterior sin guardar"
        assert original_ in medios(), "se borró la canción guardada antes de guardar"
        atras(); ventana().get_by_role("button", name="Descartar cambios").click()
        igual(reg("N° 192 Me hirió el pecado")["cancion"]["archivo"], original_); igual(medios(), [original_])
        boton("Editar").click(); elegir({"formato": "ogg", "nombre": "nueva.ogg"}); boton("Reemplazar canción").click(); esperar("Datos.ajuste('borrador').registro.cancion.nombre==='nueva.ogg'")
        boton("Guardar").click(); igual(medios(), [reg("N° 192 Me hirió el pecado")["cancion"]["archivo"]])

    @prueba("18. Un audio ilegible se rechaza; no se puede guardar a medio importar; salir descarta la copia")
    def _():
        boton("Editar").click(); z = pg.locator(CANCION); antes = medios()
        elegir({"roto": True, "nombre": "roto.mp3"}); boton("Reemplazar canción").click()
        esperar("document.querySelector('#aviso').textContent.includes('no se puede reproducir')")
        igual(medios(), antes); igual(z.locator(".nombre-cancion").inner_text(), "nueva.ogg"); assert boton("Reemplazar canción").is_visible()
        elegir({"esperar": True, "formato": "mp3"}); boton("Reemplazar canción").click(); z.locator(".importando").wait_for()
        boton("Guardar").click(); igual(estado(), "editor")
        atras(); assert "cambios sin guardar" in dialogo(); ventana().get_by_role("button", name="Guardar y salir").click(); igual(estado(), "editor")
        atras(); ventana().get_by_role("button", name="Descartar cambios").click(); igual(estado(), "detalle")
        pg.evaluate("__entregar()"); pg.wait_for_timeout(200); igual(medios(), antes)
        # Una canción que llega tarde nunca se asigna a otro registro
        atras(); ir_a("Alabanzas", "prueba"); boton("Editar").click(); pg.evaluate("__entregar()"); pg.wait_for_timeout(200)
        igual(borrador()["registro"]["cancion"], None); igual(medios(), antes); atras(); atras()

    @prueba("18. Grabación y canción conviven; eliminar una no afecta a la otra; la copia de seguridad las incluye")
    def _():
        elegir({"formato": "m4a", "nombre": "alabanza.m4a"})
        ir_a("Alabanzas", "prueba"); boton("Editar").click()
        boton("● Grabar audio").click(); boton("■ Detener grabación").click(); boton("Agregar Canción").click(); pg.locator(CANCION + " audio").wait_for(state="attached")
        boton("Guardar").click(); r = reg("Alabanza de prueba"); assert r["audio"] and r["cancion"] and r["audio"]["archivo"] != r["cancion"]["archivo"]
        igual(pg.locator("audio").count(), 2)
        # Solo suena una a la vez
        pg.get_by_role("button", name="Reproducir").nth(0).click(); pg.wait_for_timeout(200); pg.get_by_role("button", name="Reproducir").last.click(); pg.wait_for_timeout(250)
        igual(pg.evaluate("[...document.querySelectorAll('audio')].map(a=>a.paused)"), [True, False])
        boton("Editar").click(); boton("Eliminar grabación").click(); ventana().get_by_role("button", name="Eliminar", exact=True).click(); boton("Guardar").click()
        r2 = reg("Alabanza de prueba"); igual((r2["audio"], r2["cancion"]), (None, r["cancion"])); assert r["cancion"]["archivo"] in medios() and r["audio"]["archivo"] not in medios()
        boton("Editar").click(); boton("● Grabar audio").click(); boton("■ Detener grabación").click()
        boton("Eliminar canción").click(); ventana().get_by_role("button", name="Eliminar", exact=True).click()
        igual(pg.locator(CANCION + " audio").count(), 0); assert boton("Agregar Canción").is_visible()
        boton("Guardar").click(); r3 = reg("Alabanza de prueba"); assert r3["audio"] and r3["cancion"] is None; igual(pg.locator(CANCION).count(), 0)
        assert r["cancion"]["archivo"] not in medios()
        atras(); boton("Personalizar apariencia").click(); boton("Crear copia de seguridad").click()
        copia = pg.evaluate("Apariencia.leerCopia(localStorage.getItem('copia'))")
        assert any(x["cancion"] for x in copia["registros"]); atras()

    @prueba("19. Play Canción aparece solo con canción importada y no ocupa espacio cuando no hay")
    def _():
        for cat, titulo, hay in [("Alabanzas", "prueba", False), ("Otros", "prueba", False), ("Himnos", "192", True)]:
            ir_a(cat, titulo); boton("Presentar").click(); pg.locator(".celda").first.wait_for()
            igual(pg.get_by_role("button", name="Play Canción", exact=True).count(), 1 if hay else 0, titulo)
            if not hay: igual(pg.locator(".presenta-centro > *").count(), 1)
            atras(); atras()

    @prueba("19. Play, pausa, continuar, progreso y detener sin cambiar posiciones, zoom ni orden (sin conexión)")
    def _():
        ctx.set_offline(True)
        ir_a("Himnos", "192"); boton("Presentar").click(); pg.locator(".celda").first.wait_for()
        sonido = "document.querySelector('.audio-cancion')"
        for orden in (COL, FIL):
            lectura(orden); menu("Zoom"); rango(pg.get_by_label("Zoom", exact=True), 20); boton("Cerrar zoom").click(); pg.wait_for_timeout(100)
            foto(f"25_play_{'col' if orden==COL else 'fil'}")
            antes = (cajas(), pg.locator(".escenario").bounding_box(), pg.evaluate("JSON.stringify(Datos.ajuste('presentar'))"), pg.locator(".presenta-barra").bounding_box())
            igual_ = lambda m: igual((cajas(), pg.locator(".escenario").bounding_box(), pg.evaluate("JSON.stringify(Datos.ajuste('presentar'))"), pg.locator(".presenta-barra").bounding_box()), antes, m)
            boton("Play Canción").click(); esperar(sonido + ".currentTime>0.3"); igual_("al reproducir")
            foto(f"26_sonando_{'col' if orden==COL else 'fil'}")
            boton("Pausar canción").click(); t = pg.evaluate(sonido + ".currentTime"); pg.wait_for_timeout(300); igual(pg.evaluate(sonido + ".currentTime"), t)
            boton("Reproducir canción").click(); esperar(f"{sonido}.currentTime>{t+0.2}")
            rango(pg.get_by_label("Progreso de la canción"), 600); assert 1.5 < pg.evaluate(sonido + ".currentTime") < 2.4
            boton("Detener canción").click(); igual(pg.evaluate(f"[{sonido}.paused,{sonido}.currentTime]"), [True, 0]); igual_("al detener")
            assert boton("Play Canción").is_visible()
        for w in (320, 780):
            pg.set_viewport_size({"width": w, "height": 568 if w == 320 else 360}); pg.wait_for_timeout(200)
            for paso in ("quieto", "sonando"):
                if paso == "sonando": boton("Play Canción").click()
                assert pg.evaluate("[...document.querySelectorAll('.presenta-barra > *, .presenta-centro > *')].every(e=>{const r=e.getBoundingClientRect();return r.right<=innerWidth+.5&&r.left>=-.5})"), (w, paso)
                assert pg.get_by_label("Salir de la presentación").is_visible() and boton("Opciones").is_visible()
                if w == 320: foto(f"27_barra_320_{paso}")
            boton("Detener canción").click()
        pg.set_viewport_size({"width": 360, "height": 780}); lectura(COL); ctx.set_offline(False)

    @prueba("19. La canción es independiente del metrónomo y se detiene al salir o al pasar a segundo plano")
    def _():
        menu("Activar metrónomo"); boton("Iniciar").click(); boton("Play Canción").click(); esperar("document.querySelector('.audio-cancion').currentTime>0.3")
        assert pg.evaluate("Metronomo.sonando()")
        boton("Pausar canción").click(); assert pg.evaluate("Metronomo.sonando()"); boton("Reproducir canción").click()
        pg.evaluate("onNativo({tipo:'pausaApp'})"); pg.wait_for_timeout(60); igual(pg.evaluate("[document.querySelector('.audio-cancion').paused, Metronomo.sonando()]"), [True, False])
        boton("Reproducir canción").click(); esperar("!document.querySelector('.audio-cancion').paused")
        pg.evaluate("window.__a=document.querySelector('.audio-cancion')")
        pg.get_by_label("Salir de la presentación").click(); igual(estado(), "detalle"); igual(pg.evaluate("__a.paused"), True)
        boton("Presentar").click(); boton("Play Canción").click(); esperar("!document.querySelector('.audio-cancion').paused"); pg.evaluate("window.__a=document.querySelector('.audio-cancion')")
        menu("Desactivar metrónomo"); atras(); igual((estado(), pg.evaluate("__a.paused")), ("detalle", True)); atras()

    @prueba("20. Causa del cierre corregida: la consulta de Android obtiene «true» en todas las pantallas")
    def _():
        igual(pg.evaluate("typeof window.App"), "undefined"); assert EXPR_ATRAS.startswith("window.atrasApp"), EXPR_ATRAS
        igual(pg.evaluate("typeof window.atrasApp"), "function")
        assert "finish();" not in re.search(r"public void onBackPressed\(\) \{.*?\n    \}", JAVA, re.S).group(0)

    @prueba("20. Atrás en el detalle de Himnos, Alabanzas y Otros, en configuración y en compartir")
    def _():
        for cat, titulo in [("Himnos", "192"), ("Alabanzas", "prueba"), ("Otros", "prueba")]:
            ir_a(cat, titulo); igual(estado(), "detalle"); igual(atras(), True); igual((estado(), ventanas()), ("lista", 0))
            igual(pg.locator(".pestanas [aria-selected=true]").inner_text(), cat)
        boton("Personalizar apariencia").click()
        campo("Pistones levantados").click(); igual(ventanas(), 1); atras(); igual((estado(), ventanas()), ("apariencia", 0)); atras(); igual(estado(), "lista")
        ir_a("Himnos", "192"); boton("Compartir").click(); pg.locator(".vista-imagen img").wait_for(); atras(); igual(estado(), "detalle"); atras(); igual(estado(), "lista")

    @prueba("20. Atrás en Presentar: primero menús, ventanas, zoom y metrónomo; después sale al registro")
    def _():
        ir_a("Himnos", "192"); boton("Presentar").click(); pg.locator(".celda").first.wait_for()
        boton("Opciones").click(); atras(); igual((estado(), pg.locator(".menu-opciones").is_hidden()), ("presentar", True))
        for item in ("Visualización", "Orden de lectura"):
            menu(item); igual(ventanas(), 1); atras(); igual((estado(), ventanas()), ("presentar", 0))
        menu("Zoom"); atras(); igual((estado(), pg.locator(".panel-zoom").is_hidden()), ("presentar", True))
        menu("Activar metrónomo"); boton("Iniciar").click(); atras(); igual((estado(), pg.locator(".metronomo").is_hidden(), pg.evaluate("Metronomo.sonando()")), ("presentar", True, False))
        atras(); igual((estado(), ventanas()), ("detalle", 0))
        # Un metrónomo que ya estaba activado de antes es parte de la pantalla: «atrás» sale de Presentar
        boton("Presentar").click(); menu("Activar metrónomo"); pg.get_by_label("Salir de la presentación").click(); boton("Presentar").click()
        assert pg.locator(".metronomo").is_visible(); atras(); igual(estado(), "detalle")
        pg.evaluate("Datos.fijarAjuste('metronomo',{bpm:90,activo:false})"); atras()

    @prueba("20. Atrás al editar: sin cambios regresa; con cambios ofrece Guardar y salir, Descartar o Continuar")
    def _():
        antes = reg("N° 192 Me hirió el pecado")
        ir_a("Himnos", "192"); boton("Editar").click(); atras(); igual((estado(), ventanas()), ("detalle", 0))
        boton("Editar").click(); pg.locator(".titulo-registro").fill("Cambiado"); pg.locator(".apuntes-campo").fill("Nuevo apunte"); atras()
        assert "Tienes cambios sin guardar. ¿Qué deseas hacer?" == dialogo()
        igual(ventana().get_by_role("button").all_inner_texts(), ["Guardar y salir", "Descartar cambios", "Continuar editando"]); foto("28_sin_guardar")
        ventana().get_by_role("button", name="Continuar editando").click(); igual((estado(), pg.locator(".titulo-registro").input_value()), ("editor", "Cambiado"))
        atras(); atras(); igual((estado(), ventanas(), pg.locator(".apuntes-campo").input_value()), ("editor", 0, "Nuevo apunte"))
        pg.get_by_role("button", name="Volver", exact=True).click(); ventana().get_by_role("button", name="Descartar cambios").click()
        igual((estado(), reg("N° 192 Me hirió el pecado"), borrador()), ("detalle", antes, None))
        boton("Editar").click(); pg.locator(".apuntes-campo").fill("Guardado al salir"); atras(); ventana().get_by_role("button", name="Guardar y salir").click()
        igual((estado(), reg("N° 192 Me hirió el pecado")["apuntes"], borrador()), ("detalle", "Guardado al salir", None)); atras()

    @prueba("20. Atrás dentro de las ventanas de edición cierra la ventana sin perder lo hecho")
    def _():
        ir_a("Otros", "prueba"); boton("Editar").click(); abrir_pos(0); ventana().locator(".sel-rep").select_option("7")
        campo("Color de la repetición").click(); igual(ventanas(), 2); atras(); igual(ventanas(), 1); atras()
        igual((estado(), ventanas(), borrador()["registro"]["posiciones"][0]["rep"]["n"]), ("editor", 0, 7))
        boton("Colores de los pistones").click(); atras(); igual((estado(), ventanas()), ("editor", 0))
        boton("● Grabar audio").click(); boton("■ Detener grabación").wait_for(); atras(); igual(estado(), "editor"); boton("■ Detener grabación").click(); boton("Volver a grabar").wait_for()
        atras(); ventana().get_by_role("button", name="Descartar cambios").click(); atras(); igual(estado(), "lista")

    @prueba("20. Atrás al crear: vacío regresa; con datos pregunta y no guarda nada incompleto por su cuenta")
    def _():
        n = len(registros())
        boton("+ Añadir Himno").click(); atras(); igual((estado(), ventanas(), len(registros())), ("lista", 0, n))
        boton("+ Añadir Himno").click(); agregar(1); atras(); assert "sin guardar" in dialogo(); igual(len(registros()), n)
        ventana().get_by_role("button", name="Guardar y salir").click()          # falta el título
        igual((estado(), len(registros()), pg.locator(".titulo-registro.invalido").count(), pg.locator("#app .posicion").count()), ("editor", n, 1, 1))
        pg.locator(".titulo-registro").fill("Creado al salir"); atras(); ventana().get_by_role("button", name="Guardar y salir").click()
        igual((estado(), len(registros())), ("lista", n + 1))
        boton("+ Añadir Himno").click(); pg.locator(".titulo-registro").fill("No quiero"); atras(); ventana().get_by_role("button", name="Descartar cambios").click()
        igual((estado(), len(registros())), ("lista", n + 1))

    @prueba("20. Menú principal: confirma la salida; «Quedarme» mantiene la app y «Salir» la cierra")
    def _():
        salidas = lambda: len([c for c in pg.evaluate("__llamadas") if c[0] == "salir"])
        todo = registros()
        igual(atras(), True); igual(dialogo(), "¿Deseas salir de la aplicación?")
        igual(ventana().get_by_role("button").all_inner_texts(), ["Quedarme", "Salir"]); foto("29_salir"); igual(salidas(), 0)
        ventana().get_by_role("button", name="Quedarme").click(); igual((ventanas(), estado(), salidas()), (0, "lista", 0))
        ir_a("Himnos", "192"); atras(); igual(estado(), "lista")
        atras(); atras(); igual((ventanas(), salidas()), (0, 0))           # «atrás» sobre la pregunta = quedarse
        for _ in range(5): atras()
        assert ventanas() <= 1 and salidas() == 0
        if not ventanas(): atras()
        ventana().get_by_role("button", name="Salir", exact=True).click(); igual(salidas(), 1); igual(registros(), todo)

    @prueba("17. Tema predeterminado intacto y nuevas ventanas en los tres temas")
    def _():
        css = lambda v: pg.evaluate("v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim().toUpperCase()", v)
        esperado = {"--fondo":"#F3F2EE","--tarjeta":"#FFFFFF","--encabezado":"#14293E","--primario":"#E5BD66","--secundario":"#14293E","--titulos":"#14293E","--textos":"#5A6675","--bordes":"#DEDAD2","--indicadores":"#B58A32","--menus":"#FFFFFF","--seleccion":"#14293E"}
        igual({k: css(k) for k in esperado}, esperado)
        igual(pg.evaluate("(()=>{const p=Temas.paleta();return [p.circulo,p.rep,p.flecha]})()"), ["#14293E", "#B58A32", "#14293E"])
        for modo in ("oscuro", "personalizado"):
            pg.evaluate("m=>{Datos.fijarAjuste('tema',{modo:m,colores:{encabezado:'#4A235A',primario:'#7DCEA0',seleccion:'#922B21',fondo:'#FDF2E9'}});Temas.aplicar()}", modo)
            ir_a("Himnos", "192"); boton("Presentar").click(); menu("Visualización"); foto(f"30_{modo}_visualizacion"); atras()
            menu("Orden de lectura"); foto(f"30_{modo}_orden"); atras(); boton("Play Canción").click(); foto(f"30_{modo}_play"); atras(); atras()
        pg.evaluate("Datos.fijarAjuste('tema',{modo:'predeterminado'});Temas.aplicar()")
        igual({k: css(k) for k in esperado}, esperado)
        ir_a("Himnos", "192"); boton("Presentar").click(); menu("Visualización"); foto("31_claro_visualizacion"); atras(); atras(); atras()

    @prueba("Pantallas pequeñas (320 px): sin desbordamiento horizontal")
    def _():
        pg.set_viewport_size({"width": 320, "height": 568})
        def sin(): assert pg.evaluate("[...document.querySelectorAll('.contenido,.barra,.pie')].every(e=>e.scrollWidth<=e.clientWidth+1)")
        sin(); boton("Personalizar apariencia").click(); sin(); atras(); boton("+ Añadir Himno").click(); sin(); agregar(1); abrir_pos(0)
        ventana().locator(".sel-flecha").select_option("arriba"); ventana().locator(".sel-rep").select_option("3")
        assert pg.evaluate("(()=>{const e=document.querySelector('.ventana-cuerpo');return e.scrollWidth<=e.clientWidth+1})()")

    @prueba("Coherencia entre JavaScript y Java: mismas funciones, mismos parámetros y mismos eventos")
    def _():
        import re
        java = (RAIZ / "app/src/main/java/com/mirepertorio/trompeta/MainActivity.java").read_text()
        js = "\n".join(f.read_text() for f in (RAIZ / "app/src/main/assets/www/js").glob("*.js"))
        firmas = {n: len([x for x in a.split(",") if x.strip()]) for n, a in re.findall(r"@JavascriptInterface\s+public \S+ (\w+)\(([^)]*)\)", java)}
        usadas = set(re.findall(r"Android\.(\w+)\(", js))
        igual(sorted(usadas - set(firmas)), [], "llamadas sin función en Java:")
        for e in set(re.findall(r'(?:evento|error)\("(\w+)"', java)):
            if e != "respaldoCancelado" and e in ("audioInicio","audioFin","video","videoCancelado","cancionInicio","cancion","cancionFin","error","aviso","permisoDenegado","imagenGuardada","respaldoExportado","respaldoLeido","respaldoAplicado","pausaApp"):
                assert f"'{e}'" in js, "evento sin atender: " + e
        for llamada in pg.evaluate("__llamadas"):
            igual(len(llamada) - 1, firmas[llamada[0]], llamada[0])

    @prueba("Sin errores de JavaScript durante todas las pruebas")
    def _():
        igual(errores, [])
    ctx.close()

shutil.rmtree(perfil, ignore_errors=True)
for e, n in resultados: print(f"{e:6} {n}")
ok = sum(e == "OK" for e, _ in resultados)
print(f"\n{ok}/{len(resultados)} correctas")
if errores: print(errores[:10])
(SAL / "resultados.txt").write_text("\n".join(f"{e} {n}" for e, n in resultados) + f"\n{ok}/{len(resultados)} correctas\n")
raise SystemExit(0 if ok == len(resultados) else 1)
