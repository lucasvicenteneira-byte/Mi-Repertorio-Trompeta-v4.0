/* SOLO PARA PRUEBAS en navegador: imita el objeto "Android" que ofrece MainActivity.java. */
(() => {
  const leer = () => JSON.parse(localStorage.getItem('sim') || '{"registros":{},"ajustes":{},"medios":[]}');
  const escribir = d => localStorage.setItem('sim', JSON.stringify(d));
  const emitir = ev => setTimeout(() => window.onNativo(ev), 20);
  const muestras = new URL('../../../../../pruebas/muestras/', location.href).href;
  const llamadas = window.__llamadas = [];
  let grabando = 0, n = 0;
  const crearMedio = (pref, ext) => { const d = leer(); const nombre = `${pref}_prueba${Date.now()}_${++n}.${ext}`; d.medios.push(nombre); escribir(d); return nombre; };
  const base = {
    listo() {},
    cargar() { const d = leer(); return JSON.stringify({ ok: true, registros: Object.values(d.registros), ajustes: d.ajustes }); },
    guardarRegistro(id, json) { const d = leer(); d.registros[id] = json; escribir(d); return true; },
    borrarRegistro(id) { const d = leer(); const hay = id in d.registros; delete d.registros[id]; escribir(d); return hay; },
    guardarAjuste(k, v) { const d = leer(); d.ajustes[k] = v; escribir(d); return true; },
    // Cada archivo simulado apunta a la muestra de su mismo formato («roto» imita un audio ilegible).
    urlMedio(nombre) {
      if (!leer().medios.includes(nombre)) return '';
      return muestras + (nombre.startsWith('can_roto') ? 'roto.mp3' : 'muestra.' + nombre.split('.').pop());
    },
    // window.__selector decide qué «elige» el usuario: {formato, nombre} | 'cancelar' | 'esperar'.
    agregarCancion(registro) {
      const s = window.__selector || { formato: 'mp3', nombre: 'Cancion de prueba.mp3' };
      if (s === 'cancelar') return;
      emitir({ tipo: 'cancionInicio', registro });
      const entregar = (o = {}) => {
        const q = Object.assign({}, s, o);
        const archivo = crearMedio(q.roto ? 'can_roto' : 'can', q.formato || 'mp3');
        window.onNativo({ tipo: 'cancion', registro, archivo, nombre: q.nombre || 'Cancion.mp3' });
      };
      if (s.esperar) window.__entregar = entregar; else setTimeout(entregar, 40);
    },
    salir() {},
    borrarMedio(nombre) { const d = leer(); d.medios = d.medios.filter(x => x !== nombre); escribir(d); },
    limpiarMedios() {},
    iniciarAudio() { grabando = Date.now(); emitir({ tipo: 'audioInicio' }); },
    detenerAudio() { emitir({ tipo: 'audioFin', archivo: crearMedio('aud', 'm4a'), duracion: 4000 }); },
    grabarVideo() { emitir({ tipo: 'video', archivo: crearMedio('vid', 'mp4') }); },
    abrirEnlace() {}, abrirAjustesApp() {}, pantallaCompleta() {}, colores() {},
    guardarImagen(b64) { window.__imagen = b64; emitir({ tipo: 'imagenGuardada' }); },
    compartirImagen(b64) { window.__imagen = b64; },
    exportarRespaldo(datos) { localStorage.setItem('copia', datos); emitir({ tipo: 'respaldoExportado', faltantes: 0 }); },
    importarRespaldo() { emitir({ tipo: 'respaldoLeido', datos: localStorage.getItem('copia') }); },
    aplicarRespaldo(regs, ajustes, reemplazar) {
      const d = leer(); if (reemplazar) d.registros = {};
      for (const r of JSON.parse(regs)) d.registros[r.id] = JSON.stringify(r);
      Object.assign(d.ajustes, JSON.parse(ajustes)); escribir(d); emitir({ tipo: 'respaldoAplicado' });
    },
    cancelarRespaldo() {}
  };
  window.Android = {};
  for (const [k, f] of Object.entries(base)) window.Android[k] = (...a) => { llamadas.push([k, ...a]); return f(...a); };
})();
