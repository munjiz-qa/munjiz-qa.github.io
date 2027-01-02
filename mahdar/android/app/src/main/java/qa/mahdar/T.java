package qa.mahdar;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Bilingual text helper: Arabic first, English when the app runs in English. */
public final class T {
    private T() {}

    private static volatile String lang;

    /** Call from every activity/service: follows the per-app language chosen in system settings. */
    public static void init(android.content.Context c) {
        String pref = c.getSharedPreferences("mahdar", android.content.Context.MODE_PRIVATE).getString("ui_lang", "");
        if (!pref.isEmpty()) { lang = pref; return; }
        try {
            if (android.os.Build.VERSION.SDK_INT >= 33) {
                android.app.LocaleManager lm = c.getSystemService(android.app.LocaleManager.class);
                android.os.LocaleList l = lm.getApplicationLocales();
                if (!l.isEmpty()) { lang = l.get(0).getLanguage(); return; }
            }
        } catch (Exception ignored) { }
        lang = "ar"; // Arabic first
    }

    public static boolean ar() {
        String l = lang != null ? lang : Locale.getDefault().getLanguage();
        return !"en".equals(l);
    }

    public static String s(String arabic, String english) {
        return ar() ? arabic : english;
    }

    /** Timestamp as mm:ss or h:mm:ss (latin digits for consistency everywhere). */
    public static String time(double seconds) {
        long t = Math.max(0, Math.round(Math.floor(seconds)));
        long h = t / 3600, m = (t % 3600) / 60, s = t % 60;
        if (h > 0) return String.format(Locale.US, "%d:%02d:%02d", h, m, s);
        return String.format(Locale.US, "%02d:%02d", m, s);
    }

    /** SRT timestamp 00:00:00,000 */
    public static String srt(double seconds) {
        long ms = Math.max(0, Math.round(seconds * 1000));
        return String.format(Locale.US, "%02d:%02d:%02d,%03d", ms / 3600000, (ms / 60000) % 60, (ms / 1000) % 60, ms % 1000);
    }

    /** Unified date format: 2026-12-17 09:30 */
    public static String date(long millis) {
        return new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(new Date(millis));
    }

    public static String duration(double seconds) {
        long t = Math.round(seconds);
        long h = t / 3600, m = (t % 3600) / 60, s = t % 60;
        if (h > 0) return String.format(Locale.US, ar() ? "%d س %d د" : "%dh %dm", h, m);
        if (m > 0) return String.format(Locale.US, ar() ? "%d د %d ث" : "%dm %ds", m, s);
        return String.format(Locale.US, ar() ? "%d ث" : "%ds", s);
    }

    public static String size(long bytes) {
        if (bytes > 1024L * 1024 * 1024) return String.format(Locale.US, "%.1f GB", bytes / 1073741824.0);
        if (bytes > 1024L * 1024) return String.format(Locale.US, "%.1f MB", bytes / 1048576.0);
        return String.format(Locale.US, "%d KB", Math.max(1, bytes / 1024));
    }
}
