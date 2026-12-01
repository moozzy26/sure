package com.milo.personalcompanion;
import static org.junit.Assert.*;
import org.junit.Test;
import org.json.JSONObject;
import android.os.SystemClock;

public class MiloTransferTest extends MiloFlowsTest {
  void selectBackup(String text) throws Exception {
    js("(()=>{const dt=new DataTransfer();dt.items.add(new File(["+JSONObject.quote(text)+"],'backup.json',{type:'application/json'}));const e=document.querySelector('input[type=file]');e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));})()");
  }
  @Test public void importPreservesRecoveryAndAllRecordsAcrossRestart() throws Exception {
    String previous=preferences.getString("milo-before-import-v1",null);
    try {
      JSONObject originalData=fixture(3600);launch(originalData);tab("Settings");
      JSONObject transfer=fixture(7200).put("version",3).put("earnings",new org.json.JSONArray());
      String month=java.time.LocalDate.now().plusMonths(3).toString().substring(0,7);
      transfer.put("savingsTarget",new JSONObject().put("amount",150000).put("deadline",month).put("startDate",java.time.LocalDate.now().toString()).put("opening",10000).put("currency","SAR"));
      transfer.getJSONArray("tasks").getJSONObject(0).put("title","Old phone transfer task");
      selectBackup(transfer.toString());waitText("1 savings target",10000);
      // Choosing a bad file after a good one must not leave the old restore action available.
      selectBackup("{}");waitText("not a valid Milo backup",10000);
      assertFalse(body().contains("Replace and restore"));
      selectBackup(transfer.toString());waitText("Replace data with this backup?",10000);click("Replace and restore");waitText("Backup restored",10000);
      assertEquals("Old phone transfer task",stored().getJSONArray("tasks").getJSONObject(0).getString("title"));
      assertEquals(150000,stored().getJSONObject("savingsTarget").getInt("amount"));
      JSONObject recovery=new JSONObject(preferences.getString("milo-before-import-v1","{}"));
      assertEquals("Emulator task",recovery.getJSONArray("tasks").getJSONObject(0).getString("title"));
      assertEquals(2,recovery.getJSONArray("entries").length());
      scenario.recreate();waitText("1 open reminder",20000);tab("Lists");waitText("Old phone transfer task",10000);
      assertEquals(1,stored().getJSONArray("places").length());assertEquals(2,stored().getJSONArray("entries").length());
      assertEquals(1,stored().getJSONObject("goals").length());
      assertNotNull(preferences.getString("milo-before-import-v1",null));
    } finally {
      if(previous==null)preferences.edit().remove("milo-before-import-v1").commit();else preferences.edit().putString("milo-before-import-v1",previous).commit();
    }
  }
}
