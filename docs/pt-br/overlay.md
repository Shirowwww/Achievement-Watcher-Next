---
title: "Lista de conquistas dentro do jogo (overlay)"
description: "A lista de conquistas dentro do jogo aberta com Ctrl+Shift+K: busca, filtros, raridade, descrições ocultas e personalização."
---

# Lista de conquistas dentro do jogo (overlay)

O overlay mostra a lista de conquistas do jogo em andamento, por cima do jogo: nomes, descrições,
estado, datas de desbloqueio e progresso. Arraste-o pelo cabeçalho; ele fica por cima.

<div align="center">
<picture><source srcset="../assets/shot/overlay-800.webp 800w, ../assets/shot/overlay.webp 900w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/overlay.png" width="360" height="640" alt="Lista de conquistas do overlay dentro do jogo"></picture><br>
<sub>Colunas de estado, raridade e data, com busca e filtros</sub>
</div>

## Como abro a lista de conquistas em um jogo? {#how-do-i-open-the-achievement-list-in-a-game}

Pressione `Ctrl+Shift+K` enquanto um jogo compatível estiver rodando, e de novo para fechar a lista.
No controle, o atalho padrão é **Back + Start + LB**.

No Linux com Wayland, um jogo que roda em uma janela Wayland nativa nunca repassa a tecla ao AW Next.
Associe `~/.local/bin/achievement-watcher --toggle-overlay` a uma tecla nas configurações de teclado
do seu ambiente. Veja [Atalho do overlay](linux.md#overlay-shortcut).

## O overlay é a mesma coisa que o popup de desbloqueio? {#is-the-overlay-the-same-as-the-unlock-popup}

Não. O popup aparece sozinho por alguns segundos quando algo é desbloqueado, e a aparência dele é um
preset (veja [Notificações](notifications.md)). O overlay é a lista completa de um jogo, que você
abre e fecha.

## O que ele mostra {#what-it-shows}

- O número de conquistas desbloqueadas e a porcentagem de conclusão.
- Uma linha por conquista com o estado (`Desbloqueada` ou `Bloqueada`), a data de desbloqueio e uma
  barra de progresso para as conquistas com contador.
- Um selo de raridade (`★ 12.3%`) quando a taxa de desbloqueio é conhecida, em ouro, prata ou bronze
  para as raras. **Configurações > Geral > Selos de raridade** muda a classificação.
- As conquistas fixadas primeiro. O pequeno alfinete de uma linha bloqueada fixa ou solta; ele some
  quando a conquista é desbloqueada.
- Em **Desbloqueada**, botões para a captura e o clipe feitos nesse desbloqueio, quando existem.

## Conquistas ocultas {#hidden-achievements}

Uma conquista oculta que você não desbloqueou mantém a descrição coberta: *Oculta - clique para
revelar*. Clique nela, ou aperte **A** no controle, para revelar só essa. A busca ignora as descrições
cobertas.

<div align="center">
<picture><source srcset="../assets/shot/overlay-hidden-800.webp 800w, ../assets/shot/overlay-hidden-1280.webp 1280w, ../assets/shot/overlay-hidden.webp 1848w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/overlay-hidden.png" width="560" height="485" alt="A lista do overlay duas vezes: descrições ocultas cobertas, depois uma revelada" loading="lazy" decoding="async"></picture><br>
<sub>Antes e depois de um clique em "We've all been there before...": só essa descrição é revelada</sub>
</div>

## Busca e filtros {#search-and-filters}

- A caixa de busca filtra por nome e descrição enquanto você digita. `/` vai até ela, `Esc` a limpa.
- **Todos**, **Desbloqueada**, **Bloqueada** e **Em andamento** filtram a lista.
- Clique no cabeçalho **Raridade**, **Data** ou **Status** para ordenar; um segundo clique inverte a
  ordem, um terceiro volta à ordem normal.

## Controle (gamepad) {#controller-gamepad}

Ative **Controlar o overlay no jogo com um controle** em **Configurações > Controle**. Depois
**Back + Start + LB** abre ou fecha o overlay, **LB + X** deixa você navegar nele, e segurar
**LB + RB** move o overlay com o analógico esquerdo e rola com o direito. Todo atalho pode ser
mudado. O [guia do controle](controller.md) tem os detalhes.

## Personalização {#customization}

O botão **⚙** no cabeçalho do overlay abre as opções:

- **Destaque**: cinco cores, a sua, ou **Usar o tema do aplicativo** para seguir a janela principal.
- **Densidade**, **Tamanho do ícone** e **Zoom** (80% a 125%).
- **Opacidade**: de 20% a 100% para o fundo do painel.
- Chaves para mostrar ou esconder a barra de estatísticas, as barras de progresso, os selos de
  raridade e as descrições.

As mudanças valem na hora e são salvas. **Restaurar padrões** traz de volta a aparência original. As
opções também funcionam pelo teclado.

## Atalhos de teclado (overlay aberto) {#keyboard-shortcuts-overlay-open}

- `Ctrl+Alt+Shift+Setas` - mover o overlay.
- `Ctrl+Alt+Shift+1` … `5` - colocá-lo em uma posição fixa.
- `Ctrl+Alt+Shift+C` - deixar os cliques passarem para o jogo; aperte de novo para trazê-los de volta.
- `Ctrl+Alt+Shift+F` - dar o teclado a ele para buscar ou usar os menus; aperte de novo para devolver o teclado ao jogo.

**Atalho de mouse do overlay** e **Atalho de teclado do overlay** em **Configurações > Geral** mudam os dois últimos.

## Observações {#notes}

- O overlay usa o idioma do aplicativo.
- Depois da primeira abertura, ele fica pronto em segundo plano por 5 minutos, então reabre quase na
  hora.
- O texto das conquistas é só exibido, nunca executado.

<div align="center">

[← Documentação](README.md) · [Guia de notificações](notifications.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
