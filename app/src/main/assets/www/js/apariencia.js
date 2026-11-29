'use strict';
/* «Personalizar apariencia», colores de los pistones y copia de seguridad. */
const Apariencia = (() => {
  const MODOS = [
    ['predeterminado', 'Tema predeterminado', 'Azul marino, marfil y dorado.'],
    ['oscuro', 'Tema oscuro', 'Fondos oscuros con detalles dorados.'],
    ['personalizado', 'Tema personalizado', 'Elige el color de cada elemento.']
  ];
  const CAMPOS_PISTONES = [
    ['levantado', 'Pistones levantados', () => '#C3CAD2'], ['presionado', 'Pistones presionados', () => '#D4A94C'],
    ['contorno', 'Contornos', () => '#7E8794'], ['detalle', 'Detalles internos', () => '#9AA2AC']
  ];

  /* conCirculo: solo el panel del menú principal permite cambiar el color de los círculos. */
  function panelPistones(obtener, fijar, conCirculo) {
    const muestra = h('div.muestra-pistones');
    const pintar = () => muestra.replaceChildren(Dibujo.svg({
      w: Dibujo.ANCHO, h: Dibujo.ALTO,
      formas: Dibujo.pistones([false, true, false],
        Object.assign({}, obtener(), { circulo: Temas.pistonesGlobales().circulo }), Temas.paleta(), 0, 0)
    }));
    const lista = conCirculo
      ? CAMPOS_PISTONES.concat([['circulo', 'Círculos de los números', () => Temas.paleta().circulo]]) : CAMPOS_PISTONES;
    const campos = lista.map(([clave, etiqueta, defecto]) => UI.campoColor(etiqueta,
      () => obtener()[clave],
      v => { fijar(Object.assign({}, obtener(), { [clave]: v })); pintar(); }, defecto));
    pintar();
    return h('div.panel-pistones', muestra, campos,
      h('button.boton.plano.ancho.pistones-defecto', {
        type: 'button', onclick: () => {
          const circulo = conCirculo ? null : obtener().circulo || null;
          fijar(Object.assign(normalizarColores({}), { circulo }));
          campos.forEach(c => c.refrescar()); pintar();
        }
      }, 'Color predeterminado'));
  }

  function mostrar(cont) {
    const conf = Temas.configuracion();
    const redibujar = () => App.redibujar();
    cont.append(UI.encabezado('Personalizar apariencia', App.volver),
      h('main.contenido',
        h('div.modos', { role: 'radiogroup' }, MODOS.map(([id, nombre, desc]) => h('button.modo', {
          type: 'button', role: 'radio', 'aria-checked': String(conf.modo === id),
          onclick: () => { Temas.fijarModo(id); redibujar(); }
        }, h('span.radio'), h('span', h('b', nombre), h('small', desc))))),
        conf.modo === 'personalizado' ? UI.tarjeta('Colores del tema',
          Temas.ETIQUETAS.map(([clave, etiqueta]) => UI.campoColor(etiqueta,
            () => Temas.configuracion().colores[clave],
            v => Temas.fijarColor(clave, v),
            () => Temas.CLARO[clave], false)),
          h('button.boton.secundario.ancho.restablecer', {
            type: 'button', onclick: () => UI.confirmar('¿Restablecer los colores predeterminados?', 'Restablecer', () => { Temas.restablecer(); redibujar(); })
          }, 'Restablecer colores predeterminados')) : null,
        UI.tarjeta('Colores de los pistones', panelPistones(Temas.pistonesGlobales, c => Datos.fijarAjuste('pistones', c), true)),
        UI.tarjeta('Copia de seguridad',
          h('p.nota', 'Guarda todos tus registros, audios, canciones y videos en un archivo .zip. Consérvalo fuera del teléfono (Drive, correo o computador).'),
          h('button.boton.secundario.ancho.exportar', { type: 'button', onclick: exportar }, 'Crear copia de seguridad'),
          h('button.boton.plano.ancho.importar', { type: 'button', onclick: () => Android.importarRespaldo() }, 'Restaurar una copia'))));
  }

  const AJUSTES_COPIADOS = ['tema', 'pistones', 'presentar', 'metronomo'];

  function datosDeCopia() {
    const ajustes = {};
    for (const k of AJUSTES_COPIADOS) if (Datos.ajustes[k] !== undefined) ajustes[k] = Datos.ajustes[k];
    return { app: 'mi-repertorio-trompeta', version: 1, fecha: Date.now(), registros: [...Datos.registros.values()], ajustes };
  }
  function exportar() {
    const d = new Date(), dos = n => String(n).padStart(2, '0');
    const nombre = `repertorio-trompeta-${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}.zip`;
    Android.exportarRespaldo(JSON.stringify(datosDeCopia()), nombre);
  }

  function leerCopia(texto) {
    try {
      const d = JSON.parse(texto);
      if (d.app !== 'mi-repertorio-trompeta' || d.version !== 1 || !Array.isArray(d.registros)) return null;
      const registros = d.registros.map(normalizarRegistro);
      if (registros.some(r => !r)) return null;
      return { registros, ajustes: d.ajustes || {} };
    } catch (e) { return null; }
  }

  /* Al combinar nunca se pierde nada: ante dos versiones gana la modificada más recientemente. */
  function planCombinar(actuales, copia) {
    return copia.filter(r => { const a = actuales.get(r.id); return !a || r.modificado > a.modificado; });
  }

  function confirmarImportacion(texto) {
    const c = leerCopia(texto);
    if (!c) { Android.cancelarRespaldo(); UI.aviso('El archivo no es una copia válida de esta aplicación.'); return; }
    const aplicar = reemplazar => {
      const registros = reemplazar ? c.registros : planCombinar(Datos.registros, c.registros);
      const ajustes = {};
      if (reemplazar) for (const k of AJUSTES_COPIADOS) if (typeof c.ajustes[k] === 'string') ajustes[k] = c.ajustes[k];
      Android.aplicarRespaldo(JSON.stringify(registros), JSON.stringify(ajustes), reemplazar);
    };
    UI.ventana({
      titulo: 'Restaurar copia', clase: 'centrada vertical', alCancelar: () => Android.cancelarRespaldo(),
      cuerpo: h('div',
        h('p', `La copia contiene ${c.registros.length === 1 ? '1 registro' : c.registros.length + ' registros'}.`),
        h('p.nota', '«Combinar» conserva lo que ya tienes y añade lo que falta. «Reemplazar todo» borra los registros actuales.')),
      botones: [
        { texto: 'Combinar', clase: 'primario', accion: () => aplicar(false) },
        { texto: 'Reemplazar todo', clase: 'peligro', accion: () => { UI.confirmar('Se borrarán los registros actuales y quedarán solo los de la copia.', 'Reemplazar', () => aplicar(true), true); } },
        { texto: 'Cancelar', clase: 'plano', accion: () => Android.cancelarRespaldo() }
      ]
    });
  }

  return { mostrar, panelPistones, confirmarImportacion, leerCopia, planCombinar, datosDeCopia };
})();
