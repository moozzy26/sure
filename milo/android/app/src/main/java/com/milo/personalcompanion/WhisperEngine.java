package com.milo.personalcompanion;
import android.content.Context;
import java.io.*;
import java.security.MessageDigest;
import java.util.Arrays;

/** Bundled MIT-licensed Whisper model. Audio remains in memory, never uploaded. */
public final class WhisperEngine {
  static { System.loadLibrary("milo_whisper"); }
  static final String MODEL="ggml-base.en-q5_1.bin";
  static final String HASH="4baf70dd0d7c4247ba2b81fafd9c01005ac77c2f9ef064e00dcf195d0e2fdd2f";
  private static native String decode(String path,float[] pcm,int threads);
  static native void cancel();
  static native void resetCancellation();
  private static synchronized String modelPath(Context context) throws Exception {
    File model=new File(context.getNoBackupFilesDir(),MODEL);
    if(model.isFile()&&model.length()==59721011)return model.getAbsolutePath();
    File partial=new File(model.getPath()+".partial");
    MessageDigest digest=MessageDigest.getInstance("SHA-256");
    try(InputStream in=context.getAssets().open("models/"+MODEL);FileOutputStream out=new FileOutputStream(partial)) {
      byte[] buffer=new byte[65536];int n;while((n=in.read(buffer))!=-1){out.write(buffer,0,n);digest.update(buffer,0,n);}out.getFD().sync();
    }
    StringBuilder hex=new StringBuilder();for(byte b:digest.digest())hex.append(String.format("%02x",b));
    if(!HASH.equals(hex.toString())){partial.delete();throw new IOException("Offline model verification failed. Reinstall the latest Milo update without uninstalling.");}
    if(!partial.renameTo(model))throw new IOException("Not enough storage to prepare offline voice. Free some space and retry.");
    return model.getAbsolutePath();
  }
  // Used by the microphone worker and instrumentation with real recorded PCM.
  static synchronized String transcribe(Context context,short[] pcm) throws Exception {
    float[] audio=new float[pcm.length];for(int i=0;i<pcm.length;i++)audio[i]=pcm[i]/32768f;
    try{return decode(modelPath(context),audio,Runtime.getRuntime().availableProcessors()).trim();}
    finally{Arrays.fill(audio,0);Arrays.fill(pcm,(short)0);}
  }
}
