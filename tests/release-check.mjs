import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const failures = [];
const check = (ok, name, fix='') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || !fix ? '' : ` — ${fix}`}`);
  if (!ok) failures.push(name);
};
const has = (needle, name) => check(html.includes(needle), name, `missing: ${needle}`);

// 1) Every inline script must parse. A syntax/TDZ-style load failure killed
// Send and every later button binding on 2026-12-30.
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
check(scripts.length >= 3, `inline scripts found (${scripts.length})`);
scripts.forEach((code, i) => {
  try { new vm.Script(code, { filename: `inline-script-${i + 1}.js` }); check(true, `script ${i + 1} parses`); }
  catch (e) { check(false, `script ${i + 1} parses`, e.message); }
});
has('window.__hubErrors=[]', 'early page-error capture for buyer self-check');

// 2) Required controls exist once, and static buttons are addressable.
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
check(dupes.length === 0, 'no duplicate element IDs', [...new Set(dupes)].join(', '));
for (const id of ['send','input','settingsBtn','backdropBtn','closeDrawer','guideBtn','guideClose',
  'addSongTop','aiChoice','saveKey','saveDs','saveGen','saveLocal','checkLocal',
  'statusGemini','statusDeepseek','statusGeneric','statusLocal','runSelfCheck','selfCheck']) {
  check(ids.includes(id), `#${id} exists`);
}
const buttons = [...html.matchAll(/<button\b([^>]*)>/gi)].map(m => m[1]);
const anonymous = buttons.filter(b => !/\bid=/.test(b) && !/\bdata-/.test(b) && !/\bonclick=/.test(b));
check(buttons.length > 100, `static buttons inventoried (${buttons.length})`);
check(anonymous.length <= 1, 'static buttons have id/data hooks', `${anonymous.length} anonymous`);

// 3) Send / Close / Esc have both main and failsafe paths.
has("$('send').onclick", 'Send click handler');
has("e.key==='Enter'", 'Enter-to-send handler');
has('closeToShow', 'Close-to-Show failsafe');
has("e.key==='Escape'", 'Esc closes Settings');
has('drawerScrim', 'scrim click path present');
has('Back to Show Screen', 'Close gives visible feedback');

// 4) Front screen can only show front cards.
has('body.show-mode .card[data-tabs]:not([data-tabs~="show"]){display:none!important}',
  'front-card CSS guard');
for (const id of ['cardSongQueue','cardFeedPreview','cardChat']) {
  check(new RegExp(`id="${id}"[^>]*data-tabs="[^"]*\\bshow\\b|data-tabs="[^"]*\\bshow\\b"[^>]*id="${id}"`).test(html),
    `${id} is a front card`);
}

// 5) Local Test and chat share one connection path, with hard timeouts.
check((html.match(/resolveLocalConnection\(\)/g) || []).length >= 3,
  'Local Test and chat share resolveLocalConnection');
has('http://localhost:8787/ollama', 'Local helper proxy path');
has('/api/tags', 'Local exact-model detection');
check(/10000|10 ?\* ?1000/.test(html), 'Local test 10-second timeout');
check(/120000|120 ?\* ?1000/.test(html), 'Local chat timeout');
has('Testing Local AI…', 'Local test shows progress');
check(!/Local AI Offline — check your key/.test(html), 'Local offline words never say check your key');

// 6) Connect/Test always answer in plain words.
for (const phrase of ['paste your Gemini key', 'saved on this device. Now tap Test',
  'Connected — Local AI', 'Local AI Offline', 'Tap Connect, then Test']) {
  has(phrase, `Connect feedback: ${phrase}`);
}

// 7) Buyer first-open self-check + troubleshooting.
for (const phrase of ['Hub Self-Check','All green — your Hub is ready','One thing needs fixing',
  'Run Hub Self-Check','IF SOMETHING LOOKS WRONG — QUICK FIXES',
  'Buttons do nothing / Send does nothing','Settings will not close',
  'Local AI stuck on Testing','screenshot the red line']) {
  has(phrase, `buyer safety: ${phrase}`);
}
has("localStorage.getItem('oglSelfCheckVersion')", 'self-check runs first open per version');

// 8) Fresh version / cache: build marker, no-cache meta, Vercel headers,
// and this gate wired as the Vercel build command so failure blocks deploy.
has('<meta name="hub-build" content="premium-backdrops-2">', 'build version marker');
has('Cache-Control" content="no-cache, no-store, must-revalidate"', 'no-cache meta');
check(vercel.buildCommand === 'node tests/release-check.mjs',
  'Vercel build runs release gate (failure blocks deploy)');
const headerText = JSON.stringify(vercel.headers || []);
check(headerText.includes('no-cache, no-store, must-revalidate'),
  'Vercel no-cache headers for fresh version');

// 8b) Host Vibe present and wired into every AI prompt.
for (const id of ['hostVibe','vibeEnergy','vibeStyle','vibeSlang','vibeCuss','vibeHostName','vibeShowName','vibeAudience','vibePhrases','saveVibe','previewVibe']) {
  check(ids.includes(id), `#${id} exists`);
}
has("vibePrompt()+'\\n\\n'+GENERAL_RULES", 'vibe injected into AI prompt');
has('Never imitate a racial', 'vibe anti-stereotype guardrail');
has('HOST VIBE — MAKE THE AI SOUND LIKE YOU', 'guide Host Vibe section');


// 8c) Premium backdrop sets: full roster, matching guests, no Christmas/QR.
for (const name of ['Midnight Outlaw Studio','Concert Stage','Hip-Hop / R&B City Nights',
  'Indie Artist Loft','Neon DJ Club','Country Sunset Stage','Psychedelic Soul Stage',
  'Seller Merch Showroom','Luxe Boutique','Late-Night Talk Studio','Creator Studio',
  'Graffiti Street','Minimal Studio']) {
  has(name, `premium backdrop set: ${name}`);
}
has('Premium broadcast sets', 'picker explains premium sets');
has('--guest-bg', 'guest boxes match host backdrop');
check(!/Christmas|Warm Holiday/i.test(html.split('const THEMES=')[1].split('];')[0]),
  'no Christmas backdrop set');
check(!/scan to pay/i.test(html.split('id="backdrop"')[1].split('<script>')[0]),
  'no scan-to-pay on backdrop overlay');


for (const name of ['DJ Turntables Booth','Skyscraper City Skyline','Rooftop Sunset City',
  'Golden Sunset Horizon','Outdoor Festival Stage','Mountain Sunset Vista','Outdoor / City']) {
  has(name, `extra backdrop set: ${name}`);
}
for (const phrase of ['My Favorite 4','bdFavBar','hub2.bdFavs','Favorite 4 is full',
  'Extra Backdrop Packs','custom-made backdrop','PREVIEW','No payment link is live yet']) {
  has(phrase, `favorites/paid: ${phrase}`);
}
check(html.indexOf('Extra Backdrop Packs') < html.indexOf('id="bdPicker"'),
  'paid pack previews in Settings, not picker/live');
check(!/PREVIEW/.test(html.split('id="backdrop"')[1].split('<script>')[0]),
  'no watermark/paid preview on backdrop overlay');

// 9) No published payment links.
check(!/square\.link|buy\.stripe\.com|checkout\.stripe\.com/i.test(html),
  'no published Square/Stripe payment link');
has('Payment link is held until Mercy approves', 'payment link held notice');

if (failures.length) {
  console.error(`\nRELEASE BLOCKED: ${failures.length} check(s) failed. Fix before deploy.`);
  process.exit(1);
}
console.log('\nRELEASE CHECK PASSED — safe to deploy.');
