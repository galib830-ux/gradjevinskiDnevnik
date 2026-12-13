# Smart Dnevnik

Smart Dnevnik je komercijalna SaaS aplikacija za građevinske firme koje vode građevinske dnevnike i dnevne listove.

## Poslovni model

Prezentacioni sajt koristi sistem zahteva za ponudu. Paket **Standard** uključuje jednu firmu. Za svaku dodatnu firmu doplata iznosi 25% osnovne cene za izabrani period.

| Period | Osnovna cena za ceo period | Doplata po dodatnoj firmi za isti period |
| --- | ---: | ---: |
| 1 mesec | 19 EUR | 4,75 EUR |
| 6 meseci | 65 EUR | 16,25 EUR |
| 12 meseci | 100 EUR | 25 EUR |

## Vizuelni identitet

Zadržati naziv **Smart Dnevnik** i postojeći logo. Koristiti font Inter, bele i svetlosive pozadine i tamne detalje. Dizajn treba da bude profesionalan i minimalistički, inspirisan stilom shadcn/ui. Prioritet je jednostavno korišćenje na telefonu i računaru.

## Statusi funkcionalnosti

Poslovni model i vizuelni identitet iznad predstavljaju odluke vlasnika. Usklađenost implementacije sa tim odlukama proverava se zasebno.

| Status | Značenje |
| --- | --- |
| Planirano | Opisan je cilj budućeg razvoja. |
| Implementirano | Funkcionalnost postoji u izvornom kodu. |
| Testirano | Provera je izvršena i rezultat je zabeležen za konkretan scenario. Navesti da li je provera prošla. |

Tehnički pregled grane `develop` od 13.12.2026. zasniva se na lokalnim fajlovima. Opisane funkcionalnosti imaju status **implementirano**, osim gde je navedeno ograničenje ili nacrt. Rad u pregledaču, stanje servera, objavljena verzija i podaci korisnika nisu proveravani.

## Mapa projekta

| Putanja | Uloga |
| --- | --- |
| `index.html` | Preusmerava na `./test/`. Ako URL fragment ima `type=recovery`, prosleđuje fragment na `./reset.html`. |
| `test/index.html`, `test/cloud.js`, `test/app.js` | Ulaz aplikacije, prijava i sinhronizacija, zatim poslovna logika i prikaz. |
| `test/styles.css`, `ui.css`, `ui.js` | Osnovni stilovi aplikacije i deljeni sloj korisničkog interfejsa iz korena. |
| `app.js`, `styles.css`, `README.md` u korenu | Ranija lokalna varijanta i opis Faze 1. Trenutni korenski HTML ne učitava taj par JS/CSS fajlova. |
| `reset.html`, `reset.js` | Poseban tok za zahtev i postavljanje nove lozinke. |
| `promo/`, `promo-v2/` | Dve prezentacije sa sopstvenim HTML, CSS i JS fajlovima. |
| `supabase/` | SQL migracija, nacrt licenciranja i TypeScript Edge funkcija. |
| `tests/` | Šest Node.js CommonJS skripti za administraciju, licence, kontrolnu tablu, hijerarhiju, kreiranje dnevnika i izolaciju radnih prostora. |
| `.github/workflows/pages.yml`, `.nojekyll` | GitHub Pages. Workflow pakuje putanju `.` pri push-u na `main` ili ručnom pokretanju. |

Klijent koristi HTML, CSS, JavaScript i DOM API bez obaveznog koraka izgradnje. U korenu nema `package.json`. Naziv foldera `test` ne garantuje probno okruženje.

## Poslovne funkcije u test/app.js

- Kontrolna tabla, nedavno korišćeni i omiljeni dnevnici, pretraga i hijerarhijski pregled. Podaci obuhvataju firme, investitore, gradilišta, dnevnike i numerisane listove. Objedinjeni obrazac povezuje novi dnevnik sa postojećim ili novim podacima.
- Podešavanje potpisnika gradilišta, vremenski uslovi, smene, broj radnika, obračun sati i opis radova. Postoje predlog sledećeg radnog datuma, kopiranje lista, pregled prethodnog unosa i automatsko čuvanje nacrta.
- Korpa i vraćanje stavki, JSON izvoz i provera strukture pri uvozu, pomoć i uputstva, izgled i prikaz na ćirilici. Diktiranje zavisi od podrške pregledača za prepoznavanje govora.
- Profil, promena lozinke, zahtevi za licence i ograničenja broja firmi. Administratorski interfejs obuhvata naloge, rokove pristupa, zahteve za ponudu, licence, pakete i evidenciju uplata. Evidencija uplata sama po sebi ne potvrđuje internet naplatu. Polja potpisnika ne potvrđuju digitalno potpisivanje.

## Prijava i tok podataka

1. `test/cloud.js` skriva radni prikaz do provere pristupa. Preko `fetch` poziva Supabase Auth sa e-poštom i lozinkom. Obnavlja token pred istek. Izbor pamćenja prijave određuje upotrebu sessionStorage ili localStorage. Odjava poziva Auth i uklanja lokalnu sesiju.
2. Funkcija `open()` učitava `account_profiles`, proverava aktivnost, rok i obaveznu promenu lozinke, poziva RPC `current_access` i čita korisnika. Posle učitavanja radnog prostora dinamički dodaje `test/app.js`. Veza između skripti je `window.SmartCloud`.
3. Klijent uzima prvi dostupan red iz `user_workspaces`. Lokalna kopija u localStorage ima ključ po korisniku, sadržaj, reviziju i oznaku `dirty`. Neposlate izmene imaju prednost pri otvaranju. Čitanje profila i radnog prostora zavisi od pravilnog ograničavanja redova na serveru.
4. `save()` pravi lokalnu kopiju i pokreće `sync()`. RPC `save_workspace` dobija sadržaj i očekivanu reviziju. Ako nema povratnog reda, klijent blokira uređivanje i nudi lokalni JSON pre učitavanja verzije iz baze. Novija udaljena verzija čeka završetak uređivanja. Postoje periodične provere i ponovni pokušaj po povratku mreže.
5. `reset.js` podržava zahtev za oporavak, proveru tokena uključujući `token_hash`, promenu lozinke i odjavu. Korenski preusmerivač proverava samo fragment. Odredište linka iz e-pošte zato treba proveriti zasebno.

### Serverski deo i granice dokaza

- `supabase/functions/account-admin/index.ts` koristi Supabase klijent u Deno okruženju. Proverava identitet i profil, odvaja ličnu promenu lozinke od administratorskih akcija za listanje, kreiranje, resetovanje i brisanje naloga. Samo postojanje fajla ne potvrđuje objavljivanje funkcije.
- `supabase/migrations/20261206073731_smart_dnevnik_owned_business_tables.sql` definiše companies, investors, construction_sites, journals i journal_entries, povezane ključeve, jedinstven broj lista po dnevniku i RLS uslove za vlasnika sa važećim pristupom. Klijent sinhronizuje celinu kroz radni prostor. Iz ovih fajlova se ne vidi da li server preslikava taj sadržaj u pet tabela.
- `supabase/company-licensing-draft.sql` je nacrt. Klijent očekuje i `company_license_requests`, RPC funkcije za licence, ponude i push. Lokalna migracija nije kompletan recept za rekonstrukciju baze. Aktivne politike, dozvole, verzije funkcija i okruženje udaljenog projekta ostaju nepotvrđeni.

## PDF, štampa i arhiva

`test/index.html` učitava html2canvas 1.4.1, jsPDF 2.5.2 i JSZip 3.10.1 sa jsDelivr CDN-a. U `test/app.js` funkcije `journalCover` i `journalSheet` pripremaju prikaz. `buildDiaryPdf` snima obrazac u canvas pri skali 2 i dodaje PNG u horizontalni A4 PDF. Tekst snimljenog dela može biti nedostupan za pretragu. Kod ograničava redove teksta i nudi izvoz listova i dnevnika, preuzimanje, deljenje na podržanim uređajima i zasebnu štampu preko `window.print()`. ZIP arhiva kombinuje PDF dokumente i JSON rezervnu kopiju. Ako CDN biblioteke nisu učitane, izvoz prikazuje upozorenje.

## PWA i obaveštenja

`test/manifest.json` postavlja relativni početak i opseg, standalone prikaz i ikone 192 i 512 px. `test/sw.js` ne kešira stranice ili API odgovore. Obrađuje push, značku i klik za otvaranje ponuda, a izbor prikaza značke čuva u IndexedDB. `test/cloud.js` sadrži pretplatu uređaja, Realtime i periodične provere ponuda. Isporuka zavisi od dozvola, uređaja i servera. Korenski manifest i `sw.js` su odvojeni. Korenski worker pri aktivaciji uklanja stare keševe sa prefiksom projekta. Lokalno čuvanje tokom prekida veze ne garantuje prijavu ili ponovno pokretanje bez mreže.

## Prezentacije

Obe verzije vode na `../test/` i prikazuju mogućnosti, pakete i obračun prema periodu i broju firmi. `promo/site.js` demonstrira hijerarhiju i zaustavlja slanje obrasca. `promo-v2/site.js` šalje zahtev metodom POST u `smart_offer_requests`. `promo-v2/primer-lista.html` i prateći JS nude primer za štampu. Nije utvrđeno koja je verzija zvanični javni ulaz.

## Bezbedan lokalni pregled

Ovo je predlog za buduće pokretanje. Server nije pokretan tokom pregleda. Adrese Supabase projekta u klijentu, oporavku lozinke i novijoj prezentaciji su unapred zadate. Lokalni server menja samo poreklo statičkih fajlova.

1. Koristi nov, privremen profil pregledača bez sesija. Pre otvaranja stranica isključi spoljnu mrežu uz dostupan loopback ili koristi okruženje koje dozvoljava samo loopback. Ne oslanjaj se samo na privatni prozor.
2. Iz korena repozitorijuma u PowerShell-u, uz Python 3, pokreni `python -m http.server 8000 --bind 127.0.0.1`. Ne izlaži server lokalnoj mreži. Server služi i interne fajlove iz korena.
3. Otvori `http://127.0.0.1:8000/` za preusmeravanje na prijavu, zatim po potrebi `/promo/`, `/promo-v2/` i `/promo-v2/primer-lista.html` na istom serveru. Bez spoljne mreže udaljeni resursi i prijava neće biti dostupni.
4. Ne šalji obrasce, ne pokreći oporavak, ne odobravaj push i ne otvaraj `/test/isolation-check.html`. Ta stranica sadrži i POST/PATCH zahteve. Zatvori privremeni profil i zaustavi server sa Ctrl+C pre vraćanja mreže.

Za potpunu probu potrebni su posebno odobreno izolovano okruženje, odvojena konfiguracija svih odredišta, odgovarajuća šema, Auth i funkcije, probni nalozi i dostupne biblioteke za izvoz. Ovaj repozitorijum ne potvrđuje da takvo okruženje već postoji.
