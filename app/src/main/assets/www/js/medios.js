'use strict';
/* Reproductores de audio y video. */
const Medios = (() => {
  function reproductor(audio) {
    const url = Android.urlMedio(audio.archivo);
    if (!url) return h('p.nota.error', 'No se encontró el archivo de audio.');
    const el = h('audio', { src: url, preload: 'metadata' });
    const boton = h('button.redondo', { type: 'button', 'aria-label': 'Reproducir', html: ICONOS.play });
    const barra = h('input.progreso', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Progreso del audio' });
    const reloj = h('div.reloj');
    const repetir = h('input', { type: 'checkbox' });
    let arrastrando = false;
    const duracion = () => Number.isFinite(el.duration) && el.duration > 0 ? el.duration : (audio.duracion || 0) / 1000;
    const pintar = () => {
      const d = duracion();
      const v = d ? limitar(el.currentTime / d, 0, 1) : 0;
      if (!arrastrando) barra.value = Math.round(v * 1000);
      barra.style.setProperty('--avance', barra.value / 10 + '%');
      reloj.textContent = `${tiempo(el.currentTime)} / ${tiempo(d)}`;
    };
    let cuadro;
    const seguir = () => { pintar(); if (!el.paused && el.isConnected) cuadro = requestAnimationFrame(seguir); };
    boton.addEventListener('click', () => {
      if (el.paused) el.play().catch(() => UI.aviso('No se pudo reproducir el audio.'));
      else el.pause();
    });
    el.addEventListener('play', () => { pausarOtros(el); boton.innerHTML = ICONOS.pausa; boton.setAttribute('aria-label', 'Pausar'); seguir(); });
    el.addEventListener('pause', () => { boton.innerHTML = ICONOS.play; boton.setAttribute('aria-label', 'Reproducir'); cancelAnimationFrame(cuadro); pintar(); });
    el.addEventListener('ended', () => { el.currentTime = 0; pintar(); });
    el.addEventListener('timeupdate', pintar);
    el.addEventListener('loadedmetadata', pintar);
    barra.addEventListener('input', () => {
      arrastrando = true;
      el.currentTime = barra.value / 1000 * duracion();
      pintar();
    });
    barra.addEventListener('change', () => { arrastrando = false; });
    repetir.addEventListener('change', () => { el.loop = repetir.checked; });
    pintar();
    return h('div.reproductor', el, boton,
      h('div.reproductor-datos', barra, reloj, h('label.repetir', repetir, h('span', 'Repetir'))));
  }

  function video(v) {
    const url = Android.urlMedio(v.archivo);
    if (!url) return h('p.nota.error', 'No se encontró el archivo de video.');
    const el = h('video', { src: url + '#t=0.05', controls: true, preload: 'metadata', playsinline: true, controlslist: 'nofullscreen nodownload noremoteplayback', disablepictureinpicture: true });
    const boton = h('button.boton.secundario.ancho', { type: 'button' }, '▶ Reproducir video');
    boton.addEventListener('click', () => {
      if (el.paused) el.play().catch(() => UI.aviso('No se pudo reproducir el video.'));
      else el.pause();
    });
    el.addEventListener('play', () => { pausarOtros(el); boton.textContent = '❚❚ Pausar video'; });
    el.addEventListener('pause', () => { boton.textContent = '▶ Reproducir video'; });
    return h('div.video', el, boton);
  }

  const pausarTodo = () => document.querySelectorAll('audio, video').forEach(m => m.pause());
  const pausarOtros = actual => document.querySelectorAll('audio, video').forEach(m => { if (m !== actual) m.pause(); });

  /* Comprueba que un archivo importado realmente se pueda reproducir. Devuelve su duración en ms o null. */
  function comprobar(archivo) {
    return new Promise(listo => {
      const url = Android.urlMedio(archivo);
      if (!url) { listo(null); return; }
      const el = new Audio();
      let plazo;
      const fin = valor => { clearTimeout(plazo); el.onloadedmetadata = el.onerror = null; el.removeAttribute('src'); el.load(); listo(valor); };
      el.onloadedmetadata = () => fin(Number.isFinite(el.duration) ? Math.round(el.duration * 1000) : 0);
      el.onerror = () => fin(null);
      plazo = setTimeout(() => fin(null), 15000);
      el.preload = 'metadata';
      el.src = url;
    });
  }

  return { reproductor, video, pausarTodo, comprobar };
})();
