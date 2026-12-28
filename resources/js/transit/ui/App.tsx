import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { PinStore } from '../account';
import { ago, clock } from '../clock';
import { isStale, newest, staleNotice } from '../fresh';
import { distanceText, regionAt } from '../geo';
import { isAppleMobile } from '../install';
import { canonical, displayIndex, lineLabel, lineStatus, sourceIds } from '../lines';
import { fetchJson, LiveTimes } from '../live';
import type { Fix } from '../location';
import { isEarlier, useLocation } from '../location';
import type { Station } from '../nearby';
import { closestStops, lineId, nearbyLines, pinnedStops, stations as stationsOf, stopsToAsk, worthListing } from '../nearby';
import { load, save } from '../saved';
import { useSchedule } from '../schedule';
import { summarize } from '../status';
import type { Direction, Region } from '../types';
import { AccountNote, PinReview } from './AccountNote';
import { Outside, Welcome } from './FullScreens';
import { Icon } from './Icon';
import { InstallButton } from './InstallButton';
import { ToolboxLink } from './ToolboxLink';
import type { TripStops } from './LineScreen';
import { LineScreen } from './LineScreen';
import { NearbyList } from './NearbyList';
import type { PinnedLine } from './PinnedList';
import { PinnedList } from './PinnedList';
import { PlaceSheet, RegionSheet } from './Sheets';

interface Regions {
  regions: Region[];
  planned: { name: string; note: string }[];
}

const BUS = 3;
const NO_PINS: string[] = [];
const pinStore = new PinStore();

function useSaved<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => load<T>(key) ?? initial);

  return [value, (next) => {
    setValue(next);
    save(key, next);
  }];
}

/** The open line is in the address, so the phone's own Back works. */
function useOpenLine(): [string | null, Direction, boolean, (line: string, direction: Direction, replace?: boolean, pinned?: boolean) => void] {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const changed = (): void => setHash(location.hash);
    window.addEventListener('popstate', changed);

    return () => window.removeEventListener('popstate', changed);
  }, []);
  const match = /^#line=([^&]+)&way=([01])(&pinned=1)?$/.exec(hash);

  let id = null;
  try {
    if (match?.[1]) id = canonical(decodeURIComponent(match[1]));
  } catch {
    // An incomplete percent escape in a shared link falls back to the list.
  }

  return [id, match?.[2] === '1' ? 1 : 0, Boolean(match?.[3]), (line, direction, replace = false, pinned = false) => {
    const next = `#line=${encodeURIComponent(line)}&way=${direction}${pinned ? '&pinned=1' : ''}`;
    history[replace ? 'replaceState' : 'pushState'](null, '', next);
    setHash(next);
  }];
}

function useNow(skew: number): number {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() / 1000), 1000);

    return () => clearInterval(timer);
  }, []);

  return now + skew;
}

export function App() {
  const [{ regions, planned }, setRegions] = useSaved<Regions>('regions', { regions: [], planned: [] });
  const [useDevice, setUseDevice] = useSaved('use-location', false);
  const [place, setPlace] = useSaved<Station | null>('place', null);
  const [chosenRegion, setChosenRegion] = useSaved<string | null>('region', null);
  const [sheet, setSheet] = useState<'place' | 'region' | null>(null);
  const { position, state: locationState, rough } = useLocation(useDevice && place === null);

  useEffect(() => {
    fetchJson('/api/regions').then((answer) => setRegions(answer as Regions), () => undefined);
    // Once, when the app opens.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const device = useDevice ? position : null;
  const detected = device === null ? null : regionAt(regions, device);
  const region = chosenRegion ?? detected?.key ?? (device === null ? (regions[0]?.key ?? null) : null);
  const started = useDevice || place !== null || chosenRegion !== null;
  const outside = device !== null && regions.length > 0 && region === null;

  const chooseLocation = (): void => {
    setPlace(null);
    setChosenRegion(null);
    setUseDevice(true);
    setSheet(null);
  };
  const regionSheet = sheet === 'region' && (
    <RegionSheet regions={regions} planned={planned} current={region} auto={chosenRegion === null} onAuto={(auto) => setChosenRegion(auto ? null : region)} onRegion={(key) => {
      setChosenRegion(key);
      setPlace(null);
      setSheet(null);
    }} onClose={() => setSheet(null)} />
  );

  if (!started && sheet === null) return <Welcome onLocation={chooseLocation} onChoose={() => setSheet('place')} />;
  if (outside) return <><Outside regions={regions} onRegion={setChosenRegion} onChoose={() => setSheet('region')} />{regionSheet}</>;
  if (region === null) return <main className="full"><p>{regions.length === 0 ? 'Connecting for the first time. This needs a connection once; after that it also opens without one.' : 'Finding you.'}</p></main>;

  return (
    <>
      <RegionApp key={region} region={region} device={detected?.key === region ? device : null} place={place} locationState={locationState} rough={rough} placesOpen={sheet === 'place'} regionNote={chosenRegion === null ? 'Detected from your location' : 'You chose this'}
        onPlaces={(open) => setSheet(open ? 'place' : null)} onRegions={() => setSheet('region')} onLocation={chooseLocation} onPlace={(next) => {
          setPlace(next);
          setSheet(null);
        }} />
      {regionSheet}
    </>
  );
}

interface RegionAppProps {
  region: string;
  device: Fix | null;
  place: Station | null;
  locationState: ReturnType<typeof useLocation>['state'];
  rough: boolean;
  placesOpen: boolean;
  regionNote: string;
  onPlaces: (open: boolean) => void;
  onRegions: () => void;
  onLocation: () => void;
  onPlace: (place: Station) => void;
}

function RegionApp({ region, device, place, locationState, rough, placesOpen, regionNote, onPlaces, onRegions, onLocation, onPlace }: RegionAppProps) {
  const [times] = useState(() => new LiveTimes(region));
  const live = useSyncExternalStore(times.subscribe, times.get);
  const index = useMemo(() => live.index && displayIndex(live.index), [live.index]);
  const account = useSyncExternalStore(pinStore.subscribe, pinStore.get);
  const pins = account.pins[region] ?? NO_PINS;
  const targets = account.targets[region];
  const [openLine, direction, openedFromPins, open] = useOpenLine();
  const [filter, setFilter] = useState(() => openedFromPins ? 'Pinned' : 'All');
  const [savedWays, setWays] = useSaved<Record<string, Direction>>(`ways:${region}`, {});
  const ways = { ...Object.fromEntries(Object.entries(savedWays).map(([id, way]) => [canonical(id), way])), ...savedWays };
  const chooseWay = (line: string, way: Direction): void => setWays({ ...ways, [line]: way });
  const now = useNow(live.skew);

  useEffect(() => times.start(), [times]);
  // When the app opens, and each time the connection returns.
  useEffect(() => {
    if (live.online) void pinStore.sync();
  }, [live.online]);

  const stations = useMemo(() => (index === null ? [] : stationsOf(index)), [index]);
  // A chosen region with no place in it starts at one of its stations.
  const at = place ?? device ?? stations.find(({ name }) => name === 'Embarcadero') ?? stations[0] ?? null;
  const lat = at?.lat;
  const lon = at?.lon;
  const closest = useMemo(() => (index === null || lat === undefined || lon === undefined ? [] : closestStops(index, { lat, lon })), [index, lat, lon]);
  const followed = useMemo(() => new Set(openLine === null ? pins : [...pins, openLine]), [pins, openLine]);
  const closestFollowed = useMemo(() => (index === null || lat === undefined || lon === undefined ? [] : closestStops(index, { lat, lon }, followed)), [index, lat, lon, followed]);
  const savedStops = useMemo(() => (!index || lat === undefined || lon === undefined || !targets ? [] : pinnedStops(index, { lat, lon }, targets)), [index, lat, lon, targets]);
  // Pinned lines first: they are kept for offline use wherever the person is.
  const stops = useMemo(() => stopsToAsk([...closestFollowed, ...closest], stopsToAsk(savedStops)), [closest, closestFollowed, savedStops]);
  const schedule = useSchedule(region, stops, live.online, now);
  useEffect(() => times.watch(stops, [...followed].flatMap(sourceIds)), [times, stops, followed]);

  const railTrips = useMemo(() => new Map<string, TripStops>(Object.entries(live.rail?.trips ?? {}).flatMap(([agency, rows]) => rows.map((row) => [`${agency}:${row[0]}`, row[4]] as const))), [live.rail]);

  if (index === null) return <main className="full"><p>{live.online ? 'Getting the stops for your region.' : 'No connection. Nearby needs one the first time it opens, to get the stops for your region.'}</p></main>;

  const lines = nearbyLines(index, closest, live.arrivals, now, schedule).filter(worthListing);
  const agency = Object.entries(index.agencies).find(([, name]) => name === filter)?.[0];
  const onScreen = agency === undefined ? Object.keys(index.agencies) : [agency];
  // Old times are shown as clock times: a countdown would promise more than we know.
  const clocks = (key: string): boolean => !live.online || isStale(live, key, now);
  const stopped = staleNotice(live, index, onScreen, now);
  const updated = newest(live, onScreen);
  const savedAt = updated === 0 ? '' : clock(updated, index.timezone);
  const vehicles = (mode: number): string => (mode === BUS ? 'buses' : 'trains');
  const summaryOf = (id: string, mode: number) => summarize(lineStatus(live.status?.lines, id), vehicles(mode));

  const savedLegs = new Map(nearbyLines(index, savedStops, live.arrivals, now, schedule).map(({ id, legs }) => [id, legs[0]]));
  const pinned = pins.flatMap((id): PinnedLine[] => {
    const line = index.lines.find((candidate) => lineId(candidate) === id);
    if (line === undefined) return [];
    const position = index.lines.indexOf(line);

    return [{ line, leg: savedLegs.get(id), missing: targets?.[id] !== undefined && !savedLegs.has(id), summary: summaryOf(id, line.mode), closest: closestFollowed.find(([key]) => key >> 1 === position)?.[1][0] ?? null }];
  }).sort((a, b) => Number(b.summary.bad) - Number(a.summary.bad));
  const late = pinned.filter(({ line, summary }) => summary.bad && !clocks(line.agency));

  const located = place === null && device !== null;
  const locationFailed = place === null && (locationState === 'denied' || locationState === 'unavailable');
  const reason = locationState === 'denied' ? 'Location access is off.' : 'Can’t find you right now.';
  const fallback = located ? 'Using your last known location.' : 'Using the default station for this region.';
  const locationNotice = locationFailed ? `${reason} ${at === null ? 'Pick a place to see nearby lines.' : fallback}` : null;

  const opened = openLine === null ? undefined : index.lines.find((line) => lineId(line) === openLine);
  if (opened !== undefined && openLine !== null) {
    const position = index.lines.indexOf(opened);
    const mine = closestFollowed.filter(([key]) => key >> 1 === position);
    const nearbyLegs = nearbyLines(index, mine, live.arrivals, now, schedule)[0]?.legs ?? [];
    const saved = savedLegs.get(openLine);
    const legs = openedFromPins && saved ? [...nearbyLegs.filter((leg) => leg.direction !== saved.direction), saved] : nearbyLegs;
    const current = legs.find((leg) => leg.direction === direction);
    const target = current && { stopId: current.stopId, direction };
    const matches = saved && saved.direction === direction && saved.stopId === current?.stopId;

    return (
      <LineScreen index={index} line={opened} direction={direction} legs={Object.fromEntries(legs.map((leg) => [leg.direction, leg]))}
        closest={Object.fromEntries(mine.map(([key, choices]) => [key & 1, choices[0]]))} railTrips={railTrips} summary={summaryOf(openLine, opened.mode)}
        pinned={pins.includes(openLine)} now={now} clocks={clocks(opened.agency)} notice={account.notice} locationNotice={locationNotice} online={live.online} onBack={() => history.back()}
        savedHere={Boolean(matches)} onSaveStop={() => target && pinStore.setTarget(region, openLine, target)}
        onDirection={(way) => {
          chooseWay(openLine, way);
          open(openLine, way, true, openedFromPins);
        }} onPin={() => pinStore.toggle(region, openLine, target)} />
    );
  }

  const shown = agency === undefined ? lines : lines.filter(({ line }) => line.agency === agency);
  const here = closest[0]?.[1][0]?.stopName ?? null;
  const isPinned = filter === 'Pinned';
  const title = place?.name ?? (here === null ? index.name : located && !locationFailed ? `Near ${here}` : here);
  const locating = located && locationState === 'finding' && isEarlier(device, now);

  return (
    <div className="screen">
      <header className="bar">
        <div className="place-row">
          <button type="button" className="place" aria-label={`${title}. Change place`} onClick={() => onPlaces(true)}>
            <Icon name="locate" />
            <span><strong>{title}</strong><small>{locating ? 'Finding you' : index.name}{savedAt !== '' && (onScreen.every(clocks) ? `, last update ${savedAt}` : `, updated ${ago(now - updated)}`)}</small></span>
            <Icon name="down" size={18} />
          </button>
          <ToolboxLink />
          <InstallButton compact />
        </div>
        <div className="chips" role="group" aria-label="Show">
          {['All', 'Pinned', ...Object.values(index.agencies)].map((name) => <button type="button" key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>)}
        </div>
      </header>
      {!live.online && <p className="banner" role="status"><Icon name="offline" /><span><strong>Offline{savedAt !== '' && `, saved ${savedAt}`}</strong>Times will update when you’re back online.</span></p>}
      {live.online && stopped !== null && <p className="banner" role="status"><Icon name="warning" /><span><strong>{stopped}</strong>Check the sign at your stop. We’ll keep trying.</span></p>}
      <main className="scroll">
        {account.review.length > 0 && (isPinned
          ? <PinReview pins={account.review} onResolve={(key, line, keep) => pinStore.resolve(key, line, keep)} />
          : <button type="button" className="trouble" onClick={() => setFilter('Pinned')}><Icon name="warning" /><span>Review offline pin changes</span><Icon name="next" size={18} /></button>)}
        {!isPinned && late.length > 0 && (
          <button type="button" className="trouble" onClick={() => setFilter('Pinned')}>
            <Icon name="warning" /><span>{late.length === 1 ? `${late.map(({ line }) => lineLabel(line))[0]}: ${late[0]?.summary.head.toLowerCase()}` : `Delays on ${late.length} pinned lines: ${late.map(({ line }) => lineLabel(line)).join(', ')}`}</span><Icon name="next" size={18} />
          </button>
        )}
        {(locationNotice !== null || (located && rough)) && (
          <div className="rough" role="status">
            {locationNotice !== null ? <p>{locationNotice}</p> : located && (
              <p><strong>Your phone only knows roughly where you are</strong>Within about {distanceText(device.accuracy)}. {isAppleMobile() ? 'For closer results, open Settings, Privacy & Security, Location Services, Safari Websites, and turn on Precise Location.' : 'For closer results, allow precise location for your browser in your phone’s settings.'}</p>
            )}
            <button type="button" className="link-button" onClick={() => onPlaces(true)}>Pick a place instead</button>
          </div>
        )}
        {isPinned && account.notice !== null && <p className="notice" role="status">{account.notice}</p>}
        {isPinned
          ? (pinned.length > 0 ? <PinnedList pinned={pinned} agencies={index.agencies} now={now} timezone={index.timezone} clocks={clocks} onOpen={(id) => open(id, savedLegs.get(id)?.direction ?? ways[id] ?? 0, false, true)} /> : account.review.length === 0 && <Empty title="No pinned lines yet" text="Open a route and tap the pin to save its stop and direction here." />)
          : (shown.length > 0 ? <NearbyList lines={shown} agencies={index.agencies} now={now} timezone={index.timezone} clocks={clocks} ways={ways} onWay={chooseWay} onOpen={open} /> : <Empty title={`Nothing ${agency === undefined ? '' : `from ${filter} `}near here right now`} text={live.online ? 'Try another place, or pin a line to follow it from anywhere.' : 'Pick a station to see the train times saved on this phone.'} />)}
        {isPinned && <AccountNote account={account} />}
        <p className="credit"><a href={index.credit.url}>{index.credit.text}</a>. Walking times are estimates.</p>
      </main>
      {placesOpen && <PlaceSheet index={index} stations={stations} here={device === null ? null : here} chosen={place?.name ?? null} location={locationState} regionNote={regionNote} onLocation={onLocation} onPlace={onPlace} onRegion={onRegions} onClose={() => onPlaces(false)} />}
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return <div className="nothing"><strong>{title}</strong><span>{text}</span></div>;
}
