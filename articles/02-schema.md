# Active Directory スキーマの仕組み

[前の章：第1章](01-domains-forests.md)｜[目次](../README.md#章一覧)｜[次の章：第3章](03-data-store.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。Windows Server 2025 の Active Directory Domain Services（AD DS）を主対象とし、Windows Server 2016／2019／2022 と共存するフォレストもあわせて扱います。

<a id="ch02-key-points" name="ch02-key-points"></a>

**この章のキーポイント**

- AD は、クラスと属性の定義自体を[フォレスト](../GLOSSARY.md#term-forest)共通の[スキーマ](../GLOSSARY.md#term-schema)[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）にオブジェクトとして保存します。これにより、全[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）で一貫したデータ型と構造規則を適用でき、定義の追加（拡張）にも対応できます。各 DC はその定義をメモリーキャッシュへ読み込み、すべての更新を検証します。
- スキーマのクラス定義はオブジェクトが持てる属性を決め、属性定義は値の型や制約を決めます。DC はオブジェクトの作成や変更を受け付けるときに、これらの定義に従って検証します。
- 属性に[インデックス](../GLOSSARY.md#term-directory-index)を作る設定と、[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）に属性を含める設定は別です。前者は検索の効率に、後者はフォレスト全体の検索で使える属性の範囲に関わります。
- スキーマを拡張すると定義がフォレスト内の DC へ複製されます。定義を受信した時点と、DC のメモリー上のスキーマキャッシュが更新されて新しい定義を使える時点は同じとは限りません。

**目次**

- [1. 概要：Active Directory スキーマとは何か、フォレスト共通の定義と変更制約のメリット](#ch02-overview)
  - [1.1 Active Directory スキーマとは何か](#ch02-overview-definitions)
  - [1.2 フォレスト共通のスキーマ NC と厳格な変更制約のメリット](#ch02-overview-evaluation)
  - [1.3 全体像](#ch02-overview-updates)
- [2. 基本：スキーマを成り立たせる仕組み](#ch02-basics)
  - [2.1 スキーマの役割と全体像](#ch02-schema-purpose)
  - [2.2 属性の定義](#ch02-attribute-definitions)
  - [2.3 属性の検索と複製を決める設定](#ch02-index-and-replication)
  - [2.4 クラスの定義](#ch02-class-definitions)
  - [2.5 オブジェクトの作成と変更での検証](#ch02-validation)
  - [2.6 スキーマとアクセス制御](#ch02-access-control)
  - [2.7 スキーマ拡張の設計](#ch02-schema-extension)
  - [2.8 状態の確認に使う値とコマンド](#ch02-observations)
- [3. 詳細：スキーマを支える更新・キャッシュ・制約とバージョン](#ch02-details)
  - [3.1 スキーマの更新とキャッシュへの反映](#ch02-update-and-cache)
  - [3.2 変更の制約と無効化](#ch02-change-constraints)
  - [3.3 Windows Server のスキーマ更新とバージョン](#ch02-versions)
  - [3.4 設定値・既定値・上限の一覧](#ch02-settings-limits)
- [4. 実機で確かめる：スキーマ定義の動作と制約による違い](#ch02-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch02-ho-tools)
  - [4.2 管理ツールと PowerShell で属性と補助クラスを追加して付与する](#ch02-ho-entry)
  - [4.3 属性定義とリンクの対応を確認する](#ch02-observe-attribute-definitions)
  - [4.4 インデックス、検索、部分属性セットの設定を確認する](#ch02-observe-index-and-replication)
  - [4.5 クラスの継承と検索範囲を確認する](#ch02-observe-class-definitions)
  - [4.6 作成や変更の制約を確認する](#ch02-observe-validation)
  - [4.7 スキーマ拡張のキャッシュ反映と複製前後の DC 間差を確認する](#ch02-observe-schema-cache-repl)
  - [4.8 無効化と変更の制約を確認する](#ch02-observe-change-constraints)
  - [4.9 スキーマの読み取り結果と診断箇所を確認する](#ch02-diagnosis)
- [まとめ](#ch02-summary)
- [参考資料](#ch02-references)

<a id="ch02-overview" name="ch02-overview"></a>

## 1. 概要：Active Directory スキーマとは何か、フォレスト共通の定義と変更制約のメリット

<a id="ch02-overview-definitions" name="ch02-overview-definitions"></a>

### 1.1 Active Directory スキーマとは何か

フォレスト内の全 DC は共通のスキーマ NC と構成 NC を共有し、その上で各ドメインのオブジェクトを分散して持ちます（[第1章](01-domains-forests.md#ch01-overview)）。スキーマは、ディレクトリに作成できるオブジェクトの種類（クラス）と、それぞれが持てる属性の構文・値域・配置規則を定める、フォレスト共通の定義です[[1]](#ch02-ref-1)[[2]](#ch02-ref-2)。

DC は、この定義をユーザーやグループなどの実体（インスタンス）とは別のスキーマ NC に保存し、オブジェクトの作成や変更を受け付けるたびにメモリー上のスキーマキャッシュに照らして検証します[[2]](#ch02-ref-2)。スキーマが関わる主な役割は次の表のとおりです[[1]](#ch02-ref-1)[[2]](#ch02-ref-2)。

| 役割 | 内容 |
|---|---|
| クラスと属性の定義 | `classSchema` と `attributeSchema` のオブジェクトとして、オブジェクトの型・必須/任意属性・配置可能な親・値の構文と値域を定める |
| 検索と複製の制御 | 属性ごとに、検索用のインデックス、`searchFlags`、GC の[部分属性セット](../GLOSSARY.md#term-pas)（PAS）への複製、機密属性の保護を個別に指定する |
| アクセス制御への材料提供 | [アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）が対象を指すグローバル一意識別子（GUID）、機密属性フラグ、新規オブジェクトの既定セキュリティ記述子（SD）を提供する |
| 定義の配布とキャッシュ | [スキーママスター](../GLOSSARY.md#term-schema-master)で受け付けた定義変更を全 DC へ複製し、各 DC のメモリー上のスキーマキャッシュへ反映する |

スキーマで保証される範囲と、スキーマだけでは決まらない範囲は次のとおりです[[2]](#ch02-ref-2)[[8]](#ch02-ref-8)[[41]](#ch02-ref-41)。

| 保証すること | 保証しないこと |
|---|---|
| フォレスト内の全 DC が同じクラス定義・属性定義に従ってオブジェクトの作成と変更を検証すること | スキーマに定義があることだけで、特定のアカウントに読み取りや書き込みのアクセス権が付与されること（認可は[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）で別に判定される） |
| 必須属性・構文・配置先の親の規則に反する Add/Modify 要求を、管理者権限であっても拒否すること | 一度追加したクラスや属性を物理的に削除して元の状態へ戻せること（`isDefunct` による無効化のみ可能） |
| 定義変更がスキーママスター経由でフォレスト全 DC のスキーマ NC へ複製されること | スキーマの更新が DC へ複製された瞬間に、メモリー上のスキーマキャッシュや古い OS の DC の機能まで同時に有効になること |

スキーマの仕組みは、次の場面で必要になります。運用では、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）検索が遅い原因や GC・[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）で特定属性が返らない原因を切り分けるとき、またはオブジェクト作成・更新エラーが ACL ではなく構造規則・内容規則違反かどうかを判断するときです。セキュリティでは、機密属性や属性単位の委任（`schemaIDGUID`・`attributeSecurityGUID`）の仕組みを確認し、スキーマ拡張がフォレスト全体に及ぼす影響を評価するときです。移行と回復では、Windows Server のバージョンアップ（Adprep によるスキーマ更新）と機能レベル・OS 実装の差を区別し、サードパーティ製品によるスキーマ拡張を事前に審査するときです。

<a id="ch02-overview-evaluation" name="ch02-overview-evaluation"></a>

### 1.2 フォレスト共通のスキーマ NC と厳格な変更制約のメリット

スキーマをフォレスト共通のディレクトリオブジェクトとして格納し、厳格な変更制約を設ける構成は、次の要件を満たします[[2]](#ch02-ref-2)[[8]](#ch02-ref-8)。

- フォレスト内のすべての DC が、同じオブジェクト型と属性構文でデータを解釈し、複製時に食い違いを起こさないこと
- OS の進化や業務アプリケーションの導入に合わせて、新しいクラスや属性を動的に拡張できること
- あるアプリケーションのスキーマ拡張が、ほかのアプリケーションや既存のオブジェクト・過去のバックアップの解釈を壊さないこと
- すべてのディレクトリ書き込みに対する型・構造検証を、ディスク I/O を待たずに高速に行えること

スキーマをプログラムコードに固定して埋め込む方式では、新しい OS 機能やアプリケーション固有の属性を動的に追加できません。逆に、ドメインごとに別々のスキーマを持ったり、どの DC でも自由に定義を変更・物理削除できたりする方式では、同じオブジェクト識別子（OID）や属性名の衝突が起き、未同期の[レプリカ](../GLOSSARY.md#term-replica)や過去のバックアップに含まれるオブジェクトを正しく解釈できなくなります[[2]](#ch02-ref-2)[[8]](#ch02-ref-8)[[41]](#ch02-ref-41)。

AD では、クラス定義と属性定義そのものが `classSchema`・`attributeSchema` オブジェクトとしてフォレストで1つのスキーマ NC に格納され、標準の LDAP で参照でき、[AD の複製](../GLOSSARY.md#term-ad-replication)で全 DC へ配布されます[[2]](#ch02-ref-2)。各 DC のディレクトリシステムエージェント（DSA）は、その定義をメモリー上のスキーマキャッシュへ展開して検証に使います[[33]](#ch02-ref-33)。

ただし、スキーマの変更はフォレスト全体へ及ぶため、マルチマスターの例外として、スキーマの書き込みはフォレストに1台のスキーママスターの DC だけが受け付け、変更には `Schema Admins` の権限が必要です[[31]](#ch02-ref-31)[[39]](#ch02-ref-39)。また、追加した定義の物理削除や、既存クラスの必須属性変更・属性構文の変更はできません。不要な定義は `isDefunct` による無効化で扱います[[8]](#ch02-ref-8)[[41]](#ch02-ref-41)。

この構成では、次の課題に対応する仕組みが必要になります。

| 課題 | 求められること | 主な仕組み |
|---|---|---|
| 定義と実体の分離と高速検証 | 定義をフォレスト全体へ配りつつ、毎回の操作を高速に検証する | スキーマ NC、メモリー上のスキーマキャッシュ、抽象スキーマ（`CN=Aggregate`） |
| 型・値域・参照整合の統一 | 属性の識別・構文・単一/多値・参照先の追随を明確に定める | `lDAPDisplayName`・OID・`schemaIDGUID`、`attributeSyntax`/`oMSyntax`、`linkID` |
| 検索効率・部分複製・機密保護の両立 | インデックスのコストと GC の複製負荷、機密保護を属性ごとに制御する | `searchFlags`、PAS（`isMemberOfPartialAttributeSet`）、`systemFlags` |
| オブジェクト構造の拡張と継承 | 共通属性を再利用しつつ、必要に応じて属性を安全に追加する | 構造・抽象・補助クラス、継承と動的補助クラス、`objectClass` と `objectCategory` |
| 不正な操作の防止とアクセス制御の連携 | 型・配置の違反を確実に弾きつつ、属性単位の認可に材料を渡す | 構造規則・内容規則の検証、`schemaIDGUID`/`attributeSecurityGUID`、機密属性、既定 SD |
| 不可逆な拡張への備えと反映管理 | 拡張の衝突や複製・キャッシュ遅延、無効化時の制約を運用で制御する | スキーマ拡張の設計、スキーママスターからの複製とキャッシュ更新、`isDefunct` の制約、Adprep と `objectVersion` |

<a id="ch02-overview-updates" name="ch02-overview-updates"></a>

### 1.3 全体像

スキーマ NC にある定義オブジェクトと、ドメイン NC にある実体（インスタンス）の関係を、[図2-1](#figure-02-schema-05)に示します。

<a id="figure-02-schema-05" name="figure-02-schema-05"></a>

![図2-1 定義と実体は別の NC にある](../images/02-schema-05.png)

**図2-1**　定義と実体は別の NC にある

[図2-1](#figure-02-schema-05)では、`user` クラスや既定の分類となる `person` クラスの定義はスキーマ NC に置かれ、ユーザー `Administrator` の実体はドメイン NC に置かれます。実体の `objectClass` と `objectCategory` がスキーマ NC の定義を参照する仕組みであり、名前、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）、ログオン名などの具体的な値は実体の側だけが持ち、定義の側にはありません。

<a id="ch02-basics" name="ch02-basics"></a>

## 2. 基本：スキーマを成り立たせる仕組み

<a id="ch02-schema-purpose" name="ch02-schema-purpose"></a>

### 2.1 スキーマの役割と全体像

Active Directory では、オブジェクトの型を定めるスキーマの定義と、その定義に従って作られる個々のオブジェクト（インスタンス）が別々のオブジェクトとして管理されます。スキーマ定義自体はフォレストに1つだけのスキーマ NC に置かれ、すべての DC へ複製されて各 DC の検証の基準になります。

<a id="ch02-schema-purpose-6c9d808" name="ch02-schema-purpose-6c9d808"></a>

#### 2.1.1 定義とインスタンスの違い

ユーザーオブジェクトには名前、SID、ログオン名などの属性値が保存されます。それに対してスキーマはそのオブジェクトにどの属性を設定できるか、どれが必須か、どの型・値域か、どの親の下に置けるかを定義します。スキーマを読んでも、そこに全ユーザーのパスワードや電話番号が並んでいるわけではありません。ユーザーの定義とユーザーのインスタンスは別のオブジェクトで、別の NC（名前付けコンテキスト。[第1章](01-domains-forests.md#ch01-partitions)）に保存されます。[[1]](#ch02-ref-1)[[2]](#ch02-ref-2)

ユーザーの定義と実体が別々の NC に置かれる関係は、[1.3節](#ch02-overview-updates)の[図2-1](#figure-02-schema-05)のとおりです。

定義自体もディレクトリオブジェクトとして実装されます。クラス定義は `classSchema`、属性定義は `attributeSchema` のインスタンスです。したがって管理アプリケーションは、通常の LDAP（ディレクトリにアクセスするための標準のプロトコル。[第17章](17-directory-search.md#ch17-overview)）の読み取り操作でスキーマを調べられます。ただし、読み取れるからといって、通常のユーザー権限で定義を書き換えられるわけではありません。スキーマの変更は、フォレストに1台のスキーママスターだけが受け付けます[[31]](#ch02-ref-31)。変更やスキーママスターの役割転送には `Schema Admins` グループのメンバーシップも必要になります（[3.1.1節](#ch02-update-and-cache-0a6cf3d)）[[39]](#ch02-ref-39)。

フォレスト全体で1つのスキーマを共有します。あるドメインのために独自のクラスを追加したつもりでも、追加先は同じフォレストのスキーマなので、定義はフォレスト内の全 DC に複製されます。そのため、一部の部署だけの要件のつもりで、共通の `user` クラスに必須条件や検索属性を付け足してはいけません。その変更はフォレスト内のすべてのドメインのユーザーに及びます。アプリケーションがスキーマ拡張を求める場合も、その影響範囲はアプリケーションサーバーにとどまりません。

<a id="ch02-schema-purpose-31a5b6c" name="ch02-schema-purpose-31a5b6c"></a>

#### 2.1.2 スキーマ NC、スキーマキャッシュ、抽象スキーマ

DSA は、各 DC でディレクトリサービスを提供し、LDAP などの要求を処理する部分です（[第3章 2.1.2節](03-data-store.md#ch03-store-layers-9ff5c15)）。スキーマの定義は、ディスク上の正式な定義、各 DC の DSA のメモリー上のキャッシュ、クライアント向けにまとめて公開される抽象スキーマ、という3つの形で存在します。

| 実体 | 保存・公開場所 | 用途 |
|---|---|---|
| `classSchema`／`attributeSchema` | スキーマ NC、各 DC の NTDS データベース | 正式な定義と複製の対象 |
| スキーマキャッシュ | 各 DSA のメモリー | 操作時の型検証、属性・クラスの解釈を高速化 |
| `subSchema` の Aggregate | スキーマ配下の抽象スキーマ | 継承などを考慮したよく使う定義の読み取り |

この3つの形と、DSA が LDAP の操作を検証するときの関係は[図2-2](#figure-02-schema-01)のとおりです。

<a id="figure-02-schema-01" name="figure-02-schema-01"></a>

![図2-2 スキーマ定義と実体操作の分離](../images/02-schema-01.png)

**図2-2**　スキーマ定義と実体操作の分離

[図2-2](#figure-02-schema-01)のように、LDAP クライアントが DC へ Add や Modify の要求を送ると、DSA はメモリー上のスキーマキャッシュにある規則に照らして受理か拒否かを判定します。スキーマキャッシュはスキーマ NC の定義を DSA がメモリーに展開したもので、型、必須・任意の属性、配置、リンクの規則を持っています。検証を通過した操作の結果だけが、実体の属性値としてドメイン NC に保存されます。スキーマ NC の定義に含まれる全属性が各ユーザーへコピーされるわけではありません。

スキーマ NC の[識別名](../GLOSSARY.md#term-dn)（DN）は `CN=Schema,CN=Configuration,<フォレストルートDN>` の形です。ただし、フォレストルートの名前をアプリケーションに埋め込むと別のフォレストでは使えないので、接続先の [rootDSE](../GLOSSARY.md#term-rootdse) から `schemaNamingContext` を読んで求めます。rootDSE は、接続先の DSA が自分の能力や名前付けコンテキストの情報を公開する特殊なエントリであり、通常の永続オブジェクトでも、フォレスト全体で複製される単一のレコードでもありません。同じ rootDSE の `subschemaSubentry` は、抽象スキーマの場所を示します[[2]](#ch02-ref-2)[[3]](#ch02-ref-3)。スキーマ NC の頭のオブジェクト（`CN=Schema,...` 自身）は `dMD` クラスのオブジェクトです[[46]](#ch02-ref-46)。その `fSMORoleOwner` 属性はスキーママスターの DC の nTDSDSA オブジェクト（NTDS Settings）の DN を示します。この値はどの DC でも読めるので、スキーマを変更するクライアントは、まずこの値からスキーママスターを見つけて接続します[[31]](#ch02-ref-31)。

抽象スキーマ（スキーマコンテナーの Aggregate オブジェクト）は、定義オブジェクトのデータの一部を集めたものです。`attributeTypes` には属性のオブジェクト識別子（OID）、名前、構文、単一値か多値か、`extendedAttributeInfo` には値域、`schemaIDGUID`、`attributeSecurityGUID`、インデックスの有無を示す `INDEXED`、`objectClasses` には各クラスの必須・任意属性など、`extendedClassInfo` にはクラスのグローバル一意識別子（GUID）が入ります[[3]](#ch02-ref-3)。よく使う情報を1つのオブジェクトから取得できるため便利ですが、独立した別のスキーマではありません。資料[[3]](#ch02-ref-3)は値域（`rangeLower`・`rangeUpper`）を `attributeTypes` の値に含め、`extendedAttributeInfo` には `attributeID`、`lDAPDisplayName`、`schemaIDGUID`、`attributeSecurityGUID` が入ると説明しますが、[画面2-3](#ch02-screen-verify-02-13-a)の Windows Server 2025 の DC では、値域とインデックスの有無は `extendedAttributeInfo` の値に並びます。`INDEXED` だけではあいまいな名前の解決（ANR）や機密などを含む `searchFlags` の全ビットは分からず、部分属性セット（PAS）の設定や定義オブジェクトの権限も別に照会する必要があります。具体的な表示は[2.1.4節](#ch02-observe-aggregate-schema)に示します。

Aggregate には、クラスごとの内容規則を表す `dITContentRules` もあります。Windows Server 2025 の DC で読むと、`dITContentRules` には `objectClasses` と同じ 270件の値がありました。各値はクラスの OID と名前に続けて、そのクラスのオブジェクトに付けられる補助クラスを `AUX` に並べます。たとえば `user` と `computer` の値の `AUX` には、`securityPrincipal`、`mailRecipient`、`dynamicObject`、`posixAccount` など 14個の補助クラスが並び、続く `MUST` と `MAY` に属性の一覧が並びます（`user` の `MUST` は `objectSid` と `sAMAccountName`）。`MUST` を持つ値は 270件のうち 9件、`MAY` を持つ値は 14件でした。

接続先の rootDSE からスキーマ NC と抽象スキーマをたどる経路を[図2-3](#figure-02-schema-04)に示します。

<a id="figure-02-schema-04" name="figure-02-schema-04"></a>

![図2-3 rootDSE からスキーマの定義を見つける](../images/02-schema-04.png)

**図2-3**　rootDSE からスキーマの定義を見つける

[図2-3](#figure-02-schema-04)に整理したとおり、接続先の rootDSE を読めば、`schemaNamingContext` からディスク上の正式な定義であるスキーマ NC を、`subschemaSubentry` から定義の一部をまとめた表示である抽象スキーマを見つけられます。したがって、フォレストルートの DN をアプリケーション側に埋め込んでおく必要はありません。なお、DSA が操作の検証に使うメモリー上のスキーマキャッシュは、これら2つの読み取り先とは別に管理されます。

スキーマに追加した定義がディスクに保存され、ほかの DC へ複製されたことと、各 DC のキャッシュがその定義を使っていることは、別の段階です。そのため、管理画面に古い定義が見えるときは、接続先の DC が違う、複製がまだ届いていない、DC のスキーマキャッシュが更新されていない、アプリケーションが古い定義を残している、という4つの可能性を1つずつ確かめます。キャッシュの問題に見えても、実際には別のフォレストのスキーマを読んでいることもあります。

スキーマオブジェクトは、各 DC の [`ntds.dit`](../GLOSSARY.md#term-ntds-dit) に、ほかの NC のオブジェクトとともに保存されます。スキーマ NC のために別の `.dit` ファイルがあるわけではありません。ただし、スキーマ NC とドメイン NC は、同じデータベースファイルの中にあっても、複製の単位は異なります。また、DSA のキャッシュは、この永続的なデータを解釈するために使うもので、ディスク上のスキーマの代わりにはなりません（データベースの構造は[第3章](03-data-store.md#ch03-overview)）。

<a id="ch02-observe-schema-purpose" name="ch02-observe-schema-purpose"></a>
<a id="ch02-screen-verify-02-01-a1-section" name="ch02-screen-verify-02-01-a1-section"></a>

#### 2.1.3 スキーマの user クラス定義と実体の表示

スキーマ NC にある `user` クラスの定義オブジェクトと、ドメイン NC にあるユーザー `Administrator` の実体オブジェクトは、別の NC に置かれた別のオブジェクトとして確認できます。

```powershell
$S = (Get-ADRootDSE).schemaNamingContext
Get-ADObject "CN=User,$S" -Properties governsID,lDAPDisplayName,objectClassCategory,subClassOf,defaultObjectCategory,systemPossSuperiors |
    Format-List governsID,lDAPDisplayName,objectClassCategory,subClassOf,defaultObjectCategory,systemPossSuperiors
([ADSI]"LDAP://CN=User,$S").objectClass
```

<a id="ch02-screen-verify-02-01-a1" name="ch02-screen-verify-02-01-a1"></a>

![画面2-1 スキーマの user クラスの定義（governsID、subClassOf、defaultObjectCategory、systemPossSuperiors）](../images/captures/VERIFY-02-01-a1.png)

**画面2-1**　スキーマの user クラスの定義（governsID、subClassOf、defaultObjectCategory、systemPossSuperiors）

[画面2-1](#ch02-screen-verify-02-01-a1)には `user` クラスの定義が表示されます。`governsID` は `1.2.840.113556.1.5.9`、`lDAPDisplayName` は `user`、`objectClassCategory` は構造クラスを表す `1`、`subClassOf` は `organizationalPerson` で、`defaultObjectCategory` は `CN=Person,CN=Schema,CN=Configuration,…` です。`systemPossSuperiors` には `builtinDomain`、`organizationalUnit`、`domainDNS` が並びます。下段で Active Directory Service Interfaces（ADSI）から `objectClass` を確認すると `top` と `classSchema` が返り、この定義そのものが `classSchema` クラスのオブジェクトとしてスキーマ NC に保存されていることが確認できます。どの値も、ユーザーにどの属性を持たせられるか、どのクラスから派生するか、どこに置けるかを示すだけで、個々のユーザーの属性値は含まれません。

次に、ドメイン NC にあるユーザー `Administrator` の実体を照会します。

```powershell
Get-ADUser Administrator -Properties objectCategory,primaryGroupID |
    Format-List DistinguishedName,objectCategory,sAMAccountName,primaryGroupID
([ADSI]'LDAP://CN=Administrator,CN=Users,DC=ad,DC=example,DC=com').objectClass
```

<a id="ch02-screen-verify-02-01-b1" name="ch02-screen-verify-02-01-b1"></a>

![画面2-2 ユーザー Administrator の実体（distinguishedName、objectCategory、primaryGroupID、objectClass）](../images/captures/VERIFY-02-01-b1.png)

**画面2-2**　ユーザー Administrator の実体（distinguishedName、objectCategory、primaryGroupID、objectClass）

[画面2-2](#ch02-screen-verify-02-01-b1)にはユーザーの実体が表示されます。`DistinguishedName` は `CN=Administrator,CN=Users,…` であり、このオブジェクトがスキーマ NC ではなくドメイン NC にあることを示します。`sAMAccountName` には `Administrator` という実際の値が入り、`objectCategory` は `CN=Person,CN=Schema,…` で、[画面2-1](#ch02-screen-verify-02-01-a1)の `user` クラスの `defaultObjectCategory` と同じ `person` の定義を指しています。`primaryGroupID` は `513` で、プライマリグループ（Domain Users）を表します（[2.2.4節](#ch02-attribute-definitions-9b0072c)）。下段の ADSI で確認した `objectClass` は `top`、`person`、`organizationalPerson`、`user` の順に並びます。定義は `top` と `classSchema` を `objectClass` に持つスキーマ NC のオブジェクトであり、実体は `top` から `user` までの系譜を `objectClass` に持つ、別の NC の別のオブジェクトであることが確認できます。

<a id="ch02-observe-aggregate-schema" name="ch02-observe-aggregate-schema"></a>

#### 2.1.4 rootDSE と抽象スキーマの表示

rootDSE の `subschemaSubentry` が指す抽象スキーマ（`CN=Aggregate`）を照会すると、属性とクラスの集約定義を1つのオブジェクトから読み出せます。

```powershell
Import-Module ActiveDirectory
$r = Get-ADRootDSE -Server dc01
$r | Format-List schemaNamingContext,subschemaSubentry
$a = Get-ADObject $r.subschemaSubentry -Server dc01 `
    -Properties attributeTypes,extendedAttributeInfo,objectClasses,extendedClassInfo,modifyTimeStamp
$a.attributeTypes | Select-String "NAME 'sAMAccountName'"
$a.extendedAttributeInfo | Select-String "NAME 'sAMAccountName'"
$a.objectClasses | Select-String "NAME 'user'"
$a.extendedClassInfo | Select-String "NAME 'user'"
$a.modifyTimeStamp
```

<a id="ch02-screen-verify-02-13-a" name="ch02-screen-verify-02-13-a"></a>

![画面2-3 rootDSE が指す Aggregate の属性・クラス定義](../images/captures/VERIFY-02-13-a.png)

**画面2-3**　rootDSE が指す Aggregate の属性・クラス定義

[画面2-3](#ch02-screen-verify-02-13-a)の `subschemaSubentry` は、スキーマ NC の下の `CN=Aggregate` を指します。`sAMAccountName` の `attributeTypes` には OID、構文、`SINGLE-VALUE` が並び、次の `extendedAttributeInfo` に値域、2種類の GUID、`INDEXED` が並びます。`user` の行には `SUP organizationalPerson` と `STRUCTURAL`、任意属性の一覧があり、その次の行がクラスの GUID です。抽象スキーマにもインデックスの有無は現れますが、それだけで `searchFlags` の全ビットを読み取れるわけではありません。

さらに詳しく：[3.1 スキーマの更新とキャッシュへの反映](#ch02-update-and-cache)

実機で確かめる：[4.9.1 スキーマの定義を一覧にして読む](#ch02-diagnosis-0a0c4fc)

<a id="ch02-attribute-definitions" name="ch02-attribute-definitions"></a>

### 2.2 属性の定義

スキーマの定義は、属性の定義（`attributeSchema`）とクラスの定義（`classSchema`）の2種類からなり、クラスは属性の組み合わせとして組み立てられます。属性の定義が決めるのは、属性をどう識別するか、どの型の値を入れられるか、値を1つ持つか複数持つか、ほかのオブジェクトへの参照をどう扱うかです。

<a id="ch02-attribute-definitions-9690360" name="ch02-attribute-definitions-9690360"></a>

#### 2.2.1 属性を識別する名前と番号

属性には複数の識別子があります。それぞれ用途が違うため、場面に応じて識別子を選びます。属性定義が持つ主な識別子と取り違えやすい点は次の表のとおりです。

| 定義属性 | 意味 | 誤りやすい点 |
|---|---|---|
| `cn` | スキーマオブジェクトの[相対識別名](../GLOSSARY.md#term-rdn)（RDN）に使う名前 | LDAP で値を読むときの属性名と一致しない場合がある |
| `lDAPDisplayName` | LDAP クライアントが指定する属性名 | フォレストのクラス・属性名との一意性が必要 |
| `attributeID` | 属性を識別する OID | 値の保存先オブジェクトの GUID ではない |
| `schemaIDGUID` | 属性定義を識別しアクセス制御エントリ（ACE）に利用する GUID | インスタンスの [`objectGUID`](../GLOSSARY.md#term-object-guid) とは別 |
| `attributeSecurityGUID` | 属性が属する property set の GUID | その属性専用 GUID とは限らない |
| `mAPIID` | Messaging API（MAPI）互換の数値識別子 | 現行 LDAP アプリケーションの主要識別子ではない |
| `adminDisplayName`／`adminDescription` | 管理向け表示・説明 | セキュリティを決める識別子ではない |

RDN（相対識別名）は、DN のうち、そのオブジェクト自身を表す先頭の部分です。property set は、関連する属性をまとめて1つの GUID で指せるようにした集合で、アクセス制御に使います（[2.6.1節](#ch02-access-control-f011b84)）。MAPI は、Exchange Server と Outlook などのクライアントが使う、メッセージング用のインターフェイスです。

表の識別子のうち主な5つについて、使う場面と取り違えやすい点を[図2-4](#figure-02-schema-06)に示します。

<a id="figure-02-schema-06" name="figure-02-schema-06"></a>

![図2-4 属性定義の識別子と使う場面](../images/02-schema-06.png)

**図2-4**　属性定義の識別子と使う場面

[図2-4](#figure-02-schema-06)にまとめたように、属性定義の識別子は用途ごとに役割が分かれています。`cn` はスキーマ NC の中での名前、`lDAPDisplayName` は LDAP クライアントが指定する名前、`attributeID` は OID の番号空間での識別子であり、`schemaIDGUID` と `attributeSecurityGUID` は ACE が対象を指定するための GUID です。このほか、`mAPIID` は MAPI 互換の数値識別子、`adminDisplayName` と `adminDescription` は管理ツールに表示する名前と説明です。意味が異なるため、目的の場面に応じて使い分ける必要があります。

オブジェクト識別子（OID）は、上位の機関から下位の組織へ番号の枝を委任していく、階層的な登録空間です。組織は自分が管理する枝の下で属性とクラスの番号を割り当て、製品や社内アプリケーションごとに一覧を管理します。根の OID を得る方法は2つあります。推奨される方法は、国や地域ごとにある、国際標準化機構（ISO）の名前登録機関（NRA）から根の OID を取得する方法です。もう1つは、Microsoft が公開しているスクリプトで GUID から `1.2.840.113556.1.8000.2554` の下の一意な OID を生成する方法です。こちらは登録機関に登録されない OID ですが、外部から登録を照会されることのない、自組織のフォレストで使う拡張であれば、これで足ります[[47]](#ch02-ref-47)[[48]](#ch02-ref-48)。根の OID の下は、クラス用と属性用のように枝を分けて番号を割り当てます。分けた枝は DC 間の複製データに含まれる OID の接頭辞の表（プレフィックステーブル）に入るので、枝は2つまでにすることが推奨されています[[48]](#ch02-ref-48)。`attributeID` は、すべての属性の `attributeID` とクラスの `governsID` の中で一意でなければならないので、既存の Microsoft 属性の OID をコピーして別の属性を作ることはできません[[4]](#ch02-ref-4)。また、自分で選んだ番号がいまのフォレストでたまたま使われていなかったとしても、フォレストの統合や製品の導入のときに衝突しないという保証はありません。

`schemaIDGUID` は、ACE（アクセス制御エントリ。[第38章 2.2節](38-security-descriptors-acls.md#ch38-descriptor-fields)）で特定の属性を指すときに使う GUID です。属性を作るときに指定しなければサーバーが自動生成しますが、そうすると同じ LDAP 名の拡張でも、環境ごとに GUID が異なります。新しい属性には自分で GUID を生成して割り当て、拡張をどの環境に入れても同じ `schemaIDGUID` になるようにしておくのが推奨されます[[4]](#ch02-ref-4)。LDAP 名が同じでも、アクセス制御リスト（ACL）が参照する GUID まで同じとは限らないので、属性を指定した ACE を別の環境へ持ち込むときは、両方が一致しているかを別々に確かめます。

<a id="ch02-attribute-definitions-c7e10c1" name="ch02-attribute-definitions-c7e10c1"></a>

#### 2.2.2 構文と値の範囲

属性の構文は `attributeSyntax` と `oMSyntax` の組で表され、必要に応じて `oMObjectClass` も用います。これは格納表現と比較規則の定義であり、アプリケーションが好きな型名を登録できる拡張領域ではありません。[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）に組み込まれた構文を選び、そこから業務側の表現を設計します。次の表は、代表的な構文の種類と、設計で注意する点です。

| 種類 | 代表的な用途 | 設計上の注意 |
|---|---|---|
| Directory String／Unicode | 人が読む名前・説明 | 大小文字の比較、正規化、長さ制約をアプリ側の表示と混同しない |
| Integer／Enumeration | 数値、状態の列挙 | 許される数値と業務上の状態の移り変わりは別 |
| LargeInteger | 64ビット値、時刻関連の属性など | すべての LargeInteger が同じ時刻表現ではない |
| Octet String | バイナリー | base64 は転送表現であり属性の意味上の型ではない |
| Object identifier | クラス・属性などの OID | 表示文字列と内部意味を区別 |
| DN を含む構文 | 他オブジェクトへの参照 | 単なる表示 DN 文字列よりリンク管理との関係が重要 |
| Boolean | 真偽 | 欠落値と FALSE を同一に扱ってよいかは属性ごとに確認 |
| セキュリティ記述子／SID | Windows のセキュリティデータ | そのままのテキストとして加工しない |
| Generalized-Time／UTC-Time | プロトコル上の時刻 | ローカル時刻文字列を無検証に格納しない |

`rangeLower` と `rangeUpper` は、型に応じて数値の範囲、文字数、バイト数などを制約します。しかし、値域を設定しても、その値が現実の社員番号として有効か、メールアドレスの持ち主が正しいか、機密区分と合うかまでは保証されません。スキーマが検証するのは値の型と範囲までであり、業務上の妥当性はアプリケーションの側で検証する必要があります。

`telephoneNumber` の構文は Unicode 文字列（2.5.5.12）で、数字だけに限られません（[4.9.1節](#ch02-diagnosis-0a0c4fc)の[画面2-25](#ch02-screen-verify-02-09)）。国番号、記号、内線などをどう扱うかは業務規則で決めます。[[4]](#ch02-ref-4)

`attributeSyntax` と `oMSyntax` の値は、次の表のように対応します。これは、AD DS に組み込まれた標準の構文を見分けるための表であり、独自の構文を追加するための入力仕様ではありません。型を選ぶときは、対応する現在の属性構文のリファレンスを読み、必要な `oMObjectClass`、比較規則、ADSI 側の型の表現も確かめます。[[14]](#ch02-ref-14)[[40]](#ch02-ref-40)

| `attributeSyntax` | 主な `oMSyntax` | 構文の種類 |
|---|---:|---|
| 2.5.5.1 | 127 | DN によるオブジェクト参照 |
| 2.5.5.2 | 6 | OID |
| 2.5.5.3 | 27 | 大小文字を区別する文字列 |
| 2.5.5.4 | 20 | Teletex 文字列 |
| 2.5.5.5 | 19／22 | Printable／IA5文字列 |
| 2.5.5.6 | 18 | Numeric 文字列 |
| 2.5.5.7 | 127 | DN とバイナリー |
| 2.5.5.8 | 1 | Boolean |
| 2.5.5.9 | 2／10 | Integer／Enumeration |
| 2.5.5.10 | 4 | Octet String |
| 2.5.5.11 | 23／24 | UTC-Time／Generalized-Time |
| 2.5.5.12 | 64 | Unicode 文字列 |
| 2.5.5.13 | 127 | Presentation Address |
| 2.5.5.14 | 127 | DN と文字列 |
| 2.5.5.15 | 66 | NT セキュリティ記述子 |
| 2.5.5.16 | 65 | LargeInteger |
| 2.5.5.17 | 4 | SID |

表のとおり、2.5.5.5 や 2.5.5.9 のように、1つの `attributeSyntax` に複数の `oMSyntax` が対応するものがあります。そのため、`attributeSyntax` の OID だけでは型が1つに決まらず、`oMSyntax` と組にして読む必要があります[[4]](#ch02-ref-4)。また、LargeInteger（64ビット整数）の値は、ADSI では `IADsLargeInteger` などの専用インターフェイスや VARIANT として返ることがあり、その場合、アプリケーションが受け取る型は LDAP 上の構文と一致しません。64ビット整数としてそのまま読み取れるとは限らないため、使用する API が返す型を確かめてから数値や日時に変換します。

`oMSyntax` が 127 の構文（DN、DN とバイナリー、DN と文字列など）では、`oMObjectClass` によって、値がどの種類のオブジェクト構文かを区別します[[4]](#ch02-ref-4)。DN を入れる属性でも、普通の Unicode 文字列の属性に入れた場合と、DN 参照の構文の属性に入れた場合とでは、扱いが違います。DN 参照の構文の値はディレクトリが参照先のオブジェクトとして扱うので、参照先の改名・移動に追随します（[2.2.4節](#ch02-attribute-definitions-9b0072c)）。文字列の属性に入れた DN はただの文字列なので、改名や移動に追随せず、リンクとしての管理も受けません。構文は作成後に変更できない[[24]](#ch02-ref-24)ので、保存したい情報が見た目に DN だというだけで構文を選ぶと、この違いを後から直せません。

実機で確かめる：[4.3.2 DN 参照と文字列 DN の改名・移動追随を確認する](#ch02-observe-dn-tracking)

<a id="ch02-attribute-definitions-5bb41c8" name="ch02-attribute-definitions-5bb41c8"></a>

#### 2.2.3 単一値と多値

`isSingleValued` は、属性に1つの値だけを許すかを定めます。多値属性は順序付きの配列ではなく集合であり、格納や返却の順序は保証されません[[4]](#ch02-ref-4)。そのため、取得した順序を登録した順序と同じだと仮定してはいけません。検索結果で順序が変わっても、それだけで複製の競合が起きたとは判断できません。業務上の順位が必要なら、順位を明示的に表す別の設計が必要になります。

多値属性の `replace` は値の全体を置き換え、`add`／`delete` は指定した値だけを加えたり削除したりします。クライアントが古い一覧を読み、後からその全体を replace すると、途中で別クライアントが追加した値を消す危険があります。ディレクトリがマルチマスターだからといって、アプリケーションによる「読み、修正、全体置換」が、自動的に競合に対して安全になるわけではありません。

非リンク多値属性とリンク多値属性では、複製と保存の扱いが異なります。非リンク属性では、複製の競合は属性単位で解決され、多値の全体が1つの単位として採用されるか捨てられます[[4]](#ch02-ref-4)。一方、[リンク値複製](../GLOSSARY.md#term-linked-value-replication)（LVR）が有効な現行フォレストでは、`member` のようなリンク属性の値が1つずつ追跡され、競合も値ごとに解決されます（[第11章 2.6節](11-replication-model.md#ch11-lvr)）。結果は、属性がリンク属性かどうかと、どの複製機能が有効かによって決まります。

値の数の上限と、LDAP が1回の応答で返す値の範囲は別です。`member` のように値が多い属性では[範囲取得](../GLOSSARY.md#term-range-retrieval)（range retrieval）が必要になり、クライアントは返却された属性名に付いた範囲を確認して、次の範囲を要求します（[第17章 2.9節](17-directory-search.md#ch17-paging-and-range)）。ページングされた検索は「複数のオブジェクトの分割」、範囲取得は「1つのオブジェクト内の多値の分割」であり、同じ制御ではありません。特定の DC の返却上限を、そのまま属性の最大格納数と呼んではいけません。

<a id="ch02-attribute-definitions-9b0072c" name="ch02-attribute-definitions-9b0072c"></a>

#### 2.2.4 リンク属性とバックリンク

リンクの基本は、ソースに設定する forward リンクと、対象の側から見た back リンクの組です。`member` と `memberOf` は代表例で、グループの `member` にユーザーへの参照を追加すると、ユーザー側に対応する `memberOf` が現れます。back リンクの値はオブジェクトに保存されているのではなく、forward リンクの値から計算されます。そのため、メンバーシップはグループの `member` を変更して管理します。[[5]](#ch02-ref-5)

グループの `member` に保存した値から、ユーザー側の `memberOf` が現れる関係を[図2-5](#figure-02-schema-07)に示します。

<a id="figure-02-schema-07" name="figure-02-schema-07"></a>

![図2-5 forward リンクと back リンク](../images/02-schema-07.png)

**図2-5**　forward リンクと back リンク

[図2-5](#figure-02-schema-07)のとおり、グループ Sales Staff の `member`（forward リンク）にユーザー sales01 を追加すると、ユーザー側の `memberOf`（back リンク）にそのグループが現れます。実際にデータベースへ保存されるのは `member` などの forward リンク側だけであり、`memberOf` のような back リンクは保存されず forward リンクの値から計算されます。また、プライマリグループである Domain Users は `primaryGroupID` の `513` で参照されるため、`memberOf` には現れません。

`linkID` はリンクの組を識別します。forward リンクには 0 でない正の偶数を、対応する back リンクにはその値に 1 を加えた奇数を使います。`linkID` はすべての属性定義の中で一意でなければならないので、新しい拡張では製品ごとに好きな数値を選ばず、DC に自動で割り当てさせます[[5]](#ch02-ref-5)。back リンクの属性は、対応する forward リンクの属性が先に存在しないと作成できません[[5]](#ch02-ref-5)。forward リンクの属性を作るときに `linkID` に `1.2.840.113556.1.2.50` を指定すると、DC が新しい `linkID` を割り当てます。back リンクの属性では、`linkID` に forward リンクの `attributeID` か `lDAPDisplayName` を指定します。forward リンクの定義がスキーマキャッシュに載る前に back リンクを作ると、指定した OID や名前が見つからないので、forward リンクをすべて作り、キャッシュを再読み込みしてから back リンクをすべて作ります[[49]](#ch02-ref-49)。

リンク属性の構文にも制約があります。forward リンクは DN を含む構文（2.5.5.1 の DN によるオブジェクト参照、2.5.5.7 の DN とバイナリー、2.5.5.14 の DN と文字列）、back リンクは 2.5.5.1 だけです。back リンクの値はオブジェクトに保存されず forward リンクから計算されるので、慣例として back リンクの属性は抽象クラス `top` の `mayContain` に加え、どのクラスのオブジェクトからでも読めるようにします。[[5]](#ch02-ref-5)

一般的な設計では、back リンクは常に多値とし、forward リンクは一対一・一対多・多対多の要求に合わせて単一値か多値かを選びます。ただし、Microsoft が導入したシステム定義の個々のフラグについては、実際のスキーマを優先します。Windows Server 2025 で追加された更新ファイル Sch89 の superseded/preceded-by のリンクペア（[3.3.1節](#ch02-versions-2e97ce8)）のような組み込み定義のフラグは、一般的な指針に多値とあることを理由に書き換えてはいけません。[[5]](#ch02-ref-5)[[10]](#ch02-ref-10)

リンク先のオブジェクトを同じドメインの中で移動・改名しても、参照は GUID に基づいて同じオブジェクトを指し続け、表示される DN は新しい名前に追随します。別のドメインのオブジェクトへの参照には、GC（グローバルカタログ。[第15章](15-global-catalog.md#ch15-overview)）と[インフラストラクチャマスター](../GLOSSARY.md#term-infrastructure-master)、内部のファントム（別ドメインの参照先を表す、ローカルの最小限のレコード）の管理が関係します（[第14章 2.6節](14-operations-masters.md#ch14-infrastructure-master)）。リンクを単なる文字列の DN としてコピーしたアプリケーション側のデータは、この内部の追随の保証を受けません。

`memberOf` に並ぶのは、ユーザーを `member` に直接含むグループだけです。ネストした上位のグループやプライマリグループは対象外であり、ユーザーのドメインの DC で読んだ場合は他ドメインのドメインローカルグループとグローバルグループも欠けるため、ユニバーサルグループがすべてそろうのは GC で読んだときです[[22]](#ch02-ref-22)。したがって、認可の判定には生の `memberOf` ではなく[アクセストークン](../GLOSSARY.md#term-access-token)（[第37章 2.3節](37-access-tokens.md#ch37-token-fields)）を使います。

実機で確かめる：[4.3.1 linkID の組とグループの member／ユーザーの memberOf・primaryGroupID の値](#ch02-screen-verify-02-02-section)

さらに詳しく：[3.2 変更の制約と無効化](#ch02-change-constraints)

実機で確かめる：[4.3 属性定義とリンクの対応を確認する](#ch02-observe-attribute-definitions)

<a id="ch02-index-and-replication" name="ch02-index-and-replication"></a>

### 2.3 属性の検索と複製を決める設定

属性の定義は、値の型のほかに、その値がどう検索され、どこへ複製され、どこに保存されるかも決めます。これらの設定は `searchFlags`、`isMemberOfPartialAttributeSet`、`systemFlags` という別々の属性に分かれており、それぞれがディレクトリ処理の異なる段階に作用します（検索の処理そのものは[第17章](17-directory-search.md#ch17-overview)）。

<a id="ch02-index-and-replication-1b8dfb7" name="ch02-index-and-replication-1b8dfb7"></a>

#### 2.3.1 インデックス、ANR、GC への複製、機密という別々の設定

`searchFlags` には、インデックスや検索・保存に関係する複数のビットが重ねて入っています。目的のビットだけを変えるつもりで値全体を1つの番号に書き換えると、ほかのビットまで消してしまうので、既存のビットを残したまま変更します。また、インデックスがあること、ANR に参加すること、GC に複製されること、機密属性であることは、それぞれ別の設定です。ANR は、`(anr=値)` という1つの条件で、名・姓・表示名などの複数の名前属性をまとめて検索する仕組みです。PAS（部分属性セット）は GC に複製する属性の集合です（[第1章 2.2.2節](01-domains-forests.md#ch01-partitions-8dcf49c)）。機密属性は、読み取りに追加の権限を求める属性です（[2.6.2節](#ch02-access-control-5c48bf9)）。これらの設定がどこで定義され、何に作用するかは、次の表のとおりです。

| 仕組み | 主な定義場所 | 作用 |
|---|---|---|
| 通常の属性インデックス | `searchFlags` | 値から候補オブジェクトを効率的に探す |
| コンテナーと属性を考慮したインデックス | `searchFlags` | 対象範囲を考慮した検索に関係 |
| タプルインデックス | `searchFlags` | 中間一致などの検索を改善する場合がある |
| ANR | `searchFlags` | 複数の名前属性に対するあいまいな名前解決に参加（通常のインデックスも必要） |
| PAS | `isMemberOfPartialAttributeSet` など | 他ドメインの GC 部分レプリカへ属性値を配送 |
| 機密属性 | `searchFlags` の機密ビット | 読み取りで追加の権限確認を要求 |

インデックス、ANR、機密、GC への複製が、属性定義のどの項目で決まり、どこに作用するかを[図2-6](#figure-02-schema-08)に示します。

<a id="figure-02-schema-08" name="figure-02-schema-08"></a>

![図2-6 検索・複製・保護の設定は別々](../images/02-schema-08.png)

**図2-6**　検索・複製・保護の設定は別々

[図2-6](#figure-02-schema-08)のとおり、インデックス、ANR、機密の3つは `searchFlags` の別々のビットで制御されるのに対し、GC への複製は `isMemberOfPartialAttributeSet` という別の項目で決まります。それぞれの設定は検索のインデックス作成、あいまい名解決、読み取り制限、PAS への複製といった異なる箇所に作用します。また、ANR を有効にするにはインデックスのビットも合わせて立てる必要があります。`searchFlags` は1つの整数値に複数のビットを重ねて持つため、変更するときは既存のビットを消さないように注意します。

実機で確かめる：[4.4.1 sAMAccountName の属性定義（インデックス・ANR・GC がすべて有効）](#ch02-screen-verify-02-03-a-section)

<a id="ch02-index-and-replication-edfacee" name="ch02-index-and-replication-edfacee"></a>

#### 2.3.2 searchFlags のビット

`searchFlags` は複数の意味を重ねられるビットフィールドであり、1つの列挙値ではありません。たとえば `sAMAccountName` の `13` は、インデックス（`0x1`）、ANR（`0x4`）、tombstone への保持（`0x8`）を合わせた値です（[4.4.2節](#ch02-screen-verify-02-10-section)の[画面2-13](#ch02-screen-verify-02-10)）。tombstone は、削除されたオブジェクトが、削除を複製するために一定の期間残される状態です（[第27章 2.3節](27-recovery-recycle-bin.md#ch27-deleted-object-states)）。複数のビットを重ねた値なので、新しい目的のビットを立てるつもりで値全体を置き換えると、ほかのビットの意味が消えます。変更するときは、現在の属性リファレンスでビットの意味を確かめ、既存の値に目的のビットだけを加えます。また、`searchFlags` と `systemFlags` は別の属性で、同じ `0x10` でも意味が違います。`searchFlags` の `0x10` は管理ツールでオブジェクトをコピーするときに値を引き継ぐかを示すクライアント向けのヒントを、`systemFlags` の `0x10` は Windows に付属するベーススキーマの定義（Category 1。[2.4.2節](#ch02-class-definitions-164f4ed)）であることを表します（次の表と、[4.4.3節](#ch02-screen-verify-02-07-section)の[画面2-14](#ch02-screen-verify-02-07)）[[20]](#ch02-ref-20)[[38]](#ch02-ref-38)。

| 値 | 意味 | 関連する機構 |
|---:|---|---|
| 0x00000001 | 属性インデックス（`fATTINDEX`） | 候補実体の検索、各 DC ローカルでの構築・保守 |
| 0x00000002 | コンテナーと属性のインデックス（`fPDNTATTINDEX`） | 親コンテナーの範囲を考慮した検索 |
| 0x00000004 | ANR への参加（`fANR`） | 複数の名前属性の解決。`0x1` のインデックスも必要 |
| 0x00000008 | tombstone に保持（`fPRESERVEONDELETE`） | 削除時の属性除去から除外して最小情報を残す |
| 0x00000010 | コピー時のヒント（`fCOPY`） | Active Directory ユーザーとコンピューター（ADUC）などのコピー操作で値を複製するかのヒント（サーバーが自動で複製する機能ではない）。`systemFlags` の Category 1ビットとは別 |
| 0x00000020 | タプルインデックス（`fTUPLEINDEX`） | 中間一致などの検索を改善し得るがデータベース容量が増加 |
| 0x00000040 | 仮想リストビュー（VLV）向けインデックス（`fSUBTREEATTINDEX`） | Active Directory Application Mode（ADAM）および Windows Server 2008 以降の VLV 向けのインデックス |
| 0x00000080 | 機密属性（`fCONFIDENTIAL`） | 属性の読み取りに `CONTROL_ACCESS` を追加要求。資料では、ベーススキーマの属性（`systemFlags` が `0x10`）では無視されると記載[[20]](#ch02-ref-20) |
| 0x00000100 | 値変更の監査抑止（`fNEVERVALUEAUDIT`） | [システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）があっても属性値の変更内容を監査イベントに記録しない[[38]](#ch02-ref-38) |
| 0x00000200 | 読み取り専用ドメインコントローラー（RODC）フィルター（`fRODCFilteredAttribute`） | RODC フィルター属性セットに含め、RODC へ複製しない[[38]](#ch02-ref-38)（`0x400` 以降のビットは MS-ADTS[[38]](#ch02-ref-38) を参照） |

下位 8ビット（`0x1`〜`0x80`）を例に、`sAMAccountName` の値 `13` の内訳を[図2-7](#figure-02-schema-09)で確認します。

<a id="figure-02-schema-09" name="figure-02-schema-09"></a>

![図2-7 searchFlags の各ビットと値 13 の内訳](../images/02-schema-09.png)

**図2-7**　searchFlags の各ビットと値 13 の内訳

[図2-7](#figure-02-schema-09)が示すように、`sAMAccountName` の `searchFlags` の値 `13`（16進で `0xD`）は、下位 8ビットのうち `0x1`、`0x4`、`0x8` の3つのビットを立てた和です（このほかにも、上表の `0x100` や `0x200` などの上位ビットが同じ `searchFlags` に重ねられます）。値全体がちょうど `13` になる属性定義は 4件しか存在しないため、特定の機能を持つ定義を探すときは数値全体の一致ではなくビット単位で調べます（[4.4.2節](#ch02-screen-verify-02-10-section)の[画面2-13](#ch02-screen-verify-02-10)）。

`0x40` は ADAM および Windows Server 2008 以降での VLV（仮想リストビュー。[第17章 3.4節](17-directory-search.md#ch17-search-controls)）向けのインデックスを表します[[20]](#ch02-ref-20)。VLV は、大きな検索結果の一部を仮想的な一覧として閲覧するための制御であり、検索結果のページングや、1つのオブジェクトの多値の範囲取得とは違います。

ビットを立てたときに変わるのは、それぞれのビットが担当する特定の段階に限られます。

- **`0x80`（機密）**：読み取り時のアクセスチェックを厳しくする。通信の TLS 保護やセキュリティ記述子の設計は機密ビットとは別に構成する（[2.6.2節](#ch02-access-control-5c48bf9)）
- **`0x200`（RODC フィルター）**：RODC への複製対象から外す。書き込み可能 DC での読み取り権限は変わらない
- **`0x08`（tombstone への保持）**：tombstone に残す属性を増やす。[Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin) 有効時のように全属性は回復できない
- **`0x20`（タプルインデックス）**：対象の部分一致フィルターの検索を助ける。すべてのフィルターが速くなるわけではない（[2.3.3節](#ch02-index-and-replication-ebbb9fb)）

ビットごとに、保存・検索・認可・複製のどの段階を変えるのかを確かめてから設定します。

実機で確かめる：[4.4.2 searchFlags をビット単位で読む](#ch02-screen-verify-02-10-section)、[4.4.4 RODC フィルターと機密属性のビットを確認する](#ch02-observe-rodc-filtered-schema)

<a id="ch02-index-and-replication-ebbb9fb" name="ch02-index-and-replication-ebbb9fb"></a>

#### 2.3.3 インデックスの作られ方とコスト、PAS への追加

インデックスは、各 DC のローカルのデータベースの中に作られます。`searchFlags` の変更が複製で各 DC に届くと、それぞれの DC がバックグラウンドの処理で自分のインデックスを作ります[[16]](#ch02-ref-16)。インデックスそのものを別の DC へ配るわけではありません。インデックスの作成は CPU、I/O、一時領域、データベース領域を消費し、値が更新されるたびに保守のコストも加わります。多値属性のインデックスは、構築・更新・検索のコストが単一値の属性より大きいので[[16]](#ch02-ref-16)、巨大な多値属性を何でもインデックスにすればよいという設計は避けます。

インデックスは属性の定義に対する設定なので、その属性を持つオブジェクトは、クラスを問わずすべてインデックスの対象になります。特定の製品のクラスだけを速くするつもりでインデックスを付けても、ユーザー、コンピューター、連絡先、独自のクラスが同じ属性を使っていれば、それらの値もすべてインデックスに入り、保守の対象になります。属性をどのクラスに関連づけるかはインデックスとは別に決まるので、インデックスの影響は、その属性を使うすべてのクラスに及びます。[[16]](#ch02-ref-16)

インデックスを付けるかどうかは、頻繁に検索されるかに加えて、値の選択性、フィルターの組み合わせ、SearchBase とスコープ、属性の変更頻度から判断します。ほぼ全オブジェクトが同じ値を持つ属性は、インデックスがあっても候補を大きく絞れません。また、検索結果の件数が少なくても、インデックスのない条件で大量のオブジェクトを評価している場合があります。

単一値で高い一意性があり、値の分布が偏っていない属性は候補を絞りやすいです。一方、Boolean のように大半が同じ値を持つものは、インデックスを使っても候補が大量になります。多値では1つの実体から複数のインデックスエントリが生じ得るため、構築・更新・容量の負担が増えます。

インデックスがあっても、すべての検索でそのインデックスが使われるわけではありません。DC はフィルターのすべての条件を評価し、使えるインデックスの中から、返す候補が最も少なくなりそうな1つを選びます[[35]](#ch02-ref-35)。選択性の高い別の条件があれば、そちらのインデックスが使われます。また、中間一致や後方一致の条件では、通常のインデックスが役に立ちません[[35]](#ch02-ref-35)。フィルターの AND／OR の組み方、比較規則、SearchBase とスコープ、最後に行われるアクセス制御の評価も、実際の処理量に影響します。ANR は1つの条件を複数の名前属性の検索に展開する仕組みなので、通常の1つの属性の等値検索より多くの処理を伴います。

タプルインデックスは、文字列を多数の断片（タプル）に分けてインデックスに登録するので、中間一致や後方一致の検索を大きく速くできます。その代わり、値ごとに多くの断片が作られるので、通常のインデックスよりデータベースが大きくなり、値の更新も遅くなります[[36]](#ch02-ref-36)。そのため、タプルインデックスを付けるかどうかは、その属性で中間一致の検索が実際にどれだけ行われるか、値の長さ、対象のオブジェクト数、更新の頻度を測ってから、属性ごとに決めます。`searchFlags` の変更はスキーマの変更として全 DC に複製され、各 DC が自分のインデックスを作るので、その負荷はフォレストのすべての DC に及びます。

PAS への追加は、GC の格納量と複製の負荷を増やします。1つのアプリケーションが遠隔ドメインの属性を頻繁に必要とするという理由で追加する場合は、全 GC でどれだけ値が増えるか、機密性、インデックス、バックアップへの影響まで見積もってください。属性の削除（無効化）や PAS からの除外は、既存のインスタンスにある値を消す操作とは別です（PAS の仕組みと GC の動作は[第15章 2.2節](15-global-catalog.md#ch15-replicas-and-pas)）。[[4]](#ch02-ref-4)[[6]](#ch02-ref-6)

<a id="ch02-index-and-replication-f6e4046" name="ch02-index-and-replication-f6e4046"></a>

#### 2.3.4 保存されない属性と複製されない属性

属性の値が特定の場所にない理由には、非複製属性、計算属性（constructed。要求のたびにほかの情報から計算され、値としては保存されない属性）、PAS に含まれない属性、RODC（読み取り専用 DC）にフィルターされる属性の4つがあり、それぞれ意味が違います。そのため、ある DC で値が見えないからといって、スキーマの定義が欠けているとは限りません。これらのうちスキーマ定義で決まる性質は `attributeSchema` の `systemFlags` ビットにも現れ、`0x1` が非複製、`0x2` が GC への複製、`0x4` が計算属性（constructed）、`0x10` がベーススキーマ（Category 1）を表します[[8]](#ch02-ref-8)[[29]](#ch02-ref-29)。次の表には、この4つに加えて、値を読めない・書けない・残らない理由になる性質も並べました。

| 分類 | 主な意味 | 典型的な誤解 |
|---|---|---|
| 非複製 | DC ごとにローカル値を持つ | 他 DC で違う値なら複製破損 |
| constructed | 要求時に他情報から計算する | その値の永続列を通常 Modify できる |
| PAS 外 | 他ドメイン GC 部分レプリカに配らない | 自ドメイン完全レプリカにも存在しない |
| RODC フィルター | 読取専用拠点への配布を制限 | どのクライアントにも機密扱いされる |
| system-only | クライアントの通常更新を制限 | 定義が公開されない、または値が常に読めない |
| confidential | 読取りに追加の権限を要求 | DB や通信が自動暗号化される |
| tombstone 保持 | 削除後の限定情報として残す | Recycle Bin の全復元情報と同じ |

たとえば、別の DC で読んだ `lastLogon`（非複製）、GC で読んだ他ドメインのオブジェクトの業務属性（PAS 外）、バックリンク（読む DC によって含まれる値が変わります。[2.2.4節](#ch02-attribute-definitions-9b0072c)）、RODC での秘密情報（フィルターされた属性）は、どれも「属性がない」ように見えますが、原因が保存・計算・認可のどこにあるかが違います。そのため、値が見えないときは、スキーマ定義のフラグに加えて、問い合わせたサーバーがどの種類のレプリカ（完全なレプリカ、GC の部分レプリカ、RODC）を持っているか、どの主体がどの操作で読んだかを合わせて考えます。

表の7つの分類は、値の所在と扱いの違いによって大きく2つに整理できます（[図2-8](#figure-02-schema-10)）。

<a id="figure-02-schema-10" name="figure-02-schema-10"></a>

![図2-8 値が見えない・書けない・残る理由](../images/02-schema-10.png)

**図2-8**　値が見えない・書けない・残る理由

[図2-8](#figure-02-schema-10)のように、期待した値が見えない、書けない、あるいは削除後に残る原因は大きく2通りに分かれます。1つはその場所にそもそも値が存在しない場合で、非複製、計算属性、PAS に含まれない属性、RODC のフィルターが該当します。もう1つは値が存在しても操作や保持に条件が付く場合で、system-only、confidential、tombstone への保持が該当します。属性定義のフラグを確認しても原因が絞り込めないときは、アクセス制御や接続先 DC の違いを続けて確認します。

実機で確かめる：[4.4.3 属性定義の systemFlags と PAS・systemOnly の値](#ch02-screen-verify-02-07-section)

<a id="ch02-index-and-replication-7e905bc" name="ch02-index-and-replication-7e905bc"></a>

#### 2.3.5 属性定義の項目と処理の段階

[2.2節](#ch02-attribute-definitions)とこの節で見た属性定義の項目は、名前の解決、値の検証、検索の計画、認可、複製、内部の処理のどこかに作用します。次の表は、`attributeSchema` の主な項目を、インスタンスの操作にどう作用するかと対応づけて示します（認可に関わる `attributeSecurityGUID` と `nTSecurityDescriptor` は[2.6節](#ch02-access-control)）。[[4]](#ch02-ref-4)[[14]](#ch02-ref-14)

| 定義項目 | 定義オブジェクトに保存する情報 | 実体操作での作用 | 変更・診断上の制約 |
|---|---|---|---|
| `cn` | スキーマオブジェクトの命名値 | スキーマ DN の識別 | `lDAPDisplayName` と別。ベース定義の改名を通常変更としない |
| `lDAPDisplayName` | LDAP で指定する属性名 | 検索フィルター・返却属性・Modify の名前解決 | 定義の名前競合、既存アプリの固定名を確認 |
| `attributeID` | 属性の OID | プロトコルとスキーマの属性識別 | 企業が管理する番号空間。既存 OID のコピー不可 |
| `schemaIDGUID` | 定義を識別する GUID | 属性特定 ACE が対象を指定 | インスタンス GUID とは別。環境間の安定した割当を検討 |
| `attributeSecurityGUID` | property set の GUID | 同じ集合に属する属性群への認可 | 個別属性 ACE と集合 ACE の影響を両方確認 |
| `attributeSyntax` | 組み込み構文の OID | 値の表現・比較・保存に関係 | この項目だけでなく `oMSyntax` などとの組合せで読む |
| `oMSyntax` | オブジェクトモデルの型番号 | 文字列・整数・参照などの型の区別 | 127 の場合は追加のオブジェクト構文情報が必要 |
| `oMObjectClass` | オブジェクト構文の識別情報 | DN などを含む構文の解釈 | バイナリー値をそのまま新構文として登録しない |
| `isSingleValued` | 単一値か多値か | Modify で複数値を許すか | 多値は順序付き配列ではない。返却範囲と別 |
| `rangeLower` | 最小値／最小サイズ | 各値の妥当性 | 数値・文字列・バイナリーで単位が異なる |
| `rangeUpper` | 最大値／最大サイズ | 過大値の拒否 | DB レコード上限・LDAP 上限とは別 |
| `searchFlags` | 複数の検索・保存・保護フラグ | インデックス、ANR、機密読取、削除保持など | ビット全体を replace して他フラグを消さない |
| `isMemberOfPartialAttributeSet` | GC への配布選択 | 他ドメイン GC の部分レプリカへ値を配送 | インデックスでもアクセス許可でもない |
| `linkID` | forward/back リンクの組の識別 | 内部参照、バックリンク、リンク値処理 | インスタンスのリンク値識別子・GUID とは別 |
| `systemFlags` | システムの属性特性 | 非複製、計算属性（constructed）、GC への複製など | ユーザーが自分で作るフラグではない |
| `systemOnly` | システムだけが変更できるか | クライアント書込の制約 | 定義が読めても実体値を書けるとは限らない |
| `isDefunct` | 定義の無効状態 | 新規・変更の検証 | 既存値を自動清掃しない |
| `mAPIID` | MAPI の属性 ID | 互換クライアントの属性解釈 | LDAP 名や OID の代替として割り当てない |
| `adminDisplayName` | 管理向け表示名 | UI の表示 | 認可や一意の実体キーではない |
| `adminDescription` | 管理向け説明 | 拡張の意味の文書化 | 値域や機密性を説明に書いても機械制約は別 |
| `nTSecurityDescriptor` | 定義オブジェクトの ACL など | だれが定義を読む・変更するか | 利用者オブジェクト上の属性値 ACL とは別 |
| `objectClass` | `attributeSchema` などのクラス | 定義そのものの型 | その属性を利用するユーザーのクラスではない |

表の項目は、DSA が要求を処理する順に沿って使われます。DSA は LDAP 名を解決し、型と制約を評価し、認可を判断してから、データベース層に書き込みます。そのため、AD DS のデータベースエンジンである [Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）の列として格納できる値でも、スキーマの制約やアクセス制御に反すれば、クライアントの要求は拒否されます（ESE の構造は[第3章](03-data-store.md#ch03-overview)）。逆に、値域に収まる値でも、非リンク多値属性の値の数、レコードの構成、通信や処理の上限に当たって失敗することがあります（データベースのページとレコードの制約は[第4章](04-database-32k-pages.md#ch04-overview)）。

この順序と、各段階で参照される属性定義の項目を[図2-9](#figure-02-schema-11)に示します。

<a id="figure-02-schema-11" name="figure-02-schema-11"></a>

![図2-9 属性定義の項目が働く段階](../images/02-schema-11.png)

**図2-9**　属性定義の項目が働く段階

[図2-9](#figure-02-schema-11)から分かるとおり、DSA が書き込み要求を処理する際には、定義の参照から構文・範囲・制約の検証、保存までが段階ごとに進み、それぞれの段階で対応する属性定義の項目が使われます。一方、検索計画に影響する `searchFlags` や、複製範囲に関わる項目は、この書き込み検証の順序とは別のタイミングで働きます。

実機で確かめる：[4.4 インデックス、検索、部分属性セットの設定を確認する](#ch02-observe-index-and-replication)

さらに詳しく：[3.2 変更の制約と無効化](#ch02-change-constraints)、[第15章「グローバルカタログの仕組み」](15-global-catalog.md#ch15-overview)、[第17章「Active Directory 検索の仕組み」](17-directory-search.md#ch17-overview)

<a id="ch02-class-definitions" name="ch02-class-definitions"></a>

### 2.4 クラスの定義

属性の定義がそろえば、それらを組み合わせてクラスを定義できます。クラスの定義（`classSchema`）は、インスタンスが持てる属性、必ず持つ属性、置ける場所を決め、継承と補助クラスによって、ほかのクラスの定義を取り込みます。

<a id="ch02-class-definitions-157cfc0" name="ch02-class-definitions-157cfc0"></a>

#### 2.4.1 クラス定義の項目

クラスはインスタンスに許される属性と配置を定めます。`governsID` はクラスの OID、`lDAPDisplayName` は LDAP 名、`schemaIDGUID` は子オブジェクト作成・削除を指定する ACE などに関係します。クラスの GUID と属性の GUID を取り違えると、意図した委任になりません。次の表は、クラス定義の主な項目とその役割です。

| 定義属性 | 役割 |
|---|---|
| `subClassOf` | 直接のスーパークラス |
| `mustContain`／`systemMustContain` | 必須属性の集合 |
| `mayContain`／`systemMayContain` | 任意属性の集合 |
| `possSuperiors`／`systemPossSuperiors` | インスタンスを配置できる親の構造クラス |
| `auxiliaryClass`／`systemAuxiliaryClass` | 追加で継承する補助クラス |
| `rDNAttID` | 命名に用いる属性 |
| `objectClassCategory` | 構造、抽象、補助などのカテゴリ |
| `defaultObjectCategory` | 新規インスタンスの検索用分類 |
| `defaultSecurityDescriptor` | 新規作成時の既定セキュリティ記述子 |
| `defaultHidingValue` | 管理画面の既定表示に関係 |
| `isDefunct` | 定義の無効化状態 |

クラス定義の項目を、何を決めるかという役割ごとに[図2-10](#figure-02-schema-12)に示します。

<a id="figure-02-schema-12" name="figure-02-schema-12"></a>

![図2-10 クラス定義が決める4つのこと](../images/02-schema-12.png)

**図2-10**　クラス定義が決める4つのこと

[図2-10](#figure-02-schema-12)のように、`classSchema` オブジェクトはクラス自身の識別子・種類・無効化の状態に加えて、継承元、持てる属性、配置できる場所、新規作成時の既定値という4つの要素を規定します。なお、`mustContain` や `mayContain` などには system 側の対になる項目（`systemMustContain` や `systemMayContain`）があり、実効的な定義では両方が合わせて使われます（[2.4.4節](#ch02-class-definitions-91fd70b)）。

実効的な必須属性と任意属性は、直接のクラスだけでなく、継承元のクラス、補助クラス、system 側の集合を合わせて決まります。そのため、`mayContain` に見当たらない属性だからといって禁止と判断する前に、上位クラスから継承されていないかを確認します。逆に、補助クラスによって属性は追加できても、配置できる親の規則（`possSuperiors`）は補助クラスからは継承されません。[[7]](#ch02-ref-7)

<a id="ch02-class-definitions-164f4ed" name="ch02-class-definitions-164f4ed"></a>

#### 2.4.2 クラスの種類と継承

構造クラスは実体オブジェクトの種類を定めます。抽象クラスは共通定義を提供するクラスで、単独ではインスタンスを作れません。補助クラスは追加の属性群を提供し、構造クラスの継承階層を無理に変えずに拡張するために用います。`top` は共通の基礎となる抽象クラスです。

クラスの種類と、`objectClassCategory` の4つの値の関係を[図2-11](#figure-02-schema-13)に示します。

<a id="figure-02-schema-13" name="figure-02-schema-13"></a>

![図2-11 クラスの4つの種類](../images/02-schema-13.png)

**図2-11**　クラスの4つの種類

[図2-11](#figure-02-schema-13)に整理したように、実体を作れる構造クラスを中心に、共通定義を引き継ぐ相手として抽象クラスを継承し、追加の属性集合を取り込むために補助クラスを関連づけます。`objectClassCategory` の値は、X.500 由来の歴史的な分類である 88 クラスが `0`、構造クラスが `1`、抽象クラスが `2`、補助クラスが `3` です。値 `0` の 88 クラスは、新しいクラスには使いません[[52]](#ch02-ref-52)。なお、Windows 標準のベーススキーマ（Category 1：`systemFlags` に `0x10` ビットを持つ定義で、変更や無効化が制限される）か後から追加した拡張定義（Category 2）かという区分はこれとは別の分類なので、`objectClassCategory` の値と混同しないようにします。

クラスの継承と、ディレクトリツリー上の包含関係（[組織単位](../GLOSSARY.md#term-ou)（OU）の中にオブジェクトを置くこと）を混同してはいけません。`computer` が `user` から継承することは、コンピューターオブジェクトがユーザーオブジェクトの下に格納されるという意味ではありません。クラスの継承は型の関係であり、ディレクトリ上の親子は `possSuperiors` などによる配置の関係です。

クラスの継承と実体の配置は別の関係です（[図2-12](#figure-02-schema-03)）。

<a id="figure-02-schema-03" name="figure-02-schema-03"></a>

![図2-12 クラスの継承とディレクトリ上の配置](../images/02-schema-03.png)

**図2-12**　クラスの継承とディレクトリ上の配置

[図2-12](#figure-02-schema-03)のように、スキーマ NC 上の継承関係では `computer` が `user` を、`user` が `organizationalPerson` を、さらにその上で `person` を `subClassOf` で継承しています。しかし、ディレクトリの木における実体の配置は継承とは独立した規則で決まり、たとえば `OU=Sales` の下に `user` の実体 sales01 と `computer` の実体 SRV01 が並列に置かれます。`computer` を配置できる親（`possSuperiors`）のクラスに `user` は含まれないため、継承元であっても `user` の下に `computer` の実体を置くことはできません。

実機で確かめる：[4.5.1 computer クラスの上位クラスと配置先の親（Relationship タブ）](#ch02-screen-verify-02-04-a-section)

<a id="ch02-class-definitions-2d471cb" name="ch02-class-definitions-2d471cb"></a>

#### 2.4.3 補助クラスの静的な関連づけと動的な関連づけ

補助クラスを使う方法は2つあります。1つは、クラスの定義で、構造クラスの `auxiliaryClass` に補助クラスを関連づける方法で、これを静的な関連づけと呼びます。この場合、その構造クラスのインスタンス全体が、補助クラスの属性を利用できるようになります。追加の属性を必要とするのが一部の利用者だけであっても、定義をクラスに付ければ、そのクラスのすべてのインスタンスに許される属性が変わります。

ただし、既存のクラスに補助クラスを加えることで、既存のクラスの必須属性を増やすことはできません[[8]](#ch02-ref-8)。アプリケーションがある値を必須として扱いたい場合でも、既存のクラスに対してはスキーマで強制できないので、アプリケーション側の検証で補います。

もう1つの方法である動的補助クラスは、補助クラスをクラス全体ではなく、特定のオブジェクトのインスタンスに関連づける方法です。関連づけたオブジェクトだけが補助クラスの属性を持てるので、静的な関連づけと違って影響を一部に限れます。その代わり、どのオブジェクトに補助クラスが付いているかがオブジェクトごとに違うので、検索の条件、管理 UI での見え方、補助クラスを想定していないアプリケーションの動作を、それぞれ確かめる必要があります。動的補助クラスを使えるのは、フォレストのすべての DC が Windows Server 2003 以降で、[フォレスト機能レベル](../GLOSSARY.md#term-ffl)（[第23章 2.1節](23-functional-levels.md#ch23-functional-level-scope)）が Windows Server 2003 以上のときです[[13]](#ch02-ref-13)。また、補助クラスそのものはスキーマに正式に定義しておく必要があり、定義のない属性をオブジェクトに付けるための抜け道ではありません。

静的な関連づけと動的な関連づけの違いを[図2-13](#figure-02-schema-14)で比較します。

<a id="figure-02-schema-14" name="figure-02-schema-14"></a>

![図2-13 補助クラスの2つの関連づけ](../images/02-schema-14.png)

**図2-13**　補助クラスの2つの関連づけ

[図2-13](#figure-02-schema-14)で比べると、静的な関連づけでは構造クラスの定義そのものに補助クラスを結びつけるため、そのクラスに属するすべての実体が補助属性を使えます。一方、動的な関連づけでは個別のオブジェクトに補助クラスを付与するため、たとえばオブジェクト B にだけ付与した場合、同じクラスであってもオブジェクト A や C では補助属性を使えません。動的な関連づけを利用するには、対応するフォレスト機能レベルなどの環境条件を満たしている必要があります。

名前が似ている `dynamicObject` は、有効期限（TTL）が過ぎると自動的に消えるエントリを作るための補助クラスであり、動的補助クラスという仕組み全体とは意味が違います。補助クラスを特定のインスタンスへ関連づけることと、そのインスタンスが有効期限で消えることは別の性質なので、混同してはいけません。なお、Windows 2000 では、インスタンスに付けた補助クラスを後から外すことはできませんでした[[13]](#ch02-ref-13)。現行の環境でも、補助クラスの追加・削除が許されるかは、クラスと属性の定義、補助属性の値が残っていないか、システムの制約によって決まります。

実機で確かめる：[4.5.3 動的補助クラスの付与と削除条件を確認する](#ch02-observe-dynamic-auxclass)

<a id="ch02-class-definitions-91fd70b" name="ch02-class-definitions-91fd70b"></a>

#### 2.4.4 実効的な定義の組み立て

あるクラスのインスタンスに何が許されるかは、その `classSchema` オブジェクトに直接書かれた値だけでは分かりません。直接のスーパークラスを `top` までたどり、それぞれのクラスの必須・任意属性と補助クラスを読み、system 側の集合も合わせて、はじめて実効的な定義になります（[2.4.1節](#ch02-class-definitions-157cfc0)）。配置できる親は、上位の構造クラスと抽象クラスからは継承されますが、補助クラスからは継承されません。クラス定義の各項目について、実効的な規則を求めるときに追加で行う処理は次のとおりです。[[7]](#ch02-ref-7)

| 定義項目 | 直接定義するもの | 実効規則を読む時の追加処理 |
|---|---|---|
| `governsID` | クラスの OID | 全クラス・属性の識別空間で衝突を確認 |
| `schemaIDGUID` | クラスの GUID | 子オブジェクト操作 ACE の対象と照合 |
| `lDAPDisplayName` | LDAP のクラス名 | 検索と Add で使う名前と照合 |
| `subClassOf` | 直接の上位クラス | `top` までの構造・抽象継承をたどる |
| `objectClassCategory` | 0/1/2/3 のカテゴリ | 0（88 クラス）/1（構造）/2（抽象）/3（補助）を区別 |
| `mustContain` | 管理可能な必須属性集合 | `systemMustContain`、継承元、補助クラスとの合成 |
| `systemMustContain` | システムの必須属性集合 | 一般拡張での自由変更としない |
| `mayContain` | 管理可能な任意属性集合 | `systemMayContain`、継承元、補助クラスとの合成 |
| `systemMayContain` | システムの任意属性集合 | OS 更新の変更と独自拡張の変更を区別 |
| `auxiliaryClass` | 関連づけた補助クラス | そのクラスの属性規則を組み入れる |
| `systemAuxiliaryClass` | システムが関連づけた補助クラス | ベースクラスの必要な補助規則を持つ |
| `possSuperiors` | 許される親の構造クラス | 上位の構造・抽象クラスの許容を合わせる |
| `systemPossSuperiors` | システムが許す親 | 補助クラスからの単純な親継承とは別 |
| `rDNAttID` | 命名に使う属性 | その構文・値域と親内一意性を確認 |
| `defaultObjectCategory` | 新規実体の検索用分類 | 実体の `objectCategory` と UI の検索条件を照合 |
| `defaultSecurityDescriptor` | 新規実体の既定セキュリティ記述子（SD） | 親の継承・作成者・明示 SD と合わせる |
| `defaultHidingValue` | UI に関係する既定非表示 | `showInAdvancedViewOnly` などと表示側を確認 |
| `systemOnly` | システムに限定されるクラス | 通常 Add/Delete の可否を別に確認 |
| `isDefunct` | 定義の無効化 | 活性な依存クラス・属性の有無を確認 |

実効の必須属性を集合として表すなら、対象のクラスと、その継承元・補助クラスのそれぞれの `mustContain ∪ systemMustContain` を合わせたものになります。実効の任意属性も同じように合成します。このとき、同じ属性が複数のクラスから重ねて現れることがあるので、名前の文字列ではなく属性の正式な定義で重複を除きます。また、合成した属性の中には、計算属性（constructed）やシステムだけが書ける属性（system-only）も含まれます。これらをアプリケーションが入力すべき値として扱うと、Add が失敗することがあります。

3つの定義から実効的な属性を求める仕組みを[図2-14](#figure-02-schema-15)に示します。

<a id="figure-02-schema-15" name="figure-02-schema-15"></a>

![図2-14 実効的な必須・任意属性の求め方](../images/02-schema-15.png)

**図2-14**　実効的な必須・任意属性の求め方

[図2-14](#figure-02-schema-15)のように、あるクラスの実効的な必須属性と任意属性は、クラス自身の定義、継承元のクラスの定義、関連づけられた補助クラスの定義の3つを和集合として合成して決まります。同じ属性が複数の定義に現れた場合も、表示名の文字列ではなく正式な属性定義として1つに統合されます。ただし、配置できる親（`possSuperiors`）の規則だけは別扱いで、補助クラスからは継承されません。

配置できる親の合成は、属性とは別の規則に従います。補助クラスが属性を加えても、その補助クラスの `possSuperiors` によって構造クラスの配置先が広がるわけではありません[[7]](#ch02-ref-7)。また、定義を読むだけでは、どの値をサーバーが自動で生成し、どの値に既定値があり、どの値をクライアントが送らなければならないかを完全には判断できません。作成用のテンプレートを作ったら、実際に Add を試し、その結果と現在の定義を突き合わせて確かめます。

クラス C の実効属性をプログラムで読む場合は、まず C の直接のスキーマ定義、subClassOf の系譜、system 側と非 system 側の補助クラスの集合を確認します。同じ補助クラスが複数の経路から参照されることがあるので、正式な定義の識別子と、すでに読んだ定義の集合を使い、同じ定義を重ねて処理しないようにします。参照先が見つからないときは、複製がまだ届いていない、無効化されている、接続先が違う、名前を解決できない、のどれに当たるかを判断します。見つからない参照を空の集合として扱って処理を続けると、必須属性の欠けたテンプレートができてしまいます。

合成のときに誤りやすい点が3つあります。クラスに直接書かれた `mustContain` が空でも、上位クラスや補助クラスから必須属性が加わることがあります。反対に、複数のクラスの `mayContain` に同じ属性が現れても、実効的な集合の中では1つの属性です。また、system 側の集合を読み落とすと、アプリケーションは不完全な作成用のテンプレートを作ってしまいます。

抽象スキーマ（[2.1.2節](#ch02-schema-purpose-31a5b6c)）を使えば、よく使う定義を継承の結果も含めてまとめて取得できますが、`searchFlags`、PAS、機密性、定義オブジェクトの ACL などの詳細はそこからは分かりません。そのため、インスタンスに許される属性の一覧を求める処理と、インデックス・複製・認可の設定を読む処理は、別々に作ります。また、求めた一覧の中の属性は、Add で送る必要がある値、システムが生成する値、読み取りだけができる計算属性、書き込めない back リンクに分けておきます。分けておかないと、送ってはならない値まで含んだテンプレートができてしまいます。

<a id="ch02-class-definitions-bbbf50f" name="ch02-class-definitions-bbbf50f"></a>

#### 2.4.5 objectClass と objectCategory

インスタンスが自分のクラスを表す属性には、`objectClass` と `objectCategory` の2つがあります。`objectClass` は継承元の構造クラスと抽象クラスを含む多値属性であり、最も派生したクラスだけを返す単一値の属性ではありません。たとえばユーザーのインスタンスでは、`top`、`person`、`organizationalPerson`、`user` が並びます。ただし、クラス定義で関連づけた補助クラス（`computer` の `ipHost` など）は `objectClass` に含まれません[[15]](#ch02-ref-15)。一方、`objectCategory` は1つの分類を示す属性で、検索の効率や既存の UI との互換性に関係し、既定の分類が上位クラスを指す場合があります（ユーザーの `objectCategory` が `person` を指す例は[2.1.3節](#ch02-screen-verify-02-01-a1-section)の[画面2-2](#ch02-screen-verify-02-01-b1)で確認します）。`computer` のように `user` から派生したクラスがあるので、`objectClass=user` だけで人間の利用者を絞ったつもりでも、コンピューターなどが含まれ得ます[[15]](#ch02-ref-15)。次の表は、よく使うフィルターの例と、それが返す範囲についての注意です。

| LDAP 条件の例示 | 意図 | 注意 |
|---|---|---|
| `(objectClass=user)` | ユーザー系の実体 | 継承元としてユーザーを持つ computer などを含み得る |
| `(objectCategory=person)` | person 分類の実体 | user/contact などの関連クラスを含み得る |
| `(&(objectCategory=person)(objectClass=user))` | person 分類のユーザー系 | 独自派生クラスと inetOrgPerson の扱いを確認 |
| `(objectCategory=computer)` | computer 分類の実体 | ユーザーの全 SID 一覧ではない |
| `(objectClass=attributeSchema)` | 属性定義 | 実体ユーザーの属性値ではなく Schema NC を読む |
| `(objectClass=classSchema)` | クラス定義 | `objectClassCategory` と Category1/2 を混同しない |
| `(isMemberOfPartialAttributeSet=TRUE)` | PAS 候補属性 | GC で全値受信済みの証明ではない |
| `(isDefunct=TRUE)` | 無効な定義 | 既存実体が消えたという意味ではない |

コンピューターの実体を例に、3つのフィルターで返る範囲の違いを[図2-15](#figure-02-schema-16)で比較します。

<a id="figure-02-schema-16" name="figure-02-schema-16"></a>

![図2-15 objectClass と objectCategory の違い](../images/02-schema-16.png)

**図2-15**　objectClass と objectCategory の違い

[図2-15](#figure-02-schema-16)が示すように、コンピューター SRV01 の `objectClass` は多値であり継承元の `user` も含むため、`objectClass=user` だけのフィルターではユーザーだけでなくコンピューターも一致します。一方、`objectCategory` は単一値で SRV01 では computer 分類を指すため、ユーザーだけを取り出したいときは `objectCategory=person` を組み合わせます。実際の検索結果は[4.5.2節](#ch02-screen-verify-02-06-section)の[画面2-18](#ch02-screen-verify-02-06)で確認します。

既存の構造クラスから派生させて新しいクラスを作るときは、`defaultObjectCategory` を派生元と同じ分類に合わせておくと、既存の UI が新しいクラスのインスタンスを見つけるのに役立つ場合があります。しかし、既存のアプリケーションが `objectClass` の最も派生したクラスの名前を固定で調べていたり、未知のクラスを拒否したりすれば、分類を合わせただけでは互換になりません。

`objectClass` には Windows Server 2008 以降で既定のインデックスが付けられています[[15]](#ch02-ref-15)。一方で、`objectClass` はすべてのオブジェクトが `top` を含むなど値の重複が多いため、インデックスがあっても候補を絞りにくい属性です[[15]](#ch02-ref-15)[[16]](#ch02-ref-16)。検索の性能は、実際のクエリがどのインデックスを使ったかを DC の診断で調べ（[第17章](17-directory-search.md#ch17-overview)）、条件の選択性や返却する属性とあわせて判断します。

<a id="ch02-observe-effective-schema" name="ch02-observe-effective-schema"></a>

#### 2.4.6 継承元と補助クラスの必須属性の表示

`user` クラス自身には必須属性の直接定義がありませんが、`top` までの継承元と補助クラスをたどると、実効的な必須属性と任意属性が合成されます。

```powershell
Import-Module ActiveDirectory
$FormatEnumerationLimit = -1
$sch = (Get-ADRootDSE -Server dc01).schemaNamingContext
$names = @()
$name = 'user'
while ($name) {
    $names += $name
    $o = Get-ADObject -Server dc01 -SearchBase $sch `
        -LDAPFilter "(&(objectClass=classSchema)(lDAPDisplayName=$name))" `
        -Properties subClassOf,auxiliaryClass,systemAuxiliaryClass
    $names += @($o.auxiliaryClass) + @($o.systemAuxiliaryClass)
    if ($name -eq 'top') { $name = $null } else { $name = $o.subClassOf }
}
$names | Where-Object { $_ } | Select-Object -Unique | ForEach-Object {
    Get-ADObject -Server dc01 -SearchBase $sch `
        -LDAPFilter "(&(objectClass=classSchema)(lDAPDisplayName=$_))" `
        -Properties lDAPDisplayName,subClassOf,mustContain,systemMustContain,auxiliaryClass,systemAuxiliaryClass
} | Select-Object lDAPDisplayName,subClassOf,
    @{n='must';e={$_.mustContain -join ', '}},
    @{n='systemMust';e={$_.systemMustContain -join ', '}},
    @{n='aux';e={(@($_.auxiliaryClass)+@($_.systemAuxiliaryClass)) -join ', '}} |
    Format-Table -Wrap -AutoSize
$s = [ADSI]'LDAP://dc01/schema/user'
$s.MandatoryProperties | Sort-Object
[pscustomobject]@{OptionalProperties=@($s.OptionalProperties).Count}
Get-ADObject -Server dc01 -SearchBase $sch -LDAPFilter '(lDAPDisplayName=inetOrgPerson)' `
    -Properties lDAPDisplayName,subClassOf | Format-Table lDAPDisplayName,subClassOf -AutoSize
```

<a id="ch02-screen-verify-02-12" name="ch02-screen-verify-02-12"></a>

![画面2-4 user の継承元・補助クラスと合成された必須属性](../images/captures/VERIFY-02-12.png)

**画面2-4**　user の継承元・補助クラスと合成された必須属性

[画面2-4](#ch02-screen-verify-02-12)では、`user` 自身の `must` と `systemMust` は空ですが、`person` と `mailRecipient` に `cn`、`securityPrincipal` に `sAMAccountName` と `objectSid`、`top` に4つの必須属性があります。ADSI の合成結果には、重複する `cn` を1つにまとめた7つの必須属性が並びます。任意属性は Windows Server 2025 の既定スキーマで 399件です。この一覧はクラスとして持てる属性の定義であり、作成時にクライアントが7つすべての値を明示して送るという意味ではありません。`inetOrgPerson` の `subClassOf` は `user` なので、このクラスにも継承元の規則がそのまま加わります。

実機で確かめる：[4.5 クラスの継承と検索範囲を確認する](#ch02-observe-class-definitions)、[4.5.2 (objectClass=user)は computer も返す](#ch02-screen-verify-02-06-section)

さらに詳しく：[3.2 変更の制約と無効化](#ch02-change-constraints)

<a id="ch02-validation" name="ch02-validation"></a>

### 2.5 オブジェクトの作成と変更での検証

[2.2節](#ch02-attribute-definitions)から[2.4節](#ch02-class-definitions)で見た定義は、クライアントがオブジェクトを作成・変更するときに、DSA が要求を検証するために使います。Add や Modify の要求は属性の構文・必須項目・配置先の親などの規則に照らして検査され、条件に反する要求はエラーを返して拒否されます。

<a id="ch02-validation-3f02aac" name="ch02-validation-3f02aac"></a>

#### 2.5.1 構造規則と内容規則

構造規則は「何の下に作れるか」、内容規則は「どの属性を持てるか」を定めます。LDAP Add はアクセス制御だけでなくこの2つの規則にも照らして検証されるので、Add が拒否されたときに親コンテナーの ACL だけを調べても、原因が見つからないことがあります。指定した構造クラスがその親の下に許されるか、必須属性がそろっているか、各属性が構文・値域に合うか、システムが管理する属性をクライアントが設定しようとしていないかも調べます（具体例は[2.5.2節](#ch02-validation-4c00d57)と[4.6.1節](#ch02-screen-verify-02-11-section)の[画面2-20](#ch02-screen-verify-02-11)、[4.6.2節](#ch02-observe-content-rules)の[画面2-21](#ch02-screen-verify-02-15)）。

Add が受理されるために満たすべき条件を、3つの規則に分けて[図2-16](#figure-02-schema-17)に示します。

<a id="figure-02-schema-17" name="figure-02-schema-17"></a>

![図2-16 Add が受理される条件](../images/02-schema-17.png)

**図2-16**　Add が受理される条件

[図2-16](#figure-02-schema-17)のとおり、LDAP の Add 要求は、構造規則、内容規則、アクセス制御の3つすべてを満たして初めて受理され、データベース層へ書き込まれます。どれか1つでも満たさなければ拒否されます。構造規則や内容規則とアクセス制御は独立して判定されるため、どれほど強い権限を与えても、スキーマ上許されない親の下にオブジェクトを作成できるようにはなりません（2.5.2節）。

DSA は、クライアントから直接受け取る更新（発生元の更新）を受け付けるときに、スキーマに照らして検証します。LDAP クライアントが見かけ上のクラス名を指定しただけで、ESE（[第3章](03-data-store.md#ch03-overview)）のどの列へでも書き込めるわけではありません。オブジェクトの操作は、ディレクトリの意味論による検証を経た後でデータベース層へ渡されます。

実機で確かめる：[4.6.2 内容規則違反とシステム生成属性を確認する](#ch02-observe-content-rules)

<a id="ch02-validation-4c00d57" name="ch02-validation-4c00d57"></a>

#### 2.5.2 Add が拒否されたときの原因の切り分け

Add で新しいオブジェクトを作るには、別々の条件をすべて満たす必要があります。親に子オブジェクトを作成する権限（Create Child）があること、親のクラスが `possSuperiors` の規則で許されていること、RDN に使う命名属性の値が構文と長さに合っていること、同じ親の中で名前が重ならないこと、です。権限はアクセス制御の判定に使われるだけで、スキーマの規則による検証とは別に行われます。そのため、権限をフルコントロールに変えても、許されない親の下に作れるようになったり、未知のクラスを使えるようになったりするわけではありません。次の表は、Add が拒否される主な原因と、確かめる定義やデータです。

| 拒否の原因 | 定義・データの確認 |
|---|---|
| クラスが未定義 | 接続先スキーマ、複製、LDAP 名 |
| 上位・補助定義が不足 | subClassOf と auxiliaryClass の依存 |
| 親のクラスが禁止 | possSuperiors と system 側、継承元 |
| RDN が不正 | rDNAttID、構文、値域、エスケープ |
| 兄弟名が重複 | 親内の DN/RDN、削除・競合状態 |
| 必須値がない | 実効的な必須属性の集合、システムが生成する値・既定の扱い |
| 不許可属性がある | 実効的な任意属性の集合と補助クラス |
| 書き込みがシステムに限定される | 属性・クラスの systemOnly など |

新しい定義をスキーママスターで追加し、それが読めることを確かめた後でも、この切り分けは必要です。定義が存在しても、接続先の DC のキャッシュにまだ反映されていなければ Add は失敗しますし、入力値、親のクラス、操作する主体の権限、接続先のレプリカの種類によっても失敗します。そのため、キャッシュ、入力、親、主体、レプリカの順に原因を絞り込んでください。原因を確かめないままスキーマを拡張して失敗を避けようとすると、取り消せない変更をフォレストに加えることになります。

実機で確かめる：[4.6 作成や変更の制約を確認する](#ch02-observe-validation)、[4.6.1 配置が許されない親の下への OU の作成は管理者でも拒否される](#ch02-screen-verify-02-11-section)

さらに詳しく：[3.1 スキーマの更新とキャッシュへの反映](#ch02-update-and-cache)、[3.2 変更の制約と無効化](#ch02-change-constraints)

<a id="ch02-access-control" name="ch02-access-control"></a>

### 2.6 スキーマとアクセス制御

スキーマそのものはアクセスの可否を判定しませんが、ACE が対象を指すための GUID、機密属性のフラグ、新しいオブジェクトの既定のセキュリティ記述子という3つの形で、アクセス制御（[第38章](38-security-descriptors-acls.md#ch38-overview)）に材料を提供します。

<a id="ch02-access-control-f011b84" name="ch02-access-control-f011b84"></a>

#### 2.6.1 定義の ACL、インスタンスの ACL、対象を指す GUID

属性定義の `nTSecurityDescriptor` はスキーマオブジェクト自体へのアクセスを制御します。それとは別に、ユーザーなどのインスタンスのセキュリティ記述子が、そのオブジェクトの属性値をだれが読み書きできるかを制御します。定義が読めるから値も読めるという関係ではありません。

ドメイン、構成、スキーマ NC の管理権限は異なります。ドメインの OU にユーザー作成権限があっても、スキーマ定義やフォレスト構成に同じ権限があるわけではありません。逆にスキーマ定義変更の権限は影響が広く及ぶので、日常的なユーザー管理アカウントへ付与しません。

インスタンスの ACE は、対象の属性やクラスを GUID で指します。ACE で属性へのアクセスを許可するときは、`schemaIDGUID` を指定するとその属性だけに、property set（関連する属性をまとめた集合）の `attributeSecurityGUID` を指定すると集合に属するすべての属性に適用されます[[4]](#ch02-ref-4)。この2種類の ACE は許される範囲が違うので、区別して設計します。たとえば、業務属性 A と B が同じ property set に属しているとき、あるグループにその集合の読み取りを与えると、A だけを考えた設計より広い範囲が許される可能性があります。

classSchema の `schemaIDGUID` は、ACE で「どのクラスの子オブジェクトの作成・削除を許すか」を指定するときに使います。属性の GUID を指定すべき場所にクラスの GUID を置くと、その ACE はクラスを対象にしたものになり、意図した属性の委任にはなりません。objectGUID（個々のオブジェクト）、schemaIDGUID（属性やクラスの定義）、property set の GUID（属性の集合）、拡張権限の rightsGuid（操作）は、どれも同じ形の GUID として表示されますが、指すものが違います。表示が似ているからといって取り違えると、ACE は意図した対象に適用されません。

4つの GUID がそれぞれ何を指すかを[図2-17](#figure-02-schema-18)で比較します。

<a id="figure-02-schema-18" name="figure-02-schema-18"></a>

![図2-17 同じ形の GUID が指すもの](../images/02-schema-18.png)

**図2-17**　同じ形の GUID が指すもの

[図2-17](#figure-02-schema-18)のとおり、見た目が同じ GUID でも、参照先によって ACE が適用される対象がまったく異なります。属性の `schemaIDGUID` を ACE に指定するとその属性単体に適用され、property set の GUID を指定するとその集合に含まれるすべての属性にまとめて適用されます。また、クラスの `schemaIDGUID` は、子オブジェクトの作成や削除を許可する対象クラスを指定するために使います。種類の異なる GUID を取り違えると、意図した権限が機能しません。

実機で確かめる：[4.3.3 属性の GUID と property set による ACE 適用を確認する](#ch02-observe-propertyset-guid)

<a id="ch02-access-control-5c48bf9" name="ch02-access-control-5c48bf9"></a>

#### 2.6.2 機密属性と値を隠せる範囲

通常の属性は、READ_PROPERTY の許可があれば読めます。それでは秘密を守れない属性には、`searchFlags` に機密ビット（`0x80`、10進で `128`）を付けます。この機密属性を読むには、READ_PROPERTY に加えて CONTROL_ACCESS の権限も求められます[[24]](#ch02-ref-24)。読み取りのアクセスチェックは、一致したオブジェクトの属性を返すときだけでなく、オブジェクトが検索フィルターに一致するかを評価するときにも行われます[[24]](#ch02-ref-24)。ただし、フルコントロールや、すべての拡張権限を与える ACE には CONTROL_ACCESS が含まれるので、意図せず機密属性が読めるようになる場合もあります。対象を指定しない汎用の ACE で CONTROL_ACCESS を与えた場合も同じで、そのオブジェクトのすべての拡張権限（Reset Password や Send As など）まで許してしまいます[[24]](#ch02-ref-24)。CONTROL_ACCESS を与えるときは、対象を機密属性（またはそれを含む property set）に限ったオブジェクト固有の ACE を使います。属性を機密属性にしても、CONTROL_ACCESS が広い範囲に与えられていれば、期待どおりに読み取りを限定できるとは限りません。そのため、許可と拒否、継承、集合と個別の指定を合わせて確認し、実際にどの属性がだれに読めるのかを確かめます。

機密フラグは、読み取りのアクセスチェックを厳しくするだけで、値を暗号化するものではありません。ただし、Windows Server 2025 の DC は、機密属性の検索、既存の値の変更、機密属性の値を持つオブジェクトの追加を、暗号化された接続（TLS または [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）の暗号化）で行うことを求めます[[43]](#ch02-ref-43)[[45]](#ch02-ref-45)。暗号化されていない接続では、検索結果から機密属性が外され（クライアントにはエラーが返らず、Directory Service ログにイベント 3079 が記録されます）、変更と追加は `INSUFF_ACCESS_RIGHTS` で拒否されます（変更はイベント 3080、追加は 3081。[第17章 2.8.2節](17-directory-search.md#ch17-search-visibility-5317d18)）[[45]](#ch02-ref-45)。この要件は、`dsHeuristics` の 31 文字目で操作ごとに無効にできます（検索が 1、変更が 2、追加が 4です。複数を無効にするときは、合計した値を指定します）。無効にした DC は、起動時にイベント 3076〜3078 を記録します。安全ではないので、一時的な措置にとどめます[[45]](#ch02-ref-45)。Windows Server 2025 や Windows 11 24H2 以降の標準 LDAP クライアントは既定でセッションを暗号化するため、そのまま動作します。一方、Windows 11 23H2 以前・Windows Server 2022 以前の端末や非 Windows クライアントでは、[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）または SASL 暗号化（`LDAP_OPT_ENCRYPT`）を明示しないと値が欠落・拒否されます[[45]](#ch02-ref-45)。

LDAP の TLS、署名、SASL の保護、チャネルバインディング（[第18章](18-ldap-security.md#ch18-overview)）は機密フラグとは別の設定なので、ネットワーク上の値を守るには、それらを別に構成します。また、DC のデータベースやバックアップを直接読める特権主体に対しては LDAP のアクセスチェックが働かないので、機密フラグでは値を守れません。パスワードなどの秘密情報は、この読み取りモデルとは別に、製品固有の仕組みで保護されています。

RODC に複製させたくない属性の扱いと、通常のクライアントによる機密属性の読み取りは別の問題です。RODC フィルター属性セット（RODC に複製しない属性の集合）は `searchFlags` の `0x200`（`fRODCFilteredAttribute`、10進で `512`）で指定し（[2.3.2節](#ch02-index-and-replication-edfacee)）[[38]](#ch02-ref-38)、保存・複製の範囲を決めるものであって、書き込み可能 DC での読み取りを制限するものではありません。GC の PAS と RODC のフィルターが関係する場合は、拠点に何を保存するかと、だれが何を読めるかという2つの観点を、別々に確かめます。

`defaultHidingValue` と displaySpecifier（表示指定子）は管理 UI 上での表示方法を決める設定であり、アクセス制御とは別の仕組みです。管理画面に表示されない属性でも、LDAP の読み取り権限を持つ主体は別のツールで値を取得できる場合があります。したがって、業務上隠したい属性には表示設定ではなく ACL や機密ビットによる保護を適用します。

実機で確かめる：[4.4.4 RODC フィルターと機密属性のビットを確認する](#ch02-observe-rodc-filtered-schema)

<a id="ch02-access-control-39ec43a" name="ch02-access-control-39ec43a"></a>

#### 2.6.3 新しいオブジェクトの既定のセキュリティ記述子

クラス定義の `defaultSecurityDescriptor` は、そのクラスの新しいインスタンスを作るときの既定のセキュリティ記述子（SD）です。ただし、新しいオブジェクトの nTSecurityDescriptor は、この既定値を無条件に丸ごとコピーして作られるわけではありません。作成時に明示的に指定された SD、親から継承される ACE、スキーマの既定値、作成した主体のトークンが持つ既定値などが、規則に従って組み合わされます。所有者と primary グループも、別の要素として設定され、特別な保護の処理が加わるオブジェクトもあります。スキーマの既定の SD が使われるのは、作成時に SD が指定されなかったときだけです[[21]](#ch02-ref-21)。次の表は、条件ごとに[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）がどう組み立てられるかを示します。

| 条件 | DACL の組立て |
|---|---|
| 明示 SD あり | SE_DACL_PROTECTED などの条件に従い親の継承を合成 |
| 明示 SD なし・スキーマの既定あり | クラスの既定の DACL と親の継承を合成 |
| スキーマの既定なし | 作成者トークンの既定の DACL が関係 |
| 指定・継承・既定の DACL なし | 古い SDK の記述では NULL DACL とされていたが、現行の MS-ADTS 仕様では AD DS における NULL DACL を禁止 |

表の最後の行は、SDK の資料[[21]](#ch02-ref-21)では、指定・継承・既定のいずれの DACL もない場合に DACL のないオブジェクト（NULL DACL）が作られると説明されています。ただし、AD DS の DC が管理するセキュリティ記述子では、現行のプロトコル仕様 MS-ADTS が NULL DACL を禁止しており[[30]](#ch02-ref-30)、この規定に従います（[第38章 2.6節](38-security-descriptors-acls.md#ch38-initial-acl)）。

空の DACL と NULL DACL は同じではありません。空の DACL は許可の ACE を1つも持たない DACL で、どのアクセスも許可しません。NULL DACL は DACL そのものがない状態で、すべてのアクセスを許します。この2つを混同すると、既定の権限を絞ったつもりで、広いアクセスを与えてしまいます。そのため、既定値を設計したら、実際に作られたオブジェクトの SD を確認し、親からの継承、制御フラグ、所有者、SACL を含めて確かめます。

新しいオブジェクトの DACL が決まる順序と、空の DACL と NULL DACL の違いを[図2-18](#figure-02-schema-19)に示します。

<a id="figure-02-schema-19" name="figure-02-schema-19"></a>

![図2-18 新しいオブジェクトの SD の決まり方](../images/02-schema-19.png)

**図2-18**　新しいオブジェクトの SD の決まり方

[図2-18](#figure-02-schema-19)のとおり、作成時に SD が明示されていれば、その SD と親から継承する ACE を合成して新しいオブジェクトの SD を作ります。作成時の指定がなければクラス定義の既定の SD を使い、それもなければ作成者のトークンにある既定 DACL が参照されます。いずれも存在しない場合は NULL DACL になりますが、現行の MS-ADTS は AD DS での NULL DACL を禁止しています。空の DACL はどのアクセスも許可しないのに対し、NULL DACL はすべてのアクセスを許可するという正反対の意味を持つので、取り違えると、絞ったつもりの権限が全開放になります。

作成者が Administrators などの管理グループに属している場合、トークンの既定の所有者は個人ではなく管理グループになるので、作成したオブジェクトの所有者も管理グループになることが多いです[[21]](#ch02-ref-21)。そのため、GUI で同じ操作をした2人でも、所有者が常に個人の SID になるとは限りません。所有者の違いは、オブジェクトの作成数の上限（クォータ）や、既存のコンピューターアカウントを再利用するときの保護の判定に影響します（再利用の保護は[第1章 3.4節](01-domains-forests.md#ch01-logon-and-join-d761cb9)）。また、所有者が違えば SD も別の値になるので、データベースが同じ SD を1つにまとめて保存する仕組み（[第3章 3.1.6節](03-data-store.md#ch03-tables-and-pages-8328ee1)）で共有される SD の数も変わります。SD の primary グループも作成者のトークンから設定されますが、AD DS では使われず[[21]](#ch02-ref-21)、グループメンバーシップや Windows の認可とは関係しません。

スキーマの既定 SD は作成時に使われるだけなので、変更しても、既存のオブジェクトの SD が一括で置き換わるわけではありません。変更後の効果も、オブジェクトの作られ方によって違います。SD を指定せずに作るオブジェクトには新しい既定値が使われますが、SD を明示して作るアプリケーションには既定値が使われません[[21]](#ch02-ref-21)。親から継承される ACE は既定値とは別に加わり、特権グループのメンバーのような保護されたオブジェクトの SD は、[AdminSDHolder](../GLOSSARY.md#term-adminsdholder) と SDProp による別の処理で上書きされます（[第38章 2.8節](38-security-descriptors-acls.md#ch38-adminsdholder)）。そのため、変更の効果は、それぞれの経路で実際にできた SD を確認して確かめます。

既定の SD には、`DA`（Domain Admins）のように、ドメインを基準にした SID の略記が含まれることがあります。ドメイン NC ではそのドメインを基準に解釈されますが、複数のドメインにまたがるアプリケーション NC では、どのドメインの Domain Admins なのかが決まりません。そのため、アプリケーション NC の crossRef オブジェクトの `msDS-SDReferenceDomain` で、基準にするドメインを指定します[[17]](#ch02-ref-17)。ただし、これで解決できるのは既定の SD の略記だけです。ACL にドメインローカルグループを入れると、どのドメインのグループかをこの属性では解釈できないので、アプリケーション NC のオブジェクトの ACL にはローカルグループを入れないでください[[17]](#ch02-ref-17)。

さらに詳しく：[3.4 設定値・既定値・上限の一覧](#ch02-settings-limits)、[第38章 2.6節](38-security-descriptors-acls.md#ch38-initial-acl)

<a id="ch02-schema-extension" name="ch02-schema-extension"></a>

### 2.7 スキーマ拡張の設計

スキーマの更新はフォレスト全体に及び、追加した定義は削除できません（[3.2節](#ch02-change-constraints)）。拡張の成否は実行前の設計でほぼ決まるため、拡張の要否、識別子の管理、スキーマで保証できる検証の範囲、ほかのディレクトリとのデータ交換時の違いを事前に定めておく必要があります。

<a id="ch02-schema-extension-f42d1d2" name="ch02-schema-extension-f42d1d2"></a>

#### 2.7.1 拡張する前に決めること

最初に、本当に AD スキーマを拡張する必要があるかを検討します。属性の意味が業務アプリケーションに閉じていて頻繁に変わる場合、外部データベースにオブジェクト GUID などと対応づけて保存する方が、フォレスト全体のスキーマを変えずに済むことがあります。[Active Directory Lightweight Directory Services](../GLOSSARY.md#term-ad-lds)（AD LDS）を採用する場合も、そのインスタンスの独立性、認証、同期を別途設計します（[第21章 2.1節](21-ad-lds.md#ch21-lds-role)）。

拡張が必要なら、次の事項を同じ変更計画に含めます。どれも導入した後には変更しにくい（[3.2.1節](#ch02-change-constraints-113646e)）ので、最初の計画で決めておきます。

- LDAP 名、OID、GUID、Link ID の衝突防止と管理責任。
- 構文、多値か単一値か、値域、最大想定データ量、変更頻度。
- 既存クラスへ属性を追加するか、補助クラス・派生クラス・独立構造クラスにするか。
- 属性の読み書き主体、property set、機密性、RODC、GC PAS。
- インデックス、ANR、検索パターン、複製負荷、バックアップ負荷。
- バージョン更新、失敗後の再実行、部分適用、無効化、アプリケーション削除後の扱い。
- 全サイトでの複製・キャッシュ・実体操作・監査の検証。

検証環境には、スキーマだけでなく、複数の DC、GC と非 GC、RODC の有無、異なるサイト、既存製品の拡張を再現します。GC への複製（PAS）、RODC のフィルター、サイト間の複製の遅れ、既存の拡張との衝突は、DC が1台の空のフォレストでは現れないからです。そのため、単一 DC の空フォレストで「Add に成功した」というだけでは、現行のフォレストに導入してよい根拠になりません。

<a id="ch02-schema-extension-de6f500" name="ch02-schema-extension-de6f500"></a>

#### 2.7.2 識別子の割り当てと定義一覧の管理

新しい属性を追加するときは、LDAP 名、OID、schemaIDGUID の3つを別々に確かめます。LDAP 名はクライアントが指定する名前、OID は正式な定義の識別子、GUID は認可などで対象を指す識別子であり、3つはそれぞれスキーマの中で一意でなければなりません[[4]](#ch02-ref-4)。そのため、CN の表示が違えば同じ OID を使ってよい、あるいは GUID が違えば同じ LDAP 名を使ってよい、ということにはならず、どれか1つでも既存の定義と重なれば追加は失敗します。

たとえば、製品 A が `example-EmployeeCode` を定義しているフォレストで、製品 B が同じ意味の属性だと考えて、同じ名前で構文の違う属性を作ろうとすると、LDAP 名が重なるので追加は失敗します。2つの製品の定義は、同じ意味のつもりでも互換ではありません。反対に、A と B が別の LDAP 名を使っていても、同じ OID を割り当てていれば衝突するので、名前だけを比べると見逃します。そのため、フォレストの統合や新しい製品の導入の前には、3つの識別子と、構文・値域・単一値か多値かを、同時に照合します。

同じ製品の拡張を複数のフォレストに入れるなら、OID、LDAP 名、schemaIDGUID、Link ID の割り当て、クラスの上位クラスと補助クラスへの依存、属性の構文・値域・単一値か多値か、searchFlags、PAS、権限の定義を、1つの一覧として管理します。フォレストごとに割り当てが違うと、ACL や同期の設定を別のフォレストへ持ち込めなくなるからです。また、スキーマのバージョンが同じ 91 であっても、それは Microsoft の更新がどこまで適用されたかを示すだけなので（[3.3.1節](#ch02-versions-2e97ce8)）、製品の拡張のバージョンが同じであることの証明にはなりません。

既存の ACL も照合の対象になります。ACE は属性や property set を GUID で指すので、拡張パッケージが同じ名前の属性に環境ごとに別の schemaIDGUID を割り当てていれば、ある環境の ACL をコピーしても、別の環境では同じ属性を指しません。property set の GUID と schemaIDGUID も、指す範囲が違います（[2.6.1節](#ch02-access-control-f011b84)）。GUID の一覧を作るときは、定義の GUID、property set の GUID、実体の objectGUID を1つの列に混ぜず、種類ごとに分けます。混ぜてしまうと、ACL を移すときに、どの GUID をどれに対応させればよいかが分からなくなります。

<a id="ch02-schema-extension-57b3a39" name="ch02-schema-extension-57b3a39"></a>

#### 2.7.3 スキーマで表せる制約と業務の規則

ディレクトリのデータの整合は、いくつかの層が分担して守っています。スキーマは、未知のクラスや属性、構文・値域に反する値、許されない配置、定義どうしの依存の破壊を防ぎます。ESE が支えるのは、トランザクションと1台の DC 内での保存の整合です。複製は、変更の情報と競合の解決によって、レプリカどうしを追随させます。しかし、社員番号が実在の本人に対応していること、業務上の状態の移り変わりが正当であること、アプリケーションが同じ社員を二重に登録していないことまでは、スキーマだけでは保証できません。

どの層がどの整合性を守るのかを[図2-19](#figure-02-schema-22)に示します。

<a id="figure-02-schema-22" name="figure-02-schema-22"></a>

![図2-19 データの整合を守る層](../images/02-schema-22.png)

**図2-19**　データの整合を守る層

[図2-19](#figure-02-schema-22)のとおり、スキーマはオブジェクトの構造や属性の構文・制約を検証し、ESE はトランザクションやデータベースの物理的な一貫性を保ち、複製は DC 間の収束を処理します。一方、社員番号の対応関係、業務上の状態遷移、二重登録の防止といった業務ルールはスキーマの外にある問題であり、スキーマ定義だけでは保証できません。

たとえば、Enumeration の属性に値 1 と 2 を許しても、「状態 1 から 2 へ移すときは承認者が必要」という業務の条件は、スキーマの値域では表せません。文字列に長さの制約を付けても、組織が許可したメールドメインだけを使うという条件は、業務の側で検証することになります。また、権限を持つ主体が正しい内容で更新したかどうかを確かめるには、監査と変更の履歴も必要です。

Directory String として許される文字でも、社員コードとして会社が許す形式、[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）としてログオンに使える値、メールの配送先として有効な値であるとは限りません。属性の構文と値域が正しくても、業務規則が守られていることの証明にはなりません。分類や所属を独自の Enumeration で保存する場合も、スキーマに保存されるのは数値だけなので、各数値の意味、許される移り変わり、変更できる主体、未知の値を読んだアプリケーションの動作を、スキーマの外で決めておきます。決めておかなければ、アプリケーションごとに同じ数値の解釈が分かれます。

そのため、拡張を設計・運用するときは、型、保存、検索、認可、複製、業務のそれぞれの層が何を保証するかを、層ごとに分けて整理します。分けておけば、拡張が受理されたことと、フォレストのすべての DC とアプリケーションで安全に使えるようになったことの違いを説明できます。

<a id="ch02-schema-extension-743c3a3" name="ch02-schema-extension-743c3a3"></a>

#### 2.7.4 ほかのディレクトリとの相互運用

`inetOrgPerson` は、ほかの LDAP ディレクトリとデータを交換するときによく使われるクラスです。AD DS の inetOrgPerson はユーザーから派生しており、ユーザーに近い[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)として扱えます。ただし、クラスの名前が RFC と同じだからといって、Microsoft 以外のディレクトリと、属性の単一値・多値、OID、既定の分類、パスワードの設定方式と動作、権限、グループ、属性の比較、ログオン名、一意性まで、すべて一致するとは限りません。[[1]](#ch02-ref-1)

こうした違いを、ベーススキーマにすでにある属性の定義を変えて埋めようとしてはいけません。ほかのディレクトリとの互換のためだけに、単一値か多値かといった性質を変えると、既存の AD のアプリケーション、UI、検索、値の更新が前提にしている動作を壊します（構文は、そもそも作成後に変更できません。[3.2.1節](#ch02-change-constraints-113646e)）。移行では、属性の対応表を作り、入力値を変換する層、AD の定義、外部の業務上の意味を分けます。そうすれば、ほかのディレクトリとの違いを、AD の定義を変えずに、変換の層で吸収できます。交換する要素ごとに確かめる違いは次の表のとおりです。

| 交換する要素 | 確認する差 |
|---|---|
| 人の氏名・表示名 | 文字コード、正規化、大小文字、長さ、空値 |
| 電話・メールの一覧 | 単一／多値、属性の意味、値の順序を仮定しない |
| DN 参照 | 別名前空間の DN、リンク化、対象オブジェクトの存在 |
| 業務 ID | OID・構文・一意性と業務識別の一致 |
| パスワード | エクスポート可否、設定方式、通信保護、アカウント状態 |
| グループ | スコープ、セキュリティ／配布、ネスト、リンク値 |
| ACL | SID、schemaGUID、property set、移行先の認可モデル |
| システム生成属性 | 通常のインポートで指定できる値と自動生成される値 |

データをインポートするときは、LDAP 名と OID、構文、値域、多値か、文字コード、DN のエスケープ、バイナリー値の表現が、取り込み先の定義と合っているかを確かめます。合っていなければ、値が拒否されるか、意味の違う値として保存されます。CSV は1行に1つのオブジェクトを並べ、列と属性を単純に対応させる形式なので、ネストしたリンク、別の NC への参照、システムが生成する属性、セキュリティ記述子、パスワードを正しく移せないことがあります。LDAP Data Interchange Format（LDIF）は変更の種類まで記述できますが、参照先のオブジェクトを先に作る順に入力し、書き込む権限を持つアカウントで実行する必要があります。

LDIF を読み書きする処理は、base64 での符号化、行の折り返し、DN のエスケープ、変更の種類、値の集合を正しく解釈しなければなりません。CSV や JSON へ変換するときも、複数の値を単純な区切り文字でつなぐと、値の中に区切り文字が含まれる場合に値が分かれてしまい、順序や重複の扱いも変わります。base64 や区切り文字は値を運ぶための表現にすぎず、属性の構文や多値の性質とは別なので、変換の前後で値の集合が変わっていないかを確かめます。

エクスポートした定義を別のフォレストへ取り込むと、取り込み先のベーススキーマが違っていたり、既存の製品がすでに同じ OID・GUID・Link ID を使っていたりして、追加が失敗したり、別の定義と衝突したりすることがあります。そのため、取り込む前に、ベーススキーマの差と、参照する OID・GUID・Link ID を照合します。また、値の同期は両側に同じ定義があることを前提にした作業であり、値を同期しても定義は移りません。AD DS と AD LDS（[第21章](21-ad-lds.md#ch21-overview)）は近いディレクトリ技術ですが、フォレスト・ドメイン・アカウント認証の前提が違うので、一方をそのまま他方に置き換えることはできません。

さらに詳しく：[3.3 Windows Server のスキーマ更新とバージョン](#ch02-versions)

<a id="ch02-observations" name="ch02-observations"></a>

### 2.8 状態の確認に使う値とコマンド

画面やログに表示されたスキーマの値は、定義そのもの・検索や複製の設定・版数のどれを示すかによって確認先が変わります。本章で取り上げる主な値と、その確認方法を次の表にまとめます。

| 値・状態 | 意味 | 確認方法・表示 | 説明と実例 |
| --- | --- | --- | --- |
| クラス定義と実体の対応 | `governsID`・`subClassOf`・`defaultObjectCategory` と実体の `objectClass` | `Get-ADObject`（スキーマ NC）、`Get-ADUser`、`[ADSI]` | [2.1.1](#ch02-schema-purpose-6c9d808)、[2.1.3](#ch02-screen-verify-02-01-a1-section) |
| 抽象スキーマと更新時刻 | 集約定義（`attributeTypes`・`objectClasses`）と `modifyTimeStamp` | `Get-ADRootDSE` の `subschemaSubentry`（`CN=Aggregate`） | [2.1.2](#ch02-schema-purpose-31a5b6c)、[2.1.4](#ch02-observe-aggregate-schema) |
| `attributeSyntax` と `oMSyntax` | 属性値の構文を表す組とリンク対応（`linkID`） | Active Directory Service Interfaces（ADSI）Edit や `Get-ADObject` による属性定義の表示 | [2.2](#ch02-attribute-definitions)、[4.3](#ch02-observe-attribute-definitions) |
| `searchFlags` と `isMemberOfPartialAttributeSet` | 属性のインデックス・ANR・機密の設定と GC の PAS への所属 | 属性スキーマのプロパティ（`Get-ADObject`） | [2.3](#ch02-index-and-replication)、[4.4](#ch02-observe-index-and-replication) |
| 実効的な必須・任意属性 | 継承元と補助クラスを合成した必須・任意属性の一覧 | `[ADSI]'LDAP://dc01/schema/user'` の `MandatoryProperties` | [2.4.4](#ch02-class-definitions-91fd70b)、[2.4.6](#ch02-observe-effective-schema) |
| `isDefunct` と変更制約 | 無効化された定義の状態と再利用・書き込みの可否 | `Get-ADObject`（`isDefunct`）、`schemaUpdateNow` | [3.2](#ch02-change-constraints)、[4.8](#ch02-observe-change-constraints) |
| `objectVersion` と `whenChanged` | フォレストのスキーマ版数と最終更新日時 | スキーマ NC の先頭オブジェクト（`CN=Schema`） | [3.3](#ch02-versions)、[3.3.3](#ch02-screen-verify-02-05-section)、[3.3.4](#ch02-observe-schema-version-whenchanged) |

<a id="ch02-details" name="ch02-details"></a>

## 3. 詳細：スキーマを支える更新・キャッシュ・制約とバージョン

<a id="ch02-update-and-cache" name="ch02-update-and-cache"></a>

### 3.1 スキーマの更新とキャッシュへの反映

前提：[2.1 スキーマの役割と全体像](#ch02-schema-purpose)

スキーマの更新は、スキーママスターだけが受け付け、複製で各 DC へ届き、各 DC のメモリー上のキャッシュに反映されて初めて、新しい定義として使えるようになります。

<a id="ch02-update-and-cache-0a6cf3d" name="ch02-update-and-cache-0a6cf3d"></a>

#### 3.1.1 スキーママスターと更新の順序

スキーマの更新が、管理者の要求から各 DC での反映と動作検証に至るまでの流れを[図2-20](#figure-02-schema-02)に示します。

<a id="figure-02-schema-02" name="figure-02-schema-02"></a>

![図2-20 スキーマ更新の配布とローカル反映](../images/02-schema-02.png)

**図2-20**　スキーマ更新の配布とローカル反映

[図2-20](#figure-02-schema-02)のとおり、スキーマの変更要求はまずスキーママスターが受理し、その定義が複製によってフォレスト全体へ広がります。複製を受け取った各 DC は自身のメモリー上のキャッシュとインデックスを更新し、対象サイトの DC で新しい定義を使った実際の操作が成功することを確認して反映完了となります。スキーママスターは、フォレストでスキーマの更新を受け付ける唯一の DC で、[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）の役割の1つです（[第14章 2.3節](14-operations-masters.md#ch14-forest-roles)）。スキーママスターが配布するのはスキーマの定義だけです。キャッシュとインデックスは各 DC が自分で更新するため、反映が終わる時点も DC ごとに異なります。

スキーマの更新は、概念的には、事前の検証、更新元（スキーママスター）の確認、定義の追加・変更、ローカルキャッシュへの反映、スキーマ NC の複製、受信側での反映、実体での利用の確認という順に進みます。定義どうしにも依存の順序があり、クラスが参照する属性は、そのクラスより先に作っておかなければなりません。具体的には、属性を追加し、クラスを追加し、属性をクラスに加え、最後にキャッシュの再読み込みを要求する順で進めます。属性をクラスに加える時点では、新しい属性の名前がまだキャッシュにないので、属性を OID で指定します[[32]](#ch02-ref-32)。上位クラス、補助クラス、リンクの組（forward リンクが先。[2.2.4節](#ch02-attribute-definitions-9b0072c)）も、同じように依存の順序を持ちます。リンクの組では、forward リンクを作った後、back リンクを作る前にもキャッシュの再読み込みが要ります[[49]](#ch02-ref-49)。

この定義追加の順序を[図2-21](#figure-02-schema-20)に示します。

<a id="figure-02-schema-20" name="figure-02-schema-20"></a>

![図2-21 定義を追加する順序](../images/02-schema-20.png)

**図2-21**　定義を追加する順序

[図2-21](#figure-02-schema-20)が示すように、スキーマを拡張するときは、まず属性定義を追加し、次にクラス定義を追加したうえで、クラスへ属性を関連づけ、最後にスキーマキャッシュを再読み込みします。クラスへ新しい属性を関連づける段階では、その属性名がまだキャッシュに載っていないため OID で指定します。参照される側の定義を先に作っておくのが基本原則です。

フォレストに 2つある操作マスターは、役割の転送に必要な権限が役割ごとに分かれます。[ドメイン名前付けマスター](../GLOSSARY.md#term-domain-naming-master)の転送には `Enterprise Admins` が必要です。一方、`Schema Admins` はフォレストルートドメインにだけあるグループで、既定のメンバーはそのドメインの組み込みの Administrator だけです（[第34章 3.1.1節](34-security-principals.md#ch34-default-users-e7d3e76)）。スキーマの変更が必要なときにだけ一時的にメンバーを入れる前提のグループです[[50]](#ch02-ref-50)。スキーマ NC（`CN=Schema,CN=Configuration,...`）上でスキーマを更新する権限と、スキーママスターの役割転送に必要な `Change-Schema-Master` 拡張権利を持つのは `Schema Admins`（と `SYSTEM`）で、`Enterprise Admins` だけに所属するアカウントでは、スキーママスターの転送が `Access is denied` で拒否されます[[9]](#ch02-ref-9)[[39]](#ch02-ref-39)[[44]](#ch02-ref-44)。Microsoft Learn の手順書には両グループを併記したものもありますが、ACL 上で必須となるのは `Schema Admins` です（第14章 2.3節）。

Windows Server 2025 の DC でスキーマ NC の頭（`CN=Schema,CN=Configuration,...`）の ACL を `Get-Acl` で読むと、所有者とプライマリグループはどちらも `Schema Admins` で、ACE はすべて明示のもの（継承していないもの）でした。

| 主体 | 許可されている権限 | 継承 |
| --- | --- | --- |
| `Authenticated Users` | 読み取り（`GenericRead`） | 子オブジェクトへ継承する |
| `SYSTEM` | フルコントロール（`GenericAll`） | 子オブジェクトへ継承する |
| `Schema Admins` | 子の作成、自己書き込み、プロパティの書き込み、拡張権利、読み取り、アクセス許可の変更（`WriteDacl`）、所有者の変更（`WriteOwner`）。削除の権限は含まない | 子オブジェクトへ継承する |
| `Schema Admins` | 拡張権利 `Change-Schema-Master` | このオブジェクトだけ |
| `Enterprise Domain Controllers`、`Administrators` | 複製の拡張権利（`DS-Replication-Get-Changes`、`DS-Replication-Get-Changes-All`、`DS-Replication-Get-Changes-In-Filtered-Set`、`DS-Replication-Synchronize`、`DS-Replication-Manage-Topology`） | このオブジェクトだけ |
| `Enterprise Read-only Domain Controllers` | 複製の拡張権利（`DS-Replication-Get-Changes`、`DS-Replication-Get-Changes-All`、`DS-Replication-Get-Changes-In-Filtered-Set`） | このオブジェクトだけ |

この ACL には `Enterprise Admins` と `Domain Admins` の ACE がなく、スキーマ NC の `CN=Schema,…` オブジェクトに子を作成できるのは `Schema Admins` と `SYSTEM` だけです。

Schema Admins の権限はフォレスト全体の定義を変えられる強い権限なので、使う場合も必要な期間だけメンバーにし、適切な管理端末から、操作主体の認証と監査のもとで使います。また、役割を持つ DC がオンラインでも、起動後に必要な NC の初期同期に成功するまでは、役割を有効にしていない場合があります[[9]](#ch02-ref-9)。その間はスキーマの更新を受け付けられないので、更新の前にスキーママスターの状態を確かめてください。

スキーママスターが1台なので更新は1か所で受け付けられますが、それは複数の製品の変更が互いに矛盾しないことを保証しません。たとえば、2つの製品が同じ LDAP 名や OID を使えば、後から入れたほうの追加は失敗します[[4]](#ch02-ref-4)。同じ既存クラスへの変更や、PAS・searchFlags の値全体の置き換えが重なれば、先に入れた製品の設定が消えることもあります。そのため、どの製品がどの順に何を変えるかを一覧で管理し、実行の前後で定義を読み比べて差分を記録します。差分が残っていれば、問題が起きたときにどの変更が原因かをたどれます。

<a id="ch02-update-and-cache-6c3017f" name="ch02-update-and-cache-6c3017f"></a>

#### 3.1.2 キャッシュの更新と反映の途中の状態

DSA は、要求を処理するたびにディスク上の定義を読むのではなく、メモリー上のスキーマキャッシュを使います（[2.1.2節](#ch02-schema-purpose-31a5b6c)）。そのため、スキーマ NC に書き込まれた変更は、キャッシュが更新されるまで、その DC の動作に反映されません。スキーマキャッシュの更新には、変更から一定時間たった後の自動の更新、複製で変更を受け取った後の更新、`schemaUpdateNow` による明示的な更新があります[[1]](#ch02-ref-1)。自動の更新は、最後の変更から 5分後に行われます。その 5分の間に別の変更があれば、待ち時間がやり直されます[[33]](#ch02-ref-33)。ただし、この時間はシステムの負荷によって変わる目安なので[[32]](#ch02-ref-32)、「何分待てば必ず反映される」とはいえません。

rootDSE の `schemaUpdateNow` は、DC のスキーマキャッシュをすぐに更新させる操作属性です。rootDSE にこの属性を値 1 で書き込むとキャッシュの更新が始まり、完了するまで要求が保留されます。エラーなく戻ればキャッシュは更新済みで、エラーが返れば更新は失敗しています[[33]](#ch02-ref-33)。操作属性のため、通常の属性のように保存・複製されるのではなく、受け取った DC がすでにディスク上に持つ定義をメモリーへ読み込み直す処理だけを行います[[1]](#ch02-ref-1)。別の DC へ未到着の定義を届けるにはスキーマ NC の複製が必要であり、キャッシュ更新だけで他 DC の定義を補うことはできません。更新が終わるまで戻らない同期操作のため、定義を1つ追加するたびに繰り返すと待ち時間と DC の負荷が積み重なります。一連の追加の区切りで要求し、その結果を確かめます。

ディスク上の定義がスキーマキャッシュへ読み込まれる3つの契機を[図2-22](#figure-02-schema-21)に示します。

<a id="figure-02-schema-21" name="figure-02-schema-21"></a>

![図2-22 スキーマキャッシュが更新される契機](../images/02-schema-21.png)

**図2-22**　スキーマキャッシュが更新される契機

[図2-22](#figure-02-schema-21)のとおり、スキーマキャッシュは3つの契機のいずれかが起きたときに、ディスク上のスキーマ NC から定義を読み込み直します。キャッシュが更新されるまでは新しい定義は検証に使われず、更新後に初めて Add や Modify の判定へ反映されます。なお、`schemaUpdateNow` が行うのは、その DC 自身のディスクにある定義を読み込み直すことだけであり、ほかの DC への複製の代わりにはなりません。

自動更新の 5分は目安なので、反映は結果で確かめます。調べるのは、対象の DC で正式な定義を取得できるか、スキーマの受信同期（複製の受信）が済んだか、キャッシュの更新要求がエラーなく戻ったか、新しい定義を使った実体の Add／Modify が成功するか、クライアント側の抽象スキーマのキャッシュが古くないか、です。これらは別々の段階なので、分けて確かめます。クライアントにもスキーマのキャッシュがあり、たとえば ADSI は抽象スキーマをクライアントのディスクに保存し、サーバーの `modifyTimeStamp` と比べて読み直すかどうかを決めます[[37]](#ch02-ref-37)。そのため、DC で新しい定義が読めても、別のアプリケーションが以前の定義をプロセス内やキャッシュに持っていることがあります。

複製で受け取る更新は、クライアントによる新規の書き込みと同じ検証経路を通るわけではありません。発生元の DC で受理された更新は、ほかの DC へ複製で順に届きます。したがって、「すべての DC が新しいスキーマを完全にキャッシュするまで、どこにもインスタンスを作れない」という単純な全体ロックがあるわけではありません。ただし、反映の途中では、新しい定義をまだ使えない DC が残っているので、同じ Add が接続先によって成功したり失敗したりします。そのため製品の導入では、定義、関連する権限、必要な PAS の同期、実体の操作を別々に試験し、全サイトへの伝播とアプリケーションの互換性を確かめてから、実体を大量に投入します。

キャッシュの更新周期の内部値、インデックスを作る処理の詳細な並行度、特定のビルドの内部列番号はバージョンや更新によって変わり得ます。こうした内部の定数を前提にした手順は作らず、採用する属性の最新のリファレンスと実際のフォレストの定義を比べて判断します。

実機で確かめる：[4.7 スキーマ拡張のキャッシュ反映と複製前後の DC 間差を確認する](#ch02-observe-schema-cache-repl)

<a id="ch02-update-and-cache-17f4f5e" name="ch02-update-and-cache-17f4f5e"></a>

#### 3.1.3 複数の定義を段階に分けて適用する

複数の定義を追加する製品では、属性、リンクの組、上位・補助クラス、実体のクラス、関連する権限、PAS・インデックスの変更を、依存の順に何段階かに分けて適用します。LDAP の1つの要求で追加・変更できるのは1つのオブジェクトだけなので、すべての定義を1つの要求にまとめて、全体を一度に成功か失敗かにすることはできません。途中で失敗すれば一部の定義だけが残ります。そのため、再実行するときは、どの定義がすでにあるかを読み比べてから続きを適用します。

たとえば、ある製品が属性 A、属性 B、クラス C を順に導入する途中で、A だけが作成された後に、B の OID の競合で止まったとします。そのまま再実行すると、今度は A の作成が重複として失敗する可能性があります。このように、導入の結果は成功か失敗かの2つでは表せないので、定義ごとの作成・変更の状態と、製品全体の導入の状態を、分けて記録する必要があります。

インストーラーは途中で失敗することがあるので、再実行のときに、すでにある定義が期待したとおりのものか、名前だけ同じ別の定義かを見分けられるようにしておきます。既存なら無条件に成功とみなす方式では、名前が同じで OID や構文が違う定義を見逃します。毎回 Add して重複エラーで止まる方式では、一部だけ作られた状態から先へ進めません。そのため、追加の前に既存の定義を読んで OID や構文を比べ、依存の順に、何度実行しても同じ結果になるように作り、最後に結果を読んで確かめます。

2つの製品が同時に同じ既存クラスを変更する場合、スキーママスターが1台であっても、各製品の一連の操作が1つの外部トランザクションとしてまとめて順序づけられるわけではありません。AD がまとめて処理するのは個々の LDAP 要求の単位までなので、2つの製品の要求は互いに入り混じって適用され得ます。製品の再実行、エラーからの回復、依存順の管理は、製品の作り手が製品の側で用意する必要があります。管理者は、拡張を1つずつ順に導入し、導入後に、必要な変更がすべて正しくそろったかを定義ごとに読んで確かめてください。

<a id="ch02-change-constraints" name="ch02-change-constraints"></a>

### 3.2 変更の制約と無効化

前提：[2.2 属性の定義](#ch02-attribute-definitions)、[2.3 属性の検索と複製を決める設定](#ch02-index-and-replication)、[2.4 クラスの定義](#ch02-class-definitions)

スキーマの設計を慎重に進める必要があるのは、導入した後に変更できる項目が限られ、追加した定義を削除できないためです。不要になった定義には削除の代わりに無効化（defunct）が使われますが、既存オブジェクトへの影響や誤った変更への対処には制約が伴います。

<a id="ch02-change-constraints-113646e" name="ch02-change-constraints-113646e"></a>

#### 3.2.1 変更できる項目と変更できない項目

スキーマの追加は、原則として削除で取り消せません。既存の定義の変更には、定義の種類、ベーススキーマか拡張か、個々の属性による制限があります。たとえば、どのスキーマオブジェクトでも、既存のクラスに必須属性（`mustContain`）を後から加えることも外すこともできず、補助クラスを加えて間接的に必須属性を増やすこともできません[[8]](#ch02-ref-8)。属性の構文も、作成した後には変更できません[[24]](#ch02-ref-24)。こうした項目の追加・削除や、構文・識別子の取り替えを、一般的な修正手段として計画してはいけません。[[2]](#ch02-ref-2)[[8]](#ch02-ref-8)

ベースクラスの system 側の必須・任意属性や配置規則は、通常の拡張管理者が自由に変更するものではありません。`mayContain` と `possSuperiors` は既存のクラスでも値を追加・削除でき、`auxiliaryClass` は値を追加できても削除はできません。一方、`systemMustContain`、`systemMayContain`、`systemPossSuperiors`、`systemAuxiliaryClass` はクラスを作成した後には変更できません[[7]](#ch02-ref-7)（Microsoft の OS 更新が system 側を変更する例は[3.3.1節](#ch02-versions-2e97ce8)で扱います）。system と非 system の対になった項目は、実効的には合成されますが、管理上の扱いは同じではありません。

ベーススキーマ（Category 1）の定義には、次の表の制限が加わります[[8]](#ch02-ref-8)。

| 対象 | 変更できない項目 |
|---|---|
| Category 1 の属性 | `rangeLower`／`rangeUpper`（値域）、`attributeSecurityGUID`（所属する property set） |
| Category 1 のクラス | `defaultObjectCategory` |
| Category 1 のクラスのインスタンス | `objectCategory` |
| Category 1 のクラスと属性 | `lDAPDisplayName`、改名、無効化 |

表に載っていない項目は、システム上は変更できても、Microsoft の更新が前提とする定義と食い違うおそれがあるので、独自には修正しないでください。

実機で確かめる：[4.8.2 変更できないスキーマ項目と defunct 前後の制約を確認する](#ch02-observe-schema-defunct-rules)

<a id="ch02-change-constraints-1fcd227" name="ch02-change-constraints-1fcd227"></a>

#### 3.2.2 定義を削除できない理由と無効化

スキーマに追加した定義を削除できないのは、その定義を使ったデータが、いまは見えない場所に残っている可能性を否定できないからです。分散したディレクトリには、複製の遅れ、停止している DC、バックアップ、削除されたオブジェクト、無効化した後も残るオブジェクトがあります。今日、すべての検索で該当するオブジェクトが 0件でも、将来、古いバックアップから、その定義を使ったデータが復元される可能性は残ります。定義を本当に削除してしまうと、複製で受け取ったオブジェクトや復元したオブジェクトを解釈できなくなります。このため、スキーマへの追加は永久的なものとされ、利用を止めるには、削除の代わりに無効化（defunct）という別の状態を使います。[[18]](#ch02-ref-18)

無効化は、定義の `isDefunct` を `TRUE` にする操作です。定義は物理的に削除されずに残り、新しいオブジェクトの作成や変更では使えなくなります。全ユーザーから属性の値を消す命令ではありません。既存のオブジェクト自体の削除や `(objectClass=*)` による参照は引き続き行えます。一方、フォレスト機能レベルが Windows Server 2003 以降の現行環境では、無効化した属性の値は読み取れず、その属性を指定する LDAP Modify も属性全体の削除を含めてすべて `noSuchAttribute`（`ERROR_INVALID_PARAMETER`）で拒否されます（属性全体の削除が許されていたのは Windows 2000 機能レベルのみです）[[18]](#ch02-ref-18)[[41]](#ch02-ref-41)[[42]](#ch02-ref-42)。無効化した後に値を自動で清掃する仕組みはないので、アプリケーションの撤去とデータの清掃は、無効化の前に計画して実施します。

無効化できる定義には制限があります。無効になっていないクラスに属している属性は無効化できず、ベーススキーマ（Category 1）のクラスと属性は、拡張（Category 2）の定義と違って、そもそも無効化できません[[18]](#ch02-ref-18)。Category 1 と Category 2 は `systemFlags` による分類であり（[2.4.2節](#ch02-class-definitions-164f4ed)）、`objectClassCategory` の structural／abstract／auxiliary とは別のものなので、混同してはいけません。無効化の前には、参照するクラス、既存のインスタンス、アプリケーション、インデックス・PAS との関係を調べます（依存の調べ方は[3.2.3節](#ch02-change-constraints-b180999)）。また、一般の拡張者に課される制約とは別に、Microsoft の OS 更新は特殊な更新経路を使うので、その変更内容を、一般の拡張者に許される操作の根拠にしてはいけません。

無効にした定義の状態と、無効化後に許される操作・拒否される操作を[図2-23](#figure-02-schema-23)に示します。

<a id="figure-02-schema-23" name="figure-02-schema-23"></a>

![図2-23 無効化（defunct）した定義の状態と操作](../images/02-schema-23.png)

**図2-23**　無効化（defunct）した定義の状態と操作

[図2-23](#figure-02-schema-23)から分かるとおり、定義は `isDefunct` を TRUE に設定すると無効化され、FALSE に戻せば再び有効にできますが、無効化した定義そのものを削除することは Schema Admins でも拒否されます。無効化された定義を使うオブジェクトに対しては、新規作成や変更、現行の機能レベルでの無効属性の読み取り・値削除は拒否される一方、`(objectClass=*)` による既存オブジェクトの参照やオブジェクト自体の削除は行えます。削除が拒否される様子は[4.8.1節](#ch02-screen-verify-02-08-section)の[画面2-23](#ch02-screen-verify-02-08)で、キャッシュ更新後の挙動は[4.8.2節](#ch02-observe-schema-defunct-rules)で確認します。

無効化した定義を使うオブジェクトに対して、主な操作がどう扱われるかを次の表にまとめます。[[18]](#ch02-ref-18)[[41]](#ch02-ref-41)[[42]](#ch02-ref-42)

| 操作対象 | 無効化後の基本的な扱い |
|---|---|
| 新規のクラス実体 | 有効な定義として使えず作成が拒否される |
| 既存クラス実体の変更 | 無効な定義を使うため変更は失敗する |
| 既存実体の検索 | 無効クラスのインスタンスは `(objectClass=*)` で参照できるが、無効属性の値は読み取れない（[4.8.2節](#ch02-observe-schema-defunct-rules)） |
| 既存実体の削除 | 無効化の影響を受けず、清掃のためにオブジェクトごと削除できる |
| 既存属性の一部値変更 | 値の設定・置換は拒否される |
| 既存属性の全体削除 | フォレスト機能レベル Windows Server 2003 以降では `noSuchAttribute`（`ERROR_INVALID_PARAMETER`）で拒否されるため、defunct にする前に通常の Modify で清掃する（[4.8.2節](#ch02-observe-schema-defunct-rules)） |
| 再有効化 | 識別子・依存先の衝突がないか再検証する |

無効化しても、既存のインスタンスにある値は残り[[18]](#ch02-ref-18)、その変更の履歴も消えないので、拡張する前のフォレストに完全に戻るわけではありません。再有効化できる場合でも、同じ識別子を以前と違う型で使い直すと、残っている値や外部のデータが以前の型のまま解釈され、食い違いが生じます。同じ理由で、誤った意味を与えてしまった属性を、名前を変えるだけで直そうとしてはいけません。OID、schemaIDGUID、既存の値は変わらないので、アプリケーションや ACL は以前の意味のまま、その属性を参照し続けます。

実機で確かめる：[4.8.1 defunct にした属性定義は削除できずに残る](#ch02-screen-verify-02-08-section)、[4.8.2 変更できないスキーマ項目と defunct 前後の制約を確認する](#ch02-observe-schema-defunct-rules)

<a id="ch02-change-constraints-b180999" name="ch02-change-constraints-b180999"></a>

#### 3.2.3 無効化と再有効化の前に調べる依存

クラスを無効にする前には、ほかの有効なクラスが、そのクラスを上位クラス（`subClassOf`）、補助クラス、配置できる親として参照していないかを調べます。参照が残っていれば、有効なクラスのインスタンスを作るときに、無効な定義が必要になってしまいます。属性も同じで、有効なクラスの必須・任意属性や命名属性（`rDNAttID`）として使われていれば、そのクラスのインスタンスを作れなくなるおそれがあります。有効なクラスに属する属性を無効化できないのは、このためです[[18]](#ch02-ref-18)。したがって、「いまこの属性の値を持つユーザーはいない」という検索の結果だけでは、依存がないことの証明になりません。依存はインスタンスの値ではなく、ほかのクラスの定義の中にあるからです。

再有効化（`isDefunct` を `FALSE` に戻すこと）は、以前の定義を無条件に有効に戻す操作ではありません。無効にしている間に依存先の定義が無効になっていたり、同じ LDAP 名・OID・GUID を別の有効な定義が使っていたりすれば、戻すと矛盾が生じるので、それらを確かめてから戻します。Windows Server 2003 以降には、無効にした定義の `lDAPDisplayName`、`schemaIDGUID`、`mapiID` を、置き換える新しい定義ですぐに再利用できる仕組みがあります[[1]](#ch02-ref-1)[[18]](#ch02-ref-18)。これは無効にした定義を置き換えるための仕組みであり、本番のフォレストで型の変更や削除・再作成を自由にできるという意味ではありません。

置き換えでは、古い定義を無効にした後、その RDN（`cn`）を別の名前に変えて新しい定義と取り違えないようにし、キャッシュを更新してから新しい定義を追加します[[18]](#ch02-ref-18)。`cn` はスキーマコンテナー内で一意でなければならないので[[7]](#ch02-ref-7)、新しい定義に同じ `cn` を使う場合も、古い定義の RDN を変えて DN を空けておく必要があります。Category 2 の定義なら `lDAPDisplayName` も作成後に変更できるので、誤って定義した属性やクラスを作り直すときは、古い定義の LDAP 名を変えて新しい定義に名前を譲れます。LDAP 名を変えるだけなら RDN の変更は要りません[[51]](#ch02-ref-51)。

無効にした定義と同じ OID で新しい定義を追加できるかは、あらかじめ確かめる必要があります。OID については、無効にした定義の分も含めて同じ OID は追加できないと説明する資料[[51]](#ch02-ref-51)と、Windows Server 2003 では無効にした定義の OID を新しい定義ですぐに再利用できると説明する資料[[18]](#ch02-ref-18)があり、記述が食い違っています。OID を再利用する置き換えを計画するときは、検証用のフォレストで新しい定義の追加が成功するかを確かめてから、本番のフォレストに適用します。置き換えの定義に新しい OID を割り当てる運用なら、この確認は要りません。

同じ識別子を使う別の定義がすでにあれば、以前の定義は戻せない可能性があります。また、定義を戻せたとしても、回復はそれで終わりません。アプリケーションが以前の定義で保存した値や、外部のデータが持つ意味は残っているので、定義オブジェクトを整理しただけでは、データと定義の対応は元に戻りません。こうした後始末を避けるために、定義の試行は検証用の別フォレストで行い、稼働中のフォレストには確定した変更だけを入れます。

フォレスト機能レベルが Windows Server 2003 以降の現行環境では、属性を無効にした後は属性全体の削除を含むすべての Modify が `ERROR_INVALID_PARAMETER` で拒否され、無効属性の値も読み取れなくなります（[3.2.2節](#ch02-change-constraints-1fcd227)の表、[4.8.2節](#ch02-observe-schema-defunct-rules)）[[41]](#ch02-ref-41)[[42]](#ch02-ref-42)。また、無効にした後もアプリケーションがその属性への Modify を送り続けると、その要求はすべて失敗します。そのため、まずアプリケーションを止め、次に定義が有効なうちに既存の値を通常の Modify で清掃し、クラスから属性を外したうえで最後に定義を無効にする、という依存の順に進めます。

<a id="ch02-change-constraints-11e757f" name="ch02-change-constraints-11e757f"></a>

#### 3.2.4 既存のクラスを変えたときに残る値

既存クラスの定義を変えると、変更前に作られたオブジェクトが新しい定義に合わなくなることがあります。たとえば任意属性をクラスから外しても、その属性の値を持つオブジェクトは残り、ディレクトリはそれを自動では直しません[[7]](#ch02-ref-7)[[18]](#ch02-ref-18)。さらに、外部の業務システムは、ディレクトリが守る範囲より強い前提を置いていることがあります。スキーマ上は任意の属性をアプリケーションが必須として扱っていれば、値のないオブジェクトを読んだときにアプリケーションが異常終了することもあります。そのため、定義を変える前に、既存のオブジェクトと、それを読むアプリケーションへの影響を見積もります。

スキーマの更新が成功しても、それは既存のオブジェクトの値がすべて清掃されたことを意味しません。クラスの `mayContain` から属性を外す前には、インスタンスに残っている値を調べて清掃してください[[7]](#ch02-ref-7)。

例示として、クラス C の属性 A を不要と判断したとします。まず A を使うアプリケーションを止めるか更新し、C の実体にある A の値、C の派生クラス、A を関連づけた補助クラス、A を使うほかのクラスを調べます。C の mayContain から A を外しても、ほかのクラスの mayContain・mustContain や命名属性として A が残っていれば、A はまだ有効なクラスに属しているので無効化できません[[18]](#ch02-ref-18)。A を外す前に調べる対象と確かめることを次にまとめます。

| 審査対象 | 検証 |
|---|---|
| 対象クラスの実体 | 属性値がまだ存在するか |
| 派生クラス | 上位変更がどこへ継承されるか |
| 補助クラス | 属性の許容が別経路で残るか |
| 他のクラス | 同じ attributeSchema を利用していないか |
| PAS/インデックス | 既存データと検索への影響 |
| アプリの入力 | 変更後も同じ Modify を送らないか |
| 復元メディア | 以前の定義・実体が戻る条件 |

古い値が残っているからといって、定義を物理的に削除してよい理由にはなりません。そもそも定義は削除できず、無効化しかできません（[3.2.2節](#ch02-change-constraints-1fcd227)）。無効化、クラスの変更、値の清掃、アプリケーションの撤去、[フォレストの回復](../GLOSSARY.md#term-forest-recovery)はそれぞれ別の処置で、止められる範囲と取り消しやすさが違います。撤去の計画では、どの時点でどの処置を行い、それによって何が使えなくなるかを明示しておきます。

<a id="ch02-change-constraints-ea27921" name="ch02-change-constraints-ea27921"></a>

#### 3.2.5 誤った変更への対処

スキーマの変更を元に戻す手段として、1台の DC のデータベースを古いバックアップから復元することを計画してはいけません。復元した後に、ほかの DC から新しいスキーマが複製で戻ってくる場合があり、反対に、古い定義を無理に持ち込めば、フォレストの整合を壊すからです。スキーマの変更はフォレスト全体に及び、取り消せないので、導入の前に隔離した環境で検証し、信頼できる回復の計画を用意しておきます。

スキーマの誤りへの対処には、クラス・属性の無効化、アプリケーションの停止、インスタンスの値の清掃、フォレストの回復があり、影響の範囲と取り消しやすさが大きく違います。無効化は新しい利用を止めるだけで値は残り、フォレストの回復はすべての DC を巻き戻す大きな作業です（[第27章 2.7節](27-recovery-recycle-bin.md#ch27-forest-recovery)）。そのため、誤りに気づいたら、まずアプリケーション側で誤った書き込みを止めて影響を封じ込め、何がディレクトリに保存され、どの DC まで複製されたかを記録します。そのうえで、影響に見合う対処を選びます。軽い失敗でいきなりフォレストの復元へ進むのも、取り消せない誤りをキャッシュの更新で直そうとするのも、影響と対処が釣り合いません。

属性の構文は作成した後には変更できないので[[24]](#ch02-ref-24)、構文を変えて既存の値の意味を直すことはできません。誤った設計がすでに導入されている場合は、別の属性への段階的な移行、古い入力の停止、既存の値の清掃、検索と権限の更新、無効化（defunct）の依存制約を合わせて検討します。スキーマへの追加は取り消せないので、開発中の試行は隔離した別のフォレストで行います。

<a id="ch02-versions" name="ch02-versions"></a>

### 3.3 Windows Server のスキーマ更新とバージョン

前提：[2.7 スキーマ拡張の設計](#ch02-schema-extension)

スキーマを最も大きく変えるのは、個々の製品ではなく Windows Server の新しいバージョンです。新しいバージョンの DC を既存のフォレストに加えるときには、Adprep が更新ファイル（LDF）を適用してスキーマを拡張し、スキーマ NC の `objectVersion` を引き上げます。

<a id="ch02-versions-2e97ce8" name="ch02-versions-2e97ce8"></a>

#### 3.3.1 Adprep と更新ファイル

初期構築やバージョンの更新では、Windows のセットアップと Adprep（フォレストとドメインを新しいバージョンに合わせて準備するツール。[第24章 2.4節](24-installation-promotion.md#ch24-permissions-and-adprep)）が提供するスキーマ定義と更新ファイル（Sch89.ldf などの LDF ファイル）が使われます。これらのファイルは新しいスキーマを生み出すための入力であり、DC 上で現在有効なスキーマはディレクトリ内の定義です。したがって、OS のフォルダーに新しい LDF があるだけで、フォレストが更新済みだと判定してはいけません。

フォレストのスキーマがどのバージョンまで更新されているかは、スキーマ NC のルートオブジェクトの `objectVersion` に記録されます。Windows Server の各バージョンと `objectVersion` の対応は次の表のとおりです[[28]](#ch02-ref-28)。この番号は Microsoft の更新がどこまで適用されたかを示すだけで、製品が加えた拡張の有無は表しません（[4.9.2節](#ch02-diagnosis-7f53c32)）。

| Windows Server の版 | スキーマの `objectVersion` |
|---|---:|
| Windows Server 2003 | 30 |
| Windows Server 2003 R2 | 31 |
| Windows Server 2008 | 44 |
| Windows Server 2008 R2 | 47 |
| Windows Server 2012 | 56 |
| Windows Server 2012 R2 | 69 |
| Windows Server 2016 | 87 |
| Windows Server 2019／Windows Server 2022 | 88 |
| Windows Server 2025 | 91 |

Microsoft の LDF には、`ntdsSchemaAdd` や `ntdsSchemaModify` のような Microsoft の更新処理のための記述や、system 側の属性の更新、クラスの特別な変更、構成 NC の extended rights の更新が含まれます。これらは Adprep が OS の更新として適用する操作であり、[3.2.1節](#ch02-change-constraints-113646e)で確認したとおり、通常のスキーマ拡張では system 側の値を変更できません。そのため、LDF をアプリケーション拡張のひな形としてそのままコピーすると、通常の拡張には許されない変更まで含めてしまい、適用に失敗したり、意図しない変更を加えたりするおそれがあります。[[8]](#ch02-ref-8)[[10]](#ch02-ref-10)

スキーマの更新は、Adprep のフォレストの準備（forestprep）で行われます。これと、ドメインの準備（domainprep）、機能レベルの変更、任意機能の有効化は、それぞれ独立した操作であり、別の時点に行われることがあります（第24章 2.4節）。どこまで済んでいるかを後から判断できるように、操作ごとに完了を記録し、スキーマの内容（`objectVersion` など）でも確かめておきます。

<a id="ch02-versions-2b38f1b" name="ch02-versions-2b38f1b"></a>

#### 3.3.2 Windows Server 2025 の更新（Sch89〜Sch91）

Windows Server 2025 のスキーマ更新は **Sch89.ldf から Sch91.ldf** で、最終段階ではスキーマ NC の `objectVersion` が **91** に更新されます。これは「全 DC の OS が 2025」「フォレスト機能レベル（FFL）が 2025」「32k ページ機能が有効」という意味ではありません。[[10]](#ch02-ref-10)

Sch89 は委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）に関係するクラス、状態属性、サービスアカウントとのリンクなどを追加します（[第35章 2.5節](35-managed-service-accounts.md#ch35-dmsa-host-identity)）。Sch90 には `msDS-JetDBPageSize`、診断に関係する `msDS-JetGetRecordSize3`、Database 32k Pages の任意機能オブジェクトなどが含まれます。Sch91 には dMSA クラスなどに関係する extended rights の適用先の追加が含まれます。つまりスキーマ更新一覧は classSchema と attributeSchema だけでなく、構成 NC の権限定義や任意機能の登録も含みます。[[10]](#ch02-ref-10)

`objectVersion` の推移と、Windows Server 2025 に含まれる更新ファイルの関係を[図2-24](#figure-02-schema-24)に示します。

<a id="figure-02-schema-24" name="figure-02-schema-24"></a>

![図2-24 objectVersion と Windows Server 2025 の更新](../images/02-schema-24.png)

**図2-24**　objectVersion と Windows Server 2025 の更新

[図2-24](#figure-02-schema-24)にまとめたとおり、`objectVersion` は Windows Server 2016 で `87`、2019 と 2022 で `88`、2025 で `91` に上がります。2025 の更新ファイルのうち、`Sch89` は dMSA に関係する定義、`Sch90` は 32k ページに関係する定義、`Sch91` は extended rights の適用先の追加を含みます。ただし、`objectVersion` が表すのは Microsoft の標準スキーマ更新がどこまで適用されたかであり、他製品によるスキーマ拡張の有無までは示しません。

Sch89 の dMSA に関係する定義には、既存のサービスアカウントと新しい dMSA を関連づけるための、状態の属性とリンクの属性が含まれます。`msDS-SupersededServiceAccountState`、`msDS-DelegatedMSAState`、`msDS-SupersededManagedAccountLink`、`msDS-ManagedAccountPrecededByLink` などがそれで、どれも個々のアカウントのオブジェクトに値を入れるための属性の定義です。定義があるだけで、すべてのサービスが移行済みになるわけではありません。3つの更新ファイルの代表的な定義と、定義があることからは言えないことを次の表に示します。[[10]](#ch02-ref-10)

| 更新 | 代表的な定義・情報 | 実装・操作との分離 |
|---|---|---|
| Sch89 | `msDS-DelegatedManagedServiceAccount` クラス | クラス定義があっても、OS が dMSA の機能を実装していることや移行ポリシーが決まっていることは言えない |
| Sch89 | superseded/preceded-by などのリンクペア | リンクペアの定義があっても、一般のアプリケーションがバックリンクを含む両方向に直接書き込めるとは言えない |
| Sch89 | 状態の Enumeration 属性 | 業務の文字列ではなく定義された状態値を使う |
| Sch90 | `msDS-JetDBPageSize` | 定義があっても、32k ページの能力の有無、任意機能が有効かどうか、バックアップの形式は言えない |
| Sch90 | `msDS-JetGetRecordSize3` | 診断属性。通常ユーザーが各列を書き換える機能ではない |
| Sch90 | Database32k Pages 任意機能オブジェクト | 定義の登録だけでは機能を有効化しない |
| Sch91 | Send-As/Receive-As などの `appliesTo` 追加 | 構成 NC の権限定義も更新される |
| Sch91 | スキーマルート `objectVersion=91` | Microsoft の更新の到達状態。独自拡張全部のチェックサムではない |

`msDS-JetDBPageSize` は、各 DC の NTDS Settings オブジェクトに入る値で、その DC のデータベースが 32k ページに対応するか（32768）、8k ページか（8192）を示します。値がなければ、その DC は Windows Server 2022 以前です[[26]](#ch02-ref-26)。2025 の OS の名前やスキーマバージョン 91 だけから、各 DC のデータベースが新しい 32k 対応の形式かを推測してはいけません。インプレース更新した DC の 8k のデータベースと、新規に昇格した DC の 32k 対応のデータベース（最初は 8k シミュレーションで動く）は異なります。32k ページの有効化（[第4章 2.3節](04-database-32k-pages.md#ch04-enablement-prerequisites)）には、さらに全 DC、[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）とフォレスト機能レベル、バックアップの互換性などの条件があります。[[11]](#ch02-ref-11)

2019 と 2022 の DC でも、フォレストに新しいスキーマが導入されている場合があります。スキーマはフォレストで1つなので、古い OS の DC も新しい定義を複製で受け取りますが、定義を知っていることと、その OS が新しい認証・サービスアカウント・ページ形式を実装していることは別です。たとえば dMSA を使うには、スキーマに定義があるだけでなく、検出できる Windows Server 2025 の DC が少なくとも1台必要になります（第35章 2.5節）。機能を利用する際は、スキーマ、OS、機能レベル、製品の更新、ポリシーのそれぞれが条件を満たしているかを確かめます。[[12]](#ch02-ref-12)

<a id="ch02-observe-versions" name="ch02-observe-versions"></a>
<a id="ch02-screen-verify-02-05-section" name="ch02-screen-verify-02-05-section"></a>

#### 3.3.3 Windows Server 2022 の DC における 2025 スキーマ定義の表示

2025 のスキーマ更新を適用したフォレストでは、Windows Server 2022 の DC にも `objectVersion` `91` と委任された管理サービスアカウント（dMSA）の定義が複製されますが、その DC の OS 自体は Windows Server 2022 のままです。

```powershell
$S = (Get-ADRootDSE).schemaNamingContext
Get-ADObject -Identity $S -Properties objectVersion | Format-List DistinguishedName, objectVersion
Get-ADObject -SearchBase $S -LDAPFilter '(lDAPDisplayName=msDS-DelegatedManagedServiceAccount)' -Properties whenCreated |
    Format-List Name, ObjectClass, whenCreated
Get-CimInstance -ClassName Win32_OperatingSystem | Format-List Caption, Version
```

<a id="ch02-screen-verify-02-05" name="ch02-screen-verify-02-05"></a>

![画面2-5 Windows Server 2022 の DC で 2025 のスキーマ定義を読む](../images/captures/VERIFY-02-05.png)

**画面2-5**　Windows Server 2022 の DC で 2025 のスキーマ定義を読む

[画面2-5](#ch02-screen-verify-02-05)では、`objectVersion` が `91` となっており、`lDAPDisplayName` が `msDS-DelegatedManagedServiceAccount` の定義を検索すると `classSchema` オブジェクトが見つかります。一方、下段の `Win32_OperatingSystem` では `Caption` が `Microsoft Windows Server 2022 Datacenter Evaluation`、`Version` が `10.0.20348` です。スキーマはフォレスト全体で共有されるため、Windows Server 2022 の DC も Windows Server 2025 のクラス定義を複製で受け取って持ちますが、それはこの DC の OS 自身が dMSA の機能を実装して処理できることを意味しません。中段の `whenCreated`（`2023/07/22 1:03:07`）は定義オブジェクトの作成時刻で、この DC に複製された日時ではありません[[27]](#ch02-ref-27)（スキーマ更新がいつ適用されたかは[3.3.4節](#ch02-observe-schema-version-whenchanged)のようにスキーマコンテナーの `whenChanged` や複製メタデータで確認します）。

<a id="ch02-observe-schema-version-whenchanged" name="ch02-observe-schema-version-whenchanged"></a>

#### 3.3.4 スキーマ NC の objectVersion と whenChanged の表示

ドメインに参加しているメンバーサーバーからスキーマ NC のルート（`CN=Schema`）を照会すると、フォレストの `objectVersion` とスキーマコンテナー自身の最終変更日時（`whenChanged`）を読み取れます。

```powershell
Import-Module ActiveDirectory
Get-ADObject (Get-ADRootDSE).schemaNamingContext -Properties objectVersion,whenChanged | Format-List Name,objectVersion,whenChanged
```

<a id="ch02-screen-verify-02-21" name="ch02-screen-verify-02-21"></a>

![画面2-6 スキーマ NC の objectVersion（91）と最終変更日時 whenChanged](../images/captures/VERIFY-02-21.png)

**画面2-6**　スキーマ NC の objectVersion（91）と最終変更日時 whenChanged

[画面2-6](#ch02-screen-verify-02-21)では、DC に直接サインインしなくても、メンバーサーバーから `Name : Schema`、`objectVersion : 91`（Windows Server 2025 のスキーマ版数）を確認できています。あわせて返る `whenChanged` は `CN=Schema` オブジェクト自身の属性（`objectVersion` など）が更新され複製された日時を示します。[3.3.3節](#ch02-screen-verify-02-05-section)の[画面2-5](#ch02-screen-verify-02-05)で確認した個別クラスの `whenCreated` とは異なり、このフォレストで最後に `objectVersion` などのスキーマルート属性が更新された時点を知る手がかりになります。個別定義の追加も含めた抽象スキーマ側の更新時刻は、[2.1.4節](#ch02-observe-aggregate-schema)の `CN=Aggregate` の `modifyTimeStamp` で確認できます。

<a id="ch02-settings-limits" name="ch02-settings-limits"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.2 属性の定義](#ch02-attribute-definitions)、[2.3 属性の検索と複製を決める設定](#ch02-index-and-replication)、[2.4 クラスの定義](#ch02-class-definitions)、[3.1 スキーマの更新とキャッシュへの反映](#ch02-update-and-cache)、[3.3 Windows Server のスキーマ更新とバージョン](#ch02-versions)

本章で扱ったスキーマ定義のフラグ、識別子の規則、キャッシュの更新目安、およびバージョンの対応値を次の表にまとめます。

| 項目 | 値 | 条件・適用範囲 | 説明 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| スキーマキャッシュの自動更新間隔 | 最後の変更から約 `5` 分 | システム負荷で変動する目安。変更が続くとタイマーがリセットされる[[32]](#ch02-ref-32)[[33]](#ch02-ref-33) | [3.1.2 キャッシュの更新と反映の途中の状態](#ch02-update-and-cache-6c3017f) | [4.7 スキーマ拡張のキャッシュ反映と複製前後の DC 間差を確認する](#ch02-observe-schema-cache-repl) |
| `schemaUpdateNow` | `1`（rootDSE への書き込み） | 接続先 DC のスキーマキャッシュを同期的に再読み込みする操作属性[[33]](#ch02-ref-33) | [3.1.2 キャッシュの更新と反映の途中の状態](#ch02-update-and-cache-6c3017f) | [4.7 スキーマ拡張のキャッシュ反映と複製前後の DC 間差を確認する](#ch02-observe-schema-cache-repl) |
| スキーマ更新・スキーママスター転送の必須権限 | `Schema Admins` | スキーマ NC の書き込み権限および `Change-Schema-Master` 拡張権利を持つ[[9]](#ch02-ref-9)[[39]](#ch02-ref-39)[[44]](#ch02-ref-44) | [2.1.1 定義とインスタンスの違い](#ch02-schema-purpose-6c9d808)、[3.1.1 スキーママスターと更新の順序](#ch02-update-and-cache-0a6cf3d) | [4.8.1 defunct にした属性定義は削除できずに残る](#ch02-screen-verify-02-08-section) |
| スキーマ `objectVersion` | `30`〜`91`（2016＝`87`、2019／2022＝`88`、2025＝`91`） | Microsoft の Adprep（Sch89〜Sch91 など）が適用された段階を示す値[[10]](#ch02-ref-10)[[28]](#ch02-ref-28) | [3.3.1 Adprep と更新ファイル](#ch02-versions-2e97ce8)、[3.3.2 Windows Server 2025 の更新（Sch89〜Sch91）](#ch02-versions-2b38f1b) | [3.3.3 Windows Server 2022 の DC における 2025 スキーマ定義の表示](#ch02-screen-verify-02-05-section)、[3.3.4 スキーマ NC の objectVersion と whenChanged の表示](#ch02-observe-schema-version-whenchanged) |
| `msDS-JetDBPageSize` | `32768`／`8192`／値なし | 各 DC の NTDS Settings 上の値。値なしは Windows Server 2022 以前の DC[[11]](#ch02-ref-11)[[26]](#ch02-ref-26) | [3.3.2 Windows Server 2025 の更新（Sch89〜Sch91）](#ch02-versions-2b38f1b) | [第4章 4.2節](04-database-32k-pages.md#ch04-observe-database-states) |
| `objectClassCategory` | `0`／`1`／`2`／`3` | `0`＝88 クラス（新しいクラスには使わない）、`1`＝構造クラス、`2`＝抽象クラス、`3`＝補助クラス[[7]](#ch02-ref-7)[[52]](#ch02-ref-52) | [2.4.2 クラスの種類と継承](#ch02-class-definitions-164f4ed) | [2.1.3 スキーマの user クラス定義と実体の表示](#ch02-screen-verify-02-01-a1-section)、[4.5.1 computer クラスの上位クラスと配置先の親（Relationship タブ）](#ch02-screen-verify-02-04-a-section) |
| 動的補助クラスの前提条件 | 全 DC が 2003 以降、FFL が 2003 以上 | 個々のオブジェクトの `objectClass` に補助クラスを追加できる条件[[13]](#ch02-ref-13) | [2.4.3 補助クラスの静的な関連づけと動的な関連づけ](#ch02-class-definitions-2d471cb) | [4.5.3 動的補助クラスの付与と削除条件を確認する](#ch02-observe-dynamic-auxclass) |
| `oMSyntax`（オブジェクト構文） | `127` | DN・DN とバイナリーなどで `oMObjectClass` と組み合わせて型を識別[[4]](#ch02-ref-4)[[14]](#ch02-ref-14)[[40]](#ch02-ref-40) | [2.2.2 構文と値の範囲](#ch02-attribute-definitions-c7e10c1) | [4.9.1 スキーマの定義を一覧にして読む](#ch02-diagnosis-0a0c4fc)、[4.3.2 DN 参照と文字列 DN の改名・移動追随を確認する](#ch02-observe-dn-tracking) |
| `linkID` の偶奇規則 | 正の偶数（forward）／偶数＋`1`（back） | 例：`member`＝`2` と `memberOf`＝`3`、`manager`＝`42` と `directReports`＝`43`[[5]](#ch02-ref-5) | [2.2.4 リンク属性とバックリンク](#ch02-attribute-definitions-9b0072c) | [4.3.1 linkID の組とグループの member／ユーザーの memberOf・primaryGroupID の値](#ch02-screen-verify-02-02-section) |
| `linkID` の自動割り当て | forward：`1.2.840.113556.1.2.50`／back：forward の `attributeID` か `lDAPDisplayName` | forward をすべて作成し、スキーマキャッシュを再読み込みしてから back を作成する[[49]](#ch02-ref-49) | [2.2.4 リンク属性とバックリンク](#ch02-attribute-definitions-9b0072c) | — |
| `searchFlags` の主なビット | `0x1`・`0x2`・`0x4`・`0x8`・`0x10`・`0x20`・`0x40`・`0x80`・`0x100`・`0x200` | インデックス（`0x1`）、ANR（`0x4`）、tombstone 保持（`0x8`）、機密（`0x80`：`CONTROL_ACCESS` 必須、2025 DC では暗号化 LDAP 接続も必須[[45]](#ch02-ref-45)）、監査抑止（`0x100`）、RODC フィルター（`0x200`）など[[20]](#ch02-ref-20)[[38]](#ch02-ref-38) | [2.3.2 searchFlags のビット](#ch02-index-and-replication-edfacee)、[2.6.2 機密属性と値を隠せる範囲](#ch02-access-control-5c48bf9) | [4.4.2 searchFlags をビット単位で読む](#ch02-screen-verify-02-10-section)、[4.4.4 RODC フィルターと機密属性のビットを確認する](#ch02-observe-rodc-filtered-schema) |
| 属性定義の `systemFlags` の主なビット | `0x1`・`0x2`・`0x4`・`0x10` | 非複製（`0x1`）、GC 複製（`0x2`）、計算属性（`0x4`）、Category 1 ベーススキーマ（`0x10`）[[8]](#ch02-ref-8)[[29]](#ch02-ref-29) | [2.3.2 searchFlags のビット](#ch02-index-and-replication-edfacee)、[2.3.4 保存されない属性と複製されない属性](#ch02-index-and-replication-f6e4046) | [4.4.3 属性定義の systemFlags と PAS・systemOnly の値](#ch02-screen-verify-02-07-section) |

これらの値はスキーマ NC 上の定義オブジェクトに収められており、管理ツールの画面に現れないフラグやビットの組み合わせも `Get-ADObject` で直接比較できます。

<a id="ch02-hands-on" name="ch02-hands-on"></a>

## 4. 実機で確かめる：スキーマ定義の動作と制約による違い

<a id="ch02-ho-tools" name="ch02-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

不可逆なスキーマ拡張（属性・クラスの追加、キャッシュ反映、`defunct` の検証）は、運用中のフォレストではなく、隔離した検証用のフォレスト `contoso.net`（`fdc01`・`fdc02`）で Schema Admins 権限を使って実行します。複数の機能にまたがる症状は、[第70章の切り分け](70-troubleshooting-diagnostics.md#ch70-overview)から確認できます。

[4.3.2節](#ch02-observe-dn-tracking)・[4.5.3節](#ch02-observe-dynamic-auxclass)・[4.6.1節](#ch02-screen-verify-02-11-section)・[4.6.2節](#ch02-observe-content-rules)では、共通の試験用 OU `OU=Tests,DC=ad,DC=example,DC=com` に一時的なオブジェクトを作成します。第4部の検証を始める前にドメインコントローラーでこの OU を作り、確認をすべて終えてから中身ごと削除してください。

```powershell
# ドメインコントローラーで、第4部で使う共通の試験用 OU を作る（削除できるよう誤削除防止を外す）
New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion:$false -Server dc01.ad.example.com
```

```powershell
# 第4部の確認をすべて終えたら、試験用 OU を中身ごと削除する
Remove-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -Recursive -Confirm:$false -Server dc01.ad.example.com
```

第4部で作成・削除する主な試験用オブジェクトの一覧は次のとおりです。各節のアカウントや子 OU は節の末尾で個別に片付けるため、頭から順に実行しても、1つの節だけを実行しても衝突しません。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests`（`ad.example.com`） | OU | 本節（試験オブジェクトの格納先） | 本節（第4部完了後に削除） |
| `OU=BadgeTests`・`badge-u1`・`badge-u2`（`contoso.net`） | OU・ユーザー | [4.2節](#ch02-ho-entry)（補助クラス付与と属性値設定） | [4.2節](#ch02-ho-entry)の末尾 |
| `example-EmployeeBadge`・`example-BadgeHolder`・`example-EmployeeBadge2`・`example-BadgeHolder2`（`contoso.net`） | スキーマ定義 | [4.2節](#ch02-ho-entry)（カスタム属性と補助クラスの追加） | 物理削除不可（隔離フォレスト限定） |
| `OU=sub`・`ref-a`・`ref-b` | OU・ユーザー | [4.3.2節](#ch02-observe-dn-tracking)（DN 参照と文字列 DN の追随） | [4.3.2節](#ch02-observe-dn-tracking)の末尾 |
| `ps-target`・`conf-target`・`reader01` | ユーザー | [4.3.3節](#ch02-observe-propertyset-guid)（property set の ACE 適用）・[4.4.4節](#ch02-observe-rodc-filtered-schema)（機密ビット `0x80` の読み取り制御） | 各節の末尾（ACE 除去とユーザー削除） |
| `aux-a`・`aux-b` | ユーザー | [4.5.3節](#ch02-observe-dynamic-auxclass)（動的補助クラスの付与と削除） | [4.5.3節](#ch02-observe-dynamic-auxclass)の末尾 |
| `OU=Regional` | OU | [4.6.1節](#ch02-screen-verify-02-11-section)（構造規則の確認。`OU=Tests` 配下） | [4.6.1節](#ch02-screen-verify-02-11-section)の末尾 |
| `schema01`・`gen01` | ユーザー | [4.6.2節](#ch02-observe-content-rules)（内容規則違反と自動生成） | [4.6.2節](#ch02-observe-content-rules)の末尾 |
| `OU=SchemaTests`・`sch-u1`（`contoso.net`） | OU・ユーザー | [4.7節](#ch02-observe-schema-cache-repl)（作成・キャッシュ検証）、[4.8.2節](#ch02-observe-schema-defunct-rules)（`defunct` 検証） | [4.8.2節](#ch02-observe-schema-defunct-rules)の末尾 |
| `example-TestAttr1`・`example-CacheAttr`・`example-CacheAux`（`contoso.net`） | スキーマ定義 | [4.7節](#ch02-observe-schema-cache-repl)・[4.8.1節](#ch02-screen-verify-02-08-section)・[4.8.2節](#ch02-observe-schema-defunct-rules) | 物理削除不可（隔離フォレスト限定、`isDefunct` で無効化） |

変更の影響と戻し方は、操作によって異なります。次の表に、本章の確認で扱う操作をまとめます。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| テスト用 OU・一時ユーザーの作成と動的補助クラスの付与（本節、[4.2節](#ch02-ho-entry)、[4.3.2節](#ch02-observe-dn-tracking)、[4.5.3節](#ch02-observe-dynamic-auxclass)、[4.6.1節](#ch02-screen-verify-02-11-section)、[4.6.2節](#ch02-observe-content-rules)） | ドメイン NC に一時的な OU やユーザーが作られ、属性値や `objectClass` の変更が他の DC へ複製されます。 | OU とユーザーを作成・削除できる権限で試験用 OU の下にだけ作成し、各節の末尾で作成したオブジェクトを削除します。最後に本節の手順で試験用 OU を削除します。 |
| 試験用ユーザーへの一時的な ACE 追加と削除（[4.3.3節](#ch02-observe-propertyset-guid)、[4.4.4節](#ch02-observe-rodc-filtered-schema)） | 試験用ユーザーの DACL に property set の拒否 ACE または `ExtendedRight`（`CONTROL_ACCESS`）の許可 ACE が一時的に追加されます。 | 試験用 OU 配下の一時ユーザーにのみ設定し、同じ手順の中で `$acl.RemoveAccessRule($ace)` と `Set-Acl` により追加した ACE を除去した後、試験用ユーザーを削除します。 |
| スキーマの追加・無効化（defunct）と受信複製の一時停止（[4.2節](#ch02-ho-entry)、[4.7節](#ch02-observe-schema-cache-repl)、[4.8.1節](#ch02-screen-verify-02-08-section)、[4.8.2節](#ch02-observe-schema-defunct-rules)） | クラスや属性の追加・変更はフォレスト全体に複製され、物理削除はできません。`+DISABLE_INBOUND_REPL` の間は対象 DC の受信複製が止まります。 | 本番や共有のフォレストでは実行せず、検証用の別フォレスト（例：`contoso.net`）でのみ試します。受信複製の停止フラグは確認直後に `-DISABLE_INBOUND_REPL` で解除し、同期の再開を確認します。 |

<a id="ch02-ho-entry" name="ch02-ho-entry"></a>

### 4.2 管理ツールと PowerShell で属性と補助クラスを追加して付与する

独自に定義した属性をユーザーへ持たせるには、`attributeSchema` で属性を定義し、その属性を任意属性（`mayContain`）に含む補助クラス（`classSchema`、`objectClassCategory = 3`）を作成したうえで、対象ユーザーの `objectClass` に補助クラスを付与します（[2.2節](#ch02-attribute-definitions)・[2.4.3節](#ch02-class-definitions-2d471cb)・[2.7節](#ch02-schema-extension)）。

> [!WARNING]
> スキーマ NC へ追加した属性定義とクラス定義は物理削除できません（[3.2.2節](#ch02-change-constraints-1fcd227)）。本番や共有のフォレストでは実行せず、隔離した検証用フォレスト（`contoso.net`）のスキーママスター（`fdc01.contoso.net`）上で `Schema Admins` 権限を使って実施してください。

<a id="ch02-ho-entry-gui" name="ch02-ho-entry-gui"></a>

#### 4.2.1 Active Directory スキーマスナップインで属性と補助クラスを作成しユーザーへ付与する

Active Directory スキーマスナップインは既定では MMC に登録されていないため、管理者として `regsvr32 schmmgmt.dll` を実行してから `mmc.exe` に追加します[[23]](#ch02-ref-23)。属性と補助クラスを作成したあとは、Active Directory 管理センター（`dsac.exe`）から既存ユーザーの `objectClass` へ補助クラスを付与し、新しい属性へ値を書き込みます。

```powershell
# 隔離フォレスト contoso.net のスキーママスター（fdc01.contoso.net）上で管理者実行する
regsvr32 /s schmmgmt.dll
mmc.exe
```

1. `mmc.exe` で `File` → `Add/Remove Snap-in...`（ファイル → スナップインの追加と削除）を開き、`Active Directory Schema`（Active Directory スキーマ）を追加します。接続先がスキーママスター（`fdc01.contoso.net`）であることを確かめます。
2. 左ペインの `Attributes` を右クリックして `Create Attribute...` を選び、スキーマ変更の警告を確認したうえで、Common Name に `example-EmployeeBadge`、LDAP Display Name に `exampleEmployeeBadge`、Unique X500 Object ID に例示用 OID `1.3.6.1.4.1.32473.1.10`、Syntax に `Unicode String` を指定して作成します。
3. 左ペインの `Classes` を右クリックして `Create Class...` を選び、Common Name に `example-BadgeHolder`、LDAP Display Name に `exampleBadgeHolder`、Unique X500 Object ID に `1.3.6.1.4.1.32473.2.10`、Parent Class に `top`、Class Type に `Auxiliary` を指定します。続く属性の選択画面（または作成後のプロパティの `Attributes` タブ）で `Optional` に `exampleEmployeeBadge` を追加して保存します。
4. 左ペインの `Active Directory Schema` を右クリックして `Reload the Schema` を実行し、スキーマキャッシュへ新しい定義を反映します。
5. 同じ `fdc01.contoso.net` 上で Active Directory 管理センター（`dsac.exe`）を開き、試験用 OU `OU=BadgeTests,DC=contoso,DC=net` と試験用ユーザー `badge-u1` を作成します。下部の `WINDOWS POWERSHELL HISTORY` を展開すると、管理センターの標準ペインで行った OU・ユーザーの作成や標準フィールドの編集に対応する `New-ADOrganizationalUnit` や `New-ADUser` などのコマンドレットと引数が記録されています。
6. 続いて管理センターで `badge-u1` のプロパティを開き、左側の `Extensions` → `Attribute Editor`（または `adsiedit.msc` のプロパティ画面）で `objectClass` に `exampleBadgeHolder` を追加して一度適用（または保存後に開き直し）したうえで、`exampleEmployeeBadge` に `B-1001` を設定して `OK` で保存します。
7. なお、`Extensions` → `Attribute Editor` は旧プロパティシート拡張として動作するため、`WINDOWS POWERSHELL HISTORY` にはコマンドレットが出力されません。ここで設定した補助クラスの付与と独自属性の更新は、[4.2.2節](#ch02-ho-entry-ps)の `Set-ADUser -Add` / `-Replace` に対応します。

<a id="ch02-screen-verify-02-23" name="ch02-screen-verify-02-23"></a>

![画面2-7 Active Directory スキーマスナップインの補助クラス定義と Active Directory 管理センターでの付与・PowerShell 履歴](../images/captures/VERIFY-02-23.png)

**画面2-7**　Active Directory スキーマスナップインの補助クラス定義と Active Directory 管理センターでの付与・PowerShell 履歴

[画面2-7](#ch02-screen-verify-02-23)は、隔離フォレストのスキーママスターで属性定義 `exampleEmployeeBadge` と補助クラス `exampleBadgeHolder` を作成してキャッシュへ反映したあと、Active Directory 管理センターで試験用 OU とユーザーを作成し、補助クラスと属性値を付与した結果です。各領域の読み方は次の表のとおりです。

| 画面の領域 | 確認する項目 | ここから分かること |
|---|---|---|
| 左側（`dsac.exe`：`WINDOWS POWERSHELL HISTORY`） | `New-ADOrganizationalUnit`（`BadgeTests`）と `New-ADUser`（`badge-u1`）の履歴行 | 管理センターの標準ペインで行った OU とユーザーの作成が、対応する ActiveDirectory モジュールのコマンドレットと引数として履歴ペインへ記録される |
| 右上（`dsac.exe`：`badge-u1` の `Extensions` → `Attribute Editor`） | `exampleEmployeeBadge` = `B-1001`、`objectClass` = `top; exampleBadgeHolder; person; ...` | 既存ユーザーの `objectClass` へ補助クラス `exampleBadgeHolder` を動的に追加すると、その任意属性 `exampleEmployeeBadge` へ値を書き込める（`Attribute Editor` は旧プロパティシート拡張のため履歴ペインには出力されない） |
| 右下（`mmc.exe`：`Active Directory Schema` スナップイン） | `exampleBadgeHolder Properties` の `Attributes` タブ、`Optional` 欄の `exampleEmployeeBadge` | 補助クラス `exampleBadgeHolder` の任意属性（`mayContain`）に `exampleEmployeeBadge` が関連づけられており、スキーマ再読み込み後にオブジェクトへ付与できる状態になっている |

<a id="ch02-ho-entry-ps" name="ch02-ho-entry-ps"></a>

#### 4.2.2 同じ属性・補助クラスの追加と付与を PowerShell で行う

4.2.1節で管理ツールから行った手順は、PowerShell では `New-ADObject` による `attributeSchema`・`classSchema` の作成、rootDSE の `schemaUpdateNow` によるキャッシュ再読み込み、および `Set-ADUser` による補助クラス付与と属性設定に対応します。4.2.1節と同じ隔離フォレストで続けて実行しても OID と名前が衝突しないよう、次の例では別の名前（`example-EmployeeBadge2`・`example-BadgeHolder2`）と例示用 OID を使っています。スキーマ定義自体は物理削除できないため、隔離フォレスト（`contoso.net`）でのみ実行し、確認後に試験用ユーザーと OU を削除してください。

```powershell
# 隔離フォレスト contoso.net のスキーママスター（fdc01.contoso.net）上で Schema Admins 権限で実行する
$sch  = (Get-ADRootDSE -Server fdc01.contoso.net).schemaNamingContext
$base = 'DC=contoso,DC=net'

# 1) 属性定義（attributeSchema）を追加し、スキーマキャッシュを更新する
New-ADObject -Server fdc01.contoso.net -Name 'example-EmployeeBadge2' -Type attributeSchema -Path $sch -OtherAttributes @{
    lDAPDisplayName = 'exampleEmployeeBadge2'
    attributeID     = '1.3.6.1.4.1.32473.1.11'
    attributeSyntax = '2.5.5.12'
    oMSyntax        = 64
    isSingleValued  = $true
    schemaIDGUID    = ([guid]::NewGuid().ToByteArray())
}
$root = [ADSI]'LDAP://fdc01.contoso.net/RootDSE'
$root.Put('schemaUpdateNow', 1); $root.SetInfo()

# 2) 補助クラス（classSchema、objectClassCategory = 3）を追加し、キャッシュを更新する
New-ADObject -Server fdc01.contoso.net -Name 'example-BadgeHolder2' -Type classSchema -Path $sch -OtherAttributes @{
    lDAPDisplayName     = 'exampleBadgeHolder2'
    governsID           = '1.3.6.1.4.1.32473.2.11'
    objectClassCategory = 3
    subClassOf          = 'top'
    mayContain          = @('1.3.6.1.4.1.32473.1.11')
    schemaIDGUID        = ([guid]::NewGuid().ToByteArray())
}
$root.Put('schemaUpdateNow', 1); $root.SetInfo()

# 3) 試験用ユーザーに補助クラスを付与して属性値を書き込み、読み取る
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'BadgeTests'" -SearchBase $base -Server fdc01.contoso.net)) {
    New-ADOrganizationalUnit -Name 'BadgeTests' -Path $base -ProtectedFromAccidentalDeletion:$false -Server fdc01.contoso.net
}
$ou = "OU=BadgeTests,$base"
New-ADUser -Name 'badge-u2' -SamAccountName 'badge-u2' -Path $ou -Server fdc01.contoso.net
Set-ADUser -Identity 'badge-u2' -Add @{ objectClass = 'exampleBadgeHolder2' } -Server fdc01.contoso.net
Set-ADUser -Identity 'badge-u2' -Replace @{ exampleEmployeeBadge2 = 'B-1002' } -Server fdc01.contoso.net
Get-ADUser -Identity 'badge-u2' -Properties objectClass, exampleEmployeeBadge2 -Server fdc01.contoso.net |
    Format-List Name, objectClass, exampleEmployeeBadge2

# 戻し方：試験用ユーザーと OU を削除する（スキーマに追加した定義自体は物理削除できない）
Remove-ADUser -Identity 'badge-u2' -Confirm:$false -Server fdc01.contoso.net
Remove-ADUser -Identity 'badge-u1' -Confirm:$false -Server fdc01.contoso.net -ErrorAction SilentlyContinue
Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false -Server fdc01.contoso.net
```

<a id="ch02-observe-attribute-definitions" name="ch02-observe-attribute-definitions"></a>

### 4.3 属性定義とリンクの対応を確認する

属性定義の規則（[2.2節](#ch02-attribute-definitions)・[2.6.1節](#ch02-access-control-f011b84)）について、forward リンクと back リンクの対になる `linkID`、DN 構文の追随、および属性の GUID と property set の関係を実機の値で確認します。

<a id="ch02-screen-verify-02-02-section" name="ch02-screen-verify-02-02-section"></a>

#### 4.3.1 linkID の組とグループの member／ユーザーの memberOf・primaryGroupID の値

[2.2.4節](#ch02-attribute-definitions-9b0072c)のリンク属性の仕組みを確かめるため、`member`・`memberOf`・`manager`・`directReports` の属性定義から `linkID` の偶奇の組を確かめ、あわせて既存のグループ（例では `Sales Staff`）の `member` と所属ユーザー（例では `sales01`）の `memberOf`・`primaryGroupID` の関係を照会します（手元の環境で実行するときは実在するユーザー名とグループ名に置き換えてください）。

```powershell
$S = (Get-ADRootDSE).schemaNamingContext
$F = '(&(objectClass=attributeSchema)(|(lDAPDisplayName=member)(lDAPDisplayName=memberOf)(lDAPDisplayName=manager)(lDAPDisplayName=directReports)))'
Get-ADObject -SearchBase $S -LDAPFilter $F -Properties linkID, lDAPDisplayName |
    Sort-Object linkID | Format-Table lDAPDisplayName, linkID -AutoSize
# sales01 と 'Sales Staff' は、手元の環境にある一般ユーザー名と所属グループ名に置き換える
Get-ADUser sales01 -Properties memberOf, primaryGroupID | Format-List Name, memberOf, primaryGroupID
Get-ADGroup 'Sales Staff' -Properties member | Format-List Name, member
```

<a id="ch02-screen-verify-02-02" name="ch02-screen-verify-02-02"></a>

![画面2-8 linkID の組と、グループの member／ユーザーの memberOf・primaryGroupID の値](../images/captures/VERIFY-02-02.png)

**画面2-8**　linkID の組と、グループの member／ユーザーの memberOf・primaryGroupID の値

[画面2-8](#ch02-screen-verify-02-02)の上段では、`linkID` が `member` で `2`、`memberOf` で `3`、`manager` で `42`、`directReports` で `43` となっており、どちらの組も forward リンクが偶数、back リンクがそれに `1` を加えた奇数です。中段・下段では、グループ `Sales Staff` の `member` に `CN=sales01,…` が含まれ、ユーザー `sales01` の `memberOf` に対応する `CN=Sales Staff,…` が現れています。一方、`sales01` が属するプライマリグループ Domain Users は `memberOf` には現れません。プライマリグループはグループの `member` ではなく、ユーザーの `primaryGroupID`（`513`。[画面2-2](#ch02-screen-verify-02-01-b1)の `Administrator` も同じ）で表されるためです[[22]](#ch02-ref-22)。

<a id="ch02-observe-dn-tracking" name="ch02-observe-dn-tracking"></a>

#### 4.3.2 DN 参照と文字列 DN の改名・移動追随を確認する

[2.2.2節](#ch02-attribute-definitions-c7e10c1)と[2.2.4節](#ch02-attribute-definitions-9b0072c)で扱った DN 構文の挙動を確かめます。[4.1節](#ch02-ho-tools)で作った試験用 OU で、DN 構文のリンク属性（`manager`）・非リンク属性（`seeAlso`）と文字列構文の属性（`info`）に同じ参照先ユーザーの DN を書き込み、参照先を改名・移動した後にどの属性が新しい DN へ追随するかを比較します。OU とユーザーを作成・削除できる権限が必要な状態変更操作であり、確認後は作成したユーザーと子 OU を削除して元に戻します。次は確認コマンドの例です。

```powershell
# dc01 上で実行する（別端末から実行する場合は各コマンドに -Server dc01.ad.example.com を付ける）
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name sub -Path $ou -ProtectedFromAccidentalDeletion:$false
New-ADUser -Name ref-a -SamAccountName ref-a -Path $ou
New-ADUser -Name ref-b -SamAccountName ref-b -Path $ou
$bDn = (Get-ADUser ref-b).DistinguishedName
Set-ADUser ref-a -Replace @{manager=$bDn; seeAlso=$bDn; info=$bDn}
Rename-ADObject -Identity $bDn -NewName 'ref-b-renamed'
Move-ADObject -Identity (Get-ADUser ref-b).DistinguishedName -TargetPath "OU=sub,$ou"
Get-ADUser ref-a -Properties manager,seeAlso,info | Format-List manager,seeAlso,info
Get-ADUser ref-b -Properties directReports | Format-List DistinguishedName,directReports
Remove-ADUser -Identity ref-a -Confirm:$false
Remove-ADUser -Identity ref-b -Confirm:$false
Remove-ADOrganizationalUnit -Identity "OU=sub,$ou" -Confirm:$false
```

<a id="ch02-screen-verify-02-16" name="ch02-screen-verify-02-16"></a>

![画面2-9 参照先の改名・移動に伴う DN 構文属性と文字列属性の差](../images/captures/VERIFY-02-16.png)

**画面2-9**　参照先の改名・移動に伴う DN 構文属性と文字列属性の差

[画面2-9](#ch02-screen-verify-02-16)では、参照先を `ref-b-renamed` に改名して下位 OU（`OU=sub`）へ移した結果、リンク属性の `manager` だけでなく非リンクの DN 構文属性 `seeAlso` も新しい DN（`CN=ref-b-renamed,OU=sub,...`）へ追随しています。これに対し、文字列属性の `info` は変更前の古い DN 文字列のまま残ります。あわせて、参照先オブジェクトの back リンク `directReports` に `CN=ref-a,...` が自動的に現れることが確認できます。

<a id="ch02-observe-propertyset-guid" name="ch02-observe-propertyset-guid"></a>

#### 4.3.3 属性の GUID と property set による ACE 適用を確認する

[2.2.1節](#ch02-attribute-definitions-9690360)と[2.6.1節](#ch02-access-control-f011b84)で扱った属性の GUID と property set の関係を確認します。確かめるのは次の3つです。

- `telephoneNumber` 属性自身の `schemaIDGUID` と、属する property set を示す `attributeSecurityGUID` が別の値であること
- `attributeSecurityGUID` が、構成 NC の `CN=Extended-Rights` にある `Personal-Information` の `rightsGuid` と一致すること
- 既存の一般ユーザーの ACL 上で、その GUID に対する ACE が設定されていること

次は確認コマンドの例です。

```powershell
$sch = (Get-ADRootDSE).schemaNamingContext; $cfg = (Get-ADRootDSE).configurationNamingContext
$t = Get-ADObject -SearchBase $sch -LDAPFilter '(lDAPDisplayName=telephoneNumber)' -Properties schemaIDGUID,attributeSecurityGUID
$sg = [guid]$t.schemaIDGUID; $pg = [guid]$t.attributeSecurityGUID
[pscustomobject]@{ schemaIDGUID=$sg; attributeSecurityGUID=$pg } | Format-List
Get-ADObject -SearchBase "CN=Extended-Rights,$cfg" -LDAPFilter "(rightsGuid=$pg)" -Properties displayName,rightsGuid,validAccesses |
    Format-List Name,displayName,rightsGuid,validAccesses
$b = ($pg.ToByteArray() | ForEach-Object { '\{0:x2}' -f $_ }) -join ''
$attrs = Get-ADObject -SearchBase $sch -LDAPFilter "(attributeSecurityGUID=$b)" -Properties lDAPDisplayName |
    Select-Object -ExpandProperty lDAPDisplayName | Sort-Object
"Property set member count: $($attrs.Count) / sample: $(($attrs | Select-Object -First 8) -join ', ')"
$u = Get-ADUser -Filter 'Enabled -eq $true -and SamAccountName -ne "Administrator"' | Select-Object -First 1
"Target user: $($u.SamAccountName)"
(Get-Acl "AD:$($u.DistinguishedName)").Access | Where-Object ObjectType -eq $pg |
    Format-Table IdentityReference,ActiveDirectoryRights,IsInherited -AutoSize
```

<a id="ch02-screen-verify-02-17" name="ch02-screen-verify-02-17"></a>

![画面2-10 telephoneNumber の GUID と Personal-Information property set の ACE 対応](../images/captures/VERIFY-02-17.png)

**画面2-10**　telephoneNumber の GUID と Personal-Information property set の ACE 対応

[画面2-10](#ch02-screen-verify-02-17)では、`telephoneNumber` の `schemaIDGUID`（`bf967a49-...`）と `attributeSecurityGUID`（`77b5b886-...`）が別の GUID であり、後者が `CN=Extended-Rights` 内の `Personal-Information`（`validAccesses: 48`）の `rightsGuid` と一致しています。同じ `attributeSecurityGUID` を持つ属性は `71` 個あり、既存の一般ユーザーの ACL にはこの GUID を `ObjectType` とする ACE として `NT AUTHORITY\SELF`（`ReadProperty, WriteProperty`）と `NT AUTHORITY\Authenticated Users`（`ReadProperty`）が設定されています。1つの property set への ACE が、property set に属する 71属性すべてに対する許可として働く構造が確認できます。

実際に 1つの property set 向け ACE が複数属性の読み取りを同時に制御する動作を確かめるため、試験用 OU（`OU=Tests,DC=ad,DC=example,DC=com`）に対象ユーザー（`ps-target`）と一般ユーザー（`reader01`）を作成し、`Personal-Information`（`77b5b886-944a-11d1-aebd-0000f80367c1`）に属する `telephoneNumber`・`streetAddress` と、別の property set（`Public-Information`：`e48d0154-bcf8-11d1-8702-00c04fb96050`）に属する `department` を設定します。`reader01` に対して `Personal-Information` の `ReadProperty` を拒否する ACE を 1件だけ追加した前後と、その ACE を除去した後の読み取り結果を比べます。追加した ACE は手順の最後で `RemoveAccessRule` と `Set-Acl` により除去し、試験用ユーザーも削除して元の状態へ戻します。

```powershell
Import-Module ActiveDirectory
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
$pw = Read-Host -Prompt '試験用一般ユーザーの初期パスワード' -AsSecureString
New-ADUser -Name 'reader01' -SamAccountName 'reader01' -Path $ou -AccountPassword $pw -Enabled $true
New-ADUser -Name 'ps-target' -SamAccountName 'ps-target' -Path $ou -Enabled $true `
    -OtherAttributes @{ telephoneNumber='03-5555-0100'; streetAddress='1-1 Lab Street'; department='Lab Dept' }

$cred = New-Object System.Management.Automation.PSCredential('ad.example.com\reader01', $pw)
$t = "CN=ps-target,$ou"
$ps = [guid]'77b5b886-944a-11d1-aebd-0000f80367c1'
$sid = (Get-ADUser 'reader01').SID
$sch = (Get-ADRootDSE).schemaNamingContext

# 1. 各属性が属する property set（attributeSecurityGUID）を確認する
'telephoneNumber','streetAddress','department' | ForEach-Object {
    Get-ADObject -SearchBase $sch -Filter "lDAPDisplayName -eq '$_'" -Properties attributeSecurityGUID,lDAPDisplayName |
        Select-Object @{n='Attribute';e={$_.lDAPDisplayName}}, @{n='PropertySet';e={ if ($_.attributeSecurityGUID) { ([guid]$_.attributeSecurityGUID).Guid } else { '(none)' } }}
}

$readAsUser = { Get-ADUser 'ps-target' -Credential $cred -Properties telephoneNumber,streetAddress,department | Select-Object telephoneNumber,streetAddress,department | Format-List }

# 2. ACE 追加前：一般ユーザーから 3 属性すべて読み取れる
& $readAsUser

# 3. Personal-Information に対して ReadProperty の拒否 ACE を 1 件追加する
$acl = Get-Acl "AD:\$t"
$ace = New-Object System.DirectoryServices.ActiveDirectoryAccessRule($sid, 'ReadProperty', 'Deny', $ps, 'None')
$acl.AddAccessRule($ace)
Set-Acl "AD:\$t" $acl
(Get-Acl "AD:\$t").Access | Where-Object IdentityReference -like '*reader01' |
    Select-Object IdentityReference,AccessControlType,ActiveDirectoryRights,ObjectType | Format-List
& $readAsUser

# 4. 追加した ACE を除去して元の読み取り状態へ戻し、試験用ユーザーを片付ける
$acl = Get-Acl "AD:\$t"
$acl.RemoveAccessRule($ace) | Out-Null
Set-Acl "AD:\$t" $acl
& $readAsUser
Remove-ADUser -Identity 'ps-target' -Confirm:$false
Remove-ADUser -Identity 'reader01' -Confirm:$false
```

<a id="ch02-screen-verify-02-24" name="ch02-screen-verify-02-24"></a>

![画面2-11 Personal-Information property set への単一拒否 ACE による複数属性の一括遮断と解除](../images/captures/VERIFY-02-24.png)

**画面2-11**　Personal-Information property set への単一拒否 ACE による複数属性の一括遮断と解除

[画面2-11](#ch02-screen-verify-02-24)では、`telephoneNumber` と `streetAddress` が同じ property set（`77b5b886-944a-11d1-aebd-0000f80367c1`）に属し、`department` だけが別の GUID（`e48d0154-bcf8-11d1-8702-00c04fb96050`）に属しています。一般ユーザーで読み取ると、`[1]` の ACE 追加前は 3属性とも値が返ります。`[2]` で `AccessControlType : Deny`、`ActiveDirectoryRights : ReadProperty`、`ObjectType : 77b5b886-944a-11d1-aebd-0000f80367c1` の ACE を 1件だけ追加すると、その property set に属する `telephoneNumber` と `streetAddress` が同時に空になり、別の property set の `department` はそのまま返ります。`[3]` でこの ACE を除去すると、`telephoneNumber`（`03-5555-0100`）と `streetAddress`（`1-1 Lab Street`）が再び両方とも読み取れる状態へ戻ります。

| 段階 | `Personal-Information` への拒否 ACE | `telephoneNumber`・`streetAddress` | `department`（別 property set） |
| --- | --- | --- | --- |
| `[1]` 追加前 | なし | どちらも値が返る（`03-5555-0100`・`1-1 Lab Street`） | 値が返る |
| `[2]` 拒否 ACE 追加後 | 1件追加（`ObjectType: 77b5b886-...`） | 2属性とも同時に空になる | 影響を受けず値が返る |
| `[3]` ACE 除去後 | 除去済み | 2属性とも同時に元の値が返る | 値が返る |

<a id="ch02-observe-index-and-replication" name="ch02-observe-index-and-replication"></a>

### 4.4 インデックス、検索、部分属性セットの設定を確認する

属性の検索インデックス・ANR・GC への複製・機密性・RODC フィルターの各設定（[2.3節](#ch02-index-and-replication)・[2.6.2節](#ch02-access-control-5c48bf9)）を、スキーマスナップインとビット単位の LDAP 検索で確認します。

<a id="ch02-screen-verify-02-03-a-section" name="ch02-screen-verify-02-03-a-section"></a>

#### 4.4.1 sAMAccountName の属性定義（インデックス・ANR・GC がすべて有効）

[2.3.1節](#ch02-index-and-replication-1b8dfb7)で見た独立した設定の組み合わせを確かめるため、Active Directory スキーマスナップインを開き、`sAMAccountName` と `lastLogon` の属性プロパティでインデックス・ANR・GC 複製の各チェックボックスを比較します（スナップインが未登録の場合は、[4.2.1節](#ch02-ho-entry-gui)の手順で登録します）。

```powershell
mmc.exe
```

<a id="ch02-screen-verify-02-03-a" name="ch02-screen-verify-02-03-a"></a>

![画面2-12a sAMAccountName の属性定義（インデックス・ANR・GC がすべて有効）](../images/captures/VERIFY-02-03-a.png)

**画面2-12a**　sAMAccountName の属性定義（インデックス・ANR・GC がすべて有効）

<a id="ch02-screen-verify-02-03-b" name="ch02-screen-verify-02-03-b"></a>

![画面2-12b lastLogon の属性定義（インデックス・ANR・GC がすべて無効）](../images/captures/VERIFY-02-03-b.png)

**画面2-12b**　lastLogon の属性定義（インデックス・ANR・GC がすべて無効）

Active Directory スキーマスナップインの「Attributes」で属性を選んでプロパティを開いた表示が、[画面2-12a](#ch02-screen-verify-02-03-a)（`sAMAccountName`）と[画面2-12b](#ch02-screen-verify-02-03-b)（`lastLogon`）です。`sAMAccountName` では「Index this attribute」「Ambiguous Name Resolution (ANR)」「Replicate this attribute to the Global Catalog」の 3つがすべてオンで、`lastLogon` では 3つともオフになっています。インデックス、ANR、GC への複製が別々の設定項目として並び、属性ごとに独立して選べることが確認できます。`lastLogon` では ANR のチェックボックスが淡色で選択できない状態になっており、ANR のビット（`0x4`）にはインデックスのビット（`0x1`）が必要であるという仕様[[20]](#ch02-ref-20)が UI 上にも表れています。

これら 3つのチェックボックスがオンのときとオフのときで、検索や複製の動きは次のように変わります。

| 設定項目（対応する定義属性・ビット） | オフ（無効）のときの動作 | オン（有効）のときの動作 |
|---|---|---|
| インデックス（`searchFlags` の `0x1`） | 条件に指定すると全件走査になりやすく、大規模環境で検索が遅くなる | 各 DC のローカルにインデックスが作られ、一致検索が速くなる |
| ANR（`searchFlags` の `0x4`） | `(anr=...)` のあいまい検索の対象に含まれない | 名前入力時のあいまい検索候補に含まれる（インデックス `0x1` が前提） |
| GC 複製（`isMemberOfPartialAttributeSet`） | 他ドメインの GC（TCP 3268）からは値を検索・取得できない | PAS に加わり、フォレスト全体の GC 検索で値が返るようになる |

インデックスビット（`0x1`）と ANR ビット（`0x4`）を有効にする前後で、イベント `1644` の走査件数（`Visited entries`）と `(anr=...)` の検索結果がどう変わるかの実測は[第69章 4.6節](69-performance-resource-consumption.md#ch69-screen-verify-66-13)で確認できます。

<a id="ch02-screen-verify-02-10-section" name="ch02-screen-verify-02-10-section"></a>

#### 4.4.2 searchFlags をビット単位で読む

[2.3.2節](#ch02-index-and-replication-edfacee)で整理した `searchFlags` の各ビットを確かめるため、`sAMAccountName` の `searchFlags` の値を調べ、値全体の完全一致（`searchFlags=13`）とビット AND の照合規則（`1.2.840.113556.1.4.803`）で該当する定義の件数がどう変わるかを比べます。

```powershell
$S = (Get-ADRootDSE).schemaNamingContext
$H = @{n='Hex';e={'0x{0:X}' -f $_.searchFlags}}
Get-ADObject -SearchBase $S -LDAPFilter '(&(objectClass=attributeSchema)(lDAPDisplayName=sAMAccountName))' -Properties searchFlags |
    Format-List Name, searchFlags, $H
Get-ADObject -SearchBase $S -LDAPFilter '(&(objectClass=attributeSchema)(searchFlags=13))' -Properties searchFlags |
    Sort-Object Name | Format-Table Name, searchFlags, $H -AutoSize
$q = '(&(objectClass=attributeSchema)(searchFlags:1.2.840.113556.1.4.803:={0}))'
1,4,8,32,128 | ForEach-Object { [pscustomobject]@{Bit=$_; Count=@(Get-ADObject -SearchBase $S -LDAPFilter ($q -f $_)).Count} }
```

<a id="ch02-screen-verify-02-10" name="ch02-screen-verify-02-10"></a>

![画面2-13 searchFlags をビット単位で読む](../images/captures/VERIFY-02-10.png)

**画面2-13**　searchFlags をビット単位で読む

[画面2-13](#ch02-screen-verify-02-10)では、`SAM-Account-Name` の `searchFlags` が 10進で `13`、16進で `0xD` であり、`0x1`（インデックス）、`0x4`（ANR）、`0x8`（tombstone に保持）の和になっています。[画面2-12a](#ch02-screen-verify-02-03-a)でインデックスと ANR にチェックが付いていたのは、この `0x1` と `0x4` に当たります。中段の `(searchFlags=13)` に完全一致する定義は `Legacy-Exchange-DN`、`ms-DS-Additional-Sam-Account-Name`、`RDN`、`SAM-Account-Name` の 4件だけです。一方、下段のビット AND 照合規則（`1.2.840.113556.1.4.803`）で数えると、`0x1` を持つ定義は `158` 件、`0x4` は `14` 件、`0x8` は `66` 件、`0x20`（`32`）は `0` 件、`0x80`（`128`）は `28` 件あります。1つの属性が複数のビットに数えられるため件数は重なります。値全体の一致では目的の属性の大半を見落とすため、`searchFlags` は、ビット AND の照合規則を使って、ビット単位で調べます。

インデックス、リンクの向き、GC に含めるかどうかを並べて比較するには、次のように複数の属性定義をまとめて照会します。

```powershell
$server = 'dc01.ad.example.com'
$schema = (Get-ADRootDSE -Server $server).schemaNamingContext
Get-ADObject -Server $server -SearchBase $schema -SearchScope OneLevel `
    -LDAPFilter '(|(lDAPDisplayName=sAMAccountName)(lDAPDisplayName=description)(lDAPDisplayName=member)(lDAPDisplayName=memberOf))' `
    -Properties lDAPDisplayName,searchFlags,linkID,isMemberOfPartialAttributeSet |
    Sort-Object lDAPDisplayName |
    Select-Object lDAPDisplayName,searchFlags,linkID,isMemberOfPartialAttributeSet
```

Windows Server 2025 の既定スキーマ（`objectVersion` 91）での値は次の表のとおりです（`—` は属性が未設定であることを示します）。

| 属性 | `searchFlags`（10進） | `linkID` | `isMemberOfPartialAttributeSet` |
|---|---:|---:|---|
| `description` | 0 | — | `True` |
| `member` | 0 | 2 | `True` |
| `memberOf` | 16 | 3 | — |
| `sAMAccountName` | 13 | — | `True` |

`description` はインデックスのビットがなくても PAS に入っています。`member` と `memberOf` の `2` と `3` は forward リンクと back リンクの組を示し、`memberOf` の `16`（`0x10`）にインデックスのビット `0x1` は含まれません[[20]](#ch02-ref-20)。この表で分かるのは属性の定義までであり、実際の検索で DC が選んだインデックスは[第69章のイベント 1644](69-performance-resource-consumption.md#ch69-ldap-event-1644) で調べます。

<a id="ch02-screen-verify-02-07-section" name="ch02-screen-verify-02-07-section"></a>

#### 4.4.3 属性定義の systemFlags と PAS・systemOnly の値

[2.3.4節](#ch02-index-and-replication-f6e4046)の非複製属性や計算属性の定義を確かめるため、スキーマ NC から `lastLogon`、`lastLogonTimestamp`、`canonicalName`、`sAMAccountName` の属性定義を照会し、16進表示した `systemFlags` と `isMemberOfPartialAttributeSet`、`systemOnly` を並べて比較します。

```powershell
$S = (Get-ADRootDSE).schemaNamingContext
$H = @{n='SysFlagsHex';e={'0x{0:X}' -f $_.systemFlags}}
$F = '(&(objectClass=attributeSchema)(|(lDAPDisplayName=lastLogon)(lDAPDisplayName=lastLogonTimestamp)(lDAPDisplayName=canonicalName)(lDAPDisplayName=sAMAccountName)))'
Get-ADObject -SearchBase $S -LDAPFilter $F -Properties * |
    Format-Table lDAPDisplayName, $H, isMemberOfPartialAttributeSet, systemOnly -AutoSize
```

<a id="ch02-screen-verify-02-07" name="ch02-screen-verify-02-07"></a>

![画面2-14 属性定義の systemFlags と PAS・systemOnly の値](../images/captures/VERIFY-02-07.png)

**画面2-14**　属性定義の systemFlags と PAS・systemOnly の値

[画面2-14](#ch02-screen-verify-02-07)では、属性定義の `systemFlags` のうち `0x1` が非複製、`0x2` が GC への複製、`0x4` が計算属性、`0x10` がベーススキーマ（Category 1）の定義を表しています[[29]](#ch02-ref-29)。`lastLogon` は `0x11` で `0x1` を持つため、値は複製されずに DC ごとに異なり、`isMemberOfPartialAttributeSet` も空（未設定）です。`canonicalName` は `0x8000014` で `0x4` を持つ計算属性であり、`systemOnly` が `True` なのでクライアントからは書き込めません（`0x8000000` は定義オブジェクト自体を改名できないことを示すビットです）。`lastLogonTimestamp` は `0x10` で `0x1` を持たないため複製され、この属性と `sAMAccountName`（`0x12`）は `isMemberOfPartialAttributeSet` が `True` なので GC にも複製されます[[4]](#ch02-ref-4)。ある場所で値が見えない理由が、非複製、計算属性、PAS 外という定義のフラグの違いとして表れていることが確認できます。

<a id="ch02-observe-rodc-filtered-schema" name="ch02-observe-rodc-filtered-schema"></a>

#### 4.4.4 RODC フィルターと機密属性のビットを確認する

[2.3.2節](#ch02-index-and-replication-edfacee)と[2.6.2節](#ch02-access-control-5c48bf9)で説明した 2つのビットの独立性を確かめるため、スキーマ NC で `searchFlags` の `0x200`（10進で `512`、RODC フィルター）を持つ属性定義を探し、そのうち `0x80`（10進で `128`、機密属性）も併せ持つ定義の件数を数えます。ここで取得するのは、定義オブジェクトの名前とフラグです。

```powershell
Import-Module ActiveDirectory
$sch = (Get-ADRootDSE -Server dc01).schemaNamingContext
$f = Get-ADObject -Server dc01 -SearchBase $sch `
    -LDAPFilter '(searchFlags:1.2.840.113556.1.4.803:=512)' `
    -Properties lDAPDisplayName,searchFlags
$f | Sort-Object lDAPDisplayName |
    Format-Table lDAPDisplayName,searchFlags -AutoSize
[pscustomobject]@{
    RODCFiltered = @($f).Count
    FilteredAndConfidential = @($f | Where-Object { $_.searchFlags -band 128 }).Count
}
@(Get-ADObject -Server dc01 -SearchBase $sch `
    -LDAPFilter '(searchFlags:1.2.840.113556.1.4.803:=640)').Count
```

最後の LDAP フィルターは、`0x200` と `0x80` の両方（`0x280`、10進で `640`）を持つ定義を直接数える条件です。

<a id="ch02-screen-verify-02-14" name="ch02-screen-verify-02-14"></a>

![画面2-15a RODC フィルター属性と機密属性の重なり](../images/captures/VERIFY-02-14.png)

**画面2-15a**　RODC フィルター属性と機密属性の重なり

<a id="ch02-observe-confidential-attrs-searchflags" name="ch02-observe-confidential-attrs-searchflags"></a>

あわせて、機密ビット（`0x80`、10進で `128`）を持つ属性定義の先頭 10件を一覧にすると、代表的な属性名と `searchFlags` の具体的な値を確認できます。

```powershell
$sch = (Get-ADRootDSE).schemaNamingContext
Get-ADObject -SearchBase $sch -LDAPFilter '(searchFlags:1.2.840.113556.1.4.803:=128)' -Properties lDAPDisplayName,searchFlags |
    Select-Object -First 10 lDAPDisplayName,searchFlags | Format-Table -AutoSize
```

<a id="ch02-screen-verify-02-22" name="ch02-screen-verify-02-22"></a>

![画面2-15b AD DS スキーマ NC の searchFlags ビット128（CONTROL_ACCESS 要）属性一覧](../images/captures/VERIFY-02-22.png)

**画面2-15b**　AD DS スキーマ NC の searchFlags ビット128（CONTROL_ACCESS 要）属性一覧

[画面2-15a](#ch02-screen-verify-02-14)では、Windows Server 2025 の既定スキーマで `0x200`（`512`）を持つ定義が `24` 件あり、`24` 件すべてが `0x80`（`128`）も併せ持っています（直接 `640` で数えた件数も `24` 件です）。一方、[4.4.2節](#ch02-screen-verify-02-10-section)の[画面2-13](#ch02-screen-verify-02-10)で数えた `0x80` 全体の件数は `28` 件なので、機密属性であっても RODC フィルター（`0x200`）を持たない定義も存在します。[画面2-15b](#ch02-screen-verify-02-22)では、計 `28` 件の機密属性定義のうち先頭の 10件（`msTPM-OwnerInformationTemp` やグループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）・dMSA の鍵配布に使われるキー配布サービス（KDS）ルートキー属性 `msKds-RootKeyData` など）が並び、10件すべてで `searchFlags` が `640`（`0x280`）となっています。集合の多くが重なっていてもビットの役割は別であり、`0x200` は RODC への複製対象から外すこと、`0x80` は属性値を読むときに `CONTROL_ACCESS` を追加で要求することを表します。

機密ビット（`0x80`）と RODC フィルター（`0x200`）の有無による動作の違いは、次の表のとおりです。

| ビットの設定 | 一般ユーザー（`READ_PROPERTY` のみ）の読み取り | RODC への複製 |
|---|---|---|
| 両方 OFF（通常の属性） | オブジェクトの読み取り権限があれば値が返る | 書き込み可能 DC から RODC へ複製される |
| 機密ビット `0x80` が ON | `CONTROL_ACCESS` がなければ値が返らず空に見える（`CONTROL_ACCESS` を持っていても、Windows Server 2025 DC では暗号化されていない LDAP 接続だと値が省略され、更新は `INSUFF_ACCESS_RIGHTS` で拒否される） | `0x200` が OFF なら RODC へは複製される |
| RODC フィルター `0x200` も ON（例：`searchFlags=640`） | 上と同じ（`CONTROL_ACCESS` がなければ値が返らず、委任された主体や管理者のみ読み取れる） | RODC フィルター属性セットに含まれ、RODC へ複製されない |

RODC フィルター属性セット（`0x200`）による書き込み可能 DC と RODC 間の複製除外の実測は、[第16章 4.5節](16-read-only-domain-controllers.md#ch16-screen-verify-16-13)で確認できます。

続けて、機密ビット（`0x80`、`128`）が実際の LDAP 読み取りの結果にどう影響するかを確かめます。既定スキーマで `searchFlags = 128`（`0x80`）が設定されている `unixUserPassword` に試験用の値を格納した対象ユーザー（`conf-target`）と、一般ユーザー（`reader01`）を試験用 OU（`OU=Tests,DC=ad,DC=example,DC=com`）に作成します。管理者と一般ユーザーの読み取り結果を比べたうえで、対象ユーザーへ `ExtendedRight`（`CONTROL_ACCESS`）の許可 ACE を一時的に付与した前後と除去後の差を確認します。確認後は `RemoveAccessRule` と `Set-Acl` で ACE を除去し、試験用ユーザーを削除して元の状態へ戻します。

```powershell
Import-Module ActiveDirectory
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
$pw = Read-Host -Prompt '試験用一般ユーザーの初期パスワード' -AsSecureString
New-ADUser -Name 'reader01' -SamAccountName 'reader01' -Path $ou -AccountPassword $pw -Enabled $true
New-ADUser -Name 'conf-target' -SamAccountName 'conf-target' -Path $ou -Enabled $true `
    -OtherAttributes @{ unixUserPassword = [Text.Encoding]::ASCII.GetBytes('confidential-demo-value') }

$cred = New-Object System.Management.Automation.PSCredential('ad.example.com\reader01', $pw)
$t = "CN=conf-target,$ou"
$sid = (Get-ADUser 'reader01').SID
$sch = (Get-ADRootDSE).schemaNamingContext

# 1. unixUserPassword の searchFlags が 128（0x80）であることを確認する
Get-ADObject -SearchBase $sch -Filter "lDAPDisplayName -eq 'unixUserPassword'" -Properties searchFlags,lDAPDisplayName |
    Select-Object @{n='Attribute';e={$_.lDAPDisplayName}}, searchFlags, @{n='Hex';e={'0x{0:X}' -f $_.searchFlags}}

$readAsUser = {
    $v = (Get-ADUser 'conf-target' -Credential $cred -Properties unixUserPassword).unixUserPassword
    if ($v) { 'reader01 reads : ' + [Text.Encoding]::ASCII.GetString($v[0]) } else { 'reader01 reads : (nothing)' }
}

# 2. 管理者からは値が読めるが、CONTROL_ACCESS を持たない一般ユーザーからは空になる
'admin reads    : ' + [Text.Encoding]::ASCII.GetString((Get-ADUser 'conf-target' -Properties unixUserPassword).unixUserPassword[0])
& $readAsUser

# 3. 対象オブジェクトに CONTROL_ACCESS（ExtendedRight）を付与すると一般ユーザーからも読める
$acl = Get-Acl "AD:\$t"
$ace = New-Object System.DirectoryServices.ActiveDirectoryAccessRule($sid, 'ExtendedRight', 'Allow')
$acl.AddAccessRule($ace)
Set-Acl "AD:\$t" $acl
& $readAsUser

# 4. ACE を除去すると再び読めなくなる（確認後に試験用ユーザーも削除する）
$acl = Get-Acl "AD:\$t"
$acl.RemoveAccessRule($ace) | Out-Null
Set-Acl "AD:\$t" $acl
& $readAsUser
Remove-ADUser -Identity 'conf-target' -Confirm:$false
Remove-ADUser -Identity 'reader01' -Confirm:$false
```

<a id="ch02-screen-verify-02-25" name="ch02-screen-verify-02-25"></a>

![画面2-16 機密ビット 0x80 を持つ unixUserPassword の CONTROL_ACCESS 付与前後における読み取り結果の比較](../images/captures/VERIFY-02-25.png)

**画面2-16**　機密ビット 0x80 を持つ unixUserPassword の CONTROL_ACCESS 付与前後における読み取り結果の比較

[画面2-16](#ch02-screen-verify-02-25)では、`unixUserPassword` の `searchFlags` が `128`（`0x80`）であり、この値が実行時のアクセス検査にも反映されていることが分かります。`[1]` では管理者から格納済みの値が返りますが、`[2]` では一般ユーザーが通常の `READ_PROPERTY` 権限を持っていても `CONTROL_ACCESS` がないため `(nothing)` となり値が返りません。`[3]` で対象オブジェクトに `ExtendedRight`（`CONTROL_ACCESS`）の許可 ACE を追加すると、同じ一般ユーザーから格納済みの値が読み取れるようになります。`[4]` でその ACE を除去すると即座に `(nothing)` へ戻るため、機密ビット `0x80` を持つ属性は `READ_PROPERTY` と `CONTROL_ACCESS` の両方がそろったときにだけ値が返る仕組みが確認できます。

| 段階 | 実行主体と `CONTROL_ACCESS`（`ExtendedRight`）の有無 | `unixUserPassword` の読み取り結果 |
| --- | --- | --- |
| `[1]` 管理者 | 管理者（権限あり） | 値が返る |
| `[2]` 一般ユーザー（付与前） | なし（`READ_PROPERTY` のみ） | `(nothing)`（値が省略される） |
| `[3]` 一般ユーザー（付与後） | あり（`ExtendedRight` の許可 ACE を付与） | 値が返る |
| `[4]` 一般ユーザー（除去後） | なし（ACE を除去） | `(nothing)`（再び省略される） |

機密属性の読み取りのアクセスチェックは、検索フィルターの評価にもかかります（[2.6.2節](#ch02-access-control-5c48bf9)）。Windows Server 2025 の DC で、`unixUserPassword` に試験用の値を入れたユーザーを、値の一致（`(unixUserPassword=<値>)`）と値の存在（`(unixUserPassword=*)`）の LDAP フィルターで検索し、上と同じ4つの段階で件数を比べると、次のとおりでした。名前（`sAMAccountName`）だけのフィルターは、一般ユーザーのどの段階でも 1件を返します。

| 段階 | 値の一致のフィルター | 値の存在のフィルター | 名前だけのフィルター |
| --- | --- | --- | --- |
| `[1]` 管理者 | 1件 | 1件 | ― |
| `[2]` 一般ユーザー（付与前） | 0件 | 0件 | 1件 |
| `[3]` 一般ユーザー（付与後） | 1件 | 1件 | 1件 |
| `[4]` 一般ユーザー（除去後） | 0件 | 0件 | 1件 |

`CONTROL_ACCESS` を持たない利用者が機密属性を条件にすると、オブジェクトそのものは読めても、その条件は一致しないものとして評価され、検索の結果から外れます。そのため、値の一致と存在のフィルターでは、値を読めない利用者が件数の違いから値の有無を読み取ることはできません。

<a id="ch02-observe-class-definitions" name="ch02-observe-class-definitions"></a>

### 4.5 クラスの継承と検索範囲を確認する

クラスの継承関係（`subClassOf`）、配置できる親、`objectClass` と `objectCategory` による検索結果の違い、および動的補助クラスの付与・削除条件（[2.4節](#ch02-class-definitions)）を確認します。

<a id="ch02-screen-verify-02-04-a-section" name="ch02-screen-verify-02-04-a-section"></a>

#### 4.5.1 computer クラスの上位クラスと配置先の親（Relationship タブ）

[2.4.2節](#ch02-class-definitions-164f4ed)で整理した継承と配置の違いを確かめるため、Active Directory スキーマスナップインと PowerShell の両方で、`computer`・`user`・`person` クラスの継承関係（`subClassOf`）と配置可能な親（`possSuperiors`・`systemPossSuperiors`）を確認します。まずスキーマスナップインを開きます。

```powershell
mmc.exe
```

<a id="ch02-screen-verify-02-04-a" name="ch02-screen-verify-02-04-a"></a>

![画面2-17a computer クラスの上位クラスと配置先の親（Relationship タブ）](../images/captures/VERIFY-02-04-a.png)

**画面2-17a**　computer クラスの上位クラスと配置先の親（Relationship タブ）

<a id="ch02-screen-verify-02-04-b" name="ch02-screen-verify-02-04-b"></a>

![画面2-17b user クラスの上位クラスと配置先の親（Relationship タブ）](../images/captures/VERIFY-02-04-b.png)

**画面2-17b**　user クラスの上位クラスと配置先の親（Relationship タブ）

Active Directory スキーマスナップインの「Classes」でクラスのプロパティを開き、「Relationship」タブを選んだ表示が[画面2-17a](#ch02-screen-verify-02-04-a)（`computer`）と[画面2-17b](#ch02-screen-verify-02-04-b)（`user`）です。`computer` の Parent Class は `user`、Auxiliary Classes は `ipHost`、Possible Superior は `container`、`domainDNS`、`organizationalUnit` で、配置先に `user` は含まれません。継承元であっても配置先には含まれないため、型の継承関係とディレクトリ上の配置関係が別であることが確認できます。`user` の Parent Class は `organizationalPerson` で、Possible Superior は `builtinDomain`、`domainDNS`、`organizationalUnit` であり、[画面2-1](#ch02-screen-verify-02-01-a1)の `systemPossSuperiors` と同じ 3件が表示されています。

続いて、`computer`、`user`、`person` の 3クラスについて `subClassOf`、`possSuperiors`、`systemPossSuperiors` を PowerShell で並べて確認します。

```powershell
$S = (Get-ADRootDSE).schemaNamingContext
'CN=Computer','CN=User','CN=Person' | ForEach-Object {
    Get-ADObject "$_,$S" -Properties lDAPDisplayName,subClassOf,possSuperiors,systemPossSuperiors |
        Format-List lDAPDisplayName,subClassOf,possSuperiors,systemPossSuperiors
}
```

<a id="ch02-screen-verify-02-04-c" name="ch02-screen-verify-02-04-c"></a>

![画面2-17c computer、user、person クラスの subClassOf と配置先（PowerShell）](../images/captures/VERIFY-02-04-c.png)

**画面2-17c**　computer、user、person クラスの subClassOf と配置先（PowerShell）

[画面2-17c](#ch02-screen-verify-02-04-c)では、3つのクラスのいずれも `possSuperiors` は空（`{}`）で、システム定義の配置先が `systemPossSuperiors` に入っています。`computer`（`subClassOf : user`）は自身の `systemPossSuperiors` に `{container, organizationalUnit, domainDNS}` を直接持ちます。これに対し、`user`（`subClassOf : organizationalPerson`）自身の `systemPossSuperiors` は `{builtinDomain, organizationalUnit, domainDNS}` であり、`container` が含まれません。それでもユーザーを既定の `CN=Users`（`container` クラス）に配置できるのは、継承元である `person`（`subClassOf : top`）の `systemPossSuperiors` に `{organizationalUnit, container}` が含まれており、配置可能な親は継承元の構造クラス・抽象クラスの定義も合わせて合成されるためです[[7]](#ch02-ref-7)[[25]](#ch02-ref-25)。

古い X.500 由来の「88 クラス」は構造・抽象・補助という現在の分類とは別の歴史的なカテゴリで、`objectClassCategory` では `0` で表されます（[画面2-17a](#ch02-screen-verify-02-04-a)の左ペイン一覧で Type 列が「Type 88」のクラスが該当します）。また、Category 1／Category 2 は Windows に付属するベーススキーマの定義（`systemFlags` に `0x10` を持つ）か後から追加された拡張の定義かを分ける分類であり、変更できる範囲の制限に関係します[[8]](#ch02-ref-8)。どちらも「カテゴリ」と呼ばれますが、`objectClassCategory` の値とは意味が異なります。

<a id="ch02-screen-verify-02-06-section" name="ch02-screen-verify-02-06-section"></a>

#### 4.5.2 (objectClass=user)は computer も返す

[2.4.5節](#ch02-class-definitions-bbbf50f)の検索フィルターの挙動を確かめるため、`objectClass` だけで絞り込んだときと、`objectCategory` を組み合わせたときに返るオブジェクトの違い、およびコンピューターオブジェクトが持つ多値の `objectClass` を比較します。

```powershell
Get-ADObject -Server dc01.ad.example.com -LDAPFilter '(objectClass=user)' | Sort-Object ObjectClass, Name | Format-Table Name, ObjectClass -AutoSize
Get-ADObject -Server dc01.ad.example.com -LDAPFilter '(&(objectCategory=person)(objectClass=user))' | Sort-Object Name | Format-Table Name, ObjectClass -AutoSize
Get-ADObject -Server dc01.ad.example.com -LDAPFilter '(objectCategory=computer)' | Sort-Object Name | Format-Table Name, ObjectClass -AutoSize
$e = [adsi]('LDAP://dc01.ad.example.com/' + (Get-ADComputer srv01).DistinguishedName)
$e.Properties['objectClass']; $e.Properties['objectCategory']
```

<a id="ch02-screen-verify-02-06" name="ch02-screen-verify-02-06"></a>

![画面2-18 (objectClass=user)は computer も返す](../images/captures/VERIFY-02-06.png)

**画面2-18**　(objectClass=user)は computer も返す

[画面2-18](#ch02-screen-verify-02-06)では、1つ目の `(objectClass=user)` で `Administrator` などのユーザー 11件と並んで、`DC01`、`DC02`、`SRV01` を含むコンピューター 11件が返っています。2つ目の `(&(objectCategory=person)(objectClass=user))` ではユーザーの 11件だけに、3つ目の `(objectCategory=computer)` ではコンピューターの 11件だけに絞られます（件数は環境によって異なります）。表の `ObjectClass` 列には最も派生したクラス名しか表示されないため、下段の 4つ目のコマンドでは ADSI（`[adsi]`）で `SRV01` を照会して `objectClass` の全要素を表示しています。`top`、`person`、`organizationalPerson`、`user`、`computer` の 5つが並び、`objectCategory` は `CN=Computer,CN=Schema,…` という単一値です。`computer` は `user` を継承するため `objectClass` に `user` を含み、`(objectClass=user)` だけでは人間のユーザーのみに絞れないことが確認できます。

<a id="ch02-observe-dynamic-auxclass" name="ch02-observe-dynamic-auxclass"></a>

#### 4.5.3 動的補助クラスの付与と削除条件を確認する

[2.4.3節](#ch02-class-definitions-2d471cb)の動的補助クラスの仕組みを確かめます。[4.1節](#ch02-ho-tools)で作った試験用 OU に 2人のユーザーを作成し、特定のユーザー 1人だけに動的補助クラス（`ipHost`）を付与します。確認するのは、付与したユーザーだけが補助属性（`ipHostNumber`）を持てて同じ `user` クラスの別ユーザーでは拒否されること、および属性値が残ったままでは補助クラスを外せず、値を消した後に外せることです。ユーザーを作成・削除できる権限が必要な状態変更操作であり、確認後は作成したユーザーを削除して元に戻します。

```powershell
# dc01 上で実行する（別端末から実行する場合は各コマンドに -Server dc01.ad.example.com を付ける）
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADUser -Name aux-a -SamAccountName aux-a -Path $ou
New-ADUser -Name aux-b -SamAccountName aux-b -Path $ou
try { Set-ADUser aux-a -Add @{ipHostNumber='10.0.0.1'} } catch { '[before aux] ' + $_.Exception.Message }
Set-ADUser aux-a -Add @{objectClass='ipHost'}; Set-ADUser aux-a -Add @{ipHostNumber='10.0.0.1'}
try { Set-ADUser aux-b -Add @{ipHostNumber='10.0.0.2'} } catch { '[aux-b still rejected] ' + $_.Exception.Message }
Get-ADObject (Get-ADUser aux-a).DistinguishedName -Properties objectClass,ipHostNumber | Format-List objectClass,ipHostNumber
try { Set-ADUser aux-a -Remove @{objectClass='ipHost'} } catch { '[remove with value] ' + $_.Exception.Message }
Set-ADUser aux-a -Clear ipHostNumber; Set-ADUser aux-a -Remove @{objectClass='ipHost'}; 'removed aux class OK'
Remove-ADUser -Identity aux-a -Confirm:$false
Remove-ADUser -Identity aux-b -Confirm:$false
```

<a id="ch02-screen-verify-02-18" name="ch02-screen-verify-02-18"></a>

![画面2-19 動的補助クラス ipHost の付与・他ユーザーとの差・削除条件](../images/captures/VERIFY-02-18.png)

**画面2-19**　動的補助クラス ipHost の付与・他ユーザーとの差・削除条件

[画面2-19](#ch02-screen-verify-02-18)では、追加前に拒否された `ipHostNumber` が、`objectClass` へ `ipHost` を追加した `aux-a` にだけ書き込めるようになり、同じ OU の `aux-b` では引き続き `not legal for its class` で拒否されます。`Get-ADObject` の表示は単一値の `ObjectClass` プロパティを優先するため `user` のままですが、AD 側の多値 `objectClass` には `ipHost` が入っています。さらに、`ipHostNumber` に値が残った状態では `-Remove @{objectClass='ipHost'}` が拒否され、`-Clear ipHostNumber` で値を消した後に補助クラスの削除が通ります。

動的補助クラス（`ipHost`）の追加前後と削除時の動作をまとめます。

| `objectClass` と属性値の状態 | `ipHostNumber` の書き込み | `ipHost` の削除（`-Remove`） |
|---|---|---|
| 追加前（OFF：`user` のみ） | `not legal for its class` で拒否 | 対象なし |
| 追加後（ON：`ipHost` を追加、値あり） | 成功（追加した `aux-a` のみ、別ユーザー `aux-b` は拒否） | 値が残っているため拒否 |
| 値を消去後（`-Clear ipHostNumber`） | — | 成功し、元の `user` だけの状態に戻る |

<a id="ch02-observe-validation" name="ch02-observe-validation"></a>

### 4.6 作成や変更の制約を確認する

オブジェクトの作成・変更時に DSA が行う構造規則と内容規則の検証（[2.5節](#ch02-validation)）を、許されない親への OU 作成と、各種の違反に対するエラー分類で確認します。

<a id="ch02-screen-verify-02-11-section" name="ch02-screen-verify-02-11-section"></a>

#### 4.6.1 配置が許されない親の下への OU の作成は管理者でも拒否される

[2.5.2節](#ch02-validation-4c00d57)で説明した Add 拒否の原因切り分けを確認するため、[4.1節](#ch02-ho-tools)で作った試験用 OU（`OU=Tests`）の下と `CN=Users` コンテナーの下にそれぞれ子 OU を作ろうとし、配置先の親の規則（`possSuperiors`／`systemPossSuperiors`）による拒否を比べます。OU を作成・削除できる権限が必要な状態変更操作であり、確認後は作成した `OU=Regional` を削除して元に戻します。

```powershell
# dc01 上で実行する（別端末から実行する場合は各コマンドに -Server dc01.ad.example.com を付ける）
Import-Module ActiveDirectory
New-ADOrganizationalUnit -Name Regional -Path 'OU=Tests,DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion:$false
# 以下 1 行は親クラス制約によるエラーを確認するための意図的な失敗例（作成されない）
New-ADOrganizationalUnit -Name Regional2 -Path 'CN=Users,DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion:$false
Get-ADObject -Identity 'CN=Users,DC=ad,DC=example,DC=com' | Format-List Name, ObjectClass
$S = (Get-ADRootDSE).schemaNamingContext
Get-ADObject -Identity ('CN=Organizational-Unit,' + $S) -Properties possSuperiors, systemPossSuperiors |
    Format-List possSuperiors, systemPossSuperiors
Get-ADOrganizationalUnit -Filter { Name -like 'Regional*' } | Select-Object Name, DistinguishedName
Remove-ADOrganizationalUnit -Identity 'OU=Regional,OU=Tests,DC=ad,DC=example,DC=com' -Confirm:$false
```

<a id="ch02-screen-verify-02-11" name="ch02-screen-verify-02-11"></a>

![画面2-20 配置が許されない親の下への OU の作成は管理者でも拒否される](../images/captures/VERIFY-02-11.png)

**画面2-20**　配置が許されない親の下への OU の作成は管理者でも拒否される

[画面2-20](#ch02-screen-verify-02-11)では、既存の OU の下に `Regional` を作る操作は出力なしで成功する一方、`CN=Users` を `-Path` に指定した `Regional2` は `The object cannot be added because the parent is not on the list of possible superiors`（`ActiveDirectoryServer:8345`）で拒否されます。`CN=Users` の `ObjectClass` は `container` であり、`organizationalUnit` の `possSuperiors` は `{}`（空）、`systemPossSuperiors` は `{country, organization, organizationalUnit, domainDNS}` となっていて、`container` はどちらの一覧にも含まれていません。配置できる親がすべて system 側に入っているため、`possSuperiors` だけを見ると配置先が空のように見えます。両方を並べて確認する必要があるのはこのためです。続く `Get-ADOrganizationalUnit` の結果では `Regional` だけが見つかり、拒否された `Regional2` は作成されませんでした。これは権限不足ではなく構造規則による拒否であり、Domain Admins であっても許された親の下にしか作成できません。

<a id="ch02-observe-content-rules" name="ch02-observe-content-rules"></a>

#### 4.6.2 内容規則違反とシステム生成属性を確認する

[2.5.1節](#ch02-validation-3f02aac)と[2.5.2節](#ch02-validation-4c00d57)で整理した内容規則の検証を確かめます。[4.1節](#ch02-ho-tools)で作った試験用 OU に検証用ユーザーを作成し、必須属性の欠落・クラスに許されない属性・system-only 属性や計算属性および back リンクへの直接書き込み・未定義クラスの作成がそれぞれ別のエラーで拒否されることと、`sAMAccountName` を省略した `user` 作成時に値が自動生成されることを確認します。ユーザーを作成・削除できる権限が必要な状態変更操作であり、確認後は作成したオブジェクトを削除して元に戻します。

```powershell
# dc01 上で実行する（別端末から実行する場合は各コマンドに -Server dc01.ad.example.com を付ける）
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADUser -Name schema01 -SamAccountName schema01 -Path $ou
try { New-ADObject -Type printQueue -Name pq01 -Path $ou } catch { '[1 missing mustContain] ' + $_.Exception.Message }
try { Set-ADUser schema01 -Add @{printerName='x'} } catch { '[2 disallowed attr] ' + $_.Exception.Message }
try { Set-ADUser schema01 -Replace @{whenCreated='20260101000000.0Z'} } catch { '[3a systemOnly] ' + $_.Exception.Message }
try { Set-ADUser schema01 -Replace @{canonicalName='x'} } catch { '[3b constructed] ' + $_.Exception.Message }
try { Set-ADUser schema01 -Add @{memberOf=(Get-ADGroup 'Domain Users').DistinguishedName} } catch { '[4 backlink] ' + $_.Exception.Message }
try { New-ADObject -Type noSuchClass01 -Name x -Path $ou } catch { '[5 undefined class] ' + $_.Exception.Message }
New-ADObject -Type user -Name gen01 -Path $ou; Get-ADUser -Filter 'Name -eq "gen01"' | Format-List Name,SamAccountName
Remove-ADUser -Identity schema01 -Confirm:$false
Remove-ADObject -Identity "CN=gen01,$ou" -Confirm:$false
```

<a id="ch02-screen-verify-02-15" name="ch02-screen-verify-02-15"></a>

![画面2-21 内容規則違反のエラー分類と sAMAccountName の自動生成](../images/captures/VERIFY-02-15.png)

**画面2-21**　内容規則違反のエラー分類と sAMAccountName の自動生成

[画面2-21](#ch02-screen-verify-02-15)では、同じ書き込み失敗でも原因の層ごとにエラー文言が分かれます。必須属性を欠いた `printQueue` 作成は `A required attribute is missing`、`user` に許されない `printerName` の追加は `not legal for its class`、未定義クラスは `The parameter is incorrect` という拒否結果です。また、`whenCreated` には `owned by the system`、`canonicalName` には `Modification of a constructed attribute is not allowed`、`memberOf` には `owned by the Security Accounts Manager (SAM)` が返ります。一方、`sAMAccountName` を渡さずに `New-ADObject -Type user` で作成した `gen01` は作成が通り、サーバー側で `$QB1000-4CLG91R8P8FL` のような一意の値が自動生成されます。

<a id="ch02-observe-schema-cache-repl" name="ch02-observe-schema-cache-repl"></a>

### 4.7 スキーマ拡張のキャッシュ反映と複製前後の DC 間差を確認する

[3.1.1節](#ch02-update-and-cache-0a6cf3d)と[3.1.2節](#ch02-update-and-cache-6c3017f)のキャッシュ反映と複製の違いを確かめます。検証用の別フォレスト（`contoso.net`）で 2台目の DC（`fdc02`）の受信複製を一時停止したうえで、スキーママスター（`fdc01`）に新しい属性と補助クラスを追加します。確認するのは、`schemaUpdateNow` 後の書き込み成功、複製前の `fdc02` での失敗、および受信複製再開・同期後に定義が届く過程です。`Schema Admins` と DC 管理者権限が必要であり、スキーマ拡張はフォレスト全体に対して取り消せない変更となるため、検証用の別フォレストでのみ実施してください。受信複製の停止フラグは確認直後に `-DISABLE_INBOUND_REPL` で解除して元に戻します。ここで作成した試験用 OU とユーザーは、次の[4.8.2節](#ch02-observe-schema-defunct-rules)の末尾で削除します。次は確認コマンドの例です。

```powershell
# 隔離フォレスト contoso.net のスキーママスター（fdc01）上で実行する
$sch = (Get-ADRootDSE).schemaNamingContext; $base = 'DC=contoso,DC=net'
New-ADOrganizationalUnit -Name SchemaTests -Path $base -ProtectedFromAccidentalDeletion:$false; $ou = "OU=SchemaTests,$base"
New-ADUser -Name sch-u1 -SamAccountName sch-u1 -Path $ou; repadmin /syncall fdc01 /AdeP | Out-Null
repadmin /options fdc02 +DISABLE_INBOUND_REPL | Select-String 'Current|New'
New-ADObject -Name 'example-CacheAttr' -Type attributeSchema -Path $sch -OtherAttributes @{lDAPDisplayName='exampleCacheAttr'; attributeID='1.3.6.1.4.1.32473.1.2'; attributeSyntax='2.5.5.12'; oMSyntax=64; isSingleValued=$true; schemaIDGUID=([guid]::NewGuid().ToByteArray())}
New-ADObject -Name 'example-CacheAux' -Type classSchema -Path $sch -OtherAttributes @{lDAPDisplayName='exampleCacheAux'; governsID='1.3.6.1.4.1.32473.2.2'; objectClassCategory=3; subClassOf='top'; mayContain=@('1.3.6.1.4.1.32473.1.2'); schemaIDGUID=([guid]::NewGuid().ToByteArray())}
$r = [ADSI]'LDAP://fdc01/RootDSE'; $r.Put('schemaUpdateNow',1); $r.SetInfo()
Set-ADUser sch-u1 -Server fdc01 -Add @{objectClass='exampleCacheAux'}; Set-ADUser sch-u1 -Server fdc01 -Replace @{exampleCacheAttr='ok-on-fdc01'}
"fdc01 write OK: $((Get-ADUser sch-u1 -Server fdc01 -Properties exampleCacheAttr).exampleCacheAttr)"
$f2 = Get-ADObject -Server fdc02 -SearchBase $sch -LDAPFilter '(lDAPDisplayName=exampleCacheAttr)' -ErrorAction SilentlyContinue
"fdc02 before repl found: $(@($f2).Count)"
try { Set-ADUser sch-u1 -Server fdc02 -Add @{objectClass='exampleCacheAux'} } catch { '[fdc02 before repl] ' + $_.Exception.Message }
repadmin /options fdc02 -DISABLE_INBOUND_REPL | Select-String 'Current|New'; repadmin /syncall fdc01 /AdeP | Out-Null
$f2b = Get-ADObject -Server fdc02 -SearchBase $sch -LDAPFilter '(lDAPDisplayName=exampleCacheAttr)'
"fdc02 after repl found: $(@($f2b).Count)"
```

<a id="ch02-screen-verify-02-19" name="ch02-screen-verify-02-19"></a>

![画面2-22 スキーマ拡張・schemaUpdateNow 後の FDC01 成功と複製前 FDC02 失敗・同期後到着](../images/captures/VERIFY-02-19.png)

**画面2-22**　スキーマ拡張・schemaUpdateNow 後の FDC01 成功と複製前 FDC02 失敗・同期後到着

[画面2-22](#ch02-screen-verify-02-19)では、`FDC01` で `schemaUpdateNow` を実行すると直ちに新しい補助クラスと属性の書き込みが成功する一方、受信複製を止めている `FDC02` では定義が `0` 件で同じ書き込みが `The parameter is incorrect` となります。`schemaUpdateNow` は複製の代わりにはならず、`-DISABLE_INBOUND_REPL` を解除して同期した後に初めて `FDC02` でも定義が `1` 件確認できます。

受信複製を停止した場合と、再開した場合の、DC 間の動作の違いは次のとおりです。

| 対象 DC と複製の状態 | スキーマ定義の検索結果 | 新しい補助クラス・属性の書き込み |
|---|---|---|
| `FDC01`（スキーママスター・`schemaUpdateNow` 後） | `1` 件見つかる | 成功（`ok-on-fdc01` が保存される） |
| `FDC02`（受信複製を停止中：`+DISABLE_INBOUND_REPL`） | `0` 件（未到着） | `The parameter is incorrect` で失敗 |
| `FDC02`（受信複製を再開・同期後：`-DISABLE_INBOUND_REPL`） | `1` 件見つかる | 定義が届き、キャッシュ反映後に利用可能になる |

<a id="ch02-observe-change-constraints" name="ch02-observe-change-constraints"></a>

### 4.8 無効化と変更の制約を確認する

追加したスキーマ定義を物理削除できない制約と、変更できない項目および無効化（`isDefunct`）前後の動作（[3.2節](#ch02-change-constraints)）を、隔離した検証用フォレストで確認します。

<a id="ch02-screen-verify-02-08-section" name="ch02-screen-verify-02-08-section"></a>

#### 4.8.1 defunct にした属性定義は削除できずに残る

[3.2.2節](#ch02-change-constraints-1fcd227)の削除不可の制約を確かめるため、検証用の別フォレスト（`contoso.net`）のスキーママスター上で `Schema Admins` のメンバーとしてテスト用の属性定義を追加し、`isDefunct` を `True` にしたあとでも `Remove-ADObject` による物理削除が拒否されることを確認します。スキーマへの定義追加はフォレストから永久に削除できない不可逆な変更であるため、隔離された検証用の別フォレストでのみ実行してください。次は確認コマンドの例です。

```powershell
# 隔離フォレスト contoso.net のスキーママスター（fdc01）上で実行する
whoami /groups | Select-String 'Schema Admins|Enterprise Admins'
$S = (Get-ADRootDSE).schemaNamingContext; $D = 'CN=example-TestAttr1,' + $S
$A = @{lDAPDisplayName='exampleTestAttr1'; attributeID='1.3.6.1.4.1.32473.1.1'; attributeSyntax='2.5.5.12'; oMSyntax=64; isSingleValued=$true}
New-ADObject -Name example-TestAttr1 -Type attributeSchema -Path $S -OtherAttributes $A
Get-ADObject $D -Properties isDefunct | Format-List Name, isDefunct
Set-ADObject $D -Replace @{isDefunct=$true}
Get-ADObject $D -Properties isDefunct | Format-List Name, isDefunct
Remove-ADObject $D -Confirm:$false; Get-ADObject $D -Properties isDefunct | Format-List Name, isDefunct
```

<a id="ch02-screen-verify-02-08" name="ch02-screen-verify-02-08"></a>

![画面2-23 defunct にした属性定義は削除できずに残る](../images/captures/VERIFY-02-08.png)

**画面2-23**　defunct にした属性定義は削除できずに残る

[画面2-23](#ch02-screen-verify-02-08)の冒頭の `whoami /groups` は、実行しているアカウントのトークンで `Schema Admins` と `Enterprise Admins` が有効になっていることを示します。`New-ADObject` でテスト用の属性定義（OID は文書例示用の `1.3.6.1.4.1.32473.1.1`）を作成すると、作成直後の `isDefunct` は空で、`Set-ADObject` で `$true` に変更すると `isDefunct : True` になります。しかし続く `Remove-ADObject` は、`Schema Admins` に属していても `Remove-ADObject : Access is denied`（`PermissionDenied`、`UnauthorizedAccessException`）で拒否され、直後の `Get-ADObject` でも定義オブジェクトが `isDefunct : True` のまま残っています。無効化（defunct）は物理削除ではなく、定義を残したまま新規の利用を止める状態であり、一度追加したスキーマ定義自体は削除できないことが確認できます[[18]](#ch02-ref-18)。

<a id="ch02-observe-schema-defunct-rules" name="ch02-observe-schema-defunct-rules"></a>

#### 4.8.2 変更できないスキーマ項目と defunct 前後の制約を確認する

[3.2.1節](#ch02-change-constraints-113646e)〜[3.2.3節](#ch02-change-constraints-b180999)で整理した変更制約と無効化の手順を確かめます。[4.7節](#ch02-observe-schema-cache-repl)で検証用の別フォレスト（`contoso.net`）に作成したクラス・属性・試験用ユーザーを使い、既存クラスへの `mustContain` 追加、属性の `attributeSyntax` 変更、使用中の属性の `isDefunct` 化がいずれも拒否されることと、`mayContain` から外して `isDefunct=$true` にした後の挙動を確認します。`Schema Admins` 権限が必要な状態変更操作であり、確認後はユーザーと試験用 OU を削除して片付けます。次は確認コマンドの例です。

```powershell
# 隔離フォレスト contoso.net のスキーママスター（fdc01）上で実行する（4.7節で作成した定義と試験用 OU を使用）
$sch = (Get-ADRootDSE).schemaNamingContext; $ou = 'OU=SchemaTests,DC=contoso,DC=net'
$attr = Get-ADObject -SearchBase $sch -LDAPFilter '(lDAPDisplayName=exampleCacheAttr)'
$cls = Get-ADObject -SearchBase $sch -LDAPFilter '(lDAPDisplayName=exampleCacheAux)'
try { Set-ADObject $cls.DistinguishedName -Add @{mustContain='exampleCacheAttr'} } catch { '[1 add mustContain] ' + $_.Exception.Message }
try { Set-ADObject $attr.DistinguishedName -Replace @{attributeSyntax='2.5.5.4'} } catch { '[2 change syntax] ' + $_.Exception.Message }
try { Set-ADObject $attr.DistinguishedName -Replace @{isDefunct=$true} } catch { '[3 defunct while in class] ' + $_.Exception.Message }
Set-ADObject $cls.DistinguishedName -Remove @{mayContain='exampleCacheAttr'}
Set-ADObject $attr.DistinguishedName -Replace @{isDefunct=$true}
$r = [ADSI]'LDAP://fdc01/RootDSE'; $r.Put('schemaUpdateNow',1); $r.SetInfo()
try { Set-ADUser sch-u1 -Replace @{exampleCacheAttr='after-defunct'} } catch { '[4 write defunct attr] ' + $_.Exception.Message }
"[5 search defunct attr] found=$((Get-ADUser -SearchBase $ou -LDAPFilter '(exampleCacheAttr=ok-on-fdc01)' -Properties exampleCacheAttr).SamAccountName)"
try { Set-ADUser sch-u1 -Clear exampleCacheAttr } catch { '[6 clear defunct attr] ' + $_.Exception.Message }
Remove-ADUser -Identity sch-u1 -Confirm:$false
Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false
```

<a id="ch02-screen-verify-02-20" name="ch02-screen-verify-02-20"></a>

![画面2-24 mustContain 追加・構文変更・使用中 defunct の拒否と defunct 後の書き込み拒否](../images/captures/VERIFY-02-20.png)

**画面2-24**　mustContain 追加・構文変更・使用中 defunct の拒否と defunct 後の書き込み拒否

[画面2-24](#ch02-screen-verify-02-20)では、`mustContain` の追加、`attributeSyntax` の変更（`owned by the system`）、およびクラスが `mayContain` で参照している間の `isDefunct=$true`（`attribute is used in may-contain`）がいずれも拒否されています。`mayContain` から外したうえで `isDefunct=$true` と `schemaUpdateNow` を実行すると、以後の新規書き込み（`[4 write defunct attr]`）は拒否されます。さらに、フォレスト機能レベルが Windows Server 2003 以降の環境では無効化した属性の読み取りと Modify が DSA 側で制限されます（3.2.3節）。そのため、無効属性を条件にした検索（`[5 search defunct attr]`）は例外にはならないものの一致 0件（`found=`）となり、続く `-Clear` による属性削除は `The parameter is incorrect`（`ERROR_INVALID_PARAMETER`）で拒否されています[[41]](#ch02-ref-41)[[42]](#ch02-ref-42)。Win32 資料[[18]](#ch02-ref-18)にある検索・属性全体削除の記述は機能レベル Windows 2000 時点の動作です。既存の属性値の清掃は、定義を defunct にする前に通常の Modify で済ませておく必要があります。

属性定義の `isDefunct` が未設定（有効：OFF）のときと `True`（無効化：ON）にした後の動作の違いは、次の表のとおりです。

| `isDefunct` の状態 | 新規書き込み | 既存値の検索・消去（FFL 2003 以降） | 定義の物理削除（`Remove-ADObject`） |
|---|---|---|---|
| 未設定 / `False`（有効） | クラスの `mayContain` などに含まれていれば成功 | 通常の LDAP・PowerShell で検索・消去できる | 拒否（`Access is denied`） |
| `True`（無効化・キャッシュ更新後） | 拒否される | 無効属性の条件検索は 0件（`found=`）となり、値の消去（Modify）は `The parameter is incorrect` で拒否される | 拒否（`Access is denied` で残る） |

<a id="ch02-diagnosis" name="ch02-diagnosis"></a>

### 4.9 スキーマの読み取り結果と診断箇所を確認する

スキーマの定義は通常の LDAP 読み取りで取得できるため（[2.1.1節](#ch02-schema-purpose-6c9d808)）、スキーマが関係する障害は、稼働中のフォレストから定義を読み出して期待値と比べることで切り分けます。

<a id="ch02-diagnosis-0a0c4fc" name="ch02-diagnosis-0a0c4fc"></a>

#### 4.9.1 スキーマの定義を一覧にして読む

ActiveDirectory モジュールの読み取り用 cmdlet を使うと、スキーマ NC の属性定義・クラス定義・インデックス設定を状態を変えずに一覧で取得できます。属性定義を読む部分を実行した結果の例は、後の[画面2-25](#ch02-screen-verify-02-09)に示します。実行にはリモートサーバー管理ツール（RSAT）の Active Directory モジュール、スキーマを照会する権限、明示した DC への接続が必要です。この一覧を使うと、クラス、属性、任意機能の定義の違いを比べられます。[[19]](#ch02-ref-19)

```powershell
Import-Module ActiveDirectory
$Server = 'dc01.ad.example.com'
$Root = Get-ADRootDSE -Server $Server
$SchemaBase = $Root.schemaNamingContext

Get-ADObject -Server $Server -Identity $SchemaBase `
    -Properties objectVersion, fSMORoleOwner |
    Select-Object DistinguishedName, objectVersion, fSMORoleOwner

$AttributeProperties = @(
    'lDAPDisplayName', 'attributeID', 'schemaIDGUID',
    'attributeSecurityGUID', 'attributeSyntax', 'oMSyntax',
    'oMObjectClass', 'isSingleValued', 'rangeLower', 'rangeUpper',
    'searchFlags', 'systemFlags', 'systemOnly', 'linkID',
    'isMemberOfPartialAttributeSet', 'isDefunct'
)
Get-ADObject -Server $Server -SearchBase $SchemaBase `
    -SearchScope OneLevel -LDAPFilter '(objectClass=attributeSchema)' `
    -Properties $AttributeProperties |
    Select-Object DistinguishedName, lDAPDisplayName, attributeID,
        schemaIDGUID, attributeSecurityGUID, attributeSyntax,
        oMSyntax, oMObjectClass, isSingleValued, rangeLower, rangeUpper,
        searchFlags, systemFlags, systemOnly, linkID,
        isMemberOfPartialAttributeSet, isDefunct

$ClassProperties = @(
    'lDAPDisplayName', 'governsID', 'schemaIDGUID', 'subClassOf',
    'objectClassCategory', 'mustContain', 'systemMustContain',
    'mayContain', 'systemMayContain', 'auxiliaryClass',
    'systemAuxiliaryClass', 'possSuperiors', 'systemPossSuperiors',
    'rDNAttID', 'defaultObjectCategory', 'defaultSecurityDescriptor',
    'defaultHidingValue', 'isDefunct'
)
Get-ADObject -Server $Server -SearchBase $SchemaBase `
    -SearchScope OneLevel -LDAPFilter '(objectClass=classSchema)' `
    -Properties $ClassProperties |
    Select-Object DistinguishedName, lDAPDisplayName, governsID,
        schemaIDGUID, subClassOf, objectClassCategory,
        mustContain, systemMustContain, mayContain, systemMayContain,
        auxiliaryClass, systemAuxiliaryClass,
        possSuperiors, systemPossSuperiors, rDNAttID,
        defaultObjectCategory, defaultHidingValue, isDefunct

Get-ADOptionalFeature -Server $Server -Filter * |
    Select-Object Name, FeatureGUID, RequiredDomainMode,
        RequiredForestMode, EnabledScopes
```

属性を絞って結果を確認するには、次のように実行します。1行目は `telephoneNumber`、`sAMAccountName`、`member`、`pwdLastSet` の 4つの属性定義の主な項目を表にし、2行目は `schemaIDGUID` を `[guid]` に変換して表示します。

```powershell
Get-ADObject -Server $Server -SearchBase $SchemaBase -SearchScope OneLevel -LDAPFilter '(&(objectClass=attributeSchema)(|(lDAPDisplayName=telephoneNumber)(lDAPDisplayName=sAMAccountName)(lDAPDisplayName=member)(lDAPDisplayName=pwdLastSet)))' -Properties $AttributeProperties | Format-Table lDAPDisplayName, attributeID, attributeSyntax, oMSyntax, isSingleValued -AutoSize
Get-ADObject -Server $Server -SearchBase $SchemaBase -SearchScope OneLevel -LDAPFilter '(&(objectClass=attributeSchema)(|(lDAPDisplayName=telephoneNumber)(lDAPDisplayName=sAMAccountName)(lDAPDisplayName=member)(lDAPDisplayName=pwdLastSet)))' -Properties $AttributeProperties | Format-Table lDAPDisplayName, @{n='schemaIDGUID';e={[guid]$_.schemaIDGUID}} -AutoSize
```

<a id="ch02-screen-verify-02-09" name="ch02-screen-verify-02-09"></a>

![画面2-25 4つの属性定義の構文・単一値と、schemaIDGUID を GUID に変換した値](../images/captures/VERIFY-02-09.png)

**画面2-25**　4つの属性定義の構文・単一値と、schemaIDGUID を GUID に変換した値

上のコードを実行すると、[画面2-25](#ch02-screen-verify-02-09)のように表示されます。1つ目の表を見ると、`attributeSyntax` と `oMSyntax` の組は、`telephoneNumber` と `sAMAccountName` が `2.5.5.12` と `64`、`member` が `2.5.5.1` と `127`、`pwdLastSet` が `2.5.5.16` と `65` で、[2.2.2節](#ch02-attribute-definitions-c7e10c1)の構文の表のとおりです。複数の値を持てる（`isSingleValued` が `False`）のは `member` だけです。`schemaIDGUID` はバイト配列なのでそのまま表示すると先頭の数バイトしか見えませんが、2つ目の表のように `[guid]` に変換すると、`member` の場合は `bf9679c0-0de6-11d0-a285-00aa003049e2` になります。これは属性の定義を識別する GUID であり、個々のオブジェクトが持つ `objectGUID` とは別の値です。

この一覧は直接の定義を読むもので、各クラスの継承をすべて解決した実効の must／may の一覧ではありません。実効の一覧が必要なら、系譜をたどるか抽象スキーマを使い、属性の正式な名前で合成します（[2.4.4節](#ch02-class-definitions-91fd70b)）。また、ACL を作るときに定義の `schemaIDGUID` とオブジェクトの `objectGUID` を取り違えると、ACE は意図した属性やクラスを指さなくなります。最後の `Get-ADOptionalFeature` についても、任意機能が一覧に表示されることはその定義が存在することを示すだけであり、機能が有効かどうかは、`EnabledScopes` に有効化された範囲が入っているかで判断します。

複数の DC のスキーマを比べたいときは、同じスキーマ NC を明示して同じ属性の組を読み、定義ごとに objectGUID、バージョン、複製の状態を対応づけます。比べる前に、多値の値を並べ替え、非複製の属性と計算属性を除きます。読み出した結果をそのままハッシュにして比べると、同じ定義でも DC ごとにハッシュが一致しないことがあるからです。多値属性の値の順序は保証されないので[[4]](#ch02-ref-4)、DC ごとに読み出した順が違うことがあり、表示の変換や、非複製の属性・計算属性の違いも結果に混ざります。それでも違いが残れば、複製の状態を調べます。

<a id="ch02-diagnosis-7f53c32" name="ch02-diagnosis-7f53c32"></a>

#### 4.9.2 症状から原因を調べる

スキーマが関係する主な症状について、仕組みの上で考えられる原因と確かめる項目は次の表のとおりです。定義の一覧取得は[4.9.1節](#ch02-diagnosis-0a0c4fc)、実効クラス定義と内容規則エラーの比較は[2.4.6節](#ch02-observe-effective-schema)・[4.6.2節](#ch02-observe-content-rules)、PAS・機密フラグの確認は[4.4.3節](#ch02-screen-verify-02-07-section)・[4.4.4節](#ch02-observe-rodc-filtered-schema)、複製とキャッシュ反映は[4.7節](#ch02-observe-schema-cache-repl)の手順を使います。

| 症状 | 機構上の原因候補 | 確認するもの |
|---|---|---|
| 未知の属性・クラス（`noSuchAttribute` など） | 定義未導入、別フォレスト、接続先遅延 | rootDSE、定義オブジェクト、複製 |
| オブジェクトクラス違反（`objectClassViolation`） | 必須属性、禁止属性、違法な親、クラス依存 | 実効クラス定義と LDAP 結果 |
| 制約違反（`constraintViolation`） | 構文、値域、単一値、特殊属性の制約 | 属性定義と入力データ |
| アクセス権不足（`insufficientAccessRights`） | 更新先・操作主体・属性特定 ACL の不足 | 所有者、ACL、認証状態 |
| 一部 GC だけ属性がない | PAS、GC 初期化、スキーマ/PAS の伝播 | 接続ポートと対象ドメインのレプリカ |
| 検索が遅くなった | インデックス構築、選択性、I/O、フィルターの変化 | 検索統計、リソース負荷、属性変更履歴 |

症状を調べるときは、どの DC のどの NC を読んだ結果なのかを固定してから比べます。接続先が変わると、複製の遅れや別のフォレストとの違いを、スキーマの違いと取り違えるからです。また、スキーマ NC の `objectVersion` が一致していても、製品の拡張まで同じとは限りません。`objectVersion` は Microsoft のスキーマ更新（Sch91.ldf など）がどこまで適用されたかを示す番号であり、製品が加えた拡張の有無や内容を表すチェックサムではないからです[[10]](#ch02-ref-10)。製品の拡張がそろっているかは、必要なクラス、属性、GUID、フラグ、関連する extended rights を1つずつ読んで確かめます。

スキーママスターのレジストリ値 `Schema Update Allowed` でスキーマの変更を有効にする方法は、Windows 2000 の DC の資料に記載されたものです[[34]](#ch02-ref-34)。現行の環境でスキーマの変更が拒否されたときは、認証、権限、スキーママスター、AD DS の検証、製品の更新処理のどこで止まっているかを調べます。設定を変えて拒否を回避しようとすると、本来の原因（権限の不足や定義の誤りなど）を見逃すので、通常のトラブルシューティングの手段にはしません。

<a id="ch02-diagnosis-4b02f90" name="ch02-diagnosis-4b02f90"></a>

#### 4.9.3 スキーマ定義と複製メタデータの違い

値が期待と違うときに、スキーマの定義を読んでも分からないことがあります。スキーマは、属性が何を保存するかを定めるだけで、あるオブジェクトの属性がいつ、どの DC で変更されたかは記録しません。それを示すのは複製のメタデータです。バージョン、発生元での更新時刻（originating time）、発生元の DSA（originating DSA）、更新シーケンス番号（USN）など（[第11章 2.5節](11-replication-model.md#ch11-conflict)）は、値がレプリカの間でどう追随し、競合がどう解決されたかを調べるための情報であり、属性の OID や構文とは別の層にあります。

複製のメタデータには、属性ごとのメタデータと、リンク属性の値ごとのメタデータの2種類があります。グループからメンバーを1人外した変更は、LVR ではその値1つの削除として記録されますが、非リンクの多値属性を置き換えた変更は、属性全体の1回の更新として記録されます（[第11章 2.6節](11-replication-model.md#ch11-lvr)）。値ごとに記録されるのは `linkID` を持つリンク属性だけなので、属性を多値にしただけでは、値ごとに複製されるようにはなりません。

層ごとの、対象を識別するものと答えが得られる問いは、次の表のとおりです。

| 層 | 主な識別 | 調べる問い |
|---|---|---|
| スキーマ定義 | LDAP 名/OID/schemaIDGUID | どの型・制約・権限対象か |
| 実体 | objectGUID/DN/SID | どのオブジェクトか |
| 属性変更 | バージョン・変更時刻・発生元 DSA・USN | どこでいつ値を更新したか |
| リンク値 | 対象と値ごとの状態 | どの参照が追加・除去されたか |
| ローカル DB | [invocation ID](../GLOSSARY.md#term-invocation-id) など | どの DB 世代の元更新か |

特定オブジェクトの属性ごとの複製メタデータを確認するコマンドの例は次のとおりです（[4.9.1節](#ch02-diagnosis-0a0c4fc)で読んだスキーマ定義とは異なり、個々の実体に対する更新履歴を返します）。

```powershell
# 対象ユーザーの各属性のバージョン・発生元 DSA・更新時刻を確認する例
Get-ADReplicationAttributeMetadata -Object (Get-ADUser sales01).DistinguishedName -Server dc01.ad.example.com |
    Select-Object AttributeName, Version, LastOriginatingChangeTime, LastOriginatingChangeDirectoryServerIdentity |
    Format-Table -AutoSize
```

<a id="ch02-summary" name="ch02-summary"></a>

## まとめ

スキーマは、ディレクトリにどの種類のオブジェクトを作れ、それぞれにどの属性をどの型で持たせられ、どこに置けるかを定める、フォレスト共通の定義です。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 定義と実体はどう分離され、高速に検証されるか | 定義は `classSchema` と `attributeSchema` としてスキーマ NC に保存され全 DC へ複製されます。各 DC の DSA はそれをメモリー上のスキーマキャッシュへ展開して操作を検証し、クライアント向けに抽象スキーマ（`CN=Aggregate`）を公開します | [2.1 スキーマの役割と全体像](#ch02-schema-purpose) |
| 型・値域・参照整合はどの項目で決まるか | 属性定義は `lDAPDisplayName`・OID・`schemaIDGUID`、構文（`attributeSyntax`/`oMSyntax`）、単一/多値、`linkID` を定めます。DN 参照構文の属性は参照先の改名・移動に追随しますが、文字列属性は古い文字列のまま残ります | [2.2 属性の定義](#ch02-attribute-definitions)、[4.3.2 DN 参照と文字列 DN の改名・移動追随を確認する](#ch02-observe-dn-tracking) |
| 検索効率・部分複製・機密保護はどう使い分けるか | インデックス・ANR・機密保護は `searchFlags`、GC の部分属性セット（PAS）への複製は `isMemberOfPartialAttributeSet`、非複製や構築属性は `systemFlags` という別々の項目で制御します | [2.3 属性の検索と複製を決める設定](#ch02-index-and-replication) |
| クラスの継承と拡張はどう組み立てられるか | 構造・抽象・補助クラスの継承元と補助クラスを合成して実効属性が決まります。`computer` は `user` を継承するため `(objectClass=user)` にはコンピューターも含まれ、人間のユーザーに絞るには `objectCategory=person` を組み合わせます | [2.4 クラスの定義](#ch02-class-definitions)、[4.5.2 (objectClass=user)は computer も返す](#ch02-screen-verify-02-06-section) |
| 不正な操作の防止とアクセス制御はどう連携するか | DSA はアクセス制御とは別に構造規則（配置可能な親）と内容規則を検証するため、管理者でも `CN=Users` の下に OU は作れません。また、ACE は `schemaIDGUID` で単一属性を、`attributeSecurityGUID` で property set 全体を対象にできます | [2.5 オブジェクトの作成と変更での検証](#ch02-validation)、[2.6 スキーマとアクセス制御](#ch02-access-control) |
| 不可逆な拡張・複製・無効化はどう扱うか | 変更はスキーママスターのみ受け付け、複製後に各 DC のキャッシュ更新（`schemaUpdateNow` はローカル再読込のみ）で反映されます。定義の物理削除や構文・必須属性の変更は禁止されており、`isDefunct` による無効化の前に既存値の削除が必要です | [2.7 スキーマ拡張の設計](#ch02-schema-extension)、[3.1 スキーマの更新とキャッシュへの反映](#ch02-update-and-cache)、[3.2 変更の制約と無効化](#ch02-change-constraints) |
| スキーマの版数（`objectVersion`）と OS 機能の関係はどうか | Windows Server 2025 のスキーマは `objectVersion` `91` ですが、古い OS の DC が定義を複製で受け取ってもその OS 自体が新機能（dMSA など）を実装するわけではなく、OS・機能レベル・任意機能を別に確認します | [3.3 Windows Server のスキーマ更新とバージョン](#ch02-versions) |

<a id="ch02-related" name="ch02-related"></a>

関係する章は次のとおりです。

- ドメイン NC と、フォレストで共有するスキーマ NC の違い：[第1章](01-domains-forests.md#ch01-overview)
- スキーマの定義とオブジェクトを保存するデータストア：[第3章](03-data-store.md#ch03-overview)
- スキーマの更新を DC へ届ける複製の流れ・リンク値複製と複製メタデータ：[第11章](11-replication-model.md#ch11-overview)
- スキーマの更新を受け付けるスキーママスターを含む操作マスター：[第14章](14-operations-masters.md#ch14-overview)
- 部分属性セット（PAS）を使うグローバルカタログ：[第15章](15-global-catalog.md#ch15-overview)
- スキーマとインデックスが LDAP 検索に関わる箇所・ANR・範囲取得：[第17章](17-directory-search.md#ch17-overview)
- Adprep によるスキーマ更新と [DC の昇格](../GLOSSARY.md#term-dc-promotion)：[第24章](24-installation-promotion.md#ch24-overview)
- グループ管理サービスアカウント（gMSA）および Windows Server 2025 のスキーマで追加される dMSA の定義と運用要件：[第35章](35-managed-service-accounts.md#ch35-overview)
- 属性の GUID を使う ACE、ACL、および既定のセキュリティ記述子：[第38章](38-security-descriptors-acls.md#ch38-overview)
- 属性の定義と書き込み権限を分けて考える理由：[第41章](41-administrative-delegation.md#ch41-overview)

[第3章](03-data-store.md#ch03-overview)では、これらの定義とインスタンスが各 DC のディスクとメモリーの上でどのような構造で置かれ、どのように読み書きされるかを、データストア（`ntds.dit`）と ESE の構造から説明します。

<a id="ch02-references" name="ch02-references"></a>

## 参考資料

- [1] <a id="ch02-ref-1" name="ch02-ref-1"></a>How the Active Directory Schema Works。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc773309(v=ws.10)
- [2] <a id="ch02-ref-2" name="ch02-ref-2"></a>Schema Implementation。https://learn.microsoft.com/en-us/windows/win32/ad/schema-implementation
- [3] <a id="ch02-ref-3" name="ch02-ref-3"></a>The Abstract Schema。https://learn.microsoft.com/en-us/windows/win32/ad/the-abstract-schema
- [4] <a id="ch02-ref-4" name="ch02-ref-4"></a>Characteristics of Attributes。https://learn.microsoft.com/en-us/windows/win32/ad/characteristics-of-attributes
- [5] <a id="ch02-ref-5" name="ch02-ref-5"></a>Linked Attributes。https://learn.microsoft.com/en-us/windows/win32/ad/linked-attributes
- [6] <a id="ch02-ref-6" name="ch02-ref-6"></a>Planning Global Catalog Server Placement。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/planning-global-catalog-server-placement
- [7] <a id="ch02-ref-7" name="ch02-ref-7"></a>Characteristics of Object Classes。https://learn.microsoft.com/en-us/windows/win32/ad/characteristics-of-object-classes
- [8] <a id="ch02-ref-8" name="ch02-ref-8"></a>Restrictions on Schema Extension。https://learn.microsoft.com/en-us/windows/win32/ad/restrictions-on-schema-extension
- [9] <a id="ch02-ref-9" name="ch02-ref-9"></a>Transfer or seize Operation Master roles in AD DS。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/transfer-or-seize-operation-master-roles-in-ad-ds
- [10] <a id="ch02-ref-10" name="ch02-ref-10"></a>Windows Server Active Directory schema updates。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/schema-updates
- [11] <a id="ch02-ref-11" name="ch02-ref-11"></a>Database 32k pages for Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/32k-pages-optional-feature
- [12] <a id="ch02-ref-12" name="ch02-ref-12"></a>AD DS functional levels。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/active-directory-functional-levels
- [13] <a id="ch02-ref-13" name="ch02-ref-13"></a>Dynamic Auxiliary Classes。https://learn.microsoft.com/en-us/windows/win32/ad/dynamic-auxiliary-classes
- [14] <a id="ch02-ref-14" name="ch02-ref-14"></a>Syntaxes for Attributes in AD DS。https://learn.microsoft.com/en-us/windows/win32/ad/syntaxes-for-attributes-in-active-directory-domain-services
- [15] <a id="ch02-ref-15" name="ch02-ref-15"></a>Object Class and Object Category。https://learn.microsoft.com/en-us/windows/win32/ad/object-class-and-object-category
- [16] <a id="ch02-ref-16" name="ch02-ref-16"></a>Indexed Attributes。https://learn.microsoft.com/en-us/windows/win32/ad/indexed-attributes
- [17] <a id="ch02-ref-17" name="ch02-ref-17"></a>Application Directory Partition Security。https://learn.microsoft.com/en-us/windows/win32/ad/application-directory-partition-security
- [18] <a id="ch02-ref-18" name="ch02-ref-18"></a>Disabling Existing Classes and Attributes。https://learn.microsoft.com/en-us/windows/win32/ad/disabling-existing-classes-and-attributes
- [19] <a id="ch02-ref-19" name="ch02-ref-19"></a>Get-ADObject。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adobject?view=windowsserver2025-ps、Get-ADRootDSE。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adrootdse?view=windowsserver2025-ps、Get-ADOptionalFeature。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adoptionalfeature?view=windowsserver2025-ps
- [20] <a id="ch02-ref-20" name="ch02-ref-20"></a>Search-Flags attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-searchflags
- [21] <a id="ch02-ref-21" name="ch02-ref-21"></a>How Security Descriptors are Set on New Directory Objects。https://learn.microsoft.com/en-us/windows/win32/ad/how-security-descriptors-are-set-on-new-directory-objects
- [22] <a id="ch02-ref-22" name="ch02-ref-22"></a>User Security Attributes。https://learn.microsoft.com/en-us/windows/win32/ad/security-properties
- [23] <a id="ch02-ref-23" name="ch02-ref-23"></a>regsvr32。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/regsvr32
- [24] <a id="ch02-ref-24" name="ch02-ref-24"></a>Mark an attribute as confidential in Windows Server 2003 Service Pack 1。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/mark-attribute-as-confidential
- [25] <a id="ch02-ref-25" name="ch02-ref-25"></a>Person class。https://learn.microsoft.com/en-us/windows/win32/adschema/c-person
- [26] <a id="ch02-ref-26" name="ch02-ref-26"></a>Enable Database 32k pages optional feature in Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/enable-32k-pages-optional-feature
- [27] <a id="ch02-ref-27" name="ch02-ref-27"></a>When-Created attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-whencreated
- [28] <a id="ch02-ref-28" name="ch02-ref-28"></a>Find the current Active Directory schema version。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/find-active-directory-schema
- [29] <a id="ch02-ref-29" name="ch02-ref-29"></a>System-Flags attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-systemflags
- [30] <a id="ch02-ref-30" name="ch02-ref-30"></a>MS-ADTS: Security Descriptor Requirements。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/081c41f0-4c8d-4ab0-971d-77ec2504375a
- [31] <a id="ch02-ref-31" name="ch02-ref-31"></a>Detecting the Schema Master。https://learn.microsoft.com/en-us/windows/win32/ad/detecting-the-schema-master
- [32] <a id="ch02-ref-32" name="ch02-ref-32"></a>What the Installation Must Do。https://learn.microsoft.com/en-us/windows/win32/ad/what-the-installation-must-do
- [33] <a id="ch02-ref-33" name="ch02-ref-33"></a>Updating the Schema Cache。https://learn.microsoft.com/en-us/windows/win32/ad/updating-the-schema-cache
- [34] <a id="ch02-ref-34" name="ch02-ref-34"></a>Enabling Schema Changes at the Schema Master。https://learn.microsoft.com/en-us/windows/win32/ad/enabling-schema-changes-at-the-schema-master
- [35] <a id="ch02-ref-35" name="ch02-ref-35"></a>Creating Efficient Queries。https://learn.microsoft.com/en-us/windows/win32/ad/creating-efficient-queries
- [36] <a id="ch02-ref-36" name="ch02-ref-36"></a>How Tuple Indexing Works。https://learn.microsoft.com/en-us/windows/win32/ad/how-tuple-indexing-works
- [37] <a id="ch02-ref-37" name="ch02-ref-37"></a>ADSI Schema Model。https://learn.microsoft.com/en-us/windows/win32/adsi/adsi-schema-model
- [38] <a id="ch02-ref-38" name="ch02-ref-38"></a>[MS-ADTS]: Search Flags。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/7c1cdf82-1ecc-4834-827e-d26ff95fb207
- [39] <a id="ch02-ref-39" name="ch02-ref-39"></a>Manage FSMO roles in Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/manage-fsmo-roles
- [40] <a id="ch02-ref-40" name="ch02-ref-40"></a>[MS-ADTS]: LDAP Representations。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/7cda533e-d7a4-4aec-a517-91d02ff4a1aa
- [41] <a id="ch02-ref-41" name="ch02-ref-41"></a>[MS-ADTS]: Effects of Defunct Attributes and Classes。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/fe577946-f34c-4a34-a38d-5a67f8943229
- [42] <a id="ch02-ref-42" name="ch02-ref-42"></a>[MS-ADTS]: Constraints（Modify）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/76df255d-dc67-4c1f-adc6-1e5b60021304
- [43] <a id="ch02-ref-43" name="ch02-ref-43"></a>What's new in Windows Server 2025。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [44] <a id="ch02-ref-44" name="ch02-ref-44"></a>[MS-ADTS]: becomeSchemaMaster。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/0645718c-4715-45c0-986f-53c1340af9ef
- [45] <a id="ch02-ref-45" name="ch02-ref-45"></a>Operations on Confidential Attributes Produce Unexpected Results When Using Windows Server 2025 DCs。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/confidential-attributes-unexpected-behavior-using-windows-server-2025-dc
- [46] <a id="ch02-ref-46" name="ch02-ref-46"></a>DMD class。https://learn.microsoft.com/en-us/windows/win32/adschema/c-dmd
- [47] <a id="ch02-ref-47" name="ch02-ref-47"></a>Obtaining a Root OID from an ISO Name Registration Authority。https://learn.microsoft.com/en-us/windows/win32/ad/obtaining-a-root-oid-from-an-iso-name-registration-authority
- [48] <a id="ch02-ref-48" name="ch02-ref-48"></a>Obtaining an Object Identifier from Microsoft。https://learn.microsoft.com/en-us/windows/win32/ad/obtaining-an-object-identifier-from-microsoft
- [49] <a id="ch02-ref-49" name="ch02-ref-49"></a>Obtaining a Link ID。https://learn.microsoft.com/en-us/windows/win32/ad/obtaining-a-link-id
- [50] <a id="ch02-ref-50" name="ch02-ref-50"></a>Reducing the Active Directory Attack Surface。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/reducing-the-active-directory-attack-surface
- [51] <a id="ch02-ref-51" name="ch02-ref-51"></a>Impact of Schema Changes。https://learn.microsoft.com/en-us/windows/win32/ad/impact-of-schema-changes
- [52] <a id="ch02-ref-52" name="ch02-ref-52"></a>Object-Class-Category attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-objectclasscategory

[前の章：第1章](01-domains-forests.md)｜[目次](../README.md#章一覧)｜[次の章：第3章](03-data-store.md)
