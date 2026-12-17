package qa.mahdar;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioPlaybackCaptureConfiguration;
import android.media.AudioRecord;
import android.media.AudioRecordingConfiguration;
import android.media.MediaRecorder;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.view.WindowManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;

/**
 * Records the screen (MediaRecorder, video only) and the sound (system playback capture mixed with
 * the microphone) into a 16 kHz WAV. When an app blocks its sound from capture, or the system mutes
 * the microphone, the other source keeps the recording alive and the notification says so.
 */
public class RecorderService extends Service {
    public static final String ACTION_START = "qa.mahdar.START";
    public static final String ACTION_STOP = "qa.mahdar.STOP";
    public static final String ACTION_PAUSE = "qa.mahdar.PAUSE";
    public static final String ACTION_MARK = "qa.mahdar.MARK";
    public static final String EXTRA_MODE = "mode";
    public static final String EXTRA_CODE = "code";
    public static final String EXTRA_DATA = "data";
    public static final String EXTRA_TITLE = "title";

    static final String CHANNEL = "recording";
    static final int NOTE_ID = 7;
    static final int IN_RATE = 48000;
    static final int FRAME = 960; // 20 ms at 48 kHz

    // Live state read by the home screen.
    public static volatile boolean running;
    public static volatile boolean paused;
    public static volatile String sessionId;
    public static volatile String mode;
    public static volatile double seconds;
    public static volatile float levelSystem, levelMic;
    public static volatile String warning = "";
    public static volatile String sources = "";

    private MediaProjection projection;
    private VirtualDisplay display;
    private MediaRecorder recorder;
    private AudioRecord mic, system;
    private Wav.Writer wav;
    private Thread audioThread;
    private volatile boolean stopRequested;
    private PowerManager.WakeLock wake;
    private final Handler main = new Handler(Looper.getMainLooper());
    private long startedAt;
    private boolean finished;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        T.init(this);
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            finish();
            return START_NOT_STICKY;
        }
        if (ACTION_PAUSE.equals(action)) {
            togglePause();
            return START_NOT_STICKY;
        }
        if (ACTION_MARK.equals(action)) {
            mark(this);
            return START_NOT_STICKY;
        }
        if (ACTION_START.equals(action) && !running) {
            start(intent);
        }
        return START_NOT_STICKY;
    }

    /** Bookmarks the current moment of the running recording. */
    static synchronized boolean mark(android.content.Context c) {
        String sid = sessionId;
        if (!running || sid == null) return false;
        try {
            JSONObject m = Store.meta(c, sid);
            if (m == null) return false;
            JSONArray marks = m.optJSONArray("marks");
            if (marks == null) marks = new JSONArray();
            marks.put(new JSONObject().put("t", Math.round(seconds * 10) / 10.0));
            Store.update(c, sid, "marks", marks);
            android.widget.Toast.makeText(c, T.s("أُضيفت علامة عند ", "Marked at ") + T.time(seconds), android.widget.Toast.LENGTH_SHORT).show();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean hasMicPermission() {
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void start(Intent intent) {
        mode = intent.getStringExtra(EXTRA_MODE);
        if (mode == null) mode = "audio";
        boolean screen = "screen".equals(mode);
        String title = intent.getStringExtra(EXTRA_TITLE);
        if (title == null || title.trim().isEmpty())
            title = (screen ? T.s("اجتماع ", "Meeting ") : T.s("تسجيل صوتي ", "Audio note ")) + T.date(System.currentTimeMillis());
        JSONObject meta = Store.create(this, mode, title);
        sessionId = meta.optString("id");
        File dir = Store.dir(this, sessionId);

        createChannel(this);
        int type = 0;
        if (screen) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
        if (hasMicPermission()) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
        if (type == 0) {
            fail(T.s("يلزم إذن الميكروفون للتسجيل الصوتي.", "Microphone permission is required."));
            return;
        }
        try {
            startForeground(NOTE_ID, note(), type);
        } catch (Exception e) {
            fail(T.s("تعذّر بدء التسجيل: ", "Could not start: ") + e.getMessage());
            return;
        }

        running = true;
        paused = false;
        stopRequested = false;
        seconds = 0;
        warning = "";
        startedAt = SystemClock.elapsedRealtime();
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mahdar:rec");
        wake.acquire(6 * 3600 * 1000L);

        try {
            if (screen) {
                int code = intent.getIntExtra(EXTRA_CODE, 0);
                Intent data = Build.VERSION.SDK_INT >= 33
                        ? intent.getParcelableExtra(EXTRA_DATA, Intent.class)
                        : intent.getParcelableExtra(EXTRA_DATA);
                MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
                projection = mpm.getMediaProjection(code, data);
                projection.registerCallback(new MediaProjection.Callback() {
                    @Override public void onStop() { main.post(RecorderService.this::finish); }
                }, main);
                startVideo(new File(dir, Store.RAW_VIDEO));
            }
            wav = new Wav.Writer(new File(dir, Store.WAV));
            startAudio();
        } catch (Exception e) {
            fail(T.s("تعذّر بدء التسجيل: ", "Could not start: ") + e.getMessage());
            return;
        }
        tick();
    }

    // ---------------- video ----------------

    private void startVideo(File out) throws Exception {
        WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        DisplayMetrics dm = new DisplayMetrics();
        //noinspection deprecation
        wm.getDefaultDisplay().getRealMetrics(dm);
        int q = 720;
        try { q = Integer.parseInt(Store.get(this, "video_quality")); } catch (Exception ignored) { }
        int sw = dm.widthPixels, sh = dm.heightPixels;
        double scale = Math.min(1.0, q / (double) Math.min(sw, sh));
        int w = Math.max(160, ((int) (sw * scale)) / 16 * 16);
        int h = Math.max(160, ((int) (sh * scale)) / 16 * 16);
        int bitrate = q >= 1080 ? 6_000_000 : q >= 720 ? 3_000_000 : 1_500_000;

        recorder = new MediaRecorder(this);
        recorder.setVideoSource(MediaRecorder.VideoSource.SURFACE);
        recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
        recorder.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
        recorder.setVideoSize(w, h);
        recorder.setVideoFrameRate(30);
        recorder.setVideoEncodingBitRate(bitrate);
        recorder.setOutputFile(out.getAbsolutePath());
        recorder.prepare();
        display = projection.createVirtualDisplay("mahdar", w, h, dm.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, recorder.getSurface(), null, null);
        recorder.start();
    }

    // ---------------- audio ----------------

    private void startAudio() {
        String pref = Store.get(this, "audio_source");
        boolean wantSystem = projection != null && !"mic".equals(pref);
        boolean wantMic = hasMicPermission() && !"system".equals(pref);
        if (projection != null && "system".equals(pref) && !wantSystem) wantMic = hasMicPermission();
        int min = AudioRecord.getMinBufferSize(IN_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        int buf = Math.max(min * 4, FRAME * 2 * 10);
        AudioFormat fmt = new AudioFormat.Builder().setSampleRate(IN_RATE)
                .setChannelMask(AudioFormat.CHANNEL_IN_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build();
        StringBuilder src = new StringBuilder();
        if (wantSystem) {
            try {
                AudioPlaybackCaptureConfiguration cfg = new AudioPlaybackCaptureConfiguration.Builder(projection)
                        .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                        .addMatchingUsage(AudioAttributes.USAGE_GAME)
                        .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                        .build();
                //noinspection MissingPermission
                system = new AudioRecord.Builder().setAudioFormat(fmt).setBufferSizeInBytes(buf)
                        .setAudioPlaybackCaptureConfig(cfg).build();
                if (system.getState() != AudioRecord.STATE_INITIALIZED) { system.release(); system = null; }
                else { system.startRecording(); src.append(T.s("صوت الجهاز", "device sound")); }
            } catch (Exception e) {
                system = null;
            }
        }
        if (wantMic || system == null) {
            if (hasMicPermission()) {
                try {
                    //noinspection MissingPermission
                    mic = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, IN_RATE,
                            AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, buf);
                    if (mic.getState() != AudioRecord.STATE_INITIALIZED) {
                        mic.release();
                        //noinspection MissingPermission
                        mic = new AudioRecord(MediaRecorder.AudioSource.MIC, IN_RATE,
                                AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, buf);
                    }
                    if (mic.getState() != AudioRecord.STATE_INITIALIZED) { mic.release(); mic = null; }
                    else { mic.startRecording(); if (src.length() > 0) src.append(" + "); src.append(T.s("الميكروفون", "microphone")); }
                } catch (Exception e) {
                    mic = null;
                }
            }
        }
        sources = src.toString();
        audioThread = new Thread(this::mixLoop, "mahdar-audio");
        audioThread.setPriority(Thread.MAX_PRIORITY);
        audioThread.start();
    }

    /** Mixes both sources into 16 kHz mono; the microphone drives the clock when present. */
    private void mixLoop() {
        short[] micBuf = new short[FRAME];
        short[] sysBuf = new short[FRAME];
        short[] fifo = new short[IN_RATE]; // up to 1 s of system audio waiting
        int fifoLen = 0;
        short[] out = new short[FRAME / 3];
        short[] tmp = new short[FRAME];
        long frames = 0;
        double sysAcc = 0, micAcc = 0;
        int accN = 0;
        while (!stopRequested) {
            int micN = 0;
            if (mic != null) {
                micN = mic.read(micBuf, 0, FRAME);
                if (micN < 0) micN = 0;
                if (system != null) {
                    int n = system.read(tmp, 0, Math.min(FRAME * 2, fifo.length - fifoLen), AudioRecord.READ_NON_BLOCKING);
                    if (n > 0) { System.arraycopy(tmp, 0, fifo, fifoLen, Math.min(n, fifo.length - fifoLen)); fifoLen += n; }
                    if (fifoLen > IN_RATE / 2) { // keep latency bounded
                        int drop = fifoLen - IN_RATE / 4;
                        System.arraycopy(fifo, drop, fifo, 0, fifoLen - drop);
                        fifoLen -= drop;
                    }
                }
            } else if (system != null) {
                int n = system.read(sysBuf, 0, FRAME);
                if (n > 0) { System.arraycopy(sysBuf, 0, fifo, fifoLen, Math.min(n, fifo.length - fifoLen)); fifoLen += n; }
                micN = 0;
            } else {
                SystemClock.sleep(20);
                continue;
            }
            int len = mic != null ? micN : Math.min(FRAME, fifoLen);
            if (len <= 0) continue;
            int take = Math.min(len, fifoLen);
            for (int i = 0; i < len; i++) sysBuf[i] = i < take ? fifo[i] : 0;
            if (take > 0) { System.arraycopy(fifo, take, fifo, 0, fifoLen - take); fifoLen -= take; }
            if (mic == null) for (int i = 0; i < len; i++) micBuf[i] = 0;

            double sysR = Wav.rms(sysBuf, len), micR = mic != null ? Wav.rms(micBuf, len) : 0;
            sysAcc += sysR; micAcc += micR; accN++;
            float micGain = sysR > 400 ? 0.55f : 1.0f; // duck the mic while the device itself is talking
            int outN = len / 3;
            for (int i = 0; i < outN; i++) {
                float v = 0;
                for (int k = 0; k < 3; k++) {
                    int j = i * 3 + k;
                    v += sysBuf[j] + micBuf[j] * micGain;
                }
                v /= 3f;
                // soft clip
                float x = v / 32768f;
                x = x / (1f + Math.abs(x) * 0.35f) * 1.35f;
                if (x > 1f) x = 1f; else if (x < -1f) x = -1f;
                out[i] = (short) (x * 32767);
            }
            if (!paused) {
                try { wav.write(out, outN); } catch (Exception ignored) { }
                frames += outN;
                seconds = frames / (double) Wav.RATE;
            }
            if (accN >= 50) { // ~1 s
                levelSystem = (float) Math.min(1, sysAcc / accN / 3000);
                levelMic = (float) Math.min(1, micAcc / accN / 3000);
                sysAcc = micAcc = 0;
                accN = 0;
                checkSources();
            }
        }
    }

    private long silentSince = 0;

    private void checkSources() {
        boolean micSilenced = false;
        if (mic != null) {
            try {
                AudioRecordingConfiguration c = mic.getActiveRecordingConfiguration();
                micSilenced = c != null && c.isClientSilenced();
            } catch (Exception ignored) { }
        }
        boolean quiet = levelSystem < 0.01f && levelMic < 0.01f;
        long now = SystemClock.elapsedRealtime();
        if (!quiet || paused) silentSince = 0;
        else if (silentSince == 0) silentSince = now;
        String w = "";
        if (micSilenced && system != null)
            w = T.s("النظام أوقف الميكروفون مؤقتًا (مكالمة نشطة)؛ يستمر التسجيل من صوت الجهاز.", "The system muted the mic (active call); recording continues from device sound.");
        else if (micSilenced)
            w = T.s("النظام أوقف الميكروفون مؤقتًا بسبب مكالمة نشطة. فعّل مكبر الصوت أو استورد تسجيل المكالمة لاحقًا.", "The system muted the mic during a call. Use speaker or import the call recording later.");
        else if (silentSince > 0 && now - silentSince > 45000)
            w = T.s("لا يصل صوت منذ قليل. ارفع مستوى الصوت أو شغّل مكبر الصوت ليلتقطه الميكروفون.", "No sound for a while. Raise the volume or use the speaker so the mic can hear it.");
        else if (system != null && mic != null && levelSystem < 0.005f && levelMic > 0.02f)
            w = T.s("التطبيق الحالي يمنع التقاط صوته؛ يعمل الميكروفون احتياطيًا تلقائيًا.", "This app blocks capture of its sound; the mic is covering automatically.");
        if (!w.equals(warning)) {
            warning = w;
            main.post(this::refreshNote);
        }
    }

    private void togglePause() {
        if (!running) return;
        paused = !paused;
        try {
            if (recorder != null) { if (paused) recorder.pause(); else recorder.resume(); }
        } catch (Exception ignored) { }
        refreshNote();
    }

    private void tick() {
        if (!running) return;
        refreshNote();
        main.postDelayed(this::tick, 5000);
    }

    // ---------------- finish ----------------

    private void finish() {
        if (!running || finished) return;
        finished = true;
        stopRequested = true;
        try { if (audioThread != null) audioThread.join(3000); } catch (InterruptedException ignored) { }
        release(mic); mic = null;
        release(system); system = null;
        try { if (wav != null) wav.close(); } catch (Exception ignored) { }
        try { if (recorder != null) recorder.stop(); } catch (Exception ignored) { }
        try { if (recorder != null) recorder.release(); } catch (Exception ignored) { }
        recorder = null;
        try { if (display != null) display.release(); } catch (Exception ignored) { }
        try { if (projection != null) projection.stop(); } catch (Exception ignored) { }
        projection = null;
        String id = sessionId;
        Store.update(this, id, "duration", seconds);
        Store.update(this, id, "status", "queued");
        Store.update(this, id, "sources", sources);
        running = false;
        paused = false;
        if (wake != null && wake.isHeld()) wake.release();
        ProcessService.enqueue(this, id);
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void fail(String msg) {
        running = false;
        warning = msg;
        if (sessionId != null) {
            Store.update(this, sessionId, "status", "error");
            Store.update(this, sessionId, "error", msg);
        }
        try { stopForeground(STOP_FOREGROUND_REMOVE); } catch (Exception ignored) { }
        stopSelf();
    }

    private static void release(AudioRecord r) {
        if (r == null) return;
        try { r.stop(); } catch (Exception ignored) { }
        try { r.release(); } catch (Exception ignored) { }
    }

    @Override
    public void onDestroy() {
        if (running) finish();
        super.onDestroy();
    }

    // ---------------- notification ----------------

    static void createChannel(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel(CHANNEL, T.s("التسجيل", "Recording"), NotificationManager.IMPORTANCE_LOW);
        ch.setDescription(T.s("إشعار ظاهر طوال مدة التسجيل", "Shown during every recording"));
        nm.createNotificationChannel(ch);
        NotificationChannel done = new NotificationChannel(ProcessService.CHANNEL, T.s("المحاضر الجاهزة", "Ready minutes"), NotificationManager.IMPORTANCE_DEFAULT);
        nm.createNotificationChannel(done);
    }

    private void refreshNote() {
        if (!running) return;
        getSystemService(NotificationManager.class).notify(NOTE_ID, note());
    }

    private Notification note() {
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, RecorderService.class).setAction(ACTION_STOP),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent markPi = PendingIntent.getService(this, 4, new Intent(this, RecorderService.class).setAction(ACTION_MARK),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent pause = PendingIntent.getService(this, 2, new Intent(this, RecorderService.class).setAction(ACTION_PAUSE),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String title = paused ? T.s("التسجيل متوقف مؤقتًا", "Recording paused")
                : ("screen".equals(mode) ? T.s("مسجل الهاتف يسجّل الشاشة والصوت", "Phone Recorder is recording screen & sound")
                : T.s("مسجل الهاتف يسجّل الصوت", "Phone Recorder is recording sound"));
        String text = warning != null && !warning.isEmpty() ? warning
                : T.s("المدة ", "Duration ") + T.time(seconds) + (sources.isEmpty() ? "" : " · " + sources);
        Notification.Builder b = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(open)
                .setColor(0xFF0B6E69)
                .addAction(new Notification.Action.Builder(null, paused ? T.s("استئناف", "Resume") : T.s("إيقاف مؤقت", "Pause"), pause).build())
                .addAction(new Notification.Action.Builder(null, T.s("علامة", "Mark"), markPi).build())
                .addAction(new Notification.Action.Builder(null, T.s("إنهاء وتلخيص", "Finish & summarize"), stop).build());
        if (!paused && running) b.setUsesChronometer(true).setWhen(System.currentTimeMillis() - (long) (seconds * 1000));
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }
}
