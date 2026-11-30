---
title: "Przewodnik po kontrolerze"
description: "Steruj Achievement Watcher Next i jego nakładką w grze za pomocą kontrolera Xbox, PlayStation lub Switch i poczuj odblokowanie dzięki wibracji."
---

# Przewodnik po kontrolerze (gamepadzie)

Gamepad może sterować głównym oknem i nakładką w grze. Oba ustawia się w **Ustawienia → Kontroler**.

<div align="center">
<picture><source srcset="../assets/shot/controller-panel-800.webp 800w, ../assets/shot/controller-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/controller-panel.png" width="720" height="529" alt="Ustawienia - Kontroler"></picture><br>
<sub>Nawigacja po nakładce i aplikacji, układ oraz przypisania przycisków dla poszczególnych skrótów</sub>
</div>

## Dwa przełączniki {#the-two-switches}

| Ustawienie | Domyślnie | Czego dotyczy |
|---|---|---|
| **Steruj aplikacją kontrolerem** | Włączone | Główne okno: biblioteka, strony gier, ustawienia i wyszukiwanie. |
| **Sterowanie nakładką w grze za pomocą kontrolera** | Wyłączone | Nakładka podczas gry. |

## Skróty w skrócie {#shortcuts-at-a-glance}

Przyciski mają tu nazwy z Xboxa; aplikacja pokazuje je w wybranym układzie.

<div align="center">
<img src="../assets/img/controller-map.svg" width="700" height="422" alt="Gamepad z domyślnymi skrótami: LT otwiera Stan gry, RT uruchamia grę, LB i RB zmieniają kartę ustawień, krzyżak przesuwa fokus, A potwierdza, B anuluje, X wyszukuje, Y i Start otwierają Ustawienia, a do tego trzy kombinacje nakładki" loading="lazy">
</div>

| Skrót | Domyślnie | Gdzie |
|---|---|---|
| Otwórz / zamknij nakładkę | **Back + Start + LB** | W grze |
| Przełącz nawigację po nakładce | **LB + X** | Nakładka otwarta |
| Przesuwaj i przewijaj nakładkę | **LB + RB** (przytrzymane) | Nakładka otwarta |
| Potwierdź | **A** | Aplikacja + nakładka |
| Wstecz / anuluj | **B** | Aplikacja + nakładka |
| Przenieś fokus do pola wyszukiwania | **X** | Aplikacja + nakładka |
| Otwórz Ustawienia / opcje nakładki | **Y** | Aplikacja + nakładka |
| Otwórz Ustawienia | **Start** | Aplikacja |
| Uruchom wybraną grę | **RT** | Aplikacja, biblioteka |
| Otwórz Stan gry dla wybranej gry | **LT** | Aplikacja, biblioteka |
| Poprzednia / następna karta ustawień | **LB** / **RB** | Aplikacja, Ustawienia otwarte |
| Przewiń stronę | **LB** / **RB** | Aplikacja, Ustawienia zamknięte |

Skrót nakładki wymaga trzech przycisków, żeby nie zadziałał przypadkiem w grze. Każdy skrót nakładki
można zmienić i przypisać do niego od jednego do trzech przycisków.

## Opcje {#options}

- **Układ kontrolera**: wyświetlane nazwy przycisków. **Auto** dopasowuje się do podłączonego pada;
  pozostałe to **Xbox**, **PlayStation** i **Switch**.
- **Backend kontrolera**: **Auto** wybiera sam, **XInput** działa z największą liczbą padów,
  **GameInput** pasuje do nowszych wersji Windows.
- **Przypisania**: od jednego do trzech przycisków na skrót. Dwa skróty mogą dzielić przycisk. Skrót
  otwierający nakładkę przyjmuje też przycisk **Guide**; dwa pozostałe skróty nakładki nie.
- **Skup na nakładce po otwarciu**: wiele gier pauzuje, gdy nakładka przejmuje fokus. Domyślnie
  wyłączone.
- **Wyślij Esc do gry przy otwieraniu kontrolerem**: naciska Esc w grze tuż przed otwarciem nakładki,
  żeby wiele gier zapauzowało lub otworzyło menu. Domyślnie wyłączone.

## Okno aplikacji {#app-window}

Naciśnij dowolny przycisk w głównym oknie, a pojawi się ramka fokusu. Krzyżak lub lewa gałka ją
przesuwa, a skróty powyżej działają. W bibliotece **A** otwiera wybraną grę. **B** najpierw opuszcza
pole tekstowe, potem cofa. Ruch myszą lub naciśnięcie klawisza oddaje sterowanie myszy i klawiaturze.

## Nakładka w grze {#in-game-overlay}

**LB + X** włącza nawigację w otwartej nakładce: w nagłówku pojawia się mała odznaka **UI**, krzyżak
lub lewa gałka przesuwa fokus, **X** przechodzi do wyszukiwania, a **Y** otwiera opcje. Resztę opisuje
[przewodnik po nakładce](overlay.md).

> [!IMPORTANT]
> Windows nie pozwala innej aplikacji zatrzymać kontrolera tylko dla siebie, więc gra może dalej
> reagować na przyciski, gdy nakładka jest otwarta. Aby zapauzować grę, włącz **Skup na nakładce po
> otwarciu** albo **Wyślij Esc do gry przy otwieraniu kontrolerem**.

## Obsługiwane pady {#supported-pads}

Kontrolery Xbox, PlayStation DualShock 4 i DualSense oraz kontrolery Switch Pro. Pady PlayStation i
Switch nie potrzebują dodatkowego sterownika.

## Gdy kontroler nie jest wykrywany {#when-a-controller-is-not-detected}

1. Sprawdź, czy włączony jest właściwy przełącznik: aplikacja i nakładka mają osobne.
2. Ustaw backend na **XInput**.
3. Sprawdź pad w panelu kontrolerów gier Windows (`joy.cpl`). Jeśli Windows go nie widzi, AW Next też
   nie.
4. Do zgłoszenia błędu dodaj `debugLogging = true` w sekcji `[controller]` pliku
   `%APPDATA%\Achievement Watcher Next\cfg\options.ini`, uruchom ponownie, a potem to usuń: dziennik
   szybko rośnie.

## W Linuksie {#on-linux}

Skróty działają tak samo. Gdy działa Steam Input, AW Next czyta tylko wirtualne pady Steama, żeby
jedno naciśnięcie nie liczyło się podwójnie. Steam Deck opisuje
[Linux i Steam Deck](linux.md#steam-deck).

---

**Dalej:** [Stan gry](game-health.md) - panel każdej gry, który mówi, dlaczego gra jest śledzona albo nie.

<div align="center">

[← Dokumentacja](README.md) · [Przewodnik po nakładce](overlay.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
