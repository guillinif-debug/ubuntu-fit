package io.github.guillinifdebug.ubuntufit;

import android.annotation.TargetApi;
import android.content.Context;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsGroupedByPeriodResponse;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.HealthPermissions;
import android.health.connect.LocalTimeRangeFilter;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.AggregationType;
import android.health.connect.datatypes.BodyFatRecord;
import android.health.connect.datatypes.DataOrigin;
import android.health.connect.datatypes.DistanceRecord;
import android.health.connect.datatypes.ExerciseSessionRecord;
import android.health.connect.datatypes.HeartRateRecord;
import android.health.connect.datatypes.Record;
import android.health.connect.datatypes.SleepSessionRecord;
import android.health.connect.datatypes.StepsRecord;
import android.health.connect.datatypes.TotalCaloriesBurnedRecord;
import android.health.connect.datatypes.WeightRecord;
import android.health.connect.datatypes.units.Energy;
import android.health.connect.datatypes.units.Length;
import android.os.OutcomeReceiver;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import org.json.JSONArray;
import org.json.JSONObject;

/** Lee de Health Connect (Android 14 o más) lo que guarda Samsung Health u otra app. Solo lectura: nunca escribe. */
@TargetApi(34)
final class Salud {
  static final String[] PERMISOS = {
    HealthPermissions.READ_STEPS, HealthPermissions.READ_SLEEP, HealthPermissions.READ_EXERCISE, HealthPermissions.READ_HEART_RATE,
    HealthPermissions.READ_TOTAL_CALORIES_BURNED, HealthPermissions.READ_DISTANCE, HealthPermissions.READ_WEIGHT, HealthPermissions.READ_BODY_FAT};
  private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");

  private final Context c;
  private final HealthConnectManager hc;
  private final ExecutorService ex = Executors.newCachedThreadPool();
  private final ZoneId zona = ZoneId.systemDefault();

  private Salud(Context c) { this.c = c; hc = c.getSystemService(HealthConnectManager.class); }

  static boolean hay(Context c) { return c.getSystemService(HealthConnectManager.class) != null; }
  static boolean puede(Context c, String p) { return c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
  static boolean alguno(Context c) { for (String p : PERMISOS) if (puede(c, p)) return true; return false; }

  /** Lee en segundo plano y entrega el texto JSON, o null si no hubo nada o falló. */
  static void lee(Context c, int dias, Consumer<String> listo) {
    new Thread(() -> {
      String r = null;
      Salud s = null;
      try { s = new Salud(c.getApplicationContext()); r = s.todo(dias); } catch (Throwable t) { r = null; }
      if (s != null) s.ex.shutdown();
      listo.accept(r);
    }, "salud").start();
  }

  private interface Pide<T> { void con(OutcomeReceiver<T, HealthConnectException> o); }
  private <T> CompletableFuture<T> futuro(Pide<T> p) {
    CompletableFuture<T> f = new CompletableFuture<>();
    try {
      p.con(new OutcomeReceiver<T, HealthConnectException>() {
        @Override public void onResult(T r) { f.complete(r); }
        @Override public void onError(HealthConnectException e) { f.complete(null); }
      });
    } catch (Throwable t) { f.complete(null); }
    return f;
  }
  private static <T> T espera(CompletableFuture<T> f) { try { return f.get(8, TimeUnit.SECONDS); } catch (Exception e) { return null; } }

  private <T extends Record> CompletableFuture<ReadRecordsResponse<T>> registros(Class<T> k, Instant a, Instant b, int n, boolean alDerecho) {
    ReadRecordsRequestUsingFilters<T> q = new ReadRecordsRequestUsingFilters.Builder<>(k)
      .setTimeRangeFilter(new TimeInstantRangeFilter.Builder().setStartTime(a).setEndTime(b).build()).setPageSize(n).setAscending(alDerecho).build();
    return futuro(o -> hc.readRecords(q, ex, o));
  }
  private <T> CompletableFuture<AggregateRecordsResponse<T>> suma(Instant a, Instant b, DataOrigin de, List<AggregationType<T>> que) {
    AggregateRecordsRequest.Builder<T> q = new AggregateRecordsRequest.Builder<>(new TimeInstantRangeFilter.Builder().setStartTime(a).setEndTime(b).build());
    for (AggregationType<T> t : que) q.addAggregationType(t);
    if (de != null) q.addDataOriginsFilter(de);
    AggregateRecordsRequest<T> r = q.build();
    return futuro(o -> hc.aggregate(r, ex, o));
  }
  private String hora(Instant i) { return LocalDateTime.ofInstant(i, zona).format(HORA); }

  private String todo(int dias) throws Exception {
    if (hc == null) return null;
    Instant ya = Instant.now();
    LocalDate hoy = LocalDate.now(zona), de = hoy.minusDays(dias - 1L);
    Instant a = de.atStartOfDay(zona).toInstant();
    JSONObject o = new JSONObject().put("v", 1).put("t", ya.toEpochMilli()), D = new JSONObject();

    CompletableFuture<List<AggregateRecordsGroupedByPeriodResponse<Long>>> pasos = null, pulso = null;
    LocalTimeRangeFilter lf = new LocalTimeRangeFilter.Builder().setStartTime(de.atStartOfDay()).setEndTime(hoy.plusDays(1).atStartOfDay()).build();
    if (puede(c, HealthPermissions.READ_STEPS)) {
      AggregateRecordsRequest<Long> q = new AggregateRecordsRequest.Builder<Long>(lf).addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build();
      pasos = futuro(r -> hc.aggregateGroupByPeriod(q, Period.ofDays(1), ex, r));
    }
    boolean fc = puede(c, HealthPermissions.READ_HEART_RATE);
    if (fc) {
      AggregateRecordsRequest<Long> q = new AggregateRecordsRequest.Builder<Long>(lf).addAggregationType(HeartRateRecord.BPM_AVG).build();
      pulso = futuro(r -> hc.aggregateGroupByPeriod(q, Period.ofDays(1), ex, r));
    }
    // La noche de hoy empezó ayer: se pide desde un día antes
    CompletableFuture<ReadRecordsResponse<SleepSessionRecord>> sue = puede(c, HealthPermissions.READ_SLEEP) ? registros(SleepSessionRecord.class, a.minus(Duration.ofHours(14)), ya, 200, false) : null;
    CompletableFuture<ReadRecordsResponse<ExerciseSessionRecord>> eje = puede(c, HealthPermissions.READ_EXERCISE) ? registros(ExerciseSessionRecord.class, a, ya, 60, false) : null;
    CompletableFuture<ReadRecordsResponse<WeightRecord>> pes = puede(c, HealthPermissions.READ_WEIGHT) ? registros(WeightRecord.class, a, ya, 60, false) : null;
    CompletableFuture<ReadRecordsResponse<BodyFatRecord>> gra = puede(c, HealthPermissions.READ_BODY_FAT) ? registros(BodyFatRecord.class, a, ya, 60, false) : null;

    porDia(D, pasos, StepsRecord.STEPS_COUNT_TOTAL, "p");
    porDia(D, pulso, HeartRateRecord.BPM_AVG, "fc");
    o.put("d", D);

    ReadRecordsResponse<SleepSessionRecord> S = sue == null ? null : espera(sue);
    if (S != null) {
      JSONArray L = new JSONArray();
      for (SleepSessionRecord s : S.getRecords()) {
        long[] m = new long[4]; // ligero, profundo, REM, despierto (en segundos)
        for (SleepSessionRecord.Stage e : s.getStages()) {
          long seg = Duration.between(e.getStartTime(), e.getEndTime()).getSeconds();
          switch (e.getType()) { case 4: m[0] += seg; break; case 5: m[1] += seg; break; case 6: m[2] += seg; break; case 1: case 3: case 7: m[3] += seg; break; default: }
        }
        L.put(new JSONObject().put("i", hora(s.getStartTime())).put("f", hora(s.getEndTime())).put("m", Duration.between(s.getStartTime(), s.getEndTime()).toMinutes())
          .put("li", Math.round(m[0] / 60.0)).put("pr", Math.round(m[1] / 60.0)).put("re", Math.round(m[2] / 60.0)).put("de", Math.round(m[3] / 60.0)));
      }
      o.put("s", L);
    }

    ReadRecordsResponse<ExerciseSessionRecord> E = eje == null ? null : espera(eje);
    if (E != null) {
      JSONArray L = new JSONArray();
      boolean kc = puede(c, HealthPermissions.READ_TOTAL_CALORIES_BURNED), km = puede(c, HealthPermissions.READ_DISTANCE);
      Instant cerca = ya.minus(Duration.ofDays(7));
      List<Runnable> cierra = new ArrayList<>();
      for (ExerciseSessionRecord x : E.getRecords()) {
        Instant i = x.getStartTime(), f = x.getEndTime();
        long seg = Duration.between(i, f).getSeconds();
        if (seg < 120) continue;
        DataOrigin de0 = x.getMetadata().getDataOrigin();
        JSONObject j = new JSONObject().put("i", hora(i)).put("id", i.getEpochSecond()).put("s", seg).put("t", x.getExerciseType());
        if (x.getTitle() != null) j.put("n", x.getTitle().toString());
        L.put(j);
        CompletableFuture<AggregateRecordsResponse<Energy>> k = kc ? suma(i, f, de0, List.of(TotalCaloriesBurnedRecord.ENERGY_TOTAL)) : null;
        CompletableFuture<AggregateRecordsResponse<Length>> d = km ? suma(i, f, de0, List.of(DistanceRecord.DISTANCE_TOTAL)) : null;
        CompletableFuture<AggregateRecordsResponse<Long>> h = fc ? suma(i, f, null, List.of(HeartRateRecord.BPM_AVG, HeartRateRecord.BPM_MAX)) : null;
        CompletableFuture<ReadRecordsResponse<HeartRateRecord>> cv = fc && i.isAfter(cerca) ? registros(HeartRateRecord.class, i, f, 2000, true) : null;
        cierra.add(() -> {
          try {
            AggregateRecordsResponse<Energy> K = k == null ? null : espera(k);
            if (K != null && K.get(TotalCaloriesBurnedRecord.ENERGY_TOTAL) != null) j.put("k", Math.round(K.get(TotalCaloriesBurnedRecord.ENERGY_TOTAL).getInCalories() / 1000));
            AggregateRecordsResponse<Length> M = d == null ? null : espera(d);
            if (M != null && M.get(DistanceRecord.DISTANCE_TOTAL) != null) j.put("km", Math.round(M.get(DistanceRecord.DISTANCE_TOTAL).getInMeters() / 10) / 100.0);
            AggregateRecordsResponse<Long> H = h == null ? null : espera(h);
            if (H != null) { if (H.get(HeartRateRecord.BPM_AVG) != null) j.put("fc", H.get(HeartRateRecord.BPM_AVG)); if (H.get(HeartRateRecord.BPM_MAX) != null) j.put("fm", H.get(HeartRateRecord.BPM_MAX)); }
            ReadRecordsResponse<HeartRateRecord> V = cv == null ? null : espera(cv);
            if (V != null) j.put("cv", curva(V.getRecords(), i, seg));
          } catch (Exception e) { /* ese dato queda sin cargar */ }
        });
      }
      for (Runnable r : cierra) r.run();
      o.put("e", L);
    }

    ReadRecordsResponse<WeightRecord> W = pes == null ? null : espera(pes);
    if (W != null) { JSONArray L = new JSONArray(); for (WeightRecord w : W.getRecords()) L.put(new JSONArray().put(hora(w.getTime())).put(Math.round(w.getWeight().getInGrams() / 100) / 10.0)); o.put("w", L); }
    ReadRecordsResponse<BodyFatRecord> G = gra == null ? null : espera(gra);
    if (G != null) { JSONArray L = new JSONArray(); for (BodyFatRecord g : G.getRecords()) L.put(new JSONArray().put(hora(g.getTime())).put(Math.round(g.getPercentage().getValue() * 10) / 10.0)); o.put("g", L); }
    return o.toString();
  }

  private void porDia(JSONObject D, CompletableFuture<List<AggregateRecordsGroupedByPeriodResponse<Long>>> f, AggregationType<Long> t, String k) throws Exception {
    List<AggregateRecordsGroupedByPeriodResponse<Long>> L = f == null ? null : espera(f);
    if (L == null) return;
    for (AggregateRecordsGroupedByPeriodResponse<Long> r : L) {
      Long v = r.get(t);
      if (v == null || v <= 0) continue;
      String dia = r.getStartTime().toLocalDate().toString();
      if (!D.has(dia)) D.put(dia, new JSONObject());
      D.getJSONObject(dia).put(k, v);
    }
  }

  /** Pulso del ejercicio en hasta 90 puntos parejos en el tiempo. Los huecos repiten el valor anterior. */
  private static JSONArray curva(List<HeartRateRecord> L, Instant i, long seg) {
    int n = (int) Math.max(10, Math.min(90, seg / 20)), con = 0;
    double[] s = new double[n]; int[] q = new int[n];
    for (HeartRateRecord r : L) for (HeartRateRecord.HeartRateSample m : r.getSamples()) {
      long d = Duration.between(i, m.getTime()).getSeconds();
      if (d < 0 || d > seg) continue;
      int k = (int) Math.min(n - 1, d * n / seg); s[k] += m.getBeatsPerMinute(); q[k]++;
    }
    for (int x : q) if (x > 0) con++;
    JSONArray o = new JSONArray();
    if (con < n * 0.4) return o;
    int p = 0; while (q[p] == 0) p++;
    long v = Math.round(s[p] / q[p]);
    for (int k = 0; k < n; k++) { if (q[k] > 0) v = Math.round(s[k] / q[k]); o.put(v); }
    return o;
  }
}
