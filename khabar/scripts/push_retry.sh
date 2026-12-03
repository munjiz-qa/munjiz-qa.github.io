#!/usr/bin/env bash
# دفع التزام التشغيل الآلي مع إعادة المحاولة (تستعمله khabar.yml وkhabar-autopilot.yml وkhabar-agent.yml).
# الملفات المشتقة (فهرس البحث وصفحات المشاركة وتقرير الشفافية) قد تتعارض مع التزام آخر؛ تُقدَّم نسخة هذا التشغيل.
# -X theirs لا يحل تعارض «حذف وتعديل» (فشل الطيار الآلي بسببه في 3 ديسمبر 2026)، فيُحسم هنا بنسخة هذا التشغيل أيضاً.
for i in 1 2 3; do
  if git pull --rebase -X theirs -q; then git push && exit 0
  else
    for _ in 1 2 3 4 5; do
      u=$(git diff --name-only --diff-filter=U)
      [ -z "$u" ] && break
      echo "تعارض يُحسم بنسخة هذا التشغيل: $u"
      git diff --name-only --diff-filter=U -z | xargs -0 -r git add -A --
      GIT_EDITOR=true git rebase --continue >/dev/null 2>&1 || true
    done
    if [ ! -d "$(git rev-parse --git-path rebase-merge)" ] && [ ! -d "$(git rev-parse --git-path rebase-apply)" ]; then git push && exit 0; fi
  fi
  git rebase --abort 2>/dev/null || true
  sleep 5
done
exit 1
