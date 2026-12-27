package ua.env1ce.nmt;

import java.time.ZonedDateTime;

public class PlanTest {
    public static void main(String[] args){
        ZonedDateTime morning=ZonedDateTime.of(2026,12,28,9,0,0,0,Plan.ZONE);
        String today=morning.toLocalDate().toString();
        assert Plan.next(morning.minusHours(2),"",30).equals(morning);
        assert Plan.next(morning,"",30).equals(morning.plusMinutes(30));
        assert Plan.next(morning,"",15).equals(morning.plusMinutes(15));
        assert Plan.next(morning.plusHours(12).plusMinutes(50),"",30).equals(morning.plusDays(1));
        assert Plan.next(morning,today,30).equals(morning.plusDays(1));
        assert !Plan.active(morning,today);
        assert !Plan.active(morning.minusMinutes(1),"");
        assert !Plan.active(morning.plusHours(13),"");
        assert Plan.active(morning.plusDays(1),today);
        System.out.println("OK: quiet hours, next day, intervals and stopping after one test");
    }
}
