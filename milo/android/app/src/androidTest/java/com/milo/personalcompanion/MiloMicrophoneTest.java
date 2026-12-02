package com.milo.personalcompanion;
import static org.junit.Assert.*;
import org.junit.Test;
import android.os.SystemClock;

public class MiloMicrophoneTest extends MiloIncomeVoiceTest {
  private void microphone() throws Exception {
    long deadline=SystemClock.elapsedRealtime()+10000;
    while(!js("!!document.querySelector('[aria-label=\"Start microphone\"]:enabled')").equals("true")&&SystemClock.elapsedRealtime()<deadline)SystemClock.sleep(100);
    assertEquals("true",js("!!document.querySelector('[aria-label=\"Start microphone\"]:enabled')"));
    js("document.querySelector('[aria-label=\"Start microphone\"]').click()");
  }
  @Test public void blockedMicrophoneExplainsAndCanRetry() throws Exception {
    launch(fixture(3600));shell("pm grant com.milo.personalcompanion android.permission.RECORD_AUDIO");
    tab("Money");click("Speak to add money");
    try{
      shell("cmd sensor_privacy enable 0 microphone");microphone();
      waitText("Microphone access",10000);waitText("Open microphone settings",10000);
      assertEquals("true",js("document.querySelector('.typedCommand').open"));
      assertEquals(2,stored().getJSONArray("entries").length());
    }finally{shell("cmd sensor_privacy disable 0 microphone");}
    // Android can post its sensor-privacy dialog after the blocked attempt has
    // returned. Dismiss that system surface before testing a foreground retry;
    // backgrounding Milo intentionally cancels recording.
    long systemDialogDeadline=SystemClock.elapsedRealtime()+2500;
    do {
      android.view.accessibility.AccessibilityNodeInfo window=androidx.test.platform.app.InstrumentationRegistry.getInstrumentation().getUiAutomation().getRootInActiveWindow();
      if(window!=null&&"com.android.systemui".contentEquals(String.valueOf(window.getPackageName()))){shell("input keyevent 4");break;}
      SystemClock.sleep(100);
    }while(SystemClock.elapsedRealtime()<systemDialogDeadline);
    shell("am start -n com.milo.personalcompanion/.MainActivity");
    long focusDeadline=SystemClock.elapsedRealtime()+10000;
    while(!js("document.hasFocus()").equals("true")&&SystemClock.elapsedRealtime()<focusDeadline)SystemClock.sleep(100);
    assertEquals("true",js("document.hasFocus()"));
    microphone();waitText("Finish speaking",20000);waitText("Microphone sound",10000);
    click("Cancel recording");waitText("Listening cancelled",10000);
    assertEquals(2,stored().getJSONArray("entries").length());
  }
  @Test public void alternativeCaptureRatesPreserveDurationAndSignal(){
    for(int rate:new int[]{16000,44100,48000}){
      short[] input=new short[rate];for(int i=0;i<input.length;i++)input[i]=(short)(10000*Math.sin(2*Math.PI*440*i/rate));
      short[] result=MiloSpeechPlugin.resample(input,input.length,rate);
      assertEquals(16000,result.length);
      double error=0;for(int i=0;i<result.length;i++)error+=Math.abs(result[i]-10000*Math.sin(2*Math.PI*440*i/16000));
      assertTrue("Capture rate "+rate+" distorted the signal",error/result.length<5);
    }
  }
}
