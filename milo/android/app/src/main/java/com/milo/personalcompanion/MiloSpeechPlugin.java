package com.milo.personalcompanion;

import android.Manifest;
import android.content.Intent;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.util.Arrays;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

@CapacitorPlugin(name="MiloSpeech",permissions={@Permission(alias="microphone",strings={Manifest.permission.RECORD_AUDIO})})
public class MiloSpeechPlugin extends Plugin {
  private final ExecutorService worker=Executors.newSingleThreadExecutor();
  private volatile boolean active=false,recording=false,cancelled=false,workerStarted=false,transcribing=false;
  private PluginCall pending;
  private void phase(String value){JSObject state=new JSObject();state.put("phase",value);notifyListeners("speechState",state);}
  private void meter(short[] chunk,int count,int used,int rate){
    double energy=0;for(int i=0;i<count;i++)energy+=(double)chunk[i]*chunk[i];
    JSObject state=new JSObject();state.put("phase","recording");
    state.put("level",Math.min(1,Math.sqrt(energy/count)/32768.0*8));
    state.put("seconds",(double)used/rate);notifyListeners("speechState",state);
  }
  private void checkMicrophone() {
    AudioManager audio=(AudioManager)getContext().getSystemService(android.content.Context.AUDIO_SERVICE);
    if(audio!=null&&audio.isMicrophoneMute())throw new IllegalStateException("The phone microphone is muted. Turn on Microphone access in Quick Settings, then try again.");

  }
  @PluginMethod public synchronized void listen(PluginCall call){
    if(active){call.reject("Voice is already running.");return;}
    active=true;cancelled=false;workerStarted=false;pending=call;
    if(getPermissionState("microphone")!=PermissionState.GRANTED){phase("permission");requestPermissionForAlias("microphone",call,"microphonePermission");}
    else begin(call);
  }
  @PermissionCallback private synchronized void microphonePermission(PluginCall call){
    if(cancelled||call!=pending)return;
    if(getPermissionState("microphone")!=PermissionState.GRANTED){active=false;pending=null;phase("idle");call.reject("Microphone permission is off. Open Milo's app settings, allow Microphone while using the app, then try again.");return;}
    begin(call);
  }
  private void begin(PluginCall call){
    recording=true;workerStarted=true;phase("starting");
    worker.execute(()->{
      short[] captured=null;short[] chunk=null;int used=0,rate=16000;
      try {
        checkMicrophone();
        // Some OEMs reject VOICE_RECOGNITION or 16 kHz. Try the ordinary mic
        // first, then alternative supported rates/sources before giving up.
        capture: for(int source:new int[]{MediaRecorder.AudioSource.MIC,MediaRecorder.AudioSource.VOICE_RECOGNITION}){
          for(int sampleRate:new int[]{16000,44100,48000}){
            if(cancelled)return;
            if(!recording)break capture;
            AudioRecord mic=null;rate=sampleRate;used=0;
            if(captured!=null)Arrays.fill(captured,(short)0);
            captured=new short[rate*30];chunk=new short[rate/10];
            try {
              int buffer=AudioRecord.getMinBufferSize(rate,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
              if(buffer<=0)continue;
              mic=new AudioRecord(source,rate,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(buffer,chunk.length*4));
              if(mic.getState()!=AudioRecord.STATE_INITIALIZED)continue;
              mic.startRecording();
              if(mic.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)continue;
              long start=SystemClock.elapsedRealtime(),lastFrame=start,lastMeter=start;
              while(recording&&!cancelled&&used<captured.length&&SystemClock.elapsedRealtime()-start<30000){
                // A blocking read can hang indefinitely on OEM audio drivers.
                int n=mic.read(chunk,0,Math.min(chunk.length,captured.length-used),AudioRecord.READ_NON_BLOCKING);
                long now=SystemClock.elapsedRealtime();
                if(n<0){if(used==0)break;throw new IllegalStateException("Microphone recording was interrupted. Close other recording apps and try again.");}
                if(n==0){
                  if(now-lastFrame>2000){if(used==0)break;throw new IllegalStateException("The microphone stopped sending audio. Close other recording apps and try again.");}
                  SystemClock.sleep(10);continue;
                }
                if(used==0)phase("recording");
                lastFrame=now;System.arraycopy(chunk,0,captured,used,n);used+=n;
                if(now-lastMeter>=100){
                  checkMicrophone();
                  if(Build.VERSION.SDK_INT>=29&&mic.getActiveRecordingConfiguration()!=null&&mic.getActiveRecordingConfiguration().isClientSilenced())
                    throw new IllegalStateException("Android is silencing Milo's microphone. Turn on Microphone access in Quick Settings and close calls or other recording apps, then try again.");
                  meter(chunk,n,used,rate);lastMeter=now;
                }
              }
              if(used>0)break capture;
            }catch(IllegalArgumentException e){if(used>0)throw e;}
            catch(IllegalStateException e){if(used>0)throw e;checkMicrophone();}
            finally{Arrays.fill(chunk,(short)0);if(mic!=null){try{mic.stop();}catch(Exception ignored){}mic.release();}}
          }
        }
        recording=false;
        if(cancelled)return;
        if(used==0)throw new IllegalStateException("The microphone supplied no audio. Check Milo's microphone permission and the phone's Microphone access switch, close other recording apps, and try again.");
        if(used<rate/2)throw new IllegalStateException("That was too short. Tap the microphone, say your command, then tap Finish speaking.");
        // Whisper expects 16 kHz mono, irrespective of the device capture rate.
        short[] samples=resample(captured,used,rate);
        transcribing=true;phase("transcribing");WhisperEngine.resetCancellation();
        if(cancelled){Arrays.fill(samples,(short)0);return;}
        String text=WhisperEngine.transcribe(getContext(),samples);
        synchronized(this){
          // Logout and transcript persistence share this lock: a finished worker
          // must never repopulate another user's pending transcript after logout.
          if(cancelled)return;
          if(text.isEmpty())throw new IllegalStateException("No clear speech was heard. Check that the sound meter moves, move closer to the microphone, and try again.");
          String id=UUID.randomUUID().toString();
          if(!getContext().getSharedPreferences("MiloVoice",0).edit().putString("text",text).putString("id",id).commit())throw new IllegalStateException("Could not keep the transcript. Check free storage and retry.");
          JSObject result=new JSObject();result.put("text",text);result.put("id",id);call.resolve(result);
        }
      }catch(Throwable e){
        if(!cancelled)call.reject(e instanceof UnsatisfiedLinkError?"Offline voice is unavailable on this device architecture.":e instanceof SecurityException?"Microphone permission is blocked. Open Milo's app settings and allow Microphone.":e.getMessage()==null?"Offline voice failed. Please try again.":e.getMessage());
      }finally{
        if(captured!=null)Arrays.fill(captured,(short)0);if(chunk!=null)Arrays.fill(chunk,(short)0);
        if(cancelled){JSObject result=new JSObject();result.put("cancelled",true);result.put("text","");call.resolve(result);}
        synchronized(this){recording=false;transcribing=false;workerStarted=false;active=false;pending=null;phase("idle");}
      }
    });
  }
  static short[] resample(short[] input,int count,int rate){
    if(rate==16000)return Arrays.copyOf(input,count);
    short[] result=new short[(int)((long)count*16000/rate)];
    for(int i=0;i<result.length;i++){
      double at=(double)i*rate/16000;int a=(int)at,b=Math.min(a+1,count-1);
      result[i]=(short)Math.round(input[a]+(input[b]-input[a])*(at-a));
    }
    return result;
  }
  @PluginMethod public void stop(PluginCall call){recording=false;call.resolve();}
  @PluginMethod public void cancel(PluginCall call){cancelVoice();call.resolve();}
  private synchronized void cancelVoice(){
    cancelled=true;recording=false;
    if(transcribing){try{WhisperEngine.cancel();}catch(Throwable ignored){}}
    if(active&&!workerStarted){PluginCall call=pending;pending=null;active=false;if(call!=null){JSObject r=new JSObject();r.put("cancelled",true);r.put("text","");call.resolve(r);}phase("idle");}
  }
  synchronized void clearSession(){
    cancelVoice();
    getContext().getSharedPreferences("MiloVoice",0).edit().clear().commit();
  }
  @PluginMethod public void openSettings(PluginCall call){
    getActivity().runOnUiThread(()->{try{getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getContext().getPackageName())));call.resolve();}catch(Exception e){call.reject("Open Android Settings → Apps → Milo → Permissions → Microphone.");}});
  }
  @PluginMethod public void getPending(PluginCall call){
    android.content.SharedPreferences prefs=getContext().getSharedPreferences("MiloVoice",0);
    JSObject result=new JSObject();result.put("text",prefs.getString("text",""));result.put("id",prefs.getString("id",""));call.resolve(result);
  }
  @PluginMethod public void clearPending(PluginCall call){
    android.content.SharedPreferences prefs=getContext().getSharedPreferences("MiloVoice",0);
    if(prefs.getString("id","").equals(call.getString("id","")))prefs.edit().clear().commit();call.resolve();
  }
  @Override protected void handleOnPause(){if(recording)cancelVoice();}
  @Override protected void handleOnDestroy(){cancelVoice();worker.shutdown();}
}
