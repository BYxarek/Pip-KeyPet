import {ControlButtons, TuningGroup, renderControls} from './controls.jsx';
export const APPS = ['clock', 'care', 'qr', 'noise', 'badge', 'timer', 'stopwatch', 'torch', 'games', 'style', 'notify', 'music', 'camera', 'xo', 'eight', 'coin', 'dice', 'maze', 'remote', 'ball'];
export function startDiagnostics(fields) {
const pwa = window.PipPwa;
const $ = id => fields.get(id) ?? document.getElementById(id);
const NEED = ['еда', 'энергия', 'веселье', 'внимание', 'прогулки'];
const theme = getComputedStyle($('chart'));
const token = name => theme.getPropertyValue(name).trim();
const NEEDC = ['orange', 'blue', 'purple', 'red', 'green'].map(color => token('--color-text-' + color));
const POOLS = ['great', 'good', 'meh', 'low'];
// the palettes as in pet.rs pet_mood_why (day, then evening); the number is the weight
const POOLM = [
  ['happy 3', 'cheeky 2', 'curious 2', 'amazed 2', 'content 2', 'smug 1'], ['content 3', 'comfy 2', 'curious 2', 'amazed 1', 'neutral 2', 'cheeky 1'],
  ['neutral 3', 'skeptical 2', 'curious 2', 'suspicious 2', 'bored 1', 'cynical 1'], ['sad 3', 'despondent 2', 'gloomy 2', 'cynical 1', 'dismayed 1', 'hurt 1'],
  ['happy 2', 'content 3', 'comfy 2', 'cheeky 1', 'smug 1', 'love 1'], ['comfy 3', 'content 3', 'neutral 2', 'sleepy 1', 'curious 1', 'skeptical 1'],
  ['neutral 3', 'bored 2', 'skeptical 2', 'sleepy 1', 'cynical 1', 'suspicious 1'], ['sad 3', 'gloomy 3', 'despondent 2', 'lonely 1', 'tired 1', 'cynical 1']];
const BODY = ['батарея почти пуста → sick', 'две нужды на нуле → sick (по очереди с нуждами)', 'батарея садится → tired', 'батарея ниже нормы → nervous'];
const AFTER = [['выиграл у тебя', 'smug'], ['проиграл', 'indignant'], ['рекорд в игре', 'amazed'], ['испуг: громкий звук или уронили', 'afraid'],
  ['пачка уведомлений', 'dismayed'], ['обида: долго не заходили', 'hurt'], ['рад, что вернулись', 'happy'], ['надоели тычки', 'annoyed']];
const SITU = [['только проснулся', 'sleepy'], ['гуляет', 'curious / amazed'], ['на зарядке', 'comfy']];
const FEAT = ['тряска', 'подуть', 'лицом вниз', 'голос', 'батарея', 'время идёт', 'громкий звук'];
// the knobs of the tree (pet.rs pet_knobs): group, label
const KNOB = {
  great: ['палитры', 'great, валентность >'], good: ['палитры', 'good >'], meh: ['палитры', 'meh >'], hyst: ['палитры', 'залипание у черты'],
  evening_h: ['палитры', 'вечер с, ч'], drift: ['палитры', 'настрой гуляет за час'],
  stale: ['нужды', 'другое лицо через, мин'], sick_line: ['нужды', 'sick: две нужды ниже'],
  rare_chance: ['редкая карточка', 'шанс в день'], rare_min: ['редкая карточка', 'длится, мин'],
  bat_low: ['батарея', 'nervous ниже, %'], bat_tired: ['батарея', 'tired ниже, %'], bat_empty: ['батарея', 'sick ниже, %'],
  waking_min: ['чем занят', 'сонный после пробуждения, мин'], walk_now: ['чем занят', 'прогулка: шагов недавно'],
  away_h: ['встреча', 'не трогали, ч бодрствования'], sulk_love: ['встреча', 'обида, если внимание <'],
  after_win: ['послевкусие, с', 'выиграл → smug'], after_lose: ['послевкусие, с', 'проиграл → indignant'],
  after_record: ['послевкусие, с', 'рекорд → amazed'], after_fright: ['послевкусие, с', 'испуг → afraid'],
  after_flood: ['послевкусие, с', 'уведомления → dismayed'], after_sulk: ['послевкусие, с', 'обида → hurt'],
  after_missed: ['послевкусие, с', 'вернулись → happy'], after_fed_up: ['послевкусие, с', 'тычки → annoyed'],
  loud_db: ['звук', 'хлопок громче, дБ'], loud_jump: ['звук', 'и выше комнаты на, дБ'], shock_db: ['звук', 'shocked громче, дБ'],
  flood_n: ['уведомления', 'пачка: штук'], flood_s: ['уведомления', 'за, с'],
  furious: ['тычки', 'furious при раздражении ≥'], rage: ['тычки', 'rage ≥'], swear: ['тычки', 'swearing ≥'],
  meet_like: ['знакомство', 'шанс понравиться, %'], meet_shy: ['знакомство', 'доля shy среди «нравится»'],
  meet_wary: ['знакомство', 'доля suspicious среди «не нравится»'], meet_rude: ['знакомство', 'belligerent при раздражении ≥'],
  full_line: ['еда и игра', 'сыт выше'], disgust_s: ['еда и игра', 'disgusted: снова кормят в течение, с'],
  play_tired: ['еда и игра', 'no: играть при энергии <'], play_bored: ['еда и игра', 'yes: играть при веселье <'],
  rewake_min: ['сон', 'indignant: разбудили снова за, мин'],
};
const knobs = Object.create(null);

let names = [], tune = null, st = null, hist = [], histBuf = [], picked = new Set(), dragging = false;
// two ways to the board: the USB bridge (server-sent events), or straight over Bluetooth (Chrome's Web Bluetooth)
const SVC = '50495044-4247-4b45-5950-455400000001', RX = '50495044-4247-4b45-5950-455400000002', TX = '50495044-4247-4b45-5950-455400000003';
let bt = null, txQueue = Promise.resolve(), usb = null;
const send = c => {
  const p = usb, g = bt;
  const data = new TextEncoder().encode(c + '\n');
  txQueue = txQueue.then(async () => {
    if (p && p === usb && p.writable) {
      const w = p.writable.getWriter();
      try { await w.write(data); } finally { w.releaseLock(); }
    } else if (g && g === bt) {
      for (let i = 0; i < data.length; i += 20) await g.writeValueWithResponse(data.subarray(i, i + 20));
    } else if (pwa.token() && !p && !g) {
      await pwa.api('command', {command:c});
    }
  }).catch(e => { $('via').textContent = e.message; });
  return txQueue;
};
/* the cable straight from the browser (Web Serial): no bridge needed, the page can be a plain file */
$('usb').addEventListener('click', async () => {
  try {
    if (usb) return;
    const p = await navigator.serial.requestPort({filters: [{usbVendorId: 0x303a}]});
    await p.open({baudRate: 115200});
    usb = p;
    try { await usb.setSignals({dataTerminalReady: false, requestToSend: false}); } catch (e) {}
    $('via').textContent = 'USB';
    (async () => {
      const dec = new TextDecoder(), r = p.readable.getReader();
      let acc = '';
      try {
        for (;;) {
          const {value, done} = await r.read();
          if (done) break;
          acc += dec.decode(value, {stream: true});
          let i;
          while ((i = acc.indexOf('\n')) >= 0) { onLine(acc.slice(0, i).replace(/\r$/, '')); acc = acc.slice(i + 1); }
        }
      } catch {} finally {
        r.releaseLock();
        if (usb === p) usb = null;
        await p.close().catch(() => {});
        $('via').textContent = 'USB отключён';
      }
    })();
    setTimeout(() => { send('names'); send('tune'); }, 800);
  } catch (e) { if (e.name !== 'NotFoundError') $('via').textContent = 'USB: ' + e.message; }
});
$('bt').addEventListener('click', async () => {
  try {
    const dev = await navigator.bluetooth.requestDevice({filters: [{name: 'Pip'}], optionalServices: [SVC]});
    const srv = await dev.gatt.connect(), svc = await srv.getPrimaryService(SVC);
    const tx = await svc.getCharacteristic(TX);
    bt = await svc.getCharacteristic(RX);
    let acc = '';
    const dec = new TextDecoder();
    tx.addEventListener('characteristicvaluechanged', e => {
      acc += dec.decode(e.target.value, {stream: true});
      let i;
      while ((i = acc.indexOf('\n')) >= 0) { onLine(acc.slice(0, i)); acc = acc.slice(i + 1); }
    });
    await tx.startNotifications();
    dev.addEventListener('gattserverdisconnected', () => { bt = null; $('via').textContent = 'Bluetooth потерян'; });
    $('via').textContent = 'Bluetooth';
    send('names'); send('tune');
  } catch (e) { $('via').textContent = 'Bluetooth: ' + e.message; }
});

$('app').onchange = e => { if (e.target.value) send('open ' + e.target.value); e.target.value = ''; };
document.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => send(b.dataset.c)));
$('auto').addEventListener('click', () => send('auto'));
$('loadh').addEventListener('click', () => { histBuf = []; send('hist'); });
const duration = () => Math.min(60, Math.max(1, parseInt($('dsec').value, 10) || 3));
$('dall').addEventListener('click', () => send('demo ' + duration()));
$('dsel').addEventListener('click', () => picked.size && send('demo ' + duration() + ' ' + [...picked].join(' ')));
$('dstop').addEventListener('click', () => send('demo 0'));

const tuning = (label, min, max, step, value, command) => ({
  label, min, max, step, value, change: v => send(command(v)), update: on => dragging = on,
});
function renderNeeds() {
  const items = NEED.map((n, i) => tuning(n, 0, 1, 0.01, st?.n[i] ?? 0.5, v => `need ${i} ${v}`));
  items.push(tuning('Настрой дня', -1, 1, .01, st?.day ?? 0, v => `day ${v}`));
  items.push(tuning('Раздражение', 0, 5, .1, st?.an ?? 0, v => `annoy ${v}`));
  renderControls($('needs'), <TuningGroup items={items}/>);
}
function renderFeatures() {
  renderControls($('feats'), <ControlButtons items={FEAT.map((label, i) => ({
    label, attrs: {variant: st?.feat >> i & 1 ? 'primary' : 'secondary', 'aria-pressed': !!(st?.feat >> i & 1)},
    action: () => send(`feat ${i} ${st?.feat >> i & 1 ? 0 : 1}`),
  }))}/>);
}
function buildMoods() {
  renderControls($('moods'), <ControlButtons items={names.map((label, i) => ({
    label, attrs: {variant: picked.has(i) || i === st?.mi ? 'primary' : 'secondary'},
    action: event => {
      if (event.altKey || $('mood-action').value === 'select') {
        picked.has(i) ? picked.delete(i) : picked.add(i);
        buildMoods();
      } else send(event.shiftKey || $('mood-action').value === 'react' ? `react ${i} 3` : `mood ${i}`);
    },
  }))}/>);
}
function buildTune() {
  const groups = new Map([['Пороги нужд', tune.urges.map((u, i) =>
    tuning(`${NEED[u[0]]} → ${names[u[2]] || u[2]} / ${names[u[3]] || u[3]}`, .02, .6, .01, u[1], v => `urge ${i} ${v}`))]]);
  for (const [name, k] of Object.entries(knobs)) {
    const [group, label] = Object.hasOwn(KNOB, name) ? KNOB[name] : ['Прочее', name];
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(tuning(label, k.min, k.max, (k.max - k.min) / 200, k.v, v => `set ${name} ${v}`));
  }
  renderControls($('tune'), <>{[...groups].map(([title, items]) => <TuningGroup key={title} title={title} items={items}/>)}</>);
}
renderNeeds();
renderFeatures();
const kn = n => knobs[n]?.v;
const shown = n => kn(n) ?? '—';
const mins = s => s < 0 ? '—' : s < 120 ? Math.round(s) + ' с' : s < 7200 ? Math.round(s / 60) + ' мин' : (s / 3600).toFixed(1) + ' ч';

function render() {
  if (!st) return;
  $('mood').textContent = st.m; $('react').textContent = st.r || '—';
  $('mode').textContent = st.demo ? `показ ${st.demo} с` : st.auto ? 'авто' : 'закреплено';
  $('scr').textContent = st.scr; $('hour').textContent = st.h;
  $('bat').textContent = st.bat < 0 ? '—' : st.bat + '%' + (st.ch ? ' ⚡' : '');
  $('db').textContent = st.db < 0 ? '—' : st.db + ' дБ'; $('steps').textContent = st.st;
  $('fms').textContent = st.fms + ' мс' + (st.fw && st.fw[0] > 0 ? ` · худший за 5 с ${st.fw[0]} мс (${st.fw[1]}${st.fw[2] ? ', ' + st.fw[2] : ''})` : '');
  buildMoods();
  renderFeatures();
  $('auto').setAttribute('aria-pressed', String(!!st.auto));
  $('auto').classList.toggle('on', !!st.auto);
  if (!dragging) renderNeeds();
  // the tree, with the branch taken lit
  const [kind, which, val] = st.why, nm = i => names[i] || (Number.isFinite(i) ? i : '—');
  for (let k = 0; k < 8; k++) $('n' + k).className = 'node' + (k === kind ? ' hit' : k < kind ? ' pass' : '');
  const [rm, rat] = st.rare;
  $('n1r').textContent = kind === 1 ? '→ ' + nm(rm) : '';
  $('n1d').textContent = rm < 0 ? 'сегодня карточки нет' : rat > 0 ? `сегодня ${nm(rm)}, через ${mins(rat)}` :
    rat > -(kn('rare_min') ?? 20) * 60 ? `${nm(rm)} идёт ещё ${mins((kn('rare_min') ?? 20) * 60 + rat)}` : `сегодня ${nm(rm)} уже была`;
  $('n2r').textContent = kind === 2 ? '→ ' + BODY[which].split('→ ')[1] : '';
  $('n2d').textContent = (kind === 2 ? BODY[which] + '. ' : '') + (st.bat < 0 ? 'батарея неизвестна' : `батарея ${st.bat}%${st.ch ? ', заряжается: не в счёт' : ''}`) +
    ` · пороги: sick < ${shown('bat_empty')}%, tired < ${shown('bat_tired')}%, nervous < ${shown('bat_low')}%`;
  const [am, aw, al] = st.af;
  $('n3r').textContent = kind === 3 ? '→ ' + nm(am) : '';
  $('n3d').textContent = am >= 0 && al > 0 ? `${AFTER[aw][0]} → ${AFTER[aw][1]}, ещё ${mins(al)}` : 'ничего не случилось';
  if (tune) {
    let h = '';
    tune.urges.forEach((u, i) => {
      const v = st.n[u[0]], sev = (u[1] - v) / u[1], win = kind === 4 && (which & 7) === i;
      h += `<div class="urge${win ? ' win' : ''}"><span>${NEED[u[0]]}</span><div class="bar"><i style="width:${v * 100}%;background:${NEEDC[u[0]]}"></i><u style="left:${u[1] * 100}%"></u></div>` +
        `<span>${v.toFixed(2)} / черта ${u[1].toFixed(2)}</span><span>${sev > 0 ? '−' + (sev * 100).toFixed(0) + '%' : 'ок'} ${nm(u[2])} / ${nm(u[3])}</span></div>`;
    });
    $('urges').innerHTML = h;
    $('n4r').textContent = kind === 4 ? '→ ' + nm(tune.urges[which & 7][which & 8 ? 3 : 2]) + (which & 8 ? ' (другое лицо)' : '') : 'никто не ниже черты';
    const x = v => ((v + 1) / 2 * 100) + '%', p = [kn('great'), kn('good'), kn('meh')];
    $('gauge').innerHTML = `<u style="left:${x(p[2])}"><span>meh ${p[2]}</span></u><u style="left:${x(p[1])}"><span>good ${p[1]}</span></u>` +
      `<u style="left:${x(p[0])}"><span>great ${p[0]}</span></u><b style="left:${x(Math.max(-1, Math.min(1, st.v)))}"></b>`;
  }
  const [hk, hs] = st.hold, held = hk < 0 ? '' : (hk >> 4) === 2 ? BODY[hk & 15].split(' →')[0] : `${NEED[tune?.urges[hk & 7]?.[0]] ?? 'нужды'} ниже черты`;
  $('n4d').textContent = `почти равные нужды показываются по очереди каждые 5 мин. Держится дольше ${shown('stale')} мин — по кругу: ` +
    `лицо, другое лицо, остальное дерево (батарея — через раз)` + (hk >= 0 ? ` · сейчас держится «${held}» ${mins(hs)}` : '');
  $('n5d').textContent = `сейчас ${st.h}:00, энергия ${st.n[1].toFixed(2)}`;
  $('n6r').textContent = kind === 6 ? '→ ' + SITU[which][1] : '';
  $('n6d').textContent = `проснулся ${st.wake < 0 ? '—' : mins(st.wake) + ' назад'} (сонный ${shown('waking_min')} мин) · шаги недавно ${st.wk.toFixed(0)}` +
    ` (прогулка от ${shown('walk_now')}) · ${st.ch ? 'на зарядке' : 'не на зарядке'} · не трогали ${st.un.toFixed(1)} ч`;
  const avg = st.n.reduce((a, b) => a + b) / 5;
  $('vexp').textContent = `валентность ${(st.v ?? 0).toFixed(2)} = (среднее нужд ${avg.toFixed(2)} − 0.5)·2 + настрой дня ${st.day.toFixed(2)}·0.5 − раздражение ${st.an.toFixed(1)}·0.1`;
  const pool = kind === 7 ? which : -1;
  $('pools').innerHTML = POOLM.map((m, k) => `<span style="color:${k === pool ? 'var(--color-text-accent)' : 'inherit'}">${k >= 4 ? 'вечер ' : ''}${POOLS[k & 3]}: ${m.join(', ')}</span>`).join('<br>') +
    `<br>из палитры раз в 5 минут выбирается одна (по весам), не та же, что была; у черты палитра залипает на ${shown('hyst')}.` +
    ` Вечер — с ${shown('evening_h')}:00.`;
  $('n7r').textContent = kind === 7 ? '→ ' + (which >= 4 ? 'вечер ' : '') + POOLS[which & 3] : '';
}

function whyColor(w) {
  const kind = w >> 4, which = w & 15;
  const colors = ['gray', 'purple', 'orange', 'yellow', 'red', 'blue', 'cyan'];
  const color = colors[kind] ?? ['green', 'green', 'gray', 'gray'][which & 3];
  return token('--color-text-' + color);
}
function whyText(w) {
  const kind = w >> 4, which = w & 15;
  return kind === 0 ? 'спит' : kind === 1 ? 'редкая карточка' : kind === 2 ? BODY[which] ?? 'тело' : kind === 3 ? 'послевкусие: ' + (AFTER[which]?.[0] ?? '') :
    kind === 4 ? `нужда: ${NEED[tune?.urges[which & 7][0]] ?? ''} ниже черты${which & 8 ? ' (другое лицо)' : ''}` : kind === 5 ? 'ночь, мало энергии' :
    kind === 6 ? 'занят: ' + (SITU[which]?.[0] ?? '') : `палитра ${which >= 4 ? 'вечер ' : ''}${POOLS[which & 3]}`;
}
function drawHist() {
  const c = $('chart'), g = c.getContext('2d'), W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  if (!hist.length) return;
  const t0 = hist[0].t, t1 = hist[hist.length - 1].t || t0 + 1, X = t => (t - t0) / Math.max(60, t1 - t0) * (W - 20) + 10;
  g.strokeStyle = token('--color-border'); g.lineWidth = 1;
  for (let k = 0; k <= 4; k++) { const y = 10 + k * (H - 20) / 4; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = token('--color-text-secondary'); g.font = '18px monospace';
  for (let t = Math.ceil(t0 / 3600) * 3600; t <= t1; t += 3600) {
    const d = new Date(t * 1000), x = X(t);
    g.fillText(String(d.getHours()).padStart(2, '0'), x + 3, H - 6); g.fillRect(x, 0, 1, H);
  }
  const line = (f, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath();
    hist.forEach((h, i) => { const y = 10 + (1 - f(h)) * (H - 20); i ? g.lineTo(X(h.t), y) : g.moveTo(X(h.t), y); }); g.stroke(); };
  NEEDC.forEach((col, i) => line(h => h.n[i], col, 2));
  line(h => (h.v + 1) / 2, token('--color-text-primary'), 3);
  $('strip').innerHTML = hist.map(h => `<div style="flex:1;background:${whyColor(h.why)}"></div>`).join('');
  $('hinfo').textContent = `${hist.length} мин`;
}
function historyPoint(e) {
  if (!hist.length) return;
  const r = e.target.getBoundingClientRect(), f = (e.clientX - r.left) / r.width, h = hist[Math.min(hist.length - 1, Math.max(0, Math.round(f * (hist.length - 1))))];
  const d = new Date(h.t * 1000), tip = $('tip');
  tip.textContent = d.toLocaleTimeString().slice(0, 5) + ' · ' + (names[h.mood] || h.mood) + '\n' +
    whyText(h.why) + '\n' + NEED.map((n, i) => n + ' ' + h.n[i].toFixed(2)).join('\n') +
    '\nнастрой дня ' + h.day.toFixed(2) + ' · валентность ' + h.v.toFixed(2);
  tip.style.display = 'block'; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 14 + 'px';
}
$('chart').onpointermove = historyPoint;
$('chart').onpointerdown = historyPoint;
$('chart').onpointerleave = () => $('tip').style.display = 'none';
$('chart').onpointercancel = () => $('tip').style.display = 'none';

let alive = 0;
$('back-panel').addEventListener('click', () => location.assign('./index.html'));
$('usb').hidden = !('serial' in navigator);
$('bt').hidden = !('bluetooth' in navigator);
function onLine(l) {
    if (l.startsWith('@S ')) {
      let next;
      try { next = JSON.parse(l.slice(3)); } catch { return; }
      if (!Array.isArray(next?.n) || !Array.isArray(next.why)) return;
      st = next; alive = Date.now(); render();
    }
    else if (l.startsWith('@N ')) { names = l.slice(3).split(',').map(name => /^[a-z0-9 _-]{1,32}$/i.test(name) ? name : '—'); buildMoods(); if (tune) buildTune(); }
    else if (l.startsWith('@K ')) {
      const [n, v, min, max] = l.slice(3).split(' ');
      if (/^[a-z0-9_]{1,32}$/.test(n) && [v, min, max].every(value => value && Number.isFinite(+value)))
        knobs[n] = {v: +v, min: +min, max: +max};
    }
    else if (l.startsWith('@T ')) {
      let next;
      try { next = JSON.parse(l.slice(3)); } catch { return; }
      if (!Array.isArray(next?.urges) || !next.urges.every(row =>
        Array.isArray(row) && row.length === 4 && row.every(Number.isFinite))) return;
      const first = !tune; tune = next; if (first || !dragging) buildTune();
    }
    else if (l.startsWith('@H ')) {
      if (l === '@H end') { hist = histBuf; drawHist(); return; }
      const a = l.slice(3).split(' ').map(Number);
      histBuf.push({t: a[0], mood: a[1], n: a.slice(2, 7).map(v => v / 255), day: a[7] / 100, v: a[8] / 100, sl: a[9], why: a[10]});
    }
}
function connect() {
  const key = pwa.token();
  if (!key) return;
  pwa.poll(key, line => { if (!bt && !usb) onLine(line); }, connected => {
    if (!bt && !usb) $('via').textContent = connected ? 'USB-шлюз' : 'Шлюз ждёт Пипа';
  });
}
setInterval(() => $('conn').classList.toggle('on', Date.now() - alive < 2500), 500);
connect();
}
