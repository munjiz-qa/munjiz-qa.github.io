package qa.mahdar;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.os.IBinder;
import android.os.PowerManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.concurrent.LinkedBlockingQueue;

/** After each recording: audio file, final video, screen reading, transcript, then the minutes. */
public class ProcessService extends Service {
    static final String CHANNEL = "ready";
    static final int NOTE_ID = 8;
    static final String EXTRA_ID = "id";
    static final String EXTRA_REDO = "redo"; // "", "stt", "summary"

    private static final LinkedBlockingQueue<String[]> queue = new LinkedBlockingQueue<>();
    private static volatile boolean working;
    private Thread worker;

    public static void enqueue(Context c, String id) { enqueue(c, id, ""); }

    public static void enqueue(Context c, String id, String redo) {
        Store.update(c, id, "status", "queued");
        Intent i = new Intent(c, ProcessService.class).putExtra(EXTRA_ID, id).putExtra(EXTRA_REDO, redo);
        c.startForegroundService(i);
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        T.init(this);
        RecorderService.createChannel(this);
        startForeground(NOTE_ID, progressNote(T.s("جارٍ إعداد المحضر…", "Preparing the minutes…"), 0),
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        if (intent != null && intent.getStringExtra(EXTRA_ID) != null)
            queue.add(new String[]{intent.getStringExtra(EXTRA_ID), intent.getStringExtra(EXTRA_REDO)});
        if (!working) {
            working = true;
            worker = new Thread(this::loop, "mahdar-process");
            worker.start();
        }
        return START_NOT_STICKY;
    }

    private void loop() {
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        PowerManager.WakeLock wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mahdar:process");
        wl.acquire(3 * 3600 * 1000L);
        try {
            String[] job;
            while ((job = queue.poll()) != null) {
                try {
                    process(job[0], job[1] == null ? "" : job[1]);
                } catch (Throwable t) {
                    Store.update(this, job[0], "status", "error");
                    Store.update(this, job[0], "error", String.valueOf(t.getMessage()));
                }
            }
        } finally {
            if (wl.isHeld()) wl.release();
            working = false;
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
        }
    }

    private void stage(String id, String text, int pct) {
        JSONObject m = Store.meta(this, id);
        if (m == null) return;
        try {
            m.put("status", "processing");
            m.put("stage", text);
            m.put("progress", pct);
        } catch (Exception ignored) { }
        Store.saveMeta(this, m);
        getSystemService(NotificationManager.class).notify(NOTE_ID, progressNote(text, pct));
    }

    void process(String id, String redo) throws Exception {
        File dir = Store.dir(this, id);
        JSONObject meta = Store.meta(this, id);
        if (meta == null) return;
        File wav = new File(dir, Store.WAV);
        String source = meta.optString("source", "");

        // 1) imported file -> working audio
        if (!source.isEmpty() && !wav.exists()) {
            File src = new File(dir, source);
            stage(id, T.s("قراءة الملف المستورد…", "Reading the imported file…"), 3);
            double d = MediaTools.decodeToWav(this, Uri.fromFile(src), wav,
                    s -> {});
            Store.update(this, id, "duration", d);
            if (MediaTools.hasVideo(this, Uri.fromFile(src))) Store.update(this, id, "video", source);
        }

        // 2) compact audio for listening and sharing
        File m4a = new File(dir, Store.M4A);
        if (!m4a.exists() && wav.exists() && wav.length() > Wav.HEADER + 3200) {
            stage(id, T.s("تجهيز ملف الصوت…", "Preparing the audio file…"), 8);
            try { MediaTools.encodeM4a(wav, m4a); } catch (Exception e) { //noinspection ResultOfMethodCallIgnored
                m4a.delete(); }
        }

        // 3) final screen video with sound
        File raw = new File(dir, Store.RAW_VIDEO);
        File video = new File(dir, Store.VIDEO);
        if (raw.exists() && !video.exists()) {
            stage(id, T.s("دمج فيديو الشاشة مع الصوت…", "Merging screen video and sound…"), 12);
            try {
                if (m4a.exists()) MediaTools.mux(raw, m4a, video);
                if (video.exists() && video.length() > 0) { //noinspection ResultOfMethodCallIgnored
                    raw.delete(); }
                else { //noinspection ResultOfMethodCallIgnored
                    raw.renameTo(video); }
            } catch (Exception e) {
                //noinspection ResultOfMethodCallIgnored
                video.delete();
                //noinspection ResultOfMethodCallIgnored
                raw.renameTo(video);
            }
            if (video.exists()) Store.update(this, id, "video", Store.VIDEO);
        }

        // 4) read the screen
        meta = Store.meta(this, id);
        String vname = meta.optString("video", "");
        File ocrFile = new File(dir, Store.OCR);
        if (!vname.isEmpty() && !ocrFile.exists() && Store.flag(this, "ocr", true)) {
            int every = 15;
            try { every = Integer.parseInt(Store.get(this, "ocr_every")); } catch (Exception ignored) { }
            stage(id, T.s("قراءة محتوى الشاشة…", "Reading the screen…"), 18);
            try {
                JSONArray ocr = Ocr.scan(this, new File(dir, vname), Math.max(5, every),
                        (d, t) -> stage(id, T.s("قراءة محتوى الشاشة ", "Reading the screen ") + d + "/" + t, 18 + 22 * d / Math.max(1, t)));
                Store.write(ocrFile, ocr.toString());
            } catch (Throwable e) {
                Store.write(ocrFile, "[]");
                Store.update(this, id, "ocr_error", String.valueOf(e.getMessage()));
            }
        }
        JSONArray ocr = Store.jsonArray(ocrFile);

        // 5) speech to text with per-sentence timing
        File trFile = new File(dir, Store.TRANSCRIPT);
        String sttError = "";
        if ((!trFile.exists() || "stt".equals(redo)) && wav.exists()) {
            stage(id, T.s("تحويل الكلام إلى نص…", "Turning speech into text…"), 42);
            try {
                JSONArray tr = Transcriber.run(this, wav, (d, t) ->
                        stage(id, T.s("تحويل الكلام إلى نص ", "Turning speech into text ") + d + "/" + t, 42 + 40 * d / Math.max(1, t)));
                Store.write(trFile, tr.toString());
                Store.update(this, id, "stt_error", "");
            } catch (Exception e) {
                sttError = String.valueOf(e.getMessage());
                Store.update(this, id, "stt_error", sttError);
            }
        }
        JSONArray tr = Store.jsonArray(trFile);

        // 6) minutes
        stage(id, T.s("كتابة الملخص والمهام…", "Writing summary and tasks…"), 86);
        meta = Store.meta(this, id);
        JSONObject summary;
        try {
            summary = Summarizer.run(this, tr, ocr, meta.optString("title"));
            Store.update(this, id, "summary_error", "");
        } catch (Exception e) {
            summary = Summarizer.local(tr, ocr, Summarizer.isArabic(Summarizer.transcriptText(tr)));
            Store.update(this, id, "summary_error", String.valueOf(e.getMessage()));
        }
        summary.put("created", System.currentTimeMillis());
        Store.write(new File(dir, Store.SUMMARY), summary.toString());
        meta = Store.meta(this, id);
        String aiTitle = summary.optString("title", "").trim();
        if (!aiTitle.isEmpty() && !meta.optBoolean("title_edited")) meta.put("title", aiTitle);
        meta.put("status", tr.length() == 0 && !sttError.isEmpty() ? "needs_stt" : "ready");
        meta.put("stage", "");
        meta.put("progress", 100);
        meta.put("sentences", tr.length());
        Store.saveMeta(this, meta);
        notifyReady(id, meta.optString("title"), summary.optString("overview"));
    }

    private Notification progressNote(String text, int pct) {
        return new Notification.Builder(this, RecorderService.CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(T.s("مسجل الهاتف", "Phone Recorder"))
                .setContentText(text)
                .setProgress(100, pct, pct == 0)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setColor(0xFF0B6E69)
                .build();
    }

    private void notifyReady(String id, String title, String overview) {
        Intent open = new Intent(this, SessionActivity.class).putExtra("id", id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(this, id.hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(T.s("المحضر جاهز: ", "Minutes ready: ") + title)
                .setContentText(overview)
                .setStyle(new Notification.BigTextStyle().bigText(overview))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setColor(0xFF0B6E69)
                .build();
        getSystemService(NotificationManager.class).notify(id.hashCode(), n);
    }
}
