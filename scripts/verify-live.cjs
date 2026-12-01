// After a publish: waits until the live site is serving this exact commit, then checks the page and the AI model
// are really there. Run by the publish workflow; fails loudly so a broken publish is never silent.
//   node scripts/verify-live.cjs [commit]     (the commit defaults to GITHUB_SHA, then to the checked-out commit)
const { execSync } = require('child_process');
const site = require('../monitor/config.json').site;
const want = process.argv[2] || process.env.GITHUB_SHA || execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let live = null;
  for (let i = 0; i < 36; i++) { // up to 6 minutes: the pages network takes a moment to switch over
    try { const r = await fetch(`${site}version.json?t=${Date.now()}`, { cache: 'no-store' }); if (r.ok) live = (await r.json()).commit; } catch (e) {}
    if (live === want) break;
    await sleep(10000);
  }
  if (live !== want) throw Error(`The live site is serving ${live ? live.slice(0, 7) : 'no version file'}, not ${want.slice(0, 7)}. The publish did not take effect.`);
  const page = await fetch(site + '?t=' + Date.now()), text = page.ok ? await page.text() : '';
  if (!/<title>[^<]*Park\.AI/i.test(text) || !/Content-Security-Policy/.test(text)) throw Error('The live page is missing its title or its security policy.');
  const model = await fetch(site + 'ai/yolox_s.onnx', { method: 'HEAD' });
  if (!model.ok) throw Error(`The AI model is not being served (status ${model.status}).`);
  console.log(`Live site confirmed: commit ${want.slice(0, 7)}, page and AI model present.`);
})().catch(e => { console.error('PUBLISH NOT CONFIRMED:', e.message); process.exit(1); });
