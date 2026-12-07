import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Theme} from '@astryxdesign/core/theme';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import './platform.css';
import {themes, defaultThemeSlug} from './astryx-themes.js';

export function mount(view, themed = true) {
  const root = createRoot(document.getElementById('pip'));
  flushSync(() => root.render(themed ? <Theme theme={themes[defaultThemeSlug]}>{view}</Theme> : view));
}
