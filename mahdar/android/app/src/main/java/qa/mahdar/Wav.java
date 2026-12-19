package qa.mahdar;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.List;

/** 16 kHz mono 16-bit PCM WAV: the working audio format of every session. */
public final class Wav {
    public static final int RATE = 16000;
    public static final int HEADER = 44;

    private Wav() {}

    /** Streaming writer; the header is fixed on close. */
    public static class Writer {
        private final RandomAccessFile f;
        private long dataBytes;

        public Writer(File file) throws IOException {
            f = new RandomAccessFile(file, "rw");
            f.setLength(0);
            f.write(header(0));
        }

        public synchronized void write(short[] pcm, int n) throws IOException {
            ByteBuffer b = ByteBuffer.allocate(n * 2).order(ByteOrder.LITTLE_ENDIAN);
            for (int i = 0; i < n; i++) b.putShort(pcm[i]);
            f.write(b.array());
            dataBytes += n * 2L;
        }

        public synchronized double seconds() {
            return dataBytes / 2.0 / RATE;
        }

        public synchronized void close() throws IOException {
            f.seek(0);
            f.write(header(dataBytes));
            f.close();
        }
    }

    public static byte[] header(long dataBytes) {
        ByteBuffer b = ByteBuffer.allocate(HEADER).order(ByteOrder.LITTLE_ENDIAN);
        b.put("RIFF".getBytes());
        b.putInt((int) Math.min(0xFFFFFFFFL, 36 + dataBytes));
        b.put("WAVE".getBytes());
        b.put("fmt ".getBytes());
        b.putInt(16);
        b.putShort((short) 1);
        b.putShort((short) 1);
        b.putInt(RATE);
        b.putInt(RATE * 2);
        b.putShort((short) 2);
        b.putShort((short) 16);
        b.put("data".getBytes());
        b.putInt((int) Math.min(0xFFFFFFFFL, dataBytes));
        return b.array();
    }

    public static double seconds(File wav) {
        return Math.max(0, wav.length() - HEADER) / 2.0 / RATE;
    }

    /** Reads samples [from, from+count) of a session wav. */
    public static short[] read(File wav, long from, int count) throws IOException {
        try (RandomAccessFile f = new RandomAccessFile(wav, "r")) {
            long total = (f.length() - HEADER) / 2;
            if (from >= total) return new short[0];
            count = (int) Math.min(count, total - from);
            byte[] raw = new byte[count * 2];
            f.seek(HEADER + from * 2);
            f.readFully(raw);
            short[] out = new short[count];
            ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(out);
            return out;
        }
    }

    public static void writeFile(File out, short[] pcm) throws IOException {
        try (FileOutputStream o = new FileOutputStream(out)) {
            o.write(header(pcm.length * 2L));
            ByteBuffer b = ByteBuffer.allocate(pcm.length * 2).order(ByteOrder.LITTLE_ENDIAN);
            for (short s : pcm) b.putShort(s);
            o.write(b.array());
        }
    }

    /** A piece of the recording: start sample + length. */
    public static class Chunk {
        public final long start;
        public final int length;
        Chunk(long start, int length) { this.start = start; this.length = length; }
        public double startSec() { return start / (double) RATE; }
    }

    /**
     * Splits the recording into pieces of about targetSec seconds, cutting at the quietest
     * moment of the last few seconds so no word is cut in half.
     */
    public static List<Chunk> plan(File wav, int targetSec) throws IOException {
        long total = Math.max(0, (wav.length() - HEADER) / 2);
        List<Chunk> out = new ArrayList<>();
        long pos = 0;
        long target = (long) targetSec * RATE;
        int search = 4 * RATE;
        while (pos < total) {
            long end = pos + target;
            if (end >= total - RATE * 5L) {
                out.add(new Chunk(pos, (int) (total - pos)));
                break;
            }
            short[] tail = read(wav, end - search, search);
            int win = RATE / 10;
            double best = Double.MAX_VALUE;
            int bestAt = tail.length;
            for (int i = 0; i + win <= tail.length; i += win / 2) {
                double e = 0;
                for (int j = i; j < i + win; j++) e += (double) tail[j] * tail[j];
                if (e < best) { best = e; bestAt = i + win / 2; }
            }
            long cut = end - search + bestAt;
            out.add(new Chunk(pos, (int) (cut - pos)));
            pos = cut;
        }
        return out;
    }

    public static double rms(short[] pcm, int n) {
        if (n <= 0) return 0;
        double e = 0;
        for (int i = 0; i < n; i++) e += (double) pcm[i] * pcm[i];
        return Math.sqrt(e / n);
    }
}
