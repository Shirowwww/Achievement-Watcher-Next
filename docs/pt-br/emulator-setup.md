---
title: "Configuração de conquistas do Goldberg e do GBE Fork"
description: "Diagnostique ou repare um jogo Steam emulado com Goldberg ou GBE Fork, com um backup e uma confirmação antes de cada gravação."
---

# Configuração de conquistas com Goldberg e GBE Fork

Goldberg e GBE Fork são emuladores da Steam: eles substituem a Steam e gravam cada conquista em um arquivo de save. O AW Next lê esses saves e mostra o popup sobre o jogo. Ele também sabe verificar e reparar a configuração do emulador de um jogo quando falta alguma coisa.

## Como recebo notificações de conquistas com Goldberg ou GBE Fork? {#how-do-i-get-achievement-notifications-with-goldberg-or-gbe-fork}

1. Adicione o jogo ou a biblioteca dele em **Configurações → Pastas**, ou rode a **Busca inteligente**.
2. Se o jogo ficar em 0%, clique com o botão direito e escolha **Diagnosticar emulador**, ou abra o painel [Game Health](game-health.md) dele.
3. Leia o relatório e use **Aplicar correção de emulador…** se ele sugerir um reparo.
4. Abra o jogo, desbloqueie uma conquista e atualize o AW Next se precisar.

Nada é gravado na pasta de um jogo antes de você pedir um reparo.

> [!WARNING]
> As ferramentas de reparo mudam arquivos na pasta do jogo. Use-as só com jogos que você possui, e mantenha seu próprio backup se um jogo for importante para você.

## O esquema e o save são arquivos diferentes {#schema-and-save-files-are-different}

Dois arquivos diferentes se chamam `achievements.json`:

| | Arquivo de esquema | Arquivo de save |
|---|---|---|
| Onde | `<game>\steam_settings\achievements.json` | `%APPDATA%\GSE Saves\<appid>\achievements.json` (ou `Goldberg SteamEmu Saves`) |
| Contém | Nomes, descrições e ícones das conquistas | Quais conquistas você desbloqueou |
| Se faltar | O AW Next pode pegar a lista em outro lugar | O jogo mostra 0% até a primeira conquista |

Um arquivo de esquema sozinho não quer dizer que algo foi desbloqueado, e um save sem conquistas é um 0% normal. Se o emulador salva em outro lugar (`local_save_path`), o AW Next acompanha.

## Ferramentas de reparo {#repair-tools}

Clique com o botão direito em um jogo e depois em **Emulador e ferramentas**.

<div align="center">
<picture><source srcset="../assets/shot/emulator-tools-800.webp 800w, ../assets/shot/emulator-tools.webp 1049w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/emulator-tools.png" width="560" height="336" alt="Menu de contexto Emulador e ferramentas" loading="lazy" decoding="async"></picture><br>
<sub>Botão direito em um jogo → Emulador e ferramentas</sub>
</div>

- **Diagnosticar emulador** informa o emulador, o AppID, quantas conquistas há no esquema e no save, e tudo o que falta ou não bate. Não muda nada.
- **Aplicar correção de emulador…** instala o arquivo certo do GBE Fork (`steam_api.dll` ou `steam_api64.dll`), monta a lista de conquistas com os ícones e grava `steam_appid.txt` e os arquivos de configuração do GBE se faltarem. Antes é feito backup de cada arquivo substituído. Se alguma etapa falhar, tudo volta como estava.
- **Remover DRM do Steam (Steamless)** tira o SteamStub do executável do jogo quando o emulador não consegue carregar de outro jeito. O original fica guardado como `*.steamstub.bak`. Não serve para jogos sem SteamStub.
- **Fazer backup do GBE/Goldberg** e **Restaurar o último backup do GBE/Goldberg** salvam e trazem de volta os arquivos atuais do emulador.
- **Procurar uma correção da comunidade (CrakFiles)…** procura uma correção no CrakFiles. O AW Next não usa o CrakFiles de nenhuma outra forma, a menos que você ative **Aplicar automaticamente uma correção da comunidade (CrakFiles)**.

Jogos da Unreal Engine, cujos arquivos da Steam ficam em `Engine\Binaries\ThirdParty\Steamworks`, são reparados do mesmo jeito.

### Configurações da correção {#settings-for-the-fix}

**Configurações → Steam / GBE Fork** (modo Avançado) reúne as opções. Todas vêm desligadas.

<div align="center">
<picture><source srcset="../assets/shot/steam-gbe-panel-800.webp 800w, ../assets/shot/steam-gbe-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/steam-gbe-panel.png" width="720" height="529" alt="Configurações - Steam / GBE Fork"></picture><br>
<sub>O reparo automático, os interruptores de DLC e identidade e a remoção do SteamStub</sub>
</div>

| Configuração | O que faz |
|---|---|
| **Corrigir automaticamente os jogos recém-detectados** | Repara os jogos novos durante uma verificação. Desligada, uma verificação não grava nada nas pastas dos jogos. |
| **Gerenciar propriedade das DLCs** | Faz o emulador declarar todas as DLCs como suas (`configs.app.ini`). |
| **Gravar nome da conta e idioma** | Grava o nome da sua conta e o seu idioma (`configs.user.ini`). |
| **Remover automaticamente o DRM SteamStub** | Deixa a correção rodar o Steamless sozinha. Desligada, a correção manual pergunta antes, e a automática deixa um jogo protegido como está. |

Nenhuma delas afeta as conquistas. Um jogo que já tem um nome de conta próprio o mantém, a menos que você aceite substituí-lo.

O cartão **Identidade do emulador** define o **Nome da conta** e o **Steam ID** a gravar (vazio mantém o nome do seu perfil e o ID próprio de cada jogo), e uma **Pasta de saves** para cada jogo corrigido a partir dali (vazio mantém `%APPDATA%\GSE Saves`).

**DLL do emulador** deixa você usar o seu próprio `steam_api.dll` ou `steam_api64.dll` no lugar do GBE Fork baixado. O AW Next verifica se é mesmo um arquivo de emulador da Steam do tipo certo, e o ignora se não for. **Usar a versão oficial** volta para o download.

Para desfazer o que esses interruptores gravaram, clique com o botão direito no jogo e escolha **Remover a configuração de emulador do AW Next**. Ele mostra antes o que vai remover, e mantém cada valor definido por você ou pelo repack.

## Definir AppID manualmente {#set-appid-manually}

Se um jogo foi associado ao jogo Steam errado, clique com o botão direito e escolha **Definir o AppID manualmente…**. O AppID é gravado em `steam_appid.txt` e lembrado para aquela pasta, então os próximos reparos o usam. **Limpar o AppID manual**, no mesmo menu, o remove.

## Problemas comuns {#common-problems}

**O jogo não aparece.** Abra o jogo uma vez para o emulador criar o save, ou adicione a pasta que contém o jogo (não um disco inteiro). Depois rode **Gerar configurações** em **Configurações → Pastas**.

**Todas as conquistas continuam bloqueadas.** Verifique nesta ordem:

1. Nada foi desbloqueado ainda: um save vazio é normal.
2. O esquema não bate com o save: rode **Diagnosticar emulador** e depois repare.
3. O emulador salva em outro lugar: adicione essa pasta.
4. O AppID está errado: use **Definir o AppID manualmente…** e repare de novo.

**Faltam descrições ou ícones.** Rode **Aplicar correção de emulador…** de novo. O AW Next não consegue mostrar descrições que nenhuma fonte tem.

**O AW Next vê a conquista, mas o jogo não mostra o próprio popup.** O esquema do jogo está incompleto: verifique se `steam_settings\achievements.json` usa os mesmos nomes do arquivo de save.

Alguns jogos não usam conquistas da Steam de jeito nenhum, mesmo vendidos na Steam, e não podem ser acompanhados assim. Formatos de arquivo e regras de detecção estão na [referência técnica do Goldberg/GBE](../goldberg-gbe.md).

---

**Próximo:** [Configuração do Uplay, R1 e R2](uplay-r2.md), o mesmo para jogos da Ubisoft que não carregam `steam_api.dll`.

<div align="center">

[← Documentação](README.md) · [Referência técnica](../goldberg-gbe.md) · [Página do projeto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
