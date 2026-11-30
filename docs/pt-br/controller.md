---
title: "Guia do controle"
description: "Use um controle Xbox, PlayStation ou Switch para operar o Achievement Watcher Next e o overlay dentro do jogo, e sinta um desbloqueio pela vibração."
---

# Guia do controle (gamepad)

Um controle pode operar a janela principal e o overlay dentro do jogo. Os dois são configurados em
**Configurações → Controle**.

<div align="center">
<picture><source srcset="../assets/shot/controller-panel-800.webp 800w, ../assets/shot/controller-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/controller-panel.png" width="720" height="529" alt="Configurações - Controle"></picture><br>
<sub>Navegação do overlay e do app, layout e atribuições de botões por atalho</sub>
</div>

## As duas chaves {#the-two-switches}

| Configuração | Padrão | O que cobre |
|---|---|---|
| **Controlar o app com o controle** | Ligado | A janela principal: biblioteca, páginas dos jogos, configurações e busca. |
| **Controlar o overlay no jogo com um controle** | Desligado | O overlay, enquanto você joga. |

## Os atalhos de relance {#shortcuts-at-a-glance}

Aqui os botões têm o nome do Xbox; o app mostra no layout que você escolher.

<div align="center">
<img src="../assets/img/controller-map.svg" width="700" height="422" alt="Um gamepad com os atalhos padrão: LT abre o Estado do jogo, RT inicia o jogo, LB e RB trocam a aba das configurações, o direcional move o foco, A confirma, B cancela, X pesquisa, Y e Start abrem as Configurações, mais as três combinações do overlay" loading="lazy">
</div>

| Atalho | Padrão | Onde |
|---|---|---|
| Abrir / fechar o overlay | **Back + Start + LB** | No jogo |
| Alternar a navegação do overlay | **LB + X** | Overlay aberto |
| Mover e rolar o overlay | **LB + RB** (segurados) | Overlay aberto |
| Confirmar | **A** | App + overlay |
| Voltar / cancelar | **B** | App + overlay |
| Focar a caixa de busca | **X** | App + overlay |
| Abrir as Configurações / as opções do overlay | **Y** | App + overlay |
| Abrir as Configurações | **Start** | App |
| Iniciar o jogo selecionado | **RT** | App, biblioteca |
| Abrir o Estado do jogo do jogo selecionado | **LT** | App, biblioteca |
| Aba anterior / seguinte das configurações | **LB** / **RB** | App, Configurações abertas |
| Rolar a página | **LB** / **RB** | App, Configurações fechadas |

O atalho do overlay usa três botões para não disparar sem querer no jogo. Todo atalho do overlay pode
ser mudado e aceita de um a três botões.

## Opções {#options}

- **Layout do controle**: os nomes de botões exibidos. **Auto** segue o controle conectado; os outros
  são **Xbox**, **PlayStation** e **Switch**.
- **Backend do controle**: **Auto** escolhe sozinho, **XInput** funciona com mais controles,
  **GameInput** combina com versões recentes do Windows.
- **Atribuições**: de um a três botões por atalho. Dois atalhos podem dividir um botão. O atalho que
  abre o overlay também aceita o botão **Guide**; os outros dois atalhos do overlay não.
- **Focar o overlay ao abrir**: muitos jogos pausam quando o overlay recebe o foco. Desligado por
  padrão.
- **Enviar Esc para o jogo ao abrir com o controle**: aperta Esc no jogo logo antes de o overlay
  abrir, para que muitos jogos pausem ou abram o menu. Desligado por padrão.

## Janela do app {#app-window}

Aperte qualquer botão na janela principal e aparece um contorno de foco. O direcional ou o analógico
esquerdo o movem, e os atalhos acima valem. Na biblioteca, **A** abre o jogo selecionado. **B**
primeiro sai de um campo de texto, depois volta. Mexer o mouse ou apertar uma tecla devolve o
controle ao mouse e ao teclado.

## Overlay dentro do jogo {#in-game-overlay}

**LB + X** liga a navegação no overlay aberto: um pequeno selo **UI** aparece no cabeçalho, o
direcional ou o analógico esquerdo movem o foco, **X** vai para a busca e **Y** abre as opções. O
resto está no [guia do overlay](overlay.md).

> [!IMPORTANT]
> O Windows não deixa outro app ficar com o controle só para si, então o jogo ainda pode reagir aos
> botões enquanto o overlay está aberto. Para pausar o jogo, ligue **Focar o overlay ao abrir** ou
> **Enviar Esc para o jogo ao abrir com o controle**.

## Controles compatíveis {#supported-pads}

Controles Xbox, PlayStation DualShock 4 e DualSense, e controles Switch Pro. Os de PlayStation e
Switch não precisam de driver extra.

## Quando um controle não é detectado {#when-a-controller-is-not-detected}

1. Confira se a chave certa está ligada: o app e o overlay têm uma cada.
2. Escolha o backend **XInput**.
3. Confira o controle no painel de controladores de jogo do Windows (`joy.cpl`). Se o Windows não o
   vê, o AW Next também não.
4. Para um relato de bug, adicione `debugLogging = true` em `[controller]` no arquivo
   `%APPDATA%\Achievement Watcher Next\cfg\options.ini`, reinicie e depois retire: o log cresce rápido.

## No Linux {#on-linux}

Os atalhos funcionam do mesmo jeito. Enquanto o Steam Input roda, o AW Next lê só os controles
virtuais do Steam, para não contar um toque duas vezes. O Steam Deck é tratado em
[Linux e o Steam Deck](linux.md#steam-deck).

---

**Próximo:** [Estado do jogo](game-health.md) - o painel de cada jogo que diz por que ele é acompanhado ou não.

<div align="center">

[← Documentação](README.md) · [Guia do overlay](overlay.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
