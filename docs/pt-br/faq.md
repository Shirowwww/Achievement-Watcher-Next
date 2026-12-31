---
title: "Perguntas frequentes sobre o rastreador de conquistas"
description: "Respostas curtas sobre contas, fontes, notificações, segurança, backups e plataformas compatíveis com o Achievement Watcher Next."
---

# FAQ do rastreador de conquistas

Respostas curtas para as perguntas mais comuns, cada uma com um link para o guia que trata do assunto.

## Para começar {#getting-set-up}

### Preciso de uma chave da Steam Web API ou de uma conta? {#do-i-need-a-steam-web-api-key-or-an-account}
Não. As listas de conquistas vêm de fontes públicas sem chave. Suas conquistas da Steam são lidas dos arquivos da Steam neste PC, então um perfil privado funciona para todo jogo jogado aqui. As contas são opcionais: **Configurações > Contas** conecta Steam, Epic, Xbox PC, PlayStation, EA, Rockstar Games ou RetroAchievements para acrescentar o que este PC não vê, como jogos jogados em outro lugar. As sessões são salvas criptografadas neste PC. Veja [Contas conectadas](sources.md#connected-accounts).

### Em quais sistemas ele funciona? {#which-platforms-does-it-run-on}
Windows 10 e 11, e Linux (x64). Não é preciso instalar mais nada.

### Funciona no Linux ou no Steam Deck? {#does-it-run-on-linux-or-the-steam-deck}
No Linux, sim, em beta: um AppImage nativo para GNOME e KDE Plasma, com Wayland ou X11. Ele encontra jogos abertos com Steam e Proton, Wine, Lutris, Heroic ou Bottles, e se atualiza sozinho. No Steam Deck também funciona, em beta: no modo Desktop e, com o plugin do Decky, no modo Jogo. Veja [Linux e Steam Deck](linux.md).

### Ele suporta RetroAchievements? {#does-it-support-retroachievements}
Sim. Ative **RetroAchievements** em **Configurações > Consoles e ports** e depois digite seu nome de usuário e sua chave Web API em **Configurações > Contas**. Seus jogos chegam sozinhos, e as conquistas novas são anunciadas enquanto o emulador está aberto. Veja [RetroAchievements](sources.md#retroachievements).

### Ele mostra troféus da PlayStation? {#does-it-show-playstation-trophies}
Sim. Conecte sua conta PlayStation em **Configurações > Contas** (o login é feito na página da Sony) e seus jogos e troféus chegam, com a taxa da Sony para cada troféu. O login dura semanas e se renova sozinho. Um PS3 ou PS4 desbloqueado também pode ser lido por FTP na mesma aba. Veja [Contas conectadas](sources.md#connected-accounts).

### Funciona offline? {#does-it-work-offline}
Sim, para jogos locais e tudo o que já foi visto. Nomes, descrições e imagens são baixados uma vez e guardados em `%APPDATA%\Achievement Watcher Next\steam_cache` (`~/.config/Achievement Watcher Next/steam_cache` no Linux).

### Perco alguma coisa no modo Simples? {#do-i-lose-anything-by-choosing-simple-mode}
Não. O Simples esconde controles e não desliga nada. Voltar para o Avançado mostra cada controle com o seu valor. Veja [Primeiros passos](getting-started.md#simple-and-advanced).

### Ele mostra jogos que tenho mas nunca instalei, ou conquistas de outro PC? {#can-it-show-games-i-own-but-never-installed-or-unlocks-from-another-pc}
Sim. Coloque a fonte Steam em **Na biblioteca** e conecte sua conta Steam, depois ative **Adicionar os jogos que você possui** ou **Adicionar os jogos compartilhados com você pela Família Steam** em **Configurações > Contas**. Os dois vêm desligados porque uma biblioteca grande deixa a primeira verificação bem mais longa. Um jogo sem nada neste PC é então lido do seu perfil Steam, cujos detalhes de jogos precisam ser públicos. Veja [Contas conectadas](sources.md#connected-accounts).

## A biblioteca {#the-library}

### Um jogo não aparece {#a-game-is-missing}
Confira se a fonte dele está ligada em **Configurações > Fonte** (ou **Consoles e ports**), rode a **Busca inteligente** em **Configurações > Pastas** e desligue **Mostrar apenas os jogos instalados**. A lista completa está em [Solução de problemas](troubleshooting.md#a-game-is-missing).

### Um jogo mostra “Sem conquistas” {#a-game-shows-no-achievements}
O jogo não tem conquistas. Ele fica na biblioteca, o tempo de jogo é contado e ele fica fora das estatísticas de conclusão. A opção **Rótulo “Sem conquistas”** em **Configurações > Aparência > Cartões da biblioteca** escreve essas palavras no cartão ou o deixa vazio.

### Um jogo mostra 0% mesmo com conquistas desbloqueadas {#a-game-shows-0-although-i-have-unlocked-achievements}
O AW Next encontra a lista de conquistas, mas nenhum arquivo de desbloqueio. Abra o painel [Game Health](game-health.md) do jogo: ele diz qual peça falta e oferece os reparos que servem.

### Um jogo adicionado à mão diz “Só tempo de jogo” {#a-game-i-added-by-hand-says-playtime-only}
O AW Next conta o tempo de jogo, mas nada neste PC registra as conquistas dele ainda. Aplique uma correção de emulador, ou adicione a pasta onde o jogo salva as conquistas. Veja [Game Health](game-health.md#the-states).

### Uma pasta de repack ou “QuickSFV” aparece como jogo {#a-repack-folder-or-quicksfv-shows-up-as-a-game}
As versões antigas confundiam instaladores e ferramentas de repacks com jogos. O AW Next agora os ignora. Oculte ou remova as entradas antigas uma vez; elas não voltam.

### Um jogo adicionado à Steam com LuaTools ou SteamTools não mostra conquistas {#a-game-i-added-to-steam-with-luatools-or-steamtools-shows-no-achievements}
Abra-o pela Steam e desbloqueie algo: a Steam registra a conquista, e o AW Next a lê seja qual for a opção da Steam em **Configurações > Fonte**. Jogos do GreenLuma também são lidos: com os jogos Steam desligados, só podem ficar ocultos os que a sua conta Steam conectada possui.

### Por que o mesmo jogo aparece duas vezes? {#why-does-the-same-game-appear-twice}
Duas fontes o encontraram. **Mesclar duplicados** em **Configurações > Geral** junta os dois. Se uma entrada for uma pasta de save antiga, remova-a (os jogos removidos aparecem no fim de **Configurações > Geral**).

### Uma atualização do jogo acrescentou conquistas que não vejo {#a-game-update-added-achievements-and-i-do-not-see-them}
Uma lista se verifica de novo a cada 3 dias. Para verificar agora, use **Configurações > Avançado > Reverificar listas de conquistas**.

### Um jogo foi associado à versão Steam errada {#a-game-was-matched-to-the-wrong-steam-release}
Clique com o botão direito e escolha **Definir o AppID manualmente…**. Veja [Definir o AppID de um jogo à mão](advanced.md#set-a-games-appid-by-hand).

## Notificações {#notifications}

### Nada aparece quando desbloqueio algo {#nothing-appears-when-i-unlock-something}
Comece pela linha Notificações do painel [Game Health](game-health.md) do jogo e depois siga [Se um teste ou uma conquista não aparece](notifications.md#if-a-test-or-unlock-does-not-appear).

### O popup do overlay não aparece em um jogo específico {#the-overlay-popup-does-not-show-in-one-particular-game}
O jogo provavelmente está em tela cheia exclusiva, onde o popup não pode ser desenhado. No **Automático**, o AW Next mostra uma notificação do Windows no lugar. Se nada passar, coloque o jogo em janela sem bordas. Veja [como o Automático decide](notifications.md#how-automatic-decides).

### As notificações ficam escondidas enquanto jogo {#notifications-are-hidden-while-i-play}
É o Não incomodar do Windows. Ative **Notificações prioritárias** e aceite o pedido do Windows. Veja [Notificações prioritárias do Windows](notifications.md#priority-windows-notifications).

### Posso mudar a aparência do popup ou compartilhar um design? {#can-i-change-how-the-popup-looks-or-share-a-design}
Sim. Dez presets vêm com o app, a aba **Presets de notificação** cria os seus, e qualquer preset é exportado em um único arquivo `.awpreset`. Veja [Presets de notificação](presets.md).

### Posso mostrar as conquistas na minha live? {#can-i-put-unlocks-on-my-stream}
Sim, com uma fonte de navegador no OBS. O endereço está em **Configurações > Capturas > Fonte de navegador do OBS**. Veja [Mostrar conquistas na live (OBS)](notifications.md#show-unlocks-on-stream-obs).

### O overlay é a mesma coisa que o popup? {#is-the-overlay-the-same-thing-as-the-popup}
Não. O popup anuncia uma conquista. O **overlay** é a lista completa de conquistas que você abre com `Ctrl+Shift+K` enquanto um jogo está aberto. Veja o [guia do overlay](overlay.md).

### No Linux, Ctrl+Shift+K não faz nada no meu jogo {#on-linux-ctrlshiftk-does-nothing-in-my-game}
No Wayland, o AW Next não vê teclas apertadas em um jogo Wayland nativo. Associe uma tecla, nas configurações de teclado do seu desktop, a `/home/you/.local/bin/achievement-watcher --toggle-overlay`, com seu nome de usuário no lugar de `you`. Veja [Atalho do overlay](linux.md#overlay-shortcut).

## Segurança e dados {#safety-and-data}

### O AW Next altera meus jogos ou envia algo para fora do meu PC? {#does-aw-next-modify-my-games-or-send-anything-off-my-pc}
Ler conquistas não muda nada. As ferramentas de reparo (o menu do botão direito **Emulador e ferramentas** de um jogo e as abas de emuladores das Configurações) gravam na pasta de um jogo, sempre depois da sua confirmação e com backup; o reparo automático vem desligado. Use-as só com jogos que você possui. Fora as consultas e as contas que você conecta, nada sai deste PC. Veja [O que sai deste PC](README.md#what-leaves-this-pc).

### Meu antivírus marcou ou apagou um arquivo {#my-antivirus-flagged-or-removed-a-file}
Quase certamente é o emulador da Steam ou um loader da Ubisoft, e um falso positivo: esses arquivos substituem a Steam ou o Ubisoft Connect, justamente o que os antivírus vigiam. Eles só são gravados se você rodar um reparo, abrir a aba Ubisoft ou ligar o reparo automático. O proxy de conquistas da Ubisoft, que você mesmo configura, é o mesmo caso. Libere o arquivo ou exclua `%APPDATA%\Achievement Watcher Next\cache`. Nunca desligue sua proteção. Veja [Solução de problemas → Antivírus](troubleshooting.md#antivirus-or-smartscreen-warning).

### O Windows SmartScreen avisa sobre o instalador {#windows-smartscreen-warns-about-the-installer}
As versões são assinadas com o certificado próprio do projeto em vez de um comercial, então o SmartScreen pode pedir confirmação. Você nunca precisa instalar esse certificado, e a atualização embutida só instala arquivos assinados com ele. Baixe só da [página oficial de versões](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). Para conferir um instalador você mesmo, rode `Get-FileHash <installer> -Algorithm SHA256` e abra `https://www.virustotal.com/gui/file/<hash>`. A versão atual é
[3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195).
Veja [Solução de problemas → Conferir uma versão você mesmo](troubleshooting.md#checking-a-release-yourself).

### No Linux, por que aparece um pedido do chaveiro? {#on-linux-why-does-a-keyring-prompt-appear}
O AW Next criptografa seus logins com o chaveiro do desktop. Com o login automático o chaveiro continua trancado, então o desktop pede para você destrancá-lo. Cancelar não tem problema: o app continua funcionando e pergunta de novo na próxima inicialização. Veja [Pedido do chaveiro](linux.md#keyring-prompt).

### Onde ficam meus dados, e atualizar os apaga? {#where-is-my-data-and-does-updating-lose-it}
Tudo fica em `%APPDATA%\Achievement Watcher Next` (`~/.config/Achievement Watcher Next` no Linux), e atualizar mantém tudo. A primeira execução também importa uma pasta antiga do Achievement Watcher sem alterá-la. As atualizações baixam só o que mudou. Veja [Atualizações e dados existentes](getting-started.md#updates-and-existing-data).

### Posso pegar uma correção antes da próxima versão? {#can-i-get-a-fix-before-the-next-release}
Sim, com uma versão nightly, publicada na página de versões do GitHub e no canal #nightly do Discord. As nightlies são mais novas, mas menos testadas. Escolha **Configurações > Geral > Canal de atualização > Nightly**, e volte para **Estável** quando quiser. Veja [Versões nightly](getting-started.md#nightly-builds).

### Como passo para um PC novo ou faço backup da minha configuração? {#how-do-i-move-to-a-new-pc-or-back-up-my-setup}
**Configurações > Avançado > Backup do perfil > Exportar perfil…** salva suas configurações, escolhas de biblioteca, presets, temas, capas e tempo de jogo em um único arquivo `.awbackup`. No PC novo, escolha **Restaurar perfil…**; ele é aplicado na próxima inicialização. Os logins não são salvos, então conecte suas contas de novo. Ligue **Incluir saves do emulador** antes de exportar para levar também as conquistas e os saves dos seus jogos emulados. Veja [Backup do perfil](advanced.md#profile-backup).

### Existe uma versão portátil? {#is-there-a-portable-version}
Sim. O ZIP portátil mantém o app e os dados dele em uma única pasta. Quando sai uma versão nova, ele abre a página da versão em vez de instalá-la; extraia o arquivo novo por cima da pasta antiga e seus dados ficam.

### Como fecho de vez? {#how-do-i-quit-completely}
Fechar a janela deixa o AW Next na bandeja do sistema para o acompanhamento continuar. Saia pelo menu do ícone.

## O projeto {#the-project}

### Funciona com jogos de Goldberg, GBE Fork e CODEX? {#does-it-work-with-goldberg-gbe-fork-and-codex-games}
Sim. O AW Next lê os arquivos que Goldberg, GBE Fork, CODEX, RUNE e CPY gravam, e sabe instalar e reparar o GBE Fork para um jogo. Veja [Fontes compatíveis](sources.md) e [Configuração do Goldberg e do GBE Fork](emulator-setup.md).

### É o mesmo app que o Achievement Watcher do Xan105? {#is-this-the-same-app-as-xan105s-achievement-watcher}
É a continuação dele, depois do ramo 2.x do darktakayanagi, com um runtime atual, suporte a Linux, mais fontes e um relatório de saúde por jogo com reparos guiados. Veja a [Comparação](comparison.md).

### Ele consegue jogos, chaves ou contas para mim? {#can-it-get-me-games-keys-or-accounts}
Não, e o rastreador de issues também não pode ajudar com isso. O AW Next não contém arquivos de jogos e não contorna verificações de propriedade online.

### Encontrei um bug ou tenho uma ideia {#i-found-a-bug-or-have-an-idea}
[Abra uma issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) com a versão do app, sua versão do Windows (ou distribuição Linux e desktop), a fonte envolvida e os logs. Relate um problema de segurança em particular pela [política de segurança](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md). Para dúvidas, pergunte no [servidor do Discord](https://discord.gg/DjTMrDsXTh).

---

**Ainda travado?** [Solução de problemas](troubleshooting.md) passa por cada problema em ordem.

<div align="center">

[← Documentação](README.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
