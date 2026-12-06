import {cp, readFile, readdir, writeFile} from 'node:fs/promises';

const output = new URL('./build/site/', import.meta.url);
const docs = new URL('../docs/', import.meta.url);
await cp(new URL('astryx/', output), new URL('astryx/', docs), {recursive: true});
for (const file of ['index.html', 'debug.html']) {
  const html = await readFile(new URL(file, output), 'utf8');
  await writeFile(new URL(file, docs), html.replace(/\r+/g, ''));
}
const assets = await readdir(new URL('astryx/', output));
await writeFile(new URL('astryx/shell.js', docs),
  'self.pipAstryxAssets = ' + JSON.stringify(assets.sort().map(file => './astryx/' + file)) + ';\n');
