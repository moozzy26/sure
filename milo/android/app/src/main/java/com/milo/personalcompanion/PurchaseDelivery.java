package com.milo.personalcompanion;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.SharedPreferences;
import android.os.PersistableBundle;
import org.json.JSONObject;
import java.net.URL;
import java.net.HttpURLConnection;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class PurchaseDelivery extends JobService {
  @Override public boolean onStartJob(JobParameters job) {
    new Thread(() -> jobFinished(job,deliver(job.getExtras()))).start();
    return true;
  }

  private boolean deliver(PersistableBundle alert) {
    SharedPreferences prefs = getSharedPreferences("purchase_alerts",MODE_PRIVATE);
    java.util.Map<String, ?> connection = prefs.getAll();
    String rule = alert.getString("rule");
    String token = (String) connection.get("token/" + rule);
    if (token == null || !Long.valueOf(alert.getLong("since")).equals(connection.get("since/" + rule))) return false;
    HttpURLConnection http = null;
    try {
      URL endpoint = new URL(FinanceUrl.server((String) connection.get("server")) + "/purchase_alerts");
      http = (HttpURLConnection) endpoint.openConnection();
      http.setInstanceFollowRedirects(false);
      http.setConnectTimeout(12000);
      http.setReadTimeout(18000);
      http.setRequestMethod("POST");
      http.setDoOutput(true);
      http.setRequestProperty("Authorization","Bearer "+token);
      http.setRequestProperty("Content-Type","application/json");
      JSONObject payload = new JSONObject();
      for (String key : new String[]{"amount","currency","date","event_id","kind","merchant","recovery_id"}) payload.put(key,alert.getString(key));
      payload.put("manual",alert.getBoolean("manual",false));
      try (OutputStream out = http.getOutputStream()) { out.write(payload.toString().getBytes(StandardCharsets.UTF_8)); }
      int status = http.getResponseCode();
      if (status / 100 == 2) PurchaseCapture.status(this, "Purchase received");
      else if (status == 401) PurchaseCapture.status(this, "Connection expired. Generate a new code in Purchase inbox.");
      else if (status == 409) PurchaseCapture.status(this, "Possible duplicate. Check transactions for that date and amount. No new entry added.");
      else if (status == 422) PurchaseCapture.status(this, "Check the account currency and payment date.");
      else PurchaseCapture.status(this, "Delivery returned " + status);
      return status == 408 || status == 429 || status >= 500;
    } catch (Exception failure) { return true; }
    finally { if (http != null) http.disconnect(); }
  }

  @Override public boolean onStopJob(JobParameters job) { return true; }
}
