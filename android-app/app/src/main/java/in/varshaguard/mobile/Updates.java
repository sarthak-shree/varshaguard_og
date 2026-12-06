package in.varshaguard.mobile;

import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.*;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.security.cert.CertificateFactory;
import java.nio.charset.StandardCharsets;

public final class Updates {
    private final Activity app;
    private boolean busy;
    Updates(Activity activity){ app=activity; }

    private void fetch(String url, OutputStream out, int limit) throws Exception {
        HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(12000);
        c.setReadTimeout(15000);
        c.setUseCaches(false);
        long start=SystemClock.elapsedRealtime();
        try {
            if(c.getResponseCode()!=200)throw new IOException();
            try(InputStream in=c.getInputStream()){
                byte[] buf=new byte[16384];
                int n;
                while((n=in.read(buf))!=-1){
                    limit-=n;
                    if(limit<0 || SystemClock.elapsedRealtime()-start>180000)throw new IOException();
                    out.write(buf,0,n);
                }
            }
        } finally { c.disconnect(); }
    }
    private void done(Runnable action){
        app.runOnUiThread(()->{
            busy=false;
            if(!app.isFinishing()&&!app.isDestroyed())action.run();
        });
    }
    private void note(String text){
        android.widget.Toast.makeText(app,text,android.widget.Toast.LENGTH_LONG).show();
    }
    void check(boolean manual){
        if(busy){if(manual)note("Update check or download in progress");return;}
        SharedPreferences prefs=app.getSharedPreferences("updates",0);
        long now=System.currentTimeMillis(), age=now-prefs.getLong("checked",0);
        if(!manual&&age>=0&&age<86400000)return;
        busy=true;
        if(manual)note("Checking signed releases…");
        new Thread(()->{
            try {
                PackageInfo installed=app.getPackageManager().getPackageInfo(app.getPackageName(),PackageManager.GET_SIGNATURES);
                byte[] signer=installed.signatures[0].toByteArray();
                ByteArrayOutputStream data=new ByteArrayOutputStream();
                fetch(Release.BASE+"latest.txt",data,4096);
                String[] lines=new String(data.toByteArray(),StandardCharsets.UTF_8).trim().split("\\r?\\n");
                if(lines.length!=2)throw new SecurityException();
                Release r=new Release(lines[0],android.util.Base64.decode(lines[1],0),
                    CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(signer)));
                if(r.code<Math.max(installed.versionCode,prefs.getInt("highest",0)))throw new SecurityException();
                prefs.edit().putLong("checked",now).putInt("highest",r.code).apply();
                done(()->{
                    if(r.code==installed.versionCode){if(manual)note("Current signed release installed");return;}
                    new AlertDialog.Builder(app).setTitle("Update available · "+r.version)
                        .setMessage((installed.versionCode<r.minimum?"This version is below the supported minimum. ":"")+
                            "Download the signed APK? Android will ask you to confirm installation.")
                        .setNegativeButton("Later",null).setPositiveButton("Download",(d,w)->download(r,signer)).show();
                });
            } catch(Exception e){done(()->{if(manual)note("Release feed unavailable or verification failed.");});}
        }).start();
    }
    private void download(Release r,byte[] signer){
        if(busy)return;
        busy=true;
        note("Downloading and verifying update…");
        new Thread(()->{
            File tmp=null;
            try {
                tmp=File.createTempFile("release",".apk",app.getCacheDir());
                MessageDigest hash=MessageDigest.getInstance("SHA-256");
                try(OutputStream out=new java.security.DigestOutputStream(new FileOutputStream(tmp),hash)){
                    fetch(r.url,out,60000000);
                }
                if(!Release.hex(hash.digest()).equals(r.digest))throw new SecurityException();
                PackageInfo apk=app.getPackageManager().getPackageArchiveInfo(tmp.getAbsolutePath(),PackageManager.GET_SIGNATURES);
                if(apk==null||!app.getPackageName().equals(apk.packageName)||apk.versionCode!=r.code||
                    !r.version.equals(apk.versionName)||(apk.applicationInfo.flags&ApplicationInfo.FLAG_DEBUGGABLE)!=0||
                    apk.signatures.length!=1||!java.util.Arrays.equals(signer,apk.signatures[0].toByteArray()))
                    throw new SecurityException();
                File verified=new File(app.getCacheDir(),r.digest+".apk");
                if(!tmp.renameTo(verified))throw new IOException();
                done(()->{
                    try {
                        Uri uri=Uri.parse("content://in.varshaguard.mobile.release/"+verified.getName());
                        app.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                    } catch(Exception e){note("Installer unavailable. Check Android installation permissions.");}
                });
            } catch(Exception e){done(()->note("Download or verification failed. Nothing installed."));}
            finally { if(tmp!=null)tmp.delete(); }
        }).start();
    }

    public static class Provider extends ContentProvider {
        public boolean onCreate(){return true;}
        public String getType(Uri u){return "application/vnd.android.package-archive";}
        public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
            if(!"r".equals(mode)||!u.getEncodedPath().matches("/[a-f0-9]{64}[.]apk"))throw new FileNotFoundException();
            return ParcelFileDescriptor.open(new File(getContext().getCacheDir(),u.getLastPathSegment()),ParcelFileDescriptor.MODE_READ_ONLY);
        }
        public android.database.Cursor query(Uri u,String[] p,String s,String[] a,String o){return null;}
        public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
        public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
        public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
    }
}
