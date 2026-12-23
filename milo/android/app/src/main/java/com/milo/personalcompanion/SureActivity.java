package com.milo.personalcompanion;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.os.Message;
import android.print.PrintManager;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.*;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.CapConfig;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import org.json.JSONObject;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Sure is the primary app. Native companion plugins are restricted to its configured HTTPS origin. */
public class SureActivity extends BridgeActivity {
  private Runnable enableSms;
  private boolean directSetup;
  private boolean setupOpen;

  private void offerPurchaseSetup() {
    android.content.SharedPreferences onboarding = getSharedPreferences("milo_onboarding", MODE_PRIVATE);
    if (setupOpen || onboarding.getBoolean("purchase_source_v1", false) || isFinishing()) return;
    setupOpen = true;
    new androidx.appcompat.app.AlertDialog.Builder(this)
        .setTitle("Check new SMS for bank purchases?")
        .setMessage("Android gives Milo access to incoming SMS. Only matching bank alerts are processed on this phone. Milo sends amount, currency, date, payment type, recognized merchant and duplicate identifiers to your account. ATM withdrawals move to cash. Your inbox history stays private.")
        .setNegativeButton("Not now", (d,w) -> onboarding.edit().putBoolean("purchase_source_v1", true).apply())
        .setNeutralButton("Notifications", (d,w) -> {
          onboarding.edit().putBoolean("purchase_source_v1", true).apply();
          openPurchaseSetup(false);
        })
        .setPositiveButton("Yes", (d,w) -> {
          onboarding.edit().putBoolean("purchase_source_v1", true).apply();
          requestPurchaseSms(() -> openPurchaseSetup(true));
        }).show();
  }

  void openPurchaseInbox() {
    web.loadUrl(server + "/purchase_inbox");
  }

  private void openPurchaseSetup(boolean direct) {
    if (isFinishing() || !FinanceUrl.trusted(web.getUrl(), server)) return;
    if (getSharedPreferences("purchase_alerts", MODE_PRIVATE).contains("owner")) {
      PurchaseSetup.show(this, server, "");
      return;
    }
    directSetup = direct;
    web.loadUrl(server + "/purchase_inbox");
  }

  private final androidx.activity.result.ActivityResultLauncher<String> smsPermission =
      registerForActivityResult(new androidx.activity.result.contract.ActivityResultContracts.RequestPermission(), granted -> {
        Runnable pending = enableSms;
        enableSms = null;
        if (pending == null) return;
        if (granted) pending.run();
        else PurchaseSetup.smsDenied(this);
      });

  void requestPurchaseSms(Runnable action) {
    enableSms = action;
    smsPermission.launch(android.Manifest.permission.RECEIVE_SMS);
  }

  private static final int IMPORT = 40, EXPORT = 41;
  private static final int MAX_BLOB_BYTES = 32 * 1024 * 1024;
  private WebView web;
  private String server, initialUrl, failedUrl;
  private TextView location, error;
  private ProgressBar progress;
  private LinearLayout errorPanel;
  private ValueCallback<Uri[]> fileCallback;
  private String exportUrl, exportCookie;
  private byte[] exportBytes;
  private boolean exporting;
  private final ExecutorService downloads = Executors.newSingleThreadExecutor();

  @Override public void onCreate(Bundle state) {
    try {
      server = FinanceUrl.server(getIntent().getStringExtra("server"));
      initialUrl = getIntent().getStringExtra("destination");
      if (!FinanceUrl.trusted(initialUrl, server)) throw new IllegalArgumentException();
    } catch (Exception invalid) { super.onCreate(state); finish(); return; }
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
      super.onCreate(state);
      new androidx.appcompat.app.AlertDialog.Builder(this).setMessage("Update Android System WebView to use Milo safely.")
        .setPositiveButton(android.R.string.ok, (dialog, which) -> finish()).setCancelable(false).show(); return;
    }
    config = new CapConfig.Builder(this).setServerUrl(server).setLoggingEnabled(false).setAllowMixedContent(false).create();
    registerPlugin(MiloSpeechPlugin.class); registerPlugin(MiloMapsPlugin.class); registerPlugin(MiloFinancePlugin.class);
    super.onCreate(state);
    LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL);
    root.setBackgroundColor(getColor(R.color.milo_paper));
    // Let only one layer reserve keyboard space. Resizing the window and also
    // applying IME padding can leave the WebView with zero height on a phone.
    getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
    ViewCompat.setOnApplyWindowInsetsListener(root, (view, insets) -> {
      androidx.core.graphics.Insets safe = insets.getInsets(WindowInsetsCompat.Type.systemBars());
      view.setPadding(safe.left, safe.top, safe.right, safe.bottom); return insets;
    });
    LinearLayout toolbar = new LinearLayout(this);
    toolbar.addView(button(R.string.finance_back, v -> goBack()));
    location = new TextView(this); location.setTextColor(getColor(R.color.milo_ink));
    location.setTextSize(14); location.setMaxLines(2); location.setText(R.string.finance_title);
    toolbar.addView(location, new LinearLayout.LayoutParams(0, -2, 1));
    toolbar.addView(button(R.string.finance_menu, this::showMenu));
    toolbar.addView(button(R.string.finance_close, v -> finish()));
    root.addView(toolbar);
    progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
    progress.setContentDescription(getString(R.string.finance_loading)); root.addView(progress);
    errorPanel = new LinearLayout(this); errorPanel.setOrientation(LinearLayout.VERTICAL);
    error = new TextView(this); errorPanel.addView(error);
    errorPanel.addView(button(R.string.finance_retry, v -> web.loadUrl(failedUrl == null ? initialUrl : failedUrl)));
    errorPanel.setVisibility(View.GONE); root.addView(errorPanel);
    web = getBridge().getWebView();
    ((android.view.ViewGroup) web.getParent()).removeView(web);
    // Never retain Capacitor's legacy Java interface fallback on a server page.
    web.removeJavascriptInterface("androidBridge");
    root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1)); setContentView(root);
    configure(web);
    if (state == null || web.restoreState(state) == null) web.loadUrl(initialUrl);
    getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
      @Override public void handleOnBackPressed() { goBack(); }
    });
  }
  private Button button(int label, View.OnClickListener action) {
    Button button = new Button(this); button.setText(label); button.setTextSize(11);
    button.setContentDescription(getString(label)); button.setMinWidth(0); button.setMinimumWidth(0);
    button.setOnClickListener(action); return button;
  }
  @SuppressWarnings("SetJavaScriptEnabled")
  private void configure(WebView view) {
    WebSettings settings = view.getSettings();
    settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
    settings.setAllowFileAccess(false); settings.setAllowContentAccess(false);
    settings.setAllowFileAccessFromFileURLs(false); settings.setAllowUniversalAccessFromFileURLs(false);
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    settings.setMediaPlaybackRequiresUserGesture(true);
    settings.setSupportMultipleWindows(true); settings.setJavaScriptCanOpenWindowsAutomatically(false);
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(view, false);
    getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
        try { FinanceUrl.origin(request.getUrl().toString()); return super.shouldOverrideUrlLoading(v, request); }
        catch (IllegalArgumentException blocked) { return true; }
      }
      @Override public void onPageStarted(WebView v, String url, Bitmap icon) {
        super.onPageStarted(v, url, icon);
        if (FinanceUrl.trusted(url, server) && "/sessions/new".equals(Uri.parse(url).getPath())) clearPhoneSession();
        errorPanel.setVisibility(View.GONE); progress.setVisibility(View.VISIBLE);
        location.setText(getString(R.string.finance_title) + "\n" + Uri.parse(url).getHost());
      }
      @Override public void onPageFinished(WebView v, String url) {
        super.onPageFinished(v, url);
        progress.setVisibility(View.GONE); CookieManager.getInstance().flush();
        if (FinanceUrl.trusted(url, server)) installPageActions(v);
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest request, WebResourceError failure) {
        if (request.isForMainFrame()) showError(request.getUrl().toString(), R.string.finance_error);
      }
      @Override public void onReceivedSslError(WebView v, SslErrorHandler handler, SslError failure) {
        handler.cancel(); showError(failure.getUrl(), R.string.finance_tls_error);
      }
    });
    view.setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
      @Override public boolean onJsAlert(WebView v, String url, String message, JsResult result) {
        new androidx.appcompat.app.AlertDialog.Builder(SureActivity.this).setTitle(Uri.parse(url).getHost()).setMessage(message)
          .setPositiveButton(android.R.string.ok, (dialog, which) -> result.confirm()).setOnCancelListener(dialog -> result.cancel()).show(); return true;
      }
      @Override public boolean onJsConfirm(WebView v, String url, String message, JsResult result) {
        new androidx.appcompat.app.AlertDialog.Builder(SureActivity.this).setTitle(Uri.parse(url).getHost()).setMessage(message)
          .setPositiveButton(android.R.string.ok, (dialog, which) -> result.confirm()).setNegativeButton(android.R.string.cancel, (dialog, which) -> result.cancel())
          .setOnCancelListener(dialog -> result.cancel()).show(); return true;
      }
      @Override public void onProgressChanged(WebView v, int percent) { progress.setProgress(percent); }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback, FileChooserParams params) {
        if (!FinanceUrl.trusted(v.getUrl(), server)) return false;
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = callback;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
        try { startActivityForResult(Intent.createChooser(intent, getString(R.string.finance_import_title)), IMPORT); }
        catch (Exception unavailable) { fileCallback.onReceiveValue(null); fileCallback = null; }
        return true;
      }
      @Override public boolean onCreateWindow(WebView v, boolean dialog, boolean userGesture, Message message) {
        if (!userGesture) return false;
        WebView popup = new WebView(SureActivity.this);
        popup.getSettings().setJavaScriptEnabled(false); popup.getSettings().setAllowFileAccess(false);
        popup.setWebViewClient(new WebViewClient() {
          @Override public boolean shouldOverrideUrlLoading(WebView child, WebResourceRequest request) {
            try { FinanceUrl.origin(request.getUrl().toString()); web.loadUrl(request.getUrl().toString()); }
            catch (IllegalArgumentException ignored) { }
            child.destroy(); return true;
          }
        });
        ((WebView.WebViewTransport) message.obj).setWebView(popup); message.sendToTarget(); return true;
      }
    });
    view.setDownloadListener((url, agent, disposition, mime, length) -> {
      if (!FinanceUrl.trusted(view.getUrl(), server) || !FinanceUrl.trusted(url, server)) {
        Toast.makeText(this, R.string.finance_export_failure, Toast.LENGTH_LONG).show(); return;
      }
      beginExport(url, null, URLUtil.guessFileName(url, disposition, mime), mime);
    });
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
      WebViewCompat.addWebMessageListener(view, "MiloFinanceActions", Collections.singleton(server),
        (v, message, origin, mainFrame, reply) -> {
          if (!mainFrame || !FinanceUrl.trusted(origin.toString(), server) || !FinanceUrl.trusted(v.getUrl(), server)) return;
          String payload = message.getData();
          if (payload == null || payload.length() > MAX_BLOB_BYTES * 4L / 3 + 4096) return;
          try {
            JSONObject data = new JSONObject(payload);
            if ("sessionEnded".equals(data.optString("action"))) {
              // Turbo can update location before WebView.getUrl() catches up.
              // The listener already verifies the trusted origin and main frame.
              clearPhoneSession(); return;
            }
            if ("dashboardReady".equals(data.optString("action"))) { offerPurchaseSetup(); return; }
            if ("pairPurchase".equals(data.optString("action"))) {
              if ("/purchase_inbox/connect".equals(Uri.parse(v.getUrl()).getPath())) {
                String code = data.optString("code");
                if (code.matches("[a-f0-9-]{36}[.][a-f0-9]{48}")) {
                  PurchaseSetup.show(this, server, code, directSetup);
                  directSetup = false;
                }
              }
              return;
            }
            if ("print".equals(data.optString("action"))) { printPage(); return; }
            if (!"export".equals(data.optString("action"))) return;
            byte[] bytes = android.util.Base64.decode(data.getString("base64"), android.util.Base64.DEFAULT);
            if (bytes.length > MAX_BLOB_BYTES) throw new IllegalArgumentException();
            beginExport(null, bytes, data.optString("name", "finance-export"), data.optString("mime", "application/octet-stream"));
          } catch (Exception invalid) { Toast.makeText(this, R.string.finance_export_failure, Toast.LENGTH_LONG).show(); }
        });
    }
  }
  private void installPageActions(WebView view) {
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
    // The export channel is scoped to the same trusted origin as the companion plugins.
    view.evaluateJavascript("(() => { if(window.__miloFinanceActions) return; window.__miloFinanceActions=true;"
      + "const sessionCheck=()=>{if(location.pathname==='/sessions/new')MiloFinanceActions.postMessage(JSON.stringify({action:'sessionEnded'}))};document.addEventListener('turbo:load',sessionCheck);sessionCheck();"
      + "const purchaseSetup=()=>{if(document.querySelector('#milo-day')) MiloFinanceActions.postMessage(JSON.stringify({action:'dashboardReady'}));"
      + "const code=document.querySelector('[data-phone-connection]');if(location.pathname==='/purchase_inbox/connect'&&code&&!code.dataset.opened){code.dataset.opened='1';MiloFinanceActions.postMessage(JSON.stringify({action:'pairPurchase',code:code.textContent.trim()}))}};"
      + "document.addEventListener('turbo:load',purchaseSetup);purchaseSetup();"
      + "window.print=()=>MiloFinanceActions.postMessage(JSON.stringify({action:'print'}));"
      + "const original=HTMLAnchorElement.prototype.click;const blobs=new Map();const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);"
      + "URL.createObjectURL=b=>{const u=create(b);blobs.set(u,b);return u};URL.revokeObjectURL=u=>{blobs.delete(u);revoke(u)};"
      + "async function save(a){try{const blob=blobs.get(a.href)||await(await fetch(a.href)).blob();if(blob.size>33554432)throw Error('Export exceeds 32 MB; use the server download.');"
      + "const reader=new FileReader();reader.onload=()=>MiloFinanceActions.postMessage(JSON.stringify({action:'export',name:a.download||'finance-export',mime:blob.type,base64:reader.result.split(',')[1]}));reader.readAsDataURL(blob);"
      + "}catch(e){alert('Export could not be prepared: '+e.message)}}"
      + "function local(a){return /^(blob:|data:)/.test(a.href)}"
      + "HTMLAnchorElement.prototype.click=function(){if(local(this)){void save(this)}else original.call(this)};"
      + "document.addEventListener('click',e=>{const a=e.target.closest?.('a');if(a&&local(a)){e.preventDefault();void save(a)}},true);"
      + "})()", null);
  }
  private void clearPhoneSession() {
    enableSms = null;
    directSetup = false;
    getSharedPreferences("purchase_alerts", MODE_PRIVATE).edit().clear().apply();
    web.clearHistory(); web.clearCache(true);
    new com.capacitorjs.plugins.localnotifications.LocalNotificationManager(
      new com.capacitorjs.plugins.localnotifications.NotificationStorage(this), this, this, getBridge().getConfig()).cancelAll();
    ((android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancelAll();
    ((MiloSpeechPlugin) getBridge().getPlugin("MiloSpeech").getInstance()).clearSession();
  }
  private void showError(String url, int text) { failedUrl = url; error.setText(text); errorPanel.setVisibility(View.VISIBLE); progress.setVisibility(View.GONE); }
  private void goBack() { if (web.canGoBack()) web.goBack(); else finish(); }
  private void showMenu(View anchor) {
    PopupMenu menu = new PopupMenu(this, anchor);
    String[] names = {"Reminders, lists, places & voice", "Overview & net worth", "Accounts", "Transactions", "Budgets", "Bills", "Goals", "Investments", "Reports", "Imports", "Rules", "Finance assistant", "Providers & settings"};
    String[] paths = {"/milo", "/", "/accounts", "/transactions", "/budgets", "/bills", "/goals", "/portfolio", "/reports", "/imports", "/rules", "/chats", "/settings/providers"};
    for (int i = 0; i < names.length; i++) { final String path = paths[i]; menu.getMenu().add(names[i]).setOnMenuItemClickListener(item -> { web.loadUrl(server + path); return true; }); }
    menu.getMenu().add("Purchase inbox").setOnMenuItemClickListener(item -> { web.loadUrl(server + "/purchase_inbox"); return true; });
    menu.getMenu().add("Purchase alerts").setOnMenuItemClickListener(item -> {
      if (FinanceUrl.trusted(web.getUrl(), server) && "/purchase_inbox/connect".equals(Uri.parse(web.getUrl()).getPath())) {
        web.evaluateJavascript("document.querySelector('[data-phone-connection]')?.textContent || ''", encoded -> {
          String code = "";
          try {
            Object value = new org.json.JSONTokener(encoded).nextValue();
            if (value instanceof String) code = (String) value;
          } catch (org.json.JSONException ignored) { /* Manual pairing is available. */ }
          PurchaseSetup.show(this, server, code);
        });
      } else {
        PurchaseSetup.show(this, server, "");
      }
      return true;
    });
    menu.getMenu().add("Server connection").setOnMenuItemClickListener(item -> {
      startActivity(new Intent(this, MainActivity.class).putExtra("offline", true).putExtra("connection", true)); return true;
    });
    menu.getMenu().add("Previous offline records").setOnMenuItemClickListener(item -> {
      startActivity(new Intent(this, MainActivity.class).putExtra("offline", true)); return true;
    });
    menu.getMenu().add(R.string.finance_refresh).setOnMenuItemClickListener(item -> { web.reload(); return true; });
    menu.getMenu().add(R.string.finance_print).setOnMenuItemClickListener(item -> { printPage(); return true; }); menu.show();
  }
  private void printPage() {
    if (FinanceUrl.trusted(web.getUrl(), server)) ((PrintManager) getSystemService(PRINT_SERVICE)).print("Milo Finance", web.createPrintDocumentAdapter("Milo Finance"), null);
  }
  private void beginExport(String url, byte[] bytes, String name, String mime) {
    if (exporting) { Toast.makeText(this, R.string.finance_export_busy, Toast.LENGTH_LONG).show(); return; }
    exporting = true; exportUrl = url; exportBytes = bytes;
    exportCookie = url == null ? null : CookieManager.getInstance().getCookie(url);
    String safeName = name.replaceAll("[\\\\/\\p{Cntrl}]", "_");
    if (safeName.length() > 160) safeName = safeName.substring(0, 160);
    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
      .setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime).putExtra(Intent.EXTRA_TITLE, safeName);
    try { startActivityForResult(intent, EXPORT); }
    catch (Exception unavailable) { clearExport(); Toast.makeText(this, R.string.finance_export_failure, Toast.LENGTH_LONG).show(); }
  }
  private void clearExport() { exporting = false; exportUrl = null; exportCookie = null; exportBytes = null; }
  @Override public void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    if (request == IMPORT && fileCallback != null) {
      Uri[] uris = null;
      if (result == Activity.RESULT_OK && data != null) {
        if (data.getClipData() != null) {
          uris = new Uri[data.getClipData().getItemCount()];
          for (int i = 0; i < uris.length; i++) uris[i] = data.getClipData().getItemAt(i).getUri();
        } else if (data.getData() != null) uris = new Uri[]{data.getData()};
      }
      fileCallback.onReceiveValue(uris); fileCallback = null;
    }
    if (request == EXPORT) {
      if (result != Activity.RESULT_OK || data == null || data.getData() == null) { clearExport(); return; }
      final Uri destination = data.getData(); final String url = exportUrl, cookie = exportCookie; final byte[] bytes = exportBytes;
      downloads.execute(() -> {
        boolean success = false;
        try (OutputStream output = getContentResolver().openOutputStream(destination, "wt")) {
          if (output == null) throw new java.io.IOException();
          if (bytes != null) output.write(bytes); else download(url, cookie, output); success = true;
        } catch (Exception failure) { /* Never log credential-bearing URLs. */ }
        final boolean saved = success;
        runOnUiThread(() -> { clearExport(); if (!isDestroyed()) Toast.makeText(this, saved ? R.string.finance_export_success : R.string.finance_export_failure, Toast.LENGTH_LONG).show(); });
      });
    }
  }
  private void download(String address, String cookie, OutputStream output) throws Exception {
    String current = address;
    for (int redirects = 0; redirects <= 5; redirects++) {
      FinanceUrl.origin(current);
      HttpURLConnection connection = (HttpURLConnection) new URL(current).openConnection();
      try {
        connection.setInstanceFollowRedirects(false); connection.setConnectTimeout(20000); connection.setReadTimeout(30000);
        if (cookie != null && FinanceUrl.trusted(current, server)) connection.setRequestProperty("Cookie", cookie);
        int status = connection.getResponseCode();
        if (status >= 300 && status <= 399) {
          String next = connection.getHeaderField("Location"); if (next == null) throw new java.io.IOException();
          current = new URL(new URL(current), next).toString(); continue;
        }
        if (status != 200 || connection.getContentType() != null && connection.getContentType().startsWith("text/html")) throw new java.io.IOException();
        try (InputStream input = connection.getInputStream()) {
          byte[] buffer = new byte[32768]; int count; while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
        }
        return;
      } finally { connection.disconnect(); }
    }
    throw new java.io.IOException("Too many redirects");
  }
  @Override public void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state); if(web != null) web.saveState(state); }
  @Override public void onDestroy() {
    if (fileCallback != null) fileCallback.onReceiveValue(null);
    if (web != null) web.stopLoading();
    downloads.shutdown(); super.onDestroy();
  }
}
