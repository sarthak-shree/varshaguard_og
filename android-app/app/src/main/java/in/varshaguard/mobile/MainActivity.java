package in.varshaguard.mobile;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;


public class MainActivity extends Activity {
    private static final String HOME = "https://appassets.androidplatform.net/assets/index.html";
    private static final String APP_HOST = "appassets.androidplatform.net";
    private WebView webView;
    private PermissionRequest pending;
    private Updates updates;
    private android.app.NotificationManager manager;
    private boolean alerts, visible;
    private String active="";
    private final java.util.Set<String> seen=new java.util.HashSet<>();
    private static final String CHANNEL="gauge";

    private boolean allowed(){
        return manager.areNotificationsEnabled() && (android.os.Build.VERSION.SDK_INT<26 ||
            manager.getNotificationChannel(CHANNEL).getImportance()!=0);
    }
    private void toggleAlerts(){
        if(!alerts&&android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0){
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},18);
            return;
        }
        enable(!alerts);
    }
    private void enable(boolean requested){
        alerts=requested&&allowed();
        if(requested&&!alerts)android.widget.Toast.makeText(this,"Notifications blocked. Check Android settings.",1).show();
        webView.evaluateJavascript("if(document.getElementById('notify'))document.getElementById('notify').textContent='"+
            (alerts?"Disable notifications":"Enable notifications")+"'",null);
        signal(webView.getTitle());
    }
    private void signal(String title){
        if(!visible||!alerts||!allowed()||title==null||
            !title.matches("VG[|](patna|muzaffarpur)[|](elevated|warning|danger)[|][0-9]{13}")){
            manager.cancel(41);
            active="";
            return;
        }
        String[] parts=title.split("[|]");
        long stamp=Long.parseLong(parts[3]), age=System.currentTimeMillis()-stamp;
        if(age<0||age>=86400000){signal(null);return;}
        if(active.equals(title))return;
        manager.cancel(41);
        String gauge=parts[1].equals("patna")?"Patna · Gandhighat":"Muzaffarpur · Sikandarpur";
        String state=parts[2].equals("elevated")?"Experimental estimate elevated":
            parts[2].equals("danger")?"Danger level observed":"Warning level observed";
        java.text.SimpleDateFormat fmt=new java.text.SimpleDateFormat("dd MMM HH:mm",java.util.Locale.ENGLISH);
        fmt.setTimeZone(java.util.TimeZone.getTimeZone("Asia/Kolkata"));
        String detail=state+". Reading "+fmt.format(new java.util.Date(stamp))+" IST. Check official alerts.";
        android.app.Notification.Builder builder=android.os.Build.VERSION.SDK_INT>=26?
            new android.app.Notification.Builder(this,CHANNEL).setTimeoutAfter(Math.min(360000,86400000-age)):
            new android.app.Notification.Builder(this);
        android.content.Intent open=new android.content.Intent(this,MainActivity.class)
            .addFlags(android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP);
        builder.setSmallIcon(android.R.drawable.ic_dialog_alert).setContentTitle(gauge).setContentText(state)
            .setStyle(new android.app.Notification.BigTextStyle().bigText(detail))
            .setWhen(stamp).setShowWhen(true).setAutoCancel(true)
            .setContentIntent(android.app.PendingIntent.getActivity(this,41,open,android.app.PendingIntent.FLAG_IMMUTABLE));
        if(seen.contains(title))return;
        try{manager.notify(41,builder.build());seen.add(title);active=title;}
        catch(SecurityException denied){enable(false);}
    }

    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==18)enable(true);
        if(code==17 && pending!=null){
            if(results.length>0 && results[0]==0)pending.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else pending.deny();
            pending=null;
        }
    }
    @Override protected void onStop(){
        visible=false;
        signal(null);
        if(pending!=null){pending.deny();pending=null;}
        webView.evaluateJavascript("window.stopVoice && window.stopVoice()",null);
        super.onStop();
    }
    @Override protected void onResume(){
        super.onResume();
        visible=true;
        if(alerts&&!allowed())enable(false);
        updates.check(false);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(7, 20, 37));
        getWindow().setNavigationBarColor(Color.rgb(7, 20, 37));
        manager=getSystemService(android.app.NotificationManager.class);
        manager.cancel(41);
        if(android.os.Build.VERSION.SDK_INT>=26)manager.createNotificationChannel(
            new android.app.NotificationChannel(CHANNEL,"Research gauge signals",android.app.NotificationManager.IMPORTANCE_HIGH));
        updates=new Updates(this);
        webView = new WebView(this);
        webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        webView.setWebChromeClient(new WebChromeClient(){
            @Override public void onReceivedTitle(WebView view,String title){signal(title);}
            @Override public void onPermissionRequest(PermissionRequest req){
                String mic=PermissionRequest.RESOURCE_AUDIO_CAPTURE;
                Uri origin=req.getOrigin();
                if(pending!=null || !"https".equals(origin.getScheme()) || !APP_HOST.equals(origin.getAuthority())
                    || !java.util.Arrays.equals(req.getResources(),new String[]{mic})){req.deny();return;}
                if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)==0)req.grant(new String[]{mic});
                else {
                    pending=req;
                    requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO},17);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest req){
                if(req==pending)pending=null;
            }
        });
        webView.setBackgroundColor(Color.rgb(7, 20, 37));
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(false);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setAllowContentAccess(false);
        webView.getSettings().setAllowUniversalAccessFromFileURLs(false);
        webView.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        webView.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        WebView.setWebContentsDebuggingEnabled(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if ("https".equals(url.getScheme()) && "varshaguard-theta.vercel.app".equals(url.getAuthority())
                    && url.getPath().startsWith("/api/") && !request.isForMainFrame()) return null;
                if ("https".equals(url.getScheme()) && APP_HOST.equals(url.getAuthority())) {
                    String path = url.getEncodedPath();
                    String mime = "/assets/index.html".equals(path) ? "text/html"
                        : "/assets/app.js".equals(path) ? "application/javascript"
                        : "/assets/style.css".equals(path) ? "text/css" : null;
                    if (mime != null) try {
                        return new WebResourceResponse(mime, "UTF-8", getAssets().open(path.substring(8)));
                    } catch (java.io.IOException ignored) {}
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden",
                    java.util.Collections.emptyMap(), new java.io.ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if(request.isForMainFrame()&&request.hasGesture()&&("https://"+APP_HOST+"/notify").equals(uri.toString())){
                    toggleAlerts();
                    return true;
                }
                if(request.isForMainFrame()&&request.hasGesture()&&("https://"+APP_HOST+"/updates").equals(uri.toString())){
                    updates.check(true);
                    return true;
                }
                return !HOME.equals(uri.buildUpon().fragment(null).build().toString());
            }
        });
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            webView.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                    | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
                android.widget.FrameLayout.LayoutParams lp = (android.widget.FrameLayout.LayoutParams)v.getLayoutParams();
                lp.setMargins(bars.left, bars.top, bars.right, bars.bottom);
                v.setLayoutParams(lp);
                return android.view.WindowInsets.CONSUMED;
            });
        }
        setContentView(webView);
        webView.loadUrl(HOME);
    }

    @Override public void onBackPressed() {
        if (webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
}
