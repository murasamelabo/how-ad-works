# グループポリシースクリプトの仕組み

[前の章：第47章](47-security-settings.md)｜[目次](../README.md#章一覧)｜[次の章：第49章](49-software-installation.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象: Windows Server 2025、Windows Server 2016/2019/2022、サポート対象の Windows クライアント。

<a id="ch48-key-points" name="ch48-key-points"></a>

**この章のキーポイント**

- [グループポリシーの Scripts](../GLOSSARY.md#term-policy-scripts) は、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）に登録情報だけを保持し、起動・シャットダウン・ログオン・ログオフの各イベント発生時にコードを実行します。作業中の端末へ割り込まず、端末のライフサイクルに合わせて処理を自動化できます。
- コンピューターのスクリプト（起動・シャットダウン）は LocalSystem、ユーザーのスクリプト（ログオン・ログオフ）はサインインした利用者の権限で動きます。管理者が手動で実行できても、イベント時に同じ権限やネットワーク接続を使えるとは限りません。
- [グループポリシー](../GLOSSARY.md#term-group-policy)のイベントログ（`4018`・`5018`）に残るのは開始・完了・所要時間だけであり、コード内部の処理成否はスクリプト自身のログと変更対象の状態から確かめます。
- GPO のリンクを解除すると将来の実行割り当ては外れますが、スクリプトが過去に書き換えたファイルやレジストリ、スケジュールタスクは自動では元に戻りません。

**目次**

- [1. 概要：グループポリシースクリプトとは何か](#ch48-overview)
  - [1.1 グループポリシースクリプトとは何か](#ch48-overview-38bd23c)
  - [1.2 登録情報の取得とイベント時の実行の分離が解決する課題](#ch48-overview-f2ef41b)
  - [1.3 全体像](#ch48-overview-e9d09a0)
- [2. 基本：グループポリシースクリプトを成り立たせる仕組み](#ch48-basics)
  - [2.1 設定の取得とコードの実行](#ch48-scripts-purpose)
  - [2.2 4つのイベントと実行主体](#ch48-script-events)
  - [2.3 編集側と保存構造](#ch48-script-storage)
  - [2.4 GPO 選択と実行までの流れ](#ch48-script-selection)
  - [2.5 順序と同期](#ch48-script-order)
  - [2.6 ログオンスクリプトの遅延と待ち時間](#ch48-script-timing)
  - [2.7 実行ポリシーとコードの信頼](#ch48-script-trust)
  - [2.8 スクリプトを堅牢にする設計](#ch48-script-design)
  - [2.9 移行、バックアップ、解除](#ch48-script-retirement)
  - [2.10 状態の確認に使う値とコマンド](#ch48-observations)
- [3. 詳細：グループポリシースクリプトを支えるランタイムと設定値](#ch48-details)
  - [3.1 スクリプトのランタイム](#ch48-script-runtimes)
  - [3.2 ネットワークとキャッシュ](#ch48-script-network)
  - [3.3 Windows Server 2025 での状態](#ch48-server-version)
  - [3.4 設定値・既定値・上限の一覧](#ch48-values)
- [4. 実機で確かめる：スクリプトの登録・実行・遅延の動作](#ch48-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch48-ho-tools)
  - [4.2 スクリプトの登録と SYSVOL のファイルを確認する](#ch48-observe-script-storage)
  - [4.3 イベントごとの実行アカウントをログで確認する](#ch48-observe-script-events)
  - [4.4 ポリシー更新とサインイン後の実行記録を確認する](#ch48-observe-script-selection)
  - [4.5 スクリプトの順序と同期による違いを確認する](#ch48-observe-script-order)
  - [4.6 ログオンスクリプトの開始時刻を確認する](#ch48-observe-script-timing)
  - [4.7 PowerShell の実行ポリシーと署名の判定を確認する](#ch48-observe-script-trust)
  - [4.8 スクリプトが実行されない原因を確認する](#ch48-script-diagnosis)
- [まとめ](#ch48-summary)
- [参考資料](#ch48-references)

<a id="ch48-overview" name="ch48-overview"></a>

## 1. 概要：グループポリシースクリプトとは何か

<a id="ch48-overview-38bd23c" name="ch48-overview-38bd23c"></a>

### 1.1 グループポリシースクリプトとは何か

グループポリシースクリプト（Scripts 拡張）は、端末の起動・シャットダウンや利用者のログオン・ログオフを契機に、任意のコードを実行する仕組みです[[1]](#ch48-ref-1)[[2]](#ch48-ref-2)。宣言的な設定値を構成する[第42章](42-core-group-policy.md#ch42-overview)のグループポリシー基盤や[第47章](47-security-settings.md#ch47-overview)のセキュリティ設定拡張とは、この点が異なります。

グループポリシースクリプトには、次の4つの特徴があります[[1]](#ch48-ref-1)[[2]](#ch48-ref-2)[[5]](#ch48-ref-5)[[7]](#ch48-ref-7)。

| 特徴 | 内容 |
| --- | --- |
| 登録の取得とイベント実行の分離 | [クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）は GPO から登録情報だけを取得して端末に保持し、スクリプト本体は起動・シャットダウン・ログオン・ログオフの各イベント発生時にのみ実行する |
| イベントごとの実行主体の分離 | 起動・シャットダウンは LocalSystem（ネットワーク時はコンピューターアカウント）、ログオン・ログオフはサインインした利用者自身のトークンで動く |
| 複数 GPO の全実行と順序制御 | 適用される複数 GPO にスクリプトがある場合、勝った 1つだけでなく全 GPO のスクリプトが優先順・同期設定に従って順に実行される |
| 開始遅延と最大待ち時間の制御 | ログオンスクリプトの開始遅延（ポリシーの説明では未構成のとき5分）と、全スクリプト合計の最大待ち時間（既定600秒）を別々のポリシーで制御する |

グループポリシースクリプトが実行を保証する範囲と制約は次のとおりです[[1]](#ch48-ref-1)[[2]](#ch48-ref-2)[[5]](#ch48-ref-5)。

| 保証すること | 保証しないこと |
| --- | --- |
| 対象 GPO が適用された端末で、対応するイベント（起動・シャットダウン・ログオン・ログオフ）が発生した際に、登録済みのスクリプトを決められた順序・実行主体で呼び出すこと | バックグラウンド更新や `gpupdate /force` のたびにスクリプト本体が即座に実行されることや、異常電源断・セッション切断でシャットダウン／ログオフスクリプトが動くこと |
| グループポリシーの Operational ログにスクリプトの開始（`4018`）・完了（`5018`）・所要時間が記録されること | スクリプト内部のコマンドがすべて成功したことや、GPO 解除後にスクリプトが過去に書き換えたファイル・レジストリが自動で元に戻ること |
| グループポリシーで設定した PowerShell 実行ポリシー（`MachinePolicy`／`UserPolicy`）がコマンドライン引数（`Process`）より優先して評価されること | 外部共有にあるスクリプト本体が GPO Backup やポリシーキャッシュに自動で含まれることや、オフライン時に外部依存ファイルへ到達できること |

グループポリシースクリプトの仕組みは、次の作業で必要になります。

- **運用**：スクリプトが動かない・ログオン直後に反映されない原因を、GPO 適用・開始遅延・実行主体・コード内部失敗に分けて切り分ける
- **セキュリティ**：SYSTEM で動く起動スクリプトの改ざん防止、PowerShell 実行ポリシーと署名、[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT）に秘密を書かない運用を設計する
- **移行と保守**：PowerShell 2.0 の削除や VBScript の廃止予定を踏まえ、既存スクリプトのランタイム移行や外部共有参照の移設を計画する

<a id="ch48-overview-f2ef41b" name="ch48-overview-f2ef41b"></a>

### 1.2 登録情報の取得とイベント時の実行の分離が解決する課題

登録情報の取得とイベント時の実行を分離する構造は、次の要件を満たします[[1]](#ch48-ref-1)[[2]](#ch48-ref-2)[[7]](#ch48-ref-7)。

- レジストリ値やセキュリティテンプレートの宣言的設定では表せない初期化や後始末の処理を、管理対象の全端末へ一貫して展開すること
- 端末の起動や利用者のサインインといった業務の節目に合わせ、作業中の割り込みやサインイン直後のディスク競合を抑えて実行すること
- 従来のバッチファイルや Windows Script Host（WSH）のスクリプトと Windows PowerShell スクリプトを、同じ GPO の仕組みの上で共存させながら順序や信頼を制御すること

定期のバックグラウンド更新のたびにスクリプトを実行する方式では、作業中のユーザーセッションへ処理が割り込み、複数 GPO の処理時間が通常更新の負荷を増やします[[1]](#ch48-ref-1)。また、すべてのログオンスクリプトをサインイン直後に同期実行させる方式では、共有接続やディスク I/O が集中してデスクトップ表示が大きく遅れます[[7]](#ch48-ref-7)。

これに対し、Scripts CSE（`gpscript.dll`）が GPT 内の `scripts.ini`・`psscripts.ini` と[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC）の拡張情報から登録情報だけを端末へ保持し、イベント発生時に本体を呼び出す仕組みでは、作業中の割り込みを避けながら起動・サインイン時の処理を管理できます[[1]](#ch48-ref-1)[[2]](#ch48-ref-2)[[17]](#ch48-ref-17)。さらに Windows 8.1 以降ではログオンスクリプトの開始遅延の設定があり（ポリシーの説明では未構成のとき5分）、全スクリプト合計の最大待ち時間（既定600秒）によって無制限の停止を防いでいます[[5]](#ch48-ref-5)[[7]](#ch48-ref-7)。例外として、ユーザーオブジェクトの `scriptPath` 属性（[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）の `NETLOGON` 共有経由）は GPO 管理外の別経路で動作します。また GPO のログオンスクリプトも、`Run logon scripts synchronously` を有効にすると既定の非同期実行から同期実行へ切り替わり、`EnableLogonScriptDelay=0` を設定すると開始遅延が無効になります[[5]](#ch48-ref-5)[[7]](#ch48-ref-7)[[19]](#ch48-ref-19)[[20]](#ch48-ref-20)。

この設計では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| イベントごとの実行主体とアクセス権限の違い | 起動・シャットダウンとログオン・ログオフで異なる権限、プロファイル、発生条件を使い分ける | コンピューター構成（LocalSystem）とユーザー構成（利用者トークン）の分離 |
| 登録情報と本体の配置・複製・変更検出 | 登録ファイルと本体の保存先、外部共有との違い、バージョン整合を保つ | GPT の `scripts.ini`／`psscripts.ini`、GPT 内配置と外部 UNC 参照、GPC／GPT 世代管理 |
| 適用一覧・登録取得とイベント実行の分離 | 対象 GPO の選択、端末キャッシュへの登録、実際のイベント起動を区別して扱う | LSDOU・ループバックによる適用一覧、Scripts CSE による登録、イベント起動とバックグラウンド更新の分離 |
| 複数 GPO・従来／PowerShell の実行順と同期制御 | 複数 GPO の全実行、PowerShell 優先設定、起動・ログオンの同期／非同期を制御する | GPO 順と GPO 内順序、`RunComputerPSScriptsFirst`、`RunStartupScriptSync`・`RunLogonScriptSync` |
| 開始遅延・最大待ち時間・ログオン遅延の切り分け | ログオンスクリプトの開始遅延と全体600秒の上限、その他のログオン遅延要因を区別する | `EnableLogonScriptDelay`／`AsyncScriptDelay`、`MaxGPOScriptWait`、5つの待ち要因の計測 |
| PowerShell 実行ポリシーと署名・権限・秘密保護 | スコープ優先順位、クライアント／サーバー既定差、GPT 読み取り[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）による秘密露出リスクを管理する | `MachinePolicy`／`UserPolicy` 優先規則、署名検証、書き込み ACL 制限と秘密非埋め込み |
| 繰り返し実行・非対話性・部分失敗・自前ログ | 基盤がロールバックや内部成否を保証しない前提で安全に動くコードを書く | 冪等性、非対話設計・有限タイムアウト、段階検証、スクリプト自身のログ出力 |
| 外部共有参照の移行と GPO 解除後の残留対処 | 外部共有の移行漏れや GPO 解除後に残る変更・`scriptPath` を計画的に扱う | [グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）の Backup／Migration Table の境界理解、逆操作・宣言的管理への置き換え |

<a id="ch48-overview-e9d09a0" name="ch48-overview-e9d09a0"></a>

### 1.3 全体像

GPO の登録情報が Scripts CSE によって端末へ届いてから、起動やログオンなどのイベント発生時にコード本体が実行され、基盤ログとスクリプト自身のログへ記録されるまでの全体の流れを[図48-1](#figure-48-scripts-01)に示します。

<a id="figure-48-scripts-01" name="figure-48-scripts-01"></a>

![図48-1 登録を届ける処理とコードを動かすイベント](../images/48-scripts-01.png)

**図48-1**　登録を届ける処理とコードを動かすイベント

[図48-1](#figure-48-scripts-01)では、登録を届ける処理とコードを動かす処理が別段階に分かれている構造を示しています。まず GPO の Scripts 設定を Scripts CSE が読み込んで端末へ記録します。バックグラウンド更新が処理するのはこの登録情報だけです。スクリプト本体は起動やログオンなどのイベントが発生したときにその登録に従って実行され、バックグラウンド更新だけで本体が実行されることはありません（[2.4.6節](#ch48-script-selection-2c46354)）。グループポリシーのイベントに残るのは開始・完了・所要時間だけであり、コード内部の成否はスクリプト自身で記録・処理します。

<a id="ch48-basics" name="ch48-basics"></a>

## 2. 基本：グループポリシースクリプトを成り立たせる仕組み

<a id="ch48-scripts-purpose" name="ch48-scripts-purpose"></a>

### 2.1 設定の取得とコードの実行

グループポリシーの Scripts は、コンピューターの起動・シャットダウン、ユーザーのログオン・ログオフという特定のイベントに、処理を関連付ける仕組みです。GPO に保存されるのは「どのイベントに、どのスクリプトを、どの引数で実行するか」という登録であり、端末側では Scripts CSE がその登録を読み、イベントが起きたときにスクリプトを起動します。作業そのものはスクリプトのコードが行い、基盤が記録するのは開始、完了、所要時間だけです。したがって、GPO が対象端末に適用されたことは、コードの内部の処理がすべて成功したことを意味しません。[[1]](#ch48-ref-1)[[2]](#ch48-ref-2)

定期のバックグラウンド更新でもスクリプトの拡張は処理されますが、個々のスクリプトが実行されるのは、起動・シャットダウン・ログオン・ログオフのときだけです。[[1]](#ch48-ref-1) 更新のたびにスクリプトが動くわけではないので、`gpupdate /force` を繰り返しても、スクリプトをその場で何度も実行させることはできません。

スクリプトの実行を調べるときは、グループポリシーサービス（GPSvc）のイベント（[4.8節](#ch48-script-diagnosis)）と、実際に動いたプロセスを照合します。CSE の登録キー `…\Winlogon\GPExtensions` の名前は、処理全体の実行先が Winlogon であることを示すものではありません（[第42章の CSE の呼び出し](42-core-group-policy.md#ch42-cse-processing)）。[[2]](#ch48-ref-2)[[3]](#ch48-ref-3)

<a id="ch48-observe-gp-script-operational-events" name="ch48-observe-gp-script-operational-events"></a>

#### 2.1.1 GroupPolicy/Operational ログのスクリプトイベント有無の表示

スクリプトの実行が開始・完了すると、クライアント端末の `Microsoft-Windows-GroupPolicy/Operational` ログにイベント `4018`（開始）・`5018`（完了）・`6018`（警告）・`7018`（エラー）が記録されます（切り分けの手順は[4.8節](#ch48-script-diagnosis)）。管理者権限の PowerShell では次のコマンドで有無を表示できます。イベントビューアー（`eventvwr.msc`）では `Applications and Services Logs`（アプリケーションとサービス ログ）→ `Microsoft` → `Windows` → `GroupPolicy` → `Operational` を開き、右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に `4018, 5018, 6018, 7018` を指定して確認できます。

```powershell
Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-GroupPolicy/Operational'; Id=4018,5018,6018,7018} -MaxEvents 6 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,LevelDisplayName -AutoSize
```

<a id="ch48-screen-verify-42-22" name="ch48-screen-verify-42-22"></a>

![画面48-1 GroupPolicy/Operational ログにおけるスクリプト関連イベント検索結果](../images/captures/VERIFY-48-22.png)

**画面48-1**　GroupPolicy/Operational ログにおけるスクリプト関連イベント検索結果

| イベント ID | レベル | 意味 | 切り分けでの見方 |
|---|---|---|---|
| `4018` | `Information` | スクリプトの実行開始 | これが 0件なら、スクリプト GPO が適用対象に入っていないか、対象イベントがまだ起きていない |
| `5018` | `Information` | スクリプトの実行完了（所要時間つき） | プロセス終了を示す。スクリプト内部の処理成否は自前ログで確認する |
| `6018` / `7018` | `Warning` / `Error` | スクリプト実行時の警告・エラー（タイムアウトなど） | 待ち時間超過や起動失敗の原因を詳細テキストから追う |

[画面48-1](#ch48-screen-verify-42-22)では `4018`〜`7018` が0件であり、スクリプトを登録した GPO が未適用か、登録後に対応する起動・サインインがまだ起きていない状態と分かります（適用時の記録例は[画面48-24b](#ch48-screen-verify-42-09-b)に示します）。

さらに詳しく：[3.1 スクリプトのランタイム](#ch48-script-runtimes)、[3.3 Windows Server 2025 での状態](#ch48-server-version)

<a id="ch48-script-events" name="ch48-script-events"></a>

### 2.2 4つのイベントと実行主体

スクリプトを関連付けられるイベントは、起動、シャットダウン、ログオン、ログオフの4つです。イベントごとに、スクリプトを動かすアカウントと、そのときに使えるリソースが違います。

<a id="ch48-script-events-65d4823" name="ch48-script-events-65d4823"></a>

#### 2.2.1 Startup

コンピューター起動スクリプトはコンピューター構成の設定であり、システムの起動処理の中で実行されます。通常はローカル SYSTEM のコンテキストで動作します。[[2]](#ch48-ref-2)[[14]](#ch48-ref-14) HKCU は、動いているアカウント自身のユーザーハイブを指します。そのため、SYSTEM で動くスクリプトが HKCU に書いても、後でログオンする利用者のハイブにはならず、プロファイルや環境変数も同様に別です。利用者ごとの設定は、ログオンスクリプトかユーザー構成で行います。

SYSTEM はネットワーク上のリソースに、コンピューターアカウントのコンテキストでアクセスします。[[2]](#ch48-ref-2)[[14]](#ch48-ref-14) ローカルで高い権限を持っていても、任意のユーザー資格情報で共有にアクセスできるわけではありません。そのため、共有の本体や依存ファイルには、対象端末のコンピューターアカウント（たとえば `AD\CLIENT01$`）か、それを含むグループ（Authenticated Users や Domain Computers）に、読み取りを許す必要があります。[[4]](#ch48-ref-4) 管理者として手動実行して読めても、それは管理者のアカウントで評価された結果なので、起動時の SYSTEM で同じ共有を読める証拠になりません。

<a id="ch48-observe-startup-script-system-profile" name="ch48-observe-startup-script-system-profile"></a>

#### 2.2.2 起動スクリプト登録キーと LocalSystem プロファイルの表示

クライアント端末の起動スクリプト登録キーと、LocalSystem の[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）である `S-1-5-18` に対応するプロファイルパスは、次のコマンドで表示できます。

```powershell
Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\Scripts\Startup' -ErrorAction SilentlyContinue | Select-Object PSChildName
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\S-1-5-18' | Select-Object ProfileImagePath,Flags | Format-List
```

<a id="ch48-screen-verify-42-16" name="ch48-screen-verify-42-16"></a>

![画面48-2 Group Policy\Scripts\Startup キーと ProfileList\S-1-5-18 のプロファイルパス](../images/captures/VERIFY-48-16.png)

**画面48-2**　Group Policy\Scripts\Startup キーと ProfileList\S-1-5-18 のプロファイルパス

[画面48-2](#ch48-screen-verify-42-16)では、起動スクリプト未登録のため `Group Policy\Scripts\Startup` は空であり、`ProfileList\S-1-5-18` の `ProfileImagePath` は `C:\WINDOWS\system32\config\systemprofile` となっています。起動スクリプト（LocalSystem）が参照するユーザープロファイル領域や `HKCU` はこのシステムプロファイル側であり、`C:\Users\<利用者名>` にある対話ログオンユーザーのプロファイルやハイブとは完全に別であることが確認できます。

<a id="ch48-script-events-ed677a0" name="ch48-script-events-ed677a0"></a>

#### 2.2.3 Shutdown

シャットダウンスクリプトもコンピューター構成であり、通常は SYSTEM のコンテキストで実行されます。[[2]](#ch48-ref-2)[[14]](#ch48-ref-14) シャットダウンの途中ではサービスが止まり始め、ネットワークが使えないことがあるので、シャットダウンスクリプトは、終了処理にかかる時間、ネットワークの有無、サービスの終了順に左右されます。停電や強制終了ではイベント自体が起きないので、シャットダウンスクリプトが必ず実行・完了するとは限りません。

重要なデータの保護や整合性の確保は、シャットダウンスクリプトだけに頼れません。上のとおり、スクリプトが実行されない場合があり、実行されなければ保護も働かないからです。継続的なバックアップ、アプリケーションのトランザクション、定期処理など、必要な仕組みは別に用意します。シャットダウンスクリプトは、終了前の後始末を補助する位置づけです。

<a id="ch48-observe-shutdown-vs-powerloss-events" name="ch48-observe-shutdown-vs-powerloss-events"></a>

#### 2.2.4 正常シャットダウンと異常電源断のイベントの表示

クライアント端末の `System` ログには、正常なシャットダウン手順（イベント `1074`・`6006`）と異常電源断・強制停止（イベント `41`・`6008`）が区別して記録されます。

イベントビューアー（`eventvwr.msc`）を開き、左ペインの `Windows Logs` → `System`（Windows ログ → システム）を選びます。右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に `41, 1074, 6006, 6008`（異常電源断だけを追う場合は `41`）を指定すると、OS が正常に終了したか強制停止したかを時系列で判断できます。

<a id="ch48-screen-verify-42-26" name="ch48-screen-verify-42-26"></a>

![画面48-3 イベントビューアーで見た System ログの異常電源断イベント（Kernel-Power 41）](../images/captures/VERIFY-48-26.png)

**画面48-3**　イベントビューアーで見た System ログの異常電源断イベント（Kernel-Power 41）

[画面48-3](#ch48-screen-verify-42-26)に記録されたイベントと、正常終了・異常停止でのシャットダウンスクリプトの動作の違いを整理すると、次のようになります。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `System` / `Microsoft-Windows-Kernel-Power` | OS の電源・終了処理に関するシステムログ |
| イベント ID / レベル | `41` / `Critical` | 正常なシャットダウンを経ずに再起動したことを示す |
| 主な記録内容 | `The system has rebooted without cleanly shutting down first...` | 応答停止・クラッシュ・電源断などで終了手順が飛ばされた記録 |

| 停止の種類 | `System` ログに残るイベント | シャットダウンスクリプトの動作 |
|---|---|---|
| 正常なシャットダウン・再起動 | `User32` の `1074`（終了要求）と `EventLog` の `6006`（ログサービス停止） | **実行される**（ただし最大待ち時間・ネットワーク可用性の制約を受ける） |
| 異常電源断・強制停止 | `Kernel-Power` の `41`・`EventLog` の `6008`（`1074`・`6006` なし） | **実行されない**（終了イベント自体が発火しない） |

<a id="ch48-script-events-30a589f" name="ch48-script-events-30a589f"></a>

#### 2.2.5 Logon

ログオンスクリプトはユーザー構成であり、通常ログオンするユーザーのセキュリティコンテキストで実行されます。一般ユーザーなら管理者権限を自動的に得ません。共有やファイル、ユーザーレジストリを使えるかは、その利用者のトークンとアクセス許可によります。

GPO の User Configuration を取得するネットワーク上の主体と、スクリプトを実行する主体は別です。MS16-072 以降は、ユーザーの GPO もコンピューターのセキュリティコンテキストで取得されるため、GPO にコンピューターの Read が必要になります（[第42章の MS16-072以降のユーザー GPO の取得](42-core-group-policy.md#ch42-security-wmi-filtering-5f81b20)）。ただし、取得の主体がコンピューターでも、ログオンスクリプトは利用者のトークンで動くので、SYSTEM の権限を得るわけではありません。[[4]](#ch48-ref-4)

ログオンスクリプトは、GPO の `User Configuration` > `Policies` > `Windows Settings` > `Scripts` のほかに、ユーザーオブジェクトの `scriptPath` 属性（Active Directory ユーザーとコンピューターの［プロファイル］タブの［ログオンスクリプト］）でも指定できます[[19]](#ch48-ref-19)[[20]](#ch48-ref-20)。`scriptPath` には、認証先の DC の `NETLOGON` 共有（`SYSVOL\<ドメイン名>\scripts`）を基点にしたファイル名・相対パス、または Universal Naming Convention（UNC）パスなどを指定します[[20]](#ch48-ref-20)。GPO の登録とは保存場所が別なので、移行や調査では、GPO の登録と `scriptPath` の両方を調べます。

<a id="ch48-script-events-ad8c65d" name="ch48-script-events-ad8c65d"></a>

#### 2.2.6 Logoff

ログオフスクリプトは、利用者のログオフ時に実行されます。Remote Desktop Services（RDS）のセッションの切断とログオフは同じイベントではありません。切断ではセッションが残り、利用者は後で戻れます。ログオフスクリプトはセッションが終わるときのイベントで動くので、接続が切れただけでセッションが終了していなければ、動きません。

ログオフ中にセッションが強制終了された場合や、処理がタイムアウトした場合は、スクリプトが最後まで完了するとは限りません。そのため、ログオフ時にネットワーク上の大きなデータを転送する設計では、利用者が待てる時間に収まるか、接続断、重複、再試行にどう対処するか、未転送の分をどう記録するかを決めてください。

4つのイベントの設定の側と実行主体を、次の表にまとめます。

| イベント | 設定側 | 通常のローカル実行コンテキスト | 主な注意 |
|---|---|---|---|
| 起動 | Computer | SYSTEM | ネットワーク準備、利用者プロファイル不在 |
| シャットダウン | Computer | SYSTEM | 終了時制限、接続・サービスの可用性 |
| ログオン | User | ログオンユーザー | 遅延、同期、権限、ループバック |
| ログオフ | User | ログオフユーザー | セッション切断と区別、時間制限 |

4つのイベントが1台のコンピューターで起きる順序と、それぞれの実行主体を[図48-2](#figure-48-scripts-03)に示します。

<a id="figure-48-scripts-03" name="figure-48-scripts-03"></a>

![図48-2 4つのイベントと実行主体](../images/48-scripts-03.png)

**図48-2**　4つのイベントと実行主体

[図48-2](#figure-48-scripts-03)のとおり、1台のコンピューターでは起動、ログオン、ログオフ、シャットダウンの順にイベントが発生します。起動とシャットダウンは「コンピューターの構成」に属して SYSTEM として実行され、ログオンとログオフは「ユーザーの構成」に属してそのユーザー自身の権限で実行されます。イベントごとにネットワークやデスクトップの利用可否といった前提条件が異なるため、用途に合わせて配置先を選びます。

Windows クライアントは既定でコンピューターポリシーを非同期に処理するため（[第42章の同期が必要な設定](42-core-group-policy.md#ch42-processing-triggers-566072b)）、コンピューターポリシーの適用が終わる前に起動手順が進むことがあります[[1]](#ch48-ref-1)。このため、特に GPO をリンクした直後の起動では、起動スクリプトよりも利用者のログオンスクリプトが先に記録される場合があります（[4.3.1節](#ch48-screen-verify-42-01-b-section)）。

スクリプトが別のプロセスやタスクを起動した場合、その子プロセスのコンテキストと完了条件は、スクリプト本体とは別です。すべての子プロセスが、親のイベントの終了まで自動的に追跡されるとは限らないので、子プロセスの結果は別に確かめます。

<a id="ch48-observe-session-logoff-4634-4647" name="ch48-observe-session-logoff-4634-4647"></a>

#### 2.2.7 セッション状態とログオフ監査イベント（4634・4647）の表示

セッションの切断とログオフの違いは、`qwinsta` が示すセッション状態（`Active` と `Disc`）と、クライアント端末またはメンバーサーバーの `Security` ログにあるログオフイベント（`4634`・`4647`）に表れます。

イベントビューアー（`eventvwr.msc`）を開き、左ペインの `Windows Logs` → `Security`（Windows ログ → セキュリティ）を選びます。右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に `4634, 4647` を指定すると、セッションの終了（ログオフ）イベントだけを一覧できます。セッションの接続状態はコマンドプロンプトや PowerShell で `qwinsta` を実行して確認します。

<a id="ch48-screen-verify-42-21" name="ch48-screen-verify-42-21"></a>

![画面48-4 イベントビューアーで見た Security ログのイベント 4634（Logoff）](../images/captures/VERIFY-48-21.png)

**画面48-4**　イベントビューアーで見た Security ログのイベント 4634（Logoff）

[画面48-4](#ch48-screen-verify-42-21)に記録されたイベントと、セッション切断・ログオフの違いを整理すると、次のようになります。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Security` / `Microsoft-Windows-Security-Auditing` | Windows のログオン・ログオフ監査ログ |
| イベント ID / タスク | `4634`（`Logoff`。対話ユーザーのサインアウト開始時は `4647` も記録） | ログオンセッションが終了した時刻と対象アカウント・`Logon Type` を示す |
| 主な記録内容（[画面48-4](#ch48-screen-verify-42-21)） | `An account was logged off.`（`Security ID: SYSTEM`、コンピューターアカウント、`Logon Type: 3`） | 画面の `Logon Type: 3` はネットワーク接続の終了記録であり、ログオフスクリプトは動かない。対話セッションのサインアウトでは対象ユーザー名の `4647` と `Logon Type: 2`・`10` などの `4634` が記録される |

イベント `4634` はネットワーク接続の終了（`Logon Type: 3`、コンピューターアカウントなど）でも頻繁に記録されます。ログオフスクリプトが動く対話セッションのサインアウトでは、対象ユーザー名のイベント `4647`、または `Logon Type` が `2`（対話型）・`10`（リモート対話型）などのイベント `4634` が記録されます。

| 操作・状態 | `qwinsta` の表示 | `Security` ログ（対話セッションの `4647` / `4634`） | ログオフスクリプトの動作 |
|---|---|---|---|
| リモートデスクトップを閉じる（切断） | `Disc`（セッション維持） | 記録されない | **動かない** |
| サインアウトを実行（ログオフ） | セッション終了 | 対象ユーザーの `4647` と `Logon Type: 2`・`10` などの `4634` が記録される | **実行される** |

さらに詳しく：[3.2 ネットワークとキャッシュ](#ch48-script-network)

実機で確かめる：[4.3 イベントごとの実行アカウントをログで確認する](#ch48-observe-script-events)

<a id="ch48-script-storage" name="ch48-script-storage"></a>

### 2.3 編集側と保存構造

前節の4つのイベントへの登録は、エディターで設定し、GPO の GPT の中に保存されます。スクリプトの本体を GPO の中に置くか外部の共有に置くかで、複製とバックアップの扱いが変わります。

<a id="ch48-script-storage-5cd68c8" name="ch48-script-storage-5cd68c8"></a>

#### 2.3.1 編集ツールの区別

`gpedit.msc` は端末のローカル GPO を編集するもので、変更はドメイン GPO には保存されません（[第44章 2.3節](44-gpo-editor.md#ch44-domain-local-gpo)）。スクリプトは GPO ごとに実行されるため（[2.5.1節](#ch48-script-order-4d46815)）、ローカル GPO と AD にリンクした GPO の両方に同じ処理を登録すると、同じイベントで2回動く可能性があります。どちらを管理対象とし、どの端末が対象になるかを明確にしておきます。

実機で確かめる：[4.2.1 Startup の Scripts タブ](#ch48-screen-verify-42-02-a-section)

<a id="ch48-script-storage-6b43342" name="ch48-script-storage-6b43342"></a>

#### 2.3.2 GPT の配置

GPT の `Machine\Scripts` 配下には起動・シャットダウンのスクリプトを置く領域、`User\Scripts` 配下にはログオン・ログオフのスクリプトを置く領域があります。従来のスクリプトの登録情報は `scripts.ini`、PowerShell スクリプトの登録情報は `psscripts.ini` に保存されます。GPC には拡張情報と世代が入ります。拡張情報とは、GPC の `gPCMachineExtensionNames` と `gPCUserExtensionNames` のことで、ここに Scripts の CSE の識別子（`{42B5FAAE-6536-11d2-AE5A-0000F87571E3}`。[第42章の GPC にあるメタデータ](42-core-group-policy.md#ch42-gpc-links-1a45ded)）が載ることで、端末は Scripts の CSE を呼び出します（[第42章の拡張情報の突き合わせ](42-core-group-policy.md#ch42-cse-processing-a9b063c)）。世代は、GPC の `versionNumber` と `GPT.ini` の `Version` です（[第42章の2つの16ビット世代](42-core-group-policy.md#ch42-gpt-versions-beb40b1)）。[[2]](#ch48-ref-2)

GPT の中のスクリプトの配置を模式的に示します。

```text
{GPO識別子}\
  GPT.ini
  Machine\Scripts\
    scripts.ini
    psscripts.ini
    Startup\
    Shutdown\
  User\Scripts\
    scripts.ini
    psscripts.ini
    Logon\
    Logoff\
```

実機で確かめる：[4.2.2 GPT の Scripts フォルダー](#ch48-screen-verify-42-03-a-section)

<a id="ch48-observe-scripts-cse-registration" name="ch48-observe-scripts-cse-registration"></a>

#### 2.3.3 Scripts CSE の GPExtensions 登録の表示

起動・シャットダウン・ログオン・ログオフスクリプトを処理する Scripts CSE（`{42B5FAAE-6536-11d2-AE5A-0000F87571E3}`）の端末側レジストリ登録と担当 DLL は、次のコマンドで表示できます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{42B5FAAE-6536-11d2-AE5A-0000F87571E3}' |
    Select-Object '(default)',DllName,ProcessGroupPolicyEx | Format-List
```

<a id="ch48-screen-verify-42-20" name="ch48-screen-verify-42-20"></a>

![画面48-5 Scripts CSE（{42B5FAAE-6536-11d2-AE5A-0000F87571E3}）登録情報](../images/captures/VERIFY-48-20.png)

**画面48-5**　Scripts CSE（{42B5FAAE-6536-11d2-AE5A-0000F87571E3}）登録情報

[画面48-5](#ch48-screen-verify-42-20)では、`(default)` が `Scripts`、`DllName` が `C:\Windows\System32\gpscript.dll`、コールバック関数 `ProcessGroupPolicyEx` が `ProcessScriptsGroupPolicyEx` として登録されています。GPC の拡張属性（`gPCMachineExtensionNames` や `gPCUserExtensionNames`）にこのグローバル一意識別子（GUID）`{42B5FAAE-6536-11d2-AE5A-0000F87571E3}` が含まれているとき、GPSvc は `gpscript.dll` を呼び出してスクリプト登録を更新します。

<a id="ch48-script-storage-dff1186" name="ch48-script-storage-dff1186"></a>

#### 2.3.4 本体と参照

スクリプトの本体は、エディターの「Show Files…」で開く GPT のフォルダーに置く方式と、外部の UNC パスを登録情報に指定する方式があります。GPT 内の本体は [SYSVOL](../GLOSSARY.md#term-sysvol) 複製と GPO Backup の対象となり得ます。外部共有の本体は、GPO に参照が保存されていても、GPO の一部として自動的に複製・バックアップされません。GPO をバックアップしたりコピーしたりしても本体は付いてこないので、移行（[2.9節](#ch48-script-retirement)）では別に扱います。[[2]](#ch48-ref-2)[[6]](#ch48-ref-6)

本体の保存先によって複製やバックアップの扱いがどう変わるかを[図48-3](#figure-48-scripts-04)に示します。

<a id="figure-48-scripts-04" name="figure-48-scripts-04"></a>

![図48-3 スクリプト本体の置き場所](../images/48-scripts-04.png)

**図48-3**　スクリプト本体の置き場所

[図48-3](#figure-48-scripts-04)のとおり、GPO の GPT 配下にある Scripts フォルダーには、登録を記した `scripts.ini`・`psscripts.ini` とスクリプト本体をまとめて置けます。ここに置いた本体は SYSVOL 複製と GPO Backup の対象になり得ます。一方、外部共有に本体を置いて `ini` から完全な UNC パスで参照する構成では、本体が GPO の複製やバックアップの対象外になるため、移行時は別途管理する必要があります。

スクリプトを起動するときのカレントディレクトリは、本体の保存先とは限りません。そのため、登録されたファイルを起動できても、スクリプトの内部で `.\config.json` などの相対パスを参照すると、想定と違う場所を見て失敗する場合があります。スクリプト自身の配置位置を基準にするなど、依存の解決と共有の ACL を明示する設計にしてください。

<a id="ch48-observe-sysvol-scripts-acl" name="ch48-observe-sysvol-scripts-acl"></a>
<a id="ch48-observe-sysvol-scripts-folder" name="ch48-observe-sysvol-scripts-folder"></a>

#### 2.3.5 SYSVOL\scripts 共有の内容と読み取り ACL の表示

ドメインの `SYSVOL\<ドメイン名>\scripts`（`NETLOGON` 共有の実体）に置かれたファイル一覧と NTFS ACL は、ドメインコントローラーまたは管理端末で次のコマンドを実行して表示できます（起動スクリプトの実行主体は[2.2.1節](#ch48-script-events-65d4823)）。

```powershell
Get-ChildItem '\\ad.example.com\SYSVOL\ad.example.com\scripts' -ErrorAction SilentlyContinue | Select-Object -First 10 Name,Length,LastWriteTime | Format-Table -AutoSize
icacls '\\ad.example.com\SYSVOL\ad.example.com\scripts' | Select-Object -First 10
```

<a id="ch48-screen-verify-42-18" name="ch48-screen-verify-42-18"></a>

![画面48-6 SYSVOL\scripts 共有フォルダーの内容確認](../images/captures/VERIFY-48-18.png)

**画面48-6**　SYSVOL\scripts 共有フォルダーの内容確認

<a id="ch48-screen-verify-42-13" name="ch48-screen-verify-42-13"></a>

![画面48-7 SYSVOL\scripts の icacls 出力（Authenticated Users の読み取り実行権限）](../images/captures/VERIFY-48-13.png)

**画面48-7**　SYSVOL\scripts の icacls 出力（Authenticated Users の読み取り実行権限）

[画面48-6](#ch48-screen-verify-42-18)では `SYSVOL\...\scripts` 配下が空であり、旧来のログオンスクリプトや外部配置スクリプトがまだ置かれていないことが確認できます（GPT 内に保存したスクリプト本体はここではなく `Policies\{GPO GUID}` 配下に置かれます）。[画面48-7](#ch48-screen-verify-42-13)の `icacls` 出力では、`NT AUTHORITY\Authenticated Users` に `(RX)` と継承用の `(OI)(CI)(IO)(GR,GE)`（読み取りと実行）が付与される一方、書き込み権限（`W` や `F`）は `BUILTIN\Administrators` と `NT AUTHORITY\SYSTEM`だけです。Server Operators（`S-1-5-32-549`）は読み取りのみです。`Authenticated Users` にはドメイン参加コンピューターアカウントも含まれるため、LocalSystem で動く起動スクリプトからも読み取りが可能であり、一般利用者による本体の書き換えは防がれています。

<a id="ch48-script-storage-a629e8a" name="ch48-script-storage-a629e8a"></a>

#### 2.3.6 ファイルの直接変更

端末は、GPO のバージョンと一覧で変更を検出し、既定では適用対象の GPO か GPO の一覧に変更があったときだけ CSE を再適用します（[第42章の定期更新](42-core-group-policy.md#ch42-processing-triggers-87feff0)、[拡張情報の突き合わせ](42-core-group-policy.md#ch42-cse-processing-a9b063c)）。[[1]](#ch48-ref-1) 登録情報、GPC の拡張情報、GPC/GPT の世代は整合している必要があり、`scripts.ini` を直接書き換えてバージョンを上げなければ、端末は変更なしと判断し、新しい登録を処理しないことがあります。そのため、登録の変更はエディターや対応する管理手段で行い、本体の変更も配布・バージョン管理・複製確認の工程に含めます。「Process even if the Group Policy objects haven't changed」を有効にすれば、変更がなくても毎回処理させられますが、そのぶん毎回処理し直すことになります。[[13]](#ch48-ref-13)

本体を更新するときに既存の設定と同じファイル名を維持すると、GPT の中の本体はファイル名だけで登録されているため、登録もバージョンも変わりません。SYSVOL は AD とは別に分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）で複製され（[第13章 2.4節](13-sysvol-dfsr.md#ch13-file-replication-flow)）、複製が終わるまで DC ごとに中身が違い得ます。そのため、本体にバージョンの表示やハッシュを持たせて、処理時点でどの内容が読まれたかを識別できるようにし、実行されたバージョンをログ（[2.8.4節](#ch48-script-design-93576d6)）で確かめます。管理者が新しい本体を置いた DC と、対象端末が実際に参照する DC の内容が一致しているかも確認します。

さらに詳しく：[3.4 設定値・既定値・上限の一覧](#ch48-values)

実機で確かめる：[4.2 スクリプトの登録と SYSVOL のファイルを確認する](#ch48-observe-script-storage)

<a id="ch48-script-selection" name="ch48-script-selection"></a>

### 2.4 GPO 選択と実行までの流れ

保存された登録は、端末で適用する GPO が選ばれ、Scripts の CSE がそれを読んで端末に保持した後、対応するイベントが起きたときに初めて使われます。

<a id="ch48-script-selection-9c200c9" name="ch48-script-selection-9c200c9"></a>

#### 2.4.1 適用一覧

コンピューターまたはユーザーの所在、ローカル・サイト・ドメイン・[組織単位](../GLOSSARY.md#term-ou)（OU）の順に適用する LSDOU（[第42章の LSDOU と競合解決](42-core-group-policy.md#ch42-gpo-selection-3ab2f9e)）、リンク順序、Enforced、継承ブロック、Security Filtering、Windows Management Instrumentation（WMI）フィルターなどで、対象の GPO が選ばれます。GPO にスクリプト設定があることと、対象端末のイベントでその GPO が選ばれることは別であり、対象一覧に入らなければスクリプトは実行されません。一覧は `gpresult` で確かめます（[4.8節](#ch48-script-diagnosis)、[第45章](45-rsop.md#ch45-gpresult)）。[[1]](#ch48-ref-1)

ログオン・ログオフの User 設定では、ユーザーの OU が通常の起点になります。コンピューターの OU に User 設定だけの GPO をリンクした場合は、ループバック処理（[第42章のループバック処理](42-core-group-policy.md#ch42-loopback)）の設計がなければ、通常のユーザーの対象一覧に入りません。共有端末では、Merge と Replace でユーザーに届く GPO が変わること、およびコンピューターの Read 権限（[2.2.5節](#ch48-script-events-30a589f)）の2点を確認します。

<a id="ch48-observe-gpresult-applied-vs-filtered" name="ch48-observe-gpresult-applied-vs-filtered"></a>

#### 2.4.2 gpresult /r による適用 GPO と除外 GPO の表示

コンピューター構成で適用一覧に選ばれた GPO とフィルタリングにより除外された GPO は、クライアント端末で `gpresult /scope computer /r` を実行して表示できます（切り分け全体は[4.8節](#ch48-script-diagnosis)）。

```powershell
gpresult /scope computer /r | Select-String -Pattern 'Applied Group Policy|The following GPOs were not applied' -Context 0,4 | Select-Object -First 16
```

<a id="ch48-screen-verify-42-23" name="ch48-screen-verify-42-23"></a>

![画面48-8 クライアント端末の gpresult /scope computer /r 適用／非適用 GPO 一覧](../images/captures/VERIFY-48-23.png)

**画面48-8**　クライアント端末の gpresult /scope computer /r 適用／非適用 GPO 一覧

[画面48-8](#ch48-screen-verify-42-23)では、`Applied Group Policy Objects` に適用済みのドメイン GPO（`Default Domain Policy` など）が並び、`The following GPOs were not applied because they were filtered out` に `Local Group Policy` が `Filtering: Not Applied (Empty)` として表示されています。起動スクリプトが動かないときは、まず目的の GPO が `Applied` 側に入っているか、セキュリティフィルター・WMI フィルター・無効化・空設定によって除外側に回っていないかをこの出力で切り分けます。

<a id="ch48-script-selection-4760bfe" name="ch48-script-selection-4760bfe"></a>

#### 2.4.3 取得と登録

グループポリシーの基盤は、選ばれた GPO の一覧と処理の条件を Scripts CSE に渡します。Scripts CSE は、スクリプトの名前や引数をイベントごとの登録として取得し、対応するイベントが起きたときに使います。[[2]](#ch48-ref-2)[[3]](#ch48-ref-3)

いまの登録が端末にあることと、イベントのときに本体と依存ファイルへ届くことは、別の段の話です。基盤の取得が成功しても、実行時に本体や外部の依存へ到達できない場合があります。設定のキャッシュと、本体・依存のキャッシュも同じではありません（[第42章のキャッシュは一種類ではない](42-core-group-policy.md#ch42-processing-triggers-169a4ce)）。Group Policy caching を有効にしただけで、外部 UNC のスクリプト本体と依存ファイルがオフラインで使えるとは保証しません。

<a id="ch48-observe-local-scripts-reg" name="ch48-observe-local-scripts-reg"></a>
<a id="ch48-observe-gp-state-machine-scripts" name="ch48-observe-gp-state-machine-scripts"></a>
<a id="ch48-observe-gp-scripts-state-keys" name="ch48-observe-gp-scripts-state-keys"></a>

#### 2.4.4 端末のスクリプト登録キーと WMI ポリシーの結果セット（RSoP）記録の表示

コンピュータースクリプトのローカル登録キャッシュは、クライアント端末の `HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\Scripts`・`Group Policy\State\Machine\Scripts` レジストリキーおよび WMI の `RSOP_ScriptCmd` クラスに保持されます（切り分けの手順は[4.8節](#ch48-script-diagnosis)）。次のコマンドで有無を表示できます。

```powershell
Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\Scripts' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 12 Name | Format-Table -AutoSize
Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\State\Machine\Scripts' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 12 PSPath | Format-List
Get-CimInstance -Namespace root\rsop\computer -ClassName RSOP_ScriptCmd -ErrorAction SilentlyContinue | Select-Object -First 6 script,GPOID | Format-Table -AutoSize
```

<a id="ch48-screen-verify-42-17" name="ch48-screen-verify-42-17"></a>
<a id="ch48-screen-verify-42-28" name="ch48-screen-verify-42-28"></a>
<a id="ch48-screen-verify-42-11" name="ch48-screen-verify-42-11"></a>

![画面48-9 HKLM の Group Policy\Scripts 登録と WMI RSOP_ScriptCmd クラスの照会結果](../images/captures/VERIFY-48-11.png)

**画面48-9**　HKLM の Group Policy\Scripts 登録と WMI RSOP_ScriptCmd クラスの照会結果

[画面48-9](#ch48-screen-verify-42-11)では、`Group Policy\Scripts` キーのサブキー一覧も `root\rsop\computer` 名前空間の `RSOP_ScriptCmd` インスタンスも 0件（出力なし）になっています。これは、この時点で対象クライアントにコンピューター起動・シャットダウンスクリプトを含む GPO が 1件も適用されていない正常な初期状態を示します。スクリプトを登録した GPO が適用されると、`Group Policy\Scripts\Startup` や `State\Machine\Scripts\Startup` の下に GPO 順の番号キーが作られ、スクリプト名と引数がキャッシュされます。

`RSOP_ScriptCmd` は、スクリプト 1本分のコマンド（`script`、`arguments`、`executionTime`）を表すクラスです。`GPOID` は `RSOP_ScriptCmd` が持たないプロパティなので、上のコマンドの `GPOID` 列は、インスタンスがあっても空になります。GPO の識別子（`GPOID`）、スクリプトの種類（`scriptType`：1 ログオン、2 ログオフ、3 スタートアップ、4 シャットダウン）、`RSOP_ScriptCmd` の配列である `scriptList` は、`RSOP_ScriptPolicySetting` クラスが持ちます。`scriptList` の並びが、スクリプトの実行順です。適用結果は [RSoP](../GLOSSARY.md#term-rsop) の `RSOP_ScriptPolicySetting` クラスの `psScriptOrder` プロパティからも確かめられ、GPO ごとに、その GPO の PowerShell スクリプトを非 PowerShell スクリプトより先に動かすか後に動かすかが記録されます（`1` Not Configured、`2` PowerShell スクリプトが先、`3` PowerShell スクリプトが後）。[[22]](#ch48-ref-22)

<a id="ch48-script-selection-bfe898a" name="ch48-script-selection-bfe898a"></a>

#### 2.4.5 イベントで実行

対応するイベントが起きたとき、登録情報に従って本体が呼び出されます。このとき、実行ランタイム、引数、アクセス権、パス、実行制御（実行ポリシーや [App Control](../GLOSSARY.md#term-app-control) などの実行可否の判定）、待ち時間が影響します。起動とログオン、シャットダウンとログオフで同じコードを使う場合も、それぞれコンテキストと可用性が違うので、分けて設計します。

スクリプトが非同期の子プロセスを起動してすぐ戻ると、Group Policy 側からは起動元のスクリプトが終了したように見えても、実際の作業は続いている可能性があります。Operational ログの完了イベント（`5018`）は、スクリプトのプロセスが終わったことを示すだけです。コード内部の完了を待つか、別の管理機構へ委譲して状態を記録するかを明示してください。

<a id="ch48-script-selection-2c46354" name="ch48-script-selection-2c46354"></a>

#### 2.4.6 バックグラウンド更新

バックグラウンド更新は、スクリプトの割り当て情報などを更新する契機であり、毎回ログオン・起動処理を再実行する契機ではありません。バックグラウンド更新でもスクリプトの拡張は処理されますが、個々のスクリプトが実行されるのは、起動・シャットダウン・ログオン・ログオフのときだけです。[[1]](#ch48-ref-1) 拡張が更新で処理されること自体は、[第42章の更新時の拡張処理の確認](42-core-group-policy.md#ch42-observe-processing-triggers)（Scripts のイベント 4016 と 5016）で確認できます。

スクリプトは次のイベントまで動かないので、一度の展開を即座に行う必要がある用途には向きません。更新の周期で動くのは CSE であってスクリプトではないため、周期的な実行の仕組みとしても使えません。バックグラウンド更新に合わせて構成を配る用途には[グループポリシーの基本設定](../GLOSSARY.md#term-gpp)（[第56章 2.1節](56-group-policy-preferences.md#ch56-policy-vs-preferences)・[2.2節](56-group-policy-preferences.md#ch56-preference-actions-targeting)）、パッケージの導入にはソフトウェア配布（[第49章 2.2節](49-software-installation.md#ch49-assignment-publication)）など、用途に適する仕組みを使います。設定の取得が成功してからイベントが起きるまでの時間も、展開の完了時間に含めて見積もります。

さらに詳しく：[3.2 ネットワークとキャッシュ](#ch48-script-network)

実機で確かめる：[4.4 ポリシー更新とサインイン後の実行記録を確認する](#ch48-observe-script-selection)

<a id="ch48-script-order" name="ch48-script-order"></a>

### 2.5 順序と同期

1つのイベントに複数のスクリプトがあるとき、どの順に動き、前のスクリプトの完了を待つかどうかは、GPO の優先順位と同期の設定で決まります。

<a id="ch48-script-order-4d46815" name="ch48-script-order-4d46815"></a>

#### 2.5.1 GPO 順序と GPO 内順序

スクリプトの実行順は、GPO の優先順位と、GPO 内の登録順序で決まります。適用される複数の GPO にスクリプトがあれば、GPO ごとにすべて実行されます。値を1つだけ持つ設定のように、優先度の高い GPO の値だけが残るのではありません。そのため、GPO を複製して両方をリンクすると、同じスクリプトが2回動きます。[[2]](#ch48-ref-2)[[5]](#ch48-ref-5)

PowerShell スクリプトと非 PowerShell スクリプトの順序は、別のポリシーで決まります。既定では、PowerShell スクリプトは非 PowerShell スクリプトの後に動きます。Computer Configuration > Policies > Administrative Templates > System > Scripts の「Run Windows PowerShell scripts first at computer startup, shutdown」（ユーザー側は「Run Windows PowerShell scripts first at user logon, logoff」）を有効にすると、適用される各 GPO の中で PowerShell が先になります。ログオン・ログオフ側の設定は、Computer と User の両方にあります。

たとえば、GPO A でこのポリシーを有効にし、GPO B（B.cmd、B.ps1）と GPO C（C.cmd、C.ps1）に起動スクリプトがあるとします。A も適用される端末では、B.ps1、B.cmd、C.ps1、C.cmd の順に動きます。A が適用されない端末では、B.cmd、B.ps1、C.cmd、C.ps1 の順です。どの GPO で有効にしても、端末で適用されるすべての GPO の実行順序が変わります。特定の GPO だけは、Startup や Shutdown の「For this GPO, run scripts in the following order:」で、その GPO の中の順序を上書きできます[[5]](#ch48-ref-5)。

この例におけるスクリプトの実行順の違いを[図48-4](#figure-48-scripts-05)に示します。

<a id="figure-48-scripts-05" name="figure-48-scripts-05"></a>

![図48-4 PowerShell を先に実行する設定と順序](../images/48-scripts-05.png)

**図48-4**　PowerShell を先に実行する設定と順序

[図48-4](#figure-48-scripts-05)のとおり、GPO A が適用される端末では各 GPO の中で PowerShell スクリプトが先に動くため、GPO B では B.ps1 の後に B.cmd が、続く GPO C でも C.ps1 の後に C.cmd が実行されます。一方、GPO A が適用されない端末では各 GPO の中で従来の形式のスクリプトが先に動きます。いずれの場合も GPO B の2つが先、GPO C の2つが後に実行される点は変わらず、入れ替わるのは各 GPO の内部における順序だけです。

このポリシーが変えるのは各 GPO の中の順序だけで、全 GPO の PowerShell スクリプトが先にまとめて実行されるわけではありません（上の例のとおり、順序は GPO ごとに決まります）。順序は、ポリシーと GPO の処理順の組み合わせで決まり、GPO やポリシーが変われば変わるので、スクリプト間に依存があるときは、1つのスクリプトにまとめるか、依存先の結果を確かめてから処理してください。

実機で確かめる：[4.5.1 既定の順序](#ch48-screen-verify-42-05-a-section)

<a id="ch48-script-order-9715c83" name="ch48-script-order-9715c83"></a>

#### 2.5.2 Startup の同期

既定では、起動スクリプトは前のスクリプトの完了を待って次を実行します。「Run startup scripts asynchronously」を有効にすると前のスクリプトの完了を待たなくなり、同時に動き得ます。並行にすると、複数のスクリプトが同じファイルやサービスを変更する競合が生じ得ます。[[5]](#ch48-ref-5)

起動スクリプトの同期と、Group Policy 全体の同期処理は別の軸です。この設定はスクリプト同士を順に動かすかどうかを決めるもので、起動がポリシーの処理を待つかどうか（[第42章の2つの分類軸](42-core-group-policy.md#ch42-processing-triggers-d5ece86)）とは別です。クライアントの既定では処理自体が非同期なので、起動スクリプトが同期でも、サインインより先に終わるとは限りません（[4.3.1節](#ch48-screen-verify-42-01-b-section)）。起動時のネットワークや別 CSE の処理の完了も、自動的には保証されません。

実機で確かめる：[4.5.2 起動スクリプトの非同期・同期・未構成](#ch48-screen-verify-42-06-section)

<a id="ch48-script-order-17c8b80" name="ch48-script-order-17c8b80"></a>

#### 2.5.3 Logon の同期

ログオンスクリプトは、デスクトップとの同期を制御できます。既定の非同期では、File Explorer とスクリプトが並行して動けます。「Run logon scripts synchronously」を有効にすると、ログオンスクリプトが終わるまで File Explorer を開始せず、デスクトップを作りません。作業の開始前に処理が終わる反面、表示が遅れ得ます。無効または未構成なら同期せず、同時に動き得ます。この設定は Computer と User の両方にあり、どちらでも `SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` の `RunLogonScriptSync` に保存されますが、Computer 側（HKLM）が User 側（HKCU）より優先します。[[5]](#ch48-ref-5)

同期を有効にすると、必要な初期状態を整えてから利用者へ画面を表示できる利点がある反面、共有接続や外部サービスが遅い場合はログオン全体が遅れます。スクリプトが終わるまでデスクトップが表示されないため、同期で動かすスクリプトではユーザーの対話入力を待つ処理や応答しないおそれのある外部呼び出しを避けてください。スクリプト全体の待ち時間の上限は、既定で合計 600秒（10分）です（[2.6.2節](#ch48-script-timing-ff543e6)）。

<a id="ch48-script-order-3023d44" name="ch48-script-order-3023d44"></a>

#### 2.5.4 画面の表示

スクリプトの命令を画面に表示する設定（「Display instructions in startup scripts as they run」など。shutdown、logon、logoff にも同じ形の設定があります）は、既定で非表示です。有効にすると `SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` 配下の `HideStartupScripts` や `HideLogonScripts` などが `0` に設定され、各命令がコマンドウィンドウに表示されて診断の補助になり得ます。ただし Windows Vista 以降、非同期に構成した起動スクリプトはこの設定にかかわらず非表示のままであり、画面に出ないことを未実行の証拠にはできません。無人のシステムイベントでメッセージボックスや確認ダイアログを出す設計は避け、非対話的なログと状態を用意します。[[5]](#ch48-ref-5)

<a id="ch48-observe-logon-script-sync" name="ch48-observe-logon-script-sync"></a>
<a id="ch48-observe-max-gpo-script-wait" name="ch48-observe-max-gpo-script-wait"></a>
<a id="ch48-observe-policies-system-script-keys" name="ch48-observe-policies-system-script-keys"></a>
<a id="ch48-observe-logon-script-delay-settings" name="ch48-observe-logon-script-delay-settings"></a>
<a id="ch48-observe-hide-scripts-policy-reg" name="ch48-observe-hide-scripts-policy-reg"></a>

#### 2.5.5 スクリプトの同期・待ち時間・画面表示・開始遅延のレジストリ値の表示

スクリプト関連のグループポリシー設定は、[ADMX](../GLOSSARY.md#term-admx-adml) の定義元によって保存先のレジストリキーが 2つに分かれています。`Scripts.admx` の同期実行・最大待ち時間・画面表示は `SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System`（HKLM／HKCU）に、`GroupPolicy.admx` のログオンスクリプト開始遅延（Configure Logon Script Delay）は `HKLM:\SOFTWARE\Policies\Microsoft\Windows\System` に保存されます（値の仕様は[2.5.2節](#ch48-script-order-9715c83)〜[2.6.2節](#ch48-script-timing-ff543e6)と[3.4節](#ch48-values)）。クライアント端末では次のコマンドで両方のキーの値をまとめて表示できます。

| ポリシー名 | レジストリキー | 値名 |
| --- | --- | --- |
| Run logon scripts synchronously | `HKLM` / `HKCU` の `SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` | `RunLogonScriptSync` |
| Run startup scripts asynchronously | `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` | `RunStartupScriptSync`（非同期有効時に `0`） |
| Specify maximum wait time for Group Policy scripts | `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` | `MaxGPOScriptWait` |
| Display instructions in startup / shutdown scripts as they run | `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` | `HideStartupScripts`・`HideShutdownScripts`（表示有効時に `0`） |
| Display instructions in logon / logoff scripts as they run | `HKCU\Software\Microsoft\Windows\CurrentVersion\Policies\System` | `HideLogonScripts`・`HideLogoffScripts`（表示有効時に `0`） |
| Configure Logon Script Delay | `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` | `EnableLogonScriptDelay`・`AsyncScriptDelay` |

```powershell
# Scripts.admx の制御値（CurrentVersion\Policies\System、画面48-10）
$s1 = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -ErrorAction SilentlyContinue
$s2 = Get-ItemProperty 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -ErrorAction SilentlyContinue
[pscustomobject]@{
    RunLogonScriptSync   = $s1.RunLogonScriptSync
    RunStartupScriptSync = $s1.RunStartupScriptSync
    MaxGPOScriptWait     = $s1.MaxGPOScriptWait
    HideStartupScripts   = $s1.HideStartupScripts
    HideShutdownScripts  = $s1.HideShutdownScripts
    HideLogonScripts     = $s2.HideLogonScripts
    HideLogoffScripts    = $s2.HideLogoffScripts
} | Format-List

# HKCU 側のログオン同期と GroupPolicy.admx の開始遅延（Policies\Microsoft\Windows\System）
$s2.RunLogonScriptSync
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System' -ErrorAction SilentlyContinue |
    Select-Object EnableLogonScriptDelay,AsyncScriptDelay | Format-List
```

<a id="ch48-screen-verify-42-19" name="ch48-screen-verify-42-19"></a>
<a id="ch48-screen-verify-42-25" name="ch48-screen-verify-42-25"></a>
<a id="ch48-screen-verify-42-24" name="ch48-screen-verify-42-24"></a>
<a id="ch48-screen-verify-42-27" name="ch48-screen-verify-42-27"></a>
<a id="ch48-screen-verify-42-15" name="ch48-screen-verify-42-15"></a>

![画面48-10 CurrentVersion\Policies\System のスクリプト制御値一覧](../images/captures/VERIFY-48-15.png)

**画面48-10**　CurrentVersion\Policies\System のスクリプト制御値一覧

[画面48-10](#ch48-screen-verify-42-15)では、`CurrentVersion\Policies\System`（HKLM・HKCU）の `RunLogonScriptSync`・`RunStartupScriptSync`・`MaxGPOScriptWait`・`HideStartupScripts`・`HideShutdownScripts`・`HideLogonScripts`・`HideLogoffScripts` の 7項目がいずれも空欄（未構成）になっています。未構成の場合、端末は OS 既定値（起動スクリプトは同期、ログオンスクリプトは非同期、最大待ち時間は合計 600秒、画面表示は非表示）で動きます。`Scripts.admx` の「Display instructions in logon scripts as they run」と「Display instructions in logoff scripts as they run」はユーザーの構成（`HKCU`）にのみ保存されるため、`HideLogonScripts` と `HideLogoffScripts` は `HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\System`（上のコードでは `$s2`）を参照します。ログオンスクリプトの開始遅延（`EnableLogonScriptDelay`・`AsyncScriptDelay`）は別キーの `HKLM:\SOFTWARE\Policies\Microsoft\Windows\System` で確認します（実測は[4.6.1節](#ch48-screen-verify-42-07-a-section)）。

| 設定名（レジストリ値） | 未構成／無効（既定）の動作 | 有効にしたときの動作 |
|---|---|---|
| `RunLogonScriptSync` | 非同期：File Explorer（デスクトップ）とログオンスクリプトが並行して動く | **同期（`1`）**：ログオンスクリプトがすべて終わるまでデスクトップを表示しない |
| `RunStartupScriptSync`（非同期有効時に `0`） | 同期：起動スクリプトを 1本ずつ順番に実行する | **非同期（`0`）**：複数の起動スクリプトを同時に並行実行する |
| `HideLogonScripts`（表示有効時に `0`） | 非表示：スクリプトの実行画面を隠したまま進める | **表示（`0`）**：コマンドウィンドウに実行内容を表示する |

> [!NOTE]
> 本番から切り離した試験用 OU でログオンスクリプト同期の有効・未構成を比べるときは、試験用 GPO で「Run logon scripts synchronously」を有効にして `gpupdate /force` の後にサインインし直し、スクリプト完了までデスクトップ表示が待たされるかを確かめてください。確認後は「未構成」に戻して `gpupdate /force` を実行してください。

さらに詳しく：[3.4 設定値・既定値・上限の一覧](#ch48-values)

実機で確かめる：[4.5 スクリプトの順序と同期による違いを確認する](#ch48-observe-script-order)

<a id="ch48-script-timing" name="ch48-script-timing"></a>

### 2.6 ログオンスクリプトの遅延と待ち時間

順序と同期に加えて、スクリプトの開始時期と、終了を待つ時間にも設定があります。ログオンスクリプトの開始の遅延と、スクリプト全体の最大の待ち時間は、別の設定です。

<a id="ch48-script-timing-2b578a4" name="ch48-script-timing-2b578a4"></a>

#### 2.6.1 ログオンスクリプトの開始遅延

Windows 8.1 で導入された Configure Logon Script Delay は、デスクトップを早く表示するために、ログオンスクリプトの開始を遅らせる設定です。場所は Computer Configuration > Administrative Templates > System > Group Policy で、`HKLM\SOFTWARE\Policies\Microsoft\Windows\System` の値 `EnableLogonScriptDelay`（有効・無効）と `AsyncScriptDelay`（分数）に保存されます。

ポリシーの説明と KB2895815 では、未構成のときはログオンスクリプトの前に 5分間待機するとされています。サインイン直後のディスク競合を避けて、応答のよいデスクトップを優先するためです[[7]](#ch48-ref-7)[[13]](#ch48-ref-13)。

> **資料と実機の違い**
>
> Windows 11 Enterprise 26H2（ビルド 26300、ドメイン GPO）と Windows 10 Enterprise LTSC（ビルド 19044、ローカルグループポリシー）の計測（手順と結果は[4.6.1節](#ch48-screen-verify-42-07-a-section)）では、未構成のときも 5分は待たず、デスクトップのシェルの開始からそれぞれ 26秒と 7秒でログオンスクリプトが始まります。この時間は `Disabled` のとき（28秒と 7秒）と同じ程度です。`Enabled`（`minute` = `2`）では、値を端末へ反映させた Windows 10 で指定どおり 120秒待ってから始まります。Windows 11 の計測は値が端末へ反映される前のサインインで、24秒で始まります。

未構成の端末で 5分待たされるとは限らないため、ログオンスクリプトの開始を確実に遅らせたいときや、遅らせないことを保証したいときは、未構成のままにせず、`Enabled` と分数、または `Disabled` を明示して設定してください。

この設定はコンピューターの構成（`HKLM\SOFTWARE\Policies\Microsoft\Windows\System`）であるため、サインイン時点で端末の `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` に反映されている実効値に従って動作します。Windows クライアントの起動時グループポリシーは既定で非同期フォアグラウンド処理のため、ドメイン GPO を変更した直後の 1回の再起動・即時サインインでは端末側 `HKLM` へ新しい値が反映される前にサインインが進むことがあります。計測や動作確認の前に、端末上で `gpupdate /target:computer /force` を実行し、`EnableLogonScriptDelay` と `AsyncScriptDelay` の実効値が端末側レジストリへ反映されていることを確認してください。

この開始遅延は、ログオンからログオンスクリプトが始まるまでの待ちです。GPO の設定の複製遅延や、スクリプト自体の実行時間とは別のものです。この開始遅延の対象はログオンスクリプトだけです。起動、シャットダウン、ログオフのスクリプトは、この設定では遅れません。サーバーや RDS、同期や遅延を明示的に設定している環境では、既定の動作と違うことがあります。対象 OS と、有効なポリシーの実際の値を確かめてください。

ポリシーを Disabled にするとログオン直後に実行され、Enabled にして分を指定するとその時間だけ待ちます。最大は1,000分で、0なら遅延なしです。[[7]](#ch48-ref-7)[[13]](#ch48-ref-13) ネットワークドライブがログオン直後に見えないとき、KB2895815 が挙げる症状は、ログオンスクリプトが作る接続などの結果が、約5分間現れないことです。そのため、共有の障害と決める前に、この開始遅延を確認します。

実機で確かめる：[4.6.1 3通りの設定での開始時刻の違いを確認する](#ch48-screen-verify-42-07-a-section)

<a id="ch48-script-timing-ff543e6" name="ch48-script-timing-ff543e6"></a>

#### 2.6.2 実行全体の最大の待ち時間

Specify maximum wait time for Group Policy scripts は、Group Policy で実行するすべてのスクリプトの合計の時間の上限を決める設定です（`HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` の値 `MaxGPOScriptWait`）。時間内に終わらなければスクリプトの処理を止め、エラーのイベントを記録します。無効または未構成では、合計で600秒（10分）になります。これはすべてのスクリプトの合計に対する時間制限で、各スクリプトに 600秒ずつ割り当てられるのではありません。[[5]](#ch48-ref-5)

Enabled では1〜32,000秒を指定でき、0 は終わるまで待つ設定になります[[5]](#ch48-ref-5)。0 を指定した無期限の待ちは、終わらないスクリプトが起動やログオンを止め続けるので、本番では一般に勧められません。長すぎる値はシステムを遅らせ、短すぎる値は前提の作業が終わる前に準備ができたように見せます。この設定でも、Group Policy のポリシー処理全体は 60分以内に完了する必要があり、この上限は変更できません（[第42章の2つの分類軸](42-core-group-policy.md#ch42-processing-triggers-d5ece86)）。

ログオン後の開始遅延、スクリプトの実行、実行の最大待ち時間、そしてデスクトップ表示の関係を[図48-5](#figure-48-scripts-02)に示します。

<a id="figure-48-scripts-02" name="figure-48-scripts-02"></a>

![図48-5 ログオンスクリプトの開始遅延と実行時間](../images/48-scripts-02.png)

**図48-5**　ログオンスクリプトの開始遅延と実行時間

[図48-5](#figure-48-scripts-02)のように、サインイン後に開始遅延を経てスクリプトが実行されます。ここで実行の最大待ち時間は実行する全スクリプトの合計に対する上限であり、開始遅延とは別の設定です。デスクトップは既定ではサインインと並行して始まるためスクリプトの完了を待たず、デスクトップが表示されたことはスクリプト完了の証拠になりません。[[5]](#ch48-ref-5) スクリプトが終わるまでデスクトップの開始を待たせるのは、「Run logon scripts synchronously」を有効にした場合だけです。

<a id="ch48-script-timing-08383d3" name="ch48-script-timing-08383d3"></a>

#### 2.6.3 外部呼び出しとタイムアウト

スクリプトが外部コマンドやサービスの応答を待つ場合は、その呼び出しにも有限のタイムアウトとエラー処理を設けます。Group Policy 側のタイムアウトだけでは、スクリプトが行った外部の変更を安全に中断したり巻き戻したりする保証にならないためです。途中までファイルを変更したのに最後の記録だけが残らない、という状態も起こり得ます。

ログオンの待ちには、開始遅延（[2.6.1節](#ch48-script-timing-2b578a4)）、実行の最大待ち（[2.6.2節](#ch48-script-timing-ff543e6)）、起動時のネットワーク接続待ち（[第42章の同期が必要な設定](42-core-group-policy.md#ch42-processing-triggers-566072b)）、別 CSE の同期待ち、コード内の外部呼び出し待ちの5つがあります。どれも「ログオンが遅い」という同じ症状になるので、区間ごとの時刻を記録して分けて計測しないと、原因を取り違えます。「ログオンが5分遅い」という観測だけで、1つのタイマーに原因を決められません。

5つの待ちがどれも同じ症状として現れる関係を[図48-6](#figure-48-scripts-06)に示します。

<a id="figure-48-scripts-06" name="figure-48-scripts-06"></a>

![図48-6 ログオンが遅いときの5つの待ち](../images/48-scripts-06.png)

**図48-6**　ログオンが遅いときの5つの待ち

[図48-6](#figure-48-scripts-06)が示すように、5つの異なる待ち要因はいずれも「ログオンが遅い」という同じ症状に結びつきます。体感や症状だけではどの待ちが原因かを特定できないため、区間ごとの時刻を記録して原因を絞り込みます。

さらに詳しく：[3.4 設定値・既定値・上限の一覧](#ch48-values)

実機で確かめる：[4.6 ログオンスクリプトの開始時刻を確認する](#ch48-observe-script-timing)

<a id="ch48-script-trust" name="ch48-script-trust"></a>

### 2.7 実行ポリシーとコードの信頼

PowerShell の Execution Policy は安全機能であり、強固なセキュリティ境界ではありません。MachinePolicy/UserPolicy、Process、CurrentUser、LocalMachine というスコープと優先順位を持ちます。グループポリシーでは、Computer と User の Administrative Templates > Windows Components > Windows PowerShell にある「Turn on Script Execution」で設定します。選択肢の「Allow only signed scripts」が AllSigned、「Allow local scripts and remote signed scripts」が RemoteSigned、「Allow all scripts」が Unrestricted に当たります。設定した値は MachinePolicy・UserPolicy のスコープに入り、PowerShell 内で指定するどのスコープよりも上位に置かれるため、コマンドライン引数で渡した実行ポリシーよりグループポリシーの設定が優先されます。[[10]](#ch48-ref-10)

実行ポリシーにおけるスコープの優先順位と競合時の優先例、すべて Undefined のときの既定を[図48-7](#figure-48-scripts-08)に示します。

<a id="figure-48-scripts-08" name="figure-48-scripts-08"></a>

![図48-7 実行ポリシーのスコープと優先順位](../images/48-scripts-08.png)

**図48-7**　実行ポリシーのスコープと優先順位

[図48-7](#figure-48-scripts-08)では、グループポリシーで決まる MachinePolicy と UserPolicy が最上位となり、Process、CurrentUser、LocalMachine の順に優先される関係を表しています。たとえば MachinePolicy に AllSigned が設定されている端末では、コマンドライン引数で Process スコープに Bypass を指定しても MachinePolicy が優先されるため、署名のないスクリプトは実行に失敗します。なお、すべてのスコープが Undefined の場合は、クライアント OS やサーバー OS ごとの既定の実行ポリシーが使われます。

Windows クライアントと Windows Server では、未指定時の既定が異なります。すべてのスコープが Undefined のとき、実効の実行ポリシーはクライアントで Restricted、サーバーで RemoteSigned です。さらに、UNC のパスとインターネットのパスを区別しない環境では、UNC パスで指定したスクリプトが RemoteSigned で実行を許可されないことがあります。そのため、共有上のスクリプトは、対象の端末で適用された MachinePolicy/UserPolicy などの実効のポリシーを確かめます。署名の信頼やダウンロード元のゾーン情報にも左右されます。[[10]](#ch48-ref-10)

GPO はスクリプトを登録して起動させるだけで、実行を許すかどうかは別に判定されます。実行ポリシー、App Control、[AppLocker](../GLOSSARY.md#term-applocker)、セキュリティ製品は、それぞれ別に判定します（[第50章 2.2節](50-application-control.md#ch50-enforcement-points)）。失敗したときに Bypass や実行制御の無効化を一律に配布すると、同じ抜け道を攻撃者のスクリプトにも開きます。署名、コードの出所、対象端末の制御、必要な許可を順に確かめてください。

署名はコードの出所と改ざんの検査を助けますが、そのコードが安全であることを証明するものではありません。GPT、外部共有、モジュール、依存ファイルの書き込み権限は、許す対象を絞ってください。起動スクリプトは SYSTEM で動くため（[2.2.1節](#ch48-script-events-65d4823)）、コンピューター起動スクリプトの本体を書き換えられる者は、対象端末で SYSTEM としてコードを動かせます。

スクリプト本文や引数には、パスワード、秘密鍵、トークンを埋め込まないでください。スクリプトを適用するには対象の端末と利用者が GPT を読む必要があり、GPT の中身は認証済みのドメインアカウントなら誰でも読めるためです。SYSVOL のバックアップにも同じ内容が含まれます。引数はプロセスの監査やログに現れ得ます。暗号化した値を置いても、その復号鍵を同じ場所へ置けば保護になりません。

<a id="ch48-observe-gpt-read-acl" name="ch48-observe-gpt-read-acl"></a>

#### 2.7.1 SYSVOL 内の GPT フォルダーに対する読み取り ACL の表示

`SYSVOL\<ドメイン名>\Policies` 配下の GPT フォルダーの NTFS ACL は、対象の利用者・コンピューターによる読み取りを許可する構成になっており（取得権限は[2.2.5節](#ch48-script-events-30a589f)）、一般利用者もスクリプトの中身を読み取れます。ドメインコントローラーまたは管理端末では次のコマンドで ACL を表示できます。

```powershell
$gpt = Get-ChildItem '\\ad.example.com\SYSVOL\ad.example.com\Policies' -Directory |
    Where-Object { $_.Name -like '{*}' } | Select-Object -First 1
icacls $gpt.FullName | Select-Object -First 12
```

<a id="ch48-screen-verify-42-14" name="ch48-screen-verify-42-14"></a>

![画面48-11 SYSVOL\Policies\{GUID}の icacls 出力（Authenticated Users 読み取り権限）](../images/captures/VERIFY-48-14.png)

**画面48-11**　SYSVOL\Policies\{GUID}の icacls 出力（Authenticated Users 読み取り権限）

[画面48-11](#ch48-screen-verify-42-14)では、GPT フォルダーに対して `Domain Admins`・`Enterprise Admins`・`NT AUTHORITY\SYSTEM` にフルコントロール `(OI)(CI)(F)` が与えられ、`NT AUTHORITY\Authenticated Users` と `ENTERPRISE DOMAIN CONTROLLERS` に読み取りと実行 `(OI)(CI)(RX)` が付与されています。この権限により、MS16-072 以降のコンピューターアカウントによる GPO 取得とスクリプト本体の読み取りが成立します。その反面、ドメイン内の認証済みアカウントであれば誰でも GPT 内のスクリプト本文と `scripts.ini` / `psscripts.ini` の引数を読み取れます。パスワードや秘密鍵は、スクリプトに埋め込まないでください。

<a id="ch48-observe-ps-execpolicy-list" name="ch48-observe-ps-execpolicy-list"></a>
<a id="ch48-observe-ps51-execpolicy-vs-pwsh" name="ch48-observe-ps51-execpolicy-vs-pwsh"></a>

#### 2.7.2 クライアントとサーバーの既定実行ポリシーと PowerShell 7 の有無の表示

Windows クライアント端末とメンバーサーバーのスコープ別既定値、および実行中の PowerShell エディション（`Desktop` 5.1）と `pwsh`（PowerShell 7）の導入有無は、次のコマンドで並べて表示できます（ランタイムの違いは[3.1.1節](#ch48-script-runtimes-c353dd5)）。

```powershell
Get-ExecutionPolicy -List | Format-Table -AutoSize
[pscustomobject]@{
    PSEdition     = $PSVersionTable.PSEdition
    PSVersion     = $PSVersionTable.PSVersion.ToString()
    PwshInstalled = ($null -ne (Get-Command pwsh -ErrorAction SilentlyContinue))
} | Format-List
```

<a id="ch48-screen-verify-42-12" name="ch48-screen-verify-42-12"></a>

![画面48-12 クライアント端末における Get-ExecutionPolicy -List のスコープ別実行ポリシー](../images/captures/VERIFY-48-12.png)

**画面48-12**　クライアント端末における Get-ExecutionPolicy -List のスコープ別実行ポリシー

<a id="ch48-screen-verify-42-29" name="ch48-screen-verify-42-29"></a>

![画面48-13 メンバーサーバーにおける Get-ExecutionPolicy -List と PSEdition・PwshInstalled 確認](../images/captures/VERIFY-48-29.png)

**画面48-13**　メンバーサーバーにおける Get-ExecutionPolicy -List と PSEdition・PwshInstalled 確認

[画面48-12](#ch48-screen-verify-42-12)のクライアント端末では `MachinePolicy`・`UserPolicy`・`CurrentUser`・`LocalMachine` がすべて `Undefined`（`Process` スコープだけ `Bypass`）であり、GPO 未設定時のクライアント実効値は既定の `Restricted` になります。一方、[画面48-13](#ch48-screen-verify-42-29)のメンバーサーバーでは `LocalMachine` スコープに既定で `RemoteSigned` が入っており、本節で述べたとおりクライアントとサーバーで初期値が異なることが確認できます。あわせて出力された PowerShell ランタイム情報では `PSEdition : Desktop`（`5.1.26100.33648`）かつ `PwshInstalled : False` となっており、PowerShell 7（`pwsh.exe`）は別途展開しない限り標準では入っていないことがわかります。

さらに詳しく：[3.1.1 Windows PowerShell](#ch48-script-runtimes-c353dd5)、[3.4 設定値・既定値・上限の一覧](#ch48-values)

実機で確かめる：[4.7 PowerShell の実行ポリシーと署名の判定を確認する](#ch48-observe-script-trust)

<a id="ch48-script-design" name="ch48-script-design"></a>

### 2.8 スクリプトを堅牢にする設計

スクリプトは、イベントのたびに何度も実行され、利用者に見えない状態で動き、基盤は途中の結果を記録しません。そのため、スクリプトのコードには、重複して実行しても結果が変わらないこと、利用者の操作を待たないこと、失敗した状態を残すことが求められます。

<a id="ch48-script-design-432f92b" name="ch48-script-design-432f92b"></a>

#### 2.8.1 冪等性

イベントは端末や利用者ごとに繰り返し発生し、複数の GPO に同じスクリプトがあれば重ねて動きます（[2.5.1節](#ch48-script-order-4d46815)）。そのため、毎回同じファイルを追加する、同じグループへ誤った操作を重ねる、既存データを消す、といった処理は、回数分重なって問題になります。現在の状態を確認して、必要な変更だけを加える設計にします。

「一度実行した」という印を置く場合は、その印が処理成功後にのみ作られること、バージョンを変えたときにどう再実行するか、一般利用者が偽造・削除できないかを考えます。印だけが存在して実際の設定が失われた場合も検出できるようにします。

<a id="ch48-script-design-10dfdb0" name="ch48-script-design-10dfdb0"></a>

#### 2.8.2 非対話性と有限時間

スクリプト内では、ユーザー入力や確認ダイアログ、無期限の外部応答待ちを避けてください。起動・シャットダウンのスクリプトは利用者に見えない状態で動くことがあり（[2.5.4節](#ch48-script-order-3023d44)）、入力待ちで止まると、最大待ち時間（既定は合計600秒）まで起動やログオンが進まず、その後に処理が止められます[[5]](#ch48-ref-5)。待ち時間の上限、再試行の回数、失敗時の記録は、スクリプトの中で決めておきます。

PowerShell プロファイル、カレントディレクトリ、ドライブマップ、管理者の環境変数は、イベント時のコンテキストにはないものとして実装してください。ログオンした利用者が持つドライブマップは、SYSTEM コンテキストからは同じように見えないためです。完全な UNC や承認済みのローカル配置、スクリプトの位置を基準にした依存の解決を使ってください。

<a id="ch48-script-design-641ea26" name="ch48-script-design-641ea26"></a>

#### 2.8.3 失敗と部分完了

基盤はスクリプトの変更を知らないので、スクリプト内の変更を自動でロールバックしません。ファイルコピー、サービス構成、レジストリ変更などを連続して実行した場合、途中で失敗すると部分的な状態が残ります。そのため、スクリプトには、各段階の成功の確認、再試行の可否の判断、逆の操作、既存状態の保護を組み込んでください。

<a id="ch48-script-design-93576d6" name="ch48-script-design-93576d6"></a>

#### 2.8.4 ログ

GPO/CSE のイベントは開始・完了・所要時間しか示さないため、コードのどこで失敗したかは内部のログでしか確認できません。内部ログにイベントの種類、実行主体、コードのバージョン、開始・終了、主要な段階、終了結果を記録すると、設定の取得の問題と処理の失敗を分けられます。ただし、ログにはパスワードなどの秘密や必要以上の個人情報を書き出さないようにしてください。ログの書き込み権限、容量、収集と保持の期間も決めておいてください。

さらに詳しく：[3.1 スクリプトのランタイム](#ch48-script-runtimes)、[3.2 ネットワークとキャッシュ](#ch48-script-network)

実機で確かめる：[4.8 スクリプトが実行されない原因を確認する](#ch48-script-diagnosis)

<a id="ch48-script-retirement" name="ch48-script-retirement"></a>

### 2.9 移行、バックアップ、解除

GPMC の Backup 機能は GPT 内の本体や GPO 設定を保護しますが、外部共有の本体や依存ファイルは自動では保存しません。Copy/Import では、外部 UNC の参照を Migration Table で変換できる場合があります。ただし Migration Table が変換するのは GPO の設定であり、スクリプトの中身はファイルの内容なので、コード内部の共有名やドメイン名まで完全に変換するわけではありません。[[6]](#ch48-ref-6)

Restore は元のドメイン・識別子へ戻し、Import は既存宛先の設定を置き換え、Copy は新しい未リンク GPO を作ります。新しい GPO と旧 GPO を並行リンクすると同じコードが重複する可能性があるため、移行計画に対象範囲と切替契機を含めます。

GPO を解除すると、将来のイベントでの実行割り当てが除かれます。しかし基盤はスクリプトが何を変えたかを知らないので、戻す情報がありません。実行ポリシーの設定は GPO を解除すると戻りますが、スクリプトが以前に変更したファイル、レジストリ、サービス、タスク、グループは、自動では復元されません。そのため、解除用の逆操作か、宣言的に管理できる別の仕組みを用意します。永続化したタスクなどは、GPO リンクを切っても動作し続ける可能性があります。また、ユーザーオブジェクトの `scriptPath` 属性で指定したログオンスクリプトは GPO の管理外にあるため、GPO を解除しても残ります（[2.2.5節](#ch48-script-events-30a589f)）。

GPO を解除したときに元に戻るものと端末へ残るものの違いを[図48-8](#figure-48-scripts-09)で比較します。

<a id="figure-48-scripts-09" name="figure-48-scripts-09"></a>

![図48-8 GPO を解除したときに戻るものと残るもの](../images/48-scripts-09.png)

**図48-8**　GPO を解除したときに戻るものと残るもの

[図48-8](#figure-48-scripts-09)から分かるとおり、GPO を解除すると将来のイベントに対するスクリプト実行の割り当ては外れ、実行ポリシーのように GPO で設定した値も元に戻ります。一方、スクリプトが過去に書き換えたファイルやレジストリなどは基盤側が変更内容を把握していないため自動では戻らず、登録されたままのスケジュールタスクなども動き続けることがあります。

PowerShell 2.0 や VBScript から移行する場合は、次の項目を試験します。

- 言語とモジュール
- 権限と署名、実行制御
- 終了コードと非対話性
- Component Object Model（COM）、文字コード、パス

元コードと同じ文字列を返すだけでなく、失敗時に残る状態と解除も比較します。

さらに詳しく：[3.1.2 PowerShell 2.0の除去](#ch48-script-runtimes-81c23ca)、[3.1.3 VBScript](#ch48-script-runtimes-c6cd963)

<a id="ch48-observations" name="ch48-observations"></a>

### 2.10 状態の確認に使う値とコマンド

グループポリシースクリプトの調査では、登録の取得、イベントでの起動、コード内部の成否を分けて確認します。確認に使う主な値とコマンドは次のとおりです。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| ユーザー側で適用された GPO | ログオンやログオフの登録を持つ GPO が、対象の利用者の処理で選ばれたかを確認できます。| gpresult /scope user /r | [4.8 スクリプトが実行されない原因を確認する](#ch48-script-diagnosis) |
| 4018 と 5018 の主体と時刻 | スクリプトの開始・完了と所要時間を示し、内部処理の成否とは区別できます。| GroupPolicy Operational ログ（[画面48-24b](#ch48-screen-verify-42-09-b)） | [4.8 スクリプトが実行されない原因を確認する](#ch48-script-diagnosis) |
| スクリプト自身の開始行と終了行 | コードが開始されたか、最後まで到達したかを比較できます。| run.log（[画面48-24a](#ch48-screen-verify-42-09-a)） | [4.8 スクリプトが実行されない原因を確認する](#ch48-script-diagnosis) |
| MachinePolicy などスコープ別の設定 | 対象端末での PowerShell 実行ポリシーを、どのスコープが定めているかを確かめられます。| Get-ExecutionPolicy -List | [4.7 PowerShell の実行ポリシーと署名の判定を確認する](#ch48-observe-script-trust)、[4.8 スクリプトが実行されない原因を確認する](#ch48-script-diagnosis) |

<a id="ch48-details" name="ch48-details"></a>

## 3. 詳細：グループポリシースクリプトを支えるランタイムと設定値

<a id="ch48-script-runtimes" name="ch48-script-runtimes"></a>

### 3.1 スクリプトのランタイム

前提：[2.1 設定の取得とコードの実行](#ch48-scripts-purpose)、[2.7 実行ポリシーとコードの信頼](#ch48-script-trust)

スクリプトのコードを解釈して動かすのは、Windows PowerShell、VBScript、コマンドプロンプトなどのランタイムです。Windows Server 2025 では、PowerShell 2.0 が含まれず、VBScript は Feature on Demand（FOD）での提供になっています。

各スクリプトランタイムの現在の位置づけと Windows Server 2025 での変化を[図48-9](#figure-48-scripts-07)に示します。

<a id="figure-48-scripts-07" name="figure-48-scripts-07"></a>

![図48-9 ランタイムの状態と Server 2025 の変更](../images/48-scripts-07.png)

**図48-9**　ランタイムの状態と Server 2025 の変更

[図48-9](#figure-48-scripts-07)のとおり、グループポリシーの Scripts 拡張そのものは維持されているものの、呼び出される各ランタイムの状況は大きく分かれています。Windows PowerShell 5.1 は引き続き残り、GPO の PowerShell スクリプトは標準でこのエンジンで動きます。PowerShell 7.x も利用できますが、GPO に登録しただけでは自動で導入も選択もされません。PowerShell 2.0 は2025年9月の更新以降の Windows Server 2025 には含まれなくなり、VBScript は廃止予定として Feature on Demand（FOD。必要に応じて追加・削除できる OS の機能）での提供となっています。CMD などの従来のスクリプトを続ける場合も、終了コード・引用符・UNC の扱いを個別に検証する必要があります。

<a id="ch48-script-runtimes-c353dd5" name="ch48-script-runtimes-c353dd5"></a>

#### 3.1.1 Windows PowerShell

GPO の PowerShell スクリプトは、OS 標準の Windows PowerShell 5.1（`powershell.exe`）で動きます。GPO の Windows PowerShell スクリプトとして登録しても、PowerShell 7 は導入されず、スクリプトも PowerShell 7 で実行されません。PowerShell 7 を別途導入していても、自動では選ばれません。実行ポリシーの保存・管理も、Windows PowerShell 5.1 と PowerShell 7 では別です。ただし、PowerShell 7用のグループポリシーには「Use Windows PowerShell Policy setting」があり、これを有効にすると同種の Windows PowerShell 側のポリシー設定を使えます。したがって、`powershell.exe` 側の設定が `pwsh.exe` に影響する場合があります[[8]](#ch48-ref-8)[[18]](#ch48-ref-18)[[21]](#ch48-ref-21)。Windows Server 2028 のプレビュー版の資料は、Windows PowerShell 5.1 を廃止予定の機能としています。プレビューのため、計画は変わることがあります[[23]](#ch48-ref-23)。

管理端末と対象端末では、モジュール、.NET、32/64ビット、実行の主体（SYSTEM か利用者か）が違います。そのため、管理端末の PowerShell で動いたことは、対象端末でイベントのときに動く証拠になりません。利用する言語機能、モジュール、.NET、外部コマンド、32/64ビット、実行パスを明示し、対象端末でイベントのときに実際に動いたエンジンのバージョンとプロセスを記録して確かめます（[4.8節](#ch48-script-diagnosis)の `$PSVersionTable`）。

<a id="ch48-script-runtimes-81c23ca" name="ch48-script-runtimes-81c23ca"></a>

#### 3.1.2 PowerShell 2.0の除去

Windows Server 2025 には、2025年9月の更新以降、Windows PowerShell 2.0 が含まれず、以前に導入していた場合も使用できなくなります[[9]](#ch48-ref-9)。Windows 11 version 24H2 も、2025年8月から PowerShell 2.0 を含みません。Windows PowerShell 5.1 と PowerShell 7.x は、引き続き利用できます[[15]](#ch48-ref-15)。ログオンスクリプトはクライアントで動くので、クライアントのバージョンと更新も確かめます。`-Version 2.0` を要求する古いラッパーや、旧エンジンを前提とするコンポーネントを検査し、対応する新しいエンジンへ移行します。

Windows Server 2016/2019/2022 と、更新前の Windows Server 2025 には PowerShell 2.0 が含まれ、更新後の Windows Server 2025 には含まれません。OS と適用した更新を記録しないと、ある端末の結果を別の端末に当てはめて誤ります。古いコマンド参照に Version 2.0 の例が残っていても、2025 の更新後に使える根拠にしません。これはランタイムの変更で、グループポリシーの Scripts 拡張は、そのまま使えます。

<a id="ch48-script-runtimes-c6cd963" name="ch48-script-runtimes-c6cd963"></a>

#### 3.1.3 VBScript

VBScript は廃止予定の機能で、Windows Server 2025 では FOD として利用でき、プリインストールされています。後のリリースで OS から削除される予定であり、置き換えは PowerShell です。[[9]](#ch48-ref-9) 廃止予定であっても、Server 2025 に最初から存在しないという意味ではありません。Windows Server 2028 のプレビュー版の資料は、VBScript を削除する予定としています。プレビューのため、計画は変わることがあります[[23]](#ch48-ref-23)。

既存の VBS がある場合は、FOD の実際の状態、Windows Script Host（WSH）、実行制御、COM 依存、32/64ビット、文字コードなどを調べてください。移行では PowerShell などへ処理を再設計し、単に拡張子を変えないでください。VBScript のエラー処理、COM オブジェクト、文字列、パス、暗黙変換は、PowerShell とは動作が異なります。

<a id="ch48-observe-runtimes" name="ch48-observe-runtimes"></a>

#### 3.1.4 PowerShell 2.0 と VBScript の機能状態の表示

Windows Server 2025 の DC と Windows 11 クライアントでは、PowerShell 2.0 機能の除去と `VBSCRIPT` オンデマンド機能（FOD）の状態、および `powershell.exe -Version 2` のフォールバック動作を次のコマンドで表示できます。

```powershell
# DC（Windows Server 2025）
Get-ComputerInfo -Property OsName,OsBuildNumber | Format-List
Get-WindowsFeature PowerShell-V2 | Format-Table Name,InstallState -AutoSize
Get-WindowsCapability -Online -Name 'VBSCRIPT*' | Format-Table Name,State -AutoSize

# クライアント（Windows 11）
Get-ComputerInfo -Property OsName,OsBuildNumber | Format-List
Get-WindowsOptionalFeature -Online -FeatureName MicrosoftWindowsPowerShellV2Root -ErrorAction SilentlyContinue | Format-Table FeatureName,State -AutoSize
Get-WindowsCapability -Online -Name 'VBSCRIPT*' | Format-Table Name,State -AutoSize
powershell.exe -Version 2 -Command '$PSVersionTable.PSVersion' 2>&1 | Select-Object -First 3
```

<a id="ch48-screen-verify-42-10-a" name="ch48-screen-verify-42-10-a"></a>

![画面48-14a Windows Server 2025 DC での PowerShell-V2 と VBSCRIPT の状態](../images/captures/VERIFY-48-10-a.png)

**画面48-14a**　Windows Server 2025 DC での PowerShell-V2 と VBSCRIPT の状態

<a id="ch48-screen-verify-42-10-b" name="ch48-screen-verify-42-10-b"></a>

![画面48-14b Windows 11 クライアントでの PowerShell 2.0 非推奨警告と VBSCRIPT の状態](../images/captures/VERIFY-48-10-b.png)

**画面48-14b**　Windows 11 クライアントでの PowerShell 2.0 非推奨警告と VBSCRIPT の状態

[画面48-14a](#ch48-screen-verify-42-10-a)（Windows Server 2025 ビルド 26100）では `Get-WindowsFeature PowerShell-V2` の結果が空となり、PowerShell 2.0 の役割機能自体が含まれていないことが確認できます。[画面48-14b](#ch48-screen-verify-42-10-b)（Windows 11 Enterprise 26H2、ビルド 26300。Windows 11 24H2（ビルド 26100）でも 2025年8月以降の更新で同様に削除されています[[15]](#ch48-ref-15)）でも `MicrosoftWindowsPowerShellV2Root` は存在せず、`powershell.exe -Version 2` を実行すると `PowerShell 2.0 has been deprecated. Using default PowerShell instead.` のメッセージが出て既定の PowerShell 5.1 にフォールバックします。一方、`VBSCRIPT~~~~` はどちらの OS でも `State : Installed`（FOD として事前導入済み）であることがわかります。

<a id="ch48-script-runtimes-afe5d39" name="ch48-script-runtimes-afe5d39"></a>

#### 3.1.5 CMD などの従来スクリプト

バッチや外部実行ファイルを使う場合も、終了コード、カレントディレクトリ、引用符、環境変数、UNC の扱いを検証します。引数は `scripts.ini`／`psscripts.ini` に文字列として保存され、スクリプトを実行するプログラム（`powershell.exe`、`cmd.exe` など）に渡されます。引用符や空白がどう分かれるかはそのプログラムの側で決まるので、入力欄に入ったことは、意図どおりに渡る証拠になりません。[[8]](#ch48-ref-8)

複雑な処理を多数の外部コマンドへ分割すると、途中の終了コードを見逃しやすいです。単一の成功メッセージを出すより、各段階の成否を記録し、明示した終了結果を返す設計が必要です。

<a id="ch48-script-network" name="ch48-script-network"></a>

### 3.2 ネットワークとキャッシュ

前提：[2.3 編集側と保存構造](#ch48-script-storage)、[2.4 GPO 選択と実行までの流れ](#ch48-script-selection)

GPO の一覧と GPC の取得には [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）、GPT と本体には Server Message Block（SMB）が関係し、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）・[Kerberos](../GLOSSARY.md#term-kerberos) などが前提になります。代表的なポートは LDAP の TCP 389、SMB の TCP 445 です。DNS、認証、DC 複製、リモート診断などの完全な要件は、[第42章のプロトコル、ポート、信頼境界](42-core-group-policy.md#ch42-protocol-boundaries)で説明します。[[1]](#ch48-ref-1)[[2]](#ch48-ref-2)[[3]](#ch48-ref-3)

外部 UNC 上の本体や依存ファイルを使う場合は、そのサーバーへの通信も必要になります。ログオンスクリプトは [Folder Redirection](../GLOSSARY.md#term-folder-redirection) のようにフォアグラウンド同期処理を必須とする仕組みではありませんが、サインインや起動の時点で DC や配布元のサーバーに接続できることが前提になります[[16]](#ch48-ref-16)。そのため、サインイン後に初めて VPN を接続する在宅環境などでは、キャッシュされた資格情報でサインインが進み、その時点では DC や共有へ到達できないため、ログオンスクリプトの実行や新しい GPO・グループメンバーシップの反映が失敗したり次回のオンラインサインインまで遅れたりします[[16]](#ch48-ref-16)。実行時のネットワーク断、起動時の VPN 未確立、シャットダウン時の共有到達不能といった条件も織り込んで設計します。

ポリシーのキャッシュ、分散ファイルシステム（DFS）の参照キャッシュ、ログオン資格情報のキャッシュは、それぞれ別の情報を保持します（[第42章の処理の契機、キャッシュ、低速リンク](42-core-group-policy.md#ch42-processing-triggers)）。スクリプト本体と依存ファイルが端末にあるかは別の条件です。ポリシーのキャッシュを有効にしても、外部共有などにある依存ファイルがオフラインで使えるとは限りません。

オフライン動作が必要なら、承認済みコードと依存を安全なローカル領域へ明示配布し、更新、整合性、権限、失敗時に採用するバージョンを設計してください。SYSVOL からファイルをコピーするスクリプトを使う場合も、そのコピー自体をいつ・誰の権限で行い、どこまで成功したかを確認してください。

低速リンクのときに処理するかどうかは CSE ごとに決まります（[第42章の低速リンク](42-core-group-policy.md#ch42-processing-triggers-e537014)）。Scripts では、「Configure scripts policy processing」の「Allow processing across a slow network connection」を有効にすると、低速の接続でも処理されます。同じポリシーには、「Do not apply during periodic background processing」（バックグラウンドでは更新せず、変更は次のログオンか再起動から）と、「Process even if the Group Policy objects haven't changed」（変更がなくても再適用）の選択肢もあります。[[13]](#ch48-ref-13) 低速リンクの条件、設定の取得、イベント時の実行、本体へのアクセスは、別々に検査します。速度の設定を変えても、ACL や共有の可用性は修復されません。

<a id="ch48-server-version" name="ch48-server-version"></a>

### 3.3 Windows Server 2025 での状態

前提：[2.3.2 GPT の配置](#ch48-script-storage-6b43342)、[3.1 スクリプトのランタイム](#ch48-script-runtimes)

グループポリシーの Scripts 拡張（`gpscript.dll`、CSE の GUID `{42B5FAAE-6536-11d2-AE5A-0000F87571E3}`）と、`scripts.ini`・`psscripts.ini` による GPT 内の保存形式（公開仕様 `[MS-GPSCR]`[[17]](#ch48-ref-17)）は、Windows Server 2025 でも変更なく維持されています。OS 側のランタイムの変更は[3.1節](#ch48-script-runtimes)のとおりです。

<a id="ch48-values" name="ch48-values"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.5 順序と同期](#ch48-script-order)、[2.6 ログオンスクリプトの遅延と待ち時間](#ch48-script-timing)、[2.7 実行ポリシーとコードの信頼](#ch48-script-trust)、[3.2 ネットワークとキャッシュ](#ch48-script-network)

本章で扱う主なポリシー値・レジストリ保存先・既定値・上限を次の表にまとめます。`Scripts.admx` の設定は `SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` に、`GroupPolicy.admx` のログオンスクリプト開始遅延は `SOFTWARE\Policies\Microsoft\Windows\System` に分かれて保存されるため、確認時は設定に対応するキーを調べます[[5]](#ch48-ref-5)[[7]](#ch48-ref-7)[[10]](#ch48-ref-10)[[13]](#ch48-ref-13)。

| 項目 | 保存先・識別子 | 既定値・範囲 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| Scripts CSE GUID | `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{42B5FAAE-6536-11d2-AE5A-0000F87571E3}` | `gpscript.dll` | [2.3.2節](#ch48-script-storage-6b43342) | [2.3.3節](#ch48-observe-scripts-cse-registration) |
| スクリプト全体の最大待ち時間 | `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` の `MaxGPOScriptWait` | 未構成・無効：合計 600秒（10分）。有効：1〜32,000秒（`0` は無期限待ち） | [2.6.2節](#ch48-script-timing-ff543e6) | [2.5.5節](#ch48-observe-logon-script-sync) |
| Group Policy 処理全体の上限 | GPSvc の処理タイムアウト | 60分（変更不可） | [2.6.2節](#ch48-script-timing-ff543e6) | — |
| ログオンスクリプトの開始遅延 | `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` の `EnableLogonScriptDelay`・`AsyncScriptDelay` | 未構成のとき：ポリシーの説明では 5分（[4.6.1節](#ch48-screen-verify-42-07-a-section)の計測では 7〜26秒で開始）。無効：`EnableLogonScriptDelay=0`（即時）。有効：0〜1,000分 | [2.6.1節](#ch48-script-timing-2b578a4) | [4.6.1節](#ch48-screen-verify-42-07-a-section)、[2.5.5節](#ch48-observe-logon-script-sync) |
| 起動スクリプトの同期制御 | `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` の `RunStartupScriptSync` | 未構成・無効：同期（順次実行、`1` 相当）。「Run startup scripts asynchronously」有効時：`0`（非同期） | [2.5.2節](#ch48-script-order-9715c83) | [4.5.2節](#ch48-screen-verify-42-06-section)、[2.5.5節](#ch48-observe-logon-script-sync) |
| ログオンスクリプトの同期制御 | `HKLM` / `HKCU` の `SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` の `RunLogonScriptSync` | 未構成・無効：非同期（`0` 相当）。有効：`1`（Explorer 起動前に完了待ち。HKLM が HKCU に優先） | [2.5.3節](#ch48-script-order-17c8b80) | [2.5.5節](#ch48-observe-logon-script-sync) |
| PowerShell スクリプトの優先順序 | `SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` の `RunComputerPSScriptsFirst`（HKLM）/ `RunUserPSScriptsFirst`（HKLM・HKCU） | 未構成：従来スクリプトの後。有効：`1`（各 GPO 内で PowerShell が先） | [2.5.1節](#ch48-script-order-4d46815) | [4.5.1節](#ch48-screen-verify-42-05-a-section) |
| スクリプト実行画面の表示制御 | `SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` の `HideStartupScripts`・`HideShutdownScripts`（`HKLM`）、`HideLogonScripts`・`HideLogoffScripts`（`HKCU`） | 未構成：非表示。表示ポリシー有効時：`0`（非同期起動スクリプトは Vista 以降常に非表示） | [2.5.4節](#ch48-script-order-3023d44) | [2.5.5節](#ch48-observe-logon-script-sync) |
| Windows PowerShell 実行ポリシー | `SOFTWARE\Policies\Microsoft\Windows\PowerShell`（HKLM・HKCU）の `EnableScripts`・`ExecutionPolicy` | 全スコープ `Undefined` 時の既定：Windows クライアントは `Restricted`、Windows Server は `RemoteSigned` | [2.7節](#ch48-script-trust) | [4.7.1節](#ch48-screen-verify-42-08-a-section)、[2.7.2節](#ch48-observe-ps-execpolicy-list) |
| Scripts CSE の処理条件 | `HKLM\SOFTWARE\Policies\Microsoft\Windows\Group Policy\{42B5FAAE-6536-11d2-AE5A-0000F87571E3}`（`NoSlowLink`・`NoBackgroundPolicy`・`NoGPOListChanges`） | 低速リンク（既定しきい値 500 kbps）での処理許可、バックグラウンド更新抑止、変更なし時の再処理を制御 | [2.3.6節](#ch48-script-storage-a629e8a)、[3.2節](#ch48-script-network) | [2.3.3節](#ch48-observe-scripts-cse-registration) |

<a id="ch48-hands-on" name="ch48-hands-on"></a>

## 4. 実機で確かめる：スクリプトの登録・実行・遅延の動作

<a id="ch48-ho-tools" name="ch48-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、GPMC（`gpmc.msc`）、イベントビューアー、PowerShell（GroupPolicy モジュールのコマンドと、`Get-ExecutionPolicy -List`）です。GPO の作成・登録には Domain Admins 相当の権限、外部スクリプト共有 `\\srv01\Scripts` の用意には `srv01` の管理者権限が必要です。複数の機能にまたがるグループポリシーの症状は、[第70章 3.7節](70-troubleshooting-diagnostics.md#ch70-group-policy-triage)から切り分けられます。

試験用オブジェクト・一時ファイルと、状態を変える操作の影響・戻し方を次の表にまとめます。

| 試験用オブジェクト・一時ファイル | 種類 | 作成・使用する節 | 片付ける節・方法 |
|---|---|---|---|
| 試験用 GPO（`Test-Scripts`・`Test-LogonScriptDelay` など） | 試験用 OU にリンクする GPO | [4.2節](#ch48-observe-script-storage)・[4.3節](#ch48-observe-script-events)・[4.4節](#ch48-observe-script-selection)・[4.5節](#ch48-observe-script-order)・[4.6節](#ch48-observe-script-timing)・[4.7節](#ch48-observe-script-trust)・[4.8節](#ch48-script-diagnosis) | 各確認後にリンク解除・`Remove-GPO` で削除 |
| `C:\Scripts\Logs`（`events.log`・`order.log`・`s.log`・`delay.csv`・`run.log`） | クライアント上の検証ログ出力先 | [4.3節](#ch48-observe-script-events)・[4.4節](#ch48-observe-script-selection)・[4.5節](#ch48-observe-script-order)・[4.6節](#ch48-observe-script-timing)・[4.8節](#ch48-script-diagnosis) | 確認後に `Remove-Item 'C:\Scripts' -Recurse -Force` で削除 |
| `$env:TEMP\unsigned.ps1` | 未署名スクリプト確認用の一時ファイル | [4.7.1節](#ch48-screen-verify-42-08-a-section) | [4.7.1節](#ch48-screen-verify-42-08-a-section)末尾で削除 |
| 外部共有 `\\srv01\TestScripts`（`ext-check.cmd`）・試験用タスク `ExtCheck`・`C:\Temp\script-ran.txt` | 外部 UNC 起動スクリプトの権限確認用共有、クライアント端末で `SYSTEM` として実行するタスク、出力ファイル | [4.2.2節](#ch48-screen-verify-42-03-a-section) | [4.2.2節](#ch48-screen-verify-42-03-a-section)末尾で共有・フォルダー・タスク・出力ファイルを削除 |

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| GPO に登録したスクリプトと実行条件（[4.2節](#ch48-observe-script-storage)・[4.3節](#ch48-observe-script-events)・[4.4節](#ch48-observe-script-selection)・[4.5節](#ch48-observe-script-order)・[4.6節](#ch48-observe-script-timing)・[4.7節](#ch48-observe-script-trust)） | 起動やサインインの際にスクリプトが実行されます。実行順や同期の設定によっては、処理の完了を待つため起動やサインインに時間がかかります。| 元の登録内容と実行順を控え、対象を試験用 OU に限定します。試験後に試験用 GPO のリンク解除または削除・設定の未構成化を行い、該当の起動やサインインで実行記録を確認します。スクリプトが出力したログファイル（`C:\Scripts\Logs\*.log`、`C:\Scripts\Logs\delay.csv`、`$env:TEMP\unsigned.ps1` など）はポリシーとは別に削除します。|
| 外部スクリプト共有の共有 ACL・NTFS ACL の変更（[4.2.2節](#ch48-screen-verify-42-03-a-section)） | 共有 `TestScripts` へのコンピューターアカウント（`client01$`）の読み取り／実行権限の有無により、外部 UNC 起動スクリプトの実行成否が変わります。| 確認後に `srv01` から共有 `TestScripts` と `C:\TestScripts` フォルダーを削除し、`client01` 上の試験用タスク `ExtCheck` と `C:\Temp\script-ran.txt` を削除します。|

<a id="ch48-observe-script-storage" name="ch48-observe-script-storage"></a>

### 4.2 スクリプトの登録と SYSVOL のファイルを確認する

[エディターで登録したスクリプト](#ch48-script-storage)は、GPT 内に本体を置いた場合はファイル名だけが `scripts.ini`・`psscripts.ini` に記録され、外部共有に置いた場合は本体ファイルを含まず完全な UNC パスが記録されます。エディターの表示と GPT 配下の実ファイルを突き合わせて確かめます。

<a id="ch48-screen-verify-42-02-a-section" name="ch48-screen-verify-42-02-a-section"></a>

#### 4.2.1 Startup の Scripts タブ

ドメイン GPO は、[編集ツールの区別](#ch48-script-storage-5cd68c8)のとおり GPMC の `Edit`（編集）から [Group Policy Management Editor](../GLOSSARY.md#term-gpo-editor) を開いて確認・編集します。Computer Configuration の Windows Settings に Startup/Shutdown、User Configuration の Windows Settings に Logon/Logoff の設定があります。4つのイベントのプロパティには「Scripts」と「PowerShell Scripts」の2つのタブがあり、それぞれ別の一覧と順序を持ちます（[画面48-15a](#ch48-screen-verify-42-02-a)・[画面48-15b](#ch48-screen-verify-42-02-b)）。2種類の間の順序は、既定では PowerShell スクリプトが後です（[2.5.1節](#ch48-script-order-4d46815)）。[[5]](#ch48-ref-5)

```powershell
# 管理端末からGPMCを起動して対象GPOを開く
gpmc.msc
```

<a id="ch48-screen-verify-42-02-a" name="ch48-screen-verify-42-02-a"></a>

![画面48-15a Startup の Scripts タブ](../images/captures/VERIFY-48-02-a.png)

**画面48-15a**　Startup の Scripts タブ

<a id="ch48-screen-verify-42-02-b" name="ch48-screen-verify-42-02-b"></a>

![画面48-15b Startup の PowerShell Scripts タブ（実行順の選択欄を開いたところ）](../images/captures/VERIFY-48-02-b.png)

**画面48-15b**　Startup の PowerShell Scripts タブ（実行順の選択欄を開いたところ）

<a id="ch48-screen-verify-42-02-c" name="ch48-screen-verify-42-02-c"></a>

![画面48-15c Show Files で開いた Startup フォルダー](../images/captures/VERIFY-48-02-c.png)

**画面48-15c**　Show Files で開いた Startup フォルダー

<a id="ch48-screen-verify-42-02-d" name="ch48-screen-verify-42-02-d"></a>

![画面48-15d Logon の Scripts タブ](../images/captures/VERIFY-48-02-d.png)

**画面48-15d**　Logon の Scripts タブ

GPMC で GPO を `Edit`（編集）から開き、Computer Configuration > Policies > Windows Settings > Scripts (Startup/Shutdown) の Startup を開くと、[画面48-15a](#ch48-screen-verify-42-02-a)と[画面48-15b](#ch48-screen-verify-42-02-b)が表示されます。[画面48-15a](#ch48-screen-verify-42-02-a)は「Scripts」タブで、見出しは「Startup Scripts for」に続けて GPO の名前が入ります。一覧に `legacy.cmd` と `\\srv01\Scripts\ext.cmd` の2件があり（日本語のフォントでは `\` が `¥` と表示されます）、右に Up、Down、Add…、Edit…、Remove のボタン、下に「Show Files…」があります。GPO の中の本体は名前だけ、外部の本体は完全な UNC パスで表示されます（[2.3.4節](#ch48-script-storage-dff1186)）。[画面48-15b](#ch48-screen-verify-42-02-b)は同じダイアログの「PowerShell Scripts」タブで、一覧に `event-log.ps1`（Parameters は `Startup`）があります。「For this GPO, run scripts in the following order:」の選択欄を開くと、「Not configured」「Run Windows PowerShell scripts first」「Run Windows PowerShell scripts last」の3つが選べます。この例では「Not configured」のままです。この選択欄が、2.5.1節のポリシーをこの GPO の中だけ上書きする設定になります。[[5]](#ch48-ref-5)

「Show Files…」を押すと、[画面48-15c](#ch48-screen-verify-42-02-c)のように、GPT の Machine > Scripts > Startup がエクスプローラーで開き、`event-log` と `legacy` の2つがあります。GPO の中の本体は、GPT の一部として保存されます。User Configuration > Policies > Windows Settings > Scripts (Logon/Logoff) の Logon を開くと、「Scripts」タブの一覧に `legacy.cmd` が表示されます（[画面48-15d](#ch48-screen-verify-42-02-d)）。タブの構成は Startup と同じで、一覧はイベントごと、種類ごとに分かれて管理されます。

<a id="ch48-screen-verify-42-03-a-section" name="ch48-screen-verify-42-03-a-section"></a>

#### 4.2.2 GPT の Scripts フォルダー

[2.3.2節](#ch48-script-storage-6b43342)で示した GPT 内の配置を実機で確かめます。従来のスクリプトは `scripts.ini`、PowerShell スクリプトの登録は同じ `Scripts` フォルダーの `psscripts.ini` に入ります（[画面48-16a](#ch48-screen-verify-42-03-a)・[画面48-16b](#ch48-screen-verify-42-03-b)）。書式は公開仕様[[17]](#ch48-ref-17)にありますが、登録の変更はエディターで進めます。直接書き換えると、バージョンや拡張情報と食い違うおそれがあるためです（[2.3.6節](#ch48-script-storage-a629e8a)）。

```powershell
$gpoId = (Get-GPO -Name 'Test-Scripts').Id.ToString('B')
$gptPath = "\\dc01.ad.example.com\SYSVOL\ad.example.com\Policies\$gpoId"
Get-ChildItem -LiteralPath $gptPath -Recurse -Force -Name
Get-ChildItem -LiteralPath $gptPath -Recurse -Force -Include 'scripts.ini','psscripts.ini' | ForEach-Object {
    "=== $($_.FullName) ==="
    Get-Content -LiteralPath $_.FullName
}
```

<a id="ch48-screen-verify-42-03-a" name="ch48-screen-verify-42-03-a"></a>

![画面48-16a GPT の Scripts フォルダー](../images/captures/VERIFY-48-03-a.png)

**画面48-16a**　GPT の Scripts フォルダー

<a id="ch48-screen-verify-42-03-b" name="ch48-screen-verify-42-03-b"></a>

![画面48-16b scripts.ini と psscripts.ini](../images/captures/VERIFY-48-03-b.png)

**画面48-16b**　scripts.ini と psscripts.ini

Startup と Logon にそれぞれ従来のスクリプトと PowerShell スクリプトを1つずつ、Startup にはさらに外部の共有のスクリプトを登録した GPO について、GPT を `Get-ChildItem -LiteralPath <GPTのパス> -Recurse -Force -Name` で一覧すると、[画面48-16a](#ch48-screen-verify-42-03-a)のようになります。`scripts.ini` と `psscripts.ini` には隠し属性が付いているので、`-Force` を付けないと一覧に出ません。`Machine\Scripts` の下には `Shutdown` フォルダー、`Startup` フォルダー、`psscripts.ini`、`scripts.ini`、`Startup\event-log.ps1`、`Startup\legacy.cmd` があり、`User\Scripts` の下には `Logoff` フォルダー、`Logon` フォルダー、`psscripts.ini`、`scripts.ini`、`Logon\event-log.ps1`、`Logon\legacy.cmd` があります。Startup はコンピューター側、Logon はユーザー側にあります。Shutdown と Logoff には何も登録していないので、そのフォルダーは空で、ini にも節はありません。

[画面48-16b](#ch48-screen-verify-42-03-b)は、この4つの ini の内容を表示したものです（どのファイルも先頭に空行があります）。`Machine\Scripts\scripts.ini` は `[Startup]` に `0CmdLine=legacy.cmd`、`0Parameters=`、`1CmdLine=\\srv01\Scripts\ext.cmd`、`1Parameters=` を持ち、`Machine\Scripts\psscripts.ini` は `[Startup]` に `0CmdLine=event-log.ps1` と `0Parameters=Startup` を持ちます。`User\Scripts` の2つは `[Logon]` の下で、`scripts.ini` が `legacy.cmd`、`psscripts.ini` が `event-log.ps1`（Parameters は `Logon`）です。節の名前がイベント、先頭の数字が一覧の順（[画面48-15a](#ch48-screen-verify-42-02-a)の順と同じ）を表します。従来のスクリプトと PowerShell スクリプトでファイルが分かれ、GPT の中の本体は名前だけ、外部のスクリプトは完全なパスで記録されます。

外部の UNC 共有に置いた起動スクリプトは、クライアント起動時にコンピューターアカウント（`SYSTEM`／`CLIENT01$`）としてネットワーク経由で読み込まれるため、共有 ACL と NTFS ACL の両方にコンピューターアカウントの読み取り権限が要ります（[2.3.4節](#ch48-script-storage-dff1186)）。`srv01` に外部共有 `TestScripts`（本体 `ext-check.cmd`）を用意し、`CLIENT01$` に権限を付けない状態（`[Test 1]`）と、共有 `Read`＋NTFS `ReadAndExecute` を付与した状態（`[Test 2]`）で `client01` のコンピューターアカウントから実行した結果を比べます（[画面48-17](#ch48-screen-verify-48-30)）。

> [!WARNING]
> ファイルサーバー（`srv01`）上に試験共有とフォルダーを作成して共有 ACL・NTFS ACL を変更します。検証環境で実行し、確認後に必ず共有・フォルダーとクライアント側の出力ファイルを削除してください。

起動スクリプトと同じくコンピューターアカウントで UNC のスクリプトを読み込ませるため、次の確認コマンドの例では、クライアント端末に `SYSTEM` で動く試験用のタスク `ExtCheck` を作り、手動で起動します。出力ファイルは、スクリプトを実行したクライアント端末の `C:\Temp` に書かれます。

確認コマンドの例：

```powershell
# [Test 1] ファイル サーバー（srv01）：共有を作成する（BUILTIN\Administrators と SYSTEM だけに許可し、CLIENT01$・Authenticated Users には許可しない）
New-Item -Path 'C:\TestScripts' -ItemType Directory -Force | Out-Null
'@echo %DATE% %TIME% %USERNAME%>>C:\Temp\script-ran.txt' | Set-Content 'C:\TestScripts\ext-check.cmd' -Encoding Ascii
New-SmbShare -Name 'TestScripts' -Path 'C:\TestScripts' -FullAccess 'BUILTIN\Administrators' | Out-Null
icacls 'C:\TestScripts' /inheritance:r /grant 'BUILTIN\Administrators:(OI)(CI)F' 'NT AUTHORITY\SYSTEM:(OI)(CI)F' | Out-Null
```

```powershell
# [Test 1] クライアント端末（client01、管理者の PowerShell）：SYSTEM（CLIENT01$）として UNC のスクリプトを実行する
New-Item -Path 'C:\Temp' -ItemType Directory -Force | Out-Null
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/c \\srv01.ad.example.com\TestScripts\ext-check.cmd'
Register-ScheduledTask -TaskName 'ExtCheck' -Action $action -User 'NT AUTHORITY\SYSTEM' -RunLevel Highest -Force | Out-Null
Start-ScheduledTask -TaskName 'ExtCheck'
Start-Sleep -Seconds 10
(Get-ScheduledTaskInfo -TaskName 'ExtCheck').LastTaskResult   # 0 以外：スクリプトを読み込めない
Test-Path 'C:\Temp\script-ran.txt'                       # False：出力ファイルは作られない
```

```powershell
# [Test 2] ファイル サーバー（srv01）：CLIENT01$（または AD\Domain Computers）に共有 Read と NTFS ReadAndExecute を付与する
Grant-SmbShareAccess -Name 'TestScripts' -AccountName 'AD\CLIENT01$' -AccessRight Read -Force | Out-Null
icacls 'C:\TestScripts' /grant 'AD\CLIENT01$:(OI)(CI)RX' | Out-Null
```

```powershell
# [Test 2] クライアント端末（client01、管理者の PowerShell）：同じタスクをもう一度実行し、出力ファイルを読む
Start-ScheduledTask -TaskName 'ExtCheck'
Start-Sleep -Seconds 10
(Get-ScheduledTaskInfo -TaskName 'ExtCheck').LastTaskResult   # 0：成功
Get-Content 'C:\Temp\script-ran.txt'                     # 日時と CLIENT01$ が記録される

# 後片付け（client01）：試験用タスクと出力ファイルを削除する
Unregister-ScheduledTask -TaskName 'ExtCheck' -Confirm:$false
Remove-Item -Path 'C:\Temp\script-ran.txt' -Force -ErrorAction SilentlyContinue
```

```powershell
# 後片付け（srv01）：共有とフォルダーを削除する
Remove-SmbShare -Name 'TestScripts' -Force
Remove-Item -Path 'C:\TestScripts' -Recurse -Force
```

<a id="ch48-screen-verify-48-30" name="ch48-screen-verify-48-30"></a>

![画面48-17 外部 UNC 共有のコンピューター アカウント読み取り権限の有無による起動スクリプト実行の前後比較](../images/captures/VERIFY-48-30.png)

**画面48-17**　外部 UNC 共有のコンピューター アカウント読み取り権限の有無による起動スクリプト実行の前後比較

| 条件 | 共有 ACL・NTFS ACL | `\\srv01…\TestScripts\ext-check.cmd` の実行 | `C:\Temp\script-ran.txt` |
| --- | --- | --- | --- |
| `[Test 1]`（権限なし） | `BUILTIN\Administrators`・`SYSTEM` のみ（`CLIENT01$`・`Authenticated Users` なし） | `Access is denied`（`Get-ChildItem` も `UnauthorizedAccessException: Access is denied`） | なし（`absent`） |
| `[Test 2]`（権限付与後） | 共有 `Read`＋NTFS `ReadAndExecute` を `CLIENT01$` に付与 | `runs successfully` | `2026/12/02 14:08:03.91 CLIENT01$` を出力 |

[画面48-17](#ch48-screen-verify-48-30)の `[Test 1]` では、共有・NTFS ともに `CLIENT01$`（および `Authenticated Users`）を含めないため、コンピューターアカウントからの起動スクリプト呼び出し `\\srv01.ad.example.com\TestScripts\ext-check.cmd` は `Access is denied` で失敗し、`C:\Temp\script-ran.txt` も作られません。`[Test 2]` で `Grant-SmbShareAccess` による共有 `Read` と NTFS の `ReadAndExecute` を `CLIENT01$` に付与すると、同じ呼び出しが成功し、`C:\Temp\script-ran.txt` に `2026/12/02 14:08:03.91 CLIENT01$` が記録されます。確認後は、ファイルサーバーの試験用の共有とフォルダー、クライアント端末の試験用タスクと出力ファイルを削除してください。

<a id="ch48-observe-script-events" name="ch48-observe-script-events"></a>

### 4.3 イベントごとの実行アカウントをログで確認する

> [!WARNING]
> この手順は試験用 GPO をクライアントの試験用 OU にリンクし、ログ出力フォルダーへ `Authenticated Users` の書き込み権限を付与します。GPO 作成・リンク権限とクライアント端末のローカル管理者権限を使い、試験用 OU で実行したうえで、確認後に GPO を削除し `C:\Scripts` フォルダーも削除して元に戻してください。

[4つのイベントの実行主体](#ch48-script-events)は、起動・シャットダウンが `NT AUTHORITY\SYSTEM`、ログオン・ログオフがサインインした利用者であり、確認用のシェルで `whoami` を実行した管理者のアカウントとは異なります。スクリプト自身が出力したログで各イベントの実行アカウントを確かめます。

<a id="ch48-screen-verify-42-01-b-section" name="ch48-screen-verify-42-01-b-section"></a>

#### 4.3.1 4つのイベントのログと実行主体

[4つのイベント（Startup・Shutdown・Logon・Logoff）](#ch48-script-events)に、時刻・イベント名・実行アカウント・PowerShell バージョンを 1行ずつ `events.log` へ書き出すスクリプト（`event-log.ps1`）を登録します。この試験用 GPO（`Test-Scripts`）をクライアントの試験用 OU にリンクして動作を確かめ、確認後はリンクを解除して GPO と出力フォルダーを削除してください。クライアント端末では事前に対象フォルダーを作成して `Authenticated Users` に書き込みを許可し、一般ユーザー（ローカルの管理者ではないアカウント）でサインイン・サインアウトと再起動を繰り返した後に `events.log` とイベントビューアー（`eventvwr.msc`）の記録を照合します。

確認コマンドの例：

```powershell
# クライアント端末で事前に出力先フォルダーを作成（Logon/Logoff の一般ユーザーも追記できるよう許可）
New-Item -ItemType Directory -Path 'C:\Scripts\Logs' -Force | Out-Null
icacls 'C:\Scripts\Logs' /grant 'NT AUTHORITY\Authenticated Users:(OI)(CI)(M)' | Out-Null

# GPO の各イベントに登録する event-log.ps1 の内容（引数に Startup / Shutdown / Logon / Logoff を指定）
# param([string]$EventName)
# "$(Get-Date -Format o) $EventName $(whoami) $($PSVersionTable.PSVersion)" |
#     Out-File -FilePath 'C:\Scripts\Logs\events.log' -Append -Encoding utf8

# サインイン・再起動後に記録された events.log と現在のシェル主体を確認
Get-Content -LiteralPath 'C:\Scripts\Logs\events.log'
whoami
```

スクリプト GPO をリンクする前の初期状態で、クライアント端末の `GroupPolicy/Operational` ログ（`4016`・`5016`）をイベントビューアーで絞り込んだ画面が[画面48-18a](#ch48-screen-verify-42-01-b-ev)、`State\Machine\Scripts\Startup` レジストリ状態と合わせた PowerShell 確認例が[画面48-18b](#ch48-screen-verify-42-01-b)です。イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` の両方で使える XPath 1.0 式は次のとおりです。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[(EventID=4016 or EventID=5016)]]
```

```powershell
# クライアント端末の GroupPolicy/Operational ログ（4016・5016）と Startup スクリプト登録状態を確認（画面48-18b）
Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' -FilterXPath "*[System[(EventID=4016 or EventID=5016)]]" -MaxEvents 10 |
    Select-Object TimeCreated, Id, @{n='Extension';e={($_.Message -split "`r?`n" | Select-Object -First 1)}} | Format-Table -AutoSize
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\State\Machine\Scripts\Startup\0\0' -ErrorAction SilentlyContinue |
    Select-Object Script,Parameters,ExecTime | Format-List
```

<a id="ch48-screen-verify-42-01-b-ev" name="ch48-screen-verify-42-01-b-ev"></a>

![画面48-18a イベントビューアーで見た GroupPolicy/Operational ログ（4016・5016）の一覧](../images/captures/VERIFY-48-01-b-ev.png)

**画面48-18a**　イベントビューアーで見た GroupPolicy/Operational ログ（4016・5016）の一覧

<a id="ch48-screen-verify-42-01-b" name="ch48-screen-verify-42-01-b"></a>

![画面48-18b GroupPolicy/Operational ログ（4016・5016）と Machine\Scripts\Startup 状態の確認](../images/captures/VERIFY-48-01-b.png)

**画面48-18b**　GroupPolicy/Operational ログ（4016・5016）と Machine\Scripts\Startup 状態の確認

`events.log` に記録される 4つのイベントの実行主体と、スクリプト GPO をリンクする前の初期状態（[画面48-18a](#ch48-screen-verify-42-01-b-ev)・[画面48-18b](#ch48-screen-verify-42-01-b)）を整理すると、次のようになります（スクリプト GPO 適用後の実行イベント `4018`・`5018` は[画面48-24b](#ch48-screen-verify-42-09-b)・[画面48-24c](#ch48-screen-verify-42-09-b-prop)で確認します）。

| 対象・イベント | 実行主体・確認先 | 主な記録内容 | ここから分かること |
|---|---|---|---|
| `Startup` / `Shutdown`（`events.log`） | `NT AUTHORITY\SYSTEM`（PowerShell `5.1`） | 起動・シャットダウン時に `SYSTEM` コンテキストで実行 | コンピューター構成のスクリプトは `SYSTEM` で動く（ネットワーク時はコンピューターアカウント） |
| `Logon` / `Logoff`（`events.log`） | サインインした一般ユーザー（PowerShell `5.1`） | サインイン・サインアウト時に利用者のトークンで実行 | ユーザー構成のスクリプトは管理者権限を持たず、利用者のアクセス許可で動く |
| `GroupPolicy/Operational` と `State\Machine\Scripts\Startup`（[画面48-18a](#ch48-screen-verify-42-01-b-ev)・[画面48-18b](#ch48-screen-verify-42-01-b)） | `4016`（開始）・`5016`（完了）および `Group Policy\State` | GPO 拡張ごとの処理開始・完了時刻と所要時間、`Startup` スクリプト未構成時は `State\Machine\Scripts\Startup\0\0` が空 | スクリプト GPO を適用した前後で、CSE 処理イベント（`4016`/`5016`）と端末側 `State` キーへの登録有無を突き合わせられる |

`events.log` では、通常は `Logoff` → `Shutdown` → `Startup` → `Logon` の順に並びますが、GPO をリンクした直後の最初の起動では `Logon` が `Startup` より先に記録されることがあります。クライアント既定の非同期処理では起動スクリプトがサインインより先に終わるとは限らないためです。`Get-Content` に続く `whoami` が表示するのはログを読み取ったシェルの主体であり、各イベントの実行主体はログ各行の列で判断します。

<a id="ch48-observe-script-selection" name="ch48-observe-script-selection"></a>

### 4.4 ポリシー更新とサインイン後の実行記録を確認する

[登録を更新する処理とコードを実行する契機](#ch48-script-selection)は別です。[画面48-19a](#ch48-screen-verify-42-04-a)と[画面48-19b](#ch48-screen-verify-42-04-b)では、ポリシーの更新だけを行った時点と、再度サインインした時点でスクリプトのログを比べます。

<a id="ch48-screen-verify-42-04-a-section" name="ch48-screen-verify-42-04-a-section"></a>

#### 4.4.1 gpupdate /force の前後の行数

スクリプトが記録した `events.log` の行数を、`gpupdate /force`（[バックグラウンド更新](#ch48-script-selection-2c46354)に相当する再取得）の前後と再サインイン後で比べます（`gpupdate /force` は対象端末でポリシーの再取得と再適用を行いますが、登録済みスクリプトそのものは起動しません）。

```powershell
(Get-Content -LiteralPath 'C:\Scripts\Logs\events.log').Count
gpupdate /force
(Get-Content -LiteralPath 'C:\Scripts\Logs\events.log').Count
```

<a id="ch48-screen-verify-42-04-a" name="ch48-screen-verify-42-04-a"></a>

![画面48-19a gpupdate /force の前後の行数](../images/captures/VERIFY-48-04-a.png)

**画面48-19a**　gpupdate /force の前後の行数

<a id="ch48-screen-verify-42-04-b" name="ch48-screen-verify-42-04-b"></a>

![画面48-19b サインインし直した後の行数](../images/captures/VERIFY-48-04-b.png)

**画面48-19b**　サインインし直した後の行数

[4.3.1節](#ch48-screen-verify-42-01-b-section)と同じ GPO が適用されたクライアントで、一般ユーザーのセッションから `events.log` の行数（`Get-Content` の結果の `.Count`）を数え、`gpupdate /force` の前後と、サインインし直した後で比べると、[画面48-19a](#ch48-screen-verify-42-04-a)と[画面48-19b](#ch48-screen-verify-42-04-b)のようになります。[画面48-19a](#ch48-screen-verify-42-04-a)では、実行前の行数が2（`Logon` と `Startup`）で、`gpupdate /force` を2回続けて実行し、どちらも `Computer Policy update has completed successfully.` と `User Policy update has completed successfully.` と表示された後でも、2 のままです。[画面48-19b](#ch48-screen-verify-42-04-b)は、サインアウトしてサインインし直した後で、行数が 4 になり、`Logoff`（13:09:10）と新しい `Logon`（13:09:35）の行が増えています。更新が成功してもスクリプトは実行されず、実行は対応するイベントで決まることが確認できます。

<a id="ch48-observe-script-order" name="ch48-observe-script-order"></a>

### 4.5 スクリプトの順序と同期による違いを確認する

> [!WARNING]
> この手順は GPO のスクリプト順序・非同期設定を変更してクライアントを再起動します。GPO 編集権限と試験用 OU を使い、確認後は両方のポリシーを未構成に戻して `order.log`・`s.log` を削除してください。

[スクリプトの実行順序と同期](#ch48-script-order)には、各 GPO 内で従来のスクリプトと PowerShell スクリプトのどちらを先に動かすかという順序設定と、複数の起動スクリプトで前の処理の完了を待つか並行実行するかという同期設定の 2つの軸があります。それぞれのポリシーを切り替えて実行時刻の記録を比較します。

<a id="ch48-screen-verify-42-05-a-section" name="ch48-screen-verify-42-05-a-section"></a>

#### 4.5.1 既定の順序

1つの GPO の Startup にある `Scripts` タブへ `legacy.cmd`、`PowerShell Scripts` タブへ `ps.ps1` を登録し、どちらも開始時刻を `order.log` に書き出すようにします。「Run Windows PowerShell scripts first at computer startup, shutdown」を有効にする前後で再起動し、[GPO 内順序の変化](#ch48-script-order-4d46815)を `order.log` とレジストリ値で確かめます。ポリシー変更と再起動を伴うため試験用 OU で実施し、確認後は未構成に戻してください。

確認コマンドの例：

```powershell
# GPO の Startup に登録するスクリプト例
# legacy.cmd: @echo %TIME% StartupCmd>>C:\Scripts\Logs\order.log
# ps.ps1:     "$((Get-Date).ToString('HH:mm:ss.fff')) StartupPS" | Out-File 'C:\Scripts\Logs\order.log' -Append -Encoding utf8

Get-Content -LiteralPath 'C:\Scripts\Logs\order.log'
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name RunComputerPSScriptsFirst -ErrorAction SilentlyContinue
```

<a id="ch48-screen-verify-42-05-a" name="ch48-screen-verify-42-05-a"></a>

![画面48-20a 既定の順序](../images/captures/VERIFY-48-05-a.png)

**画面48-20a**　既定の順序

[画面48-20a](#ch48-screen-verify-42-05-a)は有効にする前の記録で、`13:16:47.61 StartupCmd`、`13:16:49.685 StartupPS` と、従来のスクリプトが先、PowerShell が約2秒後に実行されています。

<a id="ch48-screen-verify-42-05-b" name="ch48-screen-verify-42-05-b"></a>

![画面48-20b PowerShell を先にした後](../images/captures/VERIFY-48-05-b.png)

**画面48-20b**　PowerShell を先にした後

[画面48-20b](#ch48-screen-verify-42-05-b)は有効にした後（`HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` の `RunComputerPSScriptsFirst` が `1` の状態）の記録で、`order.log` の下に `13:22:38.114 StartupPS`、`13:22:38.46 StartupCmd` が加わり、PowerShell が先に実行されています（差は約0.35秒）。順序はタブの並びではなくポリシーで決まります。この画面は GPO が1つなので、GPO をまたぐ順序は現れません。このポリシーが変えるのは、各 GPO の中の順序だけです。[[5]](#ch48-ref-5)

| PowerShell 先行設定（`RunComputerPSScriptsFirst`） | 各 GPO 内の実行順序 | 実測ログ（`order.log`）の例 |
|---|---|---|
| 未構成／無効（OFF：既定） | 従来のスクリプト → PowerShell スクリプト | `13:16:47.61 StartupCmd` → `13:16:49.685 StartupPS` |
| 有効（ON：`1`） | **PowerShell スクリプト → 従来のスクリプト** | `13:22:38.114 StartupPS` → `13:22:38.46 StartupCmd` |

<a id="ch48-screen-verify-42-06-section" name="ch48-screen-verify-42-06-section"></a>

#### 4.5.2 起動スクリプトの非同期・同期・未構成

開始時刻の記録、約 10秒の待機（`ping -n 11 127.0.0.1`）、終了時刻の記録を行う 2つのバッチファイル `a.cmd` と `b.cmd` を起動スクリプトに登録します。「Run startup scripts asynchronously」を `Enabled`・`Disabled`・未構成の順に切り替えて再起動し、[Startup の同期設定](#ch48-script-order-9715c83)による違いを確かめます（確認後は未構成へ戻してください）。

確認コマンドの例：

```powershell
# GPO の Startup に登録するバッチファイル例（b.cmd は先頭で 1 秒待機）
# a.cmd: @echo %TIME% A-start>>C:\Scripts\Logs\s.log & ping -n 11 127.0.0.1>nul & echo %TIME% A-end>>C:\Scripts\Logs\s.log
# b.cmd: @ping -n 2 127.0.0.1>nul & echo %TIME% B-start>>C:\Scripts\Logs\s.log & ping -n 11 127.0.0.1>nul & echo %TIME% B-end>>C:\Scripts\Logs\s.log

Get-Content -LiteralPath 'C:\Scripts\Logs\s.log'
```

<a id="ch48-screen-verify-42-06" name="ch48-screen-verify-42-06"></a>

![画面48-21 起動スクリプトの非同期・同期・未構成](../images/captures/VERIFY-48-06.png)

**画面48-21**　起動スクリプトの非同期・同期・未構成

[画面48-21](#ch48-screen-verify-42-06)は `s.log` の時刻を並べた結果です（`b.cmd` は同時書き込みの競合を避けるため先頭で1秒待機しています）。最初の4行は Enabled のときで、`13:38:04.42 A-start`、`13:38:05.62 B-start`、`13:38:15.95 A-end`、`13:38:16.26 B-end` と、A が終わる前に B が始まっています。次の4行は Disabled のときで、`13:41:31.13 A-start`、`13:41:41.33 A-end`、`13:41:42.56 B-start`、`13:41:52.71 B-end` と、A が終わってから B が始まります。最後の4行は未構成のときで、`13:44:56.01 A-start`、`13:45:06.32 A-end`、`13:45:07.57 B-start`、`13:45:17.68 B-end` と、Disabled と同じ順番になります。既定は同期（順番に実行）で、並行して動くのは Enabled のときだけです。[[5]](#ch48-ref-5)

| 設定の状態（`Run startup scripts asynchronously`） | `a.cmd` と `b.cmd` の動き | 実行順序と所要時間の特徴 |
|---|---|---|
| 未構成／無効（OFF：既定、`RunStartupScriptSync` 同期） | `A-start` → `A-end` → `B-start` → `B-end` | 1本目が終わってから 2本目が始まる（合計約 20秒） |
| 有効（ON：`RunStartupScriptSync = 0`、非同期） | `A-start` → **`B-start`** → `A-end` → `B-end` | 2本が並行して動き、全体時間は短くなるが共有リソース競合が起き得る |

<a id="ch48-observe-script-timing" name="ch48-observe-script-timing"></a>

### 4.6 ログオンスクリプトの開始時刻を確認する

> [!WARNING]
> この手順は `Configure Logon Script Delay` を切り替える試験用 GPO を試験用 OU にリンクします。GPO 作成・リンク権限を使い、確認後は GPO を削除して `gpupdate /target:computer /force` で既定に戻し、`delay.csv` を削除してください。

ログオン後にスクリプトが開始するまでの時間を、[遅延の設定](#ch48-script-timing)ごとに比べます。開始の遅延と、処理が終わるまでの待ち時間は別です。

同じ条件で測るには、1回のサインインについて、デスクトップの開始、スクリプトの先頭、スクリプトの終了の 3つの時刻を分けて記録し、デスクトップ表示から開始までの遅延とスクリプト自体の所要時間が混ざらないようにします。RDS など複数のユーザーが同時に使う端末では、`explorer.exe` の開始時刻を確認するときも対象のセッションを固定します。遅延設定の比較では、スクリプトの内容と実行するユーザーを変えず、設定が実際に届いたことを RSoP（[第45章 4.4節](45-rsop.md#ch45-gpresult)）で先に確かめます。

<a id="ch48-screen-verify-42-07-a-section" name="ch48-screen-verify-42-07-a-section"></a>

#### 4.6.1 3通りの設定での開始時刻の違いを確認する

[Configure Logon Script Delay](#ch48-script-timing-2b578a4) を未構成、`Disabled`、`Enabled`（`minute` = `2`）の 3通りに切り替えて再起動・サインインし、デスクトップの開始時刻（`explorer.exe` の `StartTime`）とログオンスクリプトの記録時刻を比較します。GPO の変更を伴うため試験用 OU に限定して実施し、確認後は未構成へ戻してください。あわせて、GPO に保存されたレジストリ値（`Get-GPRegistryValue`）と、計測前にクライアント端末の `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` へ反映された実効値の両方を確認します。

確認コマンドの例：

```powershell
# DC 側で試験用 GPO を作成して設定する例（例：Enabled・minute 2。確認後は Remove-GPO -Name 'Test-LogonScriptDelay'）
# New-GPO -Name 'Test-LogonScriptDelay' | New-GPLink -Target 'OU=TestClients,DC=ad,DC=example,DC=com'
# Set-GPRegistryValue -Name 'Test-LogonScriptDelay' -Key 'HKLM\Software\Policies\Microsoft\Windows\System' -ValueName 'EnableLogonScriptDelay' -Type DWord -Value 1
# Set-GPRegistryValue -Name 'Test-LogonScriptDelay' -Key 'HKLM\Software\Policies\Microsoft\Windows\System' -ValueName 'AsyncScriptDelay' -Type DWord -Value 2

# クライアント端末：計測前にコンピューター側ポリシーを反映し、HKLM の実効値を確認する
gpupdate /target:computer /force
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System' -ErrorAction SilentlyContinue |
    Select-Object EnableLogonScriptDelay, AsyncScriptDelay | Format-List

# クライアント端末：各サインイン後に explorer.exe の開始時刻と events.log 最終 Logon 行から delay.csv へ追記する例
# $sid = (Get-Process -Id $PID).SessionId
# $exp = (Get-Process explorer | Where-Object SessionId -eq $sid | Select-Object -First 1).StartTime
# $raw = (Select-String -Path 'C:\Scripts\Logs\events.log' -Pattern ' Logon ' | Select-Object -Last 1).Line
# $logTime = [datetime]::Parse(($raw -split ' ' | Select-Object -First 1))
# [pscustomobject]@{
#     Setting       = 'Enabled-2min'
#     ExplorerStart = $exp.ToString('HH:mm:ss')
#     LogonLine     = $logTime.ToString('HH:mm:ss')
#     Delay         = [int][math]::Round(($logTime - $exp).TotalSeconds)
# } | Export-Csv -Path 'C:\Scripts\Logs\delay.csv' -Append -NoTypeInformation

Import-Csv C:\Scripts\Logs\delay.csv | Format-Table Setting, ExplorerStart, LogonLine, Delay
Get-GPRegistryValue -Name 'Test-LogonScriptDelay' -Key 'HKLM\Software\Policies\Microsoft\Windows\System'
```

<a id="ch48-screen-verify-42-07-a" name="ch48-screen-verify-42-07-a"></a>

![画面48-22a 3通りの設定での開始時刻の比較](../images/captures/VERIFY-48-07-a.png)

**画面48-22a**　3通りの設定での開始時刻の比較

<a id="ch48-screen-verify-42-07-b" name="ch48-screen-verify-42-07-b"></a>

![画面48-22b Enabled（minute 2）にしたダイアログ](../images/captures/VERIFY-48-07-b.png)

**画面48-22b**　Enabled（minute 2）にしたダイアログ

<a id="ch48-screen-verify-42-07-c" name="ch48-screen-verify-42-07-c"></a>

![画面48-22c Disabled にしたダイアログ](../images/captures/VERIFY-48-07-c.png)

**画面48-22c**　Disabled にしたダイアログ

<a id="ch48-screen-verify-42-07-d" name="ch48-screen-verify-42-07-d"></a>

![画面48-22d Enabled のときに GPO に保存された値](../images/captures/VERIFY-48-07-d.png)

**画面48-22d**　Enabled のときに GPO に保存された値

<a id="ch48-screen-verify-42-07-e" name="ch48-screen-verify-42-07-e"></a>

![画面48-22e Windows 10 での 3通りの設定の比較](../images/captures/VERIFY-48-07-e.png)

**画面48-22e**　Windows 10 での 3通りの設定の比較

`Get-Process explorer` の `StartTime`（デスクトップのシェルが始まった時刻）と、ログオンスクリプトが `events.log` に書いた `Logon` の行の時刻を比べると、ログオンスクリプトが始まるまでの時間が確認できます。Windows 11 のクライアントでドメイン GPO の Configure Logon Script Delay を切り替えて測った結果が[画面48-22a](#ch48-screen-verify-42-07-a)です。`StartTime` と `Logon` 行の時刻は、未構成が 19:22:34 と 19:23:00（差 26秒）、`Disabled` が 19:26:38 と 19:27:07（差 28秒）、`Enabled`（`minute` = `2`）が 19:31:07 と 19:31:31（差 24秒）となり、この連続計測では 3通りとも約 25秒で開始されます。

[画面48-22b](#ch48-screen-verify-42-07-b)は Enabled にして `minute` を 2 にしたダイアログ、[画面48-22c](#ch48-screen-verify-42-07-c)は Disabled にしたダイアログです。Disabled では、Options の数値欄は無効（`minute: 0`）になります。Help には、未構成または既定では5分待ち、Disabled でログオン直後に実行し、`0` で遅延を無効化できる旨が記載されています。[画面48-22d](#ch48-screen-verify-42-07-d)は、Enabled（minute 2）の GPO に保存された値を `Get-GPRegistryValue` で取得した結果で、`EnableLogonScriptDelay` が `PolicyState: Set`・`Value: 1`・`Type: DWord`、`AsyncScriptDelay` が `PolicyState: Set`・`Value: 2`・`Type: DWord` です。Disabled のときは、`EnableLogonScriptDelay` が `Value: 0`、`AsyncScriptDelay` が `PolicyState: Delete` として保存されます。

一方、[画面48-22e](#ch48-screen-verify-42-07-e)は Windows 10 Enterprise LTSC（ビルド 19044）の端末でローカルグループポリシーを使って同じ 3通りを計測した結果です。未構成では 13:06:42 と 13:06:49 で 7秒、`Disabled` では 13:09:17 と 13:09:24 で 7秒、設定値が端末へ反映済みの `Enabled`（`minute` = `2`）では 13:10:38 と 13:12:38 で仕様どおり厳密に 120秒待機します。この `Enabled` のときのログオンスクリプトの開始と完了は、[画面48-24b](#ch48-screen-verify-42-09-b)の 4018（13:12:37）・5018（13:12:38）と 1秒以内で対応し、[画面48-24c](#ch48-screen-verify-42-09-b-prop)の 5018 は「Completed Logon script … in 1 seconds.」を示します。未構成のときは、Windows 11 と Windows 10 のどちらでも、ポリシーの説明にある 5分の待機が起きず、`Disabled` と同じ程度の時間で開始しています。この差の原因は、これらの計測からは特定できません。`Configure Logon Script Delay` はコンピューターの構成（`HKLM\SOFTWARE\Policies\Microsoft\Windows\System`）であるため、非同期フォアグラウンド処理の環境でドメイン GPO を変更した直後に 1回だけ再起動してすぐサインインすると、新しい値が端末側 `HKLM` に反映される前にサインインが進むことがあります。計測・確認の前には `gpupdate /target:computer /force` を実行し、端末側レジストリの `EnableLogonScriptDelay` と `AsyncScriptDelay` が意図した値へ更新されていることを確かめてください。

| `Configure Logon Script Delay` の状態 | レジストリ値（`Policies\Microsoft\Windows\System`） | 仕様上の動作 | 確認時の注意点（[画面48-22a](#ch48-screen-verify-42-07-a)／[画面48-22e](#ch48-screen-verify-42-07-e)） |
|---|---|---|---|
| 未構成（既定） | 値なし | ポリシーの説明では 5分待機後に開始 | 計測では Windows 11（ドメイン GPO）で 26秒、Windows 10 Enterprise LTSC（ローカルグループポリシー）で 7秒で開始し、5分の待機は起きない。端末側 `HKLM` に値が残っていないことを確認したうえで開始時刻の差を測る |
| Disabled（遅延オフ） | `EnableLogonScriptDelay = 0` | サインイン直後に待機せず開始 | ポリシーの待機なしで開始する。計測では Windows 11（ドメイン GPO）で 28秒、Windows 10 Enterprise LTSC（ローカルグループポリシー）で 7秒 |
| Enabled（遅延オン：`minute = 2`） | `EnableLogonScriptDelay = 1`、`AsyncScriptDelay = 2` | 指定した分数（2分＝120秒）待ってから開始 | 端末側 `HKLM` へ反映済みであれば厳密に 120秒後に開始する（[画面48-22e](#ch48-screen-verify-42-07-e)）。ドメイン GPO 変更直後の未反映状態で測らないよう `gpupdate /target:computer /force` と `HKLM` の値を先に確認する |

<a id="ch48-observe-script-trust" name="ch48-observe-script-trust"></a>

### 4.7 PowerShell の実行ポリシーと署名の判定を確認する

> [!WARNING]
> この手順は `AllSigned` の実行ポリシー GPO を試験用 OU にリンクします。GPO 作成・リンク権限とクライアント端末のローカル管理者権限を使い、試験用 OU で実行したうえで、確認後に GPO を削除し `gpupdate /target:computer /force` で `MachinePolicy` が `Undefined` に戻ったことを確かめてください。

[PowerShell の実行ポリシー](#ch48-script-trust)の各スコープの値を、署名のないスクリプトに対する判定結果と照合します。

<a id="ch48-screen-verify-42-08-a-section" name="ch48-screen-verify-42-08-a-section"></a>

#### 4.7.1 適用前の実行ポリシー

クライアント端末の PowerShell で、[スコープごとの実行ポリシー](#ch48-script-trust)と未署名スクリプトの実行結果を GPO 適用前後および解除後で比較します（GPO リンクを伴う変更操作は試験用 OU に限定し、確認後はリンクまたは GPO を削除して `gpupdate /target:computer /force` で `MachinePolicy` が `Undefined` に戻ったことを確認してください）。

```powershell
Set-Content -LiteralPath "$env:TEMP\unsigned.ps1" -Value 'Get-Date'
powershell.exe -ExecutionPolicy Bypass -File "$env:TEMP\unsigned.ps1"
Get-ExecutionPolicy -List
Remove-Item -LiteralPath "$env:TEMP\unsigned.ps1" -Force -ErrorAction SilentlyContinue
```

<a id="ch48-screen-verify-42-08-a" name="ch48-screen-verify-42-08-a"></a>

![画面48-23a 適用前の実行ポリシー](../images/captures/VERIFY-48-08-a.png)

**画面48-23a**　適用前の実行ポリシー

<a id="ch48-screen-verify-42-08-b" name="ch48-screen-verify-42-08-b"></a>

![画面48-23b AllSigned の GPO の適用後](../images/captures/VERIFY-48-08-b.png)

**画面48-23b**　AllSigned の GPO の適用後

<a id="ch48-screen-verify-42-08-c" name="ch48-screen-verify-42-08-c"></a>

![画面48-23c GPO を削除した後](../images/captures/VERIFY-48-08-c.png)

**画面48-23c**　GPO を削除した後

クライアントの OU に、「Turn on Script Execution」を Enabled にして「Allow only signed scripts」を選んだ GPO（レジストリでは `HKLM\Software\Policies\Microsoft\Windows\PowerShell` の `EnableScripts`=1 と `ExecutionPolicy`=`AllSigned`）をリンクします。管理者の PowerShell で、署名のないスクリプト（中身は `Get-Date`）を `powershell.exe -ExecutionPolicy Bypass -File $env:TEMP\unsigned.ps1` で実行して比べると、[画面48-23a](#ch48-screen-verify-42-08-a)〜[画面48-23c](#ch48-screen-verify-42-08-c)のようになります。[画面48-23a](#ch48-screen-verify-42-08-a)は適用前で、日時が表示され、`Get-ExecutionPolicy -List` は Process だけが Bypass で、ほかは Undefined です。

[画面48-23b](#ch48-screen-verify-42-08-b)は適用後で、MachinePolicy が `AllSigned` になり、Process は Bypass のままです（`powershell.exe -ExecutionPolicy Bypass -Command Get-ExecutionPolicy -List` でも同じです）。未署名スクリプト（`AppData\Local\Temp\unsigned.ps1`）は、`File … cannot be loaded. The file … is not digitally signed. You cannot run this script on the current system.`（`SecurityError`、`UnauthorizedAccess`）で失敗します。[画面48-23c](#ch48-screen-verify-42-08-c)は GPO を削除して `gpupdate /target:computer /force` を実行した後で、MachinePolicy は Undefined に戻り、スクリプトは再び日時（14:10:39）を表示します。`-ExecutionPolicy Bypass` は Process のスコープなので、GPO の MachinePolicy が優先されます。また、この設定は GPO を解除すると戻る点が、スクリプトが変更したファイルなどが自動で戻らない点（[2.9節](#ch48-script-retirement)）とは異なります。[[10]](#ch48-ref-10)

| GPO の状態（`Turn on Script Execution`） | `MachinePolicy` スコープ | 未署名スクリプトを `-ExecutionPolicy Bypass` で実行した結果 |
|---|---|---|
| 適用前（OFF：未構成） | `Undefined` | 実行成功（`Process: Bypass` が適用される） |
| `AllSigned` を適用（ON） | `AllSigned` | **拒否（`SecurityError` / `UnauthorizedAccess`）**。`MachinePolicy` が `Process` より優先 |
| GPO 削除後（OFF に戻す） | `Undefined` へ復帰 | 実行成功に戻る |

<a id="ch48-script-diagnosis" name="ch48-script-diagnosis"></a>

### 4.8 スクリプトが実行されない原因を確認する

障害時は、GPO の設定、対象の選択、実行、コードの結果の順に確認します。手前で外れていれば、後ろを確認しても原因に届かないためです。まず GPO のイベント別設定、対象側の有効、パス・引数・順序を確かめます。次にリンク、Security Filtering、WMI、ループバックとユーザー/コンピューターの所在を調べます。ユーザー GPO ではコンピューターの Read も検査します。[[4]](#ch48-ref-4)

対象端末で gpresult を取得し、目的の GPO が選ばれているかを確認します。Group Policy Operational の ActivityID（[第45章の ActivityID で同じ処理のイベントを確認する](45-rsop.md#ch45-activity-id)）で、該当の取得・処理をたどります。なお、Windows Vista SP1 以降の Microsoft 管理コンソール（MMC）の RSoP スナップイン（`rsop.msc`）には表示されない設定があるため、スナップインに見えないことは未実行の根拠になりません。[[3]](#ch48-ref-3)[[11]](#ch48-ref-11)

次に、対応するイベントが実際に起きたか、開始遅延・同期・最大待ちがあるか、本体を実行主体が読めるか、エンジン・実行制御が許可するかを確かめます。最後にコード内部ログと対象リソースの状態を調べます。CSE が成功してもコード内部が成功したとは限らないので、両者を分けて確認します。

切り分けを進める順序と各段階で確認する内容を[図48-10](#figure-48-scripts-10)に示します。

<a id="figure-48-scripts-10" name="figure-48-scripts-10"></a>

![図48-10 スクリプトが動かないときの切り分けの順序](../images/48-scripts-10.png)

**図48-10**　スクリプトが動かないときの切り分けの順序

[図48-10](#figure-48-scripts-10)のとおり、切り分けは適用対象から順に段階を追って確認し、手前の段階で外れていれば後ろの段階へ進まずにその箇所を解消します。最終段階では、CSE による呼び出しが成功したかどうかと、スクリプト内部のコードが期待どおり成功したかどうかを分けて確認します。

スクリプト内部のログと、`Microsoft-Windows-GroupPolicy/Operational` ログのスクリプト開始・完了イベント（4018・5018）を照合します。イベントビューアー（`eventvwr.msc`）では `Applications and Services Logs`（アプリケーションとサービス ログ）→ `Microsoft` → `Windows` → `GroupPolicy` → `Operational` を開き、右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に `4018, 5018` を指定して確認します（Operational ログの閲覧には管理者権限が必要です）。

確認コマンドの例：

```powershell
# Startup の PowerShell Scripts に引数 Ok / Fail で 2 回登録する run.ps1 の例
# param([string]$Mode)
# "$Mode start" | Out-File 'C:\Scripts\Logs\run.log' -Append -Encoding utf8
# if ($Mode -eq 'Fail') { throw 'simulated failure' }
# "$Mode end"   | Out-File 'C:\Scripts\Logs\run.log' -Append -Encoding utf8

# 1. 一般ユーザーのセッションでコード内部ログを確認し、Operational ログ閲覧が拒否されることを確認（画面48-24a）
Get-Content -LiteralPath 'C:\Scripts\Logs\run.log'
Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' | Where-Object Message -like '*script*'

# 2. 管理者権限のセッションで起動以降の Scripts イベント（4018・5018）を取得（画面48-24b：Startup と Logon を登録した GPO の例）
$boot = (Get-CimInstance Win32_OperatingSystem).LastBootUpTime
Get-WinEvent -FilterHashtable @{
    LogName   = 'Microsoft-Windows-GroupPolicy/Operational'
    Id        = 4018, 5018
    StartTime = $boot
} | Sort-Object TimeCreated | Format-Table TimeCreated, Id, Message -AutoSize -Wrap

# 3. 第4部で作成したスクリプト検証ログフォルダーの後片付け
Remove-Item -LiteralPath 'C:\Scripts' -Recurse -Force -ErrorAction SilentlyContinue
```

<a id="ch48-screen-verify-42-09-a" name="ch48-screen-verify-42-09-a"></a>

![画面48-24a コード内部のログ](../images/captures/VERIFY-48-09-a.png)

**画面48-24a**　コード内部のログ

<a id="ch48-screen-verify-42-09-b" name="ch48-screen-verify-42-09-b"></a>

![画面48-24b イベントビューアーで見た GroupPolicy/Operational のスクリプトイベント（4018・5018）一覧](../images/captures/VERIFY-48-09-b.png)

**画面48-24b**　イベントビューアーで見た GroupPolicy/Operational のスクリプトイベント（4018・5018）一覧

<a id="ch48-screen-verify-42-09-b-prop" name="ch48-screen-verify-42-09-b-prop"></a>

![画面48-24c イベントビューアーで見たイベント 5018 のプロパティ（全般タブ・所要時間つき）](../images/captures/VERIFY-48-09-b-prop.png)

**画面48-24c**　イベントビューアーで見たイベント 5018 のプロパティ（全般タブ・所要時間つき）

Startup の「PowerShell Scripts」に、同じ `run.ps1` をパラメーター `Ok` と `Fail` で2つ登録した GPO（`run.ps1` は開始と終了を `run.log` に書き、`Fail` のときは途中で失敗します）をクライアントの OU にリンクして再起動すると、[画面48-24a](#ch48-screen-verify-42-09-a)のようになります。[画面48-24a](#ch48-screen-verify-42-09-a)では、`run.log` が `Ok start`、`Ok end`、`Fail start` の3行で、`Fail end` がないため、`Fail` の実行は途中で失敗したことがわかります。続く `Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' | Where-Object Message -like '*script*'` は、一般ユーザーのセッションでは `Attempted to perform an unauthorized operation.`（`UnauthorizedAccessException`）で拒否されるため、管理者のセッションで確認します。

[画面48-24b](#ch48-screen-verify-42-09-b)は、起動スクリプトとログオンスクリプトを登録した GPO が適用された状態のクライアント端末で、イベントビューアーの `GroupPolicy/Operational` ログを次の XPath 1.0 式（`Get-WinEvent -FilterXPath` と共通）で絞り込んだ一覧であり、[画面48-24c](#ch48-screen-verify-42-09-b-prop)はイベント `5018`（実行完了・所要時間つき）の［イベントのプロパティ］（［全般］タブ）です。

```xml
*[System[(EventID=4018 or EventID=5018 or EventID=6018 or EventID=7018)]]
```

主な記録内容を整理すると次のようになります。

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `4018` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | `Starting Startup script for <ドメイン>\<コンピューター名>$.` / `Starting Logon script for <ドメイン>\<利用者名>.` | スクリプト実行が開始された時刻と実行主体 |
| `5018` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | `Completed Startup script … in 18 seconds.` / `Completed Logon script … in 1 seconds.` | スクリプトのプロセス終了と所要時間（コード内部の成否は別） |

起動スクリプトの主体はクライアント端末のコンピューターアカウント（末尾 `$`）、ログオンスクリプトの主体はサインインした一般ユーザーです（[2.2.1節](#ch48-script-events-65d4823)）。Scripts のイベントは、開始と完了、所要時間を示すだけで、スクリプトの中の処理が成功したかどうかを示す行はありません。したがって、設定の取得や CSE の処理が成功しても、コード内部が成功したとは限りません。失敗箇所は `run.log` のようなコード内部のログで確かめます。

対象端末での基本診断に使うコマンドの例を次に示します。`whoami` は現在のプロセスの主体を表示するので、管理者のシェルで実行した結果は、スクリプトのイベントの主体を証明しません（[4.3.1節](#ch48-screen-verify-42-01-b-section)の説明と同様です）。[[8]](#ch48-ref-8)[[10]](#ch48-ref-10)[[12]](#ch48-ref-12)

```powershell
gpresult /scope computer /r
gpresult /scope user /r
whoami /all
$PSVersionTable
Get-ExecutionPolicy -List
```

バージョンと実行ポリシーの確認は対象端末で取得する必要があり、管理端末の PowerShell 7 での結果を Server 2025 の Windows PowerShell ログオン処理の証拠にしません。実際にイベント時コードへ診断を追加する場合は、それ自体が、GPO に登録するスクリプトの変更になるため、承認・配布・保護の工程が必要です。

<a id="ch48-summary" name="ch48-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 起動スクリプトとログオンスクリプトでは、実行主体と、ネットワーク共有へのアクセスに使うアカウントはどう違うか | 起動・シャットダウンは LocalSystem（ネットワーク時はコンピューターアカウント）で動き、ログオン・ログオフはサインインした利用者のトークンで動きます。異常電源断やセッション切断ではシャットダウン／ログオフは動きません。| [2.2 4つのイベントと実行主体](#ch48-script-events)、[4.3 イベントごとの実行アカウントをログで確認する](#ch48-observe-script-events) |
| スクリプトの登録情報と本体はどこに保存され、GPT 内配置と外部共有参照で何が違うか | 登録は GPT 配下の `scripts.ini`・`psscripts.ini` に保存されます。GPT 内に置いた本体は SYSVOL 複製と GPO Backup の対象になりますが、外部 UNC 共有の本体は別途複製・バックアップと権限管理が必要です。| [2.3 編集側と保存構造](#ch48-script-storage)、[4.2 スクリプトの登録と SYSVOL のファイルを確認する](#ch48-observe-script-storage) |
| 適用一覧の選択と登録の取得は、イベント実行とどう分かれるか。`gpupdate /force` で登録済みのスクリプトはその場で動くか | 対象 GPO は LSDOU・ループバックによる適用一覧で選ばれ、Scripts CSE が登録情報を端末へ保持します。`gpupdate /force` などのバックグラウンド更新ではスクリプトは動きません。バックグラウンド更新が処理するのは登録情報の更新だけであり、コード本体は起動・シャットダウン・ログオン・ログオフの各イベント発生時にのみ実行されます。| [2.4 GPO 選択と実行までの流れ](#ch48-script-selection)、[4.4 ポリシー更新とサインイン後の実行記録を確認する](#ch48-observe-script-selection) |
| 複数 GPO にスクリプトがあるときの順序と、起動・ログオンの同期設定はどう働くか | 適用される全 GPO のスクリプトが優先順に実行され、PowerShell 優先ポリシーは各 GPO 内の順序だけを変えます。起動スクリプトは既定で同期、ログオンスクリプトは既定で非同期です。| [2.5 順序と同期](#ch48-script-order)、[4.5 スクリプトの順序と同期による違いを確認する](#ch48-observe-script-order) |
| ログオンスクリプトの開始遅延とスクリプトの最大待ち時間は、それぞれ何を制御するか | 開始遅延（`EnableLogonScriptDelay`。ポリシーの説明では未構成のとき 5分）はサインイン後にスクリプトを開始するまでの待機時間を制御し、最大待ち時間（`MaxGPOScriptWait`、既定 600秒）は全スクリプトの合計制限時間を制御します。| [2.6 ログオンスクリプトの遅延と待ち時間](#ch48-script-timing)、[4.6 ログオンスクリプトの開始時刻を確認する](#ch48-observe-script-timing) |
| PowerShell 実行ポリシーのスコープ優先順位と、スクリプト配布時の信頼・秘密管理の注意は何か | GPO の `MachinePolicy`／`UserPolicy` は `Process`（`-ExecutionPolicy Bypass`）より優先します。GPT は認証済みアカウントから読み取れるため、スクリプト本文や引数にパスワードや秘密鍵を埋め込まないでください。| [2.7 実行ポリシーとコードの信頼](#ch48-script-trust)、[4.7 PowerShell の実行ポリシーと署名の判定を確認する](#ch48-observe-script-trust) |
| 無人イベントで失敗しないスクリプト設計と、内部成否の確認には何が要るか | 繰り返し実行に耐える冪等性、対話入力を避けた有限タイムアウト、段階ごとの確認と自前ログが必要です。Operational ログ（`4018`・`5018`）は開始・終了だけを示すため、自前ログと対象状態を照合します。| [2.8 スクリプトを堅牢にする設計](#ch48-script-design)、[4.8 スクリプトが実行されない原因を確認する](#ch48-script-diagnosis) |
| スクリプトを登録した GPO のリンクを解除すると、スクリプトが変更した設定も元に戻るか | 将来のイベントでの実行割り当ては消えますが、スクリプトが過去に書き換えたファイル・レジストリ・タスクなどは基盤が把握していないため自動では戻りません。`scriptPath` の設定も GPO とは別に残ります。| [2.9 移行、バックアップ、解除](#ch48-script-retirement) |

<a id="ch48-related" name="ch48-related"></a>

グループポリシーの取得、優先順位、処理順の前提は[第42章](42-core-group-policy.md#ch42-overview)、エディターによる編集と保存の流れは[第44章](44-gpo-editor.md#ch44-overview)、ポリシーの結果セット（RSoP）による適用結果の確認は[第45章](45-rsop.md#ch45-overview)、バックグラウンド更新で設定を配る基本設定（GPP）は[第56章](56-group-policy-preferences.md#ch56-overview)、複数機能にまたがる障害の切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-overview)にあります。

<a id="ch48-references" name="ch48-references"></a>

## 参考資料

- [1] <a id="ch48-ref-1" name="ch48-ref-1"></a>Microsoft Learn, Group Policy processing。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-processing
- [2] <a id="ch48-ref-2" name="ch48-ref-2"></a>How Scripts Extension Works（Windows Server 2003）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc736967(v=ws.10)
- [3] <a id="ch48-ref-3" name="ch48-ref-3"></a>Microsoft Learn, Applying Group Policy troubleshooting guidance。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/applying-group-policy-troubleshooting-guidance
- [4] <a id="ch48-ref-4" name="ch48-ref-4"></a>Microsoft Learn, ユーザー GPO 取得のコンピューター Read 要件。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/cannot-apply-user-gpo-when-computer-objects-dont-have-read-permissions
- [5] <a id="ch48-ref-5" name="ch48-ref-5"></a>Microsoft Learn, Policy CSP - ADMX_Scripts。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-scripts
- [6] <a id="ch48-ref-6" name="ch48-ref-6"></a>Microsoft Learn, GPO のバックアップ・復元・移行・コピー。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-backup-restore
- [7] <a id="ch48-ref-7" name="ch48-ref-7"></a>Microsoft Learn, Logon scripts don't run for five minutes, KB2895815。https://learn.microsoft.com/en-us/troubleshoot/windows-client/group-policy/logon-scripts-not-run-for-long-time
- [8] <a id="ch48-ref-8" name="ch48-ref-8"></a>Microsoft Learn, about_PowerShell_exe、about_Pwsh。
  https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_powershell_exe?view=powershell-5.1
  https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_pwsh
- [9] <a id="ch48-ref-9" name="ch48-ref-9"></a>Microsoft Learn, Features removed or no longer developed in Windows Server。https://learn.microsoft.com/en-us/windows-server/get-started/removed-deprecated-features-windows-server-2025
- [10] <a id="ch48-ref-10" name="ch48-ref-10"></a>Microsoft Learn, about_Execution_Policies。https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies?view=powershell-5.1
- [11] <a id="ch48-ref-11" name="ch48-ref-11"></a>Microsoft Learn, Use Resultant Set of Policy logging to gather computer policy information。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/use-resultant-set-of-policy-logging
- [12] <a id="ch48-ref-12" name="ch48-ref-12"></a>Microsoft Learn, whoami。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/whoami
- [13] <a id="ch48-ref-13" name="ch48-ref-13"></a>Microsoft Learn, Policy CSP - ADMX_GroupPolicy。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy
- [14] <a id="ch48-ref-14" name="ch48-ref-14"></a>Microsoft Learn, LocalSystem Account。https://learn.microsoft.com/en-us/windows/win32/services/localsystem-account
- [15] <a id="ch48-ref-15" name="ch48-ref-15"></a>Microsoft Learn, Features and functionality removed in Windows client。https://learn.microsoft.com/en-us/windows/whats-new/removed-features
- [16] <a id="ch48-ref-16" name="ch48-ref-16"></a>Microsoft Learn, Group membership changes don't update over some VPN connections。https://learn.microsoft.com/en-us/troubleshoot/windows-client/group-policy/group-membership-changes-not-updating-over-some-vpn-connections
- [17] <a id="ch48-ref-17" name="ch48-ref-17"></a>Microsoft Learn, [MS-GPSCR]: Group Policy: Scripts Extension Encoding。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpscr/8eedef76-4492-4f79-a5c6-fa9b85076826
- [18] <a id="ch48-ref-18" name="ch48-ref-18"></a>Microsoft Learn, Set-ExecutionPolicy。https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/set-executionpolicy?view=powershell-7.6
- [19] <a id="ch48-ref-19" name="ch48-ref-19"></a>Microsoft Learn, Script-Path attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-scriptpath
- [20] <a id="ch48-ref-20" name="ch48-ref-20"></a>Microsoft Learn, Set-ADUser（-ScriptPath）、Logon script assignment。
  https://learn.microsoft.com/en-us/powershell/module/activedirectory/set-aduser?view=windowsserver2025-ps
  https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc758958(v=ws.10)
- [21] <a id="ch48-ref-21" name="ch48-ref-21"></a>Microsoft Learn, about_Group_Policy_Settings。https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_group_policy_settings?view=powershell-7.6
- [22] <a id="ch48-ref-22" name="ch48-ref-22"></a>Microsoft Learn, RSOP_ScriptPolicySetting class。https://learn.microsoft.com/en-us/previous-versions/windows/desktop/policy/rsop-scriptpolicysetting
- [23] <a id="ch48-ref-23" name="ch48-ref-23"></a>Microsoft Learn, Features removed or no longer developed in Windows Server。https://learn.microsoft.com/en-us/windows-server/get-started/removed-deprecated-features-windows-server

[前の章：第47章](47-security-settings.md)｜[目次](../README.md#章一覧)｜[次の章：第49章](49-software-installation.md)
