package com.milo.personalcompanion;

import static org.junit.Assert.*;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.service.notification.StatusBarNotification;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;
import org.junit.*;
import org.junit.runner.RunWith;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.Instant;
import java.time.LocalDate;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Exercises the real release WebView and Capacitor plugins on a dedicated emulator. */
@RunWith(AndroidJUnit4.class)
public class MiloFlowsTest {
  Context context;
  SharedPreferences preferences;
  String original;
  ActivityScenario<MainActivity> scenario;
  static final String KEY="milo-data-v2";

  void shell(String command) throws Exception {
    try (ParcelFileDescriptor p=InstrumentationRegistry.getInstrumentation().getUiAutomation().executeShellCommand(command);
         java.io.InputStream in=new ParcelFileDescriptor.AutoCloseInputStream(p)) { while(in.read()!=-1){} }
  }
  @Before public void setup() throws Exception {
    context=InstrumentationRegistry.getInstrumentation().getTargetContext();
    preferences=context.getSharedPreferences("CapacitorStorage",Context.MODE_PRIVATE);
    original=preferences.getString(KEY,null);
    shell("pm grant com.milo.personalcompanion android.permission.POST_NOTIFICATIONS");
    shell("appops set com.milo.personalcompanion SCHEDULE_EXACT_ALARM allow");
    ((NotificationManager)context.getSystemService(Context.NOTIFICATION_SERVICE)).cancelAll();
  }
  @After public void cleanup() throws Exception {
    if(scenario!=null) scenario.close();
    SharedPreferences.Editor edit=preferences.edit();
    if(original==null)edit.remove(KEY);else edit.putString(KEY,original);
    edit.commit();
    ((NotificationManager)context.getSystemService(Context.NOTIFICATION_SERVICE)).cancelAll();
  }
  JSONObject fixture(long dueSeconds) throws Exception {
    String day=LocalDate.now().toString();
    return new JSONObject().put("version",2).put("currency","SAR")
      .put("reminders",new JSONArray().put(new JSONObject().put("id","native-qa-reminder").put("title","Milo background reminder QA").put("due",Instant.now().plusSeconds(dueSeconds).toString()).put("done",false)))
      .put("tasks",new JSONArray().put(new JSONObject().put("id","native-qa-task").put("title","Emulator task").put("list","QA list").put("done",false)))
      .put("places",new JSONArray().put(new JSONObject().put("id","native-qa-place").put("title","Emulator cafe").put("address","Test Street, Riyadh").put("note","Saved route note")))
      .put("entries",new JSONArray()
        .put(new JSONObject().put("id","native-qa-income").put("date",day).put("type","income").put("cents",100000).put("note","QA salary").put("category","Salary"))
        .put(new JSONObject().put("id","native-qa-expense").put("date",day).put("type","expense").put("cents",2550).put("note","QA food").put("category","Food")))
      .put("goals",new JSONObject().put(day.substring(0,7),new JSONObject().put("budget",50000).put("savings",120000)));
  }
  void launch(JSONObject data) throws Exception {
    assertTrue(preferences.edit().putString(KEY,data.toString()).commit());
    scenario=ActivityScenario.launch(new android.content.Intent(context, MainActivity.class).putExtra("offline", true));
    waitText("1 open reminder",20000);
    js("localStorage.removeItem('milo-voice-draft-v1')");
    context.getSharedPreferences("MiloVoice",0).edit().clear().commit();
  }
  String js(String code) throws Exception {
    CountDownLatch latch=new CountDownLatch(1);AtomicReference<String> result=new AtomicReference<>();
    scenario.onActivity(activity->{WebView view=activity.getBridge().getWebView();view.evaluateJavascript(code,r->{result.set(r);latch.countDown();});});
    assertTrue("WebView callback timed out",latch.await(8,TimeUnit.SECONDS));
    Object value=new JSONTokener(result.get()).nextValue();return String.valueOf(value);
  }
  String body() throws Exception {return js("document.body.innerText");}
  void waitText(String text,long timeout) throws Exception {
    long until=SystemClock.elapsedRealtime()+timeout;String last="";
    do {last=body();if(last.contains(text))return;SystemClock.sleep(250);}while(SystemClock.elapsedRealtime()<until);
    fail("Missing text: "+text+"\n"+last);
  }
  void click(String label) throws Exception {
    String result=js("(()=>{const label="+JSONObject.quote(label)+";const find=t=>[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===t&&e.checkVisibility());const e=find(label)||find(({Activity:'Daily activity',Incoming:'Future earnings',Goals:'Edit goal',Overview:'My money'})[label]);if(!e)return 'missing';if(e.disabled)return 'disabled';e.click();return 'clicked'})()");
    assertEquals("Button "+label,"clicked",result);
  }
  void tab(String label) throws Exception {
    if(label.equals("Lists")||label.equals("Places")||label.equals("Settings")){click("More");waitText("More from Milo",10000);if(!label.equals("Settings"))click(label);return;}
    assertEquals("clicked",js("(()=>{const e=[...document.querySelectorAll('nav[aria-label=\"Main navigation\"] button')].find(e=>e.textContent.trim()==="+JSONObject.quote(label)+"&&e.checkVisibility());if(!e)return 'missing';e.click();return 'clicked'})()"));
  }
  JSONObject stored() throws Exception { return new JSONObject(preferences.getString(KEY,"{}")); }
  void waitStoredCount(String key,int count) throws Exception {
    long end=SystemClock.elapsedRealtime()+10000;
    do{if(stored().getJSONArray(key).length()==count)return;SystemClock.sleep(200);}while(SystemClock.elapsedRealtime()<end);
    assertEquals(count,stored().getJSONArray(key).length());
  }
  void input(String selector,String value) throws Exception {
    assertEquals("entered",js("(()=>{const e=document.querySelector("+JSONObject.quote(selector)+");if(!e)return 'missing';Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(e,"+JSONObject.quote(value)+");e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 'entered'})()"));
  }
  @Test public void savesCurrentLocationAlongsideExistingPlaces() throws Exception {
    String expected = InstrumentationRegistry.getArguments().getString("expectedCoordinates");
    Assume.assumeNotNull(expected);
    launch(fixture(3600));
    tab("Places");
    waitText("Use my current location", 15000);
    input("input[placeholder='My favorite café']", "Test location");
    click("Use my current location");
    String selector = "input[placeholder='Street, city, or latitude, longitude']";
    long deadline = SystemClock.elapsedRealtime() + 35000;
    while (!expected.equals(js("document.querySelector(\"" + selector + "\").value")) &&
        SystemClock.elapsedRealtime() < deadline) SystemClock.sleep(250);
    assertEquals(expected, js("document.querySelector(\"" + selector + "\").value"));
    click("Save place and directions");
    waitStoredCount("places", 2);
    String places = stored().getJSONArray("places").toString();
    assertTrue(places.contains(expected));
    assertTrue(places.contains("Emulator cafe"));
  }

  @Test public void recordsMoneyAndPersistence() throws Exception {
    launch(fixture(3600));
    tab("Lists");waitText("Emulator task",10000);
    js("document.querySelector('[aria-label=\"Complete Emulator task\"]').click()");
    long end=SystemClock.elapsedRealtime()+8000;
    while(!stored().getJSONArray("tasks").getJSONObject(0).getBoolean("done")&&SystemClock.elapsedRealtime()<end)SystemClock.sleep(200);
    assertTrue(stored().getJSONArray("tasks").getJSONObject(0).getBoolean("done"));
    tab("Places");waitText("Saved route note",10000);
    assertEquals("https://www.google.com/maps/dir/?api=1&destination=Test%20Street%2C%20Riyadh",js("[...document.querySelectorAll('a')].find(e=>e.textContent.includes('Directions')).href"));
    tab("Money");waitText("974.50",10000);click("Goals");waitText("81%",10000);waitText("474.50",10000);click("Activity");
    click("Money in");input("#entryForm input[type=number]","100");click("Save money entry");waitStoredCount("entries",3);waitText("1,074.50",10000);
    scenario.recreate();waitText("1 open reminder",15000);tab("Money");waitText("1,074.50",10000);
    assertTrue(stored().getJSONArray("tasks").getJSONObject(0).getBoolean("done"));
  }
  @Test public void backupValidationRestoreAndNativeExport() throws Exception {
    launch(fixture(3600));tab("Settings");waitText("Import backup",10000);
    // Drive the file-input change handler with a real FileList, without relying on a specific OEM file picker.
    js("(()=>{const dt=new DataTransfer();dt.items.add(new File(['{}'],'invalid.json',{type:'application/json'}));const e=document.querySelector('input[type=file]');e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));})()");
    waitText("not a valid Milo backup",10000);assertEquals(2,stored().getJSONArray("entries").length());
    JSONObject backup=fixture(3600);backup.getJSONArray("tasks").getJSONObject(0).put("title","Restored task");
    js("(()=>{const dt=new DataTransfer();dt.items.add(new File(["+JSONObject.quote(backup.toString())+"],'backup.json',{type:'application/json'}));const e=document.querySelector('input[type=file]');e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));})()");
    waitText("Replace data with this backup?",10000);click("Replace and restore");waitText("Backup restored",10000);
    assertEquals("Restored task",stored().getJSONArray("tasks").getJSONObject(0).getString("title"));
    File exported=new File(context.getCacheDir(),"milo-backup-"+Instant.now().toString().substring(0,10)+".json");
    if(exported.exists())assertTrue(exported.delete());click("Export backup");
    long until=SystemClock.elapsedRealtime()+10000;while(!exported.exists()&&SystemClock.elapsedRealtime()<until)SystemClock.sleep(200);
    assertTrue("Native backup file was not created",exported.isFile());
    JSONObject saved=new JSONObject(new String(Files.readAllBytes(exported.toPath()),StandardCharsets.UTF_8));assertEquals("Restored task",saved.getJSONArray("tasks").getJSONObject(0).getString("title"));
    shell("input keyevent 4");
  }
  @Test public void reminderArrivesWhileAppIsInBackground() throws Exception {
    launch(fixture(25));
    waitText("Phone notifications are enabled",10000);
    scenario.onActivity(activity->activity.moveTaskToBack(true));
    NotificationManager manager=(NotificationManager)context.getSystemService(Context.NOTIFICATION_SERVICE);
    long until=SystemClock.elapsedRealtime()+55000;boolean found=false;
    do {for(StatusBarNotification n:manager.getActiveNotifications())if("Milo background reminder QA".contentEquals(n.getNotification().extras.getCharSequence("android.title","")))found=true;if(found)break;SystemClock.sleep(500);}while(SystemClock.elapsedRealtime()<until);
    assertTrue("Scheduled reminder did not arrive while the activity was in the background",found);
  }
  // Runs only on a connected test emulator; the production APK keeps offline records.
  @Test public void internetAccessAndMapLaunch() throws Exception {
    assertEquals(android.content.pm.PackageManager.PERMISSION_GRANTED,
      context.checkSelfPermission("android.permission.INTERNET"));
    String address = "Kingdom Centre, Riyadh";
    String encoded = "Kingdom%20Centre%2C%20Riyadh";
    java.net.HttpURLConnection connection = (java.net.HttpURLConnection)
      new java.net.URL("https://www.google.com/maps/search/?api=1&query=" + encoded).openConnection();
    connection.setConnectTimeout(20000);
    connection.setReadTimeout(20000);
    try {
      int status = connection.getResponseCode();
      assertTrue("Google Maps HTTPS request failed: " + status, status >= 200 && status < 400);
      android.util.Log.i("MiloOnlineQA", "Google Maps HTTPS response: " + status);
    } finally { connection.disconnect(); }
    launchMapActions(address);
  }
  void launchMapActions(String address) throws Exception {
    JSONObject data = fixture(3600);
    data.getJSONArray("places").getJSONObject(0).put("address", address);
    launch(data);
    tab("Places"); waitText("Saved route note", 10000);
    for (String label : new String[] {"View map", "Directions"}) {
      assertEquals("clicked", js("(()=>{const a=[...document.querySelectorAll('a')].find(e=>e.textContent.includes(" + JSONObject.quote(label) + "));if(!a)return 'missing';setTimeout(()=>a.click(),100);return 'clicked'})()"));
      assertExternalMapOpened(label);
      scenario.close(); scenario = null;
      launch(data); tab("Places"); waitText("Saved route note", 10000);
    }
    input(".searchForm input", address);
    // Return the WebView callback before navigation backgrounds and freezes it.
    assertEquals("scheduled",js("(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Search maps ↗'&&e.checkVisibility());if(!b||b.disabled)return 'missing';setTimeout(()=>b.click(),100);return 'scheduled'})()"));
    assertExternalMapOpened("Search maps");
  }
  void assertExternalMapOpened(String action) throws Exception {
    long until = SystemClock.elapsedRealtime() + 15000;
    String openedPackage = "";
    do {
      android.view.accessibility.AccessibilityNodeInfo node =
        InstrumentationRegistry.getInstrumentation().getUiAutomation().getRootInActiveWindow();
      if (node != null && node.getPackageName() != null) openedPackage = node.getPackageName().toString();
      if (openedPackage.equals("com.google.android.apps.maps") || openedPackage.equals("com.android.chrome")) {
        android.util.Log.i("MiloOnlineQA", action + " opened " + openedPackage);
        return;
      }
      SystemClock.sleep(300);
    } while (SystemClock.elapsedRealtime() < until);
    fail(action + " did not open a maps app/browser; active package: " + openedPackage);
  }

}
