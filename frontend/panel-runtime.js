import {confirmAction} from './confirmation.jsx';
import {startDiagnostics} from './debug-runtime.jsx';
import {boardVersion} from './wire.jsx';

export const FEATS = [
  [0, 'Тряска', 'встряхнёшь — закружится голова'],
  [1, 'Подуть', 'подуешь в микрофон — зажмурится'],
  [2, 'Сон экраном вниз', 'положишь экраном вниз — уснёт и погасит экран'],
  [3, 'Звук', 'Пип пищит, мурчит и ворчит'],
  [4, 'Зарядка = еда', 'на зарядке радуется и наедается'],
  [6, 'Громкие звуки', 'хлопок рядом его пугает'],
];

export function startPanel(fields, progress) {
const pwa = window.PipPwa;
const $ = id => fields.get(id) ?? document.getElementById(id);
const debugPage = $('pip-page-dev');
let diagnostics;
function refreshDiagnostics() {
  if (debugPage.hidden || !document.body.classList.contains('linked')) return;
  diagnostics ??= startDiagnostics(debugPage, fields, sendSetting);
  diagnostics.refresh();
}

const serialAvailable = 'serial' in navigator;
$('usb').hidden = serialAvailable === false;
$('nobrowser').hidden = serialAvailable;
$('ble').hidden = !('bluetooth' in navigator);
$('fwinfo').textContent = 'Для прошивки подключите Пипа кабелем напрямую или через USB-шлюз.';
let fw;
async function loadFirmware() {
  if (fw) return fw;
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = './firmware/firmware.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('Файл прошивки не найден'));
    document.head.append(script);
  });
  return fw = window.PIP_FIRMWARE;
}

/* ---------- the link: a USB serial port (Web Serial) or Bluetooth ---------- */
let port = null, reader = null, reading = null, ble = null, bleDevice = null, alive = 0, cfg = null;
let bridge = null, stopBridge = null;
let sendQueue = Promise.resolve(), profileWait = null;
const enc = new TextEncoder();
function send(c) {
  const p = port, g = ble, remote = bridge;
  const bytes = enc.encode(c + '\n');
  const sent = sendQueue.then(async () => {
    if (p && p === port && p.writable) {
      const w = p.writable.getWriter();
      try { await w.write(bytes); } finally { w.releaseLock(); }
    } else if (g && g === ble) {
      for (let i = 0; i < bytes.length; i += 20) await g.writeValueWithResponse(bytes.subarray(i, i + 20));
    } else if (remote && remote === bridge) {
      await pwa.api('command', {command:c}, remote);
    } else throw new Error('Брелок отключён');
  });
  sendQueue = sent.catch(() => {});
  return sent;
}
function sendSetting(c) {
  send(c).catch(e => state(e.message, !!(port || ble || bridge)));
}
function jsonLine(l) {
  try { return JSON.parse(l.slice(3)); } catch { return null; }
}
function onLine(l) {
  if (!debugPage.hidden) diagnostics?.onLine(l);
  if (l.startsWith('@S ')) {
    const s = jsonLine(l);
    if (!s || typeof s.m !== "string") return;
    alive = Date.now();
    $('mood').textContent = s.m;
    $('bat').textContent = s.bat >= 0 ? `${s.bat}%${s.ch ? ' · заряжается' : ''}` : '—';
  } else if (l.startsWith('@C ')) {
    const next = jsonLine(l);
    if (!Array.isArray(next?.links) || !Array.isArray(next.feat)) return;
    cfg = next;
    if (!profileWait) fill();
    else if (profileWait.matches(next)) profileWait.resolve();
  } else if (l.startsWith('@E ') && profileWait) {
    profileWait.reject(new Error('Брелок отклонил запись (' + l.slice(3) + ')'));
  }
  else if (l.startsWith('@B ') && batRows) {
    if (l === '@B end') {
      const csv = 'seq,uptime_s,mv,percent,charging,usb,eco,screen_lit_percent\n' + batRows.map(r => {
        const [seq, up, mv, pct, fl, lit] = r.split(' ').map(Number);
        return [seq, up, mv, pct, fl & 1, fl >> 1 & 1, fl >> 2 & 1, lit].join(',');
      }).join('\n') + '\n';
      const a = Object.assign(document.createElement('a'), {href: URL.createObjectURL(new Blob([csv], {type: 'text/csv'})), download: 'pip-battery.csv'});
      a.click();
      $('batState').textContent = `${batRows.length} строк`; $('batState').classList.add('show');
      batRows = null;
    } else batRows.push(l.slice(3));
  }
}
async function readLoop(p) {
  const dec = new TextDecoder();
  let acc = '';
  try {
    while (port === p && p.readable) {
      const current = reader = p.readable.getReader();
      try {
        for (;;) {
          const {value, done} = await current.read();
          if (done) return;
          acc += dec.decode(value, {stream: true});
          let i;
          while ((i = acc.indexOf('\n')) >= 0) {
            const line = acc.slice(0, i).replace(/\r$/, '');
            acc = acc.slice(i + 1);
            onLine(line);
          }
          if (acc.length > 8192) acc = '';
        }
      } catch {
        acc = '';
        break;
      } finally {
        current.releaseLock();
        if (reader === current) reader = null;
      }
    }
  } finally {
    if (port === p) {
      port = null;
      await p.close().catch(() => {});
      state('USB отключён', false);
    }
  }
}
async function openPort(p) {
  if (port) await closePort();
  await p.open({baudRate: 115200});
  port = p;
  try { await p.setSignals({dataTerminalReady: false, requestToSend: false}); } catch {}
  cfg = null;
  alive = Date.now();
  reading = readLoop(p);
  state('По кабелю', true);
  const ask = setInterval(() => {
    if (cfg || port !== p) clearInterval(ask);
    else send('config').catch(() => {});
  }, 1000);
}
async function closePort() {
  if (!port) return null;
  const p = port;
  port = null;
  await reader?.cancel().catch(() => {});
  await reading;
  await sendQueue;
  await p.close();
  return p;
}
function state(text, on) {
  const joined = on && !document.body.classList.contains('linked');
  $('state').textContent = text;
  document.body.classList.toggle('linked', on);
  $('debug-tools').inert = !on;
  $('debug-offline').hidden = on;
  if (!on) boardVersion.value = '';
  if (joined) refreshDiagnostics();
}
function dropBridge() {
  stopBridge?.();
  stopBridge = null;
  bridge = null;
}
function startBridge(key) {
  dropBridge();
  bridge = key;
  cfg = null;
  stopBridge = pwa.poll(key, onLine, connected =>
    state(connected ? 'USB-шлюз подключён' : 'Шлюз ждёт Пипа', connected));
}
$('bridge-form').onsubmit = async event => {
  event.preventDefault();
  const key = $('bridge-key').value.trim();
  try {
    await pwa.api('config', undefined, key);
    await closePort();
    bleDevice?.gatt.disconnect();
    pwa.saveToken(key);
    $('bridge-key').value = '';
    startBridge(key);
    await send('config').catch(() => {});
  } catch (error) { state(error.message, false); }
};
if (pwa.token()) {
  pwa.api('config').then(() => startBridge(pwa.token())).catch(error => state(error.message, false));
}
for (const [id, action, success] of [
  ['push-enable', pwa.enablePush, 'Уведомления включены'],
  ['push-test', () => pwa.api('test', {}), 'Тест отправлен в очередь шлюза'],
  ['push-disable', pwa.disablePush, 'Уведомления выключены'],
]) {
  $(id).addEventListener('click', async () => {
    $(id).disabled = true;
    try {
      await action();
      $('push-status').textContent = success;
    } catch (error) { $('push-status').textContent = error.message; }
    finally { $(id).disabled = false; }
  });
}
$('usb').addEventListener('click', async () => {
  try {
    const selected = await navigator.serial.requestPort({filters: [{usbVendorId: 0x303a}]});
    dropBridge();
    bleDevice?.gatt.disconnect();
    await openPort(selected);
  }
  catch (e) { if (e.name !== 'NotFoundError') state('Не вышло: ' + e.message, false); }
});
$('ble').addEventListener('click', async () => {
  const SVC = '50495044-4247-4b45-5950-455400000001', RX = '50495044-4247-4b45-5950-455400000002', TX = '50495044-4247-4b45-5950-455400000003';
  try {
    const dev = await navigator.bluetooth.requestDevice({filters: [{name: 'Pip'}], optionalServices: [SVC]});
    dropBridge();
    await closePort();
    bleDevice?.gatt.disconnect();
    bleDevice = dev;
    const svc = await (await dev.gatt.connect()).getPrimaryService(SVC);
    const tx = await svc.getCharacteristic(TX);
    ble = await svc.getCharacteristic(RX);
    let acc = '';
    const dec = new TextDecoder();
    tx.addEventListener('characteristicvaluechanged', e => {
      acc += dec.decode(e.target.value, {stream: true});
      let i;
      while ((i = acc.indexOf('\n')) >= 0) { onLine(acc.slice(0, i)); acc = acc.slice(i + 1); }
    });
    await tx.startNotifications();
    dev.addEventListener('gattserverdisconnected', () => {
      if (bleDevice !== dev) return;
      bleDevice = ble = null;
      if (!bridge && !port) state('Bluetooth отключился', false);
    });
    state('По Bluetooth', true);
    alive = Date.now();
    await send('config');
  } catch (e) { if (e.name !== 'NotFoundError') state('Bluetooth: ' + e.message, false); }
});
setInterval(() => { if ((port || ble) && Date.now() - alive > 4000 && alive) state('Пип не отвечает — переподключи', false); }, 1000);

const clean = s => s.replace(/[|\n\r]/g, ' ').trim();
const preview = () => {
  for (const id of ['first', 'last', 'org']) $('pv' + id[0].toUpperCase() + id.slice(1)).textContent = $(id).value || $(id).placeholder;
};
['first', 'last', 'org'].forEach(id => $(id).oninput = preview);
function fill() {
  $('first').value = cfg.first; $('last').value = cfg.last; $('org').value = cfg.org; preview();
  cfg.links.forEach((l, i) => { $('ls' + i).value = l[0]; $('lh' + i).value = l[1]; $('lu' + i).value = l[2]; });
  $('power').value = [15, 30, 60, 120, 300, 0].includes(cfg.power) ? cfg.power : 30;
  $('bright').value = cfg.bright;
  $('tapwake').checked = !!cfg.tapwake;
  $('eco').checked = !!cfg.eco;
  $('theme').value = cfg.theme; $('privacy').value = cfg.privacy;
  for (const [f] of FEATS) $('f' + f).checked = !!cfg.feat[f];
  $('ver').textContent = cfg.ver || '—';
  boardVersion.value = cfg.ver || '';
  $('needlink').textContent = 'Изменения сохраняются в самом брелоке сразу.';
}
function readFields(ids, max) {
  return ids.map((id, i) => {
    const value = clean($(id).value);
    const label = $(id).getAttribute('aria-label') || $(id).placeholder;
    if (enc.encode(value).length > max[i]) throw new Error('Поле «' + label + '» длиннее ' + max[i] + ' байт');
    return value;
  });
}
async function saveProfile(command, matches) {
  let timer;
  const reply = new Promise((resolve, reject) => {
    profileWait = {matches, resolve, reject};
    timer = setTimeout(() => reject(new Error('Брелок не подтвердил запись')), 5000);
  });
  try {
    await Promise.all([send(command), reply]);
  } finally {
    clearTimeout(timer);
    profileWait = null;
  }
}
async function save(label, action) {
  const buttons = [$('saveName'), $('saveLinks')];
  buttons.forEach(b => b.disabled = true);
  const out = $(label);
  out.classList.remove('show');
  try {
    await action();
    out.textContent = 'Сохранено';
    fill();
  } catch (e) {
    out.textContent = e.message;
  } finally {
    out.classList.add('show');
    buttons.forEach(b => b.disabled = false);
  }
}
$('saveName').addEventListener('click', () => save('savedName', async () => {
  const [first, last, org] = readFields(['first', 'last', 'org'], [31, 31, 23]);
  await saveProfile('name ' + [first, last, org].join('|'), c => c.first === first && c.last === last && c.org === org);
}));
$('saveLinks').addEventListener('click', () => save('savedLinks', async () => {
  const links = Array.from({length: 4}, (_, i) => readFields(['ls' + i, 'lh' + i, 'lu' + i], [19, 47, 199]));
  for (const [i, link] of links.entries()) {
    await saveProfile('link ' + i + ' ' + link.join('|'), c => link.every((v, k) => c.links[i]?.[k] === v));
  }
}));
$('power').onchange = e => sendSetting('power ' + e.target.value);
$('bright').onchange = e => sendSetting('bright ' + e.target.value);
$('tapwake').onchange = async ({target}) => {
  if (cfg?.tapwake === undefined) {
    target.checked = false;
    state(cfg ? 'Обновите прошивку для настройки пробуждения.' : 'Брелок отключён', !!(port || ble || bridge));
    return;
  }
  try {
    await send('tapwake ' + (target.checked ? 1 : 0));
    await send('config');
  } catch (e) {
    target.checked = !!cfg.tapwake;
    state(e.message, !!(port || ble || bridge));
  }
};
$('eco').onchange = e => sendSetting('eco ' + (e.target.checked ? 1 : 0));
$('theme').onchange = e => sendSetting('theme ' + e.target.value);
$('privacy').onchange = e => sendSetting('privacy ' + e.target.value);
for (const [id] of FEATS) $('f' + id).onchange = e => sendSetting('feat ' + id + ' ' + (e.target.checked ? 1 : 0));

$('devOn').addEventListener('click', () => sendSetting('dev 1'));
let batRows = null;
$('batGet').addEventListener('click', () => { batRows = []; sendSetting('bat'); });
$('batClear').addEventListener('click', async () => {
  if (await confirmAction('Очистить журнал батареи?', 'Все записи о заряде будут удалены с брелока.', 'Очистить')) {
    sendSetting('bat clear');
  }
});
$('devOff').addEventListener('click', () => sendSetting('dev 0'));

/* ---------- flashing (esptool-js) ---------- */
let flashInProgress = false;
$('flash').addEventListener('click', () => flashRelease());
async function flashRelease(selected) {
  if (!bridge && !serialAvailable) {
    $('flashState').textContent = 'Подключите USB-шлюз.';
    return;
  }
  if (!await confirmAction(selected ? 'Установить ' + selected.label + '?' : 'Обновить Пипа?', 'Оставьте брелок подключённым к USB до конца записи.', 'Прошить', 'primary')) return;
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  if (flashInProgress) return;
  flashInProgress = true;
  $('flash').disabled = true;
  try {
    $('flashState').textContent = 'Готовлюсь...';
    if (bridge) {
      await pwa.api('flash', selected ? {confirm:true, tag:selected.tag, asset:selected.asset} : {confirm:true}, bridge);
      $('flashState').textContent = selected ? 'Шлюз загружает релиз и прошивает Пипа…' : 'Шлюз записывает прошивку. Не отключайте кабель.';
      progress.value = '20%';
      const until = Date.now() + 180000;
      while (Date.now() < until) {
        await new Promise(resolve => setTimeout(resolve, 1200));
        const result = await pwa.api('flash', undefined, bridge);
        if (result.running) continue;
        if (result.result !== 'ok') throw new Error(result.error || 'Шлюз не смог записать прошивку');
        progress.value = '100%';
        $('flashState').textContent = 'Готово. Пип перезагружается.';
        return;
      }
      throw new Error('Шлюз ещё не подтвердил запись');
    }
    if (!port) {
      const writablePort = await navigator.serial.requestPort({filters: [{usbVendorId: 0x303a}]});
      await openPort(writablePort);
    }
    if (selected) $('flashState').textContent = 'Загружаю прошивку с GitHub…';
    const bundle = selected ? await pwa.api('release-firmware?' + new URLSearchParams({
      tag: selected.tag, asset: selected.asset,
    }), undefined, undefined, 45000) : await loadFirmware();
    if (!bundle?.parts?.length) throw new Error('Образ прошивки отсутствует');
    const {ESPLoader, Transport} = await import(/* @vite-ignore */ new URL('./vendor/esptool-0.7.1.js', location.href).href);
    /* ask Pip to show "Обновление" first: the screen keeps that frame while the chip is in the flasher.
       Firmware that is not Pip's (a factory one, an empty chip) never answers: then just go on after a few seconds. */
    $('flashState').textContent = 'Связываюсь с Пипом...';
    for (let t = 0; !cfg && t < 60; t++) await new Promise(r => setTimeout(r, 100));
    if (cfg) { await send('update'); await new Promise(r => setTimeout(r, 600)); }
    const p = await closePort();
    const transport = new Transport(p, true);
    const loader = new ESPLoader({transport, baudrate: 921600, terminal: {clean() {}, writeLine() {}, write() {}}});
    $('flashState').textContent = 'Связываюсь с брелоком...';
    await loader.main();
    const total = bundle.parts.reduce((n, x) => n + x.data.length * 0.75, 0);
    let done = 0, last = 0;
    await loader.writeFlash({
      fileArray: bundle.parts.map(x => ({data: b64(x.data), address: x.address})),
      flashMode: 'keep', flashFreq: 'keep', flashSize: 'keep', eraseAll: false, compress: true,
      reportProgress: (i, written, size) => {
        if (written < last) done += last;
        last = written;
        progress.value = Math.min(100, (done + written) / total * 100) + '%';
        $('flashState').textContent = 'Прошиваю... не отключай кабель';
      },
    });
    /* esptool-js 0.6.1 'hard_reset' only lets RTS go, it never pulls it: the chip stayed in the flasher with the last
       frame on screen. Pull EN low with RTS (DTR low keeps GPIO0 high: a normal boot), then let go. */
    await transport.setDTR(false);
    await transport.setRTS(true);
    await new Promise(r => setTimeout(r, 150));
    await transport.setRTS(false);
    await transport.disconnect();
    progress.value = '100%';
    $('flashState').textContent = 'Готово! Пип перезагружается. Через несколько секунд нажми «Подключить по USB», чтобы настроить его.';
    state('Не подключён', false);
  } catch (e) {
    $('flashState').textContent = 'Не получилось: ' + (e.message || e) + '. Загляни в «Не получается?» ниже.';
  } finally {
    flashInProgress = false;
    $('flash').disabled = false;
  }
}
return {refreshDiagnostics, flashRelease, openGame: id => send('open ' + id)};
}
