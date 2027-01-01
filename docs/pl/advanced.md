---
title: "Narzędzia zaawansowane"
description: "Narzędzia konserwacji w Ustawienia, Zaawansowane: czyszczenie pamięci podręcznych, diagnostyka, kopia zapasowa profilu, ręczne AppID i resetowanie."
---

# Narzędzia zaawansowane

Te narzędzia są w **Ustawienia > Zaawansowane** albo w menu prawego przycisku gry. Karta Zaawansowane
istnieje tylko w trybie **Zaawansowany**: przełącz **Interfejs** na górze Ustawień, jeśli jej nie
widzisz. Powrót niczego nie usuwa.

<div align="center">
<picture><source srcset="../assets/shot/advanced-panel-800.webp 800w, ../assets/shot/advanced-panel-1280.webp 1280w, ../assets/shot/advanced-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/advanced-panel.png" width="720" height="528" alt="Ustawienia - Zaawansowane, konfiguracja i konserwacja"></picture><br>
<sub>Konfiguracja i konserwacja; pozostałe sekcje zwijają się poniżej</sub>
</div>

## Konfiguracja i konserwacja {#setup-and-maintenance}

| Narzędzie | Co robi |
|---|---|
| **Napraw dane gier** | Uzupełnia listę osiągnięć, ikony i ustawienia emulatora każdej gry w widoku **Wymaga uwagi**. Nigdy nie zastępuje pliku DLL cracka ani emulatora. |
| **Napraw wszystkie wykryte gry** | Uruchamia właściwą naprawę (Steam/GBE Fork lub Ubisoft/Uplay R2) dla każdej zgodnej gry o znanym folderze, także już skonfigurowanej. |
| **Wyczyść pamięci podręczne** | Usuwa tylko pliki, które da się pobrać ponownie: aktualizacje, listy osiągnięć, ikony i narzędzia emulatorów. Ustawienia, zapisy i kopie zapasowe nie są ruszane. Spróbuj tego najpierw, gdy aktualizacja ciągle się nie udaje. |
| **Ponownie sprawdź listy osiągnięć** | Szuka osiągnięć dodanych przez aktualizację gry. Dzieje się to samo co 3 dni; przycisk robi to od razu. |
| **Automatyczne aktualizacje danych o osiągnięciach** | Domyślnie włączone. Wyłącz tylko, jeśli sam dbasz o pliki `steam_cache`. |

Inne ustawienia opuściły tę kartę: **Wyłącz akcelerację sprzętową** i **Usunięte gry** są w
**Ustawienia > Ogólne**, a **Główne konto Steam** w **Ustawienia > Konta**. Naprawy emulatorów mają
własne karty, **Steam / GBE Fork** i **Ubisoft / Uplay R1/R2** (tryb Zaawansowany).

## Diagnostyka {#diagnostics}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Ustawienia - Zaawansowane, diagnostyka" loading="lazy" decoding="async"></picture><br>
<sub>Wersje i jedno kliknięcie do folderów dzienników i danych</sub>
</div>

Karta Diagnostyka pokazuje wersje aplikacji i otwiera folder dzienników lub folder danych.
**Eksportuj dzienniki (.zip)** zbiera wszystkie dzienniki w jeden plik, z ukrytą nazwą użytkownika i
każdym kluczem, tokenem czy hasłem. Dołącz go do zgłoszenia błędu; zobacz
[Rozwiązywanie problemów](troubleshooting.md#open-logs-and-local-data).

## Kopia zapasowa profilu {#profile-backup}

<div align="center">
<picture><source srcset="../assets/shot/profile-backup-panel-800.webp 800w, ../assets/shot/profile-backup-panel-1280.webp 1280w, ../assets/shot/profile-backup-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/profile-backup-panel.png" width="720" height="528" alt="Ustawienia - Zaawansowane, kopia zapasowa profilu" loading="lazy" decoding="async"></picture><br>
<sub>Eksportuj profil i Przywróć profil, w Ustawienia → Zaawansowane</sub>
</div>

**Eksportuj profil…** zapisuje ustawienia, wybory biblioteki, presety, motywy, okładki, tła, punkty
przywracania GBE i czas gry w jednym pliku `.awbackup`, na reinstalację lub nowy PC. Logowania nigdy
nie są zapisywane: zaloguj się potem ponownie w **Ustawienia > Konta**. **Przywróć profil…** sprawdza
cały plik i stosuje go przy następnym uruchomieniu. Jeśli przywracanie się nie uda, wszystko wraca do
poprzedniego stanu.

**Dołącz kopie do cofania** (domyślnie włączone) zachowuje kopie, które cofają poprawkę emulatora lub reset osiągnięć.
Wyłącz, aby plik był mniejszy: przywracanie nie ruszy wtedy kopii, które są już na PC.

**Dołącz zapisy z emulatorów** (domyślnie wyłączone) dodaje to, co przechowują emulatory na PC: twoje osiągnięcia i zapisy gier,
które niektóre gry trzymają razem z nimi (GSE Saves, Goldberg, CODEX, RUNE, OnlineFix, EMPRESS...).
Przywracanie odkłada je do tych samych folderów, z wyjątkiem gry, której zapis na tym komputerze jest
nowszy: ta zostaje bez zmian. Plik może być duży, bo niektóre gry trzymają tam setki megabajtów. Zapisy
przechowywane gdzie indziej, na przykład w Dokumentach albo w folderze gry, nie są dołączane: do nich
służy narzędzie takie jak [Ludusavi](https://github.com/mtkennerly/ludusavi).

**Automatyczne kopie zapasowe** zapisuje ten sam plik według harmonogramu: codziennie, co tydzień lub co kilka godzin, o wybranej godzinie, do wybranego folderu. **Zachowywane kopie** (domyślnie 7) usuwa najstarsze pliki automatyczne, nigdy taki, który wyeksportujesz sam. **Czekaj, gdy działa gra** wstrzymuje kopię do zamknięcia gry, a **Utwórz kopię teraz** robi ją od razu. Wiersz poniżej mówi, kiedy była ostatnia i kiedy wypada następna.

## Zapisy gier {#game-saves}

**Kopia po zamknięciu gry** (domyślnie wyłączone, w Ustawienia > Zaawansowane > Zapisy gier) tworzy kopię zapisów gry PC, którą właśnie zamknięto, gdziekolwiek
je trzyma. Potrzebny jest [Ludusavi](https://github.com/mtkennerly/ludusavi), darmowe narzędzie, które
instalujesz samodzielnie: AW Next znajdzie je, jeśli pochodzi z WinGet, Scoop, Cargo lub Flatpak, a **Wybierz…**
wskazuje pobrany plik. Najpierw otwórz raz Ludusavi, żeby znalazł foldery z grami. Miejsce kopii, ich liczbę
i przywracanie ustawia się tam. Ostatni wynik widać pod ustawieniem. Gry konsolowe są pomijane, bo ich zapisy
należą do emulatora.

## Resetowanie osiągnięć gry {#reset-a-games-achievements}

Otwórz menu gry, kołem zębatym na jej stronie lub prawym przyciskiem, i wybierz **Zresetuj
osiągnięcia…**. Wszystkie osiągnięcia znów są zablokowane, żebyś mógł przejść grę jeszcze raz, a po
zdobyciu są ogłaszane jako nowe.

<div align="center">
<picture><source srcset="../assets/shot/achievements-800.webp 800w, ../assets/shot/achievements-1280.webp 1280w, ../assets/shot/achievements-1920.webp 1920w, ../assets/shot/achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/achievements.png" width="800" height="493" alt="Strona gry z kołem zębatym, które otwiera jej menu" loading="lazy" decoding="async"></picture><br>
<sub>Koło zębate obok licznika ukończenia otwiera menu gry</sub>
</div>

Potwierdzenie najpierw wymienia pliki, a każdy jest kopiowany do
`%APPDATA%\Achievement Watcher Next\backups\achievements\<appid>\<date>\`. Plik, którego nie da się
skopiować, zostaje bez zmian. Liczniki postępu (`stats.ini`, `stats.bin` i podobne) też są zerowane.

| Źródło | Reset |
|---|---|
| Emulatory Steam (Goldberg / GBE i podobne, Goldberg SocialClub, Uplay R2) | Tak |
| RPCS3, ShadPS4, KytyPS5, Xenia | Tak; sama lista trofeów lub osiągnięć zostaje |
| Emulatory Switcha, TrophyNX, Greeny, profile Xbox 360, większość portów PC | **Nie.** AW Next tylko odczytuje zapis gry lub konsolę. |
| Steam, GOG Galaxy, Ubisoft Connect, EA, Epic, Xbox | **Nie.** Te odblokowania trzyma twoje konto; tylko konto może je wyczyścić. |

**Przywróć kopię zapasową osiągnięć**, w tym samym menu, cofa reset.

## Ponowne zablokowanie jednego osiągnięcia {#re-lock-a-single-achievement}

Kliknij prawym przyciskiem odblokowane osiągnięcie i wybierz **Zablokuj to osiągnięcie ponownie**,
aby zdobyć je jeszcze raz. Pliki są najpierw kopiowane, jak przy resecie. Najpierw zamknij grę:
emulator zapisuje odblokowania przy wyjściu z gry, co cofnęłoby zmianę, więc AW Next odmawia, gdy gra
działa.

Działa to z tekstowymi zapisami emulatorów Steam (Goldberg i GSE, CODEX, RUNE, OnlineFix, RLD!, 3DM,
ALI213, TENOKE, Hoodlum, RAZOR1911, CreamAPI), UniverseLAN, Nemirtingas, Uplay R1 i R2, GreenLuma i
LumaPlay oraz z RPCS3, ShadPS4, Xenia, KytyPS5, portami Xbox 360 i XLLN. Dla zapisów SmartSteamEmu i
SKIDROW użyj **Zresetuj osiągnięcia…**.

## Ukrywanie, usuwanie lub czyszczenie gry {#hide-remove-or-clear-a-game}

| Pozycja | Co się dzieje | Jak cofnąć |
|---|---|---|
| **Ukryj w widoku** | Gra znika z widoków biblioteki i statystyk, ale nadal jest śledzona i nadal powiadamia. | W menu Kolekcje otwórz **Ukryte**, kliknij grę prawym przyciskiem i wybierz **Pokaż ponownie**. |
| **Usuń z AW Next** | Skanowanie ją pomija. Przeznaczone dla narzędzi i folderów, które nie są grami. | **Ustawienia > Ogólne > Usunięte gry**, na samym dole. |
| **Wyczyść dane tej gry…** | Usuwa wszystko, co AW Next wie o grze: zapisy osiągnięć (najpierw kopiowane), czas gry, pamięć podręczną, ustawienia gry i ustawienia emulatora zapisane przez AW Next. | Nie ma czego cofać: następne skanowanie znajdzie ją jako nową grę. |

## Zmiana nazwy gry {#renaming-a-game}

**Ustawienia gry > Zmień nazwę…** w menu prawego przycisku zmienia nazwę, pod którą gra się pokazuje,
także w powiadomieniach i w folderach zrzutów i klipów. Wyszukiwanie wciąż znajduje oryginalną nazwę.
**Przywróć oryginalną nazwę** cofa zmianę. **Ustawienia gry > Sortuj jako…** zmienia tylko miejsce
w kolejności, na przykład „The Witcher 3” pod W.

**Ustawienia > Ogólne > Tytuły gier w moim języku**, domyślnie włączone, pokazuje gry Steam pod
tytułem w twoim języku osiągnięć. Nazwa ustawiona przez ciebie zawsze wygrywa.

## Edycja czasu gry {#editing-a-games-playtime}

**Osiągnięcia i czas gry > Edytuj czas gry…** w menu prawego przycisku zastępuje łączny czas gry.
Wpisz godziny (`12.5`) albo godziny i minuty (`12h30` lub `12:30`). Kolejne sesje się dodają. Gra,
którą masz na Steamie, nigdy nie spada poniżej czasu podanego przez Steam.

## Inny język osiągnięć dla jednej gry {#a-different-achievement-language-for-one-game}

**Ustawienia gry > Język osiągnięć** w menu prawego przycisku pokazuje osiągnięcia i powiadomienia
jednej gry w innym języku. **Taki jak w aplikacji** wraca do ogólnego wyboru.

## Ręczne dodanie gry {#add-a-game-manually}

`+` obok wyszukiwania biblioteki dodaje grę z tytułu i pliku wykonywalnego, z opcjonalną platformą i
AppID Steama. Użyj go dla gry, której nic nie wykrywa. Da się ją uruchomić i liczy czas gry; bez
osiągnięć pokazuje **Brak osiągnięć** i nie wchodzi do statystyk ukończenia. Dodanie AppID później
daje jej osiągnięcia.

## Ręczne ustawienie AppID gry {#set-a-games-appid-by-hand}

Gdy nazwa folderu pasuje do kilku gier Steam i wybrano złą, kliknij grę prawym przyciskiem i wybierz
**Ustaw AppID ręcznie…**. Wybór jest zapamiętany dla tego folderu i zapisany w `steam_appid.txt`;
**Wyczyść ręczne AppID** go cofa. **Popraw plik identyfikatora gry** w Stanie gry robi to samo z
panelu.

## Oznaczenie osiągnięcia jako odblokowanego {#mark-an-achievement-as-unlocked}

Osiągnięcie, którego nie widzi żadne źródło (zdobyte przed instalacją AW Next albo nigdy nie zapisane
przez emulator), można oznaczyć przez **Oznacz jako odblokowane ręcznie** w jego menu prawego
przycisku. **Cofnij ręczne odblokowanie** to cofa. Reset też to czyści. **Oznacz jako odblokowane w dniu…** najpierw pyta o datę i godzinę, a **Zmień datę odblokowania…** poprawia ją później.

## Kroki pod osiągnięciem {#steps-under-an-achievement}

Długie osiągnięcie można podzielić na kroki, które sam piszesz i zaznaczasz. Najedź na nie i otwórz
**Kroki** albo kliknij prawym przyciskiem i wybierz **Dodaj kroki**, potem wpisz krok i naciśnij
Enter. Kroki tylko wypełniają pasek osiągnięcia; odblokowanie nadal przychodzi z gry. Nakładka też je
pokazuje. **Kroki** w nagłówku gry eksportuje listę do udostępnienia albo importuje inną.
**Przeglądaj udostępnione kroki** w tym samym menu pokazuje zestawy, które inni gracze wysłali do
[galerii kroków](../gallery/steps/) dla tej gry, i importuje wybrany; **Udostępnij te kroki** wysyła
tam twoje prosto z aplikacji, z nazwą, opisem i autorem.

## Narzędzia emulatorów i napraw {#emulator-and-repair-tools}

Naprawy emulatorów są na kartach **Steam / GBE Fork** i **Ubisoft / Uplay R1/R2** oraz w menu
**Emulator i narzędzia** każdej gry. Gdy **Sprawdzaj aktualizacje GBE Fork** jest włączone, pobrana
przez AW Next wersja GBE Fork jest aktualizowana w tle, sprawdzana najwyżej raz dziennie. Przewodniki:

- [Konfiguracja Goldberg / GBE](emulator-setup.md) - diagnoza i naprawa emulowanej gry Steam
- [Konfiguracja Uplay, R1 i R2](uplay-r2.md) - odpowiednik dla Ubisoftu
- [Dokumentacja Goldberg / GBE](../goldberg-gbe.md) - formaty plików i reguły wykrywania

**Usuń konfigurację emulatora AW Next** cofa tylko to, co AW Next zapisał w `configs.user.ini` gry,
nigdy twoich wartości, i najpierw pokazuje, co usunie.

**Zastosuj poprawkę osiągnięć GOG (UniverseLAN)…** pojawia się przy grze GOG z dll Galaxy. Instaluje
pasującą wersję UniverseLAN i zostawia oryginalną dll jako kopię.

**Cofnij zmianę emulatora** w [Stanie gry](game-health.md#the-repairs) przywraca oryginalne pliki gry
po naprawie, która je zastąpiła.

> [!WARNING]
> Naprawy robią kopie zapasowe, ale i tak zmieniają pliki gry. Używaj ich tylko z grami, które
> posiadasz.

<div align="center">

[← Dokumentacja](README.md) · [Rozwiązywanie problemów](troubleshooting.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
