import test from 'node:test';
import assert from 'node:assert/strict';
import {traccarServer,trackingSnapshot,readTracking,locationIsRecent,browserTraccarRequest} from '../lib/traccar.ts';
const time='2026-11-15T18:00:00Z';
const device={id:1,name:'My phone',status:'online',positionId:9};
const position={id:9,deviceId:1,latitude:24.7,longitude:46.6,valid:true,fixTime:time};
test('server addresses preserve a reverse-proxy base path and reject credential-bearing or unsafe URLs',()=>{
 assert.equal(traccarServer(' https://tracking.example.com/fleet/api/ '),'https://tracking.example.com/fleet/');
 for(const bad of ['http://tracking.example.com','https://user:password@tracking.example.com','https://tracking.example.com?token=secret','javascript:alert(1)','https://tracking.example.com/#secret'])assert.throws(()=>traccarServer(bad));
});
test('locations join by both device and position ID; invalid or missing fixes are never shown as GPS locations',()=>{
 assert.deepEqual(trackingSnapshot([device],[position]).devices[0].position,position);
 for(const broken of [{...position,deviceId:2},{...position,valid:false},{...position,latitude:95},{...position,longitude:NaN},{...position,fixTime:'bad'}])assert.equal(trackingSnapshot([device],[broken]).devices[0].position,undefined);
 assert.equal(trackingSnapshot([device],[]).devices.length,1);
 assert.throws(()=>trackingSnapshot('<html>login</html>',[]));
});
test('stale or future-dated fixes are not labelled recent',()=>{
 assert.equal(locationIsRecent(position,Date.parse(time)+60000),true);
 assert.equal(locationIsRecent(position,Date.parse(time)+301000),false);
 assert.equal(locationIsRecent(position,Date.parse(time)-61000),false);
});
test('Traccar requests use only the chosen server and never put tokens into URLs',async()=>{
 const calls:string[]=[];
 const snapshot=await readTracking('https://tracking.example.com/fleet','private-token',new AbortController().signal,async(url,token)=>{
   assert.equal(token,'private-token');assert.equal(url.includes(token),false);calls.push(url);
   return {status:200,data:url.endsWith('devices')?[device]:[position]};
 });
 assert.deepEqual(calls,['https://tracking.example.com/fleet/api/devices','https://tracking.example.com/fleet/api/positions']);
 assert.equal(snapshot.devices[0].position?.latitude,24.7);
});
test('denied tokens, server failures, aborted requests and non-Traccar responses remain errors',async()=>{
 const signal=new AbortController().signal;
 for(const status of [401,403])await assert.rejects(readTracking('https://tracking.example.com','token',signal,async()=>({status,data:[]})),/rejected this token/);
 await assert.rejects(readTracking('https://tracking.example.com','token',signal,async()=>({status:503,data:[]})),/HTTP 503/);
 await assert.rejects(readTracking('https://tracking.example.com','token',signal,async()=>({status:200,data:{}})),/did not return Traccar/);
 const cancelled=new AbortController();cancelled.abort();
 await assert.rejects(readTracking('https://tracking.example.com','token',cancelled.signal,async()=>{throw new Error('aborted');}),/cancelled/);
});
test('browser transport suppresses redirects and cookies and sends authorization only in a header',async()=>{
 const original=globalThis.fetch;
 try{globalThis.fetch=async(input,options)=>{
   assert.equal(input,'https://tracking.example.com/api/devices');
   assert.equal((options?.headers as Record<string,string>).Authorization,'Bearer secret');
   assert.equal(options?.redirect,'error');assert.equal(options?.credentials,'omit');assert.equal(options?.cache,'no-store');
   return new Response('[]',{status:200,headers:{'Content-Type':'application/json'}});
 };
 assert.deepEqual(await browserTraccarRequest('https://tracking.example.com/api/devices','secret',new AbortController().signal),{status:200,data:[]});
 }finally{globalThis.fetch=original;}
});

test('browser map fallback supports exact named destinations and device coordinates without Google',async()=>{
 const {browserMapsLink}=await import('../lib/map-links.ts');
 const address='Kingdom Centre, Riyadh & café';
 assert.equal(new URL(browserMapsLink(address)).searchParams.get('where1'),address);
 assert.equal(new URL(browserMapsLink(address,true)).searchParams.get('rtp'),'~adr.'+address);
 assert.equal(new URL(browserMapsLink('24.7,46.6',true)).searchParams.get('rtp'),'~pos.24.7_46.6');
 assert.equal(new URL(browserMapsLink('24.7,46.6')).searchParams.get('cp'),'24.7~46.6');
 assert.equal(new URL(browserMapsLink(address)).hostname,'www.bing.com');
});
