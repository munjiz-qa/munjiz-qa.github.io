package qa.mahdar;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.webkit.MimeTypeMap;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.InputStream;
import java.io.OutputStream;

/** Shares session files with other apps (read-only, per-share grant). */
public class FilesProvider extends ContentProvider {
    static final String AUTH = "qa.mahdar.files";

    public static Uri uri(Context c, File f) {
        String root = Store.root(c).getAbsolutePath();
        String rel = f.getAbsolutePath().substring(root.length() + 1);
        return new Uri.Builder().scheme("content").authority(AUTH).path(rel).build();
    }

    public static void share(Context c, File f, String chooserTitle) {
        Uri u = uri(c, f);
        Intent send = new Intent(Intent.ACTION_SEND)
                .setType(mime(f.getName()))
                .putExtra(Intent.EXTRA_STREAM, u)
                .putExtra(Intent.EXTRA_SUBJECT, f.getName())
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        send.setClipData(android.content.ClipData.newRawUri(f.getName(), u));
        c.startActivity(Intent.createChooser(send, chooserTitle).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
    }

    public static void open(Context c, File f) {
        Uri u = uri(c, f);
        Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(u, mime(f.getName()))
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        c.startActivity(Intent.createChooser(view, f.getName()).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
    }

    /** Copies a file to the public Movies / Music / Documents folder (Download folder for documents). */
    public static String saveToDevice(Context c, File f) throws Exception {
        String mime = mime(f.getName());
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, f.getName());
        v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        Uri collection;
        String folder;
        if (mime.startsWith("video/")) { collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI; folder = Environment.DIRECTORY_MOVIES; }
        else if (mime.startsWith("audio/")) { collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI; folder = Environment.DIRECTORY_MUSIC; }
        else { collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI; folder = Environment.DIRECTORY_DOWNLOADS; }
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, folder + "/PhoneRecorder");
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri out = c.getContentResolver().insert(collection, v);
        if (out == null) throw new Exception("insert failed");
        try (InputStream in = new FileInputStream(f); OutputStream o = c.getContentResolver().openOutputStream(out)) {
            byte[] b = new byte[1 << 16];
            int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
        }
        v.clear();
        v.put(MediaStore.MediaColumns.IS_PENDING, 0);
        c.getContentResolver().update(out, v, null, null);
        return folder + "/PhoneRecorder/" + f.getName();
    }

    static String mime(String name) {
        String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase();
        switch (ext) {
            case "srt": return "application/x-subrip";
            case "txt": return "text/plain";
            case "docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            case "m4a": return "audio/mp4";
            case "wav": return "audio/wav";
            default:
                String m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                return m == null ? "application/octet-stream" : m;
        }
    }

    private File file(Uri u) throws FileNotFoundException {
        File root = Store.root(getContext());
        File f = new File(root, u.getPath());
        try {
            if (!f.getCanonicalPath().startsWith(root.getCanonicalPath() + File.separator)) throw new FileNotFoundException();
        } catch (java.io.IOException e) {
            throw new FileNotFoundException();
        }
        if (!f.isFile()) throw new FileNotFoundException();
        return f;
    }

    @Override public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new SecurityException("read only");
        return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
        File f;
        try { f = file(uri); } catch (FileNotFoundException e) { return null; }
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        c.addRow(new Object[]{f.getName(), f.length()});
        return c;
    }

    @Override public String getType(Uri uri) { return mime(uri.getLastPathSegment()); }
    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
