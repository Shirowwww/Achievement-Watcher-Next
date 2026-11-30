---
title: "Konfiguracja osiągnięć Goldberg i GBE Fork"
description: "Zdiagnozuj lub napraw emulowaną grę Steam z Goldberg albo GBE Fork, z kopią zapasową i potwierdzeniem przed każdym zapisem."
---

# Konfiguracja osiągnięć z Goldberg i GBE Fork

Goldberg i GBE Fork to emulatory Steam: zastępują Steam i zapisują każde osiągnięcie do pliku zapisu. AW Next odczytuje te zapisy i pokazuje okienko nad grą. Potrafi też sprawdzić i naprawić konfigurację emulatora gry, gdy czegoś brakuje.

## Jak dostawać powiadomienia o osiągnięciach z Goldberg lub GBE Fork? {#how-do-i-get-achievement-notifications-with-goldberg-or-gbe-fork}

1. Dodaj grę lub jej bibliotekę w **Ustawienia → Foldery** albo uruchom **Inteligentne wyszukiwanie**.
2. Jeśli gra zostaje na 0%, kliknij ją prawym przyciskiem i wybierz **Diagnozuj emulator** albo otwórz jej panel [Game Health](game-health.md).
3. Przeczytaj raport, a potem użyj **Zastosuj poprawkę emulatora…**, jeśli proponuje naprawę.
4. Uruchom grę, odblokuj osiągnięcie i w razie potrzeby odśwież AW Next.

Nic nie jest zapisywane w folderze gry, dopóki nie poprosisz o naprawę.

> [!WARNING]
> Narzędzia naprawy zmieniają pliki w folderze gry. Używaj ich tylko z grami, które posiadasz, i zrób własną kopię, jeśli gra jest dla ciebie ważna.

## Schemat i zapis to różne pliki {#schema-and-save-files-are-different}

Dwa różne pliki nazywają się `achievements.json`:

| | Plik schematu | Plik zapisu |
|---|---|---|
| Gdzie | `<game>\steam_settings\achievements.json` | `%APPDATA%\GSE Saves\<appid>\achievements.json` (lub `Goldberg SteamEmu Saves`) |
| Zawiera | Nazwy, opisy i ikony osiągnięć | Które osiągnięcia odblokowałeś |
| Gdy brakuje | AW Next może pobrać listę skądinąd | Gra pokazuje 0% do pierwszego osiągnięcia |

Sam plik schematu nie oznacza, że coś jest odblokowane, a zapis bez osiągnięć to normalne 0%. Jeśli emulator zapisuje gdzie indziej (`local_save_path`), AW Next za tym podąża.

## Narzędzia naprawy {#repair-tools}

Kliknij grę prawym przyciskiem, potem **Emulator i narzędzia**.

<div align="center">
<picture><source srcset="../assets/shot/emulator-tools-800.webp 800w, ../assets/shot/emulator-tools.webp 1049w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/emulator-tools.png" width="560" height="336" alt="Menu kontekstowe Emulator i narzędzia" loading="lazy" decoding="async"></picture><br>
<sub>Prawy przycisk na grze → Emulator i narzędzia</sub>
</div>

- **Diagnozuj emulator** podaje emulator, AppID, liczbę osiągnięć w schemacie i w zapisie oraz wszystko, czego brakuje lub co się nie zgadza. Niczego nie zmienia.
- **Zastosuj poprawkę emulatora…** instaluje właściwy plik GBE Fork (`steam_api.dll` lub `steam_api64.dll`), buduje listę osiągnięć z ikonami i zapisuje `steam_appid.txt` oraz pliki ustawień GBE, jeśli ich brakuje. Każdy zastępowany plik jest najpierw kopiowany. Jeśli któryś krok się nie powiedzie, wszystko wraca do poprzedniego stanu.
- **Usuń DRM Steam (Steamless)** usuwa SteamStub z pliku wykonywalnego gry, gdy emulator nie może się inaczej załadować. Oryginał zostaje jako `*.steamstub.bak`. Nie pomaga w grach bez SteamStub.
- **Utwórz kopię zapasową GBE/Goldberg** i **Przywróć ostatnią kopię zapasową GBE/Goldberg** zapisują i przywracają bieżące pliki emulatora.
- **Znajdź poprawkę społeczności (CrakFiles)…** szuka poprawki w CrakFiles. Poza tym AW Next nigdy nie używa CrakFiles, chyba że włączysz **Automatycznie zastosuj poprawkę społeczności (CrakFiles)**.

Gry na Unreal Engine, których pliki Steam są w `Engine\Binaries\ThirdParty\Steamworks`, naprawia się tak samo.

### Ustawienia poprawki {#settings-for-the-fix}

**Ustawienia → Steam / GBE Fork** (tryb Zaawansowany) zbiera opcje. Wszystkie są domyślnie wyłączone.

<div align="center">
<picture><source srcset="../assets/shot/steam-gbe-panel-800.webp 800w, ../assets/shot/steam-gbe-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/steam-gbe-panel.png" width="720" height="529" alt="Ustawienia - Steam / GBE Fork"></picture><br>
<sub>Automatyczna naprawa, przełączniki DLC i tożsamości oraz usuwanie SteamStub</sub>
</div>

| Ustawienie | Co robi |
|---|---|
| **Automatycznie naprawiaj nowo wykryte gry** | Naprawia nowe gry podczas skanowania. Wyłączone: skanowanie nic nie zapisuje w folderach gier. |
| **Zarządzaj własnością DLC** | Emulator zgłasza każde DLC jako posiadane (`configs.app.ini`). |
| **Zapisuj nazwę konta i język** | Zapisuje nazwę twojego konta i język (`configs.user.ini`). |
| **Automatycznie usuń DRM SteamStub** | Pozwala poprawce samej uruchomić Steamless. Wyłączone: ręczna poprawka najpierw pyta, a automatyczna zostawia chronioną grę w spokoju. |

Żadne z nich nie wpływa na osiągnięcia. Gra, która ma już własną nazwę konta, zachowuje ją, chyba że zgodzisz się ją zastąpić.

Karta **Tożsamość emulatora** ustala zapisywaną **Nazwę konta** i **Steam ID** (puste zachowuje nazwę twojego profilu i ID każdej gry) oraz **Folder zapisów** dla każdej gry naprawionej od tej chwili (puste zachowuje `%APPDATA%\GSE Saves`).

**Biblioteka DLL emulatora** pozwala użyć twojego własnego `steam_api.dll` lub `steam_api64.dll` zamiast pobranego GBE Fork. AW Next sprawdza, czy to naprawdę plik emulatora Steam właściwego typu, a w przeciwnym razie go pomija. **Użyj wersji oficjalnej** wraca do pobranej wersji.

Aby cofnąć to, co zapisały te przełączniki, kliknij grę prawym przyciskiem i wybierz **Usuń konfigurację emulatora AW Next**. Najpierw pokazuje, co usunie, i zachowuje każdą wartość ustawioną przez ciebie lub repack.

## Ręczne ustawianie AppID {#set-appid-manually}

Jeśli gra została dopasowana do złej gry Steam, kliknij ją prawym przyciskiem i wybierz **Ustaw AppID ręcznie…**. AppID zostaje zapisany w `steam_appid.txt` i zapamiętany dla tego folderu, więc kolejne naprawy go używają. **Wyczyść ręczne AppID** w tym samym menu je usuwa.

## Częste problemy {#common-problems}

**Gry nie ma.** Uruchom grę raz, aby emulator utworzył zapis, albo dodaj folder zawierający grę (nie cały dysk). Potem uruchom **Generuj konfiguracje** w **Ustawienia → Foldery**.

**Wszystkie osiągnięcia zostają zablokowane.** Sprawdź po kolei:

1. Nic jeszcze nie zostało odblokowane: pusty zapis jest normalny.
2. Schemat nie pasuje do zapisu: uruchom **Diagnozuj emulator**, potem napraw.
3. Emulator zapisuje gdzie indziej: dodaj ten folder.
4. AppID jest zły: użyj **Ustaw AppID ręcznie…**, potem napraw ponownie.

**Brakuje opisów lub ikon.** Uruchom ponownie **Zastosuj poprawkę emulatora…**. AW Next nie pokaże opisów, których nie ma żadne źródło.

**AW Next widzi osiągnięcie, ale gra nie pokazuje własnego okienka.** Schemat gry jest niepełny: sprawdź, czy `steam_settings\achievements.json` używa tych samych nazw co plik zapisu.

Niektóre gry w ogóle nie używają osiągnięć Steam, nawet jeśli są sprzedawane na Steam, i nie da się ich tak śledzić. Formaty plików i zasady wykrywania są w [technicznym opisie Goldberg/GBE](../goldberg-gbe.md).

---

**Dalej:** [Konfiguracja Uplay, R1 i R2](uplay-r2.md), to samo dla gier Ubisoft, które nie ładują `steam_api.dll`.

<div align="center">

[← Dokumentacja](README.md) · [Opis techniczny](../goldberg-gbe.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
