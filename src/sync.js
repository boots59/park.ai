// Sync: OPTIONAL sharing between phones, through a Firebase Realtime Database
// used as a plain web address (no Firebase code in the page). Off unless
// Settings.syncUrl is set. docs/SHARED-DATA.md explains the setup and limits.
//
// Shared data, under /v1:
//   counts/<bay>   the latest staff count for each bay (replaced, never added)
//   reports/<id>   student reports { zone, band, t }
//   history/<id>   every staff count { zone, t, count }, for "typical at this hour"
//   stamp          the time of the last change, set by the database. Phones read this one small value on every
//                  check and download the rest only when it has moved (see pull below).
//
// Monitor sign-in (OPTIONAL, off unless Settings.authKey is set): Firebase Authentication, also used as plain
// web addresses. A signed-in monitor's counts carry a short-lived token that the database rules check
// (firebase/rules-signin.json), so nobody else can write a count. The password goes to Google and is never
// stored here; this phone keeps only the account's id and its tokens. Student reports stay anonymous.
const Sync = (() => {
  const base = String(Settings.syncUrl || '').trim().replace(/\/+$/, '');
  const available = /^https?:\/\//.test(base) && typeof fetch === 'function';
  // Sharing is only used when the page is opened with ?live in its address. Without it the page is the
  // self-contained demo (the replay of the Nov 19 count), so a first-time visitor never sees an empty deck.
  const on = available && typeof location !== 'undefined' && /[?&]live\b/.test(location.search || '');

  const key = String(Settings.authKey || '').trim(), auth = available && !!key;
  const SESSION_KEY = 'park-ai-monitor-v1';
  let session = null; // { uid, idToken, refreshToken, exp }
  try { const s = JSON.parse(localStorage.getItem(SESSION_KEY)); if (s && typeof s.uid === 'string' && typeof s.refreshToken === 'string') session = s; } catch (e) {}
  const keep = s => { session = s; try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch (e) {} };
  const until = seconds => Date.now() + (Number(seconds) || 3600) * 1000;
  // Firebase's own sign-in service. It throttles repeated wrong passwords itself.
  async function signIn(email, password) {
    const res = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(key),
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) Sync.signal('signin');
    if (!res.ok) throw Error(/TOO_MANY_ATTEMPTS/.test(j?.error?.message || '') ? 'Too many tries. Wait a few minutes.' : 'That email and password were not accepted.');
    keep({ uid: j.localId, idToken: j.idToken, refreshToken: j.refreshToken, exp: until(j.expiresIn) });
    // Signed in is not enough: the account must be on the monitor list, which only the project owner can edit.
    const listed = await fetch(base + '/v1/monitors/' + encodeURIComponent(j.localId) + '.json?auth=' + encodeURIComponent(j.idToken)).then(r => r.ok ? r.json() : false).catch(() => false);
    if (listed !== true) { keep(null); throw Error('That account is not on the monitor list.'); }
  }
  // A token lasts an hour; get a new one a minute before it runs out. If that is refused, the monitor signs in again.
  async function token() {
    if (!session) return '';
    if (Date.now() < session.exp - 60e3) return session.idToken;
    const res = await fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(key),
      { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(session.refreshToken) });
    if (res.status === 400 || res.status === 401 || res.status === 403) { keep(null); return ''; }
    if (!res.ok) throw Error('Sharing failed (' + res.status + ')');
    const j = await res.json();
    keep({ uid: session.uid, idToken: j.id_token, refreshToken: j.refresh_token || session.refreshToken, exp: until(j.expires_in) });
    return session.idToken;
  }

  async function call(path, method, value, signed) {
    const t = signed && auth ? await token() : '';
    const res = await fetch(base + path + (t ? '?auth=' + encodeURIComponent(t) : ''), value === undefined ? { method } : { method, body: JSON.stringify(value) });
    // 400, 401 and 403 mean the database looked at this entry and said no. Sending it again will not change that.
    if (!res.ok) throw Object.assign(Error('Sharing failed (' + res.status + ')'), { refused: [400, 401, 403].includes(res.status) });
    return res.json();
  }
  const list = obj => obj && typeof obj === 'object' ? Object.values(obj) : [];

  // ---- Reading, cheaply. With thousands of phones open, what each one downloads every 15 seconds is the cost. ----
  // 1. Every check reads only /v1/stamp: one number. If it has not moved, nothing else is downloaded.
  // 2. When it has moved, the phone fetches the counts (one record per bay) and the newest 100 reports. A report
  //    lasts at most 10 minutes, so older ones are never needed.
  // 3. Every 5 minutes it fetches those anyway, in case a change was made without moving the stamp.
  // 4. Past counts ("typical at this hour") change slowly: they are fetched once per visit, and again on a new day.
  // If the database's rules do not have the stamp yet, the read is refused and every check downloads as before.
  // Each part of the answer is null when it was not fetched: the page keeps what it already has.
  const SAFETY = 5 * 60e3, seen = { stamp: undefined, at: 0, day: '' };
  async function pull() {
    const t = Date.now(), day = new Date(t).toISOString().slice(0, 10), out = { counts: null, reports: null, history: null };
    const res = await fetch(base + '/v1/stamp.json');
    let moved = true;
    if (res.ok) { const stamp = await res.json(); moved = stamp !== seen.stamp; seen.stamp = stamp; }
    else if (res.status >= 500) throw Error('Sharing failed (' + res.status + ')');
    if (moved || t - seen.at > SAFETY) {
      const [counts, reports] = await Promise.all([call('/v1/counts.json', 'GET'), call('/v1/reports.json?orderBy=%22%24key%22&limitToLast=100', 'GET')]);
      out.counts = counts && typeof counts === 'object' ? counts : {}; out.reports = list(reports); seen.at = t;
    }
    if (seen.day !== day) { out.history = list(await call('/v1/history.json?orderBy=%22%24key%22&limitToLast=2000', 'GET')); seen.day = day; }
    return out;
  }
  // After this phone changes something, move the stamp so every other phone fetches on its next check. The database
  // writes its own clock as the value. A refusal (rules without the stamp) is harmless: phones fall back to step 3.
  async function touch(result) {
    seen.at = 0; // and this phone fetches on its own next check
    try { await fetch(base + '/v1/stamp.json', { method: 'PUT', body: JSON.stringify({ '.sv': 'timestamp' }) }); } catch (e) {}
    return result;
  }
  return {
    on, available, auth,
    signIn, signOut: () => keep(null), signedIn: () => !!session, uid: () => session ? session.uid : '',
    saveCount: (zone, record) => call('/v1/counts/' + encodeURIComponent(zone) + '.json', 'PUT', record, true).then(touch),
    addReport: report => call('/v1/reports.json', 'POST', report).then(touch),
    // A failure seen on this phone: a public tally mark (time and kind) the monitor counts, and the message,
    // which is write-only. Never awaited and never retried: reporting a failure must not cause another.
    signal(kind, msg) {
      if (!available) return;
      const t = Date.now(), post = (path, value) => fetch(base + path, { method: 'POST', body: JSON.stringify(value) }).catch(() => {});
      post('/v1/signals.json', { t, kind }); if (msg) post('/v1/errors.json', { t, kind, msg: String(msg).slice(0, 300) });
    },
    // With sign-in on, each history entry says which monitor account made it: the audit trail.
    addHistory: entry => call('/v1/history.json', 'POST', auth && session ? { ...entry, by: session.uid } : entry, true),
    pull,
  };
})();
if (typeof module !== 'undefined') module.exports = Sync;
