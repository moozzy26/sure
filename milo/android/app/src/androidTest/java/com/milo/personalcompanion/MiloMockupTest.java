package com.milo.personalcompanion;
import static org.junit.Assert.*;
import org.junit.Test;
import org.json.JSONObject;
import org.json.JSONArray;
import java.time.LocalDate;
import java.io.File;
import java.io.FileOutputStream;
import android.graphics.Bitmap;
import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.ArrayList;
import java.util.Arrays;

public class MiloMockupTest extends MiloIncomeVoiceTest {
  void select(String selector,String value)throws Exception {
    assertEquals("selected",js("(()=>{const e=document.querySelector("+JSONObject.quote(selector)+");if(!e)return 'missing';Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,"+JSONObject.quote(value)+");e.dispatchEvent(new Event('change',{bubbles:true}));return 'selected'})()"));
  }
  void shot(String name)throws Exception {
    js("window.scrollTo(0,0)");
    java.util.concurrent.CountDownLatch painted=new java.util.concurrent.CountDownLatch(1);
    scenario.onActivity(a->a.getBridge().getWebView().postVisualStateCallback(1,new android.webkit.WebView.VisualStateCallback(){@Override public void onComplete(long id){painted.countDown();}}));
    assertTrue("WebView did not paint the screenshot state",painted.await(10,java.util.concurrent.TimeUnit.SECONDS));
    InstrumentationRegistry.getInstrumentation().waitForIdleSync();android.os.SystemClock.sleep(500);
    Bitmap image=InstrumentationRegistry.getInstrumentation().getUiAutomation().takeScreenshot();assertNotNull(image);
    try(FileOutputStream f=new FileOutputStream(new File(context.getExternalFilesDir(null),name))){image.compress(Bitmap.CompressFormat.PNG,100,f);}image.recycle();
  }
  @Test public void approvedMockupButtonsAndCashFlow()throws Exception {
    JSONObject d=fixture(3600).put("currency","USD").put("entries",new JSONArray()).put("goals",new JSONObject());
    launch(d);tab("Money");waitText("My money",10000);
    click("Add income");assertEquals("Salary",js("document.querySelector('#entryForm input[placeholder=\"What was it for?\"]').value"));
    input("#entryForm input[type=number]","5000");click("Save money entry");waitStoredCount("entries",1);
    tab("Money");waitText("$5,000",10000);click("Add expense");
    input("#entryForm input[type=date]",LocalDate.now().minusDays(1).toString());addMoney("Money out","1165","Earlier spending",2);
    input("#entryForm input[type=date]",LocalDate.now().toString());select("#entryForm select","Food");addMoney("Money out","20","Food",3);
    select("#entryForm select","Transport");addMoney("Money out","15","Transport",4);
    tab("Money");click("Edit goal");input(".goalSummary + form label:nth-of-type(2) input","1000");click("Save monthly objective");waitText("Monthly objective saved",10000);
    tab("Money");waitText("$3,800",10000);waitText("$2,800 left after keeping your goal aside",10000);
    waitText("Money flow",10000);assertEquals("24%",js("document.querySelector('.flowRow.spent small').textContent"));
    assertEquals("76%",js("document.querySelector('.flowRow.remaining small').textContent"));assertTotals(500000,120000);
    assertEquals("3",js("document.querySelectorAll('.recentEntry').length"));
    assertEquals("false",js("document.documentElement.scrollWidth>window.innerWidth"));shot("milo140-money.png");click("View all");waitText("Daily activity",10000);click("My money");
    // Month filtering changes totals without losing records.
    input("input[aria-label='Viewing month']",LocalDate.now().plusMonths(1).toString().substring(0,7));waitText("Start with your salary",10000);assertEquals(4,stored().getJSONArray("entries").length());
    input("input[aria-label='Viewing month']",LocalDate.now().toString().substring(0,7));waitText("$3,800",10000);
    js("document.querySelector('[aria-label=\"Edit Food\"]').click()");waitText("Edit money entry",10000);input("#entryForm input[type=number]","21");click("Save changes");waitText("Money entry saved",10000);waitStoredCount("entries",4);tab("Money");waitText("$3,799",10000);
    click("Daily activity");waitText("Daily activity",10000);click("My money");waitText("Money flow",10000);click("Future earnings");waitText("Incoming money",10000);click("My money");
    tab("Home");waitText("Your day, in one place",10000);tab("Reminders");waitText("Your reminders",10000);tab("More");waitText("More from Milo",10000);click("Lists");waitText("Your lists",10000);
    tab("More");click("Places");waitText("Your saved places",10000);tab("Money");
    js("document.querySelector('[aria-label=\"Open settings\"]').click()");waitText("More from Milo",10000);tab("Money");click("Speak to add money");waitText("Add by voice",10000);
    typeCommand("I spent 20 dollars on food today");waitText("Expense ready to save",15000);assertEquals(4,stored().getJSONArray("entries").length());assertEquals("false",js("document.documentElement.scrollWidth>window.innerWidth"));shot("milo140-voice.png");closeVoice();assertEquals(4,stored().getJSONArray("entries").length());
    scenario.recreate();waitText("1 open reminder",20000);tab("Money");waitText("$3,799",10000);assertTotals(500000,120100);
  }
}
