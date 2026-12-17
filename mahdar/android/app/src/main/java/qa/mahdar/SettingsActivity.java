package qa.mahdar;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;


import java.io.File;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;

public class SettingsActivity extends Activity {
    private final Handler h = new Handler(Looper.getMainLooper());
    private LinearLayout root;
    private TextView testResult;

    @Override
    protected void onCreate(Bundle b) {
        T.init(this);
        UI.setup(this);
        super.onCreate(b);
        LinearLayout outer = UI.col(this);
        LinearLayout top = UI.row(this);
        top.setBackground(UI.gradient(this, UI.HERO, UI.HERO2, 0));
        top.setPadding(UI.dp(this, 8), UI.dp(this, 10), UI.dp(this, 12), UI.dp(this, 10));
        TextView back = UI.icon(this, T.ar() ? "→" : "←", T.s("رجوع", "Back"), 0x22FFFFFF, 0xFFFFFFFF);
        back.setOnClickListener(v -> finish());
        top.addView(back);
        TextView tt = UI.text(this, T.s("الإعدادات", "Settings"), 19, 0xFFFFFFFF, true);
        tt.setPadding(UI.dp(this, 12), 0, 0, 0);
        top.addView(tt, UI.weight(1));
        outer.addView(top);
        ScrollView sv = new ScrollView(this);
        root = UI.col(this);
        int p = UI.dp(this, 16);
        root.setPadding(p, p, p, UI.dp(this, 40));
        sv.addView(root);
        outer.addView(sv, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(outer);
        build();
    }

    private void build() {
        root.removeAllViews();

        // ---- interface language
        LinearLayout lg = UI.card(this);
        lg.addView(UI.title(this, "🌐 " + T.s("لغة الواجهة", "Interface language")));
        Map<String, String> ui = new LinkedHashMap<>();
        ui.put("ar", "العربية");
        ui.put("en", "English");
        lg.addView(radios(ui, T.ar() ? "ar" : "en", v -> { Store.put(this, "ui_lang", v); T.init(this); recreate(); }));
        root.addView(lg);

        // ---- transcription
        LinearLayout stt = UI.card(this);
        stt.addView(UI.title(this, "🗣 " + T.s("تحويل الكلام إلى نص", "Speech to text")));
        stt.addView(UI.text(this, T.s("الأدق للعربية والإنجليزية: خدمة Groq (Whisper Large v3) بمفتاح مجاني. يُرسَل الصوت إلى الخدمة للتفريغ فقط. بدون مفتاح يُستخدم التعرّف المدمج في الهاتف إن توفر (أندرويد 13+).",
                "Most accurate for Arabic and English: Groq (Whisper Large v3) with a free key. Audio is sent to the service only to transcribe it. Without a key the phone's built-in recognizer is used when available (Android 13+)."), 13, UI.MUTED, false));
        Map<String, String> presets = new LinkedHashMap<>();
        presets.put("groq", "Groq " + T.s("(مجاني)", "(free)"));
        presets.put("openai", "OpenAI");
        presets.put("custom", T.s("خدمة أخرى", "Other"));
        String curBase = Store.get(this, "stt_base");
        String cur = curBase.contains("groq.com") ? "groq" : curBase.contains("api.openai.com") ? "openai" : "custom";
        EditText key = UI.input(this, T.s("مفتاح الخدمة (API key)", "API key"), Store.get(this, "stt_key"), true);
        EditText base = UI.input(this, "Base URL", curBase, false);
        EditText model = UI.input(this, T.s("النموذج", "Model"), Store.get(this, "stt_model"), false);
        stt.addView(radios(presets, cur, v -> {
            if ("groq".equals(v)) { base.setText("https://api.groq.com/openai/v1"); model.setText("whisper-large-v3"); }
            if ("openai".equals(v)) { base.setText("https://api.openai.com/v1"); model.setText("whisper-1"); }
        }), UI.margins(this, 0, 8, 0, 4));
        stt.addView(label(T.s("المفتاح", "Key")));
        stt.addView(key);
        Button getKey = UI.soft(this, T.s("احصل على مفتاح Groq مجانًا", "Get a free Groq key"));
        getKey.setOnClickListener(v -> startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://console.groq.com/keys"))));
        stt.addView(getKey, UI.margins(this, 0, 8, 0, 0));
        stt.addView(label(T.s("عنوان الخدمة", "Service URL")));
        stt.addView(base);
        stt.addView(label(T.s("نموذج التفريغ", "Transcription model")));
        stt.addView(model);
        stt.addView(label(T.s("لغة الكلام", "Spoken language")));
        Map<String, String> langs = new LinkedHashMap<>();
        langs.put("auto", T.s("تلقائي (عربي/إنجليزي)", "Auto (Arabic/English)"));
        langs.put("ar", T.s("العربية", "Arabic"));
        langs.put("en", "English");
        stt.addView(radios(langs, Store.get(this, "stt_lang"), v -> Store.put(this, "stt_lang", v)));
        root.addView(stt);

        // ---- summary
        LinearLayout ai = UI.card(this);
        ai.addView(UI.title(this, "🧠 " + T.s("الملخص الذكي", "Smart summary")));
        ai.addView(UI.text(this, T.s("يكتب محضرًا كاملًا: نقاط وقرارات ومهام بأصحابها ومواعيدها، مع دمج ما ظهر على الشاشة. بدون خدمة يُكتب ملخص على الجهاز.",
                "Writes full minutes: points, decisions, tasks with owners and dates, merged with the screen content. Without a service an on-device summary is used."), 13, UI.MUTED, false));
        Map<String, String> prov = new LinkedHashMap<>();
        prov.put("openai", T.s("Groq / متوافق OpenAI", "Groq / OpenAI-compatible"));
        prov.put("anthropic", "Claude (Anthropic)");
        prov.put("none", T.s("على الجهاز فقط", "On-device only"));
        LinearLayout provBox = UI.col(this);
        ai.addView(radios(prov, Store.get(this, "llm_provider"), v -> { Store.put(this, "llm_provider", v); fillProvider(provBox, v); }),
                UI.margins(this, 0, 8, 0, 4));
        ai.addView(provBox);
        fillProvider(provBox, Store.get(this, "llm_provider"));
        ai.addView(label(T.s("لغة الملخص", "Summary language")));
        Map<String, String> sl = new LinkedHashMap<>();
        sl.put("auto", T.s("مثل لغة الاجتماع", "Same as meeting"));
        sl.put("ar", T.s("العربية دائمًا", "Always Arabic"));
        sl.put("en", "English");
        ai.addView(radios(sl, Store.get(this, "summary_lang"), v -> Store.put(this, "summary_lang", v)));
        root.addView(ai);

        // ---- recording
        LinearLayout rec = UI.card(this);
        rec.addView(UI.title(this, "⏺ " + T.s("التسجيل", "Recording")));
        rec.addView(label(T.s("مصدر الصوت أثناء تسجيل الشاشة", "Sound source while recording the screen")));
        Map<String, String> src = new LinkedHashMap<>();
        src.put("auto", T.s("تلقائي: صوت الجهاز + الميكروفون (موصى به)", "Auto: device sound + mic (recommended)"));
        src.put("system", T.s("صوت الجهاز فقط", "Device sound only"));
        src.put("mic", T.s("الميكروفون فقط", "Microphone only"));
        rec.addView(radios(src, Store.get(this, "audio_source"), v -> Store.put(this, "audio_source", v)));
        rec.addView(UI.text(this, T.s("ملاحظة: تطبيقات المكالمات (Meet وTeams وZoom وواتساب والاتصال العادي) يحمي أندرويد صوتها من الالتقاط، فيلتقطه مسجل الهاتف من الميكروفون تلقائيًا؛ استخدم مكبر الصوت لأفضل نتيجة.",
                "Note: Android protects the sound of call apps (Meet, Teams, Zoom, WhatsApp, phone calls) from capture, so Phone Recorder records it from the mic automatically; use the speaker for best results."), 12, UI.MUTED, false));
        rec.addView(label(T.s("جودة فيديو الشاشة", "Screen video quality")));
        Map<String, String> q = new LinkedHashMap<>();
        q.put("480", "480p");
        q.put("720", "720p");
        q.put("1080", "1080p");
        rec.addView(radios(q, Store.get(this, "video_quality"), v -> Store.put(this, "video_quality", v)));
        CheckBox ocr = new CheckBox(this);
        ocr.setText(T.s("قراءة محتوى الشاشة (الشرائح والدردشة والأسماء) على الجهاز", "Read the screen (slides, chat, names) on-device"));
        ocr.setChecked(Store.flag(this, "ocr", true));
        ocr.setOnCheckedChangeListener((c, on) -> Store.setFlag(this, "ocr", on));
        rec.addView(ocr, UI.margins(this, 0, 8, 0, 0));
        rec.addView(label(T.s("قراءة الشاشة كل", "Read the screen every")));
        Map<String, String> ev = new LinkedHashMap<>();
        ev.put("10", T.s("10 ثوانٍ", "10 s"));
        ev.put("15", T.s("15 ثانية", "15 s"));
        ev.put("30", T.s("30 ثانية", "30 s"));
        rec.addView(radios(ev, Store.get(this, "ocr_every"), v -> Store.put(this, "ocr_every", v)));
        root.addView(rec);

        // ---- save + test
        Button save = UI.primary(this, T.s("حفظ واختبار الاتصال", "Save & test connection"));
        testResult = UI.text(this, "", 13, UI.INK, false);
        save.setOnClickListener(v -> {
            Store.put(this, "stt_key", key.getText().toString().trim());
            Store.put(this, "stt_base", base.getText().toString().trim());
            Store.put(this, "stt_model", model.getText().toString().trim());
            saveProvider(provBox);
            test();
        });
        root.addView(save, UI.margins(this, 0, 4, 0, 6));
        root.addView(testResult);

        // ---- privacy
        LinearLayout pr = UI.card(this);
        pr.addView(UI.title(this, "⚖️ " + T.s("الخصوصية والقانون", "Privacy & law")));
        pr.addView(UI.text(this, T.s("• أبلغ جميع الأطراف قبل التسجيل واحصل على موافقتهم؛ تسجيل الآخرين دون علمهم مخالف للقانون في كثير من الدول ومنها قطر.\n• تبقى التسجيلات والمحاضر على هاتفك فقط، ولا يُرسل شيء إلا إلى خدمة التفريغ/التلخيص التي تختارها وبمفتاحك.\n• يظهر إشعار التسجيل طوال المدة، ويمكنك الإيقاف من الإشعار أو من «الإعدادات السريعة».\n• احذف أي محضر بالضغط المطوّل عليه في القائمة.",
                "• Tell everyone and get consent before recording; recording people without their knowledge is illegal in many countries, including Qatar.\n• Recordings and minutes stay on your phone; nothing is sent except to the transcription/summary service you choose, with your key.\n• The recording notification stays visible; stop from the notification or Quick Settings.\n• Delete any minutes by long-pressing them in the list."), 13, UI.INK, false));
        root.addView(pr);

        String ver = "";
        try { ver = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception ignored) { }
        TextView about = UI.text(this, T.s("مسجل الهاتف ", "Phone Recorder ") + ver + T.s(" · لتغيير لغة التطبيق: إعدادات الهاتف ← التطبيقات ← مسجل الهاتف ← اللغة.", " · App language: phone Settings → Apps → Phone Recorder → Language."), 12, UI.MUTED, false);
        root.addView(about, UI.margins(this, 4, 8, 4, 0));
    }

    private EditText llmKey, llmBase, llmModel;

    private void fillProvider(LinearLayout box, String p) {
        box.removeAllViews();
        llmKey = llmBase = llmModel = null;
        if ("none".equals(p)) return;
        if ("anthropic".equals(p)) {
            box.addView(label(T.s("مفتاح Anthropic", "Anthropic key")));
            llmKey = UI.input(this, "sk-ant-…", Store.get(this, "anthropic_key"), true);
            box.addView(llmKey);
            box.addView(label(T.s("النموذج", "Model")));
            llmModel = UI.input(this, "", Store.get(this, "anthropic_model"), false);
            box.addView(llmModel);
            return;
        }
        box.addView(label(T.s("المفتاح (اتركه فارغًا لاستخدام مفتاح التفريغ نفسه)", "Key (leave empty to reuse the transcription key)")));
        llmKey = UI.input(this, "", Store.get(this, "llm_key"), true);
        box.addView(llmKey);
        box.addView(label(T.s("عنوان الخدمة", "Service URL")));
        llmBase = UI.input(this, "", Store.get(this, "llm_base"), false);
        box.addView(llmBase);
        box.addView(label(T.s("النموذج", "Model")));
        llmModel = UI.input(this, "", Store.get(this, "llm_model"), false);
        box.addView(llmModel);
    }

    private void saveProvider(LinearLayout box) {
        String p = Store.get(this, "llm_provider");
        if ("anthropic".equals(p)) {
            if (llmKey != null) Store.put(this, "anthropic_key", llmKey.getText().toString().trim());
            if (llmModel != null) Store.put(this, "anthropic_model", llmModel.getText().toString().trim());
        } else if ("openai".equals(p)) {
            if (llmKey != null) Store.put(this, "llm_key", llmKey.getText().toString().trim());
            if (llmBase != null) Store.put(this, "llm_base", llmBase.getText().toString().trim());
            if (llmModel != null) Store.put(this, "llm_model", llmModel.getText().toString().trim());
        }
    }

    private void test() {
        testResult.setText(T.s("جارٍ الاختبار…", "Testing…"));
        new Thread(() -> {
            StringBuilder sb = new StringBuilder();
            if (Transcriber.cloudReady(this)) {
                try {
                    File f = new File(getCacheDir(), "test.wav");
                    short[] pcm = new short[Wav.RATE];
                    for (int i = 0; i < pcm.length; i++) pcm[i] = (short) (Math.sin(i * 2 * Math.PI * 440 / Wav.RATE) * 3000);
                    Wav.writeFile(f, pcm);
                    Map<String, String> hd = new HashMap<>();
                    hd.put("Authorization", "Bearer " + Store.sttKey(this));
                    Map<String, String> fields = new LinkedHashMap<>();
                    fields.put("model", Store.get(this, "stt_model"));
                    fields.put("response_format", "json");
                    Http.postMultipart(Store.get(this, "stt_base").replaceAll("/+$", "") + "/audio/transcriptions", hd, fields, "file", f, "audio/wav");
                    sb.append(T.s("✅ خدمة التفريغ تعمل.", "✅ Transcription works."));
                } catch (Exception e) {
                    sb.append(T.s("❌ خدمة التفريغ: ", "❌ Transcription: ")).append(e.getMessage());
                }
            } else sb.append(T.s("ℹ️ لم يُضف مفتاح التفريغ بعد.", "ℹ️ No transcription key yet."));
            sb.append('\n');
            if (Summarizer.aiReady(this)) {
                try {
                    String r = Summarizer.call(this, "anthropic".equals(Store.get(this, "llm_provider")),
                            "Reply with the single word OK.", "ping", 20);
                    sb.append(T.s("✅ الملخص الذكي يعمل.", "✅ Smart summary works.")).append(r.length() > 0 ? "" : "");
                } catch (Exception e) {
                    sb.append(T.s("❌ الملخص الذكي: ", "❌ Smart summary: ")).append(e.getMessage());
                }
            } else sb.append(T.s("ℹ️ الملخص يعمل على الجهاز.", "ℹ️ Summary runs on-device."));
            h.post(() -> testResult.setText(sb.toString()));
        }).start();
    }

    private TextView label(String s) {
        TextView t = UI.text(this, s, 13, UI.TEAL, true);
        t.setPadding(0, UI.dp(this, 10), 0, UI.dp(this, 4));
        return t;
    }

    interface Pick { void on(String v); }

    private View radios(Map<String, String> options, String current, Pick pick) {
        RadioGroup g = new RadioGroup(this);
        for (Map.Entry<String, String> e : options.entrySet()) {
            RadioButton r = new RadioButton(this);
            r.setText(e.getValue());
            r.setId(View.generateViewId());
            r.setTag(e.getKey());
            r.setTextSize(14);
            g.addView(r);
            if (e.getKey().equals(current)) r.setChecked(true);
        }
        g.setOnCheckedChangeListener((grp, idChecked) -> {
            View v = grp.findViewById(idChecked);
            if (v != null) pick.on((String) v.getTag());
        });
        return g;
    }
}
