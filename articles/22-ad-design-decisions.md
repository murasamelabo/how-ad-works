# Active Directory 設計の判断

[前の章：第21章](21-ad-lds.md)｜[目次](../README.md#章一覧)｜[次の章：第23章](23-functional-levels.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。Windows Server 2016、2019、2022 にも共通する設計の判断基準を扱います。

<a id="ch22-key-points" name="ch22-key-points"></a>

**この章のキーポイント**

- Active Directory の設計では、後から変えにくい境界（[フォレスト](../GLOSSARY.md#term-forest)数、ドメイン数、ルート [Domain Name System](../GLOSSARY.md#term-dns)（DNS）名）を最初に決め、運用しながら見直せる構造（サイト、[組織単位](../GLOSSARY.md#term-ou)（OU）、グループ、委任）をその内側で組み立てます。
- [AD DS](../GLOSSARY.md#term-ad-ds) のセキュリティ境界はドメインではなくフォレストです。単一フォレスト・単一ドメインを基本とし、複数フォレストは厳格な管理分離や法規制・買収統合など明確な要件がある場合に限って採用します。
- ルートドメインの DNS 名には、組織が管理する公開ドメインのサブドメイン（例：`ad.example.com`）を選び、単一ラベル名や `.local` のような未登録トップレベルドメインは避けます。
- 組織単位（OU）は組織図をそのまま写すのではなく、管理権限の委任範囲、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）の適用単位、および [Tier 0](../GLOSSARY.md#term-tier-model)・1・2 の管理境界で設計します。
- 権限付与には Account→Global→Domain Local→Permission（AGDLP）／Account→Global→Universal→Domain Local→Permission（AGUDLP）の原則を使い、サービス実行には通常ユーザーへの[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）付与を避けてグループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）や委任管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）を選びます。

**目次**

- [1. 概要：Active Directory の設計とは何か、フォレストとドメインの境界を最初に決めるメリット](#ch22-overview)
  - [1.1 Active Directory の設計とは何か](#ch22-ov-purpose)
  - [1.2 最初にフォレストとドメインの境界を決めるメリット](#ch22-ov-why)
  - [1.3 全体像](#ch22-ov-flow)
- [2. 基本：設計の判断軸と構成の選び方](#ch22-basics)
  - [2.1 フォレストとドメインの数](#ch22-forest-domain-count)
  - [2.2 DNS の名前の付け方](#ch22-dns-naming)
  - [2.3 サイトと DC の配置（RODC を含む）](#ch22-site-dc-placement)
  - [2.4 OU の設計](#ch22-ou-design)
  - [2.5 グループの使い方](#ch22-group-design)
  - [2.6 サービスアカウントの選び方（gMSA、dMSA）](#ch22-service-accounts)
  - [2.7 名前の付け方の指針と委任の設計の型](#ch22-naming-delegation)
  - [2.8 状態の確認に使う値とコマンド](#ch22-ov-reading)
- [3. 詳細：設計判断を支える内部の制約とトレードオフ](#ch22-details)
  - [3.1 境界と識別子の内部構造](#ch22-internal-boundaries)
  - [3.2 サイト配置・複製コスト・キャッシュのトレードオフ](#ch22-site-tradeoffs)
  - [3.3 OU 継承・Block Inheritance・Enforced と ACL の複雑化](#ch22-ou-gpo-tradeoffs)
  - [3.4 設定値・既定値・上限の一覧](#ch22-values)
- [4. 実機で確かめる：既存環境の設計と委任・アカウント構成の読み取り](#ch22-hands-on)
  - [4.1 道具、権限、確認環境](#ch22-ho-tools)
  - [4.2 既定コンテナーのリダイレクト有無と OU 委任 ACE を読み取る](#ch22-ho-container-delegation)
  - [4.3 グループ構成・サービスアカウント・SPN 付きユーザーを監査する](#ch22-ho-groups-spn)
- [まとめ](#ch22-summary)
- [参考資料](#ch22-references)

<a id="ch22-overview" name="ch22-overview"></a>

## 1. 概要：Active Directory の設計とは何か、フォレストとドメインの境界を最初に決めるメリット

<a id="ch22-ov-purpose" name="ch22-ov-purpose"></a>

### 1.1 Active Directory の設計とは何か

Active Directory の設計とは、[第1章](01-domains-forests.md#ch01-overview)から[第21章](21-ad-lds.md#ch21-overview)までで扱ったデータ構造、通信基盤、複製、[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）の役割などの仕組みを、組織の要件に合わせて組み合わせ、セキュリティ境界、名前空間、物理配置、権限管理の枠組みを決める作業です[[1]](#ch22-ref-1)。

AD DS の設計項目は、導入後に変更するときのコストによって大きく2つに分かれます。フォレストの数、ドメインの数、ルート Domain Name System（DNS）名といった最上位の境界は、導入後に変更すると識別子や証明書、アプリケーション設定に広範な影響が及びます[[1]](#ch22-ref-1)[[2]](#ch22-ref-2)。一方、サイトとサブネット、組織単位（OU）、グループポリシーオブジェクト（GPO）、グループ構造、委任の設定は、運用を続けながら段階的に見直せます[[1]](#ch22-ref-1)[[3]](#ch22-ref-3)。

| 分類 | 主な設計項目 | 変更のしやすさ | 誤った場合の影響 |
|---|---|---|---|
| 変更コストが高い境界の項目 | フォレスト数、ドメイン数、ルート DNS 名、NetBIOS 名 | 導入後の変更は極めて高コスト、または再構築が必要 | セキュリティ分離が成り立たない状態、名前解決やクラウド連携の障害、大規模な移行作業 |
| 運用しながら見直せる構成の項目 | サイトとサブネット、DC・[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）配置、OU 階層、GPO リンク、グループ構造、サービスアカウント、[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）による管理委任 | 稼働中でも計画的に再編・改善が可能 | 認証遅延、複製負荷の増大、特権の肥大化、設定管理の属人化 |

2つの分類と、それぞれに含まれる判断項目の関係を[図22-1](#figure-22-ad-design-decisions-01)に示します。

<a id="figure-22-ad-design-decisions-01" name="figure-22-ad-design-decisions-01"></a>

![図22-1 変更コストで分ける Active Directory 設計判断の2つの分類](../images/22-ad-design-decisions-01.png)

**図22-1**　変更コストで分ける Active Directory 設計判断の2つの分類

[図22-1](#figure-22-ad-design-decisions-01)の境界の項目に属するフォレスト数、ドメイン数、DNS 名前空間は、一度構築するとスキーマや構成パーティション、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）、証明書、クラウド同期の前提として全体に組み込まれます。構成の項目は、境界の項目を前提に、組織の変化や拠点の増減、セキュリティ強化に合わせて作り替えられます。設計では、変更コストが高い境界の項目を最初に適切に決め、構成の項目を柔軟に保ちます。

設計の判断が必要になる場面は、次の3つです。

| 場面 | 設計の判断で行うこと |
|---|---|
| 新規導入 | 最小のフォレスト・ドメイン数と将来の変更が少ない DNS 名前空間を決め、安全な初期 OU と委任の型を用意する |
| 既存環境の棚卸しと改善 | 過去の組織図のまま肥大化した OU や過剰な特権グループ、通常ユーザーに付与された SPN を見直す |
| クラウド連携と再編 | [Microsoft Entra ID](../GLOSSARY.md#term-entra-id) とのハイブリッド連携や、買収・統合に伴うフォレスト間再編に備えて境界を整理する |

AD DS が隔離の境界として扱う単位は、フォレストです。ドメインや OU は管理者を隔離する境界にならず、ドメインを分けても、フォレストレベルの管理者からは隔離できません。また、境界の項目（フォレスト数、ドメイン数、DNS 名前空間）の決定は導入後に変えにくく、構成の項目の調整で後から差し替えることはできません。

<a id="ch22-ov-why" name="ch22-ov-why"></a>

### 1.2 最初にフォレストとドメインの境界を決めるメリット

Microsoft の AD DS 論理構造設計ガイドは、設計の順序として「フォレストとドメインの境界」→「DNS インフラストラクチャ」→「OU 構造」を示し、そのうえで物理トポロジー（サイトと DC 配置）を組み立てる手順を記載しています[[1]](#ch22-ref-1)。この順序が成り立つのは、AD DS の内部構造に次の3つの制約があるためです。

第一に、AD DS の真のセキュリティ境界はドメインではなくフォレストです[[2]](#ch22-ref-2)。同一フォレスト内の全ドメインはスキーマと構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）を共有し、フォレストのサービス管理者はフォレスト内のすべてのドメインへ影響を与えられます[[2]](#ch22-ref-2)。ドメインを分けてもフォレストレベルの管理者から隔離できないため、隔離要件があるかどうかを最初にフォレスト単位で決めなければなりません。

第二に、DNS 名前空間はフォレストとドメインの識別基盤であり、DC 探索（[DC Locator](../GLOSSARY.md#term-dc-locator)）、[Kerberos](../GLOSSARY.md#term-kerberos) レルム名、証明書、[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）のすべてに結び付きます[[4]](#ch22-ref-4)。後からドメイン名を変更する機能（`rendom`）は存在しますが、現在の Microsoft のアプリケーションは[ドメイン名の変更](../GLOSSARY.md#term-domain-rename)をサポートしていません[[15]](#ch22-ref-15)。そのため、ドメイン名は導入後に変えない前提で決めます（[第28章](28-domain-rename.md#ch28-overview)）。

第三に、OU やグループ、サイト配置はドメインの内側で動く仕組みです。かつてはパスワードポリシーの違いや低速な複製回線に対応するためにドメインを分割する構成が使われましたが、現在ではきめ細かいパスワードポリシー（PSO）や[サイトリンク](../GLOSSARY.md#term-site-link)設計によって、単一ドメインのまま解決できます[[5]](#ch22-ref-5)。ドメインを増やすほど DC 台数と管理負荷が増えるため、現代の設計では「境界は最小限にし、管理の分離は OU・グループ・委任で実現する」方針が基本になります[[2]](#ch22-ref-2)[[5]](#ch22-ref-5)。

設計の判断は6つの課題に分かれ、それぞれに一貫した基準が必要です。

| 課題 | 設計で判断すること | 主な基準・仕組み |
|---|---|---|
| フォレストとドメインの数 | 単一フォレスト・単一ドメインで足りるか、分割が必要か | セキュリティ境界はフォレスト、複数フォレストの例外条件、PSO による単一ドメイン運用 |
| DNS の名前の付け方 | 将来の証明書連携やクラウド同期に耐える名前空間をどう選ぶか | 公開ドメインのサブドメイン、単一ラベル名・未登録トップレベルドメインの回避、NetBIOS 名の制約 |
| サイトと DC の配置 | 拠点ごとの認証可用性・複製帯域・物理防御をどう両立するか | 物理ネットワークに一致するサイト・サブネット、書き込み可能 DC・RODC・WAN 越し認証の使い分け、[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）・[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）配置 |
| OU の設計 | 組織変更の影響を受けずに、GPO と委任をどう整理するか | 委任範囲・GPO 適用・Tier 境界による分割、既定コンテナーからのリダイレクト |
| グループとサービスアカウント | 権限の肥大化と静的パスワードの露出をどう防ぐか | AGDLP／AGUDLP による役割とリソースの分離、gMSA・dMSA・コンピューターアカウントの使い分け |
| 命名規則と委任の型 | 運用担当者が入れ替わっても構成の一貫性をどう保つか | プレフィックスによる Tier・用途の判別、役割グループ単位の標準化された委任 |

<a id="ch22-ov-flow" name="ch22-ov-flow"></a>

### 1.3 全体像

AD DS の設計判断は、変更コストの高い外側の境界から、日々の運用で調整する内側の構成へと順に進めます。全体の流れと各設計要素の依存関係を[図22-2](#figure-22-ad-design-decisions-02)に示します。

<a id="figure-22-ad-design-decisions-02" name="figure-22-ad-design-decisions-02"></a>

![図22-2 Active Directory 設計の判断順序と要素間の依存関係](../images/22-ad-design-decisions-02.png)

**図22-2**　Active Directory 設計の判断順序と要素間の依存関係

[図22-2](#figure-22-ad-design-decisions-02)のとおり、フォレスト数とドメイン数の決定が DNS 名前空間の前提になり、その名前空間と物理ネットワークの制約のもとでサイト、DC、読み取り専用ドメインコントローラー（RODC）、グローバルカタログ（GC）、操作マスター（FSMO）の配置が決まります。OU 構造、グループ設計、サービスアカウント、命名規則と権限委任の型は、それらの境界と配置の内側で組み合わせて運用します。この図は、変更コストと依存関係の順に並べたものです。Microsoft の設計ガイドは、サイトトポロジーの設計の前に、OU を含む論理構造と DNS インフラストラクチャの設計を終えておくよう求めており[[1]](#ch22-ref-1)[[6]](#ch22-ref-6)、サイト・DC 配置と OU・グループの前後が異なります。

<a id="ch22-basics" name="ch22-basics"></a>

## 2. 基本：設計の判断軸と構成の選び方

<a id="ch22-forest-domain-count" name="ch22-forest-domain-count"></a>

### 2.1 フォレストとドメインの数

フォレストとドメインの数を決める目的は、セキュリティ上の隔離要件を満たしつつ、管理とインフラの複雑さを最小限に抑えることです[[2]](#ch22-ref-2)[[5]](#ch22-ref-5)。

AD DS では、**フォレストがセキュリティ境界であり、ドメインは管理と複製の境界**です[[2]](#ch22-ref-2)。同一フォレスト内のドメイン同士は暗黙の双方向推移信頼で結ばれ、スキーマ NC と構成 NC を共有します。ある子ドメインのサービス管理者の権限が奪われた場合、フォレスト全体へ影響を及ぼす経路が存在するため、別ドメインに分けただけではセキュリティの完全な隔離になりません[[2]](#ch22-ref-2)（内部の理由は[3.1節](#ch22-internal-boundaries)）。

そのため、新規構築の出発点は**単一フォレスト・単一ドメイン**です[[2]](#ch22-ref-2)[[5]](#ch22-ref-5)。複数フォレストや複数ドメインは、単一構成では満たせない明確な要件がある場合にだけ選択します。

| 構成モデル | 採用を検討する条件 | 伴うコスト・制約 |
|---|---|---|
| 単一フォレスト・単一ドメイン（基本） | 通常の企業・組織全般。部門ごとの管理分離やパスワードポリシーの違いは OU・委任・PSO で吸収できる | 最も管理が簡潔で DC 台数も最小。全ユーザーが同一スキーマとフォレスト管理者を共有する |
| 単一フォレスト・複数ドメイン | 極めて大規模な環境でドメイン NC の複製トラフィックを地域別に抑えたい場合、または子会社ごとに独立したドメイン DNS 名・NetBIOS 名を維持したい場合 | ドメインごとに冗長化のため2台以上の DC を置くのが標準で、ドメイン FSMO 管理も必要。セキュリティ境界にはならない |
| 複数フォレスト | 法規制や契約上の厳格なデータ・管理分離、M&A 直後の独立運用、スキーマ変更や更新を検証する隔離ラボ／ステージング環境 | フォレストごとに管理基盤・公開鍵基盤（PKI）・バックアップが独立。連携には[フォレスト信頼](../GLOSSARY.md#term-forest-trust)と [SID フィルタリング](../GLOSSARY.md#term-sid-filtering)設計が必要 |

フォレストに最初に展開したドメインがフォレストルートドメインになり、フォレストを使い続けるかぎりフォレストルートのままです[[16]](#ch22-ref-16)。ドメイン名変更でもフォレストルートドメインの DNS 名と NetBIOS 名は変えられますが、別のドメインをフォレストルートドメインに変えることはできません[[12]](#ch22-ref-12)。フォレストルートドメインには `Enterprise Admins` と `Schema Admins` が置かれるため、複数ドメインの構成では、地域や部門のドメインの1つをルートにするか、サービス管理者のアカウントだけを置く専用のフォレストルートドメインを作るかを最初に決めます[[16]](#ch22-ref-16)。

| フォレストルートの選び方 | 利点 | 欠点 |
|---|---|---|
| 専用のフォレストルートドメイン | 地域ドメインの `Domain Admins` は、標準のツールと手順では自分をフォレストのサービス管理者グループに加えられない。地域の再編やドメイン名の変更の影響を受けない。どの地域もほかの地域の下位に見えない | ドメインが1つ増え、その分の管理の負荷がかかる |
| 地域ドメインをルートにする | 追加のドメインを管理しなくてよい | ルートのドメイン名はフォレスト内のほかのすべてのドメイン名に影響するため、地域に由来する名前はルートの名前に向かないことがある |

かつて複数ドメインの理由として挙げられた「部署やアカウント種別ごとに異なるパスワードポリシーを適用したい」という要件は、Windows Server 2008 以降のきめ細かいパスワードポリシー（PSO）で単一ドメインのまま解決できます[[5]](#ch22-ref-5)（[第30章 2.6節](30-passwords-secrets.md#ch30-fgpp)）。同様に、部門ごとのアカウント管理や GPO 分離も、OU と管理権限の委任で十分に実現できます。フォレスト数とドメイン数を決める判断の流れを[図22-3](#figure-22-ad-design-decisions-03)に示します。

<a id="figure-22-ad-design-decisions-03" name="figure-22-ad-design-decisions-03"></a>

![図22-3 フォレスト数とドメイン数を決める判断フロー](../images/22-ad-design-decisions-03.png)

**図22-3**　フォレスト数とドメイン数を決める判断フロー

[図22-3](#figure-22-ad-design-decisions-03)では、管理者同士の完全な隔離や独立スキーマが要るかどうかが複数フォレストの分岐点であり、ドメイン分割だけでは管理者を隔離できません。隔離も複製帯域や独立ドメイン名の制約も不要であれば、単一フォレスト・単一ドメインを選びます。

<a id="ch22-screen-verify-72-01-section" name="ch22-screen-verify-72-01-section"></a>

#### 2.1.1 フォレスト・ドメイン構成と FSMO 配置の表示

既存の AD 環境でフォレストとドメインの基本構成を確認するには、`Get-ADForest` と `Get-ADDomain` を使います。[フォレスト機能レベル](../GLOSSARY.md#term-ffl)（FFL）、[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）、ルートドメイン、NetBIOS 名、および5つの操作マスター（FSMO）の配置先を一覧で確認した例を[画面22-1](#ch22-screen-verify-72-01)に示します。

<a id="ch22-screen-verify-72-01" name="ch22-screen-verify-72-01"></a>

![画面22-1 Get-ADForest と Get-ADDomain によるフォレスト・ドメイン基本構成と FSMO 配置の表示](../images/captures/VERIFY-22-01.png)

**画面22-1**　Get-ADForest と Get-ADDomain によるフォレスト・ドメイン基本構成と FSMO 配置の表示

| 項目 | 画面の値 | 読み方 |
|---|---|---|
| `ForestMode` / `DomainMode` | `Windows2016Forest` / `Windows2016Domain` | フォレスト・ドメインの機能レベル。機能レベルの確認に使う |
| フォレスト FSMO（`SchemaMaster` / `DomainNamingMaster`） | いずれも `DC01` | フォレスト全体の構成変更を行う2役割の配置先 |
| `NetBIOSName` | `LAB` | 最大15バイトの旧互換ドメイン名。フォレスト内で一意である必要がある |
| ドメイン FSMO（`PDCEmulator` / `RIDMaster` / `InfrastructureMaster`） | いずれも `DC01` | ドメイン単位の3役割の配置先。障害時の影響範囲とバックアップ対象を確認する |

画面22-1の1つ目の出力では、`ForestMode` が `Windows2016Forest`、フォレスト単位の FSMO である `SchemaMaster` と `DomainNamingMaster` がいずれも `DC01` に配置されていることが分かります。2つ目の出力では、`NetBIOSName` が `LAB`、`DomainMode` が `Windows2016Domain` であり、ドメイン単位の3つの FSMO（`PDCEmulator`、`RIDMaster`、`InfrastructureMaster`）も同じく `DC01` に集約されています。小規模・単一ドメイン環境では主要サイトの信頼性の高い DC に FSMO をまとめる構成がよく採られますが、この構成では、障害時に備えて、ほかの書き込み可能 DC の稼働状況とバックアップも確認してください。

さらに詳しく：[3.1 境界と識別子の内部構造](#ch22-internal-boundaries)、[第1章 2.10節](01-domains-forests.md#ch01-administration-boundaries)、[第14章 2.1節](14-operations-masters.md#ch14-fsmo-role-scope)

<a id="ch22-dns-naming" name="ch22-dns-naming"></a>

### 2.2 DNS の名前の付け方

DNS 名前空間の設計は、内部の名前解決とインターネット側の公開名前空間の衝突を防ぎ、証明書やクラウドサービスとの連携を円滑に保つための判断です[[4]](#ch22-ref-4)。

最も推奨される方式は、**組織が正式に登録・所有する公開ドメインのサブドメインを AD のルートドメイン名にする構成**（例：公開ドメインが `example.com` なら `ad.example.com` または `corp.example.com`）です[[4]](#ch22-ref-4)。この方式には、次の利点があります。

- インターネット上に同じ名前を持つ第三者が存在しないため、名前空間の衝突が起きない
- 公開 Web サイト（`example.com` や `www.example.com`）と AD の DNS ゾーンが分離されるため、内部クライアントから公開サイトへ接続する際のスプリットブレイン DNS の運用負荷が小さい
- 必要に応じて公開認証局（[CA](../GLOSSARY.md#term-ca)）から証明書を発行でき、Microsoft Entra ID とのハイブリッド連携でも所有権検証済みのドメイン体系と整合しやすい

避けるべき名前空間の典型例と、それぞれの問題点を次の表に示します[[4]](#ch22-ref-4)。

| 名前空間の方式 | 例 | 評価 | 主な理由と注意点 |
|---|---|---|---|
| 公開ドメインのサブドメイン | `ad.example.com`、`corp.example.com` | 推奨 | 名前衝突がなく、公開 Web との分離が明確。証明書・クラウド連携にも対応しやすい |
| 公開ドメインと同一のルート名 | `example.com` | 条件付き（注意が必要） | Microsoft は、インターネット DNS 名と同じ名前では新しいフォレストを作らず、`corp.example.com` のような一意の名前を選ぶよう求めている[[17]](#ch22-ref-17)。内部 DNS がルートゾーンの権威を持つため、公開 Web サーバーの A レコードなどを内部 DNS へ手動で二重管理する運用負荷も生じる。同じ名前を使うには、1 つのゾーンを内部向けと外部向けの 2 つの版で管理する（スプリットブレイン DNS）必要がある[[22]](#ch22-ref-22) |
| 未登録のトップレベルドメイン | `example.local`、`corp.internal` | 非推奨 | `.local` はマルチキャスト DNS（mDNS）と衝突する。公開 CA は未登録ドメインに証明書を発行できず、Entra ID 連携時に代替 UPN サフィックスの追加が必須になる |
| 単一ラベル名（SLD） | `corp` | 禁止に準ずる非推奨 | インターネットのレジストラーで登録できない。クライアントと DC に、DNS への動的登録と名前解決のための追加設定が要る。一部のアプリケーションは単一ラベル名に対応しない。Windows Server 2008 R2 以降の昇格ウィザードは単一ラベル名のドメインを作成させない[[15]](#ch22-ref-15) |

既存の単一ラベル名のドメインを FQDN にするには、新しいフォレストへ移行します。Microsoft のアプリケーションはドメイン名の変更をサポートしません[[15]](#ch22-ref-15)。

`corp.example.com` のように一意で Web トラフィックに使われにくい名前を選ぶのは、インターネット上にすでにある名前を内部の名前空間に使うと、内部クライアントの名前解決に問題が出ることがあるためです[[23]](#ch22-ref-23)。同じ名前を使い続ける場合の内部向けと外部向けのゾーンは、Windows Server 2016 以降の DNS ポリシーを使えば同じ DNS サーバーに置けますが、2 つの版を管理する必要は残ります[[22]](#ch22-ref-22)。

DNS 名前空間の選び方と、公開 Web やハイブリッド連携に与える影響の違いを[図22-4](#figure-22-ad-design-decisions-04)に示します。

<a id="figure-22-ad-design-decisions-04" name="figure-22-ad-design-decisions-04"></a>

![図22-4 DNS 名前空間の設計方式と公開 Web・ハイブリッド連携への影響](../images/22-ad-design-decisions-04.png)

**図22-4**　DNS 名前空間の設計方式と公開 Web・ハイブリッド連携への影響

[図22-4](#figure-22-ad-design-decisions-04)のように公開ドメインのサブドメインを AD の DNS 名に選んだ場合でも、ユーザーのサインイン名（UPN）には代替 UPN サフィックス（`example.com`）を追加して、メールアドレスと一致する `user@example.com` 形式で運用するのが一般的です。ドメインの DNS 名とユーザーの UPN サフィックスを分けて考えれば、AD 基盤の名前空間を公開ドメインと分けたまま、利用者にとって分かりやすいサインイン名を提供できます。

NetBIOS ドメイン名は最大15バイト（ASCII 15文字）で、フォレスト内で一意でなければなりません。Active Directory ドメイン サービス構成ウィザードは、DNS 名の先頭ラベル（`ad.example.com` なら `AD`）が15文字以下で、ほかの NetBIOS 名と衝突しなければ、それをそのまま NetBIOS 名として提案します。衝突する場合は番号を付けた名前を、15文字を超える場合は切り詰めた一意の名前を提案します。提案する名前については、ウィザードは WINS（Windows Internet Name Service）の検索と NetBIOS のブロードキャストで、その名前が使用中でないことを先に確かめます[[17]](#ch22-ref-17)。提案された名前の代わりに、組織を表す短い識別子（例：`CONTOSO`）を指定することもできます。`Install-ADDSForest` では、先頭ラベルが16文字以上のときに `-DomainNetBIOSName` を指定しないと昇格が失敗します[[17]](#ch22-ref-17)。NetBIOS 名も導入後の変更は高コストなため、他社買収や既存システムとの重複がないかを導入前に確認してください。

さらに詳しく：[第5章 2.7節](05-dns-ad.md#ch05-namespace-design)、[第5章 2.7.5節](05-dns-ad.md#ch05-namespace-design-57d8aff)、[第28章 2.2節](28-domain-rename.md#ch28-support-boundary)、[第73章 2.3節](73-hybrid-identity-entra-connect.md#ch73-source-anchor)

<a id="ch22-site-dc-placement" name="ch22-site-dc-placement"></a>

### 2.3 サイトと DC の配置（RODC を含む）

サイトと DC の配置設計は、認証トラフィックを最も近い DC へ誘導し、拠点間の WAN 帯域を圧迫せずに[ディレクトリ複製](../GLOSSARY.md#term-ad-replication)を安定させるために行います[[6]](#ch22-ref-6)。

AD DS の「サイト」は、組織図の拠点一覧ではなく、**高帯域で低遅延な IP サブネットの集合**として定義します[[6]](#ch22-ref-6)（[第12章 2.1節](12-replication-topology.md#ch12-topology-components)）。クライアントがサインインするとき、DC Locator はクライアントの IP アドレスが属するサブネットからサイトを特定し、同じサイト内の DC を優先して接続します。サブネット定義が漏れていると、クライアントが意図しない遠隔サイトの DC へ接続し、認証遅延や GPO 取得のタイムアウトを招きます。

各拠点にどのような形で認証基盤を提供するかは、拠点の規模、WAN 回線の品質と冗長性、および物理セキュリティの水準という3つの軸で選びます[[6]](#ch22-ref-6)[[7]](#ch22-ref-7)。

| 配置パターン | 適する拠点の条件 | メリット | 注意点・前提 |
|---|---|---|---|
| 書き込み可能 DC を2台以上配置 | 本社、主要データセンター、大規模拠点。物理セキュリティ（入退室管理・施錠ラック）が確保されている | ローカルで認証と更新が完結し、1台停止しても可用性を維持できる | すべてのドメイン資格情報（パスワードハッシュ）を保持するため、物理的な盗難・改ざん対策が必須 |
| RODC を配置 | 物理セキュリティが不十分な支店・店舗・工場・境界ネットワーク（DMZ）。WAN が不安定、またはローカル認証が必要 | データベースが読み取り専用で、パスワード複製ポリシー（PRP）で許可したアカウントの資格情報だけをキャッシュする | 書き込み操作は書き込み可能 DC へ転送される。PRP の許可・拒否グループ設計と侵害時の資格情報失効手順が前提 |
| DC を置かず WAN 越しに認証 | 回線が高速・冗長で、クライアント数が少ない小規模拠点。またはリモートワーク中心の拠点 | 拠点での DC 運用・物理防御・ライセンスコストを削減できる | サブネットを最寄りの主要サイトへ紐付けるか、サイトリンクコストで最寄り DC を誘導する設計が必要 |

DC のほかに、GC、DNS サーバー、操作マスター（FSMO）にも配置の原則があります。

1. **グローバルカタログ（GC）**：単一ドメイン環境では、**すべての書き込み可能 DC を GC にする**のが標準です[[6]](#ch22-ref-6)。複数ドメイン環境でも、ユーザーがログオンする主要サイトには GC を配置し、小規模拠点で GC を置けない場合に限ってユニバーサルグループメンバーシップキャッシュ（UGMC）を有効にします（[第15章 2.8節](15-global-catalog.md#ch15-gc-placement)）。
2. **DNS サーバー**：すべての書き込み可能 DC に [AD 統合 DNS](../GLOSSARY.md#term-ad-integrated-zone) を配置し、DC 自身のプライマリ DNS に別の DC、セカンダリ DNS に自身のループバックアドレス（`127.0.0.1`）を設定する構成が基本です。
3. **操作マスター（FSMO）**：プライマリドメインコントローラー（PDC）エミュレーターはパスワード変更や時刻同期の負荷が集中するため、最も性能と接続性の高い主要サイトの DC に置きます。単一ドメインかつ全 DC が GC である環境では、[インフラストラクチャマスター](../GLOSSARY.md#term-infrastructure-master)と GC の競合は発生しないため、主要サイトの DC へ集約して問題ありません[[6]](#ch22-ref-6)（複数ドメインで非 GC の DC がある場合は、インフラストラクチャマスターを非 GC の DC に置きます）。

拠点の条件に応じた DC・RODC・WAN 越し認証の選定フローと役割配置を[図22-5](#figure-22-ad-design-decisions-05)に示します。

<a id="figure-22-ad-design-decisions-05" name="figure-22-ad-design-decisions-05"></a>

![図22-5 拠点の条件に応じた DC・RODC・WAN 越し認証の選定と役割配置](../images/22-ad-design-decisions-05.png)

**図22-5**　拠点の条件に応じた DC・RODC・WAN 越し認証の選定と役割配置

[図22-5](#figure-22-ad-design-decisions-05)の選定フローでは、物理セキュリティが確保できない拠点には書き込み可能 DC を置かず、WAN 回線が十分に安定しているなら DC 自体を置かない選択を優先します。ローカル認証が不可欠で、かつ物理防御が弱い場合に RODC を選び、許可リストを最小限に絞った PRP を組み合わせます[[7]](#ch22-ref-7)。

<a id="ch22-screen-verify-72-02-section" name="ch22-screen-verify-72-02-section"></a>

#### 2.3.1 サイト・サブネット・サイトリンクと DC 配置の表示

実環境のサイトトポロジーと DC 配置は、`Get-ADReplicationSite`、`Get-ADReplicationSubnet`、`Get-ADReplicationSiteLink`、`Get-ADDomainController` の4つのコマンドレットで横断的に確認できます。2つのサイト、3つのサブネット、2つのサイトリンク、5台の DC（うち1台が RODC）が構成された環境の出力例を[画面22-2](#ch22-screen-verify-72-02)に示します。

<a id="ch22-screen-verify-72-02" name="ch22-screen-verify-72-02"></a>

![画面22-2 サイト・サブネット・サイトリンクと各 DC の GC・RODC 配置の表示](../images/captures/VERIFY-22-02.png)

**画面22-2**　サイト・サブネット・サイトリンクと各 DC の GC・RODC 配置の表示

| 項目 | 画面の値 | 読み方 |
|---|---|---|
| サイトとサブネット | `Default-First-Site-Name`（`10.10.10.0/24`）、`Osaka`（`10.10.10.13/32`、`10.10.10.14/32`） | 最長一致の原則により、`/32` 指定のホストは `/24` より優先して `Osaka` に所属する |
| サイトリンク | `Default-Osaka`（`Cost=100`、間隔 `15` 分）、`DEFAULTIPSITELINK`（間隔 `180` 分） | サイト間の複製経路コストとスケジュール間隔を示す |
| DC 配置・GC・RODC | `DC01`/`DC02`/`DC2022`（既定サイト）、`DC03`/`RODC01`（`Osaka`）。全5台 `IsGlobalCatalog=True`、`RODC01` のみ `IsReadOnly=True` | 各サイトの DC 冗長性と GC・RODC の役割分担を一覧で確認できる |

画面22-2のサイトとサブネットの出力では、`Default-First-Site-Name` と `Osaka` の2サイトが定義され、`10.10.10.0/24` が `Default-First-Site-Name` に、より長いプレフィックスを持つ `10.10.10.13/32` と `10.10.10.14/32` が `Osaka` に割り当てられています。サイトリンクの出力では、`Default-Osaka` の `Cost` が `100`、複製間隔（`ReplicationFrequencyInMinutes`）が `15` 分、既定の `DEFAULTIPSITELINK` が `180` 分と設定されています。DC の出力では、`DC01`、`DC02`、`DC2022` が `Default-First-Site-Name` に、`DC03` と `RODC01` が `Osaka` に配置され、全5台が `IsGlobalCatalog=True`、`RODC01` のみが `IsReadOnly=True` であることが読み取れます。

さらに詳しく：[3.2 サイト配置・複製コスト・キャッシュのトレードオフ](#ch22-site-tradeoffs)、[第12章 2.1節](12-replication-topology.md#ch12-topology-components)、[第16章 2.4節](16-read-only-domain-controllers.md#ch16-prp)

<a id="ch22-ou-design" name="ch22-ou-design"></a>

### 2.4 OU の設計

組織単位（OU）を設計する目的は、**管理権限の委任範囲**と**グループポリシー（GPO）の適用単位**を明確に分け、将来の組織変更に耐えられる構造を作ることです[[3]](#ch22-ref-3)。

OU 設計で最も避けるべき失敗は、会社の組織図（本部・部・課・係）をそのまま OU 階層へ当てはめることです。組織改編や人事異動のたびにオブジェクトの移動や GPO リンクの張り替えが発生し、意図しないポリシー適用や委任漏れを引き起こします。代わりに、次の3つの原則で OU を設計します[[3]](#ch22-ref-3)[[8]](#ch22-ref-8)。

1. **Tier 0・Tier 1・Tier 2 の管理境界を最上位に置く**：管理基盤の中核となる資産（DC、[Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）、[特権アクセスワークステーション](../GLOSSARY.md#term-paw)（PAW）、Tier 0 管理アカウント）を収める `Admin`／`Tier 0` 系 OU と、サーバー群（Tier 1）、一般クライアント・一般ユーザー（Tier 2）を最上位で分離します（[第64章 1.3節](64-tier-model.md#ch64-administrative-boundaries)）。
2. **委任と GPO の要件があるときだけ子 OU を作る**：権限委任の担当者が同じで、適用する GPO も同じオブジェクト群は、1つの OU にまとめます。表示上の整理や検索のためだけに深い OU 階層を作る必要はありません。階層はおおむね3〜4階層以内に収めると、識別名（[DN](../GLOSSARY.md#term-dn)）の肥大化と GPO 継承の複雑化を防げます。
3. **ユーザーとコンピューターは、Tier の中で別の OU に分ける**：ユーザー構成の GPO とコンピューター構成の GPO は評価対象が異なるため、各 Tier の下を `Users`、`Workstations`、`Servers`、`Groups` のようにオブジェクト種別ごとの OU に分けると、GPO の適用範囲が分かりやすくなります。

Tier モデルと委任・GPO 適用を両立させる OU 階層の設計例を[図22-6](#figure-22-ad-design-decisions-06)に示します。

<a id="figure-22-ad-design-decisions-06" name="figure-22-ad-design-decisions-06"></a>

![図22-6 Tier モデルと委任・GPO 適用を両立させる OU 階層の設計例](../images/22-ad-design-decisions-06.png)

**図22-6**　Tier モデルと委任・GPO 適用を両立させる OU 階層の設計例

[図22-6](#figure-22-ad-design-decisions-06)のような OU 階層を機能させるうえで注意すべき点として、既定で存在する `CN=Users` と `CN=Computers` は OU ではなく汎用コンテナー（`container` クラス）であり、**GPO を直接リンクできません**。新しくドメイン参加したコンピューターや、場所を指定せずに作成したユーザーは既定でこれらのコンテナーに置かれるため、OU にリンクしたセキュリティベースラインやログオン拒否 GPO が適用されない空白が生じます。実運用では、新しく作成されるオブジェクトの既定の配置先を、`redircmp` および `redirusr` コマンドで専用の受け皿 OU（例：`OU=Staging,OU=Workstations`）へ切り替える判断が有効です[[3]](#ch22-ref-3)（[第42章 2.2節](42-core-group-policy.md#ch42-gpo-selection)）。

<a id="ch22-screen-verify-72-03-section" name="ch22-screen-verify-72-03-section"></a>

#### 2.4.1 OU 階層と GPO リンク・継承設定の表示

既存環境の OU 構造と GPO リンクの状況を確認するには、`Get-ADOrganizationalUnit` と `Get-GPInheritance` を組み合わせて確認します。ドメイン直下の主要な役割別 OU（4つの OU）の一覧と、各 OU の継承ブロックの有無（`Get-GPInheritance` の `GpoInheritanceBlocked`）とリンク済み GPO（同じく `GpoLinks`）を、列名 `BlockInheritance`、`LinkedGPOs` に付け替えて取得した例を[画面22-3](#ch22-screen-verify-72-03)に示します。

<a id="ch22-screen-verify-72-03" name="ch22-screen-verify-72-03"></a>

![画面22-3 OU 一覧と Get-GPInheritance による継承ブロック・リンク済み GPO の表示](../images/captures/VERIFY-22-03.png)

**画面22-3**　OU 一覧と Get-GPInheritance による継承ブロック・リンク済み GPO の表示

| 項目 | 画面の値 | 読み方 |
|---|---|---|
| ドメイン直下の OU | `Domain Controllers`、サーバー用・クライアント用・ユーザー用の4つの OU | 組織図ではなく、DC・サーバー・クライアント・ユーザーの役割別に上位 OU が分かれている |
| `BlockInheritance` | 4つの OU でいずれも `False` | 継承ブロックを使わず、上位から下位へ段階的に GPO を重ねる構成になっている |
| `LinkedGPOs` | `Domain Controllers` に既定の `Default Domain Controllers Policy` と DC 向け [Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（LAPS）設定 GPO、サーバー用・クライアント用 OU に役割別 LAPS 設定 GPO、ユーザー用 OU は空欄 | コンピューター系 OU には役割に応じた LAPS 設定 GPO がリンクされている。画面のコマンドは名前に `RDP` を含む GPO を除いて列を作るため、ユーザー用 OU の空欄は、そのような GPO を除いてリンクがないことを示す |

画面22-3の OU 一覧では、ドメイン直下に役割別の4つの OU（`Domain Controllers`、クライアント用、サーバー用、ユーザー用）が並び、組織図ではなくオブジェクトの役割ごとに分離されていることが確認できます。`Get-GPInheritance` の出力では、`Domain Controllers` に既定の `Default Domain Controllers Policy` と DC 向け LAPS 設定 GPO が、サーバー用・クライアント用の各 OU にもそれぞれの役割別 LAPS 設定 GPO がリンクされており、いずれの OU でも `BlockInheritance` は `False` です。ユーザー用 OU は `LinkedGPOs` が空欄で（名前に `RDP` を含む GPO を除いた表示のため、そのような GPO を除いてリンクがないことを示します）、`BlockInheritance` も `False` となっています。継承ブロックを使わずに上位からの共通ポリシーをそのまま受け取りつつ、役割に応じた GPO だけを必要な OU へ適切にリンクできているかどうかを、この出力から点検できます。

さらに詳しく：[3.3 OU 継承・Block Inheritance・Enforced と ACL の複雑化](#ch22-ou-gpo-tradeoffs)、[第41章 2.2節](41-administrative-delegation.md#ch41-delegation-components)、[第43章 2.2節](43-gpmc.md#ch43-console-tree)

<a id="ch22-group-design" name="ch22-group-design"></a>

### 2.5 グループの使い方

グループ設計の目的は、アクセス制御リスト（ACL）への個別ユーザーの直接登録をなくし、人事異動や役割変更に対して安全かつ追跡可能に権限を管理することです[[9]](#ch22-ref-9)。

AD のグループは「種類（Category）」と「スコープ（Scope）」の2軸で分類されます（[第34章 2.5節](34-security-principals.md#ch34-group-scopes)）。アクセス許可の割り当てには**セキュリティグループ**を使い、メール配信の宛先一覧には**配布グループ**を使います。配布グループは SID を持つものの、[アクセストークン](../GLOSSARY.md#term-access-token)のグループ一覧には入らないため、権限管理には使えません。

セキュリティグループの3つのスコープは、メンバーにできる対象と、権限を付与できる範囲が異なります[[9]](#ch22-ref-9)。

| スコープ | メンバーにできる対象（ネイティブモード） | 権限を付与できる範囲 | GC へのメンバー複製 | 主な役割（AGDLP／AGUDLP） |
|---|---|---|---|---|
| グローバル（Global） | 同一ドメインのユーザー・コンピューター・グローバルグループ | フォレスト内の全ドメインおよび信頼先ドメイン | しない（グループオブジェクト自体のみ） | 役割・職種・部署ごとのアカウント集約（G） |
| ユニバーサル（Universal） | フォレスト内全ドメインのアカウント・グローバルグループ・ユニバーサルグループ | フォレスト内の全ドメインおよび信頼先ドメイン | する（メンバー一覧も GC へ複製される） | 複数ドメインにまたがる役割グループの集約（U） |
| ドメインローカル（Domain Local） | フォレスト内全ドメインおよび信頼先ドメインのアカウント・グローバル／ユニバーサルグループ、同一ドメインのドメインローカルグループ | 同一ドメイン内のリソースのみ | しない | 特定のファイル共有や OU 委任などリソースごとの権限定義（DL） |

大規模環境でも権限管理が複雑になりにくい標準的な設計パターンが、**AGDLP**（単一ドメイン）および **AGUDLP**（複数ドメイン）です[[9]](#ch22-ref-9)。アカウント（A）を役割ごとのグローバルグループ（G）に入れ、複数ドメインをまたぐ場合はユニバーサルグループ（U）で束ね、リソースごとのドメインローカルグループ（DL）のメンバーとして追加したうえで、リソースの ACL に権限（P）を付与します。この構造を[図22-7](#figure-22-ad-design-decisions-07)に示します。

<a id="figure-22-ad-design-decisions-07" name="figure-22-ad-design-decisions-07"></a>

![図22-7 AGDLP および AGUDLP による役割グループとリソース権限グループの分離](../images/22-ad-design-decisions-07.png)

**図22-7**　AGDLP および AGUDLP による役割グループとリソース権限グループの分離

[図22-7](#figure-22-ad-design-decisions-07)のように役割グループ（G）とリソース権限グループ（DL）を分けると、利用者が部署を異動したときは所属する G を入れ替えるだけで、関連するすべてのリソースの権限が一括で切り替わります。また、リソースの ACL には DL だけが並ぶため、「誰がこの共有フォルダーの書き込み権を持つか」をファイルサーバーの ACL と AD グループから容易に監査できます。なお、ユニバーサルグループはメンバー変更のたびに GC へ複製されるため、単一ドメイン環境では乱用せず、AGDLP を基本とします。また、グループの入れ子が深くなりすぎるとアクセストークンの肥大化（Kerberos トークンサイズ上限への接近）や攻撃経路の把握困難を招くため、入れ子は AGDLP／AGUDLP の論理層に留めます（[第37章 2.3節](37-access-tokens.md#ch37-token-fields)）。

さらに詳しく：[第34章 2.5節](34-security-principals.md#ch34-group-scopes)、[第37章 2.3節](37-access-tokens.md#ch37-token-fields)

<a id="ch22-service-accounts" name="ch22-service-accounts"></a>

### 2.6 サービスアカウントの選び方（gMSA、dMSA）

サービスアカウントの設計は、人が管理する固定パスワードと SPN の組み合わせをなくし、パスワードの陳腐化や Kerberoasting 攻撃のリスクを下げるための判断です[[10]](#ch22-ref-10)。

従来の運用では、通常のユーザーアカウントにサービスプリンシパル名（SPN）を登録し、「パスワードを無期限にする」設定でサービスを動かす例が多く見られました。しかし、SPN を持つ通常ユーザーアカウントは、Kerberoasting の標的になります。ドメイン内の認証済みユーザーであれば、そのアカウント宛てのチケット付与サービス（TGS）チケットを要求でき、攻撃者はそのチケットをオフラインで辞書攻撃にかけられます（[第62章 3.2節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection)）。また、担当者が手動でパスワードを変更しようとするとサービス停止のリスクがあるため、何年も同じパスワードが使われ続ける温床になります。

現在の Windows Server 環境では、サービスアカウントを次の種類から用途と環境に合わせて選びます[[10]](#ch22-ref-10)[[11]](#ch22-ref-11)（仕組みの詳細は[第35章](35-managed-service-accounts.md#ch35-overview)）。

| 種類 | パスワード管理 | 複数サーバー共有 | 適する用途と前提条件 |
|---|---|---|---|
| コンピューターアカウント（`NetworkService`／`LocalSystem`） | OS が30日ごとに自動更新（120文字相当の強力な秘密） | 不可（ホスト単位） | 単一サーバー上で完結し、ネットワーク上ではホストのコンピューターアカウントとして認証すれば足りるサービス |
| グループ管理サービスアカウント（gMSA） | KDS ルート鍵から導いた鍵で、DC 上のキー配布サービス（KDS）がパスワードを算出し、既定で30日ごとに自動更新[[10]](#ch22-ref-10) | 可（`PrincipalsAllowedToRetrieveManagedPassword` で許可したホスト群） | 負荷分散された Internet Information Services（IIS）や SQL Server、スケジュールタスクなど、独立したサービス ID が必要な標準の選択肢。Windows Server 2012 以降の DC と KDS ルート鍵が必要 |
| 委任管理サービスアカウント（dMSA） | AD が自動管理。認証時にホストのコンピューターアカウントと結合して保護 | 可（許可されたホストのみ） | Windows Server 2025 で追加。`New-ADServiceAccount -CreateDelegatedServiceAccount` で新規に作成できるほか、既存の通常ユーザーサービスアカウントを置き換える移行機能（`Start-ADServiceAccountMigration`）を備え、ホスト外での資格情報流用を防止[[11]](#ch22-ref-11)[[20]](#ch22-ref-20) |
| スタンドアロン管理サービスアカウント（[sMSA](../GLOSSARY.md#term-smsa)） | OS が自動更新 | 不可（1台のみ） | 単一サーバー専用だが、運用の一貫性から新規作成では gMSA を選ぶのが一般的 |
| 通常のユーザーアカウント | 手動管理（自動更新なし） | 可（ただし露出リスク大） | gMSA／dMSA に非対応のレガシーアプリなど、やむを得ない例外のみ。長いランダムパスワード、AES 専用設定、ログオン制限、定期更新手順が必須 |

サービスアカウントの選定フローを[図22-8](#figure-22-ad-design-decisions-08)に示します。

<a id="figure-22-ad-design-decisions-08" name="figure-22-ad-design-decisions-08"></a>

![図22-8 サービスアカウントの選定フロー（コンピューターアカウント・gMSA・dMSA）](../images/22-ad-design-decisions-08.png)

**図22-8**　サービスアカウントの選定フロー（コンピューターアカウント・gMSA・dMSA）

[図22-8](#figure-22-ad-design-decisions-08)に沿って、まず独立したサービス ID が必要かを確認し、不要であればホストのコンピューターアカウント（`NetworkService` など）で運用します。独立した ID が必要な場合、Windows Server 2025 環境で既存の通常ユーザーサービスアカウントを移行するなら dMSA を、新規に標準的なサービス ID を作るなら gMSA（または対応環境なら dMSA）を選びます[[10]](#ch22-ref-10)[[11]](#ch22-ref-11)。通常ユーザーアカウントは、技術的に代替手段がない例外として一覧に記録して管理し、定期的に棚卸しします。

gMSA の作成には KDS ルート鍵が必要ですが、Windows Server 2025 の DC でルート鍵がない状態から gMSA を作成すると、エラーにならず、作成時にルート鍵がオンデマンドで生成されます（[第35章](35-managed-service-accounts.md#ch35-screen-verify-35-15)）。

さらに詳しく：[第35章 2.2節](35-managed-service-accounts.md#ch35-managed-account-types)、[第35章 2.5節](35-managed-service-accounts.md#ch35-dmsa-host-identity)

<a id="ch22-naming-delegation" name="ch22-naming-delegation"></a>

### 2.7 名前の付け方の指針と委任の設計の型

命名規則と権限委任の型を最初に決めておく目的は、オブジェクトの数が増えても「どの Tier に属し、何の用途で、誰が管理するか」を名前と構造だけで即座に判別できるようにすることです。

#### 2.7.1 名前の付け方の指針

命名規則は、**誤操作の防止と自動監査の容易さ**のために設計します。特に Tier モデルを運用する環境では、アカウントやグループ、GPO の名前に Tier と役割を示すプレフィックスを付けると、管理ツールやイベントログ上で逸脱を素早く見つけられます。

| 対象 | 命名パターンの例 | 盛り込む情報と設計上の意図 |
|---|---|---|
| 管理アカウント | `adm-t0-yamada`、`adm-t1-sato`、`adm-t2-suzuki` | 一般業務アカウント（`yamada`）と明確に分離し、Tier 0・1・2 の別を先頭で判別する |
| サーバー・クライアント | `DC01`、`T0-PAW-01`、`T1-APP-01`、`T2-PC-0042` | 役割と Tier をホスト名に含める。個人情報（利用者氏名）や頻繁に変わる部署名は避ける |
| グループ | `GG-Role-Helpdesk`、`DL-Res-FileShare-Sales-RW`、`DL-Deleg-T2-Workstations-Join` | スコープ（`GG`/`UG`/`DL`）、区分（役割・リソース・委任）、対象、権限種別（`RO`/`RW`）を明示する |
| GPO | `T0-C-DC-Baseline`、`T1-C-Server-LAPS`、`T2-U-DriveMap` | 対象 Tier、構成区分（`C`=コンピューター／`U`=ユーザー／`CU`=両方）、目的を示す。番号だけの名前は避ける |
| サービスアカウント | `gmsa-iis-portal`、`dmsa-app-billing` | アカウント種別と利用アプリを明示する（sAMAccountName の15文字制約に注意） |

#### 2.7.2 委任の設計の型

日常の運用（パスワードリセット、コンピューターのドメイン参加、OU 内のユーザー作成など）を `Domain Admins` や `Account Operators` を使わずに行うには、最小権限に基づく委任の型を定めます[[3]](#ch22-ref-3)[[8]](#ch22-ref-8)（内部の ACL 構造は[第41章](41-administrative-delegation.md#ch41-overview)）。

委任の型は、次の4点で決まります。

1. **個別ユーザーへ直接委任しない**：必ず委任専用のドメインローカルグループ（例：`DL-Deleg-T2-Users-PwdReset`）を作り、そのグループに OU 上の権限を付与します。実際の担当者は役割のグローバルグループ経由で所属させます。
2. **組み込みの汎用オペレーターグループを使わない**：`Account Operators`、`Server Operators`、`Backup Operators`、`Print Operators` は権限範囲が広すぎたり、DC へのログオン権や保護対象外オブジェクトの操作権を含んだりするため、新規の委任には使いません。
3. **権限をオブジェクトクラスと属性単位で絞る**：`GenericAll`（フルコントロール）を OU 全体に与えるのではなく、「ユーザーオブジェクトのパスワードリセット（`Reset Password` 拡張権限）と `pwdLastSet` の書き込み」「コンピューターオブジェクトの作成と参加に必要な属性の書き込み」のように必要最小限の[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）だけを付与します。
4. **Tier をまたぐ委任を禁止する**：Tier 2 のヘルプデスクに Tier 1 サーバーや Tier 0 管理アカウントの OU に対するリセット権限を与えないように、委任先 OU を Tier 境界の内側へ限定します。なお、[`AdminSDHolder`](../GLOSSARY.md#term-adminsdholder) により保護される特権アカウント（`adminCount=1`）は、OU からの継承が無効化されるため、下位 OU の委任では操作できません（[第41章 2.6節](41-administrative-delegation.md#ch41-protected-inheritance)）。

委任の設計の型と `AdminSDHolder` による保護境界の関係を[図22-9](#figure-22-ad-design-decisions-09)に示します。

<a id="figure-22-ad-design-decisions-09" name="figure-22-ad-design-decisions-09"></a>

![図22-9 役割グループ単位の最小権限委任の型と AdminSDHolder の保護境界](../images/22-ad-design-decisions-09.png)

**図22-9**　役割グループ単位の最小権限委任の型と AdminSDHolder の保護境界

[図22-9](#figure-22-ad-design-decisions-09)が示すように、担当者は役割のグローバルグループと委任用ドメインローカルグループを介して対象 OU の最小権限だけを受け取り、`AdminSDHolder` の保護対象（`adminCount=1`）には下位 OU の委任が及ばない境界が保たれます。

さらに詳しく：[第41章 2.2節](41-administrative-delegation.md#ch41-delegation-components)、[第41章 2.6節](41-administrative-delegation.md#ch41-protected-inheritance)

<a id="ch22-ov-reading" name="ch22-ov-reading"></a>

### 2.8 状態の確認に使う値とコマンド

既存環境の設計状態を読み取り、設計基準とのずれを確認するときに使う主な値とコマンドを次の表にまとめます。

| 確認する設計項目 | 見る値・属性 | 確認コマンドの例 |
|---|---|---|
| フォレスト・ドメイン構成と FSMO | `ForestMode`、`DomainMode`、`RootDomain`、`NetBIOSName`、各 FSMO ホスト | `Get-ADForest`、`Get-ADDomain` |
| サイト・サブネット・サイトリンク | サイト名、サブネットのプレフィックス、`Cost`、`ReplicationFrequencyInMinutes` | `Get-ADReplicationSite -Filter *`、`Get-ADReplicationSubnet -Filter *`、`Get-ADReplicationSiteLink -Filter *` |
| DC・GC・RODC 配置 | `Site`、`IPv4Address`、`IsGlobalCatalog`、`IsReadOnly`、`OperatingSystem` | `Get-ADDomainController -Filter *` |
| OU 構造と GPO リンク・継承 | `DistinguishedName`、`GpoInheritanceBlocked`、`GpoLinks` | `Get-ADOrganizationalUnit -Filter *`、`Get-GPInheritance -Target <DN>` |
| 既定コンテナーのリダイレクト状態 | `UsersContainer`、`ComputersContainer`（`wellKnownObjects` 属性） | `Get-ADDomain \| Select-Object UsersContainer,ComputersContainer` |
| OU の明示的委任 ACE | `IsInherited=False` の `IdentityReference`、`ActiveDirectoryRights`、`AccessControlType` | `(Get-Acl "AD:\<OU-DN>").Access \| Where-Object { -not $_.IsInherited }` |
| グループのスコープ分布 | `GroupCategory`、`GroupScope` ごとの件数 | `Get-ADGroup -Filter * \| Group-Object GroupCategory,GroupScope` |
| 管理サービスアカウントと SPN 付きユーザー | `Get-ADServiceAccount` の一覧、`servicePrincipalName` を持つユーザーと `PasswordNeverExpires` | `Get-ADServiceAccount -Filter *`、`Get-ADUser -LDAPFilter '(servicePrincipalName=*)' -Properties servicePrincipalName,PasswordNeverExpires,adminCount` |

<a id="ch22-details" name="ch22-details"></a>

## 3. 詳細：設計判断を支える内部の制約とトレードオフ

<a id="ch22-internal-boundaries" name="ch22-internal-boundaries"></a>

### 3.1 境界と識別子の内部構造

前提：[2.1 フォレストとドメインの数](#ch22-forest-domain-count)、[2.2 DNS の名前の付け方](#ch22-dns-naming)

「ドメインはセキュリティ境界にならない」「ドメイン名変更やフォレスト再編は高コストになる」という設計原則は、AD DS のパーティション構造と識別子の結合仕様から導かれます[[2]](#ch22-ref-2)[[12]](#ch22-ref-12)。

#### 3.1.1 フォレストがセキュリティ境界でありドメインが管理境界に留まる内部理由

同一フォレスト内の複数ドメインは、独立したドメイン NC（`DC=child,DC=example,DC=com` など）を持つ一方で、次の基盤をフォレスト全体で共有します[[2]](#ch22-ref-2)。

- **スキーマ NC（`CN=Schema,CN=Configuration,...`）と構成 NC（`CN=Configuration,...`）**：すべての書き込み可能 DC がコピーを持ち、`Enterprise Admins` と `Schema Admins` がフォレスト全体のクラス定義、サイト構造、AD CS の公開テンプレート、認証ポリシーなどを制御します。
- **フォレスト内の暗黙の推移信頼と SID フィルタリングの非適用**：同一フォレスト内のドメイン間信頼では、既定で [SID 履歴](../GLOSSARY.md#term-sid-history)（`sIDHistory`）のフィルタリングが行われません。子ドメインの DC を完全に掌握した攻撃者が、子ドメインの `krbtgt` 鍵を使って親ドメインの `Enterprise Admins` の SID を `ExtraSids` として組み込んだチケットを偽造すると、フォレストルートドメインへ権限昇格できます（[第29章 2.3節](29-trusts.md#ch29-tdo-and-trust-keys)、[第62章 3.2節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection)）。
- **グローバルカタログの検索範囲と複製**：GC はフォレスト内全ドメインのオブジェクトの[部分属性セット](../GLOSSARY.md#term-pas)を保持するため、属性の機密分離をドメイン単位で完結させることもできません。

フォレスト内で共有されるパーティションと、ドメイン境界を越えてほかのドメインの管理権限へ到達し得る構造を[図22-10](#figure-22-ad-design-decisions-10)に示します。

<a id="figure-22-ad-design-decisions-10" name="figure-22-ad-design-decisions-10"></a>

![図22-10 フォレスト内の共有パーティションとドメイン境界を越える制御経路](../images/22-ad-design-decisions-10.png)

**図22-10**　フォレスト内の共有パーティションとドメイン境界を越える制御経路

[図22-10](#figure-22-ad-design-decisions-10)が示すように、スキーマや構成パーティションはフォレスト全体で共有され、ドメイン境界を越えてほかのドメインの管理権限へ到達し得る経路が存在します。このため、互いに信頼できない管理者集団を隔離したい場合や、法規制により管理基盤そのものを分けなければならない場合は、子ドメインではなく別フォレストを設計します[[2]](#ch22-ref-2)。

#### 3.1.2 名前空間変更・フォレスト再編が高コストになる結合点

一度構築したドメインの DNS 名やフォレスト構造を変更しようとすると、AD 内部のオブジェクト名だけでなく、次のような外部との結び付きが一斉に影響を受けます[[12]](#ch22-ref-12)（詳細は[第28章](28-domain-rename.md#ch28-overview)および[第75章](75-forest-restructuring-migration.md#ch75-overview)）。

- **PKI（AD CS）と証明書**：エンタープライズ CA は構成 NC に発行情報を持ち、発行済み証明書のサブジェクト代替名（SAN）、[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）配布ポイント（[CDP](../GLOSSARY.md#term-cdp)）、機関情報アクセス（AIA）にドメイン名やホスト名が埋め込まれます。ドメイン名を変えても CA を再インストールする必要はありませんが、新しい名前に合わせて CA を再構成する必要があります[[14]](#ch22-ref-14)。CDP と AIA のどちらかが [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）の URL だけの CA では、古い LDAP の URL がドメイン名の変更後に無効になり、その CA が発行した証明書が使えなくなります。この場合は、CA 階層と発行済みの証明書を更新し直す必要があります[[12]](#ch22-ref-12)（[第28章 2.5.6節](28-domain-rename.md#ch28-name-dependencies-1a51c63)）。
- **SPN とアプリケーション設定**：Kerberos 認証を使うサービスは `HTTP/app.ad.example.com` のような SPN や LDAP 接続先 DN、構成ファイルにドメイン名を持ちます。
- **GPO**：GPO のリンク（`gPLink`）と、GPO が [SYSVOL](../GLOSSARY.md#term-sysvol) 上のテンプレートのフォルダーを指す UNC パス（`gPCFileSysPath`）は、DNS ドメイン名を含みます[[12]](#ch22-ref-12)。
- **DFS のパス、フォルダーリダイレクト、移動ユーザープロファイル**：ドメインベースの DFS 名前空間のパスは `\\<NetBIOS ドメイン名>\<ルート名>` か `\\<DNS ドメイン名>\<ルート名>` の形でドメイン名を含みます[[18]](#ch22-ref-18)。この名前空間のパスに置いた[フォルダーリダイレクト](../GLOSSARY.md#term-folder-redirection)や移動ユーザープロファイルは、使っている名前が変わると動かなくなります。移動ユーザープロファイルでは、パスを直すまでユーザーがログオンできません[[12]](#ch22-ref-12)（[第28章 2.5節](28-domain-rename.md#ch28-name-dependencies)）。
- **ドメイン SID と ACL**：フォレスト間の移行では新しいドメイン SID が発行されるため、ファイルサーバーやデータベースの ACL 変換、`sIDHistory` の一時利用、プロファイル変換が必要になります。
- **クラウド同期（Microsoft Entra Connect）**：オンプレミスのオブジェクトグローバル一意識別子（GUID）や不変 ID（[`sourceAnchor`](../GLOSSARY.md#term-source-anchor)）、UPN サフィックスがクラウド側アカウントと紐付くため、名前空間やフォレストの変更は同期の再設計を伴います。

<a id="ch22-site-tradeoffs" name="ch22-site-tradeoffs"></a>

### 3.2 サイト配置・複製コスト・キャッシュのトレードオフ

前提：[2.3 サイトと DC の配置（RODC を含む）](#ch22-site-dc-placement)

サイトと DC の配置には、認証の速さ、複製の一貫性、WAN 帯域の節約、物理セキュリティのあいだで明確なトレードオフがあります[[6]](#ch22-ref-6)[[7]](#ch22-ref-7)。

- **サイトリンクの複製間隔と通知**：サイト内複製は変更通知までの待機（既定15秒）とパートナーごとの通知間隔（既定3秒）があるため、サイト内の収束はおおむね数十秒以内ですが、サイト間複製は既定で通知が無効であり、サイトリンクの複製間隔（既定180分、最小15分）に従ってスケジュール実行されます（[第12章 2.3節](12-replication-topology.md#ch12-site-links)）。WAN 帯域に十分な余裕がある環境では、サイトリンクの `options` 属性に `USE_NOTIFY`（ビット値 `0x1`）を設定してサイト間でも変更通知を有効にすることで、パスワード変更やアカウントロック解除の反映を速められます。一方、帯域が細い拠点で安易に有効にすると、サイトリンクのスケジュールを待たずに変更のたびに複製が起こり、細い回線を使う回数が増えます。変更通知を有効にしても、サイト間の複製は圧縮されたままです[[19]](#ch22-ref-19)。
- **GC 配置と UGMC のトレードオフ**：単一ドメインでは全 DC を GC にしても追加の複製トラフィックは発生しません。複数ドメイン環境では、GC は他ドメインの部分属性セットも複製するため、帯域の細い拠点に GC を置くと複製負荷が増えます。その代替であるユニバーサルグループメンバーシップキャッシュ（UGMC）は、ログオン時に最寄り GC から取得したユニバーサルグループ情報をサイト内で既定8時間キャッシュしますが、グループ所属の変更が最大8時間反映されない点と、アプリケーションの GC ポート（TCP 3268／3269）への直接検索は代替できない点を理解して使います[[6]](#ch22-ref-6)。
- **RODC のパスワード複製ポリシー（PRP）**：RODC は「拒否リスト（Denied RODC Password Replication Group）」を「許可リスト（Allowed RODC Password Replication Group）」より優先して評価します[[7]](#ch22-ref-7)。特権アカウントは既定で拒否リストに入りますが、拠点の一般ユーザーをすべて許可すると、RODC が盗難された際にキャッシュ済みの全アカウントのパスワードをリセットする範囲が広がります。RODC を置く拠点では、実際にその拠点でサインインするユーザーとコンピューターだけを許可グループへ入れる運用設計が不可欠です。

<a id="ch22-ou-gpo-tradeoffs" name="ch22-ou-gpo-tradeoffs"></a>

### 3.3 OU 継承・Block Inheritance・Enforced と ACL の複雑化

前提：[2.4 OU の設計](#ch22-ou-design)、[2.7 名前の付け方の指針と委任の設計の型](#ch22-naming-delegation)

OU 構造の運用が成り立たなくなる典型的な原因は、例外対応のために `Block Inheritance`（継承のブロック）と `Enforced`（強制）を重ねて使うことです。

- **継承ブロックの連鎖**：上位 OU にリンクした GPO を特定の端末だけ除外したいときに安易に `Block Inheritance` を使うと、後から上位 OU に追加した全社共通のセキュリティ GPO まで遮断されます。これを回避するために上位 GPO へ `Enforced` を付けると、適用順序が逆転して管理者が[ポリシーの結果セット](../GLOSSARY.md#term-rsop)（RSoP）を予測しにくくなります。例外が必要な場合は、継承を遮断するのではなく、OU を横並び（兄弟 OU）に分けるか、セキュリティフィルター（専用グループに対する `Apply Group Policy` の制御）で対象を絞るのが原則です。
- **既定の誤削除防止 ACE の読み取り**：AD 管理ツールで OU を作成すると、既定で「誤って削除されないようにオブジェクトを保護する（Protect object from accidental deletion）」が有効になります。内部的には、その OU 自身の ACL に、`Everyone` に対する `Delete` と `DeleteTree` の**明示的な拒否（Deny）ACE** が追加されます[[21]](#ch22-ref-21)。したがって、OU の明示的 ACE をスクリプトで棚卸ししたときに `Everyone` が表示されても、即座に「過剰な許可が与えられている」と判断しないでください。`AccessControlType` が `Deny` で権利が削除保護のみであれば正常な保護設定であり、`Allow` の書き込み・変更権限が付いていないかを区別して読み取ります。

実機で確かめる：[4.2 既定コンテナーのリダイレクト有無と OU 委任 ACE を読み取る](#ch22-ho-container-delegation)

<a id="ch22-values" name="ch22-values"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.1 フォレストとドメインの数](#ch22-forest-domain-count)〜[2.7 名前の付け方の指針と委任の設計の型](#ch22-naming-delegation)

AD DS の設計判断に関わる主な既定値・制約・上限を次の表にまとめます[[1]](#ch22-ref-1)[[6]](#ch22-ref-6)[[9]](#ch22-ref-9)[[10]](#ch22-ref-10)。

| 項目 | 既定値・制約・上限 | 設計上の意味 |
|---|---|---|
| NetBIOS ドメイン名・アカウント名（`sAMAccountName`） | NetBIOS 名は最大15バイト。コンピューター・gMSA の `sAMAccountName` は末尾の `$` を含め最大16文字（名前部分は15文字） | 命名規則でプレフィックスを長くしすぎると、gMSA 名やホスト名が切り詰めや重複を起こす |
| DNS ラベルおよび完全修飾ドメイン名（FQDN）長 | 各ラベル最大63バイト、FQDN 全体で最大255バイト（[AD ドメイン](../GLOSSARY.md#term-domain) DNS 名は実用上64文字未満を推奨） | 深いサブドメインの多段ネストは避ける |
| サイトリンクの既定コストと複製間隔 | `DEFAULTIPSITELINK` の既定コストは `100`、複製間隔は `180` 分（設定可能範囲は `15`〜`10080` 分） | 拠点間の帯域・遅延に応じてコストと間隔を調整し、既定リンクをそのまま放置しない |
| サイト間変更通知（`options` ビット） | 既定はオフ（`0`）。`USE_NOTIFY` はビット値 `0x1` | 高速 WAN 環境で収束を速めたい場合のみ明示的に有効化する |
| UGMC のキャッシュ有効期間 | 既定 `8` 時間（480分） | 複数ドメイン環境で GC を置けない小規模サイトでのみ検討する |
| セキュリティグループのトークン上限 | 1 ユーザーのアクセストークン内のグループ SID 配列上限は `1,024` 個（約 `1,010` グループ以上で失敗するおそれがあり、正確な数はログオンの種類と OS で変わる）。これとは別に Kerberos の `MaxTokenSize` は Windows Server 2012 以降既定 `48,000` バイト | 過剰なグループ所属や深い入れ子を避け、AGDLP／AGUDLP で整理する（`MaxTokenSize` を増やしても `1,024` 個の SID 上限は緩和されない） |
| gMSA／dMSA のパスワード更新間隔 | 既定 `30` 日（gMSA は作成時に `New-ADServiceAccount -ManagedPasswordIntervalInDays` で日数を指定可能。`msDS-ManagedPasswordInterval` 属性は作成後変更不可で、変更には削除・再作成が必要）[[10]](#ch22-ref-10)[[13]](#ch22-ref-13) | 手動更新の不要化と秘密の定期更新を両立する。更新間隔は作成前に確定する |
| 既定コンテナーの GPO リンク可否 | `CN=Users`、`CN=Computers` には GPO を直接リンク不可 | `redircmp`／`redirusr` で受け皿 OU へリダイレクトするか、参加後すぐ専用 OU へ移動する運用を設ける |

<a id="ch22-hands-on" name="ch22-hands-on"></a>

## 4. 実機で確かめる：既存環境の設計と委任・アカウント構成の読み取り

<a id="ch22-ho-tools" name="ch22-ho-tools"></a>

### 4.1 道具、権限、確認環境

| 項目 | 内容 |
|---|---|
| 実行環境 | Active Directory PowerShell モジュール（Remote Server Administration Tools（RSAT）または DC 上の管理シェル）が導入された端末、または DC |
| 必要な権限 | 一般のドメインユーザー（`Authenticated Users`）でも多くの属性は読み取れますが、すべての OU の ACL や属性を漏れなく確認するため、読み取り権限を持つ管理アカウントで実行します |
| 確認する項目 | 既定コンテナーのリダイレクト状態と OU の明示的 ACE（[4.2節](#ch22-ho-container-delegation)）、グループスコープ分布・管理サービスアカウント・SPN 付きユーザー（[4.3節](#ch22-ho-groups-spn)）（フォレスト・サイト・OU の基本表示は[2.1.1節](#ch22-screen-verify-72-01-section)、[2.3.1節](#ch22-screen-verify-72-02-section)、[2.4.1節](#ch22-screen-verify-72-03-section)を参照） |
| 状態の変更 | なし（読み取りのみ） |

<a id="ch22-ho-container-delegation" name="ch22-ho-container-delegation"></a>

### 4.2 既定コンテナーのリダイレクト有無と OU 委任 ACE を読み取る

既存のドメインで、新規作成されるユーザー・コンピューターの既定配置先がリダイレクトされているか、および各 OU にどのような非継承 ACE が設定されているかを次のコマンドで一括確認してください。

```powershell
# 既定コンテナー（Users / Computers）のリダイレクト有無を確認する
Get-ADDomain | Select-Object UsersContainer,ComputersContainer

# 各OUの明示的（非継承）ACEのうち、既定の特権主体以外のエントリを集計する
Get-ADOrganizationalUnit -Filter * | ForEach-Object {
    $acl = Get-Acl -Path ("AD:\" + $_.DistinguishedName)
    $explicit = $acl.Access | Where-Object {
        -not $_.IsInherited -and
        $_.IdentityReference -notmatch 'SYSTEM|Domain Admins|Enterprise Admins|Administrators|Account Operators|Print Operators|Server Operators'
    }
    [PSCustomObject]@{
        OU                    = $_.Name
        ExplicitDelegatedACEs = @($explicit).Count
        Principals            = (($explicit.IdentityReference | Select-Object -Unique) -join ', ')
    }
} | Format-Table -AutoSize
```

実行結果を[画面22-4](#ch22-screen-verify-72-04)に示します。画面のコマンドは、`Get-ADOrganizationalUnit` の結果をドメイン直下の 4 つの OU に絞って実行したもので、上のコードをそのまま実行すると、画面より多くの OU の行が出力されます。

<a id="ch22-screen-verify-72-04" name="ch22-screen-verify-72-04"></a>

![画面22-4 既定コンテナーの配置先と各 OU の明示的非継承 ACE 一覧の表示](../images/captures/VERIFY-22-04.png)

**画面22-4**　既定コンテナーの配置先と各 OU の明示的非継承 ACE 一覧の表示

| 項目 | 画面の値 | 読み方 |
|---|---|---|
| `UsersContainer` / `ComputersContainer` | `CN=Users,...` / `CN=Computers,...` | `redirusr`／`redircmp` によるリダイレクトが未実施の状態 |
| `Domain Controllers` の `ExplicitDelegatedACEs` | `2` 件（`ENTERPRISE DOMAIN CONTROLLERS`、`Authenticated Users`） | 既定の読み取り系 ACE のみの状態 |
| 役割別 OU の `ExplicitDelegatedACEs` | `3` 件（ユーザー用 OU）〜`6` 件（サーバー用・クライアント用 OU）。先頭に `Everyone` を含む | `Everyone` は誤削除防止の明示的 `Deny` ACE の場合が多い。`Allow` 書き込み権の有無を次コマンドで判別する |

画面22-4の既定コンテナーの出力では、`UsersContainer` が `CN=Users,...`、`ComputersContainer` が `CN=Computers,...` となっており、`redirusr` および `redircmp` によるリダイレクトが行われていないことが分かります。この状態では、場所を指定せずにドメイン参加したコンピューターが `CN=Computers` に入り、OU にリンクした GPO が適用されないため、実運用では、リダイレクトを実施するか、参加時に OU を指定することをルールにしてください。

OU の ACE の出力では、役割別の4つの OU について明示的 ACE 数（`ExplicitDelegatedACEs`）とプリンシパルの一覧が表示されています。`Domain Controllers` は `2` 件（`NT AUTHORITY\ENTERPRISE DOMAIN CONTROLLERS` と `NT AUTHORITY\Authenticated Users` の既定の読み取り系 ACE）です。一方、ユーザー用 OU は `3` 件、サーバー用・クライアント用の各 OU は `6` 件となり、先頭に `Everyone` が含まれています。ここで重要なのは、先頭に表示された `Everyone` を直ちに危険な委任と誤認しないことです。この `Everyone` の ACE は、[3.3節](#ch22-ou-gpo-tradeoffs)で説明した誤削除防止の拒否 ACE です。また、サーバー用・クライアント用の各 OU のように ACE 数が `6` 件へ増えている OU では、Windows LAPS のパスワード読み取りやコンピューター自己書き込みなどの追加 ACE が含まれている可能性があります。実際の設計監査では、次のコマンドで `AccessControlType`（`Allow` か `Deny` か）と `ActiveDirectoryRights` まで展開し、意図しない `Allow` 書き込み権が混入していないかを確かめてください。

```powershell
# 特定OUの明示的ACEをAllow/Denyと権限内容まで展開して確認する
(Get-Acl "AD:\OU=Servers,DC=ad,DC=example,DC=com").Access |
    Where-Object { -not $_.IsInherited } |
    Select-Object IdentityReference,AccessControlType,ActiveDirectoryRights,ObjectType |
    Format-Table -AutoSize
```

OU に付与した委任 ACE は、子孫の `user` クラスだけへ継承されます。保護グループへの所属後は、SDProp（Security Descriptor Propagator）が継承を遮断して `AdminSDHolder` の ACL で上書きします。この前後の成否の変化は、[第41章](41-administrative-delegation.md#ch41-screen-verify-41-16)の実機画面で確認できます。

<a id="ch22-ho-groups-spn" name="ch22-ho-groups-spn"></a>

### 4.3 グループ構成・サービスアカウント・SPN 付きユーザーを監査する

グループのスコープ分布、管理サービスアカウント（gMSA／dMSA）の導入状況、および SPN が登録された通常ユーザーアカウントの有無を次の3つのコマンドで横断的に監査してください。

```powershell
# グループの種類・スコープごとの件数を集計する
Get-ADGroup -Filter * |
    Group-Object GroupCategory,GroupScope |
    Select-Object Count,Name |
    Sort-Object Name |
    Format-Table -AutoSize

# 管理サービスアカウント（gMSA / dMSA / sMSA）の一覧を確認する
Get-ADServiceAccount -Filter * -Properties PrincipalsAllowedToRetrieveManagedPassword |
    Select-Object Name,ObjectClass,Enabled,SamAccountName |
    Format-Table -AutoSize

# SPNが設定されているユーザーアカウントを抽出する
Get-ADUser -LDAPFilter '(servicePrincipalName=*)' -Properties servicePrincipalName,PasswordNeverExpires,adminCount |
    Select-Object SamAccountName,Enabled,PasswordNeverExpires,adminCount,@{N='SPNCount';E={$_.servicePrincipalName.Count}} |
    Format-Table -AutoSize
```

実行結果を[画面22-5](#ch22-screen-verify-72-05)に示します。

<a id="ch22-screen-verify-72-05" name="ch22-screen-verify-72-05"></a>

![画面22-5 グループスコープ分布・管理サービスアカウント・SPN 付きユーザーの監査出力](../images/captures/VERIFY-22-05.png)

**画面22-5**　グループスコープ分布・管理サービスアカウント・SPN 付きユーザーの監査出力

| 項目 | 画面の値 | 読み方 |
|---|---|---|
| グループスコープ内訳 | `Security, DomainLocal` 34件、`Security, Global` 14件、`Security, Universal` 4件（配布グループ0件） | ドメインの作成時に既定で作られるグループがほとんどを占める（ユニバーサルの4件は Enterprise Admins などの既定のグループ）。AGDLP の構造は件数ではなく、ドメインローカルグループのメンバーにグローバルグループが入っているかで確かめる |
| `Get-ADServiceAccount` | 出力なし（0件） | この出力例には gMSA も dMSA もない |
| SPN 付きユーザー（`servicePrincipalName=*`） | `krbtgt`（`Enabled=False`、`adminCount=1`、`SPNCount=1`）のみ | 業務用の通常ユーザーに SPN が登録されておらず、Kerberoasting 対象の固定鍵アカウントは存在しない |

画面22-5のグループスコープの集計では、セキュリティグループの内訳が `Security, DomainLocal` が `34` 件、`Security, Global` が `14` 件、`Security, Universal` が `4` 件と集計され、配布グループは0件であることが分かります。この件数のほとんどは、ドメインを作成したときに既定で作られるグループです。ドメインローカルグループには、Builtin コンテナーと Users コンテナーの Administrators、Backup Operators、DnsAdmins などがあります。グローバルグループには、Domain Admins や Domain Users などがあります。ユニバーサルグループには、Enterprise Admins、Schema Admins、Enterprise Read-only Domain Controllers、Enterprise Key Admins があります[[9]](#ch22-ref-9)。スコープごとの件数からは、業務用のグループを AGDLP の形で入れ子にしているかは分かりません。AGDLP の構造は、ドメインローカルグループのメンバーにグローバルグループが入っているか（`Get-ADGroupMember`）で確かめます。

2つ目のコマンド（`Get-ADServiceAccount`）には出力がなく、この例には gMSA も dMSA もないことが分かります。続いて3つ目のコマンドの出力では、SPN を持つユーザーアカウントとして `krbtgt`（`Enabled=False`、`PasswordNeverExpires=False`、`adminCount=1`、`SPNCount=1`）のみが表示されています。`krbtgt` は Kerberos [キー配布センター](../GLOSSARY.md#term-kdc)が内部で使う組み込みアカウントであり、常に無効状態かつ `kadmin/changepw` の SPN を1件持つのが正常です。業務用の通常ユーザーアカウントがこの一覧に現れていないため、Kerberoasting の標的になる固定パスワード付きサービスアカウントは存在しない状態だと判断できます。新しい業務サービスを追加するときは、通常ユーザーに SPN を付与せず、最初から gMSA または dMSA で設計してください。

<a id="ch22-summary" name="ch22-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
|---|---|---|
| フォレストとドメインの数は、どのような基準で決めるか | AD DS のセキュリティ境界はドメインではなくフォレストであるため、単一フォレスト・単一ドメインを基本とし、複数フォレストは厳格な管理分離・法規制・買収統合・テスト隔離など明確な要件がある場合に限って選びます。 | [2.1節](#ch22-forest-domain-count)、[3.1節](#ch22-internal-boundaries) |
| AD ドメインの DNS 名にはどのような名前空間を選ぶべきか | 組織が所有する公開ドメインのサブドメイン（例：`ad.example.com`）を推奨します。単一ラベル名や `.local` などの未登録トップレベルドメインは、mDNS 衝突や証明書発行不可、ハイブリッド連携の負荷を招くため避けます。 | [2.2節](#ch22-dns-naming) |
| 各拠点への書き込み可能 DC・RODC・WAN 越し認証はどう使い分けるか | 物理防御が十分な主要拠点には書き込み可能 DC を複数置き、物理防御が弱くローカル認証が不可欠な拠点に RODC と最小限の PRP を適用し、回線が安定した小規模拠点は DC を置かず WAN 越し認証を優先します。 | [2.3節](#ch22-site-dc-placement)、[3.2節](#ch22-site-tradeoffs) |
| OU は組織図ではなく何を基準に設計するか | 管理権限の委任単位、GPO の適用単位、および Tier 0・1・2 の管理境界を基準に浅い階層で設計します。GPO をリンクできない既定コンテナー（`CN=Users`、`CN=Computers`）は `redirusr`／`redircmp` でのリダイレクトを検討します。 | [2.4節](#ch22-ou-design)、[3.3節](#ch22-ou-gpo-tradeoffs)、[4.2節](#ch22-ho-container-delegation) |
| グループとサービスアカウントはどのように設計するか | グループは AGDLP／AGUDLP で役割（G）とリソース権限（DL）を分離し、サービス実行には通常ユーザーへの SPN 付与を避けてコンピューターアカウント、gMSA、または Windows Server 2025 の dMSA を選びます。 | [2.5節](#ch22-group-design)、[2.6節](#ch22-service-accounts)、[4.3節](#ch22-ho-groups-spn) |
| 規模が拡大しても管理の一貫性を保つ命名規則と委任の型は何か | プレフィックスで Tier・スコープ・用途を即座に判別できる命名規則を定め、個別ユーザー直接付与や組み込みオペレーターグループを避けて、委任専用グループへ必要最小限のクラス・属性権限だけを付与します。 | [2.7節](#ch22-naming-delegation)、[4.2節](#ch22-ho-container-delegation) |

ドメインとフォレストの基本構造は[第1章](01-domains-forests.md#ch01-overview)、DNS と DC 探索は[第5章](05-dns-ad.md#ch05-overview)、サイトと複製トポロジーは[第12章](12-replication-topology.md#ch12-overview)、操作マスターは[第14章](14-operations-masters.md#ch14-overview)、グローバルカタログは[第15章](15-global-catalog.md#ch15-overview)、RODC と PRP は[第16章](16-read-only-domain-controllers.md#ch16-overview)で解説しています。ドメイン名変更の制約は[第28章](28-domain-rename.md#ch28-overview)、[信頼関係](../GLOSSARY.md#term-ad-trust)は[第29章](29-trusts.md#ch29-overview)、グループと SID は[第34章](34-security-principals.md#ch34-overview)、gMSA と dMSA の内部動作は[第35章](35-managed-service-accounts.md#ch35-overview)、管理権限の委任と `AdminSDHolder` は[第41章](41-administrative-delegation.md#ch41-overview)、GPO 基盤は[第42章](42-core-group-policy.md#ch42-overview)、Tier モデルの導入は[第64章](64-tier-model.md#ch64-overview)、フォレスト間・ドメイン間の再編は[第75章](75-forest-restructuring-migration.md#ch75-overview)で扱っています。

フォレスト機能レベルとドメイン機能レベルが有効化する機能と、引き上げに伴う不可逆条件は[第23章](23-functional-levels.md#ch23-overview)で扱っています。

<a id="ch22-references" name="ch22-references"></a>

## 参考資料

- [1] <a id="ch22-ref-1" name="ch22-ref-1"></a>Microsoft Learn、Designing the Logical Structure。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/designing-the-logical-structure
- [2] <a id="ch22-ref-2" name="ch22-ref-2"></a>Microsoft Learn、Creating a Forest Design。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/creating-a-forest-design
- [3] <a id="ch22-ref-3" name="ch22-ref-3"></a>Microsoft Learn、Creating an Organizational Unit Design。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/creating-an-organizational-unit-design
- [4] <a id="ch22-ref-4" name="ch22-ref-4"></a>Microsoft Learn、Creating a DNS Infrastructure Design。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/creating-a-dns-infrastructure-design
- [5] <a id="ch22-ref-5" name="ch22-ref-5"></a>Microsoft Learn、Creating a Domain Design。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/creating-a-domain-design
- [6] <a id="ch22-ref-6" name="ch22-ref-6"></a>Microsoft Learn、Designing the Site Topology。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/designing-the-site-topology
- [7] <a id="ch22-ref-7" name="ch22-ref-7"></a>Microsoft Learn、Read-Only Domain Controller Planning and Deployment Guide。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/rodc/read-only-domain-controller-planning-and-deployment-guide
- [8] <a id="ch22-ref-8" name="ch22-ref-8"></a>Microsoft Learn、AD DS Tier Model for Privileged Access Security in Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/tier-model
- [9] <a id="ch22-ref-9" name="ch22-ref-9"></a>Microsoft Learn、Active Directory Security Groups。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-security-groups
- [10] <a id="ch22-ref-10" name="ch22-ref-10"></a>Microsoft Learn、Group Managed Service Accounts Overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-managed-service-accounts/group-managed-service-accounts/group-managed-service-accounts-overview
- [11] <a id="ch22-ref-11" name="ch22-ref-11"></a>Microsoft Learn、Delegated Managed Service Accounts Overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/delegated-managed-service-accounts/delegated-managed-service-accounts-overview
- [12] <a id="ch22-ref-12" name="ch22-ref-12"></a>Microsoft Learn、How Domain Rename Works。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc738208(v=ws.10)
- [13] <a id="ch22-ref-13" name="ch22-ref-13"></a>Microsoft Learn、New-ADServiceAccount (ActiveDirectory)。https://learn.microsoft.com/en-us/powershell/module/activedirectory/new-adserviceaccount?view=windowsserver2025-ps
- [14] <a id="ch22-ref-14" name="ch22-ref-14"></a>Microsoft Learn、PKI design considerations using Active Directory Certificate Services（Determine CA name）。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/pki-design-considerations#determine-ca-name
- [15] <a id="ch22-ref-15" name="ch22-ref-15"></a>Microsoft Learn、Best practices for Active Directory domains that use single-label DNS names。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/deployment-operation-ad-domains
- [16] <a id="ch22-ref-16" name="ch22-ref-16"></a>Microsoft Learn、Selecting the Forest Root Domain。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/selecting-the-forest-root-domain
- [17] <a id="ch22-ref-17" name="ch22-ref-17"></a>Microsoft Learn、Install a New Windows Server 2012 Active Directory Forest (Level 200)。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/install-a-new-windows-server-2012-active-directory-forest--level-200-
- [18] <a id="ch22-ref-18" name="ch22-ref-18"></a>Microsoft Learn、Choose a namespace type。https://learn.microsoft.com/en-us/windows-server/storage/dfs-namespaces/choose-a-namespace-type
- [19] <a id="ch22-ref-19" name="ch22-ref-19"></a>Microsoft Learn、Advanced Active Directory Replication and Topology Management Using Windows PowerShell (Level 200)。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/powershell/advanced-active-directory-replication-and-topology-management-using-windows-powershell--level-200-
- [20] <a id="ch22-ref-20" name="ch22-ref-20"></a>Microsoft Learn、Setting up delegated Managed Service Accounts。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/delegated-managed-service-accounts/delegated-managed-service-accounts-set-up-dmsa
- [21] <a id="ch22-ref-21" name="ch22-ref-21"></a>Microsoft Learn、How to restore deleted user accounts and their group memberships in Active Directory。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/retore-deleted-accounts-and-groups-in-ad
- [22] <a id="ch22-ref-22" name="ch22-ref-22"></a>Microsoft Learn、Use DNS Policy for Split-Brain DNS Deployment。https://learn.microsoft.com/en-us/windows-server/networking/dns/deploy/split-brain-dns-deployment
- [23] <a id="ch22-ref-23" name="ch22-ref-23"></a>Microsoft Learn、DNS namespace planning。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/dns-namespace-design
