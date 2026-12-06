
export function startPwa() {
  const panel = document.querySelector('[data-panel]');
  const gate = document.getElementById('install-gate');
  const mode = matchMedia('(display-mode: standalone)');
  const active = navigator.standalone === true || mode.matches;
  const registration = 'serviceWorker' in navigator && window.isSecureContext
    ? navigator.serviceWorker.register('./sw.js') : Promise.resolve(null);
  registration.catch(console.warn);
  if (active) {
    panel.hidden = false;
    gate.hidden = true;
  }
  mode.addEventListener?.('change', () => location.reload());
  window.addEventListener('appinstalled', () => {
    document.getElementById('install-note').textContent = 'Готово. Запустите Пипа с рабочего стола или из меню приложений.';
  });
  const install = document.getElementById('install-button');
  let prompt;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    prompt = event;
    install.hidden = false;
  });
  install.addEventListener('click', async () => {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    prompt = null;
    install.hidden = true;
  });
  if (!window.isSecureContext || location.protocol === 'file:') {
    document.getElementById('install-note').textContent = 'Откройте адрес панели по HTTPS или запустите локальный сервер на компьютере.';
  }

  function token() { return localStorage.getItem('pip-panel-token') || ''; }
  function saveToken(value) {
    if (value) localStorage.setItem('pip-panel-token', value);
    else localStorage.removeItem('pip-panel-token');
  }
  async function api(path, body, key = token()) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let response;
    try {
      response = await fetch('./api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {Authorization: 'Bearer ' + key, ...(body === undefined ? {} : {'Content-Type': 'application/json'})},
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
        signal: controller.signal,
      });
    } finally { clearTimeout(timeout); }
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      throw new Error(detail.error || 'Шлюз не ответил (' + response.status + ')');
    }
    return response.json();
  }
  function poll(key, onLine, connection) {
    let cursor = 0, closed = false, timer;
    let knownSession;
    async function read() {
      if (closed) return;
      try {
        const response = await api('events?after=' + cursor, undefined, key);
        if (closed) return;
        if (knownSession !== response.session) {
          knownSession = response.session;
          cursor = 0;
        }
        cursor = response.cursor;
        connection(response.connected);
        for (const line of response.lines) onLine(line);
      } catch {
        if (!closed) connection(false);
      } finally {
        if (!closed) timer = setTimeout(read, 850);
      }
    }
    read();
    return () => { closed = true; clearTimeout(timer); };
  }
  function decodeKey(value) {
    return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  }
  async function pushSubscription() {
    if (!('PushManager' in window) || !('Notification' in window)) throw new Error('В этой версии браузера push недоступен');
    if (!await registration) throw new Error('Для push требуется HTTPS');
    return (await navigator.serviceWorker.ready).pushManager;
  }
  async function enablePush() {
    if (!token()) throw new Error('Сначала введите ключ USB-шлюза');
    if (!('Notification' in window) || !('PushManager' in window)) throw new Error('В этой версии браузера push недоступен');
    if (await Notification.requestPermission() !== 'granted') throw new Error('Разрешите уведомления в настройках');
    const config = await api('config');
    if (!config.vapid) throw new Error('На шлюзе не настроен Web Push');
    const manager = await pushSubscription();
    const publicKey = decodeKey(config.vapid);
    let subscription = await manager.getSubscription();
    const previous = new Uint8Array(subscription?.options.applicationServerKey || new ArrayBuffer());
    if (subscription && (previous.length !== publicKey.length || !previous.every((value, i) => value === publicKey[i]))) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ||= await manager.subscribe({userVisibleOnly: true, applicationServerKey: publicKey});
    await api('subscribe', {kind: 'web', value: subscription.toJSON()});
  }
  async function disablePush() {
    const subscription = await (await pushSubscription()).getSubscription();
    if (!subscription) return;
    await api('unsubscribe', {kind: 'web', value: subscription.endpoint});
    await subscription.unsubscribe();
  }
  window.PipPwa = {active, api, token, saveToken, poll, enablePush, disablePush};
}
