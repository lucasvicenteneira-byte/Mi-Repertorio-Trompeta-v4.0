'use strict';
/* Genera una imagen PNG con todas las posiciones, en orden de lectura (izquierda a derecha, de arriba abajo). */
const Compartir = (() => {
  const MAX_PIXELES = 14e6, MAX_LADO = 8000;

  function lineas(ctx, texto, ancho) {
    const salida = [];
    let actual = '';
    for (let palabra of texto.split(/\s+/)) {
      const prueba = actual ? actual + ' ' + palabra : palabra;
      if (ctx.measureText(prueba).width <= ancho) { actual = prueba; continue; }
      if (actual) salida.push(actual);
      // Palabras más largas que la línea se cortan en trozos.
      while (ctx.measureText(palabra).width > ancho) {
        let n = palabra.length;
        while (n > 1 && ctx.measureText(palabra.slice(0, n)).width > ancho) n--;
        salida.push(palabra.slice(0, n));
        palabra = palabra.slice(n);
      }
      actual = palabra;
    }
    if (actual) salida.push(actual);
    return salida;
  }

  function generar(r) {
    const colores = Temas.coloresPistones(r), paleta = Temas.paleta();
    const celdas = r.posiciones.map((p, i) => Dibujo.celda(p, { numero: i + 1, pistones: true, flechas: true, reps: true }, colores, paleta));
    const n = celdas.length;
    const columnas = n <= 4 ? Math.max(1, n) : n <= 12 ? 4 : n <= 35 ? 5 : n <= 60 ? 6 : Math.min(14, Math.ceil(Math.sqrt(n * 1.1)));
    const SEP = 12, M = 28;
    const celdaW = Math.max(...celdas.map(c => c.w)) + 8;
    const celdaH = Math.max(...celdas.map(c => c.h)) + 4;
    const filas = Math.ceil(n / columnas);
    const anchoRejilla = columnas * celdaW + (columnas - 1) * SEP;
    const ancho = Math.max(640, anchoRejilla + M * 2);

    const lienzo = document.createElement('canvas');
    const ctx = lienzo.getContext('2d');
    const fuente = `700 38px ${Dibujo.FUENTE}`;
    ctx.font = fuente;
    const titulo = lineas(ctx, r.titulo, ancho - M * 2);
    const cabecera = 34 + titulo.length * 46;
    const alto = cabecera + M + filas * celdaH + (filas - 1) * SEP + M;
    const escala = Math.min(2, Math.sqrt(MAX_PIXELES / (ancho * alto)), MAX_LADO / Math.max(ancho, alto));
    lienzo.width = Math.round(ancho * escala);
    lienzo.height = Math.round(alto * escala);
    ctx.scale(escala, escala);

    ctx.fillStyle = paleta.fondo;
    ctx.fillRect(0, 0, ancho, alto);
    const tema = Temas.colores();
    ctx.fillStyle = tema.encabezado;
    ctx.fillRect(0, 0, ancho, cabecera);
    ctx.fillStyle = Temas.sobre(tema.encabezado);
    ctx.font = fuente;
    ctx.textBaseline = 'alphabetic';
    titulo.forEach((l, i) => ctx.fillText(l, M, 54 + i * 46));

    const inicioX = (ancho - anchoRejilla) / 2;
    celdas.forEach((c, i) => {
      const x = inicioX + (i % columnas) * (celdaW + SEP);
      const y = cabecera + M + Math.floor(i / columnas) * (celdaH + SEP);
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, y, celdaW, celdaH, 14) : ctx.rect(x, y, celdaW, celdaH);
      ctx.fillStyle = paleta.suave;
      ctx.fill();
      ctx.strokeStyle = paleta.borde;
      ctx.lineWidth = 2;
      ctx.stroke();
      // El número queda arriba a la izquierda de la tarjeta; el dibujo, centrado.
      const [numero, ...resto] = c.formas;
      Dibujo.lienzo(ctx, { formas: [Object.assign({}, numero, { x: 10, y: 24 })] }, x, y);
      Dibujo.lienzo(ctx, { formas: resto }, x + (celdaW - c.w) / 2, y + 2);
    });
    return { lienzo, columnas, filas };
  }

  function mostrar(cont, { id }) {
    const r = Datos.registros.get(id);
    if (!r || !r.posiciones.length) { App.volver(); return; }
    const marco = h('div.vista-imagen', h('p.nota', 'Generando imagen…'));
    let base64 = null;
    const con = accion => () => base64 ? accion() : UI.aviso('La imagen todavía se está generando.');
    cont.append(UI.encabezado('Compartir', App.volver),
      h('main.contenido', marco),
      h('footer.pie.acciones',
        h('button.boton.secundario.guardar-galeria', { type: 'button', onclick: con(() => Android.guardarImagen(base64, r.titulo)) }, 'Guardar en galería'),
        h('button.boton.primario.enviar', { type: 'button', onclick: con(() => Android.compartirImagen(base64, r.titulo)) }, 'Compartir')));
    setTimeout(() => {
      try {
        const url = generar(r).lienzo.toDataURL('image/png');
        base64 = url.slice(url.indexOf(',') + 1);
        marco.replaceChildren(h('img', { src: url, alt: `Imagen con las posiciones de ${r.titulo}` }));
      } catch (err) {
        marco.replaceChildren(h('p.nota.error', 'No se pudo generar la imagen.'));
      }
    }, 30);
  }

  return { mostrar, generar };
})();
