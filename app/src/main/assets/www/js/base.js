'use strict';
/* Utilidades, modelo de datos y acceso al almacenamiento nativo. */

const CATEGORIAS = [
  { id: 'himnos', nombre: 'Himnos', singular: 'Himno', buscar: 'Buscar himno por título' },
  { id: 'alabanzas', nombre: 'Alabanzas', singular: 'Alabanza', buscar: 'Buscar alabanza por título' },
  { id: 'otros', nombre: 'Otros', singular: 'Otro', buscar: 'Buscar en Otros por título' }
];
const categoria = id => CATEGORIAS.find(c => c.id === id) || CATEGORIAS[2];

const LIMITES = { flecha: { min: 0.6, max: 1.4, def: 1 }, rep: { min: 0.7, max: 1.4, def: 1 } };

/** Crea un elemento: h('div.clase', {atributos}, hijos...) */
function h(selector, props, ...hijos) {
  const [etiqueta, ...clases] = selector.split('.');
  const e = document.createElement(etiqueta || 'div');
  if (clases.length) e.className = clases.join(' ');
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
    hijos.unshift(props);
    props = null;
  }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = !!v;
    else if (k === 'clase') e.className += ' ' + v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const hijo of hijos.flat(Infinity)) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    e.append(hijo instanceof Node ? hijo : String(hijo));
  }
  return e;
}

const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const copiar = o => JSON.parse(JSON.stringify(o));
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fecha(ms) {
  const d = new Date(ms);
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}
function tiempo(segundos) {
  const s = Math.max(0, Math.round(segundos || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
const sinAcentos = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const textoPosiciones = n => n === 1 ? '1 posición' : `${n} posiciones`;

const esColor = c => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
const colorONulo = c => esColor(c) ? c.toUpperCase() : null;
const nombreMedio = n => typeof n === 'string' && /^[A-Za-z0-9_-]{1,80}\.(m4a|mp4|mp3|wav|aac|ogg|oga|opus|flac|webm|3gp)$/.test(n);

function normalizarColores(c) {
  if (!c || typeof c !== 'object') return null;
  return {
    levantado: colorONulo(c.levantado), presionado: colorONulo(c.presionado),
    contorno: colorONulo(c.contorno), detalle: colorONulo(c.detalle), circulo: colorONulo(c.circulo)
  };
}
function normalizarPosicion(p) {
  const f = p && p.flecha, r = p && p.rep;
  const tam = (v, l) => limitar(Number(v) || l.def, l.min, l.max);
  return {
    id: String((p && p.id) || nuevoId()),
    p: [0, 1, 2].map(i => !!(p && p.p && p.p[i])),
    flecha: f && (f.dir === 'arriba' || f.dir === 'abajo') ? {
      dir: f.dir, diseno: [1, 2, 3].includes(f.diseno) ? f.diseno : 1,
      color: colorONulo(f.color), tam: tam(f.tam, LIMITES.flecha)
    } : null,
    rep: r && Number.isInteger(r.n) && r.n >= 2 && r.n <= 10 ? {
      n: r.n, color: colorONulo(r.color), tam: tam(r.tam, LIMITES.rep)
    } : null
  };
}
/** Valida y completa un registro. Devuelve null si no es utilizable. */
function normalizarRegistro(r) {
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id) return null;
  return {
    id: r.id,
    categoria: categoria(r.categoria).id,
    titulo: String(r.titulo || ''),
    creado: Number(r.creado) || Date.now(),
    modificado: Number(r.modificado) || Number(r.creado) || Date.now(),
    posiciones: Array.isArray(r.posiciones) ? r.posiciones.map(normalizarPosicion) : [],
    audio: r.audio && nombreMedio(r.audio.archivo)
      ? { archivo: r.audio.archivo, duracion: Number(r.audio.duracion) || 0 } : null,
    video: r.video && nombreMedio(r.video.archivo) ? { archivo: r.video.archivo } : null,
    cancion: r.cancion && nombreMedio(r.cancion.archivo)
      ? { archivo: r.cancion.archivo, nombre: String(r.cancion.nombre || 'Canción'), duracion: Number(r.cancion.duracion) || 0 } : null,
    enlace: String(r.enlace || ''),
    apuntes: String(r.apuntes || ''),
    coloresPistones: normalizarColores(r.coloresPistones)
  };
}
const mediosDe = r => ['audio', 'video', 'cancion'].map(k => r && r[k] && r[k].archivo).filter(Boolean);

/** Devuelve una dirección web válida (http/https) o null. Cadena vacía = sin enlace. */
function normalizarEnlace(texto) {
  let t = String(texto || '').trim();
  if (!t) return '';
  if (/\s/.test(t)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
  try {
    const u = new URL(t);
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname.includes('.')) return null;
    return t;
  } catch (e) {
    return null;
  }
}

const Datos = {
  registros: new Map(),
  ajustes: {},
  cargaCorrecta: false,
  cargar() {
    this.registros.clear();
    this.ajustes = {};
    this.cargaCorrecta = false;
    const d = JSON.parse(Android.cargar());
    if (!d.ok) throw new Error('No se pudo abrir la base de datos');
    let completos = true;
    for (const texto of d.registros) {
      try {
        const r = normalizarRegistro(JSON.parse(texto));
        if (r) this.registros.set(r.id, r); else completos = false;
      } catch (e) { completos = false; }
    }
    this.ajustes = d.ajustes || {};
    this.cargaCorrecta = completos;
  },
  guardar(r) {
    if (!Android.guardarRegistro(r.id, JSON.stringify(r))) return false;
    this.registros.set(r.id, copiar(r));
    return true;
  },
  borrar(id) {
    const r = this.registros.get(id);
    if (!r || !Android.borrarRegistro(id)) return false;
    this.registros.delete(id);
    mediosDe(r).forEach(m => Android.borrarMedio(m));
    return true;
  },
  ajuste(clave, porDefecto) {
    try {
      const v = this.ajustes[clave];
      return v === undefined ? porDefecto : JSON.parse(v);
    } catch (e) { return porDefecto; }
  },
  fijarAjuste(clave, valor) {
    const texto = JSON.stringify(valor);
    this.ajustes[clave] = texto;
    return Android.guardarAjuste(clave, texto);
  },
  deCategoria(id, busqueda) {
    const q = sinAcentos(busqueda || '');
    return [...this.registros.values()]
      .filter(r => r.categoria === id && (!q || sinAcentos(r.titulo).includes(q)))
      .sort((a, b) => b.creado - a.creado);
  }
};

const ICONOS = {
  ajustes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 .1-1 7.6 7.6 0 0 0-.1-1l2.1-1.6a.5.5 0 0 0 .1-.7l-2-3.4a.5.5 0 0 0-.6-.2l-2.5 1a7.4 7.4 0 0 0-1.7-1l-.4-2.6a.5.5 0 0 0-.5-.5h-4a.5.5 0 0 0-.5.5L9 5.1a7.4 7.4 0 0 0-1.7 1l-2.5-1a.5.5 0 0 0-.6.2l-2 3.4a.5.5 0 0 0 .1.7L4.4 11a7.6 7.6 0 0 0-.1 1 7.6 7.6 0 0 0 .1 1l-2.1 1.6a.5.5 0 0 0-.1.7l2 3.4c.1.2.4.3.6.2l2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.6c0 .3.2.5.5.5h4c.2 0 .5-.2.5-.5l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1c.2.1.5 0 .6-.2l2-3.4a.5.5 0 0 0-.1-.7L19.4 13zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>',
  pausa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'
};
