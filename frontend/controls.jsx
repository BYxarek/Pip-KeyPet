import {useState} from 'react';
import {Button} from '@astryxdesign/core/Button';
import {Slider} from '@astryxdesign/core/Slider';
import {Heading} from '@astryxdesign/core/Text';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {createRoot} from 'react-dom/client';

export function renderControls(element, children) {
  element.pipRoot ??= createRoot(element);
  element.pipRoot.render(children);
}

export function ControlButtons({items}) {
  return <HStack gap={1} wrap="wrap">{items.map(({label, action, attrs}) =>
    <Button key={label} size="sm" label={label} onClick={action} {...attrs}/>)}</HStack>;
}

export function TuningGroup({title, items}) {
  return <VStack gap={3}>
    {title && <Heading level={3}>{title}</Heading>}
    {items.map(item => <TuningSlider key={item.label} {...item}/>)}
  </VStack>;
}

export function TuningSlider({label, min, max, step, value, change, update = () => {}}) {
  const [local, setLocal] = useState(null);
  if (!Number.isFinite(value) || !(min < max)) return null;
  return <Slider label={label} min={min} max={max} step={step} width="100%"
    value={Math.min(max, Math.max(min, local ?? value))}
    valueDisplay="text" formatValue={n => n.toFixed(2)}
    onChange={next => { setLocal(next); update(true); }}
    onChangeEnd={next => { setLocal(null); update(false); change(next); }}/>;
}
