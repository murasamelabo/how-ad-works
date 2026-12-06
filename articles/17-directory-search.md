# Active Directory 検索の仕組み

[前の章：第16章](16-read-only-domain-controllers.md)｜[目次](../README.md#章一覧)｜[次の章：第18章](18-ldap-security.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。Windows Server 2025 の Active Directory Domain Services（AD DS）を主対象とします。Active Directory Lightweight Directory Services（AD LDS）にも共通する Lightweight Directory Access Protocol（LDAP）の機構は、AD LDS との違いをその箇所に示します。

<a id="ch17-key-points" name="ch17-key-points"></a>

**この章のキーポイント**

- [AD DS](../GLOSSARY.md#term-ad-ds) の検索は標準の [LDAP](../GLOSSARY.md#term-ldap) v3 に従い、大規模な分散ディレクトリでの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）の評価・件数上限の保護・差分同期に向けてクエリポリシーと拡張制御を備えています。
- LDAP 検索の結果は、どの[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）に接続し、どこを起点にどの範囲を検索するかで変わります。同じ検索条件でも、接続先や起点を変えると結果が異なることがあります。
- 多数のオブジェクトを複数回に分けて受け取るのが[ページング](../GLOSSARY.md#term-ldap-paging)で、1つの属性にある多数の値を分けて読むのが[範囲取得](../GLOSSARY.md#term-range-retrieval)（range retrieval）です。どちらも、データベースのページサイズとは関係がありません。
- 検索でアクセスしたエントリ数と、返った件数は別です。検索条件や[インデックス](../GLOSSARY.md#term-directory-index)が前者に影響し、アクセス権は何が結果に見えるかにも関わります。

**目次**

- [1. 概要：Active Directory 検索とは何か、上限とインデックスを備えたローカル NC 検索のメリット](#ch17-overview)
  - [1.1 Active Directory 検索とは何か](#ch17-overview-97dcd95)
  - [1.2 上限とインデックスを備えたローカル NC 検索のメリット](#ch17-overview-d541778)
  - [1.3 全体像](#ch17-overview-9cd48fd)
- [2. 基本：Active Directory 検索を成り立たせる仕組み](#ch17-basics)
  - [2.1 検索の全体像と構成要素](#ch17-search-workflow)
  - [2.2 LDAP の情報モデル](#ch17-ldap-information-model)
  - [2.3 検索の要求と応答の構造](#ch17-search-messages)
  - [2.4 フィルターの構成と評価](#ch17-filter-evaluation)
  - [2.5 接続とバインド](#ch17-connection-bind)
  - [2.6 リフェラルと名前付けコンテキスト](#ch17-referrals)
  - [2.7 GC の検索とリンク属性](#ch17-gc-and-links)
  - [2.8 アクセス制御と見える範囲](#ch17-search-visibility)
  - [2.9 ページングと range retrieval](#ch17-paging-and-range)
  - [2.10 検索を使うアプリケーションの設計](#ch17-application-design)
  - [2.11 候補の選択とアクセスしたエントリ数](#ch17-search-plans-ac97b93)
  - [2.12 状態の確認に使う値とコマンド](#ch17-observations)
- [3. 詳細：検索を支える内部構造・検索計画・クエリポリシー](#ch17-details)
  - [3.1 DC の中で検索を処理する層](#ch17-search-workflow-c31690a)
  - [3.2 インデックスと検索計画](#ch17-search-plans)
  - [3.3 LDAP ポリシーと検索の上限](#ch17-query-limits)
  - [3.4 ソート、VLV、ASQ、削除済みオブジェクトの検索](#ch17-search-controls)
  - [3.5 署名、暗号化、チャネルバインディングと Windows Server 2025 の既定](#ch17-connection-bind-94a8ecf)
  - [3.6 アップグレードした DC とバージョンの違うクライアント](#ch17-connection-bind-339d0b7)
  - [3.7 設定値・既定値・上限の一覧](#ch17-values)
- [4. 実機で確かめる：LDAP 検索と制御の動作を確認する](#ch17-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch17-ho-tools)
  - [4.2 rootDSE への検索と通常の検索の違いを確認する](#ch17-observe-ldap-information-model)
  - [4.3 スコープによる検索範囲の違いを確認する](#ch17-observe-search-messages)
  - [4.4 フィルターと ANR の一致条件を確認する](#ch17-observe-filter-evaluation)
  - [4.5 検索のベース DN によるリフェラルの違いを確認する](#ch17-observe-referrals)
  - [4.6 アクセスしたエントリ数と使われたインデックスを確認する](#ch17-observe-search-plans)
  - [4.7 LDAP ポリシーの設定値と検索の打ち切りを確認する](#ch17-observe-query-limits)
  - [4.8 大きなグループの属性値の取得範囲を確認する](#ch17-observe-paging-and-range)
  - [4.9 LDAP の制御による検索結果の違いを確認する](#ch17-observe-search-controls)
  - [4.10 memberOf・tokenGroups・入れ子照合規則（1941）の違いを確認する](#ch17-observe-tokengroups-1941)
  - [4.11 SecurityDescriptorFlagControl と ListContents 拒否 ACE による見え方の差を確認する](#ch17-observe-deny-lc-hidden)
  - [4.12 クライアント端末の LDAP 保護設定と署名のみの LDAP 検索通信を確認する](#ch17-observe-ldap-sign-only-pktmon)
  - [4.13 検索の失敗箇所と処理の負荷を確認する](#ch17-diagnosis)
- [まとめ](#ch17-summary)
- [参考資料](#ch17-references)

<a id="ch17-overview" name="ch17-overview"></a>

## 1. 概要：Active Directory 検索とは何か、上限とインデックスを備えたローカル NC 検索のメリット

<a id="ch17-overview-97dcd95" name="ch17-overview-97dcd95"></a>

### 1.1 Active Directory 検索とは何か

DC に保存されたディレクトリデータ（[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）や[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）を含む）を検索する要求と応答を運ぶプロトコルが LDAP です（[第15章](15-global-catalog.md#ch15-overview)、[第16章](16-read-only-domain-controllers.md#ch16-overview)）。検索要求の基本[識別名](../GLOSSARY.md#term-dn)（DN）とスコープはどこからどの範囲を調べるかを定め、フィルターはその範囲で満たすべき条件を指定します。同じフィルターを送っても、接続先 DC が保持する[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）、ポート、[バインド](../GLOSSARY.md#term-ldap-bind)した主体の権限、使えるインデックスによって、返る結果も所要時間も変わります[[1]](#ch17-ref-1)[[2]](#ch17-ref-2)。

Active Directory は標準の LDAP v3（RFC 4510〜4515 など）に基づいていますが、大規模ディレクトリの運用と Windows の認証・認可基盤に合わせて多くの独自仕様と拡張を備えています。標準 LDAP v3 と Active Directory の実装の違いを次の表に整理します[[2]](#ch17-ref-2)[[12]](#ch17-ref-12)[[13]](#ch17-ref-13)。

| 領域 | 標準 LDAP v3（RFC 4510〜4515 など） | Active Directory での実装・拡張 |
| --- | --- | --- |
| **接続先・ポートと匿名検索** | 単一ツリーへの TCP 389／636 接続が中心で、匿名バインドの扱いは実装依存 | 通常のドメイン LDAP（389）や [LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）の 636 に加え、GC 専用の 3268／3269 や PowerShell 用の [Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）が使う 9389 を持つ。既定では匿名接続に [rootDSE](../GLOSSARY.md#term-rootdse) 以外の検索を許さない |
| **フィルターと照合規則** | 等価（`=`）・部分一致（`*`）・近似一致（`~=`）・標準照合規則を定義（RFC 4515） | 近似一致（`~=`）は等価一致と同じ実装。あいまいな名前解決（ANR）、`objectCategory` の `defaultObjectCategory` 書き換え、ビット比較（`803`／`804`）・入れ子連鎖（`1941`）などの拡張照合規則を持つ |
| **大量件数・多値属性の取得** | Simple Paged Results（RFC 2696）で複数オブジェクトを分割取得 | クエリポリシーで既定 `MaxPageSize`（1,000件）と `MaxValRange`（1,500個）を強制し、多値属性は `;range=0-1499` 形式の範囲取得（range retrieval）で分割して返す |
| **拡張制御（Control）** | サーバー側ソート（RFC 2891）や仮想リストビュー（VLV）などの標準・ドラフト制御 | DirSync、属性スコープクエリ（ASQ）、Show Deleted／Show Recycled、セキュリティ記述子（SD）Flags、Search Stats など AD 固有の制御を提供し、サーバー側ソートは単一キーのみに対応する |
| **通信保護と可視性** | Simple Bind、[Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）、[StartTLS](../GLOSSARY.md#term-starttls) による保護を規定 | SASL（Negotiate／[Kerberos](../GLOSSARY.md#term-kerberos)）での署名・sealing や[チャネルバインディング](../GLOSSARY.md#term-ldap-channel-binding)（[第18章](18-ldap-security.md#ch18-overview)）、ACL による可視性制御を統合し、Windows Server 2025 では、暗号化されていない接続で機密属性の値を結果から除外し、イベント 3079 を記録する |

Active Directory の LDAP 検索は接続先 DC が持つ NC の範囲で条件と ACL に合う結果を返しますが、[フォレスト](../GLOSSARY.md#term-forest)全体の最新値や、上限を超える全件の1回での取得は保証しません[[2]](#ch17-ref-2)[[12]](#ch17-ref-12)[[27]](#ch17-ref-27)。

| 保証すること | 保証しないこと |
| --- | --- |
| 接続先 DC が保持する NC の範囲で、ベース DN・スコープ・フィルター・ACL に合致するオブジェクトと属性を返すこと | フォレスト全体の最新の状態や、別 DC へ書き込んだ直後の値が即座に返ること |
| ページング制御や範囲取得（range retrieval）を使うことで、クエリポリシーの1回あたりの上限を超えて全件を取得できること | ページングなしの検索の1回や `member` への単純な要求だけで、上限を超える全オブジェクト・全属性値が返ること |
| 権限のないオブジェクトや属性を ACL に従って検索結果から除外し、存在の漏えいを防ぐこと | ソート制御を指定しない検索で結果の並び順が一定であること、および返った件数の少なさが DC 負荷の軽さを意味すること |

LDAP 検索の仕組みは、運用、セキュリティ、アプリケーション設計と移行の作業で必要になります。運用では、返った件数が少ないのに DC の CPU 負荷が高いクエリを[イベント 1644](../GLOSSARY.md#term-ldap-event-1644)から特定し、結果が途中で切れる、0件になる原因を切り分けます。セキュリティでは、サービスアカウントの可視範囲や、Windows Server 2025 での非暗号化接続時の機密属性除外（イベント 3079）を設計・監査します。アプリケーション設計と移行では、ページング・範囲取得・差分同期（DirSync）を正しく実装し、ADWS 経由の PowerShell と直接 LDAP 接続の経路差を見分けます。

<a id="ch17-overview-d541778" name="ch17-overview-d541778"></a>

### 1.2 上限とインデックスを備えたローカル NC 検索のメリット

Active Directory の検索基盤には、2つの要件があります。1つは、Windows クライアントだけでなく異機種システムや業務アプリケーションからも、標準プロトコル（LDAP v3）で柔軟に検索できることです。もう1つは、数百万オブジェクトを保持する DC が、1回の重い検索や無制限な一括返却によってメモリー枯渇や認証・複製の停止に陥らず、かつオブジェクト単位・属性単位の ACL を厳格に守ることです[[1]](#ch17-ref-1)[[2]](#ch17-ref-2)[[12]](#ch17-ref-12)。

検索要求ごとに上限なく全件・全属性を一括返却する方式では、大規模[組織単位](../GLOSSARY.md#term-ou)（OU）や巨大グループへの1回の検索が DC のメモリーと CPU を消費し尽くし、ディレクトリ全体の可用性を損ないます[[1]](#ch17-ref-1)[[12]](#ch17-ref-12)。また、検索のたびに他ドメインや他サイトの DC へ都度問い合わせて最新値を集める方式では、サイト間遅延と一部 DC の停止がすべての検索へ波及します[[2]](#ch17-ref-2)。

AD DS の検索は、標準 LDAP v3 に基づき、各 DC が自分の持つ NC [レプリカ](../GLOSSARY.md#term-replica)に対してクエリポリシーの上限（`MaxPageSize` や `MaxValRange` など）とインデックス・ACL 評価を適用することで、これらの要件を満たします。範囲外は[リフェラル](../GLOSSARY.md#term-ldap-referral)や GC、大量結果はページングと範囲取得、高度な要件は拡張制御で補います[[1]](#ch17-ref-1)[[2]](#ch17-ref-2)[[12]](#ch17-ref-12)[[13]](#ch17-ref-13)。

匿名接続が既定で受けられるのは `rootDSE` の検索だけで、通常の NC の検索にはバインドが必要です[[28]](#ch17-ref-28)[[29]](#ch17-ref-29)。PowerShell の Active Directory モジュールは直接の LDAP ではなく ADWS（TCP 9389）を経由して DC 内部で検索を実行します[[3]](#ch17-ref-3)。また、[AD LDS](../GLOSSARY.md#term-ad-lds) では接続したインスタンスが保持するアプリケーションパーティションだけが検索範囲になります[[2]](#ch17-ref-2)。

この方式では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 検索の段階とデータ構造・要求形式の統一 | 接続経路、[スキーマ](../GLOSSARY.md#term-schema)・DN・`rootDSE`、ベース DN・スコープ・制御の扱いを一貫させること | 検索の段階と API・プロトコル層、LDAP 情報モデル、検索要求と応答の構造（[2.1節](#ch17-search-workflow)〜[2.3節](#ch17-search-messages)） |
| 複雑な条件評価と認証済み接続の確立 | 構文や型に応じた正確な一致判定と、安全なバインド・接続再利用を両立すること | フィルターの評価・`objectCategory`・ANR、接続とバインド（[2.4節](#ch17-filter-evaluation)、[2.5節](#ch17-connection-bind)） |
| 分散した NC・複数ドメイン・リンク属性の横断 | 保持しない NC への検索を適切に誘導し、GC 部分レプリカとリンク属性の境界を保つこと | リフェラルと `crossRef`、GC 検索とリンク属性（[2.6節](#ch17-referrals)、[2.7節](#ch17-gc-and-links)） |
| 権限に応じた可視性の制御 | 検索結果のオブジェクトと属性を主体の権限と暗号化状態に応じて絞り込むこと | ACL 判定、機密属性とセキュリティ記述子の取得制御（[2.8節](#ch17-search-visibility)） |
| 上限を超える大量取得と負荷の抑止 | クエリポリシーの範囲で全件を漏れなく取得し、アクセスするエントリ数を抑えた安全なアプリ設計を行うこと | ページングと範囲取得、差分同期と完全性確認、候補選択とアクセスしたエントリ数（[2.9節](#ch17-paging-and-range)〜[2.11節](#ch17-search-plans-ac97b93)） |

<a id="ch17-overview-9cd48fd" name="ch17-overview-9cd48fd"></a>

### 1.3 全体像

LDAP 検索を構成する3つの局面（DC の探索、接続と認証、検索の実行）と、それぞれの局面で止まったときに現れる症状の対応を[図17-1](#figure-17-directory-search-07)に示します。

<a id="figure-17-directory-search-07" name="figure-17-directory-search-07"></a>

![図17-1 検索の段階と、止まったときの現れ方](../images/17-directory-search-07.png)

**図17-1**　検索の段階と、止まったときの現れ方

[図17-1](#figure-17-directory-search-07)のとおり、ディレクトリ検索は「DC の探索」「接続と認証」「検索の実行」の3つの局面で進みます。どの局面で止まったかによってエラーや0件といった症状の現れ方が異なるため、起きた症状から該当する局面を特定し、個別の原因を切り分けます。

<a id="ch17-basics" name="ch17-basics"></a>

## 2. 基本：Active Directory 検索を成り立たせる仕組み

<a id="ch17-search-workflow" name="ch17-search-workflow"></a>

### 2.1 検索の全体像と構成要素

1回の検索は、クライアントの API から DC のデータベースまで複数の処理と部品を順に通過します。

<a id="ch17-search-workflow-8cc3ff3" name="ch17-search-workflow-8cc3ff3"></a>

#### 2.1.1 検索を構成する処理と検索できる範囲

ディレクトリ検索は、次の 10の処理が順に進みます。

1. DC の探索
2. TCP 接続
3. 必要なら TLS の確立
4. バインド（接続の認証）
5. ベース DN（検索を始める DN）とスコープの決定
6. フィルターの評価
7. 属性ごとのアクセス判定
8. 結果の分割
9. 参照先の追跡
10. 終了処理

検索は複数の段階を経るので、同じ「検索できない」という症状でも、DC が見つからないのか、接続や認証で失敗したのか、検索は動いたが権限で属性が見えないのかによって、原因も対処も異なります。

Active Directory Domain Services（AD DS）の DC が検索できるのは、自分が持つ名前付けコンテキスト（NC。ディレクトリパーティションのこと）のレプリカだけです。通常のドメインへの LDAP 接続では、その DC が自分のドメインについて持つ完全レプリカが検索されます。GC への検索はフォレスト全体から候補を探すのに向いていますが、GC が持つ他ドメインのオブジェクトには一部の属性しか入っていません。Active Directory Lightweight Directory Services（AD LDS）では、接続したインスタンスが持つアプリケーションパーティションが検索の範囲になります。そのため、AD LDS は AD DS のフォレスト全体の検索の代わりにはなりません。[[2]](#ch17-ref-2)

検索先の DC と接続ポートの選び方によって検索対象の範囲が変わる仕組みを[図17-2](#figure-17-directory-search-03)に示します。

<a id="figure-17-directory-search-03" name="figure-17-directory-search-03"></a>

![図17-2 通常の LDAP 検索と GC への検索の接続先と範囲](../images/17-directory-search-03.png)

**図17-2**　通常の LDAP 検索と GC への検索の接続先と範囲

[図17-2](#figure-17-directory-search-03)では、アプリケーションがドメインの DC の LDAP ポート（389番、最初から TLS を使うなら636番）へ接続すると、その DC が持つ自ドメイン NC の完全レプリカが検索対象になり、属性が部分的に欠ける制限はありません。一方、GC のポート（3268番、最初から TLS を使うなら3269番）へ接続するとフォレスト内の全ドメインのオブジェクトを検索できますが、参照・条件指定できる属性は[部分属性セット](../GLOSSARY.md#term-pas)（PAS）に含まれるものに限られます。つまり、検索できる範囲はフィルターを評価するより前に、接続先の DC とポートで決まります。GC である DC は389番にも応答するため、同じ DC へ接続してもポートの選択だけで検索対象が変わります（[2.7.1節](#ch17-gc-and-links-a6ecf94)）。

例として、`DC=ad,DC=example,DC=com` というドメインに `OU=People` があるとします。探したい対象が People の中だけなら、`OU=People` をベース DN にすれば検索の範囲が最初から絞られ、サーバーが調べる候補も返す結果も少なくなります。反対に、フォレスト全体を GC で検索してからクライアント側で OU を絞り込むと、不要なデータの返却とサーバーの負荷が増えます。さらに、GC にない属性を条件にすると、実際には値を持つオブジェクトも一致しないと判定されます（[2.7.2節](#ch17-gc-and-links-d5c5566)）。

検索で何を探すのか、どの DC に問い合わせるのか、どの属性が必要か、結果を何に使うのかは、クライアントが決めます。AD はフィルターを評価するだけで、その検索の業務上の目的を推し量って結果を変えることはしません。たとえば、連絡先を探す検索と、アクセス権を判定するために主体を特定する検索は、同じ表示名の属性を確認するとしても、求められる一意性と完全性が違います。連絡先の検索なら候補を複数返して利用者に選ばせればよいですが、主体の特定で候補が複数返ったときに、アプリケーションが勝手に1人を選ぶと、別人に権限を与えてしまいます。

<a id="ch17-search-workflow-8be24f5" name="ch17-search-workflow-8be24f5"></a>

#### 2.1.2 LDAP v3とクライアントの API

LDAP が決めているのは、クライアントとディレクトリサーバーの間で交わすメッセージの形式と意味であり、アプリケーションから見たオブジェクトの扱い方ではありません。Windows のアプリケーションは、LDAP API、Active Directory Service Interfaces（ADSI）の LDAP プロバイダーと `IDirectorySearch`、.NET のディレクトリ関連 API などを通して LDAP を使います。一方、PowerShell の Active Directory モジュールのコマンドレットは、DC 上の ADWS（TCP 9389）に要求を送り、LDAP の処理は DC の中で行われます。そのため、コマンドレットで値を取得できても、アプリケーションがクライアントから DC へ直接 LDAP で接続し、バインドできることの確認にはなりません。[[3]](#ch17-ref-3)

クライアントが LDAP で直接 DC へ接続する経路と、ADWS を経由する経路の違いを[図17-3](#figure-17-directory-search-08)で比較します。

<a id="figure-17-directory-search-08" name="figure-17-directory-search-08"></a>

![図17-3 アプリケーションから DC までの経路](../images/17-directory-search-08.png)

**図17-3**　アプリケーションから DC までの経路

[図17-3](#figure-17-directory-search-08)では、LDAP API や ADSI・.NET を使うアプリケーションは DC の LDAP ポートへ直接接続するのに対し、PowerShell の Active Directory モジュールは DC 上の ADWS（TCP 9389）へ接続し、実際の LDAP 検索は DC の内部で実行されます。使用するネットワーク経路とポートが異なるため、コマンドレットによる取得が成功しても、クライアントから DC の LDAP ポートへ直接到達できることの確認にはなりません（[2.5.5節](#ch17-connection-bind-1d995e0)）。

歴史的には、LDAP v2 には制御と拡張操作、SASL による認証、UTF-8 の文字列、参照（リフェラル）の表現がなく、拡張性、国際化、認証の面で制約がありました。LDAP v3 はこれらを加えたバージョンで、本章で扱うページング、ソート、署名、StartTLS は、どれも v3 の仕組みの上に成り立っています。ただし、バージョンに3を指定しても、ライブラリがそれらの機能を実装していなければ使えません。署名や TLS も、ライブラリと接続の設定で有効にしなければ働きません。古いライブラリを使うアプリケーションでは、署名を必須とする DC（[3.5節](#ch17-connection-bind-94a8ecf)）に接続できなかったり、ページングに対応せず大きな結果が途中で切れたりします。

Windows のネイティブの LDAP API（Wldap32）は、接続、バインド、検索、結果の列挙、オプションや制御といったプロトコルの操作をそのまま扱います。ADSI の `IDirectorySearch` は、検索の設定と、結果を行と列として取り出すモデルを提供し、.NET の `DirectorySearcher` は、その上でさらに扱いやすいオブジェクトの形を与えます。一方、`System.DirectoryServices.Protocols` は、LDAP の要求と制御をより直接に扱います。このように API ごとに抽象の高さも既定の設定も違うので、同じ .NET のディレクトリの API だからといって、同じ接続の仕方や同じ動きをするとは限りません。

抽象の高い API ほど、1回の呼び出しの裏で複数の要求が送られます。ADSI で `PageSize` を設定すると、ADSI が次のページを自動で取得するので、アプリケーションには1回の列挙に見えても、通信路には複数の SearchRequest と cookie のやり取りが流れます（[4.7.1節](#ch17-screen-verify-15-06-a-section)の[画面17-19](#ch17-screen-verify-15-06-a)のページング検索も同じです）。属性を後から読み込む動作、参照先への接続、利用者ごとのバインドも、追加の要求を生みます。そのため、性能を評価するときは、実際に送られた LDAP の操作の数と接続の数で考えてください。

<a id="ch17-search-workflow-d819a20" name="ch17-search-workflow-d819a20"></a>

#### 2.1.3 TCP、BER、TLS、SASL の役割の違い

TCP はバイト列を順序どおりに届けますが、LDAP の要求が成功したことまでは保証しません。TCP の接続が確立してもバインドが拒否されることがあり、バインドに成功しても検索が上限に達することがあり、エントリーを受け取っても最終結果が失敗のことがあります。そのため、接続、バインド、検索、最終結果のそれぞれの成功を別々に確かめないと、どの段階で失敗したのかがわかりません。

LDAP のメッセージは Abstract Syntax Notation One（ASN.1）の Basic Encoding Rules（BER、基本符号化規則）で符号化されます。アプリケーションが渡すフィルターの文字列は、ライブラリがプロトコルの構造に変換してから送ります。BER は符号化の規則であって暗号化ではないので、パケットを解析ツールにかければ、フィルターも返された属性値もそのまま読み取れます。機密性が必要なら、TLS か SASL の暗号化が必要です。

TLS は LDAP のメッセージを暗号化し、証明書の検証で相手の名前を確かめます。SASL は、認証と、必要ならメッセージの署名や暗号化を LDAP の接続に組み込みます。パケットを解析してフィルターが読めない場合でも、通信が暗号化されているとは限りません。解析ツールがその形式を解釈できていないだけのこともあるので、保護の有無は、交渉された認証方式や TLS の確立を見て判断します。TCP、BER、TLS、SASL の役割と、各層だけでは判断できない事柄を[図17-4](#figure-17-directory-search-09)に示します。

<a id="figure-17-directory-search-09" name="figure-17-directory-search-09"></a>

![図17-4 TCP、BER、TLS、SASL の役割](../images/17-directory-search-09.png)

**図17-4**　TCP、BER、TLS、SASL の役割

[図17-4](#figure-17-directory-search-09)が示すように、TCP が行うのはバイト列の転送までであり、BER はメッセージ構造を表す符号化規則にすぎないため暗号化にはなりません。通信内容を暗号化するのは TLS と SASL ですが、SASL を使っている事実だけでは Kerberos で認証されたのか、あるいは暗号化まで有効になっているのかまでは決まりません。

通常の LDAP の検索は TCP で行います。[DC Locator](../GLOSSARY.md#term-dc-locator) が UDP の389番で送る [LDAP ping](../GLOSSARY.md#term-ldap-ping) は、DC を見つけるための小さな問い合わせであり、UDP で subtree 検索を行うためのものではありません。プロトコル仕様には Connectionless LDAP（CLDAP、UDP 上の LDAP）もありますが[[2]](#ch17-ref-2)、一般のアプリケーションの検索には TCP の389番（または636番）が必要で、UDP の389番を開けても、TCP の389番は閉じられません。

<a id="ch17-observe-adws-vs-ldap-listeners" name="ch17-observe-adws-vs-ldap-listeners"></a>

#### 2.1.4 ADWS と LDAP/LDAPS/GC の待ち受けポートの表示

DC 上では、直接の LDAP 経路（TCP `389`・`636`・`3268`）と PowerShell の ActiveDirectory モジュールが使う ADWS 経路（TCP `9389`）が別プロセスで待ち受けています（[2.5.5節](#ch17-connection-bind-1d995e0)）。サービス状態と待ち受けプロセスは、次のコマンドで表示できます。

```powershell
Get-Service -Name ADWS, NTDS | Format-Table Name, Status, StartType -AutoSize
Get-NetTCPConnection -LocalPort 389, 636, 3268, 9389 -State Listen -ErrorAction SilentlyContinue |
    Select-Object LocalAddress, LocalPort, OwningProcess |
    Sort-Object LocalPort |
    Select-Object -First 10 |
    Format-Table -AutoSize
```

<a id="ch17-screen-verify-15-32" name="ch17-screen-verify-15-32"></a>

![画面17-1 ADWS・NTDS サービス状態と TCP 389/636/3268/9389 待ち受け確認](../images/captures/VERIFY-17-32.png)

**画面17-1**　ADWS・NTDS サービス状態と TCP 389/636/3268/9389 待ち受け確認

[画面17-1](#ch17-screen-verify-15-32)では、`ADWS` と `NTDS` の両サービスが `Running`（`Automatic`）で稼働しています。TCP `389`、`636`、`3268` は IPv4（`0.0.0.0`）・IPv6（`::`）とも同じプロセス（`OwningProcess : 868`、[`lsass.exe`](../GLOSSARY.md#term-lsass)）が待ち受け、TCP `9389` は別のプロセス（`OwningProcess : 3284`、`Microsoft.ActiveDirectory.WebServices.exe`）が待ち受けています。[図17-3](#figure-17-directory-search-08)で示したとおり、クライアントから `Get-ADUser` が成功しても、確かめられるのは TCP `9389` の到達性だけです。LDAP アプリケーションが使う TCP `389`／`636`／`3268` の通信可否とバインド保護は、それぞれのポートに対して確かめてください。

さらに詳しく：[3.1 DC の中で検索を処理する層](#ch17-search-workflow-c31690a)、[3.2 インデックスと検索計画](#ch17-search-plans)

<a id="ch17-ldap-information-model" name="ch17-ldap-information-model"></a>

### 2.2 LDAP の情報モデル

検索のフィルターも、返される属性も、検索のベース DN の指定も、ディレクトリのデータの形に従って解釈されます。解釈の前提になるのは、クラスと属性を定めるスキーマ、オブジェクトの名前である DN、接続先のサーバー自身の情報を返す rootDSE の3つです。

<a id="ch17-ldap-information-model-58aed60" name="ch17-ldap-information-model-58aed60"></a>

#### 2.2.1 クラス、属性、スキーマ

AD のオブジェクトは、スキーマで定義されたクラスに属します。属性にも、構文、単一値か複数値か、照合の規則がスキーマで決まっており、どの属性を必須とし、どれを省略できるものとするかはクラスの定義で決まります。検索のフィルターも、このスキーマに従って解釈されます。整数の属性は数値として、DN の属性は DN として比べられ、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）やグローバル一意識別子（GUID）のようなバイナリの値はバイト列として比べられます（[2.4.2節](#ch17-filter-evaluation-f8d5940)）。また、フィルターに書くのは属性の LDAP 表示名（`lDAPDisplayName`）です。管理ツールの画面に出るラベルは、言語ごとの表示指定子で決まる別の名前なので、ラベルをそのままフィルターに書いても一致しません。

クラスには3つの種類があります。structural クラスはオブジェクトの基本的な型と配置を決め、abstract クラスはほかのクラスが継承するためだけに使われ、auxiliary クラスは属性の組を追加します。AD DS では、クラス定義に静的に結び付ける補助クラスのほか、個々のオブジェクトへ動的に補助クラスを付けることもできます（dynamic auxiliary class）[[30]](#ch17-ref-30)。スキーマに加えたクラスは削除できないので（[第2章](02-schema.md#ch02-schema-extension)）、独自のクラスは現在のスキーマと公開仕様に基づいて設計してください。

独自のクラスや属性を定義する際には、名前とは別にオブジェクト識別子（OID）が必要になります。OID はクラス、属性、制御などを重複なく識別するための番号であり、独自のクラスや属性には自組織が取得した OID の配下から番号を割り当てます。既存の Microsoft の OID に似せて番号を作ると、ほかの製品の定義と衝突するおそれがあります。また、スキーマのバージョン、DC の OS、機能レベルは、それぞれ別に変わります。スキーマに新しい属性が加わっていても、その属性を使う機能を処理できるのは対応する OS の DC だけなので、属性があることだけでは、すべての DC がその機能を提供できるとは判断できません。

`objectClass` は、オブジェクトのクラスとその上位のクラス（`top` まで）を値に持つ多値属性です。たとえばユーザーなら `top`、`person`、`organizationalPerson`、`user` が入ります。`objectCategory` は、オブジェクトの分類を1つの DN で表す単一値の属性で、型による絞り込みに使われます。人のユーザーだけを探すには、`(&(objectCategory=person)(objectClass=user))` のように両方を組み合わせます。`objectCategory=person` だけでは連絡先も一致し、`objectClass=user` だけでは `user` を継承するコンピューターも一致するので、両方の条件が重なる部分だけがユーザーになります（[2.4.4節](#ch17-filter-evaluation-34dbe88)）。ただし、スキーマに独自のクラスを加えている場合は、そのクラスの既定の分類によってこの組み合わせに含まれたり外れたりするので、対象が意図どおりかを確かめてください。[[4]](#ch17-ref-4)クラスの継承と `objectClass`・`objectCategory` の値の関係は[図17-5](#figure-17-directory-search-47)のとおりです。

<a id="figure-17-directory-search-47" name="figure-17-directory-search-47"></a>

![図17-5 クラスの継承と objectClass、objectCategory の値](../images/17-directory-search-47.png)

**図17-5**　クラスの継承と objectClass、objectCategory の値

[図17-5](#figure-17-directory-search-47)からわかるとおり、ユーザーオブジェクトの `objectClass` には自身のクラス `user` だけでなく、継承元である `organizationalPerson`、`person`、`top` までがすべて値として入ります。一方、`objectCategory` には分類を表す1つの DN だけが入ります。この2つの性質を組み合わせることで、コンピューターや連絡先を除いた人のユーザーだけを絞り込むフィルターが成り立ちます。

<a id="ch17-ldap-information-model-95d48c4" name="ch17-ldap-information-model-95d48c4"></a>

#### 2.2.2 属性の定義とオブジェクトが持つ値

スキーマでは、`attributeSchema` オブジェクトが、属性の名前、OID、構文、単一値か複数値か、値の範囲、インデックスの指定などを定義します。`classSchema` オブジェクトは、そのクラスにどの属性を許すか、どのクラスを継承し、どの補助クラスを使うかを定義します。`description` のような属性は、一度定義すれば多くのクラスで使われます。インデックスはクラスではなく属性に対して作られるので[[35]](#ch17-ref-35)、ある属性のインデックスやあいまいな名前解決（ANR、複数の属性をまとめて検索する仕組み。[2.4.5節](#ch17-filter-evaluation-53c51ea)）の指定を変えると、特定のクラスのオブジェクトだけでなく、その属性を持つすべてのクラスのオブジェクトに影響します。

`classSchema` が並べる必須と省略できる属性は、そのクラスのオブジェクトが持てる属性の枠であり、個々のオブジェクトに実際に格納された値とは区別されます。省略できる属性が多数定義されていても、値が未設定の属性は検索結果に含まれません。検索結果に特定の属性が見当たらないときは、スキーマ上そのクラスで未定義である、オブジェクトに値が未設定である、要求する属性の一覧から漏れている、読み取り権限が不足している、という4つの原因が考えられます。原因ごとに対処が異なるため（[2.10.2節](#ch17-application-design-3bc953f)）、どれに当たるかを見分けてください。この4つの理由を[図17-6](#figure-17-directory-search-11)に示します。

<a id="figure-17-directory-search-11" name="figure-17-directory-search-11"></a>

![図17-6 属性が結果に出ない4つの理由](../images/17-directory-search-11.png)

**図17-6**　属性が結果に出ない4つの理由

[図17-6](#figure-17-directory-search-11)に分類したとおり、検索結果に目的の属性が見当たらないときの原因は4か所に分かれます。属性を要求し忘れているなら検索要求の側、クラスに許されていないならスキーマの定義、値が未設定ならオブジェクトのデータ、読み取りの許可がないなら ACL が原因です。原因によって確認先が異なるため、属性が返らないことだけを根拠に「値が未設定だ」と判断してはなりません。なお、GC への検索で部分属性セットに含まれないために返らない場合はこれとは別の理由になります（[2.7.1節](#ch17-gc-and-links-a6ecf94)）。

構築属性（constructed attribute）は、データベースに保存された値ではなく、読み出しのたびに DC が動的に計算して返す属性です。たとえば `tokenGroups` は、そのユーザーが入れ子を含めて属するグループの SID を要求ごとに計算して返します。運用属性（operational attribute）や構築属性の多くは、属性名を明示して要求したときだけ返却されます。また、構築属性はフィルターの条件に指定すると `inappropriateMatching` エラーで失敗するため[[15]](#ch17-ref-15)、`tokenGroups` の値を読み取ることはできても、`tokenGroups` を条件にしてユーザーを検索する用途には使えません。

<a id="ch17-ldap-information-model-74cc01c" name="ch17-ldap-information-model-74cc01c"></a>

#### 2.2.3 属性を識別する値と値の長さの上限

属性を識別する値は3つあり、用途が違います。LDAP 表示名（`lDAPDisplayName`）は要求やフィルターで属性を指す名前、`attributeID` の OID はスキーマの中で属性を一意に識別する番号、`schemaIDGUID` は、オブジェクトごとの[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）で特定の属性に許可を与えるときなどに属性を指す GUID です[[22]](#ch17-ref-22)。また、属性の定義を識別する `schemaIDGUID` と、個々のオブジェクトを識別する [`objectGUID`](../GLOSSARY.md#term-object-guid) は、どちらも GUID ですが、別のものを指します（[第2章](02-schema.md#ch02-attribute-definitions)）。

さらに、属性の定義の `attributeSecurityGUID` は、その属性が属するプロパティセット（複数の属性をまとめて許可を与えるための組）を示します。ACE には、個々の属性の `schemaIDGUID` だけでなく、プロパティセットの GUID が書かれていることもあり、その場合はプロパティセットに属するすべての属性に許可が適用されます。そのため、属性の名前だけを見ても、その属性を読めるかどうかは決まりません。ACL を読むときは、ACE の GUID が属性を指すのか、プロパティセットを指すのかを解決してください（[第39章](39-permissions.md#ch39-ad-permissions)）。

DN、[相対識別名](../GLOSSARY.md#term-rdn)（RDN）、属性の値の長さの上限は、LDAP の名前の構造と、スキーマの `rangeUpper` などの両方で決まります。通信路の UTF-8 でのバイト数、Unicode の文字数、属性の構文ごとの長さの条件は、同じではありません。日本語の文字は UTF-8 で1文字が3バイトになることが多いので、英数字の名前と同じ計算で日本語の名前が上限に収まるかを判断すると、誤ります。

`rangeUpper` の意味は構文によって違い、整数の属性では値の最大値、文字列の属性では長さの上限を表します。Boolean や Object(DS-DN) のような構文では、同じ効果を持たないことがあります[[22]](#ch17-ref-22)。名前は似ていますが、`rangeUpper` は1つの値の大きさの上限であり、範囲取得（range retrieval、多値属性の値を分けて取得する仕組み。[2.9.5節](#ch17-paging-and-range-b6664af)）が1回に返す値の数の上限（`MaxValRange`）とは関係がありません。また、Windows Server 2025 の [32KB のページ](../GLOSSARY.md#term-32kb-pages)のデータベース（[第4章](04-database-32k-pages.md#ch04-page-size-limits)）で1つのオブジェクトに格納できる量が増えても、属性の構文による制約がなくなるわけではありません。

<a id="ch17-ldap-information-model-c5ffbae" name="ch17-ldap-information-model-c5ffbae"></a>

#### 2.2.4 スキーマを変更するときの制約

既存のクラスに後から加えられるのは、省略できる属性（`mayContain`）だけです。必須の属性（`mustContain`）はクラスの作成後には変更できず、補助クラスを加えても増やせません[[49]](#ch17-ref-49)。新しい属性を必須にしたい場合は、新しいクラスを設計します。省略できる属性を加える場合も、その値をどのアプリケーションが設定するか、既存のオブジェクトにどう値を入れるか、同期先や古いクライアントがどう扱うかを、検索の便利さとは別に確かめてください。

スキーマの定義の OID と LDAP 表示名の一意性、システムだけが変更できる属性の制約、定義を無効にする `isDefunct` などは、日常の検索よりはるかに影響の大きい、フォレスト全体の管理上の変更にかかわります。スキーマに加えたクラスや属性は削除できず、無効にしたものの OID も再利用できません[[50]](#ch17-ref-50)。アプリケーション専用の属性やクラスを、フォレストのスキーマとは独立して持ちたいなら、AD LDS のような別のディレクトリを使うことも含めて設計してください（[第21章](21-ad-lds.md#ch21-partitions-and-schema)）。

<a id="ch17-ldap-information-model-de1b27b" name="ch17-ldap-information-model-de1b27b"></a>

#### 2.2.5 DN、RDN、変わらない識別子

DN はディレクトリツリーの中でのオブジェクトの現在の位置を表します。`CN=Aoi,OU=People,DC=ad,DC=example,DC=com` では、RDN（相対識別名。オブジェクト自身を表す先頭の部分）は `CN=Aoi`、親は `OU=People,...` です。RDN に使う属性はクラスごとにスキーマで決まっており、通常のオブジェクトは `CN=`、OU は `OU=`、ドメインは `DC=` のように使い分けます。RDN の一意性が求められるのは同じ親コンテナーの直下に限られ、別のコンテナーには同じ `CN=Aoi` を並存させられます。そのため、DN が一意であっても表示名がフォレスト全体で一意とは限らず、表示名で人物を特定する処理は同名の別人を取り違えるおそれがあります。DN を構成する各部分と親子階層の関係を[図17-7](#figure-17-directory-search-06)に示します。

<a id="figure-17-directory-search-06" name="figure-17-directory-search-06"></a>

![図17-7 DN をオブジェクトから親へ読む](../images/17-directory-search-06.png)

**図17-7**　DN をオブジェクトから親へ読む

[図17-7](#figure-17-directory-search-06)が示すように、ユーザー Aoi の DN はオブジェクト自身の RDN を先頭に置き、親の `OU=People`、ドメインへと上位の DN を受け継ぐ構造になっています。したがって、同じ CN が別の OU に存在していても、DN 全体を見れば配置先を一意に区別できます。一方、`objectGUID` はこうしたツリー上の位置とは独立して付与される別の識別子です。

`CN=Aoi,OU=Tokyo,...` と `CN=Aoi,OU=Osaka,...` は、同じ CN の値を持ちますが、親が違うので別の DN です。CN は表示名に近い名前として使われることが多いですが、ドメイン全体で一意なサインイン名でも、オブジェクトを識別する GUID でもありません。同じ名前の人を同じ OU に置こうとすると、RDN が重複するので作成できません。そのため、同じ OU に同名の人が入りうるなら、名前に部署などの区別の要素を加えるといった、RDN が重複しない命名の規則を先に決めておいてください。既存のクラスの RDN 属性を変更するスキーマ変更は元に戻せず、既存のアプリケーションとの互換性も崩れるおそれがあります。外部のシステムが参照するキーには、DN の変更に左右されない GUID を使い、人が読む CN の命名規則とは切り分けて設計してください。

RDN はオブジェクト自身の名前の部分で、DN はその RDN に親の RDN を順にたどって付け足した、現在の位置を表す名前です。そのため、OU を移動したり名前を変えたりすると、その下にあるすべてのオブジェクトの DN が変わります。このとき、オブジェクトの GUID は変わりません。保存した DN の文字列を主キーに使っていると、OU を1つ移動しただけで、その下のオブジェクトへの参照がすべて切れます。OU を移動した前後に変わる値と変わらない値の違いを[図17-8](#figure-17-directory-search-12)で比べます。

<a id="figure-17-directory-search-12" name="figure-17-directory-search-12"></a>

![図17-8 OU の移動で変わるものと変わらないもの](../images/17-directory-search-12.png)

**図17-8**　OU の移動で変わるものと変わらないもの

[図17-8](#figure-17-directory-search-12)のように、`OU=Tokyo` の下にあるユーザー `CN=Ren` は、`OU=Tokyo` ごと `OU=Osaka` の配下へ移動すると、親の階層の変化に合わせて DN に `OU=Osaka` が加わります。これに対し、`objectGUID` は移動前とまったく同じ値のまま変わりません。

DN は移動や名前の変更で変わるので、オブジェクトを長く追跡するキーには向きません。キーには、用途に応じて `objectGUID` か[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)の SID を使います。同じ名前で作り直したオブジェクトは、新しい GUID と SID を持つ別のオブジェクトです。アクセス許可は SID で記録されているので、削除して作り直したアカウントには、元のアカウントに与えていた許可は引き継がれません。

AD DS のドメインでは、`ad.example.com` という [Domain Name System](../GLOSSARY.md#term-dns)（DNS）名から `DC=ad,DC=example,DC=com` という DN が決まります。ただし、変換の元にする名前を取り違えやすいです。ホストの DNS サフィックス、ユーザーの[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）サフィックス、検索したいドメインは同じとは限らず、AD LDS のパーティションは DNS 名と関係のない DN を持てます。これらを同じと仮定すると、別のドメインや AD LDS に接続したときに、存在しないベース DN を指定して検索が失敗します。検索を始めるときは、接続先の rootDSE が返す名前付けコンテキストからベース DN を選ぶほうが確実です。

<a id="ch17-ldap-information-model-d9d0cf5" name="ch17-ldap-information-model-d9d0cf5"></a>

#### 2.2.6 DN、フィルター、URL のエスケープと正規名

DN の中の特殊文字のエスケープと、フィルターの値のエスケープは、規則が違います。DN ではカンマや先頭の空白などを `\` を前に付けて表しますが、フィルターでは `*`、`(`、`)`、`\`、NUL を `\2a` のような16進の形で表します[[4]](#ch17-ref-4)。そのため、DN として正しくエスケープした文字列でも、フィルターに埋め込むにはフィルター用の変換がもう一度必要になります。LDAP の URL に置くなら、さらに URL の符号化が加わります。どこにでも使える1つのエスケープ関数で済ませると、どこかの層で特殊文字がそのまま解釈され、検索の誤りや LDAP injection につながります。名前をどの層に置くかに応じて、別々のエンコーダーを使ってください。

たとえば、`Kimura, Aoi` のようにカンマを含む人物の名前を RDN にすると、DN の中では `CN=Kimura\, Aoi,OU=People,...` のように、区切りのカンマと区別するためにエスケープします。この DN を `(member=…)` の条件に入れる場合は、DN の中の `\` がフィルターの特殊文字なので、フィルター用にもう一度 `\5c` へ変換します[[4]](#ch17-ref-4)。その DN を URL に入れるなら、DN としてエスケープした文字列を、URL の符号化で一度だけ変換します。どの層でどの変換が元に戻されるかは使う API によって違うので、二重に変換したり変換が抜けたりしないよう、API の仕様で確かめてください。

管理ツールが表示する正規名（canonical name）も、DN とは別の形式です。正規名は `ad.example.com/People/Aoi` のように、ドメイン名から下へスラッシュで区切って表します。これに対して DN は `CN=Aoi,OU=People,DC=ad,DC=example,DC=com` のように、子から親へ向かって並べます。[4.5節](#ch17-observe-referrals)の[画面17-16c](#ch17-screen-verify-15-03-c)にある `canonicalName` の値が正規名の例です。管理ツールの表示をそのままベース DN として検索要求に渡しても、DN の形式ではないので、検索は成功しません。

<a id="ch17-ldap-information-model-734633b" name="ch17-ldap-information-model-734633b"></a>

#### 2.2.7 rootDSE が示す接続先の情報

rootDSE は、接続したサーバー自身の能力と、そのサーバーが保持するパーティションを知るためのエントリーです。ベース DN を空にした base スコープの検索で読み、`defaultNamingContext`、`namingContexts`、`configurationNamingContext`、`schemaNamingContext`、`supportedControl`、`supportedSASLMechanisms` などを問い合わせます。rootDSE はどの名前空間にも属さず、ドメインのルートのように複製されるオブジェクトではありません[[31]](#ch17-ref-31)。接続先のサーバーが自分について答える情報なので、`dnsHostName` や `highestCommittedUSN` のように DC ごとに値が違う属性があります。ある DC の rootDSE の内容を、ほかの DC にも当てはめることはできません（[2.2.8節](#ch17-ldap-information-model-413393f)）。[[2]](#ch17-ref-2)

ベース DN を空にした base スコープの検索は、rootDSE を読む操作になります。ベース DN を空にして one-level や subtree を指定しても、通常の LDAP のポートでは、それでフォレスト全体を検索できるわけではありません。GC のポートへの検索や、Phantom Root の制御を付けた検索では、空のベース DN の意味が変わります（[2.7.4節](#ch17-gc-and-links-d954892)）。そのため、空のベース DN の検索の結果は、ポート、ベース DN、スコープ、制御の組み合わせで解釈してください。

rootDSE の `namingContexts` に並ぶのは、接続した DC が保持している NC です。そこにほかのドメインがないのは、その DC がほかのドメインの完全レプリカを持っていないためであり、フォレストにほかのドメインがないことを意味しません。フォレストにどの NC があるかを知るには、`configurationNamingContext` が示す構成 NC の `CN=Partitions` にある `crossRef` を調べます（[2.6.3節](#ch17-referrals-62cd3df)）。`namingContexts` はその DC が持つ NC、`crossRef` はフォレストにある NC、と役割が違います。

rootDSE の `supportedControl` と `supportedExtension` は、別の情報です。`supportedControl` は通常の操作に付ける制御（ページング、ソートなど）に、`supportedExtension` は StartTLS や fast bind（[2.5.4節](#ch17-connection-bind-83b592b)）のような拡張操作に、サーバーが対応しているかを示します。fast bind の OID を `supportedControl` の中に探して見つからないからといって非対応と判断したり、ページングの OID が `supportedExtension` にないから使えないと判断したりすると、誤ります。対応する LDAP の版は `supportedLDAPVersion` が示し、Windows Server 2025 の DC は `3` と `2` の2つの値を返します。

同じように、`supportedSASLMechanisms` は SASL の認証方式（[4.7.1節](#ch17-screen-verify-15-06-a-section)の[画面17-20](#ch17-screen-verify-15-06-b)では `GSSAPI`、`GSS-SPNEGO`、`EXTERNAL`、`DIGEST-MD5`）、`supportedLDAPPolicies` はクエリポリシーの名前、`namingContexts` は DC が保持する NC を示し、それぞれ用途が違います。どれもサーバーが何に対応しているかを示すだけで、実際の接続で交渉された認証や保護、現在のポリシーの値、利用者のアクセス権は、それぞれ別の方法で調べてください。rootDSE が答える内容を[図17-9](#figure-17-directory-search-13)にまとめます。

<a id="figure-17-directory-search-13" name="figure-17-directory-search-13"></a>

![図17-9 rootDSE が答える内容](../images/17-directory-search-13.png)

**図17-9**　rootDSE が答える内容

[図17-9](#figure-17-directory-search-13)にまとめたとおり、rootDSE からはドメインや構成のコンテキスト、対応する LDAP 制御や認証方式、サーバー時刻など6種類の領域にわたる属性を取得できます。ただし、rootDSE は接続した DC 自身が返す固有の情報なので、ある DC で得られた結果をほかの DC へそのまま当てはめることはできません。また、`namingContexts` はその DC 自身が持つ NC を示すのに対し、フォレスト全体に存在する NC の一覧は `crossRef` で表される点も区別が必要です。

<a id="ch17-ldap-information-model-413393f" name="ch17-ldap-information-model-413393f"></a>

#### 2.2.8 rootDSE への検索と通常の検索の違い

rootDSE を検索するときに返す属性を指定する場合は、LDAP 表示名で書いてください。通常のオブジェクトの検索では属性を数値の OID でも指定できますが、rootDSE では、OID で指定した属性は存在しない属性と同じに扱われます。また、rootDSE に対する検索では、フィルターの内容は原則として無視されます[[28]](#ch17-ref-28)。

そのため、rootDSE に `(objectClass=user)` のような条件を送って結果が返っても、それはユーザーの検索が動くことの確認にはなりません。rootDSE は接続先の能力、NC、状態を知るための特別なエントリーで、通常のオブジェクトのようにフィルターで評価されるわけではないからです。

rootDSE は、匿名の接続でも読み取れます。ただし AD DS の既定では、匿名接続に許可される操作は rootDSE の検索とバインドに限られ、ユーザー一覧などの通常検索には認証済みバインドが必要です。フォレストの `dSHeuristics` 属性の7文字目を変更すれば匿名クライアントにも ACL 上の許可範囲を開放でき[[29]](#ch17-ref-29)、AD LDS も別の設定で挙動が変わります。このように匿名で読める範囲は環境設定に左右されるため、アプリケーションは専用のアカウントでバインドする設計にしておくと DC 側の設定変更で突然動作が止まる事態を防げます。

さらに詳しく：[3.4 ソート、VLV、ASQ、削除済みオブジェクトの検索](#ch17-search-controls)

実機で確かめる：[4.2 rootDSE への検索と通常の検索の違いを確認する](#ch17-observe-ldap-information-model)

<a id="ch17-search-messages" name="ch17-search-messages"></a>

### 2.3 検索の要求と応答の構造

[2.2節](#ch17-ldap-information-model)の情報モデルの上で、クライアントは検索要求を組み立て、サーバーは応答を返します。検索要求の各項目はそれぞれ別の指定を表し、応答は一致したオブジェクト・続きを検索すべきサーバー・最終結果という3種類のメッセージで返ります。制御は要求に追加の指示を付け、拡張操作は標準の操作とは別の操作を行います（フィルターの詳しい評価は[2.4節](#ch17-filter-evaluation)）。

<a id="ch17-search-messages-5fcf25e" name="ch17-search-messages-5fcf25e"></a>

#### 2.3.1 検索要求に含まれる項目

LDAP の検索要求には、次の表の項目が含まれます。右の列は、それぞれの項目を誤解したときに起きやすい問題です。

|項目|意味|よくある誤り|
|---|---|---|
|ベース DN|検索を始める DN|接続した DC が保持していないパーティションを指定し、参照（リフェラル）が返る|
|スコープ|base、one-level、subtree|base の検索で、起点の下の子孫まで返ると思い込む|
|フィルター|候補オブジェクトの条件|入力値を文字列のまま埋め込み、LDAP injection の穴を作る|
|要求する属性|返す属性の集合|全属性を要求して、負荷と情報が漏れる範囲を増やす|
|size limit / time limit|クライアントが求める上限|クライアントの指定でサーバー側の上限を解除できると思い込む|
|controls|ページング、ソートなどの追加の指定|サーバーが対応していない制御を critical として送り、検索全体が失敗する|
|認証状態|検索を実行するセキュリティコンテキスト|TCP 接続の成功をバインドの成功と同じものとみなす|

<a id="ch17-search-messages-832bfec" name="ch17-search-messages-832bfec"></a>

#### 2.3.2 ベース DN とスコープ

スコープの base はベース DN のオブジェクト自身だけ、one-level はその直接の子だけ、subtree はベース DN 自身とその下のすべてを対象にします。スコープが決めるのは DN の階層の範囲であり、グループの所属関係はたどりません。そのため、グループのメンバーが別の OU にいれば、グループのある OU を subtree で検索しても、そのメンバーは結果に入りません。グループのメンバーを集めるには、グループの `member` 属性を読むか、ASQ（[3.4.6節](#ch17-search-controls-962bbe9)）を使います。オブジェクトがどこにあるかと、どのグループに属するかは、別の手段で調べることになります。同じ起点を指定したときに3つのスコープが対象とする範囲の違いを[図17-10](#figure-17-directory-search-05)に示します。

<a id="figure-17-directory-search-05" name="figure-17-directory-search-05"></a>

![図17-10 LDAP 検索のベース DN と3つのスコープ](../images/17-directory-search-05.png)

**図17-10**　LDAP 検索のベース DN と3つのスコープ

[図17-10](#figure-17-directory-search-05)では、同じ `OU=People` を起点にしても、base では起点の1件だけ、one-level では直下の子3件だけ、subtree では起点と配下すべての5件が対象になります。ただし、スコープを subtree まで広げても、別の NC を同じ検索で無条件に横断するわけではありません。[4.3節](#ch17-observe-search-messages)の[画面17-10](#ch17-screen-verify-15-01)は、この階層を実際に検索した結果です。

実機で確かめる：[4.3 スコープによる検索範囲の違いを確認する](#ch17-observe-search-messages)

<a id="ch17-search-messages-754013c" name="ch17-search-messages-754013c"></a>

#### 2.3.3 スコープ、フィルター、要求する属性の役割の違い

ある部門の人の電話番号を一覧にする検索では、ベース DN とスコープ、フィルター、要求する属性がそれぞれ別のことを決めます。ベース DN とスコープは人がどこに置かれているかを、フィルターは何をもってその部門の人とするかを、要求する属性はどの情報を返すかを決めます。部門を表すのに OU を使う運用と、`department` 属性を使う運用は、別のデータの持ち方です。これら3つの指定が検索結果のどこを決めているのかを[図17-11](#figure-17-directory-search-14)に示します。

<a id="figure-17-directory-search-14" name="figure-17-directory-search-14"></a>

![図17-11 範囲、行、列を決める3つの指定](../images/17-directory-search-14.png)

**図17-11**　範囲、行、列を決める3つの指定

[図17-11](#figure-17-directory-search-14)では、ベース DN とスコープで対象オブジェクトの母集団が決まり、フィルターの `(department=Engineering)` がその中から一致する行だけを残して `Sales` のオブジェクトを外します。さらに要求する属性が取り出す列を選ぶため、返されるのは `telephoneNumber` の値だけであり、検索条件に指定した `department` 自体は要求する属性に含めない限り結果へ現れません。

OU の subtree にいるユーザーをその部門の人とするなら、別の OU に移したユーザーは、すぐに検索の範囲から外れます。一方、`department` で部門を表すなら、OU の移動と `department` の更新は別々に起こるので、OU は移したが `department` はまだ古い、という状態があり得ます。2つの方法で結果が食い違ったときは、[AD の複製](../GLOSSARY.md#term-ad-replication)の障害を疑う前に、業務で部門を OU と `department` のどちらで表しているかを確かめてください。

表示する電話番号も、値が設定されていない、読む権限がない、多値の属性（`otherTelephone` など）で値が多い、ライブラリが型を変換する、といった理由で、人によって結果が違って見えることがあります。対象のオブジェクトが一致したことと、必要な属性を完全に取得できたことは、別々に扱ってください。

たとえば、フィルターに属性 X の等価の条件を入れ、要求する属性に X を含めなければ、結果に X の値は表示されませんが、候補は X で絞り込まれています。逆に、要求する属性に X を入れても、フィルターに X の条件を入れなければ、X の値で候補は絞られません（[4.6.1節](#ch17-screen-verify-15-04-section)の[画面17-17](#ch17-screen-verify-15-04)は、`1.1` で属性を何も返さないまま、フィルターで1件に絞っています）。オブジェクトを選ぶことと属性を選ぶことを分けて考えると、性能を改善するときにも、返す情報を絞るときにも、どちらを変えればよいかがわかります。

対象の人がすでにわかっているなら、GUID でその人を特定し、base スコープで必要な属性だけを読む方法があります。ドメイン全体を subtree で検索して、表示名に一致する人をすべて取得する方法と比べると、調べる候補の数、同名の人を取り違えるおそれ、必要な権限、OU を移動したときの影響が大きく違います。わかっている識別子を使えば、不必要に広い一覧を作らずに済みます。

検索要求のうち、要求する属性の一覧は返す属性（列）を選ぶもので、フィルターは返すオブジェクト（行）を選ぶものです。応答で属性の名前だけが返って値がないのは、要求で typesOnly（属性の名前だけを返す指定）を使った場合や、値の数が多くて range 付きの名前に値が移された場合（[2.9.6節](#ch17-paging-and-range-54acf63)）です。また、読む権限のない属性は、名前ごと結果から外れます。名前だけが返った属性を、値が設定されていない属性として扱うと、typesOnly の結果や range 付きの名前を、未設定の属性と取り違えます。

<a id="ch17-search-messages-afda848" name="ch17-search-messages-afda848"></a>

#### 2.3.4 応答のメッセージと最終結果

検索の応答には3種類のメッセージがあります。SearchResultEntry は一致したオブジェクト1つの DN と要求された属性を、SearchResultReference は続きを検索すべき別のサーバーを、SearchResultDone はその検索要求の最終結果を表します。ページングでは、SearchResultDone に付く制御に続きの cookie が入ります。エントリーが何件か返った後で、最終結果が timeLimitExceeded になることもあるので、1件でも読めたら成功、とは判断できません（[2.10.5節](#ch17-application-design-ff92a67)）。

LDAP では、クライアントが要求ごとに MessageID という番号を付け、サーバーは応答に同じ番号を付けて返します。1つの接続で複数の検索を非同期に実行すると、別々の検索のエントリーや最終結果が、同じ接続の上で入り混じって届きます。そのため、届いた順に結果を1つの一覧へまとめると、別の検索の結果が混ざります。アプリケーションは、ライブラリが返す要求のハンドルごとに結果を分けて受け取る必要があります。1回の検索要求に対して3種類の応答が返る流れは[図17-12](#figure-17-directory-search-15)のとおりです。

<a id="figure-17-directory-search-15" name="figure-17-directory-search-15"></a>

![図17-12 検索の応答の3種類のメッセージ](../images/17-directory-search-15.png)

**図17-12**　検索の応答の3種類のメッセージ

[図17-12](#figure-17-directory-search-15)のように、DC はクライアントが検索要求に付けた MessageID をそのまま各応答に付けて返します。一致したオブジェクトの数だけエントリーが返り、続きを別サーバーへ問い合わせる必要がある場合だけ参照が返り、最後に最終結果が1回届きます。途中でエントリーを受け取っていても、最終結果の結果コードを確認するまでは検索が正常に完了したとは言えません。

最終結果には、結果コードのほかに、`matchedDN` と `diagnosticMessage`（診断の文字列）が付きます。[4.5節](#ch17-observe-referrals)の[画面17-16b](#ch17-screen-verify-15-03-b)にある `0000202B: RefErr: DSID-031007A1, data 0, 1 access points` は、diagnosticMessage の例です。この文字列の形式や内容は、失敗の種類や OS のバージョンによって違い、すべてが公開されているわけではありません。意味のわからない数値や文字列から原因を推測して決めつけると、誤った対処をすることになります。また、診断の文字列やログには名前などの情報が含まれることがあるので、記録するときは、パスワードや個人情報が表に出ない方法を設計してください。

<a id="ch17-search-messages-cd9dddb" name="ch17-search-messages-cd9dddb"></a>

#### 2.3.5 制御と拡張操作

LDAP の制御（control）は、検索などの操作に追加の指示を付ける仕組みです。制御は、種類を表す OID、critical かどうかの指定（criticality）、制御ごとの値を持ち、要求に付ける制御と、応答に付いて返る制御があります。critical を付けた制御をサーバーが処理できない場合、サーバーはその制御を無視して操作を実行することはせず、操作全体をエラーにします。critical を付けない制御なら、サーバーは処理できなくても無視して操作を続けるので、クライアントは応答の制御を見ない限り、自分の指示が無視されたことに気付きません。たとえば、ソートが無視されたのに並べ替えた結果だと思い込む、といった誤りが起きます（[3.4.1節](#ch17-search-controls-2b06c96)）。[[2]](#ch17-ref-2)

サーバーが未対応の制御を受け取ったときの挙動は、`critical` フラグの有無で分かれます（[図17-13](#figure-17-directory-search-16)）。

<a id="figure-17-directory-search-16" name="figure-17-directory-search-16"></a>

![図17-13 処理できない制御の扱い](../images/17-directory-search-16.png)

**図17-13**　処理できない制御の扱い

[図17-13](#figure-17-directory-search-16)が示すように、サーバーが処理できない制御が付いていた場合、`critical` が指定されていれば操作全体がエラーとして拒否されます。一方、`critical` が付いていなければサーバーはその制御を無視して検索を続行するため、応答に含まれる制御を確認しない限り、意図した制御が適用されていないことに気付けません。

rootDSE の `supportedControl` に OID があるのは、そのサーバーがその制御を実装していることを示すだけで、どのユーザーでもその制御を使えるという意味ではありません。たとえば、変更された分だけを取り出す DirSync の制御（[2.10.4節](#ch17-application-design-0832ea5)）を使うには、そのパーティションの変更を複製する権限が要ります[[41]](#ch17-ref-41)。制御によっては、検索の対象、接続の形（GC か通常の LDAP か）、DC の OS のバージョンによっても使えるかどうかが変わります。また、ADSI や .NET の API は、ページングなどの制御を内部で自動的に付けることがあるので、アプリケーションからは1回の検索に見えても、実際には複数の要求が送られ、サーバーに途中の状態が残っていることがあります。

拡張操作（extended operation）は、Search や Add、Modify のような標準の操作とは別に、新しい操作を定義する仕組みです。制御が既存の操作に指示を加えるのに対し、拡張操作はそれ自体が独立した要求になります。StartTLS はその1つで、389番の接続を TLS で保護した状態に切り替えます。StartTLS の拡張操作が成功しただけでは、まだ通信は保護されていません。その後の TLS のハンドシェイクと証明書の検証が終わる前に資格情報を送ると、保護されていない通信路や偽のサーバーに資格情報を渡すことになります。

<a id="ch17-search-messages-104652b" name="ch17-search-messages-104652b"></a>

#### 2.3.6 検索以外の操作と更新の前に行う検索

LDAP の操作のうち、Search と Compare は読み取り、Add、Modify、Delete、ModifyDN は更新です。Bind は接続の認証、Unbind は接続の終了、Abandon は進行中の要求の中止です。更新できるかどうかは、接続やバインドの成否とは別に、操作ごと、オブジェクトや属性ごとに判定されます。

Add、Modify、Delete、ModifyDN、Compare は、それぞれ異なる LDAP 操作で、許可も個別に判定されます。属性を読める権限と、その値を比較したり書き込んだりする権限も別々です。ModifyDN でオブジェクトの名前を変えたり移動したりすると DN が変わるので、DN を保存しているアプリケーションでは、保存した値が古くなります。移動先が別のパーティションの場合は、同じパーティションの中の移動とは違う制約があります（ドメインをまたぐ移動には専用の制御が必要です）。

Compare は、属性の値が指定した値と一致するかを返す操作ですが、利用者のパスワードを確かめるのには使えません。AD のパスワードは読み取れない秘密の属性に保存され、変更にも特別な操作、保護、ポリシーの条件があります。利用者の認証は、パスワード属性の読み取りではなく、バインドのような認証の仕組みで行います。

ModifyDN は RDN や親の位置を変えますが、別の NC への移動や、フォレストをまたぐ移行まで同じように行えるわけではありません。名前の変更、アカウントの移行、新しい SID での作り直しは、それぞれ別の操作です。また、AD の中で GUID が保たれていても、外部のアプリケーションが保存している DN は古くなるので、更新が必要になることがあります。

削除や変更の前に検索で対象を確かめる運用では、検索した DC と変更する DC、対象の GUID、現在の DN、クラスが一致していることを確かめてください。検索した後に、別の管理者が対象を移動したり、名前を変えたり、削除して同じ名前で作り直したりすることがあるので、名前の文字列だけで変更の対象を決めると、別のオブジェクトを変更してしまいます。変更の前提条件と、それが満たされずに拒否されたときの安全な扱いも、あらかじめ決めておいてください。

<a id="ch17-observe-asq-domainscope-controls" name="ch17-observe-asq-domainscope-controls"></a>
<a id="ch17-observe-vlv-sort-paged-controls" name="ch17-observe-vlv-sort-paged-controls"></a>

#### 2.3.7 rootDSE の supportedControl の OID 表示

`Get-ADRootDSE` の `supportedControl` プロパティは OID に定数名を添えた整形済み文字列を返すため、OID 文字列の完全一致（`-contains`）では `False` になります。生の LDAP（`[ADSI]` や `LdapConnection`）または前方一致で各制御 OID を判定する例は次のとおりです（[2.2.7節](#ch17-ldap-information-model-734633b)、[3.4節](#ch17-search-controls)）。

```powershell
# 1. Get-ADRootDSE の整形済み文字列に対する -contains（完全一致では False になる例）
$c = (Get-ADRootDSE -Server 'dc01').supportedControl
[pscustomobject]@{
    TotalControls  = $c.Count
    HasASQ         = ($c -contains '1.2.840.113556.1.4.1504')
    HasDomainScope = ($c -contains '1.2.840.113556.1.4.1339')
    HasDirSync     = ($c -contains '1.2.840.113556.1.4.841')
    HasVLV         = ($c -contains '2.16.840.1.113730.3.4.9')
    HasSort        = ($c -contains '1.2.840.113556.1.4.473')
    HasPaged       = ($c -contains '1.2.840.113556.1.4.319')
} | Format-List

# 2. 生の LDAP rootDSE 属性（OID 文字列のみ）に対する判定
$rawControls = @(([ADSI]'LDAP://dc01.ad.example.com/RootDSE').Properties['supportedControl'])
foreach ($oid in '1.2.840.113556.1.4.1504', '1.2.840.113556.1.4.1339', '1.2.840.113556.1.4.841',
                 '2.16.840.1.113730.3.4.9', '1.2.840.113556.1.4.473', '1.2.840.113556.1.4.319') {
    "$oid -> $($rawControls -contains $oid)"
}
```

<a id="ch17-screen-verify-15-31" name="ch17-screen-verify-15-31"></a>

![画面17-2 supportedControl 総数と ASQ（1.2.840.113556.1.4.1504）・DOMAIN_SCOPE・DirSync 対応確認](../images/captures/VERIFY-17-31.png)

**画面17-2**　supportedControl 総数と ASQ（1.2.840.113556.1.4.1504）・DOMAIN_SCOPE・DirSync 対応確認

<a id="ch17-screen-verify-15-34" name="ch17-screen-verify-15-34"></a>

![画面17-3 VLV（2.16.840.1.113730.3.4.9）・Sort・Paged コントロールの対応確認](../images/captures/VERIFY-17-34.png)

**画面17-3**　VLV（2.16.840.1.113730.3.4.9）・Sort・Paged コントロールの対応確認

[画面17-2](#ch17-screen-verify-15-31)と[画面17-3](#ch17-screen-verify-15-34)では、DC の `supportedControl` に `TotalControls : 40` 件が返っているにもかかわらず、`Get-ADRootDSE` の戻り値に対して OID 文字列だけで `-contains` を評価すると `HasASQ`、`HasDomainScope`、`HasDirSync`、`HasVLV`、`HasSort`、`HasPaged` がすべて `False` になっています。これは DC が非対応だからではありません。本章の[画面17-24](#ch17-screen-verify-15-11)・[画面17-25](#ch17-screen-verify-15-12)・[画面17-23](#ch17-screen-verify-15-18)・[画面17-27](#ch17-screen-verify-15-20)・[画面17-6](#ch17-screen-verify-15-29)で動作しているとおり、すべて対応しています。`Get-ADRootDSE` が既知の OID を `"1.2.840.113556.1.4.319 (LDAP_PAGED_RESULT_OID_STRING)"` のように定数名付きの文字列へ整形して返すため、OID だけの文字列との完全一致が成り立たないのです。スクリプトで制御の対応有無を判定する際は、上のコード例の後半のように `[ADSI]` や `LdapConnection` から生の OID 一覧を取得して `-contains` で比較するか、`Get-ADRootDSE` の要素に対して先頭一致（`$c -like "$oid *"`）を使います。

さらに詳しく：[3.3 LDAP ポリシーと検索の上限](#ch17-query-limits)

実機で確かめる：[4.3 スコープによる検索範囲の違いを確認する](#ch17-observe-search-messages)

<a id="ch17-filter-evaluation" name="ch17-filter-evaluation"></a>

### 2.4 フィルターの構成と評価

検索要求の項目のうち、返すオブジェクトを選ぶのがフィルターです。フィルターは文字列として書きますが、その評価は属性の構文、値の有無、スキーマの設定に左右されるので、見た目から予想した結果と違うことがあります。

<a id="ch17-filter-evaluation-0ea5ec8" name="ch17-filter-evaluation-0ea5ec8"></a>

#### 2.4.1 フィルターの書き方とエスケープ

フィルターは括弧で囲まれた論理式です。AND は `&`、OR は `|`、NOT は `!` で表し、等価、存在、大小比較、部分文字列などの条件は、属性の照合規則に従って評価されます。次の3つは、AND、OR、多値属性の一致を使ったフィルターの例です。1つ目は `sAMAccountName` が `aoi` のユーザー、2つ目は部門が `Engineering` か `Research` のオブジェクト、3つ目は Aoi を直接のメンバーに持つグループを探します。[[4]](#ch17-ref-4)

```text
(&(objectCategory=person)(objectClass=user)(sAMAccountName=aoi))
(|(department=Engineering)(department=Research))
(&(objectClass=group)(member=CN=Aoi,OU=People,DC=ad,DC=example,DC=com))
```

上の3つのフィルターを `Get-ADUser` または `Get-ADObject` の `-LDAPFilter` にそのまま渡し（3つ目の `member` の値は Aoi の実際の DN にします）、`DistinguishedName` を表示すると、[4.4.1節](#ch17-screen-verify-15-02-section)の[画面17-11](#ch17-screen-verify-15-02)のようになります。1つ目は `CN=Aoi` の1件です。2つ目は `CN=Aoi` と、`OU=Tokyo` の下の `CN=Ren` の2件で、どちらも `ObjectClass` は `user` です。3つ目は、Aoi を直接のメンバーに持つ `CN=G-Tokyo` の1件だけが返ります。Aoi のプライマリグループである `Domain Users` は結果に入りません。プライマリグループへの所属はユーザーの `primaryGroupID` 属性で表され、グループの `member` には現れないためです（[2.7.8節](#ch17-gc-and-links-7130523)）。1つ目と2つ目のフィルターがどのような木構造になるかを[図17-14](#figure-17-directory-search-46)に示します。

<a id="figure-17-directory-search-46" name="figure-17-directory-search-46"></a>

![図17-14 フィルターは演算子と条件の木になる](../images/17-directory-search-46.png)

**図17-14**　フィルターは演算子と条件の木になる

[図17-14](#figure-17-directory-search-46)から読み取れるように、LDAP フィルターは括弧の先頭に置いた演算子を根とし、その配下に個々の条件が連なる木構造になります。AND を表す `&` は配下の3つの条件がすべて成り立つときに一致し、OR を表す `|` は2つの条件のどちらかが成り立てば一致します。なお、NOT を表す `!` は1つの条件を否定します（[2.4.3節](#ch17-filter-evaluation-7972dbb)）。

フィルターでは `*`、`(`、`)`、`\`、NUL が特別な意味を持つので、値の中にこれらの文字を含めるには、`\2a` のような規定のエスケープが必要になります[[4]](#ch17-ref-4)。利用者の入力をエスケープせずにフィルターへ連結すると、括弧を含む入力で条件が途中で閉じられ、利用者が論理式そのものを書き換えられます（LDAP injection）。前方一致の検索のために `*` をワイルドカードとして許す場合も、アプリケーションが末尾に付ける `*` だけをワイルドカードにし、入力の中の特殊文字はライブラリのエスケープ関数で符号化します。そうすれば、ワイルドカードを使えることと、論理式を書き換えられることを切り離せます。

実機で確かめる：[4.4.1 3つのフィルターの実行結果を確認する](#ch17-screen-verify-15-02-section)

<a id="ch17-filter-evaluation-f8d5940" name="ch17-filter-evaluation-f8d5940"></a>

#### 2.4.2 属性の構文と値の比較

フィルターの文字列の比較は、SQL やプログラミング言語の比較とは規則が違い、属性の構文ごとの照合規則で行われます。たとえば、多くの文字列属性は大文字と小文字を区別せずに比べられるので、`(sAMAccountName=AOI)` でも `aoi` のユーザーが一致します。大文字小文字を区別する比較を前提にした処理は、一致する件数を見誤ります。GUID や SID のようなバイナリの値も、画面に表示される `{…}` や `S-1-5-…` の文字列のままでは比較されません。値はバイト列として比較されるので、フィルターではバイトごとにエスケープした形で書きます。

String(Unicode)、整数、時刻、Object(DS-DN)、SID、GUID といった属性の構文は、フィルターに書く値の形式と、比較の意味を決めます。たとえば、時刻の属性に地域の表示形式の文字列を書いても、その属性の構文の形式（Generalized Time の `20261110122409.0Z` のような形や、大きな整数で表す時刻）と合わないので、条件として働きません。整数を文字列のように辞書順で比べたり、DN を大文字小文字を区別する単なる文字列として比べたりすると、意図と違う結果になります。ライブラリでフィルターを組み立てるときは、値をその属性の構文の形式に変換してから埋め込んでください。

`objectGUID` や SID を検索の条件に使う場合、画面に表示される文字列の形と、フィルターに書くバイトの並びは違います。たとえば GUID の `{BF967ABA-0DE6-11D0-A285-00AA003049E2}` は、表示の先頭の3つの部分のバイト順が逆になり、フィルターでは `\BA\7A\96\BF\E6\0D\D0\11\A2\85\00\AA\00\30\49\E2` と書きます[[48]](#ch17-ref-48)。使う API が GUID や SID をどの形に変換するかを確かめ、文字列の桁を手で並べ替える方法は避けてください。手で並べ替えると、バイトの順序を誤りやすいです。

フィルターの値にバイナリを含めるには、各バイトを `\` と2桁の16進で表します[[4]](#ch17-ref-4)。人が読む GUID の表示が同じでも、バイトの順序や符号化を誤れば別の値と比べることになり、何も一致しません。型を扱えるライブラリを使い、組み立てたフィルターから元の識別子に戻せるかを確かめるとよいです。

LDAP の `~=`（approxMatch）は、名前からすると、似た文字や発音で検索する演算子に見えます。しかし、AD の公開仕様では、approxMatch は equalityMatch とまったく同じに実装されており、近似の計算は行いません[[15]](#ch17-ref-15)。そのため `(sn~=Kimura)` は `(sn=Kimura)` と同じ結果になります。姓の表記の揺れやかなの違いを吸収したい場合は、ANR（[2.4.5節](#ch17-filter-evaluation-53c51ea)）を使うか、アプリケーション側で読みの属性を用意するなど、明示的に設計してください。

拡張一致（extensible match）は、OID で指定した照合規則で比較する条件です。ただし、標準の文書に定義された照合規則の OID を、AD がすべて実装しているわけではありません。AD が拡張一致の規則として公開しているのは、ビット単位の比較やリンクの連鎖をたどる照合など、AD 独自の規則です。文字列の比較のような構文ごとの通常の比較は、拡張一致の規則としては公開されていません。また、AD には固有の扱いがあり、照合の対象の属性（type）を省略した拡張一致は Undefined と評価され、`dnAttributes` は指定しても無視され、`FALSE` を指定したものとして扱われます[[15]](#ch17-ref-15)。

拡張一致は、`属性名:照合規則のOID:=値` の形で書きます。おもな規則は次の3つです[[4]](#ch17-ref-4)。`1.2.840.113556.1.4.803` は、値に指定したビットが属性の値にすべて立っているときに一致し（ビット単位の AND）、`1.2.840.113556.1.4.804` は、どれか1つでも立っていれば一致します（ビット単位の OR）。値は10進の数値で書いてください。16進の数値や定数の名前は使えません。たとえば `(&(objectCategory=group)(groupType:1.2.840.113556.1.4.803:=2147483648))` は、`groupType` の0x80000000 のビットが立っているグループ、つまりセキュリティグループを探します。3つ目の `1.2.840.113556.1.4.1941` は、DN を値に持つ属性のリンクを、一致が見つかるまで順にたどる規則です。グループの OU をベース DN にした subtree の検索で `(member:1.2.840.113556.1.4.1941:=ユーザーのDN)` というフィルターを使うと、そのユーザーが入れ子を通して属するグループまで一致します。ただし、多数のリンクをたどる検索は DC の CPU を多く使うので[[4]](#ch17-ref-4)、ベース DN で範囲を絞ってください。

<a id="ch17-filter-evaluation-7972dbb" name="ch17-filter-evaluation-7972dbb"></a>

#### 2.4.3 存在の条件、NOT、三値論理

`(attribute=*)` は、その属性に値が1つでもあるかを調べる存在の条件であり、空の文字列を探す条件ではありません。多値属性に対する一致は、値のうちどれか1つが条件を満たせば成り立ちます。たとえば `(member=…)` は、グループのメンバーのうち1人がその DN であれば一致します。NOT の条件には注意が要ります。`(!(department=Sales))` は、部門が Sales 以外のオブジェクトだけでなく、`department` を持たないオブジェクトにも一致します。属性がなければ `(department=Sales)` は FALSE になり、その否定は TRUE になるからです。アカウントの状態や人事の属性を条件にするときは、値が設定されていないオブジェクトをどちらに含めたいかを先に決め、含めたくなければ `(department=*)` のような存在の条件を AND で加えてください。属性を持たないオブジェクトが NOT の条件に一致してしまう仕組みと、存在条件を加えた場合の違いを[図17-15](#figure-17-directory-search-17)で比べます。

<a id="figure-17-directory-search-17" name="figure-17-directory-search-17"></a>

![図17-15 属性のないオブジェクトは NOT の条件に一致する](../images/17-directory-search-17.png)

**図17-15**　属性のないオブジェクトは NOT の条件に一致する

[図17-15](#figure-17-directory-search-17)では、`department` 属性を持たないオブジェクトに対して `(!(department=Sales))` だけを評価すると、まず `(department=Sales)` が FALSE になり、その否定が TRUE となるため結果に含まれてしまいます。ここに存在条件 `(department=*)` を AND で加えると、属性がないオブジェクトでは存在条件が FALSE になるため全体も FALSE と評価され、意図どおり結果から除外されます。

AD は RFC に従って、フィルターの各条件を TRUE、FALSE、Undefined の3つの値で評価します[[15]](#ch17-ref-15)。Undefined になるのは、AD が実装していない照合規則を指定した場合のように、条件そのものを評価できないときです。属性に値がないだけなら、その属性の条件は FALSE になります。Undefined の否定は Undefined のままなので、評価できない条件に NOT を付けても、TRUE にはなりません。

AND は、すべての条件が TRUE のとき TRUE、1つでも FALSE があれば FALSE で、それ以外（FALSE はないが Undefined がある）は Undefined になります。OR は、1つでも TRUE があれば TRUE、すべて FALSE なら FALSE で、それ以外は Undefined になります。検索の結果に入るのは、フィルター全体が TRUE になったオブジェクトだけで、FALSE と Undefined はどちらも結果に入りません。そのため、Undefined になる条件を含むフィルターでは、条件を加えたり外したりしたときの結果の変わり方が、二値論理から予想するものと違うことがあります。

たとえば、独自の属性を持つクラスと持たないクラスが混ざった範囲で、その属性に NOT の条件を付けると、属性を持たないオブジェクトも結果に入ります。意図をはっきりさせるには、対象のクラス、属性が存在すること、業務上の条件を、`(&(objectCategory=…)(attr=*)(!(attr=値)))` のように別々の条件として AND でつなぎます。ただし、条件を増やせば必ずインデックスで絞り込みやすくなるわけではないので、性能は検索の統計（[画面17-17](#ch17-screen-verify-15-04)）で確かめてください。

<a id="ch17-filter-evaluation-34dbe88" name="ch17-filter-evaluation-34dbe88"></a>

#### 2.4.4 objectCategory と objectClass による型の絞り込み

`objectCategory` の値は DN の構文ですが、フィルターには `(objectCategory=contact)` のように、クラスの `lDAPDisplayName` を短く書けます。このとき AD は、その名前のクラスの `classSchema` オブジェクトの `defaultObjectCategory` の値（DN）に置き換えてから検索します。これは AD 固有の処理です[[16]](#ch17-ref-16)。そのため、`(objectCategory=contact)` は、`objectClass` が `contact` のオブジェクトだけに一致する条件にはなりません。

既定のスキーマでは、`contact` クラスの `defaultObjectCategory` は `person` のクラスの定義（`CN=Person,CN=Schema,…`）を指します。そのため、`(objectCategory=contact)` は `Person` の DN との一致の条件に置き換えられ、`objectCategory` が `Person` であるユーザーも一致します。連絡先だけを探したいなら、`objectClass=contact` のように、クラスで条件を書いてください。[2.2.1節](#ch17-ldap-information-model-58aed60)で、人のユーザーを探すのに `objectCategory=person` と `objectClass=user` を組み合わせたのは、分類（カテゴリ）とクラスという別の軸で絞り込むためです。内部的な置き換えの有無によって一致件数がどう変わるかを[図17-16](#figure-17-directory-search-18)で比較します。

<a id="figure-17-directory-search-18" name="figure-17-directory-search-18"></a>

![図17-16 (objectCategory=contact)の置き換え](../images/17-directory-search-18.png)

**図17-16**　(objectCategory=contact)の置き換え

[図17-16](#figure-17-directory-search-18)のように、`(objectCategory=contact)` は内部で `Person` の DN に対する一致条件へ置き換えられるため、連絡先1件だけでなくユーザー2件も一緒に一致します。これに対し、`(objectClass=contact)` では置き換えが起きず、連絡先1件だけが返ります。これらの件数は、[4.4.2節](#ch17-screen-verify-15-10-section)の[画面17-12](#ch17-screen-verify-15-10)の実測例と対応しています。

クラスに独自の属性を加えた場合も、その属性の存在の条件は、「そのクラスのオブジェクトである」という条件の代わりにはなりません。その属性が省略できるものなら、値を設定していないオブジェクトは一致せずに漏れます。同じ属性をほかのクラスでも使っていれば、ほかのクラスのオブジェクトも一致します。業務で扱う対象は、クラス、分類、属性の値をそれぞれ条件として書いて明示します。

実機で確かめる：[4.4.2 objectCategory と objectClass の差および groupType ビット検索を確認する](#ch17-screen-verify-15-10-section)

<a id="ch17-filter-evaluation-53c51ea" name="ch17-filter-evaluation-53c51ea"></a>

#### 2.4.5 ANR による複数の属性の検索

あいまいな名前解決（ANR）は、名前に関係する複数の属性をまとめて検索する仕組みです。クライアントが `(anr=値)` を送ると、サーバーはそれを、ANR の対象になっている各属性に対する前方一致の条件の OR に書き換えてから検索します。どの属性が対象になるかは属性の `searchFlags` の ANR のビットで決まるので、氏名だけを探す固定の検索ではありません。値に空白が含まれると、空白の前後を名と姓の組み合わせとしても試しますが、これは名と姓を空白で区切る名前の書き方を前提にした仕組みです。多言語の名前を扱う場合は、ANR に任せただけで期待どおりに一致するとは限らないので、実際のデータで一致の範囲を確かめてください。[[17]](#ch17-ref-17)

`aNR` という属性に値が保存されているわけではありません。DC は、フィルターの中の `aNR` の条件を、名前に関係する複数の属性の条件に書き換えてから、通常の検索を行います。書き換えの対象になる属性（ANR の属性セット）は、`searchFlags` に ANR のビット（fANR）を持つ属性で、スキーマを拡張すると変わることがあります。[[17]](#ch17-ref-17)

そのため、`(aNR=*)` は、名前を持つすべてのオブジェクトという意味にはなりません。この条件は `aNR` という属性そのものの存在を調べる条件として扱われ、その属性を持つオブジェクトはないので、常に FALSE になります（[画面17-14](#ch17-screen-verify-15-05)）。また、`(aNR=*abc*)` のように先頭の部分がない部分一致の条件は、通常の部分文字列の検索としては扱われず、Undefined と評価されます。先頭の部分がある `(aNR=abc*xyz)` のような条件は、先頭の部分だけを使った `(aNR=abc)` として扱われます[[17]](#ch17-ref-17)。

実機で確かめる：[4.4.3 ANR 検索の一致範囲とスキーマ上の ANR 属性セットを確認する](#ch17-screen-verify-15-05-section)

<a id="ch17-filter-evaluation-2f730f0" name="ch17-filter-evaluation-2f730f0"></a>

#### 2.4.6 ANR の前方一致、完全一致、空白の扱い

通常の `(aNR=値)` は、ANR の属性セットのそれぞれに対する前方一致（`値*`）の条件を OR でつないだ条件に書き換えられます。ただし、値の最初の空白でない文字が `=` なら、残りの文字列による完全一致の検索になります[[17]](#ch17-ref-17)。[画面17-14](#ch17-screen-verify-15-05)の `(anr==ao)` が何も返さなかったのはこのためです。利用者が入力した文字列をそのまま ANR に渡す UI では、先頭に `=` を入力されると検索の意味が変わるので、それを意図した機能として扱うか、入力から取り除くかを決めておいてください。

ANR の属性セットに `legacyExchangeDN` が含まれている場合、この属性だけは常に完全一致で比べます[[17]](#ch17-ref-17)。ANR はすべての属性を同じ方法で比べるわけではありません。また、メールシステムなどがスキーマを拡張して ANR の対象を変えることがあります。実際の属性セットは、スキーマで `searchFlags` に ANR のビットが立っている属性を調べて確かめてください。

値に空白が含まれる場合、DC は最初の空白の位置で値を2つに分けます。そして、値の全体を各属性の前方一致で調べる条件に、`givenName` と `sn` の前方一致を組み合わせた条件を OR で加えます。既定では、前半が名で後半が姓の組み合わせと、その逆の組み合わせの両方が加わります[[17]](#ch17-ref-17)。

たとえば `(anr=ao ki)` は、`ao ki` という文字列の全体が `displayName` などの先頭に一致するかを調べる条件に、`givenName` が `ao` で始まり `sn` が `ki` で始まる条件と、`givenName` が `ki` で始まり `sn` が `ao` で始まる条件を加えたものになります。[画面17-14](#ch17-screen-verify-15-05)で、語の順序を入れ替えた `(anr=ki ao)` でも Aoi が返ったのは、このためです。これは、最初の空白で2つに分けるだけの決まった書き換えであり、空白で何語にも分けてどの順序でも探せる自然言語の検索ではありません。`(anr=ao ki)` が DC 内部でどのように書き換えられるかを[図17-17](#figure-17-directory-search-19)に示します。

<a id="figure-17-directory-search-19" name="figure-17-directory-search-19"></a>

![図17-17 ANR が条件を書き換える仕組み](../images/17-directory-search-19.png)

**図17-17**　ANR が条件を書き換える仕組み

[図17-17](#figure-17-directory-search-19)が示すように、クライアントが `(anr=ao ki)` を送ると、DC は「`ao ki` 全体の先頭一致」「`givenName` が `ao` かつ `sn` が `ki`」「`givenName` が `ki` かつ `sn` が `ao`」の3つの条件へ展開し、OR で結合して評価します。値全体で照合される対象属性はスキーマの `searchFlags` にある ANR ビットで決まるため、スキーマを拡張して ANR 対象を増減させた環境では、照合される属性の構成も変わります。

どちらの組み合わせを加えるかは、フォレストの `dSHeuristics` の `fSupFirstLastANR` と `fSupLastFirstANR` で抑えることができます。一方を抑えても、値の全体を各属性の前方一致で調べる条件は残ります[[17]](#ch17-ref-17)。`fSupFirstLastANR` は `dSHeuristics` の1文字目、`fSupLastFirstANR` は2文字目で、`0`（既定）なら組み合わせを加え、`0` 以外（通常は `1`）にすると加えません。名・姓の組み合わせだけを抑えるなら先頭の2文字を `10`、姓・名の組み合わせだけなら `01` にしてください。ほかの文字は変えずに残してください。10文字以上の値では10文字目を `1`、20文字以上では20文字目を `2`、30文字以上では30文字目を `3` にしないと書き込みが拒否されます[[53]](#ch17-ref-53)。`dSHeuristics` はフォレスト全体に適用される設定なので、あるアプリケーションの表示の順序に合わないという理由で変えると、ほかの住所録などの検索結果も変わります。

<a id="ch17-filter-evaluation-42506ce" name="ch17-filter-evaluation-42506ce"></a>

#### 2.4.7 ANR の負荷と利用者の特定に向かない理由

ANR は前方一致で複数の属性を調べるので、1つの入力に対して、同じ表示名の人や、名前の先頭が同じ人が複数返ることがあります。サインインの処理で利用者を特定するのに ANR を使うと、どのアカウントを認証すべきかが一意に決まりません。利用者の特定には `sAMAccountName` や `userPrincipalName` のような一意であるべき属性の完全一致を使い、ANR はアドレス帳のように候補の一覧から選ばせる場面で使います。また、ANR の対象はスキーマに定義されるフォレスト全体の設定です。独自の属性を ANR に加えると、そのフォレストに対するすべてのアプリケーションの ANR 検索で、一致する範囲と検索の負荷が変わります。1つのアプリケーションの画面を便利にするだけの目的で変えると、ほかのアプリケーションにも影響が及びます。

ANR の属性セットに属性を加えると、すべての ANR 検索で、書き換えた後の OR の条件が1つ増えます。ANR のビットはインデックスのビットと一緒に設定したときに働くので[[46]](#ch17-ref-46)、ANR の対象にする属性にはインデックスのビットも立てることになり、その維持の費用もかかります。1つのアプリケーションのあいまい検索を便利にするためだけに ANR の属性セットを大きく広げると、フォレスト全体の検索の負荷と結果が変わることになります。

ANR は候補を探すのには向いていますが、認証の前に対象のアカウントを1つに決める用途では、複数の候補が返る場合を扱わなければなりません。同姓同名の人、表示名を変えた人、複数の `proxyAddresses` を持つ人、別のドメインの同名のユーザーが、1つの入力で同時に一致することがあります。これらを1人として扱うと、別人として認証したり、別人のデータを結び付けたりします。認証に使うキー、表示に使う名前、外部のデータベースの主キーは、別々の属性に分けて設計してください。

さらに詳しく：[3.2 インデックスと検索計画](#ch17-search-plans)

実機で確かめる：[4.4 フィルターと ANR の一致条件を確認する](#ch17-observe-filter-evaluation)

<a id="ch17-connection-bind" name="ch17-connection-bind"></a>

### 2.5 接続とバインド

クライアントは、検索要求を送る前に DC へ接続し、バインドで認証を済ませておく必要があります。接続の段階、バインド方式、接続に残る認証状態、ポートと通信保護の既定が検索の成否を左右します。署名、暗号化、チャネルバインディングの保護層は LDAP セキュリティの仕組みに基づきます（[第18章](18-ldap-security.md#ch18-protection-layers)）。

<a id="ch17-connection-bind-f1da1e3" name="ch17-connection-bind-f1da1e3"></a>

#### 2.5.1 接続から終了までの段階

接続の確立から終了までにクライアントと DC が交わす一連のやり取りを[図17-18](#figure-17-directory-search-01)に示します。

<a id="figure-17-directory-search-01" name="figure-17-directory-search-01"></a>

![図17-18 LDAP 検索の段階](../images/17-directory-search-01.png)

**図17-18**　LDAP 検索の段階

[図17-18](#figure-17-directory-search-01)の流れでは、LDAP 検索は接続・バインド・検索の実行・結果の返却と続きの取得・終了という順に進みます。バインドの時点で決まるのは「誰として要求を処理するか（セキュリティコンテキスト）」までであり、どの属性を読めるかまではまだ決まっていません。属性ごとの読み取りの許可は検索を実行する段階で候補オブジェクトごとに ACL と照合して判定されるため、バインドに成功しても結果の一部の属性が返らないことがあります。アプリケーションから見れば1回の呼び出しでも、DC の内部では候補の選択、アクセス制御、結果の組み立てが順に行われ、続きがあれば要求を送り直します。クライアントは、次の順に接続から終了までを処理します。

1. 接続する DC を決めます。サーバー名を指定するか、DC Locator（[第5章](05-dns-ad.md#ch05-dc-locator)）で候補の DC を探します。
2. TCP 接続を確立します。LDAP over TLS（LDAPS、TCP 636）では接続の直後に TLS を確立し、StartTLS では389番で接続してから拡張操作で TLS に切り替えます。
3. TLS を使う場合は、サーバー証明書を検証します。名前、有効期限、発行元の信頼のどれかが不適切なら、接続を続けずに失敗させます。続けると、なりすましたサーバーに資格情報を送るおそれがあります。
4. simple bind か SASL bind で認証します。SASL の GSS-SPNEGO（Negotiate）では、Kerberos と NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）のどちらを使うかが交渉で決まります。
5. 必要なら rootDSE を読み、サーバーが対応する制御や、保持する名前付けコンテキストを調べます。
6. SearchRequest を送り、SearchResultEntry（一致したオブジェクト）、SearchResultReference（参照）、最後の結果（SearchResultDone）を受け取ります。
7. ページングなどの制御を使う場合は、応答の制御に従って続きの要求を送ります。
8. 終わったら、結果のハンドルと接続を解放します。[[2]](#ch17-ref-2)[[3]](#ch17-ref-3)

<a id="ch17-connection-bind-fad7b92" name="ch17-connection-bind-fad7b92"></a>

#### 2.5.2 simple bind と SASL bind

simple bind は、DN などの名前とパスワードをそのまま送る方式です。TLS で保護していない接続で使うと、パスワードが平文で流れ、通信路を見られる場所では誰にでも読まれます。署名を必須にした DC は、TLS のない simple bind を拒否します（[3.5節](#ch17-connection-bind-94a8ecf)）。SASL の Kerberos（Generic Security Services Application Program Interface、GSSAPI）では、DC の LDAP サービスの[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）でチケットを取得します。そのため、SPN が正しく登録されていること、クライアントと DC の時刻の差が許容範囲内にあること、アカウントの鍵が一致していること、ドメインをまたぐなら[信頼関係](../GLOSSARY.md#term-ad-trust)があることが必要で、どれかが欠けると Kerberos では認証できません。また、SASL を使ったからといって、Kerberos で認証されたとも、通信が暗号化されたとも限りません。GSS-SPNEGO では Kerberos が使えないと NTLM が選ばれることがあり、署名や暗号化はクライアントが要求したときに使われます。実際に何が使われたかは、交渉された認証方式、署名と暗号化の設定、ポリシーによって拒否された記録から判断します。

<a id="ch17-connection-bind-81602b6" name="ch17-connection-bind-81602b6"></a>

#### 2.5.3 接続に残る認証状態

LDAP の接続には、最後に成功したバインドの認証状態が残り、その後の操作はすべてその主体として実行されます。そのため、接続プールで1本の接続を別のユーザーのバインドに使い回すと、ある利用者の要求が別の利用者の権限で実行されるおそれがあります。接続を共有する設計では、使う API がバインドの切り替えをどう扱うかと、サーバーがその機能に対応しているかを前提として明らかにしておいてください。並行バインド（concurrent binding）と呼ばれる fast bind の接続は、検索を匿名ユーザーとして扱うので、この用途には使えません（[2.5.4節](#ch17-connection-bind-83b592b)）[[14]](#ch17-ref-14)。

バインドは接続の認証状態を変える操作です。LDAP の仕様では、バインドの要求を受けると、その接続で進行中の操作は中止されます[[14]](#ch17-ref-14)。そのため、ある利用者の検索が進んでいる接続で別の利用者としてバインドすると、先の検索は中止されます。利用者ごとにバインドが必要なら、利用者ごとに接続を分けます。1本の接続を使い回した場合と利用者ごとに接続を分けた場合の違いを[図17-19](#figure-17-directory-search-45)で比較します。

<a id="figure-17-directory-search-45" name="figure-17-directory-search-45"></a>

![図17-19 接続を使い回すときのバインドの状態](../images/17-directory-search-45.png)

**図17-19**　接続を使い回すときのバインドの状態

[図17-19](#figure-17-directory-search-45)では、1本の接続を複数の利用者で使い回すと、利用者 A がバインドした後にそのまま送った要求は A の権限で実行されてしまい、さらに利用者 B が同じ接続でバインドすると進行中だった A の検索が中止されます。利用者ごとに接続を分けておけば、それぞれの検索はその接続でバインドした利用者の権限で独立して実行されます。

<a id="ch17-connection-bind-83b592b" name="ch17-connection-bind-83b592b"></a>

#### 2.5.4 高速バインド（fast bind）

高速バインド（fast bind）は、資格情報が正しいかを確かめることだけを目的にした接続のモードです[[14]](#ch17-ref-14)。通常のバインドでは、DC は認証に成功した主体の認可の情報を組み立てますが、fast bind のモードではこの処理を省くので、多くの資格情報を検証するときの負荷が小さいです。モードは専用の拡張操作（`LDAP_SERVER_FAST_BIND_OID`、`1.2.840.113556.1.4.1781`）で有効にします。DC が対応している拡張操作の OID は rootDSE の `supportedExtension` に並ぶので、fast bind を使えるかはこの OID の有無で確かめられます[[57]](#ch17-ref-57)。一度有効にした接続では無効に戻せず、すでにバインドに成功した接続では有効にできません。[[14]](#ch17-ref-14)

通常の LDAP では、新しいバインドの要求が来ると、その接続で進行中の操作は中止されます。fast bind のモードでは、別々の資格情報による複数の simple bind を、1つの接続で同時に進められます。ただし、バインドに成功しても認可の情報は作られず、接続は常に匿名ユーザーとして扱われます[[14]](#ch17-ref-14)。そのため、検証したユーザーの権限でそのまま属性を検索する、という通常のバインドの使い方はできません。同時に複数のバインドができるからといって、接続プールの1本の接続を利用者ごとの検索に共有してよいわけではありません（[2.5.3節](#ch17-connection-bind-81602b6)）。

fast bind のモードの接続は simple bind しか受け付けないので、パスワードはそのまま送られます。この接続は TLS で保護でき[[14]](#ch17-ref-14)、保護しなければパスワードが通信路で読まれます。fast bind は検証の負荷を減らすための仕組みであり、通信の暗号化やパスワードの保護の代わりにはなりません。アプリケーションでは、資格情報の検証だけに使う接続と、必要な権限で検索する接続を分けて設計してください。通常のバインドと fast bind の挙動の違いを[図17-20](#figure-17-directory-search-20)で比べます。

<a id="figure-17-directory-search-20" name="figure-17-directory-search-20"></a>

![図17-20 通常のバインドと高速バインド（Fast Bind）の違い](../images/17-directory-search-20.png)

**図17-20**　通常のバインドと高速バインド（Fast Bind）の違い

[図17-20](#figure-17-directory-search-20)で対比したとおり、通常のバインドではバインドした主体の認可情報が作られ、以後の操作はその主体の権限で実行されます。これに対して fast bind では認可情報を作らず接続を匿名として扱うため、資格情報の検証用途にしか使えません。また、新しいバインド要求を受けたときの挙動も対照的で、通常のバインドでは進行中の操作が中止されるのに対し、fast bind では複数の simple bind を並行して処理できます。

<a id="ch17-connection-bind-1d995e0" name="ch17-connection-bind-1d995e0"></a>

#### 2.5.5 ポート、TLS、証明書の検証

LDAP が使うポートと、その上で使える保護は次のとおりです。389番では、SASL の署名と暗号化、または StartTLS を利用できます。636番（LDAPS）は接続の最初から TLS で保護するポートです。GC への検索には3268番と、最初から TLS を使う3269番を使います。このほかに、DC の探索には DNS（53番）と UDP の389番が、Kerberos でバインドするにはチケットの取得に88番が要ります。ADWS（9389番）は LDAP とは別のポートなので、リモートサーバー管理ツール（RSAT）の管理ツールが ADWS 経由で成功しても、Java などの LDAP クライアントが使う TCP の389番や636番の経路で通信できることの確認にはなりません。途中のファイアウォールでどれか1つのポートが閉じていれば、その段階で失敗します。LDAP 検索とその前後で必要になるポートの用途を[図17-21](#figure-17-directory-search-21)に示します。

<a id="figure-17-directory-search-21" name="figure-17-directory-search-21"></a>

![図17-21 LDAP に関わるポートと用途](../images/17-directory-search-21.png)

**図17-21**　LDAP に関わるポートと用途

[図17-21](#figure-17-directory-search-21)のとおり、LDAP 検索そのものに使うポートは389番（署名・暗号化または StartTLS で保護）や3268番、最初から TLS を使う636番や3269番ですが、検索を成立させるには DC の探索に使う DNS や UDP 389番、Kerberos 認証の88番も欠かせません。また RSAT の管理ツールは ADWS（9389番）を使います。検索用のポートが開いていても、探索や認証に使うポートが閉じていればその手前の段階で失敗します。

TLS を使っていても、クライアントがサーバー証明書の検証を無効にしていると、接続した相手が正規の DC であるかを確かめられません。simple bind はパスワードをそのまま送り、その保護を TLS だけに頼っているので、検証をしないまま接続すると、なりすましたサーバーにパスワードを渡すおそれがあります。

TLS では、DC の証明書の主体名またはサブジェクト代替名（SAN）が接続に使った名前と一致すること、発行元が信頼されていること、有効期限内であること、サーバー認証の用途であることが確かめられます。接続を成功させるために証明書の検証を無効にすると、相手が正規の DC かを確かめる手段を失います。DNS の別名で DC に接続する場合は、証明書の名前がその別名を含むかと、Kerberos で使う LDAP の SPN がその名前で登録されているかの両方が問題になります（[第20章](20-service-publication-spn.md#ch20-dns-aliases)）。

さらに詳しく：[3.5 署名、暗号化、チャネルバインディングと Windows Server 2025 の既定](#ch17-connection-bind-94a8ecf)

実機で確かめる：[4.12 クライアント端末の LDAP 保護設定と署名のみの LDAP 検索通信を確認する](#ch17-observe-ldap-sign-only-pktmon)

<a id="ch17-referrals" name="ch17-referrals"></a>

### 2.6 リフェラルと名前付けコンテキスト

バインドが済んで検索要求が届くと、DC はまず、ベース DN が自分の保持する NC の中にあるかを調べます。保持していない NC が対象に含まれるとき、DC はそのデータを自分で取得せず、その NC を持つサーバーの所在をリフェラルとして返します。

<a id="ch17-referrals-e2b25df" name="ch17-referrals-e2b25df"></a>

#### 2.6.1 リフェラルが返る理由と2つの形

接続した DC が、検索の対象を含む NC のレプリカを持っていない場合、DC はその NC を持つサーバーの所在を参照（リフェラル）として返します。これは障害ではなく、分散したディレクトリで「その部分は別のサーバーにある」と知らせる通常の応答です。参照には2つの形があります。ベース DN そのものが DC の持たない NC にあるときは、検索全体の最終結果が結果コード referral（10）になり、オブジェクトは1件も返りません。ベース DN は DC が持つ NC にありますが、subtree の範囲の途中に別の NC（子ドメインなど）があるときは、その部分だけが SearchResultReference（継続参照）として結果の途中に返ります。クライアントが参照を追跡しない設定なら、前者では検索が参照のエラーで終わり、後者では接続した DC が持つ部分だけの結果で処理が終わります。[[2]](#ch17-ref-2)[[43]](#ch17-ref-43)

同じ DC からリフェラルが返る2つのパターンを[図17-22](#figure-17-directory-search-23)で比較します。

<a id="figure-17-directory-search-23" name="figure-17-directory-search-23"></a>

![図17-22 リフェラルが返る2つの形](../images/17-directory-search-23.png)

**図17-22**　リフェラルが返る2つの形

[図17-22](#figure-17-directory-search-23)では、リフェラルにはベース DN の位置によって2つの形があります。ベース DN そのものが DC の持たない NC にある場合は、オブジェクトは1件も返らず、検索全体の最終結果が `referral（10）` になります。一方、ベース DN は DC が持つ NC にあり、その配下に別の NC がぶら下がっている場合は、自 DC が持つ分のエントリーを返しつつ、該当部分についてだけ途中に `SearchResultReference` が挟まります。そのため、クライアントで参照を追跡しない設定にしていると、前者は参照エラーになり、後者は DC が持つ範囲だけの部分的な結果で終了します。

実機で確かめる：[4.5 検索のベース DN によるリフェラルの違いを確認する](#ch17-observe-referrals)

<a id="ch17-referrals-291fcbe" name="ch17-referrals-291fcbe"></a>

#### 2.6.2 下位の NC への継続参照

DN の上では、ドメイン NC の下に別の NC があることがあります。子ドメインの NC や `DC=DomainDnsZones` のようなアプリケーションパーティションのほか、フォレストルートドメインの下にある構成 NC（とスキーマ NC）や `DC=ForestDnsZones` がその例です[[45]](#ch17-ref-45)。subtree の検索がこの境界に達すると、DC は境界の向こうの NC の中までは検索せず、その NC を続けて検索するための参照（subordinate reference）を返します[[44]](#ch17-ref-44)。同じ NC の中で OU を深くたどる検索とは、ここが違います。下位の NC は独立した複製の単位であり、親の NC を持つ DC が下位の NC の内容も持つとは限らないからです。ドメインのルートをベース DN にした検索で継続参照が不要なら、`LDAP_SERVER_DOMAIN_SCOPE_OID` の制御を付けると、継続参照を返さないようにできます[[45]](#ch17-ref-45)。

たとえば、ルートドメインをベース DN にして子ドメインのオブジェクトも含めて検索したい場合、通常の LDAP では、クライアントが子ドメインへの継続参照を追跡し、子ドメインの DC に接続し直す必要があります。GC はこれと違い、ドメインをまたいだ候補を、1台のサーバーが持つ部分レプリカから返す仕組みです。参照を追跡すれば各ドメインの DC からすべての属性を読めますが、接続先が増えます。GC に接続すれば1台で済みますが、部分属性セット（PAS）に含まれる属性しか使えません（[2.7節](#ch17-gc-and-links)）。どちらを選ぶかで、得られる属性もかかる時間も違います。

<a id="ch17-referrals-62cd3df" name="ch17-referrals-62cd3df"></a>

#### 2.6.3 crossRef と参照を作るための知識

DC が参照を作るときの手がかりは、構成 NC の `CN=Partitions` の下にある `crossRef` オブジェクトです。`crossRef` は NC ごとに1つあり、NC の DN（`nCName`）と DNS 名（`dnsRoot`）を持ちます。DC は、自分が保持する NC、NC どうしの上下の関係、`crossRef` の情報を使って、どのサーバーに問い合わせればよいかを示す参照を作ります。`crossRef` が持つのは所在の情報だけで、その NC のオブジェクトを格納しているわけではありません。

フォレストの中の NC を表す内部の `crossRef` は、新しいドメインやアプリケーションパーティションを作るときにシステムが作って管理します。構成 NC はフォレストのすべての DC に複製されるので、どのドメインの DC も、ほかの NC の名前と所在を知ることができます。

ただし、構成 NC の複製が遅れていると、新しい NC の `crossRef` がまだ届いていない DC があります。その間は、ある DC は新しい NC への参照を返すのに、別の DC はその NC を知らずにエラーを返す、という状態が起きます。そのため、1台の DC でエラーになったことだけから、その NC がフォレストに存在しないと判断することはできません。

<a id="ch17-referrals-fae2459" name="ch17-referrals-fae2459"></a>

#### 2.6.4 外部の名前空間を指す crossRef

外部の `crossRef` は、AD の外にある LDAP の名前空間の所在を AD に教えるための仕組みです。この `crossRef` では、CN は管理用の表示名、`nCName` は参照する名前空間の DN、`dnsRoot` は接続先のサーバーの名前を表します。外部の `crossRef` は所在を示すだけで、外部のディレクトリのアカウントを AD のフォレストに複製するものではありません。

外部の `crossRef` を作ると、DC はその名前空間に向けた参照を返すようになります[[43]](#ch17-ref-43)。しかし、参照を受け取ったクライアントがその先へ安全に接続できるかどうかは別の問題です。参照先の名前解決、ポート、TLS、認証方式、資格情報を送ってよいかの判断、参照先でのアクセス制御、参照が循環したときの打ち切りは、どれもクライアントの側で扱う必要があります。ライブラリの設定によっては、元の接続と同じ資格情報で参照先に自動でバインドするので、信頼できない参照先に資格情報が渡るおそれがあります（[2.6.6節](#ch17-referrals-2f756da)）。

外部の LDAP の名前空間の名前が、`O=Application,C=JP` のように AD のドメインの名前とつながっていない（非連続の）場合、DC がその所在を返すのは、クライアントがその名前をベース DN として明示して検索したときです。一方、外部の名前空間を既存のドメインの DN の下につながる名前で置くと、親のドメインを subtree で検索したときにも、その名前空間への継続参照が返るようになります（[2.6.2節](#ch17-referrals-291fcbe)）。

外部の LDAP サーバーは、名前をつなげても AD DS のドメインの DC にはなりません。AD が行うのは参照先の場所を知らせることで、クライアントは参照先に接続し直し、そのサーバーの LDAP の実装、TLS、認証、ACL、スキーマを、AD とは別のものとして扱います。参照先のデータは参照先のサーバーにあり、AD のデータベースには保存も複製もされません。現在のアプリケーションで外部の参照を使うなら、参照を追跡する必要が本当にあるか、参照先を信頼できるか、どの条件で資格情報を送るか、検索の負荷がどのくらいかを、仕様として決めておいてください。

<a id="ch17-referrals-e4397b6" name="ch17-referrals-e4397b6"></a>

#### 2.6.5 上位の参照（superior reference）

ベース DN が、DC の持つどの NC にも、どの `crossRef` にも当てはまらない場合、DC は上位の参照（superior reference）を返します。参照先は、管理者が指定した上位のサーバーか、ベース DN が `DC=` の並びを含むならそこから組み立てた DNS 名です。たとえば `CN=a,CN=b,DC=c,DC=d,DC=e` をベース DN にした検索には、DNS 名 `c.d.e` の LDAP サーバーへの参照が返ります[[44]](#ch17-ref-44)。上位の参照の先は、フォレスト全体のオブジェクトを持つ上位の DC という意味ではなく、DC が知らない名前の問い合わせを次に送るアクセスポイント（access point）にすぎません。[[2]](#ch17-ref-2)[[44]](#ch17-ref-44)

管理者が上位のサーバーを指定する場所は、フォレストルートドメインの `crossRef` の `superiorDNSRoot` です。Windows Server 2025 のフォレストでは、構成 NC の `CN=Partitions` にある `crossRef` は、フォレストルートドメインのものを含め、いずれも `superiorDNSRoot` が空です。この状態で、フォレストルートドメインの DC の 389 にベース DN `DC=com` の subtree の検索を送ると、0件の応答に `ldap://com/DC=com` のリフェラルが付きます。`DC=example,DC=com` なら `ldap://example.com/DC=example,DC=com` です。既定では、上位の参照はベース DN の `DC=` の並びから組み立てた DNS 名を指します。

検索要求のベース DN を受け取った DC がどの応答を返すかの判断手順を[図17-23](#figure-17-directory-search-24)に示します。

<a id="figure-17-directory-search-24" name="figure-17-directory-search-24"></a>

![図17-23 ベース DN に応じて DC が返す応答](../images/17-directory-search-24.png)

**図17-23**　ベース DN に応じて DC が返す応答

[図17-23](#figure-17-directory-search-24)の流れでは、DC は検索要求のベース DN を受け取ると、まず自分が持つ NC の範囲内かを判定し、該当すればローカルのレプリカを検索します。自 DC が持たない NC であっても、フォレスト内の `crossRef` に登録された NC なら、その NC を持つサーバーへの `referral（10）` が返ります。どちらにも当てはまらないベース DN を受け取ったときだけ、DC はフォレスト外へ向けた上位の参照を返します。

外部へ向かう参照を追跡するアプリケーションでは、参照が循環したときの打ち切り、追跡する回数の上限、時間の上限、追跡を許す名前空間を決めておいてください。決めておかないと、参照を延々とたどったり、意図しないサーバーに接続したりします。また、いくつもの参照をたどった末に対象がないとわかった場合と、最初の DC でベース DN がないとわかった場合とでは、調べるべき場所が違います。前者は参照先のサーバーを、後者はベース DN の綴りや接続先の DC を調べることになります。

<a id="ch17-referrals-2f756da" name="ch17-referrals-2f756da"></a>

#### 2.6.6 参照を追跡するときの接続と認証

参照を追跡すると、クライアントは参照先のサーバーへ新しく接続し、改めてバインドします。元の DC との間で成立した TLS や Kerberos の認証はその接続の中だけで有効であるため、クライアントは、参照先との間でも証明書検証と SPN によるチケット取得を新たに成立させる必要があります。参照先で証明書検証やチケット取得に失敗すると、元の DC では成功した検索でも参照先の部分だけが失敗します（[2.10.6節](#ch17-application-design-99d9645)）。さらに参照先では参照先の ACL で判定されるため、元の接続と同じ属性が読めるとは限りません。クライアントが参照を追跡して結果を得るまでの手順は[図17-24](#figure-17-directory-search-25)のとおりです。

<a id="figure-17-directory-search-25" name="figure-17-directory-search-25"></a>

![図17-24 参照を追跡する手順](../images/17-directory-search-25.png)

**図17-24**　参照を追跡する手順

[図17-24](#figure-17-directory-search-25)のように、クライアントは最初の DC へ検索を送って参照を受け取ると、追跡先として示された別の DC へ改めて接続して認証を行い、同じ検索要求を送り直して結果を取得します。元の DC とのあいだで確立した TLS や認証の状態は引き継がれないため、参照先 DC との接続・認証が成り立たなければ、元の DC では成功した検索でも参照先の範囲だけ失敗してしまいます。

参照先に元の資格情報をそのまま送り直す設計は危険です。Windows の LDAP API は、参照を追跡するとき、参照先が別のドメインやフォレストであっても現在の資格情報でバインドしようとします[[43]](#ch17-ref-43)。ただし、元の検索が TLS なしの simple bind だった場合は、平文の資格情報を参照先へ送らないよう設計されているため、参照の追跡は `operational error` で失敗します[[45]](#ch17-ref-45)。参照先にどの接続を使うかは、`LDAP_OPT_REFERRAL_CALLBACK` で登録するコールバックで、アプリケーションが制御できます。ほかの OS やライブラリでは、参照先での資格情報の扱いが違うので、それぞれの API の資格情報のコールバック、TLS の検証、認証方式の扱いを確かめてください。

参照として LDAP の URL が返ってきたことは、その名前のサーバーや証明書が信頼できることを意味しません。構成 NC に不正な `crossRef` が書き込まれたり、外部の LDAP サーバーが偽の参照を返したりすれば、クライアントは攻撃者のサーバーに誘導されます。そのため、参照を追跡してよい接続先の範囲と、そこで資格情報をどう扱うかを、アプリケーションで決めておいてください。相手が正しい接続先かどうかは、Kerberos の SPN による相互認証や TLS の証明書の検証で確かめてください。

参照を自動で追跡するライブラリでは、元のサーバーの結果と参照先のサーバーの結果が、アプリケーションには1つの列挙として見えることがあります。参照先でだけ TLS、認証、ACL のどれかで失敗した場合、アプリケーションには結果が少ないことしかわからず、フィルターが誤っているように見えます。原因を切り分けられるように、ログには接続先ごとに、どの段階で失敗したかを残しておいてください（[2.10.6節](#ch17-application-design-99d9645)）。

<a id="ch17-observe-namingcontexts-crossref" name="ch17-observe-namingcontexts-crossref"></a>

#### 2.6.7 子ドメイン DC の namingContexts と構成 NC の全 crossRef の表示

子ドメイン DC の `rootDSE.namingContexts`（ローカルに持つ NC）と構成 NC の `CN=Partitions` 配下にある全 `crossRef` の `dnsRoot`（フォレスト全体の NC と参照先 DNS 名）は、次のコマンドで並べて表示できます（[2.2.7節](#ch17-ldap-information-model-734633b)）。

```powershell
$r = Get-ADRootDSE -Server 'eu-dc01.eu.ad.example.com'
'=== namingContexts ==='
$r.namingContexts
'=== crossRef dnsRoot ==='
(Get-ADObject -Server 'eu-dc01.eu.ad.example.com' `
    -SearchBase "CN=Partitions,$($r.configurationNamingContext)" `
    -LDAPFilter '(objectClass=crossRef)' -Properties dnsRoot).dnsRoot
```

<a id="ch17-screen-verify-15-30" name="ch17-screen-verify-15-30"></a>

![画面17-4 rootDSE の namingContexts と CN=Partitions 配下 crossRef の dnsRoot 一覧](../images/captures/VERIFY-17-30.png)

**画面17-4**　rootDSE の namingContexts と CN=Partitions 配下 crossRef の dnsRoot 一覧

[画面17-4](#ch17-screen-verify-15-30)の `=== namingContexts ===` では、子ドメイン DC が保持している5つの NC（構成 NC、スキーマ NC、`ForestDnsZones`、子ドメイン NC、子ドメインの `DomainDnsZones`）だけが並び、親ドメイン NC は含まれていません。これに対して下段 `=== crossRef dnsRoot ===` には、親ドメインおよび親ドメインの `DomainDnsZones` を含むフォレスト内全 7 パーティションの `dnsRoot` が揃っています。子ドメイン DC が自分の保持しない親ドメイン NC への検索を受けた際にリフェラルを生成できるのは、構成 NC で複製されたこの `crossRef` の知識を持っているためです。

さらに詳しく：[3.7 設定値・既定値・上限の一覧](#ch17-values)

実機で確かめる：[4.5 検索のベース DN によるリフェラルの違いを確認する](#ch17-observe-referrals)

<a id="ch17-gc-and-links" name="ch17-gc-and-links"></a>

### 2.7 GC の検索とリンク属性

リフェラルを追跡する代わりに、1台のサーバーでフォレスト全体から候補を探す手段が GC です。GC 検索では、[部分属性セット](15-global-catalog.md#ch15-replicas-and-pas)に含まれる属性の範囲と制約がフィルター結果にそのまま表れます。あわせて、`member` と `memberOf` のようなリンク属性の見え方も、接続したサーバーがどの NC のどの属性を持つかで決まります。

<a id="ch17-gc-and-links-a6ecf94" name="ch17-gc-and-links-a6ecf94"></a>

#### 2.7.1 GC が持つデータと GC のポートへの検索

GC は自分のドメインの完全レプリカも持っていますが（[第15章 2.2.1節](15-global-catalog.md#ch15-replicas-and-pas-1db01a4)）、GC のポート（3268・3269）への検索で使える属性と結果で返る属性は、部分属性セット（PAS）に限られます[[36]](#ch17-ref-36)。PAS にない属性をフィルター条件に使うと、その条件は FALSE と評価され、実際には値を持つオブジェクトも結果から漏れます[[36]](#ch17-ref-36)。対象ドメインの DC と GC の部分レプリカで保持する属性の違いは[図17-25](#figure-17-directory-search-26)のとおりです。

<a id="figure-17-directory-search-26" name="figure-17-directory-search-26"></a>

![図17-25 GC の部分レプリカ](../images/17-directory-search-26.png)

**図17-25**　GC の部分レプリカ

[図17-25](#figure-17-directory-search-26)からわかるとおり、同じオブジェクト `CN=Ren` であっても、GC の部分レプリカに複製されるのは部分属性セット（PAS）に含まれる属性だけです。業務向けの独自属性など PAS 外の属性は複製されないため、GC への検索ではその属性が返らないだけでなく、フィルター条件に指定しても常に FALSE と評価されます。

同じ GC サーバーに接続しても、通常の LDAP ポート（389）は自ドメインの完全な NC を対象にし、GC ポート（3268）はドメインをまたいだ部分レプリカを対象にします（[画面17-16b](#ch17-screen-verify-15-03-b)の検索が子ドメインへの参照で終わったのは389番への検索だったためです）。また、アプリケーションパーティション（`DomainDnsZones` や `ForestDnsZones` など）は GC へ複製されないため、GC ポートの検索対象になりません。AD LDS のデータも AD DS の GC とは独立しています。

<a id="ch17-gc-and-links-d5c5566" name="ch17-gc-and-links-d5c5566"></a>

#### 2.7.2 フィルターの属性が PAS にあるか

フィルターに PAS 外の属性を指定したときの挙動は[第15章 2.3.3節](15-global-catalog.md#ch15-gc-search-61a016c)のとおりであり、0件が返っても対象に値がないとは判断できません。どの属性が PAS に入るかはスキーマの `isMemberOfPartialAttributeSet` で決まり（`systemFlags` などの条件によっては入れられない属性もあります）[[22]](#ch17-ref-22)、属性を PAS へ追加するとフォレスト全体のすべての GC へ複製が広がります[[47]](#ch17-ref-47)。

<a id="ch17-gc-and-links-9939dee" name="ch17-gc-and-links-9939dee"></a>

#### 2.7.3 GC で候補を探し、対象のドメインの DC で詳細を読む方式

PAS にない属性が必要なときは、参照の自動追跡に任せず、GC で候補の DN を探してから対象ドメインの DC へ接続し直して詳細を読む二段階の方式を使います（[第15章 2.3.4節](15-global-catalog.md#ch15-gc-search-da8dc84)、[図17-26](#figure-17-directory-search-02)）。

<a id="figure-17-directory-search-02" name="figure-17-directory-search-02"></a>

![図17-26 GC とドメイン完全レプリカ](../images/17-directory-search-02.png)

**図17-26**　GC とドメイン完全レプリカ

[図17-26](#figure-17-directory-search-02)のように、詳細を読む接続は GC への接続とは別個に確立されるため、認証、TLS、ACL、複製の時点がそれぞれ異なり得ます。二段階それぞれの接続先と結果を記録してください。詳細の取得に失敗したときに「属性が空欄だった」とみなして処理を続けないでください。

<a id="ch17-gc-and-links-d954892" name="ch17-gc-and-links-d954892"></a>

#### 2.7.4 空のベース DN と Phantom Root

GC のポートでベース DN を空にして subtree で検索すると、GC が持つすべてのドメインの NC に加えて構成 NC とスキーマ NC（アプリケーションパーティションを除く）をまたいで検索できます[[36]](#ch17-ref-36)。これは、389番でベース DN を空にした base の検索で rootDSE を読むのとは、まったく別の操作です（[2.2.7節](#ch17-ldap-information-model-734633b)）。フォレスト全体を検索するときは、どの NC が対象になるかを、ポート、スコープ、ベース DN、検索のオプションの組み合わせで判断します。

`LDAP_SERVER_SEARCH_OPTIONS_OID` の制御で PHANTOM_ROOT のフラグを指定すると、DC は、ベース DN のオブジェクトを自分が持っていなくても、ベース DN の下にある、自分が持つすべての NC のレプリカを検索します。ベース DN を空にすれば、その DC が持つすべての NC が対象になります。ただし、AD DS の DC ではアプリケーションパーティションは対象から外れ、AD LDS ではアプリケーションパーティションも含まれます[[21]](#ch17-ref-21)。同じ空のベース DN でもポート・スコープ・制御の組み合わせで対象がどう変わるかを[図17-27](#figure-17-directory-search-27)で比較します。

<a id="figure-17-directory-search-27" name="figure-17-directory-search-27"></a>

![図17-27 空のベース DN の意味は組み合わせで変わる](../images/17-directory-search-27.png)

**図17-27**　空のベース DN の意味は組み合わせで変わる

[図17-27](#figure-17-directory-search-27)では、ベース DN を空にした検索の意味はポート・スコープ・制御の組み合わせで大きく変わります。389番ポートの base 指定は rootDSE を読む検索であり、GC ポートの subtree 指定は GC が持つ全ドメインの NC と構成 NC・スキーマ NC（PAS の属性、アプリケーションパーティションを除く）を対象にします。通常の389番ポートで one-level や subtree を指定してもフォレスト全体の検索にはなりません。PHANTOM_ROOT の制御を付ければその DC が持つすべての NC を対象にできますが、自 DC が持たない NC のデータをほかの DC から取得することはありません。

DC の中で NC の境界をまたぐことと、ネットワーク上のすべてのディレクトリを検索することは違います。同じ制御の DOMAIN_SCOPE のフラグ（`LDAP_SERVER_DOMAIN_SCOPE_OID` と同じ働き）は継続参照を返さないようにしますが[[21]](#ch17-ref-21)、参照を受け取らなくなるだけで、参照の先のデータまで取得できたことを意味しません（[2.6.2節](#ch17-referrals-291fcbe)）。

<a id="ch17-gc-and-links-c3bdbcb" name="ch17-gc-and-links-c3bdbcb"></a>

#### 2.7.5 GC の検索とリフェラル

GC でフォレストのドメインをまたいで検索すれば、通常の LDAP で必要だった子ドメインへの参照の追跡はいりません。ただし、GC は、属性が足りないときに、そのドメインの DC への参照を自動で返すわけではありません。GC にない属性は、結果に含まれません（[2.7.1節](#ch17-gc-and-links-a6ecf94)）。その属性が必要なら、アプリケーションが、GC で得た DN を使って対象のドメインの DC に別に接続する必要があります（[図17-26](#figure-17-directory-search-02)）。

一方、フォレストの外の名前空間については、GC でも、外部の `crossRef` や上位の参照（[2.6.5節](#ch17-referrals-e4397b6)）によって参照が返ることがあります。フォレストの中の部分属性の検索と、外部の LDAP への参照の追跡は別のものとして扱い、意図しない参照先に資格情報が送られないように、参照の追跡を制御します（[2.6.6節](#ch17-referrals-2f756da)）。

<a id="ch17-gc-and-links-508417d" name="ch17-gc-and-links-508417d"></a>

#### 2.7.6 forward リンクと back リンク

リンク値の属性には、`member` のような forward リンクと、`memberOf` のような back リンクがあります。back リンクは、forward リンクの値から DC が組み立てる逆向きのリンクであり、それ自体に値を書き込める独立した一覧ではありません。そのため、`memberOf` に現れるのは、グループの `member` にそのオブジェクトが直接入っている関係だけです。プライマリグループへの所属は `member` に記録されないので `memberOf` にも現れず、入れ子のグループを通した間接の所属も現れません。また、接続したサーバーがグループの `member` を持っていなければ、そのグループは `memberOf` に現れません（[2.7.7節](#ch17-gc-and-links-8951bab)）。グループの関係をすべて把握するには、これらを別に調べてください。

forward リンクと back リンクは、スキーマの属性定義の `linkID` で対になります。forward リンクの `linkID` は偶数で、対応する back リンクの `linkID` はそれに1を加えた奇数です[[22]](#ch17-ref-22)。`member` と `memberOf`、`manager` と `directReports` がその例で、forward リンクの側が相手を指す値を持ち、back リンクの側にはその逆向きの関係が見えます。

グループの `member`（forward リンク）に A の DN を入れると、A の `memberOf`（back リンク）にそのグループが現れる、という仕組みです。また、リンクの値は指す先のオブジェクトへの参照として保存されるので、指す先のオブジェクトを移動したり名前を変えたりしても、リンクは新しい DN を指し続けます。DN を普通の文字列の属性に保存した場合は、こうした追随は起きません。forward リンクと back リンクの関係と、memberOf に現れない関係を[図17-28](#figure-17-directory-search-40)にまとめます。

<a id="figure-17-directory-search-40" name="figure-17-directory-search-40"></a>

![図17-28 forward リンクと back リンクの関係](../images/17-directory-search-40.png)

**図17-28**　forward リンクと back リンクの関係

[図17-28](#figure-17-directory-search-40)が示すように、forward リンクと back リンクは `linkID` によって対になっており、グループ側の `member` に値を書き込むと、DC がそこからユーザー側の `memberOf` を逆向きに組み立てます。ただし、プライマリグループ、入れ子のグループ、そして接続先 DC が `member` を保持していない他ドメインのグループは `memberOf` には現れません。

<a id="ch17-gc-and-links-8951bab" name="ch17-gc-and-links-8951bab"></a>

#### 2.7.7 接続先によって変わる memberOf

back リンクの値は、接続した DC が持っている forward リンクから組み立てられます。そのため、`memberOf` に現れるのは、その DC が持っているグループの `member` に含まれる関係だけです。GC は、ほかのドメインのグループのメンバーを、自分のドメインのグループと同じようには持っていないので、GC で読んだ `memberOf` も、フォレストのすべてのグループへの所属を表しているとは限りません。

ドメインの DC は、自分のドメインのグローバルグループ、ドメインローカルグループ、ユニバーサルグループのメンバーをすべて持ちます。GC の、ほかのドメインの部分レプリカに `member` の値が複製されるのはユニバーサルグループだけで、グローバルグループとドメインローカルグループのメンバーは入りません（[第15章](15-global-catalog.md#ch15-replicas-and-pas)）。そのため、`memberOf` の結果は、接続した DC がユーザーと同じドメインの DC か、GC か、グループの種類が何か、によって変わります。

説明のために、架空のドメイン A、B、C があり、A のユーザーが、A のグローバルグループ、B のユニバーサルグループ、C のドメインローカルグループに属しているとします。GC でない A の DC に389番で接続してユーザーの `memberOf` を読むと、その DC が `member` を持つ A のグローバルグループだけが返り、他ドメインの B と C のグループは含まれません。A の DC が GC であれば、部分レプリカにある B のユニバーサルグループも合わせて返ります（[第15章 4.4.2節](15-global-catalog.md#ch15-screen-verify-14-11-section)）。一方、B のドメインにある GC に3268番で接続して読むと、GC に複製される B のユニバーサルグループは返るものの、GC へメンバーが複製されない C のドメインローカルグループと A のグローバルグループは結果から外れます。このように、同じユーザーの `memberOf` でも、接続した DC がどのグループの `member` を保持しているかによって見える範囲が大きく異なります。この例の結果を[図17-29](#figure-17-directory-search-28)にまとめます。

<a id="figure-17-directory-search-28" name="figure-17-directory-search-28"></a>

![図17-29 接続先で変わる memberOf](../images/17-directory-search-28.png)

**図17-29**　接続先で変わる memberOf

[図17-29](#figure-17-directory-search-28)のように、同じ A のユーザーの `memberOf` であっても、接続先が保持するレプリカによって見えるグループが変わります。GC でない A の DC へ389番で接続した場合は A のグローバルグループだけが現れ、B のドメインにある GC へ3268番で接続した場合はメンバーが GC へ複製される B のユニバーサルグループだけが現れます。C のドメインローカルグループの `member` は C の DC にしか存在しないため、A や B のどの DC・GC に問い合わせても3つの所属すべてを一度に得ることはできません。

そのため、1つの接続で読んだ `memberOf` を、ユーザーのすべての権限を表すものとして使うことはできません。業務の認可にどの範囲のグループを使うかを先に決めてください。その範囲のグループの完全なデータを持つ DC から読むか、`tokenGroups` のような構築属性や、認証のときの[アクセストークン](../GLOSSARY.md#term-access-token)を使う方法があります。LDAP で読む DN のリンクの一覧と、認証のときにトークンに入る有効なグループは、目的も中身も違います（[第37章](37-access-tokens.md#ch37-logon-token)）。

<a id="ch17-gc-and-links-7130523" name="ch17-gc-and-links-7130523"></a>

#### 2.7.8 プライマリグループ、入れ子、リンク値の複製

ユーザーのプライマリグループ（通常は `Domain Users`）への所属は、ユーザーの `primaryGroupID` 属性にグループの[相対識別子](../GLOSSARY.md#term-rid)（RID）として記録され、グループの `member` には入りません。そのため、`member` や `memberOf` を列挙しても、プライマリグループは現れません（[画面17-11](#ch17-screen-verify-15-02)）。入れ子のグループも、`memberOf` を1回読むだけでは直接の所属しかわかりません。アプリケーションは、直接の所属、入れ子をたどった所属、認証のトークンに入る所属のどれを求めるのかを、明示しておく必要があります（[2.10.3節](#ch17-application-design-896f3c6)）。

入れ子を自分で展開するなら、グループどうしの循環、同じグループの重複、グループがどのドメイン・NC にあるか、参照先から完全に取得できたか、深さと負荷の上限、読む権限を扱ってください。画面に表示するためのグループの一覧と、アクセス許可の計算に使う所属を、同じ簡単な検索で済ませると、本来持つ権限が足りなかったり、持つべきでない権限を与えたりすることになります。

リンク値の属性は、通常の多値属性と違い、値の1つ1つが複製のメタデータを持ちます（[リンク値複製](../GLOSSARY.md#term-linked-value-replication)。[第11章](11-replication-model.md#ch11-lvr)）。そのため、2つの DC で同じグループに別々のメンバーを同時に追加しても、どちらの追加も失われずに収束します。一方、range retrieval は値を分けて読むだけの仕組みで、複製の単位とは関係がありません。ページング、range retrieval、リンク値複製は、どれも大きなグループで話題になりますが、それぞれ検索の結果の分割、1つの属性の値の分割、複製の単位という、別の仕組みです。

削除されたり無効になったりしたリンクの値は、特別な制御（[4.7.1節](#ch17-screen-verify-15-06-a-section)の[画面17-20](#ch17-screen-verify-15-06-b)の `supportedControl` に並ぶ `SHOW_DEACTIVATED_LINK`）を付けて読むこともできますが、その結果は普段の `memberOf` とは違います。復元や監査のためにこうした値を読む場合は、値が有効なのか、削除済みなのか、無効化されたものなのかを区別し、通常の利用者の権限の判定に混ぜないようにしてください。

さらに詳しく：[3.4 ソート、VLV、ASQ、削除済みオブジェクトの検索](#ch17-search-controls)

実機で確かめる：[4.10 memberOf・tokenGroups・入れ子照合規則（1941）の違いを確認する](#ch17-observe-tokengroups-1941)

<a id="ch17-search-visibility" name="ch17-search-visibility"></a>

### 2.8 アクセス制御と見える範囲

インデックスで選ばれた候補は、そのまま結果になるわけではありません。DC は候補ごとに、検索する主体がそのオブジェクトを見られるか、要求された属性を読めるかを ACL で判定し、許されたものだけを返します。この判定は、各オブジェクトのセキュリティ記述子と ACL（[第38章](38-security-descriptors-acls.md#ch38-descriptor-fields)）およびアクセス許可の評価規則（[第39章](39-permissions.md#ch39-ad-permissions)）に基づきます。

<a id="ch17-search-visibility-11aa42a" name="ch17-search-visibility-11aa42a"></a>

#### 2.8.1 ACL の判定とオブジェクトが見える条件

検索の結果は、検索する主体に対する ACL の許可で絞られます。オブジェクトが一覧に現れるには親のコンテナーの内容を列挙する許可などが、属性の値が返るにはその属性を読む許可が、機密属性ではさらに追加の許可が必要で、それぞれ別に判定されます。そのため、バインドに成功して検索結果が0件になった場合でも、対象が実在しないとは限りません。ベース DN やスコープのずれ、読み取り権限の不足、GC の PAS 外属性の指定、リフェラルの未追跡といった条件でも0件になります（[2.10.5節](#ch17-application-design-ff92a67)）。インデックスで絞り込まれた候補が結果として返るまでに受ける ACL 判定の流れを[図17-30](#figure-17-directory-search-31)に示します。

<a id="figure-17-directory-search-31" name="figure-17-directory-search-31"></a>

![図17-30 候補が結果になるまでの ACL の判定](../images/17-directory-search-31.png)

**図17-30**　候補が結果になるまでの ACL の判定

[図17-30](#figure-17-directory-search-31)の流れでは、インデックスで選ばれた候補オブジェクトは、まず親コンテナーの列挙許可などでオブジェクト自体の可視性が判定され、次に属性の読み取り許可で返せる属性が決まり、機密属性についてはさらに追加の許可が求められます。いずれかの条件を満たさないと、オブジェクトが一覧に現れなかったり、特定の属性値だけが抜け落ちたりします。さらに Windows Server 2025 の DC では、暗号化されていない接続に対して機密属性の値が除外されます（[2.8.2節](#ch17-search-visibility-5317d18)）。

AD では、オブジェクトの名前が見え、その存在がわかることを「見える（visible）」といいます。既定では、親のコンテナーに内容の一覧（List Contents）の許可があれば、その子のオブジェクトはすべて見え、なければどの子も見えません。コンテナーの中身をまとめて隠せるのは、このためです。ただし、オブジェクトが見えても、属性が読めるとは限りません。名前しか見えず、ほかの属性はまったく読めないこともあります[[27]](#ch17-ref-27)。

コンテナーの子のうち一部だけを見せたい場合は、List Object モードを使います。このモードは、フォレストの `dSHeuristics` の3文字目を1にすると有効になり、既定では無効です。モードが有効なら、親に内容の一覧の許可がなくても、オブジェクトとその親の両方に List Object の許可があれば、そのオブジェクトは見えます[[27]](#ch17-ref-27)。モードが無効な環境で List Object の ACE を設定しても、この判定は行われないので、意図したようには見え方が変わりません。また、属性の値を読ませないことと、オブジェクトがあること自体を知らせないことは別の要件であり、別の仕組みで実現します。

<a id="ch17-search-visibility-5317d18" name="ch17-search-visibility-5317d18"></a>

#### 2.8.2 機密属性と秘密の属性

`searchFlags` に機密属性のビット（fCONFIDENTIAL）を持つ属性や、パスワードのような秘密の属性には、特別なアクセスの判定があります。機密属性を読むには、属性を読む許可（Read Property）に加えて制御アクセス（CONTROL_ACCESS）の許可が要るので、Read Property があるだけでは値は返りません[[22]](#ch17-ref-22)。そのため、属性が返らないときは、値が設定されていないのか、権限が足りないのか、接続の保護が足りないのか（次の段落）、構築属性として名前を明示して要求する必要があるのか（[2.2.2節](#ch17-ldap-information-model-95d48c4)）を、分けて考えてください。

Windows Server 2025 の DC は、機密属性を扱う操作に、暗号化された接続を求めます。暗号化されていない接続で機密属性を検索すると、DC はその値を結果から外し、イベント 3079 を記録します。機密属性を書き込む操作や、機密属性の値を持つオブジェクトを追加する操作は、`INSUFF_ACCESS_RIGHTS` のエラーになります（イベント 3080、3081）[[38]](#ch17-ref-38)。なお、移行期間の一時措置として `dSHeuristics` の31文字目（`DisableConfidentialAttributeEncryptionRequirements`、`1`・`2`・`4` のビット組み合わせ）でこの要件を無効化しているフォレストでは、3079〜3081 は抑止され、代わりに起動時にイベント 3076〜3078 が記録されます[[38]](#ch17-ref-38)。署名は改ざんを防ぐだけで内容を暗号化しないので、権限があり署名が成り立っていても、この条件は満たされません。TLS か SASL の暗号化（sealing）が必要です。Windows Server 2025 と Windows 11 24H2 以降の LDAP クライアントは、既定で接続を暗号化します[[10]](#ch17-ref-10)[[38]](#ch17-ref-38)。

<a id="ch17-search-visibility-2e52a24" name="ch17-search-visibility-2e52a24"></a>

#### 2.8.3 セキュリティ記述子の取得

`LDAP_SERVER_SD_FLAGS_OID` の制御は、`nTSecurityDescriptor` 属性を読み書きするときに、セキュリティ記述子のうち所有者（Owner）、グループ（Group）、[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）、[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）のどの部分を対象にするかを指定します。仕様では、所有者が1、グループが2、DACL が4、SACL が8のビットで表され、制御を付けない場合や値が0の場合の意味も決められています[[26]](#ch17-ref-26)。[4.13.2節](#ch17-diagnosis-a0398b7)の[画面17-33b](#ch17-screen-verify-15-07-b)のイベント 1644 にある `SDflags:0x7` は、`Get-ADUser` が所有者、グループ、DACL の3つを指定して要求したことを示しています。

これらのビットは、どの部分を読むかを指定するだけで、読む許可を与えるものではありません。SACL を読むには、監査とセキュリティのログを管理する特権（SeSecurityPrivilege）のような、DACL とは別の条件が要ります。DACL だけを調べたいのに SACL を含めてすべての部分を要求すると、その特権を持たない主体では属性が返らないことがあり、返るデータも多くなります。必要な部分だけを指定すれば、こうした問題を避けられます。

属性の値として返るセキュリティ記述子は Windows の自己相対形式のバイナリ構造であり、解析ライブラリでセキュリティ記述子定義言語（SDDL）などへ変換したうえで、ACE に含まれる SID やプロパティセット・属性の GUID（`schemaIDGUID` など）の意味と合わせて読みます（[第38章](38-security-descriptors-acls.md#ch38-descriptor-fields)）。また、ACE の SID を名前に変換できない場合でも、その主体が削除済みとは限らず、名前を解決する DC への到達不能や信頼先の別ドメイン主体であることも原因になります。

セキュリティ記述子を読めること、対象の属性を読めること、利用者が業務のサービスにアクセスできることは、それぞれ別の判定で決まります。AD のオブジェクトや属性に対する許可がわかっても、ファイルサーバーやアプリケーションがそれぞれ持つ許可は、ディレクトリの検索1回ではわかりません。

<a id="ch17-search-visibility-9844ae6" name="ch17-search-visibility-9844ae6"></a>

#### 2.8.4 サービスアカウントによる検索

検索をどの主体の権限で行うかによって、利用者に見せてよい範囲の決まり方が変わります。利用者自身の資格情報でバインドして検索すれば、AD の ACL がそのまま利用者ごとの見える範囲になります。一方、アプリケーションのサービスアカウントで検索すると、結果はサービスアカウントの権限で決まります。サービスアカウントが広い範囲を読めるなら、アプリケーションの側で利用者ごとの認可をしない限り、利用者は、AD に直接問い合わせても読めない属性を、アプリケーションを通して見られることになります。サービスアカウントでバインドしただけでは、利用者ごとの制限はかかりません。利用者自身の資格情報でバインドする場合と、サービスアカウントでバインドする場合で可視範囲の決まり方がどう変わるかを[図17-31](#figure-17-directory-search-41)で比べます。

<a id="figure-17-directory-search-41" name="figure-17-directory-search-41"></a>

![図17-31 利用者とサービスアカウントで変わる見える範囲](../images/17-directory-search-41.png)

**図17-31**　利用者とサービスアカウントで変わる見える範囲

[図17-31](#figure-17-directory-search-41)で対比したとおり、利用者自身の資格情報でバインドした場合とサービスアカウントでバインドした場合とでは、検索の手順自体は同じでも、DC が ACL を判定する対象主体が異なります。サービスアカウントで検索すると、その結果はサービスアカウントに許可された範囲になるため、本来の利用者より広いデータが含まれ得ます。したがって、その中から利用者ごとに表示してよい範囲を絞り込む責任はアプリケーション側が負います。

1つのサービスアカウントで広い範囲を検索する Web アプリケーションでは、どの利用者にどの属性やオブジェクトを表示するかを、アプリケーションの側で制限してください。AD がサービスアカウントに返した属性をそのまますべての利用者に表示すると、AD が利用者ごとに設定しているアクセス許可を迂回することになります。

rootDSE が匿名で読めるからといって（[2.2.8節](#ch17-ldap-information-model-413393f)）、サービスアカウントで読んだ情報を、匿名で公開してよい情報とみなすことはできません。サービスアカウントについては、資格情報の安全な保管と使用の監査、必要最小限の属性だけを取得すること、利用者ごとの業務上の認可、画面や出力に含まれる個人情報の保護を、それぞれ設計しておいてください。

<a id="ch17-observe-confidential-3079" name="ch17-observe-confidential-3079"></a>

#### 2.8.5 機密属性の一覧とイベント 3079の表示

スキーマ NC で機密属性ビット（`searchFlags` のビット `128`）が設定された属性の一覧は、次のコマンドで抽出できます（[3.2.4節](#ch17-search-plans-6706c5a)）。あわせて、**イベントビューアー（`eventvwr.msc`）** の `Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service）をイベント ID `3079` で絞り込むと、暗号化されていない接続で機密属性が除外された記録を表示できます。

```powershell
$sch = (Get-ADRootDSE -Server 'dc01').schemaNamingContext
$conf = Get-ADObject -Server 'dc01' -SearchBase $sch `
    -LDAPFilter '(&(objectClass=attributeSchema)(searchFlags:1.2.840.113556.1.4.803:=128))' `
    -Properties lDAPDisplayName, searchFlags |
    Sort-Object lDAPDisplayName
"Confidential attributes (searchFlags bit 128) count: $($conf.Count)"
$conf | Select-Object -First 12 lDAPDisplayName, searchFlags | Format-Table -AutoSize

$ev = Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 3079 } -MaxEvents 4 -ErrorAction SilentlyContinue
"Event 3079 count on dc01: $(@($ev).Count)"
```

<a id="ch17-screen-verify-15-21" name="ch17-screen-verify-15-21"></a>

![画面17-5 イベントビューアーで見た Directory Service ログ（機密属性ブロックのイベント 3079）](../images/captures/VERIFY-17-21.png)

**画面17-5**　イベントビューアーで見た Directory Service ログ（機密属性ブロックのイベント 3079）

[画面17-5](#ch17-screen-verify-15-21)は、DC の `Directory Service` ログに記録されたイベント `3079` のプロパティ画面です。記録されたイベントの主な内容と、暗号化の有無による動作の違いは次のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / ソース | `Directory Service` / `Microsoft-Windows-ActiveDirectory_DomainService` | AD DS のセキュリティ・LDAP 応答ログ |
| イベント ID | `3079` | 暗号化されていない LDAP 接続で要求された機密属性をブロック |
| レベル / タスク | `Warning` / `Security` | クライアントの接続保護不足を示す警告 |
| 主な内容 | `The directory blocked access to one or more confidential attributes on one or more LDAP search requests because one or more clients were using an unencrypted LDAP connection.` | 権限があっても平文／署名のみの接続では機密属性の値が返されない |

| 接続の暗号化状態 | 要求属性（`searchFlags` ビット `128`） | DC の応答とイベント `3079` |
| --- | --- | --- |
| 暗号化あり（ON：LDAPS / StartTLS / SASL Sealing） | 機密属性（例：`msFVE-RecoveryPassword`、`msKds-RootKeyData`） | 必要な権限があれば値が返り、イベント `3079` は出ない |
| 暗号化なし（OFF：平文または署名のみ） | 機密属性（ビット `128` あり） | 値が応答から除外され、`Directory Service` ログにイベント `3079` を記録する[[38]](#ch17-ref-38) |

Windows Server 2025 の既定スキーマでビット `128`（`fCONFIDENTIAL`）を持つ属性は `28` 件あります。値が `128` だけの属性（`msDS-IssuerCertificates` など）のほか、複数のビットを組み合わせた値の属性も並びます。たとえば、BitLocker 回復情報の `msFVE-RecoveryPassword` は `664`（`512` RODC 除外＋`128` 機密＋`16` コピー＋`8` 削除時保持）、キー配布サービス（KDS）ルートキー関連の `msKds-RootKeyData` は `640`（`512`＋`128`）です。そのため等価一致ではなくビット単位 AND（`803`）で抽出します。なお、イベント `3079` が0件のときは、すべての検索が暗号化されている場合だけでなく、`dSHeuristics` の31文字目で暗号化要件が一時的に無効化されて起動時イベント `3076`〜`3078` へ切り替わっていないかも合わせて確かめます（[2.8.2節](#ch17-search-visibility-5317d18)）[[38]](#ch17-ref-38)。

さらに詳しく：[3.5 署名、暗号化、チャネルバインディングと Windows Server 2025 の既定](#ch17-connection-bind-94a8ecf)

実機で確かめる：[4.11 SecurityDescriptorFlagControl と ListContents 拒否 ACE による見え方の差を確認する](#ch17-observe-deny-lc-hidden)

<a id="ch17-paging-and-range" name="ch17-paging-and-range"></a>

### 2.9 ページングと range retrieval

DC が1回の検索で返せるオブジェクトの数と、1つの属性で返せる値の数には上限があります（[3.3節](#ch17-query-limits)）。そのため、多くのオブジェクトや多くの値を取得するには、結果を分けて受け取る仕組みが必要になります。オブジェクトの一覧を分けるのがページング、1つの属性が持つ多数の値を分けるのが range retrieval です。両者は分ける対象が違うので、片方でもう一方の代わりはできません。

<a id="ch17-paging-and-range-f0dbeaf" name="ch17-paging-and-range-f0dbeaf"></a>

#### 2.9.1 ページングの制御と cookie

ページング（simple paged results）では、クライアントとサーバーが検索の制御でページサイズと cookie をやり取りします。最初の要求は空の cookie で送り、サーバーは1ページ分の結果と、続きを指す cookie を返します。クライアントがその cookie を付けて同じ検索を送ると次のページが返り、cookie が空で返ってきたら終わりです。cookie はサーバーが検索の途中の状態を指すために発行する値で、中身の形式は決められていません。クライアントが中身を解析したり、自分で作ったり、別の検索に流用したりしても、正しく続きを取得することはできません。[[6]](#ch17-ref-6)

cookie を受け渡しながら全件を取得していくページングのやり取りは[図17-32](#figure-17-directory-search-33)のとおりです。

<a id="figure-17-directory-search-33" name="figure-17-directory-search-33"></a>

![図17-32 ページングのやり取り](../images/17-directory-search-33.png)

**図17-32**　ページングのやり取り

[図17-32](#figure-17-directory-search-33)のとおり、クライアントはまずページサイズと空の cookie を指定して最初の検索要求を送り、DC から1ページ分の結果と続きの位置を示す cookie を受け取ります。その後は受け取った cookie を付けて同じ検索要求を繰り返し、最後のページで DC から空の cookie が返った時点で終了と判断します。最終ページかどうかを判定する基準は返された件数ではなく、cookie が空になったかどうかです。

ページングの制御（`LDAP_PAGED_RESULT_OID_STRING`）の値は、ページの大きさ（size）と cookie の組です。最初の要求は空の cookie で送り、続きはサーバーが返した cookie で要求します。DC が1回の検索で返すオブジェクトの数は `MaxPageSize` までに制限されるので、それより多い結果は、この制御で複数の検索に分けて受け取ります。最後のページでは空の cookie が返り、終わりがわかります[[24]](#ch17-ref-24)。なお、ドメインのルートをベース DN にしたページングの検索で子ドメインなどへの継続参照が返る場合、参照が正しく追跡されない問題が、Windows 8 世代の資料に記載されています。同じ DC にある構成 NC などへの参照を同じ LDAP セッションで追跡すると、元の検索で受け取った cookie がクライアントの LDAP ランタイムの中で消されます。アプリケーションには空の cookie が渡るので、最初のページで検索が終わったように見えます[[45]](#ch17-ref-45)。ベース DN を OU にする、GC を検索する、DOMAIN_SCOPE の制御で継続参照を返さないようにする、といった回避の方法があります[[45]](#ch17-ref-45)。

ページサイズは、1回に返して処理する件数の単位であり、全体の件数やページの番号を表すものではありません。応答の制御には全体の件数の見積もりを入れる欄もありますが、見積もりにすぎず、ページを取得している間にも結果の集合は変わりうるので（[2.9.2節](#ch17-paging-and-range-91efede)）、正確な件数として記録に使うことはできません。

<a id="ch17-paging-and-range-91efede" name="ch17-paging-and-range-91efede"></a>

#### 2.9.2 ページングが変えないもの

ページングが決めるのは、結果を何件ずつ受け取るかであり、サーバーが調べる候補の範囲は変わりません。広すぎる条件の検索は、ページに分けても、サーバーが全体として調べる件数は同じです。AD LDS（旧 ADAM）向けのサポート技術情報では、ページング検索の処理中にサーバーが1つのインデックスしか使わない実装上の制約により、複雑なフィルターがページングなしの検索より遅くなる事例が報告されています[[5]](#ch17-ref-5)。現行の AD DS や AD LDS でどのインデックスが使われたかは推測せず、イベント 1644（[4.13.2節](#ch17-diagnosis-a0398b7)）や検索統計で確かめてください。また、サーバーは要求したページサイズと違う件数を返すことがあり、途中で接続が切れることもあるので、アプリケーションは件数ではなく cookie で終わりを判断します。途中で失敗して最初から取り直すと、同じオブジェクトを二重に受け取ることがあるので、`objectGUID` のような変わらない識別子で重複を取り除いてください。

ページを取得する合間にも、ディレクトリではオブジェクトの追加、削除、移動、属性の変更が起こります。ページングは、データベースのトランザクションのように検索を始めた時点の状態を固定するものではないので、最初のページと最後のページでは、別の時点のデータを見ることになります。アカウントの棚卸しのように厳密な整合が必要なら、どの DC からいつ取得したかを記録し、取り直しの方法や変更の追跡（[2.10.4節](#ch17-application-design-0832ea5)）とあわせて設計してください。また、cookie は発行した DC の中の状態を指すので、途中で別の DC に切り替えて同じ cookie を送っても、続きが得られるとは限りません（[2.9.3節](#ch17-paging-and-range-0ff50e2)）。

<a id="ch17-paging-and-range-0ff50e2" name="ch17-paging-and-range-0ff50e2"></a>

#### 2.9.3 同じ検索の継続と DC の切り替え

cookie は、フィルター、ベース DN、スコープ、要求する属性が同じ検索の続きを指します。利用者が条件を変えてフィルターを差し替えた後に、古い cookie で続きを要求しても、新しい条件の検索の続きにはなりません。UI で検索の条件が変わったら、空の cookie から新しい検索として始めます。

cookie は発行した DC の中の検索の状態を指すので、途中で別の DC に切り替えた場合、元の DC の cookie を新しい DC に送っても、同じ結果の続きが得られるとは限りません。切り替えたら最初から取り直し、`objectGUID` で重複を取り除き、どこまで完全に取得できたかを記録してください。途中までしか取得できなかった一覧を、同期先での削除の根拠に使ってはなりません（[2.10.4節](#ch17-application-design-0832ea5)）。

<a id="ch17-paging-and-range-2d71531" name="ch17-paging-and-range-2d71531"></a>

#### 2.9.4 ページングの終了とリソースの解放

利用者が検索を途中で取り消した場合、アプリケーションが列挙をやめるだけでなく、API が保持している検索の状態とハンドルも解放する必要があります。ページングの検索を途中でやめるときは、ページサイズを0にした要求に最後の cookie を付けて送ると、サーバーに検索の終了を知らせられます（ページングを定めた RFC 2696 の規定[[24]](#ch17-ref-24)）。終わっていないページングの検索が1つの長い接続に多数残ると、DC がそれらのために保持する cookie プールのデータが増えます。DC 全体の cookie プールのサイズが上限（`MaxResultSetSize`、既定 `262,144` バイト）を超えると、保持数が `MinResultSets` 未満になるかサイズ上限を下回るまで、古い cookie から順に破棄します。`MinResultSets` の仕様上の既定値は `3` で、cookie 管理の資料では `4` と書かれています。既定の Default Query Policy の `lDAPAdminLimits` には `MinResultSets` の項目が含まれません（[4.7.2節](#ch17-screen-verify-15-08-section)）。また、1接続で保持する数が上限（`MaxResultSetsPerConn`、既定 `10`）を超えたときも、保持している結果セットが破棄されます[[12]](#ch17-ref-12)[[52]](#ch17-ref-52)。すでに破棄された cookie を付けて次のページを要求すると、DC は `00000057: LdapErr: DSID-..., comment: Error processing control`（パラメータ誤り）を返し、クライアントは最初のページ（空の cookie）から検索をやり直す必要があります[[52]](#ch17-ref-52)。

再試行の多いアプリケーションで、元の要求が終わったかを確かめないまま新しい全件の検索を並列に始めると、DC で同じ検索が重なって実行されます。タイムアウトを短くすれば待つ時間は短くなりますが、DC の側では前の検索が続いているので（[3.3.5節](#ch17-query-limits-99721b2)）、再試行が重なってかえって負荷が増えます。どの要求がどの接続でどの結果コードで終わったかを追えるように記録しておくと、こうした重複に気付けます。

<a id="ch17-paging-and-range-b6664af" name="ch17-paging-and-range-b6664af"></a>

#### 2.9.5 範囲取得（range retrieval）

ページングは、検索に一致したオブジェクトの一覧を分けて受け取る仕組みです。これに対し、範囲取得（range retrieval）は、1つのオブジェクトが持つ多値属性の値を分けて受け取る仕組みです。この違いは、大きなグループのメンバーを読むときに表れます。グループは1つのオブジェクトなので、ページサイズをいくら小さくしても、`member` の値は1件の結果の中にまとめて入ります。サーバーは1回に返す値の数を `MaxValRange`（[画面17-21](#ch17-screen-verify-15-08)では1500）までに制限するので、それより多いメンバーは、range retrieval で続きを要求しなければ受け取れません（[画面17-22](#ch17-screen-verify-15-09)）。[[7]](#ch17-ref-7)[[11]](#ch17-ref-11)

range retrieval では、要求する属性名に `member;range=0-*` のように範囲を付けます。サーバーは、実際に返した範囲を属性名に付けて `member;range=0-1499` のように返すので、クライアントはその終端の次から続きの範囲を要求します。最後の範囲では終端が `*` になり、`member;range=1500-*` のような名前で返ります。1回に返る値の数はサーバーの設定で変わるので、1,500件ずつのような固定の数をアプリケーションに埋め込まず、返された属性名の終端に従って続けます。また、値の並びは格納の都合で決まるもので、業務上の順位や固定の位置を表すものではありません。

ページングと range retrieval がそれぞれ何を分割しているのかを[図17-33](#figure-17-directory-search-04)で比較します。

<a id="figure-17-directory-search-04" name="figure-17-directory-search-04"></a>

![図17-33 ページングと範囲取得（range retrieval）が分けるもの](../images/17-directory-search-04.png)

**図17-33**　ページングと範囲取得（range retrieval）が分けるもの

[図17-33](#figure-17-directory-search-04)では、ページングと range retrieval は分割の対象も続きの示し方もまったく異なります。ページングは検索に一致した多数のオブジェクトをページ単位の応答へ分け、cookie を手がかりに次のページを取得します。これに対し、range retrieval は1件のグループオブジェクトが持つ大量の `member` 属性値を複数回に分けて取得し、返された属性名に付いた範囲の終端を手がかりに続きを要求します（[画面17-22](#ch17-screen-verify-15-09)の例では、1回目に `member;range=0-1499` で1,500個、2回目に `member;range=1500-*` で残りの100個が返ります）。分割対象が異なるため、ページサイズを小さくしても多値属性は分割されず、範囲を指定してもオブジェクト一覧は分割されません。1回の応答に入る件数は、DC の上限（`MaxPageSize`、`MaxValRange`）と実際の応答によって決まります（[3.3.3節](#ch17-query-limits-d43e7be)）。範囲を付けずに要求すると、空の `member` が返ります（[2.9.6節](#ch17-paging-and-range-54acf63)）。取得の途中で一覧や値が変わることもあります（[2.9.2節](#ch17-paging-and-range-91efede)、[2.9.7節](#ch17-paging-and-range-224c84c)）。

range の下限と上限は0から数える番号であり、サーバーは要求より少ない値を返す場合があります[[13]](#ch17-ref-13)。たとえば `member;range=99-499` は、100番目から500番目までの値を要求する表現です。サーバーが返した属性名に付く範囲が、実際に取得できた範囲であり、要求した範囲と同じとは限りません。返った名前の終端が `*` なら、最後の値まで返ったことを示します。

`range=low-high` の形で範囲を要求しても、high まで返るとは限りません。サーバーの `MaxValRange` によって少なくなることがあるので、次の low は、返った属性名の終端に1を加えた値にしてください[[13]](#ch17-ref-13)。

<a id="ch17-paging-and-range-54acf63" name="ch17-paging-and-range-54acf63"></a>

#### 2.9.6 範囲を付けない要求への応答

範囲を指定せずに `member` を要求し、値が `MaxValRange` より多い場合、応答には、値のない `member` と、最初の範囲の値を持つ `member;range=0-1499` のような名前が並びます[[13]](#ch17-ref-13)。アプリケーションが `member` という名前だけを読むと、値が0件なので、メンバーのいないグループだと誤解します。応答に含まれる属性名（AttributeDescription）をすべて調べ、range 付きの名前があれば続きを要求する処理が必要になります。範囲を指定せずに要求したときの応答と、続きを取得する手順を[図17-34](#figure-17-directory-search-34)に示します。

<a id="figure-17-directory-search-34" name="figure-17-directory-search-34"></a>

![図17-34 range 付きの応答の読み方](../images/17-directory-search-34.png)

**図17-34**　range 付きの応答の読み方

[図17-34](#figure-17-directory-search-34)では、1,600個の値を持つグループ（[4.8.1節](#ch17-screen-verify-15-09-section)の[画面17-22](#ch17-screen-verify-15-09)と同じ例）に対して範囲を付けずに `member` を要求すると、DC は `member` 自体を空のまま返し、最初の1,500個を `member;range=0-1499` に入れて返します。クライアントは返された範囲の終端の次から `member;range=1500-*` として続きを要求し、終端が `*` になった応答を受け取った時点で最後の値まで取得し終えたと判断します。

実機で確かめる：[4.8.1 member が空に見える range 付き応答の確認](#ch17-screen-verify-15-09-section)

<a id="ch17-paging-and-range-224c84c" name="ch17-paging-and-range-224c84c"></a>

#### 2.9.7 値の順序と一貫性

値の順序について、仕様は、同じ LDAP の接続で、途中で属性が変更されない限り、何回かに分けた range の要求の間で値の順序が一貫することだけを定めていて、順序そのものは規定されていません[[13]](#ch17-ref-13)。別の接続で続きを取得したり、途中でメンバーが追加・削除されたりすると、同じ順序で返る保証がなくなるので、範囲の境目で値が重複したり抜けたりするおそれがあります。[2.9.5節](#ch17-paging-and-range-b6664af)で値の並びを業務上の順位として扱わないと述べたのは、この順序が取得のための並びにすぎないからです。

その順序に業務上の意味はありません。取得している途中でメンバーが追加されたり削除されたりすると、すべての値をある一時点の集合として取得できたとは言えなくなります。

大きなグループの監査で、ある時点のメンバーを厳密に知る必要があるなら、取得を始めた時刻と終えた時刻、接続した DC、その間にグループが変更されていないかを記録し、重複した DN を取り除いたうえで、必要なら取り直して件数を確かめてください。range を続けて読んだだけの結果は、データベースのトランザクションのように一時点で固定された集合ではありません。

<a id="ch17-paging-and-range-95ca964" name="ch17-paging-and-range-95ca964"></a>

#### 2.9.8 返す値を条件で選ぶ selection filter

返す属性の値を条件で絞り込む仕組みとして、selection filter もあります。要求する属性名に `filtered=` のオプションを付けて指定します。通常の検索のフィルターが返すオブジェクトを選ぶのに対し、selection filter は、選ばれたオブジェクトの属性のうち、どの値を返すかを選びます。DC の機能レベルが Windows Server 2012 R2（DS_BEHAVIOR_WIN2012R2）以上のときに使えます[[25]](#ch17-ref-25)。

`filtered=` のオプションの値は、`filtered=B:文字数:16進の値` の形で、BER で符号化したフィルターのバイト列を16進で書いたものです[[25]](#ch17-ref-25)。`(member=...)` のようなフィルターの文字列をそのまま属性名につなげても、selection filter にはなりません。range retrieval が値を数で分けて受け取る仕組みなのに対し、selection filter は条件に合う値だけを選ぶ仕組みで、目的が違います。使うには、DC の機能レベルの条件を満たし、クライアントの API がこの形の属性名を渡せる必要があります。

さらに詳しく：[3.3 LDAP ポリシーと検索の上限](#ch17-query-limits)

実機で確かめる：[4.8 大きなグループの属性値の取得範囲を確認する](#ch17-observe-paging-and-range)、[4.8.2 System.DirectoryServices.Protocols でページング cookie・MaxPageSize・SizeLimit・range 取得を確認する](#ch17-observe-paging-range)

<a id="ch17-application-design" name="ch17-application-design"></a>

### 2.10 検索を使うアプリケーションの設計

アプリケーションが検索を組み立てるときの判断には、ここまでの仕組みが直接関わります。人物の特定、一覧の取得、グループのメンバーの取得、差分同期という典型的な用途では、使う仕組みと、結果が完全かどうかを確かめる方法が、用途ごとに違います。

<a id="ch17-application-design-c470126" name="ch17-application-design-c470126"></a>

#### 2.10.1 人物1人の特定

人物を1人だけ取得する検索では、ベース DN を人物の OU、スコープを subtree、フィルターを人のユーザーの分類（[2.2.1節](#ch17-ldap-information-model-58aed60)）と一意のサインイン名の組み合わせ、要求する属性を識別と表示に必要な最小限にします。別の OU に同じ名前の人がいても1人に決まるのは、表示名ではなく一意のキーで探しているからです。

結果は、0件、1件、複数件で扱いを分けてください。複数件が返ったら、アプリケーションは最初の1件を選ばず、キーが一意であるという前提が成り立っていないものとして扱ってください。0件なら、本当に存在しないのか、権限、ベース DN、GC の属性、最終結果や接続の失敗のどれが原因かを分けて考えてください（[2.10.5節](#ch17-application-design-ff92a67)）。

<a id="ch17-application-design-3bc953f" name="ch17-application-design-3bc953f"></a>

#### 2.10.2 人物の一覧

社員の一覧のような人物の一覧を作るときは、まず、どの範囲を検索するか、何を「人物」とみなすか、どの属性が必要か、どの主体の権限で検索するか、どのくらいの頻度で更新するかを決めてください。これらによって、ベース DN、フィルター、要求する属性、バインドするアカウント、キャッシュの持ち方が決まるからです。人物の定義では、`objectClass=user` だけだと `user` を継承するコンピューターも一致するので、`objectCategory=person` と組み合わせます（[2.2.1節](#ch17-ldap-information-model-58aed60)）。また、名前で候補を探す機能と、サインインのために一意のキーで1件を特定する機能は、求める一致の性質が違うので（[2.4.7節](#ch17-filter-evaluation-42506ce)）、別の機能として作ります。

ページングで数千人の一覧を取得する検索では、最後に空の cookie が返ったこと、各ページの最終結果が成功していること、要求する属性と続きの検索の条件が最初と同じであることを確かめてください。各ページの件数は、最後まで取得できたかの判断には使えません（[2.9.2節](#ch17-paging-and-range-91efede)）。途中で失敗したら、その時点までの一覧を全件として同期先に保存してはなりません（[2.9節](#ch17-paging-and-range)）。

取得の途中でオブジェクトの追加、削除、移動が起きた場合に、どう取り直し、どう重複を取り除くかも決めておいてください。オブジェクトを指すキーには GUID を使い、DN は表示や詳細の取得のための現在の位置としてだけ使ってください。削除の検出は、通常の一覧の差分だけでは安全に行えないことがあります（[2.10.4節](#ch17-application-design-0832ea5)）。

ある人物の属性が返らない原因は、値の未設定、読み取り権限の不足、GC の PAS 対象外、要求する属性の一覧への指定漏れの4つに分かれます。これらを一律に空文字列として保存すると後から原因を切り分けられなくなり、権限不足を「データが存在しない」と誤認します。同様に、アクセス拒否や途中打ち切りで得た空の一覧をそのまま保存すると、後続の処理は対象者が全員いなくなったものとして動いてしまいます。

<a id="ch17-application-design-896f3c6" name="ch17-application-design-896f3c6"></a>

#### 2.10.3 大きなグループと関連する集合

多くのグループとそれぞれのメンバーを取得する場合は、グループの一覧のページングと、各グループの `member` の range retrieval を組み合わせることになります。外側のループは複数のグループをページ単位で取得し、内側のループは1つのグループが持つ多数のメンバー値を範囲ごとに読み取ります。内側のループに時間がかかっている間も、外側のページングの状態はサーバーに保持されたままになり、接続が切れれば続きを取得できなくなります（[2.9.3節](#ch17-paging-and-range-0ff50e2)）。そのため、1つのグループの値を最後まで読んでから外側の次のページに進むか、先に外側でグループの DN を集めてから各グループの値を読むかを決め、同時に実行する数も制限します。

range retrieval で得られる `member` の値は DN だけなので、メンバーの氏名などを表示するには、DN ごとに追加の LDAP 要求が要ります。数万人のグループで1人ずつ順に検索すると（グループの取得1回に N 回の追加の要求が続くので、N+1問題と呼ばれる）、返す属性が少なくても、往復の回数だけで時間がかかります。対策は3つあります。メンバーの側を検索して必要な属性をまとめて取得する方法、DN を一定の数ずつ OR の条件にまとめる方法、結果をキャッシュする方法です。1つ目には、`memberOf` を条件にする方法と、DN 属性が指す先を検索範囲にする属性スコープクエリ（ASQ）を使う方法があります（制御の仕様は[3.4.6節](#ch17-search-controls-962bbe9)）。どれが適するかは、メンバーの数と更新の頻度で決まります。ただし、すべての DN を1つの大きな OR のフィルターにまとめると、フィルターが大きくなり、サーバーの解析と候補の評価に別の負荷がかかります。1人ずつ追加検索するパターンと往復回数を抑える設計案を[図17-35](#figure-17-directory-search-43)で比較します。

<a id="figure-17-directory-search-43" name="figure-17-directory-search-43"></a>

![図17-35 メンバーを取得するときの往復の回数](../images/17-directory-search-43.png)

**図17-35**　メンバーを取得するときの往復の回数

[図17-35](#figure-17-directory-search-43)のように、`member` で得た DN ごとに1件ずつ追加の LDAP 要求を送る実装では往復が N+1回に膨らみます。これを避けるには、メンバー側をまとめて検索する方法、DN を適度な件数ずつ OR 条件にまとめる方法、結果をキャッシュする方法の3つからメンバー数と更新頻度に応じて選んでください。ただし、すべての DN を1つの巨大な OR 条件へまとめるとフィルターの解析や候補評価でサーバー側に別の負荷がかかるため、分割幅には注意が必要です。

グループのメンバーのような関連する集合を取得する検索では、DN の一覧だけが必要なら range retrieval、メンバーの属性を条件にしたり読んだりするなら ASQ、というように方法を選びます（[3.4.6節](#ch17-search-controls-962bbe9)）。対象の一部がその DC にない場合に備えて、ASQ の応答の affectsMultipleDSAs を確かめ、結果が完全かどうかを判断します。

入れ子のグループを展開する場合は、グループどうしが互いを含むループ、深さの上限、同じメンバーの重複、ドメインをまたぐメンバー、`member` に現れないプライマリグループを扱ってください。また、`memberOf` を1回読んでわかるのは直接の所属だけであり、ユーザーがサインインしたときのアクセストークンに入るグループ（入れ子を展開した結果を含む）とは一致しません（[第37章](37-access-tokens.md#ch37-logon-token)）。業務アプリケーションがグループの所属で権限を決めるなら、直接の所属、入れ子を展開した所属、トークンに入るグループのどれを使うかを、仕様として決めておいてください。

入れ子のグループやプライマリグループを含めて認可を判定する必要があるなら、`memberOf` を1回読むだけでは足りません（[2.7.8節](#ch17-gc-and-links-7130523)）。アプリケーションが求める所属の意味と取得の方法を対応させ、グループの種類、グループがある NC、接続先によって結果が変わらないかを確かめてください。

<a id="ch17-application-design-0832ea5" name="ch17-application-design-0832ea5"></a>

#### 2.10.4 差分同期と削除の判定

毎回全件を検索する代わりに、変わった分だけを取り出す差分同期を作る場合は、変更を検出する手段がどういう意味の値を返すかを理解しておいてください。たとえば `whenChanged` は、オブジェクトが最後に変わった時刻を、接続した DC が記録したものです。この属性は複製されないので DC ごとに値が違うことがあり、DC の時計にも左右されます[[42]](#ch17-ref-42)。また、業務上の更新だけでなく、システムが行った属性の変更でも更新されます。`uSNChanged` も DC ごとの通し番号で複製されず、ほかの DC の番号とは比べられません[[40]](#ch17-ref-40)。そのため、これらの値を業務データの更新時刻や、すべての DC に共通の変更番号として使うと、別の DC に切り替えたときに変更を取りこぼしたり、同期が崩れたりします。`uSNChanged` で変更を追う場合は、毎回同じ DC に接続し、その DC がバックアップから復元されていないかを、[`invocationID`](../GLOSSARY.md#term-invocation-id) の変化で見分けてください[[40]](#ch17-ref-40)。

変更を検出する仕組みには、DirSync の制御のように、前回の同期の状態を cookie で表すものもあります。この cookie は次回の同期まで保存しておくためのもので、1回の検索の続きを指すだけのページングの cookie とは役割が違います。ページングの cookie を保存しておいて、翌日の差分の取得に使うことはできません。差分同期では、初回の全件取得、前回からの続き、cookie が使えなくなったときの全件の取り直し、削除の検出、同期の範囲の外へのオブジェクトの移動、サービスアカウントの権限の変更（見える範囲が変わる）といった状態を、どれも想定して設計してください[[40]](#ch17-ref-40)[[41]](#ch17-ref-41)。変更の検出に使う値と、2種類の cookie の違いを[図17-36](#figure-17-directory-search-44)にまとめます。

<a id="figure-17-directory-search-44" name="figure-17-directory-search-44"></a>

![図17-36 差分同期で使う値と cookie の違い](../images/17-directory-search-44.png)

**図17-36**　差分同期で使う値と cookie の違い

[図17-36](#figure-17-directory-search-44)が示すように、`uSNChanged` などの値は DC ごとに固有で複製されないため、同期先の DC を切り替えると以前の値とは比較できなくなります。そのため、`uSNChanged` で差分を追う場合は同じ DC へ接続し続ける前提（あるいは切替時の全件再同期）が必要です。また、DirSync の cookie は次回の同期まで保存して差分取得に使うのに対し、ページングの cookie は1回の検索の続きを指すだけであり、両者は役割も保持期間も異なります。

DirSync の制御には、通常の検索にはない制約があります[[41]](#ch17-ref-41)。この制御で差分同期を作る場合は、次の表の点を設計に入れてください。

| 項目 | DirSync の動作 | 設計で行うこと |
|---|---|---|
| 検索のベース DN と範囲 | ベース DN はパーティション（ドメイン、構成、スキーマ）の根に限られ、範囲は subtree だけを指定できる | 特定の OU だけを追う場合は、フィルターで絞るか、`uSNChanged` による方法を使う |
| 要求する属性 | 指定した属性は、返す属性であると同時に絞り込みの条件として働く。初回は指定した属性のどれかに値があるオブジェクトだけが、2回目以降は指定した属性のどれかが変わったオブジェクトだけが返る。変わっていない属性は結果に含まれない | 追いたい属性をすべて指定する。返った属性だけを同期先に反映し、返らなかった属性を消さない |
| 削除済みのオブジェクト | 条件に合う削除済みのオブジェクト（tombstone）も返る。ただし、削除で `objectCategory` などの属性が消えるので、`(objectCategory=person)` を含むフィルターには合わない。指定した属性に tombstone に残る属性が1つもなければ、tombstone は返らない | フィルターには `objectClass` のような tombstone に残る属性を使い、属性の一覧に `isDeleted` を加える |
| 名前の変更と移動 | オブジェクトの名前を変えたり移動したりしても、DN が変わった子のオブジェクトは結果に含まれない。継承される ACE を変えた場合も、子のオブジェクトは含まれない | オブジェクトを DN ではなく `objectGUID` で識別する。親の名前の変更や移動を受け取ったら、子の DN を同期先で付け替える |
| 別の DC での cookie | 同じパーティションを持つ別の DC に cookie を渡しても、変更は取りこぼさない。ただし、受け取り済みの変更や全件が返ることがあり、OS の版が違う DC などでは cookie が拒否されて `0000203D` のエラーになる | cookie と接続先の DC の DNS 名を、同期したデータと同じ保存先に置き、同じ DC に接続する。cookie が拒否されたら全件を取り直す |

DC からの通知で変更を知る方法として、変更通知の検索もあります。クライアントは、変更通知の制御（`LDAP_SERVER_NOTIFICATION_OID`、`1.2.840.113556.1.4.528`）を付けた検索を非同期に送ります。DC はこの検索にすぐには応答せず、範囲内のオブジェクトが変わるたびに、元の検索の messageID で SearchResultEntry を返します。返るのは要求した属性で、変わった属性とは限りません。フィルターは `(objectClass=*)` だけが受け付けられ、それ以外は unwillingToPerform になります[[31]](#ch17-ref-31)[[54]](#ch17-ref-54)。監視の範囲は、1つのオブジェクト（base）か、コンテナー直下の子（one-level）にしてください。subtree にすると、範囲内のどのオブジェクトが変わっても応答が返るので、DC の負荷が大きくなります[[55]](#ch17-ref-55)。

変更通知は、`uSNChanged` や DirSync による差分の取得とは性質が違います。通知が届くのは接続を張っている間だけで、クライアントが Abandon を送るか接続が切れると、登録は終わります。アプリケーションは、接続し直したら登録し直し、切れていた間の変更に備えて、対象の現在の状態を読み直す必要があります[[54]](#ch17-ref-54)[[55]](#ch17-ref-55)。また、通知は監視している DC に変更が届いたときに送られるので、ほかの DC で行われた変更は、複製が届くまで通知されません[[56]](#ch17-ref-56)。1つの接続で同時に登録できる通知の検索は `MaxNotificationPerConn`（既定 5）までで、超えた登録は adminLimitExceeded になります（[3.3.3節](#ch17-query-limits-d43e7be)）[[12]](#ch17-ref-12)。

Windows Server 2025 の DC で、`System.DirectoryServices.Protocols` の1つの接続から、1人のユーザーを base で監視する変更通知の検索を、要求する属性を変えながら6本続けて送り、そのユーザーの `description` と `displayName` を3秒あけて変えると、次の結果になります。`displayName` は、2回目の変更で初めて値を持ちます。

| 条件 | 結果 |
|---|---|
| 1〜5本目 | すぐには応答せず、登録されたまま待つ |
| 6本目 | すぐに終わり、adminLimitExceeded（`00002024: LdapErr: DSID-0C090B27, comment: Error processing notification request`） |
| 2回の変更で届いたもの | 届いた件数：5本のどれにも、変更ごとに1件ずつ、計2件の SearchResultEntry（属性の中身は下の行） |
| 属性を指定しない検索、`*` を指定した検索 | 変更ごとに、`*` で返る属性のうち値を持つものが入る（1回目は27個、`displayName` が加わった2回目は28個） |
| 属性を `description` だけ要求した検索 | `displayName` を変えたときも SearchResultEntry が届き、その時点の `description` の値が入る |
| 属性を `description` と `displayName` の2つ要求した検索（別のユーザーに対して、新しい接続で2本だけ送り、同じ変更を行った） | 1回目は `description` だけが入り、2回目は2つとも入る |
| 属性を `displayName` だけ要求した検索（同上） | 1回目は属性のない SearchResultEntry が届き、2回目は `displayName` が入る |

SearchResultEntry には、変わった属性ではなく、要求した属性のうち、その時点で値を持つものが入ります。要求した属性に値がなければ、属性のない SearchResultEntry が届きます。受け取った値を前回の値と比べると、どの属性が変わったかがわかります。

変更通知は、まれにしか変わらない設定のデータの変更をすぐに知りたい用途に向いた仕組みで、通知を待つクライアントが多いと DC の負荷が増えます。すぐに知る必要がなければ、定期的に変更を取得する方法を使ってください[[56]](#ch17-ref-56)。

同期先で「今回の検索で見つからなかったユーザーを削除する」処理には、大きな危険があります。元の検索が途中で打ち切られていたり、サービスアカウントの権限が変わって一部のユーザーが見えなくなっていたりすると、実在するユーザーを大量に削除してしまいます。そのため、最終結果のコードが成功であること、すべてのページを取得したこと、参照先の取得に失敗していないこと、GC で条件の属性が欠けていないことを確かめてください。全件を取得できたと確認できなかった検索の結果は、削除の根拠には使わないでください（[2.10.5節](#ch17-application-design-ff92a67)）。

通常の検索で対象が見えなくなったことを、同期先ですぐに削除する根拠にするのは危険です。オブジェクトがベース DN の外の OU に移された、サービスアカウントの権限が変わった、GC で条件の属性が成り立たなくなった、途中のページで失敗した、といった理由でも、オブジェクトは見えなくなります。削除を判定するには、DirSync のような、変更と削除を明示的に検出する方法を使ってください。検索の最終結果が成功していることも確かめてください。

削除後のオブジェクトを有効なユーザーの検索結果に混ぜると、すでに存在しないアカウントを有効なものとして扱ってしまいます。そのため、ディレクトリの内容をほかのシステムに同期するアプリケーションでは、通常の検索で得る一覧、変更の検出、削除の検出を別の処理として設計してください。削除後のオブジェクトは、削除を知らせるものとしてだけ扱ってください。

[Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin) は AD の中のオブジェクトを元に戻す機能であり、アプリケーションのデータベースに保存されたそのオブジェクトへの参照まで直すものではありません。オブジェクトを復元した後に、アプリケーションが保存している DN、キャッシュ、権限の情報が、復元後の状態に合っているかを確かめてください。たとえば、アプリケーションが削除を検出してデータを消していれば、AD で復元しても、アプリケーションの側では元に戻りません。

<a id="ch17-application-design-ff92a67" name="ch17-application-design-ff92a67"></a>

#### 2.10.5 「見つからない」に含まれる状態の区別

アプリケーションが「見つからない」と判断する場面には、実際にはいくつもの状態が含まれます。検索が正常に終わり、本当に一致するオブジェクトがない場合のほかに、ベース DN そのものが存在しない場合、size limit、time limit、管理上の上限で打ち切られた場合、権限がなくて見えない場合、参照を追跡しなかった場合、接続が途中で切れた場合、TLS やバインドで失敗した場合があります。このうち、オブジェクトがないと言えるのは最初の場合だけです。画面に「見つかりません」と表示すること自体は問題ありませんが、それをそのままディレクトリ上の削除やアカウントの停止と結び付けると、権限の問題や一時的な障害で、実在するアカウントを誤って処理してしまいます。「見つからない」という結果の裏に隠れている7つの状態を[図17-37](#figure-17-directory-search-38)に示します。

<a id="figure-17-directory-search-38" name="figure-17-directory-search-38"></a>

![図17-37 「見つからない」に含まれる7つの状態](../images/17-directory-search-38.png)

**図17-37**　「見つからない」に含まれる7つの状態

[図17-37](#figure-17-directory-search-38)に分類したとおり、検索結果が0件になったときに「オブジェクトが本当に存在しない」と言えるのは、検索が正常終了して一致がなかった1つの場合だけです。残りの6つはベース DN の誤り、上限による打ち切り、権限不足、参照の未追跡、接続断、TLS やバインドの失敗によるものであり、実在するオブジェクトでも0件として見えます。したがって、0件の結果を受け取ったときは、まずこれら7つのどれに当たるかを切り分けてください。

LDAP の検索では、一致したエントリーが1件ずつ返った後に、最後の応答（SearchResultDone）で結果コードが返ります（[2.3.4節](#ch17-search-messages-afda848)）。エントリーを何件か受け取れただけでは検索の正常完了は保証されず、最後の結果コードが通信切断・時間上限・参照先失敗を示していたり、ページングの続きを取り損ねたりした場合、手元のデータは一部にとどまります。部分的な結果は画面表示には使えても、完全な一覧の保存や他システムとの差分同期の基準には使えません。

接続先の DC を指定して同じ検索を行うと、DC ごとの複製の差を調べられます。ただし、ある1台の DC で正しい結果が得られても、ほかの DC でも同じ結果になるとは限りません。複製が届いていない DC では、作ったばかりのオブジェクトがまだ見つからないこともあります。そのため、問題を調べるときは、どの DC に書き込み、どの DC から読んだか、どの NC を検索したか、GC か通常の LDAP か、いつのデータかを記録しておいてください。

<a id="ch17-application-design-99d9645" name="ch17-application-design-99d9645"></a>

#### 2.10.6 結果が一部しか得られない場合の例

結果が一部しか得られていないのに、例外やエラーコードが表に出ない場面があります。ページング途中の切断、GC の PAS 外属性による絞り込み、リフェラル先での失敗、他 DC にまたがる ASQ、および属性単位の ACL 非表示の5つでは、返ってきたエントリー件数だけを見ても欠落に気付けません（[2.10.7節](#ch17-application-design-ac5b3ea)〜[2.10.11節](#ch17-application-design-e17f2dc)）。取得の完全性を判断するには、最終結果コード、空の cookie、スキーマの PAS 定義、リフェラルや ASQ の応答制御、要求する属性と権限の切り分けをそれぞれ確認してください。

<a id="ch17-application-design-ac5b3ea" name="ch17-application-design-ac5b3ea"></a>

#### 2.10.7 ページの途中で接続が切れた場合

1,000件ずつのページを2ページ読んだところで接続が切れた場合、受け取った2,000件が全件とは限りません。クライアントが例外を無視して列挙を終えると、画面には何事もなかったかのような一覧が残ります。アプリケーションの中では、取得の状態を「正常に全件を取得した」「正常だが一部だけを表示している」「失敗して一部しか取得できなかった」のように分けて持ち、最後の状態の結果を、同期先での削除や権限の取り消しの根拠に使わないようにしてください（[2.10.5節](#ch17-application-design-ff92a67)）。

<a id="ch17-application-design-928cbf8" name="ch17-application-design-928cbf8"></a>

#### 2.10.8 GC にない属性を条件にした場合

ほかのドメインのユーザーの独自の属性を、GC への検索のフィルターに入れて候補が返らなかった場合、そのユーザーがいないとも、値がないとも言えません。その属性が PAS になければ、条件は FALSE と評価されるからです（[2.7.2節](#ch17-gc-and-links-d5c5566)）。GC にある識別の属性で候補を探し、そのドメインの DC で属性を読む方法に変えるか、属性を PAS に加えるかを考えてください。PAS に加えるのはフォレスト全体に影響する変更なので、別に評価してください。

<a id="ch17-application-design-27494e0" name="ch17-application-design-27494e0"></a>

#### 2.10.9 リフェラル先だけが失敗した場合

親のドメインからは正常に結果が返りますが、参照先の子ドメインの DC に LDAP や TLS で接続できない場合、親のドメインで一致した結果だけで列挙を終える実装があります（[2.6.6節](#ch17-referrals-2f756da)）。利用者には、子ドメインの人がいないように見えます。参照を追跡した結果と最終結果を記録し、どの NC まで完全に取得できたかを示せるようにしておいてください。失敗した場合は、DC Locator、DNS、SPN、TLS、ACL のどの段階で失敗したかを分けて調べてください。

<a id="ch17-application-design-825b08c" name="ch17-application-design-825b08c"></a>

#### 2.10.10 ASQ の対象の一部が別の DC にある場合

属性が指す先をまとめて検索する ASQ で、`member` が指すオブジェクトの一部が接続した DC になく、別のドメインにある場合、DC にあるメンバーだけが返り、複数のサーバーにまたがることを示す応答コード（`affectsMultipleDSAs`）が付きます（制御の応答値の確認は[3.4.6節](#ch17-search-controls-962bbe9)）。エントリーが返ったことだけで全員を取得できたと判断すると、ほかのドメインのメンバーが抜けます。この結果を受け取ったら、残りのオブジェクトをそれぞれのドメインの DC から取得する処理を加えるか、必要なオブジェクトを持つ接続先に改めて問い合わせるかを判断します。

<a id="ch17-application-design-e17f2dc" name="ch17-application-design-e17f2dc"></a>

#### 2.10.11 オブジェクトは見えるが属性を読めない場合

親の一覧の許可でオブジェクトの存在が見えても、電話番号や機密属性を読めるかは別の判定です（[2.8節](#ch17-search-visibility)）。値が返らなかった状態を業務上の未入力とみなして同期先に書き込むと、権限不足で読めなかっただけの属性を同期先から消してしまいます。要求する属性の指定漏れや途中打ち切り（未取得）は、要求内容と最終結果コードで判別してください。「値の未設定」と「読み取り権限不足」は応答から区別できないので、サービスアカウントに必要な読み取り権限を事前に検証してください。未取得の可能性がある結果は、同期先の上書きや削除に使わないでください。

<a id="ch17-application-design-f188043" name="ch17-application-design-f188043"></a>

#### 2.10.12 取得の目的ごとの入力と確認する項目

取得の目的に応じて、必要な入力と結果の完全性を確かめる項目は次のように異なります。

| 目的 | 主な入力 | 完全性を確かめる項目 |
|---|---|---|
| 接続先 DC の能力確認 | 空のベース DN・`base` スコープ・rootDSE 属性名 | 属性は LDAP 表示名で指定し、対応制御の有無と実際の有効状態を区別する |
| 既知の1オブジェクトの取得 | 不変の識別子（GUID など）・現在の DN・`base` スコープ | 対象の一意性、要求する属性、最終結果コード |
| 人物の一覧取得 | ベース DN とスコープ・クラスと分類の条件 | 空の cookie が返るまでの全ページ取得、最終結果コード、読み取り権限 |
| 多値属性の全値取得 | 属性名の `;range=` 指定 | 返却された範囲名、最終範囲の終端 `*`、同一接続の維持 |
| 属性が指す関連先の取得 | ASQ 制御の `sourceAttribute`・`base` スコープ | ASQ 応答コード、他 DC にまたがる部分結果（`affectsMultipleDSAs`）の有無 |
| ソート順の一部（窓）の取得 | サーバー側ソート＋VLV 制御・目標位置または値 | ソート応答コード、VLV 結果コード、`contextID`、ソートキー未設定の除外 |
| フォレスト全体の候補探索 | GC ポート・PAS 内の条件と要求する属性 | PAS 外の詳しい属性は保存ドメインの DC へ再接続して取得する |
| 削除済み状態の取得 | 対象 NC・`Show Deleted` または `Show Recycled` 制御 | 削除状態（deleted-object／recycled-object）、保持されている属性、読み取り権限、最終結果コード |
| アクセス権の診断 | `nTSecurityDescriptor` 属性・SD Flags 制御 | Owner・Group・DACL・SACL のうち必要な範囲の指定と読み取り権限（SACL は `SeSecurityPrivilege`） |

このように、入力、対象、終端を分けて記録しておけば、同じ「LDAP 検索」の中で何を完全に取得できたかを説明できます。フィルターの文字列だけを保存した実装では、接続先、GC かどうか、制御、権限が変わったときに、同じ結果を再現できません。

<a id="ch17-observe-dirsync-cookie" name="ch17-observe-dirsync-cookie"></a>
<a id="ch17-observe-per-dc-usn-values" name="ch17-observe-per-dc-usn-values"></a>

#### 2.10.13 DirSync の cookie と DC ごとの更新シーケンス番号（USN）採番の表示

`DirSyncRequestControl`（`1.2.840.113556.1.4.841`）による初回の変更取得で返る差分同期用 cookie と、2台の DC 間で独立して採番される `rootDSE.highestCommittedUSN`・`uSNChanged` の値は、次のコマンドで表示できます（[2.3.5節](#ch17-search-messages-cd9dddb)）。`DirSync` 制御の実行には、対象 NC の変更を複製する権限が必要です[[41]](#ch17-ref-41)。

```powershell
Add-Type -AssemblyName System.DirectoryServices.Protocols
$conn = New-Object System.DirectoryServices.Protocols.LdapConnection('dc03.ad.example.com')
$req = New-Object System.DirectoryServices.Protocols.SearchRequest(
    'DC=ad,DC=example,DC=com',
    '(objectClass=organizationalUnit)',
    'Subtree',
    @('name')
)
[void]$req.Controls.Add((New-Object System.DirectoryServices.Protocols.DirSyncRequestControl(
    $null,
    [System.DirectoryServices.Protocols.DirectorySynchronizationOptions]::None,
    100
)))
$res = $conn.SendRequest($req)
$rc = $res.Controls | Where-Object { $_ -is [System.DirectoryServices.Protocols.DirSyncResponseControl] }
[pscustomobject]@{
    InitialCount = $res.Entries.Count
    CookieLen    = $rc.Cookie.Length
    MoreData     = $rc.MoreData
} | Format-List
$conn.Dispose()

@('dc01.ad.example.com', 'dc03.ad.example.com') | ForEach-Object {
    $r = Get-ADRootDSE -Server $_
    $u = Get-ADUser -Identity 'Administrator' -Server $_ -Properties whenChanged, uSNChanged
    [pscustomobject]@{
        DC         = $_
        HighestUSN = $r.highestCommittedUSN
        AdminUSN   = $u.uSNChanged
    }
} | Format-Table -AutoSize
```

<a id="ch17-screen-verify-15-29" name="ch17-screen-verify-15-29"></a>

![画面17-6 DirSyncRequestControl で OU 一覧と DirSyncResponseControl の Cookie を取得した出力](../images/captures/VERIFY-17-29.png)

**画面17-6**　DirSyncRequestControl で OU 一覧と DirSyncResponseControl の Cookie を取得した出力

<a id="ch17-screen-verify-15-33" name="ch17-screen-verify-15-33"></a>

![画面17-7 同一サイト DC と別サイト DC における highestCommittedUSN および Administrator の uSNChanged 比較](../images/captures/VERIFY-17-33.png)

**画面17-7**　同一サイト DC と別サイト DC における highestCommittedUSN および Administrator の uSNChanged 比較

[画面17-6](#ch17-screen-verify-15-29)では、空の cookie（`$null`）で送った初回 `DirSync` 検索に対して `InitialCount : 239` 件の OU が返り、`DirSyncResponseControl` に `CookieLen : 204` バイトの同期状態 cookie と `MoreData : False`（未取得の続きがないこと）が含まれています。この cookie を保存して次回渡すことで前回以降の変更分だけを取得できます[[41]](#ch17-ref-41)。一方、[画面17-7](#ch17-screen-verify-15-33)では、同じドメインの2台の DC で `HighestUSN` が `191689` と `75982`、同じ `Administrator` の `AdminUSN`（`uSNChanged`）が `170832` と `70482` と大きく異なっています。USN は DC ごとにローカル採番される非複製属性であるため、`uSNChanged` による差分ポーリングでは接続先 DC を途中で切り替えられないことが確認できます[[40]](#ch17-ref-40)。

さらに詳しく：[3.3 LDAP ポリシーと検索の上限](#ch17-query-limits)、[3.4 ソート、VLV、ASQ、削除済みオブジェクトの検索](#ch17-search-controls)

実機で確かめる：[4.13 検索の失敗箇所と処理の負荷を確認する](#ch17-diagnosis)

<a id="ch17-search-plans-ac97b93" name="ch17-search-plans-ac97b93"></a>

### 2.11 候補の選択とアクセスしたエントリ数

サーバーが候補としてアクセスしたエントリの数（Entries Visited）と、そのうち返した件数が、検索の効率を表します。サーバーは、ベース DN とスコープで範囲を決め、使えるインデックスで候補を選び、候補ごとにフィルターとアクセス制御を評価してから、要求された属性を読み出します。フィルターに複数の条件があれば、サーバーはそれぞれに使えるインデックスを調べ、候補が最も少なくなりそうなものを選びます[[33]](#ch17-ref-33)。インデックスで候補を数件に絞れればアクセスするエントリは少なく済みますが、どの条件にもインデックスが使えなければ、範囲内のオブジェクトを順に調べることになります。ただし、インデックスのある属性を条件に1つ含めれば必ず速くなるわけではありません。その属性の値で候補がどれだけ絞れるか（選択性）、AND・OR・NOT の組み方、返す属性の量、多値属性の値の数、サーバーの負荷によって、アクセスするエントリの数も読むデータの量も変わります。同じ1件を返す2つの検索で、サーバーがアクセスする候補の数がどれほど違うかを[図17-38](#figure-17-directory-search-29)で比べます。

<a id="figure-17-directory-search-29" name="figure-17-directory-search-29"></a>

![図17-38 候補の選択で変わるアクセスしたエントリ数](../images/17-directory-search-29.png)

**図17-38**　候補の選択で変わるアクセスしたエントリ数

[図17-38](#figure-17-directory-search-29)では、インデックスのある `sAMAccountName` を条件にした検索では1件に直接たどり着くためアクセスしたエントリ数も1件で済みますが、インデックスのない `department` を条件にした検索では範囲内を順に調べるためアクセスしたエントリ数が5,655件に膨らみます。返される結果はいずれも同じ1件であり、この件数は[4.6.1節](#ch17-screen-verify-15-04-section)の[画面17-17](#ch17-screen-verify-15-04)の実測値に対応しています。

さらに詳しく：[3.2 インデックスと検索計画](#ch17-search-plans)

実機で確かめる：[4.6 アクセスしたエントリ数と使われたインデックスを確認する](#ch17-observe-search-plans)

<a id="ch17-observations" name="ch17-observations"></a>

### 2.12 状態の確認に使う値とコマンド

LDAP 検索の調査では、ベース DN とスコープは検索の範囲、ページングなしの検索の最終結果は件数上限での打ち切り、`member;range=…` の終端は属性値の取得位置、イベント 1644 はアクセスしたエントリ数と使用インデックスというように、画面やログの値ごとに示す状態が異なります。主な確認対象とコマンドを次の表にまとめます。

| 値・状態 | 意味 | 確認方法・コマンド | 説明と実例の節 |
| --- | --- | --- | --- |
| ベース DN と Scope | 検索のベース DN と、そこからどこまでが対象になるか | `Get-ADObject -SearchBase ... -SearchScope Base/OneLevel/Subtree` | [2.3.2節](#ch17-search-messages-832bfec)、[4.3節](#ch17-observe-search-messages) |
| ページングなしの検索の最終結果 | 結果が返っても、件数の上限で途中までしか得られなかったか | `ldp.exe` または `[adsisearcher]`（PageSize 未指定と指定の比較） | [3.3.2節](#ch17-query-limits-b8cdd1b)、[4.7.1節](#ch17-screen-verify-15-06-a-section) |
| `member;range=…` の終端 | 属性の値をどこまで受け取ったか。終端が `*` なら最後の範囲 | `DirectorySearcher` / `LdapConnection` での `member` 取得 | [2.9.6節](#ch17-paging-and-range-54acf63)、[4.8.1節](#ch17-screen-verify-15-09-section) |
| `Visited entries`・`Returned entries`・`Used indexes` | サーバーが調べた件数と返した件数、および候補の選択に使ったインデックス | Directory Service ログのイベント 1644（`Get-WinEvent`） | [2.11節](#ch17-search-plans-ac97b93)、[4.13.2節](#ch17-diagnosis-a0398b7) |

<a id="ch17-details" name="ch17-details"></a>

## 3. 詳細：検索を支える内部構造・検索計画・クエリポリシー

<a id="ch17-search-workflow-c31690a" name="ch17-search-workflow-c31690a"></a>

### 3.1 DC の中で検索を処理する層

前提：[2.1 検索の全体像と構成要素](#ch17-search-workflow)

DC の側では、[DSA](../GLOSSARY.md#term-dsa)（ディレクトリシステムエージェント。ディレクトリのサービスを提供する部品）が、LDAP のプロトコルヘッド（protocol head）で要求を受け取ります。プロトコルヘッドは LDAP のメッセージを解釈し、接続の認証状態を確かめ、要求がどの NC に対するものかを判断してから、ディレクトリとしての処理に渡します。AD DS では、この処理は Local Security Authority Subsystem Service（LSASS、`lsass.exe`）プロセス内の `ntdsa.dll` で行われます（[第3章](03-data-store.md#ch03-store-layers)）。LDAP の要求は、汎用の SQL のデータベースに直接送られるのではなく、ディレクトリの層とセキュリティの層を通って処理されます。

DSA が扱うのは、オブジェクトの名前とグローバル一意識別子（GUID）、スキーマ、アクセス制御リスト（ACL）、リンク、削除の状態、参照のための知識といった、ディレクトリとしての意味です。その下のデータベース層は、オブジェクトを表やインデックスの行に対応付け、さらに下の [Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）が、トランザクション、ページ、インデックスを使ってデータを読み書きします。ACL の判定や削除済みのオブジェクトの扱いは DSA で行われるので、[`ntds.dit`](../GLOSSARY.md#term-ntds-dit) のファイルを直接読んでも、LDAP の検索と同じ結果は得られません。LDAP の検索要求が DC の内部でどの層を通って処理されるかを[図17-39](#figure-17-directory-search-10)に示します。

<a id="figure-17-directory-search-10" name="figure-17-directory-search-10"></a>

![図17-39 DC の内側で検索が通る層](../images/17-directory-search-10.png)

**図17-39**　DC の内側で検索が通る層

[図17-39](#figure-17-directory-search-10)のように、クライアントから届いた検索要求は、LSASS プロセス（`Ntdsa.dll`）内で動くプロトコルヘッドと DSA を経て、データベース層、ESE、`ntds.dit` の順に処理されます。LDAP メッセージの解釈や、ACL・削除済み状態といったディレクトリ固有の判断はプロトコルヘッドと DSA が行い、その下のデータベース層から先は表とインデックスとしてデータを読み書きする処理に分かれます。

検索を受け取った DC は、自分が持つレプリカのその時点の状態だけを参照して応答します。ほかの DC で行われた更新が届くのを待ってから答えるわけではなく、フォレスト全体の最新の状態を保証するものでもありません。そのため、ある DC に書き込んだ直後に別の DC を検索すると、複製が届くまでは変更前の値が返ります。書き込む DC と読む DC が別になりうるアプリケーションでは、この古い読み取りを許容するか、書き込んだ後は同じ DC に接続し続けるかを決めておいてください。

<a id="ch17-search-plans" name="ch17-search-plans"></a>

### 3.2 インデックスと検索計画

前提：[2.4 フィルターの構成と評価](#ch17-filter-evaluation)、[2.11 候補の選択とアクセスしたエントリ数](#ch17-search-plans-ac97b93)

検索の対象になるレプリカが決まると、DC はその中から、フィルターに一致する候補を探します。この探し方を決めるのがインデックスです。インデックスがデータベースの中でどう格納されるかは、[第3章](03-data-store.md#ch03-indexes-and-search)で扱っています。

<a id="ch17-search-plans-e2b13f0" name="ch17-search-plans-e2b13f0"></a>

#### 3.2.1 属性のインデックスと選択性

どの属性にインデックスを作るかは、スキーマの属性定義の `searchFlags` で決まります。`searchFlags` には、通常のインデックスのほか、コンテナーごとのインデックス（one-level の検索用）、ANR の対象にするかどうか、中間一致のための tuple インデックスなどの指定が含まれます（[3.2.4節](#ch17-search-plans-6706c5a)）。インデックスを加えると検索は速くなりますが、その代わりに、データベースが大きくなり、属性の値が変わるたびにインデックスも更新する費用がかかります[[34]](#ch17-ref-34)。インデックスは各 DC が自分のデータベースの中に作るものなので、書き込みの多い属性にインデックスを付けると、すべての DC で、直接の書き込みのときにも複製で受け取った変更を反映するときにも費用が増えます。検索の速さだけで判断すると、書き込みや複製の処理、メモリーの使用量に悪影響が出ることがあります。

通常の属性のインデックスは、属性の値から、その値を持つオブジェクトへ直接たどるためのものです。等価の条件で候補を少数に絞れるなら効果が大きいですが、ほとんどの人が同じ `department` の値を持つような、絞り込む力の弱い（選択性の低い）条件では、インデックスを使っても多くの候補が残ります。そのため、インデックスのある条件を1つ含めても、範囲内のオブジェクトを順に調べる処理を避けられない場合があります。属性の値が一意に近く、均等に分布しているほど、インデックスの効果は高いです[[35]](#ch17-ref-35)。

複数値の属性では、値の1つ1つがインデックスに登録されるので、多数の値を追加したり削除したりすれば、そのたびにインデックスの更新が増えます。また、インデックスを持つ属性が多いクラスほど、新しいオブジェクトの作成に時間がかかります[[35]](#ch17-ref-35)。すべての属性にインデックスを付けると、データベースの大きさ、メモリー、更新の負荷が増えるだけなので、検索の頻度、値の分布、更新の頻度、対象のオブジェクトの数を見て、インデックスを付ける属性を選んでください。

<a id="ch17-search-plans-cb1ac4b" name="ch17-search-plans-cb1ac4b"></a>

#### 3.2.2 コンテナーごとのインデックス

one-level の検索では、条件の値を持つオブジェクトが多くのコンテナーに散らばっていると、属性だけのインデックスでは、まずその値を持つオブジェクトをすべて候補にし、その後で親がベース DN のものだけを選ぶことになります。コンテナーごとのインデックス（`searchFlags` の値2）は、属性の値をコンテナーごとに分けて持つので、指定したコンテナーの中で値が一致する候補に直接たどり着けます[[34]](#ch17-ref-34)[[46]](#ch17-ref-46)。ベース DN と one-level のスコープがはっきり決まっている検索で役に立ちます。

たとえば、都市ごとの OU のそれぞれに同じ姓の人が多数いる場合、ある OU の one-level の範囲で姓を検索すると、コンテナーごとのインデックスがあれば、その OU の中の同姓の人だけが候補になります。属性だけのインデックスなら、ドメイン全体の同姓の人を候補にしてから、その OU の人を選ぶことになります。ただし、コンテナーごとのインデックスは one-level の検索のためのものなので、subtree で下の階層をすべて含める検索では、同じ効果は期待できません。

<a id="ch17-search-plans-3b50195" name="ch17-search-plans-3b50195"></a>

#### 3.2.3 前方一致、中間一致、tuple インデックス

`(cn=prefix*)` と `(cn=*middle*)` は似たフィルターに見えますが、候補の選び方が大きく違います。通常のインデックスは値の順に並んでいるので、先頭の文字が決まっている前方一致なら、インデックスのその位置から必要な範囲だけを読めます。中間一致や後方一致では先頭が決まらないので、通常のインデックスでは範囲を絞れず、範囲内のオブジェクトをすべて調べることになります[[32]](#ch17-ref-32)[[33]](#ch17-ref-33)。中間一致を速くする tuple インデックスもありますが、値を多数の断片に分けて登録するので、インデックスが大きくなり、更新も遅くなります[[32]](#ch17-ref-32)。値を断片に展開する処理は、32,767 文字で止まります[[32]](#ch17-ref-32)。tuple インデックスを加える前に、検索に使う値を正規化して別の属性に持たせる、検索の範囲を OU で絞る、UI で入力の最小文字数や検索の頻度を制限する、といったアプリケーション側の工夫で済まないかを考えるほうが、DC への負担が少ないです。

tuple インデックスは、3文字以上の部分文字列の断片をキーとして登録し、`*middle*` のような中間一致検索で候補に直接たどり着けるようにします[[32]](#ch17-ref-32)。MS-ADTS の `fTUPLEINDEX`（`searchFlags` のビット32）はインデックス作成を DC に求める指定であり、1文字や2文字の部分文字列では断片キーによる絞り込みは働かず、3文字以上で初めて候補の絞り込みに使われます[[32]](#ch17-ref-32)（[4.6.2節](#ch17-observe-tuple-index)）。性能を比べるときは、同じ DC、属性、検索範囲で部分文字列の長さを替え、検索統計に出る使用インデックス、アクセスしたエントリ数、返った件数を照合します（[4.6.2節](#ch17-observe-tuple-index)）。返った件数が違う試行では、時間だけでは文字数の影響を判断できません。

同じ長さの部分文字列でも、よく出る文字の並びなら候補が多く、まれな並びなら少ないです。tuple インデックスがあるだけで候補が少なくなるわけではなく、効果は検索する文字列が十分に特定的かどうかで決まります[[32]](#ch17-ref-32)。また、1つの属性の値から多数の断片をインデックスに登録するので、値を更新するときの負荷は通常のインデックスより大きく、データベースも大きくなります[[32]](#ch17-ref-32)。削除済みオブジェクトの検索では残る属性や使われるインデックスが有効なオブジェクトと異なる場合があるため（[3.4.9節](#ch17-search-controls-4801aa0)）、`Show Deleted` 制御を付けた検索そのものに対して検索統計やイベント 1644 を取り、アクセスしたエントリ数と使用インデックスを確かめてください。

<a id="ch17-search-plans-6706c5a" name="ch17-search-plans-6706c5a"></a>

#### 3.2.4 searchFlags と systemFlags のビット

`searchFlags` は、意味の違う複数のビットをまとめた整数です。値1は属性のインデックス、2はコンテナーごとのインデックス、4は ANR の対象（1 のインデックスのビットも必要）、8は削除したときに値を残す設定、16 はオブジェクトをコピーするときに値もコピーする設定、32 は tuple インデックス、128 は機密属性を表します[[22]](#ch17-ref-22)[[46]](#ch17-ref-46)。そのため、インデックスのビットを加えるつもりで整数の全体を固定の値に書き換えると、ほかのビットで指定していた削除時の保持や機密の設定を消してしまいます。変更するときは、まず現在の値を読み、目的のビットだけを加えたり外したりします。`searchFlags` を構成する各ビットの役割を[図17-40](#figure-17-directory-search-30)に示します。

<a id="figure-17-directory-search-30" name="figure-17-directory-search-30"></a>

![図17-40 searchFlags のビット](../images/17-directory-search-30.png)

**図17-40**　searchFlags のビット

[図17-40](#figure-17-directory-search-30)のとおり、`searchFlags` にはインデックスに関わるビット（1、2、32）、ANR の対象を示すビット（4）、削除時の保持やコピーの扱いを決めるビット（8、16）、機密属性を示すビット（128）が1つの整数に同居しています。ビットごとに別の設定を表すので、現在値を読まずに整数全体を固定値で上書きしてしまうと、ほかのビットで有効になっていた設定まで消えてしまいます。ただし ANR のビット（4）は、インデックスのビット（1）も立てないと効きません[[46]](#ch17-ref-46)。

削除時の保持（8）とコピー時の保持（16）は、検索の速さとは関係のない、オブジェクトの作成から削除までにかかわる設定です。削除時の保持を付けた属性は、オブジェクトを削除した後も値が残るので、復元や同期のときに使われます（[3.4.9節](#ch17-search-controls-4801aa0)）。これらの設定は、検索を速くするための変更とは目的が違います。一緒に変えると、意図せずに削除後のデータの残り方やコピーの動作まで変わってしまいます。

属性の定義の `systemFlags` には、複製されない属性、構築属性、運用属性、PAS に必ず入る属性、RDN に使う属性などを示すビットがあります。`searchFlags` には、インデックス、ANR、削除時の保持、機密属性、base の検索でだけ返す属性などを示すビットがあります。ある属性で検索が速いか、その属性が結果に返るかは、その属性の定義にある `systemFlags` と `searchFlags` の値と、DC の OS のバージョンによって決まります[[22]](#ch17-ref-22)。

base の検索でだけ返す属性（`fBASEONLY`、値 `2048`）は、スコープを `base` にして1つのオブジェクトに絞った検索でのみ取得できます。`one-level` や `subtree` の検索でこの属性を要求すると、該当する属性を持つオブジェクトに当たった時点で検索自体が `operationsError`（`ERROR_DS_NON_BASE_SEARCH`）で失敗します[[22]](#ch17-ref-22)。構築属性も、値がその場で作られるので、保存されてインデックスを持つ通常の属性のようにはフィルターに使えません（[2.2.2節](#ch17-ldap-information-model-95d48c4)）。

コピー時の保持（fCOPY、値 16）は、公開仕様では、管理ツールのような LDAP クライアントがオブジェクトをコピーするときに、その属性の値もコピーすべきだというヒントです。サーバーがこのビットを見て、オブジェクトの作成や複製のときに自動で値をコピーするわけではありません。値をコピーするかどうかはクライアントの実装しだいであり、秘密の値や一意の識別子が引き継がれることを保証するものでもありません。

このほか、fNEVERVALUEAUDIT は値の変更を監査するときの扱いに、fCONFIDENTIAL は機密属性の特別なアクセスの判定に（[2.8.2節](#ch17-search-visibility-5317d18)）、fRODCFilteredAttribute は読み取り専用ドメインコントローラー（RODC）がその属性を持つかどうかに関係します。

<a id="ch17-search-plans-f9d49bb" name="ch17-search-plans-f9d49bb"></a>

#### 3.2.5 インデックスの追加が各 DC に反映されるまで

インデックスを追加しても、すべての DC ですぐに使えるようになるわけではありません。`searchFlags` の変更はスキーマの変更として各 DC に複製され、インデックスはそれを受け取った DC が、それぞれバックグラウンドで作ります[[35]](#ch17-ref-35)。既存のデータが多ければ作り終わるまでに時間がかかるので、その間は、同じ検索でも DC によって速さが違うことがあります。現在の DC での効果は、検索の統計（[画面17-17](#ch17-screen-verify-15-04)）や検索性能のイベント（[4.13.2節](#ch17-diagnosis-a0398b7)）のような、サポートされた診断の方法で実際に測って判断します。

新しい属性やクラスがスキーマに現れた時点と、すべての DC でデータ、インデックス、処理の能力がそろう時点は違います。追加した属性を1台の DC で検索できたからといって、すべての拠点で同じ結果と性能が得られるとは限りません。

<a id="ch17-observe-container-index-searchflags" name="ch17-observe-container-index-searchflags"></a>

#### 3.2.6 コンテナーごとのインデックス対象属性の表示

`searchFlags` のビット `2`（コンテナーごとのインデックス、`fPDNTATTINDEX`）が設定された属性は、スキーマ NC に対して拡張一致 `1.2.840.113556.1.4.803` を使うと一覧できます（[3.2.2節](#ch17-search-plans-cb1ac4b)、[3.2.4節](#ch17-search-plans-6706c5a)）。

```powershell
$sch = (Get-ADRootDSE -Server 'dc01').schemaNamingContext
Get-ADObject -Server 'dc01' -SearchBase $sch `
    -LDAPFilter '(&(objectClass=attributeSchema)(searchFlags:1.2.840.113556.1.4.803:=2))' `
    -Properties lDAPDisplayName, searchFlags |
    Select-Object -First 10 lDAPDisplayName, searchFlags |
    Format-Table -AutoSize
```

<a id="ch17-screen-verify-15-36" name="ch17-screen-verify-15-36"></a>

![画面17-8 LDAP ビットフィルター(searchFlags:1.2.840.113556.1.4.803:=2)による抽出結果](../images/captures/VERIFY-17-36.png)

**画面17-8**　LDAP ビットフィルター(searchFlags:1.2.840.113556.1.4.803:=2)による抽出結果

[画面17-8](#ch17-screen-verify-15-36)では、`msTPM-SrkPubThumbprint`（`searchFlags : 11`＝`1+2+8`）、`msFVE-VolumeGuid` と `msFVE-RecoveryGuid`（`27`＝`1+2+8+16`）、`msDS-SourceAnchor`（`10`＝`2+8`）が抽出されています。いずれもビット `2`（one-level 検索向けのコンテナー単位インデックス）が単独ではなく属性インデックス（`1`）や削除時保持（`8`）などと組み合わせて設定されており、ビットマスクによる判定でなければ漏れなく確認できないことがわかります。

実機で確かめる：[4.6.2 tuple インデックスの有無でアクセスしたエントリ数と使用インデックスが変わることを確認する](#ch17-observe-tuple-index)、[4.13.2 検索性能のイベント 1644の記録条件と読み方](#ch17-diagnosis-a0398b7)

<a id="ch17-query-limits" name="ch17-query-limits"></a>

### 3.3 LDAP ポリシーと検索の上限

前提：[2.3 検索の要求と応答の構造](#ch17-search-messages)、[2.9 ページングと range retrieval](#ch17-paging-and-range)

一致したオブジェクトがどれだけ多くても、DC はそれを無制限には返しません。DC は、LDAP のクエリポリシーという設定で、1回の検索が使える件数、時間、メモリー、接続に上限を設けています。

<a id="ch17-query-limits-121de6f" name="ch17-query-limits-121de6f"></a>

#### 3.3.1 クエリポリシーが設ける上限

DC は、LDAP のクエリポリシーによって、ページングを使わない検索で返す件数やページの大きさ（`MaxPageSize`）、1回の検索にかけられる時間（`MaxQueryDuration`）、アイドル状態の接続を保つ時間（`MaxConnIdleTime`）、1回に返す多値属性の値の数（`MaxValRange`）などに上限を設けています（[3.3.3節](#ch17-query-limits-d43e7be)）。1つのクライアントの要求が DC のメモリーや時間を使い尽くさないようにするためです。クライアントが size limit を0（無制限）にしても、外れるのはクライアント側の上限だけで、サーバー側の上限は解除できません。上限の値は、既定値のほかに、管理者がポリシーで変えた値や OS のバージョンによる違いでも変わります。古い文書に載っている数値が、そのまますべての Windows Server 2025 の DC に当てはまるとは限らないので、実際の値は DC のポリシーで確かめます（[画面17-21](#ch17-screen-verify-15-08)）。[[2]](#ch17-ref-2)[[12]](#ch17-ref-12)

`MaxPageSize`、`MaxValRange`、`MaxQueryDuration`、受信の上限、接続数やアイドル時間の上限は、どれもサーバーが自分のリソースを守るために要求を制限する設定です。クライアントが要求に付ける size limit は、その要求で返す件数をサーバーの上限より小さくすることはできますが、大きくすることはできません（[画面17-20](#ch17-screen-verify-15-06-b)）。

<a id="ch17-query-limits-b8cdd1b" name="ch17-query-limits-b8cdd1b"></a>

#### 3.3.2 上限に達した検索の結果

ページングを使わない検索が件数の上限に達すると、サーバーはそこで結果を打ち切り、最終結果のコードを sizeLimitExceeded（4）にして返します。それまでに受け取ったオブジェクトは正しいデータですが、全件ではありません。アプリケーションが最終結果のコードを確かめずに、受け取った一覧を全件として保存すると、一覧に入らなかったユーザーを「存在しない」と判断したり、グループから外れたと判断したりする誤りが起きます。

結果が1000件で止まるからといって、サーバーの上限を引き上げるのは、最初に取るべき対処ではありません。上限は1回の要求が DC のリソースを使い尽くさないためのもので、引き上げると、すべてのクライアントの要求について1回に扱う量が増えます。全件を毎回取得する処理、必要以上に広い subtree の検索、候補を絞れないフィルター、際限のない並列の要求がそのままなら、上限を広げても DC の負荷が増えるだけです。先に、ベース DN と要求する属性を絞り、ページングを使い、結果をキャッシュし、変わった分だけを取り出す方法（[2.10.4節](#ch17-application-design-0832ea5)）に変えられないかを見直します。

実機で確かめる：[4.7.1 PowerShell でページングなしの検索とページングありの検索の件数の違いを確認する](#ch17-screen-verify-15-06-a-section)

<a id="ch17-query-limits-d43e7be" name="ch17-query-limits-d43e7be"></a>

#### 3.3.3 DC が使うポリシーの決まり方と既定値

クエリポリシーには、Windows Server 2025 までのバージョンごとの対応項目、既定値、DC がどのポリシーを使うかの決め方があります[[12]](#ch17-ref-12)。DC が対応するポリシーの名前は、rootDSE の `supportedLDAPPolicies` に並びます（[画面17-20](#ch17-screen-verify-15-06-b)にも表示されています）。ポリシーの値は、`queryPolicy` オブジェクトの多値属性 `lDAPAdminLimits` に、`MaxPageSize=1000` のような名前と値の組として保存されます。ただし、文字列が保存されているだけでは、その値が働いているとは限りません。その DC の OS が対応していないポリシーの値は、保存されていても使われません。

DC が使う `queryPolicy` オブジェクトは、次の順で決まります。まず自分の NTDS Settings（`nTDSDSA` オブジェクト）の `queryPolicyObject` を見て、値があればそれが指すポリシーを使います。なければ所属するサイトの NTDS Site Settings（`nTDSSiteSettings` オブジェクト）の `queryPolicyObject` を見て、それもなければ構成パーティションの Default Query Policy を使います[[12]](#ch17-ref-12)。この順序があるので、同じフォレストの中でも、特定の DC やサイトだけ上限を変えることができます。逆に言えば、Default Query Policy だけを読んでも、すべての DC の上限がわかるわけではありません。DC が適用するクエリポリシーを探索する優先順位を[図17-41](#figure-17-directory-search-32)に示します。

<a id="figure-17-directory-search-32" name="figure-17-directory-search-32"></a>

![図17-41 DC が使うクエリポリシーの決まり方](../images/17-directory-search-32.png)

**図17-41**　DC が使うクエリポリシーの決まり方

[図17-41](#figure-17-directory-search-32)のように、DC はまず自身の NTDS Settings、次に所属サイトの NTDS Site Settings の順に `queryPolicyObject` を調べ、最初に値が設定されていたポリシーを採用します。どちらにも設定がなければ、最後に構成パーティションの Default Query Policy が使われます。[4.7.2節](#ch17-screen-verify-15-08-section)の[画面17-21](#ch17-screen-verify-15-08)に示す書き込み可能 DC は、この既定のポリシーが適用されている例です。

次の表は、公開仕様が定めるおもなポリシーの既定値と、制限の意味です。既定値は、`lDAPAdminLimits` にそのポリシーの値がないときに使われる値です[[12]](#ch17-ref-12)。

|ポリシー|公開仕様の既定値|制限の意味|
|---|---|---|
|InitRecvTimeout|120秒|新しい接続で最初の要求を待つ時間|
|MaxConnections|5000|同時 LDAP 接続数（上限での切断相手の選び方は実装依存）|
|MaxConnIdleTime|900秒|アイドル状態の接続が切断されるまでの時間|
|MaxPageSize|1000オブジェクト|1回の検索結果で返すオブジェクトの数。超える結果にはページングが必要|
|MaxQueryDuration|120秒|1回の検索などに費やす時間。超えると `timeLimitExceeded`|
|MaxTempTableSize|10000行|検索の途中候補やソートに使う一時表の行数上限|
|MaxValRange|1,500個|1つの多値属性から1回の要求で得られる値の数|
|MinResultSets|3（Windows Server の LDAP サーバーの cookie 管理の資料では 4）|DC 全体のページング cookie プールサイズ（`MaxResultSetSize`）を判定し始める最小保持数|
|MaxResultSetsPerConn|10|1接続で保持するページング検索 cookie の上限数|
|MaxResultSetSize|262144バイト（256 KiB）|DC 全体で保持するページング検索 cookie の合計サイズ上限（超えると古い cookie から破棄）|
|MaxDirSyncDuration|60秒|DirSync の制御を使う検索1回に費やす時間|
|MaxPercentDirSyncRequests|100（%）|DirSync の制御を使う検索を同時に実行できる LDAP スレッドの割合|
|MaxNotificationPerConn|5|1接続で同時に登録できる変更通知の検索の数。超えると `adminLimitExceeded`（[2.10.4節](#ch17-application-design-0832ea5)）|
|MaxPoolThreads|4（プロセッサあたり）|ネットワークの入出力を待ち受けるスレッドの数。LDAP 要求を同時に処理するスレッドの数の上限も決まる|
|MaxDatagramRecv|4096バイト|DC が処理する UDP の要求の最大サイズ。超える要求は無視される|
|MaxBatchReturnMessages|1100|`LDAP_SERVER_BATCH_REQUEST_OID` の拡張操作で返せるメッセージの数|

表の値は仕様が定める既定値であり、個々の DC で実際に働いている値ではありません[[12]](#ch17-ref-12)[[52]](#ch17-ref-52)。実際の値は、管理者が `lDAPAdminLimits` に明示した値、その OS が対応するポリシーかどうか、更新プログラムで加わったポリシーかどうかによって変わります。また、Windows Server 2008 以降の DC は、`dSHeuristics` の18文字目（`fLDAPBypassUpperBoundsOnLimits`）が既定の `0` のとき、ポリシー値に実装依存の上限を設けており、設定値がその上限を超えると、設定値ではなく上限の値が使われます[[53]](#ch17-ref-53)。値を引き上げても効かないときは、この上限を疑います。特に `MaxActiveQueries` は Windows 2000 のポリシーで、Windows Server 2003 で対応が取り除かれたと仕様に書かれています[[12]](#ch17-ref-12)。そのため、`MaxActiveQueries=20` という値が残っていても、Windows Server 2025 の DC で同時に実行できる検索の数が20 に制限されるわけではありません。

実機で確かめる：[4.7.2 Default Query Policy の設定値と適用先を確認する](#ch17-screen-verify-15-08-section)

<a id="ch17-query-limits-6a14b4e" name="ch17-query-limits-6a14b4e"></a>

#### 3.3.4 要求の大きさ、一時表、メモリーの上限

ほかのポリシーも、返す件数とは別のものを制限しています。`MaxReceiveBuffer` と `MaxPreAuthReceiveBuffer` は、DC が受け付ける1つの要求の大きさ（バイト数）の上限で、前者は認証済みの接続に、後者は認証前の接続に使われます。既定値は `10,485,760` バイトと `262,144` バイトで、認証前の接続のほうがずっと小さいです。上限を超える要求を受け取ると、DC は接続を切ります[[12]](#ch17-ref-12)。

ページング検索の cookie プールは、`MinResultSets`（仕様既定値は `3`、cookie 管理の資料[[52]](#ch17-ref-52)では `4`）、`MaxResultSetsPerConn`（既定 `10`）、`MaxResultSetSize`（既定 `262,144` バイト）の3つで管理されます[[12]](#ch17-ref-12)[[52]](#ch17-ref-52)。DC 全体で保持している cookie 数が `MinResultSets` 未満の間はプール全体のバイト数（`MaxResultSetSize`）は検査されませんが、`MinResultSets` 以上の状態でプール合計が `MaxResultSetSize` を超えると、古い cookie から順に破棄されます。これとは別に、1接続あたりの保持数が `MaxResultSetsPerConn` を超えた場合も、保持中の結果セットが破棄されます[[52]](#ch17-ref-52)。cookie プールの上限到達を知る唯一の方法は、診断ログ `16 LDAP Interface Events` を `2` 以上に設定したときに Directory Service ログへ記録されるイベント `2898`（接続あたりの上限 `MaxResultSetsPerConn` 到達）と `2899`（DC 全体の `MaxResultSetSize` 超過）です[[52]](#ch17-ref-52)。`2898` が頻発する場合はアプリケーションの未解放検索を見直したうえで `MaxResultSetsPerConn`（たとえば `25`）の引き上げを、`2899` が出て DC のメモリーに十分な余裕がある場合は `MaxResultSetSize`（たとえば `250 MB` 以上）の引き上げを検討します[[52]](#ch17-ref-52)。また、`MaxTempTableSize` は検索の途中の結果を入れる一時表の行数の上限であり、最終的に返す件数の上限ではありません。

`ThreadMemoryLimit` や `SystemMemoryLimitPercent` について、仕様は、実装に依存するメモリーの割り当てと制限に関係するとしか書いておらず、既定値も定めていません[[12]](#ch17-ref-12)。ポリシーの名前が公開されていても、メモリーをどう割り当てるかの方式は公開されていないので、これらの値から計算式を推測して、DC が安全に扱える量を決めることはできません。

多数の OR を含む検索や、大量の結果のソートでは、DC は途中の候補を一時表などに保持しながら処理します。`MaxTempTableSize` はこの一時表の行数の上限で、`MaxResultSetSize` はページングの検索のために保持するデータの上限です[[12]](#ch17-ref-12)。これらを変えると、DC の CPU、メモリー、データベースへの負荷のかかり方が変わります。件数の上限だけを大きくしても、こうした途中の処理の負荷は減らないので、全件を一度に取れば安全ということにはなりません。

はっきりした等価の条件の検索を、あいまいな条件を多数並べた OR や NOT に置き換えると、インデックスで絞り込めなくなり、候補が大きく広がることがあります。性能の問題は、UI が本当に必要とする条件、インデックスの選択性、取得する属性の量、同時に送る要求の数を合わせて見直します。クエリポリシーを緩めるのは、検索の設計を改善した後に、それでも必要な場合に行う管理上の変更です（[3.3.2節](#ch17-query-limits-b8cdd1b)）。

<a id="ch17-query-limits-99721b2" name="ch17-query-limits-99721b2"></a>

#### 3.3.5 接続の寿命と複数あるタイムアウト

検索が時間切れになる仕組みは1つではありません。クライアントが応答を待つ時間、クエリポリシーの `MaxQueryDuration`（既定120秒）、ネットワークでの TCP の切断、接続のアイドル時間の上限（`MaxConnIdleTime`、既定900秒）は、それぞれ別のタイマーです。クライアントが待つのをやめても、サーバーは要求を受け取って処理を続けていることがあります。そのため、時間切れのたびにすぐ再試行すると、サーバーでは前の検索と新しい検索が重なり、負荷がさらに増えます。検索を打ち切り得る4つのタイマーと、それぞれを制御する側を[図17-42](#figure-17-directory-search-42)に示します。

<a id="figure-17-directory-search-42" name="figure-17-directory-search-42"></a>

![図17-42 検索が時間切れになる4つのタイマー](../images/17-directory-search-42.png)

**図17-42**　検索が時間切れになる4つのタイマー

[図17-42](#figure-17-directory-search-42)のとおり、LDAP 検索のタイムアウトにはクライアント側の待ち時間、ネットワーク経路上の TCP 切断、そして DC 側のクエリポリシーによる `MaxQueryDuration`（1回の検索時間の上限）と `MaxConnIdleTime`（アイドル接続の切断までの時間）の4つが関わります。クエリポリシーの数値は既定値であり、DC に適用されているポリシーによって変わります（[3.3.3節](#ch17-query-limits-d43e7be)）。制御する側が別々であるため、クライアントが応答待ちをやめても、DC 側での検索処理が同時に終わるとは限りません。

DC は、アイドル状態が `MaxConnIdleTime`（既定900秒）を超えた接続を切ります[[12]](#ch17-ref-12)。接続プールを持つアプリケーションが、DC に切られた接続をそのまま使おうとすると、エラーになります。一度成功した TCP の接続がいつまでも使えると考えず、接続し直し、バインドし直し、検索をやり直す処理を用意しておいてください。

接続し直した後にバインドを忘れると、その接続では匿名のまま検索することになり、以前と同じ権限で検索しているつもりでも、見える範囲が違ってしまいます。ページングの cookie や VLV の contextID は、元の接続について DC の中に保持された状態を指すので、新しい接続にそのまま持ち越して続きが得られるとは限りません（[3.4.5節](#ch17-search-controls-a229636)、[2.9.3節](#ch17-paging-and-range-0ff50e2)）。また、接続が切れたことを、結果が0件だったことと同じに扱うと、[2.10.5節](#ch17-application-design-ff92a67)で述べる誤りにつながります。

Abandon は進行中の操作の中止をサーバーに求める要求であり、サーバー側からの応答は定義されていません。中止要求の到着前に送信されたエントリーがすでにクライアントへ届いていることもあるため、結果がどこまで返ったかは不定になります。Unbind は名前に反してバインドの取り消しではなく接続の終了を伝える無応答の要求です。アプリケーションが結果のハンドルを解放しないまま接続を持ち続けると、ページングの途中状態や接続枠といったサーバーリソースが残り続けます（[2.9.4節](#ch17-paging-and-range-2d71531)）。

<a id="ch17-query-limits-0e2e882" name="ch17-query-limits-0e2e882"></a>

#### 3.3.6 クライアント側の表示件数の上限

ユーザー構成の「Active Directory 検索の最大サイズ」ポリシーは、現在の Windows でも、Active Directory ユーザーとコンピューターなど標準の UI が表示するオブジェクトの数を決めます。未設定のときの上限は10,000件です[[58]](#ch17-ref-58)。クライアント側の表示の上限であり、DC の `MaxPageSize` や、LDAP を使うアプリケーションの動作は変えません。多数の件数を取得する方法は[2.9節](#ch17-paging-and-range)で述べています。

<a id="ch17-search-controls" name="ch17-search-controls"></a>

### 3.4 ソート、VLV、ASQ、削除済みオブジェクトの検索

前提：[2.3 検索の要求と応答の構造](#ch17-search-messages)、[2.9 ページングと range retrieval](#ch17-paging-and-range)

ページングのほかにも、検索の動作を変える制御があります。結果を並べ替えるサーバー側ソート、並べ替えた結果の一部だけを取り出す VLV、属性が指すオブジェクトを検索の範囲にする ASQ、通常の検索には現れない削除済みオブジェクトを対象に含める制御です。どの制御にも、制御を付けたことと、その制御が成功したことを分けて確かめる必要がある、という共通点があります。

<a id="ch17-search-controls-2b06c96" name="ch17-search-controls-2b06c96"></a>

#### 3.4.1 サーバー側ソート

サーバー側ソートは結果の並べ替えをサーバーに要求する制御であり、クライアントが受け取ったページを手元で並べ替える処理ではありません。サーバーは並べ替えた結果を返すとともに、ソートが成功したかどうかを応答の制御で知らせます。並べ替えはサーバーにとって負荷の大きい処理でもあり、件数が多いと時間とメモリーを大きく消費します。

サーバー側ソートでは、クライアントが `LDAP_SERVER_SORT_OID` の制御で並べ替えの指定を送り、サーバーは `LDAP_SERVER_RESP_SORT_OID` の応答の制御を付けて結果を返します。AD の DC が一度に並べ替えられるのは1つの属性だけなので、SQL の `ORDER BY` のように複数の列を順に指定することはできず、ソートキーの一覧（SortKeyList）には1つのキーだけを入れます[[18]](#ch17-ref-18)。2つ目以降の順序が必要なら、受け取った後にクライアントで並べ替えることになります。

ソートキーは、並べ替える属性（attributeType）、並べ替えの規則（orderingRule）、逆順にするか（reverseOrder）を持ちます。Windows Server 2003 以降の DC は [MS-ADTS] 3.1.1.3.4.1.13 に定義された言語ごとの OID による並べ替え規則に対応しており、日本語の規則は `1.2.840.113556.1.4.1538` です[[18]](#ch17-ref-18)。規則を指定しない場合、DC は英語（米国）の並べ順を使います[[18]](#ch17-ref-18)。Windows の UI の言語や利用者の地域の設定に合わせて並べ替えられるわけではないので、日本語の住所録を日本語の順序で表示したいなら、日本語の規則を明示してください。並び順を確かめるときは、使った規則の OID と対象の属性を記録しておいてください。

ソートの応答の制御には、並べ替えが成功したかどうかの結果が入るので、検索の最終結果とは別に確かめてください。critical にしていないソートは、並べ替えに失敗しても、検索の最終結果は成功のまま、並べ替えていない順でオブジェクトが返ります。この順序を正しい並びだと思って番号を付けたり、ページの区切りや VLV（[3.4.3節](#ch17-search-controls-daea641)）の位置に使ったりすると、表示が崩れます。並び順が必ず必要なら、ソートの制御を critical にするか、応答の制御を確かめて失敗を検出します。

Windows Server 2008 以降の DC には、読みの属性で並べる phonetic display name sort という特別な並べ替えもあります。ソートキーの属性に `msDS-PhoneticDisplayName;extended` を指定すると使われますが、次の5つの条件がすべて必要です。

- 並べ替えの規則が日本語であること
- VLV の制御を付けていること
- GC のポート（3268か3269）に送ること
- スコープが subtree で、ベース DN が空であること
- フィルターが `(&(showInAddressBook=X)(displayName=*))` の形であること（X はアドレス帳のコンテナーの DN）

どれかが欠けると、DC は unwillingToPerform のエラーを返します。読みの属性に値がないオブジェクトは、`displayName` の値を読みとみなして並べられます[[18]](#ch17-ref-18)。このように、この並べ替えは住所録のための専用の機能であり、通常の LDAP の検索で使えるものではありません。

<a id="ch17-search-controls-105c8b4" name="ch17-search-controls-105c8b4"></a>

#### 3.4.2 ソートとページングの組み合わせ

並べ替えるには、サーバーはまず条件に一致するすべてのオブジェクトを集め、それを並べ替えなければなりません。ページングで1回に返す件数を減らしても、最初のページを返す前に全体を並べ替える処理は必要です。大きな結果をソートしながらページングすると応答が遅くなるのは、この並べ替えの処理のためです。変更の追跡のような全件を扱う処理では、サーバー側ソートは一般に使わないほうがよいとされています[[40]](#ch17-ref-40)。

大量の結果で最初のページだけが特に遅いなら、この並べ替えの処理が原因と考えられます。ページサイズを小さくしても、全体を並べ替える負荷は軽くなりません。

クライアントが受け取ったページの中だけを並べ替えても、ページをまたいだ全体の順序にはなりません。50件ずつの各ページがアルファベット順に見えても、全ユーザーがアルファベット順に並んでいるとは限りません。全体の順序が必要なら、サーバー側ソートを使って応答の制御で並べ替えの成功を確かめるか（[3.4.1節](#ch17-search-controls-2b06c96)）、すべてのページを受け取ってからクライアントで並べ替えます。

<a id="ch17-search-controls-daea641" name="ch17-search-controls-daea641"></a>

#### 3.4.3 VLV による窓の取得

VLV（Virtual List View）は、ソートした結果の中の特定の位置の前後だけを取り出す制御です。名前順の一覧で「800番目から5件」や「`S` で始まる名前のあたり」を表示するといった、スクロールする UI のために使います。全件を最初から順に読むページングとは目的が違うので、全件を書き出す処理に VLV を使っても有利にはなりません。VLV はソートの制御（`LDAP_SERVER_SORT_OID`）と組み合わせて使うので、サーバーがソートと VLV の両方に対応している必要があります[[19]](#ch17-ref-19)。

VLV では、クライアントがソートした結果の中の目標の位置（ターゲット）を指定し、サーバーはその前後の決まった件数だけを返します。要求には、ターゲットの前に何件返すか（beforeCount）、後に何件返すか（afterCount）、ターゲットの指定（位置で指定する byoffset か、値で指定する greaterThanOrEqual）と、前回の応答で受け取った contextID を入れます。VLV がソート済みの結果から特定の「窓」だけを切り出す仕組みを[図17-43](#figure-17-directory-search-35)に示します。

<a id="figure-17-directory-search-35" name="figure-17-directory-search-35"></a>

![図17-43 VLV が取り出す窓](../images/17-directory-search-35.png)

**図17-43**　VLV が取り出す窓

[図17-43](#figure-17-directory-search-35)のように、`cn` の降順に並べた1,600件のうち801番目をターゲットに指定し、前に0件・後に4件を要求すると、該当する5件だけが返され、先頭側の800件と末尾側の795件は転送されません。クライアントは要求にターゲット位置や前後の件数と `contextID` を指定し、DC は応答で総件数や新しい `contextID` などを返します。[4.9.1節](#ch17-screen-verify-15-11-section)の[画面17-24](#ch17-screen-verify-15-11)は、この条件を実際に実行した結果です。

前後の件数は、ソートキーの属性の並び順で数えられ、データベースに格納された順や DN の順ではありません。また、ソートキーの属性に値がないオブジェクトは、VLV では返されません[[19]](#ch17-ref-19)。そのため、VLV で表示できる件数を、通常の検索で一致する件数と同じだと考えると、キーの属性が設定されていないオブジェクトを見落とします。

VLV の検索を速くするための専用のインデックスもあります。ソートキーに使う属性の `searchFlags` にビット `64`（`0x40`）を立てると、Windows Server 2008 以降の DC は、その属性の VLV 検索の性能を上げるインデックスを作ります[[46]](#ch17-ref-46)（[3.7節](#ch17-values)）。

実機で確かめる：[4.9.1 VLV で取得するソート順の一部分を確認する](#ch17-screen-verify-15-11-section)

<a id="ch17-search-controls-9ece8c1" name="ch17-search-controls-9ece8c1"></a>

#### 3.4.4 VLV のターゲットの指定

byoffset では、オフセット（offset）と、クライアントが見積もった全体の件数（contentCount）で、ターゲットの位置を表します。サーバーは、自分が見積もった全体の件数に offset÷contentCount の比を掛けて、ターゲットの位置を決めます[[19]](#ch17-ref-19)。つまり、オフセットは全体に対する割合で位置を表すもので、特定のオブジェクトを指す固定の番号ではありません。

仕様では、オフセットが1なら先頭、contentCount と同じなら最後のオブジェクトがターゲットになります。contentCount を0にするとサーバーの見積もりを使うことになり、オフセットはそのまま先頭からの位置として扱われます。contentCount が0でないのにオフセットを0にすると、offsetRangeError になります[[19]](#ch17-ref-19)。スクロールバーの位置からオフセットを計算する UI では、サーバーの見積もる件数がオブジェクトの追加や削除で変わると、同じスクロールの位置でも別の部分が表示されることになります。

greaterThanOrEqual では、ソートキーの値が指定した値以上になる最初のオブジェクトがターゲットになります。逆順（reverseOrder）のソートでは、指定した値以下になる最初のオブジェクトがターゲットになります[[19]](#ch17-ref-19)。名前の頭文字を押すとその位置へ移る UI などに使えますが、指定した値と完全に一致するオブジェクトを探す検索ではありません。一致するものがなければ、その次の値を持つオブジェクトがターゲットになります。

同じソートキーの値を持つオブジェクトが複数あると、位置だけでは区別しにくいです。さらに、オブジェクトの追加、削除、名前の変更で、結果の集合も順序も変わるので、次に表示したとき同じ位置に同じ人がいるとは限りません。そのため、VLV での位置をオブジェクトを識別する値として保存することはできず、オブジェクトを指すには GUID のような識別子を使います。

<a id="ch17-search-controls-a229636" name="ch17-search-controls-a229636"></a>

#### 3.4.5 VLV の contextID と応答

contextID は、同じ DC に同じ接続で同じ一覧を続けて要求するときに、サーバーの処理を効率化するための値で、中身は公開されていません。contextID を付けなくても結果は変わらず、影響するのは性能だけです。ただし、contextID はそれを返した DC でだけ有効で、無効な contextID を付けると、VLV の制御そのものが無視されます[[19]](#ch17-ref-19)。そのため、別の DC に切り替えた後で古い contextID を送ると、VLV のない普通の検索として処理されることがあります。クライアントは、応答に VLV の制御が期待どおり付いているかを確かめる必要があります。

VLV の応答の制御には、ターゲットの位置（targetPosition）、サーバーが見積もった全体の件数（contentCount）、VLV の処理の結果（virtualListViewResult）、次の要求に使う contextID（contextIDServer）が入ります。virtualListViewResult に入る sortControlMissing（ソートの制御がない）、offsetRangeError、timeLimitExceeded、adminLimitExceeded などは、VLV の処理そのものの結果です[[19]](#ch17-ref-19)。エントリーが返ったことだけで VLV が成功したと判断せず、この値を確かめてください。また、contentCount は見積もりなので、正確な件数を数える用途には使えず、VLV は全件を書き出す用途にも向きません（[3.4.3節](#ch17-search-controls-daea641)）。

<a id="ch17-search-controls-962bbe9" name="ch17-search-controls-962bbe9"></a>

#### 3.4.6 ASQ による関連先の検索

ASQ（Attribute Scoped Query）は、1つのオブジェクトの DN 値の属性（`member` など）が指しているオブジェクトの集合を、検索の範囲にする制御です。たとえば、グループの `member` を指定すれば、メンバーがどの OU にいても、そのメンバーだけを対象にフィルターを評価できます。DN の階層で範囲を決める通常の subtree 検索では、こうした範囲は指定できません。ただし、ASQ がたどるのは指定した属性の1段だけで、入れ子のグループのメンバーまで再帰的に展開するわけではありません。

ASQ の制御を付けた検索では、ベース DN のオブジェクトやその下のオブジェクトではなく、ベース DN のオブジェクトが持つ Object(DS-DN)の構文の属性が指すオブジェクトの集合が、検索の対象になります。スコープは base でなければならず、制御の sourceAttribute に、範囲にする属性の LDAP 表示名を指定します[[20]](#ch17-ref-20)。

たとえば、グループ G の `member` が A、B、C を指している場合、ベース DN を G、スコープを base、ASQ の sourceAttribute を `member` にすると、フィルターは G 自身ではなく、A、B、C に対して評価されます。要求した属性も、A、B、C のうちフィルターに一致したものから返ります[[20]](#ch17-ref-20)。ASQ がどのオブジェクトを検索対象とするかを具体例で[図17-44](#figure-17-directory-search-36)に示します。

<a id="figure-17-directory-search-36" name="figure-17-directory-search-36"></a>

![図17-44 ASQ の検索範囲](../images/17-directory-search-36.png)

**図17-44**　ASQ の検索範囲

[図17-44](#figure-17-directory-search-36)では、ベース DN にグループ `G-Parent`、スコープに base、sourceAttribute に `member` を指定すると、`member` が直接指す Aoi と `G-Child` の2件が検索対象になります（[4.9.2節](#ch17-screen-verify-15-12-section)の[画面17-25](#ch17-screen-verify-15-12)と同じ例です）。フィルターはこの2件に対して評価されるため、`(objectClass=*)` なら2件、`(objectClass=user)` なら Aoi の1件だけが返ります。`G-Child` のメンバーである Ren は、`member` を1段しかたどらないため対象には入りません。

ASQ の応答の制御には処理の結果が入ります。sourceAttribute が DN の構文でなければ invalidAttributeSyntax、スコープが base でなければ unwillingToPerform になります。sourceAttribute が指すオブジェクトの一部がその DC にない場合は、DC にあるオブジェクトだけの結果が返り、応答の制御は affectsMultipleDSAs になります[[20]](#ch17-ref-20)。ASQ は、DC にないオブジェクトを求めてほかの DC まで自動で検索するわけではないので、この値を確かめないと、一部のメンバーが抜けた結果を全員だと思い込むことになります（[2.10.6節](#ch17-application-design-99d9645)）。

ASQ にソートと VLV を組み合わせれば、メンバーの多いグループから、名前順の一覧の一部だけを表示する、といった使い方ができます。これは `member` の range retrieval（[2.9.5節](#ch17-paging-and-range-b6664af)）とは目的が違います。range retrieval が返すのは `member` の値である DN そのものだけで、メンバーの氏名などを知るには、DN ごとに追加の要求が要ります。ASQ は、DN が指す先のオブジェクトにフィルターを適用し、その属性を返します。DN の一覧だけでよいなら range retrieval、メンバーの属性を条件にしたり表示したりするなら ASQ、というように、必要なデータと表示の方法で選んでください。

ASQ は入れ子のグループを展開しません。G のメンバーに別のグループ H が入っていれば、候補になるのは H 自身であり、H のメンバーは含まれません（[画面17-25](#ch17-screen-verify-15-12)の `G-Child` と同じです）。入れ子を含めた所属で判定する必要がある場合は、リンクの連鎖をたどる照合規則（[2.4.2節](#ch17-filter-evaluation-f8d5940)）を使った検索や、アプリケーションでの展開を、別に設計してください（[2.10.3節](#ch17-application-design-896f3c6)）。

実機で確かめる：[4.9.2 ASQ によるグループメンバーの検索を確認する](#ch17-screen-verify-15-12-section)

<a id="ch17-search-controls-821465f" name="ch17-search-controls-821465f"></a>

#### 3.4.7 削除済みオブジェクトの状態

AD でオブジェクトを削除しても、すぐには消えません。削除したことをほかの DC に複製で伝える必要があるので、オブジェクトは削除後のオブジェクトとして一定の期間残ります。Recycle Bin が有効なら、削除したオブジェクトはまず属性を残した削除済みオブジェクト（deleted-object）になり、その保持期間が過ぎると、ほとんどの属性を失ったリサイクル済みオブジェクト（recycled-object）になります。Recycle Bin が無効なら、削除するとすぐに、限られた属性だけを残した tombstone になります。どの状態にあるかで、残る属性と元に戻せるかどうかが違います（[第27章](27-recovery-recycle-bin.md#ch27-deleted-object-states)）。どの状態のオブジェクトも、通常の検索には現れません。

削除後のオブジェクトは、NC ごとの `CN=Deleted Objects` のコンテナーに移され、残る属性や保持期間は、NC と削除の状態によって決まります。元の DN をベース DN にした base の検索が失敗しても、そのオブジェクトがディレクトリから完全に消えたとは限りません。名前と場所が変わっただけで、同じ `objectGUID` のオブジェクトが削除後のオブジェクトとして残っていることがあります（[画面17-26b](#ch17-screen-verify-15-13-b)）。復元を考えるときは、GUID で対象を特定し、いまどの削除の状態にあるかを読んでください。

<a id="ch17-search-controls-8875055" name="ch17-search-controls-8875055"></a>

#### 3.4.8 Show Deleted と Show Recycled の制御

削除後のオブジェクトを探すには、Show Deleted などの制御を付け、そのパーティションの削除済みオブジェクトのコンテナー（`CN=Deleted Objects`）を範囲に含め、それを読む権限を持つ主体で検索してください。Recycle Bin が有効かどうかによって、削除後に残る属性と、元の状態に戻せるかどうかが違います（[第27章](27-recovery-recycle-bin.md#ch27-deleted-object-states)）。また、削除されたオブジェクトは、多くの場合、名前が変わって削除済みのコンテナーへ移されるので、元の DN をベース DN にして検索しても見つかりません。[[2]](#ch17-ref-2)

`LDAP_SERVER_SHOW_DELETED_OID` の制御を付けると、`deleted-object` と `tombstone` が検索の対象になりますが、`recycled-object` は含まれません。`LDAP_SERVER_SHOW_RECYCLED_OID` の制御なら、その3つすべてが対象になります[[23]](#ch17-ref-23)。名前は似ていますが、見える範囲の違う別の制御です。削除後オブジェクトの状態遷移と、各制御で見える範囲の違いを[図17-45](#figure-17-directory-search-37)に示します。

<a id="figure-17-directory-search-37" name="figure-17-directory-search-37"></a>

![図17-45 削除の状態と、検索で見える範囲](../images/17-directory-search-37.png)

**図17-45**　削除の状態と、検索で見える範囲

[図17-45](#figure-17-directory-search-37)のように、`Show Deleted` の制御を付けた場合に検索対象となるのは `deleted-object` と `tombstone` までであり、保持期間の経過後に `deleted-object` から移行した `recycled-object` まで含めるには `Show Recycled` の制御が必要です。どちらの制御も付けない通常の検索では、これらはいずれも結果に現れません。また、制御を付けるだけでなく、Deleted Objects コンテナーを含めるベース DN の指定と読み取り権限の2つの条件も満たしてください。

これらの制御は値を持たず、付けるだけで、削除後のオブジェクトも操作の対象に含めるという意味になります[[23]](#ch17-ref-23)。ただし、削除後のオブジェクトを読む権限や復元する権限は、制御とは別に必要です。また、返る属性は、そのオブジェクトの削除の状態で実際に残っている値だけです。

実機で確かめる：[4.9.3 削除済みユーザーの表示と検索の制御を確認する](#ch17-screen-verify-15-13-a-section)

<a id="ch17-search-controls-4801aa0" name="ch17-search-controls-4801aa0"></a>

#### 3.4.9 削除後に残る属性と検索の負荷

削除後にどの属性が残るかは、属性の `searchFlags` の削除時の保持のビット（fPRESERVEONDELETE）や `systemFlags`、削除の状態によって決まり、例外もあります。仕様は、このビットを付けても残らない属性やリンクがあることを記しています[[22]](#ch17-ref-22)。そのため、ビットを1つ付ければ、パスワードやグループの所属まで削除前と同じまま保存される、というわけではありません。グループの所属のようなリンクの値の扱いは、Recycle Bin が有効かどうかでも変わります（[第27章](27-recovery-recycle-bin.md#ch27-link-recovery)）。また、削除後のオブジェクトでは通常の back リンクの確認なども有効なオブジェクトと同じには使えないため、削除後に残る属性は限られている前提で設計してください。

[3.2.3節](#ch17-search-plans-3b50195)で述べたように、tuple インデックスが、有効なオブジェクトの検索を速くしていても、削除後のオブジェクトの検索で同じ速さが出るとは限りません。大量の削除後のオブジェクトがあるコンテナーを、広い部分一致の条件で調べると、DC に大きな負荷がかかるおそれがあります。範囲を `CN=Deleted Objects` に限り、`isDeleted=TRUE` のような条件と必要な属性だけを指定し、検索の統計で負荷を確かめてください。

実機で確かめる：[4.9.4 サーバー側ソートの応答制御と IsCritical の有無による差を確認する](#ch17-observe-server-sort)

<a id="ch17-connection-bind-94a8ecf" name="ch17-connection-bind-94a8ecf"></a>

### 3.5 署名、暗号化、チャネルバインディングと Windows Server 2025 の既定

前提：[2.5 接続とバインド](#ch17-connection-bind)

Windows Server 2025 の新規展開では、LDAP の署名が必須になり、署名のない SASL バインドと TLS なしの simple bind は拒否されます[[10]](#ch17-ref-10)。また、暗号化されていない接続では、機密属性の値が検索結果から外れ、イベント 3079 が記録されます（[2.8.2節](#ch17-search-visibility-5317d18)）[[38]](#ch17-ref-38)。機密属性の値を設定する変更や、機密属性の値を持つオブジェクトの追加も、暗号化されていない接続ではエラー（`insufficientAccessRights`）になり、DC はそれぞれイベント 3080、3081 を記録します[[38]](#ch17-ref-38)。署名、暗号化（sealing）、TLS、チャネルバインディングは別の機能です（[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)、OS ごとの既定は[第18章 3.1節](18-ldap-security.md#ch18-server-defaults)）。

署名、sealing、TLS、チャネルバインディングの4つの違いを[図17-46](#figure-17-directory-search-22)に示します。

<a id="figure-17-directory-search-22" name="figure-17-directory-search-22"></a>

![図17-46 署名・暗号化・TLS・チャネルバインディング](../images/17-directory-search-22.png)

**図17-46**　署名・暗号化・TLS・チャネルバインディング

[図17-46](#figure-17-directory-search-22)からわかるとおり、これら4つの仕組みは守る対象がそれぞれ異なります。署名が保証するのは改ざんの検出と送信元の真正性までであり、通信内容自体は経路上で読めます。内容を秘匿するのは SASL の暗号化（sealing）か TLS であり、チャネルバインディングは TLS の通信路とその上の認証を結び付けることで認証の中継を防ぎます。

389番への接続にも、保護されたものがあります。TLS を使わない SASL でも、署名や暗号化（sealing）で保護されていれば署名必須の要件を満たして接続でき、StartTLS も389番で開始できます[[8]](#ch17-ref-8)[[10]](#ch17-ref-10)。ポートの番号だけでは保護の有無は判断できません。一方、SASL を使っていても署名を行わない古いクライアントでは、TCP の接続は成功するのにバインドが拒否されます。この場合、問題はフィルターではなく接続の保護にあります。署名を行わないクライアントの特定には、イベント 2889 を使います（[第18章 2.8.1節](18-ldap-security.md#ch18-audit-events)）。

さらに、Windows Server 2025 の DC は、暗号化していない接続で機密属性を検索されると、検索自体はエラーにせずその属性の値だけを結果から外します[[38]](#ch17-ref-38)。それまで読めていた属性が新しい DC で読めなくなったときは、ACL だけでなく、接続が暗号化されているかも調べてください（[2.8.2節](#ch17-search-visibility-5317d18)）[[9]](#ch17-ref-9)。

実機で確かめる：[4.12 クライアント端末の LDAP 保護設定と署名のみの LDAP 検索通信を確認する](#ch17-observe-ldap-sign-only-pktmon)

<a id="ch17-connection-bind-339d0b7" name="ch17-connection-bind-339d0b7"></a>

### 3.6 アップグレードした DC とバージョンの違うクライアント

前提：[2.5 接続とバインド](#ch17-connection-bind)

1つのフォレストに古いバージョンの DC と Windows Server 2025 の DC が混在する場合、署名の要件は DC ごとの展開経緯やポリシーで決まるため（[第18章 3.1節](18-ldap-security.md#ch18-server-defaults)）、接続した DC によってバインドが拒否されたり、暗号化されていない接続で機密属性が外れたりすることがあります。機能レベルが同じ2016 でも、LDAP の保護の既定が同じとは限りません（[第23章](23-functional-levels.md#ch23-mixed-environments)）。新しい DC に移行するときは、検索を行うアプリケーションごとに、接続先、使うライブラリ、どの保護を要求しているかを記録しておくと、拒否や属性欠落が起きたときに原因を追いやすいです。

#### 3.6.1 検索の上限とバージョン

Windows Server 2025 の32KB のページに対応したデータベース（[第4章](04-database-32k-pages.md#ch04-page-size-limits)）は、格納できる量にかかわる機能であり、`MaxPageSize` や `MaxValRange` の上限をなくすものではありません。大きなオブジェクトを保存できるようになっても、LDAP で1回に返せる量、時間や接続のリソースの上限、属性の構文、アクセスの判定はそのまま残ります。

フォレストの機能レベル、DC の OS のバージョン、スキーマ、クエリポリシー、LDAP の保護の要件もそれぞれ別に決まります。検索の結果を後から再現するには、環境のバージョンと構成の記録を、検索の要求と応答の記録と対応付けておいてください。そうしておけば、新しい DC に移ったときに起きた問題が、接続の拒否によるものか、保持する属性やインデックスの違いによるものかを区別できます。

クライアント側の実装も、Windows のネイティブ API、.NET の `DirectorySearcher` や `System.DirectoryServices.Protocols`、Java や Python の LDAP ライブラリ、PowerShell が経由する ADWS（TCP 9389）など、使う経路が異なります。署名、暗号化、TLS 検証、リフェラル自動追跡、ページングや range retrieval の既定値はライブラリごとに異なるため、実際に使う API の接続条件を明示して確認してください（[2.1.2節](#ch17-search-workflow-8be24f5)）。

<a id="ch17-values" name="ch17-values"></a>

### 3.7 設定値・既定値・上限の一覧

前提：[2.1 検索の全体像と構成要素](#ch17-search-workflow)〜[2.11 候補の選択とアクセスしたエントリ数](#ch17-search-plans-ac97b93)

本章で扱った LDAP のポート、クエリポリシー、cookie プール、`searchFlags` のビット、主な照合規則・制御 OID、および Windows Server 2025 における保護と診断の既定値を次の表にまとめます。

| 項目 | 設定場所・識別子 | 既定値・仕様値 | 意味・注意点 | 実機で確かめる節 |
|---|---|---|---|---|
| 通常の LDAP / LDAPS ポート | TCP `389` / `636` | `389`（平文・SASL 署名/暗号化・StartTLS）、`636`（TLS） | DC が保持する完全レプリカを対象にする。UDP `389` は DC Locator の LDAP ping 用 | [2.1.4節](#ch17-observe-adws-vs-ldap-listeners)、[4.12節](#ch17-observe-ldap-sign-only-pktmon) |
| GC の LDAP / LDAPS ポート | TCP `3268` / `3269` | `3268`（SASL 保護など）、`3269`（TLS） | フォレスト全体の部分属性セット（PAS）を対象にする | [2.1.4節](#ch17-observe-adws-vs-ldap-listeners) |
| AD Web Services ポート | TCP `9389` | `ADWS` サービス | PowerShell の ActiveDirectory モジュールが接続する経路 | [2.1.4節](#ch17-observe-adws-vs-ldap-listeners) |
| 1ページ・ページングなしの返却上限 | `lDAPAdminLimits`: `MaxPageSize` | `1,000` オブジェクト | ページングなしの検索の返却上限（超過時は `sizeLimitExceeded`）。超える取得にはページングを使う | [4.7.1節](#ch17-screen-verify-15-06-a-section)、[4.7.2節](#ch17-screen-verify-15-08-section)、[4.8.2節](#ch17-observe-paging-range) |
| 多値属性の1回あたり返却上限 | `lDAPAdminLimits`: `MaxValRange` | `1,500` 値 | 超える場合は `;range=0-1499` のように範囲付き属性名で分割取得する | [4.8.1節](#ch17-screen-verify-15-09-section)、[4.8.2節](#ch17-observe-paging-range) |
| 検索時間・接続待機の上限 | `MaxQueryDuration` / `InitRecvTimeout` / `MaxConnIdleTime` | `120` 秒 / `120` 秒 / `900` 秒 | 検索の実行時間、初回要求待ち、アイドル接続の切断時間 | [4.7.2節](#ch17-screen-verify-15-08-section) |
| 同時接続・一時表の上限 | `MaxConnections` / `MaxTempTableSize` | `5,000` 接続 / `10,000` 行 | DC あたりの同時 LDAP 接続数と、途中候補やソートに使う一時表の行数 | [4.7.2節](#ch17-screen-verify-15-08-section) |
| 受信バッファー上限 | `MaxReceiveBuffer` / `MaxPreAuthReceiveBuffer` | `10,485,760` バイト / `262,144` バイト | 認証後（10 MiB）と認証前（256 KiB）の1要求サイズ上限。超過時は切断される | [4.7.2節](#ch17-screen-verify-15-08-section) |
| ページング cookie プール上限 | `MinResultSets` / `MaxResultSetsPerConn` / `MaxResultSetSize` | `3`（cookie 管理の資料では `4`） / `10`（1接続） / `262,144` バイト | `MaxResultSetSize` 超過時は古い cookie から破棄され、`MaxResultSetsPerConn` 超過時も結果セットが破棄される。破棄済み cookie の再送は `00000057` エラーになる | [4.7.2節](#ch17-screen-verify-15-08-section)、[4.8.2節](#ch17-observe-paging-range) |
| DirSync 実行時間上限 | `lDAPAdminLimits`: `MaxDirSyncDuration` | `60` 秒 | DirSync 検索1回あたりの処理時間上限 | [2.10.13節](#ch17-observe-per-dc-usn-values) |
| DirSync の同時実行・変更通知・バッチ要求の上限 | `MaxPercentDirSyncRequests` / `MaxNotificationPerConn` / `MaxBatchReturnMessages` | `100` % / `5`（1接続） / `1,100` メッセージ | DirSync を同時に実行できる LDAP スレッドの割合、1接続で同時に登録できる変更通知の検索の数（超えると `adminLimitExceeded`）、バッチ要求の拡張操作で返せるメッセージの数[[12]](#ch17-ref-12) | [4.7.2節](#ch17-screen-verify-15-08-section)（`MaxNotificationPerConn`） |
| スレッド数・UDP 要求の上限 | `MaxPoolThreads` / `MaxDatagramRecv` | `4`（プロセッサあたり） / `4,096` バイト | 入出力を待ち受けて LDAP 要求を同時に処理するスレッドの数と、DC が処理する UDP の要求の最大サイズ（超える要求は無視される）[[12]](#ch17-ref-12) | [4.7.2節](#ch17-screen-verify-15-08-section) |
| `searchFlags` の主なビット | `attributeSchema.searchFlags` | `1`（属性インデックス）、`2`（コンテナーインデックス）、`4`（ANR）、`8`（削除時保持）、`16`（コピー）、`32`（tuple インデックス）、`64`（VLV インデックス）、`128`（機密）、`512`（RODC 除外）、`2048`（`fBASEONLY`） | ビット演算（`-bor` / `-band`）で目的のビットだけを変更する | [4.4.3節](#ch17-observe-anr-schema)、[4.6.2節](#ch17-observe-tuple-index)、[2.8.5節](#ch17-observe-confidential-3079)、[3.2.6節](#ch17-observe-container-index-searchflags) |
| ビット比較・入れ子照合規則 | 拡張一致 OID | `1.2.840.113556.1.4.803`（AND）、`804`（OR）、`1941`（入れ子連鎖） | `属性名:OID:=値` の形式で指定する | [4.4.2節](#ch17-observe-category-grouptype)、[4.10節](#ch17-observe-tokengroups-1941) |
| 日本語のソート規則 OID | `SortRequestControl` の `orderingRule` | `1.2.840.113556.1.4.1538` | 省略時は英語（米国）の順序になる | [4.9.4節](#ch17-observe-server-sort) |
| 主な検索制御 OID | `supportedControl` | ページング `...319`、ソート `...473`、VLV `2.16.840.1.113730.3.4.9`、ASQ `...1504`、DirSync `...841`、変更通知 `...528`、Show Deleted `...417`、Show Recycled `...2064`、SD Flags `...801`、Search Stats `...970` | 省略表記 `...` は `1.2.840.113556.1.4.` を表す | [4.9節](#ch17-observe-search-controls)、[4.11節](#ch17-observe-deny-lc-hidden)、[2.3.7節](#ch17-observe-vlv-sort-paged-controls) |
| fast bind の拡張操作 OID | `supportedExtension` | `1.2.840.113556.1.4.1781`（`LDAP_SERVER_FAST_BIND_OID`） | 資格情報の検証だけを行う接続のモードを有効にする[[57]](#ch17-ref-57) | — |
| イベント `1644` の記録条件 | `NTDS\Diagnostics\15 Field Engineering` と `NTDS\Parameters` | レベル既定 `0`（記録時は `5`）。しきい値既定：高負荷の判定 `10,000` エントリ、非効率の判定 `1,000` エントリ、検索時間 `30,000` ms | 調査期間中だけ変更し、終了後はレベル `0` へ戻してしきい値レジストリを削除する | [4.13.2節](#ch17-diagnosis-a0398b7) |
| LDAP インターフェイス診断 | `NTDS\Diagnostics\16 LDAP Interface Events` | 既定 `0`（`2` 以上で詳細記録） | `2` で署名なしバインド（`2889`）や cookie プール上限到達（`2898`・`2899`）を記録する | [4.13.2節](#ch17-diagnosis-a0398b7) |
| Windows Server 2025 の接続保護既定 | DC およびクライアントの LDAP 設定 | 新規 DC：署名必須・チャネルバインディング `When supported`、クライアント：`ldapclientintegrity=1`・`ldapclientconfidentiality=1` | 非暗号化接続での機密属性検索は値が除外されイベント `3079` が記録される | [2.8.5節](#ch17-observe-confidential-3079)、[4.12節](#ch17-observe-ldap-sign-only-pktmon) |
| 構築属性トークングループ返却上限・SD サイズ警告 | `MaxValRangeTransitive` / `SecurityDescriptorWarningSize` | `4,500` 値 / `61,440` バイト | `dSHeuristics` の `fTreatTokenGroupsAsLDAPTransitiveAttribute` 有効時における `tokenGroups` 系構築属性の返却上限と、`nTSecurityDescriptor` 書き込みサイズ警告しきい値[[12]](#ch17-ref-12) | [4.7.2節](#ch17-screen-verify-15-08-section) |
| 検索可視性・匿名・機密属性に関わる `dSHeuristics` 文字位置 | 3文字目（List Object）／7文字目（匿名 LDAP）／31文字目（機密属性非暗号化許可） | 既定 `0`（無効）／3文字目 `1`、7文字目 `2`、31文字目 `1`・`2`・`4`（ビット和 `0`〜`7`） | 31文字目を非 `0` にすると `3079`〜`3081` が抑止され起動時に `3076`〜`3078` が記録される[[27]](#ch17-ref-27)[[29]](#ch17-ref-29)[[38]](#ch17-ref-38) | [2.8.5節](#ch17-observe-confidential-3079) |
| ANR の名・姓の組み合わせを抑える `dSHeuristics` 文字位置 | 1文字目（`fSupFirstLastANR`）／2文字目（`fSupLastFirstANR`） | 既定 `0`（組み合わせを加える）／`1` で抑える | フォレスト全体に適用される。ほかの文字は保ち、10文字以上の値では10文字目を `1`、20文字以上では20文字目を `2`、30文字以上では30文字目を `3` にする[[53]](#ch17-ref-53) | [4.4.3節](#ch17-observe-anr-schema) |

<a id="ch17-hands-on" name="ch17-hands-on"></a>

## 4. 実機で確かめる：LDAP 検索と制御の動作を確認する

<a id="ch17-ho-tools" name="ch17-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章では、`ldp.exe`、Active Directory PowerShell モジュール、`System.DirectoryServices.Protocols`、および [4.12節](#ch17-observe-client-ldap-service-reg)の `pktmon` を使います。[4.6.2節](#ch17-observe-tuple-index)の `searchFlags` 変更には Schema Admins 権限、[4.13.2節](#ch17-diagnosis-a0398b7)の診断ログ設定には対象 DC の管理者権限が必要です。

| 状態を変える操作 | 対象となる節 | 影響すること | 戻し方 |
| --- | --- | --- | --- |
| 試験用 OU・ユーザー・グループ・コンピューター・連絡先の一時作成 | [4.1](#ch17-ho-tools)、[4.4.2](#ch17-observe-category-grouptype)、[4.4.3](#ch17-observe-anr-schema)、[4.6.2](#ch17-observe-tuple-index)、[4.9.3](#ch17-screen-verify-15-13-a-section)、[4.9.4](#ch17-observe-server-sort)、[4.10](#ch17-observe-tokengroups-1941)、[4.11](#ch17-observe-sd-flag-control) | 試験用 OU 配下にオブジェクトが作成される（ユーザー・コンピューター・セキュリティグループは RID を消費する） | 各節の末尾で作成したオブジェクトと子 OU を削除し、全節の完了後に親 OU も片付ける（`OU=People`・`OU=Bulk` は削除、`OU=Tests` は準備で作成した場合だけ、空のとき削除） |
| `description` 属性の `searchFlags` ビット `32`（tuple インデックス）の変更 | [4.6.2](#ch17-observe-tuple-index) | スキーマ変更がフォレストへ複製され、各 DC で tuple インデックスの構築・削除が走る | 変更前に控えた `$origFlags` へ戻し、`schemaUpdateNow` でスキーマキャッシュを更新する |
| `15 Field Engineering` 診断レベルと 1644 しきい値レジストリの変更 | [4.13.2](#ch17-diagnosis-a0398b7) | Directory Service ログにイベント 1644 が大量に記録される | `finally` ブロックで元のレベルとしきい値 3項目の元の有無・値へ復元する |
| `pktmon` フィルターの登録とパケット採取 | [4.12](#ch17-observe-client-ldap-service-reg) | 一時的にパケットフィルターと `.etl` ファイルが作成される | `pktmon stop`・`pktmon filter remove`・一時 `.etl` ファイルの削除で片付ける |

第4部で一時オブジェクトを作る各節は、共通の親 OU（`OU=Tests,DC=ad,DC=example,DC=com`）の下に節ごとの一時 OU を作り、確認後に各節の中で作成したオブジェクトと一時 OU を削除して完結させます。検証を始める前に、次の事前準備スクリプトを実行してください。スクリプトは、`OU=Tests` がなければ作り、複数節で参照する `OU=People`・`OU=Bulk` を作成します。`OU=Tests` はほかの章の試験用オブジェクトの親にもなるため、準備で新しく作った場合だけ、第4部の作業が終わったあとに、空であることを確かめてから削除します。`OU=People`・`OU=Bulk` はこの準備のデータだけを入れて丸ごと削除するので、すでに同名の OU があるときは準備を中止します。

| 試験用オブジェクト | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests`（共通親 OU） | 組織単位（OU） | 本節（事前に存在しない場合に作成） | 第4部完了後（この準備で作成した場合だけ、空であることを確かめて削除） |
| `OU=People` と配下の `Aoi`・`Ren`（および各節で追加する `ExtContact`・`G-Tokyo`・`G-Child`・`G-Parent`） | OU・ユーザー・連絡先・グループ | 本節（[4.2](#ch17-observe-ldap-information-model)・[4.3](#ch17-observe-search-messages)・[4.4.1](#ch17-screen-verify-15-02-section)〜[4.4.3](#ch17-observe-anr-schema)・[4.6.1](#ch17-screen-verify-15-04-section)・[4.9.2](#ch17-screen-verify-15-12-section) で参照） | 第4部完了後に削除（`G-Child`・`G-Parent` は[4.9.2](#ch17-screen-verify-15-12-section)末尾で削除） |
| `OU=Bulk` と配下の連絡先 `bulk0001`〜`bulk1600`・`G-Bulk` | OU・連絡先・配布グループ | 本節（[4.7.1](#ch17-screen-verify-15-06-a-section)・[4.8.1](#ch17-screen-verify-15-09-section)・[4.9.1](#ch17-screen-verify-15-11-section) で参照） | 第4部完了後に削除 |
| `FilterTest` と配下の `TEST-PC01`・`G-Dist`・`Kimura, Aoi`（`kaoi-test`） | OU・コンピューター・配布グループ・ユーザー | [4.4.2](#ch17-observe-category-grouptype) | [4.4.2](#ch17-observe-category-grouptype)（同節末尾で個別削除＋OU 削除） |
| `AnrTest` と配下の `kaoi`（`Kimura Aoi`） | OU・ユーザー | [4.4.3](#ch17-observe-anr-schema) | [4.4.3](#ch17-observe-anr-schema)（同節末尾で削除＋OU 削除） |
| `TupleTest` と配下の連絡先 `item0001`〜`item1000` | OU・連絡先 | [4.6.2](#ch17-observe-tuple-index) | [4.6.2](#ch17-observe-tuple-index)（同節末尾で OU ごと再帰削除） |
| `Zed`（`zed`） | ユーザー（`OU=People` 配下で作成後に削除） | [4.9.3](#ch17-screen-verify-15-13-a-section) | [4.9.3](#ch17-screen-verify-15-13-a-section)（同節内で削除済み状態を作成） |
| `SortTest` と配下の連絡先 `c0`〜`c4` | OU・連絡先 | [4.9.4](#ch17-observe-server-sort) | [4.9.4](#ch17-observe-server-sort)（同節末尾で OU ごと再帰削除） |
| `GroupNestTest` と配下の `ren`・`G-Child`・`G-Parent` | OU・ユーザー・グローバルグループ | [4.10](#ch17-observe-tokengroups-1941) | [4.10](#ch17-observe-tokengroups-1941)（同節末尾で個別削除＋OU 削除） |
| `AclVisTest`・`Hidden` と配下の `test-reader`・`kai` | OU・ユーザー | [4.11](#ch17-observe-sd-flag-control) | [4.11](#ch17-observe-sd-flag-control)（同節末尾で個別削除＋OU 削除） |

```powershell
# 事前準備：共通の親 OU（OU=Tests）がなければ作り、複数節で参照する検索用データ（OU=People・OU=Bulk）を作成する
$dom = 'DC=ad,DC=example,DC=com'
# OU=People・OU=Bulk は第4部の後に丸ごと削除するため、すでにあるときは既存のデータを巻き込まないよう中止する
foreach ($ouName in 'People', 'Bulk') {
    if (Get-ADOrganizationalUnit -Filter "Name -eq '$ouName'" -SearchBase $dom -SearchScope OneLevel -Server 'dc01') {
        throw "OU=$ouName がすでにあります。既存の OU の中身を確かめてから、別の名前に変えて実行してください。"
    }
}
# OU=Tests は、新しく作ったかどうかをファイルに残す
$createdTestsOU = $false
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'Tests'" -SearchBase $dom -SearchScope OneLevel -Server 'dc01')) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $dom -ProtectedFromAccidentalDeletion:$false -Server 'dc01'
    $createdTestsOU = $true
}
$createdTestsOU | Export-Clixml "$env:TEMP\search-handson-tests-ou.xml"
foreach ($ouName in 'People', 'Bulk') {
    New-ADOrganizationalUnit -Name $ouName -Path $dom -ProtectedFromAccidentalDeletion:$false -Server 'dc01'
}
# OU=People 配下（4.3 節の Base=1・OneLevel=3・Subtree=5 に対応する初期構成）
$peopleDn = "OU=People,$dom"
New-ADOrganizationalUnit -Name 'Osaka' -Path $peopleDn -ProtectedFromAccidentalDeletion:$false -Server 'dc01' -ErrorAction SilentlyContinue
New-ADOrganizationalUnit -Name 'Tokyo' -Path $peopleDn -ProtectedFromAccidentalDeletion:$false -Server 'dc01' -ErrorAction SilentlyContinue
New-ADUser -Name 'Aoi' -SamAccountName 'aoi' -GivenName 'Aoi' -Surname 'Kimura' -Office 'Tokyo-HQ' `
    -Department 'Engineering' -Description 'Project Zephyr' -Path $peopleDn -Server 'dc01' -ErrorAction SilentlyContinue
New-ADUser -Name 'Ren' -SamAccountName 'ren-tokyo' -Department 'Research' -Path "OU=Tokyo,$peopleDn" -Server 'dc01' -ErrorAction SilentlyContinue

# OU=Bulk と G-Bulk（4.7.1・4.8.1・4.9.1 用の連絡先 1,600件とグループ）
$bulkDn = "OU=Bulk,$dom"
$contacts = for ($i = 1; $i -le 1600; $i++) {
    $n = 'bulk{0:D4}' -f $i
    New-ADObject -Name $n -Type contact -Path $bulkDn -Server 'dc01' -PassThru
}
$gBulk = New-ADGroup -Name 'G-Bulk' -GroupCategory Distribution -GroupScope Global -Path $bulkDn -Server 'dc01' -PassThru
Set-ADGroup -Identity $gBulk -Add @{ member = [string[]]$contacts.DistinguishedName } -Server 'dc01'

```

第4部の完了後に、次のコマンドで準備したデータを片付けます。`OU=Tests` は準備で新しく作った場合だけ、空であることを確かめてから削除します。

```powershell
# 第4部の完了後：OU=People・OU=Bulk を丸ごと削除し、OU=Tests は準備で作成した場合だけ、空であることを確かめて削除する
$dom = 'DC=ad,DC=example,DC=com'
foreach ($ouName in 'People', 'Bulk') {
    Remove-ADOrganizationalUnit -Identity "OU=$ouName,$dom" -Recursive -Confirm:$false -Server 'dc01'
}
$createdTestsOU = Import-Clixml "$env:TEMP\search-handson-tests-ou.xml"
$testsOU = "OU=Tests,$dom"
if ($createdTestsOU -and -not (Get-ADObject -SearchBase $testsOU -SearchScope OneLevel -Filter * -Server 'dc01')) {
    Remove-ADOrganizationalUnit -Identity $testsOU -Confirm:$false -Server 'dc01'
}
Remove-Item "$env:TEMP\search-handson-tests-ou.xml"
```

<a id="ch17-observe-ldap-information-model" name="ch17-observe-ldap-information-model"></a>
<a id="ch17-screen-verify-15-14-a-section" name="ch17-screen-verify-15-14-a-section"></a>

### 4.2 rootDSE への検索と通常の検索の違いを確認する

クライアントから未バインドの LDAP 接続で rootDSE と通常の OU を検索した後に、バインドして同じ OU を再検索します。rootDSE ではフィルターが評価されず匿名でも読める一方、通常の検索にはバインドが必要であることが確認できます（[2.2.8節](#ch17-ldap-information-model-413393f)）。次のコードは、同じ流れを `System.DirectoryServices.Protocols` で確認する例です。

```powershell
Add-Type -AssemblyName System.DirectoryServices.Protocols
$conn = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:389')
$conn.SessionOptions.ProtocolVersion = 3
$conn.AuthType = [System.DirectoryServices.Protocols.AuthType]::Anonymous

foreach ($f in '(objectClass=*)', '(objectClass=user)', '(objectClass=noSuchClass)') {
    $req = New-Object System.DirectoryServices.Protocols.SearchRequest('', $f, 'Base', @('dnsHostName', 'currentTime'))
    $res = $conn.SendRequest($req)
    "Unbound rootDSE ($f) -> entries=$($res.Entries.Count)"
}

$ouDn = 'OU=People,DC=ad,DC=example,DC=com'
try {
    $reqOu = New-Object System.DirectoryServices.Protocols.SearchRequest($ouDn, '(objectClass=user)', 'Subtree', @('cn'))
    [void]$conn.SendRequest($reqOu)
} catch {
    "Unbound OU search -> $($_.Exception.Message)"
}
$conn.Dispose()
```

<a id="ch17-screen-verify-15-14-a" name="ch17-screen-verify-15-14-a"></a>

![画面17-9a rootDSE への検索ではフィルターが適用されない](../images/captures/VERIFY-17-14-a.png)

**画面17-9a**　rootDSE への検索ではフィルターが適用されない

クライアント端末の `ldp.exe` でルートドメインの DC の389番に `SSL` チェックボックスをオフにして接続し、`Search` で検索すると、[画面17-9a](#ch17-screen-verify-15-14-a)と[画面17-9b](#ch17-screen-verify-15-14-b)のようになります。[画面17-9a](#ch17-screen-verify-15-14-a)は、バインドしないまま、ベース DN を空にし、Scope を `Base` にして、Filter を `(objectClass=*)`、`(objectClass=user)`、`(objectClass=noSuchClass)` の順に変えて3回検索した結果です（返す属性は `dnsHostName` と `currentTime`）。どれも `Getting 1 entries:` で、`Dn: (RootDSE)` の1件が返っています。存在しないクラスを指定しても同じ1件が返るので、rootDSE への検索ではフィルターが評価されていないことがわかります。また、バインドしていない接続でも rootDSE は読めています。続いて、同じ未バインドの接続で、ある OU をベース DN、Scope を `Subtree`、Filter を `(objectClass=user)` にして通常の検索を実行します。すると、`Error: Search: Operations Error. <1>` と `000004DC: LdapErr: DSID-0C090D9D, comment: In order to perform this operation a successful bind must be completed on the connection.` が表示され、`Getting 0 entries:` で終わります。匿名の接続では rootDSE 以外は検索できないことがわかります。

<a id="ch17-screen-verify-15-14-b" name="ch17-screen-verify-15-14-b"></a>

![画面17-9b バインドした後の通常の検索](../images/captures/VERIFY-17-14-b.png)

**画面17-9b**　バインドした後の通常の検索

[画面17-9b](#ch17-screen-verify-15-14-b)は、Connection メニューの Bind で「Bind as currently logged on user」を選んでバインドした後（`Authenticated as:` の行）に、同じ通常の検索を実行した結果で、`Getting 8 entries:` として、その OU のユーザー8件が返っています。

rootDSE で能力を調べる検索とユーザーを探す検索は、同じ接続の上でも別の検索要求です。rootDSE への検索ではフィルターが評価されないので（[画面17-9a](#ch17-screen-verify-15-14-a)）、ユーザーを探すフィルターを rootDSE に送って結果が返っても、フィルターの型、権限、インデックスが正しいことの確認にはなりません。検索の動作を確かめるには、実際の対象の NC とスコープで検索し、最終結果まで確認します。

<a id="ch17-observe-search-messages" name="ch17-observe-search-messages"></a>
<a id="ch17-screen-verify-15-01-section" name="ch17-screen-verify-15-01-section"></a>

### 4.3 スコープによる検索範囲の違いを確認する

同じ OU を起点に `-SearchScope` を `Base`、`OneLevel`、`Subtree` と変えて検索し、対象に含まれる階層の違いを確認します（[2.3.2節](#ch17-search-messages-832bfec)）。

```powershell
$b = 'OU=People,DC=ad,DC=example,DC=com'
foreach ($scope in 'Base', 'OneLevel', 'Subtree') {
    $items = @(Get-ADObject -Server 'dc01' -SearchBase $b -SearchScope $scope -LDAPFilter '(objectClass=*)')
    "=== Scope: $scope (count=$($items.Count)) ==="
    $items | Select-Object -ExpandProperty DistinguishedName
}
```

<a id="ch17-screen-verify-15-01" name="ch17-screen-verify-15-01"></a>

![画面17-10 3種のスコープで同じ OU を検索して比べる](../images/captures/VERIFY-17-01.png)

**画面17-10**　3種のスコープで同じ OU を検索して比べる

ある OU（画面の `$b`。`OU=People,…`）を起点に、`Get-ADObject -LDAPFilter '(objectClass=*)'` の `-SearchScope` を `Base`、`OneLevel`、`Subtree` と変えて実行し、`DistinguishedName` と件数を表示すると、[画面17-10](#ch17-screen-verify-15-01)のようになります。`Base` は起点の OU 自身の1件だけで、`OneLevel` は直接の子の `CN=Aoi`、`OU=Osaka`、`OU=Tokyo` の3件（`OU=Tokyo` 配下の `CN=Ren` は対象外）です。`Subtree` は起点自身を含む5件で、孫の階層の `CN=Ren` まで届きます。返却順は、ソートの制御（[3.4.1節](#ch17-search-controls-2b06c96)）を付けない限り不定なので、順序に意味を持たせる処理は組めません。`Get-ADObject` は AD Web Services を経由して DC の中で LDAP を実行するので、この結果は、クライアントから DC の TCP 389 へ直接 LDAP 接続できることの証拠になりません。

<a id="ch17-observe-filter-evaluation" name="ch17-observe-filter-evaluation"></a>

### 4.4 フィルターと ANR の一致条件を確認する

LDAP フィルターの一致結果は、論理演算子と属性構文に加え、`objectCategory` の内部置換や ANR 属性セットの展開規則によって変わります（[2.4節](#ch17-filter-evaluation)）。

<a id="ch17-screen-verify-15-02-section" name="ch17-screen-verify-15-02-section"></a>

#### 4.4.1 3つのフィルターの実行結果を確認する

AND、OR、およびグループの `member` に対する一致条件を使った3つの LDAP フィルターを実行し、一致するオブジェクトとプライマリグループの扱いを確認します（[2.4.1節](#ch17-filter-evaluation-0ea5ec8)）。[4.3節](#ch17-screen-verify-15-01-section)の確認を終えてから、`OU=Osaka` 配下に連絡先 `ExtContact` とグループ `G-Tokyo` を追加して検索します。

```powershell
$osakaDn = 'OU=Osaka,OU=People,DC=ad,DC=example,DC=com'
New-ADObject -Name 'ExtContact' -Type contact -Path $osakaDn -Server 'dc01' -ErrorAction SilentlyContinue
New-ADGroup -Name 'G-Tokyo' -GroupScope Global -Path $osakaDn -Server 'dc01' -ErrorAction SilentlyContinue
Add-ADGroupMember -Identity "CN=G-Tokyo,$osakaDn" -Members 'aoi' -Server 'dc01' -ErrorAction SilentlyContinue

$userDn = (Get-ADUser -Server 'dc01' -Identity 'aoi').DistinguishedName
Get-ADObject -Server 'dc01' -LDAPFilter '(&(objectCategory=person)(objectClass=user)(sAMAccountName=aoi))' |
    Select-Object DistinguishedName, ObjectClass
Get-ADObject -Server 'dc01' -LDAPFilter '(|(department=Engineering)(department=Research))' |
    Select-Object DistinguishedName, ObjectClass
Get-ADObject -Server 'dc01' -LDAPFilter "(&(objectClass=group)(member=$userDn))" |
    Select-Object DistinguishedName, ObjectClass
```

<a id="ch17-screen-verify-15-02" name="ch17-screen-verify-15-02"></a>

![画面17-11 3つのフィルターの実行結果](../images/captures/VERIFY-17-02.png)

**画面17-11**　3つのフィルターの実行結果

[画面17-11](#ch17-screen-verify-15-02)では、1つ目の AND 条件は `CN=Aoi` の1件、2つ目の OR 条件は `CN=Aoi` と `OU=Tokyo` 配下の `CN=Ren` の2件（いずれも `ObjectClass` は `user`）を返します。3つ目の `member` 条件では、Aoi を直接メンバーに持つ `CN=G-Tokyo` の1件だけが返り、プライマリグループである `Domain Users` は `member` 属性ではなくユーザー側の `primaryGroupID` で保持されるため結果に含まれません（[2.7.8節](#ch17-gc-and-links-7130523)）。

<a id="ch17-screen-verify-15-10-section" name="ch17-screen-verify-15-10-section"></a>
<a id="ch17-observe-category-grouptype" name="ch17-observe-category-grouptype"></a>

#### 4.4.2 objectCategory と objectClass の差および groupType ビット検索を確認する

`contact` クラスの `defaultObjectCategory` による条件の置き換え、`(objectClass=user)` に `computer` が含まれる継承関係、および拡張一致 `1.2.840.113556.1.4.803` による `groupType` ビット判定を確認します（[2.4.2節](#ch17-filter-evaluation-f8d5940)、[2.4.4節](#ch17-filter-evaluation-34dbe88)）。後半ではテスト用 OU に一時オブジェクトを作成して確認します。

> [!WARNING]
> 後半の確認ではテスト用 OU（`OU=Tests,DC=ad,DC=example,DC=com` 配下）にコンピューター、配布グループ、ユーザーを一時作成します（コンピューターとユーザーの作成で RID も消費されます）。確認後は一時 OU を確認付き（`-Confirm`）で削除してください。

```powershell
$ouPeople = 'OU=People,DC=ad,DC=example,DC=com'
New-ADObject -Name 'ExtContact' -Type contact -Path "OU=Osaka,$ouPeople" -Server 'dc01' -ErrorAction SilentlyContinue
$schema = (Get-ADRootDSE -Server 'dc01').schemaNamingContext
Get-ADObject -Server 'dc01' -SearchBase $ouPeople -LDAPFilter '(objectClass=contact)' | Group-Object ObjectClass
Get-ADObject -Server 'dc01' -SearchBase $ouPeople -LDAPFilter '(objectCategory=contact)' | Group-Object ObjectClass
Get-ADObject -Server 'dc01' -SearchBase $ouPeople -LDAPFilter "(objectCategory=CN=Person,$schema)" | Group-Object ObjectClass
Get-ADObject -Server 'dc01' -SearchBase $schema -LDAPFilter '(&(objectClass=classSchema)(lDAPDisplayName=contact))' `
    -Properties defaultObjectCategory | Select-Object lDAPDisplayName, defaultObjectCategory

$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'FilterTest' -Path $base -ProtectedFromAccidentalDeletion:$false -Server 'dc01'
$ou = "OU=FilterTest,$base"
New-ADComputer -Name 'TEST-PC01' -Path $ou -Server 'dc01'
New-ADGroup -Name 'G-Dist' -GroupCategory Distribution -GroupScope Global -Path $ou -Server 'dc01'
New-ADUser -Name 'Kimura, Aoi' -SamAccountName 'kaoi-test' -Path $ou -Server 'dc01'

"(objectClass=user) in OU: $((Get-ADObject -Server 'dc01' -SearchBase $ou -LDAPFilter '(objectClass=user)' | Select-Object -ExpandProperty Name) -join ', ')"
"(&(objectCategory=person)(objectClass=user)) in OU: $((Get-ADObject -Server 'dc01' -SearchBase $ou -LDAPFilter '(&(objectCategory=person)(objectClass=user))' | Select-Object -ExpandProperty Name) -join ', ')"
$secCount = @(Get-ADObject -Server 'dc01' -SearchBase $ou -LDAPFilter '(&(objectClass=group)(groupType:1.2.840.113556.1.4.803:=2147483648))').Count
$distCount = @(Get-ADObject -Server 'dc01' -SearchBase $ou -LDAPFilter '(&(objectClass=group)(!(groupType:1.2.840.113556.1.4.803:=2147483648)))').Count
"Security groups (groupType bit 2147483648): $secCount / Distribution groups: $distCount"

Remove-ADComputer -Identity 'TEST-PC01' -Server 'dc01' -Confirm
Remove-ADGroup -Identity 'G-Dist' -Server 'dc01' -Confirm
Remove-ADUser -Identity 'kaoi-test' -Server 'dc01' -Confirm
Remove-ADOrganizationalUnit -Identity $ou -Recursive -Server 'dc01' -Confirm
```

<a id="ch17-screen-verify-15-10" name="ch17-screen-verify-15-10"></a>

![画面17-12 objectCategory=contact の展開結果を比べる](../images/captures/VERIFY-17-10.png)

**画面17-12**　objectCategory=contact の展開結果を比べる

<a id="ch17-screen-verify-15-23" name="ch17-screen-verify-15-23"></a>

![画面17-13 (objectClass=user)と(&(objectCategory=person)(objectClass=user))および groupType ビット検索](../images/captures/VERIFY-17-23.png)

**画面17-13**　(objectClass=user)と(&(objectCategory=person)(objectClass=user))および groupType ビット検索

ユーザー2人（Aoi と Ren）と連絡先1件がある OU（`OU=People`）を、3通りの `-LDAPFilter` で検索して結果を `Group-Object ObjectClass` でクラスごとに数え、最後にスキーマの `contact` クラスの `defaultObjectCategory` を確認すると、[画面17-12](#ch17-screen-verify-15-10)のようになります。`(objectClass=contact)` は `contact` の1件だけを返します。`(objectCategory=contact)` は `user` が2件、`contact` が1件で、連絡先だけでなくユーザーも一致しています。`Person` の DN を直接指定した `(objectCategory=CN=Person,CN=Schema,…)` も、まったく同じ結果になります。末尾の出力のとおり、`contact` クラスの `defaultObjectCategory` はスキーマ NC の `CN=Person,CN=Schema,CN=Configuration,…` を指すため、`(objectCategory=contact)` は `Person` の DN の条件に置き換えられ、`objectCategory` が `Person` のユーザーも一致したことがわかります。

続く[画面17-13](#ch17-screen-verify-15-23)では、`objectClass` が継承の階層をすべて値に持つため、`(objectClass=user)` に `user` を継承するコンピューターオブジェクトとユーザー（`Kimura, Aoi`）の両方が一致し、`(&(objectCategory=person)(objectClass=user))` にすると `objectCategory` が `Computer` であるコンピューターが除外されて人のユーザーだけに絞られることが確認できます。あわせて `groupType` のセキュリティグループビット（`0x80000000`＝`2147483648`）を `1.2.840.113556.1.4.803` で判定すると、配布グループ `G-Dist` のみがある OU ではセキュリティグループ件数が `0` になります。上のコード例が `@(...)` で包んでいるのは、Windows PowerShell 5.1 では単一オブジェクトを配列化せずに `.Count` を参照すると空になるためです。フィルターを作る前にスキーマでクラスの継承と `defaultObjectCategory` を確かめておくと、意図しないクラスの混入を防げます。

<a id="ch17-screen-verify-15-05-section" name="ch17-screen-verify-15-05-section"></a>
<a id="ch17-observe-anr-schema" name="ch17-observe-anr-schema"></a>

#### 4.4.3 ANR 検索の一致範囲とスキーマ上の ANR 属性セットを確認する

ANR（`anr=`）フィルターにおける前方一致・完全一致・空白分割・先頭ワイルドカードの挙動差を確認します。あわせて、スキーマ NC 上で ANR ビット（`searchFlags` のビット `4`）を持つ属性の一覧と代表属性のスキーマ定義を読み取ります（[2.2.3節](#ch17-ldap-information-model-74cc01c)、[2.4.5節](#ch17-filter-evaluation-53c51ea)、[2.4.6節](#ch17-filter-evaluation-2f730f0)）。後半で一時ユーザーを作成する場合は次の点に注意してください。

> [!WARNING]
> 後半の確認ではテスト用 OU（`OU=Tests,DC=ad,DC=example,DC=com` 配下）に一時ユーザーを作成してディレクトリを更新します。確認後は一時 OU を確認付き（`-Confirm`）で削除してください。

```powershell
foreach ($q in '(anr=kimura)', '(anr=Tokyo-HQ)', '(anr=Zephyr)', '(anr=ao ki)', '(anr=ki ao)', '(anr==ao)') {
    $res = @(Get-ADUser -Server 'dc01' -LDAPFilter $q | Select-Object -ExpandProperty SamAccountName)
    "$q -> $($res -join ', ')"
}
"(anr=*) -> $(@(Get-ADObject -Server 'dc01' -LDAPFilter '(anr=*)').Count)"

$schema = (Get-ADRootDSE -Server 'dc01').schemaNamingContext
$anr = Get-ADObject -Server 'dc01' -SearchBase $schema `
    -LDAPFilter '(&(objectClass=attributeSchema)(searchFlags:1.2.840.113556.1.4.803:=4))' `
    -Properties lDAPDisplayName |
    Select-Object -ExpandProperty lDAPDisplayName | Sort-Object
"ANR attributes ($($anr.Count)): $($anr -join ', ')"

Get-ADObject -Server 'dc01' -SearchBase $schema `
    -LDAPFilter '(|(lDAPDisplayName=sAMAccountName)(lDAPDisplayName=department)(lDAPDisplayName=description)(lDAPDisplayName=member)(lDAPDisplayName=memberOf))' `
    -Properties lDAPDisplayName, attributeID, searchFlags, isMemberOfPartialAttributeSet, rangeUpper, linkID |
    Format-Table lDAPDisplayName, attributeID, searchFlags, isMemberOfPartialAttributeSet, rangeUpper, linkID -AutoSize

$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'AnrTest' -Path $base -ProtectedFromAccidentalDeletion:$false -Server 'dc01'
$ou = "OU=AnrTest,$base"
New-ADUser -Name 'kaoi' -GivenName 'Aoi' -Surname 'Kimura' -DisplayName 'Kimura Aoi' -SamAccountName 'kaoi' -Path $ou -Server 'dc01'
"(anr=ao) -> $((Get-ADUser -Server 'dc01' -SearchBase $ou -LDAPFilter '(anr=ao)' | Select-Object -ExpandProperty SamAccountName) -join ', ')"
"(anr=*ao*) -> $((Get-ADUser -Server 'dc01' -SearchBase $ou -LDAPFilter '(anr=*ao*)' | Select-Object -ExpandProperty SamAccountName) -join ', ')"
"(anr=ao*xyz) -> $((Get-ADUser -Server 'dc01' -SearchBase $ou -LDAPFilter '(anr=ao*xyz)' | Select-Object -ExpandProperty SamAccountName) -join ', ')"
Remove-ADUser -Identity 'kaoi' -Server 'dc01' -Confirm
Remove-ADOrganizationalUnit -Identity $ou -Recursive -Server 'dc01' -Confirm
```

<a id="ch17-screen-verify-15-05" name="ch17-screen-verify-15-05"></a>

![画面17-14 ANR 検索の一致範囲を属性別に確かめる](../images/captures/VERIFY-17-05.png)

**画面17-14**　ANR 検索の一致範囲を属性別に確かめる

<a id="ch17-screen-verify-15-19" name="ch17-screen-verify-15-19"></a>

![画面17-15 ANR 属性セット14件・代表属性の定義と ANR フィルターの挙動差](../images/captures/VERIFY-17-19.png)

**画面17-15**　ANR 属性セット14件・代表属性の定義と ANR フィルターの挙動差

`Get-ADUser -LDAPFilter` に `anr` の条件を渡し、値を変えて7回検索すると、[画面17-14](#ch17-screen-verify-15-05)のようになります。ユーザー Aoi は、姓（`Surname`）が `Kimura`、事務所（`Office`）が `Tokyo-HQ` で、説明（`Description`）に `Zephyr` という語を持っています。`(anr=kimura)` は姓で、`(anr=Tokyo-HQ)` は事務所名で Aoi に一致するので、ANR の対象には氏名以外の属性も含まれることがわかります。一方、説明にしかない語を指定した `(anr=Zephyr)` は0件となり、既定では `description` が ANR の対象外であることが確認できます。空白を含む `(anr=ao ki)` と語順を逆にした `(anr=ki ao)` は、空白の前後が名と姓の双方の順序で前方一致として評価されるため（[2.4.6節](#ch17-filter-evaluation-2f730f0)）、どちらも Aoi を返します。値の先頭に `=` を付けた `(anr==ao)` は完全一致になるため、`ao` という値を持たない Aoi は一致から外れます（[2.4.6節](#ch17-filter-evaluation-2f730f0)）。`Get-ADObject` に渡した `(anr=*)` は `aNR` 属性自体の存在確認として扱われるため、エラーにならず0件（常に FALSE）となります[[17]](#ch17-ref-17)。

[画面17-15](#ch17-screen-verify-15-19)で、次のことが確認できます。

- スキーマ上で、ANR 属性セット（`searchFlags` のビット `4`）として `displayName`・`givenName`・`physicalDeliveryOfficeName`・`sAMAccountName`・`sn` など 14属性が定義されています。
- 代表属性のうち、`sAMAccountName` はインデックスと ANR ビットを持ち、PAS にも含まれます。`department` と `description` は既定でインデックスを持ちません。
- `member`（`linkID: 2`）と `memberOf`（`linkID: 3`）は、偶数・奇数のリンク対になっています。

ワイルドカードの挙動では、前方一致の `(anr=ao)` と途中に `*` を含む `(anr=ao*xyz)`（先頭部分による `(anr=ao)` と同等に評価）が、どちらも `kaoi` に一致します。先頭に `*` を置いた `(anr=*ao*)` は `Undefined` と評価され、`0` 件になります[[17]](#ch17-ref-17)。

<a id="ch17-observe-referrals" name="ch17-observe-referrals"></a>
<a id="ch17-screen-verify-15-03-a-section" name="ch17-screen-verify-15-03-a-section"></a>

### 4.5 検索のベース DN によるリフェラルの違いを確認する

親ドメインの DC（`dc01`）の TCP `389` に対して、自ドメインのルートと子ドメインのルートをそれぞれ起点に検索し、リフェラルの自動追跡（Chase referrals）の有無による結果の違いを確認します（[2.6.1節](#ch17-referrals-e2b25df)）。次のコードは、`System.DirectoryServices.Protocols` で `ReferralChasingOptions` を切り替えて同じ違いを確認する例です。

```powershell
Add-Type -AssemblyName System.DirectoryServices.Protocols
$conn = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:389')
$conn.SessionOptions.ProtocolVersion = 3
$conn.Bind()

foreach ($chase in 'None', 'All') {
    $conn.SessionOptions.ReferralChasing = [System.DirectoryServices.Protocols.ReferralChasingOptions]::$chase
    foreach ($baseDn in 'DC=ad,DC=example,DC=com', 'DC=eu,DC=ad,DC=example,DC=com') {
        try {
            $req = New-Object System.DirectoryServices.Protocols.SearchRequest($baseDn, '(ou=Domain Controllers)', 'Subtree', @('canonicalName'))
            $res = $conn.SendRequest($req)
            "Chase=$chase Base=$baseDn -> Result=$($res.ResultCode) Entries=$($res.Entries.Count)"
        } catch {
            "Chase=$chase Base=$baseDn -> $($_.Exception.Message)"
        }
    }
}
$conn.Dispose()
```

<a id="ch17-screen-verify-15-03-a" name="ch17-screen-verify-15-03-a"></a>

![画面17-16a 自ドメインのルートを起点にした検索は正常に終わる](../images/captures/VERIFY-17-03-a.png)

**画面17-16a**　自ドメインのルートを起点にした検索は正常に終わる

<a id="ch17-screen-verify-15-03-b" name="ch17-screen-verify-15-03-b"></a>

![画面17-16b 子ドメインを起点にした検索には参照が返る（参照を追跡しない）](../images/captures/VERIFY-17-03-b.png)

**画面17-16b**　子ドメインを起点にした検索には参照が返る（参照を追跡しない）

<a id="ch17-screen-verify-15-03-c" name="ch17-screen-verify-15-03-c"></a>

![画面17-16c 参照を追跡すると子ドメインの DC から結果が返る](../images/captures/VERIFY-17-03-c.png)

**画面17-16c**　参照を追跡すると子ドメインの DC から結果が返る

<a id="ch17-screen-verify-15-03-d" name="ch17-screen-verify-15-03-d"></a>

![画面17-16d 自ドメインのルートからの検索でも、追跡すると子ドメインの結果が加わる](../images/captures/VERIFY-17-03-d.png)

**画面17-16d**　自ドメインのルートからの検索でも、追跡すると子ドメインの結果が加わる

`ldp.exe` でルートドメインの DC の389番に接続し、現在のユーザーでバインドしてから、Browse メニューの Search で Filter `(ou=Domain Controllers)`、Scope `Subtree` の検索を実行すると、[画面17-16a](#ch17-screen-verify-15-03-a)から[画面17-16d](#ch17-screen-verify-15-03-d)のようになります。Search ダイアログの Options にある Chase referrals は、初期状態では選択されていません。[画面17-16a](#ch17-screen-verify-15-03-a)は、ベース DN をこの DC が属する親ドメインのルートにした結果で、`Getting 1 entries:` に続いて `OU=Domain Controllers,DC=ad,…` が返り、エラーは出ていません。[画面17-16b](#ch17-screen-verify-15-03-b)は、ベース DN だけを子ドメインのルート DN（画面の `DC=emea,DC=ad,…`）に変えた結果です。親ドメインの DCはこの NC のレプリカを持たないので、`Error: Search: Referral. <10>` と `Error 0x202B A referral was returned from the server.` が表示され、`Getting 0 entries:` で終わります。サーバーのエラー文字列 `0000202B: RefErr: DSID-031007A1, data 0, 1 access points` に続く `ref 1:` には参照先として子ドメインの DNS 名が示されており、対象が別のサーバーにあることが結果コード 10 で通知されたことがわかります。

同じダイアログで Search Options を開き、Chase referrals を選択してから子ドメインをベース DN にして再実行すると、[画面17-16c](#ch17-screen-verify-15-03-c)のように、同じ検索が `Getting 1 entries:` で成功し、子ドメインの `OU=Domain Controllers`（`canonicalName` は `<子ドメインDNS名>/Domain Controllers` の形式）が返ります。ldp が参照を受け取って参照先のサーバーに接続し直し、現在の資格情報で改めてバインドして検索をやり直したため、親ドメインの DCが持たない NC のオブジェクトを取得できています。追跡の有無で変わったのはクライアントの動作だけで、親ドメインの DC の応答は[画面17-16b](#ch17-screen-verify-15-03-b)と同じ参照です。Chase referrals を選択したままベース DN を自ドメインのルートに戻すと、[画面17-16d](#ch17-screen-verify-15-03-d)のように `Getting 2 entries:` となり、親ドメインの `OU=Domain Controllers` に加えて子ドメインの `OU=Domain Controllers` も返ります。subtree の範囲の途中にある子ドメインへの継続参照（SearchResultReference）まで追跡されたためで、[画面17-16a](#ch17-screen-verify-15-03-a)では返らなかった子ドメインの結果が混ざります。追跡を有効にすると、検索が元の DC だけで完結しなくなります。389番への検索なので、接続先 DC が GC であっても、GC が持つ子ドメインの部分レプリカはこの検索には使われません（[2.7.1節](#ch17-gc-and-links-a6ecf94)）。

<a id="ch17-observe-search-plans" name="ch17-observe-search-plans"></a>

### 4.6 アクセスしたエントリ数と使われたインデックスを確認する

同じ件数を返す検索でも、属性インデックスや tuple インデックスの有無によって DC が内部でアクセスするエントリ数と参照ページ数は大きく変わります（[3.2節](#ch17-search-plans)）。

<a id="ch17-screen-verify-15-04-section" name="ch17-screen-verify-15-04-section"></a>

#### 4.6.1 ldp の検索統計でアクセスしたエントリ数と返却件数の違いを確認する

`ldp.exe` で `Search Stats` 制御（`1.2.840.113556.1.4.970`）を付けてインデックスのある属性とない属性を検索し、同じ1件返却でもアクセスしたエントリ数と使用インデックスが大きく変わることを確認します（検索統計の値を得るには、`SeDebugPrivilege` を持つアカウントか、DC のクエリポリシーオブジェクトに対する専用の制御アクセス権を持つアカウントで接続します。権限がないと、制御はエラーにならず、アクセスしたエントリ数やページ数が 0 で返ります。[2.11節](#ch17-search-plans-ac97b93)）。

<a id="ch17-screen-verify-15-04" name="ch17-screen-verify-15-04"></a>

![画面17-17 ldp の検索統計でアクセスしたエントリ数と返却件数を比べる](../images/captures/VERIFY-17-04.png)

**画面17-17**　ldp の検索統計でアクセスしたエントリ数と返却件数を比べる

`ldp.exe` でルートドメインの DCに接続してバインドし、Search の Options の Controls で Load Predefined から `Search Stats`（OID `1.2.840.113556.1.4.970`）を読み込んで、検索の呼び出しを Extended にして実行すると、[画面17-17](#ch17-screen-verify-15-04)のように、結果の前に統計（`Stats`）が表示されます。ここではベース DN をドメインのルート、Scope を Subtree、Attributes を `1.1`（属性を返さない）にして、2つのフィルターを順に実行しています。1回目の `(sAMAccountName=aoi)` は、Entries Returned が 1、Entries Visited も 1、Used Indexes が `idx_sAMAccountName:1:N`、Pages Referenced が 32 です。`sAMAccountName` のインデックスで、目的のオブジェクトに直接たどり着いたことがわかります。2回目の `(department=Engineering)` も Entries Returned は 1 ですが、Entries Visited は 5,655、Used Indexes は `DNT_index:3720:N`、Pages Referenced は 50,054、Call Time は 31 ms です。`department` には属性のインデックスがないので、サーバーは範囲内のオブジェクトを順にたどり、1つずつ条件を調べています。返す件数が同じ1件でも、インデックスが使えるかどうかで、調べる件数は数千倍、読むページの数は千倍以上違います。インデックスを使えない検索のアクセスしたエントリ数は、範囲内のオブジェクトの数に比例して増えるので、データが増えるほど差は広がります。

インデックスの有無（ON／OFF）によって変わる検索計画と負荷をまとめます。

| 属性のインデックス状態 | 検索フィルター例 | 返却件数 | アクセスしたエントリ数（`Entries Visited`） | 参照ページ数 | 使われたインデックス |
| --- | --- | --- | --- | --- | --- |
| インデックスあり（ON） | `(sAMAccountName=aoi)` | `1` 件 | `1` 件 | `32` | `idx_sAMAccountName`（目的行へ直接到達） |
| インデックスなし（OFF） | `(department=Engineering)` | `1` 件 | `5,655` 件 | `50,054` | `DNT_index`（範囲内を順に走査） |

<a id="ch17-observe-tuple-index" name="ch17-observe-tuple-index"></a>

#### 4.6.2 tuple インデックスの有無でアクセスしたエントリ数と使用インデックスが変わることを確認する

スキーマで `fTUPLEINDEX`（`searchFlags` のビット `32`）を設定した状態と外した状態を比べます。1文字（`*x*`）・2文字（`*xy*`）・3文字（`*xyz*`）の中間一致フィルターは、すべて同じ20件に一致する1,000件の連絡先データに対して送ります。各検索で `Search Stats`（`1.2.840.113556.1.4.970`）を取得し、アクセスしたエントリ数と使用インデックス、および Directory Service ログのインデックス作成・削除イベント（`1840`、`1464`、`1137`）を確認します[[32]](#ch17-ref-32)[[50]](#ch17-ref-50)[[51]](#ch17-ref-51)（[3.2.3節](#ch17-search-plans-3b50195)、[3.2.5節](#ch17-search-plans-f9d49bb)）。

> [!WARNING]
> `attributeSchema` の `searchFlags` を変更する操作には Schema Admins 権限が必要であり、変更はフォレスト全体に複製され[[50]](#ch17-ref-50)、各 DC でバックグラウンドのインデックスの構築または削除が行われます[[35]](#ch17-ref-35)。本番フォレストでは実行せず、独立した検証用フォレストに限定してください。変更時は現在の値に対してビット演算（`-bor 32`／`-band (-bnot 32)`）を使い、確認後は `finally` ブロックでビットを元の値に戻して `schemaUpdateNow` を実行し、作成したテスト用 OU と連絡先を確認付きで削除してください。

まず、現在のスキーマに `fTUPLEINDEX`（ビット `32`）を持つ属性があるかを確認するには次のコマンドを実行します。

```powershell
$schema = (Get-ADRootDSE -Server 'dc01').schemaNamingContext
Get-ADObject -Server 'dc01' -SearchBase $schema -SearchScope Subtree `
    -LDAPFilter '(&(objectClass=attributeSchema)(searchFlags:1.2.840.113556.1.4.803:=32))' `
    -Properties lDAPDisplayName, searchFlags -ResultPageSize 500 |
    Select-Object lDAPDisplayName, searchFlags
```

独立したフォレストの[スキーママスター](../GLOSSARY.md#term-schema-master)（`dc01`）で `description` 属性にビット `32` を付け、テスト用 OU に1,000件の連絡先（うち20件を `prefixxyzsuffix`、980件を `ordinary`）を作成します。続いて、3段階（`flag=32` → ビット解除 `flag=0` → 再付与 `flag=32`）で検索統計とイベントを確認し、最後に `finally` ブロックで元の状態へ戻します。手順は次のとおりです。

```powershell
$server = 'dc01.ad.example.com'
$root = Get-ADRootDSE -Server $server
$attr = Get-ADObject -Server $server -SearchBase $root.schemaNamingContext `
    -LDAPFilter '(&(objectClass=attributeSchema)(lDAPDisplayName=description))' -Properties searchFlags
$origFlags = [int]$attr.searchFlags
$dse = [ADSI]"LDAP://$server/RootDSE"
$base = "OU=Tests,$($root.defaultNamingContext)"
$ou = "OU=TupleTest,$base"

try {
    # 1. tuple インデックスビット（32）の付与とスキーマキャッシュ更新、テストデータの作成
    Set-ADObject -Identity $attr.DistinguishedName -Server $server -Replace @{ searchFlags = ($origFlags -bor 32) }
    $dse.Put('schemaUpdateNow', 1); $dse.SetInfo()

    New-ADOrganizationalUnit -Name 'TupleTest' -Path $base -ProtectedFromAccidentalDeletion:$false -Server $server
    for ($i = 1; $i -le 1000; $i++) {
        $val = if ($i -le 20) { 'prefixxyzsuffix' } else { 'ordinary' }
        New-ADObject -Name ('item{0:D4}' -f $i) -Type contact -Path $ou -OtherAttributes @{ description = $val } -Server $server
    }

    # 2. Search Stats（1.2.840.113556.1.4.970）による 1〜3 文字の中間一致比較関数
    Add-Type -AssemblyName System.DirectoryServices.Protocols
    function Invoke-TupleStatsCheck {
        $cur = (Get-ADObject -Identity $attr.DistinguishedName -Server $server -Properties searchFlags).searchFlags
        "flag=$cur"
        $conn = New-Object System.DirectoryServices.Protocols.LdapConnection("${server}:389")
        $conn.AuthType = [System.DirectoryServices.Protocols.AuthType]::Negotiate
        $conn.SessionOptions.ProtocolVersion = 3
        $conn.Bind()
        try {
            $format = '{' + ('i' * 9) + 'ai' + 'a' + ('i' * 14) + '}'
            foreach ($needle in 'x', 'xy', 'xyz') {
                for ($run = 1; $run -le 3; $run++) {
                    $filter = "(description=*$needle*)"
                    $req = New-Object System.DirectoryServices.Protocols.SearchRequest($ou, $filter, 'OneLevel', @('1.1'))
                    $ctrl = New-Object System.DirectoryServices.Protocols.DirectoryControl('1.2.840.113556.1.4.970', [byte[]]@(1, 0, 0, 0), $true, $true)
                    [void]$req.Controls.Add($ctrl)
                    $res = [System.DirectoryServices.Protocols.SearchResponse]$conn.SendRequest($req)
                    $statCtrl = $res.Controls | Where-Object Type -eq '1.2.840.113556.1.4.970' | Select-Object -First 1
                    $s = [System.DirectoryServices.Protocols.BerConverter]::Decode($format, $statCtrl.GetValue())
                    "filter=$filter run=$run results=$($res.Entries.Count) returned=$($s[5]) visited=$($s[7]) index=$($s[11].TrimEnd([char]0)) pages=$($s[13]) call_ms=$($s[3])"
                }
            }
        } finally {
            $conn.Dispose()
        }
    }

    $t0 = Get-Date
    Invoke-TupleStatsCheck

    # 3. ビット 32 を外してインデックス削除後に比較し、再度ビット 32 を付けて比較
    Set-ADObject -Identity $attr.DistinguishedName -Server $server -Replace @{ searchFlags = ($origFlags -band (-bnot 32)) }
    $dse.Put('schemaUpdateNow', 1); $dse.SetInfo(); Start-Sleep -Seconds 5
    Invoke-TupleStatsCheck

    Set-ADObject -Identity $attr.DistinguishedName -Server $server -Replace @{ searchFlags = ($origFlags -bor 32) }
    $dse.Put('schemaUpdateNow', 1); $dse.SetInfo(); Start-Sleep -Seconds 5
    Invoke-TupleStatsCheck

    # 4. インデックス削除・作成イベント（1840, 1464, 1137）の確認
    Get-WinEvent -ComputerName 'dc01' -FilterHashtable @{
        LogName   = 'Directory Service'
        Id        = 1840, 1464, 1137
        StartTime = $t0
    } | Where-Object { $_.Message -match 'description|INDEX_T_' } |
        Sort-Object TimeCreated, RecordId |
        Select-Object TimeCreated, Id, RecordId, Message
} finally {
    # 5. 元の searchFlags への復元とテスト用 OU の削除
    Set-ADObject -Identity $attr.DistinguishedName -Server $server -Replace @{ searchFlags = $origFlags }
    $dse.Put('schemaUpdateNow', 1); $dse.SetInfo()
    if (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$ou'" -Server $server -ErrorAction SilentlyContinue) {
        Remove-ADOrganizationalUnit -Identity $ou -Recursive -Server $server -Confirm
    }
}
```

<a id="ch17-screen-verify-15-15" name="ch17-screen-verify-15-15"></a>

![画面17-18 tuple ビットの変更前後の検索統計](../images/captures/VERIFY-17-15.png)

**画面17-18**　tuple ビットの変更前後の検索統計

[画面17-18](#ch17-screen-verify-15-15)では、`flag=32`（tuple インデックス ON）、`flag=0`（ビット解除 OFF）、`flag=32`（再設定 ON）の3段階で検索統計を比べています。

| `fTUPLEINDEX`（ビット `32`） | 検索フィルター | 返却件数 | アクセスしたエントリ数（`visited`） | 参照ページ数 | 使われたインデックス |
| --- | --- | --- | --- | --- | --- |
| ON（`flag=32`） | `(description=*x*)` / `(description=*xy*)`（1〜2文字） | `20` 件 | `1,000` 件 | `15,159` | `PDNT_index`（tuple 対象外のため全件走査） |
| ON（`flag=32`） | `(description=*xyz*)`（3文字以上） | `20` 件 | **`20` 件** | `447`〜`455` | `INTERSECT_INDEX`（tuple インデックスが有効） |
| OFF（`flag=0`） | `(description=*xyz*)`（3文字以上） | `20` 件 | `1,000` 件 | `15,159` | `PDNT_index`（削除されたため全件走査へ戻る） |

インデックスの削除・作成完了は、上のスクリプト末尾の `Get-WinEvent` に加えて、対象 DC の **イベントビューアー（`eventvwr.msc`）** でも確認できます。`Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service）を開き、右ペインの `Filter Current Log...`（現在のログをフィルター）でイベント ID `1840,1464,1137` を指定してください。記録される3つのイベントの役割は次のとおりです。

| イベント ID | ログ名 | ソース | 主な記録内容 | ここからわかること |
| --- | --- | --- | --- | --- |
| `1840` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | 不要になった substring インデックス（`description`）を削除 | ビット `32` の解除がデータベース側のインデックス削除まで完了した |
| `1464` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | 新しい tuple インデックス（`INDEX_T_0000000D`）の自動作成を開始 | スキーマ更新を受けてバックグラウンド構築が始まった |
| `1137` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | インデックスの作成が完了 | `schemaUpdateNow` の後、検索計画で新インデックスを使える状態になった |

`schemaUpdateNow` の呼び出し完了と実際のインデックス作成完了は別であるため、性能を比較する際はイベント `1137`（削除時は `1840`）の記録を確認してから測定します。

<a id="ch17-observe-query-limits" name="ch17-observe-query-limits"></a>

### 4.7 LDAP ポリシーの設定値と検索の打ち切りを確認する

ページングを使わない検索はクライアント側で無制限を指定してもサーバーのクエリポリシー（既定 `MaxPageSize=1000`）で打ち切られます（[3.3節](#ch17-query-limits)）。

<a id="ch17-screen-verify-15-06-a-section" name="ch17-screen-verify-15-06-a-section"></a>

#### 4.7.1 PowerShell でページングなしの検索とページングありの検索の件数の違いを確認する

1,000件を超えるオブジェクトがある OU に対して、ページングなしの検索と `PageSize` を指定したページング検索を実行し、`MaxPageSize`（既定 `1000`）による打ち切りと全件取得の違いを確認します（[3.3.2節](#ch17-query-limits-b8cdd1b)）。

```powershell
$root = [ADSI]'LDAP://dc01.ad.example.com/OU=Bulk,DC=ad,DC=example,DC=com'

$s1 = New-Object System.DirectoryServices.DirectorySearcher($root, '(objectClass=contact)')
$s1.SizeLimit = 0
$r1 = $s1.FindAll(); "Non-paged (SizeLimit=0) count: $($r1.Count)"; $r1.Dispose()

$s2 = New-Object System.DirectoryServices.DirectorySearcher($root, '(objectClass=contact)')
$s2.PageSize = 500
$r2 = $s2.FindAll(); "Paged (PageSize=500) count: $($r2.Count)"; $r2.Dispose()
```

<a id="ch17-screen-verify-15-06-a" name="ch17-screen-verify-15-06-a"></a>

![画面17-19 PowerShell でページングなしの検索とページングありの検索の件数を比べる](../images/captures/VERIFY-17-06-a.png)

**画面17-19**　PowerShell でページングなしの検索とページングありの検索の件数を比べる

連絡先が1,600件ある OU（`OU=Bulk`）を、ページングを使わない検索と使う検索で数えると、[画面17-19](#ch17-screen-verify-15-06-a)と[画面17-20](#ch17-screen-verify-15-06-b)のようになります。[画面17-19](#ch17-screen-verify-15-06-a)は、PowerShell の `[adsisearcher]`（.NET の `DirectorySearcher`）で `(objectClass=contact)` を検索した結果です。`SizeLimit` を 0 にしても `FindAll().Count` は 1000 で止まり、`PageSize` を 500 にしてページングを使うと1,600件すべてが返ります。1000 は、サーバー側の上限 `MaxPageSize` の既定値と同じです（[画面17-21](#ch17-screen-verify-15-08)）。同じ OU を `Get-ADObject` で数えても 1,600 になりますが、これは AD Web Services が内部でページングして集めた結果であり、ページングを使わない LDAP アプリケーションが同じ件数を得られることを意味しません。

<a id="ch17-screen-verify-15-06-b" name="ch17-screen-verify-15-06-b"></a>

![画面17-20 ldp でのページングなしの検索は1000件で打ち切られる](../images/captures/VERIFY-17-06-b.png)

**画面17-20**　ldp でのページングなしの検索は1000件で打ち切られる

[画面17-20](#ch17-screen-verify-15-06-b)は、`ldp.exe` で Search の Options の Size limit を 0 にし、Scope を `One Level`、Attributes を `1.1` にして、ページングを使わない検索（`ldap_search_s`）を実行した結果です。`Error: Search: Size Limit Exceeded. <4>` と `Result <4>: (null)` に続いて `Getting 1000 entries:` が表示されています。1,000件は受け取れたものの、最終結果は成功ではなく、上限に達して打ち切られたことを示しています。

ページング制御のオン／オフによる結果の違いをまとめます（対象 OU に1,600件の連絡先がある場合）。

| ページング制御 | 指定設定 | 返る件数 | 最終ステータス |
| --- | --- | --- | --- |
| OFF（ページングなしの検索） | `PageSize` なし・`SizeLimit = 0` | `1,000` 件で打ち切り | `Size Limit Exceeded (4)`（未取得の600件が欠落） |
| ON（ページング検索） | `PageSize = 500` | **`1,600` 件すべて取得** | 成功（`cookie` を使って 4ページに分けて完走） |

<a id="ch17-screen-verify-15-08-section" name="ch17-screen-verify-15-08-section"></a>

#### 4.7.2 Default Query Policy の設定値と適用先を確認する

`dc01` から Default Query Policy の `lDAPAdminLimits` と、DC の `NTDS Settings` および所属サイトの `NTDS Site Settings` における `queryPolicyObject` の設定有無を確認します（[3.3.3節](#ch17-query-limits-d43e7be)）。

```powershell
$dse = Get-ADRootDSE -Server 'dc01'
$config = $dse.configurationNamingContext
Get-ADObject -Server 'dc01' -SearchBase $config `
    -LDAPFilter '(&(objectClass=queryPolicy)(cn=Default Query Policy))' `
    -Properties lDAPAdminLimits |
    Select-Object -ExpandProperty lDAPAdminLimits

Get-ADObject -Server 'dc01' -Identity $dse.dsServiceName -Properties queryPolicyObject |
    Select-Object DistinguishedName, queryPolicyObject
$siteDn = ($dse.dsServiceName -split ',', 4)[3]
Get-ADObject -Server 'dc01' -Identity "CN=NTDS Site Settings,$siteDn" -Properties queryPolicyObject |
    Select-Object DistinguishedName, queryPolicyObject
```

<a id="ch17-screen-verify-15-08" name="ch17-screen-verify-15-08"></a>

![画面17-21 Default Query Policy の設定値を読み取る](../images/captures/VERIFY-17-08.png)

**画面17-21**　Default Query Policy の設定値を読み取る

管理者の PowerShell で、`Get-ADRootDSE` から構成 NC の DN を得て Default Query Policy の `lDAPAdminLimits` を読み取ります。続けてルートドメインの DC の NTDS Settings と、所属サイトの NTDS Site Settings の `queryPolicyObject` を確認すると、[画面17-21](#ch17-screen-verify-15-08)のようになります。`lDAPAdminLimits` には13個の `名前=値` が並び、[3.3.3節](#ch17-query-limits-d43e7be)の表の既定値と同じ `InitRecvTimeout=120`、`MaxConnections=5000`、`MaxConnIdleTime=900`、`MaxPageSize=1000`、`MaxQueryDuration=120`、`MaxValRange=1500` が含まれます。`MaxDatagramRecv=4096`、`MaxNotificationPerConn=5`、`MaxPoolThreads=4` も、[3.3.3節](#ch17-query-limits-d43e7be)の表の既定値と同じ値で明示されています。3.3.3節の表にある `MinResultSets`、`MaxResultSetsPerConn`、`MaxDirSyncDuration`、`MaxPercentDirSyncRequests`、`MaxBatchReturnMessages` の行はありませんが、値が書かれていないポリシーには仕様の既定値（3、10、60秒、100%、1100）が使われます。逆に、3.3.3節の表にない `MaxActiveQueries=20` の行が残っていますが、3.3.3節で述べたとおり、これは Windows Server 2025 では働きません。NTDS Settings と NTDS Site Settings の `queryPolicyObject` はどちらも空なので、上の順序に従って、この DC には Default Query Policy が適用されていることがわかります。

DC が使うポリシーは、DC、サイト、Default Query Policy の順で決まるので、同じ検索でも、送る DC によって上限が違うことがあります。ある DC では成功した検索が別の DC では上限に達する場合は、ページングを使っているかと、その DC にどのポリシーが適用されているかを、別々に調べてください。rootDSE の `supportedLDAPPolicies` に名前があるのは、その DC がそのポリシーに対応していることを示すだけで、管理者がどの値を設定したかは、`queryPolicy` オブジェクトの `lDAPAdminLimits` を読まないとわかりません（[画面17-21](#ch17-screen-verify-15-08)）。

<a id="ch17-observe-paging-and-range" name="ch17-observe-paging-and-range"></a>

### 4.8 大きなグループの属性値の取得範囲を確認する

1つのグループが `MaxValRange`（既定 `1500`）を超えるメンバーを持つ場合、範囲指定なしの要求では `member` が空で返り、アプリケーションは `member;range=…` 属性名で分割取得する必要があります（[2.9節](#ch17-paging-and-range)）。

<a id="ch17-screen-verify-15-09-section" name="ch17-screen-verify-15-09-section"></a>

#### 4.8.1 member が空に見える range 付き応答の確認

`MaxValRange`（既定 `1500`）を超えるメンバーを持つグループに対して、範囲指定なしで `member` を要求したときの応答属性名と、`member;range=1500-*` で残りを取得したときの終端表記を確認します（[2.9.6節](#ch17-paging-and-range-54acf63)）。

```powershell
$searcher = [adsisearcher]'(&(objectClass=group)(cn=G-Bulk))'
$searcher.SearchRoot = [ADSI]'LDAP://dc01.ad.example.com/DC=ad,DC=example,DC=com'
[void]$searcher.PropertiesToLoad.Add('member')
$res1 = $searcher.FindOne()
$res1.Properties.PropertyNames | ForEach-Object { "$_ : count=$($res1.Properties[$_].Count)" }

$searcher.PropertiesToLoad.Clear()
[void]$searcher.PropertiesToLoad.Add('member;range=1500-*')
$res2 = $searcher.FindOne()
$res2.Properties.PropertyNames | ForEach-Object { "$_ : count=$($res2.Properties[$_].Count)" }
```

<a id="ch17-screen-verify-15-09" name="ch17-screen-verify-15-09"></a>

![画面17-22 member が空に見える range 付き応答を読む](../images/captures/VERIFY-17-09.png)

**画面17-22**　member が空に見える range 付き応答を読む

1,600件の連絡先をメンバーに持つグループ `G-Bulk` を `[adsisearcher]` で検索し、`PropertiesToLoad` に `member` だけを指定して、返った属性名（`PropertyNames`）と値の数を表示すると、[画面17-22](#ch17-screen-verify-15-09)のようになります。1回目の応答の属性名は `member;range=0-1499`、`member`、`adspath` の3つで、`member` の値は0件、`member;range=0-1499` の値は1,500件です。`member` という名前だけを確認すると、1,600人のメンバーがいるグループを空だと誤認することがわかります。次に、`PropertiesToLoad` を `member;range=1500-*` に変えて検索すると、属性名は `member;range=1500-*` と `adspath` になり、残りの100件が返ります。終端が `*` なので、これで最後の値まで取得できたことがわかります。1回目が1500件で区切られたのは、`MaxValRange` が 1500 だからです（[画面17-21](#ch17-screen-verify-15-08)）。

範囲を付けずに要求した `member` が値なしで返り、`member;range=0-1499` のような名前に値が入る応答（[画面17-22](#ch17-screen-verify-15-09)）も、アプリケーションは正しく扱う必要があります。属性名が `member` と完全に一致するものだけを読むライブラリや処理では、range 付きの名前を見落として、メンバーのいないグループだと判定してしまいます。属性名に付く `;range=…` のオプションは、どこまで取得したかを表す情報です。

<a id="ch17-observe-paging-range" name="ch17-observe-paging-range"></a>

#### 4.8.2 System.DirectoryServices.Protocols でページング cookie・MaxPageSize・SizeLimit・range 取得を確認する

`System.DirectoryServices.Protocols` でスキーマ NC の属性定義を検索し、ページサイズ `500` での cookie の推移と、`2000` を指定してもサーバー側の `MaxPageSize`（`1000`）で丸められる動作を確認します。続けて、ページングなしの検索で `SizeLimit = 5` を超えたときの例外と、`member;range=0-1` 指定時の応答属性名も確かめます（[2.9.1節](#ch17-paging-and-range-f0dbeaf)、[2.9.5節](#ch17-paging-and-range-b6664af)）。

```powershell
Add-Type -AssemblyName System.DirectoryServices.Protocols
$c = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:389')
$c.SessionOptions.ProtocolVersion = 3
$c.Bind()
$sch = (Get-ADRootDSE -Server 'dc01').schemaNamingContext

$req = New-Object System.DirectoryServices.Protocols.SearchRequest($sch, '(objectClass=attributeSchema)', 'OneLevel', @('1.1'))
$pc = New-Object System.DirectoryServices.Protocols.PageResultRequestControl(500)
[void]$req.Controls.Add($pc)
$pg = 0
do {
    $pg++
    $r = $c.SendRequest($req)
    $pr = $r.Controls | Where-Object { $_ -is [System.DirectoryServices.Protocols.PageResultResponseControl] }
    "page $pg : entries=$($r.Entries.Count) cookieLen=$($pr.Cookie.Length)"
    $pc.Cookie = $pr.Cookie
} while ($pr.Cookie.Length -gt 0)

$req2 = New-Object System.DirectoryServices.Protocols.SearchRequest($sch, '(objectClass=attributeSchema)', 'OneLevel', @('1.1'))
[void]$req2.Controls.Add((New-Object System.DirectoryServices.Protocols.PageResultRequestControl(2000)))
$r2 = $c.SendRequest($req2)
"pageSize=2000 -> entries=$($r2.Entries.Count)"

$req3 = New-Object System.DirectoryServices.Protocols.SearchRequest($sch, '(objectClass=attributeSchema)', 'OneLevel', @('1.1'))
$req3.SizeLimit = 5
try {
    $r3 = $c.SendRequest($req3)
    "SizeLimit=5 -> $($r3.ResultCode) entries=$($r3.Entries.Count)"
} catch {
    "SizeLimit=5 -> $($_.Exception.Message)"
}

$gdn = (Get-ADGroup -Server 'dc01' -Identity 'Administrators').DistinguishedName
$req4 = New-Object System.DirectoryServices.Protocols.SearchRequest($gdn, '(objectClass=*)', 'Base', @('member;range=0-1'))
$r4 = $c.SendRequest($req4)
$k = @($r4.Entries[0].Attributes.AttributeNames)[0]
"range req 0-1 (Administrators) -> attr=$k count=$($r4.Entries[0].Attributes[$k].Count)"
$c.Dispose()
```

<a id="ch17-screen-verify-15-18" name="ch17-screen-verify-15-18"></a>

![画面17-23 ページング cookie 推移・pageSize=2000 丸め・SizeLimit 超過・range 取得](../images/captures/VERIFY-17-18.png)

**画面17-23**　ページング cookie 推移・pageSize=2000 丸め・SizeLimit 超過・range 取得

[画面17-23](#ch17-screen-verify-15-18)では、スキーマ NC の属性定義（1,514件）に対するページサイズ `500` の検索で、1〜3ページ目は `entries=500` と非空の `cookie`（`800`／`768` バイト）が返り、最終の 4ページ目で `entries=14` と `cookieLen=0` が返って終端が示されています。クライアントが `PageResultRequestControl(2000)` を送っても 1ページあたり `1000` 件（`MaxPageSize`）に制限され、ページングなしで `SizeLimit = 5` を指定すると `The size limit was exceeded` の例外になります。また、`Administrators` グループに対して `member;range=0-1` を要求すると、応答の属性名にも `member;range=0-1`（`count=2`）が付与されて返ることが確認できます。

<a id="ch17-observe-search-controls" name="ch17-observe-search-controls"></a>

### 4.9 LDAP の制御による検索結果の違いを確認する

VLV、ASQ、Show Deleted、サーバー側ソートは、いずれも要求に制御を付与し、応答制御の結果コードと合わせて成否を判断します（[3.4節](#ch17-search-controls)）。

<a id="ch17-screen-verify-15-11-section" name="ch17-screen-verify-15-11-section"></a>

#### 4.9.1 VLV で取得するソート順の一部分を確認する

1,600件の連絡先がある OU に対して、サーバー側ソート（`cn` の降順）と VLV（`0, 4, 801`）を組み合わせて検索し、指定した位置の窓の5件だけを取得できることを確認します（[3.4.3節](#ch17-search-controls-daea641)）。

```powershell
$searcher = New-Object System.DirectoryServices.DirectorySearcher(
    [ADSI]'LDAP://dc01.ad.example.com/OU=Bulk,DC=ad,DC=example,DC=com',
    '(objectClass=contact)',
    @('cn'),
    [System.DirectoryServices.SearchScope]::OneLevel
)
$searcher.Sort = New-Object System.DirectoryServices.SortOption('cn', [System.DirectoryServices.SortDirection]::Descending)
$searcher.VirtualListView = New-Object System.DirectoryServices.DirectoryVirtualListView(0, 4, 801)
$res = $searcher.FindAll()
$res | ForEach-Object { $_.Properties['cn'][0] }
"ApproximateTotal: $($searcher.VirtualListView.ApproximateTotal)"
$res.Dispose()
```

<a id="ch17-screen-verify-15-11" name="ch17-screen-verify-15-11"></a>

![画面17-24 ソート順の窓だけを VLV で取得する](../images/captures/VERIFY-17-11.png)

**画面17-24**　ソート順の窓だけを VLV で取得する

連絡先が1,600件ある OU（`OU=Bulk`）を `[adsisearcher]` で one-level の範囲で検索し、`Sort` に `cn` の降順の `SortOption` を、`VirtualListView` に `DirectoryVirtualListView` の `0,4,801`（ターゲットの前に0件、後に4件、ターゲットは801番目）を指定すると、[画面17-24](#ch17-screen-verify-15-11)のようになります。返ったのは `bulk0800`、`bulk0799`、`bulk0798`、`bulk0797`、`bulk0796` の5件です。連絡先の名前は `bulk0001` から `bulk1600` までの連番なので、降順の801番目は `bulk0800` であり、位置がソートの順で数えられていることがわかります。`ApproximateTotal` は、サーバーが見積もった全体の件数で、1600 です。1,600件をすべて受け取らなくても、表示したい窓の5件だけを取得できます。

<a id="ch17-screen-verify-15-12-section" name="ch17-screen-verify-15-12-section"></a>

#### 4.9.2 ASQ によるグループメンバーの検索を確認する

グループの DN を起点に `SearchScope` を `Base`、`AttributeScopeQuery` を `member` に設定して検索し、メンバー先に対するフィルター適用と1段のみの展開、および `Base` 以外のスコープが拒否されることを確認します（[3.4.6節](#ch17-search-controls-962bbe9)）。確認用の入れ子グループ（`G-Child`・`G-Parent`）はこの節で一時作成し、末尾で削除します。

```powershell
$peopleDn = 'OU=People,DC=ad,DC=example,DC=com'
New-ADGroup -Name 'G-Child' -SamAccountName 'G-Child-People' -GroupScope Global -Path "OU=Osaka,$peopleDn" -Server 'dc01' -ErrorAction SilentlyContinue
New-ADGroup -Name 'G-Parent' -SamAccountName 'G-Parent-People' -GroupScope Global -Path $peopleDn -Server 'dc01' -ErrorAction SilentlyContinue
Add-ADGroupMember -Identity "CN=G-Child,OU=Osaka,$peopleDn" -Members 'ren-tokyo' -Server 'dc01' -ErrorAction SilentlyContinue
Add-ADGroupMember -Identity "CN=G-Parent,$peopleDn" -Members 'aoi', "CN=G-Child,OU=Osaka,$peopleDn" -Server 'dc01' -ErrorAction SilentlyContinue

try {
    $group = [ADSI]'LDAP://dc01.ad.example.com/CN=G-Parent,OU=People,DC=ad,DC=example,DC=com'
    foreach ($f in '(objectClass=*)', '(objectClass=user)') {
        $s = New-Object System.DirectoryServices.DirectorySearcher($group, $f, @('distinguishedName'), 'Base')
        $s.AttributeScopeQuery = 'member'
        $r = $s.FindAll()
        "Filter=$f -> $(($r | ForEach-Object { $_.Path }) -join '; ')"
        $r.Dispose()
    }
} finally {
    Remove-ADGroup -Identity "CN=G-Parent,$peopleDn" -Server 'dc01' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADGroup -Identity "CN=G-Child,OU=Osaka,$peopleDn" -Server 'dc01' -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch17-screen-verify-15-12" name="ch17-screen-verify-15-12"></a>

![画面17-25 ASQ でグループのメンバー先を検索する](../images/captures/VERIFY-17-12.png)

**画面17-25**　ASQ でグループのメンバー先を検索する

`[adsisearcher]` の `SearchRoot` をグループ `G-Parent` にし、`SearchScope` を `Base`、`AttributeScopeQuery` を `member` にして検索すると、[画面17-25](#ch17-screen-verify-15-12)のようになります。フィルターが `(objectClass=*)` のときは、`G-Parent` の直接のメンバーである `CN=Aoi` と `CN=G-Child` の2件の `Path` が返ります。`G-Child` のメンバーの Ren は返らないので、ASQ がたどるのは `member` の1段だけであることがわかります。`Filter` を `(objectClass=user)` に変えると Aoi の1件だけになり、フィルターがメンバーの側に適用されていることがわかります。`SearchScope` を `Subtree` に変えようとすると、`Exception setting "SearchScope": "When AttributeScopeQuery is specified, only SearchScope.Base is supported."` というエラーになります。これは .NET の `DirectorySearcher` が、検索を送る前にクライアントの側で設定を拒否したもので、サーバーの応答ではありません。

<a id="ch17-screen-verify-15-13-a-section" name="ch17-screen-verify-15-13-a-section"></a>

#### 4.9.3 削除済みユーザーの表示と検索の制御を確認する

AD Recycle Bin が有効なドメインで削除済みユーザーを通常の検索と `Show Deleted`（`1.2.840.113556.1.4.417`）付きの検索で照会し、制御の有無による見え方と削除後の DN・保持属性を確認します（[3.4.8節](#ch17-search-controls-8875055)）。

> [!WARNING]
> ユーザーを削除する操作はディレクトリの状態を変えます。`OU=People,DC=ad,DC=example,DC=com` に作成した専用アカウントに対してのみ実行してください。AD Recycle Bin が有効な環境で元の状態へ戻す場合は、`Get-ADObject -IncludeDeletedObjects -LDAPFilter '(&(isDeleted=TRUE)(sAMAccountName=zed))' | Restore-ADObject` を実行してください。

```powershell
# テスト用 OU に専用ユーザーを作成して削除し、削除済み状態を作る
New-ADUser -Name 'Zed' -SamAccountName 'zed' -Path 'OU=People,DC=ad,DC=example,DC=com' -Server 'dc01'
Remove-ADUser -Identity 'zed' -Confirm:$false -Server 'dc01'

# 通常の検索（Show Deleted 制御なし）
Get-ADObject -Server 'dc01' -LDAPFilter '(sAMAccountName=zed)'

# Show Deleted 制御を付与した検索（PowerShell の -IncludeDeletedObjects 相当）
Get-ADObject -Server 'dc01' -IncludeDeletedObjects `
    -LDAPFilter '(&(isDeleted=TRUE)(sAMAccountName=zed))' `
    -Properties isDeleted, lastKnownParent, sAMAccountName |
    Format-List DistinguishedName, isDeleted, lastKnownParent, sAMAccountName
```

<a id="ch17-screen-verify-15-13-a" name="ch17-screen-verify-15-13-a"></a>

![画面17-26a 通常の検索では削除済みのユーザーは返らない](../images/captures/VERIFY-17-13-a.png)

**画面17-26a**　通常の検索では削除済みのユーザーは返らない

ユーザー `zed` を削除した後に（Recycle Bin は有効）、通常の検索と Show Deleted の制御を付けた検索で探すと、[画面17-26a](#ch17-screen-verify-15-13-a)と[画面17-26b](#ch17-screen-verify-15-13-b)のようになります。[画面17-26a](#ch17-screen-verify-15-13-a)の `Get-ADObject -LDAPFilter '(sAMAccountName=zed)'` は何も返しません。

<a id="ch17-screen-verify-15-13-b" name="ch17-screen-verify-15-13-b"></a>

![画面17-26b Show Deleted の制御を付けると削除済みのユーザーが返る](../images/captures/VERIFY-17-13-b.png)

**画面17-26b**　Show Deleted の制御を付けると削除済みのユーザーが返る

[画面17-26b](#ch17-screen-verify-15-13-b)は `ldp.exe` で、ベース DN をドメインのルート、Scope を Subtree、Filter を `(&(isDeleted=TRUE)(sAMAccountName=zed))` にして2回検索した結果です。制御を付けない1回目（`ldap_search_s`）は `Getting 0 entries:` で、削除済みであることを条件に書いても、制御がなければ見えないことがわかります。2回目は、Search の Options の Controls で Load Predefined から `Return deleted objects`（OID `1.2.840.113556.1.4.417`）を読み込み、制御を送れる Extended の呼び出し（`ldap_search_ext_s`）で実行したもので、`Getting 1 entries:` となります。返ったオブジェクトの DN は `CN=Zed\0ADEL:` に GUID が続く名前で、ドメイン NC 直下の `CN=Deleted Objects` コンテナー配下にあり、`isDeleted` は `TRUE`、`lastKnownParent` は削除する前の OU（`OU=People,…`）です。名前が変わって削除済みのコンテナーに移されているので、元の DN では見つからないことがわかります。Recycle Bin が有効なので、削除済みのオブジェクトにも `sAMAccountName` が残っています。

<a id="ch17-observe-server-sort" name="ch17-observe-server-sort"></a>

#### 4.9.4 サーバー側ソートの応答制御と IsCritical の有無による差を確認する

テスト用 OU に連絡先5件を作成し、`SortRequestControl` による単一キーのソート（規則指定なしと日本語の照合規則 `1.2.840.113556.1.4.1538` 指定）と、AD DS が対応しない 2 キー指定ソートを `IsCritical = $true` と `$false` で送ったときの応答の違いを確認します（[2.3.5節](#ch17-search-messages-cd9dddb)、[3.4.1節](#ch17-search-controls-2b06c96)）。

> [!WARNING]
> テスト用 OU（`OU=Tests,DC=ad,DC=example,DC=com` 配下）と連絡先5件を一時作成してディレクトリを更新します。確認後は作成した一時 OU を確認付き（`-Confirm`）で削除してください。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'SortTest' -Path $base -ProtectedFromAccidentalDeletion:$false -Server 'dc01'
$ou = "OU=SortTest,$base"
$names = @('Sato', 'Aoi', 'Kato', 'Ito', 'Tanaka')
0..4 | ForEach-Object {
    New-ADObject -Type contact -Name "c$_" -Path $ou -Server 'dc01' `
        -OtherAttributes @{ displayName = $names[$_]; sn = $names[$_]; givenName = "G$_" }
}

Add-Type -AssemblyName System.DirectoryServices.Protocols
$c = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:389')
$c.SessionOptions.ProtocolVersion = 3
$c.Bind()

$r1 = New-Object System.DirectoryServices.Protocols.SearchRequest($ou, '(objectClass=contact)', 'OneLevel', @('displayName'))
[void]$r1.Controls.Add((New-Object System.DirectoryServices.Protocols.SortRequestControl('displayName', $false)))
$res1 = $c.SendRequest($r1)
'[no rule] ' + (($res1.Entries | ForEach-Object { $_.Attributes['displayName'][0] }) -join ', ')

$r2 = New-Object System.DirectoryServices.Protocols.SearchRequest($ou, '(objectClass=contact)', 'OneLevel', @('displayName'))
[void]$r2.Controls.Add((New-Object System.DirectoryServices.Protocols.SortRequestControl('displayName', '1.2.840.113556.1.4.1538', $false)))
$res2 = $c.SendRequest($r2)
'[1538 rule] ' + (($res2.Entries | ForEach-Object { $_.Attributes['displayName'][0] }) -join ', ')

foreach ($crit in $true, $false) {
    $r3 = New-Object System.DirectoryServices.Protocols.SearchRequest($ou, '(objectClass=contact)', 'OneLevel', @('displayName'))
    $sc = New-Object System.DirectoryServices.Protocols.SortRequestControl(
        (New-Object System.DirectoryServices.Protocols.SortKey('sn', $null, $false)),
        (New-Object System.DirectoryServices.Protocols.SortKey('givenName', $null, $false))
    )
    $sc.IsCritical = $crit
    [void]$r3.Controls.Add($sc)
    try {
        $res3 = $c.SendRequest($r3)
        $sr = $res3.Controls | Where-Object { $_ -is [System.DirectoryServices.Protocols.SortResponseControl] }
        "[2 keys crit=$crit] LDAP=$($res3.ResultCode) SortRes=$($sr.Result) entries=$($res3.Entries.Count)"
    } catch {
        "[2 keys crit=$crit] ERROR: $($_.Exception.Message)"
    }
}
$c.Dispose()
Remove-ADOrganizationalUnit -Identity $ou -Recursive -Server 'dc01' -Confirm
```

<a id="ch17-screen-verify-15-20" name="ch17-screen-verify-15-20"></a>

![画面17-27 サーバー側ソートの単一キー応答と2キー指定時の IsCritical 差](../images/captures/VERIFY-17-20.png)

**画面17-27**　サーバー側ソートの単一キー応答と2キー指定時の IsCritical 差

[画面17-27](#ch17-screen-verify-15-20)では、単一キー（`displayName`）のソートは、規則指定の有無にかかわらず `Aoi, Ito, Kato, Sato, Tanaka` の昇順で返ります。AD DS が対応しない 2 キー（`sn`・`givenName`）を指定すると、結果は `IsCritical` で分かれます。`IsCritical = $true` では `The server does not support the control. The control is critical.` で検索自体が失敗します。`IsCritical = $false` では、検索の最終結果は `LDAP=Success`（5件返却）ですが、`SortResponseControl` に `SortRes=InappropriateMatching` が返されます。ソートの成否は検索本体の結果コードとは別に応答制御で確認してください。

<a id="ch17-observe-tokengroups-1941" name="ch17-observe-tokengroups-1941"></a>

### 4.10 memberOf・tokenGroups・入れ子照合規則（1941）の違いを確認する

テスト用 OU にユーザーと、入れ子にした2つのグループ（`G-Child` → `G-Parent`）を作成し、`memberOf`、`tokenGroups`、`LDAP_MATCHING_RULE_IN_CHAIN`（`1.2.840.113556.1.4.1941`）で返るグループの違いを比較します。あわせて、構築属性 `tokenGroups` が `-Properties *` に含まれず、検索フィルターにも使えないことを確認します（[2.2.2節](#ch17-ldap-information-model-95d48c4)、[2.4.2節](#ch17-filter-evaluation-f8d5940)、[2.7.8節](#ch17-gc-and-links-7130523)）。

> [!WARNING]
> テスト用 OU（`OU=Tests,DC=ad,DC=example,DC=com` 配下）にユーザーとグループを一時作成してディレクトリを更新します（ユーザーとセキュリティグループの作成で RID も消費されます）。確認後は作成した一時 OU を確認付き（`-Confirm`）で削除してください。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'GroupNestTest' -Path $base -ProtectedFromAccidentalDeletion:$false -Server 'dc01'
$ou = "OU=GroupNestTest,$base"

New-ADUser -Name 'ren' -SamAccountName 'ren' -Path $ou -Server 'dc01'
New-ADGroup -Name 'G-Child' -GroupScope Global -Path $ou -Server 'dc01'
New-ADGroup -Name 'G-Parent' -GroupScope Global -Path $ou -Server 'dc01'
Add-ADGroupMember -Identity "CN=G-Child,$ou" -Members "CN=ren,$ou" -Server 'dc01'
Add-ADGroupMember -Identity "CN=G-Parent,$ou" -Members "CN=G-Child,$ou" -Server 'dc01'

$u = Get-ADUser -Identity 'ren' -Properties memberOf, primaryGroupID -Server 'dc01'
$u | Format-List memberOf, primaryGroupID

$tg = (Get-ADObject -Identity $u.DistinguishedName -Properties tokenGroups -Server 'dc01').tokenGroups | ForEach-Object {
    $s = if ($_ -is [System.Security.Principal.SecurityIdentifier]) { $_ } else { [System.Security.Principal.SecurityIdentifier]::new([byte[]]$_, 0) }
    try { $s.Translate([System.Security.Principal.NTAccount]).Value } catch { $s.Value }
}
"tokenGroups ($($tg.Count)): $($tg -join ', ')"

Get-ADGroup -SearchBase $ou -LDAPFilter "(member:1.2.840.113556.1.4.1941:=$($u.DistinguishedName))" -Server 'dc01' |
    Select-Object Name | Format-Table -AutoSize

"Properties * contains tokenGroups: $((Get-ADObject -Identity $u.DistinguishedName -Properties * -Server 'dc01').PropertyNames -contains 'tokenGroups')"
try {
    Get-ADObject -LDAPFilter '(tokenGroups=*)' -ResultSetSize 1 -Server 'dc01'
} catch {
    '[filter tokenGroups] ' + $_.Exception.Message
}

Remove-ADUser -Identity 'ren' -Server 'dc01' -Confirm
Remove-ADGroup -Identity "CN=G-Child,$ou" -Server 'dc01' -Confirm
Remove-ADGroup -Identity "CN=G-Parent,$ou" -Server 'dc01' -Confirm
Remove-ADOrganizationalUnit -Identity $ou -Recursive -Server 'dc01' -Confirm
```

<a id="ch17-screen-verify-15-17" name="ch17-screen-verify-15-17"></a>

![画面17-28 memberOf・tokenGroups・1941 照合規則の差と構築属性フィルター拒否](../images/captures/VERIFY-17-17.png)

**画面17-28**　memberOf・tokenGroups・1941 照合規則の差と構築属性フィルター拒否

[画面17-28](#ch17-screen-verify-15-17)では、同じユーザー `ren` に対する3つの取得方法で結果が分かれます。`memberOf` は直接所属の `G-Child` のみを返します（プライマリグループの `Domain Users` は `primaryGroupID: 513` 側です）。`1941` の照合規則は入れ子のリンクをたどって `G-Child` と `G-Parent` の2件を返します。Base 検索で取得した構築属性 `tokenGroups` は `BUILTIN\Users`・`Domain Users`・`G-Child`・`G-Parent` の4件の SID を返します。また、`-Properties *` には構築属性である `tokenGroups` が含まれず（`False`）、`(tokenGroups=*)` をフィルターに渡すと `A Filter was passed that uses constructed attributes`（`inappropriateMatching` 相当）で拒否されます。

<a id="ch17-observe-sd-flag-control" name="ch17-observe-sd-flag-control"></a>
<a id="ch17-observe-deny-lc-hidden" name="ch17-observe-deny-lc-hidden"></a>

### 4.11 SecurityDescriptorFlagControl と ListContents 拒否 ACE による見え方の差を確認する

`SecurityDescriptorFlagControl` に指定するビットマスク（`1`＝Owner のみ、`7`＝Owner＋Group＋DACL、`15`＝SACL を含む全体）によって、返却される `nTSecurityDescriptor` のバイト数と含まれる ACL が変わることを確認します。あわせて、`OU=Hidden` に `ListContents`（`LC`）の拒否 ACE を設定すると配下のオブジェクトが検索結果に現れなくなることを確かめます（[2.8.1節](#ch17-search-visibility-11aa42a)、[2.8.3節](#ch17-search-visibility-2e52a24)）。

> [!WARNING]
> 後半の確認ではテスト用 OU（`OU=Tests,DC=ad,DC=example,DC=com` 配下）とユーザーを作成し、`OU=Hidden` の DACL に `dsacls` で拒否 ACE を設定します。実運用 OU の DACL は変更せず、確認後は一時 OU ごと確認付き（`-Confirm`）で削除してください。

```powershell
# 1. SecurityDescriptorFlagControl による取得部分の切り替え
Add-Type -AssemblyName System.DirectoryServices.Protocols
$c = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:389')
$c.SessionOptions.ProtocolVersion = 3
$c.Bind()
$dn = 'OU=Domain Controllers,DC=ad,DC=example,DC=com'

@('Owner', 'Owner+Group+Dacl', 'All(incl.Sacl)') | ForEach-Object {
    $req = New-Object System.DirectoryServices.Protocols.SearchRequest($dn, '(objectClass=*)', 'Base', @('nTSecurityDescriptor'))
    $mask = switch ($_) { 'Owner' { 1 } 'Owner+Group+Dacl' { 7 } default { 15 } }
    [void]$req.Controls.Add((New-Object System.DirectoryServices.Protocols.SecurityDescriptorFlagControl($mask)))
    $r = $c.SendRequest($req)
    $b = [byte[]]$r.Entries[0].Attributes['nTSecurityDescriptor'].GetValues([byte[]])[0]
    $sd = New-Object System.Security.AccessControl.RawSecurityDescriptor($b, 0)
    [pscustomobject]@{
        Request = $_
        Bytes   = $b.Length
        HasDacl = ($null -ne $sd.DiscretionaryAcl)
        HasSacl = ($null -ne $sd.SystemAcl)
    }
} | Format-Table -AutoSize
$c.Dispose()

# 2. 親 OU への ListContents（LC）拒否 ACE による不可視化の確認と片付け
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou = "OU=AclVisTest,$base"
$hou = "OU=Hidden,$ou"
$nb = (Get-ADDomain -Server 'dc01').NetBIOSName

try {
    New-ADOrganizationalUnit -Name 'AclVisTest' -Path $base -ProtectedFromAccidentalDeletion:$false -Server 'dc01'
    New-ADOrganizationalUnit -Name 'Hidden' -Path $ou -ProtectedFromAccidentalDeletion:$false -Server 'dc01'

    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    New-ADUser -Name 'test-reader' -SamAccountName 'test-reader' -Path $ou -AccountPassword $pw -Enabled $true -Server 'dc01'
    New-ADUser -Name 'kai' -SamAccountName 'kai' -Path $hou -Server 'dc01'

    dsacls $hou /D "$nb\test-reader:LC" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "dsacls failed: $LASTEXITCODE" }
    $cred = New-Object System.Management.Automation.PSCredential("$nb\test-reader", $pw)
    "Admin sees in Hidden: $(@(Get-ADUser -Server 'dc01' -SearchBase $hou -Filter *).Count)"
    "Reader sees in Hidden (Deny LC): $(@(Get-ADUser -Server 'dc01' -SearchBase $hou -Filter * -Credential $cred -ErrorAction SilentlyContinue).Count)"
} finally {
    Remove-ADUser -Identity 'kai' -Server 'dc01' -Confirm -ErrorAction SilentlyContinue
    Remove-ADUser -Identity 'test-reader' -Server 'dc01' -Confirm -ErrorAction SilentlyContinue
    if (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$ou'" -Server 'dc01' -ErrorAction SilentlyContinue) {
        Remove-ADOrganizationalUnit -Identity $ou -Recursive -Server 'dc01' -Confirm
    }
}
```

<a id="ch17-screen-verify-15-22" name="ch17-screen-verify-15-22"></a>

![画面17-29 Owner のみ・Owner+Group+DACL・All（SACL 含む）要求時のバイト数と構造差](../images/captures/VERIFY-17-22.png)

**画面17-29**　Owner のみ・Owner+Group+DACL・All（SACL 含む）要求時のバイト数と構造差

<a id="ch17-screen-verify-15-24" name="ch17-screen-verify-15-24"></a>

![画面17-30 Deny ListContents（LC）設定後の管理者と一般読取ユーザーの検索件数差](../images/captures/VERIFY-17-24.png)

**画面17-30**　Deny ListContents（LC）設定後の管理者と一般読取ユーザーの検索件数差

[画面17-29](#ch17-screen-verify-15-22)では、同じ `OU=Domain Controllers` の `nTSecurityDescriptor` に対して、マスク `1`（`Owner`）では `48` バイト（`HasDacl=False`、`HasSacl=False`）、マスク `7`（`Owner+Group+Dacl`）では `2020` バイト（`HasDacl=True`、`HasSacl=False`）、マスク `15`（`All(incl.Sacl)`）では `2460` バイト（`HasDacl=True`、`HasSacl=True`）が返っています。ここでは `SeSecurityPrivilege` を持つ管理者でバインドしているため、マスク `15` でも SACL が返ります。一般アカウントが不要な SACL ビット（`8`）まで要求すると、権限不足で属性自体が返らなくなるので、DACL の確認にはマスク `7`（または `4`）を指定します[[26]](#ch17-ref-26)。

[画面17-30](#ch17-screen-verify-15-24)では、`OU=Hidden` に読み取り用アカウントへの `LC`（`List Contents`）拒否 ACE を付けると、配下に実在するユーザー `kai` がそのアカウントからの検索では `0` 件（`Reader sees in Hidden (Deny LC): 0`）になり、親コンテナーの `List Contents` 権限がオブジェクトの可視性を決めていることが確認できます[[27]](#ch17-ref-27)。

<a id="ch17-observe-client-ldap-service-reg" name="ch17-observe-client-ldap-service-reg"></a>
<a id="ch17-observe-ldap-sign-only-pktmon" name="ch17-observe-ldap-sign-only-pktmon"></a>

### 4.12 クライアント端末の LDAP 保護設定と署名のみの LDAP 検索通信を確認する

クライアント端末の `HKLM:\SYSTEM\CurrentControlSet\Services\ldap` にある既定の LDAP クライアント保護設定を確認します。続いて、`System.DirectoryServices.Protocols` で署名のみ（`Signing = $true`、`Sealing = $false`）を指定した TCP `389` の LDAP 検索が成功する様子を `pktmon` で確認します（[3.5節](#ch17-connection-bind-94a8ecf)、[3.6節](#ch17-connection-bind-339d0b7)）。

> [!WARNING]
> 後半の `pktmon` によるパケットキャプチャはカーネルレベルで通信を記録するため、クライアントまたは検証用端末のローカル Administrators 権限が必要です。`try / finally` ブロックで必ず `pktmon stop` と `pktmon filter remove` を実行し、生成した一時キャプチャファイル（`.etl`・`.txt`）を削除して終了してください。

```powershell
# 1. クライアント側の LDAP 既定保護レジストリの確認
Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Services\ldap' -ErrorAction SilentlyContinue | Format-List

# 2. TCP 389 上で Signing=True / Sealing=False の LDAP 検索を実行し pktmon で確認
$etl = '.\ldap389.etl'
$txt = '.\ldap389.txt'
pktmon filter remove | Out-Null
pktmon filter add -p 389 | Out-Null
pktmon start --capture --pkt-size 128 --file-name $etl | Out-Null
try {
    Add-Type -AssemblyName System.DirectoryServices.Protocols
    $c = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com')
    $c.SessionOptions.Signing = $true
    $c.SessionOptions.Sealing = $false
    $c.Bind()
    $r = New-Object System.DirectoryServices.Protocols.SearchRequest(
        'DC=ad,DC=example,DC=com',
        '(sAMAccountName=Administrator)',
        'Subtree',
        @('cn')
    )
    $res = $c.SendRequest($r)
    "Sign-only entries: $($res.Entries.Count)"
    $c.Dispose()
} finally {
    pktmon stop | Out-Null
    pktmon filter remove | Out-Null
}
pktmon etl2txt $etl --out $txt | Out-Null
Select-String -Path $txt -Pattern '389' | Select-Object -First 6 | ForEach-Object { $_.Line.Trim() }
Remove-Item -Path $etl, $txt -Force -ErrorAction SilentlyContinue
```

<a id="ch17-screen-verify-15-35" name="ch17-screen-verify-15-35"></a>

![画面17-31 クライアント端末の HKLM\SYSTEM\CurrentControlSet\Services\ldap 設定値](../images/captures/VERIFY-17-35.png)

**画面17-31**　クライアント端末の HKLM\SYSTEM\CurrentControlSet\Services\ldap 設定値

<a id="ch17-screen-verify-15-37" name="ch17-screen-verify-15-37"></a>

![画面17-32 Signing=True/Sealing=False での LDAP 検索結果と TCP 389パケット（pktmon）](../images/captures/VERIFY-17-37.png)

**画面17-32**　Signing=True/Sealing=False での LDAP 検索結果と TCP 389パケット（pktmon）

[画面17-31](#ch17-screen-verify-15-35)では、Windows 11 24H2／Windows Server 2025 世代のクライアントの `Services\ldap` キーに `ldapclientintegrity : 1`（署名要求）と `ldapclientconfidentiality : 1`（暗号化要求）が設定されており、明示的に下げない限りクライアント側から接続の暗号化を交渉することがわかります[[10]](#ch17-ref-10)。続いて[画面17-32](#ch17-screen-verify-15-37)では、セッション設定で暗号化を外して署名のみ（`Signing = $true`、`Sealing = $false`）にした接続でも、TCP `389` 上でバインドと検索が成功し `Sign-only entries: 2`（`LdapConnection` 既定のリフェラル追跡により親ドメインと子ドメイン双方の `Administrator`）が返っています。[LDAP 署名](../GLOSSARY.md#term-ldap-signing)が必須の Windows Server 2025 DC に対しても、LDAPS（`636`）へ切り替えずに TCP `389` の SASL 署名でバインド要件を満たせること（ただし機密属性の取得には `Sealing = $true` または TLS が別途必要であること。[2.8.2節](#ch17-search-visibility-5317d18)）が確認できます。

<a id="ch17-diagnosis" name="ch17-diagnosis"></a>

### 4.13 検索の失敗箇所と処理の負荷を確認する

検索が失敗したり遅かったりするときは、これまでに見た段階のどこに原因があるかを、観測できる情報から絞り込みます。

<a id="ch17-diagnosis-c947c08" name="ch17-diagnosis-c947c08"></a>

#### 4.13.1 切り分けの7つの確認点

検索の失敗や遅さを調べるときは、[図17-18](#figure-17-directory-search-01)の流れに沿って次の7つの確認点を順に確かめると、原因を絞り込みやすいです。確認点ごとの確認対象と、異常が見つかったときの次の確認先を表に示します。

|確認点|確認対象|次に確認すること|
|---|---|---|
|接続先探索|使用した名前とサービス（[SRV](../GLOSSARY.md#term-srv)）、選ばれた DC|サイト、DNS、古いキャッシュ|
|TCP/TLS|接続先、ポート、証明書|通信経路、ファイアウォール、証明書名の一致、発行元の信頼|
|バインド|方式、結果、署名・暗号化|SPN、資格情報、ポリシー|
|検索|ベース DN、スコープ、フィルター、要求する属性|NC、GC 属性集合、ACL|
|結果分割|最終結果、cookie、range 名|上限到達、続きの未取得|
|リフェラル|新接続先と認証|信頼・DNS・資格情報の扱い|
|性能|アクセスしたエントリ数、返った件数、時間|選択性、インデックス、属性量、並列数|

<a id="ch17-diagnosis-a0398b7" name="ch17-diagnosis-a0398b7"></a>
<a id="ch17-observe-1644-diag-toggle" name="ch17-observe-1644-diag-toggle"></a>

#### 4.13.2 検索性能のイベント 1644の記録条件と読み方

検索の負荷を調べる手がかりは、DC の Directory Service ログに記録されるイベント 1644 です（LDAP の署名に関するイベント 2887〜2889 は[第18章 2.8.1節](18-ldap-security.md#ch18-audit-events)で扱います）。イベント 1644 は、診断のレベル（`15 Field Engineering`、既定 `0`）を `5` に上げたときだけ記録され、記録される検索もしきい値で決まります[[39]](#ch17-ref-39)。既定の設定ではイベントが出ないので、1644 が記録されていないことは、負荷の高い検索がないことの証拠にはなりません[[39]](#ch17-ref-39)。

すでに記録されているイベント 1644 をコマンドラインで一覧表示する場合は、次のコマンドも使えます。

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 1644 } -MaxEvents 10 -ErrorAction SilentlyContinue |
    Select-Object TimeCreated, Id, Message
```

一方、実際に `15 Field Engineering` の診断レベルと3つのしきい値を変更してイベント 1644 の記録条件を確かめ、確認後に元の状態へ戻す場合は、対象 DC 自身（例：`dc03`）上の管理者 PowerShell で次の手順を実行します。

> [!WARNING]
> `HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` の `15 Field Engineering` を `5` に引き上げ、特に `NTDS\Parameters` の検索しきい値を小さくすると、すべての LDAP 検索ごとに Directory Service ログへイベント 1644 が大量出力され、DC の CPU・ディスク I/O に負荷がかかります。対象の DC 上でローカル Administrators（または Domain Admins）権限により短時間だけ実施し、`try / finally` で必ず元の診断レベル（既定 `0`）としきい値レジストリの元の有無・値へ戻してください。

```powershell
# 対象 DC（例：dc03）のローカル管理者 PowerShell で実行する
$targetDc = $env:COMPUTERNAME
$diagPath = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics'
$paramPath = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters'
$thresholds = @(
    'Expensive Search Results Threshold',
    'Inefficient Search Results Threshold',
    'Search Time Threshold (msecs)'
)
$origLevel = (Get-ItemProperty -Path $diagPath -Name '15 Field Engineering').'15 Field Engineering'
$origThresholds = @{}
foreach ($name in $thresholds) {
    $p = Get-ItemProperty -Path $paramPath -Name $name -ErrorAction SilentlyContinue
    $origThresholds[$name] = if ($null -ne $p) { $p.$name } else { $null }
}
"Original 15 Field Engineering: $origLevel"

try {
    # 1. 既定のしきい値のままレベルだけ 5 にした場合（小規模検索では 1644 は出ない）
    Set-ItemProperty -Path $diagPath -Name '15 Field Engineering' -Value 5
    $t0 = Get-Date
    Get-ADUser -Server $targetDc -LDAPFilter '(description=*nonexistent1515*)' | Out-Null
    Start-Sleep -Seconds 2
    Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 1644; StartTime = $t0.AddSeconds(-2) } `
        -MaxEvents 3 -ErrorAction SilentlyContinue |
        Select-Object TimeCreated, Id

    # 2. 3 つのしきい値を 1 にして Get-ADUser と Get-ADObject の検索計画を比較する場合
    foreach ($name in $thresholds) {
        New-ItemProperty -Path $paramPath -Name $name -PropertyType DWord -Value 1 -Force | Out-Null
    }
    $t1 = Get-Date
    Get-ADUser -Server $targetDc -LDAPFilter '(department=Engineering)' | Out-Null
    Get-ADObject -Server $targetDc -LDAPFilter '(department=Engineering)' -SearchBase 'DC=ad,DC=example,DC=com' | Out-Null
    Start-Sleep -Seconds 2
    Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 1644; StartTime = $t1 } |
        Where-Object { $_.Message -match 'department=Engineering' } |
        Select-Object TimeCreated, Id, Message
} finally {
    # 3. 診断レベルとしきい値レジストリの元の有無・値を復元する
    Set-ItemProperty -Path $diagPath -Name '15 Field Engineering' -Value $origLevel
    foreach ($name in $thresholds) {
        if ($null -eq $origThresholds[$name]) {
            Remove-ItemProperty -Path $paramPath -Name $name -ErrorAction SilentlyContinue
        } else {
            Set-ItemProperty -Path $paramPath -Name $name -Value $origThresholds[$name]
        }
    }
    $remain = @((Get-Item -Path $paramPath).GetValueNames() | Where-Object { $_ -match 'Threshold' }).Count
    "Restored 15 Field Engineering: $((Get-ItemProperty -Path $diagPath -Name '15 Field Engineering').'15 Field Engineering'), Threshold values remaining: $remain"
}
```

記録されたイベント `1644` は、対象 DC の **イベントビューアー（`eventvwr.msc`）** で確認できます。`Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service）を開き、右ペインの **［現在のログをフィルター］**（`Filter Current Log...`）→ **［XML］** タブ → **［手動でクエリを編集する］** に、次の XPath 1.0 式を指定してください。同じ式は PowerShell の `Get-WinEvent -LogName 'Directory Service' -FilterXPath` でもそのまま使えます。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[(EventID=1644)]]
```

<a id="ch17-screen-verify-15-07-a" name="ch17-screen-verify-15-07-a"></a>

![画面17-33a イベントビューアーで見た Directory Service ログ（診断レベル 5 で記録されたイベント 1644）](../images/captures/VERIFY-17-07-a.png)

**画面17-33a**　イベントビューアーで見た Directory Service ログ（診断レベル 5 で記録されたイベント 1644）

[画面17-33a](#ch17-screen-verify-15-07-a)は、`15 Field Engineering` を `5` に引き上げ、しきい値を下げて未インデックス属性の中間一致検索を実行した際に記録されたイベント `1644` のプロパティ画面です。記録される主な項目は次のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / ソース | `Directory Service` / `Microsoft-Windows-ActiveDirectory_DomainService` | AD DS の検索診断ログ |
| イベント ID | `1644` | しきい値を超えた LDAP 検索の実行計画と統計を記録 |
| レベル / タスク | `Information` / `Field Engineering` | 診断レベル `5` で有効化される詳細計測イベント |
| 主な記録内容 | 接続元クライアント（`[::1]:61590`）、SearchBase（`DC=ad,...`）、フィルター（`(description=*...)`）、スコープ（`subtree`）、要求する属性（`name,objectClass,objectGUID`）、制御（`SDflags:0x7;`）、アクセスしたエントリ数（`Visited entries: 7374`）（下段の `Returned entries` 値・`Used indexes`・所要時間はスクロール下部に続く項目で、全文は[画面17-33b](#ch17-screen-verify-15-07-b)・[画面17-33c](#ch17-screen-verify-15-07-c)を参照） | アプリ側のログがなくても、高負荷な検索元・条件・欠けているインデックスを特定できる |

<a id="ch17-screen-verify-15-07-b" name="ch17-screen-verify-15-07-b"></a>

![画面17-33b 診断レベルとしきい値を設定すると1644 が記録される](../images/captures/VERIFY-17-07-b.png)

**画面17-33b**　診断レベルとしきい値を設定すると1644 が記録される

<a id="ch17-screen-verify-15-07-c" name="ch17-screen-verify-15-07-c"></a>

![画面17-33c イベントビューアーのイベントのプロパティ（全般タブ）で確認した1644（Get-ADObject で送った条件）](../images/captures/VERIFY-17-07-c.png)

**画面17-33c**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した1644（Get-ADObject で送った条件）

<a id="ch17-screen-verify-15-07-b-ev" name="ch17-screen-verify-15-07-b-ev"></a>

![画面17-33d イベントビューアーのイベントのプロパティ（詳細・XML 表示）で確認した1644 の Filter と Visited entries](../images/captures/VERIFY-17-07-b-ev.png)

**画面17-33d**　イベントビューアーのイベントのプロパティ（詳細・XML 表示）で確認した1644 の Filter と Visited entries

<a id="ch17-screen-verify-15-07-d" name="ch17-screen-verify-15-07-d"></a>

![画面17-33e 診断レベルを戻し、しきい値を削除する](../images/captures/VERIFY-17-07-d.png)

**画面17-33e**　診断レベルを戻し、しきい値を削除する

<a id="ch17-screen-verify-15-26" name="ch17-screen-verify-15-26"></a>

![画面17-34 対象 DC の 15 Field Engineering を 5 へ一時変更・検索・元の値へ復元した記録](../images/captures/VERIFY-17-26.png)

**画面17-34**　対象 DC の 15 Field Engineering を 5 へ一時変更・検索・元の値へ復元した記録

`15 Field Engineering` のオン／オフによるイベント `1644` の記録有無は、実機で次の3段階を比べると確認できます（[画面17-33a](#ch17-screen-verify-15-07-a)〜[画面17-33e](#ch17-screen-verify-15-07-d)、[画面17-34](#ch17-screen-verify-15-26)）。

| 設定の状態 | `15 Field Engineering` | 検索しきい値（`NTDS\Parameters`） | 未インデックス検索（`(description=*...*)` など）でのイベント `1644` |
| --- | --- | --- | --- |
| OFF（既定） | `0` | 未設定 | **0件（記録されない）**。高負荷な検索が走っていてもログには現れない |
| ON（レベル `5` のみ） | `5` | 未設定（既定：10,000 / 1,000 エントリ、30,000 ms） | 既定のしきい値を超えた検索だけ記録（小規模環境では0件になり得る） |
| ON（レベル `5` ＋ しきい値引き下げ） | `5` | 各しきい値を `1` などへ一時設定 | **即座に記録（1件以上）**。イベントビューアー（[画面17-33a](#ch17-screen-verify-15-07-a)）や `Get-WinEvent` の本文出力（[画面17-33b](#ch17-screen-verify-15-07-b)）でアクセスしたエントリ数・返却件数・使用インデックス・所要時間を確認できる |
| 元に戻す（OFF） | `0` へ復元 | 追加したしきい値レジストリを削除 | **イベント `1644` の出力が停止**し、ログ肥大化と負荷が元へ戻る |

既定状態（`15 Field Engineering = 0`、しきい値未設定）で `Get-ADUser -LDAPFilter '(department=Engineering)'` や `(description=*...*)` を実行しても、`Directory Service` ログにイベント `1644` は0件です。また、[画面17-34](#ch17-screen-verify-15-26)のように `15 Field Engineering` だけを `5` に引き上げて未インデックス属性の部分一致検索を実行した場合も、既定のしきい値（高負荷判定の `10,000` エントリ、非効率判定の `1,000` エントリ、検索時間 `30,000` ms[[39]](#ch17-ref-39)）に届かない小規模な検索では 1644 は出力されず、確認後に元の `0` へ復元されていることがわかります。

これに対して[画面17-33b](#ch17-screen-verify-15-07-b)は、`15 Field Engineering` を `5` にしたうえで3つのしきい値を `1` に下げてから `Get-ADUser -LDAPFilter '(department=Engineering)'` を実行し、記録された 1644 の `Message` を表示した結果です。本文には、検索のベース DN（ドメインのルート DN）、フィルター、スコープ `subtree`、`Visited entries` の `71`、`Returned entries` の `1`、`Used indexes` の `idx_objectClass:71:N;` が並びます。フィルターを確認すると、`Get-ADUser` が `(department=Engineering)` に `(objectClass=user)` と `(objectCategory=CN=Person,CN=Schema,…)` を AND で加えて送っており、サーバーは `objectClass` のインデックスで候補を71件に絞ってから `department` を調べたことがわかります。同じ `department` の条件だけを ldp で送った[画面17-17](#ch17-screen-verify-15-04)では5,655件のエントリにアクセスしており、この違いは、`Get-ADUser` が自動的に付与したクラスの絞り込み条件によるものです。

インデックスを使えない検索が記録される様子は、`Get-ADObject` で確かめられます。`Get-ADObject -LDAPFilter` は、`Get-ADUser` のように `objectClass` などの条件を加えず、指定したフィルターをそのまま送ります。[画面17-33b](#ch17-screen-verify-15-07-b)と同じ設定（`15 Field Engineering` を `5`、3つのしきい値を `1`）にした DC で、ドメインのルート DN を `-SearchBase` にして `Get-ADObject -LDAPFilter '(department=Engineering)'` を実行し、記録されたイベント `1644` をイベントビューアーの **［イベントのプロパティ］**（**［全般］** タブ）で開くと、[画面17-33c](#ch17-screen-verify-15-07-c)のようになります。`Filter` は `(department=Engineering)` だけで、`Visited entries` が `7545` なのに `Returned entries` は `0` です。`Used indexes` は `DNT_index:2100:N;` で、`department` の値で候補を絞るインデックスは使われていません。`Attributes Preventing Optimization` には `department` が出ており、この属性の条件が最適化を妨げたことがイベントから確認できます。

同じイベントを **［詳細］** タブの XML ビューで開くと（[画面17-33d](#ch17-screen-verify-15-07-b-ev)）、`EventData` の各 `<Data>` 要素としてフィルター文字列やアクセスしたエントリ数が格納されていることが確かめられます。この検索は、ldp で同じ条件を送った[画面17-17](#ch17-screen-verify-15-04)（5,655件のエントリにアクセス、`DNT_index`）と同じ種類です。アクセスしたエントリ数は DC と調べた時期によって変わりますが、`DNT_index` を使い、`department` が最適化を妨げている点は変わりません。

`Visited entries` と `Returned entries` の差、`Used indexes`、`Attributes Preventing Optimization` の3つを確認すれば、大量のエントリにアクセスして少ししか返さない検索を、アプリケーション側の記録がなくても特定できます。

スクリプトの `finally` ブロックは、調べ終わると `15 Field Engineering` を元の値に戻し、しきい値の値を削除するので、ログは増え続けません（[画面17-33e](#ch17-screen-verify-15-07-d)）。最後の `GetValueNames()` で `Threshold` を含む値の数が `0` と表示されるので、しきい値の値が残っていないことがわかります。

<a id="ch17-diagnosis-f80367b" name="ch17-diagnosis-f80367b"></a>

#### 4.13.3 アプリケーションの側で残す記録

DC の診断ログは、常に有効にしておくとログの量と性能の負担が大きいので、調べる対象と期間を決めて有効にしてください。アプリケーションの側でも、どのような検索を送ったかを記録しておくと、遅い検索や失敗した検索の原因を後から追いやすいです。

LDAP の問題を後から調べるために役立つ記録の項目は、次のとおりです。

- 接続：接続先のホストとポート、接続の保護（TLS、署名、暗号化のどれか）、バインドの方式
- 要求：要求の ID、ベース DN、スコープ、値を除いたフィルターの形、要求した属性、付けた制御とページサイズ
- 結果：返った件数、最終結果、cookie や range の終端、かかった時間

これだけあれば、[図17-18](#figure-17-directory-search-01)のどの段階で何が起きたかをたどれます。一方、パスワード、Kerberos のチケット、機密属性の値、個人の値は、そのまま記録しません。

フィルターを記録するときは、利用者が入力した氏名やメールアドレスのような値をハッシュにするかマスクするなどの配慮が要ります。LDAP injection の対策としてエスケープした値でも、ログを読めば個人の情報がわかることに変わりはありません。ログを読める人と、ログを保存する期間も決めておいてください。

パケットを取得しても、TLS や SASL の暗号化（sealing）のために内容が読めないことがあります。Windows Server 2025 や Windows 11 24H2 以降のクライアントでは既定で接続が暗号化されるので[[10]](#ch17-ref-10)、これは通常の状態です。診断のために保護を無効にするのではなく、クライアントのライブラリが記録する要求と結果のログを、DC のイベントと照らし合わせて調べてください。パケットの内容が見えないことは、LDAP が動いていないことを意味しません。

接続が切れて最終結果が返らなかった場合、その原因はタイムアウト、TCP のリセット、TLS の失敗、クライアント側での中断などさまざまです。どの結果コードや例外も「ユーザーがいない」という1つの結果に変換すると、認証、同期、権限の判定で重大な誤りになります（[2.10.5節](#ch17-application-design-ff92a67)）。

<a id="ch17-diagnosis-ad796c8" name="ch17-diagnosis-ad796c8"></a>

#### 4.13.4 性能の原因の分け方と測り方

検索が遅い原因は3つに分かれます。1つ目は、調べる候補が多いのに返す件数が少ない場合で、[画面17-17](#ch17-screen-verify-15-04)の2回目の検索がその例です。このときは、条件の選択性、インデックス、スコープを見直します。2つ目は、返す件数は少なくても、大きな多値属性、セキュリティ記述子、長い文字列の属性を返していて、転送の量とメモリーが大きい場合です。3つ目は、1つ1つの要求は速くても、同時に送る数が多く、合計の負荷が DC に集中する場合です。

検索の性能を試すときは、1回の結果だけで判断しません。同じ検索を同じ DC で繰り返すと、2回目以降はデータベースのページがメモリーに残っているので速くなります（ディスクから読み取ったページの数は、[画面17-17](#ch17-screen-verify-15-04)の `Pages Read From Disk` のように検索の統計で確認できます）。GC と通常の LDAP では検索するデータが違い、昼と夜では並列に届く要求の量が違います。返す属性の量、大きなグループの有無、参照先のサーバーの遅れも結果を変えます。これらを分けて測らないと、試験では速かった検索が本番で遅くなる理由がわかりません。また、検索の上限の引き上げやインデックスの変更は DC 全体に適用されるので、必要な権限、ほかのアプリケーションへの影響、複製、戻し方を確かめたうえで、検索の改善とは別の変更として計画します。

対策としては、1件あたりに要求する属性を減らす、狭いベース DN とスコープを使う、入力の文字数や検索の頻度を制限する、ページングや range retrieval を適切に使う、結果をキャッシュする、差分同期に切り替える、といった方法があります。インデックスの追加やクエリポリシーの緩和は、DC 全体の更新と複製の費用を増やす変更なので（[3.2.1節](#ch17-search-plans-e2b13f0)、[3.3.2節](#ch17-query-limits-b8cdd1b)）、まず要求の設計を見直してから検討します。

1644 のような診断のイベントを使う場合は、記録する期間と条件を決め、診断のレベルを上げている間のログの量と性能への影響を見込んでおきます（[4.13.2節](#ch17-diagnosis-a0398b7)）。また、サポート技術情報の個別の回避策は、一般的な調整として環境全体に当てはめないでください。たとえばサポート技術情報[[5]](#ch17-ref-5)は、AD LDS と ADAM でページングの検索が1つのインデックスしか使えず遅くなる問題に対して、ページングを使わずに検索するという回避策を示しています。AD DS の DC に同じ制約があるとは、この資料からは言えません。ページングを外すと[3.3.2節](#ch17-query-limits-b8cdd1b)の件数の上限にかかるので、どの検索にも使える方法でもありません。実際に測った結果と、現在の更新プログラムとポリシーの状態をもとに判断します。

<a id="ch17-summary" name="ch17-summary"></a>

## まとめ

<a id="ch17-summary-b7b765f" name="ch17-summary-b7b765f"></a>

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 検索が期待どおりの結果にならないのはなぜか | 要求の書き方、DC が制御に対応しているか、管理上の上限、アクセス権、対象レプリカを DC が持っているか、のうち1つでも満たされなければ、期待どおりの結果にならないためです。 | [2.1節](#ch17-search-workflow)〜[2.3節](#ch17-search-messages) |
| 同じフィルターでも属性や接続状態によって一致結果が変わるのはなぜか | `objectCategory` の書き換え、ANR の展開、構文ごとの比較規則がフィルター評価時に働くほか、既定では匿名接続で `rootDSE` 以外の検索が拒否されるためです。 | [2.4節](#ch17-filter-evaluation)、[2.5節](#ch17-connection-bind) |
| 保持しない NC への検索や複数ドメインの検索はどう処理されるか | 対象 NC を持たない DC は構成 NC の `crossRef` に基づいてリフェラルを返します。フォレスト横断の候補検索は GC（TCP 3268/3269）を使い、PAS 外の属性は保存ドメイン DC で読み直します。 | [2.6節](#ch17-referrals)、[2.7節](#ch17-gc-and-links) |
| Windows Server 2025 の DC に対して読み取り権限があるのに、検索結果から機密属性の値が消えるのはどのようなときか | TLS または SASL sealing で暗号化されていない接続（署名のみの接続を含む）から検索したときで、DC はエラーにせず機密属性の値だけを除外し、イベント `3079` を記録します。 | [2.8.2節](#ch17-search-visibility-5317d18)、[2.8.5節](#ch17-observe-confidential-3079) |
| クライアントで `SizeLimit = 0` を指定しても1,000件で打ち切られたり、大きなグループの `member` が空に見えたりするのはなぜか | クライアントの `SizeLimit` ではサーバー側の上限を外せず、DC 側のクエリポリシー `MaxPageSize`（既定 1,000）が1回に返す件数を、`MaxValRange`（既定 1,500）が1属性の1回の値の数を制限するためです。前者はページング制御で空の cookie が返るまで繰り返し取得し、後者は `;range=` による範囲取得で対応します。 | [2.9節](#ch17-paging-and-range)、[3.3.2節](#ch17-query-limits-b8cdd1b) |
| 返った件数が1件だけの検索でも、DC に大きな負荷がかかることがあるのはなぜか | フィルターの属性にインデックスがない場合や先頭ワイルドカード（tuple インデックスなし）を使う場合、DC はスコープ内の多数の候補にアクセス（`Visited entries`）してから1件ずつ条件を評価するためです。 | [2.11節](#ch17-search-plans-ac97b93)、[3.2節](#ch17-search-plans) |

<a id="ch17-related" name="ch17-related"></a>

関係する章は次のとおりです。インデックスと Extensible Storage Engine（ESE）データベースの構造は[第3章](03-data-store.md#ch03-indexes-and-search)、GC と部分属性セットは[第15章](15-global-catalog.md#ch15-replicas-and-pas)、RODC の読み取り専用制約とリフェラルは[第16章](16-read-only-domain-controllers.md#ch16-write-referral)、削除済みオブジェクトの復元は[第27章](27-recovery-recycle-bin.md#ch27-deleted-object-states)で扱っています。セキュリティ記述子とアクセス許可の評価は[第38章](38-security-descriptors-acls.md#ch38-descriptor-fields)・[第39章](39-permissions.md#ch39-ad-permissions)、インデックスの有無やフィルターによる `lsass.exe` の負荷とイベント `1644` の性能分析は[第69章](69-performance-resource-consumption.md#ch69-server2025-performance)、複数機能にまたがる障害の切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-layered-triage)にあります。

検索の結果は接続先と権限で変わり、Windows Server 2025 では LDAP の署名やチャネルバインディングによって接続できる条件も変わります[[10]](#ch17-ref-10)[[37]](#ch17-ref-37)。[第18章](18-ldap-security.md#ch18-overview)では、LDAP の通信を守る署名、暗号化、TLS、チャネルバインディングの仕組みを説明します。

<a id="ch17-references" name="ch17-references"></a>

## 参考資料

- [1] <a id="ch17-ref-1" name="ch17-ref-1"></a>Active Directory 検索の技術参照（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc755809(v=ws.10)
- [2] <a id="ch17-ref-2" name="ch17-ref-2"></a>MS-ADTS: Active Directory Technical Specification。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/d2435927-0999-4c62-8c6d-13ba31a52e1a
- [3] <a id="ch17-ref-3" name="ch17-ref-3"></a>Searching with IDirectorySearch。https://learn.microsoft.com/en-us/windows/win32/adsi/searching-with-idirectorysearch
- [4] <a id="ch17-ref-4" name="ch17-ref-4"></a>Search Filter Syntax。https://learn.microsoft.com/en-us/windows/win32/adsi/search-filter-syntax
- [5] <a id="ch17-ref-5" name="ch17-ref-5"></a>LDAP queries are executed more slowly than expected（AD LDS・ADAM が対象）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/ldap-queries-run-slowly
- [6] <a id="ch17-ref-6" name="ch17-ref-6"></a>Paging with IDirectorySearch。https://learn.microsoft.com/en-us/windows/win32/adsi/paging-with-idirectorysearch
- [7] <a id="ch17-ref-7" name="ch17-ref-7"></a>Retrieving Large Results Sets。https://learn.microsoft.com/en-us/windows/win32/adsi/retrieving-large-results-sets
- [8] <a id="ch17-ref-8" name="ch17-ref-8"></a>How to enable LDAP signing。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/enable-ldap-signing-in-windows-server
- [9] <a id="ch17-ref-9" name="ch17-ref-9"></a>What's new in Windows Server 2025。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [10] <a id="ch17-ref-10" name="ch17-ref-10"></a>LDAP signing overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing
- [11] <a id="ch17-ref-11" name="ch17-ref-11"></a>Attribute Range Retrieval。https://learn.microsoft.com/en-us/windows/win32/adsi/attribute-range-retrieval
- [12] <a id="ch17-ref-12" name="ch17-ref-12"></a>MS-ADTS LDAP Policies。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/3f0137a1-63df-400c-bf97-e1040f055a99
- [13] <a id="ch17-ref-13" name="ch17-ref-13"></a>MS-ADTS Range Retrieval of Attribute Values。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/e27b48db-6f82-44cd-9038-2e54f790cc1f
- [14] <a id="ch17-ref-14" name="ch17-ref-14"></a>MS-ADTS Using Fast Bind。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/dc4eb502-fb94-470c-9ab8-ad09fa720ea6
- [15] <a id="ch17-ref-15" name="ch17-ref-15"></a>MS-ADTS Search Filters。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/0bb88bda-ed8d-4af7-9f7b-813291772990
- [16] <a id="ch17-ref-16" name="ch17-ref-16"></a>MS-ADTS Searches Using the objectCategory Attribute。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/e1c068a5-eb1d-4f62-ab3b-81218472cb57
- [17] <a id="ch17-ref-17" name="ch17-ref-17"></a>MS-ADTS Ambiguous Name Resolution。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/1a9177f4-0272-4ab8-aa22-3c3eafd39e4b
- [18] <a id="ch17-ref-18" name="ch17-ref-18"></a>MS-ADTS LDAP_SERVER_SORT_OID and LDAP_SERVER_RESP_SORT_OID。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/6b7b93f1-7c1a-45c2-9544-c067b94bba20
- [19] <a id="ch17-ref-19" name="ch17-ref-19"></a>MS-ADTS LDAP_CONTROL_VLVREQUEST and LDAP_CONTROL_VLVRESPONSE。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/2667823e-dfd3-422b-b055-40e5b8779b0b
- [20] <a id="ch17-ref-20" name="ch17-ref-20"></a>MS-ADTS LDAP_SERVER_ASQ_OID。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/77d880bf-aadd-4f6f-bb78-076af8e22cd8
- [21] <a id="ch17-ref-21" name="ch17-ref-21"></a>MS-ADTS LDAP_SERVER_SEARCH_OPTIONS_OID。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/782fa852-2aef-42cd-b3d7-3f7a85861289
- [22] <a id="ch17-ref-22" name="ch17-ref-22"></a>MS-ADTS Attributes。linkID、systemFlags、searchFlags、PAS、機密属性の定義。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/cf133d47-b358-4add-81d3-15ea1cff9cd9
- [23] <a id="ch17-ref-23" name="ch17-ref-23"></a>MS-ADTS SHOW_DELETED / SHOW_RECYCLED。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/4b8f2a0e-9ea6-4be3-b639-4b019948c568 、https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/b96e43b0-2783-4597-b7a0-f3f3f458cbf6
- [24] <a id="ch17-ref-24" name="ch17-ref-24"></a>MS-ADTS LDAP_PAGED_RESULT_OID_STRING。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/1b4a637c-c682-4b5e-9397-fe9142a38887
- [25] <a id="ch17-ref-25" name="ch17-ref-25"></a>MS-ADTS Selection Filters。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/b33ad3ae-d0e4-4142-9886-22f5f7d8a500
- [26] <a id="ch17-ref-26" name="ch17-ref-26"></a>MS-ADTS LDAP_SERVER_SD_FLAGS_OID。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/3888c2b7-35b9-45b7-afeb-b772aa932dd0
- [27] <a id="ch17-ref-27" name="ch17-ref-27"></a>MS-ADTS Checking Object Visibility。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/4a7705f7-c61e-4020-86a7-41a44fb233e5
- [28] <a id="ch17-ref-28" name="ch17-ref-28"></a>MS-ADTS Restrictions on rootDSE Searches。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/f40a39af-7b0b-4681-a248-f0871ae6a390
- [29] <a id="ch17-ref-29" name="ch17-ref-29"></a>Anonymous LDAP operations to Active Directory are disabled on domain controllers。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/anonymous-ldap-operations-active-directory-disabled
- [30] <a id="ch17-ref-30" name="ch17-ref-30"></a>Dynamic Auxiliary Classes。https://learn.microsoft.com/en-us/windows/win32/ad/dynamic-auxiliary-classes
- [31] <a id="ch17-ref-31" name="ch17-ref-31"></a>RootDSE (AD Schema)。https://learn.microsoft.com/en-us/windows/win32/adschema/rootdse
- [32] <a id="ch17-ref-32" name="ch17-ref-32"></a>How Tuple Indexing Works。https://learn.microsoft.com/en-us/windows/win32/ad/how-tuple-indexing-works
- [33] <a id="ch17-ref-33" name="ch17-ref-33"></a>Creating Efficient Queries。https://learn.microsoft.com/en-us/windows/win32/ad/creating-efficient-queries
- [34] <a id="ch17-ref-34" name="ch17-ref-34"></a>LDAP considerations in ADDS performance tuning。https://learn.microsoft.com/en-us/windows-server/administration/performance-tuning/role/active-directory-server/ldap-considerations
- [35] <a id="ch17-ref-35" name="ch17-ref-35"></a>Indexed Attributes (AD DS)。https://learn.microsoft.com/en-us/windows/win32/ad/indexed-attributes
- [36] <a id="ch17-ref-36" name="ch17-ref-36"></a>Searching the Global Catalog。https://learn.microsoft.com/en-us/windows/win32/ad/searching-global-catalog-contents
- [37] <a id="ch17-ref-37" name="ch17-ref-37"></a>LDAP channel binding overview for Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-channel-binding
- [38] <a id="ch17-ref-38" name="ch17-ref-38"></a>Unexpected results for operations on confidential attributes on Windows Server 2025 DCs。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/confidential-attributes-unexpected-behavior-using-windows-server-2025-dc
- [39] <a id="ch17-ref-39" name="ch17-ref-39"></a>Use Event1644Reader.ps1 to analyze LDAP query performance in Windows Server。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/event1644reader-analyze-ldap-query-performance
- [40] <a id="ch17-ref-40" name="ch17-ref-40"></a>Polling for Changes Using USNChanged。https://learn.microsoft.com/en-us/windows/win32/ad/polling-for-changes-using-usnchanged
- [41] <a id="ch17-ref-41" name="ch17-ref-41"></a>Polling for Changes Using the DirSync Control。https://learn.microsoft.com/en-us/windows/win32/ad/polling-for-changes-using-the-dirsync-control
- [42] <a id="ch17-ref-42" name="ch17-ref-42"></a>When-Changed attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-whenchanged
- [43] <a id="ch17-ref-43" name="ch17-ref-43"></a>Referrals (AD DS)。https://learn.microsoft.com/en-us/windows/win32/ad/referrals
- [44] <a id="ch17-ref-44" name="ch17-ref-44"></a>When Referrals Are Generated。https://learn.microsoft.com/en-us/windows/win32/ad/when-referrals-are-generated
- [45] <a id="ch17-ref-45" name="ch17-ref-45"></a>LDAP Paged Queries with subordinate referrals are not chased properly。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/ldap-paged-queries-subordinate-referrals-not-chased
- [46] <a id="ch17-ref-46" name="ch17-ref-46"></a>Search-Flags attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-searchflags
- [47] <a id="ch17-ref-47" name="ch17-ref-47"></a>Including Attributes in the Global Catalog。https://learn.microsoft.com/en-us/windows/win32/ad/attributes-included-in-the-global-catalog
- [48] <a id="ch17-ref-48" name="ch17-ref-48"></a>How to Specify Comparison Values。https://learn.microsoft.com/en-us/windows/win32/ad/how-to-specify-comparison-values
- [49] <a id="ch17-ref-49" name="ch17-ref-49"></a>Restrictions on Schema Extension。https://learn.microsoft.com/en-us/windows/win32/ad/restrictions-on-schema-extension
- [50] <a id="ch17-ref-50" name="ch17-ref-50"></a>Impact of Schema Changes。https://learn.microsoft.com/en-us/windows/win32/ad/impact-of-schema-changes
- [51] <a id="ch17-ref-51" name="ch17-ref-51"></a>MS-ADTS: LDAP_SERVER_GET_STATS_OID。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/611fd012-5ccb-460f-b29e-bafaeb639e0f
- [52] <a id="ch17-ref-52" name="ch17-ref-52"></a>How LDAP Server Cookies Are Handled。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/how-ldap-server-cookies-are-handled
- [53] <a id="ch17-ref-53" name="ch17-ref-53"></a>MS-ADTS dSHeuristics（`fSupFirstLastANR`・`fSupLastFirstANR` の文字位置と10・20・30文字目の規則）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/e5899be4-862e-496f-9a38-33950617d2c5 、DS-Heuristics attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-dsheuristics
- [54] <a id="ch17-ref-54" name="ch17-ref-54"></a>MS-ADTS LDAP_SERVER_NOTIFICATION_OID。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/f14f3610-ee22-4d07-8a24-1bf1466cba5f
- [55] <a id="ch17-ref-55" name="ch17-ref-55"></a>Change Notifications in Active Directory Domain Services。https://learn.microsoft.com/en-us/windows/win32/ad/change-notifications-in-active-directory-domain-services
- [56] <a id="ch17-ref-56" name="ch17-ref-56"></a>Overview of Change Tracking Techniques。https://learn.microsoft.com/en-us/windows/win32/ad/overview-of-change-tracking-techniques
- [57] <a id="ch17-ref-57" name="ch17-ref-57"></a>MS-ADTS LDAP Extended Operations（`LDAP_SERVER_FAST_BIND_OID` の OID と `supportedExtension`）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/962a5f25-f541-48a6-b73c-da01f1b7fc69
- [58] <a id="ch17-ref-58" name="ch17-ref-58"></a>Policy CSP - ADMX_Desktop（AD_QueryLimit「Maximum size of Active Directory searches」）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-desktop#ad_querylimit

[前の章：第16章](16-read-only-domain-controllers.md)｜[目次](../README.md#章一覧)｜[次の章：第18章](18-ldap-security.md)
