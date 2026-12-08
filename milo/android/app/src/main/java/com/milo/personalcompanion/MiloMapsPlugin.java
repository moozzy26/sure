package com.milo.personalcompanion;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MiloMaps", permissions = {
    @com.getcapacitor.annotation.Permission(alias="location", strings={android.Manifest.permission.ACCESS_COARSE_LOCATION, android.Manifest.permission.ACCESS_FINE_LOCATION})
})
public class MiloMapsPlugin extends Plugin {
  @PluginMethod public void locate(PluginCall call) {
    if (!hasLocation()) { requestPermissionForAlias("location",call,"afterLocationPermission"); return; }
    afterLocationPermission(call);
  }

  private boolean hasLocation() {
    return getContext().checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
  }

  @com.getcapacitor.annotation.PermissionCallback
  private void afterLocationPermission(PluginCall call) {
    if (!hasLocation()) { call.reject("Location permission was declined. Enter an address or coordinates."); return; }
    android.location.LocationManager manager = getContext().getSystemService(android.location.LocationManager.class);
    boolean precise = getContext().checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    String provider = precise && manager.isProviderEnabled("gps") ? "gps" : "network";
    if (!manager.isProviderEnabled(provider)) { call.reject("Enable location or enter coordinates."); return; }
    androidx.core.os.CancellationSignal cancel = new androidx.core.os.CancellationSignal();
    android.os.Handler handler = new android.os.Handler(android.os.Looper.getMainLooper());
    Runnable timeout = () -> { cancel.cancel(); call.reject("Location timed out. Try again outdoors or enter coordinates."); };
    handler.postDelayed(timeout,25000);
    try {
      androidx.core.location.LocationManagerCompat.getCurrentLocation(manager,provider,cancel,
          androidx.core.content.ContextCompat.getMainExecutor(getContext()), location -> {
            handler.removeCallbacks(timeout);
            if (cancel.isCanceled()) return;
            if (location == null) { call.reject("Location unavailable. Enter an address or coordinates."); return; }
            JSObject result = new JSObject();
            result.put("coordinates",String.format(java.util.Locale.ROOT,"%.6f, %.6f",location.getLatitude(),location.getLongitude()));
            call.resolve(result);
          });
    } catch (RuntimeException error) { handler.removeCallbacks(timeout); call.reject("Location unavailable."); }
  }

  private boolean enabled(String name){
    try{return getContext().getPackageManager().getApplicationInfo(name,0).enabled;}
    catch(PackageManager.NameNotFoundException e){return false;}
  }
  // Explicitly target a browser, so a broken Maps installation cannot intercept
  // the HTTPS fallback and send the user back into the same failure.
  private void browser(Uri uri){
    Intent web=new Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE);
    Intent browser=new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_BROWSER);
    ResolveInfo resolved=getContext().getPackageManager().resolveActivity(browser,PackageManager.MATCH_DEFAULT_ONLY);
    if(resolved!=null&&resolved.activityInfo!=null&&!resolved.activityInfo.packageName.equals("android"))web.setPackage(resolved.activityInfo.packageName);
    else {
      for(ResolveInfo candidate:getContext().getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_VIEW,Uri.parse("https://www.example.com")).addCategory(Intent.CATEGORY_BROWSABLE),PackageManager.MATCH_DEFAULT_ONLY)){
        if(candidate.activityInfo!=null&&!candidate.activityInfo.packageName.equals("android")&&!candidate.activityInfo.packageName.equals("com.google.android.apps.maps")){web.setPackage(candidate.activityInfo.packageName);break;}
      }
    }
    if(web.getPackage()==null)throw new ActivityNotFoundException("No browser is available");
    getActivity().startActivity(web);
  }
  private Uri browserMap(String address,boolean directions){
    java.util.regex.Matcher match=java.util.regex.Pattern.compile("^([+-]?\\d+(?:\\.\\d+)?)\\s*,\\s*([+-]?\\d+(?:\\.\\d+)?)$").matcher(address);
    String lat=null,lon=null;
    if(match.matches()&&Math.abs(Double.parseDouble(match.group(1)))<=90&&Math.abs(Double.parseDouble(match.group(2)))<=180){lat=match.group(1);lon=match.group(2);}
    Uri.Builder uri=new Uri.Builder().scheme("https").authority("www.bing.com").path("/maps/default.aspx");
    if(directions)uri.appendQueryParameter("rtp",lat==null?"~adr."+address:"~pos."+lat+"_"+lon).appendQueryParameter("mode","D");
    else if(lat!=null)uri.appendQueryParameter("cp",lat+"~"+lon).appendQueryParameter("lvl","16").appendQueryParameter("sp","point."+lat+"_"+lon+"_Location");
    else uri.appendQueryParameter("where1",address);
    return uri.build();
  }
  @PluginMethod public void open(PluginCall call) {
    String address=call.getString("address", "").trim();
    if(address.isEmpty()||address.length()>10000){call.reject("Enter a place name or address first.");return;}
    boolean directions=Boolean.TRUE.equals(call.getBoolean("directions",false));
    boolean browserOnly=Boolean.TRUE.equals(call.getBoolean("browserOnly",false));
    Uri uri=new Uri.Builder().scheme("https").authority("www.google.com")
      .path(directions?"/maps/dir/":"/maps/search/").appendQueryParameter("api","1")
      .appendQueryParameter(directions?"destination":"query",address).build();
    getActivity().runOnUiThread(()->{
      try{
        if(!browserOnly&&enabled("com.google.android.apps.maps")&&enabled("com.google.android.gms")){
          try{getActivity().startActivity(new Intent(Intent.ACTION_VIEW,uri).setPackage("com.google.android.apps.maps"));call.resolve();return;}
          catch(ActivityNotFoundException|SecurityException ignored){}
        }
        browser(browserMap(address,directions));call.resolve();
      }catch(ActivityNotFoundException|SecurityException e){call.reject("No web browser could open this map. Enable a browser in Android Settings, then try again.");}
    });
  }
  @PluginMethod public void openWebsite(PluginCall call){
    Uri uri=Uri.parse(call.getString("url",""));
    if(!"https".equals(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null){call.reject("Enter a secure HTTPS website address.");return;}
    getActivity().runOnUiThread(()->{try{browser(uri);call.resolve();}catch(ActivityNotFoundException|SecurityException e){call.reject("No web browser is available. Enable one in Android Settings.");}});
  }
}
