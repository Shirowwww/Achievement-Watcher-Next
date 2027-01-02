---
title: "Fontes compatíveis"
description: "Todas as fontes de jogos que o Achievement Watcher Next lê - Steam, GOG, Epic, Ubisoft, EA, Xbox PC, emuladores e RetroAchievements - e o que cada uma exige."
---

# Fontes compatíveis

Uma **fonte** é um lugar de onde o AW Next lê conquistas: um launcher, o arquivo de save de um emulador da Steam, um emulador de console ou um port para PC. Cada uma tem seu interruptor:

- **Configurações > Fonte**: as plataformas oficiais, os saves compatíveis com a Steam e a memória da biblioteca.
- **Configurações > Consoles e ports**: emuladores de console, RetroAchievements, ports recompilados, correções e ports para PC.
- **Configurações > Contas**: todos os logins opcionais (veja [Contas conectadas](#connected-accounts)).

Não é preciso chave da Steam Web API nem conta. Depois de ativar uma fonte, atualize a biblioteca.

<div align="center">
<picture><source srcset="../assets/shot/sources-panel-800.webp 800w, ../assets/shot/sources-panel-1280.webp 1280w, ../assets/shot/sources-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/sources-panel.png" width="720" height="528" alt="Configurações - Fontes de jogos"></picture><br>
<sub>Cada fonte tem seu próprio interruptor; o escudo marca as plataformas oficiais</sub>
</div>

## Bibliotecas das plataformas oficiais {#official-platform-libraries}

Elas leem os dados do próprio launcher e têm um escudo em **Configurações > Fonte**. Cada linha também mostra se a conta está conectada, com um link para **Configurações > Contas**.

| Fonte | O que o AW Next lê | Do que precisa |
|---|---|---|
| **Steam** | Seus jogos e conquistas, dos arquivos da Steam neste PC | Steam instalada |
| **GOG Galaxy** | Os dados locais do Galaxy, saves antigos da GOG e UniverseLAN | GOG Galaxy instalado, ou um jogo com UniverseLAN |
| **Ubisoft Connect** | Os dados locais do Ubisoft Connect e saves antigos do Uplay; com uma conta, seus jogos da Ubisoft | Ubisoft Connect instalado, ou uma conta |
| **Epic Games** | Os jogos instalados; com uma conta, toda a sua biblioteca e as conquistas dela | O launcher da Epic Games, ou uma conta |
| **Xbox PC** | Jogos do Game Pass e da Microsoft Store instalados; com uma conta, sua biblioteca e as conquistas dela | O app Xbox, ou uma conta |
| **EA Desktop** | Jogos abertos pelo app EA, pelo registro local dele; com uma conta, seus jogos da EA | O app EA, ou uma conta |
| **Rockstar Games Launcher** | Os jogos que ele instalou; com uma conta, quais conquistas você desbloqueou e os jogos que você jogou aqui e desinstalou | O launcher; uma conta para as conquistas |

**Steam**, **Epic Games** e **Xbox PC** oferecem **Nenhum**, **Instalados** (os jogos deste PC) ou **Na biblioteca** (tudo o que a conta possui, o que exige a conta). **GOG Galaxy** oferece **Nenhum**, **Instalados** ou **Jogados**, que também mantém os jogos desinstalados.

> [!NOTE]
> As conquistas da Steam são lidas dos arquivos da Steam neste PC, então um perfil privado funciona para todo jogo jogado aqui, e um cartão se atualiza assim que a Steam registra uma conquista. Jogos adicionados com LuaTools ou SteamTools são lidos mesmo com **Steam** em **Nenhum**. Ative **Jogos do cliente Steam** em Notificação se também quiser o popup do AW Next para eles (veja [Notificações](notifications.md#games-steam-runs)).

> [!NOTE]
> Sem conta, o **EA Desktop** mostra um jogo depois da primeira vez que ele é aberto pelo app EA, e os jogos do **Rockstar Games Launcher** mostram todas as conquistas bloqueadas.

### Contas conectadas {#connected-accounts}

**Configurações > Contas** reúne todos os logins. Todos são opcionais, cada um acrescenta o que este PC não vê sozinho, e cada sessão é salva criptografada neste PC. Uma biblioteca conectada acompanha a conta sozinha, depois de cada inicialização e a cada 6 horas; **Atualizar agora** a busca na hora.

| Conta | O que conectar acrescenta |
|---|---|
| **Steam** | Com a fonte Steam em **Na biblioteca**: **Adicionar os jogos que você possui** e **Adicionar os jogos compartilhados com você pela Família Steam** (desligados por padrão, porque deixam a primeira verificação bem mais longa). A primeira também traz de volta os jogos em que você desbloqueou conquistas e que não tem mais. Um jogo sem nada legível neste PC é lido do seu perfil Steam, cujos detalhes de jogos precisam ser públicos. **Ocultar jogos que não estão mais na sua biblioteca Steam** remove as sobras. O login é feito na própria página da Valve. |
| **Epic Games** | Suas conquistas desbloqueadas e, com **Na biblioteca**, toda a sua biblioteca. Nomes, descrições e raridade dos jogos instalados funcionam sem conta. |
| **Xbox PC** | Conquistas e raridade da Xbox Network e, com **Na biblioteca**, jogos jogados só em outro lugar. |
| **PlayStation** | Seus jogos e troféus da PlayStation, com a taxa da própria Sony para cada troféu. O login dura semanas e se renova sozinho. Você também pode adicionar pelo nome um jogo que não tem. Um jogo de outra loja que também saiu no PlayStation mostra a platina real (veja o [modo troféus](notifications.md#trophy-mode)). |
| **EA** | As conquistas dos jogos da EA da sua conta, incluindo as que o app EA não registra neste PC. |
| **Ubisoft** | Os jogos da sua conta Ubisoft, instalados neste PC ou não, com suas conquistas e datas de desbloqueio; o que o Ubisoft Connect registra neste PC continua valendo. O AW Next abre a página de login da própria Ubisoft e nunca vê sua senha. Marque **Remember me** lá, ou o login dura só cerca de três horas. A biblioteca é buscada de novo em uma verificação quando tem 6 horas. |
| **Rockstar Games** | Quais conquistas você desbloqueou, e quando, nos jogos instalados pelo Rockstar Games Launcher. Um jogo cuja lista falta em `Documents\Rockstar Games\Social Club\Titles` fica todo bloqueado. |
| **RetroAchievements** | Seus jogos de emulador. Veja [RetroAchievements](#retroachievements). |

A mesma aba tem mais três cartões:

- **Conta Steam principal**: com várias contas Steam neste PC, mostrar só as conquistas de uma.
- **Bibliotecas Steam**: cada pasta de biblioteca Steam deste PC. Desligue uma para deixar os jogos dela de fora, por exemplo um disco usado só como armazenamento.
- **Importar de um PS3 ou PS4**: para um console desbloqueado (jailbreak) na sua rede de casa, quando você não consegue entrar na PSN. Digite o endereço IP do console, clique em **Procurar contas**, escolha uma e depois **Importar troféus**. Os arquivos de troféus são lidos por FTP e nada é escrito no console. A porta FTP é 21 no PS3 e 2121 no PS4, a menos que você a tenha mudado.

Um cartão mostra um pequeno selo com o que a conta informou ao AW Next: comprado nessa loja, compartilhado pela Família Steam ou não está mais na sua biblioteca.

## Saves compatíveis com a Steam {#steam-compatible-saves}

O AW Next lê os arquivos que os emuladores da Steam escrevem: **Goldberg** e **GBE Fork** (que o AW Next também sabe instalar e reparar), **GreenLuma**, **LumaPlay**, **SmartSteamEmu**, **CreamAPI**, os emuladores de **Nemirtingas** e versões da cena como **CODEX**, **RUNE** e **CPY**. Se um jogo salva em um lugar incomum, adicione a pasta dele em **Configurações > Pastas**.

<div align="center">
<picture><source srcset="../assets/shot/folders-panel-800.webp 800w, ../assets/shot/folders-panel-1280.webp 1280w, ../assets/shot/folders-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/folders-panel.png" width="720" height="528" alt="Configurações - Pastas" loading="lazy" decoding="async"></picture><br>
<sub>As pastas que o AW Next verifica sozinho e as que você adiciona: os saves de um jogo ou uma biblioteca inteira</sub>
</div>

Uma cópia portátil de CODEX, RUNE ou CPY guarda os saves dentro da pasta do jogo: adicione essa pasta e o jogo aparece, mesmo antes da primeira conquista (ele aparece com 0%). Você também pode adicionar uma biblioteca de jogos inteira.

Quando uma pasta não pode ser usada, o AW Next diz por quê: ela não tem nenhum arquivo de conquistas legível, nada relacionado a conquistas, ou uma versão do **app EA**, cujas conquistas ficam na conta EA e chegam pela fonte EA.

Cinco casos têm tratamento próprio:

- **Goldberg SocialClub**: a variante da Rockstar, com seu próprio interruptor. Também lista o GTA IV Complete Edition da Razor1911, que não registra conquistas; o Game Health oferece passá-lo para o GBE Fork.
- **Red Dead Redemption 1 e 2**: uma cópia offline não registra conquistas, nem com um emulador Steam. Um mod as grava onde o AW Next as lê. No [Red Dead Redemption 2](https://www.nexusmods.com/reddeadredemption2/mods/6054), carregue o seu save e aperte F5 no jogo: ele também traz de volta o que você já tinha feito. O do [Red Dead Redemption](https://www.nexusmods.com/reddeadredemption/mods/555) funciona sozinho, mas só conta as conquistas obtidas depois de instalado, e nós não o testamos.
- **anadius (EA)**: as conquistas do emulador de EA do anadius são lidas sem configurar nada e associadas às conquistas Steam do jogo. Um jogo que não é mais vendido na Steam não é encontrado.
- **RUNE Ubisoft Connect**: é encontrado sem adicionar pastas e segue o interruptor **RUNE (Uplay R2)**.
- **Uplay R2**: jogos da Ubisoft que usam o loader Goldberg Uplay. As ferramentas deles ficam em **Configurações > Ubisoft / Uplay R1/R2**; veja [Configuração do Uplay R2](uplay-r2.md).

Se um desses jogos não mostra conquistas, o painel **Game Health** dele diz qual peça falta. Veja [Game Health](game-health.md) e [Configuração do Goldberg / GBE](emulator-setup.md).

## Emuladores de console {#console-emulators}

Esses interruptores ficam em **Configurações > Consoles e ports**, em **Emuladores**. Cada linha diz quantos jogos encontrou.

<div align="center">
<picture><source srcset="../assets/shot/consoles-ports-panel-800.webp 800w, ../assets/shot/consoles-ports-panel-1280.webp 1280w, ../assets/shot/consoles-ports-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/consoles-ports-panel.png" width="720" height="528" alt="Configurações, Consoles e ports: as chaves do RPCS3, shadPS4, KytyPS5 e Xenia, cada uma com quantos jogos encontrou" loading="lazy" decoding="async"></picture><br>
<sub>Ligue os emuladores que você usa; cada linha conta os jogos que encontrou</sub>
</div>

| Emulador | Console | Arquivo de troféus / conquistas |
|---|---|---|
| **RPCS3** | PlayStation 3 | `TROPUSR.DAT` ao lado da lista de troféus |
| **ShadPS4** | PlayStation 4 | `TROP*.XML` na pasta `game_data` dele |
| **KytyPS5** | PlayStation 5 | `_Trophies` ao lado do emulador |
| **Xenia** | Xbox 360 | Os arquivos `.gpd` do perfil |

As conquistas são anunciadas na hora. O AW Next segue as configurações de cada emulador quando ele muda os dados de lugar (um disco do RPCS3 remapeado, o `storage_root` do Xenia, as pastas de jogos do launcher do KytyPS5), então uma pasta de dados movida também pode ser adicionada direto em **Configurações > Pastas**. No KytyPS5, só conta o usuário com que o jogo roda.

Enquanto o RPCS3 está aberto, o atalho do [overlay](overlay.md) abre o jogo em execução.

## RetroAchievements {#retroachievements}

Os jogos de um emulador ligado ao RetroAchievements vêm da sua conta. Ative o interruptor **RetroAchievements** em **Configurações > Consoles e ports** e depois digite seu nome de usuário e a **Chave Web API** de retroachievements.org/settings em **Configurações > Contas**.

<div align="center">
<picture><source srcset="../assets/shot/retroachievements-panel-800.webp 800w, ../assets/shot/retroachievements-panel-1280.webp 1280w, ../assets/shot/retroachievements-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/retroachievements-panel.png" width="720" height="528" alt="Configurações, Fontes: o interruptor RetroAchievements acima dos cartões de conta" loading="lazy" decoding="async"></picture><br>
<sub>O cartão da conta RetroAchievements</sub>
</div>

Cada jogo que você jogou chega sozinho, com datas de desbloqueio, pontos e raridade. As conquistas novas aparecem em segundos enquanto um emulador como RetroArch, DuckStation, PCSX2, PPSSPP ou Dolphin está aberto, ou enquanto o jogo roda pelo executável que você definiu para ele no AW Next (uma recompilação ou um port para PC com RetroAchievements embutido), e em poucos minutos fora isso.

Deixe o RetroAchievements ligado no emulador, porque é ele que envia suas conquistas. Para ver só o popup do AW Next, esconda o do emulador: no RetroArch, **Settings > Achievements > Visibility > Unlock Notifications**. O RetroBat reescreve `retroarch.cfg` a cada abertura, então feche o RetroBat e adicione esta linha a `RetroBat\emulationstation\.emulationstation\es_settings.cfg`:

```xml
<string name="global.retroarch.cheevos_visibility_unlock" value="false" />
```

Use `cheevos_visibility_mastery` do mesmo jeito para o popup de maestria.

## Ports recompilados e outras fontes {#recompiled-ports-and-other-sources}

A maioria é encontrada pela **Busca inteligente** nas suas bibliotecas de jogos, muitas vezes antes da primeira conquista. Se não for, adicione a pasta em **Configurações > Pastas**.

| Fonte | Interruptor | O que cobre |
|---|---|---|
| **Jogos de Xbox 360 recompilados para PC** | **Xbox 360 Recomp** | Ports do ReXGlue e do XEXRecomp e parecidos, como Sonic Unleashed, Blue Dragon, Lost Odyssey, Fable II, Forza Motorsport 4 ou Saints Row (mais de oitenta são reconhecidos). A lista vem dos arquivos do jogo, a raridade do Exophase. Os jogos do XEXRecomp escrevem as conquistas em uma pasta `hdd` ao lado do jogo: a **Busca inteligente** os encontra, ou adicione a pasta do jogo em **Configurações > Pastas**. |
| **Perfil de console Xbox 360** | **Xenia** | O perfil de um Xbox 360 modificado (RGH ou JTAG) rodando o Aurora. Em **Configurações > Consoles e ports > Importar de um Xbox 360**, ligue o servidor FTP do Aurora, digite o endereço IP do console, clique em **Procurar perfis** e depois em **Importar conquistas** (o login FTP padrão do Aurora é xboxftp / xboxftp). O perfil é copiado para a pasta do AW Next e nada é gravado no console. Importe de novo depois de jogar para ter as conquistas novas. Um perfil copiado à mão também funciona: o arquivo com o id do perfil como nome em `Hdd1:\Content\<profile id>\FFFE07D1\00010000\`, cuja pasta você adiciona em **Configurações > Pastas**. |
| **Nintendo Switch modificado** | **TrophyNX / Greeny** | Os jogos que o [TrophyNX](https://github.com/Imp3r1us/TrophyNX) ou o [Greeny](https://github.com/JhondyDario/Greeny) acompanham no console. Adicione o cartão SD, ou uma cópia da pasta `switch/TrophyNX` ou `config/greeny`, em **Configurações > Pastas**, ou copie pela sua rede local com **Configurações > Consoles e ports > Importar de um Nintendo Switch**. Nada é gravado no cartão nem no console. Um jogo acompanhado pelos dois aparece como dois cartões. |
| **Jogos de PS4 portados para PC** | **PS4 Recomp** | Bloodborne, a coleção Uncharted, God of War III Remastered, MediEvil, Ratchet & Clank (ReCasted), Crash Team Racing Nitro-Fueled e muitos outros, incluindo ports instalados pelo Quiver Launcher. A lista de troféus vem do dump do jogo original indicado pelo port. |
| **Jogos de PS3 portados para PC** | **PS3 Recomp** | Ports do ps3recomp e do RACiT, e ports do RecompLauncher como Vajra (*Asura's Wrath*), e ports que guardam os troféus em `userdata/trophies`, como God of War Collection PC (um card por jogo). A lista de troféus vem da sua própria cópia do jogo (pasta `PS3_GAME` ou `.iso` descriptografada). |
| **Jogos de PS5 portados para PC** | **PS5 Recomp** | Ports do AnyPS5 e do AnyKyty como Astro's Playroom (PlayroomNative) e Astro Bot (AstroHybrid). Eles escrevem as conquistas em uma pasta `_trophy` ao lado da pasta `app0` do jogo, e a lista de troféus vem do próprio jogo. A **Busca inteligente** encontra esses ports, ou adicione a pasta do port em **Configurações > Pastas**. Demon's Souls PC não registra troféus por enquanto, então não aparece. |
| **Dead Space 2 MarkerPatch, Alice: Madness Returns MadnessPatch** | **Correções e ports de jogos**, **MadnessPatch** | Uma cópia da Steam com o mod é encontrada sozinha. Nada é lido enquanto o `AchievementSupport` do mod estiver desligado. |
| **Ports para PC** | **PC Ports** | *Link's Awakening DX HD* (LADXHD Updated) e ports recompilados como *Twilight Princess* (Dusklight), *Super Mario 64* (Ghostship), *Diddy Kong Racing* (DKR-R), *Super Mario Bros. Remastered*, *Super Mario Sunshine* (SMS Launcher), *inFAMOUS Second Son* (ISS-Port), *inFAMOUS First Light* (IFL-Port), *Shadow of the Colossus* (SOTC-Port), *The Last Guardian* (TLG-Port), *Demon's Souls* (Regaliant), *Super Mario All-Stars*, *Road Rash 64 Recompiled*, *F-Zero X* (G-Diffuser) e *Pikmin* 1 e 2 (Open Nectar), *Breath of the Wild* (Savage Wind), *Super Mario Galaxy* 1 e 2 (SuperNova e Nebula). Ghostship, Super Mario All-Stars, G-Diffuser e Open Nectar salvam ao lado do jogo: adicione a pasta deles ou deixe a Busca inteligente encontrá-los. Os jogos de Switch recompilados para PC, como *Tears of the Kingdom* e *Super Mario Odyssey*, mostram a lista de conquistas do [TrophyNX](https://github.com/Imp3r1us/TrophyNX), lida do save. Se um port também tiver conquistas próprias, clique com o botão direito no jogo e escolha quais mostrar em **Configurações do jogo > Lista de conquistas**. |
| **Games for Windows LIVE** | **XLiveLessNess** (em Fonte) | Instalações do XLiveLessNess, DLCs incluídos. |
| **FINAL FANTASY VII (2013)** | nenhum | Encontrado sozinho em Documents. |
| **Lembrar conquistas vistas** | **Memória da biblioteca** | Mantém um jogo na lista depois que o save dele some, com as conquistas que o AW Next viu. |
| **Jogos adicionados à mão** | nenhum | Um jogo adicionado por título e executável. Veja [Ferramentas avançadas](advanced.md#add-a-game-manually). |

## Listas de um programa complementar {#lists-from-a-companion-program}

Para autores de ferramentas que acompanham um jogo que o AW Next não sabe ler. Grave os desbloqueios como o RUNE faz, em uma pasta com um número seu, por exemplo `C:\Users\Public\Documents\Steam\RUNE\1201707`, e coloque a lista de conquistas ao lado, em `aw-achievements.json`. O AW Next mostra o jogo e anuncia os desbloqueios.

`aw-achievements.json` e depois `achievements.ini`:

```json
{
  "name": "My Game",
  "appid": "1201707",
  "img": { "header": "https://example.com/header.jpg", "background": "", "portrait": "", "icon": "art/icon.png" },
  "achievement": {
    "list": [
      { "name": "first_steps", "displayName": "First steps", "description": "Leave the cave", "hidden": 0, "icon": "art/first.png", "type": "B" }
    ]
  }
}
```

```ini
[first_steps]
Achieved=1
UnlockTime=1766300000
```

`name`, `appid` (o mesmo número da pasta) e pelo menos uma conquista são obrigatórios. Cada `name` da lista corresponde a uma seção de `achievements.ini`. `type` é opcional: P, G, S ou B para platina, ouro, prata ou bronze. As imagens são endereços da web ou arquivos dessa pasta. O AW Next nunca altera a lista nem procura o número na Steam.

## Metadados da Steam sem chave de API {#steam-metadata-without-an-api-key}

O AW Next não precisa de chave da Steam Web API nem de conta Steam para as listas de conquistas. Elas vêm de fontes públicas (primeiro o endpoint público da Steam, depois a página da Steam Community, depois o SteamHunters), no seu idioma, e ficam guardadas em `%APPDATA%\Achievement Watcher Next\steam_cache\schema`, então os jogos já vistos funcionam offline.

Uma conquista retirada pelo desenvolvedor só conta se você a conseguiu, como na Steam. Conquistas de DLC mostram o nome do DLC embaixo do título.

Uma atualização de jogo pode acrescentar conquistas sem avisar, então uma lista guardada se verifica de novo a cada 3 dias. Para verificar na hora, use **Configurações > Avançado > Reverificar listas de conquistas**. **Atualizações automáticas de dados de conquistas**, no mesmo lugar, desliga a verificação automática; o botão continua funcionando.

## Fontes que você não vê {#sources-you-do-not-see}

No modo **Simples**, **Configurações > Fonte** esconde algumas linhas pouco usadas (GreenLuma, LumaPlay, os emuladores de Nemirtingas, Goldberg SocialClub) enquanto nenhum jogo da sua biblioteca vier delas. Elas voltam assim que fazem falta, e o **Avançado** sempre mostra todas.

---

*Configuração por fonte: [Goldberg / GBE](emulator-setup.md) · [Uplay R2](uplay-r2.md) · [Game Health](game-health.md)*

<div align="center">

[← Documentação](README.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
