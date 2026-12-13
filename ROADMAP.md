# Plan razvoja Smart Dnevnika

Sve faze imaju status **planirano**. Prioriteti su predloženi na osnovu pregleda od 13.12.2026. Rokovi i budžet nisu potvrđeni. Odluke vlasnika i trenutno stanje opisani su u [PROJECT.md](PROJECT.md), a zadaci u [TODO.md](TODO.md).

## 1. Izolovano razvojno okruženje

Popisati sve veze sa Supabase servisima i odvojiti razvojnu konfiguraciju od javne. Pripremiti sintetičke podatke i dokumentovati redosled kreiranja šeme, politika, funkcija i Auth podešavanja. Pregledati sadržaj koji ulazi u Pages paket.

**Uslov završetka** je ponovljiv lokalni start sa probnim servisima i dokazom da prijava, oporavak, ponude i sinhronizacija ne kontaktiraju stvarne naloge.

## 2. Integritet podataka i pristup

Proveriti izolaciju naloga, sukobe revizija i oporavak rezervnih kopija. Utvrditi odnos radnog prostora i relacionih tabela pre odluke o promeni modela. Pregledati licenciranje i administratorska ovlašćenja.

**Uslov završetka** je prolaz provera sa dva odvojena naloga i dva uređaja, uključujući istek pristupa i oporavak neposlatih izmena bez gubitka podataka.

## 3. Obrasci, izvoz i mobilni rad

Uvesti referentne primere listova za vizuelno poređenje, meriti potrošnju memorije pri velikom izvozu i proveriti instalaciju i obaveštenja na ciljnim uređajima.

**Uslov završetka** je dokumentovana matrica podrške sa rezultatima za štampu, PDF, ZIP, prekid veze i push, uključujući poznata ograničenja.

## 4. Prezentacija i izdavanje

Izabrati zvaničnu prezentaciju i proveriti usklađenost sa [poslovnim modelom](PROJECT.md#poslovni-model) i [vizuelnim identitetom](PROJECT.md#vizuelni-identitet). Proveriti tok ponude od obrasca do administratora. Posle odluke o ulaznim stranicama uskladiti README i definisati kontrolnu listu izdanja.

**Uslov završetka** je proveren put od prezentacije do prijave i ponude u probnom okruženju, uz pregled javnih fajlova i dokumentovan postupak povratka na prethodnu verziju.
