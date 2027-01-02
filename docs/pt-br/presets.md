---
title: "Presets de notificação"
description: "O visual do popup de desbloqueio: os dez presets incluídos, a aba Presets de notificação e como compartilhar seus próprios arquivos .awpreset."
---

# Presets de notificação

Um **preset** é o visual do popup que aparece sobre o jogo: layout, cores, movimento e como ele mostra
um desbloqueio raro ou os 100%. Escolha um em **Configurações > Notificação > Predefinição** (o botão
de grade ao lado mostra todos como imagem), crie o seu em **Configurações > Presets de notificação**,
ou importe um que alguém compartilhou.

> [!NOTE]
> Presets só dão estilo ao popup. Com **Tipo de notificação** em *Notificação do Windows*, eles não
> são usados e a aba Presets de notificação fica oculta.

## Os presets incluídos {#the-bundled-presets}

| Preset | Como ele é |
| --- | --- |
| **AW Next** | O padrão: as cores do app, uma barra de destaque à esquerda, um ícone redondo e o nome do jogo acima da conquista. |
| **Steam Modern** | Um cartão azul-marinho com o logo do Steam atrás do texto, subindo de baixo. |
| **Steam Original** | Uma cópia do popup que o cliente Steam desenha hoje. |
| **Epic Games** | Plano e neutro, com uma única linha na borda esquerda. |
| **PlayStation** | O longo painel cinza a preto do console, com o logo do PlayStation pulsando à direita. |
| **Xbox** | Uma pílula escura com um anel verde girando em volta do ícone. |
| **Cover** | A imagem do jogo como fundo, com o maior texto da série. |
| **Glass** | Translúcido e discreto, sem cor até um desbloqueio raro ou de 100%. |
| **Arcade** | Verde sobre preto, como um terminal antigo. Um desbloqueio raro fica âmbar. |
| **Slim** | Metade da altura dos outros, sobre preto puro, feito para telas OLED. |

Todos os presets têm a mesma largura, então trocar nunca desloca o popup para o lado.

### Os quatro estados que todo preset desenha {#the-four-states-every-preset-draws}

| Estado | Como ele é |
| --- | --- |
| **Normal** | A cor própria do preset. |
| **Rara** | Ouro em 5% ou menos, prata até 10%, bronze até 15% (limites em **Configurações > Geral > Limites de raridade**), com a taxa de desbloqueio no cartão. |
| **100% concluído** | Um visual mais claro com borda dupla. |
| **Progresso** | Uma barra de progresso com o rótulo `atual/máx - %`. |

Cada console pode ter seu próprio preset e som em **Configurações > Notificação > Emuladores e
recomp**. Um preset toca o som escolhido na aba Notificação, a menos que traga o seu (veja
[Compartilhar um preset](#share-a-preset)). **Opacidade**, na aba Notificação, define o quanto o popup
é transparente.

> [!NOTE]
> Nomes antigos continuam valendo: `Shirow`, `Default`, `Midnight` e `xqjan` viram **AW Next**,
> `Steam` vira **Steam Modern**, `PS4` e `PS5 enhanced` **PlayStation**, `Xbox 360` e `Xbox One`
> **Xbox**, `Game Cover` e `Sunset` **Cover**, `Clean`, `Modern` e `Smooth Pop` **Glass**,
> `Neon Future` e `LAZ0RBOX` **Arcade**, e os da comunidade `ArmsofGod`, `Epic Preset` e `mudoss`
> viram **Pantheon**, **Onyx** e **Outline**. `Hexagon`, `Indiana` e `TigerDX Award` voltam para
> **AW Next**. Um preset seu com um desses nomes tem prioridade.

## Crie o seu {#design-your-own}

O editor é a aba **Configurações > Presets de notificação**. Tudo se ajusta com controles comuns: sem
código nem arquivo para editar.

1. Escolha um ponto de partida ou aperte **Me surpreenda**.
2. Mude os controles enquanto acompanha a prévia ao vivo.
3. Aperte **Criar predefinição**. Nada é salvo antes disso.

<div align="center">
<picture><source srcset="../assets/shot/notification-preset-panel-800.webp 800w, ../assets/shot/notification-preset-panel-1280.webp 1280w, ../assets/shot/notification-preset-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notification-preset-panel.png" width="720" height="529" alt="Presets de notificação"></picture><br>
<sub>Comece de um design completo e ajuste-o sob uma prévia ao vivo do popup real, que fica na tela enquanto os controles rolam</sub>
</div>

### Pontos de partida {#starting-points}

A primeira fileira tem catorze designs completos (*Classic*, *Aurora*, *Neon*, *Cover*, *Minimal*,
*Console*, *Terminal*, *Slate*, *Paper*, *Ember*, *Frost*, *Poster*, *Pixel* e *Ribbon*). Escolher um
ajusta todos os controles de uma vez; fique com ele ou mude. **Me surpreenda** cria um design
aleatório. **Duplicar** mantém o design atual com um novo nome, para que **Criar predefinição**
adicione um preset em vez de substituir o de partida.

### A prévia {#the-preview}

A prévia é o popup de verdade, e fica no topo enquanto os controles rolam.

| Controle | O que mostra |
| --- | --- |
| **Cartão** | O popup no próprio tamanho. |
| **Comparar** | Todos os estados lado a lado, incluindo os dois popups de tempo de jogo. |
| **Tela** | O popup numa tela simulada (de 720p a 4K), no tamanho e na posição reais. Ali se mudam **Posição** e **Escala**. |
| **Normal / Rara / 100% / Progresso** | Qual estado mostrar. **Início da partida** e **Fim da partida** mostram os popups de tempo de jogo, com suas próprias palavras se você escreveu alguma (Configurações > Notificação > Tempo de jogo). |
| **Reproduzir** | Toca uma vez a entrada, a permanência e a saída do popup. |
| **Fundo** | Sobre o que o popup aparece: nada, uma cena escura, uma clara ou uma imagem da sua biblioteca. |

A caixa acima dos grupos filtra os controles enquanto você digita. **Ctrl+Z** e **Ctrl+Y** desfazem e
refazem.

### Os controles {#the-controls}

No modo **Simples**, a parte **Avançado** de cada grupo fica oculta.

| Grupo | O que ajusta |
| --- | --- |
| **Layout e tamanho** | Onde fica o ícone, alinhamento do texto, largura, espaçamentos e se o nome do jogo aparece. |
| **Texto** | A fonte (uma de cinco, ou seu próprio arquivo TTF, OTF, WOFF ou WOFF2 de até 4 MB), tamanhos, número de linhas e cores. No Avançado: peso, maiúsculas, espaçamento, sombra e contorno. |
| **Cores e fundo** | Uma cor, um degradê, a imagem do jogo (o banner da loja ou a imagem ampla sem título) ou uma sua, escurecida ou desfocada atrás do texto, mais cor do texto, destaque e opacidade. No Avançado, uma textura e um zoom lento na imagem enquanto o popup aparece. |
| **Ícone** | Tamanho e forma (quadrado arredondado, círculo, squircle, hexágono ou losango), e no Avançado uma borda e um brilho. Um **logo** (PNG, JPEG, GIF, WebP ou BMP, até 5 MB) pode ficar atrás do texto. |
| **Borda e cantos** | O arredondamento dos cantos, a barra de destaque ou o contorno e sua espessura. |
| **Sombra e brilho** | Profundidade da sombra, brilho e se ele pulsa enquanto o popup aparece. |
| **Animação e duração** | Por onde o popup entra e sai, e quanto tempo fica. No Avançado: distância, velocidade e curvas. |
| **Raro e 100%** | Cores para raro e 100%, uma tonalidade sobre o cartão todo, a barra de progresso e um selo com a taxa de desbloqueio. No Avançado: os níveis prata e bronze e um cadeado para conquistas ocultas. |
| **Som** | Um som só para este preset. Deixe em **Configuração do app** para usar o da aba Notificação. |

| Botão | O que faz |
| --- | --- |
| **Pré-visualizar** | Mostra o design como um popup real na tela, sem salvar. |
| **Criar predefinição** | Salva e seleciona. Quando o nome é o de um preset seu, vira **Atualizar predefinição** e o substitui. |
| **Editar uma predefinição** | Carrega de volta um dos seus presets nos controles. |
| **Redefinir** | Volta os controles ao design padrão. Nada muda no disco. |
| **Renomear** / **Excluir** | Aparecem quando um preset seu está carregado. Configurações que o usavam seguem o novo nome. |
| **Exportar** / **Importar** | Levam um preset para outro PC: veja [Compartilhar um preset](#share-a-preset). |

Só presets feitos no editor podem ser editados ou excluídos; os incluídos nunca mudam. Seus presets
ficam em `%APPDATA%\Achievement Watcher Next\presets\Users Presets` e sobrevivem às atualizações.

### O editor de layout {#the-layout-editor}

**Editor**, abaixo da prévia, abre o design em tela cheia: o cartão no meio, as camadas à esquerda,
as configurações do que estiver selecionado à direita.

<div align="center">
<picture><source srcset="../assets/shot/preset-editor-800.webp 800w, ../assets/shot/preset-editor-1280.webp 1280w, ../assets/shot/preset-editor-1920.webp 1920w, ../assets/shot/preset-editor.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/preset-editor.png" width="800" height="493" alt="O editor de layout: as ferramentas para adicionar elementos no alto, as camadas à esquerda, o cartão no meio com a escolha de estado e fundo embaixo, e as configurações à direita" loading="lazy" decoding="async"></picture><br>
<sub>O editor de layout: camadas à esquerda, cartão no meio, configurações à direita</sub>
</div>

- Arraste para mover, puxe um canto para redimensionar, use a alça redonda para girar.
- **?** lista todos os atalhos e repete o tour curto.

| | O que faz |
| --- | --- |
| **Adicionar** | Um texto, uma imagem, um retângulo, uma elipse, uma linha ou um ícone (troféu, medalha, coroa, estrela e outros). Um GIF ou WebP animado (até 5 MB) toca no cartão. |
| **Imagem do jogo** | O logo, a capa, o banner ou o ícone do jogo da conquista desbloqueada. Cada jogo mostra o seu; sem logo, o espaço fica vazio. |
| **Luz em movimento** | Uma luz que corre pela borda do cartão, ou de qualquer retângulo ou elipse, na velocidade que você escolher. Ela usa a cor da categoria ou a sua, e acompanha a borda quando uma descrição longa deixa o cartão mais alto. |
| **Palavras do popup** | Um texto pode ter `{game}`, `{title}`, `{detail}`, `{rarity}`, `{tier}`, `{unlocked}`, `{total}`, `{dlc}`, `{level}`, `{rank}` e `{xp}`, trocados pelo nome do jogo, a conquista, a descrição, a taxa de desbloqueio, a categoria, quantas conquistas você tem e quantas o jogo tem, o DLC a que ela pertence, o nível ou o ranque do seu perfil, ou os pontos que ela dá. Os três últimos ficam vazios até você ativar **Nível do perfil** nas configurações. |
| **Preenchimento e efeitos** | Cor, degradê ou a cor do nível do popup (bronze, prata ou ouro). Sombra, brilho, cantos arredondados, linhas tracejadas, espelhamento. Uma forma marcada como **vazada** abre um buraco no cartão. |
| **Um estado por vez** | **Editar: Todos** muda um elemento em todos os estados; **Editar: só ouro** (ou o estado mostrado) só naquele. A escolha continua de um elemento para outro e acompanha o estado mostrado, até você escolher Todos. **Visível** funciona igual, então uma coroa pode aparecer só no ouro. |
| **Movimento** | Como cada elemento entra (esmaecer, subir, zoom, digitação e outros), depois de qual atraso, e se continua se mexendo (pulsar, flutuar, girar, reflexo). A **Linha do tempo** embaixo mostra e ajusta quando cada um entra. |
| **Camadas** | O olho esconde um elemento, o cadeado o trava, as setas mudam a ordem. **Shift** ou **Ctrl** + clique seleciona vários; **Ctrl+C** e **Ctrl+V** os copiam, inclusive para outro preset. |

## Personalizar um preset incluído {#customize-a-bundled-preset}

**Personalizar uma predefinição** (modo Avançado), no topo do editor, muda algumas coisas de um preset
incluído: **fundo**, **cor do texto**, **destaque**, **borda**, **brilho**, **fonte** e **logo**.
Marque o que quer mudar. Só suas mudanças são salvas, por cima do preset incluído, então quando uma
atualização o melhora, sua versão melhora junto.

<div align="center">
<picture><source srcset="../assets/shot/preset-customize-panel-800.webp 800w, ../assets/shot/preset-customize-panel-1280.webp 1280w, ../assets/shot/preset-customize-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/preset-customize-panel.png" width="720" height="529" alt="Personalizando o preset AW Next com um arquivo de fonte e um logo, com prévia ao vivo" loading="lazy" decoding="async"></picture><br>
<sub>AW Next com um arquivo de fonte próprio e um logo no canto superior direito: só as seções marcadas mudam</sub>
</div>

- Funciona com os presets incluídos que desenham o cartão padrão. Os da comunidade (Batman, Onyx,
  Outline e outros) têm layout próprio e não aparecem.
- Um preset personalizado não pode ser exportado. Para compartilhar um design, crie-o no editor.
- A fonte de navegador do OBS mostra o preset incluído sem suas mudanças.
- Um brilho grande ou uma borda larga podem ser cortados na beira do popup.

## Importar um tema do Steam Achievement Notifier {#import-a-theme-from-steam-achievement-notifier}

Temas do **Steam Achievement Notifier** (SAN) vêm inteiros e aparecem e se movem como no SAN. Dois
botões da aba **Presets de notificação** os importam:

- **Importar tema SAN** lê um arquivo `.san`, ou o `usertheme.json` de um tema que o SAN já
  descompactou.
- **Importar do SAN neste PC** importa todos os temas salvos no SAN neste PC. Os quatro temas em uso
  (normal, semirraro, raro e 100%) viram um preset, `SAN - <theme name>` (nome do tema), e cada outro
  tema um preset próprio. Rodar de novo os atualiza em vez de criar cópias.

O preset leva as imagens, a fonte e os sons do tema, então o SAN não é mais necessário, e ele pode ser
exportado como `.awpreset`. **Editar uma predefinição** mostra as configurações do próprio tema para o
nível da prévia (cartão, fundo, texto, brilho, contorno e ícone), com **Desenhado por** para desenhar
esse nível com outro tema SAN importado e **Imagem do troféu** para seguir o nível ou mostrar sempre
uma cor. **Voltar ao tema importado** desfaz suas mudanças.

O cartão do SAN usado numa notificação segue suas configurações de raridade no AW Next. Um som raro ou
de 100% escolhido no AW Next vence o do tema, e posição e tamanho vêm da aba **Notificação**. Depois
de importar, um relatório lista o que não pôde vir.

### O que é verificado antes de instalar {#what-is-checked-before-anything-is-installed}

Um arquivo de tema vem do PC de outra pessoa, então passa pelas mesmas verificações de um
`.awpreset`: nada nele é executado, só imagens, fontes e sons são extraídos, dentro de limites de
tamanho, e uma importação que falha deixa seus presets intactos.

## Compartilhar um preset {#share-a-preset}

**Exportar** e **Importar**, na aba **Presets de notificação**, levam um preset como um único arquivo
`.awpreset`, com imagens, fontes e som.

A [galeria de presets](../gallery/) reúne esses arquivos: **Galeria de predefinições** a abre, e
**Publicar na galeria…** envia o seu pelo app. O que um
envio precisa ter está em [As galerias da comunidade](community-galleries.md).

**Exportar** salva o que o cartão mostra, com o nome do campo **Nome**, mesmo que você ainda não o
tenha criado. Nada do seu PC vai junto: nenhum caminho, nome de conta ou configuração sua.

**Importar** verifica o arquivo e o instala. Se o nome já existe, escolha **Manter ambas** (a
importação vira `Nome (2)`) ou **Substituir**. O preset importado fica selecionado e aparece em
**Editar uma predefinição**, de onde dá para exportar de novo ou excluir.

### O que é verificado antes de instalar {#what-is-checked-before-anything-is-installed-1}

O arquivo inteiro é recusado, nunca instalado pela metade, quando:

- não é um pacote de preset, ou o arquivo de descrição falta ou está corrompido;
- exige um AW Next mais novo;
- traz um programa, um script ou qualquer coisa fora de `preset/` e `sounds/`;
- um caminho interno aponta para fora da própria pasta.

Nada de um pacote é executado durante a verificação. Depois, o preset aparece na mesma janela isolada
de um preset incluído.

### O que um pacote contém {#what-a-package-contains}

```text
manifest.json     name, description, author, version, tags, format version,
                  minimum AW Next version, and the designer settings
preset/           index.html, style.css, images and fonts (relative paths only)
sounds/           optional audio, added to your sound list on import
```

Importar nunca muda o som que você escolheu nem sobrescreve um dos seus: um arquivo diferente com o
mesmo nome chega como `name (2)`. O campo `author` só é preenchido se você mesmo pôs seu nome no
preset.

<div align="center">

[← Documentação](README.md) · [Notificações](notifications.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
