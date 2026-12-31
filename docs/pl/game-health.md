---
title: "Stan gry"
description: "Raport dla każdej gry, który mówi, dlaczego gra jest lub nie jest śledzona, wraz z kierowanymi naprawami, które mają zastosowanie."
---

# Stan gry

Gdy gra sprawia kłopoty, najpierw otwórz jej panel **Stan gry**. Mówi on, czy AW Next widzi grę, czyta
jej osiągnięcia i ogłasza odblokowania, i proponuje tylko pasujące naprawy.

Otwórz go przyciskiem **narzędzi** w prawym górnym rogu kafelka gry albo z menu prawego przycisku gry.
Ma trzy karty: **Stan**, **Plik gry** (program obserwowany podczas gry) i **Powiadomienia** (własny
preset, położenie, dźwięk i skala gry, zobacz [Zachowanie dla gry](notifications.md#per-game-behavior)).

<div align="center">
<picture><source srcset="../assets/shot/game-health-800.webp 800w, ../assets/shot/game-health-1280.webp 1280w, ../assets/shot/game-health.webp 1444w" sizes="(max-width: 700px) 100vw, 620px"><img src="../screenshot/game-health.png" width="620" height="559" alt="Panel Stan gry ze stanem Wymaga uwagi, jego kontrolami i pasującymi naprawami"></picture><br>
<sub>Jeden stan, jego powód, kontrole za nim i pasujące naprawy</sub>
</div>

## Stany {#the-states}

| Stan | Co oznacza |
|---|---|
| **Gotowe** | Gra jest znaleziona, jej osiągnięcia są znane, a AW Next pilnuje odblokowań. |
| **Wymaga uwagi** | Gra działa, ale część konfiguracji jest niepełna. Kontrole mówią która. |
| **Nieśledzone** | Żadnego odblokowania nie da się zapisać: gry nie można znaleźć, nie ma listy osiągnięć albo brakuje emulatora, który zapisuje odblokowania. |
| **Tylko czas gry** | Gra dodana ręcznie: AW Next liczy czas gry, ale nic na tym PC nie zapisuje jeszcze jej odblokowań. Szare, bo nic nie jest zepsute. Skonfiguruj źródło, a stan się zmieni. |

Zdanie pod stanem podaje przyczynę, a przycisk naprawy poprawia właśnie to. Tryb **Prosty** mówi to
prostymi słowami; **Zaawansowany** dodaje dokładne liczby i obserwowany program. **Szczegóły
techniczne** na dole zawierają każdą surową wartość: naciśnij **Kopiuj** do zgłoszenia błędu.

Niektóre gry nic nie zapisują offline, niezależnie od konfiguracji: Halo: Campaign Evolved i
The Crew Motorfest dostają osiągnięcia z serwerów wydawcy. Ich panel to mówi.

Kopia offline Red Dead Redemption lub Red Dead Redemption 2 to szczególny przypadek: jej osiągnięcia może
zapisać tylko mod. Po godzinie gry bez żadnego zapisu panel go wskazuje. Zobacz
[Zgodne źródła](sources.md#steam-compatible-saves).

## Kontrole {#the-checks}

| Kontrola | Na co odpowiada | Zwykła poprawka |
|---|---|---|
| **Pliki gry** | Czy folder gry nadal istnieje? | **Znajdź grę** |
| **Plik gry** | Jaki program jest obserwowany podczas gry? | **Znajdź grę** |
| **Tożsamość gry** | Z jaką grą ją dopasowano? (tryb Zaawansowany) | **Popraw plik identyfikatora gry** lub **Ustaw AppID ręcznie** |
| **Dane osiągnięć** | Czy lista osiągnięć jest, pełna i aktualna? | **Zapisz dane osiągnięć ponownie** |
| **Konfiguracja emulatora** | Czy gra, która potrzebuje emulatora Steam, ma go, i jaki? W grze Ubisoft: czy działa loader Uplay? | **Zainstaluj plik emulatora**, **Przełącz na obsługiwany emulator**, **Uzupełnij listę osiągnięć**, **Uzupełnij ustawienia emulatora** lub **Napraw obsługę osiągnięć Ubisoft** |
| **Pliki emulatora** | Pokazywane tylko wtedy, gdy coś jest nie tak z konfiguracją emulatora Steam. Czy wybrany program leży w folderze, który sprawdza AW Next? Czy `steam_api.dll` lub `steam_api64.dll`, które ładuje gra, jest na miejscu, niepuste i w odpowiedniej architekturze (32 lub 64 bity)? Czy nazwa konta zapisana przez AW Next nadal jest w ustawieniach emulatora? | **Znajdź grę**, **Zainstaluj plik emulatora** lub **Uzupełnij ustawienia emulatora** |
| **Postęp** | Czy znaleziono już jakieś odblokowanie lub zapis? | Zagraj i coś odblokuj |
| **Liczniki postępu** | W grach, które liczą do osiągnięcia (styl CODEX/RUNE), czy liczniki są znane? | **Pobierz liczniki postępu** |
| **Wykrywanie uruchomienia** | Czy AW Next zauważa start gry? | **Obserwuj tę grę** |
| **Powiadomienia** | Jak dostarczono ostatnie powiadomienie i dlaczego? | **Wyślij powiadomienie testowe** |

## Naprawy {#the-repairs}

Panel proponuje tylko naprawy, które mogą pomóc tej grze. Każda mówi, co zmieni i gdzie zostaną
poprzednie pliki. Nic nie zmienia się bez kopii zapasowej lub twojego potwierdzenia, a naprawa, która
nie uda się w połowie, przywraca każdy plik.

| Naprawa | Co robi |
|---|---|
| **Znajdź grę** | Pozwala wybrać program do obserwowania. |
| **Otwórz folder gry** | Otwiera folder w Eksploratorze. |
| **Zapisz dane osiągnięć ponownie** | Przepisuje tylko `achievements.json`, `stats.json` i brakujące ikony, po skopiowaniu ich do `.aw-backups` w `steam_settings`. |
| **Uzupełnij ustawienia emulatora** | Dodaje tylko brakujące pliki ustawień gry (`steam_appid.txt`, `configs.main.ini`, `configs.user.ini` oraz `configs.app.ini`, gdy włączone jest [Zarządzanie posiadaniem DLC](../goldberg-gbe.md)). Przed zastąpieniem nazwy konta pyta. |
| **Zainstaluj plik emulatora** | Pobiera obsługiwany emulator do folderu gry i zostawia zastąpiony plik jako `.bak`. |
| **Przełącz na obsługiwany emulator** | Dla gry, której crack nic nie zapisał: instaluje w jego miejsce obsługiwany emulator i go konfiguruje, żeby od razu dało się grać. Wymaga AppID Steam gry. |
| **Cofnij zmianę emulatora** | Przywraca własne pliki gry po jednej z dwóch napraw powyżej. |
| **Uzupełnij listę osiągnięć** | Dla gry RUNE, której `achievements.ini` brakuje osiągnięć (jest pusty albo zawiera tylko te, które RUNE poznał przez statystykę): dodaje brakujące, zablokowane, i zachowuje to, co już jest. Crack zostaje bez zmian. Najpierw zamknij grę, bo RUNE przepisuje plik przy zamykaniu. Przy włączonym **Automatycznie naprawiaj nowo wykryte gry** skanowanie robi to samo, gdy żadna gra nie działa. |
| **Cofnij ostatnią naprawę** | Przywraca pliki ostatniej zmiany AW Next w folderze gry. Jeśli plik jest w użyciu (często bo gra działa), nic się nie zmienia i można spróbować ponownie. |
| **Popraw plik identyfikatora gry** | Przepisuje `steam_appid.txt` z właściwym AppID, proponując dopasowanie AW Next, i zostawia stary plik. |
| **Pobierz liczniki postępu** | Pyta Steam, który licznik napędza każde osiągnięcie. Nic nie zapisuje w folderze gry. |
| **Napraw obsługę osiągnięć Ubisoft** | Przepisuje ustawienia loadera gry Ubisoft, najpierw kopiując każdy plik. Zobacz [Konfiguracja Uplay](uplay-r2.md). |
| **Włącz osiągnięcia offline** | Dla gry Ubisoft, która nigdy nie prosi o osiągnięcia, bo uważa się za wylogowaną. Naciśnij ponownie, aby usunąć. Zobacz [Konfiguracja Uplay](uplay-r2.md#a-game-that-never-asks-for-an-achievement). |
| **Zastosuj poprawkę osiągnięć GOG** | Dla gry GOG, której osiągnięć nic nie zapisuje, albo skonfigurowanej z emulatorem Steam, którego nigdy nie używa: instaluje UniverseLAN, tę samą poprawkę co w menu pod prawym przyciskiem, i zachowuje oryginalną dll Galaxy. Najpierw skopiuj zapisy gry w bezpieczne miejsce. |
| **Otwórz stronę moda** | Otwiera stronę moda, który zapisuje osiągnięcia tej gry. AW Next niczego nie pobiera. |
| **Obserwuj tę grę** | Dodaje grę do śledzenia w tle, żeby zapisywać czas gry i odblokowania. |
| **Włącz powiadomienia o postępie** | Przywraca powiadomienia o postępie wyciszonej gry. |
| **Wyślij powiadomienie testowe** | Wysyła powiadomienie z nazwą i obrazem tej gry, tą samą drogą co prawdziwe. |

> [!IMPORTANT]
> Inny identyfikator gry nie zawsze jest błędem: jeśli emulator ustawiono tak celowo, zostaw to.
> **Ustaw AppID ręcznie** (prawy przycisk) na stałe naprawia mylącą nazwę folderu. Zobacz
> [Konfiguracja Goldberg / GBE](emulator-setup.md#set-appid-manually).

## Częste stany i co robić {#common-states-and-what-to-do}

| Panel mówi | Co zrobić |
|---|---|
| *Nie znaleziono listy osiągnięć* | Gra nie ma osiągnięć albo jej źródło jest wyłączone. Sprawdź **Ustawienia > Źródło**. |
| *Ta gra potrzebuje emulatora Steam, a żaden nie jest skonfigurowany* | Użyj **Zastosuj poprawkę emulatora…** z menu prawego przycisku. Zobacz [Konfiguracja Goldberg / GBE](emulator-setup.md). |
| *Brakuje pliku emulatora, który ją czyta* | **Zainstaluj plik emulatora**. |
| *Lista osiągnięć nie zgadza się z tym, czego gra będzie szukać* | **Zapisz dane osiągnięć ponownie**. Zwykle po aktualizacji repacka. |
| *ColdClient obsługuje tę grę, ale…* | `ColdClientLoader.ini` wskazuje brakujący plik lub inną grę. Popraw ten plik; AW Next tylko go czyta. Potem **Uruchom przez loader ColdClient** sprawia, że Graj uruchamia loader. |
| *Wybrany program gry nie leży w folderze, który sprawdza AW Next* | Prawdopodobnie wybrano zły folder. Użyj ponownie **Znajdź grę**, zaczynając od folderu z programem gry. |
| *steam_api64.dll jest pusty, uszkodzony lub ma złą architekturę* | Antywirus albo nieudane pobranie mogły uszkodzić plik. **Zainstaluj plik emulatora** zastępuje go i zachowuje stary jako `.bak`. |
| *Ta gra ładuje steam_api64.dll, ale w jej folderze jest tylko wersja 32-bitowa (albo żadna)* | Plik emulatora ma złą architekturę albo leży w złym miejscu. AW Next nie ma tu żadnego przycisku: skopiuj właściwy plik obok programu gry albo użyj **Przełącz na obsługiwany emulator**, jeśli jest dostępne. |
| *Brakuje nazwy konta, którą ustawia AW Next* | **Uzupełnij ustawienia emulatora** zapisuje ją ponownie. Pokazywane tylko dla konfiguracji zapisanej przez samo AW Next. |
| *Emulator Epic ma nadal przykładowe AppId* | Wpisz identyfikator Epic gry w `NemirtingasEpicEmu.json`. |
| *Nie znaleziono jeszcze postępu* | Normalne przed grą. Uruchom grę i coś odblokuj. |
| *AW Next nie obserwuje tej gry, gdy działa* | **Obserwuj tę grę**. |
| *Nie udało się wysłać ostatniego powiadomienia* | Wyślij test, potem zobacz [Powiadomienia](notifications.md#if-a-test-or-unlock-does-not-appear). |
| *Windows ukrył ostatnie powiadomienie podczas gry* | Włącz [Powiadomienia priorytetowe](notifications.md#priority-windows-notifications) albo użyj trybu Automatycznie lub Nakładka w grze. |
| *Działa - zastępstwo Windows aktywne* | To nie usterka: zobacz [jak decyduje tryb Automatycznie](notifications.md#how-automatic-decides). |
| *Gra nigdy nie poprosiła o osiągnięcie* | **Włącz osiągnięcia offline**, a potem raz uruchom grę. Nic nie jest nigdzie wysyłane. |
| *Obsługiwane przez ALI213, OnlineFix, GBE Fork…* | Emulator, który naprawdę uruchamia grę. Gra Ubisoft obsługiwana w ten sposób nie potrzebuje naprawy Uplay. Przy wydaniu VOICES38 (`steam_api64.v38`) nigdy nie instaluj emulatora. Przy online-fix poprawka osiągnięć może wyłączyć grę online. |
| *Brakuje tylko kilku ikon* / *Brak lub nieaktualne definicje postępu albo statystyk* | **Zapisz dane osiągnięć ponownie**. |
| *Opcjonalne ustawienia niezapisane* | Uwaga, nie usterka. **Uzupełnij ustawienia emulatora** dodaje je, jeśli chcesz. |
| *Nazwa konta lub język pochodzą z … `GSE Saves\settings`* | Tylko informacja. Nic do naprawy. |
| *Obserwuje X, nie Y* | Śledzenie patrzy na inny program niż wybrany. **Obserwuj tę grę**. *Obserwuje X, uruchomiony przez Y* jest w porządku: Y to launcher. |
| *Brak skonfigurowanego źródła osiągnięć* | Zastosuj poprawkę emulatora albo dodaj folder, w którym gra zapisuje osiągnięcia. |
| *Obsługiwane przez RUNE, lista osiągnięć jest pusta* | Niektóre gry sprawdzają listę RUNE, zanim cokolwiek odblokują, i przestają działać, gdy jest pusta. **Uzupełnij listę osiągnięć**, a potem zagraj ponownie. |
| *Ponad godzina gry i żadne osiągnięcie nie zapisane* | Crack najpewniej nigdy nie zapisuje osiągnięć. Użyj **Przełącz na obsługiwany emulator**, jeśli jest dostępne; w przeciwnym razie sprawdź, czy gra startuje z własnego folderu. |
| *To wersja GOG tej gry* | Wysyła osiągnięcia do GOG Galaxy, więc emulator Steam niczego nie zapisuje. Skopiuj zapisy, a potem **Zastosuj poprawkę osiągnięć GOG**. |
| *Kopia Red Dead Redemption, która nie jest zalogowana do Rockstar* | Zainstaluj moda wskazanego w [Zgodne źródła](sources.md#steam-compatible-saves). |
| *Plik identyfikatora gry*, ze skrótem Steam do tej gry | **Uzupełnij ustawienia emulatora** zapisuje brakujący `steam_appid.txt` obok programu, który uruchamia skrót. |

<div align="center">

[← Dokumentacja](README.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
