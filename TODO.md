# Otvoreni zadaci

Stanje 13.12.2026. Oznaka **nalaz** opisuje pročitani kod. **Provera** označava otvoreno pitanje. Stavke nisu potvrda greške u radu. Integracione provere planirane su samo u odobrenom izolovanom okruženju.

## P0 — pre povezivanja sa servisima

- [ ] **Nalaz** — `test/cloud.js`, `reset.js` i `promo-v2/site.js` direktno upućuju na udaljeni projekat. Popisati i pomoćne stranice, odvojiti konfiguraciju i proveriti mrežni zapis svih tokova bez stvarnih podataka.
- [ ] **Nalaz** — lokalna migracija ne definiše sve zavisnosti. Popisati definicije i dozvole za `account_profiles`, `user_workspaces`, `current_access`, `save_workspace`, ponude i push. Dokumentovati redosled uspostavljanja prazne probne baze.
- [ ] **Provera** — za dva probna korisnika potvrditi da svaki vidi samo svoj profil i radni prostor, a običan korisnik nema administratorske akcije. Pregledati uslove pristupa za neaktivan i istekao nalog. Odvojeno pregledati upise u `test/isolation-check.html` pre bilo kakve upotrebe.
- [ ] **Nalaz** — Pages workflow pakuje koren. Utvrditi koji SQL, testni, dokumentacioni i serverski fajlovi ulaze u artefakt i definisati spisak javnih resursa.

## P1 — pouzdanost

- [ ] **Provera** — uporediti ponašanje pri paralelnim izmenama iste revizije, prekidu veze tokom čuvanja i odjavi sa lokalnim izmenama. Potvrditi očuvanje obe verzije i odvajanje lokalnih kopija po korisniku.
- [ ] **Provera** — proveriti oporavak preko fragmenta i direktnog linka sa token_hash, istek linka i obaveznu promenu lozinke. Ne beležiti tokene u rezultatima.
- [ ] **Provera** — utvrditi status nacrta licenciranja i odnos tabela prema JSON radnom prostoru. Proveriti ograničenja za postojeće firme pre bilo kakve migracije.
- [ ] **Provera** — pregledati i pokrenuti šest skripti iz `tests/` u dozvoljenom okruženju. Zabeležiti verziju Node.js, rezultate i nepokrivene tokove.
- [ ] **Provera** — uporediti list, naslovnicu i ceo dnevnik u PDF-u i štampi za oba pisma, dugačke opise i više smena. Raspakovati veliki ZIP i proveriti povratak sintetičke JSON kopije.

## P2 — korisnički tokovi i dokumentacija

- [ ] **Provera** — proveriti PWA instalaciju, ponašanje nakon prekida mreže, odbijanje dozvole za push, otvaranje ponude i uklanjanje pretplate.
- [ ] **Provera** — za obe [prezentacije](PROJECT.md#prezentacije) uporediti obračun sa [cenovnikom](PROJECT.md#poslovni-model) za svaki period i za jednu, dve i tri firme. Na verziji namenjenoj slanju zahteva proveriti potvrdu korisniku i prijem u administraciji.
- [ ] **Provera** — uporediti aplikaciju i prezentacije sa [vizuelnim identitetom](PROJECT.md#vizuelni-identitet) na telefonu i računaru.
- [ ] **Nalaz** — README opisuje Fazu 1. Uskladiti ga sa potvrđenim ulazom i utvrditi zavisnosti od korenskih fajlova pre predloga za uklanjanje bilo kog od njih.
