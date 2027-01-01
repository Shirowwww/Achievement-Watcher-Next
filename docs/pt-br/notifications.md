---
title: "Notificações e popups de conquistas"
description: "Popups do overlay ou notificações do Windows: modos de entrega, Automático, sons, posição, modo troféus, OBS, capturas de tela de lembrança e videoclipes."
---

# Notificações e popups de conquistas

O AW Next anuncia um desbloqueio com uma notificação do Windows (toast), um popup sobre o jogo (o overlay) ou os dois. O padrão, **Automático**, escolhe o certo para cada jogo, então a maioria das pessoas não muda nada.

Tudo a seguir fica em **Configurações > Notificação**, exceto as capturas, os videoclipes e a fonte do OBS, que ficam em **Configurações > Capturas**.

No Linux a notificação é a da área de trabalho (GNOME ou KDE) e o overlay funciona do mesmo jeito. Não perturbe e as notificações prioritárias lá estão em [Ambientes compatíveis](linux.md#supported-desktops).

<div align="center">
<picture><source srcset="../assets/shot/notifications-panel-800.webp 800w, ../assets/shot/notifications-panel-1280.webp 1280w, ../assets/shot/notifications-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notifications-panel.png" width="720" height="528" alt="Configurações - Notificação"></picture><br>
<sub>Um modo de entrega, um preset - o Automático cuida do resto</sub>
</div>

## Escolher um modo de entrega {#choose-a-delivery-mode}

| Modo | O que você recebe |
|---|---|
| **Automático** (padrão) | O popup sobre o jogo quando ele pode aparecer, senão uma notificação do Windows. |
| **Overlay no jogo** | Sempre o popup, mesmo em tela cheia exclusiva, onde ele pode ficar invisível. Se não puder aparecer de jeito nenhum, vai uma notificação do Windows no lugar. |
| **Notificação do Windows** | Sempre a notificação do Windows. |
| **Ambos** | Os dois ao mesmo tempo. |

A janela da biblioteca pode ficar fechada: quem envia as notificações é o acompanhamento em segundo plano.

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-800.webp 800w, ../assets/shot/notification-popup.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup.png" width="440" height="126" alt="Um popup de desbloqueio" loading="lazy" decoding="async"></picture><br>
<sub>O popup do overlay, desenhado pelo preset escolhido com a imagem do jogo</sub>
</div>

> [!TIP]
> Use os botões de teste depois de mudar o modo. Um teste que funciona prova a exibição; um desbloqueio real também precisa que o jogo esteja sendo acompanhado direito.

### Como o Automático decide {#how-automatic-decides}

| Situação | O que acontece |
|---|---|
| Nada cobre a tela, ou o jogo está em janela ou sem bordas | O popup sobre o jogo. |
| O jogo está em **tela cheia** comum (a maioria) | Uma notificação do Windows sobre o jogo, sem tirar o foco dele. |
| O jogo usa **tela cheia exclusiva** (jogos antigos, muitos jogos OpenGL) | O Windows não desenha nada por cima. A notificação espera na Central de notificações; o som e a vibração do controle tocam mesmo assim. Coloque o jogo sem bordas para vê-la. |
| O popup não pode ser desenhado, ou falhou | Uma notificação do Windows. Depois de uma falha, notificações do Windows são usadas por dez minutos antes de tentar o popup de novo. |

O mesmo desbloqueio nunca é anunciado duas vezes. O AW Next não injeta nada nos jogos.

O painel [Estado do jogo](game-health.md) de um jogo tem uma linha Notificações. Ela diz como a última notificação foi entregue e por quê, por exemplo *Funcionando - alternativa do Windows ativa*, e se o Windows a segurou.

### Transmissão local {#local-broadcast}

**Transmissão local (port 8082)** (modo Avançado) repassa cada notificação para outros programas deste PC, como overlays de live.

- Vem ligada, só pode ser acessada deste PC e não mostra nada sozinha.
- Desligue se não usar.
- O mesmo endereço serve a [fonte de navegador do OBS](#show-unlocks-on-stream-obs).

### Entrega no Linux {#delivery-on-linux}

No Linux, **Entrega no Linux** define como chega cada tipo de notificação: desbloqueios, desbloqueios raros, 100% de conclusão, cada emulador, progresso e tempo de jogo.

| Opção | O que você recebe |
|---|---|
| **Automático** (padrão) | Segue o modo acima e usa a notificação da Steam no Modo Jogo quando o plugin Decky está instalado. |
| **Pop-up animado** | O popup do próprio AW Next. |
| **Notificação da Steam (Decky)** | A notificação da própria Steam, pelo [plugin Decky](#the-decky-plugin). |
| **Notificação do sistema** | A notificação da área de trabalho. |

## Notificações prioritárias do Windows {#priority-windows-notifications}

Jogos em tela cheia e regras automáticas do Windows podem ligar o **Não perturbe**, que esconde as notificações comuns. **Notificações prioritárias** deixa os desbloqueios passarem.

1. Ligue **Notificações prioritárias**.
2. O Windows pergunta uma vez se o AW Next pode enviá-las. Aceite.

Dá para mudar a resposta depois nas configurações de notificação do Windows. A opção vem desligada, vale só para desbloqueios e 100% (não para progresso ou tempo de jogo) e exige Windows 11. No Windows 10 não faz nada. Veja [a documentação da Microsoft sobre notificações de apps](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/app-notifications/app-notifications-content).

## Jogos que o Steam abre {#games-steam-runs}

O Steam mostra o próprio popup nos jogos que ele abre, então o AW Next fica quieto nesses por padrão.

- Ligue **Jogos do cliente Steam** para receber também a notificação do AW Next, com som, raridade e captura. Vale também para jogos adicionados com SteamTools, LuaTools ou GreenLuma.
- Para ficar só com a do AW Next, desligue **Steam > Configurações > Notificações > Eu desbloqueio uma conquista**.

## Visual e som {#look-and-sound}

### O visual do popup {#the-popups-look}

O visual do popup é um **preset**: dez vêm com o app, e você pode criar e compartilhar os seus. Veja [Presets de notificação](presets.md). **Opacidade** (30% a 100%) define o quanto o popup é transparente.

### Sons {#sounds}

- **Som** aceita arquivos `.wav`, `.mp3`, `.ogg`, `.flac`, `.m4a` ou `.aac`. **Aleatório** toca um dos seus diferente a cada vez.
- **Som de conquista rara**, **Som de 100% de conclusão** e **Som do progresso** (modo Avançado) dão a esses popups um som próprio, ou **Nenhum** para silêncio.
- **Som de bronze**, **Som de prata** e **Som de ouro** (modo Avançado) seguem o nível que o popup mostra, nas duas exibições de raridade e nos troféus reais de console. Em **Igual aos desbloqueios**, mantêm o som das raras quando ele se aplica, senão o som habitual. Cada nível também tem seu próprio volume.
- Um som escolhido para um jogo no painel dele vence, mas um jogo deixado em silêncio continua em silêncio.
- Um preset compartilhado pode trazer o próprio som, que substitui o escolhido aqui. Veja [Compartilhar um preset](presets.md#share-a-preset).
- O volume do popup vai de 0% a 200%. **Volume das raras**, **Volume da platina** e **Volume do progresso** (modo Avançado) dão a esses popups um volume próprio; no padrão, seguem o volume principal. As notificações do Windows tocam no volume do sistema.
- A duração segue o preset ou um tempo fixo que você define. Notificações de tempo de jogo não têm som.

### Emuladores e recomp {#emulators-and-recomp}

**Emuladores e recomp** dá a cada console seu preset, som e volume:

- **Xbox 360: Xenia, recomp, profiles**
- **PlayStation 3: RPCS3, recomp**
- **PlayStation 4: shadPS4, recomp**
- **PlayStation 5: Kyty**

Os ports de PC recompilados seguem a escolha do console deles. **Igual à principal** mantém as configurações principais.

## Posição e tamanho {#position-and-scale}

Escolha um canto, uma borda ou o centro. A posição é medida sobre a tela inteira, então um popup embaixo encosta na borda da tela, não em cima da barra de tarefas.

- **Reposicionar o popup** deixa você arrastá-lo para qualquer lugar. Esse lugar fica guardado como você deixou, e volta para a tela se o monitor dele sumiu.
- **Tamanho** muda a escala do popup inteiro.
- **Posição por predefinição**, na aba **Presets de notificação**, dá a uma predefinição sua própria posição e distância da borda, para que a predefinição de um emulador fique em outro canto. **Igual à principal** segue as configurações acima, e uma posição escolhida no painel de um jogo continua tendo prioridade.
- Com várias telas, o popup aparece na tela do jogo que você está jogando. As notificações do Windows sempre aparecem na tela principal.

### Popups de progresso {#progress-popups}

Os popups de progresso anunciam um contador que avança (derrote 50 inimigos, percorra 100 km).

- **Posição do progresso** e **Tamanho do progresso** (modo Avançado) dão a eles lugar e tamanho próprios.
- **Marcos de progresso** (modo Avançado) só mostra um quando um contador passa mais 10, 25 ou 50% da meta. O desbloqueio em si sempre aparece.

A lista do overlay tem atalhos de teclado próprios (veja o [guia do overlay](overlay.md#keyboard-shortcuts-overlay-open)) e pode ser usada com controle (veja o [guia do controle](controller.md)).

### Popups de tempo de jogo {#playtime-popups}

Com **Notificações de tempo de jogo** ativado, um popup avisa quando um jogo começa e, ao fechá-lo, quanto tempo você jogou.

- **Predefinição do início do jogo** e **Predefinição do fim da sessão** escolhem a predefinição que desenha cada popup, então os dois podem ter visuais diferentes. **Igual aos desbloqueios** mantém a predefinição e a posição dos desbloqueios. Outra predefinição é usada em todos os jogos, até nos que têm predefinição própria, na posição que **Posição por predefinição** der a ela, se houver.
- **Início do jogo** e **Fim da sessão** aceitam seu próprio título e texto: `{game}` é o nome do jogo, `{duration}` quanto tempo você jogou. Um campo vazio mantém o texto de sempre. O popup e as notificações do sistema mostram as mesmas palavras.
- **Barra de progresso das conquistas** (desativada por padrão) adiciona aos dois popups e às notificações do sistema uma barra com as conquistas já desbloqueadas, por exemplo 12/50. O jogo precisa ter uma lista de conquistas na biblioteca.
- Em **Presets de notificação**, **Início da partida** e **Fim da partida** acima da prévia mostram como uma predefinição os desenha.

## Comportamento por jogo {#per-game-behavior}

Abra o painel de ferramentas de um jogo e escolha **Notificação** para dar a ele preset, posição, som ou tamanho próprios.

- O que você não mexer segue a configuração geral.
- Os botões de teste ali mostram esse jogo com a imagem dele sem mexer no seu progresso.
- Clique com o botão direito num jogo e escolha **Silenciar notificações de progresso** para calar os popups de progresso dele sem perder os desbloqueios.
- Para um jogo que já mostra os próprios popups de conquistas, clique com o botão direito nele e desmarque **Configurações do jogo > Mostrar notificações**. O AW Next continua acompanhando o jogo, mas não mostra mais popup nem notificação do sistema para ele, tempo de jogo incluído. Capturas, clipes e a fonte de navegador do OBS continuam seguindo os desbloqueios.

### Conquistas raras {#rare-achievements}

Uma conquista rara mostra a taxa de desbloqueio e o estilo raro do preset:

| Nível | Taxa de desbloqueio |
|---|---|
| **Ouro** | 5% ou menos |
| **Prata** | até 10% |
| **Bronze** | até 15% |

Mude esses limites em **Configurações > Geral > Limites de raridade** em Personalizado (modo Avançado).

### Modo troféus {#trophy-mode}

Coloque **Configurações > Geral > Selos de raridade** em **Todas, estilo PlayStation** para classificar cada conquista pela taxa de desbloqueio, como os troféus do PlayStation:

| Nível | Taxa de desbloqueio |
|---|---|
| **Ouro** | abaixo de 20% |
| **Prata** | abaixo de 50% |
| **Bronze** | nos outros casos, ou quando a taxa é desconhecida |

**Limites de raridade** move esses limites. Os níveis aparecem na página do jogo, no overlay, no perfil e nas notificações.

<div align="center">
<picture><source srcset="../assets/shot/trophy-profile-800.webp 800w, ../assets/shot/trophy-profile-1280.webp 1280w, ../assets/shot/trophy-profile.webp 1410w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/trophy-profile.png" width="440" height="95" alt="O cabeçalho do perfil com a contagem de troféus platina, ouro, prata, bronze e comuns" loading="lazy" decoding="async"></picture><br>
<sub>O perfil conta cada desbloqueio por nível, com platina para os jogos concluídos</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/trophy-game-panel-800.webp 800w, ../assets/shot/trophy-game-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/trophy-game-panel.png" width="560" height="671" alt="Uma página de jogo em que cada conquista é ouro, prata ou bronze" loading="lazy" decoding="async"></picture><br>
<sub>Na página de um jogo, cada conquista mostra o nível e a parcela de jogadores que a têm</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-trophy-800.webp 800w, ../assets/shot/notification-popup-trophy.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup-trophy.png" width="440" height="126" alt="Um popup de desbloqueio no estilo ouro" loading="lazy" decoding="async"></picture><br>
<sub>Um desbloqueio de ouro no preset AW Next</sub>
</div>

### Platina {#platinum}

- Toda fonte pode mostrar o popup de platina quando um jogo é concluído. A conquista "obtenha todas as conquistas" de um jogo conta como a platina dele. Uma conquista de "obter todos os troféus" também conta quando é a última que você desbloqueia: o popup de platina a mostra então uma só vez, com o nome e o ícone dela.
- Com uma conta PlayStation conectada em **Configurações > Contas**, um jogo que também saiu no PlayStation usa a lista real de troféus: cada conquista pega o nível do troféu correspondente, e a platina real aparece com nome e ícone. Os emuladores de PlayStation mantêm os próprios troféus.
- Por padrão, a platina vem quando o jogo base é concluído, como no PlayStation, sem as DLCs. **Configurações > Notificação > A platina exige** alterna entre **Jogo base** e **Tudo, DLCs incluídas**. Com **Tudo, DLCs incluídas**, a conquista de platina do próprio jogo obtida antes do resto da lista aparece como uma conquista comum. A platina vem quando tudo está desbloqueado.
- **Configurações > Notificação > Imagens dos troféus PlayStation** (desativado por padrão) dá a um desbloqueio a imagem do troféu PlayStation quando essa imagem não tem fundo. Muitos troféus também são simples quadrados: esses, e os jogos sem lista do PlayStation, mantêm a imagem de sempre.
- Num jogo com DLC, **Só platina** na página do jogo esconde o que a platina não exige.
- **Platina solo**, na mesma página, deixa as conquistas multijogador e online de um jogo fora da platina. Clique com o botão direito em uma conquista para excluí-la ou contá-la de novo.

Conquistas que o Steam removeu de um jogo deixam de contar: ficam acinzentadas no fim da lista, marcadas *Removida da Steam*. O AW Next percebe em até 3 dias, ou na hora com **Configurações > Avançado > Reverificar listas de conquistas**.

## Mostrar desbloqueios na live (OBS) {#show-unlocks-on-stream-obs}

Capturar o popup como janela não funciona, porque ele dura poucos segundos. Use uma fonte **Navegador**.

1. Em **Configurações > Capturas > Fonte de navegador do OBS** (modo Avançado), **Pré-visualizar** abre a página no navegador com um desbloqueio de exemplo a cada dez segundos, e **Copiar link** copia o endereço.
2. No OBS: **+ > Navegador**, e cole o endereço em **URL**.
3. Defina qualquer **Largura** e **Altura**. O cartão preenche a caixa.

A fonte mostra o mesmo preset, imagem e raridade do popup, e os botões de teste aparecem nela seja qual for o modo de entrega.

> [!TIP]
> **Uma fonte maior dá um cartão mais nítido.** Deixe a fonte com cerca do dobro do tamanho do preset e reduza pela metade na cena. `http://127.0.0.1:8082/obs/_config` informa os dois tamanhos.

### Opções {#options}

Acrescente ao endereço, `?first=x&then=y`:

| Opção | Efeito |
|---|---|
| `?test=1` | Um desbloqueio de exemplo a cada dez segundos, para posicionar a fonte. Tire depois. |
| `?scale=2` | Um zoom fixo em vez de preencher a fonte. `?scale=app` usa o tamanho das Configurações. |
| `?duration=8000` | Mantém cada cartão na tela por esses milissegundos. |
| `?sound=1` | Toca o som da notificação na fonte, para chegar à live sem capturar o áudio da área de trabalho. Marque **Controlar áudio via OBS** na fonte. |
| `/obs/preset/Xbox/` | Usa esse preset na live, seja qual for o da área de trabalho. Seus presets também funcionam. |

### Observações {#notes}

- A página fica em branco entre desbloqueios e não custa nada até chegar um.
- Só este PC consegue acessá-la.
- Só a primeira cópia do AW Next serve o endereço. Se uma segunda cópia, ou outro programa, ocupar a porta 8082, a fonte fica vazia: feche o outro e ela se reconecta em segundos.
- Se a fonte continuar em branco num desbloqueio real, confira se os botões de teste funcionam, depois se a linha **Transmissão local (port 8082)** está ligada.

## Conquistas nas páginas da biblioteca Steam {#achievements-on-steams-library-pages}

O Steam não mostra conquistas para um atalho que não é da Steam. Duas extensões preenchem essa lacuna:

- O plugin Millennium (na pasta `millennium/` do repositório) as adiciona à página do atalho: a seção de conquistas do próprio Steam, o contador, a lista completa e a aba "Seus itens" do Big Picture. Um atalho é reconhecido melhor quando abre o mesmo exe que o **Executável** do jogo no AW Next.
- A extensão Playnite em `playnite/` faz o mesmo para uma biblioteca do Playnite, e também funciona com o AW Next fechado, a partir da lista da última varredura.

O README de cada um explica a instalação. No Windows, o AW Next mantém os dois atualizados depois de instalados.

### Escreva seu próprio plugin {#write-your-own-plugin}

Conecte-se a `ws://127.0.0.1:8082` e peça um jogo:

```json
{ "cmd": "bridge-game", "id": "r1", "exe": "D:\\Games\\Pinyon Shift\\pinyon_shift.exe", "launchOptions": "", "steamAppId": 0, "name": "Forza Horizon" }
```

Todo campo menos `cmd` é opcional. O AW Next tenta o exe, uma pasta de jogo ou ROM nas opções de inicialização, o AppID da Steam, um launcher na pasta do jogo, o nome do exe e por fim o título exato, e responde "não encontrado" quando uma etapa serve para vários jogos. A resposta:

```json
{ "cmd": "bridge-game", "id": "r1", "bridge": 1, "found": true,
  "game": { "id": "x360-4D5309C9", "name": "Forza Horizon", "total": 50, "unlocked": 12,
    "achievements": [{ "id": "1", "name": "...", "description": "...", "icon": "https://...", "iconLocked": "https://...",
      "hidden": false, "rarity": 12.5, "unlocked": true, "unlockedAt": 1790000000 }] } }
```

- `unlockedAt` está em segundos Unix. `rarity` e `progress` (`{ "current": 6, "max": 50 }`) só aparecem quando conhecidos. Um ícone salvo neste PC chega como um endereço `http://127.0.0.1:8082/bridge/icon/...`.
- Quando um desbloqueio do fluxo traz o `id` do jogo em `appID`, pergunte de novo para atualizar.
- Só as páginas da própria Steam (`https://steamloopback.host`) e programas nativos podem se conectar; sites são recusados. Uma senha de websocket, se definida, é exigida.
- Não se conecte como `?client=decky`: esse nome fica para os plugins Decky até a 0.1.0 e diz ao AW Next que a Steam mostra as notificações.

## O plugin Decky {#the-decky-plugin}

No Linux, o plugin Decky mostra as notificações do AW Next como notificações da Steam no Modo Jogo e adiciona um painel de acesso rápido com suas conquistas, no idioma do AW Next. Ele conversa com o AW Next por uma ponte local, nunca pela rede.

- O AW Next grava `aw-next-decky/bridge.json` ao lado de um socket na sua pasta de execução (`$XDG_RUNTIME_DIR`). Só o seu usuário pode ler os dois, e o arquivo guarda um token criado a cada execução do AW Next.
- O plugin informa cada notificação: entregue à Steam, exibida, clicada ou com falha.
- Se a Steam não recebeu a notificação em 2,5 segundos, ou se o plugin diz que falhou, o AW Next mostra o próprio popup no lugar. Uma notificação nunca aparece duas vezes.
- Plugins até a 0.1.0, que leem a transmissão local, ainda funcionam por enquanto. Atualize o plugin.

O [README](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/decky/README.md) do plugin explica como compilá-lo e instalá-lo.

## Capturas de lembrança {#screenshot-souvenirs}

**Captura ao desbloquear** (**Configurações > Capturas**) salva uma imagem da tela logo depois que uma conquista aparece, com o popup.

- O arquivo é `<folder>\<game>\<achievement> - <date>.png`.
- A pasta é `Pictures\Achievement Watcher Next`, a menos que você escolha outra; **Abrir pasta** a abre.
- Com vários monitores, o do jogo é capturado.
- A imagem é tirada quando o texto do popup está desenhado e parou de se mexer. Um popup que não desenha nada em 15 segundos fica sem captura; o clipe dele é salvo mesmo assim.

**Capturas HDR** (modo Avançado, Windows) fica em **Automático**: quando o HDR do Windows está ativo na tela do jogo, as cores são convertidas para a imagem não parecer desbotada. Se isso falhar, é feita uma captura normal, então nada se perde.

**Para quais conquistas**, tanto na parte das capturas de tela quanto na dos clipes de
**Configurações > Capturas**, escolhe as raridades que valem uma captura: por exemplo, capturas de
tela para os bronzes e clipes para as pratas e os ouros. As raridades são as que seus avisos mostram
e, enquanto você não escolher, tudo é capturado.

**Aviso de tamanho**, mais abaixo, começa desativado. Escolha um tamanho e o AW Next avisa uma vez
quando suas capturas de tela e clipes, juntos, passarem dele. A página também mostra quanto eles
ocupam agora. Nada é apagado por você.

## Videoclipes {#video-clips}

**Videoclipe ao desbloquear** (**Configurações > Capturas**) funciona como o vídeo de troféu de um console. Vem desligado até você ligar.

1. Enquanto um jogo acompanhado roda, os últimos segundos ficam na memória.
2. Quando uma conquista aparece, o trecho em volta é salvo como `<folder>\<game>\<achievement> - <date>.mp4`, em `Videos\Achievement Watcher Next`, a menos que você escolha outra pasta.
3. Conquistas desbloqueadas em sequência dividem um clipe, a menos que **Desbloqueios próximos** esteja em **Um por conquista**.

<div align="center">
<picture><source srcset="../assets/shot/video-clip-panel-800.webp 800w, ../assets/shot/video-clip-panel-1280.webp 1280w, ../assets/shot/video-clip-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/video-clip-panel.png" width="720" height="528" alt="Configurações, Capturas: a seção Videoclipe com a chave liga/desliga" loading="lazy" decoding="async"></picture><br>
<sub>A seção Videoclipe fica na aba Capturas e vem desligada até você ligar</sub>
</div>

### Configurações do clipe {#clip-settings}

A maioria das linhas só aparece no modo Avançado. O tamanho indicado embaixo é o máximo que um clipe pode ocupar.

| Configuração | Opções | Padrão |
|---|---|---|
| Duração do clipe | De 10 a 60 segundos | 20 s |
| Antes do desbloqueio | De 0 segundo ao clipe inteiro. Aumente se as notificações chegam tarde em jogos pesados | Metade do clipe |
| Formato | H.264, HEVC ou AV1, salvo em MP4 | H.264 |
| Resolução | Tela, 2160p, 1440p, 1080p ou 720p, nunca acima da tela | 1080p |
| Taxa de quadros | 30 FPS, 60 FPS ou Livre (a taxa da sua tela) | 30 FPS |
| Qualidade | Baixa, Média ou Alta | Média |
| Som | Só o jogo, ou o PC inteiro | Só o jogo |
| Área gravada | A janela do jogo, ou a tela inteira | Janela do jogo |
| Desbloqueios próximos | Um clipe para todos, ou um por conquista | Um clipe |
| Gravador (Windows) | AW Next, NVIDIA Instant Replay ou AMD Instant Replay | AW Next |
| Apagar o replay do driver | Ativado ou Desativado | Desativado |
| Juntar salvamentos próximos | Ativado ou Desativado | Desativado |

### Bom saber {#good-to-know}

- **Custo.** Nada roda enquanto nenhum jogo roda. A gravação usa o codificador de vídeo da placa de vídeo, bem abaixo de 1% do processador e cerca de 70 a 110 MB de memória. Nada é gravado em disco antes de um desbloqueio.
- **Formato.** H.264 toca em qualquer lugar, Discord e celulares inclusive. HEVC e AV1 geram arquivos menores; AV1 exige uma GeForce RTX 40, Radeon RX 7000, Intel Arc ou mais nova. Sem o formato escolhido, o clipe é gravado em H.264. Uma placa sem codificador H.264 grava com o processador, no máximo em 1080p e 30 FPS.
- **Janela do jogo** grava só o jogo, sem outras janelas nem os popups do AW Next. No Windows 10 a tela é recortada na janela do jogo, então uma janela por cima do jogo aparece. **Tela inteira** grava o monitor do jogo, popups inclusive. Um jogo muito antigo em tela cheia exclusiva pode gerar quadros pretos.
- **Só o jogo** deixa de fora o chat de voz e a música. Quando não dá, o PC inteiro é gravado.
- Com o HDR do Windows ligado, os clipes recebem a mesma correção de cor das capturas.
- Se o gravador parar de responder, o AW Next o reinicia, e desiste daquele jogo depois de cinco tentativas.
- Com **NVIDIA ou AMD Instant Replay**, quem grava é o driver de vídeo. Depois de cada desbloqueio ele salva o replay, e o desbloqueio é recortado desse arquivo sem recodificar; na AMD, o AW Next aperta o seu atalho de salvar o Instant Replay. Ative antes o Instant Replay e a captura da área de trabalho no NVIDIA App ou no AMD Software. **Apagar o replay do driver** apaga então só o arquivo salvo para aquele clipe, e só se nada o alterou. **Juntar salvamentos próximos** guarda cada replay por até 145 segundos (no máximo 32 arquivos ou 16 GB), para que um desbloqueio perto de um anterior seja recortado entre os dois.

## Ver uma lembrança de novo {#seeing-a-souvenir-again}

- Clique com o botão direito numa conquista desbloqueada e escolha **Ver captura** ou **Ver clipe** para abri-la num visualizador, com **Mostrar na pasta** para achar o arquivo.
- No overlay, os botõezinhos sob **Desbloqueada** abrem o mesmo visualizador. No controle, esquerda e direita navegam, A toca um clipe e B fecha.
- Renomear o jogo ou mudar o idioma do app não perde o vínculo.

## Se um teste ou desbloqueio não aparece {#if-a-test-or-unlock-does-not-appear}

1. Confira se as notificações estão ligadas e leia a linha Notificações do painel **[Estado do jogo](game-health.md)** do jogo.
2. Confira se o acompanhamento em segundo plano está rodando.
3. Para o popup, escolha um preset válido e teste de novo fora de um jogo em tela cheia exclusiva, ou use **Automático**.
4. Se um jogo em tela cheia ou o Não perturbe escondem as notificações do Windows, ligue **Notificações prioritárias** e aceite o pedido do Windows.
5. Confira o AW Next nas configurações de notificação do Windows.
6. Abra **Configurações > Avançado > Diagnóstico** e veja os logs.

Se não resolver, veja [Solução de problemas](troubleshooting.md#notifications-do-not-appear).

<div align="center">

[← Documentação](README.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
