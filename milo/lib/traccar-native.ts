import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { browserTraccarRequest, type TraccarRequest } from "./traccar";
export const traccarRequest:TraccarRequest=async(url,token,signal)=>{
  if(!Capacitor.isNativePlatform())return browserTraccarRequest(url,token,signal);
  if(signal.aborted)throw new Error("Cancelled");
  const response=await CapacitorHttp.get({url,headers:{Authorization:`Bearer ${token}`,Accept:"application/json"},connectTimeout:10000,readTimeout:10000,disableRedirects:true,responseType:"json"});
  if(signal.aborted)throw new Error("Cancelled");
  return {status:response.status,data:response.data};
};
