# Group Policy Preferences と MDM 併用の仕組み

[前の章：第55章](55-network-deployment.md)｜[目次](../README.md#章一覧)｜[次の章：第57章](57-certificate-services.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。クライアント側はグループ ポリシー オブジェクト（GPO）・グループ ポリシーの基本設定（GPP）・モバイル デバイス管理（MDM）を併用する Windows 11 を扱います[[1]](#ch56-ref-1)[[2]](#ch56-ref-2)[[5]](#ch56-ref-5)。

<a id="ch56-key-points" name="ch56-key-points"></a>

**この章のキーポイント**

- [GPP](../GLOSSARY.md#term-gpp) は、通常のレジストリやドライブ割り当てなどの構成を配る仕組みです。[GPO](../GLOSSARY.md#term-gpo) の適用対象から外れても既定では書き込んだ値を残すため、撤去時はリンク解除の前に `Remove this item when it is no longer applied` オプションや `Delete` アクションを適用させる必要があります。
- 項目の動作は、Create・Replace・Update・Delete の 4つのアクション、共通オプション、およびアイテムレベルのターゲット設定の組み合わせで決まります。
- GPO と Microsoft Intune などの MDM を併用しても、MDM が常に優先されるわけではありません。`MDMWinsOverGP` が適用されるのは、構成サービスプロバイダー（CSP）のうち [Policy CSP](../GLOSSARY.md#term-policy-csp) が扱うポリシーに限られます。
- 過去に GPP の XML へ保存された `cpassword` 属性は公開された鍵で復号できます。MS14-025 適用後も古い GPO には残存し得るため、システムボリューム（[SYSVOL](../GLOSSARY.md#term-sysvol)）を棚卸ししてパスワードを変更する必要があります。

**目次**

- [1. 概要：Group Policy Preferences と MDM 併用とは](#ch56-overview)
  - [1.1 Group Policy Preferences とは何か](#ch56-ov-purpose)
  - [1.2 GPO 基盤で通常構成領域を項目単位に扱う GPP のメリット](#ch56-ov-why)
  - [1.3 全体像](#ch56-ov-flow)
- [2. 基本：基本設定の動作と MDM 併用の仕組み](#ch56-basics)
  - [2.1 ポリシーと基本設定の違い](#ch56-policy-vs-preferences)
  - [2.2 基本設定のアクションと共通オプション](#ch56-preference-actions-targeting)
  - [2.3 アイテム レベルのターゲット設定と処理時間](#ch56-preference-actions-targeting-a96e7f0)
  - [2.4 グループ ポリシーと Intune を併用するときの競合](#ch56-gpo-mdm-conflicts)
  - [2.5 状態の確認に使う値とコマンド](#ch56-observations)
- [3. 詳細：内部構造・cPassword 是正とログの仕組み](#ch56-details)
  - [3.1 GPP の CSE GUID と SYSVOL XML の内部構造](#ch56-gpp-internal-architecture)
  - [3.2 基本設定に保存されたパスワード（cPassword）と MS14-025](#ch56-legacy-password-remediation)
  - [3.3 GroupPolicy/Operational ログと GPP トレースログの仕組み](#ch56-gpp-logging-tracing)
  - [3.4 設定値・既定値・上限の一覧](#ch56-settings-summary)
- [4. 実機で確かめる：GPO リンク解除後の残留比較と切り分け](#ch56-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch56-ho-tools)
  - [4.2 GPO の適用をやめた後に残る値を確認する](#ch56-observe-policy-vs-preferences)
  - [4.3 基本設定で止まったときの切り分け](#ch56-observe-troubleshooting)
- [まとめ](#ch56-summary)
- [参考資料](#ch56-references)

<a id="ch56-overview" name="ch56-overview"></a>

## 1. 概要：Group Policy Preferences と MDM 併用とは

<a id="ch56-ov-purpose" name="ch56-ov-purpose"></a>

### 1.1 Group Policy Preferences とは何か

GPP は、OS のポリシー専用の領域を使わない通常の設定を配布します。本章では、GPP と MDM を併用するときの動作を扱います。前提は、[グループポリシー](../GLOSSARY.md#term-group-policy)の取得と優先順位（[第42章](42-core-group-policy.md#ch42-overview)）、ネットワーク展開（[第55章](55-network-deployment.md#ch55-overview)）です。

GPP は、GPO の中に項目ごとの XML を格納します。クライアント側の専用コンポーネントである[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）が、レジストリ、ネットワークドライブ、ファイル、スケジュールタスク、環境変数などを構成します[[1]](#ch56-ref-1)[[2]](#ch56-ref-2)。従来のポリシー（`Policies`）と異なり、利用者が UI から変更できる通常の設定領域へ直接書き込みます。

GPP には次の4つの特徴があります[[1]](#ch56-ref-1)[[2]](#ch56-ref-2)。

| 特徴 | 内容 |
|---|---|
| 任意の対象への直接構成 | ポリシー専用のレジストリキーに限らず、通常のレジストリパス、ファイル、ドライブ、サービスなど 仕様 `[MS-GPPREF]`（Group Policy: Preferences Extension Data Structure）で定義された 21種類のクライアント側拡張へ直接書き込む[[12]](#ch56-ref-12) |
| 利用者による変更の許容 | UI をグレーアウトして禁止せず、権限のある利用者が手元で設定を変更できる（次回更新で戻すか一度だけ適用するかを選べる） |
| 適用終了後の既定の残留 | GPO のリンクを外したり対象外になったりしても、既定では書き込んだ値を削除せず端末へ残す（タトゥーイング） |
| 項目単位のアクションと条件 | 1つの GPO 内の項目ごとに、Create・Replace・Update・Delete の操作とアイテムレベルのターゲット設定を付けられる |

GPP は指定したアクションに従って通常の設定領域へ構成を適用しますが、UI での変更禁止や未指定項目の自動削除は対象外です。MDM と併用するときの優先の制御（`MDMWinsOverGP`）が効くのは、Policy CSP の項目に限られます。

| 保証すること | 保証しないこと |
|---|---|
| 対象となった端末へ、指定したアクション（作成・更新・置換・削除）に従って構成を適用すること | 利用者やアプリケーションによる設定変更を UI や権限レベルで強制的に禁止すること |
| 「適用されなくなったときに項目を削除する」を有効にした項目が対象外になった際、その設定を削除すること | オプション未指定の項目を GPO リンク解除だけで自動消去し、元の状態へ戻すこと |
| 同一 GPO 内の項目ごとに、グループや IP アドレス範囲などの条件で適用先を絞り込むこと | Microsoft Intune などの MDM と同じ設定を併用した際、基本設定の項目へ `MDMWinsOverGP` による優先の制御が及ぶこと（効くのは Policy CSP の項目だけ） |

ポリシー・基本設定・MDM では、設定の書き込み先と適用終了後の挙動が異なります（[図56-1](#figure-56-group-policy-preferences-01)）。

<a id="figure-56-group-policy-preferences-01" name="figure-56-group-policy-preferences-01"></a>

![図56-1 ポリシー・基本設定・MDM の書き込み先と解除後の差](../images/56-group-policy-preferences-01.png)

**図56-1**　ポリシー・基本設定・MDM の書き込み先と解除後の差

[図56-1](#figure-56-group-policy-preferences-01)が示すように、[管理用テンプレート](../GLOSSARY.md#term-admx-adml)などの `Policies` は GPO の適用対象から外れると値が消え、OS の既定動作へ戻ります。一方、GPP の基本設定は通常のレジストリなどへ書き込み、外れても既定では値が残ります。Intune の MDM 構成は GPO とは別の経路で端末へ届き、競合回避に使う `MDMWinsOverGP` が適用されるのは Policy CSP のポリシーだけです[[5]](#ch56-ref-5)。

GPP と MDM 併用の仕組みは、次の場面で必要になります。

- 運用：GPO のリンクを外したのに古いプロキシやドライブ割り当てが端末に残る原因を特定する、ログオン遅延の原因となる基本設定 CSE を突き止める
- セキュリティ：古い GPO の SYSVOL に残る `cpassword` 属性を棚卸しして資格情報漏えいを防ぐ、強制すべきセキュリティ設定を誤って基本設定で配らないようにする
- 移行：Hybrid Entra Join 環境で GPO と Intune を併用する期間に競合を避け、領域ごとに管理元を一本化する

<a id="ch56-ov-why" name="ch56-ov-why"></a>

### 1.2 GPO 基盤で通常構成領域を項目単位に扱う GPP のメリット

従来のグループポリシー（管理用テンプレートなど）は、OS やアプリケーション側が `HKLM\Software\Policies` や `HKCU\Software\Policies` を読み取る「ポリシー対応」として実装されていることが前提です。しかし現場の運用では、ポリシー対応していない市販アプリの通常設定、初期値として配りつつ利用者の変更も許したい項目、拠点や部署ごとに細かく出し分けたいドライブ割り当てやショートカットを管理する必要があります[[2]](#ch56-ref-2)。

この要件に対し、すべての設定を管理用テンプレートでロックする方式では、対応していないアプリを扱えず、利用者の柔軟な変更も許せません。逆にログオンスクリプトだけで配る方式では、バックグラウンドの定期更新と連動せず、状態管理や GUI での可視化が難しくなります（[第48章 2.2節](48-scripts.md#ch48-script-events)）。

これに対し GPP は、GPO の配布基盤と分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）による SYSVOL 複製をそのまま使い、通常の構成領域へ項目単位のアクションで書き込む XML ベースの拡張として動作します[[2]](#ch56-ref-2)[[13]](#ch56-ref-13)。ただし、この方式では、次の5つの課題が生じます。

| 課題 | 求められること | 主な仕組み |
|---|---|---|
| 適用終了後の残留 | GPO を外した後に古い設定が端末へ残り続けないように撤去手順を設計する | `Remove this item when it is no longer applied` オプション、`Delete` アクション |
| 更新ごとの再適用と上書き | 初期値配布と強制維持を使い分け、使用中のファイルやドライブの再作成を避ける | 4つのアクション（`Create`・`Replace`・`Update`・`Delete`）、`Apply once and do not reapply` |
| 項目単位の絞り込みと処理遅延 | 1つの GPO で柔軟に対象を分けつつ、サインイン時の処理時間増大を抑える | アイテムレベルのターゲット設定、ローカル完結条件の優先、イベント `4016`・`5016` による計測 |
| MDM 併用時の競合 | GPO と Intune から同じ設定を配ったときの勝敗不定を避け、移行を安全に進める | `ControlPolicyConflict/MDMWinsOverGP` の適用範囲の把握、Group Policy analytics、領域ごとの一本化 |
| SYSVOL 上の資格情報露出 | 認証済みユーザー全員が読める SYSVOL に復号可能なパスワードを残さない | MS14-025 による入力廃止、SYSVOL XML の `cpassword` 棚卸し、[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（Windows LAPS）・グループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）・委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）への移行 |

<a id="ch56-ov-flow" name="ch56-ov-flow"></a>

### 1.3 全体像

GPP の設定は、[グループポリシー管理エディター](../GLOSSARY.md#term-gpo-editor)で構成すると XML として SYSVOL へ保存され、クライアントのグループポリシーサービスが対応する CSE を呼び出して対象領域へ適用します（[図56-2](#figure-56-group-policy-preferences-07)）。

<a id="figure-56-group-policy-preferences-07" name="figure-56-group-policy-preferences-07"></a>

![図56-2 GPP の SYSVOL 保存から CSE 処理・項目適用・ログ記録までの全体像](../images/56-group-policy-preferences-07.png)

**図56-2**　GPP の SYSVOL 保存から CSE 処理・項目適用・ログ記録までの全体像

[図56-2](#figure-56-group-policy-preferences-07)のとおり、管理者がグループポリシー管理エディターで基本設定の項目を構成すると、AD の GPO オブジェクトに該当拡張の CSE のグローバル一意識別子（GUID）が登録されます。SYSVOL の `Preferences\<拡張名>\<ファイル名>.xml` には設定本体が保存されます[[13]](#ch56-ref-13)[[14]](#ch56-ref-14)。クライアントは Server Message Block（SMB）経由で XML を取得し、登録された CSE ごとにアイテムレベルのターゲット条件と共通オプションを評価して、レジストリやファイルなどへアクションを実行します。処理時間と成功・失敗は `Microsoft-Windows-GroupPolicy/Operational` ログおよび `Application` ログへ記録されます。

<a id="ch56-basics" name="ch56-basics"></a>

## 2. 基本：基本設定の動作と MDM 併用の仕組み

<a id="ch56-policy-vs-preferences" name="ch56-policy-vs-preferences"></a>

### 2.1 ポリシーと基本設定の違い

ポリシーと基本設定は同じ GPO 内に保存されますが、設定の書き込み先、利用者による変更の可否、および GPO 解除後の挙動が異なります。

グループポリシー管理エディターで GPO を開くと、`Policies`（ポリシー）のノードと並んで `Preferences`（基本設定）のノードがあります。両者は同じ GPO に保存され、同じ SYSVOL に置かれて DFSR で複製されます[[1]](#ch56-ref-1)[[2]](#ch56-ref-2)。基本設定は項目ごとの XML で保存されます（保存形式は[第44章 3.1.4節](44-gpo-editor.md#ch44-extension-payloads-66962f7)、実例は[第44章 4.6節](44-gpo-editor.md#ch44-observe-extension-payloads)）。移行や Intune 併用で問題になる両者の違い（[1.1節](#ch56-ov-purpose)の[図56-1](#figure-56-group-policy-preferences-01)参照）は、次の表のとおりです。

| 比較項目 | グループポリシー（Policies） | 基本設定（Group Policy Preferences） |
|---|---|---|
| 主な設定対象 | OS やアプリがポリシー対応として用意した制御項目（管理用テンプレート、セキュリティ設定など） | レジストリのキーと値（場所を問わない）、ドライブ割り当て、環境変数、ファイル／フォルダー、INI、サービス、スケジュールタスク、プリンターなど[[1]](#ch56-ref-1)[[2]](#ch56-ref-2) |
| レジストリ書き込み先 | 主にポリシー専用ツリー（`HKLM\Software\Policies`、`HKCU\Software\Policies`） | アプリケーションや OS が通常設定を保存する**レジストリのどのパスにでも**直接書き込む |
| 利用者による UI 変更 | 原則として UI がグレーアウトされ、利用者が手元で変更できない | 初期値・構成の配布であるため、権限があれば利用者が後から UI などで変更できる（次回 GPO 更新で上書きされるかは設定次第） |
| GPO リンク解除・対象外になった後の挙動 | 対応するポリシー キーが消去され、**OS の既定動作へ戻る** | 既定では書き込んだ値やファイルが**そのまま端末に残留する（タトゥーイング）**（「適用されなくなったときに項目を削除する」を明示した場合を除く）[[1]](#ch56-ref-1)[[2]](#ch56-ref-2) |
| SYSVOL 上の[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT）内の保存形式 | [`Registry.pol`](../GLOSSARY.md#term-registry-pol)、`GptTmpl.inf` など（[第46章 3.2節](46-administrative-templates.md#ch46-registry-pol)、[第47章 3.1節](47-security-settings.md#ch47-security-payloads)） | `Preferences\<拡張名>\<ファイル名>.xml` という UTF-8 の XML ファイル群と専用の GPP 用 CSE 群[[13]](#ch56-ref-13) |

この違いは、設定の配り方を選ぶとき、設定を撤去するときに影響します。基本設定は、利用者が値を変えることを妨げません。利用者は、対象のキーやファイルの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）が許す限り、何度でも値を変えられます。ただし、Replace・Update の項目はグループポリシーの更新のたびに再適用されるため、変えた値は次の更新まで有効で、更新後は管理者の値に戻ります。Create アクションや「Apply once and do not reapply」を有効にした項目は、更新後も利用者が変えた値のままです[[2]](#ch56-ref-2)。そのため、強制したいセキュリティの設定を基本設定のレジストリの項目で配っても、強制にはなりません。ポリシーと基本設定が競合したときは、ポリシーが優先されます[[2]](#ch56-ref-2)。

反対に、基本設定で配ったプロキシやドライブの設定は、GPO のリンクを外しても端末に残り、古い設定が使われ続けます。基本設定を撤去するには、[2.2節](#ch56-preference-actions-targeting)の「Remove this item when it is no longer applied」か `Delete` のアクションを使います。

GPO のリンクを外して `gpupdate` を実行すると、ポリシーの値は消え、基本設定の値は残ります（[図56-3](#figure-56-group-policy-preferences-02)）。

<a id="figure-56-group-policy-preferences-02" name="figure-56-group-policy-preferences-02"></a>

![図56-3 GPO のリンクを外した後に残る値と消える値](../images/56-group-policy-preferences-02.png)

**図56-3**　GPO のリンクを外した後に残る値と消える値

[図56-3](#figure-56-group-policy-preferences-02)が示すように、SYSVOL の GPO の `Machine` フォルダーには、ポリシーが `Registry.pol`、基本設定が `Registry.xml` として保存されます。

GPP には `[MS-GPPREF]` で定義された 21種類のクライアント側拡張があり（Microsoft Learn の概要表では `Services` を除いた 20種類を列挙）、構成対象は `Windows Settings` と `Control Panel Settings` に分類されます[[2]](#ch56-ref-2)[[12]](#ch56-ref-12)。運用で頻出する代表的な拡張と用途は次の表のとおりです。

| 拡張（分類） | 主な構成対象 | 運用上の注意点 |
|---|---|---|
| Registry（Windows Settings） | 任意のレジストリキー・値の追加、更新、削除 | ポリシー専用ツリー外へ書くため撤去設計が必要 |
| Drive Maps（Windows Settings・ユーザーのみ） | ネットワークドライブの割り当てと表示設定 | ユーザーセキュリティコンテキストで自動実行。`Replace` は再接続を伴う[[2]](#ch56-ref-2) |
| Environment（Windows Settings） | システム／ユーザー環境変数の作成・更新・削除 | パス変数の部分追加は既存の値の上書きに注意 |
| Files / Folders（Windows Settings） | ファイルのコピー・属性変更・削除、フォルダー作成・削除 | `Replace` だと定期更新のたびにコピーが再実行される |
| Ini Files（Windows Settings） | `.ini` や `.inf` ファイルのセクション・プロパティ操作 | アプリ設定ファイルの個別キー更新に向く |
| Shortcuts（Windows Settings） | デスクトップやスタートメニューのショートカット配置 | 配布先パスにユーザー環境変数を使う場合はユーザーコンテキスト実行を選ぶ |
| Local Users and Groups（Control Panel Settings） | ローカルユーザー・グループのメンバー管理 | MS14-025 以降パスワード設定は不可。ローカル管理者管理は Windows LAPS を使う[[4]](#ch56-ref-4)[[7]](#ch56-ref-7) |
| Scheduled Tasks（Control Panel Settings） | スケジュールタスク・即時タスクの作成と管理 | MS14-025 以降パスワード入力は不可。サービス実行には gMSA や SYSTEM を使う[[4]](#ch56-ref-4)[[7]](#ch56-ref-7) |
| Services（Control Panel Settings） | Windows サービスのスタートアップ種類・状態・回復動作 | MS14-025 以降ログオンアカウントのパスワード構成は不可[[4]](#ch56-ref-4) |
| Printers / Power Options / Data Sources（Control Panel Settings） | TCP/IP・共有プリンター、電源プラン、Open Database Connectivity（ODBC）データソース | プリンターはユーザーコンテキストで自動実行。Data Sources もパスワード構成不可[[2]](#ch56-ref-2)[[4]](#ch56-ref-4) |

さらに詳しく：[3.1 GPP の CSE GUID と SYSVOL XML の内部構造](#ch56-gpp-internal-architecture)、[3.2 基本設定に保存されたパスワード（cPassword）と MS14-025](#ch56-legacy-password-remediation)

実機で確かめる：[4.2 GPO の適用をやめた後に残る値を確認する](#ch56-observe-policy-vs-preferences)

<a id="ch56-preference-actions-targeting" name="ch56-preference-actions-targeting"></a>

### 2.2 基本設定のアクションと共通オプション

基本設定の項目がクライアントで何をするかは、ポリシーの「有効・無効・未構成」ではなく、項目ごとのアクションと `Common`（共通）タブのオプションで決まります[[2]](#ch56-ref-2)。

<a id="ch56-preference-actions-targeting-9e82bc8" name="ch56-preference-actions-targeting-9e82bc8"></a>

#### 2.2.1 アクションごとの動作と共通オプション

多くの基本設定の項目では、対象に対する操作（アクション）として、Create、Replace、Update、Delete の 4つから選びます（`Set-GPPrefRegistryValue` の `-Action` も、この 4つを受け付けます）[[3]](#ch56-ref-3)。新しいレジストリの項目では、Update が最初から選ばれています（[第44章 4.6.1節](44-gpo-editor.md#ch44-screen-verify-38-05-b)）。

- **Create（作成）**: 対象のキー、ファイル、ドライブなどがまだないときだけ作ります。すでにあれば変えません。最初の 1回だけ既定の値を置きたいときに向きます。
- **Replace（置換）**: 対象をいったん削除してから作り直します[[2]](#ch56-ref-2)。古い属性を残さずにそろえたいときに使います。基本設定は更新のたびに再適用されるので[[2]](#ch56-ref-2)、バックグラウンドの更新のたびに削除と作成が繰り返され、使用中のドライブの割り当てやファイル、フォルダーが作り直されます。バックグラウンドの更新は、メンバーの端末では既定で 90分ごとで、最大 30分のずれが加わります（[第42章 2.5節](42-core-group-policy.md#ch42-processing-triggers)）。再適用を止めるには、`Apply once and do not reapply` を選びます。バックグラウンドの更新での処理だけを止める `Do not apply during periodic background processing` のオプションは、管理用テンプレートの `Computer Configuration` → `Policies` → `Administrative Templates` → `System` → `Group Policy` にある、レジストリ、スクリプト、セキュリティなどの処理ポリシーにあります[[6]](#ch56-ref-6)。
- **Update（更新）**: 対象がなければ作り、あれば項目で指定したプロパティだけを書き換えます。対象そのものを消して作り直すことはしないので、項目で指定していない状態は保たれます。
- **Delete（削除）**: 一致する対象を削除します。

アクションと組み合わせて適用条件や撤去の動作を制御するのが、`Common` タブの 4つの共通オプションです[[2]](#ch56-ref-2)。

| 共通オプション | 既定 | 動作と使いどころ |
|---|---|---|
| **Stop processing items in this extension if an error occurs on this item** | OFF | この項目でエラーが起きた場合、同じ GPO の同じ拡張内にある後続の項目処理を中断する（既定の OFF では後続を続行）。他の GPO や他の拡張には影響しない[[2]](#ch56-ref-2) |
| **Run in logged-on user's security context（ユーザー構成のみ）** | OFF | ユーザー構成の項目を既定の SYSTEM ではなく、サインイン中のユーザーの権限と環境変数で処理する。Drive Maps や Printers など一部拡張は自動でユーザーコンテキストを使う[[2]](#ch56-ref-2) |
| **Remove this item when it is no longer applied** | OFF | GPO が外れたときやターゲット設定で対象外になったときに、この項目が適用した設定を削除する。選ぶとアクションが自動的に `Replace` へ固定される。`Delete` では選べない[[1]](#ch56-ref-1)[[2]](#ch56-ref-2) |
| **Apply once and do not reapply** | OFF | 対象のユーザーまたはコンピューターへ最初の 1回だけ適用し、以降のグループポリシー更新では再適用しない。利用者の変更を上書きしたくない初期値配布に使う[[2]](#ch56-ref-2) |

すでに配った基本設定を端末から消したいときは、GPO のリンクを外す前に、項目を `Delete` のアクションに変えるか、`Remove this item when it is no longer applied`（以下、撤去オプション）を選んだ状態を端末に適用させておく必要があります。4つのアクションと撤去オプションの関係を[図56-4](#figure-56-group-policy-preferences-03)に示します。

<a id="figure-56-group-policy-preferences-03" name="figure-56-group-policy-preferences-03"></a>

![図56-4 基本設定の4つのアクションと撤去のオプション](../images/56-group-policy-preferences-03.png)

**図56-4**　基本設定の4つのアクションと撤去のオプション

[図56-4](#figure-56-group-policy-preferences-03)のとおり、`General` タブの 4つのアクションには Create・Replace・Update・Delete があり、Update が指定したプロパティだけを書き換えるのに対し、Replace は対象をいったん削除してから作り直します。`Common` タブで `Remove this item when it is no longer applied` を選ぶとアクションが自動的に Replace へ切り替わり、端末側のローカルデータベースに適用記録を残して対象外になったときに削除します[[2]](#ch56-ref-2)。一方、`Apply once and do not reapply` は適用済みの項目を次回以降の更新で再適用しないオプションであり[[2]](#ch56-ref-2)、両者を併用すると適用範囲内にある間の定期的な削除と再作成を抑えつつ対象外になったときの撤去条件を残せます（ただし端末ごとの追跡データベースを使うため、移動ユーザープロファイル環境では正しく撤去されません[[16]](#ch56-ref-16)）。

<a id="ch56-screen-verify-59-02-a-section" name="ch56-screen-verify-59-02-a-section"></a>
<a id="ch56-screen-verify-59-02-b-section" name="ch56-screen-verify-59-02-b-section"></a>
<a id="ch56-screen-verify-59-02-c-section" name="ch56-screen-verify-59-02-c-section"></a>

#### 2.2.2 Registry Item のアクション選択と撤去オプションの表示

グループポリシー管理エディターで `Computer Configuration` → `Preferences` → `Windows Settings` → `Registry` を右クリックし、`New` → `Registry Item` を選ぶと、`General` タブの `Action` 一覧に `Create`・`Replace`・`Update`・`Delete` の 4つが並びます（[画面56-1a](#ch56-screen-verify-59-02-a)）。新しい項目の既定は `Update` です。

<a id="ch56-screen-verify-59-02-a" name="ch56-screen-verify-59-02-a"></a>

![画面56-1a Registry Item の新規作成：Action の一覧（Create、Replace、Update、Delete）](../images/captures/VERIFY-56-02-a.png)

**画面56-1a**　Registry Item の新規作成：Action の一覧（Create、Replace、Update、Delete）

`Common` タブで `Remove this item when it is no longer applied` にチェックを入れると、`Group Policy - Mode Change Warning` ダイアログが開き、`This will cause a change to 'Replace' mode.` と警告されます（[画面56-1b](#ch56-screen-verify-59-02-b)）。

<a id="ch56-screen-verify-59-02-b" name="ch56-screen-verify-59-02-b"></a>

![画面56-1b Common タブ：「Remove this item when it is no longer applied」を選んだときの警告](../images/captures/VERIFY-56-02-b.png)

**画面56-1b**　Common タブ：「Remove this item when it is no longer applied」を選んだときの警告

警告ダイアログで `OK` を押すと、[画面56-1c](#ch56-screen-verify-59-02-c)のように `General` タブの `Action` が `Replace` へ切り替わり、チェックを外さない限り `Update` などには戻せません。

<a id="ch56-screen-verify-59-02-c" name="ch56-screen-verify-59-02-c"></a>

![画面56-1c 警告に OK を答えた後の General タブ：Action が Replace に変わり、変更できない](../images/captures/VERIFY-56-02-c.png)

**画面56-1c**　警告に OK を答えた後の General タブ：Action が Replace に変わり、変更できない

| `Remove this item when it is no longer applied` | 選択できる `Action` | 対象外になったときの動作 |
|---|---|---|
| **OFF（既定）** | `Create` / `Replace` / `Update` / `Delete` | GPO リンク解除やターゲット条件不一致になっても値は端末に残る |
| **ON** | `Replace` に強制固定（毎回削除→再作成） | 対象外になったときに基本設定が書き込んだ値を自動削除する |

さらに詳しく：[3.1 GPP の CSE GUID と SYSVOL XML の内部構造](#ch56-gpp-internal-architecture)

実機で確かめる：[4.2 GPO の適用をやめた後に残る値を確認する](#ch56-observe-policy-vs-preferences)

<a id="ch56-preference-actions-targeting-a96e7f0" name="ch56-preference-actions-targeting-a96e7f0"></a>

### 2.3 アイテム レベルのターゲット設定と処理時間

アイテムレベルのターゲット設定は、GPO を分割せずに項目単位で適用対象を絞り込むための仕組みです。

Windows Management Instrumentation（WMI）フィルター（[第43章 2.2節](43-gpmc.md#ch43-console-tree)）で決められるのは GPO 全体を適用するかどうかだけで、GPO の中の一部の設定は選べません（[第42章 2.3節](42-core-group-policy.md#ch42-security-wmi-filtering)）。これに対して、基本設定の `Common` タブのアイテムレベルのターゲット設定（Item-level targeting）では、1つの GPO に並べた複数のドライブの割り当てやレジストリの項目に、項目ごとに条件を付けられます。たとえば「営業部のグループに属し、IP アドレスが大阪の拠点の範囲にある」「OS が Windows 11 で、ノート PC である」といった条件を、`AND`・`OR` と否定（`Is Not`）、さらに括弧に相当する `Targeting Collection` を組み合わせて書けます[[1]](#ch56-ref-1)[[2]](#ch56-ref-2)。WMI フィルターとの違いを[図56-5](#figure-56-group-policy-preferences-04)で比較します。

<a id="figure-56-group-policy-preferences-04" name="figure-56-group-policy-preferences-04"></a>

![図56-5 WMI フィルターとアイテム レベルのターゲット設定](../images/56-group-policy-preferences-04.png)

**図56-5**　WMI フィルターとアイテム レベルのターゲット設定

[図56-5](#figure-56-group-policy-preferences-04)のとおり、WMI フィルターは GPO 全体に対して条件を 1回だけ判定し、満たせばすべての項目を適用し、満たさなければ GPO 全体を適用しません。これに対してアイテムレベルのターゲット設定では、ドライブの割り当てには「グループと IP アドレス」、レジストリの項目には「OS とノート PC」といったように、同じ GPO 内の項目ごとに別々の条件を指定できます。いずれの条件も、クライアント側でポリシーを処理するときに評価されます。

ターゲット条件にはクライアント内で高速に判定できるものと、ネットワークやディレクトリ照会を伴うものがあります[[2]](#ch56-ref-2)。

| 分類 | 主なターゲット条件 | 処理時間への影響 |
|---|---|---|
| クライアント内完結（推奨） | `Operating System`、`Computer Name`、`IP Address Match`、`Environment Variables`、`Registry Match`、`Disk Space`、`RAM`、`Portable Computer`、`Battery Present`、`Date Match`、`Time Range`、`Site` | ローカル情報やキャッシュで即座に判定できるため遅延しにくい |
| ネットワーク・照会を伴う条件 | `LDAP Query`、`File Match`（Universal Naming Convention（UNC）パス指定）、`WMI Query`、入れ子の多い `Security Group`、`Organizational Unit` | 項目数が増えるとフォアグラウンド処理の CSE 時間が延び、サインイン遅延の原因になりやすい |

1つの拡張にネットワークを使う条件を付けた項目を多数並べると、ログオン時のフォアグラウンド処理で基本設定の CSE にかかる時間が延び、サインインが遅くなるおそれがあります（[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）とクライアントの負荷の見方は[第69章 2.6節](69-performance-resource-consumption.md#ch69-background-load)）。条件にはクライアント内で判定できるものを優先して使ってください。CSE ごとの処理の開始と終了は、`Microsoft-Windows-GroupPolicy/Operational` のイベント `4016` と `5016` に記録されるため、その時刻の差からどの拡張に時間がかかっているかを確かめられます（[第42章 2.6節](42-core-group-policy.md#ch42-cse-processing)、[第45章 2.2節](45-rsop.md#ch45-evidence-types)、[3.3節](#ch56-gpp-logging-tracing)）。

1つの項目が評価されて適用・スキップ・削除・中断へ分岐する流れを[図56-6](#figure-56-group-policy-preferences-08)に示します。

<a id="figure-56-group-policy-preferences-08" name="figure-56-group-policy-preferences-08"></a>

![図56-6 アイテム レベルのターゲット評価と共通オプションの処理分岐](../images/56-group-policy-preferences-08.png)

**図56-6**　アイテム レベルのターゲット評価と共通オプションの処理分岐

[図56-6](#figure-56-group-policy-preferences-08)のとおり、CSE は項目ごとにターゲット条件と共通オプションに基づいて適用・削除・エラー時の中断を判定します。ターゲット条件を満たさない場合、`Remove this item when it is no longer applied`（`removePolicy`）が有効なら過去に適用した設定を削除し、無効なら何もしません[[2]](#ch56-ref-2)[[13]](#ch56-ref-13)。条件を満たす場合は、`Apply once and do not reapply`（`FilterRunOnce`）により初回のみ適用して次回以降の再適用を抑止できます（撤去オプションを選ぶとアクションは `Replace` 固定となり、`Delete` では選べません）[[2]](#ch56-ref-2)[[13]](#ch56-ref-13)。アクション実行時にエラーが起きたときは、`Stop processing items in this extension if an error occurs on this item` の有無によって同一拡張の後続項目を中断するか続行するかが分かれます[[2]](#ch56-ref-2)。

<a id="ch56-screen-verify-59-02-d-section" name="ch56-screen-verify-59-02-d-section"></a>

#### 2.3.1 Targeting Editor の条件設定の表示

`Common` タブの `Item-level targeting` を有効にして `Targeting...` を開くと、`Targeting Editor` で複数の条件を論理演算子で結合できます。

<a id="ch56-screen-verify-59-02-d" name="ch56-screen-verify-59-02-d"></a>

![画面56-2 Targeting Editor：Security Group と IP Address Range の 2つの条件を、AND でつなぐ](../images/captures/VERIFY-56-02-d.png)

**画面56-2**　Targeting Editor：Security Group と IP Address Range の 2つの条件を、AND でつなぐ

[画面56-2](#ch56-screen-verify-59-02-d)では、`Security Group` の条件と `IP Address Range`（`10.20.0.1 - 10.20.0.254`）の条件が `AND` で結ばれており、両方とも満たす端末だけにこの項目が適用されます。GPO 全体に 1つの WMI フィルターを付ける方法と違い、同じ GPO の別の項目には別の条件を付けられます。

さらに詳しく：[3.3 GroupPolicy/Operational ログと GPP トレースログの仕組み](#ch56-gpp-logging-tracing)

<a id="ch56-gpo-mdm-conflicts" name="ch56-gpo-mdm-conflicts"></a>

### 2.4 グループ ポリシーと Intune を併用するときの競合

AD の GPO と Microsoft Intune の構成プロファイルを併用する環境では、設定の優先関係が保証される範囲と保証されない範囲を切り分ける必要があります。

Hybrid Entra Join のデバイスを AD の GPO と Intune（MDM）の両方で管理していて、同じ設定が違う値で構成されると、どちらの値が使われるかは、設定が `MDMWinsOverGP` の対象かどうかで変わります。MDM の設定は Policy CSP などの CSP を通じてデバイスに届き、GPO の設定とは別の経路で書き込まれます[[5]](#ch56-ref-5)。同じ設定を両方で構成したときにどちらの値が使われるかの判定を[図56-7](#figure-56-group-policy-preferences-05)に示します。

<a id="figure-56-group-policy-preferences-05" name="figure-56-group-policy-preferences-05"></a>

![図56-7 GPO と Intune で同じ設定を構成したときの優先](../images/56-group-policy-preferences-05.png)

**図56-7**　GPO と Intune で同じ設定を構成したときの優先

[図56-7](#figure-56-group-policy-preferences-05)の判定では、GPO と Intune の設定が重複したときの優先関係が2つの条件で決まります。まずその設定が Policy CSP のポリシーに該当するかを確かめ、該当する場合にさらに `MDMWinsOverGP` が 1 になっていれば、グループポリシーのサービスが GPO の適用を止めて MDM の値が使われます。どちらかの条件を満たさない場合は競合となり、どちらが勝つかは保証されません[[5]](#ch56-ref-5)。

1. **競合して勝敗が決まらない場合**: 設定が `MDMWinsOverGP` の対象でないとき、または `MDMWinsOverGP` が 0 のままのときは、同じ設定を GPO と MDM の両方で構成すると競合状態になり、どちらが勝つかは保証されません[[5]](#ch56-ref-5)。既定で必ず GPO が勝つわけではなく、両方で重複して構成しないのが原則です。[Windows Hello for Business](../GLOSSARY.md#term-whfb) のように GPO と Intune の両方で構成するとグループポリシーの設定が優先されると定められている機能もありますが[[8]](#ch56-ref-8)、それは個別の機能ごとの仕様です。
2. **`ControlPolicyConflict/MDMWinsOverGP` の範囲**: MDM で `./Device/Vendor/MSFT/Policy/Config/ControlPolicyConflict/MDMWinsOverGP` を `1` にすると、同等の GPO 設定を持つ MDM ポリシーについて、グループポリシーのサービスが GPO による設定を止め、MDM の値が使われます。`0` にするかポリシーを削除すると、止めていた GPO の設定が戻ります。Windows 10 1803 以降が対象で、既定は `0` です。Windows 10 1803 では、`1` にした後に `0` へ戻すことと、ポリシーの削除には対応していません[[5]](#ch56-ref-5)。この制御が適用されるのは Policy CSP のポリシーだけで、Defender CSP などほかの CSP の設定には適用されません[[5]](#ch56-ref-5)。GP の外でスクリプトや利用者が設定した値のうち MDM と競合するものは、MDM の同期のたびに削除されます[[5]](#ch56-ref-5)。どの GPO の設定が MDM のために止められたかは、MDM の診断レポート（`Settings` → `Accounts` → `Access work or school`（設定 → アカウント → 職場または学校にアクセスする）の `Advanced Diagnostic Report`）で確かめられます[[5]](#ch56-ref-5)。Windows Update の設定については、`MDMWinsOverGP` の代わりに `IgnoreWindowsUpdateGroupPolicies` を使います[[5]](#ch56-ref-5)。
3. **移行の進め方**: Intune へ設定を移すときは、[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）の `Save report` で GPO のレポートを Unicode の XML として保存してください（1つの GPO あたり 4MB 以下）[[9]](#ch56-ref-9)。これを Intune の Group Policy analytics へ読み込ませると、設定ごとに Intune 側の対応有無（`MDM Support`）が判定されます[[9]](#ch56-ref-9)。Intune へ移し終えた設定は、移行の済んだデバイスについて GPO の側から外してください（リンクを外す、セキュリティフィルターで除く、など）。設定の領域ごとに管理する側を1つに決めておけば、両方からの上書きの繰り返しを避けられます。AD からクラウドの ID へ移る計画では、GPO の設定を一覧に整理して Intune で作り直します（[第76章 2.2.7節](76-cloud-identity-migration.md#ch76-ledger-gpo)）。

さらに詳しく：[第76章 2.2.7節](76-cloud-identity-migration.md#ch76-ledger-gpo)

実機で確かめる：[4.2 GPO の適用をやめた後に残る値を確認する](#ch56-observe-policy-vs-preferences)

<a id="ch56-observations" name="ch56-observations"></a>

### 2.5 状態の確認に使う値とコマンド

GPP の適用状態、撤去後の残留、処理時間、および MDM 併用時の抑止状況は、次の値とコマンドで確認します。

| 値・状態 | 意味 | 確認方法・コマンド | 関連する節 |
| --- | --- | --- | --- |
| リンク解除後のポリシー値と基本設定値 | 管理用テンプレートの値が消えても、撤去オプション未指定の基本設定値が残るかを示す | `Get-ItemProperty` で対象レジストリを照会（[画面56-6c](#ch56-screen-verify-59-01-b)） | [2.1節](#ch56-policy-vs-preferences)、[4.2節](#ch56-observe-policy-vs-preferences) |
| SYSVOL の `Preferences\*\*.xml` | 各基本設定項目の `action`、`removePolicy`、および `cpassword` の有無 | `Get-ChildItem '\\<ドメイン>\SYSVOL\<ドメイン>\Policies' -Recurse -Filter '*.xml'` | [3.1節](#ch56-gpp-internal-architecture)、[3.2節](#ch56-legacy-password-remediation) |
| `GroupPolicy/Operational` の `4016`・`5016` | 各 CSE の処理開始・完了と所要時間（`CSEElaspedTimeInMilliSeconds`） | `Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-GroupPolicy/Operational'; Id=4016,5016,8000,8001}` | [2.3節](#ch56-preference-actions-targeting-a96e7f0)、[3.3節](#ch56-gpp-logging-tracing) |
| `Application` ログのイベント `4098` | GPP 拡張ごとの項目適用失敗（アクセス拒否、パス不在など） | `Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Group Policy Registry'}` | [3.1節](#ch56-gpp-internal-architecture)、[3.3節](#ch56-gpp-logging-tracing) |
| MDM 診断レポート（Advanced Diagnostic Report） | `MDMWinsOverGP = 1` により抑止された GPO 項目の一覧 | `Settings` → `Accounts` → `Access work or school` → `Advanced Diagnostic Report`[[5]](#ch56-ref-5) | [2.4節](#ch56-gpo-mdm-conflicts) |

<a id="ch56-details" name="ch56-details"></a>

## 3. 詳細：内部構造・cPassword 是正とログの仕組み

<a id="ch56-gpp-internal-architecture" name="ch56-gpp-internal-architecture"></a>

### 3.1 GPP の CSE GUID と SYSVOL XML の内部構造

前提：[2.1 ポリシーと基本設定の違い](#ch56-policy-vs-preferences)、[2.2 基本設定のアクションと共通オプション](#ch56-preference-actions-targeting)

GPP の XML の形式も `[MS-GPPREF]` で定義されています[[10]](#ch56-ref-10)。GPO に基本設定の項目を追加すると、AD 上の `groupPolicyContainer` オブジェクトの `gPCMachineExtensionNames` または `gPCUserExtensionNames` 属性に、`[{CSE GUID}{Tool Extension GUID}]` の組が記録されます。SYSVOL の `<GPO パス>\Machine\Preferences\` または `<GPO パス>\User\Preferences\` 配下には、拡張ごとの XML ファイルが作成されます[[11]](#ch56-ref-11)[[12]](#ch56-ref-12)。

代表的な GPP 拡張の XML 配置パスと CSE GUID は次の表のとおりです[[11]](#ch56-ref-11)[[12]](#ch56-ref-12)。

| 拡張名（XML 上の名前） | SYSVOL の相対パス（`Preferences\` 配下） | CSE GUID |
| --- | --- | --- |
| Registry | `Registry\Registry.xml` | `{B087BE9D-ED37-454f-AF9C-04291E351182}` |
| Drives | `Drives\Drives.xml` | `{5794DAFD-BE60-433f-88A2-1A31939AC01F}` |
| Environment Variables | `EnvironmentVariables\EnvironmentVariables.xml` | `{0E28E245-9368-4853-AD84-6DA3BA35BB75}` |
| Files | `Files\Files.xml` | `{7150F9BF-48AD-4da4-A49C-29EF4A8369BA}` |
| Folders | `Folders\Folders.xml` | `{6232C319-91AC-4931-9385-E70C2B099F0E}` |
| Ini Files | `IniFiles\IniFiles.xml` | `{74EE6C03-5363-4554-B161-627540339CAB}` |
| Local Users and Groups | `Groups\Groups.xml` | `{17D89FEC-5C44-4972-B12D-241CAEF74509}` |
| Scheduled Tasks | `ScheduledTasks\ScheduledTasks.xml` | `{AADCED64-746C-4633-A97C-D61349046527}` |
| Services | `Services\Services.xml` | `{91FBB303-0CD5-4055-BF42-E512A681B325}` |
| Shortcuts | `Shortcuts\Shortcuts.xml` | `{C418DD9D-0D14-4efb-8FBF-CFE535C8FAC7}` |
| Printers | `Printers\Printers.xml` | `{BC75B1ED-5833-4858-9BB8-CBF0B166DF9D}` |
| Data Sources | `DataSources\DataSources.xml` | `{728EE579-943C-4519-9EF7-AB56765798ED}` |

すべての GPP XML ファイルは共通の XML [スキーマ](../GLOSSARY.md#term-schema)に従い、最上位のコンテナ要素（例：`RegistrySettings`）の下に個別項目の要素（例：`Registry`）が並びます[[13]](#ch56-ref-13)[[14]](#ch56-ref-14)。個別項目の要素には、共通オプションや管理情報に対応する次の属性と子要素が格納されます[[13]](#ch56-ref-13)。

- `clsid`：拡張と項目種別を識別するクラス識別子（例：`Registry` 項目は `{9CD4B2F4-923D-47f5-A062-E897DD1DAD50}`）[[14]](#ch56-ref-14)
- `uid`：GPO 内で項目を一意に識別する GUID（`Apply once` や `Remove this item when it is no longer applied` の履歴追跡にも使われる）
- `bypassErrors`：エラー時に後続項目の処理を続けるかを示す真偽値（`Stop processing items...` をオンにすると `0` になる）[[13]](#ch56-ref-13)
- `userContext`：サインイン中のユーザーのセキュリティコンテキストで実行するかを示す真偽値[[13]](#ch56-ref-13)
- `removePolicy`：`Remove this item when it is no longer applied` の有効状態を示す真偽値[[13]](#ch56-ref-13)
- 子要素 `<Properties action="..."/>`：アクション（`C`・`U`・`R`・`D`）と対象固有のプロパティ[[13]](#ch56-ref-13)
- 子要素 `<Filters>`：アイテムレベルのターゲット設定と `Apply once`（`FilterRunOnce`）の条件[[13]](#ch56-ref-13)

<a id="ch56-observe-gpp-registry-xml-log" name="ch56-observe-gpp-registry-xml-log"></a>

#### 3.1.1 SYSVOL 上の GPP Registry.xml と Application ログの表示

DC 上で SYSVOL の `Policies` 配下にある `Registry.xml` の件数を棚卸しし、`Application` ログの `Group Policy Registry` プロバイダーと突き合わせる例を示します。

```powershell
$gpp = Get-ChildItem '\\ad.example.com\SYSVOL\ad.example.com\Policies' -Recurse -Filter 'Registry.xml' -ErrorAction SilentlyContinue; "GPP Registry.xml count in SYSVOL: $(@($gpp).Count)"
$gpp | Select-Object -First 5 FullName,LastWriteTime | Format-Table -AutoSize
Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Group Policy Registry'} -MaxEvents 4 -ErrorAction SilentlyContinue | Select-Object TimeCreated,Id,LevelDisplayName | Format-Table -AutoSize
```

<a id="ch56-screen-verify-61-06" name="ch56-screen-verify-61-06"></a>

![画面56-3 SYSVOL 配下の GPP Registry.xml 件数と Application ログの Group Policy Registry 確認](../images/captures/VERIFY-56-06.png)

**画面56-3**　SYSVOL 配下の GPP Registry.xml 件数と Application ログの Group Policy Registry 確認

[画面56-3](#ch56-screen-verify-61-06)では、SYSVOL に基本設定の `Registry.xml` がないため `GPP Registry.xml count in SYSVOL: 0` となり、`Application` ログにも `Group Policy Registry` のイベントは記録されていません。本番ドメインで残留設定の棚卸しや適用障害の切り分けを行う際は、同じ検索でどの GPO GUID 配下に `Registry.xml` や `Drives.xml` が存在するかを一覧化し、`Application` ログの警告・エラーと突き合わせます。

| 確認対象 | 場所・プロバイダー | 正常時・撤去後の見え方 | 異常時・残留時の確認ポイント |
|---|---|---|---|
| SYSVOL の `Registry.xml` | `\\<ドメイン>\SYSVOL\<ドメイン>\Policies` 配下 | 対象 GPO を撤去していれば `0` 件 | どの GPO GUID 配下に `Registry.xml`（や `Drives.xml`）が残っているかを `FullName` で一覧化する |
| GPP レジストリ適用ログ | `Application` / `Group Policy Registry` | 適用失敗がなければ 0件 | アクセス拒否やパス不在などの失敗時にイベント `4098`（`Warning`）が記録される |

<a id="ch56-legacy-password-remediation" name="ch56-legacy-password-remediation"></a>

### 3.2 基本設定に保存されたパスワード（cPassword）と MS14-025

前提：[2.1 ポリシーと基本設定の違い](#ch56-policy-vs-preferences)、[2.2 基本設定のアクションと共通オプション](#ch56-preference-actions-targeting)

基本設定には、かつてローカルユーザーの作成、ドライブの割り当て、スケジュールされたタスク、サービス、データソースの項目にパスワードを入れられました。このパスワードは、項目の XML の **`cpassword`** 属性に暗号化して保存されていました。2014年5月13日公開のセキュリティ更新 MS14-025（KB2962486、CVE-2014-1812）は、この保存の方法を脆弱性として扱いました[[4]](#ch56-ref-4)。

パスワードは Advanced Encryption Standard（AES）で暗号化されていましたが、その鍵はプロトコルの仕様（`[MS-GPPREF]`）で公開されており、どの環境でも同じでした。GPO のファイルは SYSVOL にあり、GPO を適用するために、ドメインの認証済みユーザーなら読み取れます。そのため、ドメインのアカウントを 1つ得た攻撃者は、SYSVOL の XML から `cpassword` を探し、公開された鍵で復号して、ローカルの管理者やサービスのアカウントのパスワードを得られました。MS14-025 のセキュリティ情報では、この脆弱性を狙う標的型の攻撃を把握していたと公表されています[[4]](#ch56-ref-4)[[7]](#ch56-ref-7)。

MS14-025 は、グループポリシー管理エディターから、これらの拡張（ローカルユーザーとグループ、ドライブの割り当て、サービス、スケジュールされたタスクと即時タスク、データソース）でパスワードを構成して配る機能を取り除きました。ただし、更新を適用しても、それ以前に作られた GPO とその中のパスワードは自動では消えません[[4]](#ch56-ref-4)[[7]](#ch56-ref-7)。古い GPO を引き継いだ環境では、いまも SYSVOL の XML に `cpassword` が残っていることがあります。残っていたパスワードはすでに読まれたものとして扱い、対象アカウントのパスワードを変更してください。そのうえで、ローカル管理者のパスワードは Windows LAPS（[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)）へ移行してください。サービスやタスクを動かすアカウントは、gMSA や dMSA（[第35章 2.2節](35-managed-service-accounts.md#ch35-managed-account-types)）へ移行してください[[7]](#ch56-ref-7)。攻撃者がパスワードを得る経路と MS14-025 の適用後に残る課題を[図56-8](#figure-56-group-policy-preferences-06)に示します。

<a id="figure-56-group-policy-preferences-06" name="figure-56-group-policy-preferences-06"></a>

![図56-8 cpassword が SYSVOL の XML から読まれる経路](../images/56-group-policy-preferences-06.png)

**図56-8**　cpassword が SYSVOL の XML から読まれる経路

[図56-8](#figure-56-group-policy-preferences-06)のとおり、管理者が GPP の項目に入れたパスワードは AES で暗号化されて SYSVOL の XML に `cpassword` として保存されます（1）。暗号鍵が公開されているため、ドメインのアカウントを 1つ得た攻撃者はその XML を読み取り（2）、公開鍵で復号して（3）、ローカルの管理者やサービスアカウントのパスワードを得られます（4）。MS14-025 の適用後は新しい GPP 項目へパスワードを入れられなくなりますが、古い GPO の中のパスワードはそのまま残ります。残っていたパスワードはすでに読まれたものとして扱い、パスワードを変更してください[[4]](#ch56-ref-4)[[7]](#ch56-ref-7)。

次のスクリプトは、SYSVOL の XML から `cpassword` を探す例です。XML の中の暗号化パスワードを読み取るので、実行するのは、その内容を調べる許可を得た管理者に限ります。出力をパスと行番号だけにしても、暗号化パスワードは読み取っています。

```powershell
# XML の内容を調べる許可を得た範囲でだけ実行する
$sysvolPolicies = "\\$((Get-ADDomain).DNSRoot)\SYSVOL\$((Get-ADDomain).DNSRoot)\Policies"
Get-ChildItem -Path $sysvolPolicies -Recurse -Filter *.xml -ErrorAction SilentlyContinue |
    Select-String -Pattern 'cpassword\s*=\s*"[^"]+"' -CaseSensitive:$false |
    Select-Object Path, LineNumber
```

出力が 0件のときは、検索できた XML に値を持つ `cpassword` がなかったことを示します。上の例は `-ErrorAction SilentlyContinue` で読み取りエラーを隠すので、0件でも、読み取れなかった場所に残っている可能性があります。検索した範囲と、読み取りエラーが出たパスを、検索結果とは別に記録してください。見つかった場合、項目を GPO から消すだけでは、その項目がすでに端末へ作ったタスクやローカルユーザーは消えません。端末からも取り除く必要があるときは、項目のアクションを `Delete` に変えて端末へ適用させ、削除されたことを確かめてから項目を GPO から消してください。`Delete` はタスクやローカルユーザーそのものを削除する点にも注意してください[[7]](#ch56-ref-7)。

<a id="ch56-observe-legacy-password-remediation" name="ch56-observe-legacy-password-remediation"></a>
<a id="ch56-screen-verify-59-03-a-section" name="ch56-screen-verify-59-03-a-section"></a>
<a id="ch56-screen-verify-59-03-b-section" name="ch56-screen-verify-59-03-b-section"></a>

#### 3.2.1 Local User 作成ダイアログと SYSVOL 検索結果の表示

グループポリシー管理エディターで `Computer Configuration` → `Preferences` → `Control Panel Settings` → `Local Users and Groups` を右クリックし、`New` → `Local User` を開くと、`User name`、`Rename to`、`Full name`、`Description` には入力できる一方、`Password` と `Confirm Password` は灰色で入力できません（[画面56-4a](#ch56-screen-verify-59-03-a)）。MS14-025 の更新で、ここからパスワードを配る機能が取り除かれたためです。

<a id="ch56-screen-verify-59-03-a" name="ch56-screen-verify-59-03-a"></a>

![画面56-4a Local User の新規作成：Password と Confirm Password が灰色で入力できない](../images/captures/VERIFY-56-03-a.png)

**画面56-4a**　Local User の新規作成：Password と Confirm Password が灰色で入力できない

DC または管理端末の PowerShell で SYSVOL の `Policies` 配下の拡張子別件数と `cpassword` 属性の有無を照会する例を示します。

```powershell
$sysvolPolicies = "\\$((Get-ADDomain).DNSRoot)\SYSVOL\$((Get-ADDomain).DNSRoot)\Policies"
Get-ChildItem -Path $sysvolPolicies -Recurse -File | Group-Object Extension | Select-Object Name, Count | Format-Table -AutoSize
(Get-ChildItem -Path $sysvolPolicies -Recurse -Filter *.xml -ErrorAction SilentlyContinue).Count
Get-ChildItem -Path $sysvolPolicies -Recurse -Filter *.xml -ErrorAction SilentlyContinue | Select-String -Pattern 'cpassword\s*=\s*"[^"]+"' -CaseSensitive:$false | Select-Object Path, LineNumber, Line
@(Get-ChildItem -Path $sysvolPolicies -Recurse -Filter *.xml -ErrorAction SilentlyContinue | Select-String -Pattern 'cpassword\s*=\s*"[^"]+"' -CaseSensitive:$false).Count
```

<a id="ch56-screen-verify-59-03-b" name="ch56-screen-verify-59-03-b"></a>

![画面56-4b SYSVOL の Policies の下のファイルの種類と、cpassword を含む行の検索](../images/captures/VERIFY-56-03-b.png)

**画面56-4b**　SYSVOL の Policies の下のファイルの種類と、cpassword を含む行の検索

[画面56-4b](#ch56-screen-verify-59-03-b)は、`Policies` 配下のファイルを拡張子ごとに数え、XML 内の `cpassword` を検索した結果です。管理用テンプレートの `.admx`（226個）と `.adml`（228個）、`.INI`（20個）、`.pol`（20個）、`.inf`（3個）、`.cmt`（3個）、`.cmd`（1個）のみで、基本設定の XML が 0件のため `cpassword` を含む行も 0件です。

<a id="ch56-gpp-logging-tracing" name="ch56-gpp-logging-tracing"></a>

### 3.3 GroupPolicy/Operational ログと GPP トレースログの仕組み

前提：[2.3 アイテム レベルのターゲット設定と処理時間](#ch56-preference-actions-targeting-a96e7f0)、[3.1 GPP の CSE GUID と SYSVOL XML の内部構造](#ch56-gpp-internal-architecture)

GPP の処理時間と失敗原因は、クライアント端末上の 3つの記録（`GroupPolicy/Operational` ログ、`Application` ログ、および拡張ごとのトレースログ）で切り分けます。

1. **`Microsoft-Windows-GroupPolicy/Operational` ログ**：各 CSE の処理開始（イベント `4016`）・完了（イベント `5016`）と、コンピューター／ユーザー構成の全体完了（イベント `8000`・`8001`）が記録されます。`5016` のイベント XML にある `CSEExtensionName` と `CSEElaspedTimeInMilliSeconds` を見ると、アイテムレベルのターゲット設定などでサインインが遅くなった端末でどの GPP 拡張に時間がかかっているかをミリ秒単位で特定できます。`5016` は CSE が正常に完了したときのイベントなので、失敗した CSE は `7016` などのエラーのイベントも見てください。
2. **`Application` ログ（拡張別プロバイダー）**：`Group Policy Registry` や `Group Policy Drive Maps` など拡張ごとのプロバイダーが、項目単位のエラー（イベント `4098`、`Warning`）を記録します。権限不足や存在しないパスへの書き込み失敗はここに表れます。
3. **GPP トレースログ**：`Computer Configuration` → `Policies` → `Administrative Templates` → `System` → `Group Policy` → `Logging and tracing` のポリシーで拡張ごとに有効化できます[[15]](#ch56-ref-15)。Windows 標準の `GroupPolicyPreferencesLogging.admx`／`.adml` で定義されるこの設定は `HKLM\Software\Policies\Microsoft\Windows\Group Policy\{CSE GUID}` に書き込まれます。既定では `%COMMONAPPDATA%\GroupPolicy\Preference\Trace\` 配下の `Computer.log` と `User.log` に詳細な評価結果（ターゲット条件の真偽やアクション結果）が出力されます。トレースは障害調査の間だけ有効にし、調査後は無効へ戻してください。

<a id="ch56-observe-gp-cse-processing-events" name="ch56-observe-gp-cse-processing-events"></a>

#### 3.3.1 GroupPolicy/Operational ログの CSE 処理イベントの表示

クライアント端末で `Microsoft-Windows-GroupPolicy/Operational` のイベント `4016`・`5016`・`8000`・`8001` を確認するには、イベントビューアーで `Applications and Services Logs` → `Microsoft` → `Windows` → `GroupPolicy` → `Operational`（アプリケーションとサービスログ → Microsoft → Windows → GroupPolicy → Operational）を開きます。`Filter Current Log`（現在のログをフィルター）の XML タブか PowerShell の `Get-WinEvent -FilterXPath` に、次の XPath 1.0 式を指定します。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[(EventID=4016 or EventID=5016 or EventID=8000 or EventID=8001)]]
```

```powershell
Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' -FilterXPath "*[System[(EventID=4016 or EventID=5016 or EventID=8000 or EventID=8001)]]" -MaxEvents 8 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,LevelDisplayName -AutoSize
```

<a id="ch56-screen-verify-61-10" name="ch56-screen-verify-61-10"></a>

![画面56-5 イベントビューアーで見た GroupPolicy/Operational の CSE 開始・終了および全体完了イベント一覧](../images/captures/VERIFY-56-10.png)

**画面56-5**　イベントビューアーで見た GroupPolicy/Operational の CSE 開始・終了および全体完了イベント一覧

[画面56-5](#ch56-screen-verify-61-10)では、CSE ごとの開始 `4016` と完了 `5016` が同じ秒（`0:39:05`・`8:29:05`・`16:19:05` など）に対で記録され、起動・サインイン時の全体完了を示す `8000`（コンピューター構成）と `8001`（ユーザー構成）も並んでいます（すべて `Information`）。主なイベントの読み方は次の表のとおりです。

| イベント ID | ログ名 / ソース | レベル | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `4016` / `5016` | `Microsoft-Windows-GroupPolicy/Operational` / `Microsoft-Windows-GroupPolicy` | `Information` | 各 CSE の処理開始・完了（XML に `CSEExtensionName` と `CSEElaspedTimeInMilliSeconds` を記録） | アイテムレベルのターゲット設定でサインインが遅いとき、原因となる GPP 拡張をミリ秒単位で特定できる |
| `8000` / `8001` | `Microsoft-Windows-GroupPolicy/Operational` / `Microsoft-Windows-GroupPolicy` | `Information` | コンピューター（`8000`）またはユーザー（`8001`）のポリシー処理完了と所要時間 | 全体の処理時間と各 CSE の所要時間を比較できる |

<a id="ch56-settings-summary" name="ch56-settings-summary"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.1 ポリシーと基本設定の違い](#ch56-policy-vs-preferences)〜[2.4 グループ ポリシーと Intune を併用するときの競合](#ch56-gpo-mdm-conflicts)

本章で扱った主な設定値、既定値、上限を次の表にまとめます。

| 項目 | 場所・対象 | 既定値・条件・上限 | 説明の節 | 実機・表示の節 |
| --- | --- | --- | --- | --- |
| 基本設定（GPP）の既定アクションと解除後の挙動 | SYSVOL の `Preferences\<拡張名>\<ファイル名>.xml` | 新規 Registry Item の既定は `Update`。`Remove this item when it is no longer applied` 未選択時はリンク解除後も値が残る（選ぶと `Replace` に固定）[[1]](#ch56-ref-1)[[2]](#ch56-ref-2) | [2.1節](#ch56-policy-vs-preferences)、[2.2.1節](#ch56-preference-actions-targeting-9e82bc8) | [2.2.2節](#ch56-screen-verify-59-02-a-section)、[4.2節](#ch56-observe-policy-vs-preferences) |
| グループポリシーのバックグラウンド更新間隔 | メンバー端末 | 既定 90分ごと＋最大 30分のランダムオフセット（`Replace` 項目は `Apply once and do not reapply` 未選択時に毎回再作成）[[2]](#ch56-ref-2) | [2.2.1節](#ch56-preference-actions-targeting-9e82bc8) | [3.3.1節](#ch56-observe-gp-cse-processing-events) |
| `ControlPolicyConflict/MDMWinsOverGP` | Policy CSP（Windows 10 1803 以降） | 既定 `0`。`1` で同等の GPO 設定を持つ Policy CSP 項目に限り MDM を優先（Defender CSP など他の CSP は対象外）[[5]](#ch56-ref-5) | [2.4節](#ch56-gpo-mdm-conflicts) | [4.2.3節](#ch56-screen-verify-59-01-b-section)（比較表） |
| Group Policy analytics の取り込み上限 | Intune 管理センター（Unicode XML レポート） | 1つの GPO XML レポートあたり 4MB 以下[[9]](#ch56-ref-9) | [2.4節](#ch56-gpo-mdm-conflicts) | — |
| GPP Registry 拡張の CSE GUID とログ | `gPCMachineExtensionNames` / `Application` ログ | CSE GUID `{B087BE9D-ED37-454f-AF9C-04291E351182}`[[12]](#ch56-ref-12)。適用エラー時はイベント `4098` を記録 | [3.1節](#ch56-gpp-internal-architecture)、[3.3節](#ch56-gpp-logging-tracing) | [3.1.1節](#ch56-observe-gpp-registry-xml-log) |
| GPP パスワード保存（`cpassword`） | MS14-025（2014年5月13日）以降 | 管理エディターからの新規入力を廃止。既存 XML 内の `cpassword` は自動削除されない[[4]](#ch56-ref-4)[[7]](#ch56-ref-7) | [3.2節](#ch56-legacy-password-remediation) | [3.2.1節](#ch56-observe-legacy-password-remediation) |

<a id="ch56-hands-on" name="ch56-hands-on"></a>

## 4. 実機で確かめる：GPO リンク解除後の残留比較と切り分け

<a id="ch56-ho-tools" name="ch56-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

この節の手順には、GPO の作成・リンク変更に Domain Admins または対象[組織単位](../GLOSSARY.md#term-ou)（OU）への GPO リンク権限、クライアント端末での `gpupdate /force` とレジストリ削除にはローカル管理者権限が必要です。複数の機能にまたがる症状は、層ごとの切り分けから始めます（[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)）。

第4部の操作による状態変更と戻し方は次の表のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 試験用 GPO の作成・リンク・リンク解除と `gpupdate` | クライアント端末にポリシー値と基本設定値が書き込まれ、リンク解除後も基本設定値が残留する | 確認後に試験用 GPO とクライアント上の残留レジストリキーを削除し、`Get-ItemProperty` で消去を確かめる |
| 試験用 GPO での `Create`／`Update` 切り替えと撤去オプション検証（[4.2.4節](#ch56-screen-verify-56-11-section)） | メンバーサーバーの `HKLM:\SOFTWARE\ContosoGPP` 配下に `Mode` と `KeepVal` が書き込まれ、リンク解除後は撤去オプションなしの `KeepVal` のみが残留する | リンク解除と確認の後に試験用 GPO（`GPO-GPP`）と `HKLM:\SOFTWARE\ContosoGPP` を削除し、`Get-ItemProperty` で消去を確かめる |

第4部で作成・使用する試験用オブジェクトと片付け箇所は次のとおりです。

| 対象 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `Registry Test Policy` | 試験用 GPO（試験用 OU へリンク） | [4.2.1節](#ch56-screen-verify-59-01-a-section)で作成・リンク、[4.2.2節](#ch56-screen-verify-59-01-c-section)で XML 確認 | [4.2.3節](#ch56-screen-verify-59-01-b-section)末尾で削除 |
| `HKLM:\SOFTWARE\Example\Branch`（`SiteCode = OSA`） | クライアント上の基本設定レジストリ値 | [4.2.1節](#ch56-screen-verify-59-01-a-section)で書き込み、[4.2.3節](#ch56-screen-verify-59-01-b-section)で残留確認 | [4.2.3節](#ch56-screen-verify-59-01-b-section)末尾で削除 |
| `GPO-GPP` | `Create`・`Update` と撤去オプションを比較する試験用 GPO | [4.2.4節](#ch56-screen-verify-56-11-section)で作成・リンク・リンク解除 | [4.2.4節](#ch56-screen-verify-56-11-section)末尾で削除 |
| `HKLM:\SOFTWARE\ContosoGPP`（`Mode`・`KeepVal`） | メンバーサーバー上の基本設定レジストリ値 | [4.2.4節](#ch56-screen-verify-56-11-section)で書き込み・変更・解除後確認 | [4.2.4節](#ch56-screen-verify-56-11-section)末尾で削除 |

<a id="ch56-observe-policy-vs-preferences" name="ch56-observe-policy-vs-preferences"></a>

### 4.2 GPO の適用をやめた後に残る値を確認する

[2.1節](#ch56-policy-vs-preferences)で説明したポリシーと基本設定の差を、GPO の適用中、SYSVOL 上の保存ファイル、およびリンク解除後の順で確かめます。GPMC から開くグループポリシー管理エディターでは、同じ GPO の `Computer Configuration`（コンピューターの構成）配下で `Policies`（ポリシー）と `Preferences`（基本設定）→ `Windows Settings`（Windows の設定）→ `Registry`（レジストリ）に分かれて表示されます。

<a id="ch56-screen-verify-59-01-a-section" name="ch56-screen-verify-59-01-a-section"></a>

#### 4.2.1 GPO を適用した直後の、ポリシーと基本設定のレジストリ値

GUI では、GPMC で試験用 GPO（`Registry Test Policy`）を作成します。グループポリシー管理エディターの `Computer Configuration` → `Preferences` → `Windows Settings` → `Registry` で `New` → `Registry Item` を選んで、`Action` に `Update`、`Key Path` に `SOFTWARE\Example\Branch`、`Value name` に `SiteCode`、`Value data` に `OSA` を指定します（[画面56-1a](#ch56-screen-verify-59-02-a)、[2.2.1節](#ch56-preference-actions-targeting-9e82bc8)）。ポリシー値は `Policies` 側で設定し、GPO を試験用 OU へリンクします。同じ操作を、DC または管理端末の PowerShell で行うと次のとおりです。

```powershell
# DC または管理端末で実行：試験用 GPO にポリシー値と基本設定（Update）を構成し、client01 のある試験用 OU へリンクする
$testOu = 'OU=Workstations,DC=ad,DC=example,DC=com'
New-GPO -Name 'Registry Test Policy' | Out-Null
Set-GPRegistryValue -Name 'Registry Test Policy' -Key 'HKLM\SOFTWARE\Policies\Microsoft\Windows\CloudContent' -ValueName 'DisableSoftLanding' -Type DWord -Value 1 | Out-Null
Set-GPPrefRegistryValue -Name 'Registry Test Policy' -Context Computer -Action Update -Key 'HKLM\SOFTWARE\Example\Branch' -ValueName 'SiteCode' -Type String -Value 'OSA' | Out-Null
New-GPLink -Name 'Registry Test Policy' -Target $testOu | Out-Null
```

続いてクライアント端末でコンピューターのポリシーを再適用し、2つのレジストリ値を読み取ります。再適用はほかのコンピューターポリシーも更新するので、[4.1節](#ch56-ho-tools)のとおり試験用の端末で実行してください。

```powershell
gpupdate /target:computer /force
```

更新後に、次のコマンドで 2つの値を確かめます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\CloudContent' | Select-Object DisableSoftLanding
Get-ItemProperty 'HKLM:\SOFTWARE\Example\Branch' | Select-Object SiteCode
```

<a id="ch56-screen-verify-59-01-a" name="ch56-screen-verify-59-01-a"></a>

![画面56-6a GPO を適用した直後の、ポリシーと基本設定のレジストリ値](../images/captures/VERIFY-56-01-a.png)

**画面56-6a**　GPO を適用した直後の、ポリシーと基本設定のレジストリ値

[画面56-6a](#ch56-screen-verify-59-01-a)は、1つの GPO に `Policies` 側の設定と基本設定のレジストリ項目を 1つずつ入れ、クライアントの OU へリンクして `gpupdate /target:computer /force` を実行した直後の結果です。ポリシーの `HKLM\SOFTWARE\Policies\Microsoft\Windows\CloudContent` の `DisableSoftLanding`（DWORD、`1`）と、基本設定の `HKLM\SOFTWARE\Example\Branch` の `SiteCode`（文字列、`OSA`）の両方が読み出せます。

<a id="ch56-screen-verify-59-01-c-section" name="ch56-screen-verify-59-01-c-section"></a>

#### 4.2.2 SYSVOL の GPO の Machine フォルダーのファイルと Registry.xml の内容

対象 GPO の `Machine` フォルダー配下にあるファイル一覧と `Registry.xml` の内容を DC または管理端末の PowerShell で確認します。

```powershell
# DC または管理端末で実行：対象 GPO の Machine フォルダー配下のファイル一覧と Registry.xml の内容を確認する
$g = Get-GPO -Name 'Registry Test Policy'; $p = "\\$((Get-ADDomain).DNSRoot)\SYSVOL\$((Get-ADDomain).DNSRoot)\Policies\{$($g.Id)}\Machine"
Get-ChildItem $p -Recurse -File | Select-Object @{n='File';e={$_.FullName.Substring($p.Length)}},Length | Format-Table -AutoSize
Get-Content "$p\Preferences\Registry\Registry.xml"
```

<a id="ch56-screen-verify-59-01-c" name="ch56-screen-verify-59-01-c"></a>

![画面56-6b SYSVOL の GPO の Machine フォルダーのファイルと、Registry.xml の内容](../images/captures/VERIFY-56-01-c.png)

**画面56-6b**　SYSVOL の GPO の Machine フォルダーのファイルと、Registry.xml の内容

[画面56-6b](#ch56-screen-verify-59-01-c)の出力では、`Machine` フォルダー配下のファイルが 2つあり、ポリシー設定を持つ `Registry.pol`（168バイトのバイナリ）と基本設定の `Preferences\Registry\Registry.xml`（496バイトの XML）が別形式で保存されています。`Registry.xml` には `<Registry>` 要素が 1つあり、`<Properties>` に `action="U"`（Update）、`hive="HKEY_LOCAL_MACHINE"`、`key="SOFTWARE\Example\Branch"`、`name="SiteCode"`、`type="REG_SZ"`、`value="OSA"` が入っています。次の[4.2.3節](#ch56-screen-verify-59-01-b-section)（[画面56-6c](#ch56-screen-verify-59-01-b)）でリンク解除後に値が残るのは、`removePolicy` の指定がなく `action="U"` だけが書かれているためです。項目ごとの `uid` は GUID で、環境ごとに異なる値になります。

<a id="ch56-screen-verify-59-01-b-section" name="ch56-screen-verify-59-01-b-section"></a>

#### 4.2.3 GPO のリンクを外して gpupdate した後：ポリシーのキーは消え、基本設定の値は残る

DC または管理端末で試験用 OU から GPO のリンクを外します。

```powershell
Remove-GPLink -Name 'Registry Test Policy' -Target 'OU=Workstations,DC=ad,DC=example,DC=com'
```

続いてクライアント端末でコンピューターのポリシーを更新し、同じ 2つのレジストリキーを再照会します。

```powershell
gpupdate /target:computer /force
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\CloudContent' | Select-Object DisableSoftLanding
Get-ItemProperty 'HKLM:\SOFTWARE\Example\Branch' | Select-Object SiteCode
```

<a id="ch56-screen-verify-59-01-b" name="ch56-screen-verify-59-01-b"></a>

![画面56-6c GPO のリンクを外して gpupdate した後：ポリシーのキーは消え、基本設定の値は残る](../images/captures/VERIFY-56-01-b.png)

**画面56-6c**　GPO のリンクを外して gpupdate した後：ポリシーのキーは消え、基本設定の値は残る

[画面56-6c](#ch56-screen-verify-59-01-b)のとおり、ポリシー側は `Cannot find path ... because it does not exist.` となり、値だけでなく `CloudContent` のキーごと消えています。クライアントのグループポリシーは、適用を終えたポリシー設定を、自身が書き込んだ値として削除するためです。一方、基本設定の `SiteCode` は `OSA` のまま残っています。アクションが `Update` で `Remove this item when it is no longer applied` を選んでいないため、GPO が対象から外れても、書き込んだ値を削除しません。リンクを外す前に `Delete` アクションまたは撤去オプションを端末へ適用させておく必要があります（[2.2節](#ch56-preference-actions-targeting)）。

| 調べる順序 | 画面で確認できること |
|---|---|
| 1. 適用直後の値を記録する | [画面56-6a](#ch56-screen-verify-59-01-a)には、ポリシーの `DisableSoftLanding` と基本設定の `SiteCode` の両方があります。 |
| 2. GPO に保存されている処理方法を確認する | [画面56-6b](#ch56-screen-verify-59-01-c)の `Registry.xml` では、基本設定は `Update` で、適用対象から外れた際の削除は指定していません。 |
| 3. リンク解除後に同じ場所を照会する | [画面56-6c](#ch56-screen-verify-59-01-b)では、ポリシー側のパスがなくなり、基本設定の `SiteCode` だけが残ります。ポリシーの更新は成功しており、基本設定が残るのは更新の失敗ではありません。 |

GPO リンクのオン／オフおよび Intune 併用時の `MDMWinsOverGP` オン／オフで実効値がどう変わるかを次の表に整理します。

| 設定の状態（前後比較） | ポリシー（Policies） | 基本設定（GPP） | 確認・戻し方 |
|---|---|---|---|
| **GPO リンク ON（適用中）** | `Policies` キーへ `DisableSoftLanding = 1` を書き込み | `HKLM\SOFTWARE\Example\Branch` へ `SiteCode = OSA` を書き込み | 両方とも `Get-ItemProperty` で取得できる |
| **GPO リンク OFF（解除後 `gpupdate`）** | `CloudContent` キーごと**自動消去**（OS 既定へ戻る） | `SiteCode = OSA` が**端末へ残留**（撤去オプション未指定時） | リンク解除前に `Delete` アクションまたは撤去オプションを適用する |
| **`MDMWinsOverGP` OFF（`0`・既定） vs ON（`1`）** | Policy CSP 対象項目は ON で MDM 側が優先（GPO を抑止） | Policy CSP の項目ではないため、`MDMWinsOverGP` で抑止されるとは定められていない | MDM Advanced Diagnostic Report で抑止状況を確認し、重複領域は片方へ一本化する |

確認を終えたら、まず DC または管理端末で試験用 GPO を削除します。

```powershell
Remove-GPO -Name 'Registry Test Policy'
```

続いてクライアント端末（`client01`）に残留した試験用の基本設定キーを削除します。

```powershell
Remove-Item -Path 'HKLM:\SOFTWARE\Example\Branch' -Recurse -Force
```

<a id="ch56-screen-verify-56-11-section" name="ch56-screen-verify-56-11-section"></a>

#### 4.2.4 Create と Update の差、および撤去オプション有無によるリンク解除後の挙動

[2.2節](#ch56-preference-actions-targeting)で説明した `Create`（`C`）と `Update`（`U`）の再適用時の差、および共通オプション `Remove this item when it is no longer applied` の有無による GPO リンク解除後の差を、メンバーサーバー上の `HKLM:\SOFTWARE\ContosoGPP` キーで順に確かめます。試験用 OU にリンクした試験用 GPO（`GPO-GPP`）を使い、確認後は GPO を削除して端末に残留した `HKLM:\SOFTWARE\ContosoGPP` キーも消去します。

```powershell
# [1] DC または管理端末で GPO-GPP に Mode = 1（Create）を構成し試験用 OU へリンク後、srv01 で適用・手動変更・再適用
gpupdate /target:computer /force; (Get-ItemProperty HKLM:\SOFTWARE\ContosoGPP).Mode
Set-ItemProperty HKLM:\SOFTWARE\ContosoGPP -Name Mode -Value 99
gpupdate /target:computer /force; (Get-ItemProperty HKLM:\SOFTWARE\ContosoGPP).Mode

# [2] 同じ Mode 項目のアクションを Update（U）へ切り替えた後、srv01 で再適用
gpupdate /target:computer /force; (Get-ItemProperty HKLM:\SOFTWARE\ContosoGPP).Mode

# [3] KeepVal = 1（Update、撤去オプションなし）を追加し、Mode に「Remove this item when it is no longer applied」を有効化後、srv01 で適用
gpupdate /target:computer /force; Get-ItemProperty HKLM:\SOFTWARE\ContosoGPP

# [4] DC または管理端末で GPO-GPP のリンクを解除した後、srv01 で再適用
# Remove-GPLink -Name 'GPO-GPP' -Target 'OU=Servers,DC=ad,DC=example,DC=com'
gpupdate /target:computer /force; Get-ItemProperty HKLM:\SOFTWARE\ContosoGPP

# 片付け：DC または管理端末で GPO を削除し、srv01 で残留キーを削除
# Remove-GPO -Name 'GPO-GPP'
Remove-Item -Path 'HKLM:\SOFTWARE\ContosoGPP' -Recurse -Force
```

<a id="ch56-screen-verify-56-11" name="ch56-screen-verify-56-11"></a>

![画面56-7 Create と Update の再適用動作と、撤去オプション有無による GPO リンク解除後の差](../images/captures/VERIFY-56-11.png)

**画面56-7**　Create と Update の再適用動作と、撤去オプション有無による GPO リンク解除後の差

[画面56-7](#ch56-screen-verify-56-11)は、メンバーサーバー上で 4段階の操作を続けて実行した結果です。既存の値を残す `Create` と上書きする `Update` の違い、および GPO の適用範囲から外れたときに撤去オプションが機能する条件を 1つの流れで比較できます。

| 段階 | 赤枠の出力 | 読み方 |
|---|---|---|
| `[1]` `Create (C)` の適用と手動変更後の再適用 | `Mode = 1` → 手動変更後 `Mode = 99` → 再適用後も `Mode = 99` | `Create` は対象の値が存在しない初回だけ書き込み、すでに値がある状態では `gpupdate /force` を実行しても手動変更（`99`）を上書きしない |
| `[2]` `Update (U)` へ切り替えて再適用 | `Mode = 1` | アクションを `Update` へ変更して `gpupdate /force` を実行すると、既存の `99` が GPO で指定した `1` へ書き戻される |
| `[3]` `KeepVal` 追加と `Mode` への撤去オプション付与 | `Mode = 1   KeepVal = 1` | 撤去オプションなしの `KeepVal` と、`'Remove this item when it is no longer applied'` を有効にした `Mode` の両方が `1` として適用される |
| `[4]` `Remove-GPLink GPO-GPP` 後の再適用 | `Mode = (absent)   KeepVal = 1` | 端末が GPO の適用範囲から外れると、撤去オプションを有効にした `Mode` は自動で消去される一方、オプションなしの `KeepVal` は `1` のまま残留する |

<a id="ch56-observe-troubleshooting" name="ch56-observe-troubleshooting"></a>

### 4.3 基本設定で止まったときの切り分け

基本設定の適用失敗、撤去後の残留、またはサインイン遅延が起きたときは、症状に応じて次の箇所を確認します。

1. **基本設定が端末に適用されない**：[3.1.1節](#ch56-observe-gpp-registry-xml-log)のコマンドで `Application` ログの拡張別プロバイダー（イベント `4098`）を確認し、アクセス拒否やパス不在を切り分けます。ユーザー構成の項目でネットワークドライブやユーザー環境変数にアクセスできない場合は、`Run in logged-on user's security context` が有効か確かめます。
2. **GPO を外したのに値が残る**：[4.2.2節](#ch56-screen-verify-59-01-c-section)の手順で SYSVOL の XML を開き、`action` と `removePolicy` の指定を確認します。すでにリンクを外してしまった場合は、対象値を削除する `Delete` アクションの項目を別の GPO に作って端末へ適用するか、スクリプトで端末から消去します。
3. **アイテムレベルのターゲット設定でサインインが遅い**：[3.3.1節](#ch56-observe-gp-cse-processing-events)のイベント `5016` から `CSEElaspedTimeInMilliSeconds` が大きい GPP 拡張を特定し、ネットワーク照会を伴う条件をローカル完結条件へ見直します。
4. **Intune と併用していて設定が意図どおりにならない**：端末の MDM Advanced Diagnostic Report で抑止された GPO を確認し、対象が Policy CSP のポリシー以外（Defender CSP などほかの CSP）の設定であれば、GPO と MDM の片方を停止して、管理元を 1つに統一します。

<a id="ch56-summary" name="ch56-summary"></a>

## まとめ

| 問い | 答え | 詳しい説明 |
| --- | --- | --- |
| GPO のリンクを外して `gpupdate` を実行しても、基本設定（GPP）で配布した値が端末に残るのはなぜか | 管理用テンプレート（`Policies` キー配下）と異なり、基本設定は通常のレジストリなどへ直接書き込み、`Remove this item when it is no longer applied` を指定しない限り解除時に削除しないためです。 | [2.1 ポリシーと基本設定の違い](#ch56-policy-vs-preferences)、[4.2 GPO の適用をやめた後に残る値を確認する](#ch56-observe-policy-vs-preferences) |
| `Replace` アクションや撤去オプションを使うと、使用中のファイルやドライブが定期的に作り直されるのはなぜか | 基本設定はバックグラウンド更新（既定 90分ごと）のたびに再適用され、`Replace` は対象を毎回削除してから作り直すためです。初回のみ適用して以後の再作成を止めるには `Apply once and do not reapply` を併用します（移動プロファイル環境では撤去追跡がローミングされない点に注意。[2.2.1節](#ch56-preference-actions-targeting-9e82bc8)）。 | [2.2 基本設定のアクションと共通オプション](#ch56-preference-actions-targeting) |
| アイテムレベルのターゲット設定を増やした後にサインインが遅くなった場合、どこで原因を特定するか | `Microsoft-Windows-GroupPolicy/Operational` のイベント `4016`・`5016`（`CSEElaspedTimeInMilliSeconds`）で所要時間が長い GPP 拡張を特定し、ネットワーク照会を伴う条件をローカル完結条件へ見直します。 | [2.3 アイテム レベルのターゲット設定と処理時間](#ch56-preference-actions-targeting-a96e7f0)、[3.3 GroupPolicy/Operational ログと GPP トレースログの仕組み](#ch56-gpp-logging-tracing) |
| Intune で `MDMWinsOverGP = 1` を構成すれば、GPO の基本設定との競合も解消すると考えてよいか | よくありません。`MDMWinsOverGP` が GPO 側の適用を止めるのは Policy CSP に対応するポリシー項目に限られ、Defender CSP など他の CSP は対象外です。基本設定の書き込みに効くとは定められていないので、重複する設定は片方へ一本化します。 | [2.4 グループ ポリシーと Intune を併用するときの競合](#ch56-gpo-mdm-conflicts) |
| MS14-025 適用済みの環境でも、SYSVOL の XML から `cpassword` を棚卸しする必要があるのはなぜか | MS14-025 は新規入力を廃止しただけで、それ以前に作られた古い GPO の XML にある `cpassword` は自動削除されず、公開された AES 鍵で復号できるためです。 | [3.2 基本設定に保存されたパスワード（cPassword）と MS14-025](#ch56-legacy-password-remediation) |

関係する章は次のとおりです。

- [第35章](35-managed-service-accounts.md#ch35-overview)：`cpassword` の移行先となる gMSA・dMSA
- [第42章](42-core-group-policy.md#ch42-overview)：グループポリシーの取得、優先順位、CSE 処理の基盤
- [第43章](43-gpmc.md#ch43-overview)：GPMC の操作と管理
- [第44章](44-gpo-editor.md#ch44-overview)：基本設定の保存形式と編集画面
- [第45章](45-rsop.md#ch45-overview)：適用結果の照会
- [第46章](46-administrative-templates.md#ch46-overview)：管理用テンプレートの `Registry.pol`
- [第48章](48-scripts.md#ch48-overview)：ログオンスクリプトとの使い分け
- [第61章](61-windows-laps.md#ch61-overview)：ローカル管理者パスワードを管理する Windows LAPS
- [第70章](70-troubleshooting-diagnostics.md#ch70-overview)：複数機能にまたがる障害切り分け
- [第76章](76-cloud-identity-migration.md#ch76-overview)：Intune への移行一覧の整理とクラウド ID への移行計画

[第57章](57-certificate-services.md#ch57-overview)では、AD と連携する公開鍵基盤（PKI）と証明書運用の仕組みを扱います。

<a id="ch56-references" name="ch56-references"></a>

## 参考資料

- [1] <a id="ch56-ref-1" name="ch56-ref-1"></a>Microsoft Learn、Group Policy Preferences overview, actions (Create, Replace, Update, Delete) and Item-Level Targeting。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/dn581922(v=ws.11)
- [2] <a id="ch56-ref-2" name="ch56-ref-2"></a>Microsoft Learn、Group Policy preferences in Windows。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-preferences
- [3] <a id="ch56-ref-3" name="ch56-ref-3"></a>Microsoft Learn、Set-GPPrefRegistryValue。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/set-gpprefregistryvalue?view=windowsserver2025-ps
- [4] <a id="ch56-ref-4" name="ch56-ref-4"></a>Microsoft Security Bulletin MS14-025 / KB2962486、Vulnerability in Group Policy Preferences could allow elevation of privilege（`cPassword` issue）。https://learn.microsoft.com/en-us/security-updates/SecurityBulletins/2014/ms14-025
- [5] <a id="ch56-ref-5" name="ch56-ref-5"></a>Microsoft Learn、ControlPolicyConflict Policy CSP（`MDMWinsOverGP`）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-controlpolicyconflict
- [6] <a id="ch56-ref-6" name="ch56-ref-6"></a>Microsoft Learn、Policy CSP - ADMX_GroupPolicy。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy
- [7] <a id="ch56-ref-7" name="ch56-ref-7"></a>Microsoft Learn、Group policy security assessments（Reversible passwords found in GPOs）。https://learn.microsoft.com/en-us/defender-for-identity/security-posture-assessments/group-policy
- [8] <a id="ch56-ref-8" name="ch56-ref-8"></a>Microsoft Learn、Cloud Kerberos trust deployment guide（Windows Hello for Business）。https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/deploy/hybrid-cloud-kerberos-trust
- [9] <a id="ch56-ref-9" name="ch56-ref-9"></a>Microsoft Learn、Use Microsoft Intune to import and analyze group policies（Group Policy analytics）。https://learn.microsoft.com/en-us/intune/device-configuration/import-group-policy-analytics
- [10] <a id="ch56-ref-10" name="ch56-ref-10"></a>Microsoft Learn、`[MS-GPPREF]`: Group Policy: Preferences Extension Data Structure。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gppref/232e3242-e88a-45b5-a02f-dede30917279
- [11] <a id="ch56-ref-11" name="ch56-ref-11"></a>Microsoft Learn、`[MS-GPPREF]`: Preferences Policy Message Syntax（XML パス一覧）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gppref/d315342d-41c0-47e3-ab96-7039eb91f5b4
- [12] <a id="ch56-ref-12" name="ch56-ref-12"></a>Microsoft Learn、`[MS-GPPREF]`: Standards Assignments（CSE GUID および Tool Extension GUID 一覧）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gppref/a00e597a-cd21-4a97-9277-f53fae251acf
- [13] <a id="ch56-ref-13" name="ch56-ref-13"></a>Microsoft Learn、`[MS-GPPREF]`: Common XML Schema。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gppref/03e4a27e-5fc1-4e30-b457-70aa940a37e5
- [14] <a id="ch56-ref-14" name="ch56-ref-14"></a>Microsoft Learn、`[MS-GPPREF]`: Outer and Inner Element Names and CLSIDs。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gppref/12512ed6-0632-4e90-a112-d3d2cd41df6c
- [15] <a id="ch56-ref-15" name="ch56-ref-15"></a>Microsoft Learn、Information about Group Policy Preferences events（KB2002507）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/information-group-policy-preferences-events
- [16] <a id="ch56-ref-16" name="ch56-ref-16"></a>Microsoft Learn、Remove this item if it is no longer applied option。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/remove-this-item-if-it-is-no-longer-applied-option

[前の章：第55章](55-network-deployment.md)｜[目次](../README.md#章一覧)｜[次の章：第57章](57-certificate-services.md)
