---
title: "Presety powiadomień"
description: "Wygląd okna odblokowania: dziesięć wbudowanych presetów, karta Presety powiadomień i udostępnianie własnych plików .awpreset."
---

# Presety powiadomień

**Preset** to wygląd okienka, które pojawia się nad grą: układ, kolory, ruch i sposób pokazania rzadkiego odblokowania lub 100%. Wybierz go w **Ustawienia > Powiadomienia > Ustawienie** (przycisk siatki obok pokazuje wszystkie jako obrazy), stwórz własny w **Ustawienia > Presety powiadomień** albo zaimportuj czyjś.

> [!NOTE]
> Presety stylizują tylko okienko. Gdy **Typ powiadomienia** to *Powiadomienie systemu Windows*, nie są używane, a karta Presety powiadomień jest ukryta.

## Wbudowane presety {#the-bundled-presets}

| Preset | Jak wygląda |
| --- | --- |
| **AW Next** | Domyślny: kolory aplikacji, pasek akcentu po lewej, okrągła ikona i nazwa gry nad osiągnięciem. |
| **Steam Modern** | Granatowa karta z logo Steam za tekstem, wysuwająca się od dołu. |
| **Steam Original** | Kopia okienka, które dziś rysuje klient Steam. |
| **Epic Games** | Płaski i neutralny, z jedną linią przy lewej krawędzi. |
| **PlayStation** | Długi szaro-czarny panel konsoli z pulsującym logo PlayStation po prawej. |
| **Xbox** | Ciemna pigułka z zielonym pierścieniem obiegającym ikonę. |
| **Cover** | Obraz gry jako tło, z największym tekstem w zestawie. |
| **Glass** | Przezroczysty i spokojny, bez koloru aż do rzadkiego lub 100% odblokowania. |
| **Arcade** | Zielony na czarnym jak stary terminal. Rzadkie odblokowanie zmienia się na bursztyn. |
| **Slim** | O połowę niższy od innych, na czystej czerni, dla ekranów OLED. |

Wszystkie presety mają tę samą szerokość, więc zmiana nigdy nie przesuwa okienka w bok.

### Cztery stany każdego presetu {#the-four-states-every-preset-draws}

| Stan | Jak wygląda |
| --- | --- |
| **Normalny** | Własny kolor presetu. |
| **Rzadkie** | Złoto przy 5% lub mniej, srebro do 10%, brąz do 15% (progi w **Ustawienia > Ogólne > Progi rzadkości**), z odsetkiem odblokowań na karcie. |
| **100% ukończenia** | Jaśniejszy wygląd z podwójną krawędzią. |
| **Postęp** | Pasek postępu z etykietą `obecny/maks - %`. |

Każda konsola może mieć własny preset i dźwięk w **Ustawienia > Powiadomienia > Emulatory i recomp**. Preset odtwarza dźwięk wybrany na karcie Powiadomienia, chyba że ma własny (zobacz [Udostępnianie presetu](#share-a-preset)). **Nieprzezroczystość** na karcie Powiadomienia ustala, jak przezroczyste jest okienko.

> [!NOTE]
> Starsze nazwy nadal działają: `Shirow`, `Default`, `Midnight` i `xqjan` stają się **AW Next**, `Steam` staje się **Steam Modern**, `PS4` i `PS5 enhanced` **PlayStation**, `Xbox 360` i `Xbox One` **Xbox**, `Game Cover` i `Sunset` **Cover**, `Clean`, `Modern` i `Smooth Pop` **Glass**, `Neon Future` i `LAZ0RBOX` **Arcade**, a społecznościowe `ArmsofGod`, `Epic Preset` i `mudoss` stają się **Pantheon**, **Onyx** i **Outline**. `Hexagon`, `Indiana` i `TigerDX Award` wracają do **AW Next**. Twój preset o jednej z tych nazw ma pierwszeństwo.

## Stwórz własny {#design-your-own}

Edytor to karta **Ustawienia > Presety powiadomień**. Wszystko ustawia się zwykłymi kontrolkami: bez kodu i bez plików do edycji.

1. Wybierz punkt wyjścia albo kliknij **Zaskocz mnie**.
2. Zmieniaj kontrolki, patrząc na podgląd na żywo.
3. Kliknij **Utwórz ustawienie**. Wcześniej nic nie jest zapisywane.

<div align="center">
<picture><source srcset="../assets/shot/notification-preset-panel-800.webp 800w, ../assets/shot/notification-preset-panel-1280.webp 1280w, ../assets/shot/notification-preset-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notification-preset-panel.png" width="720" height="529" alt="Presety powiadomień"></picture><br>
<sub>Zacznij od gotowego projektu i kształtuj go pod podglądem prawdziwego okienka na żywo, który zostaje na ekranie podczas przewijania kontrolek</sub>
</div>

### Punkty wyjścia {#starting-points}

Pierwszy rząd ma czternaście gotowych projektów (*Classic*, *Aurora*, *Neon*, *Cover*, *Minimal*, *Console*, *Terminal*, *Slate*, *Paper*, *Ember*, *Frost*, *Poster*, *Pixel* i *Ribbon*). Wybranie jednego ustawia wszystkie kontrolki naraz; zostaw go albo zmień. **Zaskocz mnie** tworzy losowy projekt. **Duplikuj** zachowuje obecny projekt pod nową nazwą, więc **Utwórz ustawienie** dodaje preset zamiast zastąpić ten, od którego zacząłeś.

### Podgląd {#the-preview}

Podgląd to prawdziwe okienko i zostaje u góry, gdy kontrolki się przewijają.

| Kontrolka | Co pokazuje |
| --- | --- |
| **Karta** | Okienko w jego własnym rozmiarze. |
| **Porównaj** | Wszystkie stany obok siebie, razem z dwoma okienkami czasu gry. |
| **Ekran** | Okienko na udawanym ekranie (od 720p do 4K), w prawdziwym rozmiarze i położeniu. Tam można zmienić **Położenie** i **Skalę**. |
| **Normalny / Rzadkie / 100% / Postęp** | Który stan pokazać. **Początek gry** i **Koniec gry** pokazują okienka czasu gry, z twoimi słowami, jeśli je wpisałeś (Ustawienia > Powiadomienia > Czas gry). |
| **Odtwórz** | Odtwarza raz wejście, pokaz i wyjście okienka. |
| **Tło** | Na czym leży okienko: nic, ciemna scena, jasna albo obraz z twojej biblioteki. |

Pole nad grupami filtruje kontrolki w trakcie pisania. **Ctrl+Z** i **Ctrl+Y** cofają i ponawiają.

### Kontrolki {#the-controls}

W trybie **Prosty** zaawansowana część każdej grupy jest ukryta.

| Grupa | Co obejmuje |
| --- | --- |
| **Układ i rozmiar** | Położenie ikony, wyrównanie tekstu, szerokość, odstępy i to, czy pokazać nazwę gry. |
| **Tekst** | Czcionka (jedna z pięciu albo własny plik TTF, OTF, WOFF lub WOFF2 do 4 MB), rozmiary, liczba wierszy i kolory. W trybie zaawansowanym: grubość, wielkie litery, odstępy, cień i obrys. |
| **Kolory i tło** | Kolor, gradient, obraz gry (baner ze sklepu albo szeroki obraz bez tytułu) albo własny, przyciemniony lub rozmyty za tekstem, oraz kolor tekstu, akcent i nieprzezroczystość. W trybie zaawansowanym tekstura i powolne przybliżanie obrazu, dopóki widać okienko. |
| **Ikona** | Rozmiar i kształt (zaokrąglony kwadrat, koło, squircle, sześciokąt lub romb), a w trybie zaawansowanym ramka i poświata. **Logo** (PNG, JPEG, GIF, WebP lub BMP, do 5 MB) może leżeć za tekstem. |
| **Obramowanie i rogi** | Zaokrąglenie rogów, pasek akcentu lub obrys i ich grubość. |
| **Cień i poświata** | Głębia cienia, poświata i to, czy pulsuje podczas pokazu. |
| **Animacja i czas** | Skąd okienko wchodzi i dokąd wychodzi, i jak długo zostaje. W trybie zaawansowanym: odległość, szybkość i krzywe. |
| **Rzadkie i 100%** | Kolory dla rzadkich i 100%, zabarwienie całej karty, pasek postępu i odznaka z odsetkiem odblokowań. W trybie zaawansowanym: poziomy srebrny i brązowy oraz kłódka dla ukrytych osiągnięć. |
| **Dźwięk** | Dźwięk tylko dla tego presetu. Zostaw **Ustawienie aplikacji**, aby użyć dźwięku z karty Powiadomienia. |

| Przycisk | Co robi |
| --- | --- |
| **Podgląd** | Pokazuje projekt jako prawdziwe okienko na ekranie, bez zapisywania. |
| **Utwórz ustawienie** | Zapisuje i wybiera go. Gdy nazwa pasuje do twojego presetu, zmienia się w **Zaktualizuj ustawienie** i go zastępuje. |
| **Edytuj ustawienie** | Wczytuje jeden z twoich presetów z powrotem do kontrolek. |
| **Resetuj** | Przywraca kontrolki do domyślnego projektu. Na dysku nic się nie zmienia. |
| **Zmień nazwę** / **Usuń** | Pojawiają się po wczytaniu twojego presetu. Ustawienia, które go używały, przechodzą na nową nazwę. |
| **Eksportuj** / **Importuj** | Przenoszą preset na inny PC: zobacz [Udostępnianie presetu](#share-a-preset). |

Edytować i usuwać można tylko presety zrobione w edytorze; wbudowane nigdy się nie zmieniają. Twoje presety są w `%APPDATA%\Achievement Watcher Next\presets\Users Presets` i przetrwają aktualizacje.

### Edytor układu {#the-layout-editor}

**Edytor** pod podglądem otwiera projekt na pełnym ekranie: karta w środku, jej warstwy po lewej, ustawienia zaznaczonego elementu po prawej.

<div align="center">
<picture><source srcset="../assets/shot/preset-editor-800.webp 800w, ../assets/shot/preset-editor-1280.webp 1280w, ../assets/shot/preset-editor-1920.webp 1920w, ../assets/shot/preset-editor.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/preset-editor.png" width="800" height="493" alt="Edytor układu: u góry narzędzia do dodawania elementów, po lewej warstwy, w środku karta z wyborem stanu i tła pod nią, po prawej ustawienia" loading="lazy" decoding="async"></picture><br>
<sub>Edytor układu: warstwy po lewej, karta w środku, ustawienia po prawej</sub>
</div>

- Przeciągnij, aby przesunąć, pociągnij róg, aby zmienić rozmiar, użyj okrągłego uchwytu, aby obrócić.
- **?** pokazuje wszystkie skróty i powtarza krótki przewodnik.

| | Co robi |
| --- | --- |
| **Dodaj** | Tekst, obraz, prostokąt, elipsę, linię albo ikonę (puchar, medal, korona, gwiazda i inne). GIF lub animowany WebP (do 5 MB) odtwarza się na karcie. |
| **Obraz z gry** | Logo, okładka, baner albo ikona gry, w której odblokowano osiągnięcie. Każda gra pokazuje swoje; gdy nie ma logo, miejsce zostaje puste. |
| **Ruchome światło** | Światło biegnące wzdłuż krawędzi karty albo dowolnego prostokąta lub elipsy, z wybraną prędkością. Przyjmuje kolor stopnia albo Twój i trzyma się krawędzi, gdy długi opis powiększa kartę. |
| **Słowa okienka** | Tekst może zawierać `{game}`, `{title}`, `{detail}`, `{rarity}`, `{tier}`, `{unlocked}`, `{total}`, `{dlc}`, `{level}`, `{rank}` i `{xp}`, zastępowane nazwą gry, osiągnięciem, jego opisem, odsetkiem odblokowań, stopniem, liczbą zdobytych osiągnięć i liczbą wszystkich w grze, nazwą DLC, poziomem profilu, rangą profilu lub punktami, które daje. Trzy ostatnie pozostają puste, dopóki w ustawieniach nie włączysz opcji **Poziom profilu**. |
| **Wypełnienie i efekty** | Kolor, gradient albo kolor poziomu okienka (brąz, srebro lub złoto). Cień, poświata, zaokrąglone rogi, przerywane linie, odbicie lustrzane. Kształt ustawiony jako **przezroczysty** wycina dziurę w karcie. |
| **Jeden stan naraz** | **Edycja: wszystkie** zmienia element dla każdego stanu; **Edycja: tylko złoto** (lub pokazany stan) tylko dla tego. Wybór pozostaje przy przejściu do innego elementu i podąża za pokazanym stanem, dopóki nie wybierzesz „wszystkie”. **Widoczny** działa tak samo, więc korona może pojawiać się tylko przy złocie. |
| **Ruch** | Jak wchodzi każdy element (zanikanie, wznoszenie, zoom, pisanie i inne), po jakim opóźnieniu i czy dalej się rusza (pulsowanie, unoszenie, obrót, połysk). **Oś czasu** na dole pokazuje i ustawia, kiedy wchodzi każdy z nich. |
| **Warstwy** | Oko ukrywa element, kłódka go blokuje, strzałki zmieniają kolejność. **Shift** lub **Ctrl** + klik zaznacza kilka; **Ctrl+C** i **Ctrl+V** je kopiują, także do innego presetu. |

## Dostosowanie wbudowanego presetu {#customize-a-bundled-preset}

**Dostosuj ustawienie** (tryb Zaawansowany) u góry edytora zmienia kilka rzeczy we wbudowanym presecie: **tło**, **kolor tekstu**, **akcent**, **obramowanie**, **poświatę**, **czcionkę** i **logo**. Zaznacz, co chcesz zmienić. Zapisywane są tylko twoje zmiany, na wierzchu wbudowanego presetu, więc gdy aktualizacja go ulepszy, ulepszy też twoją wersję.

<div align="center">
<picture><source srcset="../assets/shot/preset-customize-panel-800.webp 800w, ../assets/shot/preset-customize-panel-1280.webp 1280w, ../assets/shot/preset-customize-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/preset-customize-panel.png" width="720" height="529" alt="Dostosowywanie presetu AW Next własnym plikiem czcionki i logo, z podglądem na żywo" loading="lazy" decoding="async"></picture><br>
<sub>AW Next z własnym plikiem czcionki i logo w prawym górnym rogu: zmieniają się tylko zaznaczone sekcje</sub>
</div>

- Działa z wbudowanymi presetami, które rysują standardową kartę. Presety społeczności (Batman, Onyx, Outline i inne) mają własne układy i nie są proponowane.
- Dostosowanego presetu nie da się wyeksportować. Aby udostępnić projekt, zrób go w edytorze.
- Źródło przeglądarki OBS pokazuje wbudowany preset bez twoich zmian.
- Duża poświata lub szerokie obramowanie mogą zostać ucięte przy krawędzi okienka.

## Import motywu ze Steam Achievement Notifier {#import-a-theme-from-steam-achievement-notifier}

Motywy ze **Steam Achievement Notifier** (SAN) przechodzą w całości i wyglądają oraz poruszają się jak w SAN. Importują je dwa przyciski na karcie **Presety powiadomień**:

- **Importuj motyw SAN** czyta jeden plik `.san` albo `usertheme.json` motywu, który SAN już rozpakował.
- **Importuj z SAN na tym PC** importuje wszystkie motywy zapisane w SAN na tym PC. Cztery używane motywy (zwykły, półrzadki, rzadki i 100%) stają się jednym presetem, `SAN - <theme name>` (nazwa motywu), a każdy inny motyw osobnym presetem. Ponowne uruchomienie aktualizuje je zamiast dodawać kopie.

Preset zawiera obrazy, czcionkę i dźwięki motywu, więc SAN nie jest już potrzebny, i można go wyeksportować jako `.awpreset`. **Edytuj ustawienie** pokazuje własne ustawienia motywu dla poziomu w podglądzie (karta, tło, tekst, poświata, obrys i ikona), z **Rysowany przez**, aby rysować ten poziom innym zaimportowanym motywem SAN, oraz **Obraz trofeum**, aby podążać za poziomem albo zawsze pokazywać jeden kolor. **Wróć do zaimportowanego motywu** cofa twoje zmiany.

To, której karty SAN używa powiadomienie, zależy od twoich ustawień rzadkości w AW Next. Dźwięk rzadkiego lub 100% wybrany w AW Next wygrywa z dźwiękiem motywu, a położenie i rozmiar pochodzą z karty **Powiadomienia**. Po imporcie raport wymienia to, czego nie dało się przenieść.

### Co jest sprawdzane przed instalacją {#what-is-checked-before-anything-is-installed}

Plik motywu pochodzi z cudzego PC, więc przechodzi te same kontrole co `.awpreset`: nic z niego nie jest uruchamiane, wyciągane są tylko obrazy, czcionki i dźwięki w limitach rozmiaru, a nieudany import zostawia twoje presety nietknięte.

## Udostępnianie presetu {#share-a-preset}

**Eksportuj** i **Importuj** na karcie **Presety powiadomień** przenoszą preset jako jeden plik `.awpreset`, z jego obrazami, czcionkami i dźwiękiem.

[Galeria presetów](../gallery/) zbiera takie pliki: **Galeria presetów** ją otwiera, a **Opublikuj w galerii…** wysyła własny z aplikacji. Czym musi być zgłoszenie, opisują [Galerie społeczności](community-galleries.md).

**Eksportuj** zapisuje to, co pokazuje karta, pod nazwą z pola **Nazwa**, nawet jeśli jeszcze go nie utworzyłeś. Nic z twojego PC nie idzie razem z nim: żadna ścieżka, nazwa konta ani ustawienie.

**Importuj** sprawdza plik i go instaluje. Jeśli nazwa jest zajęta, wybierz **Zachowaj oba** (import dostaje nazwę `Nazwa (2)`) albo **Zastąp**. Zaimportowany preset jest wybierany i pojawia się w **Edytuj ustawienie**, skąd możesz go ponownie wyeksportować lub usunąć.

### Co jest sprawdzane przed instalacją {#what-is-checked-before-anything-is-installed-1}

Cały plik jest odrzucany, nigdy nie instalowany w połowie, gdy:

- nie jest pakietem presetu albo brakuje jego pliku opisu lub jest uszkodzony;
- wymaga nowszego AW Next;
- zawiera program, skrypt lub cokolwiek spoza `preset/` i `sounds/`;
- ścieżka w środku wskazuje poza własny folder.

Nic z pakietu nie jest uruchamiane podczas sprawdzania. Preset jest potem pokazywany w tym samym odizolowanym oknie co wbudowany.

### Co zawiera pakiet {#what-a-package-contains}

```text
manifest.json     name, description, author, version, tags, format version,
                  minimum AW Next version, and the designer settings
preset/           index.html, style.css, images and fonts (relative paths only)
sounds/           optional audio, added to your sound list on import
```

Import nigdy nie zmienia wybranego dźwięku i nigdy nie nadpisuje twojego: inny plik o tej samej nazwie trafia jako `name (2)`. Pole `author` jest wypełniane tylko wtedy, gdy sam wpisałeś swoje imię w presecie.

<div align="center">

[← Dokumentacja](README.md) · [Powiadomienia](notifications.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
