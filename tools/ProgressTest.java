package ua.env1ce.nmt;
import org.json.JSONObject;
public class ProgressTest {
    public static void main(String[] args) throws Exception {
        String key="2026-12-27-history";
        JSONObject pc=Progress.empty(), phone=Progress.empty();
        pc.getJSONObject("results").put(key,new JSONObject().put("at",0).put("score",4).put("total",5));
        pc.getJSONObject("visits").put("2026-12-27",true);
        assert Progress.merge(phone,pc);
        assert !Progress.merge(phone,pc);
        assert phone.getJSONObject("visits").getBoolean("2026-12-27");
        phone.getJSONObject("results").put(key,new JSONObject().put("at",1).put("score",3).put("total",5));
        assert !Progress.merge(phone,pc);
        assert Progress.merge(pc,phone);
        assert pc.getJSONObject("results").getJSONObject(key).getInt("score")==3;
        System.out.println("OK: Java snapshot merge, retries and conflict resolution");
    }
}
