---
title: "Pierwsze kroki"
description: "Zainstaluj Achievement Watcher Next, przejdź przez przewodnik pierwszego uruchomienia, wybierz tryb Prosty lub Zaawansowany, znajdź swoje gry i dbaj o aktualizacje."
---

# Pierwsze kroki

AW Next działa w systemach Windows 10 i 11 oraz Linux (x64). W Linuksie zainstaluj AppImage tak, jak opisuje [Linux i Steam Deck](linux.md), a potem wróć tutaj: wszystko poniżej obowiązuje także tam, z `~/.config/Achievement Watcher Next` zamiast `%APPDATA%\Achievement Watcher Next`.

## Instalacja {#install}

| Krok | Windows 10 i 11 | Linux (x64, beta) |
|---|---|---|
| **Pobierz** | Z [najnowszego wydania](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest): `Achievement.Watcher.Setup.<version>.exe` albo `Achievement.Watcher.Portable.<version>.zip`, aby trzymać dane obok aplikacji | Z tego samego wydania: `Achievement.Watcher.<version>.AppImage` |
| **Uruchom** | Uruchom instalator, a potem otwórz AW Next z menu Start | `chmod +x`, potem uruchom. Wymaga FUSE 2: `libfuse2t64` w Ubuntu 24.04 |
| **Dane** | `%APPDATA%\Achievement Watcher Next` (wersja przenośna używa folderu `data` obok aplikacji) | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> Instalator jest podpisany własnym certyfikatem projektu (`CN=Shirow`), a nie komercyjnym, więc Windows SmartScreen może poprosić o potwierdzenie. Zobacz [Ostrzeżenie antywirusa lub SmartScreen](troubleshooting.md#antivirus-or-smartscreen-warning).

## Pierwsze uruchomienie {#first-launch}

<div align="center">
<picture><source srcset="../assets/shot/onboarding-dialog-800.webp 800w, ../assets/shot/onboarding-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-dialog.png" width="720" height="475" alt="Przewodnik pierwszego uruchomienia: wybór języka i interfejsu Prostego lub Zaawansowanego"></picture><br>
<sub>Sześć kroków: podstawy, profil, gry, źródła, wygląd i powiadomienia oraz podsumowanie</sub>
</div>

Przewodnik pierwszego uruchomienia zadaje kilka pytań:

- **Podstawy**: język (interfejsu i danych gier) oraz interfejs, Prosty albo Zaawansowany (zobacz niżej).
- **Profil**: nazwa wyświetlana w nagłówku, opcjonalny awatar i twoje główne konto Steam.
- **Gry**: to, co AW Next znalazł na tym komputerze. Dodaj folder tylko wtedy, gdy czegoś brakuje.
- **Źródła**: opcjonalne logowania. Możesz je pominąć i połączyć się później w **Ustawienia → Konta**. Wszystko, co zainstalowane, jest już odczytywane, więc **Dostosuj źródła** pozostaje zwinięte.
- **Wygląd i powiadomienia**: motyw i sposób pokazywania osiągnięć, z przyciskiem **Testuj powiadomienie**.
- **Gotowe**: podsumowanie z przyciskiem **Zmień** przy każdym wyborze.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-ready-dialog-800.webp 800w, ../assets/shot/onboarding-ready-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-ready-dialog.png" width="720" height="475" alt="Ostatni krok przewodnika pierwszego uruchomienia, z podsumowaniem i kartami Warto wiedzieć" loading="lazy" decoding="async"></picture><br>
<sub>Ostatni krok: każdy wybór z przyciskiem Zmień, a potem kilka funkcji, które warto znać</sub>
</div>

**Pomiń konfigurację** zachowuje twoje odpowiedzi i rozpoczyna pierwsze skanowanie. **Ustawienia → Ogólne** otwiera przewodnik ponownie.

## Prosty i Zaawansowany {#simple-and-advanced}

Przełączaj w dowolnej chwili przełącznikiem **Interfejs** u góry **Ustawień**.

<div align="center">
<picture><source srcset="../assets/shot/settings-panel-800.webp 800w, ../assets/shot/settings-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/settings-panel.png" width="720" height="529" alt="Ustawienia AW Next" loading="lazy" decoding="async"></picture><br>
<sub>Przełącznik Interfejs jest obok tytułu; pole wyszukiwania przeszukuje wszystkie karty</sub>
</div>

- **Prosty** pokazuje karty na co dzień: Ogólne, Wygląd, Kontroler, Powiadomienia, Presety powiadomień, Przechwytywanie, Źródło, Konta, Konsole i porty, Foldery, Pomoc i Co nowego.
- **Zaawansowany** dodaje karty **Steam / GBE Fork**, **Ubisoft / Uplay R1/R2** i **Zaawansowane** oraz dodatkowe opcje w pozostałych kartach.

Tryb Prosty tylko ukrywa elementy. Śledzenie, skanowanie i powiadomienia działają tak samo, a twoje wartości wciąż tam są, gdy wrócisz. Game Health daje w trybie Prostym krótką ocenę, a w Zaawansowanym dokładne pliki i liczby. Istniejąca instalacja przechodzi na tryb Zaawansowany.

Pole wyszukiwania u góry **Ustawień** przeszukuje wszystkie karty naraz (`Ctrl+F`, aby do niego przejść, `Esc`, aby je wyczyścić). **Ustawienia → Pomoc** odpowiada na typowe pytania z użyciem twojego skrótu, kontrolera i powiadomień, a **Co nowego** obok pokazuje notatki każdej wersji.

## Biblioteka {#the-library}

**Ustawienia → Źródło** pokazuje, skąd pochodzą osiągnięcia; tarcza oznacza oficjalne platformy. Zobacz [Zgodne źródła](sources.md).

Przełącznik między wyszukiwaniem a przyciskiem `+` oferuje sześć widoków: duże karty, pionowe okładki, kompaktową wersję każdego z nich, listę i tabelę szczegółów z czasem gry i ostatnią sesją.

<div align="center">
<picture><source srcset="../assets/shot/library-views-800.webp 800w, ../assets/shot/library-views.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/library-views.png" width="800" height="492" alt="Widok Szczegóły biblioteki z ostatnim osiągnięciem, ostatnią sesją i czasem gry" loading="lazy" decoding="async"></picture><br>
<sub>Widok Szczegóły: ostatnie osiągnięcie, ostatnia sesja i czas gry dla każdej gry</sub>
</div>

**Ustawienia → Wygląd → Kafelki biblioteki** ustala rozmiar i odstępy kafelków oraz to, co każdy pokazuje (nazwę, pasek postępu, ikonę platformy, kropkę stanu, przyciski). Dla gry bez osiągnięć ustawienie **Etykieta „Brak osiągnięć”** wpisuje te słowa na kafelek albo zostawia go pustym. **Ukończone gry** otacza platynową poświatą gry ze 100%.

Kliknij grę prawym przyciskiem, aby zmienić jej nazwę, edytować czas gry albo dodać ją do kolekcji. Nazwa nadana przez ciebie zostaje po kolejnych skanowaniach.

Aby działać na kilku grach, zaznacz je przez Ctrl+klik lub Shift+klik (Esc czyści zaznaczenie), potem kliknij jedną prawym przyciskiem i wybierz **Zresetuj osiągnięcia N gier…**. Najpierw powstaje kopia zapasowa każdej gry. Gry, których osiągnięcia są na twoim koncie sklepu (Steam, Epic, GOG...), są pomijane, a nic nie jest resetowane, gdy gra jest uruchomiona.

### Kolekcje {#collections}

Kolekcje to twoje własne grupy gier. Kliknij grę prawym przyciskiem, wybierz **Kolekcje** i zaznacz jedną albo utwórz nową. Przycisk kolekcji obok filtra zainstalowanych gier pokazuje jedną kolekcję naraz, a liczby profilu się do niej dostosowują.

<div align="center">
<img src="../assets/shot/collections-flow.webp" width="800" height="493" alt="Tworzenie kolekcji Ulubione, dodawanie do niej gry z menu prawego przycisku, a potem wybór jej w menu filtra, tak że biblioteka i sumy profilu ograniczają się do jej gier" loading="lazy"><br>
<sub>Utwórz kolekcję, dodaj gry z ich menu prawego przycisku, a potem filtruj według niej bibliotekę</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/collections-panel-800.webp 800w, ../assets/shot/collections-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/collections-panel.png" width="800" height="289" alt="Biblioteka przefiltrowana do kolekcji Ulubione, a liczby profilu liczą tylko jej gry" loading="lazy" decoding="async"></picture><br>
<sub>Przeglądanie jednej kolekcji: przycisk przyjmuje jej ikonę i kolor, a sumy liczą tylko jej gry</sub>
</div>

**Edytuj kolekcję…** w menu przycisku zmienia nazwę, kolor, ikonę lub obraz albo usuwa kolekcję. Jej gry zostają w bibliotece.

<div align="center">
<picture><source srcset="../assets/shot/collection-editor.webp 550w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/collection-editor.png" width="360" height="337" alt="Edytor kolekcji z nazwą, kolorem, ikoną i obrazem" loading="lazy" decoding="async"></picture><br>
<sub>Edytor kolekcji</sub>
</div>

### Statystyki biblioteki {#library-stats}

Okrągły przycisk obok wskaźnika ukończenia w nagłówku profilu otwiera **Statystyki biblioteki**: ukończenie, odblokowane i zablokowane osiągnięcia, średnią na grę, czas gry, trofea i jeden wiersz na platformę. Strzałka obok zwija nagłówek profilu do jednego wiersza.

<div align="center">
<picture><source srcset="../assets/shot/stats-overview-800.webp 800w, ../assets/shot/stats-overview.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-overview.png" width="800" height="514" alt="Panel Statystyki biblioteki: ogólne ukończenie, odblokowane i zablokowane osiągnięcia, średnia na grę i czas gry" loading="lazy" decoding="async"></picture><br>
<sub>Przegląd: ukończenie, liczniki, średnia na grę i czas gry</sub>
</div>

**Trofea** liczy platynę za każdą ukończoną grę i ocenia twoje pozostałe osiągnięcia według rzadkości (zobacz [tryb trofeów](notifications.md#trophy-mode)). **Gry z platyną** pokazuje, co ukończyłeś i kiedy, a **Najrzadsze osiągnięcia** najtrudniejsze, jakie masz.

<div align="center">
<picture><source srcset="../assets/shot/stats-trophies-800.webp 800w, ../assets/shot/stats-trophies.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-trophies.png" width="800" height="514" alt="Liczba trofeów, gry z platyną, najrzadsze osiągnięcia i tabela według platform" loading="lazy" decoding="async"></picture><br>
<sub>Trofea, gry z platyną, najrzadsze osiągnięcia i sumy według platform</sub>
</div>

## Motywy {#themes}

**Ustawienia → Wygląd** koloruje całą aplikację i nakładkę w grze. Wybierz jeden z trzynastu motywów i zmień dowolny kolor w edytorze poniżej: każda część okna może mieć kolor, gradient albo, w przypadku dużych powierzchni, obraz.

Zmiany widać od razu, ale zapisują się dopiero po **Zapisz motyw**: zostaw nazwę, aby zastąpić ten motyw, albo wpisz nową. **Resetuj wszystko** cofa twoje zmiany.

**Eksportuj motyw…** zapisuje motyw w jednym pliku `.awtheme` do udostępnienia (wbudowany motyw najpierw zapisz pod własną nazwą). **Importuj motyw…** pokazuje podgląd przed instalacją, a **Usuń motyw** go usuwa. Plik motywu zawiera tylko kolory i obrazy, więc nie może niczego uruchomić. Motywy innych osób są w [galerii motywów](../gallery/themes/), a jak udostępnić własny, wyjaśniają [Galerie społeczności](community-galleries.md).

## Znajdowanie gier i zapisów {#find-games-and-saves}

AW Next sam znajduje większość gier. Jeśli jakiejś brakuje, otwórz **Ustawienia → Foldery**:

- **Inteligentne wyszukiwanie** szuka na każdym dysku bibliotek gier („Games”, „Jeux”, „Repacks”, „Emulators” i tych samych słów w innych językach), folderów zapisanych przez twoje launchery (`D:\Epic Games`, `D:\XboxGames`...) oraz w folderze Pobrane, gdzie zostawia tylko foldery, które naprawdę zawierają grę. Pokazuje, co znalazło, i niczego nie dodaje bez twojej zgody.
- **Dodaj folder** obserwuje wybrany przez ciebie folder.
- **Generuj konfiguracje** uruchamia pełniejsze skanowanie.

Jeśli folder zostanie odrzucony, wybierz ten, który bezpośrednio zawiera foldery zapisów, foldery AppID, `steam_settings` albo ustawienia emulatora. [Rozwiązywanie problemów](troubleshooting.md#a-game-is-missing) wymienia pierwsze kroki. Jeśli gra została dopasowana do złej gry Steam, kliknij ją prawym przyciskiem i wybierz **Ustaw AppID ręcznie…** (zobacz [Ręczne ustawianie AppID gry](advanced.md#set-a-games-appid-by-hand)).

Klucz Steam Web API nie jest potrzebny: listy osiągnięć pochodzą z publicznych źródeł i zostają na twoim komputerze, więc później biblioteka działa offline ([jak](sources.md#steam-metadata-without-an-api-key)).

## Powiadomienia i Game Health {#notifications-and-game-health}

**Ustawienia → Powiadomienia** wybiera, jak pokazują się osiągnięcia: **Automatycznie** (domyślnie: w grze, gdy to możliwe, a w przeciwnym razie jako powiadomienie systemu Windows), **Nakładka w grze**, **Powiadomienie systemu Windows** lub **Oba**. Jeśli tryb Nie przeszkadzać w Windows ukrywa je podczas gry, włącz **Powiadomienia priorytetowe**. Zobacz [Powiadomienia](notifications.md).

Gdy gra sprawia problemy, przycisk **narzędzi** na jej kafelku otwiera **Game Health**: mówi, czy AW Next widzi grę i jej osiągnięcia, i proponuje pasujące naprawy (zobacz [Game Health](game-health.md)). Aby zagrać w grę od zera, użyj [Resetu osiągnięć](advanced.md#reset-a-games-achievements), który najpierw robi kopię wszystkiego.

## Zasobnik i autostart {#tray-and-startup}

Po zamknięciu okna AW Next zostaje w zasobniku systemowym i dalej śledzi osiągnięcia i czas gry. **Ustawienia → Ogólne** decyduje, czy uruchamia się z Windows. Aby wyjść, użyj menu ikony.

## Aktualizacje i istniejące dane {#updates-and-existing-data}

AW Next sprawdza nowe wersje na GitHubie, nigdy w trakcie gry. Nowa wersja zapowiada się powiadomieniem i przyciskiem na pasku tytułu. Kliknij jedno z nich, aby zobaczyć zmiany, a potem wybierz **Zaktualizuj teraz**, **Później** albo **Pomiń tę wersję**; nic nie jest pobierane przed twoim wyborem. Jeśli gra jest uruchomiona, instalacja czeka na jej zamknięcie. **Ustawienia → Sprawdź aktualizacje** sprawdza od razu. W Linuksie zobacz [Aktualizacje w Linuksie](linux.md#updates).

### Wersje nightly {#nightly-builds}

Wersje nightly (`X.Y.Z-nightly.N`) przynoszą poprawki i nowości przed kolejnym wydaniem, ale są mniej przetestowane. Są na [stronie wydań w GitHubie](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), oznaczone jako **Pre-release**, oraz na kanale #nightly [serwera Discord](https://discord.gg/DjTMrDsXTh).

**Ustawienia → Ogólne → Kanał aktualizacji** przełącza między **Stabilny** a **Nightly**. Powrót do **Stabilny** od razu proponuje najnowsze wydanie, a twoje dane zostają bez zmian.

Aktualizacja zachowuje wszystko w `%APPDATA%\Achievement Watcher Next`. Przy pierwszym uruchomieniu AW Next importuje też wcześniejszą instalację, nie zmieniając jej:

| Przechodzisz z | Importowane z |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

Przenoszone są ustawienia, presety, motywy, okładki, czas gry i kopie zapasowe, a zrzuty ekranu trafiają do `Pictures\Achievement Watcher Next`, chyba że wybrałeś inny folder.

Przy odinstalowaniu opcja (domyślnie wyłączona) usuwa też twoje ustawienia i dane (`--delete-app-data` przy cichej deinstalacji). Jeśli aktualizacja ciągle zawodzi na tym samym pliku, **Ustawienia → Zaawansowane → Wyczyść pamięci podręczne** usuwa tylko pliki, które można pobrać ponownie (pliki aktualizacji, listy osiągnięć i ikony Steam i Ubisoft, narzędzia do naprawy emulatorów); ustawienia, zapisy i kopie zapasowe zostają.

---

**Dalej:** [Zgodne źródła](sources.md): co AW Next potrafi odczytać i czego potrzebuje każde źródło.

*Na skróty: [Powiadomienia](notifications.md) · [Game Health](game-health.md) · [Konfiguracja Goldberg / GBE](emulator-setup.md) · [Rozwiązywanie problemów](troubleshooting.md)*

<div align="center">

[← Dokumentacja](README.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
