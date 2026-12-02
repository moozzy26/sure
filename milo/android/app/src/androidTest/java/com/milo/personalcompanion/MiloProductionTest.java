package com.milo.personalcompanion;

import static org.junit.Assert.*;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import android.os.SystemClock;

/** Runs the inherited native regressions plus a real form-based production walkthrough. */
public class MiloProductionTest extends MiloFlowsTest {
  @Override void waitStoredCount(String key, int count) throws Exception {
    super.waitStoredCount(key, count);
    // Preferences commits before the JS promise resolves. Wait for the form to
    // re-enable before simulating the next user action; keep all assertions.
    long deadline = SystemClock.elapsedRealtime() + 10000;
    boolean disabled = Boolean.parseBoolean(js("document.querySelector('fieldset.workspace').disabled"));
    if (disabled) android.util.Log.i("MiloProductionQA", "Waiting for save completion after " + key + "=" + count);
    while (disabled && SystemClock.elapsedRealtime() < deadline) {
      SystemClock.sleep(100);
      disabled = Boolean.parseBoolean(js("document.querySelector('fieldset.workspace').disabled"));
    }
    assertFalse("Save did not finish and re-enable the form", disabled);
  }
  void recordAction(String title, String action) throws Exception {
    assertEquals("clicked", js("(()=>{const r=[...document.querySelectorAll('article')].find(e=>e.querySelector('h3')?.textContent==="+JSONObject.quote(title)+");const b=r&&[...r.querySelectorAll('button')].find(e=>e.textContent.trim()==="+JSONObject.quote(action)+");if(!b)return 'missing';b.click();return 'clicked'})()"));
  }
  void addMoney(String kind, String amount, String note, int expected) throws Exception {
    click(kind); input("#entryForm input[type=number]", amount);
    input("#entryForm input[placeholder='What was it for?']", note);
    click("Save money entry"); waitStoredCount("entries", expected); waitText(note, 10000);
  }
  void assertTotals(long income, long expense) throws Exception {
    JSONArray entries=stored().getJSONArray("entries"); long in=0, out=0;
    for(int i=0;i<entries.length();i++) {
      JSONObject e=entries.getJSONObject(i);
      if(e.getString("type").equals("income"))in+=e.getLong("cents"); else out+=e.getLong("cents");
    }
    assertEquals(income,in); assertEquals(expense,out);
  }
  @Test public void productionFormsAndNumericBudget() throws Exception {
    JSONObject d=fixture(3600).put("entries",new JSONArray()).put("tasks",new JSONArray()).put("places",new JSONArray()).put("goals",new JSONObject());
    launch(d); tab("Reminders");
    input("#reminderForm input:not([type])", "Pay rent QA");
    input("#reminderForm input[type=datetime-local]", java.time.LocalDateTime.now().plusHours(2).format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm")));
    click("Add reminder"); waitStoredCount("reminders",2); waitText("Pay rent QA",10000);
    recordAction("Pay rent QA","Edit"); input("#reminderForm input:not([type])","Pay rent updated QA"); click("Save changes"); waitText("Pay rent updated QA",10000);
    recordAction("Pay rent updated QA","Remove"); waitStoredCount("reminders",1); click("Undo"); waitStoredCount("reminders",2);
    js("document.querySelector('[aria-label=\"Complete Pay rent updated QA\"]').click()"); waitText("Reminder completed",10000);

    tab("Lists"); waitText("Add task",10000);
    input("#taskForm input[placeholder]","Buy groceries QA"); input("#taskForm input[list]","Weekend QA"); click("Add task"); waitStoredCount("tasks",1);
    recordAction("Buy groceries QA","Edit"); input("#taskForm input[placeholder]","Buy fruit QA"); click("Save changes"); waitText("Buy fruit QA",10000);
    js("document.querySelector('[aria-label=\"Complete Buy fruit QA\"]').click()"); waitText("Task completed",10000);
    recordAction("Buy fruit QA","Remove"); waitStoredCount("tasks",0); click("Undo"); waitStoredCount("tasks",1); assertTrue(stored().getJSONArray("tasks").getJSONObject(0).getBoolean("done"));

    tab("Places"); waitText("Save a place",10000);
    input("#placeForm input[maxlength='150']","Library QA"); input("#placeForm input[maxlength='500']","King Fahad National Library, Riyadh");
    click("Save place and directions"); waitStoredCount("places",1);
    recordAction("Library QA","Edit"); input("#placeForm input[maxlength='150']","Central library QA"); click("Save changes"); waitText("Central library QA",10000);
    recordAction("Central library QA","Remove"); waitStoredCount("places",0); click("Undo"); waitStoredCount("places",1);

    tab("Money"); click("Activity"); waitText("Log your day",10000);
    input("#entryForm input[type=number]","0"); assertEquals("false",js("document.querySelector('#entryForm form').checkValidity()")); click("Save money entry"); SystemClock.sleep(300); assertEquals(0,stored().getJSONArray("entries").length());
    addMoney("Money in","3000","Salary QA",1); addMoney("Money in","250","Freelance QA",2);
    addMoney("Money out","120.50","Groceries QA",3); addMoney("Money out","79.50","Transport QA",4);
    click("Goals");input(".goalSummary + form label:nth-of-type(1) input","1000");
    input(".goalSummary + form label:nth-of-type(2) input","3500"); click("Save monthly objective"); waitText("Monthly objective saved",10000);
    assertTotals(325000,20000); click("Activity");waitText("3,050.00",10000);click("Goals"); waitText("800.00",10000); waitText("87%",10000);
    click("Activity");recordAction("Groceries QA","Edit"); input("#entryForm input[type=number]","130.50"); click("Save changes"); waitText("3,040.00",10000); click("Goals");waitText("790.00",10000); click("Activity");assertTotals(325000,21000);
    recordAction("Transport QA","Remove"); waitStoredCount("entries",3); waitText("3,119.50",10000); click("Undo"); waitStoredCount("entries",4); waitText("3,040.00",10000);
    scenario.recreate(); waitText("1 open reminder",20000); tab("Money");click("Activity"); waitText("3,040.00",10000);click("Goals"); waitText("790.00",10000);
    assertTotals(325000,21000);
    assertEquals(100000,stored().getJSONObject("goals").getJSONObject(java.time.LocalDate.now().toString().substring(0,7)).getInt("budget"));
    tab("Lists"); waitText("Buy fruit QA",10000); assertTrue(stored().getJSONArray("tasks").getJSONObject(0).getBoolean("done"));
    tab("Places"); waitText("Central library QA",10000);
    android.util.Log.i("MiloProductionQA","Initial: income=3250.00 expenses=200.00 net=3050.00 budgetRemaining=800.00 savingsProgress=87%. After edit+undo+reopen: expenses=210.00 net=3040.00 budgetRemaining=790.00. All form persistence checks passed.");
  }
}
