# gMSA と dMSA の仕組み

[前の章：第34章](34-security-principals.md)｜[目次](../README.md#章一覧)｜[次の章：第36章](36-security-identifiers.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。Standalone Managed Service Account（sMSA）とグループ管理サービスアカウント（gMSA）は Windows Server 2016／2019／2022 および Windows クライアントとの違いも扱います。委任された管理サービスアカウント（dMSA）は Windows Server 2025 以降を対象とします[[1]](#ch35-ref-1)[[2]](#ch35-ref-2)[[3]](#ch35-ref-3)。

<a id="ch35-key-points" name="ch35-key-points"></a>

**この章のキーポイント**

- 従来のユーザー アカウントでサービスを動かす構成では、手動のパスワード配布と同期漏れが避けられません。そのため Active Directory（AD）は、パスワードの生成・更新を Windows に任せる管理されたサービス アカウントを用意しています。[sMSA](../GLOSSARY.md#term-smsa) は 1台で使い、グループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）は許可した複数のホストで同じアカウントを共有できます。
- gMSA のパスワードは[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）が計算し、取得を許可されたホストに返します。ホストでサービスが起動することと、クライアントが正しい[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）で認証できることは別の条件であり、それぞれ確かめる必要があります。
- Windows Server 2025 の委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）はサービスの資格情報の利用をホストの身元に結び付けます。既存のサービス アカウントから移行する場合は、利用ホストの学習期間と SPN・委任設定の引き継ぎが必要です。

**目次**

- [1. 概要：gMSA と dMSA とは何か、gMSA と dMSA が解決する課題](#ch35-overview)
  - [1.1 gMSA と dMSA とは何か](#ch35-overview-1921a77)
  - [1.2 複数ホスト対応の gMSA と移行対応の dMSA が解決する課題](#ch35-ov-why)
  - [1.3 全体像](#ch35-ov-flow)
- [2. 基本：gMSA と dMSA を成り立たせる仕組み](#ch35-basics)
  - [2.1 サービス アカウントが抱える課題](#ch35-service-password-management)
  - [2.2 管理されたサービス アカウントの種類](#ch35-managed-account-types)
  - [2.3 gMSA の仕組み](#ch35-gmsa-password-and-hosts)
  - [2.4 gMSA の作成とサービスでの使用](#ch35-gmsa-deployment)
  - [2.5 dMSA の仕組み](#ch35-dmsa-host-identity)
  - [2.6 旧サービス アカウントから dMSA への移行](#ch35-dmsa-migration)
  - [2.7 状態の確認に使う値とコマンド](#ch35-observations)
- [3. 詳細：セキュリティ境界・バージョン差・パスワード更新とパラメータ](#ch35-details)
  - [3.1 セキュリティの境界](#ch35-managed-account-security)
  - [3.2 バージョンによる違い](#ch35-version-differences)
  - [3.3 現在と前のパスワード](#ch35-gmsa-password-and-hosts-7ec2bda)
  - [3.4 更新の間隔と暗号の種類](#ch35-gmsa-password-and-hosts-af56edb)
  - [3.5 設定値・既定値・上限の一覧](#ch35-values-and-limits)
- [4. 実機で確かめる：gMSA・dMSA の取得許可・移行状態・イベントの動作と設定による違い](#ch35-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch35-ho-tools)
  - [4.2 gMSA の取得許可と KDS ルート キーの状態を確認する](#ch35-observe-gmsa-password-and-hosts)
  - [4.3 gMSA がタスクの実行主体になっていることを確認する](#ch35-observe-gmsa-deployment)
  - [4.4 dMSA の移行状態と SPN の登録先を確認する](#ch35-observe-dmsa-migration)
  - [4.5 dMSA の移行状況をイベントで確認する](#ch35-dmsa-migration-c778204)
  - [4.6 RODC 配下で dMSA を利用する前提属性を確認する](#ch35-observe-rodc-os-version-dmsa)
  - [4.7 起動や認証に失敗した段階を確認する](#ch35-service-account-diagnosis)
- [まとめ](#ch35-summary)
- [参考資料](#ch35-references)

<a id="ch35-overview" name="ch35-overview"></a>

## 1. 概要：gMSA と dMSA とは何か、gMSA と dMSA が解決する課題

<a id="ch35-overview-1921a77" name="ch35-overview-1921a77"></a>

### 1.1 gMSA と dMSA とは何か

Windows のサービスやスケジュール タスクは、人間のユーザーとは独立した実行主体で動作します（[第34章](34-security-principals.md#ch34-overview)）。その資格情報（パスワード）の生成と定期更新を AD と Windows に任せる専用の[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)が、gMSA と dMSA です[[1]](#ch35-ref-1)[[2]](#ch35-ref-2)。

gMSA は、キー配布サービス（KDS）のルート キーを用いて DC が管理パスワードを計算し、取得を許可された複数のホストへ配布する仕組みです[[1]](#ch35-ref-1)[[5]](#ch35-ref-5)。dMSA は Windows Server 2025 で導入されました。サービスの認証をホストの身元に結び付け、事前の棚卸しと学習期間を経ることで、従来の[ドメイン](../GLOSSARY.md#term-domain) ユーザーで動いていたサービス アカウントを、サービスを止めずに段階的に移行できます[[2]](#ch35-ref-2)[[3]](#ch35-ref-3)。

gMSA と dMSA には次の 4つの特徴があります[[1]](#ch35-ref-1)[[2]](#ch35-ref-2)[[3]](#ch35-ref-3)[[5]](#ch35-ref-5)。

| 特徴 | 内容 |
| --- | --- |
| 自動パスワード管理 | 人がパスワードを決めず、DC と Windows が長いランダムなパスワードを生成し、既定 30日ごとに自動更新する |
| 複数ホストでの共有と認可 | `PrincipalsAllowedToRetrieveManagedPassword` で許可されたホストだけが DC から管理パスワードを取得できる |
| ホスト身元への結合（dMSA） | dMSA では指定したホスト自身の身元（コンピューター アカウント）と連携して [Kerberos](../GLOSSARY.md#term-kerberos) 認証を行い、旧アカウントのパスワードでの認証を停止する |
| 段階的な移行（dMSA） | 旧サービス アカウントと dMSA をリンクし、事前の棚卸しと利用ホストの学習期間を経たうえで、SPN と委任設定を引き継いでサービスを止めずに移行を完了できる |

gMSA と dMSA はパスワードの自動更新と許可ホストへの配布を成り立たせますが、ログオン権利・リソースのアクセス許可・SPN の設計や侵害されたホストからの保護は管理者が別に整える必要があります[[1]](#ch35-ref-1)[[2]](#ch35-ref-2)[[3]](#ch35-ref-3)[[4]](#ch35-ref-4)。

| 保証すること | 保証しないこと |
| --- | --- |
| パスワードの生成・自動更新と、更新前後の旧鍵保持による通信継続 | サービス起動に必要なログオン権利・リソースのアクセス許可・SPN の自動設計（管理者が設定する） |
| 許可されたホストだけに管理パスワードを返し、dMSA では旧アカウントのパスワード認証を無効化できること | 許可されたホスト自身が侵害された場合や、AD オブジェクトの変更権限が奪われた場合の保護 |
| dMSA の移行完了後も、旧アカウントを残すことでホスト側のサービス設定を変えずに dMSA へ解決できること | 移行期間中に一度も認証しなかったホストや、書き込み可能 DC に届かない[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）配下のホストの自動学習 |

gMSA と dMSA の仕組みは、次の作業で必要になります。

- 運用：gMSA の取得失敗やサービス起動失敗を KDS ルート キー・取得許可・ログオン権利・SPN の層で切り分ける、dMSA 移行イベント（307〜309・3085）を追う
- セキュリティ：パスワード固定のサービス アカウントを廃止し、dMSA 移行リンクの悪用（CVE-2025-53779）対策や許可ホスト範囲の最小化を設計する
- 移行と刷新：従来のユーザーのアカウントで動かすサービスから gMSA または Windows Server 2025 の dMSA へ安全に切り替える

<a id="ch35-ov-why" name="ch35-ov-why"></a>

### 1.2 複数ホスト対応の gMSA と移行対応の dMSA が解決する課題

gMSA と dMSA は、管理パスワードの自動計算・配布とホスト身元への結合によって、次の要件を満たします[[1]](#ch35-ref-1)[[2]](#ch35-ref-2)[[6]](#ch35-ref-6)。

- サービス アカウントのパスワードを手動で配布・同期する運用負担と、変更漏れによる停止や長期固定による漏えいリスクをなくすこと
- Web ファームやクラスターのように複数台のサーバーで同じサービス アカウントを使う構成に対応すること
- 既存のサービス アカウントを使っている多数のホストの設定を一斉に書き換えずに、安全に管理された主体へ移行すること

従来のドメイン ユーザーを使い続ける方式は、更新のたびに全ホストのサービス設定や [keytab](../GLOSSARY.md#term-keytab) を同期する必要があり、更新を止めれば漏えい時の危険が増します[[1]](#ch35-ref-1)。また、単一ホストに紐付く sMSA は、複数サーバーで同じサービス アカウントを共有する構成では使えません[[1]](#ch35-ref-1)。

[AD DS](../GLOSSARY.md#term-ad-ds) では、[フォレスト](../GLOSSARY.md#term-forest)共通の KDS ルート キーから書き込み可能な各 DC が同じ管理パスワードを独立計算して複数ホストへ配布する gMSA を提供しています[[1]](#ch35-ref-1)[[5]](#ch35-ref-5)。さらに Windows Server 2025 では、サービスの資格情報をホストの身元へ結び付け、旧アカウントからの移行を状態 `0`→`1`→`2` で段階的に進める dMSA が利用できます[[2]](#ch35-ref-2)[[3]](#ch35-ref-3)。

例外として、管理パスワードの自動化はサービスのログオン権利、リソースのアクセス許可、SPN の登録を代行しません[[1]](#ch35-ref-1)。また、dMSA 移行完了後もホスト側のサービス設定が旧アカウント名を参照し続けるため、無効化された旧アカウントは削除しないでください[[3]](#ch35-ref-3)[[4]](#ch35-ref-4)。書き込み可能 DC に到達できない RODC 配下のホストは自動学習されないため、事前の手動許可とキャッシュが必要です[[3]](#ch35-ref-3)。

この設計には、次の課題があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 手動パスワード運用の限界 | パスワードの配布と更新を自動化し、管理者の責務範囲を明確にする | 管理されたサービス アカウントによるパスワード管理と権限・SPN の分離 |
| 用途と構成に合う型の選択 | 単一ホスト・複数ホスト・旧アカウント移行の要件に応じて型を選ぶ | sMSA・gMSA・dMSA の役割と資格情報モデルの違い |
| 複数ホストへの安全なパスワード配布 | 書き込み可能な全 DC で同じパスワードを整合的に計算し、許可ホストだけに渡す | KDS ルート キー、`msDS-GroupMSAMembership`、現在と前のパスワード |
| サービス起動と Kerberos 認証の成立 | ホストへの導入から起動、SPN に基づくチケット復号までを成立させる | `Install-ADServiceAccount`、`Test-ADServiceAccount`、SPN 登録 |
| ホスト身元への結合と前提条件 | dMSA の導入要件と複数ホスト・新規作成の条件を満たす | Windows Server 2025 DC、`DelegatedMSAEnabled`、ホスト身元結合 |
| 既存アカウントからの段階移行 | 事前の棚卸しと学習期間で利用ホストを取りこぼさず、サービスを止めずに移行し、必要なら元へ戻す | 状態 `0`→`1`→`2` の段階移行、学習期間、Undo／Reset、RODC 事前設定 |

<a id="ch35-ov-flow" name="ch35-ov-flow"></a>

### 1.3 全体像

従来のドメイン ユーザーと管理されたサービス アカウント（gMSA・dMSA）で、Windows と管理者がそれぞれ何を行うかの分担を[図35-1](#figure-35-managed-service-accounts-07)に示します。

<a id="figure-35-managed-service-accounts-07" name="figure-35-managed-service-accounts-07"></a>

![図35-1 従来のアカウントと管理されたアカウントの分担](../images/35-managed-service-accounts-07.png)

**図35-1**　従来のアカウントと管理されたアカウントの分担

[図35-1](#figure-35-managed-service-accounts-07)のとおり、従来のドメイン ユーザーではパスワードの決定・全ホストへの配布・変更時の同期をすべて管理者が行うため、更新しなければ漏えいリスクが高まり、更新すれば停止や同期漏れが起きます。管理されたサービス アカウントではパスワードの決定と自動更新を Windows 側へ任せられますが、アクセス権限、SPN、そしてホスト自身の保護は引き続き管理者が設計・管理します。

<a id="ch35-basics" name="ch35-basics"></a>

## 2. 基本：gMSA と dMSA を成り立たせる仕組み

<a id="ch35-service-password-management" name="ch35-service-password-management"></a>

### 2.1 サービス アカウントが抱える課題

サービスは、利用者が入力したパスワードを毎回受け取って動くわけではありません。サービス コントロール マネージャー、アプリケーション プール、スケジュール タスク、製品固有の起動機構などが、サービス アカウントのコンテキストを作り、その主体でリソースへアクセスします。

従来のドメイン ユーザーをサービスに使うと、パスワードを設定した全ホストへ配布し、変更時に同期し、SPN と委任を保守する必要があります。パスワードを変更せずに長期保持すると漏えい時の危険が増え、変更すると起動設定や keytab の不一致で障害が出ます。サービス アカウントに Domain Admins を与えても、パスワードの配布と変更の問題は解決しません。そのパスワードが漏えいしたときの被害が、ドメイン全体に広がるだけです。

管理されたサービス アカウントは、Windows がパスワードの生成と更新を自動で行い、パスワードを使えるホストを認可し、サービスを Kerberos の主体として運用するための仕組みです。ただし、自動化されるのはパスワードの生成と更新だけです。そのアカウントに何を許すか（対象リソースの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）、ログオン権利）、SPN、アプリケーションの対応、ホストの保護、誰がそのアカウントを使えるかは、引き続き管理者が決めます。パスワードが自動で更新されても、サービスに必要最小限の権限しか与えていないことにはなりません。

<a id="ch35-observe-builtin-service-accounts-count" name="ch35-observe-builtin-service-accounts-count"></a>
<a id="ch35-observe-core-windows-services" name="ch35-observe-core-windows-services"></a>

#### 2.1.1 ホストの前提サービスと組み込みのサービス アカウントの表示

gMSA／dMSA を利用するホストでは、DC との[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)・時刻同期・イベント記録を行うサービス（`Netlogon`・`W32Time`・`EventLog`）が稼働している必要があります（リモートから管理コマンドを実行する場合は `WinRM` も確認します）。洗い出しでは、OS 組み込み主体（`LocalSystem`・`LocalService`・`NetworkService`）とドメイン ユーザー実行のサービスを分けます（[4.7.2節](#ch35-service-account-diagnosis-858b06e)）。

```powershell
Get-Service | Where-Object { $_.Name -match 'Netlogon|WinRM|W32Time|EventLog' } |
    Format-Table Name,Status,StartType -AutoSize
Get-CimInstance -ClassName Win32_Service |
    Where-Object { $_.StartName -match 'LocalSystem|LocalService|NetworkService' } |
    Group-Object StartName | Select-Object Name,Count | Format-Table -AutoSize
```

<a id="ch35-screen-verify-30-12" name="ch35-screen-verify-30-12"></a>

![画面35-1 ホストにおける主要基盤サービスの Status・StartType 一覧](../images/captures/VERIFY-35-12.png)

**画面35-1**　ホストにおける主要基盤サービスの Status・StartType 一覧

<a id="ch35-screen-verify-30-13" name="ch35-screen-verify-30-13"></a>

![画面35-2 Win32_Service の組み込みサービス アカウント別件数集計](../images/captures/VERIFY-35-13.png)

**画面35-2**　Win32_Service の組み込みサービス アカウント別件数集計

[画面35-1](#ch35-screen-verify-30-12)では、ホストが自身のコンピューター アカウントで DC と通信して管理パスワードを取得するために必要な `Netlogon`、Kerberos の時刻許容差に関わる `W32Time`、および診断ログを記録する `EventLog` が `Running` であることを確認しています。また[画面35-2](#ch35-screen-verify-30-13)のように OS 標準のサービスの大半は組み込み主体（`LocalSystem`・`NT AUTHORITY\LocalService`・`NT AUTHORITY\NetworkService`）で動いており、gMSA や dMSA への移行棚卸しでは、これらを除く「ドメイン ユーザーを `StartName` に指定しているサービスやタスク」を抽出して対象を絞ります。

さらに詳しく：[3.1 セキュリティの境界](#ch35-managed-account-security)

<a id="ch35-managed-account-types" name="ch35-managed-account-types"></a>

### 2.2 管理されたサービス アカウントの種類

[2.1節](#ch35-service-password-management)の課題に対して、Windows はパスワードの扱い方が違う3つの型を順に加えてきました。型ごとに、どのホストがパスワードを使えるか、旧アカウントとどう関係するかが違います。

<a id="ch35-managed-account-types-60a3787" name="ch35-managed-account-types-60a3787"></a>

#### 2.2.1 sMSA、gMSA、dMSA の違い

sMSA、gMSA、dMSA は、パスワードを使えるホストの範囲という資格情報モデルで区別されます。

| 型 | 基本用途 | パスワードを取得するホスト | 資格情報の利用モデル | 主な世代 |
|---|---|---|---|---|
| sMSA | 1つのホストに関連付ける管理サービス | 関連付けた 1台のホスト | 自動パスワード管理と SPN 管理 | Windows Server 2008 R2・Windows 7 で導入[[1]](#ch35-ref-1) |
| gMSA | 複数ホストで同じサービス アカウントを利用 | 取得を許可した複数のホスト | 許可ホストが DC から管理パスワードを取得 | Windows Server 2012 以降[[1]](#ch35-ref-1) |
| dMSA | ホスト身元に結び付く新しい管理主体、旧サービス アカウントの移行 | 指定したホスト（ホストの身元に結び付く） | 指定ホスト、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）／ローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）と連携、旧アカウントのパスワード認証の停止 | Windows Server 2025 |

表のとおり、3つの型は対象ホストの範囲とパスワードの扱い方が大きく異なります。sMSA は単一のホストにひも付けて使うのに対し、gMSA は取得を許可した複数のホストが DC から同じ管理パスワードを受け取って共有できます。dMSA は指定したホストの身元に結び付いて認証され、従来のサービス アカウントからの移行先としても利用できます。

<a id="ch35-managed-account-types-ed3f64d" name="ch35-managed-account-types-ed3f64d"></a>

#### 2.2.2 名前の「グループ」と「Delegated」が表すもの

gMSA の「グループ」は「多数のユーザーを1つのグループにする」という意味ではありません。複数のホストが1つの管理サービスアカウントを利用できるように拡張したことを表します。管理パスワードの取得を許すホストの一覧は、セキュリティ グループで指定することが多い[[9]](#ch35-ref-9)ので、この「グループ」を利用者の集まりと取り違えやすいです。gMSA 自体は[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）を持つ1つの主体であり、ファイル ACL に許可すれば、その主体として認証したコンテキストに適用されます[[1]](#ch35-ref-1)。

dMSA の delegated は、Kerberos の非制約委任を有効にするという意味ではありません。管理されたサービス アカウントの新しい資格情報・移行モデルを示す名称です。dMSA を利用しただけで、任意ユーザーの身元を全バックエンドへ委任できるわけではありません。

<a id="ch35-observe-dmsa-schema-class" name="ch35-observe-dmsa-schema-class"></a>
<a id="ch35-observe-gmsa-schema-definition" name="ch35-observe-gmsa-schema-definition"></a>

#### 2.2.3 スキーマ名前付けコンテキスト（NC）における gMSA・dMSA クラス定義の表示

gMSA（`msDS-GroupManagedServiceAccount`、[2.3.1節](#ch35-gmsa-password-and-hosts-86f0050)）と dMSA（`msDS-DelegatedManagedServiceAccount`、[2.5.2節](#ch35-dmsa-host-identity-8cefaea)）のクラス定義（`governsID` と継承元クラス `subClassOf`）は、[スキーマ](../GLOSSARY.md#term-schema)[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）で確認できます。

```powershell
$sch = (Get-ADRootDSE -Server 'dc01.ad.example.com').schemaNamingContext
'msDS-GroupManagedServiceAccount', 'msDS-DelegatedManagedServiceAccount' | ForEach-Object {
    Get-ADObject -SearchBase $sch -LDAPFilter "(lDAPDisplayName=$_)" -Server 'dc01.ad.example.com' `
        -Properties lDAPDisplayName,governsID,subClassOf |
        Format-List Name,lDAPDisplayName,governsID,subClassOf
}
```

<a id="ch35-screen-verify-30-07" name="ch35-screen-verify-30-07"></a>

![画面35-3 msDS-GroupManagedServiceAccount クラスの governsID・subClassOf 定義](../images/captures/VERIFY-35-07.png)

**画面35-3**　msDS-GroupManagedServiceAccount クラスの governsID・subClassOf 定義

<a id="ch35-screen-verify-30-11" name="ch35-screen-verify-30-11"></a>

![画面35-4 msDS-DelegatedManagedServiceAccount クラスの governsID・subClassOf 定義](../images/captures/VERIFY-35-11.png)

**画面35-4**　msDS-DelegatedManagedServiceAccount クラスの governsID・subClassOf 定義

[画面35-3](#ch35-screen-verify-30-07)と[画面35-4](#ch35-screen-verify-30-11)から、gMSA と、Windows Server 2025 スキーマで追加された dMSA は、ともに `subClassOf : computer`（`computer` クラスの派生クラス）として定義されていることが分かります。オブジェクト識別子（OID）は、gMSA が `1.2.840.113556.1.5.282`、dMSA が `1.2.840.113556.1.5.302` です。[画面35-4](#ch35-screen-verify-30-11)のようにスキーマに dMSA クラスが存在していても、ホストから検出可能な Windows Server 2025 DC が最低 1台なければ dMSA は動作しません（2.5.2節）[[3]](#ch35-ref-3)。

さらに詳しく：[3.2 バージョンによる違い](#ch35-version-differences)

<a id="ch35-gmsa-password-and-hosts" name="ch35-gmsa-password-and-hosts"></a>

### 2.3 gMSA の仕組み

gMSA では、パスワードを人が決めず、DC が計算して、許可されたホストだけに渡します。この仕組みには、AD のアカウント、取得を許可するホストの一覧、パスワードの計算に使う KDS とそのルート キーが関わります。それぞれの関係を[図35-2](#figure-35-managed-service-accounts-01)に示します。

<a id="figure-35-managed-service-accounts-01" name="figure-35-managed-service-accounts-01"></a>

![図35-2 gMSA のパスワードを DC が計算してホストへ渡す仕組み](../images/35-managed-service-accounts-01.png)

**図35-2**　gMSA のパスワードを DC が計算してホストへ渡す仕組み

[図35-2](#figure-35-managed-service-accounts-01)では、DC 内の KDS がルート キーと gMSA オブジェクトの属性を入力にして管理パスワードを計算します。gMSA オブジェクトには SID、SPN、取得を許可するホストの一覧が記録されており、許可されたホストが管理パスワードを要求すると（1）、DC は計算した値を返します（2）。一方、許可されていないホストからの要求にはパスワードは返されません。なお、KDS はチケットを発行する Kerberos の KDC とは別のサービスです（[2.3.3節](#ch35-gmsa-password-and-hosts-c9916ac)）。

<a id="ch35-gmsa-password-and-hosts-86f0050" name="ch35-gmsa-password-and-hosts-86f0050"></a>

#### 2.3.1 gMSA のオブジェクトと属性

gMSA は AD オブジェクトとして SID、名前、SPN、管理パスワードに関係する属性、利用ホストを認可する情報、対応する暗号の種類などを持ちます。gMSA は `msDS-GroupManagedServiceAccount` という専用のクラスのオブジェクトで、パスワードは DC が KDS の鍵と gMSA の属性から計算します[[1]](#ch35-ref-1)。一般のユーザー アカウントにパスワード無期限を設定しても、gMSA のようなパスワードの計算と配布は行われません。gMSA が成り立つのは、専用のクラスのオブジェクトと、そのオブジェクトを扱う Windows の管理・認証の処理がそろっているからです。

`msDS-GroupMSAMembership` はセキュリティ記述子であり、どの主体が管理パスワードを取得できるかを表します。DC は、ここに許可のあるホストにだけパスワードを返します。返されるのは `msDS-ManagedPassword` という構築属性（DC が読み取りのたびに作る属性）で、現在と前のパスワードを平文で含みます[[11]](#ch35-ref-11)。PowerShell の `PrincipalsAllowedToRetrieveManagedPassword` は、この許可を操作するための名前です。[[1]](#ch35-ref-1)[[4]](#ch35-ref-4)

gMSA オブジェクトの主な属性は次の表のとおりです。

| 属性名 | AD モジュールでの名前 | 役割 |
|---|---|---|
| `servicePrincipalName` | `ServicePrincipalNames` | SPN。クライアントがチケットを要求するときの宛先名 |
| `msDS-GroupMSAMembership` | `PrincipalsAllowedToRetrieveManagedPassword` | 取得を許可する主体（セキュリティ記述子）。DC は許可のあるホストにだけ管理パスワードを返す |
| `msDS-ManagedPassword` | ― | 管理パスワード（構築属性）。DC が読み取りのたびに作り、現在と前のパスワードを平文で含む |
| `msDS-SupportedEncryptionTypes` | ― | 対応する暗号の種類。4（RC4）、8（AES128）、16（AES256）の和で、28 は 3つすべてを含む |

表に示すとおり、gMSA オブジェクトには複数の [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）属性が対応しており、許可ホストや更新間隔などは AD に保存された通常の属性として管理されます。これに対して `msDS-ManagedPassword` だけはディレクトリに保存されず、DC が読み取り要求のたびに計算して返す構築属性です。この属性には現在と前のパスワードが平文で含まれるため、確認の際も値を画面やログに出力しないでください。

実機で確かめる：[4.2.1 gMSA の属性と取得を許可したホスト](#ch35-screen-verify-30-01-a-section)

<a id="ch35-gmsa-password-and-hosts-3765ba9" name="ch35-gmsa-password-and-hosts-3765ba9"></a>

#### 2.3.2 パスワードの取得を許可するホスト

ホストはコンピューター アカウントとしてドメインへ認証し、自分が gMSA のパスワード取得を許可されるかの評価を受けます。許可がなければ、gMSA オブジェクトの名前や SID を知っていても正常にサービス用のパスワードを利用できません。

取得を許可するホストをセキュリティ グループでまとめる場合は[[9]](#ch35-ref-9)、そのグループにメンバーを追加できる権限が、gMSA のパスワードを取得できるホストを増やす能力になります。パスワード属性の ACL だけでなく、許可ホストのグループの管理権限も、機密性の高い権限として保護してください。許可の有無で結果が分かれる様子と、許可先をグループにするときの注意を[図35-3](#figure-35-managed-service-accounts-15)に示します。

<a id="figure-35-managed-service-accounts-15" name="figure-35-managed-service-accounts-15"></a>

![図35-3 取得の許可が Install と Test の結果を分ける](../images/35-managed-service-accounts-15.png)

**図35-3**　取得の許可が Install と Test の結果を分ける

[図35-3](#figure-35-managed-service-accounts-15)の判定では、ホストがコンピューター アカウントで DC へ認証すると、DC はそのホストが gMSA の取得許可一覧に含まれているかを確認します。一覧にないメンバーサーバーでは `Install-ADServiceAccount` が失敗して `Test-ADServiceAccount` も False になりますが（[画面35-8a](#ch35-screen-verify-30-02-a)）、一覧へ追加すると `Install-ADServiceAccount` はエラーなく完了し、`Test-ADServiceAccount` が True を返します（[画面35-8b](#ch35-screen-verify-30-02-b)）。

実機で確かめる：[4.2.2 取得を許可されていないサーバーでの Install と Test](#ch35-screen-verify-30-02-a-section)

<a id="ch35-gmsa-password-and-hosts-c9916ac" name="ch35-gmsa-password-and-hosts-c9916ac"></a>

#### 2.3.3 KDS と Kerberos KDC

Microsoft Key Distribution Service（KDS）は、AD で共有されたルート キーとアカウントなどの情報から、管理パスワードの計算に必要な鍵を提供するサービスです。KDS は Windows Server 2012 で導入され、それより前のバージョンでは動きません[[6]](#ch35-ref-6)。gMSA では DC が KDS の鍵と gMSA の属性を使い、現在と前のパスワードの値をホストへ渡します。[[1]](#ch35-ref-1)

KDS と Kerberos KDC は別のサービスです。KDS は管理パスワードの計算・配布に関係し、KDC は Kerberos の認証サービス（AS）／チケット付与サービス（TGS）交換でチケットを発行します。両方が DC 側で関係しますが、ルート キーを作成することとユーザーのチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を発行することは別の操作です。

<a id="ch35-gmsa-password-and-hosts-78567a7" name="ch35-gmsa-password-and-hosts-78567a7"></a>

#### 2.3.4 KDS ルート キーの保存と複製

ルート キーは `CN=Master Root Keys,CN=Group Key Distribution Service,CN=Services,CN=Configuration,DC=<フォレスト名>` に `msKds-ProvRootKey` クラスのオブジェクトとして保存されます[[5]](#ch35-ref-5)。構成パーティションにあり、書き込み可能な DC に複製されるので、複数の DC が同じ材料で管理パスワードを計算できます。RODC には `msKds-*` 属性が複製されないので（[第16章 2.3節](16-read-only-domain-controllers.md#ch16-fas)）、RODC は gMSA の管理パスワードを計算できません。作成されたことは、構成パーティションのオブジェクト（作成時刻 `msKds-CreateTime` と有効開始時刻 `msKds-UseStartTime`）および KdsSvc の Operational ログのイベント 4004 で確かめられます[[5]](#ch35-ref-5)[[9]](#ch35-ref-9)。ただし、ルート キーのオブジェクトが存在すること自体は、すべての DC へ複製済みであり、かつ有効開始時刻に達していることの保証にはなりません[[5]](#ch35-ref-5)。また、AD に gMSA のオブジェクトがあることと、実行ホストが実際にパスワードを取得できることも別の段階であり、ホスト側では `Test-ADServiceAccount` で確認します。

ルート キーが必要になるのは、DC がパスワードを計算するときです[[5]](#ch35-ref-5)。ルート キーの作成から有効になるまでの間や、まだ複製されていない DC に問い合わせたときは、パスワード取得に失敗することがあります。`Add-KdsRootKey -EffectiveImmediately` で作ったルート キーは、作成した DC ではすぐに使われますが、ほかの DC では複製の後で使えるようになります[[5]](#ch35-ref-5)。

ルート キーの作成後は、最大 10時間待つ必要があります[[5]](#ch35-ref-5)。待つのは、すべての DC がパスワードの要求に答えられるようになる前にパスワードが生成されるのを防ぐためで、早く使いすぎると、ホストがパスワードを取得するときに失敗することがあります。複製のスケジュールが限られた DC や、複製の障害があるときも、取得に失敗し得ます[[5]](#ch35-ref-5)。そのため、固定で 10時間待てば全 DC の準備が必ず終わるとは判断せず、実際の複製の状態と、ホストが問い合わせる DC を確認してください。

Learn はルート キーを事前に作成して最大 10時間待つ手順として書いていますが、Windows Server 2025 の DC が 1台で、ルート キーが 1件もない場合は、`New-ADServiceAccount` が成功し、KdsSvc が有効開始時刻を作成時刻より前にしたルート キーを自動作成します（[4.2.6節](#ch35-screen-verify-35-15-section)）。複数の DC がある環境では、ルート キーを事前に作成し、複製を確認してください。

ルート キーを作ってから管理パスワードを計算できるようになるまでの経過を、DC ごとの違いとあわせて[図35-4](#figure-35-managed-service-accounts-05)に示します。

<a id="figure-35-managed-service-accounts-05" name="figure-35-managed-service-accounts-05"></a>

![図35-4 ルート キーを作ってから管理パスワードを計算できるまで](../images/35-managed-service-accounts-05.png)

**図35-4**　ルート キーを作ってから管理パスワードを計算できるまで

[図35-4](#figure-35-managed-service-accounts-05)が示すように、KDS ルート キーを作成した直後はまだ管理パスワードを計算できず、有効時刻を迎えるまで取得に失敗し得ます。作成した DC は有効時刻に達すれば計算できるようになりますが、ほかの DC では有効時刻に達するだけでなくルート キーの複製が届くまでも取得に失敗し得ます。`-EffectiveImmediately` を指定すると待ち時間を短縮できますが、本番環境では全 DC への複製完了を見込んで、10時間の待機時間を確保してください。

DC が 1台だけの試験環境に限っては、`Add-KdsRootKey -EffectiveTime ((get-date).addhours(-10))` のように有効開始時刻を 10時間前に設定してルート キーを作成し、待ち時間を省略できます[[4]](#ch35-ref-4)[[5]](#ch35-ref-5)。これを複数の DC がある本番環境で使うと、まだルート キーが複製されていない DC にホストが問い合わせて、パスワードの取得に失敗し得ます。本番環境では、ルート キーが全 DC へ複製されるまで待ってください。

ルート キーを削除して作り直すと、キャッシュのために古いキーが削除後も使われ続けることがあります。作り直したときは、すべての DC で KDC を再起動する必要があります[[5]](#ch35-ref-5)。既存の gMSA の動作にも影響し得ます。そのため、障害対応としてルート キーの削除と再作成を最初の手段にせず、対象のアカウント、ルート キー、複製、時刻、ホストの取得許可を読み取って原因を切り分けてください。

さらに詳しく：[3.3 現在と前のパスワード](#ch35-gmsa-password-and-hosts-7ec2bda)

実機で確かめる：[4.2 gMSA の取得許可と KDS ルート キーの状態を確認する](#ch35-observe-gmsa-password-and-hosts)

<a id="ch35-overview-7fc8b8d" name="ch35-overview-7fc8b8d"></a>
<a id="ch35-gmsa-deployment" name="ch35-gmsa-deployment"></a>

### 2.4 gMSA の作成とサービスでの使用

[2.3節](#ch35-gmsa-password-and-hosts)で見た仕組みを使うには、管理者が gMSA を作成し、ホストにインストールし、サービスやタスクの実行アカウントに設定します。

<a id="ch35-gmsa-deployment-10301af" name="ch35-gmsa-deployment-10301af"></a>

#### 2.4.1 作成の前提条件

gMSA を作成する前に、ドメインとフォレストの条件を確かめます。gMSA を全デバイスで使うには、ドメインとフォレストの機能レベルを Windows Server 2012 以降にする必要があります[[9]](#ch35-ref-9)。Windows Server 2025 の DC を置けるのは機能レベル 2016 以上のフォレストなので（[第23章](23-functional-levels.md#ch23-dc-compatibility)）、2025 の DC があればこの条件は満たされます。gMSA は Windows Server 2016／2019／2022 の DC でも使えるので、gMSA のために DC を 2025 にする必要はありません。このほか、対応ホスト、KDS ルート キー（作成と待ち時間は[2.3.4節](#ch35-gmsa-password-and-hosts-78567a7)）、必要な管理権限を確認します[[9]](#ch35-ref-9)。一方、dMSA には別の条件があります（[2.5.2節](#ch35-dmsa-host-identity-8cefaea)）。

gMSA の名前は、ドメインではなくフォレストの中で一意でなければならず、別のドメインでも同じ名前の作成は失敗します[[9]](#ch35-ref-9)。一般のユーザーなら別のドメインに同じ `sAMAccountName` を作れますが、gMSA ではできません。別のドメインだからといって、同じ名前を再利用する計画は立てられません。

<a id="ch35-gmsa-deployment-0a13282" name="ch35-gmsa-deployment-0a13282"></a>

#### 2.4.2 作成からホストへのインストールまで

gMSA の作成からサービスでの使用までは、次の順に進めます。

1. 管理者が `New-ADServiceAccount` で gMSA を作成します。[Domain Name System](../GLOSSARY.md#term-dns)（DNS）ホスト名（`-DNSHostName`）、取得を許可するホストかグループ（`-PrincipalsAllowedToRetrieveManagedPassword`）、必要なら SPN と更新間隔（`-ManagedPasswordIntervalInDays`）を指定します[[9]](#ch35-ref-9)。更新間隔は作成時にだけ指定でき、変更はできないので（[3.4節](#ch35-gmsa-password-and-hosts-af56edb)）、作成の前に決めます。
2. サービスを動かすホストで、管理者として起動した PowerShell から `Install-ADServiceAccount` を実行します。このコマンドは、そのコンピューターが gMSA を使う資格を持つかを確かめ、gMSA をコンピューターにキャッシュします。取得の許可を先に設定していないと、インストールは失敗します[[18]](#ch35-ref-18)。
3. `Test-ADServiceAccount` で、そのホストから gMSA を使えるかを確かめます。許可がないときの失敗と、許可を加えた後の成功の例は[画面35-8a](#ch35-screen-verify-30-02-a)・[画面35-8b](#ch35-screen-verify-30-02-b)（[4.2.2節](#ch35-screen-verify-30-02-a-section)）にあります。
4. サービスやタスクの実行アカウントに `ドメイン名\gMSA名$` の形で gMSA を指定し、パスワードは空のままにします。

この手順を[図35-5](#figure-35-managed-service-accounts-16)に示します。

<a id="figure-35-managed-service-accounts-16" name="figure-35-managed-service-accounts-16"></a>

![図35-5 gMSA を作ってサービスで使うまでの手順](../images/35-managed-service-accounts-16.png)

**図35-5**　gMSA を作ってサービスで使うまでの手順

[図35-5](#figure-35-managed-service-accounts-16)のとおり、gMSA の導入は、AD 側での作成（1）、ホスト側でのインストール（2）、動作検証（3）、サービスへの設定（4）の4段階で進みます。

<a id="ch35-gmsa-deployment-07342b4" name="ch35-gmsa-deployment-07342b4"></a>

#### 2.4.3 ホストがサービスを起動するまでの流れ

[2.4.2節](#ch35-gmsa-deployment-0a13282)の準備が済んだホストで、gMSA を実行アカウントにしたサービスが起動するまでの流れを[図35-6](#figure-35-managed-service-accounts-06)に示します。

<a id="figure-35-managed-service-accounts-06" name="figure-35-managed-service-accounts-06"></a>

![図35-6 ホストがサービスを起動するまでの流れ](../images/35-managed-service-accounts-06.png)

**図35-6**　ホストがサービスを起動するまでの流れ

[図35-6](#figure-35-managed-service-accounts-06)の流れでは、サービス起動は DC・ホスト・リソースの3者の連携で進み、番号は次の一覧の 1〜6 に対応します。まずホストが DC に認証して LDAP で管理パスワードを要求し、許可されたホストにだけ DC が計算済みのパスワードを返します（1〜3）。続いてホスト側でサービスログオンの権利などを検証したうえで gMSA の SID でサービスを起動し（4・5）、リソースへアクセスする際にリソース側がトークンの SID と ACL を照合します（6）。

1. ホストはドメインのコンピューター アカウントとして DC に認証します。
2. ホストは LDAP で gMSA の資格情報（`msDS-ManagedPassword`）を DC から読みます[[9]](#ch35-ref-9)[[11]](#ch35-ref-11)。
3. DC は、要求したコンピューターが `msDS-GroupMSAMembership` で許可されているときだけ、KDS の鍵と gMSA の属性から計算したパスワードを返します[[1]](#ch35-ref-1)。
4. ホストがサービスログオンのコンテキストを作ります。サービスとしてログオンする権利、拒否権利、サービスの設定も評価します。
5. サービスが gMSA の SID を持つ実行コンテキストで起動します。
6. ローカルファイル・レジストリ・ネットワークリソースは、その主体のトークンと対象 ACL で認可します。
7. 管理パスワードの更新時には、Windows と対応するサービスが更新情報を使って継続します。更新の後に、製品が再起動や再取得を要するかどうかは製品ごとに異なるので、試験で確かめます。

gMSA の利用を認可しても、アプリケーションが gMSA の方式を実装しているとは限りません。製品がパスワード文字列を必須の入力にして独自に保持する場合は、その製品が対応した設定方法を用意している必要があります。空のパスワードを入れるだけで任意の製品が gMSA として動くわけではありません。また、サービスを再起動するときに `Get-Service | Where-Object {$_.Status -eq "Running"} | Restart-Service` のような一括コマンドを使うと、対象と関係のないサービスまで止めます[[4]](#ch35-ref-4)。本番では、対象のサービスだけを再起動してください。

実機で確かめる：[4.3.1 gMSA で実行したタスクと whoami の結果](#ch35-screen-verify-30-04-a-section)

<a id="ch35-gmsa-deployment-c64962e" name="ch35-gmsa-deployment-c64962e"></a>

#### 2.4.4 SPN とサービス インスタンス

クライアントはホストの IP だけでなく、Kerberos のサービス名である SPN（サービスプリンシパル名。[第20章](20-service-publication-spn.md#ch20-spn-and-tickets)）を使って対象主体のチケットを要求します。サーバー ファームの各インスタンスが同じ gMSA を使うと、そのアカウントの鍵で[サービスチケット](../GLOSSARY.md#term-service-ticket)を処理でき、利用者はどのインスタンスに接続したかを意識せず認証できます。[[1]](#ch35-ref-1)

SPN は、実際にチケットを受け取るサービスのアカウントに一意に登録する必要があります[[9]](#ch35-ref-9)。DNS のロード バランサー名、HTTP の URL、SQL の接続名などが、必要な SPN に対応します。IP アドレスを追加しただけでは、AD の SPN の所有者は自動的には変わらないので、クライアントが使う名前に合う SPN を gMSA に登録しておきます。

サービスを一般ユーザーから gMSA へ切り替えたのに SPN が旧アカウントに残ると、KDC は旧アカウントの鍵でチケットを発行します。新しいサービスは gMSA の鍵しか持たないので、そのチケットを復号できない場合があります。SPN が同じ名前で複数のアカウントに登録されている（重複している）場合は、KDC がどのアカウントの鍵を使うかが定まらず、これとは別の失敗になります。SPN の所有者ごとに KDC が使う鍵と復号の結果がどう変わるかを[図35-7](#figure-35-managed-service-accounts-09)で比較します。

<a id="figure-35-managed-service-accounts-09" name="figure-35-managed-service-accounts-09"></a>

![図35-7 SPN の所有者で変わるチケットの復号](../images/35-managed-service-accounts-09.png)

**図35-7**　SPN の所有者で変わるチケットの復号

[図35-7](#figure-35-managed-service-accounts-09)から分かるとおり、Kerberos のサービスチケットが復号できるかどうかは SPN の登録状態によって3つに分かれます。SPN が新しい gMSA に正しく登録されていれば、KDC は gMSA の鍵でチケットを暗号化し、サービス側も問題なく復号できます。これに対して SPN が旧アカウントに残ったままだと、KDC が旧アカウントの鍵で暗号化したチケットを gMSA の鍵しか持たないサービスが復号できない場合があります。また、SPN が複数のアカウントに重複登録されていると KDC が暗号化に使う鍵を特定できず、所有者違いとは別の原因で失敗します。

SPN が未登録か、別の所有者にあるか、重複しているか、鍵の世代が合わないかで、直す場所が違うので、症状を見たらまず SPN の所有者を調べます（[4.7.2節](#ch35-service-account-diagnosis-858b06e)の表）。アプリケーションが NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）にフォールバックしていると、SPN の障害が表に出ない場合もあります。

<a id="ch35-gmsa-deployment-6ad69ba" name="ch35-gmsa-deployment-6ad69ba"></a>

#### 2.4.5 gMSA を使えるサービスと製品

gMSA を使えるのは、サービス コントロール マネージャーでログオン ID を構成するサービス、インターネット インフォメーション サービス（IIS）のアプリケーション プール、タスク スケジューラのタスク、および sMSA と同じ API を使う対応製品です[[9]](#ch35-ref-9)。フェールオーバー クラスターは gMSA に対応しません。ただし、クラスター サービスの上で動くサービスは、Windows サービス、アプリケーション プール、タスク、または gMSA にネイティブに対応するものであれば、gMSA を使えます[[1]](#ch35-ref-1)[[9]](#ch35-ref-9)。

Windows コンテナーはドメインに参加できませんが、gMSA で実行すると、コンテナーの中のアプリケーションが AD の認証を使えます[[21]](#ch35-ref-21)。コンテナーを動かすホストが、credential spec（CredSpec）ファイルの情報をもとに gMSA のパスワードを AD から取得し、gMSA を要求したコンテナーに使わせます。コンテナーはそのパスワードを使って DC から TGT を得ます。CredSpec ファイルにはパスワードが含まれないので、管理者がコンテナー内にパスワードを保管する必要はありません[[21]](#ch35-ref-21)。ホストがドメインに参加している構成では、ホストのコンピューター アカウント（を含むセキュリティ グループ）を取得許可の対象にします（[2.3.2節](#ch35-gmsa-password-and-hosts-3765ba9)）。ドメインに参加していないホストでは、`ccg.exe` が CredSpec ファイルの情報でプラグインを起動し、プラグインに関連付けられたシークレット ストアから標準 AD ユーザーの資格情報を取り出し、その資格情報で gMSA のパスワードを AD から取得して、要求したコンテナーに使わせます[[21]](#ch35-ref-21)。この構成では、ホストのコンピューター アカウントではなく、その標準ユーザー アカウントを含むセキュリティ グループを取得許可の対象にします[[21]](#ch35-ref-21)。

サーバー ファームで使う場合は、すべての利用ホストを許可し、各インスタンスで SPN、サービスの設定、リソース ACL を整合させます。そうすれば、対象のリソースから見て、どのインスタンスから来た要求も同じ主体として認可されます。その反面、認可の結果だけではインスタンスを区別できないので、監査でインスタンスを区別したいなら、ホストや接続の情報も記録します。

gMSA を無関係な複数のアプリケーションで共用すると、パスワードを取得できるホストの範囲とリソースの権限が合算されます。運用は簡単になりますが、どれか1つのホストが侵害されると、ほかのアプリケーションの身元を使われるおそれがあります。業務上必要な主体の単位で gMSA を分け、許可するホストを最小限にしてください。

さらに詳しく：[3.4 更新の間隔と暗号の種類](#ch35-gmsa-password-and-hosts-af56edb)

実機で確かめる：[4.3 gMSA がタスクの実行主体になっていることを確認する](#ch35-observe-gmsa-deployment)、[4.7 起動や認証に失敗した段階を確認する](#ch35-service-account-diagnosis)

<a id="ch35-observe-gmsa-interval-parameter" name="ch35-observe-gmsa-interval-parameter"></a>
<a id="ch35-observe-adserviceaccount-cmdlets" name="ch35-observe-adserviceaccount-cmdlets"></a>

#### 2.4.6 サービス アカウント管理コマンドレットとパラメーターの表示

`ActiveDirectory` モジュールが提供する `*ADServiceAccount*` コマンドレットの一覧（[2.5.4節](#ch35-dmsa-host-identity-4531fb5)・[2.6.5節](#ch35-dmsa-migration-e3b0049)）と、`New-ADServiceAccount` の更新間隔・dMSA 作成用パラメーター（[3.4節](#ch35-gmsa-password-and-hosts-af56edb)）は、`Get-Command` で表示できます。

```powershell
Import-Module ActiveDirectory
Get-Command *ADServiceAccount* | Select-Object Name,ModuleName | Format-Table -AutoSize
(Get-Command New-ADServiceAccount).Parameters.Keys |
    Where-Object { $_ -in 'Name','DNSHostName','ManagedPasswordIntervalInDays',
                          'PrincipalsAllowedToRetrieveManagedPassword','CreateDelegatedServiceAccount' } |
    Sort-Object
```

<a id="ch35-screen-verify-30-09" name="ch35-screen-verify-30-09"></a>

![画面35-5 Get-Command *ADServiceAccount*による gMSA・sMSA・dMSA 管理コマンドレット一覧](../images/captures/VERIFY-35-09.png)

**画面35-5**　Get-Command *ADServiceAccount*による gMSA・sMSA・dMSA 管理コマンドレット一覧

<a id="ch35-screen-verify-30-10" name="ch35-screen-verify-30-10"></a>

![画面35-6 New-ADServiceAccount のパスワード更新間隔・dMSA 作成パラメーター定義](../images/captures/VERIFY-35-10.png)

**画面35-6**　New-ADServiceAccount のパスワード更新間隔・dMSA 作成パラメーター定義

[画面35-5](#ch35-screen-verify-30-09)では、Windows Server 2025 の `ActiveDirectory` モジュールに含まれるコマンドレットを確認できます。従来の `New/Get/Set/Remove/Install/Uninstall/Test-ADServiceAccount` に加え、dMSA 移行用の 4つのコマンドレット（`Start-`・`Complete-`・`Undo-`・`Reset-ADServiceAccountMigration`）が用意されています。また[画面35-6](#ch35-screen-verify-30-10)のとおり、`New-ADServiceAccount` には dMSA を作成する `-CreateDelegatedServiceAccount` と、作成時のみ指定可能な `-ManagedPasswordIntervalInDays`（`Set-ADServiceAccount` には存在しないパラメーター）が用意されています。

<a id="ch35-dmsa-host-identity" name="ch35-dmsa-host-identity"></a>

### 2.5 dMSA の仕組み

ここまでの gMSA では、許可されたホストが DC からパスワードを受け取るので、ホストが侵害されるとパスワードも盗まれ得ます。Windows Server 2025 で加わった dMSA は、資格情報をホストの身元に結び付け、既存のサービス アカウントをそのまま置き換える移行の仕組みを持ちます。

<a id="ch35-dmsa-host-identity-1cebab3" name="ch35-dmsa-host-identity-1cebab3"></a>

#### 2.5.1 dMSA の目的とホストの身元への結び付き

dMSA は Windows Server 2025 で導入されました。従来のサービス アカウントから、完全にランダムな鍵を持ち、その鍵が自動管理されるマシン アカウントへ移行し、元のアカウントのパスワードを無効にします。dMSA の認証はデバイスの ID に結び付き、AD で対応付けた特定のマシンの ID だけがアカウントを使えます。これにより、侵害したアカウントから資格情報を集める攻撃（Kerberoasting）を防ぎやすくなります[[2]](#ch35-ref-2)。

dMSA は、マシン アカウントの資格情報から派生したランダムな鍵を使い、その鍵は DC が保持してチケットの暗号化に使います。gMSA のパスワードはマシンに結び付いておらず盗まれ得るのに対し、dMSA の鍵は定期更新され、DC 以外では取り出せません[[2]](#ch35-ref-2)。ただし、ホストの Kerberos クライアントも、DC から dMSA の鍵を取得して使います（イベント 309）[[4]](#ch35-ref-4)。サービスの認証は、KDC とホストの Kerberos／LSA の処理が連携して成り立ちます。

Credential Guard は、コンピューターなどの資格情報を保護する追加の層で、dMSA の資格情報もさらに保護できます[[2]](#ch35-ref-2)。ただし、マシン アカウントのパスワードを Credential Guard に隔離する機能は、2025年4月の更新以降、Windows Server 2025 と Windows 11 バージョン 24H2 で一時的に無効化されています[[26]](#ch35-ref-26)。Windows Server 2025 では、要件を満たすドメイン参加サーバー（DC を除く）で Credential Guard が既定で有効になります[[8]](#ch35-ref-8)[[10]](#ch35-ref-10)。ただし、dMSA というアカウント型だけで、侵害されたホストからのあらゆる悪用を防げるわけではありません。許可されたホスト上の正規のコンテキストを悪用されるリスク、許可ホストの追加、AD オブジェクトの変更権限、過剰なリソース ACL は残ります。

<a id="ch35-dmsa-host-identity-8cefaea" name="ch35-dmsa-host-identity-8cefaea"></a>

#### 2.5.2 dMSA を使うための条件

dMSA を使うには、**少なくとも 1台の Windows Server 2025 DC が存在し、その DC をクライアント／メンバーサーバーから発見できること**が必須です[[3]](#ch35-ref-3)。スキーマだけを 2025 へ拡張し、2025 のメンバーサーバーを使うだけでは動作しません[[3]](#ch35-ref-3)。

ドメイン内の全 DC を 2025 へ上げたり、ドメインやフォレストの機能レベルを 2025 に上げたりしなくても動作します。ただし、2025 の DC が 1台あっても、ホストから [DC Locator](../GLOSSARY.md#term-dc-locator)（DC を見つける仕組み。[第5章](05-dns-ad.md#ch05-dc-locator)）でその DC を見つけて到達できることが必要です。隔離されたサイトや読み取り専用ドメインコントローラー（RODC）の背後にあるホストでは、[2.6.6節](#ch35-dmsa-migration-b6613b6)の追加条件を満たしたときに利用できます。DC への到達性、ホストの対応 OS、クライアント ポリシーの有効化、複製と許可の 4つがそろうことで成否が決まります。また、gMSA と同じく dMSA の作成や移行の前にも、Learn はフォレストに KDS ルート キーが作成され有効になっていることを前提にしています（ルート キーの自動作成を含む動作は[2.3.4節](#ch35-gmsa-password-and-hosts-78567a7)）[[4]](#ch35-ref-4)。

旧サービス アカウントを利用する全ホストは dMSA 対応 OS である必要があります。たとえば 3台の Windows Server 2022 と 1台の Windows Server 2025 が同じサービス アカウントを使う状態では、そのまま移行を完了できません。完了後に旧アカウントが無効化されるため、未対応ホストは認証に失敗します[[2]](#ch35-ref-2)[[3]](#ch35-ref-3)。

クライアント（サービスを動かすホスト）側の設定は、[グループポリシー](../GLOSSARY.md#term-group-policy)の `Computer Configuration\Administrative Templates\System\Kerberos\Enable Delegated Managed Service Account logons` です[[2]](#ch35-ref-2)。このポリシーでは realm を指定でき、realm は dMSA で認証できるドメインを示します。たとえば Windows Server 2025 のドメインの下に Windows Server 2022 の子ドメインがある場合に、その子ドメインを realm に指定する構成があります[[2]](#ch35-ref-2)。また、クライアントでレジストリ値 `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters` の `DelegatedMSAEnabled` を `1` にして有効化する方法もあります[[4]](#ch35-ref-4)。realm の文字列を設定するだけで、存在しない信頼や DC への到達性を新たに作るわけではありません。

dMSA を使うために必要な条件と、必要ではない条件、それだけでは足りない条件を次の表にまとめます。

| 区分 | 条件 | 内容 |
|---|---|---|
| 必要 | 2025 の DC が 1台以上 | ホストが DC Locator で見つけて到達できること |
| 必要 | 全利用ホストが対応 OS | 旧アカウントを使う全ホストが dMSA 対応の OS であること |
| 必要 | クライアントのポリシー | グループ ポリシーで有効にするか、`DelegatedMSAEnabled` を `1` にする |
| 必要 | KDS ルート キー・複製・許可 | 有効な KDS ルート キーが複製され、ホストが許可されていること |
| 必要ではない | 全 DC を 2025 にする | ― |
| 必要ではない | 機能レベルを 2025 にする | ― |
| それだけでは足りない | スキーマの拡張だけ | 2025 のメンバー サーバーがあっても、2025 の DC がなければ足りない |
| それだけでは足りない | RODC の背後のホスト | 2025 の DC が 1台あるだけでは無条件には使えない |

表に示すとおり、dMSA の利用にはこれらの前提条件に加えて有効な KDS ルート キーも必要ですが、すべての DC を Windows Server 2025 へ上げることや、ドメイン／[フォレスト機能レベル](../GLOSSARY.md#term-ffl)を 2025 にすることは必須ではありません。一方で、スキーマを拡張しただけでは動作せず、RODC の背後にあるホストも 2025 の DC が 1台存在するだけでは無条件に使えない点に注意が必要です（2.6.6節）。

<a id="ch35-dmsa-host-identity-7eb57e9" name="ch35-dmsa-host-identity-7eb57e9"></a>

#### 2.5.3 複数のホストでの利用

dMSA は特定の 1台だけでなく、複数のホストで共有していた旧サービス アカウントからの移行や、SQL Server ファームのような複数台構成の新規設定にも利用できます[[2]](#ch35-ref-2)[[3]](#ch35-ref-3)。その場合は、利用するすべてのホストが dMSA 対応 OS である必要があります[[3]](#ch35-ref-3)。移行するサービス アカウントが複数のサーバーで使われているときは、移行を始める前に全サーバーへレジストリまたはグループポリシーの設定を適用してください。複数のデバイスで使われていたアカウントの移行を完了した後は、管理者が `PrincipalsAllowedToRetrieveManagedPassword` を手動で更新する必要があります[[2]](#ch35-ref-2)[[3]](#ch35-ref-3)[[4]](#ch35-ref-4)。

dMSA は技術的に 1台のホストに限られるわけではありませんが、利用する全ホストが dMSA 対応 OS とポリシー要件を満たし、`PrincipalsAllowedToRetrieveManagedPassword` に登録されている必要があります[[2]](#ch35-ref-2)[[3]](#ch35-ref-3)[[4]](#ch35-ref-4)。クラスターやファーム構成の製品で使う場合は、その製品が dMSA の認証方式に対応しているかを製品のサポート情報と検証環境で事前に確かめてください。

複数の無関係な旧サービス アカウントを 1つの dMSA にまとめて移行する構成は非対応です[[3]](#ch35-ref-3)。3つのサービス アカウントがあれば、それぞれに対応する dMSA が必要です。複数ホストで 1つの主体を利用することと、複数主体を 1つに統合する移行とは別のことです。

<a id="ch35-dmsa-host-identity-4531fb5" name="ch35-dmsa-host-identity-4531fb5"></a>

#### 2.5.4 新しく作る dMSA と移行する dMSA

新しい dMSA を作り、サービスをその dMSA へ明示的に構成し直し、古いサービス アカウントを廃止する方法があります[[3]](#ch35-ref-3)。これは旧アカウントとの自動の移行リンクを使う方式とは異なり、リソース ACL、SPN、委任、製品の設定を新しい主体に対応付ける作業が必要になります。移行せずに単独で使う dMSA は、`New-ADServiceAccount` の `-CreateDelegatedServiceAccount` で作り、取得を許可するマシンを設定し、`msDS-DelegatedMSAState` を `3` にします[[4]](#ch35-ref-4)。移行時の状態の値（`0`〜`2`）は、[4.4.1節](#ch35-screen-verify-30-05-a-section)の[画面35-12a](#ch35-screen-verify-30-05-a)〜[画面35-12c](#ch35-screen-verify-30-05-c)で確認できます。

移行では、旧サービス アカウントと dMSA をリンクします。サービスは古いアカウントで構成されたままで、自動的に dMSA へは変わりません[[3]](#ch35-ref-3)。dMSA が既存のアカウントを置き換えると、そのアカウントのパスワードによる認証は止められ、要求は LSA に回されて dMSA で認証されます。dMSA は、元のアカウントが AD で持っていたアクセスをすべて持ちます[[2]](#ch35-ref-2)。サービスの設定が旧名のまま残ることも、旧オブジェクトを削除してはいけない理由の1つです。

**gMSA から dMSA への直接移行は非対応**です。sMSA と gMSA からは、dMSA へ移行できません[[2]](#ch35-ref-2)。一般ユーザーのサービス アカウントを移行する手順を、gMSA にそのまま適用しないでください。新規 dMSA へアプリケーションを再設定する別の設計を検討する場合も、製品対応とリソース権限の移行を検証します[[2]](#ch35-ref-2)[[3]](#ch35-ref-3)。

さらに詳しく：[3.1 セキュリティの境界](#ch35-managed-account-security)、[3.2 バージョンによる違い](#ch35-version-differences)

<a id="ch35-overview-7350275" name="ch35-overview-7350275"></a>
<a id="ch35-dmsa-migration" name="ch35-dmsa-migration"></a>

### 2.6 旧サービス アカウントから dMSA への移行

既存のサービス アカウントを dMSA に置き換えるときは、旧アカウントと dMSA をリンクし、開始、移行中、完了の段階を順に進めます。段階ごとに、両方のアカウントの属性と、ホストが使うアカウントが変わります。段階ごとの変化を[図35-8](#figure-35-managed-service-accounts-02)に示します。

<a id="figure-35-managed-service-accounts-02" name="figure-35-managed-service-accounts-02"></a>

![図35-8 旧サービス アカウントから dMSA への移行の段階](../images/35-managed-service-accounts-02.png)

**図35-8**　旧サービス アカウントから dMSA への移行の段階

[図35-8](#figure-35-managed-service-accounts-02)のとおり、移行は開始前（状態 0）から `Start-ADServiceAccountMigration` による開始後（状態 1）を経て、`Complete-ADServiceAccountMigration` による完了後（状態 2）へと進みます。開始後も旧アカウントは有効なままで SPN も残るため、dMSA に未対応のホストはそれまでどおり旧アカウントで動き続けられます。SPN が移行されて旧アカウントが無効になり、サービスが新しい dMSA を使うようになるのは完了の段階です[[3]](#ch35-ref-3)。各段階を切り替える前に、管理者はホストの許可追加やイベント記録がそろっているかを確かめます。

<a id="ch35-dmsa-migration-1de24d9" name="ch35-dmsa-migration-1de24d9"></a>

#### 2.6.1 移行の開始とホストの許可の自動追加

`Start-ADServiceAccountMigration` を実行すると、AD 側では次の変化が起きます[[2]](#ch35-ref-2)。

1. 旧アカウントに、dMSA のすべてのプロパティの Generic Read と、`msDS-GroupMSAMembership` への Write が与えられます。
2. dMSA の `msDS-DelegatedMSAState` が `1` になり、`msDS-ManagedAccountPrecededByLink` が旧アカウントを指します。
3. 旧アカウント側の状態が `1` になり、旧アカウントから dMSA へのリンクが設定されます。

旧アカウントに Write を与えるのは、開始の状態の間、元のアカウントがログオンするたび、またチケットを更新するたびに `msDS-GroupMSAMembership` が確かめられ、そのマシン アカウントが dMSA の許可に加えられるからです[[2]](#ch35-ref-2)。

旧アカウント側の属性名は、Windows Server 2025 の DC のスキーマ（[画面35-12b](#ch35-screen-verify-30-05-b)）では `msDS-SupersededServiceAccountState` と `msDS-SupersededManagedAccountLink` です。一方、Microsoft Learn の概要ページ[[2]](#ch35-ref-2)には `msDS-SupersededAccountState` と `msDS-SupersededManagedServiceAccountLink` と記されています。以下では、DC のスキーマの属性名を使います。

ホストが dMSA の許可に加わるのは、そのホストで元のアカウントがログオンまたはチケットの更新をしたときだけです[[2]](#ch35-ref-2)。期間中に動かない月次の処理や、オフラインのホストは加わりません。そのため、開始の前に、旧アカウントを使う場所（定期タスク、月次処理、復旧用のインスタンス、別サイトのサービス、オフラインのホスト）を棚卸ししておく必要があります。マシンが自分を許可に加えようとしたことは、イベント `308` に記録されます[[4]](#ch35-ref-4)（[4.5節](#ch35-dmsa-migration-c778204)）。

<a id="ch35-dmsa-migration-77b7f9b" name="ch35-dmsa-migration-77b7f9b"></a>

#### 2.6.2 移行中の待ち期間

Learn は既定のチケット更新時間を 10時間としています。複製の遅れがこれより長いサイトでは、`msDS-GroupMSAMembership` への追加が最初の複製の周期で失われることがあります。たとえば、2つのサイトで同じサービス アカウントを使い、複製の周期が 10時間を超える場合です[[2]](#ch35-ref-2)。DC が分断されている場合や複製に障害がある場合は、復旧するまで移行を見合わせてください[[2]](#ch35-ref-2)。移行を進める前に、全 DC の間で複製が整合していること、対象ホストが認証できること、ポリシーが適用されていることを確かめてください。

Learn は、14日を「チケット有効期間の 2 回分」、28日を「4 回分」に当たる日数として示しています（セキュリティ記述子を変更してから完了まで少なくとも 14日置き、開始の状態のまま 28日保つことが推奨されています）[[2]](#ch35-ref-2)。この日数は既定のチケット更新時間（10時間）からは計算できないので、示された日数をそのまま使ってください。移行の完了は、現行の製品サポートの確認と、すべてのワークロードの試験が終わってから判断します。

移行の開始から完了までの間に旧サービス アカウントのパスワードをリセットすることは推奨されていません[[3]](#ch35-ref-3)。途中でパスワードを変えると、ホストの認識・既存資格情報・移行状態を複雑にします。事故対応などで変更が必要な場合は、通常移行と切り離した計画・サポート判断を行います。

<a id="ch35-dmsa-migration-3265605" name="ch35-dmsa-migration-3265605"></a>

#### 2.6.3 移行の完了と属性の変化

`Complete-ADServiceAccountMigration` を実行すると、次の変化が起きます[[2]](#ch35-ref-2)。旧アカウントに与えた Generic Read と Write が外され、`msDS-DelegatedMSAState` が `2` になります。SPN が旧アカウントから dMSA へコピーされて旧アカウントから外され、`msDS-AllowedToDelegateTo`、`msDS-AllowedToActOnBehalfOfOtherIdentity` のセキュリティ記述子、割り当てられた認証ポリシー（`msDS-AssignedAuthnPolicy`）がコピーされます。dMSA は旧アカウントの属していた[認証ポリシーサイロ](../GLOSSARY.md#term-authentication-silo)に加わり、`userAccountControl` の委任関連ビット（ドキュメント上は「Auth for Delegation」と記載）が設定されていればコピーされます。旧アカウント側の状態は `2` になり、旧アカウントは `userAccountControl` の無効のビットで無効になります。サービスが dMSA を使い始めるのは、この完了の後です[[3]](#ch35-ref-3)。

SPN が移ると、発行されるサービスチケットの宛先の主体と鍵が変わります。完了のコマンドが終わっても、すべてのクライアントとホストの認証がすぐに同じ状態に切り替わるわけではありません。以前に発行されたチケットが残っていたり、ホストのサービスの状態や複製が追いついていなかったり、旧名を参照する設定や後段のアクセス権限が残っていたりすると、認証が失敗し得ます。完了の後は、古いチケットの残存、各ホストのサービス状態と [AD 複製](../GLOSSARY.md#term-ad-replication)、旧名を参照する設定や後段のアクセス権限を確認してください。

実機で確かめる：[4.4.1 dMSA の移行段階ごとの属性変化を確認する](#ch35-screen-verify-30-05-a-section)

<a id="ch35-dmsa-migration-46b196e" name="ch35-dmsa-migration-46b196e"></a>

#### 2.6.4 完了後も旧アカウントを残す理由

移行を完了した後も、旧サービス アカウントは必ず残してください[[3]](#ch35-ref-3)。サービス自体は旧アカウントで構成されたままで動き、旧アカウントには dMSA への前方・後方リンクも残っているため、削除するとサービスが停止し、後から移行を取り消す必要が出たときにも復旧できなくなります[[3]](#ch35-ref-3)[[4]](#ch35-ref-4)。無効化されているから不要だと判断して削除してはいけません。

旧オブジェクトを別の[組織単位](../GLOSSARY.md#term-ou)（OU）へ移動すること自体は可能です[[3]](#ch35-ref-3)。ただし移動先の ACL や継承、適用されるポリシーが旧オブジェクトへ及ぶため、それらと旧名を参照する設定を評価してから行ってください。削除、リンクの解除、移行の取り消しはそれぞれ異なる操作であり、個別に検証が要ります。

<a id="ch35-dmsa-migration-e3b0049" name="ch35-dmsa-migration-e3b0049"></a>

#### 2.6.5 移行の取り消し（Undo と Reset）

移行を取り消すコマンドレットには、`Undo-ADServiceAccountMigration` と `Reset-ADServiceAccountMigration` の 2つがあります[[3]](#ch35-ref-3)[[4]](#ch35-ref-4)。`Undo-ADServiceAccountMigration` は直前の移行フェーズを 1段階戻すコマンドレットで、開始段階（状態 `1`）で実行すると両アカウントのリンクを解除し、完了段階（状態 `2`）で実行すると開始段階（状態 `1`）へ戻します[[23]](#ch35-ref-23)。これに対し、`Reset-ADServiceAccountMigration` は移行状態をリセットし、dMSA と旧サービス アカウントのリンクを解除して非アクティブな状態へ戻します[[4]](#ch35-ref-4)[[24]](#ch35-ref-24)。取り消しやリセットを実行するときは、実行前後で `msDS-DelegatedMSAState`、双方のリンク属性、SPN の登録先、旧アカウントの有効状態（`Enabled`）、許可ホスト一覧を照会し、期待した状態へ戻ったことを確かめてください。

戻す可能性があるなら、復旧の設計として、旧オブジェクトの保持、変更前の属性・SPN・ACL・委任設定の記録、サービスの設定、対象ホストの一覧、複製の状態を用意しておいてください。戻した後も、発行済みのチケットやホストのコンテキストがすぐにすべて作り直されるとは限りません。

dMSA のパスワードは強制的にリセットできません[[3]](#ch35-ref-3)。そのため、一般ユーザーのパスワード リセットのように、鍵を好きな時刻に更新する運用はできません。

<a id="ch35-dmsa-migration-b6613b6" name="ch35-dmsa-migration-b6613b6"></a>

#### 2.6.6 RODC の背後のホストと分断されたサイト

書き込み可能 DC に接続できない RODC の背後のアプリケーション サーバーでも、次の 2つを満たせば dMSA はサポートされます[[3]](#ch35-ref-3)。(1) dMSA が RODC にキャッシュされています。(2) そのサーバーのコンピューター アカウントを、dMSA の `PrincipalsAllowedToRetrieveManagedPassword` に手動で加えてあります（例：`Set-ADServiceAccount -Identity dMSAFinApp -PrincipalsAllowedToRetrieveManagedPassword Client$`）。

一方、移行の開始と完了では、セキュリティ記述子の問い合わせと変更のために書き込み可能 DC へのアクセスが必要です[[2]](#ch35-ref-2)。RODC の背後でも使えるという条件は条件を満たした dMSAの運用時の認証についてであり、書き込み可能 DC が必要という条件はアカウント移行の管理操作についてです。この 2つは矛盾しません。[2.6.1節](#ch35-dmsa-migration-1de24d9)で見たように、移行中の許可ホストの自動の追加はセキュリティ記述子の変更なので、書き込み可能 DC に届かないホストでは手動の追加になります。RODC の背後で運用時の認証が成立するかは、dMSA が RODC にキャッシュされているか（パスワード複製ポリシー（PRP）の許可）、対象ホストが取得許可に入っているか、更新と複製が済んでいるかで決まります。管理操作と運用時認証という2つの場面の違いを[図35-9](#figure-35-managed-service-accounts-14)に示します。

<a id="figure-35-managed-service-accounts-14" name="figure-35-managed-service-accounts-14"></a>

![図35-9 分断されたサイトで dMSA が使える条件](../images/35-managed-service-accounts-14.png)

**図35-9**　分断されたサイトで dMSA が使える条件

[図35-9](#figure-35-managed-service-accounts-14)のように、書き込み可能 DC に届かないサイトであっても、RODC に dMSA がキャッシュされ、アプリケーション サーバーのコンピューター アカウントを取得許可へ手動で加えてあれば、条件を満たした dMSAの運用時認証は成立します。これに対して、移行の開始・完了や許可ホストの自動追加はセキュリティ記述子の変更を伴うため書き込み可能 DC へのアクセスが必要であり、届かないサイトのホストは手動で許可を加えておきます。

gMSA と dMSA は名前が似ていても、RODC で使える条件が同じとは限りません。サイトを分断した状態の試験では、初回の起動、再起動、既存のプロセスの継続、パスワードの更新、TGT の更新、後段のリソースへのアクセスを分けて確かめます。DC に接続できないときに「サービスは動いている」ことが確かめられても、それは動き続けているプロセスの状態にすぎず、新しい認証が成功する証拠にはなりません。

<a id="ch35-dmsa-migration-a089e4e" name="ch35-dmsa-migration-a089e4e"></a>

#### 2.6.7 委任と認証ポリシーの引き継ぎ

サービスがバックエンドへ利用者として接続する場合、gMSA や dMSA にしただけでは委任は成立しません。SPN、制約付き委任、リソースベースの制約付き委任、利用者の側の委任不可の設定、サービスの偽装レベルを、バックエンドに合わせて整える必要があります。sMSA や gMSA のオブジェクトには、`Active Directory Users and Computers`（Active Directory ユーザーとコンピューター、`dsa.msc`）のプロパティ画面に `Delegation`（委任）タブが表示されません。このため、gMSA に制約付き委任を構成するときは、PowerShell で属性を設定します[[20]](#ch35-ref-20)[[22]](#ch35-ref-22)。Kerberos のみの制約付き委任では `Set-ADAccountControl -Identity <gMSA$> -TrustedForDelegation $false -TrustedToAuthForDelegation $false` とします。プロトコル遷移を使う制約付き委任では `-TrustedForDelegation $false -TrustedToAuthForDelegation $true` を指定します[[22]](#ch35-ref-22)。`-TrustedForDelegation $true` は非制約委任を有効化するフラグであり、`-TrustedToAuthForDelegation $true` とは同時に設定できません[[22]](#ch35-ref-22)。許可する後段のサービス SPN は `Set-ADServiceAccount -Add @{'msDS-AllowedToDelegateTo' = ...}` で指定します[[22]](#ch35-ref-22)。リソースベースの制約付き委任を使う場合は、後段側のオブジェクトの `PrincipalsAllowedToDelegateToAccount` で前段の gMSA を許可します（[第31章 3.6.6節](31-kerberos.md#ch31-delegation-7ec603c)）。

dMSA の移行は、`msDS-AllowedToDelegateTo`、`msDS-AllowedToActOnBehalfOfOtherIdentity`、認証ポリシーやサイロなどを新しい dMSA に引き継ぎます（[2.6.3節](#ch35-dmsa-migration-3265605)）[[2]](#ch35-ref-2)。ただし、属性がコピーされたことは、依存するアプリケーションの2段目の認証が成功することまでは保証しません。実際の前段と後段のサービスで、成功と拒否の両方を試験してください。

旧アカウントが非制約委任を使っていた場合、dMSA への移行の完了後は動作しなくなります[[2]](#ch35-ref-2)。Credential Guard が有効なコンピューターでは、Kerberos の非制約委任そのものが使えないため、代わりに制約付き委任とリソースベースの制約付き委任を使います[[10]](#ch35-ref-10)。互換性を保つために広い委任を新しい主体へ機械的に付け直すと、後段の範囲が広がるので、必要な対象サービスに限定し、バックエンドが誰の身元を受け入れるかを明示します。

さらに詳しく：[3.1.3 移行リンクの検証と CVE-2025-53779](#ch35-managed-account-security-8b26faf)

実機で確かめる：[4.4 dMSA の移行状態と SPN の登録先を確認する](#ch35-observe-dmsa-migration)、[4.5 dMSA の移行状況をイベントで確認する](#ch35-dmsa-migration-c778204)、[4.6 RODC 配下で dMSA を利用する前提属性を確認する](#ch35-observe-rodc-os-version-dmsa)

<a id="ch35-observations" name="ch35-observations"></a>

### 2.7 状態の確認に使う値とコマンド

gMSA と dMSA の調査で確認する主な値・イベントと、対応する節を次の表にまとめます。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| KdsSvc のイベント 4004 | KDS のルート キーを作成した記録。各 DC に複製され利用できるかは別に確認 | [画面35-9b](#ch35-screen-verify-30-03-b) | [2.3.4節](#ch35-gmsa-password-and-hosts-78567a7)、[4.2.3節](#ch35-screen-verify-30-03-a-section) |
| `PrincipalsAllowedToRetrieveManagedPassword` | 管理パスワードの取得を許可された主体。ホスト上でのサービス ログオンの成否は別 | `Get-ADServiceAccount` | [4.7.1節](#ch35-service-account-diagnosis-00d6aed)、[4.7節](#ch35-service-account-diagnosis) |
| 移行時の `msDS-DelegatedMSAState` と SPN の登録先 | 作成直後・開始後・完了後で異なる状態と、どちらの主体が SPN を持つか | [画面35-12a](#ch35-screen-verify-30-05-a)〜[画面35-12c](#ch35-screen-verify-30-05-c) | [2.6.3節](#ch35-dmsa-migration-3265605)、[4.4.1節](#ch35-screen-verify-30-05-a-section) |
| Kerberos ログのイベント 307・308・309 | ホスト側の移行の認識、取得許可への追加の試行、鍵取得の試行を区別する記録 | イベント ビューアー（Kerberos の Operational ログ） | [4.5節](#ch35-dmsa-migration-c778204)、[4.4節](#ch35-observe-dmsa-migration) |

<a id="ch35-details" name="ch35-details"></a>

## 3. 詳細：セキュリティ境界・バージョン差・パスワード更新とパラメータ

<a id="ch35-managed-account-security" name="ch35-managed-account-security"></a>

### 3.1 セキュリティの境界

前提：[2.3 gMSA の仕組み](#ch35-gmsa-password-and-hosts)、[2.5 dMSA の仕組み](#ch35-dmsa-host-identity)、[2.6 旧サービス アカウントから dMSA への移行](#ch35-dmsa-migration)

gMSA と dMSA はパスワードの管理を自動化しますが、だれがその主体を使えるか、だれがオブジェクトを変えられるかは、管理者が守る範囲として残ります。許可されたホストの侵害、AD オブジェクトの変更権限、移行リンクの保護、複数ホストでの主体共有は、それぞれ別の境界として防御します。境界を守るには、AD の権限委任の設計（[第41章](41-administrative-delegation.md#ch41-delegation-scope)）と攻撃の検知・防御（[第62章](62-security-attacks-defense-tier-model.md#ch62-hybrid-identity-protection)）の両面が要ります。

<a id="ch35-managed-account-security-3d2b0b1" name="ch35-managed-account-security-3d2b0b1"></a>

#### 3.1.1 許可されたホストの侵害

gMSA のパスワードの取得を許可したホストが侵害されると、そのサービス アカウントのパスワードの利用とリソースへのアクセスが危険にさらされます。gMSA の長いランダムなパスワードはオフラインでの推測を難しくしますが、許可された場所からの直接の利用は防げません。

dMSA はホストの身元への結合と資格情報の保護を強化しますが、許可ホスト上の正規のプロセスの悪用、許可情報の変更、AD の管理権限の侵害は、別のリスクとして残ります。そのため、ホストのアプリケーション制御、更新、サービスの分離、Credential Guard、監査、管理者のログオン先の制限を組み合わせて守ります。

<a id="ch35-managed-account-security-6dc1a75" name="ch35-managed-account-security-6dc1a75"></a>

#### 3.1.2 AD のオブジェクトを変更できる権限

サービス アカウントのオブジェクトの作成と属性の変更、SPN、許可ホスト、旧アカウントと dMSA のリンク、移行状態、リソース ACL を変更できる権限は、影響が大きい権限です。これらを書き換えられると、サービスの身元や、その主体で到達できる範囲を変えられるからです。名前の末尾が `$` であっても、gMSA や dMSA のオブジェクトは影響の大きい権限の対象として扱います。

移行のリンクや状態を手動で書き込んでも、正規の移行と同じ安全な結果が得られるわけではありません。そのため、サポートされた管理処理、必要な権限、更新済みの DC、監査を使い、異常なリンクや許可の変更を検知します。

<a id="ch35-managed-account-security-8b26faf" name="ch35-managed-account-security-8b26faf"></a>

#### 3.1.3 移行リンクの検証と CVE-2025-53779

[2.6節](#ch35-dmsa-migration)で見たとおり、正規の移行では、dMSA 側の `msDS-ManagedAccountPrecededByLink` が旧アカウントを指し、旧アカウント側の `msDS-SupersededManagedAccountLink` が dMSA を指します。リンクは双方向にそろい、状態の値も両側で進みます。移行を完了した dMSA には、旧アカウントの権限が引き継がれます。この引き継ぎの判定には、2025年に公開された脆弱性 CVE-2025-53779（発見者の呼び名は BadSuccessor）がありました。

この脆弱性は Windows Kerberos の特権昇格として 2025-08-12 の更新で修正されました[[13]](#ch35-ref-13)。悪用に成功すると、攻撃者はドメイン管理者の権限を得られます[[13]](#ch35-ref-13)。攻撃者が書き込む属性は、`msDS-ManagedAccountPrecededByLink`（dMSA がだれの代わりに動くかを示す属性）と、移行の完了を示す `msDS-DelegatedMSAState`（値 `2`）です[[14]](#ch35-ref-14)。修正前の KDC は、dMSA 側の `msDS-ManagedAccountPrecededByLink` と完了を示す `msDS-DelegatedMSAState` の 2 だけを見て、リンク先のアカウントとそのグループの SID を dMSA の特権属性証明書（[PAC](../GLOSSARY.md#term-pac)）に入れていました[[14]](#ch35-ref-14)。AD では、オブジェクトの作成者はそのオブジェクトの属性を書き換えられます。そのため、いずれかの OU で dMSA の作成権限（`msDS-DelegatedManagedServiceAccount` またはすべての子オブジェクトの作成）を持つ主体は、作成した dMSA の属性も変更できました。その結果、リンク先アカウント自体への権限を持たなくても、Domain Admins を含む任意のアカウントをリンク先に指定できました[[14]](#ch35-ref-14)。

修正後の KDC は、チケットの発行時に dMSA から移行元への一方向リンクを移行として扱わず、移行元の側も dMSA を指しているか（正規の移行と同じ双方向の組み合わせか）を確かめる挙動へ変わりました[[15]](#ch35-ref-15)。ただし、属性への書き込みそのものは修正後も制限されていませんこの検証処理の内部仕様は Microsoft から詳細が公開されておらず、ここで述べた挙動はセキュリティ研究者の解析に基づきます[[15]](#ch35-ref-15)。正規の移行と偽のリンクで、リンクの向きがどう違うかを[図35-10](#figure-35-managed-service-accounts-12)に示します。

<a id="figure-35-managed-service-accounts-12" name="figure-35-managed-service-accounts-12"></a>

![図35-10 移行リンクを KDC が確かめる範囲と CVE-2025-53779](../images/35-managed-service-accounts-12.png)

**図35-10**　移行リンクを KDC が確かめる範囲と CVE-2025-53779

[図35-10](#figure-35-managed-service-accounts-12)で比べると、正規の移行では dMSA と旧アカウントが双方向に互いを指し合いますが、悪用の条件となるのは、作成した dMSA 側から任意のアカウントを指す一方向のリンクだけを書き込める状況です。

修正の前後で、KDC が 2つのリンクをどう扱うかを次の表で比較します。

| KDC | 正規の移行（双方向のリンク） | 偽のリンク（一方向だけ） |
|---|---|---|
| 修正前 | 旧アカウントの権限を引き継ぐ | 任意のアカウントの権限を引き継ぐ |
| 修正後 | 旧アカウントの権限を引き継ぐ | 移行として扱わない |

修正前の KDC は dMSA 側の情報だけで権限を引き継いでいたため、偽の一方向リンクでも任意のアカウントの権限が引き継がれてしまいました。修正後の KDC はチケット発行時に移行元からも dMSA を指しているかを確かめるため、一方向のリンクは移行として扱われません。ただし、リンク属性を書き込む権限自体は修正後も制限されていません。

防御では、まず Windows Server 2025 の DC に 2025年8月以降の更新プログラムを適用してください。次に、dMSA を作成できる権限がどの OU やコンテナーでだれに委任されているかを棚卸しし、[Tier 0](../GLOSSARY.md#term-tier-model) の管理者に絞ってください。作成できる主体は、自分が作った dMSA の属性も書き換えられるからです。さらに、dMSA の作成と、移行リンク・状態の属性および `msDS-GroupMSAMembership` の変更を監査します。そのために、対象に[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）を設定して `Directory Service Changes` の監査を有効にし、DC が作成イベント `5137` と変更イベント `5136` を記録するようにしてください[[16]](#ch35-ref-16)[[17]](#ch35-ref-17)。正規の移行は `Start-ADServiceAccountMigration` などの管理コマンドで行うため（2.6節）、変更履歴と突き合わせて、作業予定のない時刻のリンク変更や計画外の dMSA 作成を監視してください。

<a id="ch35-managed-account-security-cffaa5b" name="ch35-managed-account-security-cffaa5b"></a>

#### 3.1.4 主体を共有する範囲

1つの主体を広いホスト群で共有すると、監査で利用者を区別しにくくなり、リソースの権限が合算されます。アカウントの数を減らすよりも、独立したワークロード、管理者、パスワードの取得範囲、バックエンドの権限を、できる限り分離します。

<a id="ch35-version-differences" name="ch35-version-differences"></a>

### 3.2 バージョンによる違い

前提：[2.2 管理されたサービス アカウントの種類](#ch35-managed-account-types)、[2.5.2 dMSA を使うための条件](#ch35-dmsa-host-identity-8cefaea)

管理されたサービス アカウントの機能は、Windows Server のバージョンごとに次のように対応しています。

| 機能 | 2016 の DC | 2019 の DC | 2022 の DC | 2025 の DC |
| --- | --- | --- | --- | --- |
| sMSA（Windows Server 2008 R2 で導入）[[1]](#ch35-ref-1) | 使える | 使える | 使える | 使える |
| gMSA と KDS（Windows Server 2012 で導入。ドメイン／フォレスト機能レベル 2012 以上）[[1]](#ch35-ref-1)[[9]](#ch35-ref-9) | 使える | 使える | 使える | 使える |
| dMSA[[2]](#ch35-ref-2)[[3]](#ch35-ref-3) | 使えない | 使えない | 使えない | 使える（利用する全ホストの条件は[2.5.2節](#ch35-dmsa-host-identity-8cefaea)） |
| 暗号の種類が未設定のアカウントの既定 `0x18`（KB5073381）[[7]](#ch35-ref-7) | 2026-04-14 以降の更新で共通 | 同左 | 同左 | 同左 |

2026年の Kerberos の暗号の既定の変更も、gMSA の動作に関わります（[3.2.1節](#ch35-version-differences-5a98ef6)）。

<a id="ch35-version-differences-5a98ef6" name="ch35-version-differences-5a98ef6"></a>
<a id="ch35-version-differences-d517dd2" name="ch35-version-differences-d517dd2"></a>

#### 3.2.1 2026年の RC4 既定の変更

KB5073381 より前は、`msDS-SupportedEncryptionTypes` がないと、DC はそのアカウントが強い暗号に対応しないものとして扱い、ホストで RC4 を無効にしていれば認証は常に失敗しました。そのため管理されたサービス アカウント（MSA）には Advanced Encryption Standard（AES）を構成することになっていました（gMSA の概要[[1]](#ch35-ref-1)の説明）。KB5073381 の更新を適用した KDC が強制の段階に入ると、暗号の種類を明示していないアカウントの既定は AES-SHA1 の `0x18` になります[[7]](#ch35-ref-7)。アカウントの `msDS-SupportedEncryptionTypes` か、KDC の `DefaultDomainSupportedEncTypes` で明示した設定があれば、その値が使われます[[7]](#ch35-ref-7)。段階は、2026-01-13 に監査、2026-04-14 に強制で、2026-07 以降の更新では `RC4DefaultDisablementPhase` の読み取りが廃止され、強制の段階が自動で有効になります。[画面35-7a](#ch35-screen-verify-30-01-a)の gMSA は `28`（RC4 を含む明示値）なので、この既定の変更の対象になりません。

この変更は、「gMSA なら RC4 を絶対に使わない」「すべてのサービスの RC4 を削除した」という意味ではありません。暗号は、TGT の保護、サービスチケットの暗号化部分の暗号、チケット内のセッション鍵、アカウントの鍵というように、別々に決まります。たとえば Windows Server 2025 の DC は RC4 の TGT を発行しませんが、サービスチケットの暗号には RC4 を使う例外があります（[第31章](31-kerberos.md#ch31-encryption-basics)）。RC4 から AES へ切り替えるときは、サービス アカウントの暗号設定と鍵、実際に発行されたイベントの両方を確認してください。

gMSA の概要[[1]](#ch35-ref-1)にある前の動作の説明（この節の最初の段落）は、KB5073381 の更新より前の動作です。2026年の RC4 既定の変更が及ぶ範囲は、KB5073381 の適用段階（監査、強制）と、アカウントの暗号の種類の設定で決まります。周辺の認証・保護機能の既定動作も、次のようにそれぞれ異なる条件で決まります。

| 変更 | 決まる条件 |
| --- | --- |
| NTLMv1／DES の削除 | OS のバージョン（[第32章 2.6節](32-ntlm-authentication.md#ch32-lm-levels)・第31章 2.13節） |
| RC4 の既定無効化（`0x18`） | KB5073381 以降の更新プログラムと適用段階[[7]](#ch35-ref-7) |
| Credential Guard の既定有効化 | Windows Server 2025（DC を除くドメイン参加サーバー）のハードウェア要件と設定[[10]](#ch35-ref-10) |
| NTLMv2 の非推奨と PAC 検証の強化 | OS のバージョンおよび各セキュリティ更新プログラムの段階（第32章 2.6節・[3.6節](32-ntlm-authentication.md#ch32-reduction-plan)、[第31章 3.5節](31-kerberos.md#ch31-pac-enforcement-and-filtering)） |

障害切り分けでは、DC と利用ホスト双方の OS ビルド・適用済み更新プログラム・明示ポリシーと、対象アカウントの暗号属性をそろえて突き合わせてください。

<a id="ch35-gmsa-password-and-hosts-7ec2bda" name="ch35-gmsa-password-and-hosts-7ec2bda"></a>

### 3.3 現在と前のパスワード

前提：[2.3 gMSA の仕組み](#ch35-gmsa-password-and-hosts)

DC は gMSA の現在と前のパスワードを返し、ホストが更新の前後でも動作を続けられるようにします[[1]](#ch35-ref-1)[[11]](#ch35-ref-11)。Kerberos のチケットはサービスのアカウントの鍵で暗号化されるので（[第31章](31-kerberos.md#ch31-keys-and-kvno)）、パスワードが変わった直後でも、ホストが前のパスワードを持っていれば、変更の前に古い鍵で作られたチケットを受け付けられます。複数のサービス インスタンスが同じ主体を使う場合でも、DC が各ホストにパスワードを返すので、手作業ですべてのホストに同一のパスワードを同期する必要はありません[[1]](#ch35-ref-1)。

パスワード更新の前後で DC が返す値と、既存チケットを復号できる仕組みを[図35-11](#figure-35-managed-service-accounts-10)に示します。

<a id="figure-35-managed-service-accounts-10" name="figure-35-managed-service-accounts-10"></a>

![図35-11 パスワードの更新前後でチケットを復号できる理由](../images/35-managed-service-accounts-10.png)

**図35-11**　パスワードの更新前後でチケットを復号できる理由

[図35-11](#figure-35-managed-service-accounts-10)が示すとおり、パスワードが更新されると「現在」のパスワードは世代 2 へ進み、直前まで現在だった世代 1 は「前」のパスワードへ移ります。更新前に世代 1 の鍵で暗号化されたチケットは、有効期間内であれば更新後もサービスへ届きますが、ホスト側が「前」のパスワードとして世代 1 の鍵を保持しているため、サービスはそのままチケットを復号できます。なお、パスワードの更新周期は数十日単位、チケットの有効期間は通常時間単位であり、両者は別の仕組みで決まります。

前のパスワードが使えるので、長期間オフラインだったホストも再認証できる場合があります[[1]](#ch35-ref-1)。ただし、オフラインの期間の上限は示されていないので、どれだけ長くオフラインでも必ず再認証が成功するとは限りません。成否は、ホストの DC への到達性、アカウントの状態、パスワード取得の許可、製品のログオンと更新の処理、キャッシュに依存します。オフラインの期間、サービスの再起動、パスワード更新の境界を試験してください。

<a id="ch35-gmsa-password-and-hosts-af56edb" name="ch35-gmsa-password-and-hosts-af56edb"></a>

### 3.4 更新の間隔と暗号の種類

前提：[2.3 gMSA の仕組み](#ch35-gmsa-password-and-hosts)

管理パスワードの更新間隔と、Kerberos チケットの寿命は異なります。数十日単位の管理パスワードの更新と、時間単位の TGT・サービスチケットの有効期間は、別の仕組みで動きます。パスワードが変わると長期鍵も変わりますが、すでに発行されたチケットは古い鍵で暗号化されたままです。この古い鍵で作られたチケットを受け付けられるのは、[3.3節](#ch35-gmsa-password-and-hosts-7ec2bda)で見た前のパスワードをホストが持っているからです。

`ManagedPasswordIntervalInDays` を指定しない場合の既定値は 30日です[[9]](#ch35-ref-9)。この間隔は作成時にだけ設定でき、既存の gMSA の間隔は変更できません[[9]](#ch35-ref-9)。[画面35-7a](#ch35-screen-verify-30-01-a)の `{30}` は、この既定の値です。表示名や取得許可のように後から変更できる設定とは扱いが違い、間隔を変えたいなら新しい gMSA が必要になります。新しい主体に置き換えると、SID、SPN、リソース ACL、ホストの設定を対応付け直すことになります。

`msDS-SupportedEncryptionTypes` は、アカウントが対応する暗号の種類を示す設定です。AES のビットを設定しただけでは、必要な鍵がすべて正しく生成・配置されたとは限らず、設定の値と実際の動作が一致しているかは別に確かめる必要があります。実際にどの暗号が使われるかは、アカウントが持つ鍵、ホストの対応、KDC のポリシー、クライアントが要求する暗号の組み合わせで決まるので、これらを併せて確かめます。2026年の RC4 既定変更により、未設定時の既定の暗号の種類は AES のみになります（[3.2.1節](#ch35-version-differences-5a98ef6)）。

<a id="ch35-values-and-limits" name="ch35-values-and-limits"></a>

### 3.5 設定値・既定値・上限の一覧

この章で扱った gMSA・dMSA および KDS ルート キーの主な設定値、既定値、イベントを一覧にします。

| 項目 | 値・既定 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| KDS ルート キー作成後の待機時間（本番） | 最大 10時間（書き込み可能な全 DC への複製と有効開始時刻の到達を待つ） | [2.3.4節](#ch35-gmsa-password-and-hosts-78567a7) | [4.2.3節](#ch35-screen-verify-30-03-a-section)、[4.2.4節](#ch35-screen-verify-30-03-b-section) |
| gMSA の利用前提となる機能レベル | ドメイン／フォレスト機能レベル Windows Server 2012 以上 | [2.4.1節](#ch35-gmsa-deployment-10301af) | [2.2.3節](#ch35-observe-gmsa-schema-definition) |
| `ManagedPasswordIntervalInDays`（gMSA パスワード更新間隔） | 既定 `30` 日（作成時のみ指定可能、作成後は変更不可） | [3.4節](#ch35-gmsa-password-and-hosts-af56edb) | [4.2.1節](#ch35-screen-verify-30-01-a-section)、[2.4.6節](#ch35-observe-adserviceaccount-cmdlets) |
| dMSA の利用前提（DC とホスト） | 有効な KDS ルート キー、検出可能な Windows Server 2025 DC が最低 1台、全利用ホストが dMSA 対応 OS かつ `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters\DelegatedMSAEnabled = 1`（または対応[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）） | [2.5.2節](#ch35-dmsa-host-identity-8cefaea) | [4.2.3節](#ch35-screen-verify-30-03-a-section)、[4.5節](#ch35-dmsa-migration-c778204)、[2.2.3節](#ch35-observe-gmsa-schema-definition)、[4.6節](#ch35-observe-rodc-os-version-dmsa) |
| `msDS-DelegatedMSAState` の状態値 | `0`（作成直後）、`1`（移行開始）、`2`（移行完了）、`3`（移行なしの単独 dMSA） | [2.5.4節](#ch35-dmsa-host-identity-4531fb5)、[2.6.3節](#ch35-dmsa-migration-3265605) | [4.4.1節](#ch35-screen-verify-30-05-a-section) |
| dMSA 移行の待機期間の目安 | セキュリティ記述子変更から完了まで最低 `14` 日、開始状態のまま `28` 日保持を推奨 | [2.6.2節](#ch35-dmsa-migration-77b7f9b) | — |
| 主な確認イベント ID | `4004`（KdsSvc Operational：ルート キー作成）、`3085`（Directory Service：dMSA 移行操作）、`307`／`308`／`309`（ホスト側 Kerberos Operational：移行検出・許可追加・鍵取得）、`5136`／`5137`（Security：dMSA 変更・作成監査） | [2.3.4節](#ch35-gmsa-password-and-hosts-78567a7)、[3.1.3節](#ch35-managed-account-security-8b26faf) | [4.2.4節](#ch35-screen-verify-30-03-b-section)、[4.5節](#ch35-dmsa-migration-c778204) |
| `msDS-SupportedEncryptionTypes` 未設定時の既定（KB5073381） | `0x18`（AES-SHA1 のみ。2026-01-13 監査、2026-04-14 強制、2026-07 `RC4DefaultDisablementPhase` 撤去） | [3.2.1節](#ch35-version-differences-5a98ef6) | [4.2.1節](#ch35-screen-verify-30-01-a-section) |

出典は、各行の説明の節に示した参照番号のとおりです。

<a id="ch35-hands-on" name="ch35-hands-on"></a>

## 4. 実機で確かめる：gMSA・dMSA の取得許可・移行状態・イベントの動作と設定による違い

<a id="ch35-ho-tools" name="ch35-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

複数の機能にまたがる症状は、[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)の図で、最初の確認コマンドと該当する章に分けられます。

本章の確認で扱う状態変更操作は次のとおりです。

| 節・操作 | 変わること | 戻し方と確認 |
|---|---|---|
| [4.2.2節](#ch35-screen-verify-30-02-a-section)・[4.2.5節](#ch35-screen-verify-30-03-c-section) gMSA の取得許可変更とホストへのインストール | gMSA の `PrincipalsAllowedToRetrieveManagedPassword` が更新され、対象サーバーに gMSA がキャッシュされます。 | 検証用 gMSA はホストで `Uninstall-ADServiceAccount` を実行した後に `Remove-ADServiceAccount` で削除します。既存 gMSA で試した場合は元の許可一覧を復元します。 |
| [4.2.3節](#ch35-screen-verify-30-03-a-section)・[4.2.6節](#ch35-screen-verify-35-15-section) KDS ルート キーの作成（未作成環境のみ）と隔離 DC での時刻進行による自動更新確認 | 構成パーティションにフォレスト共通のルート キーが作られます。ほかの gMSA が依存し得るため、検証後にルート キーを削除して戻す前提にはできません[[5]](#ch35-ref-5)。また、時刻を `+2` 日進める操作は Kerberos チケットや複製時刻に影響します。 | 既存のルート キーがある環境では新規作成せず読み取りのみを行います。未作成状態からのオンデマンド生成や時刻進行による自動更新は、本番から完全に切り離した検証専用の単一 DC フォレスト（例：`lab.example.com`）に限定し、`W32Time` を止めて確認した直後に時刻とサービスを元に戻します。 |
| [4.3.1節](#ch35-screen-verify-30-04-a-section) gMSA を実行主体とする検証用タスクの登録 | 対象サーバーのタスク スケジューラに検証用タスクが登録・実行されます。 | 確認後に `Unregister-ScheduledTask -Confirm:$false` で検証用タスクを削除し、`$env:TEMP` の一時出力ファイルを削除します。 |
| [4.4.1節](#ch35-screen-verify-30-05-a-section)・[4.5節](#ch35-dmsa-migration-c778204)・[4.6節](#ch35-observe-rodc-os-version-dmsa) dMSA 移行の開始・完了とクライアント設定・Operational ログ有効化 | 移行完了で旧アカウントが無効化されて SPN が dMSA へ移り、ホストの `DelegatedMSAEnabled` と `Microsoft-Windows-Kerberos/Operational` ログが有効になります。 | 検証専用の旧アカウントと dMSA で実施し、本番運用では移行完了後も旧アカウントを削除しません[[3]](#ch35-ref-3)[[4]](#ch35-ref-4)。検証専用アカウントを撤去するときは 4.6節の末尾で `Reset-ADServiceAccountMigration` 後に dMSA を削除します。ログとレジストリ値は 4.5節の末尾で元の状態へ戻します。 |

第4部で作成・使用する試験用オブジェクトの一覧は次のとおりです。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `gmsa-test1` | gMSA | 4.2.2節で作成・許可切替確認 | 4.2.2節の末尾でアンインストール・削除 |
| `Verify-gMSA-Task`、`$env:TEMP\gmsa-whoami.txt` | スケジュール タスク、一時ファイル | 4.3.1節で登録・出力確認 | 4.3.1節の末尾で登録解除・削除 |
| `OU=Tests`、`svc-legacy1`、`dmsa-app1` | 試験用 OU、従来ユーザー、dMSA | 4.4.1節で作成・移行確認し、4.6節でも参照（`OU=Tests` は 4.5節でも共用） | 4.6節の末尾でリセット・削除（単独実行時は 4.5節末尾でも空なら `OU=Tests` を削除） |
| `svc-legacy2`、`dmsa-app2`、`Verify-dMSA-Task` | 検証用アカウント対、スケジュール タスク | 4.5節で作成し、移行開始・完了とイベント確認 | 4.5節の末尾でタスク登録解除・リセット・アカウント対削除 |
| `DelegatedMSAEnabled`（レジストリ値） | ホスト設定 | 4.5節で変更前の値を控えて設定・イベント確認 | 4.5節の末尾で変更前の値（未設定なら削除）とログ有効状態を復元 |

第2部・第3部の各節と第4部の確認節の対応は次のとおりです。

| 第2部・第3部の節 | 対応する第4部の節 |
| --- | --- |
| [2.3節](#ch35-gmsa-password-and-hosts) | [4.2節](#ch35-observe-gmsa-password-and-hosts)（gMSA の取得許可と KDS ルート キー） |
| [2.4節](#ch35-gmsa-deployment) | [4.3節](#ch35-observe-gmsa-deployment)（gMSA タスク実行） |
| [2.5節](#ch35-dmsa-host-identity)、[2.6節](#ch35-dmsa-migration) | [4.4節](#ch35-observe-dmsa-migration)（移行状態と SPN）、4.5節（移行イベント）、4.6節（RODC 配下の前提属性） |
| 障害の切り分け全般 | [4.7節](#ch35-service-account-diagnosis)（起動や認証に失敗した段階の確認） |

<a id="ch35-observe-gmsa-password-and-hosts" name="ch35-observe-gmsa-password-and-hosts"></a>

### 4.2 gMSA の取得許可と KDS ルート キーの状態を確認する

ホストの取得許可と、DC がパスワードの計算に使う KDS ルート キーの状態を分けて確認します。許可はホストがパスワードを取得できるか、ルート キーは DC がパスワードを計算できるかを決める別の条件です（[2.3節](#ch35-gmsa-password-and-hosts)）。

<a id="ch35-screen-verify-30-01-a-section" name="ch35-screen-verify-30-01-a-section"></a>

#### 4.2.1 gMSA の属性と取得を許可したホスト

[2.3.1節](#ch35-gmsa-password-and-hosts-86f0050)の gMSA の登録情報と取得許可を確認します。次のコマンドは、SPN、暗号の種類、取得を許可された主体だけを照会します。`msDS-ManagedPassword`（平文の現在・前のパスワードを含む構築属性[[11]](#ch35-ref-11)）や KDS ルート キーの鍵の値は、取得しません。`gmsa-app1` は取得許可を設定済みの既存 gMSA の例です（新しく試す場合は、[4.2.2節](#ch35-screen-verify-30-02-a-section)の手順 2 まで進めて作成した `gmsa-test1` に読み替えてください）。

```powershell
Get-ADServiceAccount -Identity 'gmsa-app1' -Server 'dc01.ad.example.com' `
    -Properties ServicePrincipalNames,PrincipalsAllowedToRetrieveManagedPassword,
                msDS-SupportedEncryptionTypes,ManagedPasswordIntervalInDays |
    Select-Object Name,ObjectClass,SID,ServicePrincipalNames,PrincipalsAllowedToRetrieveManagedPassword,
                  msDS-SupportedEncryptionTypes,ManagedPasswordIntervalInDays
(Get-ADServiceAccount -Identity 'gmsa-app1' -Server 'dc01.ad.example.com' `
    -Properties msDS-GroupMSAMembership).'msDS-GroupMSAMembership'.Access |
    Select-Object IdentityReference,AccessControlType
```

<a id="ch35-screen-verify-30-01-a" name="ch35-screen-verify-30-01-a"></a>

![画面35-7a gMSA の属性と取得を許可したホスト](../images/captures/VERIFY-35-01-a.png)

**画面35-7a**　gMSA の属性と取得を許可したホスト

<a id="ch35-screen-verify-30-01-b" name="ch35-screen-verify-30-01-b"></a>

![画面35-7b dsa.msc での gMSA の表示](../images/captures/VERIFY-35-01-b.png)

**画面35-7b**　dsa.msc での gMSA の表示

gMSA `gmsa-app1`（SPN `HTTP/app1.ad.example.com` を登録済み）の属性を `Get-ADServiceAccount` で確認すると、[画面35-7a](#ch35-screen-verify-30-01-a)のようになります。`ObjectClass` が `msDS-GroupManagedServiceAccount` で、SID が表示されている（[相対識別子](../GLOSSARY.md#term-rid)（RID）は `1176`）ので、gMSA が SID を持つ1つの主体であることが分かります。`PrincipalsAllowedToRetrieveManagedPassword` の `CN=SRV01,…` と、`msDS-GroupMSAMembership` の[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）（対象メンバーサーバーの Allow 1件）は、同じ許可を AD モジュール名と LDAP 属性名で見たものです。`msDS-SupportedEncryptionTypes` の `28` は、`4`（RC4）、`8`（AES128）、`16`（AES256）の和で暗号の種類が明示されており、KB5073381 による未設定アカウント既定値（`0x18`）の変更対象には当たりません（[3.2.1節](#ch35-version-differences-5a98ef6)）[[7]](#ch35-ref-7)。`ManagedPasswordIntervalInDays` の `{30}` は作成時の既定値で、後から変更できません（[3.4節](#ch35-gmsa-password-and-hosts-af56edb)）[[9]](#ch35-ref-9)。[画面35-7b](#ch35-screen-verify-30-01-b)は `Active Directory Users and Computers`（Active Directory ユーザーとコンピューター、`dsa.msc`）で同じ OU を開いた一覧で、`Type`（種類）列に `msDS-GroupManagedServiceAccount` が表示されます。

<a id="ch35-screen-verify-30-02-a-section" name="ch35-screen-verify-30-02-a-section"></a>

#### 4.2.2 取得を許可されていないサーバーでの Install と Test

検証用 gMSA `gmsa-test1` を作成し、[2.3.2節](#ch35-gmsa-password-and-hosts-3765ba9)の取得許可一覧にメンバーサーバーが入っていない状態（オフ：登録前）と、DC 側で対象メンバーサーバーのコンピューター アカウントを許可一覧に加えて複製した後の状態（オン：登録後）で、`Install-ADServiceAccount` と `Test-ADServiceAccount` の結果がどう変わるかを比べます。確認後はアンインストールと検証用 gMSA の削除で元の状態へ戻してください。

| 取得許可ホスト登録の状態 | `Install-ADServiceAccount` | `Test-ADServiceAccount` | 起きる動作 |
| --- | --- | --- | --- |
| 登録前（オフ：未許可） | エラーで失敗（`An unspecified error has occurred`） | `False`（許可なし／暗号の種類の不一致の警告） | DC が `msDS-ManagedPassword` を返さず、ホスト側で gMSA を使えない |
| 登録後（オン：対象メンバーサーバーを追加・複製完了） | エラーなく完了（出力なし） | `True` | DC から管理パスワードを取得でき、サービス／タスクの実行主体として利用可能 |

```powershell
# 準備：DC 側で取得許可なしの検証用 gMSA gmsa-test1 を作成する
New-ADServiceAccount -Name 'gmsa-test1' -DNSHostName 'gmsa-test1.ad.example.com' -Server 'dc01.ad.example.com'

# 1. 取得許可がない状態でメンバー サーバー（srv01）の管理者 PowerShell から実行
Install-ADServiceAccount -Identity 'gmsa-test1'
Test-ADServiceAccount -Identity 'gmsa-test1'

# 2. DC 側で取得許可に srv01$ を設定し、複製後に srv01 で再実行
Set-ADServiceAccount -Identity 'gmsa-test1' -PrincipalsAllowedToRetrieveManagedPassword 'srv01$' -Server 'dc01.ad.example.com'
# （srv01 側）
Install-ADServiceAccount -Identity 'gmsa-test1'
Test-ADServiceAccount -Identity 'gmsa-test1'

# 3. 確認後の削除（srv01 で Uninstall 後、DC でオブジェクト削除）
Uninstall-ADServiceAccount -Identity 'gmsa-test1'
Remove-ADServiceAccount -Identity 'gmsa-test1' -Server 'dc01.ad.example.com' -Confirm:$false
```

<a id="ch35-screen-verify-30-02-a" name="ch35-screen-verify-30-02-a"></a>

![画面35-8a 取得を許可されていないサーバーでの Install と Test](../images/captures/VERIFY-35-02-a.png)

**画面35-8a**　取得を許可されていないサーバーでの Install と Test

<a id="ch35-screen-verify-30-02-b" name="ch35-screen-verify-30-02-b"></a>

![画面35-8b 許可の一覧に加えた後の Install と Test](../images/captures/VERIFY-35-02-b.png)

**画面35-8b**　許可の一覧に加えた後の Install と Test

メンバーサーバーの管理者 PowerShell で実行すると、[画面35-8a](#ch35-screen-verify-30-02-a)・[画面35-8b](#ch35-screen-verify-30-02-b)のようになります。[画面35-8a](#ch35-screen-verify-30-02-a)（未許可の状態）では、`Install-ADServiceAccount` が `Cannot install service account. Error Message: 'An unspecified error has occurred'.` で失敗します。`Test-ADServiceAccount` は `False` を返し、このコンピューターに gMSA を使う許可がないか、必要な Kerberos の暗号の種類に対応していないかの、2つの候補を警告します（[画面35-8a](#ch35-screen-verify-30-02-a)）。一方、許可一覧に対象メンバーサーバーのコンピューター アカウントを設定して複製された後の[画面35-8b](#ch35-screen-verify-30-02-b)では、`Install-ADServiceAccount` が正常終了し、`Test-ADServiceAccount` が `True` を返します。

<a id="ch35-screen-verify-30-03-a-section" name="ch35-screen-verify-30-03-a-section"></a>

#### 4.2.3 構成パーティションの KDS ルート キーを確認する

[2.3.4節](#ch35-gmsa-password-and-hosts-78567a7)で説明した KDS ルート キーの有無と有効開始時刻によって、gMSA の作成と管理パスワード取得の成否が次のように変わります。

| KDS ルート キーの状態 | `New-ADServiceAccount` / `Test-ADServiceAccount` の動作 | 確認ポイント |
| --- | --- | --- |
| ルート キーなし（未作成） | Learn はルート キーを事前に作成するものとして書いている（[2.3.4節](#ch35-gmsa-password-and-hosts-78567a7)）[[5]](#ch35-ref-5)。Windows Server 2025 の DC が 1台でルート キーがない場合は、作成時に KdsSvc がルート キーを自動作成した（[4.2.6節](#ch35-screen-verify-35-15-section)） | `CN=Master Root Keys` 配下に `msKds-ProvRootKey` が 0件 |
| 作成直後（有効開始時刻前・未複製） | まだ複製されていない DC や有効時刻前は取得が失敗し得る | `msKds-UseStartTime` が現在時刻より未来、または対象 DC へ未複製 |
| 作成済み・有効開始時刻経過・全 DC 複製済み | どの書き込み可能 DC でも管理パスワードを計算・配布できる | 各 DC で `msKds-ProvRootKey` が見え、`Test-ADServiceAccount` が `True` になる |

ドメインコントローラー（`Get-KdsRootKey` の実行には Domain Admins または Enterprise Admins 相当の権限が必要）で、KDS ルート キーの存在と時刻属性を `Get-KdsRootKey` と構成パーティション上の `msKds-ProvRootKey` オブジェクト照会の両方で確認します。ルート キーの鍵データ自体は表示せず、識別子と作成時刻・有効開始時刻だけを取得します。複製状態を各 DC で比較するときは `-Server` に対象 DC 名を指定してください。

```powershell
Get-KdsRootKey | Select-Object KeyId,CreationTime,EffectiveTime
$cfg = (Get-ADRootDSE -Server 'dc01.ad.example.com').configurationNamingContext
Get-ADObject -SearchBase "CN=Master Root Keys,CN=Group Key Distribution Service,CN=Services,$cfg" `
    -Filter "objectClass -eq 'msKds-ProvRootKey'" -Properties msKds-CreateTime,msKds-UseStartTime `
    -Server 'dc01.ad.example.com' |
    Select-Object Name,ObjectClass,
        @{n='CreationTime';e={[datetime]::FromFileTime($_.'msKds-CreateTime')}},
        @{n='EffectiveTime';e={[datetime]::FromFileTime($_.'msKds-UseStartTime')}}
```

<a id="ch35-screen-verify-30-03-a" name="ch35-screen-verify-30-03-a"></a>

![画面35-9a 構成パーティションの KDS ルート キー（msKds-ProvRootKey オブジェクト）](../images/captures/VERIFY-35-03-a.png)

**画面35-9a**　構成パーティションの KDS ルート キー（msKds-ProvRootKey オブジェクト）

[画面35-9a](#ch35-screen-verify-30-03-a)の下段では、`CN=Master Root Keys,…` 配下の `msKds-ProvRootKey` オブジェクトが 2件表示され、オブジェクト名（`KeyId`）ごとに作成時刻（`CreationTime`）と有効開始時刻（`EffectiveTime`）が確認できます。`3811decf-…` は作成時刻と有効開始時刻が同じ（`Add-KdsRootKey -EffectiveImmediately` で作成）、`0fe58d56-…` は有効開始時刻が作成時刻より過去に設定されています。この画面は 2件が並んだ状態です。Learn は、KDS ルート キーを 1 フォレストに 1 件にするよう示し、複数あると gMSA のパスワードを更新した後に gMSA が失敗し始めると書いています[[21]](#ch35-ref-21)。また、2026年4月の累積更新以降は、有効開始時刻を変えて複数のルート キーを作成していて、DC の OS や更新が混在していると、DC がルート キーを誤った順に並べて gMSA の認証が失敗する場合があります[[25]](#ch35-ref-25)。なお、`Get-KdsRootKey` は KDS サービス経由で鍵の値を含む情報を取得するため[[12]](#ch35-ref-12)、実行コンテキストや権限によっては上段のように空を返す場合があります。`Get-KdsRootKey` が空のときや鍵の値を扱わずにオブジェクト有無と複製状態を調べたいときは、下段のように構成パーティションの `msKds-ProvRootKey` を各 DC に対して照会します。

<a id="ch35-screen-verify-30-03-b-section" name="ch35-screen-verify-30-03-b-section"></a>

#### 4.2.4 KdsSvc のイベント 4004（ルート キーの作成）

[2.3.4節](#ch35-gmsa-password-and-hosts-78567a7)のルート キーを作成した DC で、`Microsoft-Windows-KdsSvc/Operational` ログのイベント `4004` を確認します。イベント ビューアー（`eventvwr.msc`）では `Applications and Services Logs`（アプリケーションとサービス ログ）→ `Microsoft` → `Windows` → `KdsSvc` → `Operational` を開き、イベント ID `4004` で絞り込みます。

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-KdsSvc/Operational'; Id = 4004 } |
    Format-List TimeCreated,Id,Message
```

<a id="ch35-screen-verify-30-03-b" name="ch35-screen-verify-30-03-b"></a>

![画面35-9b KdsSvc のイベント 4004（ルート キーの作成）](../images/captures/VERIFY-35-03-b.png)

**画面35-9b**　KdsSvc のイベント 4004（ルート キーの作成）

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / ソース | `Microsoft-Windows-KdsSvc/Operational` / `Microsoft-Windows-KdsSvc` | KDS サービスの運用ログ |
| イベント ID | `4004`（レベル: `Information`） | AD 構成パーティションに KDS マスター ルート キーを作成した記録 |
| 主な内容 | `Group Key Distribution Service created a master root key in AD.` とルート キーのグローバル一意識別子（GUID） | 記録時刻と GUID が `CN=Master Root Keys` の `msKds-ProvRootKey` と一致するか確認する |

[画面35-9b](#ch35-screen-verify-30-03-b)には、`Group Key Distribution Service created a master root key in AD.` というメッセージと、ルート キーの識別子 `3811decf-…` が記録されており、記録時刻 `2026/11/11 14:07:02` が[画面35-9a](#ch35-screen-verify-30-03-a)の `CreationTime` と一致します[[5]](#ch35-ref-5)[[9]](#ch35-ref-9)。

<a id="ch35-screen-verify-30-03-c-section" name="ch35-screen-verify-30-03-c-section"></a>

#### 4.2.5 メンバーサーバーでの gMSA の Install と Test

[2.3.4節](#ch35-gmsa-password-and-hosts-78567a7)の KDS ルート キーが有効になり複製された環境のメンバーサーバーで、取得許可済みの gMSA `gmsa-web` に対して `Install-ADServiceAccount`、`Test-ADServiceAccount`、`Get-ADServiceAccount` を実行します。`gmsa-web` は取得許可を設定済みの既存 gMSA の例です（新しく試す場合は、[4.2.2節](#ch35-screen-verify-30-02-a-section)の手順 2 まで進めて作成した `gmsa-test1` に読み替えてください）。

```powershell
Install-ADServiceAccount -Identity 'gmsa-web'
Test-ADServiceAccount -Identity 'gmsa-web'
Get-ADServiceAccount -Identity 'gmsa-web' | Select-Object Name,ObjectClass
```

<a id="ch35-screen-verify-30-03-c" name="ch35-screen-verify-30-03-c"></a>

![画面35-9c メンバー サーバーでの gMSA の Install と Test](../images/captures/VERIFY-35-03-c.png)

**画面35-9c**　メンバー サーバーでの gMSA の Install と Test

[画面35-9c](#ch35-screen-verify-30-03-c)では、`Install-ADServiceAccount` がエラーなく完了し、`Test-ADServiceAccount` が `True` を返しています。AD 上に `msDS-GroupManagedServiceAccount` オブジェクトが存在することと、実行ホストが実際に KDS ルート キー経由で計算された管理パスワードを取得できることは別の段階であり、ホスト側ではこの `Test-ADServiceAccount` の `True` で利用可能であることを確かめます。

<a id="ch35-screen-verify-35-15-section" name="ch35-screen-verify-35-15-section"></a>

#### 4.2.6 オンデマンドの KDS ルート キー生成と時刻進行による自動更新を確認する

KDS ルート キーがまだ 1件もない、Windows Server 2025 の DC 1台だけのフォレストで、次の 2点を確かめます。1つは、Windows Server 2025 の「オンデマンドの KDS ルート キー自動生成」です（[2.3.4節](#ch35-gmsa-password-and-hosts-78567a7)）。もう 1つは、`-ManagedPasswordIntervalInDays 1` を設定した gMSA の「取得を契機とするパスワード自動更新」です（[3.3節](#ch35-gmsa-password-and-hosts-7ec2bda)）。時刻を進める操作は Kerberos と複製時刻に影響するため、必ず本番から完全に隔離された単一 DC の検証フォレストだけで実行し、確認直後に時刻と `W32Time` サービスを元に戻してください。

```powershell
# 隔離された Windows Server 2025 検証フォレスト（KDS ルート キー未作成）の DC 上で実行
# [1] KDS ルート キー 0 件の状態で gMSA を作成し、自動生成されたルート キーと KdsSvc ログを確認
Get-KdsRootKey
New-ADServiceAccount -Name 'gmsa-rot' -DNSHostName 'gmsa-rot.ad.example.com' `
    -ManagedPasswordIntervalInDays 1 -PrincipalsAllowedToRetrieveManagedPassword 'Domain Controllers'
Install-ADServiceAccount -Identity 'gmsa-rot'
Test-ADServiceAccount -Identity 'gmsa-rot'
Get-KdsRootKey | Format-List KeyId, CreationTime, EffectiveTime
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-KdsSvc/Operational'; Id = 4002, 4011, 4013 } -MaxEvents 10 |
    Select-Object TimeCreated, Id, Message

# [2] 隔離 DC の時刻を +2 日進め、パスワード取得（Test-ADServiceAccount）の前後で属性と L2 の変化を確認
function Show-GmsaMeta {
    $o = Get-ADServiceAccount 'gmsa-rot' -Properties PasswordLastSet, 'msDS-ManagedPasswordId'
    $id = $o.'msDS-ManagedPasswordId'
    $l0 = [BitConverter]::ToInt32($id, 12); $l1 = [BitConverter]::ToInt32($id, 16); $l2 = [BitConverter]::ToInt32($id, 20)
    "PasswordLastSet = $($o.PasswordLastSet)  msDS-ManagedPasswordId: L0=$l0 L1=$l1 L2=$l2"
}
$orig = Get-Date
Show-GmsaMeta
Test-ADServiceAccount -Identity 'gmsa-rot'
Stop-Service W32Time
try {
    Set-Date $orig.AddDays(2) | Out-Null
    Show-GmsaMeta                             # 最初の取得前：まだ更新されない
    Test-ADServiceAccount -Identity 'gmsa-rot' # 取得を契機に自動更新が発火
    Show-GmsaMeta                             # PasswordLastSet と L2 が更新される
} finally {
    Set-Date $orig | Out-Null
    Start-Service W32Time
}
```

<a id="ch35-screen-verify-35-15" name="ch35-screen-verify-35-15"></a>

![画面35-10 Windows Server 2025 のオンデマンド KDS ルートキー生成と時刻進行による gMSA パスワード自動更新](../images/captures/VERIFY-35-15.png)

**画面35-10**　Windows Server 2025 のオンデマンド KDS ルートキー生成と時刻進行による gMSA パスワード自動更新

| 確認項目 | 画面に表示された値 | 読み方 |
|---|---|---|
| `[1]` ルート キー未作成での `New-ADServiceAccount` | `Get-KdsRootKey` は `(no KDS root key in the forest)`、`New-ADServiceAccount` は `(no error)`、`Test-ADServiceAccount` は `True` | Windows Server 2025 の DC 1台でルート キーがない場合は、KdsSvc がオンデマンドで自動生成し、続けて gMSA を利用できた |
| `[1]` 自動生成されたルート キーと `KdsSvc` イベント | `CreationTime : 2026/12/02 11:04:33`、`EffectiveTime : 2026/12/02 6:59:59`。`KdsSvc/Operational` に `4011 (loaded 0 root keys)` → `4002` → `4013` → `4011 (loaded 1 root key)` | 有効開始時刻が作成時刻より前に設定されるため、DC 1台でルート キーがない場合はすぐにパスワードを計算できた |
| `[2]` 時刻 `+2` 日直後（取得前） | `Get-Date = 2026/12/04 11:50:42`、`PasswordLastSet = 2026/12/02 11:04:33`、`L0=364 L1=19 L2=7` | 更新周期を過ぎても、ホストからの取得要求が来るまでは属性が書き換わらない |
| `[2]` 取得後の更新結果 | `PasswordLastSet = 2026/12/04 11:50:47`、`L2=11`（`7` → `11`）、`previousId present: True`、`managed password blob length` が `290 bytes` → `548 bytes`、`Test-ADServiceAccount` は `True` | 取得を契機に新しい鍵世代へ切り替わり、切り替え期間中は現在パスワードと旧パスワードの両方を保持するため構造体長が増える（出力されるのは構造体の長さで、秘密値は含まれない） |

[画面35-10](#ch35-screen-verify-35-15)の前半（`[1]`）では、`Get-KdsRootKey` が 0件の状態でも `New-ADServiceAccount` がエラーなく完了し、`KdsSvc/Operational` にイベント `4011` → `4002` → `4013` → `4011` が記録されて、有効開始時刻を作成時刻より前にしたルート キーが自動作成されています。Learn はルート キーを事前に作成するものとして書いている（[2.3.4節](#ch35-gmsa-password-and-hosts-78567a7)）ので、この動作は Learn の手順とは異なります。

後半（`[2]`）は、gMSA のパスワード更新が定期バッチではなく「周期経過後のパスワード取得」を契機に実行される仕組みを裏付けています。時刻を 2日進めた直後は `PasswordLastSet` も `msDS-ManagedPasswordId` の `L2` も旧値（`7`）のままで、最初の `Test-ADServiceAccount` でパスワード取得が行われた瞬間に `PasswordLastSet` が `2026/12/04 11:50:47`、`L2` が `11` へ進みます。同時に `previousId present: True` となり、`msDS-ManagedPassword` 構造体の長さが `290 bytes` から `548 bytes` へ増えているのは、新旧両方のパスワードを保持してサービス停止を防ぐロールオーバー期間に入っているためです。

<a id="ch35-observe-gmsa-deployment" name="ch35-observe-gmsa-deployment"></a>

### 4.3 gMSA がタスクの実行主体になっていることを確認する

タスクに指定したアカウントと、実行された処理が使う SID を見比べます（gMSA をホストで使うための条件は[2.4節](#ch35-gmsa-deployment)）。

<a id="ch35-screen-verify-30-04-a-section" name="ch35-screen-verify-30-04-a-section"></a>

#### 4.3.1 gMSA で実行したタスクと whoami の結果

メンバーサーバーで検証用スケジュール タスクを登録して実行し、タスク内から出力した `whoami /user` の結果を確認します。実行アカウントには、取得許可と `Install-ADServiceAccount` を済ませた gMSA（例：`gmsa-app1$`）を、[2.4.3節](#ch35-gmsa-deployment-07342b4)の流れどおり `New-ScheduledTaskPrincipal -LogonType Password` でパスワードを渡さずに指定します。新規に試す場合は[4.2.2節](#ch35-screen-verify-30-02-a-section)の手順で検証用 gMSA を作成して許可・インストールしてください。確認後は末尾の `Unregister-ScheduledTask` でタスクを削除し、`$env:TEMP` の出力ファイルも削除します。

```powershell
Test-ADServiceAccount -Identity 'gmsa-app1'
$out = Join-Path $env:TEMP 'gmsa-whoami.txt'
$act = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c whoami /user > `"$out`""
$prn = New-ScheduledTaskPrincipal -UserId 'AD\gmsa-app1$' -LogonType Password
Register-ScheduledTask -TaskName 'Verify-gMSA-Task' -Action $act -Principal $prn -Force | Out-Null
Start-ScheduledTask -TaskName 'Verify-gMSA-Task'; Start-Sleep -Seconds 3
Get-ScheduledTaskInfo -TaskName 'Verify-gMSA-Task' | Select-Object LastRunTime,LastTaskResult
Get-Content -Path $out

# 確認後の削除
Unregister-ScheduledTask -TaskName 'Verify-gMSA-Task' -Confirm:$false
Remove-Item -Path $out -ErrorAction SilentlyContinue
```

<a id="ch35-screen-verify-30-04-a" name="ch35-screen-verify-30-04-a"></a>

![画面35-11a gMSA で実行したタスクと whoami の結果](../images/captures/VERIFY-35-04-a.png)

**画面35-11a**　gMSA で実行したタスクと whoami の結果

<a id="ch35-screen-verify-30-04-b" name="ch35-screen-verify-30-04-b"></a>

![画面35-11b タスク スケジューラでのタスクの実行アカウント](../images/captures/VERIFY-35-04-b.png)

**画面35-11b**　タスク スケジューラでのタスクの実行アカウント

メンバーサーバーで gMSA `gmsa-app1$` を実行アカウントにした検証用タスクを登録して実行すると、[画面35-11a](#ch35-screen-verify-30-04-a)・[画面35-11b](#ch35-screen-verify-30-04-b)のようになります。[画面35-11a](#ch35-screen-verify-30-04-a)では、`Test-ADServiceAccount` が `True` を返します。`New-ScheduledTaskPrincipal` にパスワードを渡さずに登録・実行したタスクの `LastTaskResult` は `0`（成功）です。出力された `whoami /user` は `gmsa-app1$` を示し、その SID の RID は[画面35-7a](#ch35-screen-verify-30-01-a)と同じ `1176` です。[画面35-11b](#ch35-screen-verify-30-04-b)は `taskschd.msc` で開いた同じタスクのプロパティで、実行アカウントに `gmsa-app1$` が設定され、`Run whether user is logged on or not`（ユーザーがログオンしているかどうかにかかわらず実行する）が選ばれています。管理者がパスワード文字列を渡さなくても、ホストの LSA が DC から管理パスワードを取得してサービス ログオンのトークンを作ったことが分かります。

<a id="ch35-observe-dmsa-migration" name="ch35-observe-dmsa-migration"></a>

### 4.4 dMSA の移行状態と SPN の登録先を確認する

移行に関わる属性を、作成直後、移行の開始後、完了後の順に比較します。各段階で値が変わるのは、移行の開始と完了がそれぞれ両アカウントの属性を書き換えるためです（[2.6節](#ch35-dmsa-migration)）。

<a id="ch35-screen-verify-30-05-a-section" name="ch35-screen-verify-30-05-a-section"></a>

#### 4.4.1 dMSA の移行段階ごとの属性変化を確認する

検証用の従来サービス アカウント `svc-legacy1` と新規作成した dMSA `dmsa-app1` について、[2.6.3節](#ch35-dmsa-migration-3265605)で説明した次の 3段階で、属性と動作がどう変わるかを比較します。

1. `New-ADServiceAccount -CreateDelegatedServiceAccount` の直後（状態 `0`）
2. `Start-ADServiceAccountMigration` の実行後（状態 `1`）
3. `Complete-ADServiceAccountMigration` の実行後（状態 `2`）

完了後は旧アカウントが無効化されて SPN が移動するため、必ず検証専用のアカウント対で実行してください。次のコードで作成する `dmsa-app1` は続く[4.6節](#ch35-observe-rodc-os-version-dmsa)の確認でも使うため、この節では削除せず、4.6節の末尾のスクリプトで `Reset-ADServiceAccountMigration` の後に削除します（この節だけを試した場合は、4.6節末尾の片付けコマンドを実行してください）。本番運用では、移行完了後も旧アカウントを削除しないでください[[3]](#ch35-ref-3)[[4]](#ch35-ref-4)。

| 移行段階 | `msDS-DelegatedMSAState` | 旧アカウント（`Enabled` / SPN） | dMSA（リンク / SPN） | サービス・ホストの動作 |
| --- | --- | --- | --- | --- |
| 移行前（作成直後） | `0` | 有効 / 旧アカウントに SPN あり | リンクなし / SPN なし | 旧アカウントのみで通常稼働 |
| 移行開始後（`Start-...`） | `1` | 有効 / 旧アカウントに SPN 残留 | 双方向リンク設定 / SPN なし | 既存サービスは旧アカウントで継続。対応ホストがログオン時に自動で取得許可へ追加される（イベント `307`・`308`） |
| 移行完了後（`Complete-...`） | `2` | **無効化** / SPN 移動済み（空） | 双方向リンク維持 / **SPN が dMSA へ移動** | 旧パスワード認証は停止。対応ホストが dMSA の鍵を取得し dMSA で認証する（イベント `307`・`309`） |

```powershell
$domainDn = (Get-ADDomain -Server 'dc01.ad.example.com').DistinguishedName
$ou = "OU=Tests,$domainDn"
if (-not (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$ou'" -Server 'dc01.ad.example.com')) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $domainDn -ProtectedFromAccidentalDeletion $false -Server 'dc01.ad.example.com'
}
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N').Substring(0, 16) + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'svc-legacy1' -SamAccountName 'svc-legacy1' -Path $ou -AccountPassword $pw -Enabled $true `
    -ServicePrincipalNames 'HTTP/legacy-app1.ad.example.com' -Server 'dc01.ad.example.com'
New-ADServiceAccount -Name 'dmsa-app1' -DNSHostName 'dmsa-app1.ad.example.com' `
    -CreateDelegatedServiceAccount -Path $ou -Server 'dc01.ad.example.com'
$legacyDn = "CN=svc-legacy1,$ou"

# 状態 0（作成直後）の確認、続いて Start（状態 1）と Complete（状態 2）の前後で同じ照会を実行
$check = {
    Get-ADServiceAccount -Identity 'dmsa-app1' -Server 'dc01.ad.example.com' `
        -Properties msDS-DelegatedMSAState,msDS-ManagedAccountPrecededByLink,ServicePrincipalNames |
        Select-Object Name,ObjectClass,msDS-DelegatedMSAState,msDS-ManagedAccountPrecededByLink,ServicePrincipalNames
    Get-ADUser -Identity 'svc-legacy1' -Server 'dc01.ad.example.com' `
        -Properties ServicePrincipalNames,msDS-SupersededServiceAccountState,msDS-SupersededManagedAccountLink |
        Select-Object Name,Enabled,ServicePrincipalNames,msDS-SupersededServiceAccountState,msDS-SupersededManagedAccountLink
}
& $check

Start-ADServiceAccountMigration -Identity 'dmsa-app1' -SupersededAccount $legacyDn -Server 'dc01.ad.example.com'
& $check

Complete-ADServiceAccountMigration -Identity 'dmsa-app1' -SupersededAccount $legacyDn -Server 'dc01.ad.example.com'
& $check
```

<a id="ch35-screen-verify-30-05-a" name="ch35-screen-verify-30-05-a"></a>

![画面35-12a dMSA を作成した直後の属性（状態 0）](../images/captures/VERIFY-35-05-a.png)

**画面35-12a**　dMSA を作成した直後の属性（状態 0）

<a id="ch35-screen-verify-30-05-b" name="ch35-screen-verify-30-05-b"></a>

![画面35-12b 移行を開始した後の属性（状態 1）](../images/captures/VERIFY-35-05-b.png)

**画面35-12b**　移行を開始した後の属性（状態 1）

dMSA `dmsa-app1` と移行元のアカウント `svc-legacy1` の属性を、作成直後、`Start-ADServiceAccountMigration` の後、`Complete-ADServiceAccountMigration` の後に読むと、[画面35-12a](#ch35-screen-verify-30-05-a)〜[画面35-12c](#ch35-screen-verify-30-05-c)のようになります。[画面35-12a](#ch35-screen-verify-30-05-a)の作成直後は、`dmsa-app1` の `ObjectClass` が `msDS-DelegatedManagedServiceAccount`、`msDS-DelegatedMSAState` が `0` で、SPN と `msDS-ManagedAccountPrecededByLink` は空です。`svc-legacy1` は有効で SPN `HTTP/legacy-app1.…` を持ち、`msDS-Superseded*` は設定されていません。[画面35-12b](#ch35-screen-verify-30-05-b)の開始後は、`msDS-DelegatedMSAState` が `1` で `msDS-ManagedAccountPrecededByLink` が `svc-legacy1` を指しますが、`dmsa-app1` の SPN は空のままです。旧アカウント側は有効で SPN も残り、`msDS-SupersededManagedAccountLink` が `dmsa-app1` を指して `msDS-SupersededServiceAccountState` が `1` になります。

<a id="ch35-screen-verify-30-05-c" name="ch35-screen-verify-30-05-c"></a>

![画面35-12c 移行を完了した後の属性（状態 2、旧アカウントは無効）](../images/captures/VERIFY-35-05-c.png)

**画面35-12c**　移行を完了した後の属性（状態 2、旧アカウントは無効）

[画面35-12c](#ch35-screen-verify-30-05-c)の完了後は、`msDS-DelegatedMSAState` が `2` になって SPN が `dmsa-app1` へ移り、旧アカウント側は `Enabled` が `False`、SPN が空、`msDS-SupersededServiceAccountState` が `2` になります。状態の値は、作成しただけの `0`、開始の `1`、完了の `2` と進みます[[2]](#ch35-ref-2)（単独で使う dMSA は `3` に設定します[[4]](#ch35-ref-4)）。開始の時点では旧アカウントは有効で SPN も旧アカウントにあるため、まだ dMSA を知らないホストもそれまでどおり旧アカウントで動けます。SPN が移り旧アカウントが無効になるのは完了のときです（旧側の属性名は[2.6.1節](#ch35-dmsa-migration-1de24d9)のとおり DC のスキーマの表記になります）。

<a id="ch35-observe-cve-2025-53779-hardening" name="ch35-observe-cve-2025-53779-hardening"></a>

#### 4.4.2 移行リンクの書き込み権限を確認する

検証用 OU で dMSA の作成・編集権限だけを委任された非特権アカウント（例：`dmsa-op01`）は、dMSA 側の `msDS-ManagedAccountPrecededByLink` を書き込めます。一方、旧アカウント側の `msDS-SupersededManagedAccountLink` は、そのアカウントへの書き込み権限がなければ DC に拒否されるので、双方向のリンクが成立しません。書き込み権限がない対象アカウント（`protected-target01`）と、正当な書き込み権限を付与したサービス アカウント（`svc-allowed01`）を並べて比較した結果が[画面35-13](#ch35-screen-verify-30-14)です。この画面は、CVE-2025-53779（BadSuccessor）対策の更新（[3.1.3節](#ch35-managed-account-security-8b26faf)）を適用した Windows Server 2025 DC での通常の書き込み権限の働きを示すもので、更新が加えた KDC のチケット発行時の検査の結果ではありません[[15]](#ch35-ref-15)。

<a id="ch35-screen-verify-30-14" name="ch35-screen-verify-30-14"></a>

![画面35-13 CVE-2025-53779対策適用済み Windows Server 2025 DC での dMSA 移行リンク権限チェック比較](../images/captures/VERIFY-35-14.png)

**画面35-13**　CVE-2025-53779対策適用済み Windows Server 2025 DC での dMSA 移行リンク権限チェック比較

| 比較対象アカウント | 委任アカウント（`dmsa-op01`）の権限 | `msDS-SupersededManagedAccountLink` 書き込み結果 | 確認できる属性の状態 |
| --- | --- | --- | --- |
| `protected-target01` | OU の dMSA 作成・編集のみ（対象ユーザーへの書き込み権限なし） | `Insufficient access rights to perform the operation` で拒否 | `dmsa-protected` の `msDS-ManagedAccountPrecededByLink` だけ設定されても、`protected-target01` の `msDS-SupersededManagedAccountLink` は空のまま（双方向リンク不成立） |
| `svc-allowed01` | 対象サービス アカウントへの書き込み権限あり | `both links written`（成功） | `dmsa-svc` の `msDS-ManagedAccountPrecededByLink` と `svc-allowed01` の `msDS-SupersededManagedAccountLink` の双方向リンクがそろう |

[画面35-13](#ch35-screen-verify-30-14)のとおり、dMSA 側の編集権限だけでは、書き込み権限のない任意のアカウントとの間に双方向リンクを成立させられず、正当な書き込み権限を持つ引き継ぎ元アカウントとの間にだけ双方向リンクがそろいます。更新後の KDC は、チケットの発行時に双方向のリンクがそろっているかを確かめます（[3.1.3節](#ch35-managed-account-security-8b26faf)）。

<a id="ch35-dmsa-migration-c778204" name="ch35-dmsa-migration-c778204"></a>

### 4.5 dMSA の移行状況をイベントで確認する

ホスト側の `DelegatedMSAEnabled` と[2.6.1節](#ch35-dmsa-migration-1de24d9)・[2.6.3節](#ch35-dmsa-migration-3265605)の移行段階に応じて、ホストの Kerberos Operational ログ（`307`・`308`・`309`）[[4]](#ch35-ref-4)と DC の `Directory Service` ログ（`3085`）に記録される内容が変わります。

| 設定・移行段階 | メンバーサーバー側の動作 | 記録されるイベント |
| --- | --- | --- |
| `DelegatedMSAEnabled` 未設定／`0`（オフ） | Learn は、dMSA を使うホストでこの値を `1` にすることを手順として示しています[[4]](#ch35-ref-4) | 未設定／`0` のときの動作とイベントは、Learn に記述がありません |
| `DelegatedMSAEnabled = 1`（オン）・移行開始後（状態 `1`） | 旧アカウントのサービスやタスクの起動時に移行を検出し、マシン自身を取得許可へ追加 | DC に `3085`（`START-MIGRATION`）、ホストに `307`（`Migration Complete: false`）と `308` |
| `DelegatedMSAEnabled = 1`（オン）・移行完了後（状態 `2`） | サービス再起動やタスク再実行時にマシン アカウントで dMSA の鍵を取得し dMSA として認証 | DC に `3085`（`COMPLETE-MIGRATION`）、ホストに `307`（`Migration Complete: true`）と `309` |

イベント ビューアー（`eventvwr.msc`）では、DC 側は `Applications and Services Logs`（アプリケーションとサービス ログ）→ `Directory Service` をイベント ID `3085` で絞り込みます。ホスト側は `Applications and Services Logs`（アプリケーションとサービス ログ）→ `Microsoft` → `Windows` → `Security-Kerberos` → `Operational` をイベント ID `307, 308, 309` で絞り込みます。イベントのプロパティの `Log Name` 欄には `Microsoft-Windows-Security-Kerberos/Operational` と表示されますが、`Get-WinEvent` と `wevtutil` に渡せる名前は `Microsoft-Windows-Kerberos/Operational` です（`Microsoft-Windows-Security-Kerberos/Operational` という名前ではコマンドに渡せません）。ホスト側の Operational ログは既定で無効なので、右クリック メニューの `Enable Log`（ログの有効化）または `wevtutil` で有効にしてください[[4]](#ch35-ref-4)。

次の手順では、検証用アカウント対（`svc-legacy2` と `dmsa-app2`）を作成してメンバーサーバーの検証用スケジュール タスクへ設定し、移行の開始・完了とログの記録を確かめます。手順 1 の実行後にメンバーサーバーを再起動し、手順 1b でバッチ ログオン権（既定で `SeBatchLogonRight` を持つローカルの `Performance Log Users` グループへの一時追加）と検証用タスクを登録してから手順 2 以降へ進んでください。確認後は手順 5a・5b のコマンドでタスク登録解除・グループ所属の削除・ログとレジストリの復元・検証用アカウント対の削除を行ってください。

```powershell
# 準備（DC dc01 側）：検証用 OU に旧アカウント svc-legacy2 と dMSA dmsa-app2 を作成する
$domainDn = (Get-ADDomain -Server 'dc01.ad.example.com').DistinguishedName
$ou = "OU=Tests,$domainDn"
if (-not (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$ou'" -Server 'dc01.ad.example.com')) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $domainDn -ProtectedFromAccidentalDeletion $false -Server 'dc01.ad.example.com'
}
$legacy2Pw = Read-Host -AsSecureString 'svc-legacy2 の一時パスワードを入力してください'
New-ADUser -Name 'svc-legacy2' -SamAccountName 'svc-legacy2' -Path $ou -AccountPassword $legacy2Pw -Enabled $true `
    -ServicePrincipalNames 'HTTP/legacy-app2.ad.example.com' -Server 'dc01.ad.example.com'
New-ADServiceAccount -Name 'dmsa-app2' -DNSHostName 'dmsa-app2.ad.example.com' `
    -CreateDelegatedServiceAccount -Path $ou -Server 'dc01.ad.example.com'
```

```powershell
# 1. ホスト（srv01）で現在のログ・レジストリ状態をファイルへ控え、dMSA ログオン設定とログを有効化して再起動する
$kerbKey = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters'
$stateFile = Join-Path $env:TEMP 'dmsa-prev-state.json'
$prevReg = (Get-ItemProperty -Path $kerbKey -Name 'DelegatedMSAEnabled' -ErrorAction SilentlyContinue).DelegatedMSAEnabled
@{
    LogEnabled = (Get-WinEvent -ListLog 'Microsoft-Windows-Kerberos/Operational').IsEnabled
    RegValue   = $prevReg
} | ConvertTo-Json | Set-Content -Path $stateFile
if (-not (Test-Path -LiteralPath $kerbKey)) { New-Item -Path $kerbKey -Force | Out-Null }
Set-ItemProperty -Path $kerbKey -Name 'DelegatedMSAEnabled' -Type DWord -Value 1
wevtutil sl Microsoft-Windows-Kerberos/Operational /e:true
Restart-Computer -Force
```

```powershell
# 1b. 再起動後、ホスト（srv01）でバッチ ログオン権（SeBatchLogonRight）を一時付与し、AD\svc-legacy2 で実行する検証用タスクを登録する
Add-LocalGroupMember -Group 'Performance Log Users' -Member 'AD\svc-legacy2' -ErrorAction SilentlyContinue
$cred = Get-Credential -UserName 'AD\svc-legacy2' -Message '準備で設定した svc-legacy2 の一時パスワードを入力'
$act = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/c whoami /user > nul'
Register-ScheduledTask -TaskName 'Verify-dMSA-Task' -Action $act `
    -User $cred.UserName -Password $cred.GetNetworkCredential().Password -Force | Out-Null
```

```powershell
# 2. DC（dc01）で移行を開始し、Directory Service イベント 3085 を確認する
$domainDn = (Get-ADDomain -Server 'dc01.ad.example.com').DistinguishedName
$legacy2Dn = "CN=svc-legacy2,OU=Tests,$domainDn"
Start-ADServiceAccountMigration -Identity 'dmsa-app2' -SupersededAccount $legacy2Dn -Server 'dc01.ad.example.com'
Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 3085 } |
    Where-Object { $_.Message -match 'START-MIGRATION' } | Select-Object -First 1 |
    Format-List TimeCreated,Id,ProviderName,Message
```

```powershell
# 3a. ホスト（srv01）で検証用タスクを実行した後、307・308 を確認する
Start-ScheduledTask -TaskName 'Verify-dMSA-Task'; Start-Sleep -Seconds 5
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-Kerberos/Operational'; Id = 307,308,309 } `
    -MaxEvents 2 -Oldest | Format-List TimeCreated,Id,Message
```

```powershell
# 3b. DC（dc01）で srv01$ が自動追加されたことを確認する
Get-ADServiceAccount -Identity 'dmsa-app2' -Server 'dc01.ad.example.com' `
    -Properties PrincipalsAllowedToRetrieveManagedPassword |
    Select-Object Name,PrincipalsAllowedToRetrieveManagedPassword
```

```powershell
# 4a. DC（dc01）で移行を完了する
$domainDn = (Get-ADDomain -Server 'dc01.ad.example.com').DistinguishedName
$legacy2Dn = "CN=svc-legacy2,OU=Tests,$domainDn"
Complete-ADServiceAccountMigration -Identity 'dmsa-app2' -SupersededAccount $legacy2Dn -Server 'dc01.ad.example.com'
```

```powershell
# 4b. ホスト（srv01）で同じ検証用タスクを再実行して最新の 307・309 を確認する
Start-ScheduledTask -TaskName 'Verify-dMSA-Task'; Start-Sleep -Seconds 5
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-Kerberos/Operational'; Id = 307,308,309 } `
    -MaxEvents 2 | Format-List TimeCreated,Id,Message
```

```powershell
# 5a. 確認後の復元（ホスト srv01 側）：タスク削除・グループ所属の削除・ログとレジストリの復元を行う
Unregister-ScheduledTask -TaskName 'Verify-dMSA-Task' -Confirm:$false -ErrorAction SilentlyContinue
Remove-LocalGroupMember -Group 'Performance Log Users' -Member 'AD\svc-legacy2' -ErrorAction SilentlyContinue
$kerbKey = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters'
$stateFile = Join-Path $env:TEMP 'dmsa-prev-state.json'
if (Test-Path $stateFile) {
    $prev = Get-Content -Path $stateFile -Raw | ConvertFrom-Json
    if (-not $prev.LogEnabled) { wevtutil sl Microsoft-Windows-Kerberos/Operational /e:false }
    if ($null -eq $prev.RegValue) {
        Remove-ItemProperty -Path $kerbKey -Name 'DelegatedMSAEnabled' -ErrorAction SilentlyContinue
    } else {
        Set-ItemProperty -Path $kerbKey -Name 'DelegatedMSAEnabled' -Type DWord -Value ([int]$prev.RegValue)
    }
    Remove-Item -Path $stateFile -Force -ErrorAction SilentlyContinue
}
```

```powershell
# 5b. 確認後の復元（DC dc01 側）：移行リンクをリセットし検証用アカウント対を片付ける
$domainDn = (Get-ADDomain -Server 'dc01.ad.example.com').DistinguishedName
$ou = "OU=Tests,$domainDn"
$legacy2Dn = "CN=svc-legacy2,$ou"
Reset-ADServiceAccountMigration -Identity 'dmsa-app2' -SupersededAccount $legacy2Dn -Server 'dc01.ad.example.com'
Remove-ADServiceAccount -Identity 'dmsa-app2' -Server 'dc01.ad.example.com' -Confirm:$false
Remove-ADUser -Identity 'svc-legacy2' -Server 'dc01.ad.example.com' -Confirm:$false -ErrorAction SilentlyContinue
if (-not (Get-ADObject -SearchBase $ou -LDAPFilter '(!(objectClass=organizationalUnit))' -Server 'dc01.ad.example.com')) {
    Remove-ADOrganizationalUnit -Identity $ou -Confirm:$false -Server 'dc01.ad.example.com'
}
```

<a id="ch35-screen-verify-30-06-a" name="ch35-screen-verify-30-06-a"></a>

![画面35-14a イベントビューアーの Security-Kerberos/Operational ログで 307・308 を絞り込んだ一覧](../images/captures/VERIFY-35-06-a.png)

**画面35-14a**　イベントビューアーの Security-Kerberos/Operational ログで 307・308 を絞り込んだ一覧

<a id="ch35-screen-verify-30-06-a-prop" name="ch35-screen-verify-30-06-a-prop"></a>

![画面35-14b イベントビューアーのイベントのプロパティ（全般タブ）で確認した Kerberos Operational イベント 307](../images/captures/VERIFY-35-06-a-prop.png)

**画面35-14b**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した Kerberos Operational イベント 307

イベントビューアーの `Applications and Services Logs` → `Microsoft` → `Windows` → `Security-Kerberos` → `Operational` を開きます。`Filter Current Log...`（**［現在のログをフィルター］**）→ **［XML］** タブ → **［手動でクエリを編集する］** で、次の XPath 1.0 式を指定すると、イベント `307`・`308` を絞り込めます。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。PowerShell では、`Get-WinEvent -LogName 'Microsoft-Windows-Kerberos/Operational' -FilterXPath` に同じ式を指定します。

```xml
*[System[(EventID=307 or EventID=308)]]
```

<a id="ch35-screen-verify-30-06-b" name="ch35-screen-verify-30-06-b"></a>

![画面35-14c dMSA の取得を許可されたホスト（メンバー サーバーが加わっている）](../images/captures/VERIFY-35-06-b.png)

**画面35-14c**　dMSA の取得を許可されたホスト（メンバー サーバーが加わっている）

<a id="ch35-screen-verify-30-06-c" name="ch35-screen-verify-30-06-c"></a>

![画面35-14d イベントビューアーで見た Directory Service ログ（イベント 3085）](../images/captures/VERIFY-35-06-c.png)

**画面35-14d**　イベントビューアーで見た Directory Service ログ（イベント 3085）

<a id="ch35-screen-verify-30-06-d" name="ch35-screen-verify-30-06-d"></a>

![画面35-14e 移行の完了後に記録された 307 と 309](../images/captures/VERIFY-35-06-d.png)

**画面35-14e**　移行の完了後に記録された 307 と 309

| イベント ID | ログ名 / ソース | 記録される場所 | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `3085` | `Directory Service` / `Microsoft-Windows-ActiveDirectory_DomainService` | 操作を実行したドメインコントローラー | `A Delegated Managed Service Account Migration Operation Succeeded.`、`Operation`（`START-MIGRATION`／`COMPLETE-MIGRATION`／`UNDO-MIGRATION`）、`RequestedBy` | どの dMSA 移行の操作（開始・完了・取り消し）が、いつ、どのアカウントの組で成功したか。`RequestedBy` には、操作した管理者ではなく DC のコンピューター アカウントが記録されるので、操作者は分からない（操作者は監査イベント `5136` で追う。[3.1.3節](#ch35-managed-account-security-8b26faf)） |
| `307` | `Microsoft-Windows-Kerberos/Operational` | サービス稼働メンバーサーバー | `Old Account Name`、`New Account Name`、`Migration Complete`（開始時は `false`、完了後は `true`） | ホストが旧アカウントと dMSA の移行状態を正しく認識しているか |
| `308` | `Microsoft-Windows-Kerberos/Operational` | サービス稼働メンバーサーバー | `Previously Authorized: false`、`Status: 0x0` | 移行開始中にマシン自身が dMSA の取得許可一覧へ自分を追加しようとしたこと（成否は `Status: 0x0` と DC 側の許可一覧で確かめる） |
| `309` | `Microsoft-Windows-Kerberos/Operational` | サービス稼働メンバーサーバー | `Fetching keys for a DMSA using the machine account`、`Keys Updated: true`、`Status: 0x0` | 移行完了後にホストがマシン アカウント経由で dMSA の鍵を取得したこと |

移行を開始した後にメンバーサーバーで `svc-legacy2` を実行主体とする検証用タスク（またはサービス）を実行すると、[画面35-14a](#ch35-screen-verify-30-06-a)の一覧のとおりイベントが記録されます。まず `307`（`Old Account Name: svc-legacy2`、`New Account Name: dmsa-app2$`、開始中は `Migration Complete: false`）が記録され、続いて `308`（`Previously Authorized: false`、`Status: 0x0`）が出ます。`Status: 0x0` で、マシン自身の追加が成功したことが分かります。DC 側で `PrincipalsAllowedToRetrieveManagedPassword` を照会した[画面35-14c](#ch35-screen-verify-30-06-b)でも `CN=SRV01,…` が入っています。操作した DC の `Directory Service` ログには、移行の開始・完了・取り消しの操作ごとにイベント `3085` が残ります。`Operation` には `START-MIGRATION`・`COMPLETE-MIGRATION`・`UNDO-MIGRATION` が入り、`ErrorCode` は `0` です。[画面35-14d](#ch35-screen-verify-30-06-c)は、開始段階からの取り消しで記録された `UNDO-MIGRATION` の例です。`RequestedBy` には、操作した管理者ではなく DC のコンピューター アカウントが記録されます。

さらに `Complete-ADServiceAccountMigration` の後に同じ検証用タスクを再実行（サービスの場合は再起動）すると、`307` の `Migration Complete` が `true` に変わります。[画面35-14b](#ch35-screen-verify-30-06-a-prop)は完了後に記録された `307` の **［イベントのプロパティ］**（**［全般］** タブ）、[画面35-14e](#ch35-screen-verify-30-06-d)は同じ `307` と続く `309` を `Get-WinEvent` で表示したものです。`309`（`Fetching keys for a DMSA using the machine account`、`Keys Updated: true`、`Status: 0x0`）で、マシン アカウントによる dMSA 鍵の取得が確認できます[[4]](#ch35-ref-4)。画面35-14e は `Get-WinEvent -LogName Microsoft-Windows-Kerberos/Operational` で取得した出力です。

307〜309 は DC ではなく、旧アカウントを使うホストの Kerberos ログに記録されます。移行の進み具合を見るには、旧アカウントを使うホストでこのログを有効にして読みます。イベントの記録先と発生する順序を[図35-12](#figure-35-managed-service-accounts-08)に示します。

<a id="figure-35-managed-service-accounts-08" name="figure-35-managed-service-accounts-08"></a>

![図35-12 移行の進み具合を記録するイベントの場所](../images/35-managed-service-accounts-08.png)

**図35-12**　移行の進み具合を記録するイベントの場所

[図35-12](#figure-35-managed-service-accounts-08)のとおり、移行に伴うイベントは DC と旧アカウントを使うホストの別々のログへ時系列で記録されます。まず移行を開始した DC 側にイベント 3085 が残り、続いて旧アカウントを使うホスト側の Kerberos ログに 307・308・309 が順に記録されます。ホストの 308 は許可一覧へ自分を追加する操作の記録であり、この要求を受けて DC が許可一覧を更新します。最後の 309 は、ホストが DC から dMSA の鍵を取得したときの記録です。

イベントが記録されないときは、次の原因と確かめる所を順に見ます。

| 原因 | 確かめる所 |
| --- | --- |
| ログが無効のまま | 旧アカウントを使うホストの `Microsoft-Windows-Kerberos/Operational` ログの有効状態（`Get-WinEvent -ListLog` の `IsEnabled`）。既定で無効 |
| 対象のホストが違う | 旧アカウントを実行主体とするサービスやタスクがあるホスト。`3085` は移行の操作を実行した DC に記録される |
| ホストでクライアント側の設定（`DelegatedMSAEnabled`）が有効になっていない | `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters` の `DelegatedMSAEnabled` が `1` か（GPO の「Enable Delegated Managed Service Account logons」） |
| 期間中にそのホストでサービスが動いていない | System のサービス イベントまたはタスクの実行履歴で、期間中のサービスの稼働 |
| 未対応の OS | ホストの OS が dMSA 対応か（[2.5.2節](#ch35-dmsa-host-identity-8cefaea)） |

サービスの起動に失敗するときは、System のサービス イベント、Security のログオン監査、KDC の発行イベント、SPN の所有者を併せて調べます。

<a id="ch35-observe-rodc-os-version-dmsa" name="ch35-observe-rodc-os-version-dmsa"></a>

### 4.6 RODC 配下で dMSA を利用する前提属性を確認する

RODC の読み取り専用属性（`IsReadOnly`）と、[2.6.6節](#ch35-dmsa-migration-b6613b6)で説明した RODC 配下のアプリケーション サーバーから dMSA を利用するための前提属性を確認します。対象は手動許可（`PrincipalsAllowedToRetrieveManagedPassword`）および RODC のパスワード複製ポリシー（PRP）による許可と、RODC に公開された主体（`Get-ADDomainControllerPasswordReplicationPolicyUsage -RevealedAccounts`。[第16章](16-read-only-domain-controllers.md)）です。[4.4.1節](#ch35-screen-verify-30-05-a-section)で作成した検証用 dMSA `dmsa-app1` を参照し、確認後に移行リンクをリセットして `dmsa-app1` を削除してください（本節を単独で実行する場合は、冒頭のガードで一時作成してから確認・削除します）。

```powershell
$domainDn = (Get-ADDomain -Server 'dc01.ad.example.com').DistinguishedName
$ou = "OU=Tests,$domainDn"
$createdHere = $false
if (-not (Get-ADServiceAccount -Filter "Name -eq 'dmsa-app1'" -Server 'dc01.ad.example.com')) {
    if (-not (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$ou'" -Server 'dc01.ad.example.com')) {
        New-ADOrganizationalUnit -Name 'Tests' -Path $domainDn -ProtectedFromAccidentalDeletion $false -Server 'dc01.ad.example.com'
    }
    New-ADServiceAccount -Name 'dmsa-app1' -DNSHostName 'dmsa-app1.ad.example.com' `
        -CreateDelegatedServiceAccount -Path $ou -Server 'dc01.ad.example.com'
    $createdHere = $true
}

Get-ADDomainController -Identity 'rodc01' -Server 'dc01.ad.example.com' |
    Select-Object HostName,IsReadOnly,OperatingSystem,OperatingSystemVersion | Format-List
# RODC 配下のホスト（例：branch-srv01$）が手動追加され、dMSA が RODC にキャッシュ済みかを確認
Get-ADServiceAccount -Identity 'dmsa-app1' -Server 'dc01.ad.example.com' `
    -Properties PrincipalsAllowedToRetrieveManagedPassword |
    Select-Object Name,PrincipalsAllowedToRetrieveManagedPassword
Get-ADDomainControllerPasswordReplicationPolicy -Identity 'rodc01' -Allowed -Server 'dc01.ad.example.com' |
    Select-Object Name,ObjectClass
Get-ADDomainControllerPasswordReplicationPolicyUsage -Identity 'rodc01' -RevealedAccounts -Server 'dc01.ad.example.com' |
    Where-Object Name -eq 'dmsa-app1'

# 4.4.1 節で作成した検証用 dMSA と試験用旧アカウント・OU を片付ける（移行元アカウントは識別名で指定してリセット後に削除）
$legacyDn = "CN=svc-legacy1,$ou"
if (-not $createdHere) {
    Reset-ADServiceAccountMigration -Identity 'dmsa-app1' -SupersededAccount $legacyDn -Server 'dc01.ad.example.com'
}
Remove-ADServiceAccount -Identity 'dmsa-app1' -Server 'dc01.ad.example.com' -Confirm:$false
Remove-ADUser -Identity 'svc-legacy1' -Server 'dc01.ad.example.com' -Confirm:$false -ErrorAction SilentlyContinue
Remove-ADOrganizationalUnit -Identity $ou -Confirm:$false -Server 'dc01.ad.example.com' -ErrorAction SilentlyContinue
```

<a id="ch35-screen-verify-30-08" name="ch35-screen-verify-30-08"></a>

![画面35-15 RODC の IsReadOnly・OperatingSystem・OperatingSystemVersion 確認](../images/captures/VERIFY-35-08.png)

**画面35-15**　RODC の IsReadOnly・OperatingSystem・OperatingSystemVersion 確認

[画面35-15](#ch35-screen-verify-30-08)では、対象 DC が `IsReadOnly : True` の RODC であることが確認できます。書き込み可能 DC に到達できない RODC 配下のサイトでは、移行開始時の自動的なホスト追加（セキュリティ記述子の書き込み）や移行の開始・完了操作そのものは行えません[[2]](#ch35-ref-2)。そのため 2.6.6節のとおり、書き込み可能 DC 側であらかじめ対象ホストのコンピューター アカウントを `PrincipalsAllowedToRetrieveManagedPassword` に手動追加し、かつ dMSA をその RODC にキャッシュさせておく必要があります[[3]](#ch35-ref-3)。

<a id="ch35-service-account-diagnosis" name="ch35-service-account-diagnosis"></a>

### 4.7 起動や認証に失敗した段階を確認する

サービス アカウントの障害は、KDS ルート キー、取得許可、SPN、移行段階のいずれでも起きるため、属性とログを層ごとに読み取って原因を切り分けます。

<a id="ch35-service-account-diagnosis-00d6aed" name="ch35-service-account-diagnosis-00d6aed"></a>

#### 4.7.1 ルート キーと gMSA・dMSA の属性を調べる

ルート キーと gMSA・dMSA の属性をまとめて確認するには、ドメインコントローラーまたはリモート サーバー管理ツール（RSAT）導入済みの管理端末で AD・KDS モジュールと対象属性の読み取り権限（`Get-KdsRootKey` は Domain Admins／Enterprise Admins 相当）、および対象 DC への到達性が必要です。次のコマンドが出力するのは構成と状態だけで、管理パスワードの値やルート キーの鍵データ自体は出力されません。

```powershell
Get-KdsRootKey | Select-Object KeyId,CreationTime,EffectiveTime
$cfg = (Get-ADRootDSE -Server 'dc01.ad.example.com').configurationNamingContext
Get-ADObject -SearchBase "CN=Master Root Keys,CN=Group Key Distribution Service,CN=Services,$cfg" `
    -Filter "objectClass -eq 'msKds-ProvRootKey'" -Properties msKds-CreateTime,msKds-UseStartTime `
    -Server 'dc01.ad.example.com' |
    Select-Object Name,@{n='CreationTime';e={[datetime]::FromFileTime($_.'msKds-CreateTime')}},
                  @{n='EffectiveTime';e={[datetime]::FromFileTime($_.'msKds-UseStartTime')}}
Get-ADServiceAccount -Identity 'gmsa-app1' -Server 'dc01.ad.example.com' `
    -Properties ServicePrincipalNames,PrincipalsAllowedToRetrieveManagedPassword,msDS-SupportedEncryptionTypes |
    Select-Object Name,SID,ServicePrincipalNames,PrincipalsAllowedToRetrieveManagedPassword,msDS-SupportedEncryptionTypes
Get-ADServiceAccount -Identity 'dmsa-svc1' -Server 'dc01.ad.example.com' `
    -Properties msDS-DelegatedMSAState,msDS-ManagedAccountPrecededByLink,ServicePrincipalNames |
    Select-Object Name,SID,msDS-DelegatedMSAState,msDS-ManagedAccountPrecededByLink,ServicePrincipalNames
```

`gmsa-app1` と `dmsa-svc1` は例示なので、手元の環境で確認したい既存の gMSA・dMSA の名前に読み替えて実行してください。`ActiveDirectory` モジュールのプロパティ名と LDAP の属性名は一致しないものがあり、LDAP フィルターや監査イベント（`5136`）では LDAP 属性名が使われます。たとえばモジュールの `PrincipalsAllowedToRetrieveManagedPassword` は LDAP の `msDS-GroupMSAMembership` に、`ServicePrincipalNames` は `servicePrincipalName` に対応します。`Get-KdsRootKey` はルート キーの識別子だけでなくルート キーの鍵の値も返すため[[12]](#ch35-ref-12)、出力をそのままログに添付せず `KeyId`・`CreationTime`・`EffectiveTime` だけに絞ってください。`Get-KdsRootKey` が空を返す場合は続く `Get-ADObject` で構成パーティションの `msKds-ProvRootKey` を照会し（[4.2.3節](#ch35-screen-verify-30-03-a-section)）、ルート キーのオブジェクトが存在していても全 DC への複製状態と有効開始時刻まで確かめてください。

<a id="ch35-service-account-diagnosis-858b06e" name="ch35-service-account-diagnosis-858b06e"></a>

#### 4.7.2 障害を層で分ける

管理端末から取得を許されたホストの一覧を読めても、実行ホストで gMSA を使えるとは限りません。利用設定済みのホストについては、そのホストで `Test-ADServiceAccount -Identity 'gmsa-app1'` を実行すると、現在の資格情報でドメインに認証できるかを調べられます[[19]](#ch35-ref-19)。結果が `True` でも、サービスに指定された実行アカウント、サービスとしてログオンする権利、接続先の ACL は別に確かめます。複数台のうち 1台だけ失敗する場合は、成功したホストと同じ時刻帯の記録を並べると、ドメイン全体の問題とホスト固有の問題を切り分けやすくなります。

サービス アカウントの障害は、パスワードの不一致以外でも起きます。認証を要求する主体、管理パスワードを取得する主体、チケットを復号する主体、バックエンドへアクセスする主体が、場面ごとに異なるためです。

gMSA を使うサービスがリソースへアクセスするまでには、DC の取得許可、ホストのサービス ログオン権利、リソースの ACL の 3つを別々に判定します。たとえば、gMSA の利用を許されたホストでも、サービスのログオン権利がなければ起動できないことがあります。また、起動できても、ファイル共有などのリソースではそのアカウントに許可があるかを別に判定します。この3つの判断と切り分け先を[図35-13](#figure-35-managed-service-accounts-03)に示します。

<a id="figure-35-managed-service-accounts-03" name="figure-35-managed-service-accounts-03"></a>

![図35-13 gMSA を使うサービスで分けて調べる3つの判断](../images/35-managed-service-accounts-03.png)

**図35-13**　gMSA を使うサービスで分けて調べる3つの判断

[図35-13](#figure-35-managed-service-accounts-03)では、gMSA を使うサービスがリソースへアクセスできるまでに、DC・ホスト・リソースサーバーの3か所で独立した判断が行われます。DC はホストのコンピューター アカウントが取得許可一覧にあるか、ホストはサービスログオンの権利とサービス設定が整っているか、リソースサーバーは対象リソースの ACL が gMSA の SID を許可しているかをそれぞれ判定します。1つが通っても残りの2つが保証されるわけではないため、失敗した層に応じた箇所を調べます。症状と確認先の対応は次の表のとおりです。

| 症状 | 調べる機構 |
|---|---|
| gMSA の利用設定が成功しない | 型・ホスト対応・許可主体・DC 到達性 |
| 一部 DC でパスワード取得失敗 | KDS ルート キー・有効時刻・複製・問い合わせ先 |
| サービスログオン失敗 | 許可ホスト、ローカルログオン権利、拒否権利、製品設定 |
| Kerberos だけ復号失敗 | SPN 所有者、重複、アカウント鍵、旧チケット |
| dMSA 開始後に未稼働ホストが欠落 | 学習期間、棚卸し、認証更新、複製 |
| 完了後2022ホストだけ失敗 | 全利用ホストの dMSA 対応 OS 条件 |
| 旧オブジェクト削除後停止 | サービスの旧名参照と移行リンク |
| 二段目だけ失敗 | 委任、SPN、利用者制約、Credential Guard |
| RC4 変更後に TGS 発行拒否 | 属性既定、明示 KDC 設定、AES 鍵、実装対応。DC の System ログの Kdcsvc 201〜209 |

表を使って症状から機構を絞るときは、イベントのアカウント名だけでなく、そのメッセージでの役割を確認します。たとえばイベント `3085`（[4.5節](#ch35-dmsa-migration-c778204)）のメッセージでは、`ServiceAccount` が移行元、`DMSAAccount` が移行先です。

<a id="ch35-service-account-diagnosis-8a0f95e" name="ch35-service-account-diagnosis-8a0f95e"></a>

導入や移行の前に揃える項目は、gMSA ではフォレストとドメインの機能レベル、KDS ルート キー、取得許可（[2.4.1節](#ch35-gmsa-deployment-10301af)）、dMSA では 2025 の DC、ホストの OS とポリシー、移行の手順（[2.5.2節](#ch35-dmsa-host-identity-8cefaea)・[2.6節](#ch35-dmsa-migration)）です。

<a id="ch35-summary" name="ch35-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 管理されたサービス アカウントで自動化される範囲と管理者に残る範囲は何か | パスワードの生成と定期更新は Windows に任せられますが、ログオン権利・リソースの ACL・SPN・ホスト自身の保護は管理者が設計・管理します。 | [2.1節](#ch35-service-password-management)、[3.1節](#ch35-managed-account-security) |
| sMSA、gMSA、dMSA はそれぞれどのような違いがあるか | sMSA は単一ホスト用、gMSA は許可した複数ホストで共有でき、dMSA は資格情報をホストの身元に結び付けて従来サービス アカウントからの移行に対応します。 | [2.2節](#ch35-managed-account-types) |
| KDS ルート キーを作成した直後に別サイトの DC で gMSA の取得に失敗することがあるのはなぜか | ルート キーは構成パーティションに保存され、書き込み可能な DC へ複製されるため、複製完了と有効時刻の到達（最大 10時間）までは計算できないからです。 | [2.3節](#ch35-gmsa-password-and-hosts) |
| gMSA でサービスは起動するのに Kerberos 接続だけ失敗するのはなぜか | パスワード取得・サービス起動権利とは別に、クライアントが要求する SPN が gMSA オブジェクトに正しく登録されている必要があるからです。 | [2.4節](#ch35-gmsa-deployment) |
| dMSA を利用するための前提条件は何か | 有効な KDS ルート キー、検出可能な Windows Server 2025 DC が最低 1台、および全利用ホストでの対応 OS と `DelegatedMSAEnabled = 1` の有効化が必要です。 | [2.5節](#ch35-dmsa-host-identity) |
| dMSA 移行で待機期間を設け、完了後も旧アカウントを削除しないのはなぜか | 待機期間中に旧アカウントを使ったホストだけが自動学習され、完了後もホスト上のサービス設定が旧アカウント名から移行リンクをたどって dMSA へ解決するためです。 | [2.6節](#ch35-dmsa-migration) |
| gMSA のパスワードが自動更新された直後でも、既存クライアントの通信が途切れないのはなぜか | DC が現在と前の両方のパスワードをホストへ返すため、更新前に旧鍵で発行されたサービスチケットも復号できるからです。 | [3.3節](#ch35-gmsa-password-and-hosts-7ec2bda) |

<a id="ch35-related" name="ch35-related"></a>

関係する章は次のとおりです。

| 内容 | 章 |
| --- | --- |
| 前提となる、セキュリティプリンシパルの全体 | [第34章](34-security-principals.md#ch34-overview) |
| SPN の登録先と重複検査 | [第20章](20-service-publication-spn.md#ch20-overview) |
| gMSA の機能レベル条件 | [第23章](23-functional-levels.md#ch23-overview) |
| Kerberos チケットと暗号の種類 | [第31章](31-kerberos.md#ch31-overview) |
| SID の構造・発行・RID の割り当て | [第36章](36-security-identifiers.md#ch36-overview) |
| dMSA 移行リンクの悪用対策を含む攻撃と防御 | [第62章](62-security-attacks-defense-tier-model.md#ch62-overview) |
| 症状からの切り分け | [第70章](70-troubleshooting-diagnostics.md#ch70-overview) |

[第36章](36-security-identifiers.md#ch36-overview)では、gMSA や dMSA を含むすべてのプリンシパルが持つセキュリティ識別子（SID）の構造、発行、RID の割り当てを説明します。

<a id="ch35-references" name="ch35-references"></a>

## 参考資料

- [1] <a id="ch35-ref-1" name="ch35-ref-1"></a>Group Managed Service Accounts overview。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/group-managed-service-accounts/group-managed-service-accounts/group-managed-service-accounts-overview
- [2] <a id="ch35-ref-2" name="ch35-ref-2"></a>Delegated Managed Service Accounts overview。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/delegated-managed-service-accounts/delegated-managed-service-accounts-overview
- [3] <a id="ch35-ref-3" name="ch35-ref-3"></a>Delegated Managed Service Accounts FAQ。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/delegated-managed-service-accounts/delegated-managed-service-accounts-faq
- [4] <a id="ch35-ref-4" name="ch35-ref-4"></a>Setting up delegated Managed Service Accounts。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/delegated-managed-service-accounts/delegated-managed-service-accounts-set-up-dmsa
- [5] <a id="ch35-ref-5" name="ch35-ref-5"></a>Create a KDS root key。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/group-managed-service-accounts/group-managed-service-accounts/create-the-key-distribution-services-kds-root-key
- [6] <a id="ch35-ref-6" name="ch35-ref-6"></a>Service accounts。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-service-accounts
- [7] <a id="ch35-ref-7" name="ch35-ref-7"></a>KB5073381。https://support.microsoft.com/help/5073381
- [8] <a id="ch35-ref-8" name="ch35-ref-8"></a>Credential Guard overview。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/
- [9] <a id="ch35-ref-9" name="ch35-ref-9"></a>Manage group Managed Service Accounts。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/group-managed-service-accounts/group-managed-service-accounts/manage-group-managed-service-accounts
- [10] <a id="ch35-ref-10" name="ch35-ref-10"></a>Considerations and known issues when using Credential Guard。https://learn.microsoft.com/windows/security/identity-protection/credential-guard/considerations-known-issues
- [11] <a id="ch35-ref-11" name="ch35-ref-11"></a>ms-DS-ManagedPassword attribute。https://learn.microsoft.com/windows/win32/adschema/a-msds-managedpassword
- [12] <a id="ch35-ref-12" name="ch35-ref-12"></a>Get-KdsRootKey。https://learn.microsoft.com/powershell/module/kds/get-kdsrootkey
- [13] <a id="ch35-ref-13" name="ch35-ref-13"></a>Microsoft Security Response Center、CVE-2025-53779: Windows Kerberos Elevation of Privilege Vulnerability（2025-08-12）。https://msrc.microsoft.com/update-guide/vulnerability/CVE-2025-53779
- [14] <a id="ch35-ref-14" name="ch35-ref-14"></a>Akamai（Yuval Gordon）、BadSuccessor: Abusing dMSA to Escalate Privileges in Active Directory（2025-05-21）。https://www.akamai.com/blog/security-research/abusing-dmsa-for-privilege-escalation-in-active-directory
- [15] <a id="ch35-ref-15" name="ch35-ref-15"></a>Akamai（Yuval Gordon）、BadSuccessor Is Dead, Analyzing BadSuccessor Patch（2025-08-27）。https://www.akamai.com/blog/security-research/badsuccessor-is-dead-analyzing-badsuccessor-patch
- [16] <a id="ch35-ref-16" name="ch35-ref-16"></a>5136: A directory service object was modified。https://learn.microsoft.com/windows/security/threat-protection/auditing/event-5136
- [17] <a id="ch35-ref-17" name="ch35-ref-17"></a>Audit Directory Service Changes。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/audit-directory-service-changes
- [18] <a id="ch35-ref-18" name="ch35-ref-18"></a>Install-ADServiceAccount。https://learn.microsoft.com/powershell/module/activedirectory/install-adserviceaccount
- [19] <a id="ch35-ref-19" name="ch35-ref-19"></a>Test-ADServiceAccount。https://learn.microsoft.com/powershell/module/activedirectory/test-adserviceaccount
- [20] <a id="ch35-ref-20" name="ch35-ref-20"></a>Set-ADAccountControl。https://learn.microsoft.com/powershell/module/activedirectory/set-adaccountcontrol
- [21] <a id="ch35-ref-21" name="ch35-ref-21"></a>Create gMSAs for Windows containers。https://learn.microsoft.com/virtualization/windowscontainers/manage-containers/manage-serviceaccounts
- [22] <a id="ch35-ref-22" name="ch35-ref-22"></a>Configuring Kerberos Delegation for Group Managed Service Accounts。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/group-managed-service-accounts/group-managed-service-accounts/configure-kerberos-delegation-group-managed-service-accounts
- [23] <a id="ch35-ref-23" name="ch35-ref-23"></a>Undo-ADServiceAccountMigration。https://learn.microsoft.com/powershell/module/activedirectory/undo-adserviceaccountmigration
- [24] <a id="ch35-ref-24" name="ch35-ref-24"></a>Reset-ADServiceAccountMigration。https://learn.microsoft.com/powershell/module/activedirectory/reset-adserviceaccountmigration
- [25] <a id="ch35-ref-25" name="ch35-ref-25"></a>Troubleshoot authentication failures with Group Managed Service Accounts (gMSA)。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/gmsa-auth-failures-multiple-keys
- [26] <a id="ch35-ref-26" name="ch35-ref-26"></a>Credential Guard protected machine accounts。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/delegated-managed-service-accounts/credential-guard-protected-machine-accounts

[前の章：第34章](34-security-principals.md)｜[目次](../README.md#章一覧)｜[次の章：第36章](36-security-identifiers.md)
