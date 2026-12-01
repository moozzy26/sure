package com.milo.personalcompanion;
import static org.junit.Assert.*;
import org.junit.Test;
import android.os.SystemClock;
import androidx.test.platform.app.InstrumentationRegistry;

public class MiloMapsFallbackTest extends MiloFlowsTest {
  @Override void assertExternalMapOpened(String action) throws Exception {
    long deadline=SystemClock.elapsedRealtime()+15000;String opened="";
    do{
      android.view.accessibility.AccessibilityNodeInfo node=InstrumentationRegistry.getInstrumentation().getUiAutomation().getRootInActiveWindow();
      if(node!=null&&node.getPackageName()!=null)opened=node.getPackageName().toString();
      if(opened.equals("com.android.chrome"))return;
      SystemClock.sleep(200);
    }while(SystemClock.elapsedRealtime()<deadline);
    fail(action+" did not open a browser: "+opened);
  }
  @Test public void browserChoiceBypassesInstalledMaps() throws Exception {
    String previous=preferences.getString("milo-browser-maps",null);
    try{preferences.edit().putString("milo-browser-maps","true").commit();launchMapActions("Kingdom Centre, Riyadh");}
    finally{if(previous==null)preferences.edit().remove("milo-browser-maps").commit();else preferences.edit().putString("milo-browser-maps",previous).commit();}
  }
  @Test public void missingPlayServicesUsesBrowser() throws Exception {
    String previous=preferences.getString("milo-browser-maps",null);
    boolean enabled=context.getPackageManager().getApplicationInfo("com.google.android.gms",0).enabled;
    try{preferences.edit().putString("milo-browser-maps","false").commit();shell("pm disable-user --user 0 com.google.android.gms");launchMapActions("Kingdom Centre, Riyadh");}
    finally{shell("pm "+(enabled?"enable":"disable-user --user 0")+" com.google.android.gms");if(previous==null)preferences.edit().remove("milo-browser-maps").commit();else preferences.edit().putString("milo-browser-maps",previous).commit();}
  }
}
