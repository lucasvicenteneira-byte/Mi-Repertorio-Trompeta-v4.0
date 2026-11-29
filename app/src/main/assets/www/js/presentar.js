'use strict';
/* Metrónomo con programación anticipada en el reloj de audio (estable aunque la pantalla esté ocupada). */
const Metronomo = (() => {
  let ctx, reloj, cuadro, siguiente = 0, cola = [], activo = false;
  let bpm = 90, alPulso = () => {};
  const estado = { pulsos: 0 };

  function clic(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 1000;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.8, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.06);
  }
  function programar() {
    // Si hubo una pausa larga no se acumulan pulsos atrasados.
    if (siguiente < ctx.currentTime - 0.05) siguiente = ctx.currentTime + 0.05;
    while (siguiente < ctx.currentTime + 0.15) {
      clic(siguiente);
      cola.push(siguiente);
      siguiente += 60 / bpm;
    }
  }
  function dibujar() {
    if (!activo) return;
    while (cola.length && cola[0] <= ctx.currentTime) {
      cola.shift();
      estado.pulsos++;
      alPulso();
    }
    cuadro = requestAnimationFrame(dibujar);
  }
  function iniciar(nuevoBpm, pulso) {
    detener();
    ctx = ctx || new AudioContext();
    ctx.resume();
    bpm = nuevoBpm;
    alPulso = pulso;
    activo = true;
    cola = [];
    siguiente = ctx.currentTime + 0.08;
    programar();
    reloj = setInterval(programar, 25);
    dibujar();
  }
  function detener() {
    activo = false;
    clearInterval(reloj);
    cancelAnimationFrame(cuadro);
    cola = [];
    // Cerrar el contexto cancela los clics ya programados.
    if (ctx) { ctx.close(); ctx = null; }
  }
  return {
    iniciar, detener, estado,
    cambiar: v => { bpm = v; },
    sonando: () => activo
  };
})();

const Presentar = (() => {
  /* Elementos que se pueden ocultar. Las repeticiones X2–X10 no figuran aquí: se muestran siempre. */
  const ELEMENTOS = [
    { id: 'numero', nombre: 'Número de orden' },
    { id: 'pistones', nombre: 'Dibujo de los pistones' },
    { id: 'numeros', nombre: 'Números de los pistones' },
    { id: 'flechas', nombre: 'Flechas de movimiento' }
  ];
  const ORDENES = [
    { id: 'columnas', nombre: 'Vertical por columnas', nota: 'Hacia abajo y luego a la derecha. Predeterminada.', ejemplo: [1, 4, 7, 2, 5, 8, 3, 6, 9] },
    { id: 'filas', nombre: 'Horizontal por filas', nota: 'Hacia la derecha y luego hacia abajo.', ejemplo: [1, 2, 3, 4, 5, 6, 7, 8, 9] }
  ];
  /* Equivalencia de las cinco vistas de la versión anterior, para conservar la elección guardada. */
  const VISTAS_ANTERIORES = { 2: { pistones: false }, 3: { pistones: false, flechas: false }, 4: { numero: false }, 5: { numero: false, flechas: false } };
  const BASE = 0.76;   // píxeles por unidad de dibujo con el zoom al 100 %
  let s = null;

  const todoVisible = () => ({ numero: true, pistones: true, numeros: true, flechas: true });
  function preferencias() {
    const p = Datos.ajuste('presentar', {}) || {};
    const base = Object.assign(todoVisible(), VISTAS_ANTERIORES[p.vista]);
    const ver = {};
    for (const { id } of ELEMENTOS) ver[id] = p.ver && typeof p.ver[id] === 'boolean' ? p.ver[id] : base[id];
    return { ver, orden: p.orden === 'filas' ? 'filas' : 'columnas', zoom: Number.isFinite(p.zoom) ? limitar(p.zoom, -50, 50) : 0 };
  }
  const guardarPreferencias = () => Datos.fijarAjuste('presentar', s.prefs);
  function metronomoGuardado() {
    const m = Datos.ajuste('metronomo', {});
    return { bpm: limitar(Math.round(Number(m.bpm) || 90), 30, 240), activo: !!m.activo };
  }
  const factor = z => Math.pow(2, z / 50);

  function mostrar(cont, { id }) {
    const r = Datos.registros.get(id);
    if (!r) { App.volver(); return; }
    const zona = h('div.escenario');
    const menu = h('div.menu-opciones', { hidden: true, role: 'menu' });
    const panelZoom = h('div.panel-zoom', { hidden: true });
    const panelMetro = h('div.metronomo', { hidden: true });
    const centro = h('div.presenta-centro');
    s = { r, zona, menu, panelZoom, panelMetro, centro, prefs: preferencias(), metro: metronomoGuardado(), marcada: -1, metroAbiertoAqui: false, cancion: null };

    const opciones = h('button.boton.primario.opciones', { type: 'button', onclick: () => { menu.hidden = !menu.hidden; pintarMenu(); } }, 'Opciones');
    // La canción se controla dentro de la barra superior: así no cambia el espacio de las posiciones.
    cont.append(h('div.presentacion',
      h('header.presenta-barra',
        h('button.volver', { type: 'button', 'aria-label': 'Salir de la presentación', onclick: App.volver }, '‹'),
        centro, opciones),
      // El metrónomo va arriba para que el teclado no lo tape al escribir el tempo.
      menu, panelMetro, zona, panelZoom));
    prepararCancion(cont.querySelector('.presentacion'));
    zona.addEventListener('click', () => { menu.hidden = true; });
    Android.pantallaCompleta(true);
    pintarMetro();
    let anterior = '';
    s.observador = new ResizeObserver(() => {
      const medida = zona.clientWidth + 'x' + zona.clientHeight;
      if (medida !== anterior) { anterior = medida; distribuir(); }
    });
    s.observador.observe(zona);
    distribuir();
  }

  /*
   * Reparte las posiciones según el orden de lectura. Cada una queda pegada a la izquierda de su casilla.
   *  - columnas: de arriba abajo y luego a la derecha; solo desplazamiento horizontal.
   *  - filas: de izquierda a derecha y luego hacia abajo; solo desplazamiento vertical.
   * Ninguna celda es mayor que la pantalla. Solo cambia la distribución: los datos no se tocan.
   */
  function distribuir() {
    if (!s) return;
    const { r, zona, prefs } = s;
    const alto = zona.clientHeight, ancho = zona.clientWidth;
    if (!alto || !ancho) return;
    const ver = prefs.ver, porFilas = prefs.orden === 'filas';
    const colores = Temas.coloresPistones(r), paleta = Temas.paleta();
    const op = { pistones: ver.pistones, numeros: ver.numeros, flechas: ver.flechas, reps: true, numero: ver.numero };
    const comun = {
      altoCompacto: Dibujo.altoCompacto(r.posiciones, op),
      lateralComun: r.posiciones.reduce((m, p) => Math.max(m, Dibujo.anchoLateral(p, op)), 0),
      anchoNum: ver.numero ? Dibujo.anchoNumero(r.posiciones.length) : 0
    };
    const celdas = r.posiciones.map((p, i) => Dibujo.celda(p, Object.assign({}, op, comun, { numero: ver.numero ? i + 1 : false }), colores, paleta));
    const maxW = celdas.reduce((m, c) => Math.max(m, c.w), 1);
    const altoCelda = celdas.reduce((m, c) => Math.max(m, c.h), 1);
    // Se reserva 1 píxel para la línea que separa columnas o filas.
    const escala = Math.min(BASE * factor(prefs.zoom), (alto - 2) / altoCelda, (ancho - 2) / maxW);
    const anchoCasilla = Math.ceil(maxW * escala) + 1, altoCasilla = Math.ceil(altoCelda * escala) + 1;
    const filas = porFilas ? Math.ceil(celdas.length / Math.max(1, Math.floor(ancho / anchoCasilla)))
      : Math.max(1, Math.floor(alto / (altoCelda * escala)));
    const columnas = porFilas ? Math.max(1, Math.floor(ancho / anchoCasilla)) : Math.ceil(celdas.length / filas);

    const mismoOrden = zona.dataset.orden === prefs.orden;
    const avance = !mismoOrden ? 0 : porFilas ? zona.scrollTop / (zona.scrollHeight || 1) : zona.scrollLeft / (zona.scrollWidth || 1);
    const estilo = porFilas
      ? `grid-template-columns:repeat(${columnas}, ${Math.floor(ancho / columnas)}px);grid-auto-rows:${altoCasilla}px`
      : `grid-template-rows:repeat(${filas}, ${(alto / filas).toFixed(2)}px);grid-auto-columns:${anchoCasilla}px`;
    const rejilla = h('div.rejilla', { style: estilo },
      celdas.map((c, i) => {
        const dibujo = Dibujo.svg(c);
        dibujo.setAttribute('width', (c.w * escala).toFixed(1));
        dibujo.setAttribute('height', (c.h * escala).toFixed(1));
        return h('div.celda', {
          clase: s.marcada === i ? 'marcada' : '', 'data-indice': i,
          onclick: () => {
            s.marcada = s.marcada === i ? -1 : i;
            rejilla.querySelectorAll('.celda').forEach((x, k) => x.classList.toggle('marcada', k === s.marcada));
          }
        }, dibujo);
      }));
    zona.classList.toggle('filas', porFilas);
    const nadaQueVer = !ver.numero && !ver.pistones && !ver.numeros && !ver.flechas && !r.posiciones.some(p => p.rep);
    zona.replaceChildren(rejilla, ...(nadaQueVer
      ? [h('p.sin-elementos', 'Todo está oculto y esta canción no tiene repeticiones. Cambia las opciones en «Visualización».')] : []));
    if (porFilas) { zona.scrollLeft = 0; zona.scrollTop = avance * zona.scrollHeight; }
    else { zona.scrollTop = 0; zona.scrollLeft = avance * zona.scrollWidth; }
    Object.assign(zona.dataset, { orden: prefs.orden, filas, columnas, escala: escala.toFixed(3) });
  }

  function pintarMenu() {
    const item = (texto, accion) => h('button', { type: 'button', role: 'menuitem', onclick: () => { s.menu.hidden = true; accion(); } }, texto);
    s.menu.replaceChildren(
      item('Visualización', abrirVisualizacion),
      item('Orden de lectura', abrirOrden),
      item('Zoom', abrirZoom),
      item(s.metro.activo ? 'Desactivar metrónomo' : 'Activar metrónomo', () => activarMetro(!s.metro.activo)));
  }

  // ------------------------------------------------------------ visualización
  function ejemplo(id) {
    const caja = h('span.ejemplo', { 'aria-hidden': 'true' });
    if (id === 'numero') caja.append(h('b.ej-orden', '1'));
    else if (id === 'numeros') caja.append(h('b.ej-numeros', '0 0 0'));
    else if (id === 'pistones') {
      caja.append(Dibujo.svg({ w: Dibujo.ANCHO, h: 101, formas: Dibujo.pistones([false, true, false], Temas.pistonesGlobales(), Temas.paleta(), 0, 0, false) }));
    } else {
      const color = Temas.paleta().flecha;
      caja.append(Dibujo.iconoFlecha(1, 'arriba', color), Dibujo.iconoFlecha(1, 'abajo', color));
    }
    return caja;
  }

  function abrirVisualizacion() {
    const cuerpo = h('div.vistas');
    const pintar = () => cuerpo.replaceChildren(
      ...ELEMENTOS.map(el => h('button.interruptor', {
        type: 'button', role: 'switch', 'aria-checked': String(s.prefs.ver[el.id]), 'aria-label': el.nombre, 'data-elemento': el.id,
        onclick: () => {
          s.prefs.ver[el.id] = !s.prefs.ver[el.id];
          guardarPreferencias(); pintar(); distribuir();
        }
      }, ejemplo(el.id), h('span.interruptor-nombre', el.nombre), h('span.palanca'))),
      h('p.aviso-reps', 'Las repeticiones X2–X10 se muestran siempre.'));
    pintar();
    UI.ventana({
      titulo: 'Visualización', cuerpo, clase: 'centrada cuadrada',
      botones: [
        { texto: 'Restablecer visualización', clase: 'plano', accion: () => { s.prefs.ver = todoVisible(); guardarPreferencias(); pintar(); distribuir(); return false; } },
        { texto: 'Cerrar', clase: 'primario' }
      ]
    });
  }

  function abrirOrden() {
    let control;
    const cuerpo = h('div.ordenes', { role: 'radiogroup' }, ORDENES.map(o => h('button.orden-lectura', {
      type: 'button', role: 'radio', 'aria-checked': String(s.prefs.orden === o.id), 'aria-label': o.nombre,
      onclick: () => {
        s.prefs.orden = o.id;
        guardarPreferencias();
        control.cerrar();
        distribuir();
      }
    }, h('span.mini-orden', { 'aria-hidden': 'true' }, o.ejemplo.map(n => h('i', String(n)))),
    h('span', h('b', o.nombre), h('small', o.nota)))));
    control = UI.ventana({ titulo: 'Orden de lectura', cuerpo, clase: 'centrada', botones: [{ texto: 'Cerrar', clase: 'plano' }] });
  }

  // ------------------------------------------------------------ zoom
  function abrirZoom() {
    const p = s.panelZoom, prefs = s.prefs;
    const valor = h('output');
    const barra = h('input', { type: 'range', min: -50, max: 50, step: 1, 'aria-label': 'Zoom' });
    barra.value = prefs.zoom;
    const aplicar = () => {
      prefs.zoom = Number(barra.value);
      valor.textContent = Math.round(factor(prefs.zoom) * 100) + '%';
      distribuir();
    };
    barra.addEventListener('input', aplicar);
    // Referencia propia: el navegador puede emitir «change» cuando la pantalla ya se está cerrando.
    barra.addEventListener('change', () => Datos.fijarAjuste('presentar', prefs));
    valor.textContent = Math.round(factor(prefs.zoom) * 100) + '%';
    p.replaceChildren(h('span', 'Zoom'), barra, valor,
      h('button.enlace-boton', { type: 'button', onclick: () => { barra.value = 0; aplicar(); Datos.fijarAjuste('presentar', prefs); } }, 'Normal'),
      h('button.cerrar', { type: 'button', 'aria-label': 'Cerrar zoom', onclick: () => { p.hidden = true; } }, '✕'));
    p.hidden = false;
  }

  // ------------------------------------------------------------ canción importada
  function prepararCancion(raiz) {
    const { r, centro } = s;
    const titulo = h('h1', r.titulo);
    centro.replaceChildren(titulo);
    if (!r.cancion) return;           // sin canción no hay botón ni espacio reservado
    const url = Android.urlMedio(r.cancion.archivo);
    const audio = h('audio.audio-cancion', url ? { src: url, preload: 'metadata' } : null);
    raiz.append(audio);
    let abierto = false, arrastrando = false, cuadro;
    const duracion = () => Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (r.cancion.duracion || 0) / 1000;
    const marcha = h('button.control-cancion.marcha-cancion', { type: 'button' });
    const detenerBoton = h('button.control-cancion.detener-cancion', { type: 'button', 'aria-label': 'Detener canción' }, '■');
    const barra = h('input.progreso', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Progreso de la canción' });
    const reloj = h('span.reloj-cancion');
    const pintarEstado = () => {
      marcha.innerHTML = audio.paused ? ICONOS.play : ICONOS.pausa;
      marcha.setAttribute('aria-label', audio.paused ? 'Reproducir canción' : 'Pausar canción');
    };
    const pintarAvance = () => {
      const d = duracion();
      if (!arrastrando) barra.value = d ? Math.round(limitar(audio.currentTime / d, 0, 1) * 1000) : 0;
      barra.style.setProperty('--avance', barra.value / 10 + '%');
      reloj.textContent = `${tiempo(audio.currentTime)} / ${tiempo(d)}`;
    };
    const seguir = () => { pintarAvance(); if (!audio.paused && audio.isConnected) cuadro = requestAnimationFrame(seguir); };
    const reproducir = () => {
      if (!url) { UI.aviso('No se encontró el archivo de la canción.'); return; }
      audio.play().catch(err => { if (err.name !== 'AbortError') UI.aviso('No se pudo reproducir la canción.'); });
    };
    const botonPlay = h('button.boton.primario.play-cancion', { type: 'button', onclick: () => { abierto = true; pintar(); reproducir(); } }, 'Play Canción');
    const pintar = () => {
      pintarEstado(); pintarAvance();
      centro.replaceChildren(...(abierto
        ? [marcha, detenerBoton, h('div.avance-cancion', barra, reloj)]
        : [titulo, botonPlay]));
    };
    const detener = () => {
      audio.pause();
      if (audio.readyState) audio.currentTime = 0;
      abierto = false;
      pintar();
    };
    marcha.addEventListener('click', () => { if (audio.paused) reproducir(); else audio.pause(); });
    detenerBoton.addEventListener('click', detener);
    barra.addEventListener('input', () => { arrastrando = true; audio.currentTime = barra.value / 1000 * duracion(); pintarAvance(); });
    barra.addEventListener('change', () => { arrastrando = false; });
    audio.addEventListener('play', () => { pintarEstado(); seguir(); });
    audio.addEventListener('pause', () => { cancelAnimationFrame(cuadro); pintarEstado(); pintarAvance(); });
    audio.addEventListener('ended', () => { audio.currentTime = 0; pintarEstado(); pintarAvance(); });
    audio.addEventListener('timeupdate', pintarAvance);
    audio.addEventListener('loadedmetadata', pintarAvance);
    s.cancion = audio;
    pintar();
  }

  // ------------------------------------------------------------ metrónomo
  function activarMetro(activo) {
    s.metro.activo = activo;
    s.metroAbiertoAqui = activo;
    if (!activo) Metronomo.detener();
    Datos.fijarAjuste('metronomo', s.metro);
    pintarMetro();
  }

  function pintarMetro() {
    const p = s.panelMetro;
    p.hidden = !s.metro.activo;
    if (p.hidden) { p.replaceChildren(); return; }
    const luz = h('div.luz', { 'aria-hidden': 'true' });
    const pulso = () => { luz.classList.remove('pulso'); void luz.offsetWidth; luz.classList.add('pulso'); };
    const campo = h('input.bpm', { type: 'number', inputmode: 'numeric', min: 30, max: 240, 'aria-label': 'Tempo en BPM' });
    campo.value = s.metro.bpm;
    // Referencia propia: el navegador puede emitir «change» cuando la pantalla ya se está cerrando.
    const metro = s.metro;
    const fijar = v => {
      metro.bpm = limitar(Math.round(Number(v) || metro.bpm), 30, 240);
      campo.value = metro.bpm;
      Metronomo.cambiar(metro.bpm);
      Datos.fijarAjuste('metronomo', metro);
    };
    campo.addEventListener('change', () => fijar(campo.value));
    const paso = (d, texto) => h('button.paso', { type: 'button', 'aria-label': `${d > 0 ? 'Subir' : 'Bajar'} ${Math.abs(d)} BPM`, onclick: () => fijar(metro.bpm + d) }, texto);
    const marcha = h('button.boton.primario.marcha', { type: 'button' });
    const rotulo = () => { marcha.textContent = Metronomo.sonando() ? 'Detener' : 'Iniciar'; };
    marcha.addEventListener('click', () => {
      if (Metronomo.sonando()) Metronomo.detener(); else Metronomo.iniciar(s.metro.bpm, pulso);
      rotulo();
    });
    s.rotuloMetro = rotulo;
    rotulo();
    p.replaceChildren(luz, paso(-5, '−5'), paso(-1, '−'), h('label.caja-bpm', campo, h('span', 'BPM')), paso(1, '+'), paso(5, '+5'), marcha,
      h('button.cerrar', { type: 'button', 'aria-label': 'Desactivar metrónomo', onclick: () => activarMetro(false) }, '✕'));
  }

  function pausar() {
    Metronomo.detener();
    if (s && s.rotuloMetro) s.rotuloMetro();
  }
  /* Botón «atrás»: cierra primero el menú, el zoom o el metrónomo recién abierto. */
  function atras() {
    if (!s) return false;
    if (!s.menu.hidden) { s.menu.hidden = true; return true; }
    if (!s.panelZoom.hidden) { s.panelZoom.hidden = true; return true; }
    if (s.metroAbiertoAqui && s.metro.activo) { activarMetro(false); return true; }
    return false;
  }
  function salir() {
    if (!s) return;
    if (s.cancion) s.cancion.pause();
    Metronomo.detener();
    s.observador.disconnect();
    Android.pantallaCompleta(false);
    s = null;
  }

  return { mostrar, salir, atras, pausar };
})();
