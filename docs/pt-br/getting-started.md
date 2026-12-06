---
title: "Primeiros passos"
description: "Instale o Achievement Watcher Next, siga o guia da primeira execução, escolha Simples ou Avançado, encontre seus jogos e mantenha o app atualizado."
---

# Primeiros passos

O AW Next funciona no Windows 10 e 11 e no Linux (x64). No Linux, instale o AppImage como explica [Linux e Steam Deck](linux.md) e volte aqui: tudo o que vem a seguir vale também, com `~/.config/Achievement Watcher Next` no lugar de `%APPDATA%\Achievement Watcher Next`.

## Instalação {#install}

| Passo | Windows 10 e 11 | Linux (x64, beta) |
|---|---|---|
| **Baixar** | Da [versão mais recente](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest): `Achievement.Watcher.Setup.<version>.exe`, ou `Achievement.Watcher.Portable.<version>.zip` para manter os dados ao lado do app | Da mesma versão: `Achievement.Watcher.<version>.AppImage` |
| **Abrir** | Execute o instalador e abra o AW Next pelo menu Iniciar | `chmod +x` e depois execute. Precisa do FUSE 2: `libfuse2t64` no Ubuntu 24.04 |
| **Dados** | `%APPDATA%\Achievement Watcher Next` (a versão portátil usa uma pasta `data` ao lado do app) | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> O instalador é assinado com o certificado próprio do projeto (`CN=Shirow`), não com um comercial, então o Windows SmartScreen pode pedir confirmação. Veja [Aviso do antivírus ou do SmartScreen](troubleshooting.md#antivirus-or-smartscreen-warning).

## Primeira execução {#first-launch}

<div align="center">
<picture><source srcset="../assets/shot/onboarding-dialog-800.webp 800w, ../assets/shot/onboarding-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-dialog.png" width="720" height="475" alt="Guia da primeira execução: escolha do idioma e da interface Simples ou Avançada"></picture><br>
<sub>Seis etapas: básico, perfil, jogos, fontes, aparência e alertas, e um resumo final</sub>
</div>

O guia da primeira execução faz algumas perguntas:

- **Básico**: o idioma (da interface e dos dados dos jogos) e a interface, Simples ou Avançada (veja abaixo).
- **Perfil**: o nome exibido no cabeçalho, um avatar opcional e sua conta principal da Steam.
- **Jogos**: o que o AW Next encontrou neste PC. Adicione uma pasta só se faltar algo.
- **Fontes**: logins opcionais. Você pode pular e conectar depois em **Configurações → Contas**. Tudo o que está instalado já é lido, então **Ajustar fontes** fica recolhido.
- **Aparência e alertas**: o tema e como as conquistas aparecem, com um botão **Testar notificação**.
- **Pronto**: um resumo com um botão **Alterar** para cada escolha.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-ready-dialog-800.webp 800w, ../assets/shot/onboarding-ready-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-ready-dialog.png" width="720" height="475" alt="A última etapa do guia da primeira execução, com o resumo e os cartões Bom saber" loading="lazy" decoding="async"></picture><br>
<sub>A última etapa: cada escolha com seu botão Alterar e depois alguns recursos que vale conhecer</sub>
</div>

**Pular configuração** mantém suas respostas e inicia a primeira verificação. **Configurações → Geral** abre o guia de novo.

## Simples e Avançado {#simple-and-advanced}

Troque quando quiser com o controle **Interface** no topo das **Configurações**.

<div align="center">
<picture><source srcset="../assets/shot/settings-panel-800.webp 800w, ../assets/shot/settings-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/settings-panel.png" width="720" height="529" alt="Configurações do AW Next" loading="lazy" decoding="async"></picture><br>
<sub>O controle Interface fica ao lado do título; o campo de busca procura em todas as abas</sub>
</div>

- **Simples** mostra as abas do dia a dia: Geral, Aparência, Controle, Notificação, Presets de notificação, Capturas, Fonte, Contas, Consoles e ports, Pastas, Ajuda e Novidades.
- **Avançado** acrescenta as abas **Steam / GBE Fork**, **Ubisoft / Uplay R1/R2** e **Avançado**, e mais opções nas outras abas.

O Simples só esconde controles. O acompanhamento, as verificações e as notificações funcionam igual, e seus valores continuam lá quando você volta. O Game Health dá um veredito curto no Simples e os arquivos e números exatos no Avançado. Uma instalação existente passa para Avançado.

O campo de busca no topo das **Configurações** procura em todas as abas ao mesmo tempo (`Ctrl+F` para ir até ele, `Esc` para limpar). **Configurações → Ajuda** responde às dúvidas comuns com o seu atalho, o seu controle e as suas notificações, e **Novidades**, ao lado, mostra as notas de cada versão.

## A biblioteca {#the-library}

**Configurações → Fonte** lista de onde vêm as conquistas; o escudo marca as plataformas oficiais. Veja [Fontes compatíveis](sources.md).

O seletor entre a busca e o botão `+` oferece seis visualizações: cartões grandes, capas verticais, uma versão compacta de cada, uma lista e uma tabela de detalhes com tempo de jogo e última sessão.

<div align="center">
<picture><source srcset="../assets/shot/library-views-800.webp 800w, ../assets/shot/library-views.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/library-views.png" width="800" height="492" alt="A visualização Detalhes da biblioteca com última conquista, última sessão e tempo de jogo" loading="lazy" decoding="async"></picture><br>
<sub>A visualização Detalhes: última conquista, última sessão e tempo de jogo de cada jogo</sub>
</div>

**Configurações → Aparência → Cartões da biblioteca** define o tamanho e o espaçamento dos cartões e o que cada um mostra (nome, barra de progresso, ícone da plataforma, ponto de saúde, botões). Para um jogo sem conquistas, a opção **Rótulo “Sem conquistas”** escreve essas palavras no cartão ou o deixa vazio. **Jogos concluídos** coloca um brilho platina em volta dos jogos com 100%.

Clique com o botão direito em um jogo para renomeá-lo, editar o tempo de jogo ou adicioná-lo a uma coleção. Um nome que você escolheu continua após as verificações.

Para agir em vários jogos, selecione-os com Ctrl+clique ou Shift+clique (Esc limpa a seleção), clique com o botão direito em um deles e escolha **Redefinir as conquistas de N jogos…**. Antes é feito um backup de cada jogo. Jogos cujas conquistas ficam na sua conta da loja (Steam, Epic, GOG...) são ignorados, e nada é redefinido enquanto um jogo está aberto.

### Coleções {#collections}

Coleções são seus próprios grupos de jogos. Clique com o botão direito em um jogo, escolha **Coleções** e marque uma ou crie uma nova. O botão de coleções, ao lado do filtro de jogos instalados, mostra uma coleção por vez, e os números do perfil acompanham.

<div align="center">
<img src="../assets/shot/collections-flow.webp" width="800" height="493" alt="Criando uma coleção Favoritos, adicionando um jogo pelo menu do botão direito e escolhendo-a no menu de filtro, de modo que a biblioteca e os totais do perfil se reduzem aos jogos dela" loading="lazy"><br>
<sub>Crie uma coleção, adicione jogos pelo menu do botão direito e filtre a biblioteca por ela</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/collections-panel-800.webp 800w, ../assets/shot/collections-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/collections-panel.png" width="800" height="289" alt="A biblioteca filtrada por uma coleção Favoritos, com os números do perfil contando só os jogos dela" loading="lazy" decoding="async"></picture><br>
<sub>Vendo uma coleção: o botão assume o ícone e a cor dela, e os totais contam só os jogos dela</sub>
</div>

**Editar coleção…**, no menu do botão, muda o nome, a cor, o ícone ou a imagem, ou exclui a coleção. Os jogos dela continuam na biblioteca.

<div align="center">
<picture><source srcset="../assets/shot/collection-editor.webp 550w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/collection-editor.png" width="360" height="337" alt="O editor de coleções, com nome, cor, ícone e imagem" loading="lazy" decoding="async"></picture><br>
<sub>O editor de coleções</sub>
</div>

### Estatísticas da biblioteca {#library-stats}

O botão redondo ao lado da taxa de conclusão, no cabeçalho do perfil, abre as **Estatísticas da biblioteca**: conclusão, conquistas desbloqueadas e bloqueadas, média por jogo, tempo de jogo, troféus e uma linha por plataforma. A seta ao lado recolhe o cabeçalho do perfil em uma linha.

<div align="center">
<picture><source srcset="../assets/shot/stats-overview-800.webp 800w, ../assets/shot/stats-overview.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-overview.png" width="800" height="514" alt="O painel Estatísticas da biblioteca: conclusão geral, conquistas desbloqueadas e bloqueadas, média por jogo e tempo de jogo" loading="lazy" decoding="async"></picture><br>
<sub>O resumo: conclusão, contadores, média por jogo e tempo de jogo</sub>
</div>

**Troféus** conta uma platina para cada jogo concluído e classifica suas outras conquistas por raridade (veja o [modo troféus](notifications.md#trophy-mode)). **Jogos platina** lista o que você concluiu e quando, e **Conquistas mais raras** as mais difíceis que você tem.

<div align="center">
<picture><source srcset="../assets/shot/stats-trophies-800.webp 800w, ../assets/shot/stats-trophies.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-trophies.png" width="800" height="514" alt="Os troféus, os jogos platina, as conquistas mais raras e a tabela por plataforma" loading="lazy" decoding="async"></picture><br>
<sub>Troféus, jogos platina, conquistas mais raras e totais por plataforma</sub>
</div>

## Temas {#themes}

**Configurações → Aparência** colore o app inteiro e o overlay no jogo. Escolha um dos treze temas e mude qualquer cor no editor logo abaixo: cada parte da janela pode ter uma cor, um degradê ou, nas superfícies grandes, uma imagem.

As mudanças aparecem na hora, mas só são salvas com **Salvar tema**: mantenha o nome para substituir esse tema ou digite outro. **Redefinir tudo** desfaz suas mudanças.

**Exportar tema…** salva um tema em um único arquivo `.awtheme` para compartilhar (salve antes um tema integrado com um nome seu). **Importar tema…** mostra uma prévia antes de instalar, e **Excluir tema** o remove. Um arquivo de tema só contém cores e imagens, então não pode executar nada. Os temas de outras pessoas estão na [galeria de temas](../gallery/themes/), e como compartilhar o seu está explicado em [Galerias da comunidade](community-galleries.md).

## Encontrar jogos e saves {#find-games-and-saves}

O AW Next encontra sozinho a maioria dos jogos. Se faltar algum, abra **Configurações → Pastas**:

- **Busca inteligente** procura em cada disco bibliotecas de jogos (“Games”, “Jeux”, “Repacks”, “Emulators” e as mesmas palavras em outros idiomas), as pastas registradas pelos seus launchers (`D:\Epic Games`, `D:\XboxGames`...) e a sua pasta Downloads, onde mantém só as pastas que realmente contêm um jogo. Ela mostra o que encontrou e não adiciona nada sem a sua permissão.
- **Adicionar uma pasta** acompanha uma pasta que você escolher.
- **Gerar configurações** faz uma verificação mais completa.

Se uma pasta for recusada, escolha a que contém diretamente as pastas de saves, as pastas de AppID, `steam_settings` ou as configurações do emulador. [Solução de problemas](troubleshooting.md#a-game-is-missing) lista as primeiras verificações. Se um jogo foi associado ao jogo Steam errado, clique com o botão direito e escolha **Definir o AppID manualmente…** (veja [Definir o AppID de um jogo à mão](advanced.md#set-a-games-appid-by-hand)).

Nenhuma chave da Steam Web API é necessária: as listas de conquistas vêm de fontes públicas e ficam no seu PC, então a biblioteca depois funciona offline ([como](sources.md#steam-metadata-without-an-api-key)).

## Notificações e Game Health {#notifications-and-game-health}

**Configurações → Notificação** escolhe como as conquistas aparecem: **Automático** (o padrão: dentro do jogo quando possível, senão como notificação do Windows), **Overlay no jogo**, **Notificação do Windows** ou **Ambos**. Se o Não incomodar do Windows as esconde enquanto você joga, ative **Notificações prioritárias**. Veja [Notificações](notifications.md).

Quando um jogo dá problema, o botão de **ferramentas** do cartão dele abre o **Game Health**: ele diz se o AW Next vê o jogo e as conquistas dele, e oferece os reparos que servem (veja [Game Health](game-health.md)). Para jogar um jogo de novo do zero, use [Redefinir as conquistas](advanced.md#reset-a-games-achievements), que faz backup de tudo antes.

## Bandeja e inicialização {#tray-and-startup}

Fechar a janela deixa o AW Next na bandeja do sistema, onde ele continua acompanhando conquistas e tempo de jogo. **Configurações → Geral** decide se ele inicia com o Windows. Para sair, use o menu do ícone.

## Atualizações e dados existentes {#updates-and-existing-data}

O AW Next procura novas versões no GitHub, nunca durante uma partida. Uma nova versão aparece com uma notificação e um botão na barra de título. Clique em qualquer um para ver o que mudou e escolha **Atualizar agora**, **Mais tarde** ou **Pular esta versão**; nada é baixado antes da sua escolha. Se um jogo estiver aberto, a instalação espera ele fechar. **Configurações → Verificar atualizações** verifica na hora. No Linux, veja [Atualizações no Linux](linux.md#updates).

### Versões nightly {#nightly-builds}

As nightlies (`X.Y.Z-nightly.N`) trazem correções e novidades antes da próxima versão, mas são menos testadas. Elas ficam na [página de versões do GitHub](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), marcadas como **Pre-release**, e no canal #nightly do [servidor do Discord](https://discord.gg/DjTMrDsXTh).

**Configurações → Geral → Canal de atualização** alterna entre **Estável** e **Nightly**. Voltar para **Estável** oferece na hora a versão mais recente, e seus dados ficam como estão.

Atualizar mantém tudo o que está em `%APPDATA%\Achievement Watcher Next`. Na primeira execução, o AW Next também importa uma instalação anterior, sem modificá-la:

| Você vem de | Importado de |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

Configurações, presets, temas, capas, tempo de jogo e backups são trazidos, e as capturas vão para `Pictures\Achievement Watcher Next`, a menos que você tenha escolhido outra pasta.

Na desinstalação, uma opção (desligada por padrão) também apaga suas configurações e dados (`--delete-app-data` em uma desinstalação silenciosa). Se uma atualização falhar sempre no mesmo arquivo, **Configurações → Avançado → Limpar caches** apaga só arquivos que podem ser baixados de novo (arquivos de atualização, listas de conquistas e ícones da Steam e da Ubisoft, ferramentas de reparo de emuladores); suas configurações, saves e backups ficam.

---

**Próximo:** [Fontes compatíveis](sources.md): o que o AW Next consegue ler e o que cada fonte precisa.

*Para adiantar: [Notificações](notifications.md) · [Game Health](game-health.md) · [Configuração do Goldberg / GBE](emulator-setup.md) · [Solução de problemas](troubleshooting.md)*

<div align="center">

[← Documentação](README.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
