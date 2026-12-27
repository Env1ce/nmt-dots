package ua.env1ce.nmt;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import android.net.Uri;
import android.view.*;
import android.webkit.*;
import java.io.*;

public final class Study extends Activity {
    private WebView web;
    private WebMessagePort port;
    private final java.util.concurrent.ExecutorService worker=java.util.concurrent.Executors.newSingleThreadExecutor();
    private static final String ORIGIN="https://appassets.androidplatform.net", BASE=ORIGIN+"/";
    @Override public void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        worker.execute(()->{
            try {
                SnapshotGit.provision(getFilesDir(),new File(getExternalFilesDir(null),"progress.pub"));
            }
            catch(Exception e){android.util.Log.w("NMT","Device key unavailable: "+e.getClass().getSimpleName());}
        });
        web=new WebView(this);
        android.widget.FrameLayout holder=new android.widget.FrameLayout(this);
        holder.setBackgroundColor(0xffffffff);
        holder.addView(web);
        setContentView(holder);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            web.post(()->{if(web.getWindowInsetsController()!=null) web.getWindowInsetsController().setSystemBarsAppearance(24,24);});
            holder.setOnApplyWindowInsetsListener((v,w)->{
                android.graphics.Insets b=w.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(b.left,b.top,b.right,b.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString()+" MiiNMT/1");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                Uri uri=req.getUrl();
                if(!req.isForMainFrame() || uri.toString().startsWith(BASE)) return false;
                if("https".equals(uri.getScheme())) {
                    try {startActivity(new Intent(Intent.ACTION_VIEW,uri));} catch(ActivityNotFoundException ignored){}
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                if(!req.getUrl().toString().startsWith(BASE)) return null;
                String name=req.getUrl().getPath().substring(1);
                if(name.isEmpty()) name="index.html";
                if(!name.matches("(assets/)?[a-zA-Z0-9._-]+")) return new WebResourceResponse("text/plain","utf-8",null);
                String ext=name.substring(name.lastIndexOf('.')+1);
                String mime=MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                if("js".equals(ext)) mime="text/javascript";
                if("css".equals(ext)) mime="text/css";
                if("svg".equals(ext)) mime="image/svg+xml";
                if("webmanifest".equals(ext)) mime="application/manifest+json";
                try{return new WebResourceResponse(mime,"utf-8",getAssets().open(name));}
                catch(IOException e){return new WebResourceResponse("text/plain","utf-8",null);}
            }
            @Override public void onPageFinished(WebView view,String url){
                if(!url.startsWith(BASE) || port!=null) return;
                WebMessagePort[] channels=view.createWebMessageChannel();
                port=channels[0];
                port.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
                    @Override public void onMessage(WebMessagePort p,WebMessage msg){ command(msg.getData()); }
                });
                view.postWebMessage(new WebMessage("nmt-native",new WebMessagePort[]{channels[1]}),Uri.parse(ORIGIN));
                sendState();
            }
        });
        Reminder.plan(this,false);
        web.loadUrl(BASE+(bundle!=null ? "#resume" : "practice".equals(getIntent().getAction())?"#practice":
                "android.intent.action.APPLICATION_PREFERENCES".equals(getIntent().getAction())?"#settings":""));
        if(Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=PackageManager.PERMISSION_GRANTED &&
                !Reminder.prefs(this).getBoolean("asked",false)){
            Reminder.prefs(this).edit().putBoolean("asked",true).apply();
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},1);
        }
    }
    private void command(String message) {
        if(message==null) return;
        if(message.startsWith("sync:")){
            worker.execute(()->{
                String reply;
                try {
                    reply="progress:"+Progress.exchange(getFilesDir(),message.substring(5));
                    android.util.Log.i("NMT","Progress synchronized");
                }catch(Exception | LinkageError e){
                    android.util.Log.w("NMT","Sync deferred: "+e.getClass().getSimpleName());
                    reply="progress:offline";
                }
                final String data=reply;
                runOnUiThread(()->{if(port!=null)port.postMessage(new WebMessage(data));});
            });
            return;
        }
        SharedPreferences p=Reminder.prefs(this);
        if(message.equals("done")){
            p.edit().putString("done",Reminder.today()).apply();
            Reminder.plan(this,true);
        }else if(message.matches("0|15|30|60")){
            p.edit().putInt("minutes",Integer.parseInt(message)).apply();
            Reminder.plan(this,true);
        }else if(message.equals("settings")){
            startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName()));
        }else if(message.equals("test")) Reminder.show(this,true);
        sendState();
    }
    private void sendState(){
        if(port==null) return;
        NotificationManager nm=getSystemService(NotificationManager.class);
        NotificationChannel channel=nm.getNotificationChannel(Reminder.CHANNEL);
        boolean allowed=nm.areNotificationsEnabled() && channel!=null && channel.getImportance()!=NotificationManager.IMPORTANCE_NONE;
        SharedPreferences p=Reminder.prefs(this);
        port.postMessage(new WebMessage(p.getInt("minutes",30)+","+allowed+","+p.getString("done","")));
    }
    @Override public void onNewIntent(Intent i){
        super.onNewIntent(i);
        if("ua.env1ce.nmt.SYNC".equals(i.getAction()) && port!=null)
            web.evaluateJavascript("window.dispatchEvent(new Event('online'))",null);
        if("practice".equals(i.getAction())) web.evaluateJavascript("location.hash='practice'",null);
        if("android.intent.action.APPLICATION_PREFERENCES".equals(i.getAction())) web.evaluateJavascript("location.hash='settings'",null);
        if(Intent.ACTION_MAIN.equals(i.getAction()) && "android.intent.action.APPLICATION_PREFERENCES".equals(getIntent().getAction())) web.evaluateJavascript("location.hash='home'",null);
        setIntent(i);
    }
    @Override public void onBackPressed(){if(web.canGoBack()) web.goBack();else super.onBackPressed();}
    @Override protected void onPause(){web.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();web.onResume();sendState();}
    @Override protected void onDestroy(){if(port!=null)port.close();port=null;worker.shutdown();web.destroy();super.onDestroy();}
}
