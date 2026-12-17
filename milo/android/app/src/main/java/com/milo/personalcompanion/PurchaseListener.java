package com.milo.personalcompanion;

import android.app.Notification;
import android.provider.Telephony;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import androidx.core.app.NotificationCompat.MessagingStyle;

public class PurchaseListener extends NotificationListenerService {
  @Override public void onNotificationPosted(StatusBarNotification notice) {
    String pkg = notice.getPackageName();
    boolean messages = pkg.equals(Telephony.Sms.getDefaultSmsPackage(this));
    String source = messages ? PurchaseCapture.MESSAGES : PurchaseCapture.APP + pkg;
    if (!PurchaseCapture.enabled(this, source)) return;
    Notification n = notice.getNotification();
    if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0 || n.extras == null) return;
    CharSequence title = n.extras.getCharSequence(Notification.EXTRA_TITLE);
    CharSequence body = n.extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
    if (body == null || body.length() == 0) body = n.extras.getCharSequence(Notification.EXTRA_TEXT);
    long time = n.when > 0 ? n.when : notice.getPostTime();
    if (!messages) {
      if (body != null) PurchaseCapture.receive(this, source, pkg, title == null ? body : title + "\n" + body, time);
      return;
    }
    MessagingStyle style = MessagingStyle.extractMessagingStyleFromNotification(n);
    if (style == null) {
      PurchaseCapture.receive(this, source, title, body, time);
    } else if (!style.isGroupConversation()) {
      for (MessagingStyle.Message message : style.getMessages()) {
        if (message.getPerson() != null) {
          PurchaseCapture.receive(this, source, message.getPerson().getName(), message.getText(), message.getTimestamp());
        }
      }
    }
  }
}
