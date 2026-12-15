package com.milo.personalcompanion;

import android.app.Notification;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.os.PersistableBundle;
import android.provider.Telephony;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class PurchaseListener extends NotificationListenerService {
  @Override public void onNotificationPosted(StatusBarNotification notice) {
    SharedPreferences prefs = getSharedPreferences("purchase_alerts", MODE_PRIVATE);
    if (!prefs.contains("owner") || !notice.getPackageName().equals(Telephony.Sms.getDefaultSmsPackage(this))) return;
    Notification n = notice.getNotification();
    if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0 || n.extras == null) return;
    androidx.core.app.NotificationCompat.MessagingStyle style =
        androidx.core.app.NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(n);
    if (style != null) {
      if (style.isGroupConversation()) return;
      for (androidx.core.app.NotificationCompat.MessagingStyle.Message m : style.getMessages()) {
        if (m.getPerson() != null) capture(prefs, m.getPerson().getName(), m.getText(), m.getTimestamp());
      }
    } else {
      capture(prefs, n.extras.getCharSequence(Notification.EXTRA_TITLE),
          n.extras.getCharSequence(Notification.EXTRA_TEXT), n.when);
    }
  }

  private void capture(SharedPreferences prefs, CharSequence sender, CharSequence text, long timestamp) {
    if (sender == null || text == null) return;
    String prefix = sender.toString().trim().toLowerCase(Locale.ROOT) + "/";
    for (String key : prefs.getAll().keySet()) {
      if (!key.startsWith("token/" + prefix)) continue;
      String rule = key.substring("token/".length());
      long since = prefs.getLong("since/" + rule, Long.MAX_VALUE);
      if (timestamp < since) continue;
      PurchaseParser purchase = PurchaseParser.parse(text.toString(), rule.substring(prefix.length()));
      if (purchase == null) continue;
      schedule(sender, text, timestamp, rule, since, purchase);
      return;
    }
  }

  private void schedule(CharSequence sender, CharSequence text, long timestamp, String rule,
                        long since, PurchaseParser purchase) {
    try {
      String identity = sender+"\n"+timestamp+"\n"+text;
      byte[] digest = MessageDigest.getInstance("SHA-256").digest(identity.getBytes(StandardCharsets.UTF_8));
      StringBuilder hex = new StringBuilder();
      for (byte b : digest) hex.append(String.format(Locale.ROOT,"%02x",b & 255));
      String id = hex.toString();
      PersistableBundle data = new PersistableBundle();
      data.putString("event_id",id);
      data.putString("amount",purchase.amount);
      data.putString("currency",purchase.currency);
      data.putString("date",new SimpleDateFormat("yyyy-MM-dd",Locale.ROOT).format(new Date(timestamp)));
      data.putLong("since",since);
      data.putString("rule",rule);
      data.putString("kind",purchase.kind);
      JobInfo job = new JobInfo.Builder(id.hashCode() & Integer.MAX_VALUE, new ComponentName(this,PurchaseDelivery.class))
          .setExtras(data).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build();
      getSystemService(JobScheduler.class).schedule(job);
    } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
  }
}
