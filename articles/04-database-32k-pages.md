# Active Directory 32KB データベースページの仕組み

[前の章：第3章](03-data-store.md)｜[目次](../README.md#章一覧)｜[次の章：第5章](05-dns-ad.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。以前のバージョンから引き継いだデータベースとの違いも扱います。

<a id="ch04-key-points" name="ch04-key-points"></a>

**この章のキーポイント**

- Windows Server 2025 の [AD DS](../GLOSSARY.md#term-ad-ds) は、新規作成するデータベースを [32KB ページ](../GLOSSARY.md#term-32kb-pages)対応形式（既定は 8k シミュレーション）で作成します[[1]](#ch04-ref-1)。既存の[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）と混在運用でき、管理者が[フォレスト](../GLOSSARY.md#term-forest)全体の条件を満たしたあとに任意機能を有効にすると、8KB ページで制約されていたレコードの規模と非リンク多値属性の値数の上限を広げられます[[1]](#ch04-ref-1)。この切り替えは不可逆です。
- 32KB は [Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）データベースのページサイズであり、オブジェクトに保存できるデータの制約を一部緩和します。[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）検索で一度に返せる件数は別の制限で決まります。
- 32KB ページは、DC の OS を Windows Server 2025 に上げるだけでは使えません。任意機能を有効にするには、フォレスト内の全 DC が対応するデータベースを持ち、全ドメインとフォレストの機能レベルが 2025 以上である必要があります。
- 有効化はフォレスト全体に及び、取り消せません。有効化後の通常の復元には 32k 形式のバックアップが必要になります。

**目次**

- [1. 概要：32KB データベースページとは何か、2段階有効化のメリット](#ch04-overview)
  - [1.1 32KB データベースページとは何か](#ch04-overview-format-states)
  - [1.2 32KB ページを2段階で有効化する方式のメリット](#ch04-overview-limits)
  - [1.3 全体像](#ch04-overview-migration)
- [2. 基本：32KB ページを成り立たせる仕組みと移行条件](#ch04-basics)
  - [2.1 ESE のページと 32KB ページの任意機能](#ch04-page-size-and-feature)
  - [2.2 DB の 3つの状態と DC ごとの形式の確認方法](#ch04-database-states)
  - [2.3 有効化の前提条件](#ch04-enablement-prerequisites)
  - [2.4 有効化の不可逆性とバックアップ、回復](#ch04-irreversibility-and-recovery)
  - [2.5 有効化までの判断と移行の進め方](#ch04-migration)
  - [2.6 状態の確認に使う値とコマンド](#ch04-observations)
- [3. 詳細：8KB ページの制約と 32KB で変わる上限](#ch04-details)
  - [3.1 8KB ページの制約と 32KB ページで変わること](#ch04-page-size-limits)
  - [3.2 設定値・既定値・上限の一覧](#ch04-settings-limits)
- [4. 実機で確かめる：DB 形式・任意機能と上限変化の確認](#ch04-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch04-ho-tools)
  - [4.2 DC ごとの DB 形式を確認する](#ch04-observe-database-states)
  - [4.3 機能レベルと任意機能の状態を確認する](#ch04-observe-enablement-prerequisites)
  - [4.4 退避した DB のヘッダーを確認する](#ch04-observe-irreversibility-and-recovery)
  - [4.5 有効化までの診断と準備を確認する](#ch04-observe-migration)
  - [4.6 上限の変化を確認する](#ch04-observe-limits)
  - [4.7 DB 形式と任意機能の状態の切り分け](#ch04-diagnosis)
- [まとめ](#ch04-summary)
- [参考資料](#ch04-references)

<a id="ch04-overview" name="ch04-overview"></a>

## 1. 概要：32KB データベースページとは何か、2段階有効化のメリット

<a id="ch04-overview-format-states" name="ch04-overview-format-states"></a>

### 1.1 32KB データベースページとは何か

AD DS のデータストアは ESE によって固定長ページ単位でレコードとインデックスを管理します（[第3章](03-data-store.md#ch03-overview)）[[7]](#ch04-ref-7)。そのページサイズは Windows 2000 以来 8KB でしたが、Windows Server 2025 で 32KB へ拡張する任意機能（`Database 32k Pages Feature`）が加わりました[[1]](#ch04-ref-1)。

DC の OS を Windows Server 2025 に更新しただけでは既存データベースの形式は変わらず、データベースは次の 3つの状態に分かれます[[1]](#ch04-ref-1)。

| 状態 | 意味 |
|---|---|
| 従来 8k 形式 | 以前の OS で作成された DB、または既存 DC を Windows Server 2025 へ上書きアップグレードした DB |
| 32k 対応形式（8k シミュレーション） | Windows Server 2025 で新規作成・昇格した DB。互換性のため任意機能を有効にするまで 8KB 相当で動作する |
| 32KB ページ有効 | フォレスト全体の前提条件を満たし、任意機能を有効化した状態。通常の操作では 8k シミュレーションへ戻せない |

32KB ページ機能で変わる範囲と、この機能だけでは変わらない範囲は次のとおりです[[1]](#ch04-ref-1)[[8]](#ch04-ref-8)[[10]](#ch04-ref-10)。

| 変わること | 変わらないこと |
|---|---|
| 64ビット Long Value ID（LID）と 32KB ページにより、非リンク多値属性の上限（約 1,200値→約 3,200値。32KB ページ仕様[[1]](#ch04-ref-1)および[4.6.2節](#ch04-observe-32k-enablement)の実測）などレコード規模の制約を緩和すること | [LDAP のページング](../GLOSSARY.md#term-ldap-paging)上限（`MaxPageSize`）や[属性値の分割取得](../GLOSSARY.md#term-range-retrieval)幅（`MaxValRange`）を広げること |
| 有効化前の混在期間中、8k 形式の DC と 8k シミュレーション中の 32k 対応 DC が通常どおり複製し合えること | OS の上書きアップグレードによって既存の 8k 形式 DB が自動で 32k 対応形式へ変換されること |
| フォレスト全体で前提条件を満たしたあとに、任意機能として一貫した切り替えを行えること | 有効化後に 8k シミュレーションへは戻せず、有効化前の 8k 形式バックアップで単体 DC を通常復元することもできないこと |

32KB ページの仕組みは、次の作業で必要になります。

- 運用：非リンク多値属性の書き込み上限エラー（`LDAP_ADMIN_LIMIT_EXCEEDED`）と、LDAP の管理制限による制約を切り分けるとき、または有効化に伴う [`lsass.exe`](../GLOSSARY.md#term-lsass) のメモリー消費と I/O 変化を監視するとき
- セキュリティ：バックアップメディアのページ形式と復元手順が有効化後も成り立つかを検証し、障害や侵害時に回復できない事態を防ぐとき
- 移行と回復：Windows Server 2025 への段階移行で上書きアップグレードと新規昇格を使い分け、全 DC の `msDS-JetDBPageSize`・機能レベル・バックアップ互換をそろえるとき

<a id="ch04-overview-limits" name="ch04-overview-limits"></a>

### 1.2 32KB ページを2段階で有効化する方式のメリット

Windows Server 2025 の AD DS で 32KB ページを「新規作成時の 32k 対応形式（8k シミュレーション）」と「フォレスト単位の不可逆な任意機能」の2段階に分ける構成は、次の要件を満たします[[1]](#ch04-ref-1)[[8]](#ch04-ref-8)。

- Windows 2000 以来の 8KB ページが課してきたオブジェクト規模や非リンク多値属性数の制約を、64ビット LID と 32KB ページで拡張できること
- 既存のフォレストへ Windows Server 2025 の DC を段階的に追加する間、以前の OS の DC や上書きアップグレードした DC と混在したまま安全に複製できること
- フォレスト内に 8KB 形式の DC が残っている段階で、一部の DC だけが 32KB 専用の大きなレコードを作って複製が失敗する事態を防ぐこと

既存の [`ntds.dit`](../GLOSSARY.md#term-ntds-dit) のページ形式はデータベース作成時に決まるため、OS の上書きアップグレードだけでは 32k 形式へ変換されません。また、フォレスト内に 8KB 形式の DC が1台でも残っている状態は、有効化の前提を満たしません[[1]](#ch04-ref-1)。

2段階の有効化では、新規昇格した Windows Server 2025 の DC は 32k 対応形式の DB を持ち、既定では 8k シミュレーションで動作します。フォレスト内の全 DC が 32k 対応形式になり、[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）と[フォレスト機能レベル](../GLOSSARY.md#term-ffl)（FFL）が 2025 以上で、複製が健全になった時点で、任意機能 `Database 32k Pages Feature` をフォレスト単位で有効化できます[[1]](#ch04-ref-1)[[8]](#ch04-ref-8)。

ただし、一度有効化すると 8k シミュレーションへは戻せず、有効化前に作成した 8k 形式のバックアップメディアは通常の DC 復元に使えません（[2.4.4節](#ch04-irreversibility-and-recovery-2807142)）。また、[Active Directory Lightweight Directory Services](../GLOSSARY.md#term-ad-lds)（AD LDS）でも構成セット単位で同様の任意機能が用意されていますが、AD DS の前提条件をそのまま当てはめることはできません[[1]](#ch04-ref-1)。

この方式では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
|---|---|---|
| ページサイズと LDAP の管理制限の区別 | 32KB ページで広がる上限と変わらない上限を取り違えない | ESE ページと LDAP `MaxPageSize`/`MaxValRange`・リンク値の分離 |
| OS の版と DB 形式の混在把握 | 同じ 2025 の DC でも上書きアップグレードと新規昇格を見分ける | 3つの DB 状態、`msDS-JetDBPageSize` による DC ごとの確認 |
| フォレスト全体の前提確認 | 8k 形式の DC や古い機能レベル、複製異常を残したまま有効化しない | 全 DC（[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）含む）の適格性、DFL/FFL 2025、[スキーマ](../GLOSSARY.md#term-schema) 91、複製正常性 |
| 不可逆性とバックアップ互換の維持 | 有効化後に復元不能にならないようメディア形式と回復計画をそろえる | `cbDbPage` の確認、有効化前後の復元メディア条件、[フォレスト回復](../GLOSSARY.md#term-forest-recovery)の例外 |
| 性能・互換性と段階移行の計画 | メモリー・I/O 変化とバックアップ製品互換を見極めて安全に移行する | 6つの事前判定項目、メモリー・I/O 監視、5段階の移行計画 |

<a id="ch04-overview-migration" name="ch04-overview-migration"></a>

### 1.3 全体像

DB の作成経路によって決まる形式の違いと、32KB ページ任意機能への不可逆な状態遷移を、[図4-1](#figure-04-database-32k-pages-01)に示します。

<a id="figure-04-database-32k-pages-01" name="figure-04-database-32k-pages-01"></a>

![図4-1 DB 作成経路と32KB ページの不可逆な状態遷移](../images/04-database-32k-pages-01.png)

**図4-1**　DB 作成経路と32KB ページの不可逆な状態遷移

[図4-1](#figure-04-database-32k-pages-01)では、既存の 8k 形式の DB を持つ DC の OS をその場で更新しても DB は作り直されず 8k 形式のまま残り、32k 対応形式の DB を持つには新しい DC として昇格させる必要があります。新しく昇格した DC の DB は当初 8k シミュレーションで動作し、フォレストの前提条件を満たして任意機能を有効にした時点で 32KB ページとして動き始め、通常の手段で 8k シミュレーションへ戻すことはできません。

<a id="ch04-basics" name="ch04-basics"></a>

## 2. 基本：32KB ページを成り立たせる仕組みと移行条件

<a id="ch04-page-size-and-feature" name="ch04-page-size-and-feature"></a>

### 2.1 ESE のページと 32KB ページの任意機能

ESE のページは、データベースがレコードやインデックスを管理する単位です。同じ「ページ」という語は LDAP の検索にも出てきますが、別のものです。混同すると、32KB ページに期待できる効果を見誤ります。

<a id="ch04-page-size-and-feature-8c0cc2a" name="ch04-page-size-and-feature-8c0cc2a"></a>

#### 2.1.1 ESE のページとは何か

ESE のページは、DB（`ntds.dit`。構造は[第3章 3.1.3節](03-data-store.md#ch03-tables-and-pages-304fc23)）がディスク上のレコードやインデックスを管理する単位であり、キャッシュへの読み込み、ディスクへの書き出し、障害からの回復もこの単位で進みます。同じ「ページ」という語を使っても、LDAP のページング検索で結果を分割する単位とは関係がありません。TCP のパケット、NT File System（NTFS）のクラスター、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）の有効期限（TTL）とも別のものです。2つの「ページ」の違いを[図4-2](#figure-04-database-32k-pages-04)で比較します。

<a id="figure-04-database-32k-pages-04" name="figure-04-database-32k-pages-04"></a>

![図4-2 ESE のページと LDAP の検索制御の違い](../images/04-database-32k-pages-04.png)

**図4-2**　ESE のページと LDAP の検索制御の違い

[図4-2](#figure-04-database-32k-pages-04)のとおり、ESE のページはキャッシュへの読み込み、ディスクへの書き出し、障害からの回復の単位として機能します。一方、LDAP の管理制限で扱う1回のページング応答で返す件数の上限、属性値の分割取得、[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）に載せる属性は、データベースのページサイズとは独立した仕組みで決まります。

このため、LDAP 検索で 1回に返る件数を増やす目的で 32KB ページを有効にしても効果はありません。1回のページング応答で返す件数の上限は LDAP の管理制限（`MaxPageSize` は既定 `1,000` 件、`MaxValRange` は既定 `1,500` 値。[第17章 3.3節](17-directory-search.md#ch17-query-limits)、実機での表示は[2.1.3節](#ch04-observe-default-query-policy-limits)）で決まり、多数の値を持つ属性は属性値の分割取得（range retrieval）で読みます。どの範囲をどの条件で検索するか、だれが何を読めるか、GC（[第15章 2.2節](15-global-catalog.md#ch15-replicas-and-pas)）にどの属性を載せるか（[部分属性セット](../GLOSSARY.md#term-pas)、PAS）も、それぞれ独立した仕組みで決まります。32KB ページを導入した後も、アプリケーションはページングと分割取得を使い、これらの制限の範囲内で読み取る必要があります。

<a id="ch04-page-size-and-feature-1022a7e" name="ch04-page-size-and-feature-1022a7e"></a>

#### 2.1.2 OS のバージョンと DB の形式は別の事実

AD DS の従来の ESE データベースは 8KB ページを使っていました。Windows Server 2025 は 32k 対応形式の DB を導入し、フォレスト全体で Database 32k pages 任意機能を有効にできるようにしました。ただし、この形式になるのは新しく作成される DB だけです。OS を 2025 へ更新しても、既存の DB が 32k 対応形式に作り直されるわけではありません[[1]](#ch04-ref-1)。

DB の状態は、次の 3つに区別できます[[1]](#ch04-ref-1)。

1. 以前からの**8k 形式 DB**。
2. 新しく作成された**32k 対応形式 DB の8k シミュレーション動作**。
3. 前提を満たして任意機能を有効化した**32KB ページ動作**。

1 と 2 は、どちらも 8KB ページとして動くので、動作だけを見ても区別しにくいです。しかし、任意機能の前提（すべての DC が 32k 対応形式の DB を持つこと）を満たすのは 2 だけで、1 は満たしません。このため移行を計画するときは、次の 5つを別々の項目として記録する必要があります。

- OS が 2025 か
- スキーマが 2025 のバージョン（`objectVersion` 91）か
- ドメインとフォレストの機能レベルが 2025 か
- DB が 32k 対応形式か
- 任意機能が有効か

5つは別々に確かめる項目なので、どれか1つが満たされても、ほかの項目が満たされたことにはなりません。5つの項目とそれぞれの確認先を[図4-3](#figure-04-database-32k-pages-05)に示します。

<a id="figure-04-database-32k-pages-05" name="figure-04-database-32k-pages-05"></a>

![図4-3 32KB ページの条件になる5つの別々の事実](../images/04-database-32k-pages-05.png)

**図4-3**　32KB ページの条件になる5つの別々の事実

[図4-3](#figure-04-database-32k-pages-05)のとおり、OS、スキーマ、機能レベル、DB の形式、任意機能の5つはそれぞれ独立した確認先を持ち、前の項目を満たしても次の項目が自動で切り替わるわけではありません。たとえば OS を Windows Server 2025 へ上げても既存 DB の形式は 8k のまま残るため、移行計画では5つを個別に照会して記録します。

<a id="ch04-observe-default-query-policy-limits" name="ch04-observe-default-query-policy-limits"></a>

#### 2.1.3 LDAP 側の制限値の表示

構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）の `CN=Default Query Policy` に定義された `lDAPAdminLimits` には、ESE のページサイズとは独立に管理される LDAP の検索件数・分割取得幅の上限値が記録されています。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
(Get-ADObject "CN=Default Query Policy,CN=Query-Policies,CN=Directory Service,CN=Windows NT,CN=Services,$cfg" -Properties lDAPAdminLimits).lDAPAdminLimits | Sort-Object
```

<a id="ch04-screen-verify-04-09" name="ch04-screen-verify-04-09"></a>

![画面4-1 CN=Default Query Policy の lDAPAdminLimits 一覧](../images/captures/VERIFY-04-09.png)

**画面4-1**　CN=Default Query Policy の lDAPAdminLimits 一覧

[画面4-1](#ch04-screen-verify-04-09)には、`MaxPageSize=1000`（1回の LDAP ページング応答で返すエントリ数の上限）や `MaxValRange=1500`（多値属性の分割取得で 1回に返す値数の上限）、`MaxReceiveBuffer=10485760` などの 13項目が並んでいます。これらはディレクトリシステムエージェント（DSA）のクエリポリシーで決まるプロトコル上の制限であり、32KB ページの任意機能を有効にして 1オブジェクトに約 3,200個の値を保存できるようになっても、`MaxPageSize` や `MaxValRange` が自動で増えるわけではありません。

さらに詳しく：[3.1 8KB ページの制約と 32KB ページで変わること](#ch04-page-size-limits)

<a id="ch04-database-states" name="ch04-database-states"></a>

### 2.2 DB の 3つの状態と DC ごとの形式の確認方法

[2.1.2節](#ch04-page-size-and-feature-1022a7e)で挙げた 3つの状態は、DB がどの経路で作られたかで決まり、各 DC の `nTDSDSA` オブジェクトにある `msDS-JetDBPageSize` 属性で状態 1 と 2 を見分けられます。状態 3 は `EnabledScopes` で確かめます（[2.3.3節](#ch04-enablement-prerequisites-483379f)）。

<a id="ch04-database-states-bfb3170" name="ch04-database-states-bfb3170"></a>

#### 2.2.1 DB が作られる経路と 3つの状態

DB が作られる経路と、そこで決まる状態は[図4-1](#figure-04-database-32k-pages-01)のとおりです。

3つの状態が作られる経路と、任意機能の前提としての扱いは次の表のとおりです。

| 状態 | 典型的な作成・維持経路 | 任意機能有効化の前提への扱い |
|---|---|---|
| 従来 8k 形式 | 旧 DC の DB、旧 DC からの上書きアップグレード | OS が 2025 でも 32k 対応 DB とは扱わない |
| 32k 対応形式・8k シミュレーション | 新規2025フォレスト／ドメイン／DC 昇格、32k 対応形式のバックアップからの復元 | 対応 DB の条件を満たし得る。全体条件は別 |
| 32KB ページ有効 | 全体条件を満たしたフォレストで任意機能を有効化 | 通常の8k シミュレーションへ戻せない |

<a id="ch04-database-states-888d181" name="ch04-database-states-888d181"></a>

#### 2.2.2 msDS-JetDBPageSize による DC ごとの形式の確認

同じ Windows Server 2025 の DC でも、新しく昇格した DC は状態 2、以前の OS から上書きアップグレードした DC は状態 1 になるので、1つのフォレストに両方が混在し得ます[[1]](#ch04-ref-1)。OS のバージョンの列だけを見た棚卸しでは、この違いは見えません。DC ごとの DB の形式は、構成名前付けコンテキスト（NC）にある各 DC の NTDS Settings オブジェクト（`nTDSDSA` クラス）の `msDS-JetDBPageSize` 属性で確かめられます（[4.2.1節](#ch04-screen-verify-04-01-a-section)の[画面4-3a](#ch04-screen-verify-04-01-a)・[画面4-3b](#ch04-screen-verify-04-01-b)）。構成 NC はフォレスト全体で共有する構成情報を収めた複製単位です。この値が `32768` なら 32k 対応形式の DB、`8192` なら 8k 形式の DB、値がなければ Windows Server 2022 以前の DC を表します[[8]](#ch04-ref-8)。任意機能を有効にしていない段階では、`32768` は 32KB ページで動いていることではなく、32k に対応した DB を持つことを示します。また、8k 形式の DB を持つ DC と 32k 対応形式の DB を持つ DC が混在していても、有効化の前はどちらも 8KB ページ相当で動くため、通常の複製はそのまま行われます。各 DC の値とその意味を[図4-4](#figure-04-database-32k-pages-08)に示します。

<a id="figure-04-database-32k-pages-08" name="figure-04-database-32k-pages-08"></a>

![図4-4 同じ2025の DC でも DB の形式が混ざる](../images/04-database-32k-pages-08.png)

**図4-4**　同じ2025の DC でも DB の形式が混ざる

[図4-4](#figure-04-database-32k-pages-08)から分かるとおり、上書きアップグレード後の混在状態（[画面4-3b](#ch04-screen-verify-04-01-b)）では、どの DC も OS は Windows Server 2025 でありながら、新しく昇格した DC は `msDS-JetDBPageSize` が `32768`、上書きアップグレードした DC だけは `8192` になります。OS バージョンの一覧だけを見た棚卸しではこの差を見落とします。

`Get-ADDomainController -Filter *` が既定で返すのは、照会先ドメインの DC だけです。一方、`nTDSDSA` オブジェクトは構成 NC にあるので、構成 NC を検索すると子ドメインの DC もまとめて一覧に入ります。フォレストのすべての DC を確かめるには、構成 NC の `nTDSDSA` 検索が向いています。DC の移行では、その場で上書きアップグレードせず、新しい OS をクリーンインストールしたサーバーを DC に昇格させて古い DC を降格する方法が推奨されています。上書きアップグレードでは、新しいバージョンの AD が提供する性能・機能の改善を引き継げないためです[[9]](#ch04-ref-9)。上書き後に `8192` が残るのは、その典型例です。

実機で確かめる：[4.2.1 上書きアップグレードの前後で msDS-JetDBPageSize を確認する](#ch04-screen-verify-04-01-a-section)

<a id="ch04-database-states-2539f5e" name="ch04-database-states-2539f5e"></a>

#### 2.2.3 新規昇格、復元、上書きアップグレード

新しい 2025 のフォレストやドメインを作る場合と、既存のドメインに新しい[レプリカ](../GLOSSARY.md#term-replica) DC をネットワーク越しに昇格させる場合は、32k 対応形式の DB が作られます。32k 対応形式のバックアップから復元した DC も同じです。こうして作られた DB は、互換性のため 8k シミュレーションで動きます[[1]](#ch04-ref-1)。フォレストに 8k 形式の DB を持つ DC が残っていても、それらと同じ 8KB ページで動作できるようにするためです。これにより、古い DC や古い機能レベルが残っている環境でも、32k 対応形式の DB を持つ DC を計画的に増やしていけます。

32k 対応形式の DB が作られるのは、新しい 2025 のフォレストへの DC の導入、ネットワーク越しの昇格、32k 対応形式のバックアップからの復元です[[1]](#ch04-ref-1)。メディアからのインストール（[IFM](../GLOSSARY.md#term-ifm)）は、ボリュームシャドウコピーサービス（VSS）スナップショットから元になった DC の DB を複製したメディアを使う昇格方式です（[4.2.2節](#ch04-observe-ifm-create-full-32k)）。IFM で昇格した DC は、元の DC の行ごとの内部識別子である [Distinguished Name Tag](../GLOSSARY.md#term-dnt)（DNT、[第3章 3.1.1節](03-data-store.md#ch03-tables-and-pages-29b958e)）を引き継ぎます[[10]](#ch04-ref-10)。DB 形式の扱いは公開資料に記載がないため、昇格した後に `msDS-JetDBPageSize` で形式を確かめてください。

一方、既存の DC を上書きアップグレード（Feature Update）した場合、DB は元の 8k 形式とページのまま使い続けられます[[1]](#ch04-ref-1)。OS の実行コードは 2025 になっても、DB は新しい形式で作り直されていないからです。このため、OS の更新が成功したこと、スキーマが 91 になったこと、LDAP の検索が普通に成功することは、どれも 32KB ページの任意機能を有効にできる根拠になりません。[画面4-3b](#ch04-screen-verify-04-01-b)のように、DC ごとの `msDS-JetDBPageSize` を見る必要があります。

8k 形式の DB を持つ DC を 32k 対応にするには、その DC を新しく昇格した DC で置き換えます。これは通常の DC の入れ替えと同じ作業です。新しい DC を追加し、複製、DNS、GC、[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）の役割（フォレストやドメインで1台の DC だけが処理する操作）、システムボリューム（[SYSVOL](../GLOSSARY.md#term-sysvol)）、バックアップ、アプリケーションの接続先が新しい DC で正しく動くことを確かめてから、古い DC を降格します。32KB ページへの移行を急いで、ドメインに 1台しかない DC を先に降格すれば、ドメインそのものを失います。FSMO の役割を持つ DC を、役割を別の DC へ移さずに強制的に削除すると、[相対識別子](../GLOSSARY.md#term-rid)（RID）の割り当てなど、その役割に依存する処理が止まります（役割は[第14章](14-operations-masters.md#ch14-overview)で扱います）。

既存の 8k 形式の DB を 32k 対応形式に変換する公開された手順はありません。非公開の ESE の変換パラメーター、ファイルの差し替え、オフライン圧縮などで独自に変換した DB が、任意機能の前提を満たすかどうかは分かりません。適格な DB は、新規作成、昇格、復元の形式と、正式な AD DS の DC の追加と廃止の手順で用意します[[1]](#ch04-ref-1)。

さらに詳しく：[3.1 8KB ページの制約と 32KB ページで変わること](#ch04-page-size-limits)

実機で確かめる：[4.2 DC ごとの DB 形式を確認する](#ch04-observe-database-states)、[4.2.2 IFM 作成時の VSS スナップショット生成を確認する](#ch04-observe-ifm-create-full-32k)

<a id="ch04-enablement-prerequisites" name="ch04-enablement-prerequisites"></a>

### 2.3 有効化の前提条件

32k 対応の DB を持つ DC がそろっても、それだけで任意機能を有効にできるわけではありません。任意機能を有効にするには、①すべての DC の OS と 32k 対応 DB 形式、②すべてのドメインとフォレストの機能レベル（2025 以上）、③2025 スキーマ更新（`objectVersion` 91）と任意機能定義の到達、④フォレスト全体の複製の正常性（および事前バックアップと復元検証。[2.5.1節](#ch04-migration-d7fc8d7)）という前提をすべて満たす必要があります[[1]](#ch04-ref-1)。

<a id="ch04-enablement-prerequisites-82fa9f3" name="ch04-enablement-prerequisites-82fa9f3"></a>

#### 2.3.1 フォレストのすべての DC

任意機能を有効にする前提は、**フォレスト内のすべての DC が Windows Server 2025 以降で、32k 対応形式の DB を持つこと**です[[1]](#ch04-ref-1)。任意機能はフォレスト全体を対象に有効になり（[画面4-5](#ch04-screen-verify-04-02)の `FeatureScope`）、一部の DC だけに適用することはできません。そのため、フォレストルートの DC だけ、GC だけ、FSMO の役割を持つ DC だけ、管理対象として見えている DC だけが条件を満たしていても足りません。`Enable-ADOptionalFeature` は、有効にするときにすべての DC が 32k 対応形式の DB を持つかを確かめます[[8]](#ch04-ref-8)。それでも事前に自分で棚卸しをしておく意味は大きいです。有効化の直前になって条件を満たさない DC が見つかれば、その DC を置き換えるまで作業が止まるからです。任意機能の前提条件を確認すべき範囲を[図4-5](#figure-04-database-32k-pages-09)に示します。

<a id="figure-04-database-32k-pages-09" name="figure-04-database-32k-pages-09"></a>

![図4-5 任意機能の対象はフォレストの全 DC](../images/04-database-32k-pages-09.png)

**図4-5**　任意機能の対象はフォレストの全 DC

[図4-5](#figure-04-database-32k-pages-09)のように、`Database 32k Pages Feature` はフォレスト全体を対象に有効化されるため、すべてのドメインにあるすべての DC が 32k 対応形式の DB を持っている必要があります。たとえ管理対象の一覧から漏れていた DC であっても、8k 形式の DB を持つ DC がフォレスト内に 1台でも残っていれば有効化は拒否されます。

棚卸しの対象は、フォレストのすべてのドメインのすべての DC です。GC かどうか、書き込み可能か読み取り専用ドメインコントローラー（RODC）か、稼働中か一時的に止めてあるかは関係がありません。管理用の一覧から漏れやすい拠点の DC や災害対策用の DC も含めます。[画面4-3a](#ch04-screen-verify-04-01-a)・[画面4-3b](#ch04-screen-verify-04-01-b)のように構成 NC の `nTDSDSA` オブジェクトを検索すると、ディレクトリに登録されているすべての DC が一覧になります。応答しない DC や古いメタデータが見つかったときに、確かめないまま「もう存在しない」と見なして除外すると、実際には動いている 8k 形式の DC を見落とすおそれがあります。

RODC も例外なく対象に含まれます。RODC は書き込みを受け付けない一方、[ディレクトリの複製](../GLOSSARY.md#term-ad-replication)を受け取って自身の DB に保存し、GC にもなり得ます（[第15章](15-global-catalog.md#ch15-overview)）。条件の対象はすべての DC であり、書き込み可能な DC に限られません[[1]](#ch04-ref-1)。古い DC を取り除く必要があるときは、正常な降格か正式なメタデータの削除の手順で行い、DNS のレコード、複製の相手、役割、バックアップの整合も別の変更として計画します。

特に危険なのは、古い DC がまだ動いているのに、メタデータだけを削除して条件を満たしたように見せることです。ディレクトリからはその DC が見えなくなりますが、DC 自身は古いデータを持ったまま動き続けます。32k の条件を満たしているかの判定と、古いレプリカを安全に廃止する作業は、別の手順として扱う必要があります。

<a id="ch04-enablement-prerequisites-d4405ce" name="ch04-enablement-prerequisites-d4405ce"></a>

#### 2.3.2 ドメインとフォレストの機能レベル

機能レベルは、ドメインやフォレストで使える機能を決める設定で、そこに置ける DC の OS のバージョンと結び付いています（詳しくは[第23章](23-functional-levels.md#ch23-overview)）。32k の任意機能を有効にするには、すべてのドメインのドメイン機能レベル（DFL）とフォレスト機能レベル（FFL）が Windows Server 2025 以上である必要があります[[1]](#ch04-ref-1)。DFL は FFL より高くできますが、低くはできないので、FFL を 2025 に上げる前に、すべてのドメインの DFL を 2025 にそろえることになります。機能レベルごとに使える DC の OS は、機能レベルの専用ページにある現行の互換表に従います。次の表はその要点です。[[2]](#ch04-ref-2)

| DC OS | 2016 機能レベル | 2025 機能レベル |
|---|---|---|
| Windows Server 2016 | 対応 | 非対応 |
| Windows Server 2019 | 対応 | 非対応 |
| Windows Server 2022 | 対応 | 非対応 |
| Windows Server 2025 | 対応 | 対応 |

Windows Server 2019 と 2022 には独自の機能レベルがなく、最新の機能レベルは 2016 です。2025 の DC は 2016 の機能レベルでも動くので、2025 の DC を追加すること自体は、機能レベルを上げなくてもできます。しかし 32k の任意機能は 2025 の機能レベルを必要とし、2025 の機能レベルは 2025 の DC だけで構成されたドメインとフォレストでしか選べません。したがって、すべての DC を 2025 にし、それぞれの DB を 32k 対応にし、DFL、FFL の順に上げる、という順序になります。

逆方向の制約もあります。2025 の DC は 2012 R2 の機能レベルでは動かないので、機能レベルが 2012 R2 のドメインには 2025 の DC を追加できません[[2]](#ch04-ref-2)。古い資料や一般的な昇格の説明だけを見て計画すると、最初の 2025 [DC の昇格](../GLOSSARY.md#term-dc-promotion)で止まることになります。機能レベルを上げる前には、残っている DC の OS のほか、SYSVOL が分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）で複製されていること（[第13章 2.7節](13-sysvol-dfsr.md#ch13-frs-migration)）、機能レベルに依存するアプリケーション、監視、バックアップへの影響も確かめておきます。

<a id="ch04-enablement-prerequisites-483379f" name="ch04-enablement-prerequisites-483379f"></a>

#### 2.3.3 スキーマの更新と任意機能のオブジェクト

Windows Server 2025 のスキーマの更新は、Sch89–Sch91 のファイルで適用されます。このうち Sch90 は、DB のページサイズの能力を示す `msDS-JetDBPageSize`、レコードの大きさの診断に関係する属性、Database 32k Pages 任意機能のオブジェクトなどを追加します。Sch91 まで適用すると、スキーマの objectVersion は最終的に 91 になります[[5]](#ch04-ref-5)。スキーマはフォレストで 1つなので、これらの定義は Windows Server 2022 以前の DC にも複製されます。しかし、定義が届いていても値が入るとは限りません。[画面4-3a](#ch04-screen-verify-04-01-a)で Windows Server 2022 の DC の `msDS-JetDBPageSize` が空だったように、値が設定されていない状態は Windows Server 2022 以前の DC を示します[[8]](#ch04-ref-8)。

ただし、スキーマに定義があることは、任意機能が有効になっていることを意味しません。スキーマが示すのは、使える属性やクラスの定義だけです。任意機能を有効にできるかどうかは、任意機能のオブジェクトが要求するフォレストの機能レベルに達しているか、各 DC が 32k 対応形式の DB を持つかで決まります。実際に有効になっているかどうかは、任意機能の `EnabledScopes` に現れます（[4.3.1節](#ch04-screen-verify-04-02-section)の[画面4-5](#ch04-screen-verify-04-02)）。

`msDS-JetDBPageSize` は、`32768` が 32k 対応形式、`8192` が 8k 形式、値なしが Windows Server 2022 以前を示します[[8]](#ch04-ref-8)。ただし、この値が示すのは、DC がいま持っている DB の能力です。`32768` であっても、任意機能が有効で 32KB ページとして動いていることにはなりません（有効状態は `EnabledScopes` で確認します）。また、過去に取ったバックアップのメディアがどの形式かも分かりません。メディアの形式は、取得した時点の DB の形式で決まるからです（[2.4.2節](#ch04-irreversibility-and-recovery-7097514)）。DC の作成、上書きアップグレード、復元の履歴を記録しておけば、メディアの形式をあとから判断しやすくなります。

実機で確かめる：[4.3.1 32k 任意機能の定義と有効状態の確認](#ch04-screen-verify-04-02-section)

<a id="ch04-enablement-prerequisites-755e0e5" name="ch04-enablement-prerequisites-755e0e5"></a>

#### 2.3.4 複製の正常性

フォレストとドメインが正常に稼働し、複製が健全であることも必須の前提です[[1]](#ch04-ref-1)。任意機能の状態はフォレスト全体に影響し、有効化の前後を通じて複製を継続監視します[[8]](#ch04-ref-8)。構成情報が古い DC、長期未同期のドメイン NC、部分レプリカが欠けた GC、廃止済み DC を指す役割の所有者が残った状態では、前提の判定も有効化後の動作確認も正確に行えません。

ESE の DB の形式と AD の複製は、別の層の仕組みです。DC どうしは `.dit` の物理的なページをコピーし合うのではなく、オブジェクトと属性の変更を複製し、受け取った DC がそれを自分の DB に書き込みます（[第10章](10-replication-overview.md#ch10-overview)）。有効化の前は 32k 対応形式の DB も互換性のため 8k シミュレーションで動くので、8k 形式の DB を持つ DC とも問題なく複製し合えます（[画面4-3a](#ch04-screen-verify-04-01-a)・[画面4-3b](#ch04-screen-verify-04-01-b)の `DC2022` も複製に成功しています）。逆に言えば、32KB ページの利点である大きなレコードは、すべての DC がそれを受け止められる状態になって初めて使えます。有効化の前に 8k 形式の DC と複製し合えることは、前提条件の確認を省いてよい理由になりません。

任意機能を有効にする前の混在構成での複製を[図4-6](#figure-04-database-32k-pages-03)に示します。一方の DC は従来の 8k 形式の DB を持ち、もう一方は 32k 対応形式の DB を 8k シミュレーションで使っていますが、この2台でも複製は成立します。

<a id="figure-04-database-32k-pages-03" name="figure-04-database-32k-pages-03"></a>

![図4-6 データベースのページ形式と複製する変更の違い](../images/04-database-32k-pages-03.png)

**図4-6**　データベースのページ形式と複製する変更の違い

[図4-6](#figure-04-database-32k-pages-03)のとおり、DC 間の複製でやり取りされるのはオブジェクトと属性の変更であり、受け取った側の複製処理がそれを自身の DB 形式に合わせて書き込みます。データベースの物理ページそのものが相手へコピーされるわけではないため、有効化前は 8k 形式の DC と 8k シミュレーション中の 32k 対応 DC が混在していても複製できます。ただし、物理ページを転送しないからといって、任意機能を有効にした後に形式の違う DC を混在させてよいわけではありません。任意機能を有効にするには、すべての DC が 32k 対応形式の DB を持つ必要があります（[2.3.1節](#ch04-enablement-prerequisites-82fa9f3)）。

複製は NC ごとに確認します。ドメイン NC、構成 NC、スキーマ NC、DNS などのアプリケーション NC、GC が持つ他ドメインの部分レプリカは、それぞれ別々に複製され、成否も別々に記録されます（第10章の[画面10-6](10-replication-overview.md#ch10-screen-verify-09-03)）。1つの NC の複製が成功していても、すべての DC が同じ任意機能の状態を知っているとは限りません。長く到達できない DC や、削除済みオブジェクトの保持期間を超えて切り離されていたレプリカは、[残留オブジェクト](../GLOSSARY.md#term-lingering-object)の問題を含むので、32KB ページの作業より前に解消しておきます。

<a id="ch04-enablement-prerequisites-6459af3" name="ch04-enablement-prerequisites-6459af3"></a>

#### 2.3.5 Active Directory Lightweight Directory Services（AD LDS）の場合

Active Directory Lightweight Directory Services（AD LDS）（[第21章](21-ad-lds.md#ch21-overview)）も同じ ESE の技術を使います。Windows Server 2025 で新しくインストールした LDS のインスタンスは 32k 対応形式の DB を持ち、以前の AD DS や AD LDS のインスタンスとの互換性のため、8k シミュレーションで動きます[[1]](#ch04-ref-1)。[画面4-5](#ch04-screen-verify-04-02)や[画面4-7](#ch04-screen-verify-04-06)の `FeatureScope` が `{ForestOrConfigurationSet}` であるように、任意機能の対象は、AD DS ではフォレスト、AD LDS では構成セット（同じ構成とスキーマを共有して複製し合うインスタンスの集まり）です。そのため、本章の前提条件は AD DS のフォレスト、ドメイン、DC を対象としており、AD LDS のインスタンスにそのまま当てはめることはできません。LDS のインスタンス、構成セット、バックアップについて必要な条件は、その時点のサポート情報で別に確かめる必要があります。

実機で確かめる：[4.3 機能レベルと任意機能の状態を確認する](#ch04-observe-enablement-prerequisites)、[4.3.2 AD LDS インスタンスの32KB 対応 DB 形式と任意機能を確認する](#ch04-observe-adlds-32k)

さらに詳しく：[3.2 設定値・既定値・上限の一覧](#ch04-settings-limits)、[第23章「Active Directory 機能レベルの仕組み」](23-functional-levels.md#ch23-overview)

<a id="ch04-irreversibility-and-recovery" name="ch04-irreversibility-and-recovery"></a>

### 2.4 有効化の不可逆性とバックアップ、回復

> **警告**：32KB ページの任意機能は、一度有効にすると、以前の 8k シミュレーションへは戻せません。有効化より前に作った 8k ページのバックアップのメディアは、フォレスト全体を以前の時点へ戻すフォレスト回復を除いて使えなくなります。有効化はフォレスト全体に及び、一部の DC だけに適用することはできません[[1]](#ch04-ref-1)。

前提がそろえば任意機能を有効にできますが、その操作は取り消せません。有効化後はフォレスト全体が 32k 形式へ移行するため、通常の復元に使えるバックアップメディアの形式と条件が、有効化前と変わります。

<a id="ch04-irreversibility-and-recovery-bf49a87" name="ch04-irreversibility-and-recovery-bf49a87"></a>

#### 2.4.1 有効化は取り消せない

任意機能を有効にすると、以前の 8k シミュレーションへは通常の設定変更では戻せません。OS のアンインストール、機能レベルの単純な変更、ある DC で任意機能の表示を書き換えること、古い `.dit` ファイルへの差し替えは、どれも元に戻す手段にはなりません。[[1]](#ch04-ref-1)

有効化より前に作った 8k 形式のメディアは、フォレスト全体を戻すフォレスト回復を行う場合を除いて使えなくなります[[1]](#ch04-ref-1)。この例外は、「障害を起こした DC を 1台だけ古い 8k 形式のメディアで戻してもよい」という意味ではありません。フォレスト全体を、信頼できる以前の時点へ戻す災害復旧の場合に限られます。

このため、本番で有効にして様子を見て、問題があれば戻す、という計画は立てられません。性能やアプリケーションへの影響は、有効にする前に、本番を再現した隔離環境で確かめておく必要があります。

<a id="ch04-irreversibility-and-recovery-7097514" name="ch04-irreversibility-and-recovery-7097514"></a>

#### 2.4.2 バックアップのメディアが保持するページ形式

AD の DB をバックアップすると、そのメディアには DB のページ形式がそのまま保存されます。Windows Server 2025 より前は 8k しかなかったので、それ以前のメディアはすべて 8k 形式です。2025 の DC から取ったメディアは、その DC の DB が作られた経路によって、8k 形式の場合と 32k 対応形式の場合があります。[[1]](#ch04-ref-1)

本章では、新規作成された DB が持つ形式（有効化前は 8k シミュレーションで動作）を「32k 対応形式」、有効化後の通常の復元に必要とされるメディアの形式を「32k 形式」と呼びます。バックアップ元の DC の状態ごとの、メディアの形式の見積もり方は次の表のとおりです。

| バックアップ元の状態 | メディアの考え方 |
|---|---|
| 旧 DC から上書きアップグレードした 2025 DC | 従来 8k 形式である可能性 |
| 新規2025 DC、8k シミュレーション | 32k 対応形式のメディアである可能性 |
| 32k 任意機能有効化後の適格 DC | 32k 形式を前提に回復条件を確認 |
| DB 作成・復元履歴が不明 | OS・日付だけでは分類しない |

DB のページ形式は、ESE のファイルのヘッダーにも記録されています。退避したコピーやボリュームのシャドウコピーに含まれる `ntds.dit` を `esentutl /mh` で読むと、ESE エンジンのバージョンを表す `Engine ulVersion` とは別に、ページサイズの `cbDbPage`（`8192` または `32768`）と DB 形式のバージョンを表す `Format ulVersion` を確認できます（手順と出力の比較は[4.4.1節](#ch04-screen-verify-04-03-a-section)の[画面4-8a](#ch04-screen-verify-04-03-a)〜[画面4-8c](#ch04-screen-verify-04-03-c)）。上書きアップグレードでは OS と ESE エンジンが新しくなっても DB の `cbDbPage` と `Format ulVersion` は変わらないため、その DC から取るバックアップのメディアも 8k 形式になります。ESE エンジンと DB 形式の違いを[図4-7](#figure-04-database-32k-pages-10)で比較します。

<a id="figure-04-database-32k-pages-10" name="figure-04-database-32k-pages-10"></a>

![図4-7 エンジンは同じでも DB の形式は違う](../images/04-database-32k-pages-10.png)

**図4-7**　エンジンは同じでも DB の形式は違う

[図4-7](#figure-04-database-32k-pages-10)が示すように、上書きアップグレードした DC と新しく昇格した DC を比べると、ESE エンジンのバージョン（`Engine ulVersion`）はどちらも同じですが、DB ファイルのページサイズ（`cbDbPage`）と形式バージョン（`Format ulVersion`）は一致しません。ページサイズと DB 形式は作成時に決まり、OS の更新で新しくなるのはエンジンだけだからです。なお、どちらも稼働中のスナップショットであるため `State` は `Dirty Shutdown` と表示されますが、これは破損ではなく、`Log Required` の世代のログを再生する soft recovery で整合状態にできることを示します[[4]](#ch04-ref-4)。

このように、メディアの形式は取得した日付や OS のバージョンでは決まりません。2025 の DC から取ったバックアップでも、上書きアップグレードした DC から取れば 8k 形式です。また、新しく昇格した DC から取ったバックアップは、その DB が 8k シミュレーションで動いていても 32k 対応形式であり、従来の 8k 形式のメディアとは扱いが違います（[2.4.4節](#ch04-irreversibility-and-recovery-2807142)）。後で正しいメディアを選べるように、バックアップの記録には、次の項目を残しておきます。

- 取得元の DC、取得時刻、OS
- DB の形式（8k シミュレーションか有効化後か）、含まれる NC
- GC や FSMO の役割の有無
- バックアップ製品のバージョン、復元試験の結果

実機で確かめる：[4.4.1 シャドウコピー内の ntds.dit ヘッダーで cbDbPage と Format ulVersion を比較する](#ch04-screen-verify-04-03-a-section)

<a id="ch04-irreversibility-and-recovery-43bc443" name="ch04-irreversibility-and-recovery-43bc443"></a>

#### 2.4.3 トランザクションログとチェックポイント

32k 形式になっても、ESE がデータを守る仕組みは変わりません。変更をまずトランザクションログへ書き、DB ファイルへは後から反映する順序と、異常停止の後にログを再生して整合状態に戻す soft recovery は、8KB の DB と同じです（[第3章 2.7節](03-data-store.md#ch03-log-and-checkpoint)）。通常の更新と異常停止後の起動の流れを[図4-8](#figure-04-database-32k-pages-11)に示します。

<a id="figure-04-database-32k-pages-11" name="figure-04-database-32k-pages-11"></a>

![図4-8 ESE の更新はログが先、DB ファイルは後](../images/04-database-32k-pages-11.png)

**図4-8**　ESE の更新はログが先、DB ファイルは後

[図4-8](#figure-04-database-32k-pages-11)のとおり、ログ（`.log`）とチェックポイント（DB への反映済みの境界）を使って整合性を保つ仕組みは 32k 形式でも同じであり、ログファイルを手で編集・移動・削除すれば破損につながります[[4]](#ch04-ref-4)。[4.4.1節](#ch04-screen-verify-04-03-a-section)の[画面4-8b](#ch04-screen-verify-04-03-b)・[画面4-8c](#ch04-screen-verify-04-03-c)で確認する `Dirty Shutdown` は、ログの再生で整合状態に戻る状態です。ページの物理的な破損は、ログの再生では直りません。古い 8k 形式のバックアップにログを再生しても、有効化後の DC として通常どおりに戻すことはできません（[2.4.4節](#ch04-irreversibility-and-recovery-2807142)）。

<a id="ch04-irreversibility-and-recovery-2807142" name="ch04-irreversibility-and-recovery-2807142"></a>

#### 2.4.4 有効化の前後で復元に使えるメディア

任意機能を有効にする前なら、Windows Server 2025 の DC の復元に、8k 形式と 32k 対応形式のどちらのメディアも使えます。有効にした後は、通常の 2025 DC の復元には 32k 形式のメディアが必要になります[[1]](#ch04-ref-1)。つまり、有効化の時点で、それまでに取った 8k 形式のメディアはすべて、通常の復元には使えなくなります。有効化の前後で復元に使えるメディアの違いを[図4-9](#figure-04-database-32k-pages-12)で比較します。

<a id="figure-04-database-32k-pages-12" name="figure-04-database-32k-pages-12"></a>

![図4-9 有効化の前後で復元に使えるメディア](../images/04-database-32k-pages-12.png)

**図4-9**　有効化の前後で復元に使えるメディア

[図4-9](#figure-04-database-32k-pages-12)のとおり、任意機能を有効にする前は 32k 対応形式と 8k 形式のどちらのバックアップメディアも Windows Server 2025 DC の復元に使えますが、有効化した後の通常の復元には 32k 形式のメディアしか使えません。有効化後に 8k 形式のメディアを使えるのは、フォレスト回復でフォレスト全体を有効化前へ戻す例外的な場合だけです。また、有効化前に取得した 32k 対応形式のメディアであっても、有効化後の状態をそのまま回復できるとは限らない点に注意が必要です。

逆に、形式が 32k でありさえすれば、どのバックアップでも安全に戻せるわけでもありません。形式は、復元に使えるための条件の 1つにすぎません。たとえば、削除済みオブジェクトの保持期間より古いバックアップを戻すと、ほかの DC ではすでに消えたオブジェクトがよみがえる原因になります。バックアップの内容が信頼できるか、取得の時点、復元の方式、OS との互換性、含まれるパーティション、資格情報、SYSVOL、フォレスト全体との整合も、形式とは別に満たす必要があります（[システム状態バックアップ](../GLOSSARY.md#term-system-state)による回復は[第27章 2.5節](27-recovery-recycle-bin.md#ch27-system-state-backup)）。

有効化の直前と直後にそれぞれバックアップを取り、何世代を残すかを決め、隔離した環境で実際に復元を試しておくと、障害のときに通常の復元に使えるメディアを担当者が迷わず選べます。

<a id="ch04-irreversibility-and-recovery-cbf6260" name="ch04-irreversibility-and-recovery-cbf6260"></a>

#### 2.4.5 フォレスト回復の例外

[2.4.1節](#ch04-irreversibility-and-recovery-bf49a87)で見た例外のフォレスト回復は、1台の DC の復元とは規模がまったく違う作業です。フォレストの回復では、各ドメインで最初の書き込み可能な DC をバックアップから戻し、DNS、SYSVOL、FSMO の役割、RID、資格情報、GC を整えてから、残りの DC をそろえます。フォレストのすべての DC が対象になるので、通常の DC の置き換えや 1台の復元とは、止まる範囲が違います。古い 8k 形式のメディアは、通常の復元用として誤って選ばれないよう分けて保管し、回復用に残すか削除するかは組織の要件に従って決めます。[[6]](#ch04-ref-6)

実機で確かめる：[4.4 退避した DB のヘッダーを確認する](#ch04-observe-irreversibility-and-recovery)

さらに詳しく：[第3章「Active Directory データストアの仕組み」](03-data-store.md#ch03-backup-and-restore)、[第27章「AD Recycle Bin とフォレスト回復の仕組み」](27-recovery-recycle-bin.md#ch27-overview)

<a id="ch04-migration" name="ch04-migration"></a>

### 2.5 有効化までの判断と移行の進め方

[2.3節](#ch04-enablement-prerequisites)の前提と[2.4節](#ch04-irreversibility-and-recovery)の回復の条件は、変更計画の中で1つずつ根拠をそろえて確認します。

<a id="ch04-migration-d7fc8d7" name="ch04-migration-d7fc8d7"></a>

#### 2.5.1 有効化の前に判定すること

有効にしてよいかを判断するために証拠をそろえる6つの確認項目を[図4-10](#figure-04-database-32k-pages-02)に示します。

<a id="figure-04-database-32k-pages-02" name="figure-04-database-32k-pages-02"></a>

![図4-10 有効化前に証拠をそろえる6つの確認項目](../images/04-database-32k-pages-02.png)

**図4-10**　有効化前に証拠をそろえる6つの確認項目

[図4-10](#figure-04-database-32k-pages-02)が示すように、有効化は一度実行すると取り消せないため、1 から 5 までの前提項目を順に確認し、どれか 1つでも不明または不適合があれば 6 の有効化承認へは進みません。ここで示す順序はコマンドの実行順ではなく、判断の根拠を積み上げる順序です。

1. 全フォレスト・全ドメインの DC 一覧を確定し、各 DC が 2025 以降で 32k 対応形式の DB を持つことを確認します。
2. 全ドメインの DFL と FFL が 2025 以降であることを確認します。
3. フォレストが正常に動作し、複製エラーがないことを確認します。
4. GC と FSMO 所有者を特定し、必要なバックアップを作成・検証します。
5. バックアップ製品が 32k 形式を扱え、隔離した検証環境で復元できることを試し、メモリー・性能・アプリケーション・監視・回復計画を審査します。
6. 不可逆性と古い 8k 形式のメディアの扱いを責任者が理解したうえで、変更計画を承認します。

棚卸しの表で OS と機能レベルの列がすべて条件を満たしていても、DB の形式の列に不明な DC が1台でもあれば、そこで有効化の判断を止めてください。その DC が 8k 形式の DB を持っていれば、前提を満たさないからです。バックアップも同じで、バックアップのジョブが成功しているだけでは足りません。テスト環境で 32k 対応形式の DB をバックアップし、実際に復元して、バックアップ製品がこの形式を扱えることを確かめておく必要があります。復元の試験をしていなければ、この要件を満たしたとは言えません[[1]](#ch04-ref-1)。有効化の操作には、Enterprise Admins のメンバーかそれと同等の権限が必要です[[8]](#ch04-ref-8)。フォレスト単位の任意機能なので、[ドメイン名前付けマスター](../GLOSSARY.md#term-domain-naming-master)（Domain Naming Master）の役割を保持する DC に対して実行してください。別の DC を指定すると `ERROR_DS_NOT_SUPPORTED` で拒否されます[[13]](#ch04-ref-13)。

<a id="ch04-migration-51fa14e" name="ch04-migration-51fa14e"></a>

#### 2.5.2 メモリー、I/O、インデックスへの影響

ページが大きくなると、1つのページに入るデータが増え、1つのレコードに収まる量の上限も上がります[[11]](#ch04-ref-11)。その一方で、メモリーの使用量が増えるため、性能への影響を確認します[[1]](#ch04-ref-1)。ただし、ページが 4倍になるからといって、DB ファイル、インデックス、メモリー、CPU の使用量がそろって 4倍になるわけではありません。どれだけ変わるかは、次に挙げる要因によって決まります。

性能を左右するのは、ランダム読み取りと順次読み取りの割合、キャッシュに収まる割合、レコードの大きさ、インデックスの選択性、GC の部分レプリカ、LDAP 検索、複製の適用、バックアップ、ストレージの遅延などです。オブジェクト数が同じフォレストでも、属性の使い方が違えば効果は違います。

変更の前に取っておく基準値には、ログオンと LDAP の応答時間、CPU、メモリー、ディスクの待ち、キャッシュの状況、複製のキューと遅延、バックアップにかかる時間、起動と回復の時間を含めます。基準値の採取には Performance Monitor の `Active Directory Diagnostics` データコレクターセット（既定の収集時間は 300秒）を利用できます[[12]](#ch04-ref-12)。平均だけでなく、障害で 1台に負荷が集中したとき、インデックスを作り直すとき、大量のグループ変更があるときなどのピークも測っておくと、変更の後に何が変わったかを比べられます。

変更は 1つずつ加えるほうが、性能の変化を説明しやすいです。たとえば、DC を GC にする作業と 32k の有効化を同時に行うと、他ドメインの部分レプリカを持つことによる負荷の増加と、ページ形式の変更による影響を切り分けられません。OS の更新、DC の追加、GC の配置、機能レベルの変更、任意機能の有効化を別々の段階として記録し、それぞれの後に基準値を取り直しておくと、何によって負荷が増えたかを説明できます。

実機で確かめる：[4.5.1 Active Directory Diagnostics のレポート（Resource Overview と Active Directory の小見出し）](#ch04-screen-verify-04-04-a-section)、[4.5.2 Active Directory Diagnostics データコレクターセットと lsass メモリーカウンターを確認する](#ch04-observe-ad-diagnostics-dcs)

<a id="ch04-migration-84071ac" name="ch04-migration-84071ac"></a>

#### 2.5.3 アプリケーションの互換性

通常の LDAP アプリケーションはディレクトリの公開インターフェイス経由でデータを読み書きするため、NTDS の DB ページ形式に左右されずに動作します。ただし、検証が不要になるわけではありません。バックアップ製品、セキュリティ製品、診断ツール、データ抽出ツール、監視製品のように DB ファイルやその形式へ直接触れる製品は、32k 形式への対応状況を製品ごとに確かめる必要があります。DB の形式に左右されるソフトと左右されないソフトの違いを[図4-11](#figure-04-database-32k-pages-13)に示します。

<a id="figure-04-database-32k-pages-13" name="figure-04-database-32k-pages-13"></a>

![図4-11 DB の形式の影響を受けるソフトと受けないソフト](../images/04-database-32k-pages-13.png)

**図4-11**　DB の形式の影響を受けるソフトと受けないソフト

[図4-11](#figure-04-database-32k-pages-13)のように、通常の業務アプリケーションは LDAP を通じてディレクトリサービスへ要求を送り、ディレクトリサービスが `ntds.dit` を読み書きするため、アプリケーション自身は DB のページ形式を意識せず影響を受けません。一方、バックアップ製品や診断・監視製品のように `ntds.dit` ファイルやその内部形式へ直接触れるソフトウェアは、32k 形式に対応しているかを製品ごとに検証する必要があります。

32k によって 1つの属性に保存できる値が増えても、アプリケーションがそれを扱えるとは限りません。値が多い属性を読むには分割取得が必要になり、通信量、メモリー、時間制限、複製の負荷も増えます。特に、すべての値を読んでから属性全体を置き換える（replace）書き方は、値の数が増えるほど 1回の更新で書き込むデータが増え、別の DC で同時に行われた変更とも衝突しやすくなります。リンク値は[リンク値複製](../GLOSSARY.md#term-linked-value-replication)（LVR）によって値ごとに追加・削除を複製できますが、非リンクの多値属性は属性全体が 1つの単位として更新・複製されます（[第11章 2.6節](11-replication-model.md#ch11-lvr)）。この違いも設計の前提にする必要があります。

GC に複製する属性（PAS）に大きな属性を加えると、フォレストのすべての GC がその値を保存し、バックアップし、拠点の回線で複製することになります。32k で大きな値を保存できるようになっても、機密のデータや巨大な値をフォレスト全体に配ってよいとは限りません。属性をスキーマや PAS に加えるときは、アクセス制御と、どの範囲に保存されるかを合わせて審査します。

<a id="ch04-migration-2289771" name="ch04-migration-2289771"></a>

#### 2.5.4 段階的な移行計画の例

有効化までの変更は、準備、対応 DB の配置、機能レベル、任意機能、安定化の 5つの段階に分けると、問題が起きたときにどの段階の変更が原因かを絞り込めます（[図4-12](#figure-04-database-32k-pages-14)）。このうち任意機能の有効化は取り消せない変更なので、直前の段階までにすべての前提を確かめます。

<a id="figure-04-database-32k-pages-14" name="figure-04-database-32k-pages-14"></a>

![図4-12 移行の5つの段階](../images/04-database-32k-pages-14.png)

**図4-12**　移行の5つの段階

[図4-12](#figure-04-database-32k-pages-14)の各段階は、[第74章 1.1節](74-windows-server-2025-migration.md#ch74-server2025-migration)の6段階の移行手順と次の表のように対応します。

| 本章の段階 | 第74章の段階 |
|---|---|
| 1 準備 | 段階1・2 |
| 2 対応 DB の配置 | 段階3（新しい DC を昇格する）と段階4（古い DC を降格する） |
| 3 機能レベル | 段階5（機能レベルを 2025 に上げる） |
| 4 任意機能 | 段階6（32KB ページを有効にする） |
| 5 安定化（有効化後の動作・複製・復元の確認） | 段階6の後に続けて行う運用確認 |

第74章で機能レベル 2016 のまま使える 2025 の機能を確認する作業は、段階3に含まれます。

<a id="ch04-observe-esentutl-wbadmin-binaries" name="ch04-observe-esentutl-wbadmin-binaries"></a>

#### 2.5.5 検証用・バックアップ用バイナリの配置の表示

DB ヘッダーの確認に使う `esentutl.exe` は OS 標準で配置されていますが、システム状態バックアップに使う `wbadmin.exe` は `Windows-Server-Backup` 機能を導入したサーバーにのみ配置されます。

```powershell
Get-Item 'C:\Windows\System32\esentutl.exe', 'C:\Windows\System32\wbadmin.exe' -ErrorAction SilentlyContinue |
    Select-Object Name, Length, LastWriteTime | Format-Table -AutoSize
```

<a id="ch04-screen-verify-04-10" name="ch04-screen-verify-04-10"></a>

![画面4-2 System32 配下の esentutl.exe・wbadmin.exe ファイル情報](../images/captures/VERIFY-04-10.png)

**画面4-2**　System32 配下の esentutl.exe・wbadmin.exe ファイル情報

[画面4-2](#ch04-screen-verify-04-10)では、OS 標準の `esentutl.exe` だけが表示され、`wbadmin.exe` は表示されていません。有効化前の事前確認（[2.5.1節](#ch04-migration-d7fc8d7)）では、Windows Server Backup またはサードパーティーのバックアップ製品が各 DC に導入され、32k 対応形式のシステム状態バックアップと復元試験を行える状態にあるかをあらかじめ確かめます。

実機で確かめる：上の `Get-Item` の結果（[画面4-2](#ch04-screen-verify-04-10)）

さらに詳しく：[3.1 8KB ページの制約と 32KB ページで変わること](#ch04-page-size-limits)、[第69章「Active Directory パフォーマンスと内部リソース消費の仕組み」](69-performance-resource-consumption.md#ch69-overview)

<a id="ch04-observations" name="ch04-observations"></a>

### 2.6 状態の確認に使う値とコマンド

画面やログに表示された値は、DC ごとの DB 形式・任意機能の有効化状態・DB ファイルのヘッダー・LDAP 側の制限のどれを示すかによって確認先が変わります。本章で取り上げる主な値と、その確認方法を次の表にまとめます。

| 値・状態 | 意味 | 確認方法・表示 | 説明と実例 |
| --- | --- | --- | --- |
| `msDS-JetDBPageSize` | DC が保有する DB の形式（`8192` または `32768`、2022 以前は空） | 構成 NC の NTDS Settings オブジェクト（`Get-ADObject`） | [2.2.2](#ch04-database-states-888d181)、[4.2.1](#ch04-screen-verify-04-01-a-section) |
| `EnabledScopes` と `RequiredForestMode` | `Database 32k Pages Feature` の有効化範囲と必要な機能レベル | `Get-ADOptionalFeature`、`Get-ADForest` | [2.3](#ch04-enablement-prerequisites)、[4.3](#ch04-observe-enablement-prerequisites) |
| `cbDbPage` と `Format ulVersion` | データベースファイル自体のページサイズと形式バージョン | シャドウコピー等の退避コピーに対する `esentutl /mh` | [2.4](#ch04-irreversibility-and-recovery)、[4.4](#ch04-observe-irreversibility-and-recovery) |
| `lDAPAdminLimits` | LDAP 検索の `MaxPageSize`・`MaxValRange` などプロトコル側の制限 | `CN=Default Query Policy`（`Get-ADObject`） | [2.1.1](#ch04-page-size-and-feature-8c0cc2a)、[2.1.3](#ch04-observe-default-query-policy-limits) |
| `lsass` のメモリー消費と AD 診断 | 有効化前後のメモリー・I/O の推移 | `Active Directory Diagnostics`、`logman query`、`\Process(lsass)\Private Bytes` | [2.5.2](#ch04-migration-51fa14e)、[4.5](#ch04-observe-migration) |

<a id="ch04-details" name="ch04-details"></a>

## 3. 詳細：8KB ページの制約と 32KB で変わる上限

<a id="ch04-page-size-limits" name="ch04-page-size-limits"></a>

### 3.1 8KB ページの制約と 32KB ページで変わること

前提：[2.1 ESE のページと 32KB ページの任意機能](#ch04-page-size-and-feature)

ページの大きさは、1つのレコードに収められるデータ量の上限を決めます。32KB ページを有効にすると、8KB ページで制約となっていたレコード単位の上限は広がる一方、リンク値や LDAP 側の管理制限など、ページサイズとは独立した上限は変わりません。

<a id="ch04-page-size-limits-3756e8b" name="ch04-page-size-limits-3756e8b"></a>

#### 3.1.1 ページサイズとオブジェクトの大きさ

32k ページにすると 1つの AD オブジェクトに保存できるデータが単純に 32KB まで増える、という理解も正確ではありません。ESE では、ページサイズが 1つのレコードの大きさの上限を決めます[[11]](#ch04-ref-11)。しかし大きな値は長い値（long value）として主レコードとは別の B+ ツリーに置かれ、主レコードには参照だけが残ります[[3]](#ch04-ref-3)。リンク値も別に管理されます。さらに、1回の変更で書き込める属性値のデータは、トランザクションの大きさの制約から合計 5MB までです[[10]](#ch04-ref-10)。オブジェクトの大きさの上限は、こうした ESE の主レコード、長い値、リンク値、列や値のメタデータ、AD のスキーマとプロトコルの制限が重なって決まるので、ページサイズだけからは計算できません。[[3]](#ch04-ref-3)[[4]](#ch04-ref-4) 値の保存先とページサイズが関わる範囲を[図4-13](#figure-04-database-32k-pages-06)に示します。

<a id="figure-04-database-32k-pages-06" name="figure-04-database-32k-pages-06"></a>

![図4-13 オブジェクトの値が置かれる3つの場所](../images/04-database-32k-pages-06.png)

**図4-13**　オブジェクトの値が置かれる3つの場所

[図4-13](#figure-04-database-32k-pages-06)のとおり、1つの AD オブジェクトが持つ値は、主レコード、長い値（long value）用の B+ ツリー、リンク値の三か所に分かれて管理されます。データベースのページサイズが直接上限を決めるのは、1ページに収まる必要がある主レコード（非リンクの属性値）の部分です。大きな値は別の B+ ツリーに退避されて主レコード側には Long Value ID（LID）による参照だけが残りますし、リンク値も別に管理されるため 1ページ収容の制約を受けません。さらに、オブジェクト全体で書き込める量には、ページサイズとは別に 1 トランザクションあたりの書き込み上限やスキーマ・プロトコル上の制限も重なります。

<a id="ch04-page-size-limits-1b02cf4" name="ch04-page-size-limits-1b02cf4"></a>

#### 3.1.2 DB を大きくする要因と長い値

AD の DB が大きくなる原因は、オブジェクトの数だけではありません。1つのオブジェクトが持つ属性と値の数（非リンクの多値属性、サービスアカウントや証明書の情報など）、GC が保持する他ドメインの部分レプリカ、インデックス、セキュリティ記述子、複製のメタデータも DB の量を増やします。そして、制約に当たる場所は値の形によって違います。1つの大きな値は長い値の領域の問題になり、小さな値を多数持つ属性は、それが 1つのレコードに収まるかどうかの問題になります。

[3.1.1節](#ch04-page-size-limits-3756e8b)で見たとおり、ESE の Long Text・Long Binary などの長い値は、主レコードとは別の B+ ツリーに置かれます。主レコードからは LID で参照されます。値そのものは外に出せても、主レコードには LID などの参照と値を管理する情報が残るので、多値属性の値をいくらでも増やせるわけではありません。32k 形式では、ページが大きくなることに加えて 64ビットの LID を使うので、扱える規模が広がります。[[1]](#ch04-ref-1)[[3]](#ch04-ref-3)

<a id="ch04-page-size-limits-ad30490" name="ch04-page-size-limits-ad30490"></a>

#### 3.1.3 非リンクの多値属性に入れられる値の数

8KB ページでは、非リンクの多値属性に入れられる値は、その属性だけを持つオブジェクトでも約1,200値が上限でした。32KB ページでは、約3,200値まで入れられます[[1]](#ch04-ref-1)。これは非リンクの属性値が1つの DB ページに収まる必要があるための目安であり、実際に格納できる値数は値の大きさや同じオブジェクト上の他属性の数によって前後します[[1]](#ch04-ref-1)。上限に近づくと、LDAP のステータスコード `LDAP_ADMIN_LIMIT_EXCEEDED`（`0x0b`）が返ります[[10]](#ch04-ref-10)。ActiveDirectory PowerShell では、8k 形式の DB や有効化後の上限到達時に `The administrative limit for this request was exceeded`、有効化前の 32k 対応形式の DB では `The Active Directory JET database page size limit for this request was exceeded` という文言が返ることがあります（[4.6.1節](#ch04-observe-multivalue-limit)・[4.6.2節](#ch04-observe-32k-enablement)）。

一方、グループの `member` のようなリンク値はこの制約を受けず、リンク値複製（LVR。[第11章 2.6節](11-replication-model.md#ch11-lvr)）が使えるフォレストでは、5億メンバーまで試験されています[[10]](#ch04-ref-10)。したがって、約 3,200 という数字を、グループのメンバー数の上限や、LDAP で 1回に返る件数と読むのは誤りです。32KB ページで広がるものと変わらないものの違いを[図4-14](#figure-04-database-32k-pages-07)で比較します。

<a id="figure-04-database-32k-pages-07" name="figure-04-database-32k-pages-07"></a>

![図4-14 32KB ページで広がるものと変わらないもの](../images/04-database-32k-pages-07.png)

**図4-14**　32KB ページで広がるものと変わらないもの

[図4-14](#figure-04-database-32k-pages-07)から読み取れるように、32KB ページ化によって上限が大きく広がるのは、主レコードの 1ページに収める必要がある非リンクの多値属性（約 1,200値から約 3,200値へ拡大）です。一方、グループの `member` のようなリンク値はもともとこの制約を受けておらず、1回の変更で書き込める総量や LDAP の検索結果の返却件数もページサイズとは別の制限で決まります。

実機で確かめる：[4.6.1 任意機能の有効化前における非リンク多値属性の上限を比較する](#ch04-observe-multivalue-limit)、[4.6.2 検証フォレストで Database 32k Pages Feature を有効化した前後の上限変化を確認する](#ch04-observe-32k-enablement)

<a id="ch04-page-size-limits-b6acfa4" name="ch04-page-size-limits-b6acfa4"></a>

#### 3.1.4 32KB ページが役に立つワークロード

このように、32k が広げるのは主に 1つのレコードに収まる量の上限です。そのため、「いまの DB は小さいから関係ない」とも「DB が大きいから有効にすれば速くなる」とも言えません。DB 全体が小さくても、特定のオブジェクトの非リンク多値属性が上限に近ければ 32k は役に立ちます。DB が大きくても、そうした属性がなければ得るものは少ないです。判断に必要なのは、対象のワークロードがどの制約に当たっているか、今後どの属性をどれだけ使う見込みか、そして[2.3節](#ch04-enablement-prerequisites)と[2.4節](#ch04-irreversibility-and-recovery)で確認した前提と回復の条件を満たせるかです。

<a id="ch04-settings-limits" name="ch04-settings-limits"></a>

### 3.2 設定値・既定値・上限の一覧

前提：[2.2 DB の 3つの状態と DC ごとの形式の確認方法](#ch04-database-states)、[2.3 有効化の前提条件](#ch04-enablement-prerequisites)、[2.4 有効化の不可逆性とバックアップ、回復](#ch04-irreversibility-and-recovery)、[3.1 8KB ページの制約と 32KB ページで変わること](#ch04-page-size-limits)

本章で扱った DB のページ形式、任意機能の前提、属性値やトランザクションの上限、診断の既定値を次の表にまとめます。

| 項目 | 値 | 条件・適用範囲 | 説明 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| 従来の DB 形式（`msDS-JetDBPageSize`／`cbDbPage`） | `8192` バイト（8KB） | 以前の OS から上書きアップグレードした DC（DB の形式は変わらない）[[1]](#ch04-ref-1)[[8]](#ch04-ref-8) | [2.2.2 msDS-JetDBPageSize による DC ごとの形式の確認](#ch04-database-states-888d181)、[2.4.2 バックアップのメディアが保持するページ形式](#ch04-irreversibility-and-recovery-7097514) | [4.2.1 上書きアップグレードの前後で msDS-JetDBPageSize を確認する](#ch04-screen-verify-04-01-a-section)、[4.4.1 シャドウコピー内の ntds.dit ヘッダーで cbDbPage と Format ulVersion を比較する](#ch04-screen-verify-04-03-a-section) |
| 32KB 対応の DB 形式（`msDS-JetDBPageSize`／`cbDbPage`） | `32768` バイト（32KB） | Windows Server 2025 で新規作成・昇格した DC、または 32k 対応形式のバックアップから復元した DC（有効化前は 8k シミュレーション動作）[[1]](#ch04-ref-1)[[8]](#ch04-ref-8) | [2.2.2 msDS-JetDBPageSize による DC ごとの形式の確認](#ch04-database-states-888d181)、[2.2.3 新規昇格、復元、上書きアップグレード](#ch04-database-states-2539f5e) | [4.2.1 上書きアップグレードの前後で msDS-JetDBPageSize を確認する](#ch04-screen-verify-04-01-a-section)、[4.4.1 シャドウコピー内の ntds.dit ヘッダーで cbDbPage と Format ulVersion を比較する](#ch04-screen-verify-04-03-a-section) |
| 旧世代 DC の `msDS-JetDBPageSize` | 値なし（未設定） | Windows Server 2022 以前の DC[[8]](#ch04-ref-8) | [2.2.2 msDS-JetDBPageSize による DC ごとの形式の確認](#ch04-database-states-888d181)、[2.3.3 スキーマの更新と任意機能のオブジェクト](#ch04-enablement-prerequisites-483379f) | [4.2.1 上書きアップグレードの前後で msDS-JetDBPageSize を確認する](#ch04-screen-verify-04-01-a-section) |
| 非リンク多値属性の値数上限（目安） | 8KB で約 `1,200` 値、32KB 有効化後で約 `3,200` 値 | 値の大きさや他属性の数で前後。超過時は `LDAP_ADMIN_LIMIT_EXCEEDED`（`0x0b`）[[1]](#ch04-ref-1)[[10]](#ch04-ref-10) | [3.1.3 非リンクの多値属性に入れられる値の数](#ch04-page-size-limits-ad30490) | [4.6.1 任意機能の有効化前における非リンク多値属性の上限を比較する](#ch04-observe-multivalue-limit)、[4.6.2 検証フォレストで Database 32k Pages Feature を有効化した前後の上限変化を確認する](#ch04-observe-32k-enablement) |
| 長い値（Long Value）参照子 LID の幅 | `64` ビット | 32k 対応形式の DB[[1]](#ch04-ref-1)[[3]](#ch04-ref-3) | [3.1.2 DB を大きくする要因と長い値](#ch04-page-size-limits-1b02cf4) | ― |
| 1回の変更トランザクションで書ける属性値量 | 最大約 `5MB` | トランザクション規模の上限（ページサイズとは別の制限）[[10]](#ch04-ref-10) | [3.1.1 ページサイズとオブジェクトの大きさ](#ch04-page-size-limits-3756e8b) | ― |
| 任意機能の必須機能レベル（`RequiredForestMode`） | DFL・FFL ともに `Windows Server 2025`（`Windows2025Forest`） | フォレスト内の全 DC が Windows Server 2025 以降かつ 32k 対応形式の DB を持つこと。ドメイン名前付けマスター保持 DC に対し Enterprise Admins 権限で有効化、取り消し不可[[1]](#ch04-ref-1)[[8]](#ch04-ref-8)[[13]](#ch04-ref-13) | [2.3.1 フォレストのすべての DC](#ch04-enablement-prerequisites-82fa9f3)、[2.3.2 ドメインとフォレストの機能レベル](#ch04-enablement-prerequisites-d4405ce) | [4.3.1 32k 任意機能の定義と有効状態の確認](#ch04-screen-verify-04-02-section)、[4.6.2 検証フォレストで Database 32k Pages Feature を有効化した前後の上限変化を確認する](#ch04-observe-32k-enablement) |
| Windows Server 2025 スキーマの `objectVersion` | `91` | 32KB 関連属性と任意機能定義は `Sch90` で追加[[5]](#ch04-ref-5) | [2.3.3 スキーマの更新と任意機能のオブジェクト](#ch04-enablement-prerequisites-483379f) | [4.3.1 32k 任意機能の定義と有効状態の確認](#ch04-screen-verify-04-02-section) |
| フォレスト内の推奨最大ドメイン数・ドメイン内推奨最大 DC 数 | ドメイン数 `3,000`（ドメイン機能レベル 2025）／DC 数 `1,200` 台 | ドメイン機能レベル 2003 では 1,200ドメイン、2000 では 800ドメイン。[10] は非リンク属性値の上限を最大 3,000 としており、[1] の約 3,200 値とは数字が異なる[[10]](#ch04-ref-10) | [3.1.3 非リンクの多値属性に入れられる値の数](#ch04-page-size-limits-ad30490) | ― |
| LDAP 検索ページング・属性値分割取得の既定上限（`lDAPAdminLimits`） | `MaxPageSize=1000`、`MaxValRange=1500` | `CN=Default Query Policy` の既定値（ESE ページサイズとは独立して動作） | [2.1.1 ESE のページとは何か](#ch04-page-size-and-feature-8c0cc2a) | [2.1.3 LDAP 側の制限値の表示](#ch04-observe-default-query-policy-limits) |
| `Active Directory Diagnostics` データコレクターセットの既定収集時間 | `300` 秒 | Performance Monitor（`System\Active Directory Diagnostics`）の既定[[12]](#ch04-ref-12) | [2.5.2 メモリー、I/O、インデックスへの影響](#ch04-migration-51fa14e) | [4.5.1 Active Directory Diagnostics のレポート（Resource Overview と Active Directory の小見出し）](#ch04-screen-verify-04-04-a-section)、[4.5.2 Active Directory Diagnostics データコレクターセットと lsass メモリーカウンターを確認する](#ch04-observe-ad-diagnostics-dcs) |

<a id="ch04-diagnosis-98e2a29" name="ch04-diagnosis-98e2a29"></a>

Microsoft は、次の情報を公開していません。レコードヘッダーの固定バイト数、内部表の最新版の全体、ページサイズの変更による性能の一定の倍率、個々のバックアップ製品の対応状況、8k 形式の DB を変換する独自のコマンドです。これらは、その時点の Microsoft の資料、製品のサポート、実環境での読み取り、隔離環境での試験で判断してください。

フォレスト回復ガイドには、適用 OS の一覧に 2025 を明示していないページがあります。32KB ページに特有の復元形式の条件は 32KB ページの専用ページ[[1]](#ch04-ref-1)に従い、回復の一般的な進め方は現行のフォレスト回復ガイド[[6]](#ch04-ref-6)を参照します。既存のガイドの手順を、形式の条件を確かめないまま 2025 のフォレストへそのまま当てはめると、有効化の後には使えない 8k 形式のメディアを選んでしまうおそれがあります。

<a id="ch04-hands-on" name="ch04-hands-on"></a>

## 4. 実機で確かめる：DB 形式・任意機能と上限変化の確認

<a id="ch04-ho-tools" name="ch04-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

DB 形式と機能の有効状態は、Active Directory PowerShell モジュールまたはディレクトリを参照できる管理ツールで確認できます。DC の一覧は、ドメイン単位の照会（`Get-ADDomainController`）では自ドメインの DC しか返らないのに対し、構成 NC の `nTDSDSA` 照会ではフォレスト全体の DC を網羅できます。DB ヘッダーの確認では、稼働中の `ntds.dit` を直接操作せず、シャドウコピーや退避コピーを対象にします。

本章では、新規昇格した Windows Server 2025 DC（`dc01`〜`dc03`）と上書きアップグレードした 8k 形式 DC（`dc04`、画面表示は `DC2022`）の比較に加え、AD LDS サーバー `srv01`（`localhost:389`）で Windows Server 2025 AD LDS インスタンスの 32KB 対応を確認します。FFL 2025 への引き上げと `Database 32k Pages Feature` の有効化（Enterprise Admins 権限が必要）は、隔離した検証用フォレストでのみ実行してください。`Database 32k Pages Feature` の有効化は元に戻せません。機能レベルによる有効化の可否の比較（[4.3.1節](#ch04-screen-verify-04-02-section)）は `bench.example.test` で、有効化の前後の上限の比較（[4.6.2節](#ch04-observe-32k-enablement)）は全 DC が 32k 対応形式の DB を持つ別フォレスト `contoso.net`（`fdc01`・`fdc02`）で行います。どちらのフォレストも、有効化した後は機能レベルを 2016 へ戻せません。IFM 生成も、隔離した検証環境の DC で行ってください。本章の観測点で原因を絞れないときは、[第70章](70-troubleshooting-diagnostics.md#ch70-overview)の切り分けの手順で、ほかの機能の症状と分けて確かめます。

[4.6.1節](#ch04-observe-multivalue-limit)では試験用の親[組織単位](../GLOSSARY.md#term-ou)（OU）`OU=Tests,DC=ad,DC=example,DC=com` 配下に一時オブジェクトを作成します。第4部を始める前にドメインコントローラーでこの OU を作り、確認をすべて終えてから中身ごと削除してください。

```powershell
# ドメインコントローラーで、第4部で使う共通の試験用 OU を作る（削除できるよう誤削除防止を外す）
New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion:$false -Server dc01.ad.example.com
```

```powershell
# 第4部の確認をすべて終えたら、試験用 OU を中身ごと削除する
Remove-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -Recursive -Confirm:$false -Server dc01.ad.example.com
```

第4部で作成・削除する主な試験用オブジェクトと一時フォルダーの一覧は次のとおりです。各節で作ったオブジェクトや一時フォルダーは節の末尾で個別に片付けるため、頭から順に実行しても、1つの節だけを実行しても衝突しません。

| オブジェクト・フォルダー名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests`（`ad.example.com`） | OU | 本節（試験オブジェクトの格納先） | 本節（第4部完了後に削除） |
| IFM 一時出力フォルダー | 一時フォルダー | [4.2.2節](#ch04-observe-ifm-create-full-32k)（`ntdsutil ifm` の VSS 生成確認） | [4.2.2節](#ch04-observe-ifm-create-full-32k)の `finally` ブロック |
| `OU=MultiValTest`・`mv01`・`mv02` | OU・ユーザー | [4.6.1節](#ch04-observe-multivalue-limit)（有効化前の多値属性上限比較） | [4.6.1節](#ch04-observe-multivalue-limit)の末尾 |
| `OU=PageSizeTest`・`mv-before`・`mv-after`（`contoso.net`） | OU・ユーザー | [4.6.2節](#ch04-observe-32k-enablement)（32KB 有効化前後の上限比較） | [4.6.2節](#ch04-observe-32k-enablement)の末尾 |

変更の影響と戻し方は、操作によって異なります。次の表に、本章の確認で扱う状態変化を伴う操作をまとめます。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| `ntdsutil ifm` によるスナップショットと一時メディア生成（[4.2.2節](#ch04-observe-ifm-create-full-32k)） | VSS スナップショットと、秘密情報を含む DB コピーが一時フォルダーに生成されます。 | 隔離した検証環境の DC で実行し、`finally` ブロックなどで一時フォルダーを確実に削除してください。 |
| VSS シャドウコピーの作成とヘッダー参照（[4.4節](#ch04-observe-irreversibility-and-recovery)） | ボリュームのシャドウコピーと参照用シンボリックリンクが作られ、スナップショット内に秘密情報を含む `ntds.dit` が見える状態になります。 | ファイルを別場所へ複製せずヘッダーだけを読み、確認直後にリンク（`rmdir`）とシャドウコピー（`Remove-CimInstance`）を削除して残存がないことを確かめてください。 |
| 検証用組織単位（OU）・ユーザーへの多値属性の大量書き込み（[4.6.1節](#ch04-observe-multivalue-limit)、[4.6.2節](#ch04-observe-32k-enablement)） | 数千個の値を持つオブジェクトが作成され、変更がフォレスト内のほかの DC へ複製されます。 | 検証用の OU の下に作成し、確認直後に検証用 OU ごと再帰削除します。 |
| 機能レベルの引き上げと `Database 32k Pages Feature` の有効化（[4.3.1節](#ch04-screen-verify-04-02-section)の `bench.example.test`、[4.6.2節](#ch04-observe-32k-enablement)の `contoso.net`） | Enterprise Admins 権限によりフォレスト全体の動作が 32KB ページへ切り替わり、通常の操作では無効に戻せません。従来の 8k 形式のバックアップも通常の DC 復元には使えなくなります。 | 表示確認だけなら有効化は不要です。有効化自体の動作検証は隔離した検証用の別フォレストに限ってください。本番移行時は事前に全 DC の適格性と 32KB メディアからの復元を検証してください。 |

<a id="ch04-observe-database-states" name="ch04-observe-database-states"></a>

### 4.2 DC ごとの DB 形式を確認する

各 DC が保持するデータベース形式（[2.2節](#ch04-database-states)）を上書きアップグレード前後の `msDS-JetDBPageSize` と複製状態、および IFM メディア生成時の動作から確認します。

<a id="ch04-screen-verify-04-01-a-section" name="ch04-screen-verify-04-01-a-section"></a>

#### 4.2.1 上書きアップグレードの前後で msDS-JetDBPageSize を確認する

[2.2.2節](#ch04-database-states-888d181)の DC ごとの形式確認と[2.3.4節](#ch04-enablement-prerequisites-755e0e5)の複製確認を合わせて行うため、ドメイン内の DC の OS バージョン、構成 NC 上の全 DC の `msDS-JetDBPageSize`、および形式の異なる DC 間の受信複製状態を照合します。

```powershell
hostname
Get-ADDomainController -Filter * | Select-Object HostName, OperatingSystem, OperatingSystemVersion | Format-Table -AutoSize
$config = (Get-ADRootDSE -Server dc01.ad.example.com).configurationNamingContext
Get-ADObject -Server dc01.ad.example.com -SearchBase $config -LDAPFilter '(objectClass=nTDSDSA)' -Properties msDS-JetDBPageSize |
    Format-Table @{n='Server';e={($_.DistinguishedName -split ',')[1]}}, msDS-JetDBPageSize, DistinguishedName -AutoSize
repadmin /showrepl dc04.ad.example.com
```

<a id="ch04-screen-verify-04-01-a" name="ch04-screen-verify-04-01-a"></a>

![画面4-3a 上書きアップグレード前（Windows Server 2022 の DC は値なし）](../images/captures/VERIFY-04-01-a.png)

**画面4-3a**　上書きアップグレード前（Windows Server 2022 の DC は値なし）

<a id="ch04-screen-verify-04-01-b" name="ch04-screen-verify-04-01-b"></a>

![画面4-3b 上書きアップグレード後（OS は 2025 になったが上書きアップグレードした DC は 8192）](../images/captures/VERIFY-04-01-b.png)

**画面4-3b**　上書きアップグレード後（OS は 2025 になったが上書きアップグレードした DC は 8192）

[画面4-3a](#ch04-screen-verify-04-01-a)は、Windows Server 2022 の DC である `DC2022` を Windows Server 2025 へ上書きアップグレードする前、[画面4-3b](#ch04-screen-verify-04-01-b)はアップグレード後の状態です。[画面4-3a](#ch04-screen-verify-04-01-a)では、`DC2022` の OS は `Windows Server 2022 Datacenter` で、`msDS-JetDBPageSize` は空です。新しく昇格した `DC01`、`DC02`、`DC03`、`RODC01` と子ドメインの `EMEA-DC01` は `32768` を示します。[画面4-3b](#ch04-screen-verify-04-01-b)では、OS の列は 5台すべてが `Windows Server 2025 Datacenter` になりましたが、`DC2022` の `msDS-JetDBPageSize` は `8192` で、ほかの DC の `32768` とは異なります。上書きアップグレードでは DB が作り直されず、8k 形式がそのまま残ることが分かります。どの DC もまだ任意機能を有効にしていないため、`32768` は 32KB ページで動作中であることではなく、32k に対応した DB を持つことを示します。画面下段の `repadmin /showrepl` では、上書きの前後とも `DC2022` の受信複製が成功しており、有効化前であれば DB の形式が違っても通常どおり複製し合えることも確認できます。

DC の導入・更新方法による OS と DB 形式の違いをまとめます。

| DC の状態 | OS の表示 | `msDS-JetDBPageSize` | 32KB 任意機能の前提 |
|---|---|---|---|
| Windows Server 2022（アップグレード前：`DC2022`） | `Windows Server 2022 Datacenter` | 空（未設定） | 満たさない |
| Windows Server 2025 へ上書きアップグレード後（`DC2022`） | `Windows Server 2025 Datacenter` | `8192`（8k 形式のまま） | 満たさない（新規 DC で入れ替えが必要） |
| Windows Server 2025 で新規昇格（`DC01`・`DC02` など） | `Windows Server 2025 Datacenter` | `32768`（32k 対応形式、有効化前は 8k シミュレーション） | 満たす |

<a id="ch04-observe-ifm-create-full-32k" name="ch04-observe-ifm-create-full-32k"></a>

#### 4.2.2 IFM 作成時の VSS スナップショット生成を確認する

[2.2.3節](#ch04-database-states-2539f5e)と[2.4.2節](#ch04-irreversibility-and-recovery-7097514)で扱ったインストールメディアとページ形式の関係を確かめます。ドメインコントローラー上で `ntdsutil "activate instance ntds" ifm "create full <出力先パス>"` を実行すると、まず VSS スナップショットが生成され、続いてそのスナップショットをデフラグして `Active Directory\ntds.dit` を含む IFM メディアが出力されます。`ntdsutil ifm` はデフラグの一時作業領域に `%TEMP%` を使うため、出力先には `%TEMP%` 外の空フォルダー（例では `C:\Temp\IfmMedia`）を指定します。また、Windows Server 2025 の `esentutl /mh` では、ページサイズと形式バージョンを `cbDbPage`・`Format ulVersion` で抽出します。IFM メディアには全アカウントの秘密情報を含む DB コピーが出力されるため、隔離された検証用フォレストの DC で実行し、`finally` ブロックで一時フォルダーを確実に削除してください。次は確認コマンドの例です。

```powershell
# %TEMP% 外の空フォルダーへ出力を完了させてから ntds.dit のヘッダーを確認する例
$d = 'C:\Temp\IfmMedia'
Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $d -Force | Out-Null
try {
    ntdsutil "activate instance ntds" ifm "create full $d" quit quit |
        Select-String -Pattern 'Creating|Snapshot|generated|Defragmentation|IFM'
    esentutl /mh "$d\Active Directory\ntds.dit" |
        Select-String -Pattern 'cbDbPage|Format ulVersion|State:'
} finally {
    Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue
}
```

<a id="ch04-screen-verify-04-11" name="ch04-screen-verify-04-11"></a>

![画面4-4 ドメインコントローラーでの ntdsutil ifm 実行時の VSS スナップショット生成出力](../images/captures/VERIFY-04-11.png)

**画面4-4**　ドメインコントローラーでの ntdsutil ifm 実行時の VSS スナップショット生成出力

[画面4-4](#ch04-screen-verify-04-11)では、`ntdsutil` の `ifm` メニューで `create full` を実行した際に `Creating snapshot...` に続いて `Snapshot set {...} generated successfully.` と VSS スナップショットが生成される段階の出力を確認できます。確認コマンドの例のように `%TEMP%` 外の空フォルダーへ出力を完了させ、ヘッダーが出力された場合は、`cbDbPage`（`32768` または `8192`）が元の DC の DB と一致するかで、IFM メディアが元の DC のページ形式を引き継ぐかを確かめます。

<a id="ch04-observe-enablement-prerequisites" name="ch04-observe-enablement-prerequisites"></a>

### 4.3 機能レベルと任意機能の状態を確認する

有効化の前提となる機能レベルと任意機能の定義・状態（[2.3節](#ch04-enablement-prerequisites)）を、AD DS の構成 NC・スキーマ NC および AD LDS の構成セットで確認します。

<a id="ch04-screen-verify-04-02-section" name="ch04-screen-verify-04-02-section"></a>

#### 4.3.1 32k 任意機能の定義と有効状態の確認

[2.3.3節](#ch04-enablement-prerequisites-483379f)で扱った任意機能オブジェクトを確かめるため、`Database 32k Pages Feature` の定義・有効状態、現在のフォレスト機能レベル、およびスキーマ上の `msDS-JetDBPageSize` の説明（`adminDescription`）を照会します。

```powershell
Get-ADOptionalFeature -Server dc01.ad.example.com -Filter 'Name -eq "Database 32k Pages Feature"' |
    Format-List Name, FeatureScope, IsDisableable, RequiredForestMode, EnabledScopes
Get-ADForest -Server dc01.ad.example.com | Format-List Name, ForestMode
$schema = (Get-ADRootDSE -Server dc01.ad.example.com).schemaNamingContext
Get-ADObject -Server dc01.ad.example.com -SearchBase $schema -LDAPFilter '(lDAPDisplayName=msDS-JetDBPageSize)' -Properties lDAPDisplayName, adminDescription |
    Format-List Name, lDAPDisplayName, adminDescription
```

<a id="ch04-screen-verify-04-02" name="ch04-screen-verify-04-02"></a>

![画面4-5 32k 任意機能の定義と有効状態を読む](../images/captures/VERIFY-04-02.png)

**画面4-5**　32k 任意機能の定義と有効状態を読む

`Get-ADOptionalFeature` で 32k の任意機能を読み、続けてフォレストの機能レベルと、スキーマにある `msDS-JetDBPageSize` の定義の説明を確認すると、[画面4-5](#ch04-screen-verify-04-02)のように表示されます。`Database 32k Pages Feature` の `FeatureScope` は `{ForestOrConfigurationSet}` で、有効にするときはフォレスト全体（AD LDS では構成セット全体）が対象です。`IsDisableable` は `False` であり、一度有効にすると通常の操作で無効へ戻すことはできません。`RequiredForestMode` は `Windows2025Forest` を求めるのに対し、現在の `ForestMode` は `Windows2016Forest`、`EnabledScopes` も `{}`（空）のままなので、まだ有効化の前提を満たしていない状態です。スキーマの `msDS-JetDBPageSize`（`ms-DS-JetDB-Page-Size`）の `adminDescription` は `Attribute used to indicate what page size the DSA supports.` であり、各 DC が対応するページサイズを表します。[画面4-3a](#ch04-screen-verify-04-01-a)・[画面4-3b](#ch04-screen-verify-04-01-b)で各 DC の値が `32768` であっても、フォレストの機能レベルを Windows Server 2025 へ引き上げるまで任意機能は有効にできません。

フォレスト全体の確認表を作るときは、照会に使った DC と、各行が表す DC を分けて記録します。1台から列挙した `msDS-JetDBPageSize` は、その DC が持つ構成 NC 上の値です。直近に昇格・降格した DC がある場合は、構成 NC の複製と DC の一覧を照合してから判定します。`EnabledScopes` が空なら照会先では機能が未有効であり、すべての DC の形式が 32k に対応しているかは別の確認になります。

続けて、前提となるフォレスト機能レベル（`RequiredForestMode : Windows2025Forest`）を満たしていない状態と満たした状態で、`Enable-ADOptionalFeature 'Database 32k Pages Feature'` の実行結果がどう分かれるかを隔離検証フォレスト（`bench.example.test`）で比較します。

> [!WARNING]
> `Enable-ADOptionalFeature 'Database 32k Pages Feature'` は不可逆であり、有効化後は任意機能を無効へ戻すことも、機能レベルを 2016 へ引き下げることもできません（`Set-ADDomainMode`・`Set-ADForestMode` による 2025 機能レベルへの引き上げ自体は、有効化の前であれば 2016 へ引き下げられます）。本番環境や共有環境では実行せず、使い捨ての隔離検証フォレストでのみ Enterprise Admins 権限で実行してください。

```powershell
# 1. フォレスト／ドメイン機能レベルが 2016 のまま有効化を試みると拒否される
Get-ADForest | Select-Object ForestMode
Get-ADDomain | Select-Object DomainMode
Enable-ADOptionalFeature 'Database 32k Pages Feature' -Scope ForestOrConfigurationSet -Target 'bench.example.test' -Confirm:$false
(Get-ADOptionalFeature 'Database 32k Pages Feature').EnabledScopes.Count

# 2. 機能レベルを Windows2025Domain / Windows2025Forest へ引き上げた後に同じコマンドレットを実行する（不可逆）
Set-ADDomainMode -Identity 'bench.example.test' -DomainMode Windows2025Domain -Confirm:$false
Set-ADForestMode -Identity 'bench.example.test' -ForestMode Windows2025Forest -Confirm:$false
Enable-ADOptionalFeature 'Database 32k Pages Feature' -Scope ForestOrConfigurationSet -Target 'bench.example.test' -Confirm:$false
Get-ADOptionalFeature 'Database 32k Pages Feature' -Properties * |
    Select-Object Name, EnabledScopes, RequiredForestMode
```

<a id="ch04-screen-verify-04-12" name="ch04-screen-verify-04-12"></a>

![画面4-6 機能レベル 2016 での Database 32k Pages Feature 有効化拒否と 2025 引き上げ後の有効化成功の比較](../images/captures/VERIFY-04-12.png)

**画面4-6**　機能レベル 2016 での Database 32k Pages Feature 有効化拒否と 2025 引き上げ後の有効化成功の比較

[画面4-6](#ch04-screen-verify-04-12)の上段は、機能レベルが 2016 の状態です。`ForestMode : Windows2016Forest`・`DomainMode : Windows2016Domain` で `Enable-ADOptionalFeature 'Database 32k Pages Feature'` を実行すると、不可逆操作である旨の警告に続いて `ADException : The specified method is not supported` で拒否され、`EnabledScopes.Count` は `0` のままです。下段は、機能レベルを 2025 に引き上げた後の状態です。`Set-ADDomainMode` と `Set-ADForestMode` で 2025（`RequiredForestMode : Windows2025Forest`）へ引き上げて同じコマンドレットを実行すると、エラーなく成功し、`EnabledScopes` に `CN=Partitions,CN=Configuration,DC=bench,DC=example,DC=test` が登録され、この画面の時点では `EnabledScopes.Count: 1` です。機能レベル引き上げ時の FSMO パーティション複製検証の動作は[第23章 4.4節](23-functional-levels.md#ch23-screen-verify-23-13)で確認できます。

| 実行時の機能レベル | `Enable-ADOptionalFeature 'Database 32k Pages Feature'` の結果 | `EnabledScopes` / 件数 |
| --- | --- | --- |
| `Windows2016Forest` / `Windows2016Domain` | `ADException : The specified method is not supported` で拒否 | 空（`EnabledScopes.Count = 0`） |
| `Windows2025Forest` / `Windows2025Domain` | エラーなく成功（不可逆） | `CN=Partitions,CN=Configuration,DC=bench,DC=example,DC=test` を含む（画面4-6 の時点では `EnabledScopes.Count = 1`） |

<a id="ch04-observe-adlds-32k" name="ch04-observe-adlds-32k"></a>

#### 4.3.2 AD LDS インスタンスの32KB 対応 DB 形式と任意機能を確認する

[2.3.5節](#ch04-enablement-prerequisites-6459af3)で触れた AD LDS の 32KB 対応状況を確かめます。Windows Server 2025 上の AD LDS インスタンス（ポート `389` で待ち受ける既存インスタンス。作成手順は[第21章 2.4節](21-ad-lds.md#ch21-instance-setup)と[第21章 4.2節](21-ad-lds.md#ch21-observe-instance-setup)）について、構成セットの `nTDSDSA` にある `msDS-JetDBPageSize` と、`Get-ADOptionalFeature` で読める任意機能（`Database 32k Pages Feature`・`FeatureScope`）を照会します。

```powershell
(Get-CimInstance Win32_OperatingSystem).Caption
$s = 'localhost:389'; $cfg = (Get-ADRootDSE -Server $s).configurationNamingContext
Get-ADObject -Server $s -SearchBase $cfg -LDAPFilter '(objectClass=nTDSDSA)' -Properties msDS-JetDBPageSize |
    Select-Object @{n='Instance';e={($_.DistinguishedName -split ',')[1]}}, msDS-JetDBPageSize | Format-Table -AutoSize
Get-ADOptionalFeature -Server $s -Filter * |
    Format-Table Name, FeatureScope, RequiredForestMode, @{n='Enabled';e={$_.EnabledScopes.Count -gt 0}} -AutoSize
```

<a id="ch04-screen-verify-04-06" name="ch04-screen-verify-04-06"></a>

![画面4-7 Windows Server 2025 AD LDS インスタンスの msDS-JetDBPageSize（32768）と任意機能](../images/captures/VERIFY-04-06.png)

**画面4-7**　Windows Server 2025 AD LDS インスタンスの msDS-JetDBPageSize（32768）と任意機能

[画面4-7](#ch04-screen-verify-04-06)では、Windows Server 2025 上で新規作成した AD LDS インスタンス（`CN=SRV01$Instance1`）でも `msDS-JetDBPageSize : 32768` が記録されており、構成セットに `Database 32k Pages Feature`（`FeatureScope: {ForestOrConfigurationSet}`、`Enabled: False`）が定義されていることが確認できます。AD LDS も同じ ESE の 32k 対応形式を使って作成され、既定では互換性のため 8k シミュレーションの状態で動作します。

<a id="ch04-observe-irreversibility-and-recovery" name="ch04-observe-irreversibility-and-recovery"></a>

### 4.4 退避した DB のヘッダーを確認する

バックアップメディアやシャドウコピーが保持するページ形式（[2.4節](#ch04-irreversibility-and-recovery)）を、`esentutl /mh` のヘッダー出力で比較します。

<a id="ch04-screen-verify-04-03-a-section" name="ch04-screen-verify-04-03-a-section"></a>

#### 4.4.1 シャドウコピー内の ntds.dit ヘッダーで cbDbPage と Format ulVersion を比較する

[2.4.2節](#ch04-irreversibility-and-recovery-7097514)と[2.4.3節](#ch04-irreversibility-and-recovery-43bc443)で整理した DB 形式の違いを確かめるため、上書きアップグレードした DC と新規昇格した DC のそれぞれで、ボリュームの VSS シャドウコピーを作って `ntds.dit` のヘッダーを `esentutl /mh` で読み、`Engine ulVersion`・`Format ulVersion`・`cbDbPage` を比較します。シャドウコピー内の `ntds.dit` には秘密情報が含まれるため、別フォルダーへコピーせず、確認直後にリンクとシャドウコピーを削除して、残っていないことを確かめてください。

```powershell
$out = vssadmin create shadow /for=C:
$id  = ($out | Select-String 'Shadow Copy ID:\s*(\{[^}]+\})').Matches[0].Groups[1].Value
$vol = ($out | Select-String 'Shadow Copy Volume Name:\s*(.+)$').Matches[0].Groups[1].Value.Trim()
cmd /c mklink /d C:\ShadowView "$vol\"
Get-Item C:\ShadowView\Windows\NTDS\ntds.dit | Select-Object FullName, Length

esentutl /mh C:\ShadowView\Windows\NTDS\ntds.dit |
    Select-String 'Format ulVersion|Engine ulVersion|cbDbPage|State:|Log Required'

cmd /c rmdir C:\ShadowView
Get-CimInstance Win32_ShadowCopy | Where-Object ID -eq $id | Remove-CimInstance
vssadmin list shadows
Test-Path C:\ShadowView
```

<a id="ch04-screen-verify-04-03-a" name="ch04-screen-verify-04-03-a"></a>

![画面4-8a シャドウコピーを作り、その中の ntds.dit を参照する（上書きアップグレードした DC）](../images/captures/VERIFY-04-03-a.png)

**画面4-8a**　シャドウコピーを作り、その中の ntds.dit を参照する（上書きアップグレードした DC）

<a id="ch04-screen-verify-04-03-b" name="ch04-screen-verify-04-03-b"></a>

![画面4-8b 上書きアップグレードした DC の DB ヘッダーと後始末（cbDbPage: 8192）](../images/captures/VERIFY-04-03-b.png)

**画面4-8b**　上書きアップグレードした DC の DB ヘッダーと後始末（cbDbPage: 8192）

<a id="ch04-screen-verify-04-03-c" name="ch04-screen-verify-04-03-c"></a>

![画面4-8c 新しく昇格した DC の DB ヘッダーと後始末（cbDbPage: 32768）](../images/captures/VERIFY-04-03-c.png)

**画面4-8c**　新しく昇格した DC の DB ヘッダーと後始末（cbDbPage: 32768）

[画面4-8a](#ch04-screen-verify-04-03-a)は、上書きアップグレードした `DC2022` で `vssadmin create shadow /for=C:` を実行してシャドウコピーを作り、`mklink /d` で `C:\ShadowView` として参照できるようにして、中の `Windows\NTDS\ntds.dit` が見えることを確かめたところです。続けて `esentutl /mh` の出力から該当行を `Select-String` で抜き出すと、[画面4-8b](#ch04-screen-verify-04-03-b)（`DC2022`）では `cbDbPage: 8192`、[画面4-8c](#ch04-screen-verify-04-03-c)（新しく昇格した `DC03`）では `cbDbPage: 32768` が表示されます。2台とも OS は Windows Server 2025 で、ESE エンジンのバージョンを示す `Engine ulVersion` も同じ `0x620,300,620 (efvCurrent = 9620)` ですが、ページサイズの `cbDbPage` と DB 形式のバージョンを示す `Format ulVersion`（`DC2022` は `0x620,20,0`、`DC03` は `0x620,290,600`）が異なっています。

| 項目（`esentutl /mh`） | 上書きアップグレードした DC（`DC2022`） | 新規昇格した DC（`DC03`） |
|---|---|---|
| `Engine ulVersion` | `0x620,300,620 (efvCurrent = 9620)` | `0x620,300,620 (efvCurrent = 9620)` |
| `Format ulVersion` | `0x620,20,0` | `0x620,290,600` |
| `cbDbPage` | `8192`（8k 形式） | `32768`（32k 対応形式） |

どちらのヘッダーでも `State` が `Dirty Shutdown` なのは、稼働中の DB を閉じずにスナップショットで写し取ったためであり、破損を意味しません（`Log Required` に示された `DC2022` の世代 4〜6、`DC03` の世代 5〜7 のログを再生する soft recovery で整合状態になります[[4]](#ch04-ref-4)）。[画面4-8b](#ch04-screen-verify-04-03-b)と[画面4-8c](#ch04-screen-verify-04-03-c)の下段では、画面の `vssadmin delete shadows /for=C: /oldest /quiet`（C: の最も古いシャドウコピーを削除する形で、上のコードの `Remove-CimInstance` は `$id` で指定した 1 件だけを削除します）と `rmdir` の実行後に `vssadmin list shadows` が `No items found that satisfy the query.` を返し、`Test-Path C:\ShadowView` も `False` になって一時参照が残っていないことを確認しています。

<a id="ch04-observe-migration" name="ch04-observe-migration"></a>

### 4.5 有効化までの診断と準備を確認する

移行前のベースライン採取に使う診断レポートとカウンター（[2.5節](#ch04-migration)）を確認します。

<a id="ch04-screen-verify-04-04-a-section" name="ch04-screen-verify-04-04-a-section"></a>

#### 4.5.1 Active Directory Diagnostics のレポート（Resource Overview と Active Directory の小見出し）

[2.5.2節](#ch04-migration-51fa14e)のメモリー・I/O・検索負荷の基準値を取るため、Performance Monitor（`perfmon.msc`）に組み込まれたデータコレクターセット `Active Directory Diagnostics` のレポートを確認します。`Data Collector Sets` → `System` の `Active Directory Diagnostics` を開始すると既定で 300秒間データが収集され、作成されたレポートは `Reports` → `System` → `Active Directory Diagnostics` で開けます[[12]](#ch04-ref-12)。

```powershell
perfmon.msc
```

<a id="ch04-screen-verify-04-04-a" name="ch04-screen-verify-04-04-a"></a>

![画面4-9a Active Directory Diagnostics のレポート（Resource Overview と Active Directory の小見出し）](../images/captures/VERIFY-04-04-a.png)

**画面4-9a**　Active Directory Diagnostics のレポート（Resource Overview と Active Directory の小見出し）

<a id="ch04-screen-verify-04-04-b" name="ch04-screen-verify-04-04-b"></a>

![画面4-9b Active Directory Diagnostics のレポート（LDAP の見出しを展開）](../images/captures/VERIFY-04-04-b.png)

**画面4-9b**　Active Directory Diagnostics のレポート（LDAP の見出しを展開）

[画面4-9a](#ch04-screen-verify-04-04-a)の上部には対象の Computer（対象 DC、画面では `DC01`）と Duration（`300 Seconds`）が表示されます。`Diagnostic Results` → `Performance` の下にある `Resource Overview` には CPU、Network、Disk、Memory の状態がまとめられ、この例では CPU が Idle の 11%（Low CPU load）、Disk が Idle の 11 /sec、Memory が Normal の 71%（1162 MB Available）です。その下の `Active Directory` セクションには、`Search`、`Directory Services`、`Replication`、`LDAP`、`Kerberos Key Distribution Center (KDC)`、`Security Account Manager`、`LSA`、`NTLM`、`Performance Counters`、`Tuning Parameters` の 10項目が並びます。これらを開くと、[Kerberos](../GLOSSARY.md#term-kerberos) の[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）、[Security Accounts Manager](../GLOSSARY.md#term-sam)（SAM）、ローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）など、DC がその間に処理した AD 固有の負荷を種類別に確認できます。

[画面4-9b](#ch04-screen-verify-04-04-b)は、このうち LDAP の見出しを展開したところです。LDAP Request Status Codes では、収集中の要求は Success が 1秒あたり 21.1件で、CPU は 0.28%、No Such Object（Exit ID 32）はほぼ 0件です。Ldap Request Activity では、暗号化（Sign/Seal か None か）、トランスポート（TCP か UDP か）、[Directory System Agent](../GLOSSARY.md#term-dsa) Specific Entry（DSE。RootDSE、LDAPPing、それ以外の NonDSE）ごとに、1秒あたりの要求数、応答時間（ms）、CPU の使用率が分かれて表示されます。この例では、RootDSE への要求が 1秒あたり 10.1件、通常のディレクトリへの要求が 5.4件です。その下の Clients with the Most CPU Usage では、CPU を最も使っているクライアントも分かります。

32KB ページを有効にする前後で比べるときは、Resource Overview のリソースの要約に加えて、LDAP の要求数と応答時間を、同じ DC で、同じような負荷のときに、同じ時間だけ採取して並べます。負荷の大きさや時間帯で値が大きく変わるので、採取の条件をそろえないと、ページ形式による差と負荷による差を区別できません。

<a id="ch04-observe-ad-diagnostics-dcs" name="ch04-observe-ad-diagnostics-dcs"></a>

#### 4.5.2 Active Directory Diagnostics データコレクターセットと lsass メモリーカウンターを確認する

[2.5.2節](#ch04-migration-51fa14e)のメモリー・I/O 監視を確かめるため、コマンドラインから `Active Directory Diagnostics` データコレクターセットの設定値（既定の収集時間やサンプリング間隔）と、`lsass` プロセスのメモリー使用量カウンター（`\Process(lsass)\Private Bytes`）を照会します。

```powershell
logman query 'System\Active Directory Diagnostics' 2>&1 | Select-Object -First 15
Get-Counter '\Process(lsass)\Private Bytes' -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty CounterSamples | Format-Table Path, CookedValue -AutoSize
```

<a id="ch04-screen-verify-04-08" name="ch04-screen-verify-04-08"></a>

![画面4-10 logman query による Active Directory Diagnostics 確認と lsass Private Bytes 取得](../images/captures/VERIFY-04-08.png)

**画面4-10**　logman query による Active Directory Diagnostics 確認と lsass Private Bytes 取得

[画面4-10](#ch04-screen-verify-04-08)では、`logman query` により[4.5.1節](#ch04-screen-verify-04-04-a-section)の GUI で開いた `Active Directory Diagnostics` の保存先（`%systemdrive%\perflogs\ADDS`）、既定の収集時間（`Duration: 300 second(s)`）、カウンターの取得間隔（`Sample Interval: 3 second(s)`）が確認できます。下段の `\Process(lsass)\Private Bytes` は `lsass` プロセスの専有メモリー量をバイト単位で返すカウンターであり、32KB ページ有効化の前後でメモリー使用量の変化を定量比較する基準値として使えます。この画面の値（`\\srv01\process(lsass)\private bytes`、11,702,272 バイト）は、AD LDS を動かしているサーバー `srv01` の `lsass` のものです。DC の値を取るには、同じコマンドを DC 上で実行します。

<a id="ch04-observe-limits" name="ch04-observe-limits"></a>

### 4.6 上限の変化を確認する

[3.1.3節](#ch04-page-size-limits-ad30490)で解説した非リンク多値属性の上限について、任意機能を有効にする前の混在環境と、隔離フォレストで有効化した前後とで動作の違いを実測します。

<a id="ch04-observe-multivalue-limit" name="ch04-observe-multivalue-limit"></a>

#### 4.6.1 任意機能の有効化前における非リンク多値属性の上限を比較する

`Database 32k Pages Feature` が有効化されていないフォレストで、32k 対応形式の DB を持つ新規昇格 DC（`msDS-JetDBPageSize: 32768`）と 8k 形式の DB を引き継いだ上書きアップグレード DC（`msDS-JetDBPageSize: 8192`）の双方に対し、非リンク多値属性（`otherTelephone`）へ同じ長さの値を追加し、上限に達する件数と返されるエラーを比較します。[4.1節](#ch04-ho-tools)で作った試験用 OU の下に子 OU と一時ユーザー 2人を作成して検証します。この確認で書き込む大量の値は全 DC へ複製されるため、確認直後に作成したユーザーと子 OU を削除して元に戻してください。次は確認コマンドの例です。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name MultiValTest -Path $base -Server dc01 -ProtectedFromAccidentalDeletion:$false
$ou = "OU=MultiValTest,$base"
$sch = (Get-ADRootDSE).schemaNamingContext
Get-ADObject -SearchBase $sch -LDAPFilter '(lDAPDisplayName=otherTelephone)' -Properties lDAPDisplayName,isSingleValued,rangeUpper,linkID |
    Format-Table lDAPDisplayName,isSingleValued,rangeUpper,linkID -AutoSize

repadmin /replicate dc04 dc01 DC=ad,DC=example,DC=com | Out-Null
New-ADUser -Name mv01 -SamAccountName mv01 -Server dc01 -Path $ou
New-ADUser -Name mv02 -SamAccountName mv02 -Server dc04 -Path $ou
foreach ($pair in @(@('mv01','dc01'),@('mv02','dc04'))) {
    $u,$srv = $pair; $n = 0
    try { while ($true) { $v = ($n+1)..($n+100) | ForEach-Object { 'tel-{0:D6}' -f $_ }; Set-ADUser $u -Server $srv -Add @{otherTelephone=$v}; $n += 100 } } catch { $err = $_.Exception.Message }
    try { while ($true) { $v = ($n+1)..($n+10)  | ForEach-Object { 'tel-{0:D6}' -f $_ }; Set-ADUser $u -Server $srv -Add @{otherTelephone=$v}; $n += 10  } } catch { $err = $_.Exception.Message }
    $cnt = (Get-ADUser $u -Server $srv -Properties otherTelephone).otherTelephone.Count
    "$srv ($u): stored=$cnt / error=$err"
}
Remove-ADUser -Identity mv01 -Server dc01 -Confirm:$false
Remove-ADUser -Identity mv02 -Server dc04 -Confirm:$false
Remove-ADOrganizationalUnit -Identity $ou -Server dc01 -Recursive -Confirm:$false
```

<a id="ch04-screen-verify-04-05" name="ch04-screen-verify-04-05"></a>

![画面4-11 有効化前の32k 対応 DB と8k DB における otherTelephone の上限比較](../images/captures/VERIFY-04-05.png)

**画面4-11**　有効化前の32k 対応 DB と8k DB における otherTelephone の上限比較

[画面4-11](#ch04-screen-verify-04-05)では、非リンク多値属性 `otherTelephone`（`isSingleValued: False`、`linkID` なし）に 10文字の値（`tel-000001` など）をまず 100件単位、続いて 10件単位で追加した結果、32k 対応形式の DB を持つ新規昇格 DC（画面の `DC01`）も 8k 形式の DB を持つ上書きアップグレード DC（画面の `DC2022`）も同じく **1,250件**（次の 10件追加で失敗）で上限に達しています。任意機能が有効化される前は、32k 対応形式の DB でも 8KB ページ相当の上限で動作することが実測で確認できます。件数は両方とも 1,250件で止まっていますが、エラーの文言は DB の形式によって異なります。新規昇格 DC は `The Active Directory JET database page size limit for this request was exceeded`、上書きアップグレード DC は `The administrative limit for this request was exceeded` です。

<a id="ch04-observe-32k-enablement" name="ch04-observe-32k-enablement"></a>

#### 4.6.2 検証フォレストで Database 32k Pages Feature を有効化した前後の上限変化を確認する

[2.3節](#ch04-enablement-prerequisites)・[2.4.1節](#ch04-irreversibility-and-recovery-bf49a87)・[3.1.3節](#ch04-page-size-limits-ad30490)で解説した有効化の条件・不可逆性・上限拡大を確かめます。全 DC が 32k 対応形式の DB を持つ隔離された検証用の別フォレスト（`contoso.net`）で、フォレスト機能レベルを Windows Server 2025 へ引き上げて `Database 32k Pages Feature` を有効化します。確認するのは、有効化の前後で非リンク多値属性（`otherTelephone`）の上限がどう変わるかと、有効化後の `Disable-ADOptionalFeature` が拒否されることです。機能レベルの引き上げと任意機能の有効化には Enterprise Admins 権限が必要で取り消せないため、本番フォレストでは実行せず隔離した検証用フォレストに限って実施し、作成したユーザーとテスト用 OU は最後に削除してください。また、`Enable-ADOptionalFeature` はドメイン名前付けマスター（Domain Naming Master）を保持する DC（`fdc01`）上で実行します（別端末から実行する場合は `-Server (Get-ADForest).DomainNamingMaster` を付けます）[[13]](#ch04-ref-13)。機能レベルがすでに 2025 になっている場合（[第23章 4.4節](23-functional-levels.md#ch23-observe-2025-fl-schema-version)の手順を先に実行した場合など）は、次のコードの引き上げの行は条件に合わないため実行されず、有効化から進みます。次のコードは、`ForestMode` を確かめてから引き上げる形にした確認コマンドの例です。

```powershell
# 有効化前の上限確認・機能レベル確認・FFL 2025昇格・任意機能の有効化
repadmin /syncall fdc01.contoso.net /AdeP | Out-Null; repadmin /syncall fdc02.contoso.net /AdeP | Out-Null
# 事前に全ドメインの DomainMode が Windows2025Domain であることを確認済みとする
Get-ADForest | Format-List Name, ForestMode
Get-ADOptionalFeature 'Database 32k Pages Feature' | Format-List Name, RequiredForestMode, IsDisableable, EnabledScopes

$base = 'DC=contoso,DC=net'
New-ADOrganizationalUnit -Name PageSizeTest -Path $base -ProtectedFromAccidentalDeletion:$false
$ou = "OU=PageSizeTest,$base"
New-ADUser -Name mv-before -SamAccountName mv-before -Path $ou
$n = 0; try { while ($true) { $v = ($n+1)..($n+100) | ForEach-Object { 'tel-{0:D6}' -f $_ }; Set-ADUser mv-before -Add @{otherTelephone=$v}; $n += 100 } } catch { $err = $_.Exception.Message }
$cnt = (Get-ADUser mv-before -Properties otherTelephone).otherTelephone.Count
"[Before 32k enable] stored=$cnt / error=$err"

if ((Get-ADDomain).DomainMode -ne 'Windows2025Domain') { Set-ADDomainMode -Identity contoso.net -DomainMode Windows2025Domain -Confirm:$false }
if ((Get-ADForest).ForestMode -ne 'Windows2025Forest') { Set-ADForestMode -Identity contoso.net -ForestMode Windows2025Forest -Confirm:$false }
Enable-ADOptionalFeature -Identity 'Database 32k Pages Feature' -Scope ForestOrConfigurationSet -Target contoso.net -Confirm:$false
Get-ADOptionalFeature 'Database 32k Pages Feature' | Format-List Name, EnabledScopes

# 無効化の拒否と有効化後の上限確認
try { Disable-ADOptionalFeature -Identity 'Database 32k Pages Feature' -Scope ForestOrConfigurationSet -Target contoso.net -Confirm:$false } catch { '[Disable rejected] ' + $_.Exception.Message }
New-ADUser -Name mv-after -SamAccountName mv-after -Path $ou
$n = 0; try { while ($true) { $v = ($n+1)..($n+100) | ForEach-Object { 'tel-{0:D6}' -f $_ }; Set-ADUser mv-after -Add @{otherTelephone=$v}; $n += 100 } } catch { $err = $_.Exception.Message }
$cnt = (Get-ADUser mv-after -Properties otherTelephone).otherTelephone.Count
"[After 32k enable] stored=$cnt / error=$err"
Remove-ADUser -Identity mv-before -Confirm:$false
Remove-ADUser -Identity mv-after -Confirm:$false
Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false
```

<a id="ch04-screen-verify-04-07-a" name="ch04-screen-verify-04-07-a"></a>

![画面4-12a 有効化前の100件刻み上限到達、FFL 2025 昇格、Database 32k Pages Feature 有効化](../images/captures/VERIFY-04-07-a.png)

**画面4-12a**　有効化前の100件刻み上限到達、FFL 2025 昇格、Database 32k Pages Feature 有効化

<a id="ch04-screen-verify-04-07-b" name="ch04-screen-verify-04-07-b"></a>

![画面4-12b 無効化の拒否と有効化後に3,200件保存まで拡大した非リンク多値属性上限](../images/captures/VERIFY-04-07-b.png)

**画面4-12b**　無効化の拒否と有効化後に3,200件保存まで拡大した非リンク多値属性上限

[画面4-12a](#ch04-screen-verify-04-07-a)では、有効化前に 100件単位で追加したため `stored=1200` の次の追加（1,201〜1,300件目）で `The Active Directory JET database page size limit for this request was exceeded` となっています。実際の上限は 1,200〜1,299件の間にあり、10件単位まで詰めた[4.6.1節](#ch04-observe-multivalue-limit)の 1,250件と矛盾しません。このフォレストはドメインの DFL がすでに 2025 なので、FFL を `Windows2025Forest` へ引き上げて `Enable-ADOptionalFeature` を実行します。不可逆である旨の警告の後に、`EnabledScopes` へ Partitions コンテナー（`CN=Partitions,CN=Configuration,DC=contoso,DC=net`）と照会先 DC（`FDC01`）の NTDS Settings が入ります。続く[画面4-12b](#ch04-screen-verify-04-07-b)では、`Disable-ADOptionalFeature` が `The specified method is not supported` で拒否され、同じ 100件単位の追加で非リンク多値属性の保存数が `stored=3200`（実際の上限は 3,200〜3,299件の間）へ広がったことが確認できます。

`Database 32k Pages Feature` を有効化する前（OFF）と有効化した後（ON）での動作と制約の違いをまとめます。

| 確認項目 | 有効化前（OFF：8k シミュレーション） | 有効化後（ON：32KB ページ動作） |
|---|---|---|
| `EnabledScopes` | 空（`{}`） | `CN=Partitions` と照会先 DC の NTDS Settings が入る |
| 非リンク多値属性（`otherTelephone`）の保存上限（100件刻み） | `1,200` 件で上限到達（`1,201〜1,300` 件目でエラー） | `3,200` 件まで保存可能（`3,201〜3,300` 件目でエラー） |
| 機能の無効化（`Disable-ADOptionalFeature`） | —（未有効） | `The specified method is not supported` で拒否（取り消し不可） |
| バックアップからの通常 DC 復元 | 8k 形式・32k 対応形式のメディアが使える | 32k 形式のバックアップのみ使用可能（フォレスト全体を戻すフォレスト回復を除く） |

<a id="ch04-diagnosis" name="ch04-diagnosis"></a>

### 4.7 DB 形式と任意機能の状態の切り分け

<a id="ch04-diagnosis-fa100e3" name="ch04-diagnosis-fa100e3"></a>

32KB ページの対応状況や有効化の可否は、1つの観測だけでは確かめきれません。次の表は、確認で得られる観測と、その観測だけでは言えないことを対にしたものです。左の列が成り立っても、右の列は別に確かめる必要があります。

| 観測したこと | それだけでは証明できないこと |
|---|---|
| 全 DC の OS が2025 | 全 DB が32k 対応形式 |
| スキーマ objectVersion が91 | 任意機能が有効、全 DC が適格 |
| DFL／FFL が2025 | 各 DC の DB 形式、バックアップ互換 |
| 1つの DC が32k 能力を示す | 他ドメイン・RODC・停止 DC の適格性 |
| バックアップジョブ成功 | 正しい形式で復元可能 |
| LDAP 検索が成功 | 全 NC の同期、役割、回復能力 |
| 1つの GC が準備完了 | 全 DC の形式・任意機能状態 |
| 古い8k メディアが読める | 有効化後の通常 DC 復元に使用可能 |

読み取った値には、どの DC に問い合わせたか、いつ読んだか、その DC の OS のビルド、対象の NC、属性の意味を記録しておきます。複製が終わっていない間は、同じ属性でも問い合わせた DC によって値が違うことがあるからです。意味が公開されていない属性や、読めなかった値は、推測で埋めずに「不明」として残します。

本章で使った観測点と、そこから分かることは次のとおりです。

- DC ごとの DB の形式：構成 NC の `nTDSDSA` オブジェクトの `msDS-JetDBPageSize`（[2.2.2節](#ch04-database-states-888d181)、[4.2.1節](#ch04-screen-verify-04-01-a-section)。AD LDS インスタンスでの同様の表示は[4.3.2節](#ch04-observe-adlds-32k)）
- 任意機能が有効かどうかと、有効にできる機能レベルに達しているか：`Get-ADOptionalFeature` の `EnabledScopes` と `RequiredForestMode`、フォレストの `ForestMode`（[2.3.3節](#ch04-enablement-prerequisites-483379f)、[4.3.1節](#ch04-screen-verify-04-02-section)。有効化と無効化拒否の実測は[4.6.2節](#ch04-observe-32k-enablement)）
- DB ファイルそのもののページサイズ：シャドウコピーの中の `ntds.dit` を `esentutl /mh` で読んだ `cbDbPage`（[2.4.2節](#ch04-irreversibility-and-recovery-7097514)、[4.4.1節](#ch04-screen-verify-04-03-a-section)。IFM 生成は[4.2.2節](#ch04-observe-ifm-create-full-32k)）
- 形式の違う DC どうしの複製が成功しているか：`repadmin /showrepl`（2.2.2節、4.3.1節）
- 非リンクの多値属性の上限：上限に達すると `LDAP_ADMIN_LIMIT_EXCEEDED`（PowerShell では管理制限またはページサイズ制限のメッセージ）が返ります。LDAP の検索件数や分割取得幅は、これとは別に `CN=Default Query Policy` の `lDAPAdminLimits` で管理されます（[3.1.3節](#ch04-page-size-limits-ad30490)、[2.1.3節](#ch04-observe-default-query-policy-limits)、[4.6.1節](#ch04-observe-multivalue-limit)）
- 有効化の前後の負荷やメモリー使用量：`Active Directory Diagnostics` のレポートと `\Process(lsass)\Private Bytes` カウンター（[2.5.2節](#ch04-migration-51fa14e)、[4.5.1節](#ch04-screen-verify-04-04-a-section)、[4.5.2節](#ch04-observe-ad-diagnostics-dcs)）

これら6つの観測点と読み取れる事実の対応は、[図4-15](#figure-04-database-32k-pages-15)のとおりです。

<a id="figure-04-database-32k-pages-15" name="figure-04-database-32k-pages-15"></a>

![図4-15 本章の観測点と読み取れること](../images/04-database-32k-pages-15.png)

**図4-15**　本章の観測点と読み取れること

[図4-15](#figure-04-database-32k-pages-15)のように、DC ごとの形式、任意機能の状態、DB ファイルのページサイズ、複製、属性値の上限、負荷の6つは、それぞれ別の観測点と値から確認します。ある観測点で確認できた結果が別の観測点の代わりになるわけではないため、知りたい事実に対応する確認先を使い分けます。

リモートサーバー管理ツール（RSAT）の ActiveDirectory モジュールを入れた管理端末（または書き込み可能 DC）上の PowerShell で、フォレスト機能レベル・任意機能の状態・全 DC の `msDS-JetDBPageSize` を並べて読み取る確認コマンドの例は次のとおりです。

```powershell
Get-ADForest | Select-Object Name, ForestMode
Get-ADOptionalFeature -Filter 'Name -like "*32k*"' |
  Select-Object Name, RequiredForestMode, EnabledScopes
$cfg = (Get-ADRootDSE).configurationNamingContext
Get-ADObject -LDAPFilter '(objectClass=nTDSDSA)' -SearchBase "CN=Sites,$cfg" -Properties msDS-JetDBPageSize |
  Select-Object DistinguishedName, msDS-JetDBPageSize
```

<a id="ch04-summary" name="ch04-summary"></a>

## まとめ

32KB データベースページは、ESE の保存規模を広げる更新であると同時に、バックアップと回復の互換性を不可逆的に変えるフォレスト全体の変更です。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 32KB ページで何の上限が広がり、LDAP の管理制限とはどう分かれるか | 1レコードに収める非リンク多値属性の上限（約1,200値→約3,200値[[1]](#ch04-ref-1)。[4.6.2節](#ch04-observe-32k-enablement)の実測でも 3,200件まで保存）や64ビット LID による拡張性が広がります。リンク値や LDAP の `MaxPageSize`・`MaxValRange` は別の仕組みのため変わりません | [2.1 ESE のページと 32KB ページの任意機能](#ch04-page-size-and-feature)、[3.1 8KB ページの制約と 32KB ページで変わること](#ch04-page-size-limits) |
| 同じ Windows Server 2025 の DC で DB 形式はどう見分けるか | 上書きアップグレードした DC の DB は 8k 形式（`msDS-JetDBPageSize` が `8192`）のまま残り、新規昇格した DC は 32k 対応形式（`32768`）で作成され 8k シミュレーションで動作します | [2.2 DB の 3つの状態と DC ごとの形式の確認方法](#ch04-database-states)、[4.2.1 上書きアップグレードの前後で msDS-JetDBPageSize を確認する](#ch04-screen-verify-04-01-a-section) |
| フォレスト全体で有効化するために何がそろっている必要があるか | RODC や他ドメインを含むフォレスト内の全 DC が Windows Server 2025 以降かつ 32k 対応 DB を持ち、全 DFL・FFL が 2025 で複製が健全である必要があります。有効状態は `EnabledScopes` で確認します | [2.3 有効化の前提条件](#ch04-enablement-prerequisites)、[4.3 機能レベルと任意機能の状態を確認する](#ch04-observe-enablement-prerequisites) |
| 有効化の不可逆性とバックアップ互換はどう管理するか | 有効化後は 8k シミュレーションへ戻せず、通常の DC 復元には 32k 形式のバックアップメディア（`esentutl /mh` の `cbDbPage` で確認）が必要です。有効化前の 8k メディアはフォレスト全体の回復時にしか使えません | [2.4 有効化の不可逆性とバックアップ、回復](#ch04-irreversibility-and-recovery)、[4.4 退避した DB のヘッダーを確認する](#ch04-observe-irreversibility-and-recovery) |
| 性能・互換性の確認と段階移行はどう進めるか | 既存 8k DB を直接変換する手順はないため、[2.5.1節](#ch04-migration-d7fc8d7)の6つの確認項目とメモリー・I/O 監視、32k 復元試験を経て、8k 形式の DC を新規昇格 DC へ段階的に置き換えてから有効化します | [2.5 有効化までの判断と移行の進め方](#ch04-migration)、[4.5 有効化までの診断と準備を確認する](#ch04-observe-migration) |

<a id="ch04-diagnosis-6b53d23" name="ch04-diagnosis-6b53d23"></a>
<a id="ch04-related" name="ch04-related"></a>

関係する章は次のとおりです。

- ESE が格納したデータとインデックスをページで管理する仕組み：[第3章](03-data-store.md#ch03-overview)
- AD LDS インスタンスにおける 32KB ページの対応：[第21章](21-ad-lds.md#ch21-overview)
- ドメイン機能レベルとフォレスト機能レベルの条件：[第23章](23-functional-levels.md#ch23-overview)
- DC を新しく昇格する際の条件と処理：[第24章](24-installation-promotion.md#ch24-overview)
- AD DS のバックアップとフォレスト回復の手順：[第27章](27-recovery-recycle-bin.md#ch27-overview)
- 32KB ページの有効化に至る段階移行手順：[第74章](74-windows-server-2025-migration.md#ch74-overview)

[第5章](05-dns-ad.md#ch05-overview)では、AD が DNS を使って DC とサービスを探索する仕組みを説明します（第II部では、名前解決・時刻同期・リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）などの通信基盤を扱います）。

<a id="ch04-references" name="ch04-references"></a>

## 参考資料

- [1] <a id="ch04-ref-1" name="ch04-ref-1"></a>Database 32k pages for Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/32k-pages-optional-feature
- [2] <a id="ch04-ref-2" name="ch04-ref-2"></a>AD DS functional levels。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/active-directory-functional-levels
- [3] <a id="ch04-ref-3" name="ch04-ref-3"></a>Long Value Columns。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/long-value-columns
- [4] <a id="ch04-ref-4" name="ch04-ref-4"></a>Extensible Storage Engine Files。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/extensible-storage-engine-files
- [5] <a id="ch04-ref-5" name="ch04-ref-5"></a>Windows Server Active Directory schema updates。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/schema-updates
- [6] <a id="ch04-ref-6" name="ch04-ref-6"></a>AD Forest Recovery - Perform the initial recovery。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-perform-initial-recovery
- [7] <a id="ch04-ref-7" name="ch04-ref-7"></a>Extensible Storage Engine。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/extensible-storage-engine
- [8] <a id="ch04-ref-8" name="ch04-ref-8"></a>Enable Database 32k pages optional feature in Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/enable-32k-pages-optional-feature
- [9] <a id="ch04-ref-9" name="ch04-ref-9"></a>Upgrade domain controllers to a newer version of Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/upgrade-domain-controllers
- [10] <a id="ch04-ref-10" name="ch04-ref-10"></a>Active Directory Domain Services maximum limits and scalability。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/active-directory-domain-services-maximum-limits
- [11] <a id="ch04-ref-11" name="ch04-ref-11"></a>Database Parameters（Extensible Storage Engine）。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/database-parameters
- [12] <a id="ch04-ref-12" name="ch04-ref-12"></a>How to troubleshoot high Lsass.exe CPU utilization on Active Directory Domain Controllers。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/troubleshoot-high-lsass.exe-cpu-utilization
- [13] <a id="ch04-ref-13" name="ch04-ref-13"></a>[MS-ADTS]: enableOptionalFeature。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/3177e885-8912-471b-8fa5-761cabd6b3ff

[前の章：第3章](03-data-store.md)｜[目次](../README.md#章一覧)｜[次の章：第5章](05-dns-ad.md)
