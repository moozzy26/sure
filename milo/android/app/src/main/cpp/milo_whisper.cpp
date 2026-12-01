#include <jni.h>
#include <whisper.h>
#include <atomic>
#include <algorithm>
#include <string>
#include <vector>
#include <cmath>
static std::atomic<bool> cancelled{false};
static bool abort_decode(void *) { return cancelled.load(); }
extern "C" JNIEXPORT void JNICALL Java_com_milo_personalcompanion_WhisperEngine_cancel(JNIEnv *, jclass) { cancelled.store(true); }
extern "C" JNIEXPORT void JNICALL Java_com_milo_personalcompanion_WhisperEngine_resetCancellation(JNIEnv *, jclass) { cancelled.store(false); }
static void fail(JNIEnv *env, const char *message) { env->ThrowNew(env->FindClass("java/lang/IllegalStateException"),message); }
extern "C" JNIEXPORT jstring JNICALL Java_com_milo_personalcompanion_WhisperEngine_decode(JNIEnv *env, jclass, jstring file, jfloatArray input, jint threads) {
  const jsize count=env->GetArrayLength(input);
  if(count < 8000 || count > 16000*30) { fail(env,"Record a command between half a second and 30 seconds."); return nullptr; }
  std::vector<float> samples(count);
  env->GetFloatArrayRegion(input,0,count,samples.data());
  double energy=0; for(float x:samples)energy+=x*x;
  if(std::sqrt(energy/count)<0.0015) return env->NewStringUTF("");
  if(cancelled.load())return env->NewStringUTF("");
  const char *path=env->GetStringUTFChars(file,nullptr);
  whisper_context_params cp=whisper_context_default_params();cp.use_gpu=false;
  whisper_context *ctx=whisper_init_from_file_with_params(path,cp);
  env->ReleaseStringUTFChars(file,path);
  if(!ctx){fail(env,"Offline voice model could not load. Free some memory and try again.");return nullptr;}
  auto p=whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
  p.n_threads=std::max(1,std::min(4,static_cast<int>(threads)));
  p.language="en";p.translate=false;p.no_context=true;p.no_timestamps=true;
  p.print_realtime=false;p.print_progress=false;p.print_timestamps=false;p.print_special=false;
  p.suppress_blank=true;p.suppress_nst=true;p.temperature=0.0f;p.temperature_inc=0.0f;
  p.abort_callback=abort_decode;p.abort_callback_user_data=nullptr;
  const int status=whisper_full(ctx,p,samples.data(),count);
  std::string result;
  if(status==0&&!cancelled.load())for(int i=0;i<whisper_full_n_segments(ctx);i++) {
    if(whisper_full_get_segment_no_speech_prob(ctx,i)<0.6f)result+=whisper_full_get_segment_text(ctx,i);
  }
  whisper_free(ctx);
  if(status!=0&&!cancelled.load()){fail(env,"Offline transcription failed. Please try a shorter command.");return nullptr;}
  return env->NewStringUTF(result.c_str());
}
