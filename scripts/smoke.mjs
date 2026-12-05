/**
 * A smoke test in a real browser: loads the app in headless Chrome and walks
 * through the main paths (find a satellite, its next sighting, star it, open
 * a pass, the sky view and Escape, a place by name and keeping it, miles),
 * failing on any step that does not do what it should or on any uncaught
 * error in the page.
 *
 * Needs the app running (npm run build && npm start, or npm run dev) and
 * Chrome or Chromium installed. No packages: it speaks the DevTools protocol
 * over Node's own WebSocket.
 *
 * Usage: npm run smoke [-- http://localhost:3000]
 * Chrome is looked for in the usual places; set CHROME_PATH to choose one.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = (process.argv[2] ?? process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  const found = candidates.find((p) => p && existsSync(p));
  if (!found) throw new Error('No Chrome found: set CHROME_PATH to a Chrome or Chromium executable.');
  return found;
}

// ---- Chrome and the DevTools protocol ----

const profile = mkdtempSync(join(tmpdir(), 'ephemeris-smoke-'));
const chrome = spawn(
  findChrome(),
  [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--window-size=1280,800',
    '--no-first-run',
    '--no-default-browser-check',
    // WebGL without a GPU, as on a CI runner.
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

let port;
for (let i = 0; i < 100 && !port; i++) {
  await sleep(100);
  try {
    port = Number(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]);
  } catch {
    // not written yet
  }
}
if (!port) throw new Error('Chrome did not start.');

const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});

let nextId = 0;
const pending = new Map();
const pageErrors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    pageErrors.push(d.exception?.description ?? d.text);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++nextId;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) =>
  (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
const key = async (k, code, keyCode) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: keyCode });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: keyCode });
};
const type = (text) => send('Input.insertText', { text });
/** Click the first element matching `selector` whose text starts with `text` (or any, if no text). */
const click = (selector, text = '') =>
  evaluate(`(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(selector)})]
      .find((e) => (e.textContent ?? '').trim().startsWith(${JSON.stringify(text)}));
    if (!el) return false;
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    el.click();
    return true;
  })()`);
/** Wait until `expression` is truthy in the page, up to `ms`. */
async function until(expression, ms = 10_000) {
  for (let waited = 0; waited < ms; waited += 250) {
    if (await evaluate(expression)) return true;
    await sleep(250);
  }
  return false;
}
const prefs = () => evaluate(`JSON.parse(localStorage.getItem('ephemeris-prefs') ?? '{}').state ?? {}`);

// ---- The walk ----

let failures = 0;
async function step(name, run) {
  try {
    const ok = await run();
    if (!ok) throw new Error('did not happen');
    console.log(`  ok    ${name}`);
  } catch (err) {
    failures++;
    console.log(`  FAIL  ${name}: ${err instanceof Error ? err.message : err}`);
  }
}

console.log(`Smoke test against ${base}`);
await send('Runtime.enable');
await send('Page.enable');

try {
  // Start from London, with kilometres, whatever the machine's locale.
  await send('Page.navigate', { url: base });
  await sleep(1500);
  await evaluate(
    `localStorage.setItem('ephemeris-prefs', JSON.stringify({ state: { observer: { latDeg: 51.5, lonDeg: -0.13, altKm: 0 }, units: 'km' }, version: 1 }))`,
  );
  await send('Page.navigate', { url: base });

  await step('the catalogue loads and the globe is drawn', async () => {
    if (!(await until(`/satellites in orbit now/.test(document.body.innerText)`, 90_000))) throw new Error('no catalogue');
    return evaluate(`!!document.querySelector('canvas')`);
  });

  await step('Find opens with / and selects the ISS', async () => {
    await key('/', 'Slash', 191);
    if (!(await until(`!!document.querySelector('[cmdk-input]')`))) throw new Error('Find did not open');
    await type('25544');
    await sleep(400);
    await key('Enter', 'Enter', 13);
    return until(`/ISS/.test(document.querySelector('#inspector-name')?.textContent ?? '')`);
  });

  await step('its page says when it can next be seen from here', () =>
    until(`/(Visible|Not visible) from you/.test(document.querySelector('#inspector-name')?.parentElement?.textContent ?? '')`),
  );

  await step('the star keeps the ISS in your favourites, and S takes it off', async () => {
    await click('button[aria-label="Star"]');
    await sleep(300);
    if (!(await prefs()).favourites?.includes(25544)) throw new Error('the star did not keep it');
    await evaluate(`document.activeElement?.blur()`);
    await key('s', 'KeyS', 83);
    await sleep(300);
    if ((await prefs()).favourites?.includes(25544)) throw new Error('S did not unstar it');
    await key('s', 'KeyS', 83);
    await sleep(300);
    return (await prefs()).favourites?.includes(25544);
  });

  await step('a pass opens with its sky chart', async () => {
    await click('[role=tab]', 'Passes');
    if (!(await until(`document.querySelectorAll('li [data-state]').length > 0`))) throw new Error('no passes listed');
    await click('li button[data-state]');
    return until(`/Closest approach/.test(document.body.innerText)`);
  });

  await step('V opens the sky view, it is read out, and Escape closes it alone', async () => {
    await evaluate(`document.activeElement?.blur()`);
    await key('v', 'KeyV', 86);
    if (!(await until(`!!document.querySelector('[aria-label="Sky view"]')`))) throw new Error('did not open');
    if (!(await until(`document.querySelector('[aria-label="Sky view"]').contains(document.activeElement)`))) {
      throw new Error('the keys still go to the page behind it');
    }
    if (!(await until(`/Looking/.test(document.querySelector('[aria-label="Sky view"] .sr-only')?.textContent ?? '')`))) {
      throw new Error('no words for screen readers');
    }
    await key('Escape', 'Escape', 27);
    if (!(await until(`!document.querySelector('[aria-label="Sky view"]')`))) throw new Error('Escape did not close it');
    return evaluate(`!!document.querySelector('#inspector-name')`);
  });

  await step('a place found by name becomes your location', async () => {
    await click('button[aria-label="Change your location"]');
    if (!(await until(`!!document.querySelector('#place')`))) throw new Error('no place field');
    await evaluate(`document.querySelector('#place').focus()`);
    await type('Nairobi');
    if (!(await until(`/Kenya/.test(document.querySelector('[aria-label="Places found"]')?.textContent ?? '')`))) {
      throw new Error('Nairobi not found');
    }
    await click('[aria-label="Places found"] button');
    await sleep(300);
    const { observer } = await prefs();
    return observer && Math.abs(observer.latDeg + 1.28) < 0.05 && Math.abs(observer.lonDeg - 36.82) < 0.05;
  });

  await step('the place is kept by name and the location link shows it', async () => {
    await click('button[aria-label="Change your location"]');
    if (!(await until(`!!document.querySelector('#keep-place')`))) throw new Error('no field to keep the place');
    await evaluate(`document.querySelector('#keep-place').focus()`);
    await type('Safari');
    await click('form button[type=submit]', 'Keep');
    if (!(await until(`!!document.querySelector('[aria-label="Your places"] [aria-current]')`))) throw new Error('not kept');
    await key('Escape', 'Escape', 27);
    if (!(await until(`!document.querySelector('[role=dialog]')`))) throw new Error('the window did not close');
    if (!(await evaluate(`!!document.querySelector('#inspector-name')`))) throw new Error('Escape cleared the selection too');
    if (!(await prefs()).savedPlaces?.some((p) => p.name === 'Safari')) throw new Error('not saved');
    return until(`/Safari/.test(document.querySelector('button[aria-label="Change your location"]')?.textContent ?? '')`);
  });

  await step('miles turn on in Layers and the readout follows', async () => {
    await click('nav[aria-label=Tools] button', 'Layers');
    if (!(await until(`!!document.querySelector('#miles')`))) throw new Error('no miles switch');
    await click('#miles');
    return until(`/mi\\/s/.test(document.body.innerText)`);
  });

  await step('no uncaught errors in the page', async () => {
    if (pageErrors.length) throw new Error(pageErrors.join(' | ').slice(0, 500));
    return true;
  });
} finally {
  ws.close();
  chrome.kill();
  await sleep(500);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    // Chrome may still hold a file on Windows: the system's temp cleanup takes it.
  }
}

if (failures) {
  console.log(`${failures} step${failures === 1 ? '' : 's'} failed.`);
  process.exit(1);
}
console.log('All steps passed.');
