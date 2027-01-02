package qa.mahdar;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.Set;

/** Shared actions on one set of minutes: share, copy, rename, delete. */
final class Act {
    private Act() {}

    static final String APK_URL = "https://github.com/munjiz-qa/munjiz-qa.github.io/releases/download/mahdar/PhoneRecorder.apk";

    /** Minutes as plain text, ready for WhatsApp, e-mail or notes. */
    static String summaryText(Context c, String id) {
        File dir = Store.dir(c, id);
        JSONObject meta = Store.meta(c, id);
        if (meta == null) return "";
        JSONObject sum = Store.jsonObject(new File(dir, Store.SUMMARY));
        JSONArray tr = Store.jsonArray(new File(dir, Store.TRANSCRIPT));
        JSONArray ocr = Store.jsonArray(new File(dir, Store.OCR));
        StringBuilder sb = new StringBuilder("📋 ").append(meta.optString("title")).append('\n');
        for (Exporter.Block b : Exporter.blocks(c, meta, sum, tr, ocr, false)) {
            if ("h1".equals(b.kind)) continue;
            if ("h2".equals(b.kind)) sb.append("\n*").append(b.text).append("*\n");
            else sb.append("li".equals(b.kind) ? "• " : "").append(b.text).append('\n');
        }
        return sb.toString().trim();
    }

    static String transcriptText(Context c, String id) {
        JSONArray tr = Store.jsonArray(new File(Store.dir(c, id), Store.TRANSCRIPT));
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < tr.length(); i++) {
            JSONObject s = tr.optJSONObject(i);
            sb.append('[').append(T.time(s.optDouble("s"))).append("] ").append(s.optString("t")).append('\n');
        }
        return sb.toString().trim();
    }

    static void shareText(Context c, String subject, String text) {
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_SUBJECT, subject).putExtra(Intent.EXTRA_TEXT, text);
        c.startActivity(Intent.createChooser(i, T.s("مشاركة", "Share")));
    }

    static void copy(Context c, String label, String text) {
        ((ClipboardManager) c.getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText(label, text));
        Toast.makeText(c, T.s("نُسخ إلى الحافظة", "Copied to clipboard"), Toast.LENGTH_SHORT).show();
    }

    static void sharePdf(Activity a, String id) {
        Handler h = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            try {
                File dir = Store.dir(a, id);
                JSONObject meta = Store.meta(a, id);
                File f = Exporter.pdf(a, dir, meta, Store.jsonObject(new File(dir, Store.SUMMARY)),
                        Store.jsonArray(new File(dir, Store.TRANSCRIPT)), Store.jsonArray(new File(dir, Store.OCR)));
                h.post(() -> FilesProvider.share(a, f, T.s("مشاركة المحضر", "Share minutes")));
            } catch (Exception e) {
                h.post(() -> Toast.makeText(a, T.s("تعذّر التصدير: ", "Export failed: ") + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    static void rename(Activity a, String id, Runnable done) {
        JSONObject meta = Store.meta(a, id);
        if (meta == null) return;
        EditText e = UI.input(a, "", meta.optString("title"), false);
        e.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
        LinearLayout box = UI.col(a);
        box.setPadding(UI.dp(a, 18), UI.dp(a, 6), UI.dp(a, 18), 0);
        box.addView(e);
        new AlertDialog.Builder(a).setTitle(T.s("عنوان المحضر", "Title")).setView(box)
                .setPositiveButton(T.s("حفظ", "Save"), (d, w) -> {
                    try {
                        JSONObject m = Store.meta(a, id);
                        m.put("title", e.getText().toString().trim());
                        m.put("title_edited", true);
                        Store.saveMeta(a, m);
                        if (done != null) done.run();
                    } catch (Exception ignored) { }
                })
                .setNegativeButton(T.s("إلغاء", "Cancel"), null).show();
    }

    static void delete(Activity a, String id, Runnable done) {
        JSONObject meta = Store.meta(a, id);
        new AlertDialog.Builder(a)
                .setTitle(T.s("حذف المحضر؟", "Delete these minutes?"))
                .setMessage((meta == null ? "" : meta.optString("title") + "\n")
                        + T.s("سيُحذف التسجيل والنص والملخص نهائيًا من الهاتف.", "The recording, transcript and summary will be deleted from this phone."))
                .setPositiveButton(T.s("حذف", "Delete"), (d, w) -> { Store.delete(a, id); if (done != null) done.run(); })
                .setNegativeButton(T.s("إلغاء", "Cancel"), null)
                .show();
    }

    /** Action items of one session, or an empty array. */
    static JSONArray actions(Context c, String id) {
        JSONObject sum = Store.jsonObject(new File(Store.dir(c, id), Store.SUMMARY));
        JSONArray a = sum == null ? null : sum.optJSONArray("actions");
        return a == null ? new JSONArray() : a;
    }

    static int openTasks(Context c, String id) {
        JSONArray a = actions(c, id);
        Set<Integer> done = Store.done(c, id);
        int n = 0;
        for (int i = 0; i < a.length(); i++) if (!done.contains(i)) n++;
        return n;
    }

    static String taskLine(Object o) {
        if (!(o instanceof JSONObject)) return String.valueOf(o);
        JSONObject a = (JSONObject) o;
        String s = a.optString("task");
        if (!a.optString("owner").isEmpty()) s += " — " + a.optString("owner");
        if (!a.optString("due").isEmpty()) s += " (" + a.optString("due") + ")";
        return s;
    }

    static void help(Activity a) {
        String body = T.s(
                "١) اختر «الشاشة والصوت» لاجتماعات Meet وTeams وZoom والمكالمات على الهاتف، أو «صوت فقط» للاجتماع الحضوري، أو «استيراد ملف» لتسجيل محفوظ.\n\n"
                        + "٢) أبلغ المشاركين ووافق على تنبيه الخصوصية، ثم انتقل إلى تطبيق الاجتماع. يبقى إشعار التسجيل ظاهرًا، ومنه توقف أو تنهي.\n\n"
                        + "٣) أثناء التسجيل اضغط «علامة» لتمييز لحظة مهمة تعود إليها لاحقًا.\n\n"
                        + "٤) بعد الإنهاء يُعدّ المحضر تلقائيًا: النص بتوقيت كل جملة، والملخص، والقرارات، والمهام، وما ظهر على الشاشة.\n\n"
                        + "٥) من المحضر: اضغط أي توقيت للاستماع، واضغط أي جملة لتعديلها، وشارك الملخص نصًا أو PDF أو Word، ونزّل فيديو الشاشة.\n\n"
                        + "٦) تبويب «المهام» يجمع مهام كل الاجتماعات؛ علّم ما أُنجز وشارك المتبقي.\n\n"
                        + "٧) لأعلى دقة في التفريغ أضف مفتاح Groq المجاني من الإعدادات.",
                "1) Choose “Screen + sound” for Meet, Teams, Zoom and calls on this phone, “Audio only” for in-person meetings, or “Import a file” for a saved recording.\n\n"
                        + "2) Tell participants and accept the privacy reminder, then switch to your meeting app. The recording notification stays visible; pause or finish from it.\n\n"
                        + "3) While recording, tap “Mark” to flag an important moment.\n\n"
                        + "4) When you finish, the minutes are prepared automatically: timed transcript, summary, decisions, tasks and on-screen text.\n\n"
                        + "5) In the minutes: tap any time to listen, tap any sentence to edit it, share as text, PDF or Word, and download the screen video.\n\n"
                        + "6) The Tasks tab gathers tasks from all meetings; tick what's done and share the rest.\n\n"
                        + "7) For the most accurate transcription add a free Groq key in Settings.");
        new AlertDialog.Builder(a).setTitle(T.s("طريقة الاستخدام", "How to use")).setMessage(body)
                .setPositiveButton(T.s("فهمت", "Got it"), null).show();
    }
}
