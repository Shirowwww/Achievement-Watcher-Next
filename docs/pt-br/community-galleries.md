---
title: "As galerias da comunidade"
description: "Use um preset de notificação ou um tema feito por outra pessoa, ou envie o seu para a galeria da comunidade."
---

# As galerias da comunidade

Duas galerias, as mesmas regras.

| | | |
|---|---|---|
| [Galeria de presets](../gallery/) | `.awpreset` | O popup de notificação: layout, tipografia, cores, movimento e som |
| [Galeria de temas](../gallery/themes/) | `.awtheme` | O resto do app: janela, barra de título, biblioteca, listas de conquistas, configurações e overlay |

Para usar um, baixe o arquivo e use **Configurações > Presets de notificação > Importar** ou
**Configurações > Aparência > Importar**. **Galeria de predefinições** no primeiro e **Galeria de
temas** no segundo abrem estas páginas pelo app. Esta página explica como enviar o seu.

## Enviar um {#sending-one}

Pelo app, **Publicar na galeria…** ao lado de Exportar envia o arquivo que Exportar salvaria, depois
que o app o confere com o próprio leitor da galeria: preencha o nome, a descrição e o crédito e
aperte **Publicar**. Um tema integrado precisa ser salvo antes com um nome seu. Pelo site, nada sai
do seu navegador até você apertar **Publicar**:

1. **Exporte**: **Configurações > Presets de notificação > Exportar** para um preset,
   **Configurações > Aparência > Exportar** para um tema. O arquivo já traz nome, descrição, versão
   e tags.
2. **Escolha o arquivo** no painel de envio da página da galeria, ou solte-o ali.
3. **Confira o que o cartão vai dizer**: um **nome**, uma **descrição** de uma linha, **tags** e um
   **crédito**, preenchidos a partir do arquivo. Só o nome é obrigatório. Digite uma tag e aperte
   Enter para adicioná-la; clique nela para tirar.
4. **Aperte Publicar.** Leva alguns segundos enquanto a imagem é criada. Nada aparece em uma galeria
   antes de um mantenedor aprovar.

Um mantenedor vê seus quatro campos ao lado da imagem antes de qualquer publicação.

| | Preset | Tema |
|---|---|---|
| Arquivo | 4 MB no máximo | 8 MB no máximo |
| Ritmo | Cinco envios por hora, presets e temas juntos | |

## A imagem não é você quem envia {#the-picture-is-not-yours-to-send}

Você não pode anexar uma captura de tela. A galeria cria a imagem a partir do seu arquivo.

Para um **preset**, ela desenha o popup em cada estado: um desbloqueio comum, bronze, prata e ouro,
100% e um passo de progresso. O cartão mostra um de cada vez, com setas para passar, então confira os
seis ao criar.

Para um **tema**, ela desenha a mesma amostra da janela do AW Next que as Configurações mostram antes
de uma importação. A amostra usa texto inventado, então um cartão nunca mostra sua biblioteca, sua
conta ou seus arquivos.

## O que vai em um arquivo {#what-travels-in-a-file}

Um **`.awpreset`** traz o preset, suas imagens, fontes e som, e as configurações do editor. Um
**`.awtheme`** traz cores, degradês, configurações de efeitos e a imagem de fundo que você escolheu,
nada mais. Nenhum dos dois diz algo sobre o seu PC. O formato completo de um tema está em
[o formato `.awtheme`](../awtheme-format.md).

Um **tema em folha de estilo não pode ser exportado.** Um arquivo `.css` colocado em
`%APPDATA%\Achievement Watcher Next\themes` não é um `.awtheme`; compartilhe o próprio `.css`.

## Fundos e outros recursos {#backgrounds-and-other-assets}

Tudo o que está em um arquivo vai para quem baixar, então precisa ser seu para compartilhar:

- Sua própria arte, ou algo cuja licença permita. Um papel de parede achado na internet ou uma fonte
  comprada geralmente não permite.
- Nada de logo, marca d'água ou texto dentro de uma imagem.
- Nada que pegaria mal como fundo de tela no trabalho.

Um tema feito só de cores é o mais fácil de aceitar.

## Crédito e licença {#credit-and-licence}

O nome em um cartão é o que estiver no campo **Crédito**. Ele começa com o autor salvo no arquivo;
mude, ou esvazie o campo para não ter nome. Um mantenedor pode adicionar um link para o seu perfil.

**Tudo nas galerias é publicado sob [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).** Ao
enviar um arquivo você concorda com isso e confirma que é trabalho seu.

## O que é verificado {#what-is-checked}

Cada arquivo passa pelas mesmas verificações de uma importação no app (formato, versão, caminhos,
tipos e tamanhos de arquivo), então nada pode ser publicado que o app recusaria. Além disso, a galeria
exige:

| | |
|---|---|
| Nome do arquivo | Tirado do nome dado: minúsculas, números e hifens, de 2 a 48 caracteres |
| Arquivo | 4 MB para um preset, 8 MB para um tema |
| Imagem | Criada pela galeria, 500 KB no máximo por estado |
| Nome | Único na sua galeria |

Nada de um arquivo é executado durante a verificação, e o site sempre mostra só a imagem.

## O que é recusado {#what-gets-refused}

- O trabalho de outra pessoa, a menos que ela concorde e você dê o crédito.
- Imagens ou fontes que você não pode compartilhar.
- Um popup que se passa por outra coisa: uma janela do sistema, um anúncio, um endereço para visitar.
- Um anúncio, logo ou chamada para ação dentro de uma imagem de fundo.
- Cores que deixam o texto ilegível.
- Uma quase cópia de algo já publicado.

Um arquivo recusado enviado de novo é reconhecido e não entra na fila duas vezes.

## Atualizar ou remover o seu {#updating-or-removing-yours}

Envie o arquivo novo do mesmo jeito, com uma versão maior, e diga na descrição que ele substitui um
cartão anterior. Para remover uma entrada,
[abra uma issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues/new/choose) e diga qual
é o cartão.

## Quando o painel não aparece {#when-the-panel-is-not-there}

O servidor da galeria não está respondendo. Tudo o que foi publicado continua disponível para baixar;
só o envio precisa esperar, tente mais tarde. Não há nada para instalar.

## Etapas de conquistas {#achievement-steps}

A [galeria de etapas](../gallery/steps/) reúne etapas que outros jogadores escreveram nas conquistas
de um jogo. No AW Next, abra o jogo, depois **Etapas > Explorar etapas compartilhadas** para ver as
listas desse jogo e importar uma; **Etapas > Compartilhar estas etapas** envia as suas direto do app, com
nome, descrição e créditos.
Na página, abra um jogo para ler as etapas de cada autor nas conquistas; **Importar no AW Next**
abre o app, que baixa essa lista da galeria por conta própria e pergunta antes de adicionar algo.

Uma lista é texto puro: nenhuma imagem é feita e nada nela roda. Ela passa pelo mesmo leitor de
**Importar etapas**, no máximo 512 KB, conta nos mesmos cinco envios por hora e espera um mantenedor
como o resto.

## Temas do Steam Achievement Notifier {#themes-from-steam-achievement-notifier}

Temas do SAN não são publicados aqui. As pessoas trocam os arquivos `.san` diretamente, o SAN não
oferece nenhuma lista para apontar, e os temas pertencem a quem os fez.

O AW Next consegue ler os seus: **Configurações > Presets de notificação > Importar tema SAN** lê um
arquivo `.san`, e **Importar do SAN neste PC** lê os temas salvos no SAN. O tema vira um preset do
AW Next; veja [Presets](presets.md#import-a-theme-from-steam-achievement-notifier). Se for trabalho
seu, exporte esse preset e envie como qualquer outro.

- [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier)

<div align="center">

[← Documentação](README.md) · [Galeria de presets](../gallery/) · [Galeria de temas](../gallery/themes/) · [Galeria de etapas](../gallery/steps/) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
