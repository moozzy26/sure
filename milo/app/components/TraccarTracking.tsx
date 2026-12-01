"use client";
import {useEffect,useRef,useState} from "react";
import {Preferences} from "../../lib/preferences";
import {locationIsRecent,readTracking,traccarServer,type TrackingSnapshot} from "../../lib/traccar";
import {traccarRequest} from "../../lib/traccar-native";
import {openMaps,openWebsite} from "../../lib/maps";
const SERVER_KEY="milo-traccar-server-v1";
export default function TraccarTracking({active,browserMaps}:{active:boolean;browserMaps:boolean}){
  const [server,setServer]=useState(""),[token,setToken]=useState(""),[error,setError]=useState("");
  const [connection,setConnection]=useState<{server:string;token:string}|null>(null);
  const [snapshot,setSnapshot]=useState<TrackingSnapshot|null>(null),[busy,setBusy]=useState(false),[ready,setReady]=useState(false),[refresh,setRefresh]=useState(0),[now,setNow]=useState(0);
  const controller=useRef<AbortController|null>(null),generation=useRef(0);
  useEffect(()=>{let alive=true;void Preferences.get({key:SERVER_KEY}).then(({value})=>{if(alive&&value)setServer(traccarServer(value));}).catch(()=>{if(alive)setError("Could not read the saved server address. Enter it again.");}).finally(()=>{if(alive)setReady(true);});return()=>{alive=false;};},[]);
  useEffect(()=>{
    if(!connection||!active)return;
    let disposed=false,timer:ReturnType<typeof setTimeout>;
    const requestGeneration=++generation.current;
    async function update(){
      if(disposed)return;
      if(document.hidden){timer=setTimeout(update,15000);return;}
      const request=new AbortController();controller.current=request;
      const timeout=setTimeout(()=>request.abort(),12000);setBusy(true);
      try{
        const result=await readTracking(connection!.server,connection!.token,request.signal,traccarRequest);
        if(disposed||requestGeneration!==generation.current)return;
        setSnapshot(result);setNow(Date.now());setError("");
      }catch(e){if(!disposed&&requestGeneration===generation.current){setError((e as Error).message);setNow(Date.now());}}
      finally{clearTimeout(timeout);request.abort();if(!disposed&&requestGeneration===generation.current){setBusy(false);timer=setTimeout(update,15000);}}
    }
    void update();
    return()=>{disposed=true;controller.current?.abort();clearTimeout(timer);};
  },[connection,active,refresh]);
  async function connect(){
    try{
      const normalized=traccarServer(server);if(!token.trim()||/[\r\n]/.test(token))throw new Error("Enter a valid Traccar account token.");
      await Preferences.set({key:SERVER_KEY,value:normalized});
      setServer(normalized);setError("");setSnapshot(null);setConnection({server:normalized,token:token.trim()});setToken("");
    }catch(e){setError((e as Error).message);}
  }
  function disconnect(){generation.current++;controller.current?.abort();setConnection(null);setToken("");setSnapshot(null);setBusy(false);setError("");}
  const open=(url:string)=>void openWebsite(url).catch(e=>setError(e.message));
  return <section className="panel trackingPanel" aria-label="Traccar live tracking">
    <div className="panelHead"><h2>Live tracking · Traccar</h2></div>
    <p>See the latest locations from devices connected to your Traccar server.</p>
    {!connection?<form className="form" onSubmit={e=>{e.preventDefault();void connect();}}>
      <label>Traccar server address<input type="url" required placeholder="https://tracking.example.com" value={server} disabled={!ready} onChange={e=>setServer(e.target.value)}/></label>
      <label>Account token<input type="password" required autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} /></label>
      <p className="hint">Generate a token in your Traccar account settings. Milo remembers the server address. Your token is kept only for this session and is excluded from backups.</p>
      <button className="primary" disabled={!ready}>Connect to Traccar</button>
    </form>:<div className="actions"><button className="secondary" disabled={busy} onClick={()=>setRefresh(n=>n+1)}>Refresh locations</button><button onClick={disconnect}>Disconnect</button></div>}
    {error&&<p role="alert" className="banner error">{error}{snapshot?" Displaying the last successfully loaded locations.":""}</p>}
    {connection&&<p role="status">{busy?"Checking Traccar…":snapshot?`Last checked ${new Date(snapshot.receivedAt).toLocaleTimeString()}. Refreshes every 15 seconds while this screen is open.`:"Waiting for tracking data."}</p>}
    {snapshot?.devices.length===0&&<p>No devices are available to this account. Add your phone or GPS tracker in Traccar first.</p>}
    <div className="records">{snapshot?.devices.map(device=><article className="record" key={device.id}><div className="recordBody">
      <h3>{device.name}</h3><p>Device: {device.status}</p>
      {device.position?<><p>{!error&&device.status==="online"&&locationIsRecent(device.position,now)?"Recent location":"Last known location"} · {new Date(device.position.fixTime).toLocaleString()}</p><p>{device.position.latitude.toFixed(5)}, {device.position.longitude.toFixed(5)}</p>
      <div className="actions"><button onClick={()=>void openMaps(`${device.position!.latitude},${device.position!.longitude}`,false,browserMaps).catch(e=>setError(e.message))}>View device on map</button><button onClick={()=>void openMaps(`${device.position!.latitude},${device.position!.longitude}`,true,browserMaps).catch(e=>setError(e.message))}>Directions to device</button></div></>:<p>No valid GPS location yet. Check the device’s location permission and Traccar connection.</p>}
    </div></article>)}</div>
    <div className="actions"><button className="secondary" disabled={!server.trim()} onClick={()=>{try{open(traccarServer(server));}catch(e){setError((e as Error).message);}}}>Open Traccar live map ↗</button><button onClick={()=>open("https://www.traccar.org/client/")}>Set up phone tracking ↗</button></div>
    <p className="hint">For background phone tracking, install Traccar Client, connect it to this same server, and enable location access there. Milo displays that server’s locations; connecting here does not start recording your phone’s location. The full Traccar map opens in your browser and may ask you to sign in.</p>
  </section>;
}
