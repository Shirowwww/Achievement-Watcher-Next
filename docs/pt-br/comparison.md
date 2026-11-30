---
title: "Como o AW Next se compara"
description: "Como o Achievement Watcher Next se diferencia do Achievement Watcher 2.x e do app Achievements, recurso por recurso."
---

# Como o AW Next se compara

O Achievement Watcher Next continua o [Achievement Watcher](https://github.com/xan105/Achievement-Watcher)
de Xan105, que não é mais mantido. Esta página o coloca ao lado das outras ferramentas que mostram as
conquistas dos jogos do seu PC, emulados inclusive. Cada projeto foi conferido na própria página em
30 de novembro de 2026.

| | **AW Next** | [Achievements](https://github.com/PSerban93/Achievements) | [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier) | [Sentinel](https://github.com/RemakeCode/sentinel) | [Achievement Watcher](https://github.com/darktakayanagi/Achievement-Watcher) |
|---|:---:|:---:|:---:|:---:|:---:|
| Roda em | Windows, Linux | Windows | Windows, Linux | Linux | Windows |
| Situação | Ativo (3.12.9) | Ativo (1.3.3) | Ativo (1.9.48) | Ativo (2.2.0) | Arquivado (última 2.0.32, janeiro de 2026) |
| Preço, licença | Grátis, LGPL-3.0 | Grátis, MIT | Grátis, sem licença publicada | Grátis, MIT | Grátis, LGPL-3.0 |
| Steam | ✅ | ✅ | ✅ | ❌ | ✅ |
| GOG, Epic, Ubisoft, EA, Xbox PC | ✅ mais Rockstar | ✅ | ❌ | ❌ | ⚠️ Versões antigas de alguns |
| Saves de emuladores Steam (Goldberg, GBE, CODEX, RUNE...) | ✅ | ✅ | ❌ | ⚠️ Goldberg/GSE, CODEX, RUNE, Uplay R2 | ✅ |
| Emuladores de console (RPCS3, ShadPS4, KytyPS5, Xenia) | ✅ | ✅ | ❌ | ❌ | ⚠️ RPCS3 |
| Ports recompilados de jogos de console | ✅ | ✅ | ❌ | ❌ | ❌ |
| RetroAchievements | ✅ | ✅ | ✅ | ❌ | ❌ |
| Repara uma configuração de emulador quebrada | ✅ Estado do jogo | ⚠️ Roda os scripts do Achievement Enabler | ❌ | ⚠️ Configuração aproximada | ❌ |
| Popup por cima do jogo | ✅ Escolhe sozinho entre popup e notificação do Windows | ✅ | ✅ Não em tela cheia exclusiva | ✅ | ✅ |
| Criar e compartilhar popups | ✅ Editor e galeria | ✅ Temas e presets | ✅ Temas compartilháveis | ❌ | ❌ |
| Captura ao desbloquear | ✅ | ✅ | ✅ | ❌ | ✅ |
| Videoclipe ao desbloquear | ✅ 10 a 60 s | ✅ 10 a 30 s | ❌ | ❌ | ❌ |
| Lista de conquistas por cima do jogo | ✅ | ✅ | ⚠️ Uma janela para software de stream | ⚠️ No modo Jogo do Steam | ❌ |
| Controle | ✅ | ✅ | ❌ | ⚠️ No modo Jogo do Steam | ❌ |
| Overlay de stream (OBS) | ✅ Fonte de navegador | ❌ | ✅ Janela de stream | ❌ | ⚠️ Websocket |
| Steam Deck | ⚠️ Plugin Decky, ainda não testado em um Deck de verdade | ❌ | ❌ | ✅ Plugin Decky | ❌ |

<sub>✅ suportado e documentado · ⚠️ em parte, ou de outro jeito · ❌ ausente, ou não documentado pelo
projeto. Versões e recursos vêm do README e das versões no GitHub de cada projeto em 30 de novembro de
2026; esses projetos mudam rápido, então um ❌ pode estar desatualizado.</sub>

## Notas sobre cada um {#notes-on-each}

O **Achievements**, de PSerban93, lê quase as mesmas fontes que o AW Next no Windows, grava clipes e
tem overlay, temas e backups próprios. Partes do AW Next vieram dele, sob a licença MIT (veja
[NOTICE](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/NOTICE)).

O **Steam Achievement Notifier** (SAN) mostra popups personalizáveis para jogos Steam e
RetroAchievements, no Windows e no Linux. Ele não lê saves de emuladores. O AW Next importa temas do
SAN: veja [Presets](presets.md#import-a-theme-from-steam-achievement-notifier).

O **Sentinel** é um app leve para Linux voltado a jogos Steam emulados, com pacotes para as principais
distribuições e um plugin Decky para o Steam Deck.

O **Achievement Watcher** é a origem do AW Next. O original de Xan105 parou na 1.6.8 em 2022, e a
continuação 2.x de darktakayanagi foi arquivada em outubro de 2026.

## Outras ferramentas {#other-tools}

Aparecem nas mesmas buscas, mas fazem outra coisa.

- [Playnite Achievements](https://github.com/justin-delano/PlayniteAchievements) e
  [SuccessStory](https://github.com/Lacro59/playnite-successstory-plugin) são extensões do launcher
  Playnite. Mostram no Playnite as conquistas das suas contas (Steam, GOG, Epic, Xbox e outras),
  RetroAchievements e alguns emuladores de console, mas não saves de emuladores Steam. O AW Next tem
  a própria extensão para Playnite, que mostra lá os dados do AW Next.
- [Hydra](https://github.com/hydralauncher/hydra) é um launcher que baixa jogos e acompanha conquistas
  e tempo de jogo do que você abre por ele. O AW Next não baixa jogos.
- [Steam Achievement Manager](https://github.com/gibbed/SteamAchievementManager) desbloqueia e zera
  conquistas da sua conta Steam. Precisa do Steam aberto e conectado. O AW Next só mostra e anuncia
  conquistas.
- [Exophase](https://www.exophase.com/) e [TrueAchievements](https://www.trueachievements.com/) são
  sites que acompanham as conquistas das suas contas online (Steam, Xbox, PlayStation e outras) e
  comparam você com outros jogadores. São grátis com um plano pago, e não veem desbloqueios que nunca
  chegam a uma conta.
- [Lymalink](https://github.com/Morsomus/Lymalink) é uma ferramenta nova para Windows e Linux que lê
  saves de emuladores Steam e GOG. Ainda está em beta (0.11.0).

## Em resumo {#in-short}

Escolha o **AW Next** para uma biblioteca que mistura lojas, jogos emulados e emuladores de console,
no Windows ou no Linux, com reparos para uma configuração que não registra nada. O **Achievements** é a
alternativa mais próxima no Windows. O **Steam Achievement Notifier** serve para quem quer popups
caprichados só para jogos Steam. O **Sentinel** serve para um PC com Linux ou um Steam Deck com jogos
Steam emulados.

---

<div align="center">

[← Documentação](README.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
