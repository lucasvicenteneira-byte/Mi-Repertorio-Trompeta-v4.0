'use strict';
/* Navegación, eventos nativos y arranque. */
const App = (() => {
  const PANTALLAS = { lista: Lista, detalle: Detalle, editor: Editor, presentar: Presentar, compartir: Compartir, apariencia: Apariencia };
  let pila = [{ nombre: 'lista', params: {} }];
  let visible = null;

  function dibujar(conservarScroll) {
    const cont = document.getElementById('app');
    const previo = cont.querySelector('.contenido');
    const arriba = conservarScroll && previo ? previo.scrollTop : 0;
    const actual = pila[pila.length - 1];
    Medios.pausarTodo();
    if (visible && PANTALLAS[visible].salir) PANTALLAS[visible].salir();
    UI.cerrarTodo();
    cont.replaceChildren();
    visible = actual.nombre;
    cont.dataset.pantalla = actual.nombre;
    PANTALLAS[actual.nombre].mostrar(cont, actual.params);
    const nuevo = cont.querySelector('.contenido');
    if (nuevo) nuevo.scrollTop = arriba || actual.scroll || 0;
  }
  function recordarScroll() {
    const c = document.querySelector('#app .contenido');
    if (c) pila[pila.length - 1].scroll = c.scrollTop;
  }
  function ir(nombre, params) {
    recordarScroll();
    pila.push({ nombre, params: params || {} });
    dibujar();
  }
  function sacar() {
    if (pila.length > 1) pila.pop();
    dibujar();
  }
  function volver() {
    if (visible === 'editor') Editor.atras(); else sacar();
  }
  function inicio() {
    pila = [pila[0]];
    pila[0].scroll = 0;
    dibujar();
  }
  function trasGuardar(id) {
    pila = [pila[0], { nombre: 'detalle', params: { id } }];
    dibujar();
  }

  function confirmarSalida() {
    UI.ventana({
      clase: 'centrada salida',
      cuerpo: h('p.confirmacion', '¿Deseas salir de la aplicación?'),
      botones: [
        { texto: 'Quedarme', clase: 'plano' },
        { texto: 'Salir', clase: 'primario', accion: () => Android.salir() }
      ]
    });
  }

  /*
   * Botón o gesto «atrás» de Android. Cierra, en este orden: ventanas, menús de la pantalla,
   * la pantalla actual y, solo en el menú principal, pregunta si se quiere salir.
   * Devuelve true: la aplicación nunca se cierra sin confirmación.
   */
  function atras() {
    if (UI.atras()) return true;
    if (visible && PANTALLAS[visible].atras && PANTALLAS[visible].atras()) return true;
    if (pila.length > 1) { sacar(); return true; }
    confirmarSalida();
    return true;
  }

  window.onNativo = ev => {
    switch (ev.tipo) {
      case 'audioInicio': case 'audioFin': case 'video':
      case 'cancionInicio': case 'cancion': case 'cancionFin': Editor.evento(ev); break;
      case 'videoCancelado': break;
      case 'error': case 'aviso': UI.aviso(ev.mensaje); break;
      case 'permisoDenegado':
        UI.confirmar(`Se necesita permiso para usar ${ev.permiso}. Si ya lo rechazaste, actívalo en los ajustes de la aplicación.`, 'Abrir ajustes', () => Android.abrirAjustesApp());
        break;
      case 'imagenGuardada': UI.aviso('Imagen guardada en la galería'); break;
      case 'respaldoExportado':
        UI.aviso(ev.faltantes ? `Copia creada, pero faltaban ${ev.faltantes} archivos.` : 'Copia de seguridad creada');
        break;
      case 'respaldoLeido': Apariencia.confirmarImportacion(ev.datos); break;
      case 'respaldoAplicado':
        Datos.cargar(); Temas.aplicar(); inicio(); UI.aviso('Copia restaurada');
        break;
      case 'pausaApp':
        Medios.pausarTodo(); Presentar.pausar(); Editor.guardarBorrador();
        break;
    }
  };

  function arrancar() {
    try {
      Datos.cargar();
    } catch (err) {
      document.getElementById('app').replaceChildren(h('p.fatal', 'No se pudieron abrir tus datos. Cierra la aplicación y vuelve a abrirla. No se ha borrado nada.'));
      return;
    }
    Temas.aplicar();
    const borrador = Datos.ajuste('borrador', null);
    const registro = borrador && normalizarRegistro(borrador.registro);
    dibujar();
    if (registro) {
      if (!borrador.esNuevo && Datos.registros.has(registro.id)) pila.push({ nombre: 'detalle', params: { id: registro.id } });
      ir('editor', { borrador: { registro, esNuevo: !!borrador.esNuevo } });
      UI.aviso('Se recuperó un registro que no habías guardado.');
    }
    if (Datos.cargaCorrecta) {
      const enUso = [...Datos.registros.values()].flatMap(mediosDe).concat(mediosDe(registro));
      Android.limpiarMedios(JSON.stringify(enUso));
    }
    // Android llama a esta función. Debe estar en window: «const App» no crea window.App.
    window.atrasApp = atras;
    Android.listo();
  }

  return { arrancar, ir, volver, sacar, inicio, atras, trasGuardar, redibujar: () => dibujar(true) };
})();

App.arrancar();
