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
    help.setText("Generate a connection code in Purchase inbox. Milo reads new purchase notifications from your default SMS app matching this sender and card. It sends the amount, currency, date and a duplicate check to your chosen account.\n"+prefs.getString("status",""));
    form.addView(help);
    EditText code = field(activity,form,"Phone connection code");
    code.setInputType(129);
    code.setText(pairingCode);
    EditText sender = field(activity,form,"Exact bank sender in Messages");
    EditText card = field(activity,form,"Last four digits of card");
    card.setInputType(2);
    AlertDialog dialog = new AlertDialog.Builder(activity).setTitle("Purchase alerts").setView(form)
        .setPositiveButton("Connect",null).setNegativeButton("Close",null)
        .setNeutralButton("Stop syncing",(d,w)->prefs.edit().clear().apply()).create();
    dialog.show();
    dialog.getButton(-1).setOnClickListener(v->{
      String token = code.getText().toString().trim(), bank = sender.getText().toString().trim(), digits=card.getText().toString();
      if (!token.matches("[a-f0-9-]{36}\\.[a-f0-9]{48}") || bank.isEmpty() || !digits.matches("[0-9]{4}")) {
        Toast.makeText(activity,"Enter the connection code, bank sender and four card digits.",Toast.LENGTH_LONG).show(); return;
      }
      prefs.edit().clear().putString("server",server).putString("code",token).putString("sender",bank)
          .putString("card",digits).putLong("since",System.currentTimeMillis()).apply();
      dialog.dismiss();
      activity.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
    });
  }

  private static EditText field(SureActivity activity,LinearLayout form,String hint) {
    EditText field=new EditText(activity);
    field.setSingleLine(); field.setHint(hint); form.addView(field); return field;
  }
}
