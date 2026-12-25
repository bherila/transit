import { useRef, useSyncExternalStore } from 'react';

import { installOffer, isAppleMobile } from '../install';
import { Icon } from './Icon';

interface InstallButtonProps {
  compact?: boolean;
}

export function InstallButton({ compact = false }: InstallButtonProps) {
  const offer = useSyncExternalStore(installOffer.subscribe, installOffer.get);
  const dialog = useRef<HTMLDialogElement>(null);
  if (offer.kind === 'installed') return null;

  const start = (): void => {
    if (offer.kind === 'button') {
      if (dialog.current?.open) dialog.current.close();
      offer.install();
    } else dialog.current?.showModal();
  };

  return (
    <>
      <button className={compact ? 'install-action compact' : 'install-action'} type="button" disabled={offer.kind === 'pending'} onClick={start} aria-label="Install Nearby">
        <Icon name="download" size={19} />{compact ? 'Install' : 'Install Nearby'}
      </button>
      <dialog className="install-help" aria-label="Install Nearby" ref={dialog}>
        <div className="sheet-title">
          <img src="/icons/icon-192.png" alt="" width="44" height="44" />
          <h2>Install Nearby</h2>
          <button type="button" aria-label="Close" className="square" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </div>
        {offer.kind === 'button'
          ? <button className="install-action" type="button" onClick={start}>Install now</button>
          : <Instructions />}
      </dialog>
    </>
  );
}

function Instructions() {
  const agent = navigator.userAgent;
  if (isAppleMobile()) {
    return (
      <ol>
        <li>In Safari, tap <b>Share</b> <Icon name="share" size={19} />. It may be in the page menu.</li>
        <li>Tap <b>Add to Home Screen</b>. If it’s missing, scroll to <b>Edit Actions</b> to add it.</li>
        <li>Keep <b>Open as Web App</b> on if shown, then tap <b>Add</b>.</li>
      </ol>
    );
  }
  if (/Android/.test(agent)) {
    return <p>In Chrome, tap <b>⋮</b> and choose <b>Add to Home screen</b>, then <b>Install</b>. You can also use Nearby right here.</p>;
  }
  if (/Macintosh/.test(agent) && /Safari/.test(agent) && !/Chrome|Chromium/.test(agent)) {
    return <p>In Safari, choose <b>File → Add to Dock</b>, then <b>Add</b>.</p>;
  }

  return <p>In Chrome or Edge, look for the install icon in the address bar and select <b>Install</b>. If your browser doesn’t offer it, you can still use Nearby here.</p>;
}
