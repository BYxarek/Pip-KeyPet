import {Avatar} from '@astryxdesign/core/Avatar';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Grid} from '@astryxdesign/core/Grid';
import {Heading, Text} from '@astryxdesign/core/Text';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Frame, Metrics, Section} from './ui.jsx';
import {Install} from './install.jsx';
import {mount} from './mount.jsx';
import {startPwa} from './pwa.js';
import {fields, WireText, WireSelector} from './wire.jsx';
import {APPS, startDiagnostics} from './debug-runtime.jsx';
import './telemetry.css';

const legend = ['Еда', 'Энергия', 'Веселье', 'Внимание', 'Прогулка', 'Валентность'];
const branches = [
  'Сон', 'Редкая карточка', 'Состояние батареи', 'Недавнее событие',
  'Какая нужда сильнее всех', 'Ночь и мало энергии', 'Чем занят Пип', 'Настрой дня',
];
const actions = [
  ['meet', 'Знакомство'], ['feed', 'Покормить'], ['play', 'Поиграть'],
  ['sleep', 'Усыпить'], ['wake', 'Разбудить'], ['rare', 'Редкая карточка'],
  ['game 0', 'Победа'], ['game 1', 'Проигрыш'], ['game 2', 'Рекорд'],
  ['btn 0', 'Верхняя кнопка'], ['btn 1', 'Нижняя кнопка'], ['home', 'На главный экран'],
];

function Why() {
  return <Section title="Почему такое настроение">
    {branches.map((label, index) => <article id={'n' + index} key={label} className="node">
      <Card variant="muted" padding={2}><VStack gap={1}>
        <HStack gap={2} wrap="wrap">
          <Text weight="semibold">{label}</Text>
          <Text id={'n' + index + 'r'} type="supporting"/>
        </HStack>
        {index === 4 && <section id="urges"/>}
        {index === 7 && <><section className="gauge" id="gauge"/>
          <Text id="vexp" type="supporting"/><Text id="pools" type="supporting"/></>}
        <Text id={'n' + index + 'd'} type="supporting"/>
      </VStack></Card>
    </article>)}
  </Section>;
}

function History() {
  return <Section title="История настроения" description="Пип хранит записи за последние сутки с момента включения.">
    <HStack gap={2} vAlign="center"><Button id="loadh" label="Загрузить историю"/><Text id="hinfo" type="supporting"/></HStack>
    <canvas id="chart" aria-label="График истории настроения" width="1200" height="440"/>
    <section className="strip" id="strip"/>
    <HStack gap={2} wrap="wrap">{legend.map((name, i) => <Text key={name}
      style={{color: 'var(--signal-' + i + ')'}} type="supporting">● {name}</Text>)}</HStack>
  </Section>;
}

function Diagnostics() {
  return <><Install/><section data-panel hidden><Frame>
    <HStack gap={2} wrap="wrap" vAlign="center"><Button id="back-panel" label="Назад к панели"/>
      <Text id="via" type="supporting" aria-live="polite">Пип не подключён</Text>
      <Text id="conn" className="connection-dot" aria-hidden="true">●</Text>
    </HStack>
    <Card variant="muted"><VStack gap={3}>
      <HStack gap={3} vAlign="center" wrap="wrap">
        <Avatar src="./icons/pip-192.png" name="Пип" size={60}/>
        <Heading level={1} type="display-2">Диагностика Пипа</Heading>
      </HStack>
      <Metrics items={[[ 'Настроение','—','mood'],['Реакция','—','react'],['Режим','—','mode'],
        ['Экран','—','scr'],['Час','—','hour'],['Батарея','—','bat'],['Микрофон','—','db'],['Шаги','—','steps'],['Кадр','—','fms']]}/>
      <HStack gap={2} wrap="wrap"><Button id="usb" label="USB" variant="primary"/><Button id="bt" label="Bluetooth"/></HStack>
    </VStack></Card>
    <Grid columns={{minWidth: 340, max: 2}} gap={4}>
      <VStack gap={4}><Why/><History/></VStack>
      <VStack gap={4}>
        <Section title="Эмоции">
          <WireSelector id="mood-action" label="Действие при выборе эмоции" initial="pin"
            options={[[ 'pin','Закрепить'],['react','Реакция на 3 секунды'],['select','Добавить в показ']]}/>
          <Button id="auto" label="Автоматический режим"/>
          <VStack id="moods" gap={1}/>
          <WireText id="dsec" label="Секунд на эмоцию" initial="3"/>
          <HStack gap={2} wrap="wrap"><Button id="dall" label="Показать все"/>
            <Button id="dsel" label="Показать выбранные"/><Button id="dstop" label="Остановить"/></HStack>
        </Section>
        <Section title="Команды для съёмки">
          <VStack id="feats" gap={1}/>
          <HStack gap={1} wrap="wrap">{actions.map(([command, label]) =>
            <Button key={command} size="sm" data-c={command} label={label}/>)}</HStack>
          <WireSelector id="app" label="Открыть на Пипе" initial="" options={APPS.map(app => [app, app])}/>
        </Section>
        <Section title="Нужды и день"><VStack id="needs" gap={3}/></Section>
        <Section title="Настройка правил" description="Изменения действуют до перезагрузки."><VStack id="tune" gap={3}/></Section>
      </VStack>
    </Grid>
    <Text id="tip" className="chart-tip" type="supporting"/>
  </Frame></section></>;
}

mount(<Diagnostics/>);
startPwa();
if (window.PipPwa.active) startDiagnostics(fields);
