import { Capacitor, registerPlugin, PluginListenerHandle } from "@capacitor/core";
import { listenInBrowser, stopBrowserSpeech, cancelBrowserSpeech } from "./browser-speech";
export type SpeechPhase = "idle"|"permission"|"starting"|"recording"|"transcribing";
export type SpeechState={phase:SpeechPhase;level?:number;seconds?:number};
type SpeechResult={text:string;id?:string;cancelled?:boolean};
const MiloSpeech=registerPlugin<{
  openSettings():Promise<void>;listen():Promise<SpeechResult>;stop():Promise<void>;cancel():Promise<void>;
  getPending():Promise<SpeechResult>;clearPending(options:{id:string}):Promise<void>;
  addListener(event:"speechState",listener:(state:SpeechState)=>void):Promise<PluginListenerHandle>;
}>("MiloSpeech");
export async function listen(onPhase:(phase:SpeechPhase)=>void,onMeter?:(level:number,seconds:number)=>void):Promise<SpeechResult>{
  if(!Capacitor.isNativePlatform())return listenInBrowser(onPhase);
  const listener=await MiloSpeech.addListener("speechState",s=>{onPhase(s.phase);if(s.level!==undefined)onMeter?.(s.level,s.seconds||0);});
  try{return await MiloSpeech.listen();}finally{await listener.remove();}
}
export async function stopListening(){if(Capacitor.isNativePlatform())await MiloSpeech.stop();else stopBrowserSpeech();}
export async function cancelListening(){if(Capacitor.isNativePlatform())await MiloSpeech.cancel();else cancelBrowserSpeech();}
export async function pendingSpeech():Promise<SpeechResult>{return Capacitor.isNativePlatform()?MiloSpeech.getPending():{text:""};}
export async function acknowledgeSpeech(id?:string){if(id&&Capacitor.isNativePlatform())await MiloSpeech.clearPending({id});}

export async function openMicrophoneSettings(){if(Capacitor.isNativePlatform())await MiloSpeech.openSettings();}
