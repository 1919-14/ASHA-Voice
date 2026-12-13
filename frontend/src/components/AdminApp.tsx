import { useEffect, useState, type FormEvent } from "react";

import {
  fetchAdminOverview,
  loginAdmin,
  logoutAdmin,
  setAdminPassword,
  type AdminAccount,
  type AdminEvent,
  type AdminOverview,
} from "../api/admin";
import { ApiError } from "../api/client";
import {
  clearAdminSession,
  getAdminEmail,
  getAdminToken,
  saveAdminSession,
} from "../lib/admin";

const EVENT_LABELS: Record<string, string> = {
  account_created: "Account created",
  login: "Signed in",
  logout: "Signed out",
  record_saved: "Visit saved",
  records_synced: "Records synced",
  record_updated: "Record edited",
};

function eventLabel(event: AdminEvent): string {
  return EVENT_LABELS[event.kind] ?? event.kind.replaceAll("_", " ");
}

function when(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function EventList({ events }: { events: AdminEvent[] }) {
  if (events.length === 0) {
    return <p className="admin__empty">Abhi koi activity nahi.</p>;
  }
  return (
    <ul className="admin__events">
      {events.map((event) => (
        <li key={event.id} className="admin__event">
          <span className="admin__event-kind">{eventLabel(event)}</span>
          {event.detail ? <span>{event.detail}</span> : null}
          <time dateTime={event.created_at}>{when(event.created_at)}</time>
        </li>
      ))}
    </ul>
  );
}

function AccountCard({ account, token }: { account: AdminAccount; token: string }) {
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetNote, setResetNote] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const resetPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || newPassword.length < 8) return;
    setBusy(true);
    setResetError(null);
    setResetNote(null);
    try {
      await setAdminPassword(token, account.id, newPassword);
      setNewPassword("");
      setResetNote(
        "Password set. Purane sessions band ho gaye; worker naye password se sign in karega.",
      );
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        setResetError("Admin session khatam ho gaya. Dobara sign in karein.");
      } else if (failure instanceof ApiError && failure.status === 404) {
        setResetError("Ye account ab server par nahi hai.");
      } else {
        setResetError("Password set nahi hua. Internet check karein.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="admin__account">
      <div className="admin__account-head">
        <div>
          <h3 className="admin__email">{account.email}</h3>
          <p className="admin__joined">Joined {when(account.created_at)}</p>
        </div>
        <span className="admin__account-records">
          {account.record_count} {account.record_count === 1 ? "visit" : "visits"}
        </span>
      </div>
      <dl className="admin__meta">
        <div>
          <dt>Last activity</dt>
          <dd>{when(account.last_activity_at)}</dd>
        </div>
        <div>
          <dt>Last visit</dt>
          <dd>{when(account.last_record_at)}</dd>
        </div>
        <div>
          <dt>Active sessions</dt>
          <dd>{account.active_sessions}</dd>
        </div>
      </dl>
      <form className="admin__reset" onSubmit={resetPassword}>
        <label className="admin__reset-field">
          <span>Set a new password</span>
          <input
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            placeholder="Kam se kam 8 characters"
            autoComplete="new-password"
            minLength={8}
          />
        </label>
        <button
          type="submit"
          className="pill pill--tight"
          disabled={busy || newPassword.length < 8}
        >
          {busy ? "Setting…" : "Set password"}
        </button>
      </form>
      {resetNote ? (
        <p className="admin__reset-note" role="status">
          {resetNote}
        </p>
      ) : null}
      {resetError ? (
        <p className="admin__reset-note admin__reset-note--error" role="alert">
          {resetError}
        </p>
      ) : null}
      <EventList events={account.recent_events} />
    </article>
  );
}

export default function AdminApp() {
  const [token, setToken] = useState<string | null>(() => getAdminToken());
  const [email, setEmail] = useState(() => getAdminEmail() ?? "");
  const [password, setPassword] = useState("");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchAdminOverview(token)
      .then((data) => {
        if (!cancelled) setOverview(data);
      })
      .catch((failure: unknown) => {
        if (cancelled) return;
        if (failure instanceof ApiError && failure.status === 401) {
          clearAdminSession();
          setToken(null);
          setOverview(null);
          setError("Admin session khatam ho gaya. Dobara sign in karein.");
        } else if (failure instanceof ApiError && failure.status === 503) {
          setError("Server par admin access set nahi hai. ASHA_ADMIN_EMAIL aur ASHA_ADMIN_PASSWORD set karein.");
        } else {
          setError("Overview load nahi hua. Internet check karke Refresh dabayein.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;
    if (!email.trim() || !password) {
      setError("Admin email aur password bharein.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const session = await loginAdmin(email, password);
      saveAdminSession(session.token, session.email);
      setToken(session.token);
      setPassword("");
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        setError("Admin email ya password galat hai.");
      } else if (failure instanceof ApiError && failure.status === 503) {
        setError("Server par admin access set nahi hai. ASHA_ADMIN_EMAIL aur ASHA_ADMIN_PASSWORD set karein.");
      } else {
        setError("Server se baat nahi ho payi. Internet check karein.");
      }
    } finally {
      setLoading(false);
    }
  };

  const refresh = async () => {
    if (!token || loading) return;
    setLoading(true);
    setError(null);
    try {
      setOverview(await fetchAdminOverview(token));
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        clearAdminSession();
        setToken(null);
        setOverview(null);
        setError("Admin session khatam ho gaya. Dobara sign in karein.");
      } else {
        setError("Overview load nahi hua. Internet check karein.");
      }
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    if (token) {
      try {
        await logoutAdmin(token);
      } catch {
        // Offline admin sign-out only needs to clear this browser.
      }
    }
    clearAdminSession();
    setToken(null);
    setOverview(null);
    setPassword("");
    setError(null);
  };

  if (!token) {
    return (
      <div className="gate">
        <form className="gate__card admin__login" onSubmit={signIn}>
          <p className="gate__eyebrow">ASHA-Voice · admin</p>
          <h1 className="gate__title">Admin sign in</h1>
          <p className="gate__hint">
            Sirf demo owner ke liye. Login details deployment settings mein set hoti hain.
          </p>
          <label className="gate__field">
            <span>Admin email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              inputMode="email"
              required
            />
          </label>
          <label className="gate__field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          {error ? (
            <p className="alert alert--quiet" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="pill pill--solid gate__submit" disabled={loading}>
            {loading ? "Wait…" : "Admin sign in"}
          </button>
          <a className="linkbtn gate__forgot" href="/">
            Worker app par wapas
          </a>
        </form>
      </div>
    );
  }

  return (
    <main className="admin">
      <header className="admin__head">
        <div className="brand">
          <img className="brand__mark" src="/icon.svg" alt="" aria-hidden="true" />
          <span className="brand__text">ASHA-Voice</span>
        </div>
        <span className="admin__badge">Admin</span>
        <div className="admin__head-actions">
          <a className="linkbtn" href="/">
            Worker app
          </a>
          <button type="button" className="linkbtn" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </header>

      <section className="admin__hero">
        <p className="screen__kicker">Live demo · owner view</p>
        <h1 className="admin__title">Accounts &amp; activity</h1>
        <p className="admin__intro">
          Har account ka sign-in, visit sync aur session count. Ye panel metadata
          dikhata hai — transcript, patient ka naam, RCH ID ya location nahi.
        </p>
      </section>

      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}

      {loading && !overview ? <p className="admin__loading">Overview load ho raha hai…</p> : null}

      {overview ? (
        <>
          <section className="admin__stats" aria-label="Totals">
            <div className="admin__stat">
              <span className="admin__stat-value">{overview.totals.accounts}</span>
              <span className="admin__stat-label">accounts</span>
            </div>
            <div className="admin__stat">
              <span className="admin__stat-value">{overview.totals.records}</span>
              <span className="admin__stat-label">synced visits</span>
            </div>
            <div className="admin__stat">
              <span className="admin__stat-value">{overview.totals.active_sessions}</span>
              <span className="admin__stat-label">active sessions</span>
            </div>
            <div className="admin__stat">
              <span className="admin__stat-value">{overview.totals.events_this_week}</span>
              <span className="admin__stat-label">events this week</span>
            </div>
          </section>

          <div className="admin__bar">
            <button
              type="button"
              className="pill pill--tight"
              onClick={() => void refresh()}
              disabled={loading}
            >
              {loading ? "Refreshing…" : "Refresh"}
            </button>
            <span>Updated {when(overview.generated_at)}</span>
          </div>

          <section className="sectioncard" aria-labelledby="admin-accounts-title">
            <h2 className="admin__section-title" id="admin-accounts-title">
              Accounts
            </h2>
            {overview.accounts.length === 0 ? (
              <p className="admin__empty">Abhi koi account nahi.</p>
            ) : (
              <div className="admin__accounts">
                {overview.accounts.map((account) => (
                  <AccountCard key={account.id} account={account} token={token} />
                ))}
              </div>
            )}
          </section>

          <section className="sectioncard" aria-labelledby="admin-events-title">
            <h2 className="admin__section-title" id="admin-events-title">
              Recent activity
            </h2>
            {overview.recent_events.length === 0 ? (
              <p className="admin__empty">Abhi koi activity nahi.</p>
            ) : (
              <ul className="admin__events admin__events--all">
                {overview.recent_events.map((event) => (
                  <li key={event.id} className="admin__event">
                    <span className="admin__event-kind">{eventLabel(event)}</span>
                    <span className="admin__event-email">{event.email ?? event.owner_id}</span>
                    {event.detail ? <span>{event.detail}</span> : null}
                    <time dateTime={event.created_at}>{when(event.created_at)}</time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}

      <footer className="admin__foot">
        <p>
          Metadata only. Local-only data stays local: no RCH ID, precise location,
          transcript or patient name is shown here.
        </p>
        <p>Demo only. Not medical advice.</p>
      </footer>
    </main>
  );
}
