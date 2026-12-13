# Smart Dnevnik — instrukcije za AI asistente

Važi za ceo repozitorijum. Komuniciraj na srpskom, latinicom, osim ako korisnik traži drugačije.

## Pre rada

1. Svaki novi AI razgovor o razvoju započni čitanjem AGENTS.md, [PROJECT.md](PROJECT.md) i relevantnih delova ostale projektne dokumentacije. Proveri stanje u izvornom kodu. README.md opisuje prvu fazu.
2. Proveri granu i lokalne izmene komandom `git --no-optional-locks status -sb`. Sve razvojne izmene radi isključivo na grani `develop`. Ako je aktivna druga grana, prijavi odstupanje pre izmena i ne menjaj granu samoinicijativno. Sačuvaj tuđe izmene.
3. Utvrdi ciljnu stranicu. Glavni ulaz preusmerava na `test/`. Proveri relativne putanje, deljene resurse iz korena i redosled učitavanja. Razlikuj `test/` od Node provera u `tests/`.

## Granice rada

- Ne menjaj produkciju bez izričitog odobrenja vlasnika. Tokom testiranja nikada ne menjaj produkcijsku bazu.
- Ne uvodi dodatne troškove bez prethodnog odobrenja vlasnika.
- Radi samo tražene izmene. Za pregled koristi čitanje. Ne pokreći aplikaciju, testove ili instalacije ako je dozvoljen samo pregled.
- Bez izričitog zahteva ne izvršavaj commit, push, objavljivanje, ručno pokretanje Pages procesa ili izmene udaljenih podataka, naloga i konfiguracije. Push na `main` pokreće objavljivanje.
- Lokalni HTTP server ne izoluje Supabase. Prati uputstvo iz PROJECT.md. Ne koristi stvarne naloge za probe. Posebno proveri odredište pre rada sa ponudama, oporavkom lozinke i `test/isolation-check.html`.
- Ne prenosi tajne, sesije, linkove za oporavak, lične podatke ili sadržaj stvarnih dnevnika u repozitorijum, izveštaje ili snimke ekrana. Privilegovani pristup pripada serverskom okruženju. Računaj da sadržaj korena može biti javno dostupan.
- Ne primenjuj SQL nacrte kao migracije. Odvoji potvrde iz lokalnog koda od dokaza o aktivnim pravilima baze. Administratorske dozvole i vlasništvo proveravaj na serveru.

## Pri odobrenim izmenama

- Zadrži Vanilla JavaScript dok za promenu tehnologije ne postoji opravdan razlog. Pre promene dokumentuj razlog i posledice. Poštuj poslovni model i vizuelni identitet iz [PROJECT.md](PROJECT.md).
- Očuvaj kompatibilnost sa sačuvanim podacima i JSON kopijama. Ne briši lokalne izmene pri grešci ili sukobu revizija. Proveri prelazak između dva korisnika sa sintetičkim podacima.
- Kod promene obrasca proveri prikaz na telefonu i računaru, oba pisma, prelom dugog teksta, štampu i PDF. Ne menjaj izgled obrasca usput.
- Odaberi relevantne provere iz `tests/` nakon pregleda njihovih zavisnosti. Navedi šta je izvršeno, šta nije i zašto. Pregledaj završni Git status i razlike.
- Posle svake završene funkcionalne izmene obavezno ažuriraj relevantnu projektnu dokumentaciju i [CHANGELOG.md](CHANGELOG.md). Preostale provere vodi u TODO.md, a planove u ROADMAP.md.
- U dokumentaciji i izveštajima koristi [statuse funkcionalnosti](PROJECT.md#statusi-funkcionalnosti). Za izvršene testove navedi obim, okruženje i rezultat.
