package qa.mahdar;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/** Minimal HTTP client: JSON POST and multipart upload, with retry on 429/5xx. */
public final class Http {
    private Http() {}

    public static class HttpError extends IOException {
        public final int code;
        public final String body;
        HttpError(int code, String body) {
            super("HTTP " + code + ": " + shorten(body));
            this.code = code;
            this.body = body;
        }
    }

    static String shorten(String s) {
        if (s == null) return "";
        try {
            JSONObject o = new JSONObject(s);
            JSONObject e = o.optJSONObject("error");
            if (e != null && e.has("message")) return e.optString("message");
        } catch (Exception ignored) { }
        return s.length() > 300 ? s.substring(0, 300) : s;
    }

    public static JSONObject postJson(String url, Map<String, String> headers, JSONObject body) throws IOException {
        byte[] data = body.toString().getBytes(StandardCharsets.UTF_8);
        IOException last = null;
        for (int attempt = 0; attempt < 5; attempt++) {
            HttpURLConnection c = open(url, headers);
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            c.setFixedLengthStreamingMode(data.length);
            try {
                try (OutputStream o = c.getOutputStream()) { o.write(data); }
                return new JSONObject(finish(c));
            } catch (HttpError e) {
                last = e;
                if (!retryable(e.code)) throw e;
            } catch (org.json.JSONException e) {
                throw new IOException("Bad JSON reply");
            } catch (IOException e) {
                last = e;
            } finally {
                c.disconnect();
            }
            sleepBackoff(attempt);
        }
        throw last;
    }

    /** Multipart/form-data with text fields and one file. */
    public static JSONObject postMultipart(String url, Map<String, String> headers, Map<String, String> fields,
                                           String fileField, File file, String mime) throws IOException {
        IOException last = null;
        for (int attempt = 0; attempt < 5; attempt++) {
            String boundary = "----mahdar" + System.nanoTime();
            ByteArrayOutputStream head = new ByteArrayOutputStream();
            for (Map.Entry<String, String> f : fields.entrySet()) {
                w(head, "--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + f.getKey() + "\"\r\n\r\n"
                        + f.getValue() + "\r\n");
            }
            w(head, "--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + fileField + "\"; filename=\""
                    + file.getName() + "\"\r\nContent-Type: " + mime + "\r\n\r\n");
            byte[] tail = ("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8);
            byte[] h = head.toByteArray();
            HttpURLConnection c = open(url, headers);
            c.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + boundary);
            c.setFixedLengthStreamingMode(h.length + file.length() + tail.length);
            try {
                try (OutputStream o = c.getOutputStream(); InputStream in = new FileInputStream(file)) {
                    o.write(h);
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
                    o.write(tail);
                }
                return new JSONObject(finish(c));
            } catch (HttpError e) {
                last = e;
                if (!retryable(e.code)) throw e;
            } catch (org.json.JSONException e) {
                throw new IOException("Bad JSON reply");
            } catch (IOException e) {
                last = e;
            } finally {
                c.disconnect();
            }
            sleepBackoff(attempt);
        }
        throw last;
    }

    private static boolean retryable(int code) {
        return code == 429 || code == 408 || code >= 500;
    }

    private static void sleepBackoff(int attempt) {
        try { Thread.sleep((long) (2000 * Math.pow(2, attempt))); } catch (InterruptedException ignored) { }
    }

    private static void w(ByteArrayOutputStream o, String s) {
        byte[] b = s.getBytes(StandardCharsets.UTF_8);
        o.write(b, 0, b.length);
    }

    private static HttpURLConnection open(String url, Map<String, String> headers) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setConnectTimeout(30000);
        c.setReadTimeout(300000);
        if (headers != null) for (Map.Entry<String, String> h : headers.entrySet()) c.setRequestProperty(h.getKey(), h.getValue());
        return c;
    }

    private static String finish(HttpURLConnection c) throws IOException {
        int code = c.getResponseCode();
        InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
        String body = in == null ? "" : new String(Store.readAll(in), StandardCharsets.UTF_8);
        if (code >= 400) throw new HttpError(code, body);
        return body;
    }
}
