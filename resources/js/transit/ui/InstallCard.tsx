import { useSyncExternalStore } from 'react';

import { dismissInstall, installOffer } from '../install';
import { Icon } from './Icon';

/** Offers to install, in the way each phone allows. iPhones have no button for a site to press. */
export function InstallCard() {
  const offer = useSyncExternalStore(installOffer.subscribe, installOffer.get);
  if (offer.kind === 'none') return null;

  return (
    <aside className="install" aria-label="Install this app">
      <img src="/icons/icon-192.png" alt="" width="48" height="48" />
      <div>
        <strong>Keep Nearby on your phone</strong>
        {offer.kind === 'iphone'
          ? <span>Tap Share <Icon name="share" size={18} /> in your browser, then <b>Add to Home Screen</b>. It opens faster and works in tunnels.</span>
          : <span>It opens faster and works in tunnels.</span>}
        {offer.kind === 'button' && <button type="button" className="install-button" onClick={offer.install}>Install</button>}
      </div>
      <button type="button" className="square" aria-label="Dismiss" onClick={dismissInstall}><Icon name="close" size={20} /></button>
    </aside>
  );
}
