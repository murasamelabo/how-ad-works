# 操作マスターの仕組み

[前の章：第13章](13-sysvol-dfsr.md)｜[目次](../README.md#章一覧)｜[次の章：第15章](15-global-catalog.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。Windows Server 2025 の Active Directory Domain Services（AD DS）を主対象とし、Windows Server 2016・2019・2022 と共通する動作およびバージョンによる違いを扱います。

<a id="ch14-key-points" name="ch14-key-points"></a>

**この章のキーポイント**

- [操作マスター](../GLOSSARY.md#term-fsmo)は、[相対識別子](../GLOSSARY.md#term-rid)（RID）の発行や[スキーマ](../GLOSSARY.md#term-schema)変更など、[AD の複製](../GLOSSARY.md#term-ad-replication)（マルチマスター）では後から競合解決できない更新を処理する[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）を 1台に限る仕組みです。主要な 5つの役割のうち、2つは[フォレスト](../GLOSSARY.md#term-forest)ごと、3つは[ドメイン](../GLOSSARY.md#term-domain)ごとに置きます。
- 役割の所有者は対象の[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）にあるオブジェクトの `fSMORoleOwner` 属性に記録され、複製で伝わります。[Domain Name System](../GLOSSARY.md#term-dns)（DNS）用のアプリケーション NC にもそれぞれ[インフラストラクチャマスター](../GLOSSARY.md#term-infrastructure-master)の所有者が別に記録されます。
- 停止の影響は役割で異なります。[RID マスター](../GLOSSARY.md#term-rid-master)が停止しても、既存 DC は手元の RID 範囲が残る間はアカウントを作成できます。プライマリドメインコントローラー（[PDC](../GLOSSARY.md#term-pdc-emulator)）エミュレーターは認証確認や時刻の基準として常時使われるため、停止の影響がすぐに出ます。
- 役割の所有者が正常に引き渡せるときは転送を使います。所有者が復旧できず強制取得を選ぶ場合は、元の DC をそのままネットワークへ戻さない前提で計画します。

**目次**

- [1. 概要：操作マスターとは何か、操作マスターが解決する課題](#ch14-overview)
  - [1.1 操作マスターとは何か](#ch14-overview-fd67a2e)
  - [1.2 操作マスターが解決する課題](#ch14-overview-c8daf54)
  - [1.3 全体像](#ch14-overview-a6df7f6)
- [2. 基本：操作マスターを成り立たせる仕組み](#ch14-basics)
  - [2.1 操作マスターの範囲と 5つの役割](#ch14-fsmo-role-scope)
  - [2.2 役割の所有者の記録と見つけ方](#ch14-role-owner)
  - [2.3 フォレストの役割：スキーママスターとドメイン名前付けマスター](#ch14-forest-roles)
  - [2.4 RID マスター](#ch14-rid-master)
  - [2.5 PDC エミュレーター](#ch14-pdc-emulator)
  - [2.6 インフラストラクチャマスター](#ch14-infrastructure-master)
  - [2.7 役割の配置と可用性の設計](#ch14-role-placement)
  - [2.8 役割の転送と強制取得](#ch14-transfer-seizure)
  - [2.9 状態の確認に使う値とコマンド](#ch14-observations)
- [3. 詳細：機能レベル・回復と RID 空間の内部仕様](#ch14-details)
  - [3.1 機能レベル、Windows Server 2025、フォレストの回復](#ch14-functional-level-recovery)
  - [3.2 RID の異常な消費、上限の保護、RID 空間の拡張](#ch14-rid-master-da002ef)
  - [3.3 設定値・既定値・上限の一覧](#ch14-values)
- [4. 実機で確かめる：操作マスターの移動と RID 動作の確認](#ch14-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch14-ho-tools)
  - [4.2 管理ツールと PowerShell で操作マスターの所有者を確認して転送する](#ch14-ho-entry)
  - [4.3 RID マスターと DC ごとの RID プールを確認する](#ch14-observe-rid-master)
  - [4.4 ユーザー作成失敗時でも RID が消費され削除後も再利用されないことを確認する](#ch14-observe-rid-consume-no-reuse)
  - [4.5 強制取得の前後で所有者と RID プールを確認する](#ch14-observe-transfer-seizure)
  - [4.6 操作マスターに依存する処理の障害箇所を確認する](#ch14-diagnosis)
- [まとめ](#ch14-summary)
- [参考資料](#ch14-references)

<a id="ch14-overview" name="ch14-overview"></a>

## 1. 概要：操作マスターとは何か、操作マスターが解決する課題

<a id="ch14-overview-fd67a2e" name="ch14-overview-fd67a2e"></a>

### 1.1 操作マスターとは何か

AD DS の複製はマルチマスターであり、どの書き込み可能な DC でも変更を受け付けられます（[第11章](11-replication-model.md#ch11-overview)）。一方、スキーマの定義変更や RID の割り当てのように、2台の DC が別々に決めた結果を後から 1つにまとめられない処理もあり、そうした処理は 1台の DC に限定します。この処理を 1台の DC に限る仕組みが操作マスター（Flexible Single-Master Operations：FSMO）です[[1]](#ch14-ref-1)[[2]](#ch14-ref-2)。

操作マスターの主な特徴を次の表にまとめます[[1]](#ch14-ref-1)[[2]](#ch14-ref-2)[[3]](#ch14-ref-3)[[4]](#ch14-ref-4)。

| 特徴 | 内容 |
| --- | --- |
| 役割の単位 | フォレストに 1つずつの 2つの役割（[スキーママスター](../GLOSSARY.md#term-schema-master)、[ドメイン名前付けマスター](../GLOSSARY.md#term-domain-naming-master)）と、ドメインごとに 1つずつの 3つの役割（RID マスター、PDC エミュレーター、インフラストラクチャマスター）の計 5つの役割がある。さらに各アプリケーション NC にも独自のインフラストラクチャマスターがある |
| 所有者の記録 | 役割ごとに決まったオブジェクトの `fSMORoleOwner` 属性に、所有者の DC の NTDS Settings の識別名（[DN](../GLOSSARY.md#term-dn)）を記録し、その NC の複製でほかの DC へ伝える |
| 書き込み可能 DC 限定 | 役割を実行するにはディレクトリへ書き込む必要があるため、対象範囲の書き込み可能な DC だけが所有者になれる。[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）は役割を持てない |
| 明示的な引き渡し | 所有者が停止しても別の DC へ自動的には移らない。正常な引き渡しには転送、所有者が復旧不能な場合の最終手段には強制取得を使う |

操作マスターは対象の変更を 1台の DC に限定して競合を防ぎますが、すべての更新を 1台へ集約したり、障害時に役割を自動で引き継いだりはしません[[2]](#ch14-ref-2)[[3]](#ch14-ref-3)[[13]](#ch14-ref-13)。

| 保証すること | 保証しないこと |
| --- | --- |
| 対象となる変更や割り当ての受付先を 1台に限り、後から解決できない競合を起こさないこと | すべてのディレクトリ更新を 1台の DC へ集約すること（通常の更新や手元 RID からの作成は各 DC が行う） |
| 転送時に旧所有者と新所有者が協調して未複製の変更を引き継ぎ、二重所有を防ぐこと | 所有者の DC が停止したときに、役割をほかの DC へ自動で引き継ぐこと |
| 再起動や移動の後に対象 NC の受信複製（初期同期）を済ませてから役割を再開すること（PDC エミュレーターを除く） | `fSMORoleOwner` に所有者名が表示されているだけで、到達性や依存する処理の成功まで成り立つこと |

操作マスターの仕組みは、次の作業で必要になります。

- 運用：DC の計画保守や降格の前に役割を安全に転送する、パスワード変更直後の認証失敗やアカウント作成エラーの原因を切り分ける
- セキュリティ：スキーマ拡張や役割移動に必要な特権（Schema Admins・Enterprise Admins・Domain Admins）を分離し、強制取得後の旧所有者再接続による [セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）重複を防ぐ
- 移行と回復：Windows Server 2025 への更新や DC 置き換えで役割を移す、[フォレスト回復](../GLOSSARY.md#term-forest-recovery)時に役割の強制取得と未割り当て RID の引き上げを行う

<a id="ch14-overview-c8daf54" name="ch14-overview-c8daf54"></a>

### 1.2 操作マスターが解決する課題

分散した DC 群を運用する [AD DS](../GLOSSARY.md#term-ad-ds) では、次の2つの要件を同時に満たすことが求められます[[1]](#ch14-ref-1)[[13]](#ch14-ref-13)。

- 各地の書き込み可能な DC で日常の更新を止めずに受け付け、大規模な分散環境で高い可用性を保つこと
- スキーマの定義、ドメインの名前空間、アカウントの SID といったディレクトリ全体の整合を崩さないこと

単一マスター方式（Windows NT の PDC のようにすべての更新を1台に集約する方式）では、その1台の停止や回線断でドメイン全体の更新が止まり、分散運用の要件を満たせません[[1]](#ch14-ref-1)[[13]](#ch14-ref-13)。反対に、完全マルチマスター方式（すべての操作をどの DC でも受け付け、競合は後から解決する方式）では、2台の DC が同じ RID を別々のアカウントへ割り当てた場合、すでに [アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）へ書き込まれた SID の重複を後から元に戻せません[[1]](#ch14-ref-1)[[13]](#ch14-ref-13)。

操作マスターの仕組みでは、通常の属性更新はマルチマスターのまま維持しつつ、後から解決できない競合を生む処理だけを役割ごとに1台の DC へ限定することで、この2つの要件を両立します（[図14-1](#figure-14-operations-masters-03)）[[1]](#ch14-ref-1)[[2]](#ch14-ref-2)[[13]](#ch14-ref-13)。

<a id="figure-14-operations-masters-03" name="figure-14-operations-masters-03"></a>

![図14-1 後から解ける競合と解けない競合](../images/14-operations-masters-03.png)

**図14-1**　後から解ける競合と解けない競合

[図14-1](#figure-14-operations-masters-03)では、2台の DC が同じ属性を別々の値に書き換えただけであれば、複製の競合解決によって一方の値が採用され、他方は破棄されます。これに対して、2台の DC が同じ RID を別々のアカウントへ割り当ててしまうと、SID が重複し、破棄された側のアカウントを使って ACL に書き込んだ権限設定は元に戻せません。このような後から解決できない競合を防ぐため、対象の処理を行う DC を1台に限定します。

RODC はデータベースが読み取り専用のため、どの役割も持てません[[4]](#ch14-ref-4)。インフラストラクチャマスターは他ドメインへの参照を更新する役割であり、単一ドメインのフォレスト、全 DC が[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）のドメイン、または [Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin) が有効なフォレストでは他ドメインの参照の更新（ファントムの更新、[2.6.1節](#ch14-infrastructure-master-1088ccf)）が必要になりません[[2]](#ch14-ref-2)[[3]](#ch14-ref-3)[[7]](#ch14-ref-7)。

この方式では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 所有者の所在の共有と参照経路の食い違い | 全 DC が現在の所有者を知り、ディレクトリ属性と DNS の食い違いを見分けられること | `fSMORoleOwner` 属性の複製と、PDC 専用のサービス（[SRV](../GLOSSARY.md#term-srv)）レコード登録（[2.2節](#ch14-role-owner)） |
| フォレスト全体の構造変更の一貫性 | スキーマ定義やドメイン・アプリケーション NC の追加と削除で矛盾を起こさないこと | スキーママスターとドメイン名前付けマスターによる単一受付と `crossRef` の複製（[2.3節](#ch14-forest-roles)） |
| SID の一意性とアカウント作成の継続性の両立 | RID の重複を防ぎつつ、RID マスターが一時停止しても各 DC で作成を続けられること | RID マスターによる RID プールの事前割り当てと、ドメイン間移動の単一制御（[2.4節](#ch14-rid-master)） |
| パスワード変更直後の認証・時刻・管理の集約 | 複製遅延がある中でも認証やロックアウト、時刻、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）編集の整合を保つこと | PDC エミュレーターへの優先複製、不一致認証の中継、時刻階層、GPO 既定接続先の集約（[2.5節](#ch14-pdc-emulator)） |
| 他ドメイン参照の鮮度維持と GC 配置との両立 | 他ドメインのオブジェクト変更を非 GC の DC へ伝え、不要な構成では制約を外すこと | インフラストラクチャマスターによるファントム照合と、3つの例外条件（[2.6節](#ch14-infrastructure-master)） |
| 所有者への到達性確保と障害時の安全な引き継ぎ | 役割ごとの負荷と通信経路を満たし、計画移動や障害喪失時に二重所有を防ぐこと | 役割の配置と直接通信の設計、協調転送と強制取得、再起動・移動後の初期同期（[2.7節](#ch14-role-placement)、[2.8節](#ch14-transfer-seizure)） |

<a id="ch14-overview-a6df7f6" name="ch14-overview-a6df7f6"></a>

### 1.3 全体像

操作マスターの 5つの主要役割とアプリケーション NC の役割が、フォレスト・ドメイン・NC のどの範囲にいくつ置かれ、どこに所有者が記録されるかを[図14-2](#figure-14-operations-masters-01)に示します。

<a id="figure-14-operations-masters-01" name="figure-14-operations-masters-01"></a>

![図14-2 操作マスターの範囲と所有者の保存場所](../images/14-operations-masters-01.png)

**図14-2**　操作マスターの範囲と所有者の保存場所

[図14-2](#figure-14-operations-masters-01)のとおり、スキーママスターとドメイン名前付けマスターはフォレスト全体で共有されるスキーマ NC と構成 NC に記録されるため、フォレストに 1つずつ存在します。PDC エミュレーター・RID マスター・インフラストラクチャマスターの 3つの役割は各ドメイン NC に記録され、ドメイン A・ドメイン B のようにドメインごとに 1組ずつ置かれます。さらにアプリケーション NC には、これら 5つの役割とは別にそれぞれの NC 固有のインフラストラクチャマスターが記録されます。

<a id="ch14-basics" name="ch14-basics"></a>

## 2. 基本：操作マスターを成り立たせる仕組み

<a id="ch14-fsmo-role-scope" name="ch14-fsmo-role-scope"></a>

### 2.1 操作マスターの範囲と 5つの役割

操作マスターは、マルチマスターの複製の中で、一部の処理だけを 1台の DC に限る仕組みです。限られる処理は 5つの役割に分かれ、役割ごとに、フォレストで 1つか、ドメインごとに 1つかが決まっています。

<a id="ch14-fsmo-role-scope-56e5453" name="ch14-fsmo-role-scope-56e5453"></a>

#### 2.1.1 マルチマスターの中で 1台に限る処理

通常の AD DS の更新は、どの書き込み可能な DC でも受け付けられ、複製によってほかの DC に伝わります。2台の DC が同じ属性を同時に変更した場合は、複製の競合解決によって一方の値に決まり、他方は捨てられます[[13]](#ch14-ref-13)。しかし、2台の DC が同じ RID を別々のアカウントに割り当てた場合や、同じ名前のドメインを別々に追加した場合は、後から一方を捨てても、捨てた側に基づいてすでに行われた処理（ACL への SID の記録など）は元に戻りません。こうした処理では、競合を後から解くのではなく、1台の DC だけがその処理を行うようにして、競合そのものを起こしません。この責任を持つ仕組みが操作マスターで、従来の呼称では FSMO と呼ばれます[[1]](#ch14-ref-1)[[2]](#ch14-ref-2)。

操作マスターはすべての更新を集める「主 DC」ではありません。役割を持たない DC も、ユーザーの属性の変更やグループの編集といった通常の更新を受け付けます。新しいアカウントの作成も、その DC が RID マスターから受け取った RID の範囲を手元に持っていれば、RID マスターに問い合わせずに行えます（[2.4.1節](#ch14-rid-master-ef834cd)）。PDC エミュレーターを持たない DC も、書き込みを受け付けます[[13]](#ch14-ref-13)。

どの DC が役割を持つかはディレクトリの属性として記録され、ほかの DC は複製を通してそれを知ります（[2.2節](#ch14-role-owner)）。所有者の DC が停止しても、役割がほかの DC へ自動的に移ることはありません。役割が自動的に割り当てられるのは、新しいドメインの最初の DC を作るときと、所有者の DC を正常に降格するときだけで、それ以外の所有者の変更は管理者が転送または強制取得で行います[[3]](#ch14-ref-3)[[4]](#ch14-ref-4)。したがって、役割の可用性は、所有者の DC にほかの DC から到達できるか、役割を移す先として健全な DC を用意してあるか、複製が正常か、そして管理者がいつ役割を移すかで決まります。

<a id="ch14-fsmo-role-scope-47e1cfe" name="ch14-fsmo-role-scope-47e1cfe"></a>

#### 2.1.2 5つの役割とアプリケーション NC の役割

| 役割 | 範囲 | 主な責任 | 停止の影響 |
|---|---|---|---|
| Schema master | フォレストに1つ | スキーマの定義の追加・変更を受け付ける | 新しい定義の追加・変更ができない |
| Domain naming master | フォレストに1つ | ドメインとアプリケーション NC の追加・削除 | ドメインやアプリケーション NC の追加・削除と、それを伴う準備や降格が失敗する |
| RID master | ドメインごと | 各 DC へ RID の範囲（RID プール）を割り当てる | DC が手元の範囲を使い切ると、新しい SID を発行できなくなる |
| PDC emulator | ドメインごと | パスワード変更の優先的な受け取り、認証失敗時の確認、ロックアウト、時刻の基準、管理ツールの既定の接続先 | パスワード変更の直後の認証、ロックアウト、時刻、管理などに影響する |
| Infrastructure master | ドメインごと | 条件により、他ドメインのオブジェクトへの参照を更新する | GC でない DC で、他ドメインの参照の追随が遅れる |

ドメインが 1つのフォレストには 5つの役割があり、ドメインを追加するたびに、ドメインごとの 3つの役割がそのドメインに加わります。ただし、所有者を記録する場所はこの 5種類だけではありません。アプリケーション NC（指定した DC だけに複製するパーティション）にも、それぞれインフラストラクチャマスターの所有者が記録され、DNS のゾーンを格納する DomainDnsZones と ForestDnsZones がその例です[[2]](#ch14-ref-2)。これらの所有者は `netdom query fsmo` のような 5つの役割の一覧には現れませんが、使われる処理があります。たとえば `adprep /rodcprep` は DNS のアプリケーション NC のインフラストラクチャマスターを対象にし[[2]](#ch14-ref-2)、DC の降格は、DNS のアプリケーション NC のインフラストラクチャマスターに到達できないと失敗することがあります[[3]](#ch14-ref-3)。5つの役割が健全に見えても、アプリケーション NC の所有者が削除済みの DC を指していれば、こうした処理が失敗します。

役割を持つ DC は、RID の範囲の割り当てやスキーマの変更のように、自分でディレクトリに変更を書き込む必要があります。RODC のデータベースは読み取り専用で、RODC 自身は変更を受け付けないので、RODC はどの役割も持てません[[4]](#ch14-ref-4)。一方、RODC は GC にはなれます（[第15章](15-global-catalog.md#ch15-replicas-and-pas)）。GC が持つ他ドメインの部分[レプリカ](../GLOSSARY.md#term-replica)は、複製で受け取るだけの読み取り専用のデータであり、GC として動くには、その DC 自身が変更を起こす必要はないからです。役割を持てるのは、フォレストの役割ならそのフォレストの書き込み可能な DC、ドメインの役割ならそのドメインの書き込み可能な DC に限られます。これは技術的に置ける範囲の話であり、どこに置くのがよいかという配置の推奨（[2.7.1節](#ch14-role-placement-594e4cc)）とは別です。

<a id="ch14-observe-all-nc-infra-owners" name="ch14-observe-all-nc-infra-owners"></a>

#### 2.1.3 全 crossRef と各 NC の Infrastructure 所有者の表示

`CN=Partitions` の `crossRef` 一覧と、親ドメイン・子ドメインおよび各 DNS アプリケーション NC にある `CN=Infrastructure` の `fSMORoleOwner` は、DC またはリモートサーバー管理ツール（RSAT）を導入した管理端末の PowerShell から通常の読み取り権限で一覧できます（[2.2.1節](#ch14-role-owner-ec3f212)）。

```powershell
$cfg = (Get-ADRootDSE -Server dc01).configurationNamingContext
Get-ADObject -Server dc01 -SearchBase "CN=Partitions,$cfg" `
    -Filter 'objectClass -eq "crossRef"' -Properties nCName, systemFlags |
    Format-Table nCName, systemFlags -AutoSize
@(
    @('DC=ad,DC=example,DC=com', 'dc01'),
    @('DC=DomainDnsZones,DC=ad,DC=example,DC=com', 'dc01'),
    @('DC=ForestDnsZones,DC=ad,DC=example,DC=com', 'dc01'),
    @('DC=eu,DC=ad,DC=example,DC=com', 'eu-dc01.eu.ad.example.com'),
    @('DC=DomainDnsZones,DC=eu,DC=ad,DC=example,DC=com', 'eu-dc01.eu.ad.example.com')
) | ForEach-Object {
    $nc, $srv = $_
    $o = Get-ADObject "CN=Infrastructure,$nc" -Properties fSMORoleOwner -Server $srv
    [pscustomobject]@{ NC = $nc; Owner = ($o.fSMORoleOwner -split ',')[1] }
} | Format-Table -AutoSize
```

<a id="ch14-screen-verify-13-08" name="ch14-screen-verify-13-08"></a>

![画面14-1 全 crossRef と親・子ドメインおよび DNS アプリ NC の Infrastructure 所有者一覧](../images/captures/VERIFY-14-08.png)

**画面14-1**　全 crossRef と親・子ドメインおよび DNS アプリ NC の Infrastructure 所有者一覧

`CN=Partitions` には、構成・スキーマ・親子の両ドメイン・3つの DNS アプリケーション NC の計 7件の `crossRef` が登録されています。通常の 5つの役割の一覧には現れない DNS アプリケーション NC（親ドメインと子ドメインの `DomainDnsZones`、およびフォレスト共通の `ForestDnsZones`）にも、それぞれ独立した `CN=Infrastructure` と `fSMORoleOwner` があります。[画面14-1](#ch14-screen-verify-13-08)では、親ドメイン側の 3 NC を親ドメインの DC（画面の `DC01`）、子ドメイン側の 2 NC を子ドメインの DC（画面の `EMEA-DC01`）が所有しています。

<a id="ch14-observe-rodc-no-fsmo-roles" name="ch14-observe-rodc-no-fsmo-roles"></a>

#### 2.1.4 RODC が役割を持たない構成の表示

RODC が読み取り専用であり操作マスター役割を持たない構成は、DC または RSAT を導入した管理端末の PowerShell で `Get-ADDomainController` を実行して `IsReadOnly` と `OperationMasterRoles` を参照すると表示されます。

```powershell
Get-ADDomainController -Identity rodc01 |
    Select-Object HostName, IsReadOnly, OperationMasterRoles, Site | Format-List
```

<a id="ch14-screen-verify-13-13" name="ch14-screen-verify-13-13"></a>

![画面14-2 RODC の IsReadOnly=True と空の OperationMasterRoles](../images/captures/VERIFY-14-13.png)

**画面14-2**　RODC の IsReadOnly=True と空の OperationMasterRoles

[画面14-2](#ch14-screen-verify-13-13)では、RODC（画面の `RODC01`、サイト `Osaka`）の `IsReadOnly` が `True` であり、`OperationMasterRoles` が空（`{}`）になっています。RODC は自身のデータベースへ変更を書き込めないため、いずれの操作マスターの役割の引き継ぎ候補にも選べません。

さらに詳しく：[3.1 機能レベル、Windows Server 2025、フォレストの回復](#ch14-functional-level-recovery)、[3.3 設定値・既定値・上限の一覧](#ch14-values)

<a id="ch14-role-owner" name="ch14-role-owner"></a>

### 2.2 役割の所有者の記録と見つけ方

どの DC が役割を持つかは、ディレクトリの属性として記録され、複製でほかの DC に伝わります。記録は役割ごとに決まったオブジェクトにあり、読む経路や問い合わせ先の DC によって、表示が食い違うことがあります。

<a id="ch14-role-owner-ec3f212" name="ch14-role-owner-ec3f212"></a>

#### 2.2.1 所有者を記録する fSMORoleOwner 属性

どの DC が役割を持つかは、役割ごとに決まったオブジェクトの `fSMORoleOwner` 属性に記録されます。値は、所有者の DC の NTDS Settings オブジェクト（構成 NC のサイトの下にある、DC のディレクトリサービスを表すオブジェクト）の DN です。ドメイン NC にある DC のコンピューターオブジェクトの DN でも、IP アドレスでもありません。どの DC が所有者かは、この DN の中のサーバー名（`CN=DC01,CN=Servers,…` の部分）でわかります[[1]](#ch14-ref-1)[[3]](#ch14-ref-3)。

`fSMORoleOwner` 属性が指す先と、その DN の組み立てを[図14-3](#figure-14-operations-masters-04)に示します。

<a id="figure-14-operations-masters-04" name="figure-14-operations-masters-04"></a>

![図14-3 所有者の値が指す NTDS Settings](../images/14-operations-masters-04.png)

**図14-3**　所有者の値が指す NTDS Settings

[図14-3](#figure-14-operations-masters-04)のとおり、役割を表すオブジェクトの `fSMORoleOwner` 属性が指す先は、ドメイン NC にある DC のコンピューターオブジェクトではなく、構成 NC のサイト配下（`CN=Servers` の `CN=DC01`）にある NTDS Settings オブジェクトです。その DN は NTDS Settings から親をさかのぼって構成 NC へ向かう並びになり、所有者となる DC のサーバー名は `CN=DC01` の部分に現れます。

次の表は、役割ごとに `fSMORoleOwner` を持つオブジェクトの場所です。フォレストの役割はスキーマ NC と構成 NC に、ドメインの役割はドメイン NC に、アプリケーション NC の役割はそのアプリケーション NC に記録されるので、所有者の情報はそれぞれの NC の複製で伝わります。

| 役割 | 所有者属性を持つオブジェクト |
|---|---|
| Schema master | スキーマ NC のルート |
| Domain naming master | 構成 NC の Partitions コンテナー |
| RID master | ドメイン NC の `CN=RID Manager$,CN=System,...` |
| PDC emulator | ドメイン NC のルート |
| Domain infrastructure master | ドメイン NC の `CN=Infrastructure,...` |
| Application infrastructure master | 該当アプリケーション NC の Infrastructure |

<a id="ch14-observe-role-owner" name="ch14-observe-role-owner"></a>
<a id="ch14-screen-verify-13-01-section" name="ch14-screen-verify-13-01-section"></a>
<a id="ch14-observe-all-five-fsmo-owners" name="ch14-observe-all-five-fsmo-owners"></a>

#### 2.2.2 7か所の fSMORoleOwner の表示

主要な 5つの役割に加えて `DomainDnsZones` と `ForestDnsZones` の 2つのアプリケーション NC を合わせた計 7か所のオブジェクトからは、PowerShell で `fSMORoleOwner` 属性を直接読み取れます。

```powershell
$r = Get-ADRootDSE -Server dc01
$dom = $r.defaultNamingContext
$cfg = $r.configurationNamingContext
$targets = @(
    $r.schemaNamingContext,
    "CN=Partitions,$cfg",
    "CN=RID Manager`$,CN=System,$dom",
    $dom,
    "CN=Infrastructure,$dom",
    "CN=Infrastructure,DC=DomainDnsZones,$dom",
    "CN=Infrastructure,DC=ForestDnsZones,$dom"
)
foreach ($dn in $targets) {
    Get-ADObject -Identity $dn -Server dc01 -Properties fSMORoleOwner |
        Select-Object DistinguishedName, fSMORoleOwner
}

# 画面14-4：構成 NC ルート（CN=Configuration）自体には fSMORoleOwner が入らないことの比較
@($dom, $cfg, $r.schemaNamingContext, "CN=Infrastructure,$dom", "CN=RID Manager`$,CN=System,$dom") |
    ForEach-Object {
        $o = Get-ADObject -Identity $_ -Server dc01 -Properties fSMORoleOwner
        [pscustomobject]@{
            Target = ($_ -split ',')[0]
            Owner  = ($o.fSMORoleOwner -split ',')[1]
        }
    } | Format-Table -AutoSize
```

<a id="ch14-screen-verify-13-01" name="ch14-screen-verify-13-01"></a>

![画面14-3 7か所の fSMORoleOwner を読む](../images/captures/VERIFY-14-01.png)

**画面14-3**　7か所の fSMORoleOwner を読む

<a id="ch14-screen-verify-13-11" name="ch14-screen-verify-13-11"></a>

![画面14-4 ドメイン・構成・スキーマ・Infrastructure・RID Manager 各オブジェクトの fSMORoleOwner](../images/captures/VERIFY-14-11.png)

**画面14-4**　ドメイン・構成・スキーマ・Infrastructure・RID Manager 各オブジェクトの fSMORoleOwner

7つのオブジェクトの DN を順に `Get-ADObject -Properties fSMORoleOwner` で確認すると、[画面14-3](#ch14-screen-verify-13-01)のように表示されます。対象は、スキーマ NC のルート（`CN=Schema,CN=Configuration,…`）、`CN=Partitions`、`CN=RID Manager$,CN=System,…`、ドメイン NC のルート、ドメインの `CN=Infrastructure`、`DomainDnsZones` と `ForestDnsZones` の `CN=Infrastructure` です。7つの `fSMORoleOwner` はいずれも `CN=NTDS Settings,CN=DC01,CN=Servers,CN=Default-First-Site-Name,CN=Sites,…` を指しており、すべての所有者が `DC01` であることと、値が NTDS Settings の DN であることがわかります。最後の 2つはアプリケーション NC の所有者で、5つの役割を表示するツールには現れないため（[画面14-5](#ch14-screen-verify-13-02)）、このように直接照会します。[画面14-4](#ch14-screen-verify-13-11)のように構成 NC のルート（`CN=Configuration`）自体に対して `fSMORoleOwner` を照会すると `Owner` が空欄になります。ドメイン名前付けマスターの所有者は構成 NC のルートではなく `CN=Partitions,CN=Configuration,…` に格納されているためです。

<a id="ch14-role-owner-5d971a4" name="ch14-role-owner-5d971a4"></a>

#### 2.2.3 所有者を読む経路と表示が食い違う理由

`fSMORoleOwner` もほかの属性と同じく複製で伝わるため、最近の変更を受け取る前の DC に問い合わせると古い所有者が返ります。役割を転送した直後や複製が滞っている DC を参照した場合がこれに当たります。さらに、属性が正しい DC を指していても、役割の処理が成功するには、対象の DC が稼働し、初期同期（[2.8.2節](#ch14-transfer-seizure-5b49e5c)）を終え、ほかの DC からリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）で到達できる状態が必要です。いずれかが欠けると、所有者の表示は正しくても役割に依存する処理が失敗するため、1つのツールの表示だけでなく、複数の DC の属性、DNS の SRV レコード、実際の処理の成否を突き合わせてください。

クライアントやアプリケーションが PDC エミュレーターを探すときは、ディレクトリの属性ではなく、DNS の `_ldap._tcp.pdc._msdcs.<DNSドメイン名>` という SRV レコードを名前解決で取得するのが一般的です。このレコードは、PDC エミュレーターを持つ DC の [Netlogon サービス](../GLOSSARY.md#term-netlogon)が DNS に登録するもので（[第5章 2.4.1節](05-dns-ad.md#ch05-netlogon-registration-d067b04)）、`fSMORoleOwner` とは別の経路で更新されます。そのため、属性は新しい所有者を指しているのに DNS には古い PDC のレコードが残っている、という状態と、DNS は正しいのに問い合わせた DC の属性がまだ複製されていない、という状態が別々に起こり得ます。前者は DNS の登録を、後者は複製を直す必要があるので、名前の表示だけで判断せず、属性、DNS の登録、実際の通信のどこが食い違っているかを確かめてください。

PDC エミュレーターの所有者が、ディレクトリの属性と DNS の 2つの経路で伝わる構造を[図14-4](#figure-14-operations-masters-05)に示します。

<a id="figure-14-operations-masters-05" name="figure-14-operations-masters-05"></a>

![図14-4 PDC エミュレーターの所有者を伝える2つの経路](../images/14-operations-masters-05.png)

**図14-4**　PDC エミュレーターの所有者を伝える2つの経路

[図14-4](#figure-14-operations-masters-05)では、PDC エミュレーターを新しい DC へ移すと、所有者情報が 2つの独立した経路で広まります。一方はディレクトリ複製の経路で、書き換えられた `fSMORoleOwner` がほかの DC へ複製され、管理ツールは問い合わせ先 DC が持つその値を表示します。もう一方は DNS の経路で、新しい所有者の Netlogon サービスが登録した SRV レコードをクライアントが参照して PDC エミュレーターを探します。2つの経路は別々に更新されるため、一方が更新済みでももう一方に古い所有者が残る食い違いが生じます。

<a id="ch14-screen-verify-13-02-section" name="ch14-screen-verify-13-02-section"></a>
<a id="ch14-observe-netdom-query-fsmo" name="ch14-observe-netdom-query-fsmo"></a>

#### 2.2.4 管理ツールごとの所有者表示

5つの役割の所有者は、`netdom`、PowerShell コマンドレット、`dcdiag` の各経路で照会でき、ツールによって表示形式が異なります。

```powershell
netdom query fsmo
Get-ADForest -Server 'dc01' | Select-Object SchemaMaster, DomainNamingMaster
Get-ADDomain -Server 'dc01' | Select-Object PDCEmulator, RIDMaster, InfrastructureMaster
dcdiag /test:knowsofroleholders /v /s:dc01 | Select-String 'Role |passed test'
```

<a id="ch14-screen-verify-13-02" name="ch14-screen-verify-13-02"></a>

![画面14-5 netdom、コマンドレット、dcdiag で役割の所有者を読み比べる](../images/captures/VERIFY-14-02.png)

**画面14-5**　netdom、コマンドレット、dcdiag で役割の所有者を読み比べる

<a id="ch14-screen-verify-13-20" name="ch14-screen-verify-13-20"></a>

![画面14-6 netdom query fsmo の出力](../images/captures/VERIFY-14-20.png)

**画面14-6**　netdom query fsmo の出力

役割の所有者はいくつかの経路で確認できます。[画面14-5](#ch14-screen-verify-13-02)は、`netdom query fsmo`、`Get-ADForest`、`Get-ADDomain`、`dcdiag /test:knowsofroleholders /v` を続けて実行した結果で、`dcdiag` と `Get-ADDomain` は `DC02` に向けても実行しています（`dcdiag` の出力は `Select-String` で役割の行に絞っています）。また、[画面14-6](#ch14-screen-verify-13-20)は `netdom query fsmo` の出力です。5つの役割は、どの経路で確認しても `DC01` を指しています。表記は経路によって異なり、`netdom` とコマンドレットは所有者を DNS ホスト名で示しますが、`dcdiag` は `CN=NTDS Settings,CN=DC01,CN=Servers,…` という NTDS Settings の DN で示し、役割の名前も `Schema Owner`、`Domain Owner`、`PDC Owner`、`Rid Owner`、`Infrastructure Update Owner` となります。一方、アプリケーション NC のインフラストラクチャマスターはどの出力にも現れません。転送の直後には、問い合わせ先の DC によって結果が分かれることがあります（[4.6.2節](#ch14-diagnosis-45f122b)）。

さらに詳しく：[3.1 機能レベル、Windows Server 2025、フォレストの回復](#ch14-functional-level-recovery)

<a id="ch14-forest-roles" name="ch14-forest-roles"></a>

### 2.3 フォレストの役割：スキーママスターとドメイン名前付けマスター

フォレストに 1つずつある 2つの役割は、どちらもフォレスト全体の構造を変える、まれな操作を処理します。普段の認証や更新では使われないので、所有者の DC が止まっていても気づきにくいです。

<a id="ch14-forest-roles-4fa0b96" name="ch14-forest-roles-4fa0b96"></a>

#### 2.3.1 スキーママスターの処理

スキーママスターは、フォレストで共通のスキーマ（[第2章](02-schema.md#ch02-schema-purpose)）を変更する更新を受け付ける唯一の DC です。製品がクラスや属性を追加すると、その定義はスキーママスターで書き込まれ、スキーマ NC の複製によってフォレストのすべての DC に届きます[[2]](#ch14-ref-2)[[13]](#ch14-ref-13)。スキーママスターが扱うのは定義の変更だけで、ユーザーが新しい属性に値を入れる操作は、ほかの属性と同じく、どの書き込み可能な DC でも行えます。

スキーマの変更が受け付けられるには、要求者に Schema Admins などの権限があること、追加する定義の識別子や名前が既存の定義と重ならないこと、構文やクラスの継承関係が正しいこと、既存の定義に許される変更の範囲内であることが必要で、これらは[第2章](02-schema.md#ch02-validation)で説明しました。新しいバージョンのスキーマの更新ファイルがインストールメディアにあっても、それだけではフォレストのスキーマは変わりません。スキーマが変わるのは、新しいバージョンの Windows Server のためのフォレストの準備（Adprep のフォレスト準備）、Exchange などの製品のスキーマ拡張、組織が独自に加える拡張のどれかを、スキーママスターに対して実行したときです。フォレストのスキーマのバージョンは、スキーマ NC の `objectVersion` で確かめます（[第2章 3.1節](02-schema.md#ch02-update-and-cache)）。

ほかの DC がスキーママスターに問い合わせるのは、スキーマを変更するときだけです[[13]](#ch14-ref-13)。そのため、スキーママスターが停止しても、認証や通常の属性の変更は影響を受けず、スキーマを変更する予定がなければ停止に気づかないこともあります。しかし、停止に気づかないまま製品を導入したり DC を新しいバージョンへ更新したりすると、その時点でスキーマを拡張できず、作業が止まります。スキーママスターの DC についても、バックアップ、役割を移す先の DC、復旧にかかる時間を、スキーマの変更の予定に合わせて用意しておく必要があります。

Windows Server 2025 のスキーマ更新は Sch89–Sch91 で、適用するとスキーマ NC の `objectVersion` は 91 になります（第2章 3.1節）。ただし、スキーマが 91 になったことは、DC の OS が 2025 になったこと、機能レベルが 2025 になったこと、[32KB ページ](../GLOSSARY.md#term-32kb-pages)の任意機能が有効になったこととは別の状態です。スキーママスターの DC を 2025 にしても、ほかの DC のデータベースの形式や、フォレストで使える機能は、それだけでは変わりません[[8]](#ch14-ref-8)[[9]](#ch14-ref-9)。

<a id="ch14-forest-roles-700e469" name="ch14-forest-roles-700e469"></a>

#### 2.3.2 ドメイン名前付けマスターとパーティションの登録

ドメイン名前付けマスターは、フォレストにドメインやアプリケーション NC を追加・削除する操作を受け付け、同じ名前のドメインが二重に作られないようにします[[2]](#ch14-ref-2)[[14]](#ch14-ref-14)。子ドメインや新しいツリーを作るときは、新しい DC の上にデータベースを作るだけでは済まず、フォレストのほかの DC がその NC の存在を知るための登録が要ります。その登録を受け付けるのがこの役割です。

登録の実体は、構成 NC の `CN=Partitions` の下に作る crossRef オブジェクトです。crossRef は、NC の DN（`nCName`）、DNS 名（`dnsRoot`）、その NC のレプリカを持つ DC の情報などを持ち、構成 NC の複製によってフォレストのすべての DC に届きます。ドメインを作る場合は、これに加えて、[信頼関係](../GLOSSARY.md#term-ad-trust)、DNS の登録、ドメインの SID の決定、最初の DC へのドメインの 3つの役割の割り当て[[3]](#ch14-ref-3)も行われます。crossRef がまだ届いていない DC から見ると新しいドメインは存在しないので、作成の直後は、DC によって名前空間の見え方が違うことがあります[[1]](#ch14-ref-1)[[2]](#ch14-ref-2)。

ドメインの追加時に crossRef が登録され、フォレスト全体へ伝わる流れを[図14-5](#figure-14-operations-masters-06)に示します。

<a id="figure-14-operations-masters-06" name="figure-14-operations-masters-06"></a>

![図14-5 ドメインの追加と crossRef の登録](../images/14-operations-masters-06.png)

**図14-5**　ドメインの追加と crossRef の登録

[図14-5](#figure-14-operations-masters-06)の流れでは、新しいドメインの最初の DC がドメイン名前付けマスターへ登録を求めると（1）、ドメイン名前付けマスターが構成 NC の `CN=Partitions` 配下に crossRef を作成します。作られた crossRef は構成 NC の複製によってフォレスト内のほかの DC へ伝わり（2）、複製を受け取った DC から新しいドメインを認識できるようになります。まだ届いていない DC からは新しいドメインが見えません。あわせて、信頼関係の作成、DNS 登録、ドメイン SID の決定、最初の DC へのドメイン 3つの役割の割り当てもこの過程で行われます。

アプリケーション NC を追加・削除するときにも、この役割が必要になります。DNS サーバーを DNS のアプリケーション NC に参加させるときのように、既存のアプリケーション NC のレプリカを DC に追加する場合も、DC はドメイン名前付けマスターに接続します[[13]](#ch14-ref-13)。一方、アプリケーション NC には、それぞれ別にインフラストラクチャマスターの所有者がいます（[2.1.2節](#ch14-fsmo-role-scope-47e1cfe)）。そのため、アプリケーション NC の削除や DC の降格は、ドメイン名前付けマスターが健全でも、DNS のアプリケーション NC のインフラストラクチャマスターが削除済みの DC を指していると失敗することがあります[[3]](#ch14-ref-3)。

同じ DC にドメイン名前付けマスターと GC を置く構成は今もありますが、配置の選択であって、技術的な必要条件ではありません[[2]](#ch14-ref-2)。

<a id="ch14-forest-roles-f1fecc5" name="ch14-forest-roles-f1fecc5"></a>

#### 2.3.3 ドメイン名の変更との関係

[ドメイン名の変更](../GLOSSARY.md#term-domain-rename)（[第28章](28-domain-rename.md#ch28-rendom-phases)）でも、ドメイン名前付けマスターが中心になり、新しい名前どうしの整合と、各 DC への指示の伝達を担います。名前の変更は DNS 名の文字列を置き換えるだけの処理ではありません[[1]](#ch14-ref-1)。

Windows Server 2025 での AD DS 単体のドメイン名変更のサポート状況は明示されておらず、現行の Microsoft のアプリケーションはドメイン名の変更に対応しません（[第28章](28-domain-rename.md#ch28-support-boundary)）。名前を変えると、Exchange などの依存アプリケーション、証明書、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）、[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）、DNS、ドメインに参加している端末、GPO、回復計画のすべてに影響が及びます。

さらに詳しく：[3.1 機能レベル、Windows Server 2025、フォレストの回復](#ch14-functional-level-recovery)

<a id="ch14-rid-master" name="ch14-rid-master"></a>

### 2.4 RID マスター

RID マスターは、ドメイン単位の 3つの役割の 1つであり、ドメインの中で SID が重複しないよう各 DC へ重複しない RID の範囲を払い出します。5つの役割の中で最も多くの属性と数値が関わります。

<a id="ch14-rid-master-ef834cd" name="ch14-rid-master-ef834cd"></a>

#### 2.4.1 RID と SID の一意性

ユーザー、コンピューター、セキュリティグループなどには SID（[第36章](36-security-identifiers.md#ch36-rid-allocation)）が必要です。ドメインのアカウントの SID は、ドメインのすべてのアカウントに共通のドメイン SID と、アカウントごとに違う RID（相対識別子）を組み合わせたものです[[13]](#ch14-ref-13)。RID が重複すれば SID も重複するので、RID はドメインの中で一意でなければなりません。しかし、アカウントを作るたびに RID マスターに問い合わせる方式では、RID マスターが止まった時点でどの DC もアカウントを作れなくなります。そこで RID マスターは、重複しない範囲（RID プール）をまとめて各書き込み可能な DC に割り当て、DC はその範囲から自分で RID を使います。

各 DC は、いま使っている範囲（active）と、それを使い切ったときのための次の範囲（standby）を持ちます[[2]](#ch14-ref-2)。次の範囲は使用中の範囲を使い切る前に RID マスターへ要求され、割り当てられた範囲は AD の複製を通して DC に届きます[[13]](#ch14-ref-13)。Microsoft Learn のトラブルシューティング資料（KB816099）は、次の範囲を要求する時点を範囲の 80% を使った時点としています[[25]](#ch14-ref-25)。[4.3.2節](#ch14-observe-rid-request)の例（既定の 500個の範囲を持つ Windows Server 2025 DC）では、残りが半分を下回った直後に要求と割り当て完了が記録されています。手元に十分な範囲や確保済みの次の範囲があれば、RID マスターが短時間止まっていてもアカウントの作成は続けられます（[4.6.3節](#ch14-diagnosis-0ba1016)の[画面14-21b](#ch14-screen-verify-13-06-b)）。逆に、手元の範囲を使い切り、RID マスターから新しい範囲も得られなければ、その DC では新しい SID が必要な作成が失敗します[[6]](#ch14-ref-6)。

アカウント作成時に RID を払い出す動きと、次の範囲を RID マスターから補充する流れを[図14-6](#figure-14-operations-masters-07)に示します。

<a id="figure-14-operations-masters-07" name="figure-14-operations-masters-07"></a>

![図14-6 RID の範囲が DC に渡る流れ](../images/14-operations-masters-07.png)

**図14-6**　RID の範囲が DC に渡る流れ

[図14-6](#figure-14-operations-masters-07)のように、アカウントを作成する際（1）には、要求を受けた書き込み可能 DC が手元の使用中の範囲から RID を割り当てるため、RID マスターへの通信は発生しません。使用中の範囲の残りが減ってくると、DC は RID マスターへ次の範囲を要求し（2）、割り当てられた範囲が AD の複製を経由して戻ってきます（3）。対象の DC に新しい範囲が届いたかどうかは、`rIDAllocationPool` の値を使用中の範囲と比べることで確認できます（[2.4.2節](#ch14-rid-master-1597eaf)）。

アカウントを削除しても、その RID は再利用されません。削除したアカウントの SID はファイルやディレクトリの ACL にそのまま残っていることがあり、同じ SID を別の新しいアカウントに発行すると、その新しいアカウントが前のアカウントの権限を引き継いでしまうからです。そのため一度発行した RID は二度と使われず、ドメインで発行できる RID の総数には上限があります（[3.2節](#ch14-rid-master-da002ef)）。RID の一意性が崩れればアクセス制御が崩れ、RID を無駄に使えばドメインが使える RID を早く使い切ります。

<a id="ch14-rid-master-1597eaf" name="ch14-rid-master-1597eaf"></a>

#### 2.4.2 RID プールの属性と割り当て

RID の割り当ての状態は、ドメインに 1つある `CN=RID Manager$,CN=System,<ドメイン>` オブジェクトと、各 DC のコンピューターオブジェクトの下にある `CN=RID Set` オブジェクトの属性に表れます。主な属性と、それぞれが表す意味は次のとおりです。

| 情報 | 主な場所 | 意味 |
|---|---|---|
| `rIDAvailablePool` | RID Manager | ドメインで、まだどの DC にも割り当てていない RID の範囲 |
| `rIDAllocationPool` | 各 DC の RID Set | 使用中の範囲を使い切ったときのために先に受け取った、次の範囲 |
| `rIDPreviousAllocationPool` | 各 DC の RID Set | DC が RID を発行している使用中の範囲（複製されない） |
| `rIDNextRID` | 各 DC の RID Set | 使用中の範囲の中で、発行がどこまで進んだかを示す値（複製されない）。[4.3.2節](#ch14-observe-rid-request)の例では、直前に発行した RID と一致しています。 |
| `rIDSetReferences` | DC のコンピューターオブジェクト | その DC の RID Set へのリンク |
| `msDS-RIDPoolAllocationEnabled` | RID Manager | 範囲の割り当ての停止（[3.2節](#ch14-rid-master-da002ef)の上限の保護）に関係する |

範囲を表す属性は、範囲の始まりと終わりを表す 2つの 32ビット整数を、1つの 8バイトの値にまとめて持ちます。始まりは下位の 4バイト、終わりは上位の 4バイトに入ります[[15]](#ch14-ref-15)[[16]](#ch14-ref-16)。汎用ツールでは 10進数の大きな整数として表示されますが、その数は残りの RID の数でも、次に使う RID でもありません。`dcdiag /test:ridmanager` で範囲として表示するか、上位と下位に分けて確認してください（[画面14-17](#ch14-screen-verify-13-03)）。`rIDPreviousAllocationPool` と `rIDNextRID` は、スキーマ定義の `systemFlags` に複製しないことを示す 0x1 が付いた属性です（[第2章 2.3節](02-schema.md#ch02-index-and-replication)）[[16]](#ch14-ref-16)[[20]](#ch14-ref-20)。値は照会した DC の状態だけを示すため、DC ごとに問い合わせてください。

RID の範囲を保持する 8バイトの整数が、どのように開始値と終了値へ分かれるかを[図14-7](#figure-14-operations-masters-08)に示します。

<a id="figure-14-operations-masters-08" name="figure-14-operations-masters-08"></a>

![図14-7 RID の範囲を表す 8バイトの値](../images/14-operations-masters-08.png)

**図14-7**　RID の範囲を表す 8バイトの値

[図14-7](#figure-14-operations-masters-08)では、DC の `rIDAllocationPool` とドメインの未割り当て範囲を表す `rIDAvailablePool` のそれぞれについて、[4.3.1節](#ch14-screen-verify-13-03-section)の[画面14-17](#ch14-screen-verify-13-03)の値を分解しています。[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）で取得した 10進数の大きな整数は上位 4バイトと下位 4バイトに分かれ、上位が範囲の終わり、下位が範囲の始まりを表します。`dcdiag` はこれらを取り出して `1100 to 1599` のように整形表示しており、`rIDAllocationPool` の例は 1599 × 2^32 + 1100 = 6867652707404 に対応します。

実機で確かめる：[4.3.1 RID プールの属性値と dcdiag の範囲表示](#ch14-screen-verify-13-03-section)

<a id="ch14-observe-child-domain-rid-manager" name="ch14-observe-child-domain-rid-manager"></a>

#### 2.4.3 子ドメインの RID マネージャーとプールの表示

複数ドメインのフォレストでは、子ドメインの `CN=RID Manager$` が親ドメインとは独立した所有者と `rIDAvailablePool` を持ち、子ドメイン DC の `rIDSetReferences` は自ドメインの `CN=RID Set` を指します（[2.1.2節](#ch14-fsmo-role-scope-47e1cfe)）。

```powershell
$childSrv = 'eu-dc01.eu.ad.example.com'
$childDom = (Get-ADRootDSE -Server $childSrv).defaultNamingContext
Get-ADObject "CN=RID Manager`$,CN=System,$childDom" -Server $childSrv `
    -Properties fSMORoleOwner, rIDAvailablePool |
    Format-List Name, fSMORoleOwner, rIDAvailablePool
Get-ADComputer 'eu-dc01' -Server $childSrv -Properties rIDSetReferences |
    Select-Object Name, rIDSetReferences | Format-List
```

<a id="ch14-screen-verify-13-12" name="ch14-screen-verify-13-12"></a>

![画面14-7 子ドメインの CN=RID Manager$（fSMORoleOwner・rIDAvailablePool）と DC の rIDSetReferences](../images/captures/VERIFY-14-12.png)

**画面14-7**　子ドメインの CN=RID Manager$（fSMORoleOwner・rIDAvailablePool）と DC の rIDSetReferences

[画面14-7](#ch14-screen-verify-13-12)では、子ドメインの `CN=RID Manager$` の `fSMORoleOwner` が子ドメイン DC（`EMEA-DC01`）の NTDS Settings を指し、`rIDAvailablePool`（`4611686014132422208`＝`1600 to 1073741823`）も親ドメインとは別のプールとして管理されていることがわかります。RID 空間と RID マスターはドメイン単位で独立しているため、監視や回復時は各ドメインごとに残数と所有者を確認してください。

<a id="ch14-rid-master-6854225" name="ch14-rid-master-6854225"></a>

#### 2.4.4 ドメイン間のオブジェクトの移動

同じフォレストの中でオブジェクトを別のドメインへ移す操作にも、RID マスターが関わります。RID マスターは、オブジェクトを自分のドメインから取り除いて別のドメインへ移す処理を行います[[13]](#ch14-ref-13)。移すのが[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)なら、ドメイン SID が変わるので、移動先のドメインで新しい SID が必要になります。オブジェクトのグローバル一意識別子（GUID）は変わりませんが、移動前の SID を参照している ACL などを引き続き使えるようにするには、[SID 履歴](../GLOSSARY.md#term-sid-history)の扱いや、関連する参照の整合も考える必要があります。同じドメインの中で [組織単位](../GLOSSARY.md#term-ou)（OU）を移る通常の移動では SID は変わらないので、こうした問題は起こりません。

この処理を元のドメインの RID マスター 1台に集めるのは、同じオブジェクトを 2台の DC が同時に別々のドメインへ移すと、同じオブジェクトが 2つのドメインに存在してしまうからです[[1]](#ch14-ref-1)。移動先でも、新しい SID の発行に RID マスターが関わります。`Move-ADObject` で同じフォレスト内の別ドメインへ移す場合は、`-Server` に指定する移動元 DC と `-TargetServer` に指定する移動先 DC の両方が、それぞれのドメインの RID マスターでなければなりません[[22]](#ch14-ref-22)。移動に使うツールや API は、対象のオブジェクトの種類によってサポートの有無、必要な権限、アプリケーションへの影響が異なるので、それぞれの資料で確かめてください。

フォレストをまたぐ移行では、同じフォレスト内でのオブジェクトの移動と違い、移行先に新しいオブジェクトを作るため、GUID も SID も変わります。移行前の SID で与えた権限を使い続けるには SID 履歴が必要ですが、信頼の [SID フィルタリング](../GLOSSARY.md#term-sid-filtering)で遮られる場合があります（[第29章](29-trusts.md#ch29-authentication-and-resource-access)）。アカウントとサービスの対応づけも移行先で作り直す必要があります。Active Directory 移行ツール（ADMT）などの移行ツールを使う場合は、移行元と移行先の OS および構成が、ツールのサポート範囲に含まれるかを確かめてください。

さらに詳しく：[3.2 RID の異常な消費、上限の保護、RID 空間の拡張](#ch14-rid-master-da002ef)

実機で確かめる：[4.3 RID マスターと DC ごとの RID プールを確認する](#ch14-observe-rid-master)、[4.4 ユーザー作成失敗時でも RID が消費され削除後も再利用されないことを確認する](#ch14-observe-rid-consume-no-reuse)

<a id="ch14-pdc-emulator" name="ch14-pdc-emulator"></a>

### 2.5 PDC エミュレーター

PDC エミュレーターはドメインの日常の動作で常に使われます。パスワードの確認、ロックアウト、時刻の基準、管理ツールの接続先といった処理が、この役割を持つ DC に集まります。

PDC エミュレーターを持つ DC に集まる主な処理の全体像を[図14-8](#figure-14-operations-masters-10)に示します。

<a id="figure-14-operations-masters-10" name="figure-14-operations-masters-10"></a>

![図14-8 PDC エミュレーターに集まる処理](../images/14-operations-masters-10.png)

**図14-8**　PDC エミュレーターに集まる処理

[図14-8](#figure-14-operations-masters-10)のとおり、ドメインに 1台置かれる PDC エミュレーターには 8つの処理が集中します。パスワード変更の優先受け取り・認証確認・ロックアウトの集約（[2.5.1節](#ch14-pdc-emulator-971d702)）とドメイン時刻の基準（[2.5.2節](#ch14-pdc-emulator-aa8ff1a)）に加え、GPO の編集先、SDProp（Security Descriptor Propagator）、分散ファイルシステム（DFS）名前空間の処理（[2.5.4節](#ch14-pdc-emulator-8f2de34)）を行います。さらにクライアントが DNS の SRV レコード経由で接続先を探索する対象にもなります（[2.2.3節](#ch14-role-owner-5d971a4)）。PDC エミュレーターが停止しても、最新のパスワードが複製済みの DC であれば、通常の認証はその DC 単体で完了します。

<a id="ch14-pdc-emulator-971d702" name="ch14-pdc-emulator-971d702"></a>

#### 2.5.1 パスワードの変更と認証の確認

PDC エミュレーターは、パスワードを書き込める唯一の DC ではありません。パスワードの変更はどの書き込み可能な DC でも受け付けられ、ほかの属性と同じく通常の複製で各 DC に伝わります。ただし、パスワードの変更は、それとは別に PDC エミュレーターへ優先的に複製されます[[2]](#ch14-ref-2)[[4]](#ch14-ref-4)[[13]](#ch14-ref-13)。通常の複製は DC の間を順に伝わるので、変更がすべての DC に届くまでには時間がかかります。その間に、ユーザーが新しいパスワードで別の DC にサインインすると、その DC はまだ古いパスワードしか持っていません。PDC エミュレーターに先に届けておくのは、この間の認証を、次の段落で述べる確認の仕組みで成功させるためです。

DC は、ユーザー アカウントの認証がパスワードの不一致で失敗したとき、ユーザーへ失敗を返す前に、PDC エミュレーターに認証を中継して確かめます[[4]](#ch14-ref-4)[[13]](#ch14-ref-13)。この中継はコンピューター アカウントには行われません[[29]](#ch14-ref-29)。PDC エミュレーターが新しいパスワードを受け取っていれば、認証の要求を受けた DC にまだ変更が届いていなくても、認証は成功します。一方、PDC エミュレーターに到達できない場合や、レジストリの `AvoidPdcOnWan` が 1 に設定され、PDC エミュレーターが別のサイトにある場合は、この確認を行わず、エラーも返しません[[13]](#ch14-ref-13)。その場合、DC は自分の持つ古いパスワードで判定した結果を返すので、パスワードを変えた直後に、拠点の DC で新しいパスワードが拒否されることが増えます。変更が PDC エミュレーターへ送られる仕組みは[第30章の PDC エミュレーターへの通知](30-passwords-secrets.md#ch30-replication-notify)で、認証の中継が行われない条件は [PDC エミュレーターへの転送](30-passwords-secrets.md#ch30-lockout-pdc)で詳しく扱います。

パスワードを変更した直後に別の DC へサインインしたとき、新しいパスワードで認証できる仕組みを[図14-9](#figure-14-operations-masters-11)に示します。

<a id="figure-14-operations-masters-11" name="figure-14-operations-masters-11"></a>

![図14-9 パスワード変更の直後のサインイン](../images/14-operations-masters-11.png)

**図14-9**　パスワード変更の直後のサインイン

[図14-9](#figure-14-operations-masters-11)では、パスワードの変更を受け付けた DC がその変更を優先して PDC エミュレーターへ複製します（1）。通常の複製がまだ届いていない別の DC でサインインすると、手元には古いパスワードしかないため一度は不一致になりますが、失敗を返す前にその DC が認証を PDC エミュレーターへ中継します（2）。PDC エミュレーターが新しいパスワードを確かめて成功を返すことで（3）、複製の完了を待たずにサインインが成功します。一方、PDC エミュレーターへ到達できない場合や中継を抑止している場合は、サインインを受けた DC が手元の古いパスワードのまま判定します。

パスワードは通常の複製で各 DC にも届くため、PDC エミュレーターが止まっても、各 DC は最新のパスワードを受け取った後であれば自分だけで認証を続けられます。PDC エミュレーターが止まったときに影響を受けるのは、主に、パスワードを変えたばかりのアカウントの認証、ロックアウトの処理、時刻の基準（[2.5.2節](#ch14-pdc-emulator-aa8ff1a)）、PDC エミュレーターを名指しで使うアプリケーションや管理ツールです。どれだけ影響が出るかは、最近のパスワード変更の多さ、拠点の配置、アプリケーションの作りによって変わります。

アカウントのロックアウトも PDC エミュレーターで処理されます[[13]](#ch14-ref-13)。パスワードの不一致は PDC エミュレーターに中継されるので、誤ったパスワードによる試行が大量にあると、その負荷は PDC エミュレーターに集まります。古いパスワードを保存したままの端末やサービスが定期的に接続してくる場合も同じです。PDC エミュレーターの負荷だけが高いときに DC を増やしても、中継される認証は減りません。先に、どの端末やサービスから失敗した認証が来ているかを調べるほうが、原因に近づけます（受信複製を停止した DC での新パスワードの中継成功と `badPwdCount` の PDC 加算の実機確認は[4.6.4節](#ch14-diagnosis-0361223)）。

<a id="ch14-pdc-emulator-aa8ff1a" name="ch14-pdc-emulator-aa8ff1a"></a>

#### 2.5.2 時刻の基準

[Windows Time サービス](../GLOSSARY.md#term-w32time)のドメインの階層（[第7章](07-windows-time.md#ch07-domain-hierarchy)）では、各ドメインの PDC エミュレーターがそのドメインの時刻の基準になり、フォレストルートドメインの PDC エミュレーターがフォレスト全体の基準になります。フォレストルートの PDC エミュレーターには、外部の時刻源を設定しておくことが推奨されています[[13]](#ch14-ref-13)[[14]](#ch14-ref-14)。ところが、時刻源の設定は役割ではなく各 DC のレジストリに保存されるので、役割を別の DC に移しても、新しい PDC エミュレーターに外部の時刻源が設定されることはなく、古い DC の設定も残ります（[第7章 2.6節](07-windows-time.md#ch07-source-configuration)）。役割を移すときは、新しい所有者と古い所有者の時刻源の設定もあわせて見直す必要があります。

<a id="ch14-observe-domain-time-hierarchy-source" name="ch14-observe-domain-time-hierarchy-source"></a>

#### 2.5.3 ドメイン時刻階層の表示

ドメイン参加メンバーサーバーがドメイン時刻階層（NT5DS）に従って DC から時刻を同期している状態は、`w32tm /query /status` と `w32tm /query /source` で表示できます。

```powershell
w32tm /query /status | Select-Object -First 14
w32tm /query /source
```

<a id="ch14-screen-verify-13-17" name="ch14-screen-verify-13-17"></a>

![画面14-8 メンバーサーバーにおける w32tm /query /status および/source（NT5DS 同期先 DC）](../images/captures/VERIFY-14-17.png)

**画面14-8**　メンバーサーバーにおける w32tm /query /status および/source（NT5DS 同期先 DC）

[画面14-8](#ch14-screen-verify-13-17)では、メンバーサーバーの `Stratum` が `2`、`Source` がドメイン内の DC（ここでは PDC エミュレーターでもある `DC01`）になっています。ドメイン内の DC は自ドメインの PDC エミュレーターを、子ドメインの PDC エミュレーターは親ドメインの DC（PDC エミュレーターが優先）を上位の時刻源とし、この階層をたどった先がフォレストルートの PDC エミュレーターです。フォレストルートの PDC エミュレーターを別 DC へ転送するときは、新旧所有者の外部時刻源の設定を見直してください。

<a id="ch14-pdc-emulator-8f2de34" name="ch14-pdc-emulator-8f2de34"></a>

#### 2.5.4 GPO の編集、保護対象のアカウント、DFS 名前空間

[グループポリシー](../GLOSSARY.md#term-group-policy)の編集では、PDC エミュレーターが既定の接続先になります[[2]](#ch14-ref-2)[[14]](#ch14-ref-14)。GPO は、AD の中の GPO コンテナーと [SYSVOL](../GLOSSARY.md#term-sysvol) のファイルの 2か所に分かれて保存され、それぞれ別の仕組みで複製されます（[第42章](42-core-group-policy.md#ch42-management-storage-client)）。管理者ごとに別の DC で同じ GPO を編集すると、2つの部分の整合が崩れるおそれがあるので、編集に使う DC を 1台にそろえることに意味があります。PDC エミュレーターが止まると既定の接続先での GPO の編集は失敗しますが、クライアントは自分が接続している DC から GPO を読むので、すでにある GPO の適用がそれで止まることはありません。

特権グループのメンバーなど、保護の対象になるアカウントとグループのアクセス許可は、SDProp という処理が、既定では 60分ごと（レジストリの `AdminSDProtectFrequency` で変更できます[[17]](#ch14-ref-17)）に [AdminSDHolder](../GLOSSARY.md#term-adminsdholder) オブジェクトのアクセス許可に戻します。この処理は PDC エミュレーターを持つ DC で実行されます[[1]](#ch14-ref-1)[[17]](#ch14-ref-17)。OU に委任したアクセス許可が特定の管理者アカウントにだけ適用されないとき、その原因は複製の遅れではなく、そのアカウントが保護の対象になっていて SDProp に上書きされていることかもしれません（[第41章](41-administrative-delegation.md#ch41-protected-inheritance)）。その場合は、アカウントが保護の対象か（過去に特権グループに属していた履歴を含む）、継承が無効になっていないか、PDC エミュレーターで SDProp が動いているかを調べてください。

ドメインベースの DFS 名前空間でも、PDC エミュレーターが関係します。名前空間サーバーは AD DS を定期的にポーリングして最新の名前空間の情報を取得し、一貫性を優先する設定では PDC エミュレーターに問い合わせます。名前空間サーバーが 16台を超える場合はスケーラビリティを優先する設定が推奨されます。PDC エミュレーターの負荷は減りますが、変更がすべての名前空間サーバーに届くまでの時間は長くなります[[14]](#ch14-ref-14)[[19]](#ch14-ref-19)。PDC エミュレーターが停止したときの影響は、ポーリングの設定、クライアントのリファーラルのキャッシュ期間、名前空間に新しい変更があるかによって異なります。

<a id="ch14-observe-gpo-default-pdc" name="ch14-observe-gpo-default-pdc"></a>

#### 2.5.5 GPO 管理の既定接続先の表示

[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）の API が既定で選ぶ接続先 DC は、ドメインの `PDCEmulator` 所有者と一致します。PDC エミュレーター以外の書き込み可能 DC（`dc03` など）または RSAT を導入した管理端末の PowerShell で次のコマンドを実行すると、その一致と GPO 一覧を表示できます。

```powershell
# 確認コマンドの例：ドメインコントローラー（dc01 以外の dc03 など）または管理端末の PowerShell で実行する
Import-Module GroupPolicy
$dom = Get-ADDomain -Server dc01
$gpmDom = [Microsoft.GroupPolicy.GPDomain]::new($dom.DNSRoot)
[pscustomobject]@{
    Domain       = $dom.DNSRoot
    PDCEmulator  = $dom.PDCEmulator
    DefaultGpoDc = $gpmDom.DomainController
} | Format-List
Get-GPO -All | Where-Object DisplayName -like 'Default Domain*' |
    Select-Object DisplayName, ModificationTime, GpoStatus | Format-Table -AutoSize
```

<a id="ch14-screen-verify-13-10" name="ch14-screen-verify-13-10"></a>

![画面14-9 Get-ADDomain の PDCEmulator と Get-GPO 一覧の確認](../images/captures/VERIFY-14-10.png)

**画面14-9**　Get-ADDomain の PDCEmulator と Get-GPO 一覧の確認

[画面14-9](#ch14-screen-verify-13-10)は、`Get-ADDomain` の `PDCEmulator` と、`-Server` を省略した `Get-GPO -All` による自ドメインの GPO 一覧を表示したものです。上の確認コマンドの例のように `Import-Module GroupPolicy` のあとで `[Microsoft.GroupPolicy.GPDomain]::new($dom.DNSRoot).DomainController` を参照すると、GPMC の API が既定で選んだ接続先 DC 名そのものが `PDCEmulator` と一致していることを確かめられます。GPMC で GPO を開く際も既定で PDC エミュレーターが選ばれるため、複数の管理者が同時に編集しても、[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC）と[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT）の更新窓口が 1台に集約されます。

さらに詳しく：[3.1 機能レベル、Windows Server 2025、フォレストの回復](#ch14-functional-level-recovery)、[3.3 設定値・既定値・上限の一覧](#ch14-values)

<a id="ch14-infrastructure-master" name="ch14-infrastructure-master"></a>

### 2.6 インフラストラクチャマスター

インフラストラクチャマスターは、他ドメインのオブジェクトへの参照を最新に保つ役割です。この役割の処理が必要かどうかは、ドメインの数、GC の配置、Recycle Bin の有無で変わります。

<a id="ch14-infrastructure-master-1088ccf" name="ch14-infrastructure-master-1088ccf"></a>

#### 2.6.1 他ドメインへの参照とファントム

あるドメインのグループに、別のドメインのユーザーをメンバーとして加えた場合を考えます。GC でない DC は、別のドメインのユーザーオブジェクトそのものを持ちません。そこで DC は、ファントムという内部の小さなレコードを作って、参照先の DN、GUID、SID だけを記録し、グループのメンバーからそれを指します。ファントムは LDAP などのインターフェイスからは見えません[[7]](#ch14-ref-7)。参照先のユーザーの名前が変わったり、別の場所へ移ったり、削除されたりすると、グループのあるドメインのすべての DC で、このファントムを更新または削除しなければなりません。そうしないと、グループのメンバーが古い名前のまま表示され続けます。

この更新を行うのがインフラストラクチャマスターです。インフラストラクチャマスターは、自分の持つファントムの情報を GC にある最新の情報と定期的に比べます。比べる間隔は既定で 2日で、レジストリの `Days per database phantom scan` で変えられます。参照先が変わったことを見つけると、インフラストラクチャマスターは `CN=Infrastructure` コンテナーに infrastructureUpdate オブジェクトを作り、すぐに削除します。この削除済みのオブジェクトが同じドメインのほかの DC に複製され、GC でない DC は、それに記録された新しい名前や削除の情報で自分のファントムを直します[[7]](#ch14-ref-7)。同じドメインの中のオブジェクトへの参照は、DC が参照先のオブジェクト自体を持っているので、この仕組みを使いません。インフラストラクチャマスターが扱うのは、他ドメインへの参照だけです。

他ドメインのオブジェクトが変更されたときに、インフラストラクチャマスターがファントムを更新する流れを[図14-10](#figure-14-operations-masters-12)で追います。

<a id="figure-14-operations-masters-12" name="figure-14-operations-masters-12"></a>

![図14-10 ファントムが更新される流れ](../images/14-operations-masters-12.png)

**図14-10**　ファントムが更新される流れ

[図14-10](#figure-14-operations-masters-12)のとおり、インフラストラクチャマスターは定期的に自らのファントムを GC が持つ最新の情報と照合します（1）。他ドメインの参照先で名前変更や削除などの変化を見つけると、infrastructureUpdate オブジェクトを作成して直ちに削除します。この削除済みオブジェクトがドメイン NC の複製を通じて同じドメイン内の GC でない DC へ届き（2）、受け取った DC が手元のファントムを書き換えることで、グループメンバーなどに古い名前が残り続けるのを防ぎます。

GC は他ドメインのオブジェクトを部分レプリカとして持つので（[第15章](15-global-catalog.md#ch15-replicas-and-pas)）、ファントムを作らず、参照先の変更も通常の複製で知ります[[7]](#ch14-ref-7)。このことが、インフラストラクチャマスターを GC に置いてはいけないという従来の規則の理由です。インフラストラクチャマスターの DC が GC だと、その DC にはファントムがないので、GC の情報と比べても古いものが見つかりません。その結果 infrastructureUpdate が作られず、同じドメインの GC でない DC のファントムは古いまま残ります[[4]](#ch14-ref-4)[[7]](#ch14-ref-7)。このとき、インフラストラクチャマスターの DC のディレクトリサービスのイベントログには、イベント 1419 が繰り返し記録されます[[7]](#ch14-ref-7)。

<a id="ch14-infrastructure-master-5be0af4" name="ch14-infrastructure-master-5be0af4"></a>

#### 2.6.2 インフラストラクチャマスターの処理が不要な場合

[2.6.1節](#ch14-infrastructure-master-1088ccf)で説明した配置の規則には、3つの例外があります。1つ目は、ドメインのすべての DC が GC である場合です。各 DC が参照先の部分レプリカを持ち、通常の複製で変更を受け取るため、インフラストラクチャマスターによるファントムの更新は不要です。2つ目は、フォレストにドメインが 1つしかない場合です。他ドメインのオブジェクトがなく、更新するファントムもありません。どちらの場合も、インフラストラクチャマスターはどの DC に置いても構いません[[2]](#ch14-ref-2)[[5]](#ch14-ref-5)。全 DC を GC にする構成も多く、GC でない DC に置く規則が問題になるのは、複数ドメインのフォレストで、同じドメインに GC の DC とそうでない DC が混在する場合です[[2]](#ch14-ref-2)。

3つ目の例外は、フォレストで Recycle Bin（[第27章](27-recovery-recycle-bin.md#ch27-recycle-bin-enablement)）が有効な場合です。Recycle Bin が有効なフォレストでは、削除されたオブジェクトへのリンクはファントムにならず、別の状態でデータベースに残ります[[7]](#ch14-ref-7)。そして、参照先のオブジェクトが移動、名前の変更、削除されたときは、各 DC が自分の持つ他ドメインへの参照を自分で更新するので、インフラストラクチャマスターの仕事はなくなります[[3]](#ch14-ref-3)[[14]](#ch14-ref-14)。ただし Microsoft は、仕事がない場合でも、監視ツールのエラーや警告を避けるために、インフラストラクチャマスターの所有者を正しい DC に設定しておくことを推奨しています[[3]](#ch14-ref-3)。仕事がない場合でも、所有者が削除済みの DC ではなく稼働中の DC を指すように保ってください。所有者のリンクを手で消してはいけません。

自分の環境でインフラストラクチャマスターがファントム更新を行う必要があるかどうかは、3つの条件で判断できます（[図14-11](#figure-14-operations-masters-13)）。

<a id="figure-14-operations-masters-13" name="figure-14-operations-masters-13"></a>

![図14-11 インフラストラクチャマスターの仕事の有無](../images/14-operations-masters-13.png)

**図14-11**　インフラストラクチャマスターの仕事の有無

[図14-11](#figure-14-operations-masters-13)が示すとおり、フォレストが単一ドメインである場合、ドメイン内のすべての DC が GC である場合、または Recycle Bin が有効である場合のいずれかに当てはまれば、インフラストラクチャマスターによるファントム更新は不要になります。3つの条件のどれにも当てはまらない、マルチドメイン環境でだけ、GC でない DC へインフラストラクチャマスターを配置します。

これらの例外は、ドメインのインフラストラクチャマスターについての話です。アプリケーション NC のインフラストラクチャマスターの所有者は、それとは別に記録されています（[2.1.2節](#ch14-fsmo-role-scope-47e1cfe)）。すべての DC が GC であっても、DNS のアプリケーション NC の所有者が削除済みの DC を指していれば、`adprep /rodcprep` や DC の降格はその参照のために失敗し得ます。全 GC の構成は、その参照を直したことにはなりません。

<a id="ch14-observe-infrastructure-master" name="ch14-observe-infrastructure-master"></a>
<a id="ch14-screen-verify-13-04-section" name="ch14-screen-verify-13-04-section"></a>

#### 2.6.3 インフラストラクチャマスターの所有者と GC 配置の表示

フォレスト内の全ドメインのインフラストラクチャマスターと、各ドメインの全 DC の `IsGlobalCatalog` の状態は、PowerShell で並べて表示できます。

```powershell
foreach ($domain in (Get-ADForest -Server dc01).Domains) {
    Get-ADDomain -Identity $domain -Server $domain |
        Select-Object DNSRoot, InfrastructureMaster
    Get-ADDomainController -Filter * -Server $domain |
        Select-Object HostName, Domain, IsGlobalCatalog, IsReadOnly |
        Format-Table -AutoSize
}
```

<a id="ch14-screen-verify-13-04" name="ch14-screen-verify-13-04"></a>

![画面14-10 Infrastructure master と GC 配置の一覧](../images/captures/VERIFY-14-04.png)

**画面14-10**　Infrastructure master と GC 配置の一覧

フォレストのドメインの一覧、ドメインごとのインフラストラクチャマスター、すべての DC が GC かどうかを PowerShell で順に表示すると、[画面14-10](#ch14-screen-verify-13-04)のようになります。`(Get-ADForest).Domains` でフォレストのドメインを列挙し、それぞれのドメインに `Get-ADDomain` と `Get-ADDomainController -Filter *` を実行しています。フォレストには親ドメインと子ドメインの 2つのドメインがあり、インフラストラクチャマスターは子ドメインが `EMEA-DC01`、親ドメインが `DC01` で、ドメインごとに別の所有者がいます。DC の一覧では、`EMEA-DC01`、`DC01`、`DC02`、`DC03`、`RODC01` のすべての `IsGlobalCatalog` が `True` で、2つのインフラストラクチャマスターの DC も GC です。複数のドメインがあるフォレストですが、どちらのドメインもすべての DC が GC なので 1つ目の例外に当たり、インフラストラクチャマスターが GC にあっても問題はありません。ドメインの中に `IsGlobalCatalog` が `False` の DC が 1台でもあれば 1つ目の例外には当たりませんが、このフォレストでは Recycle Bin も有効になっているので（[第1章](01-domains-forests.md#ch01-overview)の[画面1-13](01-domains-forests.md#ch01-screen-verify-01-03)）、3つ目の例外にも当たります。

インフラストラクチャマスターと GC の同居可否が、フォレスト構成と Recycle Bin のオン／オフでどう変わるかをまとめます。

| フォレスト・GC・Recycle Bin の条件 | GC との同居 | インフラストラクチャマスターの動作 |
| --- | --- | --- |
| 単一ドメイン／全 DC が GC／Recycle Bin 有効（いずれか ON） | **問題なし** | 他ドメインのファントム更新自体が不要になるため、GC に同居させても支障が出ない |
| 複数ドメイン かつ 非 GC の DC が存在 かつ Recycle Bin 無効（すべて OFF） | **不可（分離が必要）** | GC 上ではファントムを作らないため更新が走らず、非 GC の DC で他ドメイン参照の表示名が古いまま残る |

さらに詳しく：[3.3 設定値・既定値・上限の一覧](#ch14-values)

<a id="ch14-role-placement" name="ch14-role-placement"></a>

### 2.7 役割の配置と可用性の設計

役割を置く DC と、所有者が止まったときの移し先は、役割ごとの仕組みから決まります。配置の推奨は、役割を使う DC が所有者へ直接通信できることを前提にしているので、通信とポートも配置の条件になります。

<a id="ch14-role-placement-594e4cc" name="ch14-role-placement-594e4cc"></a>

#### 2.7.1 推奨される配置と負荷

役割の配置には、フォレストルートドメインの負荷に応じた 2通りの指針があります[[2]](#ch14-ref-2)[[14]](#ch14-ref-14)。

- **役割を少数の DC に集約する方針**（トラブルシューティングおよび最適化ガイド[[2]](#ch14-ref-2)）：スキーママスターとドメイン名前付けマスターをフォレストルートドメインの PDC エミュレーターの DC に置き、各ドメインの RID マスターも同じドメインの PDC エミュレーターの DC に置きます。PDC エミュレーターは、同じサイトに同じドメインのほかの DC がある信頼できるハブサイトの、最も性能のよいハードウェアに配置します。役割を置く DC の台数が少ないほうが所在を把握しやすく、管理が単純になります。
- **フォレストルートでフォレスト役割とドメイン役割を分ける方針**（FSMO 管理ガイド[[14]](#ch14-ref-14)）：フォレストルートドメインでは、フォレスト単位の 2つの役割をルートドメインの DC に残し、負荷の集まりやすいドメイン単位の 3つの役割（特に PDC エミュレーターと RID マスター）を別の高性能な DC へ移します。子ドメインでは、ドメイン単位の 3つの役割を最初の DC にまとめて残します。

どちらの方針でも、役割ごとに別々の 5台へ細かく分散させる必要はなく、各役割の所有者の同じサイト内にある直接の複製相手をスタンバイ（引き継ぎ候補）の DC としてあらかじめ決めておく点は共通しています[[2]](#ch14-ref-2)[[14]](#ch14-ref-14)。一般規模の環境では集約方針を基本にし、フォレストルートドメインの PDC エミュレーターの認証・管理負荷が高い環境ではフォレスト役割とドメイン役割を分離します。ただし、同じドメインに GC と GC でない DC が混在し Recycle Bin が無効な構成に限っては、インフラストラクチャマスターを GC でない DC に分離します（[2.6.2節](#ch14-infrastructure-master-5be0af4)）。

大きな環境や負荷の高い環境では、PDC エミュレーターの CPU 使用率が最も高くなりやすいです。認証の中継（[2.5.1節](#ch14-pdc-emulator-971d702)）とパスワードの更新を扱うからです。負荷が問題になったら、まず PDC エミュレーターに多くの操作を向けているアプリケーションやコンピューターを特定します。そのうえで、CPU やメモリーの増強、DC の追加、GC の解除による GC 検索の回避、複製相手の削減、SRV レコードの重みや優先度の調整で PDC エミュレーターが認証に選ばれにくくする、といった対策を取ります[[2]](#ch14-ref-2)。このうち GC を外すと負荷は下がりますが、Exchange のように GC が低い遅延で応答することを必要とするアプリケーションがある拠点では、GC が足りなくなるおそれがあります[[5]](#ch14-ref-5)。

<a id="ch14-role-placement-1de3727" name="ch14-role-placement-1de3727"></a>

#### 2.7.2 役割の DC への到達性と役割を移す先の候補

役割の DC には、ほかの DC からネットワークで直接到達できる必要があります。RID マスターの負荷は、アカウントの大半を作り終えたドメインでは軽いですが[[2]](#ch14-ref-2)、RID の範囲を得るために、すべての DC が RID マスターに接続します。たとえば、サイト A、B、C、D があり、[サイトリンク](../GLOSSARY.md#term-site-link)とネットワークの接続が A–B、B–C、C–D だけで、すべての役割をサイト A に置き、サイトリンクのブリッジを使わない構成を考えます。複製は隣のサイトどうしで順に伝わるので、すべてのサイトに届きます。しかし、サイト C と D の DC は、サイト A の PDC エミュレーターでパスワードを更新・確認できず、RID マスターから最初の範囲も追加の範囲も得られず、パーティションの追加・削除やスキーマの変更もできません[[4]](#ch14-ref-4)。サイトリンクを通じて複製が届くことと、役割の DC に直接通信できることは、別の条件です。

サイト A に全役割を集約した直列トポロジーを例に、複製の到達と役割の DC への直接到達が別条件であることを[図14-12](#figure-14-operations-masters-14)で確かめます。

<a id="figure-14-operations-masters-14" name="figure-14-operations-masters-14"></a>

![図14-12 複製が届いても役割の DC に届かない例](../images/14-operations-masters-14.png)

**図14-12**　複製が届いても役割の DC に届かない例

[図14-12](#figure-14-operations-masters-14)の例では、サイトリンクを通じたディレクトリ複製は隣接サイトへ順に中継されるため、サイト A からサイト D まで全サイトへ到達します。しかし操作マスターへの要求は直接通信が必要なため、サイト A と直接つながるサイト B の DC は問題なく動作する一方、直接到達できないサイト C やサイト D の DC ではパスワードの更新・確認、RID の範囲の取得、スキーマ変更といった操作マスター依存の処理が失敗します。

役割を移す先の候補は、現在の所有者の直接の複製相手で、同じドメインにあり、役割の NC の書き込み可能な最新のコピーを持つ健全な DC がよいです[[3]](#ch14-ref-3)[[4]](#ch14-ref-4)。直接の複製相手なら、所有者が失われたときに、その所有者が最後に行った変更を受け取っている可能性が高いからです。仮想化の環境では、候補が所有者と同じストレージ、ハイパーバイザー、電源を共有していると、1つの障害で両方を失います。候補の DC についても、監視、バックアップ、時刻、名前解決を所有者と同じ水準で運用しておきます。

<a id="ch14-role-placement-ae225c1" name="ch14-role-placement-ae225c1"></a>

#### 2.7.3 役割に関わる通信とポート

操作マスターのための専用のポートはありません。役割に関わる通信は、ほかの DC の通信と同じく、処理に応じて LDAP、RPC、DNS、[Kerberos](../GLOSSARY.md#term-kerberos)、Server Message Block（SMB）などを使います。たとえば[画面14-21b](#ch14-screen-verify-13-06-b)では、RID マスターへの接続が `DsBindWithSpnEx() failed with error 1722, The RPC server is unavailable` で失敗しており、RID マスターとのやり取りに RPC が使われていることがわかります。RPC は、TCP 135 の[エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)で相手のサービスの動的なポートを知り、そのポートに接続し直すので、TCP 135 だけを開けても、RID の取得、役割の転送、複製が成功するとは限りません（[第8章](08-rpc.md#ch08-endpoint-binding)）。

関係する主なポートは、LDAP（TCP 389、TLS では 636）、GC 検索（TCP 3268、TLS では 3269）、Kerberos（TCP/UDP 88）、DNS（TCP/UDP 53）、SMB（TCP 445）です。これに加えて、現行の既定の動的 RPC ポート範囲（TCP 49152–65535）を使います[[11]](#ch14-ref-11)。実際に開ける範囲は、動的 RPC のポート範囲を変更しているかや、どの DC・管理端末の間の通信かによって変わるため、構成と通信経路に合わせて決めます。

[LDAP over TLS](../GLOSSARY.md#term-ldaps) を使う場合のポートは TCP 636 です。Netlogon は、RPC や[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)によるやり取りに加え、相手の名前解決にも依存します。ファイアウォールでは、ポートを1つだけ許可するのではなく、役割に依存する処理が実際に使う通信を確かめてください。

<a id="ch14-observe-lsass-rpc-dynamic-listeners" name="ch14-observe-lsass-rpc-dynamic-listeners"></a>

#### 2.7.4 lsass プロセスが待ち受ける RPC 動的ポートの表示

DC 上で AD DS と操作マスターの RPC エンドポイントをホストする `lsass` プロセスが待ち受けている動的 TCP ポート（49152 以降）は、`Get-NetTCPConnection` で一覧できます。

```powershell
$lsassId = (Get-Process lsass).Id
Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
    Where-Object { $_.OwningProcess -eq $lsassId -and $_.LocalPort -ge 49152 } |
    Select-Object -First 10 LocalAddress, LocalPort, State, OwningProcess |
    Format-Table -AutoSize
```

<a id="ch14-screen-verify-13-21" name="ch14-screen-verify-13-21"></a>

![画面14-11 書き込み可能 DC の lsass（AD DS/FSMO）が Listen する RPC 動的ポート一覧](../images/captures/VERIFY-14-21.png)

**画面14-11**　書き込み可能 DC の lsass（AD DS/FSMO）が Listen する RPC 動的ポート一覧

[画面14-11](#ch14-screen-verify-13-21)では、`lsass` プロセス（PID `868`）が IPv4（`0.0.0.0`）と IPv6（`::`）の双方で `49664`、`49674`、`64174`、`64175`、`64192` など複数の動的 TCP ポートを `Listen` しています。RID プールの補充や操作マスターの転送は、TCP 135 のエンドポイントマッパーで解決したこれらの動的 RPC ポートへ接続するため、拠点間ファイアウォールで TCP 135 だけを開けて動的ポートを閉じていると `1722 (The RPC server is unavailable)` で失敗します。

<a id="ch14-role-placement-748af3a" name="ch14-role-placement-748af3a"></a>

#### 2.7.5 役割ごとの可用性の目標

役割ごとに、使われる頻度と止まったときの影響が違うので、可用性の目標も役割ごとに決めます。スキーママスターとドメイン名前付けマスターが使われるのは、スキーマの拡張やドメインの追加のような、まれな変更のときだけです。そのため、毎日の認証が成功していても、次の製品の導入でスキーマを拡張できない、次の DC の撤去で DNS のアプリケーション NC の所有者に到達できない、といった問題が表に出ないまま残り得ます。これらの役割は、予定した変更の前に、使える状態かを改めて確かめる運用が合っています。

RID マスターの停止の影響は、手元の範囲の残りで決まります（[2.4.1節](#ch14-rid-master-ef834cd)）。PDC エミュレーターは、認証の確認、ロックアウト、時刻、管理ツールの接続先として常に使われるので、5つの役割の中で最も高い可用性と到達性が求められ、各ドメインで常に動いているべきとされます[[2]](#ch14-ref-2)。

インフラストラクチャマスターの重要さは、ドメインの数、GC の配置、Recycle Bin の有無、アプリケーション NC の状態で変わります（[2.6.2節](#ch14-infrastructure-master-5be0af4)）。このように役割ごとに事情が違うので、5つの役割を同じ間隔の ping で監視するだけでは、実際の障害を説明できないことが多いです。所有者が正しいか、役割の NC の受信複製が成功しているか、役割に依存する処理が動いているか、到達できない NC がないか、移す先の候補が健全かを合わせて見るほうが、障害の原因に近づけます。

役割の DC が使えない状態は、次の 5つの場合に分かれ、取るべき対応が違います。

| 場合 | 状態 | 取るべき対応 |
| --- | --- | --- |
| 業務への影響がまだ出ていない停止 | 役割に依存する処理を行っていない間の停止 | 役割が必要になる前に所有者を復旧できるなら、強制取得を遅らせる（[2.8.1節](#ch14-transfer-seizure-7b461bc)） |
| 許容できる時間内に戻る停止 | 所有者を短時間で復旧できる | 復旧を待つ。PDC エミュレーターは常に動いているべき役割なので、待てる時間は短い（[2.8.1節](#ch14-transfer-seizure-7b461bc)、[4.6.3節](#ch14-diagnosis-0ba1016)） |
| 転送で対処できる計画的な保守 | 旧所有者が稼働していて、新しい所有者から到達できる | 転送する（[2.8.1節](#ch14-transfer-seizure-7b461bc)） |
| 強制取得が必要な喪失 | 旧所有者が復旧できない | 強制取得し、旧所有者をそのままネットワークへ戻さない（[2.8.4節](#ch14-transfer-seizure-2679161)） |
| フォレストの回復が必要な侵害 | フォレスト全体の信頼が失われた | フォレストの回復の手順に従う（[3.1.3節](#ch14-functional-level-recovery-5674560)） |

旧所有者を戻すのか、どういう条件で戻すのかを決めないまま、ひとまず強制取得して当面の可用性だけを取り戻すと、旧所有者が戻ったときに RID などの一意性が崩れ、安全な回復の手順もとれなくなります。

さらに詳しく：[3.3 設定値・既定値・上限の一覧](#ch14-values)

<a id="ch14-transfer-seizure" name="ch14-transfer-seizure"></a>

### 2.8 役割の転送と強制取得

役割の所有者が変わるのは、新しいドメインの最初の DC を作るときと正常な降格を除けば、管理者が転送か強制取得をしたときだけです（[2.1.1節](#ch14-fsmo-role-scope-56e5453)）。2つの操作は、所有者の表示が変わるという結果は同じでも、旧所有者の扱いと、後に残る危険が違います。

<a id="ch14-transfer-seizure-7b461bc" name="ch14-transfer-seizure-7b461bc"></a>

#### 2.8.1 転送と強制取得の違い

旧所有者が稼働して応答できるかどうかで、役割の移動手順は協調転送と強制取得に分かれます（[図14-13](#figure-14-operations-masters-02)）。

<a id="figure-14-operations-masters-02" name="figure-14-operations-masters-02"></a>

![図14-13 協調転送と強制取得の違い](../images/14-operations-masters-02.png)

**図14-13**　協調転送と強制取得の違い

[図14-13](#figure-14-operations-masters-02)で対比したとおり、旧所有者が稼働して新しい DC から到達できる場合は、双方の DC が協調して未複製の変更を引き継ぐ転送（Transfer）を行います。旧所有者が利用できず転送できない場合に限って強制取得（Seize）を選びますが、未複製の変更が失われる危険や RID の消費に注意が必要です。どちらの手順でも、新しい所有者は対象 NC の受信複製を終えてから役割の処理を開始します（[2.8.2節](#ch14-transfer-seizure-5b49e5c)）。移行後は、所有者の表示、NC の受信同期、呼び出し側からの到達性、役割に依存する処理の成否という 4点がそろって初めて移行完了と判断できます。

転送は、現在の所有者が動いていて、新しい所有者からネットワークで到達できるときに使う通常の方法です。計画的な保守で所有者の DC を止めるとき、ハードウェアを入れ替えるとき、役割を特定の DC に置き直すとき、役割を持つ DC を正常に降格する前に役割を指定の DC へ移したいときがこれに当たります[[3]](#ch14-ref-3)。旧所有者が役割を手放してから新しい所有者が引き継ぐので、2台が同時に所有者として動くことがありません。

強制取得は、旧所有者が操作に応じられず、転送できない場合の最後の手段です。強制取得が対象になるのは、所有者の障害で役割に依存する処理が完了できず転送もできない場合、所有者の DC を強制降格した場合、または所有者だったマシンの OS が失われたか再インストールされた場合です[[3]](#ch14-ref-3)。特に 5つの役割すべてを強制取得するのは、旧所有者をドメインへ二度と戻さない場合に限ります[[3]](#ch14-ref-3)。ping が返らないというだけで、すぐにすべての役割を強制取得するのは早すぎます。所有者が止まっていても、役割に依存する処理を行わない間は影響がないので、役割が必要になる前に所有者を復旧できるなら、強制取得を遅らせて構いません。ただし、PDC エミュレーターは常に動いているべき役割です[[2]](#ch14-ref-2)。

強制取得を指示しても、ツールはまず転送を試みることがあります。`Move-ADDirectoryServerOperationMasterRole` に `-Force` を付けた場合は、まず通常の転送を試み、転送できない場合に強制取得します[[12]](#ch14-ref-12)。Ntdsutil の `seize` も、[4.5.3節](#ch14-screen-verify-13-05-c-section)の[画面14-19c](#ch14-screen-verify-13-05-c)のように先に安全な転送を試みます。そのため、強制取得を指示したことと、実際に強制取得が行われたことは別で、どちらが行われたかはツールの出力で確かめてください。また、必要な権限は役割によって異なり、スキーママスターには Schema Admins、ドメイン名前付けマスターには Enterprise Admins、ドメインの 3つの役割には対象ドメインの Domain Admins のメンバーシップが必要です（[2.8.6節](#ch14-transfer-seizure-361d6cb)）[[3]](#ch14-ref-3)[[23]](#ch14-ref-23)。

本章で説明した `fSMORoleOwner` や RID の属性は、仕組みを理解し、状態を読み取って確かめるためのものです。`fSMORoleOwner` の値を直接書き換えても所有者は変わり、Microsoft Learn には、RID マスターの旧所有者を指す値が無効で Ntdsutil による強制取得が失敗する場合に、この属性を ADSI エディターで書き換える手順が示されています[[26]](#ch14-ref-26)。ただし、書き換えにはツールが行う旧所有者への転送の試みがなく、運用では役割を転送か、ツールによる強制取得で移します。また、公開されていないタイマーや、特定のアプリケーションが PDC エミュレーターにどう依存しているかは、推測では判断できません。製品ごとの現行の資料と、実際のログで確かめる必要があります。

<a id="ch14-transfer-seizure-5b49e5c" name="ch14-transfer-seizure-5b49e5c"></a>

#### 2.8.2 再起動と役割の移動の後の初期同期

役割を持つ DC は、再起動した後すぐには役割の処理を再開しません。役割を記録した NC について、ほかの DC からの受信複製を一度成功させ、その中に含まれる所有者の情報で、自分がまだ所有者かを確かめてから再開します。ほかの DC が所有者になっていれば、自分の役割を手放します[[3]](#ch14-ref-3)。必要な NC は、スキーママスターならスキーマ NC、ドメイン名前付けマスターなら構成 NC、RID マスターとインフラストラクチャマスターならドメイン NC です[[13]](#ch14-ref-13)。役割の転送・強制取得の資料[[3]](#ch14-ref-3)は役割の DC 全般についてこの動作を説明していますが、役割ごとの要件を示す資料[[13]](#ch14-ref-13)では、PDC エミュレーターには受信複製の要件がなく、ドメイン NC のルートの `fSMORoleOwner` が自分を指していれば常に動作するとされています。

再起動後や役割移行後に各 DC が初期同期を終えて役割を再開するまでの流れと、役割ごとの対象 NC を[図14-14](#figure-14-operations-masters-15)に示します。

<a id="figure-14-operations-masters-15" name="figure-14-operations-masters-15"></a>

![図14-14 役割を再開する前の初期同期](../images/14-operations-masters-15.png)

**図14-14**　役割を再開する前の初期同期

[図14-14](#figure-14-operations-masters-15)が示すように、再起動した DC や転送・強制取得によって所有者に指定された DC は、すぐには役割の処理を始めません。まず役割を記録する NC をほかの DC から受信複製し、最新の情報で自分がなお所有者であることを確認してから処理を再開します。もし複製結果に別の DC が所有者として記録されていれば、自分の役割を手放します。対象となる NC はスキーママスターがスキーマ NC、ドメイン名前付けマスターが構成 NC、RID マスターとインフラストラクチャマスターがドメイン NC ですが、PDC エミュレーターだけは受信複製の要件を持ちません。

転送や強制取得の後の新しい所有者も、再起動した所有者と同じように振る舞います。属性が自分を指した時点ではまだ処理を始めず、役割の NC の受信複製を一度成功させてから始めます。こうして新しい所有者をできるだけ最新の状態にしてから動かすことで、誤りが起こり得る範囲を、旧所有者が止まる前に複製しきれなかった変更だけに限っています[[3]](#ch14-ref-3)。逆に、新しい所有者が受信複製に成功できないと、所有者の表示は正しいのに役割に依存する処理が失敗し、役割の DC が止まっているときと同じ症状になります[[3]](#ch14-ref-3)。

この仕組みは強制取得の後で旧所有者がネットワークに戻ってきた場合にも働きます。旧所有者は、受信複製で別の DC が所有者になったことを知り、役割を手放します。これによって、ドメインやフォレストに所有者が 2台いる状態になる機会が減ります[[3]](#ch14-ref-3)。ただし、これで常に解決するわけではありません。ネットワークが長い間分断され、それぞれの側（複製の島）に所有者がいて独立に仕事をしていた場合は、この仕組みでは解決しない競合が残ることがあります（[2.8.4節](#ch14-transfer-seizure-2679161)）[[3]](#ch14-ref-3)。

フォレストの回復では、最初に復元した DC にはまだ複製の相手がいません。復元した DC が役割を持っていると、受信複製を済ませるまで AD DS が使えない状態になりうるので、初期同期の要件を一時的に外す処置が必要になる場合があります。その場合も、フォレストの回復が終わったら要件を元に戻します[[10]](#ch14-ref-10)。これはほかの DC が存在しない回復の場面に限った処置です。通常の運用で役割の転送がうまくいかないからといって同期の要件を外し続けると、ここで説明した二重の所有者を防ぐ仕組みが働かなくなります。

<a id="ch14-observe-boot-initial-sync-pdc" name="ch14-observe-boot-initial-sync-pdc"></a>

#### 2.8.3 Directory Service ログの役割関連イベントの表示

操作マスターを持つ DC の起動完了、初期同期の遅延、PDC エミュレーターの強制取得などは、**イベントビューアー（`eventvwr.msc`）** の `Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service）ログに、起動完了ならイベント ID `1000`、初期同期の遅延なら `2092`、PDC エミュレーターの強制取得などに伴う記録なら `1586` として記録されます。`Filter Current Log...`（現在のログをフィルター）または `Get-WinEvent` で対象イベントを表示できます。

```powershell
Get-ADDomain -Server dc01 |
    Select-Object DNSRoot, PDCEmulator, RIDMaster, InfrastructureMaster | Format-List
Get-WinEvent -FilterHashtable @{LogName='Directory Service'; Id=1000,1586,2092} `
    -MaxEvents 6 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, ProviderName -AutoSize
```

<a id="ch14-screen-verify-13-15" name="ch14-screen-verify-13-15"></a>

![画面14-12 イベントビューアーで見た Directory Service ログ（AD DS 起動完了のイベント 1000）](../images/captures/VERIFY-14-15.png)

**画面14-12**　イベントビューアーで見た Directory Service ログ（AD DS 起動完了のイベント 1000）

[画面14-12](#ch14-screen-verify-13-15)は、操作マスターを持つ DC の `Directory Service` ログに記録された起動完了イベント `1000` のプロパティ画面です。起動完了の `1000` に加えて、役割再開や PDC 引き継ぎに関わる主なイベントは次の表のとおりです。

| イベント ID | ログ名 | ソース | レベル / タスク | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- | --- |
| `1000` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | `Information` / `Service Control` | `Microsoft Active Directory Domain Services startup complete` | AD DS サービスの起動処理が完了した |
| `2092` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | `Warning` / `Replication` | 操作マスター所有者が起動後にパートナーと該当 NC の初期同期を完了できていない | パートナー停止や複製障害により、役割の処理再開が保留されている |
| `1586` | `Directory Service` | `NTDS Replication` | — | NT 4.0 以前のバックアップ ドメイン コントローラー向けの複製チェックポイントを PDC エミュレーターと取れなかった。PDC エミュレーターの強制取得、または旧所有者の直接の複製相手でない DC への転送のときに記録される[[2]](#ch14-ref-2)[[27]](#ch14-ref-27) | PDC の強制取得や非直接パートナーへの転送が発生したことを追える |

再起動後の操作マスターが役割を再開するには該当 NC の初期同期が必要であり、パートナーが停止していて同期できない場合にはイベント `2092` が重要な手がかりになります。

<a id="ch14-transfer-seizure-2679161" name="ch14-transfer-seizure-2679161"></a>

#### 2.8.4 強制取得の危険は役割ごとに違う

強制取得の後に何が問題になるかは、役割によって違います。スキーママスター、ドメイン名前付けマスター、RID マスターは、オブジェクトやプールを作り、その結果をディレクトリに残す役割です。分断された複製の島のそれぞれにこれらの所有者がいて独立に仕事をすると、島をつなぎ直した時点で、重複して矛盾するスキーマの定義、ドメイン、RID の範囲がすでにできてしまいます[[3]](#ch14-ref-3)。特に RID の範囲が重なると、同じ SID を持つ別々のアカウントが生まれ、一方が他方の権限を得てしまいます（[2.4.1節](#ch14-rid-master-ef834cd)）。このため、**RID マスター、スキーママスター、ドメイン名前付けマスターのいずれかを強制取得した場合、元の所有者の DC は原則として二度とそのまま元のネットワークへ戻してはなりません**[[3]](#ch14-ref-3)[[24]](#ch14-ref-24)。

PDC エミュレーターとインフラストラクチャマスターは、処理の結果として残し続ける一意のデータを持たないので、2台が一時的に所有者になっても、島をつなぎ直した後に恒久的なデータ破損は起こさないとされます[[3]](#ch14-ref-3)。ただし、その間に認証、時刻、参照の食い違いは起こり得るので、旧所有者を検証なしで戻すことはできません。強制取得した旧所有者のハードウェアや仮想マシンを再利用する場合は、ネットワークから切り離したままディスクを初期化して OS を入れ直すか、強制的に降格します。そのうえで、稼働中の DC 側で旧 DC の**メタデータクリーンアップ**（サーバーオブジェクト・NTDS Settings・DNS レコードの削除）を完了させ、新しい DC として改めて昇格させます[[3]](#ch14-ref-3)[[24]](#ch14-ref-24)。バックアップから復元しないのは、復元すると、その DC が再び役割の所有者として戻ってしまうからです[[3]](#ch14-ref-3)。

ネットワーク分断中に強制取得を行い、その後も旧所有者が稼働し続けたときに起きる問題を[図14-15](#figure-14-operations-masters-19)に示します。

<a id="figure-14-operations-masters-19" name="figure-14-operations-masters-19"></a>

![図14-15 2つの島に所有者が2台できたとき](../images/14-operations-masters-19.png)

**図14-15**　2つの島に所有者が2台できたとき

[図14-15](#figure-14-operations-masters-19)では、ネットワークが分断された状態で強制取得を実行すると、旧所有者がいる側と新所有者がいる側という2つの島で、それぞれの所有者が独立して処理を進めてしまいます。通信が復旧して2つの島がつながった時点では、スキーマ定義やドメイン登録、RID の割り当て範囲に重複や矛盾がすでに発生してしまっています。一方、PDC エミュレーターとインフラストラクチャマスターは一意なデータを払い出し続ける役割ではないため、一時的に重複しても再接続後に恒久的なデータ破損を残さないとされています。

RID マスターを強制取得すると、新しい所有者は、ドメインで次に割り当てる RID を大きく先へ進めます。旧所有者が最後に割り当てた範囲がまだ複製されていない可能性があり、そのまま割り当てを続けると同じ範囲を二度割り当てて SID が重複するおそれがあるからです。進める量は、`Move-ADDirectoryServerOperationMasterRole` では 30,000、Ntdsutil の `roles` のコマンドでは 10,000 と明記されています[[3]](#ch14-ref-3)。これは、DC が一度に受け取る 500 の範囲とも、フォレストの回復で行う RID の引き上げ（[3.1.3節](#ch14-functional-level-recovery-5674560)）とも別の数値です。強制取得を繰り返せば、そのたびにこの分の RID が使われないまま失われるので、RID マスターの強制取得は、旧所有者を戻せないと確信できる場合に限ります[[3]](#ch14-ref-3)。

RID マスターを強制取得した際に未割り当て範囲の開始位置がどれだけ先へ進むかを、[4.5節](#ch14-observe-transfer-seizure)の[画面14-19a](#ch14-screen-verify-13-05-a)・[画面14-19d](#ch14-screen-verify-13-05-d)の実測値を使って[図14-16](#figure-14-operations-masters-16)に示します。

<a id="figure-14-operations-masters-16" name="figure-14-operations-masters-16"></a>

![図14-16 強制取得で RID の開始位置が進む](../images/14-operations-masters-16.png)

**図14-16**　強制取得で RID の開始位置が進む

[図14-16](#figure-14-operations-masters-16)のとおり、強制取得の前後でドメインの未割り当て RID の開始位置は 6100 から 16100 へと 10,000 だけ先へ進みます。その間の 6100 から 16099 までの RID はどの DC にも割り当てられず、二度と使えない空き番になります。スキップされる幅は Ntdsutil では 10,000、`Move-ADDirectoryServerOperationMasterRole` では 30,000 と定められています。

強制取得で移るのは役割の責任だけです。失われた旧所有者が行った更新のうち、ほかの DC に複製される前のものは、新しい所有者も持っていません。強制取得は、失われた DC のディスクから未複製の変更を読み戻す操作ではないので、役割が使えるようになっても、旧所有者が最後に行ったスキーマの変更、ドメインの追加・削除、RID の範囲の割り当てが残っているとは限りません。RID マスターの強制取得で範囲を大きく進めるのは、この最後の割り当てがわからないためです。なお、隔離ネットワークでのフォレスト回復中に、障害前に RID マスターでなかった DC で RID マスターを強制取得すると、複製相手との初期同期に失敗しても強制取得を続けるか尋ねる確認が出ますが、隔離中は相手がいないためそのまま続行できます[[24]](#ch14-ref-24)。

実機で確かめる：[4.5 強制取得の前後で所有者と RID プールを確認する](#ch14-observe-transfer-seizure)

<a id="ch14-transfer-seizure-2498a20" name="ch14-transfer-seizure-2498a20"></a>

#### 2.8.5 正常な降格、強制的な降格、復元

役割を持つ DC を正常に降格すると、降格の処理は、その DC が持つ役割をフォレストの既存の DC に移します[[3]](#ch14-ref-3)。ただし、移す先は降格の処理が選ぶので、負荷、場所、バックアップ、ネットワークについて計画した配置とは一致しないことがあります。特定の DC に役割を置きたい場合は、降格の前に、その DC へ明示的に転送しておいてください[[3]](#ch14-ref-3)[[4]](#ch14-ref-4)。降格の処理では、役割の移動と並行してサーバーオブジェクトや DNS レコードの整理も行われます（[第24章](24-installation-promotion.md#ch24-role-and-promotion)）。

`Uninstall-ADDSDomainController -ForceRemoval` などで DC を強制的に降格した場合は、協調した転送が行われないので、役割の所有者は、管理者が別の DC に割り当て直すまで無効な状態で残ることがあります[[3]](#ch14-ref-3)。強制降格の後は、ほかの DC でその DC のメタデータを削除し、DNS のレコード、サーバーオブジェクトと NTDS Settings、アプリケーション NC のインフラストラクチャマスターの所有者が残っていないかを調べ、必要な役割を健全な DC に強制取得してください。

障害を起こした役割の DC をバックアップから復元して戻すことと、同じ機械を新しい DC として昇格し直すことは、結果が大きく違います。前者では、DC はバックアップの時点の役割の所有者として戻ります[[3]](#ch14-ref-3)。後者では、同じコンピューター名を使っても、ディレクトリの中では新しいディレクトリシステムエージェント（DSA）と新しいデータベースを持つ別の DC であり、改めて転送しない限り役割は持ちません。強制取得した後の旧所有者を戻すなら、後者の方法をとります（[2.8.4節](#ch14-transfer-seizure-2679161)）。どちらの方法をとったか、メタデータクリーンアップをしたか、役割をどこへ移したかを記録しておくと、後で所有者の表示を調べるときに、食い違いの理由がわかります。

強制取得の後に旧所有者のマシンを再び DC として扱うとき、バックアップ復元と再昇格とで結果がどう分かれるかを[図14-17](#figure-14-operations-masters-17)で比較します。

<a id="figure-14-operations-masters-17" name="figure-14-operations-masters-17"></a>

![図14-17 旧所有者を戻す2つの方法](../images/14-operations-masters-17.png)

**図14-17**　旧所有者を戻す2つの方法

[図14-17](#figure-14-operations-masters-17)から分かるとおり、バックアップから復元すると旧所有者はバックアップ時点の役割所有者として戻ってしまうため、強制取得した新しい DC と役割が重複してしまいます。これに対して、ディスクの初期化または強制降格を行ったうえで稼働中の DC 側からメタデータを削除し、新たに DC として昇格させれば、新しい DSA とデータベースを持つ別個の DC として参加します。改めて役割を転送しない限り所有権を持たないため、強制取得後の旧所有者を再利用するときは必ず再昇格の手順をとります。

<a id="ch14-transfer-seizure-361d6cb" name="ch14-transfer-seizure-361d6cb"></a>

#### 2.8.6 役割を移すときの権限と記録

役割の転送と強制取得に必要な権限は、役割ごとに異なります。既定のグループ権限と対応する拡張権利は次のとおりです[[3]](#ch14-ref-3)[[23]](#ch14-ref-23)。

| 役割 | 格納先 NC・オブジェクト | 転送・強制取得に必要な既定のグループ | ACL 上の拡張権利 |
| --- | --- | --- | --- |
| Schema master | スキーマ NC のルート（`CN=Schema,CN=Configuration,...`） | **Schema Admins** | `Change-Schema-Master`（`e12b56b6-0a95-11d1-adbb-00c04fd8d5cd`） |
| Domain naming master | 構成 NC の `CN=Partitions` | **Enterprise Admins** | `Change-Domain-Master` |
| PDC emulator | ドメイン NC のルート | 対象ドメインの **Domain Admins**（またはフォレストの Enterprise Admins） | `Change-PDC` |
| RID master | ドメイン NC の `CN=RID Manager$,CN=System` | 対象ドメインの **Domain Admins**（またはフォレストの Enterprise Admins） | `Change-RID-Master` |
| Infrastructure master | ドメイン NC またはアプリケーション NC の `CN=Infrastructure` | ドメイン NC は **Domain Admins**、フォレスト全体・アプリケーション NC は **Enterprise Admins** | `Change-Infrastructure-Master` |

特にスキーママスターについては、公開資料で `Schema Admins` と `Enterprise Admins` が併記されることがありますが[[23]](#ch14-ref-23)、Windows Server 2025 の既定のスキーマ NC の ACL で `Change-Schema-Master` 拡張権利を持つのは `Schema Admins`（および `SYSTEM`）のみです。`Enterprise Admins` 単体のメンバーでは `Move-ADDirectoryServerOperationMasterRole -OperationMasterRole SchemaMaster` が `Access is denied` で拒否され、`Schema Admins` のメンバーシップが必須となります。いずれもドメインやフォレスト全体を変えられる強い特権であるため、業務アプリケーションのアカウントには与えず、作業時だけ特権を使用する運用をとります。

役割を移したときは、次の項目を記録してください。

| 記録する項目 | 内容 |
| --- | --- |
| 元と先の DC | 役割を手放した DC と、引き継いだ DC |
| 役割と対象 | 移した役割と、対象のドメイン・フォレスト・NC |
| 操作した人 | 操作したアカウント |
| 転送か強制取得かの区別 | どちらの操作を行ったか |
| DC の状態 | 元の DC の状態と、新しい DC の同期の状態 |
| 時刻 | 開始と完了の時刻 |
| 結果 | エラーの全文と、変更後の所有者の確認結果 |

RID マスターでは、強制取得の回数と、それで進んだ RID の量も記録します。強制取得のたびに RID が失われるので（[2.8.4節](#ch14-transfer-seizure-2679161)）、記録があれば失った量を後から計算できます。また、操作を再試行する前に、前回の操作が実行されなかったのか、移動は済んでいて確認だけが失敗したのかを、この記録から判断してください。移動が済んでいるのに強制取得をやり直せば、RID がさらに失われます。

変更の結果を示す証跡としては、管理ツールが成功を表示した画面だけでは足りません。その表示は、ツールが問い合わせた 1台の DC の状態にすぎないからです（[4.6.2節](#ch14-diagnosis-45f122b)）。複数の DC での所有者の情報、DNS の登録、役割に依存する処理の成否、イベント、時刻と複製の状態を合わせて残します。特権の操作の記録や、認証・ネットワークのキャプチャには、攻撃者に役立つ情報が含まれます。役割の一覧を見せる相手と、キャプチャの保存先は、必要な人に限ってください。

<a id="ch14-observe-move-fsmo-force-param" name="ch14-observe-move-fsmo-force-param"></a>

#### 2.8.7 Move-ADDirectoryServerOperationMasterRole のパラメーターとフォレスト役割所有者の表示

転送と強制取得の両方に使われる `Move-ADDirectoryServerOperationMasterRole` の主要パラメーター（`-Force` を含む）と、フォレスト単位の 2役割の所有者は、PowerShell で次のように表示できます（[2.8.1節](#ch14-transfer-seizure-7b461bc)）。

```powershell
(Get-Command Move-ADDirectoryServerOperationMasterRole).Parameters.Keys |
    Where-Object { $_ -in 'Identity', 'OperationMasterRole', 'Force', 'Confirm' } |
    Sort-Object
Get-ADForest -Server dc01 | Select-Object SchemaMaster, DomainNamingMaster | Format-List
```

<a id="ch14-screen-verify-13-18" name="ch14-screen-verify-13-18"></a>

![画面14-13 Move-ADDirectoryServerOperationMasterRole の主要パラメーターとフォレスト2つの役割所有者](../images/captures/VERIFY-14-18.png)

**画面14-13**　Move-ADDirectoryServerOperationMasterRole の主要パラメーターとフォレスト2つの役割所有者

[画面14-13](#ch14-screen-verify-13-18)では、`Move-ADDirectoryServerOperationMasterRole` が `Identity`・`OperationMasterRole`・`Force`・`Confirm` パラメーターを持ち、現在の `SchemaMaster` と `DomainNamingMaster` がともに `DC01` であることが確認できます。通常の転送では `-Force` を付けずに実行し、`-Force` は旧所有者が恒久的に復旧不能なときの強制取得に限って使用します。

`-Force` スイッチの有無（ON／OFF）と、実行アカウントの権限有無によって変わる動作を整理します。

| 条件・スイッチ | 状態 | 実行時の動作と結果 |
| --- | --- | --- |
| `-Force` なし（OFF：通常転送） | 旧所有者が稼働中 | 旧所有者と新所有者が協調して未複製の変更を同期してから `fSMORoleOwner` を引き渡す。旧所有者が停止中ならエラーで中止する |
| `-Force` あり（ON：強制取得） | 旧所有者が恒久喪失 | 通常転送を試みて失敗した後、新所有者が単独で `fSMORoleOwner` を書き換える（RID マスターは未割り当てプールが進む。スキーマ、ドメイン名前付け、RID の各マスターでは、旧所有者を元のネットワークへ戻さない） |
| 必要権限あり（`Schema Admins` / `Enterprise Admins` / `Domain Admins`） | 対象役割の拡張権利あり | 役割ごとの対象オブジェクトの `fSMORoleOwner` 書き換えが許可され、移動が完了する |
| 必要権限なし（例：`SchemaMaster` を `Enterprise Admins` のみで実行） | 拡張権利なし | スキーマ NC ルートの `Change-Schema-Master` 権限がないため `Access is denied` で拒否され、所有者は変わらない |

さらに詳しく：[3.1 機能レベル、Windows Server 2025、フォレストの回復](#ch14-functional-level-recovery)

実機で確かめる：[4.5 強制取得の前後で所有者と RID プールを確認する](#ch14-observe-transfer-seizure)（[4.5.1節](#ch14-screen-verify-13-05-a-section)〜[4.5.4節](#ch14-screen-verify-13-05-d-section)）

<a id="ch14-observations" name="ch14-observations"></a>

### 2.9 状態の確認に使う値とコマンド

操作マスターの調査では、`fSMORoleOwner` は所有者の記録、`rIDAllocationPool` などは RID の割り当て範囲、SRV ターゲットは DNS 上の探索先というように、値と記録ごとに示す状態が異なります。主な確認対象とコマンドを次の表にまとめます。

| 値・状態 | 意味 | 確認方法・コマンド | 説明と実例の節 |
| --- | --- | --- | --- |
| `fSMORoleOwner` | 役割の所有者である DC の NTDS Settings の DN。役割の処理の成否は示さない | `Get-ADObject -Properties fSMORoleOwner` | [2.2.1節](#ch14-role-owner-ec3f212)、[2.2.2節](#ch14-screen-verify-13-01-section) |
| 主要な 5つの役割の所有者 | 問い合わせ先 DC が知っている主要な 5役割の所有者。アプリケーション NC の役割は含まれない | `netdom query fsmo`、`Get-ADForest`、`Get-ADDomain`、`dcdiag /test:knowsofroleholders /v` | [2.2.3節](#ch14-role-owner-5d971a4)、[2.2.4節](#ch14-screen-verify-13-02-section) |
| `rIDAllocationPool`・`rIDPreviousAllocationPool`・`rIDNextRID` | その DC に割り当てられた RID の範囲と、割り当ての進み具合 | `dcdiag /test:ridmanager /v`、`Get-ADObject` | [2.4.2節](#ch14-rid-master-1597eaf)、[4.3.1節](#ch14-screen-verify-13-03-section)、[4.3.2節](#ch14-observe-rid-request) |
| PDC エミュレーター専用の SRV ターゲット | DNS で PDC エミュレーターを探索したときの候補。所有者属性とは別の経路で更新される | `Resolve-DnsName -Name _ldap._tcp.pdc._msdcs.<ドメイン> -Type SRV` | [2.2.3節](#ch14-role-owner-5d971a4)、[4.6.2節](#ch14-diagnosis-45f122b) |

実機で確かめる：[4.3 RID マスターと DC ごとの RID プールを確認する](#ch14-observe-rid-master)、[4.2 管理ツールと PowerShell で操作マスターの所有者を確認して転送する](#ch14-ho-entry)

<a id="ch14-details" name="ch14-details"></a>

## 3. 詳細：機能レベル・回復と RID 空間の内部仕様

<a id="ch14-functional-level-recovery" name="ch14-functional-level-recovery"></a>

### 3.1 機能レベル、Windows Server 2025、フォレストの回復

前提：[2.3 フォレストの役割：スキーママスターとドメイン名前付けマスター](#ch14-forest-roles)、[2.4 RID マスター](#ch14-rid-master)、[2.8 役割の転送と強制取得](#ch14-transfer-seizure)

機能レベルの変更、Windows Server 2025 の導入、フォレストの回復は、いずれも役割を持つ DC を起点に行う作業を含みますが、役割の仕組みそのものは変わりません。

<a id="ch14-functional-level-recovery-25c123b" name="ch14-functional-level-recovery-25c123b"></a>

#### 3.1.1 機能レベルの変更と任意機能

機能レベル（[第23章](23-functional-levels.md#ch23-raise-prerequisites)）の変更も、役割を持つ DC を対象に行われます。たとえば機能レベルを下げる手順では、前提として、ドメインの機能レベルなら PDC エミュレーターを持つ DC に、フォレストの機能レベルならスキーママスターを持つ DC に接続できることが挙げられています[[18]](#ch14-ref-18)。機能レベルは、そのドメインやフォレストに置ける DC の OS と、使えるディレクトリの機能を決めるものであり、メンバーサーバーやクライアントの OS は制限しません。また、PDC エミュレーターの DC を 2025 にしても、ドメインの機能レベルが自動的に 2025 になることはありません。機能レベルはすべての DC の条件がそろった後に管理者が上げるものだからです。

機能レベルを 2025 にすると、2016、2019、2022 の DC はそのドメインやフォレストに置けなくなります。Windows Server 2019 と 2022 には独自の機能レベルがなく、これらのバージョンで最も高い機能レベルは 2016 でした。逆に、2025 の DC を導入するには、ドメインとフォレストの機能レベルが 2016 以上でなければなりません[[8]](#ch14-ref-8)。そのため、2025 の DC を追加する前には、役割を持つ DC の OS ではなく、現在のドメインとフォレストの機能レベルを、機能レベルの資料の対応表で確かめる必要があります。

任意機能の中には、有効にするときに役割を持つ DC や構成 NC の更新が関わるものもありますが、役割を持つ DC が条件を満たしているだけでは有効にできません。たとえば 32KB ページの任意機能は、機能レベルが 2025 であることに加えて、フォレストのすべての DC が 2025 で 32KB に対応したデータベースを持つことを条件にします（[第4章](04-database-32k-pages.md#ch04-enablement-prerequisites)）。スキーママスター、PDC エミュレーター、GC の DC だけを 2025 にした構成では、ほかの DC が条件を満たさないので有効にできません[[9]](#ch14-ref-9)。

<a id="ch14-functional-level-recovery-a0da63b" name="ch14-functional-level-recovery-a0da63b"></a>

#### 3.1.2 Windows Server 2025 で確かめる項目

Windows Server 2025 を導入しても、5つの役割の仕組みは変わらず、役割がクラスターのように自動で引き継がれるようになるわけでもありません。変わるのは確かめる項目で、DC の OS、スキーマのバージョン（91）、ドメインとフォレストの機能レベル（2025）、32KB ページの任意機能、GC と RODC の配置、バックアップの形式が加わります。たとえば 32KB ページの任意機能を有効にした後は、32KB 形式のバックアップだけが復元に使えます[[9]](#ch14-ref-9)。役割を持つ DC のバックアップに加えて、各ドメインを回復できるバックアップがあるかも確かめておく必要があります[[8]](#ch14-ref-8)[[9]](#ch14-ref-9)。

<a id="ch14-functional-level-recovery-5674560" name="ch14-functional-level-recovery-5674560"></a>

#### 3.1.3 フォレストの回復での役割と RID

フォレストの回復では、各ドメインで信頼できるバックアップから書き込み可能な DC を 1台ずつ復元し、フォレストルートドメインの最初の DC ではすべての役割を、子ドメインではドメインの役割を強制取得します。役割をいったんその DC に集めて、回復のこの段階でどの DC が役割を持つかを確定させるためです[[10]](#ch14-ref-10)。続いて、まだ割り当てていない RID の範囲を 100,000 引き上げます（環境の平均 RID 消費量から 100,000 では不足すると判断される場合は安全な最小の増分に調整しますが、RID は有限なリソースなので必要以上に大きく進めません[[10]](#ch14-ref-10)）。バックアップの後に作られたアカウントは回復で消えますが、その SID に与えた権限は ACL などに残っている可能性があり、同じ RID を新しいアカウントに発行すると、その権限が新しいアカウントに渡ってしまうからです[[10]](#ch14-ref-10)。この引き上げは、強制取得のときにツールが行う 10,000 や 30,000 の増分（[2.8.4節](#ch14-transfer-seizure-2679161)）とは別の手順で、回復の手順では強制取得の後にも行います。このほか、パスワードのリセット、DNS、SYSVOL の[権限のある同期](../GLOSSARY.md#term-sysvol-authoritative-sync)（authoritative synchronization）、GC の扱いも、回復の手順に含まれます[[10]](#ch14-ref-10)。

ドメイン全体の未割り当て範囲を引き上げる操作と、復元した DC が手元に持つ範囲を捨てる操作は別です。Windows Server バックアップなどで [System State](../GLOSSARY.md#term-system-state)（システム状態）の復元を実行した DC では、復元の過程でローカルの RID プールはすでに無効化されています[[10]](#ch14-ref-10)。一方、仮想マシンのスナップショットなど System State の復元を伴わない方法で DC を戻した場合や、手元の範囲を明示的に破棄する必要がある場合には、[rootDSE](../GLOSSARY.md#term-rootdse) の `invalidateRidPool` 操作を実行してローカル範囲を無効化します[[10]](#ch14-ref-10)[[21]](#ch14-ref-21)。無効化後は、その DC で最初にセキュリティプリンシパルを作る操作がエラーになり、DC が新しい範囲を要求します。新しい範囲を取得できれば、再試行で作成できます。無効化は対象 DC の System ログの Directory-Services-SAM イベント 16654 で確認してください[[21]](#ch14-ref-21)。捨てた範囲は再利用されません。日常の接続障害の対処には、この操作を使わないでください。

<a id="ch14-rid-master-da002ef" name="ch14-rid-master-da002ef"></a>

### 3.2 RID の異常な消費、上限の保護、RID 空間の拡張

前提：[2.4 RID マスター](#ch14-rid-master)

既定の構成では、1つのドメインで発行できる RID は約 10億（2^30）です[[6]](#ch14-ref-6)。また、DC が次の RID 範囲を要求する時点について、Microsoft Learn のトラブルシューティング資料（KB816099）は「80% を使った時点」としています[[25]](#ch14-ref-25)。Windows Server 2025 の既定の 500個の範囲では、残りが半分を下回った時点で要求されます（[4.3.2節](#ch14-observe-rid-request)）。普通に使えば RID 空間が尽きることはありませんが、次のような原因で RID が大量に無駄になる事例が知られています[[6]](#ch14-ref-6)。

- プロビジョニングのソフトウェアやスクリプトの誤りによるアカウントの大量作成
- 委任された利用者による、使われないグループの大量作成
- DC の降格・復元・メタデータクリーンアップの繰り返し
- フォレストの回復
- RID プールの無効化の頻繁な実行
- `RID Block Size` の誤った引き上げ

RID マスターの強制取得も、そのたびに範囲を大きく進めます（[2.8.4節](#ch14-transfer-seizure-2679161)）。さらに、アカウントの作成に失敗しても RID は消費されます。たとえば、複雑さの要件を満たさないパスワードでユーザーを作ろうとして失敗した場合です。この問題は修正されていないので[[6]](#ch14-ref-6)、作成に成功した件数が少なくても、RID の消費が少ないとは限りません。

Windows Server 2012 以降には、RID の消費を知らせるイベントと、使い切る前に割り当てを止める保護が加わりました。どのイベントも、システムログにソース Directory-Services-SAM で記録されます。主なイベントとその意味を次に示します[[6]](#ch14-ref-6)。

| イベント ID | 種類 | 意味 |
|---|---|---|
| 16653 | 警告 | `RID Block Size` に上限の 15,000 を超える値が設定されている（是正されるまで起動ごとに記録され、15,000 として扱われる） |
| 16654 | 情報 | DC の RID プールが無効にされた（バックアップからの復元、仮想マシンのスナップショットからの復元、管理者による無効化） |
| 16655 | 情報 | ドメイン全体の RID の上限が引き上げられた（後述の 31ビット目の解放） |
| 16656 | 警告 | ドメインの RID の消費が人為的な上限に近づいた。上限に達すると割り当てが止まる |
| 16657 | エラー | 人為的な上限に達し、RID マスターが新しい範囲の割り当てを止めた |
| 16658 | 警告 | ドメイン全体の RID の消費が節目を越えた。全体の 10% を使った時点で記録され、その後は残りの 10% を使うたびに記録される |

16658 が記録されるのは、少なくとも約 1億の RID が割り当てられたときであり、普通の運用では起こりません[[6]](#ch14-ref-6)。既定の 30ビットの RID 空間では、107,374,182番目の RID を含む範囲を割り当てたときに最初の 16658 が記録されます。残りが減るほど 10% の幅は小さくなるので記録の間隔は縮まり、最後の節目の 100,000 まで合わせて 110回記録されます。ただし、記録は 1時間に 1回までに抑えられます。31ビット目を解放したドメインでは、最初の節目は 214,748,365番目で、記録は 117回です[[6]](#ch14-ref-6)。どのイベントも、メッセージに含まれる残数やしきい値と記録の日時を、アカウントを作った処理や管理者の操作と突き合わせると、消費の原因を探す手がかりになります。

人為的な上限は、ドメイン全体の RID の残りが 10% になる位置に固定されています。既定のドメインでは 966,367,640番目（残り 107,374,183個）、31ビット目を解放したドメインでは 1,932,735,282番目（残り 214,748,365個）の RID です。上限の 1% 以内に入ると、範囲を要求した DC がイベント 16656 を記録します。RID マスターが上限の位置を含む範囲を割り当てると、`CN=RID Manager$` の `msDS-RIDPoolAllocationEnabled` を FALSE にし、イベント 16657 を記録して、それ以降の範囲の割り当てを止めます。各 DC はすでに受け取った範囲を使い切るまではアカウントを作れますが、その後は作れなくなります。割り当てを再開するには、管理者が RID マスターでこの属性を TRUE にします。RID マスターが次の範囲を割り当てると、属性は既定の未設定に戻ります。再開した後に次の上限はなく、全体の RID を使い切るとフォレストの回復かドメインの移行しか手段がなくなります[[6]](#ch14-ref-6)。

上限に近づいたときの緊急の手段として、Windows Server 2012 以降では、RID の 31ビット目を解放して、ドメイン全体の RID を 2,147,483,648 に倍増できます。この設定は、rootDSE の読み取れない属性 `SidCompatibilityVersion` に保存され、フォレスト全体を以前のバックアップへ回復しない限り元に戻せません。また、解放した範囲の RID から作った SID にはアプリケーションの互換性の問題がありうるため、Microsoft は、上限の保護と組み合わせて枯渇を防ぐためだけに使い、残りが十分ある環境で予防的に設定しないよう警告しています。Windows Server 2003 と 2008 の DC は解放後に RID を発行できず、2008 R2 の DC は KB2642658 の修正が必要です。これらの要件は機能レベルでは強制されません[[6]](#ch14-ref-6)。

解放は、Windows Server 2012 以降の RID マスターに LDP で接続し、DN を空にした rootDSE への変更として、`SidCompatibilityVersion` に値 1 を追加して行います。解放されたかどうかは、`dcdiag /test:ridmanager /v` の `Available RID Pool for the Domain` の上限が 1073741823 から 2147483647 に変わったことと、RID マスターのイベント 16655 で確かめます[[6]](#ch14-ref-6)。この属性は `ldp.exe` や Active Directory Service Interfaces（ADSI）エディターでは読めないので、属性の値では確かめられません（[4.3.3節](#ch14-observe-rid-space)）。

RID 上限の保護機能が発動するまでの段階と、その後に管理者が取り得る対処を[図14-18](#figure-14-operations-masters-09)に示します。

<a id="figure-14-operations-masters-09" name="figure-14-operations-masters-09"></a>

![図14-18 RID の上限の保護が働く段階](../images/14-operations-masters-09.png)

**図14-18**　RID の上限の保護が働く段階

[図14-18](#figure-14-operations-masters-09)の段階では、ドメイン全体の RID 残量が 10% に近づくと警告イベントが記録され、人為的な上限を含む範囲を払い出した時点で RID マスターは新規割り当てを停止します。その後も各 DC は手元に受け取り済みの範囲を使い切るまでアカウント作成を続けられます。割り当てを再開するには対象属性を TRUE に変更しますが、一度解除すると次の上限は働きません。さらに 31ビット目を解放する操作はフォレスト回復なしには戻せない緊急手段であり、いずれの段階でも RID マスターを強制取得しても問題は解消せず、むしろ RID を余計に消費します。

RID の上限の保護は、ドメイン全体の RID 空間に対する仕組みで、32KB ページの任意機能や機能レベルの設定とは独立しています。割り当ての停止を解除したり 31ビット目を解放したりする前に、RID を大量に消費している作成処理、復元、設定を見つけて止めてください。止めないと、増やした分もいずれ使い切ります。

アカウントを作れないという同じ症状でも、RID に関する原因は 4通りあります。RID マスターが止まっている、特定の DC が手元の範囲を使い切った、ドメイン全体の RID を使い切った、上限の保護が働いて割り当てが止まっている、のどれかです。RID マスターの強制取得で直るのは 1つ目だけで、ほかの場合に強制取得すると、範囲を大きく進める分（2.8.4節）だけ RID をさらに消費します。最初に `dcdiag /test:ridmanager` とイベントで、どの状態かを見分ける必要があります。

アカウントを作成できないときの RID 関連の 4つの原因と、それぞれに強制取得が有効かどうかを[図14-19](#figure-14-operations-masters-20)で対比します。

<a id="figure-14-operations-masters-20" name="figure-14-operations-masters-20"></a>

![図14-19 アカウントを作れない原因と強制取得](../images/14-operations-masters-20.png)

**図14-19**　アカウントを作れない原因と強制取得

[図14-19](#figure-14-operations-masters-20)のように、RID マスターの強制取得で解消するのは RID マスター自身が停止している場合だけです。特定 DC の手元範囲の枯渇、ドメイン全体の RID 枯渇、上限保護による割り当て停止という他の 3つの原因では強制取得しても直らず、開始位置が大きく先へ進む分だけ残りの RID をさらに失います。どの状態に当てはまるかは、`dcdiag /test:ridmanager` の出力とイベントログで事前に切り分ける必要があります。

<a id="ch14-observe-rid-block-events" name="ch14-observe-rid-block-events"></a>
<a id="ch14-observe-rid-invalidate-events" name="ch14-observe-rid-invalidate-events"></a>

#### 3.2.1 RID ブロックサイズ設定と System ログの RID 関連イベントの表示

`RID Block Size` のレジストリ設定、System ログに記録される RID 関連イベント、`CN=RID Manager$` の `rIDAvailablePool` は、次のコマンドでまとめて表示できます（[3.1.3節](#ch14-functional-level-recovery-5674560)）。

- `NTDS\RID Values` 配下の `RID Block Size` レジストリ設定
- **イベントビューアー（`eventvwr.msc`）** の `Windows Logs` → `System`（Windows ログ → システム）に記録される RID 関連イベント（イベント ID `16645,16646,16647,16648,16653,16654,16655,16656,16657,16658` で絞り込み）
- `CN=RID Manager$` の `rIDAvailablePool`

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\RID Values' -ErrorAction SilentlyContinue |
    Select-Object 'RID Block Size' | Format-List
Get-WinEvent -FilterHashtable @{LogName='System'; ProviderName='Microsoft-Windows-Directory-Services-SAM'; Id=16645,16646,16647,16648,16653,16654,16655,16656,16657,16658} `
    -MaxEvents 10 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, ProviderName -AutoSize
$dom = (Get-ADDomain -Server dc01).DistinguishedName
Get-ADObject "CN=RID Manager`$,CN=System,$dom" -Server dc01 -Properties rIDAvailablePool |
    Format-List Name, rIDAvailablePool
```

<a id="ch14-screen-verify-13-14" name="ch14-screen-verify-13-14"></a>

![画面14-14a NTDS\RID Values の RID ブロックサイズ設定と System ログの RID イベント（16645〜16658）](../images/captures/VERIFY-14-14.png)

**画面14-14a**　NTDS\RID Values の RID ブロックサイズ設定と System ログの RID イベント（16645〜16658）

<a id="ch14-screen-verify-13-14-ev" name="ch14-screen-verify-13-14-ev"></a>

![画面14-14b イベントビューアーの System ログで セキュリティアカウント管理（SAM）の RID イベント 16647・16648 を絞り込んだ一覧](../images/captures/VERIFY-14-14-ev.png)

**画面14-14b**　イベントビューアーの System ログで セキュリティアカウント管理（SAM）の RID イベント 16647・16648 を絞り込んだ一覧

<a id="ch14-screen-verify-13-14-ev-prop" name="ch14-screen-verify-13-14-ev-prop"></a>

![画面14-14c イベントビューアーのイベントのプロパティ（全般タブ）で確認した SAM イベント 16648](../images/captures/VERIFY-14-14-ev-prop.png)

**画面14-14c**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した SAM イベント 16648

<a id="ch14-screen-verify-13-19" name="ch14-screen-verify-13-19"></a>

![画面14-15 System ログの RID 関連イベント確認と CN=RID Manager$の rIDAvailablePool](../images/captures/VERIFY-14-19.png)

**画面14-15**　System ログの RID 関連イベント確認と CN=RID Manager$の rIDAvailablePool

[画面14-14a](#ch14-screen-verify-13-14)では、`NTDS\RID Values` の `RID Block Size` が `0`（既定の 500個を使用）であることがわかります。イベントビューアーの `Windows Logs` → `System` で **［現在のログをフィルター］**（`Filter Current Log...`）→ **［XML］** タブ → **［手動でクエリを編集する］** に次の XPath 1.0 式（`Get-WinEvent -LogName 'System' -FilterXPath` でも共用可能）を指定すると、[画面14-14b](#ch14-screen-verify-13-14-ev)のように `Microsoft-Windows-Directory-Services-SAM` のイベント `16647`（新しい RID プール要求の開始）と `16648`（割り当ての正常完了）が対になって記録された一覧を確認でき、[画面14-14c](#ch14-screen-verify-13-14-ev-prop)の **［イベントのプロパティ］**（**［全般］** タブ）ではイベント `16648` の完了メッセージを確認できます。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。さらに `CN=RID Manager$` の `rIDAvailablePool`（`4611686014132425708`＝`5100 to 1073741823`）もあわせて確認でき、[画面14-15](#ch14-screen-verify-13-19)でも RID プール無効化のイベント `16654` が記録されていない平常状態であることを確かめられます。

```xml
*[System[Provider[@Name='Microsoft-Windows-Directory-Services-SAM'] and (EventID>=16645 and EventID<=16658)]]
```

イベントビューアーの `System` ログで確認する主な RID 関連イベントと、`RID Block Size` レジストリ設定の違いを整理します。

| イベント ID | ログ名 | ソース | 主な記録内容 | 分かることと対処 |
| --- | --- | --- | --- | --- |
| `16647` | `System` | `Microsoft-Windows-Directory-Services-SAM` | DC が RID マスターへ新しい RID プールの要求を開始 | 現在のプール残数が減り、次のブロックを要求した |
| `16648` | `System` | `Microsoft-Windows-Directory-Services-SAM` | 新しい RID プールの要求が正常に完了 | RID マスターとの RPC と複製が正常に完了した |
| `16645` | `System` | `Microsoft-Windows-Directory-Services-SAM` | DC が持つ最後の RID を割り当て終え、新しい RID プールを取得できなかった | RID マスターが動いていて到達できることを確認する。届かない原因（ネットワーク、名前解決、RID マスターの停止）を解消し、RID マスターへの接続を回復する[[28]](#ch14-ref-28) |
| `16646` | `System` | `Microsoft-Windows-Directory-Services-SAM` | 計算された RID が、その DC の現在の RID プールの範囲外だった | 対象 DC の RID プールを無効化して、新しいプールを取得させる（無効化の注意は[3.1.3節](#ch14-functional-level-recovery-5674560)）[[28]](#ch14-ref-28) |
| `16654` | `System` | `Microsoft-Windows-Directory-Services-SAM` | DC 復元などに伴い現在の RID プールを無効化 | 復元時の重複防止機構が働いた |
| `16653` / `16655` | `System` | `Microsoft-Windows-Directory-Services-SAM` | `RID Block Size` 15,000 超過警告（`16653`）、または 31ビット目解放による RID 空間倍増（`16655`） | レジストリ設定値の是正（`16653`）や意図しない空間拡張の有無確認（`16655`）を行う |
| `16656` / `16657` / `16658` | `System` | `Microsoft-Windows-Directory-Services-SAM` | 人為的上限接近（`16656`）、上限到達による割り当て停止（`16657`）、10% 消費節目（`16658`） | 異常なアカウント作成ループなど大量消費の原因を早急に特定して止める |

| `RID Block Size` の状態 | 1回の割り当て個数 | 動作への影響 |
| --- | --- | --- |
| 未設定（既定・OFF） | 500個 | 通常運用向け。RID の無駄な消費を抑えつつ十分な余裕を確保する |
| 明示設定（ON） | 指定値（最大 15,000個） | 大量アカウント作成時の要求頻度は下がるが、強制取得や障害破棄時に失われる RID 数が増える |

実機で確かめる：[4.3.3 RID 空間の拡張と上限の保護の状態を確かめる](#ch14-observe-rid-space)、[4.4 ユーザー作成失敗時でも RID が消費され削除後も再利用されないことを確認する](#ch14-observe-rid-consume-no-reuse)

<a id="ch14-values" name="ch14-values"></a>

### 3.3 設定値・既定値・上限の一覧

前提：[2.1 操作マスターの範囲と 5つの役割](#ch14-fsmo-role-scope)〜[2.8 役割の転送と強制取得](#ch14-transfer-seizure)

本章で扱った操作マスター、RID プール、定期処理、通信ポートの設定値・既定値・上限を次の表にまとめます。

| 項目 | 値 | 条件と補足 | 説明している節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| 主要な操作マスター役割の数 | フォレスト 2つの役割 ＋ ドメインごとに 3つの役割 | これとは別に各アプリケーション NC（`DomainDnsZones` など）も独自の `CN=Infrastructure` 所有者を持つ[[2]](#ch14-ref-2)。 | [2.1.2節](#ch14-fsmo-role-scope-47e1cfe)、[2.2.1節](#ch14-role-owner-ec3f212) | [2.2.2節](#ch14-screen-verify-13-01-section)、[2.1.3節](#ch14-observe-all-nc-infra-owners) |
| 役割の転送・強制取得に必要な権限 | スキーマ：`Schema Admins`／名前付け：`Enterprise Admins`／ドメイン 3つの役割：`Domain Admins` | スキーマ NC の `Change-Schema-Master` 拡張権利は既定で `Schema Admins`（と `SYSTEM`）のみが保持[[3]](#ch14-ref-3)[[23]](#ch14-ref-23)。 | [2.8.6節](#ch14-transfer-seizure-361d6cb) | [2.8.7節](#ch14-observe-move-fsmo-force-param) |
| DC が 1回に受け取る RID 範囲（`RID Block Size`） | 既定 500、上限 15,000 | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\RID Values`（`REG_DWORD`）。15,000 を超える値はイベント 16653 とともに 15,000 として扱われる[[6]](#ch14-ref-6)。 | [3.2節](#ch14-rid-master-da002ef) | [4.3.1節](#ch14-screen-verify-13-03-section)、[3.2.1節](#ch14-observe-rid-block-events) |
| 次の RID 範囲を要求する残数の目安 | KB816099 では 80% を使った時点。Windows Server 2025 の 500個の範囲では残り半分未満で要求 | KB816099 の値は[[25]](#ch14-ref-25)、2025 の値は 4.3.2節の観測。 | [2.4.1節](#ch14-rid-master-ef834cd)、[3.2節](#ch14-rid-master-da002ef) | [4.3.2節](#ch14-observe-rid-request) |
| RID マスター強制取得時に進める未割り当て RID 量 | PowerShell（`-Force`）：30,000／`ntdsutil`：10,000 | 重複割り当て防止のためスキップされる[[3]](#ch14-ref-3)。 | [2.8.4節](#ch14-transfer-seizure-2679161) | [4.5節](#ch14-observe-transfer-seizure) |
| フォレスト回復時に引き上げる `rIDAvailablePool` の目安 | +100,000 | 平均消費量に応じて調整可。System State 復元時はローカル RID プールは自動で無効化済み[[10]](#ch14-ref-10)[[21]](#ch14-ref-21)。 | [3.1.3節](#ch14-functional-level-recovery-5674560) | — |
| 既定のドメイン全体 RID 空間（30ビット）と人為的上限 | 上限値 1,073,741,823（2^30 − 1、約 10.7億個）／90% 上限 966,367,640 | 90% 到達で `msDS-RIDPoolAllocationEnabled = FALSE` となりイベント 16657 で割り当て停止[[6]](#ch14-ref-6)。 | [3.2節](#ch14-rid-master-da002ef) | [4.3.3節](#ch14-observe-rid-space) |
| 31ビット目解放後の RID 空間（`SidCompatibilityVersion = 1`） | 上限値 2,147,483,647（2^31 − 1、総数 2,147,483,648個）／90% 上限 1,932,735,282 | 不可逆の緊急措置（イベント 16655）。予防的には設定しない[[6]](#ch14-ref-6)。 | [3.2節](#ch14-rid-master-da002ef) | [4.3.3節](#ch14-observe-rid-space) |
| 別サイト PDC へのパスワード確認の中継の抑止（`AvoidPdcOnWan`） | `1` で別サイトへの中継を抑止（既定は未設定＝中継する） | `HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters`（`REG_DWORD`）[[29]](#ch14-ref-29)。 | [2.5.1節](#ch14-pdc-emulator-971d702) | — |
| SDProp（`AdminSDHolder` 権限再適用）の周期 | 既定 60分 | PDC エミュレーター上で実行[[1]](#ch14-ref-1)[[17]](#ch14-ref-17)。 | [2.5.4節](#ch14-pdc-emulator-8f2de34) | — |
| ドメインベース DFS 名前空間でスケーラビリティ優先を推奨する目安 | 名前空間サーバー 16台超 | 一貫性優先モードでは PDC エミュレーターへポーリングが集中する[[14]](#ch14-ref-14)[[19]](#ch14-ref-19)。 | [2.5.4節](#ch14-pdc-emulator-8f2de34) | — |
| インフラストラクチャマスターのファントム照合周期（`Days per database phantom scan`） | 既定 2日（最小 1日） | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters`（`REG_DWORD`）。単一ドメイン、全 DC が GC、または Recycle Bin 有効時は更新処理不要[[7]](#ch14-ref-7)。 | [2.6.1節](#ch14-infrastructure-master-1088ccf)、[2.6.2節](#ch14-infrastructure-master-5be0af4) | [2.6.3節](#ch14-observe-infrastructure-master) |
| 操作マスター関連の主な通信ポート | TCP 135 ＋ 動的 TCP 49152–65535、LDAP 389/636、GC 3268/3269、Kerberos 88、DNS 53、SMB 445 | 専用の FSMO ポートはなく、RPC・LDAP・DNS・SMB などの標準ポートを使用[[11]](#ch14-ref-11)。 | [2.7.3節](#ch14-role-placement-ae225c1) | [2.7.4節](#ch14-observe-lsass-rpc-dynamic-listeners) |

<a id="ch14-hands-on" name="ch14-hands-on"></a>

## 4. 実機で確かめる：操作マスターの移動と RID 動作の確認

<a id="ch14-ho-tools" name="ch14-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認には、管理ツール（Active Directory ユーザーとコンピューター `dsa.msc`、Active Directory ドメインと信頼関係 `domain.msc`、Active Directory スキーマ `schmmgmt.msc`）、`netdom`、`dcdiag`、`repadmin`、`ntdsutil`、および Active Directory PowerShell モジュール（`Get-ADDomain`、`Get-ADForest`、`Move-ADDirectoryServerOperationMasterRole` など）を使います。オブジェクト作成やドメインの役割移動には Domain Admins 権限、フォレストの役割移動には Enterprise Admins 権限（スキーママスターは Schema Admins 権限）が必要です。`dc01` の停止（[4.6.3節](#ch14-diagnosis-0ba1016)）と強制取得（[4.5節](#ch14-observe-transfer-seizure)）は元に戻せない操作を含むため、実運用の環境から切り離した環境で行ってください。4.5節、4.6.2節、4.6.3節の画面は、例示名 `contoso.net`（`fdc01.contoso.net`・`fdc02.contoso.net`）のものです。

変更の影響と戻し方は、操作によって異なります。次の表に、第4部の確認で扱う操作をまとめます。

| 操作 | 対象となる節 | 変わること | 戻し方と確認 |
|---|---|---|---|
| 操作マスターの正常な転送 | [4.2節](#ch14-ho-entry)、[4.6.2節](#ch14-diagnosis-45f122b) | 指定した役割の `fSMORoleOwner` が転送先の DC へ変わり、PDC エミュレーターでは PDC の SRV レコードと時刻同期元も切り替わります。 | 同じ手順で元の DC（`dc01`）へ再転送し、複数の DC で所有者の一致を確認します。 |
| 操作マスターの強制取得 | [4.5節](#ch14-observe-transfer-seizure)（通しで試す場合は[4.6.3節](#ch14-diagnosis-0ba1016)の後に最終手順として実施） | 停止した旧所有者と協調せずに役割の所有者を書き換え、RID マスターでは未割り当ての RID プールも進みます。強制取得後の旧所有者の扱いは、[2.8.4節](#ch14-transfer-seizure-2679161)に従います。 | 強制取得は単純には戻せません。旧所有者はそのまま再接続しません。 |
| RID の消費を確かめるアカウント作成 | [4.3.2節](#ch14-observe-rid-request)、[4.4節](#ch14-observe-rid-consume-no-reuse)、[4.6.3節](#ch14-diagnosis-0ba1016) | 削除しても発行済みの RID は戻りません。作成を繰り返すとプールを消費します。 | 試験用アカウントに限り、作成数の上限を決めます。検証後は作成したオブジェクトだけを取り除き、消費した RID は元に戻りません。 |
| `dc02` の受信複製の一時停止とパスワード認証の中継の確認 | [4.6.4節](#ch14-diagnosis-0361223) | `repadmin /options dc02 +DISABLE_INBOUND_REPL` の間、`dc02` は通常の受信複製を受け取りません。 | 確認直後に `repadmin /options dc02 -DISABLE_INBOUND_REPL` で受信複製を戻し、`repadmin /replicate` で同期したうえで試験ユーザーを削除します。 |

第4部で一時的に作成する試験用オブジェクトは各節の中で作成・削除を完結させます。一覧は次のとおりです。

| 試験用オブジェクト | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `RidPoolTest` と配下の `ridtest0001`〜 | 組織単位（OU）・試験ユーザー | [4.3.2節](#ch14-observe-rid-request) | [4.3.2節](#ch14-observe-rid-request)（同節末尾で OU ごと再帰削除） |
| `RidConsumeTest` と配下の `testuser1`・`testuser2`（作成失敗確認）・`testuser3` | 組織単位（OU）・試験ユーザー | [4.4節](#ch14-observe-rid-consume-no-reuse) | [4.4節](#ch14-observe-rid-consume-no-reuse)（同節末尾でユーザーと OU を削除） |
| `ridtest01`・`ridtest02` | 試験ユーザー | [4.6.3節](#ch14-diagnosis-0ba1016) | [4.6.3節](#ch14-diagnosis-0ba1016)（同節末尾で削除） |
| `pdc-fwd-u1` | 試験ユーザー | [4.6.4節](#ch14-diagnosis-0361223) | [4.6.4節](#ch14-diagnosis-0361223)（同節 `[4]` で削除） |

<a id="ch14-ho-entry" name="ch14-ho-entry"></a>

### 4.2 管理ツールと PowerShell で操作マスターの所有者を確認して転送する

操作マスターの 5つの役割は、管理ツール（GUI）とコマンド（`netdom`・PowerShell）のどちらからでも現在の所有者を確認し、稼働中の別 DC へ安全に転送できます（[2.2節](#ch14-role-owner)、[2.8節](#ch14-transfer-seizure)）。

<a id="ch14-ho-entry-gui" name="ch14-ho-entry-gui"></a>

#### 4.2.1 管理ツールで操作マスターの現在の所有者を確認し別の DC へ転送する

ドメインごとの 3つの役割（RID マスター、PDC エミュレーター、インフラストラクチャマスター）は Active Directory ユーザーとコンピューター（`dsa.msc`）で管理します。フォレストごとの 2つの役割は、ドメイン名前付けマスターが Active Directory ドメインと信頼関係（`domain.msc`）、スキーママスターが Active Directory スキーマ（`regsvr32 schmmgmt.dll` で登録後に MMC へ追加する `schmmgmt.msc`）で扱います。GUI で転送するときは、あらかじめコンソールの接続先を**引き継ぎ先の DC（`dc02`）**へ切り替えておきます。

> [!WARNING]
> 操作マスターの転送はドメイン全体に影響するため、`dc01`・`dc02` の双方が稼働中であることを確かめたうえで実行し、確認後は同じ手順で元の所有者（`dc01`）へ戻してください。

1. `dc02` または RSAT を導入した管理端末で Active Directory ユーザーとコンピューター（`dsa.msc`）を開きます。
2. コンソールツリーのドメイン `ad.example.com` を右クリックし、`Change Domain Controller...`（ドメインコントローラーの変更）を選んで、接続先を `dc02.ad.example.com` に切り替えます。
3. ドメイン `ad.example.com` を右クリックし、`Operations Masters...`（操作マスター）を選びます。
4. `Operations Masters` ダイアログの `RID`、`PDC`、`Infrastructure` の各タブを開き、上段の `Operations master:` に現在の所有者（`dc01.ad.example.com`）、下段の転送先に `dc02.ad.example.com` が表示されていることを確かめます。
5. `PDC` タブで `Change...`（変更）を選び、確認ダイアログで `Yes`（はい）を選んで転送を実行します。完了メッセージの後に `Operations master:` が `dc02.ad.example.com` へ変わったことを確かめます。
6. 確認を終えたら、手順 2 で接続先を `dc01.ad.example.com` に切り替え、手順 3〜5 と同様に `PDC` タブで `Change...` を実行して所有者を `dc01.ad.example.com` へ戻します。

<a id="ch14-screen-verify-14-22" name="ch14-screen-verify-14-22"></a>

![画面14-16 Active Directory ユーザーとコンピューターの Operations Masters ダイアログ（PDC タブ）](../images/captures/VERIFY-14-22.png)

**画面14-16**　Active Directory ユーザーとコンピューターの Operations Masters ダイアログ（PDC タブ）

[画面14-16](#ch14-screen-verify-14-22)は、`DC02` に接続した Active Directory ユーザーとコンピューター（`dsa.msc`）で `Operations Masters` ダイアログの `PDC` タブを開いた状態です。

| 項目 | 画面の表示 | 読み方 |
|---|---|---|
| 現在の所有者（上段赤枠） | `Operations master:` 欄に `DC01` の FQDN | `RID`・`PDC`・`Infrastructure` の 3つのタブのうち選択中の `PDC` タブで、現在 PDC エミュレーターを所有している DC が `DC01` であることを示します。 |
| 転送先 DC（下段赤枠） | `To transfer the operations master role to the following computer, click Change.` の下に `DC02` の FQDN | あらかじめ `dsa.msc` の接続先を `DC02` へ切り替えて開いているため、引き継ぎ先の DC として `DC02` が表示されます。 |
| `Change...` ボタン（中段右赤枠） | `Change...` が選択可能 | このボタンを押して確認ダイアログで承認すると、`DC01` と `DC02` が協調して未複製データを同期したうえで PDC エミュレーターを安全に転送します。 |

<a id="ch14-ho-entry-cli" name="ch14-ho-entry-cli"></a>

#### 4.2.2 同じ所有者の確認と転送をコマンドで行う

4.2.1 と同じ確認と転送は、`netdom query fsmo`、`Get-ADDomain`、`Get-ADForest`、および `Move-ADDirectoryServerOperationMasterRole` で実行できます。`Move-ADDirectoryServerOperationMasterRole` に `-Force` を付けない場合は、GUI の `Change...` と同様に新旧 DC 間の協調を伴う安全な転送となり、両方の DC が到達可能である必要があります。

```powershell
# 1. 現在の 5 役の所有者を確認する
netdom query fsmo
Get-ADDomain -Server dc01 | Select-Object PDCEmulator, RIDMaster, InfrastructureMaster
Get-ADForest -Server dc01 | Select-Object SchemaMaster, DomainNamingMaster

# 2. PDC エミュレーターを dc02 へ安全に転送し、結果を確認する
Move-ADDirectoryServerOperationMasterRole -Identity dc02 -OperationMasterRole PDCEmulator -Confirm
Get-ADDomain -Server dc02 | Select-Object PDCEmulator

# 3. 戻し方：PDC エミュレーターを dc01 へ戻し、2 台で一致を確認する
Move-ADDirectoryServerOperationMasterRole -Identity dc01 -OperationMasterRole PDCEmulator -Confirm
Get-ADDomain -Server dc01 | Select-Object PDCEmulator
Get-ADDomain -Server dc02 | Select-Object PDCEmulator
```

<a id="ch14-observe-rid-master" name="ch14-observe-rid-master"></a>

### 4.3 RID マスターと DC ごとの RID プールを確認する

RID の割り当て状態はドメイン全体の `CN=RID Manager$` と各 DC の `CN=RID Set` に分かれて記録され、残数の減少に応じて次の範囲が補充されます（[2.4節](#ch14-rid-master)）。

<a id="ch14-screen-verify-13-03-section" name="ch14-screen-verify-13-03-section"></a>

#### 4.3.1 RID プールの属性値と dcdiag の範囲表示

次のコマンドで、`dc01` の RID プール属性の生の 64ビット値と、`dcdiag` による範囲表示および RID マスターへの到達の成否を確認します（[2.4.2節](#ch14-rid-master-1597eaf)）。

```powershell
dcdiag /s:dc01 /test:ridmanager /v
$dom = (Get-ADDomain -Server dc01).DistinguishedName
Get-ADObject "CN=RID Manager`$,CN=System,$dom" -Server dc01 `
    -Properties rIDAvailablePool, msDS-RIDPoolAllocationEnabled |
    Format-List Name, rIDAvailablePool, msDS-RIDPoolAllocationEnabled
$rsDn = @(Get-ADComputer dc01 -Server dc01 -Properties rIDSetReferences).rIDSetReferences[0]
Get-ADObject $rsDn -Server dc01 `
    -Properties rIDAllocationPool, rIDPreviousAllocationPool, rIDNextRID |
    Format-List Name, rIDAllocationPool, rIDPreviousAllocationPool, rIDNextRID
```

<a id="ch14-screen-verify-13-03" name="ch14-screen-verify-13-03"></a>

![画面14-17 RID プールの生の値と dcdiag の表示](../images/captures/VERIFY-14-03.png)

**画面14-17**　RID プールの生の値と dcdiag の表示

`dcdiag /test:ridmanager /v` を RID の行に絞って表示し、続けて RID 関連属性を `Get-ADObject` と `Get-ADComputer` で確認すると、[画面14-17](#ch14-screen-verify-13-03)のようになります。`dcdiag` は、ドメインでまだ割り当てていない範囲を `2600 to 1073741823`、RID マスターを `DC01`（完全修飾ドメイン名、FQDN 表示）、`DC01` の `rIDAllocationPool` と `rIDPreviousAllocationPool` をどちらも `1100 to 1599`、`rIDNextRID` を `1118` と表示し、RID マスターへの接続（`DsBind with RID Master was successful`）に成功して `passed test RidManager` で終わります。同じ値を LDAP で読むと、`rIDAvailablePool` は `4611686014132423208`、`DC01` の `CN=RID Set` の `rIDAllocationPool` と `rIDPreviousAllocationPool` は `6867652707404` という大きな整数になります。これを上位と下位の 32ビットに分けると、`6867652707404` は `1599 × 2^32 + 1100` で、`dcdiag` の `1100 to 1599` と同じ範囲を表していることがわかります。`rIDAvailablePool` も同じように分けると、下限 `2600` と上限 `1073741823` になります。使用中の範囲と次の範囲が同じ値なので、この時点では次の範囲（standby）はまだ割り当てられていません。`msDS-RIDPoolAllocationEnabled` は値がなく出力に現れていませんが、この属性は上限の保護が働いたときに `FALSE` になるので（[3.2節](#ch14-rid-master-da002ef)）、値がないのは保護が働いていない通常の状態です[[6]](#ch14-ref-6)。`rIDSetReferences` は `CN=RID Set,CN=DC01,OU=Domain Controllers,…` を指し、`DC01` の範囲がこのオブジェクトに記録されていることがわかります。

DC が一度に受け取る範囲の大きさは、既定で 500 です。[画面14-17](#ch14-screen-verify-13-03)の `1100 to 1599` も 500個の範囲です。この大きさはレジストリの `RID Block Size` で変えられますが、Windows Server 2012 以降は 15,000 を超える値を設定しても 15,000 として扱われます[[6]](#ch14-ref-6)。RID の枯渇を監視するときは、各 DC が使用中の範囲と次に使う範囲を比較し、ドメイン全体の残量は 3.2節のイベントで確認します。`rIDAllocationPool` と `rIDPreviousAllocationPool` が同じ値であることは、まだ次の範囲を要求・取得する前の状態であることを表します。[画面14-17](#ch14-screen-verify-13-03)は、範囲の大きさが既定の 500 で、`rIDNextRID` が `1118` と、使用済みが範囲の半分に届かない状態です。半分を超えた時点で次の範囲を得る様子は、[4.3.2節](#ch14-observe-rid-request)で確かめます。

<a id="ch14-observe-rid-request" name="ch14-observe-rid-request"></a>

#### 4.3.2 次の範囲を要求する時点を確かめる

DC が次の範囲を要求する時点は、アカウントを 1つずつ作り、そのたびに `CN=RID Set` を確認すると確かめられます（[2.4.1節](#ch14-rid-master-ef834cd)）。次の手順例は、作成に失敗したら停止する指定（`-ErrorAction Stop`）と、次の範囲を既に持っていないかの事前確認を含みます。

> [!WARNING]
> 対象 DC では並行してアカウントを作らず、Domain Admins 権限と作成数の上限を先に決めてください。作成したアカウントを削除しても、消費した RID と新しく確保した範囲は元に戻せません。

```powershell
$server = 'dc02'
$domainDn = (Get-ADDomain -Server $server -ErrorAction Stop).DistinguishedName
$dc = Get-ADComputer $server -Properties rIDSetReferences -Server $server -ErrorAction Stop
$rsDn = @($dc.rIDSetReferences)[0]
function Get-RidSet {
    Get-ADObject $rsDn -Properties rIDAllocationPool,rIDPreviousAllocationPool,rIDNextRID -Server $server -ErrorAction Stop
}
$initial = Get-RidSet
$current = $initial.rIDPreviousAllocationPool
if ($current -le 0 -or $initial.rIDAllocationPool -ne $current) {
    throw '使用中の範囲がないか、既に次の範囲を持つため、確認を始めません。'
}
$mask = [Int64]4294967295
$lo = $current -band $mask
$hi = ($current -shr 32) -band $mask
$ou = (New-ADOrganizationalUnit -Name RidPoolTest -Path $domainDn -ProtectedFromAccidentalDeletion $false `
    -Server $server -PassThru -ErrorAction Stop).DistinguishedName

$i = 0
do {
  $i++
  $name = 'ridtest{0:D4}' -f $i
  $created = New-ADUser -Name $name -SamAccountName $name -Path $ou -Enabled $false -Server $server -PassThru -ErrorAction Stop
  $user = Get-ADUser -Identity $created.DistinguishedName -Server $server -ErrorAction Stop
  $rid = [int](($user.SID.Value -split '-')[-1])
  $rs = Get-RidSet
  if ($rs.rIDPreviousAllocationPool -ne $current) {
      throw '使用中の範囲が切り替わったため、この範囲の確認を終了します。'
  }
  $standby = $rs.rIDAllocationPool -ne $rs.rIDPreviousAllocationPool
  '{0} rid={1} used={2} remaining={3} standby={4}' -f $name, $rid, ($rid - $lo + 1), ($hi - $rid), $standby
} until ($standby -or $i -ge 500)

dcdiag /s:$server /test:ridmanager /v | Select-String 'rIDAllocationPool|rIDPreviousAllocationPool|rIDNextRID'
```

Windows Server 2025 の DC で、使用中の範囲が 2100〜2599、`rIDNextRID` が 2105 の状態から実行したときの推移は次のとおりです。表の「範囲内の使用済み」は範囲の先頭（2100）からの累計です。

| 作成したユーザー | 割り当てた RID | 範囲内の使用済み | 残り | 次の範囲 |
|---|---:|---:|---:|---|
| `ridtest0243` | 2348 | 249 | 251 | なし |
| `ridtest0244` | 2349 | 250 | 250 | なし |
| `ridtest0245` | 2350 | 251 | 249 | 4600〜5099 |

最初に作ったユーザーの RID は 2106 で、`rIDNextRID` の 2105 の次の値です。RID 2349 を発行した時点では、残りはちょうど半分の 250個で、`rIDAllocationPool` は使用中の範囲と同じです。RID 2350 を発行して残りが 249個になった直後に、`rIDAllocationPool` が 4600〜5099 に変わり、次の範囲が届きます。システムログには、同じ時刻に Directory-Services-SAM のイベント 16647（次の範囲の要求を始めた）と 16648（要求が完了した）が記録されます。直後の `rIDNextRID` は 2350 で、直前に発行した RID と同じ値です。使用中の範囲は 2100〜2599 のままで、DC はこの範囲を使い切ってから 4600〜5099 に移ります。

この結果は、範囲の大きさが既定の 500 の DC 1台での観測です。別の大きさや、すでに次の範囲を持つ場合の要求時点は、この結果からは決まりません。稼働中の DC では、調査のためだけにアカウントを作って RID を消費せず、既存のアカウント作成とイベントの記録から確かめてください。

確認後は、次のコマンドで作成した試験用 OU とその配下のユーザーだけを確認ダイアログ付きで削除してください。削除しても消費した RID は戻らず、受け取った次の範囲もその DC に残ります。無関係なオブジェクトが含まれている場合は OU を再帰削除しないでください。

```powershell
Get-ADObject -Filter * -SearchBase $ou -SearchScope OneLevel -Server $server -ErrorAction Stop
Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm -Server $server -ErrorAction Stop
Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$ou'" -Server $server -ErrorAction Stop
```

<a id="ch14-observe-rid-space" name="ch14-observe-rid-space"></a>

#### 4.3.3 RID 空間の拡張と上限の保護の状態を確かめる

31ビット目が解放されているか、上限の保護が働いているか、RID のイベントが出ているかは、次の読み取りコマンドで確認できます（[3.2節](#ch14-rid-master-da002ef)）。

```powershell
# ドメイン全体の RID 空間の上限（1073741823 なら未解放、2147483647 なら解放済み）
dcdiag /s:dc01 /test:ridmanager /v | Select-String 'Available RID Pool for the Domain'

# 上限の保護の状態（値がなければ通常の状態、FALSE なら割り当てが止まっている）
$domainDn = (Get-ADDomain -Server dc01).DistinguishedName
Get-ADObject "CN=RID Manager`$,CN=System,$domainDn" -Properties msDS-RIDPoolAllocationEnabled -Server dc01 |
  Select-Object Name, msDS-RIDPoolAllocationEnabled

# RID に関するイベント（16653：ブロック サイズの上限超過、16654：プールの無効化、16655：31ビット目の解放による空間の拡張、16656：上限への接近、16657：上限による割り当ての停止、16658：消費の節目）
Get-WinEvent -ComputerName dc01 -FilterHashtable @{LogName='System'; ProviderName='Microsoft-Windows-Directory-Services-SAM'; Id=16653,16654,16655,16656,16657,16658} -ErrorAction SilentlyContinue |
  Select-Object TimeCreated, Id, LevelDisplayName
```

Windows Server 2025 の RID マスターで照会したとき、`Available RID Pool for the Domain` は 5100〜1073741823 で、`RID Manager$` の `msDS-RIDPoolAllocationEnabled` は未設定でした。上限が 1073741823 なので 31ビット目は未解放で、属性が未設定なので上限の保護による割り当て停止は起きていませんでした。下限の 5100 は、ドメインでまだどの DC にも割り当てていない範囲の始まりです。イベントの照会に結果が出ないときは、ログの上書きや照会エラーも確かめます。結果がないことだけでは、過去に一度も起きていないとは言えません。

31ビット目の解放と、上限の保護の解除は、どちらも状態を変える操作です。31ビット目の解放は、フォレスト全体を以前のバックアップへ回復しない限り元に戻せません。Microsoft は、上限の保護が働いた後の緊急の手段としてだけ使うよう求めています（3.2節）[[6]](#ch14-ref-6)。また、フォレスト回復時に `rIDAvailablePool` を引き上げて `RootDSE` の `invalidateRidPool` で RID プールを無効化すると、初回作成の一時失敗に続いて `System` ログへ `16654`・`16643`・`16647`・`16648` が記録され、再試行で引き上げ後の範囲から RID が払い出されます（[第27章 4.14節](27-recovery-recycle-bin.md#ch27-screen-verify-63-13)）。

<a id="ch14-observe-rid-consume-no-reuse" name="ch14-observe-rid-consume-no-reuse"></a>

### 4.4 ユーザー作成失敗時でも RID が消費され削除後も再利用されないことを確認する

試験用 OU でユーザーの作成、パスワード複雑性違反による作成失敗、1人目の削除後の新規作成を順に実行します。オブジェクト作成が失敗しても `rIDNextRID` が進むこと、および削除したアカウントの RID が再利用されないことが分かります（[2.4.1節](#ch14-rid-master-ef834cd)、[3.2節](#ch14-rid-master-da002ef)）。

> [!WARNING]
> ユーザーの作成（失敗時を含む）で消費した RID はオブジェクトを削除しても元に戻りません。試験用 OU に限定して実行し、確認後は作成した試験用 OU とユーザーを削除してください。

```powershell
$dom = (Get-ADDomain -Server dc01).DistinguishedName
$ou = (New-ADOrganizationalUnit -Name 'RidConsumeTest' -Path $dom `
    -ProtectedFromAccidentalDeletion:$false -Server dc01 -PassThru).DistinguishedName
$rsDn = "CN=RID Set,CN=DC01,OU=Domain Controllers,$dom"

"[0 start] rIDNextRID=$((Get-ADObject $rsDn -Properties rIDNextRID -Server dc01).rIDNextRID)"

New-ADUser -Name 'testuser1' -SamAccountName 'testuser1' -Path $ou -Server dc01
$s1 = (Get-ADUser 'testuser1' -Server dc01).SID.Value
"[1 created testuser1] SID=$s1 rIDNextRID=$((Get-ADObject $rsDn -Properties rIDNextRID -Server dc01).rIDNextRID)"

$short = ConvertTo-SecureString 'x' -AsPlainText -Force
try {
    New-ADUser -Name 'testuser2' -SamAccountName 'testuser2' -Path $ou `
        -AccountPassword $short -Enabled $true -Server dc01
} catch {
    '[2 failed create] ' + $_.Exception.Message
}
"[2 after fail] rIDNextRID=$((Get-ADObject $rsDn -Properties rIDNextRID -Server dc01).rIDNextRID)"

Remove-ADUser 'testuser1' -Server dc01 -Confirm
New-ADUser -Name 'testuser3' -SamAccountName 'testuser3' -Path $ou -Server dc01
$s3 = (Get-ADUser 'testuser3' -Server dc01).SID.Value
"[3 created testuser3] SID=$s3 rIDNextRID=$((Get-ADObject $rsDn -Properties rIDNextRID -Server dc01).rIDNextRID)"

Remove-ADUser 'testuser3' -Server dc01 -Confirm
if (Get-ADUser -Filter "Name -eq 'testuser2'" -SearchBase $ou -Server dc01) {
    Remove-ADUser 'testuser2' -Server dc01 -Confirm
}
Remove-ADOrganizationalUnit $ou -Recursive -Server dc01 -Confirm
```

<a id="ch14-screen-verify-13-09" name="ch14-screen-verify-13-09"></a>

![画面14-18 ユーザー作成・作成失敗・削除後の再作成における rIDNextRID 推移](../images/captures/VERIFY-14-09.png)

**画面14-18**　ユーザー作成・作成失敗・削除後の再作成における rIDNextRID 推移

[画面14-18](#ch14-screen-verify-13-09)では、開始時点で `rIDNextRID=1481` だった状態から、1人目のユーザー（`testuser1`）を作成すると SID 末尾と `rIDNextRID` が `1482` に進みます。次にパスワード要件違反で 2人目（`testuser2`）の作成がエラーになった直後でも、`[2 after fail]` の `rIDNextRID` は `1483` へ進んでおり、オブジェクト作成がロールバックされても RID `1483` は消費されたまま戻らないことがわかります。Microsoft も、パスワードの複雑性を満たさないユーザーの作成の失敗で RID が消費されることを、既知の問題としています[[6]](#ch14-ref-6)。さらに 1人目を削除してから 3人目（`testuser3`）を作成すると、削除済みの `1482` ではなく次の `1484` が割り当てられ、一度発行された RID が再利用されないことが確認できます。

<a id="ch14-observe-transfer-seizure" name="ch14-observe-transfer-seizure"></a>

### 4.5 強制取得の前後で所有者と RID プールを確認する

RID マスターの強制取得と役割を持つ DC の停止は、既存の環境に不可逆な影響を与えます。本節（[画面14-19a](#ch14-screen-verify-13-05-a)〜[画面14-19d](#ch14-screen-verify-13-05-d)）および[4.6.2節](#ch14-diagnosis-45f122b)・[4.6.3節](#ch14-diagnosis-0ba1016)の画面は、例示名 `contoso.net`（2台の DC：`FDC01`・`FDC02`）のものです（[2.8節](#ch14-transfer-seizure)）。画面の `FDC01`・`FDC02` は、コードブロックの `dc01`・`dc02`（`ad.example.com`）に当たります。1つのフォレストで第4部を通しで試す場合は、先に[4.3節](#ch14-observe-rid-master)・[4.4節](#ch14-observe-rid-consume-no-reuse)・4.6.2節と、`dc01` を停止して確かめる 4.6.3節までをすべて終えてから、**一番最後に本節の強制取得を実行し、実行後は `dc01` を二度と起動・再接続せずに破棄**してください。

> [!WARNING]
> RID マスターの強制取得（Seize）は、元の所有者（ここでは `dc01`）を二度と元のネットワークへそのまま戻せない破壊的な操作です（[2.8.4節](#ch14-transfer-seizure-2679161)）。ほかの確認で使う稼働中の `dc01` に対して先に実行せず、実運用の環境から切り離したフォレストの最終手順として Domain Admins 権限で実行してください。

<a id="ch14-screen-verify-13-05-a-section" name="ch14-screen-verify-13-05-a-section"></a>

#### 4.5.1 強制取得の前の RID の割り当て状態を確認する

旧所有者（`dc01`）が停止した状態で、引き継ぎ先の `dc02` から `CN=RID Manager$` の `rIDAvailablePool`（64ビット値の上位・下位 32ビット分解）と現在の RID マスター所有者を記録します（[2.8.4節](#ch14-transfer-seizure-2679161)）。

```powershell
$dom = (Get-ADDomain -Server dc02).DistinguishedName
$raw = (Get-ADObject "CN=RID Manager`$,CN=System,$dom" -Server dc02 -Properties rIDAvailablePool).rIDAvailablePool
$mask = [Int64]4294967295
"rIDAvailablePool raw=$raw -> $($raw -band $mask) to $(($raw -shr 32) -band $mask)"
Get-ADDomain -Server dc02 | Select-Object RIDMaster
```

<a id="ch14-screen-verify-13-05-a" name="ch14-screen-verify-13-05-a"></a>

![画面14-19a 強制取得の前の RID の割り当て状態](../images/captures/VERIFY-14-05-a.png)

**画面14-19a**　強制取得の前の RID の割り当て状態

[画面14-19a](#ch14-screen-verify-13-05-a)は、強制取得の前に、ドメインでまだ割り当てていない範囲を持つ `CN=RID Manager$` の `rIDAvailablePool` を確認し、生の 64ビットの値 `4611686014132426708` を下位 32ビットと上位 32ビットに分けて表示したものです。結果は `6100 to 1073741823` で、下位の `6100` が範囲の始まり、上位の `1073741823` が終わりです（[2.4.2節](#ch14-rid-master-1597eaf)）。同じ画面の `Get-ADDomain` は、RID マスターとして停止中の旧所有者 `FDC01.contoso.net` を返しています。

<a id="ch14-screen-verify-13-05-b-section" name="ch14-screen-verify-13-05-b-section"></a>

#### 4.5.2 Ntdsutil が表示する強制取得の確認ダイアログを確認する

引き継ぎ先の `dc02` で `ntdsutil` を起動し、`dc02` に接続して `seize rid master` を実行します（[2.8.4節](#ch14-transfer-seizure-2679161)）。

```cmd
ntdsutil
roles
connections
connect to server dc02.ad.example.com
quit
seize rid master
```

<a id="ch14-screen-verify-13-05-b" name="ch14-screen-verify-13-05-b"></a>

![画面14-19b Ntdsutil が表示する強制取得の確認ダイアログ](../images/captures/VERIFY-14-05-b.png)

**画面14-19b**　Ntdsutil が表示する強制取得の確認ダイアログ

引き継ぎ先の DC（画面の `FDC02`）で `ntdsutil` を起動し、プロンプトに `roles`、`connections`、`connect to server ...`、`quit`、`seize rid master` と順に入力すると、[画面14-19b](#ch14-screen-verify-13-05-b)の確認ダイアログ（`Role Seizure Confirmation Dialog`）が表示されます。プロンプトは `fsmo maintenance:` や `server connections:` と切り替わりながら入力履歴が残り、ダイアログは強制取得の実行可否と、新しい所有者として書き込む NTDS Settings の DN（`CN=NTDS Settings,CN=FDC02,…`）を示しています。

<a id="ch14-screen-verify-13-05-c-section" name="ch14-screen-verify-13-05-c-section"></a>

#### 4.5.3 転送の失敗から強制取得へ進む Ntdsutil を確認する

確認ダイアログで `Yes` を選択した後の `ntdsutil` の出力を確認し、`quit` を 2回入力して終了します（[2.8.4節](#ch14-transfer-seizure-2679161)）。

```cmd
quit
quit
```

<a id="ch14-screen-verify-13-05-c" name="ch14-screen-verify-13-05-c"></a>

![画面14-19c 転送の失敗から強制取得へ進む Ntdsutil の出力](../images/captures/VERIFY-14-05-c.png)

**画面14-19c**　転送の失敗から強制取得へ進む Ntdsutil の出力

確認ダイアログで `Yes` を選んだ後の出力が[画面14-19c](#ch14-screen-verify-13-05-c)です。Ntdsutil はまず `Attempting safe transfer of RID FSMO before seizure.` と表示して安全な転送を試みます。しかし停止中の `FDC01` に接続できないため、`ldap_modify_sW error 0x34(52 (Unavailable).` と `Win32 error returned is 0x20af(The requested FSMO operation failed. The current FSMO holder could not be contacted.)` で失敗します。続いて `Transfer of RID FSMO failed, proceeding with seizure ...` と表示して強制取得に進み、`Searching for highest rid pool in domain` の後に表示される役割の一覧では、RID だけが `FDC02` に移り、ほかの 4つの役割は `FDC01` のままです。強制取得を指示しても先に転送が試みられること（[2.8.1節](#ch14-transfer-seizure-7b461bc)）と、強制取得で移るのは指定した役割だけであることが、この出力からわかります。

<a id="ch14-screen-verify-13-05-d-section" name="ch14-screen-verify-13-05-d-section"></a>

#### 4.5.4 強制取得の後の RID の割り当て状態を確認する

強制取得の完了後、同じ方法で `rIDAvailablePool` の開始位置、`Get-ADDomain` の `RIDMaster`、および `dcdiag /test:ridmanager /v` の結果を確認します（[2.8.4節](#ch14-transfer-seizure-2679161)）。

```powershell
$dom = (Get-ADDomain -Server dc02).DistinguishedName
$raw = (Get-ADObject "CN=RID Manager`$,CN=System,$dom" -Server dc02 -Properties rIDAvailablePool).rIDAvailablePool
$mask = [Int64]4294967295
"rIDAvailablePool raw=$raw -> $($raw -band $mask) to $(($raw -shr 32) -band $mask)"
Get-ADDomain -Server dc02 | Select-Object RIDMaster
dcdiag /s:dc02 /test:ridmanager /v
```

<a id="ch14-screen-verify-13-05-d" name="ch14-screen-verify-13-05-d"></a>

![画面14-19d 強制取得の後の RID の割り当て状態](../images/captures/VERIFY-14-05-d.png)

**画面14-19d**　強制取得の後の RID の割り当て状態

強制取得の後に同じ確認をした[画面14-19d](#ch14-screen-verify-13-05-d)では、`rIDAvailablePool` の生の値が `4611686014132436708` になり、下位 32ビットは `6100` から `16100` へ 10,000 進んでいます（上位 32ビットの `1073741823` は変わりません）。RID マスターは `FDC02.contoso.net` に変わり、続く `dcdiag` の RidManager テストも RID マスターへの接続を含めて成功しています。一方、`FDC02` 自身の `rIDAllocationPool` と `rIDPreviousAllocationPool`（どちらも `5600 to 6099`）は変わっていません。強制取得で進んだのはドメインの未割り当て範囲であり、6100 から 16099 までの 10,000個の RID は、どの DC にも割り当てられないままスキップされたことがわかります。[画面14-19d](#ch14-screen-verify-13-05-d)の `rIDNextRID` が `5602` になっているのは、[4.6.3節](#ch14-diagnosis-0ba1016)の[画面14-21a](#ch14-screen-verify-13-06-a)・[画面14-21b](#ch14-screen-verify-13-06-b)で作成した 2 アカウント分だけ進んだためです。旧所有者のマシンを再利用する場合は、そのままネットワークへ戻さず、ディスクの初期化とメタデータの削除を済ませてから再昇格してください。

<a id="ch14-diagnosis" name="ch14-diagnosis"></a>

### 4.6 操作マスターに依存する処理の障害箇所を確認する

障害のときは、症状がどの役割のどの処理から来ているかを絞り込み、所有者の表示、複製、通信、役割の処理の成否のどこが食い違っているかを調べてください。

役割が健全に機能していると言い切るための 4つの条件と、単独では根拠にならない手がかりの違いを[図14-20](#figure-14-operations-masters-21)に示します。

<a id="figure-14-operations-masters-21" name="figure-14-operations-masters-21"></a>

![図14-20 役割が健全といえる4つの条件](../images/14-operations-masters-21.png)

**図14-20**　役割が健全といえる4つの条件

[図14-20](#figure-14-operations-masters-21)のとおり、所有者の属性に値が入っていること、所有者の DC が ping に応答すること、管理ツールが所有者名を表示することは、いずれも単独では役割が健全に動いている証拠になりません。健全と判断するには、所有者属性が正しい DC を指し、その DC が対象 NC の受信複製を完了しており、役割を使う側から直接到達できて、依存する処理が実際に成功しているという 4つの条件がすべてそろう必要があります。障害の切り分けでは、この 4つのうちどこが欠けているかを順に確かめてください。

<a id="ch14-diagnosis-9feb077" name="ch14-diagnosis-9feb077"></a>

#### 4.6.1 症状から役割と層を絞り込む

次の表は、よく見る症状ごとに、どの役割や層を疑い、何を調べるかを対応づけたものです。同じ症状でも原因の層が違えば対処が違うので、右の列の項目を順に調べて、原因の層を絞り込みます。

| 症状 | 注目する役割・層 | 確認事項 |
|---|---|---|
| スキーマ拡張ができない | Schema | 権限、所有者、スキーマ NC の受信複製、定義の制限 |
| ドメインや DNS の NC の追加・削除が失敗する | Naming とアプリケーション NC の Infrastructure | crossRef、所有者、準備の状態、所有者への到達 |
| 特定の DC だけで新しいアカウントを作れない | RID | その DC の手元の範囲、割り当て、RPC、全体の上限の保護 |
| 新しいパスワードが拠点でだけ拒否される | PDC／複製 | 優先的な複製、PDC への確認の経路、時刻、保存された古い資格情報 |
| GPO の編集が不安定 | PDC／SYSVOL | 編集先の DC、AD 側とファイル側の整合、通信 |
| 他ドメインのユーザーの名前が古いまま | Infrastructure／GC | すべての DC が GC か、Recycle Bin が有効か、ファントムの更新 |
| 役割を移した直後なのに処理が動かない | 初期同期 | 役割の NC の受信複製の成功と、所有者の情報の伝播 |
| 強制取得の後に旧所有者の DC が戻ってきた | 競合・隔離 | 独立に行われた更新、再構築、RID の消費、メタデータ |

監視では、役割を持つ DC の稼働状態だけでなく、役割に依存する処理の成否まで追います。監視する項目は役割ごとに異なります。常時使われる PDC エミュレーターでは継続した到達性を、RID マスターでは RID の消費速度（[3.2節](#ch14-rid-master-da002ef)のイベント）と新規 DC への初回範囲の払い出しを見ます。普段は使われないスキーママスターとドメイン名前付けマスターは、スキーマ拡張やドメイン追加の前に、利用できるかを確かめます。引き継ぎ候補の DC の健全性もあわせて点検しておいてください。

<a id="ch14-diagnosis-45f122b" name="ch14-diagnosis-45f122b"></a>

#### 4.6.2 問い合わせ結果の食い違いを調べる

役割を転送した直後に、管理端末の GUI が旧所有者を表示し、別の DC から LDAP で読むと新しい所有者が表示される、ということがあります。このときは、まずそれぞれの表示がどの DC に問い合わせた結果かを記録します。GUI が自動で選んだ DC、管理者が明示した DC、DNS で見つけた PDC、アプリケーションが固定している DC は、同じとは限りません。`fSMORoleOwner` は複製で伝わるので、新しい所有者の情報をまだ受け取っていない DC は旧所有者を返します。また、所有者が構成 NC やスキーマ NC に記録される役割と、ドメイン NC に記録される役割では、複製される NC が違うので、同じ 2台の DC の間でも、片方の役割だけが新しい値になっていることがあります。

> [!WARNING]
> PDC エミュレーターを転送すると、ドメインの時刻基準、パスワード変更の優先通知先、GPO の既定編集先、DNS の `_ldap._tcp.pdc._msdcs.<ドメイン名>` SRV レコードの登録元が切り替わります。確認後は元の DC へ役割を転送して戻したうえで、SRV レコードと時刻源（`w32tm /query /source`）も確かめてください。

PDC エミュレーターを `dc01` から `dc02` へ転送し、DNS の PDC 専用 SRV レコードと各 DC の表示を確認してから元の `dc01` へ戻すコマンドの例です。

```powershell
$pdcSrv = '_ldap._tcp.pdc._msdcs.ad.example.com'
Resolve-DnsName -Name $pdcSrv -Type SRV | Select-Object NameTarget, Port

'{0}  transfer to dc02' -f (Get-Date -f HH:mm:ss.f)
Move-ADDirectoryServerOperationMasterRole -Identity dc02 -OperationMasterRole PDCEmulator -Confirm:$false
# 毎回 DNS クライアントのキャッシュを消して SRV レコードを引き直し、前回と答えが変わったときだけ表示する。
# dc02 の名前が返るまで繰り返す（上限 300 回）
$n = 0; $p = ''
do {
    Clear-DnsClientCache
    $r = Resolve-DnsName $pdcSrv -Type SRV -ErrorAction SilentlyContinue
    $t = if ($r) { ($r | ? Type -eq SRV).NameTarget } else { 'DNS name does not exist' }
    if ($t -ne $p) { '{0}  {1}' -f (Get-Date -f HH:mm:ss.f), $t; $p = $t }
    $n++; Start-Sleep -Milliseconds 700
} while ($t -ne 'dc02.ad.example.com' -and $n -lt 300)
Get-ADDomain -Server dc01 | Select-Object PDCEmulator
Get-ADDomain -Server dc02 | Select-Object PDCEmulator
netdom query fsmo

# 元の DC（dc01）へ転送して戻し、SRV レコードと時刻源を確認
Resolve-DnsName -Name $pdcSrv -Type SRV | Select-Object NameTarget, Port
'{0}  transfer to dc01' -f (Get-Date -f HH:mm:ss.f)
Move-ADDirectoryServerOperationMasterRole -Identity dc01 -OperationMasterRole PDCEmulator -Confirm:$false
# 同じ監視を、dc01 の名前が返るまで繰り返す（上限 600 回）
$n = 0; $p = ''
do {
    Clear-DnsClientCache
    $r = Resolve-DnsName $pdcSrv -Type SRV -ErrorAction SilentlyContinue
    $t = if ($r) { ($r | ? Type -eq SRV).NameTarget } else { 'DNS name does not exist' }
    if ($t -ne $p) { '{0}  {1}' -f (Get-Date -f HH:mm:ss.f), $t; $p = $t }
    $n++; Start-Sleep -Milliseconds 700
} while ($t -ne 'dc01.ad.example.com' -and $n -lt 600)
Get-ADDomain -Server dc01 | Select-Object PDCEmulator
Get-ADDomain -Server dc02 | Select-Object PDCEmulator
netdom query fsmo
w32tm /query /source
```

<a id="ch14-screen-verify-13-07-a" name="ch14-screen-verify-13-07-a"></a>

![画面14-20a PDC エミュレーターの転送直後に、DNS の SRV レコードと各 DC の表示を読む](../images/captures/VERIFY-14-07-a.png)

**画面14-20a**　PDC エミュレーターの転送直後に、DNS の SRV レコードと各 DC の表示を読む

<a id="ch14-screen-verify-13-07-b" name="ch14-screen-verify-13-07-b"></a>

![画面14-20b PDC エミュレーターを戻したときの SRV レコードの変化](../images/captures/VERIFY-14-07-b.png)

**画面14-20b**　PDC エミュレーターを戻したときの SRV レコードの変化

[画面14-20a](#ch14-screen-verify-13-07-a)は、例示名 `contoso.net` のドメイン（画面の `FDC01`・`FDC02`。[4.5節](#ch14-observe-transfer-seizure)）で、PDC エミュレーターを `FDC01` から `FDC02` へ転送し、その前後の SRV レコードと各 DC の表示を確認した例です。転送の前、`Resolve-DnsName` で引いた `_ldap._tcp.pdc._msdcs.contoso.net` の SRV レコードは `fdc01.contoso.net` のポート 389 を指しています。`Move-ADDirectoryServerOperationMasterRole` で転送を始めた時刻は 09:05:57.6 で、その後は、毎回 DNS クライアントのキャッシュを消してから SRV レコードを 0.7秒おきに引き直し、前回と答えが変わったときだけ時刻と答えを表示して、新しい所有者の名前が返るまで繰り返しています。コマンドが終わった後の最初の引き直し（09:06:13.4）で、すでに `fdc02.contoso.net` を指していました。続く `Get-ADDomain` は、`fdc01` に問い合わせても `fdc02` に問い合わせても `PDCEmulator` として `FDC02.contoso.net` を返し、`netdom query fsmo` の PDC も `FDC02` になっています。この 2台はどちらも転送に直接関わった DC なので、すぐに新しい所有者を返します。転送に直接関わっていない第3 の DC がある環境では、複製で情報を受け取るまで旧所有者を返す時間帯が生じ得ます。

[画面14-20b](#ch14-screen-verify-13-07-b)は、PDC エミュレーターを `FDC01` へ戻したときの同じ確認です。戻す前の SRV レコードは `fdc02.contoso.net` を指していました。09:06:46.3 に転送を始めると、最初の引き直し（09:07:02.2）では `DNS name does not exist` になり、約 15秒後の 09:07:17.3 に `fdc01.contoso.net` を指しました。この画面では、戻した直後の SRV レコードは旧所有者を指し続けるのではなく、約 15秒のあいだ不在になりました。転送の向きによっては、[画面14-20a](#ch14-screen-verify-13-07-a)のように不在の時間帯が観測されないことがあります。SRV レコードは `fSMORoleOwner` とは別に Netlogon が登録するため（[2.2節](#ch14-role-owner)）、属性の更新と DNS 登録の完了にはずれが生じ得ます。そのずれの間は、DNS で探すクライアントが PDC を見つけられないことがあります。転送の直後に SRV レコードを解決できなくても切り替え途中の通常の挙動であり、少し待ってから新しい所有者が登録されたかを再確認してください。この画面の最後では、`fdc01` と `fdc02` のどちらも `PDCEmulator` として `FDC01.contoso.net` を返し、`netdom query fsmo` では 5つの役割がすべて `FDC01` に戻っています。`FDC02` で `w32tm /query /source` を実行すると、時刻源は `FDC01.contoso.net` です。

PDC エミュレーターを強制取得した場合、または旧所有者の直接の複製相手ではない DC へ転送した場合、新しい所有者には NTDS Replication のイベント 1586 が記録されます（[2.8.3節](#ch14-observe-boot-initial-sync-pdc)の表、[[27]](#ch14-ref-27)）。

PDC エミュレーターを計画転送した前後では、次のように状態が変わります。

| 段階 | `fSMORoleOwner`（AD 属性） | DNS SRV（`_ldap._tcp.pdc._msdcs`） | 他 DC の時刻源・GPO 既定接続先 |
| --- | --- | --- | --- |
| 転送前（元所有者 `dc01`） | `dc01` の NTDS Settings | `dc01`（ポート 389） | `dc01` を参照 |
| 転送直後（`dc02` へ移動中） | `dc02` へ更新され複製で伝播 | 数秒〜十数秒の切り替え空白（一時的に `DNS name does not exist` になり得る） | 複製と Netlogon 登録の完了後に `dc02` へ移行 |
| 元へ戻した後（`dc01` へ再転送） | 全 DC で `dc01` に収束 | `dc01` へ再登録完了 | `w32tm /query /source` も `dc01` へ戻る |

新しい所有者が表示されることは、役割に依存する処理が成功するための条件の 1つにすぎません。役割の NC の受信複製、RPC での到達、認証と権限、DC のディレクトリサービスの稼働、DNS の登録、時刻がそろって初めて、処理が成功します。逆に、ある DC がしばらく旧所有者を表示し続けているからといって、すぐに強制取得をやり直すのは誤りです。転送は完了していて、問い合わせた DC に情報が届いていないだけかもしれないからです。

複数のドメインがあるフォレストでは、役割の一覧がどのドメインの PDC エミュレーター、RID マスター、インフラストラクチャマスターを示しているかも明記します。`netdom query fsmo` や `Get-ADDomain` は、ドメインを指定しなければ現在のドメインの 3つの役割を表示するので、フォレストルートで確かめた 3つの役割を子ドメインの 3つの役割として扱ってはなりません（[画面14-10](#ch14-screen-verify-13-04)では、ドメインごとにインフラストラクチャマスターが異なります）。アプリケーション NC の所有者も含めて、役割を記録したオブジェクトの DN と、それが指す DC を対応づけた一覧を作っておくと、障害、DC の撤去、回復のときに、違うドメインの役割を移すといった誤りを防げます。

<a id="ch14-diagnosis-0ba1016" name="ch14-diagnosis-0ba1016"></a>

#### 4.6.3 例：RID マスターの停止と新しい DC の昇格

DC-A が RID マスター、DC-B が既存の書き込み可能な DC、DC-C がこれから昇格する DC という構成を考えます。DC-A が停止しても、DC-B の手元の範囲（使用中の範囲と次の範囲）に余裕があれば、DC-B ではアカウントの作成が続きます。一方、新しく昇格した DC-C は、DC として自分を広告するために最初の範囲を RID マスターから得る必要があるので[[2]](#ch14-ref-2)、DC-A が止まっていると、昇格後の準備や広告が終わりません。DC-B で作成が成功していることを、RID マスターがなくても問題ない証拠と考えてはいけません。問題は DC-C のように後から表れます。

この構成で RID マスターが停止したとき、既存の DC-B と新規昇格の DC-C で影響の現れ方がどう分かれるかを[図14-21](#figure-14-operations-masters-18)に示します。

<a id="figure-14-operations-masters-18" name="figure-14-operations-masters-18"></a>

![図14-21 RID マスター停止の影響を受ける DC](../images/14-operations-masters-18.png)

**図14-21**　RID マスター停止の影響を受ける DC

[図14-21](#figure-14-operations-masters-18)では、RID マスターである DC-A が停止しても、既存の DC-B は手元の範囲が残っている間はアカウントを作成できます。しかし手元の範囲を使い切ると、DC-A へ追加の範囲を要求しても届かないため、その時点で作成が失敗し始めます。一方、新しく昇格する DC-C は最初の範囲を DC-A から受け取る必要があるため、停止中は昇格後の準備や DC としての広告が完了しません。DC-B で今は作成できているからといって健全とは限らず、DC-C のような別の箇所に問題が表れます。

> [!WARNING]
> RID マスターの DC を停止すると次の範囲の補充や DC の昇格が止まり、また作成したユーザーの RID は削除しても戻りません。確認後は停止した DC を起動してから、作成した試験ユーザーを削除してください。

RID マスター（`dc01`）の稼働時と停止時のそれぞれで、別の DC（`dc02`）から `dcdiag /test:ridmanager /v` とユーザー作成および `rIDNextRID` の変化を確認するコマンドの例です。2. の前に `dc01` を停止してください。

```powershell
$dom = (Get-ADDomain -Server dc02).DistinguishedName
$rsDn = "CN=RID Set,CN=DC02,OU=Domain Controllers,$dom"

# 1. RID マスター（dc01）稼働中
dcdiag /s:dc02 /test:ridmanager /v | Select-String 'Pool|RID|RidManager'
Get-ADObject $rsDn -Properties rIDNextRID -Server dc02 | Select-Object rIDNextRID
New-ADUser -Name 'ridtest01' -SamAccountName 'ridtest01' -Server dc02
Get-ADUser 'ridtest01' -Server dc02 | Select-Object Name, SID
Get-ADObject $rsDn -Properties rIDNextRID -Server dc02 | Select-Object rIDNextRID

# 2. dc01 を停止してから、dc02 で作成と dcdiag を実行する
New-ADUser -Name 'ridtest02' -SamAccountName 'ridtest02' -Server dc02
Get-ADUser 'ridtest02' -Server dc02 | Select-Object Name, SID
Get-ADObject $rsDn -Properties rIDNextRID -Server dc02 | Select-Object rIDNextRID
dcdiag /s:dc02 /test:ridmanager /v | Select-String 'Pool|RID|1722|RidManager'

# 後片付け（強制取得へ進まず通常環境へ戻す場合は、dc01 を再起動してから試験ユーザーを削除）
Remove-ADUser 'ridtest01' -Server dc02 -Confirm
Remove-ADUser 'ridtest02' -Server dc02 -Confirm
```

<a id="ch14-screen-verify-13-06-a" name="ch14-screen-verify-13-06-a"></a>

![画面14-21a RID マスターの稼働中の dcdiag と、ユーザーの作成の前後の RID](../images/captures/VERIFY-14-06-a.png)

**画面14-21a**　RID マスターの稼働中の dcdiag と、ユーザーの作成の前後の RID

<a id="ch14-screen-verify-13-06-b" name="ch14-screen-verify-13-06-b"></a>

![画面14-21b RID マスターの停止中のユーザーの作成と dcdiag](../images/captures/VERIFY-14-06-b.png)

**画面14-21b**　RID マスターの停止中のユーザーの作成と dcdiag

この例の DC-B に当たる状態は、実際の画面でも確かめられます。[画面14-21a](#ch14-screen-verify-13-06-a)と[画面14-21b](#ch14-screen-verify-13-06-b)は、例示名 `contoso.net` のドメイン（画面の `FDC01`・`FDC02`。[4.5節](#ch14-observe-transfer-seizure)）の `FDC02` で、RID マスターを持つ `FDC01` が動いているときと止まっているときに、`dcdiag /test:ridmanager /v` と、`New-ADUser` によるユーザーの作成を比べた例です。`dcdiag` の出力は、RID に関する行に絞って表示しています。

`FDC01` が動いているとき（[画面14-21a](#ch14-screen-verify-13-06-a)）、RidManager のテストは `DsBind with RID Master was successful` を表示して成功し、`FDC02` の `rIDAllocationPool` と `rIDPreviousAllocationPool` は `5600 to 6099`、`rIDNextRID` は `5600` です。このあと作った `ridtest01` の SID の末尾の RID は `5601` で、`FDC02` の範囲から発行されています。作成の後の `rIDNextRID` は `5601` です。スキーマの説明では `rIDNextRID` は現在の範囲で次に空いている RID とされますが[[20]](#ch14-ref-20)、この画面では、作成の前は `5600`、作成の後は発行された RID と同じ `5601` になっています。この画面では、`rIDNextRID` は直前に発行された RID と同じ値で、次に発行される RID はこの値より 1 大きくなります。

`FDC01` を止めた後（[画面14-21b](#ch14-screen-verify-13-06-b)）に作った `ridtest02` も、エラーなしで作成でき、RID は `ridtest01` に続く `5602` です。作成の前の `rIDNextRID` は `5601`、作成の後は `5602` で、こちらも発行された RID と同じ値になります。同じ画面の `dcdiag` は、全体の範囲 `6100 to 1073741823` と RID マスター `FDC01.contoso.net` を表示します。どちらもドメイン NC の `CN=RID Manager$` から読める情報だからです。しかし、その後の RID マスターへの接続で `[FDC01] DsBindWithSpnEx() failed with error 1722` が出て（`1722` は RPC サーバーが利用できないことを表すエラーです）、`FDC02 failed test RidManager` となり、`rIDAllocationPool` などの行は表示されません。RID マスターに到達できなくても `FDC02` は手元の範囲からアカウントを作り続けられること、そしてアカウントの作成が成功していても RID マスターへの到達性は失われていることが、同じ DC の前後の画面から確認できます。この状態で新しい DC を昇格すれば、その DC は DC-C と同じく最初の範囲を得られません[[2]](#ch14-ref-2)。

この例で最初に調べるのは、次の 5点です。

- DC-B で SID が必要な作成が成功しているか
- DC-C が昇格のどの段階で止まっているか
- 複数の DC で、RID マスターの所有者の表示が一致しているか
- DC-B と DC-C から DC-A へ、DNS の名前解決と RPC 接続が成功するか
- DC-A が動いているなら、役割を再開するためのドメイン NC の受信複製に成功しているか（[2.8.2節](#ch14-transfer-seizure-5b49e5c)）

DC-B の問題は追加の範囲が得られないこと、DC-C の問題は最初の範囲が得られないことであり、どちらも「アカウントを作れない」と同じ言葉で報告されがちですが、影響が出る時期も対処の緊急度も違います。

DC-A を短時間で復旧でき、DC-C の昇格を延ばせるなら、強制取得より DC-A の復旧を待つほうがよい場合があります。役割が必要になる前に所有者を復旧できるなら、強制取得を遅らせてよいからです[[2]](#ch14-ref-2)。DC-A が失われて戻らないなら、ドメイン NC の最も新しい書き込み可能なコピーを持つ DC に強制取得します[[3]](#ch14-ref-3)。その計画には、DC-A が最後に割り当てて複製されていなかった範囲が失われる危険、強制取得による RID の増分、DC-A の隔離とメタデータの削除、新しい所有者の情報が DC-B と DC-C に届くまでの待ち時間を含めます。

強制取得の後、アカウントの作成が 1件成功しただけでは、ドメイン全体が正常に戻ったとは言えません。アカウントを作った DC が、手元の範囲を使っただけかもしれないからです。新しい所有者がドメイン NC の受信複製に成功したか、各 DC が新しい範囲を得られるか、[3.2節](#ch14-rid-master-da002ef)の警告イベントが出ていないか、ドメイン全体の消費量はどうか、旧所有者がどこかで動き続けていないかを確かめてください。全体の RID の消費が異常に多ければ、役割を復旧するのとは別に、原因となっているプロビジョニングなどを止めて直す必要があります。

<a id="ch14-diagnosis-0361223" name="ch14-diagnosis-0361223"></a>

#### 4.6.4 例：PDC エミュレーターの転送の後もパスワードの障害が続く

次の例では、同じドメインの PDC エミュレーターを DC-A から DC-B へ正常に転送したのに、拠点 C で、変えたばかりのパスワードによる認証が時々失敗します。所有者の表示が DC-B になっているなら転送は完了しているので、原因を転送の失敗と決めつけず、拠点 C から新しい PDC エミュレーターへの経路を次の順に確かめてください。

- 拠点 C の DC が新しい PDC エミュレーターを見つけられるか
- DC-B が PDC の SRV レコードを登録しているか（[画面14-20a](#ch14-screen-verify-13-07-a)）
- 拠点 C の DC から DC-B へ、認証の確認の通信が成立するか（[2.5.1節](#ch14-pdc-emulator-971d702)）
- 通常の複製でパスワードが拠点 C の DC に届いているか
- 時刻がずれていないか

拠点 C に古いパスワードを保存したままのサービスや端末があると、それらが認証を繰り返すたびに失敗が PDC エミュレーターに中継され、PDC エミュレーターが正常でも、ロックアウトや負荷が増えます（2.5.1節）。また、あるアプリケーションが DC-A を PDC として名指しで設定している場合は、AD の所有者の情報が正しくても、そのアプリケーションだけは DC-A に接続し続けます。ディレクトリの情報、DNS の登録、アプリケーションの設定やキャッシュは、それぞれ別に更新されるので、どこに古い情報が残っているかを分けて調べてください。

このドメインがフォレストルートで、DC-A に外部の時刻源を設定していた場合、転送しただけでは DC-B に外部の時刻源は設定されません（[2.5.2節](#ch14-pdc-emulator-aa8ff1a)）。DC-B は外部の時刻源を持たないまま時刻の基準になり、ずれた時刻がドメインに広がるおそれがあります。Kerberos は時刻のずれが大きいと認証を拒否するので（[第31章](31-kerberos.md#ch31-time-and-clock-skew)）、これも認証の失敗の原因になり得ます。ただし、すべての時刻のずれを PDC エミュレーターの移動のせいにはできません。仮想化ホストからの時刻の供給、外部の時刻源、ドメインの階層、端末の設定のどこでずれているかを調べてください。

この例で、すべての役割を何度も転送したり強制取得したりしても、アプリケーションの固定の接続先、遮断された通信、古い資格情報、時刻の設定は直りません。役割の所有者が正しいことに加えて、役割に依存する処理がその所有者に正しく届くことまで確かめて、初めて転送が終わったと言えます。

認証のときに PDC エミュレーター（`dc01`）へ行われる確認と、誤ったパスワードの失敗を PDC エミュレーターへ知らせる動作は、2台目の DC（`dc02`）の受信複製を一時停止した状態で確認できます。

> [!WARNING]
> `repadmin /options dc02 +DISABLE_INBOUND_REPL` は対象 DC の通常の受信複製を止める操作です。確認直後に `-DISABLE_INBOUND_REPL` で戻したうえで、手動同期と試験ユーザーの削除を完了してください。

次のコードは確認コマンドの例です。`dc02` へは、名前ではなく IP アドレスで接続します。Kerberos ではなく [NTLM](../GLOSSARY.md#term-ntlm) を使わせて、セキュア チャネルによる中継を確かめるためです。`dc02` の IP アドレスは名前解決で求めます。

```powershell
Import-Module ActiveDirectory
$u      = 'pdc-fwd-u1'
$dn     = (Get-ADDomain).DistinguishedName
$dc02Ip = (Resolve-DnsName 'dc02.ad.example.com' -Type A).IPAddress
$netbios = (Get-ADDomain).NetBIOSName
$initPw = ConvertTo-SecureString ('Aa1!' + (New-Guid).Guid.Replace('-', '').Substring(0, 16)) -AsPlainText -Force
New-ADUser -Name $u -SamAccountName $u -AccountPassword $initPw -Enabled $true -Server dc01
repadmin /replicate dc02 dc01 $dn

$pw = 'Aa1!' + (New-Guid).Guid.Replace('-', '').Substring(0, 16)
$bind = {
    param($srv, $pass)
    $c = New-Object DirectoryServices.Protocols.LdapConnection($srv)
    $c.SessionOptions.ProtocolVersion = 3
    $c.AuthType = 'Negotiate'
    $c.Credential = New-Object Net.NetworkCredential($u, $pass, $netbios)
    try { $c.Bind(); "bind to $srv with this password: succeeded" }
    catch { "bind to $srv with this password: failed - " + $_.Exception.InnerException.Message }
}

# [1]〜[3] dc02 の受信複製を止めて確認する。途中で失敗しても [4] で必ず受信複製を戻し、試験ユーザーを削除する
try {
    # [1] dc02 の受信複製を止め、PDC エミュレーター（dc01）でパスワードをリセットして pwdLastSet を比較する
    repadmin /options dc02 +DISABLE_INBOUND_REPL
    Set-ADAccountPassword $u -Server dc01 -Reset -NewPassword (ConvertTo-SecureString $pw -AsPlainText -Force)
    foreach ($s in 'dc01', 'dc02') {
        Get-ADUser $u -Server $s -Properties pwdLastSet, badPwdCount |
            Select-Object @{n='DC';e={$s}}, @{n='pwdLastSet';e={[datetime]::FromFileTime($_.pwdLastSet).ToString('HH:mm:ss')}}, badPwdCount
    }

    # [2] 古いハッシュのままの dc02 へ新しいパスワードでバインドする
    & $bind $dc02Ip $pw

    # [3] 同じ dc02 へ誤ったパスワードでバインドし、両 DC の badPwdCount を比較する
    & $bind $dc02Ip 'Wrong-Passw0rd!x'
    Start-Sleep 3
    foreach ($s in 'dc01', 'dc02') {
        Get-ADUser $u -Server $s -Properties badPwdCount, lastBadPasswordAttempt |
            Select-Object @{n='DC';e={$s}}, badPwdCount, lastBadPasswordAttempt
    }
}
finally {
    # [4] 受信複製を戻して同期し、試験ユーザーを削除する
    repadmin /options dc02 -DISABLE_INBOUND_REPL
    repadmin /replicate dc02 dc01 $dn
    Remove-ADUser $u -Server dc01 -Confirm:$false
    (Get-ADUser -Filter "samAccountName -eq '$u'" -Server dc01) -eq $null
}
```

<a id="ch14-screen-verify-14-23" name="ch14-screen-verify-14-23"></a>

![画面14-22 受信複製を停止した dc02 での新パスワード認証成功と誤パスワードによる badPwdCount の PDC への中継](../images/captures/VERIFY-14-23.png)

**画面14-22**　受信複製を停止した dc02 での新パスワード認証成功と誤パスワードによる badPwdCount の PDC への中継

[画面14-22](#ch14-screen-verify-14-23)では、試験ユーザーに対して、`dc02`（画面の IP アドレスは `10.10.10.12`）の受信複製を止めたまま 4段階で動作を確かめています。

| 段階 | 画面の表示 | 読み取れる動作 |
| --- | --- | --- |
| `[1]` 複製停止とリセット | `New DSA Options: IS_GC DISABLE_INBOUND_REPL`、`dc01` の `pwdLastSet` は `13:02:30`（`badPwdCount` は `0`）、`dc02` は `12:54:54`（`badPwdCount` は空） | `dc01`（PDC エミュレーター）では新しいパスワードへ更新された一方、`dc02` は古いパスワードハッシュのまま止まっています。 |
| `[2]` 新パスワードで `dc02` へ認証 | `bind to 10.10.10.12 with this password: succeeded` | `dc02` 手元のハッシュとは不一致でも、失敗を返す前にセキュアチャネル経由で PDC エミュレーター（`dc01`）へ確認を中継するため認証が成功します。 |
| `[3]` 誤パスワードで `dc02` へ認証 | `bind to 10.10.10.12 with this password: failed - The supplied credential is invalid.`、`dc01`・`dc02` ともに `badPwdCount` `1`、`lastBadPasswordAttempt` `2026/12/02 13:02:51` | 通常のディレクトリ複製が停止中でも、誤パスワードの失敗は `dc02` から PDC エミュレーターへ中継され、両方の DC で同じ時刻に `badPwdCount` が `1` 増えます。 |
| `[4]` 復旧と削除 | `New DSA Options: IS_GC`、`Sync from dc01 to dc02 completed successfully.`、削除確認 `True` | `dc02` の受信複製を戻して同期し、試験ユーザーを削除して検証前の状態へ戻しています。 |

このように、IP アドレスで接続した NTLM の認証では、通常の複製が届いていない DC でも新パスワードの認証が成功し、誤パスワードの試行は PDC エミュレーターへ中継されて `badPwdCount` が加算されます。したがって、パスワード変更直後の認証失敗や PDC エミュレーターの負荷上昇が起きたときは、通常のディレクトリ複製だけでなく、`dc02` から PDC エミュレーターへのセキュアチャネルと中継の経路を切り分けてください。

<a id="ch14-diagnosis-7b575aa" name="ch14-diagnosis-7b575aa"></a>

#### 4.6.5 例：すべての DC が GC のドメインでインフラストラクチャマスターの警告が出る

最後の例では、複数のドメインがあるフォレストのドメイン A で、すべての DC が GC であり、監視ツールが「インフラストラクチャマスターの所有者が古い NTDS Settings を指している」と警告しています。全 GC のドメインではインフラストラクチャマスターに仕事はありませんが（[2.6.2節](#ch14-infrastructure-master-5be0af4)）、所有者が削除済みの DC を指したままの状態は直す必要があります。Microsoft は、監視ツールのエラーや警告を避けるために、正しい所有者を設定しておくことを推奨しています[[3]](#ch14-ref-3)。

まず、警告がドメイン A の `CN=Infrastructure` についてのものか、DomainDnsZones などのアプリケーション NC の `CN=Infrastructure` についてのものかを見分けます。5つの役割を表示するツールは前者しか表示しないので（[画面14-5](#ch14-screen-verify-13-02)）、そこが正常でも、後者が削除済みの DC を指していることがあります。後者は、[画面14-3](#ch14-screen-verify-13-01)のように `fSMORoleOwner` を直接読めばわかります。全 GC や Recycle Bin の例外はドメインのインフラストラクチャマスターについてのものであり、アプリケーション NC の古い所有者が DNS のアプリケーション NC の削除や DC の降格を失敗させる問題は、それとは関係なく残ります（[2.1.2節](#ch14-fsmo-role-scope-47e1cfe)）。

Recycle Bin の任意機能オブジェクトは機能を有効にする前からディレクトリに存在するため、オブジェクトがあることだけでは Recycle Bin の例外に当たるとは判断できません。実際に有効かどうかは、`Get-ADOptionalFeature` で読んだ `EnabledScopes` に有効化した範囲が入っているかで判断します（[第1章](01-domains-forests.md#ch01-overview)の[画面1-13](01-domains-forests.md#ch01-screen-verify-01-03)）。そのうえで、従来の参照の更新が必要かを見極め、監視の規則、役割の一覧、降格の計画を、実際の状態に合わせます。また、例外に当たるかどうかはドメインやフォレストごとに違うので、1つの環境で確かめた結果を、ほかのドメインやフォレストにそのまま当てはめることはできません。

<a id="ch14-summary" name="ch14-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 操作マスターの所有者はどこに記録され、管理ツールとクライアントの表示が食い違うことがあるのはなぜか | 所有者は役割ごとのオブジェクトの `fSMORoleOwner` 属性に NTDS Settings の DN として記録され、対象 NC の複製で伝わります。PDC エミュレーターはこれとは別に Netlogon が DNS の SRV レコードを登録するため、複製と DNS 登録の進み方の差で表示が食い違うことがあります。 | [2.2節](#ch14-role-owner) |
| スキーママスターとドメイン名前付けマスターは、それぞれ何の一貫性を守っているか | スキーママスターはフォレスト共通のスキーマ定義変更を 1台で受け付け、ドメイン名前付けマスターは構成 NC の `CN=Partitions` 配下への `crossRef` 登録を通じてドメインやアプリケーション NC の重複を防ぎます。 | [2.3節](#ch14-forest-roles) |
| RID マスターが停止しても既存の書き込み可能 DC でアカウント作成を続けられるのはなぜか | RID マスターが各 DC へ重複しない RID プール（既定 500個）を事前に割り当てており、DC は手元の範囲が残っている間は RID マスターへ問い合わせずに SID を発行できるためです。 | [2.4節](#ch14-rid-master) |
| パスワード変更直後に複製が届いていない別の DC へサインインしても認証が成功するのはなぜか | パスワード変更は通常の複製とは別に PDC エミュレーターへ優先的に複製され、別の DC でパスワード不一致が起きると失敗を返す前に PDC エミュレーターへ認証を中継して確認するためです。 | [2.5節](#ch14-pdc-emulator) |
| インフラストラクチャマスターを GC と同居させてはならない規則に、例外があるのはなぜか | インフラストラクチャマスターは非 GC の DC が持つ他ドメイン参照（ファントム）を GC と照合して更新する役割であり、GC と同居すると自らが部分レプリカを持つためファントムが作られず更新が行われません。ただし、単一ドメインのフォレスト、全 DC が GC のドメイン、または AD Recycle Bin が有効なフォレストではファントムの更新自体が不要になるため、同居させても問題ありません。 | [2.6節](#ch14-infrastructure-master) |
| 役割の転送と強制取得はどう使い分け、強制取得した旧所有者をそのままネットワークへ戻せないのはなぜか | 旧所有者が稼働して協調できるときは転送を使い、復旧不能な場合に限り強制取得を選びます。RID・スキーマ・ドメイン名前付けの旧所有者が独立して処理を進めると再接続時に SID 重複や定義矛盾が起きるため、初期化とメタデータクリーンアップを経て再昇格します。 | [2.7節](#ch14-role-placement)、[2.8節](#ch14-transfer-seizure) |

本章の内容から、次の 2つの問いも確認できます。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| `netdom query fsmo` で 5つの役割すべてが健全な DC を指していても DC 降格が失敗し得るのはなぜか | `DomainDnsZones` や `ForestDnsZones` などのアプリケーション NC は 5つの役割とは独立した `CN=Infrastructure` の `fSMORoleOwner` を持ち、そこに撤去済み DC の古い参照が残っている場合があるためです。 | [2.1.2節](#ch14-fsmo-role-scope-47e1cfe)、[2.1.3節](#ch14-observe-all-nc-infra-owners) |
| スキーママスターとドメイン名前付けマスターの転送で必要な権限が異なるのはなぜか | ドメイン名前付けマスターの `CN=Partitions` は `Enterprise Admins` が権限を持つのに対し、スキーマ NC ルートの `Change-Schema-Master` 拡張権利は既定で `Schema Admins` のみに付与されているためです。 | [2.8.6節](#ch14-transfer-seizure-361d6cb) |

<a id="ch14-related" name="ch14-related"></a>

関係する章は次のとおりです。マルチマスター複製モデルの全体像は[第11章](11-replication-model.md#ch11-overview)、SYSVOL の分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）は[第13章](13-sysvol-dfsr.md#ch13-overview)、PDC エミュレーターを基準とするドメイン時刻階層は[第7章](07-windows-time.md#ch07-domain-hierarchy)で扱っています。また、役割を持つ [DC の昇格](../GLOSSARY.md#term-dc-promotion)と降格は[第24章](24-installation-promotion.md#ch24-role-and-promotion)、RID と SID の構造は[第36章](36-security-identifiers.md#ch36-rid-allocation)、複数機能にまたがる障害の切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-layered-triage)で扱っています。

操作マスターは、マルチマスターの複製の中で、後から解決できない更新を 1台の DC に限る仕組みです。[第15章](15-global-catalog.md#ch15-overview)では、インフラストラクチャマスターの配置にも関わるグローバルカタログの仕組みを説明します。

<a id="ch14-references" name="ch14-references"></a>

## 参考資料

- [1] <a id="ch14-ref-1" name="ch14-ref-1"></a>How Operations Masters Work（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc780487(v=ws.10)
- [2] <a id="ch14-ref-2" name="ch14-ref-2"></a>FSMO placement and optimization。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/fsmo-placement-and-optimization-on-ad-dcs
- [3] <a id="ch14-ref-3" name="ch14-ref-3"></a>Transfer or seize Operation Master roles in AD DS。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/transfer-or-seize-operation-master-roles-in-ad-ds
- [4] <a id="ch14-ref-4" name="ch14-ref-4"></a>Planning Operations Master Role Placement。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/planning-operations-master-role-placement
- [5] <a id="ch14-ref-5" name="ch14-ref-5"></a>Planning Global Catalog Server Placement。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/planning-global-catalog-server-placement
- [6] <a id="ch14-ref-6" name="ch14-ref-6"></a>Managing RID Issuance。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/managing-rid-issuance
- [7] <a id="ch14-ref-7" name="ch14-ref-7"></a>Phantoms, tombstones, and the infrastructure master。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/phantoms-tombstones-infrastructure-master
- [8] <a id="ch14-ref-8" name="ch14-ref-8"></a>AD DS functional levels。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/active-directory-functional-levels
- [9] <a id="ch14-ref-9" name="ch14-ref-9"></a>Database 32k pages for Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/32k-pages-optional-feature
- [10] <a id="ch14-ref-10" name="ch14-ref-10"></a>AD Forest Recovery - Perform the initial recovery。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-perform-initial-recovery
- [11] <a id="ch14-ref-11" name="ch14-ref-11"></a>Service overview and network port requirements。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [12] <a id="ch14-ref-12" name="ch14-ref-12"></a>Move-ADDirectoryServerOperationMasterRole。https://learn.microsoft.com/en-us/powershell/module/activedirectory/move-addirectoryserveroperationmasterrole
- [13] <a id="ch14-ref-13" name="ch14-ref-13"></a>Active Directory FSMO roles in Windows。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/fsmo-roles
- [14] <a id="ch14-ref-14" name="ch14-ref-14"></a>Flexible Single Master Operations roles in Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-fsmo-roles
- [15] <a id="ch14-ref-15" name="ch14-ref-15"></a>RID-Allocation-Pool attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-ridallocationpool
- [16] <a id="ch14-ref-16" name="ch14-ref-16"></a>RID-Previous-Allocation-Pool attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-ridpreviousallocationpool
- [17] <a id="ch14-ref-17" name="ch14-ref-17"></a>Appendix C: Protected Accounts and Groups in Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/appendix-c--protected-accounts-and-groups-in-active-directory
- [18] <a id="ch14-ref-18" name="ch14-ref-18"></a>Lower domain and forest functional levels in Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/lower-domain-forest-functional-levels
- [19] <a id="ch14-ref-19" name="ch14-ref-19"></a>Optimize Namespace Polling。https://learn.microsoft.com/en-us/windows-server/storage/dfs-namespaces/optimize-namespace-polling
- [20] <a id="ch14-ref-20" name="ch14-ref-20"></a>RID-Next-RID attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-ridnextrid
- [21] <a id="ch14-ref-21" name="ch14-ref-21"></a>AD Forest Recovery: Invalidating the Current RID Pool（無効化後の割り当てとイベント 16654）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-invaildate-rid-pool
- [22] <a id="ch14-ref-22" name="ch14-ref-22"></a>Move-ADObject（ドメイン間移動では移動元・移動先の両方に各ドメインの RID マスターが必要）。https://learn.microsoft.com/en-us/powershell/module/activedirectory/move-adobject?view=windowsserver2025-ps
- [23] <a id="ch14-ref-23" name="ch14-ref-23"></a>Transfer FSMO roles in Active Directory Domain Services（役割ごとの前提条件と権限）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/manage-fsmo-roles
- [24] <a id="ch14-ref-24" name="ch14-ref-24"></a>AD Forest Recovery - Seizing an operations master role（強制取得時の初期同期ダイアログと旧所有者の扱い）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-seizing-operations-master-role
- [25] <a id="ch14-ref-25" name="ch14-ref-25"></a>Use Ntdsutil to find and clean up duplicate security identifiers（KB816099。RID プールの 80% を使った時点で次のプールを要求する）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/ntdsutil-find-clean-duplicate-security-identifiers
- [26] <a id="ch14-ref-26" name="ch14-ref-26"></a>Error Attempting to Seize RID Master Role with Ntdsutil（`fSMORoleOwner` を ADSI エディターで書き換える手順）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/error-seize-rid-master-role-with-ntdsutil
- [27] <a id="ch14-ref-27" name="ch14-ref-27"></a>Active Directory replication error 8456 or 8457（NTDS Replication イベント 1586 の記述）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/replication-error-8456-8457
- [28] <a id="ch14-ref-28" name="ch14-ref-28"></a>RID Pool Request（イベント 16642〜16648、16651 の説明）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-R2-and-2008/ee406152(v=ws.10)
- [29] <a id="ch14-ref-29" name="ch14-ref-29"></a>Password change processing and conflict resolution functionality in Windows（`AvoidPdcOnWan`、コンピューター アカウントでは PDC への確認を行わないこと）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/password-change-processing-conflict-resolution-function

[前の章：第13章](13-sysvol-dfsr.md)｜[目次](../README.md#章一覧)｜[次の章：第15章](15-global-catalog.md)
