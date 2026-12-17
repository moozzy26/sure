"use client";
import {browserKey, inSure} from "../../lib/sure";
import { useEffect, useRef, useState } from "react";
import { native } from "../../lib/device";
import { browserRecognition } from "../../lib/browser-speech";
import { Data, localDay } from "../../lib/model";
import { applyVoice, reviewVoice, VoiceDraft } from "../../lib/voice";
import { listen, stopListening, cancelListening, pendingSpeech, acknowledgeSpeech, openMicrophoneSettings, SpeechPhase } from "../../lib/speech";
const DRAFT_KEY="milo-voice-draft-v1";
import Icon from "./Icon";
import Button from "../ui/Button";
type Props={data:Data;today:string;open:boolean;onClose:()=>void;commit:(data:Data,message:string,undo?:boolean)=>Promise<boolean>;onSaved:(draft:VoiceDraft)=>void;onUndo:()=>Promise<boolean>;canUndo:boolean};
const labels={expense:"expense",income:"income",earning:"future earning",reminder:"reminder",task:"task",place:"place"};
export default function VoiceCommands({data,today,open,onClose,commit,onSaved,onUndo,canUndo}:Props){
  const [listening,setListening]=useState(false),[saving,setSaving]=useState(false),[text,setText]=useState(""),[error,setError]=useState(""),[draft,setDraft]=useState<VoiceDraft|null>(null),[saved,setSaved]=useState("");
  const [level,setLevel]=useState(0),[seconds,setSeconds]=useState(0);
  const [phase,setPhase]=useState<SpeechPhase>("idle"),[restored,setRestored]=useState(false),[hydrated,setHydrated]=useState(false);
  const recognitionBusy=useRef(false),saveBusy=useRef(false),latest=useRef(data),session=useRef(0),recordId=useRef(""),pendingReminder=useRef<VoiceDraft|null>(null);
  useEffect(()=>{latest.current=data;},[data]);
  useEffect(()=>{const counter=session;if(!open)counter.current++;return()=>{counter.current++;void cancelListening().catch(()=>{});};},[open]);
  useEffect(()=>{
    if(!open)return;
    let alive=true;
    async function restore(){
      try {
        let hasUnsavedDraft=false;
        const raw=(inSure() ? sessionStorage : localStorage).getItem(browserKey(DRAFT_KEY));
        if(raw){const item=JSON.parse(raw);const exists=[...latest.current.entries,...latest.current.reminders,...latest.current.tasks,...latest.current.places,...latest.current.earnings].some(e=>e.id===item.id);
          if(exists){(inSure() ? sessionStorage : localStorage).removeItem(browserKey(DRAFT_KEY));setSaved("Your last voice entry was saved successfully.");}
          else if(typeof item.text==="string"&&typeof item.id==="string") {hasUnsavedDraft=true;recordId.current=item.id;setText(item.text);setDraft(item.draft||null);pendingReminder.current=item.draft?.kind==="reminder"&&!item.draft.due?item.draft:null;setRestored(true);}
        }
        // A committed stale draft must never hide a newer native transcript.
        if(!hasUnsavedDraft){const pending=await pendingSpeech();if(!alive)return;if(pending.text){setText(pending.text);review(pending.text);setRestored(true);await acknowledgeSpeech(pending.id);}}
      }catch{if(alive)setError("Could not recover your last voice draft. You can enter your command again.");}
      finally{if(alive)setHydrated(true);}
    }
    void restore();return()=>{alive=false;};
  // Restore only when opening a fresh voice session; current records are read via the ref.
  },[open]);
  useEffect(()=>{
    if(!hydrated||!open||saveBusy.current)return;
    try{if(saved||!text)(inSure() ? sessionStorage : localStorage).removeItem(browserKey(DRAFT_KEY));else (inSure() ? sessionStorage : localStorage).setItem(browserKey(DRAFT_KEY),JSON.stringify({text,draft,id:recordId.current}));}
    catch{queueMicrotask(()=>setError("Your draft could not be kept. Check free storage before leaving this screen."));}
  },[text,draft,saved,hydrated,open]);
  function review(value:string){
    setError("");setSaved("");recordId.current=crypto.randomUUID();
    try{
      const next=reviewVoice(value,localDay(),pendingReminder.current);
      (inSure() ? sessionStorage : localStorage).setItem(browserKey(DRAFT_KEY),JSON.stringify({text:value,draft:next,id:recordId.current}));
      setDraft(next);pendingReminder.current=next.kind==="reminder"&&!next.due?next:null;
      if(next.kind==="reminder"&&!next.due)setError(next.date?"What time? Say ‘at 9 am’ or choose the date and time below.":"Choose a date and time for your reminder.");
      if(["expense","income","earning"].includes(next.kind)&&!next.amount)setError("The amount is unclear. Enter it below before saving.");
      if(!(inSure() && ["income","expense"].includes(next.kind)) && next.currency&&next.currency!==latest.current.currency)setError(`You said ${next.currency}; Milo uses ${latest.current.currency}. Enter the amount in ${latest.current.currency} below. No automatic currency conversion.`);
    }catch(e){setDraft(null);setError((e as Error).message);}
  }
  async function speak(){
    if(recognitionBusy.current||saveBusy.current)return;
    recognitionBusy.current=true;setListening(true);setLevel(0);setSeconds(0);setPhase("starting");setError("");const request=session.current;
    try{const result=await listen(setPhase,(volume,time)=>{setLevel(volume);setSeconds(time);});if(request!==session.current)return;const value=result.cancelled?"":result.text;if(value.trim()){setText(value);review(value);await acknowledgeSpeech(result.id);}else setError("Listening cancelled. Nothing was saved. Try again or type your command.");}
    catch(e){if(request===session.current)setError((e as Error).message);}
    finally{recognitionBusy.current=false;setListening(false);setPhase("idle");}
  }
  async function save(){
    if(saveBusy.current||recognitionBusy.current||!draft)return;
    saveBusy.current=true;setSaving(true);setError("");
    try{
      const next=applyVoice(latest.current,draft,recordId.current||crypto.randomUUID(),localDay());
      const money=new Intl.NumberFormat(undefined,{style:"currency",currency:latest.current.currency}).format(Number(draft.amount));
      const date=draft.date===today?"today":draft.date;
      const detail=["income","expense","earning"].includes(draft.kind)?`${money} for ${draft.title} ${date}`:draft.kind==="reminder"?`${draft.title} · ${new Date(draft.due).toLocaleString()}`:draft.title;
      if(await commit(next,`Saved: ${detail}`,true)){try{(inSure() ? sessionStorage : localStorage).removeItem(browserKey(DRAFT_KEY));}catch{/* The record is already saved; recovery checks its ID. */}setRestored(false);setSaved(`Saved: ${detail}`);setDraft(null);onSaved(draft);}else setError("Could not save. Your entry is still here; please try again.");
    }catch(e){setError((e as Error).message);}
    finally{saveBusy.current=false;setSaving(false);}
  }
  if(!open)return null;
  const offline=native();
  const microphoneAvailable=offline||!!browserRecognition();
  const financial=draft&&["income","expense","earning"].includes(draft.kind);
  const ledger = inSure() && draft && (draft.kind === "expense" || draft.kind === "income");
  function reviewInLedger() {
    if (!ledger || !draft) return;
    try {
      sessionStorage.setItem(browserKey("payment-review"), JSON.stringify({ draft, text, id: recordId.current }));
      window.location.assign("/milo?tab=work&review=1");
    } catch { setError("Open Farm & gigs and enter your payment there."); }
  }
  return <section className="voicePage" aria-label="Add by voice"><div className="voiceHeading"><button type="button" aria-label="Back from voice entry" onClick={()=>{session.current++;void cancelListening().catch(()=>{});onClose();}}><Icon name="arrow"/></button><h1>Add by voice</h1></div>
    {!offline&&<p className="voiceDraftNotice">{microphoneAvailable?"Browser voice may send audio to your browser’s speech provider and needs internet. Tap the microphone to start. For offline voice, use the installed Milo Android app.":"This browser does not support microphone transcription. Open Milo in Chrome, use the installed Android app, or type your command below."}</p>}
    <button className={`microphoneOrb ${listening?"listening":""}`} type="button" aria-label={listening?"Listening":"Start microphone"} disabled={listening||saving||!hydrated||!microphoneAvailable} onClick={()=>void speak()}><Icon name="mic" size={62}/></button>
    <h2 className="heardTitle">{listening?(phase==="transcribing"?"Understanding your command…":phase==="permission"?"Allow microphone access":phase==="recording"?"Listening…":"Preparing microphone…"):text?"I heard you say":"What would you like to add?"}</h2>
    {listening&&<><p className="voiceStatus">{phase==="transcribing"?(offline?"Whisper is transcribing on your phone. This may take a moment.":"Your browser is transcribing. Keep the internet connected."):"Say one command, then tap Finish speaking. Maximum 30 seconds."}</p><div className="voiceControls">{phase==="recording"&&<button className="primary" type="button" onClick={()=>{setPhase("transcribing");void stopListening().catch(e=>setError(e.message));}}>Finish speaking</button>}<button type="button" onClick={()=>void cancelListening().catch(e=>setError(e.message))}>Cancel recording</button></div></>}
    {listening&&offline&&phase==="recording"&&<div className="microphoneMeter"><label htmlFor="mic-level">Microphone sound · {Math.floor(seconds)} seconds</label><meter id="mic-level" min="0" max="1" value={level}/><small>{level>0.01?"Sound detected":"Speak now. The meter should move when you talk."}</small></div>}
    {restored&&<p className="voiceDraftNotice">Your unsaved voice draft has been restored. Review it before saving.</p>}
    {text&&<blockquote className="transcript">“{text}”</blockquote>}
    {!text&&<p className="voiceExample">“My salary is 5000 today”<br/>“I spent 20 on food today”</p>}
    {error&&<div><p className="banner error" role="alert">{error}</p>{offline&&!listening&&<button type="button" className="secondary" onClick={()=>void openMicrophoneSettings().catch(e=>setError(e.message))}>Open microphone settings</button>}</div>}
    {ledger && <div className="voiceFields"><p>Review the account, currency and amount in Farm &amp; gigs before saving.</p>
      <Button onClick={reviewInLedger}>Review payment</Button></div>}
    {!ledger && draft?.currency&&draft.currency!==data.currency&&<button type="button" className="secondary" onClick={()=>{setDraft({...draft,currency:data.currency});setError("");}}>Use this amount in {data.currency} (no conversion)</button>}
    {!ledger && draft&&<form id="voiceReview" onSubmit={e=>{e.preventDefault();void save();}}><h2>{labels[draft.kind][0].toUpperCase()+labels[draft.kind].slice(1)} ready to save</h2><div className="voiceFields">
      {financial&&<><label>Amount ({data.currency})<input aria-label={`Voice amount (${data.currency})`} required type="number" min="0.01" step="0.01" inputMode="decimal" value={draft.amount} onChange={e=>setDraft({...draft,amount:e.target.value,currency:data.currency})}/></label><label>Category<select value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}>{["Everyday","Food","Transport","Home","Health","Shopping","Salary","Freelance","Gift","Other"].map(c=><option key={c}>{c}</option>)}</select></label><label>{draft.kind==="earning"?"Expected date":"Date"}<input required type="date" max={draft.kind==="earning"?undefined:today} value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label></>}
      <label>{financial?"Note":"Name"}<input required maxLength={150} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
      {draft.kind==="reminder"&&<label>Date and time<input required type="datetime-local" value={draft.due} onChange={e=>setDraft({...draft,due:e.target.value})}/></label>}
      {draft.kind==="place"&&<label>Address<input required maxLength={500} value={draft.address} onChange={e=>setDraft({...draft,address:e.target.value})}/></label>}
    </div><button className="primary voiceSave" disabled={saving||listening}>{saving?"Saving…":`Save ${labels[draft.kind]}`}</button>
    <details className="voiceAdvanced"><summary>Change entry type</summary><label>Save as<select value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value as VoiceDraft["kind"]})}>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></details></form>}
    {saved&&<div className="voiceSuccess" role="status"><span><Icon name="check"/></span><strong>{saved}</strong>{canUndo&&<button type="button" onClick={async()=>{if(await onUndo()){setSaved("Entry undone. Nothing from this command is saved.");setText("");}}}>Undo</button>}</div>}
    <button type="button" className="tryAgain" disabled={listening||saving||!hydrated||!microphoneAvailable} onClick={()=>void speak()}>{text?"Try again":"Use microphone"}</button>
    <details className="typedCommand" open={!microphoneAvailable||!!error||undefined}><summary>Type or correct your command</summary><label>Your command<textarea maxLength={1000} rows={2} value={text} placeholder="My salary is 5000 today" onChange={e=>{setText(e.target.value);setDraft(null);setSaved("");}}/></label><button type="button" className="secondary" disabled={!text.trim()||listening||saving} onClick={()=>review(text)}>Review command</button></details>
    {text&&!saved&&<button type="button" disabled={listening||saving} onClick={()=>{(inSure() ? sessionStorage : localStorage).removeItem(browserKey(DRAFT_KEY));setText("");setDraft(null);setRestored(false);setError("");pendingReminder.current=null;}}>Discard draft</button>}
    <p className="voicePrivacy">{offline?"Offline English voice powered by Whisper.cpp. Audio stays on your phone and is discarded after transcription. No Google speech service or account needed.":"English browser voice uses your browser’s speech service. Milo does not store audio."} Unsaved text stays here until you save or discard it.</p>
  </section>;
}
