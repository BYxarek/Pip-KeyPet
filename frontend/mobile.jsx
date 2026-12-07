import {useEffect, useState} from 'react';
import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Avatar} from '@astryxdesign/core/Avatar';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Grid} from '@astryxdesign/core/Grid';
import {Heading, Text} from '@astryxdesign/core/Text';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {Selector} from '@astryxdesign/core/Selector';
import {Slider} from '@astryxdesign/core/Slider';
import {Switch} from '@astryxdesign/core/Switch';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Frame, Metrics, Navigation, Section} from './ui.jsx';
import {NativeDiagnostics} from './mobile-diagnostics.jsx';
import {mount} from './mount.jsx';
import pipIcon from '../docs/icons/pip-192.png';
import {Guide, guideTitle} from './guide.jsx';

const pages = [['device','Брелок'],['profile','Профиль'],['phone','Телефон'],['service','Сервис'],['guide', guideTitle]];
const sleep = [[15,'15 секунд'],[30,'30 секунд'],[60,'1 минута'],[120,'2 минуты'],[300,'5 минут'],[0,'Никогда']];
const features = [[0,'Реакция на тряску'],[1,'Реакция на дыхание'],[2,'Сон экраном вниз'],
  [3,'Звук'],[4,'Зарядка кормит Пипа'],[6,'Реакция на громкие звуки']];
const flag = value => value === true || Number(value) === 1;
const send = (action, data = {}) => window.PipNative?.postMessage(JSON.stringify({action, ...data}));
const act = (action, data) => () => send(action, data);

function Choice({label, options, value, onChange}) {
  return <Selector label={label} options={options.map(([id, label]) => ({value: String(id), label}))}
    value={String(value)} onChange={v => onChange(Number(v))} width="100%"/>;
}

function Device({state}) {
  const telemetry = state.telemetry;
  const charge = telemetry?.bat >= 0 ? telemetry.bat + '%' + (telemetry.ch ? ' · заряжается' : '') : '—';
  return <Section title="Состояние брелока" description={state.connection} variant="muted">
    <Metrics items={[[ 'Заряд', charge],['Настроение',telemetry?.m || '—'],['Прошивка',state.config?.ver || '—']]}/>
    {state.paired
      ? <Button label="Отключить" isDisabled={state.progress != null && state.progress !== 100} onClick={act('disconnect')}/>
      : <><Button label="Найти Пипа" variant="primary" isLoading={state.scanning} onClick={act('scan')}/>
        {state.devices?.map(address => <Button key={address} label={'Pip · ' + address.slice(-8)}
          onClick={act('connect', {address})}/>)}
      </>}
  </Section>;
}

function Display({config}) {
  const power = Number(config.power ?? 30), bright = Number(config.bright ?? 80), theme = Number(config.theme ?? 1);
  const eco = flag(config.eco);
  const [values, setValues] = useState({power, bright: Math.min(100, Math.max(10, bright)), theme, eco});
  const update = key => value => setValues(old => ({...old, [key]: value}));
  return <Section title="Экран и питание">
    <Choice label="Время до сна" value={values.power} options={sleep} onChange={update('power')}/>
    <Choice label="Оформление" value={values.theme} options={[[1,'Приборка'],[3,'Диагностика']]} onChange={update('theme')}/>
    <Slider label="Яркость" min={10} max={100} value={values.bright} onChange={update('bright')}
      formatValue={v => v + '%'} valueDisplay="text" width="100%"/>
    <Switch label="Энергосбережение" value={values.eco} onChange={update('eco')}/>
    <Button label="Сохранить настройки" variant="primary" onClick={act('display', values)}/>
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
    <Section title="Телефон и Пип" description={state.phoneReady ? 'Телефонные функции подключены' :
      'Для уведомлений, музыки и звонков нужен защищённый Bluetooth-канал.'}>
      <Text>{state.notificationAccess ? 'Доступ к уведомлениям разрешён' : 'Разрешите доступ к уведомлениям телефона.'}</Text>
      <Button label="Доступ к уведомлениям" onClick={act('notificationAccess')}/>
      <Button label="Открыть камеру" variant="primary" onClick={act('camera')}/>
      <Text type="supporting">Откройте «Камера» на Пипе. Снимок появится в галерее телефона.</Text>
    </Section>
    {state.config && <Section title="Что видно на Пипе">
      <Choice label="Уведомления" value={state.config.privacy ?? 1}
        options={[[1,'Скрывать текст до открытия'],[0,'Показывать сразу'],[2,'Не показывать']]}
        onChange={value => send('privacy', {value})}/>
    </Section>}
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

function Service({state}) {
  const [confirm, setConfirm] = useState(null);
  return <VStack gap={4}>
    <Section title="Обновление прошивки" description={state.updateReady ? 'Выберите файл keypet.bin для ESP32-S3.' :
      'Для обновлений по Bluetooth сначала установите прошивку с поддержкой Android по USB.'}>
      <Button label="Выбрать прошивку" variant="primary" onClick={() => setConfirm('firmware')}
        isDisabled={!state.phoneReady || (state.progress != null && state.progress !== 100)}/>
      {state.progress != null && <ProgressBar label="Запись прошивки" value={state.progress} width="100%"/>}
    </Section>
    <Push state={state}/>
    <Section title="Журнал батареи">
      <HStack gap={2} wrap="wrap">
        <Button label="Прочитать журнал" onClick={act('loadBattery')} isDisabled={!state.linked}/>
        {state.hasCsv && <Button label="Сохранить CSV" variant="primary" onClick={act('exportCsv')}/>}
        <Button label="Очистить" variant="ghost" onClick={() => setConfirm('clearBattery')} isDisabled={!state.linked}/>
      </HStack>
    </Section>
    <NativeDiagnostics state={state} send={send}/>
    {confirm && <AlertDialog isOpen onOpenChange={open => { if (!open) setConfirm(null); }}
      title={confirm === 'firmware' ? 'Обновить Пипа?' : 'Очистить журнал батареи?'}
      description={confirm === 'firmware' ? 'Оставьте брелок рядом и обеспечьте питание на время записи.' :
        'Записи о заряде будут удалены из памяти брелока.'}
      cancelLabel="Отмена" actionLabel={confirm === 'firmware' ? 'Выбрать файл' : 'Очистить'}
      actionVariant={confirm === 'firmware' ? 'primary' : 'destructive'}
      onAction={() => { send(confirm); setConfirm(null); }}/>}
  </VStack>;
}

function Mobile() {
  const [state, setState] = useState({});
  const [page, setPage] = useState(() => sessionStorage.getItem('pip-page') ?? 'device');
  useEffect(() => {
    const native = window.PipNative;
    if (!native) return;
    native.onmessage = event => setState(JSON.parse(event.data));
    send('ready');
    return () => { native.onmessage = null; };
  }, []);
  const config = state.config;
  if (!window.PipNative) return <Frame><Section title="Обновите Android System WebView"
    description="Пип использует встроенный WebView для отображения панели."/></Frame>;
  return <Frame width="52rem">
    {state.camera ? <Section title="Камера" description={state.camera.status}>
      <HStack gap={2} wrap="wrap">
        <Button label="Назад" onClick={act('closeCamera')}/>
        <Button label="Сменить" isDisabled={!state.camera.canFlip} onClick={act('flipCamera')}/>
        <Button label="Снять" variant="primary" isDisabled={!state.camera.canCapture} onClick={act('capture')}/>
      </HStack>
    </Section> : <>
      <Card variant="orange"><HStack gap={3} vAlign="center">
        <Avatar src={pipIcon} name="Пип" size={60}/>
        <VStack gap={0.5}><Heading level={1}>Мой Пип</Heading>
          <Text type="supporting">{state.linked ? 'Bluetooth подключён' : 'Bluetooth не подключён'}</Text>
        </VStack>
      </HStack></Card>
      <Navigation label="Панель Пипа" pages={pages} value={page} onChange={value => {
        sessionStorage.setItem('pip-page', value);
        setPage(value);
      }}/>
      {state.message && <Text aria-live="polite">{state.message}</Text>}
      <section id="pip-page-device" role="tabpanel" aria-label="Брелок" hidden={page !== 'device'}><VStack gap={4}>
        <Device state={state}/>
        {config && <><Display key={JSON.stringify([config.power, config.bright, config.theme, config.eco])}
          config={config}/><Reactions config={config}/></>}
      </VStack></section>
      <section id="pip-page-profile" role="tabpanel" aria-label="Профиль" hidden={page !== 'profile'}><Profile config={config}/></section>
      <section id="pip-page-phone" role="tabpanel" aria-label="Телефон" hidden={page !== 'phone'}><Phone state={state}/></section>
      <section id="pip-page-service" role="tabpanel" aria-label="Сервис" hidden={page !== 'service'}><Service state={state}/></section>
      <section id="pip-page-guide" role="tabpanel" aria-label={guideTitle} hidden={page !== 'guide'}><Guide/></section>
    </>}
  </Frame>;
}

mount(<Mobile/>);
