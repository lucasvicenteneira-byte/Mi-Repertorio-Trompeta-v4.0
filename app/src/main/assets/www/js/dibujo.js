'use strict';
/*
 * Dibujo de pistones, flechas y repeticiones. Una sola descripción geométrica sirve para
 * la pantalla (SVG) y para la imagen compartida (canvas), así ambas son idénticas.
 */
const Dibujo = (() => {
  const FUENTE = "Roboto, 'Noto Sans', system-ui, sans-serif";
  const ANCHO = 124, ALTO = 135;
  const CENTROS = [20, 62, 104];
  const ALTO_SIN_NUMEROS = 104;                          // alto del dibujo cuando se ocultan sus números
  const FILA = [17, 55, 93], ANCHO_FILA = 112, ALTO_FILA = 36;  // números sin dibujo

  const DISENOS = {
    1: { nombre: 'Sólida', d: 'M14 0 L28 17 H19.5 V40 H8.5 V17 H0 Z', relleno: true },
    2: { nombre: 'Fina', d: 'M14 37 L14 4 M4 14 L14 3 L24 14', grosor: 5 },
    3: { nombre: 'Doble', d: 'M4 18 L14 7 L24 18 M4 33 L14 22 L24 33', grosor: 6.5 }
  };

  const BASE = {
    levantado: { cuerpo: ['#ACB4BD', '#EEF0F3', '#A8B0BA'], contorno: '#7E8794', tallo: '#9AA2AC', tapa: '#FBFBFA' },
    presionado: { cuerpo: ['#A57624', '#F0CF7C', '#9A6C1D'], contorno: '#76500F', tallo: '#B58A32', tapa: '#B8862E' }
  };

  const aRgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const aHex = v => '#' + v.map(x => Math.round(limitar(x, 0, 255)).toString(16).padStart(2, '0')).join('');
  const mezclar = (a, b, t) => aHex(aRgb(a).map((x, i) => x + (aRgb(b)[i] - x) * t));

  function estilo(presionado, colores) {
    const nombre = presionado ? 'presionado' : 'levantado';
    const e = Object.assign({}, BASE[nombre], { anchoContorno: 1, opacidadContorno: 0.55 });
    const c = colores || {};
    if (c[nombre]) {
      e.cuerpo = [mezclar(c[nombre], '#000000', 0.2), mezclar(c[nombre], '#FFFFFF', 0.5), mezclar(c[nombre], '#000000', 0.25)];
      if (presionado) e.tapa = mezclar(c[nombre], '#000000', 0.12);
      e.contorno = mezclar(c[nombre], '#000000', 0.42);
      e.tallo = mezclar(c[nombre], '#000000', 0.12);
    }
    if (c.contorno) { e.contorno = c.contorno; e.anchoContorno = 1.8; e.opacidadContorno = 1; }
    if (c.detalle) { e.tallo = c.detalle; e.tapa = c.detalle; }
    return e;
  }

  /*
   * Número de un pistón: presionado = su número (1, 2 o 3) dentro de un círculo; sin presionar = 0.
   * El círculo se ve siempre que el número se muestre; su color se elige en «Personalizar apariencia».
   */
  function numeroPiston(presionado, i, cx, cy, colores, paleta) {
    const propio = colores && colores.circulo;
    const fondo = propio || paleta.circulo;
    const s = [];
    if (presionado) s.push({ t: 'elipse', cx, cy, rx: 17, ry: 17, fill: fondo, parte: 'circulo' });
    s.push({
      t: 'texto', x: cx, y: cy + 7.5, texto: presionado ? String(i + 1) : '0', tam: 21, peso: 700, ancla: 'middle', parte: 'numero',
      fill: presionado ? (propio ? Temas.sobre(fondo) : paleta.circuloTexto) : paleta.numero
    });
    return s;
  }

  /* Primitivas de los tres pistones, desplazadas a (x, y). */
  function pistones(estados, colores, paleta, x, y, conNumeros = true) {
    const s = [];
    CENTROS.forEach((c, i) => {
      const on = !!estados[i];
      const e = estilo(on, colores);
      const cx = x + c;
      const tapaY = y + (on ? 31 : 10);
      s.push({ t: 'rect', x: cx - 4, y: tapaY + 7, w: 8, h: y + 46 - tapaY - 7, r: 1, fill: e.tallo });
      s.push({ t: 'elipse', cx, cy: tapaY, rx: 13.5, ry: 7.5, fill: e.tapa, stroke: e.contorno, sw: 3.6 });
      s.push({ t: 'rect', x: cx - 13.5, y: y + 44, w: 27, h: 55, r: 6, grad: e.cuerpo, stroke: e.contorno, sw: e.anchoContorno, so: e.opacidadContorno });
      if (conNumeros) s.push(...numeroPiston(on, i, cx, y + 117, colores, paleta));
    });
    return s;
  }

  const anchoRep = r => String('X' + r.n).length * 26 * r.tam * 0.64;

  function flecha(f, paleta, cx, y) {
    const d = DISENOS[f.diseno] || DISENOS[1];
    const s = f.tam * 1.0;
    const color = f.color || paleta.flecha;
    const abajo = f.dir === 'abajo';
    const p = { t: 'trazo', d: d.d, tx: cx - 14 * s, ty: abajo ? y + 40 * s : y, sx: s, sy: abajo ? -s : s };
    if (d.relleno) p.fill = color; else { p.stroke = color; p.sw = d.grosor; }
    return p;
  }

  const repeticion = (r, paleta, cx, base) =>
    ({ t: 'texto', x: cx, y: base, texto: 'X' + r.n, tam: 26 * r.tam, peso: 800, fill: r.color || paleta.rep, ancla: 'middle' });

  /* Ancho de la columna derecha; 0 cuando no hay nada que mostrar (no se reserva espacio). */
  function anchoLateral(pos, op) {
    const f = op.flechas && pos.flecha, r = op.reps && pos.rep;
    if (!f && !r) return 0;
    return Math.ceil(Math.max(f ? 28 * pos.flecha.tam + 4 : 0, r ? anchoRep(pos.rep) : 0)) + 4;
  }

  /* Ancho reservado para el número de orden cuando no hay dibujo ni fila de números. */
  const anchoNumero = total => Math.max(34, String(total).length * 15 + 8);

  const altoFlecha = (pos, op) => op.flechas && pos.flecha ? 40 * pos.flecha.tam : 0;
  const altoRep = (pos, op) => op.reps && pos.rep ? 26 * pos.rep.tam : 0;
  const conNumeros = op => op.numeros !== false;

  /* Alto de las celdas sin dibujo: igual para toda la secuencia, según lo que se muestre. */
  function altoCompacto(posiciones, op) {
    const fila = conNumeros(op);
    let alto = fila ? (op.numero ? 24 : 0) + ALTO_FILA : 34;
    for (const p of posiciones) {
      const f = altoFlecha(p, op), r = altoRep(p, op);
      alto = Math.max(alto, f + r + (f && r ? 8 : 0) + 6);
    }
    return Math.ceil(alto);
  }

  /*
   * Celda de una posición. op: {numero, pistones, numeros, flechas, reps, altoCompacto, lateralComun, anchoNum}
   * numero: número de orden a dibujar (o false). numeros: números 0/1/2/3 de los pistones.
   * Distribución fija: flecha arriba a la derecha, repetición abajo a la derecha.
   */
  function celda(pos, op, colores, paleta) {
    const M = 6;
    const s = [];
    const lateral = anchoLateral(pos, op);
    let ancho, alto;
    if (op.pistones) {
      const top = M + (op.numero ? 24 : 0);
      const cuerpo = conNumeros(op) ? ALTO : ALTO_SIN_NUMEROS;
      if (op.numero) s.push({ t: 'texto', x: M, y: M + 17, texto: String(op.numero), tam: 21, peso: 700, fill: paleta.orden, ancla: 'start', parte: 'orden' });
      s.push(...pistones(pos.p, colores, paleta, M, top, conNumeros(op)));
      const cx = M + ANCHO + lateral / 2;
      if (op.flechas && pos.flecha) s.push(flecha(pos.flecha, paleta, cx, top + 2));
      if (op.reps && pos.rep) s.push(repeticion(pos.rep, paleta, cx, top + cuerpo - 7));
      ancho = M * 2 + ANCHO + lateral;
      alto = top + cuerpo + M;
      return { w: ancho, h: alto, formas: s };
    }
    // Sin dibujo: la columna derecha usa un ancho común para que flechas y repeticiones queden alineadas.
    const interior = op.altoCompacto || altoCompacto([pos], op);
    const derecha = lateral ? Math.max(lateral, op.lateralComun || 0) : 0;
    const rt = altoRep(pos, op), ft = altoFlecha(pos, op);
    let base, repBase;
    if (conNumeros(op)) {
      if (op.numero) s.push({ t: 'texto', x: M, y: M + 17, texto: String(op.numero), tam: 21, peso: 700, fill: paleta.orden, ancla: 'start', parte: 'orden' });
      const cy = M + (op.numero ? 24 : 0) + 18;
      // Los números van siempre de izquierda a derecha (pistones 1, 2 y 3), en cualquier orden de lectura.
      FILA.forEach((x, i) => s.push(...numeroPiston(!!pos.p[i], i, M + x, cy, colores, paleta)));
      base = ANCHO_FILA;
      repBase = Math.max(cy + 9, M + (ft ? ft + 6 : 0) + rt * 0.75);
    } else {
      if (op.numero) s.push({ t: 'texto', x: M, y: M + 22, texto: String(op.numero), tam: 25, peso: 700, fill: paleta.orden, ancla: 'start', parte: 'orden' });
      base = op.numero ? Math.max(op.anchoNum || 0, anchoNumero(op.numero)) : 0;
      repBase = ft ? M + interior - 4 : Math.max(M + 22, M + rt * 0.75 + 2);
    }
    const cx = M + base + Math.max(derecha, lateral) / 2;
    if (op.flechas && pos.flecha) s.push(flecha(pos.flecha, paleta, cx, M + 2));
    if (op.reps && pos.rep) s.push(repeticion(pos.rep, paleta, cx, repBase));
    ancho = M * 2 + Math.max(base + derecha, 40);
    alto = interior + M * 2;
    return { w: ancho, h: alto, formas: s };
  }

  const NS = 'http://www.w3.org/2000/svg';
  let serie = 0;
  function svg(g, clase) {
    const raiz = document.createElementNS(NS, 'svg');
    raiz.setAttribute('viewBox', `0 0 ${g.w} ${g.h}`);
    if (clase) raiz.setAttribute('class', clase);
    const crear = (n, a) => {
      const e = document.createElementNS(NS, n);
      for (const [k, v] of Object.entries(a)) if (v !== undefined) e.setAttribute(k, v);
      return e;
    };
    for (const f of g.formas) {
      let relleno = f.fill || 'none';
      if (f.grad) {
        const id = 'g' + (++serie);
        const grad = crear('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 0 });
        f.grad.forEach((c, i) => grad.append(crear('stop', { offset: [0, 0.45, 1][i], 'stop-color': c })));
        raiz.append(grad);
        relleno = `url(#${id})`;
      }
      const trazo = { fill: relleno, stroke: f.stroke, 'stroke-width': f.stroke ? f.sw : undefined, 'stroke-opacity': f.so };
      let e;
      if (f.t === 'rect') e = crear('rect', Object.assign({ x: f.x, y: f.y, width: f.w, height: f.h, rx: f.r }, trazo));
      else if (f.t === 'elipse') e = crear('ellipse', Object.assign({ cx: f.cx, cy: f.cy, rx: f.rx, ry: f.ry }, trazo));
      else if (f.t === 'trazo') {
        e = crear('path', Object.assign({ d: f.d, transform: `translate(${f.tx} ${f.ty}) scale(${f.sx} ${f.sy})`, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, trazo));
        e.setAttribute('data-parte', 'flecha');
      } else {
        e = crear('text', { x: f.x, y: f.y, 'font-size': f.tam, 'font-weight': f.peso, 'font-family': FUENTE, 'text-anchor': f.ancla, fill: f.fill });
        e.textContent = f.texto;
      }
      if (f.parte) e.setAttribute('data-parte', f.parte);
      raiz.append(e);
    }
    return raiz;
  }

  function lienzo(ctx, g, x, y) {
    ctx.save();
    ctx.translate(x, y);
    for (const f of g.formas) {
      ctx.save();
      if (f.t === 'texto') {
        ctx.font = `${f.peso} ${f.tam}px ${FUENTE}`;
        ctx.textAlign = f.ancla === 'middle' ? 'center' : 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = f.fill;
        ctx.fillText(f.texto, f.x, f.y);
      } else {
        let camino;
        if (f.t === 'trazo') {
          ctx.translate(f.tx, f.ty);
          ctx.scale(f.sx, f.sy);
          camino = new Path2D(f.d);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
        } else {
          camino = new Path2D();
          if (f.t === 'elipse') camino.ellipse(f.cx, f.cy, f.rx, f.ry, 0, 0, Math.PI * 2);
          else {
            const r = Math.min(f.r || 0, f.w / 2, f.h / 2);
            camino.moveTo(f.x + r, f.y);
            camino.arcTo(f.x + f.w, f.y, f.x + f.w, f.y + f.h, r);
            camino.arcTo(f.x + f.w, f.y + f.h, f.x, f.y + f.h, r);
            camino.arcTo(f.x, f.y + f.h, f.x, f.y, r);
            camino.arcTo(f.x, f.y, f.x + f.w, f.y, r);
            camino.closePath();
          }
        }
        let relleno = f.fill;
        if (f.grad) {
          relleno = ctx.createLinearGradient(f.x, 0, f.x + f.w, 0);
          f.grad.forEach((c, i) => relleno.addColorStop([0, 0.45, 1][i], c));
        }
        if (relleno) { ctx.fillStyle = relleno; ctx.fill(camino); }
        if (f.stroke) {
          ctx.globalAlpha = f.so === undefined ? 1 : f.so;
          ctx.strokeStyle = f.stroke;
          ctx.lineWidth = f.sw;
          ctx.stroke(camino);
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /* Icono de una flecha para los botones de selección de diseño. */
  function iconoFlecha(diseno, dir, color) {
    const f = flecha({ dir, diseno, color, tam: 1 }, { flecha: color }, 18, 4);
    return svg({ w: 36, h: 48, formas: [f] }, 'icono-flecha');
  }

  return { celda, svg, lienzo, pistones, anchoLateral, altoCompacto, anchoNumero, iconoFlecha, mezclar, DISENOS, ANCHO, ALTO, BASE, FUENTE };
})();
