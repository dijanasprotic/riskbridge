# Risk Bridge

Javni sajt. Radi na Cloudflare Pages, besplatan paket.

- `public/` je sajt (strane, izgled, skripte). U Cloudflare-u je to "Build output directory".
- `functions/api/` je serverski deo: čuva izmene iz CMS-a, tekstove bloga, zahteve sa forme i broji posete.
- Baza je Cloudflare D1, vezana na projekat pod imenom `DB`. Tabele se prave same.

Podešavanje u Cloudflare-u: bez komande za izgradnju, izlazni folder `public`, D1 veza `DB`.
CMS je na adresi `/#cms`. Pri prvom ulasku bira se lozinka.

Poslednje postavljanje: 31.12.2026.
Postavljanje pokrenuto ponovo.
