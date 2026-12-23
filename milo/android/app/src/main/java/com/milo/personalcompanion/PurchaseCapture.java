package com.milo.personalcompanion;

import android.content.Context;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.os.PersistableBundle;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

final class PurchaseCapture {
  static final String MESSAGES = "messages";
  static final String SMS = "sms";
  static final String APP = "app:";

  private static SharedPreferences prefs(Context context) {
    return context.getSharedPreferences("purchase_alerts", Context.MODE_PRIVATE);
  }

  static String source(SharedPreferences prefs, String rule) {
    return prefs.getString("source/" + rule, MESSAGES);
  }

  static boolean enabled(Context context, String mode) {
    SharedPreferences prefs = prefs(context);
    if (!prefs.contains("owner")) return false;
    for (String key : prefs.getAll().keySet()) {
      if (key.startsWith("token/") && mode.equals(source(prefs, key.substring(6)))) return true;
    }
    return false;
  }

  static boolean accepts(Context context, String mode, String sender) {
    SharedPreferences prefs = prefs(context);
    String prefix = "token/" + sender.trim().toLowerCase(Locale.ROOT) + "/";
    for (String key : prefs.getAll().keySet()) {
      if (key.startsWith(prefix) && mode.equals(source(prefs, key.substring(6)))) return true;
    }
    return false;
  }

  static void status(Context context, String message) {
    prefs(context).edit().putString("status", message).apply();
  }

  static void receive(Context context, String mode, CharSequence sender, CharSequence text, long timestamp) {
    if (sender == null || text == null || timestamp <= 0) return;
    SharedPreferences prefs = prefs(context);
    if (!prefs.contains("owner")) return;
    String prefix = sender.toString().trim().toLowerCase(Locale.ROOT) + "/";
    boolean matchedSource = false;
    for (String key : prefs.getAll().keySet()) {
      if (!key.startsWith("token/")) continue;
      String rule = key.substring(6);
      if (!mode.equals(source(prefs, rule))) continue;
      if (!mode.startsWith(APP) && !rule.startsWith(prefix)) continue;
      long since = prefs.getLong("since/" + rule, Long.MAX_VALUE);
      if (timestamp < since) continue;
      matchedSource = true;
      PurchaseParser purchase = PurchaseParser.parse(text.toString(), rule.substring(rule.lastIndexOf('/') + 1));
      if (purchase == null) continue;
      schedule(context, sender, text, timestamp, rule, since, purchase, false);
      return;
    }
    if (matchedSource) status(context, "Alert skipped. Check the last four digits, currency and purchase wording.");
  }

  private static String identifier(String identity) {
    try {
      byte[] digest = MessageDigest.getInstance("SHA-256").digest(identity.getBytes(StandardCharsets.UTF_8));
      StringBuilder hex = new StringBuilder();
      for (byte b : digest) hex.append(String.format(Locale.ROOT,"%02x",b & 255));
      return hex.toString();
    } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
  }

  static boolean recover(Context context, String rule, long since, String text, long timestamp, PurchaseParser purchase) {
    if (since <= 0 || since != prefs(context).getLong("since/" + rule, 0)) return false;
    return schedule(context, "", text, timestamp, rule, since, purchase, true);
  }

  private static boolean schedule(Context context, CharSequence sender, CharSequence text, long timestamp, String rule,
                        long since, PurchaseParser purchase, boolean manual) {
    String date = new SimpleDateFormat("yyyy-MM-dd",Locale.ROOT).format(new Date(timestamp));
    String recoveryId = identifier("recovery\n" + rule + "\n" + date + "\n" + text.toString().trim());
    String id = manual ? recoveryId : identifier(sender+"\n"+timestamp+"\n"+text);
    PersistableBundle data = new PersistableBundle();
    data.putString("event_id",id);
    data.putString("amount",purchase.amount);
    data.putString("currency",purchase.currency);
    data.putString("date", date);
    data.putString("recovery_id", recoveryId);
    data.putBoolean("manual", manual);
    if (purchase.merchant != null) data.putString("merchant", purchase.merchant);
    data.putLong("since",since);
    data.putString("rule",rule);
    data.putString("kind",purchase.kind);
    JobInfo job = new JobInfo.Builder(id.hashCode() & Integer.MAX_VALUE, new ComponentName(context,PurchaseDelivery.class))
        // Avoid Android batching a small purchase with unrelated background jobs.
        // A missed network constraint is retried by PurchaseDelivery.
        .setExtras(data).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        .setOverrideDeadline(0L).setPersisted(true).build();
    int result = context.getSystemService(JobScheduler.class).schedule(job);
    status(context, result == JobScheduler.RESULT_SUCCESS ? "Purchase queued for delivery" : "Android could not queue this purchase");
    return result == JobScheduler.RESULT_SUCCESS;
  }
}
