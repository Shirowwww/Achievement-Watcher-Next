---
title: "Documentação"
description: "Guias para instalar, configurar e consertar o Achievement Watcher Next: fontes, notificações, presets, overlay e solução de problemas."
permalink: /pt-br/README.html
---

<div align="center">

# Documentação do AW Next

Guias para configuração, uso diário e manutenção.

[Início](../index.html) · [Baixar](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) · [Galeria de presets](../gallery/) · [Galeria de temas](../gallery/themes/) · [Registro de mudanças](../changelog.md) · [Segurança](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md) · [Relatar um problema](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) · [Discord](https://discord.gg/DjTMrDsXTh)

<picture><source srcset="../assets/shot/home-800.webp 800w, ../assets/shot/home-1280.webp 1280w, ../assets/shot/home-1920.webp 1920w, ../assets/shot/home.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/home.png" width="800" height="493" alt="A biblioteca do AW Next"></picture>

</div>

## Por onde começar {#start-here}

Leia em ordem ou vá direto ao que precisa. Cada página termina com um link para a próxima.

| # | Guia | O que cobre |
|---|---|---|
| 1 | [Primeiros passos](getting-started.md) | Instalação, primeira execução, Simples e Avançado, encontrar jogos, atualizações |
| 2 | [Fontes compatíveis](sources.md) | Cada fonte que o AW Next lê, as contas e do que cada uma precisa |
| 3 | [Notificações](notifications.md) | Como as conquistas aparecem, sons, posição, capturas |
| 4 | [Presets de notificação](presets.md) | A aparência do popup, criar o seu, compartilhar arquivos `.awpreset` |
| 5 | [Overlay](overlay.md) | A lista de conquistas no jogo: busca, filtros, raridade |
| 6 | [Controle](controller.md) | Usar o app e o overlay com um controle |
| 7 | [Game Health](game-health.md) | O relatório de cada jogo e os reparos guiados |
| 8 | [Solução de problemas](troubleshooting.md) | Jogos que faltam, progresso, notificações e tempo de jogo |

## Quando precisar {#when-you-need-it}

| Guia | O que cobre |
|---|---|
| [FAQ](faq.md) | Respostas curtas para as perguntas comuns |
| [Linux e Steam Deck](linux.md) | O AppImage, os desktops, o atalho do overlay, Steam, Proton e launchers |
| [Ferramentas avançadas](advanced.md) | Manutenção, limpar caches, redefinições, jogos manuais, diagnóstico |
| [Configuração do Goldberg / GBE](emulator-setup.md) | Verificar ou reparar um jogo Steam emulado |
| [Configuração do Uplay, R1 e R2](uplay-r2.md) | O mesmo para jogos da Ubisoft |
| [Popups de GOG, Ubisoft, EA e Xbox](../store-achievement-popups.md) | Popups para jogos de lojas além da Steam, e o que cada uma precisa |
| [Extensão do Playnite](../playnite.md) | Conquistas no Playnite para cada jogo que o AW Next acompanha |
| [Comparação](comparison.md) | Como o AW Next difere do Achievement Watcher 2.x e do Achievements |
| [Galerias da comunidade](community-galleries.md) | Presets e temas de outras pessoas, e compartilhar os seus |

Com o app aberto, **Configurações > Ajuda** é a referência mais rápida: ela usa o seu atalho, o seu controle e as suas configurações de notificação. **Configurações > Novidades** mostra as mudanças de cada versão.

## Referência para desenvolvedores {#developer-reference}

Para quem contribui e para quem compila o AW Next a partir do código.

| Assunto | Referência |
|---|---|
| Contribuir, branches, testes, estilo de commits | [CONTRIBUTING.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CONTRIBUTING.md) |
| Ambiente de desenvolvimento, execução, empacotamento | [BUILD.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/BUILD.md) |
| Limites entre o app, o renderizador e o Watchdog; o contrato dos parsers | [Arquitetura](../architecture.md) |
| Formatos de arquivo do Goldberg / GBE, detecção, regras de reparo | [Referência do Goldberg / GBE](../goldberg-gbe.md) |
| Como os jogos Uplay R1/R2 são identificados, reparados e lidos | [Referência do Uplay R1/R2](../uplay-reference.md) |
| Versões, publicação, CI, validação das atualizações | [Fluxo de lançamento](../RELEASE_WORKFLOW.md) |
| O instalador, o desinstalador e o atualizador | [Instalador, desinstalador e atualizações](../INSTALLER_AND_UPDATES.md) |
| Tradução, formatação Intl, roteamento de links, o linter de idiomas | [Localização](../localization.md) |
| Arquivos de idioma e paridade de chaves | [app/locale/README.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/app/locale/README.md) |
| O arquivo de tema portátil e as versões dele | [Formato .awtheme](../awtheme-format.md) |

## Onde ficam seus dados {#where-your-data-lives}

Tudo o que o AW Next grava fica em **`%APPDATA%\Achievement Watcher Next`** (`~/.config/Achievement Watcher Next` no Linux, com a mesma estrutura). Os caminhos abaixo partem dali. Atualizar mantém tudo.

| O quê | Onde |
|---|---|
| Configurações, índices e bancos de dados | `cfg\` (`options.ini` é o arquivo de configurações) |
| Logs | `logs\` |
| Presets criados ou importados, e as imagens deles | `presets\Users Presets\`, `presets\images\` |
| Sons adicionados | `sounds\` |
| Temas salvos ou importados, e as imagens deles | `theme-packs\`, `theme-images\` |
| Um tema de folha de estilo que você colocou | `themes\` |
| Backups das conquistas, incluindo os feitos antes de um reparo do GBE | `backups\achievements\`, `backups\gbe\` |
| Capas e ícones de jogos | `covers\`, `gameIcons\` |
| Capturas | `Pictures\Achievement Watcher Next` (ou a pasta escolhida) |
| Contas conectadas, criptografadas | `steam_session.enc`, `epic_tokens.enc` e os arquivos `*-auth.json` em `cfg\` |
| **Pode ser baixado de novo:** listas de conquistas, ícones e raridade | `steam_cache\`, `uplay_cache\` |
| **Pode ser baixado de novo:** ferramentas e resultados de verificação de pastas | `cache\` (exceto `cache\uplayR2`, que guarda uma DLL fornecida por você) |
| Saves do GBE Fork (gravados pelo emulador) | `%APPDATA%\GSE Saves` |
| Saves do Goldberg clássico (idem) | `%APPDATA%\Goldberg SteamEmu Saves` |

**Configurações > Avançado > Limpar caches** esvazia as duas linhas “pode ser baixado de novo” e nada mais. Copie as outras pastas antes de reinstalar.

### O que sai deste PC {#what-leaves-this-pc}

O AW Next não tem estatísticas de uso, telemetria nem conta própria. Ele só envia as consultas de que precisa e guarda cada resposta para a biblioteca funcionar offline.

| Pede | A | Com |
|---|---|---|
| Listas de conquistas, ícones, raridade global | Os endpoints públicos da Steam, a página da Steam Community, SteamHunters, Exophase | O AppID de um jogo e o idioma da interface |
| Capas e logos | O CDN da Steam, SteamDB, SteamGridDB | O AppID ou o título de um jogo |
| Verificação e download de atualizações | O feed de versões do GitHub | Nada além do pedido |
| Ferramentas de reparo, quando você roda um reparo | Os projetos GBE Fork, Steamless, API-bypass e CrakFiles | Nada além do pedido |
| Sua biblioteca e suas conquistas, **só se você conectar uma conta** | Steam, Epic, Xbox Network, PlayStation Network, EA ou Rockstar Games | A sessão da conta; para conquistas da Steam, o Steam ID público |
| Sua biblioteca e suas conquistas do RetroAchievements, **só se você a conectar** | retroachievements.org | Seu nome de usuário e sua chave Web API, salvos criptografados neste PC |
| Os troféus do seu próprio PS3 ou PS4, **só se você os importar** | O console, por FTP na sua rede de casa | Nada sai da sua rede |
| Presets e temas da comunidade, **só se você abrir a galeria ou publicar nela** | O serviço da galeria, `aw-gallery.shirow.dedyn.io` | O pedido da lista; um arquivo só quando você clica em Publicar |

Nada mais é enviado: nem sua biblioteca, nem o tempo de jogo, nem suas pastas ou capturas. A transmissão local opcional na porta 8082 só escuta em `127.0.0.1`, então só programas deste PC conseguem lê-la.

Este site não usa cookies. Ele conta as páginas vistas com o Cloudflare Web Analytics, que também não usa cookies, e carrega todo o resto do próprio servidor. As páginas da galeria pegam a lista no serviço da galeria acima e usam uma cópia salva se ele não responder.
