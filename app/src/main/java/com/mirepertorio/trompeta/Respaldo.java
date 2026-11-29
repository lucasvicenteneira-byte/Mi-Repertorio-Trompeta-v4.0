package com.mirepertorio.trompeta;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * Copia de seguridad en un archivo ZIP: "datos.json" más la carpeta "media/".
 * No depende de Android, para poder probarse en cualquier equipo con Java.
 */
final class Respaldo {

    private static final Pattern NOMBRE = Pattern.compile(
            "^[A-Za-z0-9_-]{1,80}\\.(m4a|mp4|mp3|wav|aac|ogg|oga|opus|flac|webm|3gp)$");
    private static final int MAXIMO_DATOS = 50 * 1024 * 1024;

    private Respaldo() {
    }

    static boolean nombreValido(String nombre) {
        return nombre != null && NOMBRE.matcher(nombre).matches();
    }

    /** Crea la copia. Devuelve los nombres de archivos multimedia que no se encontraron. */
    static List<String> crear(OutputStream salida, String datos, List<String> medios, File carpeta)
            throws IOException {
        List<String> faltantes = new ArrayList<>();
        try (ZipOutputStream zip = new ZipOutputStream(salida)) {
            zip.putNextEntry(new ZipEntry("datos.json"));
            zip.write(datos.getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            for (String nombre : new LinkedHashSet<>(medios)) {
                File archivo = nombreValido(nombre) ? new File(carpeta, nombre) : null;
                if (archivo == null || !archivo.isFile()) {
                    faltantes.add(nombre);
                    continue;
                }
                zip.putNextEntry(new ZipEntry("media/" + nombre));
                try (InputStream entrada = new FileInputStream(archivo)) {
                    copiar(entrada, zip);
                }
                zip.closeEntry();
            }
        }
        return faltantes;
    }

    /**
     * Extrae los archivos multimedia en una carpeta provisional y devuelve el texto de datos.json.
     * Solo se aceptan nombres seguros; cualquier otra entrada se ignora.
     */
    static String leer(InputStream entrada, File destino) throws IOException {
        borrarContenido(destino);
        if (!destino.isDirectory() && !destino.mkdirs()) {
            throw new IOException("No se pudo preparar la carpeta temporal");
        }
        String datos = null;
        try (ZipInputStream zip = new ZipInputStream(entrada)) {
            ZipEntry e;
            while ((e = zip.getNextEntry()) != null) {
                String ruta = e.getName();
                if (ruta.equals("datos.json")) {
                    ByteArrayOutputStream memoria = new ByteArrayOutputStream();
                    byte[] bloque = new byte[8192];
                    int n;
                    while ((n = zip.read(bloque)) > 0) {
                        memoria.write(bloque, 0, n);
                        if (memoria.size() > MAXIMO_DATOS) {
                            throw new IOException("El archivo de datos es demasiado grande");
                        }
                    }
                    datos = new String(memoria.toByteArray(), StandardCharsets.UTF_8);
                } else if (ruta.startsWith("media/") && nombreValido(ruta.substring(6))) {
                    try (OutputStream salida = new FileOutputStream(new File(destino, ruta.substring(6)))) {
                        copiar(zip, salida);
                    }
                }
            }
        }
        if (datos == null) {
            throw new IOException("El archivo no es una copia de seguridad válida");
        }
        return datos;
    }

    /** Copia los archivos extraídos a la carpeta definitiva. */
    static void instalar(File origen, File carpeta) throws IOException {
        if (!carpeta.isDirectory() && !carpeta.mkdirs()) {
            throw new IOException("No se pudo crear la carpeta de grabaciones");
        }
        File[] archivos = origen.listFiles();
        if (archivos == null) {
            return;
        }
        for (File a : archivos) {
            File parcial = new File(carpeta, a.getName() + ".parcial");
            try (InputStream in = new FileInputStream(a);
                 OutputStream out = new FileOutputStream(parcial)) {
                copiar(in, out);
            }
            if (!parcial.renameTo(new File(carpeta, a.getName()))) {
                throw new IOException("No se pudo restaurar " + a.getName());
            }
        }
    }

    static void borrarContenido(File carpeta) {
        File[] archivos = carpeta.listFiles();
        if (archivos == null) {
            return;
        }
        for (File a : archivos) {
            //noinspection ResultOfMethodCallIgnored
            a.delete();
        }
    }

    static void copiar(InputStream entrada, OutputStream salida) throws IOException {
        byte[] bloque = new byte[64 * 1024];
        int n;
        while ((n = entrada.read(bloque)) != -1) {
            salida.write(bloque, 0, n);
        }
    }
}
