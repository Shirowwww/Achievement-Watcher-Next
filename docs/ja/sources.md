---
title: "対応ソース"
description: "Achievement Watcher Next が読み取るゲームのソース(Steam、GOG、Epic、Ubisoft、EA、Xbox PC、エミュレーター、RetroAchievements)と、それぞれに必要なもの。"
---

# 対応ソース

**ソース** は AW Next が実績を読む場所です: ランチャー、Steam エミュレーターのセーブファイル、コンソールエミュレーター、PC 移植版。それぞれにスイッチがあります。

- **設定 > ソース**: 公式プラットフォーム、Steam 互換セーブ、ライブラリの記憶。
- **設定 > コンソールとポート**: コンソールエミュレーター、RetroAchievements、再コンパイル移植版、ゲーム修正と PC 移植版。
- **設定 > アカウント**: すべての任意のサインイン ([接続済みアカウント](#connected-accounts)を参照)。

Steam Web API キーもアカウントも不要です。ソースをオンにしたら、ライブラリを更新してください。

<div align="center">
<picture><source srcset="../assets/shot/sources-panel-800.webp 800w, ../assets/shot/sources-panel-1280.webp 1280w, ../assets/shot/sources-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/sources-panel.png" width="720" height="528" alt="設定 - ゲームのソース"></picture><br>
<sub>ソースごとにスイッチがあり、盾のマークが公式プラットフォームを示します</sub>
</div>

## 公式プラットフォームのライブラリ {#official-platform-libraries}

ランチャー自身のデータを読み、**設定 > ソース** で盾のマークが付きます。各行にはアカウントが接続済みかどうかも表示され、**設定 > アカウント** へのリンクがあります。

| ソース | AW Next が読むもの | 必要なもの |
|---|---|---|
| **Steam** | この PC の Steam のファイルにあるゲームと実績 | Steam のインストール |
| **GOG Galaxy** | Galaxy のローカルデータ、古い GOG セーブ、UniverseLAN | GOG Galaxy のインストール、または UniverseLAN を使うゲーム |
| **Ubisoft Connect** | Ubisoft Connect のローカルデータと古い Uplay セーブ。アカウントがあれば Ubisoft のゲーム | Ubisoft Connect のインストール、またはアカウント |
| **Epic Games** | インストール済みのゲーム。アカウントがあればライブラリ全体と実績 | Epic Games ランチャー、またはアカウント |
| **Xbox PC** | インストール済みの Game Pass と Microsoft Store のゲーム。アカウントがあればライブラリと実績 | Xbox アプリ、またはアカウント |
| **EA Desktop** | EA アプリから起動したゲーム (ローカルのログから)。アカウントがあれば EA のゲーム | EA アプリ、またはアカウント |
| **Rockstar Games Launcher** | ランチャーがインストールしたゲーム。アカウントがあれば、解除した実績と、この PC でプレイしてアンインストールしたゲーム | ランチャー。実績にはアカウント |

**Steam**、**Epic Games**、**Xbox PC** は **なし**、**インストール済み** (この PC のゲーム)、**所有** (アカウントが持つすべて。アカウントが必要) から選べます。**GOG Galaxy** は **なし**、**インストール済み**、**プレイ済み** から選べ、プレイ済みはアンインストールしたゲームも残します。

> [!NOTE]
> Steam の実績はこの PC の Steam のファイルから読むので、非公開プロフィールでもここで遊んだゲームはすべて動作し、Steam が実績を記録するとすぐにタイルが更新されます。LuaTools や SteamTools で追加したゲームは、**Steam** を **なし** にしていても読み込まれます。これらのゲームでも AW Next のポップアップを出したい場合は、通知の **Steam クライアントのゲーム** をオンにします ([通知](notifications.md#games-steam-runs)を参照)。

> [!NOTE]
> アカウントがない場合、**EA Desktop** は EA アプリから初めて起動した後にゲームを表示し、**Rockstar Games Launcher** のゲームはすべての実績が未解除のまま表示されます。

### 接続済みアカウント {#connected-accounts}

**設定 > アカウント** にすべてのサインインがまとまっています。どれも任意で、それぞれこの PC だけでは見えないものを追加し、セッションはこの PC に暗号化して保存されます。接続したライブラリは起動のたびと 6 時間ごとに自動でアカウントに追従し、**今すぐ更新** ですぐに取得できます。

| アカウント | 接続で追加されるもの |
|---|---|
| **Steam** | Steam ソースが **所有** のとき: **所有しているゲームを追加** と **Steam ファミリーで共有されているゲームを追加** (最初のスキャンがかなり長くなるため既定ではオフ)。前者は、実績を解除したことがあり今は持っていないゲームも戻します。この PC に読めるものがないゲームは Steam プロフィールから読みます。プロフィールのゲームの詳細を公開にする必要があります。**Steam ライブラリにもうないゲームを隠す** は残りを取り除きます。サインインは Valve 自身のページで行います。 |
| **Epic Games** | 解除した実績、**所有** ならライブラリ全体。インストール済みゲームの名前、説明、レア度はアカウントなしでも動作します。 |
| **Xbox PC** | Xbox Network からの実績とレア度、**所有** ならほかの場所でだけ遊んだゲーム。 |
| **PlayStation** | PlayStation のゲームとトロフィー、各トロフィーの Sony 公式の取得率。サインインは数週間続き、自動で更新されます。持っていないゲームを名前で追加することもできます。PlayStation でも発売された別ストアのゲームは本物のプラチナを表示します ([トロフィーモード](notifications.md#trophy-mode)を参照)。 |
| **EA** | アカウントにある EA ゲームの実績。EA アプリがこの PC に記録しないものも含みます。 |
| **Ubisoft** | Ubisoft アカウントが所有するゲーム。この PC にインストール済みかどうかを問わず、実績と解除日を表示します。Ubisoft Connect がこの PC に記録した内容が引き続き優先されます。AW Next は Ubisoft 自身のサインインページを開き、パスワードを見ることはありません。そこで **Remember me** にチェックを入れないと、サインインは約 3 時間しか続きません。ライブラリは、取得から 6 時間たつとスキャン時に再取得されます。 |
| **Rockstar Games** | Rockstar Games Launcher がインストールしたゲームで、どの実績をいつ解除したか。`Documents\Rockstar Games\Social Club\Titles` にリストがないゲームはすべて未解除のままです。 |
| **RetroAchievements** | エミュレーターのゲーム。[RetroAchievements](#retroachievements)を参照してください。 |

同じタブにはさらに 3 つのカードがあります。

- **メイン Steam アカウント**: この PC に複数の Steam アカウントがある場合、一つのアカウントの実績だけを表示します。
- **Steam ライブラリ**: この PC の各 Steam ライブラリフォルダー。保管用のドライブなど、オフにするとそのゲームを除外します。
- **PS3 または PS4 からインポート**: PSN にサインインできないとき、自宅ネットワーク上の脱獄済み本体向けです。本体の IP アドレスを入力し、**アカウントを検索** を押して一つ選び、**トロフィーをインポート** を押します。トロフィーファイルは FTP で読み、本体には何も書き込みません。FTP ポートは変更していなければ PS3 が 21、PS4 が 2121 です。

タイルには、アカウントから分かったことを示す小さなバッジが付きます: そのストアで購入、Steam ファミリーで共有、ライブラリにもうない。

## Steam 互換セーブ {#steam-compatible-saves}

AW Next は Steam エミュレーターが書くファイルを読みます: **Goldberg** と **GBE Fork** (AW Next はインストールと修復もできます)、**GreenLuma**、**LumaPlay**、**SmartSteamEmu**、**CreamAPI**、**Nemirtingas** のエミュレーター、**CODEX**、**RUNE**、**CPY** などのシーンリリース。ゲームが変わった場所にセーブする場合は、そのフォルダーを **設定 > フォルダー** に追加します。

<div align="center">
<picture><source srcset="../assets/shot/folders-panel-800.webp 800w, ../assets/shot/folders-panel-1280.webp 1280w, ../assets/shot/folders-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/folders-panel.png" width="720" height="528" alt="設定 - フォルダー" loading="lazy" decoding="async"></picture><br>
<sub>AW Next が自動で確認するフォルダーと、あなたが追加するフォルダー (一つのゲームのセーブ、またはライブラリ全体)</sub>
</div>

ポータブルの CODEX、RUNE、CPY のコピーはゲームフォルダーの中にセーブを置きます。そのフォルダーを追加すれば、最初の実績の前でも見つかります (0% で表示されます)。ゲームライブラリ全体を追加することもできます。

フォルダーを使えないとき、AW Next は理由を示します: 読める実績ファイルがない、実績に関係するものがない、または **EA アプリ** のリリースである (実績は EA アカウントにあり、EA ソースから入ります)。

5 つのケースは個別に扱います。

- **Goldberg SocialClub**: Rockstar 向けの変種で、専用のスイッチがあります。Razor1911 の GTA IV Complete Edition も一覧に出ますが、実績を記録しません。Game Health が GBE Fork への切り替えを提案します。
- **Red Dead Redemption 1 と 2**: オフライン版は、Steam エミュレーターを使っても実績を記録しません。MOD を使うと、AW Next が読み取れる場所に実績が書き込まれます。[Red Dead Redemption 2](https://www.nexusmods.com/reddeadredemption2/mods/6054) では、セーブデータを読み込んでゲーム内で F5 を押してください。それまでに達成した分も戻ります。[Red Dead Redemption](https://www.nexusmods.com/reddeadredemption/mods/555) 用の MOD は自動で動作しますが、インストール後に獲得した実績しか数えません。また、こちらでは動作を確認していません。
- **anadius (EA)**: anadius の EA エミュレーターの実績は設定なしで読まれ、ゲームの Steam 実績と照合されます。Steam で販売終了したゲームは見つかりません。
- **RUNE Ubisoft Connect**: フォルダーを追加しなくても見つかり、**RUNE (Uplay R2)** のスイッチに従います。
- **Uplay R2**: Goldberg Uplay ローダーを使う Ubisoft ゲーム。ツールは **設定 > Ubisoft / Uplay R1/R2** にあります。[Uplay R2 の設定](uplay-r2.md)を参照してください。

これらのゲームに実績が表示されない場合は、その **Game Health** パネルが足りない部分を示します。[Game Health](game-health.md) と [Goldberg / GBE の設定](emulator-setup.md)を参照してください。

## コンソールエミュレーター {#console-emulators}

これらのスイッチは **設定 > コンソールとポート** の **エミュレーター** にあります。各行に見つかったゲームの数が表示されます。

<div align="center">
<picture><source srcset="../assets/shot/consoles-ports-panel-800.webp 800w, ../assets/shot/consoles-ports-panel-1280.webp 1280w, ../assets/shot/consoles-ports-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/consoles-ports-panel.png" width="720" height="528" alt="設定、コンソールとポート: RPCS3、shadPS4、KytyPS5、Xenia のスイッチと、それぞれが見つけたゲームの数" loading="lazy" decoding="async"></picture><br>
<sub>使うエミュレーターをオンにします。各行に見つかったゲームの数が表示されます</sub>
</div>

| エミュレーター | コンソール | トロフィー / 実績ファイル |
|---|---|---|
| **RPCS3** | PlayStation 3 | トロフィーリストの隣の `TROPUSR.DAT` |
| **ShadPS4** | PlayStation 4 | `game_data` フォルダーの `TROP*.XML` |
| **KytyPS5** | PlayStation 5 | エミュレーターの隣の `_Trophies` |
| **Xenia** | Xbox 360 | プロフィールの `.gpd` ファイル |

実績はリアルタイムで通知されます。エミュレーターがデータを移動した場合 (RPCS3 の再割り当てしたディスク、Xenia の `storage_root`、KytyPS5 ランチャーのゲームフォルダー)、AW Next はその設定に従うので、移動したデータフォルダーを **設定 > フォルダー** に直接追加することもできます。KytyPS5 では、ゲームを実行しているユーザーだけが数えられます。

RPCS3 の実行中は、[オーバーレイ](overlay.md)のショートカットで実行中のゲームが開きます。

## RetroAchievements {#retroachievements}

RetroAchievements に報告するエミュレーターで遊んだゲームはアカウントから取得します。**設定 > コンソールとポート** で **RetroAchievements** のスイッチをオンにし、**設定 > アカウント** でユーザー名と retroachievements.org/settings の **Web API キー** を入力します。

<div align="center">
<picture><source srcset="../assets/shot/retroachievements-panel-800.webp 800w, ../assets/shot/retroachievements-panel-1280.webp 1280w, ../assets/shot/retroachievements-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/retroachievements-panel.png" width="720" height="528" alt="設定、ソース: アカウントカードの上の RetroAchievements スイッチ" loading="lazy" decoding="async"></picture><br>
<sub>RetroAchievements のアカウントカード</sub>
</div>

遊んだゲームは解除日、ポイント、レア度と一緒に自動で入ります。RetroArch、DuckStation、PCSX2、PPSSPP、Dolphin などのエミュレーターの実行中、または AW Next で設定した実行ファイルからゲームが動いている間 (RetroAchievements を組み込んだ PC 向けリコンパイルや移植版) は新しい実績が数秒で、それ以外は数分以内に表示されます。

実績を送るのはエミュレーターなので、エミュレーターの RetroAchievements はオンのままにしてください。AW Next のポップアップだけを見たい場合は、エミュレーター側のポップアップを隠します。RetroArch では **Settings > Achievements > Visibility > Unlock Notifications** です。RetroBat は起動のたびに `retroarch.cfg` を書き換えるので、RetroBat を閉じてから `RetroBat\emulationstation\.emulationstation\es_settings.cfg` に次の行を追加します。

```xml
<string name="global.retroarch.cheevos_visibility_unlock" value="false" />
```

マスタリーのポップアップには同じように `cheevos_visibility_mastery` を使います。

## 再コンパイル移植版とそのほかのソース {#recompiled-ports-and-other-sources}

ほとんどは **スマート検索** がゲームライブラリから、多くの場合は最初の実績の前に見つけます。見つからない場合は、そのフォルダーを **設定 > フォルダー** に追加します。

| ソース | スイッチ | 対象 |
|---|---|---|
| **PC 向けに再コンパイルした Xbox 360 ゲーム** | **Xbox 360 Recomp** | ReXGlue や XEXRecomp などの移植版。Sonic Unleashed、Blue Dragon、Lost Odyssey、Fable II、Forza Motorsport 4、Saints Row など (80 以上を認識)。リストはゲームのファイルから、レア度は Exophase から取得します。XEXRecomp のゲームはゲームの隣の `hdd` フォルダーに実績を書きます。**スマート検索** が見つけます。見つからない場合はゲームのフォルダーを **設定 > フォルダー** に追加します。 |
| **Xbox 360 本体のプロフィール** | **Xenia** | Aurora を動かしている改造 Xbox 360 (RGH または JTAG) のプロフィール。**設定 > コンソールとポート > Xbox 360 からインポート** で、Aurora の FTP サーバーをオンにし、本体の IP アドレスを入力して **プロフィールを検索**、次に **実績をインポート** を押します (Aurora の既定の FTP ログインは xboxftp / xboxftp)。プロフィールは AW Next のフォルダーにコピーされ、本体には何も書き込みません。遊んだ後にもう一度インポートすると新しい実績が入ります。手動でコピーしたプロフィールも使えます: `Hdd1:\Content\<profile id>\FFFE07D1\00010000\` にあるプロフィール ID 名のファイルで、そのフォルダーを **設定 > フォルダー** に追加します。 |
| **改造した Nintendo Switch** | **TrophyNX / Greeny** | [TrophyNX](https://github.com/Imp3r1us/TrophyNX) または [Greeny](https://github.com/JhondyDario/Greeny) が本体で記録しているゲーム。**設定 > フォルダー** で SD カード、または `switch/TrophyNX` か `config/greeny` フォルダーのコピーを追加するか、**設定 > コンソールとポート > Nintendo Switch からインポート** で家庭内ネットワークからコピーします。カードにも本体にも何も書き込みません。両方で記録しているゲームは 2 枚のカードになります。 |
| **PC に移植した PS4 ゲーム** | **PS4 Recomp** | Bloodborne、Uncharted コレクション、God of War III Remastered、MediEvil、Ratchet & Clank (ReCasted)、Crash Team Racing Nitro-Fueled など多数。Quiver Launcher でインストールした移植版も含みます。トロフィーリストは移植版が指す元のゲームのダンプから取得します。 |
| **PC に移植した PS3 ゲーム** | **PS3 Recomp** | ps3recomp や RACiT の移植版、RecompLauncher の Vajra (*Asura's Wrath*)、トロフィーを `userdata/trophies` に保存する God of War Collection PC などの移植版 (ゲームごとに 1 枚のカード)。トロフィーリストは自分のゲームのコピー (`PS3_GAME` フォルダーまたは復号済みの `.iso`) から取得します。 |
| **PC に移植した PS5 ゲーム** | **PS5 Recomp** | Astro's Playroom (PlayroomNative) や Astro Bot (AstroHybrid) などの AnyPS5 と AnyKyty の移植版。ゲームの `app0` フォルダーの隣の `_trophy` フォルダーに実績を書き、トロフィーリストはゲーム自体から取得します。**スマート検索** がこれらの移植版を見つけます。見つからない場合は移植版のフォルダーを **設定 > フォルダー** に追加します。Demon's Souls PC は現在トロフィーを記録しないため、表示されません。 |
| **Dead Space 2 MarkerPatch、Alice: Madness Returns MadnessPatch** | **ゲーム修正と移植**、**MadnessPatch** | Mod を入れた Steam 版は自動で見つかります。Mod の `AchievementSupport` がオフの間は何も読みません。 |
| **PC 移植版** | **PC Ports** | *Link's Awakening DX HD* (LADXHD Updated) と、*Twilight Princess* (Dusklight)、*Super Mario 64* (Ghostship)、*Diddy Kong Racing* (DKR-R)、*Super Mario Bros. Remastered*、*Super Mario Sunshine* (SMS Launcher)、*inFAMOUS Second Son* (ISS-Port)、*inFAMOUS First Light* (IFL-Port)、*Shadow of the Colossus* (SOTC-Port)、*The Last Guardian* (TLG-Port)、*Demon's Souls* (Regaliant)、*Super Mario All-Stars*、*Road Rash 64 Recompiled*、*F-Zero X* (G-Diffuser)、*Pikmin* 1 と 2 (Open Nectar)、*Breath of the Wild* (Savage Wind)、*Super Mario Galaxy* 1・2 (SuperNova、Nebula) などの再コンパイル移植版。Ghostship、Super Mario All-Stars、G-Diffuser、Open Nectar はゲームの隣にセーブするので、フォルダーを追加するかスマート検索に探させてください。 *Tears of the Kingdom* や *Super Mario Odyssey* など、PC 向けに再コンパイルされた Switch ゲームは、セーブから読み取った [TrophyNX](https://github.com/Imp3r1us/TrophyNX) の実績リストを表示します。移植版に独自の実績もある場合は、ゲームを右クリックし、**ゲーム設定 > 実績リスト** で表示するほうを選べます。 |
| **Games for Windows LIVE** | **XLiveLessNess** (ソース内) | XLiveLessNess のインストール。DLC も含みます。 |
| **FINAL FANTASY VII (2013)** | なし | Documents から自動で見つかります。 |
| **確認した実績を記憶** | **ライブラリの記憶** | セーブがなくなった後もゲームを一覧に残し、AW Next が見た実績を保持します。 |
| **手動で追加したゲーム** | なし | タイトルと実行ファイルで追加したゲーム。[詳細ツール](advanced.md#add-a-game-manually)を参照してください。 |

## 連携プログラムの実績リスト {#lists-from-a-companion-program}

AW Next が読めないゲームを記録するツールの作者向けです。RUNE と同じ形式で、自分で決めた番号のフォルダー (例: `C:\Users\Public\Documents\Steam\RUNE\1201707`) に解除状況を書き込み、その横に実績リスト `aw-achievements.json` を置いてください。AW Next がゲームを表示し、解除を通知します。

`aw-achievements.json`、続いて `achievements.ini`:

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

`name`、`appid` (フォルダーと同じ番号)、1 つ以上の実績が必須です。リストの各 `name` は `achievements.ini` のセクション名に対応します。`type` は省略可能で、P、G、S、B がプラチナ、ゴールド、シルバー、ブロンズです。画像はウェブアドレスか、そのフォルダー内のファイルです。AW Next はリストを変更せず、番号を Steam で調べることもありません。

## API キーなしの Steam メタデータ {#steam-metadata-without-an-api-key}

実績リストに Steam Web API キーも Steam アカウントも不要です。公開ソース (まず Steam の公開エンドポイント、次に Steam コミュニティのページ、次に SteamHunters) からあなたの言語で取得し、`%APPDATA%\Achievement Watcher Next\steam_cache\schema` に保存するので、一度見たゲームはオフラインでも動作します。

開発者が廃止した実績は、Steam と同じく取得済みの場合だけ数えます。DLC の実績はタイトルの下に DLC 名を表示します。

ゲームのアップデートは予告なく実績を追加することがあるため、保存したリストは 3 日ごとに再確認されます。すぐに確認するには **設定 > 詳細 > 実績リストを再確認** を使います。同じ場所の **実績データの自動更新** で自動確認をオフにできます。ボタンはそのまま使えます。

## 表示されないソース {#sources-you-do-not-see}

**シンプル** モードでは、**設定 > ソース** はあまり使わない行 (GreenLuma、LumaPlay、Nemirtingas のエミュレーター、Goldberg SocialClub) を、ライブラリにそこから来たゲームがない間は隠します。必要になればすぐに戻り、**詳細** では常にすべて表示されます。

---

*ソース別の設定: [Goldberg / GBE](emulator-setup.md) · [Uplay R2](uplay-r2.md) · [Game Health](game-health.md)*

<div align="center">

[← ドキュメント](README.md) · [プロジェクトのページ](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
