package com.mirepertorio.trompeta;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;

/**
 * Reglas para las canciones importadas del teléfono. No depende de Android, para poder
 * probarse en cualquier equipo con Java.
 */
final class Canciones {

    /** Extensiones que el reproductor de la aplicación puede abrir (ver Respaldo.nombreValido). */
    private static final List<String> EXTENSIONES = Arrays.asList(
            "mp3", "m4a", "mp4", "wav", "aac", "ogg", "oga", "opus", "flac", "webm", "3gp");

    private Canciones() {
    }

    /**
     * Extensión con la que guardar la copia, según el nombre del archivo o, si no la indica,
     * según su tipo. Devuelve null si el formato no es compatible.
     */
    static String extension(String nombre, String tipo) {
        if (nombre != null) {
            int punto = nombre.lastIndexOf('.');
            if (punto >= 0) {
                String e = nombre.substring(punto + 1).toLowerCase(Locale.ROOT);
                if (EXTENSIONES.contains(e)) {
                    return e;
                }
            }
        }
        if (tipo == null) {
            return null;
        }
        switch (tipo.toLowerCase(Locale.ROOT)) {
            case "audio/mpeg":
            case "audio/mp3":
                return "mp3";
            case "audio/mp4":
            case "audio/m4a":
            case "audio/x-m4a":
                return "m4a";
            case "audio/wav":
            case "audio/x-wav":
            case "audio/wave":
            case "audio/vnd.wave":
                return "wav";
            case "audio/aac":
            case "audio/aac-adts":
                return "aac";
            case "audio/ogg":
            case "application/ogg":
                return "ogg";
            case "audio/opus":
                return "opus";
            case "audio/flac":
            case "audio/x-flac":
                return "flac";
            case "audio/webm":
                return "webm";
            case "audio/3gpp":
                return "3gp";
            default:
                return null;
        }
    }

    /** Nombre para mostrar: sin caracteres de control y de longitud razonable. */
    static String nombreVisible(String nombre) {
        String limpio = nombre == null ? "" : nombre.replaceAll("\\p{Cntrl}", " ").trim();
        if (limpio.length() > 120) {
            limpio = limpio.substring(0, 120).trim();
        }
        return limpio.isEmpty() ? "Canción" : limpio;
    }
}
