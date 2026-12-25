import type { ReactNode } from 'react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { LocationState } from '../location';
import type { Station } from '../nearby';
import type { Region, RegionIndex } from '../types';
import { Icon } from './Icon';

interface SheetProps {
  title: string;
  close: string;
  onClose: () => void;
  children: ReactNode;
}

function Sheet({ title, close, onClose, children }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  // A modal dialog keeps the keyboard and screen readers inside it, and closes with Escape.
  useLayoutEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    closeButton.current?.focus();

    // Closing before React removes the dialog lets the browser restore focus to the opener.
    return () => modal?.close();
  }, []);

  return (
    <dialog ref={dialog} className="sheet" aria-label={title} onClose={onClose} onClick={(event) => event.target === dialog.current && onClose()}>
      <div className="sheet-body">
        <div className="sheet-title"><h2>{title}</h2><button ref={closeButton} type="button" className="text-button" onClick={onClose}>{close}</button></div>
        {children}
      </div>
    </dialog>
  );
}

interface ChoiceProps {
  name: string;
  note: string;
  on?: boolean;
  more?: boolean;
  onPick?: () => void;
}

function Choice({ name, note, on = false, more = false, onPick }: ChoiceProps) {
  return (
    <button type="button" className="choice" aria-pressed={more ? undefined : on} disabled={onPick === undefined} onClick={onPick}>
      <span><strong>{name}</strong>{note !== '' && <small>{note}</small>}</span>
      {on && <Icon name="check" />}
      {more && <Icon name="next" size={20} />}
    </button>
  );
}

const LOCATION_NOTES: Record<LocationState, string> = {
  off: 'Use this device\u2019s location',
  finding: 'Finding you',
  found: 'Your location',
  denied: 'Location is turned off for this app in your settings',
  unavailable: 'Can\u2019t find you right now',
};

interface PlaceSheetProps {
  index: RegionIndex | null;
  stations: Station[];
  here: string | null;
  chosen: string | null;
  location: LocationState;
  regionNote: string;
  onLocation: () => void;
  onPlace: (place: Station) => void;
  onRegion: () => void;
  onClose: () => void;
}

const MOST_MATCHES = 40;

export function PlaceSheet({ index, stations, here, chosen, location, regionNote, onLocation, onPlace, onRegion, onClose }: PlaceSheetProps) {
  const [search, setSearch] = useState('');
  const matches = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return stations;
    const fits = (name: string): boolean => words.every((word) => name.toLowerCase().includes(word));
    const names = new Set(stations.map(({ name }) => name));
    const stops = (index?.stops ?? []).filter(([, name]) => fits(name) && !names.has(name) && names.add(name)).map(([id, name, lat, lon]): Station => ({ name, lat, lon, agencies: [id.slice(0, id.indexOf(':'))] }));

    return [...stations.filter(({ name }) => fits(name)), ...stops];
  }, [search, stations, index]);

  return (
    <Sheet title="Show routes near" close="Close" onClose={onClose}>
      <Choice name={here ?? 'My location'} note={LOCATION_NOTES[location]} on={chosen === null} onPick={onLocation} />
      <input className="search" type="search" placeholder="Search stations and stops" aria-label="Search stations and stops" autoComplete="off" value={search} onChange={(event) => setSearch(event.target.value)} />
      <div className="choices">
        {matches.slice(0, MOST_MATCHES).map((place) => (
          <Choice key={`${place.agencies[0]}:${place.name}`} name={place.name} note={place.agencies.map((agency) => index?.agencies[agency]).join(', ')} on={chosen === place.name} onPick={() => onPlace(place)} />
        ))}
        {matches.length === 0 && <p className="empty">No stops match “{search}”.</p>}
      </div>
      <Choice name={`Region: ${index?.name ?? ''}`} note={regionNote} more onPick={onRegion} />
    </Sheet>
  );
}

interface RegionSheetProps {
  regions: Region[];
  planned: { name: string; note: string }[];
  current: string | null;
  auto: boolean;
  onAuto: (auto: boolean) => void;
  onRegion: (key: string) => void;
  onClose: () => void;
}

export function RegionSheet({ regions, planned, current, auto, onAuto, onRegion, onClose }: RegionSheetProps) {
  return (
    <Sheet title="Region" close="Done" onClose={onClose}>
      <button type="button" className="choice" role="switch" aria-checked={auto} onClick={() => onAuto(!auto)}>
        <span><strong>Detect automatically</strong><small>Switches when you travel to another region</small></span>
        <span aria-hidden="true" className="switch" />
      </button>
      {regions.map((region) => <Choice key={region.key} name={region.name} note={region.agencies.join(', ')} on={region.key === current} onPick={() => onRegion(region.key)} />)}
      {planned.map(({ name, note }) => <Choice key={name} name={name} note={`${note} Not ready yet`.trim()} />)}
    </Sheet>
  );
}
