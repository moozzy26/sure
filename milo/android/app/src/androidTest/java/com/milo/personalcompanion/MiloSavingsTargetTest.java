package com.milo.personalcompanion;
import static org.junit.Assert.*;
import org.junit.Test;
import java.time.LocalDate;
import org.json.JSONObject;

public class MiloSavingsTargetTest extends MiloMockupTest {
  @Test public void savingsTargetIncomeSpendingEditUndoAndRestart() throws Exception {
    JSONObject fixture=fixture(3600);launch(fixture);tab("Money");click("Set target");
    input("#savingsTargetForm input[type=number]","40000");input("#savingsTargetForm input[type=month]",LocalDate.now().plusMonths(5).toString().substring(0,7));
    input("#savingsTargetForm input[type=date]",LocalDate.now().withDayOfMonth(1).toString());input("#savingsTargetForm label:last-of-type input","10000");click("Save target");waitText("Savings target saved",10000);
    assertEquals(4000000,stored().getJSONObject("savingsTarget").getInt("amount"));waitText("10,974.50 saved",10000);waitText("29,025.50 to go",10000);
    android.os.SystemClock.sleep(4600);shot("milo140-target.png");
    click("Add expense");input("#entryForm input[type=number]","20");click("Save money entry");waitStoredCount("entries",3);click("My money");waitText("10,954.50 saved",10000);waitText("29,045.50 to go",10000);
    click("Add income");input("#entryForm input[type=number]","5000");click("Save money entry");waitStoredCount("entries",4);click("My money");waitText("15,954.50 saved",10000);
    scenario.recreate();waitText("1 open reminder",20000);tab("Money");waitText("15,954.50 saved",10000);click("Edit target");input("#savingsTargetForm input[type=number]","45000");click("Save target");waitText("45,000.00",10000);
    click("Edit target");click("Remove target");waitText("Savings target removed",10000);assertFalse(stored().has("savingsTarget"));click("Undo");waitText("45,000.00",10000);assertEquals(4500000,stored().getJSONObject("savingsTarget").getInt("amount"));
  }
}
