package qa.mahdar;

import android.content.Context;
import android.content.Intent;
import android.media.AudioFormat;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Speech to text with a timestamp for every sentence. Cloud (Whisper-compatible) or on-device. */
public final class Transcriber {
    private Transcriber() {}

    public interface Progress { void on(int done, int total); }

    public static boolean cloudReady(Context c) {
        return !Store.sttKey(c).isEmpty();
    }

    /** Returns [{s, e, t}] */
    public static JSONArray run(Context c, File wav, Progress p) throws Exception {
        if (cloudReady(c)) return cloud(c, wav, p);
        if (android.os.Build.VERSION.SDK_INT >= 33) return onDevice(c, wav, p);
        throw new Exception(T.s("أضف مفتاح خدمة التفريغ من الإعدادات (مجاني من Groq) لتحويل الصوت إلى نص.",
                "Add a transcription key in Settings (free from Groq) to turn speech into text."));
    }

    static JSONArray cloud(Context c, File wav, Progress p) throws Exception {
        List<Wav.Chunk> chunks = Wav.plan(wav, 300);
        JSONArray out = new JSONArray();
        String base = Store.get(c, "stt_base").replaceAll("/+$", "");
        String model = Store.get(c, "stt_model");
        String lang = Store.get(c, "stt_lang");
        Map<String, String> headers = new HashMap<>();
        headers.put("Authorization", "Bearer " + Store.sttKey(c));
        File tmp = new File(c.getCacheDir(), "chunk.wav");
        String context = "";
        for (int i = 0; i < chunks.size(); i++) {
            if (p != null) p.on(i, chunks.size());
            Wav.Chunk ch = chunks.get(i);
            short[] pcm = Wav.read(wav, ch.start, ch.length);
            if (Wav.rms(pcm, pcm.length) < 25) continue; // silence: nothing to send
            Wav.writeFile(tmp, pcm);
            Map<String, String> fields = new LinkedHashMap<>();
            fields.put("model", model);
            fields.put("response_format", "verbose_json");
            fields.put("timestamp_granularities[]", "segment");
            fields.put("temperature", "0");
            if (!"auto".equals(lang) && !lang.isEmpty()) fields.put("language", lang);
            if (!context.isEmpty()) fields.put("prompt", context);
            JSONObject r = Http.postMultipart(base + "/audio/transcriptions", headers, fields, "file", tmp, "audio/wav");
            double off = ch.startSec();
            JSONArray segs = r.optJSONArray("segments");
            StringBuilder all = new StringBuilder();
            if (segs != null && segs.length() > 0) {
                for (int k = 0; k < segs.length(); k++) {
                    JSONObject s = segs.getJSONObject(k);
                    String text = s.optString("text").trim();
                    if (text.isEmpty() || isHallucination(text, s)) continue;
                    out.put(seg(off + s.optDouble("start"), off + s.optDouble("end"), text));
                    all.append(text).append(' ');
                }
            } else {
                String text = r.optString("text").trim();
                if (!text.isEmpty()) {
                    spread(out, text, off, off + ch.length / (double) Wav.RATE);
                    all.append(text);
                }
            }
            String a = all.toString().trim();
            context = a.length() > 200 ? a.substring(a.length() - 200) : a;
        }
        //noinspection ResultOfMethodCallIgnored
        tmp.delete();
        if (p != null) p.on(chunks.size(), chunks.size());
        return out;
    }

    /** Whisper sometimes "hears" stock phrases in silence; drop those. */
    static boolean isHallucination(String text, JSONObject s) {
        double noSpeech = s.optDouble("no_speech_prob", 0);
        if (noSpeech > 0.8 && s.optDouble("avg_logprob", 0) < -0.8) return true;
        String t = text.replaceAll("[\\s.!؟?،,]", "");
        String[] stock = {"اشتركوافيالقناة", "ترجمةنانسيقنقر", "شكرالكمعلىالمشاهدة", "Thanksforwatching", "Subscribe"};
        for (String x : stock) if (t.equalsIgnoreCase(x)) return true;
        return false;
    }

    static JSONObject seg(double s, double e, String t) throws Exception {
        JSONObject o = new JSONObject();
        o.put("s", Math.round(s * 100) / 100.0);
        o.put("e", Math.round(e * 100) / 100.0);
        o.put("t", t);
        return o;
    }

    /** Splits a block of text into sentences and spreads them over [from, to] by length. */
    static void spread(JSONArray out, String text, double from, double to) throws Exception {
        String[] parts = text.split("(?<=[.!?؟。])\\s+");
        int total = 0;
        for (String s : parts) total += s.length();
        double at = from;
        for (String s : parts) {
            if (s.trim().isEmpty()) continue;
            double d = (to - from) * s.length() / Math.max(1, total);
            out.put(seg(at, at + d, s.trim()));
            at += d;
        }
    }

    // ---------------- on-device (Android 13+) ----------------

    static JSONArray onDevice(Context c, File wav, Progress p) throws Exception {
        List<Wav.Chunk> chunks = Wav.plan(wav, 25);
        JSONArray out = new JSONArray();
        String lang = Store.get(c, "stt_lang");
        String tag = "en".equals(lang) ? "en-US" : "ar-SA";
        int failures = 0;
        String lastError = "";
        for (int i = 0; i < chunks.size(); i++) {
            if (p != null) p.on(i, chunks.size());
            Wav.Chunk ch = chunks.get(i);
            short[] pcm = Wav.read(wav, ch.start, ch.length);
            if (Wav.rms(pcm, pcm.length) < 25) continue;
            try {
                String text = recognize(c, pcm, tag);
                if (!text.isEmpty()) spread(out, text, ch.startSec(), ch.startSec() + ch.length / (double) Wav.RATE);
            } catch (Exception e) {
                failures++;
                lastError = e.getMessage();
                if (failures >= 2 && out.length() == 0) break;
            }
        }
        if (out.length() == 0 && failures > 0)
            throw new Exception(T.s("التفريغ على الجهاز غير متاح في هذا الهاتف (", "On-device recognition is unavailable on this phone (")
                    + lastError + T.s("). أضف مفتاح خدمة التفريغ من الإعدادات.", "). Add a transcription key in Settings."));
        return out;
    }

    static String recognize(Context c, short[] pcm, String tag) throws Exception {
        ParcelFileDescriptor[] pipe = ParcelFileDescriptor.createPipe();
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>("");
        AtomicReference<String> error = new AtomicReference<>(null);
        Handler main = new Handler(Looper.getMainLooper());
        AtomicReference<SpeechRecognizer> ref = new AtomicReference<>();
        main.post(() -> {
            try {
                SpeechRecognizer sr = SpeechRecognizer.isOnDeviceRecognitionAvailable(c)
                        ? SpeechRecognizer.createOnDeviceSpeechRecognizer(c)
                        : SpeechRecognizer.createSpeechRecognizer(c);
                ref.set(sr);
                sr.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) { }
                    @Override public void onBeginningOfSpeech() { }
                    @Override public void onRmsChanged(float rmsdB) { }
                    @Override public void onBufferReceived(byte[] buffer) { }
                    @Override public void onEndOfSpeech() { }
                    @Override public void onError(int e) {
                        if (e != SpeechRecognizer.ERROR_NO_MATCH && e != SpeechRecognizer.ERROR_SPEECH_TIMEOUT) error.set("code " + e);
                        done.countDown();
                    }
                    @Override public void onResults(Bundle b) {
                        ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (r != null && !r.isEmpty()) result.set(r.get(0));
                        done.countDown();
                    }
                    @Override public void onPartialResults(Bundle b) { }
                    @Override public void onEvent(int t, Bundle b) { }
                });
                Intent it = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                it.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                it.putExtra(RecognizerIntent.EXTRA_LANGUAGE, tag);
                it.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pipe[0]);
                it.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
                it.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
                it.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, Wav.RATE);
                it.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                sr.startListening(it);
            } catch (Exception e) {
                error.set(e.getMessage());
                done.countDown();
            }
        });
        Thread writer = new Thread(() -> {
            try (OutputStream o = new FileOutputStream(pipe[1].getFileDescriptor())) {
                ByteBuffer b = ByteBuffer.allocate(pcm.length * 2).order(ByteOrder.LITTLE_ENDIAN);
                for (short s : pcm) b.putShort(s);
                o.write(b.array());
            } catch (IOException ignored) {
            } finally {
                try { pipe[1].close(); } catch (IOException ignored) { }
            }
        });
        writer.start();
        boolean finished = done.await(90, TimeUnit.SECONDS);
        main.post(() -> { SpeechRecognizer sr = ref.get(); if (sr != null) sr.destroy(); });
        try { pipe[0].close(); } catch (IOException ignored) { }
        if (!finished) throw new Exception("timeout");
        if (error.get() != null) throw new Exception(error.get());
        return result.get().trim();
    }
}
