package com.milo.personalcompanion;

import static org.junit.Assert.*;
import android.app.Instrumentation;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.*;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONTokener;
import org.junit.Test;

public class MiloFinanceTest extends MiloMockupTest {
  private WebView financeWeb;
  private SureActivity finance;
  private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
  private WebView findWeb(View view) {
    if(view instanceof WebView) return (WebView)view;
    if(view instanceof ViewGroup) for(int i=0;i<((ViewGroup)view).getChildCount();i++){WebView found=findWeb(((ViewGroup)view).getChildAt(i));if(found!=null)return found;}
    return null;
  }
  private String financeJs(String code) throws Exception {
    CountDownLatch latch=new CountDownLatch(1);AtomicReference<String> value=new AtomicReference<>();
    instrumentation.runOnMainSync(()->financeWeb.evaluateJavascript(code, result->{value.set(result);latch.countDown();}));
    assertTrue(latch.await(10,TimeUnit.SECONDS));return String.valueOf(new JSONTokener(value.get()).nextValue());
  }
  private void fixturePage(String origin) throws Exception { fixturePageAt(origin, "/accounts"); }
  private void fixturePageAt(String origin, String path) throws Exception {
    // Supply the history URL too: Android otherwise records about:blank.
    String marker=java.util.UUID.randomUUID().toString();
    instrumentation.runOnMainSync(()->{financeWeb.stopLoading();financeWeb.loadDataWithBaseURL(origin+path, "<html><head><meta http-equiv='Content-Security-Policy' content=\"default-src 'none'; script-src 'self'\"><meta name='viewport' content='width=device-width,initial-scale=1'></head><body data-fixture='"+marker+"'><h1>Finance QA account</h1><input type='file' id='import' aria-label='Import CSV'><a href='javascript:alert(1)'>Blocked scheme</a></body></html>","text/html","utf-8",origin+path);});
    long until=SystemClock.elapsedRealtime()+10000;
    while(!marker.equals(financeJs("document.body?.dataset.fixture || ''")) && SystemClock.elapsedRealtime()<until)SystemClock.sleep(100);
    assertEquals("Wait for the new document, not the preceding fixture",marker,financeJs("document.body?.dataset.fixture || ''"));
    AtomicReference<String> currentUrl=new AtomicReference<>();
    instrumentation.runOnMainSync(()->currentUrl.set(financeWeb.getUrl()));
    assertTrue("Fixture must retain its real page origin: "+currentUrl.get(),FinanceUrl.trusted(currentUrl.get(),origin));
    if(origin.equals("https://finance.example.com")) {
      long ready=SystemClock.elapsedRealtime()+10000;
      while(!"true".equals(financeJs("window.__miloFinanceActions===true")) && SystemClock.elapsedRealtime()<ready)SystemClock.sleep(100);
      assertEquals("true",financeJs("window.__miloFinanceActions===true"));
    }
  }
  private void chooseImportFile() throws Exception {
    // Derive the touch target from the live DOM control, never screenshot coordinates.
    org.json.JSONObject bounds=new org.json.JSONObject(financeJs("(()=>{const e=document.querySelector('#import');e.scrollIntoView();const r=e.getBoundingClientRect();return JSON.stringify({x:r.left+Math.min(r.width,r.height)/2,y:r.top+r.height/2,viewport:innerWidth})})()"));
    AtomicReference<float[]> point=new AtomicReference<>();
    instrumentation.runOnMainSync(()->{
      int[] location=new int[2];financeWeb.getLocationOnScreen(location);
      float scale=financeWeb.getWidth()/(float)bounds.optDouble("viewport");
      point.set(new float[]{location[0]+(float)bounds.optDouble("x")*scale,location[1]+(float)bounds.optDouble("y")*scale});
    });
    long down=SystemClock.uptimeMillis();
    for(int action:new int[]{android.view.MotionEvent.ACTION_DOWN,android.view.MotionEvent.ACTION_UP}) {
      android.view.MotionEvent event=android.view.MotionEvent.obtain(down,SystemClock.uptimeMillis(),action,point.get()[0],point.get()[1],0);
      event.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);
      assertTrue(instrumentation.getUiAutomation().injectInputEvent(event,true));event.recycle();
      SystemClock.sleep(50);
    }
  }
  @Test public void bakedServerOpensOnFirstLaunch() throws Exception {
    org.junit.Assume.assumeFalse(BuildConfig.FINANCE_SERVER.isEmpty());
    String key="milo-sure-server-v1", previous=preferences.getString(key,null);
    Instrumentation.ActivityMonitor monitor=instrumentation.addMonitor(SureActivity.class.getName(),null,false);
    try {
      preferences.edit().remove(key).commit();
      scenario=androidx.test.core.app.ActivityScenario.launch(MainActivity.class);
      finance=(SureActivity)instrumentation.waitForMonitorWithTimeout(monitor,10000);
      assertNotNull("A fresh install must open the baked server without setup",finance);
      assertEquals(BuildConfig.FINANCE_SERVER+"/",finance.getIntent().getStringExtra("destination"));
    } finally {
      instrumentation.removeMonitor(monitor);
      if(finance!=null)instrumentation.runOnMainSync(()->finance.finish());
      if(previous==null)preferences.edit().remove(key).commit();else preferences.edit().putString(key,previous).commit();
    }
  }
  @Test public void sureIsThePrimaryAppAndNativeBridgeIsOriginScoped() throws Exception {
    String key="milo-sure-server-v1", previous=preferences.getString(key,null);
    Instrumentation.ActivityMonitor monitor=instrumentation.addMonitor(SureActivity.class.getName(), null, false);
    try {
      // An explicit empty value disables a baked production origin for setup QA.
      preferences.edit().putString(key, "").putString(KEY,fixture(3600).toString()).commit();
      String before=stored().toString();
      scenario=androidx.test.core.app.ActivityScenario.launch(MainActivity.class);
      waitText("Welcome to Milo.",10000);
      long setupUntil=SystemClock.elapsedRealtime()+10000;
      while(!"false".equals(js("document.querySelector('#milo-server').disabled")) && SystemClock.elapsedRealtime()<setupUntil)SystemClock.sleep(100);
      assertEquals("false",js("document.querySelector('#milo-server').disabled"));
      input("#milo-server","https://finance.example.com?token=private");click("Open Milo");
      waitText("without passwords, query parameters",10000);assertEquals("",preferences.getString(key,null));
      input("#milo-server","https://finance.example.com");click("Open Milo");
      finance=(SureActivity)instrumentation.waitForMonitorWithTimeout(monitor,10000);assertNotNull("Sure should be the main app screen",finance);
      assertEquals("com.milo.personalcompanion",finance.getPackageName());
      assertEquals("https://finance.example.com/",finance.getIntent().getStringExtra("destination"));
      instrumentation.runOnMainSync(()->financeWeb=findWeb(finance.getWindow().getDecorView()));assertNotNull(financeWeb);
      fixturePage("https://finance.example.com");
      assertEquals("android",financeJs("Capacitor.getPlatform()"));
      assertEquals("object",financeJs("typeof androidBridge"));
      assertEquals("object",financeJs("typeof MiloFinanceActions"));
      shell("pm grant com.milo.personalcompanion android.permission.RECORD_AUDIO");
      context.getSharedPreferences("MiloVoice",0).edit().putString("text","Native voice in Sure").putString("id","qa-voice").commit();
      financeJs("window.voiceResult=null;Capacitor.nativePromise('MiloSpeech','getPending',{}).then(value=>window.voiceResult=value.text).catch(error=>window.voiceResult='ERROR:'+error.message)");
      long voiceUntil=SystemClock.elapsedRealtime()+10000;
      while("null".equals(financeJs("window.voiceResult")) && SystemClock.elapsedRealtime()<voiceUntil)SystemClock.sleep(100);
      assertEquals("Native voice in Sure",financeJs("window.voiceResult"));
      financeJs("window.voicePhase='waiting';window.voiceCancelled=false;Capacitor.addListener('MiloSpeech','speechState',state=>window.voicePhase=state.phase);Capacitor.nativePromise('MiloSpeech','listen',{}).then(value=>window.voiceCancelled=value.cancelled===true)");
      long recordingUntil=SystemClock.elapsedRealtime()+15000;
      while(!"recording".equals(financeJs("window.voicePhase")) && SystemClock.elapsedRealtime()<recordingUntil)SystemClock.sleep(100);
      assertEquals("recording",financeJs("window.voicePhase"));
      financeJs("history.pushState({},'', '/sessions/new');document.dispatchEvent(new Event('turbo:load'))");
      assertEquals("/sessions/new",financeJs("location.pathname"));
      long logoutUntil=SystemClock.elapsedRealtime()+10000;
      while(context.getSharedPreferences("MiloVoice",0).contains("text") && SystemClock.elapsedRealtime()<logoutUntil)SystemClock.sleep(100);
      assertNull(context.getSharedPreferences("MiloVoice",0).getString("text",null));
      long cancelledUntil=SystemClock.elapsedRealtime()+10000;
      while(!"true".equals(financeJs("window.voiceCancelled")) && SystemClock.elapsedRealtime()<cancelledUntil)SystemClock.sleep(100);
      assertEquals("true",financeJs("window.voiceCancelled"));
      fixturePage("https://finance.example.com");
      instrumentation.runOnMainSync(()->{
        assertFalse(financeWeb.getSettings().getAllowFileAccess());assertFalse(financeWeb.getSettings().getAllowContentAccess());
        assertEquals(WebSettings.MIXED_CONTENT_NEVER_ALLOW,financeWeb.getSettings().getMixedContentMode());
      });
      // Exercise the real chooser callback and scoped blob-export channel with test-owned documents.
      java.io.File importFile=new java.io.File(context.getCacheDir(),"finance-import.csv");
      java.nio.file.Files.write(importFile.toPath(),"date,name,amount\n2026-12-02,QA,-12.50\n".getBytes(java.nio.charset.StandardCharsets.UTF_8));
      android.net.Uri importUri=androidx.core.content.FileProvider.getUriForFile(context,context.getPackageName()+".fileprovider",importFile);
      java.io.File exportFile=new java.io.File(context.getCacheDir(),"finance-export.csv");
      java.nio.file.Files.write(exportFile.toPath(),new byte[0]);
      android.net.Uri exportUri=androidx.core.content.FileProvider.getUriForFile(context,context.getPackageName()+".fileprovider",exportFile);
      AtomicReference<String> documentAction=new AtomicReference<>();
      Instrumentation.ActivityMonitor documents=new Instrumentation.ActivityMonitor(){
        @Override public Instrumentation.ActivityResult onStartActivity(android.content.Intent intent){
          documentAction.set(intent.getAction());
          if(android.content.Intent.ACTION_CHOOSER.equals(intent.getAction()))return new Instrumentation.ActivityResult(android.app.Activity.RESULT_OK,new android.content.Intent().setData(importUri));
          if(android.content.Intent.ACTION_CREATE_DOCUMENT.equals(intent.getAction()))return new Instrumentation.ActivityResult(android.app.Activity.RESULT_OK,new android.content.Intent().setData(exportUri));
          return null;
        }
      };
      instrumentation.addMonitor(documents);
      try {
        financeJs("window.importedFile=null;window.inputClicked=false;document.querySelector('#import').onclick=()=>window.inputClicked=true;document.querySelector('#import').onchange=async e=>{try{window.importedFile=await e.target.files[0].text()}catch(error){window.importedFile='ERROR:'+error.name+':'+error.message}}");
        chooseImportFile();
        long importedUntil=SystemClock.elapsedRealtime()+10000;
        while("null".equals(financeJs("window.importedFile")) && SystemClock.elapsedRealtime()<importedUntil)SystemClock.sleep(100);
        assertEquals("The real file control must receive the touch","true",financeJs("window.inputClicked"));
        assertEquals("The Android document picker must be invoked",android.content.Intent.ACTION_CHOOSER,documentAction.get());
        assertEquals("date,name,amount\n2026-12-02,QA,-12.50\n",financeJs("window.importedFile"));
        financeJs("(()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['date,amount\\n2026-12-02,12.50'],{type:'text/csv'}));a.download='qa.csv';a.click();URL.revokeObjectURL(a.href)})()");
        long savedUntil=SystemClock.elapsedRealtime()+10000;
        while(exportFile.length()==0 && SystemClock.elapsedRealtime()<savedUntil)SystemClock.sleep(100);
        assertEquals("date,amount\n2026-12-02,12.50",new String(java.nio.file.Files.readAllBytes(exportFile.toPath()),java.nio.charset.StandardCharsets.UTF_8));
      } finally {instrumentation.removeMonitor(documents);importFile.delete();exportFile.delete();}
      fixturePage("https://other.example.com");
      assertEquals("undefined",financeJs("typeof MiloFinanceActions"));
      assertEquals("undefined",financeJs("typeof androidBridge"));
      assertEquals("undefined",financeJs("typeof Capacitor"));
      instrumentation.runOnMainSync(()->finance.finish());finance=null;
      assertEquals(before,stored().toString());
      // A normal cold launch now opens Sure's dashboard directly, not the companion home.
      scenario.close();
      // waitForMonitorWithTimeout removes its monitor after the first match.
      monitor=instrumentation.addMonitor(SureActivity.class.getName(),null,false);
      scenario=androidx.test.core.app.ActivityScenario.launch(MainActivity.class);
      finance=(SureActivity)instrumentation.waitForMonitorWithTimeout(monitor,10000);assertNotNull("A normal launch must reopen Sure",finance);
      assertEquals("https://finance.example.com/",finance.getIntent().getStringExtra("destination"));
      assertEquals(before,stored().toString());
    } finally {
      if(finance!=null)instrumentation.runOnMainSync(()->finance.finish());instrumentation.removeMonitor(monitor);
      if(previous==null)preferences.edit().remove(key).commit();else preferences.edit().putString(key,previous).commit();
    }
  }
}
