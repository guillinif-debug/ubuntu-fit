package io.github.guillinifdebug.ubuntufit;

import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Abre la página. Si la salud está conectada, le pasa lo nuevo casi sin esperar: lo que tarda se entrega en la próxima apertura. */
public class InicioActivity extends LauncherActivity {
  static final String ERROR = "salud_error", LARGO = "salud_largo";
  private String cola;
  private boolean espera, pedido, abierta;

  @Override protected boolean shouldLaunchImmediately() {
    String e = getIntent().getStringExtra(ERROR);
    if (e != null) { cola = "error." + e; return true; }
    espera = Build.VERSION.SDK_INT >= 34 && Sobre.clave(this) != null && Salud.hay(this) && Salud.alguno(this);
    return !espera;
  }

  // Health Connect solo responde con la app a la vista
  @Override protected void onResume() {
    super.onResume();
    if (!espera || pedido) return;
    pedido = true;
    boolean largo = getIntent().getBooleanExtra(LARGO, false);
    String antes = largo ? null : Sobre.pendiente(this);
    boolean yaMismo = !largo && (antes != null || Sobre.reciente(this));
    Handler h = new Handler(Looper.getMainLooper());
    Salud.lee(this, largo ? 30 : Sobre.dias(this), t -> {
      String s = null;
      try { if (t != null) s = Sobre.cierra(t, Sobre.clave(this)); } catch (Exception e) { s = null; }
      String listo = s, f = s != null ? s : largo ? "error.lectura" : null;
      h.post(() -> {
        if (abierta) { if (listo != null && t.contains("\"p\":")) Sobre.pendiente(this, listo); return; }
        if (listo != null) Sobre.entregado(this);
        abre(f);
      });
    });
    // Abrir rápido manda: solo se espera un momento, y nada si ya hay datos guardados o recién entregados
    if (yaMismo) { if (antes != null) Sobre.entregado(this); abre(antes); }
    else h.postDelayed(() -> abre(largo ? "error.tiempo" : null), largo ? 20000 : 1200);
  }

  private void abre(String s) {
    if (abierta || isFinishing() || isDestroyed()) return;
    abierta = true; cola = s; launchTwa();
  }

  @Override protected Uri getLaunchingUrl() {
    Uri u = super.getLaunchingUrl();
    return cola == null ? u : u.buildUpon().encodedFragment("hc=" + cola).build();
  }
}
