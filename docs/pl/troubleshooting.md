---
title: "Rozwiązywanie problemów"
description: "Rozwiązania dla brakujących gier, błędnego postępu, powiadomień, które się nie pojawiają, czasu gry oraz ostrzeżeń programu antywirusowego lub SmartScreen."
---

# Rozwiązywanie problemów

Każdy problem poniżej ma własną sekcję, z kontrolami w kolejności, w jakiej warto je sprawdzać.

## Zacznij tutaj {#start-here}

- Problem dotyczy jednej gry? Otwórz najpierw panel **[Game Health](game-health.md)** tej gry. Mówi, czy AW Next widzi grę, odczytuje jej osiągnięcia i ogłasza jej odblokowania, oraz proponuje pasujące naprawy. Większość problemów z jedną grą kończy się tutaj.
- Problem dotyczy całej aplikacji? Czytaj dalej. **Ustawienia > Pomoc** pokazuje pierwsze kroki w sekcji *Coś nie działa*.
- Masz pytanie? Zapytaj na [serwerze Discord](https://discord.gg/DjTMrDsXTh).

W Linuksie typowe problemy (AppImage się nie uruchamia, prośba o pęk kluczy, skrót nakładki w Wayland) są opisane w [Linux i Steam Deck](linux.md#install), a dzienniki są w `~/.config/Achievement Watcher Next/logs`.

## Otwieranie dzienników i danych lokalnych {#open-logs-and-local-data}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Ustawienia - Zaawansowane, diagnostyka"></picture><br>
<sub>Wersje aplikacji i szybki dostęp do dzienników, danych i aktualizacji</sub>
</div>

**Ustawienia > Zaawansowane > Diagnostyka** otwiera folder dzienników lub danych. Karta **Zaawansowane** pojawia się tylko w trybie Zaawansowanym: przełącz **Interfejs** u góry **Ustawień** (zobacz [Prosty i Zaawansowany](getting-started.md#simple-and-advanced)).

Dzienniki są w:

```text
%APPDATA%\Achievement Watcher Next\logs
```

Do zgłoszenia błędu użyj **Eksportuj dzienniki (.zip)** w tej samej karcie. Działa przy uruchomionej aplikacji, dodaje wersje aplikacji i systemu oraz zastępuje twoją nazwę użytkownika Windows, klucze i hasła znacznikami. Mimo to przejrzyj pliki przed publikacją: folder nazwany twoim imieniem zostaje bez zmian.

Każdy plik dziennika przechodzi do `<name>.log.1` po przekroczeniu 2 MB, więc poprzednia sesja jest jeszcze dostępna po awarii. Każde uruchomienie zaczyna się blokiem `[diag]` z tym, czego potrzebuje zgłoszenie błędu (wersje, ścieżki, język, motyw i każdy ekran):

```text
===== session 2026-08-11T00:53:31.890Z pid=19276 =====
[diag] app: Achievement Watcher 3.10.0 (packaged)
[diag] runtime: electron 43.4.0 · chrome 150.0.7871.224 · node 24.18.1 · v8 15.0
[diag] display: 3056414223 1080x1920 @1x work=1080x1872 rotation=270
[diag] display: 3933707034 (primary) 2048x1152 @1.25x work=2048x1104 rotation=0
```

Jeśli okno otwiera się w złym rozmiarze lub miejscu, kolejne wiersze `[MainWindow]` zapisują, gdzie było okno przy każdym pokazaniu, przesunięciu, zmianie rozmiaru lub zamknięciu.

## Brakuje gry {#a-game-is-missing}

1. W **Ustawienia > Źródło** (lub **Konsole i porty**) sprawdź, czy źródło gry jest włączone.
2. W **Ustawienia > Foldery** uruchom **Inteligentne wyszukiwanie**, a potem **Generuj konfiguracje**, aby przeskanować wszystko.
3. Jeśli gra jest w nietypowym miejscu, dodaj ręcznie jej bibliotekę lub folder zapisów.
4. Wyłącz **Pokaż tylko zainstalowane gry**: gra może być znana, ale już niezainstalowana.
5. Grę emulowaną uruchom raz, aby utworzyła folder zapisów.

Gra, której nazwy nie znaleziono w sieci, i tak się pojawia, pod lokalną nazwą lub AppID Steam, i uzupełnia się przy kolejnym skanowaniu.

## Osiągnięcia zostają zablokowane lub na 0% {#achievements-stay-locked-or-show-0}

Brak pliku odblokowań oznacza 0%, nawet przy pełnej liście osiągnięć. Otwórz panel **[Game Health](game-health.md)** gry: wskazuje brakujący element i proponuje naprawę. Jeśli grałeś na innym komputerze, połącz konto Steam (zobacz [Połączone konta](sources.md#connected-accounts)).

### Dopasowano złą grę {#the-wrong-game-was-matched}

Kliknij ją prawym przyciskiem i wybierz **Ustaw AppID ręcznie…**; **Wyczyść ręczne AppID** to cofa. Zobacz [Ręczne ustawianie AppID gry](advanced.md#set-a-games-appid-by-hand).

### Działa z przycisku Graj, ale nie ze skrótu Steam {#it-works-from-the-play-button-but-not-from-a-steam-shortcut}

Gra dodana do Steam jako gra spoza Steam potrzebuje pliku `steam_appid.txt` w folderze startowym skrótu (Uruchom w), w przeciwnym razie jej osiągnięcia są zapisywane pod innym numerem. Game Health to wykrywa i zapisuje tam plik.

### Crack sceny nic nie zapisuje {#a-scene-crack-records-nothing}

Niektóre cracki nigdy nie zapisują osiągnięć. Po godzinie gry bez żadnego wpisu Game Health to zgłasza i może zainstalować w zamian obsługiwany emulator, a później to cofnąć.

W przypadku RUNE zwykłą przyczyną jest `achievements.ini`, który nie wymienia wszystkich osiągnięć: RUNE zapisuje tylko te, które wymienia jego lista, a niektóre gry czytają tę listę, zanim cokolwiek odblokują. Przy włączonym **Automatycznie naprawiaj nowo wykryte gry** skanowanie dodaje brakujące, gdy żadna gra nie działa; w przeciwnym razie Game Health proponuje **Uzupełnij listę osiągnięć**, co zachowuje crack.

### Halo: Campaign Evolved i The Crew Motorfest nic nie zapisują offline {#halo-campaign-evolved-and-the-crew-motorfest-record-nothing-offline}

Ich osiągnięcia przyznają serwery wydawcy, więc żaden crack ani emulator nie może ich zapisać.

### Gra z Nemirtingas Epic nic nie zapisuje {#a-nemirtingas-epic-game-records-nothing}

Panel Game Health gry ma wiersz **Emulator Epic**.

1. `SavePath` emulatora musi mieć wartość `"appdata"`.
2. Niektóre gry potrzebują też argumentów uruchamiania Epic: wiersz proponuje wtedy **Dodaj argumenty startowe Epic**.
3. Jeśli gra wyłącza się przy starcie, wyłącz nakładkę emulatora (`"Plugins": { "Overlay": { "Enabled": false } }`).

### Gra Ubisoft dostaje naprawę Steam {#a-ubisoft-game-gets-the-steam-repair}

Uruchom nowe skanowanie folderów i sprawdź ikonę źródła. Jeśli nadal jest źle, zgłoś to z `parser.log` i nazwą folderu gry.

Więcej kroków: [Konfiguracja Goldberg i GBE Fork](emulator-setup.md#common-problems) i [Konfiguracja Goldberg Uplay R2](uplay-r2.md#achievements-remain-at-0).

### Poprawka Ubisoft odrzuca grę RELOADED {#the-ubisoft-fix-refuses-a-reloaded-game}

Jej loader Uplay tylko przekazuje każde wywołanie do emulatora Ubisoft samego cracka, więc jego zastąpienie uniemożliwiłoby uruchomienie gry i poprawka go nie rusza. Zamiast tego włącz proxy osiągnięć i skonfiguruj je w Game Health: zobacz [proxy osiągnięć](uplay-r2.md#the-achievement-proxy).

## Brakuje nazw, opisów lub grafik {#names-descriptions-or-artwork-are-missing}

- Odśwież przy połączeniu z siecią, aby AW Next spróbował ponownie.
- Sprawdź, czy gra ma właściwe AppID Steam: złe przynosi dane innej gry.
- Użyj opcji okładki gry, aby spróbować ponownie lub wybrać własny obraz.

Karta zatytułowana liczbą to AppID Steam, którego nazwy jeszcze nie znaleziono; kolejne skanowanie to naprawi. Ukryte opisy pozostają ukryte, gdy żadne źródło ich nie ma.

Jeśli aktualizacja gry dodała osiągnięcia albo część opisów jest w innym języku, kliknij grę prawym przyciskiem > **Odśwież dane gry**. Dla całej biblioteki użyj **Ustawienia > Zaawansowane > Ponownie sprawdź listy osiągnięć**: inaczej listy sprawdzają się tylko co 3 dni.

## Powiadomienia się nie pojawiają {#notifications-do-not-appear}

1. Przeczytaj wiersz Powiadomienia w panelu **Game Health** gry: mówi, jak wysłano ostatnie powiadomienie i dlaczego.
2. Wypróbuj przyciski testowe w **Ustawienia > Powiadomienia**.
3. Sprawdź tryb wyświetlania i preset. W trybie **Automatycznie** brakujące okienko w grze jest często celowo zastępowane powiadomieniem systemu Windows: zobacz [Powiadomienia](notifications.md#how-automatic-decides).
4. Sprawdź, czy Windows pozwala na powiadomienia AW Next.
5. Jeśli dzieje się to tylko podczas gry, włącz **Powiadomienia priorytetowe** w **Ustawienia > Powiadomienia** i zaakceptuj prośbę Windows.
6. Spróbuj gry w oknie bez ramki zamiast wyłącznego trybu pełnoekranowego.

Jeśli biblioteka się aktualizuje, ale powiadomienie się nie pojawia, problem dotyczy powiadomienia. Jeśli biblioteka też się nie zmienia, najpierw sprawdź źródło gry.

## Źródło przeglądarki OBS jest puste {#the-obs-browser-source-stays-empty}

1. Kliknij **Podgląd** w **Ustawienia > Przechwytywanie > Źródło przeglądarki OBS** albo otwórz `http://127.0.0.1:8082/obs/?test=1`. Jeśli co dziesięć sekund pojawia się przykładowa karta, AW Next działa, a problem leży w ustawieniach źródła w OBS.
2. Zupełnie nic: inny program albo drugi AW Next używa portu 8082.
3. Pusta strona między osiągnięciami jest normalna.
4. Sprawdź, czy **Lokalna transmisja (port 8082)** jest włączona w **Ustawienia > Powiadomienia > Integracje**.

Zobacz [Pokazywanie osiągnięć na streamie (OBS)](notifications.md#show-unlocks-on-stream-obs).

## Gra nie uruchamia się z przycisku Graj {#a-game-will-not-start-from-the-play-button}

Niektóre gry wymagają uprawnień administratora, a Windows odmawia uruchomienia ich w zwykły sposób (`EACCES` w dziennikach). AW Next pokazuje wtedy monit Windows (UAC) tylko dla gry; potwierdź go, a gra się uruchomi. Jeśli to też zawiedzie, AW Next proponuje ponowienie jako administrator. Zamknięcie monitu po prostu anuluje uruchomienie.

## Czas gry nie jest liczony {#playtime-is-not-tracked}

AW Next śledzi plik wykonywalny gry. Jeśli zamiast niego startuje launcher lub program o innej nazwie, kliknij grę prawym przyciskiem, otwórz jej ustawienia, wybierz plik wykonywalny, który pozostaje otwarty podczas gry, i uruchom grę ponownie.

Aby poprawić błędną sumę, użyj **Osiągnięcia i czas gry > Edytuj czas gry…** (zobacz [Edycja czasu gry](advanced.md#editing-a-games-playtime)).

## Trofea PlayStation się nie importują {#playstation-trophies-do-not-import}

- *Sesja PlayStation wygasła*: połącz konto ponownie w **Ustawienia > Konta**.
- *PlayStation prosi o zwolnienie* lub *Wstrzymane przez PlayStation*: Sony ogranicza liczbę zapytań. Kliknij **Odśwież teraz** kilka minut później; import będzie kontynuowany od miejsca przerwania.
- *Na tym koncie nie ma jeszcze listy trofeów*: konto nie ma trofeów do importu.

## Aktualizacja się zawiesza lub jest odrzucana {#an-update-is-stuck-or-refused}

Jeśli pobieranie ciągle zawodzi na tym samym pliku, użyj **Ustawienia > Zaawansowane > Wyczyść pamięci podręczne**, a potem ponownie sprawdź aktualizacje. Usuwane są tylko pliki, które można pobrać ponownie.

### Aktualizacja odrzucona {#update-refused}

Każda aktualizacja jest sprawdzana certyfikatem podpisu projektu przed instalacją. Odrzucenie prawie zawsze oznacza, że plik został uszkodzony lub zmieniony: wyczyść pamięci podręczne jak wyżej albo pobierz ponownie z [oficjalnej strony wydań](https://github.com/Shirowwww/Achievement-Watcher-Next/releases).

## Ostrzeżenie antywirusa lub SmartScreen {#antivirus-or-smartscreen-warning}

Wydania są podpisane własnym certyfikatem projektu (`CN=Shirow`), a nie certyfikatem publicznego urzędu, więc Windows SmartScreen może ostrzegać. Nigdy nie musisz instalować certyfikatu, a AW Next instaluje aktualizację tylko z dokładnie tym podpisem. Pobieraj tylko z [oficjalnej strony wydań](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). Nigdy nie wyłączaj ochrony systemu; zgłoś producentowi antywirusa jako fałszywy alarm plik z oficjalnego wydania, który trafił do kwarantanny.

### Samodzielne sprawdzenie wydania {#checking-a-release-yourself}

Każdy opublikowany instalator można znaleźć w VirusTotal po jego SHA-256:

```powershell
Get-FileHash "Achievement.Watcher.Setup.3.13.3.exe" -Algorithm SHA256
```

Otwórz `https://www.virustotal.com/gui/file/<the hash it prints>`. Dla bieżącego wydania to
[instalator 3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195)
(`337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195`).

Kilka wykryć w wersji zawierającej pliki emulatora to fałszywy alarm opisany niżej. Liczy się to, że skrót zgadza się z opublikowanym plikiem.

### Pliki emulatora są oznaczane {#the-emulator-files-are-flagged}

To fałszywy alarm. Aby zapisywać osiągnięcia bez uruchomionego sklepu, gra potrzebuje pliku zastępczego: emulatora Steam (GBE Fork) albo loadera Ubisoft. Antywirusy obserwują właśnie to.

Te pliki są zapisywane tylko wtedy, gdy:

| Ty | Co jest zapisywane |
|---|---|
| Uruchamiasz naprawę, z menu gry lub z Ustawień | emulator lub loader, w folderze tej gry |
| Otwierasz **Ustawienia > Ubisoft / Uplay R1/R2** | dołączone loadery, w pamięci podręcznej AW Next |
| Włączasz **Automatycznie naprawiaj nowo wykryte gry** | to samo, podczas skanowania, dla każdej gry, która tego potrzebuje |
| Konfigurujesz proxy osiągnięć w grze Ubisoft | biblioteki DLL proxy, pobrane raz do pamięci podręcznej AW Next, a potem do folderu tej gry |

Uruchomienie AW Next nie zapisuje żadnego z nich. Automatyczna naprawa jest domyślnie wyłączona i ostrzega przed startem, z możliwością dodania wykluczenia w Windows Defender.

Jeśli plik trafi do kwarantanny, AW Next to zgłasza z przyciskiem dopuszczenia folderu w Windows Defender i drugim do przywrócenia plików. **Ustawienia > Ubisoft / Uplay R1/R2 > Przywróć wbudowane DLL** także przywraca loadery w dowolnej chwili.

Dopuść plik wskazany przez antywirus albo wyklucz `%APPDATA%\Achievement Watcher Next\cache`. Jeśli kopia w folderze gry wciąż znika, wyklucz też ten folder. Windows Defender może nazwać pobierany GBE Fork `Trojan:Win32/Suschil!rfn`: to ten sam fałszywy alarm.

Oba są projektami open source: emulator Steam pochodzi z [oficjalnych wydań GSE Fork](https://github.com/Detanup01/gbe_fork), a loadery Ubisoft są w `app/resources/uplayR1/` i `app/resources/uplayR2/` w repozytorium. AW Next porównuje je ze znanymi sumami kontrolnymi, zanim naprawa ich użyje. Proxy osiągnięć jest budowane z `tools/uplay-proxy/` (Ubisoft_Ach_Hub autorstwa Mofiego), dołączane do wydań AW Next i sprawdzane tak samo.

### Antywirus reaguje podczas działania AW Next {#an-antivirus-reacts-while-aw-next-runs}

Niektóre antywirusy (Kaspersky, Bitdefender) oceniają, co program robi. Jeśli twój zareaguje, zanotuj dokładną nazwę wykrycia i zgłoś plik jako fałszywy alarm. Dla Kaspersky użyj [opentip.kaspersky.com](https://opentip.kaspersky.com): znajdź plik, a potem **Submit to reanalyze**.

## Okno się nie otwiera {#the-window-does-not-open}

- Kliknij ikonę w zasobniku, na wypadek gdyby aplikacja uruchomiła się ukryta.
- Zakończ zawieszony proces AW Next w Menedżerze zadań i uruchom go ponownie.
- Jeśli w zmiennych środowiskowych jest ustawione `ELECTRON_RUN_AS_NODE` (robią to niektóre narzędzia programistyczne), usuń je: sprawia, że AW Next uruchamia się bez okna.
- Jeśli okno pojawia się na dość długo, spróbuj **Ustawienia > Ogólne > Wyłącz akcelerację sprzętową**.
- Sprawdź `renderer.log` i `Achievement Watcher.log`, aby znaleźć pierwszy błąd.

## Start z nowym profilem {#start-with-a-fresh-profile}

Tylko po zrobieniu kopii tego, co chcesz zachować:

1. Zamknij AW Next z zasobnika.
2. Zmień nazwę `%APPDATA%\Achievement Watcher Next` na `Achievement Watcher Next.backup`.
3. Uruchom aplikację i spróbuj ponownie.

Jeśli problem zniknie, skopiuj z powrotem tylko to, czego potrzebujesz. Zmiana nazwy zostawia drogę powrotu; usunięcie nie.

## Zgłaszanie problemu {#report-the-problem}

Najpierw przeszukaj [istniejące zgłoszenia](https://github.com/Shirowwww/Achievement-Watcher-Next/issues). Jeśli żadne nie pasuje, otwórz nowe z wersją aplikacji, wersją Windows, źródłem, którego dotyczy problem, krokami i wyeksportowanymi dziennikami.

---

**Zobacz też:** [FAQ](faq.md) z krótkimi odpowiedziami · [Narzędzia zaawansowane](advanced.md) do konserwacji, pamięci podręcznych i resetów · [Game Health](game-health.md) przy problemach z jedną grą.

Szczegóły techniczne: [opis Goldberg/GBE](../goldberg-gbe.md) i [Architektura](../architecture.md).

<div align="center">

[← Dokumentacja](README.md) · [Pierwsze kroki](getting-started.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
