package io.github.guillinifdebug.ubuntufit;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** Android la abre cuando la persona pregunta para qué se usan sus datos de salud. */
public class PrivacidadActivity extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://guillinif-debug.github.io/ubuntu-fit/privacidad.html"))); } catch (Exception e) { /* sin navegador */ }
    finish();
  }
}
