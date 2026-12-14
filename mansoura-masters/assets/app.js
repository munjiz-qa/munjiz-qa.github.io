/* واجهة الطالب والزائر */
(function () {
  const { api, store, esc, cleanName, normPhone, digits, toast, busy, showMsg, groupLabel } = window.MM;
  const $ = (s, r = document) => r.querySelector(s);
  const S = { pub: null, token: store.get("stoken", null), me: null };

  /* ---------- التبويبات ---------- */
  const tabs = ["register", "groups", "copy", "edit"];
  function go(name, push = true) {
    if (!tabs.includes(name)) name = "register";
    tabs.forEach((t) => {
      $("#t-" + t).setAttribute("aria-selected", String(t === name));
      $("#p-" + t).hidden = t !== name;
    });
    if (push) history.replaceState(null, "", "#" + name);
    if (name === "groups") renderGroupsView();
    if (name === "copy") renderCopy();
  }
  tabs.forEach((t) => $("#t-" + t).addEventListener("click", () => go(t)));
  document.querySelectorAll("[data-go]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); go(a.dataset.go); scrollTo({ top: 0, behavior: "smooth" }); }));

  /* ---------- البيانات العامة ---------- */
  async function loadPublic() {
    try {
      S.pub = await api("mjs_public");
    } catch (e) {
      showMsg($("#globalMsg"), e.message, "bad"); return;
    }
    const g = S.pub.groups || [];
    $("#sTotal").textContent = S.pub.total;
    $("#sGroups").textContent = g.length;
    const capped = g.filter((x) => x.capacity);
    if (capped.length === g.length && g.length) {
      $("#sSeats").textContent = g.reduce((a, x) => a + Math.max(0, x.capacity - x.count), 0);
      $("#sSeatsL").textContent = "مكان متاح";
    } else {
      $("#sSeats").textContent = g.length ? Math.round((S.pub.total / g.length) * 10) / 10 : 0;
      $("#sSeatsL").textContent = "متوسط طلاب المجموعة";
    }
    const notes = [];
    if (!S.pub.registration_open) notes.push("التسجيل الجديد مغلق حالياً بقرار إدارة الدفعة.");
    if (!S.pub.editing_open) notes.push("تعديل البيانات مغلق حالياً بقرار إدارة الدفعة.");
    showMsg($("#globalMsg"), notes.join(" "), "warn");
    $("#regForm button[type=submit]").disabled = !S.pub.registration_open;
    renderPicker($("#regGroups"), "rg", null);
    if (S.me) renderPicker($("#editGroups"), "eg", S.me.group_num);
    if (!$("#p-groups").hidden) renderGroupsView();
    fillCopyGroups(); if (!$("#p-copy").hidden) renderCopy();
  }

  function renderPicker(box, name, current) {
    const g = (S.pub && S.pub.groups) || [];
    const prev = (box.querySelector("input:checked") || {}).value;
    const sel = prev != null ? Number(prev) : current;
    box.innerHTML = g.map((x) => {
      const full = x.capacity && x.count >= x.capacity && x.num !== current;
      const info = x.capacity ? `${x.count} من ${x.capacity}` : `${x.count} طالب`;
      return `<label class="${full ? "full" : ""}" title="${full ? "المجموعة مكتملة" : ""}">
        <input type="radio" name="${name}" value="${x.num}" ${sel === x.num ? "checked" : ""} ${full ? "disabled" : ""}>
        <b>المجموعة ${x.num}</b><span>${esc(x.title || "")}${x.title ? " · " : ""}${full ? "مكتملة" : info}</span></label>`;
    }).join("") || '<p class="hint">لا توجد مجموعات بعد.</p>';
  }

  function renderGroupsView() {
    const g = (S.pub && S.pub.groups) || [];
    const q = cleanName($("#gq").value).toLowerCase(), f = $("#gf").value;
    const hl = (t) => { const e = esc(t); if (!q) return e; const i = e.toLowerCase().indexOf(esc(q).toLowerCase()); return i < 0 ? e : e.slice(0, i) + "<mark>" + e.slice(i, i + esc(q).length) + "</mark>" + e.slice(i + esc(q).length); };
    const list = g.filter((x) => {
      const full = x.capacity && x.count >= x.capacity;
      if (f === "open" && full) return false;
      if (f === "full" && !full) return false;
      if (f === "noproj" && x.project) return false;
      if (q && !(x.members || []).some((m) => m.toLowerCase().includes(q)) && !(x.project || "").toLowerCase().includes(q) && String(x.num) !== q) return false;
      return true;
    });
    $("#groupsView").innerHTML = list.map((x) => {
      const cap = x.capacity || 0, full = cap && x.count >= cap, over = cap && x.count > cap;
      const pct = Math.min(100, Math.round((x.count / (cap || Math.max(1, x.count))) * 100));
      const members = Array.isArray(x.members) ? (x.members.length ? `<ol>${x.members.map((m) => `<li>${hl(m)}</li>`).join("")}</ol>` : '<p class="empty">لا يوجد طلاب بعد</p>') : "";
      const proj = x.project ? `<div class="proj"><b>وصف المشروع${x.project_updated ? " · " + esc(x.project_updated) : ""}</b>${hl(x.project)}</div>` : '<div class="proj none">لم يُكتب وصف المشروع بعد</div>';
      const state = over ? `<span class="cnt num over">${x.count} / ${cap} · تجاوزت الحد</span>` : `<span class="cnt num${full ? " full" : ""}">${x.count}${cap ? " / " + cap : ""}${full ? " · مكتملة" : " طالب"}</span>`;
      return `<article class="group${full ? " isfull" : ""}"><header><h3>${esc(groupLabel(x))}</h3>${state}</header>
        <div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div>${members}${proj}
        <div class="gact"><button type="button" class="btn ${full ? "ghost" : "pri"} sm" data-move="${x.num}" ${full ? "disabled" : ""}>${full ? "مكتملة" : "انتقل إلى هنا"}</button>
        <button type="button" class="btn gold sm" data-proj="${x.num}">وصف المشروع</button></div></article>`;
    }).join("") || '<p class="hint">لا توجد نتائج مطابقة.</p>';
  }
  $("#gq").addEventListener("input", renderGroupsView);
  $("#gf").addEventListener("change", renderGroupsView);

  /* ---------- نافذة الانتقال ووصف المشروع (برقم الهاتف فقط) ---------- */
  const dlg = $("#act"), af = $("#actForm"); let act = null;
  function openAct(kind, num) {
    const g = ((S.pub && S.pub.groups) || []).find((x) => x.num === num) || { num };
    act = { kind, num };
    $("#actTitle").textContent = kind === "move" ? `الانتقال إلى المجموعة ${num}` : `وصف مشروع المجموعة ${num}`;
    $("#actSub").textContent = kind === "move" ? "اكتب رقم هاتفك المسجّل وسيُنقل تسجيلك إلى هذه المجموعة فوراً." : "يكتب الوصف ويعدّله أي عضو في المجموعة برقم هاتفه المسجّل فيها.";
    $("#actProjWrap").hidden = kind !== "proj";
    af.project.value = g.project || "";
    $("#actGo").textContent = kind === "move" ? "تأكيد الانتقال" : "حفظ الوصف";
    if (S.me && !af.phone.value) af.phone.value = S.me.phone;
    showMsg($("#actMsg"), "");
    dlg.showModal(); (af.phone.value ? (kind === "proj" ? af.project : $("#actGo")) : af.phone).focus();
  }
  $("#groupsView").addEventListener("click", (e) => {
    const m = e.target.closest("[data-move]"), p = e.target.closest("[data-proj]");
    if (m) openAct("move", Number(m.dataset.move)); else if (p) openAct("proj", Number(p.dataset.proj));
  });
  $("#actCancel").addEventListener("click", () => dlg.close());
  af.addEventListener("submit", async (e) => {
    e.preventDefault();
    const phone = normPhone(af.phone.value), msg = $("#actMsg"), btn = $("#actGo");
    if (!phone) { showMsg(msg, "رقم الهاتف غير صحيح، اكتبه بالشكل 01012345678"); return; }
    showMsg(msg, ""); busy(btn, true);
    try {
      if (act.kind === "move") {
        const r = await api("mjs_move", { p_phone: phone, p_group: act.num });
        toast(`تم نقل ${r.name} من المجموعة ${r.from} إلى المجموعة ${r.to}`, 3600);
        if (S.me && S.me.phone === phone) S.me.group_num = act.num;
      } else {
        await api("mjs_group_project", { p_phone: phone, p_group: act.num, p_text: af.project.value });
        toast(`تم حفظ وصف مشروع المجموعة ${act.num}`);
      }
      dlg.close(); await loadPublic(); if (S.me) fillEditor();
    } catch (err) { showMsg(msg, err.message); }
    finally { busy(btn, false); }
  });

  /* ---------- نسخ البيانات ---------- */
  function fillCopyGroups() {
    const sel = $("#cg"), cur = sel.value, g = (S.pub && S.pub.groups) || [];
    sel.innerHTML = '<option value="">كل المجموعات</option>' + g.map((x) => `<option value="${x.num}">المجموعة ${x.num} (${x.count} طالب)</option>`).join("");
    sel.value = cur;
  }
  function copyRows() {
    const g = (S.pub && S.pub.groups) || [], only = $("#cg").value;
    return g.filter((x) => (!only || String(x.num) === only) && (x.count || $("#cempty").checked || only));
  }
  function renderCopy() {
    const rows = copyRows(), proj = $("#cproj").checked, cohort = (S.pub && S.pub.cohort) || "جامعة المنصورة · ماجستير الدفعة الثانية 2026";
    let out;
    if ($("#cfmt").value === "table") {
      const lines = ["رقم المجموعة\tم\tالاسم الكامل" + (proj ? "\tوصف المشروع" : "")];
      rows.forEach((x) => (x.members || []).forEach((m, i) => lines.push(`${x.num}\t${i + 1}\t${m}` + (proj ? "\t" + (x.project || "").replace(/\s+/g, " ") : ""))));
      out = lines.join("\n");
    } else {
      const parts = [cohort, "قائمة الطلاب حسب مجموعات العمل", ""];
      rows.forEach((x) => {
        parts.push(`▪ المجموعة ${x.num}${x.title ? " · " + x.title : ""} (${x.count} من ${x.capacity || "—"})`);
        if (proj) parts.push("المشروع: " + (x.project || "لم يُحدَّد بعد"));
        (x.members || []).forEach((m, i) => parts.push(`${i + 1}. ${m}`));
        if (!(x.members || []).length) parts.push("لا يوجد طلاب");
        parts.push("");
      });
      parts.push(`الإجمالي: ${rows.reduce((a, x) => a + x.count, 0)} طالب`);
      out = parts.join("\n");
    }
    $("#cout").value = out;
  }
  ["#cg", "#cfmt", "#cproj", "#cempty"].forEach((id) => $(id).addEventListener("change", renderCopy));
  $("#cbtn").addEventListener("click", async () => {
    const t = $("#cout").value;
    try { await navigator.clipboard.writeText(t); }
    catch { $("#cout").select(); document.execCommand("copy"); }
    toast("تم نسخ القائمة، الصقها حيث تريد");
  });
  $("#ccsv").addEventListener("click", () => {
    const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const lines = [["رقم المجموعة", "م", "الاسم الكامل", "وصف المشروع"].map(q).join(",")];
    copyRows().forEach((x) => (x.members || []).forEach((m, i) => lines.push([x.num, i + 1, m, x.project || ""].map(q).join(","))));
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = "طلاب-ماجستير-المنصورة-" + ($("#cg").value ? "المجموعة-" + $("#cg").value : "كل-المجموعات") + ".csv";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast("تم تنزيل الملف");
  });

  /* ---------- التسجيل ---------- */
  function readForm(f, gname) {
    const fd = new FormData(f);
    const chosen = f.querySelector(`input[name=${gname}]:checked`);
    return {
      name: cleanName(fd.get("name")), phoneRaw: String(fd.get("phone") || ""), phone: normPhone(fd.get("phone")),
      email: String(fd.get("email") || "").trim().toLowerCase(), group: chosen ? Number(chosen.value) : null,
      notes: String(fd.get("notes") || "").trim(),
    };
  }
  function validate(d, needPin) {
    if (!d.name) return "اكتب الاسم الكامل";
    if (/[0-9٠-٩<>{}@#$%^*=_|\\/]/.test(d.name)) return "الاسم يجب أن يحتوي على حروف فقط";
    if (d.name.split(" ").length < 3) return "اكتب الاسم ثلاثياً على الأقل";
    if (!d.phone) return "رقم الهاتف غير صحيح، اكتبه بالشكل 01012345678";
    if (d.email && !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(d.email)) return "البريد الإلكتروني غير صحيح";
    if (!d.group) return "اختر رقم المجموعة";
    return null;
  }
  $("#regForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget, btn = f.querySelector("button[type=submit]"), msg = $("#regMsg");
    const d = readForm(f, "rg"); const bad = validate(d, true);
    if (bad) { showMsg(msg, bad); return; }
    showMsg(msg, ""); busy(btn, true, "جارٍ التسجيل…");
    try {
      const r = await api("mjs_register", { p_name: d.name, p_phone: d.phone, p_email: d.email, p_group: d.group, p_notes: d.notes });
      S.token = r.token; S.me = r.student; store.set("stoken", r.token);
      f.reset(); f.hidden = true;
      const s = r.student;
      $("#regDone").hidden = false;
      $("#regDone").innerHTML = `<h2>تم تسجيلك بنجاح ✓</h2><p class="sub">احتفظ بكود الطالب. لتعديل بياناتك لاحقاً اكتب رقم هاتفك في تبويب «تعديل بياناتي».</p>
        <div class="code">${esc(s.code)}</div>
        <dl class="kv"><dt>الاسم</dt><dd>${esc(s.full_name)}</dd><dt>الهاتف</dt><dd class="ltr">${esc(s.phone)}</dd>
        ${s.email ? `<dt>البريد</dt><dd class="ltr">${esc(s.email)} <small>(مخفي)</small></dd>` : ""}<dt>المجموعة</dt><dd>${esc(s.group_num)}</dd><dt>تاريخ التسجيل</dt><dd class="num">${esc(s.created_date)}</dd></dl>
        <div class="actions" style="justify-content:center"><button class="btn pri" type="button" id="toEdit">مراجعة بياناتي</button><button class="btn ghost" type="button" id="toGroups">عرض المجموعات</button></div>`;
      $("#toEdit").onclick = () => { showEditor(); go("edit"); };
      $("#toGroups").onclick = () => go("groups");
      toast("تم التسجيل في المجموعة " + s.group_num);
      loadPublic();
    } catch (err) { showMsg(msg, err.message); loadPublic(); }
    finally { busy(btn, false); }
  });

  /* ---------- الدخول والتعديل ---------- */
  function fillEditor() {
    const s = S.me, f = $("#editForm");
    f.name.value = s.full_name; f.phone.value = s.phone; f.email.value = ""; f.email.placeholder = s.email ? s.email + " (مخفي)" : "اختياري، مثل name@example.com"; f.notes.value = s.notes || "";
    $("#myCode").textContent = s.code;
    $("#myMeta").textContent = `تاريخ التسجيل ${s.created_date} · آخر تعديل ${s.updated}`;
    renderPicker($("#editGroups"), "eg", s.group_num);
  }
  function showEditor() { $("#loginForm").hidden = true; $("#editForm").hidden = false; fillEditor(); }
  function showLogin() { $("#loginForm").hidden = false; $("#editForm").hidden = true; }

  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget, btn = f.querySelector("button"), msg = $("#loginMsg");
    const phone = normPhone(f.phone.value);
    if (!phone) { showMsg(msg, "رقم الهاتف غير صحيح، اكتبه بالشكل 01012345678"); return; }
    showMsg(msg, ""); busy(btn, true, "جارٍ البحث…");
    try {
      const r = await api("mjs_student_phone_login", { p_phone: phone });
      S.token = r.token; S.me = r.student; store.set("stoken", r.token); f.reset(); showEditor();
    } catch (err) { showMsg(msg, err.message); }
    finally { busy(btn, false); }
  });

  $("#editForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.currentTarget, btn = f.querySelector("button[type=submit]"), msg = $("#editMsg");
    const d = readForm(f, "eg"); const bad = validate(d, false);
    if (bad) { showMsg(msg, bad); return; }
    showMsg(msg, ""); busy(btn, true);
    try {
      S.me = await api("mjs_student_update", { p_token: S.token, p_name: d.name, p_phone: d.phone, p_email: d.email, p_group: d.group, p_notes: d.notes, p_new_pin: "" });
      fillEditor(); showMsg(msg, "تم حفظ التعديلات بنجاح", "ok"); toast("تم حفظ التعديلات"); loadPublic();
    } catch (err) {
      if (err.code === "28000") { logout(); showMsg($("#loginMsg"), err.message); }
      else showMsg(msg, err.message);
    } finally { busy(btn, false); }
  });

  async function logout() {
    const t = S.token; S.token = null; S.me = null; store.del("stoken"); showLogin();
    if (t) try { await api("mjs_logout", { p_token: t }); } catch {}
  }
  $("#logoutBtn").addEventListener("click", logout);
  $("#delMe").addEventListener("click", async (e) => {
    const btn = e.currentTarget, msg = $("#editMsg");
    if (btn.dataset.sure !== "1") { btn.dataset.sure = "1"; btn.textContent = "اضغط مرة أخرى لتأكيد الحذف"; setTimeout(() => { btn.dataset.sure = ""; btn.textContent = "حذف تسجيلي"; }, 5000); return; }
    btn.dataset.sure = ""; busy(btn, true, "جارٍ الحذف…");
    try {
      const r = await api("mjs_self_delete", { p_phone: S.me.phone });
      toast("تم حذف تسجيل " + r.name); await logout(); loadPublic();
    } catch (err) { showMsg(msg, err.message); }
    finally { busy(btn, false); btn.textContent = "حذف تسجيلي"; }
  });

  // تطبيع فوري للأرقام العربية في حقول الأرقام
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches && t.matches("input[inputmode=numeric],input[inputmode=tel]")) {
      const v = digits(t.value); if (v !== t.value) t.value = v;
    }
  });

  (async function init() {
    go((location.hash || "#register").slice(1), false);
    await loadPublic();
    if (S.token) {
      try { S.me = await api("mjs_student_me", { p_token: S.token }); showEditor(); }
      catch { S.token = null; store.del("stoken"); }
    }
    setInterval(() => { if (!document.hidden) loadPublic(); }, 30000);
  })();
})();
