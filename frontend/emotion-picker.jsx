import {useState} from 'react';
import {Button} from '@astryxdesign/core/Button';
import {Selector} from '@astryxdesign/core/Selector';
import {VStack} from '@astryxdesign/core/Layout';

export function EmotionPicker({moods = [], send}) {
  const [selected, setSelected] = useState('');
  const options = moods.map(([id, label]) => ({value: String(id), label}));
  const mood = options.find(option => option.value === selected);
  return <VStack gap={2}>
    <Selector label="Эмоция" placeholder="Выберите или найдите эмоцию" value={mood?.value ?? ''}
      onChange={setSelected} options={options} presentation="adaptive" hasSearch
      searchPlaceholder="Название эмоции" emptySearchText="Эмоция не найдена" width="100%" isDisabled={!options.length}/>
    <Button label="Вызвать эмоцию на 3 секунды" variant="primary" isDisabled={!mood}
      onClick={() => { if (mood) send('react ' + mood.value + ' 3'); }}/>
  </VStack>;
}
