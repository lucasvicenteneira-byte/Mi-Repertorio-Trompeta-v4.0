package com.mirepertorio.trompeta;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;

/** Prueba real de la lógica de copias de seguridad (Respaldo.java) con Java estándar. */
public class PruebaRespaldo {
    static int total = 0;

    static void comprobar(boolean ok, String nombre) {
        total++;
        System.out.println((ok ? "OK     " : "FALLA  ") + nombre);
        if (!ok) System.exit(1);
    }

    public static void main(String[] args) throws Exception {
        File base = Files.createTempDirectory("resp").toFile();
        File medios = new File(base, "media"), temp = new File(base, "temp"), nuevo = new File(base, "nuevo");
        medios.mkdirs();
        byte[] audio = new byte[300_000], video = new byte[2_000_000];
        new Random(1).nextBytes(audio);
        new Random(2).nextBytes(video);
        Files.write(new File(medios, "aud_a.m4a").toPath(), audio);
        Files.write(new File(medios, "vid_b.mp4").toPath(), video);
        String datos = "{\"titulo\":\"Cuán grande es Él ñ\"}";

        ByteArrayOutputStream zip = new ByteArrayOutputStream();
        List<String> faltan = Respaldo.crear(zip, datos,
                Arrays.asList("aud_a.m4a", "vid_b.mp4", "aud_a.m4a", "no_existe.m4a", "../x.m4a"), medios);
        comprobar(faltan.equals(Arrays.asList("no_existe.m4a", "../x.m4a")), "informa archivos faltantes o no válidos");

        String leido = Respaldo.leer(new ByteArrayInputStream(zip.toByteArray()), temp);
        comprobar(leido.equals(datos), "los datos (con acentos) se recuperan idénticos");
        Respaldo.instalar(temp, nuevo);
        comprobar(Arrays.equals(audio, Files.readAllBytes(new File(nuevo, "aud_a.m4a").toPath()))
                && Arrays.equals(video, Files.readAllBytes(new File(nuevo, "vid_b.mp4").toPath())),
                "audio y video restaurados byte a byte");
        comprobar(nuevo.list().length == 2, "no quedan archivos parciales");

        ByteArrayOutputStream malo = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(malo)) {
            for (String n : new String[]{"media/../../fuera.m4a", "../fuera.mp4", "media/script.sh", "datos.json"}) {
                z.putNextEntry(new ZipEntry(n));
                z.write("x".getBytes());
                z.closeEntry();
            }
        }
        Respaldo.leer(new ByteArrayInputStream(malo.toByteArray()), temp);
        comprobar(temp.list().length == 0 && !new File(base, "fuera.m4a").exists() && !new File(base, "fuera.mp4").exists(),
                "ignora rutas peligrosas dentro de un ZIP");

        boolean rechazado = false;
        try {
            Respaldo.leer(new ByteArrayInputStream("no soy un zip".getBytes()), temp);
        } catch (IOException e) {
            rechazado = true;
        }
        comprobar(rechazado, "rechaza un archivo que no es una copia");
        System.out.println(total + "/" + total + " correctas");
    }
}
