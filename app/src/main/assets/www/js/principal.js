'use strict';
/* Pantalla principal (lista por categorías) y detalle de un registro. */
const Lista = (() => {
  const busquedas = { himnos: '', alabanzas: '', otros: '' };
  const actual = () => categoria(Datos.ajuste('categoria', 'himnos')).id;

  function mostrar(cont) {
    const lista = h('div.lista');
    const buscador = h('input.buscador', { type: 'search', autocomplete: 'off', enterkeyhint: 'search' });
    const pestanas = h('nav.pestanas', { role: 'tablist' });

    const pintarLista = () => {
      const cat = categoria(actual());
      const q = busquedas[cat.id];
      const registros = Datos.deCategoria(cat.id, q);
      if (!registros.length) {
        lista.replaceChildren(h('p.vacio', q.trim()
          ? `No hay resultados en ${cat.nombre}.`
          : `Todavía no hay registros guardados en ${cat.nombre}.`));
        return;
      }
      lista.replaceChildren(...registros.map(r => h('button.registro', { type: 'button', onclick: () => App.ir('detalle', { id: r.id }) },
        h('span.registro-titulo', r.titulo),
        h('span.registro-datos',
          r.audio || r.cancion ? h('span.insignia', '♪ Con audio') : null,
          h('span', textoPosiciones(r.posiciones.length))),
        h('span.registro-fecha', `Creado el ${fecha(r.creado)}`))));
    };
    const pintar = () => {
      const cat = categoria(actual());
      pestanas.replaceChildren(...CATEGORIAS.map(c => h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(c.id === cat.id),
        onclick: () => { Datos.fijarAjuste('categoria', c.id); pintar(); }
      }, c.nombre)));
      buscador.placeholder = cat.buscar;
      buscador.setAttribute('aria-label', cat.buscar);
      buscador.value = busquedas[cat.id];
      pintarLista();
    };
    buscador.addEventListener('input', () => { busquedas[actual()] = buscador.value; pintarLista(); });
    buscador.addEventListener('keydown', e => { if (e.key === 'Enter') buscador.blur(); });

    cont.append(
      UI.encabezado('Mi Repertorio de Trompeta', null, h('button.icono', {
        type: 'button', 'aria-label': 'Personalizar apariencia', html: ICONOS.ajustes, onclick: () => App.ir('apariencia')
      })),
      h('main.contenido', pestanas, buscador, lista),
      h('footer.pie', h('button.boton.primario.grande', {
        type: 'button', onclick: () => App.ir('editor', { categoria: actual() })
      }, '+ Añadir Himno')));
    pintar();
  }
  return { mostrar };
})();

const Detalle = (() => {
  const marcas = new Map();

  function mostrar(cont, { id }) {
    const r = Datos.registros.get(id);
    if (!r) { App.volver(); return; }

    const posiciones = h('div');
    const pintarPosiciones = () => {
      const marcada = marcas.has(id) ? marcas.get(id) : -1;
      posiciones.replaceChildren(UI.cuadricula(r, i => {
        if (marcas.get(id) === i) marcas.delete(id); else marcas.set(id, i);
        pintarPosiciones();
      }, marcada));
    };
    if (r.posiciones.length) pintarPosiciones();

    const conPosiciones = accion => () => r.posiciones.length ? accion() : UI.aviso('Este registro todavía no tiene posiciones.');

    cont.append(
      UI.encabezado(categoria(r.categoria).singular, App.volver),
      h('main.contenido.detalle',
        h('div.cabecera-registro', h('h2', r.titulo), h('p', `Creado el ${fecha(r.creado)}`)),
        UI.tarjeta('Audio grabado', r.audio ? Medios.reproductor(r.audio)
          : h('p.nota', 'No hay audio grabado. Puedes añadirlo en Editar.')),
        r.cancion ? UI.tarjeta('Canción', h('p.nombre-cancion', r.cancion.nombre), Medios.reproductor(r.cancion)) : null,
        UI.tarjeta('Enlace al video de la canción', r.enlace
          ? [h('p.enlace', r.enlace), h('button.boton.secundario', { type: 'button', onclick: () => Android.abrirEnlace(r.enlace) }, 'Abrir enlace')]
          : h('p.nota', 'No hay un enlace guardado.')),
        UI.tarjeta(`Posiciones (${r.posiciones.length})`, r.posiciones.length
          ? [h('p.nota', 'Toca una posición para marcar por dónde vas.'), posiciones]
          : h('p.nota', 'No hay posiciones. Puedes añadirlas en Editar.')),
        UI.tarjeta('Video grabado', r.video ? Medios.video(r.video) : h('p.nota', 'No hay video grabado.')),
        UI.tarjeta('Apuntes', r.apuntes.trim() ? h('p.apuntes', r.apuntes) : h('p.nota', 'No hay apuntes.'))),
      h('footer.pie.acciones',
        h('button.boton.secundario', { type: 'button', onclick: () => App.ir('editor', { id }) }, 'Editar'),
        h('button.boton.primario', { type: 'button', onclick: conPosiciones(() => App.ir('presentar', { id })) }, 'Presentar'),
        h('button.boton.secundario', { type: 'button', onclick: conPosiciones(() => App.ir('compartir', { id })) }, 'Compartir')));
  }
  return { mostrar };
})();
