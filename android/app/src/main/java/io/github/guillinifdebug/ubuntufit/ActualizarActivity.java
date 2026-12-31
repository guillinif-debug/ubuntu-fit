package io.github.guillinifdebug.ubuntufit;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import androidx.core.content.FileProvider;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import org.json.JSONObject;

/** Baja la versión nueva acá adentro y abre la pantalla de instalar de Android. La dirección es fija: nadie de afuera puede cambiarla. */
public class ActualizarActivity extends Activity {
  private static final String BASE = "https://guillinif-debug.github.io/ubuntu-fit/";
  private TextView titulo, texto;
  private ProgressBar barra;
  private Button boton, salir;
  private volatile boolean cancelado;
  private boolean bajando, esperaPermiso;
  private File listo;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    LinearLayout c = new LinearLayout(this);
    c.setOrientation(LinearLayout.VERTICAL); c.setGravity(Gravity.CENTER); c.setPadding(dp(32), dp(32), dp(32), dp(32));
    c.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{0xFF17308F, 0xFF0A0E30, 0xFF2A1560}));
    ImageView i = new ImageView(this); i.setImageResource(R.drawable.uf_icono); c.addView(i, medida(dp(104), dp(104), 0));
    titulo = letra(22, 0xFFFFFFFF); titulo.setTypeface(Typeface.DEFAULT_BOLD); c.addView(titulo, medida(-1, -2, 24));
    texto = letra(15, 0xFFC6D0FF); c.addView(texto, medida(-1, -2, 8));
    barra = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    barra.setMax(100); barra.setProgressTintList(ColorStateList.valueOf(0xFF6FB6FF)); barra.setIndeterminateTintList(ColorStateList.valueOf(0xFF6FB6FF));
    c.addView(barra, medida(-1, dp(12), 24));
    boton = tecla(true); c.addView(boton, medida(-1, dp(54), 24));
    salir = tecla(false); c.addView(salir, medida(-1, dp(50), 10));
    salir.setText("Ahora no"); salir.setOnClickListener(v -> finish());
    setContentView(c); getWindow().setStatusBarColor(0xFF17308F); getWindow().setNavigationBarColor(0xFF2A1560);
    baja();
  }

  @Override protected void onDestroy() { cancelado = true; super.onDestroy(); }
  // Vuelve de dar el permiso para instalar
  @Override protected void onResume() { super.onResume(); if (esperaPermiso && listo != null && puede()) { esperaPermiso = false; instala(); } }

  private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
  private LinearLayout.LayoutParams medida(int w, int h, int arriba) { LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w, h); p.topMargin = dp(arriba); return p; }
  private TextView letra(int t, int color) { TextView v = new TextView(this); v.setTextSize(t); v.setTextColor(color); v.setGravity(Gravity.CENTER); return v; }
  private Button tecla(boolean fuerte) {
    Button b = new Button(this); b.setAllCaps(false); b.setTextSize(16); b.setTextColor(0xFFFFFFFF); b.setStateListAnimator(null);
    GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, fuerte ? new int[]{0xFF2E63FF, 0xFF8A4DFF} : new int[]{0x22FFFFFF, 0x22FFFFFF}); g.setCornerRadius(dp(30)); b.setBackground(g);
    return b;
  }
  private void muestra(String t, String s, int avance, String b, View.OnClickListener que) {
    if (isFinishing() || isDestroyed()) return;
    titulo.setText(t); texto.setText(s);
    barra.setVisibility(avance == -2 ? View.INVISIBLE : View.VISIBLE); barra.setIndeterminate(avance == -1); if (avance >= 0) barra.setProgress(avance);
    boton.setVisibility(b == null ? View.INVISIBLE : View.VISIBLE); boton.setText(b); boton.setOnClickListener(que);
  }

  private HttpURLConnection abre(String que) throws Exception {
    HttpURLConnection c = (HttpURLConnection) new URL(BASE + que).openConnection();
    c.setConnectTimeout(15000); c.setReadTimeout(20000); c.setUseCaches(false);
    if (c.getResponseCode() != 200) throw new Exception("red");
    return c;
  }

  private void baja() {
    if (bajando) return;
    bajando = true; muestra("Buscando la versión nueva", "Un segundo…", -1, null, null);
    new Thread(() -> {
      String error = "No se pudo descargar. Revisá internet y probá de nuevo.";
      File f = null; int v = 0;
      try {
        JSONObject j;
        HttpURLConnection c = abre("apk.json?t=" + System.currentTimeMillis());
        try (InputStream e = c.getInputStream()) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] q = new byte[4096]; int n; while ((n = e.read(q)) > 0 && o.size() < 65536) o.write(q, 0, n); j = new JSONObject(o.toString("UTF-8")); }
        v = j.getInt("v"); String que = j.getString("archivo");
        // Huella del archivo publicado: si apk.json la trae, lo bajado tiene que ser exactamente ese archivo
        String huella = j.optString("sha256", "").trim().toLowerCase();
        if (!que.matches("app/ubuntu-fit-\\d+\\.apk")) throw new Exception("archivo");
        if (v <= mia()) { runOnUiThread(() -> muestra("Ya tenés la última versión", "No hay nada para instalar.", -2, "Volver", x -> finish())); bajando = false; return; }
        final int ver = v;
        File d = new File(getCacheDir(), "app"); d.mkdirs(); File[] viejos = d.listFiles(); if (viejos != null) for (File x : viejos) x.delete();
        f = new File(d, "ubuntu-fit-" + v + ".apk");
        c = abre(que); int total = c.getContentLength(), van = 0, antes = -1;
        try (InputStream e = c.getInputStream(); FileOutputStream s = new FileOutputStream(f)) {
          byte[] q = new byte[16384]; int n;
          while ((n = e.read(q)) > 0) {
            if (cancelado) return;
            s.write(q, 0, n); van += n; int p = total > 0 ? (int) (van * 100L / total) : -1;
            if (p != antes) { antes = p; runOnUiThread(() -> muestra("Descargando la versión " + ver, p >= 0 ? p + " %" : "Descargando…", p, null, null)); }
          }
        }
        if (total > 0 && van != total) throw new Exception("incompleta");
        if (huella.matches("[0-9a-f]{64}")) {
          MessageDigest md = MessageDigest.getInstance("SHA-256");
          try (InputStream e = new FileInputStream(f)) { byte[] q = new byte[16384]; int n; while ((n = e.read(q)) > 0) md.update(q, 0, n); }
          StringBuilder hx = new StringBuilder(); for (byte x : md.digest()) hx.append(String.format("%02x", x));
          if (!huella.equals(hx.toString())) { error = "El archivo bajado no coincide con el publicado. Probá de nuevo en unos minutos."; throw new Exception("huella"); }
        }
        // Tiene que ser esta misma app y más nueva. Android además exige la misma firma
        PackageInfo i = getPackageManager().getPackageArchiveInfo(f.getPath(), 0);
        if (i == null || !getPackageName().equals(i.packageName) || i.versionCode <= mia()) { error = "El archivo no es el esperado. Probá de nuevo en unos minutos."; throw new Exception("distinta"); }
        listo = f; error = null;
      } catch (Exception e) { if (f != null) f.delete(); }
      bajando = false; final String er = error;
      runOnUiThread(() -> { if (er == null) instala(); else muestra("No salió", er, -2, "Probar de nuevo", x -> baja()); });
    }, "actualizar").start();
  }

  private int mia() throws Exception { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; }
  private boolean puede() { return Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls(); }

  private void instala() {
    if (isFinishing() || isDestroyed()) return;
    if (!puede()) {
      muestra("Falta un permiso, una sola vez", "Android te pide autorizar a Ubuntu Fit para instalar sus actualizaciones. Activalo y volvé con la flecha.", -2, "Dar permiso", x -> {
        esperaPermiso = true;
        try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); } catch (Exception e) { startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS)); }
      });
      return;
    }
    muestra("Lista para instalar", "Tocá Instalar o Actualizar en el cartel de Android. Tus datos quedan.", 100, "Instalar", x -> instala2());
    instala2();
  }
  private void instala2() {
    try {
      Uri u = FileProvider.getUriForFile(this, getPackageName() + ".archivos", listo);
      startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
    } catch (Exception e) { muestra("No salió", "No pude abrir el instalador de Android.", -2, "Probar de nuevo", x -> instala2()); }
  }
}
