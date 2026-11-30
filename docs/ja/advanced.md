---
title: "詳細ツール"
description: "設定の詳細にあるメンテナンスツール：キャッシュの消去、診断、プロファイルのバックアップ、手動の AppID、リセット。"
---

# 詳細ツール

これらのツールは **設定 → 詳細** か、ゲームの右クリックメニューにあります。詳細タブは **詳細** モードでのみ表示されます。
見当たらないときは設定の上部にある **インターフェース** を切り替えてください。元に戻しても何も失われません。

<div align="center">
<picture><source srcset="../assets/shot/advanced-panel-800.webp 800w, ../assets/shot/advanced-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/advanced-panel.png" width="720" height="529" alt="設定 - 詳細、セットアップとメンテナンス"></picture><br>
<sub>セットアップとメンテナンス。ほかのセクションはその下に折りたたまれています</sub>
</div>

## セットアップとメンテナンス {#setup-and-maintenance}

| ツール | 内容 |
|---|---|
| **検出されたすべてのゲームを修正** | フォルダーがわかっている対応ゲームすべてに、合う修復(Steam/GBE Fork または Ubisoft/Uplay R2)を実行します。設定済みのゲームも含みます。 |
| **キャッシュを消去** | 再ダウンロードできるファイルだけを削除します: 更新ファイル、実績リスト、アイコン、エミュレーター用ツール。設定、セーブ、バックアップには触れません。更新が何度も失敗するときにまず試してください。 |
| **実績リストを再確認** | ゲームの更新で追加された実績を探します。3 日ごとに自動で行われ、ボタンですぐに実行できます。 |
| **実績データの自動更新** | 既定でオン。`steam_cache` のファイルを自分で管理している場合だけオフにしてください。 |

ほかの設定はこのタブから移りました: **ハードウェアアクセラレーションを無効化** と **削除したゲーム** は **設定 → 一般** に、
**メイン Steam アカウント** は **設定 → アカウント** にあります。エミュレーターの修復には専用のタブ **Steam / GBE Fork** と
**Ubisoft / Uplay R1/R2** があります(詳細モード)。

## 診断 {#diagnostics}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="529" alt="設定 - 詳細、診断" loading="lazy" decoding="async"></picture><br>
<sub>バージョンと、ログとデータのフォルダーへのワンクリック</sub>
</div>

診断カードはアプリのバージョンを表示し、ログフォルダーやデータフォルダーを開きます。**ログをエクスポート (.zip)** はすべてのログを 1 つのファイルにまとめ、
ユーザー名やキー、トークン、パスワードを伏せます。バグ報告に添付してください。[トラブルシューティング](troubleshooting.md#open-logs-and-local-data)を参照してください。

## プロファイルのバックアップ {#profile-backup}

<div align="center">
<picture><source srcset="../assets/shot/profile-backup-panel-800.webp 800w, ../assets/shot/profile-backup-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/profile-backup-panel.png" width="720" height="529" alt="設定 - 詳細、プロファイルのバックアップ" loading="lazy" decoding="async"></picture><br>
<sub>設定 → 詳細 にあるプロファイルのエクスポートと復元</sub>
</div>

**プロファイルをエクスポート…** は、設定、ライブラリの選択、プリセット、テーマ、カバー、背景、GBE の復元ポイント、プレイ時間を 1 つの `.awbackup` ファイルに保存します。
再インストールや新しい PC に使えます。サインイン情報は保存されないので、あとで **設定 → アカウント** でサインインし直してください。
**プロファイルを復元…** はファイル全体を確認し、次回起動時に適用します。復元に失敗した場合はすべて元に戻ります。

## ゲームの実績をリセットする {#reset-a-games-achievements}

ゲームのページか右クリックメニューの **実績をリセット…** で、すべての実績をロック状態に戻し、もう一度遊べます。取り直すと新しい実績として通知されます。

<div align="center">
<picture><source srcset="../assets/shot/achievements-800.webp 800w, ../assets/shot/achievements.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/achievements.png" width="800" height="492" alt="実績をリセットがあるゲームのページ" loading="lazy" decoding="async"></picture><br>
<sub>リセットはゲームのページで達成数の横にあります</sub>
</div>

確認画面で先にファイルが一覧表示され、それぞれ `%APPDATA%\Achievement Watcher Next\backups\achievements\<appid>\<date>\` にバックアップされます。
バックアップできないファイルはそのまま残されます。進捗カウンター(`stats.ini`、`stats.bin` など)もリセットされます。

| ソース | リセット |
|---|---|
| Steam エミュレーター(Goldberg / GBE など、Goldberg SocialClub、Uplay R2) | 可能 |
| RPCS3、ShadPS4、KytyPS5、Xenia | 可能。トロフィーや実績のリスト自体は残ります |
| Steam、GOG Galaxy、Ubisoft Connect、EA、Epic、Xbox | **不可。** 解除はアカウント側に残り、消せるのはアカウントだけです。 |

同じメニューの **実績のバックアップを復元** でリセットを取り消せます。そのあとライブラリを更新してください。

## 実績を 1 つだけロックし直す {#re-lock-a-single-achievement}

解除済みの実績を右クリックして **この実績を再ロック** を選ぶと、それだけを取り直せます。リセットと同じく、先にファイルがバックアップされます。
先にゲームを閉じてください。エミュレーターはゲーム終了時に解除状態を書き戻すため変更が消えてしまうので、ゲームの実行中は AW Next が拒否します。

対応するのは Steam エミュレーターのテキストセーブ(Goldberg と GSE、CODEX、RUNE、OnlineFix、RLD!、3DM、ALI213、TENOKE、Hoodlum、RAZOR1911、CreamAPI)、
UniverseLAN、Nemirtingas、Uplay R1 と R2、GreenLuma、LumaPlay、そして RPCS3、ShadPS4、Xenia、KytyPS5、Xbox 360 の移植版、XLLN です。
SmartSteamEmu と SKIDROW のセーブには **実績をリセット…** を使ってください。

## ゲームを隠す、削除する、消去する {#hide-remove-or-clear-a-game}

| 項目 | 何が起きるか | 元に戻す方法 |
|---|---|---|
| **表示から隠す** | ライブラリの表示と統計から外れますが、追跡と通知は続きます。 | コレクションメニューで **非表示** を開き、ゲームを右クリックして **再表示する** を選びます。 |
| **AW Next から削除** | スキャンがそのゲームを飛ばします。ゲームではないツールやフォルダー向けです。 | **設定 → 一般 → 削除したゲーム**(いちばん下)。 |
| **このゲームのデータを消去…** | AW Next がそのゲームについて保持するすべてを消します: 実績のセーブ(先にバックアップ)、プレイ時間、キャッシュ、ゲームごとの設定、AW Next が書いたエミュレーター設定。 | 戻す必要はありません。次のスキャンで新しいゲームとして見つかります。 |

## ゲームの名前を変える {#renaming-a-game}

右クリックメニューの **ゲーム設定 → 名前を変更…** で、ゲームの表示名を変えます。通知やスクリーンショット、クリップのフォルダー名にも反映されます。
検索では元の名前でも見つかります。**元の名前に戻す** で元に戻ります。**ゲーム設定 → 次の名前で並べ替え…** は並び順だけを変えます(例: 「The Witcher 3」を W に)。

既定でオンの **設定 → 一般 → ゲーム名を自分の言語で表示** は、Steam のゲームを実績の言語でのタイトルで表示します。自分で付けた名前が常に優先されます。

## ゲームのプレイ時間を編集する {#editing-a-games-playtime}

右クリックメニューの **実績とプレイ時間 → プレイ時間を編集…** で、ゲームの合計プレイ時間を置き換えます。時間(`12.5`)か時間と分(`12h30` または `12:30`)を入力します。
以降のセッションはそこに加算されます。Steam で所有しているゲームは、Steam が示すプレイ時間より少なくなりません。

## 1 つのゲームだけ実績の言語を変える {#a-different-achievement-language-for-one-game}

右クリックメニューの **ゲーム設定 → 実績の言語** で、そのゲームの実績と通知を別の言語で表示します。**アプリと同じ** で全体の設定に戻ります。

## ゲームを手動で追加する {#add-a-game-manually}

ライブラリの検索欄の横にある `+` で、タイトルと実行ファイルからゲームを追加できます。プラットフォームと Steam の AppID は任意です。
何にも検出されないゲームに使います。起動でき、プレイ時間も数えます。実績がなければ **実績なし** と表示され、達成率の統計には含まれません。
あとから AppID を追加すると実績が付きます。

## ゲームの AppID を手動で設定する {#set-a-games-appid-by-hand}

フォルダー名が複数の Steam ゲームに当てはまり、違うものが選ばれたときは、ゲームを右クリックして **AppID を手動で設定…** を選びます。
選択はそのフォルダーに保存され、`steam_appid.txt` に書き込まれます。**手動の AppID を解除** で元に戻ります。ゲームの状態パネルの **ゲーム ID ファイルを修正** でも同じことができます。

## 実績を解除済みにする {#mark-an-achievement-as-unlocked}

どのソースにも見えない実績(AW Next を入れる前に取ったもの、エミュレーターが保存しなかったもの)は、右クリックメニューの **手動解除としてマーク** で印を付けられます。
**手動解除をクリア** で取り消せます。リセットでも消えます。

## 実績の下のステップ {#steps-under-an-achievement}

長い実績は、自分で書いてチェックするステップに分けられます。実績にカーソルを合わせて **ステップ** を開くか、右クリックで **ステップを追加** を選び、
ステップを入力して Enter を押します。ステップは実績のバーを埋めるだけで、解除はゲームから来ます。オーバーレイにも表示されます。
ゲームのヘッダーの **ステップ** で、リストを共有用にエクスポートしたり、インポートしたりできます。

## エミュレーターと修復のツール {#emulator-and-repair-tools}

エミュレーターの修復は **Steam / GBE Fork** と **Ubisoft / Uplay R1/R2** のタブ、そして各ゲームの **エミュレーターとツール** メニューにあります。
**GBE Fork の更新を確認** がオンなら、AW Next がダウンロードした GBE Fork はバックグラウンドで最新に保たれます(確認は 1 日 1 回まで)。ガイド:

- [Goldberg / GBE の設定](emulator-setup.md) - エミュレートした Steam ゲームを診断して修復する
- [Uplay の設定、R1 と R2](uplay-r2.md) - Ubisoft 向けの同等のガイド
- [Goldberg / GBE リファレンス](../goldberg-gbe.md) - ファイル形式と検出ルール

**AW Next のエミュレーター設定を削除** は、AW Next がゲームの `configs.user.ini` に書いたものだけを取り消し、自分で入れた値には触れません。削除する内容を先に表示します。

**GOG の実績修正 (UniverseLAN) を適用…** は、Galaxy の dll を含む GOG のゲームに表示されます。合う UniverseLAN をインストールし、元の dll をバックアップとして残します。

[ゲームの状態](game-health.md#the-repairs)の **エミュレーターの切り替えを元に戻す** は、修復で置き換えられたゲームの元のファイルを戻します。

> [!WARNING]
> 修復はバックアップを作りますが、それでもゲームのファイルを書き換えます。自分が所有しているゲームにだけ使ってください。

---

**次へ:** [FAQ](faq.md) - よくある質問への短い答え。

<div align="center">

[← ドキュメント](README.md) · [トラブルシューティング](troubleshooting.md) · [プロジェクトのページ](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
