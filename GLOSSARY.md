# Active Directory 用語リファレンス

本文で使う用語を、仕組みごとに引ける索引です。略語や英語名も見出しに載せているため、ブラウザーのページ内検索で探せます。各項目の「詳しく読む」から、動作の順序や成立条件、実機での確認例を扱う節へ進めます。

- [AD の構造とデータ](#ad-の構造とデータ)
- [名前解決・時刻・RPC](#名前解決時刻rpc)
- [ディレクトリと SYSVOL の複製](#ディレクトリと-sysvol-の複製)
- [DC の役割と LDAP](#dc-の役割と-ldap)
- [導入・信頼・回復](#導入信頼回復)
- [認証とアクセス制御](#認証とアクセス制御)
- [グループポリシーと端末管理](#グループポリシーと端末管理)
- [証明書と特権の保護](#証明書と特権の保護)
- [性能・診断・ハイブリッド ID](#性能診断ハイブリッド-id)

[本書の読み方と章一覧](README.md#章一覧)

## AD の構造とデータ

<a name="term-ad-ds"></a>

### AD DS（Active Directory Domain Services）
<!-- aliases: Active Directory Domain Services | Active Directory ドメイン サービス | Active Directoryドメインサービス | AD DS | Active Directory ドメインサービス -->

Windows のドメインを提供するディレクトリサービス。ユーザーやコンピューターの情報を保存し、ドメインへの認証、アクセス制御、管理設定の配布に使う。

詳しく読む：[第1章 2.1節 Active Directory が管理するものと基本の言葉](articles/01-domains-forests.md#ch01-directory)

<a name="term-dc"></a>

### DC（ドメインコントローラー、Domain Controller）
<!-- aliases: ドメインコントローラー | ドメイン コントローラー | Domain Controller | DC -->

AD DS を実行し、ドメインのディレクトリデータを保持するサーバー。クライアントからの検索や認証を受け付け、ほかの DC と必要なデータを複製する。

詳しく読む：[第1章 2.1節 Active Directory が管理するものと基本の言葉](articles/01-domains-forests.md#ch01-directory)

<a name="term-rodc"></a>

### RODC（読み取り専用ドメインコントローラー、Read-Only Domain Controller）
<!-- aliases: 読み取り専用ドメイン コントローラー | 読み取り専用ドメインコントローラー | 読み取り専用DC | 読み取り専用 DC | Read-Only Domain Controller | RODC -->

ディレクトリへの変更を通常は受け付けず、書き込み可能な DC から複製を受け取る DC。どのアカウントのパスワードに由来する情報を保持できるかは、パスワード複製ポリシーで決まる。

詳しく読む：[第16章 1.1節 読み取り専用ドメインコントローラーとは何か](articles/16-read-only-domain-controllers.md#ch16-overview-purpose)、[第16章 2.4節 パスワード複製ポリシー（PRP）と評価順序](articles/16-read-only-domain-controllers.md#ch16-prp)

<a name="term-domain"></a>

### AD ドメイン（Domain）
<!-- aliases: ADドメイン | AD ドメイン | ドメイン @ domains-forests,operations-masters,global-catalog,functional-levels,installation-promotion,virtualized-domain-controllers,recovery-recycle-bin,trusts,kerberos,interactive-logon,security-principals,managed-service-accounts,security-identifiers,administrative-delegation,core-group-policy,post-compromise-forest-recovery -->

ユーザーやコンピューターを管理し、そのディレクトリデータを保持する DC の範囲を決める単位。同じフォレストにある別のドメインを、侵害の波及を防ぐ独立した境界とはみなせない。

詳しく読む：[第1章 2.3節 ドメイン、ツリー、フォレストの関係](articles/01-domains-forests.md#ch01-domains-and-trees)

<a name="term-forest"></a>

### フォレスト（Forest）
<!-- aliases: フォレスト -->

スキーマと構成を共有する1つ以上の AD ドメインの集まり。AD DS でセキュリティの分離を考えるときの境界であり、内部のドメイン分割とは役割が異なる。

詳しく読む：[第1章 2.3節 ドメイン、ツリー、フォレストの関係](articles/01-domains-forests.md#ch01-domains-and-trees)

<a name="term-ou"></a>

### OU（組織単位、Organizational Unit）
<!-- aliases: Organizational Unit | 組織単位 | OU -->

ドメイン内でユーザーやコンピューターなどをまとめるコンテナー。管理を委任する範囲や、グループポリシーを適用する範囲を定めるために使う。

詳しく読む：[第1章 2.10節 管理の単位とセキュリティ境界](articles/01-domains-forests.md#ch01-administration-boundaries)

<a name="term-ad-site"></a>

### AD サイト（Site）
<!-- aliases: Active Directoryサイト | ADサイト | AD サイト | サイト @ domains-forests,dns-ad,replication-overview,replication-topology | Active Directory サイト -->

AD DS でネットワーク上の位置を表す単位。IP サブネットとサイトを対応付け、クライアントの DC 探索や DC 間の複製経路の選択に使う。OU のような管理上の分類とは別である。

詳しく読む：[第5章 2.6節 サイトの判定と最寄りの DC](articles/05-dns-ad.md#ch05-site-selection)

<a name="term-nc"></a>

### NC（名前付けコンテキスト、Naming Context、ディレクトリパーティション）
<!-- aliases: ディレクトリパーティション | ディレクトリ パーティション | 名前付けコンテキスト | 名前付け コンテキスト | Naming Context | NC -->

ディレクトリの階層を分け、どの DC に複製するかを決める単位。スキーマと構成のパーティションはフォレストで共有するが、ドメインのパーティションを完全な形で保持する範囲はドメインごとに分かれる。

詳しく読む：[第1章 2.2節 ディレクトリパーティションとレプリカ](articles/01-domains-forests.md#ch01-partitions)

<a name="term-replica"></a>

### レプリカ（Replica）
<!-- aliases: レプリカ -->

DC が保持するパーティションのコピー。書き込み可能か読み取り専用か、すべての対象属性を持つか一部だけを持つかで、受け付けられる操作や検索結果が異なる。

詳しく読む：[第1章 2.2節 ディレクトリパーティションとレプリカ](articles/01-domains-forests.md#ch01-partitions)

<a name="term-dn"></a>

### DN（識別名、Distinguished Name）
<!-- aliases: Distinguished Name | 識別名 @ domains-forests,schema,data-store,directory-search,ad-lds,domain-rename | DN -->

ディレクトリ内のオブジェクトを階層上の位置とともに示す名前。オブジェクトを移動したり、名前を変えたりすると DN も変わるため、同じオブジェクトを追跡するための `objectGUID` とは区別する。

詳しく読む：[第1章 2.4節 名前と識別子](articles/01-domains-forests.md#ch01-identifiers)

<a name="term-rdn"></a>

### RDN（相対識別名、Relative Distinguished Name）
<!-- aliases: Relative Distinguished Name | 相対識別名 | RDN -->

同じ親の下でオブジェクトを区別する名前。DN はオブジェクト自身の RDN と、その親から上へたどる名前を組み合わせて表す。

詳しく読む：[第1章 2.4.2節 DN、RDN、正規名](articles/01-domains-forests.md#ch01-identifiers-a6a90d0)

<a name="term-object-guid"></a>

### objectGUID（オブジェクトの GUID）
<!-- aliases: `objectGUID` | objectGUID -->

AD のオブジェクトを一意に識別する128ビットの GUID（Globally Unique Identifier、グローバル一意識別子）。DN が変わっても同じオブジェクトを追跡でき、アクセス判定に使う主体の SID とは役割が異なる。

詳しく読む：[第36章 2.3節 SID、GUID、名前、DN の比較](articles/36-security-identifiers.md#ch36-identity-comparison)

<a name="term-upn"></a>

### UPN（ユーザープリンシパル名、User Principal Name）
<!-- aliases: ユーザープリンシパル名 | ユーザー プリンシパル名 | User Principal Name | UPN -->

`利用者名@サフィックス` の形で表すユーザーのサインイン名。メールアドレスと同じ文字列にできるが、それだけで同じ属性を指すわけではない。

詳しく読む：[第1章 2.4節 名前と識別子](articles/01-domains-forests.md#ch01-identifiers)

<a name="term-schema"></a>

### スキーマ（Schema）
<!-- aliases: ADのスキーマ | AD DSのスキーマ | ディレクトリのスキーマ | スキーマ @ domains-forests,schema,data-store,database-32k-pages,dns-ad,dns,replication-overview,replication-model,replication-topology,operations-masters,global-catalog,directory-search,service-publication-spn,ad-lds,functional-levels,installation-promotion,virtualized-domain-controllers,recovery-recycle-bin,domain-rename,trusts,security-principals,managed-service-accounts,security-descriptors-acls,permissions,core-group-policy,folder-redirection,privileged-access,security-attacks-defense-tier-model,tier-model,post-compromise-forest-recovery,performance-resource-consumption,group-policy-preferences,windows-server-2025-migration | AD のスキーマ | AD DS のスキーマ -->

ディレクトリに置けるオブジェクトの種類（クラス）と属性を定める定義の集合。DC は作成や変更を受け付けるときに、属性の有無や値の型が定義に従っているかを検査する。

詳しく読む：[第2章 2.1節 スキーマの役割と全体像](articles/02-schema.md#ch02-schema-purpose)

<a name="term-rootdse"></a>

### rootDSE（Root DSA-specific Entry）
<!-- aliases: `rootDSE` | rootDSE -->

DN が空の特別な LDAP エントリ（DSA 固有エントリのルート）。接続先のサーバーが保持する名前付けコンテキストや、対応する LDAP の制御などを認証前でも取得できる。

詳しく読む：[第3章 2.3節 rootDSE と LDAP の操作](articles/03-data-store.md#ch03-rootdse-and-ldap)

<a name="term-dsa"></a>

### DSA（Directory System Agent）
<!-- aliases: Directory System Agent | DSA @ data-store,replication-model,directory-search,performance-resource-consumption -->

DC の `lsass.exe` 内で LDAP や複製の要求を受け付け、スキーマ検証やアクセス制御を行って下の ESE データベース層へ仲介する処理層。

詳しく読む：[第3章 2.1.2節 DSA、データベース層、ESE の分担](articles/03-data-store.md#ch03-store-layers-9ff5c15)

<a name="term-ese"></a>

### ESE（Extensible Storage Engine）
<!-- aliases: Extensible Storage Engine | ESE -->

AD DS のデータベースを管理するエンジン。ページ、インデックス、トランザクション、ログを扱い、正常に停止できなかった後はログを使ってデータベースを回復する。

詳しく読む：[第3章 2.1.2節 DSA、データベース層、ESE の分担](articles/03-data-store.md#ch03-store-layers-9ff5c15)

<a name="term-ntds-dit"></a>

### ntds.dit
<!-- aliases: `ntds.dit` | ntds.dit -->

各 DC が保持するディレクトリデータを保存するデータベースファイル。DC が持つレプリカの内容が入り、SYSVOL のファイルはここには入らない。

詳しく読む：[第3章 2.7.4節 データベースのフォルダーにあるファイル](articles/03-data-store.md#ch03-log-and-checkpoint-c377301)

<a name="term-dnt"></a>

### DNT（Distinguished Name Tag）
<!-- aliases: Distinguished Name Tag | DNT -->

各 DC のデータベース（`ntds.dit`）内でオブジェクトの行ごとに割り当てられる内部の整数識別子。ほかの DC へは複製されず、LDAP の識別名（DN）とは別の値として扱われる。

詳しく読む：[第3章 3.1.1節 データ表、リンク表、SD 表](articles/03-data-store.md#ch03-tables-and-pages-29b958e)

<a name="term-directory-index"></a>

### LDAP 検索のインデックス
<!-- aliases: 検索インデックス | 検索索引 | インデックス @ schema,data-store,directory-search,performance-resource-consumption | 索引 @ schema,data-store,directory-search,performance-resource-consumption -->

検索条件に合う候補をデータベースから効率よく探すための構造。属性にインデックスがあっても、検索条件によっては使われない。

詳しく読む：[第17章 3.2節 インデックスと検索計画](articles/17-directory-search.md#ch17-search-plans)

<a name="term-32kb-pages"></a>

### 32KB データベースページ
<!-- aliases: 32KBデータベースページ | 32KB データベース ページ | 32KBページ | 32KB ページ | 32KBのデータベースページ | 32KBのページ | 32KB データベースページ | 32KB のデータベースページ | 32KB のページ -->

Windows Server 2025 の AD DS に加わったデータベースのページ形式。任意機能を使うと、オブジェクトに保存できるデータの制約が一部緩和されるが、LDAP が一度に返せる件数は別の制限で決まる。

詳しく読む：[第4章 2.1節 ESE のページと 32KB ページの任意機能](articles/04-database-32k-pages.md#ch04-page-size-and-feature)

<a name="term-ad-lds"></a>

### AD LDS（Active Directory Lightweight Directory Services）
<!-- aliases: Active Directory Lightweight Directory Services | AD LDS -->

アプリケーション向けの LDAP ディレクトリサービス。Windows のドメインを提供せず、1台のサーバー上でポートやデータベースを分けて複数のインスタンスを動かせる。

詳しく読む：[第21章 2.1節 AD LDS の位置付けと構成の単位](articles/21-ad-lds.md#ch21-lds-role)

## 名前解決・時刻・RPC

<a name="term-dns"></a>

### DNS（Domain Name System）
<!-- aliases: Domain Name System | DNS -->

名前に対応する情報を階層的に管理し、問い合わせに答える仕組み。AD DS ではホスト名から IP アドレスを引くだけでなく、必要な DC やサービスを探すときにも使う。

詳しく読む：[第6章 2.1節 DNS の役割と名前空間](articles/06-dns.md#ch06-dns-namespace)

<a name="term-srv"></a>

### SRV レコード（Service Record）
<!-- aliases: SRVレコード | SRV レコード | SRV -->

サービスの接続先となるホストとポートを示す DNS レコード。Windows クライアントは探している DC の役割やサイトに応じた名前に問い合わせる。

詳しく読む：[第5章 2.3節 DC が登録するレコード](articles/05-dns-ad.md#ch05-dc-records)

<a name="term-dns-ttl"></a>

### TTL（Time to Live、DNS のキャッシュ時間）
<!-- aliases: Time to Live @ dns-ad,dns | TTL @ dns-ad,dns -->

DNS の応答をキャッシュしておける時間。権威 DNS サーバーでレコードを更新した後も、以前の応答のキャッシュが有効な間は、その応答が使われることがある。

詳しく読む：[第6章 2.4節 再帰問い合わせとキャッシュ](articles/06-dns.md#ch06-recursion-cache)

<a name="term-negative-dns-cache"></a>

### DNS の負のキャッシュ（Negative Caching）
<!-- aliases: DNSの負のキャッシュ | 負のキャッシュ @ dns,dns-ad,troubleshooting-diagnostics | ネガティブキャッシュ @ dns,dns-ad,troubleshooting-diagnostics | DNS の負のキャッシュ -->

名前や指定した型のレコードが存在しないという応答を、一定時間保持する仕組み。レコードを追加した直後も以前の否定応答が残り、クライアントからまだ見えないことがある。

詳しく読む：[第6章 2.4.5節 負のキャッシュの範囲と寿命](articles/06-dns.md#ch06-recursion-cache-f5f0367)

<a name="term-ad-integrated-zone"></a>

### AD 統合ゾーン（AD-integrated DNS zone）
<!-- aliases: AD統合DNSゾーン | AD統合ゾーン | AD 統合ゾーン | ADに統合したDNSゾーン | AD統合DNS | AD 統合 DNS ゾーン | AD に統合した DNS ゾーン | AD 統合 DNS -->

DNS レコードを AD DS に保存するゾーン。ゾーンのデータは設定した範囲に AD DS のディレクトリ複製で届く。

詳しく読む：[第5章 2.2節 AD 統合ゾーンへの DNS データの格納](articles/05-dns-ad.md#ch05-ad-zone-storage)

<a name="term-secure-dynamic-update"></a>

### セキュリティで保護された動的更新（Secure Dynamic Update）
<!-- aliases: セキュリティで保護された動的更新 | セキュアな動的更新 | セキュア動的更新 | セキュア更新 | Secure Dynamic Update -->

認証された主体だけが、与えられた権限の範囲で DNS レコードを追加・変更できる更新方式。どの DNS サーバーに更新が届くかはゾーンの複製範囲で別に決まる。

詳しく読む：[第6章 2.8節 動的更新](articles/06-dns.md#ch06-dynamic-update)

<a name="term-dnssec"></a>

### DNSSEC（DNS Security Extensions）
<!-- aliases: DNSSEC -->

DNS データに署名し、応答が正当なゾーンのデータで改ざんされていないかを検証する仕組み。問い合わせの内容を暗号化する仕組みではない。

詳しく読む：[第6章 3.3節 DNSSEC](articles/06-dns.md#ch06-dnssec)

<a name="term-dc-locator"></a>

### DC Locator（DC ロケーター）
<!-- aliases: DC Locator | DCロケーター | DC ロケーター -->

Windows が要求に合う DC を選ぶ仕組み。DNS の SRV レコードから候補を見つけ、LDAP ping の応答で候補が提供する機能やサイトを調べる。

詳しく読む：[第5章 2.5節 DC Locator が DC を見つける流れ](articles/05-dns-ad.md#ch05-dc-locator)

<a name="term-ldap-ping"></a>

### LDAP ping（DC 探索での CLDAP 問い合わせ）
<!-- aliases: LDAP ping | LDAP Ping -->

DC Locator が候補の DC へ UDP 389 の Connectionless LDAP（CLDAP）で問い合わせ、その DC の機能やサイトの情報を得る処理。利用者の資格情報で接続する通常の LDAP バインドや、ICMP の ping とは異なる。

詳しく読む：[第5章 2.5節 DC Locator が DC を見つける流れ](articles/05-dns-ad.md#ch05-dc-locator)

<a name="term-netlogon"></a>

### Netlogon
<!-- aliases: Netlogonサービス | Netlogon サービス | Netlogon -->

ドメイン参加コンピューターのセキュアチャネル維持やパススルー認証、DC の DNS レコード登録を担う Windows のサービス。停止するとドメイン認証や DC 探索レコードの更新に影響する。

詳しく読む：[第5章 2.4節 Netlogon による登録と動的更新](articles/05-dns-ad.md#ch05-netlogon-registration)、[第25章 2.4節 Netlogon セキュアチャネルの確立と RPC シール強制](articles/25-domain-join-secure-channel.md#ch25-secure-channel)

<a name="term-w32time"></a>

### Windows Time（W32Time）
<!-- aliases: Windows Timeサービス | Windows Time サービス | Windows Time | W32Time -->

Windows の時刻同期サービス。ドメインの既定の構成では、メンバーが DC を時刻源にし、階層を上流へたどるとフォレストルートドメインの PDC エミュレーターに行き着く。

詳しく読む：[第7章 2.1節 Windows Time サービスの目的と AD での役割](articles/07-windows-time.md#ch07-time-in-ad)

<a name="term-ntp"></a>

### NTP（Network Time Protocol）
<!-- aliases: Network Time Protocol | NTP -->

ネットワーク越しに時刻を合わせるためのプロトコル。Windows Time は交換した時刻から通信の遅延と時計のずれを見積もり、採用した測定値に従って時計を補正する。

詳しく読む：[第7章 2.3節 時刻の測定と時計の補正](articles/07-windows-time.md#ch07-clock-discipline)

<a name="term-rpc"></a>

### RPC（Remote Procedure Call）
<!-- aliases: Remote Procedure Call | RPC -->

別のプロセスが提供する手続きを呼び出し、引数と結果をやり取りする仕組み。AD DS の複製や各種の管理処理は、それぞれ異なる RPC インターフェイスを使う。

詳しく読む：[第8章 2.1節 RPC の役割と構成要素](articles/08-rpc.md#ch08-rpc-components)

<a name="term-endpoint-mapper"></a>

### RPC エンドポイントマッパー（EPM、Endpoint Mapper）
<!-- aliases: RPCエンドポイントマッパー | RPC エンドポイント マッパー | エンドポイントマッパー | エンドポイント マッパー | Endpoint Mapper | EPM | RPC エンドポイントマッパー -->

要求された RPC インターフェイスの接続先ポートを案内する仕組み。動的な TCP エンドポイントを使う場合、TCP 135 でマッパーに問い合わせた後、返されたポートへ改めて接続する。

詳しく読む：[第8章 2.2節 バインディングとエンドポイントマッパー](articles/08-rpc.md#ch08-endpoint-binding)、[第9章 2.3節 RPC エンドポイントマッパーと動的ポート制御・静的固定](articles/09-network-firewall-architecture.md#ch09-basics-rpc-ports)

## ディレクトリと SYSVOL の複製

<a name="term-ad-replication"></a>

### AD DS のディレクトリ複製（Directory Replication）
<!-- aliases: ディレクトリ複製 | ディレクトリの複製 | AD DSの複製 | AD DS の複製 | AD複製 | ADの複製 | AD の複製 | AD 複製 -->

パーティションの変更を DC 間で伝える処理。受信側が変更を取りに行くため、1台の DC が書き込みを受け付けても、ほかの DC ですぐに同じ結果を読めるとは限らない。

詳しく読む：[第10章 2.1節 複製が必要な理由と DC ごとの時間差](articles/10-replication-overview.md#ch10-replica-consistency)

<a name="term-kcc"></a>

### KCC（Knowledge Consistency Checker）
<!-- aliases: Knowledge Consistency Checker | KCC -->

DC が保持するパーティションとサイトの構成から、ディレクトリ複製の経路を組み立てる処理。複製を受け取る側の DC に接続オブジェクトが作られる。

詳しく読む：[第12章 2.5節 KCC の動作](articles/12-replication-topology.md#ch12-kcc-processing)

<a name="term-istg"></a>

### ISTG（Inter-Site Topology Generator）
<!-- aliases: Inter-Site Topology Generator | ISTG -->

サイト間の複製経路を計算する、サイトごとの担当。担当 DC で KCC が動き、サイトをまたいで変更を受け取るための接続を構成する。

詳しく読む：[第12章 3.1節 サイト間のトポロジー](articles/12-replication-topology.md#ch12-intersite-graph)

<a name="term-site-link"></a>

### サイトリンク（Site Link）
<!-- aliases: サイトリンク | サイト リンク | Site Link -->

サイト間の複製経路を組み立てるための設定。コストは経路を選ぶ値、スケジュールは複製できる時間帯を示す。通信速度を測定した値ではない。

詳しく読む：[第12章 2.3節 サイトリンクとブリッジ](articles/12-replication-topology.md#ch12-site-links)

<a name="term-usn"></a>

### USN（Update Sequence Number、AD DS の更新番号）
<!-- aliases: Update Sequence Number @ data-store,replication-overview,replication-model,ad-lds,virtualized-domain-controllers | USN @ data-store,replication-overview,replication-model,ad-lds,virtualized-domain-controllers,recovery-recycle-bin,troubleshooting-diagnostics -->

各 DC がディレクトリに書き込んだ変更に割り当てる番号。DC ごとの値なので、別の DC と数字の大小を比べても、どちらが新しいデータを持つかは分からない。

詳しく読む：[第11章 2.3.7節 USN（更新シーケンス番号）の意味](articles/11-replication-model.md#ch11-usn)

<a name="term-invocation-id"></a>

### invocation ID（データベースの世代の識別子）
<!-- aliases: `invocationID` | invocation ID | Invocation ID | invocationID -->

複製で使う、DC のデータベースの世代を示す識別子。発生元 USN と組み合わせることで、別の経路から届いた更新が同じ変更かどうかを見分けられる。

詳しく読む：[第11章 2.3.5節 DSA GUID と invocation ID](articles/11-replication-model.md#ch11-invocation-id)

<a name="term-high-watermark"></a>

### High-watermark（直接の複製元をどこまで読んだかの記録）
<!-- aliases: High-watermark | high-watermark | High Watermark -->

受信側の DC が直接の複製元からパーティションの変更をどこまで受け取ったかを示す記録。発生元ごとの把握状況を表す up-to-dateness vector とは用途が異なる。

詳しく読む：[第11章 2.4.1節 High-watermark による提供元ごとの進捗](articles/11-replication-model.md#ch11-high-watermark)

<a name="term-utd-vector"></a>

### up-to-dateness vector（UTD ベクトル）
<!-- aliases: up-to-dateness vector | Up-to-dateness vector | Up-to-Dateness Vector | UTDベクトル | UTD ベクトル -->

変更をどの経路から受け取ったかにかかわらず、発生元ごとにどこまで把握しているかを示す記録。別経路からすでに届いた変更を再転送しないために使う。

詳しく読む：[第11章 2.4.2節 UTD ベクトルによる発生元ごとの既知範囲](articles/11-replication-model.md#ch11-utd-vector)

<a name="term-linked-value-replication"></a>

### リンク値複製（Linked Value Replication、LVR）
<!-- aliases: リンク値複製 | Linked Value Replication | LVR -->

グループのメンバーシップなど、リンク属性の値を1つずつ複製する仕組み。複数の DC で異なるメンバーを変更しても、属性の全体を上書きし合わずに反映できる。

詳しく読む：[第11章 2.6.2節 リンク値複製（LVR）による値ごとの追跡](articles/11-replication-model.md#ch11-lvr-values)

<a name="term-lingering-object"></a>

### 残留オブジェクト（Lingering Object）
<!-- aliases: 残留オブジェクト | lingering object | Lingering Object -->

削除が伝わらないまま長期間切断され、ほかの DC で削除の記録が消えた後も一部の DC に残っているオブジェクト。ネットワークを復旧させるだけでは解消しない。

詳しく読む：[第11章 2.7.4節 残留オブジェクトの発生と複製の停止](articles/11-replication-model.md#ch11-lingering)

<a name="term-usn-rollback"></a>

### USN ロールバック（USN Rollback）
<!-- aliases: USNロールバック | USN ロールバック | USN Rollback -->

DC のデータベースを過去の状態へ戻した後、同じ世代で USN を再利用し、ほかの DC が新しい変更まで受信済みとみなしてしまう状態。

詳しく読む：[第11章 2.8.2節 USN ロールバック](articles/11-replication-model.md#ch11-usn-rollback)

<a name="term-sysvol"></a>

### SYSVOL
<!-- aliases: SYSVOL -->

DC が共有として公開するフォルダー。グループポリシーの設定ファイルやスクリプトを保存し、ファイルはディレクトリとは別に DFSR で複製する。

詳しく読む：[第13章 2.1節 SYSVOL の役割とディレクトリとは別の複製](articles/13-sysvol-dfsr.md#ch13-sysvol-role)

<a name="term-dfsr"></a>

### DFSR（DFS Replication、DFS レプリケーション）
<!-- aliases: DFS Replication | DFSレプリケーション | DFS レプリケーション | DFSR -->

ファイルをサーバー間で複製する Windows のサービス。現行の AD DS では SYSVOL のファイルを DC 間で同期し、ディレクトリオブジェクトは別の機構で複製する。

詳しく読む：[第13章 2.2節 DFSR の構成要素と AD DS の中の構成](articles/13-sysvol-dfsr.md#ch13-dfsr-configuration)

<a name="term-frs"></a>

### FRS（File Replication Service）
<!-- aliases: File Replication Service | FRS -->

旧環境で SYSVOL のファイルを複製していたサービス。Windows Server 2019 以降の DC を追加する前に DFSR への移行が必要で、FRS の復旧手順は DFSR には使えない。

詳しく読む：[第13章 2.7節 FRS の廃止と DFSR への移行](articles/13-sysvol-dfsr.md#ch13-frs-migration)

<a name="term-sysvol-authoritative-sync"></a>

### 権限のある同期・権限のない同期（SYSVOL の authoritative／non-authoritative synchronization）
<!-- aliases: 権限のある同期 | 権限のない同期 | authoritative synchronization | non-authoritative synchronization -->

DFSR で複製する SYSVOL を作り直す2つの方法です。権限のない同期は、1台の DC の SYSVOL をほかの DC から取り直します。権限のある同期は、基準に選んだ1台の DC の SYSVOL を、ドメインのほかの DC へ配り直します。FRS の BurFlags の D2 と D4 に当たり、AD DS の Authoritative Restore とは別の処理です。

詳しく読む：[第13章 2.6.2節 権限のない同期と権限のある同期](articles/13-sysvol-dfsr.md#ch13-initial-sync-recovery-be848a0)

## DC の役割と LDAP

<a name="term-fsmo"></a>

### FSMO（操作マスター、Flexible Single Master Operations）
<!-- aliases: Flexible Single Master Operations | 操作マスター | 操作 マスター | FSMO -->

複数の DC が独立に行うと競合する処理を、1台の DC に任せる仕組み。主要な5つの役割のうち2つはフォレストごと、3つはドメインごとに割り当てる。

詳しく読む：[第14章 2.1節 操作マスターの範囲と 5つの役割](articles/14-operations-masters.md#ch14-fsmo-role-scope)

<a name="term-schema-master"></a>

### スキーママスター（Schema Master）
<!-- aliases: スキーママスター | スキーマ マスター | Schema Master -->

フォレストに1つあり、スキーマの変更を受け付ける操作マスター。変更の内容はその後、ほかの DC へ複製される。

詳しく読む：[第14章 2.3節 フォレストの役割：スキーママスターとドメイン名前付けマスター](articles/14-operations-masters.md#ch14-forest-roles)

<a name="term-domain-naming-master"></a>

### ドメイン名前付けマスター（Domain Naming Master）
<!-- aliases: ドメイン名前付けマスター | ドメイン名前付け マスター | Domain Naming Master -->

フォレストに1つあり、ドメインの追加や削除など、フォレストの名前空間に関わる変更を調整する操作マスター。

詳しく読む：[第14章 2.3節 フォレストの役割：スキーママスターとドメイン名前付けマスター](articles/14-operations-masters.md#ch14-forest-roles)

<a name="term-pdc-emulator"></a>

### PDC エミュレーター（PDC Emulator、Primary Domain Controller Emulator）
<!-- aliases: PDCエミュレーター | PDC エミュレーター | PDC Emulator | PDC @ windows-time,operations-masters -->

ドメインに1つあり、変更直後のパスワードの確認やロックアウト、時刻同期などで使われる操作マスター。パスワードを書き込める唯一の DC という意味ではない。

詳しく読む：[第14章 2.5節 PDC エミュレーター](articles/14-operations-masters.md#ch14-pdc-emulator)

<a name="term-rid-master"></a>

### RID マスター（RID Master）
<!-- aliases: RIDマスター | RID マスター | RID Master -->

同じ RID を別々のアカウントに割り当てないように、書き込み可能な DC へ使用する番号の範囲を配る操作マスター。停止しても、各 DC に残りの範囲があれば既存のプールで作成を続けられる。

詳しく読む：[第14章 2.4節 RID マスター](articles/14-operations-masters.md#ch14-rid-master)

<a name="term-infrastructure-master"></a>

### インフラストラクチャマスター（Infrastructure Master）
<!-- aliases: インフラストラクチャマスター | インフラストラクチャ マスター | Infrastructure Master -->

別のドメインのオブジェクトを指す参照を更新する操作マスター。単一ドメインや、すべての DC がグローバルカタログを兼ねる場合など、その処理が不要な構成もある。

詳しく読む：[第14章 2.6節 インフラストラクチャマスター](articles/14-operations-masters.md#ch14-infrastructure-master)

<a name="term-gc"></a>

### GC（グローバルカタログ、Global Catalog）
<!-- aliases: グローバルカタログ | グローバル カタログ | Global Catalog | GC -->

部分属性セットで選んだ属性に限り、他ドメインのオブジェクトも保持する DC の役割。フォレスト全体を検索するときや、ログオン時にユニバーサルグループの所属を調べるときに使う。

詳しく読む：[第15章 2.1節 グローバルカタログの役割](articles/15-global-catalog.md#ch15-gc-purpose)

<a name="term-pas"></a>

### PAS（部分属性セット、Partial Attribute Set）
<!-- aliases: 部分属性セット | 部分属性 セット | Partial Attribute Set | PAS -->

グローバルカタログが他ドメインの部分レプリカに含める属性の集合。PAS にない属性が必要なら、対象ドメインの完全なレプリカを持つ DC へ問い合わせる。

詳しく読む：[第15章 2.2節 GC が持つデータ：部分レプリカと部分属性セット](articles/15-global-catalog.md#ch15-replicas-and-pas)

<a name="term-ldap"></a>

### LDAP（Lightweight Directory Access Protocol）
<!-- aliases: Lightweight Directory Access Protocol | LDAP -->

ディレクトリの情報を検索し、権限があれば追加・変更・削除も行うプロトコル。接続先、検索のベース DN、範囲、条件によって検索結果が変わる。

詳しく読む：[第17章 2.1節 検索の全体像と構成要素](articles/17-directory-search.md#ch17-search-workflow)

<a name="term-ldap-bind"></a>

### LDAP バインド（Bind）
<!-- aliases: LDAPバインド | LDAP バインド | バインド @ directory-search,ldap-security,ad-lds -->

LDAP 接続でクライアントの認証状態を設定する操作。どの主体として認証されたかと、その主体がどの属性や操作にアクセスできるかは別に判定する。

詳しく読む：[第17章 2.5節 接続とバインド](articles/17-directory-search.md#ch17-connection-bind)

<a name="term-ldap-referral"></a>

### LDAP リフェラル（Referral、参照）
<!-- aliases: LDAPリフェラル | LDAP リフェラル | リフェラル @ domains-forests,data-store,directory-search,ad-lds -->

接続先だけで要求を処理できないときに、LDAP サーバーが問い合わせ先を案内する応答。案内を受け取っても、自動で転送されるとは限らず、クライアントが追うかどうかを決める。

詳しく読む：[第17章 2.6節 リフェラルと名前付けコンテキスト](articles/17-directory-search.md#ch17-referrals)

<a name="term-ldap-paging"></a>

### LDAP ページング（Paged Results）
<!-- aliases: LDAPページング | LDAPのページング | ページング検索 | ページング @ database-32k-pages,directory-search | Paged Results | LDAP ページング | LDAP のページング -->

LDAP 検索で多数のオブジェクトが該当するときに、結果を複数回に分けて受け取る方法。1つの属性に複数ある値を分割して読む範囲取得とは別である。

詳しく読む：[第17章 2.9節 ページングと range retrieval](articles/17-directory-search.md#ch17-paging-and-range)

<a name="term-range-retrieval"></a>

### 範囲取得（range retrieval）
<!-- aliases: 属性値の分割取得 | 範囲取得 | range retrieval | Range Retrieval -->

グループのメンバーなど、1つの属性に多数ある値を範囲に分けて取得する方法。複数のオブジェクトを分割する LDAP ページングとは対象が異なる。

詳しく読む：[第17章 2.9節 ページングと range retrieval](articles/17-directory-search.md#ch17-paging-and-range)

<a name="term-ldap-signing"></a>

### LDAP 署名（LDAP Signing）
<!-- aliases: LDAP署名 | LDAP 署名 | LDAP Signing | LDAP signing -->

LDAP 通信でメッセージの改ざんを検出する保護。署名だけでは通信の内容は隠れない。内容を保護するには SASL の暗号化や TLS を使う。

詳しく読む：[第18章 2.3節 4つの保護層](articles/18-ldap-security.md#ch18-protection-layers)

<a name="term-ldaps"></a>

### LDAPS（LDAP over TLS）
<!-- aliases: LDAP over TLS | LDAPS -->

接続の開始時から TLS で保護する LDAP。平文の LDAP 接続を始めてから TLS へ切り替える StartTLS とは接続の始め方が異なる。

詳しく読む：[第18章 2.3.3節 TLS](articles/18-ldap-security.md#ch18-protection-layers-d1c18ec)

<a name="term-starttls"></a>

### StartTLS
<!-- aliases: `StartTLS` | StartTLS | STARTTLS -->

接続済みの LDAP セッションを TLS で保護された通信へ切り替える操作。LDAPS は接続の開始時から TLS を使うため、TLS を始める時点が異なる。

詳しく読む：[第18章 2.3節 4つの保護層](articles/18-ldap-security.md#ch18-protection-layers)

<a name="term-sasl"></a>

### SASL（Simple Authentication and Security Layer）
<!-- aliases: Simple Authentication and Security Layer | SASL -->

LDAP などで認証方式を選んで使うための枠組み。選んだ方式や設定によって、認証に加えてメッセージの署名や暗号化を行える。

詳しく読む：[第18章 2.2節 バインドの方式](articles/18-ldap-security.md#ch18-bind-methods)

<a name="term-ldap-channel-binding"></a>

### LDAP チャネルバインディング（CBT、Channel Binding Token）
<!-- aliases: LDAPチャネルバインディング | LDAP チャネルバインディング | チャネルバインディング @ ldap-security,directory-search,ad-lds,security-attacks-defense-tier-model,tier-model,troubleshooting-diagnostics,group-policy-preferences,windows-server-2025-migration | チャネル バインディング @ ldap-security,directory-search,ad-lds,security-attacks-defense-tier-model,tier-model,troubleshooting-diagnostics,group-policy-preferences,windows-server-2025-migration | Channel Binding Token | CBT -->

対応する LDAP の認証を、実際に使っている TLS 接続に結び付ける仕組み。CBT はその対応を確かめる情報で、TLS で通信を暗号化するだけでは検証されない。

詳しく読む：[第18章 2.4節 チャネルバインディング](articles/18-ldap-security.md#ch18-channel-binding)

<a name="term-scp"></a>

### SCP（サービス接続ポイント、Service Connection Point）
<!-- aliases: サービス接続ポイント | サービス接続 ポイント | Service Connection Point | SCP -->

サービスの場所や接続に使う情報をディレクトリに公開するためのオブジェクト。Kerberos がチケットを発行するときに使うサービスの名前（SPN）とは役割が異なる。

詳しく読む：[第20章 2.2節 サービス接続ポイント（SCP）](articles/20-service-publication-spn.md#ch20-service-connection-points)

<a name="term-spn"></a>

### SPN（サービスプリンシパル名、Service Principal Name）
<!-- aliases: サービスプリンシパル名 | サービス プリンシパル名 | Service Principal Name | SPN -->

Kerberos でサービスを指定する名前。チケットを発行する KDC は、要求された SPN を持つアカウントの鍵でチケットを保護する。

詳しく読む：[第20章 2.3節 SPN の形式と Kerberos での使われ方](articles/20-service-publication-spn.md#ch20-spn-and-tickets)

<a name="term-adws"></a>

### ADWS（Active Directory Web Services）
<!-- aliases: Active Directory Web Services | ADWS -->

PowerShell の ActiveDirectory モジュールや Active Directory 管理センター（ADAC）からの管理要求を TCP 9389 で受け取り、ローカルの AD DS や AD LDS へ変換するサービスです。LDAP ポートが到達可能でも、ADWS が停止している DC には PowerShell コマンドレットから接続できません。

詳しく読む：[第19章 2.1節 管理経路の分担と ADWS のローカル変換](articles/19-management-interfaces-adws.md#ch19-adws-architecture)

## 導入・信頼・回復

<a name="term-dfl"></a>

### DFL（ドメイン機能レベル、Domain Functional Level）
<!-- aliases: ドメイン機能レベル | ドメイン機能 レベル | Domain Functional Level | DFL -->

ドメインで使える AD DS の機能と、配置できる DC の OS バージョンを決める設定。DC の OS を更新しても、DFL は自動では上がらない。

詳しく読む：[第23章 2.2.3節 ドメイン機能レベルとフォレスト機能レベル](articles/23-functional-levels.md#ch23-dc-compatibility-ad2ba18)

<a name="term-ffl"></a>

### FFL（フォレスト機能レベル、Forest Functional Level）
<!-- aliases: フォレスト機能レベル | フォレスト機能 レベル | Forest Functional Level | FFL -->

フォレスト全体に適用する機能レベル。FFL は所属するどのドメインの DFL も超えられない。機能レベルの引き上げと任意機能の有効化は別の変更である。

詳しく読む：[第23章 2.2.3節 ドメイン機能レベルとフォレスト機能レベル](articles/23-functional-levels.md#ch23-dc-compatibility-ad2ba18)

<a name="term-dc-promotion"></a>

### DC への昇格（Promotion）
<!-- aliases: DCへの昇格 | DC への昇格 | DCの昇格 | DC の昇格 | 昇格 @ installation-promotion,group-policy-preferences,windows-server-2025-migration -->

サーバーを DC としてディレクトリに登録し、初期複製やサービスの準備を進める処理。AD DS の役割をインストールするだけでは、そのサーバーは DC にならない。

詳しく読む：[第24章 2.1節 役割の導入と昇格](articles/24-installation-promotion.md#ch24-role-and-promotion)

<a name="term-ifm"></a>

### IFM（Install From Media、メディアからのインストール）
<!-- aliases: Install From Media | IFM -->

既存の DC で用意したメディアを、新しい DC の初期データとして使う導入方法。初期複製の通信量を抑えられるが、既存の DC との通信は引き続き必要である。

詳しく読む：[第24章 2.5.15節 IFM による初期データの取得](articles/24-installation-promotion.md#ch24-directory-and-replicas-0ed7e51)

<a name="term-vm-generation-id"></a>

### VM-Generation ID
<!-- aliases: VM-Generation ID | VM Generation ID | VM-GenerationID -->

ハイパーバイザーがゲストへ知らせる仮想マシンの世代の識別子。対応する仮想 DC は値の変化を検知し、複製で使うデータベースの世代を切り替える。この保護はバックアップの代わりにはならない。

詳しく読む：[第26章 2.3節 VM-Generation ID の入力](articles/26-virtualized-domain-controllers.md#ch26-vm-generation-id)

<a name="term-ad-recycle-bin"></a>

### AD Recycle Bin（Active Directory のごみ箱）
<!-- aliases: Active Directory Recycle Bin | Active Directoryのごみ箱 | ADごみ箱 | AD Recycle Bin | Recycle Bin @ domains-forests,schema,data-store,replication-overview,replication-model,operations-masters,global-catalog,directory-search,functional-levels,virtualized-domain-controllers,recovery-recycle-bin,permissions,administrative-delegation,security-attacks-defense-tier-model,post-compromise-forest-recovery | Active Directory のごみ箱 | AD ごみ箱 -->

AD DS で削除したオブジェクトを、保持された属性やリンクとともに戻す任意機能。有効化の後に削除され、まだ削除済みオブジェクトとして保持されているものが対象になる。

詳しく読む：[第27章 2.2節 Recycle Bin を有効にする条件と不可逆性](articles/27-recovery-recycle-bin.md#ch27-recycle-bin-enablement)

<a name="term-system-state"></a>

### System State（システム状態）
<!-- aliases: System State | system state | システム状態バックアップ | システム状態のバックアップ -->

Windows のバックアップの単位。DC の System State には AD DS のデータや SYSVOL などが含まれる。回復に使うには、バックアップの有効期間と取得時点の状態の両方を考える必要がある。

詳しく読む：[第27章 2.5節 System State とフルサーバーバックアップ](articles/27-recovery-recycle-bin.md#ch27-system-state-backup)

<a name="term-nonauthoritative-restore"></a>

### Non-Authoritative Restore（権限のない復元）
<!-- aliases: Non-Authoritative Restore | Non-authoritative Restore | non-authoritative restore | nonauthoritative restore | 権限のない復元 | 非権威復元 | 非権威の復元 | 非権威ある復元 -->

バックアップから戻した DC が、ほかの正常な DC から変更を受け取って現在の状態に追いつく復元です。戻したデータを優先してほかの DC に伝える操作ではありません。

詳しく読む：[第27章 2.6節 Non-Authoritative Restore と Authoritative Restore](articles/27-recovery-recycle-bin.md#ch27-restore-authority)

<a name="term-authoritative-restore"></a>

### Authoritative Restore（権限のある復元）
<!-- aliases: Authoritative Restore | authoritative restore | 権限のある復元 | 権威復元 | 権威ある復元 | 権威のある復元 -->

AD DS で復元した対象のバージョンを引き上げ、新しい変更としてほかの DC へ伝える復元です。SYSVOL のファイルを基準の DC にそろえる操作は、DFSR の権限のある同期という別の処理です。

詳しく読む：[第27章 2.6節 Non-Authoritative Restore と Authoritative Restore](articles/27-recovery-recycle-bin.md#ch27-restore-authority)

<a name="term-dsrm"></a>

### DSRM（ディレクトリサービス復元モード、Directory Services Restore Mode）
<!-- aliases: Directory Services Restore Mode | ディレクトリサービス復元モード | ディレクトリ サービス復元モード | DSRM -->

DC で通常の AD DS を起動せず、復元などの保守作業を行う起動モード。ログオンにはドメインアカウントとは別の DSRM 用のパスワードを使う。

詳しく読む：[第27章 2.5節 System State とフルサーバーバックアップ](articles/27-recovery-recycle-bin.md#ch27-system-state-backup)

<a name="term-forest-recovery"></a>

### フォレスト回復（Forest Recovery）
<!-- aliases: フォレスト全体の回復 | フォレストの回復 | フォレスト回復 | Forest Recovery -->

広範な障害や侵害を受けた AD DS を、フォレスト単位で回復すること。バックアップから戻す場合は、隔離した環境で安全な時点のデータを使う。ディレクトリの復元とは別に、侵害で漏えいした資格情報や失われた信頼への対応が必要になる。

詳しく読む：[第27章 2.7節 フォレストの回復](articles/27-recovery-recycle-bin.md#ch27-forest-recovery)、[第66章 1.1節 稼働中の DC と複製を信頼できなくなる理由](articles/66-post-compromise-forest-recovery.md#ch66-recovery-trust)

<a name="term-domain-rename"></a>

### ドメイン名変更（Domain Rename）
<!-- aliases: ドメイン名変更 | ドメイン名の変更 | Domain Rename -->

ドメインの GUID と SID を保ったまま名前を変える仕組み。旧来の機構であり、現行の Microsoft アプリケーションではサポートされない。サインイン名だけなら UPN サフィックスの変更で足りる場合がある。

詳しく読む：[第28章 2.1節 名前変更の目的と代わりの手段](articles/28-domain-rename.md#ch28-rename-alternatives)

<a name="term-ad-trust"></a>

### AD の信頼関係（Trust）
<!-- aliases: ADの信頼関係 | 信頼関係 | 信頼 @ trusts | AD の信頼関係 -->

リソースを持つ側が相手側で認証された利用者を受け入れる関係。信頼があってもリソースのアクセス許可は付かず、利用者が何をできるかはリソース側が判定する。

詳しく読む：[第29章 2.1節 信頼が解決する問題と解決しない問題](articles/29-trusts.md#ch29-trust-purpose)

<a name="term-forest-trust"></a>

### フォレスト信頼（Forest Trust）
<!-- aliases: フォレスト信頼 | フォレスト 信頼 | Forest Trust -->

フォレストどうしで結ぶ信頼。両フォレスト内のドメインへは推移するが、相手が結んでいる第三のフォレストとの関係までは引き継がない。

詳しく読む：[第29章 2.4節 信頼の種類と推移性](articles/29-trusts.md#ch29-trust-types-and-transitivity)

<a name="term-sid-filtering"></a>

### SID フィルタリング（SID Filtering）
<!-- aliases: SIDフィルタリング | SID フィルタリング | SID Filtering | SID filtering -->

信頼の境界を通ってきた認可情報から、その境界を越えて受け入れてはならない SID を除く処理。別ドメインへの移行で旧 SID を `sIDHistory` に残しても、境界を越えた先で旧 SID が使われるとは限らない。

詳しく読む：[第29章 3.1節 PAC と SID の受け入れ](articles/29-trusts.md#ch29-pac-and-sid-filtering)、[第75章 2.3節 sIDHistory・セキュリティ変換と SID フィルタリングの境界](articles/75-forest-restructuring-migration.md#ch75-sidhistory-and-filtering)

<a name="term-selective-authentication"></a>

### 選択的認証（Selective Authentication）
<!-- aliases: 選択的認証 | Selective Authentication | Selective authentication -->

信頼する側で、相手の利用者が認証できるコンピューターを個別に絞る設定。ファイルやアプリケーションを操作できるかは、その後にリソースのアクセス制御で決まる。

詳しく読む：[第29章 2.7節 選択的認証とリソース側の認可](articles/29-trusts.md#ch29-authentication-and-resource-access)

<a name="term-odj"></a>

### オフラインドメイン参加（Offline Domain Join）
<!-- aliases: オフラインドメイン参加 | オフライン ドメイン参加 | Offline Domain Join -->

DC に接続できる側でコンピューターアカウントとプロビジョニングデータを事前に作成し、ネットワーク未接続の端末へ適用してドメイン参加を完了させる方式です。プロビジョニングデータには機械アカウントの資格情報が含まれるため、受け渡し経路の保護が必要です。

詳しく読む：[第25章 2.3節 オフラインドメイン参加の仕組み](articles/25-domain-join-secure-channel.md#ch25-offline-join)

## 認証とアクセス制御

<a name="term-kerberos"></a>

### Kerberos
<!-- aliases: Kerberos -->

チケットを使って利用者やサービスの身元を確かめる認証プロトコル。クライアントは KDC から対象サービス用のチケットを取得し、そのサービスへ提示する。

詳しく読む：[第31章 2.1節 KDC、クライアント、サービスと鍵](articles/31-kerberos.md#ch31-kerberos-roles)

<a name="term-kdc"></a>

### KDC（キー配布センター、Key Distribution Center）
<!-- aliases: Key Distribution Center | キー配布センター | 鍵配布センター | KDC -->

Kerberos のチケットを発行する役割。AD DS では DC で動作し、最初の認証で使う TGT と、接続先のサービスに提示するサービスチケットを発行する。

詳しく読む：[第31章 2.1節 KDC、クライアント、サービスと鍵](articles/31-kerberos.md#ch31-kerberos-roles)

<a name="term-tgt"></a>

### TGT（Ticket-Granting Ticket）
<!-- aliases: Ticket-Granting Ticket | Ticket Granting Ticket | TGT -->

クライアントが KDC に提示し、サービスチケットを得るために使うチケット。サービスへの接続には TGT ではなく対象のサービス用に発行されたチケットを使う。

詳しく読む：[第31章 3.2.4節 TGT](articles/31-kerberos.md#ch31-ticket-structure-and-lifetime-655caf7)

<a name="term-service-ticket"></a>

### サービスチケット（Service Ticket）
<!-- aliases: サービスチケット | サービス チケット | Service Ticket -->

あるサービスへの接続に使う Kerberos チケット。クライアントはチケットと認証子をサービスへ提示し、サービスは自分の鍵でチケットを読み取る。

詳しく読む：[第31章 2.4節 TGS 交換とサービスチケットのキャッシュ](articles/31-kerberos.md#ch31-tgs-exchange)

<a name="term-pac"></a>

### PAC（Privilege Attribute Certificate）
<!-- aliases: Privilege Attribute Certificate | PAC @ trusts,kerberos,interactive-logon,security-principals,security-identifiers,access-tokens,certificate-account-mapping,managed-service-accounts,security-attacks-defense-tier-model,performance-resource-consumption,hybrid-identity-entra-connect -->

Windows の Kerberos チケットで、利用者とグループの SID などの認可情報を運ぶデータ。サービスはこの情報を利用できるが、最終的なアクセスの可否はリソース側で判定する。

詳しく読む：[第31章 2.7節 Active Directory の拡張：PAC と認可](articles/31-kerberos.md#ch31-pac-and-authorization)

<a name="term-pkinit"></a>

### PKINIT（Public Key Cryptography for Initial Authentication in Kerberos）
<!-- aliases: PKINIT -->

Kerberos の最初の認証で公開鍵暗号を使う仕組み。スマートカードなどを用いる場合に、KDC が証明書や鍵に基づいて利用者を認証する。その後にサービスチケットを得る流れは通常の Kerberos と同じである。

詳しく読む：[第59章 2.1節 RFC 4556 の PKINIT と Microsoft 拡張（MS-PKCA）の動作](articles/59-passwordless-public-key-auth.md#ch59-pkinit-flow)、[第31章 3.7節 拡張認証仕様（PKINIT・FAST・クレーム・User-to-user）](articles/31-kerberos.md#ch31-pkinit-fast-and-claims)

<a name="term-ntlm"></a>

### NTLM（NT LAN Manager）
<!-- aliases: NTLM認証 | NTLM 認証 | NTLM -->

Kerberos とは別の Windows の認証方式。ドメインアカウントの場合、リソースを持つサーバーが DC へ検証を依頼するパススルー認証がある。Kerberos とは確認する通信や記録が異なる。

詳しく読む：[第32章 2.1節 Windows の認証基盤での NTLM の位置](articles/32-ntlm-authentication.md#ch32-ntlm-position)

<a name="term-lsa"></a>

### LSA（Local Security Authority）
<!-- aliases: Local Security Authority | LSA -->

Windows がローカルのセキュリティポリシーを適用し、認証パッケージとともにログオンを処理する仕組み。ログオンが成立すると、ログオンセッションとトークンを作る。

詳しく読む：[第33章 2.2節 ログオンに関わる構成要素](articles/33-interactive-logon.md#ch33-logon-components)

<a name="term-lsass"></a>

### LSASS（Local Security Authority Subsystem Service）
<!-- aliases: `lsass.exe` | Local Security Authority Subsystem Service | lsass.exe | LSASS -->

LSA を実行する Windows のプロセス。DC ではディレクトリの検索、認証、複製の処理も同じプロセスで動くため、1つの処理の負荷が別の処理に影響することがある。

詳しく読む：[第33章 2.2節 ログオンに関わる構成要素](articles/33-interactive-logon.md#ch33-logon-components)、[第69章 2.1節 `lsass.exe` に集まる処理と ATQ のスレッド](articles/69-performance-resource-consumption.md#ch69-lsass-atq)

<a name="term-sam"></a>

### SAM（Security Accounts Manager）
<!-- aliases: Security Accounts Manager | Security Account Manager | SAM -->

ローカルのユーザーやグループを管理する Windows の仕組み。メンバーサーバーやクライアントのローカルアカウントは、そのコンピューターの SAM で照合する。ドメインのアカウントは AD DS にある。

詳しく読む：[第34章 2.1節 セキュリティプリンシパルと主体を保存する場所](articles/34-security-principals.md#ch34-principal-authorities)

<a name="term-security-principal"></a>

### セキュリティプリンシパル（Security Principal）
<!-- aliases: セキュリティプリンシパル | セキュリティ プリンシパル | Security Principal | security principal -->

ユーザー、コンピューター、セキュリティグループなど、SID で識別され、アクセス制御の対象となる主体。同名のローカルアカウントとドメインアカウントは別の主体である。

詳しく読む：[第34章 2.1節 セキュリティプリンシパルと主体を保存する場所](articles/34-security-principals.md#ch34-principal-authorities)

<a name="term-smsa"></a>

### sMSA（Standalone Managed Service Account）
<!-- aliases: Standalone Managed Service Account | sMSA -->

1台のホストで使う管理されたサービスアカウント。サービス用のパスワードの生成や更新を Windows が担う。複数のホストで共有する場合は gMSA と区別する。

詳しく読む：[第35章 2.2節 管理されたサービス アカウントの種類](articles/35-managed-service-accounts.md#ch35-managed-account-types)

<a name="term-gmsa"></a>

### gMSA（Group Managed Service Account）
<!-- aliases: Group Managed Service Account | gMSA -->

複数のホストで同じサービスアカウントを使える仕組み。DC がパスワードを計算し、取得を許可されたホストだけに返す。

詳しく読む：[第35章 2.3節 gMSA の仕組み](articles/35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)

<a name="term-dmsa"></a>

### dMSA（Delegated Managed Service Account）
<!-- aliases: Delegated Managed Service Account | dMSA -->

Windows Server 2025 で加わった管理対象のサービスアカウント。資格情報を使えるホストを制限し、既存のサービスアカウントから移行する仕組みを備える。

詳しく読む：[第35章 2.5節 dMSA の仕組み](articles/35-managed-service-accounts.md#ch35-dmsa-host-identity)

<a name="term-sid"></a>

### SID（セキュリティ識別子、Security Identifier）
<!-- aliases: セキュリティ識別子 | Security Identifier | SID -->

Windows がアクセスの判定などに使う主体の識別子。アカウントを同じ名前で作り直しても SID は異なり、旧 SID に与えたアクセス許可は自動では引き継がれない。

詳しく読む：[第36章 2.1節 名前ではなく SID を使う理由](articles/36-security-identifiers.md#ch36-sid-based-access)

<a name="term-sid-history"></a>

### sIDHistory（SID 履歴）
<!-- aliases: `sIDHistory` | `SIDHistory` | sIDHistory | SIDHistory | SID履歴 | SID 履歴 -->

ドメイン間で移行したアカウントなどに、移行前の SID を保持する属性。旧 SID に付けたアクセス許可を引き続き利用できるかは、リソース側のトークンにその SID が入るかどうかによる。

詳しく読む：[第75章 2.3節 sIDHistory・セキュリティ変換と SID フィルタリングの境界](articles/75-forest-restructuring-migration.md#ch75-sidhistory-and-filtering)、[第36章 2.4節 SIDHistory](articles/36-security-identifiers.md#ch36-sid-history)

<a name="term-rid"></a>

### RID（相対識別子、Relative Identifier）
<!-- aliases: Relative Identifier | 相対識別子 | RID -->

ドメインアカウントの SID の末尾にあり、そのドメイン内の主体を識別する番号。RID マスターは書き込み可能な DC ごとに異なる範囲の番号を配る。

詳しく読む：[第36章 2.2節 発行と RID 割り当て](articles/36-security-identifiers.md#ch36-rid-allocation)

<a name="term-access-token"></a>

### アクセストークン（Windows Access Token）
<!-- aliases: Windows Access Token | アクセストークン | アクセス トークン | access token @ access-tokens,interactive-logon,security-principals,security-descriptors-acls,permissions -->

Windows でプロセスやスレッドが誰として動くかを表すデータ。SID、グループ、特権などが入る。AD のグループ所属を変えても、実行中のプロセスのトークンは自動では作り直されない。

詳しく読む：[第37章 2.1節 アクセストークンとほかの「トークン」](articles/37-access-tokens.md#ch37-token-purpose)

<a name="term-acl"></a>

### ACL（アクセス制御リスト、Access Control List）
<!-- aliases: アクセス制御リスト | アクセス制御 リスト | Access Control List | ACL -->

対象の操作を誰に許可・拒否するか、どの操作を監査するかなどを記述する一覧。Windows ではアクセスの許可・拒否を扱う DACL と、監査などを扱う SACL を区別する。

詳しく読む：[第38章 2.2節 セキュリティ記述子の構造](articles/38-security-descriptors-acls.md#ch38-descriptor-fields)

<a name="term-dacl"></a>

### DACL（Discretionary Access Control List）
<!-- aliases: Discretionary Access Control List | DACL | 随意アクセス制御リスト | 随意 アクセス制御リスト -->

対象を誰が操作できるかを決める ACE の一覧。ACE を並び順に評価し、要求された操作に必要な権利がそろうかを判定する。

詳しく読む：[第38章 2.3節 DACL と SACL](articles/38-security-descriptors-acls.md#ch38-dacl-sacl)

<a name="term-sacl"></a>

### SACL（System Access Control List）
<!-- aliases: System Access Control List | SACL | システムアクセス制御リスト | システム アクセス制御リスト -->

対象のどの操作を監査するかなどを記録する一覧。アクセスの許可・拒否を決める DACL とは別であり、実際に監査イベントが記録されるかには監査ポリシーも関わる。

詳しく読む：[第38章 2.3節 DACL と SACL](articles/38-security-descriptors-acls.md#ch38-dacl-sacl)

<a name="term-ace"></a>

### ACE（アクセス制御エントリ、Access Control Entry）
<!-- aliases: アクセス制御エントリ | アクセス制御 エントリ | Access Control Entry | ACE -->

ACL を構成する1項目。主体の SID、対象となる権利、許可・拒否・監査などの種別、子へ継承する条件などを記録する。

詳しく読む：[第38章 2.4節 アクセス チェックの評価順序](articles/38-security-descriptors-acls.md#ch38-ace-evaluation)

<a name="term-effective-access"></a>

### 実効アクセス（Effective Access）
<!-- aliases: 実効アクセス | Effective Access -->

ある主体が指定の対象で実際に何を操作できるかという結果。たとえば SMB 経由でファイルにアクセスする場合は、共有と NTFS の両方の判定を通る必要がある。

詳しく読む：[第39章 2.3節 ACE の順序と実効アクセス](articles/39-permissions.md#ch39-effective-access)

<a name="term-adminsdholder"></a>

### AdminSDHolder
<!-- aliases: `AdminSDHolder` | AdminSDHolder -->

保護対象の管理アカウントやグループのアクセス制御のひな型を保持する AD オブジェクト。保護対象には、OU からの通常の継承による委任が届かない。

詳しく読む：[第41章 2.6節 OU の継承と保護されたアカウント](articles/41-administrative-delegation.md#ch41-protected-inheritance)

<a name="term-dac"></a>

### Dynamic Access Control（動的アクセス制御）
<!-- aliases: Dynamic Access Control | 動的アクセス制御 | 動的アクセス 制御 -->

セキュリティグループの SID だけでなく、ユーザーやデバイスの属性（クレーム）とファイル分類の条件を組み合わせてファイルサーバーへのアクセスを制御する仕組みです。条件式 ACE、中央アクセス規則、中央アクセスポリシー、Kerberos Armoring（FAST）と組み合わせて動作します。

詳しく読む：[第40章 1.2節](articles/40-claims-compound-auth-dac.md#ch40-architecture)

## グループポリシーと端末管理

<a name="term-group-policy"></a>

### グループポリシー（Group Policy）
<!-- aliases: グループポリシー | グループ ポリシー | Group Policy -->

ユーザーやコンピューターの設定をまとめて管理する仕組み。端末が適用対象の GPO を取得し、設定の種類に応じたクライアント側拡張が処理する。

詳しく読む：[第42章 2.1節 GPO の単位と管理・保存・適用の3つの領域](articles/42-core-group-policy.md#ch42-gp-purpose)

<a name="term-gpo"></a>

### GPO（グループポリシーオブジェクト、Group Policy Object）
<!-- aliases: グループポリシーオブジェクト | グループ ポリシー オブジェクト | Group Policy Object | GPO -->

グループポリシーの設定をまとめた単位。ドメインの GPO は AD DS の GPC と SYSVOL の GPT に分かれる。リンクの場所とフィルターで、どのユーザーやコンピューターに適用するかが決まる。

詳しく読む：[第42章 3.1節 GPO の名前、GPC、リンク](articles/42-core-group-policy.md#ch42-gpc-links)

<a name="term-gpc"></a>

### GPC（Group Policy Container）
<!-- aliases: Group Policy Container | GPC | グループポリシーコンテナー | グループ ポリシー コンテナー | グループポリシー コンテナー -->

GPO のうち AD DS のオブジェクトとして保存される部分。GPO のバージョンや SYSVOL にあるファイルの場所などを記録し、ディレクトリ複製で各 DC へ届く。

詳しく読む：[第42章 3.1節 GPO の名前、GPC、リンク](articles/42-core-group-policy.md#ch42-gpc-links)

<a name="term-gpt"></a>

### GPT（Group Policy Template）
<!-- aliases: Group Policy Template | グループポリシーテンプレート | グループ ポリシー テンプレート | グループポリシー テンプレート | GPT @ sysvol-dfsr,core-group-policy,gpmc,gpo-editor,rsop,administrative-templates,security-settings,scripts,software-installation,troubleshooting-diagnostics,group-policy-preferences,windows-server-2025-migration -->

GPO のうち SYSVOL に保存される設定ファイルの部分。GPC とは別に DFSR で複製されるため、編集後の内容が片方だけに届いていることがある。

詳しく読む：[第42章 3.2節 GPT の物理構造とバージョン](articles/42-core-group-policy.md#ch42-gpt-versions)

<a name="term-cse"></a>

### CSE（クライアント側拡張、Client-Side Extension）
<!-- aliases: Client-Side Extension | Client Side Extension | クライアント側拡張機能 | クライアント側拡張 | CSE -->

端末でグループポリシーの設定を処理する拡張機能。レジストリ、スクリプト、セキュリティ設定などで対応する拡張が異なり、反映される時点や適用をやめた後の動作も異なる。

詳しく読む：[第42章 2.6節 CSE の呼び出しと設定の消費](articles/42-core-group-policy.md#ch42-cse-processing)

<a name="term-gpmc"></a>

### GPMC（グループポリシー管理コンソール、Group Policy Management Console）
<!-- aliases: Group Policy Management Console | グループポリシー管理コンソール | グループ ポリシー管理コンソール | GPMC -->

GPO のリンク、委任、バックアップ、適用結果などを管理するコンソール。表示は接続先の DC の内容に基づく。端末への設定の適用は端末自身が行う。

詳しく読む：[第43章 2.1節 管理コンソールと配信基盤の違い](articles/43-gpmc.md#ch43-console-client)

<a name="term-gpo-editor"></a>

### GPO エディター（Group Policy Management Editor）
<!-- aliases: Group Policy Management Editor | GPOエディター | GPO エディター | グループポリシー管理エディター | グループ ポリシー管理エディター -->

GPO に何を保存するかを編集するツール。編集画面を閉じた時点と、対象端末がその設定を取得して反映した時点は同じとは限らない。

詳しく読む：[第44章 2.1節 GPO の設定を編集するツール](articles/44-gpo-editor.md#ch44-editor-purpose)

<a name="term-rsop"></a>

### RSoP（ポリシーの結果セット、Resultant Set of Policy）
<!-- aliases: Resultant Set of Policy | ポリシーの結果セット | RSoP | RSOP -->

どの GPO が適用対象になり、どの設定が優先されたかを示す情報。端末の処理記録を読む Results と、仮定の条件で計算する Modeling は区別する。

詳しく読む：[第45章 2.1節 RSoP が説明するもの](articles/45-rsop.md#ch45-rsop-purpose)

<a name="term-admx-adml"></a>

### ADMX と ADML（管理用テンプレート）
<!-- aliases: ADMX/ADML | ADMX／ADML | ADMXとADML | ADMX と ADML | 管理用テンプレート | 管理用 テンプレート | ADMX | ADML -->

グループポリシーの管理用テンプレートを構成する XML 形式の定義ファイル（`.admx`）と言語別表示リソースファイル（`.adml`）。端末に配布するレジストリ設定の値は、定義ファイルとは別に GPO の `Registry.pol` に保存する。

詳しく読む：[第46章 2.1節 設定の定義としての管理用テンプレート](articles/46-administrative-templates.md#ch46-template-purpose)

<a name="term-central-store"></a>

### 中央ストア（Central Store）
<!-- aliases: Central Store | 中央ストア | セントラルストア | セントラル ストア -->

複数の管理端末が共通の ADMX と ADML を使えるように、ドメインの SYSVOL に置くフォルダー。どの定義で設定を編集するかに関わり、端末が設定値を適用するための配布元ではない。

詳しく読む：[第46章 2.3節 Central Store とローカル定義](articles/46-administrative-templates.md#ch46-central-store)

<a name="term-registry-pol"></a>

### Registry.pol
<!-- aliases: `Registry.pol` | `registry.pol` | Registry.pol | registry.pol -->

GPO のレジストリ設定を保存するファイル。対応する ADMX が編集端末からなくなっても、ファイルに設定が残っていれば端末への適用は続きうる。

詳しく読む：[第46章 2.2節 定義から機能までの4つの段階](articles/46-administrative-templates.md#ch46-definition-to-feature)

<a name="term-advanced-audit-policy"></a>

### 高度な監査ポリシー（Advanced Audit Policy）
<!-- aliases: 高度な監査ポリシー | 高度な監査 | 高度監査 | Advanced Audit Policy Configuration | Advanced Audit Policy -->

Windows の監査を、基本監査より細かいサブカテゴリに分けて設定する仕組み。想定した監査が働いているかは、端末の実効設定と実際に記録されたイベントで確かめる。

詳しく読む：[第47章 2.8節 基本監査と高度な監査](articles/47-security-settings.md#ch47-audit-policy)

<a name="term-policy-scripts"></a>

### グループポリシーのスクリプト（Group Policy Scripts）
<!-- aliases: Group Policy Scripts | グループポリシーのScripts | グループポリシーのスクリプト | ログオンスクリプト @ scripts | ログオン スクリプト @ scripts | 起動スクリプト @ scripts | Scripts @ scripts | グループポリシーの Scripts -->

端末の起動、シャットダウン、ログオン、ログオフにスクリプトを関連付ける仕組み。GPO で登録を受け取る時点とコードの実行時点は異なり、実行するアカウントもイベントによって違う。

詳しく読む：[第48章 2.2節 4つのイベントと実行主体](articles/48-scripts.md#ch48-script-events)

<a name="term-gpsi"></a>

### GPSI（Group Policy Software Installation）
<!-- aliases: Group Policy Software Installation | GPSI -->

GPO を使って MSI パッケージをユーザーやコンピューターに割り当てたり、利用者から選べるように公開したりする仕組み。本体は SYSVOL に複製せず、端末が配布元の共有から取得する。

詳しく読む：[第49章 2.3節 登録情報とアプリケーション本体の2つの経路](articles/49-software-installation.md#ch49-registration-source)

<a name="term-applocker"></a>

### AppLocker
<!-- aliases: AppLocker -->

実行ファイルやスクリプトなどの種類ごとに、端末で何を実行できるかを制御する Windows の機能。規則の対象にユーザーやグループを指定できる。

詳しく読む：[第50章 2.3節 AppLocker の規則の評価と合成](articles/50-application-control.md#ch50-applocker-rules)

<a name="term-app-control"></a>

### App Control for Business（旧称 WDAC）
<!-- aliases: App Control for Business | Windows Defender Application Control | App Control | WDAC -->

デバイス全体で、どのコードの実行を許すかを制御する Windows の機能。ユーザーやグループを指定して規則を適用できる AppLocker とは、適用対象と強制する仕組みが異なる。

詳しく読む：[第50章 2.2節 App Control と AppLocker の対象と強制点](articles/50-application-control.md#ch50-enforcement-points)

<a name="term-folder-redirection"></a>

### フォルダーリダイレクト（Folder Redirection）
<!-- aliases: フォルダーリダイレクト | フォルダー リダイレクト | Folder Redirection -->

ドキュメントなどの既知フォルダーのパスを、共有などへ向ける仕組み。切り替えはサインイン時の処理で行われ、保存先を利用できるかは共有と NTFS のアクセス許可で決まる。

詳しく読む：[第51章 2.1節 フォルダーの場所を変える仕組み](articles/51-folder-redirection.md#ch51-known-folders)

<a name="term-offline-files"></a>

### オフラインファイル（Offline Files）
<!-- aliases: オフラインファイル | オフライン ファイル | Offline Files -->

ネットワーク共有のファイルを端末にキャッシュし、共有へ接続できない間も使えるようにする機能。調査では共有上の内容と、端末がキャッシュから返している内容を区別する。

詳しく読む：[第51章 2.7節 Offline Files のキャッシュと同期](articles/51-folder-redirection.md#ch51-offline-sync)

<a name="term-ipsec"></a>

### IPsec（Internet Protocol Security）
<!-- aliases: Internet Protocol Security | IPsec | IPSec -->

IP パケットの完全性や機密性を保護する仕組み。相手と保護の条件を合意することと、ファイアウォールがその通信を許可することは別の判定である。

詳しく読む：[第52章 2.1節 IPsec が提供する保護](articles/52-ipsec-policy.md#ch52-ipsec-protection)

<a name="term-nps"></a>

### NPS（ネットワークポリシーサーバー、Network Policy Server）
<!-- aliases: Network Policy Server | ネットワークポリシーサーバー | ネットワーク ポリシー サーバー | NPS -->

Windows Server で RADIUS の認証と接続の承認を扱う役割。無線接続ではアクセスポイントから受け取った要求をネットワークポリシーで判定する。GPO で端末へ無線プロファイルを配布する役割とは別である。

詳しく読む：[第53章 2.7節 NPS の役割と設置上の制約](articles/53-wireless-policy.md#ch53-nps-policy)

<a name="term-eap-tls"></a>

### EAP-TLS（Extensible Authentication Protocol-TLS）
<!-- aliases: EAP-TLS -->

TLS を使い、クライアントと認証サーバーが互いの証明書を検証する拡張認証プロトコル（EAP）の方式。無線プロファイル、信頼するルート証明書、クライアント証明書は別々に配布する。

詳しく読む：[第53章 2.4節 EAP-TLS の証明書検証](articles/53-wireless-policy.md#ch53-eap-tls-validation)

<a name="term-ie-mode"></a>

### IE モード（Internet Explorer mode）
<!-- aliases: Internet Explorer mode | Internet Explorer モード | IEモード | IE モード -->

Microsoft Edge で、指定したサイトを旧 Internet Explorer との互換性を保って開く機能。旧 Internet Explorer Maintenance（IEM）の設定を引き継ぐ仕組みではない。

詳しく読む：[第54章 2.7節 IE モード](articles/54-browser-policy.md#ch54-ie-mode)

<a name="term-pxe"></a>

### PXE（Preboot Execution Environment）
<!-- aliases: Preboot Execution Environment | PXE -->

端末がネットワークから起動コードを取得して起動する仕組み。起動後に OS イメージを展開する処理や、OS 導入後に端末を設定する処理とは別の段階である。

詳しく読む：[第55章 2.2節 現在のネットワーク OS 展開の段階](articles/55-network-deployment.md#ch55-pxe-winpe-flow)

<a name="term-wds"></a>

### WDS（Windows Deployment Services）
<!-- aliases: Windows Deployment Services | Windows 展開サービス | WDS -->

ネットワークから端末を起動し、展開用のブートイメージを提供する Windows Server の役割。カスタムイメージの PXE 起動と、OS のインストールメディアを使った展開では、サポートの条件が異なる。

詳しく読む：[第55章 3.2節 WDS のサポートの範囲と2026年の変更](articles/55-network-deployment.md#ch55-wds-support)

<a name="term-gpp"></a>

### GPP（グループポリシーの基本設定、Group Policy Preferences）
<!-- aliases: Group Policy Preferences | グループポリシーの基本設定 | グループ ポリシーの基本設定 | グループポリシー基本設定 | グループ ポリシー基本設定 | GPP | 基本設定 @ group-policy-preferences,windows-server-2025-migration -->

GPO を使い、レジストリの値やファイル、ドライブなどを作成・変更する仕組み。利用者による変更は一律には禁止しない。GPO の適用対象から外れても、既定では設定値が残る。

詳しく読む：[第56章 2.1節 ポリシーと基本設定の違い](articles/56-group-policy-preferences.md#ch56-policy-vs-preferences)

<a name="term-policy-csp"></a>

### Policy CSP（Policy Configuration Service Provider）
<!-- aliases: `Policy CSP` | Policy CSP -->

モバイルデバイス管理（MDM）が Windows のポリシーを構成するための設定項目を提供する構成サービスプロバイダー（CSP）。GPO と競合したときに MDM を優先する `MDMWinsOverGP` の対象は、Policy CSP のポリシーに限られる。

詳しく読む：[第56章 2.4節 グループ ポリシーと Intune を併用するときの競合](articles/56-group-policy-preferences.md#ch56-gpo-mdm-conflicts)

## 証明書と特権の保護

<a name="term-ad-cs"></a>

### AD CS（Active Directory Certificate Services）
<!-- aliases: Active Directory Certificate Services | Active Directory 証明書サービス | AD CS -->

証明書を発行・管理する Windows Server の役割。証明書を発行するかは認証局が判断し、発行した証明書を接続時に受け入れるかは利用側が別に判断する。

詳しく読む：[第57章 2.1節 証明書サービスの役割と CA の構成](articles/57-certificate-services.md#ch57-ca-architecture)

<a name="term-ca"></a>

### CA（認証局、Certification Authority）
<!-- aliases: Certification Authority | 認証局 @ certificate-services,certificate-account-mapping,wireless-policy,security-attacks-defense-tier-model,tier-model,post-compromise-forest-recovery,troubleshooting-diagnostics | CA -->

ポリシーに従って申請を審査し、証明書を発行する主体。発行済み証明書の失効を登録し、検証側が利用する失効情報を公開する。

詳しく読む：[第57章 2.1節 証明書サービスの役割と CA の構成](articles/57-certificate-services.md#ch57-ca-architecture)

<a name="term-certificate-template"></a>

### 証明書テンプレート（Certificate Template）
<!-- aliases: 証明書テンプレート | 証明書 テンプレート | Certificate Template -->

Enterprise CA で、証明書の用途、名前の作り方、申請できる主体などを定める設定。利用には、CA がそのテンプレートを読み取れて発行対象にしていることなども必要になる。

詳しく読む：[第57章 2.2節 証明書テンプレートと証明書の拡張](articles/57-certificate-services.md#ch57-certificate-templates)

<a name="term-crl"></a>

### CRL（証明書失効リスト、Certificate Revocation List）
<!-- aliases: Certificate Revocation List | 証明書失効リスト | 証明書失効 リスト | CRL -->

CA が公開する、失効した証明書の一覧。CA に失効を登録してから、検証側が新しい一覧を取得して失効を認識するまでには時間差がある。

詳しく読む：[第57章 2.6節 失効と CRL](articles/57-certificate-services.md#ch57-revocation-crl)

<a name="term-cdp"></a>

### CDP（CRL 配布ポイント、CRL Distribution Point）
<!-- aliases: CRL Distribution Point | CRL配布ポイント | CRL 配布ポイント | CDP -->

証明書の検証側に、CRL の取得先を知らせる項目。CA を移行した後も、発行済み証明書には発行時に記載した取得先が残る。

詳しく読む：[第57章 2.7節 OCSP と失効情報の公開先](articles/57-certificate-services.md#ch57-ocsp-publication)

<a name="term-ocsp"></a>

### OCSP（Online Certificate Status Protocol）
<!-- aliases: Online Certificate Status Protocol | OCSP -->

検証する証明書の失効状態を、応答を提供するサーバーに問い合わせるプロトコル。証明書チェーンを信頼できるかどうかは、失効状態とは別に判定する。

詳しく読む：[第57章 2.7節 OCSP と失効情報の公開先](articles/57-certificate-services.md#ch57-ocsp-publication)

<a name="term-strong-certificate-mapping"></a>

### 証明書の強い対応付け（Strong Certificate Mapping）
<!-- aliases: Strong Certificate Mapping | 強い証明書マッピング | 強い対応付け @ certificate-services,certificate-account-mapping,security-attacks-defense-tier-model,troubleshooting-diagnostics | 強いマッピング @ certificate-services,certificate-account-mapping -->

提示された証明書をどの AD アカウントとして認証するかを、SID 拡張などの根拠で決める仕組み。CA の署名を検証できたことや、証明書の名前が一致したことだけでは、この対応付けが成立したとはいえない。

詳しく読む：[第58章 2.1節 証明書の検証とアカウントの対応付け](articles/58-certificate-account-mapping.md#ch58-trust-and-mapping)

<a name="term-paw"></a>

### PAW（特権アクセスワークステーション、Privileged Access Workstation）
<!-- aliases: Privileged Access Workstation | 特権アクセス ワークステーション | 特権アクセスワークステーション | PAW -->

特権を使った管理作業の起点にする専用端末。一般の業務や閲覧に使う端末と分け、管理者の資格情報やセッションが信頼できない端末に置かれないようにする。

詳しく読む：[第60章 2.2節 クリーンソース（信頼できる起点）と PAW](articles/60-privileged-access.md#ch60-trusted-admin-workstations)

<a name="term-jit"></a>

### JIT（Just-in-Time、時間を限った権限付与）
<!-- aliases: Just-in-Time | Just In Time | JIT -->

必要な作業のために、決めた時間だけ管理権限を有効にする方法。どの操作を許すかを制限する JEA とは、制限する対象が異なる。

詳しく読む：[第60章 2.3節 JIT と JEA をどこへ使うか](articles/60-privileged-access.md#ch60-jit-jea)

<a name="term-jea"></a>

### JEA（Just Enough Administration）
<!-- aliases: Just Enough Administration | JEA -->

PowerShell の管理作業で、担当者が実行できるコマンドなどを必要な範囲に絞る仕組み。任せる操作を限定したいときに使う。

詳しく読む：[第60章 2.3節 JIT と JEA をどこへ使うか](articles/60-privileged-access.md#ch60-jit-jea)

<a name="term-protected-users"></a>

### Protected Users
<!-- aliases: `Protected Users` | Protected Users -->

メンバーが利用できる認証方式や資格情報の扱いを制限する AD のセキュリティグループ。管理者へ権限を付与するグループではない。制限が働く条件は、クライアントやドメインの構成にもよる。

詳しく読む：[第60章 2.4節 Protected Users の用途と境界](articles/60-privileged-access.md#ch60-protected-users)

<a name="term-windows-laps"></a>

### Windows LAPS（Windows Local Administrator Password Solution）
<!-- aliases: Windows Local Administrator Password Solution | Windows LAPS -->

デバイスごとのローカル管理者パスワードなどを生成し、保存・更新する Windows の機能。AD DS に暗号化して保存する場合、属性を読める権限とパスワードを復号できる権限は別である。

詳しく読む：[第61章 2.1節 Windows LAPS の仕組みと対応する環境](articles/61-windows-laps.md#ch61-laps-platform)

<a name="term-tier-model"></a>

### AD Tier モデル（AD Tier Model）
<!-- aliases: AD Tierモデル | AD Tier モデル | Tierモデル | Tier モデル | Tier Model | Tier 0 | Tier0 -->

どの範囲を管理できるかでアカウントや端末を層に分ける設計。最上位の Tier 0 には ID のコントロール プレーンを管理できる資産を置き、その資格情報を下位の端末へ持ち込まないようにする。

詳しく読む：[第64章 1.3節 Tier モデルとは：制御できる範囲で資産を Tier 0・Tier 1・Tier 2 に分ける](articles/64-tier-model.md#ch64-administrative-boundaries)

<a name="term-authentication-silo"></a>

### 認証ポリシーとサイロ（Authentication Policies and Silos）
<!-- aliases: 認証ポリシーとサイロ | 認証ポリシー サイロ | 認証ポリシーサイロ | Authentication Policy Silo | Authentication Policies and Silos -->

認証ポリシーは、KDC がチケットを発行するときに、アカウントの利用条件を判定するための設定。サイロは適用対象のアカウントをまとめる単位で、端末自身が行うログオンの拒否とは効く場所が異なる。

詳しく読む：[第40章 2.4節 認証ポリシーと認証ポリシーサイロ](articles/40-claims-compound-auth-dac.md#ch40-auth-policy-silos)、[第64章 3.2節 認証ポリシーとサイロによる KDC での制限](articles/64-tier-model.md#ch64-kdc-auth-silos)

<a name="term-wef"></a>

### WEF（Windows Event Forwarding）
<!-- aliases: Windows Event Forwarding | WEF -->

Windows で選択したイベントを収集サーバーへ転送する仕組み。元の端末でイベントが記録されていなければ、転送先にも現れない。

詳しく読む：[第62章 2.3節 検知を支える収集、イベント、相関](articles/62-security-attacks-defense-tier-model.md#ch62-detection-and-correlation)

<a name="term-whfb"></a>

### Windows Hello for Business
<!-- aliases: Windows Hello for Business -->

端末の TPM などで保護した秘密鍵と生体認証または PIN を組み合わせ、パスワードを使わずに AD DS や Microsoft Entra ID へ認証する公開鍵ベースの資格情報です。オンプレミスのリソースへの Kerberos 認証には、Key Trust、Certificate Trust、Cloud Kerberos Trust のいずれかの信頼モデルを使います。

詳しく読む：[第59章 2.3節 Windows Hello for Business の Key Trust と msDS-KeyCredentialLink](articles/59-passwordless-public-key-auth.md#ch59-whfb-key-trust)、[第59章 2.4節 Cloud Kerberos Trust による WHfB と FIDO2 セキュリティ キーの統一](articles/59-passwordless-public-key-auth.md#ch59-cloud-kerberos-fido2)

## 性能・診断・ハイブリッド ID

<a name="term-atq"></a>

### ATQ（Asynchronous Thread Queue）
<!-- aliases: Asynchronous Thread Queue | ATQ -->

DC でネットワークから受け取った LDAP などの要求を処理するためのスレッドの仕組み。処理が追いつかないと、要求がキューで待つ時間が増えることがある。

詳しく読む：[第69章 2.1節 `lsass.exe` に集まる処理と ATQ のスレッド](articles/69-performance-resource-consumption.md#ch69-lsass-atq)

<a name="term-ldap-event-1644"></a>

### LDAP 検索のイベント 1644
<!-- aliases: LDAPのイベント1644 | LDAPイベント1644 | イベント1644 | イベント 1644 | Event 1644 | LDAP のイベント 1644 | LDAP イベント 1644 -->

診断ログの設定としきい値に応じて、DC の LDAP 検索について記録するイベント。調べた数と返した数、使ったインデックスを比べると、応答件数だけでは分からない負荷を調べられる。

詳しく読む：[第69章 3.2節 イベント 1644 による高負荷検索の特定](articles/69-performance-resource-consumption.md#ch69-ldap-event-1644)

<a name="term-netlogon-secure-channel"></a>

### Netlogon セキュアチャネル（Secure Channel）
<!-- aliases: Netlogonセキュアチャネル | Netlogon セキュアチャネル | セキュアチャネル | セキュア チャネル | Secure Channel -->

ドメインに参加したコンピューターなどが、共有する資格情報を使って DC との通信を保護する経路。DNS で DC を見つけられても、この経路で通信できるとは限らない。

詳しく読む：[第25章 2.4節 Netlogon セキュアチャネルの確立と RPC シール強制](articles/25-domain-join-secure-channel.md#ch25-secure-channel)、[第70章 3.4節 GC 未到達とセキュアチャネル破損の切り分け](articles/70-troubleshooting-diagnostics.md#ch70-logon-secure-channel)

<a name="term-entra-id"></a>

### Microsoft Entra ID
<!-- aliases: Microsoft Entra ID | Entra ID -->

Microsoft が提供するクラウドベースの ID およびアクセス管理基盤。AD DS とはデータの構造や認証のプロトコルが異なるため、併用する構成ではオブジェクトの同期とサインインの認証を別々に設計する。

詳しく読む：[第73章 2.1節 AD DS と Microsoft Entra ID の違い](articles/73-hybrid-identity-entra-connect.md#ch73-directory-boundary)

<a name="term-entra-connect-sync"></a>

### Microsoft Entra Connect Sync
<!-- aliases: Microsoft Entra Connect Sync | Entra Connect Sync | Microsoft Entra Connect | Entra Connect -->

オンプレミス側の同期サーバーで AD DS と Microsoft Entra ID のオブジェクトを対応付けて同期する仕組み。同期を担うサーバーや権限を持つコネクタアカウントは、待機系も含めて保護する。

詳しく読む：[第73章 2.2節 Entra Connect Sync と Entra Cloud Sync の同期の仕組み](articles/73-hybrid-identity-entra-connect.md#ch73-connect-sync-flow)

<a name="term-entra-cloud-sync"></a>

### Microsoft Entra Cloud Sync
<!-- aliases: Microsoft Entra Cloud Sync | Entra Cloud Sync | Cloud Sync @ hybrid-identity-entra-connect -->

クラウド側で同期の処理を行い、オンプレミス側のエージェントを使って AD DS と連携する方式。オンプレミスのサーバーが同期処理を担う Entra Connect Sync とは役割の配置が異なる。

詳しく読む：[第73章 2.2.2節 Microsoft Entra Cloud Sync との違い](articles/73-hybrid-identity-entra-connect.md#ch73-connect-sync-flow-471d61b)

<a name="term-source-anchor"></a>

### sourceAnchor
<!-- aliases: `sourceAnchor` | sourceAnchor -->

AD DS と Microsoft Entra ID で、同じユーザーに対応するオブジェクトを結び付ける識別値。表示名やサインイン名とは別の値を使う。

詳しく読む：[第73章 2.3節 sourceAnchor によるアカウントの対応付け](articles/73-hybrid-identity-entra-connect.md#ch73-source-anchor)

<a name="term-phs"></a>

### PHS（パスワードハッシュ同期、Password Hash Synchronization）
<!-- aliases: Password Hash Synchronization | Password Hash Sync | パスワードハッシュ同期 | パスワード ハッシュ同期 | PHS -->

AD DS のパスワードハッシュからさらに変換した値を Microsoft Entra ID に同期する方式。クラウドのサインイン時にオンプレミスの DC へ照合を依頼する方式とは異なる。

詳しく読む：[第73章 2.4節 クラウドへのサインインの方式とパスワードハッシュ同期](articles/73-hybrid-identity-entra-connect.md#ch73-cloud-sign-in)

<a name="term-cloud-kerberos-trust"></a>

### Cloud Kerberos Trust（クラウド Kerberos 信頼）
<!-- aliases: Cloud Kerberos Trust | クラウドKerberos信頼 | クラウド Kerberos 信頼 -->

クラウドで認証した端末や利用者が、オンプレミスのリソースへ Kerberos でアクセスするための方式。クライアントは Microsoft Entra ID から受け取った部分 TGT を、書き込み可能な DC で完全な TGT に交換する。

詳しく読む：[第73章 2.6節 Cloud Kerberos Trust によるオンプレミスのリソースへのアクセス](articles/73-hybrid-identity-entra-connect.md#ch73-cloud-kerberos-trust)

<a name="term-sssd"></a>

### System Security Services Daemon（SSSD）
<!-- aliases: System Security Services Daemon | SSSD -->

Linux 端末で AD DS や LDAP・Kerberos との認証、ID マッピング、オフラインキャッシュ、GPO によるアクセス制御を統合して担うデーモンです。NSS と PAM を介して AD のユーザーとグループを Linux のアカウントとして解決します。

詳しく読む：[第72章 2.2節 Linux ドメイン参加スタックと SSSD の役割](articles/72-non-windows-integration.md#ch72-linux-join-stack)

<a name="term-keytab"></a>

### keytab
<!-- aliases: keytab | キータブ -->

非 Windows 環境のホストやサービスが、パスワードを対話入力せずに Kerberos 認証やサービスチケットの復号を行うための長期鍵を格納するファイルです。プリンシパル名・暗号化方式・鍵バージョン番号（KVNO）が AD 側と一致しないと認証が失敗します。

詳しく読む：[第72章 2.4節 サービス用 keytab の仕組みと生成ツールの違い](articles/72-non-windows-integration.md#ch72-service-keytab)
