---
title: "Lista osiągnięć w grze (nakładka)"
description: "Lista osiągnięć w grze otwierana skrótem Ctrl+Shift+K: wyszukiwanie, filtry, rzadkość, ukryte opisy i personalizacja."
---

# Lista osiągnięć w grze (nakładka)

Nakładka pokazuje listę osiągnięć bieżącej gry nad grą: nazwy, opisy, stan, daty odblokowania i
postęp. Przeciągnij ją za nagłówek; zostaje na wierzchu.

<div align="center">
<picture><source srcset="../assets/shot/overlay-800.webp 800w, ../assets/shot/overlay.webp 900w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/overlay.png" width="360" height="640" alt="Lista osiągnięć nakładki w grze"></picture><br>
<sub>Kolumny stanu, rzadkości i daty, z wyszukiwaniem i filtrami</sub>
</div>

## Jak otworzyć listę osiągnięć w grze? {#how-do-i-open-the-achievement-list-in-a-game}

Naciśnij `Ctrl+Shift+K`, gdy działa obsługiwana gra, i ponownie, aby zamknąć listę. Na kontrolerze
domyślny skrót to **Back + Start + LB**.

W Linuksie z Wayland gra działająca w natywnym oknie Wayland nigdy nie przekazuje klawisza do
AW Next. Przypisz zamiast tego `~/.local/bin/achievement-watcher --toggle-overlay` do klawisza w
ustawieniach klawiatury swojego pulpitu. Zobacz [Skrót nakładki](linux.md#overlay-shortcut).

## Czy nakładka to to samo co okienko odblokowania? {#is-the-overlay-the-same-as-the-unlock-popup}

Nie. Okienko pojawia się samo na kilka sekund, gdy coś się odblokuje, a jego wygląd to preset (zobacz
[Powiadomienia](notifications.md)). Nakładka to pełna lista jednej gry, którą sam otwierasz i
zamykasz.

## Co pokazuje {#what-it-shows}

- Liczbę odblokowanych osiągnięć i procent ukończenia.
- Jeden wiersz na osiągnięcie z jego stanem (`Odblokowane` lub `Zablokowane`), datą odblokowania i
  paskiem postępu dla osiągnięć z licznikiem.
- Odznakę rzadkości (`★ 12.3%`), gdy znany jest odsetek odblokowań, w kolorze złota, srebra lub
  brązu dla rzadkich. **Ustawienia > Ogólne > Odznaki rzadkości** zmienia sposób oceniania.
- Najpierw przypięte osiągnięcia. Mała pinezka w zablokowanym wierszu przypina go lub odpina; znika,
  gdy osiągnięcie zostanie odblokowane.
- Pod **Odblokowane** przyciski zrzutu ekranu i klipu z tego odblokowania, jeśli istnieją.

## Ukryte osiągnięcia {#hidden-achievements}

Ukryte osiągnięcie, którego nie masz, ma zasłonięty opis: *Ukryte - kliknij, aby pokazać*. Kliknij
go albo naciśnij **A** na kontrolerze, aby odsłonić tylko ten jeden. Wyszukiwanie pomija zasłonięte
opisy.

<div align="center">
<picture><source srcset="../assets/shot/overlay-hidden-800.webp 800w, ../assets/shot/overlay-hidden-1280.webp 1280w, ../assets/shot/overlay-hidden.webp 1848w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/overlay-hidden.png" width="560" height="485" alt="Lista nakładki dwa razy: ukryte opisy zasłonięte, potem jeden odsłonięty" loading="lazy" decoding="async"></picture><br>
<sub>Przed i po kliknięciu „We've all been there before...”: odsłonięty jest tylko ten opis</sub>
</div>

## Wyszukiwanie i filtry {#search-and-filters}

- Pole wyszukiwania filtruje po nazwie i opisie w trakcie pisania. `/` przenosi do niego, `Esc` je
  czyści.
- **Wszystkie**, **Odblokowane**, **Zablokowane** i **W trakcie** filtrują listę.
- Kliknij nagłówek **Rzadkość**, **Data** lub **Stan**, aby sortować; drugie kliknięcie odwraca
  kolejność, trzecie przywraca zwykłą.

## Kontroler (gamepad) {#controller-gamepad}

Włącz **Sterowanie nakładką w grze za pomocą kontrolera** w **Ustawienia > Kontroler**. Wtedy
**Back + Start + LB** otwiera lub zamyka nakładkę, **LB + X** pozwala się po niej poruszać, a
przytrzymanie **LB + RB** przesuwa ją lewą gałką i przewija prawą. Każdy skrót można zmienić.
Szczegóły są w [przewodniku po kontrolerze](controller.md).

## Personalizacja {#customization}

Przycisk **⚙** w nagłówku nakładki otwiera jej opcje:

- **Akcent**: pięć kolorów, własny albo **Użyj motywu aplikacji**, aby pasował do głównego okna.
- **Gęstość**, **Rozmiar ikony** i **Zbliżenie** (od 80% do 125%).
- **Przezroczystość**: od 20% do 100% dla tła panelu.
- Przełączniki pokazujące lub ukrywające pasek statystyk, paski postępu, odznaki rzadkości i opisy.

Zmiany działają od razu i są zapisywane. **Przywróć domyślne** przywraca pierwotny wygląd. Opcje
działają też z klawiatury.

## Skróty klawiszowe (nakładka otwarta) {#keyboard-shortcuts-overlay-open}

- `Ctrl+Alt+Shift+strzałki` - przesuwa nakładkę.
- `Ctrl+Alt+Shift+1` … `5` - ustawia ją w stałej pozycji.
- `Ctrl+Alt+Shift+C` - przepuszcza kliknięcia do gry; naciśnij ponownie, aby je odzyskać.
- `Ctrl+Alt+Shift+F` - oddaje jej klawiaturę do wyszukiwania i menu; naciśnij ponownie, aby oddać klawiaturę grze.

**Skrót myszy nakładki** i **Skrót klawiatury nakładki** w **Ustawienia > Ogólne** zmieniają dwa ostatnie.

## Uwagi {#notes}

- Nakładka używa języka aplikacji.
- Po pierwszym otwarciu czeka gotowa w tle przez 5 minut, więc otwiera się ponownie niemal od razu.
- Tekst osiągnięć jest tylko wyświetlany, nigdy uruchamiany.

<div align="center">

[← Dokumentacja](README.md) · [Przewodnik po powiadomieniach](notifications.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
