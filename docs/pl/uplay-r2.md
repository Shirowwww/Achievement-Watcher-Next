---
title: "Konfiguracja Goldberg Uplay, R1 i R2"
description: "Skonfiguruj osiągnięcia zgodnych gier Ubisoftu za pomocą loaderów Uplay R1 i R2 oraz bezpiecznie je naprawiaj."
---

# Konfiguracja Goldberg Uplay (R1 i R2)

Niektóre gry Ubisoft działają przez loader Goldberg Uplay zamiast przez Ubisoft Connect. AW Next potrafi skonfigurować ten loader tak, aby ich osiągnięcia były zapisywane. Nigdy nie rusza gier zainstalowanych przez oficjalne Ubisoft Connect.

Są dwa rodzaje loadera: **R2** dla gier mniej więcej od 2019 roku, **R1** dla starszych. AW Next ustala, którego używa gra, i naprawia właśnie ten.

> [!WARNING]
> Naprawa zmienia pliki gry. Używaj jej tylko z grami, które posiadasz.

## Naprawa gry {#repair-a-game}

1. Dodaj bibliotekę gry w **Ustawienia > Foldery** i pozwól jej się przeskanować.
2. Otwórz panel **Game Health** gry i przeczytaj **Diagnozuj konfigurację Uplay R1/R2**.
3. Uruchom **Zastosuj poprawkę osiągnięć Ubisoft…**, a potem raz uruchom grę.

Każdy plik zmieniany przez naprawę jest najpierw kopiowany do `<game>\.aw-backups\` i przywracany, jeśli naprawa się nie powiedzie.

**Ustawienia > Ubisoft / Uplay R1/R2** (tryb Zaawansowany) daje te same narzędzia dla wielu gier naraz:

<div align="center">
<picture><source srcset="../assets/shot/uplay-r2-panel-800.webp 800w, ../assets/shot/uplay-r2-panel-1280.webp 1280w, ../assets/shot/uplay-r2-panel.webp 1484w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/uplay-r2-panel.png" width="720" height="535" alt="Ustawienia - Ubisoft / Uplay R2"></picture><br>
<sub>Pliki loadera są sprawdzane, zanim jakakolwiek gra zostanie zmieniona</sub>
</div>

- **Automatycznie naprawiaj nowo wykryte gry**: ten sam przełącznik co w Steam / GBE Fork. Domyślnie wyłączony.
- **Napraw wykryte gry Uplay R1/R2**: naprawia wszystkie wykryte gry naraz, po twoim potwierdzeniu.
- **Importuj lub zastąp DLL** / **Przywróć wbudowane DLL**: użyj własnego loadera albo wróć do tego dołączonego do AW Next. Twój plik musi być działającym loaderem Uplay właściwego typu.

## Łączenie nieznanej gry z jej wydaniem na Steam {#linking-an-unmapped-game-to-its-steam-release}

AW Next używa wydania gry Ubisoft na Steam, aby nazwać jej osiągnięcia, i w większości gier znajduje je sam. Gdy mu się nie uda, kliknij grę prawym przyciskiem i wybierz **Zidentyfikuj grę (ID aplikacji Steam)**. Powiązanie, którego nie da się potwierdzić, jest odrzucane, bo złe dałoby grze listę innej gry. Jednorazowe otwarcie strony osiągnięć gry w Ubisoft Connect może pomóc przy niektórych tytułach, takich jak Brawlhalla czy The Crew 2.

## Gra, która nigdy nie prosi o osiągnięcie {#a-game-that-never-asks-for-an-achievement}

Niektóre gry (na przykład Avatar: Frontiers of Pandora) uważają, że są wylogowane, i nigdy nie proszą o osiągnięcia, więc nic nie jest zapisywane, choć konfiguracja wygląda dobrze. Gdy Game Health to wykryje, proponuje **Włącz osiągnięcia offline**. Dodaje to obok gry klucz zastępczy: nie jest używane żadne konto i nic nigdzie nie jest wysyłane. Nigdy nie jest dodawany sam, bo może zepsuć niektóre gry.

**Po włączeniu uruchom grę raz.** **Wyłącz osiągnięcia offline** usuwa klucz. Dotyczy to tylko loaderów R2.

## Proxy osiągnięć {#the-achievement-proxy}

Niektóre wydania nie przyjmują poprawki Ubisoft: kopia RELOADED, której loader Uplay tylko przekazuje każde wywołanie do cracka, gra sprawdzająca podpis swojego loadera albo konfiguracja, którą poprawka zostawia zepsutą. W takich przypadkach AW Next może zainstalować proxy osiągnięć oparte na [Ubisoft_Ach_Hub](https://github.com/Mofi317/Ubisoft_Ach_Hub) autorstwa Mofiego. Własny loader gry nadal działa: proxy stoi przed nim i kopiuje każde przyznane przez grę osiągnięcie tam, skąd AW Next je odczytuje.

1. Włącz **Ustawienia > Ubisoft / Uplay R1/R2 > Proxy osiągnięć**. Domyślnie jest wyłączone.
2. Otwórz panel **Game Health** gry i wybierz **Skonfiguruj proxy osiągnięć**. AW Next wybiera właściwą wersję dla gry i pobiera ją jeden raz.
3. Uruchom grę i odblokuj osiągnięcie.

**Usuń proxy osiągnięć**, w Game Health lub w menu gry, przywraca oryginalne pliki bez zmian. Jeśli gra z proxy przestanie się uruchamiać, usuń je.

## Osiągnięcia zostają na 0% {#achievements-remain-at-0}

- Po aktualizacji gry uruchom ponownie **Diagnozuj konfigurację Uplay R1/R2**, bo aktualizacje często cofają naprawę.
- Zostaw włączony **Dziennik diagnostyczny** (domyślnie) w **Ustawienia > Ubisoft / Uplay R1/R2**. Loader zapisuje wtedy `upc_r2.log` (lub `upc_r1.log`) obok swojej biblioteki DLL, a Game Health odczytuje z niego, o co prosiła gra.
- Sprawdź `%APPDATA%\Achievement Watcher Next\logs\parser.log`.

Jeśli twój antywirus usunie plik loadera, Game Health to zgłasza i proponuje dopuścić folder oraz przywrócić pliki. Zobacz [pliki emulatora są oznaczane](troubleshooting.md#the-emulator-files-are-flagged).

Szczegóły techniczne są w [opisie Uplay R1/R2](../uplay-reference.md).

<div align="center">

[← Dokumentacja](README.md) · [Rozwiązywanie problemów](troubleshooting.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
