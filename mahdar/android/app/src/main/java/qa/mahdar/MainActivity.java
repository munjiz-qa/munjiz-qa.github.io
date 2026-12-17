package qa.mahdar;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.ProgressDialog;
import android.app.StatusBarManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.drawable.Icon;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.PopupMenu;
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
import java.util.Calendar;
import java.util.Collections;
import java.util.List;
import java.util.Set;

/** Home, library, tasks and more, with a bottom navigation bar. */
public class MainActivity extends Activity {
    static final int REQ_PROJECTION = 11, REQ_PERMS = 12, REQ_IMPORT = 13;

    private final Handler h = new Handler(Looper.getMainLooper());
    private String pendingMode;
    private String lastSignature = "";
    /** The once-a-second refresh; only this is cancelled on pause, so import results are never lost. */
    private final Runnable tick = this::refresh;

    private FrameLayout content;
    private LinearLayout nav;
    private String tab = "home";
    // containers of the current tab (null when not shown)
    private LinearLayout banner, recordBox, statsBox, listBox;
    // library state
    private String query = "", filter = "all", sort = "new";
    // tasks state
    private String taskFilter = "open";

    @Override
    protected void onCreate(Bundle b) {
        T.init(this);
        UI.setup(this);
        super.onCreate(b);
        RecorderService.createChannel(this);
        if (b != null) tab = b.getString("tab", "home");
        LinearLayout root = UI.col(this);
        root.setBackgroundColor(UI.PAPER);
        setContentView(root);
        root.addView(header());
        content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        nav = UI.row(this);
        nav.setBackgroundColor(UI.CARD);
        nav.setElevation(UI.dp(this, 8));
        nav.setPadding(UI.dp(this, 6), UI.dp(this, 6), UI.dp(this, 6), UI.dp(this, 8));
        root.addView(nav);
        handleShare(getIntent());
        show(tab);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString("tab", tab);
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
        if (UI.changed(this)) { recreate(); return; }
        lastSignature = "";
        refresh();
    }

    @Override
    protected void onPause() {
        super.onPause();
        h.removeCallbacks(tick);
    }

    private void refresh() {
        if (banner != null) renderBanner();
        if (recordBox != null) renderRecord();
        renderData();
        h.removeCallbacks(tick);
        h.postDelayed(tick, 1000);
    }

    // ---------------- header + navigation ----------------

    private View header() {
        LinearLayout head = UI.row(this);
        head.setBackground(UI.gradient(this, UI.HERO, UI.HERO2, 0));
        head.setPadding(UI.dp(this, 14), UI.dp(this, 12), UI.dp(this, 10), UI.dp(this, 12));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher);
        head.addView(logo, new LinearLayout.LayoutParams(UI.dp(this, 42), UI.dp(this, 42)));
        LinearLayout names = UI.col(this);
        names.setPadding(UI.dp(this, 10), 0, UI.dp(this, 6), 0);
        names.addView(UI.text(this, T.s("مسجل الهاتف", "Phone Recorder"), 20, UI.ON_HERO, true));
        names.addView(UI.text(this, T.s("سجّل · فرّغ · لخّص", "Record · Transcribe · Summarize"), 12, 0xFFBFE3DF, false));
        head.addView(names, UI.weight(1));
        TextView lang = UI.icon(this, T.ar() ? "EN" : "ع", T.s("English", "العربية"), 0x33FFFFFF, 0xFFFFFFFF);
        lang.setTextSize(14);
        lang.setOnClickListener(v -> { Store.put(this, "ui_lang", T.ar() ? "en" : "ar"); recreate(); });
        head.addView(lang);
        head.addView(UI.gap(this, 6));
        TextView theme = UI.icon(this, UI.dark ? "☀" : "☾", T.s("تبديل المظهر", "Toggle theme"), 0x33FFFFFF, 0xFFFFFFFF);
        theme.setOnClickListener(v -> { Store.put(this, "theme", UI.dark ? "light" : "dark"); recreate(); });
        head.addView(theme);
        head.addView(UI.gap(this, 6));
        TextView gear = UI.icon(this, "⚙", T.s("الإعدادات", "Settings"), 0x33FFFFFF, 0xFFFFFFFF);
        gear.setOnClickListener(v -> startActivity(new Intent(this, SettingsActivity.class)));
        head.addView(gear);
        return head;
    }

    private void buildNav() {
        nav.removeAllViews();
        String[][] items = {{"home", "⌂", T.s("الرئيسية", "Home")}, {"library", "☰", T.s("المحاضر", "Minutes")},
                {"tasks", "☑", T.s("المهام", "Tasks")}, {"more", "⋯", T.s("المزيد", "More")}};
        for (String[] it : items) {
            boolean on = it[0].equals(tab);
            LinearLayout b = UI.col(this);
            b.setGravity(Gravity.CENTER);
            b.setPadding(0, UI.dp(this, 4), 0, UI.dp(this, 4));
            TextView g = UI.text(this, it[1], 20, on ? UI.TEAL : UI.MUTED, true);
            g.setGravity(Gravity.CENTER);
            g.setBackground(on ? UI.round(UI.TEAL_SOFT, UI.dp(this, 16)) : null);
            g.setPadding(UI.dp(this, 18), UI.dp(this, 2), UI.dp(this, 18), UI.dp(this, 2));
            b.addView(g);
            TextView l = UI.text(this, it[2], 12, on ? UI.TEAL : UI.MUTED, on);
            l.setGravity(Gravity.CENTER);
            b.addView(l);
            b.setContentDescription(it[2]);
            UI.tappable(b, UI.CARD, UI.dp(this, 14));
            b.setOnClickListener(v -> show(it[0]));
            nav.addView(b, UI.weight(1));
        }
    }

    private void show(String t) {
        tab = t;
        View focus = getCurrentFocus();
        if (focus != null) ((android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(focus.getWindowToken(), 0);
        buildNav();
        content.removeAllViews();
        banner = recordBox = statsBox = listBox = null;
        lastSignature = "";
        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        LinearLayout root = UI.col(this);
        int p = UI.dp(this, 16);
        root.setPadding(p, p, p, UI.dp(this, 28));
        sv.addView(root);
        content.addView(sv);
        switch (t) {
            case "library": buildLibrary(root); break;
            case "tasks": buildTasks(root); break;
            case "more": buildMore(root); break;
            default: buildHome(root);
        }
        refresh();
    }

    // ---------------- home ----------------

    private void buildHome(LinearLayout root) {
        // greeting
        LinearLayout hero = UI.col(this);
        int hr = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        String greet = hr < 12 ? T.s("صباح الخير", "Good morning") : T.s("مساء الخير", "Good evening");
        hero.addView(UI.text(this, greet + " 👋", 22, UI.INK, true));
        hero.addView(UI.text(this, T.s("ماذا نسجّل اليوم؟ اختر نوع التسجيل وسيُعدّ المحضر تلقائيًا.",
                "What are we recording today? Pick a mode and the minutes are prepared automatically."), 13.5f, UI.MUTED, false));
        root.addView(hero, UI.margins(this, 2, 0, 2, 14));

        if (!Store.flag(this, "onboarded", false)) root.addView(welcomeCard());
        banner = UI.col(this);
        root.addView(banner);
        recordBox = UI.col(this);
        root.addView(recordBox);
        statsBox = UI.row(this);
        root.addView(statsBox, UI.margins(this, 0, 2, 0, 12));

        LinearLayout r = UI.row(this);
        r.addView(UI.text(this, T.s("آخر المحاضر", "Recent minutes"), 17, UI.INK, true), UI.weight(1));
        TextView all = UI.text(this, T.s("عرض الكل", "See all"), 14, UI.TEAL, true);
        all.setPadding(UI.dp(this, 10), UI.dp(this, 6), UI.dp(this, 10), UI.dp(this, 6));
        all.setOnClickListener(v -> show("library"));
        r.addView(all);
        root.addView(r, UI.margins(this, 4, 4, 4, 6));
        listBox = UI.col(this);
        root.addView(listBox);
    }

    private View welcomeCard() {
        LinearLayout c = UI.card(this);
        c.setBackground(UI.gradient(this, UI.TEAL_SOFT, UI.CARD, 18));
        c.addView(UI.text(this, T.s("مرحبًا بك في مسجل الهاتف ✨", "Welcome to Phone Recorder ✨"), 16, UI.INK, true));
        String[] steps = {T.s("اختر نوع التسجيل: الشاشة والصوت، أو صوت فقط، أو استيراد ملف.", "Pick a mode: screen + sound, audio only, or import a file."),
                T.s("أبلغ المشاركين، ثم انتقل إلى تطبيق الاجتماع وأنهِ من الإشعار.", "Tell participants, switch to your meeting app, finish from the notification."),
                T.s("استلم المحضر: نص بالتوقيت، ملخص، قرارات ومهام، ونص الشاشة.", "Get the minutes: timed text, summary, decisions, tasks and screen text.")};
        for (int i = 0; i < steps.length; i++) {
            LinearLayout row = UI.row(this);
            row.setGravity(Gravity.TOP);
            TextView n = UI.text(this, String.valueOf(i + 1), 13, 0xFFFFFFFF, true);
            n.setGravity(Gravity.CENTER);
            n.setBackground(UI.round(UI.TEAL, UI.dp(this, 12)));
            row.addView(n, new LinearLayout.LayoutParams(UI.dp(this, 24), UI.dp(this, 24)));
            TextView t = UI.text(this, steps[i], 13.5f, UI.INK, false);
            t.setPadding(UI.dp(this, 10), 0, 0, 0);
            row.addView(t, UI.weight(1));
            c.addView(row, UI.margins(this, 0, 8, 0, 0));
        }
        LinearLayout btns = UI.row(this);
        Button ok = UI.primary(this, T.s("فهمت، لنبدأ", "Got it"));
        ok.setOnClickListener(v -> { Store.setFlag(this, "onboarded", true); show("home"); });
        Button help = UI.soft(this, T.s("الدليل الكامل", "Full guide"));
        help.setOnClickListener(v -> Act.help(this));
        btns.addView(ok, UI.weight(1));
        btns.addView(UI.gap(this, 8));
        btns.addView(help, UI.weight(1));
        c.addView(btns, UI.margins(this, 0, 12, 0, 0));
        return c;
    }

    private void renderStats(List<JSONObject> all) {
        statsBox.removeAllViews();
        double secs = 0;
        int open = 0;
        for (JSONObject m : all) {
            secs += m.optDouble("duration", 0);
            open += Act.openTasks(this, m.optString("id"));
        }
        statsBox.addView(stat(String.valueOf(all.size()), T.s("محضر", "minutes"), "library"), UI.weight(1));
        statsBox.addView(UI.gap(this, 8));
        statsBox.addView(stat(T.duration(secs), T.s("تسجيل", "recorded"), "library"), UI.weight(1));
        statsBox.addView(UI.gap(this, 8));
        statsBox.addView(stat(String.valueOf(open), T.s("مهمة مفتوحة", "open tasks"), "tasks"), UI.weight(1));
    }

    private View stat(String value, String label, String go) {
        LinearLayout c = UI.col(this);
        GradientDrawableHolder.card(this, c);
        c.setPadding(UI.dp(this, 12), UI.dp(this, 10), UI.dp(this, 12), UI.dp(this, 10));
        c.addView(UI.text(this, value, 19, UI.TEAL, true));
        c.addView(UI.text(this, label, 12, UI.MUTED, false));
        c.setOnClickListener(v -> show(go));
        c.setContentDescription(value + " " + label);
        return c;
    }

    /** Card background with ripple. */
    static final class GradientDrawableHolder {
        static void card(Activity a, View v) {
            android.graphics.drawable.GradientDrawable g = UI.round(UI.CARD, UI.dp(a, 16));
            g.setStroke(UI.dp(a, 1), UI.LINE);
            v.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(0x22000000), g, null));
            v.setClickable(true);
            v.setFocusable(true);
        }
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
        c.addView(UI.text(this, "💡 " + T.s("خطوة واحدة لتفعيل التفريغ الدقيق", "One step to enable accurate transcription"), 15, UI.INK, true));
        c.addView(UI.text(this, T.s("أضف مفتاحًا مجانيًا من Groq في الإعدادات ليُحوَّل الكلام العربي والإنجليزي إلى نص بتوقيت كل جملة. يعمل التسجيل والملخص على الجهاز دونه.",
                "Add a free Groq key in Settings to transcribe Arabic and English with per-sentence timing. Recording and the on-device summary work without it."), 13, UI.MUTED, false));
        Button go = UI.primary(this, T.s("إضافة المفتاح", "Add key"));
        go.setOnClickListener(v -> startActivity(new Intent(this, SettingsActivity.class)));
        c.addView(go, UI.margins(this, 0, 10, 0, 0));
        banner.addView(c);
    }

    // ---------------- record card ----------------

    private boolean shownRecording = false;
    private TextView liveTime, liveWarn, liveSrc, liveDot;
    private LinearLayout liveBars;
    private Button pauseBtn;

    private void renderRecord() {
        boolean rec = RecorderService.running;
        if (rec && shownRecording) { updateLive(); return; }
        if (!rec && !shownRecording && recordBox.getChildCount() > 0) return;
        shownRecording = rec;
        recordBox.removeAllViews();
        if (rec) {
            LinearLayout c = UI.card(this);
            c.setBackground(UI.gradient(this, UI.HERO, UI.HERO2, 20));
            LinearLayout top = UI.row(this);
            liveDot = UI.text(this, "●", 16, 0xFFFF5A4E, true);
            top.addView(liveDot);
            top.addView(UI.text(this, "  " + T.s("جارٍ التسجيل", "Recording"), 14, 0xFFFFB8A3, true), UI.weight(1));
            c.addView(top);
            liveTime = UI.text(this, "00:00", 46, 0xFFFFFFFF, true);
            liveTime.setTextDirection(View.TEXT_DIRECTION_LTR);
            c.addView(liveTime);
            liveSrc = UI.text(this, "", 13, 0xFFCFE3E1, false);
            c.addView(liveSrc);
            liveBars = UI.col(this);
            c.addView(liveBars, UI.margins(this, 0, 8, 0, 4));
            liveWarn = UI.text(this, "", 13, 0xFFFFD38A, true);
            c.addView(liveWarn);
            LinearLayout btns = UI.row(this);
            pauseBtn = UI.button(this, T.s("إيقاف مؤقت", "Pause"), 0x33FFFFFF, 0xFFFFFFFF);
            pauseBtn.setOnClickListener(v -> startService(new Intent(this, RecorderService.class).setAction(RecorderService.ACTION_PAUSE)));
            Button mark = UI.button(this, "📍 " + T.s("علامة", "Mark"), 0x33FFFFFF, 0xFFFFFFFF);
            mark.setOnClickListener(v -> addMark());
            Button stop = UI.button(this, T.s("إنهاء وتلخيص", "Finish & summarize"), UI.CORAL, 0xFFFFFFFF);
            stop.setOnClickListener(v -> startService(new Intent(this, RecorderService.class).setAction(RecorderService.ACTION_STOP)));
            btns.addView(pauseBtn, UI.weight(1));
            btns.addView(UI.gap(this, 8));
            btns.addView(mark, UI.weight(1));
            c.addView(btns, UI.margins(this, 0, 12, 0, 0));
            c.addView(stop, UI.margins(this, 0, 8, 0, 0));
            recordBox.addView(c);
            updateLive();
            return;
        }
        // main action: screen + sound
        LinearLayout main = UI.row(this);
        main.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(0x33FFFFFF),
                UI.gradient(this, UI.CORAL, 0xFFE0482A, 20), null));
        main.setClickable(true);
        main.setFocusable(true);
        main.setPadding(UI.dp(this, 16), UI.dp(this, 18), UI.dp(this, 16), UI.dp(this, 18));
        TextView dot = UI.text(this, "⏺", 26, 0xFFFFFFFF, true);
        dot.setGravity(Gravity.CENTER);
        dot.setBackground(UI.round(0x33FFFFFF, UI.dp(this, 28)));
        main.addView(dot, new LinearLayout.LayoutParams(UI.dp(this, 56), UI.dp(this, 56)));
        LinearLayout txt = UI.col(this);
        txt.setPadding(UI.dp(this, 14), 0, UI.dp(this, 4), 0);
        txt.addView(UI.text(this, T.s("الشاشة والصوت", "Screen + sound"), 19, 0xFFFFFFFF, true));
        txt.addView(UI.text(this, T.s("Meet · Teams · Zoom · المكالمات — فيديو الشاشة وصوت الجهاز والميكروفون وقراءة الشرائح",
                "Meet · Teams · Zoom · calls — screen video, device sound, mic and slide reading"), 12.5f, 0xFFFFE6DD, false));
        main.addView(txt, UI.weight(1));
        main.setContentDescription(T.s("الشاشة والصوت", "Screen + sound"));
        main.setOnClickListener(v -> begin("screen"));
        recordBox.addView(main, UI.margins(this, 0, 0, 0, 10));

        LinearLayout two = UI.row(this);
        two.addView(smallTile("audio", "🎙", T.s("صوت فقط", "Audio only"), T.s("حضوري · مكبر صوت · مذكرة", "In person · speaker · memo")), UI.weight(1));
        two.addView(UI.gap(this, 10));
        two.addView(smallTile("import", "📂", T.s("استيراد ملف", "Import a file"), T.s("تسجيل مكالمة · Zoom · رسالة", "Call · Zoom · voice note")), UI.weight(1));
        recordBox.addView(two, UI.margins(this, 0, 0, 0, 10));
        TextView legal = UI.text(this, "⚖️ " + T.s("أبلغ جميع الأطراف قبل تسجيل أي اجتماع أو مكالمة؛ فذلك واجب قانوني في كثير من الدول ومنها قطر.",
                "Tell everyone before recording any meeting or call; it is a legal duty in many countries, including Qatar."), 12, UI.MUTED, false);
        recordBox.addView(legal, UI.margins(this, 4, 0, 4, 12));
    }

    private View smallTile(String mode, String glyph, String name, String desc) {
        LinearLayout t = UI.col(this);
        GradientDrawableHolder.card(this, t);
        t.setPadding(UI.dp(this, 14), UI.dp(this, 14), UI.dp(this, 14), UI.dp(this, 14));
        TextView g = UI.text(this, glyph, 22, UI.TEAL, false);
        g.setGravity(Gravity.CENTER);
        g.setBackground(UI.round(UI.TEAL_SOFT, UI.dp(this, 22)));
        t.addView(g, new LinearLayout.LayoutParams(UI.dp(this, 44), UI.dp(this, 44)));
        t.addView(UI.text(this, name, 15.5f, UI.INK, true), UI.margins(this, 0, 8, 0, 0));
        t.addView(UI.text(this, desc, 12, UI.MUTED, false));
        t.setContentDescription(name);
        t.setOnClickListener(v -> begin(mode));
        return t;
    }

    private void addMark() {
        if (!RecorderService.mark(this)) toast(T.s("لا يوجد تسجيل جارٍ.", "No recording in progress."));
    }

    private void updateLive() {
        if (liveTime == null) return;
        liveTime.setText(T.time(RecorderService.seconds));
        liveDot.setAlpha(RecorderService.paused ? 0.4f : ((int) RecorderService.seconds % 2 == 0 ? 1f : 0.35f));
        String src = RecorderService.sources;
        liveSrc.setText((RecorderService.paused ? T.s("متوقف مؤقتًا · ", "Paused · ") : "")
                + T.s("المصادر: ", "Sources: ") + (src.isEmpty() ? "—" : src));
        liveWarn.setText(RecorderService.warning);
        liveWarn.setVisibility(RecorderService.warning.isEmpty() ? View.GONE : View.VISIBLE);
        pauseBtn.setText(RecorderService.paused ? T.s("استئناف", "Resume") : T.s("إيقاف مؤقت", "Pause"));
        if (liveBars.getChildCount() == 0) {
            if ("screen".equals(RecorderService.mode)) {
                liveBars.addView(UI.text(this, T.s("صوت الجهاز", "Device sound"), 11, 0xFFCFE3E1, false));
                liveBars.addView(UI.bar(this, 0, 0xFF6FD3C7));
            }
            liveBars.addView(UI.text(this, T.s("الميكروفون", "Microphone"), 11, 0xFFCFE3E1, false));
            liveBars.addView(UI.bar(this, 0, 0xFFFFB8A3));
        }
        int k = 1;
        if ("screen".equals(RecorderService.mode)) { setLevel((LinearLayout) liveBars.getChildAt(1), RecorderService.levelSystem); k = 3; }
        setLevel((LinearLayout) liveBars.getChildAt(k), RecorderService.levelMic);
    }

    private static void setLevel(LinearLayout track, float level) {
        if (track == null || track.getChildCount() < 2) return;
        ((LinearLayout.LayoutParams) track.getChildAt(0).getLayoutParams()).weight = Math.max(0.001f, level);
        ((LinearLayout.LayoutParams) track.getChildAt(1).getLayoutParams()).weight = Math.max(0.001f, 1 - level);
        track.requestLayout();
    }

    // ---------------- library ----------------

    private LinearLayout chipsBox;

    private void buildLibrary(LinearLayout root) {
        root.addView(UI.text(this, T.s("المحاضر", "Minutes"), 22, UI.INK, true));
        EditText search = UI.input(this, "🔍  " + T.s("ابحث في العناوين والملخصات والنصوص…", "Search titles, summaries and transcripts…"), query, false);
        search.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
        search.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            public void onTextChanged(CharSequence s, int a, int b, int c) { query = s.toString(); lastSignature = ""; renderData(); }
            public void afterTextChanged(Editable s) { }
        });
        root.addView(search, UI.margins(this, 0, 10, 0, 8));
        HorizontalScrollView hs = new HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        chipsBox = UI.row(this);
        hs.addView(chipsBox);
        root.addView(hs, UI.margins(this, 0, 0, 0, 10));
        renderChips();
        listBox = UI.col(this);
        root.addView(listBox);
    }

    private void renderChips() {
        chipsBox.removeAllViews();
        String[][] f = {{"all", T.s("الكل", "All")}, {"fav", "★ " + T.s("المفضلة", "Starred")}, {"ready", T.s("جاهزة", "Ready")},
                {"busy", T.s("قيد الإعداد", "Processing")}, {"screen", "⏺ " + T.s("شاشة", "Screen")}, {"audio", "🎙 " + T.s("صوت", "Audio")},
                {"import", "📂 " + T.s("مستورد", "Imported")}};
        TextView s = UI.pill(this, "⇅ " + (sort.equals("new") ? T.s("الأحدث", "Newest") : sort.equals("old") ? T.s("الأقدم", "Oldest") : T.s("الأطول", "Longest")), false);
        s.setOnClickListener(v -> { sort = sort.equals("new") ? "old" : sort.equals("old") ? "long" : "new"; renderChips(); lastSignature = ""; renderData(); });
        chipsBox.addView(s);
        for (String[] x : f) {
            chipsBox.addView(UI.gap(this, 6));
            TextView p = UI.pill(this, x[1], x[0].equals(filter));
            p.setOnClickListener(v -> { filter = x[0]; renderChips(); lastSignature = ""; renderData(); });
            chipsBox.addView(p);
        }
    }

    private boolean matches(JSONObject m) {
        String id = m.optString("id"), st = m.optString("status"), mode = m.optString("mode");
        switch (filter) {
            case "fav": if (!Store.fav(this, id)) return false; break;
            case "ready": if (!"ready".equals(st)) return false; break;
            case "busy": if (!("processing".equals(st) || "queued".equals(st) || "recording".equals(st))) return false; break;
            case "screen": case "audio": if (!filter.equals(mode)) return false; break;
            case "import": if (!("import".equals(mode) || "demo".equals(mode))) return false; break;
            default: break;
        }
        String q = query.trim().toLowerCase();
        if (q.isEmpty()) return true;
        if (m.optString("title").toLowerCase().contains(q)) return true;
        File dir = Store.dir(this, id);
        try {
            File s = new File(dir, Store.SUMMARY);
            if (s.exists() && Store.read(s).toLowerCase().contains(q)) return true;
            File t = new File(dir, Store.TRANSCRIPT);
            if (t.exists() && Store.read(t).toLowerCase().contains(q)) return true;
        } catch (Exception ignored) { }
        return false;
    }

    // ---------------- data-driven parts ----------------

    private void renderData() {
        if (listBox == null) return;
        List<JSONObject> all = Store.list(this);
        StringBuilder sig = new StringBuilder(tab).append(filter).append(sort).append(query).append(taskFilter).append(Store.userVersion(this));
        for (JSONObject m : all) sig.append(m.optString("id")).append(m.optString("status")).append(m.optInt("progress")).append(m.optString("title")).append(m.optString("stage"));
        if (sig.toString().equals(lastSignature)) return;
        lastSignature = sig.toString();
        listBox.removeAllViews();
        if ("tasks".equals(tab)) { renderTasks(all); return; }
        if (statsBox != null) renderStats(all);
        if (all.isEmpty()) {
            LinearLayout c = UI.card(this);
            c.setGravity(Gravity.CENTER_HORIZONTAL);
            TextView big = UI.text(this, "🗂", 34, UI.TEAL, false);
            big.setGravity(Gravity.CENTER);
            c.addView(big);
            TextView msg = UI.text(this, T.s("لا توجد محاضر بعد. سجّل اجتماعك الأول، أو اطّلع على محضر تجريبي لترى النتيجة.",
                    "No minutes yet. Record your first meeting, or open a sample to see the result."), 14, UI.MUTED, false);
            msg.setGravity(Gravity.CENTER);
            c.addView(msg);
            Button demo = UI.soft(this, T.s("عرض محضر تجريبي", "Open a sample"));
            demo.setOnClickListener(v -> createDemo());
            c.addView(demo, UI.margins(this, 0, 10, 0, 0));
            listBox.addView(c);
            return;
        }
        List<JSONObject> shown = new ArrayList<>();
        if ("home".equals(tab)) {
            for (int i = 0; i < Math.min(3, all.size()); i++) shown.add(all.get(i));
        } else {
            for (JSONObject m : all) if (matches(m)) shown.add(m);
            if ("old".equals(sort)) Collections.reverse(shown);
            if ("long".equals(sort)) Collections.sort(shown, (a, b) -> Double.compare(b.optDouble("duration", 0), a.optDouble("duration", 0)));
            listBox.addView(UI.text(this, shown.size() + T.s(" محضر", " minutes"), 12.5f, UI.MUTED, false), UI.margins(this, 4, 0, 4, 6));
            if (shown.isEmpty()) {
                listBox.addView(UI.text(this, T.s("لا نتائج مطابقة.", "No matching minutes."), 14, UI.MUTED, false), UI.margins(this, 4, 10, 4, 0));
                return;
            }
        }
        for (JSONObject m : shown) listBox.addView(sessionCard(m));
    }

    private View sessionCard(JSONObject m) {
        String id = m.optString("id");
        String status = m.optString("status");
        String mode = m.optString("mode");
        LinearLayout c = UI.card(this);
        GradientDrawableHolder.card(this, c);
        c.setPadding(UI.dp(this, 14), UI.dp(this, 12), UI.dp(this, 8), UI.dp(this, 12));
        LinearLayout top = UI.row(this);
        top.setGravity(Gravity.TOP);
        TextView ic = UI.text(this, "screen".equals(mode) ? "⏺" : "audio".equals(mode) ? "🎙" : "demo".equals(mode) ? "✨" : "📂", 18,
                "screen".equals(mode) ? UI.CORAL : UI.TEAL, false);
        ic.setGravity(Gravity.CENTER);
        ic.setBackground(UI.round("screen".equals(mode) ? UI.CORAL_SOFT : UI.TEAL_SOFT, UI.dp(this, 21)));
        top.addView(ic, new LinearLayout.LayoutParams(UI.dp(this, 42), UI.dp(this, 42)));
        LinearLayout mid = UI.col(this);
        mid.setPadding(UI.dp(this, 12), 0, UI.dp(this, 4), 0);
        TextView title = UI.text(this, m.optString("title"), 15.5f, UI.INK, true);
        title.setMaxLines(2);
        title.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
        mid.addView(title);
        mid.addView(UI.text(this, T.date(m.optLong("created")) + "  ·  " + T.time(m.optDouble("duration")), 12, UI.MUTED, false));
        LinearLayout chips = UI.row(this);
        chips.addView(statusChip(status));
        int open = Act.openTasks(this, id);
        if (open > 0) {
            chips.addView(UI.gap(this, 6));
            chips.addView(UI.chip(this, "☐ " + open + T.s(" مهام", " tasks"), UI.CORAL_SOFT, UI.CORAL));
        }
        mid.addView(chips, UI.margins(this, 0, 6, 0, 0));
        top.addView(mid, UI.weight(1));
        boolean fav = Store.fav(this, id);
        TextView star = UI.icon(this, fav ? "★" : "☆", fav ? T.s("إزالة من المفضلة", "Unstar") : T.s("إضافة إلى المفضلة", "Star"), 0x00000000, fav ? 0xFFF2B01E : UI.MUTED);
        star.setOnClickListener(v -> { Store.setFav(this, id, !fav); lastSignature = ""; renderData(); });
        top.addView(star);
        TextView more = UI.icon(this, "⋮", T.s("خيارات", "Options"), 0x00000000, UI.MUTED);
        more.setOnClickListener(v -> menu(v, id));
        top.addView(more);
        c.addView(top);
        if ("processing".equals(status) || "queued".equals(status)) {
            ProgressBar pb = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
            pb.setMax(100);
            pb.setProgress(m.optInt("progress"));
            pb.setIndeterminate("queued".equals(status));
            c.addView(pb, UI.margins(this, 0, 8, 6, 0));
            c.addView(UI.text(this, m.optString("stage"), 12, UI.TEAL, false));
        }
        if ("error".equals(status)) c.addView(UI.text(this, m.optString("error"), 12, UI.CORAL, false));
        c.setOnClickListener(v -> {
            if ("recording".equals(status) && RecorderService.running && id.equals(RecorderService.sessionId)) return;
            startActivity(new Intent(this, SessionActivity.class).putExtra("id", id));
        });
        c.setOnLongClickListener(v -> { menu(v, id); return true; });
        return c;
    }

    private void menu(View anchor, String id) {
        PopupMenu pm = new PopupMenu(this, anchor);
        pm.getMenu().add(0, 1, 0, T.s("فتح", "Open"));
        pm.getMenu().add(0, 2, 1, T.s("مشاركة الملخص نصًا", "Share summary as text"));
        pm.getMenu().add(0, 3, 2, T.s("مشاركة PDF", "Share PDF"));
        pm.getMenu().add(0, 4, 3, T.s("نسخ الملخص", "Copy summary"));
        pm.getMenu().add(0, 5, 4, T.s("إعادة التسمية", "Rename"));
        pm.getMenu().add(0, 6, 5, Store.fav(this, id) ? T.s("إزالة من المفضلة", "Unstar") : T.s("إضافة إلى المفضلة", "Star"));
        pm.getMenu().add(0, 7, 6, T.s("حذف", "Delete"));
        Runnable re = () -> { lastSignature = ""; renderData(); };
        pm.setOnMenuItemClickListener(it -> {
            switch (it.getItemId()) {
                case 1: startActivity(new Intent(this, SessionActivity.class).putExtra("id", id)); break;
                case 2: Act.shareText(this, T.s("محضر", "Minutes"), Act.summaryText(this, id)); break;
                case 3: Act.sharePdf(this, id); break;
                case 4: Act.copy(this, "minutes", Act.summaryText(this, id)); break;
                case 5: Act.rename(this, id, re); break;
                case 6: Store.setFav(this, id, !Store.fav(this, id)); re.run(); break;
                default: Act.delete(this, id, re);
            }
            return true;
        });
        pm.show();
    }

    private View statusChip(String s) {
        switch (s) {
            case "ready": return UI.chip(this, "✓ " + T.s("جاهز", "Ready"), UI.TEAL_SOFT, UI.TEAL);
            case "needs_stt": return UI.chip(this, T.s("بانتظار التفريغ", "Needs transcription"), UI.AMBER_SOFT, UI.AMBER_TEXT);
            case "error": return UI.chip(this, T.s("خطأ", "Error"), UI.CORAL_SOFT, UI.CORAL);
            case "recording": return UI.chip(this, "● " + T.s("يُسجَّل", "Recording"), UI.CORAL_SOFT, UI.CORAL);
            default: return UI.chip(this, T.s("قيد الإعداد", "Processing"), UI.AMBER_SOFT, UI.AMBER_TEXT);
        }
    }

    // ---------------- tasks ----------------

    private LinearLayout taskChips;

    private void buildTasks(LinearLayout root) {
        LinearLayout r = UI.row(this);
        r.addView(UI.text(this, T.s("المهام", "Tasks"), 22, UI.INK, true), UI.weight(1));
        Button share = UI.soft(this, "📤 " + T.s("مشاركة المفتوحة", "Share open"));
        share.setOnClickListener(v -> shareOpenTasks());
        r.addView(share);
        root.addView(r);
        root.addView(UI.text(this, T.s("كل المهام من جميع الاجتماعات في مكان واحد. علّم ما أُنجز.", "Every task from every meeting in one place. Tick what's done."), 13, UI.MUTED, false),
                UI.margins(this, 0, 2, 0, 10));
        taskChips = UI.row(this);
        root.addView(taskChips, UI.margins(this, 0, 0, 0, 10));
        renderTaskChips();
        listBox = UI.col(this);
        root.addView(listBox);
    }

    private void renderTaskChips() {
        taskChips.removeAllViews();
        String[][] f = {{"open", T.s("مفتوحة", "Open")}, {"done", T.s("منجزة", "Done")}, {"all", T.s("الكل", "All")}};
        for (String[] x : f) {
            TextView p = UI.pill(this, x[1], x[0].equals(taskFilter));
            p.setOnClickListener(v -> { taskFilter = x[0]; renderTaskChips(); lastSignature = ""; renderData(); });
            taskChips.addView(p);
            taskChips.addView(UI.gap(this, 6));
        }
    }

    private void renderTasks(List<JSONObject> all) {
        int total = 0, doneN = 0;
        for (JSONObject m : all) {
            String id = m.optString("id");
            JSONArray acts = Act.actions(this, id);
            if (acts.length() == 0) continue;
            Set<Integer> done = Store.done(this, id);
            LinearLayout c = null;
            for (int i = 0; i < acts.length(); i++) {
                boolean d = done.contains(i);
                total++;
                if (d) doneN++;
                if ("open".equals(taskFilter) && d) continue;
                if ("done".equals(taskFilter) && !d) continue;
                if (c == null) {
                    c = UI.card(this);
                    TextView t = UI.text(this, m.optString("title"), 14, UI.TEAL, true);
                    t.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
                    t.setOnClickListener(v -> startActivity(new Intent(this, SessionActivity.class).putExtra("id", id)));
                    c.addView(t);
                    c.addView(UI.text(this, T.date(m.optLong("created")), 11.5f, UI.MUTED, false), UI.margins(this, 0, 0, 0, 4));
                }
                c.addView(taskRow(id, i, acts.opt(i), d));
            }
            if (c != null) listBox.addView(c);
        }
        LinearLayout sum = UI.row(this);
        sum.addView(UI.text(this, T.s("أُنجز ", "Done ") + doneN + T.s(" من ", " of ") + total, 13, UI.MUTED, true), UI.weight(1));
        listBox.addView(sum, 0, UI.margins(this, 4, 0, 4, 6));
        if (total > 0) listBox.addView(UI.bar(this, total == 0 ? 0 : doneN / (float) total, UI.TEAL), 1, UI.margins(this, 4, 0, 4, 12));
        if (listBox.getChildCount() <= 2) {
            LinearLayout c = UI.card(this);
            c.setGravity(Gravity.CENTER_HORIZONTAL);
            TextView msg = UI.text(this, total == 0 ? T.s("لا توجد مهام بعد. ستظهر هنا مهام كل اجتماع تلقائيًا.", "No tasks yet. Each meeting's tasks appear here automatically.")
                    : T.s("لا مهام في هذا التصنيف 🎉", "Nothing here 🎉"), 14, UI.MUTED, false);
            msg.setGravity(Gravity.CENTER);
            c.addView(msg);
            listBox.addView(c);
        }
    }

    private View taskRow(String id, int idx, Object o, boolean done) {
        LinearLayout row = UI.row(this);
        row.setGravity(Gravity.TOP);
        CheckBox cb = new CheckBox(this);
        cb.setChecked(done);
        cb.setContentDescription(T.s("تم الإنجاز", "Done"));
        cb.setOnCheckedChangeListener((b, on) -> { Store.setDone(this, id, idx, on); lastSignature = ""; h.postDelayed(this::renderData, 250); });
        row.addView(cb);
        LinearLayout txt = UI.col(this);
        String task = o instanceof JSONObject ? ((JSONObject) o).optString("task") : String.valueOf(o);
        TextView t = UI.text(this, task, 14.5f, done ? UI.MUTED : UI.INK, false);
        if (done) t.setPaintFlags(t.getPaintFlags() | android.graphics.Paint.STRIKE_THRU_TEXT_FLAG);
        t.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
        txt.addView(t);
        if (o instanceof JSONObject) {
            JSONObject a = (JSONObject) o;
            String sub = "";
            if (!a.optString("owner").isEmpty()) sub += "👤 " + a.optString("owner");
            if (!a.optString("due").isEmpty()) sub += (sub.isEmpty() ? "" : "   ") + "📅 " + a.optString("due");
            if (!sub.isEmpty()) txt.addView(UI.text(this, sub, 12, UI.TEAL, true));
        }
        txt.setPadding(UI.dp(this, 4), UI.dp(this, 6), 0, UI.dp(this, 4));
        row.addView(txt, UI.weight(1));
        return row;
    }

    private void shareOpenTasks() {
        StringBuilder sb = new StringBuilder("☑ ").append(T.s("المهام المفتوحة", "Open tasks")).append('\n');
        int n = 0;
        for (JSONObject m : Store.list(this)) {
            String id = m.optString("id");
            JSONArray acts = Act.actions(this, id);
            Set<Integer> done = Store.done(this, id);
            StringBuilder part = new StringBuilder();
            for (int i = 0; i < acts.length(); i++) if (!done.contains(i)) { part.append("• ").append(Act.taskLine(acts.opt(i))).append('\n'); n++; }
            if (part.length() > 0) sb.append("\n*").append(m.optString("title")).append("*\n").append(part);
        }
        if (n == 0) { toast(T.s("لا توجد مهام مفتوحة.", "No open tasks.")); return; }
        Act.shareText(this, T.s("المهام المفتوحة", "Open tasks"), sb.toString().trim());
    }

    // ---------------- more ----------------

    private void buildMore(LinearLayout root) {
        root.addView(UI.text(this, T.s("المزيد", "More"), 22, UI.INK, true), UI.margins(this, 0, 0, 0, 10));

        LinearLayout look = UI.card(this);
        look.addView(UI.title(this, "🎨 " + T.s("المظهر واللغة", "Look & language")));
        look.addView(segment(T.s("لغة الواجهة", "Interface language"), "ui_lang", new String[][]{{"ar", "العربية"}, {"en", "English"}}, T.ar() ? "ar" : "en"));
        String th = Store.get(this, "theme");
        look.addView(segment(T.s("المظهر", "Theme"), "theme", new String[][]{{"system", T.s("تلقائي", "Auto")}, {"light", T.s("فاتح", "Light")}, {"dark", T.s("داكن", "Dark")}},
                th.isEmpty() ? "system" : th));
        String ts = Store.get(this, "text_size");
        look.addView(segment(T.s("حجم الخط", "Text size"), "text_size", new String[][]{{"normal", T.s("عادي", "Normal")}, {"large", T.s("كبير", "Large")}},
                ts.isEmpty() ? "normal" : ts));
        root.addView(look);

        LinearLayout tools = UI.card(this);
        tools.setPadding(UI.dp(this, 6), UI.dp(this, 6), UI.dp(this, 6), UI.dp(this, 6));
        tools.addView(link("⚙", T.s("إعدادات التفريغ والملخص", "Transcription & summary settings"), T.s("المفاتيح، اللغة، مصدر الصوت، جودة الفيديو", "Keys, language, audio source, video quality"),
                () -> startActivity(new Intent(this, SettingsActivity.class))));
        if (android.os.Build.VERSION.SDK_INT >= 33)
            tools.addView(link("⚡", T.s("زر التسجيل في الإعدادات السريعة", "Record button in Quick Settings"), T.s("ابدأ وأنهِ التسجيل بنقرة من أعلى الشاشة", "Start and finish with one tap from the top of the screen"),
                    this::addTile));
        tools.addView(link("✨", T.s("محضر تجريبي", "Sample minutes"), T.s("شاهد النتيجة دون تسجيل", "See the result without recording"), () -> { createDemo(); show("library"); }));
        tools.addView(link("❓", T.s("طريقة الاستخدام", "How to use"), T.s("خطوات سريعة لأفضل نتيجة", "Quick steps for the best result"), () -> Act.help(this)));
        tools.addView(link("🔒", T.s("الخصوصية والقانون", "Privacy & law"), T.s("تبقى المحاضر على هاتفك", "Minutes stay on your phone"), this::privacy));
        tools.addView(link("📤", T.s("مشاركة التطبيق", "Share the app"), T.s("أرسل رابط التحميل لزملائك", "Send the download link to colleagues"),
                () -> Act.shareText(this, T.s("مسجل الهاتف", "Phone Recorder"), T.s("مسجل الهاتف: سجّل اجتماعاتك ومكالماتك واحصل على محضر جاهز بالنص والملخص والمهام.\n", "Phone Recorder: record meetings and calls and get ready minutes with transcript, summary and tasks.\n") + Act.APK_URL)));
        root.addView(tools);

        LinearLayout about = UI.card(this);
        String ver = "";
        try { ver = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception ignored) { }
        about.addView(UI.text(this, T.s("مسجل الهاتف", "Phone Recorder") + "  ·  " + T.s("الإصدار ", "Version ") + ver, 14, UI.INK, true));
        about.addView(UI.text(this, T.s("المساحة المستخدمة: ", "Storage used: ") + T.size(Store.usedBytes(this)) + "  ·  " + Store.list(this).size() + T.s(" محضر", " minutes"), 12.5f, UI.MUTED, false));
        root.addView(about);
    }

    private View segment(String label, String key, String[][] opts, String cur) {
        LinearLayout box = UI.col(this);
        box.addView(UI.text(this, label, 13, UI.MUTED, true), UI.margins(this, 0, 6, 0, 6));
        LinearLayout r = UI.row(this);
        for (String[] o : opts) {
            TextView p = UI.pill(this, o[1], o[0].equals(cur));
            p.setOnClickListener(v -> {
                if (o[0].equals(cur)) return;
                Store.put(this, key, o[0]);
                T.init(this);
                tab = "more";
                recreate();
            });
            r.addView(p, UI.weight(1));
            r.addView(UI.gap(this, 6));
        }
        box.addView(r, UI.margins(this, 0, 0, 0, 6));
        return box;
    }

    private View link(String glyph, String name, String desc, Runnable go) {
        LinearLayout r = UI.row(this);
        UI.tappable(r, UI.CARD, UI.dp(this, 12));
        r.setPadding(UI.dp(this, 10), UI.dp(this, 10), UI.dp(this, 10), UI.dp(this, 10));
        TextView g = UI.text(this, glyph, 18, UI.TEAL, false);
        g.setGravity(Gravity.CENTER);
        g.setBackground(UI.round(UI.TEAL_SOFT, UI.dp(this, 19)));
        r.addView(g, new LinearLayout.LayoutParams(UI.dp(this, 38), UI.dp(this, 38)));
        LinearLayout t = UI.col(this);
        t.setPadding(UI.dp(this, 12), 0, UI.dp(this, 6), 0);
        t.addView(UI.text(this, name, 15, UI.INK, true));
        t.addView(UI.text(this, desc, 12, UI.MUTED, false));
        r.addView(t, UI.weight(1));
        r.addView(UI.text(this, T.ar() ? "‹" : "›", 22, UI.MUTED, false));
        r.setContentDescription(name);
        r.setOnClickListener(v -> go.run());
        return r;
    }

    private void addTile() {
        if (android.os.Build.VERSION.SDK_INT < 33) return;
        try {
            StatusBarManager sbm = getSystemService(StatusBarManager.class);
            sbm.requestAddTileService(new ComponentName(this, RecordTile.class), T.s("مسجل الهاتف", "Phone Recorder"),
                    Icon.createWithResource(this, R.drawable.ic_tile), getMainExecutor(),
                    r -> h.post(() -> toast(r == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED
                            ? T.s("الزر موجود في الإعدادات السريعة.", "Already in Quick Settings.")
                            : r == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED ? T.s("أُضيف الزر إلى الإعدادات السريعة.", "Added to Quick Settings.") : T.s("لم يُضف الزر.", "Not added."))));
        } catch (Exception e) {
            toast(T.s("اسحب الإعدادات السريعة واضغط تعديل ثم أضف «مسجل الهاتف».", "Open Quick Settings, tap edit and add “Phone Recorder”."));
        }
    }

    private void privacy() {
        new AlertDialog.Builder(this).setTitle(T.s("الخصوصية والقانون", "Privacy & law"))
                .setMessage(T.s("• أبلغ جميع الأطراف واحصل على موافقتهم قبل التسجيل؛ تسجيل الآخرين دون علمهم مخالف للقانون في كثير من الدول ومنها قطر.\n\n• تبقى التسجيلات والمحاضر على هاتفك، ولا يُرسل شيء إلا إلى خدمة التفريغ أو التلخيص التي تختارها بمفتاحك.\n\n• يظهر إشعار التسجيل طوال المدة، ويمكنك الإيقاف من الإشعار أو الإعدادات السريعة.\n\n• احذف أي محضر من قائمة الخيارات ⋮.",
                        "• Tell everyone and get consent before recording; recording people without their knowledge is illegal in many countries, including Qatar.\n\n• Recordings and minutes stay on your phone; nothing is sent except to the transcription or summary service you choose, with your key.\n\n• The recording notification stays visible; stop from it or from Quick Settings.\n\n• Delete any minutes from the ⋮ options menu."))
                .setPositiveButton(T.s("حسنًا", "OK"), null).show();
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
        String go = in.getStringExtra("nav");
        if (go != null) { in.removeExtra("nav"); tab = go; if (content != null) show(go); }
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
            if (content != null) renderData();
        } catch (Exception e) {
            toast(e.getMessage());
        }
    }
}
