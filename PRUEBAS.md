# Pruebas realizadas y resultados (actualización del 29-11-2026)

Resultado automático: **49 de 49** en navegador, **6 de 6** (copia de seguridad) y **4 de 4**
(reglas de importación de canciones) en Java.

## Qué significa cada estado

- **Navegador**: comprobado automáticamente en Google Chrome con `pruebas/probar_interfaz.py`.
  La parte Android (selector de archivos, almacenamiento, cierre de la app) se sustituye por un
  simulador (`pruebas/simulador.js`).
- **Java**: ejecutado de verdad con Java estándar (`pruebas/PruebaRespaldo.java`, `pruebas/PruebaCanciones.java`).
- **Pendiente en teléfono**: NO comprobado. Hay que probarlo con el APK instalado.

No se compiló ningún APK: el equipo de desarrollo no tenía el SDK de Android. El código Java solo
se revisó compilándolo contra clases sustitutas escritas a mano, lo que detecta errores de
sintaxis y coherencia, pero no garantiza que compile con el SDK real. El flujo de GitHub Actions
no se ha ejecutado desde aquí.

## Error de la versión anterior: «atrás» cerraba la aplicación

Android preguntaba a la interfaz con `window.App`, que no existía, y por eso cerraba la app desde
cualquier pantalla. Las pruebas anteriores no lo detectaron porque llamaban a la interfaz por otro
camino. Ahora la prueba toma la misma instrucción escrita en `MainActivity.java` y la ejecuta.

## Actualización (secciones 16.3 a 21 y PDF)

| Comprobación | Resultado |
|---|---|
| «0» en pistones sin presionar; círculos también en Presentar; color del círculo en el menú principal | Navegador: correcto |
| Visualización: 4 interruptores con ejemplo, 16 combinaciones, X2–X10 siempre visibles, restablecer, datos intactos | Navegador: correcto en ambos órdenes |
| Elección de visualización de la versión anterior conservada | Navegador: correcto |
| Posiciones pegadas a la izquierda en Presentar | Navegador: correcto |
| Orden por columnas y por filas, con zoom, varios tamaños y giro | Navegador: correcto |
| Colores del tema predeterminado sin cambios; tema oscuro y personalizado | Navegador: correcto |
| Agregar Canción: cancelar, importar, reproducir, pausar, guardar, reabrir, reemplazar, eliminar | Navegador: correcto. **Selector y copia real de archivos: pendiente en teléfono** |
| MP3, M4A, WAV, AAC, OGG, Opus, FLAC | Reproducción en Chrome: correcta. **En el teléfono: pendiente** |
| Archivo dañado rechazado; sin archivos sobrantes | Navegador: correcto |
| La canción no reemplaza la grabación; ambas en la copia de seguridad | Navegador: correcto |
| Play Canción solo con canción; no cambia posiciones, zoom ni orden; sin conexión | Navegador: correcto |
| Canción y metrónomo independientes; se detiene al salir o en segundo plano | Navegador: correcto. **Sonido en teléfono: pendiente** |
| Atrás: detalle de las 3 categorías, editar, crear, Presentar, menú, Visualización, configuración | Navegador: correcto |
| Cambios sin guardar: Guardar y salir, Descartar cambios, Continuar editando | Navegador: correcto |
| Menú principal: Quedarme y Salir; sin bucles ni pérdida de datos | Navegador: correcto. **Cierre real de la app: pendiente** |
| **Botón físico y gesto «atrás» de Android** | **Pendiente en teléfono** |

## Lista de la sección 22

| N.º | Prueba | Resultado |
|----:|--------|-----------|
| 1 | Crear un registro | Navegador: correcto |
| 2 | Guardar y editar título | Navegador: correcto |
| 3 | Agregar posiciones | Navegador: correcto |
| 4 | Estados de los tres pistones | Navegador: correcto |
| 5 | Cambiar el orden | Navegador: correcto |
| 6 | Agregar y eliminar flechas | Navegador: correcto |
| 7 | Diseños de flechas | Navegador: correcto |
| 8 | Colores de flechas | Navegador: correcto |
| 9 | Agregar y eliminar repeticiones | Navegador: correcto |
| 10 | Colores de repeticiones | Navegador: correcto |
| 11 | Colores de pistones | Navegador: correcto |
| 12 | Tamaños | Navegador: correcto (sin superposición ni recorte al máximo) |
| 13 | Grabar y reproducir audio | Reproductor: correcto en navegador con un archivo de muestra. **Grabación real: pendiente en teléfono** |
| 14 | Grabar y reproducir video | Reproductor: correcto en navegador con un archivo de muestra. **Cámara real: pendiente en teléfono** |
| 15 | Guardar y abrir enlaces | Validación y llamada: correctas. **Apertura real: pendiente en teléfono** |
| 16 | Apuntes | Navegador: correcto |
| 17 | Modo Presentar | Navegador: correcto en 4 tamaños. **Pantalla completa de Android: pendiente** |
| 18 | Visualizaciones (ahora 4 opciones combinables) | Navegador: correcto |
| 19 | Zoom | Navegador: correcto |
| 20 | Metrónomo | Navegador: pulsos y controles correctos. **Sonido y estabilidad: pendiente en teléfono** |
| 21 | Imagen para compartir | Generada con 1, 12, 40 y 600 posiciones; la de 12 revisada a la vista. **Galería y compartir: pendiente en teléfono** |
| 22 | Temas | Navegador: correcto |
| 23 | Cerrar y reabrir | Correcto con almacenamiento simulado. **SQLite real: pendiente en teléfono** |
| 24 | Datos permanentes | Igual que el 23. **Reinicio y actualización del APK: pendiente** |
| 25 | Compilar e instalar el APK | **Pendiente: GitHub Actions y teléfono** |

Otras comprobaciones: sin flecha ni repetición no aparece texto, símbolo ni espacio; no se repite la
combinación bajo el dibujo; respaldo; coherencia entre las funciones de JavaScript y Java; pantalla de
320 px; sin errores de JavaScript.

## Revisión en tu teléfono

Antes de actualizar, crea una copia de seguridad.

1. Instalar el APK **encima** del anterior y comprobar que tus registros, audios, videos y ajustes siguen.
2. Botón «atrás» y, aparte, gesto «atrás», en: detalle de un Himno, una Alabanza y un Otro; Editar; Crear;
   Presentar; menú Opciones; ventana Visualización; una pantalla de configuración.
3. En el menú principal: «atrás», probar **Quedarme** y después **Salir**.
4. Editar, cambiar algo, «atrás» y probar las tres respuestas.
5. **Agregar Canción** con un MP3 y con otro formato; reproducir, guardar, cerrar la app y volver a abrir.
6. Mover o borrar el archivo original y comprobar que la canción sigue sonando. Probar sin conexión.
7. **Play Canción** en Presentar, en ambos órdenes de lectura, junto con el metrónomo.
8. Visualización y Orden de lectura, con el teléfono vertical y horizontal.
9. Grabar audio y video, abrir un enlace, compartir la imagen y guardar/restaurar una copia de seguridad.
10. Reiniciar el teléfono y comprobar que todo sigue.
