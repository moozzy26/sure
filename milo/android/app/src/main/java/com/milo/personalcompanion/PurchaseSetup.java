package com.milo.personalcompanion;

import android.Manifest;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.provider.Telephony;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.appcompat.app.AlertDialog;
import java.util.Locale;
import java.util.TreeMap;

final class PurchaseSetup {
  private static boolean notificationAccess(SureActivity activity) {
    if (Build.VERSION.SDK_INT >= 27) {
      return activity.getSystemService(NotificationManager.class)
          .isNotificationListenerAccessGranted(new ComponentName(activity, PurchaseListener.class));
    }
    return androidx.core.app.NotificationManagerCompat.getEnabledListenerPackages(activity)
        .contains(activity.getPackageName());
  }

  private static String provider(SureActivity activity, String source) {
    if (source.equals(PurchaseCapture.SMS)) return "Direct SMS";
    if (!source.startsWith(PurchaseCapture.APP)) return "Messages notifications";
    String pkg = source.substring(PurchaseCapture.APP.length());
    PackageManager pm = activity.getPackageManager();
    try {
      return "Bank app · " + pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0));
    } catch (PackageManager.NameNotFoundException missing) {
      return "App unavailable · " + pkg;
    }
  }

  static void show(SureActivity activity, String server, String pairingCode) {
    show(activity, server, pairingCode, false);
  }

  static void show(SureActivity activity, String server, String pairingCode, boolean directSetup) {
    SharedPreferences prefs = activity.getSharedPreferences("purchase_alerts", 0);
    LinearLayout form = new LinearLayout(activity);
    form.setOrientation(LinearLayout.VERTICAL);
    int padding = activity.getResources().getDimensionPixelSize(R.dimen.purchase_spacing);
    form.setPadding(padding, 0, padding, 0);
    boolean sms = activity.checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED;
    boolean notifications = notificationAccess(activity);
    note(activity, form, "SMS permission " + (sms ? "on" : "off") + "  ·  Notification access "
        + (notifications ? "on" : "off") + "\n" + prefs.getString("status", "No recent delivery status"));
    boolean sameServer = server.equals(prefs.getString("server", ""));
    if (sameServer && prefs.contains("owner")) {
      note(activity, form, "Tap a connection to change its source or test an alert.");
      for (String key : prefs.getAll().keySet()) {
        if (!key.startsWith("token/")) continue;
        String rule = key.substring(6);
        String source = PurchaseCapture.source(prefs, rule);
        String name = provider(activity, source);
        boolean allowed = source.equals(PurchaseCapture.SMS) ? sms : notifications;
        if (!allowed) name += " · Permission needed";
        Button manage = new Button(activity);
        manage.setAllCaps(false);
        manage.setText("Provider: " + rule.replace("/", " · ") + "\n" + name);
        manage.setOnClickListener(v -> choose(activity, server, prefs, rule, prefs.getString(key, ""), false));
        form.addView(manage);
      }
    }
    if (pairingCode.isEmpty()) {
      Button start = new Button(activity);
      start.setText("Choose account in Purchase inbox");
      form.addView(start);
      start.setTag("inbox");
      note(activity, form, "Generate a code there to connect a card. You can also enter an existing code here.");
    } else {
      note(activity, form, "Account selected. Enter the bank sender and the four digits printed in the alert. Message text stays on this phone.");
    }
    EditText code = field(activity, form, "Phone connection code");
    code.setInputType(129);
    code.setText(pairingCode);
    code.setSaveEnabled(false);
    if (!pairingCode.isEmpty()) code.setVisibility(android.view.View.GONE);
    EditText sender = field(activity, form, "Bank sender as shown in Messages");
    EditText card = field(activity, form, "Last four digits of card");
    card.setInputType(2);
    CheckBox interac = new CheckBox(activity);
    interac.setText("Interac e-Transfers (CAD bank account)");
    interac.setOnCheckedChangeListener((button, checked) -> card.setEnabled(!checked));
    form.addView(interac);
    ScrollView scroll = new ScrollView(activity);
    scroll.addView(form);
    AlertDialog dialog = new AlertDialog.Builder(activity).setTitle("Purchase alerts").setView(scroll)
        .setPositiveButton("Connect", null).setNegativeButton("Close", null)
        .setNeutralButton("Stop syncing", (d,w) -> prefs.edit().clear().apply()).create();
    dialog.show();
    android.view.View start = form.findViewWithTag("inbox");
    if (start != null) start.setOnClickListener(v -> {
      dialog.dismiss();
      activity.openPurchaseInbox();
    });
    dialog.getButton(-1).setOnClickListener(v -> {
      String token = code.getText().toString().trim();
      String bank = sender.getText().toString().trim().toLowerCase(Locale.ROOT);
      String digits = interac.isChecked() ? "interac" : card.getText().toString();
      if (!token.matches("[a-f0-9-]{36}\\.[a-f0-9]{48}") || bank.isEmpty() || bank.contains("/")
          || !digits.matches("[0-9]{4}|interac")) {
        Toast.makeText(activity, "Enter the connection code, bank sender and four card digits.", Toast.LENGTH_LONG).show();
        return;
      }
      dialog.dismiss();
      if (directSetup && sms) connect(activity, server, prefs, bank + "/" + digits, token, PurchaseCapture.SMS, true);
      else choose(activity, server, prefs, bank + "/" + digits, token, true);
    });
  }

  private static void choose(SureActivity activity, String server, SharedPreferences prefs,
                             String rule, String token, boolean pairing) {
    String[] choices = {"Direct SMS", "Messages notifications", "Bank app notifications", "Test a message privately"};
    new AlertDialog.Builder(activity).setTitle("Choose one source per card")
        .setItems(choices, (d, which) -> {
          if (which == 3) {
            testMessage(activity, rule.substring(rule.lastIndexOf('/') + 1));
            return;
          }
          if (which == 0) {
            new AlertDialog.Builder(activity).setTitle("Receive new SMS?")
                .setMessage("Android allows Milo to receive all new SMS. Only this sender and card or transfer rule are matched. Milo skips verification codes and cannot open your inbox. This replaces the previous source for this connection.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Allow SMS", (a,b) -> activity.requestPurchaseSms(
                    () -> connect(activity, server, prefs, rule, token, PurchaseCapture.SMS, pairing))).show();
          } else if (which == 1) {
            connect(activity, server, prefs, rule, token, PurchaseCapture.MESSAGES, pairing);
          } else {
            PackageManager pm = activity.getPackageManager();
            TreeMap<String,String> apps = new TreeMap<>();
            for (ResolveInfo app : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
              String pkg = app.activityInfo.packageName;
              if (pkg.equals(activity.getPackageName()) || pkg.equals(Telephony.Sms.getDefaultSmsPackage(activity))) continue;
              apps.put(app.loadLabel(pm) + "\n" + pkg, pkg);
            }
            String[] labels = apps.keySet().toArray(new String[0]);
            new AlertDialog.Builder(activity).setTitle("Select your bank app")
                .setItems(labels, (a,i) -> connect(activity, server, prefs, rule, token,
                    PurchaseCapture.APP + apps.get(labels[i]), pairing)).setNegativeButton("Cancel", null).show();
          }
        }).setNegativeButton("Cancel", null).show();
  }

  private static void connect(SureActivity activity, String server, SharedPreferences prefs,
                              String rule, String token, String mode, boolean pairing) {
    if (token.isEmpty() || (!pairing && !token.equals(prefs.getString("token/" + rule, "")))) return;
    boolean reset = !server.equals(prefs.getString("server", ""))
        || !token.substring(0,36).equals(prefs.getString("owner", ""));
    SharedPreferences.Editor edit = prefs.edit();
    if (reset) edit.clear();
    if (!reset && !rule.endsWith("/interac")) {
      for (String key : prefs.getAll().keySet()) {
        if (key.startsWith("token/") && !key.equals("token/" + rule) && key.endsWith(rule.substring(rule.lastIndexOf('/')))) {
          new AlertDialog.Builder(activity).setTitle("Card digits already connected")
              .setMessage("Change the existing connection instead. Using two sources could record the same purchase twice.")
              .setPositiveButton("OK", null).show();
          return;
        }
      }
    }
    edit.putString("server", server).putString("owner", token.substring(0,36))
        .putString("token/" + rule, token).putString("source/" + rule, mode)
        .putLong("since/" + rule, System.currentTimeMillis()).putString("status", "Waiting for a new matching alert").apply();
    if (!mode.equals(PurchaseCapture.SMS) && !notificationAccess(activity)) {
      activity.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
    } else {
      Toast.makeText(activity, "Connected. Reopen Purchase alerts to check status.", Toast.LENGTH_LONG).show();
    }
  }

  static void smsDenied(SureActivity activity) {
    new AlertDialog.Builder(activity).setTitle("SMS permission is off")
        .setMessage("Your previous source is unchanged. Allow SMS in Android settings, then choose Direct SMS again. If unavailable, choose a notification source.")
        .setNegativeButton("Close",null).setPositiveButton("Settings", (d,w) -> activity.startActivity(
            new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + activity.getPackageName())))).show();
  }

  private static void testMessage(SureActivity activity, String digits) {
    EditText input = new EditText(activity);
    input.setHint("Paste a purchase alert without private details");
    input.setSaveEnabled(false);
    if (Build.VERSION.SDK_INT >= 26) input.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
    new AlertDialog.Builder(activity).setTitle("Test only · no transaction")
        .setMessage("Keep the last four digits and currency. Never paste a PIN or verification code.")
        .setView(input).setNegativeButton("Cancel", null).setPositiveButton("Test", (d,w) -> {
          PurchaseParser result = PurchaseParser.parse(input.getText().toString(), digits);
          input.getText().clear();
          new AlertDialog.Builder(activity).setTitle(result == null ? "No safe match" : "Recognized")
              .setMessage(result == null ? "Check the last four digits, currency and wording. You can enter it in Farm & gigs."
                  : result.currency + " " + result.amount + (result.kind.equals("interac_in") ? " in" : " out") + ". Nothing was saved.")
              .setPositiveButton("OK", null).show();
        }).show();
  }

  private static void note(SureActivity activity, LinearLayout form, String text) {
    TextView note = new TextView(activity);
    note.setText(text);
    form.addView(note);
  }

  private static EditText field(SureActivity activity, LinearLayout form, String hint) {
    EditText field = new EditText(activity);
    field.setSingleLine();
    field.setHint(hint);
    form.addView(field);
    return field;
  }
}
