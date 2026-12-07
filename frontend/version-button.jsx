import {useRef} from 'react';
import {Button} from '@astryxdesign/core/Button';

export function VersionButton({label, onUnlock}) {
  const taps = useRef({count: 0, last: 0});
  return <Button label={label} variant="ghost" size="sm" onClick={() => {
    const now = performance.now();
    const count = now - taps.current.last <= 2500 ? taps.current.count + 1 : 1;
    taps.current = {count: count === 7 ? 0 : count, last: now};
    if (count === 7) onUnlock();
  }}/>;
}
