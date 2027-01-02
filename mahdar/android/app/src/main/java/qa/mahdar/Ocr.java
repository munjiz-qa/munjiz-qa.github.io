package qa.mahdar;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.media.MediaMetadataRetriever;

import com.googlecode.tesseract.android.TessBaseAPI;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/** Reads what was on the screen (slides, chat, names) from frames of the recorded video. On-device. */
public final class Ocr {
    private Ocr() {}

    public interface Progress { void on(int done, int total); }

    static File prepareData(Context c) throws Exception {
        File base = new File(c.getFilesDir(), "tess");
        File td = new File(base, "tessdata");
        //noinspection ResultOfMethodCallIgnored
        td.mkdirs();
        for (String lang : new String[]{"ara", "eng"}) {
            File f = new File(td, lang + ".traineddata");
            if (f.exists() && f.length() > 1000) continue;
            try (InputStream in = c.getAssets().open("tessdata/" + lang + ".traineddata");
                 OutputStream o = new FileOutputStream(f)) {
                byte[] b = new byte[65536];
                int n;
                while ((n = in.read(b)) > 0) o.write(b, 0, n);
            }
        }
        return base;
    }

    /** Returns [{t, text, fresh:[lines first seen here]}] */
    public static JSONArray scan(Context c, File video, int everySec, Progress p) throws Exception {
        JSONArray out = new JSONArray();
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        r.setDataSource(video.getAbsolutePath());
        long durMs = 0;
        try { durMs = Long.parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)); } catch (Exception ignored) { }
        if (durMs <= 0) { r.release(); return out; }
        File base = prepareData(c);
        TessBaseAPI tess = new TessBaseAPI();
        if (!tess.init(base.getAbsolutePath(), "ara+eng")) {
            r.release();
            throw new Exception("OCR init failed");
        }
        tess.setPageSegMode(TessBaseAPI.PageSegMode.PSM_AUTO);
        Set<String> seen = new HashSet<>();
        long[] last = null;
        int total = (int) (durMs / 1000 / everySec) + 1;
        int i = 0;
        try {
            for (long t = Math.min(2000, durMs / 2); t < durMs; t += everySec * 1000L, i++) {
                if (p != null) p.on(i, total);
                Bitmap frame = r.getScaledFrameAtTime(t * 1000, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 1600, 1600);
                if (frame == null) continue;
                long[] sig = signature(frame);
                if (last != null && distance(sig, last) < 6) { frame.recycle(); continue; } // same screen as before
                last = sig;
                Bitmap g = prepare(frame);
                frame.recycle();
                tess.setImage(g);
                String text = clean(tess.getUTF8Text());
                g.recycle();
                if (text.isEmpty()) continue;
                JSONArray fresh = new JSONArray();
                for (String line : text.split("\n")) {
                    String key = normalize(line);
                    if (key.length() < 3 || seen.contains(key)) continue;
                    seen.add(key);
                    fresh.put(line.trim());
                }
                if (fresh.length() == 0) continue;
                JSONObject o = new JSONObject();
                o.put("t", t / 1000.0);
                o.put("text", text);
                o.put("fresh", fresh);
                out.put(o);
            }
        } finally {
            tess.recycle();
            r.release();
        }
        return out;
    }

    /** Grayscale + contrast, upscaled when small, so small chat text is legible to the engine. */
    static Bitmap prepare(Bitmap src) {
        float scale = src.getWidth() < 1200 ? 1200f / src.getWidth() : 1f;
        int w = Math.round(src.getWidth() * scale), h = Math.round(src.getHeight() * scale);
        Bitmap out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(out);
        ColorMatrix cm = new ColorMatrix();
        cm.setSaturation(0);
        ColorMatrix contrast = new ColorMatrix(new float[]{
                1.4f, 0, 0, 0, -40,
                0, 1.4f, 0, 0, -40,
                0, 0, 1.4f, 0, -40,
                0, 0, 0, 1, 0});
        cm.postConcat(contrast);
        Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
        paint.setColorFilter(new ColorMatrixColorFilter(cm));
        cv.scale(scale, scale);
        cv.drawBitmap(src, 0, 0, paint);
        return out;
    }

    /** 8x8 average hash, 64 bits split in one long. */
    static long[] signature(Bitmap b) {
        Bitmap s = Bitmap.createScaledBitmap(b, 16, 16, true);
        int[] px = new int[256];
        s.getPixels(px, 0, 16, 0, 0, 16, 16);
        s.recycle();
        int[] g = new int[256];
        long sum = 0;
        for (int i = 0; i < 256; i++) {
            int c = px[i];
            g[i] = ((c >> 16 & 255) * 3 + (c >> 8 & 255) * 6 + (c & 255)) / 10;
            sum += g[i];
        }
        long avg = sum / 256;
        long[] bits = new long[4];
        for (int i = 0; i < 256; i++) if (g[i] > avg) bits[i / 64] |= 1L << (i % 64);
        return bits;
    }

    static int distance(long[] a, long[] b) {
        int d = 0;
        for (int i = 0; i < a.length; i++) d += Long.bitCount(a[i] ^ b[i]);
        return d;
    }

    static String clean(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder();
        for (String line : s.split("\n")) {
            String l = line.trim().replaceAll("\\s+", " ");
            int letters = 0;
            for (int i = 0; i < l.length(); i++) if (Character.isLetterOrDigit(l.charAt(i))) letters++;
            if (l.length() < 2 || letters < Math.max(2, l.length() / 2)) continue; // drop noise lines
            sb.append(l).append('\n');
        }
        return sb.toString().trim();
    }

    static String normalize(String s) {
        return s.toLowerCase().replaceAll("[^\\p{L}\\p{N}]", "");
    }

    /** Candidate participant names: short letter-only lines that appear on screen more than once. */
    public static JSONArray names(JSONArray ocr) {
        Map<String, Integer> count = new LinkedHashMap<>();
        Map<String, String> display = new LinkedHashMap<>();
        for (int i = 0; i < ocr.length(); i++) {
            String text = ocr.optJSONObject(i).optString("text");
            Set<String> inFrame = new HashSet<>();
            for (String line : text.split("\n")) {
                String l = line.trim();
                String[] words = l.split(" ");
                if (words.length < 2 || words.length > 4 || l.length() > 32) continue;
                if (!l.matches("[\\p{L} .'-]+")) continue;
                String k = normalize(l);
                if (inFrame.add(k)) {
                    count.put(k, count.getOrDefault(k, 0) + 1);
                    display.putIfAbsent(k, l);
                }
            }
        }
        JSONArray out = new JSONArray();
        for (Map.Entry<String, Integer> e : count.entrySet())
            if (e.getValue() >= 2 && out.length() < 30) out.put(display.get(e.getKey()));
        return out;
    }
}
