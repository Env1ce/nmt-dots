package ua.env1ce.nmt;

import org.json.JSONObject;
import java.io.*;
import java.util.Iterator;

// Entries contain scores and Kyiv study dates only. No drafts, answer choices or device IDs.
public final class Progress {
    static void check(boolean ok) throws IOException {if(!ok)throw new IOException("Invalid progress");}
    static JSONObject empty() throws Exception {
        return new JSONObject().put("version",1).put("results",new JSONObject()).put("visits",new JSONObject());
    }
    static boolean merge(JSONObject dst,JSONObject src) throws Exception {
        check(src.getInt("version")==1 && dst.getInt("version")==1);
        boolean changed=false;
        JSONObject results=dst.getJSONObject("results"), other=src.getJSONObject("results");
        for(Iterator<String> it=other.keys();it.hasNext();){
            String id=it.next();
            check(id.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}-(history|math|uk|en)"));
            JSONObject value=other.getJSONObject(id), before=results.optJSONObject(id);
            int n=value.getInt("score"),count=value.getInt("total");
            long t=value.getLong("at");
            check(n>=0 && count>=3 && count<=20 && n<=count && t>=0 && t<10000000000000L);
            if(before==null || before.getLong("at")<t || (before.getLong("at")==t && before.getInt("score")<n)){
                results.put(id,new JSONObject().put("score",n).put("total",count).put("at",t));changed=true;
            }
        }
        JSONObject visits=dst.getJSONObject("visits");
        for(Iterator<String> it=src.getJSONObject("visits").keys();it.hasNext();){
            String d=it.next();
            check(d.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"));
            if(!visits.has(d)){visits.put(d,true);changed=true;}
        }
        return changed;
    }
    public static String exchange(File home,String local) throws Exception {
        JSONObject source=new JSONObject(local);
        for(int i=0;i<3;i++){
            try(SnapshotGit git=new SnapshotGit(home)){
                String remote=git.fetch();
                JSONObject merged=empty();
                if(remote!=null) merge(merged,new JSONObject(remote));
                boolean changed=merge(merged,source);
                String result=merged.toString();
                if(!changed && remote!=null || git.push(result))return result;
            }
        }
        throw new IOException("Concurrent update");
    }
    // The desktop launcher sends a single JSON line via stdin.
    public static void main(String[] args) throws Exception{
        File dir=new File(args[0]);
        SnapshotGit.provision(dir,new File(dir,"progress.pub"));
        if(args.length==1) {
            String data=new BufferedReader(new InputStreamReader(System.in,"UTF-8")).readLine();
            System.out.println(exchange(dir,data));
        }
    }
}
