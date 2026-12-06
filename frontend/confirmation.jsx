import {useSyncExternalStore} from 'react';
import {AlertDialog} from '@astryxdesign/core/AlertDialog';

let pending = null;
const listeners = new Set();

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function resolveConfirmation(value) {
  const request = pending;
  pending = null;
  request?.resolve(value);
  listeners.forEach(listener => listener());
}

export function confirmAction(title, description, actionLabel, actionVariant = 'destructive') {
  if (pending) return Promise.resolve(false);
  return new Promise(resolve => {
    pending = {title, description, actionLabel, actionVariant, resolve};
    listeners.forEach(listener => listener());
  });
}

export function Confirmation() {
  const request = useSyncExternalStore(subscribe, () => pending);
  if (!request) return null;
  const {resolve, ...props} = request;
  return <AlertDialog {...props} isOpen cancelLabel="Отмена"
    onOpenChange={open => { if (!open) resolveConfirmation(false); }}
    onAction={() => resolveConfirmation(true)}/>;
}
