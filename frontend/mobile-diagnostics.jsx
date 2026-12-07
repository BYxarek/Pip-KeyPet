import {useEffect, useRef, useState} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Heading, Text} from '@astryxdesign/core/Text';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Selector} from '@astryxdesign/core/Selector';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Metrics, Section} from './ui.jsx';
import {ControlButtons, TuningGroup} from './controls.jsx';
import {EmotionPicker} from './emotion-picker.jsx';
import './telemetry.css';

const needs = ['Еда','Энергия','Веселье','Внимание','Прогулка'];
const causes = ['Реакция','Редкая карточка','Состояние тела','Недавнее событие','Нужды','Время суток','Ситуация','Настрой дня'];
const featureLabels = ['Тряска','Дыхание','Сон экраном вниз','Голос','Зарядка кормит','Время идёт','Громкий звук'];
const modes = [['pin','Закрепить'],['react','Реакция'],['pick','Выбрать']];
const actions = [
  ['meet','Знакомство'],['feed','Покормить'],['play','Поиграть'],['sleep','Усыпить'],['wake','Разбудить'],
  ['rare','Редкая карточка'],['game 0','Победа'],['game 1','Проигрыш'],['game 2','Рекорд'],
  ['btn 0','Верхняя кнопка'],['btn 1','Нижняя кнопка'],['home','На главный экран'],
];
const apps = [
  ['clock','Часы'],['care','Пип'],['qr','Quick QR'],['badge','Бейдж'],
  ['timer','Таймер'],['stopwatch','Секундомер'],['games','Игры'],
  ['style','Стиль'],['notify','Уведомления'],['music','Музыка'],['camera','Камера'],
  ['bt','Bluetooth'],['ball','Шарик'],['xo','Крестики-нолики'],
  ['eight','Шар-восьмёрка'],['coin','Монетка'],['dice','Кубик'],['maze','Лабиринт'],['fruit','Фруктовая рулетка'],['wheel','Красное / чёрное'],
];

function History({history}) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas.getContext('2d');
    const rows = history.map(line => line.split(/\s+/).map(Number)).filter(row => row.length >= 11 && row.every(Number.isFinite));
    const {width, height} = canvas;
    context.clearRect(0, 0, width, height);
    if (rows.length < 2) return;
    const start = rows[0][0], end = rows.at(-1)[0];
    const colors = getComputedStyle(canvas);
    for (let i = 0; i < 6; i++) {
      context.beginPath();
      context.strokeStyle = colors.getPropertyValue('--signal-' + i);
      context.lineWidth = 3;
      rows.forEach((row, index) => {
        const x = end > start ? (row[0] - start) / (end - start) : index / (rows.length - 1);
        const value = i < 5 ? row[2 + i] / 255 : (row[8] / 100 + 1) / 2;
        context.lineTo(x * width, (1 - Math.min(1, Math.max(0, value))) * height);
      });
      context.stroke();
    }
  }, [history]);
  return <VStack gap={1}>
    <canvas className="mobile-chart" ref={ref} height="240" width="960" aria-label="График истории настроения"/>
    <Text type="supporting">{history.length} записей</Text>
    <HStack gap={2} wrap="wrap">{[...needs, 'Валентность'].map((name, i) =>
      <Text key={name} type="supporting" style={{color: 'var(--signal-' + i + ')'}}>● {name}</Text>)}</HStack>
  </VStack>;
}

export function NativeDiagnostics({state, send}) {
  useEffect(() => { if (state.linked) send('loadDiagnostics'); }, [state.linked, send]);
  const [mode, setMode] = useState('pin');
  const [seconds, setSeconds] = useState('3');
  const [selected, setSelected] = useState([]);
  const [tuning, setTuning] = useState(false);
  const command = command => send('diagnostic', {command});
  const duration = Math.min(60, Math.max(1, Number(seconds) || 3));
  const telemetry = state.telemetry;
  const slider = (label, min, max, value, prefix) => ({
    label, min, max, value: Number(value), step: (max - min) / 200, change: next => command(prefix + ' ' + next.toFixed(5)),
  });
  const knobs = state.knobs ?? [];
  const sliders = needs.map((label, index) => slider(label, 0, 1, telemetry?.n?.[index] ?? .5, 'need ' + index));
  sliders.push(slider('Настрой дня', -1, 1, telemetry?.day ?? 0, 'day'),
    slider('Раздражение', 0, 5, telemetry?.an ?? 0, 'annoy'));
  const rules = (state.tune?.urges ?? []).map(([index, value], row) =>
    slider('Порог · ' + (needs[index] ?? row), .02, .6, value, 'urge ' + row));

  return <Section title="Диагностика">
    <HStack gap={2} wrap="wrap">
      <Button label="Каркас глаз" isDisabled={!state.linked} onClick={() => command('dev 1')}/>
      <Button label="Убрать каркас" isDisabled={!state.linked} onClick={() => command('dev 0')}/>
      <Button label="Обновить данные диагностики" isDisabled={!state.linked} onClick={() => send('loadDiagnostics')}/>
    </HStack>
    {!state.linked && <Text type="supporting">Подключите Пипа на вкладке «Брелок».</Text>}
    {state.linked && <>
      {telemetry && <><Metrics items={[
        ['Экран', telemetry.scr], ['Шаги', telemetry.st], ['Кадр', (telemetry.fms ?? '—') + ' мс'],
        ['Микрофон', (telemetry.db ?? '—') + ' дБ'], ['Настроение', telemetry.m], ['Реакция', telemetry.r || '—'],
      ]}/>
        <HStack gap={1} wrap="wrap">{causes.map((label, i) => <Badge key={label} label={label}
          variant={telemetry.why?.[0] === i ? 'orange' : 'neutral'}/>)}</HStack>
      </>}
      <Button label="Загрузить историю" onClick={() => send('loadHistory')}/>
      {!!state.history?.length && <History history={state.history}/>}
      <Heading level={3}>Эмоции</Heading>
      <EmotionPicker moods={state.moods} send={command}/>
      <Selector label="Действие при выборе эмоции из списка" presentation="bottom-sheet" value={mode} onChange={setMode}
        options={modes.map(([value, label]) => ({value, label}))} width="100%"/>
      <Button label="Автоматический режим" onClick={() => command('auto')}/>
      <ControlButtons items={state.moods?.map(([id, label]) => ({
        label,
        attrs: {variant: selected.includes(id) || (mode === 'pin' && telemetry?.mi === id) ? 'primary' : 'secondary'},
        action: () => {
          if (mode === 'pick') setSelected(old => old.includes(id) ? old.filter(value => value !== id) : [...old, id]);
          else command(mode === 'pin' ? 'mood ' + id : 'react ' + id + ' 3');
        },
      })) ?? []}/>
      <TextInput label="Секунд на эмоцию" inputMode="numeric" width="100%" value={seconds}
        onChange={value => setSeconds(value.replace(/\D/g,'').slice(0, 2))}/>
      <HStack gap={2} wrap="wrap">
        <Button label="Показать все" onClick={() => command('demo ' + duration)}/>
        <Button label="Показать выбранные" isDisabled={!selected.length}
          onClick={() => command('demo ' + duration + ' ' + [...selected].sort((a,b) => a - b).join(' '))}/>
        <Button label="Остановить" onClick={() => command('demo 0')}/>
      </HStack>
      <Heading level={3}>Команды для съёмки</Heading>
      {telemetry?.feat != null && <ControlButtons items={featureLabels.map((label, i) => {
        const enabled = !!(telemetry.feat >> i & 1);
        return {label, attrs: {variant: enabled ? 'primary' : 'secondary', 'aria-pressed': enabled},
          action: () => command('feat ' + i + ' ' + (enabled ? 0 : 1))};
      })}/>}
      <ControlButtons items={actions.map(([id, label]) => ({label, action: () => command(id)}))}/>
      <Selector label="Открыть на Пипе" presentation="bottom-sheet" value="" placeholder="Выберите приложение" width="100%" onChange={value => command('open ' + value)}
        options={apps.map(([value, label]) => ({value, label}))}/>
      <Button label={tuning ? 'Свернуть регулировки' : 'Регулировки'} onClick={() => setTuning(!tuning)}/>
      {tuning && <TuningGroup items={[...sliders, ...rules, ...knobs.map(([name, value, min, max]) =>
        slider(name, Number(min), Number(max), value, 'set ' + name))]}/>}
    </>}
  </Section>;
}
