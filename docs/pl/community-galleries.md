---
title: "Galerie społeczności"
description: "Weź preset powiadomień lub motyw stworzony przez kogoś innego albo wyślij własny do galerii społeczności."
---

# Galerie społeczności

Dwie galerie, te same zasady.

| | | |
|---|---|---|
| [Galeria presetów](../gallery/) | `.awpreset` | Okno powiadomienia: układ, krój pisma, kolory, ruch i dźwięk |
| [Galeria motywów](../gallery/themes/) | `.awtheme` | Reszta aplikacji: okno, pasek tytułu, biblioteka, listy osiągnięć, ustawienia i nakładka |

Aby z jakiegoś skorzystać, pobierz plik i użyj **Ustawienia > Presety powiadomień > Importuj** albo
**Ustawienia > Wygląd > Importuj**. **Galeria presetów** w pierwszym i **Galeria motywów** w drugim
otwierają te strony z aplikacji. Ta strona wyjaśnia, jak wysłać własny.

## Wysyłanie {#sending-one}

Z aplikacji **Opublikuj w galerii…** obok Eksportuj wysyła plik, który zapisałby Eksportuj, gdy
aplikacja sprawdzi go czytnikiem samej galerii: wypełnij nazwę, opis i autora, potem naciśnij
**Opublikuj**. Wbudowany motyw trzeba najpierw zapisać pod własną nazwą. Ze strony nic nie opuszcza
przeglądarki, dopóki nie naciśniesz **Opublikuj**:

1. **Wyeksportuj go**: **Ustawienia > Presety powiadomień > Eksportuj** dla presetu, **Ustawienia >
   Wygląd > Eksportuj** dla motywu. Plik ma już nazwę, opis, wersję i etykiety.
2. **Wybierz plik** w panelu wysyłania na stronie galerii albo upuść go tam.
3. **Sprawdź, co powie karta**: **nazwę**, jednowierszowy **opis**, **etykiety** i **autorstwo**,
   uzupełnione z pliku. Wymagana jest tylko nazwa. Wpisz etykietę i naciśnij Enter, aby ją dodać;
   kliknij ją, aby usunąć.
4. **Naciśnij Opublikuj.** Trwa to kilka sekund, bo powstaje obraz. Nic nie pojawia się w galerii,
   zanim nie zatwierdzi tego opiekun.

Opiekun widzi twoje cztery pola obok obrazu, zanim cokolwiek zostanie opublikowane.

| | Preset | Motyw |
|---|---|---|
| Plik | najwyżej 4 MB | najwyżej 8 MB |
| Tempo | Pięć zgłoszeń na godzinę, presety i motywy łącznie | |

## Obrazu nie wysyłasz ty {#the-picture-is-not-yours-to-send}

Nie możesz dołączyć zrzutu ekranu. Galeria tworzy obraz z twojego pliku.

Dla **presetu** rysuje okienko w każdym stanie: zwykłe odblokowanie, brąz, srebro i złoto, 100% oraz
krok postępu. Karta pokazuje jeden naraz, ze strzałkami do przełączania, więc sprawdź wszystkie sześć
podczas projektowania.

Dla **motywu** rysuje ten sam wycinek okna AW Next, który Ustawienia pokazują przed importem. Wycinek
używa zmyślonego tekstu, więc karta nigdy nie pokaże twojej biblioteki, konta ani plików.

## Co zawiera plik {#what-travels-in-a-file}

**`.awpreset`** zawiera sam preset, jego obrazy, czcionki i dźwięk oraz ustawienia edytora.
**`.awtheme`** zawiera kolory, gradienty, ustawienia efektów i wybrany obraz tła, nic więcej. Żaden z
nich nie mówi nic o twoim PC. Pełny format motywu opisuje [format `.awtheme`](../awtheme-format.md).

**Motywu w arkuszu stylów nie da się wyeksportować.** Plik `.css` umieszczony w
`%APPDATA%\Achievement Watcher Next\themes` nie jest `.awtheme`; udostępnij sam plik `.css`.

## Tła i inne zasoby {#backgrounds-and-other-assets}

Wszystko w pliku trafia do każdego, kto go pobierze, więc musisz mieć prawo to udostępnić:

- Własna grafika albo coś, na co pozwala licencja. Znaleziona tapeta lub kupiona czcionka zwykle nie.
- Żadnych logo, znaków wodnych ani tekstu wtopionego w obraz.
- Nic, co źle wyglądałoby jako tapeta w pracy.

Motyw złożony tylko z kolorów najłatwiej przyjąć.

## Autorstwo i licencja {#credit-and-licence}

Nazwa na karcie to treść pola **Autorstwo**. Na początku jest tam autor zapisany w pliku; zmień go
albo wyczyść pole, aby nie było nazwy. Opiekun może dodać link do twojego profilu.

**Wszystko w galeriach jest publikowane na licencji
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).** Wysyłając plik, zgadzasz się na to i
potwierdzasz, że to twoja praca.

## Co jest sprawdzane {#what-is-checked}

Każdy plik przechodzi te same kontrole co import w aplikacji (format, wersja, ścieżki, typy i rozmiary
plików), więc nie da się opublikować niczego, co aplikacja by odrzuciła. Galeria wymaga ponadto:

| | |
|---|---|
| Nazwa pliku | Tworzona z podanej nazwy: małe litery, cyfry i myślniki, od 2 do 48 znaków |
| Plik | 4 MB dla presetu, 8 MB dla motywu |
| Obraz | Tworzony przez galerię, najwyżej 500 KB na stan |
| Nazwa | Niepowtarzalna w swojej galerii |

Nic z pliku nie jest uruchamiane podczas sprawdzania, a strona zawsze pokazuje tylko obraz.

## Co jest odrzucane {#what-gets-refused}

- Cudza praca, chyba że autor się zgodził i go podajesz.
- Obrazy lub czcionki, których nie wolno ci udostępniać.
- Okienko udające coś innego: okno systemowe, reklamę, adres do odwiedzenia.
- Reklama, logo lub wezwanie do działania w obrazie tła.
- Kolory, przy których tekst jest nieczytelny.
- Prawie kopia czegoś, co już jest w galerii.

Odrzucony plik wysłany ponownie zostaje rozpoznany i nie trafia do kolejki drugi raz.

## Aktualizacja lub usunięcie twojego {#updating-or-removing-yours}

Wyślij nowszy plik w ten sam sposób, z wyższą wersją, i napisz w opisie, że zastępuje wcześniejszą
kartę. Aby usunąć wpis,
[otwórz zgłoszenie](https://github.com/Shirowwww/Achievement-Watcher-Next/issues/new/choose) i napisz,
o którą kartę chodzi.

## Gdy panelu nie ma {#when-the-panel-is-not-there}

Serwer galerii nie odpowiada. Wszystko, co jest w galerii, nadal można pobrać; tylko wysyłanie musi
poczekać, spróbuj później. Nie trzeba niczego instalować.

## Kroki osiągnięć {#achievement-steps}

[Galeria kroków](../gallery/steps/) zbiera kroki, które inni gracze napisali pod osiągnięciami jednej
gry. W AW Next otwórz grę, potem **Kroki > Przeglądaj udostępnione kroki**, żeby zobaczyć zestawy dla
tej gry i zaimportować jeden; **Kroki > Udostępnij te kroki** wysyła twoje prosto z aplikacji, z nazwą,
opisem i autorem.
Na stronie otwórz grę, żeby przeczytać kroki każdego autora pod jej osiągnięciami; **Importuj w AW
Next** otwiera aplikację, która sama pobiera ten zestaw z galerii i pyta, zanim cokolwiek doda.

Zestaw to zwykły tekst: nie powstaje żaden obraz i nic w nim się nie uruchamia. Przechodzi przez ten
sam czytnik co **Importuj kroki**, najwyżej 512 KB, liczy się do tych samych pięciu zgłoszeń na godzinę
i czeka na opiekuna jak reszta.

## Motywy ze Steam Achievement Notifier {#themes-from-steam-achievement-notifier}

Motywy SAN nie są tu publikowane. Ludzie przekazują sobie pliki `.san` bezpośrednio, SAN nie ma listy,
do której można by linkować, a motywy należą do tych, którzy je zrobili.

AW Next potrafi czytać twoje: **Ustawienia > Presety powiadomień > Importuj motyw SAN** czyta plik
`.san`, a **Importuj z SAN na tym PC** czyta motywy zapisane w SAN. Motyw staje się presetem AW Next;
zobacz [Presety](presets.md#import-a-theme-from-steam-achievement-notifier). Jeśli to twoja praca,
wyeksportuj ten preset i wyślij go jak każdy inny.

- [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier)

<div align="center">

[← Dokumentacja](README.md) · [Galeria presetów](../gallery/) · [Galeria motywów](../gallery/themes/) · [Galeria kroków](../gallery/steps/) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
