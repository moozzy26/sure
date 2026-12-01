package com.milo.personalcompanion;
import static org.junit.Assert.*;
import org.junit.Test;
import org.json.JSONArray;
import org.json.JSONObject;
import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import androidx.test.platform.app.InstrumentationRegistry;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;

public class MiloIncomeVoiceTest extends MiloProductionTest {
  @Override void waitStoredCount(String key, int count) throws Exception {
    // An upgrade fixture has no earnings key until its first async save commits.
    long deadline = android.os.SystemClock.elapsedRealtime() + 10000;
    while (!stored().has(key) && android.os.SystemClock.elapsedRealtime() < deadline) android.os.SystemClock.sleep(100);
    assertTrue("Saved data did not acquire " + key, stored().has(key));
    super.waitStoredCount(key, count);
  }
  @Test public void futureIncomePartialPaymentAndUpgrade() throws Exception {
    // Version 2 fixture exercises upgrade of existing records, without reinstall/clear.
    launch(fixture(3600));tab("Money");click("Incoming");waitText("Future earnings",10000);
    input("#earningForm input[maxlength]","Weekend design gig QA");
    input("#earningForm input[type=number]","1200");
    input("#earningForm input[type=date]",LocalDate.now().withDayOfMonth(LocalDate.now().lengthOfMonth()).toString());
    click("Add future earning");waitStoredCount("earnings",1);waitText("1,200.00 still owed",10000);
    assertEquals(3,stored().getInt("version"));assertEquals(2,stored().getJSONArray("entries").length());
    click("Record payment");input(".paymentForm input[type=number]","200");click("Confirm received payment");
    waitStoredCount("entries",3);waitText("1,000.00 still owed",10000);click("Activity");waitText("1,174.50",10000);
    JSONObject payment=stored().getJSONArray("entries").getJSONObject(2);
    assertEquals(20000,payment.getInt("cents"));assertEquals(stored().getJSONArray("earnings").getJSONObject(0).getString("id"),payment.getString("earningId"));
    // Edit the existing ledger payment; outstanding money must recalculate.
    assertEquals("clicked",js("(()=>{const r=[...document.querySelectorAll('.ledger article')].find(e=>e.querySelector('h3')?.textContent==='Weekend design gig QA');[...r.querySelectorAll('button')].find(e=>e.textContent.trim()==='Edit').click();return 'clicked'})()"));
    input("#entryForm input[type=number]","100");click("Save changes");waitText("Money entry saved",10000);waitStoredCount("entries",3);click("Incoming");waitText("1,100.00 still owed",10000);
    scenario.recreate();waitText("1 open reminder",20000);tab("Money");click("Incoming");waitText("1,100.00 still owed",10000);
    assertEquals(3,stored().getJSONArray("entries").length());assertEquals(1,stored().getJSONArray("earnings").length());
    // Removing a plan retains received money; Undo restores links.
    assertEquals("clicked",js("(()=>{const r=document.querySelector('.incomePlan .record');[...r.querySelectorAll('button')].find(e=>e.textContent.trim()==='Remove').click();return 'clicked'})()"));
    waitStoredCount("earnings",0);assertEquals(3,stored().getJSONArray("entries").length());click("Undo");waitStoredCount("earnings",1);waitText("1,100.00 still owed",10000);
    android.util.Log.i("MiloIncomeVoiceQA","Upgrade, 1200 expected / 200 received / 1000 owed, linked edit, persistence, remove/undo passed.");
  }
  void typeCommand(String text) throws Exception {
    if(js("!!document.querySelector('.typedCommand')").equals("false")) {
      if(js("!![...document.querySelectorAll('button')].find(e=>e.checkVisibility()&&e.textContent.trim()==='Speak to add money')").equals("true"))click("Speak to add money");else click("Add by voice");
    }
    js("document.querySelector('.typedCommand').open=true");input(".typedCommand textarea",text);click("Review command");
  }
  void closeVoice() throws Exception {
    assertEquals("clicked",js("(()=>{document.querySelector('[aria-label=\"Back from voice entry\"]')?.click();return 'clicked'})()"));
  }
  @Test public void voiceRecognitionReviewSaveAndUndo() throws Exception {
    launch(fixture(3600).put("currency","USD"));tab("Money");click("Speak to add money");
    typeCommand("I spent 20 dollars on food today");waitText("Expense ready to save",15000);
      assertEquals(2,stored().getJSONArray("entries").length());
      assertEquals("20",js("document.querySelector('#voiceReview input[type=number]').value"));
      assertEquals("Food",js("document.querySelector('#voiceReview .voiceFields select').value"));
      // Two taps in one frame must commit just one record.
      js("(()=>{const b=document.querySelector('.voiceSave');b.click();b.click()})()");waitStoredCount("entries",3);waitText("Saved: $20.00 for food today",10000);
      assertEquals(2000,stored().getJSONArray("entries").getJSONObject(2).getInt("cents"));
      assertEquals("Food",stored().getJSONArray("entries").getJSONObject(2).getString("category"));
      click("Undo");waitStoredCount("entries",2);waitText("Restored",10000);
      typeCommand("My salary is 5000 today");waitText("Income ready to save",15000);assertEquals(2,stored().getJSONArray("entries").length());
      click("Save income");waitStoredCount("entries",3);assertEquals(500000,stored().getJSONArray("entries").getJSONObject(2).getInt("cents"));
      assertEquals("Salary",stored().getJSONArray("entries").getJSONObject(2).getString("category"));
      typeCommand("I spent 20 or 30 on food");waitText("Expense ready to save",15000);assertEquals("",js("document.querySelector('#voiceReview input[type=number]').value"));
      click("Save expense");assertEquals(3,stored().getJSONArray("entries").length());
      input("#voiceReview input[type=number]","25");click("Save expense");waitStoredCount("entries",4);assertEquals(2500,stored().getJSONArray("entries").getJSONObject(3).getInt("cents"));

      typeCommand("remind me tomorrow to call Sam");waitText("What time?",10000);assertEquals(1,stored().getJSONArray("reminders").length());
      typeCommand("at nine a.m.");click("Save reminder");waitStoredCount("reminders",2);
      JSONObject reminder=stored().getJSONArray("reminders").getJSONObject(1);assertEquals("call Sam",reminder.getString("title"));
      assertEquals(LocalDate.now().plusDays(1).toString(),java.time.Instant.parse(reminder.getString("due")).atZone(java.time.ZoneId.systemDefault()).toLocalDate().toString());
      assertEquals(9,java.time.Instant.parse(reminder.getString("due")).atZone(java.time.ZoneId.systemDefault()).getHour());
      closeVoice();waitText("Your reminders",10000);scenario.recreate();waitText("2 open reminders",20000);
      assertEquals(4,stored().getJSONArray("entries").length());assertEquals(2,stored().getJSONArray("reminders").length());
      android.util.Log.i("Milo130QA","Speech result -> review -> Save expense/income; duplicate taps, Undo, invalid amount, cancellation, reminder follow-up and reopen persistence passed. Typed review/save regression; real offline PCM is tested separately.");

  }
}
