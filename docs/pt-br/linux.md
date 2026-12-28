---
title: "Rastreador de conquistas para Linux e Steam Deck"
description: "Instale o AppImage e mantenha-o atualizado, associe o overlay a uma tecla no GNOME ou KDE e execute jogos pela Steam, Proton, Lutris, Heroic ou Bottles."
---

# Rastreador de conquistas para Linux e Steam Deck

O AW Next roda de forma nativa no Linux (x64), não pelo Wine. Ele acompanha jogos abertos com Steam e Proton, Wine, Lutris, Heroic ou Bottles, jogos nativos do Linux e os emuladores suportados, com a mesma biblioteca, os mesmos popups, o mesmo overlay e o mesmo tempo de jogo do Windows.

A versão para Linux é **beta**: foi testada no GNOME e no KDE Plasma e com jogos de teste, mas não em muitas máquinas reais. Se algo não funcionar, uma [issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) com a sua distribuição, o seu desktop e os seus logs é o que mais ajuda.

## Instalação {#install}

1. Baixe `Achievement.Watcher.<version>.AppImage` da [versão mais recente](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest).
2. Coloque-o em uma pasta sua, como `~/Applications`, e torne-o executável: no gerenciador de arquivos, **Propriedades > Permitir executar o arquivo como programa**, ou no terminal:

   ```bash
   chmod +x Achievement.Watcher.*.AppImage
   ```

3. Abra-o e siga o guia da primeira execução (veja [Primeiros passos](getting-started.md)).

Se ele não abrir, instale o FUSE 2: `libfuse2t64` no Ubuntu 24.04 e posteriores, `libfuse2` em Ubuntu e Debian mais antigos, `fuse-libs` no Fedora, `fuse2` no Arch.

O AW Next se adiciona ao menu de aplicativos. **Configurações > Geral > Iniciar com o sistema** o abre na bandeja a cada login. Seus dados ficam em `~/.config/Achievement Watcher Next`.

## Atualizações {#updates}

O AppImage se atualiza sozinho a partir das mesmas versões do app do Windows, depois de perguntar. Se um jogo estiver aberto, ele espera o jogo fechar. As versões nightly se atualizam do mesmo jeito (veja [Versões nightly](getting-started.md#nightly-builds)).

O novo arquivo tem a nova versão no nome. Se você criou um atalho próprio para o AppImage, aponte-o para `~/.local/bin/achievement-watcher`, que sempre segue o arquivo atual.

## Desktops suportados {#supported-desktops}

Testado no GNOME e no KDE Plasma (Wayland e X11), e no Hyprland e no COSMIC. Outros desktops podem funcionar, mas não foram testados.

- **Wayland**: o AW Next reinicia uma vez pelo XWayland para que os popups e o overlay fiquem acima dos jogos. Sem XWayland (`xwayland.enabled = false` no Hyprland) ele funciona mesmo assim, mas o desktop posiciona os popups como janelas comuns, e um popup tira o teclado do jogo enquanto aparece.
- **Bandeja**: KDE e COSMIC mostram o ícone como está. O GNOME precisa da extensão AppIndicator (ligada por padrão no Ubuntu). O Hyprland precisa de uma barra com bandeja, como o módulo `tray` do Waybar.
- As **notificações** são as do desktop. O Não perturbe as esconde, a menos que **Configurações > Notificação > Notificações prioritárias** esteja ligado. No Hyprland, rode um serviço de notificações como mako, dunst ou SwayNC; o mako precisa de `layer=overlay` na configuração para aparecer acima de um jogo em tela cheia. O popup do próprio AW Next aparece acima do jogo em qualquer caso.
- As opções que só existem no Windows estão marcadas como tal nas Configurações.

## Capturas e clipes {#screenshots-and-clips}

Capturas e clipes de cada conquista funcionam no X11 e no Wayland. Os clipes usam o gpu-screen-recorder quando ele está instalado.

No Wayland, na primeira captura o desktop pergunta se os apps podem fazer capturas de tela. Clique em **Permitir** (no GNOME e no Hyprland, Enter escolhe **Negar**). Se você negou, rode isto para ser perguntado de novo:

```bash
flatpak permission-remove screenshot screenshot
```

Com o gpu-screen-recorder, o primeiro clipe pergunta qual tela compartilhar. A escolha é lembrada, então os clipes seguintes não perguntam de novo, e as capturas também a usam numa área de trabalho que não oferece permissão de captura de tela.

## Atalho do overlay {#overlay-shortcut}

`Ctrl+Shift+K` abre o overlay quando um jogo do Wine ou do Proton está em foco. No Wayland, o AW Next não vê as teclas apertadas em uma **janela Wayland nativa** (um jogo de Linux em modo Wayland, ou o driver Wayland do Proton). Para esses jogos, crie nas configurações de teclado do seu desktop um atalho que rode este comando, trocando `you` pelo seu nome de usuário (escreva o caminho completo, o GNOME não entende `~`):

```bash
/home/you/.local/bin/achievement-watcher --toggle-overlay
```

Ele abre ou fecha o overlay do AW Next em execução, e continua funcionando depois das atualizações.

- **GNOME:** **Configurações > Teclado > Ver e personalizar atalhos > Atalhos personalizados > Adicionar atalho**.
- **KDE Plasma 6:** **Configurações do sistema > Teclado > Atalhos > Adicionar novo > Comando ou script**.
- **KDE Plasma 5:** **Configurações do sistema > Atalhos > Atalhos personalizados > Editar > Novo > Atalho global > Comando/URL**.
- **Hyprland** 0.55 e posteriores, em `~/.config/hypr/hyprland.lua`:

  ```lua
  hl.bind("CTRL + SHIFT + K", hl.dsp.exec_cmd("/home/you/.local/bin/achievement-watcher --toggle-overlay"))
  ```

  Em um `hyprland.conf` antigo:
  `bind = CTRL SHIFT, K, exec, /home/you/.local/bin/achievement-watcher --toggle-overlay`.
- **COSMIC:** **Configurações > Dispositivos de entrada > Teclado > Atalhos de teclado > Atalhos personalizados > Adicionar atalho**.

No Hyprland, esta regra de janela mantém um jogo em tela cheia com o overlay por cima:

```lua
hl.window_rule({ name = "aw-next-overlay", match = { title = "Achievements Overlay" }, float = true, pin = true })
```

Um controle também abre o overlay (veja o [guia do controle](controller.md)).

## Pedido do chaveiro {#keyring-prompt}

O AW Next criptografa seus logins com o chaveiro do desktop (GNOME Keyring ou KDE Wallet). Com o **login automático**, o chaveiro fica trancado quando a sessão começa, então o desktop pede para você destrancá-lo (ou criar um) na primeira vez que o AW Next precisa dele. Se você cancelar, o AW Next continua funcionando e pergunta de novo na próxima inicialização.

## Jogos e launchers {#games-and-launchers}

- **Steam**: é encontrada venha ela da sua distribuição, do Flathub ou do Snap, com as bibliotecas em outros discos e o prefixo do Proton de cada jogo. O AW Next só mostra o próprio popup para jogos da Steam com **Configurações > Notificação > Jogos do cliente Steam** ligado.
- **Lutris** e **Bottles**: os jogos deles são listados com o prefixo.
- **Heroic**: os jogos da Epic instalados pelo Heroic contam como jogos da Epic.
- **Xbox**: conecte sua conta Xbox em **Configurações > Contas** para importar sua biblioteca do Xbox PC com as conquistas desbloqueadas e a raridade delas, lidas da Xbox Network. A fonte **Xbox PC** oferece **Na biblioteca** e **Na biblioteca + consoles**; **Instalados** lista o que o app Xbox instalou, por isso só existe no Windows.
- **Wine puro**: o prefixo `~/.wine` e qualquer pasta de prefixo que você adicionar.
- **Jogos nativos do Linux** com Goldberg ou GBE Fork são lidos das pastas de save do Linux.
- **Emuladores**: RPCS3, shadPS4, RetroArch e Xenia são encontrados nas pastas do Linux, incluindo as versões do Flathub do RPCS3 e do shadPS4.

Toda fonte funciona dentro do prefixo do Wine ou do Proton de um jogo, e a **Busca inteligente** percorre sua pasta pessoal, seus outros discos e todos os prefixos conhecidos. **Jogar** abre um jogo pelo launcher dele. Os reparos do [Game Health](game-health.md) também funcionam, dentro do prefixo do jogo.

## Steam Deck {#steam-deck}

O suporte ao Steam Deck está em **beta**. Em um Deck de verdade, o modo Desktop, a volta ao modo Jogo e o plugin do Decky funcionam. O popup próprio do AW Next no modo Jogo ainda não foi confirmado nele.

- No **modo Desktop**, o AW Next funciona como em qualquer desktop Linux e encontra os jogos do cartão microSD.
- Com **Iniciar com o sistema** ligado, ele também roda no **modo Jogo** e mostra cada conquista em um popup próprio no canto superior esquerdo.
- O **plugin do Decky**, na pasta `decky/` do repositório, envia as conquistas para as notificações da própria Steam. Baixe `aw-next-decky.zip` na [página de versões](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), ative o modo desenvolvedor no Decky e escolha **Install Plugin from ZIP File**.

Se você testar em um Deck de verdade, uma [issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) contando o que viu ajuda.

## Relatar um problema {#reporting-a-problem}

Informe sua distribuição, seu desktop (GNOME ou KDE, Wayland ou X11), como o jogo roda (Steam com Proton, Lutris, Heroic, Bottles, Wine) e os arquivos em `~/.config/Achievement Watcher Next/logs`.

<div align="center">

[← Documentação](README.md) · [Primeiros passos](getting-started.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
