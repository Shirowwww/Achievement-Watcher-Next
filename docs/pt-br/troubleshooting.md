---
title: "Solução de problemas"
description: "Soluções para jogos ausentes, progresso errado, notificações que não aparecem, tempo de jogo e avisos do antivírus ou do SmartScreen."
---

# Solução de problemas

Cada problema abaixo tem a própria seção, com as verificações na ordem em que vale tentá-las.

## Por onde começar {#start-here}

- Um jogo só está com problema? Abra primeiro o painel **[Game Health](game-health.md)** dele. Ele diz se o AW Next vê o jogo, lê as conquistas dele e consegue anunciá-las, e oferece os reparos que servem. A maioria dos problemas de um jogo só termina ali.
- O app inteiro está com problema? Continue lendo. **Configurações > Ajuda** também mostra as primeiras verificações em *Algo não está funcionando*.
- Uma dúvida? Pergunte no [servidor do Discord](https://discord.gg/DjTMrDsXTh).

No Linux, os problemas comuns (o AppImage não abre, o pedido do chaveiro, o atalho do overlay no Wayland) estão resolvidos em [Linux e Steam Deck](linux.md#install), e os logs ficam em `~/.config/Achievement Watcher Next/logs`.

## Abrir logs e dados locais {#open-logs-and-local-data}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Configurações - Avançado, diagnóstico"></picture><br>
<sub>Versões do app e acesso rápido a logs, dados e atualizações</sub>
</div>

**Configurações > Avançado > Diagnóstico** abre a pasta de logs ou de dados. A aba **Avançado** só aparece no modo Avançado: mude o controle **Interface** no topo das **Configurações** (veja [Simples e Avançado](getting-started.md#simple-and-advanced)).

Os logs ficam em:

```text
%APPDATA%\Achievement Watcher Next\logs
```

Para um relato de bug, use **Exportar logs (.zip)** no mesmo cartão. Funciona com o app aberto, acrescenta as versões do app e do sistema e troca seu nome de usuário do Windows, suas chaves e senhas por marcadores. Mesmo assim, releia os arquivos antes de publicá-los: uma pasta com o seu nome continua como está.

Cada arquivo de log passa para `<name>.log.1` depois de 2 MB, então a sessão anterior ainda está lá depois de uma falha. Cada abertura começa com um bloco `[diag]` com o que um relato de bug precisa (versões, caminhos, idioma, tema e cada tela):

```text
===== session 2026-08-11T00:53:31.890Z pid=19276 =====
[diag] app: Achievement Watcher 3.10.0 (packaged)
[diag] runtime: electron 43.4.0 · chrome 150.0.7871.224 · node 24.18.1 · v8 15.0
[diag] display: 3056414223 1080x1920 @1x work=1080x1872 rotation=270
[diag] display: 3933707034 (primary) 2048x1152 @1.25x work=2048x1104 rotation=0
```

Se a janela abre no tamanho ou no lugar errado, as linhas `[MainWindow]` que vêm depois registram onde a janela estava cada vez que foi mostrada, movida, redimensionada ou fechada.

## Um jogo não aparece {#a-game-is-missing}

1. Em **Configurações > Fonte** (ou **Consoles e ports**), confira se a fonte do jogo está ligada.
2. Em **Configurações > Pastas**, rode a **Busca inteligente** e depois **Gerar configurações** para uma verificação completa.
3. Se o jogo está em um lugar incomum, adicione à mão a biblioteca ou a pasta de saves dele.
4. Desligue **Mostrar apenas os jogos instalados**: o jogo pode ser conhecido, mas não estar mais instalado.
5. Se for um jogo emulado, abra-o uma vez para ele criar a pasta de saves.

Um jogo cujo nome não foi encontrado online aparece mesmo assim, com o nome local ou o AppID Steam, e se completa em uma verificação seguinte.

## As conquistas continuam bloqueadas ou em 0% {#achievements-stay-locked-or-show-0}

Sem arquivo de desbloqueio, fica em 0%, mesmo com a lista de conquistas completa. Abra o painel **[Game Health](game-health.md)** do jogo: ele diz qual peça falta e oferece o reparo. Se você jogou em outro PC, conecte sua conta Steam (veja [Contas conectadas](sources.md#connected-accounts)).

### O jogo errado foi associado {#the-wrong-game-was-matched}

Clique com o botão direito e escolha **Definir o AppID manualmente…**; **Limpar o AppID manual** desfaz. Veja [Definir o AppID de um jogo à mão](advanced.md#set-a-games-appid-by-hand).

### Funciona pelo botão Jogar, mas não por um atalho da Steam {#it-works-from-the-play-button-but-not-from-a-steam-shortcut}

Um jogo adicionado à Steam como jogo não Steam precisa de um `steam_appid.txt` na pasta de início do atalho (Iniciar em); senão as conquistas dele são salvas com outro número. O Game Health percebe isso e grava o arquivo lá.

### Um crack da cena não registra nada {#a-scene-crack-records-nothing}

Alguns cracks nunca registram conquistas. Depois de uma hora de jogo sem nada registrado, o Game Health avisa e pode instalar o emulador suportado no lugar, e desfazer isso depois.

Com o RUNE, a causa habitual é um `achievements.ini` que não cita todas as conquistas: o RUNE só registra as que a lista dele cita, e alguns jogos leem essa lista antes de desbloquear qualquer coisa. Com **Corrigir automaticamente os jogos recém-detectados** ligado, a verificação adiciona as que faltam enquanto nenhum jogo está rodando; senão o Game Health oferece **Preencher a lista de conquistas**, que mantém o crack.

### Halo: Campaign Evolved e The Crew Motorfest não registram nada offline {#halo-campaign-evolved-and-the-crew-motorfest-record-nothing-offline}

As conquistas deles são concedidas pelos servidores da publicadora, então nenhum crack ou emulador consegue registrá-las.

### Um jogo do Nemirtingas Epic não registra nada {#a-nemirtingas-epic-game-records-nothing}

O painel Game Health do jogo tem uma linha **Emulador Epic**.

1. O `SavePath` do emulador precisa ser `"appdata"`.
2. Alguns jogos também precisam dos argumentos de inicialização da Epic: a linha então oferece **Adicionar os argumentos de inicialização Epic**.
3. Se o jogo fechar ao abrir, desligue o overlay do emulador (`"Plugins": { "Overlay": { "Enabled": false } }`).

### Um jogo da Ubisoft recebe o reparo da Steam {#a-ubisoft-game-gets-the-steam-repair}

Rode uma nova verificação de pastas e confira o ícone da fonte. Se continuar errado, relate com o `parser.log` e o nome da pasta do jogo.

Mais passos: [Configuração do Goldberg e do GBE Fork](emulator-setup.md#common-problems) e [Configuração do Goldberg Uplay R2](uplay-r2.md#achievements-remain-at-0).

### A correção da Ubisoft recusa um jogo RELOADED {#the-ubisoft-fix-refuses-a-reloaded-game}

O loader Uplay dele só repassa cada chamada para o emulador Ubisoft do próprio crack, então substituí-lo impediria o jogo de abrir, e a correção não mexe nele. Em vez disso, ative o proxy de conquistas e configure-o pelo Game Health: veja [o proxy de conquistas](uplay-r2.md#the-achievement-proxy).

## Faltam nomes, descrições ou imagens {#names-descriptions-or-artwork-are-missing}

- Atualize com internet para o AW Next tentar de novo.
- Confira se o jogo tem o AppID Steam certo: um errado traz os dados de outro jogo.
- Use as opções de capa do jogo para tentar de novo ou escolher sua própria imagem.

Um cartão com um número como título é um AppID Steam cujo nome ainda não foi encontrado; uma verificação seguinte corrige. Descrições ocultas continuam ocultas quando nenhuma fonte as tem.

Se uma atualização do jogo acrescentou conquistas ou se há descrições em outro idioma, clique com o botão direito no jogo > **Atualizar dados do jogo**. Para a biblioteca inteira, use **Configurações > Avançado > Reverificar listas de conquistas**: fora isso, as listas só se verificam a cada 3 dias.

## As notificações não aparecem {#notifications-do-not-appear}

1. Leia a linha Notificações do painel **Game Health** do jogo: ela diz como a última notificação foi enviada, e por quê.
2. Teste os botões de teste em **Configurações > Notificação**.
3. Confira o modo de aviso e o preset. No **Automático**, um popup ausente no jogo costuma ser trocado de propósito por uma notificação do Windows: veja [Notificações](notifications.md#how-automatic-decides).
4. Confira se o Windows permite as notificações do AW Next.
5. Se só acontece durante o jogo, ative **Notificações prioritárias** em **Configurações > Notificação** e aceite o pedido do Windows.
6. Teste o jogo em janela sem bordas em vez de tela cheia exclusiva.

Se a biblioteca se atualiza mas nenhuma notificação aparece, o problema é a notificação. Se a biblioteca também não muda, confira antes a fonte do jogo.

## A fonte de navegador do OBS fica vazia {#the-obs-browser-source-stays-empty}

1. Clique em **Pré-visualizar** em **Configurações > Capturas > Fonte de navegador do OBS**, ou abra `http://127.0.0.1:8082/obs/?test=1`. Se aparecer um cartão de exemplo a cada dez segundos, o AW Next funciona e o problema está nas configurações da fonte no OBS.
2. Nada de nada: outro programa, ou um segundo AW Next, usa a porta 8082.
3. Uma página em branco entre conquistas é normal.
4. Confira se **Transmissão local (port 8082)** está ligada em **Configurações > Notificação > Integrações**.

Veja [Mostrar conquistas na live (OBS)](notifications.md#show-unlocks-on-stream-obs).

## Um jogo não abre pelo botão Jogar {#a-game-will-not-start-from-the-play-button}

Alguns jogos precisam de permissão de administrador, e o Windows se recusa a abri-los do jeito normal (`EACCES` nos logs). O AW Next então mostra o pedido do Windows (UAC) só para o jogo; confirme e o jogo abre. Se isso também falhar, o AW Next oferece tentar de novo como administrador. Fechar o pedido só cancela a abertura.

## O tempo de jogo não é contado {#playtime-is-not-tracked}

O AW Next acompanha o executável do jogo. Se no lugar dele abre um launcher ou um programa com outro nome, clique com o botão direito no jogo, abra as configurações dele, escolha o executável que fica aberto enquanto você joga e abra o jogo de novo.

Para corrigir um total errado, use **Conquistas e tempo de jogo > Editar tempo de jogo…** (veja [Editar o tempo de jogo de um jogo](advanced.md#editing-a-games-playtime)).

## Os troféus da PlayStation não são importados {#playstation-trophies-do-not-import}

- *A sessão da PlayStation expirou*: conecte a conta de novo em **Configurações > Contas**.
- *A PlayStation pede para ir mais devagar* ou *Pausado pela PlayStation*: a Sony limita os pedidos. Clique em **Atualizar agora** alguns minutos depois; continua de onde parou.
- *Ainda não há lista de troféus nesta conta*: a conta não tem troféus para importar.

## Uma atualização trava ou é recusada {#an-update-is-stuck-or-refused}

Se um download falha sempre no mesmo arquivo, use **Configurações > Avançado > Limpar caches** e procure atualizações de novo. Só são apagados arquivos que podem ser baixados de novo.

### Atualização recusada {#update-refused}

Cada atualização é conferida com o certificado de assinatura do projeto antes de instalar. Uma recusa quase sempre quer dizer que o arquivo foi danificado ou alterado: limpe os caches como acima ou baixe de novo da [página oficial de versões](https://github.com/Shirowwww/Achievement-Watcher-Next/releases).

## Aviso do antivírus ou do SmartScreen {#antivirus-or-smartscreen-warning}

As versões são assinadas com o certificado próprio do projeto (`CN=Shirow`), não com um de uma autoridade pública, então o Windows SmartScreen pode avisar. Você nunca precisa instalar o certificado, e o AW Next só instala uma atualização que tenha exatamente essa assinatura. Baixe só da [página oficial de versões](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). Nunca desligue a proteção do sistema; relate ao fabricante do seu antivírus como falso positivo um arquivo de uma versão oficial que foi para a quarentena.

### Conferir uma versão você mesmo {#checking-a-release-yourself}

Cada instalador publicado pode ser buscado no VirusTotal pelo SHA-256:

```powershell
Get-FileHash "Achievement.Watcher.Setup.3.13.3.exe" -Algorithm SHA256
```

Abra `https://www.virustotal.com/gui/file/<the hash it prints>`. Para a versão atual é
[o instalador 3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195)
(`337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195`).

Algumas detecções em uma versão que inclui arquivos de emulador são o falso positivo descrito abaixo. O que importa é o hash bater com o arquivo publicado.

### Os arquivos do emulador são marcados {#the-emulator-files-are-flagged}

É um falso positivo. Para registrar conquistas sem a loja aberta, um jogo precisa de um arquivo substituto: o emulador da Steam (GBE Fork) ou um loader da Ubisoft. É justamente isso que os antivírus vigiam.

Esses arquivos só são gravados quando:

| Você | O que é gravado |
|---|---|
| Roda um reparo, pelo menu de um jogo ou pelas Configurações | o emulador ou o loader, na pasta desse jogo |
| Abre **Configurações > Ubisoft / Uplay R1/R2** | os loaders incluídos, no cache do AW Next |
| Liga **Corrigir automaticamente os jogos recém-detectados** | o mesmo, durante uma verificação, para cada jogo que precisar |
| Configura o proxy de conquistas em um jogo da Ubisoft | as DLLs do proxy, baixadas uma vez no cache do AW Next e depois na pasta desse jogo |

Abrir o AW Next não grava nenhum deles. O reparo automático vem desligado e avisa antes de começar, com a opção de adicionar uma exclusão no Windows Defender.

Se um arquivo for para a quarentena, o AW Next avisa com um botão para liberar a pasta no Windows Defender e outro para devolver os arquivos. **Configurações > Ubisoft / Uplay R1/R2 > Restaurar DLLs integradas** também devolve os loaders a qualquer momento.

Libere o arquivo que o seu antivírus apontou, ou exclua `%APPDATA%\Achievement Watcher Next\cache`. Se a cópia em uma pasta de jogo continuar sumindo, exclua essa pasta também. O Windows Defender pode chamar o download do GBE Fork de `Trojan:Win32/Suschil!rfn`: é o mesmo falso positivo.

Os dois são projetos de código aberto: o emulador da Steam vem das [versões oficiais do GSE Fork](https://github.com/Detanup01/gbe_fork), e os loaders da Ubisoft estão em `app/resources/uplayR1/` e `app/resources/uplayR2/` no repositório. O AW Next os compara com impressões digitais conhecidas antes que um reparo os use. O proxy de conquistas é compilado a partir de `tools/uplay-proxy/` (Ubisoft_Ach_Hub do Mofi), anexado às versões do AW Next e verificado do mesmo jeito.

### Um antivírus reage enquanto o AW Next está aberto {#an-antivirus-reacts-while-aw-next-runs}

Alguns antivírus (Kaspersky, Bitdefender) julgam o que um programa faz. Se o seu reagir, anote o nome exato da detecção e relate o arquivo como falso positivo. Para o Kaspersky, use [opentip.kaspersky.com](https://opentip.kaspersky.com): procure o arquivo e depois **Submit to reanalyze**.

## A janela não abre {#the-window-does-not-open}

- Clique no ícone da bandeja, caso o app tenha aberto escondido.
- Encerre um processo do AW Next travado no Gerenciador de Tarefas e abra de novo.
- Se `ELECTRON_RUN_AS_NODE` estiver definida nas suas variáveis de ambiente (algumas ferramentas de desenvolvimento fazem isso), remova-a: ela faz o AW Next abrir sem janela.
- Se a janela aparecer por tempo suficiente, tente **Configurações > Geral > Desativar a aceleração por hardware**.
- Olhe `renderer.log` e `Achievement Watcher.log` para achar o primeiro erro.

## Começar com um perfil novo {#start-with-a-fresh-profile}

Só depois de fazer backup do que você quer manter:

1. Saia do AW Next pela bandeja.
2. Renomeie `%APPDATA%\Achievement Watcher Next` para `Achievement Watcher Next.backup`.
3. Abra o app e tente de novo.

Se o problema sumir, copie de volta só o que precisar. Renomear deixa um caminho de volta; apagar, não.

## Relatar o problema {#report-the-problem}

Procure primeiro nas [issues existentes](https://github.com/Shirowwww/Achievement-Watcher-Next/issues). Se nenhuma servir, abra uma com a versão do app, sua versão do Windows, a fonte envolvida, os passos e os logs exportados.

---

**Veja também:** [FAQ](faq.md) para respostas curtas · [Ferramentas avançadas](advanced.md) para manutenção, caches e redefinições · [Game Health](game-health.md) para problemas de um jogo.

Para detalhes técnicos: a [referência do Goldberg/GBE](../goldberg-gbe.md) e a [Arquitetura](../architecture.md).

<div align="center">

[← Documentação](README.md) · [Primeiros passos](getting-started.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
