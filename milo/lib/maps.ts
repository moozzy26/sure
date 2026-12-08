import { Capacitor, registerPlugin } from "@capacitor/core";
import {browserMapsLink} from "./map-links";
import { mapsLink } from "./model";

const MiloMaps = registerPlugin<{locate(): Promise<{coordinates:string}>;open(options: {address: string; directions: boolean; browserOnly: boolean}): Promise<void>;openWebsite(options:{url:string}):Promise<void>}>("MiloMaps");
export async function openMaps(address: string, directions = false, browserOnly = false) {
  if (!address.trim()) throw new Error("Enter a place name or address first.");
  if (Capacitor.isNativePlatform()) {
    await MiloMaps.open({address: address.trim(), directions, browserOnly});
  } else {
    // Same-tab navigation cannot be blocked as a popup; Back returns to saved Milo data.
    window.location.assign(browserOnly?browserMapsLink(address,directions):mapsLink(address.trim(), directions));
  }
}

export async function openWebsite(url:string){
  const target=new URL(url);
  if(target.protocol!=="https:"||target.username||target.password)throw new Error("Enter a secure HTTPS website address.");
  if(Capacitor.isNativePlatform())await MiloMaps.openWebsite({url:target.href});
  else window.location.assign(target.href);
}

export async function phoneCoordinates() {
  return (await MiloMaps.locate()).coordinates;
}
