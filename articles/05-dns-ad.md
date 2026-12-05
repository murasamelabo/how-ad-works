# DNS による Active Directory サポートの仕組み

[前の章：第4章](04-database-32k-pages.md)｜[目次](../README.md#章一覧)｜[次の章：第6章](06-dns.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）であり、Windows Server 2016／2019／2022 との違いはドメインコントローラーの OS、機能レベル、クライアント OS、適用ポリシーを分けて記述します。本文中のドメイン名や IP アドレスは仕組みを説明するための架空の例です。

<a id="ch05-key-points" name="ch05-key-points"></a>

**この章のキーポイント**

- AD は、標準の [Domain Name System](../GLOSSARY.md#term-dns)（DNS）による [SRV レコード](../GLOSSARY.md#term-srv)探索と、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）を使う [LDAP ping](../GLOSSARY.md#term-ldap-ping) を組み合わせて、候補となる[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）の役割・稼働状態・[サイト](../GLOSSARY.md#term-ad-site)を確かめます。これにより、ブロードキャストが使えない広域ネットワーク（WAN）でも動的に DC を見つけられます。
- DC は提供するサービスや所属サイトに応じて DNS に SRV レコードを登録します。ホスト名の名前解決ができても、役割やサイトを指定した DC の探索が成功するとは限りません。
- [DC Locator](../GLOSSARY.md#term-dc-locator) は DNS の応答から候補を見つけ、LDAP ping の応答で候補の機能やサイトを確かめます。DNS にレコードがあっても、クライアントがその DC を選べるとは限りません。
- [AD 統合ゾーン](../GLOSSARY.md#term-ad-integrated-zone)のデータは [AD DS](../GLOSSARY.md#term-ad-ds) で複製されます。レコードの登録、別の DNS サーバーへの複製、クライアントからの名前解決は別々の段階なので、段階ごとに確かめます。

**目次**

- [1. 概要：DNS による Active Directory サポートとは何か、標準の DNS と AD 統合ゾーンのメリット](#ch05-overview)
  - [1.1 DNS による Active Directory サポートとは何か](#ch05-overview-5d13adc)
  - [1.2 標準の DNS と AD 統合ゾーンで DC を探す方式が解決する課題](#ch05-overview-a47c504)
  - [1.3 全体像](#ch05-overview-9b3228e)
- [2. 基本：DNS による Active Directory サポートを成り立たせる仕組み](#ch05-basics)
  - [2.1 AD が DNS で扱う対象と役割分担](#ch05-dns-for-ad)
  - [2.2 AD 統合ゾーンへの DNS データの格納](#ch05-ad-zone-storage)
  - [2.3 DC が登録するレコード](#ch05-dc-records)
  - [2.4 Netlogon による登録と動的更新](#ch05-netlogon-registration)
  - [2.5 DC Locator が DC を見つける流れ](#ch05-dc-locator)
  - [2.6 サイトの判定と最寄りの DC](#ch05-site-selection)
  - [2.7 名前空間の設計](#ch05-namespace-design)
  - [2.8 通信のポートと接続の保護](#ch05-ports-and-protection)
  - [2.9 状態の確認に使う値とコマンド](#ch05-observations)
- [3. 詳細：DNS による Active Directory サポートを支える内部の構造と仕様](#ch05-details)
  - [3.1 名前ごとのオブジェクトとレコードごとの値](#ch05-ad-zone-storage-6dbb76f)
  - [3.2 NetBIOS 名による探索と短い名前の対応付け](#ch05-flat-name-discovery)
  - [3.3 Windows Server 2025 の変更点](#ch05-version-differences)
  - [3.4 設定値・既定値・上限の一覧](#ch05-settings-limits)
- [4. 実機で確かめる：DC 登録・探索パケット・サイト判定・障害切り分け](#ch05-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch05-ho-tools)
  - [4.2 サイトごとの SRV レコードとサイトのカバーを確認する](#ch05-screen-verify-05-09-a-section)
  - [4.3 DC Locator の探索パケットを確認する](#ch05-observe-dc-locator)
  - [4.4 短い名前による探索のパケットを確認する](#ch05-observe-shortname-discovery)
  - [4.5 SRV 削除と Netlogon による再登録を確認する](#ch05-observe-netlogon-registration)
  - [4.6 サブネット未登録時のサイト判定を確認する](#ch05-observe-site-selection)
  - [4.7 DC 探索の障害箇所を確認する](#ch05-diagnosis)
- [まとめ](#ch05-summary)
- [参考資料](#ch05-references)

<a id="ch05-overview" name="ch05-overview"></a>

## 1. 概要：DNS による Active Directory サポートとは何か、標準の DNS と AD 統合ゾーンのメリット

<a id="ch05-overview-5d13adc" name="ch05-overview-5d13adc"></a>

### 1.1 DNS による Active Directory サポートとは何か

ドメインと[フォレスト](../GLOSSARY.md#term-forest)の構造やデータストアが正しく構築されていても（[第1章](01-domains-forests.md#ch01-overview)、[第4章](04-database-32k-pages.md#ch04-overview)）、クライアントやメンバーサーバーがネットワーク上で適切な DC を見つけられなければ、ログオンもディレクトリ検索も始まりません。Active Directory は、標準の DNS プロトコル（SRV レコードによるサービス探索と動的更新）を使い、DC が自身の役割とサイトを自動登録し、ゾーンを AD DS 内部で複製・保護し、クライアントが DNS と LDAP を組み合わせて最寄りの DC を選ぶ仕組みを備えています[[1]](#ch05-ref-1)[[2]](#ch05-ref-2)。

DNS による Active Directory サポートには、次の4つの特徴があります[[1]](#ch05-ref-1)[[2]](#ch05-ref-2)[[34]](#ch05-ref-34)。

| 特徴 | 内容 |
| --- | --- |
| 役割・サイト別の自動広告 | 各 DC の [Netlogon](../GLOSSARY.md#term-netlogon) が、DC・[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）・[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）・プライマリドメインコントローラー（PDC）エミュレーター・所属サイトごとの SRV レコードと、ディレクトリシステムエージェント（DSA）のグローバル一意識別子（GUID）による CNAME を DNS へ自動登録する |
| AD 統合ゾーンによるマルチマスター格納 | DNS ゾーンを AD DS のアプリケーション[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）に保存し、書き込み可能な DNS 兼務 DC のどれでも [Kerberos](../GLOSSARY.md#term-kerberos) で保護された動的更新を受け付け、[AD DS の複製](../GLOSSARY.md#term-ad-replication)で配布する |
| DNS と LDAP ping の二段階探索 | DC Locator が SRV と A/AAAA で候補の DC を見つけた後、UDP 389 の LDAP ping で稼働状態・要求機能・クライアントの所属サイトを確かめて接続先を決める |
| 短い名前の DNS 名への対応付け | アプリケーションが NetBIOS 形式の短いドメイン名を指定しても、DC Locator は可能な限り DNS ドメイン名へ対応付けて DNS 方式で探索する |

DNS が返す情報と、DC が判断する内容の違いを[図5-1](#figure-05-dns-ad-03)に示します。

<a id="figure-05-dns-ad-03" name="figure-05-dns-ad-03"></a>

![図5-1 DNS が返すものと DC が決めるもの](../images/05-dns-ad-03.png)

**図5-1**　DNS が返すものと DC が決めるもの

[図5-1](#figure-05-dns-ad-03)のとおり、クライアントの通信は DNS サーバーから候補の場所を受け取る段階（1、2）と、DC へ要求を送ってサイトや認証の判定を受ける段階（3、4）に分かれます。問い合わせる相手が異なるため、DNS の応答が正しく返っても、DC 側の判定まで成功するとは限りません。また、DNS の `ad.example.com` ゾーンと AD のパーティションは同じ文字列から名前を組み立てていますが、実体は別の名前空間です。

DNS と DC Locator で保証される範囲と、この仕組みだけでは決まらない範囲は次のとおりです[[1]](#ch05-ref-1)[[2]](#ch05-ref-2)。

| 保証すること | 保証しないこと |
| --- | --- |
| 役割とサイトに応じた候補の DC を、クライアントが事前にホスト名を知らなくても動的に見つけられること | DNS の応答が返っただけで、認証・認可や [LDAP バインド](../GLOSSARY.md#term-ldap-bind)が成功すること |
| AD 統合ゾーンへの更新が書き込み可能な DNS 兼務 DC で受理され、AD DS の複製を通じて同じ NC を持つ DNS サーバーへ伝わること | 1台の DNS サーバーへの登録直後に、別の DNS サーバーが直ちに同じ応答を返すこと |
| 候補 DC への LDAP ping により、その時点の稼働状態、要求機能、およびクライアントの所属サイトを確認できること | DNS の応答だけで、候補 DC の稼働状態やクライアントの最寄りサイトが確定すること |

この仕組みは、次の作業で必要になります。

- 運用：新しい DC が見つからない、遠いサイトの DC が使われる、撤去後のレコードが残る、複製だけ名前解決に失敗するといった障害を切り分ける
- セキュリティ：[セキュリティで保護された動的更新](../GLOSSARY.md#term-secure-dynamic-update)と `dnsNode` の[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）でレコードの書き換えを防ぎ、Windows Server 2025 で既定無効になった NetBIOS 探索の扱いを判断する
- 移行と設計：既存 DNS 名前空間への統合、AD 統合ゾーンの複製範囲、非連続名前空間や委任の設計、多数 DC 環境でのレコード上限への対処を行う

<a id="ch05-overview-a47c504" name="ch05-overview-a47c504"></a>

### 1.2 標準の DNS と AD 統合ゾーンで DC を探す方式が解決する課題

Active Directory は分散サービスであり、クライアントは複数の同等の DC のどれからでもサービスを受けられます。標準の DNS と AD 統合ゾーンを組み合わせた DC 探索の仕組みは、次の要件を満たします[[33]](#ch05-ref-33)[[34]](#ch05-ref-34)。

- クライアントがすべての DC のホスト名を事前に知らなくても、構成済みで稼働中かつ到達可能な DC を動的に発見し、その中から選べること
- ネットワークブロードキャストが通常遮断される WAN 環境や、多数のドメイン・拠点を持つ大規模環境でも動作すること
- ネットワークの局所性（どの DC がクライアントに近いサイトにあるか）を判定できること
- 複数の DNS サーバーで更新を受け付け、無許可のコンピューターによる既存レコードの上書きを防ぎつつ、AD とは別の複雑な DNS 複製トポロジーを組まずにゾーンを配布できること

Windows NT 4.0 互換の NetBIOS と mailslot による方式は、ネットワークブロードキャストか Windows Internet Name Service（WINS）などの NetBIOS 名前サービス（NBNS）基盤に依存します。ブロードキャストは WAN を越えられず、ネットワークの局所性を判定する仕組みも持たないため、大規模な階層環境での DC 探索の要件を満たせません[[33]](#ch05-ref-33)。また、テキストファイルベースの標準 DNS ゾーンだけで運用する方式は、更新を受け付けるプライマリサーバーが1台に限られ、ゾーン転送（AXFR/IXFR）の複製トポロジーを AD とは別に構成・維持する必要があり、AD の ACL による保護された動的更新も使えません[[34]](#ch05-ref-34)。

AD DS の標準的な探索では、ブロードキャストを使わない標準の DNS（SRV レコードと動的更新）を基盤に、DC の自動登録・AD 統合ゾーン・LDAP ping を組み合わせて動作します[[1]](#ch05-ref-1)[[33]](#ch05-ref-33)[[34]](#ch05-ref-34)。ただし例外もあります。既存の非 Microsoft DNS サーバーを使う環境では、AD 統合ゾーンの代わりに標準ゾーンと手動または動的更新で構成できます[[11]](#ch05-ref-11)。また、[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）上の DNS ゾーンは読み取り専用であり、動的更新は書き込み可能な DC へ誘導されます。古いクライアント互換のための NetBIOS 探索も仕様上は存在しますが、Windows Server 2025 では既定でブロックされます[[1]](#ch05-ref-1)[[5]](#ch05-ref-5)。

この方式では、次の5つの課題に対応する仕組みが必要になります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| ゾーンのマルチマスター格納と配布 | 複数の DNS サーバーで更新を受け付け、必要な DC へゾーンを配る | アプリケーション NC（`DomainDnsZones`・`ForestDnsZones`）と AD の複製（[2.2節](#ch05-ad-zone-storage)） |
| 役割・サイト別の広告と安全な更新 | 多様な役割の DC を自動登録し、無許可の上書きや残留を防ぐ | `_msdcs`・SRV・DSA GUID CNAME と Netlogon の保護された動的更新（[2.3節](#ch05-dc-records)、[2.4節](#ch05-netlogon-registration)） |
| 稼働確認と最寄りサイトの選択 | DNS の候補から、稼働中で条件と拠点に合う DC を選ぶ | LDAP ping（UDP 389）、サブネット最長一致、自動サイトカバレッジ（[2.5節](#ch05-dc-locator)、[2.6節](#ch05-site-selection)） |
| 名前空間と境界の整合 | [AD ドメイン](../GLOSSARY.md#term-domain)、DNS ゾーン、NC の境界の違いを保って解決経路を維持する | 名前空間の設計、`_msdcs` 委任、フォワーダー、DNS サフィックス（[2.7節](#ch05-namespace-design)） |
| 探索と利用の通信保護 | 探索通信と、その後の LDAP・Kerberos・複製通信のポートと保護を満たす | UDP/TCP 53・UDP 389 と LDAP/[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）/GC/Kerberos のポートおよび署名・暗号化（[2.8節](#ch05-ports-and-protection)） |

<a id="ch05-overview-9b3228e" name="ch05-overview-9b3228e"></a>

### 1.3 全体像

DC の登録、AD 統合ゾーンの複製、クライアントによる DNS 照会と LDAP ping は、[図5-2](#figure-05-dns-ad-01)の流れでつながります。

<a id="figure-05-dns-ad-01" name="figure-05-dns-ad-01"></a>

![図5-2 DC 登録と DNS 経由の候補発見](../images/05-dns-ad-01.png)

**図5-2**　DC 登録と DNS 経由の候補発見

[図5-2](#figure-05-dns-ad-01)では、まず DC の Netlogon が動的更新で DNS サーバー A に自身の役割とサイトのレコードを登録し（1）、その変更が AD 統合ゾーンの AD DS 複製によって DNS サーバー B へ届きます（2）。クライアントは DNS サーバー B へ SRV レコードとアドレスを問い合わせて候補の DC を得たのち（3）、候補 DC へ LDAP ping を送って稼働状態・機能・所属サイトを確かめます（4）。登録の直後でも、複製が届く前の DNS サーバー B には新しいレコードが見えないため、登録・複製・探索は独立した段階として確認する必要があります。

<a id="ch05-basics" name="ch05-basics"></a>

## 2. 基本：DNS による Active Directory サポートを成り立たせる仕組み

<a id="ch05-dns-for-ad" name="ch05-dns-for-ad"></a>

### 2.1 AD が DNS で扱う対象と役割分担

AD DS は、クライアントや DC が接続先の DC を見つける手段として DNS を使います。

<a id="ch05-dns-for-ad-54bed0c" name="ch05-dns-for-ad-54bed0c"></a>

#### 2.1.1 DNS が扱う範囲

AD DS における DNS は、クライアントが「指定したドメインの書き込み可能な DC」「特定のサイトにある Kerberos のチケットを発行するサービス（キー配布センター、KDC）」「フォレストの GC（[第15章](15-global-catalog.md#ch15-overview)）」を探すときに参照する、サービスの場所を登録した情報です。ただし DNS が返すのは候補の場所だけです。ドメインへの参加を許可するか、パスワードが正しいか、LDAP の属性を読ませるかは、DC 側のディレクトリと認証の仕組みが判定します。したがって、DNS の応答が正しいことは、その後の認証や認可が成功することを意味しません。[[1]](#ch05-ref-1)[[2]](#ch05-ref-2)

例として AD ドメイン名を `ad.example.com`、NetBIOS 名を `AD` とします。DNS の `ad.example.com` ゾーンには A、AAAA、SRV などのレコードがあります。一方、AD の `DC=ad,DC=example,DC=com` パーティションにはユーザー、グループ、コンピューターなどのオブジェクトがあります。両者は同じ文字列から名前を構成しますが、別の名前空間です。DNS レコードを削除してもコンピューターアカウントは削除されず、コンピューターアカウントの ACL を変更しても DNS ゾーンの ACL は自動的に同じになりません。DNS が返す内容と DC が判定する内容の分担は、[1.1節](#ch05-overview-5d13adc)の[図5-1](#figure-05-dns-ad-03)に示しています。

AD の名前解決と DC 探索は、DNS の権威応答と再帰応答、SRV レコード、AD のサイトと IP サブネット、LDAP と Kerberos の連携で成り立ちます（DNS サーバーそのものの動作は[第6章](06-dns.md#ch06-overview)）。

Active Directory が使う DNS は、標準の DNS プロトコル（名前解決、SRV レコード、動的更新）を使い、ゾーンの保存・配布と DC 探索の段階にだけ AD 固有の仕組みを加えています。標準の DNS と、AD 統合 DNS および DC Locator の違いは次のとおりです。

| 観点 | 標準の DNS（RFC 標準の汎用実装） | AD 統合 DNS と DC Locator（AD DS / Windows 実装） |
| --- | --- | --- |
| ゾーンの保存と配布 | テキスト形式のゾーンファイルを単一のプライマリで更新し、セカンダリへゾーン転送（AXFR/IXFR）で配布する | AD DS のアプリケーション NC（`DomainDnsZones`・`ForestDnsZones`）に `dnsZone`/`dnsNode` として保存し、マルチマスターの AD の複製で配布する |
| 権威 SOA と更新受付 | 単一のプライマリサーバーだけが更新を受け付け、SOA の主サーバー名は固定になる | 書き込み可能な DNS 兼務 DC のすべてが更新を受け付け、SOA の `PrimaryServer` に問い合わせ先の自分自身を返す |
| 動的更新の保護 | 無認証の動的更新、または共有鍵（TSIG）などによるサーバー間設定 | Kerberos 認証を使うセキュリティで保護された動的更新と、AD オブジェクトの ACL による所有者・更新権限の制御 |
| サービス探索の範囲 | SRV レコードからホスト名・ポート・優先度・重みを返し、名前解決で完結する | Netlogon が `_msdcs` 配下の役割・サイト別 SRV とディレクトリシステムエージェント（DSA）のグローバル一意識別子（GUID）による CNAME を自動登録し、DC Locator が SRV 取得後に LDAP ping（UDP 389）で稼働・役割・所属サイトまで確かめる |

<a id="ch05-dns-for-ad-8e2ba7e" name="ch05-dns-for-ad-8e2ba7e"></a>

#### 2.1.2 登録と探索に関わる構成要素

DC の登録と探索には、次の表の構成要素が関わります。中央の列はその構成要素が何を読み書きするか、右の列はそこで問題が起きたときに見える症状であり、症状からどの段階を疑うかの手掛かりになります。

|構成要素|読み取り・書き込み|失敗が表れる場所|
|---|---|---|
|アプリケーション|DC Locator へドメイン名と必要な機能を渡す|名前形式の誤り、要求機能を満たす DC がない|
|クライアントの Netlogon|DNS から候補を読み、DC への LDAP ping で可用性を確認し、選択結果をキャッシュする|SRV 解決失敗、UDP 応答なし、サイト判断の誤り|
|DNS クライアント|指定された DNS サーバーへ問い合わせ、[TTL](../GLOSSARY.md#term-dns-ttl) に従って応答をキャッシュする|別ビューの応答、[負のキャッシュ](../GLOSSARY.md#term-negative-dns-cache)、到達不能|
|DC の Netlogon|DC の機能・サイトに対応する Locator レコードを登録する|動的更新拒否、誤ったゾーン、権威サーバーへの到達不能|
|DNS Server|ゾーンを提供し、更新要求を認証・認可する|ゾーン未ロード、更新権限不足、委任の不整合|
|AD DS の複製|AD 統合 DNS のオブジェクトを、そのパーティションの[レプリカ](../GLOSSARY.md#term-replica)間で複製する|DNS サーバーごとのレコードの不一致|

これらの構成要素が登録・複製・探索の流れでどうつながるかは、[1.3節](#ch05-overview-9b3228e)の[図5-2](#figure-05-dns-ad-01)のとおりです。

優先 DNS サーバーが応答しないとき、Windows のクライアントは代替 DNS サーバーへ切り替え、その後もしばらくは代替を使い続けます。「社内の名前は優先 DNS サーバー、インターネットの名前は代替 DNS サーバー」のように、名前によって問い合わせ先を使い分けることはありません。応答はあるが内容が誤っている場合（たとえば、AD のゾーンを持たないサーバーが「その名前は存在しない」と答えた場合）には、ほかのサーバーへ問い合わせ直しません[[10]](#ch05-ref-10)。そのため、AD のゾーンを知らない公開 DNS サーバーを代替に設定すると、優先側が一時的に応答しなかっただけで、DC の SRV レコードを解決できない状態がしばらく続きます。クライアントには内部の名前を解決できる DNS サーバーだけを設定し、外部の名前はその DNS サーバーのフォワーダーなどで解決するのが基本です。

AD 統合 DNS を有効にして新しいフォレストの最初の DC を昇格すると、その DC 自身の優先 DNS サーバーは自動でループバック（`127.0.0.1`）に設定されます[[31]](#ch05-ref-31)。2台目以降の DNS 兼務 DC は、昇格のときは別の DC を指します。複製が正常なことを確かめた後は、優先 DNS に別の DC のアドレスを、代替 DNS に自分自身（`127.0.0.1` または自 IP）を置く構成が使えます。自分自身を優先にする構成と、集中した DNS サーバーを優先にする構成もあり、選び方は環境によります[[10]](#ch05-ref-10)[[32]](#ch05-ref-32)（昇格時の動きは[第24章 2.6.3節](24-installation-promotion.md#ch24-dns-delegation-fff3a4d)）。

優先・代替の DNS サーバー構成によって DC の SRV を名前解決できなくなる2つの流れを[図5-3](#figure-05-dns-ad-04)に示します。

<a id="figure-05-dns-ad-04" name="figure-05-dns-ad-04"></a>

![図5-3 優先と代替の DNS サーバーの使われ方](../images/05-dns-ad-04.png)

**図5-3**　優先と代替の DNS サーバーの使われ方

[図5-3](#figure-05-dns-ad-04)が示すように、SRV レコードを解決できなくなる典型的な経路は2つあります。1つ目は優先 DNS サーバーが一時的に応答しない場合で、クライアントは代替へ切り替えた後もしばらく代替を使い続けるため、代替が AD のゾーンを知らなければ SRV レコードを解決できない状態が続きます。2つ目は応答自体は返るものの内容が誤っている場合で、クライアントはほかのサーバーへ問い合わせ直さず、その答えをそのまま受け取る仕組みです。防ぐには、クライアントに内部の名前を解決できる DNS サーバーだけを設定し、外部の名前はその DNS サーバーのフォワーダーなどで解決させます。

実機で確かめる：[4.7.1 読み取りの確認から始める](#ch05-diagnosis-b690e3a)

さらに詳しく：[3.3 Windows Server 2025 の変更点](#ch05-version-differences)、[第6章「DNS の仕組み」](06-dns.md#ch06-overview)

<a id="ch05-ad-zone-storage" name="ch05-ad-zone-storage"></a>

### 2.2 AD 統合ゾーンへの DNS データの格納

DC が登録したレコードがどの DNS サーバーに届くかは、ゾーンをどこに格納するかで決まります。AD 統合ゾーンは、DNS のデータを AD DS のオブジェクトとして持ち、AD DS の複製でほかの DNS サーバーへ配ります。

<a id="ch05-ad-zone-storage-c61103c" name="ch05-ad-zone-storage-c61103c"></a>

#### 2.2.1 ゾーンとアプリケーションパーティション

AD 統合ゾーンでは、ゾーンが `dnsZone` オブジェクト、ゾーン内の名前が `dnsNode` オブジェクトになり、各名前のレコードは多値の `dnsRecord` 属性に値として格納されます。この格納方式により、DNS の更新は AD オブジェクトの更新として複製されます。同じ名前に A と AAAA と複数の SRV がある場合、それらは1つの `dnsNode` オブジェクトの `dnsRecord` 属性に並ぶ値になります。たとえば `_ldap._tcp.dc._msdcs` という名前に10台の DC が SRV を登録すれば、1つのオブジェクトの1つの属性が10個の値を持ちます。非リンク多値属性であるため、1つの `dnsNode` に収められる値の数には上限があります（[3.1節](#ch05-ad-zone-storage-6dbb76f)）。[[2]](#ch05-ref-2)

ゾーンを格納する場所（複製範囲）として代表的なのは、`DomainDnsZones` と `ForestDnsZones` という2つのアプリケーションパーティションです。アプリケーションパーティションは、参加する DC だけに複製されるディレクトリの区画であり、DNS サーバーを兼ねる DC がこれに参加します。`DomainDnsZones` に置いたゾーンはそのドメインで DNS サーバーを兼ねる DC に、`ForestDnsZones` に置いたゾーンはフォレスト全体で DNS サーバーを兼ねる DC に複製されます。したがって、DNS サーバーを兼ねない DC は、同じドメインの DC であってもゾーンを持ちません。このほかに、ドメインパーティションに置く旧来の方式と、管理者が作るカスタムのパーティションもあります（[2.2.3節](#ch05-ad-zone-storage-b669364)）。DNS マネージャーに表示されるゾーン名が同じでも格納場所は違いうるので、どの DNS サーバーがゾーンを持つかは、ゾーンのプロパティで複製範囲を見ないとわかりません。

アプリケーションパーティションは、GC にも複製されません。GC が持つのは各ドメインのパーティションの一部の属性であり、DNS のゾーンはそこに含まれないからです。そのため、ある DC で DNS のゾーンが見えないときに、その DC を GC にしても解決しません。調べるべきなのは、その DC がゾーンを格納したアプリケーションパーティションの複製先に入っているかどうかです。

ファイルに保存する標準のゾーンでは、更新を受け付けられるのはプライマリの1台だけで、セカンダリはゾーン転送でそのコピーを受け取ります。AD 統合ゾーンでは、ゾーンを持つ書き込み可能な DC の DNS サーバーがどれも更新を受け付け、その変更を AD DS の複製で互いに届けます[[7]](#ch05-ref-7)。そのため、1台が止まっても、ほかの DNS サーバーに更新を送れます。なお、AD 統合ゾーンのセカンダリを別の DNS サーバーに作った場合、そのサーバーはゾーン転送でコピーを得るだけで、AD のレプリカにはなりません。RODC の DNS サーバーはゾーンを読み取り専用で持つので、更新は書き込み可能な DC で受け付けられる必要があります（[2.2.6節](#ch05-ad-zone-storage-1547e7a)）。

<a id="ch05-observe-dns-zones-forwarders" name="ch05-observe-dns-zones-forwarders"></a>

<a id="ch05-observe-ad-zones" name="ch05-observe-ad-zones"></a>

#### 2.2.2 DC 上の全 DNS ゾーン種別・AD 統合状態・動的更新設定の表示

DC の DNS サーバーが持つ全ゾーンのゾーン種別（`ZoneType`）、AD 統合の有無（`IsDsIntegrated`）、動的更新の設定（`DynamicUpdate`）は、`Get-DnsServerZone` で一覧表示できます（転送・委任の構成は[2.7.7節](#ch05-namespace-design-d63e014)）。

```powershell
Get-DnsServerZone | Select-Object ZoneName, ZoneType, IsDsIntegrated, DynamicUpdate | Format-Table -AutoSize
```

<a id="ch05-screen-verify-05-21" name="ch05-screen-verify-05-21"></a>

![画面5-1 DC の Get-DnsServerZone 一覧（ZoneType・IsDsIntegrated・DynamicUpdate）](../images/captures/VERIFY-05-21.png)

**画面5-1**　DC の Get-DnsServerZone 一覧（ZoneType・IsDsIntegrated・DynamicUpdate）

[画面5-1](#ch05-screen-verify-05-21)では、AD ドメインゾーンと `_msdcs` ゾーンがともに `ZoneType : Primary`・`IsDsIntegrated : True`・`DynamicUpdate : Secure` になっています。別フォレスト `contoso.net` 向けの条件付きフォワーダー（`ZoneType : Forwarder`）も `IsDsIntegrated : True` で AD 統合として保持され、他の DNS 兼務 DC と共有されていることが確認できます。自動生成されるループバックなどの逆引きゾーンは非 AD 統合で、`DynamicUpdate : None` です。

<a id="ch05-ad-zone-storage-b669364" name="ch05-ad-zone-storage-b669364"></a>

#### 2.2.3 複製範囲の4つの選択

AD 統合ゾーンの格納場所は、旧来のドメイン NC、`DomainDnsZones`、`ForestDnsZones`、管理者が作るカスタムのアプリケーション NC の4つから選べます。DNS サーバーを兼ねる DC だけに複製を絞れるのは、後ろの3つです。格納場所ごとの届く範囲は[第6章 2.7.2節](06-dns.md#ch06-ad-zones-2ff713e)で比較します。

ドメイン A に作ったゾーンが、格納場所の選択によってどの DC へ複製されるかを[図5-4](#figure-05-dns-ad-06)で比較します。

<a id="figure-05-dns-ad-06" name="figure-05-dns-ad-06"></a>

![図5-4 ゾーンの複製範囲の4つの選択](../images/05-dns-ad-06.png)

**図5-4**　ゾーンの複製範囲の4つの選択

[図5-4](#figure-05-dns-ad-06)のとおり、ドメイン A とドメイン B に DNS サーバーを兼ねる DC（DC-A1・DC-A2・DC-B1）と兼ねない DC（DC-A3・DC-B2）が混在していると、格納先によってゾーンの配布先が変わります。旧来のドメイン NC に置くと、DNS サーバーを兼ねない DC-A3 にも複製されます。`DomainDnsZones` ではドメイン A 内の DNS サーバーである DC-A1 と DC-A2 だけに配られ、`ForestDnsZones` ではそこにドメイン B の DC-B1 を加えた3台へ複製される形です。カスタムのアプリケーション NC を使えば、管理者が選んだ DNS サーバーだけにゾーンを持たせられます。

複製範囲を変えると、どの DC がゾーンを持つか、どの DC のバックアップにゾーンが含まれるかが変わるので、ゾーンの名前を変えずに格納場所だけを変える作業も、影響は管理上の整理にとどまりません。移行の途中で同じ名前のゾーンが2つのパーティションに重複して格納されたり、古いパーティションに古い複製が残ったりすることがあり、DNS マネージャーで同じ名前が表示されているだけでは、こうした重複に気付けません。

<a id="ch05-observe-dns-secure-dynamic-update" name="ch05-observe-dns-secure-dynamic-update"></a>

#### 2.2.4 AD 統合プライマリゾーンの DynamicUpdate=Secure と ReplicationScope の表示

AD ドメインのプライマリゾーンの動的更新の保護設定（`DynamicUpdate`）と AD 統合の複製範囲（`ReplicationScope`）は、ゾーン名を指定した `Get-DnsServerZone` で確認できます（動的更新の認証・認可は[2.4.4節](#ch05-netlogon-registration-79b6d68)）。

```powershell
Get-DnsServerZone -Name 'ad.example.com' |
    Select-Object ZoneName, DynamicUpdate, IsDsIntegrated, ReplicationScope | Format-List
```

<a id="ch05-screen-verify-05-22" name="ch05-screen-verify-05-22"></a>

![画面5-2 プライマリ AD 統合ゾーンの DynamicUpdate=Secure および ReplicationScope](../images/captures/VERIFY-05-22.png)

**画面5-2**　プライマリ AD 統合ゾーンの DynamicUpdate=Secure および ReplicationScope

[画面5-2](#ch05-screen-verify-05-22)では、`DynamicUpdate : Secure`、`IsDsIntegrated : True`、`ReplicationScope : Domain` となっており、GSS-TSIG と `dnsNode` の ACL による保護された動的更新のみを受け付け、このドメインの `DomainDnsZones` を持つ DNS 兼務 DC 間で複製される構成であることが確認できます。

`DynamicUpdate` の設定による動的更新の挙動の違いをまとめます。

| `DynamicUpdate` の設定 | 認証なしの動的更新 | 保護された動的更新（GSS-TSIG） | 運用への影響 |
|---|---|---|---|
| `Secure`（AD 統合ゾーン推奨） | 拒否される | `dnsNode` の ACL を満たすドメイン参加ホストのみ受理 | なりすまし登録を防ぎつつ DC・クライアントの自動更新を維持できる |
| `NonsecureAndSecure` | 受理される | 受理される | 認証できないホストからも登録でき、レコード書き換えのリスクが残る |
| `None`（動的更新 OFF） | 拒否される | 拒否される | DC の Netlogon 登録も失敗し、すべてのレコードを手動管理する必要がある |

<a id="ch05-ad-zone-storage-31a977b" name="ch05-ad-zone-storage-31a977b"></a>

#### 2.2.5 AD DS の複製と DNS ゾーン転送

AD 統合ゾーンの書き込み可能な複製どうしは AD DS の複製で、標準のゾーンのセカンダリはゾーン転送で同期します（[第6章 2.7.1節](06-dns.md#ch06-ad-zones-9608cd0)）。AD 統合ゾーンと標準ゾーンの更新・同期の違いを[図5-5](#figure-05-dns-ad-07)で比較します。

<a id="figure-05-dns-ad-07" name="figure-05-dns-ad-07"></a>

![図5-5 AD DS の複製とゾーン転送の違い](../images/05-dns-ad-07.png)

**図5-5**　AD DS の複製とゾーン転送の違い

[図5-5](#figure-05-dns-ad-07)の違いを踏まえ、DC の登録では次の2点が重要です。1つ目は、AD 統合ゾーンを持つ2台の DNS サーバーが一時的に違う値を返す原因には、AD DS の複製がまだ届いていないことと、複製が届いた後に DNS サーバーがディレクトリの変更を読み込む定期ポーリング（既定180秒。`Get-DnsServerDsSetting` の `PollingInterval` で確認でき、レジストリ値は `DsPollingInterval` です[[24]](#ch05-ref-24)）の時刻がまだ来ていないことがある点です。

2つ目は、AD 統合ゾーンでは DNS のデータが AD DS の複製で運ばれる一方で、AD DS の複製は相手の DC を探すために DNS の名前解決（DSA GUID の CNAME とホストのアドレス）を使う点です。DNS 用の NC の複製が止まると DNS の情報が古くなり、ほかの複製も相手を見つけられなくなるおそれがあります。障害からの回復を設計するときは、どの DNS の情報を、どの複製やバックアップから提供するかを決めておく必要があります。

<a id="ch05-ad-zone-storage-1547e7a" name="ch05-ad-zone-storage-1547e7a"></a>

#### 2.2.6 読み取り専用 DC と DNS

RODC の DNS サーバーはゾーンを読み取り専用で持ち、更新は書き込み可能な DC で受け付けられます（[第6章 2.7.5節](06-dns.md#ch06-ad-zones-0d2b31e)）。支店の端末は WAN が切れている間も RODC で既存の名前を解決できますが、新しいレコードの登録は書き込み可能な DC の DNS サーバーに届いて RODC へ複製されるまで反映されません。

Locator レコードについては、RODC は既定で自分のサイトのサイト限定のレコードだけを登録し、ほかのサイトを自動でカバーすることもありません[[9]](#ch05-ref-9)。[画面5-21a](#ch05-screen-verify-05-03-a)のサイト限定でない `_ldap._tcp.dc._msdcs` に `RODC01` が現れず、[画面5-17a](#ch05-screen-verify-05-09-a)の `Osaka` のサイト限定の名前にだけ現れるのはこのためです。

<a id="ch05-observe-rodc-dns" name="ch05-observe-rodc-dns"></a>

#### 2.2.7 DNS アプリケーション NC のレプリカ配置と RODC の読み取り専用ゾーンの表示

`DomainDnsZones`・`ForestDnsZones` の書き込み可能レプリカ（`msDS-NC-Replica-Locations`）と読み取り専用レプリカ（`msDS-NC-RO-Replica-Locations`）の配置、および RODC 上の DNS ゾーン属性と SOA 応答の主サーバー名は、次のコマンドで表示できます。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
Get-ADObject -SearchBase "CN=Partitions,$cfg" -LDAPFilter '(|(nCName=DC=DomainDnsZones,DC=ad,DC=example,DC=com)(nCName=DC=ForestDnsZones,DC=ad,DC=example,DC=com))' -Properties nCName,msDS-NC-Replica-Locations,msDS-NC-RO-Replica-Locations |
    Select-Object nCName, @{n='RW';e={($_.('msDS-NC-Replica-Locations')|%{$_.Split(',')[1]}) -join ','}}, @{n='RO';e={($_.('msDS-NC-RO-Replica-Locations')|%{$_.Split(',')[1]}) -join ','}} | Format-Table -AutoSize
Get-DnsServerZone -ComputerName rodc01 | Where-Object { $_.ZoneName -like '*example.com' } |
    Format-Table ZoneName, ZoneType, IsDsIntegrated, IsReadOnly -AutoSize
Resolve-DnsName ad.example.com -Type SOA -Server rodc01 -DnsOnly | Format-Table Name, Type, PrimaryServer, SerialNumber -AutoSize
```

<a id="ch05-screen-verify-05-15" name="ch05-screen-verify-05-15"></a>

![画面5-3 DNS アプリ NC の RW/RO レプリカ配置と RODC 上の読み取り専用ゾーン・SOA 応答](../images/captures/VERIFY-05-15.png)

**画面5-3**　DNS アプリ NC の RW/RO レプリカ配置と RODC 上の読み取り専用ゾーン・SOA 応答

[画面5-3](#ch05-screen-verify-05-15)では、`RODC01` が `msDS-NC-RO-Replica-Locations` にのみ並び、RODC 上の AD 統合ゾーンは `IsReadOnly : True` となっています。RODC へ SOA を問い合わせた場合の `PrimaryServer` には RODC 自身ではなく書き込み可能な DC（`dc03`）が返り、支店のクライアントが動的更新を送る際も書き込み可能な DC へ誘導されることが確認できます。

さらに詳しく：[3.1 名前ごとのオブジェクトとレコードごとの値](#ch05-ad-zone-storage-6dbb76f)

<a id="ch05-dc-records" name="ch05-dc-records"></a>

### 2.3 DC が登録するレコード

この格納の仕組みの上に、DC は自分を探してもらうためのレコードを登録します。フォレスト全体で使う `_msdcs` ゾーンと、SRV を中心とする Locator レコードは、クライアントやほかの DC が求める役割ごとに名前が分かれています。

<a id="ch05-dc-records-856b438" name="ch05-dc-records-856b438"></a>

#### 2.3.1 `_msdcs` ゾーンと GUID を使う名前

`_msdcs.<フォレスト名>` には、GC の探索や、後で述べる DSA の GUID による DC の識別のように、フォレスト全体で使う探索の情報が置かれます。この情報は、DC 間の複製で相手を探すときにも、クライアントが GC を探すときにも使われるので、フォレストのどこからでも解決できる必要があります。そのため、AD の昇格ウィザードで DNS サーバーを入れると、このゾーンは `ForestDnsZones` に格納され、フォレストのすべての DNS サーバーに複製されます[[11]](#ch05-ref-11)。新しいフォレストでは、このゾーンは親のゾーン（`ad.example.com`）とは別のゾーンとして作られ、親のゾーンには `_msdcs` をこのゾーンへ委任する NS レコードが置かれます（[2.3.5節](#ch05-screen-verify-05-02-a-section)の[画面5-6c](#ch05-screen-verify-05-02-c)の左のツリーや、[2.3.3節](#ch05-observe-msdcs-delegation)の[画面5-5](#ch05-screen-verify-05-13)で確認できます）。委任は「この名前の答えはこのサーバーが持っている」と示すだけです。そのため、委任の NS が `_msdcs` のゾーンを持たないサーバーを指していると、親のゾーンに `_msdcs` が表示されていても、その下の名前は解決できません。

DC ごとの NTDS Settings オブジェクトは、その DC の DSA を表します。このオブジェクトの GUID を所有名とする CNAME（`<DSA GUID>._msdcs.<フォレスト名>`）は、DC 間の複製で使われます。DC は複製の相手をこの GUID で識別し、この CNAME を照会して相手のホスト名を得ます[[11]](#ch05-ref-11)。CNAME の先は対象の DC のホスト名なので、通信先のアドレスは最終的にそのホスト名の A/AAAA で決まります。CNAME があっても A/AAAA が古ければ、GUID による探索も正しい相手に届きません。複製元の GUID CNAME やホスト名を DNS で解決できずに複製が失敗したときは Directory Service ログにイベント 2087 が、GUID CNAME の解決に失敗しても NetBIOS 名などの代替名で複製自体は成功したときはイベント 2088 が記録されます[[25]](#ch05-ref-25)。ここで使うのは DSA の GUID であり、DC のデータベースの世代を表す [Invocation ID](../GLOSSARY.md#term-invocation-id) ではありません。

DSA の GUID から DC のアドレスへたどる流れと、Invocation ID との違いを[図5-6](#figure-05-dns-ad-08)に示します。

<a id="figure-05-dns-ad-08" name="figure-05-dns-ad-08"></a>

![図5-6 DSA の GUID から DC のアドレスまで](../images/05-dns-ad-08.png)

**図5-6**　DSA の GUID から DC のアドレスまで

[図5-6](#figure-05-dns-ad-08)が示すように、複製相手を探すときは NTDS Settings の GUID（DSA の GUID）を所有名とする CNAME を照会してホスト名を得て、そのホスト名の A または AAAA レコードから通信先アドレスを決めます。DSA の GUID は DC を復元しても変わらず、DC を削除して昇格し直したときに新しくなります。一方、Invocation ID はディレクトリ DB の世代を表す識別子であり、復元すると別の値に変わります。CNAME の名前に使われるのは DSA の GUID であり、Invocation ID ではありません。

`_ldap._tcp.<domain-GUID>.domains._msdcs.<forest>` は、ドメイン名が変わっても識別できるドメイン GUID とフォレスト名を使う、探索用の名前です。これは個々の DC を識別する GUID CNAME とは異なります。前者が表すのはドメイン、後者が表すのは NTDS Settings に対応する DSA です。

DSA GUID の CNAME は、`<DSA-GUID>._msdcs.<forest>` から DC の完全修飾ドメイン名（FQDN）へ至ります。名前の側が GUID なので、複製の相手のホスト名が変わっても、ほかの DC は同じ DSA として相手を識別し続けられます。一方、DC を削除して同じホスト名で昇格し直すと、新しい NTDS Settings オブジェクトができ、DSA の GUID も新しくなります。古い GUID の CNAME を手で新しい DC に向けても、新しい DC が別のレプリカであることは変わりません。

DC をバックアップから復元すると、復元の前後で同じ更新番号を使い回さないよう Invocation ID だけが新しく発行され、DSA の GUID はそのまま保たれます。逆に、DC のホスト名を変えると CNAME の参照先ホスト名が更新される一方、DSA の GUID と Invocation ID は維持されます。複製の世代の整合は Invocation ID と複製メタデータで管理される仕組みのため（[第11章 2.3節](11-replication-model.md#ch11-identifiers)）、DNS のレコードを手動編集して整えることはできません。

<a id="ch05-screen-verify-05-01-section" name="ch05-screen-verify-05-01-section"></a>

<a id="ch05-observe-dc-records" name="ch05-observe-dc-records"></a>

#### 2.3.2 DSA の GUID から CNAME と A レコードをたどる表示

複製相手の探索に使う DSA の GUID は、`Get-ADDomainController` の `NTDSSettingsObjectDN` から取得でき、CNAME からホスト名と IPv4 アドレスを順にたどれます（Active Directory PowerShell モジュールが必要です）。

```powershell
$dc = Get-ADDomainController -Identity 'dc02'
$dsa = (Get-ADObject -Identity $dc.NTDSSettingsObjectDN).ObjectGUID
[pscustomobject]@{ DsaGuid = $dsa; InvocationId = $dc.InvocationId } | Format-List
$cname = Resolve-DnsName -Server 'dc01' -Type CNAME -Name "$dsa._msdcs.ad.example.com" |
    Where-Object Type -eq 'CNAME' |
    Select-Object -First 1
$cname | Select-Object Name, Type, TTL, Section, NameHost
if ($cname) {
    Resolve-DnsName -Server 'dc01' -Type A -Name $cname.NameHost
}
```

<a id="ch05-screen-verify-05-01" name="ch05-screen-verify-05-01"></a>

![画面5-4 DSA の GUID から CNAME と A レコードをたどる](../images/captures/VERIFY-05-01.png)

**画面5-4**　DSA の GUID から CNAME と A レコードをたどる

[画面5-4](#ch05-screen-verify-05-01)は、DC（`dc02`）の DSA の GUID から CNAME と A レコードを順に解決した結果です。`Get-ADDomainController` の `NTDSSettingsObjectDN` が指すオブジェクトから `ObjectGUID` を取得し、`DsaGuid` として `InvocationId` と並べています。`DsaGuid` は `85daf1ae-ab89-45b9-bf93-22536566aedb`、`InvocationId` は `0df29f57-1311-471f-a032-6c3d610d37b2` で、別の値です。`DsaGuid` の後ろに `._msdcs.<フォレスト名>` を付けて CNAME を照会すると、`NameHost` に `dc02` の FQDN が返り、その A レコードが指すアドレスは `10.10.10.12` です。CNAME の所有名に含まれるのは `DsaGuid` で、`InvocationId` ではありません。複製相手を DSA の GUID で特定し、ホスト名を経て通信先のアドレスを得る流れが確認できます。

<a id="ch05-observe-msdcs-delegation" name="ch05-observe-msdcs-delegation"></a>

#### 2.3.3 親ゾーンの_msdcs 委任とゾーン構成の表示

親のドメインゾーン内に置かれた `_msdcs` の委任 NS レコードと、フォレスト全体に複製される独立した `_msdcs` ゾーンの構成は、次のコマンドで表示できます（委任と転送の設計は[2.7.7節](#ch05-namespace-design-d63e014)）。

```powershell
Get-DnsServerResourceRecord -ComputerName dc01 -ZoneName ad.example.com -Name _msdcs -RRType NS |
    Format-Table HostName, RecordType, @{n='NameServer';e={$_.RecordData.NameServer}} -AutoSize
Resolve-DnsName _msdcs.ad.example.com -Type NS -DnsOnly | Format-Table Name, Type, NameHost -AutoSize
Get-DnsServerZone -ComputerName dc01 | Where-Object { $_.ZoneName -like '*example.com' } |
    Format-Table ZoneName, ZoneType, IsDsIntegrated, ReplicationScope -AutoSize
```

<a id="ch05-screen-verify-05-13" name="ch05-screen-verify-05-13"></a>

![画面5-5 親ゾーンの _msdcs 委任 NS と独立した _msdcs ゾーンの構成](../images/captures/VERIFY-05-13.png)

**画面5-5**　親ゾーンの _msdcs 委任 NS と独立した _msdcs ゾーンの構成

[画面5-5](#ch05-screen-verify-05-13)では、親ドメインゾーンに `_msdcs` の委任 `NS` レコードが置かれ、`_msdcs` 自体は `ReplicationScope : Forest` の独立したプライマリ AD 統合ゾーンとして存在しています。`_msdcs` への `NS` 問い合わせでは、フォレスト内の DNS 兼務 DC が一覧で返ります。

<a id="ch05-dc-records-09ad460" name="ch05-dc-records-09ad460"></a>

#### 2.3.4 SRV レコードの形と主な所有名

SRV レコードは、所有名、priority、weight、ポート、対象の5つでできています。所有名はどのサービスをどの範囲で探すかを表します。対象はそのサービスを提供するホストの DNS 名、ポートはそのサービスが待ち受ける番号です。priority は値が小さいものほど優先され、priority が同じ候補の間では、weight が大きいものほど選ばれやすいです。ただし、DC Locator はこの SRV の値だけで DC を決めるわけではありません。どのサイトのレコードを照会するか、候補が必要な機能を持つか、実際に応答するか、前に選んだ DC をキャッシュしているかも結果に影響します（[2.5節](#ch05-dc-locator)、[2.6節](#ch05-site-selection)）。

LDAP の SRV レコードを例に、5つの構成要素が何を表すかを[図5-7](#figure-05-dns-ad-09)に示します。

<a id="figure-05-dns-ad-09" name="figure-05-dns-ad-09"></a>

![図5-7 SRV レコードの読み方](../images/05-dns-ad-09.png)

**図5-7**　SRV レコードの読み方

[図5-7](#figure-05-dns-ad-09)にまとめたとおり、所有名に含まれる `_ldap` と `_tcp` は LDAP を TCP で探すことを、`dc._msdcs` は AD の DC という役割を表します。複数候補があるときは priority が小さいほど優先され、priority が同じ候補どうしでは weight が大きいほど選ばれやすくなります。続くポート番号はサービスが待ち受ける番号で、最後の対象（ターゲット）がそのサービスを提供するホストの DNS 名です。

AD の DC が登録する主な SRV の所有名と、その意味を次の表に示します。`_msdcs` を含む名前は AD の DC としての役割で探すための名前、含まない名前は LDAP や Kerberos の一般的なサービスとして探すための名前です（[2.3.6節](#ch05-dc-records-f058a62)から[2.3.8節](#ch05-dc-records-84941f7)）。

|所有名の例|主な意味|
|---|---|
|`_ldap._tcp.dc._msdcs.ad.example.com`|指定ドメインの DC 候補|
|`_ldap._tcp.HQ._sites.dc._msdcs.ad.example.com`|指定ドメイン・指定サイトの DC 候補|
|`_kerberos._tcp.ad.example.com`|ドメインの Kerberos サービス|
|`_kerberos._udp.ad.example.com`|UDP の Kerberos サービス|
|`_ldap._tcp.gc._msdcs.ad.example.com`|フォレストの GC 候補。例ではフォレストルートが同名|
|`_ldap._tcp.pdc._msdcs.ad.example.com`|指定ドメインのプライマリドメインコントローラー（PDC）エミュレーター候補|

DC が登録する名前は、DC の種類（RODC か、GC か、[PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)か、アプリケーション NC を持つか）で決まります。`<site>` を含む名前は、DC が置かれたサイトと、カバーするサイト（[2.6.5節](#ch05-site-selection-924889b)、[2.6.6節](#ch05-site-selection-52aff74)）ごとに登録されます。RODC と、RODC の GC は、SRV では自分のサイトのサイト限定の名前だけを登録します（[2.2.6節](#ch05-ad-zone-storage-1547e7a)）。ニーモニックは、登録を抑える `DnsAvoidRegisterRecords`（[2.6.9節](#ch05-observe-dns-avoid-register)）に指定する名前です[[19]](#ch05-ref-19)[[23]](#ch05-ref-23)。

|所有名|種別|登録する DC|ニーモニック|
|---|---|---|---|
|`_ldap._tcp.<domain>`|SRV|RODC 以外の DC|`Ldap`|
|`_ldap._tcp.<site>._sites.<domain>`|SRV|すべての DC（RODC は自サイトだけ）|`LdapAtSite`|
|`_ldap._tcp.dc._msdcs.<domain>`|SRV|RODC 以外の DC|`Dc`|
|`_ldap._tcp.<site>._sites.dc._msdcs.<domain>`|SRV|すべての DC（RODC は自サイトだけ）|`DcAtSite`|
|`_ldap._tcp.<DomainGuid>.domains._msdcs.<forest>`|SRV|RODC 以外の DC|`DcByGuid`|
|`_kerberos._tcp.<domain>`|SRV|RODC 以外の DC|`Rfc1510Kdc`|
|`_kerberos._udp.<domain>`|SRV|RODC 以外の DC|`Rfc1510UdpKdc`|
|`_kerberos._tcp.<site>._sites.<domain>`|SRV|すべての DC（RODC は自サイトだけ）|`Rfc1510KdcAtSite`|
|`_kerberos._tcp.dc._msdcs.<domain>`|SRV|RODC 以外の DC|`Kdc`|
|`_kerberos._tcp.<site>._sites.dc._msdcs.<domain>`|SRV|すべての DC（RODC は自サイトだけ）|`KdcAtSite`|
|`_kpasswd._tcp.<domain>`|SRV|RODC 以外の DC|`Rfc1510Kpwd`|
|`_kpasswd._udp.<domain>`|SRV|RODC 以外の DC|`Rfc1510UdpKpwd`|
|`_ldap._tcp.pdc._msdcs.<domain>`|SRV|PDC エミュレーター|`Pdc`|
|`_ldap._tcp.gc._msdcs.<forest>`|SRV|RODC 以外の GC|`Gc`|
|`_ldap._tcp.<site>._sites.gc._msdcs.<forest>`|SRV|すべての GC（RODC の GC は自サイトだけ）|`GcAtSite`|
|`_gc._tcp.<forest>`|SRV|RODC 以外の GC|`GenericGc`|
|`_gc._tcp.<site>._sites.<forest>`|SRV|すべての GC（RODC の GC は自サイトだけ）|`GenericGcAtSite`|
|`_ldap._tcp.<アプリケーション NC>`（例：`_ldap._tcp.DomainDnsZones.<domain>`）|SRV|そのアプリケーション NC を持つ DC|―|
|`_ldap._tcp.<site>._sites.<アプリケーション NC>`|SRV|そのアプリケーション NC を持つ DC|―|
|`<domain>`|A|DC（[2.3.9節](#ch05-dc-records-ff39d80)）|`LdapIpAddress`|
|`gc._msdcs.<forest>`|A|GC（[2.3.9節](#ch05-dc-records-ff39d80)）|`GcIpAddress`|
|`<DsaGuid>._msdcs.<forest>`|CNAME|DC（[2.3.1節](#ch05-dc-records-856b438)）|`DsaCname`|

SRV の TTL、priority、weight は DC の登録の設定から取られ、ポートは LDAP が389、GC が3268、Kerberos の KDC が88、パスワード変更が464 です[[23]](#ch05-ref-23)。priority はポリシー「Set Priority in the DC Locator DNS SRV records」で、weight はポリシー「Set Weight in the DC Locator DNS SRV records」で、DC ごとに変えられます。どちらも範囲は0〜65535 です[[19]](#ch05-ref-19)。Windows Server 2025 の Netlogon の[管理用テンプレート](../GLOSSARY.md#term-admx-adml)（`Netlogon.admx`）では、2つのポリシーは `Software\Policies\Microsoft\Netlogon\Parameters` に `LdapSrvPriority` と `LdapSrvWeight` の値を書きます。Windows Server 2025 の DC で確認すると、`netlogon.dns` の `_ldap`・`_gc` 系の SRV と、`_ldap._tcp.dc._msdcs` の DNS 応答（4台分）は priority が `0`、weight が `100` で、TTL は `600` 秒でした。

<a id="ch05-screen-verify-05-02-a-section" name="ch05-screen-verify-05-02-a-section"></a>

#### 2.3.5 _msdcs ゾーンの dc→_tcp にある SRV と Resolve-DnsName の正常応答の表示

権威 DNS サーバーを明示して `_ldap._tcp.dc._msdcs` の SRV レコードを照会すると、登録済みの書き込み可能 DC が一覧で返ります。末尾の `.` は検索サフィックスを付けない完全名であることを示します。

```powershell
Resolve-DnsName -Name '_ldap._tcp.dc._msdcs.ad.example.com.' -Type SRV `
    -Server dc01.ad.example.com -DnsOnly -NoHostsFile |
    Where-Object { $_.Section -eq 'Answer' -and $_.Type -eq 'SRV' } |
    Select-Object NameTarget,Port,Priority,Weight
```

<a id="ch05-screen-verify-05-02-a" name="ch05-screen-verify-05-02-a"></a>

![画面5-6a _msdcs ゾーンの dc→_tcp にある SRV](../images/captures/VERIFY-05-02-a.png)

**画面5-6a**　_msdcs ゾーンの dc→_tcp にある SRV

<a id="ch05-screen-verify-05-02-b" name="ch05-screen-verify-05-02-b"></a>

![画面5-6b _msdcs ゾーンの pdc→_tcp にある SRV](../images/captures/VERIFY-05-02-b.png)

**画面5-6b**　_msdcs ゾーンの pdc→_tcp にある SRV

<a id="ch05-screen-verify-05-02-c" name="ch05-screen-verify-05-02-c"></a>

![画面5-6c サイト Default-First-Site-Name の SRV](../images/captures/VERIFY-05-02-c.png)

**画面5-6c**　サイト Default-First-Site-Name の SRV

<a id="ch05-screen-verify-05-02-d" name="ch05-screen-verify-05-02-d"></a>

![画面5-6d _ldap の SRV のプロパティ](../images/captures/VERIFY-05-02-d.png)

**画面5-6d**　_ldap の SRV のプロパティ

DNS マネージャー（`dnsmgmt.msc`）で `_msdcs` ゾーンを開き、`dc`→`_tcp` を選ぶと、[画面5-6a](#ch05-screen-verify-05-02-a)のように表示されます（ここでは書き込み可能な `DC01` と `DC02` の2台が並んでいます。4台の書き込み可能 DC が稼働する構成では4台分が返ります）。`_kerberos` と `_ldap` が `DC01` と `DC02` の分で4行あり、データ列の `[0][100][88]` や `[0][100][389]` は、priority、weight、ポートの順の値に続いて対象のホスト名が並ぶ形式です。`pdc`→`_tcp` には（[画面5-6b](#ch05-screen-verify-05-02-b)）、PDC エミュレーターを持つ `DC01` の `_ldap` の1行だけがあります。ドメインゾーンの `_sites`→`Default-First-Site-Name`→`_tcp` には（[画面5-6c](#ch05-screen-verify-05-02-c)）、このサイトにある `DC01` と `DC02` が、`_ldap` と `_kerberos` に加えて、GC として `_gc`（ポート3268）も登録しています。レコードを開くと（[画面5-6d](#ch05-screen-verify-05-02-d)）、Priority（0）、Weight（100）、Port number（389）、Host offering this service が別々の欄に表示される構成です。表の所有名は、ゾーンの中ではラベルごとのフォルダー（`dc`→`_tcp`→`_ldap`）として並びます。`DC01` と `DC02` は同じ priority と weight で登録されているので、DNS の応答だけでは1台に決まらないこともわかります。なお、Timestamp 列に日時があるのは、これらが Netlogon によって動的に登録されたレコードだからであり、スカベンジングの対象になり得ます（[2.4.7節](#ch05-netlogon-registration-49010ce)）。

表の名前のうち、GC を探す `_ldap._tcp.gc._msdcs` の後ろに付くのはドメイン名ではなくフォレスト名です。GC はフォレスト全体を対象にするサービスなので、子ドメインのクライアントも、フォレストのルートの名前で GC を探します（[2.7.3節](#ch05-namespace-design-2d0aedc)）。一方、PDC エミュレーターはドメインごとに1台置かれ、`_ldap._tcp.pdc._msdcs` の後ろには各ドメインの名前が付きます（フォレスト全体で1台の「PDC サーバー」がある仕組みではありません）。このほか、ドメインの GUID を使う名前もあり、ドメインの表示名に左右されずに同じドメインを探せます（[2.3.1節](#ch05-dc-records-856b438)）。どのレコードを登録するかは DC の役割によって決まり、各 DC は自分の役割に応じた名前だけを登録します。[画面5-6b](#ch05-screen-verify-05-02-b)の PDC の名前に `DC01` しかないのはその例です。また、上の `Resolve-DnsName` で返る件数（たとえば4台構成の[画面5-6e](#ch05-screen-verify-05-24)では4件）は DNS の応答に含まれた候補の数であり、実際に到達できた DC の台数とは別です。候補が返っても参加やサインインが失敗するときは、[第70章](70-troubleshooting-diagnostics.md#ch70-dc-discovery-join)で、候補の名前解決とクライアントによる探索結果を分けて調べます。

<a id="ch05-observe-msdcs-ldap-srv-baseline" name="ch05-observe-msdcs-ldap-srv-baseline"></a>

PowerShell の `Resolve-DnsName` で同じ `_ldap._tcp.dc._msdcs` を照会すると、稼働中の書き込み可能 DC が次のように一覧で返ります。

```powershell
Resolve-DnsName -Name '_ldap._tcp.dc._msdcs.ad.example.com' -Type SRV |
    Select-Object Name, NameTarget, Port, Priority, Weight | Format-Table -AutoSize
```

<a id="ch05-screen-verify-05-24" name="ch05-screen-verify-05-24"></a>

![画面5-6e Resolve-DnsName による _ldap._tcp.dc._msdcs の SRV レコード一覧](../images/captures/VERIFY-05-24.png)

**画面5-6e**　Resolve-DnsName による _ldap._tcp.dc._msdcs の SRV レコード一覧

[画面5-6e](#ch05-screen-verify-05-24)では、この時点で稼働している書き込み可能な4台の DC（`dc01`・`dc03`・`dc04`・`dc02`）がすべて `Port : 389`・`Priority : 0`・`Weight : 100` で返り、その下に Additional セクションで一緒に返された A レコードのレコード名が表示されています（読み取り専用の `rodc01` は汎用 SRV には現れません）。

<a id="ch05-dc-records-f058a62" name="ch05-dc-records-f058a62"></a>

#### 2.3.6 汎用の LDAP の名前と DC の名前

`_ldap._tcp.<domain>` は、LDAP というサービスを TCP で提供するホストを表すだけで、名前からは、書き込み可能な Windows Server 2025 の DC かどうかまではわかりません。`dc._msdcs` を含む所有名は AD の DC に絞った名前ですが、DNS の応答はあくまで登録された情報です。その DC が求める機能を今も持っているかは、LDAP ping の応答（[画面5-18b](#ch05-screen-verify-05-04-b)）で初めて確かめられます。[[1]](#ch05-ref-1)[[2]](#ch05-ref-2)

`_ldap._tcp.<site>._sites.<domain>` と `_ldap._tcp.<site>._sites.dc._msdcs.<domain>` は、サイトに限定した探索を表します。サイトの部分の文字列は AD のサイトオブジェクトの名前から作られます。そのため、サイトの名前を変えると、DC が登録するサイト限定の名前も変わり、クライアントが覚えていた古いサイト名で照会しても見つからなくなります。この部分に入るのはサイトの名前だけなので、[組織単位](../GLOSSARY.md#term-ou)（OU）の名前を入れて部署ごとに探索させるといったことはできません。

Windows のクライアントは `DsGetDcName` を通して DC を探しますが、独自に作られた LDAP クライアントの中には、汎用の `_ldap._tcp.<domain>` の SRV だけを読んで、最初に返ったホストへ接続するものがあります。そうしたクライアントには、Netlogon のキャッシュ、LDAP ping、サイトによる探索のやり直しがありません。そのため、応答しない DC や遠いサイトの DC に接続し続けることがあり、同じドメインの DC を探していても、Windows のクライアントと同じ可用性が得られるとは限りません。

<a id="ch05-dc-records-c0b0c9b" name="ch05-dc-records-c0b0c9b"></a>

#### 2.3.7 GC の2つの名前とポート

GC には、AD の役割を示す `_ldap._tcp.gc._msdcs.<forest>` と、GC のサービスを示す `_gc._tcp.<forest>` の2つの所有名があります。サイト限定の名前では、どちらにも `_sites` の階層が入ります。どちらもフォレスト名を基準にしますが、どちらの名前を照会するかは、問い合わせを作る API やアプリケーションによって違います。そのため、DNS のレコードを手で管理していて片方だけを登録したり削除したりすると、その名前を使う方式のクライアントだけが失敗します。

通常の LDAP のポートは389、GC のポートは3268 です。389番ポートでの検索はその DC が持つパーティションだけを対象にし、フォレスト全体を対象にする検索は3268番ポートで受け付けられます。同様に、同じ DC でも Kerberos はポート88（`_kerberos._tcp`・`_kerberos._udp`）、パスワード変更はポート464（`_kpasswd._tcp`・`_kpasswd._udp`）という別の所有名とポートで登録されます。そのため、DNS のレコードを手で管理していて、GC の候補を389番ポートで登録してしまうと、ホストには届いても、期待するフォレスト全体の検索にはなりません。TLS で GC に接続するアプリケーションには、さらに3269番ポートと証明書の条件が関わります。

GC のチェックを外した DC に GC のレコードが残ると、DNS のレコードはその DC を GC として案内するのに、その DC はもう GC として働きません。逆に、チェックを付けた直後の DC は、ほかのドメインの部分レプリカがまだそろっていません。その間の DC を、GC として完全な結果を返すものとして固定的に使うと、検索の結果が欠けます。このため、GC の構成を変えたときは、設定、データの準備、DNS への広告、クライアントの接続のそれぞれが追いついたかを、別々に見る必要があります。

<a id="ch05-dc-records-84941f7" name="ch05-dc-records-84941f7"></a>

#### 2.3.8 PDC エミュレーター、KDC、パスワード変更サービス

`_ldap._tcp.pdc._msdcs.<domain>` は、各ドメインの PDC エミュレーターを探すための名前です。DC が登録するレコードは役割に合わせて変わります（[2.5節](#ch05-dc-locator)）。役割を移したときは、新しい保持者が登録したか、古い保持者の登録が残っていないかを確認してください。PDC エミュレーターはパスワードの変更や時刻の基準などで特別な役割を持ちますが（[第14章 2.5節](14-operations-masters.md#ch14-pdc-emulator)）、すべての LDAP 検索や Kerberos 認証が PDC に集まるわけではありません。

Kerberos には TCP と UDP の両方のレコードがあります。Windows Vista 以降の Kerberos クライアントは、既定では UDP を使わず最初から TCP 88 で KDC に接続します（UDP で要求するクライアントでも、応答が大きい場合は KDC が TCP への切り替えを求めます）。そのため、ファイアウォールで UDP 88だけを許可すると、既定の Windows クライアントの Kerberos 認証は失敗します。なお、SRV で KDC を見つけた後に、その KDC が応答するか、求める暗号や認証方式を受け付けるか、そのアカウントを扱えるかは、探索とは別の段階で決まります。

Kerberos にも、AD の DC としての役割を示す `_kerberos._tcp.dc._msdcs.<domain>` と、一般の Kerberos のサービスを示す `_kerberos._tcp.<domain>` の2種類の名前があります[[8]](#ch05-ref-8)。後者は RFC 1510 に従う KDC として登録される名前で、AD に固有の役割を前提にしないクライアントも照会します。どちらを照会するかは、クライアントが使う API と、求める機能によって決まります。レコードを手動で登録する場合は、DC の `Netlogon.dns` やレコードの一覧[[8]](#ch05-ref-8)で、用途に対応する所有名を確かめてください。

`_kpasswd._tcp.<domain>` と `_kpasswd._udp.<domain>` は、Kerberos のパスワード変更サービスを見つけるためのレコードです。パスワードの変更はチケットの取得とは別の処理であり、別のポート（464）を使います。そのため、88番ポートで通常の認証ができても、464番ポートが遮断されていたり、変更のサービスが動いていなかったりすれば、パスワードの変更は失敗します。

パスワードを変えた後に、一部の DC だけが古い状態に見える場合は、DNS による候補の選び方、実際に変更を受け付けた DC、AD DS の複製、PDC エミュレーターに関わる処理が関係します。名前解決が成功したことと、新しいパスワードがすべての DC に届いたことは別の事柄です。調査の記録には古いパスワードを残さず、変更を受け付けた DC、結果、DC ごとの状態だけを書いてください。

<a id="ch05-dc-records-ff39d80" name="ch05-dc-records-ff39d80"></a>

#### 2.3.9 SRV を使わないクライアントのための名前と逆引き

DC が登録するレコードには、SRV のほかにドメイン名そのもの（`ad.example.com`）へ各 DC のアドレスをひも付ける A レコードも含まれます[[8]](#ch05-ref-8)。これは SRV を解釈できない古いクライアントとの互換用の登録であり、現在の DC 探索は SRV を基準に動くため、この A レコードを SRV の代わりに使うことはできません。ドメイン名を名前解決すると複数の A レコードが返るのは、各 DC が自分のアドレスを同じ名前へ登録しているためであり、ドメイン全体が1台のホストであることを意味しません。

こうした名前には、ドメイン名そのものの A レコードのほか、`gc._msdcs.<forest>` の A レコードもあります[[8]](#ch05-ref-8)。どちらも歴史的に、SRV を解釈しない LDAP クライアントのために登録されてきました。そうしたクライアントは、LDAP のリフェラル（「この先は別のサーバーに問い合わせよ」という応答）に含まれるドメイン名を、この A レコードでアドレスに変えます。DC Locator がこれらのレコードだけを使って DC の役割を選ぶわけではありません。

ドメイン名を名前解決すると DC の数だけアドレスが返り、それは特定のサービス専用の仮想アドレスではありません。そのため、Web サイトの URL などに AD のドメイン名をそのまま使うと（たとえば `https://ad.example.com/`）、その名前は DC のアドレスに解決され、意図した Web サーバーには届きません。古いクライアントとの互換のための名前と、新しいサービスに付ける名前は、分けて設計する必要があります。なお、Netlogon がこれらのレコードを登録しないように設定することもできます[[8]](#ch05-ref-8)。

逆引きゾーンは IP ネットワークのアドレス範囲ごとに管理されるものであり、AD の OU やドメインの階層とは独立しています。PTR レコードは診断や一部のアプリケーションで使われますが、DC Locator が DC を探す基本経路は SRV から A/AAAA へ進む流れだけで完結します。したがって、PTR が未登録であっても DC 探索は成立し、逆に PTR がそろっていても SRV が欠けていれば DC は見つかりません。2つの欠落は別の障害です。

<a id="ch05-observe-netlogon-dns" name="ch05-observe-netlogon-dns"></a>

#### 2.3.10 Netlogon.dns の登録名一覧と各種名前解決の表示

DC が生成する `netlogon.dns` に含まれるレコード種別と所有名の全体像、およびドメイン GUID の SRV・ドメイン名の A・`gc._msdcs` の A・Kerberos・`kpasswd` の SRV・逆引き PTR の応答は、次のコマンドで一覧表示できます。

```powershell
Get-Content "$env:SystemRoot\System32\config\netlogon.dns" | ForEach-Object { $f = $_ -split '\s+'; '{0,-6} {1}' -f $f[3],$f[0] } | Sort-Object -Unique
$guid = (Get-ADDomain).ObjectGUID; "DomainGUID: $guid"
Resolve-DnsName "_ldap._tcp.$guid.domains._msdcs.ad.example.com" -Type SRV -DnsOnly | Format-Table Name,Type,NameTarget,Port -AutoSize
Resolve-DnsName ad.example.com -Type A -DnsOnly | Format-Table Name,Type,IPAddress -AutoSize
Resolve-DnsName gc._msdcs.ad.example.com -Type A -DnsOnly | Format-Table Name,Type,IPAddress -AutoSize
Resolve-DnsName _kerberos._tcp.dc._msdcs.ad.example.com -Type SRV -DnsOnly | Select-Object -First 4 | Format-Table Name,NameTarget,Port -AutoSize
Resolve-DnsName _kpasswd._udp.ad.example.com -Type SRV -DnsOnly | Select-Object -First 4 | Format-Table Name,NameTarget,Port -AutoSize
try { Resolve-DnsName 10.10.10.11 -Type PTR -DnsOnly -ErrorAction Stop | Format-Table Name,NameHost -AutoSize } catch { '[PTR] ' + $_.Exception.Message }
```

<a id="ch05-screen-verify-05-12-a" name="ch05-screen-verify-05-12-a"></a>

![画面5-7a Netlogon.dns の登録名一覧とドメイン GUID・ドメイン A・GC A の解決（前半）](../images/captures/VERIFY-05-12-a.png)

**画面5-7a**　Netlogon.dns の登録名一覧とドメイン GUID・ドメイン A・GC A の解決（前半）

<a id="ch05-screen-verify-05-12-b" name="ch05-screen-verify-05-12-b"></a>

![画面5-7b Kerberos・kpasswd の SRV 解決と逆引き PTR 不在の確認（後半）](../images/captures/VERIFY-05-12-b.png)

**画面5-7b**　Kerberos・kpasswd の SRV 解決と逆引き PTR 不在の確認（後半）

[画面5-7a](#ch05-screen-verify-05-12-a)と[画面5-7b](#ch05-screen-verify-05-12-b)では、1台の DC の `netlogon.dns` に A・CNAME（DSA GUID）・各種 SRV（サイト別・汎用・PDC・GC・ドメイン GUID・Kerberos・`kpasswd`）がまとめて並んでいます。ドメイン名自体の A にはこのドメインの4つのアドレス、フォレスト全体の `gc._msdcs` の A には子ドメインを含む5つのアドレスが返る一方、逆引き PTR の問い合わせは `DNS name does not exist` となっています。逆引きゾーンが未作成の環境でも、DC 探索自体は正引きの SRV・A・CNAME によって成立することがわかります。

さらに詳しく：[3.1 名前ごとのオブジェクトとレコードごとの値](#ch05-ad-zone-storage-6dbb76f)

<a id="ch05-netlogon-registration" name="ch05-netlogon-registration"></a>

### 2.4 Netlogon による登録と動的更新

[2.3節](#ch05-dc-records)のレコードは、DC の Netlogon が動的更新で登録し、DNS サーバーがそれを受け付けます。登録が実際に役立つには、更新が権威サーバーに届くこと、更新が認証されて ACL で許されること、その結果がほかの DNS サーバーに複製されることが、すべてそろう必要があります。

<a id="ch05-netlogon-registration-d067b04" name="ch05-netlogon-registration-d067b04"></a>

#### 2.4.1 Netlogon が登録するレコードと更新の手順

DC の Netlogon サービスは、その DC が提供する機能（LDAP、Kerberos、GC、PDC エミュレーターなど）と所属するサイトから、登録すべき Locator レコードを決めます。Netlogon はサービスの開始時にこれらを登録し、機能、サイト、アドレスが変わったときにも登録をやり直します。構成が変わらない間も、既定では1時間（3,600秒）ごとに再登録します。ゾーンのエージングが有効なときは、同じ内容の再登録は無更新期間（既定7日）の間タイムスタンプを変えず、その後の更新期間に入ってはじめて新しくなります[[35]](#ch05-ref-35)。この間隔は、[グループポリシー](../GLOSSARY.md#term-group-policy)「Specify Refresh Interval of the DC Locator DNS records」とレジストリ値 `DnsRefreshInterval` で調整できます[[1]](#ch05-ref-1)[[2]](#ch05-ref-2)[[19]](#ch05-ref-19)[[26]](#ch05-ref-26)。一方、DC 自身のホスト名の A/AAAA は、ほかのコンピューターと同じく DNS クライアントの仕組みで登録されます。登録する主体が違うので、SRV は正しいのにホスト名の A だけが古い、という状態が起こり得ます。障害を調べるときに両方を見るのはこのためです。

登録には動的更新（RFC 2136）が使われます。登録する側はまず、名前が属するゾーンの SOA を問い合わせて、更新を受け付けるサーバー（SOA のプライマリ）を調べ、そこへ更新を送ります。AD 統合ゾーンでは、書き込み可能な DC 上の DNS サーバーは応答時に自分をプライマリとして SOA に入れて返すので、ゾーンを持つ書き込み可能な DC のどれもが更新先になり得ます[[7]](#ch05-ref-7)（RODC 上の DNS サーバーは書き込み可能な DC を返します。実機確認は[2.2.7節](#ch05-observe-rodc-dns)・[2.4.3節](#ch05-observe-adi-soa-per-dc)）。AD 統合ゾーンの既定の設定（Secure only、[2.2.4節](#ch05-observe-dns-secure-dynamic-update)）では、署名のない更新でレコードを書き換えることはできません。登録する側は、署名のない更新が拒否されると、Kerberos を使って DNS サーバーとセキュリティコンテキストを確立し（TKEY）、そのコンテキストで署名した更新（TSIG）を送り直します。この方式を GSS-TSIG と呼びます。DNS サーバーは登録する側の資格情報で AD DS の dnsNode オブジェクトを書き換えるので、オブジェクトの ACL が許さない更新は失敗します[[7]](#ch05-ref-7)。このため、AD 統合ゾーンだからといって、どのコンピューターでもほかの DC のレコードを書き換えられるわけではありません。逆に、古いアカウントが所有者のままのレコードが残っていると、同じ名前で作り直した機器からの更新が拒否されることがあります（[2.4.5節](#ch05-netlogon-registration-e048ed8)）。

DC の動的更新が進む流れを、DC・DNS サーバー・AD DS のやり取りとして[図5-8](#figure-05-dns-ad-10)に示します。

<a id="figure-05-dns-ad-10" name="figure-05-dns-ad-10"></a>

![図5-8 DC が動的更新でレコードを登録する手順](../images/05-dns-ad-10.png)

**図5-8**　DC が動的更新でレコードを登録する手順

[図5-8](#figure-05-dns-ad-10)のように、DC の Netlogon はまず SOA レコードで更新先の DNS サーバーを調べ（1）、署名なしの動的更新を送ります（2）。Secure only に設定されたゾーンはこれを拒否するため、DC は Kerberos で DNS サーバーとセキュリティコンテキストを確立し（3）、TSIG で署名した更新を送り直します（4）。DNS サーバーは登録元の資格情報を使って AD DS 上の dnsNode を書き換えるため、更新が成功するのは ACL で許可されている場合だけです（5）。

<a id="ch05-netlogon-registration-27ee016" name="ch05-netlogon-registration-27ee016"></a>

#### 2.4.2 更新を受け付ける権威サーバー

動的更新をするクライアントは、まず自分の名前が属するゾーンの SOA を、設定された DNS サーバーに問い合わせます。その DNS サーバーがゾーンの権威でなくても、SOA の応答から、更新を受け付けるプライマリのサーバーがわかります。クライアントはそこへ更新を送り、失敗すればゾーンの NS を問い合わせて、ほかの権威サーバーも順に試します[[7]](#ch05-ref-7)。そのため、クライアントに設定した DNS サーバーと、実際に更新を受け付けた権威 DNS サーバーは違うことがあります。

この違いが問題になるのは、問い合わせは成功するのに更新だけが失敗する場合です。たとえば、クライアントが問い合わせる DNS サーバーはゾーンを持たず、ゾーンを持つ DNS サーバーへ転送しているだけの構成では、クライアントから SOA のサーバーまで53番ポートで直接届かなければ、名前の解決はできても更新はできません[[17]](#ch05-ref-17)。利用者の名前解決は正常に見えるのに、DC や端末の登録だけが失敗するのはこのような場合です。更新が失敗したときは、設定した DNS サーバーの応答だけでなく、SOA で返された更新先と、そこまでの経路を調べます。

AD 統合ゾーンでは、書き込み可能な DC 上の DNS サーバーが返す SOA のプライマリは、応答した DNS サーバー自身です（RODC 上の DNS サーバーに問い合わせた場合は書き込み可能な DC が返ります。[2.2.7節](#ch05-observe-rodc-dns)）[[7]](#ch05-ref-7)。ゾーンを持つ書き込み可能な DC のどれもが更新先になりうるので、1台のファイルベースのプライマリのように、更新先が常に決まっているわけではありません。どの DNS サーバーがどの NC を持つか、書き込み可能か、セキュリティで保護された更新を受け付けるかを、更新先ごとに確かめる必要があります。

<a id="ch05-observe-adi-soa-per-dc" name="ch05-observe-adi-soa-per-dc"></a>

#### 2.4.3 AD 統合ゾーンの SOA レコード PrimaryServer の表示

3台の書き込み可能な DNS 兼務 DC に対して同じ AD 統合ゾーンの SOA レコードを問い合わせると、それぞれの DC が自分自身のホスト名を `PrimaryServer` として返します。

```powershell
@('10.10.10.11', '10.10.10.12', '10.10.10.13') | ForEach-Object {
    $s = Resolve-DnsName -Name 'ad.example.com' -Type SOA -Server $_ | Where-Object Type -eq 'SOA'
    [pscustomobject]@{ Server = $_; PrimaryServer = $s.PrimaryServer; Serial = $s.SerialNumber; TTL = $s.TTL }
} | Format-Table -AutoSize
```

<a id="ch05-screen-verify-05-18" name="ch05-screen-verify-05-18"></a>

![画面5-8 複数台の DC へ問い合わせた AD 統合ゾーン SOA の PrimaryServer 比較](../images/captures/VERIFY-05-18.png)

**画面5-8**　複数台の DC へ問い合わせた AD 統合ゾーン SOA の PrimaryServer 比較

[画面5-8](#ch05-screen-verify-05-18)では、`10.10.10.11`（`dc01`）、`10.10.10.12`（`dc02`）、`10.10.10.13`（`dc03`）に同じゾーンの SOA を問い合わせた結果、`PrimaryServer` がそれぞれ問い合わせ先の DC 自身の FQDN になっています（[2.2.7節](#ch05-observe-rodc-dns)の RODC とは対照的です）。また、`dc01` と `dc02` の `Serial` が `748` であるのに対し別サイトの `dc03` が `764` となっており、AD 統合ゾーンでは SOA シリアル番号も各 DNS サーバーがローカルに管理していること（[2.2.5節](#ch05-ad-zone-storage-31a977b)）が確認できます。

<a id="ch05-netlogon-registration-79b6d68" name="ch05-netlogon-registration-79b6d68"></a>

#### 2.4.4 更新の認証と認可

セキュリティで保護された動的更新は、更新する主体の認証と、その主体が対象の DNS オブジェクトを書き換えられるかという認可を組み合わせたものです。GSS-TSIG は、更新のメッセージに Kerberos に基づく署名を付けて、送り手を確かめる仕組みです[[7]](#ch05-ref-7)。通常の DNS の問い合わせを暗号化するものでも、レコードの中身を暗号化して保存するものでもありません。

名前を作った主体と、後で更新する主体が違うと、ACL によって更新が拒否されます。端末自身が自分のレコードを登録する構成、DHCP サーバーが端末の代わりに登録する構成、DC の Netlogon がサービスのレコードを登録する構成では、それぞれ所有者が違います（[2.4.5節](#ch05-netlogon-registration-e048ed8)）。所有者を広い共通のアカウントに変えれば、まとめて管理しやすくなりますが、そのアカウントが悪用されたときに書き換えられる範囲も広がります。

セキュリティで保護された更新はフォレスト内で GC が利用できる状態である必要があり[[27]](#ch05-ref-27)、Kerberos に必要な DNS や時刻が壊れていると更新そのものの認証も失敗します。このとき、ゾーンの動的更新を、保護されない更新も受け付ける設定（Nonsecure and secure）に変えれば更新は通るかもしれませんが、原因は残ったままであり、ほかの主体が名前を勝手に登録できる危険が増えます。そのため、保護されない更新への緩和は標準の修復手段にはなりません。

動的更新を誰に許すかと、ゾーン転送を誰に許すかは、別の設定で決まります。セキュリティで保護された更新は、レコードを書き換えようとする相手が正当かどうかを確かめる仕組みであり、ゾーンの内容を誰に渡すかには関係しません。ゾーン転送をどの相手にも許していれば、更新を保護していても、DC やサーバーの一覧を含むゾーンの全体を、DNS サーバーに届く誰にでも読み取られます。そのため、更新の権限、ゾーン転送の相手、再帰問い合わせを受け付ける相手は、それぞれ別に絞る必要があります。

<a id="ch05-netlogon-registration-e048ed8" name="ch05-netlogon-registration-e048ed8"></a>

#### 2.4.5 レコードの所有者と名前の使い直し

同じホスト名を別の機器で使い直すときは、古い DNS のノードの所有者と ACL、レコードが静的か動的か、タイムスタンプを先に調べます。AD のコンピューターアカウントを削除して同じ名前で作り直しても、新しいアカウントの[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）は古いアカウントとは違います。Secure only のゾーンでは、古いアカウントが登録したレコードが残っていると、ほかのコンピューターはその名前のレコードを登録できません[[7]](#ch05-ref-7)。名前は同じでも、新しい機器は古い SID のアカウントとは別の主体なので、そのレコードを更新できないのです。

古いアカウントが所有者のまま残っているときに更新が拒否される流れと、名前の再利用前に確認すべき項目を[図5-9](#figure-05-dns-ad-11)に示します。

<a id="figure-05-dns-ad-11" name="figure-05-dns-ad-11"></a>

![図5-9 同じ名前を作り直すと更新が拒否される](../images/05-dns-ad-11.png)

**図5-9**　同じ名前を作り直すと更新が拒否される

[図5-9](#figure-05-dns-ad-11)から分かるとおり、作り直したアカウントの機器が動的更新を送ると（1）、DNS サーバーは該当する dnsNode の ACL を確認します（2）。ノードの所有者が以前のコンピューターアカウントの SID のまま残っているため、新しいアカウントからの更新は権限不足で拒否されます（3）。同じホスト名を使い直す前に、既存ノードの所有者と ACL、レコードが静的か動的か、タイムスタンプを先に確認しておく必要があります。

反対に、DNS のレコードを書き換える権限を広く与えすぎると、別の機器が DC の重要なレコードを書き換えたり消したりできるようになります。セキュリティで保護された動的更新では、誰が認証されたかと、その主体がどの dnsNode を書き換える権限を持つかの2点で、更新の可否が決まります。DNS ゾーンの管理者、Netlogon として登録する DC のコンピューターアカウント、クライアントの代わりに登録する DHCP サーバーは、それぞれ別の主体としてレコードの所有者になります。DHCP サーバーが登録したレコードはクライアント自身が更新できず、その逆も同じなので[[17]](#ch05-ref-17)、どの主体に登録させるかを決めておかないと、後で更新できないレコードが残ります。

<a id="ch05-netlogon-registration-6357939" name="ch05-netlogon-registration-6357939"></a>

#### 2.4.6 動的更新を受け付けない DNS サーバーと `Netlogon.dns`

DNS サーバーは Microsoft DNS である必要はなく、SRV レコードを扱えれば構いません。ただし、動的更新を受け付けない DNS サーバーを使うと、Netlogon は登録できないので、必要なレコードを管理者が手で維持することになります。DC の追加、サイトの変更、GC の追加や削除、アドレスの変更、DC の撤去のたびに、対応するレコードを手で直す必要があり、運用の負担が増えます。手で登録するときの一覧になるのが、DC 上の `%SystemRoot%\System32\Config\Netlogon.dns` です。Netlogon は、その DC が登録すべきレコードをこのファイルにゾーンファイルの形式で書き出します。DNS サーバーが動的更新を受け付けないと、DC は NETLOGON のイベント 5773 で、このファイルのレコードを DNS サーバーに追加するよう求めます[[2]](#ch05-ref-2)[[16]](#ch05-ref-16)。ただし、このファイルにあるのは登録しようとしたレコードであり、DNS への登録が成功したかどうかは示しません。登録の結果は、DNS サーバーに問い合わせるか、`nltest /dsquerydns` で DC 固有のレコードの最後の更新の状態を読んで確かめます[[15]](#ch05-ref-15)。

実機で確かめる：[4.5 SRV 削除と Netlogon による再登録を確認する](#ch05-observe-netlogon-registration)

<a id="ch05-netlogon-registration-49010ce" name="ch05-netlogon-registration-49010ce"></a>

#### 2.4.7 登録の伝播とスカベンジング

1台の権威 DNS サーバーが更新に成功を返しても、それはそのサーバーに書き込まれたことを示すだけです。ほかの複製に伝わったか、再帰 DNS サーバーのキャッシュが期限切れになったか、Locator が新しい DC を選び直したか、既存の LDAP 接続が移ったかは、それぞれ別の段階です。登録の直後に1台の DNS サーバーに問い合わせただけで確認を終えると、遠い拠点に古い値が残っていても気付けません（[画面5-21a](#ch05-screen-verify-05-03-a)・[画面5-21b](#ch05-screen-verify-05-03-b)）。

動的に登録されたレコードには、タイムスタンプが付きます（[画面5-6a](#ch05-screen-verify-05-02-a)の Timestamp 列）。内容が変わる更新ではタイムスタンプが新しくなり、同じ内容の再登録では、無更新期間（既定7日）が過ぎた後にだけ新しくなります[[35]](#ch05-ref-35)。スカベンジングは、このタイムスタンプが一定の期間更新されていないレコードを古いものとみなして削除する仕組みです。手で作った静的なレコードにはタイムスタンプがないので、スカベンジングでは消えません。逆に、正常に動いている DC でも、DNS への定期更新が失敗し続けてタイムスタンプが古くなれば、その DC のレコードは削除され得ます。また、Netlogon の定期更新間隔（`DnsRefreshInterval`、既定1時間）をゾーンの更新（Refresh）期間より長く設定すると、正常な DC のレコードまでスカベンジングで消されるおそれがあるため、ゾーンの Refresh 期間より短く保ちます[[19]](#ch05-ref-19)[[26]](#ch05-ref-26)。削除されるまでは古いレコードで探索できるので、更新の失敗は、スカベンジングが動いた時点で初めて障害として表に出ます。スカベンジングは、ゾーンの Aging の設定と、DNS サーバーのスカベンジングの設定の両方を有効にしたときに動きます。無更新期間と更新期間の決め方や、有効化前に削除対象を調べる手順は、[第6章 2.9節](06-dns.md#ch06-aging-scavenging)のスカベンジング設計に従います。

レコードのタイムスタンプが古いことと、サービスそのものが動いていないことは別です。更新の失敗に気付かないままスカベンジングを有効にすると、動いているサービスのレコードが消えます。そのため、スカベンジングを有効にするなら、更新の失敗を先に見つけておく必要があります。

登録の状態を確かめるには、DC が登録すべきと考えているレコード（`Netlogon.dns`）、実際の権威 DNS サーバーの応答、Netlogon の更新の結果（`nltest /dsquerydns`）、AD DS の複製の状態を組み合わせます。`Netlogon.dns` は登録の意図を示すだけで、ほかの DNS サーバーに届いた証拠にはなりません。DNS マネージャーの表示も、クライアントが使った再帰 DNS サーバーのキャッシュと同じとは限りません。

動的更新と複製の経路上で、登録状態を確かめる3つの確認先を[図5-10](#figure-05-dns-ad-12)に示します。

<a id="figure-05-dns-ad-12" name="figure-05-dns-ad-12"></a>

![図5-10 登録を確かめる3つの場所](../images/05-dns-ad-12.png)

**図5-10**　登録を確かめる3つの場所

[図5-10](#figure-05-dns-ad-12)に整理したように、DC が動的更新を送り（1）、更新を受けた DNS サーバーから AD DS の複製で別の DNS サーバーへ変更が伝わります（2）。どこで食い違いが起きているかを切り分けるため、確認先は3つに分けます。DC 側の記録では登録しようとした一覧（`Netlogon.dns`）と直近の更新結果（`nltest /dsquerydns`）を確かめ、更新先の DNS サーバーでは書き込み自体の成否を見ます。別の DNS サーバーの応答は複製が届いてから変わるため、AD DS の複製状態と合わせて判断します。

<a id="ch05-netlogon-registration-eb4b33d" name="ch05-netlogon-registration-eb4b33d"></a>

#### 2.4.8 DC を撤去したときのレコード

DC を正常に降格する場合は、降格の処理の中でその DC の Locator レコードが整理されます。しかし、強制的な撤去、通信の障害、ホストの消失では、レコードが残ることがあります。残りうる範囲は一般の SRV だけでなく、サイト限定の SRV、GC や PDC の役割のレコード、DSA GUID の CNAME、A/AAAA、NS レコードや委任の対象にまで及びます。ホストのレコードの登録解除には `nltest /dsderegdns` も使えます[[15]](#ch05-ref-15)。ただし、名前のパターンで一括して削除すると、現在動いている DC のレコードや、ほかの用途と共有している名前まで消してしまうおそれがあります。削除する前に、対象が稼働中の DC や共有の名前に使われていないことを確かめてください。

DNS のレコードを削除しても、AD DS の中に残ったその DC の Server オブジェクトや NTDS Settings オブジェクト（メタデータ）は消えません。逆にメタデータを整理しても、DNS のレコードは残り得ます。片方だけを整理すると、ほかの DC は存在しない DC を複製の相手として扱い続けたり、クライアントが存在しない DC を候補にしたりして、複製のトポロジーと Locator の両方が整いません。また、撤去した DC を後でバックアップから戻すことを考えているなら、その DC を今のフォレストにそのままつないでよいかを、復旧の手順として別に判断する必要があります。戻した DC は、撤去した時点の古い状態のまま複製に加わることになるからです。

実機で確かめる：[4.5 SRV 削除と Netlogon による再登録を確認する](#ch05-observe-netlogon-registration)

さらに詳しく：[3.1 名前ごとのオブジェクトとレコードごとの値](#ch05-ad-zone-storage-6dbb76f)、[3.3 Windows Server 2025 の変更点](#ch05-version-differences)

<a id="ch05-dc-locator" name="ch05-dc-locator"></a>

### 2.5 DC Locator が DC を見つける流れ

クライアントが DC を探す処理を DC Locator と呼び、クライアントの Netlogon が処理します（[2.1.2節](#ch05-dns-for-ad-8e2ba7e)の表）。DC Locator は DNS の SRV で候補を得た後、候補の DC に直接問い合わせて応答を確かめてから1台を選びます。

<a id="ch05-dc-locator-c18a841" name="ch05-dc-locator-c18a841"></a>

#### 2.5.1 探索の順序

アプリケーションが DC を必要としたとき、DC Locator は次の順に処理します（[第1章 2.7.1節](01-domains-forests.md#ch01-dc-locator-eafbcce)で示した4段階の絞り込みを、キャッシュ確認とサイトの再照会まで展開した手順です）。LDAP ping とは、UDP 389 で送る認証なしの LDAP の検索で、DC はこれに応えて、稼働していることと、自分のドメイン、機能、サイトなどの情報を返します。

1. 呼び出し元が `DsGetDcName` などを使い、ドメインと必要な機能（GC、KDC、PDC、書き込み可能、Windows Server 2025 の DC を求める `DS_DIRECTORY_SERVICE_13_REQUIRED`[[5]](#ch05-ref-5) など）をローカル Netlogon へ渡します。
2. ローカル Netlogon は、利用可能なキャッシュと名前の対応付けを確認します。短い名前でも FQDN へ対応付けられれば DNS 方式で探索します。
3. ローカル Netlogon は、クライアントの所属サイトをすでに記憶していればそのサイト限定の SRV を、まだ知らなければサイトを限定しない汎用の SRV を DNS へ問い合わせ、対象ホストのアドレスを得ます。
4. ローカル Netlogon は、候補 DC へ LDAP の UDP 検索（LDAP ping）を送ります。
5. ローカル Netlogon は、応答内容からドメイン、提供機能、サイト情報などを確認し、要求を満たす DC を選びます。
6. 応答で返されたクライアントのサイトが問い合わせに使ったサイトと異なり、応答した DC がそのサイトをカバーしておらず、そのサイトではまだ探していなければ、ローカル Netlogon は返されたサイト名のサイト限定 SRV を DNS へ再照会して同じ手順で確かめます。そのサイトですでに探している場合は、最適でないサイトの DC を使います[[1]](#ch05-ref-1)[[12]](#ch05-ref-12)。
7. 選択結果を呼び出し元へ返してキャッシュし、呼び出し元が認証や LDAP 接続などを開始します。[[1]](#ch05-ref-1)

これら7つの段階がつながる流れを[図5-11](#figure-05-dns-ad-13)に示します。

<a id="figure-05-dns-ad-13" name="figure-05-dns-ad-13"></a>

![図5-11 DC Locator の処理の順序](../images/05-dns-ad-13.png)

**図5-11**　DC Locator の処理の順序

[図5-11](#figure-05-dns-ad-13)のように、DC Locator は呼び出しを受け取ると、まずキャッシュを確認し、該当する DC がなければ DNS への問い合わせと LDAP ping を順に実行します。返ってきた応答から要求条件を満たす DC を選び、必要に応じてサイトで絞り込んだうえで、結果を呼び出し元へ返してキャッシュに保存します。保存したキャッシュは次の要求でも同じ DC を再利用するために使われます。

<a id="ch05-observe-client-site-and-dc-locator" name="ch05-observe-client-site-and-dc-locator"></a>

#### 2.5.2 クライアント所属サイトと検出 DC の対応の表示

クライアント端末が認識している所属サイト名と、選択された DC のサイトおよび提供機能フラグの対応は、`nltest /dsgetsite` と `nltest /dsgetdc` の出力で照合できます（サイト判定の仕組みは[2.6.2節](#ch05-site-selection-4810432)）。

```powershell
nltest /dsgetsite
nltest /dsgetdc:ad.example.com | Select-Object -First 10
```

<a id="ch05-screen-verify-05-23" name="ch05-screen-verify-05-23"></a>

![画面5-9 クライアント端末の nltest /dsgetsite および/dsgetdc 出力](../images/captures/VERIFY-05-23.png)

**画面5-9**　クライアント端末の nltest /dsgetsite および/dsgetdc 出力

[画面5-9](#ch05-screen-verify-05-23)では、`nltest /dsgetsite` の出力と `nltest /dsgetdc` の `Our Site Name` および `Dc Site Name` がいずれも `Default-First-Site-Name` で一致し、`Flags` に `CLOSE_SITE`・`WRITABLE`・`GC`・`KDC`・`DS_13` などが並んでいます。クライアントのサイト判定と最寄り DC の選択が正常にそろっているときの基本形です。

<a id="ch05-dc-locator-f8af8e9" name="ch05-dc-locator-f8af8e9"></a>

#### 2.5.3 DNS の問い合わせと LDAP ping

[画面5-18a](#ch05-screen-verify-05-04-a)の探索を例に、1回の探索で交わされるパケットの流れを[図5-12](#figure-05-dns-ad-14)に示します。

<a id="figure-05-dns-ad-14" name="figure-05-dns-ad-14"></a>

![図5-12 DNS の問い合わせから LDAP ping まで](../images/05-dns-ad-14.png)

**図5-12**　DNS の問い合わせから LDAP ping まで

[図5-12](#figure-05-dns-ad-14)が示すように、クライアントはまずサイト限定の名前で SRV を問い合わせ（1）、3台の DC 候補を受け取ります（2）。続いて候補の1台について A レコードを問い合わせ（3）、その DC の IP アドレスを得ます（4）。最後にその DC へ UDP 389 のコネクションレス LDAP（CLDAP）で LDAP ping を送り（5）、`Server Site` と `Client Site` を含む応答を受け取って探索を終えます（6）。この例では一連のやり取りが4ミリ秒足らずで終わります。この一連のパケットの記録は、[4.3.1節](#ch05-screen-verify-05-04-a-section)の[画面5-18a](#ch05-screen-verify-05-04-a)と[画面5-18b](#ch05-screen-verify-05-04-b)に示しています。

LDAP ping は、ユーザー名とパスワードで LDAP にバインドして検索する通常の処理とは違います。認証をせずに UDP で1回問い合わせ、DC がその時点で応答できることと、DC の機能やサイトを確かめるだけの処理です。ICMP の ping とも別物なので、ICMP の ping が通っても LDAP ping が通るとは限りません。UDP 389 を遮断して TCP 389だけを許可したネットワークでは、管理ツールからの LDAP 接続は成功するのに、DC Locator は候補の DC が応答できることを確かめられず、DC の探索が失敗することがあります（[画面5-25b](#ch05-screen-verify-05-10-b)）。

実機で確かめる：[4.3.1 DC 探索の DNS と CLDAP のパケットと SRV の応答の中身](#ch05-screen-verify-05-04-a-section)、[4.3.2 サイト指定 SRV レコード問い合わせ時の DNS（UDP 53）通信](#ch05-observe-site-srv-query-pktmon)、[4.7.5 LDAP ping と通常の LDAP](#ch05-diagnosis-b4c3957)

<a id="ch05-dc-locator-e2795c7" name="ch05-dc-locator-e2795c7"></a>

#### 2.5.4 候補の選択と DC のキャッシュ

DC Locator は、最初に応答した DC の情報を返します[[1]](#ch05-ref-1)。ここでいう「最初」は、その呼び出しの条件を満たす候補の中での最初です。DC Locator は、毎回すべての DC に一斉に問い合わせて最も速いものを選ぶのではありません。サイト限定の SRV で候補を絞る、GC が必要なら GC の SRV を照会する、というように、アプリケーションが指定したドメインとフラグでまず候補が決まり、その中で最初に応答した DC が選ばれます。

DC Locator は選んだ DC をキャッシュし、次の要求でも同じ DC を使います[[1]](#ch05-ref-1)。同じ DC を使い続けることで探索の負荷を抑えられ、複製の遅れによる見え方の揺れも避けられます。

最適なサイトの DC であっても、永続的に固定されるわけではありません。既定では12時間ごとに強制的な再探索（Force Rediscovery、ポリシーの `ForceRediscoveryInterval` で変更可能）が行われ、新しく追加された DC もそのタイミングで候補に入ります[[19]](#ch05-ref-19)。呼び出し元が `DS_FORCE_REDISCOVERY` フラグ（`nltest /dsgetdc:<ドメイン名> /force`）を指定すれば、キャッシュを使わず即座に再探索させることもできます。

Windows Server 2025 では `DC Locator (Client)`、`DC Locator (DC)`、`DC Locator (Netlogon)` の3つのパフォーマンスカウンターセットが追加されており、要求フラグ別の呼び出し数、Netlogon キャッシュのヒット・ミス、DNS クエリ失敗、UDP やメールスロット ping の待機時間を確かめられます[[28]](#ch05-ref-28)（[第69章 3.1節](69-performance-resource-consumption.md#ch69-server2025-performance)）。

キャッシュが有効な間は、DNS を直した直後でもクライアントが以前の DC に接続し続けることがあります。DNS クライアントのキャッシュと Netlogon の DC のキャッシュは別々にあり（[2.5.5節](#ch05-observe-netlogon-and-dns-cache)）、さらに、アプリケーションがすでに張っている接続は、DNS のレコードを直しても別の DC へ移りません。古い DC が使われているときは、どのキャッシュと接続が残っているかを分けて見ます。

権威 DNS サーバーのレコードを直した後も古い答えが残りうる場所を[図5-13](#figure-05-dns-ad-15)に示します。

<a id="figure-05-dns-ad-15" name="figure-05-dns-ad-15"></a>

![図5-13 古い答えが残る場所](../images/05-dns-ad-15.png)

**図5-13**　古い答えが残る場所

[図5-13](#figure-05-dns-ad-15)から読み取れるように、権威 DNS サーバーのレコードを修正しても、その先にある3つの層に古い情報が残り得ます。DNS クライアントは TTL が切れるまで古い応答を返し続け、Netlogon は DC を選び直すまで同じ DC を保持します。さらに、アプリケーションがすでに張っている接続は DNS を変えても別の DC へは切り替わりません。

<a id="ch05-observe-netlogon-and-dns-cache" name="ch05-observe-netlogon-and-dns-cache"></a>

#### 2.5.5 Netlogon DC キャッシュと DNS クライアントキャッシュの表示

クライアント端末上で Netlogon が持つ DC 検出キャッシュ（`/force` なしの `nltest /dsgetdc`）と、OS の DNS クライアントキャッシュ（`Get-DnsClientCache`）の残り TTL およびエントリ内容は、次のように並べて確認できます。

```powershell
nltest /dsgetdc:ad.example.com | Select-Object -First 8
Get-DnsClientCache | Select-Object -First 8 Entry, RecordName, TimeToLive, Data | Format-Table -AutoSize
```

<a id="ch05-screen-verify-05-26" name="ch05-screen-verify-05-26"></a>

![画面5-10 クライアント端末の Netlogon DC キャッシュ（nltest /dsgetdc）と DNS クライアントキャッシュ](../images/captures/VERIFY-05-26.png)

**画面5-10**　クライアント端末の Netlogon DC キャッシュ（nltest /dsgetdc）と DNS クライアントキャッシュ

[画面5-10](#ch05-screen-verify-05-26)では、`/force` を付けない `nltest /dsgetdc` が Netlogon にキャッシュ済みの `DC02` を即座に返す一方、下段の `Get-DnsClientCache` では各 DNS レコード（`DC02`・`DC01`・子ドメインの SRV など）がそれぞれの `TimeToLive`（560秒〜3,560秒）で独立に保持されています。2.5.4節のとおり、`ipconfig /flushdns` で DNS クライアントキャッシュだけを消しても Netlogon の DC キャッシュは残るため、DC の切り替えを試すときは両方の層を意識する必要があります。

実機で確かめる：[4.3 DC Locator の探索パケットを確認する](#ch05-observe-dc-locator)

さらに詳しく：[3.2 NetBIOS 名による探索と短い名前の対応付け](#ch05-flat-name-discovery)、[3.3 Windows Server 2025 の変更点](#ch05-version-differences)

<a id="ch05-site-selection" name="ch05-site-selection"></a>

### 2.6 サイトの判定と最寄りの DC

[2.5節](#ch05-dc-locator)の探索で、DC は、クライアントの IP アドレスをサブネット定義と照合してそのサイトを決め、LDAP ping の応答に入れて返します。クライアントはその応答を使って自サイトの DC へ探索を絞り込みます。自サイトに DC がなければ、近くのサイトの DC が自動サイトカバレッジでそのサイトの SRV を代わりに登録します（サイトそのものの役割は[第1章 2.7節](01-domains-forests.md#ch01-dc-locator)、[サイトリンク](../GLOSSARY.md#term-site-link)と複製の経路は[第12章 2.3節](12-replication-topology.md#ch12-site-links)で扱います）。

<a id="ch05-site-selection-3e71a0f" name="ch05-site-selection-3e71a0f"></a>

#### 2.6.1 サイトとサブネットのデータ構造

AD のサイトは互いに高速で安定した通信ができる範囲を表します。サブネットオブジェクトは IP アドレスの範囲をサイトへ対応付けます。DC Locator では、クライアントの IP アドレスがどのサブネットに入るかで、クライアントのサイトが決まります。OU は管理のための論理的な入れ物であり、クライアントがどの OU にあるかは、どの DC が近いかの判断に使われません。

サイトは構成 NC の Sites コンテナー、サブネットはその Subnets コンテナーに格納されます。サブネットオブジェクトの `siteObject` は対応するサイト識別名（[DN](../GLOSSARY.md#term-dn)）を指します。各サブネットの対応先は1つであり、1つのサイトに複数サブネットを割り当てられます。[[2]](#ch05-ref-2)

たとえば `10.20.0.0/16` を HQ、`10.20.40.0/24` を Branch に対応付けると、範囲が重なるので、`10.20.40.5` のようなアドレスは両方のサブネットに含まれます。このときクライアントのサイトを決めるのは、最も長いプレフィックスで一致するサブネット（この例では `/24` の Branch）であり、一覧での表示順や OU の名前ではありません[[2]](#ch05-ref-2)（[第12章 2.1.4節](12-replication-topology.md#ch12-topology-components-00a84d3)）。

サイトとサブネットの格納構造と、2つのサブネットが重なるときの判定例を[図5-14](#figure-05-dns-ad-16)に示します。

<a id="figure-05-dns-ad-16" name="figure-05-dns-ad-16"></a>

![図5-14 サイトとサブネットのデータ](../images/05-dns-ad-16.png)

**図5-14**　サイトとサブネットのデータ

[図5-14](#figure-05-dns-ad-16)に整理したように、サイトとサブネットはいずれも構成 NC の Sites コンテナーに格納されます。サイト HQ と Branch それぞれの Servers 配下に DC が置かれ、各サブネットオブジェクトが `siteObject` 属性で対応するサイトを参照する構造です。`10.20.40.5` は `10.20.0.0/16` と `10.20.40.0/24` の両方に含まれますが、プレフィックスがより長い `/24` が優先されるため Branch と判定されます。管理ツールの一覧順や OU 名ではなく、最長一致の規則だけで決まります。

DC の物理配置はサイト配下の Servers と Server/NTDS Settings の位置で表され、ユーザー・コンピューターの管理 OU とは別に管理されます。同じ OU の端末が複数の国のサイトに分かれていても、同じサイトに複数ドメインの DC があっても構いません。

<a id="ch05-site-selection-4810432" name="ch05-site-selection-4810432"></a>

#### 2.6.2 LDAP ping の応答でクライアントのサイトが決まる

クライアントのサイトを決めるのは、LDAP ping を受けた DC です。DC はクライアントの IP アドレスに合うサブネットを探し、そのサブネットが指すサイトの名前を応答で返します。あわせて、自分がそのサイトをカバーしているかどうかも返します[[12]](#ch05-ref-12)。応答した DC がクライアントのサイトをカバーしておらず、そのサイトをまだ探していなければ、クライアントは返されたサイトの名前でサイト限定の SRV を再照会し、そのサイトの DC を探します。すでに探している場合は、最適でないサイトの DC をそのまま使います[[1]](#ch05-ref-1)。逆に、クライアントのアドレスに合うサブネットが定義されていなければ、DC はクライアントのサイトを返せません。この場合、DNS にサイト限定の SRV があっても、クライアントはそれを使う手掛かりを得られません。NAT や VPN の集約で送信元のアドレスが変わる場合や、拠点の間でアドレス計画が重なっている場合も、DC から見えるアドレスと実際の拠点の対応が崩れ、別の拠点のサイトが返ります。

クライアントが別のサイトの DC から自サイトを教わり、改めて自サイトの DC を探し直す流れを[図5-15](#figure-05-dns-ad-02)に示します。

<a id="figure-05-dns-ad-02" name="figure-05-dns-ad-02"></a>

![図5-15 サイト判定と再探索](../images/05-dns-ad-02.png)

**図5-15**　サイト判定と再探索

[図5-15](#figure-05-dns-ad-02)のとおり、最初に別のサイトの DC へつながっても、その DC がクライアントの IP アドレスに合うサブネットからサイトを特定し、LDAP ping の応答でサイト名を返します（1、2）。サイト名を知ったクライアントは、自サイト限定の SRV レコードを再照会し（3、4）、得られた自サイトの DC へ LDAP ping を送って接続先を確定させます（5）。最初の DC は別のサイトにあっても、自サイトを知る足掛かりとして機能します。

DC が返すサイト名と自サイト情報は、[画面5-18b](#ch05-screen-verify-05-04-b)では `Client Site` および `Server Site` として表示され、提供機能のフラグも同じ応答に含まれます[[12]](#ch05-ref-12)。この応答は通常の LDAP でディレクトリ内のアカウントを検索した結果とは別物です。

応答に「同じサイトにいる」ことを示す情報（`nltest` の `CLOSE_SITE`）があるといっても、DC Locator がネットワークの遅延を測って最も近い DC を選んでいるわけではありません。判断の材料は、AD のサイトとサイトリンクのコスト、サイトカバレッジ、要求された機能です。地理的に遠い DC が選ばれるときは、クライアントの IP アドレスとサイトの対応、SRV の広告、サイトカバレッジ、実際の応答を順に調べます。

<a id="ch05-site-selection-6972901" name="ch05-site-selection-6972901"></a>

#### 2.6.3 自分のサイトに DC がないときの探索

自分のサイトに候補がない、候補が応答しない、必要な機能を持たない場合、クライアントは既定ではドメイン内のどの DC でも探します。グループポリシーの Try Next Closest Site（`HKLM\SOFTWARE\Policies\Microsoft\Netlogon\Parameters` の `TryNextClosestSite`、[2.6.4節](#ch05-observe-try-next-closest-site)）を有効にすると、その前に、サイトリンクのコストで次に近いサイトの DC を探します[[14]](#ch05-ref-14)。既定では RODC を含むサイトは「次に近いサイト」の候補から除外され、自動サイトカバレッジとも連携して働きます（次に近いサイト自体に DC がなければ、そのサイトをカバーする DC を探します）[[14]](#ch05-ref-14)。なお、Windows Server 2008 より前の DC から応答を受けた場合は、この設定がないときと同じ標準の探索に戻ります[[14]](#ch05-ref-14)。この探索の切り替え順を[図5-16](#figure-05-dns-ad-18)に示します。

<a id="figure-05-dns-ad-18" name="figure-05-dns-ad-18"></a>

![図5-16 自分のサイトに DC がないときの探索](../images/05-dns-ad-18.png)

**図5-16**　自分のサイトに DC がないときの探索

[図5-16](#figure-05-dns-ad-18)が示すように、クライアントはまず自サイト限定の SRV で候補を照会し、LDAP ping で応答と必要な機能を確かめます。自サイトで条件を満たす DC が見つからない場合、Try Next Closest Site が有効ならサイトリンクのコストで次に近いサイトの DC を試し、既定ではドメイン内のどの DC でも探します。ここでいう「最寄り」は AD のサイト構成とサイトリンクのコストで決まる近さであり、地理的な距離や DNS の応答速度ではありません。

<a id="ch05-observe-try-next-closest-site" name="ch05-observe-try-next-closest-site"></a>

#### 2.6.4 TryNextClosestSite 設定と隣接サイト探索の表示

クライアントの `TryNextClosestSite` ポリシー値（`HKLM:\SOFTWARE\Policies\Microsoft\Netlogon\Parameters`）の有無と、`/try_next_closest_site` 指定時の DC 探索結果は、次のコマンドで表示できます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Netlogon\Parameters' -ErrorAction SilentlyContinue |
    Select-Object TryNextClosestSite | Format-List
nltest /dsgetdc:ad.example.com /try_next_closest_site
```

<a id="ch05-screen-verify-05-20" name="ch05-screen-verify-05-20"></a>

![画面5-11 TryNextClosestSite ポリシー設定と nltest /dsgetdc /try_next_closest_site 出力](../images/captures/VERIFY-05-20.png)

**画面5-11**　TryNextClosestSite ポリシー設定と nltest /dsgetdc /try_next_closest_site 出力

[画面5-11](#ch05-screen-verify-05-20)では、ポリシー キーに `TryNextClosestSite` は設定されておらず既定の無効状態です。続けて `/try_next_closest_site` フラグを明示して `nltest /dsgetdc` を呼び出すと、この端末の所属サイト `Default-First-Site-Name` には稼働中の `DC01` が存在するため、まず自サイトの `DC01`（`CLOSE_SITE` および Windows Server 2025 を示す `DS_13` 付き）がそのまま選ばれています。自サイトに DC がない拠点端末でこのフラグやポリシーを試すと、サイトリンクのコストが次に小さいサイトの DC が優先して選ばれます。

`TryNextClosestSite` のオン／オフによる探索順序の違いは次のとおりです。

| `TryNextClosestSite` の状態 | 自サイトに利用可能な DC がないときの探索先 | 結果の違い |
|---|---|---|
| 未設定 / `0`（既定・OFF） | 汎用 SRV を照会し、ドメイン内の任意の DC から選ぶ | サイトリンクのコストに関係なく遠い拠点の DC が選ばれ得る |
| `1`（有効・ON）または `/try_next_closest_site` | サイトリンクのコストが次に小さいサイトの DC を先に探す | 最も近い近隣サイトの DC（既定で RODC を含むサイトは除外）が優先される |

<a id="ch05-site-selection-924889b" name="ch05-site-selection-924889b"></a>

#### 2.6.5 自動サイトカバレッジ

対象ドメインの DC がいないサイトでは、別のサイトの DC がそのサイト名の SRV レコードを代わりに登録します。これを自動サイトカバレッジと呼びます。どの DC が代わりに登録するかは、サイトリンクのコストで近さを判断して決まります[[9]](#ch05-ref-9)。SRV に含まれるサイト名は、登録した DC 自身が置かれたサイトとは限りません。たとえば[画面5-17a](#ch05-screen-verify-05-09-a)では、ある DC が複数のサイト名で広告しています。

サイトカバレッジが必要かどうかは、ドメインごとに決まります。あるサイトに Domain A の DC だけがあり Domain B の DC がない場合、Domain A のクライアントはそのサイトで足りますが、Domain B のクライアントのためには、別のサイトにある Domain B の DC が、このサイトの名前で広告する必要があります。GC も同じで、そのサイトに GC がなければ、近いサイトの GC が広告します[[9]](#ch05-ref-9)（実機確認は[2.7.4節](#ch05-observe-child-coverage)）。つまり、そのサイトに DC があっても、対象のドメインの DC でなければ、そのドメインにはカバレッジが必要です。

<a id="ch05-site-selection-52aff74" name="ch05-site-selection-52aff74"></a>

#### 2.6.6 カバレッジの結果を決める設定と登録

DC が自動サイトカバレッジを有効にしている場合は、実装が選んだ追加のサイトについても SRV を登録します。同じコストの候補の優先順位は、MS-ADTS では定められていません[[23]](#ch05-ref-23)。広告先を制御する場合は、サイト名の順序には頼らず、サイトリンクのコストと DC の配置を設計します。

自動サイトカバレッジは「Use automated site coverage by the DC Locator DNS SRV Records」ポリシー（`Software\Policies\Microsoft\Netlogon\Parameters` の `AutoSiteCoverage`）で止められ[[19]](#ch05-ref-19)、DC が広告するサイトを手で加えることもできます。手で加えたサイトの SRV は、自サイトと自動のカバレッジのサイトの SRV に加えて登録されます[[19]](#ch05-ref-19)[[23]](#ch05-ref-23)。加える設定は、対象のレコードごとに次のとおりです[[9]](#ch05-ref-9)[[19]](#ch05-ref-19)。

| 対象のレコード | レジストリ値（`Services\Netlogon\Parameters`） | ポリシー |
|---|---|---|
| DC の SRV | `SiteCoverage`（REG_MULTI_SZ） | Specify sites covered by the DC Locator DNS SRV records |
| GC の SRV | `GcSiteCoverage`（REG_MULTI_SZ） | Specify sites covered by the GC Locator DNS SRV Records |
| アプリケーション NC の SRV | ―（ポリシーは `Software\Policies\Microsoft\Netlogon\Parameters` に `NdncSiteCoverage` を書く） | Specify sites covered by the application directory partition DC Locator DNS SRV records |

あるサイトの DC がすべて止まったときにクライアントをどこへ向かわせるかは、この設定と登録の抑制を組み合わせて決めます。ハブ＆スポークの構成では、拠点の DC と GC にサイト限定でない汎用の名前を登録させず（`DnsAvoidRegisterRecords`、[2.6.9節](#ch05-observe-dns-avoid-register)）、汎用の名前をハブの DC だけに持たせます。それ以外の構成で、サイト A のクライアントの代わりの行き先をサイト B の DC にするなら、サイト B の DC に `SiteCoverage` でサイト A を登録させます。あわせて、その DC の SRV の priority を大きい値にします（`LdapSrvPriority`、ポリシー「Set Priority in the DC Locator DNS SRV records」）。priority はその DC が登録するすべての SRV に付くので、自サイトのサイト限定の SRV でも、その DC は同じサイトのほかの DC より後回しになります[[9]](#ch05-ref-9)[[19]](#ch05-ref-19)。

実際にどの DC が広告したかは、DC 側の `nltest /dsgetsitecov` と、クライアントが参照する DNS のサイト限定 SRV を照合して確認します。

<a id="ch05-site-selection-1e51597" name="ch05-site-selection-1e51597"></a>

#### 2.6.7 サイトリンクのコストによるカバレッジの例

架空の Remote サイトに対象ドメインの DC がなく、HQ へのコストが40、Regional へのコストが90 とします。コストを基に HQ が Remote をカバーする構成では、Remote のサイト限定 SRV に HQ の DC が現れます。これは DC を Remote に移したことではなく、Remote の利用者に候補を広告したことを意味します。

サイトリンクのコストと、どの DC が SRV を広告するかの関係を[図5-17](#figure-05-dns-ad-19)に示します。

<a id="figure-05-dns-ad-19" name="figure-05-dns-ad-19"></a>

![図5-17 自動サイトカバレッジの例](../images/05-dns-ad-19.png)

**図5-17**　自動サイトカバレッジの例

[図5-17](#figure-05-dns-ad-19)のように、DC のない Remote サイトから HQ へのコストが40、Regional へのコストが90 であれば、コストの小さい HQ の DC が Remote サイト向けの SRV レコードも登録します。コストが大きい Regional の DC は選ばれません。ただし、自動サイトカバレッジは DNS 上での広告にすぎず、DC が Remote へ配置されるわけではないため、WAN が切れれば Remote のクライアントは DC へ到達できません。拠点単独で認証などを続けるには現地に DC を置く必要があります。

HQ の DC を撤去して Regional にだけ対象のドメインの DC が残れば、候補サイトが変わり、Remote の名前で広告する DC も Regional の DC に変わるはずです。HQ の古い DC が Remote の SRV に残り続けるなら、DNS に古いレコードが残っているのか、サイトの構成の変更がまだ複製されていないのか、Netlogon がまだ広告を更新していないのかを分けて調べます。

実機で確かめる：[4.2 サイトごとの SRV レコードとサイトのカバーを確認する](#ch05-screen-verify-05-09-a-section)

<a id="ch05-site-selection-dd1d6e6" name="ch05-site-selection-dd1d6e6"></a>

#### 2.6.8 キャッシュの破棄と再探索、移動するクライアント

最適でないサイトの DC のキャッシュは15分後に捨てられ、クライアントは次に DC Locator が呼ばれたときに、最適なサイトの DC を探し直します[[1]](#ch05-ref-1)。アプリケーションが接続プールなどで既存の接続を使い続けている間は、その接続は元の DC に残ります。そのため、自分のサイトの DC が止まって別のサイトの DC を使った後、自分のサイトの DC が復旧しても、既存の接続はすぐには戻りません。15分という値は、DNS レコードの TTL や複製の間隔とは別のものです。15分ごとにすべてのアプリケーションの LDAP 接続が切られるわけではありません[[1]](#ch05-ref-1)。

探し直す間隔を短くしすぎると、正常に使えている DC でも何度も探索が起き、DNS、LDAP ping、[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)やアプリケーションの再接続の負荷が増えます。逆に、アプリケーションの接続プールが接続を長く保ちすぎると、WAN を越えた利用が長く続きます。この2つは別の層の問題なので、DNS の TTL を短くするだけでは両方を解決できません。

ノート PC が HQ から Branch へ移ると、前に覚えたサイト名やキャッシュした DC が、現在の場所と合わなくなります。これは、次の探索で最初に応答した DC から現在のサイトを教わり、探し直すことで正されます（[2.6.2節](#ch05-site-selection-4810432)）。ただし、VPN の接続と切断、複数の NIC、アプリケーションが張ったままの接続があると、移動した時点と探し直す時点がずれるので、しばらく前の拠点の DC を使い続けることがあります。

サイト名には、自動で得た名前（DynamicSiteName）と、管理者が指定する名前（SiteName）があり、別の値として扱われます。サイト名を手で固定すると、クライアントが移動しても同じサイトのままになり、移動先でも元のサイトの DC を探し続けます。自動で得た値を手で上書きするより、対応するサブネットと現在のネットワークを直すほうが、どのクライアントでも同じ結果になり、再現しやすいです。サイトの固定がどうしても必要な場合は、複製、ログオン、VPN、クライアントの OS ごとのサポート条件を含めた、別の設定の計画として扱います。

<a id="ch05-observe-dns-avoid-register" name="ch05-observe-dns-avoid-register"></a>

#### 2.6.9 Netlogon の DnsAvoidRegisterRecords と所属サイト名の表示

DC 側の登録抑制（`DnsAvoidRegisterRecords`、[3.1節](#ch05-ad-zone-storage-6dbb76f)）と、クライアント側で自動判定されたサイト名（`DynamicSiteName`）や手動固定のサイト名（`SiteName`）は、`Netlogon\Parameters` レジストリキーと `nltest /dsgetsite` の出力で照合できます。

```powershell
# ドメインコントローラーの管理者PowerShellで確認（登録抑制とDC自身のサイト名）
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters' -ErrorAction SilentlyContinue |
    Select-Object DnsAvoidRegisterRecords, DynamicSiteName, SiteName | Format-List
nltest /dsgetsite

# クライアント端末またはメンバーサーバーのPowerShellで確認（端末のサイト名設定）
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters' -ErrorAction SilentlyContinue |
    Select-Object DynamicSiteName, SiteName | Format-List
nltest /dsgetsite
```

<a id="ch05-screen-verify-05-19" name="ch05-screen-verify-05-19"></a>

![画面5-12 Netlogon\Parameters の DnsAvoidRegisterRecords・DynamicSiteName と nltest /dsgetsite](../images/captures/VERIFY-05-19.png)

**画面5-12**　Netlogon\Parameters の DnsAvoidRegisterRecords・DynamicSiteName と nltest /dsgetsite

[画面5-12](#ch05-screen-verify-05-19)では、`DnsAvoidRegisterRecords` と手動固定用の `SiteName` がともに空（未設定）であり、LDAP ping で学習した `DynamicSiteName` に `Default-First-Site-Name` が保存され、`nltest /dsgetsite` も同じサイト名を返しています。端末が移動したあとも以前のサイトに固定されてしまう症状では、`SiteName` に手動の値が残っていないかをこのレジストリで確かめます。サイト名はポリシー「Specify site name」でも指定でき、その値は `HKLM\SOFTWARE\Policies\Microsoft\Netlogon\Parameters` に書かれるので、このキーも合わせて確かめます。上のコードが読むのは `Services\Netlogon\Parameters` だけなので、`DnsAvoidRegisterRecords` もポリシーで設定した場合は、同じ `Software\Policies\Microsoft\Netlogon\Parameters` に書かれます[[19]](#ch05-ref-19)。ポリシーが `Services` 側にも反映されるかは資料に記載がないため、両方のキーを読んでください。サイト名を指定していなければ、コンピューターは AD から自分のサイトを自動で見つけます[[19]](#ch05-ref-19)。

これらの値が未設定（既定・OFF）のときと設定済み（ON）のときで、動作は次のように変わります。

| レジストリ値 | 未設定（既定・OFF）の動作 | 値を設定したとき（ON）の動作 |
|---|---|---|
| `DnsAvoidRegisterRecords`（DC 側） | 汎用 SRV を含む全既定レコードを DNS へ登録する | 指定した種別のレコード登録を省略し、その DC への汎用探索流入を抑える |
| `SiteName`（クライアント側） | LDAP ping 応答の `DynamicSiteName` に応じてサイトが自動追随する | 手動指定のサイトに固定され、別拠点へ移動してもサイト判定が切り替わらない |

ポリシーで設定した値は次のキーに書かれます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Netlogon\Parameters' -ErrorAction SilentlyContinue |
    Select-Object DnsAvoidRegisterRecords, SiteName | Format-List
```

実機で確かめる：[4.6 サブネット未登録時のサイト判定を確認する](#ch05-observe-site-selection)

さらに詳しく：[3.4 設定値・既定値・上限の一覧](#ch05-settings-limits)、[第12章「Active Directory 複製トポロジーの仕組み」](12-replication-topology.md#ch12-overview)

<a id="ch05-namespace-design" name="ch05-namespace-design"></a>

### 2.7 名前空間の設計

DC の登録と探索は、AD ドメインの DNS 名を正しく解決できる名前空間の設計を前提に成り立ちます。

<a id="ch05-namespace-design-d6b0128" name="ch05-namespace-design-d6b0128"></a>

#### 2.7.1 AD ドメイン、DNS ゾーン、パーティションの境界

DNS ドメインの階層と AD ドメインの階層は別々に構成できます。`sales.ad.example.com` という DNS 委任を追加しても AD 子ドメインは作られず、子ドメインは DC を昇格してドメインのパーティションとアカウントを作成した時点で初めて成立します。反対に、別ツリーの AD ドメイン（たとえば `example.net`）を同じフォレストへ追加しただけでは、既存の DNS サーバーが自動でその名前空間を解決する構成にはなりません。該当ゾーンの配置や委任・転送を設けて初めて、既存ドメインのクライアントから新しいツリーの DC を探索できます。

DNS ゾーン、AD ドメイン、DNS 用 NC という3つの境界が食い違う例を[図5-18](#figure-05-dns-ad-20)で比較します。

<a id="figure-05-dns-ad-20" name="figure-05-dns-ad-20"></a>

![図5-18 一致するとは限らない3つの境界](../images/05-dns-ad-20.png)

**図5-18**　一致するとは限らない3つの境界

[図5-18](#figure-05-dns-ad-20)のとおり、DNS ゾーン・AD ドメイン・DNS 用 NC の3つの境界は一致するとは限りません。たとえば `sales.ad.example.com` を別の DNS ゾーンとして委任しても、DC を昇格しない限り `sales` という AD 子ドメインは作られません。一方、DNS 用 NC はゾーン内のオブジェクトをどの DNS サーバーへ複製するかという配布範囲を決める単位であり、DNS 委任や AD ドメインの境界とは独立して決まります。

DNS 名 `branch.ad.example.com` はラベルの列ですが、どの位置でゾーンを切るかは管理上の選択です。`ad.example.com` ゾーン内に branch 以下のレコードを置く構成と、branch を別ゾーンとして委任する構成では、同じ問い合わせ名でも権威サーバーへ至る経路が異なります。AD 子ドメインを作ることはアカウントとドメインパーティションを作る操作であり、DNS 委任と同じ操作ではありません。

AD ドメイン名からドメイン NC（ドメインのパーティション）の DN を表すと、`DC=branch,DC=ad,DC=example,DC=com` となります。ここで各 `DC=` は LDAP の名前付け属性（domainComponent）であり、DNS サーバーのリソースレコードではありません。`dnsZone` の格納先 DN がこのドメイン NC と一致している必要もありません。ゾーンは DomainDnsZones などのアプリケーション NC に格納できるためです。

ゾーン境界は名前解決の委任境界、ドメイン境界はアカウント・ポリシー・ドメイン複製の境界、DNS 用 NC はゾーンオブジェクトの複製境界です。この3つを分けると、親ドメインの DNS が子ドメインのアカウントを保持しなくても名前を解決できる理由や、子ドメインの DNS がフォレスト全体の_msdcs ゾーンを提供できる理由を説明できます。

<a id="ch05-namespace-design-5d746b1" name="ch05-namespace-design-5d746b1"></a>

#### 2.7.2 新しいドメインの名前の選び方

現在の新規の設計では、組織が登録して管理している DNS 名のサブドメインのように、ほかの組織と名前が衝突しない複数ラベルの名前を使います。`ad.example.com` は、説明用に予約されたドメインの下の名前です。`example` のような1語だけの単一ラベル名のドメインに参加しているコンピューターは、既定では DC Locator が DNS で DC を探さず、DNS クライアントもそのゾーンへ動的更新を送りません。すべてのコンピューターと DC に追加の設定が必要になります。Windows Server 2008 R2 以降の昇格ウィザードは、単一ラベル名の新しいドメインを作れないようにしています。Microsoft Support は、新しい AD ドメインに FQDN を使うことと、現在の Microsoft アプリケーションが[ドメイン名の変更](../GLOSSARY.md#term-domain-rename)をサポートしないことを明記しています。[[3]](#ch05-ref-3)

既存の DNS の構成を変えずに AD を統合する場合は、既存の階層から AD 統合ゾーンへの委任を作るだけで済みます[[11]](#ch05-ref-11)。AD ドメインには DNS 名のほかに NetBIOS ドメイン名もあり、NetBIOS ドメイン名は15文字までです。2つの名前は同じでなくても構いません[[1]](#ch05-ref-1)。

「内部の DNS だから名前を所有しなくてよい」という判断は、後で外部と名前を突き合わせる場面で問題になります。所有していない名前や `.local` のような未登録のサフィックスを使っていると、合併などで同じ名前を使う組織とつながるとき、あるいはその名前の本来の所有者が公開するサービスや mDNS と名前が衝突します。そのため Microsoft は、インターネットのレジストラーに登録して組織が所有している DNS 名（またはそのサブドメイン）を AD の名前空間に使い、`.local` のような未登録サフィックスは避けるよう推奨しています[[3]](#ch05-ref-3)[[29]](#ch05-ref-29)。一方、公開するサービスの DNS 名と AD ドメイン名を同じにする義務はなく、AD の内部の SRV レコードを外部へ公開する必要もありません。分割 DNS（同じゾーン名で社内用と社外用の2つのゾーンを持つ構成）では、社内の DNS サーバーはそのゾーンについて自分のデータだけを答えます。そのため、公開している Web サーバーなどの名前を社内のゾーンにも登録しておかないと、社内のクライアントからはその名前が解決できなくなります。

会社名が変わったときも、AD ドメイン名を変える必要があるとは限りません。利用者がサインインに使う名前を変えたいだけなら、[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）サフィックス（`user@example.com` の `@` より後ろ）を追加すればよく、AD ドメインの DNS 名は変えなくて構いません。AD ドメイン名の変更については、現在の Microsoft アプリケーションがサポートしていないと明記されています[[3]](#ch05-ref-3)。そのため、ブランドの変更は、まず UPN サフィックスの追加のように、AD ドメイン名を変えない方法で扱うのが現実的です。

<a id="ch05-namespace-design-2d0aedc" name="ch05-namespace-design-2d0aedc"></a>

#### 2.7.3 フォレスト名を使うレコードと別ツリーのドメイン

GC を探す場合はフォレスト名、指定ドメインの DC や KDC を探す場合はドメイン名を使います。子ドメインのクライアントがフォレストルートの GC レコードを検索するのは、正常な動作です。GC はフォレスト内の各ドメインのオブジェクトに対する部分属性集合を保持し、クライアントがアカウントの所在を知らなくても検索できるようにします。

フォレストルートが `ad.example.com` で別ツリードメインが `research.example.net` の場合、後者のクライアントが使う DC レコードと GC レコードは異なる名前空間にあります。research 側の DNS サーバーが自分のゾーンだけを解決できても、フォレスト名の側にある GC のレコードを解決できなければ、GC を使う検索などの処理が失敗します。そのため、research 側で確かめるべきなのは、自分のドメインのホストの A が返るかどうかだけでなく、フォレスト名の `_msdcs` の下にある GC のレコードまで解決できるかどうかです。

フォレストルートドメインの DNS 名と利用者のメールドメインを揃える義務はありません。LDAP 検索や Kerberos のサービス名が AD の DNS ドメインに依存する一方、ユーザーの UPN サフィックスは別の文字列になり得ます。利用者向けの名前から DNS ゾーンを機械的に推定するアプリは、代替 UPN や複数ドメインで誤った探索先へ進む可能性があります。

<a id="ch05-observe-child-coverage" name="ch05-observe-child-coverage"></a>

#### 2.7.4 子ドメイン DC のサイトカバレッジとフォレスト GC・サイト SRV の表示

子ドメイン DC のサイトカバレッジ（[2.6.5節](#ch05-site-selection-924889b)）、`ForestDnsZones` の保有状態、フォレスト名基準の GC SRV、および別サイト向けの子ドメイン SRV は、子ドメイン DC 上で次のコマンドにより表示できます。

```powershell
nltest /dsgetsite
nltest /dsgetsitecov
Get-DnsServerZone | Where-Object { $_.ZoneName -like '*example.com' } |
    Format-Table ZoneName, IsDsIntegrated, ReplicationScope, DirectoryPartitionName -AutoSize
Resolve-DnsName _ldap._tcp.gc._msdcs.ad.example.com -Type SRV -DnsOnly | Format-Table Name, NameTarget, Port -AutoSize
Resolve-DnsName _ldap._tcp.Osaka._sites.dc._msdcs.eu.ad.example.com -Type SRV -DnsOnly | Format-Table Name, NameTarget, Port -AutoSize
```

<a id="ch05-screen-verify-05-16" name="ch05-screen-verify-05-16"></a>

![画面5-13 子ドメイン DC のサイトカバレッジ、ForestDnsZones 保有、GC および別サイト SRV 解決](../images/captures/VERIFY-05-16.png)

**画面5-13**　子ドメイン DC のサイトカバレッジ、ForestDnsZones 保有、GC および別サイト SRV 解決

[画面5-13](#ch05-screen-verify-05-16)では、子ドメイン DC が自サイト（`Default-First-Site-Name`）だけでなく、親ドメインの DC はあっても子ドメイン DC が存在しない `Osaka` サイトも自動カバーしています。また、`_msdcs` を `ForestDnsZones` として保持したうえで、GC はフォレストルート名を基準に5台すべてが返り、子ドメインの `Osaka` 向けサイト限定 SRV には子ドメイン DC 自身が返ることが確認できます。

<a id="ch05-namespace-design-57d8aff" name="ch05-namespace-design-57d8aff"></a>

#### 2.7.5 非連続名前空間

コンピューターのプライマリ DNS サフィックスが所属 AD ドメインの DNS 名と一致しない構成を、非連続名前空間（disjoint namespace）と呼びます。この場合、DC 探索のドメイン名と、接続先 DC のホスト名を別に解決する経路が必要になります。DC 自身の A/AAAA レコードを別の DNS 名前空間に登録する構成でも、DC の SRV レコードは常に所属 AD ドメイン名のゾーンに登録され続けます[[30]](#ch05-ref-30)。

新旧の名前の移行や組織統合でこのような構成をとる場合、複数の AD ドメインが1つの DNS 名前空間を共有する構成や、1つの AD ドメインを複数の DNS 名前空間に分ける構成はサポートされます[[30]](#ch05-ref-30)。一方で、次の構成はサポートされません[[30]](#ch05-ref-30)。

- メンバーが使うプライマリ DNS サフィックスが、同じフォレストまたは信頼先フォレストの別の AD ドメイン名と一致する構成（Kerberos の名前サフィックスルーティングが壊れます。[第29章 2.5節](29-trusts.md#ch29-suffix-routing)）
- 同じサフィックスを複数フォレストで重複使用する構成
- 導入済みのエンタープライズ証明機関（[CA](../GLOSSARY.md#term-ca)）メンバーサーバーの FQDN サフィックスを、DC と異なるものへ変更する構成（[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）の配布ポイント（[CDP](../GLOSSARY.md#term-cdp)）の名前が合わなくなり、証明書の検証が壊れます）

Windows の既定では、コンピューターのプライマリ DNS サフィックスは参加している AD ドメイン名と同じです。別のサフィックスを使うには、ドメインオブジェクトの `msDS-AllowedDNSSuffixes` 属性に許可するサフィックスを追加します。あわせて、手動登録した[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）、`msDS-AllowedToDelegateTo`、LDAP over TLS（LDAPS）証明書のサブジェクト名も見直します[[7]](#ch05-ref-7)[[30]](#ch05-ref-30)。クライアントのサフィックス検索リストに文字列を足しても、許可するサフィックスの追加や SPN などの見直しの代わりにはなりません。検索リストが増やすのは、短い名前を解決するときに付ける候補だけだからです（[2.7.6節](#ch05-namespace-design-f2a22d8)）。

<a id="ch05-namespace-design-f2a22d8" name="ch05-namespace-design-f2a22d8"></a>

#### 2.7.6 DNS サフィックス検索とクライアントの名前

ホストの短名を解決する DNS サフィックス検索リストと、短い AD ドメイン名を FQDN へ対応付ける DC Locator の処理は別です。前者は `filesrv` へどのサフィックスを付けて DNS 名として検索するか、後者は `AD` というドメイン識別をどの AD ドメインの FQDN として扱うかを決めます。サフィックスリストへ `ad.example.com` を追加しただけで、すべての NetBIOS ドメイン名の対応が完成するとは限りません。

名前解決を試すときは、末尾のドットまで付けた絶対的な FQDN（`dc01.ad.example.com.`）と、短い名前や相対的に扱われる名前を分けて入力します。末尾のドットはルートまでを指定した名前を表すので、検索リストのサフィックスは付け足されません。ドットのない名前には検索リストのサフィックスが付け足されることがあり、意図しない名前を問い合わせて、別の結果が返ることがあります。コマンドに入力した名前と、実際に問い合わせた名前（`Resolve-DnsName` の結果の `Name` や、パケットの記録）を比べると、こうした付け足しに気付けます。

コンピューター名の変更はそのホスト名、プライマリサフィックス、AD アカウントの dNSHostName、SPN、DNS A/AAAA などへ影響します。一方、NIC の接続固有サフィックスを変えたり、複数のアドレスを登録したりしても、それだけでは AD ドメイン名の変更にはなりません。マルチホーム DC がクライアントから届かない管理 NIC のアドレスまで登録すると、SRV は正しくても不適切なアドレスを返す可能性があります。

サービスの TLS 証明書は、クライアントが接続するホスト名の検証に使います。DNS で別名を解決できること、証明書がその別名を含むこと、Kerberos がその別名の SPN を正しいアカウントに結び付けることは、それぞれ別の条件です。サフィックス検索で偶然解決したホスト名に合わせて証明書の検証を無効にすると、接続先が本物のサーバーかどうかを確かめられなくなり、偽のサーバーへの接続を防げなくなります。

名前解決ポリシー、VPN が配布する DNS、分割 DNS、キャッシュ状態により、同じ端末でも社内接続と在宅接続の応答が違うことがあります。そのため、調べるときは DNS サーバーのアドレスだけでなく、どのネットワークインターフェイスとポリシーがその名前に適用されたかを記録しておくと、在宅のときだけ失敗する理由を説明できます。ドメインに参加していることだけでは、いつでも社内の DNS サーバーに届くとはいえません。

<a id="ch05-namespace-design-d63e014" name="ch05-namespace-design-d63e014"></a>

#### 2.7.7 委任、フォワーダー、信頼先の名前解決

DNS 委任は親ゾーンが子ゾーンの権威サーバーを教える方法です。フォワーダーは再帰問い合わせを別の DNS へ渡す方法であり、条件付きフォワーダーは名前のサフィックスで転送先を選びます。フォレスト間信頼を作っても、相手フォレストの名前解決経路が自動的に十分になるわけではありません。相手のドメイン SRV と対象ホストの A/AAAA まで解決できる必要があります。

委任先の NS が古い、glue のアドレスが古い、条件付きフォワーダーの転送先が片方だけ更新された、といった不整合は、「ある DNS サーバーに問い合わせると成功し、別のサーバーだと失敗する」という形で現れます。相手のホスト名が解決できても、`_msdcs` の下のサービス登録まで解決できるとは限りません。`_msdcs` が別のゾーンとして委任されていれば（[2.3.1節](#ch05-dc-records-856b438)）、その委任が正しいかどうかで結果が変わるからです。逆に、SRV を解決できても、対象のホストのアドレスを解決する経路がない場合もあります。

信頼が担うのは認証と認可の関係で、DNS が担うのは探索です。DNS で相手に届いても、信頼先の KDC が認証を受け付けるとは限りません。信頼が正常でも、DNS が誤ったアドレスを返せばサービスに届きません。そのため、障害を切り分けるときは、まず「どの名前を、どの DNS サーバーに、どのレコードの種類で問い合わせたか」を記録します。それによって、探索の問題か、認証の問題かを分けられます。

さらに詳しく：[3.2 NetBIOS 名による探索と短い名前の対応付け](#ch05-flat-name-discovery)、[第29章「ドメインとフォレストの信頼関係の仕組み」](29-trusts.md#ch29-overview)

<a id="ch05-ports-and-protection" name="ch05-ports-and-protection"></a>

### 2.8 通信のポートと接続の保護

DC を見つける探索段階と、見つけた DC へ接続して利用する段階では、使うプロトコルとポートが異なります。また、DNS の応答サイズが大きくなると UDP だけでは収まらず、TCP 53 の経路も必要になります。

<a id="ch05-ports-and-protection-4689cb1" name="ch05-ports-and-protection-4689cb1"></a>

#### 2.8.1 探索と利用で使うポート

DC の探索と、その後の利用で使う主な通信を次の表に示します。DNS の名前解決が通っても、表の別の行の通信が遮断されていれば、探索や利用はその段階で失敗します。

|通信|代表的な宛先ポート|用途と注意|
|---|---|---|
|DNS|UDP/TCP 53|問い合わせ・更新。TCP はゾーン転送だけでなく応答サイズや再試行にも関係する|
|LDAP ping|UDP 389|Locator の DC 応答確認。通常の LDAP 検索とは別|
|LDAP|TCP 389|検索・バインド。[Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）署名、暗号化、[StartTLS](../GLOSSARY.md#term-starttls) の条件を確認する|
|LDAPS|TCP 636|接続開始から TLS。証明書名・信頼・期限が必要|
|GC LDAP|TCP 3268 / 3269|GC 検索。3269 は TLS|
|Kerberos|TCP/UDP 88|DC を発見した後の認証|
|AD の複製など|TCP 135 と構成された動的リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）範囲|DNS レコード複製と DC 動作に関わるが、53だけ開ければ十分ではない|

表に挙げた通信がクライアント、DNS サーバー、DC の間でどう行き交うかを[図5-19](#figure-05-dns-ad-22)に示します。

<a id="figure-05-dns-ad-22" name="figure-05-dns-ad-22"></a>

![図5-19 探索と利用で使うポート](../images/05-dns-ad-22.png)

**図5-19**　探索と利用で使うポート

[図5-19](#figure-05-dns-ad-22)のとおり、クライアントはまず DNS サーバーへ名前を問い合わせ（1）、見つかった DC に対して探索と利用の通信を行います（2）。DC 側では LDAP ping の UDP 389、LDAP の TCP 389、LDAPS の TCP 636、GC の TCP 3268・3269、Kerberos の TCP・UDP 88 が待ち受けており、DC 間の複製には TCP 135 と動的 RPC ポート範囲も必要です。TCP・UDP 53番だけを通しても、これら後続のポートが遮断されていれば探索や利用はその段階で止まります。

Windows Server 2025 での LDAP の保護の強化（新規展開では署名が既定で必須になるなど[[6]](#ch05-ref-6)）は、DNS レコードの意味を変えるものではありませんが、DC を見つけた後の接続が成功する条件を変えます。そのため、SRV は正常で、UDP の LDAP ping も成功するのに、古い LDAP ライブラリを使うアプリケーションのバインドだけが失敗する、ということが起こります。この場合の原因は、名前解決ではなく接続保護の条件です。LDAP の署名は改ざんを防ぎ（完全性）、暗号化は内容を読まれないようにし（機密性）、TLS チャネルバインディングは認証をその TLS の接続に結び付けます。これらは別々の条件なので、署名が必須になったからといって、すべての通信で636番ポート（LDAPS）を使う必要があるわけではありません[[6]](#ch05-ref-6)（詳しくは[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)）。

<a id="ch05-observe-dc-ports" name="ch05-observe-dc-ports"></a>

#### 2.8.2 DC が待ち受けるポートの表示

DC 上で待ち受けている主要ポート（DNS 53、Kerberos 88、[RPC エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)（EPM）の135、LDAP 389、パスワード変更 464、LDAPS 636、GC 3268・3269）と担当プロセスは、`Get-NetTCPConnection` と `Get-NetUDPEndpoint` で一覧表示できます。

```powershell
Get-NetTCPConnection -State Listen | Where-Object LocalPort -in 53,88,135,389,464,636,3268,3269 |
    Sort-Object LocalPort -Unique | Format-Table LocalAddress, LocalPort, @{n='Process';e={(Get-Process -Id $_.OwningProcess).Name}} -AutoSize
Get-NetUDPEndpoint | Where-Object LocalPort -in 53,88,389,464 |
    Sort-Object LocalPort -Unique | Format-Table LocalAddress, LocalPort, @{n='Process';e={(Get-Process -Id $_.OwningProcess).Name}} -AutoSize
```

<a id="ch05-screen-verify-05-14" name="ch05-screen-verify-05-14"></a>

![画面5-14 DC が待ち受ける主要 TCP・UDP ポートと担当プロセス](../images/captures/VERIFY-05-14.png)

**画面5-14**　DC が待ち受ける主要 TCP・UDP ポートと担当プロセス

[画面5-14](#ch05-screen-verify-05-14)では、TCP 53 と UDP 53 を `dns`、TCP 135 を `svchost`、TCP/UDP の88・389・464および TCP の636・3268・3269 を `lsass` が待ち受けています。LDAP ping に使う UDP 389 や Kerberos の UDP 88 も、TCP 側と同じく `lsass` が待ち受けていることがわかります。

<a id="ch05-ports-and-protection-7235bca" name="ch05-ports-and-protection-7235bca"></a>

#### 2.8.3 大きな応答と TCP 53

多数の DC やサイトを持つ環境では、1つの SRV の所有名に多くの対象が登録されます。DNS の応答が UDP で送れる大きさに収まらなければ、クライアントは切り詰められた応答を受け取り、TCP で問い合わせ直します。そのため、DNS サーバー間のゾーン転送を使っていなくても、DNS クライアントと再帰サーバーの間、再帰サーバーと権威サーバーの間には、TCP の経路が必要になります。DC の多い環境では、拠点の DC に汎用の名前を登録させないことで、こうした応答の大きさを抑えることもできます（[3.1節](#ch05-ad-zone-storage-6dbb76f)）[[8]](#ch05-ref-8)。

Extension Mechanisms for DNS（EDNS）によって大きな応答を UDP で送れる場合でも、ネットワークの MTU、UDP の断片化、機器による検査、経路のファイアウォールによって、大きい応答だけが落とされることがあります。小さな A レコードの問い合わせは通るのに、SRV の多いドメインでだけ失敗する症状は、AD のオブジェクトや DNS のレコードが欠けているのではなく、大きい応答が経路で落とされていることを示している場合があります。

DNS Security Extensions（[DNSSEC](../GLOSSARY.md#term-dnssec)）などの追加の保護を使う場合も、署名された DNS の応答の検証と、AD の LDAP や Kerberos の認証は別の層です。DNS の応答を検証できても、対象のサービスのアクセス権や LDAP の保護の要件はそのまま残ります。また、DNS の応答に署名が加わると応答が大きくなるので、こうした保護を追加したときは、応答の大きさと TCP での問い合わせ直しが通るかも確かめる必要があります。

さらに詳しく：[3.3 Windows Server 2025 の変更点](#ch05-version-differences)、[第18章「LDAP 署名・暗号化・チャネルバインディングの仕組み」](18-ldap-security.md#ch18-server-defaults)

<a id="ch05-observations" name="ch05-observations"></a>

### 2.9 状態の確認に使う値とコマンド

DC 探索や AD 統合 DNS の障害を切り分けるときは、登録、複製、名前解決、LDAP ping、サイト判定の各段階で値を確認します。SRV の `NameTarget` と `Port` は接続先の候補を、GUID の CNAME は複製相手のホスト名を、クライアントのサイト名は IP アドレスから判定した所属を、`nltest /dsquerydns` は DC が最後に行った登録の結果を示します。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| AD 統合ゾーンの種別と複製範囲 | ゾーンの格納パーティション、動的更新の保護設定、読み取り専用の有無 | `Get-DnsServerZone`（[画面5-1](#ch05-screen-verify-05-21)、[画面5-2](#ch05-screen-verify-05-22)） | [2.2.2節](#ch05-observe-dns-zones-forwarders)、[2.2.4節](#ch05-observe-dns-secure-dynamic-update) |
| SRV の NameTarget と Port | 目的のサービスの候補となるホストと接続先ポート | `Resolve-DnsName -Type SRV`（[画面5-6e](#ch05-screen-verify-05-24)、[画面5-24a](#ch05-screen-verify-05-06-a)） | [2.3.5節](#ch05-screen-verify-05-02-a-section)、[4.7.1節](#ch05-diagnosis-b690e3a) |
| DSA の GUID を使う CNAME | 複製相手の DSA をホスト名に対応付ける別名 | `Resolve-DnsName -Type CNAME`（[画面5-4](#ch05-screen-verify-05-01)） | [2.3.1節](#ch05-dc-records-856b438)、[2.3.2節](#ch05-screen-verify-05-01-section) |
| DC 固有の DNS レコードの更新状態 | その DC が行った最後の更新の結果と登録対象一覧 | `nltest /dsquerydns`、`Netlogon.dns`（[画面5-21a](#ch05-screen-verify-05-03-a)、[画面5-21b](#ch05-screen-verify-05-03-b)） | [2.4.6節](#ch05-netlogon-registration-6357939)、[4.5節](#ch05-observe-netlogon-registration) |
| クライアントのサイト名と選択 DC | クライアントの IP アドレスから判定されたサイトと検出済み DC | `nltest /dsgetsite`、`nltest /dsgetdc`（[画面5-9](#ch05-screen-verify-05-23)） | [2.5.2節](#ch05-observe-client-site-and-dc-locator)、[4.6.1節](#ch05-site-selection-4c91a87) |
| `dnsNode` の `dnsRecord` 件数 | 1つの所有名に格納されているレコード値の数（上限確認） | `Get-ADObject -Properties dnsRecord`（[画面5-15](#ch05-screen-verify-05-11)） | [3.1節](#ch05-ad-zone-storage-6dbb76f)、[3.1.1節](#ch05-observe-dnsnode-srv) |

<a id="ch05-details" name="ch05-details"></a>

## 3. 詳細：DNS による Active Directory サポートを支える内部の構造と仕様

<a id="ch05-ad-zone-storage-6dbb76f" name="ch05-ad-zone-storage-6dbb76f"></a>

### 3.1 名前ごとのオブジェクトとレコードごとの値

前提：[2.2 AD 統合ゾーンへの DNS データの格納](#ch05-ad-zone-storage)

[2.2.1節](#ch05-ad-zone-storage-c61103c)で見たとおり、AD 統合 DNS は、名前を dnsNode オブジェクトとして持ち、その dnsRecord 属性の値の1つ1つにリソースレコード（RR）のデータを持ちます。そのため、同じ名前にレコードを1つ足すことは dnsNode の属性に値を足す変更であり、別の名前を作ることは dnsNode オブジェクトを作る変更です。RR の所有名、type、class、TTL、RDATA は DNS の概念であり、AD の DN の一部である[相対識別名](../GLOSSARY.md#term-rdn)（RDN）とは別物です。

アプリケーションパーティションの中でゾーン、名前、レコード値がどう階層化されているかを[図5-20](#figure-05-dns-ad-05)に示します。

<a id="figure-05-dns-ad-05" name="figure-05-dns-ad-05"></a>

![図5-20 AD 統合ゾーンのデータの入れ物](../images/05-dns-ad-05.png)

**図5-20**　AD 統合ゾーンのデータの入れ物

[図5-20](#figure-05-dns-ad-05)にまとめたとおり、アプリケーションパーティション内ではゾーンを表す dnsZone オブジェクトの下に、`dc01` や `_ldap._tcp.dc._msdcs` といった名前ごとの dnsNode オブジェクトが並び、各 dnsNode の dnsRecord 属性にレコードの値が入ります。`dc01` には A や AAAA、`_ldap._tcp.dc._msdcs` には DC ごとの SRV が格納される構成です。SRV の対象はホスト名であるため、DC の IP アドレスが変わっても書き換えるのは `dc01` の A・AAAA だけで済み、SRV 自体は変えずに維持できます。なお、dnsRecord は非リンクの多値属性であるため、1つの dnsNode に収められる値の数には上限があります。

この構造は多くの DC が同じ名前を登録するときに制約になります。`_ldap._tcp.dc._msdcs` のようなサイト限定でない汎用の名前には、既定でドメインのすべての書き込み可能な DC が自分の SRV を登録するので[[9]](#ch05-ref-9)、DC の数だけ同じ dnsNode の dnsRecord の値が増えます。リンクのない多値属性に入れられる値の数には上限があり、Windows Server 2022 以前ではおよそ1,200 です。上限に近づくと、DNS サーバーがその名前の更新を AD へ書き込めなくなり、一部の DC のレコードが登録されません。このとき、DNS サーバーはイベント 4011 または 4015 を、複製を受け取る DC はイベント 1093 と 1101（`dnsRecord` の変更を取り消した記録）を記録します。登録を試みるたびに [LSASS](../GLOSSARY.md#term-lsass) の CPU 使用率が約 10 秒 100% になり、Netlogon は 1 時間ごとに再試行しますが、成功しません[[8]](#ch05-ref-8)。

Windows Server 2025 では、[32KB ページ](../GLOSSARY.md#term-32kb-pages)の機能を選んで有効にすると、この上限がおよそ3,200に上がります（値の大きさにより前後します。詳細は[第4章 3.1.3節](04-database-32k-pages.md#ch04-page-size-limits-ad30490)）[[8]](#ch05-ref-8)。有効にできるのは、フォレスト内のすべての DC が32KB 対応の DB を持ち、すべてのドメインとフォレストの機能レベルが Windows Server 2025 以上の場合です（[第4章 2.3節](04-database-32k-pages.md#ch04-enablement-prerequisites)）。DC の多い環境では、グループポリシーの「Specify DC Locator DNS records not registered by the DCs」（レジストリ値 `DnsAvoidRegisterRecords`、[2.6.9節](#ch05-observe-dns-avoid-register)）で拠点の DC に汎用の名前を登録させないようにして、値の数と DNS の応答の大きさを抑える方法もあります[[8]](#ch05-ref-8)。

たとえばある DC（例：`dc01`）の A レコードを変更すると、それは `dc01` という dnsNode の値の変更です。同じノードに AAAA などほかの種類のレコードがあれば、別の値として残ります。一方、サービスの SRV は別の dnsNode（`_ldap._tcp.dc._msdcs` など）にあり、対象にはホスト名が書かれているだけです。そのため、ホスト名が変わらなければ、DC のアドレスが変わっても SRV を書き換える必要はなく、アドレスの変更はその DC の A/AAAA の変更として扱えば構いません。

クライアントがこのデータを読むときは、DNS サーバーが AD DS のオブジェクトを読んで DNS の応答を組み立て、53番ポートで返します。クライアントが LDAP で dnsRecord のバイナリを直接読むわけではありません。そのため、AD DS の中にオブジェクトがあることと、DNS サーバーがゾーンを読み込んで応答していることは、別々に確かめる必要があります。管理者が ADSI Edit などでオブジェクトを読めても、DNS サーバーがゾーンを読み込めていなければ、クライアントには答えが返りません。

<a id="ch05-observe-dnsnode-srv" name="ch05-observe-dnsnode-srv"></a>

#### 3.1.1 _ldap._tcp.dc の dnsNode と dnsRecord の表示

`_msdcs` ゾーンの `_ldap._tcp.dc` が AD DS 上で1つの `dnsNode` オブジェクトとして格納され、`dnsRecord` の値の数が SRV レコード数と一致すること、および属性単位の複製メタデータと GC 検索の挙動は、ドメインコントローラーまたは管理端末の管理者 PowerShell で次のように表示できます。

```powershell
$z = 'DC=_msdcs.ad.example.com,CN=MicrosoftDNS,DC=ForestDnsZones,DC=ad,DC=example,DC=com'
$n = Get-ADObject -Server dc01 -SearchBase $z -LDAPFilter '(name=_ldap._tcp.dc)' -Properties dnsRecord
$n | Format-List DistinguishedName, ObjectClass, @{n='dnsRecordCount';e={$_.dnsRecord.Count}}
Get-DnsServerResourceRecord -ComputerName dc01 -ZoneName _msdcs.ad.example.com -Name _ldap._tcp.dc -RRType SRV |
    Format-Table HostName, @{n='Target';e={$_.RecordData.DomainName}}, TimeStamp -AutoSize
repadmin /showobjmeta dc01 $n.DistinguishedName | Select-String 'Attribute|dnsRecord|whenCreated'
Get-DnsServerZone -ComputerName dc01 | Where-Object { $_.ZoneName -in '_msdcs.ad.example.com', 'ad.example.com' } |
    Format-Table ZoneName, IsDsIntegrated, ReplicationScope, DirectoryPartitionName -AutoSize
$gcRes = Get-ADObject -Server dc01.ad.example.com:3268 -SearchBase '' -LDAPFilter '(objectClass=dnsNode)' -ResultSetSize 5
"GC dnsNode count (capped at 5): $(@($gcRes).Count)"
```

<a id="ch05-screen-verify-05-11" name="ch05-screen-verify-05-11"></a>

![画面5-15 _ldap._tcp.dc の dnsNode・dnsRecord 件数・複製メタデータと複製範囲](../images/captures/VERIFY-05-11.png)

**画面5-15**　_ldap._tcp.dc の dnsNode・dnsRecord 件数・複製メタデータと複製範囲

[画面5-15](#ch05-screen-verify-05-11)では、`ForestDnsZones` 内の1つの `dnsNode` オブジェクトに `dnsRecordCount : 4` が格納されており、この時点で書き込み可能な4台の DC（`dc01`・`dc02`・`dc03`・`dc04`）の SRV レコード数と一致しています（RODC は汎用 SRV を登録しないため含まれません）。`repadmin /showobjmeta` では `dnsRecord` 属性のバージョン（`Ver 18`）と元更新 DC が属性メタデータとして記録され、ゾーンの複製範囲は `_msdcs` が `Forest`（`ForestDnsZones`）、ドメインゾーンが `Domain`（`DomainDnsZones`）に分かれています。

末尾の GC（TCP 3268）に対する `(objectClass=dnsNode)` 検索では、`-ResultSetSize 5` の上限どおり5件が返っています。これはドメイン NC 側の既定コンテナー（`CN=MicrosoftDNS,CN=System,...`）にある旧来・ルートヒント用の `dnsNode` が返ったものであり、`ForestDnsZones` や `DomainDnsZones` といったアプリケーション NC のレコード自体は GC には複製されません。

<a id="ch05-flat-name-discovery" name="ch05-flat-name-discovery"></a>

### 3.2 NetBIOS 名による探索と短い名前の対応付け

前提：[2.5 DC Locator が DC を見つける流れ](#ch05-dc-locator)、[2.7 名前空間の設計](#ch05-namespace-design)

利用者やアプリケーションは、`AD` のような NetBIOS 形式の短いドメイン名を指定することもあります。DC Locator はこの短い名前もできるだけ DNS 名に対応付けて DNS 方式で探し、対応付けられないときに限って、Windows Internet Name Service（WINS）や mailslot を使う旧来の NetBIOS 方式に進みます。Windows Server 2025 では、この旧来の方式が既定で止められ、短い名前を DNS 名に対応付けるための情報源も増えました。

<a id="ch05-flat-name-discovery-14733b6" name="ch05-flat-name-discovery-14733b6"></a>

#### 3.2.1 短い名前を DNS 名に対応付ける順序

NetBIOS 名は FQDN の最初のラベルと一致するとは限りません。古いアプリケーションが `AD\user01` のように短いドメイン名を使っていても、DC Locator はまずその短い名前を DNS 名に対応付けようとし、それに成功すれば DNS 方式で DC を探します（実機確認は[4.4節](#ch05-observe-shortname-discovery)）。つまり、短い名前が入力されたからといって、WINS や mailslot による NetBIOS 方式の探索が行われるとは限りません。[[1]](#ch05-ref-1)

アプリケーションが短い NetBIOS 形式のドメイン名を指定すると、DC Locator は次の順に情報源を調べて、DNS 名に対応付けようとします[[1]](#ch05-ref-1)。

1. 以前の探索のキャッシュ
2. 現在のフォレストのすべてのドメイン
3. 信頼する側（trusting）の[フォレスト信頼](../GLOSSARY.md#term-forest-trust)と外部信頼にある、すべてのトップレベル名（TLN）
4. Windows Server 2025 以降では、管理者が定義した対応と、信頼する側のフォレスト信頼にあるすべてのフォレストと子ドメインの対応
5. クライアントのサインインセッション

どこかで対応付けに成功すれば、DC Locator はそのドメイン名で DNS 方式の探索をします。したがって、アプリケーションが短い名前を指定したことは、WINS が使われた証拠にはなりません。どの情報源でも対応付けられなかったときに限って、元の短い名前で NetBIOS 方式の探索に進み得ますが、2025 ではそれも `BlockNetBIOSDiscovery` の既定（TRUE）で止められます（[3.2.2節](#ch05-flat-name-discovery-2b63d3a)）。[[1]](#ch05-ref-1)

短い名前を解決する優先順と、DNS 方式・NetBIOS 方式への分岐を[図5-21](#figure-05-dns-ad-21)に示します。

<a id="figure-05-dns-ad-21" name="figure-05-dns-ad-21"></a>

![図5-21 短い名前を DNS 名に対応付ける順序](../images/05-dns-ad-21.png)

**図5-21**　短い名前を DNS 名に対応付ける順序

[図5-21](#figure-05-dns-ad-21)のとおり、DC Locator は5つの情報源を番号順にたどって短い名前から DNS ドメイン名を解決します。このうち4番目の管理者定義と信頼先の対応表は Windows Server 2025 以降で追加されました。いずれかで対応付けできれば、そのドメイン名で DNS 方式の探索へ進み、WINS や mailslot は使いません。5つすべてで解決できなかった場合に限って NetBIOS 方式へフォールバックし得ますが、Windows Server 2025 では `BlockNetBIOSDiscovery` などでその移行自体を止められます。

<a id="ch05-flat-name-discovery-2b63d3a" name="ch05-flat-name-discovery-2b63d3a"></a>

#### 3.2.2 NetBIOS 方式の探索の既定の変化

Windows Server 2025 では、NetBIOS 方式の DC 探索が既定で許可されません[[1]](#ch05-ref-1)[[5]](#ch05-ref-5)。これを制御するのが、Netlogon のグループポリシー設定 `BlockNetBIOSDiscovery` で、既定は TRUE（NetBIOS 方式を使いません）です。FALSE にすると、`EnableMailslots` などほかの条件も許す場合に限って、WINS や mailslot による探索が使えるようになります。mailslot は Server Message Block（SMB）の `EnableMailslots` 設定でも別に有効・無効が決まり、DC Locator が mailslot を使うには、こちらを有効にしたうえで、`BlockNetBIOSDiscovery` を FALSE にする必要があります。したがって、`BlockNetBIOSDiscovery` だけを変えても、旧来の探索が必ず戻るわけではありません。この設定は TRUE のまま保ち、FALSE にするのは、ほかの対策を進める間の一時的な期間に限ることが推奨されています[[1]](#ch05-ref-1)。

<a id="ch05-flat-name-discovery-ce7d256" name="ch05-flat-name-discovery-ce7d256"></a>

#### 3.2.3 管理者が定義する対応

Windows Server 2025 では、短い名前を DNS 名へ対応付けるときに使える情報源も増えました。Netlogon は、以前の探索のキャッシュ、現在のフォレストのドメイン、[信頼関係](../GLOSSARY.md#term-ad-trust)にある名前に加えて、管理者が定義した対応、信頼する側のフォレストのドメインと子ドメインの情報、クライアントのサインインセッションを使って、短い名前に対応する DNS 名を決めます（順序は[3.2.1節](#ch05-flat-name-discovery-14733b6)）。管理者が定義した対応は、フォレストの構成パーティションにある `DCLocatorDomainNameMappings` という[サービス接続ポイント](../GLOSSARY.md#term-scp)（SCP）オブジェクトに置かれ、Netlogon がそれを取得してキャッシュします[[1]](#ch05-ref-1)（確認方法は[3.2.4節](#ch05-observe-dclocator-mappings)）。DNS ゾーンにレコードを登録する仕組みではないので、DNS の側を調べてもこの対応は見えません。

管理者が定義する対応は、構成 NC の `CN=DCLocatorDomainNameMappings,CN=Windows NT,CN=Services,...` にある SCP オブジェクトの `msDS-Settings` 属性に、DNS 名と NetBIOS 名の組として置かれます。Microsoft Learn の DC Locator 資料[[1]](#ch05-ref-1)では、本文が区切り文字を「セミコロン」と説明する一方で、設定例は `contoso.com:fabrikam` のようにコロンで示しており、記述が食い違っています。属性値を手で書き込むと誤った形式を入れるおそれがあるため、`Active Directory Domains and Trusts`（Active Directory ドメインと信頼関係、`domain.msc`）でドメインのプロパティを開き、`DC locator mappings` タブから設定してください[[1]](#ch05-ref-1)。

クライアントの Netlogon は、この対応を12時間ごとに取得してキャッシュします[[1]](#ch05-ref-1)。この12時間は DNS の TTL でも、信頼オブジェクトの複製の間隔でもありません。管理ツールで対応を追加しても、各クライアントが新しい対応を使い始めるのは、次に取得したときです。

この対応は探索に使う名前を補うだけで、AD の信頼やアクセス権を作るものではありません。信頼のない外部ドメインの DC を名前で見つけられても、その利用者がそのドメインのリソースに認証され、アクセスを許されるかは別の問題です。Netlogon は、ほかのすべての情報源で名前を対応付けられなかったときにだけ、この対応を参照します。管理者がこの対応を設定するのは、クライアントと対象のドメインの間に信頼がなく、アプリケーションを DNS 形式の名前に移せない場合に限ってください[[1]](#ch05-ref-1)。

<a id="ch05-observe-dclocator-mappings" name="ch05-observe-dclocator-mappings"></a>

#### 3.2.4 構成 NC の DCLocatorDomainNameMappings 設定の表示

構成 NC の `CN=Windows NT,CN=Services` 配下に `DCLocatorDomainNameMappings` オブジェクトと `msDS-Settings` 属性が構成されているかどうかは、`Get-ADObject` で照会できます。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
$p = "CN=DCLocatorDomainNameMappings,CN=Windows NT,CN=Services,$cfg"
$o = Get-ADObject -Filter "distinguishedName -eq '$p'" -SearchBase "CN=Windows NT,CN=Services,$cfg" -Properties msDS-Settings
if ($o) { $o | Format-List DistinguishedName, msDS-Settings } else { "DCLocatorDomainNameMappings not configured in $cfg" }
```

<a id="ch05-screen-verify-05-17" name="ch05-screen-verify-05-17"></a>

![画面5-16 構成 NC の CN=Services 配下における DCLocatorDomainNameMappings の確認](../images/captures/VERIFY-05-17.png)

**画面5-16**　構成 NC の CN=Services 配下における DCLocatorDomainNameMappings の確認

[画面5-16](#ch05-screen-verify-05-17)では、`DCLocatorDomainNameMappings not configured in CN=Configuration,...` と表示されており、既定ではこの SCP オブジェクト自体が存在しない状態であることがわかります。信頼関係のない外部ドメインの短い名前を DNS 名に対応付ける必要がある場合に限って管理ツールから設定すると、ここに `msDS-Settings` が作成され、クライアントの Netlogon が12時間ごとに取得して使います。

実機で確かめる：[4.4 短い名前による探索のパケットを確認する](#ch05-observe-shortname-discovery)

<a id="ch05-flat-name-discovery-626540b" name="ch05-flat-name-discovery-626540b"></a>

#### 3.2.5 短い名前で探索が失敗したときの判断

短い名前を指定する古いプログラムで DC の探索が失敗するようになったときに、最初に `BlockNetBIOSDiscovery` を緩めると、NetBIOS 方式が既定で止められた理由である安全性を手放すことになります[[1]](#ch05-ref-1)。その前に、プログラムに FQDN を指定させられないか、信頼先のドメイン名が Netlogon に知られているか、それでも足りない場合に限って管理者が定義した対応を加えるか、という順で検討します。Windows のクライアントや以前のサーバーには、2025 と同じ動作がそのまま当てはまるとは限りません。OS のバージョン、更新、ポリシーの実際の状態を調べてから判断する必要があります。

<a id="ch05-version-differences" name="ch05-version-differences"></a>
<a id="ch05-version-differences-a071bd5" name="ch05-version-differences-a071bd5"></a>
<a id="ch05-version-differences-05d5d3c" name="ch05-version-differences-05d5d3c"></a>

### 3.3 Windows Server 2025 の変更点

前提：[2.1 AD が DNS で扱う対象と役割分担](#ch05-dns-for-ad)、[2.8 通信のポートと接続の保護](#ch05-ports-and-protection)

Windows Server 2025 では、DNS による DC の探索とその後の接続に関わる仕様に4つの変更が加わっています。探索の段階と接続・登録の段階ごとに、それぞれの影響が異なります。

1つ目は、NetBIOS 方式の DC 探索が既定で許可されなくなったことです（[3.2.2節](#ch05-flat-name-discovery-2b63d3a)）。2つ目は、短い名前を DNS 名に対応付ける情報源に、管理者が定義する対応と、信頼する側のフォレストにあるドメインと子ドメインが加わったことです（[3.2.1節](#ch05-flat-name-discovery-14733b6)、[3.2.3節](#ch05-flat-name-discovery-ce7d256)）。この2つは探索の段階の変化であり、DNS のゾーンやレコードの形は変わりません。

3つ目は、LDAP の保護の強化です。新規展開の DC では [LDAP 署名](../GLOSSARY.md#term-ldap-signing)が既定で必須になり、Windows Server 2025 以降と Windows 11 24H2 以降の LDAP クライアントは接続を既定で暗号化（SASL sealing または TLS）するため（[2.8.1節](#ch05-ports-and-protection-4689cb1)）[[6]](#ch05-ref-6)、SRV も LDAP ping も正常なのにバインド以降の通信が拒否されることがあります。4つ目は、32KB ページの機能です。この機能は有効にするかどうかを選べ、有効にすると、1つの名前に入れられるレコードの値の上限がおよそ1,200からおよそ3,200に上がります（[3.1節](#ch05-ad-zone-storage-6dbb76f)）。この上限は、DC の多い環境で汎用の名前への登録が失敗する問題に関わります。

Windows Server 2016〜2025 における主な既定値と仕様の違いを次の表にまとめます。

| 項目 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
| --- | --- | --- | --- | --- |
| NetBIOS 方式の DC 探索（`BlockNetBIOSDiscovery`） | 許可（設定なし） | 許可（設定なし） | 許可（設定なし） | 既定でブロック（`TRUE`）[[1]](#ch05-ref-1)[[5]](#ch05-ref-5) |
| 管理者定義の短い名前対応（`DCLocatorDomainNameMappings`） | 非対応 | 非対応 | 非対応 | 対応（構成 NC の SCP）[[1]](#ch05-ref-1) |
| 新規展開 DC の LDAP 署名とクライアント LDAP 暗号化 | 署名既定任意・クライアント暗号化は呼び出し側依存 | 同左 | 同左 | 新規展開 DC は署名既定必須、Windows Server 2025 以降と Windows 11 24H2 以降のクライアントは既定で暗号化（SASL sealing または TLS）[[6]](#ch05-ref-6) |
| 1つの `dnsNode` の `dnsRecord` 値上限（目安） | およそ1,200（8KB ページ） | およそ1,200（8KB ページ） | およそ1,200（8KB ページ） | 8KB でおよそ1,200、32KB 有効化でおよそ3,200[[8]](#ch05-ref-8) |
| `DC Locator` 専用パフォーマンスカウンターセット | なし | なし | なし | Client / DC / Netlogon の3セットを追加[[28]](#ch05-ref-28) |

Windows のクライアントや以前のサーバーには、2025 と同じ動作がそのまま当てはまるとは限りません（[3.2.5節](#ch05-flat-name-discovery-626540b)）。バージョンが混在する環境では、OS のバージョン、更新、実際に適用されているポリシーを調べてから判断してください。

<a id="ch05-settings-limits" name="ch05-settings-limits"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.2 AD 統合ゾーンへの DNS データの格納](#ch05-ad-zone-storage)、[2.4 Netlogon による登録と動的更新](#ch05-netlogon-registration)、[2.5 DC Locator が DC を見つける流れ](#ch05-dc-locator)、[3.2 NetBIOS 名による探索と短い名前の対応付け](#ch05-flat-name-discovery)

本章で扱った通信ポート、Netlogon・DNS のタイマー、ポリシー設定、AD 統合ゾーンの上限を次の表にまとめます。

| 項目 | 値 | 条件・適用範囲 | 説明 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| DNS 問い合わせ・動的更新のポート | `UDP/TCP 53` | 通常の照会・更新に加え、大きな SRV 応答の再試行にも TCP 53 を使う | [2.8.1 探索と利用で使うポート](#ch05-ports-and-protection-4689cb1)、[2.8.3 大きな応答と TCP 53](#ch05-ports-and-protection-7235bca) | [2.8.2 DC が待ち受けるポートの表示](#ch05-observe-dc-ports)、[4.3.2 サイト指定 SRV レコード問い合わせ時の DNS（UDP 53）通信](#ch05-observe-site-srv-query-pktmon) |
| LDAP ping のポート | `UDP 389` | DC Locator が候補 DC の稼働・機能・サイトを確かめる CLDAP 検索 | [2.5.3 DNS の問い合わせと LDAP ping](#ch05-dc-locator-f8af8e9) | [4.3.1 DC 探索の DNS と CLDAP のパケットと SRV の応答の中身](#ch05-screen-verify-05-04-a-section)、[4.7.5 LDAP ping と通常の LDAP](#ch05-diagnosis-b4c3957) |
| LDAP／LDAPS／GC のポート | `TCP 389`／`636`／`3268`／`3269` | 通常の LDAP と TLS、フォレスト横断の GC 検索と TLS | [2.3.7 GC の2つの名前とポート](#ch05-dc-records-c0b0c9b)、[2.8.1 探索と利用で使うポート](#ch05-ports-and-protection-4689cb1) | [2.8.2 DC が待ち受けるポートの表示](#ch05-observe-dc-ports) |
| Kerberos 認証・パスワード変更のポート | `TCP/UDP 88`・`TCP/UDP 464` | チケット取得（`_kerberos`）とパスワード変更（`_kpasswd`） | [2.3.8 PDC エミュレーター、KDC、パスワード変更サービス](#ch05-dc-records-84941f7) | [2.8.2 DC が待ち受けるポートの表示](#ch05-observe-dc-ports) |
| Netlogon の DNS レコード定期再登録間隔（`DnsRefreshInterval`） | 既定 `1` 時間（`3600` 秒） | スカベンジング有効時は、ゾーンの Refresh 期間より長くしない[[19]](#ch05-ref-19)[[26]](#ch05-ref-26) | [2.4.1 Netlogon が登録するレコードと更新の手順](#ch05-netlogon-registration-d067b04)、[2.4.7 登録の伝播とスカベンジング](#ch05-netlogon-registration-49010ce) | [4.5 SRV 削除と Netlogon による再登録を確認する](#ch05-observe-netlogon-registration) |
| Locator レコードの既定 TTL | `600` 秒（10分） | Netlogon が登録する SRV・A・CNAME の既定 TTL（`Netlogon.dns` に出力） | [2.4.6 動的更新を受け付けない DNS サーバーと `Netlogon.dns`](#ch05-netlogon-registration-6357939) | [4.5 SRV 削除と Netlogon による再登録を確認する](#ch05-observe-netlogon-registration)、[2.3.10 Netlogon.dns の登録名一覧と各種名前解決の表示](#ch05-observe-netlogon-dns) |
| AD 統合 DNS サーバーのディレクトリポーリング間隔（`PollingInterval`／`DsPollingInterval`） | 既定 `180` 秒（3分） | 複製到着後に DNS サーバーが AD 上の変更を取り込む間隔[[24]](#ch05-ref-24) | [2.2.5 AD DS の複製と DNS ゾーン転送](#ch05-ad-zone-storage-31a977b) | [4.5 SRV 削除と Netlogon による再登録を確認する](#ch05-observe-netlogon-registration) |
| 最適でないサイトの DC キャッシュ破棄間隔 | 既定 `15` 分（`900` 秒） | 他サイトの DC を一時利用中のクライアントが再探索可能になる時間[[1]](#ch05-ref-1) | [2.6.8 キャッシュの破棄と再探索、移動するクライアント](#ch05-site-selection-dd1d6e6) | [4.6.1 サブネット未登録時のサイト判定](#ch05-site-selection-4c91a87)、[2.5.5 Netlogon DC キャッシュと DNS クライアントキャッシュの表示](#ch05-observe-netlogon-and-dns-cache) |
| DC Locator の強制再探索間隔（`ForceRediscoveryInterval`） | 既定 `12` 時間（`43200` 秒） | 最適サイトの DC キャッシュも定期的に再探索する間隔（即時は `/force`）[[19]](#ch05-ref-19) | [2.5.4 候補の選択と DC のキャッシュ](#ch05-dc-locator-e2795c7) | [2.5.5 Netlogon DC キャッシュと DNS クライアントキャッシュの表示](#ch05-observe-netlogon-and-dns-cache) |
| `DCLocatorDomainNameMappings` の取得間隔 | `12` 時間ごと | 構成 NC の SCP（`msDS-Settings`）をクライアント Netlogon が読み直す間隔[[1]](#ch05-ref-1) | [3.2.3 管理者が定義する対応](#ch05-flat-name-discovery-ce7d256) | [3.2.4 構成 NC の DCLocatorDomainNameMappings 設定の表示](#ch05-observe-dclocator-mappings) |
| `BlockNetBIOSDiscovery` | 既定 `TRUE`（Windows Server 2025） | NetBIOS 方式（WINS・mailslot）の DC 探索を既定でブロック[[1]](#ch05-ref-1)[[5]](#ch05-ref-5) | [3.2.2 NetBIOS 方式の探索の既定の変化](#ch05-flat-name-discovery-2b63d3a) | [4.4 短い名前による探索のパケットを確認する](#ch05-observe-shortname-discovery) |
| 自動サイトカバレッジ（`AutoSiteCoverage`） | ポリシー未構成なら各 DC のローカルの構成に従う | 無効にすると、DC は自サイト以外のサイト限定の SRV を登録しない[[19]](#ch05-ref-19) | [2.6.6 カバレッジの結果を決める設定と登録](#ch05-site-selection-52aff74) | [4.2 サイトごとの SRV レコードとサイトのカバーを確認する](#ch05-screen-verify-05-09-a-section) |
| 手動のサイトカバレッジ（`SiteCoverage`／`GcSiteCoverage`） | REG_MULTI_SZ（サイト名の一覧） | DC・GC が自サイトと自動のカバレッジに加えて SRV を登録するサイト。アプリケーション NC の SRV は別のポリシーで指定[[9]](#ch05-ref-9)[[19]](#ch05-ref-19) | [2.6.6 カバレッジの結果を決める設定と登録](#ch05-site-selection-52aff74) | ― |
| SRV の priority・weight（`LdapSrvPriority`・`LdapSrvWeight`） | `0`〜`65535`（Windows Server 2025 の DC で確認した値は priority `0`、weight `100`） | ポリシーで DC ごとに設定。priority はその DC が登録するすべての SRV に付く[[9]](#ch05-ref-9)[[19]](#ch05-ref-19) | [2.3.4 SRV レコードの形と主な所有名](#ch05-dc-records-09ad460)、[2.6.6 カバレッジの結果を決める設定と登録](#ch05-site-selection-52aff74) | ― |
| `TryNextClosestSite` | 既定は無効（未構成） | 有効時は自サイト不在時にコスト最小の隣接サイトを探す（RODC を含むサイトは既定除外）[[14]](#ch05-ref-14) | [2.6.3 自分のサイトに DC がないときの探索](#ch05-site-selection-6972901) | [2.6.4 TryNextClosestSite 設定と隣接サイト探索の表示](#ch05-observe-try-next-closest-site) |
| 1つの `dnsNode` に入れられる `dnsRecord` 値数の上限（目安） | 8KB ページでおよそ `1,200`、32KB 有効化後でおよそ `3,200` | 汎用 SRV ノードへの多数 DC 登録で制約。`DnsAvoidRegisterRecords` で抑制可能[[8]](#ch05-ref-8) | [3.1 名前ごとのオブジェクトとレコードごとの値](#ch05-ad-zone-storage-6dbb76f) | [3.1.1 _ldap._tcp.dc の dnsNode と dnsRecord の表示](#ch05-observe-dnsnode-srv)、[2.6.9 Netlogon の DnsAvoidRegisterRecords と所属サイト名の表示](#ch05-observe-dns-avoid-register) |
| Netlogon デバッグログ（`netlogon.log`）の既定最大サイズ | `20MB` | `nltest /dbflag:0x2080ffff` で有効化、上限到達時に `Netlogon.bak` へ交代[[21]](#ch05-ref-21) | [2.6.2 LDAP ping の応答でクライアントのサイトが決まる](#ch05-site-selection-4810432) | [4.7.2 診断に使うコマンドとログ](#ch05-diagnosis-0d08fca)、[4.6.1 サブネット未登録時のサイト判定](#ch05-site-selection-4c91a87) |

<a id="ch05-hands-on" name="ch05-hands-on"></a>

## 4. 実機で確かめる：DC 登録・探索パケット・サイト判定・障害切り分け

<a id="ch05-ho-tools" name="ch05-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

パケットを解析する[4.3.1節](#ch05-screen-verify-05-04-a-section)では、`pktmon` に加えて `tshark` を使用します。複数の機能にまたがる症状の切り分けは、[第70章](70-troubleshooting-diagnostics.md#ch70-overview)の手順を使います。

本章で作成・削除する一時ファイルやフィルター（[4.3.1節](#ch05-screen-verify-05-04-a-section)・[4.3.2節](#ch05-observe-site-srv-query-pktmon)・[4.4節](#ch05-observe-shortname-discovery)の `pktmon` フィルターと `.etl` ファイル）は、すべて各節のコード末尾で削除・解除して元に戻します。変更の影響と戻し方は、操作によって異なります。次の表に、本章の確認で扱う操作をまとめます。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 試験用サイトとサイトリンクの作成・削除（[4.2節](#ch05-screen-verify-05-09-a-section)） | DC のないサイト向けの自動サイトカバレッジ SRV が DNS に登録されます。 | サイト `Nagoya` とサイトリンクを作成して確認した後、作成したサイトリンクとサイトを削除し、`DEFAULTIPSITELINK` の構成を元に戻します。 |
| DNS レコードの削除と再登録（[4.5節](#ch05-observe-netlogon-registration)） | レコードを消すと、その名前を参照するクライアントの探索に影響し、AD 統合ゾーンでは削除も複製されます。 | 削除前の名前、種類、対象、TTL と所有者を控えます。試験用のレコードだけを対象とし、登録元の再登録または記録した設定に戻して、権威 DNS とクライアントの両方で応答を確かめます。 |
| DSA GUID の CNAME 削除と再登録（[4.7.6節](#ch05-diagnosis-dc48fb6)） | 対象 DC の DSA GUID CNAME（`<GUID>._msdcs.ad.example.com`）を消している間、GUID の名前で相手に接続する `repadmin /syncall` と `dcdiag /test:Connectivity` が失敗します。通常の A レコードや LDAP 応答は影響を受けません。 | 試験用の環境だけで実施します。確認後、対象 DC に対して `nltest /Server:dc02 /dsregdns` を実行して CNAME の再登録を要求し、CNAME が戻らないときは手動で追加して、DNS キャッシュを消去したうえで `dcdiag /s:dc02 /test:Connectivity` と `repadmin /syncall` の成功を確かめます。 |
| サブネットとサイトの割り当て（[4.6.1節](#ch05-site-selection-4c91a87)） | 同じアドレス帯の端末が選ぶサイトや DC が変わります。 | 元のアドレス帯とサイトの対応（`Location`・`Description` を含む）を控え、同じ対応を復元します。複製の到着とクライアントの再探索を確認し、キャッシュに残る結果と区別します。 |
| UDP 389 の送信規則（[4.7.5節](#ch05-diagnosis-b4c3957)） | 追加した規則が有効な間、このクライアントの DC 探索に影響します。TCP 389 の疎通が残ることがあります。 | 隔離した試験端末だけに適用します。試験で追加した規則を名前で特定して削除し、再探索が成功することを確かめます。既存の規則は触りません。 |
| Netlogon の詳細ログ（[4.7.2節](#ch05-diagnosis-0d08fca)） | 詳細ログはディスクを使い、診断に無関係な端末やアカウントの情報も記録します。 | 現在のデバッグ設定（`DBFlag`）を控え、必要な期間だけ有効にします。採取後は元の設定に戻し、以前から有効だった設定を一律に無効にしません。 |

<a id="ch05-screen-verify-05-09-a-section" name="ch05-screen-verify-05-09-a-section"></a>

### 4.2 サイトごとの SRV レコードとサイトのカバーを確認する

DNS マネージャー（`dnsmgmt.msc`）の `_msdcs.ad.example.com` → `dc` → `_sites` 配下を開くと、サイトごとに登録された `_ldap._tcp` の SRV レコードを GUI で一覧できます。同じ内容は PowerShell の `Resolve-DnsName` と `nltest /dsgetsitecov` でも読み取れます。[2.6.7節](#ch05-site-selection-1e51597)で説明したコストによるカバレッジを確かめるには、DC のない試験用サイト（`Nagoya`）とコスト差のあるサイトリンクを作成し、`nltest /dsgetsitecov`、サイト限定 SRV レコード、およびサイトリンクのコスト一覧を照合します。確認後、作成したサイトリンクとサイトを削除して構成を元に戻してください。

```powershell
# 事前準備（dc01で実行）：DCのないサイトNagoyaとコスト差のあるサイトリンクを作成し、自動サイトカバレッジの登録を待つ
New-ADReplicationSite -Name 'Nagoya'
Set-ADReplicationSiteLink -Identity 'DEFAULTIPSITELINK' -SitesIncluded @{Add='Nagoya'}
New-ADReplicationSiteLink -Name 'Default-Nagoya' -SitesIncluded 'Default-First-Site-Name','Nagoya' -Cost 40 -ReplicationFrequencyInMinutes 15
New-ADReplicationSiteLink -Name 'Osaka-Nagoya' -SitesIncluded 'Osaka','Nagoya' -Cost 90 -ReplicationFrequencyInMinutes 15
Start-Sleep -Seconds 15

# dc01でカバレッジ、サイト限定SRV、サイトリンクのコストを確認
nltest /dsgetsitecov
@('Nagoya', 'Osaka') | ForEach-Object {
    Resolve-DnsName -Name "_ldap._tcp.$_._sites.dc._msdcs.ad.example.com" -Type SRV -DnsOnly |
        Where-Object Type -eq 'SRV' |
        Select-Object Name, NameTarget, Priority, Weight, Port
} | Format-Table -AutoSize
Get-ADReplicationSiteLink -Filter * | Select-Object Name, Cost, ReplicationFrequencyInMinutes, SitesIncluded | Format-Table -AutoSize

# 後片付け：作成したサイトリンクとサイトを削除する
Remove-ADReplicationSiteLink -Identity 'Default-Nagoya' -Confirm:$false
Remove-ADReplicationSiteLink -Identity 'Osaka-Nagoya' -Confirm:$false
Set-ADReplicationSiteLink -Identity 'DEFAULTIPSITELINK' -SitesIncluded @{Remove='Nagoya'}
Remove-ADReplicationSite -Identity 'Nagoya' -Confirm:$false
```

<a id="ch05-screen-verify-05-09-a" name="ch05-screen-verify-05-09-a"></a>

![画面5-17a サイト Nagoya と Osaka の SRV と nltest /dsgetsitecov](../images/captures/VERIFY-05-09-a.png)

**画面5-17a**　サイト Nagoya と Osaka の SRV と nltest /dsgetsitecov

<a id="ch05-screen-verify-05-09-b" name="ch05-screen-verify-05-09-b"></a>

![画面5-17b 2つのサイトの SRV の対象を並べた表](../images/captures/VERIFY-05-09-b.png)

**画面5-17b**　2つのサイトの SRV の対象を並べた表

<a id="ch05-screen-verify-05-09-c" name="ch05-screen-verify-05-09-c"></a>

![画面5-17c サイトリンクとコストの一覧](../images/captures/VERIFY-05-09-c.png)

**画面5-17c**　サイトリンクとコストの一覧

2.6.7節の例と同じ構成で、この時点の `Default-First-Site-Name` の DC が `dc01` と `dc02` の2台の状態で確認した結果が[画面5-17a](#ch05-screen-verify-05-09-a)から[画面5-17c](#ch05-screen-verify-05-09-c)です。DC のないサイト `Nagoya` に対し、`Default-First-Site-Name` との間にコスト40 のサイトリンク `Default-Nagoya`、`Osaka` との間にコスト90 の `Osaka-Nagoya` が設定されています（[画面5-17c](#ch05-screen-verify-05-09-c)。`Nagoya` はコスト100 の `DEFAULTIPSITELINK` にも含まれます）。Netlogon を再起動しなくても、サイト作成から10秒ほどで `dc01` の `nltest /dsgetsitecov` に `Nagoya` が現れ、新しいサイトの名前の SRV も自動で登録されます（DC ごとに別々に登録するため、2台分がそろって見えるまでには数分かかります）。`dc01` でサイト限定の名前を照会すると（[画面5-17a](#ch05-screen-verify-05-09-a)、表形式は[画面5-17b](#ch05-screen-verify-05-09-b)）、`Nagoya` 向け SRV の対象は `dc01` と `dc02` の2件で、どちらも Priority 0、Weight 100、Port 389 であり、`Osaka` の DC は含まれません。一方、`Osaka` 向け SRV はそのサイトにある `dc03` と `RODC01` の2件です。`dc01` の `nltest /dsgetsitecov` は、自サイト `Default-First-Site-Name` に加えて `Nagoya` を返しています。コストの小さい `Default-First-Site-Name` の DC が `Nagoya` 向けに広告され、コストの大きい `Osaka` の DC は選ばれないことが確認できます。また、`Osaka` の `RODC01` は自サイトの名前にだけ現れます。RODC は既定でほかのサイトをカバーしないからです[[9]](#ch05-ref-9)。

サイトへの DC 配置と自動サイトカバレッジ（オン／オフ）による SRV レコード登録の違いをまとめます。

| サイトとカバレッジの状態 | サイト限定 SRV の対象となる DC | `nltest /dsgetsitecov` に現れるサイト |
|---|---|---|
| DC があるサイト（`Osaka`） | 自サイトの `dc03`・`RODC01` が登録される | 各 DC が自サイトを広告（RODC は自サイトのみ） |
| DC がなく自動カバレッジ有効（`Nagoya`、既定） | 最小コスト（40）で結ばれる `Default-First-Site-Name` の DC（画面5-17 の時点では `dc01`・`dc02`）が自動登録される | `dc01`・`dc02` に自サイトに加えて `Nagoya` が並ぶ |
| 自動カバレッジをポリシーで無効化した場合 | `Nagoya` 向けのサイト限定 SRV は登録されない | カバー対象から外れ、クライアントは汎用 SRV へフォールバックする |

<a id="ch05-observe-dc-locator" name="ch05-observe-dc-locator"></a>

### 4.3 DC Locator の探索パケットを確認する

DC Locator が DNS 問い合わせと LDAP ping を順に実行する流れ（[2.5節](#ch05-dc-locator)）を、クライアント端末のパケット採取と `nltest` で確認します。

<a id="ch05-screen-verify-05-04-a-section" name="ch05-screen-verify-05-04-a-section"></a>

#### 4.3.1 DC 探索の DNS と CLDAP のパケットと SRV の応答の中身

[2.5.3節](#ch05-dc-locator-f8af8e9)の探索手順を確かめるため、クライアントで DNS キャッシュを消去したうえでポート53と389 を `pktmon` でキャプチャしながら `nltest /dsgetdc /force` を実行し、サイト限定 SRV 照会・A 照会・CLDAP（UDP 389）の順序と CLDAP 応答の Netlogon 属性を確認します。確認コマンドの例は次のとおりです。確認が終わったら一時的なキャプチャファイルとフィルターを削除してください。

```powershell
$env:Path += ';C:\Program Files\Wireshark'
New-Item -ItemType Directory -Path 'C:\Temp' -Force | Out-Null
ipconfig /flushdns | Out-Null
pktmon filter remove
pktmon filter add -p 53
pktmon filter add -p 389
pktmon start --capture --comp nics --pkt-size 0 -f C:\Temp\dcloc.etl
nltest /dsgetdc:ad.example.com /force
pktmon stop
pktmon filter remove
pktmon etl2pcap C:\Temp\dcloc.etl -o C:\Temp\dcloc.pcapng
tshark -r C:\Temp\dcloc.pcapng -Y 'dns || cldap'
tshark -r C:\Temp\dcloc.pcapng -Y 'dns.flags.response==1 && dns.qry.type==33' -T fields -e dns.qry.name -e dns.srv.priority -e dns.srv.weight -e dns.srv.port -e dns.srv.target
tshark -r C:\Temp\dcloc.pcapng -Y 'cldap && ldap.protocolOp == 4' -O cldap -V | Select-String 'Operation code|Domain GUID|Forest:|Domain:|Hostname|NetBIOS|Server Site|Client Site'
Remove-Item C:\Temp\dcloc.etl, C:\Temp\dcloc.pcapng -Force -ErrorAction SilentlyContinue
```

<a id="ch05-screen-verify-05-04-a" name="ch05-screen-verify-05-04-a"></a>

![画面5-18a DC 探索の DNS と CLDAP のパケットと、SRV の応答の中身](../images/captures/VERIFY-05-04-a.png)

**画面5-18a**　DC 探索の DNS と CLDAP のパケットと、SRV の応答の中身

<a id="ch05-screen-verify-05-04-b" name="ch05-screen-verify-05-04-b"></a>

![画面5-18b CLDAP の応答の Netlogon の部分（Server Site と Client Site）](../images/captures/VERIFY-05-04-b.png)

**画面5-18b**　CLDAP の応答の Netlogon の部分（Server Site と Client Site）

上の手順で記録したパケットを `tshark` で表示すると、[画面5-18a](#ch05-screen-verify-05-04-a)の上半分のようになります（DNS のポート53 と LDAP のポート389 で記録を絞っています）。1行目と2行目は、サイト限定の名前 `_ldap._tcp.Default-First-Site-Name._sites.dc._msdcs` の SRV の問い合わせと応答、3行目と4行目は応答にあったホストの1つである既定サイトの4台目の DC（`dc04`）の A の問い合わせと応答（`10.10.10.16`）です。その後の5行目と6行目に、UDP 389 の CLDAP で `searchRequest` と `searchResEntry`（`success [1 result]`）が続きます。画面の下半分のように、SRV の応答の中身を `-T fields` で取り出すと、応答には `dc01`、`dc02`、`dc04` の3件が、すべて `priority` が0、`weight` が100、ポートが389 で入っています（`dc03` と `RODC01` は別サイト `Osaka` に所属しているため、このサイトの応答には含まれません）。同じ `priority` と `weight` の候補が複数あるので、クライアントはこの中から選べます。この探索では `dc04` が選ばれ、LDAP ping もその1台だけに送られました。DC Locator は、クライアントのサイトがわかっていれば、サイト限定のレコードをサイト限定でない名前より先に探します[[12]](#ch05-ref-12)。

[画面5-18b](#ch05-screen-verify-05-04-b)は、CLDAP の応答（[画面5-18a](#ch05-screen-verify-05-04-a)の6行目）のうち Netlogon の部分を展開し、主な項目に絞ったものです。`Operation code` は `LOGON_SAM_LOGON_RESPONSE_EX (23)` で、応答した DC のホスト名、NetBIOS ドメイン名に加えて、`Server Site` と `Client Site` がどちらも `Default-First-Site-Name` になっています。DC はこの応答で、自分のドメインとサイトに加えて、問い合わせてきたクライアントがどのサイトにいるか（`Client Site`）を返しています。DNS で SRV とアドレスを得た後に UDP 389 の LDAP ping が続き、その応答で DC のドメインとサイトを確かめるという流れが、4ミリ秒足らずの1回の探索に収まっていることがわかります（[画面5-18a](#ch05-screen-verify-05-04-a)の時刻の列）。`Server Site` と `Client Site` が違えば、クライアントは返された `Client Site` の名前でサイト限定の探索をやり直します（[2.6.2節](#ch05-site-selection-4810432)）。UDP 389 が遮断されているときの結果は、[4.7.5節](#ch05-diagnosis-b4c3957)の[画面5-25b](#ch05-screen-verify-05-10-b)で示します。

<a id="ch05-observe-site-srv-query-pktmon" name="ch05-observe-site-srv-query-pktmon"></a>

#### 4.3.2 サイト指定 SRV レコード問い合わせ時の DNS（UDP 53）通信

[2.3.6節](#ch05-dc-records-f058a62)と[2.5.3節](#ch05-dc-locator-f8af8e9)のサイト指定 SRV 照会を確かめるため、クライアント端末でポート53 を `pktmon` で監視しながらサイト指定の `_ldap._tcp.<Site>._sites.dc._msdcs` の SRV レコードを照会し、応答レコードと UDP 53パケットのサイズ・レコード数を確認します。確認コマンドの例は次のとおりです。コード末尾でキャプチャファイルとフィルターを削除してください。

```powershell
$e = "$env:TEMP\dcloc-site.etl"; $t = "$env:TEMP\dcloc-site.txt"
pktmon filter remove | Out-Null
pktmon filter add -p 53 | Out-Null
pktmon start --capture --pkt-size 128 --file-name $e | Out-Null
try {
    Resolve-DnsName -Name '_ldap._tcp.Default-First-Site-Name._sites.dc._msdcs.ad.example.com' -Type SRV -Server dc01.ad.example.com |
        Select-Object -First 4 NameTarget, Port | Format-Table -AutoSize
} finally {
    pktmon stop | Out-Null
    pktmon filter remove | Out-Null
}
pktmon etl2txt $e --out $t | Out-Null
Select-String -Path $t -Pattern '53' | Select-Object -First 6 | ForEach-Object { $_.Line.Trim() }
Remove-Item $e, $t -Force -ErrorAction SilentlyContinue
```

<a id="ch05-screen-verify-05-25" name="ch05-screen-verify-05-25"></a>

![画面5-19 サイト別 _ldap._tcp SRV 問い合わせ結果と UDP 53 パケット（pktmon）](../images/captures/VERIFY-05-25.png)

**画面5-19**　サイト別 _ldap._tcp SRV 問い合わせ結果と UDP 53 パケット（pktmon）

[画面5-19](#ch05-screen-verify-05-25)では、`Default-First-Site-Name` に所属する3台の DC（`dc02`・`dc01`・`dc04`、`Port : 389`）が返っています。下段のパケット記録では、クライアント（`10.10.10.179`）から DNS サーバー（`10.10.10.11.53`）への131バイトの問い合わせに対し、Answer 3件と Additional（各ホストの A レコード）3件を含む `3/0/3`（313バイト）の権威応答（`*` 付き）が1往復で返っています。

<a id="ch05-observe-shortname-discovery" name="ch05-observe-shortname-discovery"></a>

### 4.4 短い名前による探索のパケットを確認する

<a id="ch05-observe-shortname-dc-locator-pktmon" name="ch05-observe-shortname-dc-locator-pktmon"></a>

クライアント端末で NetBIOS 形式の短いドメイン名を指定して `nltest /dsgetdc:AD /force` を実行し、どのプロトコルで DC 探索が行われるかを確かめます（[3.2.1節](#ch05-flat-name-discovery-14733b6)・[3.2.2節](#ch05-flat-name-discovery-2b63d3a)）。確認コマンドの例は次のとおりです。実行中はポート53（DNS）・389（CLDAP）・137/138（NetBIOS Name Service / Datagram）の4つを `pktmon` で同時に監視し、コード末尾でキャプチャファイルとフィルターを削除してください。

```powershell
$e = "$env:TEMP\dcloc-short.etl"; $t = "$env:TEMP\dcloc-short.txt"
pktmon filter remove | Out-Null
pktmon filter add -p 53 | Out-Null
pktmon filter add -p 389 | Out-Null
pktmon filter add -p 137 | Out-Null
pktmon filter add -p 138 | Out-Null
pktmon start --capture --pkt-size 128 --file-name $e | Out-Null
try {
    nltest /dsgetdc:AD /force | Select-Object -First 5
} finally {
    pktmon stop | Out-Null
    pktmon filter remove | Out-Null
}
pktmon etl2txt $e --out $t | Out-Null
[pscustomobject]@{
    Dns53Lines          = @(Select-String -Path $t -Pattern '[.]53[: ]').Count
    Ldap389Lines        = @(Select-String -Path $t -Pattern '[.]389[: ]').Count
    NetBios137_138Lines = @(Select-String -Path $t -Pattern '[.](137|138)[: ]').Count
} | Format-List
Select-String -Path $t -Pattern '[.](53|389)[: ]' | Select-Object -First 6 | ForEach-Object { $_.Line.Trim() }
Remove-Item $e, $t -Force -ErrorAction SilentlyContinue
```

<a id="ch05-screen-verify-05-27" name="ch05-screen-verify-05-27"></a>

![画面5-20 短いドメイン名探索時の DNS（53）・LDAP ping（389）・NetBIOS（137/138）同時監視結果](../images/captures/VERIFY-05-27.png)

**画面5-20**　短いドメイン名探索時の DNS（53）・LDAP ping（389）・NetBIOS（137/138）同時監視結果

[画面5-20](#ch05-screen-verify-05-27)は、短い NetBIOS ドメイン名を指定して `/force` で再探索した結果です。既定サイトの DC（`dc04`）が返り、パケット集計は `Dns53Lines : 16`、`Ldap389Lines : 8`、`NetBios137_138Lines : 0` です。パケット一覧には、クライアント（`10.10.10.179`）と DNS サーバー（`10.10.10.11.53`）の間の DNS クエリと応答（`3/0/3`）が記録されています。短い名前を渡しても NetBIOS（UDP 137/138）の通信は1パケットも発生せず、Netlogon が短い名前をフォレスト内の DNS ドメイン名に対応付けて DNS SRV 照会（53）と CLDAP ping（389）で解決することがわかります。

<a id="ch05-observe-netlogon-registration" name="ch05-observe-netlogon-registration"></a>

### 4.5 SRV 削除と Netlogon による再登録を確認する

<a id="ch05-screen-verify-05-03-a-section" name="ch05-screen-verify-05-03-a-section"></a>

[2.4.6節](#ch05-netlogon-registration-6357939)と[2.4.7節](#ch05-netlogon-registration-49010ce)の登録・伝播の仕組みを確かめるため、Osaka サイトの DC（`dc03`）の DNS サーバーから `dc03` 自身の `_ldap._tcp.dc._msdcs` の SRV レコードを1件削除して `Netlogon.dns` との違いを確認し、`nltest /dsregdns` で再登録させた直後に `dc03` のローカル DNS と、別サイト（`Default-First-Site-Name`）の DNS（`dc01`）の応答件数を比較します。DNS レコードを一時的に削除する操作のため、複数 DC がある環境で対象 DC を1台に絞って実行し、直後に `nltest /dsregdns` で再登録して元に戻してください。

```powershell
# 試験用DC（dc03）自身の管理者PowerShellで実行する
Resolve-DnsName _ldap._tcp.dc._msdcs.ad.example.com -Type SRV -Server dc03 -DnsOnly | Where-Object Type -eq 'SRV' | Select-Object NameTarget, Priority, Weight, Port, TTL | Format-Table -AutoSize
Get-DnsServerResourceRecord -ComputerName dc03 -ZoneName _msdcs.ad.example.com -Name _ldap._tcp.dc -RRType Srv |
    Where-Object { $_.RecordData.DomainName -eq 'dc03.ad.example.com.' } |
    Remove-DnsServerResourceRecord -ComputerName dc03 -ZoneName _msdcs.ad.example.com -Force
Resolve-DnsName _ldap._tcp.dc._msdcs.ad.example.com -Type SRV -Server dc03 -DnsOnly | Where-Object Type -eq 'SRV' | Select-Object NameTarget, Priority, Weight, Port, TTL | Format-Table -AutoSize
Select-String -Path "$env:SystemRoot\System32\Config\netlogon.dns" -Pattern '^_ldap\._tcp\.dc\._msdcs\.'

nltest /dsregdns
nltest /dsquerydns
(Resolve-DnsName _ldap._tcp.dc._msdcs.ad.example.com -Type SRV -Server dc03 -DnsOnly | Where-Object Type -eq 'SRV').Count
(Resolve-DnsName _ldap._tcp.dc._msdcs.ad.example.com -Type SRV -Server dc01 -DnsOnly | Where-Object Type -eq 'SRV').Count
```

<a id="ch05-screen-verify-05-03-a" name="ch05-screen-verify-05-03-a"></a>

![画面5-21a SRV を1件削除した後の DNS の応答と Netlogon.dns の行](../images/captures/VERIFY-05-03-a.png)

**画面5-21a**　SRV を1件削除した後の DNS の応答と Netlogon.dns の行

<a id="ch05-screen-verify-05-03-b" name="ch05-screen-verify-05-03-b"></a>

![画面5-21b nltest /dsregdns の実行と、再登録後の SRV の件数](../images/captures/VERIFY-05-03-b.png)

**画面5-21b**　nltest /dsregdns の実行と、再登録後の SRV の件数

`Netlogon.dns` と DNS の応答の違いは、DNS からレコードを1件消してみると確認できます。Osaka サイトの DC（`dc03`）の DNS サーバーから、`dc03` 自身の `_ldap._tcp.dc._msdcs` の SRV を1件削除すると（[画面5-21a](#ch05-screen-verify-05-03-a)）、削除前に返っていた `dc03`、`dc04`、`dc01`、`dc02` の4件（どれも優先度0、重み100、ポート389、TTL 600秒）が、`dc04`、`dc01`、`dc02` の3件になります。同じ時点で `dc03` の `Netlogon.dns` を検索すると、`dc03` の SRV の行はそのまま残っています。`Netlogon.dns` は DC が登録すべきレコードの一覧であり、DNS に今そのレコードがあるかどうかとは関係なく残ることがわかります。

続けて `dc03` で `nltest /dsregdns` を実行し、その直後から `dc03` の DNS サーバーと `dc01` の DNS サーバーに問い合わせて SRV の件数を数えたのが[画面5-21b](#ch05-screen-verify-05-03-b)です。`/dsregdns` は DC 固有の DNS レコードの再登録を要求するコマンドであり[[15]](#ch05-ref-15)、最後の行の `The command completed successfully` が実行完了を示します。その上の `Connection Status` 欄は、PDC エミュレーター以外の DC が PDC エミュレーターと結ぶセキュアチャネルの状態を示す項目であり[[22]](#ch05-ref-22)、DNS 登録の成否とは別です（この時点の `dc03` ではチャネルが未確立のため `1311 0x51f ERROR_NO_LOGON_SERVERS` が表示されています）。`dc03` の DNS サーバーはコマンド直後の最初の確認（21:10:43）で4件に戻り、`nltest /dsquerydns` でも直近の更新が成功したことを示します。一方、`dc01` の DNS サーバーは削除前から再登録後まで4件のままです。`dc03` での削除が `dc01` へ反映されるにはサイトリンクの複製間隔（15分）と DNS サーバーのディレクトリポーリング（既定180秒）を経る必要があるため、1台の DNS サーバーでの確認結果だけでは他サーバーの状態を断定できません。また、ACL などで動的更新自体が拒否される環境では再登録後も戻らないため、ゾーンの動的更新設定と該当 `dnsNode` の ACL を併せて確認します。

<a id="ch05-observe-site-selection" name="ch05-observe-site-selection"></a>

### 4.6 サブネット未登録時のサイト判定を確認する

自動サイトカバレッジとサブネット未登録時のサイト判定（[2.6節](#ch05-site-selection)）を、試験用サイトとサブネットの作成・削除によって確認します。

<a id="ch05-site-selection-4c91a87" name="ch05-site-selection-4c91a87"></a>

#### 4.6.1 サブネット未登録時のサイト判定

[2.6.1節](#ch05-site-selection-3e71a0f)と[2.6.2節](#ch05-site-selection-4810432)のサイト判定は、サブネット定義を一時的に削除し、削除前・削除中・復元後のクライアント側 `nltest` 出力と、DC 側の `netlogon.log`（`NO_CLIENT_SITE:`）およびイベント 5807を1回の手順として順に確認できます。サブネットの削除は該当アドレス帯の全端末のサイト判定を変えるため、試験用の環境に限って元のサイト対応（`Location`・`Description` を含む）を控えたうえで実行し、確認後すぐに `New-ADReplicationSubnet` で復元してください。

イベント 5807 は、DC でイベントビューアー（`eventvwr.msc`）を起動し、`Windows Logs` → `System`（Windows ログ → システム）を開いて、右ペインの `Filter Current Log...`（現在のログをフィルター）からイベントソース `NETLOGON`、イベント ID `5807` を指定して確認してください。

```powershell
# 1. クライアント側：削除前のサイト名とDC探索の確認
nltest /dsgetdc:ad.example.com /force
nltest /dsgetsite

# 2. DC側：削除前のサブネット確認（Location・Descriptionがあれば控えておく）と一時削除
Get-ADReplicationSubnet -Server dc04 -Filter * -Properties * | Select-Object Name,Site,Location,Description,whenCreated | Format-Table -Auto
Get-ADReplicationSubnet -Server dc04 -Identity '10.10.10.0/24' -Properties * |
    Format-List Name,DistinguishedName,siteObject,Location,Description
Remove-ADReplicationSubnet -Server dc04 -Identity '10.10.10.0/24' -Confirm:$false

# 3. クライアント側：サブネット未登録時の探索
nltest /dsgetdc:ad.example.com /force
nltest /dsgetsite

# 4. DC側（直前のクライアント側nltest /dsgetdcが返した応答先DC。画面5-23bの例ではdc02）：netlogon.logのNO_CLIENT_SITEとイベント 5807を確認し、サブネットを復元（削除前にLocation・Descriptionがあった場合は-Location・-Descriptionで引き継ぐ）
Select-String -Path '\\dc02\c$\Windows\debug\netlogon.log' -Pattern 'NO_CLIENT_SITE' | Select-Object -Last 5
eventvwr.msc
New-ADReplicationSubnet -Server dc04 -Name '10.10.10.0/24' -Site 'Default-First-Site-Name'

# 5. クライアント側：復元後の再確認
nltest /dsgetdc:ad.example.com /force
nltest /dsgetsite
```

<a id="ch05-screen-verify-05-05-a" name="ch05-screen-verify-05-05-a"></a>

![画面5-22a 変更前のサブネットの一覧](../images/captures/VERIFY-05-05-a.png)

**画面5-22a**　変更前のサブネットの一覧

<a id="ch05-screen-verify-05-05-b" name="ch05-screen-verify-05-05-b"></a>

![画面5-22b サブネットがあるときの nltest の結果](../images/captures/VERIFY-05-05-b.png)

**画面5-22b**　サブネットがあるときの nltest の結果

<a id="ch05-screen-verify-05-05-c" name="ch05-screen-verify-05-05-c"></a>

![画面5-22c サブネットを削除した直後の結果](../images/captures/VERIFY-05-05-c.png)

**画面5-22c**　サブネットを削除した直後の結果

<a id="ch05-screen-verify-05-05-d" name="ch05-screen-verify-05-05-d"></a>

![画面5-22d 数分後に別のサイトの DC が返った結果](../images/captures/VERIFY-05-05-d.png)

**画面5-22d**　数分後に別のサイトの DC が返った結果

サブネットを削除したときにクライアントのサイトと選ばれる DC がどう変わるかを、`nltest` で見たのが[画面5-22a](#ch05-screen-verify-05-05-a)から[画面5-22d](#ch05-screen-verify-05-05-d)です。この画面の例には、`DC01` と `DC02` があるサイト `Default-First-Site-Name` と、`DC03` と `RODC01` がある拠点のサイト `Osaka` があります。Active Directory サイトとサービス（`dssite.msc`）で Subnets を開くと（[画面5-22a](#ch05-screen-verify-05-05-a)）、`10.10.10.0/24` が `Default-First-Site-Name` に、`10.10.10.13/32` と `10.10.10.14/32`（`DC03` と `RODC01` のアドレス）が `Osaka` に対応付けられています。`10.10.10.0/24` にあるコンピューターで `nltest /dsgetdc /force` と `nltest /dsgetsite` を実行すると（[画面5-22b](#ch05-screen-verify-05-05-b)）、`DC01` が返り、`Dc Site Name` と `Our Site Name` はどちらも `Default-First-Site-Name` で、`Flags` に `CLOSE_SITE` があります。`CLOSE_SITE` は、返された DC がクライアントと同じサイトにあることを示します[[13]](#ch05-ref-13)。

この `10.10.10.0/24` のサブネットを `Remove-ADReplicationSubnet` で削除すると、約1分後には（[画面5-22c](#ch05-screen-verify-05-05-c)）、返る DC は `DC01` のままですが、`Our Site Name` の行と `CLOSE_SITE` がなくなり、`nltest /dsgetsite` は `ERROR_NO_SITENAME`（`0x77f`）で失敗します。クライアントのアドレスに合うサブネットがないので、クライアントのサイト名は空になり[[13]](#ch05-ref-13)、`DC01` も「同じサイトの DC」ではなくなりました。さらに時間が経過した後の再探索（[画面5-22d](#ch05-screen-verify-05-05-d)）では、返る DC が別サイト `Osaka` の `DC03` に変わり、`Our Site Name` も `Osaka` になっています。この画面だけからは、このクライアントのアドレスがどのサブネット定義に対応したかを読み取れないため、画面5-22c の状態との関係は断定できません。同じサブネットを `New-ADReplicationSubnet` で作り直すと、十数秒で `Default-First-Site-Name` と `CLOSE_SITE` が元に戻ります。

クライアントの IP アドレスに対応するサブネットがない場合、DC はクライアントのサイトを返せませんが、探索そのものは失敗しません。クライアントはサイトを決められないまま、見つかった DC を使います。認証は拒否されないので、利用者は普通にログオンでき、問題に気付きにくいです。気付くきっかけは、遠い DC を使うことによる遅さや WAN の使用量の偏りと、DC の側に残る記録です。DC は、サブネットに対応しないクライアントからの接続を `%SystemRoot%\debug\netlogon.log` に `NO_CLIENT_SITE:` の行として記録し、その件数をまとめて System ログの NETLOGON のイベント 5807 で知らせます（[画面5-23c](#ch05-screen-verify-05-08-c)）。また、対応するサブネットがないとき、DC はクライアントの名前を解決して、サブネットに対応する別のアドレスがないかを探します。クライアントは複数のアドレスを持ちうるからです。この名前解決には時間がかかることがあり、そうしたクライアントが多いと、LDAP ping を待つ間に DC の処理の枠がふさがり、LDAP や Kerberos の応答まで遅れることがあります[[18]](#ch05-ref-18)。

サブネット削除から再作成までの挙動の変化を時系列で[図5-22](#figure-05-dns-ad-17)に示します。

<a id="figure-05-dns-ad-17" name="figure-05-dns-ad-17"></a>

![図5-22 サブネットを削除したときの変化](../images/05-dns-ad-17.png)

**図5-22**　サブネットを削除したときの変化

[図5-22](#figure-05-dns-ad-17)のとおり、サブネット削除前は自サイトの DC（`DC01`）が選ばれ、応答にサイト名と CLOSE_SITE が含まれます。削除から約1分後にはサイト名と CLOSE_SITE が消えます。その後の再探索で、別サイト Osaka の DC（`DC03`）が返った例があります。サブネットを作り直すと十数秒で元の状態に戻ります。サブネットがない間は、DC 側に `netlogon.log` の NO_CLIENT_SITE の行とイベント 5807 が記録されます。続く[画面5-23a](#ch05-screen-verify-05-08-a)から[画面5-23e](#ch05-screen-verify-05-08-f)は、上の手順における PowerShell でのサブネット削除・復元操作と DC 側のログ記録を実機で確かめた結果です。

<a id="ch05-screen-verify-05-08-a" name="ch05-screen-verify-05-08-a"></a>

![画面5-23a サブネットの属性と、削除の操作](../images/captures/VERIFY-05-08-a.png)

**画面5-23a**　サブネットの属性と、削除の操作

<a id="ch05-screen-verify-05-08-b" name="ch05-screen-verify-05-08-b"></a>

![画面5-23b サブネットがない間のクライアントの探索の結果](../images/captures/VERIFY-05-08-b.png)

**画面5-23b**　サブネットがない間のクライアントの探索の結果

<a id="ch05-screen-verify-05-08-c" name="ch05-screen-verify-05-08-c"></a>

![画面5-23c System ログの NETLOGON イベント 5807 のプロパティ](../images/captures/VERIFY-05-08-c.png)

**画面5-23c**　System ログの NETLOGON イベント 5807 のプロパティ

<a id="ch05-screen-verify-05-08-d" name="ch05-screen-verify-05-08-d"></a>

[画面5-23c](#ch05-screen-verify-05-08-c)で表示されるイベント 5807 の内容と読み方は次の表のとおりです。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 | `System` | OS とサービス（Netlogon など）の運用ログ |
| ソース | `NETLOGON` | DC の Netlogon サービスによる記録 |
| イベント ID | `5807` | サブネット未定義のクライアントからの接続件数を集計して警告するイベント |
| レベル / タスク | `Warning` / `None` | 認証自体は止まらないが、遠い DC が選ばれ得る構成不備を示す警告 |
| 主な内容 | `During the past 4.22 hours there have been 4 connections...`。`%SystemRoot%\debug\netlogon.log` で `NO_CLIENT_SITE:` を検索すると1語目がクライアント名、2語目が IP アドレスと案内される | 未登録のアドレス帯を特定し、AD サイトとサービスでサブネットオブジェクトを作成する根拠になる |

<a id="ch05-screen-verify-05-08-e" name="ch05-screen-verify-05-08-e"></a>

![画面5-23d サブネットを作り直した後のクライアントの探索の結果](../images/captures/VERIFY-05-08-e.png)

**画面5-23d**　サブネットを作り直した後のクライアントの探索の結果

<a id="ch05-screen-verify-05-08-f" name="ch05-screen-verify-05-08-f"></a>

![画面5-23e 作り直した後の netlogon.log とサブネットの一覧](../images/captures/VERIFY-05-08-f.png)

**画面5-23e**　作り直した後の netlogon.log とサブネットの一覧

サブネットがない間のクライアント探索と DC の記録、その後のサイト判定の回復を、`10.10.10.0/24` を一時的に消して確かめたのが[画面5-23a](#ch05-screen-verify-05-08-a)から[画面5-23e](#ch05-screen-verify-05-08-f)です。[画面5-23a](#ch05-screen-verify-05-08-a)は、削除前のサブネットの一覧と属性、`Remove-ADReplicationSubnet` による削除、削除後の一覧を続けて表示したものです。削除前は `10.10.10.0/24` が `Default-First-Site-Name` に対応付けられ、`Location` と `Description` は空です。削除後の一覧には、`Osaka` の2件（`10.10.10.13/32` と `10.10.10.14/32`）だけが残ります。サブネットはフォレスト全体に適用されるので、試すときは、サブネットを消している時間を数分にとどめ、すぐに作り直してください。

削除の約2分後（20:44）に、`10.10.10.0/24` にあるクライアント端末（`client01`、`10.10.10.190`）で `nltest /dsgetdc /force` を実行すると（[画面5-23b](#ch05-screen-verify-05-08-b)）、`DC02` が返ります。`Dc Site Name` は `Default-First-Site-Name` ですが、`Our Site Name` の行と `Flags` の `CLOSE_SITE` はなく、続けて実行した `nltest /dsgetsite` は `ERROR_NO_SITENAME`（`0x77f`）で失敗します。クライアントのアドレスに合うサブネットがないので、DC はクライアントのサイトを決められません。それでも探索そのものは成功して DC が返るので、利用者の側からは異常が見えません。[画面5-22d](#ch05-screen-verify-05-05-d)のように、再探索で返る DC がほかのサイトの DC に変わった例もあります。

DC は、サブネットに対応しないクライアントからの接続を `%SystemRoot%\debug\netlogon.log` に `MM/DD HH:MM:SS [スレッド] <ドメイン短名>: NO_CLIENT_SITE: <クライアント名> <IPアドレス>` の形式で記録し、さらに一定時間ごとの接続件数を System ログの NETLOGON イベント 5807 でまとめて警告します。[画面5-23c](#ch05-screen-verify-05-08-c)は、1台目の DC（`DC01`）で記録されたイベント 5807 のプロパティです。全般タブには「過去4.22時間にサイト未定義のクライアントから4件の接続があった」「遠くの DC にも接続し得る」「`netlogon.log` で `NO_CLIENT_SITE:` を探し、対象 IP 帯をカバーするサブネットを作成せよ」という案内と、ログの上限サイズ設定（`LogFileMaxSize`、既定20,000,000バイト）が表示されています。

`New-ADReplicationSubnet` で同じ `10.10.10.0/24` を `Default-First-Site-Name` に対応付けて作り直した後、20:47 に同じ探索を実行すると（[画面5-23d](#ch05-screen-verify-05-08-e)）、`DC01` が返り、`Our Site Name` が `Default-First-Site-Name` に戻って `CLOSE_SITE` も付き、`nltest /dsgetsite` もサイト名を返します。そのあと（20:48）に `DC02` の `netlogon.log` を読み直すと（[画面5-23e](#ch05-screen-verify-05-08-f)）、`CLIENT01` の最後の行は削除中の20:44:22 のまま止まっています。[画面5-23e](#ch05-screen-verify-05-08-f)の後半は作り直したサブネットの属性で、`siteObject` は削除前と同じ `Default-First-Site-Name`、`Location` と `Description` も空のままです（作り直した別オブジェクトのため、`ObjectGUID` と `whenCreated` は[画面5-23a](#ch05-screen-verify-05-08-a)と変わります）。

サブネット登録の有無によってクライアントの探索結果と DC の記録がどう変わるかをまとめます。

| サブネットの状態 | `nltest /dsgetdc /force` の応答 | `nltest /dsgetsite` | DC 側の記録（`netlogon.log` / System ログ） |
|---|---|---|---|
| 登録あり（削除前・復元後） | `Our Site Name` と `CLOSE_SITE` が付き、自サイトの DC が返る（[画面5-22b](#ch05-screen-verify-05-05-b)・[画面5-23d](#ch05-screen-verify-05-08-e)） | `Default-First-Site-Name` が返る | 新たな `NO_CLIENT_SITE:` やイベント 5807 は増えない |
| 未登録（一時削除中） | `Our Site Name` と `CLOSE_SITE` が消え（[画面5-22c](#ch05-screen-verify-05-05-c)・[画面5-23b](#ch05-screen-verify-05-08-b)）、別サイトの DC が返り得る（[画面5-22d](#ch05-screen-verify-05-05-d)） | サイト未判定時は `ERROR_NO_SITENAME`（`0x77f`）で失敗（[画面5-22c](#ch05-screen-verify-05-05-c)・[画面5-23b](#ch05-screen-verify-05-08-b)） | `netlogon.log` に `NO_CLIENT_SITE:` が追記され、System ログにイベント `5807` が記録される（[画面5-23c](#ch05-screen-verify-05-08-c)） |

この例では、サイトを判定できないクライアントの探索が成功していても、応答した DC（`DC02`）の `netlogon.log` に `NO_CLIENT_SITE:` の行が残ります。イベント 5807 は、サブネットに対応しないクライアントからの接続件数をまとめて警告するイベントとして System ログに記録されます。サブネットに対応しないクライアントは、利用者の側に異常が見えなくても、DC の `netlogon.log` やイベントビューアーのイベント 5807 から見つけられます。

<a id="ch05-diagnosis" name="ch05-diagnosis"></a>

### 4.7 DC 探索の障害箇所を確認する

DC が見つからない、遠い DC が使われるといった障害は、登録、複製、探索、サイトの判定、その後の接続のどこで起きても、利用者には似た症状として見えます。原因を特定するには、状態を変えない読み取りコマンドを使い、症状から段階を絞り込んで DNS 応答、LDAP ping、複製用の名前を順に切り分けます。

<a id="ch05-diagnosis-b690e3a" name="ch05-diagnosis-b690e3a"></a>

#### 4.7.1 読み取りの確認から始める

障害を調べるときは、まず環境を変えない読み取りの操作から始めます。読み取りなら、調べている間に状態を変えてしまい、原因がわからなくなることがありません。次の例は、DNS クライアントのコマンドレットとリモートサーバー管理ツール（RSAT）の Active Directory モジュールを使える端末で、DC の SRV、DC のアドレス、フォレストとドメインの情報を順に読みます。表示される値は環境によって変わります。[[4]](#ch05-ref-4)

```powershell
Resolve-DnsName -Name '_ldap._tcp.dc._msdcs.ad.example.com' -Type SRV
Resolve-DnsName -Name 'dc01.ad.example.com' -Type A
Get-ADForest | Format-List GlobalCatalogs, Sites
Get-ADDomain | Format-List DNSRoot, NetBIOSName, PDCEmulator, ReplicaDirectoryServers
```

<a id="ch05-screen-verify-05-06-a" name="ch05-screen-verify-05-06-a"></a>

![画面5-24a SRV と DC のアドレスの問い合わせ](../images/captures/VERIFY-05-06-a.png)

**画面5-24a**　SRV と DC のアドレスの問い合わせ

上のコード例を実行すると、[画面5-24a](#ch05-screen-verify-05-06-a)と[画面5-24b](#ch05-screen-verify-05-06-b)のように表示されます。[画面5-24a](#ch05-screen-verify-05-06-a)では、`_ldap._tcp.dc._msdcs` の SRV として `dc01` と `dc02` の2件が返り（この画面の時点では、書き込み可能な DC は2台です）、どちらも Priority が0、Weight が100、Port が389 です。DNS サーバーは、SRV の対象のホストの A レコードも応答の追加セクション（`Section` が `Additional`）に入れて返しており、`dc01` が `10.10.10.11`、`dc02` が `10.10.10.12` です。`dc01` の A を直接照会しても、同じ `10.10.10.11` になります。

<a id="ch05-screen-verify-05-06-b" name="ch05-screen-verify-05-06-b"></a>

![画面5-24b フォレストとドメインが持つ DC の一覧](../images/captures/VERIFY-05-06-b.png)

**画面5-24b**　フォレストとドメインが持つ DC の一覧

[画面5-24b](#ch05-screen-verify-05-06-b)では、`Get-ADForest` の `GlobalCatalogs` と `Get-ADDomain` の `ReplicaDirectoryServers` がどちらも `DC01` と `DC02` で、`PDCEmulator` は `DC01` です。SRV の対象の2台が、その時点で AD DS が持つ DC の一覧と一致しているので、DNS のレコードとディレクトリの実体がそろっていることがわかります。撤去した DC のレコードが残っていれば、SRV の対象にだけその DC が現れます。問い合わせる DNS サーバーによって結果が違うなら、複製が届いていないか、DNS サーバーが別のゾーンを参照しています。

このように照らし合わせるのは、SRV の件数が合っているだけでは正常とはいえないからです。件数が同じでも、対象が撤去した DC に入れ替わっている、ポートが違う、サイト限定の名前が欠けている、問い合わせ先の DNS サーバーによって内容が違う、ということがあり得ます。IPv6 を使う環境では、A だけでなく AAAA も見る必要があります。クライアントが IPv6 のアドレスを選んで接続すれば、AAAA が古いだけで接続に失敗するからです（[4.7.7節](#ch05-diagnosis-ba54c23)）。ここまでがそろって初めて、IP の到達性、サービスの待ち受け、証明書、認証、LDAP のポリシーといった次の段階を調べる意味があります。

ここで使う読み取りのコマンドは環境を変えませんが、どこに、どの範囲で、どれだけ問い合わせるかは、実行する人が選ぶ必要があります。多数のレコードをすべての DNS サーバーに繰り返し問い合わせたり、すべてのクライアントのキャッシュを同時に消したりすると、それ自体が DNS サーバーや DC の負荷になります。必要な機能の名前に絞って比べ、どの層の差が原因かを先に確かめるほうが、負荷も少なく、原因にも早くたどり着きます。

<a id="ch05-diagnosis-0d08fca" name="ch05-diagnosis-0d08fca"></a>

#### 4.7.2 診断に使うコマンドとログ

次のコマンドとログは、どの段階までが成功し、どこから失敗しているかを見分けるための観測点です。

DC Locator の結果を見るには `nltest` を使います。`nltest /dsgetdc:<ドメイン名>` は DC Locator を呼び出して、選ばれた DC、そのサイト、フラグを表示します。`/force` を付けると、キャッシュにある DC を使わずに探し直させます（[4.6.1節](#ch05-site-selection-4c91a87)）。`nltest /dsgetsite` は、クライアント自身のサイト名を表示します。DC の側では、`nltest /dsgetsitecov` がその DC のカバーしているサイトを（[2.6.5節](#ch05-site-selection-924889b)）、`nltest /dsquerydns` が DC 固有のレコードの最後の更新の状態を示します。`nltest /dsregdns` と `nltest /dsderegdns` は、登録と登録解除をやり直させます（[2.4.6節](#ch05-netlogon-registration-6357939)、[2.4.8節](#ch05-netlogon-registration-eb4b33d)）[[15]](#ch05-ref-15)。

DNS の側をまとめて調べるには、`dcdiag /test:dns` を使います。このテストは `dcdiag` の既定のテストには含まれないので、明示して指定します。`/DnsBasic` は接続性、DNS クライアントの設定、サービスの稼働、ゾーンの存在を、`/DnsDelegation` は委任を、`/DnsDynamicUpdate` は AD のゾーンで動的更新が有効かどうかを、`/DnsRecordRegistration` は A、CNAME、SRV のレコードが登録されているかを調べます。何も指定しなければ、インターネットの名前の解決を除くすべてのテストを行う `/DnsAll` になります。`/s:` で対象の DC を、`/e:` でフォレストのすべての DC を指定できます[[20]](#ch05-ref-20)。

Netlogon の動作をさらに細かく見るには、デバッグログを有効にします。`nltest /dbflag:0x2080ffff` を実行すると、Netlogon は `%windir%\debug\netlogon.log` に、DC Locator の処理を含む詳しい記録を書きます。4.6.1節の `NO_CLIENT_SITE:` の行も、このファイルに書かれます。ログのファイルは既定で20MB に達すると `Netlogon.bak` に名前を変えて新しく作り直されます。有効にする前に `HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` の `DBFlag` の現在値を控えておき、記録が必要な期間だけ有効にしたあと、調べ終わったら控えておいた元の値（未設定または `0` だった場合は `nltest /dbflag:0x0`）で元に戻してください[[21]](#ch05-ref-21)。

ドメインコントローラーの管理者 PowerShell でこれらの診断コマンドをまとめて実行する例は次のとおりです。

```powershell
# ドメインコントローラーの管理者PowerShellでDNS登録・サイトカバレッジ・DNS診断を一括確認
nltest /dsquerydns
nltest /dsgetsitecov
dcdiag /test:dns /s:dc01.ad.example.com /DnsBasic /DnsDelegation /DnsDynamicUpdate /DnsRecordRegistration
```

<a id="ch05-diagnosis-69a7c1c" name="ch05-diagnosis-69a7c1c"></a>

#### 4.7.3 症状から仮説を立てる

症状ごとに、最初に立てる仮説と、それを確かめる材料を次の表にまとめます。どの症状も、DNS の登録の問題とその後の段階の問題のどちらでも起こりうるので、表の材料を見て段階を絞り込みます。

|症状|最初に分ける原因の候補|どう確かめるか|
|---|---|---|
|新規 DC だけが見つからない|DC が登録していないのか、登録が問い合わせ先に届いていないのか、またはクライアントが以前の DC キャッシュ（既定12時間）を使っているのかを分けます。 |DC が登録するレコードと複数の権威 DNS サーバーの応答を照合し、クライアントでは `nltest /dsgetdc /force` で再探索の結果を比べます。 |
|別の拠点の DC ばかりが選ばれる|サイトの割り当てがないのか、サイト向けの SRV が合っていないのかを分けます。 |クライアント IP とサブネットの対応を調べ、探索結果のサイト名と照合します。 |
|DNS サーバーを替えると解決する|ゾーンの複製範囲や委任先が一致しているかを確認します。 |各 DNS サーバーで、ゾーンの格納先、複製状態、委任先を比べます。 |
|短い名前だけで失敗する|短い名前と DNS 名の対応付けがないのか、以前の探索方式に依存しているのかを分けます。 |完全修飾名での結果と比べ、Windows Server 2025 で実際に適用されているポリシーを確認します。 |
|LDAP に接続した後で失敗する|署名や TLS の条件が合っているか、認証やアクセス許可の段階で失敗していないかを確認します。 |バインドのエラーと、接続先の LDAP のセキュリティイベントを照合します。 |
|撤去した DC が候補に残る|古い応答がキャッシュに残っているのか、権威 DNS にレコードが残っているのかを分けます。 |権威 DNS の応答と、クライアントが参照する DNS の応答を比べます。 |

原因がわからないうちに、レコードをすべて削除する、何度も再登録する、全サイトのカバレッジを変える、といった修復から始めると、問題が一時的に消えても原因が残ります。たとえば更新の権限がない、あるいは複製が止まっているなら、再登録したレコードもまた古くなるか、別の DNS サーバーには届きません。再登録を繰り返すことで、かえってこうした原因が見えにくくなります。DNS が健全であることは、登録、権威 DNS の応答、複製、Locator による選択、その後のサービスの利用がそれぞれ成功していることで確かめられます。

クライアント端末の PowerShell で、サイトと DC キャッシュを表示し、強制再探索の結果と比べます。

```powershell
nltest /dsgetsite
nltest /dsgetdc:ad.example.com
nltest /dsgetdc:ad.example.com /force
```

<a id="ch05-diagnosis-491ba5f" name="ch05-diagnosis-491ba5f"></a>

#### 4.7.4 DNS の応答の種類

「DNS で名前を解決できない」という症状には、意味の違う複数の応答が含まれます。`NXDOMAIN` は問い合わせた名前そのものが未登録である応答、`NOERROR`（回答なし）は名前が存在するものの指定したレコード種別が未登録である応答です。また、`SERVFAIL` はサーバーが解決処理の途中で失敗したことを、タイムアウトは応答自体が到達しなかったことを示します。DC 探索では、SRV 名の欠落、対象ホストの A/AAAA 欠落、権威サーバーへの到達不能、委任先の不整合、古いキャッシュといった原因がそれぞれ異なる応答として現れるため、応答種別から原因を絞り込めます。

小さな A レコードの問い合わせは成功するのに、対象の多い SRV の問い合わせだけが失敗するなら、53/TCP の経路の遮断を疑います（[2.8.3節](#ch05-ports-and-protection-7235bca)）。

レコードを追加する前に問い合わせた結果が負のキャッシュに残っていると、権威 DNS サーバーに新しいレコードがあっても、再帰 DNS サーバーは「ない」と答え続けます。負のキャッシュの範囲と寿命は[第6章 2.4.5節](06-dns.md#ch06-recursion-cache-f5f0367)で扱うので、負の TTL と、どのサーバーがキャッシュしているかを調べます。

クライアント端末または管理端末の PowerShell で、TCP 53 での SRV 解決と未登録名の応答（`NXDOMAIN`）を確かめる確認コマンドの例は次のとおりです。

```powershell
Resolve-DnsName _ldap._tcp.dc._msdcs.ad.example.com -Type SRV -DnsOnly -TcpOnly
Resolve-DnsName nonexistent.ad.example.com. -Type A -DnsOnly
```

<a id="ch05-diagnosis-b4c3957" name="ch05-diagnosis-b4c3957"></a>

#### 4.7.5 LDAP ping と通常の LDAP

UDP の LDAP ping は、発見の段階で DC が応答できるかと、その機能を確かめるためのものです。TCP の LDAP は、バインドや検索をする利用の段階で使います。UDP の応答がないときは、DC が止まっている場合のほか、ファイアウォール、NAT、応答の大きさや経路による欠落なども原因になり得ます。TCP で接続できることを確かめても、UDP の経路を確かめたことにはなりません。

UDP 389遮断の前後で、試験用のクライアントから実行する確認コマンドの例は次のとおりです。`/force` を付けると、クライアントの Netlogon はキャッシュ済みの探索結果を使わずに DC を探し直します。送信ファイアウォール規則を追加している間はその端末からの DC 探索がすべて失敗するため、必ず試験用の端末だけで実行し、確認直後に規則を削除してください。

```powershell
nltest /dsgetdc:ad.example.com /force
New-NetFirewallRule -DisplayName 'Test-Block-UDP389' -Direction Outbound -Protocol UDP -RemotePort 389 -Action Block
ipconfig /flushdns | Out-Null
nltest /dsgetdc:ad.example.com /force
Test-Connection dc01.ad.example.com -Count 1 -Quiet
Test-NetConnection dc01.ad.example.com -Port 389
Remove-NetFirewallRule -DisplayName 'Test-Block-UDP389'
nltest /dsgetdc:ad.example.com /force
```

<a id="ch05-screen-verify-05-10-a" name="ch05-screen-verify-05-10-a"></a>

![画面5-25a 遮断前の nltest と送信規則の作成](../images/captures/VERIFY-05-10-a.png)

**画面5-25a**　遮断前の nltest と送信規則の作成

<a id="ch05-screen-verify-05-10-b" name="ch05-screen-verify-05-10-b"></a>

![画面5-25b UDP 389 を遮断したときの結果](../images/captures/VERIFY-05-10-b.png)

**画面5-25b**　UDP 389 を遮断したときの結果

<a id="ch05-screen-verify-05-10-c" name="ch05-screen-verify-05-10-c"></a>

![画面5-25c 規則を削除した後の結果](../images/captures/VERIFY-05-10-c.png)

**画面5-25c**　規則を削除した後の結果

クライアントの Windows ファイアウォールで UDP 389 の送信だけを遮断し、その前後で `nltest /dsgetdc` を実行すると、[画面5-25a](#ch05-screen-verify-05-10-a)から[画面5-25c](#ch05-screen-verify-05-10-c)のようになります（規則の作成と削除には管理者の PowerShell が要ります）。遮断する前の `nltest /dsgetdc` は `DC01`（`10.10.10.11`）を返して成功し、続けて `New-NetFirewallRule` で、リモートポートが UDP 389 の送信を遮断する規則を作っています（[画面5-25a](#ch05-screen-verify-05-10-a)）。DNS のキャッシュを消してから同じ `nltest` を実行すると、`ERROR_NO_SUCH_DOMAIN`（`Status = 1355 0x54b`）で失敗します（[画面5-25b](#ch05-screen-verify-05-10-b)）。このとき、同じ `dc01` への `Test-Connection`（ICMP）には応答があり、`Test-NetConnection -Port 389` の `TcpTestSucceeded` も `True` です。規則を `Remove-NetFirewallRule` で消すと、`nltest` は再び成功します（[画面5-25c](#ch05-screen-verify-05-10-c)。このときは `DC02` が返りましたが、どちらの DC も候補なので、返る DC が入れ替わっただけです）。DNS の SRV は変えていないので、ICMP や TCP 389 は応答するのに DC の探索だけが失敗した原因は、発見の段階の UDP の応答にあります。DC の探索が成功するかどうかは、TCP の LDAP に接続できるかでは判断できないことがわかります。エラーの表示は OS のバージョンや構成によって変わり得ます。この規則はそのクライアントからすべての DC を探せなくするため、必ず試験用の環境に限って試してください。

UDP 389 だけを遮断したときの各通信の成否を[図5-23](#figure-05-dns-ad-23)に示します。

<a id="figure-05-dns-ad-23" name="figure-05-dns-ad-23"></a>

![図5-23 UDP 389だけを遮断したときの探索](../images/05-dns-ad-23.png)

**図5-23**　UDP 389だけを遮断したときの探索

[図5-23](#figure-05-dns-ad-23)のとおり、クライアントで UDP 389 の送信だけを遮断すると、ICMP や TCP 389 の通信は接続先の DC（`dc01`）へ届いて応答が返る一方、UDP 389 を使う LDAP ping だけがファイアウォールの送信規則で止まります。その結果、DNS や TCP 接続が成功していても `nltest /dsgetdc` による探索は失敗します。

TCP の LDAP 接続は通るのにバインドで失敗する場合は、認証や保護の条件に原因があります。調べる対象は、SPN、時刻、資格情報、TLS 証明書、署名や暗号化の交渉、チャネルバインディングトークン（[CBT](../GLOSSARY.md#term-ldap-channel-binding)）、実際に適用されている[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）です。DNS が返した候補の名前と、バインドのときにクライアントが使う相手の名前が違う別名の構成では、SPN や証明書の名前が合わずに失敗することもあります。2025 で LDAP の保護の条件が変わったことによる失敗を、DNS ゾーンの破損と取り違えると、DNS を直しても解決しません。

**UDP 389 遮断の前後で変わる動作の比較**

| UDP 389（LDAP ping）の状態 | `nltest /dsgetdc /force` の結果 | TCP 389（通常の LDAP）の疎通 | 画面と切り分けのポイント |
|---|---|---|---|
| 許可（遮断前・通常） | 候補 DC が返り探索成功 | 通る | [画面5-25a](#ch05-screen-verify-05-10-a)。DNS 解決と LDAP ping の両方が成立 |
| 遮断（送信ブロック ON） | `ERROR_NO_SUCH_DOMAIN`（1355）で失敗 | 通る | [画面5-25b](#ch05-screen-verify-05-10-b)。TCP 389 が通っていても UDP 389 が止まると探索に失敗する |
| 解除（ブロック規則を削除後） | 再び候補 DC が返り探索成功 | 通る | [画面5-25c](#ch05-screen-verify-05-10-c)。規則解除で直ちに探索が回復する |

<a id="ch05-diagnosis-dc48fb6" name="ch05-diagnosis-dc48fb6"></a>

#### 4.7.6 複製でだけ失敗する名前

利用者のログオンが正常でも、DSA GUID の CNAME がない、または古いと、複製の名前解決に失敗します。ログオンで使う汎用の `_ldap._tcp.dc._msdcs` が解決できても、複製の相手ごとの GUID の名前が解決できるとは限らないからです。GUID の名前で相手に接続する `repadmin /syncall` は `1722` で失敗し、`dcdiag /test:Connectivity` も失敗します。DC 自身が行う定期の複製は、相手の FQDN や NetBIOS 名に切り替えて続きますが、切り替えたことが Directory Service ログのイベント 2088 として記録されます。CNAME と相手のホストの A/AAAA の両方を解決できないと、複製はエラー 8524 で止まり、イベント 2087 が記録されます[[25]](#ch05-ref-25)。複製が失敗したときは、複製のログやエラーで相手の DSA を確かめ、その GUID の名前からホスト名、アドレスへと順にたどります（[画面5-4](#ch05-screen-verify-05-01)）。

複製が正常でも、サイト限定の SRV の広告が足りなければ、クライアントは遠い DC を選びます。複製が成功することと、クライアントが最寄りの DC を選べることは、別の確認の項目です。そのため、DNS の確認は1台のホストの名前を解決するだけでは足りず、使う機能ごとの名前の集合（複製なら GUID の CNAME、ログオンならサイト限定と汎用の SRV、GC ならフォレスト名の GC のレコード）について行う必要があります。

書き込み可能 DC（例では `dc01`）上の管理者 PowerShell で、各 DC の DSA GUID に対応する `_msdcs` の CNAME 解決を確かめる確認コマンドの例は次のとおりです。

```powershell
$forest = (Get-ADForest).RootDomain
Get-ADDomainController -Filter * | ForEach-Object {
  $dsa = (Get-ADObject -Identity $_.NTDSSettingsObjectDN).ObjectGUID
  Resolve-DnsName "$dsa._msdcs.$forest" -Type CNAME -DnsOnly |
    Where-Object Type -eq 'CNAME' |
    Select-Object Name, NameHost
}
```

DSA GUID の CNAME だけが失われたときに、通常のホスト名解決や LDAP は通りつつ、GUID の名前で接続する `dcdiag` と `repadmin /syncall` だけが失敗する挙動と、`nltest /dsregdns` による再登録と回復を試験用の環境で確かめます。対象 DC の CNAME レコードだけを一時的に削除するため、確認後は必ず `nltest /Server:dc02 /dsregdns` で再登録し、DNS キャッシュを消去したうえで `dcdiag` と `repadmin /syncall` の回復まで見届けます。

```powershell
# 試験用の書き込み可能DC（dc01）上の管理者PowerShellで実行
Import-Module ActiveDirectory, DnsServer
$dom = 'ad.example.com'
$dn  = (Get-ADDomain).DistinguishedName
$z   = "_msdcs.$dom"
$g   = (Get-ADObject "CN=NTDS Settings,CN=DC02,CN=Servers,CN=Default-First-Site-Name,CN=Sites,CN=Configuration,$dn" -Properties objectGUID).objectGUID.ToString()
$testRepl = {
  dcdiag /s:dc02 /test:Connectivity | Select-String 'could not be resolved|passed test|failed test'
  repadmin /syncall dc01 $dn | Select-String 'CALLBACK MESSAGE: (Error contacting|SyncAll Finished)'
}

# [1] 削除前：DSA GUID CNAMEの存在と接続・複製成功を確認
Get-DnsServerResourceRecord -ZoneName $z -Name $g -RRType CNAME |
  Select-Object HostName, @{n='Alias';e={$_.RecordData.HostNameAlias}} | Format-List
& $testRepl

try {
  # [2] 該当CNAMEだけを削除してキャッシュを消去し、名前解決・複製エラー（1722）を確認
  'dc01','dc02' | ForEach-Object {
    Remove-DnsServerResourceRecord -ComputerName $_ -ZoneName $z -Name $g -RRType CNAME -Force
  }
  Clear-DnsServerCache -Force
  ipconfig /flushdns | Out-Null
  nslookup "$g.$z" dc01 2>&1 | Select-String 'Non-existent|Name:|Address:'
  & $testRepl

  # [3] 同じdc02でも通常のAレコード解決とLDAP応答は継続していることを確認
  (Resolve-DnsName "dc02.$dom" -Type A -Server dc01).IPAddress
  (Get-ADDomainController -Server "dc02.$dom").HostName
} finally {
  # [4] 回復：dc02でnltest /dsregdnsを実行し、CNAMEがなければ追加して、接続・複製の回復を確認
  nltest /Server:dc02 /dsregdns | Select-String 'Status|completed'
  Start-Sleep 5
  if (-not (Get-DnsServerResourceRecord -ComputerName dc01 -ZoneName $z -Name $g -RRType CNAME -ErrorAction SilentlyContinue)) {
    Add-DnsServerResourceRecordCName -ComputerName dc01 -ZoneName $z -Name $g -HostNameAlias "dc02.$dom"
  }
  Clear-DnsServerCache -Force
  ipconfig /flushdns | Out-Null
  & $testRepl
}
```

<a id="ch05-screen-verify-05-28" name="ch05-screen-verify-05-28"></a>

![画面5-26 DSA GUID の CNAME 削除による複製失敗（1722）と再登録後の回復](../images/captures/VERIFY-05-28.png)

**画面5-26**　DSA GUID の CNAME 削除による複製失敗（1722）と再登録後の回復

| 段階 | 画面の出力 | 読み方 |
|---|---|---|
| `[1]` 削除前 | `HostName : 85daf1ae-ab89-45b9-bf93-22536566aedb`、`Alias : dc02.ad.example.com.`、`DC02 passed test Connectivity`、`SyncAll Finished.` | DSA GUID の CNAME が正規のホスト名を指しており、接続テストと複製が正常に完了している |
| `[2]` CNAME 削除後 | `nslookup` が `Non-existent domain`、`DC02 failed test Connectivity`、`repadmin /syncall` が `Error contacting server 85daf1ae-ab89-45b9-bf93-22536566aedb._msdcs.ad.example.com (network error): 1722 (0x6ba):` | GUID の CNAME を解決できないため、GUID の名前で相手に接続するツール（`dcdiag`、`repadmin /syncall`）が `1722 (0x6ba)`（RPC サーバーを利用できない）で失敗する |
| `[3]` A レコードと LDAP | `10.10.10.12`、`DC02.ad.example.com` | 通常のホスト A レコード解決と LDAP 応答は正常なままであり、クライアント側のログオンや LDAP 照会だけでは異常が見えにくい |
| `[4]` 回復後 | `nltest /Server:dc02 /dsregdns` が `Connection Status = 0 0x0 NERR_Success`、`DC02 passed test Connectivity`、`SyncAll Finished.` | `nltest /dsregdns` と、CNAME がなければ追加するコードの実行後に、接続テストと複製が成功している。画面からは、CNAME を戻したのが Netlogon の再登録か手動の追加かは区別できない |

[画面5-26](#ch05-screen-verify-05-28)のとおり、CNAME を削除した直後（`[2]`）は `dcdiag /test:Connectivity` が失敗し、`repadmin /syncall` も GUID ベースの FQDN に対する `1722 (0x6ba)` を返します。一方で `[3]` では同じ DC の A レコード（`10.10.10.12`）と LDAP 応答がそのまま返るため、ホスト名の `ping` や通常の LDAP 接続テストだけでは原因を見落とします。複製障害で `1722` が出たときは、通常のホスト名ではなく相手の `<DSA GUID>._msdcs.<フォレストルート>` が解決できるかを直接確かめ、欠落していれば対象 DC で `nltest /dsregdns` を実行して再登録します。

<a id="ch05-diagnosis-ba54c23" name="ch05-diagnosis-ba54c23"></a>

#### 4.7.7 2拠点の環境での切り分けの例

HQ と Branch に DNS サーバーがあり、Branch の端末だけが旧 DC へ接続する、架空の2拠点の環境を考えます。

第一に、同じ SRV の所有名を両方の DNS サーバーに問い合わせて比べます。HQ の DNS サーバーは新しい DC を、Branch のサーバーは旧 DC を返すなら、原因は端末のキャッシュではなく、DNS サーバーが持つ情報の差にあります。両方のゾーンの名前が同じでも、片方がファイルベースのセカンダリ、もう片方が AD 統合だったり、格納するパーティションが違ったりすれば、情報は別の経路で届き、別の時点で更新されます。ゾーンの名前が同じというだけでは、同じ複製元から情報を得ているとはいえません。

第二に、Branch のサーバーにも新しい DC の SRV があるなら、その対象の A/AAAA を調べます。SRV が新しい DC の名前を指していても、AAAA が撤去したネットワークのアドレスのまま残っていれば、IPv6 を選ぶ接続だけが失敗します。A の応答だけを見て「DNS は正常」とすると、実際にどのアドレスが選ばれたかを説明できません。

第三に、Branch の端末について DC が返すサイトを確かめます。VPN で接続した端末のアドレスが HQ の集約サブネットに含まれて見えるなら、HQ のサイトが返るのは設定どおりの結果である場合があります。物理的に Branch にいることと、AD のサブネットによって Branch のサイトと判定されることは別です。サイトはサブネットで決まるので（[2.6.2節](#ch05-site-selection-4810432)）、正しいサブネットの定義と NAT や VPN の設計がない限り、SRV の weight を変えても、HQ のサイトと判定された端末が使う候補は変わりません。

第四に、DNS とサイトが正しくても、アプリケーションが一度選んだ DC へ長期間接続する可能性を考えます。Netlogon キャッシュ、DNS キャッシュ、LDAP 接続プール、アプリ設定の固定 DC 名は別々に存在します。どの層を再試行すると新 DC が選ばれるかを記録すれば、権威 DNS の問題とクライアントの接続寿命の問題を分けられます。

最後に、選ばれた新しい DC で LDAP のバインドが拒否されるなら、原因は LDAP の保護の条件にあります。DNS を再登録しても、バインドの条件は変わりません。LDAP の署名は、2025 の新規展開では必須になります。アップグレードでは既存のポリシーが保たれ、ポリシーがない状態でアップグレードすると署名が既定になります。Windows Server 2025 以降と Windows 11 24H2 以降の LDAP クライアントは、接続を既定で暗号化（SASL sealing または TLS）します[[6]](#ch05-ref-6)。発見に成功した後の認証の失敗を、発見の問題として扱っても解決しません。

管理端末の PowerShell で、複数拠点の DNS サーバー（例では `dc01` と `dc03`）が返す同じ SRV レコードの応答を比較する確認コマンドの例は次のとおりです。

```powershell
$(foreach ($srv in 'dc01.ad.example.com', 'dc03.ad.example.com') {
  Resolve-DnsName _ldap._tcp.dc._msdcs.ad.example.com -Type SRV -Server $srv -DnsOnly |
    Where-Object { $_.Section -eq 'Answer' -and $_.Type -eq 'SRV' } |
    Select-Object @{ n = 'Server'; e = { $srv } }, NameTarget, Port, Priority, Weight
}) | Format-Table -AutoSize
```

<a id="ch05-diagnosis-655151e" name="ch05-diagnosis-655151e"></a>

#### 4.7.8 段階ごとの確認項目

切り分けの段階は、次の8つです。症状が現れた段階から確かめ始め、前後の段階の結果も照らし合わせてください。

1. ドメイン名の所有と衝突防止
2. 権威ゾーンと委任・転送
3. DC が必要なレコードを登録する能力
4. DNS 用 NC の複製の収束
5. クライアントの SRV・アドレス解決
6. LDAP ping の機能・サイト応答
7. 実際の LDAP・Kerberos・GPO
8. 撤去・復元後の登録の寿命管理

各段階で確かめた結果を記録しておくと、後日の DC 交換や名前空間追加でも再利用できます。

切り分けの8つの段階を[図5-24](#figure-05-dns-ad-24)に示します。

<a id="figure-05-dns-ad-24" name="figure-05-dns-ad-24"></a>

![図5-24 障害の切り分けの8つの段階](../images/05-dns-ad-24.png)

**図5-24**　障害の切り分けの8つの段階

[図5-24](#figure-05-dns-ad-24)では、上の8段階を「名前空間とゾーンの前提（段階1・2）」「DC 側の登録と複製（段階3・4）」「クライアント側の探索と接続（段階5〜7）」「撤去・復元後の整理（段階8）」の4つのまとまりに分けています。ある段階が成功していても、後の段階が正常とは限りません。症状が現れた段階から確かめ始め、前後の段階の結果も照らし合わせてください。

たとえば新しい子ドメインを導入するとき、親の DNS に委任があることは段階2、子ドメインの DC が登録していることは段階3、別の拠点の DNS サーバーが同じレコードを返すことは段階4・5、クライアントが希望するサイトの書き込み可能な DC を選ぶことは段階6、実際の認証が成功することは段階7 に当たります。親の DNS に委任があっても、子ドメインの DC の登録が失敗していれば、クライアントは子ドメインの DC を見つけられません。

クライアント端末の管理者 PowerShell で、段階5〜7（SRV 解決・TCP 389疎通・セキュアチャネル）を順に確かめる確認コマンドの例は次のとおりです。

```powershell
Resolve-DnsName _ldap._tcp.dc._msdcs.ad.example.com -Type SRV -DnsOnly
Test-NetConnection dc01.ad.example.com -Port 389
nltest /sc_query:ad.example.com
```

<a id="ch05-summary" name="ch05-summary"></a>

## まとめ

Active Directory は、標準の DNS によるサービス探索と AD 統合ゾーンによるマルチマスター複製、そして LDAP ping による稼働・サイト確認を組み合わせることで、分散した DC の発見を支えています。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 1台の DC でレコードを更新した直後に別の DC の DNS 応答が変わらないのはなぜか | AD 統合ゾーンの変更はアプリケーション NC の AD の複製で運ばれ、さらに受信側 DNS サーバーのディレクトリポーリング（既定180秒）を経て読み込まれるためです | [2.2 AD 統合ゾーンへの DNS データの格納](#ch05-ad-zone-storage) |
| 多様な役割の DC は、どのように安全に DNS へ登録されるか | 各 DC の Netlogon が `_msdcs`・SRV・DSA GUID CNAME を Kerberos 認証（GSS-TSIG）による保護された動的更新で登録し、`dnsNode` の ACL で無許可の上書きを防ぎます | [2.3 DC が登録するレコード](#ch05-dc-records)、[2.4 Netlogon による登録と動的更新](#ch05-netlogon-registration) |
| クライアントは候補 DC の稼働と自分の AD サイトをどうやって知り、いつ見直すか | 候補 DC へ UDP 389 の LDAP ping を送り、応答に含まれる機能フラグとクライアント IP の最長一致サブネットから判定されたサイト名で自サイトの DC を選びます。キャッシュは最適でない DC なら既定15分、最適サイトの DC でも既定12時間ごとの強制再探索で見直されます | [2.5 DC Locator が DC を見つける流れ](#ch05-dc-locator)、[2.6 サイトの判定と最寄りの DC](#ch05-site-selection) |
| AD ドメイン・DNS ゾーン・複製パーティションの境界は一致するか | 一致するとは限りません。名前空間は衝突しない複数ラベルの DNS 名とし、`_msdcs` の委任やフォワーダー、DNS サフィックスで解決経路を整えます | [2.7 名前空間の設計](#ch05-namespace-design) |
| DNS で SRV や A レコードが正しく返るのに認証やバインドが失敗するのはなぜか | DNS が返すのは候補の場所だけであり、稼働確認の UDP 389（LDAP ping）や、その後の TCP 389/88 での署名・TLS・資格情報・ACL 判定は別の段階だからです | [2.1 AD が DNS で扱う対象と役割分担](#ch05-dns-for-ad)、[2.8 通信のポートと接続の保護](#ch05-ports-and-protection) |
| 多数の DC がある環境で汎用 SRV レコードの登録が上限に当たるのはなぜか | 同一所有名のレコードは1つの `dnsNode` オブジェクトの非リンク多値属性 `dnsRecord` に入るためです（8KB ページで約1,200値、32KB 有効化後で約3,200値） | [3.1 名前ごとのオブジェクトとレコードごとの値](#ch05-ad-zone-storage-6dbb76f) |
| 短い NetBIOS ドメイン名を指定すると必ず WINS や mailslot が使われるか | 必ずしも使われません。Netlogon はキャッシュ・フォレスト・信頼・管理者定義（`DCLocatorDomainNameMappings`）などから DNS 名へ対応付けて DNS 方式で探し、どれでも対応付けられなかったときにだけ NetBIOS 方式に進み得ます。Windows Server 2025 では、その方式自体が既定で止められています | [3.2 NetBIOS 名による探索と短い名前の対応付け](#ch05-flat-name-discovery) |

<a id="ch05-related" name="ch05-related"></a>

関係する章は次のとおりです。

- ドメイン、フォレスト、サイト、サブネットの基本：[第1章](01-domains-forests.md#ch01-overview)
- 32KB データベースページによる `dnsRecord` 値上限の拡張：[第4章](04-database-32k-pages.md#ch04-overview)
- DNS サーバーの権威、ゾーン、動的更新、キャッシュ、スカベンジング：[第6章](06-dns.md#ch06-overview)
- 受信側の DC が複製相手と経路を決める仕組み：[第12章](12-replication-topology.md#ch12-overview)
- GC の SRV レコードとフォレスト名を使う GC の探索：[第15章](15-global-catalog.md#ch15-overview)
- LDAP 署名・暗号化・チャネルバインディング：[第18章](18-ldap-security.md#ch18-server-defaults)
- ドメインとフォレストの信頼関係：[第29章](29-trusts.md#ch29-overview)
- 症状から名前解決、認証、複製などを切り分ける順序：[第70章](70-troubleshooting-diagnostics.md#ch70-overview)

<a id="ch05-references" name="ch05-references"></a>

## 参考資料

- [1] <a id="ch05-ref-1" name="ch05-ref-1"></a>Locating domain controllers in Windows and Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/dc-locator
- [2] <a id="ch05-ref-2" name="ch05-ref-2"></a>How DNS Support for Active Directory Works。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc759550(v=ws.10)
- [3] <a id="ch05-ref-3" name="ch05-ref-3"></a>Best practices for Active Directory domains that use single-label DNS names。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/deployment-operation-ad-domains
- [4] <a id="ch05-ref-4" name="ch05-ref-4"></a>Resolve-DnsName / Get-ADForest / Get-ADDomain。https://learn.microsoft.com/en-us/powershell/module/dnsclient/resolve-dnsname?view=windowsserver2025-ps 、https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adforest?view=windowsserver2025-ps 、https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-addomain?view=windowsserver2025-ps
- [5] <a id="ch05-ref-5" name="ch05-ref-5"></a>What's new in Windows Server 2025。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [6] <a id="ch05-ref-6" name="ch05-ref-6"></a>LDAP signing overview for Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing
- [7] <a id="ch05-ref-7" name="ch05-ref-7"></a>Dynamic update。https://learn.microsoft.com/en-us/windows-server/networking/dns/dynamic-update
- [8] <a id="ch05-ref-8" name="ch05-ref-8"></a>Problems that can occur with many Domain Controllers in Active Directory integrated DNS zones。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/problems-with-dc-ad-integrated-dns-zones
- [9] <a id="ch05-ref-9" name="ch05-ref-9"></a>How to optimize the location of a domain controller or global catalog that resides outside of a client's site。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/optimize-dc-location-global-catalog
- [10] <a id="ch05-ref-10" name="ch05-ref-10"></a>Best practices for DNS client settings in Windows Server。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/best-practices-for-dns-client-settings
- [11] <a id="ch05-ref-11" name="ch05-ref-11"></a>Integrating AD DS into an Existing DNS Infrastructure。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/integrating-ad-ds-into-an-existing-dns-infrastructure
- [12] <a id="ch05-ref-12" name="ch05-ref-12"></a>Directory Service Functions (AD DS)。https://learn.microsoft.com/en-us/windows/win32/ad/directory-service-functions
- [13] <a id="ch05-ref-13" name="ch05-ref-13"></a>DOMAIN_CONTROLLER_INFOW structure (dsgetdc.h)。https://learn.microsoft.com/en-us/windows/win32/api/dsgetdc/ns-dsgetdc-domain_controller_infow
- [14] <a id="ch05-ref-14" name="ch05-ref-14"></a>Enabling Clients to Locate the Next Closest Domain Controller。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/enabling-clients-to-locate-the-next-closest-domain-controller
- [15] <a id="ch05-ref-15" name="ch05-ref-15"></a>Nltest。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/cc731935(v=ws.11)
- [16] <a id="ch05-ref-16" name="ch05-ref-16"></a>Integrating Windows DNS into an existing DNS namespace。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/integrate-windows-dns-into-existing-dns-namespace
- [17] <a id="ch05-ref-17" name="ch05-ref-17"></a>Troubleshooting DNS dynamic update issues。https://learn.microsoft.com/en-us/troubleshoot/windows-client/networking/troubleshooting-dns-dynamic-update-issues
- [18] <a id="ch05-ref-18" name="ch05-ref-18"></a>Domain Controller delayed response to LDAP or Kerberos requests。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/dc-delayed-response-to-ldap-kerberos-request
- [19] <a id="ch05-ref-19" name="ch05-ref-19"></a>Policy CSP - ADMX_Netlogon。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-netlogon
- [20] <a id="ch05-ref-20" name="ch05-ref-20"></a>DCDiag。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/dcdiag
- [21] <a id="ch05-ref-21" name="ch05-ref-21"></a>Enabling debug logging for the Netlogon service。https://learn.microsoft.com/en-us/troubleshoot/windows-client/windows-security/enable-debug-logging-netlogon-service
- [22] <a id="ch05-ref-22" name="ch05-ref-22"></a>NETLOGON_INFO_1 structure (lmaccess.h)。https://learn.microsoft.com/en-us/windows/win32/api/lmaccess/ns-lmaccess-netlogon_info_1
- [23] <a id="ch05-ref-23" name="ch05-ref-23"></a>MS-ADTS: SRV Records（DC が広告するサイトと自動サイトカバレッジ）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/c1987d42-1847-4cc9-acf7-aab2136d6952
- [24] <a id="ch05-ref-24" name="ch05-ref-24"></a>Get-DnsServerDsSetting。https://learn.microsoft.com/en-us/powershell/module/dnsserver/get-dnsserverdssetting?view=windowsserver2025-ps
- [25] <a id="ch05-ref-25" name="ch05-ref-25"></a>Troubleshooting Active Directory Replication Problems。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/troubleshoot/troubleshooting-active-directory-replication-problems
- [26] <a id="ch05-ref-26" name="ch05-ref-26"></a>How to prevent domain controllers from dynamically registering DNS names。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/prevent-domain-controllers-dns-names
- [27] <a id="ch05-ref-27" name="ch05-ref-27"></a>AD Forest Recovery - Configure the DNS Server service。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-configure-dns
- [28] <a id="ch05-ref-28" name="ch05-ref-28"></a>DC Locator performance counters（DC Locator のパフォーマンス カウンター）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/dc-locator-performance-counters
- [29] <a id="ch05-ref-29" name="ch05-ref-29"></a>Selecting the Forest Root Domain。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/selecting-the-forest-root-domain
- [30] <a id="ch05-ref-30" name="ch05-ref-30"></a>Disjoint Namespace。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/disjoint-namespace
- [31] <a id="ch05-ref-31" name="ch05-ref-31"></a>Install-ADDSForest。https://learn.microsoft.com/en-us/powershell/module/addsdeployment/install-addsforest?view=windowsserver2025-ps
- [32] <a id="ch05-ref-32" name="ch05-ref-32"></a>Troubleshoot DNS Event ID 4013。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/troubleshoot-dns-event-id-4013
- [33] <a id="ch05-ref-33" name="ch05-ref-33"></a>MS-ADTS: Publishing and Locating a Domain Controller。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/8ebcf782-87fd-4dc3-8585-1301569dfe4f
- [34] <a id="ch05-ref-34" name="ch05-ref-34"></a>Active Directory-Integrated DNS Zones。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/active-directory-integrated-dns-zones
- [35] <a id="ch05-ref-35" name="ch05-ref-35"></a>DNS aging and scavenging。https://learn.microsoft.com/en-us/windows-server/networking/dns/aging-scavenging

[前の章：第4章](04-database-32k-pages.md)｜[目次](../README.md#章一覧)｜[次の章：第6章](06-dns.md)
