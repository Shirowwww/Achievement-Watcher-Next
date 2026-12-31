---
title: "Estado do jogo"
description: "O relatório de cada jogo que diz por que um jogo está ou não sendo rastreado, com os reparos guiados que se aplicam a ele."
---

# Estado do jogo

Quando um jogo dá problema, abra primeiro o painel **Estado do jogo** dele. Ele diz se o AW Next vê o
jogo, lê as conquistas e anuncia os desbloqueios, e oferece só os reparos que servem.

Abra pelo botão de **ferramentas** no canto superior direito do card do jogo, ou pelo menu do clique
direito. Ele tem três abas: **Estado**, **Executável** (o programa vigiado enquanto você joga) e
**Notificação** (preset, posição, som e escala próprios do jogo, veja
[Comportamento por jogo](notifications.md#per-game-behavior)).

<div align="center">
<picture><source srcset="../assets/shot/game-health-800.webp 800w, ../assets/shot/game-health-1280.webp 1280w, ../assets/shot/game-health.webp 1444w" sizes="(max-width: 700px) 100vw, 620px"><img src="../screenshot/game-health.png" width="620" height="559" alt="O painel Estado do jogo com um estado Requer atenção, suas verificações e os reparos que servem"></picture><br>
<sub>Um estado, o motivo, as verificações por trás e os reparos que servem</sub>
</div>

## Os estados {#the-states}

| Estado | O que significa |
|---|---|
| **Pronto** | O jogo foi encontrado, as conquistas são conhecidas e o AW Next está de olho nos desbloqueios. |
| **Requer atenção** | O jogo funciona, mas parte da configuração está incompleta. As verificações dizem qual. |
| **Sem acompanhamento** | Nenhum desbloqueio pode ser registrado: o jogo não é encontrado, não tem lista de conquistas ou falta o emulador que salva os desbloqueios. |
| **Somente tempo de jogo** | Um jogo adicionado à mão: o AW Next conta o tempo de jogo, mas nada neste PC salva ainda os desbloqueios. Cinza, porque nada está quebrado. Configure uma fonte e o estado muda. |

A frase abaixo do estado dá a causa, e um botão de reparo corrige exatamente isso. O modo **Simples**
diz em palavras simples; o **Avançado** acrescenta números exatos e o programa vigiado. **Detalhes
técnicos**, embaixo, guarda cada valor bruto: aperte **Copiar** para um relato de bug.

Alguns jogos não salvam nada offline, seja qual for a configuração: Halo: Campaign Evolved e
The Crew Motorfest recebem as conquistas dos servidores da publicadora. O painel deles avisa.

Uma cópia offline de Red Dead Redemption ou Red Dead Redemption 2 é um caso especial: só um mod pode
registrar as conquistas. Depois de uma hora de jogo sem nada registrado, o painel indica qual. Veja
[Fontes compatíveis](sources.md#steam-compatible-saves).

## As verificações {#the-checks}

| Verificação | O que responde | Correção comum |
|---|---|---|
| **Arquivos do jogo** | A pasta do jogo ainda existe? | **Localizar o jogo** |
| **Executável** | Qual programa é vigiado enquanto você joga? | **Localizar o jogo** |
| **Identidade do jogo** | Com qual jogo ele foi associado? (modo Avançado) | **Corrigir o arquivo de identificação do jogo** ou **Definir o AppID manualmente** |
| **Dados de conquistas** | A lista de conquistas existe, está completa e atualizada? | **Reescrever os dados de conquistas** |
| **Configuração do emulador** | Um jogo que precisa de um emulador Steam tem um, e qual? Num jogo Ubisoft, o loader Uplay funciona? | **Instalar o arquivo do emulador**, **Mudar para o emulador compatível**, **Preencher a lista de conquistas**, **Completar as configurações do emulador** ou **Reparar o suporte a conquistas Ubisoft** |
| **Arquivos do emulador** | Aparece só quando algo está errado numa configuração de emulador Steam. O programa escolhido está dentro da pasta que o AW Next verifica? O `steam_api.dll` ou `steam_api64.dll` que o jogo carrega está lá, não vazio e da arquitetura do jogo (32 ou 64 bits)? O nome de conta que o AW Next escreveu ainda está nas configurações do emulador? | **Localizar o jogo**, **Instalar o arquivo do emulador** ou **Completar as configurações do emulador** |
| **Progresso** | Algum desbloqueio ou save já foi encontrado? | Jogar e desbloquear algo |
| **Contadores de progresso** | Em jogos que contam rumo a uma conquista (estilo CODEX/RUNE), os contadores são conhecidos? | **Buscar contadores de progresso** |
| **Detecção de início** | O AW Next percebe quando o jogo abre? | **Monitorar este jogo** |
| **Notificações** | Como a última notificação foi entregue, e por quê? | **Enviar uma notificação de teste** |

## Os reparos {#the-repairs}

O painel só oferece reparos que podem resolver este jogo. Cada um diz o que vai mudar e onde ficam os
arquivos anteriores. Nada muda sem backup ou sem sua confirmação, e um reparo que falha no meio
devolve cada arquivo.

| Reparo | O que faz |
|---|---|
| **Localizar o jogo** | Deixa você escolher o programa a vigiar. |
| **Abrir a pasta do jogo** | Abre a pasta no Explorador. |
| **Reescrever os dados de conquistas** | Reescreve só `achievements.json`, `stats.json` e os ícones que faltam, depois de copiá-los para `.aw-backups` em `steam_settings`. |
| **Completar as configurações do emulador** | Adiciona só os arquivos de configuração que faltam ao jogo (`steam_appid.txt`, `configs.main.ini`, `configs.user.ini`, e `configs.app.ini` quando [Gerenciar a posse de DLC](../goldberg-gbe.md) está ligado). Pergunta antes de substituir um nome de conta. |
| **Instalar o arquivo do emulador** | Baixa o emulador compatível para a pasta do jogo e guarda o arquivo substituído como `.bak`. |
| **Mudar para o emulador compatível** | Para um jogo cujo crack não registrou nada: instala o emulador compatível no lugar e o configura, para jogar na hora. Precisa do AppID Steam do jogo. |
| **Desfazer a troca de emulador** | Devolve os arquivos próprios do jogo depois de um dos dois reparos acima. |
| **Preencher a lista de conquistas** | Para um jogo RUNE cujo `achievements.ini` não tem todas as conquistas (vazio, ou só as que o RUNE conheceu por uma estatística): adiciona as que faltam, bloqueadas, e mantém o que já existe. O crack fica como está. Feche o jogo antes, pois o RUNE reescreve o arquivo ao sair. Com **Corrigir automaticamente os jogos recém-detectados** ligado, a verificação faz isso sozinha enquanto nenhum jogo está rodando. |
| **Desfazer o último reparo** | Devolve os arquivos da última mudança que o AW Next fez na pasta do jogo. Se um arquivo estiver em uso (muitas vezes porque o jogo está aberto), nada muda e dá para tentar de novo. |
| **Corrigir o arquivo de identificação do jogo** | Reescreve `steam_appid.txt` com o AppID certo, sugerindo o que o AW Next encontrou, e guarda o arquivo anterior. |
| **Buscar contadores de progresso** | Pergunta ao Steam qual contador move cada conquista. Não escreve nada na pasta do jogo. |
| **Reparar o suporte a conquistas Ubisoft** | Reescreve as configurações do loader de um jogo Ubisoft, copiando cada arquivo antes. Veja [Configuração do Uplay](uplay-r2.md). |
| **Ativar as conquistas offline** | Para um jogo Ubisoft que nunca pede as conquistas porque acha que está desconectado. Aperte de novo para tirar. Veja [Configuração do Uplay](uplay-r2.md#a-game-that-never-asks-for-an-achievement). |
| **Aplicar a correção de conquistas GOG** | Para um jogo GOG cujas conquistas nada registra, ou configurado com um emulador Steam, que ele nunca usa: instala o UniverseLAN, a mesma correção do menu do botão direito, e mantém a dll Galaxy original. Antes, copie seus saves para um lugar seguro. |
| **Abrir a página do mod** | Abre a página do mod que registra as conquistas deste jogo. O AW Next não baixa nada. |
| **Monitorar este jogo** | Adiciona o jogo ao acompanhamento em segundo plano, para registrar tempo de jogo e desbloqueios. |
| **Reativar notificações de progresso** | Volta a ligar as notificações de progresso de um jogo silenciado. |
| **Enviar uma notificação de teste** | Envia uma notificação com o nome e a imagem deste jogo, pelo mesmo caminho de uma real. |

> [!IMPORTANT]
> Um ID de jogo diferente nem sempre é erro: se o emulador foi configurado assim de propósito, deixe.
> **Definir o AppID manualmente** (clique direito) resolve de vez um nome de pasta enganoso. Veja
> [Configuração do Goldberg / GBE](emulator-setup.md#set-appid-manually).

## Estados comuns e o que fazer {#common-states-and-what-to-do}

| O painel diz | O que fazer |
|---|---|
| *Nenhuma lista de conquistas encontrada* | O jogo não tem conquistas, ou a fonte está desligada. Confira **Configurações > Fonte**. |
| *Este jogo precisa de um emulador Steam e nenhum está configurado* | Use **Aplicar correção de emulador…** no menu do clique direito. Veja [Configuração do Goldberg / GBE](emulator-setup.md). |
| *Falta o arquivo de emulador que a lê* | **Instalar o arquivo do emulador**. |
| *A lista de conquistas não bate com o que o jogo vai procurar* | **Reescrever os dados de conquistas**. Costuma vir depois de atualizar um repack. |
| *O ColdClient atende este jogo, mas…* | `ColdClientLoader.ini` aponta para um arquivo que falta ou para outro jogo. Corrija esse arquivo; o AW Next só o lê. Depois, **Iniciar pelo loader ColdClient** faz o Jogar abrir o loader. |
| *O programa do jogo escolhido não está dentro da pasta que o AW Next verifica* | Você provavelmente escolheu a pasta errada. Use **Localizar o jogo** de novo a partir da pasta que contém o programa do jogo. |
| *steam_api64.dll está vazio, danificado ou da arquitetura errada* | Um antivírus ou um download ruim pode ter danificado o arquivo. **Instalar o arquivo do emulador** o substitui e guarda o antigo como `.bak`. |
| *Este jogo carrega steam_api64.dll, mas só o de 32 bits (ou nenhum) está na pasta dele* | O arquivo do emulador é da arquitetura errada ou está na pasta errada. O AW Next não oferece botão aqui: copie o arquivo certo para junto do programa do jogo, ou use **Mudar para o emulador compatível** se estiver disponível. |
| *O nome de conta que o AW Next configura está faltando* | **Completar as configurações do emulador** escreve de novo. Aparece só numa configuração que o próprio AW Next escreveu. |
| *O emulador Epic ainda tem o AppId de exemplo* | Coloque o id Epic do jogo em `NemirtingasEpicEmu.json`. |
| *Nenhum progresso encontrado ainda* | Normal antes de jogar. Abra o jogo e desbloqueie algo. |
| *O AW Next não está vigiando este jogo enquanto ele roda* | **Monitorar este jogo**. |
| *A última notificação não pôde ser enviada* | Envie um teste e veja [Notificações](notifications.md#if-a-test-or-unlock-does-not-appear). |
| *O Windows escondeu a última notificação durante o jogo* | Ligue as [Notificações prioritárias](notifications.md#priority-windows-notifications), ou use Automático ou Overlay no jogo. |
| *Funcionando - alternativa do Windows ativa* | Não é defeito: veja [como o Automático decide](notifications.md#how-automatic-decides). |
| *O jogo nunca pediu uma conquista* | **Ativar as conquistas offline** e abra o jogo uma vez. Nada é enviado para lugar nenhum. |
| *Atendido por ALI213, OnlineFix, GBE Fork…* | O emulador que de fato roda o jogo. Um jogo Ubisoft atendido assim não precisa de reparo Uplay. Num release VOICES38 (`steam_api64.v38`), nunca instale o emulador. Com online-fix, uma correção de conquistas pode parar o jogo online. |
| *Faltam só alguns ícones* / *Definições de progresso ou estatísticas ausentes ou desatualizadas* | **Reescrever os dados de conquistas**. |
| *Configurações opcionais não escritas* | Um aviso, não um defeito. **Completar as configurações do emulador** as adiciona se você quiser. |
| *O nome da conta ou o idioma vem de … `GSE Saves\settings`* | Só informação. Nada a corrigir. |
| *Vigiando X, não Y* | O acompanhamento olha outro programa que não o escolhido. **Monitorar este jogo**. *Vigiando X, iniciado por Y* está certo: Y é um launcher. |
| *Nenhuma fonte de conquistas configurada* | Aplique uma correção de emulador, ou adicione a pasta onde o jogo salva as conquistas. |
| *Gerenciado por RUNE, a lista de conquistas dele está vazia* | Alguns jogos conferem a lista do RUNE antes de desbloquear qualquer coisa e param quando ela está vazia. **Preencher a lista de conquistas** e jogue de novo. |
| *Mais de uma hora jogada e nenhuma conquista registrada* | O crack provavelmente nunca salva conquistas. Use **Mudar para o emulador compatível** se aparecer; senão, confira se o jogo abre da própria pasta. |
| *Esta é a versão GOG do jogo* | Ela envia as conquistas para o GOG Galaxy, então um emulador Steam não registra nada. Copie seus saves e depois **Aplicar a correção de conquistas GOG**. |
| *Uma cópia de Red Dead Redemption que não está conectada à Rockstar* | Instale o mod indicado em [Fontes compatíveis](sources.md#steam-compatible-saves). |
| *Arquivo de identificação do jogo*, com um atalho Steam para este jogo | **Completar as configurações do emulador** escreve o `steam_appid.txt` que falta ao lado do programa que o atalho abre. |

<div align="center">

[← Documentação](README.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
