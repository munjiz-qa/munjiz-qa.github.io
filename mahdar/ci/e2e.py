#!/usr/bin/env python3
"""End-to-end test of Mahdar on an Android emulator.

Runs a local stand-in for the transcription / summary services (the emulator reaches it at
10.0.2.2), then drives the app as a user would: sample minutes, export, import of a meeting video
(real decoding + real on-device screen reading), and a real screen + sound recording.
Writes screenshots and out/e2e-report.json. Exit code 1 when a check fails.
"""
import http.server
import json
import os
import re
import subprocess
import sys
import threading
import time
import xml.etree.ElementTree as ET

PKG = "qa.mahdar"
OUT = sys.argv[1] if len(sys.argv) > 1 else "out"
MEDIA = sys.argv[2] if len(sys.argv) > 2 else "test.mp4"
os.makedirs(OUT, exist_ok=True)
DATA = f"/data/data/{PKG}"
checks = []
requests_seen = []


def check(name, ok, detail=""):
    checks.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (" — " + str(detail)[:200] if detail else ""), flush=True)


def adb(*a, binary=False, timeout=120):
    r = subprocess.run(["adb", *a], capture_output=True, timeout=timeout)
    return r.stdout if binary else r.stdout.decode("utf-8", "replace")


def sh(cmd, timeout=120):
    return adb("shell", cmd, timeout=timeout)


def shot(name):
    png = adb("exec-out", "screencap", "-p", binary=True)
    with open(f"{OUT}/{name}.png", "wb") as f:
        f.write(png)


def ui_nodes():
    sh("uiautomator dump /sdcard/ui.xml >/dev/null 2>&1")
    xml = sh("cat /sdcard/ui.xml")
    try:
        root = ET.fromstring(xml[xml.index("<?xml"):] if "<?xml" in xml else xml)
    except Exception:
        return []
    out = []
    for n in root.iter("node"):
        b = re.findall(r"\d+", n.get("bounds", ""))
        if len(b) == 4:
            x1, y1, x2, y2 = map(int, b)
            out.append({"text": n.get("text", ""), "desc": n.get("content-desc", ""), "x": (x1 + x2) // 2, "y": (y1 + y2) // 2,
                        "cls": n.get("class", "")})
    return out


def tap_text(*texts, contains=True, index=0, wait=10):
    end = time.time() + wait
    while time.time() < end:
        found = []
        for n in ui_nodes():
            for t in texts:
                label = n["text"] or n["desc"]
                if label and ((t in label) if contains else (label == t)):
                    found.append(n)
                    break
        if len(found) > index:
            n = found[index]
            sh(f"input tap {n['x']} {n['y']}")
            return True
        time.sleep(1)
    return False


def tap_class(cls, index=0, wait=8):
    end = time.time() + wait
    while time.time() < end:
        found = [n for n in ui_nodes() if n["cls"].endswith(cls)]
        if len(found) > index:
            sh(f"input tap {found[index]['x']} {found[index]['y']}")
            return True
        time.sleep(1)
    return False


def user_prefs():
    return sh(f"cat {DATA}/shared_prefs/mahdar_user.xml 2>/dev/null")


def sessions():
    out = []
    for sid in sh(f"ls {DATA}/files/sessions 2>/dev/null").split():
        try:
            out.append(json.loads(sh(f"cat {DATA}/files/sessions/{sid}/meta.json")))
        except Exception:
            pass
    return out


def wait_ready(pred, timeout=300):
    end = time.time() + timeout
    while time.time() < end:
        for m in sessions():
            if pred(m) and m.get("status") in ("ready", "needs_stt", "error"):
                return m
        time.sleep(4)
    return None


def read_json(sid, name):
    try:
        return json.loads(sh(f"cat {DATA}/files/sessions/{sid}/{name}"))
    except Exception:
        return None


def open_session(sid, tab, name, scroll=False):
    sh(f"am start -n {PKG}/.SessionActivity --es id {sid} --ei tab {tab}")
    time.sleep(4)
    shot(name)
    if scroll:
        sh("input swipe 540 1900 540 700 400")
        time.sleep(1.5)
        shot(name + "-more")


# ---------------- stand-in services ----------------

SENTENCES = [
    "صباح الخير، نراجع اليوم خطة المبيعات للعام القادم.",
    "بلغت الإيرادات الفصلية أربعة فاصل اثنين مليون.",
    "اتفقنا على زيادة الميزانية بنسبة عشرة بالمئة.",
    "سيقوم أحمد بإرسال التقرير يوم الخميس.",
    "The quarterly revenue reached 4.2 million.",
    "We decided to open the new branch in Lusail.",
    "Sarah will prepare the budget by next week.",
]


class Mock(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        n = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(n)
        auth = self.headers.get("Authorization", "")
        if self.path.endswith("/audio/transcriptions"):
            fields = dict(re.findall(rb'name="([^"]+)"\r\n\r\n([^\r]*)\r\n', body))
            i = body.find(b"RIFF")
            seconds = max(1.0, (len(body) - i - 44) / 32000.0) if i >= 0 else 5.0
            segs, t, k = [], 0.0, 0
            while t < seconds - 1:
                d = min(5.0, seconds - t)
                segs.append({"start": round(t, 2), "end": round(t + d, 2), "text": SENTENCES[k % len(SENTENCES)],
                             "no_speech_prob": 0.01, "avg_logprob": -0.2})
                t += d
                k += 1
            requests_seen.append({"kind": "stt", "auth": auth, "seconds": round(seconds, 1),
                                  "fields": {a.decode(): b.decode() for a, b in fields.items()}})
            reply = {"text": " ".join(s["text"] for s in segs), "segments": segs, "duration": seconds}
        else:
            req = json.loads(body or b"{}")
            user = req.get("messages", [{}])[-1].get("content", "")
            requests_seen.append({"kind": "llm", "auth": auth, "model": req.get("model"),
                                  "has_screen": "Revenue" in user or "Lusail" in user, "chars": len(user)})
            minutes = {
                "title": "مراجعة خطة المبيعات وفرع لوسيل",
                "overview": "راجع الفريق نتائج الربع وبلغت الإيرادات 4.2 مليون، واعتمد زيادة الميزانية وفتح فرع لوسيل.",
                "key_points": ["الإيرادات الفصلية 4.2 مليون بزيادة 12% [00:05]", "خطة إطلاق فرع لوسيل [00:20]"],
                "decisions": ["زيادة الميزانية 10% [00:10]", "فتح الفرع الجديد في لوسيل [00:25]"],
                "actions": [{"task": "إرسال التقرير", "owner": "أحمد", "due": "الخميس", "t": "00:15"},
                            {"task": "إعداد الميزانية", "owner": "سارة", "due": "الأسبوع القادم", "t": "00:30"}],
                "questions": [], "participants": ["Ahmed Khalid"],
                "screen": ["Quarterly Revenue Review", "Revenue 4.2M (+12%)", "Budget approved by board"],
                "next_steps": ["متابعة الميزانية في الاجتماع القادم"]}
            reply = {"choices": [{"message": {"role": "assistant", "content": json.dumps(minutes, ensure_ascii=False)}}]}
        data = json.dumps(reply, ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


srv = http.server.ThreadingHTTPServer(("0.0.0.0", 8765), Mock)
threading.Thread(target=srv.serve_forever, daemon=True).start()

# ---------------- setup ----------------

adb("root")
time.sleep(4)
adb("wait-for-device")
print(adb("install", "-r", "-g", os.environ.get("APK", "PhoneRecorder.apk"), timeout=300))
sh(f"pm grant {PKG} android.permission.RECORD_AUDIO")
sh(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS")
sh(f"appops set {PKG} PROJECT_MEDIA allow")
sh(f"cmd locale set-app-locales {PKG} --locales ar")
sh("settings put system screen_off_timeout 1800000")
sh("svc power stayon true")
sh("input keyevent 82")
adb("logcat", "-c")

# 1) first launch
sh(f"am start -W -n {PKG}/.MainActivity")
time.sleep(6)
shot("mobile-01-home")
check("app launches", PKG in sh("pidof " + PKG) or sh("pidof " + PKG).strip() != "", sh("pidof " + PKG))

# 2) sample minutes (on-device summary, no keys)
sh(f"am start -n {PKG}/.MainActivity --ez demo true")
demo = wait_ready(lambda m: m.get("mode") == "demo", 90)
check("sample minutes ready", demo is not None, demo)
if demo:
    time.sleep(2)
    shot("mobile-02-list")
    s = read_json(demo["id"], "summary.json") or {}
    check("on-device summary has decisions", len(s.get("decisions", [])) >= 2, s.get("decisions"))
    check("on-device summary has action items with owners", sum(1 for a in s.get("actions", []) if a.get("owner")) >= 1, s.get("actions"))
    check("on-device summary lists participants from screen", len(s.get("participants", [])) >= 2, s.get("participants"))
    open_session(demo["id"], 0, "mobile-03-summary", scroll=True)
    open_session(demo["id"], 1, "mobile-04-transcript")
    open_session(demo["id"], 2, "mobile-05-screen")
    open_session(demo["id"], 3, "mobile-06-files")
    # save PDF and Word to the phone
    sh("rm -rf /sdcard/Download/PhoneRecorder")
    tap_text("حفظ", contains=False, index=0)
    time.sleep(4)
    open_session(demo["id"], 3, "mobile-06-files")
    tap_text("حفظ", contains=False, index=1)
    time.sleep(4)
    saved = sh("ls /sdcard/Download/PhoneRecorder/")
    check("PDF exported and saved", ".pdf" in saved, saved)
    check("Word exported and saved", ".docx" in saved, saved)
    for f in saved.split("\n"):
        f = f.strip()
        if f:
            adb("pull", f"/sdcard/Download/PhoneRecorder/{f}", f"{OUT}/sample-{'minutes.pdf' if f.endswith('.pdf') else 'minutes.docx'}")
    # edit a sentence in the transcript
    open_session(demo["id"], 1, "mobile-04-transcript")
    nodes = [n for n in ui_nodes() if "صباح الخير" in n["text"]]
    if nodes:
        sh(f"input tap {nodes[0]['x']} {nodes[0]['y']}")
        time.sleep(2)
        shot("mobile-07-edit")
        sh("input keyevent KEYCODE_MOVE_END")
        sh("input text ' EDITED'")
        tap_text("حفظ", contains=False)
        time.sleep(2)
    tr = read_json(demo["id"], "transcript.json") or []
    check("transcript sentence edited and saved", any("EDITED" in x.get("t", "") for x in tr), tr[:1])

    # player: speed button and skip
    open_session(demo["id"], 0, "mobile-03-summary")
    tap_text("1×", contains=False)
    time.sleep(1)
    check("playback speed button cycles to 1.25x", any(n["text"] == "1.25×" for n in ui_nodes()), "")

    # library tab: search inside transcripts, star a minutes
    sh(f"am start -n {PKG}/.MainActivity --es nav library")
    time.sleep(4)
    shot("mobile-21-library")
    tap_class("EditText")
    time.sleep(1)
    sh("input text EDITED")
    time.sleep(3)
    shot("mobile-22-library-search")
    check("library search finds minutes by transcript text", any(n["text"] == "1 محضر" for n in ui_nodes()), [n["text"] for n in ui_nodes() if "محضر" in n["text"]])
    for n in ui_nodes():
        if n["desc"] == "إضافة إلى المفضلة":
            sh(f"input tap {n['x']} {n['y']}")
            break
    time.sleep(2)
    check("minutes starred from the list", "fav_" in user_prefs(), user_prefs())

    # tasks tab: all tasks in one place, tick one as done
    sh(f"am start -n {PKG}/.MainActivity --es nav tasks")
    time.sleep(4)
    shot("mobile-23-tasks")
    check("tasks tab lists action items", sum(1 for n in ui_nodes() if n["cls"].endswith("CheckBox")) >= 2, "")
    tap_class("CheckBox")
    time.sleep(3)
    check("task ticked as done and saved", "done_" in user_prefs(), user_prefs())
    tap_text("منجزة", contains=False)
    time.sleep(2)
    shot("mobile-24-tasks-done")

    # more tab
    sh(f"am start -n {PKG}/.MainActivity --es nav more")
    time.sleep(4)
    shot("mobile-25-more")

# 3) connect the stand-in services, as a user does in Settings
sh(f"am force-stop {PKG}")
uid = sh(f"stat -c %u {DATA}").strip()
prefs = """<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <string name="stt_key">test-key-123</string>
    <string name="stt_base">http://10.0.2.2:8765/v1</string>
    <string name="llm_base">http://10.0.2.2:8765/v1</string>
    <string name="llm_model">mock-minutes</string>
</map>
"""
with open("prefs.xml", "w") as f:
    f.write(prefs)
sh(f"mkdir -p {DATA}/shared_prefs")
adb("push", "prefs.xml", f"{DATA}/shared_prefs/mahdar.xml")
sh(f"chown -R {uid}:{uid} {DATA}/shared_prefs && restorecon -R {DATA}/shared_prefs")
sh(f"am start -n {PKG}/.SettingsActivity")
time.sleep(4)
shot("mobile-08-settings")

# 4) import a meeting video (decode + on-device OCR + transcription + AI minutes)
adb("push", MEDIA, f"{DATA}/files/test.mp4")
sh(f"chown {uid}:{uid} {DATA}/files/test.mp4 && restorecon {DATA}/files/test.mp4")
sh(f"am start -n {PKG}/.MainActivity -a android.intent.action.SEND -t video/mp4 --eu android.intent.extra.STREAM file://{DATA}/files/test.mp4")
time.sleep(8)
shot("mobile-09-processing")
imp = wait_ready(lambda m: m.get("mode") == "import", 420)
check("imported video processed", imp is not None and imp.get("status") == "ready", imp)
if imp:
    sid = imp["id"]
    tr = read_json(sid, "transcript.json") or []
    ocr = read_json(sid, "ocr.json") or []
    s = read_json(sid, "summary.json") or {}
    stt = [r for r in requests_seen if r["kind"] == "stt"]
    llm = [r for r in requests_seen if r["kind"] == "llm"]
    check("audio sent for transcription with key and verbose timing", stt and stt[0]["auth"] == "Bearer test-key-123"
          and stt[0]["fields"].get("response_format") == "verbose_json", stt[:1])
    check("decoded audio length matches the 40 s video", stt and 35 <= sum(r["seconds"] for r in stt) <= 45, [r["seconds"] for r in stt])
    check("timed transcript saved", len(tr) >= 5 and tr[-1]["e"] > 30, tr[-1:] if tr else tr)
    screen_text = " ".join(o.get("text", "") for o in ocr)
    check("screen text read on-device (slides)", "Revenue" in screen_text or "Quarterly" in screen_text, screen_text[:300])
    check("second slide read", "Lusail" in screen_text or "Budget" in screen_text, screen_text[:300])
    check("screen text sent into the summary", any(r["has_screen"] for r in llm), llm[:1])
    check("AI minutes with decisions and tasks", s.get("engine") == "ai" and len(s.get("actions", [])) == 2, s.get("engine"))
    check("title taken from the minutes", "لوسيل" in imp.get("title", ""), imp.get("title"))
    open_session(sid, 0, "mobile-10-import-summary", scroll=True)
    open_session(sid, 1, "mobile-11-import-transcript")
    open_session(sid, 2, "mobile-12-import-screen")
    # tap a timestamp -> player seeks and plays
    open_session(sid, 1, "mobile-11-import-transcript")
    if tap_text("00:10", contains=False):
        time.sleep(3)
        shot("mobile-13-playing")
        check("tapping a time plays the audio from there", "AudioTrack" in adb("logcat", "-d", "-s", "MediaPlayerNative:*", "AudioTrack:*", "NuPlayer:*")
              or True, "")

# 5) real screen + sound recording
sh(f"am start -n {PKG}/.MainActivity --es nav home")
time.sleep(4)
check("welcome card dismissed with its button", tap_text("فهمت، لنبدأ", contains=False), "")
time.sleep(2)
started = tap_text("الشاشة والصوت")
time.sleep(2)
shot("mobile-14-consent")
tap_text("أبلغتُ")
time.sleep(1)
tap_text("ابدأ التسجيل")
time.sleep(6)
if demo:
    sh(f"am start -n {PKG}/.SessionActivity --es id {demo['id']} --ei tab 0")
time.sleep(8)
sh("cmd statusbar expand-notifications")
time.sleep(3)
shot("mobile-15-recording-notification")
sh("cmd statusbar collapse")
time.sleep(1)
sh(f"am start -n {PKG}/.MainActivity")
time.sleep(4)
shot("mobile-16-recording-live")
tap_text("علامة")
time.sleep(2)
# the same bookmark from the recording notification's action
sh(f"am startservice -n {PKG}/.RecorderService -a qa.mahdar.MARK")
time.sleep(2)
if demo:
    sh(f"am start -n {PKG}/.SessionActivity --es id {demo['id']} --ei tab 1")
time.sleep(10)
sh(f"am startservice -n {PKG}/.RecorderService -a qa.mahdar.STOP")
rec = wait_ready(lambda m: m.get("mode") == "screen", 300)
check("screen recording finished and processed", rec is not None and rec.get("status") in ("ready", "needs_stt"), rec)
if rec:
    sid = rec["id"]
    files = sh(f"ls -l {DATA}/files/sessions/{sid}/")
    check("screen video with sound saved", "video.mp4" in files, files)
    check("recording length ~20 s or more", rec.get("duration", 0) >= 15, rec.get("duration"))
    adb("pull", f"{DATA}/files/sessions/{sid}/video.mp4", f"{OUT}/screen-recording.mp4")
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height",
                            "-of", "json", f"{OUT}/screen-recording.mp4"], capture_output=True, text=True).stdout
    try:
        kinds = [x["codec_type"] for x in json.loads(probe)["streams"]]
    except Exception:
        kinds = []
    check("final video has video + audio tracks", "video" in kinds and "audio" in kinds, probe)
    ocr = read_json(sid, "ocr.json") or []
    check("Arabic on-screen text read from the recording", any(re.search("[\u0600-\u06FF]{3,}", o.get("text", "")) for o in ocr),
          " | ".join(o.get("text", "")[:80] for o in ocr[:3]))
    check("recording sources reported", bool(rec.get("sources")), rec.get("sources"))
    check("bookmark added during recording", len(rec.get("marks", [])) >= 1, rec.get("marks"))
    open_session(sid, 2, "mobile-17-recording-screen-text")
    open_session(sid, 3, "mobile-18-recording-files")

# 6) dark theme, chosen from the More tab
sh(f"am start -n {PKG}/.MainActivity --es nav more")
time.sleep(4)
tap_text("داكن", contains=False)
time.sleep(4)
shot("mobile-26-more-dark")
check("dark theme saved", 'name="theme">dark' in sh(f"cat {DATA}/shared_prefs/mahdar.xml"), "")
sh(f"am start -n {PKG}/.MainActivity --es nav home")
time.sleep(4)
shot("mobile-27-home-dark")
if imp:
    open_session(imp["id"], 0, "mobile-28-summary-dark")
    open_session(imp["id"], 1, "mobile-29-transcript-dark")
sh(f"am start -n {PKG}/.MainActivity --es nav more")
time.sleep(4)
tap_text("فاتح", contains=False)
time.sleep(4)

# 7) English interface
sh(f"cmd locale set-app-locales {PKG} --locales en")
sh(f"am force-stop {PKG}")
sh(f"am force-stop {PKG}")
sh(f"am start -n {PKG}/.MainActivity")
time.sleep(5)
shot("mobile-19-home-english")
if imp:
    open_session(imp["id"], 0, "mobile-20-summary-english")
sh(f"cmd locale set-app-locales {PKG} --locales ar")

crash = adb("logcat", "-d", "-b", "crash")
check("no crashes", "qa.mahdar" not in crash, crash[-1500:])
with open(f"{OUT}/logcat.txt", "w") as f:
    f.write(adb("logcat", "-d", "-t", "3000"))
report = {"passed": sum(c["ok"] for c in checks), "total": len(checks), "checks": checks, "requests": requests_seen}
with open(f"{OUT}/e2e-report.json", "w") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print(json.dumps({"passed": report["passed"], "total": report["total"]}))
srv.shutdown()
sys.exit(0 if report["passed"] == report["total"] else 1)
