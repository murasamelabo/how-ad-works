# サービス公開と SPN の仕組み

[前の章：第19章](19-management-interfaces-adws.md)｜[目次](../README.md#章一覧)｜[次の章：第21章](21-ad-lds.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。Windows Server 2025 の Active Directory Domain Services（AD DS）、Windows の Kerberos と Security Support Provider Interface（SSPI）、AD に公開されるサービスを対象とします。

<a id="ch20-key-points" name="ch20-key-points"></a>

**この章のキーポイント**

- [AD DS](../GLOSSARY.md#term-ad-ds) では、所在を公開する[サービス接続ポイント](../GLOSSARY.md#term-scp)（SCP）と、[Kerberos](../GLOSSARY.md#term-kerberos) でチケットの対象を指定する[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）が別の仕組みになっており、接続先を柔軟に公開しながら認証に使う鍵の所有者を[フォレスト](../GLOSSARY.md#term-forest)内で一意に特定できます。
- チケットを発行する[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）は、要求された SPN を持つアカウントの鍵でチケットを保護します。サービスがその鍵を使えなければ、接続先に届いても Kerberos 認証は成立しません。
- [Domain Name System](../GLOSSARY.md#term-dns)（DNS）の別名を足しても、その名前に対応する SPN が自動でそろうわけではありません。接続に使った名前と、実際にサービスを動かすアカウントの登録を突き合わせる必要があります。

**目次**

- [1. 概要：サービス公開と SPN とは何か、所在の公開と認証の識別の分離のメリット](#ch20-overview)
  - [1.1 サービス公開と SPN とは何か](#ch20-overview-53584b8)
  - [1.2 所在の公開と認証の識別を SCP と SPN に分けるメリット](#ch20-overview-ce4199b)
  - [1.3 全体像](#ch20-overview-890d2f0)
- [2. 基本：サービス公開と SPN を成り立たせる仕組み](#ch20-basics)
  - [2.1 サービスの所在と認証の名前を分ける](#ch20-discovery-and-identity)
  - [2.2 サービス接続ポイント（SCP）](#ch20-service-connection-points)
  - [2.3 SPN の形式と Kerberos での使われ方](#ch20-spn-and-tickets)
  - [2.4 DNS 名・別名と SPN](#ch20-dns-aliases)
  - [2.5 SPN の登録と管理](#ch20-spn-registration)
  - [2.6 状態の確認に使う値とコマンド](#ch20-observations)
- [3. 詳細：サービス公開と SPN のセキュリティと仕様](#ch20-details)
  - [3.1 セキュリティ](#ch20-publication-security)
  - [3.2 バージョンによる違い](#ch20-version-differences)
  - [3.3 設定値・既定値・上限の一覧](#ch20-reference-values)
- [4. 実機で確かめる：SCP と SPN の動作と設定による違い](#ch20-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch20-ho-tools)
  - [4.2 SCP の配置と接続情報を確認する](#ch20-observe-service-connection-points)
  - [4.3 SCP を別 OU へ移動しても DistinguishedName だけ変わり ObjectGUID が不変であることを確認する](#ch20-observe-scp-move-guid-unchanged)
  - [4.4 GC 検索で返る SCP 属性と DC:389 読み直しの差を確認する](#ch20-observe-gc-scp-attrs)
  - [4.5 FQDN と IP アドレス接続による Kerberos サービスチケットの違いを確認する](#ch20-observe-spn-and-tickets)
  - [4.6 setspn を経由しない AD 直接書き込みでも DC が SPN 重複を拒否することを確認する](#ch20-observe-dc-spn-uniqueness-check)
  - [4.7 親ドメイン DC から setspn -Q（ドメイン検索）と setspn -F -Q（フォレスト検索）を比較する](#ch20-observe-setspn-forest-vs-domain)
  - [4.8 setspn -F -X によるフォレスト全体の SPN 重複検査を確認する](#ch20-observe-setspn-x-and-crossref)
  - [4.9 CN=Partitions の crossRef 一覧を確認する](#ch20-observe-crossref)
  - [4.10 sPNMappings による HOST 代用範囲とイベント 4769 のサービス名を確認する](#ch20-observe-host-spnmappings)
  - [4.11 DNS の CNAME 別名解決と正規ホスト名に対応する SPN を確認する](#ch20-observe-cname-spn-target)
  - [4.12 SPN の登録先と失敗した段階を確認する](#ch20-spn-diagnosis)
- [まとめ](#ch20-summary)
- [参考資料](#ch20-references)

<a id="ch20-overview" name="ch20-overview"></a>

## 1. 概要：サービス公開と SPN とは何か、所在の公開と認証の識別の分離のメリット

<a id="ch20-overview-53584b8" name="ch20-overview-53584b8"></a>

### 1.1 サービス公開と SPN とは何か

[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）でサービスの接続先を見つけることと、そのサービスを Kerberos で認証することは別の処理です（LDAP の通信保護は[第18章](18-ldap-security.md#ch18-overview)）。Active Directory 環境では、接続先の所在を公開する仕組み（SCP と DNS の [SRV レコード](../GLOSSARY.md#term-srv)）と、認証相手のアカウントを特定する仕組み（SPN）が役割を分担しています[[1]](#ch20-ref-1)[[2]](#ch20-ref-2)[[6]](#ch20-ref-6)。

| 仕組み | 格納場所 | 役割 |
| --- | --- | --- |
| サービス接続ポイント（SCP） | AD の `serviceConnectionPoint` オブジェクト | サービスの種類、キーワード、接続情報（URL・ホスト名・ポートなど）を公開し、クライアントが LDAP で見つけられるようにする |
| DNS の SRV レコード | DNS ゾーン | サービス名とプロトコルから、待ち受けホスト名・ポート・優先度・重みを案内する |
| サービスプリンシパル名（SPN） | アカウントオブジェクトの `servicePrincipalName` 属性 | クライアントが指定したサービス名を、チケットを復号する鍵を持つアカウントへフォレスト内で一意に結び付ける |

クライアントがサービスへ接続するまでの通信は、[図20-1](#figure-20-service-publication-spn-05)のとおり4つに分かれます。

<a id="figure-20-service-publication-spn-05" name="figure-20-service-publication-spn-05"></a>

![図20-1 クライアントの4つの別々の通信](../images/20-service-publication-spn-05.png)

**図20-1**　クライアントの4つの別々の通信

[図20-1](#figure-20-service-publication-spn-05)のとおり、SCP の検索、名前解決、チケットの取得、サービスへの接続は、それぞれ相手先サーバーもプロトコルも異なります。そのため、各段階は独立して成功したり失敗したりします。

SCP と SPN はそれぞれ所在の発見と認証相手の特定を行いますが、接続先の稼働やサービス側の認可までは保証しません[[1]](#ch20-ref-1)[[2]](#ch20-ref-2)[[14]](#ch20-ref-14)。

| 保証すること | 保証しないこと |
| --- | --- |
| SCP により、クライアントがキーワードで公開済みサービスの接続先候補を検索できること | SCP が示すホストが実際に稼働していることや、DNS で解決できること |
| SPN がフォレスト内で一意であれば、KDC が対応するアカウントの鍵で[サービスチケット](../GLOSSARY.md#term-service-ticket)を発行すること | DNS の別名（CNAME）追加やサービス実行アカウントの変更時に、SPN が自動で追随すること |
| 相互認証により、接続先サービスが要求した SPN の鍵を保持していることを確認できること | チケット取得後に、業務データへのアクセス権限（認可）が与えられること（認可はサービス側の[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）やロールが決める） |

サービス公開と SPN の仕組みは、次の作業で必要になります。

- 運用：DNS の別名やロードバランサー経由での接続だけ Kerberos 認証が失敗し、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）へ切り替わる原因を調べる
- セキュリティ：SPN を持つユーザーアカウント（Kerberoasting の標的）や、SPN・SCP への書き込み権限を棚卸しして最小権限を保つ
- 移行と移設：サービスの実行アカウントを切り替える、ホストを別[組織単位](../GLOSSARY.md#term-ou)（OU）へ移す、複数ノードの複製可能サービスを構成する

<a id="ch20-overview-ce4199b" name="ch20-overview-ce4199b"></a>

### 1.2 所在の公開と認証の識別を SCP と SPN に分けるメリット

AD DS では「所在の公開（SCP／DNS）」と「認証の識別（SPN）」が別の仕組みに分かれており、次の要件を満たします[[1]](#ch20-ref-1)[[2]](#ch20-ref-2)[[6]](#ch20-ref-6)[[14]](#ch20-ref-14)。

- ホスト名とポートだけでなく、製品固有のキーワードや接続情報までディレクトリから検索できるようにすること
- 公開情報（SCP）や DNS の設定が書き換わっても、サービスチケットの鍵の所有権はアカウント属性側で独立して検証し、なりすましを防げること
- 1つのアカウントで複数サービスを動かしつつ、どの SPN に対してもフォレスト全体で1つのアカウント鍵だけを一意に特定できること

単一の仕組みにまとめた場合、次の制約が生じます。

- DNS の SRV レコードだけでサービス公開と認証を兼ねる方式：DNS の形式に収まるのはホスト名とポートまでであり、製品固有の検索キーワードや構成情報を表現できません[[6]](#ch20-ref-6)。また、チケットを復号する鍵は SPN を登録したアカウントのものであり、DNS の応答からは決まりません[[2]](#ch20-ref-2)。
- SCP オブジェクトに認証の鍵の対応まで持たせる方式：SCP は所在を公開するための通常のオブジェクトで、管理者がホストの OU を移動すると [DN](../GLOSSARY.md#term-dn) が変わります[[12]](#ch20-ref-12)。一方、チケットを復号する鍵は、SPN を登録したアカウントのものです[[2]](#ch20-ref-2)。

このように、所在の公開は SCP と DNS が扱い、認証の識別はアカウントの `servicePrincipalName` 属性（SPN）が扱います[[1]](#ch20-ref-1)[[2]](#ch20-ref-2)[[6]](#ch20-ref-6)。ただし例外として、コンピューターアカウントで動く一般的なサービスクラス（`cifs`、`http` など）は、構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）の `sPNMappings` によって `HOST` SPN で代用でき、サービスごとの明示登録を省けます[[4]](#ch20-ref-4)[[15]](#ch20-ref-15)。

この分離では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 所在情報の公開と効率的な検索 | 影響範囲に合った場所へ SCP を置き、フォレスト全体から必要属性を取得する | `serviceConnectionPoint` の属性、ドメイン NC／構成 NC の配置、[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）と[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）の 2段階検索 |
| 認証対象アカウントの一意な特定 | 接続名から正しい SPN を組み立て、重複なく 1つの所有アカウントへ結び付ける | SPN の形式、フォレスト一意性検査（エラー 8647・イベント 2974）、`HOST` 代用、複製可能サービスの SPN の付け方 |
| DNS 別名・IP・中間機器との整合 | 名前解決と認証経路のずれによる認証失敗や NTLM フォールバックを防ぐ | CNAME と別名 SPN の対応、`TryIPSPN`、TLS 終端とポートの扱い |
| 権限を絞った登録と移設時の切替 | 過大な権限を与えずに SPN を登録し、実行アカウント変更時の鍵・キャッシュ不整合を防ぐ | `setspn -S`、検証付き書き込み（`Validated-SPN`）、API 登録、アカウント切替手順とライフサイクル管理 |

<a id="ch20-overview-890d2f0" name="ch20-overview-890d2f0"></a>

### 1.3 全体像

所在を探す SCP の経路と、認証の鍵を特定する SPN の経路が同じサービスへたどり着く全体像を[図20-2](#figure-20-service-publication-spn-01)に示します。

<a id="figure-20-service-publication-spn-01" name="figure-20-service-publication-spn-01"></a>

![図20-2 SCP と SPN が同じサービスにたどり着く経路](../images/20-service-publication-spn-01.png)

**図20-2**　SCP と SPN が同じサービスにたどり着く経路

[図20-2](#figure-20-service-publication-spn-01)が示すように、クライアントの通信には公開オブジェクト（SCP）から接続先の場所を読む経路と、SPN を指定して KDC からチケットを取得しサービスへ提示する経路の 2つがあります。前者は「利用する候補を見つける」ための検索であり、後者は KDC が「そのサービスの鍵を持つアカウントを見つける」ための検索です。KDC は見つけたサービスアカウントの鍵でチケットを発行し、実際のサービスも同じ鍵で復号するため、2つの経路は最後に同じサービスインスタンスへ収束しなければなりません。SCP で見つけた接続先と、KDC が SPN から特定したアカウントの鍵で動いているサービスが食い違っていれば、接続できても認証に失敗するか、意図しない相手へ認証してしまいます。

<a id="ch20-basics" name="ch20-basics"></a>

## 2. 基本：サービス公開と SPN を成り立たせる仕組み

<a id="ch20-discovery-and-identity" name="ch20-discovery-and-identity"></a>

### 2.1 サービスの所在と認証の名前を分ける

サービスを使うクライアントは、相手がどこにいるかと、接続した相手がだれであるかの2つを知る必要があります。AD では、この2つを別の仕組みで扱います。

<a id="ch20-discovery-and-identity-69ba410" name="ch20-discovery-and-identity-69ba410"></a>

#### 2.1.1 所在の公開と認証の識別

サービス公開（service publication）は、サービスが自分の種類、接続先、使える機能などをディレクトリのオブジェクトとして登録し、クライアントがディレクトリを検索してサービスを見つけられるようにする仕組みです[[6]](#ch20-ref-6)。これに対し、SPN は、Kerberos がサービスのインスタンスを、そのサービスがサインインに使うアカウントへ結び付けるための識別子です[[2]](#ch20-ref-2)。前者は「サービスがどこにあるか」を、後者は「接続した相手が本当にそのサービスか」を確かめるための情報であり、連携して使われることはあっても、格納される場所も、読み書きする操作も違います[[1]](#ch20-ref-1)。

クライアントがサービスの所在を知る方法は、ディレクトリへの公開だけではありません。DNS の SRV レコードは、サービスの種類とプロトコルを表す名前（たとえば `_ldap._tcp.dc._msdcs.<DNSドメイン名>`）に、そのサービスを提供するホストの名前とポート、優先度、重みを対応付けます。Windows のクライアントが DC を探すときは、[DC ロケーター](../GLOSSARY.md#term-dc-locator)がこの SRV レコードを DNS に問い合わせます[[3]](#ch20-ref-3)（[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)）。SRV レコードで表せるのは、ホスト名とポートのように DNS の形式に収まる情報です。サービスの種類を表すキーワードや、URL などの製品ごとの接続情報まで公開したいときは、AD にオブジェクトを作って公開します。両者は組み合わせて使うこともでき、SCP の `serviceDNSName` に SRV レコードの名前を入れておく方式もあります（[2.2.1節](#ch20-service-connection-points-d9b48a5)）。

たとえば、業務サービスが接続先を SCP に公開し、クライアントがその SCP からホスト名とポートを読むとします。クライアントは次に、サービスの仕様に従って SPN を組み立て、KDC にその SPN のサービスチケットを要求します。この流れでは、SCP と SPN のどちらか一方が正しくても、もう一方が誤っていれば失敗します。SCP があっても SPN が誤ったアカウントに登録されていれば Kerberos の認証は失敗し、逆に SPN が正しくても、SCP の接続先が古ければ目的のサービスにたどり着きません。

DNS は接続先のホスト名を IP アドレスに変換するだけであり、SPN は DNS のレコードではなく、AD のアカウントオブジェクトの `servicePrincipalName` 属性に格納されます。SCP を検索する LDAP、ホスト名を解決する DNS、チケットを発行する KDC、実際にサービスを使うプロトコルは、それぞれ別の通信です。そのため、ポートが開いていること、SPN が存在すること、サービスの利用が認可されることは、互いに独立に成り立ったり失敗したりします。障害を調べるときは、どの通信で失敗しているのかを分けて見る必要があります。

<a id="ch20-discovery-and-identity-ebed2f1" name="ch20-discovery-and-identity-ebed2f1"></a>

#### 2.1.2 関わる構成要素と2つの経路

サービス公開と SPN には、次の表のように複数の構成要素が関わり、それぞれが別の情報を読み書きします。表の「役割」の列は、その要素が誤ったときに影響する範囲でもあります。

|構成要素|読み書きする情報|役割|
|---|---|---|
|サービスのインストーラー・管理者|公開オブジェクト、SPN|公開場所・アカウント・名前のライフサイクル|
|実行中サービス|自身の公開状態、場合により SPN|仕様で許される登録更新と実際の待ち受け|
|公開オブジェクト|種類、接続先、識別用キーワード|サービス発見のメタデータ|
|サービスアカウント|`servicePrincipalName`、認証鍵|Kerberos の宛先プリンシパル|
|クライアント|公開情報、DNS 応答、SPN|正しいサービス選択と SPN の構成|
|KDC|SPN からアカウントを検索|チケット発行、鍵とアカウントの対応|
|サービス側の SSPI など|受信チケットとサービス資格情報|サービス認証と、必要な相互認証|

SCP と SPN は、クライアントがサービスへたどり着く 2つの独立した経路として機能します（[図20-2](#figure-20-service-publication-spn-01)）。

<a id="ch20-observe-discovery-and-identity" name="ch20-observe-discovery-and-identity"></a>

<a id="ch20-screen-verify-17-01-a1-section" name="ch20-screen-verify-17-01-a1-section"></a>

#### 2.1.3 コンピューターの DNS 名と SPN の表示

コンピューターオブジェクトでは、単一値属性の `dNSHostName` と多値属性の `servicePrincipalName` が別々に保持され、役割に応じて登録される SPN の種類と数が異なります。メンバーサーバーと DC から両属性を取得するコマンドは次のとおりです。

```powershell
$c = Get-ADComputer -Identity 'ca01' -Server 'dc01.ad.example.com' -Properties dNSHostName, servicePrincipalName
$c.dNSHostName
$c.servicePrincipalName | Sort-Object
(Get-ADComputer -Identity 'dc01' -Server 'dc01.ad.example.com' -Properties servicePrincipalName).servicePrincipalName | Sort-Object
```

<a id="ch20-screen-verify-17-01-a1" name="ch20-screen-verify-17-01-a1"></a>

![画面20-1a メンバーサーバーの dNSHostName と servicePrincipalName（8個）](../images/captures/VERIFY-20-01-a1.png)

**画面20-1a**　メンバーサーバーの dNSHostName と servicePrincipalName（8個）

<a id="ch20-screen-verify-17-01-a2" name="ch20-screen-verify-17-01-a2"></a>

![画面20-1b ドメインコントローラーの servicePrincipalName（24個、ディレクトリシステムエージェント（DSA）のグローバル一意識別子（GUID）を含む値は一部を伏せてある）](../images/captures/VERIFY-20-01-a2.png)

**画面20-1b**　ドメインコントローラーの servicePrincipalName（24個、ディレクトリシステムエージェント（DSA）のグローバル一意識別子（GUID）を含む値は一部を伏せてある）

PowerShell で `Get-ADComputer` の `-Properties` に `dNSHostName` と `servicePrincipalName` を指定して読むと、[画面20-1a](#ch20-screen-verify-17-01-a1)のようになります。メンバーサーバー `CA01` の `dNSHostName` はコンピューターの DNS 名を表す単一値属性であり、`servicePrincipalName` はそれとは別の多値属性として、`HOST/CA01`、`RestrictedKrbHost/CA01`、`TERMSRV/CA01`、`WSMAN/CA01` と、それぞれにドメイン名を付けた完全修飾ドメイン名（FQDN）形式の合計 8個の値を持ちます。1つのコンピューターアカウントが、サービスクラスの違う複数の SPN を持つことがわかります。

DC の `DC01` で同じ属性を確認すると、[画面20-1b](#ch20-screen-verify-17-01-a2)のように 24個の値が並びます。メンバーサーバーと同じ 4つのクラスに加えて、DC として提供するサービスの分だけ、次の SPN が登録されています。

- `ldap/…`（短い名前、ドメイン名や `DomainDnsZones`・`ForestDnsZones` を付けた形、NTDS Settings の GUID を使う形など）
- `GC/…`
- `DNS/…`
- DC 間の複製に使う `E3514235-4B06-11D1-AB04-00C04FC2DCD2/…` と `Dfsr-12F9A27C-…`
- `RPC/…`

さらに詳しく：[3.1 セキュリティ](#ch20-publication-security)、[3.3 設定値・既定値・上限の一覧](#ch20-reference-values)

<a id="ch20-service-connection-points" name="ch20-service-connection-points"></a>

### 2.2 サービス接続ポイント（SCP）

前節で見た2つの情報のうち、所在を公開するのが SCP です。SCP は AD の通常のオブジェクトなので、どの属性に何を入れるか、どこに置くか、だれが書けるかを、サービスの側で決める必要があります。

<a id="ch20-service-connection-points-d9b48a5" name="ch20-service-connection-points-d9b48a5"></a>

#### 2.2.1 SCP のオブジェクトと属性

SCP は AD の `serviceConnectionPoint` クラスのオブジェクトとして作る公開情報です。主な属性は `keywords`、`serviceDNSName`、`serviceDNSNameType`、`serviceClassName`、`serviceBindingInformation` で、クライアントは `keywords` で SCP を検索し、見つかった SCP の残りの属性からサービスの情報を確認します[[11]](#ch20-ref-11)。AD DS はこれらの属性の使い方を決めていないため、値をどう解釈するかはサービスとそのクライアントの仕様によります[[11]](#ch20-ref-11)。AD が SCP の値を読んでサービスへ自動的に接続するわけではありません。追加の情報を公開したいサービスは、`serviceConnectionPoint` のサブクラスを[スキーマ](../GLOSSARY.md#term-schema)に加えて使うこともできます[[11]](#ch20-ref-11)。

SCP には、用途の異なる 5つの主な属性があります（[図20-3](#figure-20-service-publication-spn-06)）。

<a id="figure-20-service-publication-spn-06" name="figure-20-service-publication-spn-06"></a>

![図20-3 SCP の属性と役割](../images/20-service-publication-spn-06.png)

**図20-3**　SCP の属性と役割

[図20-3](#figure-20-service-publication-spn-06)では、`serviceConnectionPoint` オブジェクトに用途の異なる 5つの主な属性が置かれています。クライアントはまず `keywords` を手がかりに目的の SCP を検索し、見つかったオブジェクトの残りの 4つの属性から、接続先の名前、名前の種類、クラス名、接続情報を読み取ります。それぞれの値をどう解釈するかは、サービスとクライアントの仕様によって決まります。

`keywords` は、クライアントがサービスの種類や実装を検索するための手掛かりです。この属性はグローバルカタログ（GC）に含まれ、インデックスも付いているため、フォレストのどのドメインのクライアントも GC を検索して SCP を見つけられます[[11]](#ch20-ref-11)。オブジェクトの名前（CN）だけを手掛かりにすると、同じ名前の SCP が複数見つかることがあります。その場合、クライアントはサービスの種類、接続先、サイト、利用条件などでさらに選ぶ必要があり、CN だけではサービスを一意に識別できません。

SCP の `keywords` は多値の文字列で、サービスの種類、製品、バージョン、特定のインスタンスなどを表す値を並べられます。名前は製品名の変更や言語の違いでも変わるため、検索の条件が合わなくなることもあります。フォレスト全体で一意に識別できるよう、会社、製品、バージョン、特定のデータやインスタンスを表す GUID の文字列や固有の名前を値に使うのが推奨されます[[11]](#ch20-ref-11)。GUID の文字列は値から意味が分からないので、どの GUID が製品の種類を表し、どの GUID が個々の SCP やインスタンスを表すのかを、サービスの仕様で明示しておく必要があります。

`serviceDNSNameType` は `serviceDNSName` の種類を表し、通常は `A` ならホスト名、`SRV` なら DNS の SRV レコードの名前です[[11]](#ch20-ref-11)。SRV の場合、クライアントは DNS の API でその名前の SRV レコードをすべて取得し、その中から 1つを選んで接続先のホスト名を得ます。SRV レコードは優先度や重みなど、[レプリカ](../GLOSSARY.md#term-replica)を選ぶための情報も持つため、複製されたサービスに向いています[[11]](#ch20-ref-11)。したがって、`serviceDNSName` の文字列に直接接続すればよいとは限りません。

`serviceBindingInformation` は、サービスに接続するための情報を入れる多値の属性で、最も一般的にはサービスのポート番号が入ります[[11]](#ch20-ref-11)。内容はサービスごとに決まり、ポート、URL、Universal Naming Convention（UNC）パス、リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）のバインディングなど、どんな形式でも入れられます。値の意味は、クライアントがサービスの仕様に従って読みます[[11]](#ch20-ref-11)。URL が入った SCP を別の製品が RPC のバインディングとして読めば、誤った接続になります。値がどの形式でどのバージョンのものかを、`keywords` などで見分けられるように設計する必要があります。

実機で確かめる：[4.2.1 SCP の属性と DN](#ch20-screen-verify-17-02-section)

<a id="ch20-service-connection-points-9558160" name="ch20-service-connection-points-9558160"></a>

#### 2.2.2 SCP を置く場所

SCP の識別名（DN）には、置いた場所が含まれます。SCP を作る既定の場所は、サービスのホストとなるコンピューターオブジェクトの配下です。ホストとの関係が DN から明らかで見つけやすく、継承されるアクセス許可で管理者がアクセスを制御しやすいためです[[12]](#ch20-ref-12)。ホストを撤去するときに、SCP も一緒に整理しやすい利点もあります。

特定のホストに結び付かないサービスなら、ドメイン名前付けコンテキスト（NC）（ドメインパーティション）の System コンテナーの下にサービス用のコンテナーを作って置く方法もあります[[12]](#ch20-ref-12)。

一方、構成パーティションは SCP の作成先として避けるべき場所です。構成パーティションの変更はフォレストのすべての DC に複製されますが、クライアントは GC を検索すればどのドメインの SCP も見つけられるので、構成パーティションに置いても見つけやすさは変わらず、複製の量だけが増えるからです[[12]](#ch20-ref-12)。このように、置く場所によって複製と管理の範囲が変わるので、SCP というクラス名だけでは、その SCP がどこまで複製されるかは判断できません。

SCP の配置場所による複製範囲の違いを[図20-4](#figure-20-service-publication-spn-07)で比較します。

<a id="figure-20-service-publication-spn-07" name="figure-20-service-publication-spn-07"></a>

![図20-4 SCP を置く場所と複製の範囲](../images/20-service-publication-spn-07.png)

**図20-4**　SCP を置く場所と複製の範囲

[図20-4](#figure-20-service-publication-spn-07)が示すように、SCP はドメインパーティションに配置するのが原則です。既定ではホストのコンピューターオブジェクトの配下に置き、特定のホストに結び付かないサービスの SCP は `System` コンテナーの配下に置きます。構成パーティションは SCP を作る場所ではありません。構成パーティションに置くと、SCP がフォレストのすべての DC に複製され、負荷だけが増えます。ドメインパーティションに置いた SCP も GC 経由でどのドメインからでも検索できるので、見つけやすさは変わりません。

構成パーティションに置く公開情報は、フォレスト全体の構成の一部になるので、管理する主体と影響の範囲も広いです。構成パーティションに置く必要がある機能でも、単一のアプリケーションの管理者に構成パーティション全体への書き込みを与えず、必要なコンテナーと属性に限って委任します。そうしないと、そのアプリケーションの管理者が、フォレストのほかの機能の構成まで書き換えられることになります。

コンピューターオブジェクトの下に作った SCP は、そのコンピューターを別の OU へ移すと識別名（DN）が変わります。SCP の DN を設定として固定しているアプリケーションでは、ホストの OU の移動が、無関係に見えてもサービスの発見を壊します。こうした影響を避けるには、DN の代わりに、移動や名前の変更でも変わらない [`objectGUID`](../GLOSSARY.md#term-object-guid) を保存しておき、それで SCP に接続し直します[[12]](#ch20-ref-12)。DN を固定する場合は、OU を移すたびに設定を変える運用が要ります。

Windows Server 2025 の DC ロケーター（[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)）で、NetBIOS 形式のドメイン名を DNS ドメイン名に対応付ける仕組みも、SCP を使う例です。管理者が Active Directory ドメインと信頼関係（`domain.msc`）から構成した対応付けは、構成パーティションの `CN=DCLocatorDomainNameMappings,CN=Windows NT,CN=Services` にある SCP の `msDS-Settings` 属性に、DNS ドメイン名と NetBIOS ドメイン名の組（例：`contoso.com:fabrikam`）として保存されます（[第5章 3.2.3節](05-dns-ad.md#ch05-flat-name-discovery-ce7d256)）。クライアントの [Netlogon](../GLOSSARY.md#term-netlogon) は、この値を 12時間ごとに読み込んでキャッシュします[[3]](#ch20-ref-3)。この SCP は接続先のホストやポートを公開するものではなく、値は `msDS-Settings` に入っています。また、フォレスト全体の設定なので、一般のサービスとは違って構成パーティションに置かれています。SCP は、サービスごとに異なる情報を公開できるオブジェクトであり、属性の値の意味は、それを使う機能の仕様から判断する必要があります。

[Active Directory Lightweight Directory Services](../GLOSSARY.md#term-ad-lds)（AD LDS）のように AD DS の外にあるディレクトリサービスも、AD DS に SCP を公開して接続先を案内できます（[第21章 2.5.5節](21-ad-lds.md#ch21-endpoint-discovery-d25fdf8)）。

実機で確かめる：[4.3 SCP を別 OU へ移動しても DistinguishedName だけ変わり ObjectGUID が不変であることを確認する](#ch20-observe-scp-move-guid-unchanged)

<a id="ch20-service-connection-points-cd3a512" name="ch20-service-connection-points-cd3a512"></a>

#### 2.2.3 クライアントによる SCP の検索

SCP をコンピューターオブジェクトの下に置くと、サービスを持つホストと公開情報が近くにあり、管理の委任を整理しやすいです[[12]](#ch20-ref-12)。一方、クライアントは SCP がどのコンピューターの下にあるかを知らないので、GC を対象に `keywords` で検索します[[12]](#ch20-ref-12)[[13]](#ch20-ref-13)。毎回フォレスト全体を条件の緩いフィルターで検索すると GC の負荷が増えるので、インデックスの付いた `keywords` に一意の値を入れ、それで候補を絞り込めるようにします[[6]](#ch20-ref-6)[[11]](#ch20-ref-11)。

SCP をドメインパーティションに置く場合、そのドメインの DC を検索すればすべての属性を読めますが、ほかのドメインのクライアントは GC で検索することになります。GC ではフォレスト全体を検索できますが、ほかのドメインの部分レプリカにはすべての属性が含まれるわけではありません。SCP の属性のうち `keywords` や `serviceBindingInformation` は GC に含まれますが[[11]](#ch20-ref-11)、クライアントが必要とする属性がすべて含まれるとは限りません[[13]](#ch20-ref-13)。そのため、GC で SCP の DN を見つけた後、その DN で SCP に接続し直して残りの属性を読む、という 2段階の検索になります[[13]](#ch20-ref-13)。

2段階目で読むのは、`serviceDNSName`、`serviceDNSNameType`、`serviceClassName` などの属性です[[6]](#ch20-ref-6)[[13]](#ch20-ref-13)。`serviceDNSName`、`serviceClassName`、`serviceDNSNameType` は GC に複製されません[[1]](#ch20-ref-1)。したがって、GC の検索で一部の属性が返らなくても、それだけで公開情報が欠けていると判断することはできません。

クライアントが SCP の情報を 2段階で取得する流れは[図20-5](#figure-20-service-publication-spn-08)のとおりです。

<a id="figure-20-service-publication-spn-08" name="figure-20-service-publication-spn-08"></a>

![図20-5 SCP の2段階の検索](../images/20-service-publication-spn-08.png)

**図20-5**　SCP の2段階の検索

[図20-5](#figure-20-service-publication-spn-08)では、1段階目にクライアントが `keywords` の一意の値を条件に GC を検索し、該当する SCP の DN や `keywords` といった一部の属性を受け取ります。GC の部分レプリカには SCP の属性の一部しか複製されないため、続く 2段階目でその DN を使って保存ドメインの DC へ接続し直し、`serviceDNSName`、`serviceDNSNameType`、`serviceClassName` などの詳細属性を読み取ります。

SCP の検索で複数の候補が返る場合は、どれを優先するか、どれを同等に扱うか、タイムアウトと再試行をどうするか、SPN をどう組み立てるかを、サービスの仕様として決めておく必要があります。SCP はリアルタイムの負荷分散装置ではなく、すでに止まった候補を返すこともあります。SCP に候補があることは、そのサービスが正常に動いていることを意味しません。

クライアントを実装するときは、SCP の検索失敗とサービス自体の停止を見分けられるよう、公開情報の取得結果と候補への接続結果を別々に記録する設計にしてください。あわせて、候補が複数返ったときの選択順序と再試行の上限を定め、接続失敗のたびにフォレスト全体の検索を繰り返して DC や GC に負荷をかけないようにしてください。

SCP の検索と Kerberos チケットの要求は、互いに独立したやり取りです（[図20-6](#figure-20-service-publication-spn-03)）。

<a id="figure-20-service-publication-spn-03" name="figure-20-service-publication-spn-03"></a>

![図20-6 公開先を探す SCP とサービスを認証する SPN](../images/20-service-publication-spn-03.png)

**図20-6**　公開先を探す SCP とサービスを認証する SPN

[図20-6](#figure-20-service-publication-spn-03)のように、アプリケーションが LDAP で SCP を検索して接続情報を得る処理と、KDC に対して SPN を指定しサービス認証用のチケットを要求する処理は別の経路です。したがって、SCP を登録しただけでは、その接続先に対する SPN の登録やネットワーク到達性までは保証されません。

実機で確かめる：[4.4 GC 検索で返る SCP 属性と DC:389 読み直しの差を確認する](#ch20-observe-gc-scp-attrs)

<a id="ch20-service-connection-points-bb18dd8" name="ch20-service-connection-points-bb18dd8"></a>

#### 2.2.4 SCP への書き込み権限と公開しない情報

SCP は、クライアントが見つけられるように、多くの利用者が読めるようにしておくのが普通です。`keywords` や `serviceBindingInformation` のように GC に複製される属性もあります[[11]](#ch20-ref-11)。そのため、パスワード、秘密鍵、認証トークン、接続文字列に含まれる秘密などを SCP に入れると、それを読める全員に渡ることになります。アクセス制御リスト（ACL）で読める人を絞っても、ディレクトリは秘密を保管し、配布し、更新するために作られた仕組みではないため、公開する情報と秘密は別の仕組みで管理します。

公開する場所を決めるときは、だれが読み、だれが更新でき、だれが削除でき、だれが管理者かを決めておいてください。SCP に書き込める者は、`serviceDNSName` や `serviceBindingInformation` を書き換えて、クライアントを攻撃者の用意した接続先へ誘導できるからです。クライアント側も、SCP に書かれていたことだけで相手を信用せず、Kerberos で期待した SPN の相手と相互認証できたか、TLS の証明書が期待した名前かを確かめる必要があります。そうしておけば、SCP が書き換えられても、偽の接続先では認証に失敗して止まります（[2.5.6節](#ch20-spn-diagnosis-6a4691e)）。

SCP の接続先が偽のサービスへ書き換えられても、認証の段階で阻止されます（[図20-7](#figure-20-service-publication-spn-09)）。

<a id="figure-20-service-publication-spn-09" name="figure-20-service-publication-spn-09"></a>

![図20-7 SCP が書き換えられても認証で止まる](../images/20-service-publication-spn-09.png)

**図20-7**　SCP が書き換えられても認証で止まる

[図20-7](#figure-20-service-publication-spn-09)から分かるとおり、SCP への書き込み権限を持つ攻撃者が接続先を偽のサービスへ書き換えると、クライアントはその SCP を読んで偽のサービスへ接続してしまいます。しかし、クライアントが期待する SPN による相互認証と TLS 証明書の名前検証を行っていれば、偽のサービスは正規の SPN の鍵を持たないため相互認証が成立せず、その時点で接続が止まります。逆に、クライアント側でこの検証を省いていると、SCP を書き換えるだけで偽のサービスへ誘導できてしまいます。

SCP の作成には親のコンテナーで子オブジェクトを作成する権限、更新には対象の属性に書き込む権限、削除にはオブジェクトを削除する権限か、親で子オブジェクトを削除する権限が要ります。インストーラーにだけ一時的に作成の権限を持たせ、動いているサービスには接続情報の更新だけを委任すれば、常に持たせておく管理の権限を小さくできます。

<a id="ch20-service-connection-points-cdb3be2" name="ch20-service-connection-points-cdb3be2"></a>

#### 2.2.5 SCP 以外の公開クラスと歴史的な API

SCP のほかにも、ディレクトリにサービスやリソースを公開するスキーマクラスがあります。代表的なものに、プリンターの `printQueue`、共有フォルダーの `volume`、RPC の名前サービスの `rpcEntry`、Winsock RnR（Registration and Resolution）の `serviceInstance` があります。これらは汎用の SCP とは別のクラスであり、同じ属性を持つとは限りません。`rpcEntry` と `serviceInstance` は旧来の API で公開するときのクラスで、新しく作るアプリケーションでは使いません（[3.2 バージョンによる違い](#ch20-version-differences)）。

接続情報を公開するクラスの、スキーマ上の関係は[図20-8](#figure-20-service-publication-spn-04)のとおりです。

<a id="figure-20-service-publication-spn-04" name="figure-20-service-publication-spn-04"></a>

![図20-8 接続情報を公開するオブジェクトのクラス](../images/20-service-publication-spn-04.png)

**図20-8**　接続情報を公開するオブジェクトのクラス

[図20-8](#figure-20-service-publication-spn-04)に整理した 5つのクラスは、いずれも基底クラス `connectionPoint` からスキーマ上で派生したクラスです。このスキーマ上の継承関係は、ディレクトリツリー上の配置場所の親子関係とは別物です。現在も汎用に使われる `serviceConnectionPoint`、`printQueue`（プリンター）、`volume`（共有フォルダー）に対し、`rpcEntry` と `serviceInstance` は旧来の API（RPC の名前サービスと Winsock RnR）が `CN=System` 配下の専用コンテナーに作成するクラスであり、新規のアプリケーション開発では使いません。

<a id="ch20-observe-scp-classes" name="ch20-observe-scp-classes"></a>

#### 2.2.6 SCP の配置場所と公開クラスの継承関係の表示

`serviceConnectionPoint`、`printQueue`、`volume` の各公開クラスはいずれもスキーマ上で `connectionPoint` を親クラスとし、一般サービスの SCP はドメイン NC のコンピューターオブジェクト配下に配置されます。配置と継承関係を取得するコマンドは次のとおりです。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
$sch = (Get-ADRootDSE).schemaNamingContext
Get-ADObject -Server 'dc01.ad.example.com:3268' -SearchBase 'DC=ad,DC=example,DC=com' `
    -LDAPFilter '(objectClass=serviceConnectionPoint)' -Properties keywords |
    Select-Object Name, @{ n = 'Parent'; e = { ($_.DistinguishedName -split ',', 2)[1] } } |
    Format-Table -AutoSize
Get-ADObject -SearchBase $cfg -LDAPFilter '(objectClass=serviceConnectionPoint)' -Properties keywords |
    Select-Object Name, @{ n = 'Parent'; e = { ($_.DistinguishedName -split ',', 2)[1] } } |
    Format-Table -AutoSize
Get-ADObject -SearchBase $sch `
    -LDAPFilter '(|(lDAPDisplayName=serviceConnectionPoint)(lDAPDisplayName=printQueue)(lDAPDisplayName=volume))' `
    -Properties lDAPDisplayName, subClassOf |
    Format-Table lDAPDisplayName, subClassOf -AutoSize
```

<a id="ch20-screen-verify-17-08" name="ch20-screen-verify-17-08"></a>

![画面20-2 SCP の配置場所と connectionPoint からの継承関係](../images/captures/VERIFY-20-08.png)

**画面20-2**　SCP の配置場所と connectionPoint からの継承関係

[画面20-2](#ch20-screen-verify-17-08)では、ドメインパーティション内のサーバーのコンピューターオブジェクト配下に `serviceConnectionPoint`（名前が GUID 形式の SCP 2件）が置かれており、スキーマ上でも `volume`・`printQueue`・`serviceConnectionPoint` の 3 クラスがすべて `subClassOf : connectionPoint` となっていることが確認できます（[図20-8](#figure-20-service-publication-spn-04)の継承関係に対応）。

<a id="ch20-observe-cn-services-published" name="ch20-observe-cn-services-published"></a>

#### 2.2.7 構成 NC の CN=Services 配下の公開コンテナーの表示

構成 NC の `CN=Services` 直下には、AD DS や OS の基盤機能がフォレスト全体で共有するサービス構成コンテナーが配置されています。直下のオブジェクト一覧を取得するコマンドは次のとおりです。

```powershell
Get-ADObject -SearchBase "CN=Services,$((Get-ADRootDSE).configurationNamingContext)" -SearchScope OneLevel -Filter * |
    Select-Object -First 14 Name, ObjectClass |
    Format-Table -AutoSize
```

<a id="ch20-screen-verify-17-17" name="ch20-screen-verify-17-17"></a>

![画面20-3 構成 NC CN=Services 直下のオブジェクト一覧](../images/captures/VERIFY-20-17.png)

**画面20-3**　構成 NC CN=Services 直下のオブジェクト一覧

[画面20-3](#ch20-screen-verify-17-17)では、`CN=Services` 直下に `AuthN Policy Configuration`、`Claims Configuration`、`Group Key Distribution Service`、`NetServices`、`Public Key Services`、`Windows NT` など、AD DS や OS の基盤機能がフォレスト全体で共有するコンテナーが並んでいます。構成 NC への書き込みはフォレストの全 DC へ複製され影響範囲もフォレスト全体に及ぶため、一般の業務アプリケーションの SCP はここではなくドメイン NC のコンピューターオブジェクト配下に配置します[[12]](#ch20-ref-12)。

実機で確かめる：[4.2 SCP の配置と接続情報を確認する](#ch20-observe-service-connection-points)

さらに詳しく：[3.1.2 LDAP の保護、TLS、委任との関係](#ch20-publication-security-626e112)、[第21章 2.5.5節](21-ad-lds.md#ch21-endpoint-discovery-d25fdf8)

<a id="ch20-spn-and-tickets" name="ch20-spn-and-tickets"></a>

### 2.3 SPN の形式と Kerberos での使われ方

SCP や DNS で接続先がわかった後、クライアントは相手のサービスを Kerberos で認証します。そのときに相手を指す名前が SPN であり、KDC はこの名前から、チケットを暗号化する鍵を持つアカウントを探します。

<a id="ch20-spn-and-tickets-d57c8d0" name="ch20-spn-and-tickets-d57c8d0"></a>

#### 2.3.1 SPN の形式

SPN の代表的な形式は `serviceclass/host[:port][/servicename]` です。どの部分を使うかは、サービスのプロトコルと実装が決めます。たとえば `HTTP/app.ad.example.com` や `MSSQLSvc/db.ad.example.com:1433` のような SPN がありますが、すべてのサービスがポートを含めるわけではありません[[2]](#ch20-ref-2)。

SPN の構文と各構成要素の役割は[図20-9](#figure-20-service-publication-spn-10)のとおりです。

<a id="figure-20-service-publication-spn-10" name="figure-20-service-publication-spn-10"></a>

![図20-9 SPN の形式](../images/20-service-publication-spn-10.png)

**図20-9**　SPN の形式

[図20-9](#figure-20-service-publication-spn-10)では、SPN が必須の `serviceclass` と `host` に、省略可能な `port` と `servicename` を組み合わせて構成されています。既定ポートを使う一般的なサービスでは `serviceclass` と `host` だけで表し、非既定ポートで待ち受けるサービスなどでは `port` を明示して区別します。

serviceclass はサービスの種類を、ホストはクライアントが認証の相手として指定する名前を表し、追加の要素はインスタンスなどを区別するために使われます。サービスのアカウント名は、通常は SPN に含まれません。クライアントはアカウント名を知らなくても SPN を指定でき、KDC がその SPN を持つアカウントを探します[[2]](#ch20-ref-2)。なお、Windows では SPN の大文字と小文字は区別されませんが、UNIX 系のシステムの多くは区別するので、Windows 以外で使う SPN は大文字と小文字を正しく書く必要があります[[4]](#ch20-ref-4)。

<a id="ch20-spn-and-tickets-9820f8a" name="ch20-spn-and-tickets-9820f8a"></a>

#### 2.3.2 クライアントが SPN を組み立ててチケットを得る流れ

クライアントは LDAP などでサービスの候補を見つけ、接続の情報を読み、必要なら DNS でホスト名を解決します。その後、サービスの仕様に従って SPN を組み立てます。たとえば、SCP の `serviceClassName` と、サービスのホストの DNS 名から SPN を作る方式があります[[11]](#ch20-ref-11)。公開オブジェクトに SPN の文字列そのものを持たせる方式もあり、どちらを使うかはサービスの仕様で決まります。どちらかの規則が自動的に適用されるわけではありません。

Kerberos では、クライアントがその SPN のサービスチケットを KDC に要求します。KDC はその SPN を持つアカウントを探し、そのアカウントの鍵で、サービスが処理できるチケットを作ります。サービスは自分の資格情報でチケットを処理し、チケットが表すユーザーのコンテキストに基づいて、アクセスを許可するかを判断します[[2]](#ch20-ref-2)。サービスチケットの具体的な構造と Ticket-Granting Service（TGS）交換の手順は Kerberos 認証の仕様に従います（[第31章](31-kerberos.md#ch31-tgs-exchange)）。

IP アドレスでアクセスした場合、Windows は既定では Kerberos を試さず、NTLM などのほかの方式を使います[[8]](#ch20-ref-8)。接続先を IP アドレスから変えられないときは、クライアントごとに `TryIPSPN` を設定し、IP アドレスの SPN をいずれか 1つのアカウントに登録すると、Kerberos を使えます（[第32章 3.6.1節](32-ntlm-authentication.md#ch32-observe-kerberos-tryipspn-registry)）。名前でアクセスする場合も、ブラウザー、ライブラリー、製品によって、名前を正規化する方法が違います。DNS の Canonical Name（CNAME、別名）レコードを作っても、その別名の SPN が自動で登録されるわけではなく、すべてのクライアントが同じ SPN を要求するとも限りません（[2.4.1節](#ch20-dns-aliases-0b14ab5)）。

相互認証では、クライアントが期待した SPN の鍵を、相手のサービスが持っていることが確かめられます。ただし、サービスチケットを取得できたことは、そのユーザーが業務のデータにアクセスできることを意味しません。Kerberos が決めるのはだれが接続したか（認証）であり、何をしてよいか（認可）は、サービス側の ACL やアプリケーションのロールが決めます。サービスは、クライアントから受け取ったサービスチケットを自分のアカウントの秘密鍵で復号して検証します。

実機で確かめる：[4.5 FQDN と IP アドレス接続による Kerberos サービスチケットの違いを確認する](#ch20-observe-spn-and-tickets)

<a id="ch20-spn-and-tickets-e0677eb" name="ch20-spn-and-tickets-e0677eb"></a>

#### 2.3.3 SPN の一意性

1つのアカウントは複数の SPN を持てます。同じサービスを複数のホスト名や別名で使うなら、クライアントが認証に使うそれぞれの名前に対応する SPN が必要になります[[2]](#ch20-ref-2)。逆に、同じ SPN を複数のアカウントに登録してはなりません[[2]](#ch20-ref-2)。同じ SPN が複数のアカウントにあると、KDC はその SPN のチケットの要求を `KDC_ERR_PRINCIPAL_NOT_UNIQUE` で拒否し、Kerberos の認証は失敗します[[14]](#ch20-ref-14)[[15]](#ch20-ref-15)。SPN はフォレストの中で一意でなければなりません。フォレストをまたいだ一意性は自動では強制されませんが、フォレスト間の信頼で認証する場合は、別フォレストとの重複や名前サフィックスルーティングの衝突も問題を起こし得ます[[4]](#ch20-ref-4)[[15]](#ch20-ref-15)（[第29章 2.5節](29-trusts.md#ch29-suffix-routing)）。

Windows Server 2012 R2 以降の DC は、次の操作のときに、フォレスト全体で SPN の一意性を検査します[[14]](#ch20-ref-14)。

- `servicePrincipalName`（および `userPrincipalName`）の追加・変更
- 削除済みオブジェクトの復元
- `dNSHostName` や `sAMAccountName` の変更に伴う SPN の再生成

書き込みを受けた DC 自身が GC であれば、ローカルの GC インデックスを調べ、GC でなければ最寄りの GC に問い合わせます[[14]](#ch20-ref-14)。到達できる GC がない場合は、ローカルのディレクトリ情報ツリー（DIT）だけで調べるベストエフォート動作になります。Windows Server 2012 以前の古い DC が書き込みを受けた場合は、重複を阻止できません[[14]](#ch20-ref-14)。重複が検出されると、DC は書き込みをエラー **`8647`**（`0x21C7`、`ERROR_DS_SPN_VALUE_NOT_UNIQUE_IN_FOREST`）で拒否します（[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）の重複は **`8648`** / `0x21C8`）。あわせて Directory Service ログにイベント **`2974`**（拒否した値と、すでにその値を持つ最大10件のオブジェクトの DN）を記録します。削除済みオブジェクトの復元が一意性違反で拒否されたときは、イベント 2974 は出力されません[[14]](#ch20-ref-14)。

SPN の一意性は、DNS 名の一意性とは別の問題です。DNS で 1つの IP アドレスに解決できる名前でも、AD の中では同じ SPN が 2つのアカウントに登録されていることがあります。また、SPN が 1つのアカウントにしかなくても、そのアカウントの鍵と、実行中のサービスが持っている鍵が一致しなければ、サービスはチケットを復号できず、認証できません。

SPN・アカウント・サービスの鍵が正しく対応している状態と、対応が崩れたときに起きる失敗パターンを[図20-10](#figure-20-service-publication-spn-11)に示します。

<a id="figure-20-service-publication-spn-11" name="figure-20-service-publication-spn-11"></a>

![図20-10 SPN・アカウント・鍵の対応と失敗](../images/20-service-publication-spn-11.png)

**図20-10**　SPN・アカウント・鍵の対応と失敗

[図20-10](#figure-20-service-publication-spn-11)から読み取れるように、Kerberos 認証が成立するのは、KDC が指定された SPN を持つアカウントを一意に特定でき、さらにそのアカウントの鍵と実行中サービスが保持する鍵が一致しているときだけです。該当する SPN がどこにも登録されていない場合、複数のアカウントに重複登録されている場合、あるいはアカウントとサービス側で鍵が食い違っている場合は、いずれも認証に失敗します。1つのアカウントに複数の SPN を登録することはできますが、1つの SPN を複数のアカウントへ登録しないでください。

実機で確かめる：[4.6 setspn を経由しない AD 直接書き込みでも DC が SPN 重複を拒否することを確認する](#ch20-observe-dc-spn-uniqueness-check)、[4.7 親ドメイン DC から setspn -Q（ドメイン検索）と setspn -F -Q（フォレスト検索）を比較する](#ch20-observe-setspn-forest-vs-domain)、[4.8 setspn -F -X によるフォレスト全体の SPN 重複検査を確認する](#ch20-observe-setspn-x-and-crossref)

<a id="ch20-spn-and-tickets-48cc6dd" name="ch20-spn-and-tickets-48cc6dd"></a>

#### 2.3.4 SPN を登録するアカウントと HOST による代用

ホスト型サービスは、特定のコンピューターの上で動くサービスとして識別されます。Local System や Network Service のように、コンピューターの資格情報でネットワークに出るサービスは、コンピューターアカウントの鍵でチケットを受け取るので、SPN もコンピューターアカウントにあれば足ります。一般的なサービスクラスは、コンピューターアカウントの HOST の SPN で代用されるので、個別の SPN が要らないことも多いです[[15]](#ch20-ref-15)。ドメインユーザーやグループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）で実行するサービスは、そのアカウントの鍵でチケットを受け取るため、SPN はそのアカウントに登録する必要があります[[15]](#ch20-ref-15)。gMSA におけるパスワード自動管理と SPN の扱いは[第35章](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)の仕様に従います。ただし、実際に SSPI がどの資格情報を使うかは製品の設定で変わることがあるので、製品の資料で調べてください。

SPN を置く先は、サービスが動いているコンピューターではなく、チケットを復号する鍵を持つアカウントです。KDC はその SPN を持つアカウントの鍵でチケットを暗号化するので、サービスが別のアカウントの鍵で動いていれば、チケットを復号できません。Internet Information Services（IIS）のアプリケーションプール、サービスのホストプロセス、SQL Server などでは、プロセスを実行するユーザーと、ネットワークの認証に使う資格情報が、製品の設定によって別になることがあります。タスクマネージャーに見えるプロセスの所有者だけで判断せず、製品の資料で認証の構成を確かめてください。

SPN を追加する前に、サービスが Windows のどの資格情報でチケットを受け取るかを確かめてください。HOST の SPN による代用に頼る構成では、チケットはコンピューターアカウントの鍵で作られます。専用のユーザーや gMSA に明示的な SPN を持たせる構成では、そのアカウントの鍵で作られます。HOST の SPN による代用が行われるのは、そのサービスクラスの SPN が明示的に登録されていない場合だけです[[4]](#ch20-ref-4)。たとえば、コンピューターアカウントで動く Web サービスのために、誤って `HTTP/<ホスト名>` を別のユーザーアカウントに登録すると、KDC はそのユーザーアカウントの鍵でチケットを作るようになり、コンピューターの鍵で動くサービスはチケットを復号できなくなります。このため、組み込みのサービスクラスの対応と、明示的に登録された SPN を合わせて確認してください。

HOST による代用が行われる場合と、別のサービスアカウントへ明示的に SPN を登録した場合の違いを[図20-11](#figure-20-service-publication-spn-12)で比べます。

<a id="figure-20-service-publication-spn-12" name="figure-20-service-publication-spn-12"></a>

![図20-11 HOST による代用と明示的な SPN](../images/20-service-publication-spn-12.png)

**図20-11**　HOST による代用と明示的な SPN

[図20-11](#figure-20-service-publication-spn-12)のとおり、`cifs/srv01` のように `sPNMappings` に含まれるサービスクラスが個別に登録されていない場合は、`HOST` へ読み替えられて対象サーバー（図の例は `srv01`）のコンピューターアカウントの鍵でチケットが発行されます。一方、`HTTP/srv01` を別のサービスアカウント `svc-web` に明示登録すると、`HOST` による代用は行われず `svc-web` の鍵でチケットが作られるため、コンピューターアカウントの鍵で動作しているサービスでは復号できません。なお、`ldap` は `sPNMappings` の対象外なので `HOST` では代用されません。

実機で確かめる：[4.10 sPNMappings による HOST 代用範囲とイベント 4769 のサービス名を確認する](#ch20-observe-host-spnmappings)

<a id="ch20-spn-and-tickets-c4175f3" name="ch20-spn-and-tickets-c4175f3"></a>

#### 2.3.5 複製可能サービスの SPN の付け方

複製可能サービスでは、複数のサービスインスタンスが、同じ論理的なサービス名で接続を受け付けることがあります。ロードバランサーの仮想 IP や DNS の別名が 1つでも、背後の各ノードが別々のアカウントの鍵で動いていれば、1つの SPN で発行されたチケットを復号できるのは、その SPN を持つアカウントの鍵を持つノードだけです。各ノードのアカウントに同じ SPN をそれぞれ登録しても解決にはならず、SPN の重複になって、KDC がチケットを発行できなくなります（[2.3.3節](#ch20-spn-and-tickets-e0677eb)）。

複数の SPN を1つのサービスアカウントへ集約し、複数ノードが共通の鍵で処理する構成があります（[図20-12](#figure-20-service-publication-spn-02)）。

<a id="figure-20-service-publication-spn-02" name="figure-20-service-publication-spn-02"></a>

![図20-12 複数の SPN と1つの所有者](../images/20-service-publication-spn-02.png)

**図20-12**　複数の SPN と1つの所有者

[図20-12](#figure-20-service-publication-spn-02)に示した構成では、`HTTP/app.example.com` と `HTTP/alias.example.com` といった複数の SPN を 1つのサービスアカウント（所有者）へ登録し、背後の複数ノードがそのアカウントの鍵を共有してチケットを復号します。複数ノードで同一の資格情報を共有するか別の認証設計にするかは、対象製品がサポートする構成に従います。なお、共有アカウントを使う構成では、その資格情報を持つノードが増えるほど、1台が侵害されたときの影響範囲が広がります。

[図20-12](#figure-20-service-publication-spn-02)で所有者が 1つなのは、1つの SPN の文字列の所有先が 1つのアカウントであることを表しています。1つのアカウントに複数の SPN を登録できることと、1つの SPN を複数のアカウントに登録できないことは逆向きの規則なので、設計図や作業記録でも区別して書いてください。

複製可能サービスで使える方式の 1つ目は、ホストごとに別の SPN を使い、各ノードを別のインスタンスとして認証する方式です。SPN のホストの部分にノードのホスト名を入れ、servicename の部分で、どのデータ集合を提供するかを表します。たとえば説明用に `AppDirectory/node1.example.com/<データ識別>` と `AppDirectory/node2.example.com/<データ識別>` を使えば、2つのノードが同じ業務データを提供していても SPN の文字列は異なります。そのため、それぞれの SPN を、それぞれのノードの実行アカウントに登録できます。

2つ目は、ロードバランサーの 1つの名前（クライアントが指定する名前）に対応する 1つの SPN を、共通のアカウントに持たせる方式です。この方式では、複数のノードがそのアカウントに対応する鍵でチケットを処理するので、製品がその構成をサポートしている必要があります。共通のアカウントが要るのは、この方式のように 1つの SPN を複数のノードで受けるときだけです。ノードごとに別の SPN を使う方式では、各ノードが自分のアカウントの鍵で処理します。

複製可能サービスにおける 3つの SPN の付け方の成否を[図20-13](#figure-20-service-publication-spn-13)で比較します。

<a id="figure-20-service-publication-spn-13" name="figure-20-service-publication-spn-13"></a>

![図20-13 複製可能サービスの SPN の付け方](../images/20-service-publication-spn-13.png)

**図20-13**　複製可能サービスの SPN の付け方

[図20-13](#figure-20-service-publication-spn-13)の 3つの設計のうち、ノードごとに異なる SPN を各ノードのアカウントへ登録する設計は文字列が重複しないため成立し、1つの SPN を共通のサービスアカウントに集約する設計も製品が共通資格情報をサポートしていれば成立します。これに対し、同じ SPN を各ノードの別々のアカウントへ登録する設計は SPN の重複を招くため、KDC がチケットを発行できず成立しません。

同じデータを提供すること、同じ名前（同じ SPN）でクライアントを受け付けること、同じ鍵を使うことは、互いに独立した 3つの条件です。同じデータを複製しているだけなら、同じ SPN を 2つのアカウントに登録する必要はありません。クライアントが選んだレプリカのホストごとに SPN を組み立てる設計なら、ホスト、ポート、データの識別を、サービスの仕様に従って組み合わせます。

サービスを複数のサイトのノードに分散する場合、SCP が公開する接続先ノードの単位と、SPN が表す論理サービスの認証単位は一致するとは限りません。ノードが独立したインスタンスなら、ノードごとに別の SPN を使います。同じ論理サービスとして 1つの名前で受けるなら、共通の資格情報などの認証の設計が必要になります。同じ SPN を複数のアカウントに重複して登録しても負荷分散にはならず、認証が失敗するだけです。

<a id="ch20-screen-verify-17-06-section" name="ch20-screen-verify-17-06-section"></a>

#### 2.3.6 HOST で代用されるサービスクラス（sPNMappings）の表示

構成 NC の `CN=Directory Service,CN=Windows NT,CN=Services` にある `sPNMappings` 属性は、コンピューターアカウントの `HOST` SPN で代用されるサービスクラスの一覧を保持しています。一覧を取得するコマンドは次のとおりです。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
$m = (Get-ADObject "CN=Directory Service,CN=Windows NT,CN=Services,$cfg" -Properties sPNMappings).sPNMappings
$m -replace '^host=', '' -split ',' | Sort-Object | Format-Wide -AutoSize
'cifs', 'http', 'www', 'ldap' | ForEach-Object { '{0,-5} {1}' -f $_, (($m -replace '^host=', '' -split ',') -contains $_) }
```

<a id="ch20-screen-verify-17-06" name="ch20-screen-verify-17-06"></a>

![画面20-4 HOST で代用されるサービスクラスの一覧（sPNMappings）](../images/captures/VERIFY-20-06.png)

**画面20-4**　HOST で代用されるサービスクラスの一覧（sPNMappings）

構成 NC の `CN=Directory Service,CN=Windows NT,CN=Services` にある `sPNMappings` 属性を読み、先頭の `host=` を除いて並べた結果が[画面20-4](#ch20-screen-verify-17-06)です。値は `host=alerter,appmgmt,cisvc,…` の形式の文字列で、コンピューターの `HOST` SPN がこれらの一覧に含まれるサービスクラスの代わりになることを表しています。末尾 4行の確認では、`cifs`、`http`、`www` が `True`、`ldap` が `False` となっています。一覧にあるサービスクラスは、個別の SPN がどのアカウントにも明示登録されていなければ、コンピューターアカウントの `HOST` SPN で代用されます[[4]](#ch20-ref-4)。一方、一覧にない `ldap` は `HOST` で代用されないため、DC は[画面20-1b](#ch20-screen-verify-17-01-a2)のように `ldap/…` の SPN を明示的に保持します。

<a id="ch20-observe-client-klist-spn-tickets" name="ch20-observe-client-klist-spn-tickets"></a>

#### 2.3.7 クライアント端末の SPN 別キャッシュサービスチケットの表示

クライアント端末は利用したサービスごとに別々の SPN に対するサービスチケットを取得してキャッシュします。`klist` でキャッシュされた `Server`（SPN）・暗号化の種類・有効期限を表示するコマンドは次のとおりです。

```powershell
klist | Select-String -Pattern 'Server:|KerbTicket|Start Time|End Time' | Select-Object -First 18
```

<a id="ch20-screen-verify-17-21" name="ch20-screen-verify-17-21"></a>

![画面20-5 クライアント端末の klist 出力（サービスチケットの Server SPN・暗号化の種類・有効期限）](../images/captures/VERIFY-20-21.png)

**画面20-5**　クライアント端末の klist 出力（サービスチケットの Server SPN・暗号化の種類・有効期限）

[画面20-5](#ch20-screen-verify-17-21)では、先頭のチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）（`krbtgt/...`）に続き、Server Message Block（SMB）アクセスで取得された `cifs/...` と LDAP アクセスで取得された `ldap/...` のサービスチケットが SPN ごとに別々のエントリとしてキャッシュされており、いずれも `KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96` となっています。同じ接続先ホスト（`DC01`）でも、プロトコルが異なれば、`cifs/` と `ldap/` の別々の SPN でチケットが取得されることが分かります。チケットは `End Time` までの有効期間中キャッシュされて再利用されるため、サービスのアカウントを切り替えた直後は古いチケットが残ります（[図20-14](#figure-20-service-publication-spn-14)）。

<a id="ch20-observe-client-spn-list" name="ch20-observe-client-spn-list"></a>

#### 2.3.8 クライアントコンピューターアカウントの SPN 一覧の表示

ドメイン参加済みのクライアントコンピューターアカウントには、`HOST`、`RestrictedKrbHost`、`TERMSRV` の短い名前と FQDN 形式の計 6個の SPN が既定で登録されています。`setspn -L` で一覧を表示するコマンドは次のとおりです。

```powershell
setspn -L client01
```

<a id="ch20-screen-verify-17-19" name="ch20-screen-verify-17-19"></a>

![画面20-6 クライアント端末の setspn -L 出力（HOST・RestrictedKrbHost・TERMSRV）](../images/captures/VERIFY-20-19.png)

**画面20-6**　クライアント端末の setspn -L 出力（HOST・RestrictedKrbHost・TERMSRV）

[画面20-6](#ch20-screen-verify-17-19)では、ドメイン参加済みのクライアントコンピューターに対して、`HOST`、`RestrictedKrbHost`、`TERMSRV` の短い名前と FQDN の計 6個の SPN が登録されています。DC（[画面20-1b](#ch20-screen-verify-17-01-a2)）のような `ldap/` や `GC/` はなく、クライアント OS に対するリモートデスクトップ接続（`TERMSRV`）やコンピューター宛ての汎用サービス（`HOST`）に必要な最小限の SPN だけがコンピューターアカウントに入っています。

実機で確かめる：[4.5 FQDN と IP アドレス接続による Kerberos サービスチケットの違いを確認する](#ch20-observe-spn-and-tickets)

さらに詳しく：[3.1.1 SPN を持つアカウントと書き込み権限の危険](#ch20-publication-security-d1f879c)、[3.3 設定値・既定値・上限の一覧](#ch20-reference-values)

<a id="ch20-dns-aliases" name="ch20-dns-aliases"></a>

### 2.4 DNS 名・別名と SPN

クライアントが SPN を組み立てるときに使う名前は、多くの場合 DNS から来ます。そのため、DNS に別名を足したり、ロードバランサーを前に置いたりすると、要求される SPN や、認証の相手が変わることがあります。

<a id="ch20-dns-aliases-0b14ab5" name="ch20-dns-aliases-0b14ab5"></a>

#### 2.4.1 別名を追加するときに必要なもの

例として、架空の Web サービスを `app.ad.example.com` に加えて `portal.example.com` でも使えるようにする場合を考えます。この変更が成り立つには、次の 4つがすべて必要です。

- DNS が両方の名前を同じ接続先へ解決する。
- TLS の証明書が両方の名前を含む。
- クライアントが要求する HTTP の SPN が、サービスの鍵を持つアカウントにある。
- Web アプリケーションの認可とリダイレクトが、新しい名前で正しく動く。

これらは別々の場所で設定するので、どれか 1つが欠けても失敗します。

クライアントが SPN を別名のまま組み立てるか、DNS で CNAME をたどった先の実際のホスト名で組み立てるかは、クライアントの実装によって違います。SPN の組み立てに使う情報は多くの場合 DNS から得られますが、ブラウザー以外の独自のクライアントは別の情報源を使うこともあります[[15]](#ch20-ref-15)。そのため、CNAME があるから SPN も必ず CNAME の先の名前になる、とはいえません。ブラウザー、HTTP のライブラリー、サービスの設定、プロキシを通る経路ごとに、実際に要求された SPN を `klist` やネットワークの記録で確かめる必要があります。

実機で確かめる：[4.11 DNS の CNAME 別名解決と正規ホスト名に対応する SPN を確認する](#ch20-observe-cname-spn-target)

<a id="ch20-dns-aliases-0c76b0e" name="ch20-dns-aliases-0c76b0e"></a>

#### 2.4.2 名前解決と認証の信頼は別の経路

SCP が SRV レコードの名前を指している場合、クライアントは SRV レコードから接続先を選び、そのホスト名をアドレスに解決します。この段階で失敗するなら、DNS のゾーン、委任、転送の問題です。一方、Kerberos のサービスチケットの宛先は SPN であり、チケットを作る鍵は、KDC がその SPN から見つけたアカウントの鍵です。DNS が返した IP アドレスから鍵が決まるわけではありません。

クロスドメインやクロスフォレストの利用では、クライアントの KDC から対象のサービスのドメインへ、チケットの紹介と信頼の経路がたどれる必要があります（[第29章](29-trusts.md#ch29-kerberos-referrals)、[第31章](31-kerberos.md#ch31-realm-referrals)）。SCP を読めるディレクトリの権限と、対象のサービスのアカウントへ至る認証の信頼は別のものです。そのため、公開情報は見えるのにチケットが得られない場合に、SCP が壊れたと決めつけることはできません。

<a id="ch20-dns-aliases-6841e20" name="ch20-dns-aliases-6841e20"></a>

#### 2.4.3 TLS の終端とポート

TLS をロードバランサーで終端する構成では、クライアントが TLS で確かめる相手（ロードバランサー）と、Kerberos のチケットを処理する後段のサービスが同じとは限りません。前段が利用者を認証してから後段へアクセスするなら、後段への認証や委任は別に設計する必要があります。前段の証明書が正しいことは、後段へ利用者の資格情報を委任することの安全性を保証しません。

ポートの疎通を調べるときは、公開情報の LDAP、DNS、Kerberos、実際のサービスを別々の接続として記録してください。LDAP の検索に使う 389／636 や GC の 3268／3269、DNS の 53、Kerberos の 88 に接続できても、サービス本体の独自のポートがファイアウォールで遮断されていれば業務の接続は失敗し、逆にサービス本体に接続できても SPN と鍵の対応が崩れていれば認証の段階で失敗します。

<a id="ch20-observe-ldap-srv-record-resolution" name="ch20-observe-ldap-srv-record-resolution"></a>

#### 2.4.4 _ldap._tcp の SRV レコード解決結果の表示

DNS の `_ldap._tcp.<ドメイン名>` の SRV レコードは、待ち受け先 DC の FQDN（`NameTarget`）、ポート番号（`Port`）、優先度（`Priority`）という所在情報だけを返し、認証に使う SPN とは別の経路で扱われます（[2.1.1節](#ch20-discovery-and-identity-69ba410)）。クライアント端末から SRV レコードを照会するコマンドは次のとおりです。

```powershell
Resolve-DnsName -Name '_ldap._tcp.ad.example.com' -Type SRV |
    Where-Object { $_.QueryType -eq 'SRV' } |
    Select-Object Name, NameTarget, Port, Priority |
    Format-Table -AutoSize
```

<a id="ch20-screen-verify-17-23" name="ch20-screen-verify-17-23"></a>

![画面20-7 Resolve-DnsName による_ldap._tcp ドメイン SRV レコード一覧](../images/captures/VERIFY-20-23.png)

**画面20-7**　Resolve-DnsName による_ldap._tcp ドメイン SRV レコード一覧

[画面20-7](#ch20-screen-verify-17-23)では、`_ldap._tcp.<ドメイン名>` の照会に対して各 DC の FQDN（`NameTarget`）、ポート `389`（`Port`）、優先度 `0`（`Priority`）が返っています（下部の空欄行は DNS 応答の Additional セクションに含まれる各ホストの A レコード分です）。SRV レコードが教えるのは「どのホストの何番ポートで待ち受けているか」という所在情報だけであり、接続後の Kerberos 認証ではその `NameTarget` に対応する `ldap/<FQDN>` の SPN が対象 DC のコンピューターアカウントに登録されている必要があります。

さらに詳しく：[3.1.2 LDAP の保護、TLS、委任との関係](#ch20-publication-security-626e112)、[第31章 2.12節](31-kerberos.md#ch31-delegation-basics)

<a id="ch20-spn-registration" name="ch20-spn-registration"></a>

### 2.5 SPN の登録と管理

SPN は、だれかが正しいアカウントに書き込まなければ存在しません。登録する主体と道具、必要な権限、アカウントを変えるときの手順は互いに関係しており、どれか 1つを誤ると、[2.3節](#ch20-spn-and-tickets)で見た SPN とアカウントの鍵の対応が崩れます。

<a id="ch20-spn-registration-c909255" name="ch20-spn-registration-c909255"></a>

#### 2.5.1 登録する主体と setspn

SPN を登録するのは、サービスのインストーラー、管理者、または権限を持つサービス自身です。登録する側は必要な SPN を組み立て、サービスがサインインに使うアカウントの `servicePrincipalName` に追加します。サービスのサインインアカウントを変えた場合は、SPN を新しいアカウントに登録し直す必要があります[[2]](#ch20-ref-2)。

`setspn -S` は、同じ SPN がほかにないことを確かめてから追加するので、`-A` ではなく `-S` を使います[[4]](#ch20-ref-4)。確かめる範囲は、`-F`（フォレスト）や `-T`（指定したドメイン）で変えられます[[4]](#ch20-ref-4)。ただし、`-S` の確認は、指定した範囲で、実行した時点の登録を調べるものです。その後にほかの管理者が同じ SPN を登録した場合や、まだ複製されていない変更までは、対象にならない可能性があります。変更の前後で、SPN の所有者、確認した範囲、複製の状態を確認してください。なお、Windows Server 2012 R2 以降の DC は、重複する SPN を作る書き込み（削除したオブジェクトの復元や名前の変更で重複になる場合を含む）を、DC 自身でも拒否します[[14]](#ch20-ref-14)。

実機で確かめる：[4.7 親ドメイン DC から setspn -Q（ドメイン検索）と setspn -F -Q（フォレスト検索）を比較する](#ch20-observe-setspn-forest-vs-domain)、[4.12.1 setspn による読み取りの診断](#ch20-spn-diagnosis-b61c693)

<a id="ch20-spn-registration-c3ef495" name="ch20-spn-registration-c3ef495"></a>

#### 2.5.2 登録の権限

「Validated write to service principal name」（SPN の検証付き書き込み）は、`servicePrincipalName` 属性への一般的な書き込み権限とは別の権限です。検証付き書き込みで書けるのは、そのコンピューターの DNS ホスト名に合った SPN だけで[[9]](#ch20-ref-9)、任意の SPN を登録できるわけではありません。一般的な書き込み権限があれば、ほかのサービスの名前の SPN も書けるので、本来のサービスとは別のアカウントにチケットを発行させる余地が生じます。SPN を登録させるためにサービスアカウントへ Domain Admins を与えるのは、必要な権限を大きく超えるので、製品が必要とする限定された権限を設計してください。

SPN の登録は `servicePrincipalName` 属性への書き込みなので、登録する主体がその権限を持っている必要があります。サービス自身に検証付き書き込みで登録させる場合は、登録する SPN がそのコンピューターの DNS ホスト名に合っていなければなりません[[9]](#ch20-ref-9)。インストーラーが管理者の権限で一度だけ登録する方式と、動いているサービスが起動のたびに登録する方式では、必要な権限も、登録に失敗したときの影響も違います。

起動時の登録が拒否されても、サービスそのものは動き続け、Kerberos の認証だけが失敗することがあります。逆に、起動の前に登録が終わっていることを前提にする製品では、サービスが起動しなくなります。どちらの場合も、サービスのログと SPN の属性の実際の状態を見て、原因が ACL か、重複か、DC への接続かを切り分けてください。エラーを確かめずに Domain Admins の権限を付けると、原因が重複や接続の問題なら直らないうえに、サービスに過大な権限が残ります。

<a id="ch20-spn-registration-4fa9bb5" name="ch20-spn-registration-4fa9bb5"></a>

#### 2.5.3 API による登録

プログラムから SPN を登録するときは、`DsGetSpn` などの関数で SPN の文字列を組み立て、`DsWriteAccountSpn` などの関数で、アカウントの属性への SPN の追加、削除、置換を要求します[[7]](#ch20-ref-7)。置換の操作を使うと、そのアカウントがほかのサービスのために持っている SPN まで失われるおそれがあります。そのため、1つのサービスの登録を更新するときに、一覧全体を無条件に上書きしてはいけません。また、API を使えば権限の検査や一意性の確認を回避できる、というわけではありません[[7]](#ch20-ref-7)。

SPN は `DsWriteAccountSpn` だけでなく、`setspn`、PowerShell（`Set-ADUser`・`Set-ADComputer`・`Set-ADServiceAccount`）、LDAP の Modify 操作でも変更できます。どの手段から書き込んでも、実際のセキュリティ境界になるのは DC 側が評価する属性への書き込み権限、検証付き書き込み（Validated-SPN）のホスト名制約、およびフォレスト全体の一意性検査（エラー `8647` とイベント `2974`）です[[9]](#ch20-ref-9)[[14]](#ch20-ref-14)。クライアント側のツールや API の制限に頼らず、サーバー側の ACL と検証で統制してください。

実機で確かめる：[4.6 setspn を経由しない AD 直接書き込みでも DC が SPN 重複を拒否することを確認する](#ch20-observe-dc-spn-uniqueness-check)

<a id="ch20-spn-registration-47d64f4" name="ch20-spn-registration-47d64f4"></a>

#### 2.5.4 アカウントの変更と鍵

SPN を追加しても、サービスが読み込んでいる資格情報、接続プール、クライアントのチケットのキャッシュ、別名の構成、DNS の応答は、同時には変わりません。たとえばクライアントは、有効期間が残っている間は、前に取得したチケットを使い続けます。そのため、アカウントの変更は、秘密の配布、サービスの再起動の要否、チケットの有効期間、複製の遅れを含めて計画する必要があります。移行の間に同じ SPN を新旧 2つのアカウントに置いて無停止で切り替えようとすると、SPN の重複になり、かえって認証が失敗します（[2.3.3節](#ch20-spn-and-tickets-e0677eb)）。

サービスのアカウントを A から B へ切り替えるときは、SPN の所有者とサービスが使う鍵がそろうまでの時間を設計する必要があります。A の鍵で発行された既存のチケット、B の鍵で動き始めたサービス、DC 間の属性の複製、クライアントのチケットの再取得は、同時には変わりません。たとえば、SPN を B に移した後も、クライアントが A の鍵で作られたチケットをキャッシュから提示すれば、B の鍵で動くサービスは復号できません。無停止で切り替える必要があるなら、製品がサポートする移行や鍵の更新の方法を使い、同じ SPN を A と B の両方に置く独自の方法は、重複になるため使わないでください。

サービスアカウントを A から B へ切り替えた前後で、SPN の所有者・サービスの鍵・クライアントのチケットはずれます（[図20-14](#figure-20-service-publication-spn-14)）。

<a id="figure-20-service-publication-spn-14" name="figure-20-service-publication-spn-14"></a>

![図20-14 アカウントの切替で同時には変わらないもの](../images/20-service-publication-spn-14.png)

**図20-14**　アカウントの切替で同時には変わらないもの

[図20-14](#figure-20-service-publication-spn-14)のように、サービスアカウントを A から B へ切り替えた直後は、SPN の所有者とサービス側の鍵が B へ移っても、クライアントの手元には A の鍵で暗号化されたチケットが残ります。そのため、B の鍵で動作するサービスは既存のチケットを復号できず、クライアントが B 向けのチケットを取り直して初めて、認証が再び成功します。また、DC 間の属性複製が完了するまでは、問い合わせ先の DC によって参照される SPN の所有者が食い違うことがあります。

サービスアカウントのパスワードを変えると、そのアカウントの鍵も変わるため、サービス側の資格情報も合わせて更新する必要があります。Kerberos 認証を成立させるには、SPN の文字列だけでなく、KDC が使う鍵とサービスが持つ鍵が一致していなければなりません。`setspn -L` の出力は登録文字列の一覧であり、鍵の一致まで確かめるには実際の認証結果やサービスのログと照合します。

<a id="ch20-spn-registration-c5784d5" name="ch20-spn-registration-c5784d5"></a>

#### 2.5.5 公開情報と SPN のライフサイクル

インストールした時点では正しくても、ホストの移設、サービス名の変更、アカウントの変更、廃止のたびに、公開情報と SPN の間に食い違いが生じ得ます。公開オブジェクトと SPN は別のオブジェクトの別の属性にあり、一方を変えてももう一方は自動では変わらないので、両方の変更を 1つの作業として扱う必要があります。構成変更の種類ごとに、公開情報と SPN の側で見直す点は次のとおりです。

|変更|公開情報側|SPN 側|
|---|---|---|
|ホスト移設|接続先と公開場所を更新|クライアントが要求する SPN と所有先を検証|
|DNS 別名追加|新接続名を公開するか判断|その別名で要求される SPN を確認|
|実行アカウント変更|必要に応じて管理主体を更新|旧所有先から新所有先へ一意に移す|
|ノード追加|候補選択・ヘルス情報の設計|共通資格情報か独立インスタンスか確認|
|サービス廃止|残存 SCP などを整理|不要 SPN を権限・影響を確認して削除|

公開オブジェクトの更新は[ディレクトリの複製](../GLOSSARY.md#term-ad-replication)によって各 DC へ広がるため、更新の直後はまだ古い接続先を返す DC から読むクライアントが残ります。クライアント側で LDAP の検索結果や DNS の応答をキャッシュしていれば、古い情報が参照される期間はさらに長引きます。そのため、サービスの移行と同時に古い接続先を止めてしまうと、複製が正常であっても一時的な接続失敗が避けられません。製品がサポートする切り替え手順に従い、古い接続先を残しておく移行期間をあらかじめ決めておくことが必要です。

サービス公開と SPN の変更は、対象のサービス、実行アカウント、公開オブジェクトの DN、SPN、変更の権限、複製の確認、クライアントの試験を1組として記録します。SPN の文字列だけの一覧では、いまどのプロセスがその鍵を使っているか、どの公開名がその SPN を要求するかを説明できないからです。

公開情報、SPN、サービスの資格情報は、それぞれ別の担当者が更新することがあります。インストーラー、ドメインの管理者、アプリケーションの管理者が別々の作業として実施するなら、作業の間の依存関係と、だれが最後に確かめるかを明示してください。一方の作業が終わったことを全体の完了とみなさず、クライアントが指定する同じ名前で、発見、チケットの取得、サービスでの受け付けまでを通して確かめてください。

残っている SCP や SPN を整理するときは、作成日が古いという理由だけで削除しないでください。動的に更新されない静的な公開情報でも、現役で使われていることがあります。利用のログ、接続先、アカウント、製品の登録方法、担当者への確認を根拠にしてください。逆に、サービスが止まっているからといって、将来も使わないとは限りません。災害対策や待機ノードの役割を持っていないかを調べてください。

<a id="ch20-spn-diagnosis-6a4691e" name="ch20-spn-diagnosis-6a4691e"></a>

#### 2.5.6 受け入れ試験で確かめる段階

受け入れの試験では、サービスの正式な名前、別名、短い名前、各拠点、ロードバランサーを通る経路、IPv4 と IPv6、利用者とサービスアカウントの組合せを、それぞれ別の試験として行ってください。名前や経路によって、要求される SPN や使われる認証方式が変わるからです（[2.3.2節](#ch20-spn-and-tickets-9820f8a)、[2.4.1節](#ch20-dns-aliases-0b14ab5)）。ログインの画面が開いたことだけで Kerberos が使われたと判断せず、使われた認証パッケージと、要求された SPN を確かめてください。

チケットを取得できても、ユーザーが業務の権限を持っていなければ、サービスはアクセスを拒否します。この拒否は認可の結果で、SPN の不具合が原因ではありません。NTLM で業務のアクセスが成功した場合は、認証方式が Kerberos ではないので、委任や相互認証を必要とする構成の受け入れ試験には合格していません。試験の合否は、期待する認証、認可、保護がそれぞれ成り立ったかで判断します。公開情報が書き換えられた場合の耐性についても、SCP の接続先が想定外のサービスを指したときに、期待した SPN との相互認証や TLS の名前の検証に失敗して安全に止まるかを確かめてください。ディレクトリの公開情報を読めたことは、相手が正当であることの証明にはならないからです。

最終的な確認では、次の段階を順にたどります。

- クライアントが指定する名前で、サービスを発見できる。
- DNS で、正しい接続先へ進める。
- 期待した SPN で、Kerberos の認証が行われる。
- サービスが、正しい鍵でチケットを受け付ける。
- 利用者が、業務の権限で必要な操作だけをできる。

公開、認証、認可を 1つに混ぜずに確かめておけば、Windows Server 2025 で保護が強化された後に問題が起きても、どの層で失敗しているかを特定できます。

<a id="ch20-observe-spn-registration" name="ch20-observe-spn-registration"></a>

<a id="ch20-screen-verify-17-03-c-section" name="ch20-screen-verify-17-03-c-section"></a>

#### 2.5.7 メンバーサーバーの SELF に与えられた検証付き書き込み権限の表示

コンピューターオブジェクトの既定セキュリティ記述子では、`NT AUTHORITY\SELF` に対して無制限の書き込み権限ではなく `Validated-SPN` と `Validated-DNS-Host-Name` の検証付き書き込み権限が与えられています[[9]](#ch20-ref-9)[[10]](#ch20-ref-10)。`NT AUTHORITY\SELF` の非継承[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）を取り出すコマンドは次のとおりです。

```powershell
Import-Module ActiveDirectory
$dn = (Get-ADComputer srv01).DistinguishedName
$map = @{
    '00000000-0000-0000-0000-000000000000' = 'All'
    '77b5b886-944a-11d1-aebd-0000f80367c1' = 'Personal-Information'
    'f3a64788-5306-11d1-a9c5-0000f80367c1' = 'Validated-SPN'
    '72e39547-7b18-11d1-adef-00c04fd8d5cd' = 'Validated-DNS-Host-Name'
}
(Get-Acl "AD:\$dn").Access |
    Where-Object { $_.IdentityReference -eq 'NT AUTHORITY\SELF' -and -not $_.IsInherited } |
    Select-Object AccessControlType, ActiveDirectoryRights, @{ n = 'Object'; e = { $g = $_.ObjectType.ToString(); if ($map[$g]) { $map[$g] } else { $g } } } |
    Format-Table -AutoSize
```

<a id="ch20-screen-verify-17-03-c" name="ch20-screen-verify-17-03-c"></a>

![画面20-8 メンバーサーバーの SELF に与えられた ACE（Validated-SPN を含む）](../images/captures/VERIFY-20-03-c.png)

**画面20-8**　メンバーサーバーの SELF に与えられた ACE（Validated-SPN を含む）

コンピューターオブジェクト `SRV01` の ACL から `NT AUTHORITY\SELF` の非継承 ACE を表示した結果が[画面20-8](#ch20-screen-verify-17-03-c)です。`SELF` はそのコンピューターアカウント自身として認証した主体を表します。出力の 4行はすべて `Allow` で、権限は `CreateChild, DeleteChild`、`ReadProperty, WriteProperty`（`Personal-Information` プロパティセット）、`Self`（`Validated-SPN`）、`Self`（`Validated-DNS-Host-Name`）です。これはコンピュータークラスの既定セキュリティ記述子が `SELF` に与える権限と一致します[[9]](#ch20-ref-9)[[10]](#ch20-ref-10)。`servicePrincipalName` 属性への無制限な `WriteProperty` ではなく、`Self`（検証付き書き込み）の `Validated-SPN` が付与されているため、コンピューター自身が登録できる SPN は自分の `dNSHostName` に整合する値だけに制限されます[[9]](#ch20-ref-9)。

<a id="ch20-observe-validated-spn-acl" name="ch20-observe-validated-spn-acl"></a>

#### 2.5.8 Validated-SPN の権限名・GUID とコンピューター ACL の表示

構成 NC の `CN=Extended-Rights` には、検証付き書き込みの `rightsGuid` と `validAccesses`（`8` = `ADS_RIGHT_DS_SELF`）が定義されています（[3.3節](#ch20-reference-values)）。`CN=Extended-Rights` の定義とメンバーサーバーの `dsacls` 出力を並べて取得するコマンドは次のとおりです。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
Get-ADObject -SearchBase "CN=Extended-Rights,$cfg" `
    -LDAPFilter '(|(displayName=Validated write to service principal name)(displayName=Validated write to DNS host name))' `
    -Properties displayName, rightsGuid, validAccesses |
    Format-Table displayName, rightsGuid, validAccesses -AutoSize
dsacls (Get-ADComputer srv01).DistinguishedName |
    Select-String 'SELF|Validated write|servicePrincipalName|Domain Admins|Account Operators' |
    Select-Object -First 18
```

<a id="ch20-screen-verify-17-07" name="ch20-screen-verify-17-07"></a>

![画面20-9 Validated-SPN の GUID 定義とコンピューターオブジェクトの dsacls 出力](../images/captures/VERIFY-20-07.png)

**画面20-9**　Validated-SPN の GUID 定義とコンピューターオブジェクトの dsacls 出力

[画面20-9](#ch20-screen-verify-17-07)では、`Validated write to service principal name`（`f3a64788-...`）と `Validated write to DNS host name`（`72e39547-...`）がいずれも `validAccesses: 8`（検証付き書き込みビット `ADS_RIGHT_DS_SELF`）として定義されています。続く `dsacls` の抜粋出力では、`Domain Admins` と `Account Operators` が `FULL CONTROL` を持ちます。コンピューターアカウント自身を表す `NT AUTHORITY\SELF` には、SPN に関しては検証付き書き込み（`WRITE SELF`）だけが与えられており、任意の文字列を書き込める一般的な属性書き込み権限とは区別されています[[9]](#ch20-ref-9)[[10]](#ch20-ref-10)。なお、画面に `SYSTEM` の `WRITE SELF` 行が見えているのは、`Validated write` を含む行が `Select-String` で抜粋されたためです。

実機で確かめる：[4.12 SPN の登録先と失敗した段階を確認する](#ch20-spn-diagnosis)

さらに詳しく：[3.1.1 SPN を持つアカウントと書き込み権限の危険](#ch20-publication-security-d1f879c)、[3.2 バージョンによる違い](#ch20-version-differences)

<a id="ch20-observations" name="ch20-observations"></a>

### 2.6 状態の確認に使う値とコマンド

サービス公開と SPN の調査では、SCP の公開情報、クライアントが取得したサービスチケット、`sPNMappings`、フォレスト全体での SPN 所有先は、それぞれ別の場所にあるので、1つずつ確認してください。

| 値・状態 | 何を示すか | 確認する方法 | 説明と実例 |
| --- | --- | --- | --- |
| SCP の DN と接続情報 | 公開オブジェクトの配置先とクライアントに案内する接続先の候補 | `Get-ADObject -LDAPFilter '(objectClass=serviceConnectionPoint)'`、[画面20-11](#ch20-screen-verify-17-02) | [2.2.1節](#ch20-service-connection-points-d9b48a5)、[4.2.1節](#ch20-screen-verify-17-02-section) |
| コンピューターの `dNSHostName` と `servicePrincipalName` | ホストの DNS 名と、アカウントに登録された多値 SPN の一覧 | `Get-ADComputer -Properties dNSHostName,servicePrincipalName`、`setspn -L` | [2.1.3節](#ch20-observe-discovery-and-identity)、[2.3.8節](#ch20-observe-client-spn-list) |
| クライアントのサービスチケット | キャッシュされたチケットの宛先 SPN、暗号化の種類、有効期限 | `klist`、[画面20-14a](#ch20-screen-verify-17-04-a) | [2.3.2節](#ch20-spn-and-tickets-9820f8a)、[2.3.7節](#ch20-observe-client-klist-spn-tickets)、[4.5.1節](#ch20-screen-verify-17-04-a-section) |
| `sPNMappings` | コンピューターアカウントの `HOST` SPN で代用されるサービスクラス | `Get-ADObject "CN=Directory Service,..." -Properties sPNMappings`、[画面20-4](#ch20-screen-verify-17-06) | [2.3.4節](#ch20-spn-and-tickets-48cc6dd)、[2.3.6節](#ch20-screen-verify-17-06-section)、[4.10節](#ch20-observe-host-spnmappings) |
| SPN の所有先と重複の有無 | フォレスト全体での SPN 登録先アカウントと重複グループ | `setspn -F -Q <SPN>`、`setspn -F -X` | [2.3.3節](#ch20-spn-and-tickets-e0677eb)、[4.7節](#ch20-observe-setspn-forest-vs-domain)、[4.8節](#ch20-observe-setspn-x-and-crossref)、[4.12.1節](#ch20-spn-diagnosis-b61c693) |
| `Validated-SPN` の権限 | コンピューターアカウント自身（`SELF`）に付与された検証付き書き込み ACE | `Get-Acl "AD:\$dn"`、`dsacls` | [2.5.2節](#ch20-spn-registration-c3ef495)、[2.5.7節](#ch20-observe-spn-registration)、[2.5.8節](#ch20-observe-validated-spn-acl) |
| SPN を持つユーザーと委任属性 | Kerberoasting 対象となるユーザーアカウントと委任設定の分離 | `Get-ADUser -LDAPFilter '(servicePrincipalName=*)'` | [3.1.1節](#ch20-publication-security-d1f879c)、[3.1.3節](#ch20-observe-spn-inventory) |

<a id="ch20-details" name="ch20-details"></a>

## 3. 詳細：サービス公開と SPN のセキュリティと仕様

<a id="ch20-publication-security" name="ch20-publication-security"></a>

### 3.1 セキュリティ

前提：[2.2 サービス接続ポイント（SCP）](#ch20-service-connection-points)、[2.3 SPN の形式と Kerberos での使われ方](#ch20-spn-and-tickets)、[2.5 SPN の登録と管理](#ch20-spn-registration)

SPN と SCP は、多くの利用者が読める一方で、書き込める者は限られる情報です。この性質から、読まれることによる危険と、書き換えられることによる危険の 2種類が生じます。

<a id="ch20-publication-security-d1f879c" name="ch20-publication-security-d1f879c"></a>

#### 3.1.1 SPN を持つアカウントと書き込み権限の危険

SPN を持つアカウントについては、ドメインの通常の利用者でも、そのサービスチケットを KDC に要求できます。サービスチケットの暗号化された部分は、サービスアカウントの鍵で作られているので、攻撃者は正規の手順で得たチケットを使って、サービスアカウントの秘密をオフラインで推測できます（Kerberoasting。[第62章](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection)）。人が設定した弱いパスワードのアカウントに SPN を付けると、この推測が成功しやすいです。そのため、サービスが対応していれば、長く自動で管理される秘密を使う gMSA など（[第35章](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)）を使い、アカウントの権限は最小にしてください。SPN は認証済みの利用者が検索できる情報なので、SPN を見えにくくすることは主な防御にはなりません。

アカウントに `msDS-SupportedEncryptionTypes` が設定されていないとき、KDC は `DefaultDomainSupportedEncTypes` の値を使います[[18]](#ch20-ref-18)。この既定値は、2026 年 4 月の Windows の更新プログラム以降 `0x18`（AES128 と AES256）です[[17]](#ch20-ref-17)。2026 年 7 月の更新プログラムでは、監査モードと一時的な戻しの設定（`RC4DefaultDisablementPhase`）が削除され、強制モードだけになりました[[16]](#ch20-ref-16)。明示的な設定がないまま RC4 などの古い暗号化の種類に頼るサービスは、サービスチケットを得られないことがあります[[16]](#ch20-ref-16)。SPN を持つアカウントの棚卸しでは、`msDS-SupportedEncryptionTypes` の値と、DC のセキュリティログのイベント 4769 の暗号化の種類を確認してください[[18]](#ch20-ref-18)。

SPN に書き込める者は、ある SPN のチケットをどのアカウントの鍵で作らせるかを変えられます。SCP に書き込める者は、クライアントをどの接続先へ向かわせるかを変えられます。どちらも認証や接続の行き先を左右する権限なので、所有者、委任された管理者、サービス自身がどの権限を持つかを確かめ、変更の記録を残します。ただし、監査の対象を広げるとログの量が増え、記録に個人の情報も含まれるので、対象を絞って設計してください。

<a id="ch20-publication-security-626e112" name="ch20-publication-security-626e112"></a>

#### 3.1.2 LDAP の保護、TLS、委任との関係

SCP を読む LDAP の接続にも、[第18章](18-ldap-security.md#ch18-protection-layers)で説明した [LDAP 署名](../GLOSSARY.md#term-ldap-signing)などの保護が適用されます。たとえば、SCP を探す LDAP 接続だけが、暗号化されない接続でシンプルバインドを使っていると、署名を要求する Windows Server 2025 の DC では SCP の検索だけが失敗します。このとき、サービス本体の Kerberos の認証は正常に行われます。LDAP 署名はディレクトリへの接続を守り、Kerberos のサービス認証はサービスへの接続を守るもので、別々の保護です。接続先のサービスが TLS を使う場合は、SPN とは別に、証明書の名前、信頼、有効期限なども管理する必要があります[[5]](#ch20-ref-5)。

委任の設定は、SPN の登録とは別です。SPN を登録しただけでは、サービスがクライアントの資格情報を使って後段のサービスへアクセスできるようにはなりません。委任には、制約なし委任、制約付き委任、リソースベースの制約付き委任などがあり、それぞれ必要な権限と危険が違います（[第31章](31-kerberos.md#ch31-delegation-basics)）。SPN の問題を解決しようとして委任の範囲を広げると、問題とは関係のない危険を増やすことになります。

<a id="ch20-observe-spn-inventory" name="ch20-observe-spn-inventory"></a>

#### 3.1.3 SPN を持つユーザーアカウントの棚卸しと委任属性の分離の表示

SPN を持つユーザーアカウントは Kerberoasting の対象になるため、`pwdLastSet` や `msDS-SupportedEncryptionTypes` とあわせて棚卸しでき、コンピューターオブジェクトの委任属性（`TrustedForDelegation`・`msDS-AllowedToDelegateTo`）は SPN の有無とは独立しています。両者を取得するコマンドは次のとおりです。

```powershell
Get-ADUser -LDAPFilter '(servicePrincipalName=*)' -Properties servicePrincipalName, pwdLastSet, msDS-SupportedEncryptionTypes |
    Select-Object Name, @{ n = 'SPNCount'; e = { $_.servicePrincipalName.Count } }, @{ n = 'EncType'; e = { $_.'msDS-SupportedEncryptionTypes' } }, pwdLastSet |
    Format-Table -AutoSize
Get-ADComputer srv01 -Properties servicePrincipalName, TrustedForDelegation, msDS-AllowedToDelegateTo |
    Format-List Name, TrustedForDelegation, msDS-AllowedToDelegateTo, @{ n = 'SPNSample'; e = { ($_.servicePrincipalName | Select-Object -First 4) -join '; ' } }
```

<a id="ch20-screen-verify-17-09" name="ch20-screen-verify-17-09"></a>

![画面20-10 SPN を持つユーザーアカウントの棚卸しと委任属性の分離](../images/captures/VERIFY-20-09.png)

**画面20-10**　SPN を持つユーザーアカウントの棚卸しと委任属性の分離

[画面20-10](#ch20-screen-verify-17-09)の上段では、SPN を持つユーザーアカウントとして組み込みの `krbtgt`（`SPNCount: 1`、`kadmin/changepw`）だけが検出されています。実運用で通常のユーザーアカウントに SPN が登録されていればここに現れるため、`pwdLastSet` が古いアカウントや弱い暗号化の種類を許可しているアカウントを Kerberoasting 対策の棚卸し対象として抽出できます。下段では、`SRV01` が複数の SPN を持ちつつも `TrustedForDelegation: False`・`msDS-AllowedToDelegateTo: {}` であり、SPN の登録だけでは委任が有効にならないことが分かります。

<a id="ch20-version-differences" name="ch20-version-differences"></a>

### 3.2 バージョンによる違い

前提：[2.2 サービス接続ポイント（SCP）](#ch20-service-connection-points)、[2.5 SPN の登録と管理](#ch20-spn-registration)

SCP と SPN を分ける基本の仕組みは、Windows Server 2016、2019、2022、2025 で変わっていません。バージョンによる違いは、サービスアカウントの機能（gMSA や 2025 の委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)））、Kerberos と LDAP の強化（[第18章](18-ldap-security.md#ch18-server-defaults)、[第31章](31-kerberos.md#ch31-version-differences)）、OS と更新による既定の保護、製品のサポートに表れます。なお、Windows Server 2019 と 2022 には固有の AD の機能レベルがなく、これらの OS の DC で使える最新の機能レベルは 2016 です。Windows Server 2025 には、2025 の機能レベルがあります（[第23章](23-functional-levels.md#ch23-dc-compatibility)）。

gMSA や 2025 の dMSA を使うかどうかは、サービスがそのアカウントの種類をサポートしているかで決めます（[第35章](35-managed-service-accounts.md#ch35-managed-account-types)）。アカウントの種類を変えても、クライアントが要求する SPN をそのアカウントに登録する必要は変わりません。SCP の接続先も、管理されたアカウントを使っただけでは更新されないので、公開した値は別に確かめます。

RPC の名前サービス（RpcNs）や Winsock RnR の API で公開する方式は旧来の設計であり、Windows Server 2025 で新しく作るアプリケーションには使いません。なお、これらの API で公開すると、対応するオブジェクトはドメインパーティションの System コンテナーの下の `RpcServices` と `WinsockServices` に作られます[[12]](#ch20-ref-12)。

RPC の名前サービスが扱うのは、サーバーへ接続するためのバインディングの情報であり、Kerberos でだれを認証するかを表す SPN とは別の情報です。そのため、名前サービスから接続先を得られても、その RPC サービスの資格情報や SPN が正しいとは限りません。また、現行の OS について API の資料が残っていても、対象の製品がその公開方式をサポートしているとは限らないので、製品の資料で確かめる必要があります。

RPC の名前サービスによる公開は、既知の RPC インターフェイス ID に合うサーバーのバインディングを見つけて取り込む（import する）方式でした。Winsock RnR は、GUID に対応するサービスクラスを登録し、次にそのクラスのインスタンスを公開して解決する 2段階の方式でした。どちらも、バインディングを取得しただけでは、Kerberos の主体が正当であることも、利用者が認可されていることも確かめられません。新しく作るアプリケーションでは、ディレクトリへの公開が必要かどうかを含め、固定の設定、DNS、製品独自のサービス発見と比べて方式を選びます。その際は、現行の API の資料と、対象の製品の認証の仕様を確かめます。

<a id="ch20-reference-values" name="ch20-reference-values"></a>

### 3.3 設定値・既定値・上限の一覧

前提：[2.2 サービス接続ポイント（SCP）](#ch20-service-connection-points)、[2.3 SPN の形式と Kerberos での使われ方](#ch20-spn-and-tickets)、[2.5 SPN の登録と管理](#ch20-spn-registration)

| 項目 | 場所・識別子 | 既定値・仕様 | 関連する節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| SCP のクラスと親クラス | `serviceConnectionPoint`（親：`connectionPoint`） | 主属性は `keywords`、`serviceBindingInformation`（GC の[部分属性セット](../GLOSSARY.md#term-pas)（PAS）に含まれる）と `serviceDNSName`、`serviceDNSNameType`、`serviceClassName` | [2.2.1節](#ch20-service-connection-points-d9b48a5)、[2.2.3節](#ch20-service-connection-points-cd3a512)、[2.2.6節](#ch20-observe-scp-classes) | [4.2.1節](#ch20-screen-verify-17-02-section)、[4.4節](#ch20-observe-gc-scp-attrs) |
| HOST 代用の対応表（`sPNMappings`） | `CN=Directory Service,CN=Windows NT,CN=Services,<構成NC>` | `host=alerter,...,cifs,...,http,www,...`（`ldap` は含まれない） | [2.3.4節](#ch20-spn-and-tickets-48cc6dd)、[2.3.6節](#ch20-screen-verify-17-06-section) | [4.10節](#ch20-observe-host-spnmappings) |
| SPN 検証付き書き込み（`Validated-SPN`） | `rightsGuid`: `f3a64788-5306-11d1-a9c5-0000f80367c1`（`validAccesses: 8`） | コンピューターオブジェクトの `SELF` に既定付与。自身の `dNSHostName` に整合する SPN のみ許可 | [2.5.2節](#ch20-spn-registration-c3ef495)、[2.5.7節](#ch20-screen-verify-17-03-c-section)、[2.5.8節](#ch20-observe-validated-spn-acl) | ― |
| DNS ホスト名検証付き書き込み | `rightsGuid`: `72e39547-7b18-11d1-adef-00c04fd8d5cd`（`validAccesses: 8`） | コンピューターオブジェクトの `SELF` に既定付与。ドメインサフィックスに整合する `dNSHostName` を許可 | [2.5.2節](#ch20-spn-registration-c3ef495)、[2.5.7節](#ch20-screen-verify-17-03-c-section)、[2.5.8節](#ch20-observe-validated-spn-acl) | ― |
| `setspn` の検索・重複検査範囲 | `-Q` / `-X`（既定は自ドメイン）、`-F`（フォレスト全体）、`-T <ドメイン>` | 追加時は重複検査を行う `setspn -S`（フォレスト全体なら `setspn -F -S`）を使用 | [2.5.1節](#ch20-spn-registration-c909255) | [4.7節](#ch20-observe-setspn-forest-vs-domain)、[4.8節](#ch20-observe-setspn-x-and-crossref)、[4.12.1節](#ch20-spn-diagnosis-b61c693) |
| DC による SPN / UPN 一意性検査 | Windows Server 2012 R2 以降の DC（GC インデックスまたは最寄り GC 照会） | SPN 重複はエラー `8647`（`0x21C7`）、UPN 重複は `8648`（`0x21C8`）で拒否し、Directory Service ログにイベント `2974` を記録（復元失敗時を除く） | [2.3.3節](#ch20-spn-and-tickets-e0677eb) | [4.6節](#ch20-observe-dc-spn-uniqueness-check) |
| KDC の SPN 重複エラー | Kerberos エラー `KDC_ERR_PRINCIPAL_NOT_UNIQUE` | 同一 SPN が複数アカウントに存在する状態ではチケットを発行せず拒否 | [2.3.3節](#ch20-spn-and-tickets-e0677eb) | [4.12.2節](#ch20-spn-diagnosis-9e7c680) |

<a id="ch20-hands-on" name="ch20-hands-on"></a>

## 4. 実機で確かめる：SCP と SPN の動作と設定による違い

<a id="ch20-ho-tools" name="ch20-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

特に断りがない限り、ActiveDirectory モジュールや `setspn`・`dsacls` を使う読み取り・検証コマンドは、親ドメインのドメインコントローラー（`dc01`）またはリモートサーバー管理ツール（RSAT。ActiveDirectory モジュール、[4.11節](#ch20-observe-cname-spn-target)では DnsServer モジュール）を導入した親ドメイン参加の管理端末で実行します。複数の機能にまたがる症状は、名前解決、認証、複製などの層ごとに切り分けます（[第70章](70-troubleshooting-diagnostics.md#ch70-overview)）。

変更の影響と戻し方は、操作によって異なります。次の表に、本章の確認で扱う状態変更操作と試験用オブジェクトをまとめます。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| SCP の作成・移動・削除、SPN の変更 | サービスの探索先や、Kerberos がチケットを発行するアカウントが変わります。 | 名前と対象の DN、SPN の登録先を控えます。追加した検証用の SCP・OU・ユーザー・SPN だけを削除し、移した SPN は重複がないことを確認してから元のアカウントに戻します。 |
| 検証用 DNS CNAME レコードの一時作成と削除 | ゾーン内で別名から正規ホスト名への名前解決が一時的に追加されます。 | 既存の運用名と重ならない検証用の別名だけを作成し、確認後に `Remove-DnsServerResourceRecord` で削除します。 |

試験用のオブジェクトを使う節（[4.3節](#ch20-observe-scp-move-guid-unchanged)・[4.4節](#ch20-observe-gc-scp-attrs)・[4.5.2節](#ch20-screen-verify-20-24-section)・[4.6節](#ch20-observe-dc-spn-uniqueness-check)・[4.12.1節](#ch20-spn-diagnosis-b61c693)）では、あらかじめ作成した親 OU（`OU=Tests,DC=ad,DC=example,DC=com`）配下に一時オブジェクトを作り、各節の `finally` ブロックで削除します。

```powershell
# 第4部を始める前に、試験用の親 OU を作成する（すでにある場合はそのまま使う）
$createdTestsOU = $false
if (-not (Get-ADOrganizationalUnit -Server 'dc01.ad.example.com' -Filter "Name -eq 'Tests'" -SearchBase 'DC=ad,DC=example,DC=com' -SearchScope OneLevel)) {
    New-ADOrganizationalUnit -Server 'dc01.ad.example.com' -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false
    $createdTestsOU = $true
}
# PowerShell を開き直しても判断できるように、親 OU を新しく作ったかをファイルに残す
$createdTestsOU | Export-Clixml "$env:TEMP\spn-handson-tests-ou.xml"
```

`OU=Tests` はほかの章の試験用オブジェクトの親にもなるため、第4部の準備で新しく作った場合だけ、空であることを確かめてから削除します。

```powershell
# 第4部の確認をすべて終えたら、準備で親 OU を新しく作った場合だけ、空であることを確かめて削除する
$createdTestsOU = Import-Clixml "$env:TEMP\spn-handson-tests-ou.xml"
$testsOU = 'OU=Tests,DC=ad,DC=example,DC=com'
if ($createdTestsOU -and -not (Get-ADObject -Server 'dc01.ad.example.com' -SearchBase $testsOU -SearchScope OneLevel -Filter *)) {
    Remove-ADOrganizationalUnit -Server 'dc01.ad.example.com' -Identity $testsOU -Confirm:$false
}
Remove-Item "$env:TEMP\spn-handson-tests-ou.xml"
```

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests` | 試験用オブジェクトの親 OU | 4.1節（4.3節・4.4節・4.5.2節・4.6節・4.12.1節の格納先） | 4.1節（第4部の確認完了後に削除） |
| `DemoApp-SCP` | SCP（`serviceConnectionPoint`） | [4.2.1節](#ch20-screen-verify-17-02-section) | 4.2.1節（`finally` で削除） |
| `ScpMoveA`・`ScpMoveB` / `move-scp1` | 試験用 OU 2件 / SCP | 4.3節 | 4.3節（`finally` で削除） |
| `ScpGcTest` / `demo-scp` | 試験用 OU / SCP | 4.4節 | 4.4節（`finally` で削除） |
| `svc-spn01` / `HTTP/spntest.ad.example.com` | 試験用ユーザー / SPN | 4.5.2節 | 4.5.2節（`setspn -D` と `finally` で削除） |
| `SpnDupTest` / `spntest1`・`spntest2` | 試験用 OU / 無効ユーザー 2件 | 4.6節 | 4.6節（`finally` で削除） |
| `appalias` | DNS CNAME レコード | 4.11節 | 4.11節（`finally` で削除） |
| `SpnDiagTest` / `svc-app`・`svc-app2` | 試験用 OU / 無効ユーザー 2件 | 4.12.1節 | 4.12.1節（`finally` で削除） |

<a id="ch20-observe-service-connection-points" name="ch20-observe-service-connection-points"></a>

### 4.2 SCP の配置と接続情報を確認する

[2.2節](#ch20-service-connection-points)の SCP の DN には、置いた先のコンピューターまたはコンテナーが含まれ、クライアントに公開する値は属性に入っています。

<a id="ch20-screen-verify-17-02-section" name="ch20-screen-verify-17-02-section"></a>

#### 4.2.1 SCP の属性と DN

[2.2.1節](#ch20-service-connection-points-d9b48a5)と[2.2.2節](#ch20-service-connection-points-9558160)の仕組みに沿って、メンバーサーバーのコンピューターオブジェクト配下に `serviceConnectionPoint` を一時作成し、DN と 5つの主な属性を読み取った後、作成した SCP を削除します。

> [!WARNING]
> `New-ADObject` と `Remove-ADObject` はディレクトリのオブジェクトを作成・削除する操作であり、親オブジェクトでの子オブジェクト作成・削除権限が必要です。影響を分離できる環境で実行し、確認後は作成した SCP だけを削除してください（既存の SCP を読むだけなら、`Get-ADObject` だけを実行してください）。

```powershell
$parent = 'CN=srv01,CN=Computers,DC=ad,DC=example,DC=com'
$scp = New-ADObject -Name 'DemoApp-SCP' -Type serviceConnectionPoint -Path $parent -OtherAttributes @{
    serviceClassName          = 'DemoApp'
    serviceDNSName            = 'srv01.ad.example.com'
    serviceDNSNameType        = 'A'
    serviceBindingInformation = @('https://srv01.ad.example.com:8443/')
    keywords                  = @('DemoApp', 'demo-app-001')
} -PassThru
try {
    Get-ADObject -Identity $scp.DistinguishedName `
        -Properties serviceClassName, serviceDNSName, serviceDNSNameType, serviceBindingInformation, keywords
} finally {
    Remove-ADObject -Identity $scp.DistinguishedName -Confirm:$false
}
```

<a id="ch20-screen-verify-17-02" name="ch20-screen-verify-17-02"></a>

![画面20-11 SCP を作成して属性と DN を読む](../images/captures/VERIFY-20-02.png)

**画面20-11**　SCP を作成して属性と DN を読む

`New-ADObject -Type serviceConnectionPoint -OtherAttributes` で SCP を作成して `Get-ADObject` で属性を確認し、最後に `Remove-ADObject` で削除した結果が[画面20-11](#ch20-screen-verify-17-02)です。DN に親のコンピューターオブジェクトが含まれるため、DN からどのホストに結び付いた SCP かを判別できます。`keywords` は複数値を格納した順とは逆順で返っており、LDAP の多値属性では値の順序が保証されないため、順序に意味を持たせず GUID や識別文字列そのもので照合する設計が必要です。また、`serviceDNSNameType` の `A` や `serviceBindingInformation` の URL をどう解釈するかはクライアントアプリケーション側の仕様であり、SCP を作成しただけで接続や Kerberos 認証が自動的に成立するわけではありません。

<a id="ch20-observe-scp-move-guid-unchanged" name="ch20-observe-scp-move-guid-unchanged"></a>

### 4.3 SCP を別 OU へ移動しても DistinguishedName だけ変わり ObjectGUID が不変であることを確認する

[2.2.2節](#ch20-service-connection-points-9558160)のとおり、`serviceConnectionPoint` オブジェクト（またはその親コンピューター）を別の OU へ移動すると `DistinguishedName` は変化する一方、`ObjectGUID` は不変に保たれることを確かめます。

> [!WARNING]
> 次の例は 2つのテスト用 OU と一時 SCP を作成・移動・削除するため、対象コンテナーでの作成・移動・削除権限が必要です。影響を分離できる環境で実行し、`finally` で両方のテスト用 OU を削除してください。

```powershell
$dcHost = 'dc01.ad.example.com'
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou1 = "OU=ScpMoveA,$base"
$ou2 = "OU=ScpMoveB,$base"
if (-not (Get-ADOrganizationalUnit -Server $dcHost -Filter "Name -eq 'ScpMoveA'" -SearchBase $base)) {
    New-ADOrganizationalUnit -Server $dcHost -Name 'ScpMoveA' -Path $base -ProtectedFromAccidentalDeletion $false
}
if (-not (Get-ADOrganizationalUnit -Server $dcHost -Filter "Name -eq 'ScpMoveB'" -SearchBase $base)) {
    New-ADOrganizationalUnit -Server $dcHost -Name 'ScpMoveB' -Path $base -ProtectedFromAccidentalDeletion $false
}
try {
    $o = New-ADObject -Server $dcHost -Name 'move-scp1' -Type serviceConnectionPoint -Path $ou1 -PassThru
    $before = [pscustomobject]@{ Stage = 'Before'; DN = $o.DistinguishedName; GUID = $o.ObjectGUID }
    Move-ADObject -Server $dcHost -Identity $o.ObjectGUID -TargetPath $ou2
    $o2 = Get-ADObject -Server $dcHost $o.ObjectGUID
    $after = [pscustomobject]@{ Stage = 'After'; DN = $o2.DistinguishedName; GUID = $o2.ObjectGUID }
    @($before, $after) | Format-List
} finally {
    Remove-ADOrganizationalUnit -Server $dcHost -Identity $ou1 -Recursive -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Server $dcHost -Identity $ou2 -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch20-screen-verify-17-15" name="ch20-screen-verify-17-15"></a>

![画面20-12 serviceConnectionPoint の OU 移動前後における DN 変化と ObjectGUID 不変の確認](../images/captures/VERIFY-20-15.png)

**画面20-12**　serviceConnectionPoint の OU 移動前後における DN 変化と ObjectGUID 不変の確認

[画面20-12](#ch20-screen-verify-17-15)では、`Stage : Before` と `Stage : After` で `DN` の親 OU 部分が変わっているのに対し、`GUID`（`dd409912-...`）は移動前後で完全に同一であり、`Get-ADObject $o.ObjectGUID` でも移動後のオブジェクトをそのまま取得できています。サービス側が自分の SCP を定期更新する際に DN 文字列ではなく `objectGUID` を保持しておけば、管理者がホストを別 OU へ整理しても SCP を見失いません[[12]](#ch20-ref-12)。

<a id="ch20-observe-gc-scp-attrs" name="ch20-observe-gc-scp-attrs"></a>

### 4.4 GC 検索で返る SCP 属性と DC:389 読み直しの差を確認する

[2.2.3節](#ch20-service-connection-points-cd3a512)（[図20-5](#figure-20-service-publication-spn-08)）の 2段階検索の理由を確かめるため、`serviceConnectionPoint` を GC（TCP 3268）で検索したときに返る PAS の属性と、対象ドメインの DC（TCP 389）に接続し直して読んだ属性の差を比べます。

> [!WARNING]
> 次の例はテスト用 OU と SCP を一時的に作成して削除するため、対象 OU での子オブジェクト作成・削除権限が必要です。影響を分離できる環境で実行し、`finally` ブロックで一時 OU ごと削除して元に戻してください。

```powershell
$dcHost = 'dc01.ad.example.com'
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou = "OU=ScpGcTest,$base"
if (-not (Get-ADOrganizationalUnit -Server $dcHost -Filter "Name -eq 'ScpGcTest'" -SearchBase $base)) {
    New-ADOrganizationalUnit -Server $dcHost -Name 'ScpGcTest' -Path $base -ProtectedFromAccidentalDeletion:$false
}
try {
    New-ADObject -Server $dcHost -Type serviceConnectionPoint -Name demo-scp -Path $ou -OtherAttributes @{
        serviceDNSName            = 'app.ad.example.com'
        serviceClassName          = 'DemoApp'
        keywords                  = @('app=demo', 'env=test')
        serviceBindingInformation = @('https://app.ad.example.com:8443')
    }
    $gc = Get-ADObject -Server "${dcHost}:3268" -SearchBase $ou -LDAPFilter '(objectClass=serviceConnectionPoint)' `
        -Properties serviceDNSName, serviceClassName, keywords, serviceBindingInformation
    $dc = Get-ADObject -Server "${dcHost}:389" -SearchBase $ou -LDAPFilter '(objectClass=serviceConnectionPoint)' `
        -Properties serviceDNSName, serviceClassName, keywords, serviceBindingInformation
    @(
        [pscustomobject]@{ Source = 'GC:3268'; DNS = $gc.serviceDNSName; Keywords = ($gc.keywords -join ','); Bindings = ($gc.serviceBindingInformation -join ',') }
        [pscustomobject]@{ Source = 'DC:389';  DNS = $dc.serviceDNSName; Keywords = ($dc.keywords -join ','); Bindings = ($dc.serviceBindingInformation -join ',') }
    ) | Format-Table -AutoSize
} finally {
    Remove-ADOrganizationalUnit -Server $dcHost -Identity $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch20-screen-verify-17-10" name="ch20-screen-verify-17-10"></a>

![画面20-13 テスト SCP に対する GC:3268 検索と DC:389 読み直しの属性比較](../images/captures/VERIFY-20-10.png)

**画面20-13**　テスト SCP に対する GC:3268 検索と DC:389 読み直しの属性比較

[画面20-13](#ch20-screen-verify-17-10)の表では、`GC:3268` の行で `Keywords` と `Bindings`（`serviceBindingInformation`）が返る一方、`DNS`（`serviceDNSName`）列が空欄になっています。対して `DC:389` の行では `DNS` 列にも登録した `serviceDNSName` の値が返っています。接続先ポート（GC か DC か）を変えると、返る SCP 属性は次のように異なります。

| 接続先ポート | 返る主な属性 | 返らない主な属性 | 役割 |
| --- | --- | --- | --- |
| GC（`3268` / `3269`） | `keywords`、`serviceBindingInformation` など PAS に含まれる属性 | `serviceDNSName`、`serviceClassName`、`serviceDNSNameType`[[1]](#ch20-ref-1) | 1段階目：フォレスト全体から `keywords` で SCP の DN を探す |
| DC（`389` / `636`） | オブジェクトが持つ全属性（`serviceDNSName` を含む） | なし（ACL で読める範囲） | 2段階目：見つかった DN に接続し直して接続先の詳細を読む |

<a id="ch20-observe-spn-and-tickets" name="ch20-observe-spn-and-tickets"></a>

### 4.5 FQDN と IP アドレス接続による Kerberos サービスチケットの違いを確認する

[2.3節](#ch20-spn-and-tickets)のとおり、FQDN で接続すると、クライアントは `cifs/<FQDN>` のサービスチケットを取得しますが、IP アドレスで接続すると取得しません。

<a id="ch20-screen-verify-17-04-a-section" name="ch20-screen-verify-17-04-a-section"></a>

#### 4.5.1 FQDN で接続したときのチケット（cifs/のサービスチケットがある）

[2.3.2節](#ch20-spn-and-tickets-9820f8a)で見たとおり、クライアントは接続先の指定方法によって SPN を組み立てられるかが異なります。ドメイン参加済みのクライアント端末から別のメンバーサーバーのファイル共有へ、FQDN で接続したときと IP アドレスで接続したときで Kerberos サービスチケットが取得されるかどうかを比べます。同じサーバーへの既存接続が残っているとエラー `1219` になるため、実行前に `net use` で接続がないことを確かめてください。なお、`klist purge` は現在のログオンセッションのチケットキャッシュだけを消去します。

```powershell
# 1) FQDN で接続してチケットを確認（client01 上で実行）
klist purge
net use \\srv01.ad.example.com\IPC$
klist
net use \\srv01.ad.example.com\IPC$ /delete

# 2) 同じサーバーへ IP アドレスで接続してチケットを確認
$srvIp = (Resolve-DnsName 'srv01.ad.example.com' -Type A | Select-Object -First 1).IPAddress
klist purge
net use "\\$srvIp\IPC$"
klist
net use "\\$srvIp\IPC$" /delete
```

<a id="ch20-screen-verify-17-04-a" name="ch20-screen-verify-17-04-a"></a>

![画面20-14a FQDN で接続したときのチケット（cifs/のサービスチケットがある）](../images/captures/VERIFY-20-04-a.png)

**画面20-14a**　FQDN で接続したときのチケット（cifs/のサービスチケットがある）

<a id="ch20-screen-verify-17-04-b" name="ch20-screen-verify-17-04-b"></a>

![画面20-14b IP アドレスで接続したときのチケット（チケットがない）](../images/captures/VERIFY-20-04-b.png)

**画面20-14b**　IP アドレスで接続したときのチケット（チケットがない）

クライアントで `klist purge` を実行してから `net use` で `srv01` の `IPC$` に FQDN で接続し、`klist` を表示すると、[画面20-14a](#ch20-screen-verify-17-04-a)のようになります。チケットは TGT（`krbtgt/...`）と `cifs/srv01...` のサービスチケットの 2枚です。クライアントが接続先の名前に基づいて `cifs/<FQDN>` の SPN を組み立て、KDC からその SPN のチケットを得たことがわかります。[画面20-1a](#ch20-screen-verify-17-01-a1)で確認したメンバーサーバー `CA01` と同様、メンバーサーバーの `SRV01` にも `cifs/…` の明示的な SPN は登録されていませんが、`cifs` は `HOST` で代用されるサービスクラスのため、`HOST/SRV01...` を持つ `SRV01` のコンピューターアカウントの鍵が使われます（[2.3.4節](#ch20-spn-and-tickets-48cc6dd)）[[4]](#ch20-ref-4)。一方、チケットを消去した後に IP アドレスで接続すると、[画面20-14b](#ch20-screen-verify-17-04-b)のように接続自体は成功しますが、`klist` は `Cached Tickets: (0)` のままでサービスチケットも TGT も取得されません。接続に使う名前を切り替えると、認証の動きは次のように分かれます。

| 接続先の指定方法 | 選ばれる認証方式 | `klist` に残るチケット |
| --- | --- | --- |
| ホストの FQDN（`\\srv01.ad.example.com\IPC$`） | Kerberos（`cifs/<FQDN>` を `HOST` で代用） | `krbtgt/...`（TGT）と `cifs/srv01...` の 2枚が取得される |
| IP アドレス（`\\192.0.2.163\IPC$`） | NTLM などの別方式へフォールバック[[8]](#ch20-ref-8) | `Cached Tickets: (0)`（KDC への要求自体が行われない） |

<a id="ch20-screen-verify-20-24-section" name="ch20-screen-verify-20-24-section"></a>

#### 4.5.2 未登録の SPN に対するチケット要求失敗と登録後の発行を確認する

[2.3.2節](#ch20-spn-and-tickets-9820f8a)のとおり、KDC は要求された SPN を持つアカウントをディレクトリから検索し、そのアカウントの鍵でサービスチケットを発行します。SPN がどのアカウントにも登録されていない状態で `klist get` を実行したときのエラーと、`setspn -S` で試験用サービスアカウントへ登録した直後にサービスチケットが発行される変化、および `setspn -D` で削除して戻す手順を確かめます。

> [!WARNING]
> 試験用ユーザーへの SPN 登録と削除を行うため、対象アカウントの `servicePrincipalName` 書き込み権限（Domain Admins 相当）が必要です。`finally` ブロックで SPN と試験用ユーザーを削除してください。

次のコードは確認コマンドの例です。

```powershell
Import-Module ActiveDirectory
$dcHost = 'dc01.ad.example.com'
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
$spn = 'HTTP/spntest.ad.example.com'
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Server $dcHost -Name 'svc-spn01' -SamAccountName 'svc-spn01' -Path $ou -AccountPassword $pw -Enabled $true
try {
    # [1] SPN 未登録のまま検索とサービスチケット取得を試す
    setspn -Q $spn
    klist get $spn

    # [2] 試験用サービスアカウントへ SPN を登録し、再度チケット取得を試す
    setspn -S $spn svc-spn01
    Start-Sleep -Seconds 5
    klist get $spn | Out-Null
    klist | Select-String -Pattern 'Server: HTTP/spntest' -Context 0,2
} finally {
    # [3] 登録した SPN と試験用ユーザーを削除する
    setspn -D $spn svc-spn01
    Remove-ADUser -Server $dcHost -Identity 'svc-spn01' -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch20-screen-verify-20-24" name="ch20-screen-verify-20-24"></a>

![画面20-15 未登録 SPN に対するチケット要求の失敗と setspn -S 登録後の発行・削除](../images/captures/VERIFY-20-24.png)

**画面20-15**　未登録 SPN に対するチケット要求の失敗と setspn -S 登録後の発行・削除

[画面20-15](#ch20-screen-verify-20-24)では、同じ SPN に対するチケット要求が登録の前後で失敗から成功へ切り替わっています。未登録時の `klist get` が返す `0xc000018b`（`-1073741429`）のメッセージはワークステーション信頼関係エラーのような文面ですが、この画面では、SPN が未登録のときの `klist get` の失敗として表示されています。

| 段階 | 画面の主な表示 | 読み方 |
| --- | --- | --- |
| `[1]` 未登録時の検索と要求 | `setspn -Q` の出力：`No such SPN found.`<br>`klist get` の出力：`Error calling API LsaCallAuthenticationPackage (GetTicket substatus): 0x6fb` および `klist failed with 0xc000018b/-1073741429: The SAM database on the Windows Server does not have a computer account for this workstation trust relationship.` | `setspn -Q` で登録先が見つからず、`klist get` がサービスチケットを得られずに失敗している |
| `[2]` `setspn -S` 登録後の要求 | `Registering ServicePrincipalNames ...` / `Updated object`<br>`klist` の出力：登録した SPN の `Server: HTTP/… @ AD.EXAMPLE.COM`、`KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96`（直下に `Ticket Flags 0x40a10000 -> forwardable renewable pre_authent name_canonicalize`） | SPN を登録した直後から KDC が対象アカウントの鍵でサービスチケットを発行し、クライアントのチケットキャッシュへ格納される |
| `[3]` `setspn -D` による削除 | `Unregistering ServicePrincipalNames ...` / `Updated object` | 登録した SPN をアカウントから取り除き、検証前の状態へ戻している |

<a id="ch20-observe-dc-spn-uniqueness-check" name="ch20-observe-dc-spn-uniqueness-check"></a>

### 4.6 setspn を経由しない AD 直接書き込みでも DC が SPN 重複を拒否することを確認する

[2.3.3節](#ch20-spn-and-tickets-e0677eb)と[2.5.3節](#ch20-spn-registration-4fa9bb5)で説明した DC 側の一意性検査を確かめます。`setspn -S` のようなクライアント側チェックを通さず、`Set-ADUser -Add` で直接 `servicePrincipalName` 属性へ重複値を書き込もうとした場合でも、Windows Server 2012 R2 以降の DC がフォレスト全体の一意性検査によって書き込みを拒否します。

> [!WARNING]
> 次の例はテスト用 OU と無効状態のユーザー 2件を一時的に作成して削除するため、対象コンテナーでの作成・削除権限が必要です。影響を分離できる環境で実行し、`finally` でテスト用 OU ごと削除してください。

```powershell
$dcHost = 'dc01.ad.example.com'
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou = "OU=SpnDupTest,$base"
if (-not (Get-ADOrganizationalUnit -Server $dcHost -Filter "Name -eq 'SpnDupTest'" -SearchBase $base)) {
    New-ADOrganizationalUnit -Server $dcHost -Name 'SpnDupTest' -Path $base -ProtectedFromAccidentalDeletion $false
}
try {
    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    New-ADUser -Server $dcHost -Name spntest1 -Path $ou -AccountPassword $pw -Enabled $false -ServicePrincipalNames @('HTTP/spndup.ad.example.com')
    New-ADUser -Server $dcHost -Name spntest2 -Path $ou -AccountPassword $pw -Enabled $false
    try {
        Set-ADUser -Server $dcHost spntest2 -Add @{ servicePrincipalName = 'HTTP/spndup.ad.example.com' }
    } catch {
        'Duplicate SPN rejected by DC: ' + $_.Exception.Message
    }
} finally {
    Remove-ADUser -Server $dcHost -Identity spntest1 -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADUser -Server $dcHost -Identity spntest2 -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Server $dcHost -Identity $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch20-screen-verify-17-14" name="ch20-screen-verify-17-14"></a>

![画面20-16 Set-ADUser による重複 SPN 追加がフォレスト全体の一意性検査で拒否される出力](../images/captures/VERIFY-20-14.png)

**画面20-16**　Set-ADUser による重複 SPN 追加がフォレスト全体の一意性検査で拒否される出力

[画面20-16](#ch20-screen-verify-17-14)の末尾行では、2つ目のアカウントに対する `Set-ADUser -Add` が `Duplicate SPN rejected by DC: The operation failed because SPN value provided for addition/modification is not unique forest-wide` というメッセージで拒否されています（Win32 エラー `8647` / `ERROR_DS_SPN_VALUE_NOT_UNIQUE_IN_FOREST` に当たります）。クライアントツールに頼らず、DC 自身が GC を参照して重複書き込みを阻止し、Directory Service ログにイベント `2974` を記録します[[14]](#ch20-ref-14)。

| 書き込みの条件 | DC の動作 | クライアントへの応答・イベントログ |
| --- | --- | --- |
| フォレスト内で一意な SPN（1つ目のアカウント） | 書き込みを受け入れる | 正常終了（イベント `2974` は出ない） |
| すでに別アカウントに登録済みの SPN（2つ目のアカウント） | GC インデックスで重複を検出して書き込みを拒否 | Win32 エラー `8647`（`ERROR_DS_SPN_VALUE_NOT_UNIQUE_IN_FOREST`）。DC の `Directory Service` ログにイベント `2974` を記録 |

イベント `2974` は、書き込みを受けた DC でイベントビューアー（`eventvwr.msc`）を開き、`Applications and Services Logs`→`Directory Service`（アプリケーションとサービスログ→Directory Service）をイベント ID `2974` で絞り込むと確認できます。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Directory Service` | DC 上の AD DS 運用ログ |
| イベント ID | `2974` | SPN（または UPN）の一意性検査で書き込みが拒否された記録 |
| 主な内容 | 拒否された SPN の文字列と、すでにその SPN を持つオブジェクトの DN（最大10件） | どのアカウントが先にその SPN を持っているかをログから直接特定できる |

<a id="ch20-observe-setspn-forest-vs-domain" name="ch20-observe-setspn-forest-vs-domain"></a>

### 4.7 親ドメイン DC から setspn -Q（ドメイン検索）と setspn -F -Q（フォレスト検索）を比較する

[2.3.3節](#ch20-spn-and-tickets-e0677eb)と[2.5.1節](#ch20-spn-registration-c909255)の検索範囲の違いを確かめるため、親ドメインの DC 上で子ドメインの DC が持つ同一の SPN に対して `setspn -Q`（既定のドメイン範囲検索）と `setspn -F -Q`（フォレスト全体検索）を実行し、`-F` オプションの有無による差を比べます。

```powershell
# 1) 既定のドメイン範囲検索（親ドメインのみを検索 → 未検出）
setspn -Q HOST/eu-dc01.eu.ad.example.com

# 2) -F 付きフォレスト全体検索（子ドメインのオブジェクトを検出）
setspn -F -Q HOST/eu-dc01.eu.ad.example.com | Where-Object { $_ -notmatch 'CN=NTDS Settings' }
```

<a id="ch20-screen-verify-17-16-a" name="ch20-screen-verify-17-16-a"></a>
<a id="ch20-screen-verify-17-16-b" name="ch20-screen-verify-17-16-b"></a>

![画面20-17 親ドメイン DC での setspn -Q（ドメイン検索）と setspn -F -Q（フォレスト検索）の比較](../images/captures/VERIFY-20-16.png)

**画面20-17**　親ドメイン DC での setspn -Q（ドメイン検索）と setspn -F -Q（フォレスト検索）の比較

[画面20-17](#ch20-screen-verify-17-16-a)の上段では、親ドメインの DC から子ドメインの DC の SPN を `-F` なしの `setspn -Q` で検索したため、検索範囲が親ドメイン（`Checking domain DC=ad,...`）だけに限定されて `No such SPN found.` となっています。一方、下段の `setspn -F -Q` では検索対象がフォレスト全体（`Checking forest DC=ad,...`）に切り替わり、子ドメイン側のコンピューターオブジェクトと登録済み SPN 一覧が返って `Existing SPN found!` と表示されています。

| オプション（`-F`） | 検索対象の範囲 | 子ドメインにある SPN の検出結果 |
| --- | --- | --- |
| オフ（`setspn -Q`） | 実行端末が属するドメインのみ（`Checking domain ...`） | `No such SPN found.`（見落とす） |
| オン（`setspn -F -Q`） | フォレスト全体（`Checking forest ...`） | `Existing SPN found!` と所有アカウントの DN を検出 |

複数ドメインのフォレストで SPN の所有先を調べるときは、`-Q` の結果だけで「未登録」と判断せず、必ず `-F -Q` でフォレスト全体を確認してください[[4]](#ch20-ref-4)。

<a id="ch20-observe-client-setspn-x" name="ch20-observe-client-setspn-x"></a>
<a id="ch20-screen-verify-17-20" name="ch20-screen-verify-17-20"></a>
<a id="ch20-observe-setspn-x-and-crossref" name="ch20-observe-setspn-x-and-crossref"></a>

### 4.8 setspn -F -X によるフォレスト全体の SPN 重複検査を確認する

[2.3.3節](#ch20-spn-and-tickets-e0677eb)と[4.12.1節](#ch20-spn-diagnosis-b61c693)の手順に沿って、`setspn -F -X`（`-F` 付きのフォレスト全体重複検査）を実行し、ドメインをまたぐ重複 SPN の有無を調べます。

```powershell
# フォレスト全体の重複検査（-F を省略した setspn -X は自ドメインのみが対象）
setspn -F -X
```

<a id="ch20-screen-verify-17-18" name="ch20-screen-verify-17-18"></a>

![画面20-18 setspn -F -X によるフォレスト全体の重複 SPN 検査結果と crossRef 一覧](../images/captures/VERIFY-20-18.png)

**画面20-18**　setspn -F -X によるフォレスト全体の重複 SPN 検査結果と crossRef 一覧

[画面20-18](#ch20-screen-verify-17-18)の上段では、`setspn -F -X` が `Checking forest ...`（`Operation will be performed forestwide`）としてフォレスト全体を走査し、`found 3 groups of duplicate SPNs.` と 3組の重複を検出しています。`-F` を付けない `setspn -X` は実行端末の所属ドメインだけを調べるので、別ドメインとの重複は検出できません。出力を `Select-Object -First` などで途中で切ると末尾の集計行が見えなくなるため、最後まで出力させてください。画面の下段は、次の[4.9節](#ch20-observe-crossref)の `crossRef` 一覧です。

検出された 3組のうち 2組は、子ドメインの DC のコンピューターオブジェクトと、親ドメインの OU にある同名のコンピューターオブジェクトの間で、`RestrictedKrbHost/` と `HOST/` が重複したものです。残る `kadmin/changepw` は、親ドメインと子ドメインのそれぞれの組み込み `CN=krbtgt` アカウントが標準で持つ値です。複数ドメインの `krbtgt` が持つ既定の `kadmin/changepw` は正常な重複で、整理が必要なのは、そのほかの意図しない重複です。

<a id="ch20-observe-crossref" name="ch20-observe-crossref"></a>

### 4.9 CN=Partitions の crossRef 一覧を確認する

フォレスト内の名前付けコンテキストは、構成 NC の `CN=Partitions` 配下にある `crossRef` で確かめます。`crossRef` は構成 NC の `CN=Partitions` コンテナーにあるオブジェクトで、ドメイン、アプリケーションディレクトリパーティション、スキーマ、構成の各パーティションに 1つずつあります[[19]](#ch20-ref-19)。画面の `dnsRoot` 列には DNS 名が表示されます。

```powershell
Get-ADObject -SearchBase "CN=Partitions,$((Get-ADRootDSE).configurationNamingContext)" `
    -LDAPFilter '(objectClass=crossRef)' -Properties dnsRoot |
    Select-Object Name, dnsRoot |
    Format-Table -AutoSize
```

[画面20-18](#ch20-screen-verify-17-18)の下段の `crossRef` 一覧には、ルートドメイン、子ドメイン、各 DNS アプリケーションパーティションに加えて、構成とスキーマの行も含まれ、フォレスト全体の名前空間の構成を把握できます。

<a id="ch20-observe-host-spnmappings" name="ch20-observe-host-spnmappings"></a>

### 4.10 sPNMappings による HOST 代用範囲とイベント 4769 のサービス名を確認する

[2.3.4節](#ch20-spn-and-tickets-48cc6dd)の動作を追うため、構成 NC の `sPNMappings` 属性、メンバーサーバーの `HOST/` SPN、および DC の Security ログに記録される Kerberos サービスチケット発行イベント（`4769`）の `ServiceName` と暗号化の種類を並べて確かめます。イベント `4769` は、チケットを発行した DC の `Security` ログにだけ、`Default Domain Controllers Policy` などで `Audit Kerberos Service Ticket Operations` の成功監査が有効な場合に記録されます。そのため、あらかじめクライアント端末から `klist get cifs/srv01.ad.example.com` などで `srv01` 宛てのチケットを要求し、発行先 DC 上で次のコマンドを実行してください。Security ログは、イベントビューアー（`eventvwr.msc`）で `Windows Logs`→`Security`（Windows ログ→セキュリティ）を開き、右ペインの `Filter Current Log...`（現在のログをフィルター）でイベント ID に `4769` を入力すると GUI でも絞り込めます（Security ログの閲覧には管理者権限が必要です）。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
(Get-ADObject "CN=Directory Service,CN=Windows NT,CN=Services,$cfg" -Properties sPNMappings).sPNMappings
Get-ADComputer srv01 -Properties servicePrincipalName |
    Select-Object -ExpandProperty servicePrincipalName |
    Where-Object { $_ -like 'HOST/*' }
Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4769 } -MaxEvents 5 -ErrorAction SilentlyContinue |
    ForEach-Object {
        $x = [xml]$_.ToXml(); $d = @{}
        $x.Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
        [pscustomobject]@{ Time = $_.TimeCreated; Service = $d['ServiceName']; Enc = $d['TicketEncryptionType']; Status = $d['Status'] }
    } | Format-Table -AutoSize
```

<a id="ch20-screen-verify-17-11" name="ch20-screen-verify-17-11"></a>

![画面20-19a Directory Service の sPNMappings、HOST SPN、Security 4769 の対応](../images/captures/VERIFY-20-11.png)

**画面20-19a**　Directory Service の sPNMappings、HOST SPN、Security 4769 の対応

<a id="ch20-screen-verify-17-11-ev" name="ch20-screen-verify-17-11-ev"></a>

![画面20-19b イベントビューアーのイベントのプロパティ（全般タブ）で確認した Security イベント 4769（Service Name: DC01$）](../images/captures/VERIFY-20-11-ev.png)

**画面20-19b**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した Security イベント 4769（Service Name: DC01$）

<a id="ch20-screen-verify-17-11-ev-xml" name="ch20-screen-verify-17-11-ev-xml"></a>

![画面20-19c イベントビューアーのイベントのプロパティ（詳細・XML 表示）で確認した 4769 の ServiceName](../images/captures/VERIFY-20-11-ev-xml.png)

**画面20-19c**　イベントビューアーのイベントのプロパティ（詳細・XML 表示）で確認した 4769 の ServiceName

イベントビューアーの `Windows Logs`→`Security` で **［現在のログをフィルター］**（`Filter Current Log...`）→**［XML］** タブ→**［手動でクエリを編集する］** に次の XPath 1.0 式を指定すると、イベント `4769` を一覧で絞り込めます。同じ式は `Get-WinEvent -LogName 'Security' -FilterXPath` でも使えます。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。特定の `ServiceName` に絞る場合は、`*[System[(EventID=4769)] and EventData[Data[@Name='ServiceName']='SRV01$']]` のように条件を追加します。

```xml
*[System[(EventID=4769)]]
```

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Security` | `Windows Logs` 配下の認証監査ログ（イベント ID `4769` で絞り込む） |
| ソース | `Microsoft-Windows-Security-Auditing` | DC 上の KDC によるサービスチケット発行監査 |
| イベント ID | `4769` | Kerberos サービスチケットが要求された記録 |
| 主な項目 | `ServiceName`（解決されたアカウント名：`<ホスト名>$` や `krbtgt`）、`TicketEncryptionType`（`0x12` = AES256）、`Status`（`0x0` = 成功） | 要求された SPN から解決された所有アカウント名と発行の暗号化の種類を確認できる（特定のメンバーサーバー `SRV01$` への `HOST` 代用を追う場合は、クライアントから `klist get cifs/srv01.ad.example.com` を実行した直後に `$d['ServiceName'] -eq 'SRV01$'` で絞り込む） |

[画面20-19a](#ch20-screen-verify-17-11)では、`sPNMappings` の `host=alerter,...,cifs,...,www,http,...` の文字列、メンバーサーバー `SRV01` が持つ `HOST/SRV01` と FQDN 形式の `HOST/` SPN、および KDC（DC）が記録したイベント `4769` の一覧を順に確認できます。イベントビューアーの **［イベントのプロパティ］**（**［全般］** タブ：[画面20-19b](#ch20-screen-verify-17-11-ev)）では `Service Name: DC01$` や `Ticket Encryption Type`・`Failure Code` を 1件単位で確認でき、**［詳細］** タブの XML 表示（[画面20-19c](#ch20-screen-verify-17-11-ev-xml)）では `EventData` 内の `Data Name="ServiceName"` 要素として格納されているフィールド名を確認できます。KDC は要求された SPN（`cifs/` など `sPNMappings` 内のクラスを含む）から所有アカウントを解決し、`4769` の `ServiceName` には解決されたアカウント名（画面の例では DC 間の通信などで発行された `<ホスト名>$` や `krbtgt`）、`Enc` にはチケットの暗号化の種類（`0x12` = AES256-CTS-HMAC-SHA1-96）、`Status` には成否（`0x0` = 成功）を記録します。メンバーサーバー `SRV01` への `cifs/srv01.ad.example.com` 要求に対応する記録だけを抽出するときは、別端末から `klist get cifs/srv01.ad.example.com` を実行した直後に `Where-Object { $d['ServiceName'] -eq 'SRV01$' }` を加えて絞り込んでください。

<a id="ch20-observe-cname-spn-target" name="ch20-observe-cname-spn-target"></a>

### 4.11 DNS の CNAME 別名解決と正規ホスト名に対応する SPN を確認する

[2.4.1節](#ch20-dns-aliases-0b14ab5)で述べたように、DNS に CNAME（別名）レコードを追加しても、別名が指すサーバーの `servicePrincipalName` には別名の SPN が自動追加されないことを確かめます。

> [!WARNING]
> 次の例は AD 統合 DNS ゾーンに検証用の CNAME レコードを一時作成して削除するため、DNS Admins または Domain Admins 相当の権限が必要です。既存レコードと重ならない検証名を使い、`finally` で削除して元に戻してください。

```powershell
$dnsServer = 'dc01.ad.example.com'
Add-DnsServerResourceRecordCName -ComputerName $dnsServer -ZoneName 'ad.example.com' -Name 'appalias' -HostNameAlias 'srv01.ad.example.com'
try {
    Resolve-DnsName 'appalias.ad.example.com' -Type A -Server $dnsServer -DnsOnly |
        Format-Table Name, Type, NameHost, IPAddress -AutoSize
    setspn -L srv01
    setspn -F -Q */appalias.ad.example.com
} finally {
    Remove-DnsServerResourceRecord -ComputerName $dnsServer -ZoneName 'ad.example.com' -Name 'appalias' -RRType CName -Force
}
```

<a id="ch20-screen-verify-17-12" name="ch20-screen-verify-17-12"></a>

![画面20-20 一時 CNAME の正規名解決と対応先サーバーの SPN 一覧](../images/captures/VERIFY-20-12.png)

**画面20-20**　一時 CNAME の正規名解決と対応先サーバーの SPN 一覧

[画面20-20](#ch20-screen-verify-17-12)の `Resolve-DnsName` の結果では、`CNAME` レコードから正規名 `srv01.ad.example.com` をたどり、A レコードの IP アドレスまで解決しています。一方、`setspn -L` で表示されるホスト系の SPN は正規名 `SRV01` とその FQDN です。あわせて、`setspn -F -Q */appalias.ad.example.com` でフォレスト全体を検索すると、別名の SPN は見つかりません。DNS に CNAME を追加しただけでは、別名の SPN は自動登録されません。別名の SPN を登録する前後で認証の動きは次のように変わります（2.4.1節）。

| 別名 SPN の登録状態 | 入力した別名のまま SPN を組み立てるクライアント | 確認できる結果 |
| --- | --- | --- |
| オフ（CNAME のみ追加・別名 SPN 未登録） | KDC が `HTTP/appalias...` の所有アカウントを見つけられない | `KDC_ERR_S_PRINCIPAL_UNKNOWN` で Kerberos 認証が失敗（または NTLM へ切り替え） |
| オン（サービス実行アカウントに別名 SPN を登録） | KDC が対応アカウントの鍵でサービスチケットを発行 | `klist` に別名 SPN のサービスチケットが現れ、Kerberos 認証が成功する |

<a id="ch20-spn-diagnosis" name="ch20-spn-diagnosis"></a>

### 4.12 SPN の登録先と失敗した段階を確認する

障害を調べるときは、[1.1節](#ch20-overview-53584b8)（[図20-1](#figure-20-service-publication-spn-05)）および[2.1.1節](#ch20-discovery-and-identity-69ba410)で見たように、サービスの発見、名前解決、チケットの取得、サービスでの受け付けのどの段階で失敗しているかを切り分けてください。SPN の段階は `setspn` の読み取りで確かめられます。

別名で接続したときだけ失敗するなら、成功した接続と失敗した接続で、入力した名前と要求された SPN を並べてください。DNS の CNAME が同じホストを指しても、アプリケーションが別の SPN を要求することがあるためです。失敗時の SPN が分かったら、まずその 1件の登録先を `setspn -Q` で確認してください。1件だけ見つかっても、そのサービスの実行アカウントと一致するまでは登録の正しさを判定できません。チケットの要求時点で失敗したのか、発行されたチケットをサービスが受け付けなかったのかも分けて記録してください。

<a id="ch20-spn-diagnosis-b61c693" name="ch20-spn-diagnosis-b61c693"></a>

#### 4.12.1 setspn による読み取りの診断

次は、`setspn` の公式の構文に基づく読み取りの例で、SPN を追加や削除せずに、登録先を確かめるためのコマンドです[[4]](#ch20-ref-4)。

```text
setspn -L AD\svc-app
setspn -F -Q HTTP/app.ad.example.com
setspn -F -X
```

1つ目は指定したアカウントの SPN の一覧、2つ目はフォレスト全体からの特定の SPN の検索、3つ目はフォレスト全体の重複の検索です。フォレスト全体の検索は時間とメモリーを多く使うので[[15]](#ch20-ref-15)、大きなフォレストでは、実行する時間帯と範囲を絞ってください。`-S`、`-D`、`-R` は SPN を変更する操作です。

> [!WARNING]
> 次の再現例は、GC を兼ねるドメインコントローラー（`dc01`）上で試験用 OU と無効状態のサービスアカウント 2件（`svc-app`・`svc-app2`）を作成して SPN を登録・削除するため、対象 OU での作成・削除権限が必要です。確認後は `finally` で試験用 OU ごと削除します。

```powershell
$dcHost = 'dc01.ad.example.com'
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou = "OU=SpnDiagTest,$base"
if (-not (Get-ADOrganizationalUnit -Server $dcHost -Filter "Name -eq 'SpnDiagTest'" -SearchBase $base)) {
    New-ADOrganizationalUnit -Server $dcHost -Name 'SpnDiagTest' -Path $base -ProtectedFromAccidentalDeletion $false
}
try {
    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    New-ADUser -Server $dcHost -Name 'svc-app'  -SamAccountName 'svc-app'  -Path $ou -AccountPassword $pw -Enabled $false
    New-ADUser -Server $dcHost -Name 'svc-app2' -SamAccountName 'svc-app2' -Path $ou -AccountPassword $pw -Enabled $false

    # 1) svc-app への登録と読み取り確認（画面20-21a・20-21b）
    setspn -S HTTP/app-dup.ad.example.com AD\svc-app
    setspn -L AD\svc-app
    setspn -F -Q HTTP/app-dup.ad.example.com
    setspn -F -X

    # 2) svc-app2 への重複登録が -S でも -A でも拒否されることの確認（画面20-21c・20-21d）
    setspn -S HTTP/app-dup.ad.example.com AD\svc-app2
    setspn -A HTTP/app-dup.ad.example.com AD\svc-app2
    setspn -L AD\svc-app2
    setspn -F -X
} finally {
    Remove-ADOrganizationalUnit -Server $dcHost -Identity $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch20-screen-verify-17-05-a" name="ch20-screen-verify-17-05-a"></a>

![画面20-21a setspn -S で登録し、-L と-F -Q で読む](../images/captures/VERIFY-20-05-a.png)

**画面20-21a**　setspn -S で登録し、-L と-F -Q で読む

<a id="ch20-screen-verify-17-05-b" name="ch20-screen-verify-17-05-b"></a>

![画面20-21b 重複を作る前の setspn -F -X](../images/captures/VERIFY-20-05-b.png)

**画面20-21b**　重複を作る前の setspn -F -X

<a id="ch20-screen-verify-17-05-c" name="ch20-screen-verify-17-05-c"></a>

![画面20-21c 別のアカウントへの-S と-A が重複として中止される](../images/captures/VERIFY-20-05-c.png)

**画面20-21c**　別のアカウントへの-S と-A が重複として中止される

<a id="ch20-screen-verify-17-05-d" name="ch20-screen-verify-17-05-d"></a>

![画面20-21d 重複が作られていないことを-L と-F -X で確かめる](../images/captures/VERIFY-20-05-d.png)

**画面20-21d**　重複が作られていないことを-L と-F -X で確かめる

管理者の PowerShell で、サービスアカウント `svc-app` に試験用の HTTP SPN を `setspn -S` で登録し、`-L` と `-F -Q` で確認すると、[画面20-21a](#ch20-screen-verify-17-05-a)のようになります。`-S` は `Checking domain` と表示してドメインの中に同じ SPN がないことを確かめてから登録し、`Updated object` で終わります。続く `-L` はそのアカウントの SPN の一覧を表示し、`setspn -F -Q` はフォレスト全体（`Checking forest`）からその SPN を探して、所有者の DN（`CN=svc-app,…`）と `Existing SPN found!` を表示します。

続けて `-F -X` でフォレスト全体の重複を探すと、[画面20-21b](#ch20-screen-verify-17-05-b)のように `found 0 group of duplicate SPNs.` で、この時点では重複はありません。

次に、同じ SPN を別のアカウント `svc-app2` に `-S` と `-A` で登録しようとすると、[画面20-21c](#ch20-screen-verify-17-05-c)のように、どちらも既存の所有者 `CN=svc-app,…` を表示して `Duplicate SPN found, aborting operation!` で中止されます。Learn は、`-A` では重複検査を迂回でき、Windows Server 2012 R2 以降の DC が対象なら同じメッセージで止まると説明しています[[14]](#ch20-ref-14)。この章の画面では、`-A` も `setspn` が重複を検出して既存の所有者を表示し、追加を中止しており、資料の説明とは動作が異なります。通常の登録では、重複を検査してから追加する `-S` を使います[[4]](#ch20-ref-4)。

最後に、[画面20-21d](#ch20-screen-verify-17-05-d)のように `svc-app2` の SPN の一覧は見出しだけで、`-F -X` も重複 0件であり、重複が作られていないことを確かめられます。

SPN が未登録のときと、すでに別アカウントに登録済みのときとで、`setspn` の結果は次のように変わります。

| 対象 SPN の登録状態 | `setspn -S` を実行したときの動作（`-A` も同じ） | 確認できる出力 |
| --- | --- | --- |
| まだどのアカウントにも未登録 | `-S` は重複検査に通って対象アカウントへ書き込まれる | `Updated object`（`-F -Q` で所有者の DN が返る） |
| 別のアカウントにすでに登録済み | `-S` も `-A` も重複を検出して書き込みを中止する | `Duplicate SPN found, aborting operation!`（既存所有者の DN を表示し、2つ目のアカウントには入らない） |

読み取りの診断では、対象の SPN を持つアカウントの DN と、実際のサービスの構成を照らし合わせてください。検索の範囲をドメインだけにしたか、フォレスト全体にしたかも記録してください。フォレストをまたいだ認証を使う場合は、別のフォレストにある同じ SPN の文字列が認証の問題を起こすことがあるので[[4]](#ch20-ref-4)、どのフォレストまでを確かめたかを明確にしておいてください。

<a id="ch20-observe-client-security-4624-4672" name="ch20-observe-client-security-4624-4672"></a>
<a id="ch20-screen-verify-17-22" name="ch20-screen-verify-17-22"></a>
<a id="ch20-spn-diagnosis-9e7c680" name="ch20-spn-diagnosis-9e7c680"></a>

#### 4.12.2 症状から原因を絞る

症状は、サービスの発見に近い段階の順に並べると、次の原因と確かめる対象に対応します。

|症状|候補となる原因|確かめる対応|使うコマンドと節|
|---|---|---|---|
|サービス候補が見つからない|公開オブジェクトなし、検索範囲・ACL の誤り|SCP の DN・属性・読み取り権限|`Get-ADObject`（[4.2](#ch20-observe-service-connection-points)、[4.4](#ch20-observe-gc-scp-attrs)）|
|ホストに到達しない|古い公開情報、DNS、ファイアウォール|SCP 接続名と DNS 応答、実際の待ち受け|`Resolve-DnsName`（[4.11](#ch20-observe-cname-spn-target)）|
|チケットが得られない|SPN なし・重複、KDC 到達、信頼|要求 SPN と所有アカウント|`setspn -F -Q`、`klist get`（[4.7](#ch20-observe-setspn-forest-vs-domain)、[4.5](#ch20-observe-spn-and-tickets)）|
|チケット取得後に失敗|実行アカウントと SPN 所有者の鍵不一致|実際のサービス資格情報、アカウント変更履歴|`setspn -L`（[4.12.1](#ch20-spn-diagnosis-b61c693)）|
|別名だけ失敗|別名 SPN 不足、名前正規化、証明書|クライアントの要求 SPN、CNAME、TLS 名|`klist`、`Resolve-DnsName`、`setspn -F -Q`（[4.11](#ch20-observe-cname-spn-target)）|
|NTLM では通る|Kerberos 経路不成立|認証方式、委任要件、チケット|`klist`、イベント `4624`（下の段落）|

Negotiate が NTLM に切り替わった場合、利用者からは普通に使えているように見えても、認証方式は Kerberos ではなく NTLM です。相互認証や多段サーバーへの委任を使うには Kerberos 認証が成立している必要があり、NTLM では代替できません。NTLM で接続できただけでは、SPN が解決されたとは言えません。取得したチケットのサーバー名（`klist`）と、接続先サーバーの Security ログのイベント `4624` の `Authentication Package`（`Kerberos` か `NTLM` か）を照合してください。委任の要件と、対象のサービスのログも確かめてください。イベント一覧の列だけでは認証方式を判別できないので、メッセージ内の認証パッケージ名を見てください。

重複を見つけても、すぐに片方を削除してはいけません。どちらのアカウントで実際にサービスが動いているか、古いサービスが残っていないか、複数の製品がその SPN に依存していないか、検索したフォレストの範囲はどこかを、先に調べてください。名前がそれらしいコンピューターのほうに SPN を残すと決めると、実際にはもう一方のアカウントの鍵で動いているサービスの認証を壊すことになります。残す先を決める根拠は、そのサービスが実際にどのアカウントの鍵でチケットを復号しているかです。

<a id="ch20-summary" name="ch20-summary"></a>

## まとめ

サービスを使うには、相手の所在と認証相手の識別という2つの情報が必要であり、AD DS では前者を SCP や DNS の SRV レコードで公開し、後者を SPN でアカウントへ結び付けます。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| SCP でサービスの所在をどう公開し、クライアントはどう検索するか | 一般サービスはドメイン NC のコンピューターオブジェクト配下に SCP を置き、クライアントはまず GC で `keywords` から DN を探したうえで、対象ドメインの DC から `serviceDNSName` などの詳細属性を読みます | [2.2 サービス接続ポイント（SCP）](#ch20-service-connection-points)、[4.4 GC 検索で返る SCP 属性と DC:389 読み直しの差を確認する](#ch20-observe-gc-scp-attrs) |
| SPN で認証対象のアカウントをどう一意に特定するか | クライアントが接続名から組み立てた SPN を KDC がフォレスト内で一意に解決し、その所有アカウントの鍵でチケットを発行します。重複書き込みはエラー `8647`（イベント `2974`）で拒否され、一般的なサービスクラスは `sPNMappings` により `HOST` SPN で代用されます | [2.3 SPN の形式と Kerberos での使われ方](#ch20-spn-and-tickets)、[4.6 setspn を経由しない AD 直接書き込みでも DC が SPN 重複を拒否することを確認する](#ch20-observe-dc-spn-uniqueness-check) |
| DNS の別名や IP アドレス、ロードバランサーは認証にどう影響するか | DNS に CNAME を追加しても別名の SPN は自動登録されず、IP アドレス接続では既定で Kerberos が試みられません。TLS 終端やポートも含め、クライアントが要求する SPN と所有先・証明書名をそろえます | [2.4 DNS 名・別名と SPN](#ch20-dns-aliases)、[4.11 DNS の CNAME 別名解決と正規ホスト名に対応する SPN を確認する](#ch20-observe-cname-spn-target) |
| SPN を安全に登録し、サービスの実行アカウントをどう切り替えるか | コンピューター自身の登録は検証付き書き込み（`Validated-SPN`）で制限し、手動登録は `setspn -S` で重複を防ぎます。アカウント切替時は新旧両方に同じ SPN を置けないため、所有先を一意に移し、複製とチケットキャッシュの有効期限を見込みます | [2.5 SPN の登録と管理](#ch20-spn-registration)、[4.12 SPN の登録先と失敗した段階を確認する](#ch20-spn-diagnosis) |

SPN を持つユーザーアカウントは Kerberoasting の標的になり得るため、サービスが対応していれば、gMSA など長い鍵を自動で管理する方式を使ってください。委任の設定と、SCP を読む LDAP の保護は、SPN の登録とは別の制御です（[3.1 セキュリティ](#ch20-publication-security)）。

<a id="ch20-related" name="ch20-related"></a>

関係する章は次のとおりです。

- DNS の SRV レコードと DC ロケーターによる探索：[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)
- LDAP の署名・暗号化・チャネルバインディング：[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)
- AD LDS インスタンスの構成と AD DS への SCP 公開：[第21章 2.5.5節](21-ad-lds.md#ch21-endpoint-discovery-d25fdf8)
- フォレスト間の信頼と名前サフィックスルーティング：[第29章 2.5節](29-trusts.md#ch29-suffix-routing)
- Kerberos サービスチケットの交換と委任の仕組み：[第31章 2.4節](31-kerberos.md#ch31-tgs-exchange)、[第31章 2.12節](31-kerberos.md#ch31-delegation-basics)
- IP アドレス接続時の Kerberos（`TryIPSPN`）と NTLM へのフォールバック：[第32章 3.6.1節](32-ntlm-authentication.md#ch32-observe-kerberos-tryipspn-registry)
- gMSA と委任された管理サービスアカウント（dMSA）のパスワード自動管理と SPN：[第35章 2.3節](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)
- SPN を持つアカウントを狙う Kerberoasting などの攻撃と防御：[第62章 3.2節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection)
- 症状から名前解決、認証、複製などを切り分ける順序：[第70章](70-troubleshooting-diagnostics.md#ch70-overview)

SCP は AD DS 上のアプリケーションだけでなく、AD LDS インスタンスの公開にも使われます。AD LDS は AD DS の外で動くディレクトリサービスで、SCP を AD DS に公開して接続先を案内できます（[第21章](21-ad-lds.md#ch21-overview)）。

<a id="ch20-references" name="ch20-references"></a>

## 参考資料

- [1] <a id="ch20-ref-1" name="ch20-ref-1"></a>サービス公開とSPNの技術参照（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc755804(v=ws.10)
- [2] <a id="ch20-ref-2" name="ch20-ref-2"></a>Service Principal Names。https://learn.microsoft.com/en-us/windows/win32/ad/service-principal-names
- [3] <a id="ch20-ref-3" name="ch20-ref-3"></a>Locating domain controllers in Windows and Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/dc-locator
- [4] <a id="ch20-ref-4" name="ch20-ref-4"></a>setspn。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/setspn
- [5] <a id="ch20-ref-5" name="ch20-ref-5"></a>How to enable LDAP signing / What's new in Windows Server 2025。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/enable-ldap-signing-in-windows-server 、https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [6] <a id="ch20-ref-6" name="ch20-ref-6"></a>Service Publication。https://learn.microsoft.com/en-us/windows/win32/ad/service-publication
- [7] <a id="ch20-ref-7" name="ch20-ref-7"></a>How a Service Registers its SPNs。https://learn.microsoft.com/en-us/windows/win32/ad/how-a-service-registers-its-spns
- [8] <a id="ch20-ref-8" name="ch20-ref-8"></a>Kerberos clients allow IPv4 and IPv6 address hostnames in Service Principal Names (SPNs)。https://learn.microsoft.com/windows-server/security/kerberos/configuring-kerberos-over-ip
- [9] <a id="ch20-ref-9" name="ch20-ref-9"></a>Validated-SPN validated writes。https://learn.microsoft.com/windows/win32/adschema/r-validated-spn
- [10] <a id="ch20-ref-10" name="ch20-ref-10"></a>Computer class。https://learn.microsoft.com/windows/win32/adschema/c-computer
- [11] <a id="ch20-ref-11" name="ch20-ref-11"></a>Service Connection Point Properties。https://learn.microsoft.com/windows/win32/ad/service-connection-point-properties
- [12] <a id="ch20-ref-12" name="ch20-ref-12"></a>Where to Create a Service Connection Point。https://learn.microsoft.com/windows/win32/ad/where-to-create-a-service-connection-point
- [13] <a id="ch20-ref-13" name="ch20-ref-13"></a>How Clients Find and Use a Service Connection Point。https://learn.microsoft.com/windows/win32/ad/how-clients-find-and-use-a-service-connection-point
- [14] <a id="ch20-ref-14" name="ch20-ref-14"></a>SPN and UPN uniqueness。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/component-updates/spn-and-upn-uniqueness
- [15] <a id="ch20-ref-15" name="ch20-ref-15"></a>Kerberos generates KDC_ERR_S_PRINCIPAL_UNKNOWN or KDC_ERR_PRINCIPAL_NOT_UNIQUE error。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/kerberos-error-kdc-err-s-principal-unknown-or-not-unique
- [16] <a id="ch20-ref-16" name="ch20-ref-16"></a>Windows message center。https://learn.microsoft.com/windows/release-health/windows-message-center
- [17] <a id="ch20-ref-17" name="ch20-ref-17"></a>Kerberos protocol registry entries and KDC configuration keys in Windows。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/kerberos-protocol-registry-kdc-configuration-keys
- [18] <a id="ch20-ref-18" name="ch20-ref-18"></a>Detect and remediate RC4 usage in Kerberos。https://learn.microsoft.com/windows-server/security/kerberos/detect-remediate-rc4-kerberos
- [19] <a id="ch20-ref-19" name="ch20-ref-19"></a>Enumerating Application Directory Partitions in a Forest。https://learn.microsoft.com/windows/win32/ad/enumerating-application-directory-partitions-in-a-forest

[前の章：第19章](19-management-interfaces-adws.md)｜[目次](../README.md#章一覧)｜[次の章：第21章](21-ad-lds.md)
