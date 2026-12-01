// A stand-in for the shared database, for tests: the same calls the page makes (GET, PUT, POST on paths ending in
// .json), kept in memory. It writes its own clock for { ".sv": "timestamp" }, as the real one does, and keeps a log of
// every request so a test can count what a phone downloaded. `noStamp: true` refuses the stamp, like rules without it.
function fakeDatabase({ noStamp = false } = {}) {
  const db = { data: {}, offline: false, n: 0, clock: 1, log: [] };
  db.fetch = async (url, { method = 'GET', body } = {}) => {
    if (db.offline) throw Error('network down');
    const parts = new URL(url).pathname.replace(/\.json$/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const reply = (status, out) => { const text = JSON.stringify(out ?? null); db.log.push({ method, path: parts.join('/'), status, bytes: text.length }); return { ok: status === 200, status, json: async () => JSON.parse(text) }; };
    if (noStamp && parts.join('/') === 'v1/stamp') return reply(401, { error: 'Permission denied' });
    let node = db.data;
    for (const p of parts.slice(0, -1)) node = node[p] ??= {};
    const last = parts.at(-1);
    let out;
    if (method === 'GET') out = node[last] ?? null;
    else if (method === 'PUT') { const v = JSON.parse(body); out = node[last] = v && v['.sv'] === 'timestamp' ? ++db.clock : v; }
    else if (method === 'POST') { const key = 'k' + String(++db.n).padStart(6, '0'); (node[last] ??= {})[key] = JSON.parse(body); out = { name: key }; }
    return reply(200, out);
  };
  return db;
}
module.exports = { fakeDatabase };
