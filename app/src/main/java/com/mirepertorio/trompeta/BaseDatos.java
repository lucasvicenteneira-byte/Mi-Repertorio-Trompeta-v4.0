package com.mirepertorio.trompeta;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Iterator;

/**
 * Almacenamiento permanente en SQLite. Cada registro se guarda como un documento JSON
 * en su propia fila. Los datos sobreviven al cierre, al reinicio del teléfono y a las
 * actualizaciones del APK (siempre que el APK esté firmado con la misma clave).
 */
final class BaseDatos extends SQLiteOpenHelper {

    private static final String NOMBRE = "repertorio.db";
    private static final int VERSION = 1;

    BaseDatos(Context contexto) {
        super(contexto, NOMBRE, null, VERSION);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE registros (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL)");
        db.execSQL("CREATE TABLE ajustes (clave TEXT PRIMARY KEY NOT NULL, valor TEXT NOT NULL)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int anterior, int nueva) {
        // Versión 1: no hay migraciones. Nunca se deben borrar tablas aquí.
    }

    synchronized JSONObject cargar() throws JSONException {
        SQLiteDatabase db = getReadableDatabase();
        JSONArray registros = new JSONArray();
        Cursor c = db.rawQuery("SELECT json FROM registros", null);
        try {
            while (c.moveToNext()) {
                registros.put(c.getString(0));
            }
        } finally {
            c.close();
        }
        JSONObject ajustes = new JSONObject();
        c = db.rawQuery("SELECT clave, valor FROM ajustes", null);
        try {
            while (c.moveToNext()) {
                ajustes.put(c.getString(0), c.getString(1));
            }
        } finally {
            c.close();
        }
        JSONObject todo = new JSONObject();
        todo.put("ok", true);
        todo.put("registros", registros);
        todo.put("ajustes", ajustes);
        return todo;
    }

    synchronized boolean guardarRegistro(String id, String json) {
        ContentValues v = new ContentValues();
        v.put("id", id);
        v.put("json", json);
        return getWritableDatabase().insertWithOnConflict(
                "registros", null, v, SQLiteDatabase.CONFLICT_REPLACE) != -1;
    }

    synchronized boolean borrarRegistro(String id) {
        return getWritableDatabase().delete("registros", "id = ?", new String[]{id}) > 0;
    }

    synchronized boolean guardarAjuste(String clave, String valor) {
        ContentValues v = new ContentValues();
        v.put("clave", clave);
        v.put("valor", valor);
        return getWritableDatabase().insertWithOnConflict(
                "ajustes", null, v, SQLiteDatabase.CONFLICT_REPLACE) != -1;
    }

    /** Restauración de una copia: todo o nada, dentro de una transacción. */
    synchronized void importar(JSONArray registros, JSONObject ajustes, boolean reemplazar)
            throws JSONException {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            if (reemplazar) {
                db.delete("registros", null, null);
            }
            for (int i = 0; i < registros.length(); i++) {
                JSONObject r = registros.getJSONObject(i);
                if (!guardarRegistro(r.getString("id"), r.toString())) {
                    throw new JSONException("No se pudo guardar un registro");
                }
            }
            Iterator<String> claves = ajustes.keys();
            while (claves.hasNext()) {
                String clave = claves.next();
                guardarAjuste(clave, ajustes.getString(clave));
            }
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }
}
