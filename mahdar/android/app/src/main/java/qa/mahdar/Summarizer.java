package qa.mahdar;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** Minutes: key points, decisions, action items, questions, participants and on-screen highlights. */
public final class Summarizer {
    private Summarizer() {}

    public static boolean aiReady(Context c) {
        String p = Store.get(c, "llm_provider");
        if ("none".equals(p)) return false;
        if ("anthropic".equals(p)) return !Store.get(c, "anthropic_key").trim().isEmpty();
        return !Store.llmKey(c).isEmpty();
    }

    public static boolean isArabic(String s) {
        int ar = 0, lat = 0;
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch >= 0x0600 && ch <= 0x06FF) ar++;
            else if ((ch | 32) >= 'a' && (ch | 32) <= 'z') lat++;
        }
        return ar >= lat;
    }

    static String transcriptText(JSONArray tr) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < tr.length(); i++) {
            JSONObject s = tr.optJSONObject(i);
            sb.append('[').append(T.time(s.optDouble("s"))).append("] ").append(s.optString("t")).append('\n');
        }
        return sb.toString();
    }

    static String screenText(JSONArray ocr) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < ocr.length(); i++) {
            JSONObject o = ocr.optJSONObject(i);
            JSONArray f = o.optJSONArray("fresh");
            if (f == null) continue;
            sb.append('[').append(T.time(o.optDouble("t"))).append("] ");
            for (int k = 0; k < f.length(); k++) sb.append(f.optString(k)).append(" | ");
            sb.append('\n');
        }
        return sb.toString();
    }

    public static JSONObject run(Context c, JSONArray transcript, JSONArray ocr, String title) throws Exception {
        String tt = transcriptText(transcript);
        String st = screenText(ocr);
        String langPref = Store.get(c, "summary_lang");
        boolean arabic = "ar".equals(langPref) || (!"en".equals(langPref) && isArabic(tt + st));
        JSONObject local = local(transcript, ocr, arabic);
        if (!aiReady(c) || (tt.trim().isEmpty() && st.trim().isEmpty())) return local;
        boolean anthropic = "anthropic".equals(Store.get(c, "llm_provider"));
        int max = anthropic ? 180000 : 14000;
        String body = tt;
        if (tt.length() + st.length() > max) {
            // map: condense each part into dense notes, then reduce
            List<String> parts = split(tt, max - 2000);
            StringBuilder notes = new StringBuilder();
            for (String part : parts) {
                notes.append(call(c, anthropic,
                        "You condense a part of a meeting transcript into dense, faithful notes. Keep every fact, number, name, decision, task, owner and deadline, each with its [mm:ss] timestamp. Write in "
                                + (arabic ? "Arabic" : "English") + ". Plain lines only.",
                        part, 2500)).append('\n');
            }
            body = notes.toString();
            if (st.length() > max / 3) st = st.substring(0, max / 3);
        }
        String system = "You are an expert minutes writer. From the meeting or call transcript (with [mm:ss] timestamps) and the text read from the screen during it (slides, chat, participant names), write accurate minutes. "
                + "Never invent facts; use only what is said or shown. Merge useful on-screen information (slide titles, figures, chat messages, names) into the points. "
                + "Write every value in " + (arabic ? "Modern Standard Arabic" : "English") + ". "
                + "Reply with ONE JSON object only, no markdown, with these keys: "
                + "\"title\" (short, specific), \"overview\" (3-5 sentences), \"key_points\" (array of strings, each ending with its [mm:ss]), "
                + "\"decisions\" (array of strings with [mm:ss]), \"actions\" (array of objects {\"task\",\"owner\",\"due\",\"t\"} where t is mm:ss, empty string when unknown), "
                + "\"questions\" (open questions, array of strings), \"participants\" (array of names heard or shown), "
                + "\"screen\" (array of the most important on-screen items: slide titles, figures, chat messages), \"next_steps\" (array of strings).";
        String user = "Title: " + title + "\n\n=== TRANSCRIPT ===\n" + body + "\n=== SCREEN TEXT ===\n" + (st.isEmpty() ? "(none)" : st);
        String reply = call(c, anthropic, system, user, 6000);
        JSONObject ai = parseJson(reply);
        if (ai == null) {
            local.put("note", "AI reply was not valid JSON; local summary shown.");
            return local;
        }
        ai.put("engine", "ai");
        ai.put("model", anthropic ? Store.get(c, "anthropic_model") : Store.get(c, "llm_model"));
        if (!ai.has("participants") || ai.optJSONArray("participants") == null || ai.optJSONArray("participants").length() == 0)
            ai.put("participants", local.optJSONArray("participants"));
        return ai;
    }

    static List<String> split(String s, int size) {
        List<String> out = new ArrayList<>();
        String[] lines = s.split("\n");
        StringBuilder cur = new StringBuilder();
        for (String l : lines) {
            if (cur.length() + l.length() > size && cur.length() > 0) { out.add(cur.toString()); cur.setLength(0); }
            cur.append(l).append('\n');
        }
        if (cur.length() > 0) out.add(cur.toString());
        return out;
    }

    static JSONObject parseJson(String s) {
        if (s == null) return null;
        int a = s.indexOf('{'), b = s.lastIndexOf('}');
        if (a < 0 || b <= a) return null;
        try { return new JSONObject(s.substring(a, b + 1)); } catch (Exception e) { return null; }
    }

    static String call(Context c, boolean anthropic, String system, String user, int maxTokens) throws Exception {
        Map<String, String> h = new HashMap<>();
        if (anthropic) {
            h.put("x-api-key", Store.get(c, "anthropic_key").trim());
            h.put("anthropic-version", "2023-06-01");
            JSONObject body = new JSONObject();
            body.put("model", Store.get(c, "anthropic_model"));
            body.put("max_tokens", maxTokens);
            body.put("system", system);
            JSONArray msgs = new JSONArray();
            msgs.put(new JSONObject().put("role", "user").put("content", user));
            body.put("messages", msgs);
            JSONObject r = Http.postJson("https://api.anthropic.com/v1/messages", h, body);
            JSONArray content = r.optJSONArray("content");
            StringBuilder sb = new StringBuilder();
            if (content != null) for (int i = 0; i < content.length(); i++) {
                JSONObject part = content.optJSONObject(i);
                if ("text".equals(part.optString("type"))) sb.append(part.optString("text"));
            }
            return sb.toString();
        }
        h.put("Authorization", "Bearer " + Store.llmKey(c));
        JSONObject body = new JSONObject();
        body.put("model", Store.get(c, "llm_model"));
        body.put("temperature", 0.2);
        body.put("max_tokens", maxTokens);
        JSONArray msgs = new JSONArray();
        msgs.put(new JSONObject().put("role", "system").put("content", system));
        msgs.put(new JSONObject().put("role", "user").put("content", user));
        body.put("messages", msgs);
        String base = Store.get(c, "llm_base").replaceAll("/+$", "");
        JSONObject r = Http.postJson(base + "/chat/completions", h, body);
        return r.getJSONArray("choices").getJSONObject(0).getJSONObject("message").optString("content");
    }

    // ---------------- local (offline) minutes ----------------

    static final Pattern DECISION = Pattern.compile(
            "(قرر|قررنا|تقرر|اتفق|اتفقنا|تم الاتفاق|تمت الموافقة|وافق|اعتمد|نعتمد|تم اعتماد|حسم|decided|agreed|approved|resolved|we will go with)",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CHARACTER_CLASS);
    static final Pattern ACTION = Pattern.compile(
            "(?:^|[\\s،,.])[وف]?(سوف|سيقوم|ستقوم|سيتم|سأ\\p{L}{2,}|سن\\p{L}{3,}|يجب|لازم|مطلوب|المطلوب|نحتاج|يرجى|الرجاء|أرسل|ارسل|تجهيز|إعداد|بحلول|موعد التسليم)"
                    + "|\\b(will|shall|should|need to|needs to|must|action item|follow up on|deadline|by (monday|tuesday|wednesday|thursday|friday|saturday|sunday|next|tomorrow|end))\\b",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CHARACTER_CLASS);
    static final Pattern OWNER = Pattern.compile(
            "(?:سيقوم|ستقوم|يجب على|تتولى|يتولى|المسؤول|مسؤولية)\\s+(\\p{L}{3,})|\\b([A-Z][a-z]+) (?:will|should|must|needs to)\\b",
            Pattern.UNICODE_CHARACTER_CLASS);
    static final Pattern DUE = Pattern.compile(
            "(غدًا|غدا|بعد غد|الأسبوع القادم|الشهر القادم|نهاية الأسبوع|يوم (الأحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت)|tomorrow|next week|end of (the )?(week|month)|(on|by) (monday|tuesday|wednesday|thursday|friday|saturday|sunday))",
            Pattern.CASE_INSENSITIVE);
    static final Set<String> STOP = new HashSet<>(Arrays.asList(
            "في", "من", "على", "إلى", "الى", "عن", "مع", "هذا", "هذه", "ذلك", "التي", "الذي", "ان", "أن", "إن", "كان", "كانت", "ما", "لا", "نعم",
            "و", "او", "أو", "ثم", "هو", "هي", "نحن", "انا", "أنا", "يعني", "طيب", "يا", "كل", "قد", "لقد", "هل", "لم", "لن", "بعد", "قبل", "عند", "كما", "أيضا", "ايضا",
            "the", "a", "an", "and", "or", "to", "of", "in", "on", "for", "is", "are", "was", "were", "it", "that", "this", "we", "i", "you", "so", "be", "with",
            "as", "at", "by", "from", "have", "has", "do", "not", "yes", "ok", "okay", "uh", "um", "like", "just", "they", "our", "your"));

    public static JSONObject local(JSONArray tr, JSONArray ocr, boolean arabic) throws Exception {
        JSONObject o = new JSONObject();
        o.put("engine", "local");
        int n = tr.length();
        Map<String, Integer> freq = new HashMap<>();
        List<String[]> words = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            String[] ws = tr.optJSONObject(i).optString("t").toLowerCase().split("[^\\p{L}\\p{N}]+");
            words.add(ws);
            for (String w : ws) if (w.length() > 2 && !STOP.contains(w)) freq.merge(w, 1, Integer::sum);
        }
        // score sentences by informative words
        List<double[]> scored = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            double sc = 0;
            int cnt = 0;
            for (String w : words.get(i)) if (freq.containsKey(w)) { sc += Math.log(1 + freq.get(w)); cnt++; }
            if (cnt < 3) continue;
            scored.add(new double[]{sc / Math.sqrt(cnt), i});
        }
        Collections.sort(scored, (a, b) -> Double.compare(b[0], a[0]));
        int keep = Math.min(8, Math.max(3, n / 12));
        List<Integer> top = new ArrayList<>();
        for (int i = 0; i < Math.min(keep, scored.size()); i++) top.add((int) scored.get(i)[1]);
        Collections.sort(top);
        JSONArray points = new JSONArray(), decisions = new JSONArray(), actions = new JSONArray(), questions = new JSONArray();
        for (int i : top) points.put(line(tr.optJSONObject(i)));
        for (int i = 0; i < n; i++) {
            JSONObject s = tr.optJSONObject(i);
            String t = s.optString("t");
            if (DECISION.matcher(t).find() && decisions.length() < 10) decisions.put(line(s));
            else if (ACTION.matcher(t).find() && actions.length() < 12) {
                java.util.regex.Matcher m = DUE.matcher(t);
                java.util.regex.Matcher ow = OWNER.matcher(t);
                String owner = ow.find() ? (ow.group(1) != null ? ow.group(1) : ow.group(2)) : "";
                actions.put(new JSONObject().put("task", t).put("owner", owner).put("due", m.find() ? m.group() : "")
                        .put("t", T.time(s.optDouble("s"))));
            }
            if ((t.contains("?") || t.contains("؟")) && questions.length() < 8) questions.put(line(s));
        }
        // topics: most frequent words
        List<Map.Entry<String, Integer>> fl = new ArrayList<>(freq.entrySet());
        Collections.sort(fl, (a, b) -> b.getValue() - a.getValue());
        StringBuilder topics = new StringBuilder();
        for (int i = 0; i < Math.min(6, fl.size()); i++) { if (i > 0) topics.append(arabic ? "، " : ", "); topics.append(fl.get(i).getKey()); }
        double dur = n > 0 ? tr.optJSONObject(n - 1).optDouble("e") : 0;
        String overview = arabic
                ? "ملخص تلقائي على الجهاز لتسجيل مدته " + T.time(dur) + "، وعدد جمله " + n + ". أبرز المحاور: " + topics + ". للحصول على محضر أدق بصياغة كاملة فعّل التلخيص الذكي من الإعدادات."
                : "On-device summary of a " + T.time(dur) + " recording with " + n + " sentences. Main topics: " + topics + ". Enable AI summary in Settings for fully written minutes.";
        o.put("title", "");
        o.put("overview", n == 0 ? (arabic ? "لم يُلتقط كلام في هذا التسجيل." : "No speech was captured.") : overview);
        o.put("key_points", points);
        o.put("decisions", decisions);
        o.put("actions", actions);
        o.put("questions", questions);
        o.put("participants", Ocr.names(ocr));
        JSONArray screen = new JSONArray();
        for (int i = 0; i < ocr.length() && screen.length() < 15; i++) {
            JSONObject f = ocr.optJSONObject(i);
            JSONArray fr = f.optJSONArray("fresh");
            if (fr == null || fr.length() == 0) continue;
            StringBuilder sb = new StringBuilder();
            for (int k = 0; k < Math.min(3, fr.length()); k++) { if (k > 0) sb.append(" · "); sb.append(fr.optString(k)); }
            screen.put(sb + " [" + T.time(f.optDouble("t")) + "]");
        }
        o.put("screen", screen);
        o.put("next_steps", new JSONArray());
        return o;
    }

    static String line(JSONObject s) {
        return s.optString("t") + " [" + T.time(s.optDouble("s")) + "]";
    }
}
