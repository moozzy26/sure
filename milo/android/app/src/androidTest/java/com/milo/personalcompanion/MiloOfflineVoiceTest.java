package com.milo.personalcompanion;
import static org.junit.Assert.*;
import org.junit.Test;
import org.json.JSONObject;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.time.LocalDate;
import android.os.SystemClock;

public class MiloOfflineVoiceTest extends MiloIncomeVoiceTest {
  private String decode(String name) throws Exception {
    byte[] bytes;
    try(InputStream in=InstrumentationRegistry.getInstrumentation().getContext().getAssets().open("audio/"+name+".pcm");ByteArrayOutputStream out=new ByteArrayOutputStream()){
      byte[] buffer=new byte[8192];int n;while((n=in.read(buffer))!=-1)out.write(buffer,0,n);bytes=out.toByteArray();
    }
    short[] pcm=new short[bytes.length/2];ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(pcm);
    WhisperEngine.resetCancellation();long begin=SystemClock.elapsedRealtime();String text=WhisperEngine.transcribe(context,pcm);
    android.util.Log.i("MiloWhisperQA",name+" actual offline transcription in "+(SystemClock.elapsedRealtime()-begin)+"ms: "+text);
    return text;
  }
  private void deliver(String text,String id) throws Exception {
    // Persist actual engine output exactly as the microphone worker does, then
    // exercise the real Capacitor getPending -> draft -> Save path after restart.
    assertTrue(context.getSharedPreferences("MiloVoice",0).edit().putString("text",text).putString("id",id).commit());
    tab("Money");click("Speak to add money");
  }
  @Test public void offlineAudioToSavedRecordsAndRecoveredDraft() throws Exception {
    launch(fixture(3600));js("localStorage.removeItem('milo-voice-draft-v1')");
    shell("svc wifi disable");shell("svc data disable");
    try {
      String expense=decode("expense");assertTrue(expense,expense.toLowerCase().contains("food"));
      deliver(expense,"offline-expense");waitText("Expense ready to save",20000);
      assertEquals("20",js("document.querySelector('#voiceReview input[type=number]').value"));assertEquals("Food",js("document.querySelector('#voiceReview select').value"));
      assertEquals(2,stored().getJSONArray("entries").length());
      // Force activity recreation before saving: recovered draft must retain edits.
      input("#voiceReview input[type=number]","25");closeVoice();scenario.recreate();waitText("1 open reminder",20000);tab("Money");click("Speak to add money");
      waitText("Your unsaved voice draft has been restored",10000);assertEquals("25",js("document.querySelector('#voiceReview input[type=number]').value"));
      js("(()=>{const b=document.querySelector('.voiceSave');b.click();b.click()})()");waitStoredCount("entries",3);
      assertEquals(2500,stored().getJSONArray("entries").getJSONObject(2).getInt("cents"));
      closeVoice();scenario.recreate();waitText("1 open reminder",20000);assertEquals(3,stored().getJSONArray("entries").length());
      String salary=decode("salary");deliver(salary,"offline-salary");waitText("Income ready to save",15000);
      assertEquals("5000",js("document.querySelector('#voiceReview input[type=number]').value"));click("Save income");waitStoredCount("entries",4);closeVoice();
      // Simulate an already-committed draft left behind during an interrupted save.
      // It must be cleaned up without blocking the next native transcript.
      String savedSalaryId=stored().getJSONArray("entries").getJSONObject(3).getString("id");
      js("localStorage.setItem('milo-voice-draft-v1',JSON.stringify({id:"+JSONObject.quote(savedSalaryId)+",text:'My salary is 5000 today'}))");
      String reminder=decode("reminder");deliver(reminder,"offline-reminder");waitText("Reminder ready to save",15000);
      assertTrue("Reminder time missing from "+reminder,js("document.querySelector('#voiceReview input[type=\"datetime-local\"]').value").endsWith("T09:00"));
      click("Save reminder");waitStoredCount("reminders",2);closeVoice();scenario.recreate();waitText("2 open reminders",20000);
      assertEquals(4,stored().getJSONArray("entries").length());
      deliver(decode("task"),"offline-task");waitText("Task ready to save",15000);
      // Real speech can contain homophones (the fixture is heard as "by milk").
      // Exercise the required review/correction step, then verify the saved title.
      input("#voiceReview input[maxlength=\"150\"]","buy milk");click("Save task");waitStoredCount("tasks",2);waitText("buy milk",10000);
      deliver(decode("place"),"offline-place");waitText("Place ready to save",15000);click("Save place");waitStoredCount("places",2);waitText("Your saved places",10000);
      deliver(decode("gig"),"offline-gig");waitText("Future earning ready to save",15000);
      // This fixture is heard as "to hundred": ambiguity must stay blank, not become 100.
      waitText("The amount is unclear",10000);assertEquals("",js("document.querySelector('#voiceReview input[type=number]').value"));
      input("#voiceReview input[type=number]","200");click("Save future earning");waitStoredCount("earnings",1);waitText("200.00 still owed",10000);
      WhisperEngine.resetCancellation();assertEquals("",WhisperEngine.transcribe(context,new short[16000]));
    }finally{shell("svc wifi enable");shell("svc data enable");context.getSharedPreferences("MiloVoice",0).edit().clear().commit();}
  }
  private void startMicrophone() throws Exception {
    // Voice draft recovery is asynchronous; a disabled button intentionally ignores clicks.
    long end=SystemClock.elapsedRealtime()+15000;
    while(!js("!!document.querySelector('[aria-label=\"Start microphone\"]:enabled')").equals("true")&&SystemClock.elapsedRealtime()<end)SystemClock.sleep(100);
    assertEquals("true",js("!!document.querySelector('[aria-label=\"Start microphone\"]:enabled')"));
    js("document.querySelector('[aria-label=\"Start microphone\"]').click()");
  }
  @Test public void microphonePermissionCancelAndSilence() throws Exception {
    launch(fixture(3600));js("localStorage.removeItem('milo-voice-draft-v1')");context.getSharedPreferences("MiloVoice",0).edit().clear().commit();
    shell("pm grant com.milo.personalcompanion android.permission.RECORD_AUDIO");tab("Money");click("Speak to add money");
    startMicrophone();waitText("Finish speaking",20000);click("Cancel recording");waitText("Listening cancelled",20000);
    assertEquals(2,stored().getJSONArray("entries").length());
    startMicrophone();waitText("Finish speaking",20000);SystemClock.sleep(1500);click("Finish speaking");
    // A headless emulator with -no-audio can provide zero PCM frames rather than silent frames.
    // Both must stop recording, explain the problem and leave the ledger unchanged.
    long end=SystemClock.elapsedRealtime()+40000;String state="";
    do {state=body();if(state.contains("No clear speech was heard")||state.contains("That was too short")||state.contains("microphone supplied no audio"))break;SystemClock.sleep(250);}while(SystemClock.elapsedRealtime()<end);
    assertTrue(state,state.contains("No clear speech was heard")||state.contains("That was too short")||state.contains("microphone supplied no audio"));
    assertEquals("false",js("!!document.querySelector('#voiceReview')"));
    assertEquals(2,stored().getJSONArray("entries").length());
    // No external recognizer activity is used; Milo keeps its own screen.
    assertTrue(body().contains("Offline English voice powered by Whisper.cpp"));
  }
}
