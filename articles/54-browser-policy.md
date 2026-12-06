# 旧 IE Maintenance と現行ブラウザーポリシーの仕組み

[前の章：第53章](53-wireless-policy.md)｜[目次](../README.md#章一覧)｜[次の章：第55章](55-network-deployment.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と、対応する Windows クライアント上の Microsoft Edge です。ポリシーの動作はクライアント OS と Edge のバージョンに依存します。

<a id="ch54-key-points" name="ch54-key-points"></a>

**この章のキーポイント**

- 旧 Internet Explorer Maintenance（IEM）はファイル取り込み型の独自拡張で IE10 以降動作しないため、現行の Microsoft Edge 管理では[管理用テンプレート](../GLOSSARY.md#term-admx-adml)（ADMX／ADML）と[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）の [`Registry.pol`](../GLOSSARY.md#term-registry-pol) で端末の `Policies` キーへ値を配布します。
- 強制設定（`Edge` 直下）は利用者の指定値に優先し、推奨設定（`Edge\Recommended`）は変更可能な初期値を与えます。同じ Windows ユーザーでも、Edge プロファイルのアカウント種別によって適用されない設定があります。
- レジストリに値が入っていても、Edge が採用したとは限りません。`edge://policy` に表示される取得元（Source）、スコープ、レベル、状態（Status）で実効結果を確認します。
- [IE モード](../GLOSSARY.md#term-ie-mode)は互換動作が必要な旧業務サイトだけを切り替える仕組みであり、複数のサイトリストを指定しても合算されず、優先順位の高い 1つだけが採用されます。

**目次**

- [1. 概要：旧 IE Maintenance と現行ブラウザーポリシーとは何か、ADMX 方式が解決する課題](#ch54-overview)
  - [1.1 旧 IE Maintenance と現行ブラウザーポリシーとは何か](#ch54-overview-9cf063d)
  - [1.2 ブラウザーのポリシー管理と IE モードが解決する課題](#ch54-overview-a382003)
  - [1.3 全体像](#ch54-overview-9ed7d63)
- [2. 基本：Microsoft Edge ポリシーを成り立たせる仕組み](#ch54-basics)
  - [2.1 IEM の終了と現在のブラウザー管理](#ch54-browser-management)
  - [2.2 Edge のポリシーが端末に届くまで](#ch54-edge-policy-delivery)
  - [2.3 強制ポリシーと推奨ポリシー](#ch54-mandatory-recommended)
  - [2.4 コンピューター、Windows ユーザー、ブラウザープロファイル](#ch54-profile-scope)
  - [2.5 拡張機能の管理](#ch54-extension-controls)
  - [2.6 接続、サイト権限、既定アプリケーション](#ch54-browser-settings)
  - [2.7 IE モード](#ch54-ie-mode)
  - [2.8 IEM からの移行の進め方](#ch54-iem-migration)
  - [2.9 状態の確認に使う値とコマンド](#ch54-observations)
- [3. 詳細：ブラウザーポリシーを支える内部の構造と動作](#ch54-details)
  - [3.1 歴史的背景：旧 IEM の構成](#ch54-archived-iem-settings)
  - [3.2 サイトリストの優先順位](#ch54-ie-mode-9cf28e6)
  - [3.3 設定値・既定値・上限の一覧](#ch54-settings-reference)
- [4. 実機で確かめる：ブラウザーポリシーの動作と設定による違い](#ch54-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch54-ho-tools)
  - [4.2 管理用テンプレートと端末に届いたポリシーを確認する](#ch54-observe-edge-policy-delivery)
  - [4.3 Edge に採用されたポリシーのレベルと状態を確認する](#ch54-observe-mandatory-recommended)
  - [4.4 拡張機能の導入制限と配布結果を確認する](#ch54-observe-extension-controls)
  - [4.5 Edge が読み込んだ IE モードのサイトリストを確認する](#ch54-observe-ie-mode)
  - [4.6 ポリシーが適用されない原因を確認する](#ch54-edge-diagnostics)
- [まとめ](#ch54-summary)
- [参考資料](#ch54-references)

<a id="ch54-overview" name="ch54-overview"></a>

## 1. 概要：旧 IE Maintenance と現行ブラウザーポリシーとは何か、ADMX 方式が解決する課題

<a id="ch54-overview-9cf063d" name="ch54-overview-9cf063d"></a>

### 1.1 旧 IE Maintenance と現行ブラウザーポリシーとは何か

[第53章](53-wireless-policy.md#ch53-overview)のネットワーク接続設定とは異なり、利用者が日常的に使う Microsoft Edge の構成や互換サイト制御を[グループポリシー](../GLOSSARY.md#term-group-policy)で管理する仕組みが現行のブラウザーポリシーです（前提：[第42章](42-core-group-policy.md#ch42-gpo-selection)、[第46章](46-administrative-templates.md#ch46-central-store)）[[3]](#ch54-ref-3)[[4]](#ch54-ref-4)。終了した旧 IEM の設定値は Edge に引き継げないため、満たしたい業務要件を ADMX ベースの Edge ポリシーで構成し直します[[2]](#ch54-ref-2)[[3]](#ch54-ref-3)。

現行の Edge ポリシー管理には、次の 4つの特徴があります[[3]](#ch54-ref-3)[[4]](#ch54-ref-4)[[5]](#ch54-ref-5)[[6]](#ch54-ref-6)。

| 特徴 | 内容 |
| --- | --- |
| ADMX／Registry.pol による直接配布 | `msedge.admx`・`msedgeupdate.admx` で定義した値を GPO の Registry.pol 経由で端末の `Policies` キーへ書き込む |
| 強制と推奨の 2段階レベル | 親キー（`Edge`）は利用者が変えられない強制ポリシー、`Recommended` サブキーは変更可能な初期値を与える推奨ポリシーとして区別する |
| 3層のスコープ境界 | コンピューター（`Device`）、Windows サインインユーザー（`Current user`）、および Edge プロファイル（組織／個人）の単位で適用範囲が決まる |
| サイトリストによる限定的な IE モード | 通常 Web は Chromium エンジンで開きつつ、単一の優先サイトリストに載せた旧業務サイトだけを IE モードで開く |

現行の Edge ポリシーでは、強制設定を端末の `Policies` キーへ直接配布して利用者の変更より優先させますが、旧 IEM 設定の引き継ぎや複数サイトリストの合算は行いません[[2]](#ch54-ref-2)[[3]](#ch54-ref-3)[[4]](#ch54-ref-4)[[6]](#ch54-ref-6)[[7]](#ch54-ref-7)。

| 保証すること | 保証しないこと |
| --- | --- |
| 強制ポリシーが端末へ届き対象プロファイルで採用されれば、利用者の設定変更より管理値を優先して維持すること | 旧 IEM の設定ファイル（`install.ins` など）を Edge へ自動変換・引き継ぎすること |
| GPO で未構成に戻した ADMX ポリシーの値を、次回更新時に端末の `Policies` キーから削除すること | レジストリに値が入っただけで直ちに有効になること（再起動が必要な項目や個人プロファイル対象外の項目がある） |
| 複数ポリシーで IE モードのサイトリストを指定しても、優先順位が最も高い1つのリストだけを一貫して採用すること | Edge 側・IE 側・クラウド側の複数サイトリストの対象 URL を自動で合算すること |

ブラウザーポリシーの仕組みは、運用、セキュリティ、移行と保守の場面で必要になります。運用では、GPO が適用されているのに `edge://policy` に出ない・反映されない原因を、キーの位置（強制／推奨）、Edge の対応バージョン、プロファイル種別、JSON 構文エラーに分けて切り分けます。セキュリティでは、拡張機能の許可リスト方式や権限・ホスト制限、証明書エラー迂回禁止（`SSLErrorOverrideAllowed`）、更新チャネル管理を設計します。移行と保守では、旧 IEM や IE11 依存の業務サイトを棚卸しし、Edge ポリシーと IE モードのサイトリストへ段階的に置き換えます。

<a id="ch54-overview-a382003" name="ch54-overview-a382003"></a>

### 1.2 ブラウザーのポリシー管理と IE モードが解決する課題

ADMX／`Policies` キーと Edge 側の評価モデル、および IE モード分離の構成は、次の要件を満たします[[1]](#ch54-ref-1)[[2]](#ch54-ref-2)[[3]](#ch54-ref-3)[[4]](#ch54-ref-4)。管理端末の個人ブラウザー状態を取り込んで GPO を上書きする事故を防ぎ、項目単位で再現性のある設定を配布・撤去できます。利用者の操作を禁じる安全要件（強制）と、変更を許す初期値（推奨）は、明確に分けて管理できます。現代の標準 Web は Chromium エンジンで安全に処理しつつ、移行途上の旧業務サイトだけを限定的に IE モードで開けます。

旧 IEM は管理端末の Internet Options から設定ファイル（`install.ins` など）を生成して GPO へ保存し、IEM の[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）とブランド DLL がユーザープロファイル経由でレジストリへ反映する2段階構造でした[[1]](#ch54-ref-1)。この方式では管理端末の現在値で GPO を誤って上書きしやすく、ファイル到達とレジストリ反映がずれるうえ、利用者が変更できる領域と管理方針が混在しました[[1]](#ch54-ref-1)。

これに対し現行の Microsoft Edge 管理では、標準の管理用テンプレート（ADMX／ADML）と `Registry.pol` で `Policies` キーへ直接書き込み、Edge 本体が `edge://policy` で取得元・レベル・エラー状態を表示します[[3]](#ch54-ref-3)[[4]](#ch54-ref-4)。IEM は IE10 以降で動作せず、ADMX を追加してもノードは復活しません[[2]](#ch54-ref-2)。Edge 116 以降は、個人アカウントのプロファイルに拡張機能ブロックリストなど一部のポリシーが適用されません[[4]](#ch54-ref-4)。クラウドサイトリストには、組織アカウントのサインインが必要です[[4]](#ch54-ref-4)。`InternetExplorerIntegrationLevel` のように動的更新に対応しない項目は、ブラウザーの再起動が必要です[[4]](#ch54-ref-4)。

ADMX 配布と Edge 側評価・IE モード分離の設計により、ブラウザー管理には次の課題があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| テンプレート配布と Edge 採用の確認 | [Central Store](../GLOSSARY.md#term-central-store) の ADMX 版数、端末レジストリ到達、Edge のバージョン適合を区別する | `msedge.admx`／`msedgeupdate.admx`、`Policies\Microsoft\Edge`、`edge://policy` |
| 強制と推奨の優先制御 | 安全要件の固定と初期値提供を使い分け、競合時の優先関係と警告を把握する | `Edge`（Mandatory）と `Edge\Recommended`（Recommended）、`Warning, Conflict` |
| デバイス・ユーザー・プロファイルの境界 | Windows ユーザー単位の配布と、組織／個人 Edge プロファイル間の適用差を制御する | `Device`／`Current user`、個人プロファイル制限、`EdgeManagementPolicyOverridesPlatformPolicy` |
| 拡張機能の導入・権限・ホスト制御 | ブロックリスト／許可リスト、`ExtensionSettings` JSON の優先関係と構文検証を管理する | `ExtensionSettings`、`ExtensionInstallBlocklist`／`Allowlist`／`Forcelist`、`installation_mode` |
| 接続・証明書・既定アプリの制御 | プロキシ、TLS 証明書エラー迂回禁止、サイト権限、既定ブラウザーを個別に整合させる | `SSLErrorOverrideAllowed`・例外オリジンサブキー、サイト権限・接続ポリシー |
| IE モードと旧 IEM からの移行 | 3系統のサイトリスト優先順位と更新間隔、旧 IEM 要件の再定義を管理する | `InternetExplorerIntegrationLevel`、単一サイトリスト優先順位、`edge://compat/enterprise` |

<a id="ch54-overview-9ed7d63" name="ch54-overview-9ed7d63"></a>

### 1.3 全体像

旧来の IEM と現行の ADMX ポリシーでは、GPO への保存形式とクライアント端末への反映経路が異なります。両者の構造の違いを[図54-1](#figure-54-browser-policy-04)に示します。

<a id="figure-54-browser-policy-04" name="figure-54-browser-policy-04"></a>

![図54-1 IEM と ADMX ポリシーの仕組みの違い](../images/54-browser-policy-04.png)

**図54-1**　IEM と ADMX ポリシーの仕組みの違い

[図54-1](#figure-54-browser-policy-04)のとおり、旧 IEM では編集拡張が GPO の User 側へファイルを保存し、クライアントの IEM CSE が取得してレジストリへ反映していました。一方、現行の ADMX ポリシーでは、ADMX で編集した設定値が `Registry.pol` に保存され、端末のレジストリの `Policies` キーへ直接書き込まれたあと、Edge が起動・更新時に読み取って採用します。

<a id="ch54-basics" name="ch54-basics"></a>

## 2. 基本：Microsoft Edge ポリシーを成り立たせる仕組み

<a id="ch54-browser-management" name="ch54-browser-management"></a>

### 2.1 IEM の終了と現在のブラウザー管理

Internet Explorer Maintenance（IEM）は、管理者の Internet Explorer 設定を GPO の一部として保存し、対象ユーザーへ反映する旧拡張でした。管理者の Internet Options 画面から設定を取り込み、IEAK（Internet Explorer Administration Kit。構成済みの Internet Explorer と設定ファイルを作る管理者向けのキット）の設定ファイルやブランド設定を作成し、クライアントの CSE（[第42章 2.6節](42-core-group-policy.md#ch42-cse-processing)）がファイルを取得してレジストリへ反映しました。[[1]](#ch54-ref-1)

Microsoft は IEM を非推奨とし、IE10 以降では IEM の設定が動作しません。そのため、IE10 以降の環境でブラウザーを管理するときは、IEM ではなく、[グループポリシーの基本設定](../GLOSSARY.md#term-gpp)（Preferences）、管理用テンプレート（.admx）、IEAK 11 のいずれかで構成してください。[[2]](#ch54-ref-2) IEM のノードが管理ツールに表示されないのは、IEM が Group Policy Object Editor の編集用の拡張とクライアント側拡張の組で、ADMX で定義された設定ではなかったためです。[[1]](#ch54-ref-1) そのため、ADMX を追加しても IEM のノードは戻りません（[画面54-1a](#ch54-screen-verify-48-01-a)）。

サポートが終了した IE11 のデスクトップアプリケーションは、一部のバージョンの Windows 10 で、Edge の更新により恒久的に無効化されました。[[2]](#ch54-ref-2) 一方、IEM はそれより前の IE10 の時点で動作しなくなっており、IE11 の無効化とは時期も対象も別です。

現在の Microsoft Edge は Chromium ベースのブラウザーで、`msedge.admx` などが定義するポリシーの値を、端末の Policies キーから読み取ります。IEM の `install.ins` を Edge が変換して取り込むことはなく、IE モードを有効にしても、IEAK の旧 CSE や IEM の設定処理は動きません。

ADMX は設定項目の定義ファイル、ADML は言語ごとの表示文字列、Registry.pol は設定値を GPO に保存するファイルです（[第46章 2.1節](46-administrative-templates.md#ch46-template-purpose)）。ポリシーの定義と配布、スコープ、拡張機能、旧 IE 互換の経路は、一般的な Web ブラウザー／Chromium の仕組みと、Windows／AD（GPO）と Edge の実装で次のように分かれます[[3]](#ch54-ref-3)[[4]](#ch54-ref-4)。

| 観点 | 一般的な Web ブラウザー／Chromium の仕組み | Windows／Active Directory（GPO）と Edge の実装・配布 |
| --- | --- | --- |
| ポリシーの定義と配布 | OS や管理基盤から渡されたポリシー値をブラウザーが強制（mandatory）または推奨（recommended）として評価 | `msedge.admx`・`msedgeupdate.admx` と ADML を [SYSVOL](../GLOSSARY.md#term-sysvol) の Central Store へ配置し、GPO の `Registry.pol` で `HKLM`／`HKCU\SOFTWARE\Policies\Microsoft\Edge`（強制）と `...\Recommended`（推奨）へ配布。`edge://policy` では Source が `Platform` と表示[[3]](#ch54-ref-3)[[4]](#ch54-ref-4) |
| スコープとプロファイル境界 | ブラウザー内のプロファイルごとに設定や拡張機能を分離 | コンピューター（`Device`）・Windows サインインユーザー（`Current user`）・Edge プロファイル（組織／個人）の 3層を持ち、Edge 116 以降は個人アカウントのプロファイルへ拡張機能ブロックリストなど一部ポリシーが適用されない[[4]](#ch54-ref-4) |
| 拡張機能の制御 | 拡張機能 ID・更新 URL・要求権限・実行対象ホストに基づく管理 | `ExtensionSettings`（`Edge` 直下の JSON 文字列値）と一覧型ポリシー（`ExtensionInstallBlocklist` などのサブキー配下の連番値）の 2 形式でレジストリに保存され、併用時は `ExtensionSettings` が個別ポリシーを上書きし得る[[4]](#ch54-ref-4)[[5]](#ch54-ref-5) |
| 旧 IE 互換経路 | 標準の Web 描画エンジン（Chromium）のみを使用 | 終了した旧 IEM とは別の仕組みとして Edge の IE モード（Trident／MSHTML）を提供し、クラウド＞Edge 側＞IE 側の優先順位で 1つのサイトリストだけを採用[[2]](#ch54-ref-2)[[6]](#ch54-ref-6)[[7]](#ch54-ref-7) |

<a id="ch54-observe-browser-management" name="ch54-observe-browser-management"></a>

<a id="ch54-screen-verify-48-01-a-section" name="ch54-screen-verify-48-01-a-section"></a>

#### 2.1.1 管理エディターに残る Internet Explorer 設定の表示

管理端末で `gpmc.msc` から任意の GPO の編集画面を開く例です。

```powershell
gpmc.msc
```

<a id="ch54-screen-verify-48-01-a" name="ch54-screen-verify-48-01-a"></a>

![画面54-1a User Configuration の Windows Settings（IEM のノードはない）](../images/captures/VERIFY-54-01-a.png)

**画面54-1a**　User Configuration の Windows Settings（IEM のノードはない）

<a id="ch54-screen-verify-48-01-b" name="ch54-screen-verify-48-01-b"></a>

![画面54-1b Administrative Templates の Internet Explorer（ADMX のポリシー）](../images/captures/VERIFY-54-01-b.png)

**画面54-1b**　Administrative Templates の Internet Explorer（ADMX のポリシー）

任意の GPO を[グループポリシー管理エディター](../GLOSSARY.md#term-gpo-editor)で開き、`User Configuration` > `Policies` > `Windows Settings` を選ぶと、[画面54-1a](#ch54-screen-verify-48-01-a)のようになります。右ペインの子ノードは `Scripts (Logon/Logoff)`、`Security Settings`、`Folder Redirection`、`Policy-based QoS` の4つで、IEM（Internet Explorer Maintenance）のノードはありません。現行のツールでは、IEM の設定を作ることも開くこともできません。

同じ GPO で `Administrative Templates` > `Windows Components` > `Internet Explorer` を展開すると、[画面54-1b](#ch54-screen-verify-48-01-b)のようになります。左ペインには `Accelerators`、`Administrator Approved Controls`、`Application Compatibility` など13 の子ノードが並び、状態欄に `104 setting(s)` と出て、右ペインの設定の `State` は `Not configured` です。これは ADMX（`inetres.admx`）を元にレジストリ値を保存するポリシーで、IE10・IE11 向けに IEM の代わりに示された管理用テンプレート[[2]](#ch54-ref-2)に当たります。`install.ins` やブランド設定を配った IEM とは、仕組みが違います。

`Computer Configuration` > `Administrative Templates` > `System` > `Group Policy` には、`Configure Internet Explorer Maintenance policy processing`（`GroupPolicy.admx`）が定義されています。この設定が決めるのは IEM のポリシーをいつ処理するか（低速リンク、バックグラウンド更新、変更がなくても処理するか）で、影響するのは IEM のコンポーネントを使うポリシーだけです。値を書くレジストリのキーは `Software\Policies\Microsoft\Windows\Group Policy\{A2E30F80-D7DE-11d2-BBDE-00C04F86AE3B}` です[[11]](#ch54-ref-11)。IE10 以降では IEM の設定自体が動作しないので（[2.1節](#ch54-browser-management)）、GPO のレポートにこの設定が出ていても、IEM が使えることにはなりません。

さらに詳しく：[3.1 歴史的背景：旧 IEM の構成](#ch54-archived-iem-settings)、[3.3 設定値・既定値・上限の一覧](#ch54-settings-reference)

<a id="ch54-edge-policy-delivery" name="ch54-edge-policy-delivery"></a>

### 2.2 Edge のポリシーが端末に届くまで

Edge は端末の管理値をポリシーとして読み、サポートする設定に従って動作します。`msedge.admx` は Edge 本体の設定を定義し、対応する言語の `msedge.adml` が表示名と説明を提供します。`msedgeupdate.admx` は Edge の更新の設定を定義します。ブラウザーのホームページを管理する設定と、更新チャネルや更新動作を管理する設定は別のテンプレートで定義されています。[[3]](#ch54-ref-3)

Edge 本体の更新は、Edge の設定とは別のキー `HKLM\SOFTWARE\Policies\Microsoft\EdgeUpdate` に保存されるポリシーで管理します。更新を許可するかどうかは `UpdateDefault`、更新先のチャネルは `TargetChannel`、固定するバージョンは `TargetVersionPrefix` で指定します（チャネル別の項目は、値名にチャネルごとの Globally Unique Identifier（GUID）が付きます）。[[10]](#ch54-ref-10)

更新チャネルを固定して互換性を保つことと、脆弱性修正を遅延させることはトレードオフになります。更新を止めている間は、脆弱性の修正も届かないためです。拡張と業務サイトを先に少数の端末で試す段階（検証リング）を設けて、更新経路を安定させてください。

ドメインの Central Store を使う場合、管理用テンプレートを SYSVOL の PolicyDefinitions へ置き、[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）がその定義を使います。置いたファイルは、次の複製で他の[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）にも届きます。[[3]](#ch54-ref-3) ローカル編集では C:\Windows\PolicyDefinitions などを用います。ADMX を更新したことだけで、クライアントの Edge も更新されたり、新しいポリシー値が設定されたりするわけではありません。

管理者が ADMX の項目を編集すると、GPO に対応するレジストリ設定として値が保存されます。GPO の対象判定と配布によって、端末のコンピューター側（`HKLM\SOFTWARE\Policies\Microsoft\Edge`）またはユーザー側（`HKCU\SOFTWARE\Policies\Microsoft\Edge`）などへ反映されます。Edge はこれを管理ポリシーとして読み取ります。[[3]](#ch54-ref-3) ADMX の定義から端末の Policies キーを経て Edge へ届くまでの経路を[図54-2](#figure-54-browser-policy-01)に示します。

<a id="figure-54-browser-policy-01" name="figure-54-browser-policy-01"></a>

![図54-2 Edge の編集定義と実効ポリシー](../images/54-browser-policy-01.png)

**図54-2**　Edge の編集定義と実効ポリシー

[図54-2](#figure-54-browser-policy-01)では、ADMX と ADML がドメイン側で設定を編集するときに使う定義ファイルであり、端末へ配布されるのは GPO に保存された設定値そのものである関係を示しています。Windows 端末では、その値がレジストリの Policies キーへ書き込まれ、Edge が管理ポリシーとして読み取ります。読み取った結果が `edge://policy` にどのような1行として現れるかを[図54-3](#figure-54-browser-policy-05)に示します。

<a id="figure-54-browser-policy-05" name="figure-54-browser-policy-05"></a>

![図54-3 edge://policy の1行の読み方](../images/54-browser-policy-05.png)

**図54-3**　edge://policy の1行の読み方

[図54-3](#figure-54-browser-policy-05)に整理した `edge://policy` の各列には、ポリシー名・値・ソース・適用先・レベル・状態が並び、それぞれ対応するレジストリや構成元から値が決まります。例に挙げた `HomepageIsNewTabPage` の行は[画面54-8c](#ch54-screen-verify-48-03-c)で確認します。このうち Status に表示されるのは Edge がポリシーを解釈した結果であり、レジストリ自体に保存されている値ではありません。

コンピューター側の値は `HKLM`、ユーザー側の値は `HKCU` の同じ名前のキーに入り、Edge はどちらも管理ポリシーとして読み取ります。`edge://policy` では、Source は「グループポリシー」ではなく `Platform` と表示されます。クラウドの Microsoft Edge management service のポリシーと対比して、OS の側から届くポリシーを platform policy と呼ぶためです。適用先は、`HKLM` の値が `Device`、`HKCU` の値が `Current user` と表示されます。[[4]](#ch54-ref-4) Edge を開いたままのときは、`Reload policies` による再読み込み、またはブラウザーの開き直しで反映されます。[[3]](#ch54-ref-3)

Policies キーに入る管理用テンプレートのポリシーは、GPO 側で「未構成」に戻して更新するとレジストリ値そのものが消え、`edge://policy` からも行が消えます（[4.2.2節](#ch54-screen-verify-48-03-a-section)）。GPO の編集画面だけでなく、端末側のレジストリ値と Edge の解釈の両方が最終的な根拠になります。

Edge のポリシーは、ADMX の項目として GPO に編集した設定値が、端末の Policies キーを経て Edge に届きます。管理者の Internet Options を取り込んで IEAK ファイルを配る旧 IEM の経路とは別です。管理者のブラウザーで設定した Favorites やプロキシも、GPO を開いただけでは設定に反映されません。設定値は GPO で編集し、端末の `edge://policy` で確認してください。

テンプレートのバージョンと Edge のバージョンが異なると、編集 UI には項目があっても端末の Edge がまだ未対応であったり、端末は対応していても古い管理 UI では項目を編集できなかったりする状態が生じます。各ポリシーのページには、対応するバージョンのほか、推奨にできるか、再起動なしに反映されるか、プロファイル単位かが記載されているため、項目ごとに照合します。[[4]](#ch54-ref-4)

さらに詳しく：[3.3 設定値・既定値・上限の一覧](#ch54-settings-reference)、[第46章 2.3 Central Store とローカル定義](46-administrative-templates.md#ch46-central-store)

実機で確かめる：[4.2.1 Central Store に置いた Edge の ADMX と ADML](#ch54-screen-verify-48-02-a-section)、[4.2.2 設定前後の edge://policy と Policies キーの値](#ch54-screen-verify-48-03-a-section)

<a id="ch54-mandatory-recommended" name="ch54-mandatory-recommended"></a>

### 2.3 強制ポリシーと推奨ポリシー

Edge には強制（mandatory）と推奨（recommended）があります。mandatory はユーザー設定を上書きし、利用者がその項目を変更できない設定です。recommended は初期値・既定値を与えますが、利用者が後から変更できます。双方を設定した場合は mandatory が優先し、recommended は利用者がまだ値を変更していないときに使われます。多くのポリシーは強制だけで、強制と推奨の両方を持つのは一部です。[[3]](#ch54-ref-3) 同じ `ShowHomeButton` を推奨だけで置いた場合と強制を加えた場合の違いは、次のとおりです（組み合わせごとの保存先と表示は[4.3.1節](#ch54-screen-verify-48-04-a-section)の表）。

推奨だけを置いた状態は初期値として適用され、利用者は設定画面で変更できます。強制を加えると強制側の値が優先され、Home のスイッチはオフのまま固定されます。同じ項目に推奨と強制の両方を設定すると、`edge://policy` の Status に `Warning, Conflict` と表示されます。

GPO の強制ノード `Microsoft Edge` で設定した項目は `SOFTWARE\Policies\Microsoft\Edge` の直下に保存され、推奨ノード `Microsoft Edge - Default Settings (users can override)` で設定した項目はサブキー `SOFTWARE\Policies\Microsoft\Edge\Recommended` に保存されます。[[3]](#ch54-ref-3) 同じ `ShowHomeButton` という名前の値であっても、値名自体にはレベルの情報はなく、親キーと `Recommended` サブキーのどちらに置かれているかで強制か推奨かが決まります。両方のキーに同じ名前の値が入ると強制が優先され、`edge://policy` の Status に `Warning, Conflict` が表示されます（実機の表示は[4.3.1節](#ch54-screen-verify-48-04-a-section)で確認します）。

強制か推奨かは、GPO の「有効」「無効」「未構成」とは別に決まります。推奨ノードで項目を有効にしても、利用者はその項目を変更できます。未構成は、その管理手段では値を指定しないという意味で、無効を指定することとは別です。未構成に戻すと値が Policies キーから消え（[画面54-8d](#ch54-screen-verify-48-03-e)、[2.3.1節](#ch54-observe-edge-recommended-vs-mandatory)）、Edge はポリシーがないときの動作に戻ります。

すべてのポリシーを recommended にできるわけではありません。各ポリシーのページには `Can be recommended` の可否が記載されており、たとえば拡張機能のブロックリストは推奨にできません。[[4]](#ch54-ref-4) 管理用テンプレートの `Microsoft Edge` と `Microsoft Edge - Default Settings` では、利用できる項目が分かれます。機密性やコンプライアンスの要件に推奨設定だけを使うと、利用者の変更によって方針から外れます。

推奨設定は利用者の使いやすさを整える用途に適します。たとえば、初期のホームページを案内しつつ個人の業務環境に応じた変更を許すなら、推奨ポリシーを使います。逆に不適切な拡張機能や危険な通信先を禁止する要件では、対応する強制ポリシーが必要です。

さらに詳しく：[3.3 設定値・既定値・上限の一覧](#ch54-settings-reference)

<a id="ch54-observe-edge-recommended-vs-mandatory" name="ch54-observe-edge-recommended-vs-mandatory"></a>

#### 2.3.1 未構成時の強制キーと推奨サブキーの有無の表示

Edge ポリシーが未構成の端末では、強制ポリシー用の `Policies\Microsoft\Edge` キーと推奨ポリシー用の `Policies\Microsoft\Edge\Recommended` サブキーはいずれも存在しません（競合時の動作は[4.3.1節](#ch54-screen-verify-48-04-a-section)）。両キーの有無は次のコマンドで表示できます。

```powershell
Test-Path 'HKLM:\SOFTWARE\Policies\Microsoft\Edge\Recommended'
Test-Path 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'
```

<a id="ch54-screen-verify-48-13" name="ch54-screen-verify-48-13"></a>

![画面54-2 Policies\Microsoft\Edge および Edge\Recommended キーの存在確認](../images/captures/VERIFY-54-13.png)

**画面54-2**　Policies\Microsoft\Edge および Edge\Recommended キーの存在確認

[画面54-2](#ch54-screen-verify-48-13)では、`Edge\Recommended` と `Edge` のどちらも `False` となり、強制・推奨のいずれのポリシー キーも存在しません。管理用テンプレートのポリシーが設定されると、[4.3.1節](#ch54-screen-verify-48-04-a-section)で確認したように強制設定は `Edge` 直下、推奨設定は `Edge\Recommended` サブキーに同名の値として別々に作られ、未構成へ戻すと値が削除されます。同じ名前の値が両方のキーに残っているかどうかが、`edge://policy` で `Warning, Conflict` が出る条件と対応します。

実機で確かめる：[4.3.1 推奨ポリシーと強制ポリシーの競合](#ch54-screen-verify-48-04-a-section)

<a id="ch54-profile-scope" name="ch54-profile-scope"></a>

### 2.4 コンピューター、Windows ユーザー、ブラウザープロファイル

コンピュータースコープは端末全体を管理し、ユーザースコープは対象 Windows ユーザーへ設定を渡します。これに加えて、Edge は複数のブラウザープロファイルを持ち、組織アカウント、個人アカウント、サインインしていないプロファイルなどを分けます。Windows のサインインユーザーと Edge のプロファイルは同じ単位ではありません。[画面54-8c](#ch54-screen-verify-48-03-c)の `Applies To` が `Current user` と表示するのは Windows のユーザーの単位であり、Edge のプロファイルの単位ではありません。コンピューター、Windows のユーザー、Edge のプロファイルの包含関係を[図54-4](#figure-54-browser-policy-07)に示します。

<a id="figure-54-browser-policy-07" name="figure-54-browser-policy-07"></a>

![図54-4 コンピューター、Windows ユーザー、Edge プロファイルの関係](../images/54-browser-policy-07.png)

**図54-4**　コンピューター、Windows ユーザー、Edge プロファイルの関係

[図54-4](#figure-54-browser-policy-07)が示すように、コンピューターの中に Windows のユーザーがあり、これらが `Applies To` の Device と Current user に対応します。その中にある Edge のプロファイルは別の単位であり、拡張機能のブロックリストや許可リストのように、個人アカウントでサインインしたプロファイルには適用されないポリシーも存在します。どのポリシーが対象になるかは、各ポリシーの仕様で確認します。

管理された Windows 端末でも、個人の Edge プロファイルと組織のプロファイルをどこまで利用できるかは方針次第です。ポリシーごとに、プロファイル単位で適用されるか（Per Profile）と個人アカウントのプロファイルへ適用されるかが異なります。Edge 116 以降、拡張のブロックリストと許可リストを含む一部のポリシーは、個人のアカウントでサインインしたプロファイルに適用されません。[[4]](#ch54-ref-4) プロファイルを追加するだけで端末の強制設定を回避されないよう、個人プロファイルを許すかどうかは、サインインやプロファイル追加を制限する設定と合わせて決めます。

Edge のサインイン、同期、プロファイル追加、InPrivate、Guest の利用には個別の管理設定があります。同期はクラウドのユーザーデータを複数端末へ運ぶ機能であり、GPO のポリシー値を任意の端末へ複製する機能ではありません。同期した Favorites は利用者のデータとしてクラウド経由で端末間を移り、GPO の Managed Favorites は管理者がポリシーで配るものなので、所有者と状態が別です。

ポリシーの入力元が GPO、Intune などのモバイルデバイス管理（MDM）、Microsoft Edge management service（Microsoft 365 管理センターのクラウド管理ツール）などにまたがる場合は、ソースと優先順位を項目ごとに確かめてください。たとえば Edge 119 以降でクラウドの Microsoft Edge management service のポリシーと platform policy が競合すると、既定では platform policy が優先されます。これに対し、`EdgeManagementPolicyOverridesPlatformPolicy` を有効にすると、コンピュータースコープのクラウドポリシーが優先されるようになります。[[4]](#ch54-ref-4) 「クラウドが常に優先される」「ユーザースコープのポリシーが常に優先される」という普遍的な規則はなく、優先順位は項目ごとの規則で決まります。複数の管理手段を併用すると競合が起き得るため、実際に採用された値は端末の `edge://policy` で確かめます。

共有端末ではコンピュータースコープのポリシーでブラウザー全体の安全な範囲を定義し、ユーザースコープのポリシーで業務ごとの差をつける設計が考えられます。しかし、ポリシーはブラウザーの動作を決めるものであり、Edge のプロファイルに残るデータを消すものではありません。Windows のユーザープロファイルのデータ保存、サインアウト時の残存、ダウンロード、キャッシュ、同期の範囲は別に管理する必要があります。ポリシーを設定しても、利用者データが安全に分離されたことにはなりません。

さらに詳しく：[3.3 設定値・既定値・上限の一覧](#ch54-settings-reference)

実機で確かめる：[4.6 ポリシーが適用されない原因を確認する](#ch54-edge-diagnostics)

<a id="ch54-extension-controls" name="ch54-extension-controls"></a>

### 2.5 拡張機能の管理

[2.3節](#ch54-mandatory-recommended)と[2.4節](#ch54-profile-scope)で見た強制と推奨、スコープの区別は、拡張機能の管理でも前提になります。拡張機能は、許可と拒否のリスト、`ExtensionSettings` による拡張ごとの導入条件、権限とホストの制限の3種類で管理します。

<a id="ch54-extension-controls-4255fee" name="ch54-extension-controls-4255fee"></a>

#### 2.5.1 拡張機能の許可と供給経路

ブラウザー拡張は Web ページやユーザーデータへのアクセス能力を持つコードです。企業が便利だと判断した拡張を配るだけでなく、拡張 ID、取得元、更新元、権限、実行可能サイト、許可・拒否、強制導入の条件を管理します。

ブロックリストで特定拡張を拒否する方式と、既定を拒否して必要な ID だけ許可する方式は保護の範囲が異なります。ブロックリストに ID を並べる方式では、リストにない拡張は導入できます。ブロックリストを `*` にすると、許可リストに明示した署名済みの拡張以外はすべてブロックされます（展開済みの拡張は許可リストにあってもブロックされます）。[[4]](#ch54-ref-4)[[8]](#ch54-ref-8) 未知の拡張を止めたい場合、既定許可のブロックリストだけでは要件を満たしません。強制インストールは利用者の削除を制限できますが、その拡張自体のセキュリティを保証するわけではありません。Dark Reader、uBlock Origin、Adblock Plus を例に、2つの方式の挙動を比べます（設定ごとの結果は[4.4.2節](#ch54-screen-verify-48-06-a-section)の表にまとめています）。

ブロックリストに Dark Reader の ID だけを並べた構成では Dark Reader は止まりますが、リストに載っていない uBlock Origin はそのまま導入できます。一方、ブロックリストに `*` を指定して既定拒否とし、許可リストに Dark Reader だけを加えた構成では、Dark Reader は導入できる一方でリストにない Adblock Plus は止まります。実際の画面表示は[画面54-11a](#ch54-screen-verify-48-06-a)〜[画面54-11d](#ch54-screen-verify-48-06-h)で確認します。

拡張の更新元を許可した後、その更新元が侵害される場合もあります。署名・配布元・管理ポリシーと、拡張が要求する能力を分けて評価します。拡張を組織で承認するときは、Web データへのアクセス、外部への送信、シングルサインオン（SSO）との相互作用、プロキシ、拡張が要求するブラウザーの最小バージョンを確かめてください。

レジストリ上の保存形式もポリシーの種類によって異なります。構造化ポリシーの `ExtensionSettings` は `SOFTWARE\Policies\Microsoft\Edge` キー直下に 1つの JSON 文字列値（`REG_SZ`）として保存されます。[[5]](#ch54-ref-5) 一覧型のポリシー（`ExtensionInstallForcelist`、`ExtensionInstallBlocklist`、`ExtensionInstallAllowlist` など）は、`Edge` キー直下の値にはなりません。`SOFTWARE\Policies\Microsoft\Edge\ExtensionInstallBlocklist` のようなサブキーの下に、`1`、`2`… という連番の値名で 1件ずつ保存されます。[[4]](#ch54-ref-4)[[8]](#ch54-ref-8) そのため、`Edge` キー直下のプロパティだけを取得しても一覧型ポリシーの有無は分からず、サブキーの存在と値名を確認する必要があります（[2.5.4節](#ch54-observe-edge-extension-settings-reg)）。また、`ExtensionSettings` は構文を誤った JSON であっても文字列としては保存・配布されます（[画面54-10a](#ch54-screen-verify-48-05-a)〜[画面54-10d](#ch54-screen-verify-48-05-d)）。GPO に文字列が保存されたことだけでは、Edge がその内容を有効な方針として解釈したことにはならないため、`edge://policy` の状態と実際の拡張管理画面を合わせて確認します。

実機で確かめる：[4.4.1 ExtensionSettings の JSON 構文と Status の判定](#ch54-screen-verify-48-05-a-section)、[4.4.2 ブロックリスト方式と許可リスト方式の表示](#ch54-screen-verify-48-06-a-section)

<a id="ch54-extension-controls-b56eb97" name="ch54-extension-controls-b56eb97"></a>

#### 2.5.2 ExtensionSettings のスコープと導入モード

ExtensionSettings では、スコープとして、既定の `*`、個別拡張 ID、更新 URL の3種類を使います。既定の `*` は、個別の設定を持たない拡張に適用されます。個別 ID の設定は、既定から `installation_mode` と `update_url` だけを引き継ぎ、ほかのプロパティは引き継ぎません。[[4]](#ch54-ref-4)

例えば既定の `*` に `runtime_blocked_hosts` を書いて機密サイトへのアクセスを禁止しても、その設定は個別 ID の設定には引き継がれません。個別 ID の拡張にも同じ制限をかけるには、その ID の設定にも `runtime_blocked_hosts` を書きます。設定の文字列を確認したうえで、スコープと実効結果も確かめます。

`installation_mode` の値は 5つあります。[[5]](#ch54-ref-5)

| 値 | 動作 | `update_url` | 既定（`*`）と更新 URL のスコープ |
| --- | --- | --- | --- |
| `allowed` | 導入できます。既定値です。 | — | 使えます |
| `blocked` | 導入できません。 | — | 使えます |
| `force_installed` | 操作なしに自動で導入され、利用者は無効にも削除もできません。 | 必要 | 使えません |
| `normal_installed` | 自動で導入されますが、利用者は無効にできます。 | 必要 | 使えません |
| `removed` | 導入できず、既に入っていれば削除されます。 | — | 使えます |

`removed` は導入済みの拡張も削除します。`blocked` は導入を禁止する値です。

表の 5つの値は、「導入を止める」「利用者に任せる」「自動で導入する」の 3つの役割に分かれます。利用者に任せる `allowed` が既定値で、自動導入の 2つは利用者が無効化できるかどうかで分かれます。

Edge Add-ons の拡張では、`update_url` に `https://edge.microsoft.com/extensionwebstorebase/v1/crx` を指定します。初回の導入はポリシーの `update_url` から行われ、以降の更新は拡張の manifest に書かれた URL から行われます。社内サーバーなど Edge Add-ons 以外の更新 URL を使う構成では、`override_update_url`（Edge 93 以降）を `true` にすると、以降の更新もポリシーの URL から行われます。`true` にしない場合は、以降の更新で取得元が manifest の URL に変わります。なお、`update_url` が Edge Add-ons サイトの URL である場合、`override_update_url` フラグは無視されます[[4]](#ch54-ref-4)[[5]](#ch54-ref-5)。

`minimum_version_required` は、指定より古い拡張を無効にします。強制導入でもバージョンの条件が不足すれば利用不能になります。そのため、拡張の配布元、利用者が消せるか、最小バージョン、ブラウザー更新を別の条件として管理する必要があります。

実機で確かめる：[4.4.3 force_installed と normal_installed の動作](#ch54-screen-verify-48-07-a-section)

<a id="ch54-extension-controls-25b5b79" name="ch54-extension-controls-25b5b79"></a>

#### 2.5.3 権限のブロックとホストの制限

`blocked_permissions` は、拡張が要求する API の権限を制御します。必須の権限が禁止された拡張は導入できず、既に入っていても読み込まれません。禁止された権限を、省略可能な権限（optional）として要求している拡張は、通常どおり導入でき、実行時にその権限の要求が拒否されます。[[5]](#ch54-ref-5) 一方、許可リスト（`ExtensionInstallAllowlist`）に拡張 ID を載せるのは導入を許す設定であり、拡張が要求する権限の制限は `blocked_permissions` で別に指定します。

`runtime_blocked_hosts` は、指定したサイトについて、JavaScript の注入、Cookie へのアクセス、Web 要求の変更などを禁じます。`runtime_allowed_hosts` は逆にそれらを許し、例外を定義できるため、両方の範囲を確認します。どちらも100件まで指定でき、超えた分は無視されます。パスは指定できません。[[5]](#ch54-ref-5) URLBlocklist が制限するのは利用者のページへのアクセスで、runtime ホスト制限が制限するのは拡張がサイトに対して行う操作です。

インストール元の `install_sources` は、既定のスコープでだけ使えます。拡張パッケージ（`.crx`）の場所と、ダウンロードを始めたページの両方が、指定したパターンに合う必要があります。[[5]](#ch54-ref-5) 取得元を許可したことは、拡張が実行時にどのサイトの情報を読めるかを限定したことではありません。供給経路と実行時権限を別に管理します。

拡張アイコンをツールバーへ表示する `toolbar_state`（Edge 103 以降）は、`force_shown`（表示し、利用者は隠せない）、`default_hidden`（既定）、`default_shown`（導入時に表示するが、利用者は隠せる）の3つの値を持ちます。[[5]](#ch54-ref-5) 利用者の UI と関係しますが、表示しているからその拡張に必要以上の権限がないという保証にはなりません。管理しやすい見た目と、技術的な強制条件を分離します。

`ExtensionSettings` は、`ExtensionAllowedTypes`、`ExtensionInstallBlocklist`、`ExtensionInstallForcelist`、`ExtensionInstallSources`、`ExtensionInstallAllowlist` の5つの拡張ポリシーを上書きし得ます。[画面54-11a](#ch54-screen-verify-48-06-a)〜[画面54-11d](#ch54-screen-verify-48-06-h)のブロックリストと許可リストも、この中に入ります。異なる GPO で `ExtensionInstallBlocklist`、Forcelist などを併用している環境では、GPO の優先度だけでなく、Edge 内部での `ExtensionSettings` の適用結果も `edge://policy` で確認します。[[5]](#ch54-ref-5)

さらに詳しく：[3.3 設定値・既定値・上限の一覧](#ch54-settings-reference)

<a id="ch54-observe-edge-ext-allow-block-list" name="ch54-observe-edge-ext-allow-block-list"></a>
<a id="ch54-observe-edge-extension-settings-reg" name="ch54-observe-edge-extension-settings-reg"></a>

#### 2.5.4 拡張機能ポリシーの文字列値と一覧型サブキーの表示

拡張機能を制御するポリシーは、種類によってレジストリの保存形式が異なります。`ExtensionSettings` は `Edge` キー直下の JSON 文字列値として保存され、一覧型ポリシー（`ExtensionInstallForcelist`・`ExtensionInstallBlocklist`・`ExtensionInstallAllowlist`）はサブキー配下に連番の値名で保存されます。それぞれの保存形式に対応するレジストリの状態は次のコマンドで表示できます（一覧は[3.3節](#ch54-settings-reference)）。

```powershell
$base = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'
$es = (Get-ItemProperty $base -ErrorAction SilentlyContinue).ExtensionSettings
[pscustomobject]@{ Key = $base; ExtensionSettings = if ($es) { $es } else { '(not set)' } } | Format-List

@('ExtensionInstallForcelist','ExtensionInstallBlocklist','ExtensionInstallAllowlist') | ForEach-Object {
    $k = "$base\$_"
    $exists = Test-Path $k
    $vals = if ($exists) { ((Get-Item $k).GetValueNames() -join ', ') } else { '(subkey absent)' }
    [pscustomobject]@{ Subkey = $_; Exists = $exists; ValueNames = $vals }
} | Format-Table -AutoSize
```

<a id="ch54-screen-verify-48-12" name="ch54-screen-verify-48-12"></a>
<a id="ch54-screen-verify-48-10" name="ch54-screen-verify-48-10"></a>

![画面54-3 ExtensionSettings 文字列値と拡張機能リストサブキーの確認](../images/captures/VERIFY-54-10.png)

**画面54-3**　ExtensionSettings 文字列値と拡張機能リストサブキーの確認

[画面54-3](#ch54-screen-verify-48-10)の `ExtensionSettings` 照会では `HKLM:\SOFTWARE\Policies\Microsoft\Edge` 直下の `ExtensionSettings` プロパティを参照しており、未設定のため `(not set)` と表示されています（設定時はここに1つの JSON 文字列が入ります）。続く一覧型サブキーの検査では `ExtensionInstallForcelist`、`ExtensionInstallBlocklist`、`ExtensionInstallAllowlist` の3つのサブキーを順に検査しており、いずれも未構成のため `Exists` が `False`、`ValueNames` が `(subkey absent)` です。一覧型のポリシーを有効にした場合は該当サブキーの `Exists` が `True` になり、`ValueNames` に `1, 2, ...` のような連番の値名が並びます。[[4]](#ch54-ref-4)[[8]](#ch54-ref-8) 一覧型ポリシーを `Edge` キー直下の値として `Get-ItemProperty` で読むと、ポリシーが有効でも常に空になるため、サブキーの有無と値名を検査する必要があります。

実機で確かめる：[4.4 拡張機能の導入制限と配布結果を確認する](#ch54-observe-extension-controls)

<a id="ch54-browser-settings" name="ch54-browser-settings"></a>

### 2.6 接続、サイト権限、既定アプリケーション

Edge のプロキシ設定は、ブラウザーが使う接続経路と自動設定を制御します。Windows 全体の WinHTTP、他のアプリケーション、VPN、システムのプロキシとは独立して動作するため、同じ経路になるとは限りません。旧 IEM の Connection Settings と現在の Edge の ProxySettings は、一対一には対応しません。IEM の接続設定は IE の接続設定一式（ダイヤルアップを含む）を取り込むものでしたが[[1]](#ch54-ref-1)[[2]](#ch54-ref-2)、Edge の ProxySettings はブラウザーが使うプロキシの指定だからです。`ProxySettings` は JSON の値で、`ProxyMode`、`ProxyPacUrl`、`ProxyPacMandatory`、`ProxyServer`、`ProxyBypassList` の各項目を持ちます。同名の個別のポリシー（`ProxyMode` など）より優先します[[12]](#ch54-ref-12)。個別のポリシー `ProxyMode` は非推奨で、Edge 91 では動作しないとも記載されています。新規には `ProxySettings` を使います[[13]](#ch54-ref-13)。

プロキシ自動構成（Proxy Auto-Configuration、PAC）ファイルを使う場合は、PAC ファイル取得時の名前解決と通信経路、適用されるプロキシ、例外、認証、キャッシュに加え、PAC ファイルを取得できないときの挙動も事前に試験してください。`ProxySettings` の `ProxyMode` が `pac_script` のとき、`ProxyPacMandatory` を `true` にすると、PAC スクリプトが無効または取得できないときに、直接の接続へ戻らなくなります[[12]](#ch54-ref-12)。IEM の「Automatic browser configuration」は、`.ins` ファイルの URL と自動プロキシの URL を、どちらかまたは両方指定するものでした。[[2]](#ch54-ref-2) `.ins` は IEAK の設定ファイルで、PAC とは役割が違います。旧 IE の自動構成ファイル `.ins` を、現在の Edge の PAC として使うことはできません。

URL 許可・拒否、ダウンロード、SmartScreen、サイト権限、Cookie、証明書、認証の方針はそれぞれ別の機構で制御します。URL の許可ポリシーはアクセス先を許すだけで、そのサイトの証明書エラーや各種サイト権限まで自動的に許可するわけではありません。たとえば、TLS（旧 SSL）の証明書エラーがあるサイトの警告ページから先へ進めるかどうかは、`SSLErrorOverrideAllowed` という別のポリシーで決まります。有効または未構成なら利用者は先へ進め、無効なら進めません（無効にしたうえで特定のオリジンだけ例外を許す場合は `SSLErrorOverrideAllowedForOrigins` を使います）。[[4]](#ch54-ref-4) 必要な機能だけを、最小範囲の URL と権限で許可します。

旧 IE の Trusted Sites ゾーンへ登録していたサイトを、現在の Edge へ広い例外として移すのは危険です。ゾーンはそのサイトに対して多くの動作をまとめて許すため、分けずに移すと必要以上の例外になります。どの業務機能がゾーン設定に依存していたかを確認し、認証、ポップアップ、ダウンロード、ローカル連携などへ分解して現在の設定へ移します。

ホームページ、起動ページ、新しいタブのページ、既定ブラウザーは別の設定です。Home ボタンが企業ページを開くようにしても、新規タブや起動時のページが同じになるとは限りません。たとえば[画面54-8c](#ch54-screen-verify-48-03-c)のように、ホームページの URL（`HomepageLocation`）と「新しいタブのページをホームページにする」（`HomepageIsNewTabPage`）は別のポリシーです。既定ブラウザーは Windows の既定アプリケーション管理と関係し、Edge 本体の表示設定だけでは決まりません。`DefaultBrowserSettingEnabled` は Windows 7 でだけ動作するポリシーで、現行の Windows では、Edge を https と http の既定のハンドラーにするために、既定のアプリケーションの関連付けのファイルを配る必要があります。[[4]](#ch54-ref-4)

管理済み Favorites は利用者への案内を整える設定であり、ホームページを企業ポータルへ向ける設定と合わせて利便性を高める役割を持ちます。いずれも他のサイトへのアクセスを制限する機能ではないため、アクセス制御やデータ流出防止が必要な場合は URL ブロックリストなど別の強制ポリシーで設計します。

さらに詳しく：[3.3 設定値・既定値・上限の一覧](#ch54-settings-reference)

<a id="ch54-observe-edge-ssl-override-reg" name="ch54-observe-edge-ssl-override-reg"></a>

#### 2.6.1 証明書エラーの上書き許可ポリシーのレジストリ表示

TLS/SSL 証明書エラーの警告画面から利用者が先へ進めるかを制御する `SSLErrorOverrideAllowed` と、例外オリジン一覧 `SSLErrorOverrideAllowedForOrigins` の設定状態（仕様は[3.3節](#ch54-settings-reference)）は、クライアント端末のレジストリで次のコマンドにより表示できます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Edge' -ErrorAction SilentlyContinue | Select-Object SSLErrorOverrideAllowed | Format-List
$originsKey = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge\SSLErrorOverrideAllowedForOrigins'
if (Test-Path $originsKey) { Get-ItemProperty $originsKey } else { '(SSLErrorOverrideAllowedForOrigins subkey absent)' }
```

<a id="ch54-screen-verify-48-11" name="ch54-screen-verify-48-11"></a>

![画面54-4 Policies\Microsoft\Edge の SSLErrorOverrideAllowed と例外オリジンサブキーの確認](../images/captures/VERIFY-54-11.png)

**画面54-4**　Policies\Microsoft\Edge の SSLErrorOverrideAllowed と例外オリジンサブキーの確認

[画面54-4](#ch54-screen-verify-48-11)では、1つ目のコマンドの出力は空で、`Edge` キー自体が未作成です。2つ目のコマンドは `(SSLErrorOverrideAllowedForOrigins subkey absent)` を返します。`SSLErrorOverrideAllowed` と例外オリジンのどちらも未設定です。この2つのポリシーは、個人アカウントでサインインしたプロファイルには適用されません。`SSLErrorOverrideAllowed` は未構成または有効（`1`）のとき、利用者が証明書エラーの警告ページから先へ進む操作を許可し、無効（`0`）のとき禁止します。[[4]](#ch54-ref-4) 全体を `0` で禁止したうえで特定のオリジンだけ例外を認める `SSLErrorOverrideAllowedForOrigins` は文字列リスト型のポリシーであり、設定時には[2.5.4節](#ch54-observe-edge-extension-settings-reg)の一覧型ポリシーと同じく `Edge\SSLErrorOverrideAllowedForOrigins` サブキー配下に連番の値（`1`、`2`…）として保存されるため、サブキーの有無と中身を別に確認します。[[4]](#ch54-ref-4)

| `SSLErrorOverrideAllowed` の状態 | 証明書エラー警告画面での挙動 | 確認・戻し方 |
| --- | --- | --- |
| 未構成または `1`（許可・既定） | 「詳細設定」から対象サイトへ進むリンクが表示される | 既定状態 |
| `0`（禁止） | 警告画面に先へ進むリンクが表示されず、利用者がエラーを迂回できない | GPO で無効に設定して `gpupdate /force`（戻すときは `Not configured` へ戻す） |
| `0` ＋ `SSLErrorOverrideAllowedForOrigins` 指定 | 原則禁止のまま、例外一覧に入れたオリジンだけ進める | サブキー配下の連番値と `edge://policy` で対象オリジンを確かめる |

<a id="ch54-ie-mode" name="ch54-ie-mode"></a>

### 2.7 IE モード

[2.6節](#ch54-browser-settings)までの設定は、Chromium で動く通常の Edge に対するものでした。IE モードは、Edge の中で指定した旧サイトだけを IE11 の描画エンジンで開く互換の経路であり、サイトリストという別の入力を持ちます。

<a id="ch54-ie-mode-44bc068" name="ch54-ie-mode-44bc068"></a>

#### 2.7.1 IE モードの位置付けとサイトの指定

IE モードは Edge の中で特定の旧 Web アプリケーションとの互換性を保つための機能です。旧 IE のデスクトップアプリケーションを再配布することでも、IEM の CSE を再有効化することでもありません。ブラウザーの管理は現在の Edge ポリシーと、IE モードのための互換設定で行います。Edge の中で2つの描画経路を切り替える仕組みを[図54-5](#figure-54-browser-policy-02)に示します。

<a id="figure-54-browser-policy-02" name="figure-54-browser-policy-02"></a>

![図54-5 通常 Web と IE モードの限定的な分岐](../images/54-browser-policy-02.png)

**図54-5**　通常 Web と IE モードの限定的な分岐

[図54-5](#figure-54-browser-policy-02)の流れでは、Microsoft Edge はアクセス先の URL をサイトリストと照合して描画経路を振り分けます。通常のサイトは Chromium ベースの通常モードで開き、サイトリストで指定した旧業務サイトだけを IE モードで開きます。この分岐に旧 IEM の CSE や IEAK の設定ファイルは関与しません。

IE モードで開くのは、ポリシーで指定したサイトだけです。指定の方法は次の 2通りです。[[6]](#ch54-ref-6)[[7]](#ch54-ref-7)

| 方法 | 内容 |
| --- | --- |
| Enterprise Mode Site List にサイトを載せる（推奨） | サイトリストで、互換性の必要な URL と起動モードを管理します。リストの配布と更新、端末が取得したバージョン、実際に使われたモードを確認します。 |
| イントラネットのサイトをすべて IE に送る（Send all intranet sites to Internet Explorer） | Local Intranet ゾーンのサイトを対象にします。 |

Local Intranet ゾーンには、明示したサイトのほか、ドットのないホスト名や、PAC がプロキシを経由させないサイトなど、推定で加わるサイトも含まれます。すべての社内サイトを旧モードへ広げると、現行 Web の機能と安全性を不必要に制約します。[Domain Name System](../GLOSSARY.md#term-dns)（DNS）やプロキシを外部の者が制御できる環境では、任意のサイトを IE モードに送り込まれるおそれもあります。[[7]](#ch54-ref-7)

互換設定の中には Windows の Internet Options や IE 関連設定を参照するものもありますが、そこで必要な IE ADMX や Preferences を使うことと IEM の復活は同じではありません。旧 IEM が出力した `install.ins` を配置しても、IE10 以降では IEM の未対応は解消しません。[[2]](#ch54-ref-2)

旧 ActiveX や文書モードに依存するアプリケーションが IE モードで動いても、それは恒久的な安全性の根拠になりません。旧 IE の ActiveX は Edge 拡張へ変換できません。依存するコード、発行元、必要なサイト、権限、サポート、置換計画を、管理対象として記録してください。ブラウザーの互換モードはアプリケーションそのものの脆弱性を修正するものではありません。

IE モードの前提は、OS と Edge の必要な更新、互換コンポーネント、現在の管理用テンプレートなどです。必要な更新プログラムは OS ごとに異なり、古い OS の更新番号の一覧にある KB が Windows Server 2025 でも必要とは限りません。OS のライフサイクルと、IE モードの技術的な前提は、別々に確かめます。

<a id="ch54-ie-mode-b16e74e" name="ch54-ie-mode-b16e74e"></a>

#### 2.7.2 IE モードで使える機能と使えない機能

IE モードは通常のサイトでは Chromium、指定した旧サイトでは IE11 の Trident（IE11 の描画エンジンである MSHTML）を使います。文書モードとエンタープライズモード、ActiveX、BHO（Browser Helper Object）、セキュリティゾーンと保護モード（Protected Mode）に作用する IE の設定、IEChooser で起動した IE の F12 は、IE モードで使える互換機能です。一方、IE のツールバー、ナビゲーションのメニューを制御する IE の設定、IE11 と Edge の F12 は対象外です。[[6]](#ch54-ref-6)

Edge 拡張が IE モードで使える場合も、IE のページに直接作用する拡張は対象外です。[[6]](#ch54-ref-6) 通常の Edge の Web ページで動く拡張でも、IE モードの同じ URL では、IE のページを同じように操作できません。

互換機能として ActiveX が動くことと、対象ランタイムが現在もサポートされることは別です。Silverlight は2021年10月12日にサポートを終了しています。[[6]](#ch54-ref-6) 旧アプリケーションを一時的に維持できても、その依存を、新規開発の推奨技術として広げないでください。

さらに詳しく：[3.2 サイトリストの優先順位](#ch54-ie-mode-9cf28e6)

実機で確かめる：[4.5.1 Edge 側と IE 側のサイトリストを設定したときの優先順位](#ch54-screen-verify-48-08-a-section)

<a id="ch54-observe-edge-version-and-ext-settings" name="ch54-observe-edge-version-and-ext-settings"></a>
<a id="ch54-observe-edge-iemode-policy-reg" name="ch54-observe-edge-iemode-policy-reg"></a>

#### 2.7.3 IE モード関連のレジストリ値と Edge 本体のバージョンの表示

クライアント端末の `HKLM:\SOFTWARE\Policies\Microsoft\Edge` における IE モード関連や拡張機能管理のレジストリ値の有無と、導入済み `msedge.exe` の製品バージョン（配布経路は[2.2節](#ch54-edge-policy-delivery)、切り分け手順は[4.6節](#ch54-edge-diagnostics)）は、次のコマンドで表示できます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Edge' -ErrorAction SilentlyContinue | Select-Object InternetExplorerIntegrationLevel,InternetExplorerIntegrationSiteList | Format-List
Get-Command 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe' -ErrorAction SilentlyContinue | Select-Object Name,Version | Format-Table -AutoSize
```

<a id="ch54-screen-verify-48-09" name="ch54-screen-verify-48-09"></a>

![画面54-5 Policies\Microsoft\Edge の InternetExplorerIntegration 設定と msedge.exe 版数](../images/captures/VERIFY-54-09.png)

**画面54-5**　Policies\Microsoft\Edge の InternetExplorerIntegration 設定と msedge.exe 版数

あわせて、`Policies\Microsoft\Edge` の `ExtensionSettings` の有無と、`msedge.exe` の `VersionInfo`（`ProductName`・`ProductVersion`）を確認するコマンド例です。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Edge' -ErrorAction SilentlyContinue | Select-Object ExtensionSettings | Format-List
(Get-Item 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe' -ErrorAction SilentlyContinue).VersionInfo | Select-Object ProductName,ProductVersion | Format-List
```

<a id="ch54-screen-verify-48-14" name="ch54-screen-verify-48-14"></a>

![画面54-6 msedge.exe の ProductVersion と Policies\Microsoft\Edge\ExtensionSettings](../images/captures/VERIFY-54-14.png)

**画面54-6**　msedge.exe の ProductVersion と Policies\Microsoft\Edge\ExtensionSettings

[画面54-5](#ch54-screen-verify-48-09)と[画面54-6](#ch54-screen-verify-48-14)では、Edge ポリシーを設定していない状態のため `HKLM:\SOFTWARE\Policies\Microsoft\Edge` からの値取得は何も返らず（未設定）、`msedge.exe` の `Version` および `ProductVersion` として `158.0.4370.33` が表示されています。GPO を適用したはずなのに `edge://policy` に設定が現れない場合は、まずこのように `Policies\Microsoft\Edge` キーに値が届いているかを確認し、次に端末側の `msedge.exe` のメジャーバージョンが各ポリシーのサポート対象バージョン（たとえばクラウドサイトリストなら Edge 93 以降）を満たしているかを照合します。[[4]](#ch54-ref-4)

<a id="ch54-iem-migration" name="ch54-iem-migration"></a>

### 2.8 IEM からの移行の進め方

旧 IEM の設定は、現在の Edge へそのまま移せません。移行は、設定ごとに目的を確かめて、現在の管理機構で作り直す作業になります。

最初に旧 IEM の設定、旧 IE の ADMX、Preferences、IEAK、ログオンスクリプト、手動レジストリ、ブラウザー同期を棚卸しします。入力元が複数あると、旧 GPO を削除しても別の入力から同じ見た目が残るため、1つの画面の見た目だけでは、どの設定が適用されているのかが分かりません。旧 GPO のファイルとレポートを保存し、何の業務要件を実現していたかを記録します。IEM の設定を持つ GPO は、SYSVOL の `Policies\{GPO の GUID}\User\Microsoft\IEAK` 配下に `install.ins` や `Branding` のファイルがあるかで見分けられます。ローカル GPO では `%windir%\System32\GroupPolicy\User\Microsoft\IEAK` です[[1]](#ch54-ref-1)。IEM の CSE は `HKLM\Software\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions` に登録されて動く拡張でしたが[[1]](#ch54-ref-1)、Windows 11 には、この登録（`{A2E30F80-D7DE-11d2-BBDE-00C04F86AE3B}`）がありません。

次に、外観、URL の登録項目、接続、セキュリティ、認証、拡張、互換性、更新へ分類します。現在の Edge に同等の項目がない場合は、無理にレジストリを再現せず要件を見直します。例えば旧ロゴやタイトルのカスタマイズは、現在の安全な組織ページや管理 Favorites へ要件を再表現する場合があります。旧 IEM の項目を、満たしたい要件に分解してから現行の設定へ移す対応を、[図54-6](#figure-54-browser-policy-11)に示します。

<a id="figure-54-browser-policy-11" name="figure-54-browser-policy-11"></a>

![図54-6 旧 IEM の項目を要件から現行の設定へ](../images/54-browser-policy-11.png)

**図54-6**　旧 IEM の項目を要件から現行の設定へ

[図54-6](#figure-54-browser-policy-11)のとおり、旧 IEM の項目はそのまま現行ポリシーへ移すのではなく、まず満たしたい要件へ分解してから Edge 側の扱いを選びます。ブランド設定には置き換え先のない項目があり、接続設定と ProxySettings も一対一では対応しません。セキュリティゾーンは機能ごとに分けて移行します。

IE10・IE11 向けに示された IEM の項目ごとの置き換え先[[2]](#ch54-ref-2) と、現在の Edge で検討する設定は次のとおりです。

| IEM の項目 | IE10・IE11 での置き換え先[[2]](#ch54-ref-2) | 現在の Edge で検討する設定 |
| --- | --- | --- |
| ブラウザーのタイトル | IEAK 11 の Browser User Interface | —（要件から見直す） |
| ツールバーのボタン（背景は廃止） | IEAK 11 の Browser User Interface | —（要件から見直す） |
| カスタムのロゴとアニメーション | なし | —（要件から見直す） |
| 接続設定、プロキシ設定 | Preferences の Internet Settings の Connections タブ、または IEAK 11 | `ProxySettings` の `ProxyMode`・`ProxyServer`・`ProxyBypassList`（ブラウザーのプロキシだけ）[[12]](#ch54-ref-12) |
| 自動構成（Automatic browser configuration） | Preferences の Internet Settings の Automatic Configuration タブ、または IEAK 11 | `ProxySettings` の `ProxyPacUrl`（`.ins` は使えない）[[12]](#ch54-ref-12) |
| ユーザーエージェント文字列 | なし | —（要件から見直す） |
| Favorites と Links | IEAK 11 | `ManagedFavorites`[[14]](#ch54-ref-14) |
| 重要な URL（ホーム、サポート） | Preferences の Internet Settings の General タブ（ホーム）、または IEAK 11 | `HomepageLocation`（Home ボタン）、`RestoreOnStartup` と `RestoreOnStartupURLs`（起動時のページ）[[15]](#ch54-ref-15)[[16]](#ch54-ref-16)[[17]](#ch54-ref-17) |
| セキュリティゾーン | Preferences の Internet Settings の Security タブ、または IEAK 11 | 要件から見直す。認証、ポップアップ、ダウンロードなどの機能ごとに分けて設定する案もある（[2.6節](#ch54-browser-settings)） |
| コンテンツレーティング | IEAK 11 | —（要件から見直す） |
| Authenticode の設定 | なし | —（要件から見直す） |
| プログラム | Preferences の Internet Settings の Programs タブ、または IEAK 11 | 要件から見直す。既定のアプリケーションの関連付けのファイルも検討する（[2.6節](#ch54-browser-settings)） |
| 高度な設定の Corporate settings | IEAK 11 の Additional Settings | —（要件から見直す） |
| 高度な設定の Internet settings | Preferences の Internet Settings の Advanced タブ、または IEAK 11 | —（要件から見直す） |

IE11 の時点では、グループポリシーの基本設定（Preferences）と IEAK 11 はどちらも非同期に処理されるため、設定のまとまりごとにどちらか一方だけを使うよう案内されていました[[2]](#ch54-ref-2)。旧環境に両方が残っていると、どちらの値が適用されていたかを一方の設定だけでは判断できません。

ホームと起動時のページは、Edge では別のポリシーです。`HomepageLocation` は Home ボタンで開くページで、起動時に開くページは `RestoreOnStartup` 系のポリシーが決めます[[15]](#ch54-ref-15)。`RestoreOnStartup` は起動時の動作を数値で指定し、`5` が新しいタブ、`1` が前回のセッションの復元、`4` が URL の一覧、`6`（Edge 125 以降）が URL の一覧と前回のセッションです。`RestoreOnStartupURLs` は、`RestoreOnStartup` を `4` にしたときに開く URL の一覧を指定します[[16]](#ch54-ref-16)[[17]](#ch54-ref-17)。

安全性の要件は強制ポリシー、利用者が変更してよい初期値は推奨ポリシーなど、現在の Edge のポリシーで設定します。IEM にも Preference モードがあり、高度な設定（Corporate settings、Internet settings）はそこでだけ使えました。[[2]](#ch54-ref-2) 当時もポリシー（利用者が変更できない）と Preference モードの設定（利用者が変更できる）を区別していたので、考え方は似ています。ただし、旧 IEM の Preference モードと Edge の recommended は、別々に実装されています。同じ名前の値は、そのまま移せません。

検証には管理された組織プロファイル、個人プロファイル、共有端末、通常 Edge と IE モード、オフラインと PAC 不通、Edge 更新を含めます。新しい GPO が適用されたこと、Edge が設定を読み取ったこと、実際の業務サイトが動作したことは、失敗する場所がそれぞれ違うため、別々に確認します。

撤去は新しい設定の配布と実効動作を確認してから行います。Policies キーに入る管理用テンプレートのポリシーは、未構成に戻せば値が消えます（[画面54-8d](#ch54-screen-verify-48-03-e)）。一方、旧 IEM が既に動作しなくても、グループポリシーの基本設定（Preferences）、手動のレジストリ値、IEAK の設定など別の入力が、GPO のリンクを外した後も残っている場合があります。旧 GPO のリンクを外すだけで過去の設定値がすべて元に戻るとは限りません。移動ユーザープロファイルを使い続けている環境では、IEM の CSE がコピーしたファイル（[3.1.1節](#ch54-archived-iem-settings-5fe2759)）がプロファイルに残っていないかも確かめます。何を削除し、何を維持するかを設定ごとに決めます。

旧 IEM の GPO を保管する目的は、過去にどの要求を満たしていたかを読めるようにすることであり、現在の端末へ再適用するためではありません。旧 IEM の編集画面には、開いた管理端末自身の現在設定を取り込み、保存時に GPO を上書きし得る動作がありました[[1]](#ch54-ref-1)。そのため、調査用の IEM を編集した旧環境と現行の管理環境を混在させると、GPO が意図せず書き換わったり、旧形式で再保存されたりするおそれがあります。保存したレポートとファイルのバージョンを読み取りで確認し、現行 Edge 向けの設定は別に管理します。

移行の一覧には旧項目、新しい目的、現行ポリシー、強制か推奨か、対象スコープ、検証した Edge バージョンと Windows バージョンを載せます。旧画面と新画面の名称を並べただけの表では、旧設定が果たしていた要件を新しい管理機構でどう満たすかが分かりません。この対応を一覧にすることで、要件を実際の管理機構で維持できます。

さらに詳しく：[3.1 歴史的背景：旧 IEM の構成](#ch54-archived-iem-settings)、[3.2 サイトリストの優先順位](#ch54-ie-mode-9cf28e6)

実機で確かめる：[4.6 ポリシーが適用されない原因を確認する](#ch54-edge-diagnostics)

<a id="ch54-observations" name="ch54-observations"></a>

### 2.9 状態の確認に使う値とコマンド

Microsoft Edge のポリシーが端末に届き、期待どおりに機能しているかを切り分ける際は、レジストリの Policies キー、`edge://policy`、`edge://compat/enterprise`、導入済み Edge のバージョンを順に確認します。主な値と確認手段は次のとおりです。

| 値・状態 | 意味 | 確認方法・コマンド | 関連する節 |
| --- | --- | --- | --- |
| `Policies\Microsoft\Edge` と `Recommended` キー | GPO が端末へ届けた強制設定と推奨設定の生値 | `reg query HKLM\SOFTWARE\Policies\Microsoft\Edge /s`、`Test-Path` | [2.3.1節](#ch54-observe-edge-recommended-vs-mandatory)、[4.2.2節](#ch54-screen-verify-48-03-a-section) |
| `Source`／`Applies To`／`Level`／`Status` | Edge が認識したポリシーの取得元、スコープ、レベル、競合や構文エラーの有無 | `edge://policy` | [2.2節](#ch54-edge-policy-delivery)、[4.3.1節](#ch54-screen-verify-48-04-a-section)、[4.6節](#ch54-edge-diagnostics) |
| `ExtensionSettings` と拡張機能リストサブキー | 拡張機能の導入モード・権限・ホスト制限の JSON 値と一覧型サブキーの優先関係 | `Get-ItemProperty`、`edge://policy`、`edge://extensions` | [2.5.4節](#ch54-observe-edge-extension-settings-reg)、[4.4節](#ch54-observe-extension-controls) |
| `Version number`／`Location`（IE モード） | Edge が実際に採用した単一のサイトリストの版番号と取得先 URL | `edge://compat/enterprise`（[画面54-13a](#ch54-screen-verify-48-08-a)） | [3.2節](#ch54-ie-mode-9cf28e6)、[4.5.1節](#ch54-screen-verify-48-08-a-section) |
| `msedge.exe` のバージョン | 対象ポリシーの最小サポートバージョンを満たしているかの判定基準 | `(Get-Item ...\msedge.exe).VersionInfo` | [2.7.3節](#ch54-observe-edge-iemode-policy-reg)、[4.6節](#ch54-edge-diagnostics) |

<a id="ch54-details" name="ch54-details"></a>

## 3. 詳細：ブラウザーポリシーを支える内部の構造と動作

<a id="ch54-archived-iem-settings" name="ch54-archived-iem-settings"></a>

### 3.1 歴史的背景：旧 IEM の構成

前提：[2.1 IEM の終了と現在のブラウザー管理](#ch54-browser-management)、[2.8 IEM からの移行の進め方](#ch54-iem-migration)

IEM は IE10 以降では動作しません（[2.1節](#ch54-browser-management)）。構成を調べるのは、移行前に保存した GPO のファイルから、どの要件を満たしていたかを特定するときです。現在の端末に適用するための設定ではありません。

<a id="ch54-archived-iem-settings-5fe2759" name="ch54-archived-iem-settings-5fe2759"></a>

#### 3.1.1 IEM の論理構成

旧 IEM は Group Policy Object Editor のサーバー側編集拡張、IEAK エンジン、Internet Options、GPO の User 側ファイル、クライアントの IEM CSE とブランド DLL から構成されました。管理者は自身の端末に構成した IE 設定を取り込み、GPO を介してクライアントへ配布していました（[図54-7](#figure-54-browser-policy-03)）[[1]](#ch54-ref-1)。

<a id="figure-54-browser-policy-03" name="figure-54-browser-policy-03"></a>

![図54-7 旧 IEM の編集データとクライアントでの反映](../images/54-browser-policy-03.png)

**図54-7**　旧 IEM の編集データとクライアントでの反映

[図54-7](#figure-54-browser-policy-03)に示した旧 IEM の仕組みでは、管理端末で取り込んだ設定が GPO にファイルとして保存され、旧 IE のクライアントへ配布されました。クライアント側ではまず IEM CSE がファイルをコピーし、その後にブランド DLL がレジストリへ反映する2段階だったため、ファイルが届くこととレジストリへ反映されることは別問題でした。現在の Edge は、このファイルを参照しません。

管理端末のレジストリと、GPO に保存された設定は別です。Windows Server 2003 の IEM では、Modify Settings を開くと管理端末の現在の設定が取り込まれ、保存によって GPO を上書きすることがありました。そのため、当時の設定を確認するには GPMC の設定レポートを使う必要がありました。[[1]](#ch54-ref-1)

古い「設定のインポート」と現在の ADMX ポリシーの編集は別の操作です。ADMX ポリシーでは、管理者は ADMX で定義された項目の値を GPO へ保存するのであり、管理端末の個人ブラウザー状態を丸ごとコピーすることが通常の操作ではありません。

旧クライアントでは、CSE が IEAK 設定ファイルをユーザープロファイルの `Application Data\Microsoft\Internet Explorer\Custom Settings\Custom0` へコピーし、ブランド DLL が適切なレジストリ位置へ反映しました。接続設定は `Application Data\Microsoft\Network\Connections\pbk\Rasphone.pbk` にも書かれました。元の GPO のディレクトリ構成とユーザープロファイル内の構成は異なり、コピーされた状態と適用済みレジストリの状態を分離する必要がありました。コピーされたファイルがあっても、レジストリへ反映されたとは限らないため、障害のときはどちらで止まったかを別々に調べました。[[1]](#ch54-ref-1) Windows 11 の端末には、ユーザープロファイルの `Custom Settings` のフォルダーと `Rasphone.pbk` がなく、ローカル GPO の `User\Microsoft\IEAK` のフォルダーもありません。`Custom Settings` のフォルダーが見つかれば、IEM を処理していた旧環境から移動ユーザープロファイルで持ち越された可能性があります。ローカル GPO の `IEAK` が見つかれば、IEM の設定がローカルに保存されていた可能性があります。

ユーザープロファイル内のファイルは利用者が変更できる場合がありますが、Policies 配下の強制設定への書き込みは制限されます。移動ユーザープロファイルを使うと、コピーされたブランド設定がプロファイルと一緒に別端末へ移り、GPO の対象と異なる場所で影響する可能性がありました。現在のブラウザー同期と同じ動作ではありませんが、どの設定がどこに保存され、だれが管理するかを分けて考える点は共通します。

<a id="ch54-archived-iem-settings-2e16a57" name="ch54-archived-iem-settings-2e16a57"></a>

#### 3.1.2 IEM の設定ファイルと用途

旧 IEM の基本ファイルは install.ins で、GPO の User 側の Microsoft\IEAK 配下（ドメインの GPO では `\\<ドメインの FQDN>\Sysvol\<ドメインの FQDN>\Policies\{GPO の GUID}\User\Microsoft\IEAK`）に格納されました。Branding 配下にはロゴ、ツールバーボタン、接続設定、セキュリティゾーン、コンテンツレーティング、Authenticode、プログラム、企業向け設定などに対応するファイルが保存されました。[[1]](#ch54-ref-1)

ブラウザーのタイトル、画像、ユーザーエージェントの追加文字列といったブランド設定は、企業の外観を統一する用途でした。一方、プロキシ、接続、セキュリティゾーン、信頼する発行元は通信と安全性へ作用します。設定を同じ「IE 設定」と呼んでも、対象と影響は異なります。

Favorites と Links は利用者へ URL の登録項目を提供し、Home/Support URL は既定の案内先を設定しました。Programs は、インターネット関連の既定アプリケーションに関する設定でした。これらの旧設定を現在の Edge へ同名項目としてすべて移せるわけではありません。廃止された外観や機能に現在の Edge に同等のポリシーがない場合、何のための設定だったかから業務要件を考え直す必要があります。たとえば IE11 の時点で、カスタムのロゴ、ユーザーエージェント文字列、Authenticode の設定には、すでに置き換え先がありませんでした。[[2]](#ch54-ref-2) Edge の項目名で探しても見つからないので、実現したかった要件から再定義します。

旧 IEM の SecZones、Ratings、Authcode などの INF ファイルは、IEM の CSE が読むファイルであり、Edge は読みません（[2.1節](#ch54-browser-management)）。旧 GPO にこれらのファイルが残っていても、現在の Edge の設定としては機能せず、現在のブラウザーに適用されている根拠にはなりません。旧セキュリティゾーン、Windows の Internet Options、IE モードの互換機能、Edge のサイト権限は、それぞれ別々に評価する対象です（[2.6節](#ch54-browser-settings)、[2.7.2節](#ch54-ie-mode-b16e74e)）。

<a id="ch54-ie-mode-9cf28e6" name="ch54-ie-mode-9cf28e6"></a>

### 3.2 サイトリストの優先順位

前提：[2.7 IE モード](#ch54-ie-mode)

Enterprise Mode Site List は1つだけが採用されます。Edge の `Configure the Enterprise Mode Site List`（`InternetExplorerIntegrationSiteList`、Windows 版 Microsoft Edge 78 以降[[4]](#ch54-ref-4)）は、`Configure Internet Explorer integration`（`InternetExplorerIntegrationLevel`）が有効なとき、IE の `Use the Enterprise Mode IE website list`（`EnterpriseMode\SiteList`）より優先します。[[6]](#ch54-ref-6)[[7]](#ch54-ref-7) Edge 側のポリシーは必須ではなく、IE 側のポリシーで本番のリストを全利用者に、Edge 側のポリシーで試験用のリストを一部の利用者に配る使い方ができます。[[7]](#ch54-ref-7) さらに、Microsoft 365 管理センターのクラウドのサイトリスト（`InternetExplorerIntegrationCloudSiteList`、Edge 93 以降）を設定すると、Edge のリストを指定するポリシーと IE のリストを指定するポリシーの両方より優先します。ただし、職場または学校のアカウントで Edge にサインインしていなければ、クラウドのリストは取得されません。[[4]](#ch54-ref-4) 旧 IE 側と Edge 側へ違うリストを配置したとき、両方の URL が自動的に合算されるわけではありません。3つのリストの優先順位を[図54-8](#figure-54-browser-policy-10)に示します。

<a id="figure-54-browser-policy-10" name="figure-54-browser-policy-10"></a>

![図54-8 IE モードのサイトリストの優先順位](../images/54-browser-policy-10.png)

**図54-8**　IE モードのサイトリストの優先順位

[図54-8](#figure-54-browser-policy-10)にある3つのサイトリストは、クラウドのリスト、Edge のリスト、IE のリストの順に優先され、上位のリストが有効ならそれが採用されます。複数のリストが設定されていても内容は合算されず、採用されるのは常に1つだけです。

共有やサーバー上のサイトリスト XML を更新した直後に端末で版番号が変わらない場合は、更新間隔の既定値も確認します。更新間隔を決める `InternetExplorerIntegrationSiteListRefreshInterval`（分単位、最小30分）が未構成または無効のとき、Edge 110 以降の既定の更新間隔は 10,080分（7日間）です（Edge 93〜109 では 120分、Edge 93 より前は 30分）。[[9]](#ch54-ref-9) そのため、取得経路に問題がなくても、差し替えた直後は端末が古い版を持ち続けます。すぐに確認したいときや試験では、`edge://compat/enterprise` の `Force update` で再取得してから、`Version number` と `Location` を照合します。なお、`InternetExplorerIntegrationSiteListRefreshInterval` 自体は動的更新に対応しておらず、変更の反映にはブラウザーの再起動が必要です。[[9]](#ch54-ref-9)

実機で確かめる：[4.5.1 Edge 側と IE 側のサイトリストを設定したときの優先順位](#ch54-screen-verify-48-08-a-section)

<a id="ch54-settings-reference" name="ch54-settings-reference"></a>

### 3.3 設定値・既定値・上限の一覧

前提：[2.2 Edge のポリシーが端末に届くまで](#ch54-edge-policy-delivery)、[2.3 強制ポリシーと推奨ポリシー](#ch54-mandatory-recommended)、[2.5 拡張機能の管理](#ch54-extension-controls)、[2.7 IE モード](#ch54-ie-mode)

本章で扱う Microsoft Edge の管理レジストリ、主なポリシー値、既定値および上限を次の表にまとめます。コンピューター側の設定は `HKLM\SOFTWARE\Policies\Microsoft\Edge`、ユーザー側の設定は `HKCU\SOFTWARE\Policies\Microsoft\Edge` が基準キーになります。[[3]](#ch54-ref-3)[[4]](#ch54-ref-4)

| 項目・ポリシー名 | 保存先・型 | 既定値・上限・動作条件 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| 強制ポリシーの基準キー | `...\Policies\Microsoft\Edge` | `Level: Mandatory` として扱われ、利用者設定および推奨値に優先します。GPO で未構成に戻すと値は削除されます。 | [2.2節](#ch54-edge-policy-delivery)、[2.3節](#ch54-mandatory-recommended) | [4.2.2節](#ch54-screen-verify-48-03-a-section)、[2.3.1節](#ch54-observe-edge-recommended-vs-mandatory) |
| 推奨ポリシーのサブキー | `...\Policies\Microsoft\Edge\Recommended` | `Level: Recommended` として初期値を与え、利用者が変更できます。`Can be recommended: Yes` の項目だけ利用可能です。 | [2.3節](#ch54-mandatory-recommended) | [4.3.1節](#ch54-screen-verify-48-04-a-section)、[2.3.1節](#ch54-observe-edge-recommended-vs-mandatory) |
| `EdgeManagementPolicyOverridesPlatformPolicy` | `Edge` 直下（`REG_DWORD`、Edge 119 以降） | 未構成または `0`（既定）では GPO や MDM の platform policy が優先、`1` ではコンピュータースコープのクラウド管理ポリシーが優先します。 | [2.4節](#ch54-profile-scope) | [4.6節](#ch54-edge-diagnostics) |
| 個人アカウントのプロファイル適用 | プロファイル単位の判定（Edge 116 以降） | 個人アカウントでサインインしたプロファイルには、`ExtensionInstallBlocklist` や `ExtensionInstallAllowlist` など一部のポリシーが適用されません。 | [2.4節](#ch54-profile-scope) | [4.6節](#ch54-edge-diagnostics) |
| `ExtensionSettings` | `Edge` 直下（`REG_SZ`、JSON 文字列） | 未構成時は制限なし。`installation_mode` は `allowed`（既定）、`blocked`、`force_installed`、`normal_installed`、`removed` の 5値で、個別の拡張機能ポリシー 5種を上書きし得ます。 | [2.5.2節](#ch54-extension-controls-b56eb97)、[2.5.3節](#ch54-extension-controls-25b5b79) | [2.5.4節](#ch54-observe-edge-extension-settings-reg)、[4.4.1節](#ch54-screen-verify-48-05-a-section)、[4.4.3節](#ch54-screen-verify-48-07-a-section) |
| `ExtensionInstallForcelist`／`Blocklist`／`Allowlist` | `Edge\<ポリシー名>` サブキー配下の値名 `1`, `2`, …（`REG_SZ`） | 一覧型のためサブキーに保存されます。`Blocklist` に `*` を入れると、`Allowlist` に明示した署名済みの拡張以外がすべてブロックされます。 | [2.5.1節](#ch54-extension-controls-4255fee) | [2.5.4節](#ch54-observe-edge-extension-settings-reg)、[4.4.2節](#ch54-screen-verify-48-06-a-section) |
| `runtime_blocked_hosts`／`runtime_allowed_hosts` | `ExtensionSettings` 内の配列 | それぞれ最大 100件（100件を超えた要素は無視されます）。URL のパス部分は指定できません。 | [2.5.3節](#ch54-extension-controls-25b5b79) | [2.5.4節](#ch54-observe-edge-extension-settings-reg)（`ExtensionSettings` 文字列値確認） |
| `toolbar_state` | `ExtensionSettings` 内の文字列（Edge 103 以降） | 既定は `default_hidden`。ほかに `force_shown`（固定表示）、`default_shown`（初期表示・非表示化可）を指定できます。 | [2.5.3節](#ch54-extension-controls-25b5b79) | [2.5.4節](#ch54-observe-edge-extension-settings-reg)（`ExtensionSettings` 文字列値確認） |
| Edge 更新管理ポリシー（`EdgeUpdate`） | `HKLM\SOFTWARE\Policies\Microsoft\EdgeUpdate`（`UpdateDefault`・`TargetChannel`・`TargetVersionPrefix`） | `msedgeupdate.admx` で配布し、Edge 本体の更新可否・リリースチャネル・目標バージョンを制御します。 | [2.2節](#ch54-edge-policy-delivery) | [4.2.1節](#ch54-screen-verify-48-02-a-section)、[2.7.3節](#ch54-observe-edge-iemode-policy-reg) |
| `SSLErrorOverrideAllowed`／`SSLErrorOverrideAllowedForOrigins` | `Edge` 直下（`REG_DWORD`）／`Edge\SSLErrorOverrideAllowedForOrigins` サブキー | 未構成または `1`（既定）では証明書警告ページから先へ進めます。`0` で禁止し、特定オリジンのみ例外許可するときはサブキー側のリストを使います。 | [2.6節](#ch54-browser-settings) | [2.6.1節](#ch54-observe-edge-ssl-override-reg) |
| `InternetExplorerIntegrationLevel` | `Edge` 直下（`REG_DWORD`） | `1` で IE モード統合を有効化します。動的更新非対応（`Dynamic Policy Refresh: No`）のため、反映にはブラウザーの再起動が必要です。 | [2.7.1節](#ch54-ie-mode-44bc068) | [4.5.1節](#ch54-screen-verify-48-08-a-section)、[2.7.3節](#ch54-observe-edge-iemode-policy-reg) |
| サイトリスト指定ポリシーの優先順位 | `InternetExplorerIntegrationCloudSiteList`／`InternetExplorerIntegrationSiteList`／IE 側 `EnterpriseMode\SiteList` | クラウド（Microsoft Edge 93 以降・組織アカウントのサインインが必要）＞ Edge 側（Windows 版 Microsoft Edge 78 以降）＞ IE 側の順で 1つだけが採用され、複数リストは合算されません[[4]](#ch54-ref-4)。 | [3.2節](#ch54-ie-mode-9cf28e6) | [4.5.1節](#ch54-screen-verify-48-08-a-section) |
| `InternetExplorerIntegrationSiteListRefreshInterval` | `Edge` 直下（`REG_DWORD`、分単位、Edge 93 以降） | 最小 30分。未構成または無効時の既定は Edge 110 以降で 10,080分（7日間。Edge 93〜109 は 120分）。反映にはブラウザーの再起動が必要です。 | [3.2節](#ch54-ie-mode-9cf28e6) | [4.5.1節](#ch54-screen-verify-48-08-a-section) |

<a id="ch54-hands-on" name="ch54-hands-on"></a>

## 4. 実機で確かめる：ブラウザーポリシーの動作と設定による違い

<a id="ch54-ho-tools" name="ch54-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章の確認では、管理端末でグループポリシー管理コンソール（`gpmc.msc`）とグループポリシー管理エディターを使い、クライアント端末で PowerShell、`reg query`、`gpupdate`、および Microsoft Edge の内部ページ（`edge://policy`、`edge://extensions`、`edge://compat/enterprise`）を使います。SYSVOL の Central Store の読み取りにはドメインユーザー権限、テンプレートの配置には `PolicyDefinitions` フォルダーへの書き込み権限（Domain Admins など）、GPO の編集には対象 GPO の編集権限が必要です。クライアント側の `HKLM:\SOFTWARE\Policies\Microsoft\Edge` や `edge://policy` の読み取りだけであれば、通常のサインインユーザーでも確認できます。

IE モードのサイトリスト XML（`sitelist-a.xml`・`sitelist-b.xml`）はファイルサーバー共有 `\\srv01\share` に配置し、ホームページ設定や IE モードの検証には社内ポータル・旧業務サイトの例示 URL（`https://intranet.ad.example.com/`、`legacy-a.ad.example.com`）を使います。

試験用オブジェクトを作成して確認する手順では、次の対象を使い、確認後に片付けます。

| 試験用オブジェクト | 種類 | 作成・使用する節 | 片付ける節・方法 |
|---|---|---|---|
| `Edge-Policy-Test`（リンク先 `OU=Tests,DC=ad,DC=example,DC=com`） | 試験用 GPO | [4.2節](#ch54-observe-edge-policy-delivery)〜[4.5節](#ch54-observe-ie-mode) | 各節の確認後に設定を `Not configured` へ戻すかリンクを解除し `gpupdate /force` を実行 |
| `\\srv01\share\sitelist-a.xml`、`\\srv01\share\sitelist-b.xml` | 検証用 IE モードサイトリスト XML | [4.5.1節](#ch54-screen-verify-48-08-a-section) | [4.5.1節](#ch54-screen-verify-48-08-a-section)末尾で `Remove-Item` により削除 |

次の表に、本章の確認で状態を変える操作と戻し方をまとめます。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| Central Store への `msedge.admx`／`msedgeupdate.admx` と ADML の配置 | ドメイン内のすべての管理端末で、GPO 編集時に参照される Edge テンプレートの定義版が変わります。 | 配置前に既存の `PolicyDefinitions` をバックアップし、元の定義ファイルへ戻せる状態にしてから作業してください。 |
| GPO での Edge ポリシー（ホームページ、推奨／強制、拡張機能、IE モード）の設定 | リンク先の[組織単位](../GLOSSARY.md#term-ou)（OU）の端末・ユーザーで設定の固定、拡張機能の導入可否や自動導入、サイトを開くモードが変わります。 | 試験用 OU に限定してリンクし、確認後は設定を `Not configured`（未構成）へ戻して `gpupdate /force` を実行し、`Policies` キーから値が消え `edge://policy` と `edge://compat/enterprise` が元に戻ったことを確認してください。 |

<a id="ch54-observe-edge-policy-delivery" name="ch54-observe-edge-policy-delivery"></a>

### 4.2 管理用テンプレートと端末に届いたポリシーを確認する

[2.2節](#ch54-edge-policy-delivery)で説明した配布経路を確かめるため、管理端末が参照する Central Store のファイルと、クライアント端末で Edge に渡った値をそれぞれ確認します。

<a id="ch54-screen-verify-48-02-a-section" name="ch54-screen-verify-48-02-a-section"></a>

#### 4.2.1 Central Store に置いた Edge の ADMX と ADML

ドメインの Central Store で、ADMX と言語別の ADML が置かれている場所を調べる確認コマンドの例です（テンプレートを新規配置する場合は Domain Admins などの権限が必要であり、既存定義の上書きに注意します）。`ad.example.com` は対象ドメインの DNS 名に置き換えます。

```powershell
Get-ChildItem -Path '\\ad.example.com\SYSVOL\ad.example.com\Policies\PolicyDefinitions' -Recurse -Include msedge*.admx,msedge*.adml |
    Select-Object Directory,Name,Length,LastWriteTime | Format-Table -AutoSize
```

<a id="ch54-screen-verify-48-02-a" name="ch54-screen-verify-48-02-a"></a>

![画面54-7a Central Store に置いた Edge の ADMX と ADML](../images/captures/VERIFY-54-02-a.png)

**画面54-7a**　Central Store に置いた Edge の ADMX と ADML

<a id="ch54-screen-verify-48-02-b" name="ch54-screen-verify-48-02-b"></a>

![画面54-7b Central Store の定義から作られた Edge のノード](../images/captures/VERIFY-54-02-b.png)

**画面54-7b**　Central Store の定義から作られた Edge のノード

Microsoft Edge のエンタープライズ向けのページから管理用テンプレートを入手し、`msedge.admx` と `msedgeupdate.admx` を Central Store（ドメインの SYSVOL の PolicyDefinitions フォルダー）へ、ADML を言語のフォルダーへ置きます。[[3]](#ch54-ref-3) Central Store のパスは `\\ad.example.com\SYSVOL\ad.example.com\Policies\PolicyDefinitions` の形です。Edge 157 の管理用テンプレートを置いた Central Store から `msedge*.admx` と `msedge*.adml` を抽出して一覧にすると、[画面54-7a](#ch54-screen-verify-48-02-a)のようになります。ADMX は `PolicyDefinitions` の直下に `msedge.admx` と `msedgeupdate.admx`、ADML は `en-US` と `ja-JP` のフォルダーに `msedge.adml` と `msedgeupdate.adml` が1つずつ、計6ファイルです。ADMX（定義）は言語に依存せず、ADML（表示名と説明）が言語ごとのフォルダーに置かれます。

Edge の設定を扱う試験用 GPO をエディターで開き、`Computer Configuration` > `Policies` > `Administrative Templates` を選ぶと、[画面54-7b](#ch54-screen-verify-48-02-b)のようになります。ノードの説明に「Administrative Templates: Policy definitions (ADMX files) retrieved from the central store.」と出ており、エディターが Central Store の定義を読んでいることが分かります。右ペインには「Microsoft Edge」（強制ポリシー）、「Microsoft Edge - Default Settings (users can override)」（推奨ポリシー）、「Microsoft Edge Update」の3つのノードが並びます。[[3]](#ch54-ref-3) 推奨のノードがあるのは、`msedge.admx` が強制と推奨の2つの分類を定義するためです。定義ファイルを配置しただけの段階では、どの端末のレジストリ値も Edge の動作も変わりません。

<a id="ch54-screen-verify-48-03-a-section" name="ch54-screen-verify-48-03-a-section"></a>

#### 4.2.2 設定前後の edge://policy と Policies キーの値

関連する説明：[2.2節](#ch54-edge-policy-delivery)

試験用 OU にリンクした GPO でコンピューター側とユーザー側の Edge ポリシーを設定し、適用前後と「未構成」へ戻した後のレジストリ値および `edge://policy` の表示を比較します。GPO の状態を変える操作を含むため、試験用 OU に限定して実施し、確認後は両方の項目を `Not configured` に戻して `gpupdate /force` で値が消えたことを確かめます。

```powershell
gpupdate /force
reg query HKLM\SOFTWARE\Policies\Microsoft\Edge /v HomepageLocation
reg query HKCU\SOFTWARE\Policies\Microsoft\Edge /v HomepageIsNewTabPage
```

<a id="ch54-screen-verify-48-03-a" name="ch54-screen-verify-48-03-a"></a>

![画面54-8a 設定前の edge://policy](../images/captures/VERIFY-54-03-a.png)

**画面54-8a**　設定前の edge://policy

<a id="ch54-screen-verify-48-03-b" name="ch54-screen-verify-48-03-b"></a>

![画面54-8b gpupdate の後に Policies キーの値を読む](../images/captures/VERIFY-54-03-b.png)

**画面54-8b**　gpupdate の後に Policies キーの値を読む

<a id="ch54-screen-verify-48-03-c" name="ch54-screen-verify-48-03-c"></a>

![画面54-8c 設定後の edge://policy（2つの値が届く）](../images/captures/VERIFY-54-03-c.png)

**画面54-8c**　設定後の edge://policy（2つの値が届く）

<a id="ch54-screen-verify-48-03-e" name="ch54-screen-verify-48-03-e"></a>

![画面54-8d 未構成に戻した後の edge://policy](../images/captures/VERIFY-54-03-e.png)

**画面54-8d**　未構成に戻した後の edge://policy

設定の前にクライアントで `edge://policy` を開くと、[画面54-8a](#ch54-screen-verify-48-03-a)のようになります。Status に「Microsoft Edge Update Version: 1.3.315.17」が出て、「Microsoft Edge Policies」、「Policy Precedence」、「Extension Install Policies」はいずれも「No policies set」です。次に GPO で、コンピューターの構成の `Configure the home page URL` を有効にして社内ポータルの URL（例：`https://intranet.ad.example.com/`）を指定し、ユーザーの構成の `Set the new tab page as the home page` を無効にします。前者は `HKLM\SOFTWARE\Policies\Microsoft\Edge` の `HomepageLocation`（`REG_SZ`）に、後者は `HKCU\SOFTWARE\Policies\Microsoft\Edge` の `HomepageIsNewTabPage`（`REG_DWORD` `0x0`）に保存されます。

設定後にクライアントで `gpupdate /force` と `reg query` を実行すると、[画面54-8b](#ch54-screen-verify-48-03-b)のようにポリシー更新が成功し、`HKLM` 側の `HomepageLocation` に指定した URL 文字列、`HKCU` 側の `HomepageIsNewTabPage` に `0x0` が入っていることを確認できます。続けて `edge://policy` で `Reload policies` を押すと、[画面54-8c](#ch54-screen-verify-48-03-c)のように2行が現れます。`HomepageIsNewTabPage` は値 `false`、Source `Platform`、Applies To `Current user`、Level `Mandatory`、Status `OK` になり、`HomepageLocation` は指定した URL、Source `Platform`、Applies To `Device`、Level `Mandatory`、Status `OK` になります。最後に2つの設定を「未構成」に戻して `gpupdate /force` を実行すると、2本の `reg query` は `ERROR: The system was unable to find the specified registry key or value.` となり、[画面54-8d](#ch54-screen-verify-48-03-e)の `edge://policy` でも再読み込みで2行が消えます。

| GPO の設定状態 | `Policies\Microsoft\Edge` のレジストリ値 | `edge://policy` の表示 |
| --- | --- | --- |
| 適用前（未構成・[画面54-8a](#ch54-screen-verify-48-03-a)） | 該当値なし | `No policies set` |
| 有効／無効を設定後（[画面54-8b](#ch54-screen-verify-48-03-b)・[画面54-8c](#ch54-screen-verify-48-03-c)） | `HKLM` に `HomepageLocation`、`HKCU` に `HomepageIsNewTabPage = 0x0` が作成される | 2行が `Source: Platform`・`Level: Mandatory`・`Status: OK` で表示される |
| 未構成へ戻した後（[画面54-8d](#ch54-screen-verify-48-03-e)） | `gpupdate` でレジストリ値そのものが削除される | `Reload policies` で 2行とも消える |

<a id="ch54-observe-mandatory-recommended" name="ch54-observe-mandatory-recommended"></a>

### 4.3 Edge に採用されたポリシーのレベルと状態を確認する

強制ポリシーと推奨ポリシーでは、利用者が値を変更できるかが異なります（[2.3節](#ch54-mandatory-recommended)）。`edge://policy` の Level でその違いを見分け、Status で競合や構文エラーがないかを確かめます。

<a id="ch54-screen-verify-48-04-a-section" name="ch54-screen-verify-48-04-a-section"></a>

#### 4.3.1 推奨ポリシーと強制ポリシーの競合

関連する説明：[2.3節](#ch54-mandatory-recommended)

推奨ノードの項目だけを有効にした状態と、同じ項目に強制ノードの設定を重ねた状態を比較します。GPO の状態を変えるため試験用 OU で実施し、確認後は両ノードの設定を `Not configured` に戻して `gpupdate /force` を実行します。

```powershell
gpupdate /force
reg query HKLM\SOFTWARE\Policies\Microsoft\Edge /s
```

<a id="ch54-screen-verify-48-04-a" name="ch54-screen-verify-48-04-a"></a>

![画面54-9a 推奨だけのときの edge://policy](../images/captures/VERIFY-54-04-a.png)

**画面54-9a**　推奨だけのときの edge://policy

<a id="ch54-screen-verify-48-04-b" name="ch54-screen-verify-48-04-b"></a>

![画面54-9b 推奨だけのときの Home ボタンの設定（オン）](../images/captures/VERIFY-54-04-b.png)

**画面54-9b**　推奨だけのときの Home ボタンの設定（オン）

<a id="ch54-screen-verify-48-04-f" name="ch54-screen-verify-48-04-f"></a>

![画面54-9c 強制を加えたときの edge://policy（Warning, Conflict）](../images/captures/VERIFY-54-04-f.png)

**画面54-9c**　強制を加えたときの edge://policy（Warning, Conflict）

<a id="ch54-screen-verify-48-04-g" name="ch54-screen-verify-48-04-g"></a>

![画面54-9d 強制を加えたときの Home ボタンの設定（オフに固定）](../images/captures/VERIFY-54-04-g.png)

**画面54-9d**　強制を加えたときの Home ボタンの設定（オフに固定）

GPO の推奨ノード `Microsoft Edge - Default Settings (users can override)` で `Show Home button on toolbar` を有効にすると、`HKLM\SOFTWARE\Policies\Microsoft\Edge\Recommended` に `ShowHomeButton`（`REG_DWORD` `0x1`）が入ります。この状態の `edge://policy` は、[画面54-9a](#ch54-screen-verify-48-04-a)のように `ShowHomeButton` が値 `true`、Source `Platform`、Applies To `Device`、Level `Recommended`、Status `OK` になります。この画面の Edge では、ホームボタンの表示設定は `edge://settings/appearance/toolbar` の「Home」の行にあり、[画面54-9b](#ch54-screen-verify-48-04-b)のように「Home」のスイッチがオンで、行に組織ポリシーが関与することを示すブリーフケースのアイコンが付きます。Level が `Recommended` のため、利用者がスイッチをクリックするとオフに切り替えられ、再度クリックするとオンに戻ります。[[3]](#ch54-ref-3)

ここに強制ノード `Microsoft Edge` の同じ項目を「無効」で追加すると、親キー `HKLM\SOFTWARE\Policies\Microsoft\Edge` 直下に `ShowHomeButton`（`REG_DWORD` `0x0`）が保存され、`reg query HKLM\SOFTWARE\Policies\Microsoft\Edge /s` では親キーの `0x0` と `Recommended` サブキーの `0x1` の両方が見えます。このとき `edge://policy` は、[画面54-9c](#ch54-screen-verify-48-04-f)のように値 `false`、Level `Mandatory`、Status `Warning, Conflict` に変わります。[画面54-9d](#ch54-screen-verify-48-04-g)の設定画面でも「Home」のスイッチはオフで固定され、利用者がクリックしても変更できません。

| ポリシーの組み合わせ | レジストリ保存先 | `edge://policy` の Level / Status | Edge 設定画面での利用者操作 |
| --- | --- | --- | --- |
| 推奨のみオン（[画面54-9a](#ch54-screen-verify-48-04-a)・[画面54-9b](#ch54-screen-verify-48-04-b)） | `Edge\Recommended\ShowHomeButton = 1` | `Recommended` / `OK`（値 `true`） | 初期値はオンだが、利用者がスイッチをオフ／オンへ自由に切り替えられる |
| 推奨オン＋強制オフ（[画面54-9c](#ch54-screen-verify-48-04-f)・[画面54-9d](#ch54-screen-verify-48-04-g)） | 親キー `Edge\ShowHomeButton = 0` と `Recommended` の両方あり | `Mandatory` / `Warning, Conflict`（値 `false`） | 強制値が優先され、スイッチはオフで固定されクリックしても変わらない |

<a id="ch54-observe-extension-controls" name="ch54-observe-extension-controls"></a>

### 4.4 拡張機能の導入制限と配布結果を確認する

Edge が表示する導入拒否や自動インストールの結果を、拡張機能を管理するポリシーの対象と照合します（[2.5節](#ch54-extension-controls)）。設定を変える確認はいずれも試験用 OU の GPO で実施し、確認後は設定を `Not configured` へ戻して `gpupdate /force` を実行します。

<a id="ch54-screen-verify-48-05-a-section" name="ch54-screen-verify-48-05-a-section"></a>

#### 4.4.1 ExtensionSettings の JSON 構文と Status の判定

関連する説明：[2.5.1節](#ch54-extension-controls-4255fee)、[2.5.2節](#ch54-extension-controls-b56eb97)

レジストリに値があることだけでは、Edge がそれを有効な方針として読んだかどうかは分かりません。`edge://policy` は名前、値、ソース、スコープ、レベル、状態を表示するため、構文を誤った JSON の検出を[画面54-10a](#ch54-screen-verify-48-05-a)〜[画面54-10d](#ch54-screen-verify-48-05-d)で確認します。[[3]](#ch54-ref-3)

```powershell
gpupdate /force
reg query HKLM\SOFTWARE\Policies\Microsoft\Edge /v ExtensionSettings
```

<a id="ch54-screen-verify-48-05-a" name="ch54-screen-verify-48-05-a"></a>

![画面54-10a 正しい JSON の ExtensionSettings（OK）](../images/captures/VERIFY-54-05-a.png)

**画面54-10a**　正しい JSON の ExtensionSettings（OK）

<a id="ch54-screen-verify-48-05-b" name="ch54-screen-verify-48-05-b"></a>

![画面54-10b 閉じ括弧を欠く JSON の ExtensionSettings（Error）](../images/captures/VERIFY-54-05-b.png)

**画面54-10b**　閉じ括弧を欠く JSON の ExtensionSettings（Error）

<a id="ch54-screen-verify-48-05-c" name="ch54-screen-verify-48-05-c"></a>

![画面54-10c レジストリに保存された文字列](../images/captures/VERIFY-54-05-c.png)

**画面54-10c**　レジストリに保存された文字列

<a id="ch54-screen-verify-48-05-d" name="ch54-screen-verify-48-05-d"></a>

![画面54-10d Show More で開いたエラーの詳細](../images/captures/VERIFY-54-05-d.png)

**画面54-10d**　Show More で開いたエラーの詳細

GPO で `Configure extension management settings` を有効にし、`ExtensionSettings` に `{"*":{"installation_mode":"allowed"}}` を入れると、[画面54-10a](#ch54-screen-verify-48-05-a)のようになります。値は `HKLM\SOFTWARE\Policies\Microsoft\Edge` の `ExtensionSettings`（`REG_SZ`）に保存され、`edge://policy` の行は値が `{"*":{"installation_mode":"allowed"}}`、Source `Platform`、Applies To `Device`、Level `Mandatory`、Status `OK` になります。この設定は、すべての拡張の導入を許す既定と同じです。[[5]](#ch54-ref-5)

閉じ括弧を1つ欠いた `{"*":{"installation_mode":"allowed"}` を入れると、[画面54-10b](#ch54-screen-verify-48-05-b)のように同じ行の Status が `Error` になります。値の列も `{"*":{"installation_mode":"allowed"}` と閉じ括弧が1つで、[画面54-10c](#ch54-screen-verify-48-05-c)の `reg query HKLM\SOFTWARE\Policies\Microsoft\Edge /v ExtensionSettings` が返すレジストリの文字列（`REG_SZ    {"*":{"installation_mode":"allowed"}`）と同じです。[画面54-10d](#ch54-screen-verify-48-05-d)のように行の右端の V 印（Show More）を開くと、`Value` の行に続いて `Error  Schema validation error: Policy type mismatch: expected: "dictionary", actual: "string".` と出ます。Edge はこの文字列を JSON として解析できず、ExtensionSettings が求める辞書型ではなく文字列のままであるため型不一致と判定したことを示しています。GPO の設定画面やレジストリには文字列が保存されたことしか表れないため、Edge が設定として読めたかどうかは `edge://policy` の Status と詳細で判断します。状態の文言は Edge のバージョンで変わり得ます。

<a id="ch54-screen-verify-48-06-a-section" name="ch54-screen-verify-48-06-a-section"></a>

#### 4.4.2 ブロックリスト方式と許可リスト方式の表示

関連する説明：[2.5.1節](#ch54-extension-controls-4255fee)

ブロックリストと許可リストのサブキーの値を確認し、`edge://extensions` および `edge://policy` の表示と照合するコマンド例です。

```powershell
gpupdate /force
reg query HKLM\SOFTWARE\Policies\Microsoft\Edge\ExtensionInstallBlocklist
reg query HKLM\SOFTWARE\Policies\Microsoft\Edge\ExtensionInstallAllowlist
```

<a id="ch54-screen-verify-48-06-a" name="ch54-screen-verify-48-06-a"></a>

![画面54-11a ブロックリストの拡張を導入しようとしたときの表示](../images/captures/VERIFY-54-06-a.png)

**画面54-11a**　ブロックリストの拡張を導入しようとしたときの表示

<a id="ch54-screen-verify-48-06-d" name="ch54-screen-verify-48-06-d"></a>

![画面54-11b ブロックリスト方式の edge://extensions](../images/captures/VERIFY-54-06-d.png)

**画面54-11b**　ブロックリスト方式の edge://extensions

<a id="ch54-screen-verify-48-06-f" name="ch54-screen-verify-48-06-f"></a>

![画面54-11c 既定拒否と許可リストで止められた拡張](../images/captures/VERIFY-54-06-f.png)

**画面54-11c**　既定拒否と許可リストで止められた拡張

<a id="ch54-screen-verify-48-06-h" name="ch54-screen-verify-48-06-h"></a>

![画面54-11d 既定拒否と許可リストの edge://policy](../images/captures/VERIFY-54-06-h.png)

**画面54-11d**　既定拒否と許可リストの edge://policy

GPO の `Control which extensions cannot be installed` に Dark Reader の ID（`ifoakfbpdcdoeenechcleahebpibofpc`）だけを設定します。この状態で Edge Add-ons ストアで Dark Reader の導入のボタンを押すと、[画面54-11a](#ch54-screen-verify-48-06-a)のように「Your admin has blocked "Dark Reader" - App ID ifoakfbpdcdoeenechcleahebpibofpc」という吹き出しが出ます。ブロックリストは `HKLM\SOFTWARE\Policies\Microsoft\Edge\ExtensionInstallBlocklist` サブキーの下に、値の名前 `1`、`2`… で1件ずつ保存されます（この例では `1` の1件）。[[4]](#ch54-ref-4)[[8]](#ch54-ref-8) このときの `edge://policy` では、`ExtensionInstallBlocklist` が `["ifoakfbpdcdoeenechcleahebpibofpc"]`、Source `Platform`、Applies To `Device`、Level `Mandatory`、Status `OK` になります。

ブロックリストを設定する前から入っていた Dark Reader は、[画面54-11b](#ch54-screen-verify-48-06-d)の `edge://extensions` で、スイッチが灰色になり、右にブリーフケースのアイコンが付きます。すでに入っている拡張をブロックすると無効になり、利用者は有効に戻せませんが、削除はされません（Remove のボタンは残ります）。リストから外すと自動で有効に戻ります。[[4]](#ch54-ref-4)[[8]](#ch54-ref-8) 一方、リストにない uBlock Origin（ID `odfafepnkmbhccpbejgmiehpchacaeak`）は導入でき、スイッチはオンになります。名指ししない拡張は止まりません。[画面54-11b](#ch54-screen-verify-48-06-d)の通知は、uBlock Origin を導入した直後の表示です。

次に、ブロックリストを `*` にし、`Allow specific extensions to be installed` に Dark Reader を入れます。許可リストの Dark Reader は「Dark Reader is now installed.」と出て導入できますが、許可リストにない拡張は止められます。たとえば Adblock Plus（ID `gmgoamodcdcjnbaobigkjelfplakmdhh`）を追加しようとすると、[画面54-11c](#ch54-screen-verify-48-06-f)のように「Your admin has blocked "Adblock Plus - free ad blocker" - App ID gmgoamodcdcjnbaobigkjelfplakmdhh」と出ます。[画面54-11d](#ch54-screen-verify-48-06-h)の `edge://policy` を確認すると、`ExtensionInstallAllowlist`（`["ifoakfbpdcdoeenechcleahebpibofpc"]`）と `ExtensionInstallBlocklist`（`["*"]`）はいずれも Platform、Device、Mandatory、OK の状態です。未知の拡張まで止めるには、`*` と許可リストの組み合わせが必要になります。ただし許可リストに載せても、その拡張の権限や更新元が安全という意味ではありません。供給経路と権限は、[2.5.3節](#ch54-extension-controls-25b5b79)で述べたとおり別に管理します。

| ブロックリスト／許可リストの設定 | 指定 ID の拡張機能 | リストに載っていない未知の拡張機能 | すでに導入済みのブロック対象拡張 |
| --- | --- | --- | --- |
| 両方とも未構成（オフ） | 導入・有効化できる | 導入・有効化できる | そのまま動作する |
| ブロックリストに特定 ID のみ（[画面54-11a](#ch54-screen-verify-48-06-a)・[画面54-11b](#ch54-screen-verify-48-06-d)） | ストアでブロック表示になり導入不可 | 導入できる | 自動で無効・灰色ロック（削除はされず、外すと有効へ戻る） |
| ブロックリストに `*` ＋許可リストに特定 ID（[画面54-11c](#ch54-screen-verify-48-06-f)・[画面54-11d](#ch54-screen-verify-48-06-h)） | 許可リストにある ID のみ導入できる | すべてブロック表示で導入不可 | 許可リスト外の既存拡張は無効・ロックされる |

<a id="ch54-screen-verify-48-07-a-section" name="ch54-screen-verify-48-07-a-section"></a>

#### 4.4.3 force_installed と normal_installed の動作

関連する説明：[2.5.2節](#ch54-extension-controls-b56eb97)

`ExtensionSettings` で `force_installed` と `normal_installed` を指定したときのレジストリ値を確認するコマンド例です。

```powershell
gpupdate /force
reg query HKLM\SOFTWARE\Policies\Microsoft\Edge /v ExtensionSettings
```

<a id="ch54-screen-verify-48-07-a" name="ch54-screen-verify-48-07-a"></a>

![画面54-12a force_installed と normal_installed の拡張](../images/captures/VERIFY-54-07-a.png)

**画面54-12a**　force_installed と normal_installed の拡張

<a id="ch54-screen-verify-48-07-b" name="ch54-screen-verify-48-07-b"></a>

![画面54-12b 2つの拡張を指定した ExtensionSettings](../images/captures/VERIFY-54-07-b.png)

**画面54-12b**　2つの拡張を指定した ExtensionSettings

<a id="ch54-screen-verify-48-07-c" name="ch54-screen-verify-48-07-c"></a>

![画面54-12c uBlock Origin（normal_installed）のスイッチをオフにした直後](../images/captures/VERIFY-54-07-c.png)

**画面54-12c**　uBlock Origin（normal_installed）のスイッチをオフにした直後

<a id="ch54-screen-verify-48-07-d" name="ch54-screen-verify-48-07-d"></a>

![画面54-12d Dark Reader（force_installed）のスイッチをクリックしても変わらない](../images/captures/VERIFY-54-07-d.png)

**画面54-12d**　Dark Reader（force_installed）のスイッチをクリックしても変わらない

GPO の `Configure extension management settings` を有効にし、Dark Reader を `force_installed`、uBlock Origin を `normal_installed` とし、どちらも `update_url` に `https://edge.microsoft.com/extensionwebstorebase/v1/crx` を指定した次の 1行 JSON を入力します。[[5]](#ch54-ref-5)

```json
{"ifoakfbpdcdoeenechcleahebpibofpc":{"installation_mode":"force_installed","update_url":"https://edge.microsoft.com/extensionwebstorebase/v1/crx"},"odfafepnkmbhccpbejgmiehpchacaeak":{"installation_mode":"normal_installed","update_url":"https://edge.microsoft.com/extensionwebstorebase/v1/crx"}}
```

値は `HKLM\SOFTWARE\Policies\Microsoft\Edge` の `ExtensionSettings`（`REG_SZ`）に保存されます。新しいプロファイルで Edge を起動すると、利用者が何もしなくても2つの拡張が導入されます。[[5]](#ch54-ref-5) [画面54-12b](#ch54-screen-verify-48-07-b)の `edge://policy` では、`ExtensionSettings` の値は2つの拡張の JSON（長いため末尾が「…」で省略表示）で、Source `Platform`、Applies To `Device`、Level `Mandatory`、Status `OK` です。

このときの `edge://extensions` は、[画面54-12a](#ch54-screen-verify-48-07-a)のようになります。「From Microsoft Edge Add-ons Store」で、Dark Reader（`force_installed`）はスイッチが灰色でロックされ、ブリーフケースのアイコンが付き、カードには「Details」だけで「Remove」のボタンはありません。uBlock Origin（`normal_installed`）にも「Remove」のボタンはありませんが、スイッチはロックされずオンになっています。比べると、「From other sources」の「Google Docs Offline」（事前に入っている拡張で、ポリシーの対象外）には「Remove」があります。`force_installed` は利用者が無効にも削除もできず、`normal_installed` は利用者が無効にできます。[[5]](#ch54-ref-5)

実際にスイッチを押した結果が[画面54-12c](#ch54-screen-verify-48-07-c)と[画面54-12d](#ch54-screen-verify-48-07-d)です。[画面54-12c](#ch54-screen-verify-48-07-c)は、uBlock Origin のスイッチをクリックしてオフにした直後の表示で、スイッチはオフに切り替わる一方、カードには「Remove」ボタンが省かれたままです。このように `normal_installed` では無効化のみ利用者へ許され、削除は抑止されます。[画面54-12d](#ch54-screen-verify-48-07-d)は、続けて Dark Reader のスイッチをクリックした状態で、スイッチはオンのまま固定され、「Remove」ボタンも表示されません。`force_installed` の拡張は利用者の操作による無効化と削除の両方が抑止されます。

| 拡張機能ポリシーの導入モード | 自動インストール | `edge://extensions` でのスイッチ操作 | Remove（削除）ボタン |
| --- | --- | --- | --- |
| `force_installed`（または `ExtensionInstallForcelist`） | 起動時に自動で導入（[画面54-12a](#ch54-screen-verify-48-07-a)） | オンで固定・変更不可（[画面54-12d](#ch54-screen-verify-48-07-d)） | なし（削除不可） |
| `normal_installed`（`ExtensionSettings`） | 起動時に自動で導入（[画面54-12a](#ch54-screen-verify-48-07-a)） | 利用者がオン／オフを切り替え可能（[画面54-12c](#ch54-screen-verify-48-07-c)） | なし（削除不可） |
| `ExtensionInstallBlocklist` に載せた拡張 | 導入不可・導入済みの拡張は無効化（[画面54-11b](#ch54-screen-verify-48-06-d)） | オフで固定・変更不可 | 既存分のみ表示（手動削除可） |
| `installation_mode: blocked` | 導入不可 | — | — |
| ポリシー未適用（既定） | なし（利用者が手動導入） | 利用者が自由に切り替え可能 | あり（削除可） |

<a id="ch54-observe-ie-mode" name="ch54-observe-ie-mode"></a>

### 4.5 Edge が読み込んだ IE モードのサイトリストを確認する

IE モードが有効な端末で、`edge://compat/enterprise` の取得先と版を確認します（[2.7節](#ch54-ie-mode)）。GPO に指定したファイルと、Edge が実際に採用したサイトリストを区別するためです。

切り分けでは、先に現在の取得先・版・対象サイトの行を控え、そのあと更新の要否を判断します。採用した版が古ければリストの取得経路と、[3.2節](#ch54-ie-mode-9cf28e6)・[3.3節](#ch54-settings-reference)で説明した更新間隔（Edge 110 以降の既定は 10,080分＝7日間）[[9]](#ch54-ref-9)を確かめます。版が新しくても目的のページだけが IE モードにならないなら、対象行と、リダイレクト後に実際に開いた URL を比較します。リストの取得と、特定の URL への適用は別の段階です。

<a id="ch54-screen-verify-48-08-a-section" name="ch54-screen-verify-48-08-a-section"></a>

#### 4.5.1 Edge 側と IE 側のサイトリストを設定したときの優先順位

関連する説明：[3.2節](#ch54-ie-mode-9cf28e6)

ファイルサーバー共有上に 2つのサイトリストを置き、Edge 側のポリシーと IE 側のポリシーの両方を設定したときにどちらが採用されるかを確認します。試験用 OU の GPO を変更する操作を含むため、確認後は両ポリシーを `Not configured` へ戻し、`gpupdate /force` とブラウザー再起動で解除を確認したうえで一時 XML ファイルを削除してください。

```powershell
# ファイル サーバー共有（\\srv01\share）に検証用のサイトリスト A・B を作成
@'
<site-list version="11">
  <site url="legacy-a.ad.example.com">
    <compat-mode>Default</compat-mode>
    <open-in allow-redirect="false">IE11</open-in>
  </site>
</site-list>
'@ | Set-Content -LiteralPath '\\srv01\share\sitelist-a.xml' -Encoding UTF8

@'
<site-list version="22">
  <site url="legacy-b.ad.example.com">
    <compat-mode>Default</compat-mode>
    <open-in allow-redirect="false">IE11</open-in>
  </site>
</site-list>
'@ | Set-Content -LiteralPath '\\srv01\share\sitelist-b.xml' -Encoding UTF8

# クライアント端末：GPO 適用後にレジストリの両キーを確認
gpupdate /force
reg query HKLM\SOFTWARE\Policies\Microsoft\Edge /v InternetExplorerIntegrationSiteList
reg query "HKLM\SOFTWARE\Policies\Microsoft\Internet Explorer\Main\EnterpriseMode" /v SiteList
```

<a id="ch54-screen-verify-48-08-a" name="ch54-screen-verify-48-08-a"></a>

![画面54-13a Edge のリスト A だけのときの edge://compat/enterprise](../images/captures/VERIFY-54-08-a.png)

**画面54-13a**　Edge のリスト A だけのときの edge://compat/enterprise

<a id="ch54-screen-verify-48-08-b" name="ch54-screen-verify-48-08-b"></a>

![画面54-13b リスト A だけのときの edge://policy](../images/captures/VERIFY-54-08-b.png)

**画面54-13b**　リスト A だけのときの edge://policy

<a id="ch54-screen-verify-48-08-c" name="ch54-screen-verify-48-08-c"></a>

![画面54-13c IE のリスト B も設定したときの edge://compat/enterprise（A のまま）](../images/captures/VERIFY-54-08-c.png)

**画面54-13c**　IE のリスト B も設定したときの edge://compat/enterprise（A のまま）

<a id="ch54-screen-verify-48-08-d" name="ch54-screen-verify-48-08-d"></a>

![画面54-13d リスト B も設定したときの edge://policy](../images/captures/VERIFY-54-08-d.png)

**画面54-13d**　リスト B も設定したときの edge://policy

ファイルサーバーの共有（`\\srv01\share`）に、IE モードのサイトリストを 2つ用意します。`sitelist-a.xml` は `<site-list version="11">` で対象サイトが旧業務サイト A（例：`legacy-a.ad.example.com`、`<open-in>IE11</open-in>`）、`sitelist-b.xml` は `version="22"` で対象サイトが旧業務サイト B（例：`legacy-b.ad.example.com`）です。GPO で `Configure Internet Explorer integration` を `Internet Explorer mode` にすると、`HKLM\SOFTWARE\Policies\Microsoft\Edge` の `InternetExplorerIntegrationLevel` が `1` になります。あわせて `Configure the Enterprise Mode Site List` に `\\srv01\share\sitelist-a.xml` を指定すると、同じキーの `InternetExplorerIntegrationSiteList` にそのパスが入ります（クラウドのサイトリストは未設定とします）[[4]](#ch54-ref-4)。

リスト A だけの状態で `edge://compat/enterprise` を開くと、[画面54-13a](#ch54-screen-verify-48-08-a)のように「Internet Explorer mode site list」欄に `Version number: 11` と `Location: file://srv01/share/sitelist-a.xml`（UNC パスを file URL 形式に変換した表示）が出ます。サイト一覧には、リスト A のドメインが Engine `IE11`、Allow Redirects `False`、List Type `Enterprise` として 1行表示されます。`edge://policy` は[画面54-13b](#ch54-screen-verify-48-08-b)のとおり、`InternetExplorerIntegrationLevel`（値 `1`）と `InternetExplorerIntegrationSiteList`（値 `\\srv01\share\sitelist-a.xml`）の 2行で、どちらも Platform、Device、Mandatory、OK です。

次に、IE 側のポリシー `Use the Enterprise Mode IE website list` に `\\srv01\share\sitelist-b.xml` を追加して `gpupdate /force` を実行します。`reg query` では Edge 側の `InternetExplorerIntegrationSiteList`（`sitelist-a.xml`）と IE 側の `EnterpriseMode\SiteList`（`sitelist-b.xml`）の両方がクライアントのレジストリに入ります。それでも[画面54-13c](#ch54-screen-verify-48-08-c)の `edge://compat/enterprise` は場所とバージョンがリスト A（`Version number: 11`）のままで、リスト B のサイトは表に現れません。[画面54-13d](#ch54-screen-verify-48-08-d)の `edge://policy` も Edge 側の2行だけです（IE 側の `SiteList` は IE のポリシー キーにあるため Edge のポリシー一覧には出ません）。IE モード統合が有効なときは Edge 側のサイトリストが IE 側に優先し、2つのリストのサイトが合算されることはありません。[[6]](#ch54-ref-6)[[7]](#ch54-ref-7)

確認が終わったら、両ポリシーを `Not configured` に戻して `gpupdate /force` とブラウザーの再起動を実行し、検証用のサイトリスト XML を削除してください。

```powershell
Remove-Item -LiteralPath '\\srv01\share\sitelist-a.xml','\\srv01\share\sitelist-b.xml' -Force -ErrorAction SilentlyContinue
```

<a id="ch54-edge-diagnostics" name="ch54-edge-diagnostics"></a>

### 4.6 ポリシーが適用されない原因を確認する

基本の確認先は `edge://policy` です。ポリシー名、値、ソース、レベル、スコープ、状態を確認します。GPO が取得できているのに Edge の画面に出ないなら、テンプレートとクライアントのバージョン、保存先（`HKLM` か `HKCU` か、強制か `Recommended` か。[画面54-8b](#ch54-screen-verify-48-03-b)・[画面54-9a](#ch54-screen-verify-48-04-a)）、ユーザー・コンピュータースコープ、ポリシー名を確認します。[[3]](#ch54-ref-3)

設定の適用確認には対象ブラウザープロファイルの識別も残します。同じ Windows のユーザーでも、プロファイルによって `edge://policy` の結果が異なり得る（個人のアカウントでサインインしたプロファイルには適用されないポリシーがある）ためです。どのプロファイルで確認したかを記録しておくと、後から結果を再現し、比較できます。[[4]](#ch54-ref-4)

`edge://policy` には出るのに期待どおりに動作しないなら、mandatory と recommended の違い、ユーザーが既に値を変更したか、再起動が必要な項目か、別のプロファイル単位の設定か、JSON や URL 条件が正しいかを調べます。すべての項目が動的に再読み取りされるわけではないため、ページの Reload だけでは反映されず、ブラウザーの再起動が必要になる項目があります。たとえば `InternetExplorerIntegrationLevel` のように `Dynamic Policy Refresh` が `No` のポリシーは、ブラウザーの再起動が必要です。`Reload policies` で値が出ても、動作が変わるのは再起動の後になる場合があります。[[4]](#ch54-ref-4)[[3]](#ch54-ref-3)

IE モードだけの障害ではサイトリストのバージョン（`edge://compat/enterprise` の `Version number`。[画面54-13a](#ch54-screen-verify-48-08-a)）と既定の更新間隔（Edge 110 以降は7日間。[3.2節](#ch54-ie-mode-9cf28e6)）、URL 一致、実際のモード、旧アプリケーションの依存、IE 互換設定を調べます。現行 Edge 通常モードだけの障害では、拡張、サイト権限、プロキシ、TLS、認証、更新を調べます。IEM の設定は IE10 以降では動作しないため、IEM の GPO 項目を追加し直すことは、IE モードの障害にも通常モードの障害にも一般的な解決にはなりません。ここまでの切り分け手順を[図54-9](#figure-54-browser-policy-12)に示します。

<a id="figure-54-browser-policy-12" name="figure-54-browser-policy-12"></a>

![図54-9 障害の切り分けの順序](../images/54-browser-policy-12.png)

**図54-9**　障害の切り分けの順序

[図54-9](#figure-54-browser-policy-12)のように、障害の切り分けは GPO の取得から始まり、レジストリへの反映、Edge によるポリシーの採用を経て、業務サイトの動作へと順に進めます。原因となる箇所は段階ごとに異なるため、処理が止まった段階に対応する確認項目から調べます。IE モードだけで起きる不具合については、最後の業務サイトの段階で IE モード固有の項目を確認します。

レジストリを直接変更して試験した値は、GPO の更新のたびに再上書きされることがあり、MDM など別の管理手段から来た値と重なることもあります。そのため、ブラウザーに表示される値と実際の取得元（Source）を根拠にし、利用者の設定画面だけで管理の強制を判断しません。

IE モードで動かす組織固有のアプリケーションが動作するかは、そのアプリケーションで確かめます。個々の Edge ポリシーが対応する最小のバージョンと、管理手段が競合したときの優先順は、各ポリシーのページで確かめます。[[4]](#ch54-ref-4) IEM から置き換えるときの基本は、Edge に渡す値を GPO で明示し、`edge://policy` で実際に採用された状態を確かめることです。クライアント端末で `HKLM` と `HKCU` の Policies キーを確認するコマンドの例は次のとおりです（Edge 本体のバージョンとの突き合わせは[2.7.3節](#ch54-observe-edge-iemode-policy-reg)で確認します）。

```powershell
reg query HKLM\SOFTWARE\Policies\Microsoft\Edge /s
reg query HKCU\SOFTWARE\Policies\Microsoft\Edge /s
```

<a id="ch54-summary" name="ch54-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| GPO に設定した Edge ポリシーがレジストリに届いても、Edge 側で適用されていない場合に何を確認するか | `edge://policy` で取得元（`Source`）・スコープ・レベル・`Status` を確認し、端末側の `msedge.exe` バージョンが対象ポリシーの最小要件を満たしているかも照合します。 | [2.2節](#ch54-edge-policy-delivery)、[4.6節](#ch54-edge-diagnostics) |
| 強制ポリシーと推奨ポリシーはレジストリ上でどう区別され、競合するとどうなるか | 親キー（`Policies\Microsoft\Edge`）が強制、`Recommended` サブキーが推奨です。同じ項目が両方にある場合は強制が優先され、`edge://policy` の Status に `Warning, Conflict` が表示されます。 | [2.3節](#ch54-mandatory-recommended)、[4.3.1節](#ch54-screen-verify-48-04-a-section) |
| Windows ユーザーに適用されたポリシーが Edge 上で適用されないことがあるのはなぜか | Windows のサインインユーザー（`Current user`）と Edge のプロファイルは別の単位であり、個人のアカウントでサインインしたプロファイルにはブロックリストなど一部のポリシーが適用されないためです。 | [2.4節](#ch54-profile-scope) |
| `ExtensionSettings` と個別の拡張機能リストポリシーは保存形式と優先関係がどう違うか | `ExtensionSettings` は `Edge` キー直下の JSON 文字列値、ブロックリストや許可リストはサブキー配下の連番値として保存され、併用時は `ExtensionSettings` の設定が個別ポリシーを上書きし得ます。 | [2.5.1節](#ch54-extension-controls-4255fee)、[2.5.3節](#ch54-extension-controls-25b5b79)、[2.5.4節](#ch54-observe-edge-extension-settings-reg) |
| 証明書エラーの警告画面を迂回させない設定と、一部サイトだけ例外を認める設定はどう組み合わせるか | `SSLErrorOverrideAllowed` を `0` にして原則禁止とし、例外オリジンは一覧型サブキー `SSLErrorOverrideAllowedForOrigins` 配下の連番値として指定します。 | [2.6節](#ch54-browser-settings) |
| IE モードのサイトリストを複数のポリシーで指定すると、対象 URL は合算されるか。また旧 IEM はどう移行するか | サイトリストは合算されず、クラウド＞Edge 側＞IE 側の優先順位で 1つだけが採用されます。旧 IEM の設定は Edge に引き継げないため、満たしていた要件から現行の Edge ポリシーへ作り直します。 | [2.7節](#ch54-ie-mode)、[2.8節](#ch54-iem-migration)、[3.2節](#ch54-ie-mode-9cf28e6) |

<a id="ch54-related" name="ch54-related"></a>

関係する章は次のとおりです。

- [第42章](42-core-group-policy.md#ch42-gpo-selection)：グループポリシーの取得、優先順位、適用の順序
- [第46章](46-administrative-templates.md#ch46-central-store)：ADMX／ADML、Central Store、`Registry.pol` と `Policies` キーの仕組み
- [第53章](53-wireless-policy.md#ch53-overview)：端末のネットワーク接続を制御するグループポリシー拡張
- [第70章](70-troubleshooting-diagnostics.md#ch70-symptom-reference)：複数機能にまたがる症状を切り分ける順序

ネットワーク経由で OS を導入する工程には、稼働後の端末を対象とするグループポリシーとは別の基盤が使われます。[第55章](55-network-deployment.md#ch55-overview)では、旧 Remote Installation Services（RIS）と、現行の [Windows Deployment Services](../GLOSSARY.md#term-wds)（WDS）や Configuration Manager によるネットワーク展開を扱います。

<a id="ch54-references" name="ch54-references"></a>

## 参考資料

- [1] <a id="ch54-ref-1" name="ch54-ref-1"></a>How Internet Explorer Maintenance Extension Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc728403(v=ws.10)
- [2] <a id="ch54-ref-2" name="ch54-ref-2"></a>Missing Internet Explorer Maintenance settings for Internet Explorer 11。https://learn.microsoft.com/en-us/previous-versions/windows/internet-explorer/ie-it-pro/internet-explorer-11/ie11-deploy-guide/missing-internet-explorer-maintenance-settings-for-ie11
- [3] <a id="ch54-ref-3" name="ch54-ref-3"></a>Configure Microsoft Edge policy settings on Windows devices。https://learn.microsoft.com/en-us/deployedge/configure-microsoft-edge
- [4] <a id="ch54-ref-4" name="ch54-ref-4"></a>Microsoft Edge - Policies（ポリシーごとの対応バージョンと機能）。https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies
- [5] <a id="ch54-ref-5" name="ch54-ref-5"></a>A detailed guide to configuring extensions using the ExtensionSettings policy。https://learn.microsoft.com/en-us/deployedge/microsoft-edge-manage-extensions-ref-guide
- [6] <a id="ch54-ref-6" name="ch54-ref-6"></a>What is Internet Explorer (IE) mode?。https://learn.microsoft.com/en-us/deployedge/edge-ie-mode
- [7] <a id="ch54-ref-7" name="ch54-ref-7"></a>Configure IE mode policies。https://learn.microsoft.com/en-us/deployedge/edge-ie-mode-policies
- [8] <a id="ch54-ref-8" name="ch54-ref-8"></a>Microsoft Edge - Policies: ExtensionInstallBlocklist。https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/extensioninstallblocklist
- [9] <a id="ch54-ref-9" name="ch54-ref-9"></a>Microsoft Edge - Policies: InternetExplorerIntegrationSiteListRefreshInterval。https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/internetexplorerintegrationsitelistrefreshinterval
- [10] <a id="ch54-ref-10" name="ch54-ref-10"></a>Microsoft Edge Update Policy Documentation。https://learn.microsoft.com/en-us/deployedge/microsoft-edge-update-policies
- [11] <a id="ch54-ref-11" name="ch54-ref-11"></a>Policy CSP - ADMX_GroupPolicy（CSE_IEM）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy
- [12] <a id="ch54-ref-12" name="ch54-ref-12"></a>Microsoft Edge - Policies: ProxySettings。https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/proxysettings
- [13] <a id="ch54-ref-13" name="ch54-ref-13"></a>Microsoft Edge - Policies: ProxyMode。https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/proxymode
- [14] <a id="ch54-ref-14" name="ch54-ref-14"></a>Microsoft Edge - Policies: ManagedFavorites。https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/managedfavorites
- [15] <a id="ch54-ref-15" name="ch54-ref-15"></a>Microsoft Edge - Policies: HomepageLocation。https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/homepagelocation
- [16] <a id="ch54-ref-16" name="ch54-ref-16"></a>Microsoft Edge - Policies: RestoreOnStartup。https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/restoreonstartup
- [17] <a id="ch54-ref-17" name="ch54-ref-17"></a>Microsoft Edge - Policies: RestoreOnStartupURLs。https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies/restoreonstartupurls

[前の章：第53章](53-wireless-policy.md)｜[目次](../README.md#章一覧)｜[次の章：第55章](55-network-deployment.md)
