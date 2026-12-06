# 読み取り専用ドメインコントローラーの仕組み

[前の章：第15章](15-global-catalog.md)｜[目次](../README.md#章一覧)｜[次の章：第17章](17-directory-search.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。Windows Server 2025 の Active Directory Domain Services（AD DS）を主対象とし、Windows Server 2016・2019・2022 と共通する動作およびバージョンによる違いを扱います[[1]](#ch16-ref-1)[[13]](#ch16-ref-13)[[14]](#ch16-ref-14)[[16]](#ch16-ref-16)[[17]](#ch16-ref-17)。

<a id="ch16-key-points" name="ch16-key-points"></a>

**この章のキーポイント**

- [読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）は、物理的な保護が弱い拠点で盗難に遭ったときの被害を抑えるための[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）です。[AD DS](../GLOSSARY.md#term-ad-ds) のデータベースも [SYSVOL](../GLOSSARY.md#term-sysvol) も書き込み可能な DC から受け取るだけで、許可した主体の秘密だけを事前または要求時にキャッシュするため、拠点内で認証を完結できます[[1]](#ch16-ref-1)。
- RODC が最初から持つパスワード由来の秘密は、RODC 自身のコンピューターアカウントと専用の `krbtgt_<番号>` の鍵だけです。ほかのユーザーやコンピューターの秘密は、パスワード複製ポリシー（PRP）の拒否リストに該当せず許可リストに含まれる主体だけがキャッシュされ、拒否は常に許可より優先されます。
- スキーマの `searchFlags` にビット `0x200`（`512`）が設定されたフィルター対象属性セット（FAS）の属性は、書き込み可能 DC の複製応答から除外されます。[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（Windows LAPS）のパスワードや BitLocker 回復鍵などは RODC のデータベースに届きません。
- 各 RODC はドメイン共通の `krbtgt` とは別に固有の `krbtgt_<番号>` アカウントを持ちます。適切に運用された RODC が盗難された場合は、その RODC の削除とキャッシュ済みアカウント（`msDS-RevealedUsers`）のパスワードリセットで影響を拠点内に限定できます。

**目次**

- [1. 概要：読み取り専用ドメインコントローラーとは何か、RODC が解決する課題](#ch16-overview)
  - [1.1 読み取り専用ドメインコントローラーとは何か](#ch16-overview-purpose)
  - [1.2 単方向複製と限定キャッシュの RODC が解決する課題](#ch16-overview-pillars)
  - [1.3 全体像](#ch16-overview-flow)
- [2. 基本：RODC を成り立たせる仕組み](#ch16-basics)
  - [2.1 書き込み可能 DC・RODC・グローバルカタログの違い](#ch16-overview-compare)
  - [2.2 単方向複製のトポロジー（AD DS と DFSR SYSVOL）](#ch16-unidirectional-replication)
  - [2.3 フィルター対象属性セット（FAS）による機密属性の除外](#ch16-fas)
  - [2.4 パスワード複製ポリシー（PRP）と評価順序](#ch16-prp)
  - [2.5 認証要求の分岐：キャッシュ済みローカル完結とハブ転送](#ch16-auth-flow)
  - [2.6 書き込み要求のリフェラルと Netlogon セキュアチャネル](#ch16-write-referral)
  - [2.7 読み取り専用プライマリ DNS と動的更新の宛先](#ch16-readonly-dns)
  - [2.8 管理者役割の分離](#ch16-role-separation)
  - [2.9 RODC の盗難・侵害時における影響範囲と回復の境界](#ch16-compromise-radius)
  - [2.10 状態の確認に使う値とコマンド](#ch16-observations)
- [3. 詳細：RODC を支える内部構造とプロトコル動作](#ch16-details)
  - [3.1 専用 krbtgt と 32ビット kvno による KDC ルーティング](#ch16-secondary-krbtgt)
  - [3.2 通常の複製と EXOP_REPL_SECRETS による資格情報の複製の制御](#ch16-drsr-secrets)
  - [3.3 アプリケーション互換性と管理サービスアカウントの制約](#ch16-app-compat)
  - [3.4 バージョンによる違いと歴史的背景](#ch16-version-differences)
  - [3.5 設定値・既定値・上限の一覧](#ch16-values)
- [4. 実機で確かめる：RODC の構成・フィルター属性・PRP・単方向複製](#ch16-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch16-ho-tools)
  - [4.2 RODC の読み取り専用状態とグローバルカタログ兼務を確認する](#ch16-observe-rodc-status)
  - [4.3 専用 krbtgt リンクと管理者委任属性を確認する](#ch16-observe-krbtgt-link)
  - [4.4 パスワード複製ポリシーの許可・拒否グループ構成を確認する](#ch16-observe-prp)
  - [4.5 スキーマのフィルター対象属性セットを確認する](#ch16-observe-fas)
  - [4.6 AD DS の単方向複製を確認する](#ch16-observe-unidirectional-repl)
  - [4.7 RODC 上の読み取り専用 DNS ゾーン構成を確認する](#ch16-observe-readonly-dns)
  - [4.8 RODC の認証・複製・更新障害を切り分ける](#ch16-diagnosis)
- [まとめ](#ch16-summary)
- [参考資料](#ch16-references)

<a id="ch16-overview" name="ch16-overview"></a>

## 1. 概要：読み取り専用ドメインコントローラーとは何か、RODC が解決する課題

<a id="ch16-overview-purpose" name="ch16-overview-purpose"></a>

### 1.1 読み取り専用ドメインコントローラーとは何か

RODC は、自ドメインのデータベースのうち、フィルター対象属性セット（FAS）の属性とキャッシュしない秘密を除いたデータを読み取り専用で持つ DC です[[1]](#ch16-ref-1)[[2]](#ch16-ref-2)。[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）が他ドメインの部分[レプリカ](../GLOSSARY.md#term-replica)によって[フォレスト](../GLOSSARY.md#term-forest)横断の検索とグループ展開を行うのに対し、RODC は自ドメインのデータを持つ点が異なります（[第15章](15-global-catalog.md#ch15-overview)）。物理的な施錠管理や専任管理者の配置が難しい支店や周辺ネットワーク（DMZ）へ配置し、拠点での高速な認証と名前解決を保ちながら、盗難や侵害時の影響を拠点内に限定します[[1]](#ch16-ref-1)[[6]](#ch16-ref-6)。

RODC は次の6つの保護機構を備えています[[1]](#ch16-ref-1)[[2]](#ch16-ref-2)[[3]](#ch16-ref-3)[[4]](#ch16-ref-4)[[5]](#ch16-ref-5)。

| 保護機構 | 内容 |
| --- | --- |
| 単方向複製 | AD DS データベースと [DFS Replication](../GLOSSARY.md#term-dfsr)（DFSR）による SYSVOL のどちらも書き込み可能 DC から受け取るだけで、送信パートナーを持たない |
| フィルター対象属性セット（FAS） | スキーマの `searchFlags` ビット `0x200`（`512`）が付いた BitLocker 回復鍵・Windows LAPS パスワード・鍵配布サービス（KDS）ルートキーなどを複製から除外する |
| パスワード複製ポリシー（PRP） | RODC ごとの拒否リストと許可リストでキャッシュ対象の資格情報を制限する。既定では RODC 自身と専用 `krbtgt_<番号>` を除いてキャッシュせず、拒否が常に許可より優先される |
| 専用 `krbtgt_<番号>` アカウント | ドメイン共通の `krbtgt` ではなく RODC 固有の鍵で [Kerberos](../GLOSSARY.md#term-kerberos) のチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）に署名し、盗難時にその RODC 発行分だけを失効できる |
| 読み取り専用プライマリ [Domain Name System](../GLOSSARY.md#term-dns)（DNS） | [AD 統合ゾーン](../GLOSSARY.md#term-ad-integrated-zone)を読み取り専用で保持して名前解決に応答し、動的更新は受け付けず、書き込み可能 DNS サーバーを SOA で示す |
| 管理者役割の分離 | `managedBy` に指定した一般アカウントへ RODC サーバーのローカル保守権限だけを委任し、Domain Admins を与えずに支店運用できる |

RODC は拠点での認証の継続と被害の限定を実現しますが、書き込みや未キャッシュ資格情報の処理は単独では行いません[[1]](#ch16-ref-1)[[2]](#ch16-ref-2)[[6]](#ch16-ref-6)。

| 保証すること | 保証しないこと |
| --- | --- |
| RODC での改ざんが他の DC へ複製されず、FAS 対象属性や PRP 非許可の秘密が `NTDS.dit` に届かないこと | RODC 単独でディレクトリ書き込み、パスワード変更、ドメイン参加、DNS 動的更新を完了させること |
| 適切に運用された RODC が盗難されたとき、RODC の削除と `msDS-RevealedUsers` のパスワードリセットで被害をその拠点に限れること | PRP で特権アカウントをキャッシュさせたり、RODC 上で Domain Admins が対話ログオンしたりした状態でも被害を拠点内にとどめられること |
| キャッシュ済みのユーザーと接続先サーバーの資格情報があれば、一時的な WAN 断でも拠点内の認証を継続できること | 事前複製や初回ログオンでキャッシュされていないアカウントを WAN 断中に処理すること |

RODC の仕組みは、次の作業で必要になります。

- 運用：支店でのログオン遅延や WAN 断時の認証失敗、リフェラル非対応アプリケーションの書き込みエラーを切り分ける
- セキュリティ：支店ごとに PRP 許可グループを分離し、独自拡張スキーマの機密属性へ FAS ビットを設定する
- 移行と回復：ステージ済み展開で支店担当者へ保守権限だけを分離委任し、RODC 盗難時にその拠点だけの回復で済むか、[フォレスト回復](../GLOSSARY.md#term-forest-recovery)が必要かを判断する

<a id="ch16-overview-pillars" name="ch16-overview-pillars"></a>

### 1.2 単方向複製と限定キャッシュの RODC が解決する課題

物理的な保護境界が弱い支店や工場、店舗、周辺ネットワークでは、次の2つの要件を同時に満たすことが求められます[[1]](#ch16-ref-1)[[6]](#ch16-ref-6)。

- サインイン、ファイル共有アクセス、ディレクトリ検索、DNS 名前解決を拠点内で高速に処理し、一時的な WAN 断でも業務を止めないこと
- サーバー筐体の盗難や `NTDS.dit` の抽出が起きても、侵害の影響をその拠点に属する限られたアカウントだけにとどめること

拠点に書き込み可能な DC をそのまま設置する方式では、1台の盗難によってドメイン内すべてのパスワードハッシュ、ドメイン共通の `krbtgt` 鍵、ディレクトリへの書き込み経路が同時に露出します[[1]](#ch16-ref-1)[[6]](#ch16-ref-6)。反対に、拠点に DC を置かず全要求を WAN 越しに本社へ送る方式では、[グループポリシー](../GLOSSARY.md#term-group-policy)の適用や認証の遅延が目立ち、WAN 断で拠点の業務が停止します[[1]](#ch16-ref-1)。

RODC は、拠点の DC を読み取り専用レプリカとして単方向複製に固定し、機密属性を FAS で除外したうえで、PRP で許可された一部の資格情報だけを専用 `krbtgt_<番号>` と組み合わせてキャッシュすることで、この2つの要件を両立します[[1]](#ch16-ref-1)[[2]](#ch16-ref-2)[[6]](#ch16-ref-6)。

RODC は GC を兼務して他ドメインの部分レプリカを持つことができますが、その場合もサイト限定のサービス（[SRV](../GLOSSARY.md#term-srv)）レコードだけを登録します[[1]](#ch16-ref-1)[[5]](#ch16-ref-5)。一方、RODC はどの[操作マスター](../GLOSSARY.md#term-fsmo)役割も持てず、リフェラル非対応アプリは書き込み可能 DC への到達が必要です[[5]](#ch16-ref-5)。KDS ルートキー属性（`msKds-*`）は FAS 対象のため RODC には複製されません（[2.3節](#ch16-fas)）。

RODC が対処する課題と、対応する仕組みを次の表にまとめます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 改ざんが広がるおそれ | RODC 側で変更や改ざんが起きても他の DC へ広げないこと | AD DS と DFSR SYSVOL の単方向複製（[2.2節](#ch16-unidirectional-replication)） |
| パスワード以外の機密属性の保護 | BitLocker 回復鍵や Windows LAPS などを RODC へ送らないこと | スキーマの `searchFlags` ビット `512` による FAS 除外（[2.3節](#ch16-fas)） |
| 資格情報キャッシュの対象制御 | 特権アカウントの露出を防ぎ、拠点アカウントだけをキャッシュすること | 拒否優先の PRP と `msDS-RevealedUsers` 記録（[2.4節](#ch16-prp)） |
| 拠点認証の速さと未キャッシュ時の処理 | キャッシュ済み主体をローカルで認証し、未キャッシュ主体は本社へ転送すること | 認証要求の分岐とオンデマンド秘密取得（[2.5節](#ch16-auth-flow)） |
| 読み取り専用のまま書き込みと DNS 更新を行うこと | クライアントの更新要求を書き込み可能 DC へ届けること | [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）Referral・[Netlogon](../GLOSSARY.md#term-netlogon) 転送と読み取り専用プライマリ DNS の Start of Authority（SOA）応答（[2.6節](#ch16-write-referral)、[2.7節](#ch16-readonly-dns)） |
| 支店保守の権限分離と盗難時の回復 | Domain Admins を渡さず保守し、盗難時に専用鍵と公開済み主体だけを失効させること | `managedBy` による管理者役割分離、専用 `krbtgt_<番号>` と回復手順（[2.8節](#ch16-role-separation)、[2.9節](#ch16-compromise-radius)） |

<a id="ch16-overview-flow" name="ch16-overview-flow"></a>

### 1.3 全体像

本社サイトの書き込み可能 DC と支店サイトの RODC がどのように役割を分け、6つの保護機構で境界を作っているかを[図16-1](#figure-16-read-only-domain-controllers-01)に示します。

<a id="figure-16-read-only-domain-controllers-01" name="figure-16-read-only-domain-controllers-01"></a>

![図16-1 読み取り専用ドメインコントローラーの全体像と 6つの保護機構](../images/16-read-only-domain-controllers-01.png)

**図16-1**　読み取り専用ドメインコントローラーの全体像と 6つの保護機構

[図16-1](#figure-16-read-only-domain-controllers-01)のとおり、RODC は書き込み可能 DC から単方向でディレクトリデータを受け取り、PRP で許可されたアカウントの秘密だけをオンデマンドで取得します。ディレクトリへの書き込みや DNS の動的更新は RODC では実行せず、リフェラルや SOA 応答で書き込み可能 DC を示します。

<a id="ch16-basics" name="ch16-basics"></a>

## 2. 基本：RODC を成り立たせる仕組み

<a id="ch16-overview-compare" name="ch16-overview-compare"></a>

### 2.1 書き込み可能 DC・RODC・グローバルカタログの違い

Active Directory（AD）には「読み取り専用」という性質を持つ仕組みが2つあります。RODC は自ドメインの[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）そのものを読み取り専用で保持する DC の種別であり、グローバルカタログ（GC）は他ドメインの NC を[部分属性セット](../GLOSSARY.md#term-pas)（PAS）に限って読み取り専用で保持する追加の役割です[[1]](#ch16-ref-1)[[7]](#ch16-ref-7)。両者は排他ではなく、RODC に GC の役割を兼務させることもできます。

| 観点 | 書き込み可能 DC | RODC | グローバルカタログ（GC） |
| --- | --- | --- | --- |
| 自ドメイン NC | 読み書き可能、全属性・全秘密を保持 | 読み取り専用、FAS 除外・PRP 許可秘密のみ | ホストする DC の種別（書き込み可能／RODC）に従う |
| 他ドメイン NC | 保持しない（GC 非兼務時） | 保持しない（GC 非兼務時） | 読み取り専用の部分レプリカ（PAS 属性のみ） |
| 複製方向 | 双方向（受信・送信） | 単方向（受信のみ、送信パートナー 0件） | 他ドメインから部分レプリカを受信 |
| `krbtgt` 鍵 | ドメイン共通 `krbtgt` を使用 | 専用の `krbtgt_<番号>` を使用 | ホストする DC の種別に従う |
| 主な配置先 | 物理保護されたデータセンター・本社 | 物理保護が弱い支店・周辺ネットワーク | 複数ドメイン環境の各サイト |

書き込み可能 DC、RODC、グローバルカタログの3つについて、保持するパーティションと複製方向の違いを[図16-2](#figure-16-read-only-domain-controllers-02)に示します。

<a id="figure-16-read-only-domain-controllers-02" name="figure-16-read-only-domain-controllers-02"></a>

![図16-2 書き込み可能 DC・RODC・グローバルカタログの保持データと役割の対比](../images/16-read-only-domain-controllers-02.png)

**図16-2**　書き込み可能 DC・RODC・グローバルカタログの保持データと役割の対比

[図16-2](#figure-16-read-only-domain-controllers-02)のように、RODC が GC を兼務する構成では、自ドメイン NC は FAS と PRP で絞り込んだ読み取り専用レプリカになり、他ドメイン NC は PAS に絞った読み取り専用の部分レプリカになります。支店からフォレスト横断検索やユニバーサルグループの展開を行う環境では、RODC に GC を兼務させるか、[第15章 2.5節](15-global-catalog.md#ch15-ugmc)で扱ったユニバーサルグループのメンバーシップのキャッシュ（UGMC）と組み合わせて設計します。RODC が GC を兼務しても、他ドメインの部分レプリカにパスワード秘密や FAS 対象属性が複製されることはありません。

さらに詳しく：[2.3 フィルター対象属性セット（FAS）による機密属性の除外](#ch16-fas)、[3.3 アプリケーション互換性と管理サービスアカウントの制約](#ch16-app-compat)

実機で確かめる：[4.2 RODC の読み取り専用状態とグローバルカタログ兼務を確認する](#ch16-observe-rodc-status)

<a id="ch16-unidirectional-replication" name="ch16-unidirectional-replication"></a>

### 2.2 単方向複製のトポロジー（AD DS と DFSR SYSVOL）

通常の書き込み可能 DC は[第12章 2.6節](12-replication-topology.md#ch12-intrasite-ring)で説明したようにサイト内で双方向リングを形成し、互いに変更を送り合います。これに対して RODC は、AD DS データベースでも SYSVOL ファイルでも「受け取るだけ」の DC としてトポロジーの末端に置かれます[[1]](#ch16-ref-1)[[2]](#ch16-ref-2)。

AD DS 複製では、各 DC 上で動作する知識整合性チェッカー（[KCC](../GLOSSARY.md#term-kcc)）とサイト間トポロジージェネレーター（[ISTG](../GLOSSARY.md#term-istg)）が、RODC の `NTDS Settings` オブジェクト（`nTDSDSA`）の `options` やコンピューター属性から読み取り専用レプリカであることを識別します。RODC 側の KCC は同一サイト内または最寄りハブサイトの書き込み可能 DC を複製元とする受信接続（`nTDSConnection`）を作成しますが、書き込み可能 DC 側や他の RODC 側の KCC は RODC を複製元に選びません[[5]](#ch16-ref-5)[[8]](#ch16-ref-8)。仮に管理者が手動で書き込み可能 DC 側に RODC からの接続オブジェクトを作成しても、RODC 側は変更の送信に応じません。

RODC は、通常のサイト内複製と同じく、変更通知またはサイト間スケジュールに従って、受信接続から更新を取り込みます。ただし、RODC は発信元書き込み（originating write）を一切発生させないため、RODC のデータベースの `invocationId` が他 DC の [up-to-dateness vector](../GLOSSARY.md#term-utd-vector) へ書き込まれることもありません。また、同一サイトに複数の RODC を置いた場合でも、RODC 同士で変更を複製し合うことはなく、各 RODC がそれぞれ書き込み可能 DC から直接受信します[[5]](#ch16-ref-5)。RODC がドメインのパーティションを複製できるのは、同じドメインの Windows Server 2008 以降の書き込み可能 DC だけです。Windows Server 2003 の DC は PRP を持たず、パスワードの秘密を含めて送ってしまうためです[[5]](#ch16-ref-5)。

ファイルを複製する SYSVOL でも同じ原則が働きます。RODC の SYSVOL 複製フォルダーには DFSR の読み取り専用メンバー設定（`msDFSR-ReadOnly = TRUE`）が適用されます[[1]](#ch16-ref-1)。RODC 上の SYSVOL 共有はクライアントから参照できますが、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）やログオンスクリプトのローカル編集はファイルシステムフィルタードライバーによって遮断され、書き込み可能 DC への送信接続も張られません。AD DS と DFSR の双方で単方向複製が成立する構造を[図16-3](#figure-16-read-only-domain-controllers-03)に示します。

<a id="figure-16-read-only-domain-controllers-03" name="figure-16-read-only-domain-controllers-03"></a>

![図16-3 単方向複製のトポロジー（AD DS データベースと DFSR SYSVOL）](../images/16-read-only-domain-controllers-03.png)

**図16-3**　単方向複製のトポロジー（AD DS データベースと DFSR SYSVOL）

[図16-3](#figure-16-read-only-domain-controllers-03)のように、AD DS データベースと SYSVOL は別のプロトコル（Directory Replication Service Remote Protocol（MS-DRSR）と DFS Replication Protocol（MS-FRS2））で同期されますが、どちらも書き込み可能 DC から RODC への単方向に固定されます。そのため、万一 RODC のローカルディスク上でファイルやデータベースが改変されても、他の DC へ不正な変更が広がる経路は構造上存在しません。RODC 側から[権限のある復元](../GLOSSARY.md#term-authoritative-restore)（Authoritative Restore）や DFSR の[権限のある同期](../GLOSSARY.md#term-sysvol-authoritative-sync)（authoritative synchronization）を行うことも不可能です。復旧が必要な場合は、RODC の再展開または書き込み可能 DC からの [権限のない復元](../GLOSSARY.md#term-nonauthoritative-restore)（Non-Authoritative Restore）相当の再同期を行います。

さらに詳しく：[3.2 通常の複製と EXOP_REPL_SECRETS による資格情報の複製の制御](#ch16-drsr-secrets)、[第13章 4.3.4節](13-sysvol-dfsr.md#ch13-observe-sysvol-subscription-dfsr)

実機で確かめる：[4.6 AD DS の単方向複製を確認する](#ch16-observe-unidirectional-repl)

<a id="ch16-fas" name="ch16-fas"></a>

### 2.3 フィルター対象属性セット（FAS）による機密属性の除外

パスワード由来の秘密は後述する PRP で厳格に制御されます。一方、Active Directory には BitLocker の回復パスワード、Windows LAPS のローカル管理者パスワード、鍵配布サービス（KDS）のルートキー、拡張スキーマの機密トークンなど、パスワード以外にも拠点へ置きたくない属性が存在します。これらを RODC のデータベース（`NTDS.dit`）から丸ごと除外する仕組みがフィルター対象属性セット（FAS）です[[4]](#ch16-ref-4)。

FAS に含まれるかどうかは、スキーマ名前付けコンテキスト（Schema NC）にある各 `attributeSchema` オブジェクトの `searchFlags` 属性で決まります。`searchFlags` はビットマスクであり、10進数で `512`（16進数 `0x200`、仕様名 `fRODCFILTEREDATTRIBUTE`）のビットが立っている属性は、書き込み可能 DC が RODC からの通常複製要求へ応答する際に対象から除外されます[[4]](#ch16-ref-4)[[7]](#ch16-ref-7)。

| 属性（例） | 機能・用途 | `searchFlags` の構成例 | RODC への複製 |
| --- | --- | --- | --- |
| `msFVE-RecoveryPassword`・`msFVE-KeyPackage` | BitLocker 回復パスワードと鍵パッケージ | `664`（`512 + 128 + 16 + 8`） | 除外（FAS + 機密ビット） |
| `msKds-RootKeyData` など `msKds-*` | [gMSA](../GLOSSARY.md#term-gmsa)・委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）用の KDS ルートキー関連属性 | `640`（`512 + 128`） | 除外（FAS + 機密ビット） |
| `msLAPS-Password`・`msLAPS-EncryptedPassword`・`msLAPS-CurrentPasswordVersion` | Windows LAPS のパスワードと管理属性 | `904` など（`512` ビットを含む） | 除外（FAS + 機密ビットなど） |
| `displayName`・`mail`・`member` | 一般的なディレクトリ検索・グループ属性 | `512` ビットなし | 複製される |

`searchFlags` のビット `512`（FAS）は、同じく機密保護に使われるビット `128`（`0x80`、`fCONFIDENTIAL`：通常の読み取り権限だけでは LDAP 検索で見えない機密属性）とは独立したフラグです。実務上は Windows LAPS や BitLocker のように両方のビットを同時に立てる属性が多く、LDAP での無許可閲覧と RODC への複製露出を二重に防いでいます[[4]](#ch16-ref-4)[[12]](#ch16-ref-12)。スキーマ定義のビット判定によって RODC の `NTDS.dit` から機密属性が除外される境界を[図16-4](#figure-16-read-only-domain-controllers-04)に示します。

<a id="figure-16-read-only-domain-controllers-04" name="figure-16-read-only-domain-controllers-04"></a>

![図16-4 フィルター対象属性セット（FAS）による機密属性の複製除外](../images/16-read-only-domain-controllers-04.png)

**図16-4**　フィルター対象属性セット（FAS）による機密属性の複製除外

[図16-4](#figure-16-read-only-domain-controllers-04)のとおり、FAS の除外判定は受け取る RODC 側ではなく、データを送る書き込み可能 DC 側で強制されます。したがって、RODC の OS が侵害されても、書き込み可能 DC から FAS 属性の値を通常の複製で引き出すことはできません。ただし、AD DS、[Local Security Authority](../GLOSSARY.md#term-lsa)（LSA）、[Security Accounts Manager](../GLOSSARY.md#term-sam)（SAM）、Kerberos などの動作に必須のシステム クリティカルな属性（`schemaFlagsEx` の最下位ビット `0x1` が立つ属性）は FAS に追加できません[[1]](#ch16-ref-1)[[19]](#ch16-ref-19)。

独自の業務アプリケーションでスキーマを拡張し、証明書秘密鍵や API シークレットなどをディレクトリ属性へ保存する構成では、既定のまま放置するとその属性がすべての RODC へ複製されてしまいます。その場合は、スキーマ管理者（`Schema Admins`）が対象 `attributeSchema` の `searchFlags` に `fRODCFILTEREDATTRIBUTE` ビット（`0x200`、`512`）と、必要に応じて機密ビット（`0x80`、`128`）を追加します[[4]](#ch16-ref-4)。既存の RODC がすでにその属性を受け取っていた場合、スキーマ変更が複製された後に RODC は該当属性の値をローカルデータベースから自動的に削除します[[4]](#ch16-ref-4)。

さらに詳しく：[3.2 通常の複製と EXOP_REPL_SECRETS による資格情報の複製の制御](#ch16-drsr-secrets)、[第61章 2.2節](61-windows-laps.md#ch61-laps-storage-rights)

実機で確かめる：[4.5 スキーマのフィルター対象属性セットを確認する](#ch16-observe-fas)

<a id="ch16-prp" name="ch16-prp"></a>

### 2.4 パスワード複製ポリシー（PRP）と評価順序

RODC にどのアカウントのパスワード由来の秘密（NT ハッシュや Kerberos の鍵）をキャッシュしてよいかを決めるのが、パスワード複製ポリシー（PRP）です[[3]](#ch16-ref-3)。PRP はドメイン全体の一律設定ではなく、RODC のコンピューターオブジェクトごとに設定される 2つの属性で構成されます。

- **拒否リスト（`msDS-NeverRevealGroup`）**：秘密のキャッシュを明示的に禁止するユーザー、コンピューター、またはグループを指定します。既定では、`Denied RODC Password Replication Group` に加え、`Administrators`、`Server Operators`、`Backup Operators`、`Account Operators` の各組み込み特権グループが登録されます[[3]](#ch16-ref-3)。さらに `Denied RODC Password Replication Group` の既定メンバーには、`Domain Admins`、`Enterprise Admins`、`Schema Admins`、`Domain Controllers`、`Read-only Domain Controllers`、`Group Policy Creator Owners`、`Cert Publishers`、`krbtgt` が含まれます[[3]](#ch16-ref-3)。
- **許可リスト（`msDS-RevealOnDemandGroup`）**：秘密のキャッシュを許可する主体を指定します。既定では `Allowed RODC Password Replication Group` だけが登録されていますが、このグループの既定メンバーは空です[[3]](#ch16-ref-3)。

書き込み可能 DC が RODC からの秘密取得要求を評価する際は、**拒否リストが常に許可リストより優先**されます。対象アカウントが拒否リスト（入れ子のグループ所属を含む）に 1つでも該当すれば、許可リストに入っていてもキャッシュは拒否されます。キャッシュされるのは、許可リストに含まれ、かつ拒否リストに該当しない主体だけです。どちらのリストにも含まれない主体は既定で拒否されます[[3]](#ch16-ref-3)[[8]](#ch16-ref-8)。この評価順序を[図16-5](#figure-16-read-only-domain-controllers-05)に示します。

<a id="figure-16-read-only-domain-controllers-05" name="figure-16-read-only-domain-controllers-05"></a>

![図16-5 パスワード複製ポリシー（PRP）の評価順序と拒否優先の原則](../images/16-read-only-domain-controllers-05.png)

**図16-5**　パスワード複製ポリシー（PRP）の評価順序と拒否優先の原則

[図16-5](#figure-16-read-only-domain-controllers-05)の判定を通過して実際に秘密が複製されると、書き込み可能 DC は RODC オブジェクトの `msDS-RevealedUsers`（リンク属性）へ対象アカウントを記録します[[18]](#ch16-ref-18)。また、キャッシュの有無を問わず RODC 経由で認証されたアカウントは、`msDS-AuthenticatedToAccountlist` に記録されます[[3]](#ch16-ref-3)。この 2つの属性を並べて見ることで、「RODC 経由でサインインした全アカウント」と「実際に秘密が RODC ディスク上にキャッシュされたアカウント」を正確に区別できます。

運用では、全社共通の `Allowed RODC Password Replication Group` にすべての支店ユーザーを混ぜるのではなく、支店ごとに専用グループ（例：`RODC-Osaka-Allowed`）を作成して該当 RODC の許可リストへ割り当てる設計が推奨されます[[1]](#ch16-ref-1)[[3]](#ch16-ref-3)。そうすることで、ある支店の RODC が盗難されても他支店のユーザー資格情報はキャッシュ対象外のまま保てます。また、独自の委任管理グループ（ヘルプデスクや Tier 1サーバー管理者など）を運用している場合は、組み込みの `Denied RODC Password Replication Group` へそれらのグループも明示的に追加し、誤って許可グループへ入った場合でもキャッシュされないようにしておきます。

許可リストへアカウントを追加しただけでは、まだ RODC に秘密は届きません。キャッシュが格納される契機は、①そのアカウントが RODC 経由で初めて認証した後の非同期オンデマンド複製、または②管理者が事前に実行する事前複製（プリポピュレート、`repadmin /rodcpwdrepl` など）の 2つだけです[[3]](#ch16-ref-3)。WAN 切断直後に未ログオンの端末やユーザーが認証できなくなるのを防ぐには、事前複製で必要なアカウントの秘密を送り込んでおいてください。

さらに詳しく：[3.2 通常の複製と EXOP_REPL_SECRETS による資格情報の複製の制御](#ch16-drsr-secrets)、[第24章 4.7.2節](24-installation-promotion.md#ch24-observe-rodc-prp-usage)

実機で確かめる：[4.4 パスワード複製ポリシーの許可・拒否グループ構成を確認する](#ch16-observe-prp)

<a id="ch16-auth-flow" name="ch16-auth-flow"></a>

### 2.5 認証要求の分岐：キャッシュ済みローカル完結とハブ転送

RODC は、対象アカウントの秘密をローカルに保持しているかどうかで、認証要求の処理を 2つに分岐させます[[2]](#ch16-ref-2)[[3]](#ch16-ref-3)。支店サイトのクライアント端末が [DC Locator](../GLOSSARY.md#term-dc-locator) によって最寄りの RODC を見つけ、Kerberos の認証サービス要求（AS-REQ）や NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）のパススルー検証を送る場合が例です。

1. **アカウントの秘密がキャッシュ済みの場合（ローカル処理）**：RODC 上の[鍵配布センター](../GLOSSARY.md#term-kdc)（KDC）は、ローカルの `NTDS.dit` にキャッシュされているアカウントの鍵で事前認証を検証します。検証に成功すると、RODC 自身が持つ専用 `krbtgt_<番号>` の鍵で署名した TGT を発行し、クライアントへ返します[[2]](#ch16-ref-2)[[9]](#ch16-ref-9)。[サービスチケット](../GLOSSARY.md#term-service-ticket)要求（TGS-REQ）でも、接続先サービスの秘密が RODC にキャッシュされていればローカルで発行でき、WAN 回線が切断されていても拠点内の認証が継続します。
2. **アカウントの秘密が未キャッシュの場合（書き込み可能 DC へ転送）**：RODC にそのアカウントの秘密がないため、RODC は要求をハブサイトの書き込み可能 DC へそのまま転送します。書き込み可能 DC が検証と TGT（または NTLM 検証応答）の発行を行い、RODC 経由でクライアントへ返します。このとき、対象アカウントが PRP でキャッシュ許可されていれば、認証完了後に RODC がバックグラウンドで書き込み可能 DC へ資格情報の複製を要求し、次回からローカルで処理できるようにします[[5]](#ch16-ref-5)[[3]](#ch16-ref-3)。

キャッシュの有無による 2つの認証経路の違いを[図16-6](#figure-16-read-only-domain-controllers-06)に示します。

<a id="figure-16-read-only-domain-controllers-06" name="figure-16-read-only-domain-controllers-06"></a>

![図16-6 RODC での認証分岐（キャッシュ済みローカル完結と未キャッシュ転送）](../images/16-read-only-domain-controllers-06.png)

**図16-6**　RODC での認証分岐（キャッシュ済みローカル完結と未キャッシュ転送）

[図16-6](#figure-16-read-only-domain-controllers-06)のとおり、サービスチケットの発行（TGS-REQ）でも、接続先サービスアカウント（またはメンバーサーバーのコンピューターアカウント）の秘密が必要です。支店にあるファイルサーバーへ WAN 切断中にアクセスし続けるには、利用するユーザーのアカウントだけでなく、そのファイルサーバーのコンピューターアカウントも RODC の PRP 許可リストへ入れてキャッシュさせておく必要があります[[3]](#ch16-ref-3)。ファイルサーバー側が未キャッシュのままだと、ユーザーの TGT はローカルで発行できても、ファイルサーバー宛ての TGS-REQ がハブ転送待ちで失敗します。

クライアントがキャッシュ済みアカウントで認証した場合、RODC は `badPwdCount` や `lastLogon` をローカルで更新します。一方で、キャッシュ済みのパスワードと一致しないパスワードが入力された場合、RODC は認証要求を書き込み可能 DC へ転送します。そこで検証に通ると、RODC は保存していたパスワードを破棄し、単一オブジェクト複製で新しいパスワードを取り込みます[[5]](#ch16-ref-5)。また、すでに秘密がキャッシュされているアカウントが本社側でパスワード変更やリセットを受けた場合、書き込み可能 DC は次回の複製時にそのアカウントの新しい秘密（または無効化）を RODC へ反映します。

さらに詳しく：[3.1 専用 krbtgt と 32ビット kvno による KDC ルーティング](#ch16-secondary-krbtgt)、[第31章 2.10節](31-kerberos.md#ch31-kdc-discovery-and-rodc)

実機で確かめる：[4.8 RODC の認証・複製・更新障害を切り分ける](#ch16-diagnosis)

<a id="ch16-write-referral" name="ch16-write-referral"></a>

### 2.6 書き込み要求のリフェラルと Netlogon セキュアチャネル

RODC はディレクトリの書き込みを受け付けません。支店のクライアント端末や業務アプリケーションが LDAP で書き込み操作（Modify・Add・Delete・ModifyDN）を RODC へ送った場合、RODC はローカルでの変更を拒否します。代わりに、書き込み可能な DC の LDAP URI を含む **LDAP リフェラル**（LDAP Referral）を返します[[1]](#ch16-ref-1)[[7]](#ch16-ref-7)。

標準的な Windows クライアントや Active Directory 管理ツールは、リフェラルを受け取ると自動的に指定先の書き込み可能 DC へ再接続して変更を完了させます。一方、リフェラルを追従しない古いアプリケーションやカスタムスクリプトは、RODC から返されたリフェラルをエラーとして扱い、書き込み処理が失敗します[[5]](#ch16-ref-5)。この分岐の流れを[図16-7](#figure-16-read-only-domain-controllers-07)に示します。

<a id="figure-16-read-only-domain-controllers-07" name="figure-16-read-only-domain-controllers-07"></a>

![図16-7 RODC への LDAP 書き込み要求におけるリフェラル返却と再接続](../images/16-read-only-domain-controllers-07.png)

**図16-7**　RODC への LDAP 書き込み要求におけるリフェラル返却と再接続

[図16-7](#figure-16-read-only-domain-controllers-07)に示した LDAP 書き込みのほかに、コンピューターアカウントのパスワード自動更新（既定 30日ごと）やユーザーのパスワード変更も書き込みを伴います。支店のメンバー端末が RODC との間で [Netlogon セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)を張っている状態でコンピューターパスワードを変更しようとすると、RODC はその変更要求を書き込み可能 DC へ転送します[[5]](#ch16-ref-5)。書き込み可能 DC で新しいパスワードが確定した後、対象コンピューターが PRP でキャッシュ許可されていれば、RODC は直ちに単一オブジェクトの資格情報の複製を行って新しいパスワードを取り込みます。パスワード変更も同様に書き込み可能 DC またはプライマリドメインコントローラー（PDC）エミュレーターで処理されるため、WAN 回線が切れている間はユーザーおよびコンピューターのパスワード変更は実行できません。

同様に、クライアントのドメイン参加（Domain Join）や[オフラインドメイン参加](../GLOSSARY.md#term-odj)のアカウント事前作成もディレクトリへのオブジェクト作成を伴うため、RODC だけでは完了しません。ドメイン参加を実行する際は、書き込み可能 DC へ到達できる状態で実行するか、あらかじめ本社側で作成したオフラインドメイン参加プロビジョニングファイル（`djoin.exe`）を使用してください。

さらに詳しく：[3.3 アプリケーション互換性と管理サービスアカウントの制約](#ch16-app-compat)、[第17章 2.6節](17-directory-search.md#ch17-referrals)

<a id="ch16-readonly-dns" name="ch16-readonly-dns"></a>

### 2.7 読み取り専用プライマリ DNS と動的更新の宛先

RODC に DNS サーバーの役割を同居させると、Active Directory 統合ゾーン（`DomainDnsZones` および `ForestDnsZones` アプリケーションパーティション）が**読み取り専用プライマリゾーン**（Read-Only Primary Zone）として複製されます[[5]](#ch16-ref-5)。セカンダリゾーンとは異なり、完全ゾーン転送（AXFR）／増分ゾーン転送（IXFR）ではなく AD DS の単方向複製でデータを受け取るため、AD 統合ゾーンの利点を保ったまま拠点内で高速に名前解決できます[[5]](#ch16-ref-5)。

クライアント端末が起動時や IP アドレス変更時に A／AAAA レコードの動的更新（Dynamic Update）を RODC の DNS サーバーへ送った場合、RODC は自分のゾーンへ直接書き込めません。代わりに RODC の DNS サーバーは、書き込み可能な DNS サーバーを示す **Start of Authority（SOA）** レコードをクライアントへ返します[[5]](#ch16-ref-5)。クライアントはその応答に従って書き込み可能 DNS サーバーへ動的更新を送ります。新しいクライアントが加わったサイトに RODC 上の DNS サーバーしかない場合、RODC の DNS サーバーは、クライアントの権威サーバーの問い合わせに応答してから約 5 分後に、更新されたレコードを書き込み可能 DC から単一オブジェクト複製で取り込みます[[5]](#ch16-ref-5)。Learn はこのとき RODC がクライアントへ書き込み可能 DNS サーバーの NS レコードを返すと説明していますが、Windows Server 2025 の DC は、ゾーンの SOA 応答の主サーバー名に書き込み可能 DC を返します（[4.7節](#ch16-observe-readonly-dns)）。この一連の動作を[図16-8](#figure-16-read-only-domain-controllers-08)に示します。

<a id="figure-16-read-only-domain-controllers-08" name="figure-16-read-only-domain-controllers-08"></a>

![図16-8 読み取り専用プライマリ DNS ゾーンにおける動的更新の宛先と同期](../images/16-read-only-domain-controllers-08.png)

**図16-8**　読み取り専用プライマリ DNS ゾーンにおける動的更新の宛先と同期

[図16-8](#figure-16-read-only-domain-controllers-08)の仕組みにより、支店のクライアントは通常の名前解決をすべてローカルの RODC で処理でき、レコード登録時だけ書き込み可能 DNS サーバーと通信します。そのため、支店と本社の間にファイアウォールがある環境では、RODC から書き込み可能 DC への複製ポートだけでは不足します。**支店のクライアント端末から本社の書き込み可能 DNS サーバーへの DNS 動的更新（TCP／UDP 53）**、または DHCP サーバーによる代理登録経路を設計しておく必要があります[[5]](#ch16-ref-5)。

RODC 自身が DNS へ登録する SRV レコードは[第15章 2.6.3節](15-global-catalog.md#ch15-observe-gc-dns-rodc)で確認したとおり、サイト固有のレコード（`_ldap._tcp.<サイト名>._sites...`）に限られ、ドメイン全体向けの汎用 SRV レコードには登録されません[[5]](#ch16-ref-5)。これにより、他サイトのクライアントが誤って支店の RODC を選んでしまう事態を防いでいます。また、RODC 上の DNS サーバーではゾーンのプロパティ変更や手動のレコード追加は許可されず、管理操作はすべて書き込み可能 DNS サーバー側で行います。

さらに詳しく：[第5章 2.2節](05-dns-ad.md#ch05-ad-zone-storage)、[第15章 2.6.3節](15-global-catalog.md#ch15-observe-gc-dns-rodc)

実機で確かめる：[4.7 RODC 上の読み取り専用 DNS ゾーン構成を確認する](#ch16-observe-readonly-dns)

<a id="ch16-role-separation" name="ch16-role-separation"></a>

### 2.8 管理者役割の分離

書き込み可能な DC では、サーバー OS のローカル管理者（`BUILTIN\Administrators`）がそのままドメイン全体の特権グループ（`Domain Admins`）と結び付くため、ハードウェア保守や OS パッチ適用のためだけに支店の担当者へ管理者権限を渡すことができません。RODC では、サーバーのローカル保守権限とドメインの管理権限を切り離す**管理者役割の分離**（Administrator Role Separation）が用意されています[[1]](#ch16-ref-1)。

具体的には、管理者が RODC のコンピューターオブジェクトにある `managedBy` 属性へ支店担当者（一般のドメインユーザーまたはセキュリティグループ）を割り当て、RODC 上で `dsmgmt` の `local roles`（または展開時の `-DelegatedAdministratorAccountName` 指定）によってローカルの `BUILTIN\Administrators` へ登録します[[1]](#ch16-ref-1)。委任された担当者は、RODC サーバーへ対話ログオンしてドライバー更新、イベントログ確認、サービス再起動、バックアップ取得といったサーバー保守を行えますが、Domain Admins 権限は持たないため、他の DC やドメイン全体のアカウント・GPO を変更できません。

RODC の展開自体を 2段階に分けて本社と支店で分担する**ステージ済み展開**では、第1段階で本社の管理者が RODC のアカウントを事前に作成し、第2段階で支店の担当者が未参加のサーバーをそのアカウントへ接続します。`managedBy` へ委任する支店担当者のアカウントは必ず標準ユーザーとし、Domain Admins などの特権グループ所属アカウントを委任先にしないことが前提です。支店担当者自身のアカウントを RODC にキャッシュさせる場合も、管理者は、そのアカウントに与える権限を RODC 1台の管理に限ってください[[1]](#ch16-ref-1)[[6]](#ch16-ref-6)。

さらに詳しく：[第24章 3.2節](24-installation-promotion.md#ch24-staged-rodc)

実機で確かめる：[4.3 専用 krbtgt リンクと管理者委任属性を確認する](#ch16-observe-krbtgt-link)

<a id="ch16-compromise-radius" name="ch16-compromise-radius"></a>

### 2.9 RODC の盗難・侵害時における影響範囲と回復の境界

RODC を導入する最大の理由は、物理的な盗難やローカル侵害が発生した際に、被害が及ぶ範囲を特定でき、その範囲だけを回復すればよい点にあります[[6]](#ch16-ref-6)。ただし、被害をその拠点にとどめられるかどうかは、侵害前の PRP と権限委任の運用が守られていたかに大きく左右されます。[図16-9](#figure-16-read-only-domain-controllers-09)は、適切に運用された RODC が盗難された場合と、特権アカウントのキャッシュや誤った委任があった場合の影響範囲を対比しています。

<a id="figure-16-read-only-domain-controllers-09" name="figure-16-read-only-domain-controllers-09"></a>

![図16-9 RODC の物理盗難・侵害時における影響範囲の対比](../images/16-read-only-domain-controllers-09.png)

**図16-9**　RODC の物理盗難・侵害時における影響範囲の対比

[図16-9](#figure-16-read-only-domain-controllers-09)のとおり、特権アカウントを一切キャッシュさせず、FAS と単方向複製が維持されていた場合、盗難された RODC から攻撃者が抽出できる秘密は次の3種類に限られます[[6]](#ch16-ref-6)。

1. その RODC 自身のコンピューターアカウントパスワード
2. その RODC に紐づく専用 `krbtgt_<番号>` の鍵
3. その RODC の `msDS-RevealedUsers` に記録されているアカウントのパスワードハッシュおよび Kerberos 鍵

この場合の回復手順は明確です。管理者は書き込み可能 DC 側で対象 RODC のコンピューターアカウントを削除（メタデータクリーンアップを含む）すると、連動して専用の `krbtgt_<番号>` も削除・無効化され、その RODC が発行した TGT はすべて失効します[[6]](#ch16-ref-6)。続けて、削除ウィザードのオプションまたは事前にエクスポートした `msDS-RevealedUsers` の一覧に基づき、キャッシュされていたユーザーアカウントのパスワードリセットとコンピューターアカウントのリセット（または再参加）を実行します。この手順により、ドメイン共通の `krbtgt` や他拠点のアカウント、BitLocker 回復鍵・Windows LAPS パスワードへ影響を出さずに回復を完了できます[[6]](#ch16-ref-6)。RODC のコンピューターアカウントを削除するときのダイアログには、その RODC にキャッシュされていたユーザーアカウントのパスワードをすべてリセットする選択肢（既定で選択）と、コンピューターアカウントについての同様の選択肢があり、選ぶと該当アカウントのパスワードを一括でリセットできます[[6]](#ch16-ref-6)。コンピューターアカウントをリセットした場合、そのコンピューターはドメインへ再参加する必要があります。

一方、PRP の拒否リストから特権グループを外して Domain Admins などの資格情報をキャッシュさせてしまった場合、盗難の影響はドメイン全体、さらにはフォレスト全体に及びます。RODC 上で Domain Admins が対話ログオンしてメモリー上に資格情報を残していた場合も同様で、RODC の盗難がそのままドメイン全体・フォレスト全体の侵害につながります[[6]](#ch16-ref-6)。この状態では RODC の削除だけでは安全に戻せず、[第66章](66-post-compromise-forest-recovery.md#ch66-overview)で解説するフォレスト回復とドメイン共通 `krbtgt` の二重リセットが必要になります。RODC は物理的な保護が弱い拠点に置くため、BitLocker によるボリューム暗号化（Trusted Platform Module（TPM）連携）を併用して、電源断後にディスクを抜き取られても `NTDS.dit` を読み出されないようにしておくと、被害をさらに抑えられます。

さらに詳しく：[3.1 専用 krbtgt と 32ビット kvno による KDC ルーティング](#ch16-secondary-krbtgt)、[第66章 2.7節](66-post-compromise-forest-recovery.md#ch66-credential-rotation)

実機で確かめる：[4.3 専用 krbtgt リンクと管理者委任属性を確認する](#ch16-observe-krbtgt-link)、[4.8 RODC の認証・複製・更新障害を切り分ける](#ch16-diagnosis)

<a id="ch16-observations" name="ch16-observations"></a>

### 2.10 状態の確認に使う値とコマンド

RODC の健全性と保護境界が意図どおりに機能しているかは、コンピューターオブジェクトの属性、スキーマ定義、複製メタデータ、DNS ゾーン属性を組み合わせて確かめます。代表的な観測点と確認コマンドは次のとおりです。

| 確認する値・記録 | 何を示すか | 主な確認コマンド | 説明と実例の節 |
| --- | --- | --- | --- |
| `IsReadOnly`・`IsGlobalCatalog` | DC が RODC かどうか、GC を兼務しているか | `Get-ADDomainController -Filter *` | [2.1節](#ch16-overview-compare)、[4.2節](#ch16-observe-rodc-status) |
| `msDS-KrbTgtLink`・`managedBy` | RODC に紐づく専用 `krbtgt_<番号>` と委任管理者 | `Get-ADComputer <RODC> -Properties msDS-KrbTgtLink,managedBy` | [2.8節](#ch16-role-separation)、[3.1節](#ch16-secondary-krbtgt)、[4.3節](#ch16-observe-krbtgt-link) |
| PRP の許可・拒否グループ | キャッシュを許可・拒否する主体の一覧 | `Get-ADDomainControllerPasswordReplicationPolicy` | [2.4節](#ch16-prp)、[4.4節](#ch16-observe-prp) |
| `msDS-RevealedUsers`・`msDS-AuthenticatedToAccountlist` | 実際に秘密がキャッシュされた主体と認証経由履歴 | `Get-ADDomainControllerPasswordReplicationPolicyUsage` | [2.4節](#ch16-prp)、[2.9節](#ch16-compromise-radius)、[4.8節](#ch16-diagnosis) |
| `searchFlags` ビット `512`（`0x200`） | RODC へ複製されない FAS 対象属性の一覧 | `Get-ADObject`（Schema NC のビット一致フィルター） | [2.3節](#ch16-fas)、[4.5節](#ch16-observe-fas) |
| 複製パートナー（Inbound／Outbound） | 受信元 DC と、送信パートナーが 0件であること | `Get-ADReplicationPartnerMetadata -Target <RODC>` | [2.2節](#ch16-unidirectional-replication)、[4.6節](#ch16-observe-unidirectional-repl) |
| DNS ゾーンの `ReadOnly` 属性 | RODC 上の AD 統合ゾーンが読み取り専用であること | `dnscmd <RODC> /enumzones` | [2.7節](#ch16-readonly-dns)、[4.7節](#ch16-observe-readonly-dns) |

<a id="ch16-details" name="ch16-details"></a>

## 3. 詳細：RODC を支える内部構造とプロトコル動作

<a id="ch16-secondary-krbtgt" name="ch16-secondary-krbtgt"></a>

### 3.1 専用 krbtgt と 32ビット kvno による KDC ルーティング

前提：[2.5 認証要求の分岐：キャッシュ済みローカル完結とハブ転送](#ch16-auth-flow)、[2.9 RODC の盗難・侵害時における影響範囲と回復の境界](#ch16-compromise-radius)

Kerberos では、ドメイン内のすべての書き込み可能 DC がドメイン共通の `krbtgt` アカウントの鍵を共有して TGT を暗号化・復号します。しかし、RODC に共通の `krbtgt` 鍵を持たせると、RODC が 1台盗難されただけでドメイン内のどのアカウントの TGT でも偽造できてしまいます。そこで Windows Server 2008 以降の AD DS は、RODC を作成するたびに `CN=Users` コンテナー配下へ `krbtgt_<番号>`（`1`〜`65535` のランダム番号、例：`krbtgt_29876`）という RODC 専用のアカウントを自動生成します[[7]](#ch16-ref-7)[[9]](#ch16-ref-9)。

RODC と専用 `krbtgt_<番号>` の結び付きと、Kerberos Protocol Extensions（[MS-KILE]）における鍵識別は次の属性とフィールドで実現されます[[7]](#ch16-ref-7)[[9]](#ch16-ref-9)。

- **`msDS-KrbTgtLink`（RODC コンピューターオブジェクト）**：紐づく `CN=krbtgt_<番号>,CN=Users,...` の識別名（[DN](../GLOSSARY.md#term-dn)）を保持する順方向リンク属性です。逆方向リンクは `msDS-KrbTgtLinkBL` として `krbtgt_<番号>` 側に現れます。
- **`msDS-SecondaryKrbTgtNumber`（`krbtgt_<番号>` オブジェクト）**：その RODC に割り当てられた 1〜65535 の固有番号（例：`29876`）を保持します。
- **TGT 内の 32ビット `kvno`（Key Version Number）**：[MS-KILE] の仕様では、32ビット符号なし整数である `kvno` を上位 16ビットと下位 16ビットに分割します[[9]](#ch16-ref-9)。書き込み可能 DC が発行する TGT は上位 16ビットが `0`（ドメイン共通 `krbtgt` を意味する）になり、RODC が発行する TGT は上位 16ビットに `msDS-SecondaryKrbTgtNumber`、下位 16ビットにその `krbtgt_<番号>` アカウントの鍵バージョン番号（`msDS-KeyVersionNumber`）が格納されます[[9]](#ch16-ref-9)。たとえば `msDS-SecondaryKrbTgtNumber = 29876`（`0x74B4`）かつ鍵バージョン `2` の場合、TGT の `kvno` は `0x74B40002`（10進数 `1957953538`）となります。

クライアントが RODC から受け取った TGT を提示して TGS-REQ を別の書き込み可能 DC へ送った場合、受け取った書き込み可能 DC は TGT の `kvno` の上位 16ビットを確認します。値が `0` 以外であれば、書き込み可能 DC は対応する `krbtgt_<番号>` アカウントを検索し、その鍵で TGT を復号して特権属性証明書（PAC）の署名を検証します[[9]](#ch16-ref-9)。この 32ビット `kvno` によるルーティング構造を[図16-10](#figure-16-read-only-domain-controllers-10)に示します。

<a id="figure-16-read-only-domain-controllers-10" name="figure-16-read-only-domain-controllers-10"></a>

![図16-10 専用 krbtgt_<番号> と 32ビット kvno 上位・下位による KDC ルーティング](../images/16-read-only-domain-controllers-10.png)

**図16-10**　専用 krbtgt\_&lt;番号&gt; と 32ビット kvno 上位・下位による KDC ルーティング

[図16-10](#figure-16-read-only-domain-controllers-10)の仕組みには、セキュリティ上のもう 1つの重要な特性があります。書き込み可能 DC は RODC 発行の TGT を検証する際、その TGT に含まれる主体が本当にその RODC の `msDS-RevealedUsers` に登録されているか、かつ PRP で禁止された特権アカウントではないかも検査します[[9]](#ch16-ref-9)。仮に侵害された RODC が自分の `krbtgt_<番号>` 鍵を使って Domain Admins の偽造 TGT を生成しても、書き込み可能 DC はそのアカウントが RODC へ公開されていないことを検出して TGS-REQ を拒否します[[9]](#ch16-ref-9)。こうして、RODC 専用 `krbtgt_<番号>` の漏えいによる偽造範囲は、その RODC に実際にキャッシュされた一般アカウントだけに封じ込められます。

RODC は他の RODC の `krbtgt_<番号>` の鍵を持ちません。そのため、RODC01 が発行した TGT をクライアントが別サイトの RODC02 へ提示した場合、RODC02 は `krbtgt_<RODC01番号>` を復号できず、要求を書き込み可能 DC へ転送して検証します。

実機で確かめる：[4.3 専用 krbtgt リンクと管理者委任属性を確認する](#ch16-observe-krbtgt-link)、[4.8 RODC の認証・複製・更新障害を切り分ける](#ch16-diagnosis)

<a id="ch16-drsr-secrets" name="ch16-drsr-secrets"></a>

### 3.2 通常の複製と EXOP_REPL_SECRETS による資格情報の複製の制御

前提：[2.2 単方向複製のトポロジー（AD DS と DFSR SYSVOL）](#ch16-unidirectional-replication)、[2.3 フィルター対象属性セット（FAS）による機密属性の除外](#ch16-fas)、[2.4 パスワード複製ポリシー（PRP）と評価順序](#ch16-prp)

書き込み可能 DC 同士の複製では、各 DC がドメインルートに対して `DS-Replication-Get-Changes` と `DS-Replication-Get-Changes-All` の拡張アクセス権を持ちます。そのため、通常の属性と一緒に、パスワード秘密（`unicodePwd`、`dBCSPwd`、`supplementalCredentials`、`ntPwdHistory` など）も一括で取得します（[第30章 3.3節](30-passwords-secrets.md#ch30-exposure)）。一方、RODC のコンピューターアカウント（`Enterprise Read-only Domain Controllers` グループ）には `DS-Replication-Get-Changes-All` が付与されず、代わりに **`DS-Replication-Get-Changes-In-Filtered-Set`** 権限だけが付与されます[[8]](#ch16-ref-8)。

この権限分離により、[MS-DRSR] の `IDL_DRSGetNCChanges` は RODC に対して次の 2系統の動作に厳密に分かれます[[8]](#ch16-ref-8)。

1. **通常のディレクトリ複製（拡張操作なし）**：書き込み可能 DC は、要求元が RODC であると判定すると、すべてのパスワード秘密属性と FAS 対象属性（`searchFlags` ビット `0x200`）を応答パケットから取り除きます。要求元が RODC かどうかは、`Enterprise Read-only Domain Controllers` への所属と、`DS-Replication-Get-Changes-All` を持たないことで判定します[[4]](#ch16-ref-4)[[8]](#ch16-ref-8)。
2. **単一オブジェクトの秘密取得（拡張操作 `EXOP_REPL_SECRETS`）**：RODC が特定の 1アカウントのパスワード秘密を取得したいときだけ、対象オブジェクトの識別名（DN）を指定して `ulExtendedOp = EXOP_REPL_SECRETS` を呼び出します[[8]](#ch16-ref-8)。要求を受けた書き込み可能 DC は、その RODC オブジェクトの `msDS-NeverRevealGroup` と `msDS-RevealOnDemandGroup` を評価し、拒否に該当せず許可に含まれる場合だけ、対象 1件の秘密属性を返して `msDS-RevealedUsers` へ記録します[[8]](#ch16-ref-8)。

通常複製と単一秘密取得の分離構造を[図16-11](#figure-16-read-only-domain-controllers-11)に示します。

<a id="figure-16-read-only-domain-controllers-11" name="figure-16-read-only-domain-controllers-11"></a>

![図16-11 通常の複製（拡張操作なし）と単一秘密取得（EXOP_REPL_SECRETS）の分離](../images/16-read-only-domain-controllers-11.png)

**図16-11**　通常の複製（拡張操作なし）と単一秘密取得（EXOP\_REPL\_SECRETS）の分離

[図16-11](#figure-16-read-only-domain-controllers-11)の構造により、RODC は一括複製で他アカウントのパスワードを引き出すことも、PRP に反するアカウントの秘密を `EXOP_REPL_SECRETS` で取得することもできません。RODC のコンピューターオブジェクトには、`userAccountControl` の `PARTIAL_SECRETS_ACCOUNT`（`0x04000000`）ビットが立ち、`primaryGroupID` が `521`（`Read-only Domain Controllers`）に設定されます。書き込み可能 DC はこれで RODC を識別します[[7]](#ch16-ref-7)。さらに、`msDS-RevealedUsers` に記録されたアカウントのパスワードが書き込み可能 DC 上で変更されると、書き込み可能 DC は次回の複製で、RODC 側の資格情報の更新またはキャッシュの無効化を反映します[[3]](#ch16-ref-3)[[8]](#ch16-ref-8)。

実機で確かめる：[4.4 パスワード複製ポリシーの許可・拒否グループ構成を確認する](#ch16-observe-prp)、[4.5 スキーマのフィルター対象属性セットを確認する](#ch16-observe-fas)、[4.6 AD DS の単方向複製を確認する](#ch16-observe-unidirectional-repl)

<a id="ch16-app-compat" name="ch16-app-compat"></a>

### 3.3 アプリケーション互換性と管理サービスアカウントの制約

前提：[2.5 認証要求の分岐：キャッシュ済みローカル完結とハブ転送](#ch16-auth-flow)、[2.6 書き込み要求のリフェラルと Netlogon セキュアチャネル](#ch16-write-referral)

RODC を支店サイトへ導入した後に起きやすいトラブルの多くは、RODC 自身の故障ではなく、アプリケーションやサービスアカウントが「最寄りの DC は常に書き込み可能である」と暗黙に仮定している点に起因します[[1]](#ch16-ref-1)[[5]](#ch16-ref-5)。主な制約は次の 3点です。

- **LDAP リフェラル非対応アプリケーション**：`DsGetDcName` で `DS_WRITABLE_REQUIRED` フラグを指定せずに最寄り DC を取得し、そのまま LDAP 書き込みを試みる古いアプリケーションは、RODC から返る [LDAP リフェラル](../GLOSSARY.md#term-ldap-referral)を追従できずに失敗します[[5]](#ch16-ref-5)。対策としては、アプリケーション側で `DS_WRITABLE_REQUIRED` を指定するか、書き込み先として本社サイトの書き込み可能 DC を明示します。
- **NTLM パススルー認証とキャッシュの制限**：RODC に資格情報がキャッシュされていないアカウントが NTLM で認証する場合、RODC は Netlogon セキュアチャネル越しに書き込み可能 DC へパススルー検証を転送します。WAN 切断時はこの転送がタイムアウトし、NTLM 認証が失敗します。また、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）が設定されていない業務アプリや IP アドレス直指定の接続は NTLM にフォールバックしやすいため、支店内で利用するサーバーは Kerberos 認証が成功する構成にしておくことが安定稼働につながります。
- **gMSA と dMSA の利用条件**：グループ管理サービスアカウント（gMSA）のパスワードは、鍵配布サービス（KDS）が提供する鍵をもとに DC が計算します[[10]](#ch16-ref-10)。KDS のルートキー属性（`msKds-*`）は、[2.3節](#ch16-fas)で確認したとおり FAS 対象（`searchFlags = 640`）のため、RODC には複製されません。委任された管理サービスアカウント（dMSA）は Windows Server 2025 で追加されたアカウントです[[11]](#ch16-ref-11)。RODC 配下のサイトに dMSA を使うサーバーを置く場合は、[第35章 2.5.2節](35-managed-service-accounts.md#ch35-dmsa-host-identity-8cefaea)で扱う OS バージョンの条件と、[第35章 2.6.6節](35-managed-service-accounts.md#ch35-dmsa-migration-b6613b6)で扱う RODC 配下のホストの条件を確認します。

<a id="ch16-version-differences" name="ch16-version-differences"></a>

### 3.4 バージョンによる違いと歴史的背景

前提：[2.2 単方向複製のトポロジー（AD DS と DFSR SYSVOL）](#ch16-unidirectional-replication)、[3.1 専用 krbtgt と 32ビット kvno による KDC ルーティング](#ch16-secondary-krbtgt)

RODC は Windows Server 2008 で導入され、[フォレスト機能レベル](../GLOSSARY.md#term-ffl)（FFL）および[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）が Windows Server 2003 以上の環境で `adprep /rodcprep` を実行して展開できるようになりました[[1]](#ch16-ref-1)。現行サポート対象の Windows Server 2016 以降では RODC の基本アーキテクチャは共通していますが、セキュリティ機能や連携する周辺機能に世代差があります。

| 項目 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
| --- | --- | --- | --- | --- |
| SYSVOL 複製の前提 | 旧ファイル複製サービス（[FRS](../GLOSSARY.md#term-frs)）または DFSR（FRS をサポートする最後のリリース。機能レベル 2016 のドメインでは DFSR が必須）[[17]](#ch16-ref-17) | DFSR（FRS はサポート外） | DFSR（FRS はサポート外） | DFSR（FRS はサポート外） |
| データベースページサイズ | 8KB 固定 | 8KB 固定 | 8KB 固定 | 新規に昇格した DC は [32KB ページ](../GLOSSARY.md#term-32kb-pages)対応のデータベースを 8KB ページ互換モードで作成する。32KB ページへの切り替えは、全 DC が Windows Server 2025 で機能レベルが 2025 のときに、任意機能として明示的に有効化する（[第4章](04-database-32k-pages.md#ch04-overview)）[[13]](#ch16-ref-13) |
| Windows LAPS 属性の FAS 保護 | `Update-LapsADSchema` で追加される `msLAPS-Password` と暗号化パスワード系の属性に `searchFlags = 904`（`512` を含む）。`msLAPS-PasswordExpirationTime` は `0` で FAS 対象外[[14]](#ch16-ref-14) | 同左 | 同左 | 最初の Windows Server 2025 [DC の昇格](../GLOSSARY.md#term-dc-promotion)でスキーマに `msLAPS-CurrentPasswordVersion`（`904`）が加わる。ほかの属性は引き続き `Update-LapsADSchema` で追加される[[14]](#ch16-ref-14) |
| Kerberos の暗号化の種類・PAC 強化 | 更新プログラムで PAC 署名強化を適用 | 更新プログラムで PAC 署名強化を適用 | 更新プログラムで PAC 署名強化を適用 | Advanced Encryption Standard（AES）既定強化・dMSA 対応・TLS 1.3 強化 |
| `adprep /rodcprep` の要否 | ステージなしの最初の RODC を昇格するときに自動で実行される。ステージ済み展開では、事前に `adprep /rodcprep` を実行する[[16]](#ch16-ref-16) | 同左 | 同左 | 同左 |

Windows Server 2003 以前の環境から長期アップグレードしてきたフォレストでは、稀に `adprep /rodcprep` の適用漏れにより `DomainDnsZones` や `ForestDnsZones` のアプリケーションパーティションへ `Enterprise Read-only Domain Controllers` の複製権限が不足していることがあります。その場合は RODC の昇格前の検査でエラーになるため、Enterprise Admins のメンバーが `adprep /rodcprep` を実行します。このコマンドは、各ドメインの[インフラストラクチャ マスター](../GLOSSARY.md#term-infrastructure-master)へ接続して、アプリケーション ディレクトリ パーティションの権限を更新します。フォレストで 1 回実行すれば足ります[[15]](#ch16-ref-15)。

<a id="ch16-values" name="ch16-values"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.3 フィルター対象属性セット（FAS）による機密属性の除外](#ch16-fas)、[2.4 パスワード複製ポリシー（PRP）と評価順序](#ch16-prp)、[3.1 専用 krbtgt と 32ビット kvno による KDC ルーティング](#ch16-secondary-krbtgt)

RODC の動作と保護境界を決める主要な属性、既定値、ビット定義は次のとおりです。

| 設定項目・属性 | 既定値・仕様値 | 役割と注意点 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| `searchFlags` の FAS ビット | `512`（`0x200`、`fRODCFILTEREDATTRIBUTE`） | このビットが立つ属性を RODC への複製から除外 | [2.3節](#ch16-fas) | [4.5節](#ch16-observe-fas) |
| `userAccountControl` の RODC フラグ | `0x04000000`（`PARTIAL_SECRETS_ACCOUNT`） | コンピューターオブジェクトを RODC として識別 | [3.2節](#ch16-drsr-secrets) | [4.2節](#ch16-observe-rodc-status) |
| `primaryGroupID`（RODC） | `521`（`Read-only Domain Controllers`） | 書き込み可能 DC（`516`）と区別するプライマリグループの[相対識別子](../GLOSSARY.md#term-rid)（RID） | [3.2節](#ch16-drsr-secrets) | [4.2節](#ch16-observe-rodc-status) |
| `msDS-SecondaryKrbTgtNumber` | `1`〜`65535` の一意な整数 | TGT の 32ビット `kvno` 上位 16ビットへ格納し専用 `krbtgt` を特定 | [3.1節](#ch16-secondary-krbtgt) | [4.3節](#ch16-observe-krbtgt-link) |
| `msDS-RevealOnDemandGroup` 既定値 | `Allowed RODC Password Replication Group`（空） | 既定では RODC 自身と専用 `krbtgt_<番号>` を除いてパスワードをキャッシュしない | [2.4節](#ch16-prp) | [4.4節](#ch16-observe-prp) |
| `msDS-NeverRevealGroup` 既定値 | `Denied RODC Password Replication Group` と 4つの組み込み管理者グループ | 拒否は許可に常に優先し、特権アカウントのキャッシュを阻止 | [2.4節](#ch16-prp) | [4.4節](#ch16-observe-prp) |
| RODC 向け通常複製権限 | `DS-Replication-Get-Changes-In-Filtered-Set` | `Get-Changes-All` を持たず、通常複製で秘密を受け取れない | [3.2節](#ch16-drsr-secrets) | [4.6節](#ch16-observe-unidirectional-repl) |
| DFSR SYSVOL メンバー設定 | `msDFSR-ReadOnly = TRUE` | RODC 上の SYSVOL へのローカル変更とその送信を遮断 | [2.2節](#ch16-unidirectional-replication) | [第13章 4.3.4節](13-sysvol-dfsr.md#ch13-observe-sysvol-subscription-dfsr) |

<a id="ch16-hands-on" name="ch16-hands-on"></a>

## 4. 実機で確かめる：RODC の構成・フィルター属性・PRP・単方向複製

<a id="ch16-ho-tools" name="ch16-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本節以降の手順は、本社サイトと支店サイトにまたがる `ad.example.com` ドメインを例にします。サイト配置とドメインコントローラーの複製関係を[図16-12](#figure-16-read-only-domain-controllers-12)に示します。

<a id="figure-16-read-only-domain-controllers-12" name="figure-16-read-only-domain-controllers-12"></a>

![図16-12 実機確認環境のサイト配置とドメインコントローラーの役割構成](../images/16-read-only-domain-controllers-12.png)

**図16-12**　実機確認環境のサイト配置とドメインコントローラーの役割構成

[図16-12](#figure-16-read-only-domain-controllers-12)の環境では、本社サイト（`Default-First-Site-Name`）に書き込み可能 DC（`dc01`）が配置され、支店サイト（`Osaka`）に書き込み可能 DC（`dc03`）と RODC（`rodc01`）が配置されています。

使用する道具は、Active Directory PowerShell モジュール（`Get-ADDomainController`、`Get-ADComputer`、`Get-ADDomainControllerPasswordReplicationPolicy`、`Get-ADObject`、`Get-ADReplicationPartnerMetadata`、`Get-ADUser`）、DNS 管理コマンド `dnscmd`、Windows ファイアウォール管理コマンドレット（`New-NetFirewallRule`・`Remove-NetFirewallRule`）です。ファイアウォール管理コマンドレットは、4.8節で一時的な WAN 切断を再現するために使います。

4.2節〜4.7節は本社サイトの書き込み可能 DC またはリモートサーバー管理ツール（RSAT）導入済みの管理端末から実行し、4.8節の WAN 切断比較は `rodc01` 上で実行します。

| 項目 | 内容 |
| --- | --- |
| 必要な権限 | Domain Users（一部の属性、複製メタデータ、DNS ゾーンの列挙を参照する場合）。4.4節〜4.6節・4.8節の試験用オブジェクトとファイアウォール規則の操作には、Domain Admins または `rodc01` のローカル管理者権限が必要 |
| 状態を変える操作 | 4.2節・4.3節・4.7節は参照のみ。4.4節では試験用ユーザー 2件を作成して PRP グループへ一時追加し、`repadmin /rodcpwdrepl` による事前複製後に削除する。4.5節・4.6節では試験用コンピューターオブジェクト 1件を作成して属性書き込みと複製を比較し、確認後に削除する。4.8節では試験用ユーザー 2件を作成し、書き込み可能 DC 向けの送信を遮断する一時ファイアウォール規則（`RODC-WANCut`）で WAN 切断を再現した直後に、規則と試験用ユーザーを削除して元の状態へ戻す |
| 試験用オブジェクト | `OU=Tests,DC=ad,DC=example,DC=com` 配下に作成する `prp-allow01`・`prp-both01`（4.4節）、`rodc-fas-t01`（4.5節・4.6節）、および `u-rodc-cached`・`u-rodc-uncached`（4.8節）。各節の末尾で削除して元の状態へ戻す。`OU=Tests` は次の準備でなければ作り、作成した場合だけ 4.8節の後に削除する |

4.4節以降の試験用オブジェクトは、[組織単位](../GLOSSARY.md#term-ou)（OU）の `OU=Tests` に作ります。次のコマンドで、なければ作り、作ったかどうかをファイルに残します。`OU=Tests` はほかの章の試験用オブジェクトの親にもなるため、この準備で作った場合だけ、4.8節までの確認を終えた後に、空であることを確かめてから削除してください（削除のコマンドは 4.8節の末尾にあります）。

```powershell
# 4.4節以降の準備：試験用の親 OU がなければ作り、作ったかどうかをファイルに残す
$createdTestsOU = $false
if (-not (Get-ADOrganizationalUnit -Server dc01 -Filter "Name -eq 'Tests'" -SearchBase 'DC=ad,DC=example,DC=com' -SearchScope OneLevel)) {
    New-ADOrganizationalUnit -Server dc01 -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false
    $createdTestsOU = $true
}
$createdTestsOU | Export-Clixml "$env:TEMP\rodc-handson-tests-ou.xml"
```

<a id="ch16-observe-rodc-status" name="ch16-observe-rodc-status"></a>

### 4.2 RODC の読み取り専用状態とグローバルカタログ兼務を確認する

ドメイン内の全 DC の中から RODC を識別し、所属サイト、読み取り専用フラグ（`IsReadOnly`）、グローバルカタログ兼務（`IsGlobalCatalog`）の組を確かめます（[2.1節](#ch16-overview-compare)）。書き込み可能 DC 上の PowerShell で次のコマンドを実行してください。

```powershell
Get-ADDomainController -Filter * |
  Select-Object Name, Site, IsReadOnly, IsGlobalCatalog, IPv4Address |
  Sort-Object Name |
  Format-Table -AutoSize
```

実行結果が[画面16-1](#ch16-screen-verify-16-01)です。

<a id="ch16-screen-verify-16-01" name="ch16-screen-verify-16-01"></a>

![画面16-1 Get-ADDomainController による RODC の IsReadOnly と IsGlobalCatalog の確認](../images/captures/VERIFY-16-01.png)

**画面16-1**　`Get-ADDomainController` による RODC の `IsReadOnly` と `IsGlobalCatalog` の確認

[画面16-1](#ch16-screen-verify-16-01)の `RODC01` の行は、`IsReadOnly` が `True`、`IsGlobalCatalog` が `True` で、サイト `Osaka` にある GC 兼務の RODC です。

| 項目 | 表示された値 | 読み方 |
| --- | --- | --- |
| `Name` | `RODC01` | 支店サイトに配置された読み取り専用 DC |
| `Site` | `Osaka` | 所属する [AD サイト](../GLOSSARY.md#term-ad-site)名（本社サイトとは別の支店サイト） |
| `IsReadOnly` | `True` | 読み取り専用 DC であることを示す（他の 4台は `False`） |
| `IsGlobalCatalog` | `True` | RODC でありながらグローバルカタログを兼務している状態 |
| `IPv4Address` | `10.10.10.14` | 支店サイト側で割り当てられた IPv4 アドレス |

<a id="ch16-observe-krbtgt-link" name="ch16-observe-krbtgt-link"></a>

### 4.3 専用 krbtgt リンクと管理者委任属性を確認する

RODC コンピューターオブジェクトに紐づく専用 `krbtgt_<番号>` アカウント（[3.1節](#ch16-secondary-krbtgt)）と、管理者役割の分離に使う `managedBy` 属性（[2.8節](#ch16-role-separation)）を確かめます。書き込み可能 DC 上の PowerShell で次のコマンドを実行してください。

```powershell
Get-ADComputer RODC01 -Properties 'msDS-KrbTgtLink', managedBy, 'msDS-RevealedUsers' |
  Select-Object Name, 'msDS-KrbTgtLink', managedBy |
  Format-List
```

実行結果が[画面16-2](#ch16-screen-verify-16-02)です。

<a id="ch16-screen-verify-16-02" name="ch16-screen-verify-16-02"></a>

![画面16-2 RODC コンピューターオブジェクトの msDS-KrbTgtLink と managedBy 属性の確認](../images/captures/VERIFY-16-02.png)

**画面16-2**　RODC コンピューターオブジェクトの `msDS-KrbTgtLink` と `managedBy` 属性の確認

[画面16-2](#ch16-screen-verify-16-02)では、`RODC01` の `msDS-KrbTgtLink` が専用の `krbtgt_29876` を指し、`managedBy` は空です。

| 項目 | 表示された値 | 読み方 |
| --- | --- | --- |
| `Name` | `RODC01` | 対象の RODC コンピューターオブジェクト |
| `msDS-KrbTgtLink` | `CN=krbtgt_29876,CN=Users,...` | ドメイン共通の `krbtgt` とは独立した RODC 専用の `krbtgt_<番号>` アカウント（番号 `29876`）へのリンク |
| `managedBy` | （空欄） | 支店担当者へのローカル管理者委任がまだ設定されていない状態 |

RODC が盗難された際に TGT を失効させる対象は、この `msDS-KrbTgtLink` が指す `krbtgt_29876` であり、ドメイン共通の `krbtgt` ではありません。

<a id="ch16-observe-prp" name="ch16-observe-prp"></a>

### 4.4 パスワード複製ポリシーの許可・拒否グループ構成を確認する

RODC に適用されているパスワード複製ポリシー（PRP）の許可リスト（`msDS-RevealOnDemandGroup`）と拒否リスト（`msDS-NeverRevealGroup`）の構成を確かめます（[2.4節](#ch16-prp)）。書き込み可能 DC 上の PowerShell で次の 2つのコマンドを実行してください。

```powershell
Get-ADDomainControllerPasswordReplicationPolicy -Identity RODC01 -Allowed |
  Select-Object Name, ObjectClass

Get-ADDomainControllerPasswordReplicationPolicy -Identity RODC01 -Denied |
  Select-Object Name, ObjectClass
```

実行結果が[画面16-3](#ch16-screen-verify-16-03)です。

<a id="ch16-screen-verify-16-03" name="ch16-screen-verify-16-03"></a>

![画面16-3 RODC のパスワード複製ポリシーにおける許可グループと拒否グループの確認](../images/captures/VERIFY-16-03.png)

**画面16-3**　RODC のパスワード複製ポリシーにおける許可グループと拒否グループの確認

[画面16-3](#ch16-screen-verify-16-03)では、`-Allowed` の出力に許可グループが 1つ、`-Denied` の出力に拒否グループが 5つ並んでいます。

| 項目 | 表示された値 | 読み方 |
| --- | --- | --- |
| `-Allowed`（許可リスト） | `Allowed RODC Password Replication Group` | キャッシュ許可の既定グループ（既定メンバーは空のため、明示追加までキャッシュされない） |
| `-Denied`（拒否リスト） | `Server Operators`、`Account Operators`、`Backup Operators`、`Denied RODC Password Replication Group`、`Administrators` | 既定の 5つの拒否グループ。許可リストと重複しても常に拒否が優先される |

続いて、許可リストと拒否リストの両方に所属させたときに拒否が常に優先される動作を、2つの試験用ユーザーで実測します。試験用の組織単位（OU、`OU=Tests,DC=ad,DC=example,DC=com`）に `prp-allow01` と `prp-both01` を作成し、`prp-allow01` を許可グループのみ、`prp-both01` を許可グループと拒否グループの両方に追加したうえで `repadmin /rodcpwdrepl` を実行します。確認を終えたら 2件の試験用ユーザーを削除し、RODC の保存済み資格情報からも消去して元に戻してください。

```powershell
# 事前準備：試験用ユーザーを 2 件作成し、PRP グループへ割り当てる
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
$pw = Read-Host -AsSecureString 'Temporary test user password'
foreach ($u in 'prp-allow01', 'prp-both01') {
  New-ADUser -Name $u -SamAccountName $u -Path $ou -AccountPassword $pw -Enabled $true -Server dc01
}
Add-ADGroupMember 'Allowed RODC Password Replication Group' -Members 'prp-allow01','prp-both01' -Server dc01
Add-ADGroupMember 'Denied RODC Password Replication Group'  -Members 'prp-both01' -Server dc01

# 所属グループ・事前複製（repadmin /rodcpwdrepl）・キャッシュ済み一覧を比較する
foreach ($u in 'prp-allow01', 'prp-both01') {
  "{0,-12} PRP groups: {1}" -f $u, ((Get-ADPrincipalGroupMembership $u -Server dc01 | ForEach-Object Name | Where-Object { $_ -like '*RODC*' }) -join ' + ')
}
foreach ($u in 'prp-allow01', 'prp-both01') {
  "{0,-12} -> " -f $u
  repadmin /rodcpwdrepl RODC01 DC01 (Get-ADUser $u -Server dc01).DistinguishedName | Select-String 'Successfully|Unable'
}
Get-ADDomainControllerPasswordReplicationPolicyUsage -Identity RODC01 -RevealedAccounts |
  Select-Object Name, ObjectClass |
  Format-Table -AutoSize

# 後片付け：試験用ユーザーを削除する
Remove-ADUser -Identity 'prp-allow01' -Server dc01 -Confirm:$false
Remove-ADUser -Identity 'prp-both01'  -Server dc01 -Confirm:$false
```

実行結果が[画面16-4](#ch16-screen-verify-16-15)です。

<a id="ch16-screen-verify-16-15" name="ch16-screen-verify-16-15"></a>

![画面16-4 PRP 許可のみと許可・拒否重複アカウントに対する repadmin /rodcpwdrepl と RevealedAccounts の比較](../images/captures/VERIFY-16-15.png)

**画面16-4**　PRP 許可のみと許可・拒否重複アカウントに対する `repadmin /rodcpwdrepl` と `RevealedAccounts` の比較

[画面16-4](#ch16-screen-verify-16-15)では、`prp-allow01` だけが `-RevealedAccounts` に現れ、`prp-both01` は拒否リストが優先されて複製に失敗しており、PRP の評価順序がそのまま現れています。

| アカウント | PRP グループ所属 | `repadmin /rodcpwdrepl` の結果 | `-RevealedAccounts` への反映 | 理由 |
| --- | --- | --- | --- | --- |
| `prp-allow01` | `Allowed RODC Password Replication Group` のみ | `Successfully replicated secrets ... on read-only DC RODC01 from full DC DC01.` | 一覧に追加される（`RODC01` と専用 `krbtgt_<番号>` に続いて表示） | 拒否リストに一致せず許可リストに一致するため、資格情報が RODC へ複製される |
| `prp-both01` | `Allowed` と `Denied` の両方 | `Unable to replicate secrets ... on read-only DC RODC01 from full DC DC01.` | 一覧に含まれない | 許可リストに所属していても拒否リストが常に優先されるため、資格情報の複製が拒否される |

<a id="ch16-observe-fas" name="ch16-observe-fas"></a>

### 4.5 スキーマのフィルター対象属性セットを確認する

スキーマ名前付けコンテキスト上で、`searchFlags` のビット `512`（`0x200`）が設定されているフィルター対象属性セット（FAS）の属性を抽出します（[2.3節](#ch16-fas)）。ビット一致ルール（`LDAP_MATCHING_RULE_BIT_AND`：`1.2.840.113556.1.4.803`）を使い、次のコマンドを実行します。

```powershell
$s = (Get-ADRootDSE).schemaNamingContext
Get-ADObject -SearchBase $s `
  -LDAPFilter '(&(objectCategory=attributeSchema)(searchFlags:1.2.840.113556.1.4.803:=512))' `
  -Properties lDAPDisplayName, searchFlags |
  Select-Object lDAPDisplayName, searchFlags |
  Sort-Object lDAPDisplayName |
  Select-Object -First 14 |
  Format-Table -AutoSize
```

実行結果が[画面16-5](#ch16-screen-verify-16-04)です。

<a id="ch16-screen-verify-16-04" name="ch16-screen-verify-16-04"></a>

![画面16-5 スキーマの searchFlags ビット 512 によるフィルター対象属性セット（FAS）の確認](../images/captures/VERIFY-16-04.png)

**画面16-5**　スキーマの `searchFlags` ビット `512` によるフィルター対象属性セット（FAS）の確認

[画面16-5](#ch16-screen-verify-16-04)の一覧には、BitLocker 回復鍵、KDS ルートキー、Windows LAPS の属性が、ビット `512` を含む `searchFlags` の値とともに並びます。

| 属性名（`lDAPDisplayName`） | `searchFlags` の値 | ビット内訳と意味 |
| --- | --- | --- |
| `msFVE-KeyPackage`・`msFVE-RecoveryPassword` | `664` | `512`（FAS）＋ `128`（機密）＋ `16`（`fCOPY`：オブジェクトのコピー時に属性値もコピーする指定）＋ `8`（削除時保持）。BitLocker 回復鍵を RODC へ複製しない |
| `msKds-RootKeyData` など `msKds-*`（11属性） | `640` | `512`（FAS）＋ `128`（機密）。gMSA・dMSA 用の KDS ルートキー関連属性を RODC へ複製しない |
| `msLAPS-CurrentPasswordVersion` | `904` | `512`（FAS）を含む Windows LAPS 管理属性。以降の `msLAPS-EncryptedPassword` なども同様に FAS 対象 |

続いて、FAS 対象属性が実際に RODC へ複製されないことを、書き込み可能 DC と RODC の間で属性値および複製メタデータを並べて確かめます。試験用 OU にコンピューターオブジェクト `rodc-fas-t01` を作成し、通常属性の `description` と FAS 対象属性の `msTPM-OwnerInformation`（`searchFlags` `664`、ビット `512`＝`0x200` を含む）の両方を書き込み可能 DC（`dc01`）で設定します。RODC への複製後に次のコマンドを実行してください。作成した試験用オブジェクトは [4.6節](#ch16-observe-unidirectional-repl)の確認後に削除します。

```powershell
# 事前準備：試験用コンピューター オブジェクトを作成し、通常属性と FAS 属性を設定する
$d = 'CN=rodc-fas-t01,OU=Tests,DC=ad,DC=example,DC=com'
New-ADComputer -Name 'rodc-fas-t01' -Path 'OU=Tests,DC=ad,DC=example,DC=com' -Server dc01
Set-ADObject $d -Server dc01 -Replace @{ description = 'replicated-to-rodc'; 'msTPM-OwnerInformation' = 'fas-test-owner-value' }
repadmin /syncall rodc01 'DC=ad,DC=example,DC=com' | Out-Null

# dc01 と rodc01 で属性値と複製メタデータを比較する
foreach ($s in 'dc01', 'rodc01') {
  $o = Get-ADObject $d -Server $s -Properties description, 'msTPM-OwnerInformation'
  "{0,-7} description={1}  msTPM-OwnerInformation={2}" -f $s, $o.description, $(if ($o.'msTPM-OwnerInformation') { $o.'msTPM-OwnerInformation' } else { '<empty>' })
}
'--- repadmin /showobjmeta dc01';   repadmin /showobjmeta dc01   $d | Select-String 'description|msTPM|entries'
'--- repadmin /showobjmeta rodc01'; repadmin /showobjmeta rodc01 $d | Select-String 'description|msTPM|entries'
```

実行結果が[画面16-6](#ch16-screen-verify-16-13)です。

<a id="ch16-screen-verify-16-13" name="ch16-screen-verify-16-13"></a>

![画面16-6 RWDC と RODC 間での FAS 対象属性 msTPM-OwnerInformation の値と複製メタデータの比較](../images/captures/VERIFY-16-13.png)

**画面16-6**　RWDC と RODC 間での FAS 対象属性 `msTPM-OwnerInformation` の値と複製メタデータの比較

[画面16-6](#ch16-screen-verify-16-13)の属性値と `repadmin /showobjmeta` の結果を比べると、RODC 側には `msTPM-OwnerInformation` の値も複製メタデータも存在せず、除外が複製の段階で行われていることが分かります。

| 確認項目 | 書き込み可能 DC（`dc01`） | RODC（`rodc01`） | 読み方 |
| --- | --- | --- | --- |
| `description` の値 | `replicated-to-rodc` | `replicated-to-rodc` | 通常属性はそのまま RODC へ複製される |
| `msTPM-OwnerInformation` の値 | `fas-test-owner-value` | `<empty>` | FAS ビット（`0x200`）を持つ属性は書き込み可能 DC から RODC へ送られない |
| `repadmin /showobjmeta` の総エントリ数 | `26 entries.` | `25 entries.` | RODC 側には `msTPM-OwnerInformation` のメタデータ行自体が存在しない（1属性分少ない） |
| `description` の発信元の更新シーケンス番号（USN）・時刻 | `251082`（`2026-12-02 10:04:17`） | `251082`（`2026-12-02 10:04:17`） | 通常属性は同じ発信元メタデータで正常に同期済みであり、複製遅延による欠落ではない |

<a id="ch16-observe-unidirectional-repl" name="ch16-observe-unidirectional-repl"></a>

### 4.6 AD DS の単方向複製を確認する

RODC が書き込み可能 DC からの受信パートナーだけを持ち、送信パートナーが 0件であることを確かめます（[2.2節](#ch16-unidirectional-replication)）。書き込み可能 DC 上の PowerShell で次のコマンドを実行してください。

```powershell
Get-ADReplicationPartnerMetadata -Target RODC01 -Partition * |
  Select-Object Partition, PartnerType, @{N='SourceDC';E={($_.Partner -split ',')[1]}}, LastReplicationResult |
  Format-Table -AutoSize

@(Get-ADReplicationPartnerMetadata -Target RODC01 -Partition * -PartnerType Outbound).Count
```

実行結果が[画面16-7](#ch16-screen-verify-16-05)です。

<a id="ch16-screen-verify-16-05" name="ch16-screen-verify-16-05"></a>

![画面16-7 RODC の複製パートナーが Inbound のみで Outbound が 0 件であることの確認](../images/captures/VERIFY-16-05.png)

**画面16-7**　RODC の複製パートナーが `Inbound` のみで `Outbound` が `0` 件であることの確認

[画面16-7](#ch16-screen-verify-16-05)の上段（`PartnerType` 列）と下段（`Outbound` 件数）の出力から、一覧に出た構成・スキーマ・自ドメイン・子ドメインの各パーティションが受信専用であることを読み取ります。

| 項目 | 表示された値 | 読み方 |
| --- | --- | --- |
| `PartnerType`（上段のパートナー一覧） | 8行すべて `Inbound` | 構成・スキーマ・自ドメイン・子ドメイン（GC 部分レプリカ）のすべてが受信専用 |
| `SourceDC` | `CN=DC03`・`CN=DC01` | 同一サイトと本社サイトの書き込み可能 DC を複製元としている |
| `LastReplicationResult` | すべて `0` | 一覧のすべてのパーティションの最新複製がエラーなしで完了している |
| `Outbound` 件数（下段の件数出力） | `0` | RODC から他の DC へ変更を送る送信パートナーが 1件も存在しない |

続いて、RODC への直接書き込みがリフェラルで拒否されること、および書き込み可能 DC から RODC を複製元にした受信複製がエラーで拒否されることを実測します。[4.5節](#ch16-observe-fas)で作成した試験用オブジェクト `rodc-fas-t01` に対し、`rodc01` と `dc01` それぞれへの `Set-ADObject` と、`dc03` から `rodc01` への強制複製（`repadmin /replicate`）を実行します。確認が終わったら試験用オブジェクトを削除して元に戻してください。

```powershell
$d  = 'CN=rodc-fas-t01,OU=Tests,DC=ad,DC=example,DC=com'
$nc = 'DC=ad,DC=example,DC=com'

# 1. RODC への直接書き込みは LDAP Referral で拒否される
try {
  Set-ADObject $d -Server rodc01 -Replace @{ description = 'write-to-rodc' }
} catch {
  "rodc01 write : $($_.Exception.GetType().Name) - $($_.Exception.Message)"
}

# 2. 書き込み可能 DC（dc01）への書き込みは成功する
Set-ADObject $d -Server dc01 -Replace @{ description = 'write-via-rwdc' }
'dc01  write : succeeded'
'dc01  description : ' + (Get-ADObject $d -Server dc01 -Properties description).description

# 3. 書き込み可能 DC（dc03）から RODC（rodc01）を複製元にした pull は拒否される
repadmin /replicate dc03 rodc01 $nc

# 後片付け：4.5節と本節で使った試験用オブジェクトを削除する
Remove-ADComputer -Identity 'rodc-fas-t01' -Server dc01 -Confirm:$false
```

実行結果が[画面16-8](#ch16-screen-verify-16-14)です。

<a id="ch16-screen-verify-16-14" name="ch16-screen-verify-16-14"></a>

![画面16-8 RODC への直接書き込みリフェラルと書き込み可能 DC からの逆方向複製拒否](../images/captures/VERIFY-16-14.png)

**画面16-8**　RODC への直接書き込みリフェラルと書き込み可能 DC からの逆方向複製拒否

[画面16-8](#ch16-screen-verify-16-14)では、`rodc01` への書き込みがリフェラルで拒否され、`dc01` への書き込みは成功し、`dc03` から `rodc01` を複製元にした複製は `8452` で失敗しています。

| 実行した操作 | 画面の出力 | 読み方 |
| --- | --- | --- |
| `Set-ADObject ... -Server rodc01` | `ADReferralException - A referral was returned from the server` | RODC は書き込み要求をローカルに適用せず、書き込み可能 DC への LDAP リフェラルを返す |
| `Set-ADObject ... -Server dc01` | `dc01 write : succeeded`・`description : write-via-rwdc` | 書き込み可能 DC に対しては同じ更新が即座にコミットされる |
| `repadmin /replicate dc03 rodc01 $nc` | `DsReplicaSync() failed with status 8452 (0x2104): The naming context is in the process of being removed or is not replicated from the specified server.` | 書き込み可能 DC は RODC を複製元とする受信接続オブジェクトを持たないため、逆方向の複製要求が `8452 (0x2104)` で拒否される |

<a id="ch16-observe-readonly-dns" name="ch16-observe-readonly-dns"></a>

### 4.7 RODC 上の読み取り専用 DNS ゾーン構成を確認する

RODC 上で稼働する DNS サーバーが、AD 統合ゾーンを読み取り専用（`ReadOnly`）として保持していることを確かめます（[2.7節](#ch16-readonly-dns)）。管理端末または書き込み可能 DC から次のコマンドを実行してください。

```powershell
dnscmd RODC01 /enumzones
```

実行結果が[画面16-9](#ch16-screen-verify-16-06)です。

<a id="ch16-screen-verify-16-06" name="ch16-screen-verify-16-06"></a>

![画面16-9 dnscmd /enumzones による RODC 上の ReadOnly DNS ゾーン構成の確認](../images/captures/VERIFY-16-06.png)

**画面16-9**　`dnscmd /enumzones` による RODC 上の `ReadOnly` DNS ゾーン構成の確認

[画面16-9](#ch16-screen-verify-16-06)では、ルートヒント、`_msdcs.<ドメイン>`、`<ドメイン>` の各ゾーンと条件付きフォワーダーの `Properties` 列が、いずれも `ReadOnly` です。

| ゾーン種別 | `Type` | `Storage` | `Properties` | 読み方 |
| --- | --- | --- | --- | --- |
| ルートヒント（`.`） | `Cache` | `AD-Domain` | `ReadOnly` | キャッシュゾーンも読み取り専用として複製 |
| `_msdcs.<ドメイン>` | `Primary` | `AD-Forest` | `ReadOnly` | フォレスト範囲の AD 統合ゾーンを読み取り専用プライマリで保持 |
| `<ドメイン>` | `Primary` | `AD-Domain` | `ReadOnly` | ドメイン範囲の AD 統合ゾーンを読み取り専用プライマリで保持 |
| `contoso.net` | `Forwarder` | `AD-Domain` | `ReadOnly` | 条件付きフォワーダーも読み取り専用として同期 |

続いて、RODC 上の読み取り専用 DNS ゾーンが実際の問い合わせと更新要求をどのように処理するかを、次の 3段階で確かめます。

1. RODC と書き込み可能 DC のそれぞれにゾーンの SOA レコードを問い合わせ、`PrimaryServer`（`NamePrimaryServer`）を比べます。
2. クライアント（例では `client01`）の参照先 DNS を一時的に RODC の IP アドレス（`10.10.10.14`）へ向けて `ipconfig /registerdns` を実行し、どの DC で発信更新が書かれて RODC へ複製されるかを `Get-ADReplicationAttributeMetadata` の `dnsRecord` 属性で追跡します。
3. 管理コマンド `dnscmd /recordadd` で RODC へ直接レコード追加を試み、拒否の応答を確認します。

```powershell
# [1] RODC と書き込み可能 DC でゾーンの SOA 応答（NamePrimaryServer）を比べる
@(
    @{ Asked = 'RODC01'; Ip = '10.10.10.14' }
    @{ Asked = 'DC01';   Ip = '10.10.10.11' }
) | ForEach-Object {
    $k = $_.Asked
    Resolve-DnsName 'ad.example.com' -Type SOA -Server $_.Ip -DnsOnly |
        Where-Object Type -eq 'SOA' |
        Select-Object @{ Name = 'Asked'; Expression = { $k } }, Name, PrimaryServer
} | Format-Table -AutoSize

# [2] client01 の DNS 参照先を一時的に RODC（10.10.10.14）へ切り替えて動的更新を実行し、元の設定へ戻す
$ifx = (Get-NetIPInterface -AddressFamily IPv4 -ConnectionState Connected | Select-Object -First 1).InterfaceIndex
$orig = (Get-DnsClientServerAddress -InterfaceIndex $ifx -AddressFamily IPv4).ServerAddresses
try {
    Set-DnsClientServerAddress -InterfaceIndex $ifx -ServerAddresses '10.10.10.14'
    ipconfig /registerdns | Out-Null
    Start-Sleep -Seconds 12
}
finally {
    Set-DnsClientServerAddress -InterfaceIndex $ifx -ServerAddresses $orig
}

# [3] DC 上で client01 の dnsRecord 複製メタデータを各 DC から確認する
$base = 'DC=client01,DC=ad.example.com,CN=MicrosoftDNS,DC=DomainDnsZones,DC=ad,DC=example,DC=com'
'DC01', 'DC03', 'RODC01' | ForEach-Object {
    $dc = $_
    Get-ADReplicationAttributeMetadata -Object $base -Server $dc |
        Where-Object AttributeName -eq 'dnsRecord' |
        Select-Object @{ Name = 'Read from'; Expression = { $dc } },
                      Version, LastOriginatingChangeTime,
                      @{ Name = 'Originating DC'; Expression = { (($_.LastOriginatingChangeDirectoryServerIdentity -split ',')[1]) -replace '^CN=' } }
} | Format-Table -AutoSize

# [4] RODC への直接のレコード追加が拒否されることを確認する
dnscmd RODC01 /recordadd ad.example.com h31-rodc-probe A 10.10.10.250
```

<a id="ch16-screen-verify-16-20" name="ch16-screen-verify-16-20"></a>

![画面16-10 RODC に対する SOA 応答・クライアント動的更新の転送先発信更新と複製・直接レコード追加の拒否（RCODE_REFUSED）](../images/captures/VERIFY-16-20.png)

**画面16-10**　RODC に対する SOA 応答・クライアント動的更新の転送先発信更新と複製・直接レコード追加の拒否（`RCODE_REFUSED`）

[画面16-10](#ch16-screen-verify-16-20)では、RODC への SOA 問い合わせが `dc03` を返し、クライアントの動的更新が `DC03` での発信更新として記録され、直接のレコード追加が `RCODE_REFUSED` で拒否されています。

| 確認段階 | 画面の出力 | 読み方 |
| --- | --- | --- |
| `[1]` SOA 問い合わせの `PrimaryServer` | `RODC01` への問い合わせは複製パートナーの書き込み可能 DC（`dc03`）を返し、`DC01` は自身（`dc01`）を返す | RODC の DNS は自身が書き込み不可であるため、ゾーンの SOA 応答の主サーバー名に複製パートナーの書き込み可能 DC を返す |
| `[2]`・`[3]` RODC 宛て `ipconfig /registerdns` の反映先 | 登録 12秒後にクライアントの A レコード（`10.10.10.190`）が先に `DC03` 上へ現れる | クライアントは RODC の SOA 応答で示されたパートナー書き込み可能 DC（`DC03`）へ動的更新を送り、そこへ書き込まれる |
| `[4]` `dnsRecord` の複製メタデータ | `DC01` は `Version 14`、`DC03` と `RODC01` は `Version 15`（`Originating DC: DC03`） | 動的更新はパートナー書き込み可能 DC（`DC03`）での発信更新（`Version 14 → 15`）として記録され、AD 統合ゾーンの単方向複製によって `RODC01` に届く |
| `[5]` `dnscmd RODC01 /recordadd` の結果 | `Command failed: RCODE_REFUSED 9005 0x232D` | 読み取り専用 DNS ゾーンに対する直接のレコード追加要求は、RODC によって `RCODE_REFUSED`（`9005`／`0x232D`）で即座に拒否される |

<a id="ch16-diagnosis" name="ch16-diagnosis"></a>

### 4.8 RODC の認証・複製・更新障害を切り分ける

RODC を配置した拠点で「WAN 切断時にログオンできない」「業務アプリの書き込みが失敗する」「DNS レコードが更新されない」といった障害が発生した場合は、変更を加える前に読み取り専用の診断コマンドで境界を切り分けます。

```powershell
# 1. RODC に実際にキャッシュされた主体と、経由して認証された主体を確認する
Get-ADDomainControllerPasswordReplicationPolicyUsage -Identity RODC01 -RevealedAccounts |
  Select-Object Name, ObjectClass
Get-ADDomainControllerPasswordReplicationPolicyUsage -Identity RODC01 -AuthenticatedAccounts |
  Select-Object Name, ObjectClass

# 2. 特定ユーザーに対する RODC の PRP 結果（キャッシュ可否）を評価する
repadmin /prp view RODC01 reveal
repadmin /prp view RODC01 deny

# 3. RODC の複製状態と単方向接続の健全性を確認する
repadmin /showrepl RODC01
```

症状ごとの切り分け先と確認する項目は次のとおりです。

| 観測された症状 | 最初に確かめる点 | 原因の切り分け |
| --- | --- | --- |
| WAN 切断時に支店でログオンできない | `RevealedAccounts` にユーザーと接続先サーバーが含まれるか | PRP 許可リストに入っていても事前複製前や未ログオンではキャッシュされない |
| 許可リストへ追加したのにキャッシュされない | 対象が `Denied` 側グループ（入れ子含む）に所属していないか | 拒否は常に許可より優先されるため、特権グループなどの所属を外さない限りキャッシュ不可 |
| 支店のアプリでディレクトリ書き込みが失敗する | アプリが LDAP リフェラルへ追従しているか | リフェラル非対応アプリは `DS_WRITABLE_REQUIRED` 指定または書き込み可能 DC 明示が必要 |
| クライアントの DNS 動的更新が反映されない | RODC から書き込み可能 DNS への到達性と SOA 応答 | 動的更新は SOA で示された書き込み可能 DNS へクライアントが送り直すため、ファイアウォールで TCP／UDP 53 が閉じていると失敗 |
| gMSA のサービスが支店サーバーで起動しない | KDS ルートキー属性（`msKds-*`）が RODC にあるか | `msKds-*` は FAS 対象のため RODC には複製されない |

続いて、WAN 切断時の認証分岐（[2.5節](#ch16-auth-flow)）と、ドメイン共通 `krbtgt` および RODC 専用 `krbtgt_<番号>` の 32ビット `kvno` 構成（[3.1節](#ch16-secondary-krbtgt)）を `RODC01` 上で実測します。試験用ユーザー 2件（PRP でキャッシュ済みの `u-rodc-cached` と未キャッシュの `u-rodc-uncached`）を作り、`u-rodc-cached` だけを PRP の許可グループへ追加して `repadmin /rodcpwdrepl` で事前に複製します。そのうえで、まず `msDS-KrbTgtLink`・`msDS-RevealedUsers` および 2つの `krbtgt` アカウントの `msDS-SecondaryKrbTgtNumber`・`msDS-KeyVersionNumber` を確認します。

次に、書き込み可能 DC への到達性がある通常状態（WAN 接続時）と、書き込み可能 DC の IP アドレス宛ての送信を Windows ファイアウォール規則 `RODC-WANCut` で一時遮断した状態（WAN 切断時）のそれぞれで Kerberos ネットワークログオン（`LogonUser`）を実行し、結果を比べます。確認を終えたら直ちに `RODC-WANCut` 規則と試験用ユーザーを削除し、元の状態へ戻してください。

次のコードを、`RODC01` の管理者 PowerShell（Domain Admins の資格情報）で実行してください。`OU=Tests` は 4.1節の準備で作ったものを使います。試験用ユーザーのパスワードは乱数で作り、表示しません。RODC は、キャッシュしていない利用者の認証を、同じサイトの書き込み可能 DC（`dc03`）へ転送します。試験用ユーザーがその DC と `RODC01` に複製される前に試すと、WAN 接続時でも未キャッシュのユーザーの認証が `1326`（ユーザー名またはパスワードが違う）で失敗するため、作った直後に複製を済ませます。途中で失敗しても遮断規則と試験用ユーザーが残らないように、`try`／`finally` で囲みます。

```powershell
Import-Module ActiveDirectory
$ou       = 'OU=Tests,DC=ad,DC=example,DC=com'
$nc       = 'DC=ad,DC=example,DC=com'
$netbios  = (Get-ADDomain).NetBIOSName
$ruleName = 'RODC-WANCut'

# Kerberos ネットワーク ログオンを試す関数（LogonUser を呼び出し、成否と Win32 エラーを表示する）
Add-Type -Namespace RodcTest -Name Logon -MemberDefinition @'
[DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
public static extern bool LogonUser(string user, string domain, string password, int logonType, int provider, out IntPtr token);
[DllImport("kernel32.dll")]
public static extern bool CloseHandle(IntPtr handle);
'@
function Test-NetworkLogon([string]$Name, [string]$Password) {
    $token = [IntPtr]::Zero
    # logonType 3 は LOGON32_LOGON_NETWORK、provider 3 は LOGON32_PROVIDER_WINNT50（Negotiate）
    if ([RodcTest.Logon]::LogonUser($Name, $netbios, $Password, 3, 3, [ref]$token)) {
        [void][RodcTest.Logon]::CloseHandle($token)
        '{0,-16} LogonUser = SUCCESS' -f $Name
    } else {
        $err = [Runtime.InteropServices.Marshal]::GetLastWin32Error()
        '{0,-16} LogonUser = FAILED  Win32 error {1}' -f $Name, $err
    }
}

try {
    # 0. 試験用ユーザー 2 件を作り（パスワードは乱数で作り、表示しない）、同じサイトの書き込み可能 DC と RODC へ複製する
    #    キャッシュ済み側だけを PRP の許可グループへ追加し、RODC へ事前に複製する
    $plain = [guid]::NewGuid().ToString('N') + 'Aa1!'
    $pw    = ConvertTo-SecureString $plain -AsPlainText -Force
    foreach ($u in 'u-rodc-cached', 'u-rodc-uncached') {
        New-ADUser -Name $u -SamAccountName $u -Path $ou -AccountPassword $pw -Enabled $true -Server dc01
    }
    Add-ADGroupMember 'Allowed RODC Password Replication Group' -Members 'u-rodc-cached' -Server dc01
    repadmin /syncall dc03 $nc /A /e | Out-Null
    repadmin /replicate RODC01 DC01 $nc | Out-Null
    repadmin /rodcpwdrepl RODC01 DC01 (Get-ADUser 'u-rodc-cached' -Server dc01).DistinguishedName | Select-String 'Successfully|Unable'

    # 1. RODC の専用 krbtgt リンクと、試験用ユーザーがキャッシュ済み一覧（msDS-RevealedUsers）にあるかを確認する
    $rodc = Get-ADComputer RODC01 -Properties 'msDS-KrbTgtLink', 'msDS-RevealedUsers'; $rodc.'msDS-KrbTgtLink'
    foreach ($u in 'u-rodc-cached', 'u-rodc-uncached') {
        '{0,-16} in msDS-RevealedUsers = {1}' -f $u, [bool](@($rodc.'msDS-RevealedUsers') -match "CN=$u,")
    }

    # 2. ドメイン共通 krbtgt と RODC 専用 krbtgt（msDS-KrbTgtLink が指すアカウント）の 32 ビット kvno 構成を確認する
    foreach ($id in 'krbtgt', @($rodc.'msDS-KrbTgtLink')[0]) {
        $a    = Get-ADUser $id -Server dc01 -Properties 'msDS-SecondaryKrbTgtNumber', 'msDS-KeyVersionNumber'
        $sec  = [uint32]$a.'msDS-SecondaryKrbTgtNumber'
        $ver  = [uint32]$a.'msDS-KeyVersionNumber'
        $kvno = ($sec -shl 16) -bor $ver
        '{0,-14} SecondaryKrbTgtNumber={1}  KeyVersionNumber={2} -> kvno = ({1} << 16) | {2} = {3} (0x{3:X8})' -f $a.SamAccountName, $sec, $ver, $kvno
    }

    # 3. WAN 接続時（遮断規則 0 件）に 2 つの試験用ユーザーの Kerberos ネットワーク ログオンを比較する
    "$ruleName rules: " + @(Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue).Count
    Test-NetworkLogon 'u-rodc-cached' $plain; Test-NetworkLogon 'u-rodc-uncached' $plain

    # 4. 書き込み可能 DC 宛ての送信を一時遮断し、TCP 88 不達と WAN 切断時のログオン結果を比較する
    #    （IP アドレスは書き込み可能 DC の名前から求める。AD への問い合わせは遮断前に済ませておく）
    $rwdcIps = @((Get-ADDomainController -Filter 'IsReadOnly -eq $false' -Server dc01).IPv4Address); $t0 = Get-Date
    New-NetFirewallRule -DisplayName $ruleName -Direction Outbound -Action Block -RemoteAddress $rwdcIps | Out-Null
    foreach ($ip in $rwdcIps | Select-Object -First 2) {
        'RODC01 -> {0}:88 (KDC) reachable = {1}' -f $ip, (Test-NetConnection -ComputerName $ip -Port 88 -InformationLevel Quiet -WarningAction SilentlyContinue)
    }
    Test-NetworkLogon 'u-rodc-cached' $plain; Test-NetworkLogon 'u-rodc-uncached' $plain
    Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4625; StartTime = $t0 } -MaxEvents 1 | ForEach-Object {
        $d = ([xml]$_.ToXml()).Event.EventData.Data
        'Event 4625 on RODC01: Status={0} SubStatus={1}' -f ($d | Where-Object Name -eq 'Status').'#text', ($d | Where-Object Name -eq 'SubStatus').'#text'
    }
    "$ruleName rules: " + @(Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue).Count
}
finally {
    # 5. 後片付け：途中で失敗しても、遮断規則を先に削除して書き込み可能 DC への経路を戻し、試験用ユーザーを削除する
    Remove-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
    '(cleanup) rules left = ' + @(Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue).Count
    $plain = $null
    foreach ($u in 'u-rodc-cached', 'u-rodc-uncached') {
        Remove-ADUser -Identity $u -Server dc01 -Confirm:$false -ErrorAction SilentlyContinue
    }
}
```

手順 1〜5 の実行結果が[画面16-11](#ch16-screen-verify-16-16)です。

<a id="ch16-screen-verify-16-16" name="ch16-screen-verify-16-16"></a>

![画面16-11 RODC の専用 krbtgt と 32ビット kvno、および WAN 接続時・切断時のキャッシュ済み／未キャッシュ認証の比較](../images/captures/VERIFY-16-16.png)

**画面16-11**　RODC の専用 `krbtgt` と 32ビット `kvno`、および WAN 接続時・切断時のキャッシュ済み／未キャッシュ認証の比較

[画面16-11](#ch16-screen-verify-16-16)には、専用 `krbtgt` の `kvno`、WAN 接続時と WAN 切断時の `LogonUser` の結果、後片付けの結果が順に写っています。

| 確認項目 | 画面の表示 | 読み方 |
| --- | --- | --- |
| `msDS-KrbTgtLink` と `msDS-RevealedUsers` | `CN=krbtgt_29876,CN=Users,...`、`u-rodc-cached in msDS-RevealedUsers = True`、`u-rodc-uncached in msDS-RevealedUsers = False` | `RODC01` は専用 `krbtgt_29876` に紐づき、`u-rodc-cached` の秘密だけがローカルにキャッシュされている |
| ドメイン共通 `krbtgt` の `kvno` | `SecondaryKrbTgtNumber=0`、`KeyVersionNumber=2` → `kvno = (0 << 16) \| 2 = 2 (0x00000002)` | 書き込み可能 DC が発行する TGT は上位 16ビットが `0` となり、ドメイン共通 `krbtgt` を示す |
| RODC 専用 `krbtgt_29876` の `kvno` | `SecondaryKrbTgtNumber=29876`、`KeyVersionNumber=1` → `kvno = (29876 << 16) \| 1 = 1957953537 (0x74B40001)` | RODC が発行する TGT は上位 16ビットに `29876`（`0x74B4`）、下位 16ビットに鍵バージョン `1` を格納する |
| WAN 接続時（`RODC-WANCut rules: 0`） | `u-rodc-cached`・`u-rodc-uncached` ともに `LogonUser = SUCCESS` | キャッシュ済みはローカルで完了し、未キャッシュも書き込み可能 DC への転送で認証が成功する |
| WAN 切断時（`RODC-WANCut rules: 1`、TCP `88` `reachable = False`） | `u-rodc-cached` は `LogonUser = SUCCESS`、`u-rodc-uncached` は `LogonUser = FAILED  Win32 error 5`、イベント `4625` で `Status=0xc0000022 SubStatus=0x0` | キャッシュ済みアカウントは `RODC01` 単体で認証を継続できる一方、未キャッシュアカウントは転送先の書き込み可能 DC へ到達できず、アクセス拒否（`0xC0000022`）で失敗する |
| 後片付け | `(cleanup) rules left = 0` | 遮断規則 `RODC-WANCut` を削除し、書き込み可能 DC への通信経路を元に戻した状態 |

同じ手順を SYSTEM の文脈で実行すると、失敗は `1311`（ログオン サーバーがない）、イベント `4625` の `Status` は `0xc000005e` になります。

第4部の確認をすべて終えたら、4.1節の準備で `OU=Tests` を新しく作った場合だけ、空であることを確かめてから削除してください。

```powershell
# 4.8節までの確認を終えたら、準備で親 OU を新しく作った場合だけ、空であることを確かめて削除する
$createdTestsOU = Import-Clixml "$env:TEMP\rodc-handson-tests-ou.xml"
$testsOU = 'OU=Tests,DC=ad,DC=example,DC=com'
if ($createdTestsOU -and -not (Get-ADObject -Server dc01 -SearchBase $testsOU -SearchScope OneLevel -Filter *)) {
    Remove-ADOrganizationalUnit -Server dc01 -Identity $testsOU -Confirm:$false
}
Remove-Item "$env:TEMP\rodc-handson-tests-ou.xml"
```

<a id="ch16-summary" name="ch16-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| RODC から他の DC へ変更や改ざんが広がらないのはなぜか | AD DS は KCC が受信接続のみを作成して送信パートナーを 0件とし、SYSVOL は DFSR の読み取り専用メンバー（`msDFSR-ReadOnly = TRUE`）でローカル書換と送信を遮断するためです。 | [2.2節](#ch16-unidirectional-replication)、[4.6節](#ch16-observe-unidirectional-repl) |
| パスワード以外の機密属性（BitLocker 回復鍵や Windows LAPS など）はどう除外されるか | スキーマの `searchFlags` にビット `512`（`0x200`）が付いた FAS 対象属性を、書き込み可能 DC 側が通常複製応答から取り除きます。 | [2.3節](#ch16-fas)、[4.5節](#ch16-observe-fas) |
| どのアカウントの秘密が RODC にキャッシュされるか | 拒否リスト（`msDS-NeverRevealGroup`）に該当せず、許可リスト（`msDS-RevealOnDemandGroup`）に含まれる主体だけがオンデマンドまたは事前複製でキャッシュされます。 | [2.4節](#ch16-prp)、[4.4節](#ch16-observe-prp) |
| 認証要求はキャッシュの有無でどう分岐するか | キャッシュ済みの主体は RODC の専用 `krbtgt_<番号>` でローカルで認証を完了し、未キャッシュの主体はハブサイトの書き込み可能 DC へ転送されます。 | [2.5節](#ch16-auth-flow) |
| 読み取り専用のままディレクトリ書き込みや DNS 動的更新はどう処理されるか | LDAP 書き込みには書き込み可能 DC へのリフェラルを返し、Netlogon パスワード更新は転送します。読み取り専用プライマリ DNS は書き込み可能 DNS の SOA レコードを返して動的更新の宛先を示します。 | [2.6節](#ch16-write-referral)、[2.7節](#ch16-readonly-dns) |
| 支店保守の権限分離と盗難時の回復はどう実現されるか | `managedBy` でローカル保守権限だけを分離委任し、盗難時は RODC の削除で専用 `krbtgt_<番号>` を失効したうえで `msDS-RevealedUsers` のパスワードをリセットします。特権漏えいがある場合はフォレスト回復が必要です。 | [2.8節](#ch16-role-separation)、[2.9節](#ch16-compromise-radius)、[3.1節](#ch16-secondary-krbtgt) |

<a id="ch16-related" name="ch16-related"></a>

| 関係する章 | 扱う内容 |
| --- | --- |
| [第5章](05-dns-ad.md#ch05-ad-zone-storage) | AD 統合ゾーンと DC Locator |
| [第11章](11-replication-model.md#ch11-model)・[第12章](12-replication-topology.md#ch12-kcc-processing) | 複製モデルとトポロジー計算 |
| [第13章](13-sysvol-dfsr.md#ch13-dfsr-configuration) | DFSR による SYSVOL 複製 |
| [第15章](15-global-catalog.md#ch15-replicas-and-pas) | グローバルカタログと UGMC |
| [第24章](24-installation-promotion.md#ch24-staged-rodc) | ステージ済み展開 |
| [第30章](30-passwords-secrets.md#ch30-ad-storage) | パスワード秘密の格納と複製権限 |
| [第31章](31-kerberos.md#ch31-kdc-discovery-and-rodc) | Kerberos と `kvno` |
| [第35章](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts) | gMSA・dMSA の取得条件 |
| [第61章](61-windows-laps.md#ch61-laps-storage-rights) | Windows LAPS |
| [第66章](66-post-compromise-forest-recovery.md#ch66-credential-rotation) | 侵害後のフォレスト回復と `krbtgt` 二重リセット |

[第17章](17-directory-search.md#ch17-overview)では、各 DC に配置されたディレクトリデータを LDAP で検索するときの、起点・スコープ・フィルター・インデックス・リフェラルの扱いを説明します。

<a id="ch16-references" name="ch16-references"></a>

## 参考資料

- [1] <a id="ch16-ref-1" name="ch16-ref-1"></a>Microsoft Learn, AD DS: Read-Only Domain Controllers, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-r2-and-2008/cc732801(v=ws.10)
- [2] <a id="ch16-ref-2" name="ch16-ref-2"></a>Microsoft Learn, Understanding Planning and Deployment for Read-Only Domain Controllers, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-R2-and-2008/cc754719(v=ws.10)
- [3] <a id="ch16-ref-3" name="ch16-ref-3"></a>Microsoft Learn, Password Replication Policy, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-R2-and-2008/cc730883(v=ws.10)
- [4] <a id="ch16-ref-4" name="ch16-ref-4"></a>Microsoft Learn, Adding Attributes to the RODC Filtered Attribute Set, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-R2-and-2008/cc754794(v=ws.10)
- [5] <a id="ch16-ref-5" name="ch16-ref-5"></a>Microsoft Learn, RODC Frequently Asked Questions, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-R2-and-2008/cc754956(v=ws.10)
- [6] <a id="ch16-ref-6" name="ch16-ref-6"></a>Microsoft Learn, Securing Accounts After an RODC Is Stolen, https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-r2-and-2008/cc835486(v=ws.10)
- [7] <a id="ch16-ref-7" name="ch16-ref-7"></a>Microsoft Learn, [MS-ADTS]: Active Directory Technical Specification, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/d2435927-0999-4c62-8c6d-13ba31a52e1a
- [8] <a id="ch16-ref-8" name="ch16-ref-8"></a>Microsoft Learn, [MS-DRSR]: Directory Replication Service (DRS) Remote Protocol, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-drsr/f977faaa-673e-4f66-b9bf-48c640241d47
- [9] <a id="ch16-ref-9" name="ch16-ref-9"></a>Microsoft Learn, [MS-KILE]: Kerberos Protocol Extensions, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-kile/2a32282e-dd48-4ad9-a542-609804b02cc9
- [10] <a id="ch16-ref-10" name="ch16-ref-10"></a>Microsoft Learn, Group Managed Service Accounts Overview, https://learn.microsoft.com/en-us/windows-server/security/group-managed-service-accounts/group-managed-service-accounts-overview
- [11] <a id="ch16-ref-11" name="ch16-ref-11"></a>Microsoft Learn, Delegated Managed Service Accounts Overview, https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/delegated-managed-service-accounts/delegated-managed-service-accounts-overview
- [12] <a id="ch16-ref-12" name="ch16-ref-12"></a>Microsoft Learn, Windows LAPS Overview, https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-overview
- [13] <a id="ch16-ref-13" name="ch16-ref-13"></a>Microsoft Learn, Database 32k pages for Active Directory, https://learn.microsoft.com/windows-server/identity/ad-ds/32k-pages-optional-feature
- [14] <a id="ch16-ref-14" name="ch16-ref-14"></a>Microsoft Learn, Windows LAPS schema extensions reference, https://learn.microsoft.com/windows-server/identity/laps/laps-technical-reference
- [15] <a id="ch16-ref-15" name="ch16-ref-15"></a>Microsoft Learn, adprep, https://learn.microsoft.com/windows-server/administration/windows-commands/adprep
- [16] <a id="ch16-ref-16" name="ch16-ref-16"></a>Microsoft Learn, Install a Windows Server 2012 Active Directory Read-Only Domain Controller (RODC) (Level 200), https://learn.microsoft.com/windows-server/identity/ad-ds/deploy/rodc/install-a-windows-server-2012-active-directory-read-only-domain-controller--rodc---level-200-
- [17] <a id="ch16-ref-17" name="ch16-ref-17"></a>Microsoft Learn, Active Directory Domain Services functional levels, https://learn.microsoft.com/windows-server/identity/ad-ds/active-directory-functional-levels
- [18] <a id="ch16-ref-18" name="ch16-ref-18"></a>Microsoft Learn, ms-DS-Revealed-Users attribute, https://learn.microsoft.com/windows/win32/adschema/a-msds-revealedusers
- [19] <a id="ch16-ref-19" name="ch16-ref-19"></a>Microsoft Learn, Read-Only DCs and the Active Directory Schema, https://learn.microsoft.com/windows/win32/ad/rodc-and-active-directory-schema

[前の章：第15章](15-global-catalog.md)｜[目次](../README.md#章一覧)｜[次の章：第17章](17-directory-search.md)
