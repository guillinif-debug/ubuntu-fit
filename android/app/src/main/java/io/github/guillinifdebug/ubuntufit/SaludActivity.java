package io.github.guillinifdebug.ubuntufit;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

/** La abre el botón «Conectar» de la página: pide los permisos de lectura y vuelve a la app con los datos. */
public class SaludActivity extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    if (b != null) return; // vuelve de la pantalla de permisos
    Uri u = getIntent().getData();
    String k = u == null ? null : u.getQueryParameter("k");
    if (!Sobre.valida(k)) { vuelve("clave"); return; }
    if (Build.VERSION.SDK_INT < 34) { vuelve("version"); return; }
    if (!Salud.hay(this)) { vuelve("falta"); return; }
    Sobre.guarda(this, k);
    boolean todo = true;
    for (String p : Salud.PERMISOS) if (!Salud.puede(this, p)) todo = false;
    // Si ya aceptó algunos (y ya se le mostró la lista actual), no se vuelve a preguntar en cada actualización
    if (todo || Salud.alguno(this) && Sobre.pidio(this) && !"1".equals(u.getQueryParameter("p"))) vuelve(null); else requestPermissions(Salud.PERMISOS, 7);
  }

  @Override public void onRequestPermissionsResult(int n, String[] p, int[] r) {
    if (Salud.alguno(this)) Sobre.yaPidio(this);
    vuelve(Salud.alguno(this) ? null : "permiso");
  }

  private void vuelve(String error) {
    Intent i = new Intent(this, InicioActivity.class).setAction(Intent.ACTION_MAIN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
    if (error != null) i.putExtra(InicioActivity.ERROR, error); else i.putExtra(InicioActivity.LARGO, true);
    startActivity(i); finish(); overridePendingTransition(0, 0);
  }
}
