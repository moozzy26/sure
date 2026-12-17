package com.milo.personalcompanion;

import static org.junit.Assert.*;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.json.JSONObject;
import org.junit.Assume;
import org.junit.Test;

/** On a dedicated device, supply an isolated account's pairing code and send a test SMS after readiness. */
public class PurchaseSyncDeviceTest {
  @Test public void deliversNewSmsToPairedAccount() throws Exception {
    Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
    File folder = context.getExternalFilesDir(null);
    File config = new File(folder, "purchase-qa.json");
    Assume.assumeTrue("Requires a dedicated device paired to a QA account", config.exists());
    JSONObject input = new JSONObject(new String(Files.readAllBytes(config.toPath()), StandardCharsets.UTF_8));
    SharedPreferences prefs = context.getSharedPreferences("purchase_alerts", Context.MODE_PRIVATE);
    assertFalse("Use a dedicated device without existing pairing", prefs.contains("owner"));
    File ready = new File(folder, "purchase-qa-ready");
    try {
      String rule = input.getString("sender") + "/1234";
      assertTrue(prefs.edit().putString("server", BuildConfig.FINANCE_SERVER)
          .putString("source/" + rule, input.optString("source", PurchaseCapture.MESSAGES))
          .putString("token/" + rule, input.getString("code")).putString("owner", "qa")
          .putLong("since/" + rule, System.currentTimeMillis()).commit());
      assertTrue(ready.createNewFile());
      long deadline = SystemClock.elapsedRealtime() + 120000;
      while (!"Purchase received".equals(prefs.getString("status", "")) && SystemClock.elapsedRealtime() < deadline) {
        SystemClock.sleep(400);
      }
      assertEquals("Purchase received", prefs.getString("status", ""));
    } finally {
      prefs.edit().clear().commit();
      ready.delete();
      config.delete();
    }
  }
}
