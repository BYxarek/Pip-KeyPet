import {useSyncExternalStore} from 'react';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Selector} from '@astryxdesign/core/Selector';
import {Slider} from '@astryxdesign/core/Slider';
import {Switch} from '@astryxdesign/core/Switch';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';

// Keep the serial/gateway controller independent of the component rendering.
export const fields = new Map();

function field(id, initial, attributes = {}) {
  if (fields.has(id)) return fields.get(id);
  const subscribers = new Set();
  let current = initial;
  const target = {
    id,
    ...attributes,
    get value() { return current; },
    set value(next) {
      current = typeof initial === 'string' ? String(next ?? '') : next;
      subscribers.forEach(notify => notify());
    },
    get checked() { return current; },
    set checked(next) { this.value = next; },
    getAttribute(name) { return name === 'aria-label' ? attributes.label : null; },
    subscribe(notify) { subscribers.add(notify); return () => subscribers.delete(notify); },
  };
  fields.set(id, target);
  return target;
}

function useField(id, initial, attributes) {
  const target = field(id, initial, attributes);
  const value = useSyncExternalStore(target.subscribe, () => target.value);
  const input = next => {
    target.value = next;
    target.oninput?.({target});
  };
  const change = next => {
    input(next);
    target.onchange?.({target});
  };
  return [value, change, input];
}

export function WireText({id, label, placeholder, type, initial = ''}) {
  const [value, onChange] = useField(id, initial, {label, placeholder});
  return <TextInput label={label} value={value} onChange={onChange} type={type}
    placeholder={placeholder} autoComplete="off" hasSpellCheck={false} width="100%"/>;
}

export function WireSelector({id, label, options, initial}) {
  const [value, onChange] = useField(id, String(initial));
  return <Selector label={label} value={value} onChange={onChange} width="100%" placeholder="Выберите вариант"
    options={options.map(([id, label]) => ({value: String(id), label}))}/>;
}

export function WireSwitch({id, label, description}) {
  const [value, onChange] = useField(id, false);
  return <Switch label={label} description={description} value={value} onChange={onChange}
    labelPosition="start" labelSpacing="spread" width="100%"/>;
}

export function WireSlider({id, label, min, max, initial, step, formatValue}) {
  const [value, change, input] = useField(id, Number(initial));
  return <Slider label={label} value={Number(value)} onChange={input} onChangeEnd={change}
    min={min} max={max} step={step} formatValue={formatValue} valueDisplay="text" width="100%"/>;
}

export const progress = field('progress', '0');
export const boardVersion = field('board-version', '');
export function FirmwareProgress() {
  const value = useSyncExternalStore(progress.subscribe, () => progress.value);
  return <ProgressBar label="Запись прошивки" value={parseFloat(value)} width="100%"/>;
}
