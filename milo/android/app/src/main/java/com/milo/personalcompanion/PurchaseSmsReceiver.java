package com.milo.personalcompanion;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.provider.Telephony;
import android.telephony.SmsMessage;

public final class PurchaseSmsReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())
        || context.checkSelfPermission(Manifest.permission.RECEIVE_SMS) != PackageManager.PERMISSION_GRANTED
        || !PurchaseCapture.enabled(context, PurchaseCapture.SMS)) return;

    SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
    if (parts == null || parts.length == 0 || parts[0] == null) return;
    String sender = parts[0].getOriginatingAddress();
    if (sender == null || !PurchaseCapture.accepts(context, PurchaseCapture.SMS, sender)) return;
    StringBuilder body = new StringBuilder();
    for (SmsMessage part : parts) {
      if (part == null || !sender.equals(part.getOriginatingAddress()) || part.getMessageBody() == null) return;
      body.append(part.getMessageBody());
      if (body.length() > 4000) return;
    }
    PurchaseCapture.receive(context, PurchaseCapture.SMS, sender, body, parts[0].getTimestampMillis());
  }
}
