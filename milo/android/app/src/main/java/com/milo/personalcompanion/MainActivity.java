package com.milo.personalcompanion;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
  @Override public void onCreate(Bundle savedInstanceState) {
    registerPlugin(MiloSpeechPlugin.class);
    registerPlugin(MiloMapsPlugin.class);
    super.onCreate(savedInstanceState);
  }
}
