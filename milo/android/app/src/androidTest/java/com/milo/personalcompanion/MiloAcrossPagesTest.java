package com.milo.personalcompanion;
import static org.junit.Assert.*;
import org.junit.Test;
import org.json.JSONObject;

public class MiloAcrossPagesTest extends MiloMockupTest {
  void assertReturned(String heading) throws Exception {
    waitText(heading,15000);
    assertEquals("Voice confirmation must reveal the updated page", "false",js("!!document.querySelector('#voiceReview')"));
  }
  @Test public void confirmUpdatesEveryDestination() throws Exception {
    launch(fixture(3600));
    tab("Reminders");click("Completed");
    typeCommand("remind me tomorrow at 9 am to call Ada");click("Save reminder");waitStoredCount("reminders",2);
    assertReturned("Your reminders");waitText("call Ada",10000);assertEquals("true",js("[...document.querySelectorAll('.filters button')].find(e=>e.textContent==='Upcoming').getAttribute('aria-pressed')"));
    tab("Lists");click("QA list");typeCommand("add a task buy oranges");click("Save task");waitStoredCount("tasks",2);
    assertReturned("Your lists");waitText("buy oranges",10000);assertEquals("true",js("[...document.querySelectorAll('.filters button')].find(e=>e.textContent==='All').getAttribute('aria-pressed')"));
    tab("Places");typeCommand("save place Work at Kingdom Centre Riyadh");click("Save place");waitStoredCount("places",2);
    assertReturned("Your saved places");waitText("Kingdom Centre Riyadh",10000);assertEquals("Work",stored().getJSONArray("places").getJSONObject(1).getString("title"));
    tab("Home");typeCommand("My salary is 5000 today");click("Save income");waitStoredCount("entries",3);assertReturned("My money");waitText("5,974.50",10000);
    click("Daily activity");typeCommand("I spent 20 riyals on food today");
    js("(()=>{const b=document.querySelector('.voiceSave');b.click();b.click()})()");waitStoredCount("entries",4);assertReturned("My money");waitText("5,954.50",10000);
    click("Edit goal");typeCommand("I spent 20 dollars on transport today");click("Save expense");waitText("USD",10000);assertEquals(4,stored().getJSONArray("entries").length());
    click("Use this amount in SAR (no conversion)");click("Save expense");waitStoredCount("entries",5);assertReturned("My money");waitText("5,934.50",10000);
    click("Future earnings");typeCommand("expected income 200 for design gig at the end of the month");click("Save future earning");waitStoredCount("earnings",1);assertReturned("Incoming money");waitText("200.00 still owed",10000);
    tab("Settings");typeCommand("add a task check the budget");click("Save task");waitStoredCount("tasks",3);assertReturned("Your lists");waitText("check the budget",10000);
    click("Undo");waitStoredCount("tasks",2);assertFalse(body().contains("check the budget"));
    scenario.recreate();waitText("2 open reminders",20000);assertEquals(5,stored().getJSONArray("entries").length());assertEquals(2,stored().getJSONArray("places").length());
    tab("Lists");waitText("buy oranges",10000);
  }
}
