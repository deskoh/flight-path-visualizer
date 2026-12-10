import { useEffect } from 'preact/hooks';
import { loadAirports } from '../model/airports';
import { offlineReady, online, updateReady } from '../pwa/register';
import { FlightList } from './screens/FlightList';
import { LegDetail } from './screens/LegDetail';
import { LegForm } from './screens/LegForm';
import { airports, reloadLegs, route, toast } from './state';

function Screen() {
  const r = route.value.replace(/^#/, '') || '/';
  let m: RegExpMatchArray | null;
  if (r === '/leg/new') return <LegForm />;
  if ((m = r.match(/^\/leg\/([^/]+)\/edit$/))) return <LegForm id={decodeURIComponent(m[1])} />;
  if ((m = r.match(/^\/leg\/([^/]+)$/))) return <LegDetail id={decodeURIComponent(m[1])} />;
  return <FlightList />;
}

export function App() {
  useEffect(() => {
    void loadAirports().then((a) => (airports.value = a));
    void reloadLegs();
  }, []);

  return (
    <>
      {!online.value && <div class="banner offline">Offline — everything still works.</div>}
      {updateReady.value && (
        <div class="banner">
          New version available.{' '}
          <button class="link" onClick={() => updateReady.value?.()}>
            Reload
          </button>
        </div>
      )}
      <main class="container">{airports.value ? <Screen /> : <p class="muted pad">Loading airports…</p>}</main>
      {offlineReady.value && !toast.value && <div class="sr-only" role="status">Ready to work offline.</div>}
      {toast.value && (
        <div class="toast" role="status">
          <span>{toast.value.message}</span>
          {toast.value.action && (
            <button class="link" onClick={toast.value.action.run}>
              {toast.value.action.label}
            </button>
          )}
        </div>
      )}
    </>
  );
}
