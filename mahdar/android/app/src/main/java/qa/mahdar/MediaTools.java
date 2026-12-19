package qa.mahdar;

import android.content.Context;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.net.Uri;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Audio encoding, muxing of the final video, and decoding of imported files. */
public final class MediaTools {
    private MediaTools() {}

    /** WAV (16 kHz mono) -> AAC in .m4a */
    public static void encodeM4a(File wav, File out) throws IOException {
        MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, Wav.RATE, 1);
        f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
        f.setInteger(MediaFormat.KEY_BIT_RATE, 48000);
        f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
        MediaCodec enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
        enc.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
        enc.start();
        MediaMuxer mux = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
        int track = -1;
        boolean muxStarted = false;
        try (RandomAccessFile in = new RandomAccessFile(wav, "r")) {
            in.seek(Wav.HEADER);
            long totalBytes = in.length() - Wav.HEADER;
            long readBytes = 0;
            boolean inputDone = false;
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            byte[] chunk = new byte[8192];
            while (true) {
                if (!inputDone) {
                    int ii = enc.dequeueInputBuffer(10000);
                    if (ii >= 0) {
                        ByteBuffer ib = enc.getInputBuffer(ii);
                        ib.clear();
                        int want = Math.min(chunk.length, ib.remaining());
                        int n = in.read(chunk, 0, want);
                        long pts = readBytes / 2 * 1_000_000L / Wav.RATE;
                        if (n <= 0) {
                            enc.queueInputBuffer(ii, 0, 0, pts, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            inputDone = true;
                        } else {
                            ib.put(chunk, 0, n);
                            readBytes += n;
                            enc.queueInputBuffer(ii, 0, n, pts, 0);
                            if (readBytes >= totalBytes) {
                                // next loop sends EOS
                            }
                        }
                    }
                }
                int oi = enc.dequeueOutputBuffer(info, 10000);
                if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    track = mux.addTrack(enc.getOutputFormat());
                    mux.start();
                    muxStarted = true;
                } else if (oi >= 0) {
                    ByteBuffer ob = enc.getOutputBuffer(oi);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0;
                    if (info.size > 0 && muxStarted) {
                        ob.position(info.offset);
                        ob.limit(info.offset + info.size);
                        mux.writeSampleData(track, ob, info);
                    }
                    enc.releaseOutputBuffer(oi, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;
                }
            }
        } finally {
            try { enc.stop(); } catch (Exception ignored) { }
            enc.release();
            try { if (muxStarted) mux.stop(); } catch (Exception ignored) { }
            mux.release();
        }
    }

    /** Video-only mp4 + m4a -> one mp4 with both tracks. */
    public static void mux(File video, File audio, File out) throws IOException {
        MediaExtractor ve = new MediaExtractor();
        MediaExtractor ae = new MediaExtractor();
        ve.setDataSource(video.getAbsolutePath());
        ae.setDataSource(audio.getAbsolutePath());
        int vt = findTrack(ve, "video/"), at = findTrack(ae, "audio/");
        if (vt < 0) throw new IOException("no video track");
        MediaMuxer mux = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
        ve.selectTrack(vt);
        int mv = mux.addTrack(ve.getTrackFormat(vt));
        int ma = -1;
        if (at >= 0) { ae.selectTrack(at); ma = mux.addTrack(ae.getTrackFormat(at)); }
        mux.start();
        ByteBuffer buf = ByteBuffer.allocate(4 * 1024 * 1024);
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        boolean vDone = false, aDone = ma < 0;
        long vBase = -1;
        while (!vDone || !aDone) {
            long vt0 = vDone ? Long.MAX_VALUE : ve.getSampleTime();
            long at0 = aDone ? Long.MAX_VALUE : ae.getSampleTime();
            if (vt0 < 0) { vDone = true; continue; }
            if (at0 < 0) { aDone = true; continue; }
            boolean takeVideo = vt0 - Math.max(0, vBase) <= at0;
            MediaExtractor ex = takeVideo ? ve : ae;
            int n = ex.readSampleData(buf, 0);
            if (n < 0) { if (takeVideo) vDone = true; else aDone = true; continue; }
            long t = ex.getSampleTime();
            if (takeVideo) { if (vBase < 0) vBase = t; t -= vBase; }
            info.set(0, n, Math.max(0, t), (ex.getSampleFlags() & MediaExtractor.SAMPLE_FLAG_SYNC) != 0 ? MediaCodec.BUFFER_FLAG_KEY_FRAME : 0);
            mux.writeSampleData(takeVideo ? mv : ma, buf, info);
            ex.advance();
        }
        mux.stop();
        mux.release();
        ve.release();
        ae.release();
    }

    static int findTrack(MediaExtractor ex, String prefix) {
        for (int i = 0; i < ex.getTrackCount(); i++) {
            String m = ex.getTrackFormat(i).getString(MediaFormat.KEY_MIME);
            if (m != null && m.startsWith(prefix)) return i;
        }
        return -1;
    }

    public static boolean hasVideo(Context c, Uri uri) {
        MediaExtractor ex = new MediaExtractor();
        try {
            ex.setDataSource(c, uri, null);
            return findTrack(ex, "video/") >= 0;
        } catch (Exception e) {
            return false;
        } finally {
            ex.release();
        }
    }

    public interface Progress { void on(double seconds); }

    /** Any audio/video file -> 16 kHz mono WAV. Returns duration in seconds. */
    public static double decodeToWav(Context c, Uri uri, File out, Progress p) throws IOException {
        MediaExtractor ex = new MediaExtractor();
        ex.setDataSource(c, uri, null);
        int t = findTrack(ex, "audio/");
        if (t < 0) { ex.release(); throw new IOException(T.s("لا يحتوي الملف على صوت", "The file has no audio")); }
        ex.selectTrack(t);
        MediaFormat fmt = ex.getTrackFormat(t);
        MediaCodec dec = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME));
        dec.configure(fmt, null, null, 0);
        dec.start();
        int inRate = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
        int channels = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
        boolean isFloat = false;
        Wav.Writer w = new Wav.Writer(out);
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        boolean inDone = false;
        double pos = 0; // resampler position in input frames
        long inFrames = 0;
        float prev = 0;
        short[] outBuf = new short[8192];
        try {
            while (true) {
                if (!inDone) {
                    int ii = dec.dequeueInputBuffer(10000);
                    if (ii >= 0) {
                        ByteBuffer ib = dec.getInputBuffer(ii);
                        int n = ex.readSampleData(ib, 0);
                        if (n < 0) {
                            dec.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            inDone = true;
                        } else {
                            dec.queueInputBuffer(ii, 0, n, ex.getSampleTime(), 0);
                            ex.advance();
                        }
                    }
                }
                int oi = dec.dequeueOutputBuffer(info, 10000);
                if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat of = dec.getOutputFormat();
                    inRate = of.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    channels = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    isFloat = of.containsKey(MediaFormat.KEY_PCM_ENCODING)
                            && of.getInteger(MediaFormat.KEY_PCM_ENCODING) == android.media.AudioFormat.ENCODING_PCM_FLOAT;
                } else if (oi >= 0) {
                    ByteBuffer ob = dec.getOutputBuffer(oi);
                    ob.position(info.offset);
                    ob.limit(info.offset + info.size);
                    ob.order(ByteOrder.nativeOrder());
                    int frames = info.size / ((isFloat ? 4 : 2) * channels);
                    double step = inRate / (double) Wav.RATE;
                    int o = 0;
                    for (int i = 0; i < frames; i++) {
                        float s = 0;
                        for (int ch = 0; ch < channels; ch++)
                            s += isFloat ? ob.getFloat() * 32767f : ob.getShort();
                        s /= channels;
                        // linear resampling between prev and s
                        long cur = inFrames + i;
                        while (pos <= cur) {
                            double frac = pos - (cur - 1);
                            float v = (float) (prev + (s - prev) * Math.max(0, Math.min(1, frac)));
                            if (o == outBuf.length) { w.write(outBuf, o); o = 0; }
                            outBuf[o++] = (short) Math.max(-32768, Math.min(32767, v));
                            pos += step;
                        }
                        prev = s;
                    }
                    inFrames += frames;
                    if (o > 0) w.write(outBuf, o);
                    dec.releaseOutputBuffer(oi, false);
                    if (p != null) p.on(w.seconds());
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) break;
                }
            }
        } finally {
            try { dec.stop(); } catch (Exception ignored) { }
            dec.release();
            ex.release();
            w.close();
        }
        return Wav.seconds(out);
    }
}
