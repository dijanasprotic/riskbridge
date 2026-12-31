// Samo za pregled novog izgleda: prebacuje strane po adresi posle znaka #, računa tabele i ne šalje formu.
(function () {
  var STRANE = ['pocetna', 'potrazivanja', 'osiguranja', 'steta', 'imovina', 'masine', 'kasko', 'ao', 'prevoz', 'nezgoda', 'zdravstveno', 'odgovornost', 'blog', 'clanak', 'cms'];
  var VRSTE = ['imovina', 'masine', 'kasko', 'ao', 'prevoz', 'nezgoda', 'zdravstveno', 'odgovornost'];
  var broj = function (n) { return (n < 0 ? '\u2212' : '') + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, '.'); };
  var mil = function (n) { return n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' mlrd.' : n >= 1e5 ? broj(n / 1000) + ' mil.' : (n / 1000).toFixed(1).replace('.', ',') + ' mil.'; };

  function pokazi() {
    var h = location.hash.replace('#', '') || 'pocetna', cilj = null, strana = h;
    if (h === 'zahtev') { strana = 'pocetna'; cilj = 'zahtev'; }
    else if (h.indexOf('clanak/') === 0) strana = 'clanak';
    else if (STRANE.indexOf(h) < 0) strana = 'pocetna';
    document.querySelectorAll('main').forEach(function (m) { m.hidden = m.dataset.view !== strana; });
    document.querySelectorAll('.glavni [data-v]').forEach(function (a) { a.classList.toggle('tu', a.dataset.v === strana || (a.dataset.v === 'osiguranja' && VRSTE.indexOf(strana) >= 0) || (a.dataset.v === 'blog' && strana === 'clanak')); });
    var meni = document.querySelector('.padajuci'); if (meni) meni.open = false;
    var e = cilj && document.getElementById(cilj);
    if (e) e.scrollIntoView(); else window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', pokazi);

  var kalk = document.getElementById('kalkulator');
  if (kalk) {
    var kf = document.getElementById('k-faktura'), km = document.getElementById('k-marza');
    var dec = function (n) { return String(n).replace('.', ','); };
    var kRacun = function (izPolja) {
      var f = parseInt(String(kf.value).replace(/\D/g, ''), 10) || 0;
      var m = parseFloat(String(km.value).replace(',', '.').replace(/[^\d.]/g, ''));
      if (izPolja) kf.value = f ? broj(f) : '';
      var ok = f > 0 && isFinite(m) && m > 0 && m <= 100;
      var puta = ok ? Math.round(1000 / m) / 10 : 0;
      document.getElementById('k-prodaja').innerHTML = ok ? broj(f / (m / 100)) + ' <i>RSD</i>' : '\u2013';
      document.getElementById('k-puta').hidden = !ok;
      document.getElementById('k-puta').textContent = dec(puta) + ' puta više od same fakture';
      document.getElementById('k-recenica').textContent = ok
        ? 'Uz maržu od ' + dec(m) + '%, svaki izgubljeni dinar nadoknađujete sa ' + dec(puta) + ' dinara nove prodaje.'
        : 'Unesite iznos fakture i maržu da biste videli račun.';
    };
    kf.addEventListener('input', function () { kRacun(true); });
    km.addEventListener('input', function () { kRacun(false); });
    kRacun(false);
  }

  var r = document.querySelector('.racun[data-racun="potrazivanja"]');
  if (r) {
    var citaj = function (id) { var n = parseFloat(String(document.getElementById(id).value).replace(/\./g, '').replace(',', '.')); return isFinite(n) && n > 0 ? n : 0; };
    var upisi = function (id, n) { document.getElementById(id).innerHTML = (n === null ? '\u2013' : broj(n)) + ' <i>RSD</i>'; };
    var racun = function () {
      var dug = citaj('r-dug'), limit = citaj('r-limit'), pok = Math.min(citaj('r-pokrice'), 100), marza = Math.min(citaj('r-marza'), 100);
      var isplata = Math.min(dug, limit) * pok / 100, vase = dug - isplata;
      upisi('rb-isplata', 0); upisi('rb-gubitak', dug); upisi('rb-prodaja', marza ? dug / (marza / 100) : null);
      upisi('rs-isplata', isplata); upisi('rs-gubitak', vase); upisi('rs-prodaja', marza ? vase / (marza / 100) : null);
      document.getElementById('r-zakljucak').textContent = dug && isplata
        ? 'Primenom osiguranja potraživanja potencijalni finansijski gubitak u prikazanom primeru smanjuje se za ' + broj(isplata) + ' dinara, odnosno za ' + String(Math.round(isplata / dug * 1000) / 10).replace('.', ',') + '%.'
        : 'Unesite iznos potraživanja, kreditni limit i procenat pokrića da biste videli finansijski efekat.';
      document.getElementById('r-limit-nap').hidden = !(dug > limit && limit);
    };
    r.addEventListener('input', racun);
    racun();
  }

  // računi na stranama pojedinačnih osiguranja: redovi [natpis, iznos, vrsta] i zaključak
  var rsd = function (n) { return broj(n) + ' <i>RSD</i>'; }, eur = function (n) { return broj(n) + ' <i>EUR</i>'; };
  var zar = function (n) { return (Math.round(n * 10) / 10).toString().replace('.', ','); };
  var SDR_KG = 1200, NEOP = 8677;
  var RACUNI = {
    imovina: function (p) {
      var odnos = p.vrednost ? Math.min(1, p.suma / p.vrednost) : 0, posle = Math.min(p.suma, p.steta * odnos), uc = posle * p.ucesce / 100;
      return [[['Osigurano od stvarne vrednosti', broj(odnos * 100) + '%'], ['Isplata pre vašeg učešća', rsd(posle)], ['Osiguravač isplaćuje', rsd(posle - uc), 'glavno'], ['Vaš gubitak', rsd(p.steta - posle + uc), 'minus']],
        odnos < 1 ? 'Imovina je osigurana na ' + broj(odnos * 100) + '% stvarne vrednosti, pa se i isplata umanjuje u istoj srazmeri.' : 'Imovina je osigurana na punu vrednost, pa se isplata umanjuje samo za vaše učešće.'];
    },
    masine: function (p) {
      var stv = p.nova * Math.max(0.2, 1 - p.starost * p.amort / 100), isp = stv * (1 - p.ucesce / 100);
      return [[['Stvarna vrednost mašine danas', rsd(stv)], ['Osiguravač isplaćuje', rsd(isp), 'glavno'], ['Nedostaje za novu mašinu', rsd(p.nova - isp), 'minus']],
        'Kada je ugovorena stvarna vrednost, razliku do cene nove mašine plaćate sami.'];
    },
    kasko: function (p) {
      var a = p.vozila * p.bez, b = p.vozila * p.sa + p.steta * p.ucesce, prag = p.ucesce ? p.vozila * (p.bez - p.sa) / p.ucesce : 0;
      return [[['Bez učešća, ukupno godišnje', rsd(a), b > a ? 'glavno' : ''], ['Sa učešćem, ukupno godišnje', rsd(b), b <= a ? 'glavno' : ''], ['Razlika', rsd(Math.abs(a - b))]],
        (b <= a ? 'Kasko sa učešćem je povoljniji za ' + broj(a - b) + ' dinara godišnje.' : 'Kasko bez učešća je povoljniji za ' + broj(b - a) + ' dinara godišnje.') + (prag > 0 ? ' Učešće se isplati dok imate manje od ' + zar(prag) + ' šteta godišnje.' : '')];
    },
    ao: function (p) {
      var plati = Math.min(p.steta, p.suma), vise = Math.max(0, p.steta - p.suma), reg = p.regres ? plati : 0;
      return [[['Osiguravač isplaćuje oštećenom', eur(plati), 'glavno'], ['Iznad sume osiguranja plaćate vi', eur(vise)], ['Osiguravač potražuje nazad od odgovornog', eur(reg)], ['Ukupno na vaš teret', eur(vise + reg), 'minus']],
        reg ? 'Oštećeni dobija naknadu, ali osiguravač isplaćeni iznos potražuje nazad.' : (vise ? 'Štetu iznad sume osiguranja oštećeni potražuje od vas.' : 'Šteta je u okviru sume osiguranja, pa je osiguravač plaća u celini.')];
    },
    prevoz: function (p) {
      var ogr = p.kg * SDR_KG, isp = Math.min(ogr, p.vrednost);
      return [[['Najviša naknada po konvenciji CMR', rsd(ogr)], ['Prevoznik ili njegov osiguravač plaća', rsd(isp), 'glavno'], ['Nepokriveno bez osiguranja robe', rsd(p.vrednost - isp), 'minus']],
        p.vrednost > isp ? 'Odgovornost prevoznika ograničena je po kilogramu. Razliku pokriva samo osiguranje same robe.' : 'Vrednost robe je u okviru ograničenja odgovornosti prevoznika.'];
    },
    nezgoda: function (p) {
      var inv = p.suma * Math.min(100, p.procenat) / 100, dn = p.dnevna * p.dana;
      return [[['Naknada za invaliditet', rsd(inv)], ['Dnevne naknade', rsd(dn)], ['Zaposleni dobija ukupno', rsd(inv + dn), 'glavno']],
        'Naknada za invaliditet je procenat ugovorene sume, pa visina sume neposredno određuje isplatu.'];
    },
    zdravstveno: function (p) {
      var vise = Math.max(0, p.premija - NEOP);
      return [[['Ukupna godišnja premija', rsd(p.ljudi * p.premija * 12), 'glavno'], ['Deo bez poreza i doprinosa', rsd(p.ljudi * Math.min(p.premija, NEOP) * 12)], ['Deo koji se računa kao zarada', rsd(p.ljudi * vise * 12), vise ? 'minus' : '']],
        vise ? 'Premija prelazi neoporezivi iznos od ' + broj(NEOP) + ' dinara mesečno za ' + broj(vise) + ' dinara po zaposlenom.' : 'Cela premija je u okviru neoporezivog iznosa od ' + broj(NEOP) + ' dinara mesečno po zaposlenom.'];
    },
    odgovornost: function (p) {
      var isp = Math.min(p.limit, p.steta * (1 - p.ucesce / 100));
      return [[['Osiguravač plaća', rsd(isp), 'glavno'], ['Plaćate vi', rsd(p.steta - isp), 'minus']],
        p.steta * (1 - p.ucesce / 100) > p.limit ? 'Šteta prelazi limit na polisi, pa razliku plaćate sami.' : 'Šteta je u okviru limita, pa plaćate samo svoje učešće.'];
    }
  };
  document.querySelectorAll('.racun.poredi[data-racun]').forEach(function (fig) {
    var f = RACUNI[fig.dataset.racun]; if (!f) return;
    var ishod = fig.querySelector('.pp-ishod'), zak = fig.querySelector('.pp-zakljucak');
    var rac = function () {
      var p = {};
      fig.querySelectorAll('input[data-ime]').forEach(function (u) { p[u.dataset.ime] = u.type === 'checkbox' ? (u.checked ? 1 : 0) : (parseFloat(u.value.replace(/[^\d,]/g, '').replace(',', '.')) || 0); });
      var r = f(p);
      ishod.innerHTML = r[0].map(function (x) { return '<div' + (x[2] ? ' class="' + x[2] + '"' : '') + '><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('');
      zak.textContent = r[1];
    };
    fig.addEventListener('input', rac);
    fig.addEventListener('focusout', function (e) { if (e.target.type === 'text') { var v = parseFloat(e.target.value.replace(/[^\d,]/g, '').replace(',', '.')) || 0; e.target.value = v % 1 ? String(v).replace('.', ',') : broj(v); } });
    rac();
  });

  // CMS, unos teksta za blog: adresa iz naslova, brojači, prikaz u pretrazi i provera pre objave
  var uN = document.getElementById('u-naslov');
  if (uN) {
    var g = function (id) { return document.getElementById(id); };
    var uA = g('u-adresa'), uSN = g('u-seo-n'), uSO = g('u-seo-o'), uT = g('u-tekst'), uAlt = g('u-alt'), imaSliku = false, rucnaAdresa = false, rucniSeo = false;
    var MAPA = { 'š': 's', 'đ': 'dj', 'č': 'c', 'ć': 'c', 'ž': 'z' };
    var uAdresu = function (s) { return s.toLowerCase().replace(/[šđčćž]/g, function (c) { return MAPA[c]; }).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70); };
    var stavka = function (ok, tekst) { return '<li' + (ok ? ' class="ok"' : '') + '>' + tekst + '</li>'; };
    var uSve = function () {
      if (!rucnaAdresa) uA.value = uAdresu(uN.value);
      if (!rucniSeo) uSN.value = uN.value ? uN.value + ' | Risk Bridge' : '';
      var n = uSN.value.length, o = uSO.value.length, reci = (uT.innerText.trim().match(/\S+/g) || []).length;
      g('u-seo-n-br').textContent = n + ' / 60'; g('u-seo-n-br').className = n > 60 ? 'lose' : '';
      g('u-seo-o-br').textContent = o + ' / 160'; g('u-seo-o-br').className = o > 160 ? 'lose' : '';
      g('g-adresa').textContent = 'riskbridge.rs \u203a blog \u203a ' + uA.value;
      g('g-naslov').textContent = uSN.value || 'Naslov teksta';
      g('g-opis').textContent = uSO.value || 'Opis koji se prikazuje u pretrazi.';
      g('u-provera').innerHTML = stavka(n >= 30 && n <= 60, 'SEO naslov ima od 30 do 60 znakova') + stavka(o >= 110 && o <= 160, 'Opis ima od 110 do 160 znakova') +
        stavka(uA.value.length > 2, 'Adresa je kratka i čitljiva') + stavka(imaSliku, 'Dodata je naslovna slika') + stavka(uAlt.value.trim().length > 4, 'Slika ima opis') +
        stavka(!!uT.querySelector('h2'), 'Tekst ima bar jedan podnaslov') + stavka(reci >= 300, 'Tekst ima bar 300 reči (sada ' + reci + ')');
    };
    uN.addEventListener('input', uSve); uSO.addEventListener('input', uSve); uT.addEventListener('input', uSve); uAlt.addEventListener('input', uSve);
    uA.addEventListener('input', function () { rucnaAdresa = true; uA.value = uAdresu(uA.value.replace(/ $/, '-')) + (/[- ]$/.test(uA.value) ? '-' : ''); uSve(); });
    uSN.addEventListener('input', function () { rucniSeo = true; uSve(); });
    g('u-slika').addEventListener('change', function () {
      var f = this.files[0]; if (!f) return;
      var s = g('u-slika-prikaz'); s.src = URL.createObjectURL(f); s.hidden = false; imaSliku = true; uSve();
    });
    document.querySelector('.ured-alati').addEventListener('click', function (e) {
      var d = e.target.closest('button'); if (!d) return;
      uT.focus();
      var k = d.dataset.k;
      if (k === 'h2' || k === 'h3') document.execCommand('formatBlock', false, k);
      else if (k === 'bold') document.execCommand('bold');
      else if (k === 'ul') document.execCommand('insertUnorderedList');
      else if (k === 'link') { var a = prompt('Adresa linka', 'https://'); if (a && /^https?:\/\//.test(a)) document.execCommand('createLink', false, a); }
      else if (k === 'slika') g('u-slika-tekst').click();
      uSve();
    });
    g('u-slika-tekst').addEventListener('change', function () {
      var f = this.files[0]; if (!f) return;
      var s = document.createElement('img'); s.src = URL.createObjectURL(f); s.alt = ''; uT.appendChild(s); uSve();
    });
    document.querySelectorAll('[data-ured]').forEach(function (d) {
      d.addEventListener('click', function () {
        if (window.RB) return RB.tekst(d.dataset.ured);
        var p = g('u-poruka'); p.hidden = false;
        p.textContent = 'Ovo je pregled izgleda CMS-a, pa tekst nije ' + (d.dataset.ured === 'objavi' ? 'objavljen' : 'sačuvan') + '. Na živom sajtu se ovde čuva i pojavljuje na blogu.';
        p.scrollIntoView({ block: 'center' });
      });
    });
    uSve();
  }

  // CMS: levo delovi sajta, desno sve što se u izabranom delu menja; posećenost sa primerom podataka
  var cmsMeni = document.querySelector('.cms-meni');
  if (cmsMeni) {
    var gid = function (id) { return document.getElementById(id); };
    var VRSTA = { H1: 'Naslov strane', H2: 'Naslov odeljka', H3: 'Podnaslov', LI: 'Stavka', DT: 'Pojam', DD: 'Objašnjenje', A: 'Link ili dugme', BUTTON: 'Dugme', SMALL: 'Napomena', B: 'Istaknuto', SUMMARY: 'Natpis', LABEL: 'Natpis polja', SPAN: 'Natpis', FIGCAPTION: 'Napomena', EM: 'Istaknuto', STRONG: 'Istaknuto', OPTION: 'Izbor' };
    var preskoci = function (cvor) {
      var e = cvor.parentElement;
      if (!e || e.closest('script, style, [aria-live], output, .pp-rez dd, .pp-ishod, #r-zakljucak, .recenica, .prilozi, .uspeh, [hidden]:not(main)')) return true;
      if (e.id && /^(k-prodaja|k-puta|k-recenica)$/.test(e.id)) return true;
      return cvor.nodeValue.replace(/\s+/g, ' ').trim().length < 2;
    };
    window.RBpreskoci = preskoci;
    var napraviPolja = function (koreni, naslovOdeljka) {
      var okvir = document.createElement('details'), ukupno = 0;
      okvir.className = 'cms-odeljak';
      var sum = document.createElement('summary'); okvir.appendChild(sum);
      koreni.forEach(function (koren) {
        var w = document.createTreeWalker(koren, NodeFilter.SHOW_TEXT), c;
        while ((c = w.nextNode())) {
          if (preskoci(c)) continue;
          (function (cvor) {
            var rod = cvor.parentElement, vr = VRSTA[rod.tagName] || 'Tekst', tekst = cvor.nodeValue.replace(/\s+/g, ' ').trim();
            var l = document.createElement('label'), s = document.createElement('span'), u = document.createElement(tekst.length > 34 ? 'textarea' : 'input');
            l.className = 'ured-polje'; s.textContent = vr; u.value = tekst;
            if (u.tagName === 'TEXTAREA') u.rows = Math.min(6, Math.ceil(tekst.length / 80) + 1); else u.type = 'text';
            u.addEventListener('input', function () { cvor.nodeValue = u.value; gid('cms-sacuvaj').classList.add('ima'); if (window.RB) RB.izmena(cvor, u.value); });
            l.append(s, u); okvir.appendChild(l); ukupno++;
          })(c);
        }
        koren.querySelectorAll('.kalk-unos input, input[data-ime]').forEach(function (ul) {
          if (ul.type === 'checkbox' || ul.closest('#kalkulator') && false) return;
          var nat = ul.closest('.pp, .kalk-polje'); nat = nat && (nat.querySelector('label b') || nat.querySelector('label')); if (!nat) return;
          var l = document.createElement('label'), s = document.createElement('span'), u = document.createElement('input');
          l.className = 'ured-polje'; s.textContent = 'Početna vrednost: ' + nat.textContent.trim(); u.type = 'text'; u.value = ul.value;
          u.addEventListener('input', function () { ul.value = u.value; ul.dispatchEvent(new Event('input', { bubbles: true })); gid('cms-sacuvaj').classList.add('ima'); if (window.RB) RB.izmena(ul, u.value); });
          l.append(s, u); okvir.appendChild(l); ukupno++;
        });
      });
      if (!ukupno) return null;
      sum.innerHTML = '<b></b><span>' + ukupno + (ukupno === 1 ? ' polje' : ukupno < 5 ? ' polja' : ' polja') + '</span>';
      sum.firstChild.textContent = naslovOdeljka;
      return okvir;
    };
    var puniStranu = function (odeljci, uput, dugme, koji) {
      var kutija = gid('cms-polja'), pod = document.createElement('div'), n = 0;
      kutija.replaceChildren(); pod.className = 'cms-pod';
      gid('cms-strana-uput').textContent = uput;
      odeljci.forEach(function (o) {
        var d = napraviPolja(o[1], o[0]); if (!d) return;
        var b = document.createElement('button'); b.type = 'button'; b.dataset.o = n; b.textContent = o[0];
        if (n === (koji || 0)) { b.className = 'tu'; d.open = true; kutija.appendChild(d); }
        pod.appendChild(b); n++;
      });
      if (n > 1) dugme.after(pod);
    };
    var odeljciStrane = function (v) {
      var m = document.querySelector('main[data-view="' + v + '"]'), izlaz = [];
      m.querySelectorAll(':scope > section, :scope > article > *').forEach(function (s, i) {
        if (s.classList.contains('upit')) return;
        var h = s.querySelector('h1, h2, .kalk-glava b');
        izlaz.push([h ? h.textContent.trim() : 'Odeljak ' + (i + 1), [s]]);
      });
      return izlaz;
    };
    var PODACI = {
      strane: [['Početna', 1284], ['Osiguranje potraživanja', 612], ['Kasko', 341], ['Imovina', 298], ['Ostala osiguranja, pregled', 203], ['Autoodgovornost', 187], ['Blog', 176], ['Posle štete', 152], ['Odgovornost iz delatnosti', 143], ['Prevoz robe', 121], ['Nezgoda zaposlenih', 96], ['Mašine i oprema', 88], ['Dobrovoljno zdravstveno', 84]],
      kalk: [['Početna: kupac koji ne plati', 1284, 402, 31], ['Potraživanja', 612, 268, 24], ['Kasko', 341, 171, 9], ['Imovina', 298, 122, 8], ['Autoodgovornost', 187, 58, 2], ['Odgovornost iz delatnosti', 143, 49, 3], ['Prevoz robe', 121, 44, 2], ['Nezgoda zaposlenih', 96, 31, 1], ['Mašine i oprema', 88, 27, 1], ['Dobrovoljno zdravstveno', 84, 22, 1]]
    };
    var dan = function (pre) { var d = new Date(Date.now() - pre * 864e5); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
    gid('mer-od').value = dan(29); gid('mer-do').value = dan(0);
    var period = function () {
      var o = gid('mer-od').value || dan(29), d = gid('mer-do').value || dan(0), x;
      if (o > d) { x = o; o = d; d = x; }
      return { od: o, do: d, dana: Math.round((new Date(d) - new Date(o)) / 864e5) + 1 };
    };
    var crtajMerenje = function (stiglo) {
      var pr = period(), dana = pr.dana;
      if (window.RB && stiglo !== true) return RB.stat(pr, function (p) { PODACI = p; crtajMerenje(true); });
      var k = PODACI.pravi ? 1 : dana / 30, r = function (n) { return Math.round(n * k); };
      var ukupno = PODACI.strane.reduce(function (a, x) { return a + r(x[1]); }, 0);
      var probalo = PODACI.kalk.reduce(function (a, x) { return a + r(x[2]); }, 0), zahtevi = PODACI.pravi ? PODACI.zahtevi : PODACI.kalk.reduce(function (a, x) { return a + r(x[3]); }, 0);
      var kart = function (n, v, o) { return '<div><span>' + n + '</span><strong>' + v + '</strong><small>' + o + '</small></div>'; };
      gid('mer-kartice').innerHTML = kart('Posete ukupno', broj(ukupno), 'otvaranja strana, ' + dana + (dana % 10 === 1 && dana !== 11 ? ' dan' : ' dana')) + kart('Posetioci', broj(PODACI.pravi ? PODACI.posetioci : ukupno * 0.46), 'različitih ljudi') +
        kart('Probali kalkulator', broj(probalo), 'promenili bar jedan iznos') + kart('Zahtevi za procenu', broj(zahtevi), 'poslate forme');
      var naj = Math.max(1, r(PODACI.strane[0][1]));
      gid('mer-strane').innerHTML = PODACI.strane.map(function (x) {
        var n = r(x[1]);
        return '<div><span>' + x[0] + '</span><i><u style="width:' + Math.max(1, n / naj * 100) + '%"></u></i><b>' + broj(n) + '</b><small>' + Math.round(n / Math.max(1, ukupno) * 100) + '%</small></div>';
      }).join('');
      gid('mer-kalk').innerHTML = PODACI.kalk.map(function (x) {
        var a = r(x[1]), b = r(x[2]), u = a ? Math.round(b / a * 100) : 0;
        return '<tr><td>' + x[0] + '</td><td>' + broj(a) + '</td><td><b>' + broj(b) + '</b></td><td><span class="mer-udeo"><i><u style="width:' + u + '%"></u></i>' + u + '%</span></td><td>' + broj(r(x[3])) + '</td></tr>';
      }).join('');
    };
    // kalendar za izbor perioda
    (function () {
      var MES = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'];
      var iso = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
      var dat = function (s) { var x = s.split('-'); return new Date(+x[0], +x[1] - 1, +x[2]); };
      var lepo = function (s) { var d = dat(s); return d.getDate() + '. ' + MES[d.getMonth()] + ' ' + d.getFullYear() + '.'; };
      var pomak = function (n) { var d = new Date(); d.setDate(d.getDate() + n); return d; };
      var kal = gid('mer-kal'), otv = gid('mer-otvori'), a, b, korak = 0, god, mes;
      var natpis = function () { otv.textContent = lepo(gid('mer-od').value) + ' \u2013 ' + lepo(gid('mer-do').value); };
      var BRZO = [
        ['Danas', function () { return [pomak(0), pomak(0)]; }], ['Juče', function () { return [pomak(-1), pomak(-1)]; }],
        ['Ova nedelja', function () { var d = pomak(0); return [pomak(-((d.getDay() + 6) % 7)), d]; }],
        ['Prošla nedelja', function () { var p = (pomak(0).getDay() + 6) % 7; return [pomak(-p - 7), pomak(-p - 1)]; }],
        ['Ovaj mesec', function () { var d = pomak(0); return [new Date(d.getFullYear(), d.getMonth(), 1), d]; }],
        ['Prošli mesec', function () { var d = pomak(0); return [new Date(d.getFullYear(), d.getMonth() - 1, 1), new Date(d.getFullYear(), d.getMonth(), 0)]; }],
        ['Poslednjih 30 dana', function () { return [pomak(-29), pomak(0)]; }], ['Ova godina', function () { var d = pomak(0); return [new Date(d.getFullYear(), 0, 1), d]; }]
      ];
      var crtaj = function () {
        var danas = iso(new Date()), prvi = new Date(god, mes, 1), praznih = (prvi.getDay() + 6) % 7, dana = new Date(god, mes + 1, 0).getDate(), h, i, s, k;
        h = '<div class="mk-vrh"><div class="mk-polja"><span' + (korak === 0 ? ' class="tu"' : '') + '><small>Od</small>' + lepo(a) + '</span><span' + (korak === 1 ? ' class="tu"' : '') + '><small>Do</small>' + lepo(b) + '</span></div>' +
          '<div class="mk-dugmad"><button type="button" class="dugme glavno" data-mk="primeni">Primeni</button><button type="button" class="dugme" data-mk="odustani">Odustani</button></div></div>' +
          '<div class="mk-mesec"><button type="button" data-mk="pre" aria-label="Prethodni mesec">\u2039</button><b>' + MES[mes] + ' ' + god + '</b><button type="button" data-mk="posle" aria-label="Sledeći mesec"' + (iso(new Date(god, mes + 1, 1)) > danas ? ' disabled' : '') + '>\u203a</button></div>' +
          '<div class="mk-mreza"><i>Pon</i><i>Uto</i><i>Sre</i><i>Čet</i><i>Pet</i><i>Sub</i><i>Ned</i>';
        for (i = 0; i < praznih; i++) h += '<span></span>';
        for (i = 1; i <= dana; i++) {
          s = iso(new Date(god, mes, i)); k = (s === a || s === b ? ' kraj' : s > a && s < b ? ' u' : '') + (s === danas ? ' danas' : '');
          h += '<button type="button" data-d="' + s + '" class="' + k + '"' + (s > danas ? ' disabled' : '') + '>' + i + '</button>';
        }
        h += '</div><div class="mk-brzo">' + BRZO.map(function (x, n) { return '<button type="button" data-b="' + n + '">' + x[0] + '</button>'; }).join('') + '</div>';
        kal.innerHTML = h;
      };
      var zatvori = function () { kal.hidden = true; otv.setAttribute('aria-expanded', 'false'); };
      var primeni = function () { gid('mer-od').value = a; gid('mer-do').value = b; natpis(); zatvori(); crtajMerenje(); };
      otv.addEventListener('click', function () {
        if (!kal.hidden) return zatvori();
        a = gid('mer-od').value; b = gid('mer-do').value; korak = 0; god = dat(b).getFullYear(); mes = dat(b).getMonth();
        crtaj(); kal.hidden = false; otv.setAttribute('aria-expanded', 'true');
      });
      kal.addEventListener('click', function (e) {
        var d = e.target.closest('button'), r; if (!d) return;
        if (d.dataset.d) { if (korak === 0) { a = b = d.dataset.d; korak = 1; } else { if (d.dataset.d < a) { b = a; a = d.dataset.d; } else b = d.dataset.d; korak = 0; } crtaj(); }
        else if (d.dataset.b) { r = BRZO[+d.dataset.b][1](); a = iso(r[0]); b = iso(r[1]); primeni(); }
        else if (d.dataset.mk === 'pre') { mes--; if (mes < 0) { mes = 11; god--; } crtaj(); }
        else if (d.dataset.mk === 'posle') { mes++; if (mes > 11) { mes = 0; god++; } crtaj(); }
        else if (d.dataset.mk === 'primeni') primeni();
        else zatvori();
      });
      document.addEventListener('click', function (e) { if (!kal.hidden && !e.target.closest('.mer-period') && e.target.isConnected) zatvori(); });
      natpis();
    })();
    var sada = 'posecenost';
    var otvori = function (p, koji) {
      var stariPod = cmsMeni.querySelector('.cms-pod'); if (stariPod) stariPod.remove(); sada = p;
      cmsMeni.querySelectorAll('button').forEach(function (d) { d.classList.toggle('tu', d.dataset.p === p); });
      var dugme = cmsMeni.querySelector('button[data-p="' + p + '"]'), panel = p, pogled = gid('cms-pogledaj');
      gid('cms-naslov').textContent = dugme.textContent;
      pogled.hidden = true;
      if (p.indexOf('s:') === 0) {
        var v = p.slice(2); panel = 'strana';
        puniStranu(odeljciStrane(v), 'Levo izaberite deo strane, a ovde menjate njegove tekstove. Izmena se odmah vidi na strani.', dugme, koji);
        pogled.hidden = false; pogled.href = '#' + v;
      } else if (p === 'forma') {
        panel = 'strana';
        puniStranu([['Forma za procenu', [document.querySelector('.upit')]]], 'Naslov, prateći tekst, natpisi polja i dugme forme za procenu.', dugme, koji);
        pogled.hidden = false; pogled.href = '#zahtev';
      } else if (p === 'meni') {
        panel = 'strana';
        puniStranu([['Glavni meni', [document.querySelector('.vrh')]], ['Dno strane', [document.querySelector('.dno')]]], 'Stavke menija i tekstovi u dnu svake strane.', dugme, koji);
      }
      if (p === 'posecenost' && window.RB) crtajMerenje();
      document.querySelectorAll('[data-panel]').forEach(function (x) { x.hidden = x.dataset.panel !== panel; });
      gid('u-poruka').hidden = true;
    };
    cmsMeni.addEventListener('click', function (e) { var d = e.target.closest('button'); if (d) { if (d.dataset.o != null) otvori(sada, +d.dataset.o); else otvori(d.dataset.p); if (window.innerWidth < 900) document.querySelector('.cms-desno').scrollIntoView(); } });
    gid('cms-sacuvaj').addEventListener('click', function () {
      if (window.RB) return RB.sacuvaj();
      var p = gid('u-poruka'); p.hidden = false; this.classList.remove('ima');
      p.textContent = 'Ovo je pregled izgleda CMS-a. Izmene se vide dok je pregled otvoren, a na živom sajtu se ovde trajno čuvaju.';
      p.scrollIntoView({ block: 'center' });
    });
    if (window.RB) RB.cms = { otvori: otvori };
    crtajMerenje(); otvori('posecenost');
  }

  // prilozi: spisak izabranih dokumenata, sa uklanjanjem
  var ulaz = document.getElementById('p-dok'), spisak = document.getElementById('p-dok-spisak'), zona = ulaz && ulaz.closest('.prilog'), fajlovi = [];
  function crtajPriloge() {
    spisak.replaceChildren.apply(spisak, fajlovi.map(function (x, i) {
      var li = document.createElement('li'), d = document.createElement('button');
      li.textContent = x.name; d.type = 'button'; d.textContent = '\u00d7'; d.setAttribute('aria-label', 'Ukloni ' + x.name);
      d.addEventListener('click', function () { fajlovi.splice(i, 1); crtajPriloge(); });
      li.append(d); return li;
    }));
  }
  if (ulaz) {
    ulaz.addEventListener('change', function () { fajlovi = fajlovi.concat([].slice.call(ulaz.files)); ulaz.value = ''; crtajPriloge(); });
    zona.addEventListener('dragover', function (e) { e.preventDefault(); zona.classList.add('nad'); });
    zona.addEventListener('dragleave', function () { zona.classList.remove('nad'); });
    zona.addEventListener('drop', function (e) { e.preventDefault(); zona.classList.remove('nad'); if (e.dataTransfer) { fajlovi = fajlovi.concat([].slice.call(e.dataTransfer.files)); crtajPriloge(); } });
  }

  var f = document.getElementById('forma');
  if (f) f.addEventListener('submit', function (e) { e.preventDefault(); if (window.RB) return RB.zahtev(f, fajlovi); document.getElementById('forma-poruka').hidden = false; });
  var m = document.querySelector('.padajuci');
  document.addEventListener('click', function (e) { if (m && m.open && !m.contains(e.target)) m.open = false; });
  pokazi();
  if (window.RB) RB.start();
})();
