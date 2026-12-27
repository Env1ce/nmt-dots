package ua.env1ce.nmt;

import android.app.*;
import android.content.*;
import java.time.ZonedDateTime;

public final class Reminder extends BroadcastReceiver {
    static final String CHANNEL="daily", TICK="ua.env1ce.nmt.TICK";
    static final int ID=43;
    static SharedPreferences prefs(Context c){ return c.getSharedPreferences("plan",Context.MODE_PRIVATE); }
    static String today(){return ZonedDateTime.now(Plan.ZONE).toLocalDate().toString();}
    static void plan(Context c, boolean reset) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Час для НМТ", NotificationManager.IMPORTANCE_DEFAULT));
        AlarmManager alarms=c.getSystemService(AlarmManager.class);
        SharedPreferences prefs=prefs(c);
        int minutes=prefs.getInt("minutes",30);
        PendingIntent alarm=PendingIntent.getBroadcast(c,ID,new Intent(c,Reminder.class).setAction(TICK),PendingIntent.FLAG_IMMUTABLE);
        ZonedDateTime now=ZonedDateTime.now(Plan.ZONE);
        String done=prefs.getString("done","");
        if(minutes==0 || !Plan.active(now,done)) nm.cancel(ID);
        if(minutes==0) {
            alarms.cancel(alarm);
            prefs.edit().remove("next").apply();
            return;
        }
        long next=prefs.getLong("next",0);
        if(reset || next<=System.currentTimeMillis()) {
            next=Plan.next(now,done,minutes).toInstant().toEpochMilli();
            prefs.edit().putLong("next",next).apply();
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,alarm);
    }
    static void show(Context c, boolean test){
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        if(!nm.areNotificationsEnabled()) return;
        Intent open=new Intent(c,Study.class).setAction("practice");
        PendingIntent action=PendingIntent.getActivity(c,ID,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        String[] messages={"Спробуй одне питання. Якщо застрягнеш, є підказка.","Що сьогодні обираєш? Математику чи історію?","Один тест — і на сьогодні я замовкаю.","Відкрий урок і перевір першу здогадку."};
        String text=test?"Сповіщення працюють. Після тесту буде тиша до завтра.":messages[(int)(System.currentTimeMillis()/60000 % messages.length)];
        Notification n=new Notification.Builder(c,CHANNEL)
            .setContentTitle(test?"Мій НМТ · перевірка":"Час для одного уроку")
            .setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text))
            .setSmallIcon(R.drawable.book).setColor(0xff087758).setAutoCancel(true)
            .setTimeoutAfter(test?60000L:prefs(c).getInt("minutes",30)*60000L)
            .setContentIntent(action).build();
        nm.notify(ID,n);
    }
    @Override public void onReceive(Context c,Intent i){
        SharedPreferences p=prefs(c);
        plan(c,true);
        if(!TICK.equals(i.getAction()) || p.getInt("minutes",30)==0 ||
            !Plan.active(ZonedDateTime.now(Plan.ZONE),p.getString("done",""))) return;
        // Check for a desktop completion even if the user has not opened the phone app.
        PendingResult result=goAsync();
        new Thread(()->{
            try {
                java.util.concurrent.FutureTask<Boolean> read=new java.util.concurrent.FutureTask<>(()->{
                    try(SnapshotGit git=new SnapshotGit(c.getFilesDir())){
                        String json=git.fetch();
                        return json!=null && new org.json.JSONObject(json).getJSONObject("visits").has(today());
                    }
                });
                new Thread(read).start();
                try {
                    if(read.get(7,java.util.concurrent.TimeUnit.SECONDS)){
                        p.edit().putString("done",today()).apply();
                        plan(c,true);
                    }
                } catch(Exception unavailable){read.cancel(true);}
                if(p.getInt("minutes",30)>0 && Plan.active(ZonedDateTime.now(Plan.ZONE),p.getString("done",""))) show(c,false);
            } finally {result.finish();}
        }).start();
    }
}
