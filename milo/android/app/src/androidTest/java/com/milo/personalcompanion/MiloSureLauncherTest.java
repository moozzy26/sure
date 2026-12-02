package com.milo.personalcompanion;

import static org.junit.Assert.*;
import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.SystemClock;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;

public class MiloSureLauncherTest extends MiloMockupTest {
  @Test public void remembersServerAndKeepsOfflineRecordsSeparate() throws Exception {
    String key = "milo-sure-server-v1";
    String previous = preferences.getString(key, null);
    AtomicReference<String> opened = new AtomicReference<>();
    Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
    Instrumentation.ActivityMonitor monitor = new Instrumentation.ActivityMonitor() {
      @Override public Instrumentation.ActivityResult onStartActivity(Intent intent) {
        if (Intent.ACTION_VIEW.equals(intent.getAction())) {
          opened.set(intent.getDataString());
          return new Instrumentation.ActivityResult(Activity.RESULT_CANCELED, null);
        }
        return null;
      }
    };
    instrumentation.addMonitor(monitor);
    try {
      preferences.edit().remove(key).commit();
      launch(fixture(3600));
      String before = stored().toString();
      shot("milo170-home.png");
      tab("More"); waitText("Open Milo in Sure", 10000);
      waitText("does not automatically sync", 10000);
      input("#sure-server", "https://sure.example.com?token=private");
      click("Open Milo in Sure"); waitText("without passwords, query parameters", 10000);
      assertNull(opened.get());
      assertNull(preferences.getString(key, null));
      input("#sure-server", "https://sure.example.com/milo");
      click("Open Milo in Sure");
      waitText("Opened Sure in your browser", 10000);
      assertEquals("https://sure.example.com/milo", opened.get());
      assertEquals("https://sure.example.com", preferences.getString(key, null));
      assertEquals(before, stored().toString());
      scenario.recreate(); waitText("1 open reminder", 20000); tab("More");
      long deadline = SystemClock.elapsedRealtime() + 10000;
      while (!js("document.querySelector('#sure-server').value").equals("https://sure.example.com") && SystemClock.elapsedRealtime() < deadline) SystemClock.sleep(100);
      assertEquals("https://sure.example.com", js("document.querySelector('#sure-server').value"));
      assertEquals("false", js("document.documentElement.scrollWidth > window.innerWidth"));
      shot("milo170-sure.png");
      click("Forget server address"); waitText("Saved server address removed", 10000);
      assertEquals("", preferences.getString(key, null));
      assertEquals(before, stored().toString());
      tab("Places"); waitText("Traccar", 10000); shot("milo170-places.png");
    } finally {
      instrumentation.removeMonitor(monitor);
      if (previous == null) preferences.edit().remove(key).commit();
      else preferences.edit().putString(key, previous).commit();
    }
  }
}
