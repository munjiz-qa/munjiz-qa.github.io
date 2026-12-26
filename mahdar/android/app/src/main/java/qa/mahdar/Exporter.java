package qa.mahdar;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.pdf.PdfDocument;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/** Minutes + transcript as TXT, SRT, PDF and DOCX (right-to-left aware). */
public final class Exporter {
    private Exporter() {}

    /** A document block: kind h1 / h2 / p / li / meta / ts */
    static class Block {
        final String kind, text;
        Block(String kind, String text) { this.kind = kind; this.text = text; }
    }

    static List<Block> blocks(Context c, JSONObject meta, JSONObject sum, JSONArray tr, JSONArray ocr, boolean withTranscript) {
        boolean ar = Summarizer.isArabic(Summarizer.transcriptText(tr) + (sum == null ? "" : sum.toString()));
        List<Block> b = new ArrayList<>();
        b.add(new Block("h1", meta.optString("title")));
        b.add(new Block("meta", (ar ? "التاريخ: " : "Date: ") + T.date(meta.optLong("created"))
                + (ar ? "   ·   المدة: " : "   ·   Duration: ") + T.time(meta.optDouble("duration"))));
        if (sum != null) {
            String ov = sum.optString("overview");
            if (!ov.isEmpty()) { b.add(new Block("h2", ar ? "نظرة عامة" : "Overview")); b.add(new Block("p", ov)); }
            list(b, sum.optJSONArray("participants"), ar ? "الحاضرون" : "Participants");
            list(b, sum.optJSONArray("key_points"), ar ? "أهم النقاط" : "Key points");
            list(b, sum.optJSONArray("decisions"), ar ? "القرارات" : "Decisions");
            JSONArray acts = sum.optJSONArray("actions");
            if (acts != null && acts.length() > 0) {
                b.add(new Block("h2", ar ? "المهام المطلوبة" : "Action items"));
                for (int i = 0; i < acts.length(); i++) b.add(new Block("li", action(acts.opt(i), ar)));
            }
            list(b, sum.optJSONArray("questions"), ar ? "أسئلة مفتوحة" : "Open questions");
            list(b, sum.optJSONArray("next_steps"), ar ? "الخطوات التالية" : "Next steps");
            list(b, sum.optJSONArray("screen"), ar ? "من محتوى الشاشة" : "From the screen");
        }
        if (withTranscript && tr.length() > 0) {
            b.add(new Block("h2", ar ? "النص الكامل بالتوقيت" : "Full transcript"));
            for (int i = 0; i < tr.length(); i++) {
                JSONObject s = tr.optJSONObject(i);
                b.add(new Block("ts", "[" + T.time(s.optDouble("s")) + "]  " + s.optString("t")));
            }
        }
        return b;
    }

    public static String action(Object o, boolean ar) {
        if (o instanceof JSONObject) {
            JSONObject a = (JSONObject) o;
            StringBuilder sb = new StringBuilder(a.optString("task"));
            if (!a.optString("owner").isEmpty()) sb.append(ar ? " — المسؤول: " : " — Owner: ").append(a.optString("owner"));
            if (!a.optString("due").isEmpty()) sb.append(ar ? " — الموعد: " : " — Due: ").append(a.optString("due"));
            if (!a.optString("t").isEmpty()) sb.append(" [").append(a.optString("t")).append(']');
            return sb.toString();
        }
        return String.valueOf(o);
    }

    static void list(List<Block> b, JSONArray a, String title) {
        if (a == null || a.length() == 0) return;
        b.add(new Block("h2", title));
        for (int i = 0; i < a.length(); i++) b.add(new Block("li", a.optString(i)));
    }

    public static File txt(Context c, File dir, JSONObject meta, JSONObject sum, JSONArray tr, JSONArray ocr) throws Exception {
        StringBuilder sb = new StringBuilder();
        for (Block k : blocks(c, meta, sum, tr, ocr, true)) {
            switch (k.kind) {
                case "h1": sb.append(k.text).append("\n").append("=".repeat(Math.min(40, k.text.length() + 4))).append("\n"); break;
                case "h2": sb.append("\n").append(k.text).append("\n").append("-".repeat(20)).append("\n"); break;
                case "li": sb.append("• ").append(k.text).append("\n"); break;
                default: sb.append(k.text).append("\n");
            }
        }
        return save(dir, base(meta) + ".txt", sb.toString());
    }

    public static File srt(Context c, File dir, JSONObject meta, JSONArray tr) throws Exception {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < tr.length(); i++) {
            JSONObject s = tr.optJSONObject(i);
            sb.append(i + 1).append('\n').append(T.srt(s.optDouble("s"))).append(" --> ").append(T.srt(s.optDouble("e")))
                    .append('\n').append(s.optString("t")).append("\n\n");
        }
        return save(dir, base(meta) + ".srt", sb.toString());
    }

    static File save(File dir, String name, String s) throws Exception {
        File out = new File(exports(dir), name);
        try (OutputStream o = new FileOutputStream(out)) { o.write(s.getBytes(StandardCharsets.UTF_8)); }
        return out;
    }

    static File exports(File dir) {
        File e = new File(dir, "exports");
        //noinspection ResultOfMethodCallIgnored
        e.mkdirs();
        return e;
    }

    public static String base(JSONObject meta) {
        String t = meta.optString("title").replaceAll("[\\\\/:*?\"<>|\\n]", " ").trim();
        if (t.length() > 60) t = t.substring(0, 60);
        return t.isEmpty() ? "mahdar" : t;
    }

    // ---------------- PDF ----------------

    public static File pdf(Context c, File dir, JSONObject meta, JSONObject sum, JSONArray tr, JSONArray ocr) throws Exception {
        final int W = 595, H = 842, M = 48;
        int width = W - 2 * M;
        PdfDocument doc = new PdfDocument();
        List<Block> blocks = blocks(c, meta, sum, tr, ocr, true);
        int[] pageNo = {0};
        PdfDocument.Page[] page = {null};
        float[] y = {0};
        Runnable newPage = () -> {
            if (page[0] != null) footer(page[0].getCanvas(), W, H, pageNo[0]);
            if (page[0] != null) doc.finishPage(page[0]);
            pageNo[0]++;
            page[0] = doc.startPage(new PdfDocument.PageInfo.Builder(W, H, pageNo[0]).create());
            Canvas cv = page[0].getCanvas();
            Paint band = new Paint();
            band.setColor(0xFF0B6E69);
            cv.drawRect(0, 0, W, 6, band);
            y[0] = M;
        };
        newPage.run();
        for (Block k : blocks) {
            TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            p.setColor(0xFF1C2B2B);
            float before = 4;
            String text = k.text;
            switch (k.kind) {
                case "h1": p.setTextSize(20); p.setTypeface(Typeface.DEFAULT_BOLD); p.setColor(0xFF0E2A2B); before = 0; break;
                case "h2": p.setTextSize(14); p.setTypeface(Typeface.DEFAULT_BOLD); p.setColor(0xFF0B6E69); before = 14; break;
                case "meta": p.setTextSize(10); p.setColor(0xFF6B7272); break;
                case "li": p.setTextSize(11); text = "•  " + text; break;
                case "ts": p.setTextSize(10); p.setColor(0xFF2E3B3B); before = 2; break;
                default: p.setTextSize(11);
            }
            StaticLayout L = StaticLayout.Builder.obtain(text, 0, text.length(), p, width)
                    .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                    .setTextDirection(TextDirectionHeuristics.FIRSTSTRONG_LTR)
                    .setLineSpacing(2, 1.15f)
                    .build();
            y[0] += before;
            int line = 0;
            while (line < L.getLineCount()) {
                float avail = H - M - y[0];
                int k2 = line - 1;
                while (k2 + 1 < L.getLineCount() && L.getLineBottom(k2 + 1) - L.getLineTop(line) <= avail) k2++;
                if (k2 < line) { newPage.run(); continue; }
                Canvas cv = page[0].getCanvas();
                cv.save();
                cv.translate(M, y[0] - L.getLineTop(line));
                cv.clipRect(0, L.getLineTop(line), width, L.getLineBottom(k2));
                L.draw(cv);
                cv.restore();
                y[0] += L.getLineBottom(k2) - L.getLineTop(line);
                line = k2 + 1;
            }
            if ("h1".equals(k.kind)) {
                Paint rule = new Paint();
                rule.setColor(0xFFF2643D);
                page[0].getCanvas().drawRect(M, y[0] + 4, M + 60, y[0] + 6, rule);
                y[0] += 10;
            }
        }
        footer(page[0].getCanvas(), W, H, pageNo[0]);
        doc.finishPage(page[0]);
        File out = new File(exports(dir), base(meta) + ".pdf");
        try (OutputStream o = new FileOutputStream(out)) { doc.writeTo(o); }
        doc.close();
        return out;
    }

    static void footer(Canvas cv, int W, int H, int n) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setTextSize(8);
        p.setColor(Color.GRAY);
        p.setTextAlign(Paint.Align.CENTER);
        cv.drawText("Phone Recorder · مسجل الهاتف  —  " + n, W / 2f, H - 22, p);
    }

    // ---------------- DOCX ----------------

    public static File docx(Context c, File dir, JSONObject meta, JSONObject sum, JSONArray tr, JSONArray ocr) throws Exception {
        List<Block> blocks = blocks(c, meta, sum, tr, ocr, true);
        StringBuilder body = new StringBuilder();
        for (Block k : blocks) {
            boolean rtl = Summarizer.isArabic(k.text);
            String sz = "22", color = "1C2B2B", bold = "";
            String prefix = "";
            switch (k.kind) {
                case "h1": sz = "36"; color = "0E2A2B"; bold = "<w:b/><w:bCs/>"; break;
                case "h2": sz = "28"; color = "0B6E69"; bold = "<w:b/><w:bCs/>"; break;
                case "meta": sz = "18"; color = "6B7272"; break;
                case "li": prefix = "• "; break;
                case "ts": sz = "20"; break;
                default: break;
            }
            body.append("<w:p><w:pPr>").append(rtl ? "<w:bidi/>" : "")
                    .append("h2".equals(k.kind) ? "<w:spacing w:before=\"240\" w:after=\"80\"/>" : "<w:spacing w:after=\"60\"/>")
                    .append("</w:pPr><w:r><w:rPr>").append(rtl ? "<w:rtl/>" : "").append(bold)
                    .append("<w:color w:val=\"").append(color).append("\"/><w:sz w:val=\"").append(sz)
                    .append("\"/><w:szCs w:val=\"").append(sz).append("\"/></w:rPr><w:t xml:space=\"preserve\">")
                    .append(esc(prefix + k.text)).append("</w:t></w:r></w:p>");
        }
        String document = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>"
                + body + "<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/><w:pgMar w:top=\"1134\" w:right=\"1134\" w:bottom=\"1134\" w:left=\"1134\" w:header=\"0\" w:footer=\"0\" w:gutter=\"0\"/></w:sectPr></w:body></w:document>";
        String types = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">"
                + "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"
                + "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"
                + "<Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/>"
                + "</Types>";
        String rels = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
                + "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/>"
                + "</Relationships>";
        File out = new File(exports(dir), base(meta) + ".docx");
        try (ZipOutputStream z = new ZipOutputStream(new FileOutputStream(out))) {
            put(z, "[Content_Types].xml", types);
            put(z, "_rels/.rels", rels);
            put(z, "word/document.xml", document);
        }
        return out;
    }

    static void put(ZipOutputStream z, String name, String s) throws Exception {
        z.putNextEntry(new ZipEntry(name));
        z.write(s.getBytes(StandardCharsets.UTF_8));
        z.closeEntry();
    }

    static String esc(String s) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            switch (ch) {
                case '<': sb.append("&lt;"); break;
                case '>': sb.append("&gt;"); break;
                case '&': sb.append("&amp;"); break;
                case '"': sb.append("&quot;"); break;
                default: if (ch >= 0x20 || ch == '\t') sb.append(ch);
            }
        }
        return sb.toString();
    }
}
