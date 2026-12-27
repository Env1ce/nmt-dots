package ua.env1ce.nmt;

import java.time.ZonedDateTime;
import java.time.ZoneId;

final class Plan {
    static final ZoneId ZONE = ZoneId.of("Europe/Kiev"); // IANA alias for older Android versions
    static boolean active(ZonedDateTime now, String completed) {
        return now.getHour() >= 9 && now.getHour() < 22 && !now.toLocalDate().toString().equals(completed);
    }
    static ZonedDateTime next(ZonedDateTime now, String completed, int minutes) {
        ZonedDateTime morning = now.withHour(9).withMinute(0).withSecond(0).withNano(0);
        if (now.toLocalDate().toString().equals(completed) || now.getHour() >= 22) return morning.plusDays(1);
        if (now.isBefore(morning)) return morning;
        ZonedDateTime next = now.plusMinutes(minutes);
        return next.getHour() >= 22 ? morning.plusDays(1) : next;
    }
}
