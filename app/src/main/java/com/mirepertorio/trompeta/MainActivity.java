package com.mirepertorio.trompeta;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.media.MediaRecorder;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Pantalla única de la aplicación. La interfaz está en assets/www y se comunica
 * con Android a través del objeto "Android" definido en la clase Puente.
 */
public final class MainActivity extends Activity {

    private static final String INICIO = "file:///android_asset/www/index.html";

    private static final int PERMISO_AUDIO = 1;
    private static final int PERMISO_VIDEO = 2;
    private static final int PERMISO_GALERIA = 3;

    private static final int PEDIR_VIDEO = 10;
    private static final int PEDIR_EXPORTAR = 11;
    private static final int PEDIR_IMPORTAR = 12;
    private static final int PEDIR_CANCION = 13;

    private WebView web;
    private BaseDatos base;
    private final ExecutorService tareas = Executors.newSingleThreadExecutor();

    private boolean paginaLista = false;
    private final List<String> pendientes = new ArrayList<>();

    private MediaRecorder grabadora;
    private File audioActual;
    private long inicioAudio;

    private boolean enPantallaCompleta = false;
    private boolean barraClara = false;
    private boolean navegacionClara = true;

    private byte[] imagenPendiente;
    private String nombreImagenPendiente;

    private AlertDialog dialogoSalida;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        base = new BaseDatos(this);

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#F3F2EE"));
        WebSettings ajustes = web.getSettings();
        ajustes.setJavaScriptEnabled(true);
        // Necesario para reproducir las grabaciones guardadas en la carpeta privada.
        ajustes.setAllowFileAccess(true);
        ajustes.setAllowContentAccess(false);
        ajustes.setMediaPlaybackRequiresUserGesture(false);
        ajustes.setTextZoom(100);

        web.addJavascriptInterface(new Puente(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView vista, WebResourceRequest pedido) {
                String url = pedido.getUrl().toString();
                if (url.startsWith("file:///android_asset/")) {
                    return false;
                }
                abrirExterno(url);
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView vista, RenderProcessGoneDetail detalle) {
                recreate();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public Bitmap getDefaultVideoPoster() {
                Bitmap vacio = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
                vacio.eraseColor(Color.BLACK);
                return vacio;
            }
        });

        setContentView(web);
        web.loadUrl(INICIO);
    }

    // ------------------------------------------------------------------ ciclo de vida

    @Override
    protected void onPause() {
        if (grabadora != null) {
            detenerGrabacion();
        }
        evento("pausaApp", new JSONObject());
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        aplicarVentana();
    }

    @Override
    protected void onDestroy() {
        if (grabadora != null) {
            detenerGrabacion();
        }
        if (dialogoSalida != null) {
            dialogoSalida.dismiss();
        }
        tareas.shutdown();
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean conFoco) {
        super.onWindowFocusChanged(conFoco);
        if (conFoco) {
            aplicarVentana();
        }
    }

    /**
     * Botón físico y gesto «atrás». La interfaz decide qué cerrar o a qué pantalla volver y,
     * en el menú principal, pregunta antes de salir. Si no pudiera responder (por ejemplo,
     * mientras carga), Android muestra su propia confirmación. Nunca se cierra sin preguntar.
     */
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (!paginaLista) {
            confirmarSalida();
            return;
        }
        web.evaluateJavascript("window.atrasApp ? window.atrasApp() : false", valor -> {
            if (!"true".equals(valor)) {
                confirmarSalida();
            }
        });
    }

    private void confirmarSalida() {
        if (isFinishing() || (dialogoSalida != null && dialogoSalida.isShowing())) {
            return;
        }
        dialogoSalida = new AlertDialog.Builder(this)
                .setMessage("¿Deseas salir de la aplicación?")
                .setNegativeButton("Quedarme", null)
                .setPositiveButton("Salir", (dialogo, boton) -> finish())
                .show();
    }

    // ------------------------------------------------------------------ mensajes hacia la interfaz

    private void evento(String tipo, JSONObject datos) {
        try {
            datos.put("tipo", tipo);
        } catch (JSONException e) {
            return;
        }
        final String codigo = "window.onNativo && window.onNativo(" + datos.toString() + ")";
        runOnUiThread(() -> {
            if (paginaLista) {
                web.evaluateJavascript(codigo, null);
            } else if (!tipo.equals("pausaApp")) {
                pendientes.add(codigo);
            }
        });
    }

    private void evento(String tipo, String clave, Object valor) {
        JSONObject o = new JSONObject();
        try {
            o.put(clave, valor);
        } catch (JSONException ignorada) {
            // Los valores usados aquí siempre son válidos.
        }
        evento(tipo, o);
    }

    private void error(String mensaje) {
        evento("error", "mensaje", mensaje);
    }

    // ------------------------------------------------------------------ permisos

    private boolean tienePermisos(String... permisos) {
        for (String p : permisos) {
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        return true;
    }

    @Override
    public void onRequestPermissionsResult(int codigo, String[] permisos, int[] resultados) {
        super.onRequestPermissionsResult(codigo, permisos, resultados);
        boolean concedido = resultados.length > 0;
        for (int r : resultados) {
            concedido &= r == PackageManager.PERMISSION_GRANTED;
        }
        if (!concedido) {
            String cual = codigo == PERMISO_AUDIO ? "el micrófono"
                    : codigo == PERMISO_VIDEO ? "la cámara y el micrófono" : "el almacenamiento";
            evento("permisoDenegado", "permiso", cual);
            return;
        }
        if (codigo == PERMISO_AUDIO) {
            // Se pide tocar de nuevo para no empezar a grabar sin que el usuario esté listo.
            evento("aviso", "mensaje", "Permiso concedido. Toca «Grabar audio» para comenzar.");
        } else if (codigo == PERMISO_VIDEO) {
            abrirCamara();
        } else if (codigo == PERMISO_GALERIA && imagenPendiente != null) {
            guardarEnGaleria(imagenPendiente, nombreImagenPendiente);
            imagenPendiente = null;
        }
    }

    // ------------------------------------------------------------------ audio

    @SuppressWarnings("deprecation")
    private void iniciarGrabacion() {
        if (grabadora != null) {
            return;
        }
        if (!tienePermisos(Manifest.permission.RECORD_AUDIO)) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, PERMISO_AUDIO);
            return;
        }
        File destino = new File(ProveedorArchivos.carpetaMedios(this),
                "aud_" + UUID.randomUUID() + ".m4a");
        MediaRecorder r = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(this) : new MediaRecorder();
        try {
            r.setAudioSource(MediaRecorder.AudioSource.MIC);
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            r.setAudioSamplingRate(44100);
            r.setAudioEncodingBitRate(128000);
            r.setOutputFile(destino.getAbsolutePath());
            r.prepare();
            r.start();
        } catch (IOException | RuntimeException e) {
            r.release();
            //noinspection ResultOfMethodCallIgnored
            destino.delete();
            error("No se pudo iniciar la grabación. Comprueba que otra aplicación no esté usando el micrófono.");
            return;
        }
        grabadora = r;
        audioActual = destino;
        inicioAudio = SystemClock.elapsedRealtime();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        evento("audioInicio", new JSONObject());
    }

    private void detenerGrabacion() {
        if (grabadora == null) {
            return;
        }
        long duracion = SystemClock.elapsedRealtime() - inicioAudio;
        boolean correcta = true;
        try {
            grabadora.stop();
        } catch (RuntimeException e) {
            correcta = false;
        }
        grabadora.release();
        grabadora = null;
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (!correcta || audioActual.length() == 0) {
            //noinspection ResultOfMethodCallIgnored
            audioActual.delete();
            evento("audioFin", new JSONObject());
            error("La grabación fue demasiado corta. Inténtalo otra vez.");
            return;
        }
        JSONObject o = new JSONObject();
        try {
            o.put("archivo", audioActual.getName());
            o.put("duracion", duracion);
        } catch (JSONException ignorada) {
            // Valores siempre válidos.
        }
        evento("audioFin", o);
    }

    // ------------------------------------------------------------------ video

    private SharedPreferences preferencias() {
        return getSharedPreferences("estado", MODE_PRIVATE);
    }

    private void pedirVideo() {
        if (!tienePermisos(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)) {
            requestPermissions(new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO},
                    PERMISO_VIDEO);
            return;
        }
        abrirCamara();
    }

    private void abrirCamara() {
        String nombre = "vid_" + UUID.randomUUID() + ".mp4";
        File destino = new File(ProveedorArchivos.carpetaMedios(this), nombre);
        try {
            if (!destino.createNewFile()) {
                error("No se pudo preparar el archivo de video.");
                return;
            }
        } catch (IOException e) {
            error("No hay espacio para guardar el video.");
            return;
        }
        // Se recuerda el nombre por si Android cierra la aplicación mientras la cámara está abierta.
        preferencias().edit().putString("video", nombre).commit();
        Uri uri = ProveedorArchivos.uri("media", nombre);
        Intent i = new Intent(MediaStore.ACTION_VIDEO_CAPTURE);
        i.putExtra(MediaStore.EXTRA_OUTPUT, uri);
        i.putExtra(MediaStore.EXTRA_VIDEO_QUALITY, 1);
        i.setClipData(ClipData.newRawUri("video", uri));
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        try {
            startActivityForResult(i, PEDIR_VIDEO);
        } catch (RuntimeException e) {
            //noinspection ResultOfMethodCallIgnored
            destino.delete();
            preferencias().edit().remove("video").apply();
            error("No se encontró una aplicación de cámara para grabar video.");
        }
    }

    private void terminarVideo(int resultado, Intent datos) {
        String nombre = preferencias().getString("video", null);
        preferencias().edit().remove("video").apply();
        if (nombre == null) {
            return;
        }
        File destino = new File(ProveedorArchivos.carpetaMedios(this), nombre);
        Uri alternativo = datos != null ? datos.getData() : null;
        tareas.execute(() -> {
            // Algunas cámaras ignoran el destino pedido y devuelven su propio archivo.
            if (resultado == RESULT_OK && destino.length() == 0 && alternativo != null) {
                try (InputStream in = getContentResolver().openInputStream(alternativo);
                     OutputStream out = new FileOutputStream(destino)) {
                    if (in != null) {
                        Respaldo.copiar(in, out);
                    }
                } catch (IOException | RuntimeException e) {
                    error("No se pudo copiar el video grabado.");
                }
            }
            if (resultado == RESULT_OK && destino.length() > 0) {
                evento("video", "archivo", nombre);
            } else {
                //noinspection ResultOfMethodCallIgnored
                destino.delete();
                evento("videoCancelado", new JSONObject());
            }
        });
    }

    // ------------------------------------------------------------------ canción del teléfono

    private void pedirCancion(String registro) {
        // Se recuerda el registro por si Android cierra la aplicación mientras el selector está abierto.
        preferencias().edit().putString("cancion", registro).commit();
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"audio/*", "application/ogg"});
        try {
            startActivityForResult(i, PEDIR_CANCION);
        } catch (RuntimeException e) {
            error("Este teléfono no tiene un selector de archivos disponible.");
        }
    }

    private void terminarCancion(int resultado, Intent datos) {
        String registro = preferencias().getString("cancion", null);
        preferencias().edit().remove("cancion").apply();
        Uri uri = datos != null ? datos.getData() : null;
        if (registro == null || resultado != RESULT_OK || uri == null) {
            return;
        }
        evento("cancionInicio", "registro", registro);
        tareas.execute(() -> importarCancion(registro, uri));
    }

    /** Copia el audio elegido a la carpeta privada: sigue disponible aunque el original se mueva o se borre. */
    private void importarCancion(String registro, Uri uri) {
        File parcial = null;
        try {
            String visible = null;
            try (Cursor c = getContentResolver().query(uri,
                    new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    visible = c.getString(0);
                }
            }
            String extension = Canciones.extension(visible, getContentResolver().getType(uri));
            if (extension == null) {
                error("Ese formato de audio no es compatible. Prueba con MP3, M4A, WAV, AAC u OGG.");
                evento("cancionFin", "registro", registro);
                return;
            }
            String archivo = "can_" + UUID.randomUUID() + "." + extension;
            File carpeta = ProveedorArchivos.carpetaMedios(this);
            parcial = new File(carpeta, archivo + ".parcial");
            try (InputStream in = getContentResolver().openInputStream(uri);
                 OutputStream out = new FileOutputStream(parcial)) {
                if (in == null) {
                    throw new IOException("Sin acceso al archivo");
                }
                Respaldo.copiar(in, out);
            }
            if (parcial.length() == 0 || !parcial.renameTo(new File(carpeta, archivo))) {
                throw new IOException("Archivo vacío o no guardado");
            }
            JSONObject o = new JSONObject();
            o.put("registro", registro);
            o.put("archivo", archivo);
            o.put("nombre", Canciones.nombreVisible(visible));
            evento("cancion", o);
        } catch (IOException | JSONException | RuntimeException e) {
            if (parcial != null) {
                //noinspection ResultOfMethodCallIgnored
                parcial.delete();
            }
            error("No se pudo copiar la canción. Revisa que el archivo exista y que haya espacio libre.");
            evento("cancionFin", "registro", registro);
        }
    }

    // ------------------------------------------------------------------ resultados de otras pantallas

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent datos) {
        super.onActivityResult(pedido, resultado, datos);
        if (pedido == PEDIR_VIDEO) {
            terminarVideo(resultado, datos);
            return;
        }
        if (pedido == PEDIR_CANCION) {
            terminarCancion(resultado, datos);
            return;
        }
        Uri uri = datos != null ? datos.getData() : null;
        if (resultado != RESULT_OK || uri == null) {
            evento("respaldoCancelado", new JSONObject());
            return;
        }
        if (pedido == PEDIR_EXPORTAR) {
            tareas.execute(() -> escribirRespaldo(uri));
        } else if (pedido == PEDIR_IMPORTAR) {
            tareas.execute(() -> leerRespaldo(uri));
        }
    }

    // ------------------------------------------------------------------ copia de seguridad

    private File archivoExportacion() {
        return new File(getFilesDir(), "exportacion.json");
    }

    private File carpetaImportacion() {
        return new File(getCacheDir(), "importacion");
    }

    private void escribirRespaldo(Uri uri) {
        try {
            String texto;
            try (InputStream in = new FileInputStream(archivoExportacion());
                 java.io.ByteArrayOutputStream memoria = new java.io.ByteArrayOutputStream()) {
                Respaldo.copiar(in, memoria);
                texto = new String(memoria.toByteArray(), StandardCharsets.UTF_8);
            }
            List<String> medios = new ArrayList<>();
            JSONArray registros = new JSONObject(texto).getJSONArray("registros");
            for (int i = 0; i < registros.length(); i++) {
                JSONObject r = registros.getJSONObject(i);
                for (String tipo : new String[]{"audio", "video", "cancion"}) {
                    JSONObject m = r.optJSONObject(tipo);
                    if (m != null) {
                        medios.add(m.getString("archivo"));
                    }
                }
            }
            OutputStream salida = getContentResolver().openOutputStream(uri, "w");
            if (salida == null) {
                throw new IOException("Sin acceso al destino");
            }
            List<String> faltantes = Respaldo.crear(salida, texto, medios,
                    ProveedorArchivos.carpetaMedios(this));
            //noinspection ResultOfMethodCallIgnored
            archivoExportacion().delete();
            evento("respaldoExportado", "faltantes", faltantes.size());
        } catch (IOException | JSONException | RuntimeException e) {
            error("No se pudo crear la copia de seguridad: " + e.getMessage());
            evento("respaldoCancelado", new JSONObject());
        }
    }

    private void leerRespaldo(Uri uri) {
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) {
                throw new IOException("Sin acceso al archivo");
            }
            String texto = Respaldo.leer(in, carpetaImportacion());
            evento("respaldoLeido", "datos", texto);
        } catch (IOException | RuntimeException e) {
            error("No se pudo leer la copia de seguridad: " + e.getMessage());
            evento("respaldoCancelado", new JSONObject());
        }
    }

    // ------------------------------------------------------------------ imágenes

    private void guardarEnGaleria(byte[] png, String nombre) {
        tareas.execute(() -> {
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver cr = getContentResolver();
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, nombre);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, "image/png");
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH,
                            Environment.DIRECTORY_PICTURES + "/Mi Repertorio de Trompeta");
                    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    Uri uri = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) {
                        throw new IOException("La galería no aceptó la imagen");
                    }
                    try (OutputStream out = cr.openOutputStream(uri)) {
                        if (out == null) {
                            throw new IOException("Sin acceso a la galería");
                        }
                        out.write(png);
                    } catch (IOException | RuntimeException e) {
                        cr.delete(uri, null, null);
                        throw e;
                    }
                    ContentValues listo = new ContentValues();
                    listo.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    cr.update(uri, listo, null, null);
                } else {
                    File carpeta = new File(Environment.getExternalStoragePublicDirectory(
                            Environment.DIRECTORY_PICTURES), "Mi Repertorio de Trompeta");
                    if (!carpeta.isDirectory() && !carpeta.mkdirs()) {
                        throw new IOException("No se pudo crear la carpeta");
                    }
                    File destino = new File(carpeta, nombre);
                    try (OutputStream out = new FileOutputStream(destino)) {
                        out.write(png);
                    }
                    MediaScannerConnection.scanFile(this, new String[]{destino.getAbsolutePath()},
                            new String[]{"image/png"}, null);
                }
                evento("imagenGuardada", new JSONObject());
            } catch (IOException | RuntimeException e) {
                error("No se pudo guardar la imagen: " + e.getMessage());
            }
        });
    }

    private static String nombreSeguro(String nombre) {
        String limpio = nombre.replaceAll("[^\\p{L}\\p{N} _-]", "").trim();
        if (limpio.length() > 60) {
            limpio = limpio.substring(0, 60).trim();
        }
        return (limpio.isEmpty() ? "posiciones" : limpio) + "_" + System.currentTimeMillis() + ".png";
    }

    // ------------------------------------------------------------------ ventana y enlaces

    @SuppressWarnings("deprecation")
    private void aplicarVentana() {
        Window ventana = getWindow();
        int banderas = View.SYSTEM_UI_FLAG_VISIBLE;
        if (enPantallaCompleta) {
            banderas = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION;
        } else {
            if (barraClara) {
                banderas |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            }
            if (navegacionClara) {
                banderas |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
        }
        ventana.getDecorView().setSystemUiVisibility(banderas);
    }

    private boolean abrirExterno(String url) {
        Uri uri = Uri.parse(url);
        String esquema = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        if (!esquema.equals("http") && !esquema.equals("https")) {
            error("El enlace debe comenzar por http o https.");
            return false;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
            return true;
        } catch (RuntimeException e) {
            error("No hay ninguna aplicación que pueda abrir este enlace.");
            return false;
        }
    }

    // ------------------------------------------------------------------ puente con la interfaz

    public final class Puente {

        @JavascriptInterface
        public void listo() {
            runOnUiThread(() -> {
                paginaLista = true;
                for (String codigo : pendientes) {
                    web.evaluateJavascript(codigo, null);
                }
                pendientes.clear();
            });
        }

        @JavascriptInterface
        public String cargar() {
            try {
                return base.cargar().toString();
            } catch (JSONException | RuntimeException e) {
                return "{\"ok\":false}";
            }
        }

        @JavascriptInterface
        public boolean guardarRegistro(String id, String json) {
            try {
                return base.guardarRegistro(id, json);
            } catch (RuntimeException e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean borrarRegistro(String id) {
            try {
                return base.borrarRegistro(id);
            } catch (RuntimeException e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean guardarAjuste(String clave, String valor) {
            try {
                return base.guardarAjuste(clave, valor);
            } catch (RuntimeException e) {
                return false;
            }
        }

        @JavascriptInterface
        public String urlMedio(String nombre) {
            if (!Respaldo.nombreValido(nombre)) {
                return "";
            }
            File f = new File(ProveedorArchivos.carpetaMedios(MainActivity.this), nombre);
            return f.isFile() ? Uri.fromFile(f).toString() : "";
        }

        @JavascriptInterface
        public void borrarMedio(String nombre) {
            if (Respaldo.nombreValido(nombre)) {
                //noinspection ResultOfMethodCallIgnored
                new File(ProveedorArchivos.carpetaMedios(MainActivity.this), nombre).delete();
            }
        }

        /** Elimina grabaciones abandonadas (con más de un día) que ningún registro utiliza. */
        @JavascriptInterface
        public void limpiarMedios(String enUsoJson) {
            try {
                JSONArray a = new JSONArray(enUsoJson);
                Set<String> enUso = new HashSet<>();
                for (int i = 0; i < a.length(); i++) {
                    enUso.add(a.getString(i));
                }
                String pendiente = preferencias().getString("video", null);
                File[] archivos = ProveedorArchivos.carpetaMedios(MainActivity.this).listFiles();
                if (archivos == null) {
                    return;
                }
                long limite = System.currentTimeMillis() - 24L * 60 * 60 * 1000;
                for (File f : archivos) {
                    if (!enUso.contains(f.getName()) && !f.getName().equals(pendiente)
                            && f.lastModified() < limite) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                    }
                }
            } catch (JSONException ignorada) {
                // Ante cualquier duda no se borra nada.
            }
        }

        @JavascriptInterface
        public void iniciarAudio() {
            runOnUiThread(MainActivity.this::iniciarGrabacion);
        }

        @JavascriptInterface
        public void detenerAudio() {
            runOnUiThread(MainActivity.this::detenerGrabacion);
        }

        @JavascriptInterface
        public void grabarVideo() {
            runOnUiThread(MainActivity.this::pedirVideo);
        }

        @JavascriptInterface
        public void agregarCancion(String registro) {
            runOnUiThread(() -> pedirCancion(registro));
        }

        /** Se llama solo cuando el usuario confirma «Salir». */
        @JavascriptInterface
        public void salir() {
            runOnUiThread(MainActivity.this::finish);
        }

        @JavascriptInterface
        public void abrirEnlace(String url) {
            runOnUiThread(() -> abrirExterno(url));
        }

        @JavascriptInterface
        public void abrirAjustesApp() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", getPackageName(), null))));
        }

        @JavascriptInterface
        public void pantallaCompleta(boolean activar) {
            runOnUiThread(() -> {
                enPantallaCompleta = activar;
                if (activar) {
                    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
                aplicarVentana();
            });
        }

        @JavascriptInterface
        public void colores(String estado, String navegacion, boolean estadoClaro, boolean navClara) {
            runOnUiThread(() -> {
                try {
                    getWindow().setStatusBarColor(Color.parseColor(estado));
                    getWindow().setNavigationBarColor(Color.parseColor(navegacion));
                    web.setBackgroundColor(Color.parseColor(navegacion));
                    barraClara = estadoClaro;
                    navegacionClara = navClara;
                    aplicarVentana();
                } catch (IllegalArgumentException ignorada) {
                    // Color no reconocido: se conservan los actuales.
                }
            });
        }

        @JavascriptInterface
        public void guardarImagen(String base64, String nombre) {
            byte[] png = Base64.decode(base64, Base64.DEFAULT);
            String archivo = nombreSeguro(nombre);
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT < 29
                        && !tienePermisos(Manifest.permission.WRITE_EXTERNAL_STORAGE)) {
                    imagenPendiente = png;
                    nombreImagenPendiente = archivo;
                    requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE},
                            PERMISO_GALERIA);
                } else {
                    guardarEnGaleria(png, archivo);
                }
            });
        }

        @JavascriptInterface
        public void compartirImagen(String base64, String nombre) {
            tareas.execute(() -> {
                try {
                    File carpeta = ProveedorArchivos.carpetaCompartir(MainActivity.this);
                    Respaldo.borrarContenido(carpeta);
                    String archivo = nombreSeguro(nombre);
                    try (OutputStream out = new FileOutputStream(new File(carpeta, archivo))) {
                        out.write(Base64.decode(base64, Base64.DEFAULT));
                    }
                    Uri uri = ProveedorArchivos.uri("compartir", archivo);
                    Intent envio = new Intent(Intent.ACTION_SEND);
                    envio.setType("image/png");
                    envio.putExtra(Intent.EXTRA_STREAM, uri);
                    envio.setClipData(ClipData.newRawUri(nombre, uri));
                    envio.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    runOnUiThread(() -> startActivity(Intent.createChooser(envio, "Compartir posiciones")));
                } catch (IOException | RuntimeException e) {
                    error("No se pudo compartir la imagen.");
                }
            });
        }

        @JavascriptInterface
        public void exportarRespaldo(String datos, String nombre) {
            tareas.execute(() -> {
                try (OutputStream out = new FileOutputStream(archivoExportacion())) {
                    out.write(datos.getBytes(StandardCharsets.UTF_8));
                } catch (IOException e) {
                    error("No hay espacio para preparar la copia.");
                    evento("respaldoCancelado", new JSONObject());
                    return;
                }
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("application/zip");
                i.putExtra(Intent.EXTRA_TITLE, nombre);
                runOnUiThread(() -> lanzarSelector(i, PEDIR_EXPORTAR));
            });
        }

        @JavascriptInterface
        public void importarRespaldo() {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            runOnUiThread(() -> lanzarSelector(i, PEDIR_IMPORTAR));
        }

        @JavascriptInterface
        public void aplicarRespaldo(String registros, String ajustes, boolean reemplazar) {
            tareas.execute(() -> {
                try {
                    // Primero los archivos; si algo falla, la base de datos queda intacta.
                    Respaldo.instalar(carpetaImportacion(), ProveedorArchivos.carpetaMedios(MainActivity.this));
                    base.importar(new JSONArray(registros), new JSONObject(ajustes), reemplazar);
                    Respaldo.borrarContenido(carpetaImportacion());
                    evento("respaldoAplicado", new JSONObject());
                } catch (IOException | JSONException | RuntimeException e) {
                    error("No se pudo restaurar la copia: " + e.getMessage());
                    evento("respaldoCancelado", new JSONObject());
                }
            });
        }

        @JavascriptInterface
        public void cancelarRespaldo() {
            tareas.execute(() -> Respaldo.borrarContenido(carpetaImportacion()));
        }
    }

    private void lanzarSelector(Intent i, int codigo) {
        try {
            startActivityForResult(i, codigo);
        } catch (RuntimeException e) {
            error("Este teléfono no tiene un selector de archivos disponible.");
            evento("respaldoCancelado", new JSONObject());
        }
    }
}
