# Mi Repertorio de Trompeta

Aplicación Android (Android 8.0 o superior) para guardar y consultar las posiciones de los pistones
de Himnos, Alabanzas y Otros. Funciona sin Internet; solo los enlaces externos la necesitan.

## 1. Subir el proyecto a GitHub

Crea un repositorio nuevo en https://github.com (botón **New**). Puede ser privado.
Marca **Add a README file** para que el repositorio no quede vacío.

Elige UNA de estas dos formas.

### Forma A: subir solo el ZIP (la más fácil, también desde el teléfono)

1. **Add file › Upload files**, sube `MiRepertorioTrompeta.zip` (sin descomprimir) a la raíz y pulsa **Commit changes**.
2. **Add file › Create new file**. En el nombre escribe exactamente `.github/workflows/generar-apk.yml`.
3. Pega el contenido del archivo `generar-apk.yml` y pulsa **Commit changes**.

Para una versión nueva, reemplaza el ZIP: debe haber un solo archivo `.zip` en la raíz.

## Actualizar desde la versión anterior

1. En la app instalada: configuración › **Copia de seguridad › Crear copia de seguridad**. Guárdala fuera del teléfono.
2. Usa el **mismo repositorio** de GitHub (así el número de versión sigue subiendo) y los **mismos dos secretos
   de firma**. No generes una firma nueva.
3. Reemplaza `MiRepertorioTrompeta.zip` por el nuevo. El archivo `generar-apk.yml` no cambió.
4. **Actions › Generar APK › Run workflow** e instala el APK nuevo **encima**, sin desinstalar.

### Forma B: subir las carpetas (desde un computador)

Descomprime el ZIP y sube **el contenido** de la carpeta `MiRepertorioTrompeta` a la raíz del repositorio:

    .github/workflows/generar-apk.yml
    app/
    gradle/
    pruebas/
    build.gradle
    settings.gradle
    gradle.properties
    gradlew
    gradlew.bat
    .gitignore
    README.md
    PRUEBAS.md

La carpeta `.github` suele estar oculta (en Mac se muestra con Cmd+Mayús+punto). Si no se sube,
créala con el paso 2 de la forma A.

## 2. Configurar tu firma (hazlo ANTES de guardar canciones)

Android solo permite actualizar una aplicación si el APK nuevo está firmado con la misma clave.
Sin esto, cada compilación usa una clave distinta y habría que desinstalar la app (perdiendo los datos).

En el repositorio: **Settings › Secrets and variables › Actions › New repository secret**. Crea dos:

| Nombre                  | Valor                                                   |
|-------------------------|---------------------------------------------------------|
| `FIRMA_KEYSTORE_BASE64` | todo el contenido de `FIRMA_KEYSTORE_BASE64.txt`        |
| `FIRMA_CONTRASENA`      | el contenido de `FIRMA_CONTRASENA.txt`                  |

Esos archivos vienen en `firma-personal.zip`, aparte del proyecto. **Nunca los subas como archivos
al repositorio.** Guarda ese ZIP en un lugar seguro.

## 3. Generar el APK

1. Pestaña **Actions**.
2. En la lista de la izquierda, **Generar APK**.
3. **Run workflow › Run workflow**.
4. Espera a que aparezca el visto verde (normalmente unos minutos).
5. Abre esa ejecución y, abajo en **Artifacts**, descarga **MiRepertorioTrompeta-APK**.

La descarga es un `.zip`; dentro está el `.apk`. Necesitas haber iniciado sesión en GitHub.

Si aparece una cruz roja, abre la ejecución, entra en el paso que falló y copia el mensaje de error.

## 4. Instalar en el teléfono

1. Pasa el APK al teléfono (o descárgalo directamente desde él) y descomprime el ZIP.
2. Toca el archivo `.apk`.
3. Si Android lo pide, permite **Instalar apps desconocidas** para la aplicación desde la que lo abres.
4. Si Play Protect avisa, elige instalar de todos modos (la app no viene de la tienda).
5. Al grabar por primera vez, acepta los permisos de micrófono y cámara.

Para actualizar, instala el APK nuevo encima. **No desinstales** la anterior: eso borra los datos.

Si la pantalla aparece en blanco en un teléfono antiguo, actualiza «Android System WebView» en Play Store.

## Copia de seguridad

Botón de configuración › **Copia de seguridad**. Crea un `.zip` con registros, audios grabados, canciones
importadas, videos, tema, colores y preferencias. Guárdalo fuera del teléfono. Al restaurar puedes
**Combinar** (no borra nada) o **Reemplazar todo**.

## Funciones

- Categorías Himnos, Alabanzas y Otros, con búsqueda dentro de la categoría (ignora acentos).
- Posiciones: agregar, editar, mover, eliminar; dibujo interactivo de tres pistones.
- Flechas (3 diseños, arriba/abajo, color, tamaño 60–140 %) arriba a la derecha.
- Repeticiones X2–X10 (color, tamaño 70–140 %) abajo a la derecha. Si no hay, no se muestra nada.
- Colores de pistones para toda la app o solo para una canción.
- «0» bajo cada pistón sin presionar; el número presionado va dentro de un círculo, cuyo color se cambia en
  configuración › Colores de los pistones.
- Audio grabado en la app (M4A) con reproductor, pausa, progreso y repetición.
- **Agregar Canción**: importa un audio del teléfono (MP3, M4A/MP4, WAV, AAC, OGG, OGA, Opus, FLAC, WebM, 3GP),
  guarda una copia privada, y permite reproducirla, reemplazarla o eliminarla. Convive con el audio grabado.
- Video grabado con la cámara del teléfono (la app de cámara tiene los botones de iniciar y detener).
- Enlace externo y apuntes.
- Presentar a pantalla completa, zoom de 50 a 200 % y metrónomo de 30 a 240 BPM.
  - **Visualización**: mostrar u ocultar número de orden, dibujo, números de pistones y flechas. X2–X10 siempre se ven.
  - **Orden de lectura**: vertical por columnas (predeterminado) u horizontal por filas.
  - **Play Canción** (solo si el registro tiene canción): reproducir, pausar, detener y avanzar.
- Botón y gesto «atrás» de Android: cierra ventanas y menús, vuelve a la pantalla anterior, pregunta por cambios
  sin guardar y, en el menú principal, confirma antes de salir.
- Imagen PNG para ver, guardar en la galería o compartir.
- Tema predeterminado, oscuro y personalizado (11 colores).
- Borrador automático: si Android cierra la app mientras editas, se recupera.

## Detalles que conviene saber

- La lista del registro y la imagen compartida se leen de izquierda a derecha y de arriba abajo.
  En Presentar manda la opción **Orden de lectura**.
- En vertical por columnas el desplazamiento es horizontal; en horizontal por filas, vertical.
- Al ocultar el dibujo, los tres números se ven en una fila, de izquierda a derecha, en ambos órdenes.
- Android decide qué archivos puede leer. AMR, MIDI y WMA no se admiten; un archivo dañado se rechaza con un aviso.
- La canción importada ocupa espacio en el teléfono y hace más grande la copia de seguridad.
- En la ventana de una posición y en la de colores de pistones, «atrás» conserva lo cambiado; para deshacer usa **Cancelar**.
- En Presentar a pantalla completa, algunos teléfonos usan el primer gesto solo para mostrar las barras del sistema.
- El metrónomo y la canción se detienen al salir de Presentar o si la app pasa a segundo plano.
- La grabación de audio se detiene si sales de la app.

## Estructura

    app/src/main/assets/www/   interfaz (HTML, CSS, JavaScript)
    app/src/main/java/...      Android: almacenamiento SQLite, grabación, permisos, compartir, respaldo
    pruebas/                   pruebas automáticas y simulador (no se incluyen en el APK)
