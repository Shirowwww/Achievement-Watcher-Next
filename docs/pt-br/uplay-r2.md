---
title: "Configuração do Goldberg Uplay, R1 e R2"
description: "Configure as conquistas de jogos da Ubisoft compatíveis com os loaders Uplay R1 e R2, e repare tudo com segurança."
---

# Configuração do Goldberg Uplay (R1 e R2)

Alguns jogos da Ubisoft passam pelo loader Goldberg Uplay em vez do Ubisoft Connect. O AW Next sabe configurar esse loader para que as conquistas deles sejam registradas. Ele nunca mexe em jogos instalados com o Ubisoft Connect oficial.

Há dois tipos de loader: **R2** para jogos de mais ou menos 2019 em diante, **R1** para os mais antigos. O AW Next descobre qual um jogo usa e repara esse.

> [!WARNING]
> O reparo muda arquivos do jogo. Use-o só com jogos que você possui.

## Reparar um jogo {#repair-a-game}

1. Adicione a biblioteca do jogo em **Configurações > Pastas** e deixe a verificação rodar.
2. Abra o painel **Game Health** do jogo e leia **Diagnosticar configuração do Uplay R1/R2**.
3. Rode **Aplicar a correção de conquistas Ubisoft…** e abra o jogo uma vez.

Cada arquivo alterado pelo reparo ganha antes um backup em `<game>\.aw-backups\` e volta ao lugar se o reparo falhar.

**Configurações > Ubisoft / Uplay R1/R2** (modo Avançado) oferece as mesmas ferramentas para muitos jogos de uma vez:

<div align="center">
<picture><source srcset="../assets/shot/uplay-r2-panel-800.webp 800w, ../assets/shot/uplay-r2-panel-1280.webp 1280w, ../assets/shot/uplay-r2-panel.webp 1484w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/uplay-r2-panel.png" width="720" height="535" alt="Configurações - Ubisoft / Uplay R2"></picture><br>
<sub>Os arquivos do loader são verificados antes de qualquer jogo ser alterado</sub>
</div>

- **Corrigir automaticamente os jogos recém-detectados**: o mesmo interruptor do Steam / GBE Fork. Desligado por padrão.
- **Reparar jogos Uplay R1/R2 detectados**: repara todos os jogos detectados de uma vez, depois de você confirmar.
- **Importar ou substituir DLLs** / **Restaurar DLLs integradas**: use o seu próprio loader ou volte para o que vem com o AW Next. O seu arquivo precisa ser um loader Uplay que funcione e seja do tipo certo.

## Ligar um jogo desconhecido à versão Steam dele {#linking-an-unmapped-game-to-its-steam-release}

O AW Next usa a versão Steam de um jogo da Ubisoft para dar nome às conquistas dele, e a encontra sozinho na maioria dos jogos. Quando não consegue, clique com o botão direito no jogo e escolha **Identificar o jogo (ID do aplicativo Steam)**. Uma ligação que ele não consegue confirmar é recusada, porque uma errada daria ao jogo a lista de outro jogo. Abrir uma vez a página de conquistas do jogo no Ubisoft Connect pode ajudar com alguns títulos, como Brawlhalla ou The Crew 2.

## Um jogo que nunca pede uma conquista {#a-game-that-never-asks-for-an-achievement}

Alguns jogos (Avatar: Frontiers of Pandora, por exemplo) acham que estão desconectados e nunca pedem conquistas, então nada é registrado mesmo com a configuração parecendo certa. Quando o Game Health percebe isso, oferece **Ativar as conquistas offline**. Isso coloca uma chave de mentira ao lado do jogo: nenhuma conta é usada e nada é enviado para lugar nenhum. Ela nunca é adicionada sozinha, porque pode quebrar alguns jogos.

**Abra o jogo uma vez depois de ativar.** **Desativar as conquistas offline** tira a chave. Isso vale só para loaders R2.

## O proxy de conquistas {#the-achievement-proxy}

Algumas versões não aceitam a correção da Ubisoft: uma cópia RELOADED cujo loader Uplay só repassa cada chamada para o crack, um jogo que verifica a assinatura do próprio loader ou uma configuração que a correção deixa quebrada. Nesses casos, o AW Next pode instalar um proxy de conquistas, baseado no [Ubisoft_Ach_Hub](https://github.com/Mofi317/Ubisoft_Ach_Hub) do Mofi. O loader do próprio jogo continua rodando: o proxy fica na frente dele e copia cada conquista que o jogo concede para onde o AW Next lê.

1. Ative **Configurações > Ubisoft / Uplay R1/R2 > Proxy de conquistas**. Ele vem desativado.
2. Abra o painel **Game Health** do jogo e escolha **Configurar o proxy de conquistas**. O AW Next escolhe a versão certa para o jogo e baixa uma vez só.
3. Abra o jogo e desbloqueie uma conquista.

**Remover o proxy de conquistas**, no Game Health ou no menu do jogo, devolve os arquivos originais do jeito que estavam. Se o jogo parar de abrir com o proxy, remova-o.

## As conquistas continuam em 0% {#achievements-remain-at-0}

- Rode **Diagnosticar configuração do Uplay R1/R2** de novo depois de uma atualização do jogo, porque as atualizações costumam desfazer o reparo.
- Deixe o **Log de diagnóstico** ligado (é o padrão) em **Configurações > Ubisoft / Uplay R1/R2**. O loader então grava `upc_r2.log` (ou `upc_r1.log`) ao lado da DLL dele, que o Game Health lê para saber o que o jogo pediu.
- Confira `%APPDATA%\Achievement Watcher Next\logs\parser.log`.

Se o seu antivírus apagar um arquivo do loader, o Game Health avisa e oferece liberar a pasta e devolver os arquivos. Veja [os arquivos do emulador são marcados](troubleshooting.md#the-emulator-files-are-flagged).

Os detalhes técnicos estão na [referência do Uplay R1/R2](../uplay-reference.md).

<div align="center">

[← Documentação](README.md) · [Solução de problemas](troubleshooting.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
