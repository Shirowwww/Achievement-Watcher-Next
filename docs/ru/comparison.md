---
title: "Как AW Next соотносится с аналогами"
description: "Чем Achievement Watcher Next отличается от Achievement Watcher 2.x и приложения Achievements: сравнение по возможностям."
---

# Как AW Next соотносится с аналогами

Achievement Watcher Next продолжает [Achievement Watcher](https://github.com/xan105/Achievement-Watcher)
от Xan105, который больше не поддерживается. На этой странице он сравнивается с другими
инструментами, показывающими достижения игр на вашем ПК, включая эмулированные. Каждый проект
проверен на его собственной странице 30 ноября 2026 года.

| | **AW Next** | [Achievements](https://github.com/PSerban93/Achievements) | [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier) | [Sentinel](https://github.com/RemakeCode/sentinel) | [Achievement Watcher](https://github.com/darktakayanagi/Achievement-Watcher) |
|---|:---:|:---:|:---:|:---:|:---:|
| Работает в | Windows, Linux | Windows | Windows, Linux | Linux | Windows |
| Состояние | Развивается (3.12.9) | Развивается (1.3.3) | Развивается (1.9.48) | Развивается (2.2.0) | В архиве (последняя 2.0.32, январь 2026) |
| Цена, лицензия | Бесплатно, LGPL-3.0 | Бесплатно, MIT | Бесплатно, лицензия не опубликована | Бесплатно, MIT | Бесплатно, LGPL-3.0 |
| Steam | ✅ | ✅ | ✅ | ❌ | ✅ |
| GOG, Epic, Ubisoft, EA, Xbox PC | ✅ и Rockstar | ✅ | ❌ | ❌ | ⚠️ Старые версии некоторых |
| Сохранения эмуляторов Steam (Goldberg, GBE, CODEX, RUNE...) | ✅ | ✅ | ❌ | ⚠️ Goldberg/GSE, CODEX, RUNE, Uplay R2 | ✅ |
| Эмуляторы консолей (RPCS3, ShadPS4, KytyPS5, Xenia) | ✅ | ✅ | ❌ | ❌ | ⚠️ RPCS3 |
| Перекомпилированные порты консольных игр | ✅ | ✅ | ❌ | ❌ | ❌ |
| RetroAchievements | ✅ | ✅ | ✅ | ❌ | ❌ |
| Чинит сломанную настройку эмулятора | ✅ Состояние игры | ⚠️ Запускает скрипты Achievement Enabler | ❌ | ⚠️ Настройка по возможности | ❌ |
| Всплывающее окно поверх игры | ✅ Сам выбирает окно или уведомление Windows | ✅ | ✅ Не в эксклюзивном полноэкранном режиме | ✅ | ✅ |
| Создание и обмен всплывающими окнами | ✅ Редактор и галерея | ✅ Темы и пресеты | ✅ Темы для обмена | ❌ | ❌ |
| Скриншот при получении | ✅ | ✅ | ✅ | ❌ | ✅ |
| Видеоклип при получении | ✅ от 10 до 60 с | ✅ от 10 до 30 с | ❌ | ❌ | ❌ |
| Список достижений поверх игры | ✅ | ✅ | ⚠️ Окно для программ трансляции | ⚠️ В игровом режиме Steam | ❌ |
| Контроллер | ✅ | ✅ | ❌ | ⚠️ В игровом режиме Steam | ❌ |
| Оверлей для трансляции (OBS) | ✅ Источник браузера | ❌ | ✅ Окно трансляции | ❌ | ⚠️ Websocket |
| Steam Deck | ⚠️ Плагин Decky, ещё не проверен на настоящем Deck | ❌ | ❌ | ✅ Плагин Decky | ❌ |

<sub>✅ поддерживается и описано · ⚠️ частично или иначе · ❌ нет или не описано проектом. Версии и
возможности взяты из README и релизов GitHub каждого проекта на 30 ноября 2026 года; эти проекты быстро
меняются, поэтому ❌ может устареть.</sub>

## О каждом {#notes-on-each}

**Achievements** от PSerban93 читает в Windows почти те же источники, что и AW Next, записывает клипы
и имеет свой оверлей, темы и резервные копии. Части AW Next взяты из него по его лицензии MIT (см.
[NOTICE](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/NOTICE)).

**Steam Achievement Notifier** (SAN) показывает настраиваемые всплывающие окна для игр Steam и
RetroAchievements, в Windows и Linux. Сохранения эмуляторов он не читает. AW Next умеет
импортировать темы SAN: см. [Пресеты](presets.md#import-a-theme-from-steam-achievement-notifier).

**Sentinel** это лёгкое приложение для Linux для эмулированных игр Steam, с пакетами для основных
дистрибутивов и плагином Decky для Steam Deck.

**Achievement Watcher** это начало AW Next. Оригинал от Xan105 остановился на 1.6.8 в 2022 году, а
продолжение 2.x от darktakayanagi отправлено в архив в октябре 2026 года.

## Другие инструменты {#other-tools}

Они попадаются в тех же поисках, но делают другое.

- [Playnite Achievements](https://github.com/justin-delano/PlayniteAchievements) и
  [SuccessStory](https://github.com/Lacro59/playnite-successstory-plugin) это расширения лаунчера
  Playnite. Они показывают в Playnite достижения ваших аккаунтов (Steam, GOG, Epic, Xbox и другие),
  RetroAchievements и некоторые эмуляторы консолей, но не сохранения эмуляторов Steam. У AW Next есть
  своё расширение для Playnite, которое показывает там данные AW Next.
- [Hydra](https://github.com/hydralauncher/hydra) это лаунчер, который скачивает игры и отслеживает
  достижения и время игры того, что вы запускаете через него. AW Next игры не скачивает.
- [Steam Achievement Manager](https://github.com/gibbed/SteamAchievementManager) открывает и
  сбрасывает достижения вашего аккаунта Steam. Ему нужен запущенный Steam с выполненным входом.
  AW Next только показывает достижения и сообщает о них.
- [Exophase](https://www.exophase.com/) и [TrueAchievements](https://www.trueachievements.com/) это
  сайты, которые следят за достижениями ваших онлайн-аккаунтов (Steam, Xbox, PlayStation и другие) и
  сравнивают вас с другими игроками. Они бесплатны, есть платный вариант, и они не видят получений,
  которые не доходят до аккаунта.
- [Lymalink](https://github.com/Morsomus/Lymalink) это новый инструмент для Windows и Linux, который
  читает сохранения эмуляторов Steam и GOG. Он ещё в бете (0.11.0).

## Коротко {#in-short}

Выбирайте **AW Next** для библиотеки, где смешаны магазины, эмулированные игры и эмуляторы консолей,
в Windows или Linux, с починкой настройки, которая ничего не записывает. **Achievements** самая
близкая альтернатива в Windows. **Steam Achievement Notifier** подойдёт тем, кому нужны красивые
всплывающие окна только для игр Steam. **Sentinel** подойдёт для ПК с Linux или Steam Deck с
эмулированными играми Steam.

---

<div align="center">

[← Документация](README.md) · [Страница проекта](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
