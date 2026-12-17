package qa.mahdar;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.ProgressDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    static final int REQ_PROJECTION = 11, REQ_PERMS = 12, REQ_IMPORT = 13;

    private LinearLayout recordBox, listBox, banner;
    private final Handler h = new Handler(Looper.getMainLooper());
    private String pendingMode;
    private String lastSignature = "";

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        T.init(this);
        RecorderService.createChannel(this);
        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        LinearLayout root = UI.col(this);
        int p = UI.dp(this, 16);
        root.setPadding(p, p, p, UI.dp(this, 32));
        sv.addView(root);
        setContentView(sv);

        // header
        LinearLayout head = UI.row(this);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher);
        head.addView(logo, new LinearLayout.LayoutParams(UI.dp(this, 52), UI.dp(this, 52)));
        LinearLayout names = UI.col(this);
        names.setPadding(UI.dp(this, 12), 0, UI.dp(this, 12), 0);
        names.addView(UI.text(this, T.s("مسجل الهاتف", "Phone Recorder"), 26, UI.INK, true));
        names.addView(UI.text(this, T.s("كل اجتماع… محضرٌ جاهز", "Every meeting, minutes ready"), 13, UI.MUTED, false));
        head.addView(names, UI.weight(1));
        Button gear = UI.soft(this, T.s("الإعدادات", "Settings"));
        gear.setOnClickListener(v -> startActivity(new Intent(this, SettingsActivity.class)));
        head.addView(gear);
        root.addView(head, UI.margins(this, 0, 0, 0, 16));

        banner = UI.col(this);
        root.addView(banner);
        recordBox = UI.col(this);
        root.addView(recordBox);
        root.addView(UI.title(this, T.s("المحاضر", "Minutes")), UI.margins(this, 4, 8, 4, 0));
        listBox = UI.col(this);
        root.addView(listBox);

        handleShare(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleShare(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        T.init(this);
        lastSignature = "";
        refresh();
    }

    @Override
    protected void onPause() {
        super.onPause();
        h.removeCallbacksAndMessages(null);
    }

    private void refresh() {
        renderBanner();
        renderRecord();
        renderList();
        h.removeCallbacksAndMessages(null);
        h.postDelayed(this::refresh, 1000);
    }

    // ---------------- banner ----------------

    private boolean bannerShown;

    private void renderBanner() {
        boolean need = !Transcriber.cloudReady(this);
        if (need == bannerShown && banner.getChildCount() > 0 == need) return;
        bannerShown = need;
        banner.removeAllViews();
        if (!need) return;
        LinearLayout c = UI.card(this);
        c.setBackground(UI.round(UI.AMBER_SOFT, UI.dp(this, 18)));
        c.addView(UI.text(this, T.s("خطوة واحدة لتفعيل التفريغ الدقيق", "One step to enable accurate transcription"), 15, UI.INK, true));
        c.addView(UI.text(this, T.s("أضف مفتاحًا مجانيًا من Groq في الإعدادات ليُحوَّل الكلام العربي والإنجليزي إلى نص بتوقيت كل جملة. يعمل التسجيل والملخص على الجهاز دونه.",
                "Add a free Groq key in Settings to transcribe Arabic and English with per-sentence timing. Recording and the on-device summary work without it."), 13, UI.MUTED, false));
        Button go = UI.primary(this, T.s("إضافة المفتاح", "Add key"));
        go.setOnClickListener(v -> startActivity(new Intent(this, SettingsActivity.class)));
        c.addView(go, UI.margins(this, 0, 10, 0, 0));
        banner.addView(c);
    }

    // ---------------- record card ----------------

    private boolean shownRecording = false;
    private TextView liveTime, liveWarn, liveSrc;
    private LinearLayout liveBars;
    private Button pauseBtn;

    private void renderRecord() {
        boolean rec = RecorderService.running;
        if (rec && shownRecording) { updateLive(); return; }
        if (!rec && !shownRecording && recordBox.getChildCount() > 0) return;
        shownRecording = rec;
        recordBox.removeAllViews();
        LinearLayout c = UI.card(this);
        if (rec) {
            c.setBackground(UI.round(UI.INK, UI.dp(this, 18)));
            TextView t = UI.text(this, T.s("جارٍ التسجيل", "Recording"), 14, 0xFFFFB8A3, true);
            c.addView(t);
            liveTime = UI.text(this, "00:00", 44, 0xFFFFFFFF, true);
            c.addView(liveTime);
            liveSrc = UI.text(this, "", 13, 0xFFCFE3E1, false);
            c.addView(liveSrc);
            liveBars = UI.col(this);
            c.addView(liveBars, UI.margins(this, 0, 8, 0, 4));
            liveWarn = UI.text(this, "", 13, 0xFFFFD38A, true);
            c.addView(liveWarn);
            LinearLayout btns = UI.row(this);
            pauseBtn = UI.button(this, T.s("إيقاف مؤقت", "Pause"), 0xFF24484A, 0xFFFFFFFF);
            pauseBtn.setOnClickListener(v -> startService(new Intent(this, RecorderService.class).setAction(RecorderService.ACTION_PAUSE)));
            Button stop = UI.button(this, T.s("إنهاء وتلخيص", "Finish & summarize"), UI.CORAL, 0xFFFFFFFF);
            stop.setOnClickListener(v -> startService(new Intent(this, RecorderService.class).setAction(RecorderService.ACTION_STOP)));
            btns.addView(pauseBtn, UI.weight(1));
            btns.addView(UI.gap(this, 10));
            btns.addView(stop, UI.weight(1.4f));
            c.addView(btns, UI.margins(this, 0, 12, 0, 0));
            recordBox.addView(c);
            updateLive();
            return;
        }
        c.addView(UI.title(this, T.s("ابدأ تسجيلًا جديدًا", "Start a new recording")));
        c.addView(modeTile("screen", T.s("الشاشة والصوت", "Screen + sound"),
                T.s("لاجتماعات Meet وTeams وZoom والمكالمات على الهاتف: فيديو للشاشة، وصوت الجهاز مع الميكروفون احتياطيًا، وقراءة الشرائح والدردشة.",
                        "For Meet, Teams, Zoom and calls on this phone: screen video, device sound with mic fallback, slides and chat reading."), true));
        c.addView(modeTile("audio", T.s("صوت فقط", "Audio only"),
                T.s("للاجتماع الحضوري أو مكالمة على مكبر الصوت أو مذكرة صوتية.", "For in-person meetings, speakerphone calls or voice notes."), false));
        c.addView(modeTile("import", T.s("استيراد تسجيل", "Import a recording"),
                T.s("ملف صوت أو فيديو محفوظ: تسجيل مكالمة، اجتماع Zoom، رسالة صوتية… أو شاركه مباشرة إلى مسجل الهاتف.",
                        "A saved audio/video file: call recording, Zoom recording, voice message… or share it to Phone Recorder."), false));
        TextView legal = UI.text(this, T.s("⚖️ تذكير: أبلغ جميع الأطراف قبل تسجيل أي اجتماع أو مكالمة، فذلك واجب قانوني في كثير من الدول ومنها قطر.",
                "⚖️ Reminder: tell everyone before recording any meeting or call; it is a legal duty in many countries, including Qatar."), 12, UI.MUTED, false);
        c.addView(legal, UI.margins(this, 0, 10, 0, 0));
        recordBox.addView(c);
    }

    private View modeTile(String mode, String name, String desc, boolean main) {
        LinearLayout t = UI.row(this);
        t.setBackground(UI.round(main ? UI.CORAL_SOFT : UI.TEAL_SOFT, UI.dp(this, 14)));
        int p = UI.dp(this, 14);
        t.setPadding(p, p, p, p);
        TextView dot = UI.text(this, "screen".equals(mode) ? "⏺" : "audio".equals(mode) ? "🎙" : "📂", 24, main ? UI.CORAL : UI.TEAL, false);
        t.addView(dot);
        LinearLayout txt = UI.col(this);
        txt.setPadding(UI.dp(this, 12), 0, UI.dp(this, 4), 0);
        txt.addView(UI.text(this, name, 16, UI.INK, true));
        txt.addView(UI.text(this, desc, 12.5f, UI.MUTED, false));
        t.addView(txt, UI.weight(1));
        t.setClickable(true);
        t.setFocusable(true);
        t.setContentDescription(name);
        t.setOnClickListener(v -> begin(mode));
        LinearLayout.LayoutParams lp = UI.match();
        lp.bottomMargin = UI.dp(this, 8);
        t.setLayoutParams(lp);
        return t;
    }

    private void updateLive() {
        if (liveTime == null) return;
        liveTime.setText(T.time(RecorderService.seconds));
        String src = RecorderService.sources;
        liveSrc.setText((RecorderService.paused ? T.s("متوقف مؤقتًا · ", "Paused · ") : "")
                + T.s("المصادر: ", "Sources: ") + (src.isEmpty() ? "—" : src));
        liveWarn.setText(RecorderService.warning);
        liveWarn.setVisibility(RecorderService.warning.isEmpty() ? View.GONE : View.VISIBLE);
        pauseBtn.setText(RecorderService.paused ? T.s("استئناف", "Resume") : T.s("إيقاف مؤقت", "Pause"));
        liveBars.removeAllViews();
        if ("screen".equals(RecorderService.mode)) {
            liveBars.addView(UI.text(this, T.s("صوت الجهاز", "Device sound"), 11, 0xFFCFE3E1, false));
            liveBars.addView(UI.bar(this, RecorderService.levelSystem, 0xFF6FD3C7));
        }
        liveBars.addView(UI.text(this, T.s("الميكروفون", "Microphone"), 11, 0xFFCFE3E1, false));
        liveBars.addView(UI.bar(this, RecorderService.levelMic, 0xFFFFB8A3));
    }

    // ---------------- starting ----------------

    private void begin(String mode) {
        if ("import".equals(mode)) {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"audio/*", "video/*"});
            startActivityForResult(i, REQ_IMPORT);
            return;
        }
        LinearLayout box = UI.col(this);
        int p = UI.dp(this, 20);
        box.setPadding(p, UI.dp(this, 8), p, 0);
        box.addView(UI.text(this, T.s("قبل البدء: أبلغ جميع المشاركين أن الاجتماع أو المكالمة يُسجَّل، واحصل على موافقتهم. سيظهر إشعار التسجيل طوال المدة، ويمكنك الإيقاف في أي لحظة.",
                "Before you start: tell all participants the meeting or call is being recorded and get their consent. A recording notification stays visible, and you can stop at any time."), 14, UI.INK, false));
        CheckBox ok = new CheckBox(this);
        ok.setText(T.s("أبلغتُ الأطراف وحصلتُ على موافقتهم", "I informed everyone and have their consent"));
        box.addView(ok, UI.margins(this, 0, 10, 0, 0));
        AlertDialog d = new AlertDialog.Builder(this)
                .setTitle(T.s("تنبيه الخصوصية", "Privacy reminder"))
                .setView(box)
                .setPositiveButton(T.s("ابدأ التسجيل", "Start recording"), (x, y) -> {
                    pendingMode = mode;
                    ensurePermissions();
                })
                .setNegativeButton(T.s("إلغاء", "Cancel"), null)
                .create();
        d.setOnShowListener(x -> {
            Button pos = d.getButton(AlertDialog.BUTTON_POSITIVE);
            pos.setEnabled(false);
            ok.setOnCheckedChangeListener((cb, on) -> pos.setEnabled(on));
        });
        d.show();
    }

    private void ensurePermissions() {
        List<String> need = new ArrayList<>();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
            need.add(Manifest.permission.RECORD_AUDIO);
        if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            need.add(Manifest.permission.POST_NOTIFICATIONS);
        if (!need.isEmpty()) requestPermissions(need.toArray(new String[0]), REQ_PERMS);
        else afterPermissions();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code == REQ_PERMS) afterPermissions();
    }

    private void afterPermissions() {
        boolean mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        if ("audio".equals(pendingMode)) {
            if (!mic) { toast(T.s("يلزم إذن الميكروفون للتسجيل الصوتي.", "Microphone permission is needed.")); return; }
            startForegroundService(new Intent(this, RecorderService.class).setAction(RecorderService.ACTION_START)
                    .putExtra(RecorderService.EXTRA_MODE, "audio"));
            lastSignature = "";
        } else if ("screen".equals(pendingMode)) {
            if (!mic) toast(T.s("بدون إذن الميكروفون سيُسجَّل صوت الجهاز فقط.", "Without mic permission only device sound is recorded."));
            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            startActivityForResult(mpm.createScreenCaptureIntent(), REQ_PROJECTION);
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_PROJECTION) {
            if (res != RESULT_OK || data == null) { toast(T.s("لم يُمنح إذن تسجيل الشاشة.", "Screen capture was not allowed.")); return; }
            startForegroundService(new Intent(this, RecorderService.class).setAction(RecorderService.ACTION_START)
                    .putExtra(RecorderService.EXTRA_MODE, "screen")
                    .putExtra(RecorderService.EXTRA_CODE, res)
                    .putExtra(RecorderService.EXTRA_DATA, data));
            toast(T.s("بدأ التسجيل. انتقل إلى تطبيق الاجتماع؛ وأنهِ التسجيل من الإشعار.", "Recording started. Switch to your meeting app; finish from the notification."));
            moveTaskToBack(true);
        } else if (req == REQ_IMPORT && res == RESULT_OK && data != null && data.getData() != null) {
            importUri(data.getData());
        }
    }

    // ---------------- import / share ----------------

    private void handleShare(Intent in) {
        if (in == null) return;
        Uri u = null;
        if (Intent.ACTION_SEND.equals(in.getAction())) {
            u = android.os.Build.VERSION.SDK_INT >= 33 ? in.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class) : in.getParcelableExtra(Intent.EXTRA_STREAM);
        } else if (Intent.ACTION_VIEW.equals(in.getAction())) {
            u = in.getData();
        }
        if (in.getBooleanExtra("demo", false)) { createDemo(); in.removeExtra("demo"); }
        String quick = in.getStringExtra("quick");
        if (quick != null) { in.removeExtra("quick"); if (!RecorderService.running) h.post(() -> begin(quick)); }
        if (u != null) {
            in.setAction(null);
            importUri(u);
        }
    }

    private void importUri(Uri u) {
        @SuppressWarnings("deprecation")
        ProgressDialog pd = ProgressDialog.show(this, null, T.s("جارٍ نسخ الملف…", "Copying the file…"), true, false);
        new Thread(() -> {
            String err = null;
            try {
                String name = displayName(u);
                String ext = name.contains(".") ? name.substring(name.lastIndexOf('.')) : ".m4a";
                String title = name.contains(".") ? name.substring(0, name.lastIndexOf('.')) : name;
                JSONObject meta = Store.create(this, "import", title);
                String id = meta.optString("id");
                File out = new File(Store.dir(this, id), "source" + ext.toLowerCase());
                try (InputStream is = getContentResolver().openInputStream(u); OutputStream os = new FileOutputStream(out)) {
                    byte[] b = new byte[1 << 16];
                    int n;
                    while ((n = is.read(b)) > 0) os.write(b, 0, n);
                }
                Store.update(this, id, "source", out.getName());
                ProcessService.enqueue(this, id);
            } catch (Exception e) {
                err = e.getMessage();
            }
            String fe = err;
            h.post(() -> {
                try { pd.dismiss(); } catch (Exception ignored) { }
                if (fe != null) toast(T.s("تعذّر استيراد الملف: ", "Import failed: ") + fe);
                else toast(T.s("استُورد الملف؛ يجري إعداد المحضر.", "Imported; preparing the minutes."));
                lastSignature = "";
            });
        }).start();
    }

    private String displayName(Uri u) {
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception ignored) { }
        String s = u.getLastPathSegment();
        return s == null ? "recording.m4a" : s;
    }

    // ---------------- list ----------------

    private void renderList() {
        List<JSONObject> all = Store.list(this);
        StringBuilder sig = new StringBuilder();
        for (JSONObject m : all) sig.append(m.optString("id")).append(m.optString("status")).append(m.optInt("progress")).append(m.optString("title")).append(m.optString("stage"));
        if (sig.toString().equals(lastSignature)) return;
        lastSignature = sig.toString();
        listBox.removeAllViews();
        if (all.isEmpty()) {
            LinearLayout c = UI.card(this);
            c.setGravity(Gravity.CENTER_HORIZONTAL);
            c.addView(UI.text(this, T.s("لا توجد محاضر بعد. سجّل اجتماعك الأول، أو اطّلع على محضر تجريبي لترى النتيجة.",
                    "No minutes yet. Record your first meeting, or open a sample to see the result."), 14, UI.MUTED, false));
            Button demo = UI.soft(this, T.s("عرض محضر تجريبي", "Open a sample"));
            demo.setOnClickListener(v -> createDemo());
            c.addView(demo, UI.margins(this, 0, 10, 0, 0));
            listBox.addView(c);
            return;
        }
        for (JSONObject m : all) listBox.addView(sessionCard(m));
    }

    private View sessionCard(JSONObject m) {
        LinearLayout c = UI.card(this);
        String status = m.optString("status");
        c.addView(UI.text(this, m.optString("title"), 16, UI.INK, true));
        LinearLayout r = UI.row(this);
        String mode = m.optString("mode");
        String icon = "screen".equals(mode) ? "⏺ " : "audio".equals(mode) ? "🎙 " : "demo".equals(mode) ? "✨ " : "📂 ";
        r.addView(UI.text(this, icon + T.date(m.optLong("created")) + "  ·  " + T.time(m.optDouble("duration")), 12.5f, UI.MUTED, false), UI.weight(1));
        r.addView(statusChip(status));
        c.addView(r, UI.margins(this, 0, 6, 0, 0));
        if ("processing".equals(status) || "queued".equals(status)) {
            ProgressBar pb = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
            pb.setMax(100);
            pb.setProgress(m.optInt("progress"));
            pb.setIndeterminate("queued".equals(status));
            c.addView(pb, UI.margins(this, 0, 8, 0, 0));
            c.addView(UI.text(this, m.optString("stage"), 12, UI.TEAL, false));
        }
        if ("error".equals(status)) c.addView(UI.text(this, m.optString("error"), 12, UI.CORAL, false));
        String id = m.optString("id");
        c.setOnClickListener(v -> {
            if ("recording".equals(status) && RecorderService.running && id.equals(RecorderService.sessionId)) return;
            startActivity(new Intent(this, SessionActivity.class).putExtra("id", id));
        });
        c.setOnLongClickListener(v -> {
            confirmDelete(id, m.optString("title"));
            return true;
        });
        return c;
    }

    private View statusChip(String s) {
        switch (s) {
            case "ready": return UI.chip(this, T.s("جاهز", "Ready"), UI.TEAL_SOFT, UI.TEAL);
            case "needs_stt": return UI.chip(this, T.s("بانتظار التفريغ", "Needs transcription"), UI.AMBER_SOFT, 0xFF8A5A00);
            case "error": return UI.chip(this, T.s("خطأ", "Error"), UI.CORAL_SOFT, UI.CORAL);
            case "recording": return UI.chip(this, T.s("يُسجَّل", "Recording"), UI.CORAL_SOFT, UI.CORAL);
            default: return UI.chip(this, T.s("قيد الإعداد", "Processing"), UI.AMBER_SOFT, 0xFF8A5A00);
        }
    }

    private void confirmDelete(String id, String title) {
        new AlertDialog.Builder(this)
                .setTitle(T.s("حذف المحضر؟", "Delete these minutes?"))
                .setMessage(title + "\n" + T.s("سيُحذف التسجيل والنص والملخص نهائيًا من الهاتف.", "The recording, transcript and summary will be deleted from this phone."))
                .setPositiveButton(T.s("حذف", "Delete"), (d, w) -> { Store.delete(this, id); lastSignature = ""; renderList(); })
                .setNegativeButton(T.s("إلغاء", "Cancel"), null)
                .show();
    }

    private void toast(String s) {
        android.widget.Toast.makeText(this, s, android.widget.Toast.LENGTH_LONG).show();
    }

    // ---------------- sample minutes ----------------

    private void createDemo() {
        try {
            JSONObject meta = Store.create(this, "demo", T.s("اجتماع تجريبي: إطلاق خدمة التوصيل", "Sample: delivery service launch"));
            String id = meta.optString("id");
            File dir = Store.dir(this, id);
            String[][] lines = T.ar() ? new String[][]{
                    {"0", "صباح الخير جميعًا، نبدأ اجتماع متابعة إطلاق خدمة التوصيل في الدوحة."},
                    {"6", "معنا اليوم سارة من التسويق ويوسف من العمليات ومنى من المالية."},
                    {"12", "أولًا نراجع نتائج الأسبوع الماضي، وصلنا إلى ألف ومئتي طلب بزيادة خمسة عشر بالمئة."},
                    {"21", "متوسط زمن التوصيل انخفض إلى ثمانٍ وعشرين دقيقة، وهذا ممتاز."},
                    {"29", "لكن شكاوى التأخير ما زالت مرتفعة في منطقة الوكرة تحديدًا."},
                    {"37", "يوسف، هل نحتاج سائقين إضافيين في الوكرة؟"},
                    {"42", "نعم، نحتاج أربعة سائقين على الأقل في فترة المساء."},
                    {"49", "اتفقنا إذن على زيادة السائقين في الوكرة بأربعة سائقين من الأسبوع القادم."},
                    {"57", "منى، هل الميزانية تسمح بذلك؟"},
                    {"61", "الميزانية تسمح، التكلفة الإضافية حوالي ثمانية عشر ألف ريال شهريًا."},
                    {"70", "تمت الموافقة على الميزانية الإضافية."},
                    {"75", "سارة، ماذا عن حملة رمضان التسويقية؟"},
                    {"80", "الحملة جاهزة بنسبة سبعين بالمئة، وسأرسل التصاميم النهائية يوم الخميس."},
                    {"89", "نحتاج أيضًا شراكة مع مطعمين جديدين على الأقل قبل بداية الحملة."},
                    {"96", "سيقوم يوسف بالتواصل مع المطاعم وتقديم عرض الشراكة قبل نهاية الأسبوع."},
                    {"104", "ما الذي يمنعنا من إطلاق خدمة الدفع عند الاستلام في الحملة نفسها؟"},
                    {"111", "سؤال جيد، نحتاج موافقة الفريق القانوني أولًا."},
                    {"116", "قررنا تأجيل الدفع عند الاستلام حتى تصل موافقة الفريق القانوني."},
                    {"124", "يجب على منى إعداد تقرير التكاليف الشهري وإرساله غدًا."},
                    {"131", "الاجتماع القادم يوم الأحد الساعة العاشرة صباحًا."},
                    {"137", "شكرًا للجميع، وأراكم الأحد."}} : new String[][]{
                    {"0", "Good morning everyone, this is the follow-up on the delivery service launch in Doha."},
                    {"6", "With us today are Sarah from marketing, Yousef from operations and Mona from finance."},
                    {"12", "Last week we reached 1,200 orders, up fifteen percent."},
                    {"21", "Average delivery time dropped to twenty-eight minutes, which is excellent."},
                    {"29", "But late-delivery complaints are still high in Al Wakrah."},
                    {"37", "Yousef, do we need extra drivers in Al Wakrah?"},
                    {"42", "Yes, at least four more drivers for the evening shift."},
                    {"49", "We agreed to add four drivers in Al Wakrah starting next week."},
                    {"57", "Mona, does the budget allow it?"},
                    {"61", "It does, the extra cost is about eighteen thousand riyals a month."},
                    {"70", "The extra budget is approved."},
                    {"75", "Sarah, how is the Ramadan campaign?"},
                    {"80", "It is seventy percent ready, I will send the final designs on Thursday."},
                    {"89", "We also need at least two new restaurant partners before the campaign starts."},
                    {"96", "Yousef will contact restaurants and present the partnership offer by the end of the week."},
                    {"104", "What stops us from launching cash on delivery in the same campaign?"},
                    {"111", "Good question, we need legal approval first."},
                    {"116", "We decided to postpone cash on delivery until legal approves."},
                    {"124", "Mona should prepare the monthly cost report and send it tomorrow."},
                    {"131", "Next meeting is Sunday at 10 am."},
                    {"137", "Thanks everyone, see you Sunday."}};
            JSONArray tr = new JSONArray();
            for (int i = 0; i < lines.length; i++) {
                double s = Double.parseDouble(lines[i][0]);
                double e = i + 1 < lines.length ? Double.parseDouble(lines[i + 1][0]) - 0.4 : s + 5;
                tr.put(new JSONObject().put("s", s).put("e", e).put("t", lines[i][1]));
            }
            Store.write(new File(dir, Store.TRANSCRIPT), tr.toString());
            JSONArray ocr = new JSONArray();
            ocr.put(new JSONObject().put("t", 3).put("text", "Sarah Al-Kuwari\nYousef Hamad\nMona Saleh")
                    .put("fresh", new JSONArray().put("Sarah Al-Kuwari").put("Yousef Hamad").put("Mona Saleh")));
            ocr.put(new JSONObject().put("t", 15).put("text", T.s("نتائج الأسبوع\nالطلبات: 1,200 (+15%)\nزمن التوصيل: 28 دقيقة", "Weekly results\nOrders: 1,200 (+15%)\nDelivery time: 28 min"))
                    .put("fresh", new JSONArray().put(T.s("نتائج الأسبوع", "Weekly results")).put(T.s("الطلبات: 1,200 (+15%)", "Orders: 1,200 (+15%)")).put(T.s("زمن التوصيل: 28 دقيقة", "Delivery time: 28 min"))));
            ocr.put(new JSONObject().put("t", 64).put("text", "Sarah Al-Kuwari\nYousef Hamad\nMona Saleh\nMona: budget sheet sent in chat")
                    .put("fresh", new JSONArray().put("Mona: budget sheet sent in chat")));
            Store.write(new File(dir, Store.OCR), ocr.toString());
            meta = Store.meta(this, id);
            meta.put("duration", 142);
            Store.saveMeta(this, meta);
            ProcessService.enqueue(this, id);
            lastSignature = "";
        } catch (Exception e) {
            toast(e.getMessage());
        }
    }
}
