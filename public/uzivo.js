/* Risk Bridge, živi sajt: veza strane sa serverom (izmene iz CMS-a, blog, forma, merenje poseta). */
(function () {
  var g = function (id) { return document.getElementById(id); };
  var api = function (put, telo) {
    var o = { credentials: 'same-origin' };
    if (telo instanceof FormData) { o.method = 'POST'; o.body = telo; }
    else if (telo) { o.method = 'POST'; o.headers = { 'content-type': 'application/json' }; o.body = JSON.stringify(telo); }
    return fetch('/api/' + put, o).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.greska || 'Greška na serveru.'); return j; }); });
  };
  var el = function (oznaka, svojstva, deca) {
    var e = document.createElement(oznaka), k;
    for (k in svojstva || {}) { if (k === 'text') e.textContent = svojstva[k]; else if (k in e) e[k] = svojstva[k]; else e.setAttribute(k, svojstva[k]); }
    (deca || []).forEach(function (d) { if (d) e.appendChild(typeof d === 'string' ? document.createTextNode(d) : d); });
    return e;
  };
  var MESECI = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'];
  var datum = function (d) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ''); return m ? +m[3] + '. ' + MESECI[+m[2] - 1] + ' ' + m[1] + '.' : ''; };
  var IMENA = { pocetna: 'Početna', potrazivanja: 'Osiguranje potraživanja', osiguranja: 'Ostala osiguranja, pregled', imovina: 'Imovina', masine: 'Mašine i oprema', kasko: 'Kasko', ao: 'Autoodgovornost', prevoz: 'Prevoz robe', nezgoda: 'Nezgoda zaposlenih', zdravstveno: 'Dobrovoljno zdravstveno', odgovornost: 'Odgovornost iz delatnosti', steta: 'Postupak u slučaju štete', blog: 'Blog', zahtev: 'Forma za procenu' };
  var KALK = ['pocetna', 'potrazivanja', 'kasko', 'imovina', 'ao', 'odgovornost', 'prevoz', 'nezgoda', 'masine', 'zdravstveno'];
  var admin = function () { try { return localStorage.getItem('rb-admin') === '1'; } catch (e) { return false; } };
  var poruka = function (t, veza) {
    var p = g('u-poruka'); p.hidden = false; p.textContent = t;
    if (veza) { p.appendChild(document.createTextNode(' ')); p.appendChild(el('a', { href: veza, text: 'Pogledajte ga.' })); }
    p.scrollIntoView({ block: 'center' });
  };

  // ---------- izmene tekstova ----------
  var cvorovi = {}, polja = {}, naCekanju = {}, izmene = {};
  var hes = function (s) { var h = 5381, i; for (i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
  var cist = function (s) { return s.replace(/\s+/g, ' ').trim(); };
  function obelezi(zona, koren, osim) {
    var w = document.createTreeWalker(koren, NodeFilter.SHOW_TEXT), c, broj = {};
    while ((c = w.nextNode())) {
      if (window.RBpreskoci(c) || (osim && c.parentElement.closest(osim))) continue;
      var o = cist(c.nodeValue), h = hes(o); broj[h] = (broj[h] || 0) + 1;
      c.__o = c.nodeValue; c.__k = zona + '|' + h + '|' + broj[h]; cvorovi[c.__k] = c;
    }
    koren.querySelectorAll('.kalk-unos input, input[data-ime]').forEach(function (u) {
      if (u.type === 'checkbox' || !(u.id || u.dataset.ime)) return;
      u.__o = u.value; u.__k = zona + '|@' + (u.id || u.dataset.ime); polja[u.__k] = u;
    });
  }
  function primeni(mapa) {
    var k, c, v;
    for (k in cvorovi) {
      c = cvorovi[k]; v = mapa[k];
      v = v == null ? c.__o : /^\s*/.exec(c.__o)[0] + v + /\s*$/.exec(c.__o)[0];
      if (c.nodeValue !== v) c.nodeValue = v;
    }
    for (k in polja) {
      c = polja[k]; v = mapa[k] == null ? c.__o : mapa[k];
      if (c.value !== v) { c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); }
    }
  }

  // ---------- merenje ----------
  var stranaSada = function () {
    var h = location.hash.replace('#', '') || 'pocetna';
    if (h.indexOf('clanak') === 0) return 'clanak';
    return IMENA[h] ? h : h === 'cms' ? 'cms' : 'pocetna';
  };
  var javi = function (t, s) {
    if (admin() || s === 'cms') return;
    try { fetch('/api/b', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ t: t, s: s }), keepalive: true }); } catch (e) {}
  };
  document.addEventListener('input', function (e) {
    if (!e.isTrusted) return;
    var f = e.target.closest && e.target.closest('figure.kalk, figure.racun'), m = f && f.closest('main[data-view]');
    if (!m) return;
    var s = m.dataset.view;
    try { if (sessionStorage.getItem('rb-k-' + s)) return; sessionStorage.setItem('rb-k-' + s, '1'); sessionStorage.setItem('rb-k', s); } catch (x) {}
    javi('k', s);
  }, true);

  // ---------- blog, javni deo ----------
  var clanakUzorak = null, naslovSajta = document.title;
  function kartica(t, glavna) {
    var slika = el('span', { className: 'blog-slika' });
    if (t.slika) slika.appendChild(el('img', { src: t.slika, alt: t.alt || '', loading: 'lazy' })); else slika.dataset.ikona = 'imovina';
    return el('a', { className: 'blog-kartica' + (glavna ? ' glavna' : ''), href: '#clanak/' + t.adresa }, [slika,
      el('span', { className: 'blog-telo' }, [
        el('span', { className: 'blog-meta' }, [el('b', { text: t.kat || 'Blog' }), el('time', { dateTime: t.datum, text: datum(t.datum) })]),
        el('strong', { text: t.naslov }), el('span', { className: 'blog-izvod', text: t.seo_o || '' }), el('span', { className: 'blog-dalje', text: 'Pročitajte tekst' })])]);
  }
  function blog(tekstovi) {
    var m = document.querySelector('main[data-view="blog"]'), s = m.querySelector('.blog-spisak'), n = m.querySelector('.blog-napomena');
    if (n) n.remove();
    document.querySelectorAll('.blog-jos').forEach(function (x) { x.remove(); });
    if (tekstovi.length) s.replaceChildren.apply(s, tekstovi.map(function (t, i) { return kartica(t, i === 0); }));
    else s.querySelectorAll('.blog-kartica.primer').forEach(function (x) { x.remove(); });
  }
  function clanak() {
    var m = document.querySelector('main[data-view="clanak"] article'), h = location.hash.replace('#', '');
    if (clanakUzorak == null) clanakUzorak = m.innerHTML;
    if (h.indexOf('clanak/') !== 0) { if (h === 'clanak') { m.innerHTML = clanakUzorak; document.title = naslovSajta; } return; }
    api('tekst?a=' + encodeURIComponent(h.slice(7))).then(function (t) {
      var reci = (t.telo || '').replace(/<[^>]+>/g, ' ').split(/\s+/).length, telo = el('div', { className: 'clanak-telo' });
      telo.innerHTML = t.telo || '';
      m.replaceChildren(
        el('header', { className: 'clanak-glava' }, [
          el('nav', { className: 'mrvice', 'aria-label': 'Putanja' }, [el('a', { href: '#pocetna', text: 'Početna' }), el('a', { href: '#blog', text: 'Blog' }), el('span', { text: t.kat || 'Tekst' })]),
          el('h1', { text: t.naslov }),
          el('p', { className: 'blog-meta' }, [el('b', { text: t.kat || 'Blog' }), el('time', { dateTime: t.datum, text: datum(t.datum) }), el('span', { text: Math.max(1, Math.round(reci / 200)) + ' min čitanja' })])]),
        t.slika ? el('figure', { className: 'clanak-slika' }, [el('img', { src: t.slika, alt: t.alt || '' })]) : null || document.createTextNode(''),
        telo);
      document.title = (t.seo_n || t.naslov) + ' | Risk Bridge';
      var opis = document.querySelector('meta[name="description"]'); if (opis && t.seo_o) opis.content = t.seo_o;
    }).catch(function () { m.replaceChildren(el('header', { className: 'clanak-glava' }, [el('h1', { text: 'Tekst nije pronađen' }), el('p', {}, [el('a', { href: '#blog', text: 'Nazad na blog' })])])); });
  }

  // ---------- CMS ----------
  var ulaz = null, tekstId = null, slikaSada = '';
  function cmsVidljiv(da) {
    document.querySelectorAll('main[data-view="cms"] > .cms-vrh, main[data-view="cms"] > .cms-okvir').forEach(function (x) { x.style.display = da ? '' : 'none'; });
    if (ulaz) ulaz.hidden = da;
  }
  function cmsUlaz() {
    if (stranaSada() !== 'cms') return;
    cmsVidljiv(false);
    api('ja').then(function (ja) {
      if (ja.prijavljen) { try { localStorage.setItem('rb-admin', '1'); } catch (e) {} cmsVidljiv(true); RB.cms.otvori('posecenost'); return; }
      try { localStorage.removeItem('rb-admin'); } catch (e) {}
      var prvi = !ja.postavljeno, l1 = el('input', { type: 'password', required: true, minLength: prvi ? 10 : 1, autocomplete: prvi ? 'new-password' : 'current-password' }),
        l2 = el('input', { type: 'password', required: true, autocomplete: 'new-password' }), gr = el('p', { className: 'cms-greska', hidden: true });
      var f = el('form', { className: 'cms-ulaz-forma' }, [
        el('label', { className: 'polje' }, [el('span', { text: prvi ? 'Nova lozinka, najmanje 10 znakova' : 'Lozinka' }), l1]),
        prvi ? el('label', { className: 'polje' }, [el('span', { text: 'Ponovite lozinku' }), l2]) : null,
        el('button', { className: 'dugme glavno', text: prvi ? 'Postavite lozinku' : 'Prijavite se' }), gr]);
      f.addEventListener('submit', function (e) {
        e.preventDefault(); gr.hidden = true;
        if (prvi && l1.value !== l2.value) { gr.hidden = false; gr.textContent = 'Lozinke se ne poklapaju.'; return; }
        api(prvi ? 'postavi' : 'prijava', { lozinka: l1.value }).then(cmsUlaz).catch(function (x) { gr.hidden = false; gr.textContent = x.message; });
      });
      var novi = el('section', { className: 'tekst cms-ulaz' }, [el('h1', { text: 'CMS' }),
        el('p', { className: 'uvod', text: prvi ? 'Prvi ulazak. Izaberite lozinku kojom ćete ubuduće ulaziti u CMS.' : 'Prijavite se da biste menjali sajt i videli posećenost.' }), f]);
      if (ulaz) ulaz.replaceWith(novi); else document.querySelector('main[data-view="cms"]').prepend(novi);
      ulaz = novi;
    }).catch(function (x) {
      var novi = el('section', { className: 'tekst cms-ulaz' }, [el('h1', { text: 'CMS' }), el('p', { className: 'uvod', text: x.message })]);
      if (ulaz) ulaz.replaceWith(novi); else document.querySelector('main[data-view="cms"]').prepend(novi);
      ulaz = novi;
    });
  }
  function umanji(izvor, sirina, uradi) { // slika se smanjuje u pregledaču pre slanja
    var s = new Image();
    s.onload = function () {
      var k = Math.min(1, sirina / s.naturalWidth), p = document.createElement('canvas');
      p.width = Math.round(s.naturalWidth * k); p.height = Math.round(s.naturalHeight * k);
      p.getContext('2d').drawImage(s, 0, 0, p.width, p.height); uradi(p.toDataURL('image/jpeg', 0.8));
    };
    s.onerror = function () { uradi(''); };
    s.src = izvor;
  }
  function tekstoviSpisak() {
    var tb = document.querySelector('[data-panel="blog-spisak"] tbody'); if (!tb) return;
    api('tekstovi').then(function (lista) {
      tb.replaceChildren.apply(tb, lista.length ? lista.map(function (t) {
        var izmeni = el('button', { type: 'button', className: 'cms-malo', text: 'Izmenite' }), obrisi = el('button', { type: 'button', className: 'cms-malo', text: 'Obrišite' });
        izmeni.addEventListener('click', function () { tekstOtvori(t.id); });
        obrisi.addEventListener('click', function () { if (confirm('Obrisati tekst "' + t.naslov + '"? Ovo se ne može vratiti.')) api('tekstovi', { obrisi: t.id }).then(tekstoviSpisak).then(osvezi); });
        return el('tr', {}, [el('td', {}, [t.naslov, el('br'), izmeni, ' ', obrisi]), el('td', { text: t.kat || '' }), el('td', { text: datum(t.datum) }),
          el('td', {}, [el('span', { className: 'cms-stanje' + (t.stanje === 'objavljen' ? ' ok' : ''), text: t.stanje === 'objavljen' ? 'Objavljen' : 'Nacrt' })]), el('td', { text: String(t.citanja || 0) })]);
      }) : [el('tr', {}, [el('td', { colSpan: 5, text: 'Još nema tekstova. Kliknite na "Novi tekst" u meniju.' })])]);
    });
  }
  function tekstPolja(t) {
    tekstId = t.id || null; slikaSada = t.slika || '';
    g('u-naslov').value = t.naslov || ''; g('u-adresa').value = t.adresa || ''; g('u-alt').value = t.alt || ''; g('u-tekst').innerHTML = t.telo || '';
    g('u-datum').value = t.datum || new Date().toISOString().slice(0, 10); g('u-seo-n').value = t.seo_n || ''; g('u-seo-o').value = t.seo_o || ''; g('u-slika').value = '';
    if (t.kat) g('u-kat').value = t.kat;
    var p = g('u-slika-prikaz'); if (p) { p.hidden = !slikaSada; if (slikaSada) p.src = slikaSada; }
    ['u-naslov', 'u-seo-n', 'u-seo-o', 'u-tekst'].forEach(function (id) { g(id).dispatchEvent(new Event('input', { bubbles: true })); });
  }
  function tekstOtvori(id) { api('tekstovi?id=' + id).then(function (t) { RB.cms.otvori('blog-novi'); tekstPolja(t); }); }
  function tekstSacuvaj(stanje) {
    var telo = g('u-tekst'), cekaj = [], f = g('u-slika').files[0];
    telo.querySelectorAll('img').forEach(function (s) {
      if (s.src.indexOf('blob:') === 0) cekaj.push(new Promise(function (r) { umanji(s.src, 1000, function (d) { if (d) s.src = d; else s.remove(); r(); }); }));
    });
    if (f) cekaj.push(new Promise(function (r) { umanji(URL.createObjectURL(f), 1400, function (d) { slikaSada = d; r(); }); }));
    Promise.all(cekaj).then(function () {
      if (telo.innerHTML.length > 380000) throw new Error('U tekstu je previše slika. Ostavite najviše dve ili tri.');
      return api('tekstovi', { id: tekstId, naslov: g('u-naslov').value, adresa: g('u-adresa').value, kat: g('u-kat').value, datum: g('u-datum').value, telo: telo.innerHTML,
        slika: slikaSada, alt: g('u-alt').value, seo_n: g('u-seo-n').value, seo_o: g('u-seo-o').value, stanje: stanje === 'objavi' ? 'objavljen' : 'nacrt' });
    }).then(function (r) {
      tekstId = r.id; g('u-adresa').value = r.adresa; g('u-slika').value = '';
      if (stanje === 'objavi') poruka('Tekst je objavljen.', '#clanak/' + r.adresa); else poruka('Tekst je sačuvan kao nacrt. Na blogu se ne vidi dok ga ne objavite.');
      osvezi();
    }).catch(function (x) { poruka(x.message); });
  }
  function zahteviSpisak() {
    var k = g('cms-zahtevi'); if (!k) return;
    api('zahtevi').then(function (r) {
      k.replaceChildren.apply(k, r.zahtevi.length ? r.zahtevi.map(function (z) {
        var gotov = el('button', { type: 'button', className: 'cms-malo', text: z.uradjen ? 'Vratite u nove' : 'Označite kao urađen' }), obrisi = el('button', { type: 'button', className: 'cms-malo', text: 'Obrišite' });
        gotov.addEventListener('click', function () { api('zahtevi', { id: z.id, uradjen: !z.uradjen }).then(zahteviSpisak); });
        obrisi.addEventListener('click', function () { if (confirm('Obrisati zahtev firme ' + z.mb + '? Ovo se ne može vratiti.')) api('zahtevi', { obrisi: z.id }).then(zahteviSpisak); });
        var pr = r.prilozi.filter(function (p) { return p.zahtev === z.id; });
        return el('div', { className: 'cms-zahtev' + (z.uradjen ? ' gotov' : '') }, [
          el('p', { className: 'cms-zahtev-glava' }, [el('b', { text: 'MB ' + z.mb }), el('span', { className: 'cms-stanje' + (z.uradjen ? ' ok' : ''), text: z.uradjen ? 'Urađen' : 'Nov' }),
            el('time', { text: datum(z.kad) + ' u ' + new Date(z.kad).toLocaleTimeString('sr-Latn-RS', { hour: '2-digit', minute: '2-digit' }) })]),
          el('p', {}, [el('a', { href: 'mailto:' + z.email, text: z.email }), '  ·  ', el('a', { href: 'tel:' + z.telefon.replace(/[^\d+]/g, ''), text: z.telefon }),
            '  ·  Zanima ga: ' + (IMENA[z.vrsta] || 'brza procena rizika') + '  ·  Poslato sa strane: ' + (IMENA[z.sa_strane] || 'Početna')]),
          z.poruka ? el('p', { className: 'cms-zahtev-poruka', text: z.poruka }) : null,
          pr.length ? el('p', {}, ['Dokumenti: '].concat(pr.map(function (p) { return el('a', { href: '/api/prilog?id=' + p.id, text: p.ime || 'dokument', className: 'cms-prilog' }); }))) : null,
          el('p', {}, [gotov, ' ', obrisi])]);
      }) : [el('p', { className: 'cms-uput', text: 'Još nema zahteva. Kada neko pošalje formu za procenu, pojaviće se ovde.' })]);
    }).catch(function (x) { k.textContent = x.message; });
  }
  var seoPolja = function () { return [].slice.call(document.querySelectorAll('[data-panel="seo"] input, [data-panel="seo"] textarea')); };
  function seoPrimeni() { // polja: 0 naziv, 1 opis, 2 zastupnik, 3 društva, 4 e-pošta, 5 telefon
    var p = seoPolja().map(function (x) { return x.value.trim(); }), opis = document.querySelector('meta[name="description"]'), d = document.querySelector('.dno'), red = d.querySelector('.dno-podaci');
    if (opis && p[1] && stranaSada() !== 'clanak') opis.content = p[1];
    var delovi = [];
    if (p[2]) delovi.push('Zastupnik u osiguranju: ' + p[2]);
    if (p[3]) delovi.push('Osiguravajuća društva: ' + p[3]);
    if (!red) { red = el('p', { className: 'dno-podaci' }); var zadnji = d.querySelectorAll('p'); zadnji = zadnji[zadnji.length - 1]; if (zadnji) zadnji.after(red); else d.appendChild(red); }
    red.replaceChildren.apply(red, delovi.length ? [delovi.join('  ·  ')] : []);
    if (p[4]) { if (red.childNodes.length) red.appendChild(document.createTextNode('  ·  ')); red.appendChild(el('a', { href: 'mailto:' + p[4], text: p[4] })); }
    if (p[5]) { if (red.childNodes.length) red.appendChild(document.createTextNode('  ·  ')); red.appendChild(el('a', { href: 'tel:' + p[5].replace(/[^\d+]/g, ''), text: p[5] })); }
    red.hidden = !red.childNodes.length;
  }
  function osvezi() { return api('sadrzaj').then(function (s) { izmene = s.izmene; try { localStorage.setItem('rb-izmene', JSON.stringify(izmene)); } catch (e) {} primeni(izmene); seoPrimeni(); blog(s.tekstovi); }); }

  window.RB = {
    cms: null,
    izmena: function (cvor, vrednost) {
      if (!cvor.__k) return;
      var o = cvor.nodeType === 3 ? cist(cvor.__o) : cvor.__o;
      naCekanju[cvor.__k] = vrednost === o ? null : vrednost;
    },
    sacuvaj: function () {
      var n = Object.keys(naCekanju).length;
      if (!n) return poruka('Nema novih izmena za čuvanje.');
      api('sadrzaj', { izmene: naCekanju }).then(function () { naCekanju = {}; g('cms-sacuvaj').classList.remove('ima'); poruka('Izmene su sačuvane i vide se na sajtu.'); return osvezi(); })
        .catch(function (x) { poruka(x.message); });
    },
    stat: function (pr, uradi) {
      if (!admin()) return;
      api('statistika?od=' + pr.od + '&do=' + pr.do).then(function (r) {
        var b = { p: {}, k: {}, z: {} }, zahtevi = 0;
        r.dogadjaji.forEach(function (d) { var s = d.strana === 'clanak' && d.tip === 'p' ? 'blog' : d.strana; b[d.tip][s] = (b[d.tip][s] || 0) + d.n; if (d.tip === 'z') zahtevi += d.n; });
        uradi({ pravi: true, posetioci: r.posetioci, zahtevi: zahtevi,
          strane: Object.keys(IMENA).map(function (s) { return [IMENA[s], b.p[s] || 0]; }).sort(function (x, y) { return y[1] - x[1]; }),
          kalk: KALK.map(function (s) { return [s === 'pocetna' ? 'Početna: kupac koji ne plati' : s === 'potrazivanja' ? 'Potraživanja' : IMENA[s], b.p[s] || 0, b.k[s] || 0, b.z[s] || 0]; }) });
      }).catch(function () {});
    },
    tekst: tekstSacuvaj,
    zahtev: function (f, fajlovi) {
      var fd = new FormData(f), p = g('forma-poruka'), d = f.querySelector('button');
      fd.delete('dok[]'); (fajlovi || []).forEach(function (x) { fd.append('dok', x); });
      try { fd.append('sa_strane', sessionStorage.getItem('rb-k') || 'pocetna'); } catch (e) {}
      d.disabled = true;
      api('zahtev', fd).then(function (r) {
        f.reset(); fajlovi.length = 0; var s = g('p-dok-spisak'); if (s) s.replaceChildren();
        p.textContent = 'Zahtev je primljen. Procenu vam šaljemo istog ili narednog radnog dana.' + (r.preskoceno ? ' Deo dokumenata je bio prevelik i nije primljen (najviše 3 dokumenta, do 1,5 MB svaki).' : '');
      }).catch(function (x) { p.textContent = x.message; }).then(function () { p.hidden = false; d.disabled = false; });
    },
    start: function () {
      document.querySelectorAll('main[data-view]').forEach(function (m) { if (IMENA[m.dataset.view] && m.dataset.view !== 'blog' && m.dataset.view !== 'zahtev') obelezi(m.dataset.view, m, m.dataset.view === 'pocetna' ? '.upit' : null); });
      seoPolja().forEach(function (u, i) { u.__o = u.value; u.__k = 'seo|' + i; polja[u.__k] = u; u.addEventListener('input', function (e) { if (e.isTrusted) { RB.izmena(u, u.value); g('cms-sacuvaj').classList.add('ima'); } }); });
      obelezi('forma', document.querySelector('.upit')); obelezi('meni', document.querySelector('.vrh')); obelezi('dno', document.querySelector('.dno'));
      try { izmene = JSON.parse(localStorage.getItem('rb-izmene') || '{}'); primeni(izmene); } catch (e) {}
      tekstPolja({}); var pr = document.querySelector('.mer-primer'); if (pr) pr.remove();
      osvezi().catch(function () {});
      var m = document.querySelector('.cms-meni');
      m.addEventListener('click', function (e) {
        var d = e.target.closest('button'); if (!d) return;
        if (d.dataset.p === 'blog-spisak') tekstoviSpisak();
        if (d.dataset.p === 'blog-novi' && e.isTrusted) tekstPolja({});
        if (d.dataset.p === 'zahtevi') zahteviSpisak();
      });
      var odjava = el('button', { type: 'button', className: 'cms-malo', text: 'Odjavite se' });
      odjava.addEventListener('click', function () { api('odjava', {}).then(function () { try { localStorage.removeItem('rb-admin'); } catch (e) {} cmsUlaz(); }); });
      g('cms-sacuvaj').before(odjava);
      var nula = el('button', { type: 'button', className: 'cms-malo', text: 'Vratite brojače na nulu' });
      nula.addEventListener('click', function () { if (confirm('Obrisati sve dosadašnje brojeve posećenosti? Ovo se ne može vratiti.')) api('statistika', { nula: true }).then(function () { RB.cms.otvori('posecenost'); }); });
      var traka = document.querySelector('.mer-traka'); if (traka) traka.prepend(nula);
      var ruta = function () { var s = stranaSada(); if (s === 'cms') cmsUlaz(); else javi('p', s); if (s === 'clanak') clanak(); };
      window.addEventListener('hashchange', ruta); ruta();
    }
  };
})();
