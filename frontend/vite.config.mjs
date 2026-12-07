import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

export default defineConfig(({mode}) => {
  const android = mode === 'android';
  return {
    base: './',
    plugins: [{
      name: 'font-license',
      generateBundle() {
        const fontPackages = [
          ['figtree', '@fontsource/figtree'], ['outfit', '@fontsource-variable/outfit'],
          ['sarina', '@fontsource/sarina'], ['jetbrains-mono', '@fontsource-variable/jetbrains-mono'],
        ];
        for (const [name, pkg] of fontPackages) {
          this.emitFile({type: 'asset', name: name + '-OFL.txt',
            source: readFileSync(resolve('node_modules', pkg, 'LICENSE'))});
        }
      },
    }],
    resolve: {alias: {
      '@astryxdesign/theme-neutral/fonts.css': resolve('fonts.css'),
      '@astryxdesign/theme-butter/fonts.css': resolve('butter-fonts.css'),
    }},
    esbuild: {jsx: 'automatic'},
    build: {
      target: 'chrome120',
      outDir: android ? resolve('../android/app/build/astryx') : 'build/site',
      emptyOutDir: true,
      rollupOptions: {
        input: android ? resolve('mobile.html') : [resolve('index.html'), resolve('debug.html')],
        onwarn(warning, warn) { if (warning.code !== 'MODULE_LEVEL_DIRECTIVE') warn(warning); },
        output: {entryFileNames: 'astryx/[name].js', chunkFileNames: 'astryx/[name].js', assetFileNames: 'astryx/[name][extname]'},
      },
    },
  };
});
