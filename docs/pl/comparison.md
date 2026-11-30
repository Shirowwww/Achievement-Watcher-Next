---
title: "Jak wypada AW Next"
description: "Czym Achievement Watcher Next różni się od Achievement Watcher 2.x i aplikacji Achievements, funkcja po funkcji."
---

# Jak wypada AW Next

Achievement Watcher Next kontynuuje [Achievement Watcher](https://github.com/xan105/Achievement-Watcher)
autorstwa Xan105, który nie jest już rozwijany. Ta strona zestawia go z innymi narzędziami, które
pokazują osiągnięcia gier na twoim PC, także emulowanych. Każdy projekt sprawdzono na jego własnej
stronie 30 listopada 2026.

| | **AW Next** | [Achievements](https://github.com/PSerban93/Achievements) | [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier) | [Sentinel](https://github.com/RemakeCode/sentinel) | [Achievement Watcher](https://github.com/darktakayanagi/Achievement-Watcher) |
|---|:---:|:---:|:---:|:---:|:---:|
| Działa na | Windows, Linux | Windows | Windows, Linux | Linux | Windows |
| Stan | Rozwijany (3.12.9) | Rozwijany (1.3.3) | Rozwijany (1.9.48) | Rozwijany (2.2.0) | Zarchiwizowany (ostatnia 2.0.32, styczeń 2026) |
| Cena, licencja | Darmowy, LGPL-3.0 | Darmowy, MIT | Darmowy, brak opublikowanej licencji | Darmowy, MIT | Darmowy, LGPL-3.0 |
| Steam | ✅ | ✅ | ✅ | ❌ | ✅ |
| GOG, Epic, Ubisoft, EA, Xbox PC | ✅ oraz Rockstar | ✅ | ❌ | ❌ | ⚠️ Starsze wersje niektórych |
| Zapisy emulatorów Steam (Goldberg, GBE, CODEX, RUNE...) | ✅ | ✅ | ❌ | ⚠️ Goldberg/GSE, CODEX, RUNE, Uplay R2 | ✅ |
| Emulatory konsol (RPCS3, ShadPS4, KytyPS5, Xenia) | ✅ | ✅ | ❌ | ❌ | ⚠️ RPCS3 |
| Przekompilowane porty gier konsolowych | ✅ | ✅ | ❌ | ❌ | ❌ |
| RetroAchievements | ✅ | ✅ | ✅ | ❌ | ❌ |
| Naprawia zepsutą konfigurację emulatora | ✅ Stan gry | ⚠️ Uruchamia skrypty Achievement Enabler | ❌ | ⚠️ Konfiguracja w miarę możliwości | ❌ |
| Okienko nad grą | ✅ Sam wybiera okienko lub powiadomienie Windows | ✅ | ✅ Nie w wyłącznym pełnym ekranie | ✅ | ✅ |
| Tworzenie i udostępnianie okienek | ✅ Edytor i galeria | ✅ Motywy i presety | ✅ Motywy do udostępniania | ❌ | ❌ |
| Zrzut przy odblokowaniu | ✅ | ✅ | ✅ | ❌ | ✅ |
| Klip wideo po odblokowaniu | ✅ 10 do 60 s | ✅ 10 do 30 s | ❌ | ❌ | ❌ |
| Lista osiągnięć nad grą | ✅ | ✅ | ⚠️ Okno dla programu do streamingu | ⚠️ W trybie gry Steama | ❌ |
| Kontroler | ✅ | ✅ | ❌ | ⚠️ W trybie gry Steama | ❌ |
| Nakładka do streamu (OBS) | ✅ Źródło przeglądarki | ❌ | ✅ Okno do streamu | ❌ | ⚠️ Websocket |
| Steam Deck | ⚠️ Wtyczka Decky, jeszcze nie sprawdzona na prawdziwym Decku | ❌ | ❌ | ✅ Wtyczka Decky | ❌ |

<sub>✅ obsługiwane i opisane · ⚠️ częściowo lub w inny sposób · ❌ brak lub nieopisane przez projekt.
Wersje i funkcje pochodzą z README i wydań GitHub każdego projektu z 30 listopada 2026; projekty te
szybko się zmieniają, więc ❌ może być nieaktualne.</sub>

## Uwagi o każdym {#notes-on-each}

**Achievements** od PSerban93 czyta w Windows prawie te same źródła co AW Next, nagrywa klipy i ma
własną nakładkę, motywy i kopie zapasowe. Części AW Next pochodzą z niego, na jego licencji MIT (zobacz
[NOTICE](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/NOTICE)).

**Steam Achievement Notifier** (SAN) pokazuje konfigurowalne okienka dla gier Steam i
RetroAchievements, w Windows i Linuksie. Nie czyta zapisów emulatorów. AW Next potrafi importować
motywy SAN: zobacz [Presety](presets.md#import-a-theme-from-steam-achievement-notifier).

**Sentinel** to lekka aplikacja dla Linuksa do emulowanych gier Steam, z pakietami dla głównych
dystrybucji i wtyczką Decky dla Steam Decka.

**Achievement Watcher** to źródło AW Next. Oryginał Xan105 zatrzymał się na 1.6.8 w 2022, a
kontynuacja 2.x od darktakayanagi została zarchiwizowana w październiku 2026.

## Inne narzędzia {#other-tools}

Pojawiają się w tych samych wyszukiwaniach, ale robią coś innego.

- [Playnite Achievements](https://github.com/justin-delano/PlayniteAchievements) i
  [SuccessStory](https://github.com/Lacro59/playnite-successstory-plugin) to rozszerzenia launchera
  Playnite. Pokazują w Playnite osiągnięcia twoich kont (Steam, GOG, Epic, Xbox i innych),
  RetroAchievements i niektóre emulatory konsol, ale nie zapisy emulatorów Steam. AW Next ma własne
  rozszerzenie Playnite, które pokazuje tam dane AW Next.
- [Hydra](https://github.com/hydralauncher/hydra) to launcher, który pobiera gry i śledzi osiągnięcia
  oraz czas gry tego, co przez niego uruchamiasz. AW Next nie pobiera gier.
- [Steam Achievement Manager](https://github.com/gibbed/SteamAchievementManager) odblokowuje i
  resetuje osiągnięcia na twoim koncie Steam. Wymaga uruchomionego i zalogowanego Steama. AW Next
  tylko pokazuje i ogłasza osiągnięcia.
- [Exophase](https://www.exophase.com/) i [TrueAchievements](https://www.trueachievements.com/) to
  strony, które śledzą osiągnięcia twoich kont online (Steam, Xbox, PlayStation i inne) i porównują cię
  z innymi graczami. Są darmowe z płatną opcją i nie widzą odblokowań, które nigdy nie trafiają na konto.
- [Lymalink](https://github.com/Morsomus/Lymalink) to nowe narzędzie dla Windows i Linuksa, które
  czyta zapisy emulatorów Steam i GOG. Wciąż jest w becie (0.11.0).

## W skrócie {#in-short}

Wybierz **AW Next** dla biblioteki, w której mieszają się sklepy, gry emulowane i emulatory konsol, w
Windows lub Linuksie, z naprawami dla konfiguracji, która nic nie zapisuje. **Achievements** to
najbliższa alternatywa w Windows. **Steam Achievement Notifier** pasuje do tych, którzy chcą ładnych
okienek tylko dla gier Steam. **Sentinel** pasuje do PC z Linuksem lub Steam Decka z emulowanymi grami
Steam.

---

<div align="center">

[← Dokumentacja](README.md) · [Strona projektu](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
