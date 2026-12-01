import test from 'node:test';
import assert from 'node:assert/strict';
import { listenInBrowser, stopBrowserSpeech, cancelBrowserSpeech } from '../lib/browser-speech.ts';
class Recognition {
  static latest: Recognition;
  lang='';continuous=false;interimResults=false;
  onstart:(()=>void)|null=null;
  onresult:((event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null=null;
  onerror:((event:{error:string})=>void)|null=null;
  onend:(()=>void)|null=null;
  stopped=false;aborted=false;
  constructor(){Recognition.latest=this;}
  start(){this.onstart?.();}
  stop(){this.stopped=true;}
  abort(){this.aborted=true;}
}
test('browser voice collects final transcript and releases microphone',async()=>{
 const phases:string[]=[];const result=listenInBrowser(p=>phases.push(p),Recognition);const r=Recognition.latest;
 assert.equal(r.lang,'en-US');r.onresult?.({results:[[{transcript:'Add a task buy milk'}]]});r.onend?.();
 assert.deepEqual(await result,{text:'Add a task buy milk'});assert.equal(r.aborted,true);assert.deepEqual(phases,['permission','recording','idle']);
});
test('cancel settles even when the browser never fires onend; late results are removed',async()=>{
 const result=listenInBrowser(()=>{},Recognition);const r=Recognition.latest;
 cancelBrowserSpeech();assert.deepEqual(await result,{text:'',cancelled:true});assert.equal(r.onresult,null);
 const retry=listenInBrowser(()=>{},Recognition);cancelBrowserSpeech();await retry;
});
test('finish speaking waits for final recognition result',async()=>{
 const result=listenInBrowser(()=>{},Recognition);const r=Recognition.latest;stopBrowserSpeech();assert.equal(r.stopped,true);
 r.onresult?.({results:[[{transcript:'Salary 5000 today'}]]});r.onend?.();assert.equal((await result).text,'Salary 5000 today');
});
test('permission denial is actionable and permits retry',async()=>{
 const result=listenInBrowser(()=>{},Recognition);Recognition.latest.onerror?.({error:'not-allowed'});
 await assert.rejects(result,/Microphone access is blocked/);
 const retry=listenInBrowser(()=>{},Recognition);cancelBrowserSpeech();await retry;
});
test('overlapping requests reject without cancelling the active microphone',async()=>{
 const first=listenInBrowser(()=>{},Recognition);await assert.rejects(listenInBrowser(()=>{},Recognition),/already running/);
 cancelBrowserSpeech();await first;
});
test('unsupported browser gives a typed fallback',async()=>{
 await assert.rejects(listenInBrowser(()=>{}),/type below/);
});
