export type TraccarPosition={id:number;deviceId:number;latitude:number;longitude:number;fixTime:string;valid:boolean};
export type TraccarDevice={id:number;name:string;status:string;positionId:number|null;position?:TraccarPosition};
export type TrackingSnapshot={devices:TraccarDevice[];receivedAt:number};
export type TraccarRequest=(url:string,token:string,signal:AbortSignal)=>Promise<{status:number;data:unknown}>;
export function traccarServer(value:string):string{
  let url:URL;
  try{url=new URL(value.trim());}catch{throw new Error("Enter your Traccar server's full HTTPS address.");}
  if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash)
    throw new Error("Use an HTTPS server address without a password, query, or fragment.");
  url.pathname=url.pathname.replace(/\/+$/,"").replace(/\/api$/,"")+"/";
  return url.href;
}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const id=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0;
export function trackingSnapshot(devices:unknown,positions:unknown,now=Date.now()):TrackingSnapshot{
  if(!Array.isArray(devices)||!Array.isArray(positions))throw new Error("This server did not return Traccar device and location data. Check the server address.");
  const byId=new Map<number,TraccarPosition>();
  for(const p of positions){
    if(!object(p)||!id(p.id)||!id(p.deviceId)||typeof p.latitude!=="number"||!Number.isFinite(p.latitude)||Math.abs(p.latitude)>90||typeof p.longitude!=="number"||!Number.isFinite(p.longitude)||Math.abs(p.longitude)>180||typeof p.fixTime!=="string"||!Number.isFinite(Date.parse(p.fixTime)))continue;
    if(p.valid===true)byId.set(p.id,{id:p.id,deviceId:p.deviceId,latitude:p.latitude,longitude:p.longitude,fixTime:p.fixTime,valid:true});
  }
  return {receivedAt:now,devices:devices.map(d=>{
    if(!object(d)||!id(d.id)||typeof d.name!=="string")throw new Error("This server returned an invalid Traccar device.");
    const positionId=id(d.positionId)?d.positionId:null;
    const p=positionId?byId.get(positionId):undefined;
    return {id:d.id,name:d.name,status:typeof d.status==="string"?d.status:"unknown",positionId,position:p?.deviceId===d.id?p:undefined};
  })};
}
export async function browserTraccarRequest(url:string,token:string,signal:AbortSignal){
  const response=await fetch(url,{headers:{Authorization:`Bearer ${token}`,Accept:"application/json"},signal,redirect:"error",credentials:"omit",cache:"no-store"});
  return {status:response.status,data:response.ok?await response.json():null};
}
export async function readTracking(server:string,token:string,signal:AbortSignal,request:TraccarRequest=browserTraccarRequest):Promise<TrackingSnapshot>{
  const base=traccarServer(server);
  if(!token.trim()||/[\r\n]/.test(token))throw new Error("Enter a valid Traccar account token.");
  async function get(path:string){
    let response;
    try{response=await request(base+"api/"+path,token.trim(),signal);}catch{
      if(signal.aborted)throw new Error("Connection cancelled or timed out. Try connecting again.");
      throw new Error("Could not reach Traccar. Check the address and internet connection. On the website, the server must allow Milo's origin (CORS); you can also open its live map below.");
    }
    if(response.status===401||response.status===403)throw new Error("Traccar rejected this token. Create an account token on your server and reconnect.");
    if(response.status!==200)throw new Error(`Traccar could not load tracking data (HTTP ${response.status}). Check the server address and try again.`);
    return response.data;
  }
  const [devices,positions]=await Promise.all([get("devices"),get("positions")]);
  return trackingSnapshot(devices,positions);
}
export function locationIsRecent(position:TraccarPosition,now=Date.now()){
  const age=now-Date.parse(position.fixTime);return age>=-60000&&age<=300000;
}
