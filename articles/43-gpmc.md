# Group Policy Management Console の仕組み

[前の章：第42章](42-core-group-policy.md)｜[目次](../README.md#章一覧)｜[次の章：第44章](44-gpo-editor.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象: Windows Server 2025 の Group Policy Management、リモート サーバー管理ツール（RSAT）を使用する管理端末。

<a id="ch43-key-points" name="ch43-key-points"></a>

**この章のキーポイント**

- [グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）は、管理対象を[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）本体・リンク・権限・バックアップに分けて扱います。これにより、複数の[組織単位](../GLOSSARY.md#term-ou)（OU）やドメインにまたがる GPO の管理を、端末側の配信処理と切り離して操作できます。
- GPMC の表示と編集は接続先の[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）の内容に基づき、端末への設定適用は端末自身が行います。
- GPO のバックアップには設定や[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）が入りますが、OU などに置かれたリンクや Windows Management Instrumentation（WMI）フィルター本体は含まれません。削除した GPO を復元してもリンクは元に戻りません。
- Restore は元の GPO を同じ識別子で戻し、Import は既存の宛先 GPO の識別子と ACL を保ったまま設定を取り込みます。Copy は新しい識別子の未リンク GPO を作ります。

**目次**

- [1. 概要：Group Policy Management Console とは何か](#ch43-overview)
  - [1.1 Group Policy Management Console とは何か](#ch43-overview-a9aa855)
  - [1.2 GPO 本体とリンクを分離したまま統合管理するメリット](#ch43-overview-98475bc)
  - [1.3 全体像](#ch43-overview-d354f2c)
- [2. 基本：GPMC を成り立たせる仕組み](#ch43-basics)
  - [2.1 管理コンソールと配信基盤の違い](#ch43-console-client)
  - [2.2 コンソールのオブジェクトモデル](#ch43-console-tree)
  - [2.3 接続する DC と管理の整合性](#ch43-dc-selection)
  - [2.4 操作ごとに必要な権限](#ch43-management-rights)
  - [2.5 バックアップの意味と保存範囲](#ch43-backup-scope)
  - [2.6 Restore、Import、Copy](#ch43-restore-import-copy)
  - [2.7 Migration Table の役割](#ch43-migration-table)
  - [2.8 Results と Modeling の使い分け](#ch43-results-modeling)
  - [2.9 状態の確認に使う値とコマンド](#ch43-observations)
- [3. 詳細：GPMC の通信経路・自動化・レポート表示と既定値](#ch43-details)
  - [3.1 GPMC の構成と通信の経路](#ch43-management-paths)
  - [3.2 API と自動化の範囲](#ch43-management-api)
  - [3.3 管理用テンプレートとレポートの表示](#ch43-template-reporting)
  - [3.4 Windows Server 2025 での運用設計](#ch43-deployment-design)
  - [3.5 設定値・既定値・上限の一覧](#ch43-settings-limits)
- [4. 実機で確かめる：GPMC の管理・バックアップ・復元と移行の動作](#ch43-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch43-ho-tools)
  - [4.2 コンソールで GPO 本体・リンク・状態を確認する](#ch43-observe-console-tree)
  - [4.3 操作ごとの権限と ACL を確認する](#ch43-observe-management-rights)
  - [4.4 バックアップの識別子と保存範囲を確認する](#ch43-observe-backup-scope)
  - [4.5 Restore、Import、Copy 後の識別子・権限・リンクを確認する](#ch43-observe-restore-import-copy)
  - [4.6 移行テーブルで変換された参照を確認する](#ch43-observe-migration-table)
  - [4.7 GPMC で分かる管理操作の失敗を確認する](#ch43-gpmc-diagnosis)
- [まとめ](#ch43-summary)
- [参考資料](#ch43-references)

<a id="ch43-overview" name="ch43-overview"></a>

## 1. 概要：Group Policy Management Console とは何か

<a id="ch43-overview-a9aa855" name="ch43-overview-a9aa855"></a>

### 1.1 Group Policy Management Console とは何か

[第42章](42-core-group-policy.md#ch42-overview)で説明した[グループポリシー](../GLOSSARY.md#term-group-policy)基盤に対し、管理者が GPO の作成・リンク・継承・委任・バックアップ・移行・結果調査を一元操作する管理ツールが GPMC です[[1]](#ch43-ref-1)。GPMC 自体は端末へ設定を送る配信サーバーではなく、接続先 DC の [Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）と [SYSVOL](../GLOSSARY.md#term-sysvol) を読み書きする管理コンソールおよび管理 API 層として機能します[[1]](#ch43-ref-1)。

GPMC の主な特徴は次の 4点です[[1]](#ch43-ref-1)[[2]](#ch43-ref-2)[[3]](#ch43-ref-3)。

| 特徴 | 内容 |
| --- | --- |
| GPO 本体とリンクの分離管理 | GPO の実体（[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC）と[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT））と、サイト・ドメイン・OU 側のリンクをツリー上で別オブジェクトとして扱う |
| 接続先 DC ベースの操作 | 既定でプライマリドメインコントローラー（PDC）エミュレーターへ接続し、複数 DC 間の複製整合性（Status タブ）を比較できる[[14]](#ch43-ref-14) |
| 回ごとのバックアップと用途別の復元・移行 | バックアップごとに新しいグローバル一意識別子（GUID）形式の Backup ID を発行し、Restore・Import・Copy と Migration Table を使い分ける[[2]](#ch43-ref-2) |
| 実績取得と事前予測の統合 | 端末から実績を取得する Results と、DC 上で条件を仮定して試算する Modeling の二種類の[ポリシーの結果セット](../GLOSSARY.md#term-rsop)（RSoP）を扱う[[3]](#ch43-ref-3) |

GPMC が実現する範囲と、対象外の条件は次のとおりです[[1]](#ch43-ref-1)[[2]](#ch43-ref-2)[[3]](#ch43-ref-3)。

| 保証すること | 保証しないこと |
| --- | --- |
| GPMC の操作と PowerShell `GroupPolicy` モジュールが同じ管理インターフェイス経由で AD DS と SYSVOL の整合を保って更新すること | GPMC で変更を保存した瞬間に全 DC へ複製が完了し、すべての対象端末へ設定が即時反映されること |
| 同一 GPO を複数回バックアップしても GPO ID を維持し、Backup ID 単位で過去の任意の回を識別して復元・取り込みできること | バックアップから GPO を復元するだけで、OU 側のリンクや WMI フィルター本体、[Central Store](../GLOSSARY.md#term-central-store) まで自動で元に戻ること |
| Copy や Import で Migration Table を指定した際、対象となる[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）や UNC パスを宛先環境向けに変換して書き込むこと | [管理用テンプレート](../GLOSSARY.md#term-admx-adml)の文字列値やスクリプト本文の内部パスまで自動で変換すること、および宛先ドメインの共有やグループを自動作成すること |

GPMC の仕組みは、次の作業で必要になります。

- 運用：リンクの削除と GPO 本体の削除を取り違えない、編集権限・リンク権限・Read 委任を最小権限で切り分ける
- セキュリティ：ユーザー限定 GPO で MS16-072 のコンピューター Read 要件を壊さずに委任する、バックアップに含まれる機密設定や権限情報を安全に保管する
- 移行と回復：障害時の Restore と、検証環境から本番環境・別ドメインへの Import／Copy および Migration Table の適用範囲を正しく設計する

<a id="ch43-overview-98475bc" name="ch43-overview-98475bc"></a>

### 1.2 GPO 本体とリンクを分離したまま統合管理するメリット

Active Directory ユーザーとコンピューターなどの管理スナップインから OU ごとに GPO を開く管理では、ドメイン全体の GPO 一覧、複数 OU からのリンク参照、継承順の全体像、バックアップや別環境への移行を一貫して扱うことが困難です[[8]](#ch43-ref-8)。GPMC による統合管理は、こうした制約に対し次の要件を満たします[[1]](#ch43-ref-1)[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)。

- 複数の[フォレスト](../GLOSSARY.md#term-forest)・ドメイン・OU にわたる GPO 本体、リンク、継承順、委任を単一のビューで一覧できること
- GPO の設定変更を安全に退避し、同一ドメインでの障害復旧だけでなく、検証環境から本番環境や別ドメインへの移行にも再利用できること
- 端末へ直接ログインしなくても、適用実績の収集と変更前の影響試算（シミュレーション）を行えること

これに対し、GPO ごとに OU へ実体を埋め込む方式では、同じポリシーを複数 OU で再利用できず、変更管理が成り立たなくなります[[1]](#ch43-ref-1)[[8]](#ch43-ref-8)。また、バックアップに OU 構造やリンク先・WMI フィルター本体まで一括して含める方式では、OU 構成が異なる検証環境や別ドメインへの設定移行（Import／Copy）が難しくなります[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)。

GPMC は、GPO 本体の保存先（GPC と GPT）と適用範囲のリンク（OU 側の属性）を分離したまま統合表示し、バックアップの対象を GPO 本体（設定と ACL）に絞ることで、複数 OU での再利用と別環境への移行を両立します[[1]](#ch43-ref-1)[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)。復元・移行も、元に戻す Restore、宛先の識別子と ACL を維持して設定だけを入れ替える Import、新しい未リンク GPO を作る Copy の3操作に分かれています[[2]](#ch43-ref-2)。

ただし、すべての管理操作が GPMC 単体で完結するわけではありません。個々のポリシー項目の編集は [Group Policy Management Editor](../GLOSSARY.md#term-gpo-editor) で行い[[1]](#ch43-ref-1)、管理用テンプレートの表示名は管理端末や Central Store の ADMX／ADML に依存します[[6]](#ch43-ref-6)。また、PowerShell の `GroupPolicy` モジュールは GPMC の管理操作を自動化できますが、Infrastructure Status のような一部機能や個別設定の任意編集は対象外です[[9]](#ch43-ref-9)[[14]](#ch43-ref-14)。

この方式では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| GPO 本体とリンクの区別と優先順位の確認 | 実体削除とリンク削除の影響を分け、OU に適用される継承順を正確に確認する[[1]](#ch43-ref-1) | ツリー上の実体・リンク分離表示、Scope／Details／Settings／Delegation タブ、Order と Precedence |
| 複数 DC 環境での編集先と複製整合性の確認 | 編集の衝突を避け、AD DS と SYSVOL の複製ずれを検知する[[11]](#ch43-ref-11)[[14]](#ch43-ref-14) | [PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)への既定接続、DC 切り替え、Status タブ（Infrastructure Status） |
| 操作ごとの最小権限分離 | GPO の作成・編集・リンク・フィルター・バックアップ・RSoP の権限を安全に委任する[[1]](#ch43-ref-1)[[5]](#ch43-ref-5) | Group Policy Creator Owners、OU リンク権限、Delegation タブの Read／Apply 分離 |
| バックアップの回の管理と対象外の切り分け | 同じ GPO の複数回のバックアップを区別し、バックアップに含まれない依存要素を特定する[[2]](#ch43-ref-2)[[8]](#ch43-ref-8) | GPO ID と Backup ID の分離、`manifest.xml` と保存範囲、リンク・WMI フィルター本体・Central Store の別管理 |
| 復元・取り込み・複製での識別子と ACL の制御 | 障害復旧と環境間移行で GPO ID・[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）・リンクの扱いを誤らない[[2]](#ch43-ref-2)[[16]](#ch43-ref-16) | Restore・Import・Copy の使い分けと実行前後の確認 |
| ドメイン・環境をまたぐ参照の変換 | 移行元の SID や UNC パスを宛先環境に合わせて書き換える[[2]](#ch43-ref-2)[[8]](#ch43-ref-8) | Migration Table（`.migtable`）と変換対象・対象外の境界 |
| 実績確認と事前試算の使い分け | 端末の実測結果と仮想条件のシミュレーションを混同しない[[3]](#ch43-ref-3)[[10]](#ch43-ref-10) | Results（対象端末の WMI RSoP 取得）と Modeling（DC 上での試算） |

<a id="ch43-overview-d354f2c" name="ch43-overview-d354f2c"></a>

### 1.3 全体像

GPMC が接続先の DC、対象端末、バックアップ領域とやり取りするデータと通信経路の全体像を[図43-1](#figure-43-gpmc-01)に示します。

<a id="figure-43-gpmc-01" name="figure-43-gpmc-01"></a>

![図43-1 GPMC が読み書きするデータと通信の経路](../images/43-gpmc-01.png)

**図43-1**　GPMC が読み書きするデータと通信の経路

[図43-1](#figure-43-gpmc-01)のとおり、GPMC は DC に対して [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）で AD DS の GPC とリンクを、Server Message Block（SMB）で SYSVOL の GPT を読み書きします。WMI／リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）は、DC 上の Modeling サービスへの問い合わせや、Results で対象端末の RSoP データを取得する通信に使います。バックアップ領域にはファイルとして設定を書き出し、必要に応じて読み戻します。端末への設定適用は端末自身が処理するため、GPMC を常時起動しておく必要はありません。

<a id="ch43-basics" name="ch43-basics"></a>

## 2. 基本：GPMC を成り立たせる仕組み

<a id="ch43-console-client" name="ch43-console-client"></a>

### 2.1 管理コンソールと配信基盤の違い

GPMC は、GPO、リンク、継承、セキュリティフィルター、WMI フィルター、委任、バックアップ、結果の調査をまとめて管理する Microsoft 管理コンソール（MMC）ベースのツールです。GPMC は、管理するデータを AD DS と SYSVOL に書き込みます。端末のグループポリシー基盤がそのデータを取得し、[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）が反映します。[[1]](#ch43-ref-1) 管理者が画面で変更した内容を対象端末へ直接送信し、レジストリを遠隔編集するツールではありません。

画面で「GPO が1つ」と表示されても、実体は AD DS の GPC と SYSVOL の GPT という2つの保存先にあります。両者は [AD DS の複製](../GLOSSARY.md#term-ad-replication)と分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）で別々に複製されるため、複製の途中は DC ごとに GPC と GPT の版が違って見えることがあります（[第42章 2.7節](42-core-group-policy.md#ch42-gpo-replication)）。[[14]](#ch43-ref-14) 管理端末、DC ごとの GPC と GPT、ポリシーを適用する端末の関係は、同章の[図42-2](42-core-group-policy.md#figure-42-core-group-policy-01)にまとめてあります。

Windows Server 2025 では、GPMC は Windows Server に「グループ ポリシーの管理」（Group Policy Management）機能として用意されており、機能を追加して使います（クライアント側では RSAT として提供されます）[[1]](#ch43-ref-1)[[3]](#ch43-ref-3)。サーバーの役割、管理端末 OS、GPMC の提供バージョン、ADMX/ADML、管理するドメイン、対象端末 OS は別々の要素です。コンソールのバージョンは表示・編集できる設定（ADMX/ADML）を左右しますが、設定が適用されるかどうかは対象端末の OS の実装で決まります。そのため、新しい GPMC から古い対象 OS 向けの設定を作成できる場合がある一方、対象 OS に未実装の機能を新しいコンソールが追加するわけではなく、新しいコンソールで作れた設定が古い OS では反映されないことがあります。

GPO の閲覧とレポートには、Read で足ります。バックアップ、設定編集、作成、リンク、モデリング、リモート Results では、操作ごとに必要な許可が違います（[2.4節](#ch43-management-rights)）。GPO 本体の「Edit settings, delete, modify security」は GPO 本体の編集・削除・権限変更に必要な許可であり、リンクの作成・変更にはリンク先のサイト・ドメイン・OU 側の権限が必要です[[1]](#ch43-ref-1)[[2]](#ch43-ref-2)。Modeling の解説[[3]](#ch43-ref-3)が前提とするのは、ディレクトリと GPO の Read（および Modeling 実行の委任）です。

さらに詳しく：[3.1 GPMC の構成と通信の経路](#ch43-management-paths)、[3.3 管理用テンプレートとレポートの表示](#ch43-template-reporting)

<a id="ch43-console-tree" name="ch43-console-tree"></a>

### 2.2 コンソールのオブジェクトモデル

GPMC のツリーに並ぶ項目は、それぞれが別の保存場所にあるデータを表します。フォレストとドメイン、GPO の各タブ、リンクと継承の表示は、いずれも背後にある AD DS・SYSVOL・端末情報の参照結果です。

<a id="ch43-console-tree-4b5cc73" name="ch43-console-tree-4b5cc73"></a>

#### 2.2.1 フォレストとドメイン

GPMC は複数フォレストを表示できますが、ツリーに追加しても、[信頼関係](../GLOSSARY.md#term-ad-trust)や権限が作られるわけではありません。接続先の名前解決、認証、ネットワーク、参照権限のどれかが欠けると、追加したドメインは開けても操作に失敗するため、それぞれを確認してください。クロスドメインの Copy の宛先は、信頼関係があり、GPO を作成できるドメインでなければなりません。一方、Import はバックアップにアクセスできれば足りるので、信頼関係のない環境の間ではバックアップを媒介する Import が適する場合があります。[[2]](#ch43-ref-2)

ツリーの項目が GPO の実体かリンクかという違いと、それぞれを削除した結果を[図43-2](#figure-43-gpmc-03)に示します。

<a id="figure-43-gpmc-03" name="figure-43-gpmc-03"></a>

![図43-2 GPMC のツリーに現れる GPO の実体とリンク](../images/43-gpmc-03.png)

**図43-2**　GPMC のツリーに現れる GPO の実体とリンク

[図43-2](#figure-43-gpmc-03)が示すように、`Group Policy Objects` の下にある `Branch Server Settings` が GPO の実体であり、`OU=Branch` 配下の `OU=Servers` や別ドメインに現れる同じ名前の項目は、その実体を参照するリンクです。実体を削除すると同じドメイン内のリンクもすべて消え、別ドメインのリンクは参照先を失って `Not Found` と表示されます。これに対してリンクだけを削除した場合は、その OU への適用が外れるだけで GPO の実体は残ります。

サイトへの GPO リンクを使う場合は、管理の対象が2つの場所に分かれます。サイトは構成パーティション側のオブジェクトであり、GPO は作成したドメインにあるため、表示するサイトの選択や委任はドメインの OU 管理と範囲が異なります。そのため、サイトの管理者がリンクを変更できるか、リンクされた GPO を対象ドメインの端末が取得できるかをそれぞれ確認してください。片方が欠けると、リンクはあっても GPO の取得に失敗する、あるいは GPO は読めてもリンクを変更できない状態になります。

実機で確かめる：[4.2.1 GPO の実体の右クリック メニュー](#ch43-screen-verify-37-01-a-section)

<a id="ch43-console-tree-a5dabca" name="ch43-console-tree-a5dabca"></a>

#### 2.2.2 Scope、Details、Settings、Delegation

Scope は、リンク、Security Filtering、WMI フィルターなど、GPO がどの対象に適用されるかに関わる情報を確認する場所です。Details では識別子、所有者、作成・変更に関連する情報、ユーザー側・コンピューター側のバージョン、GPO 状態などを確認できます。Settings は GPO に保存した設定のレポートであり、対象端末上の実際の結果ではありません。Delegation は管理権限や Read などを確認する場所です。Windows Server 2012 以降の GPMC には `Status` タブもあり（[画面43-16b](#ch43-screen-verify-37-03-b)のタブの並びにも見えます）、DC の間で GPO の複製がそろっているかを比べます（[2.3節](#ch43-dc-selection)）。[[1]](#ch43-ref-1)[[14]](#ch43-ref-14)

Settings レポートに設定があれば保存内容は確認できますが、その端末が GPO を選択したか、CSE が成功したか、アプリケーションが値を消費したかは分かりません。この確認には Results と実機のイベント・機能別状態を組み合わせます。

GPO の変更日時だけを比較しても、変更の全体は分かりません。リンクは GPO をリンクする管理範囲である Scope of Management（SOM：サイト、ドメイン、OU）の `gPLink` 属性に、WMI フィルターの本体は別のオブジェクトにあり（[3.1.2節](#ch43-management-paths-f829f90)、[2.5.4節](#ch43-backup-scope-621622d)）、これらの変更は GPO の変更日時に現れないからです。GPT 内の直接編集や AD DS 側の変更も、別の情報に現れます。そのため、GPO レポートとリンク、委任、フィルター本体を組み合わせて変更を理解します。

<a id="ch43-observe-gpo-modificationtime-status" name="ch43-observe-gpo-modificationtime-status"></a>

#### 2.2.3 Get-GPO で表示される ModificationTime と GpoStatus

ドメイン内の各 GPO の変更日時（`ModificationTime`）と有効状態（`GpoStatus`）は、`Get-GPO -All` の出力で確認できます（状態値の一覧は[3.5節](#ch43-settings-limits)）。

```powershell
Get-GPO -All | Select-Object -First 8 DisplayName,ModificationTime,GpoStatus | Format-Table -AutoSize
```

<a id="ch43-screen-verify-37-13" name="ch43-screen-verify-37-13"></a>

![画面43-1 Get-GPO -All による DisplayName・ModificationTime・GpoStatus 一覧](../images/captures/VERIFY-43-13.png)

**画面43-1**　Get-GPO -All による DisplayName・ModificationTime・GpoStatus 一覧

[画面43-1](#ch43-screen-verify-37-13)では、先頭 8件の GPO すべてが `GpoStatus : AllSettingsEnabled`（ユーザー側・コンピューター側ともに有効）であり、それぞれの最終編集時刻が `ModificationTime` に表示されています。ただし `ModificationTime` は GPO 本体の更新だけを表すため、OU へのリンク追加・順序変更・WMI フィルター本体の変更はこの日時には現れません。GPMC の `Details` タブで `GPO Status` を `UserSettingsDisabled` や `AllSettingsDisabled` に切り替えると、リンクを残したままその側の適用だけを全端末で止められます。

<a id="ch43-console-tree-a27e643" name="ch43-console-tree-a27e643"></a>

#### 2.2.4 リンク順序と継承表示

同じ SOM に複数の GPO をリンクした場合、リンク順序の数字が小さいほど優先度が高く、順序 1 がその SOM 内で最後に適用されて最も優先されます。[[1]](#ch43-ref-1)[[18]](#ch43-ref-18) Enforced のリンクは下位 OU の継承のブロックでも止まらず [[18]](#ch43-ref-18)、非 Enforced のリンクに勝ちます。複数の階層の Enforced 同士が競合したときは、上位の階層が優先です（[第42章 2.2.3節](42-core-group-policy.md#ch42-gpo-selection-94f0d5a)）。端末は、ローカル・サイト・ドメイン・OU（LSDOU）の順序に、Enforced と Block Inheritance（ループバックを使うときはその方式）を加えて優先順位を決めます。Security Filtering、WMI フィルター、GPO の状態は、優先順位ではなく、候補の GPO を適用対象から外すかどうかを決めます。[[1]](#ch43-ref-1)[[4]](#ch43-ref-4)

GPMC の `Group Policy Inheritance` タブは、対象 OU へ継承されるリンクをリンクの順序・強制・継承のブロックから並べたものであり、特定のユーザーや端末についてフィルターを評価する前の一覧です。[画面43-14a](#ch43-screen-verify-37-02-a)の `This list does not include any GPOs linked to sites.` のとおり、サイトにリンクされた GPO や通信失敗は対象外のため、実際に勝つ設定は Modeling や Results の Winning GPO で確かめてください。なお、Enforced は優先順位と継承ブロックにだけ作用する設定であり、Read や Apply の許可を付与するものではないため、Apply の許可がないユーザーには適用されません。

`Group Policy Inheritance` タブの `Precedence` と、リンクごとの `Order` の対応関係を[図43-3](#figure-43-gpmc-13)に示します。

<a id="figure-43-gpmc-13" name="figure-43-gpmc-13"></a>

![図43-3 リンクの Order と継承タブの Precedence](../images/43-gpmc-13.png)

**図43-3**　リンクの Order と継承タブの Precedence

[図43-3](#figure-43-gpmc-13)のとおり、`Order` は `Servers` OU、`Branch` OU、ドメインといった各 SOM ごとに 1 から振り直す番号であるのに対し、`Servers` OU の `Group Policy Inheritance` タブに表示される `Precedence` は、その OU に届く全リンクを通しで数えた優先順位です。この例では、`Servers` OU 自身のリンクが 1 と 2、親の `Branch` OU のリンクが 3、ドメインのリンクが 4 となります。`GP-Domain` のように `Order` が 1 でも `Precedence` が 3 になるため、2つの数字は同じ意味ではないので、読み分けてください。なお、ここでは Enforced も継承のブロックもない状態を前提としています。

さらに詳しく：[3.1.2 AD DS 側の読み書き](#ch43-management-paths-f829f90)、[3.5 設定値・既定値・上限の一覧](#ch43-settings-limits)

実機で確かめる：[4.2.2 Servers OU の継承の一覧（変更前）](#ch43-screen-verify-37-02-a-section)、[4.2 コンソールで GPO 本体・リンク・状態を確認する](#ch43-observe-console-tree)

<a id="ch43-dc-selection" name="ch43-dc-selection"></a>

### 2.3 接続する DC と管理の整合性

複製の途中は、DC ごとに GPC と GPT の版が違って見えます（[第42章 2.7節](42-core-group-policy.md#ch42-gpo-replication)）。管理端末と対象端末が同じ DC を見ているとは限らないため、GPMC と `Import-GPO` は既定でプライマリドメインコントローラー（PDC）エミュレーターに接続します。[[11]](#ch43-ref-11)[[14]](#ch43-ref-14) GPMC ではドメインの右クリックの `Change Domain Controller` で、コマンドでは `-Server` で接続先の DC を変えられます。GPO エディターのスナップインが読み書きする DC は、ユーザーの構成のポリシー「Configure Group Policy domain controller selection」（System > Group Policy）で選べます。選択肢は、PDC エミュレーター（既定）、Active Directory のスナップインと同じ DC、利用できる任意の DC の 3つです。[[21]](#ch43-ref-21) 複数管理者が同じ GPO を扱う場合は、同じ DC で作業し、変更の時間帯をそろえると、複製前の古い内容を見て上書きする競合を抑えられます。[[8]](#ch43-ref-8) 表示を更新する操作は、同じ DC から読み直すだけで、複製を進めたり修復したりする操作ではありません。

管理者 A が `dc01` で編集し、管理者 B が `dc02` で表示し、端末が `dc03` から取得するときに各 DC が持つ版の違いを[図43-4](#figure-43-gpmc-04)に示します。

<a id="figure-43-gpmc-04" name="figure-43-gpmc-04"></a>

![図43-4 選んだ DC によって見える版が違う](../images/43-gpmc-04.png)

**図43-4**　選んだ DC によって見える版が違う

[図43-4](#figure-43-gpmc-04)のように、管理者 A が `dc01` へ書き込むと `dc01` の GPC と GPT が新しい版へ進み、その後 `dc02`、`dc03` へ順に複製されます。AD DS 複製と SYSVOL 複製は独立しているため、複製の途中では `dc02` の GPC だけが新しい版で GPT が古い版という状態が生じ得ます。この時点で管理者 B が `dc02` を開くと AD 側と SYSVOL 側の版が食い違って見え、一方、端末が探索して選んだ DC がまだ複製の届いていない `dc03` であれば、端末は古い版を読み取ることになります。

DC 選択は対象端末の取得元を固定する操作ではありません。対象端末はサイトや DC 探索、分散ファイルシステム（DFS）参照などに従って別の DC を使用し得ます。複製の到達時間は一定ではないため（第42章 2.7節）、管理側で正常に保存できた後でも、複製の確認と代表端末での結果確認が必要です。[[4]](#ch43-ref-4)[[7]](#ch43-ref-7)

GPO のバージョン不一致を見つけたときは、数字だけを手動でそろえるのではなく、変更元の DC、GPO 識別子、ユーザー側とコンピューター側のバージョン番号、該当ファイル、複製イベント、アクセス権を順に確認してください。バージョン番号は変更を知らせる印にすぎず、数字だけを合わせても中身は一致しません。

不一致の発見には、ドメインまたは GPO の `Status` タブを使います。Windows Server 2012 以降の GPMC で基準にする DC を選んで `Detect Now` を押すと、すべての DC を基準と比べ、GPC の ACL と数、GPT の ACL、AD 側と gpt.ini のバージョン、GPT のフォルダーとファイルの数、各ファイルのハッシュを検証します。一致しない DC と接続できない DC は、`Domain controller(s) with replication in progress` に入ります。この機能は GPMC 専用で同等の PowerShell コマンドレットは提供されておらず、結果は GPMC を閉じると消えます。[[14]](#ch43-ref-14) あくまで差分の発見手段であり、基準 DC の内容の妥当性や端末側 CSE の処理成功までは保証しません。

<a id="ch43-observe-dc-selection" name="ch43-observe-dc-selection"></a>

<a id="ch43-observe-gpmc-default-pdc-dc" name="ch43-observe-gpmc-default-pdc-dc"></a>

#### 2.3.1 ドメインの PDCEmulator と Get-GPO 既定参照先の表示

GPMC や `Get-GPO` は `-Server` を省略したとき、既定でドメインの `PDCEmulator` 役割を持つ DC に接続します（既定値は[3.5節](#ch43-settings-limits)）。

```powershell
Get-ADDomain | Select-Object DNSRoot,PDCEmulator | Format-List
Get-GPO 'Default Domain Policy' | Select-Object DisplayName,DomainName,ModificationTime | Format-List
```

<a id="ch43-screen-verify-37-22" name="ch43-screen-verify-37-22"></a>

![画面43-2 Get-ADDomain の PDCEmulator と Default Domain Policy の DomainName・ModificationTime](../images/captures/VERIFY-43-22.png)

**画面43-2**　Get-ADDomain の PDCEmulator と Default Domain Policy の DomainName・ModificationTime

[画面43-2](#ch43-screen-verify-37-22)では、`Get-ADDomain` の結果から `PDCEmulator` が `DC01` であることが分かり、続く `Get-GPO` は `-Server` を省略したときに既定でこの PDC エミュレーター上の情報を参照します。特定の受信側 DC での複製到達状態やファイルの排他競合回避（[2.6.5節](#ch43-restore-import-copy-ab5e624)）を確かめたい場合は、既定任せにせず `-Server` パラメーターで対象 DC を明示します。

<a id="ch43-observe-dc-gpo-folder-count" name="ch43-observe-dc-gpo-folder-count"></a>

#### 2.3.2 複数 DC 間の SYSVOL\Policies フォルダー数の表示

GPO の作成や削除に伴う GPT フォルダーの複製状態は、複数 DC の `SYSVOL\<ドメイン名>\Policies` 配下にあるディレクトリ数を比較することで把握できます。

```powershell
@('dc01.ad.example.com','dc03.ad.example.com') | ForEach-Object {
    $dirs = Get-ChildItem "\\$_\SYSVOL\ad.example.com\Policies" -Directory
    [pscustomobject]@{ DC=$_; PolicyFolderCount=$dirs.Count }
} | Format-Table -AutoSize
```

<a id="ch43-screen-verify-37-15" name="ch43-screen-verify-37-15"></a>

![画面43-3 別サイトの DC 間における SYSVOL\Policies フォルダー数の比較](../images/captures/VERIFY-43-15.png)

**画面43-3**　別サイトの DC 間における SYSVOL\Policies フォルダー数の比較

[画面43-3](#ch43-screen-verify-37-15)では、`dc01` と別サイトの `dc03` の双方で `PolicyFolderCount` が `20` で一致しています。この数は、`PolicyDefinitions` のフォルダー 1つと、GPO ごとの GUID 名のフォルダーの合計です。GPO を追加・削除すると変わるため、画面に写る GPO の数やフォルダー数は、その画面を取得した時点の値です。フォルダー数の一致は孤立した GPT フォルダーや未到達の新規 GPO がないことの目安になりますが、個々のファイル内容や ACL まで含めた完全な比較には GPMC の `Status` タブ（`Detect Now`）を併用してください。

さらに詳しく：[3.1 GPMC の構成と通信の経路](#ch43-management-paths)、[3.5 設定値・既定値・上限の一覧](#ch43-settings-limits)

<a id="ch43-management-rights" name="ch43-management-rights"></a>

### 2.4 操作ごとに必要な権限

[2.1節](#ch43-console-client)で見たように、GPMC の操作に必要な許可は1つではありません。GPO の作成と編集、リンク、セキュリティフィルター、バックアップと結果の取得は、それぞれ別のオブジェクトの別の権利に当たります。どの権利がどのオブジェクトに設定されるかを[図43-5](#figure-43-gpmc-05)に示します。

<a id="figure-43-gpmc-05" name="figure-43-gpmc-05"></a>

![図43-5 操作ごとに必要な許可の置き場所](../images/43-gpmc-05.png)

**図43-5**　操作ごとに必要な許可の置き場所

[図43-5](#figure-43-gpmc-05)のとおり、操作に必要な権限はオブジェクトごとに分かれています。ドメインには GPO の作成と削除済み GPO の Restore に要る権限が、GPO 自身には設定の編集・削除・許可変更のほか Import の宛先、既存 GPO の Restore、Read と Apply に関わる権限が置かれます。一方、GPO の外にあるバックアップ領域にはファイルの読み書き権限、リンク先の SOM には `gPLink` の変更や Modeling、リモート Results の権限が置かれます。リモート Results には、SOM の権限か対象コンピューターのローカル Administrators 権限のどちらかと、WMI／RPC 接続が必要です。GPO の編集権限と SOM のリンク変更権限は別々のオブジェクトに置かれるため、一方を持っていても他方は得られません。

<a id="ch43-management-rights-d1f79b3" name="ch43-management-rights-d1f79b3"></a>

#### 2.4.1 GPO の作成と編集

新しい GPO を作成するには、対象ドメインで GPO を作成できる許可が必要です。Group Policy Creator Owners は、GPO の作成を許されたグループで、既定のメンバーは Administrator だけです。[[17]](#ch43-ref-17)[[25]](#ch43-ref-25) Domain Admins や Administrators に属さない委任管理者も、このグループに加えれば GPO を作れます。`Domain Admins` のメンバーが作った GPO の所有者は `Domain Admins` グループです。所有者は `Get-GPO` の `Owner` で確かめられます。[[25]](#ch43-ref-25) ほかの管理者に GPO を編集させたいときは、その GPO ごとに個別に委任します。既定グループの権限経路は[第34章 3.2節](34-security-principals.md#ch34-built-in-privilege-paths)の設計に従います。

既存 GPO の設定編集には、その GPO の Edit settings などの許可が必要です。削除や許可の変更までできるロールと、設定だけを編集できるロールは、別の権限です。所有者は既定でアクセス許可を変更できる（[第38章 2.3.3節](38-security-descriptors-acls.md#ch38-dacl-sacl-6ec0c89)）ため、担当が変わったり退職したりした個人が GPO の所有者のままだと、その個人に許可を変えられる状態が残ります。作成者個人の権限に依存し続けないよう、所有権を管理してください。

<a id="ch43-observe-gpco-group-members" name="ch43-observe-gpco-group-members"></a>

#### 2.4.2 Group Policy Creator Owners グループのスコープとメンバー構成の表示

ドメイン内で新規 GPO の作成権限を持つ組み込みグループ `Group Policy Creator Owners` は、`CN=Users` 配下の Global グループとして定義されています（既定値は[3.5節](#ch43-settings-limits)）。

```powershell
Get-ADGroup 'Group Policy Creator Owners' -Properties Members,GroupScope |
    Format-List Name,DistinguishedName,GroupScope,Members
```

<a id="ch43-screen-verify-37-20" name="ch43-screen-verify-37-20"></a>

![画面43-4 Group Policy Creator Owners の DistinguishedName・GroupScope・Members](../images/captures/VERIFY-43-20.png)

**画面43-4**　Group Policy Creator Owners の DistinguishedName・GroupScope・Members

[画面43-4](#ch43-screen-verify-37-20)では、`CN=Users` コンテナーにある `Group Policy Creator Owners` の `GroupScope` が `Global` であり、既定の `Members` がドメインの `Administrator` 1件だけであることが確認できます。一般の委任管理者をここへ追加すると、新規 GPO の作成と削除済み GPO の再作成（Restore）が可能になりますが、他者が所有する既存 GPO の編集権限や OU へのリンク権限までは与えられません。

<a id="ch43-management-rights-0b0d8c1" name="ch43-management-rights-0b0d8c1"></a>

#### 2.4.3 リンクと継承の管理

リンクを変更するにはリンク先の SOM の変更許可が必要であり、既定では Domain Admins と Enterprise Admins だけがこの権限を持っています。この許可があれば、リンクの追加、順序の変更、継承のブロックが可能です。[[1]](#ch43-ref-1)[[3]](#ch43-ref-3) GPO 側の編集権限とは独立しているため、OU の担当者にリンク管理を委任すると、既存 GPO の選択や順序、Enforced、継承の扱いを変えて適用結果を左右できます。その OU の下に高い権限の端末があれば、それらに適用される GPO も変えられることになります。そのため、委任の範囲は OU 単位で定め、配下に高い権限の端末がないかを評価してください。

権限の分離は運用上の承認分離にも使えます。設定を準備するチームは未リンク GPO を編集し、展開承認者はテスト済み GPO を本番 OU へリンクします。ただしリンク管理者が任意の危険な GPO をリンクできる場合、実質的な影響は大きいです。委任と承認を文書上だけ分離しても、権限上の到達経路が残ります。

<a id="ch43-management-rights-53f5210" name="ch43-management-rights-53f5210"></a>

#### 2.4.4 Security Filtering と Read の委任

Security Filtering は、一般に Read と Apply Group Policy の対象を管理します。Delegation で付けた Read だけでは、適用の許可を与えません。ユーザー限定の GPO では、対象のユーザーに Apply、GPO を読み取るコンピューターに Read が必要です。MS16-072以降、ユーザーの GPO はコンピューターのセキュリティコンテキストで取得される [[5]](#ch43-ref-5) ためです。このコンピューターの Read を見落として Authenticated Users を削除すると、ユーザー GPO を取得できなくなる場合があります。[[5]](#ch43-ref-5)

実機で確かめる：[4.3.1 GPO の Delegation タブ](#ch43-screen-verify-37-03-a-section)

<a id="ch43-management-rights-959d6dc" name="ch43-management-rights-959d6dc"></a>

#### 2.4.5 バックアップ、復元、RSoP

バックアップには対象 GPO の読み取りとバックアップ領域への書き込みが必要です。既存 GPO の Restore は設定だけでなく許可も復元するため、設定編集のみより強い管理権限が必要になります。削除済み GPO の Restore は再作成を伴うため、GPO 作成権限が必要になります。バックアップファイルを Read できることだけでは復元できません。これに対し、Import は設定だけを変えるので、宛先の GPO の編集の許可で足ります。[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)

Modeling には、対象を含むドメインまたは OU の `Perform Group Policy Modeling analyses` の許可と、データの読み取りが必要です。リモート Results には、対象を含むドメインまたは OU の `Remotely access Group Policy Results data` の許可（SOM の `Delegation` タブで設定します）か、対象のコンピューターのローカル Administrators であることと、対象への接続が必要です。[[3]](#ch43-ref-3) GPO を編集できることが、すべてのユーザーの RSoP をリモート取得する権限を自動付与するわけではありません。

さらに詳しく：[3.1.3 SYSVOL とファイルシステム](#ch43-management-paths-d969b61)、[3.5 設定値・既定値・上限の一覧](#ch43-settings-limits)

実機で確かめる：[4.3 操作ごとの権限と ACL を確認する](#ch43-observe-management-rights)

<a id="ch43-backup-scope" name="ch43-backup-scope"></a>

### 2.5 バックアップの意味と保存範囲

バックアップは、GPO の設定と ACL をファイルシステムへ書き出す操作であり、後の Restore と Import の入力にもなります（Copy は稼働中の GPO から作ります）。

<a id="ch43-backup-scope-50d78a1" name="ch43-backup-scope-50d78a1"></a>

#### 2.5.1 Backup ID と GPO ID

GPO ID は対象の GPO 本体を識別します。Backup ID は 1回のバックアップを識別し、GPMC は各回のバックアップを一意に識別します。[[2]](#ch43-ref-2) 同じ GPO を同じ保存先に複数回バックアップしても、GPO ID は同じで、Backup ID だけが回ごとに別になります。`Import-GPO -BackupGpoName` のように GPO 名で選ぶと最新の回が使われ、前の回を選ぶには Backup ID の指定が必要です。[[16]](#ch43-ref-16) 最新の回が問題になった変更の後のものなら、戻したい状態にはなりません。また、別ドメインの同名の GPO を取り違える危険もあります。そのため、復元の対象は GPO 名だけでなく、Backup ID とバックアップ元のドメインで確かめてください。[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)

同じ GPO を 2回バックアップしたときの ID の違いと一覧の扱いを[図43-6](#figure-43-gpmc-06)に示します。

<a id="figure-43-gpmc-06" name="figure-43-gpmc-06"></a>

![図43-6 同じ GPO の2回のバックアップと ID](../images/43-gpmc-06.png)

**図43-6**　同じ GPO の2回のバックアップと ID

[図43-6](#figure-43-gpmc-06)から分かるとおり、`Branch Server Settings` の GPO ID は何回バックアップしても変わりませんが、`Backup-GPO` を実行するたびに別の Backup ID が採番され、その ID がバックアップフォルダー名になります。GPO 名だけを指定すると最新のバックアップが選ばれるため、過去の回のバックアップを戻したいときは `Manage Backups` などで Backup ID を明示して選んでください（実際のコマンド出力とフォルダー構成は、[4.4.1節](#ch43-screen-verify-37-04-a-section)の[画面43-17a](#ch43-screen-verify-37-04-a)）。

`Manage Backups` では、時刻、説明、バックアップ元のドメイン、GPO 識別子などを確認できます。`Show only the latest version of each GPO` がオンのときは、GPO ごとに最新の回だけが表示される [[2]](#ch43-ref-2) ので、前の回を選ぶときはこのチェックを外してください。バックアップの説明（Comment）に、変更理由、変更前後、承認番号、対象 DC などを残しておくと、数か月後の回復の判断に役立ちます。表示の「最新」だけを基準にせず、目的の変更より前か後かを確認してください。

<a id="ch43-backup-scope-a4fce15" name="ch43-backup-scope-a4fce15"></a>

#### 2.5.2 保存するもの

バックアップは GPO 内部の設定、GPO 識別子と元のドメイン、GPO の随意アクセス制御リスト（DACL）、WMI フィルターへの関連付け情報、設定レポート、取得時刻と説明などを保存します。GPT 内に実体のあるスクリプトは GPO のファイルとして保存できます。外部 Universal Naming Convention（UNC）上のスクリプト本体は、その参照が GPO にあるからといって自動保存されません。[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)

設定レポートは人間が内容を比較する補助であり、復元に必要な全データを HTML 一枚が代替するわけではありません。バックアップを配布・保管する場合は、GPMC が扱うバックアップ一式をそのまま残してください。バックアップをファイルシステムで直接操作してはなりません。[[2]](#ch43-ref-2) フォルダー内の一部のファイルだけを抜き出したり、Backup ID を手書きで書き換えて別のバックアップに見せたりすると、GPMC がバックアップを正しく扱えなくなります。

実機で確かめる：[4.4.1 同じ GPO を2回バックアップした出力（GpoId と Id）](#ch43-screen-verify-37-04-a-section)

<a id="ch43-observe-gpt-folder-tree-files" name="ch43-observe-gpt-folder-tree-files"></a>

#### 2.5.3 SYSVOL 内 GPO の GPT フォルダー配下ファイル一覧の表示

`Backup-GPO` が `DomainSysvol` 配下へ収集する元データは、SYSVOL 上の `{GPO ID}` フォルダー配下に階層化されています（ファイルシステムの経路は[3.1.3節](#ch43-management-paths-d969b61)）。

```powershell
Get-ChildItem '\\ad.example.com\SYSVOL\ad.example.com\Policies\{31B2F340-016D-11D2-945F-00C04FB984F9}' `
    -Recurse -ErrorAction SilentlyContinue |
    Select-Object -First 12 FullName |
    Format-Table -AutoSize
```

<a id="ch43-screen-verify-37-18" name="ch43-screen-verify-37-18"></a>

![画面43-5 Default Domain Policy の GPT フォルダー再帰一覧](../images/captures/VERIFY-43-18.png)

**画面43-5**　Default Domain Policy の GPT フォルダー再帰一覧

[画面43-5](#ch43-screen-verify-37-18)では、GPT ルート直下に `MACHINE`、`USER`、`GPT.INI` が並び、その下の `MACHINE` 配下にセキュリティテンプレートやレジストリポリシーなどのサブフォルダー・ファイルが格納されています。GPT 内に実体として置かれたファイル群はバックアップに含まれますが、設定の文字列として外部の共有（`\\server\share\...`）を参照している場合、その外部ファイル本体はこのツリーの外にあるため自動では保存されません。

<a id="ch43-backup-scope-621622d" name="ch43-backup-scope-621622d"></a>

#### 2.5.4 保存しないもの

バックアップに含まれる要素と、GPO の外にあって含まれない要素を[図43-7](#figure-43-gpmc-07)で対比します。

<a id="figure-43-gpmc-07" name="figure-43-gpmc-07"></a>

![図43-7 GPO バックアップに入るものと、GPO の外にあるもの](../images/43-gpmc-07.png)

**図43-7**　GPO バックアップに入るものと、GPO の外にあるもの

[図43-7](#figure-43-gpmc-07)のとおり、GPO バックアップに収まるのは GPO 本体に関わる情報に限られ、関連する周囲のオブジェクトは含まれません。たとえば WMI フィルターの関連付け情報はバックアップに入りますが、参照先の WMI フィルター本体は別のオブジェクトであるため含まれません。

サイト・ドメイン・OU からのリンクは SOM 側にあるため、GPO 内部のバックアップの対象ではありません。WMI フィルターの本体も別のオブジェクトなので、GPO に保存された関連付けだけでは本体を復元できません。旧 [IPsec](../GLOSSARY.md#term-ipsec) ポリシーの外部オブジェクトやアプリケーション分類など、拡張固有の外部依存も GPO の外にあるため、バックアップとは別に確認してください。[[8]](#ch43-ref-8)

Central Store の ADMX/ADML も GPO ごとの設定ではありません。ADMX/ADML は設定を表示・編集するための定義で、設定の値は [Registry.pol](../GLOSSARY.md#term-registry-pol) などに保存されており、端末はそれを読んで適用します（[第46章 2.2節](46-administrative-templates.md#ch46-definition-to-feature)）。そのため、GPO のバックアップが正常でも、後日 Central Store が失われると、設定名の表示や編集に支障が出ることがありますが、適用は続きます。設定名の表示は管理端末の ADMX/ADML に依存し、適用は Registry.pol などに保存された値で決まるので、両者は別の問題です。[[6]](#ch43-ref-6)

GPO Backup が保護するのは GPO に保存された設定と ACL だけであり、対象端末の既存レジストリ、ローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）設定、アプリケーションデータ、スクリプトが以前変更したファイルはバックアップの対象外です。そのため、GPO を復元しても端末の状態自体がバックアップ時点へ巻き戻るとは限りません。

<a id="ch43-observe-sysvol-policies-guids" name="ch43-observe-sysvol-policies-guids"></a>

#### 2.5.5 SYSVOL\Policies 配下の GPO GUID フォルダー一覧の表示

DC の `SYSVOL\<ドメイン名>\Policies` 直下には、GPO ごとの `{GPO ID}` フォルダーと並んで、バックアップ対象外である管理用テンプレートの `PolicyDefinitions` フォルダーが配置されます（経路は[3.1.3節](#ch43-management-paths-d969b61)）。

```powershell
Get-ChildItem '\\dc01.ad.example.com\SYSVOL\ad.example.com\Policies' -Directory |
    Select-Object -First 10 Name,LastWriteTime |
    Format-Table -AutoSize
```

<a id="ch43-screen-verify-37-14" name="ch43-screen-verify-37-14"></a>

![画面43-6 ドメインコントローラーの SYSVOL\Policies 配下 GUID フォルダー一覧](../images/captures/VERIFY-43-14.png)

**画面43-6**　ドメインコントローラーの SYSVOL\Policies 配下 GUID フォルダー一覧

[画面43-6](#ch43-screen-verify-37-14)では、`{31B2F340-…}`（Default Domain Policy）や `{6AC1786C-…}`（Default Domain Controllers Policy）などの `{GPO ID}` 形式の GPT フォルダーと並んで、先頭に管理用テンプレートの Central Store である `PolicyDefinitions` フォルダーが存在します。`PolicyDefinitions` は特定の GPO に属する GPT ではないため、`Backup-GPO` の保存範囲には入らず別途保護する必要があります。

<a id="ch43-observe-wmi-policy-som-objects" name="ch43-observe-wmi-policy-som-objects"></a>

#### 2.5.6 CN=SOM,CN=WMIPolicy 配下の WMI フィルター本体オブジェクトの表示

バックアップに含まれない WMI フィルター本体は、AD DS の `CN=SOM,CN=WMIPolicy,CN=System` に `msWMI-Som` オブジェクトとして格納されています（属性の詳しい構成は[第42章 4.6.5節](42-core-group-policy.md#ch42-screen-verify-36-07-a-section)、一覧は[3.5節](#ch43-settings-limits)）。次のコマンドで、GPO バックアップ内の関連付け情報と突き合わせる GUID（`Name`）と表示名（`msWMI-Name`）を取得できます。

```powershell
Get-ADObject -SearchBase 'CN=SOM,CN=WMIPolicy,CN=System,DC=ad,DC=example,DC=com' `
    -LDAPFilter '(objectClass=msWMI-Som)' `
    -Properties msWMI-Name,msWMI-Author -ErrorAction SilentlyContinue |
    Select-Object Name,msWMI-Name |
    Format-Table -AutoSize
```

<a id="ch43-screen-verify-37-17" name="ch43-screen-verify-37-17"></a>

![画面43-7 AD DS CN=WMIPolicy 配下の msWMI-Som オブジェクト一覧](../images/captures/VERIFY-43-17.png)

**画面43-7**　AD DS CN=WMIPolicy 配下の msWMI-Som オブジェクト一覧

[画面43-7](#ch43-screen-verify-37-17)では、`CN=SOM,CN=WMIPolicy` 配下に GUID 名 `{A279B118-5D97-402E-BA0F-F6CCB30D2870}` を持つフィルター本体（`msWMI-Name : Workstation-Only`）が格納されています。GPO のバックアップに含まれるのはこの GUID への関連付けだけであり、別ドメインへ GPO を移行する際やフィルター自体を削除してしまった場合に備えて、GPMC から `.mof` エクスポートまたは属性値の控えを別途保管します。

<a id="ch43-backup-scope-dd11cb9" name="ch43-backup-scope-dd11cb9"></a>

#### 2.5.7 保護と検証

バックアップ領域に書き込みできる者は、回復時に採用されるポリシーを改ざんできる可能性があります。設定にスクリプトや共有先、特権グループが含まれるなら、バックアップも重要な管理資産です。書き込みをバックアップ担当へ限定し、保存後の変更を制御してください。復元試験では、保存済みの設定や変更前のレポートと比較してください。

`Back Up All` の完了後には、成功した件数と失敗した GPO の一覧が表示される [[2]](#ch43-ref-2) ので、その件数を全 GPO 数と比べてください。一部の GPO で読み取り権限の不足、GPT への到達失敗、バックアップ領域の不足が起きた場合は、ドメイン全体が保護されたとは言えません。さらに、独立したバックアップセットと、SOM 情報・WMI フィルター・Central Store の保護をそろえて、回復の要件を満たすか確認してください。

さらに詳しく：[3.1.3 SYSVOL とファイルシステム](#ch43-management-paths-d969b61)、[3.5 設定値・既定値・上限の一覧](#ch43-settings-limits)

実機で確かめる：[4.4 バックアップの識別子と保存範囲を確認する](#ch43-observe-backup-scope)、[4.4.2 Backup-GPO -All による全 GPO 一括バックアップと一時フォルダー削除を確認する](#ch43-observe-backup-all-gpo)

<a id="ch43-restore-import-copy" name="ch43-restore-import-copy"></a>

### 2.6 Restore、Import、Copy

バックアップや稼働中の GPO から設定を戻したり移したりする操作は 3つあります。Restore はバックアップを元の GPO へ戻し、Import は既存の別の GPO へ設定を取り込み、Copy は稼働中の GPO から新しい GPO を作ります。3つは、GPO の識別子、DACL、リンクのどれを保つかが違います。バックアップを含めた 4つの操作の流れと結果の違いは、[図43-8](#figure-43-gpmc-02)のとおりです。

<a id="figure-43-gpmc-02" name="figure-43-gpmc-02"></a>

![図43-8 Backup、Restore、Import、Copy の流れと結果](../images/43-gpmc-02.png)

**図43-8**　Backup、Restore、Import、Copy の流れと結果

[図43-8](#figure-43-gpmc-02)のとおり、4つの操作は稼働中の GPO を起点としつつ、引き継ぐ要素がそれぞれ異なります。Backup は対象の GPO からバックアップを作る操作です。Restore はバックアップを元の GPO へ戻し、同じ GPO ID のまま設定と DACL を過去の状態へ巻き戻します。これに対して Import は既存の宛先 GPO の設定だけを置き換えるため、GPO ID・DACL・リンクは宛先側のまま残ります。Copy はバックアップを介さず、稼働中の GPO から新しい GPO ID の未リンク GPO を新たに作成する操作です。なお、いずれの操作でもリンクや外部資産は別途管理する必要があります。

<a id="ch43-restore-import-copy-4d89546" name="ch43-restore-import-copy-4d89546"></a>

#### 2.6.1 Restore: 元の GPO を同じドメインへ戻す

Restore はバックアップをバックアップ元のドメインにある元の GPO へ書き戻す操作であり、別ドメインへの転送には使えません。元の GPO 識別子（GPO ID）をそのまま維持するため、稼働中の既存 GPO を過去の状態へ切り戻す用途にも、誤って削除した GPO を同じ GPO ID で再作成する用途にも使えます。ただし、対象 GPO がすでに存在しているか削除済みかによって、SOM 側のリンクの残り方や復元後のバージョン番号の扱いが異なるため、周囲のオブジェクトの状態とあわせて確認してください。[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)

<a id="ch43-restore-import-copy-b283759" name="ch43-restore-import-copy-b283759"></a>

#### 2.6.2 同一性を維持する操作

既存の GPO を Restore で復元すると、現在の設定がバックアップ時点の内容で置き換わるだけでなく、GPO の DACL（Security Filtering と委任を含む）および WMI フィルターへの関連付けもまとめてバックアップ時点の状態へ戻ります。[[2]](#ch43-ref-2) この GPO を複数の OU へリンクして共有しているなら、そのリンク先すべての将来の適用と管理権限に影響が及びます。見かけは設定の切り戻しであっても、後から追加した読み取り権限（MS16-072向けのコンピューター Read など）や委任を過去の状態へ巻き戻す副作用がある点に注意してください。

<a id="ch43-restore-import-copy-59c7422" name="ch43-restore-import-copy-59c7422"></a>

#### 2.6.3 リンクと外部依存

GPMC の削除と `Remove-GPO` は、既定でこのドメインのリンクも削除する [[1]](#ch43-ref-1)[[12]](#ch43-ref-12) ので、削除した GPO を復元するときは、ふつうリンクがない状態から始まります。既存の GPO を復元した場合は、SOM のリンクがそのまま使われます。しかし、削除のときにリンクも消えているなら、GPO だけ復元してもリンクは自動的に戻りません（[画面43-19a](#ch43-screen-verify-37-05-a)〜[画面43-19d](#ch43-screen-verify-37-05-d)）。そのため、どの OU にどの順序でリンクし、どのリンクが Enforced で、どの OU が Block Inheritance を持っていたかを、別に保持しておきます。[[8]](#ch43-ref-8)

削除から復元までの間に GPO の実体と OU のリンクがどう変化するかを[図43-9](#figure-43-gpmc-11)に示します。

<a id="figure-43-gpmc-11" name="figure-43-gpmc-11"></a>

![図43-9 GPO を削除して Restore してもリンクは戻らない](../images/43-gpmc-11.png)

**図43-9**　GPO を削除して Restore してもリンクは戻らない

[図43-9](#figure-43-gpmc-11)が表すように、運用中には GPO の実体と OU のリンクがそろっていますが、GPO を削除すると同じドメイン内のリンクも一緒に消えます。その後に Restore を実行しても復元されるのは GPO の実体・設定・DACL だけで、リンクは自動的には戻りません。したがって、事前に記録しておいた OU と順序に従ってリンクを作り直し、Enforced や Block Inheritance も設定し直す必要があります。なお、GPO を削除せずに既存の GPO へ上書き Restore した場合は、SOM 側のリンクがそのまま維持されます。

WMI フィルター関連付けを復元しても本体が存在しなければ同じ条件になりません。Windows Server 2025 の DC で、WMI フィルターを関連付けた GPO を `Backup-GPO` でバックアップし、フィルター本体（`msWMI-Som` オブジェクト）を削除して GPO の関連付けも外してから `Restore-GPO` で復元すると、復元はエラーなく終わりました。バックアップの `Backup.xml` にはフィルター名が残っていましたが、復元後の GPC の `gPCWQLFilter` は空で、`Get-GPO` の `WmiFilter` も空でした。この手順では、本体のないフィルターへの関連付けは復元されませんでした。外部スクリプト、インストール元、証明書や外部ポリシーオブジェクトも同様です。GPO 本体の復元が成功しても、依存する資産まで利用できるとは限りません。

実機で確かめる：[4.5.1 GPO の作成・リンクとバックアップ](#ch43-screen-verify-37-05-a-section)、[4.5.2 Restore-GPO で設定値が復元され OU へのリンクが維持されることを確認する](#ch43-observe-restore-gpo-keeps-link)

<a id="ch43-restore-import-copy-7ca748a" name="ch43-restore-import-copy-7ca748a"></a>

#### 2.6.4 バージョンと対象端末

復元後のバージョン番号は、対象 GPO が既存か削除済みかによって扱いが異なります。既存の GPO へ復元する場合はクライアントの再処理を促すようにバージョン番号が更新されるのに対し、削除済み GPO を復元する場合はバックアップ時点のバージョン番号が使われます。[[8]](#ch43-ref-8) Windows Server 2025 の DC で、既存の GPO（ユーザー側のバージョン番号 0、コンピューター側 5）をバックアップし、何も変えずに `Restore-GPO` で復元すると、GPC の `versionNumber` と `GPT.ini` の `Version` はどちらも 5 から 65542（ユーザー側 1、コンピューター側 6）になりました。設定を持たないユーザー側のバージョン番号も 1 上がります。 [画面43-19c](#ch43-screen-verify-37-05-c)でも、削除した GPO を復元した後のバージョン番号はバックアップのときの値でした。運用では、GPMC の出力と AD・SYSVOL の両方でバージョン番号を確かめてください。バージョンを手作業で過去の値へ戻しても、復元と同じ状態にはなりません。

端末が削除をすでに認識したか、まだ古い適用履歴を持っているかによって、復元したときの拡張の反応は変わり得ます。たとえば、ソフトウェアインストールの範囲外時アンインストール、スクリプトによる外部の変更、セキュリティ設定の永続性が関わります。GPO の同一性を維持する Restore でも、アプリケーションの既存状態まで同一に戻るとは限らないので、これらを復元の前に考慮してください。

<a id="ch43-restore-import-copy-ab5e624" name="ch43-restore-import-copy-ab5e624"></a>

#### 2.6.5 実行前後に確認すること

実行の前に、次の項目を確認してください。

- バックアップ元のドメイン、GPO ID、Backup ID：意図した版を戻すため
- 採用する理由と現在の状態の保護：戻した後でやり直せるようにするため
- リンクの一覧と委任：復元では戻らない、あるいは過去の状態に戻ってしまうため（この節の「リンクと外部依存」「同一性を維持する操作」）
- WMI フィルターの本体と外部の共有：GPO の外にあり、バックアップに含まれないため

実行の後には、GPC と GPT、バージョン、Settings、Delegation、各リンク先への影響を検査してください。さらに複製を確認し、代表端末の Results と機能の状態を調べてください。

Restore は変更操作であり、実行対象を誤ると広範囲に設定を戻す影響が及びます。実際の実行は、対象環境での計画と承認を経てから行います。Restore と Import は、SYSVOL の GPO のファイルを置き換えるために排他で開くので、端末がポリシーを更新中などでファイルが開かれていると、`The process cannot access the file because it is being used by another process.` で失敗します。利用の少ない DC を `Change Domain Controller` や `-Server` で指定すると避けられます。[[11]](#ch43-ref-11) 復元計画には、管理経路が失われた場合の別の回復アクセスも必要です。復元した設定で管理者自身が締め出されると、GPMC からは戻せないからです。

Import、Copy、移行テーブル（Migration Table）でも、バックアップの中身と、GPO の実体・リンク・DACL が別のものである点は同じです（[2.5節](#ch43-backup-scope)、[2.6.1節](#ch43-restore-import-copy-4d89546)）。

<a id="ch43-restore-import-copy-e68cdf4" name="ch43-restore-import-copy-e68cdf4"></a>

#### 2.6.6 Import: 既存の宛先へ設定を移す

Import はファイルシステムにある GPO バックアップを入力とし、既存の宛先 GPO の設定を置き換えます。バックアップの設定だけを移し、宛先のセキュリティフィルターとリンクは変えません。[[2]](#ch43-ref-2) 宛先 GPO の識別子は保持され、宛先の DACL、リンク、Security Filtering、WMI フィルターの関連付けは、設定の取り込みでは置き換わりません（WMI フィルターの関連付けが残ることは[画面43-21a](#ch43-screen-verify-37-06-a)〜[画面43-21d](#ch43-screen-verify-37-06-d)で確認します）。GPMC の `Import Settings` は既存の GPO に対する操作で、PowerShell の `Import-GPO` は `-CreateIfNeeded` を付けると、宛先がなければ新しく作ります。[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)[[16]](#ch43-ref-16)

したがって Import は「2つの GPO の設定を追加的にマージする」操作ではありません。置き換えなので、宛先にあってバックアップ元の GPO にない設定は消えます（[画面43-21c](#ch43-screen-verify-37-06-c)）。宛先にあった設定を維持したまま一部の項目だけを足すと期待すると、設定が失われます。そのため、宛先を先にバックアップし、未リンクの検証用 GPO で差分を確認してから使います。

バックアップを取得した後は、Import のときにバックアップ元のドメインへ接続する必要がありません。そのため、信頼のないテスト環境と本番環境の間でも設定を移せます。ただし、宛先ドメインで GPO を編集する許可と、バックアップを読み取る許可、参照する資産の準備は必要です。信頼関係がなくても、宛先ドメインでの権限のない書き込みは許されません。[[2]](#ch43-ref-2)

宛先のセキュリティフィルターがそのまま残るため、バックアップ元の GPO では限定して適用していた設定が、宛先では広い対象に適用される可能性があります。逆に、バックアップ元の GPO では全ユーザー向けでも、宛先ではコンピューターの Read 不足で GPO の取得に失敗する場合があります。設定の内容だけでなく、宛先の適用範囲を必ず評価してください。[[5]](#ch43-ref-5)

WMI フィルターの関連付けも宛先のものが残るため、バックアップ元の GPO の OS 条件は、宛先へ自動では移りません。OS 固有の設定を取り込んだ後に、宛先に別の WMI 条件が残っていれば、どの対象に適用されるかが移行元とは異なります。そのため、設定を移す作業と、適用範囲を移す作業は、2つの作業として別に管理してください。

実機で確かめる：[4.5.3 Import 前の宛先 GPO の設定・許可・Id](#ch43-screen-verify-37-06-a-section)

<a id="ch43-observe-import-gpo-mte-params" name="ch43-observe-import-gpo-mte-params"></a>

#### 2.6.7 Import-GPO の MigrationTable・BackupId・TargetName パラメーター定義の表示

`Import-GPO` コマンドレットには、バックアップ選択・宛先指定・移行テーブル適用を制御する主要パラメーターが用意されています（ID の扱いは[2.5.1節](#ch43-backup-scope-50d78a1)、移行テーブルの変換時点は[2.7.2節](#ch43-migration-table-f274d95)）。

```powershell
(Get-Command Import-GPO).Parameters.Keys |
    Where-Object { $_ -in 'BackupId','BackupGpoName','TargetName','Path','MigrationTable','CreateIfNeeded' } |
    Sort-Object
```

<a id="ch43-screen-verify-37-19" name="ch43-screen-verify-37-19"></a>

![画面43-8 Import-GPO コマンドレットの移行表関連パラメーター一覧](../images/captures/VERIFY-43-19.png)

**画面43-8**　Import-GPO コマンドレットの移行表関連パラメーター一覧

[画面43-8](#ch43-screen-verify-37-19)の6つのパラメーターは、Import 操作の設計判断にそのまま対応しています。元の版を選ぶには最新の回を使う `BackupGpoName` ではなく一意な `BackupId` を指定し、ドメイン間の SID・UNC 変換には `MigrationTable` に `.migtable` のパスを渡します。また、GPMC の GUI（`Import Settings`）は既存の宛先 GPO が必須ですが、PowerShell では `CreateIfNeeded` を指定することで未リンクの宛先 GPO が存在しない場合に新規作成と取り込みを 1回で行えます。[[16]](#ch43-ref-16)

<a id="ch43-restore-import-copy-225faa2" name="ch43-restore-import-copy-225faa2"></a>

#### 2.6.8 Copy: 稼働中の GPO から新しい GPO を作る

Copy は、稼働中のコピー元 GPO から、新しい GPO 識別子を持つ未リンクの GPO を宛先に作ります。宛先は、コピー元のドメインとの間に信頼関係があり、GPO を作成できるドメインでなければならず、そのための認証と許可が必要です。バックアップを介する Import と違い、Copy では常に新しい GPO ができます。[[2]](#ch43-ref-2)

Copy では、新しい GPO の既定の DACL を使うか、コピー元の DACL を引き継ぐかを選びます。同じドメイン内では `Use the default permissions for new GPOs` か `Preserve the existing permissions` を選び、ほかのドメインとの間ではウィザードで選びます。[[2]](#ch43-ref-2) コピー元の DACL を引き継ぐ指定は、`Copy-GPO` では `-CopyAcl`、COM の `IGPMGPO::CopyTo` では `GPM_PROCESS_SECURITY` フラグです。[[22]](#ch43-ref-22)[[23]](#ch43-ref-23) DACL もコピーすると、新しい GPO がコピー元と同じセキュリティフィルターと委任を持ちます（[画面43-22c](#ch43-screen-verify-37-07-c)）。ただし、コピー元の過剰な権限まで持ち込むおそれがあります。別ドメインのセキュリティ識別子（SID）は、同じ表示名のグループと同一とは限らないので、必要に応じて Migration Table を用います。

同じドメイン内のコピーでは、[画面43-22d](#ch43-screen-verify-37-07-d)のように WMI フィルターの関連付けも残ります。一方、別ドメインへのコピーでは、WMI フィルターの本体は移りません。WMI フィルターは同じドメインの GPO にしか関連付けられない [[8]](#ch43-ref-8) ので、宛先で本体を作って関連付け直す必要があります。

新しい GPO は未リンクなので、コピー直後に全端末へ自動適用されるものではありません。このため、未リンクのコピーは本番に影響せず、検証に使えます。一方、本番にリンクした後は、新しい識別子の GPO として端末が認識するので、元の GPO との同一性を維持する Restore とは挙動が異なります。

ソフトウェアインストール、[フォルダーリダイレクト](../GLOSSARY.md#term-folder-redirection)、スクリプトなどは新しい識別子や参照先の違いに反応する可能性があります。「同じ Settings レポート」だけで同じ実機状態になるとは限りません。コピーした GPO とコピー元の GPO を同時にリンクすると、重複した処理が起こる場合もあります。

実機で確かめる：[4.5.4 Copy-GPO の出力（コピー元とコピー先の Id）](#ch43-screen-verify-37-07-a-section)

<a id="ch43-restore-import-copy-d4a8048" name="ch43-restore-import-copy-d4a8048"></a>

#### 2.6.9 4つの操作の比較と承認

Backup、Restore、Import、Copy は似た操作に見えますが、識別子・設定・DACL・SOM リンクのどれを保持し、どれを変えるかがそれぞれ異なります。

| 操作 | 識別子 | 設定 | DACL | SOM リンク |
|---|---|---|---|---|
| Backup | 元の GPO ID と Backup ID を記録 | 保存 | 保存 | 本体外なので別保護 |
| Restore | 元のドメイン・元の GPO ID | 元の GPO へ復帰 | 復元対象 | 現在リンクを利用、削除済みは別回復 |
| Import | 既存宛先 ID を維持 | 宛先を置換 | 宛先を維持 | 宛先を維持 |
| Copy | 新しい宛先 ID | 新 GPO へ転送 | 既定か保持・移行を選ぶ | 新 GPO は未リンク |

承認で確認する点は、操作ごとに違います。Import を承認するときは、設定内容を取り込むことに加えて、現在の宛先の DACL とリンクにその設定を許すかも確認してください。Restore では、委任が過去のものへ戻る影響を、Copy では、新しい識別子の GPO とコピー元の GPO が並行して適用される影響を確認してください。[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)

バックアップの正常性、参照先の存在、Migration Table の構文、GPO の取り込み成功、リンクの承認、端末の実績は別の検査です。どれか1つが成功しても、残りの承認や検証を省略できるわけではありません。

さらに詳しく：[3.2 API と自動化の範囲](#ch43-management-api)、[3.4 Windows Server 2025 での運用設計](#ch43-deployment-design)

実機で確かめる：[4.5 Restore、Import、Copy 後の識別子・権限・リンクを確認する](#ch43-observe-restore-import-copy)

<a id="ch43-migration-table" name="ch43-migration-table"></a>

### 2.7 Migration Table の役割

Import と Copy では、設定の中の SID や UNC パスが、移す先のドメインでは意味を持たないことがあります。Migration Table は、それらを移す先の値へ書き換えるための対応表です。

<a id="ch43-migration-table-d1a1340" name="ch43-migration-table-d1a1340"></a>

#### 2.7.1 SID と UNC をそのまま移せない理由

ポリシーにはユーザー、グループ、コンピューター、共有先の参照が含まれ得ます。`TEST\ServerOperators` と `PROD\ServerOperators` は同じ末尾名でも別の[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)です。移行元の SID を残すと宛先で解決できない、あるいは信頼を通して移行元のグループへ依存し続ける場合があります。

UNC パスも同様です。テスト環境の共有名を残すと、本番端末がテストサーバーへ接続する、アクセス拒否される、誤ったパッケージやスクリプトを利用するおそれがあります。設定をコピーできたことは、その参照先が本番に適切なことを保証しません。

<a id="ch43-migration-table-f274d95" name="ch43-migration-table-f274d95"></a>

#### 2.7.2 書式と変換時点

Migration Table は `.migtable` 拡張子を持つ XML であり、Source Type、Source Reference、Destination Reference などの対応を保持します。GPMC の Migration Table Editor（MTE）で作成・検査できます。MTE の列は `Source Name`、`Source Type`、`Destination Name` と表示されます（[画面43-23a](#ch43-screen-verify-37-08-a)）。Copy または Import の際、対応する参照を宛先設定へ書き込むときに変換します。実行中の端末が毎回 Migration Table を読み、参照を動的に変換する仕組みではありません。[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)

移行元の参照先が Migration Table を通じて宛先の値へ書き換わる流れを[図43-10](#figure-43-gpmc-08)に示します。

<a id="figure-43-gpmc-08" name="figure-43-gpmc-08"></a>

![図43-10 Migration Table が参照を書き換える流れ](../images/43-gpmc-08.png)

**図43-10**　Migration Table が参照を書き換える流れ

[図43-10](#figure-43-gpmc-08)のとおり、移行元の GPO に含まれる `TEST\ServerOperators` の SID やテスト環境の共有 UNC が、Migration Table の対応行と照合されて `PROD\ServerOperators` や本番の共有名へ書き換えられたうえで宛先の GPO へ書き込まれます。この変換が働くのは Import や Copy による書き込みの時点だけであり、端末がポリシー適用時に Migration Table を参照することはありません。また、スクリプト本文中の共有名、管理用テンプレートの自由文字列値、アプリ独自 XML 内の参照は自動変換されるとは限らないため、別途点検が必要です。

型にはユーザー、コンピューター、各スコープのグループ、UNC、自由形式の SID などがあります。型の名前は、MTE では `Free Text or SID`、`Domain Global Group` など、XML では `Unknown`、`GlobalGroup` などで表示されます（[画面43-23a](#ch43-screen-verify-37-08-a)、[画面43-23c](#ch43-screen-verify-37-08-c)）。型と宛先の実体が適合しているかを確認してください。型を見ずに名前だけで置き換えると、同じ名前の別の型、ドメインローカルグループの利用範囲、組込み SID などを区別できず、別のプリンシパルを指してしまうことがあります。

宛先の指定にはそのまま保持、明示値、相対名に基づく解決、適用可能な型の除去などがあります。UNC にユーザー・グループ用の相対名や除去規則を無条件に当てはめません。具体的な型制約は MTE の画面と GPMC のドキュメントで確認してください。

<a id="ch43-migration-table-42f18b6" name="ch43-migration-table-42f18b6"></a>

#### 2.7.3 変換できる場所

プリンシパル参照の変換対象には、ユーザー権利の割り当て、Restricted Groups、System Services、File System、Registry のセキュリティ設定、Advanced Folder Redirection が含まれます。許可を保持する Copy での GPO DACL やソフトウェアインストールオブジェクトの DACL も対象です。UNC ではフォルダーリダイレクト、ソフトウェア配布元、GPO 外スクリプトへの参照などが対象になり得ます。[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)

これは任意のファイルやスクリプト本文を解析する機能ではありません。管理用テンプレートの文字列値に書いたドメイン名や SID、PowerShell コード内部の共有名、アプリケーション独自 XML の参照は自動変換の対象外であり、Administrative Templates のプリンシパル参照も Migration Table では移行できません。[[8]](#ch43-ref-8) スクリプト本文の検査は別工程にします。

GPT 内部のスクリプトファイルは GPO と一緒にコピーできますが、そのスクリプトが内部で呼ぶ別の共有のファイルや設定は外部依存です。Migration Table でスクリプトのパスを変換したことは、コードの依存がすべて本番環境向けに直った証拠ではありません。

<a id="ch43-migration-table-5d13bfd" name="ch43-migration-table-5d13bfd"></a>

#### 2.7.4 不完全なマッピング

マッピングにない参照をそのまま保持する方式と、対象の参照すべてのマッピングを要求する方式では、失敗する条件が違います。後者は未記載の参照を検出できますが、GPMC が解釈できないスクリプト本文などは、そもそも検査の対象外です。したがって、完全なマッピングという表示が出ても、外部依存まで完全に移ったことは保証されません。[[8]](#ch43-ref-8) COM の `IGPMGPO::Import` と `IGPMGPO::CopyTo` では、既定（フラグ `0`）が前者の方式で、テーブルにない参照を含む設定をそのまま残します。後者の方式は `GPM_MIGRATIONTABLE_ONLY` フラグで指定し、テーブルでマップできない設定が 1つでもあると操作が失敗します。[[23]](#ch43-ref-23)[[24]](#ch43-ref-24) `Import-GPO` と `Copy-GPO` には `-MigrationTable` はありますが、テーブルのすべての参照のマッピングを要求する方式を選ぶパラメーターはありません。[[16]](#ch43-ref-16)[[22]](#ch43-ref-22)

MTE の Populate from GPO または Backup は、既知の参照を抽出する補助です。抽出した直後は `<Same As Source>` になる項目を確認して、宛先の値を決めてください。相対名で解決した宛先が、管理者の意図した組織のグループかどうかは、人間の目で確認してください。同じ名前のグループでも権限やメンバーが異なる場合があり、その場合は構文検査に成功しても、セキュリティ上は誤った移行になるからです。

実機で確かめる：[4.6.1 Populate from Backup で抽出した直後の移行テーブル](#ch43-screen-verify-37-08-a-section)

<a id="ch43-migration-table-f9fc8fd" name="ch43-migration-table-f9fc8fd"></a>

#### 2.7.5 検証の3つの段階

検証は3つの段階に分けてください。第一は、テーブルの構文と型の検査です。第二は、宛先のプリンシパルや UNC の存在とアクセスの確認で、移行テーブルを使う前に宛先の参照が存在することを確かめます。[[2]](#ch43-ref-2) 第三は、取り込み後の GPO と実機の動作の確認です。各段階は異なる種類の失敗を見つけるため、3つすべてを順に確認してください。たとえば、宛先の共有が管理者から読めても対象のコンピューターやユーザーから読めるとは限らず、ユーザー権利の SID が解決されてもそのメンバーシップが意図した範囲であるかは別に確認が必要です。

取り込み後は、Settings と Delegation を移行元の GPO や承認済みの差分と照合して GPO レポートを保存し、まず試験 OU で適用結果を確認してください。本番 OU へリンクする段階では、リンク順序・Enforced・フィルター・ループバックまで含めて再度検証してください。Migration Table は移送の補助であり、展開承認の代わりではありません。

さらに詳しく：[3.2 API と自動化の範囲](#ch43-management-api)、[3.5 設定値・既定値・上限の一覧](#ch43-settings-limits)

実機で確かめる：[4.6 移行テーブルで変換された参照を確認する](#ch43-observe-migration-table)

<a id="ch43-results-modeling" name="ch43-results-modeling"></a>

### 2.8 Results と Modeling の使い分け

Modeling と Results の処理場所と得られる結果の違いを[図43-11](#figure-43-gpmc-12)で比較します。

<a id="figure-43-gpmc-12" name="figure-43-gpmc-12"></a>

![図43-11 Modeling と Results の処理場所と得られるもの](../images/43-gpmc-12.png)

**図43-11**　Modeling と Results の処理場所と得られるもの

[図43-11](#figure-43-gpmc-12)のとおり、Modeling は管理者が指定した仮定の条件を DC のサービスへ送り、適用候補と競合の予測を受け取る操作です。一方、Results は対象端末に記録された RSoP のデータを読み取り、実際に適用・拒否された GPO や競合の勝者を確認します。どちらも WMI／RPC で取得する読み取り操作であり、端末の設定は変更しません。Results（Logging モード、[第45章 2.3節](45-rsop.md#ch45-rsop-logging)）と Modeling（Planning モード、[第45章 2.4節](45-rsop.md#ch45-rsop-modeling)）は、取得対象と計算場所が異なります。

Modeling は仮定の条件から候補と競合を計算しますが、Local GPO を評価せず、対象端末の通信障害、CSE の実際の失敗、アプリケーションの既存状態を反映しません。[[3]](#ch43-ref-3) Results で選べるユーザーは、そのコンピューターにログオンしたことのあるユーザーに限られます。[[3]](#ch43-ref-3) RSoP MMC は Vista SP1 以降すべての設定を表示するわけではないため、Advanced View に表示されない項目があっても、適用されていないとは限りません。[[10]](#ch43-ref-10)

GPMC は、OU の右クリックの `Group Policy Update` で、配下のコンピューターに `gpupdate /force` のスケジュールタスクを作成して最大10分のランダム遅延付きで更新を要求できます。[[4]](#ch43-ref-4)[[19]](#ch43-ref-19) これは Results とは別の変更操作です。PowerShell では、`Invoke-GPUpdate` が同様に更新タスクを予約し、`-RandomDelayInMinutes` で遅延分数を指定できます（`0` を指定すると即時実行）。対象では、Remote Scheduled Tasks Management（RPC、RPC-EPMAP）と WMI（WMI-In）の受信の許可が必要です。[[15]](#ch43-ref-15)[[19]](#ch43-ref-19) そのため、更新の要求が成功したことは、更新が完了したことを意味しません。リモート更新に成功したことと、Results で現在の設定が確認できたことを分けて記録してください。同期フォアグラウンドや再起動を要する設定は、更新を要求しただけでは完了しません。[[4]](#ch43-ref-4)

<a id="ch43-observe-results-modeling" name="ch43-observe-results-modeling"></a>

<a id="ch43-observe-rsop-gpo-version-filter" name="ch43-observe-rsop-gpo-version-filter"></a>

#### 2.8.1 RSOP_GPO の version と filterId（WMI フィルター関連付け）の表示

GPMC の Results が遠隔取得する実績データは、対象端末の WMI `root\rsop\computer` 名前空間にある `RSOP_GPO` クラスなどに記録されています（取得経路は[3.1.4節](#ch43-management-paths-f398d02)）。

```powershell
Get-CimInstance -Namespace root\rsop\computer -ClassName RSOP_GPO -ErrorAction SilentlyContinue |
    Select-Object -First 8 name,version,filterId |
    Format-Table -AutoSize
```

<a id="ch43-screen-verify-37-16" name="ch43-screen-verify-37-16"></a>

![画面43-9 root\rsop\computer\RSOP_GPO の name・version・filterId 一覧](../images/captures/VERIFY-43-16.png)

**画面43-9**　root\rsop\computer\RSOP_GPO の name・version・filterId 一覧

[画面43-9](#ch43-screen-verify-37-16)では、端末側の RSoP ログ基盤（GPMC の Results が遠隔取得するデータ源）に記録された `Local Group Policy`（`version : 0`）や各ドメイン GPO の合成バージョン番号が並んでいます。これら 8件はコンピューター側に WMI フィルターが関連付けられていないため `filterId` 列は空欄であり、WMI フィルター付きの GPO が評価された場合はここに `msWMI-Som` への参照 ID が記録されます。

GPO に WMI フィルター（例：`ProductType = 1` のクライアント OS 限定フィルター）を関連付けたときの一致／不一致による動作差は、次のとおりです。

| WMI フィルターの状態・評価結果 | `RSOP_GPO` の `filterId` / `filterAllowed` | 端末での `gpresult` と適用結果 |
| --- | --- | --- |
| フィルター未関連付け（既定） | `filterId` は空欄、`filterAllowed : True` | 条件判定なしで適用対象に入る |
| 関連付けあり・クエリ一致（例：クライアント OS） | `filterId` に `msWMI-Som` 参照、`filterAllowed : True` | `Applied Group Policy Objects` に入り設定が**適用される** |
| 関連付けあり・クエリ不一致（例：サーバー OS） | `filterId` に `msWMI-Som` 参照、`filterAllowed : False` | `Filtering: Denied (WMI Filter)` として**適用から除外される** |

試験用の GPO の `Scope` タブから WMI フィルターを関連付け、`gpupdate /force` 後に `RSOP_GPO` と `gpresult /r` を比べると一致・不一致の切り替えを確かめられます。確認後は `WMI Filtering` を `<None>` に戻してください。

<a id="ch43-observe-gpresultantset-params" name="ch43-observe-gpresultantset-params"></a>

#### 2.8.2 Get-GPResultantSetOfPolicy の主要パラメーター定義の表示

PowerShell から RSoP の実績レポート（Results）を取得する `Get-GPResultantSetOfPolicy` は、対象端末と対象ユーザーを指定する専用パラメーターを備えています（自動化の範囲は[3.2節](#ch43-management-api)）。

```powershell
(Get-Command Get-GPResultantSetOfPolicy).Parameters.Keys | Sort-Object | Select-Object -First 14
```

<a id="ch43-screen-verify-37-23" name="ch43-screen-verify-37-23"></a>

![画面43-10 Get-GPResultantSetOfPolicy コマンドレットのパラメーター一覧](../images/captures/VERIFY-43-23.png)

**画面43-10**　Get-GPResultantSetOfPolicy コマンドレットのパラメーター一覧

[画面43-10](#ch43-screen-verify-37-23)には、対象端末を指定する `Computer`、対象利用者を指定する `User`、出力形式（Html または Xml）を指定する `ReportType`、出力先ファイルパスを指定する `Path` が含まれています。OU 移動やグループ変更を仮定する Modeling 用のパラメーターは存在せず、このコマンドレットは対象端末の WMI RSoP ログ（Logging モードの実績）をファイルへ出力する専用であることがわかります。

さらに詳しく：[3.1.4 Results と Modeling の別経路](#ch43-management-paths-f398d02)、[3.3 管理用テンプレートとレポートの表示](#ch43-template-reporting)

<a id="ch43-observations" name="ch43-observations"></a>

### 2.9 状態の確認に使う値とコマンド

GPMC で管理する GPO・リンク・バックアップ・復元後の状態を確認する際は、対象の層に応じて次の値とコマンドを使い分けてください。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| ユーザー側とコンピューター側のバージョン | 参照している GPO の AD 側・SYSVOL 側それぞれのバージョン番号を確認できます。 | GPMC の `Details` タブ、`Get-GPO`、`Get-GPOReport -ReportType Xml` | [2.2.2節](#ch43-console-tree-a5dabca)、[3.2.2節](#ch43-observe-gpo-xml-report-versions)、[4.2節](#ch43-observe-console-tree) |
| Precedence | 対象 OU に届くリンクの優先順です。個々の利用者や端末についてのフィルター評価結果ではありません。 | GPMC の `Group Policy Inheritance` タブ、`Get-GPInheritance` | [2.2.4節](#ch43-console-tree-a27e643)、[4.2.2節](#ch43-screen-verify-37-02-a-section) |
| バックアップの一覧と最新の版 | 同じ GPO に複数のバックアップがあることと、どれが最新かを確かめられます。 | `Manage Backups`（[画面43-17c](#ch43-screen-verify-37-04-c)、[画面43-17d](#ch43-screen-verify-37-04-d)）、`Backup-GPO` の `Id` | [2.5.1節](#ch43-backup-scope-50d78a1)、[4.4.1節](#ch43-screen-verify-37-04-a-section) |
| GPO 復元後の OU のリンク | GPO 本体の復元とは別に、OU にリンクがあるかを確認できます。 | `Linked Group Policy Objects` タブ（[画面43-19d](#ch43-screen-verify-37-05-d)） | [2.6.1節](#ch43-restore-import-copy-4d89546)、[4.5節](#ch43-observe-restore-import-copy) |

<a id="ch43-details" name="ch43-details"></a>

## 3. 詳細：GPMC の通信経路・自動化・レポート表示と既定値

<a id="ch43-management-paths" name="ch43-management-paths"></a>

### 3.1 GPMC の構成と通信の経路

前提：[2.1 管理コンソールと配信基盤の違い](#ch43-console-client)、[2.2 コンソールのオブジェクトモデル](#ch43-console-tree)

GPMC の1つの画面の裏では、MMC の画面、管理 API、AD DS、SYSVOL、対象端末への接続が別々に動きます。ある画面だけが失敗したときは、その操作が使う経路を調べると、原因を絞れます。経路の全体像は、[図43-1](#figure-43-gpmc-01)のとおりです。

<a id="ch43-management-paths-de1a8e5" name="ch43-management-paths-de1a8e5"></a>

#### 3.1.1 MMC UI と管理 API

GPMC は MMC のユーザーインターフェイスと、プログラムから呼び出す管理インターフェイスで構成されます。UI はドメイン、GPO、SOM、バックアップ、RSoP などのオブジェクトを表示し、対応する管理操作を呼び出します。SOM はリンク先として扱うサイト・ドメイン・OU などの管理範囲であり、GPO の格納場所ではありません。[[1]](#ch43-ref-1)[[8]](#ch43-ref-8)

GPMC の Component Object Model（COM）インターフェイスは、GPO やリンクの管理・検索・レポートなど、GPMC の操作をすべて行えますが、GPO の個々の設定は編集できません。[[1]](#ch43-ref-1) 個々の設定は、拡張ごとに固有の保存形式で保存されており、その形式を知っている編集拡張が処理するからです（[第44章 2.2節](44-gpo-editor.md#ch44-editor-client-extensions)）。GroupPolicy PowerShell モジュールの `Set-GPRegistryValue` や `Set-GPPrefRegistryValue` はレジストリ系の設定を書き込むコマンドで、ほかの拡張の設定は扱いません。[[9]](#ch43-ref-9) したがって、COM API とこれらのコマンドで自動化できるのは、GPO とリンクの管理、レポート、レジストリ系の設定までです。

<a id="ch43-management-paths-f829f90" name="ch43-management-paths-f829f90"></a>

#### 3.1.2 AD DS 側の読み書き

GPMC は LDAP などを使い、ドメイン、OU、GPC、リンク、WMI フィルター、ACL を扱います。GPO を作成すると、ドメインの System\Policies に GPC を作成し、対応する GPT と結び付けます。リンクを作成すると、リンク先の gPLink などの属性を変更します。リンクを削除するだけなら、GPO そのものを削除する必要はありません。[[1]](#ch43-ref-1)

リンクの削除と GPO の削除では、影響する範囲と回復の方法が違います。GPO を削除すると GPC と GPT が消えるので、バックアップからの復元（[2.6.1節](#ch43-restore-import-copy-4d89546)）が必要になります。リンクを外しただけなら、変わったのは gPLink だけなので、リンクし直せば足ります（リンクは GPO のバックアップに含まれません。[2.5.4節](#ch43-backup-scope-621622d)）。端末は gPLink から処理する GPO の一覧を作る（[第42章 3.1.4節](42-core-group-policy.md#ch42-gpc-links-2f638bb)）ため、GPO の設定ファイルが正常でも、gPLink に目的の参照がなければ、その GPO は処理されません。この違いは、権限を委任する範囲と、障害時の回復の手順を分けて考える根拠になります。

<a id="ch43-management-paths-d969b61" name="ch43-management-paths-d969b61"></a>

#### 3.1.3 SYSVOL とファイルシステム

GPT へのアクセスは SMB を利用します。GPMC によるバックアップは GPC と GPT を論理的に1つの GPO として収集し、管理者が指定したファイルシステムのバックアップ領域へ保存します。ローカルディスクにもネットワーク共有にも保存できますが、その領域自体のアクセス権、暗号化、改ざん防止、保存期間は別途設計してください。[[2]](#ch43-ref-2)

GPMC で GPO の許可を設定すると、AD DS 側と SYSVOL 側の両方に設定され、別々に操作することは推奨されません。[[14]](#ch43-ref-14) 両側の許可は、AD の許可とファイルシステムの許可という別の形で現れます（[画面43-16a](#ch43-screen-verify-37-03-a)〜[画面43-16e](#ch43-screen-verify-37-03-d)）。SYSVOL のフォルダーが継承する設定になったり、手で変更されたりして両側が食い違うことがあります。その状態で GPO を選ぶと、「The permissions for this GPO in the SYSVOL folder are inconsistent with those in Active Directory.」と表示されます。セキュリティを変更する許可があれば、`OK` で SYSVOL 側を AD 側に合わせることが可能です。ただし、AD の List Object はファイルシステムの許可に対応しないため、この表示が続くことがあります。[[13]](#ch43-ref-13) NT File System（NTFS）や Active Directory Service Interfaces（ADSI）Edit で片方だけを変更した後は、`Delegation` の表示だけで両側の[実効アクセス](../GLOSSARY.md#term-effective-access)が正しいとはいえません。

`Delegation` タブの 1行が、AD DS と SYSVOL のそれぞれにどのような[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）として書かれるかを[図43-12](#figure-43-gpmc-10)に示します。

<a id="figure-43-gpmc-10" name="figure-43-gpmc-10"></a>

![図43-12 Delegation の1行が AD と SYSVOL に別の形で書かれる](../images/43-gpmc-10.png)

**図43-12**　Delegation の1行が AD と SYSVOL に別の形で書かれる

[図43-12](#figure-43-gpmc-10)から読み取れるように、GPMC の `Delegation` タブで設定した権限は、AD DS 側の GPC のアクセス制御エントリ（ACE）と SYSVOL 側の GPT の ACE の双方へ書き込まれます。`Read (from Security Filtering)` を持つユーザーには、GPC 側で `ReadProperty` と `GenericExecute` に加えて `Apply-Group-Policy` の拡張権限が付与されますが、`Read` だけの `Domain Computers` には Apply に当たる ACE は付きません。GPT 側の NTFS ACE はどちらも `ReadAndExecute` と `Synchronize` で同じであり、適用対象になるかどうかを分けているのは GPC 側です。両側の許可が食い違った場合は GPMC が警告を表示します（実例は、[4.3.1節](#ch43-screen-verify-37-03-a-section)の[画面43-16a](#ch43-screen-verify-37-03-a)〜[画面43-16e](#ch43-screen-verify-37-03-d)）。

<a id="ch43-management-paths-f398d02" name="ch43-management-paths-f398d02"></a>

#### 3.1.4 Results と Modeling の別経路

Modeling と Results は、通常の GPO 編集とは別の経路を使います。Modeling の計算は DC で動くサービスが行い、Results は対象のコンピューターから RSoP データを取得します。[[3]](#ch43-ref-3) どちらも WMI/RPC/DCOM の通信と権限を必要とします。そのため、GPO を LDAP と SMB で読める管理端末でも、対象のコンピューターへの接続と許可（[2.4.5節](#ch43-management-rights-959d6dc)）がなければ、リモート Results は取得できません。

<a id="ch43-management-api" name="ch43-management-api"></a>

### 3.2 API と自動化の範囲

前提：[2.2 コンソールのオブジェクトモデル](#ch43-console-tree)、[2.6 Restore、Import、Copy](#ch43-restore-import-copy)

GPMC COM オブジェクトモデルには、起点となる IGPM のほか、ドメインを扱う IGPMDomain、GPO を扱う IGPMGPO、SOM を扱う IGPMSOM、リンクを扱う IGPMGPOLink があります。さらに、バックアップ領域とバックアップ、RSoP 用の IGPMRSOP、Migration Table を扱うインターフェイスも備えています。インターフェイスは、操作の対象が GPO、リンク、バックアップのどれかで分かれています。[[8]](#ch43-ref-8)

列挙用コレクション、検索条件、定数、許可情報、状態メッセージ、非同期の進捗・取消に関するインターフェイスもあります。バックアップやレポートなどの長い操作は、開始に成功しても各対象がすべて成功したとは限りません。操作結果と個々の状態メッセージを確認する設計にします。

自動化スクリプトを組む際は、表示名だけで対象を選ばず、ドメインと GPO ID を指定します。全 GPO に対するループ処理では、対象件数・成功件数・失敗理由・使用 DC・実行資格情報・開始と終了の時刻をログに残すようにしてください。途中で失敗した後に同じ `Copy` を無条件で再実行すると、`Copy` は常に新しい GPO を作る [[2]](#ch43-ref-2) ため重複した GPO が増えます。既に成功した対象と失敗した対象を分けて再試行する設計が必要です。

PowerShell の読み取りコマンドは、GPO の属性、権限、継承、レポートの取得に適します。設定の変更や復元を自動化する場合は、宛先を確定し、変更前の GPO バックアップと差分、必要権限、適用範囲、失敗時の対処を用意します。平文パスワードをスクリプトに埋め込まず、現在の認証と権限委任を利用します。[[9]](#ch43-ref-9)

確認に使うコマンドの例を示します。実際の出力は対象ドメインの GPO 数や構成によって変わります。GroupPolicy モジュールと対象 GPO への Read 権限が前提です。

```powershell
Get-GPO -All -Domain 'ad.example.com' -Server 'dc01.ad.example.com'
Get-GPInheritance -Target 'OU=Servers,DC=ad,DC=example,DC=com' -Domain 'ad.example.com'
Get-GPPermission -Name 'Server-Baseline' -Domain 'ad.example.com' -All
Get-GPOReport -Name 'Server-Baseline' -Domain 'ad.example.com' -ReportType Xml
```

`Get-GPOReport` の XML 表示は GPO の内容を確認するだけで、端末へは適用されません。コード例の `ad.example.com` と `Server-Baseline` は説明のための名前なので、実行するときは対象のドメインと GPO の名前に置き換えてください。大量の GPO の情報には、共有パス、SID、構成の詳細が含まれるため、収集結果を一般に公開すると、環境の構成を知られてしまいます。収集結果の公開範囲は限定してください。

<a id="ch43-observe-gpo-backup-restore-import-cmdlets" name="ch43-observe-gpo-backup-restore-import-cmdlets"></a>

#### 3.2.1 GroupPolicy モジュールの Backup・Restore・Import・Copy コマンドレット一覧の表示

`GroupPolicy` モジュールは、GPMC のメニューに対応する GPO ライフサイクル操作用の4つのコマンドレットを提供しています（操作の比較は[2.6.9節](#ch43-restore-import-copy-d4a8048)）。

```powershell
Get-Command *GPO* |
    Where-Object { $_.Name -match 'Backup|Restore|Import|Copy' } |
    Select-Object Name,ModuleName |
    Format-Table -AutoSize
```

<a id="ch43-screen-verify-37-21" name="ch43-screen-verify-37-21"></a>

![画面43-11 Backup-GPO・Restore-GPO・Import-GPO・Copy-GPO コマンドレット一覧](../images/captures/VERIFY-43-21.png)

**画面43-11**　Backup-GPO・Restore-GPO・Import-GPO・Copy-GPO コマンドレット一覧

[画面43-11](#ch43-screen-verify-37-21)のとおり、`GroupPolicy` モジュールには GPMC のメニューと同じ `Backup-GPO`・`Copy-GPO`・`Import-GPO`・`Restore-GPO` の 4コマンドレットが用意されています。自動化スクリプトを組む際は、すべて同じ「コピー・復元」として扱うのではなく、GPO ID と DACL を維持して設定だけを入れ替える `Import-GPO`、バックアップ時点の DACL まで戻す `Restore-GPO`、常に新しい GPO ID を発行する `Copy-GPO` の違いに合わせて使い分けてください。

<a id="ch43-observe-gpo-xml-report-versions" name="ch43-observe-gpo-xml-report-versions"></a>

#### 3.2.2 GPO の XML レポートにおける AD 版と SYSVOL 版の表示

`Get-GPOReport -ReportType Xml` で取得する XML レポートには、GPO 名に加えて AD 側（`VersionDirectory`）と SYSVOL 側（`VersionSysvol`）のバージョン番号、およびセキュリティ記述子が構造化して記録されます（タブとの対応は[2.2.2節](#ch43-console-tree-a5dabca)）。

```powershell
(Get-GPOReport -Name 'Default Domain Policy' -ReportType Xml) -split '\r?\n' |
    Select-String -Pattern '^  <Name>|<VersionDirectory>|<VersionSysvol>' |
    Select-Object -First 8
```

<a id="ch43-screen-verify-37-24-a" name="ch43-screen-verify-37-24-a"></a>

![画面43-12 Default Domain Policy の XML レポート抜粋（Name・VersionDirectory・VersionSysvol）](../images/captures/VERIFY-43-24-a.png)

**画面43-12**　Default Domain Policy の XML レポート抜粋（Name・VersionDirectory・VersionSysvol）

[画面43-12](#ch43-screen-verify-37-24-a)は、`Get-GPOReport -ReportType Xml` で取得した XML レポートの確認例です。`Get-GPOReport -ReportType Xml`（`-Path` 省略時）はレポート全体を単一の複数行文字列として返します。上のコマンドのように `-split '\r?\n'` で行単位に分割してから `Select-String` に渡すと、GPO 名の `<Name>Default Domain Policy</Name>` に続いて `<Computer>` 要素と `<User>` 要素の `<VersionDirectory>`・`<VersionSysvol>` が一致していることを抜粋表示できます。XML 全体には `<Identifier>` のほか、セキュリティ記述子定義言語（SDDL）と `TrusteePermissions` を持つ `<SecurityDescriptor>` も構造化されているため、変更前後にファイルへ保存しておくと設定値・ACL・バージョン番号の一致を機械的に比較できます。

実機で確かめる：[4.2.3 PowerShell で GPO の一覧と継承を確認する](#ch43-screen-verify-37-09-a-section)

<a id="ch43-template-reporting" name="ch43-template-reporting"></a>

### 3.3 管理用テンプレートとレポートの表示

前提：[2.1 管理コンソールと配信基盤の違い](#ch43-console-client)、[2.5.4 保存しないもの](#ch43-backup-scope-621622d)

GPMC の Settings や RSoP のレポートは、設定の識別情報に、わかりやすい名前と説明を付けて表示します。その解釈には管理端末が使用する ADMX/ADML などが関与します。Central Store があるドメインとないドメインでは定義の参照先が異なります。日本語 ADML が不足すると、言語リソースのエラーや表示差が起こり得ます。[[6]](#ch43-ref-6)

定義が見つからないレジストリ設定は、Extra Registry Settings として見える場合があります。定義がないと、設定の名前と入力欄に対応づけられないからです。設定が消えたのではなく、値そのものは Registry.pol に残っています。そのため、GPO に保存された Registry.pol、製品の ADMX、管理端末の OS、Central Store を照合し、正しい定義で再表示します。

ADM 方式の動作は ADMX/ADML の管理には当てはまりません。[[8]](#ch43-ref-8) 最新の Windows の定義だけを Central Store へ入れても、古い Office などの定義を必要とする既存 GPO の表示は整わないため、製品定義の整合管理が必要です（[第46章 2.3節](46-administrative-templates.md#ch46-central-store)）。

<a id="ch43-deployment-design" name="ch43-deployment-design"></a>

### 3.4 Windows Server 2025 での運用設計

前提：[2.5 バックアップの意味と保存範囲](#ch43-backup-scope)、[2.6 Restore、Import、Copy](#ch43-restore-import-copy)、[2.7 Migration Table の役割](#ch43-migration-table)

現在の GPMC でも、GPO の格納場所とリンク、GPO に保存された設定と端末で有効になった設定、バックアップと展開、編集権限と適用権限は別です。変更記録には、GPO（設定の内容）、SOM とフィルター（適用範囲）、対象端末の RSoP（適用の実績）を分けて残してください。

ベースラインは Security Compliance Toolkit（SCT）などから GPO バックアップ形式で得られますが、Import 後の宛先スコープは自動的に安全な構成へ変更されません。Windows Server 2025 の DC 用とメンバーサーバー用、Windows クライアント用を混ぜず、役割と OS に合うベースラインの GPO バックアップを選んでください。OSConfig やモバイルデバイス管理（MDM）など GPO 以外の管理手段を併用する場合は、1つの設定を管理する側を 1か所に決めてください。

バージョン管理・承認・展開の仕組みは GPMC 単体では完結しないため、バックアップとレポート、未リンクの GPO、試験 OU、権限の分離、変更記録を組み合わせて補います。旧スクリプトの VBScript 依存や PowerShell 2.0 依存も、GPO に保持されているだけでは現在も動作する保証がありません。VBScript は Windows Server 2025 でオンデマンド機能（FOD）として事前にインストールされる非推奨機能であり、PowerShell 2.0 は 2025年9月の更新で削除されました（[第48章](48-scripts.md#ch48-script-runtimes)）。そのため、GPO にスクリプトが残っていても、対応する実行環境がそろった端末で初めて動作します。

導入は、変更前の GPO の保護、差分と参照先の調査、未リンクでの取り込み、試験 OU での検証、本番へのリンクと順序の承認、複製の確認、Results と機能の状態の確認の順に進めます（[図43-13](#figure-43-gpmc-09)）。

<a id="figure-43-gpmc-09" name="figure-43-gpmc-09"></a>

![図43-13 GPO を本番へ導入する流れ](../images/43-gpmc-09.png)

**図43-13**　GPO を本番へ導入する流れ

[図43-13](#figure-43-gpmc-09)のとおり、本番導入は 7段階で進めます。本番へリンクする前に未リンクの GPO を試験 OU で検証し、本番へリンクした後も複製完了と実機での反映結果まで確認して完了とします。

解除のときも、GPO を切るだけで端末が以前の状態へ戻るとは期待せず、拡張ごとの永続性と逆操作を設計してください。

<a id="ch43-settings-limits" name="ch43-settings-limits"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.3 接続する DC と管理の整合性](#ch43-dc-selection)、[2.4 操作ごとに必要な権限](#ch43-management-rights)、[2.5 バックアップの意味と保存範囲](#ch43-backup-scope)、[2.6 Restore、Import、Copy](#ch43-restore-import-copy)、[2.7 Migration Table の役割](#ch43-migration-table)

本章で扱う GPMC の既定接続先、権限モデル、バックアップ・移行ファイル構成、リモート操作要件は次のとおりです。[[1]](#ch43-ref-1)[[2]](#ch43-ref-2)[[3]](#ch43-ref-3)[[5]](#ch43-ref-5)[[8]](#ch43-ref-8)[[11]](#ch43-ref-11)[[14]](#ch43-ref-14)[[15]](#ch43-ref-15)[[17]](#ch43-ref-17)[[19]](#ch43-ref-19)[[20]](#ch43-ref-20)

| 項目・操作 | 識別子・保存場所・通信 | 既定値・仕様・制約 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| GPMC コンソールと管理モジュールの起動名 | `gpmc.msc` / PowerShell `GroupPolicy` モジュール（COM `IGPM`） | Windows Server の機能「Group Policy Management」またはクライアント RSAT で導入。GPO・リンク管理やレポート取得を提供し、個別拡張の任意設定編集は各編集拡張の役割[[1]](#ch43-ref-1)[[9]](#ch43-ref-9) | [2.1節](#ch43-console-client)、[3.1.1節](#ch43-management-paths-de1a8e5)、[3.2節](#ch43-management-api) | [4.2.3節](#ch43-screen-verify-37-09-a-section)、[3.2.1節](#ch43-observe-gpo-backup-restore-import-cmdlets) |
| GPMC / `Import-GPO` の既定接続先 DC | ドメインの `PDCEmulator` | 既定は PDC エミュレーターに接続。GPMC の `Change Domain Controller` または各コマンドレットの `-Server` で変更可能[[11]](#ch43-ref-11) | [2.3 接続する DC と管理の整合性](#ch43-dc-selection) | [2.3.1節](#ch43-observe-gpmc-default-pdc-dc) |
| GPO エディターが読み書きする DC | ユーザーの構成「Configure Group Policy domain controller selection」（`HKCU\Software\Policies\Microsoft\Windows\Group Policy Editor`） | 未構成・無効：PDC エミュレーター。有効時の選択肢：PDC エミュレーター、Active Directory のスナップインと同じ DC、利用できる任意の DC[[21]](#ch43-ref-21) | [2.3 接続する DC と管理の整合性](#ch43-dc-selection) | ― |
| Group Policy Creator Owners | `CN=Group Policy Creator Owners,CN=Users,<ドメインDN>`、[相対識別子](../GLOSSARY.md#term-rid)（RID） `520` の Global グループ | 既定メンバーは `Administrator` のみ[[17]](#ch43-ref-17)。`Domain Admins` のメンバーが作成した GPO の所有者は `Domain Admins`（`Get-GPO` の `Owner`）[[25]](#ch43-ref-25) | [2.4.1 GPO の作成と編集](#ch43-management-rights-d1f79b3) | [2.4.2節](#ch43-observe-gpco-group-members) |
| Security Filtering と MS16-072 の Read 委任 | GPC の `Apply-Group-Policy` 拡張権利（`edacfd8f-ffb3-11d1-b41d-00a0c968f939`）と `ReadProperty`、GPT の NTFS `ReadAndExecute` | Security Filtering 追加は `Read + Apply`（`GpoApply`）、Delegation の `Read` 追加は読み取りのみ（`GpoRead`）。ユーザー GPO でも取得するコンピューターに `Read` が必須[[5]](#ch43-ref-5) | [2.4.4 Security Filtering と Read の委任](#ch43-management-rights-53f5210)、[3.1.3節](#ch43-management-paths-d969b61) | [4.3.1節](#ch43-screen-verify-37-03-a-section) |
| GPO Status（有効・無効状態） | GPMC `Details` タブ / `Get-GPO` の `GpoStatus` | `AllSettingsEnabled`（既定、`flags=0`）、`UserSettingsDisabled`（`flags=1`）、`ComputerSettingsDisabled`（`flags=2`）、`AllSettingsDisabled`（`flags=3`）[[1]](#ch43-ref-1) | [2.2.2節](#ch43-console-tree-a5dabca) | [4.2.3節](#ch43-screen-verify-37-09-a-section)、[2.2.3節](#ch43-observe-gpo-modificationtime-status) |
| Infrastructure Status（複製整合検査） | GPMC ドメイン／GPO の `Status` タブ（`Detect Now`） | 基準 DC と全 DC 間で GPC 数・ACL、GPT ACL、AD/SYSVOL バージョン、GPT ファイル数とハッシュを比較（PowerShell 非提供）[[14]](#ch43-ref-14) | [2.3 接続する DC と管理の整合性](#ch43-dc-selection) | [2.3.2節](#ch43-observe-dc-gpo-folder-count)、[3.2.2節](#ch43-observe-gpo-xml-report-versions) |
| GPO バックアップの格納構造 | ルートに `manifest.xml`、各回の `{Backup ID}\` 配下に `Backup.xml`・`bkupInfo.xml`・`gpreport.xml`・`DomainSysvol\` | 同一 GPO を複数回取得しても `GpoId` は不変で `Id`（Backup ID）が毎回新規発行。SOM の `gPLink`・WMI フィルター本体・Central Store は対象外[[2]](#ch43-ref-2)[[8]](#ch43-ref-8) | [2.5 バックアップの意味と保存範囲](#ch43-backup-scope) | [4.4.1節](#ch43-screen-verify-37-04-a-section)、[4.4.2節](#ch43-observe-backup-all-gpo)、[2.5.3節](#ch43-observe-gpt-folder-tree-files) |
| Restore / Import / Copy の境界 | `Restore-GPO` / `Import-GPO` / `Copy-GPO` | `Restore`：同一ドメインで元 GPO ID・設定・DACL を復元（GPMC は既存 GPO なら `Restore from Backup`、削除済み GPO なら `Manage Backups`。過去版の指定は `-BackupId` を使い、削除済み GPO のリンクは別復旧）。`Import`：宛先 GPO ID・DACL・リンクを維持して設定のみ置換。`Copy`：新規 GPO ID で未リンク作成（`-CopyAcl` で DACL 引継ぎ可）[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)[[16]](#ch43-ref-16) | [2.6.9 4つの操作の比較と承認](#ch43-restore-import-copy-d4a8048) | [4.5節](#ch43-observe-restore-import-copy)、[4.5.2節](#ch43-observe-restore-gpo-keeps-link)、[3.2.1節](#ch43-observe-gpo-backup-restore-import-cmdlets) |
| WMI フィルターの保存先と移行時の扱い | `CN=SOM,CN=WMIPolicy,CN=System,<ドメインDN>` の `msWMI-Som`、GPC の `gPCWQLFilter` | 1 GPO につき関連付けは最大 1件（複数 GPO で共有可）。別ドメインへの Copy/Import では本体は自動移行されず宛先ドメインでの再作成が必要[[8]](#ch43-ref-8)[[20]](#ch43-ref-20) | [2.5.4節](#ch43-backup-scope-621622d)、[2.6.8節](#ch43-restore-import-copy-225faa2) | [2.8.1節](#ch43-observe-rsop-gpo-version-filter)、[2.5.6節](#ch43-observe-wmi-policy-som-objects) |
| Migration Table（移行テーブル） | `.migtable`（UTF-16 XML、`Migration Table Editor`） | Import / Copy 書き込み時にセキュリティ設定・フォルダーリダイレクトなどの SID / UNC を変換。管理用テンプレート文字列値やスクリプト本文の内部パスは自動変換対象外。すべての参照のマッピングを要求する方式は COM の `GPM_MIGRATIONTABLE_ONLY` で指定し、`Import-GPO` / `Copy-GPO` には対応するパラメーターがない[[2]](#ch43-ref-2)[[8]](#ch43-ref-8)[[16]](#ch43-ref-16)[[22]](#ch43-ref-22)[[23]](#ch43-ref-23)[[24]](#ch43-ref-24) | [2.7 Migration Table の役割](#ch43-migration-table) | [4.6.1節](#ch43-screen-verify-37-08-a-section)、[2.6.7節](#ch43-observe-import-gpo-mte-params) |
| リモート更新要求と RSoP 取得の通信・権限 | `Invoke-GPUpdate` / Group Policy Update・Results・Modeling | リモート更新：Remote Scheduled Tasks Management（RPC/RPC-EPMAP）と WMI 受信許可。GPMC の Group Policy Update は最大 10分のランダム遅延付きで予約される。`Invoke-GPUpdate` は `-RandomDelayInMinutes` で遅延分数を指定し、`0` で即時[[15]](#ch43-ref-15)[[19]](#ch43-ref-19)。Modeling：`Perform Group Policy Modeling analyses`、Results：`Remotely access Group Policy Results data` または対象ローカル管理者[[3]](#ch43-ref-3) | [2.4.5節](#ch43-management-rights-959d6dc)、[2.8節](#ch43-results-modeling) | [2.8.2節](#ch43-observe-gpresultantset-params) |

<a id="ch43-hands-on" name="ch43-hands-on"></a>

## 4. 実機で確かめる：GPMC の管理・バックアップ・復元と移行の動作

<a id="ch43-ho-tools" name="ch43-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、`gpmc.msc`、Migration Table Editor、PowerShell の GroupPolicy・ActiveDirectory モジュールです。GPO の作成・復元・Import・Copy や試験用 OU の操作には Domain Admins 相当の権限が必要です。複数の機能にまたがる症状は、[第70章 3.7節](70-troubleshooting-diagnostics.md#ch70-group-policy-triage)から確認できます。

試験用の OU と GPO を作る節（[4.5.2節](#ch43-observe-restore-gpo-keeps-link)）は、試験用 OU `OU=Tests,DC=ad,DC=example,DC=com` を格納先として使います。4.5.2節を始める前にドメインコントローラーで作成し、確認を終えた後に削除してください。それ以外の節の例示 GPO は、本書の例の `Servers`・`Web` OU にリンクします。リンクの順序、Enforced、Block Inheritance を変えたときは、確認後に元へ戻してください。

```powershell
# 4.5.2節で使う試験用 OU を作る（削除できるよう誤削除防止を外す）
New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false
```

```powershell
# 4.5.2節の確認を終えたら、試験用 OU を削除する
Remove-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -Recursive -Confirm:$false
```

第4部で作成・削除する主な試験用オブジェクトの一覧は次のとおりです。各節の末尾や `finally` ブロックで一時 GPO・子 OU・一時バックアップフォルダーを削除するため、単独で実行しても環境を残さず試せます。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests` | 試験用親 OU | 本節（4.5.2節の試験オブジェクトの格納先） | 本節（4.5.2節の確認後に削除） |
| `Branch Server Settings`・`$env:TEMP\GPOBackup`（画面例 `C:\GPOBackup`） | 一時 GPO・一時バックアップフォルダー | [4.4.1節](#ch43-screen-verify-37-04-a-section)（2回のバックアップと Backup ID 確認） | 4.4.1節の `finally` ブロック |
| `$env:TEMP\GPOBackup-AllTest` | 一時バックアップフォルダー | [4.4.2節](#ch43-observe-backup-all-gpo)（全 GPO 一括バックアップ確認） | 4.4.2節の `finally` ブロック |
| `Restore-Test`・`Import-Src`・`Import-Dst`・`Copy-Src`・`Copy-Dst1`・`Copy-Dst2`・`Mig-Src`・`Mig-Dst` | 画面例で参照する例示 GPO（本書の例の `Servers`・`Web` OU にリンクする） | [4.5.1節](#ch43-screen-verify-37-05-a-section)・[4.5.3節](#ch43-screen-verify-37-06-a-section)・[4.5.4節](#ch43-screen-verify-37-07-a-section)・[4.6.1節](#ch43-screen-verify-37-08-a-section) | 手元の環境で作成して試した場合は、確認後に `Remove-GPO` で削除し、リンクの変更は元へ戻す |
| `OU=RestoreTestOU`・`TestGpo-Restore`・`$env:TEMP\GPOBackup-RestoreTest` | 子 OU・一時 GPO・バックアップフォルダー | 4.5.2節（既存 GPO 復元とリンク維持） | 4.5.2節の `finally` ブロック |

変更の影響と戻し方は、操作によって異なります。本章の確認で扱う操作は次のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| GPO の作成・削除、リンクと継承の変更（[4.2節](#ch43-observe-console-tree)〜[4.6節](#ch43-observe-migration-table)） | GPO 本体と OU のリンクは別のオブジェクトです。リンクだけを外す場合と GPO を削除する場合では影響範囲が異なります。 | 元のリンクと順序、継承を控え、既存の GPO は変更前にバックアップしてください。検証用の一時 GPO・子 OU・バックアップフォルダーは各節の末尾で削除し、第4部完了後に `OU=Tests` を削除してください。 |
| 全 GPO の一括バックアップ（4.4.2節） | ポリシー設定値・SID・共有パスを含む一時バックアップ一式がファイルシステムへ書き出されます。 | 管理者のみが参照できる一時フォルダーへ書き出し、確認直後に `finally` ブロックで削除してください。 |

<a id="ch43-observe-console-tree" name="ch43-observe-console-tree"></a>

### 4.2 コンソールで GPO 本体・リンク・状態を確認する

GPO 本体とリンク（[2.2節](#ch43-console-tree)）は、GPMC のツリーで別々の場所に表示されます。2つのメニューを区別し、OU の継承タブではリンクの優先順位を調べてください。

<a id="ch43-screen-verify-37-01-a-section" name="ch43-screen-verify-37-01-a-section"></a>

#### 4.2.1 GPO の実体の右クリック メニュー

GPO はドメインごとに保存され、OU にリンクしても OU の中にはなく、リンク先はフォレストのどこにでも置けます（仕組みは[2.2.1節](#ch43-console-tree-4b5cc73)）。[[1]](#ch43-ref-1) GPMC は、GPO の実体を `Group Policy Objects` の下に、リンクを OU の下に表示します。[[1]](#ch43-ref-1) つまり、`Group Policy Objects` の下にあるものが GPO の実体で、OU の下に見える同じ名前のものはリンクです。この UI 上の区別は、運用記録でも保ってください。単に「OU のポリシーを削除」と書くと、リンクの削除（その OU だけに作用する）なのか、GPO の削除（このドメインのすべてのリンク先に影響する）なのか判別できないからです（[画面43-13a](#ch43-screen-verify-37-01-a)〜[画面43-13d](#ch43-screen-verify-37-01-d)）。

<a id="ch43-screen-verify-37-01-a" name="ch43-screen-verify-37-01-a"></a>

![画面43-13a GPO の実体の右クリック メニュー](../images/captures/VERIFY-43-01-a.png)

**画面43-13a**　GPO の実体の右クリック メニュー

<a id="ch43-screen-verify-37-01-b" name="ch43-screen-verify-37-01-b"></a>

![画面43-13b OU の下のリンクの右クリック メニュー](../images/captures/VERIFY-43-01-b.png)

**画面43-13b**　OU の下のリンクの右クリック メニュー

<a id="ch43-screen-verify-37-01-c" name="ch43-screen-verify-37-01-c"></a>

![画面43-13c リンクを削除するときの確認](../images/captures/VERIFY-43-01-c.png)

**画面43-13c**　リンクを削除するときの確認

<a id="ch43-screen-verify-37-01-d" name="ch43-screen-verify-37-01-d"></a>

![画面43-13d GPO を削除するときの確認](../images/captures/VERIFY-43-01-d.png)

**画面43-13d**　GPO を削除するときの確認

GPMC で、`Group Policy Objects` の下の `Branch Server Settings` と、`Branch` の下の `Servers` OU に表示される同じ名前の項目をそれぞれ右クリックして比べます。

- [画面43-13a](#ch43-screen-verify-37-01-a)：実体のメニューには、`GPO Status`、`Back Up...`、`Restore from Backup...`、`Import Settings...`、`Copy` が並びます。
- [画面43-13b](#ch43-screen-verify-37-01-b)：リンクのメニューにはこれらがなく、`Enforced` と `Link Enabled`（チェックあり）が並び、アイコンには矢印が付きます。
- [画面43-13c](#ch43-screen-verify-37-01-c)：リンクで `Delete` を選ぶと、`Do you want to delete this link? This will not delete the GPO itself.` と表示されます。
- [画面43-13d](#ch43-screen-verify-37-01-d)：実体で `Delete` を選ぶと、警告アイコンとともに `Do you want to delete this GPO and all links to it in this domain? This will not delete links in other domains.` と表示されます。

リンクのメニューにあるのはリンク自体の性質（強制と有効）だけで、バックアップや取り込みは GPO の実体に対する操作なので、実体のメニューにしかありません。確認の文面から、リンクの削除は GPO を消さず、GPO の削除はこのドメインのすべてのリンクも消すことが分かります。GPO を削除しても、ほかのドメインやサイトからのリンクは残り、GPMC では `Not Found` と表示されます。[[12]](#ch43-ref-12) そのため、ほかのドメインからのリンクは先に外しておきます。[[1]](#ch43-ref-1)

<a id="ch43-screen-verify-37-02-a-section" name="ch43-screen-verify-37-02-a-section"></a>

#### 4.2.2 Servers OU の継承の一覧（変更前）

<a id="ch43-screen-verify-37-02-a" name="ch43-screen-verify-37-02-a"></a>

![画面43-14a Servers OU の継承の一覧（変更前）](../images/captures/VERIFY-43-02-a.png)

**画面43-14a**　Servers OU の継承の一覧（変更前）

3階層の OU（上位の `Branch` OU に `GP-Domain`、その下の `Servers` OU に `GP-Servers-1` と `GP-Servers-2`、その下の `Web` OU に `GP-Web` をリンク）で、`Servers` OU の `Group Policy Inheritance` タブを開くと、[画面43-14a](#ch43-screen-verify-37-02-a)のようになります（リンク順序と継承表示の仕組みは[2.2.4節](#ch43-console-tree-a27e643)）。列は `Precedence`、`GPO`、`Location`、`GPO Status`、`WMI Filter` です。優先順位は1が `GP-Servers-1`、2が `GP-Servers-2`、3が `GP-Domain`（`Location` は `Branch`）、4が `Default Domain Policy` で、`Linked Group Policy Objects` の順序は1が `GP-Servers-1`、2が `GP-Servers-2` です。

<a id="ch43-screen-verify-37-02-c" name="ch43-screen-verify-37-02-c"></a>

![画面43-14b 上位の OU のリンクを Enforced にした後の Web OU](../images/captures/VERIFY-43-02-c.png)

**画面43-14b**　上位の OU のリンクを Enforced にした後の Web OU

[画面43-14b](#ch43-screen-verify-37-02-c)は、`Set-GPLink -Name GP-Servers-2 -Order 1` で `Servers` OU のリンクの順序を入れ替え、`Branch` OU のリンクを `Enforced` にした後の `Web` OU の継承タブで、`1 (Enforced)` が `GP-Domain`、2が `GP-Web`、3が `GP-Servers-2`、4が `GP-Servers-1`、5が `Default Domain Policy` と並びます。順序を1にした `GP-Servers-2` が、継承タブでも `GP-Servers-1` より前に来ることから、同じ OU ではリンクの順序がそのまま優先順位になることがわかります。Enforced にした上位のリンクは `Web` OU 自身のリンクより前に来ます。

<a id="ch43-screen-verify-37-02-d" name="ch43-screen-verify-37-02-d"></a>

![画面43-14c Web OU で継承をブロックした後](../images/captures/VERIFY-43-02-d.png)

**画面43-14c**　Web OU で継承をブロックした後

[画面43-14c](#ch43-screen-verify-37-02-d)は、さらに `Web` OU で `Block Inheritance` を設定した後で、`1 (Enforced)` の `GP-Domain` と2の `GP-Web` の2件だけになり、`Default Domain Policy` と `GP-Servers-1`、`GP-Servers-2` は消え、`Web` のアイコンには青い `i` が付きます。リンクの順序と強制は `Set-GPLink`（`-Order`、`-Enforced`）、継承のブロックは `Set-GPInheritance` でも同じ操作ができます。[[18]](#ch43-ref-18)[[9]](#ch43-ref-9)継承をブロックしても、Enforced のリンクは下位でブロックできないので残ります。[[18]](#ch43-ref-18) 強制は `(Enforced)` で確認できます。この一覧は、WMI や許可の評価結果ではありません。

親 OU にリンクしたテスト GPO に対して、子 OU の「継承のブロック（Block Inheritance）」と親リンクの「強制（Enforced）」を 3段階で切り替えると、子 OU の継承一覧（`Group Policy Inheritance` タブおよび `Get-GPInheritance` の `InheritedGpoLinks`）は次のように変わります。

| 段階 | 子 OU の継承ブロック | 親 GPO リンクの強制（Enforced） | 子 OU の継承一覧での変化 |
| --- | --- | --- | --- |
| 段階1（既定） | OFF（ブロックなし） | OFF（通常リンク） | 親 OU の GPO が子 OU の継承一覧に**含まれる（適用対象）** |
| 段階2 | ON（`Block Inheritance`） | OFF（通常リンク） | 同じ親 OU の GPO が子 OU の継承一覧から**消える（適用除外）** |
| 段階3 | ON（`Block Inheritance`） | ON（`Enforced`） | 継承のブロックを越えて、親 OU の GPO が `1 (Enforced)` として**再び現れる（適用対象に戻る）** |

手元の環境で試した後に元へ戻すときは、`Servers` OU で `Set-GPLink -Name GP-Servers-1 -Order 1` を実行してリンクの順序を戻し、子 OU で `Set-GPInheritance -IsBlocked No`、親 OU のリンクで `Set-GPLink -Enforced No` を実行するか、試験用の GPO と OU を削除してください。

<a id="ch43-observe-management-api" name="ch43-observe-management-api"></a>

<a id="ch43-screen-verify-37-09-a-section" name="ch43-screen-verify-37-09-a-section"></a>

#### 4.2.3 PowerShell で GPO の一覧と継承を確認する

ドメインコントローラー（または GPMC と `GroupPolicy` モジュールを備えた管理端末）の PowerShell で同じ DC を参照し、`GroupPolicy` モジュール（[3.2節](#ch43-management-api)）でドメインの GPO 本体の一覧と対象 OU の継承を確認します。

確認するコマンドの例：

```powershell
# 対象 OU の識別名（ここでは例示の OU=Servers,OU=Branch,...）は手元の OU に置き換える
$T = 'OU=Servers,OU=Branch,DC=ad,DC=example,DC=com'
Get-GPO -All -Domain 'ad.example.com' -Server 'dc01.ad.example.com' |
  Select-Object DisplayName, Id, GpoStatus
Get-GPInheritance -Target $T -Domain 'ad.example.com' -Server 'dc01.ad.example.com'
```

<a id="ch43-screen-verify-37-09-a" name="ch43-screen-verify-37-09-a"></a>

![画面43-15a Get-GPO -All の一覧](../images/captures/VERIFY-43-09-a.png)

**画面43-15a**　Get-GPO -All の一覧

確認するコマンドの例（継承一覧の展開表示）：

```powershell
$T = 'OU=Servers,OU=Branch,DC=ad,DC=example,DC=com'
$FormatEnumerationLimit = -1
Get-GPInheritance -Target $T -Domain 'ad.example.com' -Server 'dc01.ad.example.com' |
  Format-List Name, GpoInheritanceBlocked, GpoLinks, InheritedGpoLinks
```

<a id="ch43-screen-verify-37-09-b" name="ch43-screen-verify-37-09-b"></a>

![画面43-15b Servers OU の Get-GPInheritance](../images/captures/VERIFY-43-09-b.png)

**画面43-15b**　Servers OU の Get-GPInheritance

上のコード例の1行目を、表示する列を `DisplayName`、`Id`、`GpoStatus` に絞って実行すると、[画面43-15a](#ch43-screen-verify-37-09-a)のようになります。すべて `AllSettingsEnabled` であり、`AllSettingsEnabled` は GPO Status が既定の Enabled であることを表します。[[1]](#ch43-ref-1) Default Domain Policy の `31b2f340-016d-11d2-945f-00c04fb984f9` と Default Domain Controllers Policy の `6ac1786c-016f-11d2-945f-00c04fb984f9` は、どのドメインでも同じ値です。`Id` は表示名とは別の識別子です。[画面43-15b](#ch43-screen-verify-37-09-b)は2行目を `Servers` OU に対して実行したもので（一覧を省略せずに表示しています）、`GpoInheritanceBlocked` は `False`、`GpoLinks`（その場所に直接あるリンク）は `GP-Servers-1`、`GP-Servers-2`、`Import-Dst`、`Copy-Src`、`InheritedGpoLinks`（継承されて適用されるもの）はそれらに続けて `GP-Domain`、`Default Domain Policy` です。

<a id="ch43-screen-verify-37-09-c" name="ch43-screen-verify-37-09-c"></a>

![画面43-15c InheritedGpoLinks の Order・Enabled・Enforced](../images/captures/VERIFY-43-09-c.png)

**画面43-15c**　InheritedGpoLinks の Order・Enabled・Enforced

[画面43-15c](#ch43-screen-verify-37-09-c)は `InheritedGpoLinks` の表で、`Order` は `GP-Servers-1` が1、`GP-Servers-2` が2、`Import-Dst` が3、`Copy-Src` が4、`GP-Domain` が1（`Target` は親の `OU=Branch,…,<ドメインDN>`）、`Default Domain Policy` が1（`Target` はドメインルート `<ドメインDN>`）で、`Enabled` はすべて `True`、`Enforced` はすべて `False` です。

<a id="ch43-screen-verify-37-09-d" name="ch43-screen-verify-37-09-d"></a>

![画面43-15d GPMC の Servers OU の Group Policy Inheritance タブ](../images/captures/VERIFY-43-09-d.png)

**画面43-15d**　GPMC の Servers OU の Group Policy Inheritance タブ

[画面43-15d](#ch43-screen-verify-37-09-d)は同じ `Servers` OU の `Group Policy Inheritance` タブで、優先順位は1が `GP-Servers-1`、2が `GP-Servers-2`、3が `Import-Dst`、4が `Copy-Src`、5が `GP-Domain`、6が `Default Domain Policy` です。`InheritedGpoLinks` は OU 自身のリンクと継承したリンクを合わせたもので、GPMC の `Precedence` と同じ順に並びます。`Order` はリンク先ごとの順序、`Precedence` は継承全体の通し番号なので、一致しない行があります（`GP-Domain` は `Order` が1、`Precedence` は5）。表示名は変更や重複がありうるので、自動化では `Id` で対象を選んでください。`GpoLinks` などの一覧は、既定では途中から `...` で省略されるので、すべてを表示するには `$FormatEnumerationLimit = -1` を設定します。

<a id="ch43-observe-management-rights" name="ch43-observe-management-rights"></a>

### 4.3 操作ごとの権限と ACL を確認する

GPO の読み取りと適用（[2.4節](#ch43-management-rights)）に使う権限を、GPMC の委任タブ、GPC と GPT の ACL で照合します。

<a id="ch43-screen-verify-37-03-a-section" name="ch43-screen-verify-37-03-a-section"></a>

#### 4.3.1 GPO の Delegation タブ

`Security Filtering` にユーザーやグループを入れると、Read と Apply が付き、`Delegation` タブには `Read (from Security Filtering)` と表示されます（仕組みは[2.4.4節](#ch43-management-rights-53f5210)）。`Delegation` で Read として入れた場合は、Read だけが付きます（[画面43-16a](#ch43-screen-verify-37-03-a)）。コンピューターの Read を補うために `Security Filtering` へ Domain Computers を入れると、Apply まで付くので、コンピューターの構成が全コンピューターに適用されてしまいます。そのため、必要な読み取りの対象は、`Delegation` で Read として管理してください。

<a id="ch43-screen-verify-37-03-a" name="ch43-screen-verify-37-03-a"></a>

![画面43-16a GPO の Delegation タブ](../images/captures/VERIFY-43-03-a.png)

**画面43-16a**　GPO の Delegation タブ

<a id="ch43-screen-verify-37-03-b" name="ch43-screen-verify-37-03-b"></a>

![画面43-16b Advanced から開いたセキュリティ設定（Domain Computers。Apply group policy にチェックなし）](../images/captures/VERIFY-43-03-b.png)

**画面43-16b**　Advanced から開いたセキュリティ設定（Domain Computers。Apply group policy にチェックなし）

<a id="ch43-screen-verify-37-03-e" name="ch43-screen-verify-37-03-e"></a>

![画面43-16c Advanced から開いたセキュリティ設定（対象のアカウント。Apply group policy にチェックあり）](../images/captures/VERIFY-43-03-e.png)

**画面43-16c**　Advanced から開いたセキュリティ設定（対象のアカウント。Apply group policy にチェックあり）

<a id="ch43-screen-verify-37-03-c" name="ch43-screen-verify-37-03-c"></a>

![画面43-16d SYSVOL の GPO のフォルダーの Security タブ](../images/captures/VERIFY-43-03-c.png)

**画面43-16d**　SYSVOL の GPO のフォルダーの Security タブ

<a id="ch43-screen-verify-37-03-d" name="ch43-screen-verify-37-03-d"></a>

![画面43-16e GPC と GPT の ACE を Get-Acl で読んだ結果](../images/captures/VERIFY-43-03-d.png)

**画面43-16e**　GPC と GPT の ACE を Get-Acl で読んだ結果

[第42章](42-core-group-policy.md#ch42-observe-security-wmi-filtering)の[画面42-21a](42-core-group-policy.md#ch42-screen-verify-36-06-a)〜[画面42-21c](42-core-group-policy.md#ch42-screen-verify-36-06-c)で使ったユーザー向けの GPO（`Sales-User-GPO`、`Security Filtering` に対象ユーザー、`Delegation` で Domain Computers に Read）の権限は、[画面43-16a](#ch43-screen-verify-37-03-a)〜[画面43-16e](#ch43-screen-verify-37-03-d)のようになります。

- [画面43-16a](#ch43-screen-verify-37-03-a)：`Delegation` タブでは、対象ユーザーは `Read (from Security Filtering)`、Domain Computers は `Read`、Domain Admins・Enterprise Admins・SYSTEM は `Edit settings, delete, modify security`、ENTERPRISE DOMAIN CONTROLLERS は `Read` です。
- [画面43-16b](#ch43-screen-verify-37-03-b)・[画面43-16c](#ch43-screen-verify-37-03-e)：`Advanced` から開いたセキュリティ設定で、許可の一覧を最下部までスクロールしたところです。Domain Computers は `Apply group policy` の `Allow` にチェックがなく、対象のアカウントはチェックが付いています。
- [画面43-16d](#ch43-screen-verify-37-03-c)：SYSVOL のこの GPO のフォルダーの `Security` タブで、Domain Computers に `Read & execute`、`List folder contents`、`Read` のチェックが付いています。
- [画面43-16e](#ch43-screen-verify-37-03-d)：`Get-Acl` で GPC（`AD:` ドライブ）と GPT の ACE を読んだ結果です。GPC 側では、Domain Computers が `ReadProperty, GenericExecute`（`ObjectType` は `00000000-0000-0000-0000-000000000000`）で、対象ユーザーは同じ ACE に加えて `ExtendedRight`（`ObjectType` が `edacfd8f-ffb3-11d1-b41d-00a0c968f939`、Apply-Group-Policy の拡張権限）を持ちます。Domain Computers に Apply の ACE はありません。GPT 側（NTFS）は、両者とも `ReadAndExecute, Synchronize` です。

`Delegation` タブの 1行は、GPC では AD の読み取りの ACE と Apply の拡張権限、GPT では NTFS の読み取り系の許可という別の形で現れます（[3.1.3節](#ch43-management-paths-d969b61)）。GPT 側では2つの主体に違いがなく、適用されるかどうかは、GPC 側の Apply-Group-Policy の拡張権限で分かれます。Domain Computers は、この GPO を読み取れますが、適用の対象にはなりません。

ユーザー限定 GPO でコンピューター側の権限設定を切り替えたときの動作差は、次のとおりです。

| コンピューター側の権限状態 | `Delegation` タブの表示 | ユーザー側 GPO の取得・適用結果 |
| --- | --- | --- |
| Read なし（`Authenticated Users` を外したまま） | `Domain Computers` なし | コンピューターが GPC を検索できず、`gpresult /scope user /r` で `Not Applied (Unknown Reason)` となり**適用されない** |
| `Delegation` タブで `Read` のみ付与（推奨） | `Domain Computers: Read` | コンピューターが GPO を取得でき、対象ユーザーのみにユーザー構成が**適用される**（コンピューター構成は適用対象外） |
| `Security Filtering` に追加（`Read + Apply`） | `Domain Computers: Read (from Security Filtering)` | 取得はできるが、全コンピューターが適用対象になり、コンピューター構成がある場合は意図せず適用されてしまう |

OU 側の `gPLink`／`gPOptions` 書き込み権限と GPO 本体の編集権限は別の権限です（[第41章 2.5節](41-administrative-delegation.md#ch41-gpo-delegation)）。OU へ付与した委任 ACE が対象クラスや保護グループの境界で許可・拒否される挙動は、[第41章](41-administrative-delegation.md#ch41-screen-verify-41-16)の画面で示しています。

<a id="ch43-observe-backup-scope" name="ch43-observe-backup-scope"></a>

### 4.4 バックアップの識別子と保存範囲を確認する

同じ GPO の複数のバックアップ（[2.5節](#ch43-backup-scope)）について、GPO ID とバックアップごとの ID が異なることを確かめます。保存先のフォルダー、GPMC の `Manage Backups`（バックアップの管理）、バックアップ対象外のオブジェクトも確認します。

<a id="ch43-screen-verify-37-04-a-section" name="ch43-screen-verify-37-04-a-section"></a>

#### 4.4.1 同じ GPO を2回バックアップした出力（GpoId と Id）

ドメインコントローラー（または GPMC と `GroupPolicy` モジュールを備えた管理端末）で、同じ GPO を設定変更の前後で 2回バックアップし、出力された `GpoId`・`Id`（Backup ID）と保存先のフォルダー名を照合します（保存される要素は[2.5.2節](#ch43-backup-scope-a4fce15)）。

```powershell
# 例：一時 GPO を設定変更の前後で 2 回バックアップして Backup ID 別のフォルダー構成を確認し、確認後に削除する
$bk = "$env:TEMP\GPOBackup"
New-Item -ItemType Directory -Force $bk | Out-Null
New-GPO -Name 'Branch Server Settings' | Out-Null
try {
    Backup-GPO -Name 'Branch Server Settings' -Path $bk -Comment 'before change 1'
    Set-GPRegistryValue -Name 'Branch Server Settings' -Key 'HKLM\SOFTWARE\Policies\Contoso\Test' -ValueName 'MachineSetting' -Type DWord -Value 4 | Out-Null
    Backup-GPO -Name 'Branch Server Settings' -Path $bk -Comment 'before change 2'
    Get-ChildItem $bk -Recurse -Depth 1 -Force
} finally {
    Remove-GPO -Name 'Branch Server Settings' -ErrorAction SilentlyContinue
    Remove-Item $bk -Recurse -Force -ErrorAction SilentlyContinue
}
```

<a id="ch43-screen-verify-37-04-a" name="ch43-screen-verify-37-04-a"></a>

![画面43-17a 同じ GPO を 2回バックアップした出力（GpoId と Id）](../images/captures/VERIFY-43-04-a.png)

**画面43-17a**　同じ GPO を 2回バックアップした出力（GpoId と Id）

<a id="ch43-screen-verify-37-04-b" name="ch43-screen-verify-37-04-b"></a>

![画面43-17b バックアップ先のフォルダーの構成](../images/captures/VERIFY-43-04-b.png)

**画面43-17b**　バックアップ先のフォルダーの構成

<a id="ch43-screen-verify-37-04-c" name="ch43-screen-verify-37-04-c"></a>

![画面43-17c Manage Backups の一覧（Show only the latest version of each GPO をオフ）](../images/captures/VERIFY-43-04-c.png)

**画面43-17c**　Manage Backups の一覧（Show only the latest version of each GPO をオフ）

<a id="ch43-screen-verify-37-04-d" name="ch43-screen-verify-37-04-d"></a>

![画面43-17d Manage Backups の一覧（Show only the latest version of each GPO をオン）](../images/captures/VERIFY-43-04-d.png)

**画面43-17d**　Manage Backups の一覧（Show only the latest version of each GPO をオン）

`Backup-GPO` で `Branch Server Settings` を同じフォルダーへ、`-Comment` を `before change 1`、`before change 2` と変えて 2回バックアップした結果は、[画面43-17a](#ch43-screen-verify-37-04-a)〜[画面43-17d](#ch43-screen-verify-37-04-d)のようになります（2回の間に `Set-GPRegistryValue` で設定を1つ変更しています）。

- [画面43-17a](#ch43-screen-verify-37-04-a)：`GpoId` は 2回とも `0f81b8a4-…` と同じで、`Id`（Backup ID）は 1回目が `c7b6e75d-…`、2回目が `8cb6a8b7-…` と異なります。
- [画面43-17b](#ch43-screen-verify-37-04-b)：フォルダー名の `{GUID}` は GPO ID ではなく Backup ID です。2つのフォルダーの下に `DomainSysvol`、`Backup.xml`、`gpreport.xml` と隠し属性の `bkupInfo.xml` が並び、バックアップ先直下にも隠し属性の `manifest.xml` があります。
- [画面43-17c](#ch43-screen-verify-37-04-c)：GPMC の `Group Policy Objects` の `Manage Backups` で `Show only the latest version of each GPO` のチェックを外すと、`Branch Server Settings` の行が2つ並びます。`Time Stamp` は `2026/11/14 11:28:08` と `11:28:25`、`Description` は `before change 1` と `before change 2`、`GPO ID` は同じです。
- [画面43-17d](#ch43-screen-verify-37-04-d)：チェックを付けると、最新の `before change 2` の 1行だけが表示されます。[[2]](#ch43-ref-2)

同じ GPO を同じ場所に何回バックアップしても、GPO ID は同じで Backup ID が回ごとに変わります。フォルダー名が Backup ID のため、フォルダー名だけでは GPO 名が分からず、版の選択には GPMC やコマンドを使います（ファイルシステム上でバックアップを直接操作しないでください[[2]](#ch43-ref-2)。2.5.2節）。説明（`Comment`）に変更理由を残しておくと一覧から版を選びやすく、`gpreport.xml` は設定内容の比較に使えます。

<a id="ch43-observe-backup-all-gpo" name="ch43-observe-backup-all-gpo"></a>

#### 4.4.2 Backup-GPO -All による全 GPO 一括バックアップと一時フォルダー削除を確認する

ドメインコントローラーまたは管理端末の PowerShell で `Backup-GPO -All` を指定フォルダーへ実行し、ドメイン内の全 GPO が個別の Backup ID（`Id`）で一括保存されることを確認します（仕組みは[2.5.1節](#ch43-backup-scope-50d78a1)と[2.5.7節](#ch43-backup-scope-dd11cb9)）。

> [!WARNING]
> `Backup-GPO -All` が書き出すバックアップ一式には、ポリシー設定値や SID・共有パスが含まれます。管理者だけアクセスできる一時フォルダーを指定して実行し、確認後は出力した一時フォルダーを削除してください。

```powershell
$bk = "$env:TEMP\GPOBackup-AllTest"
New-Item -ItemType Directory -Force $bk | Out-Null
try {
    $res = Backup-GPO -All -Path $bk
    "Backed up GPO count: $($res.Count)"
    $res | Select-Object -First 8 DisplayName,Id | Format-Table -AutoSize
} finally {
    Remove-Item $bk -Recurse -Force -ErrorAction SilentlyContinue
    "Cleaned: $(-not (Test-Path $bk))"
}
```

<a id="ch43-screen-verify-37-11" name="ch43-screen-verify-37-11"></a>

![画面43-18 Backup-GPO -All の取得件数・一覧と一時バックアップフォルダー削除](../images/captures/VERIFY-43-11.png)

**画面43-18**　Backup-GPO -All の取得件数・一覧と一時バックアップフォルダー削除

[画面43-18](#ch43-screen-verify-37-11)では、`Backed up GPO count: 16` として、その時点でドメイン内にあった 16件の GPO が一括取得され、各行の `Id` 列にその回の Backup ID が割り当てられています（たとえば `Default Domain Policy` の GPO ID は固定の `31b2f340-…` ですが、ここに出力された Backup ID `0cc7b946-…` は今回のバックアップ固有の識別子です）。実運用ではこの取得件数を `(Get-GPO -All).Count` と照合して読み取り漏れがないことを確かめてください。末尾の `Cleaned: True` は検証用一時フォルダーの削除完了を示します。

<a id="ch43-observe-restore-import-copy" name="ch43-observe-restore-import-copy"></a>

### 4.5 Restore、Import、Copy 後の識別子・権限・リンクを確認する

Restore、Import、Copy（[2.6節](#ch43-restore-import-copy)）では、操作後に残る GPO ID、アクセス許可、OU のリンクが異なります。操作の前後を比べ、GPO 本体と展開先のどちらが変わったかを確かめます。

<a id="ch43-screen-verify-37-05-a-section" name="ch43-screen-verify-37-05-a-section"></a>

#### 4.5.1 GPO の作成・リンクとバックアップ

<a id="ch43-screen-verify-37-05-a" name="ch43-screen-verify-37-05-a"></a>

![画面43-19a GPO の作成・リンクとバックアップ](../images/captures/VERIFY-43-05-a.png)

**画面43-19a**　GPO の作成・リンクとバックアップ

`Servers` OU にリンクした検証用 GPO（`Restore-Test`）をバックアップし、`Remove-GPO` で削除してから `Restore-GPO` で復元すると、[画面43-19a](#ch43-screen-verify-37-05-a)〜[画面43-19d](#ch43-screen-verify-37-05-d)のようになります（リンクと外部依存の仕組みは[2.6.3節](#ch43-restore-import-copy-59c7422)）。`Remove-GPO` は既定でこのドメインのリンクも削除します。[[12]](#ch43-ref-12) [画面43-19a](#ch43-screen-verify-37-05-a)は、`New-GPO | New-GPLink` の出力の `GpoId`（`2deec495-…`）と、バックアップの出力です。バックアップは `$b = Backup-GPO -Name Restore-Test -Path C:\GPOBackup-Restore` のように出力を変数 `$b` に入れ、`$b` を表示しています。`GpoId` は同じ `2deec495-…`、`Id`（Backup ID）は `f3ff72a3-…` と別です。バックアップの出力の `Id` を変数に取っておけば、バックアップのフォルダーの中のファイルを読まずに、後続の復元で対象のバックアップを指定できます。

<a id="ch43-screen-verify-37-05-b" name="ch43-screen-verify-37-05-b"></a>

![画面43-19b GPO を削除した後の Servers OU のリンク](../images/captures/VERIFY-43-05-b.png)

**画面43-19b**　GPO を削除した後の Servers OU のリンク

[画面43-19b](#ch43-screen-verify-37-05-b)は `Remove-GPO` の後の `Get-GPInheritance` で、`GpoLinks` は `GP-Servers-1`、`GP-Servers-2`、`Import-Dst`、`Copy-Src` となり、`Restore-Test` が消えています（ほかの GPO のリンクは残っています。`Import-Dst` と `Copy-Src` は[4.5.3節](#ch43-screen-verify-37-06-a-section)、[4.5.4節](#ch43-screen-verify-37-07-a-section)で使う GPO です）。

<a id="ch43-screen-verify-37-05-c" name="ch43-screen-verify-37-05-c"></a>

![画面43-19c 削除した GPO を復元した出力](../images/captures/VERIFY-43-05-c.png)

**画面43-19c**　削除した GPO を復元した出力

[画面43-19c](#ch43-screen-verify-37-05-c)は `Restore-GPO -BackupId $b.Id -Path C:\GPOBackup-Restore` の出力で、`Id` は削除前の `GpoId` と同じ `2deec495-…`、`UserVersion` は AD 0 / SysVol 0、`ComputerVersion` は AD 1 / SysVol 1であり、`CreationTime` と `ModificationTime` は復元した時刻（`2026/11/14 11:51:09`）です。続く `Get-GPInheritance` は、`$FormatEnumerationLimit = -1` を設定してあるので、`InheritedGpoLinks` が `...` で省略されずにすべて表示され、復元の直後の `GpoLinks` にも `Restore-Test` は現れません。

<a id="ch43-screen-verify-37-05-d" name="ch43-screen-verify-37-05-d"></a>

![画面43-19d 復元後の Servers OU の Linked Group Policy Objects タブ](../images/captures/VERIFY-43-05-d.png)

**画面43-19d**　復元後の Servers OU の Linked Group Policy Objects タブ

[画面43-19d](#ch43-screen-verify-37-05-d)は GPMC の `Servers` OU の `Linked Group Policy Objects` タブで、復元した `Restore-Test` は並んでいません。削除した GPO の復元は、同じ GPO ID で GPO を作り直す操作なので、`CreationTime` が復元の時刻になります。バージョン番号はバックアップのときの値（コンピューター側の設定1つ分）になっており、[2.6.4節](#ch43-restore-import-copy-7ca748a)で述べた、削除済みの GPO ではバックアップのバージョンを使うという説明に合います。[[8]](#ch43-ref-8) リンクは SOM 側にあってバックアップに含まれないので、GPO を復元しても戻りません。リンクの順序、強制、継承のブロックは、あらかじめ別に記録しておく必要があります。

<a id="ch43-observe-restore-gpo-keeps-link" name="ch43-observe-restore-gpo-keeps-link"></a>

#### 4.5.2 Restore-GPO で設定値が復元され OU へのリンクが維持されることを確認する

ドメインコントローラー（または RSAT を導入した管理端末）の PowerShell で、試験用 OU にリンクした既存 GPO を削除せずにそのまま `Restore-GPO` で過去の状態へ切り戻します。設定値がバックアップ時点へ戻る一方で、OU 側のリンク（`LinkCount=1`）は維持されることを確認します（仕組みは[2.6.1節](#ch43-restore-import-copy-4d89546)と[2.6.3節](#ch43-restore-import-copy-59c7422)）。

> [!WARNING]
> 試験用の OU と GPO を作成・編集・復元したうえで削除するため、GPO の作成・復元権限と対象 OU の管理権限が必要です。本番オブジェクトを含まない `OU=Tests` 配下で実行し、終了時に一時 GPO・OU・バックアップフォルダーを削除して元の状態に戻してください。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'RestoreTestOU' -Path $base -ProtectedFromAccidentalDeletion:$false
$ou = "OU=RestoreTestOU,$base"
$bk = "$env:TEMP\GPOBackup-RestoreTest"
New-Item -ItemType Directory -Force $bk | Out-Null
New-GPO -Name 'TestGpo-Restore' | Out-Null
try {
    New-GPLink -Name 'TestGpo-Restore' -Target $ou | Out-Null
    Set-GPRegistryValue -Name 'TestGpo-Restore' -Key 'HKLM\Software\Contoso\Test' -ValueName 'V1' -Type String -Value 'Orig' | Out-Null
    $b = Backup-GPO -Name 'TestGpo-Restore' -Path $bk
    "Backup ID: $($b.Id)"
    Set-GPRegistryValue -Name 'TestGpo-Restore' -Key 'HKLM\Software\Contoso\Test' -ValueName 'V1' -Type String -Value 'Modified' | Out-Null
    "Before Restore: $((Get-GPRegistryValue -Name 'TestGpo-Restore' -Key 'HKLM\Software\Contoso\Test' -ValueName 'V1').Value)"
    Restore-GPO -Name 'TestGpo-Restore' -Path $bk | Out-Null
    "After Restore : $((Get-GPRegistryValue -Name 'TestGpo-Restore' -Key 'HKLM\Software\Contoso\Test' -ValueName 'V1').Value) / LinkCount=$((Get-GPInheritance -Target $ou).GpoLinks.Count)"
} finally {
    Remove-GPO -Name 'TestGpo-Restore' -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
    Remove-Item $bk -Recurse -Force -ErrorAction SilentlyContinue
}
```

<a id="ch43-screen-verify-37-12" name="ch43-screen-verify-37-12"></a>

![画面43-20 一時 GPO の Backup-GPO・値変更・Restore-GPO 後の設定復元と LinkCount 維持](../images/captures/VERIFY-43-12.png)

**画面43-20**　一時 GPO の Backup-GPO・値変更・Restore-GPO 後の設定復元と LinkCount 維持

[画面43-20](#ch43-screen-verify-37-12)では、バックアップ取得後に `Before Restore: Modified` へ変更したレジストリ値が、`Restore-GPO` の実行によって `After Restore : Orig` へ切り戻され、同時に OU の `LinkCount=1` がそのまま残っています。[4.5.1節](#ch43-screen-verify-37-05-a-section)で GPO 本体を一度削除してから復元したときは削除時にリンクも消えたため未リンクになりましたが、既存 GPO を削除せずに復元する場合は GPO ID が同じまま維持されるため、SOM 側の既存リンクが引き続き有効になります。

<a id="ch43-screen-verify-37-06-a-section" name="ch43-screen-verify-37-06-a-section"></a>

#### 4.5.3 Import 前の宛先 GPO の設定・許可・Id

<a id="ch43-screen-verify-37-06-a" name="ch43-screen-verify-37-06-a"></a>

![画面43-21a Import 前の宛先 GPO の設定・許可・Id](../images/captures/VERIFY-43-06-a.png)

**画面43-21a**　Import 前の宛先 GPO の設定・許可・Id

移行元の GPO `Import-Src`（Application の `MaxSize` を 32768）のバックアップを、`Import-Dst`（System の `MaxSize` を 16384、`Servers` OU にリンクしフィルターは `Sales-Users` と `Workstation-Only`）へ `Import-GPO` で取り込みます。その前後で `Get-GPRegistryValue` と `Get-GPPermission` を実行した結果が[画面43-21a](#ch43-screen-verify-37-06-a)〜[画面43-21c](#ch43-screen-verify-37-06-c)です（仕組みは[2.6.6節](#ch43-restore-import-copy-e68cdf4)）。[画面43-21a](#ch43-screen-verify-37-06-a)の Import 前では、`Import-Dst` に System の `MaxSize` 16384 だけがあり、Application はありません。`Get-GPPermission` の表では `Sales-Users` が `GpoApply`、`Domain Computers` と `ENTERPRISE DOMAIN CONTROLLERS` が `GpoRead`、`Domain Admins`・`Enterprise Admins`・`SYSTEM` が `GpoEditDeleteModifySecurity` であり、`Id` は `ba32c83d-…` です。

<a id="ch43-screen-verify-37-06-b" name="ch43-screen-verify-37-06-b"></a>

![画面43-21b Import-GPO の出力](../images/captures/VERIFY-43-06-b.png)

**画面43-21b**　Import-GPO の出力

[画面43-21b](#ch43-screen-verify-37-06-b)は、`Backup-GPO` で `Import-Src` をバックアップした後に `Import-GPO -BackupGpoName 'Import-Src' -TargetName 'Import-Dst'` を実行した出力で、`Id` は `ba32c83d-…` のまま、`WmiFilter` は `Workstation-Only` のままです。

<a id="ch43-screen-verify-37-06-c" name="ch43-screen-verify-37-06-c"></a>

![画面43-21c Import 後の宛先 GPO の設定・許可・Id](../images/captures/VERIFY-43-06-c.png)

**画面43-21c**　Import 後の宛先 GPO の設定・許可・Id

[画面43-21c](#ch43-screen-verify-37-06-c)は Import 後で、Application の `MaxSize` 32768 だけになり、System の `MaxSize` は消えました。許可の表と `Id` は前と同じです。

<a id="ch43-screen-verify-37-06-d" name="ch43-screen-verify-37-06-d"></a>

![画面43-21d Import 後の宛先 GPO の Scope タブ](../images/captures/VERIFY-43-06-d.png)

**画面43-21d**　Import 後の宛先 GPO の Scope タブ

[画面43-21d](#ch43-screen-verify-37-06-d)は Import 後の GPMC の `Scope` タブで、リンクは `Servers`、`Security Filtering` は `Sales-Users`、WMI フィルターは `Workstation-Only` のままです。Import は設定の追加ではなく置き換えで、宛先にだけあった System の設定は消えます。GPO ID、許可、リンク、フィルターは宛先のまま残る [[2]](#ch43-ref-2) ので、取り込んだ設定は宛先の範囲（この例では `Sales-Users` かつ WMI フィルターに合うもの）に適用され、移行元の範囲は持ち込まれません。`-BackupGpoName` で名前を指定したので、`Import-Src` の最新のバックアップが使われます。[[16]](#ch43-ref-16)

<a id="ch43-screen-verify-37-07-a-section" name="ch43-screen-verify-37-07-a-section"></a>

#### 4.5.4 Copy-GPO の出力（コピー元とコピー先の Id）

<a id="ch43-screen-verify-37-07-a" name="ch43-screen-verify-37-07-a"></a>

![画面43-22a Copy-GPO の出力（コピー元とコピーの Id）](../images/captures/VERIFY-43-07-a.png)

**画面43-22a**　Copy-GPO の出力（コピー元とコピーの Id）

コピー元の GPO `Copy-Src`（`Servers` OU にリンク、フィルターは `Sales-Users` と `Workstation-Only`）を `Copy-GPO` で同じドメインに 2回コピーし（`Copy-Dst1` は `-CopyAcl` なし、`Copy-Dst2` はあり）、`Get-GPPermission` で許可を比べると、[画面43-22a](#ch43-screen-verify-37-07-a)〜[画面43-22c](#ch43-screen-verify-37-07-c)のようになります（仕組みは[2.6.8節](#ch43-restore-import-copy-225faa2)）。[画面43-22a](#ch43-screen-verify-37-07-a)は `Copy-GPO` の出力で、コピーの `Id` は `342dc011-…`、コピー元の `Id` は `d40d12e3-…` と別です。

<a id="ch43-screen-verify-37-07-b" name="ch43-screen-verify-37-07-b"></a>

![画面43-22b コピー元と -CopyAcl なしのコピーの許可](../images/captures/VERIFY-43-07-b.png)

**画面43-22b**　コピー元と -CopyAcl なしのコピーの許可

[画面43-22b](#ch43-screen-verify-37-07-b)は、`Get-GPPermission` で取得した `Copy-Src` と `Copy-Dst1` の `Trustee`・`Permission` の比較です。`Copy-Src` では `Sales-Users` が `GpoApply`、Domain Computers と ENTERPRISE DOMAIN CONTROLLERS が `GpoRead`、Domain Admins・Enterprise Admins・SYSTEM が `GpoEditDeleteModifySecurity` を持っています。これに対し、`-CopyAcl` なしの `Copy-Dst1` では Authenticated Users が `GpoApply` になるなど新規 GPO の既定の許可へ戻り、`Sales-Users` と Domain Computers の行は引き継がれていません。

<a id="ch43-screen-verify-37-07-c" name="ch43-screen-verify-37-07-c"></a>

![画面43-22c -CopyAcl を付けたコピーの許可](../images/captures/VERIFY-43-07-c.png)

**画面43-22c**　-CopyAcl を付けたコピーの許可

[画面43-22c](#ch43-screen-verify-37-07-c)は `-CopyAcl` を付けた `Copy-Dst2`（`Id` は `c2aaa3af-…`）で、委任は `Copy-Src` と同じ 6行です。

<a id="ch43-screen-verify-37-07-d" name="ch43-screen-verify-37-07-d"></a>

![画面43-22d コピーした GPO の Scope タブ](../images/captures/VERIFY-43-07-d.png)

**画面43-22d**　コピーした GPO の Scope タブ

[画面43-22d](#ch43-screen-verify-37-07-d)は GPMC の `Copy-Dst1` の `Scope` タブです。リンクは空（未リンク）、`Security Filtering` は Authenticated Users、WMI フィルター欄は `Workstation-Only` となっており、`Copy-Src` と同じフィルターが残っています。Copy は新しい GPO ID の未リンクの GPO を作る操作です。`-CopyAcl` なしでは新しい GPO の既定の許可になり Authenticated Users に Apply が付くため、そのままリンクすると、`Sales-Users` に限っていた設定が、認証されたすべてのユーザーとコンピューター（WMI フィルターに合うもの）に及びます。`-CopyAcl` を付ければ `Copy-Src` の許可を引き継げます。[[2]](#ch43-ref-2) 同じドメイン内のコピーであるため WMI フィルターの関連付けは引き継がれ、リンクすると `Copy-Src` とは別の GPO として処理されます。

<a id="ch43-observe-migration-table" name="ch43-observe-migration-table"></a>

### 4.6 移行テーブルで変換された参照を確認する

移行テーブル（[2.7節](#ch43-migration-table)）に記録した対応付けと、移行先の GPO に保存された参照を照合します。

<a id="ch43-screen-verify-37-08-a-section" name="ch43-screen-verify-37-08-a-section"></a>

#### 4.6.1 Populate from Backup で抽出した直後の移行テーブル

<a id="ch43-screen-verify-37-08-a" name="ch43-screen-verify-37-08-a"></a>

![画面43-23a Populate from Backup で抽出した直後の移行テーブル](../images/captures/VERIFY-43-08-a.png)

**画面43-23a**　Populate from Backup で抽出した直後の移行テーブル

「Allow log on locally」（`SeInteractiveLogonRight`）に営業利用者グループ（`Sales-Users`）を加えた GPO `Mig-Src` のバックアップから、Migration Table Editor（`Group Policy Objects` の右クリックの `Open Migration Table Editor`）の `Tools`→`Populate from Backup` で参照を抽出すると、[画面43-23a](#ch43-screen-verify-37-08-a)のようになります（不完全なマッピングの確認は[2.7.4節](#ch43-migration-table-5d13bfd)）。一覧には `Administrators`（`Free Text or SID`）と `Sales-Users@<ドメイン名>`（`Domain Global Group`）の2行があり、`Destination Name` はどちらも `<Same As Source>` です。

<a id="ch43-screen-verify-37-08-b" name="ch43-screen-verify-37-08-b"></a>

![画面43-23b 宛先の名前を編集した移行テーブル](../images/captures/VERIFY-43-08-b.png)

**画面43-23b**　宛先の名前を編集した移行テーブル

[画面43-23b](#ch43-screen-verify-37-08-b)では、2行目の `Destination Name` を宛先グループ（`Sales-Admins@<ドメイン名>`）に編集してあります。

<a id="ch43-screen-verify-37-08-c" name="ch43-screen-verify-37-08-c"></a>

![画面43-23c 保存した.migtable ファイルの中身](../images/captures/VERIFY-43-08-c.png)

**画面43-23c**　保存した.migtable ファイルの中身

[画面43-23c](#ch43-screen-verify-37-08-c)は、保存した `C:\GPOBackup-08\mig1.migtable`（UTF-16の XML）を `Get-Content` で読んだもので、`Mapping` が2つあり、1つ目は `Type` が `Unknown`、`Source` が `Administrators`、`DestinationSameAsSource`、2つ目は `Type` が `GlobalGroup`、`Source` が `Sales-Users@<ドメイン名>`、`Destination` が `Sales-Admins@<ドメイン名>` です。MTE の型の表示（`Free Text or SID`、`Domain Global Group`）が、XML では `Unknown`、`GlobalGroup` になっています。

<a id="ch43-screen-verify-37-08-d" name="ch43-screen-verify-37-08-d"></a>

![画面43-23d 取り込み後の GPO のユーザー権利の割り当て](../images/captures/VERIFY-43-08-d.png)

**画面43-23d**　取り込み後の GPO のユーザー権利の割り当て

[画面43-23d](#ch43-screen-verify-37-08-d)は、`Import-GPO ... -MigrationTable ... -CreateIfNeeded` で作られた `Mig-Dst`（`Id` は `24522518-…`）を `Get-GPOReport` の XML で読んだ結果で、`SeInteractiveLogonRight` のメンバーは宛先の `Sales-Admins` と `BUILTIN\Administrators` であり、`Sales-Users` が置き換わっています。`<Same As Source>`（XML の `DestinationSameAsSource`）の行はそのまま残り、宛先を指定した行だけが置き換わります。置き換えは取り込みのときに宛先の GPO へ書き込まれるもので、端末が表を読むわけではありません（[2.7.2節](#ch43-migration-table-f274d95)）。宛先のグループは、事前に存在している必要があります。[[2]](#ch43-ref-2)

<a id="ch43-gpmc-diagnosis" name="ch43-gpmc-diagnosis"></a>

### 4.7 GPMC で分かる管理操作の失敗を確認する

GPMC の障害は、どの経路で、どの操作が失敗したかによって原因が分かれます。接続、編集、バックアップ、取り込み後の権限と機能、結果の時系列の順に切り分けてください。

<a id="ch43-gpmc-diagnosis-a4de11d" name="ch43-gpmc-diagnosis-a4de11d"></a>

#### 4.7.1 GPMC が接続できない

GPMC に接続できないときは、まず [Domain Name System](../GLOSSARY.md#term-dns)（DNS）によるドメイン名の解決、対象の DC、認証、LDAP、SYSVOL の SMB を確認してください。これらは、GPMC が GPO の一覧や設定を読む経路です。Results だけが失敗するなら、対象端末の WMI/RPC、権限、ファイアウォールを中心に調べてください。GPO の一覧の表示、Settings の取得、バックアップ、リモート Results は、LDAP・SMB・WMI といった異なる経路を使うので、1つが成功しても、全経路が健全だとはいえません。

```powershell
# 管理端末から対象 DC の LDAP(389)・SMB(445) 到達性と GPO 読み取りを確認する
Test-NetConnection -ComputerName 'dc01.ad.example.com' -Port 389
Test-NetConnection -ComputerName 'dc01.ad.example.com' -Port 445
Get-GPO -All -Server 'dc01.ad.example.com' | Select-Object -First 1 DisplayName, Id
```

<a id="ch43-gpmc-diagnosis-eeff55d" name="ch43-gpmc-diagnosis-eeff55d"></a>

#### 4.7.2 編集できないが適用は続く

Central Store の ADMX と ADML が不整合になる、名前空間が重複する、製品の定義が欠落するといった場合、GPO の編集画面が開けなくなることがあります。このとき、対象端末は既存の Registry.pol を読んで適用し続けることがあります。編集できないのは定義が読めないためで、設定が失われたわけではありません。修復のために GPO を削除すると、表示だけの障害が設定の消失にまで広がるおそれがあります。[[6]](#ch43-ref-6)

```powershell
# Central Store 上の ADMX 件数と、対象 GPO の設定の実際の値が残っていることを確認する
Get-ChildItem '\\ad.example.com\SYSVOL\ad.example.com\Policies\PolicyDefinitions' -Filter *.admx -ErrorAction SilentlyContinue | Measure-Object
```

<a id="ch43-gpmc-diagnosis-3dbf73c" name="ch43-gpmc-diagnosis-3dbf73c"></a>

#### 4.7.3 バックアップの一部失敗

バックアップの一部が失敗したときは、GPC の Read、GPT への Read、保存先への Write、ディスク容量、共有の可用性を確認してください。それぞれ、AD DS（LDAP）、SYSVOL（SMB）、保存先（SMB）の経路に当たります。複製の途中に別の DC を参照した場合は、設定とバージョン番号の状態が期待と異なることがあります。成功した件数と失敗した GPO を記録し、既存のバックアップの内容を壊さずに、失敗した対象だけを再収集してください。

```powershell
# 全 GPO 数と SYSVOL 共有への到達性を確認する（一括バックアップの件数比較は 4.4.2 節）
(Get-GPO -All -Server 'dc01.ad.example.com').Count
Test-Path '\\dc01.ad.example.com\SYSVOL\ad.example.com\Policies'
```

<a id="ch43-gpmc-diagnosis-f276253" name="ch43-gpmc-diagnosis-f276253"></a>

#### 4.7.4 取り込み後に権限が違う

取り込み後に許可が違うときは、まず、どの操作を使ったかを確認してください。Import は宛先の DACL を維持し、Copy は DACL を引き継ぐかを選べ、Restore はバックアップ時点の DACL を復元します（[2.6.9節](#ch43-restore-import-copy-d4a8048)の表）。この違いを知らないと、許可が意図とは別の状態になっていても原因が分かりません。Migration Table の内容だけでなく、どの操作で許可の保持を選んだかを記録してください。MS16-072の Read 要件は移行後でも必要で、コンピューターの Read が欠けると、ユーザーの GPO を取得できなくなります。

```powershell
# 例示の GPO 名は確認対象の名前に置き換える
Get-GPPermission -Name 'Default Domain Policy' -All |
    Select-Object @{N='Trustee';E={$_.Trustee.Name}}, Permission |
    Format-Table -AutoSize
```

<a id="ch43-gpmc-diagnosis-359b045" name="ch43-gpmc-diagnosis-359b045"></a>

#### 4.7.5 取り込み後に機能が動かない

取り込み後に機能が動かないときは、GPO の未リンク、WMI フィルターの未関連付け、ユーザー側・コンピューター側設定の無効化、旧 SID の残存、外部 UNC への到達不能、CSE の未導入、対象 OS の未対応、同期反映待ちという要因に分けて調べてください。GPO のコピー成功と対象端末での処理成功は、別の段階だからです。

移行の受け入れ確認では、元と宛先の GPO レポートで設定を照合し、次に宛先の OU でリンク順、フィルター、読み取り・適用の委任を調べてください。最後に試験端末の Results で、必要な対象に届き、対象外の端末には届かないことを確かめてください。バックアップから設定が戻ったことと、どの端末に適用されるかを戻せたことは別です。移行前の記録には、バックアップ ID だけでなく、リンク先の OU とリンクの順序も残してください。

```powershell
# 対象 GPO のリンク先と WMI フィルターの関連付けを XML レポートから抽出する
(Get-GPOReport -Name 'Default Domain Policy' -ReportType Xml) -split '\r?\n' |
    Select-String -Pattern '<LinksTo>|<SOMName>|<FilterName>'
```

<a id="ch43-gpmc-diagnosis-524d5bb" name="ch43-gpmc-diagnosis-524d5bb"></a>

#### 4.7.6 結果を時系列で確認する

結果を時系列で確認するときは、対象端末の System ログと `Microsoft-Windows-GroupPolicy/Operational` ログで、ActivityID をたどります。GPMC のレポートの時刻、端末の処理の時刻、編集・復元の時刻、参照した DC をそろえて見ます。そろえないと、再取得した Results が古い処理の記録を表示していても気づけません。そのうえで、CSE 固有のログと実際の設定値で裏付けます。[[7]](#ch43-ref-7)

```powershell
# 対象端末で GroupPolicy/Operational ログの直近イベントと ActivityId を確認する
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-GroupPolicy/Operational'; Id = 4000,4001,8000,8001 } -MaxEvents 10 |
    Select-Object TimeCreated, Id, ActivityId
```

<a id="ch43-summary" name="ch43-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| OU 配下のリンクと Group Policy Objects 配下の GPO 本体は、削除したときの影響がどう違うか | リンクの削除はその OU への適用を外すだけで GPO 本体は残りますが、GPO 本体の削除は同じドメイン内の全リンクを消し、別ドメインのリンクも参照不能にします。 | [2.2節](#ch43-console-tree)、[4.2節](#ch43-observe-console-tree) |
| GPMC の表示や編集結果が、別の DC から見た内容と食い違うことがあるのはなぜか | GPMC は既定で PDC エミュレーターに接続して読み書きするため、AD DS 複製と DFSR が他 DC へ完了するまでは DC ごとに見える版が異なり得ます。 | [2.3節](#ch43-dc-selection)、[3.1節](#ch43-management-paths) |
| ユーザー限定 GPO で Domain Computers を Security Filtering ではなく Delegation タブの Read に追加するのはなぜか | MS16-072 で必要なコンピューターの読み取り権だけを付与し、Apply Group Policy 権まで付いてコンピューター設定が全端末へ適用されるのを防ぐためです。 | [2.4節](#ch43-management-rights)、[4.3節](#ch43-observe-management-rights) |
| 同じ GPO を複数回バックアップしたとき、GPO ID と Backup ID はどう変わり、何が保存対象外になるか | GPO ID は不変で、Backup ID だけが毎回新しい GUID として発行されます。OU のリンク、WMI フィルター本体、Central Store はバックアップに含まれないため別に管理します。 | [2.5節](#ch43-backup-scope)、[4.4節](#ch43-observe-backup-scope) |
| Restore・Import・Copy で、宛先の GPO ID と DACL の扱いはどう違うか | Restore は元の GPO ID とバックアップ時点の DACL を復元し、Import は宛先の GPO ID と DACL を維持して設定だけを置換し、Copy は新しい GPO ID を発行して DACL の引継ぎ有無を選択します。 | [2.6節](#ch43-restore-import-copy)、[4.5節](#ch43-observe-restore-import-copy) |
| Migration Table を使って Import しても書き換わらない参照にはどのようなものがあるか | 管理用テンプレートの文字列値に書いたパスやドメイン名、スクリプト本文の内部で参照する共有名、GPO 外のリンクや WMI フィルター本体は自動変換されません。 | [2.7節](#ch43-migration-table)、[4.6節](#ch43-observe-migration-table) |
| GPMC の Results と Modeling は、処理場所と得られる結果がどう違うか | Results は対象端末から実際の適用履歴を取得し、Modeling は DC 上で仮定の条件から適用結果を試算します。どちらも端末の設定を更新する操作ではありません。 | [2.8節](#ch43-results-modeling)、[3.1.4節](#ch43-management-paths-f398d02) |
| GPMC で接続・編集・バックアップ・移行の障害が起きたとき、どこを切り分けるか | LDAP／SMB／WMI の経路差、ADMX／ADML の表示層と Registry.pol 実体の分離、操作種別ごとの DACL 変化、および端末の Operational ログの時系列を確認します。 | [2.9節](#ch43-observations)、[4.7節](#ch43-gpmc-diagnosis) |

<a id="ch43-related" name="ch43-related"></a>

| 章 | 本章との関係 |
| --- | --- |
| [第42章](42-core-group-policy.md#ch42-overview) | グループポリシーの取得・優先順位・適用の基盤 |
| [第44章](44-gpo-editor.md#ch44-overview) | GPO を開いて個々の設定値を編集するグループポリシー管理エディター |
| [第45章](45-rsop.md#ch45-overview) | Results と Modeling を含む RSoP の詳細 |
| [第41章](41-administrative-delegation.md#ch41-overview) | GPO のリンクや編集権限の委任 |
| [第34章](34-security-principals.md#ch34-overview) | セキュリティプリンシパルの扱い |
| [第46章](46-administrative-templates.md#ch46-overview) | Central Store と管理用テンプレート |
| [第70章](70-troubleshooting-diagnostics.md#ch70-overview) | 症状からの横断切り分け |

<a id="ch43-references" name="ch43-references"></a>

## 参考資料

- [1] <a id="ch43-ref-1" name="ch43-ref-1"></a>Microsoft Learn, Group Policy Management Console。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-management-console
- [2] <a id="ch43-ref-2" name="ch43-ref-2"></a>Microsoft Learn, Back up, restore, migrate, and copy Group Policy Objects。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-backup-restore
- [3] <a id="ch43-ref-3" name="ch43-ref-3"></a>Microsoft Learn, Group Policy Modeling and Group Policy Results。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-modeling-results
- [4] <a id="ch43-ref-4" name="ch43-ref-4"></a>Microsoft Learn, Group Policy processing。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-processing
- [5] <a id="ch43-ref-5" name="ch43-ref-5"></a>Microsoft Learn, Can't apply user Group Policy settings if computer objects don't have GPO Read permissions。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/cannot-apply-user-gpo-when-computer-objects-dont-have-read-permissions
- [6] <a id="ch43-ref-6" name="ch43-ref-6"></a>Microsoft Learn, How to create and manage the Central Store, KB3087759。https://learn.microsoft.com/en-us/troubleshoot/windows-client/group-policy/create-and-manage-central-store
- [7] <a id="ch43-ref-7" name="ch43-ref-7"></a>Microsoft Learn, Applying Group Policy troubleshooting guidance。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/applying-group-policy-troubleshooting-guidance
- [8] <a id="ch43-ref-8" name="ch43-ref-8"></a>How Group Policy Management Console Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc756808(v=ws.10)
- [9] <a id="ch43-ref-9" name="ch43-ref-9"></a>Microsoft Learn, GroupPolicy PowerShell モジュール。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/?view=windowsserver2025-ps
- [10] <a id="ch43-ref-10" name="ch43-ref-10"></a>Microsoft Learn, Use Resultant Set of Policy logging, RSoP 表示範囲の免責事項。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/use-resultant-set-of-policy-logging
- [11] <a id="ch43-ref-11" name="ch43-ref-11"></a>Microsoft Learn, GPMC or Import-GPO cmdlet fails to restore a GPO from backup。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/gpmc-import-gpo-fails-restore-gpo-backup
- [12] <a id="ch43-ref-12" name="ch43-ref-12"></a>Microsoft Learn, Remove-GPO。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/remove-gpo?view=windowsserver2025-ps
- [13] <a id="ch43-ref-13" name="ch43-ref-13"></a>Microsoft Learn, "Permissions for this GPO in the SYSVOL folder are inconsistent with those in Active Directory" message when you run GPMC。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/permissions-this-gpo-inconsistent
- [14] <a id="ch43-ref-14" name="ch43-ref-14"></a>Microsoft Learn, Check Group Policy Infrastructure Status（Windows Server 2012 R2/2012）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/jj134176(v=ws.11)
- [15] <a id="ch43-ref-15" name="ch43-ref-15"></a>Microsoft Learn, Invoke-GPUpdate。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/invoke-gpupdate?view=windowsserver2025-ps
- [16] <a id="ch43-ref-16" name="ch43-ref-16"></a>Microsoft Learn, Import-GPO。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/import-gpo?view=windowsserver2025-ps
- [17] <a id="ch43-ref-17" name="ch43-ref-17"></a>Microsoft Learn, Security identifiers。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-security-identifiers
- [18] <a id="ch43-ref-18" name="ch43-ref-18"></a>Microsoft Learn, Set-GPLink。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/set-gplink?view=windowsserver2025-ps
- [19] <a id="ch43-ref-19" name="ch43-ref-19"></a>Microsoft Learn, Force a Remote Group Policy Refresh (GPUpdate)（Windows Server 2012 R2/2012）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/jj134201(v=ws.11)
- [20] <a id="ch43-ref-20" name="ch43-ref-20"></a>Microsoft Learn, ms-WMI-Som class。https://learn.microsoft.com/en-us/windows/win32/adschema/c-mswmi-som
- [21] <a id="ch43-ref-21" name="ch43-ref-21"></a>Microsoft Learn, Policy CSP - ADMX_GroupPolicy（GPDCOptions）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy#gpdcoptions
- [22] <a id="ch43-ref-22" name="ch43-ref-22"></a>Microsoft Learn, Copy-GPO。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/copy-gpo?view=windowsserver2025-ps
- [23] <a id="ch43-ref-23" name="ch43-ref-23"></a>Microsoft Learn, IGPMGPO::CopyTo method (gpmgmt.h)。https://learn.microsoft.com/en-us/windows/win32/api/gpmgmt/nf-gpmgmt-igpmgpo-copyto
- [24] <a id="ch43-ref-24" name="ch43-ref-24"></a>Microsoft Learn, IGPMGPO::Import method (gpmgmt.h)。https://learn.microsoft.com/en-us/windows/win32/api/gpmgmt/nf-gpmgmt-igpmgpo-import
- [25] <a id="ch43-ref-25" name="ch43-ref-25"></a>Microsoft Learn, New-GPO。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/new-gpo?view=windowsserver2025-ps

[前の章：第42章](42-core-group-policy.md)｜[目次](../README.md#章一覧)｜[次の章：第44章](44-gpo-editor.md)
