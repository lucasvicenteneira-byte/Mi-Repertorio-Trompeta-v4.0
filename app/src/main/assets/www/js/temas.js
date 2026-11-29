'use strict';
/* Temas de la aplicación y colores de los pistones. */
const Temas = (() => {
  const CLARO = {
    fondo: '#F3F2EE', tarjetas: '#FFFFFF', encabezado: '#14293E', primario: '#E5BD66', secundario: '#14293E',
    titulos: '#14293E', textos: '#5A6675', bordes: '#DEDAD2', indicadores: '#B58A32', menus: '#FFFFFF', seleccion: '#14293E'
  };
  const OSCURO = {
    fondo: '#0A1420', tarjetas: '#152537', encabezado: '#102033', primario: '#E5BD66', secundario: '#2D4B6C',
    titulos: '#F4F1E8', textos: '#B9C5D3', bordes: '#2C425A', indicadores: '#E5BD66', menus: '#1B2F45', seleccion: '#E5BD66'
  };
  const ETIQUETAS = [
    ['fondo', 'Fondo principal'], ['tarjetas', 'Tarjetas'], ['encabezado', 'Encabezados'],
    ['primario', 'Botones principales'], ['secundario', 'Botones secundarios'], ['titulos', 'Títulos'],
    ['textos', 'Textos'], ['bordes', 'Bordes'], ['indicadores', 'Indicadores'], ['menus', 'Menús'],
    ['seleccion', 'Elementos seleccionados']
  ];

  function configuracion() {
    const c = Datos.ajuste('tema', {});
    const propios = {};
    for (const [k] of ETIQUETAS) propios[k] = colorONulo(c.colores && c.colores[k]) || CLARO[k];
    return { modo: ['predeterminado', 'oscuro', 'personalizado'].includes(c.modo) ? c.modo : 'predeterminado', colores: propios };
  }
  function colores() {
    const c = configuracion();
    return c.modo === 'oscuro' ? OSCURO : c.modo === 'personalizado' ? c.colores : CLARO;
  }

  function luminancia(hex) {
    const [r, g, b] = [1, 3, 5].map(i => {
      const x = parseInt(hex.slice(i, i + 2), 16) / 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const razon = (a, b) => { const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  /* Texto claro u oscuro, el que mejor se lea sobre el fondo indicado. */
  const sobre = fondo => razon(fondo, '#FFFFFF') >= razon(fondo, '#1F1705') ? '#FFFFFF' : '#1F1705';

  function paleta() {
    const c = colores();
    return {
      orden: c.textos, numero: c.textos, circulo: c.seleccion, circuloTexto: sobre(c.seleccion),
      flecha: c.titulos, rep: c.indicadores,
      fondo: c.fondo, tarjeta: c.tarjetas, suave: Dibujo.mezclar(c.tarjetas, c.fondo, 0.45), borde: c.bordes,
      titulo: c.titulos
    };
  }

  function aplicar() {
    const c = colores();
    const oscuro = luminancia(c.tarjetas) < 0.25;
    const vars = {
      '--fondo': c.fondo, '--tarjeta': c.tarjetas, '--encabezado': c.encabezado, '--sobre-encabezado': sobre(c.encabezado),
      '--primario': c.primario, '--sobre-primario': sobre(c.primario), '--secundario': c.secundario,
      '--sobre-secundario': sobre(c.secundario), '--titulos': c.titulos, '--textos': c.textos, '--bordes': c.bordes,
      '--indicadores': c.indicadores, '--menus': c.menus, '--seleccion': c.seleccion, '--sobre-seleccion': sobre(c.seleccion),
      '--suave': paleta().suave,
      '--insignia': Dibujo.mezclar(c.tarjetas, oscuro ? c.indicadores : '#E5BD66', oscuro ? 0.22 : 0.35),
      '--sobre-insignia': Dibujo.mezclar(c.indicadores, oscuro ? '#FFFFFF' : '#000000', oscuro ? 0.25 : 0.42),
      '--peligro': oscuro ? '#FF9B8F' : '#A82F23'
    };
    // En el tema original se usan exactamente los tonos de la referencia para la insignia.
    if (configuracion().modo === 'predeterminado') {
      vars['--insignia'] = '#F8E9C6';
      vars['--sobre-insignia'] = '#6E4D0C';
    }
    for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
    document.documentElement.style.colorScheme = oscuro ? 'dark' : 'light';
    Android.colores(c.encabezado, c.fondo, luminancia(c.encabezado) > 0.4, luminancia(c.fondo) > 0.4);
  }

  function fijarModo(modo) {
    const c = configuracion();
    c.modo = modo;
    Datos.fijarAjuste('tema', c);
    aplicar();
  }
  function fijarColor(clave, valor) {
    const c = configuracion();
    c.colores[clave] = valor || CLARO[clave];
    Datos.fijarAjuste('tema', c);
    aplicar();
  }
  function restablecer() {
    const c = configuracion();
    c.colores = Object.assign({}, CLARO);
    Datos.fijarAjuste('tema', c);
    aplicar();
  }

  const pistonesGlobales = () => normalizarColores(Datos.ajuste('pistones', null)) || normalizarColores({});
  /*
   * Una canción puede tener colores propios; si no, usa los de la aplicación.
   * El color de los círculos de los números es siempre el elegido en el menú principal.
   */
  const coloresPistones = registro => {
    const globales = pistonesGlobales();
    return registro && registro.coloresPistones
      ? Object.assign({}, registro.coloresPistones, { circulo: globales.circulo }) : globales;
  };

  return { CLARO, OSCURO, ETIQUETAS, configuracion, colores, paleta, aplicar, fijarModo, fijarColor, restablecer, sobre, pistonesGlobales, coloresPistones };
})();
