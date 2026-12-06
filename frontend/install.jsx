import {Avatar} from '@astryxdesign/core/Avatar';
import {Button} from '@astryxdesign/core/Button';
import {Heading, Text} from '@astryxdesign/core/Text';
import {Link} from '@astryxdesign/core/Link';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Grid} from '@astryxdesign/core/Grid';
import {Frame, Section} from './ui.jsx';

export function Install() {
  return <section id="install-gate">
    <Frame>
      <Section title="Пип KeyPet" variant="orange">
        <HStack gap={4} wrap="wrap" vAlign="center">
          <Avatar src="./icons/pip-192.png" name="Пип" size={96}/>
          <VStack gap={2}>
            <Heading level={1} type="display-2">Установите Пипа</Heading>
            <Text id="install-note" type="large">Управляйте брелоком из установленного приложения.</Text>
          </VStack>
        </HStack>
        <Button id="install-button" label="Установить Пипа" size="lg" variant="primary" hidden/>
      </Section>
      <Grid columns={{minWidth: 280, max: 2}} gap={4}>
        <Section title="iPhone и iPad" description="В Safari нажмите «Поделиться», затем «На экран Домой». Запустите Пипа со значка.">
          <Text type="supporting">Для управления брелоком потребуется компьютер с USB-шлюзом и HTTPS-адресом.</Text>
        </Section>
        <Section title="Windows, macOS и Linux" description="В Chrome или Edge выберите «Установить Пипа» в меню браузера.">
          <Text type="supporting">В Safari на Mac выберите «Файл» → «Добавить в Dock».</Text>
        </Section>
      </Grid>
      <Link href="https://github.com/BYxarek/Pip-KeyPet" target="_blank" rel="noopener">Исходный код Pip KeyPet</Link>
    </Frame>
  </section>;
}
