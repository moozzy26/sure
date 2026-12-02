package com.milo.personalcompanion;

import android.content.Intent;
import android.webkit.CookieManager;
import android.webkit.WebStorage;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MiloFinance")
public class MiloFinancePlugin extends Plugin {
  @PluginMethod public void configuration(PluginCall call) {
    JSObject result = new JSObject();
    result.put("server", BuildConfig.FINANCE_SERVER);
    call.resolve(result);
  }

  @PluginMethod public void open(PluginCall call) {
    if (!(getActivity() instanceof MainActivity)) {
      call.reject("Change servers from App menu → Server connection."); return;
    }
    try {
      String server = FinanceUrl.server(call.getString("server", ""));
      String destination = FinanceUrl.destination(server, call.getString("path", "/"));
      getActivity().runOnUiThread(() -> {
        Intent intent = new Intent(getContext(), SureActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
        intent.putExtra("server", server);
        intent.putExtra("destination", destination);
        getActivity().startActivity(intent);
        call.resolve();
        if (getActivity() instanceof MainActivity) getActivity().finish();
      });
    } catch (IllegalArgumentException error) { call.reject(error.getMessage()); }
  }

  @PluginMethod public void disconnect(PluginCall call) {
    if (!(getActivity() instanceof MainActivity)) {
      call.reject("Disconnect from App menu → Server connection."); return;
    }
    getActivity().runOnUiThread(() -> {
      // Preferences holds companion data; only the web session is cleared here.
      CookieManager.getInstance().removeAllCookies(removed -> {
        CookieManager.getInstance().flush();
        WebStorage.getInstance().deleteAllData();
        call.resolve();
      });
    });
  }
}
