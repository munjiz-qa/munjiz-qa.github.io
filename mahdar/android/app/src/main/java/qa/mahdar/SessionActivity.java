package qa.mahdar;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/** One meeting: summary, editable timed transcript, screen text, files and sharing. */
public class SessionActivity extends Activity {
    private String id;
    private File dir;
    private JSONObject meta, summary;
    private JSONArray transcript, ocr;
    private LinearLayout body, tabs, statusBox;
    private TextView titleView;
    private int tab = 0;
    private MediaPlayer player;
    private SeekBar seek;
    private TextView playTime;
    private Button playBtn;
    private final Handler h = new Handler(Looper.getMainLooper());
    private String lastStatus = "";
    private TranscriptAdapter adapter;
    private int playingRow = -1;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        T.init(this);
        id = getIntent().getStringExtra("id");
        if (b != null) tab = b.getInt("tab", 0);
        if (getIntent().hasExtra("tab")) tab = getIntent().getIntExtra("tab", 0);
        dir = Store.dir(this, id);
        LinearLayout root = UI.col(this);
        setContentView(root);

        LinearLayout top = UI.row(this);
        top.setBackgroundColor(UI.INK);
        top.setPadding(UI.dp(this, 8), UI.dp(this, 10), UI.dp(this, 12), UI.dp(this, 10));
        Button back = UI.button(this, T.ar() ? "→" : "←", UI.INK, 0xFFFFFFFF);
        back.setContentDescription(T.s("رجوع", "Back"));
        back.setOnClickListener(v -> finish());
        top.addView(back, new LinearLayout.LayoutParams(UI.dp(this, 52), UI.dp(this, 48)));
        titleView = UI.text(this, "", 17, 0xFFFFFFFF, true);
        titleView.setMaxLines(2);
        titleView.setOnClickListener(v -> rename());
        top.addView(titleView, UI.weight(1));
        root.addView(top);

        root.addView(playerBar());
        tabs = UI.row(this);
        tabs.setPadding(UI.dp(this, 8), UI.dp(this, 8), UI.dp(this, 8), 0);
        root.addView(tabs);
        statusBox = UI.col(this);
        statusBox.setPadding(UI.dp(this, 12), 0, UI.dp(this, 12), 0);
        root.addView(statusBox);
        body = UI.col(this);
        root.addView(body, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        load();
        render();
        poll();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putInt("tab", tab);
    }

    private void load() {
        meta = Store.meta(this, id);
        if (meta == null) { finish(); return; }
        summary = Store.jsonObject(new File(dir, Store.SUMMARY));
        transcript = Store.jsonArray(new File(dir, Store.TRANSCRIPT));
        ocr = Store.jsonArray(new File(dir, Store.OCR));
        titleView.setText(meta.optString("title"));
    }

    private void poll() {
        h.postDelayed(() -> {
            JSONObject m = Store.meta(this, id);
            if (m != null) {
                String s = m.optString("status") + m.optInt("progress") + m.optString("stage");
                if (!s.equals(lastStatus)) {
                    boolean wasBusy = lastStatus.startsWith("processing") || lastStatus.startsWith("queued");
                    lastStatus = s;
                    load();
                    if (wasBusy && !(s.startsWith("processing") || s.startsWith("queued"))) render(); else renderStatus();
                }
            }
            if (player != null && player.isPlaying()) updatePlayer();
            poll();
        }, 700);
    }

    // ---------------- status ----------------

    private void renderStatus() {
        statusBox.removeAllViews();
        String st = meta.optString("status");
        if ("processing".equals(st) || "queued".equals(st)) {
            LinearLayout c = UI.card(this);
            c.setBackground(UI.round(UI.AMBER_SOFT, UI.dp(this, 14)));
            c.addView(UI.text(this, T.s("جارٍ إعداد المحضر… ", "Preparing the minutes… ") + meta.optInt("progress") + "%", 14, UI.INK, true));
            c.addView(UI.text(this, meta.optString("stage"), 12.5f, UI.MUTED, false));
            statusBox.addView(c, UI.margins(this, 0, 8, 0, 0));
        } else if (!meta.optString("stt_error").isEmpty() && transcript.length() == 0) {
            LinearLayout c = UI.card(this);
            c.setBackground(UI.round(UI.CORAL_SOFT, UI.dp(this, 14)));
            c.addView(UI.text(this, T.s("لم يكتمل التفريغ", "Transcription not completed"), 14, UI.INK, true));
            c.addView(UI.text(this, meta.optString("stt_error"), 12.5f, UI.MUTED, false));
            LinearLayout r = UI.row(this);
            Button s = UI.soft(this, T.s("الإعدادات", "Settings"));
            s.setOnClickListener(v -> startActivity(new Intent(this, SettingsActivity.class)));
            Button again = UI.primary(this, T.s("إعادة المحاولة", "Try again"));
            again.setOnClickListener(v -> ProcessService.enqueue(this, id, "stt"));
            r.addView(s, UI.weight(1));
            r.addView(UI.gap(this, 8));
            r.addView(again, UI.weight(1));
            c.addView(r, UI.margins(this, 0, 8, 0, 0));
            statusBox.addView(c, UI.margins(this, 0, 8, 0, 0));
        }
    }

    // ---------------- tabs ----------------

    private void render() {
        renderStatus();
        tabs.removeAllViews();
        String[] names = {T.s("الملخص", "Summary"), T.s("النص", "Transcript"), T.s("الشاشة", "Screen"), T.s("الملفات", "Files")};
        for (int i = 0; i < names.length; i++) {
            final int k = i;
            Button t = UI.button(this, names[i], i == tab ? UI.TEAL : UI.TEAL_SOFT, i == tab ? 0xFFFFFFFF : UI.TEAL);
            t.setTextSize(14);
            t.setOnClickListener(v -> { tab = k; render(); });
            LinearLayout.LayoutParams lp = UI.weight(1);
            lp.setMarginStart(UI.dp(this, 3));
            lp.setMarginEnd(UI.dp(this, 3));
            tabs.addView(t, lp);
        }
        body.removeAllViews();
        switch (tab) {
            case 0: renderSummary(); break;
            case 1: renderTranscript(); break;
            case 2: renderScreen(); break;
            default: renderFiles();
        }
    }

    private LinearLayout scrollBody() {
        ScrollView sv = new ScrollView(this);
        LinearLayout l = UI.col(this);
        int p = UI.dp(this, 12);
        l.setPadding(p, p, p, UI.dp(this, 40));
        sv.addView(l);
        body.addView(sv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        return l;
    }

    // ---------------- summary ----------------

    private void renderSummary() {
        LinearLayout l = scrollBody();
        if (summary == null) {
            l.addView(UI.text(this, T.s("سيظهر الملخص هنا فور اكتمال الإعداد.", "The summary appears here once ready."), 14, UI.MUTED, false));
            return;
        }
        LinearLayout head = UI.card(this);
        head.setBackground(UI.round(UI.TEAL_SOFT, UI.dp(this, 18)));
        LinearLayout r = UI.row(this);
        r.addView(UI.text(this, T.date(meta.optLong("created")) + "  ·  " + T.time(meta.optDouble("duration"))
                + "  ·  " + meta.optInt("sentences", transcript.length()) + T.s(" جملة", " sentences"), 12.5f, UI.TEAL, true), UI.weight(1));
        r.addView(UI.chip(this, "ai".equals(summary.optString("engine")) ? T.s("ملخص ذكي", "Smart summary") : T.s("ملخص على الجهاز", "On-device"),
                0xFFFFFFFF, UI.TEAL));
        head.addView(r);
        String ov = summary.optString("overview");
        if (!ov.isEmpty()) head.addView(UI.text(this, ov, 15, UI.INK, false), UI.margins(this, 0, 8, 0, 0));
        l.addView(head);

        section(l, "👥 " + T.s("الحاضرون", "Participants"), summary.optJSONArray("participants"), true);
        section(l, "📌 " + T.s("أهم النقاط", "Key points"), summary.optJSONArray("key_points"), false);
        section(l, "✅ " + T.s("القرارات", "Decisions"), summary.optJSONArray("decisions"), false);
        JSONArray acts = summary.optJSONArray("actions");
        if (acts != null && acts.length() > 0) {
            LinearLayout c = UI.card(this);
            c.addView(UI.title(this, "📝 " + T.s("المهام المطلوبة", "Action items")));
            boolean ar = T.ar();
            for (int i = 0; i < acts.length(); i++) {
                Object o = acts.opt(i);
                LinearLayout row = UI.row(this);
                row.setGravity(Gravity.TOP);
                row.addView(UI.text(this, "☐", 18, UI.CORAL, true));
                LinearLayout txt = UI.col(this);
                txt.setPadding(UI.dp(this, 8), 0, 0, 0);
                if (o instanceof JSONObject) {
                    JSONObject a = (JSONObject) o;
                    txt.addView(withTime(a.optString("task") + (a.optString("t").isEmpty() ? "" : " [" + a.optString("t") + "]"), 14.5f, UI.INK, false));
                    String sub = "";
                    if (!a.optString("owner").isEmpty()) sub += (ar ? "المسؤول: " : "Owner: ") + a.optString("owner");
                    if (!a.optString("due").isEmpty()) sub += (sub.isEmpty() ? "" : "  ·  ") + (ar ? "الموعد: " : "Due: ") + a.optString("due");
                    if (!sub.isEmpty()) txt.addView(UI.text(this, sub, 12.5f, UI.TEAL, true));
                } else txt.addView(withTime(String.valueOf(o), 14.5f, UI.INK, false));
                row.addView(txt, UI.weight(1));
                c.addView(row, UI.margins(this, 0, 4, 0, 4));
            }
            l.addView(c);
        }
        section(l, "❓ " + T.s("أسئلة مفتوحة", "Open questions"), summary.optJSONArray("questions"), false);
        section(l, "➡️ " + T.s("الخطوات التالية", "Next steps"), summary.optJSONArray("next_steps"), false);
        section(l, "🖥 " + T.s("من محتوى الشاشة", "From the screen"), summary.optJSONArray("screen"), false);
        if (!meta.optString("summary_error").isEmpty())
            l.addView(UI.text(this, T.s("تعذّر التلخيص الذكي فعُرض ملخص الجهاز: ", "Smart summary failed, showing on-device: ") + meta.optString("summary_error"), 12, UI.CORAL, false));

        LinearLayout btns = UI.row(this);
        Button copy = UI.soft(this, T.s("نسخ الملخص", "Copy"));
        copy.setOnClickListener(v -> copySummary());
        Button redo = UI.soft(this, T.s("إعادة التلخيص", "Re-summarize"));
        redo.setOnClickListener(v -> { ProcessService.enqueue(this, id, "summary"); toast(T.s("يُعاد إعداد الملخص…", "Re-summarizing…")); });
        Button share = UI.primary(this, T.s("مشاركة PDF", "Share PDF"));
        share.setOnClickListener(v -> export("pdf", true));
        btns.addView(copy, UI.weight(1));
        btns.addView(UI.gap(this, 6));
        btns.addView(redo, UI.weight(1));
        btns.addView(UI.gap(this, 6));
        btns.addView(share, UI.weight(1));
        l.addView(btns, UI.margins(this, 0, 4, 0, 0));
    }

    private void section(LinearLayout l, String title, JSONArray items, boolean inline) {
        if (items == null || items.length() == 0) return;
        LinearLayout c = UI.card(this);
        c.addView(UI.title(this, title));
        if (inline) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < items.length(); i++) { if (i > 0) sb.append(T.ar() ? "، " : ", "); sb.append(items.optString(i)); }
            c.addView(UI.text(this, sb.toString(), 14.5f, UI.INK, false));
        } else {
            for (int i = 0; i < items.length(); i++) {
                TextView t = withTime("•  " + items.optString(i), 14.5f, UI.INK, false);
                c.addView(t, UI.margins(this, 0, 3, 0, 3));
            }
        }
        l.addView(c);
    }

    /** Text whose trailing [mm:ss] jumps the player there. */
    private TextView withTime(String s, float sp, int color, boolean bold) {
        TextView t = UI.text(this, s, sp, color, bold);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\[(\\d{1,2}:\\d{2}(?::\\d{2})?)]").matcher(s);
        if (m.find()) {
            double sec = parseTime(m.group(1));
            t.setOnClickListener(v -> playAt(sec));
        }
        return t;
    }

    static double parseTime(String s) {
        String[] p = s.split(":");
        double t = 0;
        for (String x : p) t = t * 60 + Integer.parseInt(x);
        return t;
    }

    private void copySummary() {
        StringBuilder sb = new StringBuilder(meta.optString("title")).append("\n\n");
        for (Exporter.Block b : Exporter.blocks(this, meta, summary, transcript, ocr, false)) {
            if ("h1".equals(b.kind)) continue;
            sb.append("li".equals(b.kind) ? "• " : "h2".equals(b.kind) ? "\n" : "").append(b.text).append('\n');
        }
        ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("minutes", sb.toString()));
        toast(T.s("نُسخ الملخص", "Copied"));
    }

    // ---------------- transcript ----------------

    private final List<Integer> visible = new ArrayList<>();

    private void renderTranscript() {
        LinearLayout l = UI.col(this);
        l.setPadding(UI.dp(this, 12), UI.dp(this, 10), UI.dp(this, 12), 0);
        body.addView(l, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (transcript.length() == 0) {
            l.addView(UI.text(this, T.s("لا يوجد نص بعد.", "No transcript yet."), 14, UI.MUTED, false));
            Button again = UI.primary(this, T.s("تفريغ الآن", "Transcribe now"));
            again.setOnClickListener(v -> ProcessService.enqueue(this, id, "stt"));
            if (new File(dir, Store.WAV).exists()) l.addView(again, UI.margins(this, 0, 10, 0, 0));
            return;
        }
        EditText search = UI.input(this, T.s("ابحث في النص…", "Search the transcript…"), "", false);
        search.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
        l.addView(search);
        l.addView(UI.text(this, T.s("اضغط التوقيت للاستماع، واضغط الجملة لتعديلها.", "Tap a time to listen, tap a sentence to edit it."), 12, UI.MUTED, false),
                UI.margins(this, 2, 6, 2, 4));
        ListView lv = new ListView(this);
        lv.setDivider(null);
        adapter = new TranscriptAdapter();
        lv.setAdapter(adapter);
        filter("");
        search.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            public void onTextChanged(CharSequence s, int a, int b, int c) { filter(s.toString()); }
            public void afterTextChanged(Editable s) { }
        });
        l.addView(lv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        LinearLayout btns = UI.row(this);
        Button redo = UI.soft(this, T.s("إعادة التفريغ", "Re-transcribe"));
        redo.setOnClickListener(v -> new AlertDialog.Builder(this)
                .setMessage(T.s("ستُستبدل تعديلاتك على النص بتفريغ جديد. متابعة؟", "Your edits will be replaced by a new transcription. Continue?"))
                .setPositiveButton(T.s("متابعة", "Continue"), (d, w) -> ProcessService.enqueue(this, id, "stt"))
                .setNegativeButton(T.s("إلغاء", "Cancel"), null).show());
        Button sum = UI.primary(this, T.s("تحديث الملخص من النص", "Update summary"));
        sum.setOnClickListener(v -> { ProcessService.enqueue(this, id, "summary"); toast(T.s("يُعاد إعداد الملخص…", "Re-summarizing…")); });
        if (new File(dir, Store.WAV).exists()) { btns.addView(redo, UI.weight(1)); btns.addView(UI.gap(this, 8)); }
        btns.addView(sum, UI.weight(1));
        l.addView(btns, UI.margins(this, 0, 6, 0, 10));
    }

    private void filter(String q) {
        visible.clear();
        String k = q.trim().toLowerCase();
        for (int i = 0; i < transcript.length(); i++)
            if (k.isEmpty() || transcript.optJSONObject(i).optString("t").toLowerCase().contains(k)) visible.add(i);
        if (adapter != null) adapter.notifyDataSetChanged();
    }

    class TranscriptAdapter extends BaseAdapter {
        public int getCount() { return visible.size(); }
        public Object getItem(int p) { return transcript.optJSONObject(visible.get(p)); }
        public long getItemId(int p) { return visible.get(p); }

        public View getView(int p, View convert, ViewGroup parent) {
            int idx = visible.get(p);
            JSONObject s = transcript.optJSONObject(idx);
            LinearLayout row = UI.row(SessionActivity.this);
            row.setGravity(Gravity.TOP);
            row.setPadding(UI.dp(SessionActivity.this, 6), UI.dp(SessionActivity.this, 8), UI.dp(SessionActivity.this, 6), UI.dp(SessionActivity.this, 8));
            if (idx == playingRow) row.setBackground(UI.round(UI.AMBER_SOFT, UI.dp(SessionActivity.this, 10)));
            TextView time = UI.chip(SessionActivity.this, T.time(s.optDouble("s")), UI.TEAL_SOFT, UI.TEAL);
            time.setTextDirection(View.TEXT_DIRECTION_LTR);
            time.setOnClickListener(v -> playAt(s.optDouble("s")));
            time.setContentDescription(T.s("استمع من ", "Listen from ") + T.time(s.optDouble("s")));
            row.addView(time);
            TextView t = UI.text(SessionActivity.this, s.optString("t"), 15, UI.INK, false);
            t.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
            t.setPadding(UI.dp(SessionActivity.this, 10), 0, 0, 0);
            t.setOnClickListener(v -> editSentence(idx));
            row.addView(t, UI.weight(1));
            return row;
        }
    }

    private void editSentence(int idx) {
        JSONObject s = transcript.optJSONObject(idx);
        EditText e = UI.input(this, "", s.optString("t"), false);
        e.setSingleLine(false);
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        e.setMinLines(3);
        e.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
        LinearLayout box = UI.col(this);
        box.setPadding(UI.dp(this, 18), UI.dp(this, 6), UI.dp(this, 18), 0);
        box.addView(e);
        new AlertDialog.Builder(this)
                .setTitle(T.s("تعديل الجملة ", "Edit sentence ") + T.time(s.optDouble("s")))
                .setView(box)
                .setPositiveButton(T.s("حفظ", "Save"), (d, w) -> {
                    try {
                        String v = e.getText().toString().trim();
                        if (v.isEmpty()) transcript.remove(idx); else s.put("t", v);
                        Store.write(new File(dir, Store.TRANSCRIPT), transcript.toString());
                        Store.update(this, id, "edited", System.currentTimeMillis());
                        filter("");
                    } catch (Exception ignored) { }
                })
                .setNeutralButton(T.s("حذف الجملة", "Delete"), (d, w) -> {
                    transcript.remove(idx);
                    Store.write(new File(dir, Store.TRANSCRIPT), transcript.toString());
                    filter("");
                })
                .setNegativeButton(T.s("إلغاء", "Cancel"), null)
                .show();
    }

    // ---------------- screen ----------------

    private void renderScreen() {
        LinearLayout l = scrollBody();
        if (ocr.length() == 0) {
            l.addView(UI.text(this, meta.optString("video").isEmpty()
                    ? T.s("هذا التسجيل بلا فيديو للشاشة. اختر «الشاشة والصوت» لقراءة الشرائح والدردشة والأسماء.", "No screen video for this recording. Choose “Screen + sound” to read slides, chat and names.")
                    : T.s("لم يُعثر على نص واضح على الشاشة.", "No readable text was found on screen."), 14, UI.MUTED, false));
            return;
        }
        l.addView(UI.text(this, T.s("ما ظهر على الشاشة أثناء التسجيل، مرتبًا بالتوقيت (النص الجديد فقط في كل لقطة):", "What appeared on screen, by time (only new text per frame):"), 13, UI.MUTED, false),
                UI.margins(this, 2, 0, 2, 8));
        for (int i = 0; i < ocr.length(); i++) {
            JSONObject o = ocr.optJSONObject(i);
            LinearLayout c = UI.card(this);
            TextView time = UI.chip(this, "🖥 " + T.time(o.optDouble("t")), UI.TEAL_SOFT, UI.TEAL);
            time.setOnClickListener(v -> playAt(o.optDouble("t")));
            LinearLayout r = UI.row(this);
            r.addView(time);
            c.addView(r);
            JSONArray f = o.optJSONArray("fresh");
            StringBuilder sb = new StringBuilder();
            if (f != null) for (int k = 0; k < f.length(); k++) sb.append(f.optString(k)).append('\n');
            TextView t = UI.text(this, sb.toString().trim(), 14, UI.INK, false);
            t.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
            t.setTextIsSelectable(true);
            c.addView(t, UI.margins(this, 0, 6, 0, 0));
            l.addView(c);
        }
    }

    // ---------------- files ----------------

    private void renderFiles() {
        LinearLayout l = scrollBody();
        LinearLayout docs = UI.card(this);
        docs.addView(UI.title(this, "📄 " + T.s("المحضر والنص", "Minutes & transcript")));
        docs.addView(fileRow("PDF", T.s("المحضر كاملًا مع النص بالتوقيت", "Full minutes with timed transcript"), "pdf"));
        docs.addView(fileRow("Word", T.s("ملف DOCX قابل للتحرير", "Editable DOCX"), "docx"));
        docs.addView(fileRow(T.s("نص", "Text"), T.s("ملف TXT بسيط", "Plain TXT"), "txt"));
        docs.addView(fileRow(T.s("ترجمة", "Subtitles"), T.s("ملف SRT بتوقيت كل جملة", "SRT with sentence timing"), "srt"));
        l.addView(docs);

        LinearLayout media = UI.card(this);
        media.addView(UI.title(this, "🎞 " + T.s("التسجيل", "Recording")));
        String v = meta.optString("video");
        File video = v.isEmpty() ? null : new File(dir, v);
        if (video != null && video.exists()) {
            media.addView(UI.text(this, T.s("فيديو الشاشة مع الصوت · ", "Screen video with sound · ") + T.size(video.length()), 13, UI.MUTED, false));
            media.addView(mediaButtons(video), UI.margins(this, 0, 6, 0, 10));
        }
        File m4a = new File(dir, Store.M4A);
        if (m4a.exists()) {
            media.addView(UI.text(this, T.s("الصوت (M4A) · ", "Audio (M4A) · ") + T.size(m4a.length()), 13, UI.MUTED, false));
            media.addView(mediaButtons(m4a), UI.margins(this, 0, 6, 0, 0));
        }
        if ((video == null || !video.exists()) && !m4a.exists())
            media.addView(UI.text(this, T.s("لا توجد ملفات وسائط لهذا المحضر.", "No media files for these minutes."), 13, UI.MUTED, false));
        l.addView(media);

        Button del = UI.button(this, T.s("حذف هذا المحضر", "Delete these minutes"), UI.CORAL_SOFT, UI.CORAL);
        del.setOnClickListener(x -> new AlertDialog.Builder(this)
                .setTitle(T.s("حذف المحضر؟", "Delete?"))
                .setMessage(T.s("سيُحذف التسجيل والنص والملخص نهائيًا من الهاتف.", "Recording, transcript and summary will be deleted."))
                .setPositiveButton(T.s("حذف", "Delete"), (d, w) -> { releasePlayer(); Store.delete(this, id); finish(); })
                .setNegativeButton(T.s("إلغاء", "Cancel"), null).show());
        l.addView(del, UI.margins(this, 0, 8, 0, 0));
    }

    private View fileRow(String name, String desc, String kind) {
        LinearLayout r = UI.row(this);
        r.setPadding(0, UI.dp(this, 6), 0, UI.dp(this, 6));
        LinearLayout t = UI.col(this);
        t.addView(UI.text(this, name, 15, UI.INK, true));
        t.addView(UI.text(this, desc, 12, UI.MUTED, false));
        r.addView(t, UI.weight(1));
        Button save = UI.soft(this, T.s("حفظ", "Save"));
        save.setOnClickListener(v -> export(kind, false));
        Button share = UI.primary(this, T.s("مشاركة", "Share"));
        share.setOnClickListener(v -> export(kind, true));
        r.addView(save);
        r.addView(UI.gap(this, 6));
        r.addView(share);
        return r;
    }

    private View mediaButtons(File f) {
        LinearLayout r = UI.row(this);
        Button open = UI.soft(this, T.s("تشغيل", "Play"));
        open.setOnClickListener(v -> FilesProvider.open(this, f));
        Button save = UI.soft(this, T.s("حفظ في الجهاز", "Save to device"));
        save.setOnClickListener(v -> saveFile(f));
        Button share = UI.primary(this, T.s("مشاركة", "Share"));
        share.setOnClickListener(v -> FilesProvider.share(this, f, T.s("مشاركة", "Share")));
        r.addView(open, UI.weight(1));
        r.addView(UI.gap(this, 6));
        r.addView(save, UI.weight(1.3f));
        r.addView(UI.gap(this, 6));
        r.addView(share, UI.weight(1));
        return r;
    }

    private void saveFile(File f) {
        new Thread(() -> {
            String msg;
            try { msg = T.s("حُفظ في: ", "Saved to: ") + FilesProvider.saveToDevice(this, f); }
            catch (Exception e) { msg = T.s("تعذّر الحفظ: ", "Save failed: ") + e.getMessage(); }
            String m = msg;
            h.post(() -> toast(m));
        }).start();
    }

    private void export(String kind, boolean share) {
        new Thread(() -> {
            try {
                File f;
                switch (kind) {
                    case "pdf": f = Exporter.pdf(this, dir, meta, summary, transcript, ocr); break;
                    case "docx": f = Exporter.docx(this, dir, meta, summary, transcript, ocr); break;
                    case "srt": f = Exporter.srt(this, dir, meta, transcript); break;
                    default: f = Exporter.txt(this, dir, meta, summary, transcript, ocr);
                }
                if (share) h.post(() -> FilesProvider.share(this, f, T.s("مشاركة المحضر", "Share minutes")));
                else {
                    String where = FilesProvider.saveToDevice(this, f);
                    h.post(() -> toast(T.s("حُفظ في: ", "Saved to: ") + where));
                }
            } catch (Exception e) {
                h.post(() -> toast(T.s("تعذّر التصدير: ", "Export failed: ") + e.getMessage()));
            }
        }).start();
    }

    // ---------------- player ----------------

    private View playerBar() {
        LinearLayout bar = UI.row(this);
        bar.setBackgroundColor(0xFF143B3C);
        bar.setPadding(UI.dp(this, 10), UI.dp(this, 4), UI.dp(this, 10), UI.dp(this, 6));
        playBtn = UI.button(this, "▶", 0xFF143B3C, 0xFFFFFFFF);
        playBtn.setContentDescription(T.s("تشغيل", "Play"));
        playBtn.setOnClickListener(v -> togglePlay());
        bar.addView(playBtn, new LinearLayout.LayoutParams(UI.dp(this, 52), UI.dp(this, 44)));
        seek = new SeekBar(this);
        seek.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            public void onProgressChanged(SeekBar s, int p, boolean fromUser) { if (fromUser && ensurePlayer()) { player.seekTo(p); updatePlayer(); } }
            public void onStartTrackingTouch(SeekBar s) { }
            public void onStopTrackingTouch(SeekBar s) { }
        });
        bar.addView(seek, UI.weight(1));
        playTime = UI.text(this, "00:00", 13, 0xFFFFFFFF, false);
        playTime.setTextDirection(View.TEXT_DIRECTION_LTR);
        bar.addView(playTime);
        return bar;
    }

    private File mediaFile() {
        File m4a = new File(dir, Store.M4A);
        if (m4a.exists()) return m4a;
        String v = meta.optString("video");
        if (!v.isEmpty() && new File(dir, v).exists()) return new File(dir, v);
        String s = meta.optString("source");
        if (!s.isEmpty() && new File(dir, s).exists()) return new File(dir, s);
        return null;
    }

    private boolean ensurePlayer() {
        if (player != null) return true;
        File f = mediaFile();
        if (f == null) { toast(T.s("لا يوجد صوت لهذا المحضر.", "No audio for these minutes.")); return false; }
        try {
            player = new MediaPlayer();
            player.setDataSource(f.getAbsolutePath());
            player.prepare();
            seek.setMax(player.getDuration());
            player.setOnCompletionListener(mp -> playBtn.setText("▶"));
            return true;
        } catch (Exception e) {
            player = null;
            toast(e.getMessage());
            return false;
        }
    }

    private void togglePlay() {
        if (!ensurePlayer()) return;
        if (player.isPlaying()) { player.pause(); playBtn.setText("▶"); }
        else { player.start(); playBtn.setText("⏸"); }
        updatePlayer();
    }

    private void playAt(double sec) {
        if (!ensurePlayer()) return;
        player.seekTo((int) (sec * 1000), MediaPlayer.SEEK_CLOSEST);
        player.start();
        playBtn.setText("⏸");
        updatePlayer();
    }

    private void updatePlayer() {
        if (player == null) return;
        int pos = player.getCurrentPosition();
        seek.setProgress(pos);
        playTime.setText(T.time(pos / 1000.0) + " / " + T.time(player.getDuration() / 1000.0));
        int row = -1;
        double t = pos / 1000.0;
        for (int i = 0; i < transcript.length(); i++) {
            JSONObject s = transcript.optJSONObject(i);
            if (s.optDouble("s") <= t + 0.05) row = i; else break;
        }
        if (row != playingRow) { playingRow = row; if (adapter != null) adapter.notifyDataSetChanged(); }
    }

    private void releasePlayer() {
        if (player != null) { try { player.release(); } catch (Exception ignored) { } player = null; }
    }

    @Override
    protected void onDestroy() {
        h.removeCallbacksAndMessages(null);
        releasePlayer();
        super.onDestroy();
    }

    // ---------------- misc ----------------

    private void rename() {
        EditText e = UI.input(this, "", meta.optString("title"), false);
        e.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
        LinearLayout box = UI.col(this);
        box.setPadding(UI.dp(this, 18), UI.dp(this, 6), UI.dp(this, 18), 0);
        box.addView(e);
        new AlertDialog.Builder(this).setTitle(T.s("عنوان المحضر", "Title")).setView(box)
                .setPositiveButton(T.s("حفظ", "Save"), (d, w) -> {
                    try {
                        JSONObject m = Store.meta(this, id);
                        m.put("title", e.getText().toString().trim());
                        m.put("title_edited", true);
                        Store.saveMeta(this, m);
                        load();
                    } catch (Exception ignored) { }
                })
                .setNegativeButton(T.s("إلغاء", "Cancel"), null).show();
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_LONG).show();
    }
}
