---
title: "Ferramentas avançadas"
description: "As ferramentas de manutenção em Configurações, Avançado: limpar caches, diagnóstico, backup do perfil, AppIDs manuais e redefinições."
---

# Ferramentas avançadas

Essas ferramentas ficam em **Configurações > Avançado** ou no menu do clique direito de um jogo. A aba
Avançado só aparece no modo **Avançado**: troque o controle **Interface** no topo das Configurações se
não a vir. Voltar não faz perder nada.

<div align="center">
<picture><source srcset="../assets/shot/advanced-panel-800.webp 800w, ../assets/shot/advanced-panel-1280.webp 1280w, ../assets/shot/advanced-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/advanced-panel.png" width="720" height="528" alt="Configurações - Avançado, configuração e manutenção"></picture><br>
<sub>Configuração e manutenção; as outras seções se recolhem abaixo</sub>
</div>

## Configuração e manutenção {#setup-and-maintenance}

| Ferramenta | O que faz |
|---|---|
| **Reparar dados dos jogos** | Completa a lista de conquistas, os ícones e as configurações do emulador de cada jogo em **Requer atenção**. Nunca substitui uma DLL do crack ou do emulador. |
| **Corrigir todos os jogos detectados** | Roda o reparo adequado (Steam/GBE Fork ou Ubisoft/Uplay R2) em cada jogo compatível cuja pasta é conhecida, inclusive os já configurados. |
| **Limpar caches** | Apaga só arquivos que podem ser baixados de novo: atualizações, listas de conquistas, ícones e ferramentas de emulador. Configurações, saves e backups nunca são tocados. Tente isso primeiro quando uma atualização falha sempre. |
| **Reverificar listas de conquistas** | Procura conquistas adicionadas por uma atualização do jogo. Acontece sozinho a cada 3 dias; o botão faz na hora. |
| **Atualizações automáticas de dados de conquistas** | Ligado por padrão. Desligue só se você mesmo cuida dos arquivos `steam_cache`. |

Outras configurações saíram desta aba: **Desativar a aceleração por hardware** e **Jogos removidos**
estão em **Configurações > Geral**, e **Conta Steam principal** está em **Configurações > Contas**. Os
reparos de emulador têm abas próprias, **Steam / GBE Fork** e **Ubisoft / Uplay R1/R2** (modo
Avançado).

## Diagnóstico {#diagnostics}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Configurações - Avançado, diagnóstico" loading="lazy" decoding="async"></picture><br>
<sub>As versões e um clique até as pastas de logs e de dados</sub>
</div>

O cartão Diagnóstico mostra as versões do app e abre a pasta de logs ou a de dados. **Exportar logs
(.zip)** junta todos os logs em um arquivo, com seu nome de usuário e qualquer chave, token ou senha
ocultos. Anexe-o a um relato de bug; veja
[Solução de problemas](troubleshooting.md#open-logs-and-local-data).

## Backup do perfil {#profile-backup}

<div align="center">
<picture><source srcset="../assets/shot/profile-backup-panel-800.webp 800w, ../assets/shot/profile-backup-panel-1280.webp 1280w, ../assets/shot/profile-backup-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/profile-backup-panel.png" width="720" height="528" alt="Configurações - Avançado, backup do perfil" loading="lazy" decoding="async"></picture><br>
<sub>Exportar perfil e Restaurar perfil, em Configurações → Avançado</sub>
</div>

**Exportar perfil…** salva suas configurações, escolhas da biblioteca, presets, temas, capas, fundos,
pontos de restauração do GBE e tempo de jogo em um arquivo `.awbackup`, para uma reinstalação ou um PC
novo. Logins nunca são salvos: entre de novo em **Configurações > Contas** depois. **Restaurar
perfil…** confere o arquivo inteiro e o aplica na próxima inicialização. Se a restauração falhar, tudo
volta como estava.

**Incluir cópias para desfazer** (ligado por padrão) guarda as cópias que desfazem uma correção de emulador ou uma redefinição
de conquistas. Desligue para um arquivo menor: a restauração não mexe nas cópias que já estão no PC.

**Incluir saves do emulador** (desligado por padrão) adiciona o que os emuladores de PC guardam: suas conquistas e os saves que
alguns jogos deixam junto com elas (GSE Saves, Goldberg, CODEX, RUNE, OnlineFix, EMPRESS...). A
restauração devolve tudo às mesmas pastas, menos no caso de um jogo cujo save é mais recente neste PC,
que fica como está. O arquivo pode ficar grande, porque alguns jogos guardam ali centenas de megabytes.
Saves guardados em outro lugar, por exemplo em Documentos ou na pasta do jogo, não entram: para eles há
ferramentas como o [Ludusavi](https://github.com/mtkennerly/ludusavi).

**Backups automáticos** grava o mesmo arquivo seguindo uma agenda: todo dia, toda semana ou a cada poucas horas, no horário que você escolher, numa pasta escolhida por você. **Backups mantidos** (7 por padrão) apaga os arquivos automáticos mais antigos, nunca um que você mesmo exportou. **Esperar enquanto um jogo está aberto** segura o backup até o jogo fechar, e **Fazer backup agora** faz um na hora. A linha abaixo diz quando foi o último e quando será o próximo.

## Saves de jogos {#game-saves}

**Fazer backup ao fechar um jogo** (desativado por padrão, em Configurações > Avançado > Saves de jogos) faz uma cópia dos saves do jogo de PC que você acabou de fechar,
onde quer que estejam. É preciso ter o [Ludusavi](https://github.com/mtkennerly/ludusavi), uma ferramenta
gratuita que você mesmo instala: o AW Next o encontra se veio do WinGet, Scoop, Cargo ou Flatpak, e **Escolher…**
indica o arquivo que você baixou. Abra o Ludusavi uma vez antes, para que ele encontre suas pastas de jogos.
Onde ficam os backups, quantos manter e como restaurar se define lá. O último resultado aparece abaixo da
configuração. Jogos de console são ignorados, porque os saves deles pertencem ao emulador.

## Redefinir as conquistas de um jogo {#reset-a-games-achievements}

Abra o menu do jogo, pela engrenagem na página dele ou com o botão direito, e escolha **Redefinir as
conquistas…**. Todas as conquistas voltam a ficar bloqueadas para você jogar outra vez, e são
anunciadas como novas quando você as consegue.

<div align="center">
<picture><source srcset="../assets/shot/achievements-800.webp 800w, ../assets/shot/achievements-1280.webp 1280w, ../assets/shot/achievements-1920.webp 1920w, ../assets/shot/achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/achievements.png" width="800" height="493" alt="Uma página de jogo com a engrenagem que abre o menu dele" loading="lazy" decoding="async"></picture><br>
<sub>A engrenagem ao lado do contador de conclusão abre o menu do jogo</sub>
</div>

A confirmação lista primeiro os arquivos, e cada um é copiado para
`%APPDATA%\Achievement Watcher Next\backups\achievements\<appid>\<date>\`. Um arquivo que não pode
ser copiado fica como está. Os contadores de progresso (`stats.ini`, `stats.bin` e parecidos) também
são zerados.

| Fonte | Redefinição |
|---|---|
| Emuladores Steam (Goldberg / GBE e parecidos, Goldberg SocialClub, Uplay R2) | Sim |
| RPCS3, ShadPS4, KytyPS5, Xenia | Sim; a lista de troféus ou conquistas em si é mantida |
| Emuladores de Switch, TrophyNX, Greeny, perfis de Xbox 360, a maioria dos ports de PC | **Não.** O AW Next apenas lê o save do jogo ou o console. |
| Steam, GOG Galaxy, Ubisoft Connect, EA, Epic, Xbox | **Não.** Sua conta guarda esses desbloqueios; só a conta pode apagá-los. |

**Restaurar um backup de conquistas**, no mesmo menu, desfaz uma redefinição.

## Bloquear de novo uma só conquista {#re-lock-a-single-achievement}

Clique com o botão direito em uma conquista desbloqueada e escolha **Bloquear esta conquista
novamente** para conquistá-la de novo. Os arquivos são copiados antes, como em uma redefinição. Feche
o jogo antes: um emulador regrava os desbloqueios quando o jogo fecha, o que desfaria a mudança, então
o AW Next recusa enquanto o jogo está aberto.

Funciona com os saves de texto dos emuladores Steam (Goldberg e GSE, CODEX, RUNE, OnlineFix, RLD!,
3DM, ALI213, TENOKE, Hoodlum, RAZOR1911, CreamAPI), UniverseLAN, Nemirtingas, Uplay R1 e R2,
GreenLuma e LumaPlay, e com RPCS3, ShadPS4, Xenia, KytyPS5, os ports de Xbox 360 e XLLN. Para saves
de SmartSteamEmu e SKIDROW, use **Redefinir as conquistas…**.

## Ocultar, remover ou limpar um jogo {#hide-remove-or-clear-a-game}

| Item | O que acontece | Como desfazer |
|---|---|---|
| **Ocultar da exibição** | O jogo sai das visualizações da biblioteca e das estatísticas, mas continua acompanhado e notificando. | No menu Coleções, abra **Ocultos**, clique com o botão direito no jogo e escolha **Exibir novamente**. |
| **Remover do AW Next** | A varredura o ignora. Feito para ferramentas e pastas que não são jogos. | **Configurações > Geral > Jogos removidos**, no fim. |
| **Limpar os dados deste jogo…** | Apaga tudo o que o AW Next guarda do jogo: saves de conquistas (copiados antes), tempo de jogo, cache, configurações do jogo e as configurações de emulador que o AW Next escreveu. | Nada a desfazer: a próxima varredura o encontra como jogo novo. |

## Renomear um jogo {#renaming-a-game}

**Configurações do jogo > Renomear…** no menu do clique direito muda o nome com que um jogo aparece,
inclusive nas notificações e nas pastas de capturas e clipes. A busca ainda encontra o nome original.
**Restaurar o nome original** volta atrás. **Configurações do jogo > Ordenar como…** muda só a posição
na ordenação, por exemplo "The Witcher 3" na letra W.

**Configurações > Geral > Títulos dos jogos no meu idioma**, ligado por padrão, mostra os jogos Steam
com o título no seu idioma de conquistas. Um nome que você definiu sempre vence.

## Editar o tempo de jogo {#editing-a-games-playtime}

**Conquistas e tempo de jogo > Editar tempo de jogo…** no menu do clique direito substitui o tempo
total de um jogo. Digite horas (`12.5`) ou horas e minutos (`12h30` ou `12:30`). As sessões seguintes
são somadas. Um jogo que você tem no Steam nunca fica abaixo do tempo informado pelo Steam.

## Outro idioma de conquistas para um jogo {#a-different-achievement-language-for-one-game}

**Configurações do jogo > Idioma das conquistas** no menu do clique direito mostra as conquistas e
notificações de um jogo em outro idioma. **Igual ao aplicativo** volta à escolha geral.

## Adicionar um jogo manualmente {#add-a-game-manually}

O `+` ao lado da busca da biblioteca adiciona um jogo a partir do título e do executável, com
plataforma e AppID Steam opcionais. Use para um jogo que nada detecta. Ele pode ser iniciado e conta
tempo de jogo; sem conquistas mostra **Sem conquistas** e fica fora das estatísticas de conclusão.
Adicionar o AppID depois traz as conquistas.

## Definir o AppID de um jogo manualmente {#set-a-games-appid-by-hand}

Quando um nome de pasta combina com vários jogos Steam e o errado foi escolhido, clique com o botão
direito no jogo e escolha **Definir o AppID manualmente…**. A escolha fica salva para aquela pasta e é
escrita em `steam_appid.txt`; **Limpar o AppID manual** desfaz. **Corrigir o arquivo de identificação
do jogo** no Estado do jogo faz o mesmo pelo painel.

## Marcar uma conquista como desbloqueada {#mark-an-achievement-as-unlocked}

Uma conquista que nenhuma fonte vê (conseguida antes de instalar o AW Next, ou nunca salva por um
emulador) pode ser marcada com **Marcar como desbloqueado manualmente** no menu do clique direito.
**Cancelar desbloqueio manual** desfaz. Uma redefinição também a apaga. **Marcar como desbloqueada em…** pede a data e a hora antes, e **Alterar data de desbloqueio…** corrige depois.

## Etapas em uma conquista {#steps-under-an-achievement}

Uma conquista longa pode ser dividida em etapas que você escreve e marca. Passe o mouse sobre ela e
abra **Etapas**, ou clique com o botão direito e escolha **Adicionar etapas**, depois digite uma etapa
e aperte Enter. As etapas só preenchem a barra da conquista; o desbloqueio continua vindo do jogo. O
overlay também as mostra. **Etapas** no cabeçalho do jogo exporta a lista para compartilhar, ou
importa uma.
**Explorar etapas compartilhadas**, no mesmo menu, lista as listas que outros jogadores enviaram à
[galeria de etapas](../gallery/steps/) para este jogo e importa a que você escolher; **Compartilhar
estas etapas** envia as suas para lá direto do app, com nome, descrição e créditos.

## Ferramentas de emulador e reparo {#emulator-and-repair-tools}

Os reparos de emulador ficam nas abas **Steam / GBE Fork** e **Ubisoft / Uplay R1/R2** e no menu
**Emulador e ferramentas** de cada jogo. Com **Verificar atualizações do GBE Fork** ligado, a versão
do GBE Fork que o AW Next baixou é mantida atualizada em segundo plano, verificada no máximo uma vez
por dia. Os guias:

- [Configuração do Goldberg / GBE](emulator-setup.md) - diagnosticar e reparar um jogo Steam emulado
- [Configuração do Uplay, R1 e R2](uplay-r2.md) - o equivalente para Ubisoft
- [Referência do Goldberg / GBE](../goldberg-gbe.md) - formatos de arquivo e regras de detecção

**Remover a configuração de emulador do AW Next** desfaz só o que o AW Next escreveu no
`configs.user.ini` de um jogo, nunca seus valores, e mostra antes o que vai remover.

**Aplicar a correção de conquistas GOG (UniverseLAN)…** aparece para um jogo GOG que traz uma dll do
Galaxy. Ele instala a versão do UniverseLAN que combina e guarda a dll original como cópia.

**Desfazer a troca de emulador** no [Estado do jogo](game-health.md#the-repairs) devolve os arquivos
originais do jogo depois de um reparo que os substituiu.

> [!WARNING]
> Os reparos fazem backups, mas ainda assim mudam arquivos do jogo. Use só com jogos que você possui.

<div align="center">

[← Documentação](README.md) · [Solução de problemas](troubleshooting.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
