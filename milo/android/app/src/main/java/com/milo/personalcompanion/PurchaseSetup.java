package com.milo.personalcompanion;

import android.content.Intent;
import android.content.SharedPreferences;
import android.provider.Settings;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.appcompat.app.AlertDialog;

final class PurchaseSetup {
  static void show(SureActivity activity, String server, String pairingCode) {
    SharedPreferences prefs = activity.getSharedPreferences("purchase_alerts",0);
    LinearLayout form = new LinearLayout(activity);
    form.setOrientation(LinearLayout.VERTICAL);
    TextView help = new TextView(activity);
    help.setText("Generate a connection code in Purchase inbox. Milo reads new purchase notifications from your default SMS app matching this sender and card or Interac selection. It sends the amount, direction, currency, date and a duplicate identifier to your chosen account.\n"+prefs.getString("status",""));
    form.addView(help);
    EditText code = field(activity,form,"Phone connection code");
    code.setInputType(129);
    code.setText(pairingCode);
    EditText sender = field(activity,form,"Exact bank sender in Messages");
    EditText card = field(activity,form,"Last four digits of card");
    card.setInputType(2);
    android.widget.CheckBox interac = new android.widget.CheckBox(activity);
    interac.setText("Interac e-Transfers (CAD bank account)");
    interac.setOnCheckedChangeListener((button, checked) -> card.setEnabled(!checked));
    form.addView(interac);
    android.widget.ScrollView scroll = new android.widget.ScrollView(activity);
    scroll.addView(form);
    AlertDialog dialog = new AlertDialog.Builder(activity).setTitle("Purchase alerts").setView(scroll)
        .setPositiveButton("Connect",null).setNegativeButton("Close",null)
        .setNeutralButton("Stop syncing",(d,w)->prefs.edit().clear().apply()).create();
    dialog.show();
    dialog.getButton(-1).setOnClickListener(v->{
      String token = code.getText().toString().trim(), bank = sender.getText().toString().trim(), digits=interac.isChecked() ? "interac" : card.getText().toString();
      if (!token.matches("[a-f0-9-]{36}\\.[a-f0-9]{48}") || bank.isEmpty() || !digits.matches("[0-9]{4}|interac")) {
        Toast.makeText(activity,"Enter the connection code, bank sender and four card digits.",Toast.LENGTH_LONG).show(); return;
      }
      String rule = bank.toLowerCase(java.util.Locale.ROOT) + "/" + digits;
      SharedPreferences.Editor edit = prefs.edit();
      if (!server.equals(prefs.getString("server", "")) ||
          !token.substring(0,36).equals(prefs.getString("owner",""))) edit.clear();
      edit.putString("server",server).putString("owner",token.substring(0,36))
          .putString("token/" + rule, token).putLong("since/" + rule, System.currentTimeMillis()).apply();
      dialog.dismiss();
      activity.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
    });
  }

  private static EditText field(SureActivity activity,LinearLayout form,String hint) {
    EditText field=new EditText(activity);
    field.setSingleLine(); field.setHint(hint); form.addView(field); return field;
  }
}
