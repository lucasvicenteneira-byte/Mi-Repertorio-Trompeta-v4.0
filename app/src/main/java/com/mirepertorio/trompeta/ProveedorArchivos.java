package com.mirepertorio.trompeta;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.List;

/**
 * Entrega archivos propios a otras aplicaciones con permiso temporal: la cámara
 * (para guardar el video) y las aplicaciones elegidas al compartir una imagen.
 */
public final class ProveedorArchivos extends ContentProvider {

    private static final String AUTORIDAD = "com.mirepertorio.trompeta.archivos";

    static Uri uri(String carpeta, String nombre) {
        return new Uri.Builder().scheme("content").authority(AUTORIDAD)
                .appendPath(carpeta).appendPath(nombre).build();
    }

    static File carpetaMedios(Context c) {
        File f = new File(c.getFilesDir(), "media");
        //noinspection ResultOfMethodCallIgnored
        f.mkdirs();
        return f;
    }

    static File carpetaCompartir(Context c) {
        File f = new File(c.getCacheDir(), "compartir");
        //noinspection ResultOfMethodCallIgnored
        f.mkdirs();
        return f;
    }

    private File archivo(Uri uri) throws FileNotFoundException {
        Context c = getContext();
        List<String> partes = uri.getPathSegments();
        if (c == null || partes.size() != 2) {
            throw new FileNotFoundException("Ruta no válida");
        }
        String nombre = partes.get(1);
        if (nombre.contains("/") || nombre.contains("..")) {
            throw new FileNotFoundException("Nombre no válido");
        }
        if (partes.get(0).equals("media")) {
            return new File(carpetaMedios(c), nombre);
        }
        if (partes.get(0).equals("compartir")) {
            return new File(carpetaCompartir(c), nombre);
        }
        throw new FileNotFoundException("Carpeta no permitida");
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String modo) throws FileNotFoundException {
        return ParcelFileDescriptor.open(archivo(uri), ParcelFileDescriptor.parseMode(modo));
    }

    @Override
    public String getType(Uri uri) {
        String n = uri.getLastPathSegment();
        if (n == null) {
            return "application/octet-stream";
        }
        if (n.endsWith(".png")) {
            return "image/png";
        }
        if (n.endsWith(".mp4")) {
            return "video/mp4";
        }
        if (n.endsWith(".m4a")) {
            return "audio/mp4";
        }
        return "application/octet-stream";
    }

    @Override
    public Cursor query(Uri uri, String[] columnas, String seleccion, String[] args, String orden) {
        String[] pedidas = columnas != null ? columnas
                : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(pedidas);
        try {
            File f = archivo(uri);
            Object[] fila = new Object[pedidas.length];
            for (int i = 0; i < pedidas.length; i++) {
                if (OpenableColumns.DISPLAY_NAME.equals(pedidas[i])) {
                    fila[i] = f.getName();
                } else if (OpenableColumns.SIZE.equals(pedidas[i])) {
                    fila[i] = f.length();
                }
            }
            cursor.addRow(fila);
        } catch (FileNotFoundException ignorada) {
            // Se devuelve un cursor vacío.
        }
        return cursor;
    }

    @Override
    public Uri insert(Uri uri, ContentValues valores) {
        return null;
    }

    @Override
    public int delete(Uri uri, String seleccion, String[] args) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues valores, String seleccion, String[] args) {
        return 0;
    }
}
