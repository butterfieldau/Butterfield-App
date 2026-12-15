import { useEffect, useState } from 'react';

function directorUrl(): string {
  const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : import.meta.env.BASE_URL + '/';
  return base + 'director' + window.location.search;
}

function App() {
  const target = directorUrl();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    try {
      window.location.replace(target);
      timer = window.setTimeout(() => setFailed(true), 8000);
    } catch {
      setFailed(true);
    }
    return () => window.clearTimeout(timer);
  }, [target]);

  return (
    <main className="launch" aria-busy={!failed}>
      <section className="launch-card" aria-labelledby="launch-title">
        <p className="launch-brand">Butterfield</p>
        <p className="launch-kicker">Director Portal</p>
        <h1 id="launch-title" className="launch-title">
          {failed ? 'The portal is taking a while' : 'Opening your director workspace'}
        </h1>
        <div role="status" aria-live="polite" className="launch-status" data-testid="status-launch">
          {failed ? (
            <p>We could not open the portal automatically. Check your connection, then continue below.</p>
          ) : (
            <>
              <span className="launch-bar" aria-hidden="true"><span /></span>
              <p>Loading sign-in for directors and authorised managers.</p>
            </>
          )}
        </div>
        <a href={target} className="launch-link" data-testid="link-open-director">
          {failed ? 'Open the Director Portal' : 'Not redirected? Continue'}
        </a>
        {failed ? (
          <button type="button" className="launch-retry" onClick={() => window.location.reload()} data-testid="button-retry">
            Try again
          </button>
        ) : null}
      </section>
      <noscript>
        <p className="launch-noscript">JavaScript is required. <a href="director">Open the Director Portal</a>.</p>
      </noscript>
    </main>
  );
}

export default App;
