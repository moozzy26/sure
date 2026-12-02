package com.milo.personalcompanion;

import static org.junit.Assert.*;
import android.app.Instrumentation;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.file.Files;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;
import org.json.JSONTokener;
import org.junit.Test;

/** Optional release acceptance against an isolated QA account on the real server.
 * Credentials are supplied to a dedicated emulator at runtime, never in the APK. */
public class MiloLiveServerTest {
  private final Instrumentation instrumentation=InstrumentationRegistry.getInstrumentation();
  private WebView web;
  private WebView findWeb(View v) {
    if(v instanceof WebView)return (WebView)v;
    if(v instanceof ViewGroup)for(int i=0;i<((ViewGroup)v).getChildCount();i++){WebView w=findWeb(((ViewGroup)v).getChildAt(i));if(w!=null)return w;}
    return null;
  }
  private String js(String source)throws Exception {
    CountDownLatch done=new CountDownLatch(1);AtomicReference<String> value=new AtomicReference<>();
    instrumentation.runOnMainSync(()->web.evaluateJavascript(source,r->{value.set(r);done.countDown();}));
    assertTrue(done.await(15,TimeUnit.SECONDS));return String.valueOf(new JSONTokener(value.get()).nextValue());
  }
  private void waitFor(String expression)throws Exception {
    long end=SystemClock.elapsedRealtime()+90000;
    while(SystemClock.elapsedRealtime()<end){if("true".equals(js(expression)))return;SystemClock.sleep(300);}
    fail("Live screen did not become ready: "+expression+" at "+js("location.pathname"));
  }
  private void visit(String url)throws Exception {
    instrumentation.runOnMainSync(()->web.loadUrl(url));
    waitFor("location.href==="+JSONObject.quote(url)+" && document.readyState==='complete'");
  }
  private void screenshot(Context context,String name)throws Exception {
    CountDownLatch painted=new CountDownLatch(1);
    instrumentation.runOnMainSync(()->web.postVisualStateCallback(1,new WebView.VisualStateCallback(){@Override public void onComplete(long id){painted.countDown();}}));
    assertTrue(painted.await(15,TimeUnit.SECONDS));instrumentation.waitForIdleSync();SystemClock.sleep(500);
    Bitmap image=instrumentation.getUiAutomation().takeScreenshot();assertNotNull(image);
    try(FileOutputStream out=new FileOutputStream(new File(context.getExternalFilesDir(null),name))){image.compress(Bitmap.CompressFormat.PNG,100,out);}image.recycle();
  }
  @Test public void opensLiveAppAndPersistsDailyTasks()throws Exception {
    Context context=instrumentation.getTargetContext();
    File file=new File(context.getExternalFilesDir(null),"milo-live-qa.json");
    org.junit.Assume.assumeTrue("Runtime QA credentials required",file.exists());
    JSONObject config=new JSONObject(new String(Files.readAllBytes(file.toPath()), java.nio.charset.StandardCharsets.UTF_8));
    String origin=config.getString("origin");assertEquals(BuildConfig.FINANCE_SERVER,origin);
    SharedPreferences prefs=context.getSharedPreferences("CapacitorStorage",Context.MODE_PRIVATE);
    String key="milo-sure-server-v1",previous=prefs.getString(key,null);
    prefs.edit().remove(key).commit();
    CountDownLatch cleared=new CountDownLatch(1);
    instrumentation.runOnMainSync(()->CookieManager.getInstance().removeAllCookies(result->cleared.countDown()));assertTrue(cleared.await(10,TimeUnit.SECONDS));
    Instrumentation.ActivityMonitor monitor=instrumentation.addMonitor(SureActivity.class.getName(),null,false);
    SureActivity activity=null;
    try(ActivityScenario<MainActivity> scenario=ActivityScenario.launch(MainActivity.class)) {
      activity=(SureActivity)instrumentation.waitForMonitorWithTimeout(monitor,20000);assertNotNull(activity);
      SureActivity current=activity;instrumentation.runOnMainSync(()->web=findWeb(current.getWindow().getDecorView()));assertNotNull(web);
      waitFor("!!document.querySelector('form[action=\"/sessions\"] input[name=email]')");
      js("document.querySelector('input[name=email]').value="+JSONObject.quote(config.getString("email"))+";document.querySelector('input[name=password]').value="+JSONObject.quote(config.getString("password"))+";document.querySelector('form[action=\"/sessions\"]').requestSubmit()");
      waitFor("!!document.querySelector('#milo-day') && document.title==='Milo'");
      assertEquals("android",js("Capacitor.getPlatform()"));
      assertEquals("false",js("document.documentElement.scrollWidth>innerWidth"));
      assertEquals("true",js("!!document.querySelector('img[alt=Milo]')"));
      screenshot(context,"milo-2.1-android-dashboard.png");
      visit(origin+"/milo?tab=tasks");
      waitFor("!!document.querySelector('input[placeholder=\"Pick up groceries\"]')");
      String title="Android connected app verification";
      js("(()=>{const e=document.querySelector('input[placeholder=\"Pick up groceries\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,"+JSONObject.quote(title)+");e.dispatchEvent(new Event('input',{bubbles:true}));})()");
      waitFor("[...document.querySelectorAll('button')].some(e=>e.textContent.trim()==='Add task'&&!e.disabled)");
      js("[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Add task').click()");
      waitFor("[...document.querySelectorAll('.record')].some(e=>e.textContent.includes("+JSONObject.quote(title)+"))");
      SystemClock.sleep(1000);instrumentation.runOnMainSync(()->web.reload());
      waitFor("[...document.querySelectorAll('.record')].some(e=>e.textContent.includes("+JSONObject.quote(title)+"))");
      screenshot(context,"milo-2.1-android-my-day.png");
      for(String route:new String[]{"/transactions","/accounts","/bills","/goals","/portfolio","/reports","/imports","/settings/providers"}){
        visit(origin+route);
        assertFalse("Error page at "+route,js("document.body.innerText").contains("We're sorry, but something went wrong"));
        assertEquals("Authenticated app shell missing", "true",js("!!document.querySelector('meta[name=csrf-token]') && document.body.innerText.length>300"));
      }
    } finally {
      instrumentation.removeMonitor(monitor);
      SureActivity current=activity;if(current!=null)instrumentation.runOnMainSync(()->current.finish());
      if(previous==null)prefs.edit().remove(key).commit();else prefs.edit().putString(key,previous).commit();
      file.delete();
    }
  }
}
