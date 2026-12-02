package com.milo.personalcompanion;
import android.os.Bundle;
import android.content.Intent;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.CapConfig;

public class MainActivity extends BridgeActivity {
  @Override public void onCreate(Bundle savedInstanceState) {
    if (getIntent().getBooleanExtra("offline", false)) {
      String path = getIntent().getBooleanExtra("connection", false) ? "/?mode=offline&tab=settings" : "/?mode=offline";
      config = new CapConfig.Builder(this).setStartPath(path).setLoggingEnabled(false).create();
    }
    registerPlugin(MiloSpeechPlugin.class);
    registerPlugin(MiloMapsPlugin.class);
    registerPlugin(MiloFinancePlugin.class);
    super.onCreate(savedInstanceState);
    openConfiguredServer(getIntent());
  }

  @Override protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    openConfiguredServer(intent);
  }

  private void openConfiguredServer(Intent intent) {
    if (intent.getBooleanExtra("offline", false)) return;
    String server = getSharedPreferences("CapacitorStorage", MODE_PRIVATE).getString("milo-sure-server-v1", BuildConfig.FINANCE_SERVER);
    if (server == null || server.isEmpty()) return;
    try {
      server = FinanceUrl.server(server);
      startActivity(new Intent(this, SureActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK)
        .putExtra("server", server).putExtra("destination", server + "/"));
      finish();
    } catch (IllegalArgumentException invalid) { /* Setup remains available to correct the saved address. */ }
  }
}
