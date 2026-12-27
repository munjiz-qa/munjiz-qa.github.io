// يختبر البرنامج بعد تثبيته فعلاً: node test.cjs <مسار exe>
const { _electron } = require('playwright-core'), fs = require('fs'), os = require('os'), path = require('path');
const ok = (c, m) => { if (!c) throw Error(m); console.log('ok', m); };
(async () => {
  const start = async () => { const a = await _electron.launch({ executablePath: process.argv[2], args: process.platform === 'linux' ? ['--no-sandbox'] : [] }), p = await a.firstWindow(); await p.waitForSelector('[data-m=p]'); return [a, p]; };
  let [a, p] = await start(); const er = []; p.on('pageerror', e => er.push(e.message));
  await p.context().setOffline(true);
  await p.evaluate(() => document.fonts.ready); ok(await p.evaluate(() => document.fonts.check('16px Readex', 'سكري')), 'font');
  await p.screenshot({ path: 'dist/home.png' });
  await p.click('[data-m=p]');
  for (let i = 0; i < 32; i++) { await p.click(`.opt[data-k="${i % 4 ? 0 : 1}"]`); if (!i) await p.screenshot({ path: 'dist/question.png' }); await p.click('#nx'); }
  ok((await p.textContent('.score')).trim() === '24 / 32', 'practice 24/32');
  await p.click('[data-home]'); await p.click('[data-m=x]');
  for (let i = 0; i < 20; i++) { await p.click('.opt[data-k="0"]'); await p.click(i < 19 ? '#nx' : '#fin'); }
  ok((await p.textContent('.score')).trim() === '20 / 20', 'exam 20/20');
  await p.click('[data-home]'); await p.click('[data-m=e]'); await p.click('#sh'); ok(await p.locator('.model li').first().isVisible(), 'essay');
  await p.click('[data-home]'); await p.click('[data-m=c]'); await p.click('#fl'); await p.click('#y'); await p.click('[data-home]');
  const f = path.join(await a.evaluate(({ app }) => app.getPath('temp')), 'Diabetes-Lecture-Map.pdf'); fs.rmSync(f, { force: true });
  await p.click('a[href="lecture-map.pdf"]'); await p.waitForTimeout(2000); ok(fs.readFileSync(f).subarray(0, 4).toString() === '%PDF', 'pdf opens');
  ok(await p.locator('#win').isHidden(), 'no download link inside app'); ok(!er.length, 'no errors ' + er);
  await a.close(); [a, p] = await start();
  ok((await p.textContent('[data-m=x]')).includes('20 / 20'), 'progress kept after restart'); await a.close(); console.log('ALL PASS');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
