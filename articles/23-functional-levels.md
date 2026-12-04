# Active Directory 機能レベルの仕組み

[前の章：第22章](22-ad-design-decisions.md)｜[目次](../README.md#章一覧)｜[次の章：第24章](24-installation-promotion.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。

<a id="ch23-key-points" name="ch23-key-points"></a>

**この章のキーポイント**

- [AD DS](../GLOSSARY.md#term-ad-ds) の機能レベルは OS の更新とは別の値で、管理者が明示的に引き上げます。これにより、複数の[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）を止めずに段階的に OS を更新し、全 DC が同じ仕様を理解できる状態になってから新機能を有効にできます。
- 機能レベルは、[ドメイン](../GLOSSARY.md#term-domain)や[フォレスト](../GLOSSARY.md#term-forest)に参加できる DC の OS の下限と、全 DC 共通で使える機能の範囲を決めます。DC の OS を更新しただけでは機能レベルは上がりません。
- [フォレスト機能レベル](../GLOSSARY.md#term-ffl)（FFL）は所属するどのドメインの[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）も超えられません。フォレストの構成に残っていれば、停止中の DC も引き上げの前提を調べる対象になります。
- 機能レベルを2025 に上げても、[32KB ページ](../GLOSSARY.md#term-32kb-pages)の任意機能が自動で有効になるわけではありません。全 DC で32KB 対応のデータベース形式をそろえ、別に有効化する必要があります。

**目次**

- [1. 概要：機能レベルとは何か、OS 更新と切り離した下限管理が解決する課題](#ch23-overview)
  - [1.1 機能レベルとは何か](#ch23-overview-3491b80)
  - [1.2 OS 更新と切り離した機能レベルが解決する課題](#ch23-overview-1df7609)
  - [1.3 全体像](#ch23-overview-bdd63a1)
- [2. 基本：機能レベルを成り立たせる仕組み](#ch23-basics)
  - [2.1 機能レベルの適用範囲と他の状態との違い](#ch23-functional-level-scope)
  - [2.2 DC の OS と機能レベルの対応](#ch23-dc-compatibility)
  - [2.3 機能レベルを上げる前提と手順](#ch23-raise-prerequisites)
  - [2.4 機能レベルを元に戻せるか](#ch23-rollback-and-recovery)
  - [2.5 混在環境と互換性](#ch23-mixed-environments)
  - [2.6 状態の確認に使う値とコマンド](#ch23-observations)
- [3. 詳細：機能レベルの属性表現・機能一覧と仕様](#ch23-details)
  - [3.1 機能レベルの値の記録と読み方](#ch23-behavior-version)
  - [3.2 各機能レベルで使えるようになる機能](#ch23-feature-requirements)
  - [3.3 旧機能レベルと歴史的背景](#ch23-legacy-levels)
  - [3.4 設定値・既定値・上限の一覧](#ch23-reference-values)
- [4. 実機で確かめる：機能レベルの確認と引き上げ前後の変化](#ch23-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch23-ho-tools)
  - [4.2 管理ツールでの引き上げダイアログと権限の差を確認する](#ch23-observe-dc-compatibility)
  - [4.3 引き上げの前提と変更後の値を確認する](#ch23-observe-raise-prerequisites)
  - [4.4 Windows Server 2025 機能レベルフォレストの ForestMode・DomainMode・スキーマ版数を確認する](#ch23-observe-2025-fl-schema-version)
  - [4.5 CN=Partitions の msDS-Behavior-Version と複製メタデータを確認する](#ch23-observe-ffl-behavior-version-meta)
  - [4.6 機能レベルと Recycle Bin の有効化状態（引き下げ制約）を確認する](#ch23-observe-2025-mode-and-recyclebin)
  - [4.7 エラーの原因と機能レベルの反映を確認する](#ch23-level-diagnosis)
- [まとめ](#ch23-summary)
- [参考資料](#ch23-references)

<a id="ch23-overview" name="ch23-overview"></a>

## 1. 概要：機能レベルとは何か、OS 更新と切り離した下限管理が解決する課題

<a id="ch23-overview-3491b80" name="ch23-overview-3491b80"></a>

### 1.1 機能レベルとは何か

Active Directory は、ドメインを管理と複製の基本単位とし、それらをフォレストとして束ねます（[第1章](01-domains-forests.md#ch01-overview)）。機能レベルは、そのドメインまたはフォレストに属するすべての DC が満たす OS 世代の下限と、全 DC 共通で有効にできる AD DS 機能の範囲をディレクトリに記録する仕組みです[[1]](#ch23-ref-1)[[8]](#ch23-ref-8)。

DC の OS を更新しても、フォレスト全体で使える機能が自動的に増えるわけではありません。接続先の DC 自身が持つ能力と、ドメインやフォレストに記録された機能レベルは別の値であり、すべての DC が条件を満たしたうえで管理者が明示的に引き上げます[[10]](#ch23-ref-10)。機能レベルの主な特徴は次のとおりです[[1]](#ch23-ref-1)[[8]](#ch23-ref-8)[[9]](#ch23-ref-9)[[10]](#ch23-ref-10)。

| 特徴 | 内容 |
|---|---|
| 全 DC の下限の記録 | 対象範囲内のすべての DC が対応する能力を下限として記録し、それより古い OS の DC の新規参加を拒む |
| ドメインとフォレストの2層 | ドメイン機能レベル（DFL）とフォレスト機能レベル（FFL）を別々に管理し、FFL は全ドメインの DFL を超えられない |
| 明示的な引き上げと複製 | DC の OS 更新だけでは上がらず、[操作マスター](../GLOSSARY.md#term-fsmo)への明示的な変更要求が通常の複製で各 DC へ届く |
| 他要素との分離 | DC の OS、[スキーマ](../GLOSSARY.md#term-schema)、任意機能（optional feature）、セキュリティポリシーとは独立して管理される |

機能レベルは対象範囲の全 DC が満たす OS の下限と利用可能な機能を定めますが、任意機能の自動有効化や OS 既定のセキュリティ設定まで一括で制御するものではありません[[1]](#ch23-ref-1)[[5]](#ch23-ref-5)[[7]](#ch23-ref-7)[[10]](#ch23-ref-10)。

| 保証すること | 保証しないこと |
|---|---|
| 対象範囲のすべての DC が、その機能レベルで前提とするデータ表現と動作を実装していること | DC の OS 更新プログラムの適用状態や製品サポート期限が残っていること |
| 下限より古い OS の DC が、ドメインやフォレストへ新たに昇格できないこと | 32KB ページや [Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin) などの任意機能が自動で有効になること |
| 引き上げ前の検査により、停止中や別サイトの DC を含めて能力不足の DC を検出すること | メンバーサーバーやクライアント OS の制限、および [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）署名や [Kerberos](../GLOSSARY.md#term-kerberos) 暗号などの OS 既定の互換性 |

機能レベルの仕組みは、運用、セキュリティ、移行と回復の作業で必要になります。運用では、新しい OS の DC を導入したのに新機能が使えない原因や、引き上げ直後に DC によって表示値が異なる原因を切り分けます。セキュリティでは、[Protected Users](../GLOSSARY.md#term-protected-users) グループの DC 側の保護や認証ポリシーなど、機能レベルを前提とする制御と、OS 既定や[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）で決まる制御を区別します。移行と回復では、Windows Server 2025 の DC を導入する前提（2016 機能レベル以上）を整え、混在期間を設計し、引き下げ可能な下限と[フォレスト回復](../GLOSSARY.md#term-forest-recovery)の境界を判断します。

<a id="ch23-overview-1df7609" name="ch23-overview-1df7609"></a>

### 1.2 OS 更新と切り離した機能レベルが解決する課題

Active Directory の機能レベルは OS の更新と切り離された明示的な下限として機能し、次の要件を同時に満たします[[1]](#ch23-ref-1)[[2]](#ch23-ref-2)[[10]](#ch23-ref-10)。

- 複数のドメインと多数の DC が稼働するフォレストで、全 DC を一斉に停止・更新せず、新旧の OS を共存させながら段階的に移行できること
- 複製形式や認証動作を変える新機能について、古い DC が理解できないデータ表現が流入するのを防ぎ、全 DC が同じ仕様を実装した状態になってから安全に有効化できること

新しい OS の DC を1台導入した時点で新機能を自動的に有効化する方式では、マルチマスター複製を通じて古い DC が理解できないデータ表現やリンク値形式が流入し、DC 間でデータや認証結果が食い違います[[3]](#ch23-ref-3)[[8]](#ch23-ref-8)。スキーマの拡張だけで機能の有効化を兼ねる方式でも同じ問題が残ります。スキーマの拡張（`adprep /forestprep`）は新しいクラスと属性の定義を全 DC へ配る準備作業です。古い OS の DC を残したまま新 OS の DC を追加できますが、全 DC のコード能力までは保証しません[[2]](#ch23-ref-2)[[4]](#ch23-ref-4)。

機能レベルは、ディレクトリ内に「全 DC が満たす下限」を明示的に記録することでこの問題を防ぎます[[8]](#ch23-ref-8)[[9]](#ch23-ref-9)。管理者が全 DC の更新を確認したうえで機能レベルを引き上げると、下限より古い DC の参加が拒まれ、そのレベルを前提とする機能が全 DC で使えるようになります[[1]](#ch23-ref-1)[[10]](#ch23-ref-10)。また、ドメイン単位（DFL）とフォレスト単位（FFL）に分かれているため、準備が整ったドメインから先行して引き上げる段階移行が可能です[[1]](#ch23-ref-1)。

ただし、すべての新機能が機能レベルを要求するわけではありません。単一 DC の内部や管理端末で完結する機能、および [LDAP 署名](../GLOSSARY.md#term-ldap-signing)や Kerberos 暗号の制限のように OS の既定やポリシーで決まる保護は、機能レベルと切り離されています[[1]](#ch23-ref-1)[[7]](#ch23-ref-7)[[21]](#ch23-ref-21)。逆に、Recycle Bin や Database 32k Pages のように影響が大きく一度有効にすると無効に戻せない機能は、機能レベルを前提条件としつつも、さらに別の操作で有効化する「任意機能」として分離されています[[1]](#ch23-ref-1)[[5]](#ch23-ref-5)[[17]](#ch23-ref-17)。

OS 更新・スキーマ・任意機能と切り離した2層の下限管理では、次の4つの課題が生じます。

| 課題 | 求められること | 主な仕組み |
|---|---|---|
| DC の OS 互換性と2層構造の管理 | どの OS の DC をどの機能レベルで動かせるか、DFL と FFL の上下関係を正しく判定する | 現行の OS・機能レベル対応表、DFL≧FFL の制約、新 OS の DC 導入前提 |
| 全 DC の棚卸しと整合的な引き上げ | 停止中や別サイトの DC を含めて前提を調べ、操作マスターで値を更新して全 DC へ届ける | 全ドメイン・全 DC の列挙、操作マスターによる更新受付と通常の複製 |
| 引き下げ条件と不可逆な機能の境界 | 引き下げ可能な下限と、取り消せない任意機能・フォレスト回復との境界を判断する | 残存 DC の OS と有効化済み任意機能による引き下げ判定、フォレスト回復 |
| 混在運用と OS・ポリシー差分の切り分け | 移行期間中の混在構成を設計し、OS 既定やポリシー起因の互換性障害を機能レベルと分けて調べる | ドメイン先行引き上げによる混在設計、OS 既定（LDAP 署名・Kerberos 暗号）との分離 |

<a id="ch23-overview-bdd63a1" name="ch23-overview-bdd63a1"></a>

### 1.3 全体像

機能レベルが全 DC の下限として働き、新旧の DC が共存している状態から、全 DC を同じ世代にそろえ、機能レベルを引き上げ、古い DC の参加を拒むようになるまでの流れを、[図23-1](#figure-23-functional-levels-03)に示します。

<a id="figure-23-functional-levels-03" name="figure-23-functional-levels-03"></a>

![図23-1 機能レベルは全 DC が満たす下限](../images/23-functional-levels-03.png)

**図23-1**　機能レベルは全 DC が満たす下限

[図23-1](#figure-23-functional-levels-03)のとおり、2016 から 2025 までの DC が共存している間は最も古い DC に合わせて 2016 機能レベルが維持され、古い DC をすべて更新または降格して初めて 2025 機能レベルへ引き上げられます。一度 2025 機能レベルへ上げると、2022 以前の OS の DC は新たに追加できません。

<a id="ch23-basics" name="ch23-basics"></a>

## 2. 基本：機能レベルを成り立たせる仕組み

<a id="ch23-functional-level-scope" name="ch23-functional-level-scope"></a>

### 2.1 機能レベルの適用範囲と他の状態との違い

機能レベルは、ドメインまたはフォレストに属するすべての DC が対応している能力だけを前提にして、AD DS の機能を使えるようにする仕組みです。同時に、そのドメインやフォレストで DC として動かせる Windows Server のバージョンを制限します。ワークステーションやメンバーサーバーの OS は制限しません[[1]](#ch23-ref-1)。DC は互いにデータを複製し合うので、一部の DC だけが理解できる新しいデータの表現や動作を使い始めると、古い DC がそれを正しく扱えません。機能レベルは、すべての DC が満たす下限をディレクトリに記録し、その下限より古い DC の参加を拒むことで、新しい機能をドメインやフォレスト全体で使える状態を保ちます[[8]](#ch23-ref-8)。

そのため、Windows Server 2025 の DC を導入しても、機能レベルは自動では上がりません。機能レベルは、すべての DC が条件を満たしたことを確かめたうえで、管理者が明示的に上げる値だからです[[10]](#ch23-ref-10)。たとえば2016 機能レベルのフォレストには2016、2019、2022、2025 の DC が共存でき、2025 の DC を何台加えても2016 のままです。2025 機能レベルに上げられるのは、すべての DC が2025 になった後です。新しい DC が1台あるだけでは、フォレスト全体で新しい機能を使える状態にはなりません。2025 の DC を加えただけの状態と、全 DC を2025 にそろえて機能レベルを上げた後の状態の違いを[図23-1](#figure-23-functional-levels-03)に示します。

機能レベルを上げると、それより古い OS の DC はそのドメインやフォレストに参加できなくなり、引き下げにも残存 DC の OS や有効化済み機能による厳格な制約がかかります（[2.4節](#ch23-rollback-and-recovery)）。上げることで得られるのは、その機能レベルで追加される機能（[3.2節](#ch23-feature-requirements)）であり、DC の OS を更新したときに得られる改善や、TLS・LDAP のポリシーで変わる保護とは別のものです。上げるかどうかは、次の5つを確かめてから判断してください。

| 観点 | 確かめること |
|---|---|
| 機能 | 使いたい機能が、本当にその機能レベルを要求するか |
| DC の追加予定 | 古い DC を今後追加する予定がないか |
| 複製 | 複製が健全か |
| 回復 | 上げた後の状態を、バックアップから回復できるか |
| アプリケーション | アプリケーションが対応しているか |

<a id="ch23-functional-level-scope-7a9ab01" name="ch23-functional-level-scope-7a9ab01"></a>

#### 2.1.1 機能レベルと混同されやすい状態

機能レベルと混同されやすい7つの状態は、それぞれ別の値で、互いの有無を保証しません。次の表は、それぞれが何を表し、何を表さないかを比べたものです。

|状態|表すこと|表さないこと|
|---|---|---|
|DC の OS のバージョン|その DC のコードとサポート範囲|フォレストの全 DC が同じ能力であること|
|スキーマのバージョン|存在するクラス・属性の定義|すべての新機能が有効であること|
|DC の能力|その DC が対応する動作|全ドメインで利用可能な最低保証|
|ドメイン機能レベル|当該ドメインの機能・DC 互換性|他ドメインが同じ値であること|
|フォレスト機能レベル|フォレスト全体の機能・最低条件|任意のオプション機能が有効なこと|
|オプション機能|明示的に有効化した追加動作|OS を更新しただけで有効になること|
|ポリシーと更新|認証・通信などの実効設定|機能レベルを必ず必要とすること|

スキーマの拡張（`adprep /forestprep`。[第24章 2.4節](24-installation-promotion.md#ch24-permissions-and-adprep)）は、新しいバージョンの DC を既存のフォレストへ導入する準備として行いますが、機能レベルの引き上げとは別の操作です。スキーマの拡張はクラスと属性の定義を加えるだけで、古い DC の参加を拒まないので、スキーマの `objectVersion` が新しくなっても古い DC は残っていて構いません。逆に、機能レベルが同じでも、DC の OS が違えば、新規展開のときの既定の保護（[2.5.3節](#ch23-mixed-environments-040d13c)の LDAP 署名など）、使える管理機能、更新プログラムによる動作が違います。

<a id="ch23-observe-combined-levels" name="ch23-observe-combined-levels"></a>

#### 2.1.2 OS・スキーマ・機能レベル・任意機能の表示

DC の OS、スキーマ版（`objectVersion`）、機能レベル、任意機能の4つの指標は独立して管理されており、同じ環境・同じ時点でも異なる状態を示します。次のコマンドは、これら4つの指標と3つの任意機能の前提・有効状態を並べて表示します。

```powershell
$r = Get-ADRootDSE
[pscustomobject]@{
    SchemaVersion = (Get-ADObject $r.schemaNamingContext -Properties objectVersion).objectVersion
    ForestMode    = (Get-ADForest).ForestMode
    DomainMode    = (Get-ADDomain).DomainMode
    DC01_OS       = (Get-ADDomainController dc01).OperatingSystem
} | Format-List
Get-ADOptionalFeature -Filter * |
    Format-Table Name, RequiredDomainMode, RequiredForestMode, IsDisableable, @{ n = 'Enabled'; e = { $_.EnabledScopes.Count -gt 0 } } -AutoSize
```

<a id="ch23-screen-verify-19-08" name="ch23-screen-verify-19-08"></a>

![画面23-1 スキーマ版 91・機能レベル 2016・OS 2025・任意機能 3種の同時点一覧](../images/captures/VERIFY-23-08.png)

**画面23-1**　スキーマ版 91・機能レベル 2016・OS 2025・任意機能 3種の同時点一覧

[画面23-1](#ch23-screen-verify-19-08)では、OS は `Windows Server 2025 Datacenter`・スキーマは `91` である一方、機能レベルは `Windows2016Forest`／`Windows2016Domain` のままです。任意機能も `Recycle Bin Feature` のみ `Enabled: True`、特権アクセス管理（PAM）と `Database 32k Pages Feature` は `False` であり、いずれの任意機能も `IsDisableable: False`（有効化後の無効化不可）となっています。4つの指標をそれぞれ独立して確認する必要があることが1 画面で分かります。

<a id="ch23-functional-level-scope-40fb4fd" name="ch23-functional-level-scope-40fb4fd"></a>

#### 2.1.3 機能が機能レベルを要求する理由

機能が機能レベルに依存するのは、その機能が、DC が保存・複製するデータの表現や、DC の動作を変えるからです。たとえば、Windows 2000 の native モード（[3.3節](#ch23-legacy-levels)）で使えるようになったグループの入れ子やユニバーサルグループ、2003 で使えるようになった[リンク値複製](../GLOSSARY.md#term-linked-value-replication)やフォレストの信頼は、どれもこれに当たります[[3]](#ch23-ref-3)[[15]](#ch23-ref-15)。古い DC が残ったまま新しい表現を使い始めると、その DC は受け取ったデータを正しく扱えず、DC の間で複製されたデータや認証の結果が食い違います。機能レベルは、すべての DC が新しい表現を理解できるようになるまで、その使用を待たせる仕組みです。

保存済みクエリや管理ツールでのドラッグ操作など、管理端末のツールで完結する機能は、DC の機能レベルに依存しません。一方、DC 間で共有するデータの表現や動作を変える機能は、対象範囲のすべての DC が対応するまで使えないため、ドメインやフォレストの機能レベルを要求します。

アプリケーション[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）の複製の範囲、[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）の[部分属性セット](../GLOSSARY.md#term-pas)への属性の追加、リンク値複製、信頼の情報などは、DC が保存するデータや DC の動作に関わります。ただし、その中でも必要な条件は一様ではありません。リンク値複製のように、すべての DC が理解しなければならない表現を複製でやり取りするものは機能レベルを要求しますが、対応した DC だけが使えばよいインデックスや、クライアントの中だけで完結する検索の便利な機能は、機能レベルを要求しません。ある機能が機能レベルを要求するかどうかは、[図23-2](#figure-23-functional-levels-04)の手順で判定できます。

<a id="figure-23-functional-levels-04" name="figure-23-functional-levels-04"></a>

![図23-2 機能が機能レベルを要求するかの判定](../images/23-functional-levels-04.png)

**図23-2**　機能が機能レベルを要求するかの判定

[図23-2](#figure-23-functional-levels-04)が示すように、ある機能が機能レベルを要求するかどうかは、その機能がディレクトリデータや複製形式に作用し、変更がほかの DC へ伝わるかどうかで決まります。対応した DC 単独で完結する動作やクライアント側の処理であれば機能レベルは不要ですが、全 DC が同じ仕様を理解して扱う必要がある機能は機能レベルを要求します。

さらに詳しく：[3.1 機能レベルの値の記録と読み方](#ch23-behavior-version)、[3.2 各機能レベルで使えるようになる機能](#ch23-feature-requirements)

<a id="ch23-dc-compatibility" name="ch23-dc-compatibility"></a>

### 2.2 DC の OS と機能レベルの対応

機能レベルは互換性の取り決めで、どの OS の DC をどの機能レベルで動かせるかは、対応表で決まります。

<a id="ch23-dc-compatibility-ef4402a" name="ch23-dc-compatibility-ef4402a"></a>

#### 2.2.1 現行の対応表

2026-11-16 時点における DC の OS と機能レベルの対応は次のとおりです[[1]](#ch23-ref-1)。表の「対応」は、その OS の DC をその機能レベルのドメインやフォレストで動かせるという意味であり、その OS の製品サポート期限が残っていることや、メンバーサーバーの OS の対応を表すものではありません。

|DC の OS|2012 R2 機能レベル|2016 機能レベル|2025 機能レベル|
|---|---|---|---|
|Windows Server 2012 R2|対応|非対応|非対応|
|Windows Server 2016|対応|対応|非対応|
|Windows Server 2019|対応|対応|非対応|
|Windows Server 2022|対応|対応|非対応|
|Windows Server 2025|**非対応**|対応|対応|

表で特に注意が要るのは、Windows Server 2025 の行です。2025 の DC は2012 R2 機能レベルでは動かせないので、2012 R2 機能レベルのドメインやフォレストに2025 の DC を昇格させることはできません。2025 の DC を導入したい既存のフォレストでは、導入先のドメインとフォレストの機能レベルを先に2016 以上へ上げておく必要があります[[1]](#ch23-ref-1)[[10]](#ch23-ref-10)。2025 の DC を追加できるかどうかは、機能レベルの専用ページ[[1]](#ch23-ref-1)の表で判定します。機能レベルごとに動かせる DC の OS の範囲を[図23-3](#figure-23-functional-levels-01)で比較します。

<a id="figure-23-functional-levels-01" name="figure-23-functional-levels-01"></a>

![図23-3 機能レベルごとに動かせる DC の OS](../images/23-functional-levels-01.png)

**図23-3**　機能レベルごとに動かせる DC の OS

[図23-3](#figure-23-functional-levels-01)の対応では、機能レベルが上がるほど動かせる DC の OS の下限が引き上がり、古い OS の DC が対象から外れます。2016 機能レベルは2016 から2025 までの DC を共存させられるため、新しい DC へ入れ替えている移行期間にも使えます。一方、2025 の DC は2012 R2 機能レベルでは動かせない点に注意が必要です。なお、メンバーサーバーやクライアントの OS はどの機能レベルでも制限されません。

Windows Server 2019 や2022 という名前の機能レベルはありません。この2つの OS では2016 が最新の機能レベルで、Microsoft は2019・2022 の機能レベルを後から追加する予定はないとしています[[1]](#ch23-ref-1)[[13]](#ch23-ref-13)。2025 では新しく2025 の機能レベルが加わりました。そのため、「DC を2022 にそろえたので2022 機能レベルへ上げる」という操作は存在しません。

<a id="ch23-screen-verify-19-01-section" name="ch23-screen-verify-19-01-section"></a>

#### 2.2.2 指定できる機能レベル名の表示

`Set-ADDomainMode` の `-DomainMode` と `Set-ADForestMode` の `-ForestMode` が受け付ける機能レベル名は、ActiveDirectory モジュールのパラメーター型の列挙名として定義されています。次のコマンドは、指定できる名前の一覧を表示します。

```powershell
[Enum]::GetNames((Get-Command Set-ADDomainMode).Parameters['DomainMode'].ParameterType)
[Enum]::GetNames((Get-Command Set-ADForestMode).Parameters['ForestMode'].ParameterType)
```

<a id="ch23-screen-verify-19-01" name="ch23-screen-verify-19-01"></a>

![画面23-2 指定できる機能レベル名を列挙する](../images/captures/VERIFY-23-01.png)

**画面23-2**　指定できる機能レベル名を列挙する

[画面23-2](#ch23-screen-verify-19-01)のとおり、Windows Server 2025 の DC で実行すると、ドメイン用の名前は `Windows2000Domain` から `Windows2016Domain` まで続き、その次が `Windows2025Domain`、最後が `UnknownDomain` になります。2019 や2022 に当たる名前はありません。フォレスト用も同じ並びで、名前の末尾が `Forest` になります。この一覧からも、2022 機能レベルという指定先がないことがわかります。画面の最後の行のとおり、この一覧は `ActiveDirectory` モジュールのバージョン1.0.1.0 のものです。Windows Server 2022 用の `Set-ADDomainMode` のリファレンスでは、受け付ける値に `Windows2025Domain` がない[[11]](#ch23-ref-11)ので、古い管理端末のモジュールでは2025 の名前を指定できないことがあります。

<a id="ch23-dc-compatibility-ad2ba18" name="ch23-dc-compatibility-ad2ba18"></a>

#### 2.2.3 ドメイン機能レベルとフォレスト機能レベル

ドメイン機能レベルとフォレスト機能レベルの関係にも規則があります。ドメイン機能レベルはフォレスト機能レベルより高くできますが、低くはできません[[1]](#ch23-ref-1)。そのため、準備のできたドメインから先に上げ、フォレストは低い値のまま残すという、移行の途中の状態をとれます。フォレスト機能レベルは、フォレストのすべてのドメインのすべての DC が目標のバージョン以上でなければ上げられません[[10]](#ch23-ref-10)。1つのドメインの表示だけを見て判断すると、別のドメインに残る古い DC を見落とします。なお、全ドメインの全 DC が Windows Server 2025 であれば、フォレスト機能レベルを2025 に上げると、全ドメインのドメイン機能レベルも同時に2025 に上がります[[10]](#ch23-ref-10)。

実機で確かめる：[4.2 管理ツールでの引き上げダイアログと権限の差を確認する](#ch23-observe-dc-compatibility)

<a id="ch23-dc-compatibility-fd0367a" name="ch23-dc-compatibility-fd0367a"></a>

#### 2.2.4 対応表を読むときの注意

機能レベルの名前の年は、その OS で導入された水準であることを表し、その年の OS だけが使えるという意味ではありません。2016 機能レベルは Windows Server 2016 で導入され、現在の専用資料では2019・2022・2025 の DC も使えます[[1]](#ch23-ref-1)。ただし、「OS の年が機能レベルの年以上なら使える」という数の比較で判断すると誤ります。2025 は2012 R2 より新しい OS ですが、2025 の DC は2012 R2 機能レベルでは動かせません（[2.2.1節](#ch23-dc-compatibility-ef4402a)の表）。判定は、機能レベルの専用ページ[[1]](#ch23-ref-1)にある昇格先の機能レベルの行と追加する DC の OS の列で、フォレストとドメインの両方について確かめます。

表の「対応」は、その組み合わせで DC が動くことを示すだけです。OS の更新プログラムがいつまで提供されるかは製品のライフサイクルの資料が、アプリケーションがどの構成で動くかはその製品のシステム要件が示します。表で2016 の DC が「対応」でも、それだけでサポート期限の過ぎた OS を使い続けてよいことにはなりません。インプレースアップグレードでどのバージョンからどのバージョンへ直接進めるかも、OS のアップグレード経路の資料で別に確かめます。

表の内容は2026-11-16 時点のもので、新しい OS や機能レベルが加わると変わります。その場合は設計を見直します。機能レベル、スキーマ、OS、ポリシー、任意機能を分けて記録しておくと、資料の変更がどの判断に影響するかをたどりやすいです。

実機で確かめる：[4.2 管理ツールでの引き上げダイアログと権限の差を確認する](#ch23-observe-dc-compatibility)

さらに詳しく：[3.1.3 値の対応と上限の規則](#ch23-behavior-version-e318545)、[3.3 旧機能レベルと歴史的背景](#ch23-legacy-levels)

<a id="ch23-raise-prerequisites" name="ch23-raise-prerequisites"></a>

### 2.3 機能レベルを上げる前提と手順

機能レベルの引き上げは、属性の値を1つ書き換える操作ですが、古い DC を今後参加させられなくなり、引き下げにも条件があります（[2.4節](#ch23-rollback-and-recovery)）。そのため、上げる目的と前提を確かめ、全ドメインの DC を列挙してから、ドメイン、フォレストの順に上げます。

<a id="ch23-raise-prerequisites-c51da98" name="ch23-raise-prerequisites-c51da98"></a>

#### 2.3.1 上げる目的と前提

機能レベルを上げる前に最初に確かめるのは、対象のすべての DC を洗い出せているかです。引き上げの条件はディレクトリに登録されたすべての DC について判定されるので（[3.1.3節](#ch23-behavior-version-e318545)）、停止中や隔離中の DC、降格に失敗してメタデータだけが残った DC も数に入ります。これらをどう扱うか（つなぎ直すのか、メタデータを削除するのか）を先に決めておかないと、引き上げが拒否されるか、後でその DC を戻したときに問題になります。また、新しい [DC の昇格](../GLOSSARY.md#term-dc-promotion)が成功しても、その DC が複製、[SYSVOL](../GLOSSARY.md#term-sysvol)、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）、GC の役目をすでに果たしているとは限りません。昇格の完了とサービスの提供開始は別の段階です（[第24章 2.8節](24-installation-promotion.md#ch24-dc-readiness)）。

次に、機能レベルを上げて何を使いたいのかをはっきりさせます。2025 機能レベルで加わる機能は、32KB ページの任意機能を有効にできることです[[1]](#ch23-ref-1)。2025 機能レベルは、全般的なサポート性のために加わったもので、32KB ページ機能の条件にもなっています[[13]](#ch23-ref-13)。そのため、2025 機能レベルへ上げる目的と、32KB ページを有効にする目的は、別々に書いておきます。2025 の新しいセキュリティの既定値（LDAP 署名の要求など）は、OS のバージョンで決まるもので、機能レベルを上げなくても働きます（[2.5.3節](#ch23-mixed-environments-040d13c)）。逆に、Protected Users の DC 側の保護（[3.2.1節](#ch23-feature-requirements-30277cc)）のように機能レベルを条件とする機能は、OS を更新しただけでは使えません。

ディレクトリが複数のサイトや複数のドメインに広がっている場合は、管理者ごとの責任の範囲を、あらかじめ決めておく必要があります。フォレストルートの担当者だけでは、子ドメインの停止中の DC、拠点の[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）、DC の IP アドレスを固定しているアプリケーション、バックアップの現状を把握できないことがあります。全体の変更を承認するための一覧は、[2.3.3節](#ch23-raise-prerequisites-1bebcac)のように全ドメインをたどって作ります。

<a id="ch23-observe-all-ntdsdsa-in-config-nc" name="ch23-observe-all-ntdsdsa-in-config-nc"></a>

#### 2.3.2 構成 NC の CN=Sites 配下にある全 DC の nTDSDSA 一覧の表示

機能レベルの判定対象には、停止中の DC や RODC を含め、構成 NC の `CN=Sites` 配下に登録されたすべての `nTDSDSA` オブジェクトが含まれます。次のコマンドは、フォレスト全体に登録されている `nTDSDSA` オブジェクトを単一の構成 NC 検索から一覧表示します。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
Get-ADObject -SearchBase "CN=Sites,$cfg" -LDAPFilter '(objectClass=nTDSDSA)' -Properties invocationId, options |
    ForEach-Object {
        [pscustomobject]@{
            DC   = ($_.DistinguishedName -split ',')[1]
            Site = ($_.DistinguishedName -split ',')[3]
            GC   = ((($_.options -as [int]) -band 1) -eq 1)
        }
    } | Format-Table -AutoSize
```

<a id="ch23-screen-verify-19-09" name="ch23-screen-verify-19-09"></a>

![画面23-4 フォレスト全サイトの nTDSDSA オブジェクト一覧（DC 名・サイト・GC フラグ）](../images/captures/VERIFY-23-09.png)

**画面23-4**　フォレスト全サイトの nTDSDSA オブジェクト一覧（DC 名・サイト・GC フラグ）

[画面23-4](#ch23-screen-verify-19-09)では、ルートドメイン・子ドメイン・別サイト（`CN=Osaka`）・RODC（`CN=RODC01`）のすべての `nTDSDSA` オブジェクトが一覧表示されています。特定のドメインの [Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）が一時停止していて `Get-ADDomainController` で接続できないときも、構成 NC の `nTDSDSA` を調べれば、フォレスト全体の判定対象の DC を確認できます。停止したままメタデータが残っている DC も、この一覧に出ます。

<a id="ch23-raise-prerequisites-1bebcac" name="ch23-raise-prerequisites-1bebcac"></a>

#### 2.3.3 全ドメインの全 DC を列挙する

フォレストの機能レベルの状態を読むには、`Get-ADForest` でフォレスト機能レベルとドメインの一覧を読み、ドメインごとに `Get-ADDomain` と `Get-ADDomainController` を実行します。`-Server` を指定しないと、どちらのコマンドレットも管理端末が属するドメインだけを読むので、ほかのドメインの値と DC を見落とします。次のコードは、`Domains` の一覧を順にたどって、全ドメインの機能レベルと、全 DC の OS とサイトを表示します[[6]](#ch23-ref-6)。

```powershell
$f = Get-ADForest; $f | Format-List Name, ForestMode, Domains
foreach ($d in $f.Domains) { Get-ADDomain -Server $d | Format-List DNSRoot, DomainMode, PDCEmulator }
foreach ($d in $f.Domains) { Get-ADDomainController -Filter * -Server $d | Format-Table Domain, Name, OperatingSystem, Site -AutoSize }
```

これらのコマンドレットは、DC で動く ADWS に接続して値を確認します。そのため、管理端末に ActiveDirectory モジュールがない場合や、ほかのドメインの DC の ADWS に到達できない場合は、そのドメインの行がエラーになります。エラーになったドメインを読み飛ばして「全 DC が2025 である」と判断しないように、表示されたドメインの数が `Domains` の数と合っているかも確認してください。

実機で確かめる：[4.3.1 ドメインが1つのフォレストで全 DC を走査する](#ch23-screen-verify-19-05-a-section)

<a id="ch23-raise-prerequisites-4db931d" name="ch23-raise-prerequisites-4db931d"></a>

#### 2.3.4 ドメイン機能レベルを上げる

ドメイン機能レベルを上げるには、そのドメインのすべての DC が目標のバージョン以上でなければなりません[[10]](#ch23-ref-10)。ここでいう「すべての DC」は、いま動いている DC だけではありません。仕様は、ドメインの機能レベルが、そのドメイン NC を保持している DC と、保持するよう指示されている DC のどの能力も超えないと定めています[[8]](#ch23-ref-8)。そのため、停止している古い DC や、降格に失敗してメタデータ（NTDS Settings などのオブジェクト）だけが残った DC、別のサイトにある RODC も、条件の判定に含まれます。動いている DC の OS を1つのサイトで確かめただけでは、引き上げが拒否される原因を見落とします。

引き上げを要求するには、そのドメインの Domain Admins か Enterprise Admins のメンバーである必要があります[[12]](#ch23-ref-12)。要求はプライマリドメインコントローラー（PDC）エミュレーターが受け付けて書き込み、ほかの DC へは通常の複製で届きます（[2.3.6節](#ch23-raise-prerequisites-62287c1)）。そのため、複製に失敗している DC があれば、その DC には新しい値が届かず、DC によって違う機能レベルが見える状態が続きます。引き上げの前には、複製にエラーがないことと、GC・操作マスター（FSMO）の DC のバックアップを作成して検証しておくことが前提になります[[10]](#ch23-ref-10)。上げる前には、複製のほか、DNS、SYSVOL、GC、FSMO、時刻、業務アプリケーションの状態も確かめます。機能レベルを上げても既存の複製の不良は直らないので、複製の問題は上げる前に解決しておきます。

<a id="ch23-raise-prerequisites-da0fcbc" name="ch23-raise-prerequisites-da0fcbc"></a>

#### 2.3.5 フォレスト機能レベルを上げる

フォレスト機能レベルを上げるには、フォレストのすべてのドメインのすべての DC が目標のバージョン以上である必要があり、操作する人は Enterprise Admins のメンバーでなければなりません[[10]](#ch23-ref-10)。フォレストルートドメインの DC だけを新しくしても足りません。DC の一覧は構成 NC にまとめて記録されているので、子ドメインに残った古い DC や、メタデータだけ残った DC も、フォレストの引き上げを妨げます。フォレストを上げようとすると、構成 NC の DC のオブジェクトが調べられ、`msDS-Behavior-Version` が目標に届かないものは、古い DC か壊れた DC のオブジェクトとして扱われます[[15]](#ch23-ref-15)。

フォレストの値は構成 NC に書かれ、フォレストのすべての DC へ複製されます。さらに、全ドメインの DC が2025 の場合にフォレストを2025 に上げると、全ドメインのドメイン機能レベルも同時に上がります（[2.2.3節](#ch23-dc-compatibility-ad2ba18)）。このように影響が全ドメインに及ぶので、ドメインごとの管理者がそれぞれ自分のドメインの結果だけを見て完了と判断すると、ほかのドメインで値が届いていないことに気づけません。事前に、全ドメインの DC の一覧をだれがそろえるか、変更の後に全 DC で値が変わったことをどう確かめるか、問題が出たときにだれが作業を止めるかを決めておきます。

[2.3.4節](#ch23-raise-prerequisites-4db931d)のドメイン機能レベルと本節のフォレスト機能レベルを上げるときの違いを[図23-4](#figure-23-functional-levels-10)で比較します。

<a id="figure-23-functional-levels-10" name="figure-23-functional-levels-10"></a>

![図23-4 ドメインとフォレストの機能レベルの引き上げの違い](../images/23-functional-levels-10.png)

**図23-4**　ドメインとフォレストの機能レベルの引き上げの違い

[図23-4](#figure-23-functional-levels-10)のとおり、ドメイン機能レベルの引き上げは、対象ドメインの DC が条件で、Domain Admins（または Enterprise Admins）が [PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)に要求し、ドメイン NC のルートの値を書き換えます。フォレスト機能レベルの引き上げは、全ドメインの DC が条件で、Enterprise Admins が[ドメイン名前付けマスター](../GLOSSARY.md#term-domain-naming-master)に要求し、`CN=Partitions` の値を書き換えます。全 DC が2025 であれば、フォレストを上げたときに全ドメインの機能レベルも同時に上がります。

<a id="ch23-raise-prerequisites-62287c1" name="ch23-raise-prerequisites-62287c1"></a>

#### 2.3.6 更新を受け付ける DC

ドメイン機能レベルの値は、ドメイン NC のルートと、構成 NC にあるそのドメインの crossRef（NC を表すオブジェクト。[第1章 3.3節](01-domains-forests.md#ch01-partitions-cf430d3)）の両方に書かれています。crossRef 側の値は読み取り専用で、ドメイン NC のルートの値に合わせて同期されます。そして、ドメイン NC のルートの値への発生元の更新（その DC で最初に行われる更新。[第11章 2.3節](11-replication-model.md#ch11-identifiers)）を受け付けるのは、PDC エミュレーターの役割を持つ DC だけです（[第14章 2.5節](14-operations-masters.md#ch14-pdc-emulator)）[[8]](#ch23-ref-8)。PDC エミュレーター以外の DC を接続先に指定して `Set-ADDomainMode` を実行しても、その DC は更新を受け付けずリフェラル（`ADReferralException`）を返します。PDC エミュレーターが受け付けて書き込んだ値は、ほかの DC へ通常の複製で届き、複製先の DC では発生元（`OriginatingDC`）を PDC エミュレーターに保ったままローカルの `Loc.USN` だけが割り当て直されます。この更新要求の受け付けから複製までの流れは、[図23-5](#figure-23-functional-levels-11)のとおりです。

<a id="figure-23-functional-levels-11" name="figure-23-functional-levels-11"></a>

![図23-5 機能レベルの引き上げを受け付ける DC](../images/23-functional-levels-11.png)

**図23-5**　機能レベルの引き上げを受け付ける DC

[図23-5](#figure-23-functional-levels-11)から分かるとおり、PDC エミュレーター以外の DC（図の例は `FDC02`）を指定して機能レベルの変更を送ると、リフェラルが返されて失敗します。PDC エミュレーター（`FDC01`）を指定した要求だけが受け付けられ、書き込まれた値がほかの DC へ通常の複製で届きます。ドメイン NC のルートの値を更新できるのは PDC エミュレーターだけです。`Set-ADDomainMode` のリファレンスでも、`Get-ADDomainController -Discover -Service PrimaryDC` で PDC エミュレーターを探して `-Server` に指定する手順が示されています[[11]](#ch23-ref-11)（実機での拒否・成功・複製メタデータの確認は[4.3.2節](#ch23-screen-verify-19-06-a-section)〜[4.3.5節](#ch23-screen-verify-19-06-d-section)）。

フォレスト機能レベルの値は、構成 NC の crossRefContainer、すなわち `CN=Partitions` コンテナーに書かれ、プロトコル仕様上その発生元の更新を受け付けるのはドメイン名前付けマスターの役割を持つ DC です[[9]](#ch23-ref-9)（スキーマの変更を受け付ける[スキーママスター](../GLOSSARY.md#term-schema-master)とは別の役割です）。

実機で確かめる：[4.3.2 PDC 以外の DC を指定した引き上げの要求](#ch23-screen-verify-19-06-a-section)、[4.3.3 要求が拒否された後の値と複製メタデータ](#ch23-screen-verify-19-06-b-section)、[4.3.4 PDC エミュレーターを指定した引き上げの後の値（msDS-Behavior-Version、DomainMode、ForestMode）](#ch23-screen-verify-19-06-c-section)、[4.3.5 引き上げ後の複製メタデータ（PDC エミュレーターと追加 DC）](#ch23-screen-verify-19-06-d-section)、[4.4 Windows Server 2025 機能レベルフォレストの ForestMode・DomainMode・スキーマ版数を確認する](#ch23-observe-2025-fl-schema-version)、[4.5 CN=Partitions の msDS-Behavior-Version と複製メタデータを確認する](#ch23-observe-ffl-behavior-version-meta)

<a id="ch23-raise-prerequisites-0980ee7" name="ch23-raise-prerequisites-0980ee7"></a>

#### 2.3.7 値を直接書き換えない理由

`msDS-Behavior-Version` の値は ADSI Edit でも確認できます。Ldp や ADSI Edit でこの属性を直接変更すると、引き上げを止める検査を通りません。Active Directory Domains and Trusts や `Set-ADDomainMode`・`Set-ADForestMode` を使えば、条件を満たさない DC が残っている場合に引き上げを止める検査が働きます[[10]](#ch23-ref-10)[[15]](#ch23-ref-15)。`Set-ADDomainMode` で `-Server` を指定する場合は、PDC エミュレーターを指定します（[2.3.6節](#ch23-raise-prerequisites-62287c1)）。直接の書き換えで問題が起きた例もあり、[Active Directory Lightweight Directory Services](../GLOSSARY.md#term-ad-lds)（AD LDS）では2025年2月の更新プログラムより前の環境で `CN=Partitions` の値を ADSI Edit で `7` に書き換えるとサービスが起動しなくなります[[16]](#ch23-ref-16)。

値を書き換えても、古い OS のコード、DB の形式、クライアントとの保護の交渉は変わりません。ある機能を安全に使えるのは、機能レベルの値、DC のコードの能力、DB の形式、実際に適用されているポリシーの条件が、すべてそろったときだけです。

<a id="ch23-raise-prerequisites-af5a049" name="ch23-raise-prerequisites-af5a049"></a>

#### 2.3.8 作業の段階と承認

変更を承認するときは、目標の機能レベルの数字だけでなく、それによって参加できなくなる DC のバージョン、使いたい機能、全ドメインの準備の状態、バックアップと復元の能力、業務アプリケーションの対応を明記します。対応表の条件を満たしても、たとえばバックアップ製品が32KB 形式の DB を扱えなければ、任意機能を有効にした後に DC を復元できなくなります。

新 DC の導入・旧 DC の降格・レベル引き上げ・オプション有効化を同じメンテナンス枠にまとめる場合、各段階の停止条件を決めます。新しい DC の初期複製が終わらないうちに古い DC を降格し、そのまま機能レベルを上げると、問題が出たときに、どの段階で起きたのか、どこまで戻せるのかがわからなくなります。各段階で確かめるべき値が正常であることを見てから、次の段階へ進むのが基本です。

上げた直後に、32KB ページのような別の取り消せない機能を続けて有効にすると、問題が起きたときに、どちらの変更が原因かを切り分けにくくなります。上げた後は、すべての DC に値が届いたこと、イベントログにエラーがないこと、認証と検索が普通に動くこと、新しい状態のバックアップが取れたことを確かめてから、次の変更を行います。上げる前に確かめた結果を、時間がたった後の次の変更にそのまま使い回さないでください。複製の遅れを際限なく待ちながら変更を重ねると、どの段階で問題が入ったのかを追えなくなります。

変更の計画には、実行する人の権限、接続先の DC、目標の機能レベル、全ドメイン・全 DC の一覧、実行の前後に読む値、作業を止める条件、回復の責任者を書いておきます。承認する人は、古い DC を今後参加させられなくなることと、任意機能を有効化した場合は引き下げもできなくなることを理解したうえで承認します。

実機で確かめる：[4.3 引き上げの前提と変更後の値を確認する](#ch23-observe-raise-prerequisites)

さらに詳しく：[3.1.1 msDS-Behavior-Version を持つ3つのオブジェクト](#ch23-behavior-version-cda7eb3)、[3.4 設定値・既定値・上限の一覧](#ch23-reference-values)

<a id="ch23-rollback-and-recovery" name="ch23-rollback-and-recovery"></a>

### 2.4 機能レベルを元に戻せるか

機能レベルは、条件を満たす範囲であれば、引き下げ（ロールバック）できます[[20]](#ch23-ref-20)。ただし、戻せる下限はフォレスト・ドメイン内の DC の OS バージョンで決まり、その機能レベルを前提とする任意機能を有効化した後は下げられません。この条件から外れると、フォレストの回復が必要になります。

<a id="ch23-rollback-and-recovery-1b2e957" name="ch23-rollback-and-recovery-1b2e957"></a>

#### 2.4.1 引き下げが認められる条件

サポートされる引き下げの下限は、DC の OS 構成に応じて次の2通りです[[20]](#ch23-ref-20)。

- フォレストまたはドメインに **Windows Server 2022 以前の DC だけ**が存在する場合：**Windows Server 2008**（`Windows2008Forest`／`Windows2008Domain`）まで引き下げ可能です。
- フォレストまたはドメインに **Windows Server 2025 の DC が1台でも**存在する場合：**Windows Server 2016**（`Windows2016Forest`／`Windows2016Domain`）まで引き下げ可能です（Windows Server 2025 の DC は2012 R2 以下の機能レベルに対応しないため、2016 が下限になります[[1]](#ch23-ref-1)[[20]](#ch23-ref-20)）。

引き下げを実行するには、さらに次の前提をすべて満たす必要があります[[11]](#ch23-ref-11)[[20]](#ch23-ref-20)。

| 前提 | 内容 |
|---|---|
| 現在の機能レベル専用の機能を有効化・使用していないこと | Recycle Bin（2008 R2 フォレスト機能レベル以上が条件[[17]](#ch23-ref-17)）、Microsoft Identity Manager（MIM）の PAM（2016 フォレスト機能レベル以上が条件[[1]](#ch23-ref-1)）、Database 32k Pages（2025 機能レベルが条件[[5]](#ch23-ref-5)）のような任意機能は、一度有効にすると無効へ戻せません（`IsDisableable: False`）。有効化した後は、その機能が要求する機能レベルより下へは下げられません[[11]](#ch23-ref-11)[[20]](#ch23-ref-20)。たとえば Windows Server 2025 機能レベルで32KB ページを有効化した後は、2016 機能レベルへ戻せません。 |
| ドメイン機能レベルがフォレスト機能レベルを下回らないこと | フォレストとドメインの両方を2025 から2016 へ下げる場合は、先にフォレスト機能レベルを `Set-ADForestMode` で `Windows2016Forest` へ下げてから、ドメイン機能レベルを `Set-ADDomainMode` で `Windows2016Domain` へ下げます[[20]](#ch23-ref-20)。 |
| 権限と操作マスターへの接続 | フォレスト機能レベルの引き下げには、Enterprise Admins の権限とスキーママスターへの接続が必要で[[20]](#ch23-ref-20)、`CN=Partitions` への属性更新を受け付けるドメイン名前付けマスターも稼働していなければなりません[[9]](#ch23-ref-9)。ドメイン機能レベルの引き下げには、Domain Admins（または Enterprise Admins）の権限と PDC エミュレーターへの接続が必要です[[20]](#ch23-ref-20)。GUI（`domain.msc`）のダイアログには引き下げの選択肢が出ないため、PowerShell の `Set-ADForestMode` と `Set-ADDomainMode` で低いレベルを指定し、`Get-ADForest` と `Get-ADDomain` で反映を確認します[[20]](#ch23-ref-20)。 |

機能レベルを引き下げられるかどうかは、[図23-6](#figure-23-functional-levels-12)の手順で判定します。

<a id="figure-23-functional-levels-12" name="figure-23-functional-levels-12"></a>

![図23-6 機能レベルを下げられるかの判定](../images/23-functional-levels-12.png)

**図23-6**　機能レベルを下げられるかの判定

[図23-6](#figure-23-functional-levels-12)の条件をすべて満たせば、`Set-ADForestMode`／`Set-ADDomainMode` で目標のレベルへ戻せます。具体的には、下げ先がサポートされる下限（2022 以前の DC のみなら2008、2025 の DC を含むなら2016[[20]](#ch23-ref-20)）以上であり、ドメイン機能レベルを下げる場合は現在のフォレスト機能レベル以上であること、さらに下げ先より高い機能レベルを要求する機能が未有効化であることです。フォレストとドメインの両方を下げる場合は、先にフォレスト機能レベルを下げてください。また、2025 から2016 へ下げるなら Database 32k Pages、2008 R2 から2008 へ下げるなら Recycle Bin が未有効化であることが条件です。一方、サポートされる下限よりさらに下へ戻したい場合や、下げ先より高い機能レベルを要求する任意機能を有効化した後に前の状態へ戻したい場合はコマンドレットでは下げられず、フォレストの回復が必要になります（[2.4.2節](#ch23-rollback-and-recovery-1c14390)）。

実機で確かめる：[4.6 機能レベルと Recycle Bin の有効化状態（引き下げ制約）を確認する](#ch23-observe-2025-mode-and-recyclebin)

<a id="ch23-rollback-and-recovery-1c14390" name="ch23-rollback-and-recovery-1c14390"></a>

#### 2.4.2 バックアップとフォレストの回復

サポートされる引き下げ条件から外れる場合（たとえば32KB ページを有効化した後）は、変更前のバックアップがあっても単体 DC の復元では戻せません。[Non-Authoritative Restore](../GLOSSARY.md#term-nonauthoritative-restore)（権限のない復元）や [Authoritative Restore](../GLOSSARY.md#term-authoritative-restore)（権限のある復元）で1台だけ戻しても、機能レベルや任意機能は押し戻せないためです。元の状態へ戻すには、変更後の状態を複製したすべての DC を廃止し、変更前のバックアップからフォレスト全体を回復する必要があります[[15]](#ch23-ref-15)（[第27章 2.7節](27-recovery-recycle-bin.md#ch27-forest-recovery)）。フォレスト全体の回復を行うとバックアップ以降に行われたすべてのディレクトリ変更も失われるため、試験用の環境で変更後の状態のバックアップを取り、そこから通常の DC 復元とフォレスト回復を行えることを、引き上げや任意機能の有効化の前に確かめておきます。

回復の試験では、バックアップの取得と復元先の OS、DB のページ形式、FSMO の役割を持つ DC、GC、DNS、SYSVOL、外部のアプリケーションの接続先まで含めて確かめます。特に、2025 機能レベルへ上げた後に続けて32KB ページを有効化すると、有効化前の8KB 形式のバックアップは通常の DC 復元に使えなくなり、`Set-ADForestMode` による2016 への引き下げもできなくなります[[5]](#ch23-ref-5)[[20]](#ch23-ref-20)。そのため、有効化の直後に32KB 形式のバックアップを取り直し、そこから復元できることを確かめておきます。

さらに詳しく：[3.2.2 2025 機能レベルと32KB ページ](#ch23-feature-requirements-ded62b4)、[3.4 設定値・既定値・上限の一覧](#ch23-reference-values)

<a id="ch23-mixed-environments" name="ch23-mixed-environments"></a>

### 2.5 混在環境と互換性

2016 機能レベルのまま新旧の DC を共存させる期間にも、機能レベルを上げた後にも、互換性の問題は起きます。その多くは機能レベルではなく、DC の OS、ポリシー、DB の形式の違いから来るので、それぞれを分けて調べる必要があります。

<a id="ch23-mixed-environments-3b33a7b" name="ch23-mixed-environments-3b33a7b"></a>

#### 2.5.1 混在期間の設計例

架空の単一フォレストに HQ ドメインと Branch ドメインがあるとします。HQ の全 DC は2025、Branch には2022 DC が残っています。HQ だけを見れば2025 へそろっていますが、フォレスト全体は「2025 の DC だけ」という2025 機能レベルの条件を満たしません。この場合、HQ ドメインのドメイン機能レベルは2025 に上げられますが、フォレスト機能レベルは Branch の2022 の DC がなくなるまで2016 のままにするしかありません。ドメイン機能レベルはフォレストより高くてよい（[2.2.3節](#ch23-dc-compatibility-ad2ba18)）ので、この状態は正しい移行の途中の形です（[図23-7](#figure-23-functional-levels-13)）。

<a id="figure-23-functional-levels-13" name="figure-23-functional-levels-13"></a>

![図23-7 HQ と Branch が混在する期間の例](../images/23-functional-levels-13.png)

**図23-7**　HQ と Branch が混在する期間の例

[図23-7](#figure-23-functional-levels-13)では、ドメイン機能レベルがドメインごとに決まり、フォレスト機能レベルは全ドメインのどれにも超えられないことが分かります。

フォレストを2016 のまま保てば、2022 と2025 の DC は同じフォレストで共存できます。このとき HQ の2025 の DC では、OS で決まる新しい動作（新規展開の既定の保護など）は働きますが、32KB ページのように、全 DC が2025 でドメインとフォレストの両方が2025 機能レベルであることを条件とする機能は使えません。フォレストを2025 に上げるには、Branch の2022 の DC を2025 に更新するか、新しい2025 の DC を置いてから古い DC を降格します。

Branch の古い DC が停止しているだけなら、その DC はまだディレクトリに登録されていて、引き上げの条件に数えられます。一覧に見えないからといって存在しないとは判断せず、正常に降格したのか、メタデータが残っているのか、将来つなぎ直す予定があるのかを確かめます。フォレストを2025 に上げた後は、2022 の DC をそのフォレストで動かすことはサポートされません（[2.2.1節](#ch23-dc-compatibility-ef4402a)）。停止中の古い DC を後で戻す計画があるなら、上げる前に扱いを決めておく必要があります。

旧 DC の撤去前に、支店クライアントがどの DNS、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）、GC、LDAP を使っているか確認します。AD のサイト構成が冗長でも、支店アプリが旧 DC の IP を固定していれば、旧 DC 撤去で停止します。これは依存先切り替えの不備であり、機能レベルそのものの障害ではありません。

<a id="ch23-mixed-environments-3283786" name="ch23-mixed-environments-3283786"></a>

#### 2.5.2 クライアントとアプリケーションへの影響

機能レベルが決めるのは、DC どうしの動作と、DC が認証時に課す制限です。ドメインやフォレストを使うクライアントの OS やアプリケーションは、機能レベルを上げただけでは制限されません[[10]](#ch23-ref-10)[[15]](#ch23-ref-15)。ただし、古いアプリケーションが、新しい DC の LDAP 署名の要求や Kerberos の暗号の制限に対応できずに失敗することはあります。その多くは、DC の OS や更新プログラム、セキュリティポリシーで変わった条件が原因であり、機能レベルを下げても解決するとは限りません。

原因を特定するには、アプリケーションのバージョンとその AD への対応、接続先 DC の OS と更新、機能レベル、TLS・LDAP・Kerberos の実際の設定を、別々の項目として記録して比べます。項目を分けておけば、たとえば同じ機能レベルの別の DC では成功するという比較から、原因が機能レベルではなく DC の設定にあると絞り込めます。製品のシステム要件が機能レベルを指定していれば、それは満たす必要がありますが、満たしていても、アプリケーションが使うすべての接続（LDAP、Kerberos、TLS など）で動作することまでは保証されません。

クライアントの OS は機能レベルで制限されません[[1]](#ch23-ref-1)。しかし、Kerberos の暗号の種類、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）の制限、LDAP 署名、Server Message Block（SMB）署名、TLS、証明書の信頼など、DC の OS や設定で決まる条件はクライアントにも及びます。たとえば Windows Server 2025 では Kerberos の DES が削除され[[22]](#ch23-ref-22)、2025 の DC は RC4 のチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を発行しません[[13]](#ch23-ref-13)（[第31章 2.13節](31-kerberos.md#ch31-encryption-basics)）。そのため、これらにしか対応しない古いクライアントは、機能レベルに関係なく2025 の DC で認証に失敗し得ます。「メンバーの OS は機能レベルと関係しない」ことは、「すべての古いクライアントが2025 の DC で問題なく動く」ことを意味しません。

<a id="ch23-mixed-environments-040d13c" name="ch23-mixed-environments-040d13c"></a>

#### 2.5.3 機能レベルとセキュリティ設定の試験を分ける

新しい DC を導入した後に古い LDAP アプリケーションだけが失敗するようになったら、まず TCP や TLS の接続、バインドの方式、署名と暗号化、チャネルバインディングトークン（[CBT](../GLOSSARY.md#term-ldap-channel-binding)）、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）、使っているアカウントを調べます。Windows Server 2025 では LDAP の既定が変わっていて、新しく展開した AD ではサーバーが LDAP 署名を必須とし[[7]](#ch23-ref-7)、CBT は When supported になります[[21]](#ch23-ref-21)。インプレースアップグレードした DC は既存のポリシーを保ちますが、サーバーの署名のポリシーが未設定なら署名が必須になります[[7]](#ch23-ref-7)。署名に対応しないアプリケーションは、これによって失敗し得ます。この変化は OS の既定によるもので、機能レベルとは関係がありません。「2025 機能レベルへ上げたため LDAP が636番ポートを強制された」という説明は誤りであり、636番ポートの使用も必須ではありません。

LDAP の保護には、役割の違う仕組みがあります。署名は TLS を使わない [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）のメッセージが改ざんされていないこと（完全性）を保証し、SASL の暗号化（sealing）は内容を暗号化します。TLS は通信全体の機密性と完全性を守り、CBT は TLS のチャネルと SASL の認証を結び付けます（[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)）。389番ポートの上でも、署名や sealing、[StartTLS](../GLOSSARY.md#term-starttls) で保護できるため、使っているポート番号だけでは保護の状態はわかりません。

そのため、同じ2016 機能レベルの2つのドメインでも、片方は2022 の DC と既存のポリシー、もう片方は新しく展開した2025 の DC と新しい既定値で動いていれば、LDAP の接続の条件は違います。機能レベルが同じだからといって、クライアントの互換性の試験を省くことはできません。試験の記録には、DC の OS と更新の状態、適用されている GPO、クライアントのライブラリの保護の設定を残しておくと、後で結果の違いを説明できます。

<a id="ch23-mixed-environments-38945ab" name="ch23-mixed-environments-38945ab"></a>

#### 2.5.4 上げた後も働く互換性の条件

機能レベルによる互換性の条件は、機能レベルを上げる瞬間だけでなく、その後に新しい DC を昇格させるとき、古いバックアップから DC を回復するときにも働きます。たとえば2025 機能レベルに上げた後は、2022 の DC を新しく昇格させることはできません[[1]](#ch23-ref-1)[[8]](#ch23-ref-8)。上げる前にすべての DC が条件を満たしていたことは、その後に古い OS の DC を追加できることを意味しません。機能レベルは、こうした追加を拒むことで、すべての DC が同じ機能を使える状態を保つ仕組みです。

バックアップから DC を復元するときも、バックアップの OS と DB の形式が、復元先とフォレストの現在の状態に合っている必要があります。たとえば、古いバックアップを別の OS のバージョンのサーバーへ戻すときは、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）や名前が同じでも、OS と DB の形式が復元先に合っていなければ復元できません。特に32KB ページを有効にした後は、32KB 形式のバックアップしか使えない[[5]](#ch23-ref-5)ので、機能レベルの値だけでは、どのバックアップで回復できるかを判断できません。

実機で確かめる：[4.7 エラーの原因と機能レベルの反映を確認する](#ch23-level-diagnosis)

さらに詳しく：[3.2.5 機能レベルを要求しない変更](#ch23-feature-requirements-5825580)、[第18章「LDAP 署名・暗号化・チャネルバインディングの仕組み」](18-ldap-security.md#ch18-overview)

<a id="ch23-observations" name="ch23-observations"></a>

### 2.6 状態の確認に使う値とコマンド

`msDS-Behavior-Version` は、ドメイン・フォレストの機能レベルと各 DC の能力を保存します。[rootDSE](../GLOSSARY.md#term-rootdse) の `domainControllerFunctionality` は、接続先の DC の能力を返します。各 DC の `OperatingSystem` は、引き上げの条件を満たすかどうかを確かめる材料になります。

| 値・状態 | 意味 | 確認方法・コマンド | 関連する節 |
| --- | --- | --- | --- |
| ドメイン NC のルート・`CN=Partitions`・`NTDS Settings` の `msDS-Behavior-Version` | DFL、FFL、各 DC の能力を保存する整数値 | ADSI Edit、`Get-ADObject -Properties msDS-Behavior-Version`（[画面23-10a](#ch23-screen-verify-19-03-a)） | [3.1.1節](#ch23-behavior-version-cda7eb3)、[3.1.2節](#ch23-screen-verify-19-03-a-section) |
| `domainControllerFunctionality`、`domainFunctionality`、`forestFunctionality` | 接続先 DC の能力と、その DC が返すドメイン・フォレストの機能レベル | `Get-ADRootDSE -Server <DC>`、`[ADSI]"LDAP://<DC>/RootDSE"`（[画面23-11](#ch23-screen-verify-19-04)） | [3.1.4節](#ch23-behavior-version-e5911c3)、[3.1.5節](#ch23-screen-verify-19-04-section)、[3.1.6節](#ch23-observe-rootdse-integers) |
| 全ドメインの `DomainMode` と全 DC の `OperatingSystem`・サイト | 引き上げの条件に合わない DC とその配置を特定するための情報 | `Get-ADForest`、`Get-ADDomain -Server <Domain>`、`Get-ADDomainController -Filter * -Server <Domain>`（[画面23-5a](#ch23-screen-verify-19-05-a)） | [2.3.3節](#ch23-raise-prerequisites-1bebcac)、[4.3.1節](#ch23-screen-verify-19-05-a-section) |
| 構成 NC 配下の `nTDSDSA` 一覧と `msDS-JetDBPageSize` | 停止中 DC や RODC を含む全 DC の登録状況と DB ページ形式 | `Get-ADObject -SearchBase "CN=Sites,<ConfigNC>" -LDAPFilter '(objectClass=nTDSDSA)'`（[画面23-4](#ch23-screen-verify-19-09)） | [2.3.2節](#ch23-observe-all-ntdsdsa-in-config-nc)、[3.2.2節](#ch23-feature-requirements-ded62b4) |
| 任意機能の前提と有効状態 | Recycle Bin・PAM・Database 32k Pages の有効範囲と無効化可否 | `Get-ADOptionalFeature -Filter *`（[画面23-1](#ch23-screen-verify-19-08)） | [2.1.2節](#ch23-observe-combined-levels)、[2.4.1節](#ch23-rollback-and-recovery-1b2e957)、[4.6節](#ch23-observe-2025-mode-and-recyclebin) |

<a id="ch23-details" name="ch23-details"></a>

## 3. 詳細：機能レベルの属性表現・機能一覧と仕様

<a id="ch23-behavior-version" name="ch23-behavior-version"></a>

### 3.1 機能レベルの値の記録と読み方

前提：[2.1 機能レベルの適用範囲と他の状態との違い](#ch23-functional-level-scope)、[2.2 DC の OS と機能レベルの対応](#ch23-dc-compatibility)

DC の昇格や機能レベル引き上げの判定基準となる値は、ドメイン NC のルート・`CN=Partitions`・各 DC の `nTDSDSA` という3種類のオブジェクトの `msDS-Behavior-Version` 属性に記録されます。

<a id="ch23-behavior-version-cda7eb3" name="ch23-behavior-version-cda7eb3"></a>

#### 3.1.1 msDS-Behavior-Version を持つ3つのオブジェクト

機能レベルは、ディレクトリの中の属性 `msDS-Behavior-Version` として保存され、ほかのデータと同じように複製されます。この属性は3種類のオブジェクトにあり、置かれる場所によって意味が違います。ドメイン NC のルートオブジェクト（[第1章](01-domains-forests.md#ch01-partitions)）の値はドメイン機能レベル、構成 NC の `CN=Partitions` コンテナーの値はフォレスト機能レベル、各 DC の NTDS Settings オブジェクトの値はその DC の能力を表します[[3]](#ch23-ref-3)[[4]](#ch23-ref-4)[[8]](#ch23-ref-8)[[9]](#ch23-ref-9)。この3つのオブジェクトと値の対応は、[図23-8](#figure-23-functional-levels-05)のとおりです。

<a id="figure-23-functional-levels-05" name="figure-23-functional-levels-05"></a>

![図23-8 機能レベルの値を持つ3つのオブジェクト](../images/23-functional-levels-05.png)

**図23-8**　機能レベルの値を持つ3つのオブジェクト

[図23-8](#figure-23-functional-levels-05)では、フォレストの値が構成 NC の CN=Partitions、ドメインの値がドメイン NC のルート、DC の値が各 DC の NTDS Settings に置かれ、同じ属性でも配置場所によって意味が変わります。また、各 DC の値がドメイン機能レベルの上限を、各ドメインの値がフォレスト機能レベルの上限を決めます。図中の具体的な値は、次の[画面23-10a](#ch23-screen-verify-19-03-a)〜[画面23-10c](#ch23-screen-verify-19-03-c)に対応します。

3つの値には上下の制約があります。ドメインの値は、そのドメインのどの DC の値も超えられず、フォレストの値は、どのドメインの値も超えられません（[3.1.3節](#ch23-behavior-version-e318545)）。一方、スキーマのバージョンを表す `objectVersion`（スキーマ NC のルートにあります。[第2章 3.3節](02-schema.md#ch02-versions)）や、有効化済みの任意機能を記録する `msDS-EnabledFeature` 属性（`CN=Partitions` やドメインルートに記録されます。[3.1.2節](#ch23-screen-verify-19-03-a-section)・[2.1.2節](#ch23-observe-combined-levels)）はこれらとは別の属性であり、機能レベルを上げても自動では変わりません。

実機で確かめる：[4.5 CN=Partitions の msDS-Behavior-Version と複製メタデータを確認する](#ch23-observe-ffl-behavior-version-meta)

<a id="ch23-observe-behavior-version" name="ch23-observe-behavior-version"></a>
<a id="ch23-screen-verify-19-03-a-section" name="ch23-screen-verify-19-03-a-section"></a>

#### 3.1.2 3つのオブジェクトの msDS-Behavior-Version の表示

ドメイン NC のルート、構成 NC の `CN=Partitions`、および DC の NTDS Settings に保存された `msDS-Behavior-Version` は、ADSI Edit で既定の名前付けコンテキスト（Default naming context）と構成（Configuration）に接続し、各オブジェクトの Attribute Editor を開くことで直接読めます。

<a id="ch23-screen-verify-19-03-a" name="ch23-screen-verify-19-03-a"></a>

![画面23-10a ドメインのルートの msDS-Behavior-Version](../images/captures/VERIFY-23-03-a.png)

**画面23-10a**　ドメインのルートの msDS-Behavior-Version

<a id="ch23-screen-verify-19-03-b" name="ch23-screen-verify-19-03-b"></a>

![画面23-10b CN=Partitions の msDS-Behavior-Version](../images/captures/VERIFY-23-03-b.png)

**画面23-10b**　CN=Partitions の msDS-Behavior-Version

<a id="ch23-screen-verify-19-03-c" name="ch23-screen-verify-19-03-c"></a>

![画面23-10c DC の NTDS Settings の msDS-Behavior-Version](../images/captures/VERIFY-23-03-c.png)

**画面23-10c**　DC の NTDS Settings の msDS-Behavior-Version

[画面23-10a](#ch23-screen-verify-19-03-a)〜[画面23-10c](#ch23-screen-verify-19-03-c)では、ドメイン NC のルート（[画面23-10a](#ch23-screen-verify-19-03-a)）と構成 NC の `CN=Partitions`（[画面23-10b](#ch23-screen-verify-19-03-b)）が `7 = ( WIN2016 )`、対象 DC の NTDS Settings（`CN=Sites`、`CN=Default-First-Site-Name`、`CN=Servers`、`CN=DC01` の下。[画面23-10c](#ch23-screen-verify-19-03-c)）が `10 = ( WIN2025 )` です。同じ属性でも、ドメインとフォレストは2016（7）、DC は2025（10）と値が違い、置かれた場所ごとに別の意味を持つことがわかります。ADSI Edit は、整数の後ろの括弧に対応する名前を添えて表示しています。[画面23-10c](#ch23-screen-verify-19-03-c)では、NTDS Settings の `msDS-JetDBPageSize` が32768 で、この DC が32KB ページに対応した DB を持つこともわかります（[第4章 2.2節](04-database-32k-pages.md#ch04-database-states)）。

3つの画面の `msDS-EnabledFeature` は `<not set>` ですが、これは表示したオブジェクトに記録がないことを示すだけで、フォレスト全体で任意機能が何も有効になっていないという意味ではありません。任意機能は、機能ごとの有効範囲を含めて調べる必要があります。Recycle Bin の有効状態は、[第27章 4.2節](27-recovery-recycle-bin.md#ch27-observe-recycle-bin-enablement)の `Get-ADOptionalFeature` による `EnabledScopes` の表示と対応させて読みます。任意機能の有効状態と、ここで見た `msDS-Behavior-Version` の機能レベルは別の値です（[3.2.2節](#ch23-feature-requirements-ded62b4)・[3.2.4節](#ch23-feature-requirements-c4a158d)）。

<a id="ch23-behavior-version-e318545" name="ch23-behavior-version-e318545"></a>

#### 3.1.3 値の対応と上限の規則

`msDS-Behavior-Version` の値は整数で、機能レベルごとに次のように決まっています[[8]](#ch23-ref-8)[[9]](#ch23-ref-9)[[15]](#ch23-ref-15)。ADSI Edit の括弧の中の名前や、コマンドレットが表示する `Windows2016Domain` のような列挙名は、この整数を読み替えたものです。

|値|機能レベル|
|---|---|
|0|Windows 2000（ドメインでは mixed と native の両方。[3.3節](#ch23-legacy-levels)）|
|1|Windows Server 2003 interim（[3.3節](#ch23-legacy-levels)）|
|2|Windows Server 2003|
|3|Windows Server 2008|
|4|Windows Server 2008 R2|
|5|Windows Server 2012|
|6|Windows Server 2012 R2|
|7|Windows Server 2016|
|10|Windows Server 2025|

仕様の表には、値ごとに使える DC の OS が書かれていますが、3（2008）から7（2016）までは「Windows Server 2008 and later」のような「以降」の書き方で、10（2025）だけが「Windows Server 2025」となっています。7 の次は10 で、8 と9 は定義されていません[[8]](#ch23-ref-8)[[9]](#ch23-ref-9)。仕様の「以降」は、文字どおりには新しい OS の DC も含む書き方ですが、実際に動かせる DC の OS は専用ページの対応表が定めていて、2025 の DC が使える機能レベルは2016 と2025 だけです[[1]](#ch23-ref-1)。[DC ロケーター](../GLOSSARY.md#term-dc-locator)で Windows Server 2025 の DC を明示的に探すフラグ（`DS_DIRECTORY_SERVICE_13_REQUIRED`）は[3.4節](#ch23-reference-values)の表にあります。OS の名前、機能レベルの名前、保存される値の対応関係は、[図23-9](#figure-23-functional-levels-06)のとおりです。

<a id="figure-23-functional-levels-06" name="figure-23-functional-levels-06"></a>

![図23-9 OS と機能レベルと値の対応](../images/23-functional-levels-06.png)

**図23-9**　OS と機能レベルと値の対応

[図23-9](#figure-23-functional-levels-06)のとおり、2019 と2022 の DC には専用の機能レベルがなく、対応する最新の機能レベルは2016（値は7）になります。2012 R2 は値が6、2025 は値が10 であり、7 と10 の間の8 と9 は定義されていません。0 から5 は旧機能レベルの値です（[3.3節](#ch23-legacy-levels)）。

各 DC の NTDS Settings の値は、その DC の OS が実装している能力を表します。値はコードの能力を記録したものなので、管理者が大きな値を書いても、古い DC が新しい機能を実装するようにはなりません。仕様は、ドメインの機能レベルが、そのドメイン NC を保持している DC と保持するよう指示されている DC のどの能力も超えないこと、フォレストの機能レベルがどのドメインの機能レベルも超えないことを定めています[[8]](#ch23-ref-8)[[9]](#ch23-ref-9)。停止中の DC やメタデータだけが残った DC も引き上げの妨げになる（[2.3.4節](#ch23-raise-prerequisites-4db931d)）のは、この規則があるためです。

DC の能力の値は、その DC が新しい OS を動かしていることを表すだけです。すべての NC の複製が終わったか、SYSVOL が正常か、認証のポリシーが安全かといった運用の状態は表しません。能力の値が条件を満たしていても、DC が正しく動いているかは、複製やサービスの状態を別に見て確かめます。

<a id="ch23-behavior-version-e5911c3" name="ch23-behavior-version-e5911c3"></a>

#### 3.1.4 rootDSE とコマンドレットで読む

これらの値は、各 DC の rootDSE（DC が自分自身について公開する情報。[第1章](01-domains-forests.md#ch01-observe-partitions)）からも読めます。rootDSE の `domainControllerFunctionality` は接続先の DC の能力、`domainFunctionality` はその DC が属するドメインの機能レベル、`forestFunctionality` はフォレスト機能レベルを表します。`Get-ADRootDSE`、`Get-ADDomain`、`Get-ADForest` などのコマンドレットは、これらの整数を `Windows2016Domain` のような列挙名に変換して表示します。値を読むにはどの方法を使っても構いませんが、値の変更は、管理ツールか専用コマンドレットで行ってください（理由は[2.3.7節](#ch23-raise-prerequisites-0980ee7)）。

ディレクトリの属性の更新は複製で各 DC へ届くので、機能レベルを上げた直後は、接続する DC によって読める値が違うことがあります。機能レベルの引き上げの要求が受け付けられたこと、フォレストのすべての DC で新しい値が読めること、その機能レベルを条件とする機能を実際に安全に使えることは、順に確かめる別々の段階です。複製に失敗している DC には、新しい値が届き続けません。複製の遅延と見なして先へ進まず、複製の失敗を先に解消してください（[4.7.2節](#ch23-level-diagnosis-486756b)）。

<a id="ch23-screen-verify-19-04-section" name="ch23-screen-verify-19-04-section"></a>

#### 3.1.5 rootDSE の機能値（列挙名）の表示

`Get-ADRootDSE` は、接続先の DC が返す `domainControllerFunctionality`・`domainFunctionality`・`forestFunctionality` の整数値を列挙名に変換して表示します。次のコマンドは、2台の DC の rootDSE と、`Get-ADDomain`・`Get-ADForest` の表示を並べて出力します。

```powershell
'dc01.ad.example.com', 'dc02.ad.example.com' | ForEach-Object {
    Get-ADRootDSE -Server $_ |
        Select-Object dnsHostName,domainControllerFunctionality,domainFunctionality,forestFunctionality
}
Get-ADDomain -Server 'dc01.ad.example.com' | Select-Object DomainMode
Get-ADForest -Server 'dc01.ad.example.com' | Select-Object ForestMode
```

<a id="ch23-screen-verify-19-04" name="ch23-screen-verify-19-04"></a>

![画面23-11 rootDSE の 3つの機能値を DC ごとに読む](../images/captures/VERIFY-23-04.png)

**画面23-11**　rootDSE の 3つの機能値を DC ごとに読む

[画面23-11](#ch23-screen-verify-19-04)では、どちらの DC でも `domainControllerFunctionality` は `Windows2025`、`domainFunctionality` は `Windows2016Domain`、`forestFunctionality` は `Windows2016Forest` です。`Get-ADForest` の `ForestMode` と `Get-ADDomain` の `DomainMode` も同じ値になります。ドメインとフォレストの値は複製された属性なので、複製が終わっていればどの DC に問い合わせても同じになります。一方、`domainControllerFunctionality` は接続先の DC の能力なので、OS の違う DC が混在していれば DC ごとに違う値になります。この例では2台とも Windows Server 2025 なので、同じ値です。画面に表示されているのは `Get-ADRootDSE` が変換した列挙名で、rootDSE が返す値そのものは、[画面23-10a](#ch23-screen-verify-19-03-a)〜[画面23-10c](#ch23-screen-verify-19-03-c)の `7` や `10` のような数値です。

<a id="ch23-observe-rootdse-integers" name="ch23-observe-rootdse-integers"></a>

#### 3.1.6 rootDSE の機能値（整数値）の表示

`[ADSI]"LDAP://<DC>/RootDSE"` で直接参照すると、`Get-ADRootDSE` による列挙名への変換前の整数値（`10` や `7`）をそのまま読めます（[3.1.3節](#ch23-behavior-version-e318545)）。

```powershell
'dc01.ad.example.com', 'dc04.ad.example.com' | ForEach-Object {
    $r = [ADSI]"LDAP://$_/RootDSE"
    [pscustomobject]@{
        DC     = $_
        DCFunc = $r.domainControllerFunctionality.Value
        Domain = $r.domainFunctionality.Value
        Forest = $r.forestFunctionality.Value
    }
} | Format-Table -AutoSize
```

<a id="ch23-screen-verify-19-07" name="ch23-screen-verify-19-07"></a>

![画面23-12 rootDSE が返す domainControllerFunctionality・domainFunctionality・forestFunctionality の整数値](../images/captures/VERIFY-23-07.png)

**画面23-12**　rootDSE が返す domainControllerFunctionality・domainFunctionality・forestFunctionality の整数値

[画面23-12](#ch23-screen-verify-19-07)では、新規昇格した DC（`dc01`）とインプレースアップグレード済みの DC（`dc04`）の2台とも、`DCFunc: 10`（Windows Server 2025）、`Domain: 7`（Windows Server 2016）、`Forest: 7`（Windows Server 2016）の整数を返しています。以前の OS からインプレースアップグレードした DC でも DC の能力の値は `10` になるため、データベースのページ形式（8KB か32KB 対応か）は `msDS-JetDBPageSize` で別途確かめる必要があります（[3.2.3節](#ch23-feature-requirements-c186569)）。

<a id="ch23-behavior-version-df34e39" name="ch23-behavior-version-df34e39"></a>

#### 3.1.7 スキーマのバージョンとの関係

新しい OS の DC を導入する前のスキーマの準備（`adprep /forestprep`）は、既存のスキーマに新しいクラスと属性の定義を加える、フォレスト全体の変更です。実行するには Schema Admins、Enterprise Admins、Domain Admins のメンバーである必要があり、スキーママスターへ接続できなければなりません[[2]](#ch23-ref-2)。一方、ドメインとフォレストの機能レベルは別の属性に記録され、それぞれ PDC エミュレーターとドメイン名前付けマスターが更新を受け付けます（[2.3.6節](#ch23-raise-prerequisites-62287c1)）。スキーマの準備を済ませても、機能レベルは変わりません。この2つの操作の違いを[図23-10](#figure-23-functional-levels-07)で比較します。

<a id="figure-23-functional-levels-07" name="figure-23-functional-levels-07"></a>

![図23-10 スキーマの準備と機能レベルの引き上げの違い](../images/23-functional-levels-07.png)

**図23-10**　スキーマの準備と機能レベルの引き上げの違い

[図23-10](#figure-23-functional-levels-07)の違いのとおり、スキーマの準備は `objectVersion` を更新するだけで古い OS の DC の参加を拒みませんが、機能レベルの引き上げは `msDS-Behavior-Version` を書き換えて古い OS の DC の参加を拒みます。更新を受け付ける DC も異なり、スキーマの準備はスキーママスターが、機能レベルの引き上げは PDC エミュレーター（フォレストはドメイン名前付けマスター）が受け付けます。両者は独立しているため、片方を実行しても他方の値は変わりません。

同じように、スキーマに新しい属性の定義があっても、古い DC がその属性を使う機能を実装しているわけではありません。独自のアプリケーションでスキーマを拡張したフォレストでも同じです。スキーマが決めるのは値の型と制約、処理を実装するのは DC のコード、すべての DC が対応していることを保証するのが機能レベルです。たとえば、Windows Server 2025 のスキーマ更新で加わる `msDS-JetDBPageSize` の定義は2022 以前の DC にも複製されますが、それらの DC はこの属性に値を入れません（[第4章 2.2節](04-database-32k-pages.md#ch04-database-states)）。ある機能に何が必要かは、その機能の現在の資料で確かめます。

GC の部分属性セット（PAS）は、GC がフォレストのすべてのオブジェクトについて持つ属性の集合です（[第15章](15-global-catalog.md#ch15-replicas-and-pas)）。過去には、特定の機能レベルで使える機能に伴い、GC に配る属性が増えた例があります。現在の GC がどの属性を持つかは、スキーマの属性定義の `isMemberOfPartialAttributeSet` と、属性ごとの特別な扱いで決まります。機能レベルの名前だけでは判断できません。

実機で確かめる：[4.4 Windows Server 2025 機能レベルフォレストの ForestMode・DomainMode・スキーマ版数を確認する](#ch23-observe-2025-fl-schema-version)

<a id="ch23-feature-requirements" name="ch23-feature-requirements"></a>

### 3.2 各機能レベルで使えるようになる機能

前提：[2.1 機能レベルの適用範囲と他の状態との違い](#ch23-functional-level-scope)、[2.2 DC の OS と機能レベルの対応](#ch23-dc-compatibility)

機能レベルを上げて得られるのは、その機能レベルで追加された機能です。2012 R2 と2016 の機能レベルでは DC の認証の動作に関わる機能が加わり、2025 機能レベルでは32KB ページの任意機能を有効にできるようになりました[[1]](#ch23-ref-1)。任意機能は、機能レベルの条件を満たしたうえで別に有効にする必要がある点で、ほかの機能と性質が違います。機能レベルごとに追加される機能は、[図23-11](#figure-23-functional-levels-08)のとおりです。

<a id="figure-23-functional-levels-08" name="figure-23-functional-levels-08"></a>

![図23-11 機能レベルごとに加わる機能](../images/23-functional-levels-08.png)

**図23-11**　機能レベルごとに加わる機能

[図23-11](#figure-23-functional-levels-08)から読み取れるように、2012 R2 と2016 では認証や権限管理に関わる機能が追加されます。2016 機能レベルで追加される機能のうち、認証ポリシーや Kerberos の保護に関わる機能はドメイン機能レベルで、MIM の PAM はフォレスト機能レベルで有効になります。2025 機能レベルで加わるのは32KB ページの任意機能を有効にできる条件だけで、有効化そのものは別操作です。2016 機能レベルのドメインでは、これらの追加機能とは別に、SYSVOL の複製方式として分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）が前提条件になります。

<a id="ch23-feature-requirements-30277cc" name="ch23-feature-requirements-30277cc"></a>

#### 3.2.1 2012 R2・2016 機能レベルの機能

2012 R2 機能レベルで加わった主な機能は、Protected Users グループへの DC 側の保護、認証ポリシー、[認証ポリシーサイロ](../GLOSSARY.md#term-authentication-silo)です[[1]](#ch23-ref-1)。DC 側の保護により、Protected Users のメンバーが2012 R2 機能レベルのドメインで認証するときは、次の制限がかかります[[1]](#ch23-ref-1)[[14]](#ch23-ref-14)。

- 認証方式は Kerberos（AES 以上）に限られます。
- NTLM 認証、DES や RC4 の事前認証、制約なしおよび制約付きの委任は拒否されます。
- TGT の有効期間は最大4時間に制限され、最初の4時間を超えて TGT を更新することもできません。

これらは DC が認証時に課す制限であり、ドメイン機能レベルが条件になります。一方、資格情報のキャッシュ抑止など端末側の保護はクライアント OS の対応で決まり、Windows 8.1 以降で有効になります[[14]](#ch23-ref-14)。このため、グループへ追加した際の実効保護は DC とクライアント OS 双方の条件で変わります。

2016 ドメイン機能レベルで使えるようになった機能には、次の3つがあります。機能レベルは利用の前提であり、上げただけでこれらがすべて有効になるわけではありません[[1]](#ch23-ref-1)。

| 機能 | 設定とその範囲 |
|---|---|
| スマートカード必須アカウントのパスワードの期限切れ | ドメインの `msDS-ExpirePasswordsOnSmartCardOnlyAccounts` で、スマートカードのみを使うアカウントのパスワードをパスワードポリシーに従って期限切れにするかを制御します[[18]](#ch23-ref-18)。期限切れの対象はアカウントのパスワードで、証明書やカードの鍵ではありません（この秘密が NTLM で使える理由と設定の既定値は[第30章](30-passwords-secrets.md#ch30-nonhuman-smartcard)）。 |
| 認証元デバイスを制限したユーザーのネットワーク NTLM | 認証ポリシーで認証元を制限したユーザーに対しては、DC はネットワーク NTLM を通常拒否します。`msDS-UserAllowedNTLMNetworkAuthentication` を使う例外があり、これはドメイン全体を対象とする NTLM の許可ではありません[[19]](#ch23-ref-19)。 |
| Public Key Cryptography for Initial Authentication in Kerberos（[PKINIT](../GLOSSARY.md#term-pkinit)）Freshness | 対応する方法で PKINIT の事前認証に成功した利用者には、Fresh Public Key Identity SID が与えられます（KDC ポリシーと暗号方式の違いは[第58章](58-certificate-account-mapping.md#ch58-pkinit-freshness)）[[1]](#ch23-ref-1)。 |

2016 フォレスト機能レベルでは、MIM による PAM が加わりました[[1]](#ch23-ref-1)。これは利用の前提を示すものであり、新しい管理環境に一律に導入するという推奨ではありません（[第60章](60-privileged-access.md#ch60-jit-jea)）。

2016 機能レベルのドメインでは、SYSVOL の複製に DFSR を使うことが必須です[[1]](#ch23-ref-1)。Windows Server 2016 はファイル複製サービス（[FRS](../GLOSSARY.md#term-frs)）に対応する最後の Windows Server であり、2019 以降の DC を導入する前に SYSVOL を DFSR へ移行しておく必要があります（[第13章 2.7節](13-sysvol-dfsr.md#ch13-frs-migration)）。新しい OS の DC を追加しても、SYSVOL の複製方式は自動では DFSR に切り替わりません。そのため、FRS を使い続けているドメインでは、新しい DC の導入や機能レベルの引き上げの前に、DFSR への移行を済ませます。2016 が FRS に対応した最後の OS であることと、2016 機能レベルが DFSR を求めることは、別々の事実です。

<a id="ch23-feature-requirements-ded62b4" name="ch23-feature-requirements-ded62b4"></a>

#### 3.2.2 2025 機能レベルと32KB ページ

2025 機能レベルで加わる機能は、Database 32k pages 任意機能（optional feature）です[[1]](#ch23-ref-1)。任意機能とは、条件を満たしたうえで管理者が明示的に有効にする機能であり、機能レベルを上げただけでは有効になりません。そのため、新しい2025 の DC を導入して2025 機能レベルへ上げても、DB は8KB ページで動いたままです。32KB ページを使うには、機能レベルとは別に、この任意機能を有効にする必要があります（[第4章 2.3節](04-database-32k-pages.md#ch04-enablement-prerequisites)）[[5]](#ch23-ref-5)。

DB の形式は DC の作り方で決まります（[第4章 2.2節](04-database-32k-pages.md#ch04-database-states)）。そのため、「すべての DC の OS が2025 である」ことと「すべての DC が32KB 対応の DB を持つ」ことは別の条件であり、DC ごとの形式は NTDS Settings の `msDS-JetDBPageSize`（[画面23-10c](#ch23-screen-verify-19-03-c)、第4章 2.2節）で確かめる必要があります。

任意機能を有効にするには、次の5つの条件を満たす必要があります[[5]](#ch23-ref-5)。

| 条件 | 内容 |
|---|---|
| 複製 | フォレストとドメインに複製のエラーがないこと |
| DC の OS と DB | すべての DC が Windows Server 2025 以降で、32KB 対応の DB を持つこと |
| 機能レベル | ドメインとフォレストの機能レベルが2025 以降であること |
| バックアップ | GC と FSMO の役割を持つ DC のバックアップを作成して検証済みであること |
| バックアップソフトウェア | 使用しているバックアップソフトウェアが32KB 形式を扱えることを、テスト環境で確かめてあること |

有効にした後は、有効化前の8KB 相当の動作へ戻せず、2025 の DC の復元に使えるのは32KB 形式のバックアップだけになります。有効化の前に取った8KB 形式のバックアップは、フォレスト全体を回復しない限り使えなくなります[[5]](#ch23-ref-5)。これらの条件を満たす順序は、[図23-12](#figure-23-functional-levels-02)のとおりです。

<a id="figure-23-functional-levels-02" name="figure-23-functional-levels-02"></a>

![図23-12 2025導入から32KB 有効化までの段階](../images/23-functional-levels-02.png)

**図23-12**　2025導入から32KB 有効化までの段階

[図23-12](#figure-23-functional-levels-02)のとおり、DC を 2025 へ統一して機能レベルを 2025 へ上げ、全 DC の DB の形式を確認し、複製と復元を検証したうえで任意機能を有効にします。段階ごとに調べる対象が異なるため、前の段階を終えても次の段階の条件を満たしたことにはなりません。たとえば、古い DC を降格して機能レベルを 2025 に上げても、インプレースアップグレードした DC の DB が 8KB のままであれば任意機能の条件は満たされません。32KB ページの有効化は取り消せないため、実行前に 32KB 形式のバックアップから復元できることを確かめておきます。

32KB ページを有効にするには、機能レベルの条件と任意機能の有効化の両方が必要で、片方だけでは足りません（多値属性に持てる値の数などの上限変化は[第4章](04-database-32k-pages.md#ch04-page-size-limits)）。また、Windows Server 2025 で変わった LDAP 署名の既定値（[2.5.3節](#ch23-mixed-environments-040d13c)）や、DC の探索の変更（[第5章](05-dns-ad.md#ch05-version-differences)）は、OS のバージョンで決まる変更であり、この2つの条件のどちらとも関係しません。

<a id="ch23-feature-requirements-c186569" name="ch23-feature-requirements-c186569"></a>

#### 3.2.3 32KB 対応の DB を持たない2025 の DC

DB の形式は OS ではなく DC の作り方で決まります。新しい2025 フォレストの最初の DC やネットワーク越しに新しく昇格した2025 の DC は32KB 対応の形式になりますが、インプレースアップグレードした DC は8KB の形式のままで、2025 機能レベルへ上げても違いは消えません[[5]](#ch23-ref-5)。メディアからのインストールである [Install From Media](../GLOSSARY.md#term-ifm)（IFM）やバックアップから復元した DC は作成元の DB の形式を引き継ぐため、インプレースアップグレード済みの8KB 形式 DC から作った IFM メディアを使うと8KB 形式になります（[第24章 2.5.19節](24-installation-promotion.md#ch24-directory-and-replicas-3a2a428)）。DC ごとの形式は `msDS-JetDBPageSize` で確かめます。DC ごとの DB の形式と、復元に使えるバックアップの条件の関係は、[図23-13](#figure-23-functional-levels-09)のとおりです（有効化前後の復元条件は[第4章 2.4節](04-database-32k-pages.md#ch04-irreversibility-and-recovery)）。

<a id="figure-23-functional-levels-09" name="figure-23-functional-levels-09"></a>

![図23-13 DB の形式とバックアップの条件](../images/23-functional-levels-09.png)

**図23-13**　DB の形式とバックアップの条件

[図23-13](#figure-23-functional-levels-09)のように、同じ Windows Server 2025 の DC であっても昇格の方法によって DB の形式が異なります。有効化前は8KB・32KB のどちらのバックアップからでも復元できますが、有効化後は32KB 形式のバックアップしか復元に利用できません。

32KB ページを有効にすると、メモリーの使用量が増えてサーバーの性能に影響することがあるので[[5]](#ch23-ref-5)、容量、性能、バックアップと復元にかかる時間を事前に試しておきます。機能レベルの引き上げは属性の値を1つ変える操作に見えますが、それによって有効にできるようになる32KB ページは、DB の保存形式と、復元に使えるバックアップの条件を変えます。機能レベルの引き上げと任意機能の有効化を別々に承認するのは、このように影響の範囲が違うからです。

<a id="ch23-feature-requirements-c4a158d" name="ch23-feature-requirements-c4a158d"></a>

#### 3.2.4 Recycle Bin と機能レベル

任意機能は32KB ページだけではありません。AD Recycle Bin（削除したオブジェクトを属性ごと復元できるようにする機能。[第27章 2.2節](27-recovery-recycle-bin.md#ch27-recycle-bin-enablement)）も、フォレスト機能レベルが Windows Server 2008 R2 以上であることを条件とする任意機能です[[17]](#ch23-ref-17)。現行の機能レベル（2012 R2・2016・2025）ではこの条件を満たしていますが、Recycle Bin は既定で無効の状態にあり、機能レベルの引き上げや Windows Server 2025 の DC 追加とは独立しています。有効化は管理者が Active Directory Administrative Center か Active Directory モジュールの PowerShell で明示的に実行し、一度有効にすると無効へ戻せません[[17]](#ch23-ref-17)。有効化した状態は `msDS-EnabledFeature` および `Get-ADOptionalFeature` の `EnabledScopes` に記録され（[3.1.2節](#ch23-screen-verify-19-03-a-section)、[2.1.2節](#ch23-observe-combined-levels)）、`msDS-Behavior-Version` の値とは独立して管理されます。

実機で確かめる：[4.6 機能レベルと Recycle Bin の有効化状態（引き下げ制約）を確認する](#ch23-observe-2025-mode-and-recyclebin)

<a id="ch23-feature-requirements-5825580" name="ch23-feature-requirements-5825580"></a>

#### 3.2.5 機能レベルを要求しない変更

[SIDHistory](../GLOSSARY.md#term-sid-history)、[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）、GC、基本的な LDAP の操作など、AD の多くの機能は、以前の機能レベルから引き続き使えます。最新の機能レベルを要求しない機能も多いので、新しい機能の名前を並べて「2025 機能レベルで有効になる」とまとめず、機能ごとに条件を確かめます。

Windows Server 2025 の新しい点にも、[2.1.3節](#ch23-functional-level-scope-40fb4fd)で見た分類が当てはまります。LDAP の保護の既定値は OS とポリシーで決まり、DC の探索で短い名前を DNS 名に対応付ける改善は DC の OS で決まります（[第5章 3.2節](05-dns-ad.md#ch05-flat-name-discovery)）。2025 機能レベルが条件になるのは32KB ページの任意機能で、その任意機能はさらに DB の形式と明示的な有効化を必要とします。これらを「2025 機能レベルの機能」とひとまとめにすると、機能レベルを上げる必要のない変更のために引き上げを急いだり、逆に機能レベルを上げれば使えるようになると誤解したりします。機能ごとに、それを使う主体、その主体が読み書きするデータ、変更がほかの DC へ伝わるかどうかから、条件を判断してください。

<a id="ch23-legacy-levels" name="ch23-legacy-levels"></a>

### 3.3 旧機能レベルと歴史的背景

<a id="ch23-legacy-levels-0e2b8c9" name="ch23-legacy-levels-0e2b8c9"></a>
<a id="ch23-legacy-levels-6b540fb" name="ch23-legacy-levels-6b540fb"></a>
<a id="ch23-legacy-levels-7fe61e8" name="ch23-legacy-levels-7fe61e8"></a>

前提：[2.1 機能レベルの適用範囲と他の状態との違い](#ch23-functional-level-scope)、[2.2 DC の OS と機能レベルの対応](#ch23-dc-compatibility)

Windows 2000 の mixed と Windows Server 2003 の interim（値 `1`）は、Windows NT 4.0 の DC との共存や移行のための機能レベルでした。Windows 2000 の native は、NT 4.0 の DC を含まない mixed からの移行先です。mixed と native は `msDS-Behavior-Version` がどちらも `0` で、`nTMixedDomain` 属性で区別します[[3]](#ch23-ref-3)[[15]](#ch23-ref-15)。現行の AD DS が扱う機能レベルは2012 R2・2016・2025 の3つで、Windows Server 2025 の DC が参加でき、新しいフォレストに設定できるのは2016 以上なので、これらの旧値は現在の移行では選べません[[1]](#ch23-ref-1)[[13]](#ch23-ref-13)。ただし、新しいデータの表現を理解できない DC が残っていないかを確かめること、ドメインとフォレストの条件を別々に確かめること、属性を直接書き換えて確認を飛ばさないことは、今の引き上げにも当てはまります。

<a id="ch23-reference-values" name="ch23-reference-values"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.2 DC の OS と機能レベルの対応](#ch23-dc-compatibility)、[2.3 機能レベルを上げる前提と手順](#ch23-raise-prerequisites)、[2.4 機能レベルを元に戻せるか](#ch23-rollback-and-recovery)

機能レベルの値、保存先、更新を受け付ける操作マスター、必要な権限、引き下げの下限は次のとおりです。

| 項目 | 場所・識別子 | 既定値・仕様 | 関連する節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| 現行の機能レベルと `msDS-Behavior-Version` | `6` = 2012 R2、`7` = 2016、`10` = 2025（`8`・`9` は未定義） | Windows Server 2025 の DC は `7`（2016）と `10`（2025）のみ対応し、`6` 以下では稼働不可 | [2.2.1節](#ch23-dc-compatibility-ef4402a)、[3.1.3節](#ch23-behavior-version-e318545) | [2.2.2節](#ch23-screen-verify-19-01-section)、[3.1.6節](#ch23-observe-rootdse-integers) |
| 機能レベルを記録する3種類のオブジェクト | ドメイン NC のルート / `CN=Partitions` / 各 DC の `NTDS Settings` | それぞれ DFL、FFL、DC の能力の値を記録。rootDSE では `domainFunctionality`・`forestFunctionality`・`domainControllerFunctionality` に対応 | [3.1.1節](#ch23-behavior-version-cda7eb3)、[3.1.4節](#ch23-behavior-version-e5911c3) | [3.1.2節](#ch23-screen-verify-19-03-a-section)、[3.1.5節](#ch23-screen-verify-19-04-section) |
| ドメイン機能レベルの更新受付と権限 | `Set-ADDomainMode` / `domain.msc` | PDC エミュレーターが受け付け、Domain Admins（または Enterprise Admins）が必要 | [2.3.4節](#ch23-raise-prerequisites-4db931d)、[2.3.6節](#ch23-raise-prerequisites-62287c1) | [4.3.2節](#ch23-screen-verify-19-06-a-section)、[4.3.4節](#ch23-screen-verify-19-06-c-section) |
| フォレスト機能レベルの更新受付と権限 | `Set-ADForestMode` / `domain.msc` | `CN=Partitions` への発生元の更新はドメイン名前付けマスターが受け付け（引き下げ手順はスキーママスター接続も要件）、Enterprise Admins が必要 | [2.3.5節](#ch23-raise-prerequisites-da0fcbc)、[2.3.6節](#ch23-raise-prerequisites-62287c1)、[2.4.1節](#ch23-rollback-and-recovery-1b2e957) | [4.5節](#ch23-observe-ffl-behavior-version-meta) |
| サポートされる引き下げ（ロールバック）下限 | `Set-ADForestMode` / `Set-ADDomainMode` | 2022 以前の DC のみなら2008 まで、2025 の DC を含むなら2016 まで（レベル専用機能・任意機能が未使用であること） | [2.4.1節](#ch23-rollback-and-recovery-1b2e957) | [4.6節](#ch23-observe-2025-mode-and-recyclebin) |
| 任意機能の前提機能レベルと無効化可否 | `CN=Optional Features,CN=Directory Service,...` | Recycle Bin（FFL 2008 R2 以上）、PAM（FFL 2016 以上）、Database 32k Pages（FFL/DFL 2025）。いずれも `IsDisableable: False` | [3.2.2節](#ch23-feature-requirements-ded62b4)、[3.2.4節](#ch23-feature-requirements-c4a158d) | [2.1.2節](#ch23-observe-combined-levels)、[4.6節](#ch23-observe-2025-mode-and-recyclebin) |
| Windows Server 2025 DC 探索フラグ | `DsGetDcName` の `DS_DIRECTORY_SERVICE_13_REQUIRED` | DC ロケーターで Windows Server 2025 の DC を明示要求するフラグ | [3.1.3節](#ch23-behavior-version-e318545) | —（2025 機能レベルとスキーマ版の確認は[4.4節](#ch23-observe-2025-fl-schema-version)） |
| スキーマ版と DB ページ形式の識別属性 | スキーマ NC ルート `objectVersion` / 各 DC の `NTDS Settings` `msDS-JetDBPageSize` | Windows Server 2025 スキーマは `objectVersion = 91`。DB 形式は `32768`（32KB 対応）と `8192`（8KB 形式）で機能レベルとは独立 | [3.1.7節](#ch23-behavior-version-df34e39)、[3.2.2節](#ch23-feature-requirements-ded62b4) | [2.1.2節](#ch23-observe-combined-levels)、[4.4節](#ch23-observe-2025-fl-schema-version)、[3.1.2節](#ch23-screen-verify-19-03-a-section) |
| Protected Users の TGT 有効期間上限 | ドメイン機能レベル 2012 R2 以上 | NTLM・RC4 事前認証・委任を拒否し、TGT 有効期間と更新上限を最大 `4` 時間に制限 | [3.2.1節](#ch23-feature-requirements-30277cc) | — |

<a id="ch23-hands-on" name="ch23-hands-on"></a>

## 4. 実機で確かめる：機能レベルの確認と引き上げ前後の変化

<a id="ch23-ho-tools" name="ch23-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章では、2016 機能レベルの `ad.example.com` での確認に加え、2025 機能レベルへの引き上げの例として、別のフォレスト `contoso.net`（DC：`fdc01`・`fdc02`、`fdc01` が全操作マスターを保持）を使います。`Database 32k Pages Feature`（[第4章 4.6.2節](04-database-32k-pages.md#ch04-observe-32k-enablement)）を有効にしたフォレストは 2016 へ引き下げられないので、2016 へ引き下げる手順（[4.5節](#ch23-observe-ffl-behavior-version-meta)の末尾）は、この機能を有効にする前のフォレストでだけ実行できます。

本章の確認で扱う状態変更操作は次のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| ドメイン・フォレスト機能レベルの引き上げ | 機能レベルを上げると、下位の DC を加えられなくなったり、利用できる機能が変わったりします。 | 2022 以前の DC のみなら Windows Server 2008（Recycle Bin 有効時は 2008 R2）、2025 の DC を含むなら 2016 まで引き下げ可能ですが、Database 32k Pages などの任意機能を有効化した後は下げられません。事前に[2.4節](#ch23-rollback-and-recovery)の条件と回復計画を確認してください。 |

<a id="ch23-observe-dc-compatibility" name="ch23-observe-dc-compatibility"></a>
<a id="ch23-screen-verify-19-02-a-section" name="ch23-screen-verify-19-02-a-section"></a>

### 4.2 管理ツールでの引き上げダイアログと権限の差を確認する

管理単位と権限の違い（[2.2.3節](#ch23-dc-compatibility-ad2ba18)）を確かめるため、Active Directory Domains and Trusts（`domain.msc`）でルートドメイン・フォレスト・子ドメインの引き上げダイアログを開きます。

<a id="ch23-screen-verify-19-02-a" name="ch23-screen-verify-19-02-a"></a>

![画面23-3a ルートドメインの機能レベルを上げるダイアログ](../images/captures/VERIFY-23-02-a.png)

**画面23-3a**　ルートドメインの機能レベルを上げるダイアログ

<a id="ch23-screen-verify-19-02-b" name="ch23-screen-verify-19-02-b"></a>

![画面23-3b フォレストの機能レベルを上げるダイアログ](../images/captures/VERIFY-23-02-b.png)

**画面23-3b**　フォレストの機能レベルを上げるダイアログ

<a id="ch23-screen-verify-19-02-c" name="ch23-screen-verify-19-02-c"></a>

![画面23-3c 子ドメインの機能レベルを上げるダイアログ](../images/captures/VERIFY-23-02-c.png)

**画面23-3c**　子ドメインの機能レベルを上げるダイアログ

<a id="ch23-screen-verify-19-02-d" name="ch23-screen-verify-19-02-d"></a>

![画面23-3d 子ドメインの管理者でない場合の同じダイアログ](../images/captures/VERIFY-23-02-d.png)

**画面23-3d**　子ドメインの管理者でない場合の同じダイアログ

Active Directory Domains and Trusts（`domain.msc`）で対象ドメインを右クリックして `Raise Domain Functional Level`（ドメイン機能レベルの引き上げ）を選ぶと、ドメイン用の引き上げダイアログが開きます。フォレスト機能レベルを上げる場合は、ツリー最上位の `Active Directory Domains and Trusts` を右クリックして `Raise Forest Functional Level`（フォレスト機能レベルの引き上げ）を選びます。

[画面23-3a](#ch23-screen-verify-19-02-a)はルートドメイン、[画面23-3b](#ch23-screen-verify-19-02-b)はフォレスト、[画面23-3c](#ch23-screen-verify-19-02-c)は子ドメイン（そのドメインの Domain Admins のメンバーで開いたもの）のダイアログで、どれも選択欄を開いたところです。現在の機能レベルは3つとも `Windows Server 2016` で、選べるのは `Windows Server 2025` だけです。現在より低い値は GUI の選択肢には出ません（引き下げは[2.4.1節](#ch23-rollback-and-recovery-1b2e957)のとおり PowerShell で行います[[20]](#ch23-ref-20)）。ダイアログはドメインごとにあり、フォレストのダイアログは別に1つあるので、機能レベルはドメインごととフォレストとで別々に管理される値であることがわかります。どのダイアログにも、上げた後は元に戻せない場合がある旨の警告（`After you raise the domain functional level, it is possible that you may not be able to reverse it.`）が表示されます。

[画面23-3d](#ch23-screen-verify-19-02-d)は、ルートドメインの Domain Admins に属するアカウントで子ドメインの同じダイアログを開いたところで、`You do not have sufficient privilege to raise the domain functional level.` と表示され、Raise が押せません。ドメイン機能レベルを上げるには、そのドメインの Domain Admins か、フォレストの Enterprise Admins のメンバーである必要があります[[12]](#ch23-ref-12)。ルートドメインの Domain Admins は、子ドメインに対してはこのどちらにも当たりません。

<a id="ch23-observe-raise-prerequisites" name="ch23-observe-raise-prerequisites"></a>

### 4.3 引き上げの前提と変更後の値を確認する

引き上げの前には対象範囲の DC を調べ、引き上げの後は更新を受け付けた DC と複製先の DC の値を比較します（条件と変更の流れは[2.3節](#ch23-raise-prerequisites)、各オブジェクトの保存値と rootDSE の読み方は[3.1節](#ch23-behavior-version)）。

<a id="ch23-screen-verify-19-05-a-section" name="ch23-screen-verify-19-05-a-section"></a>

#### 4.3.1 ドメインが1つのフォレストで全 DC を走査する

<a id="ch23-screen-verify-19-05-a" name="ch23-screen-verify-19-05-a"></a>

[2.3.3節](#ch23-raise-prerequisites-1bebcac)の手順で、フォレスト内の全ドメインの `DomainMode`・`PDCEmulator` と、全 DC の `OperatingSystem`・`Site` を順に走査します。

```powershell
$f = Get-ADForest
$f | Format-List Name, ForestMode, Domains
foreach ($d in $f.Domains) {
    Get-ADDomain -Server $d | Format-List DNSRoot, DomainMode, PDCEmulator
}
foreach ($d in $f.Domains) {
    Get-ADDomainController -Filter * -Server $d |
        Format-Table Domain, Name, OperatingSystem, Site -AutoSize
}
```

![画面23-5a ドメインが 1つのフォレストで全 DC を走査する](../images/captures/VERIFY-23-05-a.png)

**画面23-5a**　ドメインが 1つのフォレストで全 DC を走査する

<a id="ch23-screen-verify-19-05-b" name="ch23-screen-verify-19-05-b"></a>

![画面23-5b 子ドメインを持つフォレストで全 DC を走査する](../images/captures/VERIFY-23-05-b.png)

**画面23-5b**　子ドメインを持つフォレストで全 DC を走査する

このコードを、ドメインが1つだけのフォレストで実行すると[画面23-5a](#ch23-screen-verify-19-05-a)、子ドメインを持つフォレストで実行すると[画面23-5b](#ch23-screen-verify-19-05-b)のようになります。[画面23-5a](#ch23-screen-verify-19-05-a)では、単一ドメインの `DomainMode` が `Windows2016Domain` であり、2台の DC（`DC01` と `DC02`、どちらも Windows Server 2025 Datacenter、サイト `Default-First-Site-Name`）が確認できます。[画面23-5b](#ch23-screen-verify-19-05-b)では、ルートドメインに加えて子ドメインも走査され、ドメインごとに `DomainMode` と `PDCEmulator` が別々に表示されます。`DomainMode` はどちらも `Windows2016Domain`、`ForestMode` は `Windows2016Forest` です。DC の表もドメインごとに分かれ、別サイト `Osaka` にある追加 DC（`DC03`）や RODC（`RODC01`）も一覧に含まれます。RODC も機能レベルの条件判定の対象になるため、こうして全ドメイン・全サイトの DC の `OperatingSystem` 列が、目標の機能レベルに対応する OS 以上であることを、引き上げの前に確かめます。

<a id="ch23-screen-verify-19-06-a-section" name="ch23-screen-verify-19-06-a-section"></a>

#### 4.3.2 PDC 以外の DC を指定した引き上げの要求

> [!WARNING]
> この節から[4.3.5節](#ch23-screen-verify-19-06-d-section)までのコマンドは、別フォレスト `contoso.net`（PDC エミュレーターの `fdc01` と追加 DC の `fdc02` の2台）でドメイン機能レベルを実際に `Windows2016Domain` から `Windows2025Domain` へ引き上げる状態変更操作を含みます。実行には Domain Admins（または Enterprise Admins）権限が必要です。試験用のフォレストで実施してください。本番環境で実施する場合は、事前に[2.3節](#ch23-raise-prerequisites)と[2.4節](#ch23-rollback-and-recovery)の条件を確認してください。

更新を受け付ける DC の制約（[2.3.6節](#ch23-raise-prerequisites-62287c1)）を確かめるため、別フォレストのドメインコントローラー（または管理端末）上の管理者 PowerShell から、まず PDC エミュレーターではない追加 DC（コマンド例では `fdc02.contoso.net`）を `-Server` に指定して `Set-ADDomainMode` を実行します。

```powershell
Get-ADDomain -Server 'fdc01.contoso.net' | Select-Object DNSRoot, DomainMode, PDCEmulator
Set-ADDomainMode -Identity 'contoso.net' -DomainMode Windows2025Domain -Server 'fdc02.contoso.net' -Confirm:$false
```

<a id="ch23-screen-verify-19-06-a" name="ch23-screen-verify-19-06-a"></a>

![画面23-6a PDC 以外の DC を指定した引き上げの要求](../images/captures/VERIFY-23-06-a.png)

**画面23-6a**　PDC 以外の DC を指定した引き上げの要求

[画面23-6a](#ch23-screen-verify-19-06-a)では、`PDCEmulator` が `FDC01` である状態で `fdc02.contoso.net` を指定して `Set-ADDomainMode` を実行したため、`Set-ADDomainMode : A referral was returned from the server`（`ADReferralException`）で失敗しています。PDC エミュレーター以外の DC はドメイン機能レベルの発生元の更新を自分では受け付けず、リフェラルを返すことが確認できます。

<a id="ch23-screen-verify-19-06-b-section" name="ch23-screen-verify-19-06-b-section"></a>

#### 4.3.3 要求が拒否された後の値と複製メタデータ

拒否された直後に、ドメイン NC のルートと `crossRef` の `msDS-Behavior-Version` および複製メタデータが変わっていないことを確認します（[2.3.6節](#ch23-raise-prerequisites-62287c1)）。

```powershell
Get-ADObject 'DC=contoso,DC=net' -Server 'fdc01.contoso.net' -Properties 'msDS-Behavior-Version' |
    Format-List DistinguishedName, 'msDS-Behavior-Version'
Get-ADObject 'CN=CONTOSO,CN=Partitions,CN=Configuration,DC=contoso,DC=net' -Server 'fdc01.contoso.net' -Properties 'msDS-Behavior-Version' |
    Format-List DistinguishedName, 'msDS-Behavior-Version'
repadmin /showobjmeta fdc01.contoso.net 'DC=contoso,DC=net' | Select-String 'msDS-Behavior-Version'
```

<a id="ch23-screen-verify-19-06-b" name="ch23-screen-verify-19-06-b"></a>

![画面23-6b 要求が拒否された後の値と複製メタデータ](../images/captures/VERIFY-23-06-b.png)

**画面23-6b**　要求が拒否された後の値と複製メタデータ

[画面23-6b](#ch23-screen-verify-19-06-b)では、ドメイン NC のルート `DC=contoso,DC=net` と構成 NC の `CN=CONTOSO,CN=Partitions,...` の `msDS-Behavior-Version` がどちらも `7`（`Windows2016Domain`）のままであり、`repadmin /showobjmeta` のバージョンも `1` のまま変化していません。

<a id="ch23-screen-verify-19-06-c-section" name="ch23-screen-verify-19-06-c-section"></a>

#### 4.3.4 PDC エミュレーターを指定した引き上げの後の値（msDS-Behavior-Version、DomainMode、ForestMode）

次に、PDC エミュレーターである `fdc01.contoso.net` を指定して `Set-ADDomainMode` を実行し、更新後の各オブジェクトの値を確認します（[2.3.6節](#ch23-raise-prerequisites-62287c1)）。

```powershell
Set-ADDomainMode -Identity 'contoso.net' -DomainMode Windows2025Domain -Server 'fdc01.contoso.net' -Confirm:$false
Get-ADObject 'DC=contoso,DC=net' -Server 'fdc01.contoso.net' -Properties 'msDS-Behavior-Version' |
    Format-List DistinguishedName, 'msDS-Behavior-Version'
Get-ADObject 'CN=CONTOSO,CN=Partitions,CN=Configuration,DC=contoso,DC=net' -Server 'fdc01.contoso.net' -Properties 'msDS-Behavior-Version' |
    Format-List DistinguishedName, 'msDS-Behavior-Version'
Get-ADDomain -Server 'fdc01.contoso.net' | Select-Object DomainMode
Get-ADForest -Server 'fdc01.contoso.net' | Select-Object ForestMode
```

<a id="ch23-screen-verify-19-06-c" name="ch23-screen-verify-19-06-c"></a>

![画面23-6c PDC エミュレーターを指定した引き上げの後の値（msDS-Behavior-Version、DomainMode、ForestMode）](../images/captures/VERIFY-23-06-c.png)

**画面23-6c**　PDC エミュレーターを指定した引き上げの後の値（msDS-Behavior-Version、DomainMode、ForestMode）

[画面23-6c](#ch23-screen-verify-19-06-c)では、PDC エミュレーターの `FDC01` で要求が受け付けられ、ドメインルートと `crossRef` の `msDS-Behavior-Version` がどちらも `10`、`DomainMode` が `Windows2025Domain` に更新されています。一方、`ForestMode` は `Windows2016Forest` のままであり、ドメイン機能レベルをフォレスト機能レベルより先に引き上げられることも分かります。引き上げの前後および接続先 DC の違いを整理すると次のようになります。

| 段階・接続先 | 実行結果 | ドメイン NC・`crossRef` の `msDS-Behavior-Version` | `DomainMode` / `ForestMode` |
| --- | --- | --- | --- |
| 引き上げ前（PDC 以外 `fdc02` へ実行） | `A referral was returned from the server` で失敗 | `7`（`Windows2016Domain`）・`Ver = 1` のまま変化なし | `Windows2016Domain` / `Windows2016Forest` |
| 引き上げ後（PDC `fdc01` へ実行） | 成功（他 DC へ複製で伝播） | `10`（`Windows2025Domain`）・`Ver = 2` へ更新 | `Windows2025Domain` / `Windows2016Forest`（FFL は別途引き上げ） |

<a id="ch23-screen-verify-19-06-d-section" name="ch23-screen-verify-19-06-d-section"></a>

#### 4.3.5 引き上げ後の複製メタデータ（PDC エミュレーターと追加 DC）

引き上げ完了後に、PDC エミュレーター（`fdc01`）と複製先 DC（`fdc02`）の両方から `msDS-Behavior-Version` 属性の複製メタデータを取得して比べます（[2.3.6節](#ch23-raise-prerequisites-62287c1)）。

```powershell
(Get-ADDomain -Server 'fdc01.contoso.net').PDCEmulator
'fdc01.contoso.net', 'fdc02.contoso.net' | ForEach-Object {
    Get-ADReplicationAttributeMetadata -Object 'DC=contoso,DC=net' -Server $_ -Attribute 'msDS-Behavior-Version' |
        Select-Object Server, AttributeName, AttributeValue, Version, LastOriginatingChangeDirectoryServerIdentity, LastOriginatingChangeUsn, LocalChangeUsn, LastOriginatingChangeTime
} | Format-Table -AutoSize
```

<a id="ch23-screen-verify-19-06-d" name="ch23-screen-verify-19-06-d"></a>

![画面23-6d 引き上げ後の複製メタデータ（PDC エミュレーターと追加 DC）](../images/captures/VERIFY-23-06-d.png)

**画面23-6d**　引き上げ後の複製メタデータ（PDC エミュレーターと追加 DC）

[画面23-6d](#ch23-screen-verify-19-06-d)では、`FDC01` と `FDC02` のどちらでも `Version` が `2`、発生元 DC（`OriginatingDC`）が `FDC01`、`Org.USN`（`32987`）と更新時刻が一致しており、異なるのは各 DC ローカルの `Loc.USN`（`FDC01` は `Org.USN` と同じ `32987`、`FDC02` は受信時に採番された `37121`）だけです。更新が PDC エミュレーターの `FDC01` で発生し、通常の[ディレクトリ複製](../GLOSSARY.md#term-ad-replication)によって `FDC02` へ伝播したことが裏付けられます。

<a id="ch23-observe-2025-fl-schema-version" name="ch23-observe-2025-fl-schema-version"></a>

### 4.4 Windows Server 2025 機能レベルフォレストの ForestMode・DomainMode・スキーマ版数を確認する

> [!WARNING]
> 以下の `Set-ADForestMode` は別フォレスト `contoso.net` のフォレスト機能レベルを `Windows2025Forest` へ引き上げる状態変更操作であり、Enterprise Admins 権限が必要です。試験用のフォレストで実施してください。本番環境で実施する場合は、事前に[2.3節](#ch23-raise-prerequisites)と[2.4節](#ch23-rollback-and-recovery)の条件を確認してください。`Database 32k Pages Feature` を有効にする前であれば、[4.5節](#ch23-observe-ffl-behavior-version-meta)末尾の手順で `Windows2016Forest`／`Windows2016Domain` へ戻せますが、有効にした後は戻せません。

DFL・FFL の関係（[2.2.3節](#ch23-dc-compatibility-ad2ba18)）とスキーマ版との関係（[3.1.7節](#ch23-behavior-version-df34e39)）を対比するため、[4.3.4節](#ch23-screen-verify-19-06-c-section)でドメイン機能レベルを引き上げた別フォレスト `contoso.net` のフォレスト機能レベルも引き上げます。ドメイン名前付けマスター（`fdc01.contoso.net`）で、Enterprise Admins 権限により `Set-ADForestMode` を実行して `Windows2025Forest` へ上げ、`ForestMode`・`DomainMode` およびスキーマの `objectVersion` を確かめます。すでに引き上げ済みのフォレストでは、`Set-ADForestMode` の行を飛ばし、確認の行だけを実行します。

```powershell
Set-ADForestMode -Identity 'contoso.net' -ForestMode Windows2025Forest -Server 'fdc01.contoso.net' -Confirm:$false
$s = 'fdc01.contoso.net'
[pscustomobject]@{
    ForestMode    = (Get-ADForest -Server $s).ForestMode
    DomainMode    = (Get-ADDomain -Server $s).DomainMode
    SchemaVersion = (Get-ADObject (Get-ADRootDSE -Server $s).schemaNamingContext -Server $s -Properties objectVersion).objectVersion
} | Format-List
```

<a id="ch23-screen-verify-19-11" name="ch23-screen-verify-19-11"></a>

![画面23-7a Windows2025Forest・Windows2025Domain とスキーマ objectVersion=91 の確認](../images/captures/VERIFY-23-11.png)

**画面23-7a**　Windows2025Forest・Windows2025Domain とスキーマ objectVersion=91 の確認

[画面23-7a](#ch23-screen-verify-19-11)では、`ForestMode : Windows2025Forest`、`DomainMode : Windows2025Domain`、`SchemaVersion : 91` がそろっていることが確認できます。[画面23-1](#ch23-screen-verify-19-08)（同じ `SchemaVersion : 91` でありながら機能レベルは `2016`）と比較すると、`objectVersion = 91` は Windows Server 2025 のスキーマ定義が入っていることを示すだけであり、フォレストとドメインの機能レベルが `Windows2025` になっているかは `ForestMode` と `DomainMode` で別途確認する必要があることが分かります。

フォレスト機能レベルの引き上げは、FSMO（操作マスター）を保持する DC がその役割のパーティションを複製パートナーと正常に複製できていないと、拒否されます。2台の DC を持つ機能レベル 2016 のフォレストで、構成 NC・スキーマ NC の複製完了前に `Set-ADForestMode` を実行した場合と、双方向の `repadmin /replicate` 完了後に再実行した場合の動作差を比べます。コードは、PDC エミュレーターとドメイン名前付けマスターを兼ねる DC で `-Server` を省略して実行する例です。

```powershell
# 1. 先にドメイン機能レベルを Windows2025Domain へ引き上げ、続けてフォレスト機能レベルを引き上げる
Set-ADDomainMode -Identity 'bench.example.test' -DomainMode Windows2025Domain -Confirm:$false
Set-ADForestMode -Identity 'bench.example.test' -ForestMode Windows2025Forest -Confirm:$false
Get-ADForest | Select-Object ForestMode
Get-ADDomain | Select-Object DomainMode

# 2. FSMO パーティション複製未完了で拒否された場合、構成 NC・スキーマ NC・ドメイン NC を双方向に複製して再試行する
$ncList = @(
    'CN=Configuration,DC=bench,DC=example,DC=test',
    'CN=Schema,CN=Configuration,DC=bench,DC=example,DC=test',
    'DC=bench,DC=example,DC=test'
)
foreach ($nc in $ncList) {
    repadmin /replicate benchdc01 benchdc02 $nc
    repadmin /replicate benchdc02 benchdc01 $nc
}
Set-ADForestMode -Identity 'bench.example.test' -ForestMode Windows2025Forest -Confirm:$false
Get-ADForest | Select-Object ForestMode
Get-ADDomain | Select-Object DomainMode
```

<a id="ch23-screen-verify-23-13" name="ch23-screen-verify-23-13"></a>

![画面23-7b フォレスト機能レベル引き上げ時の FSMO パーティション複製検証による拒否と双方向複製後の成功](../images/captures/VERIFY-23-13.png)

**画面23-7b**　フォレスト機能レベル引き上げ時の FSMO パーティション複製検証による拒否と双方向複製後の成功

[画面23-7b](#ch23-screen-verify-23-13)の1回目の実行では、`Set-ADDomainMode` で `DomainMode : Windows2025Domain` へ上がった直後に `Set-ADForestMode` を実行します。すると、`The FSMO role ownership could not be verified because its directory partition has not replicated successfully with at least one replication partner` のエラーで拒否されます。`ForestMode` は `Windows2016Forest` のままです。これは、FSMO の所有 DC が、その役割のパーティションを複製パートナーと正常に複製できていないと、フォレスト機能レベルの引き上げが拒否される動作です。続いて `CN=Configuration`・`CN=Schema`・ドメイン NC を双方向に `repadmin /replicate` して `"completed successfully"` を得た後に `Set-ADForestMode` を再実行すると、即座に成功して `ForestMode : Windows2025Forest` になります。この引き上げの前後で `Database 32k Pages Feature` の有効化がどう変わるか（機能レベル 2016 での拒否と 2025 引き上げ後の成功）は、[第4章 4.3.1節](04-database-32k-pages.md#ch04-screen-verify-04-12)で確認できます。

| 実行段階 | `Set-ADForestMode -ForestMode Windows2025Forest` の結果 | `ForestMode` / `DomainMode` |
| --- | --- | --- |
| 複製完了前（FSMO 検証失敗） | `The FSMO role ownership could not be verified because its directory partition has not replicated successfully with at least one replication partner` で拒否 | `Windows2016Forest` / `Windows2025Domain` |
| 双方向 `repadmin /replicate` 後 | 成功（`OK`） | `Windows2025Forest` / `Windows2025Domain` |

<a id="ch23-observe-ffl-behavior-version-meta" name="ch23-observe-ffl-behavior-version-meta"></a>

### 4.5 CN=Partitions の msDS-Behavior-Version と複製メタデータを確認する

フォレスト機能レベルの記録先と更新受付（[2.3.6節](#ch23-raise-prerequisites-62287c1)、[3.1.1節](#ch23-behavior-version-cda7eb3)）を確かめます。ドメインコントローラー（または管理端末）の管理者 PowerShell から、`Windows2025Forest` へ引き上げた別フォレスト `contoso.net` の構成 NC にある `CN=Partitions` の `msDS-Behavior-Version` 現在値と `repadmin /showobjmeta` の更新メタデータを取得します。次のコードは確認コマンドの例です。管理端末からも実行できるよう、`repadmin` の宛先と `Get-ADObject` の `-Server` に DC の FQDN を指定しています。

```powershell
repadmin /showobjmeta fdc01.contoso.net 'CN=Partitions,CN=Configuration,DC=contoso,DC=net' |
    Select-String -Pattern 'msDS-Behavior-Version|Attribute' |
    Select-Object -First 6
Get-ADObject 'CN=Partitions,CN=Configuration,DC=contoso,DC=net' -Server 'fdc01.contoso.net' -Properties msDS-Behavior-Version |
    Format-List Name, msDS-Behavior-Version
```

<a id="ch23-screen-verify-19-12" name="ch23-screen-verify-19-12"></a>

![画面23-8 CN=Partitions における msDS-Behavior-Version（10）と repadmin /showobjmeta](../images/captures/VERIFY-23-12.png)

**画面23-8**　CN=Partitions における msDS-Behavior-Version（10）と repadmin /showobjmeta

[画面23-8](#ch23-screen-verify-19-12)の `repadmin /showobjmeta` の出力では、`CN=Partitions` の `msDS-Behavior-Version` 属性がドメイン名前付けマスターである `Default-First-Site-Name\FDC01` を発生元（`Originating DSA`）として更新され、`Ver`（バージョン）が初期作成時の `1` から引き上げ後の `2` へ進んでいることが分かります。続く `Get-ADObject` の出力では属性値が `10`（`Windows2025Forest`）となっており、フォレスト機能レベルの引き上げが `CN=Partitions` の単一属性更新として記録・複製されます。

| フォレスト機能レベルの変更前後 | `CN=Partitions` の `msDS-Behavior-Version` | `repadmin /showobjmeta` の `Ver` | 追加できる DC の OS |
| --- | --- | --- | --- |
| 引き上げ前（2016） | `7`（`Windows2016Forest`） | `1`（初期作成時のまま） | Windows Server 2016 / 2019 / 2022 / 2025 |
| 引き上げ後（2025） | `10`（`Windows2025Forest`） | `2`（ドメイン名前付けマスターが発生元） | Windows Server 2025 のみ（2022 以前の昇格は拒否される） |

`Database 32k Pages Feature` を有効にした後は、次のコマンドは拒否されます（[4.6節](#ch23-observe-2025-mode-and-recyclebin)の表）。有効にする前のフォレストに限り、確認後に元の `2016` 機能レベルへ戻せます。スキーママスターとドメイン名前付けマスターが稼働していることを確認したうえで、[4.6節](#ch23-observe-2025-mode-and-recyclebin)の順序に従い、先にフォレスト機能レベル、次にドメイン機能レベルを引き下げてください。

```powershell
# 32KB ページ機能を有効にする前のフォレストに限る（有効化済みのフォレストでは拒否される）
# <フォレスト名>・<ドメイン名> は、引き下げる対象の DNS 名に置き換える
# -Server には、フォレストはスキーママスター、ドメインは PDC エミュレーターの FQDN を指定する
Set-ADForestMode -Identity '<フォレスト名>' -ForestMode Windows2016Forest -Server '<スキーママスターの FQDN>' -Confirm:$false
Set-ADDomainMode -Identity '<ドメイン名>' -DomainMode Windows2016Domain -Server '<PDC エミュレーターの FQDN>' -Confirm:$false
```

<a id="ch23-observe-2025-mode-and-recyclebin" name="ch23-observe-2025-mode-and-recyclebin"></a>

### 4.6 機能レベルと Recycle Bin の有効化状態（引き下げ制約）を確認する

機能レベルの引き下げ制約（[2.4.1節](#ch23-rollback-and-recovery-1b2e957)、[3.2.4節](#ch23-feature-requirements-c4a158d)）を確かめます。ドメインコントローラー（または管理端末）の PowerShell から、現在の機能レベルと `Recycle Bin Feature` の有効化状態（`EnabledScopes`）を組み合わせて確認します。

```powershell
[pscustomobject]@{
    ForestMode        = (Get-ADForest).ForestMode
    DomainMode        = (Get-ADDomain).DomainMode
    RecycleBinEnabled = ((Get-ADOptionalFeature 'Recycle Bin Feature').EnabledScopes.Count -gt 0)
} | Format-List
```

<a id="ch23-screen-verify-19-10" name="ch23-screen-verify-19-10"></a>

![画面23-9 ForestMode・DomainMode と RecycleBinEnabled=True の確認](../images/captures/VERIFY-23-10.png)

**画面23-9**　ForestMode・DomainMode と RecycleBinEnabled=True の確認

[画面23-9](#ch23-screen-verify-19-10)では、`ForestMode : Windows2016Forest`、`DomainMode : Windows2016Domain` であり、`RecycleBinEnabled : True` となっています。この構成では、フォレスト内に Windows Server 2022 以前の DC しか存在しなかったとしても、`Recycle Bin Feature`（要求レベル `Windows2008R2Forest`）が有効なので、`Windows2008Forest` へは引き下げられません。Windows Server 2025 の DC が存在する環境では、DC の互換性の面からも、`Windows2016Forest` が引き下げの下限になります[[20]](#ch23-ref-20)。同様に、2025 機能レベルへ上げた環境で引き下げの余地が残っているかは、`Database 32k Pages Feature` の `EnabledScopes` が空かどうかで調べます。2025 機能レベルへ引き上げた後は、任意機能のオン／オフによって、引き下げの可否が次のように分かれます。

| `Database 32k Pages Feature` の状態 | `Set-ADForestMode` / `Set-ADDomainMode` での 2016 引き下げ | 戻す手順 |
| --- | --- | --- |
| オフ（未有効化・`EnabledScopes` が空） | **可能**（Windows Server 2025 DC を含むため 2016 が下限） | 先に `Set-ADForestMode -ForestMode Windows2016Forest`、次に `Set-ADDomainMode -DomainMode Windows2016Domain` の順で実行 |
| オン（有効化済み・`IsDisableable: False`） | **不可**（コマンドレットで拒否される） | フォレスト全体の回復が必要（有効化前の 8KB バックアップでの単体復元も不可） |

<a id="ch23-level-diagnosis" name="ch23-level-diagnosis"></a>

### 4.7 エラーの原因と機能レベルの反映を確認する

機能レベルに関係する障害の多くは、[3.1節](#ch23-behavior-version)の保存値か、[2.3節](#ch23-raise-prerequisites)の引き上げ条件のどちらかがそろっていないことから起きます。そのため、症状ごとに見る属性と複製の状態を決め、引き上げの後も継続して確認します。

<a id="ch23-level-diagnosis-8478f50" name="ch23-level-diagnosis-8478f50"></a>

#### 4.7.1 症状と調べる状態

機能レベルに関係する症状と、確認する状態は次のとおりです。

|症状|確認する状態|
|---|---|
|2025 DC の昇格が前提条件の確認で失敗する|ドメインとフォレストの機能レベル（2016 以上か）、SYSVOL の複製方式（DFSR か）、スキーマの準備|
|機能レベルの引き上げが拒否される|全 DC の能力、全ドメインの機能レベル、操作する人の権限、メタデータだけが残った DC|
|変更した後、DC によって表示が違う|接続先の DC、複製の状態、管理ツールのモジュールのバージョン|
|32KB の任意機能の条件がそろわない|OS だけでなく、DC ごとの DB の形式、機能レベル、バックアップ|
|古い LDAP アプリケーションだけが失敗する|LDAP の署名・チャネルバインディングの実際の設定とクライアントの対応。機能レベルだけで判断しない|

表の1行目のように2025 の DC の昇格が前提条件の確認で失敗した場合は、昇格時の前提検査（[第24章 2.3節](24-installation-promotion.md#ch24-promotion-prerequisites)）に沿って機能レベルや SYSVOL 複製方式を確認します。2行目の引き上げの拒否では、[2.3.3節](#ch23-raise-prerequisites-1bebcac)のコードで全ドメインの DC の `OperatingSystem` を見て、条件を満たさない DC がどのドメインとサイトにあるかを探します。

<a id="ch23-level-diagnosis-486756b" name="ch23-level-diagnosis-486756b"></a>

#### 4.7.2 上げた直後に値が食い違うとき

機能レベルの引き上げは、PDC エミュレーター（フォレストならドメイン名前付けマスター）で値が書き換わった時点で成功し、ほかの DC へは通常の複製で順に届きます（[2.3.6節](#ch23-raise-prerequisites-62287c1)）。そのため、上げた直後に接続先の DC を変えて読むと、まだ古い値を返す DC があります。時間がたっても値が変わらない DC があれば、表示の問題ではなく、その DC への複製が失敗している可能性が高いです。各 DC の rootDSE を読めば、その DC がどの値を持っているかがわかります（[画面23-11](#ch23-screen-verify-19-04)）。ドメインの値はそのドメインの DC に、フォレストの値は構成 NC としてフォレストのすべての DC に複製されるので、どちらの値がどの DC に届いていないかを分けて見ます。引き上げ直後としばらく後に各 DC の rootDSE が返す値の違いは、[図23-14](#figure-23-functional-levels-14)のとおりです。

<a id="figure-23-functional-levels-14" name="figure-23-functional-levels-14"></a>

![図23-14 上げた直後に DC ごとに値が違う例](../images/23-functional-levels-14.png)

**図23-14**　上げた直後に DC ごとに値が違う例

[図23-14](#figure-23-functional-levels-14)が示すように、PDC エミュレーターは値を書き換えた直後から10 を返しますが、ほかの DC は直後には7 を返し、複製が届いた時点で10 へ変わります。一方で、複製に失敗している DC は時間がたっても7 のまま残るため、単なる遅延として放置せず複製の失敗を調査してください。

<a id="ch23-level-diagnosis-9493abc" name="ch23-level-diagnosis-9493abc"></a>

#### 4.7.3 上げた後の継続確認

機能レベルを上げた後も、複製の状態、全ドメインの機能レベルの表示、古い DC が残っていないか、認証・検索・SYSVOL、バックアップを見続けます。次のコマンドで、フォレスト全体の複製状態と各 DC の能力の値（`msDS-Behavior-Version`）・DB ページ形式をまとめて確認できます。

```powershell
repadmin /replsummary
(Get-ADForest).Domains | ForEach-Object {
    Get-ADDomainController -Filter * -Server $_ | ForEach-Object {
        $ntds = Get-ADObject $_.NTDSSettingsObjectDN -Server $_.HostName -Properties 'msDS-Behavior-Version', 'msDS-JetDBPageSize'
        [pscustomobject]@{
            DC       = $_.HostName
            OS       = $_.OperatingSystem
            DCFunc   = $ntds.'msDS-Behavior-Version'
            PageSize = $ntds.'msDS-JetDBPageSize'
        }
    }
} | Format-Table -AutoSize
```

上げた時点の一覧は、その後に DC を追加したり、災害から回復したりして構成が変わった後の状態までは表しません。新しい DC を導入するときは、そのつど現在の機能レベルと OS の対応を確かめます。たとえば2025 機能レベルのフォレストには、2022 の DC を追加できません（[2.2.1節](#ch23-dc-compatibility-ef4402a)）。

アプリケーションの障害が出たときに原因をたどれるよう、変更の履歴は要素ごとに分けて残します。DC の OS の更新、機能レベル、LDAP の実際の設定、暗号の方式、DB の任意機能、証明書などを、まとめて「AD の更新」と記録すると、どの変更が問題を起こしたのかを後からたどれません。

[2.2.1節](#ch23-dc-compatibility-ef4402a)の対応表を満たして機能レベルを上げられても、[図23-12](#figure-23-functional-levels-02)の、DB の形式、バックアップ、復元の試験の条件を満たしたことにはなりません。上げた後も、OS と機能レベルの対応と、DB の形式とバックアップの条件を別々に確かめます。

<a id="ch23-summary" name="ch23-summary"></a>

## まとめ

機能レベルは、ドメインやフォレストのすべての DC が対応している能力を下限として記録し、それより古い DC の参加を拒むことで、新しい機能を全体で使える状態を保つ仕組みです（[2.1節](#ch23-functional-level-scope)）。OS のバージョン、スキーマ、ポリシー、任意機能とは別の条件で決まります。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| Windows Server 2025 の DC を既存のドメインへ追加するには、どの機能レベルが必要か | 現行の3つの機能レベル（2012 R2・2016・2025）のうち、Windows Server 2025 の DC は2012 R2 には対応しないため、対象ドメインとフォレストが先に2016 以上になっている必要があります。また、FFL は全ドメインの DFL を超えられません。 | [2.2節](#ch23-dc-compatibility) |
| ドメイン機能レベルとフォレスト機能レベルの引き上げは、何を前提にどの DC が受け付けるか | 停止中や別サイトの DC を含め、対象範囲の全 DC が目標世代以上であることが前提です。更新はドメインでは PDC エミュレーター、フォレストではドメイン名前付けマスターが受け付け、ほかの DC へは通常の複製で届きます。 | [2.3節](#ch23-raise-prerequisites)、[4.3節](#ch23-observe-raise-prerequisites) |
| 機能レベルを2025 へ上げた後、再び2016 へ引き下げられるのはどのような場合か | Windows Server 2025 の DC を含む環境でも、Database 32k Pages などの2025 専用機能を有効化していなければ、フォレスト→ドメインの順で2016 まで引き下げられます。取り消せない任意機能を有効化した後は下げられず、フォレスト全体の回復が必要です。 | [2.4節](#ch23-rollback-and-recovery)、[4.6節](#ch23-observe-2025-mode-and-recyclebin) |
| Windows Server 2025 の DC を導入した直後に古い LDAP アプリが失敗した場合、機能レベルが原因といえるか | いいえ。LDAP 署名要求や RC4 TGT 廃止などは DC の OS 既定やポリシーによる動作であり、機能レベルが2016 のままでも発生するため、機能レベル・OS・ポリシーを分けて切り分けます。 | [2.5節](#ch23-mixed-environments)、[4.7節](#ch23-level-diagnosis) |
| 同じ `msDS-Behavior-Version` 属性が置かれる3つのオブジェクトは、それぞれ何を表すか | ドメイン NC のルートはドメイン機能レベル、構成 NC の `CN=Partitions` はフォレスト機能レベル、各 DC の `NTDS Settings` はその DC 自身の実装能力を表します。 | [3.1節](#ch23-behavior-version) |

<a id="ch23-related" name="ch23-related"></a>

関係する章は次のとおりです。ドメインとフォレストの範囲は[第1章](01-domains-forests.md#ch01-overview)、32KB ページの仕組みと有効化条件は[第4章](04-database-32k-pages.md#ch04-overview)、更新を受け付ける操作マスターの役割は[第14章](14-operations-masters.md#ch14-overview)、AD LDS の機能レベルの考え方は[第21章](21-ad-lds.md#ch21-overview)、Recycle Bin とフォレストの回復は[第27章](27-recovery-recycle-bin.md#ch27-overview)、症状別の切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-overview)で解説しています。

[第24章](24-installation-promotion.md#ch24-overview)では、機能レベルの前提のもとで AD DS の役割を導入し、DC へ昇格・降格する仕組みを説明します。

<a id="ch23-references" name="ch23-references"></a>

## 参考資料

- [1] <a id="ch23-ref-1" name="ch23-ref-1"></a>Active Directory Domain Services functional levels（機能レベルと、対応する DC の OS の表）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/active-directory-functional-levels
- [2] <a id="ch23-ref-2" name="ch23-ref-2"></a>Upgrade domain controllers（Adprep と DC の移行の説明）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/upgrade-domain-controllers
- [3] <a id="ch23-ref-3" name="ch23-ref-3"></a>機能レベルの技術参照（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc739548(v=ws.10)
- [4] <a id="ch23-ref-4" name="ch23-ref-4"></a>MS-ADTS。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/d2435927-0999-4c62-8c6d-13ba31a52e1a
- [5] <a id="ch23-ref-5" name="ch23-ref-5"></a>Database 32k pages for Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/32k-pages-optional-feature
- [6] <a id="ch23-ref-6" name="ch23-ref-6"></a>Get-ADForest / Get-ADDomain / Get-ADDomainController。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adforest?view=windowsserver2025-ps 、https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-addomain?view=windowsserver2025-ps 、https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-addomaincontroller?view=windowsserver2025-ps
- [7] <a id="ch23-ref-7" name="ch23-ref-7"></a>LDAP signing overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing
- [8] <a id="ch23-ref-8" name="ch23-ref-8"></a>MS-ADTS Domain NC Functional Level。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/d7422d35-448a-451a-8846-6a7def0044df
- [9] <a id="ch23-ref-9" name="ch23-ref-9"></a>MS-ADTS Forest Functional Level。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/564dc969-6db3-49b3-891a-f2f8d0a68a7f
- [10] <a id="ch23-ref-10" name="ch23-ref-10"></a>Raise domain and forest functional levels in Active Directory Domain Services（引き上げの条件、必要な権限、フォレストの引き上げに伴うドメインの引き上げ）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/raise-domain-forest-functional-levels
- [11] <a id="ch23-ref-11" name="ch23-ref-11"></a>Set-ADDomainMode（受け付ける値、PDCエミュレーターを指定する例、機能を使っている間の引き下げ）。https://learn.microsoft.com/en-us/powershell/module/activedirectory/set-addomainmode?view=windowsserver2025-ps 、https://learn.microsoft.com/en-us/powershell/module/activedirectory/set-addomainmode?view=windowsserver2022-ps
- [12] <a id="ch23-ref-12" name="ch23-ref-12"></a>Raise the Domain Functional Level（必要なグループ）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-R2-and-2008/cc753104(v=ws.11)
- [13] <a id="ch23-ref-13" name="ch23-ref-13"></a>What's new in Windows Server 2025（2025の機能レベル、新しいフォレストの機能レベル）。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [14] <a id="ch23-ref-14" name="ch23-ref-14"></a>How to Configure Protected Accounts（Protected Usersの端末側とDC側の保護）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/how-to-configure-protected-accounts
- [15] <a id="ch23-ref-15" name="ch23-ref-15"></a>How to raise Active Directory domain and forest functional levels（KB322692。不可逆性、mixed/native、interim、手動での変更）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/raise-active-directory-domain-forest-functional-levels
- [16] <a id="ch23-ref-16" name="ch23-ref-16"></a>LDS service startup fails after you manually change msDS-Behavior-Version（KB4550446）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/lds-service-startup-fails
- [17] <a id="ch23-ref-17" name="ch23-ref-17"></a>Enable and use Active Directory Recycle Bin（前提となる機能レベル、既定で無効、有効化は取り消せない）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/adac/active-directory-recycle-bin
- [18] <a id="ch23-ref-18" name="ch23-ref-18"></a>MS-ADA2: msDS-ExpirePasswordsOnSmartCardOnlyAccounts。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-ada2/1ba3e699-77ab-4ba6-9d70-74616b1e11d4
- [19] <a id="ch23-ref-19" name="ch23-ref-19"></a>MS-APDS: NTLM Network Logon（認証ポリシーとネットワーク NTLM の場合分け）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-apds/a6969cdd-5441-4cf9-bcaa-4b7ffbf792b7
- [20] <a id="ch23-ref-20" name="ch23-ref-20"></a>Lower domain and forest functional levels in Active Directory Domain Services（機能レベルの引き下げ下限、前提条件、手順）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/lower-domain-forest-functional-levels
- [21] <a id="ch23-ref-21" name="ch23-ref-21"></a>LDAP Channel Binding in Active Directory（Windows Server 2025 新規展開での CBT 既定値 When supported）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-channel-binding
- [22] <a id="ch23-ref-22" name="ch23-ref-22"></a>Features removed or no longer developed in Windows Server（Windows Server 2025 での DES の削除）。https://learn.microsoft.com/en-us/windows-server/get-started/removed-deprecated-features-windows-server

[前の章：第22章](22-ad-design-decisions.md)｜[目次](../README.md#章一覧)｜[次の章：第24章](24-installation-promotion.md)
