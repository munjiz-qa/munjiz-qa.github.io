package qa.mahdar;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Sessions on disk (one folder each) and the app settings. */
public final class Store {
    private Store() {}

    public static final String META = "meta.json";
    public static final String WAV = "audio.wav";
    public static final String M4A = "audio.m4a";
    public static final String RAW_VIDEO = "video_raw.mp4";
    public static final String VIDEO = "video.mp4";
    public static final String TRANSCRIPT = "transcript.json";
    public static final String OCR = "ocr.json";
    public static final String SUMMARY = "summary.json";

    public static File root(Context c) {
        File f = new File(c.getFilesDir(), "sessions");
        //noinspection ResultOfMethodCallIgnored
        f.mkdirs();
        return f;
    }

    public static File dir(Context c, String id) {
        File f = new File(root(c), id);
        //noinspection ResultOfMethodCallIgnored
        f.mkdirs();
        return f;
    }

    public static String newId() {
        return new java.text.SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(new java.util.Date())
                + "-" + Integer.toHexString((int) (Math.random() * 0xfff));
    }

    public static JSONObject create(Context c, String mode, String title) {
        String id = newId();
        JSONObject m = new JSONObject();
        try {
            m.put("id", id);
            m.put("mode", mode);
            m.put("title", title);
            m.put("created", System.currentTimeMillis());
            m.put("status", "recording");
            m.put("duration", 0);
        } catch (JSONException ignored) { }
        saveMeta(c, m);
        return m;
    }

    public static JSONObject meta(Context c, String id) {
        try {
            return new JSONObject(read(new File(dir(c, id), META)));
        } catch (Exception e) {
            return null;
        }
    }

    public static synchronized void saveMeta(Context c, JSONObject m) {
        write(new File(dir(c, m.optString("id")), META), m.toString());
    }

    public static synchronized void update(Context c, String id, String key, Object value) {
        JSONObject m = meta(c, id);
        if (m == null) return;
        try { m.put(key, value); } catch (JSONException ignored) { }
        saveMeta(c, m);
    }

    public static List<JSONObject> list(Context c) {
        List<JSONObject> out = new ArrayList<>();
        File[] dirs = root(c).listFiles();
        if (dirs != null) for (File d : dirs) {
            JSONObject m = meta(c, d.getName());
            if (m != null) out.add(m);
        }
        Collections.sort(out, (a, b) -> Long.compare(b.optLong("created"), a.optLong("created")));
        return out;
    }

    public static void delete(Context c, String id) {
        File d = new File(root(c), id);
        File[] fs = d.listFiles();
        if (fs != null) for (File f : fs) //noinspection ResultOfMethodCallIgnored
            f.delete();
        //noinspection ResultOfMethodCallIgnored
        d.delete();
    }

    public static JSONArray jsonArray(File f) {
        try { return new JSONArray(read(f)); } catch (Exception e) { return new JSONArray(); }
    }

    public static JSONObject jsonObject(File f) {
        try { return new JSONObject(read(f)); } catch (Exception e) { return null; }
    }

    public static String read(File f) throws IOException {
        try (InputStream in = new FileInputStream(f)) {
            return new String(readAll(in), StandardCharsets.UTF_8);
        }
    }

    public static byte[] readAll(InputStream in) throws IOException {
        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        return bo.toByteArray();
    }

    public static void write(File f, String s) {
        File tmp = new File(f.getPath() + ".tmp");
        try (OutputStream o = new FileOutputStream(tmp)) {
            o.write(s.getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            return;
        }
        //noinspection ResultOfMethodCallIgnored
        tmp.renameTo(f);
    }

    // ---------------- settings ----------------

    public static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("mahdar", Context.MODE_PRIVATE);
    }

    public static String get(Context c, String key) {
        return prefs(c).getString(key, def(key));
    }

    public static boolean flag(Context c, String key, boolean def) {
        return prefs(c).getBoolean(key, def);
    }

    public static void setFlag(Context c, String key, boolean v) {
        prefs(c).edit().putBoolean(key, v).apply();
    }

    public static void put(Context c, String key, String v) {
        prefs(c).edit().putString(key, v).apply();
    }

    public static String def(String key) {
        switch (key) {
            case "stt_base": return "https://api.groq.com/openai/v1";
            case "stt_model": return "whisper-large-v3";
            case "stt_lang": return "auto";
            case "llm_provider": return "openai";
            case "llm_base": return "https://api.groq.com/openai/v1";
            case "llm_model": return "openai/gpt-oss-120b";
            case "anthropic_model": return "claude-sonnet-5-5";
            case "audio_source": return "auto";
            case "video_quality": return "720";
            case "ocr_every": return "15";
            case "summary_lang": return "auto";
            default: return "";
        }
    }

    public static String sttKey(Context c) { return get(c, "stt_key").trim(); }

    public static String llmKey(Context c) {
        String k = get(c, "llm_key").trim();
        if (k.isEmpty() && "openai".equals(get(c, "llm_provider"))
                && get(c, "llm_base").equals(get(c, "stt_base"))) k = sttKey(c);
        return k;
    }

    // ---- user state kept apart from meta.json, so background processing never overwrites it
    private static SharedPreferences user(Context c) { return c.getSharedPreferences("mahdar_user", Context.MODE_PRIVATE); }

    public static boolean fav(Context c, String id) { return user(c).getBoolean("fav_" + id, false); }

    public static void setFav(Context c, String id, boolean v) { user(c).edit().putBoolean("fav_" + id, v).apply(); }

    public static java.util.Set<Integer> done(Context c, String id) {
        java.util.Set<Integer> out = new java.util.HashSet<>();
        for (String x : user(c).getString("done_" + id, "").split(","))
            if (!x.isEmpty()) try { out.add(Integer.parseInt(x)); } catch (NumberFormatException ignored) { }
        return out;
    }

    public static void setDone(Context c, String id, int index, boolean v) {
        java.util.Set<Integer> s = done(c, id);
        if (v) s.add(index); else s.remove(index);
        StringBuilder b = new StringBuilder();
        for (Integer x : s) b.append(b.length() == 0 ? "" : ",").append(x);
        user(c).edit().putString("done_" + id, b.toString()).apply();
    }

    /** Changes whenever favourites or task states change, for cheap UI refresh checks. */
    public static int userVersion(Context c) { return user(c).getAll().hashCode(); }

    public static long usedBytes(Context c) { return size(root(c)); }

    private static long size(File f) {
        if (f.isFile()) return f.length();
        long t = 0;
        File[] k = f.listFiles();
        if (k != null) for (File x : k) t += size(x);
        return t;
    }
}
