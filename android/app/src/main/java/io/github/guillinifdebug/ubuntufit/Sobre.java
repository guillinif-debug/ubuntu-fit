package io.github.guillinifdebug.ubuntufit;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.zip.GZIPOutputStream;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Cierra los datos con la clave que creó la página en este celular. Sin ella, lo que queda en la dirección no dice nada. */
final class Sobre {
  private static SharedPreferences pref(Context c) { return c.getSharedPreferences("salud", Context.MODE_PRIVATE); }
  static boolean valida(String k) { try { return k != null && Base64.getUrlDecoder().decode(k).length == 32; } catch (Exception e) { return false; } }
  static void guarda(Context c, String k) { pref(c).edit().putString("k", k).apply(); }
  static String clave(Context c) { return pref(c).getString("k", null); }

  // La lista de datos creció en la app 11: se vuelve a preguntar una sola vez
  static boolean pidio(Context c) { return pref(c).getInt("lista", 0) >= 2; }
  static void yaPidio(Context c) { pref(c).edit().putInt("lista", 2).apply(); }
  // Cuándo se entregaron datos por última vez, para pedir todos los días que faltan
  static int dias(Context c) { long t = pref(c).getLong("ok", 0); return t == 0 ? 10 : (int) Math.max(5, Math.min(30, (System.currentTimeMillis() - t) / 86400000L + 4)); }
  static void entregado(Context c) { pref(c).edit().putLong("ok", System.currentTimeMillis()).remove("pend").apply(); }
  static boolean reciente(Context c) { return System.currentTimeMillis() - pref(c).getLong("ok", 0) < 3 * 3600000L; }
  // Lo que llegó tarde, ya cifrado, espera a la próxima apertura
  static void pendiente(Context c, String s) { pref(c).edit().putString("pend", s).apply(); }
  static String pendiente(Context c) { return pref(c).getString("pend", null); }

  static String cierra(String texto, String k) throws Exception {
    ByteArrayOutputStream b = new ByteArrayOutputStream();
    try (GZIPOutputStream g = new GZIPOutputStream(b)) { g.write(texto.getBytes(StandardCharsets.UTF_8)); }
    byte[] iv = new byte[12]; new SecureRandom().nextBytes(iv);
    Cipher x = Cipher.getInstance("AES/GCM/NoPadding");
    x.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(Base64.getUrlDecoder().decode(k), "AES"), new GCMParameterSpec(128, iv));
    byte[] z = x.doFinal(b.toByteArray()), t = new byte[12 + z.length];
    System.arraycopy(iv, 0, t, 0, 12); System.arraycopy(z, 0, t, 12, z.length);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(t);
  }
}
