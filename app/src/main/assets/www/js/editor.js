'use strict';
/* Creación y edición de registros. Los cambios se guardan como borrador hasta pulsar «Guardar». */
const Editor = (() => {
  let e = null;      // estado de la sesión de edición
  let temporizador;

  function registroVacio(cat) {
    const ahora = Date.now();
    return normalizarRegistro({ id: nuevoId(), categoria: cat, titulo: '', creado: ahora });
  }

  /* El borrador permite recuperar el trabajo si Android cierra la app (p. ej. al usar la cámara). */
  function guardarBorrador() {
    clearTimeout(temporizador);
    if (e) Datos.fijarAjuste('borrador', { registro: e.r, esNuevo: e.esNuevo });
  }
  const borradorDiferido = () => { clearTimeout(temporizador); temporizador = setTimeout(guardarBorrador, 350); };

  const original = () => e && Datos.registros.get(e.r.id);
  const huboCambios = () => {
    const o = original() || registroVacio(e.r.categoria);
    const limpio = x => JSON.stringify(Object.assign({}, x, { id: '', creado: 0, modificado: 0, categoria: e.esNuevo ? '' : x.categoria }));
    return limpio(o) !== limpio(e.r);
  };

  /* Borra un archivo solo si el registro ya guardado no lo utiliza. */
  function soltarMedio(nombre) {
    if (nombre && !mediosDe(original()).includes(nombre)) Android.borrarMedio(nombre);
  }

  function terminar() {
    clearTimeout(temporizador);
    e = null;
    Datos.fijarAjuste('borrador', null);
  }

  function mostrar(cont, params) {
    if (!e) {
      const borrador = params.borrador;
      if (borrador) {
        e = { r: borrador.registro, esNuevo: borrador.esNuevo };
      } else if (params.id && Datos.registros.has(params.id)) {
        e = { r: copiar(Datos.registros.get(params.id)), esNuevo: false };
      } else {
        e = { r: registroVacio(params.categoria), esNuevo: true };
      }
      Object.assign(e, { nueva: [false, false, false], grabando: false, importando: false, inicio: 0 });
    }
    const r = e.r;

    // Categoría y título
    const cats = h('div.segmentos', { role: 'radiogroup', 'aria-label': 'Categoría' });
    const pintarCats = () => cats.replaceChildren(...CATEGORIAS.map(c => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(r.categoria === c.id),
      onclick: () => { r.categoria = c.id; pintarCats(); guardarBorrador(); }
    }, c.nombre)));
    pintarCats();
    const titulo = h('input.campo.titulo-registro', {
      type: 'text', maxlength: 160, placeholder: 'Título (obligatorio)', value: r.titulo, 'aria-label': 'Título',
      oninput: ev => { r.titulo = ev.target.value; ev.target.classList.remove('invalido'); borradorDiferido(); }
    });

    // Posiciones
    const constructor = UI.pistonesInteractivos(() => e.nueva, () => Temas.coloresPistones(r), i => {
      e.nueva[i] = !e.nueva[i];
      constructor.pintar();
    });
    const contador = h('h2');
    const vista = h('div');
    e.pintarPosiciones = () => {
      contador.textContent = `Posiciones (${r.posiciones.length})`;
      vista.replaceChildren(r.posiciones.length
        ? h('div', h('p.nota', 'Toca una posición para editarla, moverla o eliminarla.'), UI.cuadricula(r, abrirPosicion))
        : h('p.nota', 'Aún no has agregado posiciones.'));
      constructor.pintar();
    };

    const zonaAudio = h('div'), zonaVideo = h('div'), zonaCancion = h('div');
    e.pintarCancion = () => pintarCancion(zonaCancion);
    e.pintarAudio = () => pintarAudio(zonaAudio);
    e.pintarVideo = () => pintarVideo(zonaVideo);

    const enlace = h('input.campo.enlace-campo', {
      type: 'url', inputmode: 'url', placeholder: 'https://…', value: r.enlace, 'aria-label': 'Enlace de la canción',
      autocomplete: 'off', spellcheck: 'false',
      oninput: ev => { r.enlace = ev.target.value; ev.target.classList.remove('invalido'); borradorDiferido(); }
    });
    const apuntes = h('textarea.campo.apuntes-campo', {
      rows: 6, placeholder: 'Indicaciones, cambios de ritmo, recordatorios…', 'aria-label': 'Apuntes',
      oninput: ev => { r.apuntes = ev.target.value; borradorDiferido(); }
    });
    apuntes.value = r.apuntes;

    cont.append(
      UI.encabezado(e.esNuevo ? 'Nuevo registro' : 'Editar', App.volver),
      h('main.contenido.editor',
        UI.tarjeta('Categoría', cats),
        UI.tarjeta('Título', titulo),
        h('section.tarjeta.tarjeta-posiciones', contador,
          h('p.nota', 'Toca los pistones que se presionan y confirma la posición.'),
          constructor,
          h('button.boton.primario.ancho.agregar', {
            type: 'button', onclick: () => {
              r.posiciones.push(normalizarPosicion({ p: e.nueva }));
              e.nueva = [false, false, false];
              guardarBorrador();
              e.pintarPosiciones();
              UI.aviso(`Posición ${r.posiciones.length} agregada`);
            }
          }, '+ Agregar posición'),
          h('button.boton.plano.ancho', { type: 'button', onclick: abrirColores }, 'Colores de los pistones'),
          vista),
        UI.tarjeta('Audio grabado', zonaAudio),
        UI.tarjeta('Canción', zonaCancion),
        UI.tarjeta('Enlace al video de la canción', enlace,
          h('button.boton.plano', {
            type: 'button', onclick: () => {
              const u = normalizarEnlace(enlace.value);
              if (u) Android.abrirEnlace(u); else UI.aviso('Escribe un enlace válido.');
            }
          }, 'Abrir enlace')),
        UI.tarjeta('Video grabado', zonaVideo),
        UI.tarjeta('Apuntes', apuntes),
        e.esNuevo ? null : h('button.boton.peligro.ancho.eliminar-registro', { type: 'button', onclick: eliminarRegistro }, 'Eliminar registro')),
      h('footer.pie', h('button.boton.primario.grande', { type: 'button', onclick: () => guardar(false) }, 'Guardar')));

    e.pintarPosiciones();
    e.pintarAudio();
    e.pintarVideo();
    e.pintarCancion();
    guardarBorrador();
  }

  // ------------------------------------------------------------ audio y video
  let reloj;
  function pintarAudio(zona) {
    clearInterval(reloj);
    const r = e.r;
    if (e.grabando) {
      const t = h('span.cronometro', tiempo((Date.now() - e.inicio) / 1000));
      reloj = setInterval(() => { if (!e || !e.grabando) clearInterval(reloj); else t.textContent = tiempo((Date.now() - e.inicio) / 1000); }, 250);
      zona.replaceChildren(h('div.grabando', h('span.punto-grabando'), h('span', 'Grabando…'), t),
        h('button.boton.secundario.ancho', { type: 'button', onclick: () => Android.detenerAudio() }, '■ Detener grabación'));
    } else if (r.audio) {
      zona.replaceChildren(Medios.reproductor(r.audio), h('div.fila-botones',
        h('button.boton.secundario', {
          type: 'button', onclick: () => UI.confirmar('La nueva grabación reemplazará a la actual cuando termines.', 'Volver a grabar', pedirAudio)
        }, 'Volver a grabar'),
        h('button.boton.peligro', {
          type: 'button', onclick: () => UI.confirmar('¿Eliminar la grabación de audio?', 'Eliminar', () => {
            soltarMedio(r.audio.archivo); r.audio = null; guardarBorrador(); e.pintarAudio();
          }, true)
        }, 'Eliminar grabación')));
    } else {
      zona.replaceChildren(h('button.boton.secundario.ancho', { type: 'button', onclick: pedirAudio }, '● Grabar audio'));
    }
  }
  function pedirAudio() {
    Medios.pausarTodo();
    Android.iniciarAudio();
  }

  function pintarVideo(zona) {
    const r = e.r;
    const grabar = () => { Medios.pausarTodo(); guardarBorrador(); Android.grabarVideo(); };
    if (r.video) {
      zona.replaceChildren(Medios.video(r.video), h('div.fila-botones',
        h('button.boton.secundario', {
          type: 'button', onclick: () => UI.confirmar('El nuevo video reemplazará al actual cuando termines de grabarlo.', 'Volver a grabar', grabar)
        }, 'Volver a grabar'),
        h('button.boton.peligro', {
          type: 'button', onclick: () => UI.confirmar('¿Eliminar el video grabado?', 'Eliminar', () => {
            soltarMedio(r.video.archivo); r.video = null; guardarBorrador(); e.pintarVideo();
          }, true)
        }, 'Eliminar video')));
    } else {
      zona.replaceChildren(h('p.nota', 'Se abrirá la cámara del teléfono: allí inicias y detienes la grabación.'),
        h('button.boton.secundario.ancho', { type: 'button', onclick: grabar }, '● Grabar video'));
    }
  }

  // ------------------------------------------------------------ canción importada del teléfono
  function pintarCancion(zona) {
    const r = e.r;
    const agregar = () => {
      if (e.importando) return;
      Medios.pausarTodo(); guardarBorrador(); Android.agregarCancion(r.id);
    };
    const partes = [];
    if (r.cancion) {
      partes.push(h('p.nombre-cancion', r.cancion.nombre), Medios.reproductor(r.cancion));
      if (!e.importando) {
        partes.push(h('div.fila-botones',
          h('button.boton.secundario.reemplazar-cancion', { type: 'button', onclick: agregar }, 'Reemplazar canción'),
          h('button.boton.peligro.eliminar-cancion', {
            type: 'button', onclick: () => UI.confirmar('¿Eliminar la canción agregada? El archivo original de tu teléfono no se toca.', 'Eliminar', () => {
              Medios.pausarTodo(); soltarMedio(r.cancion.archivo); r.cancion = null; guardarBorrador(); e.pintarCancion();
            }, true)
          }, 'Eliminar canción')));
      }
    }
    if (e.importando) partes.push(h('p.nota.importando', { role: 'status' }, 'Importando canción…'));
    else if (!r.cancion) partes.push(h('button.boton.secundario.ancho.agregar-cancion', { type: 'button', onclick: agregar }, 'Agregar Canción'));
    zona.replaceChildren(...partes);
  }

  async function recibirCancion(ev) {
    const sesion = e;
    // Si ya no se está editando ese registro, la copia no pertenece a nadie y se borra.
    if (!sesion || sesion.r.id !== ev.registro) { Android.borrarMedio(ev.archivo); return; }
    sesion.importando = true; sesion.pintarCancion();
    const duracion = await Medios.comprobar(ev.archivo);
    if (e !== sesion) { Android.borrarMedio(ev.archivo); return; }
    sesion.importando = false;
    if (duracion === null) {
      Android.borrarMedio(ev.archivo);
      UI.aviso('Este audio no se puede reproducir en la aplicación. Prueba con MP3, M4A, WAV, AAC u OGG.');
    } else {
      const anterior = sesion.r.cancion && sesion.r.cancion.archivo;
      Medios.pausarTodo();
      sesion.r.cancion = { archivo: ev.archivo, nombre: ev.nombre, duracion };
      soltarMedio(anterior);
      guardarBorrador();
      UI.aviso('Canción agregada');
    }
    sesion.pintarCancion();
  }

  /* Respuestas de la parte nativa. */
  function evento(ev) {
    if (ev.tipo === 'cancion') { recibirCancion(ev); return; }
    if (!e) return;
    const r = e.r;
    if (ev.tipo === 'cancionInicio' || ev.tipo === 'cancionFin') {
      if (ev.registro !== r.id) return;
      e.importando = ev.tipo === 'cancionInicio';
      e.pintarCancion();
    } else if (ev.tipo === 'audioInicio') {
      e.grabando = true; e.inicio = Date.now();
      e.pintarAudio();
    } else if (ev.tipo === 'audioFin') {
      e.grabando = false;
      if (ev.archivo) {
        const anterior = r.audio && r.audio.archivo;
        r.audio = { archivo: ev.archivo, duracion: ev.duracion };
        soltarMedio(anterior);
        guardarBorrador();
      }
      e.pintarAudio();
    } else if (ev.tipo === 'video') {
      const anterior = r.video && r.video.archivo;
      r.video = { archivo: ev.archivo };
      soltarMedio(anterior);
      guardarBorrador();
      e.pintarVideo();
    }
  }

  // ------------------------------------------------------------ edición de una posición
  function abrirPosicion(indiceInicial) {
    const r = e.r;
    const copia = copiar(r.posiciones);
    let indice = indiceInicial;
    const actual = () => r.posiciones[indice];
    const cuerpo = h('div.editor-posicion');
    let control;

    const previa = h('div.previa');
    const pintarPrevia = () => {
      const s = Dibujo.svg(Dibujo.celda(actual(), { numero: indice + 1, pistones: true, flechas: true, reps: true }, Temas.coloresPistones(r), Temas.paleta()));
      previa.replaceChildren(s);
    };
    const refrescar = () => { pintarPrevia(); e.pintarPosiciones(); guardarBorrador(); };

    function deslizador(etiqueta, obj, limites) {
      const valor = h('output', Math.round(obj.tam * 100) + '%');
      const barra = h('input', {
        type: 'range', min: limites.min * 100, max: limites.max * 100, step: 5, 'aria-label': etiqueta,
        oninput: () => { obj.tam = barra.value / 100; valor.textContent = barra.value + '%'; refrescar(); }
      });
      barra.value = Math.round(obj.tam * 100);
      return h('div.deslizador', h('div.deslizador-titulo', h('span', etiqueta), valor), barra,
        h('div.limites', h('span', `Mínimo ${limites.min * 100}%`),
          h('button.enlace-boton', {
            type: 'button', onclick: () => { barra.value = limites.def * 100; barra.dispatchEvent(new Event('input')); }
          }, 'Predeterminado'),
          h('span', `Máximo ${limites.max * 100}%`)));
    }

    function pintar() {
      const p = actual();
      control && (control.titulo.textContent = `Posición ${indice + 1} de ${r.posiciones.length}`);
      const pist = UI.pistonesInteractivos(() => actual().p, () => Temas.coloresPistones(r), i => {
        actual().p[i] = !actual().p[i]; pist.pintar(); refrescar();
      });
      const mover = destino => {
        const [m] = r.posiciones.splice(indice, 1);
        indice = destino;
        r.posiciones.splice(indice, 0, m);
        pintar(); refrescar();
      };
      const lugar = h('select.campo.mover-a', { 'aria-label': 'Mover al lugar', onchange: ev => mover(Number(ev.target.value)) },
        r.posiciones.map((_, i) => h('option', { value: i }, `Lugar ${i + 1}`)));
      lugar.value = String(indice);

      const flecha = h('select.campo.sel-flecha', {
        'aria-label': 'Flecha',
        onchange: ev => {
          const dir = ev.target.value;
          p.flecha = dir ? Object.assign({ diseno: 1, color: null, tam: LIMITES.flecha.def }, p.flecha, { dir }) : null;
          pintar(); refrescar();
        }
      }, h('option', { value: '' }, 'Ninguna'), h('option', { value: 'arriba' }, 'Flecha hacia arriba'), h('option', { value: 'abajo' }, 'Flecha hacia abajo'));
      flecha.value = p.flecha ? p.flecha.dir : '';

      const rep = h('select.campo.sel-rep', {
        'aria-label': 'Repeticiones',
        onchange: ev => {
          const n = Number(ev.target.value);
          p.rep = n ? Object.assign({ color: null, tam: LIMITES.rep.def }, p.rep, { n }) : null;
          pintar(); refrescar();
        }
      }, h('option', { value: '' }, 'Ninguna'), [2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => h('option', { value: n }, 'X' + n)));
      rep.value = p.rep ? String(p.rep.n) : '';

      cuerpo.replaceChildren(
        previa,
        h('h3', 'Pistones'), pist,
        h('h3', 'Orden'),
        h('div.fila-botones.orden-botones',
          h('button.boton.secundario', { type: 'button', disabled: indice === 0, onclick: () => mover(indice - 1) }, '◀ Antes'),
          h('button.boton.secundario', { type: 'button', disabled: indice === r.posiciones.length - 1, onclick: () => mover(indice + 1) }, 'Después ▶')),
        lugar,
        h('h3', 'Flecha'), flecha,
        p.flecha ? h('div.opciones-extra',
          h('div.disenos', { role: 'radiogroup', 'aria-label': 'Diseño de la flecha' }, [1, 2, 3].map(d => h('button', {
            type: 'button', role: 'radio', 'aria-checked': String(p.flecha.diseno === d),
            onclick: () => { p.flecha.diseno = d; pintar(); refrescar(); }
          }, Dibujo.iconoFlecha(d, p.flecha.dir, p.flecha.color || Temas.paleta().flecha), h('span', Dibujo.DISENOS[d].nombre)))),
          UI.campoColor('Color de la flecha', () => p.flecha.color, v => { p.flecha.color = v; refrescar(); pintar(); }, () => Temas.paleta().flecha),
          deslizador('Tamaño de la flecha', p.flecha, LIMITES.flecha)) : null,
        h('h3', 'Repeticiones'), rep,
        p.rep ? h('div.opciones-extra',
          UI.campoColor('Color de la repetición', () => p.rep.color, v => { p.rep.color = v; refrescar(); }, () => Temas.paleta().rep),
          deslizador('Tamaño de la repetición', p.rep, LIMITES.rep)) : null,
        h('button.boton.peligro.ancho.eliminar-posicion', {
          type: 'button', onclick: () => UI.confirmar(`¿Eliminar la posición ${indice + 1}?`, 'Eliminar', () => {
            r.posiciones.splice(indice, 1);
            control.cerrar(); e.pintarPosiciones(); guardarBorrador();
          }, true)
        }, 'Eliminar posición'));
      pintarPrevia();
    }

    const revertir = () => { r.posiciones = copia; e.pintarPosiciones(); guardarBorrador(); };
    pintar();
    control = UI.ventana({
      titulo: `Posición ${indice + 1} de ${r.posiciones.length}`, cuerpo, clase: 'hoja',
      botones: [{ texto: 'Cancelar', clase: 'plano', accion: revertir }, { texto: 'Listo', clase: 'primario' }]
    });
    control.titulo = cuerpo.closest('.ventana').querySelector('.ventana-titulo');
  }

  // ------------------------------------------------------------ colores de los pistones
  function abrirColores() {
    const r = e.r;
    const antes = { propios: copiar(r.coloresPistones), globales: Temas.pistonesGlobales() };
    const cuerpo = h('div');
    const aplicar = () => { e.pintarPosiciones(); guardarBorrador(); };
    function pintar() {
      const propios = !!r.coloresPistones;
      cuerpo.replaceChildren(
        h('div.segmentos', { role: 'radiogroup', 'aria-label': 'Aplicar a' },
          h('button', { type: 'button', role: 'radio', 'aria-checked': String(!propios), onclick: () => { r.coloresPistones = null; aplicar(); pintar(); } }, 'Toda la app'),
          h('button', { type: 'button', role: 'radio', 'aria-checked': String(propios), onclick: () => { r.coloresPistones = Object.assign(Temas.pistonesGlobales(), { circulo: null }); aplicar(); pintar(); } }, 'Solo esta canción')),
        h('p.nota', propios ? 'Estos colores se guardan con esta canción.' : 'Los cambios se aplican de inmediato a las canciones sin colores propios.'),
        Apariencia.panelPistones(
          () => r.coloresPistones || Temas.pistonesGlobales(),
          c => {
            if (r.coloresPistones) r.coloresPistones = c;
            else Datos.fijarAjuste('pistones', c);
            aplicar();
          }));
    }
    pintar();
    const revertir = () => {
      r.coloresPistones = antes.propios;
      Datos.fijarAjuste('pistones', antes.globales);
      aplicar();
    };
    UI.ventana({
      titulo: 'Colores de los pistones', cuerpo, clase: 'hoja',
      botones: [{ texto: 'Cancelar', clase: 'plano', accion: revertir }, { texto: 'Listo', clase: 'primario' }]
    });
  }

  // ------------------------------------------------------------ guardar, eliminar y salir
  /* alSalir: true cuando se guarda desde la pregunta de «atrás»; vuelve a la pantalla anterior. */
  function guardar(alSalir) {
    if (e.grabando) { UI.aviso('Detén la grabación antes de guardar.'); return; }
    if (e.importando) { UI.aviso('Espera a que termine de importarse la canción.'); return; }
    const r = e.r;
    const campoTitulo = document.querySelector('.titulo-registro');
    if (!r.titulo.trim()) {
      campoTitulo.classList.add('invalido');
      campoTitulo.scrollIntoView({ block: 'center' });
      campoTitulo.focus();
      UI.aviso('Escribe un título para guardar el registro.');
      return;
    }
    const url = normalizarEnlace(r.enlace);
    if (url === null) {
      const campo = document.querySelector('.enlace-campo');
      campo.classList.add('invalido');
      campo.scrollIntoView({ block: 'center' });
      UI.aviso('El enlace no es válido. Corrígelo o bórralo.');
      return;
    }
    const anterior = original();
    const final = normalizarRegistro(Object.assign(copiar(r), { titulo: r.titulo.trim(), enlace: url, modificado: Date.now() }));
    const viejos = mediosDe(anterior);
    if (!Datos.guardar(final)) { UI.aviso('No se pudo guardar. Revisa el espacio disponible.'); return; }
    viejos.filter(m => !mediosDe(final).includes(m)).forEach(m => Android.borrarMedio(m));
    Datos.fijarAjuste('categoria', final.categoria);
    terminar();
    UI.aviso('Registro guardado');
    if (alSalir === true) App.sacar(); else App.trasGuardar(final.id);
  }

  function eliminarRegistro() {
    UI.confirmar('Se eliminarán el registro, sus posiciones y sus grabaciones. No se puede deshacer.', 'Eliminar', () => {
      if (e.grabando) { UI.aviso('Detén la grabación primero.'); return; }
      const id = e.r.id;
      mediosDe(e.r).forEach(soltarMedio);
      if (!Datos.borrar(id)) { UI.aviso('No se pudo eliminar.'); return; }
      terminar();
      App.inicio();
      UI.aviso('Registro eliminado');
    }, true);
  }

  /* Botón «atrás». Devuelve true porque el editor decide cuándo se puede salir. */
  function atras() {
    if (!e) return false;
    if (e.grabando) { UI.aviso('Detén la grabación antes de salir.'); return true; }
    const salir = () => {
      mediosDe(e.r).forEach(soltarMedio);
      terminar();
      App.sacar();
    };
    if (!huboCambios() && !e.importando) { salir(); return true; }
    UI.ventana({
      clase: 'centrada vertical',
      cuerpo: h('p.confirmacion', 'Tienes cambios sin guardar. ¿Qué deseas hacer?'),
      botones: [
        { texto: 'Guardar y salir', clase: 'primario', accion: () => guardar(true) },
        { texto: 'Descartar cambios', clase: 'peligro', accion: salir },
        { texto: 'Continuar editando', clase: 'plano' }
      ]
    });
    return true;
  }

  const salirDePantalla = () => clearInterval(reloj);

  return { mostrar, evento, atras, guardarBorrador: () => e && guardarBorrador(), salir: salirDePantalla };
})();
