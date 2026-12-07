import {Card} from '@astryxdesign/core/Card';
import {Heading, Text} from '@astryxdesign/core/Text';
import {Layout, LayoutContent, VStack, HStack} from '@astryxdesign/core/Layout';
import {TabList, Tab} from '@astryxdesign/core/TabList';

export function Frame({children, width = '76rem'}) {
  return <Layout contentWidth={width} content={<LayoutContent>
    <VStack gap={5} paddingBlock={5}>{children}</VStack>
  </LayoutContent>}/>;
}

export function Section({title, description, variant, children}) {
  return <Card variant={variant} padding={4}><VStack gap={3}>
    <VStack gap={1}><Heading level={2}>{title}</Heading>
      {description && <Text type="supporting">{description}</Text>}
    </VStack>
    {children}
  </VStack></Card>;
}

export function Navigation({label, pages, value, onChange, panelPrefix = 'pip-page-'}) {
  return <TabList role="tablist" aria-label={label} size="sm" value={value} onChange={onChange}>
    {pages.map(([id, name]) => <Tab key={id} value={id} label={name} panelId={panelPrefix + id}/>)}
  </TabList>;
}

export function Metrics({items}) {
  return <HStack gap={4} wrap="wrap">
    {items.map(([name, value, id]) => <VStack gap={0.5} key={name}>
      <Text type="supporting">{name}</Text>
      <Text id={id} type="large" weight="semibold" hasTabularNumbers>{value}</Text>
    </VStack>)}
  </HStack>;
}
