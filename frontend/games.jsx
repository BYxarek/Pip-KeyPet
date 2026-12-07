import {useState} from 'react';
import {Button} from '@astryxdesign/core/Button';
import {Grid} from '@astryxdesign/core/Grid';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/Layout';
import {Section} from './ui.jsx';

const games = [
  ['fruit', 'Фруктовая рулетка', 'Коснись экрана Пипа или встряхни брелок. Три одинаковых фрукта запускают конфетти.'],
  ['wheel', 'Красное / чёрное', 'Коснись экрана Пипа или встряхни брелок. На колесе 19 секторов с числами от 0 до 18. Зелёный ноль выпадает реже.'],
];

export function Games({onLaunch, connected = false, disabled = false}) {
  const [message, setMessage] = useState('');
  async function launch(id, name) {
    try {
      await onLaunch(id);
      setMessage('Команда «' + name + '» отправлена Пипу');
    } catch (error) {
      setMessage(error.message || 'Не удалось отправить команду');
    }
  }
  return <VStack gap={4}>
    <Section title="Игры на Пипе" description={onLaunch && connected
      ? 'Выбери игру, чтобы открыть её на брелоке.'
      : 'Открой «Игры» в меню брелока и выбери одну из рулеток.'}/>
    <Grid columns={{minWidth: 250, max: 2}} gap={4}>
      {games.map(([id, name, description]) => <Section key={id} title={name} description={description}>
        {onLaunch && <Button label={'Открыть на Пипе: ' + name} variant="primary"
          isDisabled={!connected || disabled} onClick={() => launch(id, name)}/>}
      </Section>)}
    </Grid>
    {message && <Text aria-live="polite">{message}</Text>}
  </VStack>;
}
