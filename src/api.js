// Risk Bridge: serverski deo. Čuva izmene iz CMS-a, tekstove bloga, zahteve sa forme i broji posete.
// Baza je Cloudflare D1, vezana pod imenom DB. Tabele se prave same pri prvom pozivu.

const TABELE = [
  `CREATE TABLE IF NOT EXISTS podesavanja (k TEXT PRIMARY KEY, v TEXT)`,
  `CREATE TABLE IF NOT EXISTS sesije (t TEXT PRIMARY KEY, do INTEGER)`,
  `CREATE TABLE IF NOT EXISTS pokusaji (h TEXT, kad INTEGER)`,
  `CREATE TABLE IF NOT EXISTS izmene (k TEXT PRIMARY KEY, v TEXT)`,
  `CREATE TABLE IF NOT EXISTS dogadjaji (dan TEXT, tip TEXT, strana TEXT, n INTEGER, PRIMARY KEY (dan, tip, strana))`,
  `CREATE TABLE IF NOT EXISTS posetioci (dan TEXT, h TEXT, PRIMARY KEY (dan, h))`,
  `CREATE TABLE IF NOT EXISTS tekstovi (id INTEGER PRIMARY KEY AUTOINCREMENT, adresa TEXT UNIQUE, naslov TEXT, kat TEXT, datum TEXT, telo TEXT, slika TEXT, alt TEXT, seo_n TEXT, seo_o TEXT, stanje TEXT, citanja INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS zahtevi (id INTEGER PRIMARY KEY AUTOINCREMENT, kad TEXT, mb TEXT, email TEXT, telefon TEXT, vrsta TEXT, poruka TEXT, sa_strane TEXT, uradjen INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS prilozi (id INTEGER PRIMARY KEY AUTOINCREMENT, zahtev INTEGER, ime TEXT, vrsta TEXT, sadrzaj BLOB)`,
];
let spremno = false;
const OTISAK_ALATA = '8ab449ce597ec678ad7d6ffc463f48fa5ad03ada91c6faa1955d4ce1331a1740';
const STRANE = ['pocetna', 'potrazivanja', 'osiguranja', 'steta', 'imovina', 'masine', 'kasko', 'ao', 'prevoz', 'nezgoda', 'zdravstveno', 'odgovornost', 'blog', 'clanak', 'zahtev'];
const ROBOT = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python|facebookexternalhit/i;

const json = (o, status = 200, zaglavlja = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...zaglavlja } });
const greska = (poruka, status = 400) => json({ greska: poruka }, status);
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const nasumicno = (n = 24) => hex(crypto.getRandomValues(new Uint8Array(n)));
const danas = (pomak = 0) => new Date(Date.now() - pomak * 864e5).toISOString().slice(0, 10);
const tekst = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

async function lozinkaHes(lozinka, so) {
  const kljuc = await crypto.subtle.importKey('raw', new TextEncoder().encode(lozinka), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(so), iterations: 20000 }, kljuc, 256));
}
async function pod(db, k) { const r = await db.prepare('SELECT v FROM podesavanja WHERE k = ?').bind(k).first(); return r ? r.v : null; }
async function tajna(db) {
  let t = await pod(db, 'tajna');
  if (!t) { t = nasumicno(); await db.prepare('INSERT OR IGNORE INTO podesavanja (k, v) VALUES (?, ?)').bind('tajna', t).run(); t = await pod(db, 'tajna'); }
  return t;
}
function kolacic(zahtev) { const m = /(?:^|;\s*)rb=([0-9a-f]{48})/.exec(zahtev.headers.get('cookie') || ''); return m ? m[1] : null; }
async function prijavljen(db, zahtev) {
  const t = kolacic(zahtev); if (!t) return false;
  const r = await db.prepare('SELECT do FROM sesije WHERE t = ?').bind(await sha(t)).first();
  return !!r && r.do > Date.now();
}
async function novaSesija(db) {
  const t = nasumicno();
  await db.prepare('INSERT INTO sesije (t, do) VALUES (?, ?)').bind(await sha(t), Date.now() + 14 * 864e5).run();
  return { 'set-cookie': `rb=${t}; Path=/; Max-Age=${14 * 86400}; HttpOnly; Secure; SameSite=Strict` };
}
// čisti HTML teksta bloga: bez skripti, okvira i obrađivača događaja
function cistHtml(h) {
  return String(h || '').slice(0, 400000)
    .replace(/<\s*(script|style|iframe|object|embed|form|link|meta)[\s\S]*?(<\s*\/\s*\1\s*>|$)/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["']?)\s*javascript:[^"'>\s]*/gi, '$1=$2#');
}
const adresaOd = (s) => tekst(s, 80).toLowerCase().replace(/[čć]/g, 'c').replace(/š/g, 's').replace(/ž/g, 'z').replace(/đ/g, 'dj').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const nula = (db) => db.batch([db.prepare('DELETE FROM dogadjaji'), db.prepare('DELETE FROM posetioci'), db.prepare('UPDATE tekstovi SET citanja = 0')]);

export async function onRequest({ request, env, params }) {
  const db = env.DB;
  if (!db) return greska('Baza nije povezana. U Cloudflare-u dodajte D1 vezu pod imenom DB.', 503);
  if (!spremno) {
    await db.batch(TABELE.map((s) => db.prepare(s)));
    // jednokratno vraćanje brojača na nulu, na zahtev vlasnika 31.12.2026.
    const prvi = await db.prepare(`INSERT OR IGNORE INTO podesavanja (k, v) VALUES ('nula-2026-12-31', '1')`).run();
    if (prvi.meta.changes === 1) await nula(db);
    spremno = true;
  }
  const put = (params.p || []).join('/'), m = request.method, url = new URL(request.url);
  if (m !== 'GET') {
    const izvor = request.headers.get('origin');
    if (izvor && izvor !== url.origin) return greska('Nedozvoljen izvor.', 403);
  }
  let telo = {};
  if (m === 'POST' && put !== 'zahtev') { try { telo = await request.json(); } catch (e) { return greska('Neispravan zahtev.'); } }
  const ip = request.headers.get('cf-connecting-ip') || '', ua = request.headers.get('user-agent') || '';

  // ---------- javno ----------
  if (put === 'sadrzaj' && m === 'GET') {
    const iz = await db.prepare('SELECT k, v FROM izmene').all();
    const tx = await db.prepare(`SELECT adresa, naslov, kat, datum, slika, alt, seo_o FROM tekstovi WHERE stanje = 'objavljen' ORDER BY datum DESC, id DESC`).all();
    return json({ izmene: Object.fromEntries(iz.results.map((r) => [r.k, r.v])), tekstovi: tx.results });
  }
  if (put === 'tekst' && m === 'GET') {
    const r = await db.prepare(`SELECT adresa, naslov, kat, datum, telo, slika, alt, seo_n, seo_o FROM tekstovi WHERE adresa = ? AND stanje = 'objavljen'`).bind(url.searchParams.get('a') || '').first();
    if (!r) return greska('Tekst nije pronađen.', 404);
    if (!ROBOT.test(ua)) await db.prepare('UPDATE tekstovi SET citanja = citanja + 1 WHERE adresa = ?').bind(r.adresa).run();
    return json(r);
  }
  if (put === 'b' && m === 'POST') { // brojanje: p = otvorena strana, k = probao kalkulator
    const tip = telo.t === 'k' ? 'k' : 'p', strana = String(telo.s || '');
    if (STRANE.indexOf(strana) < 0 || ROBOT.test(ua)) return json({ ok: true });
    const dan = danas(), h = (await sha(ip + '|' + ua + '|' + await tajna(db))).slice(0, 24);
    await db.batch([
      db.prepare('INSERT INTO dogadjaji (dan, tip, strana, n) VALUES (?, ?, ?, 1) ON CONFLICT (dan, tip, strana) DO UPDATE SET n = n + 1').bind(dan, tip, strana),
      db.prepare('INSERT OR IGNORE INTO posetioci (dan, h) VALUES (?, ?)').bind(dan, h),
    ]);
    return json({ ok: true });
  }
  if (put === 'zahtev' && m === 'POST') {
    let f; try { f = await request.formData(); } catch (e) { return greska('Neispravan zahtev.'); }
    const mb = tekst(f.get('mb'), 8), email = tekst(f.get('email'), 150), telefon = tekst(f.get('telefon'), 30);
    if (!/^\d{8}$/.test(mb)) return greska('Matični broj ima tačno 8 cifara.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return greska('Upišite ispravnu adresu e-pošte.');
    if (telefon.replace(/\D/g, '').length < 6) return greska('Upišite broj telefona.');
    if (f.get('saglasnost') !== '1') return greska('Potrebna je vaša saglasnost da vas kontaktiramo.');
    const h = (await sha(ip + '|' + await tajna(db))).slice(0, 24), sat = Date.now() - 36e5;
    const br = await db.prepare(`SELECT COUNT(*) AS n FROM pokusaji WHERE h = ? AND kad > ?`).bind('z' + h, sat).first();
    if (br.n >= 5) return greska('Previše zahteva za kratko vreme. Pokušajte ponovo za sat vremena.', 429);
    await db.prepare('INSERT INTO pokusaji (h, kad) VALUES (?, ?)').bind('z' + h, Date.now()).run();
    let sa = tekst(f.get('sa_strane'), 20); if (STRANE.indexOf(sa) < 0) sa = 'pocetna';
    const r = await db.prepare('INSERT INTO zahtevi (kad, mb, email, telefon, vrsta, poruka, sa_strane) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(new Date().toISOString(), mb, email, telefon, tekst(f.get('vrsta'), 30), tekst(f.get('poruka'), 1000), sa).run();
    const id = r.meta.last_row_id; let preskoceno = 0, n = 0;
    for (const d of f.getAll('dok')) {
      if (!d || typeof d === 'string' || !d.size) continue;
      if (d.size > 1500000 || n >= 3) { preskoceno++; continue; }
      await db.prepare('INSERT INTO prilozi (zahtev, ime, vrsta, sadrzaj) VALUES (?, ?, ?, ?)').bind(id, tekst(d.name, 120), tekst(d.type, 80), await d.arrayBuffer()).run(); n++;
    }
    await db.prepare(`INSERT INTO dogadjaji (dan, tip, strana, n) VALUES (?, 'z', ?, 1) ON CONFLICT (dan, tip, strana) DO UPDATE SET n = n + 1`).bind(danas(), sa).run();
    return json({ ok: true, preskoceno });
  }

  // ---------- veza sa internim alatom ----------
  // Alat povlači nove zahteve sa ključem koji se ne čuva ovde: u kodu je samo njegov otisak, iz koga se ključ ne može dobiti.
  if (put === 'izvoz' && m === 'GET') {
    const k = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('authorization') || '');
    if (!k || (await sha(k[1])) !== OTISAK_ALATA) return greska('Nepoznata adresa.', 404);
    const posle = Math.max(0, parseInt(url.searchParams.get('posle'), 10) || 0);
    const z = await db.prepare('SELECT id, kad, mb, email, telefon, vrsta, poruka, sa_strane FROM zahtevi WHERE id > ? ORDER BY id LIMIT 40').bind(posle).all();
    const p = await db.prepare('SELECT zahtev, ime FROM prilozi WHERE zahtev > ? ORDER BY id').bind(posle).all();
    return json({ zahtevi: z.results.map((r) => ({ ...r, dokumenti: p.results.filter((x) => x.zahtev === r.id).map((x) => x.ime) })) });
  }

  // ---------- prijava ----------
  if (put === 'ja' && m === 'GET') return json({ postavljeno: !!(await pod(db, 'lozinka')), prijavljen: await prijavljen(db, request) });
  if ((put === 'postavi' || put === 'prijava') && m === 'POST') {
    const h = (await sha(ip + '|' + await tajna(db))).slice(0, 24), sat = Date.now() - 36e5;
    const br = await db.prepare('SELECT COUNT(*) AS n FROM pokusaji WHERE h = ? AND kad > ?').bind('p' + h, sat).first();
    if (br.n >= 8) return greska('Previše pokušaja. Pokušajte ponovo za sat vremena.', 429);
    const lozinka = String(telo.lozinka || ''), stara = await pod(db, 'lozinka');
    if (put === 'postavi') {
      if (stara) return greska('Lozinka je već postavljena.', 403);
      if (lozinka.length < 10) return greska('Lozinka mora imati najmanje 10 znakova.');
      const so = nasumicno(12);
      await db.prepare('INSERT INTO podesavanja (k, v) VALUES (?, ?)').bind('lozinka', so + ':' + await lozinkaHes(lozinka, so)).run();
      return json({ ok: true }, 200, await novaSesija(db));
    }
    const [so, hes] = (stara || ':').split(':');
    if (!stara || (await lozinkaHes(lozinka, so)) !== hes) {
      await db.prepare('INSERT INTO pokusaji (h, kad) VALUES (?, ?)').bind('p' + h, Date.now()).run();
      return greska('Pogrešna lozinka.', 401);
    }
    await db.prepare('DELETE FROM sesije WHERE do < ?').bind(Date.now()).run();
    return json({ ok: true }, 200, await novaSesija(db));
  }
  if (put === 'odjava' && m === 'POST') {
    const t = kolacic(request); if (t) await db.prepare('DELETE FROM sesije WHERE t = ?').bind(await sha(t)).run();
    return json({ ok: true }, 200, { 'set-cookie': 'rb=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict' });
  }

  // ---------- samo za prijavljene ----------
  if (!(await prijavljen(db, request))) return greska('Prijavite se.', 401);

  if (put === 'sadrzaj' && m === 'POST') {
    const upiti = [];
    for (const [k, v] of Object.entries(telo.izmene || {}).slice(0, 2000)) {
      if (typeof k !== 'string' || k.length > 200) continue;
      upiti.push(v == null ? db.prepare('DELETE FROM izmene WHERE k = ?').bind(k)
        : db.prepare('INSERT INTO izmene (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v').bind(k, String(v).slice(0, 20000)));
    }
    if (upiti.length) await db.batch(upiti);
    return json({ ok: true, sacuvano: upiti.length });
  }
  if (put === 'statistika' && m === 'POST') { if (telo.nula !== true) return greska('Neispravan zahtev.'); await nula(db); return json({ ok: true }); }
  if (put === 'statistika' && m === 'GET') {
    const d8 = /^\d{4}-\d\d-\d\d$/;
    let od = url.searchParams.get('od'), kraj = url.searchParams.get('do');
    if (!d8.test(od || '')) od = danas(29);
    if (!d8.test(kraj || '')) kraj = danas();
    if (od > kraj) [od, kraj] = [kraj, od];
    await db.batch([db.prepare('DELETE FROM posetioci WHERE dan < ?').bind(danas(400)), db.prepare('DELETE FROM pokusaji WHERE kad < ?').bind(Date.now() - 864e5)]);
    const d = await db.prepare('SELECT tip, strana, SUM(n) AS n FROM dogadjaji WHERE dan >= ? AND dan <= ? GROUP BY tip, strana').bind(od, kraj).all();
    const p = await db.prepare('SELECT COUNT(DISTINCT h) AS n FROM posetioci WHERE dan >= ? AND dan <= ?').bind(od, kraj).first();
    return json({ od, do: kraj, posetioci: p.n, dogadjaji: d.results });
  }
  if (put === 'tekstovi' && m === 'GET') {
    if (url.searchParams.get('id')) return json(await db.prepare('SELECT * FROM tekstovi WHERE id = ?').bind(+url.searchParams.get('id')).first() || {});
    return json((await db.prepare('SELECT id, adresa, naslov, kat, datum, stanje, citanja FROM tekstovi ORDER BY datum DESC, id DESC').all()).results);
  }
  if (put === 'tekstovi' && m === 'POST') {
    if (telo.obrisi) { await db.prepare('DELETE FROM tekstovi WHERE id = ?').bind(+telo.obrisi).run(); return json({ ok: true }); }
    const naslov = tekst(telo.naslov, 120); if (!naslov) return greska('Upišite naslov teksta.');
    const adresa = adresaOd(telo.adresa || naslov); if (!adresa) return greska('Upišite adresu teksta.');
    const slika = String(telo.slika || ''); if (slika && (!/^data:image\/(jpeg|png|webp);base64,/.test(slika) || slika.length > 600000)) return greska('Slika je prevelika ili nije u dobrom obliku.');
    const v = [adresa, naslov, tekst(telo.kat, 40), /^\d{4}-\d\d-\d\d$/.test(telo.datum) ? telo.datum : danas(), cistHtml(telo.telo), slika, tekst(telo.alt, 140), tekst(telo.seo_n, 90), tekst(telo.seo_o, 220), telo.stanje === 'objavljen' ? 'objavljen' : 'nacrt'];
    const zauzeto = await db.prepare('SELECT id FROM tekstovi WHERE adresa = ? AND id != ?').bind(adresa, +telo.id || 0).first();
    if (zauzeto) return greska('Već postoji tekst sa ovom adresom. Promenite adresu.');
    if (+telo.id) { await db.prepare('UPDATE tekstovi SET adresa=?, naslov=?, kat=?, datum=?, telo=?, slika=?, alt=?, seo_n=?, seo_o=?, stanje=? WHERE id=?').bind(...v, +telo.id).run(); return json({ ok: true, id: +telo.id, adresa }); }
    const r = await db.prepare('INSERT INTO tekstovi (adresa, naslov, kat, datum, telo, slika, alt, seo_n, seo_o, stanje) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(...v).run();
    return json({ ok: true, id: r.meta.last_row_id, adresa });
  }
  if (put === 'zahtevi' && m === 'GET') {
    const z = await db.prepare('SELECT * FROM zahtevi ORDER BY id DESC LIMIT 300').all();
    const p = await db.prepare('SELECT id, zahtev, ime FROM prilozi ORDER BY id').all();
    return json({ zahtevi: z.results, prilozi: p.results });
  }
  if (put === 'zahtevi' && m === 'POST') {
    if (telo.obrisi) { await db.batch([db.prepare('DELETE FROM prilozi WHERE zahtev = ?').bind(+telo.obrisi), db.prepare('DELETE FROM zahtevi WHERE id = ?').bind(+telo.obrisi)]); return json({ ok: true }); }
    await db.prepare('UPDATE zahtevi SET uradjen = ? WHERE id = ?').bind(telo.uradjen ? 1 : 0, +telo.id).run(); return json({ ok: true });
  }
  if (put === 'prilog' && m === 'GET') {
    const r = await db.prepare('SELECT ime, vrsta, sadrzaj FROM prilozi WHERE id = ?').bind(+url.searchParams.get('id')).first();
    if (!r) return greska('Dokument nije pronađen.', 404);
    return new Response(new Uint8Array(r.sadrzaj), { headers: { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(r.ime || 'dokument')}`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  }
  return greska('Nepoznata adresa.', 404);
}
