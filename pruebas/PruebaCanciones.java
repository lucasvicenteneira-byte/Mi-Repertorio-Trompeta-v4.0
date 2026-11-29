package com.mirepertorio.trompeta;

/** Prueba real de las reglas de importación de canciones (Canciones.java) con Java estándar. */
public class PruebaCanciones {
    static int total = 0;

    static void comprobar(boolean ok, String nombre) {
        total++;
        System.out.println((ok ? "OK     " : "FALLA  ") + nombre);
        if (!ok) System.exit(1);
    }

    public static void main(String[] args) {
        boolean todos = true;
        for (String e : new String[]{"mp3", "m4a", "mp4", "wav", "aac", "ogg", "oga", "opus", "flac", "webm", "3gp"}) {
            String r = Canciones.extension("Mi canción." + e.toUpperCase(), null);
            todos &= e.equals(r) && Respaldo.nombreValido("can_1234-abcd." + r);
        }
        comprobar(todos, "acepta los formatos comunes y la copia de seguridad los admite");
        comprobar("mp3".equals(Canciones.extension("audio sin extension", "audio/mpeg"))
                && "m4a".equals(Canciones.extension(null, "audio/mp4"))
                && "ogg".equals(Canciones.extension("x.bin", "application/ogg"))
                && "wav".equals(Canciones.extension("x", "audio/x-wav")), "usa el tipo cuando el nombre no basta");
        comprobar(Canciones.extension("foto.jpg", "image/jpeg") == null
                && Canciones.extension("nota.amr", "audio/amr") == null
                && Canciones.extension("tema.mid", "audio/midi") == null
                && Canciones.extension(null, null) == null, "rechaza formatos no compatibles");
        comprobar(Canciones.nombreVisible(null).equals("Canción") && Canciones.nombreVisible(" a\nb.mp3 ").equals("a b.mp3")
                && Canciones.nombreVisible(new String(new char[500]).replace('\0', 'x')).length() == 120, "limpia el nombre visible");
        System.out.println(total + "/" + total + " correctas");
    }
}
