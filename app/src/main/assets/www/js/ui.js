'use strict';
/* Componentes comunes: avisos, ventanas, selector de colores, cuadrícula de posiciones. */
const UI = (() => {
  const capas = [];
  let temporizador;

  function aviso(texto) {
    const a = document.getElementById('aviso');
    a.textContent = texto;
    a.classList.add('visible');
    clearTimeout(temporizador);
    temporizador = setTimeout(() => a.classList.remove('visible'), Math.max(2600, texto.length * 60));
  }

  /*
   * Abre una ventana. op: {titulo, cuerpo, botones:[{texto, clase, accion}], clase, alCancelar}
   * El botón «atrás» o tocar fuera ejecutan alCancelar y cierran.
   */
  function ventana(op) {
    const control = {};
    const caja = h('div.ventana', { role: 'dialog', 'aria-modal': 'true' },
      op.titulo ? h('h2.ventana-titulo', op.titulo) : null,
      h('div.ventana-cuerpo', op.cuerpo),
      op.botones && op.botones.length ? h('div.ventana-botones', op.botones.map(b =>
        h('button.boton', {
          type: 'button', clase: b.clase || 'secundario',
          onclick: () => { if (!b.accion || b.accion() !== false) control.cerrar(); }
        }, b.texto))) : null);
    const fondo = h('div.capa', { clase: op.clase || '' }, caja);
    control.cerrar = () => {
      const i = capas.indexOf(control);
      if (i >= 0) capas.splice(i, 1);
      fondo.remove();
    };
    control.cancelar = () => {
      if (op.alCancelar) op.alCancelar();
      control.cerrar();
    };
    fondo.addEventListener('click', e => { if (e.target === fondo) control.cancelar(); });
    document.getElementById('capas').append(fondo);
    capas.push(control);
    return control;
  }

  const confirmar = (mensaje, textoSi, alAceptar, peligro) => ventana({
    clase: 'centrada',
    cuerpo: h('p.confirmacion', mensaje),
    botones: [
      { texto: 'Cancelar', clase: 'plano' },
      { texto: textoSi, clase: peligro ? 'peligro' : 'primario', accion: alAceptar }
    ]
  });

  const atras = () => { if (!capas.length) return false; capas[capas.length - 1].cancelar(); return true; };
  const cerrarTodo = () => { while (capas.length) capas[capas.length - 1].cerrar(); };

  // ------------------------------------------------------------ colores
  function hsvAHex(hh, s, v) {
    const f = n => {
      const k = (n + hh / 60) % 6;
      return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
    };
    return '#' + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  function hexAHsv(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    let hh = 0;
    if (d) hh = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(hh * 60 + 360) % 360, max ? d / max : 0, max];
  }

  const MUESTRAS = ['#14293E', '#F3F2EE', '#E5BD66', '#FFFFFF', '#B58A32', '#C3CAD2', '#000000', '#C0392B', '#E67E22', '#27AE60', '#2980B9', '#8E44AD'];

  /* op: {titulo, valor (hex|null), porDefecto, permitirDefecto, alCambiar(hex|null)} */
  function selectorColor(op) {
    const inicial = op.valor || null;
    let [tono, sat, brillo] = hexAHsv(inicial || op.porDefecto);
    const punto = h('div.sv-punto');
    const area = h('div.sv', { 'aria-label': 'Saturación y brillo' }, punto);
    const barra = h('input.tono', { type: 'range', min: 0, max: 359, value: Math.round(tono), 'aria-label': 'Tono' });
    const texto = h('input.hex', { type: 'text', maxlength: 7, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Código de color' });
    const muestra = h('div.muestra-grande');
    const pintar = (hex, emitir, desdeTexto) => {
      area.style.backgroundColor = hsvAHex(tono, 1, 1);
      punto.style.left = sat * 100 + '%';
      punto.style.top = (1 - brillo) * 100 + '%';
      muestra.style.background = hex;
      if (!desdeTexto) texto.value = hex;
      if (emitir) op.alCambiar(hex);
    };
    const mover = e => {
      const r = area.getBoundingClientRect();
      sat = limitar((e.clientX - r.left) / r.width, 0, 1);
      brillo = 1 - limitar((e.clientY - r.top) / r.height, 0, 1);
      pintar(hsvAHex(tono, sat, brillo), true);
    };
    area.addEventListener('pointerdown', e => { area.setPointerCapture(e.pointerId); mover(e); });
    area.addEventListener('pointermove', e => { if (e.buttons) mover(e); });
    barra.addEventListener('input', () => { tono = Number(barra.value); pintar(hsvAHex(tono, sat, brillo), true); });
    const elegir = (hex, desdeTexto) => {
      [tono, sat, brillo] = hexAHsv(hex);
      barra.value = Math.round(tono);
      pintar(hex.toUpperCase(), true, desdeTexto);
    };
    texto.addEventListener('input', () => {
      let t = texto.value.trim();
      if (t && t[0] !== '#') t = '#' + t;
      if (esColor(t)) elegir(t, true);
    });
    let control;
    const cuerpo = h('div.selector-color',
      area, barra,
      h('div.fila', muestra, texto),
      h('div.muestras', MUESTRAS.map(c => h('button.muestra', { type: 'button', style: `background:${c}`, 'aria-label': 'Color ' + c, onclick: () => elegir(c) }))),
      op.permitirDefecto === false ? null : h('button.boton.plano.ancho', {
        type: 'button', onclick: () => { op.alCambiar(null); control.cerrar(); }
      }, 'Color predeterminado'));
    pintar((inicial || op.porDefecto).toUpperCase(), false);
    const cancelar = () => op.alCambiar(inicial);
    control = ventana({
      titulo: op.titulo, cuerpo, clase: 'centrada', alCancelar: cancelar,
      botones: [{ texto: 'Cancelar', clase: 'plano', accion: cancelar }, { texto: 'Aceptar', clase: 'primario' }]
    });
    return control;
  }

  /* Fila que muestra un color y abre el selector. */
  function campoColor(etiqueta, obtener, fijar, porDefecto, permitirDefecto) {
    const chip = h('span.chip-color');
    const estado = h('small');
    const refrescar = () => {
      const v = obtener();
      chip.style.background = v || porDefecto();
      estado.textContent = permitirDefecto === false ? (v || porDefecto()) : (v || 'Predeterminado');
    };
    const boton = h('button.campo-color', {
      type: 'button', onclick: () => selectorColor({
        titulo: etiqueta, valor: obtener(), porDefecto: porDefecto(), permitirDefecto,
        alCambiar: v => { fijar(v); refrescar(); }
      })
    }, chip, h('span.campo-color-texto', h('span', etiqueta), estado));
    refrescar();
    boton.refrescar = refrescar;
    return boton;
  }

  // ------------------------------------------------------------ pistones
  const VISTA_COMPLETA = { pistones: true, numeros: true, flechas: true, reps: true };

  /* Dibujo interactivo: tocar un pistón cambia su estado. */
  function pistonesInteractivos(estados, colores, alCambiar) {
    const caja = h('div.interactivo');
    const pintar = () => {
      const g = { w: Dibujo.ANCHO, h: Dibujo.ALTO, formas: Dibujo.pistones(estados(), colores(), Temas.paleta(), 0, 0) };
      caja.replaceChildren(Dibujo.svg(g), ...[0, 1, 2].map(i => h('button.toque', {
        type: 'button', style: `left:${i * 33.333}%`,
        'aria-pressed': String(!!estados()[i]),
        'aria-label': `Pistón ${i + 1}: ${estados()[i] ? 'presionado' : 'levantado'}`,
        onclick: () => alCambiar(i)
      })));
    };
    pintar();
    caja.pintar = pintar;
    return caja;
  }

  /*
   * Cuadrícula de posiciones. Todas se dibujan a la misma escala y el número de orden
   * queda en la esquina superior izquierda de cada tarjeta.
   */
  function cuadricula(registro, alTocar, marcada) {
    const colores = Temas.coloresPistones(registro);
    const paleta = Temas.paleta();
    const dibujos = registro.posiciones.map(p => Dibujo.celda(p, VISTA_COMPLETA, colores, paleta));
    const maximo = Math.max(1, ...dibujos.map(d => d.w));
    return h('div.cuadricula', dibujos.map((d, i) => {
      const s = Dibujo.svg(d);
      s.style.width = `min(${(d.w / maximo * 100).toFixed(2)}%, ${(d.w * 0.52).toFixed(1)}px)`;
      return h('button.posicion', {
        type: 'button', clase: marcada === i ? 'marcada' : '',
        'aria-label': describir(registro.posiciones[i], i),
        'aria-pressed': marcada === undefined ? null : String(marcada === i),
        onclick: () => alTocar(i)
      }, h('span.orden', String(i + 1)), s);
    }));
  }

  function describir(p, i) {
    const on = [1, 2, 3].filter((n, k) => p.p[k]);
    let t = `Posición ${i + 1}: ${on.length ? 'pistones presionados ' + on.join(', ') : 'ningún pistón presionado'}`;
    if (p.flecha) t += `, flecha hacia ${p.flecha.dir}`;
    if (p.rep) t += `, repetir ${p.rep.n} veces`;
    return t;
  }

  function encabezado(titulo, alVolver, derecha) {
    return h('header.barra',
      alVolver ? h('button.volver', { type: 'button', 'aria-label': 'Volver', onclick: alVolver }, '‹') : null,
      h('h1', titulo), derecha || null);
  }

  const tarjeta = (titulo, ...hijos) => h('section.tarjeta', titulo ? h('h2', titulo) : null, ...hijos);

  return { aviso, ventana, confirmar, atras, cerrarTodo, selectorColor, campoColor, pistonesInteractivos, cuadricula, encabezado, tarjeta, hayVentana: () => capas.length > 0 };
})();
