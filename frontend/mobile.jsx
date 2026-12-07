import {useEffect, useState} from 'react';
import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Grid} from '@astryxdesign/core/Grid';
import {Heading, Text} from '@astryxdesign/core/Text';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {Selector} from '@astryxdesign/core/Selector';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Slider} from '@astryxdesign/core/Slider';
import {Switch} from '@astryxdesign/core/Switch';
import {StatusDot} from '@astryxdesign/core/StatusDot';
import {Spinner} from '@astryxdesign/core/Spinner';
import {Theme} from '@astryxdesign/core/theme';
import {themes, defaultThemeSlug} from './astryx-themes.js';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Frame, Metrics, Navigation, Section, Surface, Wordmark} from './ui.jsx';
import {NativeDiagnostics} from './mobile-diagnostics.jsx';
import {Games} from './games.jsx';
import {Guide, guideTitle} from './guide.jsx';
import {mount} from './mount.jsx';
import {VersionButton} from './version-button.jsx';
import {ReleasePicker} from './releases.jsx';

const pages = [['device','Брелок'],['profile','Профиль'],['phone','Телефон'],['service','Сервис'], ['games','Игры'],['guide','Справка']];
const sleep = [[15,'15 секунд'],[30,'30 секунд'],[60,'1 минута'],[120,'2 минуты'],[300,'5 минут'],[0,'Никогда']];
const features = [[0,'Реакция на тряску'],[1,'Реакция на дыхание'],[2,'Сон экраном вниз'],
  [3,'Звук'],[4,'Зарядка кормит Пипа'],[6,'Реакция на громкие звуки']];
const flag = value => value === true || Number(value) === 1;
const send = (action, data = {}) => window.PipNative?.postMessage(JSON.stringify({action, ...data}));
const act = (action, data) => () => send(action, data);

function Choice({label, options, value, onChange}) {
  return <Selector label={label} presentation="bottom-sheet" options={options.map(([id, label]) => ({value: String(id), label}))}
    value={String(value)} onChange={v => onChange(Number(v))} width="100%"/>;
}

function Device({state}) {
  const telemetry = state.telemetry;
  const charge = telemetry?.bat >= 0 ? telemetry.bat + '%' + (telemetry.ch ? ' · заряжается' : '') : '—';
  const connection = state.connection || (state.linked ? 'Подключён по Bluetooth' : 'Брелок не подключён');
  return <Card variant="yellow" padding={4}><VStack gap={4}>
    <VStack gap={2}>
      <Heading level={2} type="display-2">Мой Пип</Heading>
      <HStack gap={2} vAlign="center">
        <StatusDot variant={state.linked ? 'success' : 'neutral'} label={state.linked ? 'Онлайн' : 'Офлайн'}/>
        <Text type="supporting">{connection}</Text>
      </HStack>
    </VStack>
    <Metrics items={[[ 'Заряд', charge],['Настроение',telemetry?.m || '—'],['Прошивка',state.config?.ver || '—']]}/>
    {state.paired
      ? <Button label="Отключить" isDisabled={state.progress != null && state.progress !== 100} onClick={act('disconnect')}/>
      : <><Button label="Найти Пипа" variant="primary" isLoading={state.scanning} onClick={act('scan')}/>
        {state.devices?.map(address => <Button key={address} label={'Pip · ' + address.slice(-8)}
          onClick={act('connect', {address})}/>)}
      </>}
  </VStack></Card>;
}

function Display({config}) {
  const bright = Number(config.bright ?? 80), theme = Number(config.theme ?? 1);
  const [values, setValues] = useState({bright: Math.min(100, Math.max(10, bright)), theme});
  const update = key => value => setValues(old => ({...old, [key]: value}));
  return <Section title="Экран Пипа">
    <Choice label="Оформление" value={values.theme} options={[[1,'Приборка'],[3,'Диагностика']]} onChange={update('theme')}/>
    <Slider label="Яркость" min={10} max={100} value={values.bright} onChange={update('bright')}
      formatValue={v => v + '%'} valueDisplay="text" width="100%"/>
    <Button label="Сохранить настройки экрана" variant="primary" onClick={act('display', values)}/>
  </Section>;
}

function Power({config}) {
  return <Section title="Сон и питание" description={flag(config.sleep) ?
    'Пип спит. Дважды нажмите верхнюю кнопку на брелоке, чтобы его разбудить.' : undefined}>
    <Choice label="Автоматический сон" value={config.power ?? 30} options={sleep}
      onChange={power => send('power', {power})}/>
    <Switch label="Энергосбережение" value={flag(config.eco)} onChange={value => send('eco', {value})}/>
  </Section>;
}

function Reactions({config}) {
  return <Section title="Реакции Пипа">
    {features.map(([index, label]) => <Switch key={index} label={label} value={flag(config.feat?.[index])}
      labelPosition="start" labelSpacing="spread" width="100%" onChange={value => send('feature', {index, value})}/>)}
  </Section>;
}

function ProfileForm({initial, labels, index}) {
  const [values, setValues] = useState(initial);
  const badge = index == null;
  return <Section title={badge ? 'Бейдж' : 'Ссылка ' + (index + 1)}>
    {labels.map((label, i) => <TextInput key={label} label={label} type={!badge && i === 2 ? 'url' : 'text'}
      width="100%" value={values[i]} onChange={text => setValues(old => old.map((v, j) => i === j ? text : v))}/>)}
    <Button label={badge ? 'Сохранить бейдж' : 'Сохранить ссылку'} variant={badge ? 'primary' : 'secondary'}
      onClick={act(badge ? 'badge' : 'link', {index, values})}/>
  </Section>;
}

function Profile({config}) {
  if (!config) return <Section title="Подключите Пипа" description="Найдите брелок на вкладке «Брелок», чтобы прочитать настройки."/>;
  const badge = [config.first ?? '', config.last ?? '', config.org ?? ''];
  return <VStack gap={4}>
    <ProfileForm key={JSON.stringify(badge)} initial={badge} labels={['Имя','Фамилия','Подпись']}/>
    <VStack gap={1}><Heading level={2}>Ссылки Quick QR</Heading>
      <Text type="supporting">До четырёх ссылок для показа на Пипе.</Text></VStack>
    <Grid columns={{minWidth: 250, max: 2}} gap={3}>
      {[0, 1, 2, 3].map(index => {
        const values = config.links?.[index] ?? ['', '', ''];
        return <ProfileForm key={index + JSON.stringify(values)} initial={values} index={index} labels={['Название','Подпись','Адрес']}/>;
      })}
    </Grid>
  </VStack>;
}

function Phone({state}) {
  return <VStack gap={4}>
    <Section title="Уведомления" description={state.phoneReady ? undefined :
      'Подключите Пипа по Bluetooth и подтвердите сопряжение.'}>
      <Text>{state.notificationAccess ? 'Доступ к уведомлениям разрешён' : 'Разрешите доступ к уведомлениям телефона.'}</Text>
      <Button label="Доступ к уведомлениям" onClick={act('notificationAccess')}/>
      {state.config && <Choice label="Текст уведомлений на Пипе" value={state.config.privacy ?? 1}
        options={[[1,'Скрывать текст до открытия'],[0,'Показывать сразу'],[2,'Не показывать']]}
        onChange={value => send('privacy', {value})}/>}
    </Section>
    <Section title="Камера" description="Выберите заднюю или переднюю камеру на Пипе. Снимки появятся в галерее телефона.">
      <Button label="Открыть камеру" variant="primary" onClick={act('camera')}/>
    </Section>
    <Section title="Диктофон" description="Разрешите управление с Пипа. Записи сохраняются в Music/Pip.">
      <Text aria-live="polite">{['Выключен', 'Готов к записи', 'Идёт запись', 'Ошибка записи'][state.recorder ?? 0]}</Text>
      {state.recorder
        ? <Button label="Выключить диктофон" onClick={act('disarmRecorder')}/>
        : <Button label="Разрешить запись с Пипа" isDisabled={!state.phoneReady} onClick={act('armRecorder')}/>}
    </Section>
  </VStack>;
}

function Push({state}) {
  const [server, setServer] = useState(null);
  const [secret, setSecret] = useState('');
  useEffect(() => { if (state.pushEnabled) setSecret(''); }, [state.pushEnabled]);
  const address = server ?? state.pushAddress ?? '';
  return <Section title="Push от USB-шлюза" description="Низкий заряд, полная зарядка, потеря связи и завершение прошивки.">
    {state.pushEnabled
      ? <><Text>Подписка активна</Text>
        <HStack gap={2} wrap="wrap">
          <Button label="Отправить тест" isDisabled={state.pushBusy} onClick={act('testPush')}/>
          <Button label="Выключить" isDisabled={state.pushBusy} onClick={act('disablePush')}/>
        </HStack></>
      : <>
        <TextInput label="HTTPS-адрес панели" type="url" width="100%" value={address} onChange={setServer} isDisabled={state.pushBusy}/>
        <TextInput label="Ключ USB-шлюза" type="password" width="100%" value={secret} onChange={setSecret} isDisabled={state.pushBusy}/>
        <Button label="Включить push" variant="primary" isLoading={state.pushBusy}
          isDisabled={!address.trim() || !secret.trim()} onClick={act('enablePush', {server: address, secret})}/>
      </>}
    {state.pushFeedback && <Text aria-live="polite" type="supporting">{state.pushFeedback}</Text>}
  </Section>;
}

function Service({state, active}) {
  const [confirm, setConfirm] = useState(null);
  const flashing = state.progress != null && state.progress !== 100;
  const ready = Boolean(state.appVersion);
  useEffect(() => { if (active && ready && !state.releases) send('checkUpdates'); }, [active, ready]);
  return <VStack gap={4}>
    <Section title="Обновления GitHub">
      <Button label="Проверить обновления" isLoading={state.releaseBusy} isDisabled={flashing} onClick={act('checkUpdates')}/>
      {state.releaseError && <Text aria-live="polite">{state.releaseError}</Text>}
    </Section>
    <Section title="Приложение">
      <ReleasePicker releases={state.releases} type="app" installed={state.appVersion}
        onInstall={asset => send('downloadUpdate', {tag: asset.tag, asset: asset.asset})} installLabel="Скачать APK с GitHub" disabled={flashing}/>
    </Section>
    <Section title="Прошивка Пипа" description={state.phoneReady ?
      'Выберите версию для записи по Bluetooth.' : 'Подключите Пипа по Bluetooth для установки.'}>
      <ReleasePicker releases={state.releases} type="ota" installed={state.config?.ver}
        onInstall={state.phoneReady ? setConfirm : undefined} installLabel="Установить на Пипа"
        disabled={flashing || state.savingSettings}/>
      {state.progress != null && <ProgressBar label="Запись прошивки" value={state.progress} width="100%"/>}
    </Section>
    {confirm && <AlertDialog isOpen onOpenChange={open => { if (!open) setConfirm(null); }}
      title={'Установить ' + confirm.label + '?'} description="Оставьте брелок рядом и обеспечьте питание на время записи."
      cancelLabel="Отмена" actionLabel="Загрузить и установить" actionVariant="primary"
      onAction={() => { send('installFirmware', {tag: confirm.tag, asset: confirm.asset}); setConfirm(null); }}/>}
  </VStack>;
}

function DebugMenu({state, onClose}) {
  const [confirm, setConfirm] = useState(false);
  return <VStack gap={4}>
    <Button label="Закрыть диагностику" onClick={onClose}/>
    <Section title="Журнал батареи">
      <HStack gap={2} wrap="wrap">
        <Button label="Прочитать журнал" onClick={act('loadBattery')} isDisabled={!state.linked}/>
        {state.hasCsv && <Button label="Сохранить CSV" variant="primary" onClick={act('exportCsv')}/>}
        <Button label="Очистить" variant="ghost" onClick={() => setConfirm(true)} isDisabled={!state.linked}/>
      </HStack>
    </Section>
    <Push state={state}/>
    <NativeDiagnostics state={state} send={send}/>
    {confirm && <AlertDialog isOpen onOpenChange={open => { if (!open) setConfirm(false); }}
      title="Очистить журнал батареи?" description="Записи о заряде будут удалены из памяти брелока."
      cancelLabel="Отмена" actionLabel="Очистить" actionVariant="destructive"
      onAction={() => { send('clearBattery'); setConfirm(false); }}/>}
  </VStack>;
}

function Mobile() {
  const [state, setState] = useState({});
  const [page, setPage] = useState(() => pages.some(([id]) => id === sessionStorage.getItem('pip-page')) ? sessionStorage.getItem('pip-page') : 'device');
  const [debugEnabled, enableDebug] = useState(false);
  const openDebug = () => { enableDebug(true); setPage('dev'); };
  const closeDebug = () => {
    enableDebug(false);
    setPage(sessionStorage.getItem('pip-page') ?? 'service');
  };
  useEffect(() => {
    const native = window.PipNative;
    if (!native) return;
    native.onmessage = event => setState(JSON.parse(event.data));
    send('ready');
    return () => { native.onmessage = null; };
  }, []);
  useEffect(() => {
    if (page === 'dev' && !state.camera) document.getElementById('pip-page-dev')?.focus();
  }, [page, Boolean(state.camera)]);
  const config = state.config;
  if (!window.PipNative) return <Frame><Section title="Обновите Android System WebView"
    description="Пип использует встроенный WebView для отображения панели."/></Frame>;
  const busy = Boolean(state.savingSettings);
  return <Theme theme={themes[defaultThemeSlug]} mode={state.appTheme ?? 'system'}><Surface><Frame width="44rem">
    {state.camera ? <Section title="Камера" description={state.camera.status}>
      <HStack gap={2} wrap="wrap">
        <Button label="Назад" onClick={act('closeCamera')}/>
        <Button label="Сменить" isDisabled={!state.camera.canFlip} onClick={act('flipCamera')}/>
        <Button label="Снять" variant="primary" isDisabled={!state.camera.canCapture} onClick={act('capture')}/>
      </HStack>
    </Section> : <>
      <header><Wordmark/></header>
      <Navigation drawerOnly label="Панель Пипа" pages={debugEnabled ? [...pages, ['dev', 'Диагностика']] : pages} value={page} onChange={value => {
        if (value !== 'dev') sessionStorage.setItem('pip-page', value);
        setPage(value);
      }}/>
      {state.message && <Text aria-live="polite">{state.message}</Text>}
      {busy && <Spinner size="lg" label="Пип применяет настройки…"/>}
      <section id="pip-page-device" aria-label="Брелок" hidden={page !== 'device'} inert={busy}><VStack gap={4}>
        <Device state={state}/>
        <Section title="Оформление приложения">
          <SegmentedControl label="Цветовая тема" layout="fill" value={state.appTheme ?? 'system'}
            onChange={mode => send('theme', {mode})}>
            <SegmentedControlItem value="system" label="Системная"/>
            <SegmentedControlItem value="light" label="Светлая"/>
            <SegmentedControlItem value="dark" label="Тёмная"/>
          </SegmentedControl>
        </Section>
        {config && <><Power config={config}/><Display key={JSON.stringify([config.bright, config.theme])}
          config={config}/><Reactions config={config}/></>}
      </VStack></section>
      <section id="pip-page-profile" aria-label="Профиль" hidden={page !== 'profile'} inert={busy}><Profile config={config}/></section>
      <section id="pip-page-phone" aria-label="Телефон" hidden={page !== 'phone'} inert={busy}><Phone state={state}/></section>
      <section id="pip-page-service" aria-label="Сервис" hidden={page !== 'service'} inert={busy}><Service state={state} active={page === 'service'}/></section>
      <section id="pip-page-games" aria-label="Игры" hidden={page !== 'games'}>
        {page === 'games' && <Games connected={state.linked} disabled={busy || state.progress != null}
          onLaunch={id => send('openGame', {id})}/>}
      </section>
      <section id="pip-page-guide" aria-label={guideTitle} hidden={page !== 'guide'}>
        {page === 'guide' && <Guide/>}
      </section>
      {debugEnabled && <section id="pip-page-dev" tabIndex={-1} aria-label="Диагностика" hidden={page !== 'dev'} inert={busy}>
        {page === 'dev' && <DebugMenu state={state} onClose={closeDebug}/>}
      </section>}
      {state.appVersion && <VersionButton label={'Версия приложения ' + state.appVersion} onUnlock={openDebug}/>}
    </>}
  </Frame></Surface></Theme>;
}

mount(<Mobile/>, false);
