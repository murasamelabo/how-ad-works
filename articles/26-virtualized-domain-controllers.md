# 仮想化ドメインコントローラーと復元保護の仕組み

[前の章：第25章](25-domain-join-secure-channel.md)｜[目次](../README.md#章一覧)｜[次の章：第27章](27-recovery-recycle-bin.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）で稼働する仮想ドメインコントローラー（DC）です。Windows Server 2016・2019・2022 にも共通する動作を扱います。

<a id="ch26-key-points" name="ch26-key-points"></a>

**この章のキーポイント**

- 仮想 [DC](../GLOSSARY.md#term-dc) のディスクを過去へ戻しても他 DC の複製記録は戻らず、更新シーケンス番号（[USN](../GLOSSARY.md#term-usn)）の再利用による不整合が生じます。そのため、[AD DS](../GLOSSARY.md#term-ad-ds) はハイパーバイザーから受け取る [VM-Generation ID](../GLOSSARY.md#term-vm-generation-id) とデータベース内の保存値を照合し、複製の世代を切り替えて保護します。
- 対応する基盤では、DC が VM-Generation ID の変化を検知してデータベースの世代（`invocationId`）を切り替え、[相対識別子](../GLOSSARY.md#term-rid)（RID）プールを破棄します。ただし、この保護は未複製の変更を取り戻すものではなく、バックアップの代わりにもなりません。
- 安全復元（safe restore）では同じ DC を復旧させます。サポートされるクローン作成では `DCCloneConfig.xml` とプライマリドメインコントローラー（PDC）エミュレーターの応答により別の DC としてディレクトリに登録するため、仮想ディスクを単にコピーする場合とは異なります。
- 仮想 DC を操作するハイパーバイザー管理者と `Cloneable Domain Controllers` グループのメンバーは、DC の複製や書き換えを行える強い権限を持つため、保護する必要があります。

**目次**

- [1. 概要：仮想化ドメインコントローラーと復元保護とは何か、VM-Generation ID が解決する課題](#ch26-overview)
  - [1.1 仮想化ドメインコントローラーと復元保護とは何か](#ch26-overview-13d8a73)
  - [1.2 VM-Generation ID による巻き戻し検出が解決する課題](#ch26-overview-18b8213)
  - [1.3 全体像](#ch26-overview-0c5ec5f)
- [2. 基本：仮想化 DC の復元保護とクローン作成を成り立たせる仕組み](#ch26-basics)
  - [2.1 仮想ディスクの時点と分散ディレクトリの時点](#ch26-disk-and-directory-time)
  - [2.2 複製で使う識別子を分ける](#ch26-replication-identities)
  - [2.3 VM-Generation ID の入力](#ch26-vm-generation-id)
  - [2.4 安全復元（safe restore）の処理](#ch26-safe-restore)
  - [2.5 SYSVOL の権限のない同期は別の工程](#ch26-sysvol-resync)
  - [2.6 何が保護されないか](#ch26-protection-limits)
  - [2.7 クローン作成の前提](#ch26-clone-prerequisites)
  - [2.8 クローン作成の順序と新しい ID](#ch26-clone-identity)
  - [2.9 配置と特権の境界](#ch26-hypervisor-trust)
  - [2.10 状態の確認に使う値とコマンド](#ch26-observations)
- [3. 詳細：ロールバック保護・クローン失敗時の動作と仕様](#ch26-details)
  - [3.1 USN ロールバックと保護の具体例](#ch26-usn-rollback-example)
  - [3.2 クローン作成が失敗したときの安全動作](#ch26-clone-failure)
  - [3.3 バージョンによる違いと Windows Server 2025 での位置付け](#ch26-version-differences)
  - [3.4 設定値・既定値・上限の一覧](#ch26-reference-values)
- [4. 実機で確かめる：安全復元とクローン作成の前後の変化](#ch26-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch26-ho-tools)
  - [4.2 管理ツールと PowerShell で仮想 DC の世代デバイス・複製状態・クローン設定箇所を確認する](#ch26-observe-vm-generation-id)
  - [4.3 DSA GUID・Invocation ID・RID プールと保守前の複製状態を確認する](#ch26-observe-baseline-replication)
  - [4.4 スナップショット復元前後の世代切り替えと複製状態を確認する](#ch26-observe-usn-rollback-example)
  - [4.5 安全復元のイベントと復元後の受信複製を確認する](#ch26-observe-safe-restore)
  - [4.6 仮想 DC クローンの権限・許可リスト・DCCloneConfig.xml の作成を確認する](#ch26-observe-clone-prerequisites)
  - [4.7 クローン起動後の新 DC 登録と dcpromo.log を確認する](#ch26-observe-clone-identity)
  - [4.8 USN ロールバック検疫イベント（2095・2103）と NTDS\Parameters の Dsa Not Writable を確認する](#ch26-observe-usn-rollback-quarantine-flag)
- [まとめ](#ch26-summary)
- [参考資料](#ch26-references)

<a id="ch26-overview" name="ch26-overview"></a>

## 1. 概要：仮想化ドメインコントローラーと復元保護とは何か、VM-Generation ID が解決する課題

<a id="ch26-overview-13d8a73" name="ch26-overview-13d8a73"></a>

### 1.1 仮想化ドメインコントローラーと復元保護とは何か

[DC の昇格](../GLOSSARY.md#term-dc-promotion)によってディレクトリへ登録されたサーバーは、固有の識別子と複製履歴を持ちながらほかの DC と変更をやり取りします（[第24章](24-installation-promotion.md#ch24-overview)）。この DC を仮想マシン（VM）上で運用する場合、仮想ディスクを過去のスナップショットへ戻したりコピーしたりすると、ほかの DC が持つ複製の記録との間に食い違いが生じます[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。

仮想 DC の復元保護は、ハイパーバイザーがゲスト OS へ公開する VM-Generation ID の変化から復元やコピーを検出し、同じ DC の複製世代を切り替えて復旧する「安全復元（safe restore）」と、別の DC としてディレクトリへ登録する「クローン作成」を使い分ける仕組みです[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。この仕組みは Windows Server 2012 で導入され、2016・2019・2022・2025 に共通します[[1]](#ch26-ref-1)。主な特徴は次のとおりです[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)[[3]](#ch26-ref-3)。

| 特徴 | 内容 |
|---|---|
| VM-Generation ID による世代検出 | ハイパーバイザーが提供する128ビットの世代値と、AD データベース内に保存した `msDS-GenerationId` を起動時および更新確定前に照合する |
| 安全復元による USN 再利用防止 | 変化を検出すると `invocationId` を新しい値へ切り替え、RID プールを破棄し、正常なパートナーから差分を取り込み直す |
| [SYSVOL](../GLOSSARY.md#term-sysvol) の別工程再同期 | ディレクトリの [Non-Authoritative Restore](../GLOSSARY.md#term-nonauthoritative-restore)（権限のない復元）とは別に、分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）で SYSVOL の[権限のない同期](../GLOSSARY.md#term-sysvol-authoritative-sync)（non-authoritative synchronization）を行う |
| サポートされる DC クローン作成 | 世代変化と `DCCloneConfig.xml` の両方がそろったときに、[PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)へ `IDL_DRSAddCloneDC` を呼んで別の DC として登録する |

仮想化 DC の復元保護は VM-Generation ID が変化する復元・クローンで複製世代と RID プールを保護しますが、未複製の変更の回復やバックアップの代替までは行いません[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)[[19]](#ch26-ref-19)。

| 保証すること | 保証しないこと |
|---|---|
| VM-Generation ID が変化する復元操作において、`invocationId` の切り替えと RID プール破棄により [USN ロールバック](../GLOSSARY.md#term-usn-rollback)と[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）重複を防ぐこと | スナップショット取得後にほかの DC へまだ複製されていなかった発生元更新を復元すること |
| クローン作成の前提が1つでも欠けた場合に、[ディレクトリサービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）で安全停止し、元の DC と同一 ID で起動するのを防ぐこと | VM-Generation ID が変わらない非対応ハイパーバイザーやディスクの手作業上書き・ファイル単位の書き戻しを検出すること |
| 保護された復元後に、正常な書き込み可能パートナーが存在すればディレクトリと SYSVOL を最新状態へ収束させること | [システム状態のバックアップ](../GLOSSARY.md#term-system-state)や [AD Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin) の代わりとして、誤削除の復元や[フォレスト全体の回復](../GLOSSARY.md#term-forest-recovery)を行うこと |

仮想化 DC の復元保護の仕組みは、次の作業で必要になります。

- 運用：仮想基盤のスナップショット適用や Azure VM の割り当て解除後に、安全復元が正常に働いたかをイベントと複製状態で検証する
- セキュリティ：ハイパーバイザー管理者と `Cloneable Domain Controllers` グループを [Tier 0](../GLOSSARY.md#term-tier-model) 相当の特権境界として設計・監査する
- 移行と回復：多数の仮想 DC をクローン作成で展開する、または非対応の復元で USN ロールバック検疫（イベント 2095・2103）が発動した DC を正規の手順で再構築する

<a id="ch26-overview-18b8213" name="ch26-overview-18b8213"></a>

### 1.2 VM-Generation ID による巻き戻し検出が解決する課題

仮想化 DC の保護は、ハイパーバイザー提供の VM-Generation ID による検出と、安全復元およびクローン作成への分岐によって、次の要件を満たします[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)[[9]](#ch26-ref-9)。

- 仮想化基盤でスナップショット適用や VM の復元・複製が起きても、USN ロールバックや RID 重複による[フォレスト](../GLOSSARY.md#term-forest)全体のデータ分岐を防ぐこと
- 同時に、多数の仮想 DC を迅速に展開する要件に対し、手作業の昇格に代わって既存の仮想 DC から安全に新しい DC を複製できること

ファイルシステムやチェックポイントの整合性だけで DC の巻き戻しを許容する方式では、他 DC が保持する受信履歴と食い違い、同じ `invocationId` のまま USN を再利用して複製が分岐します[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。また、仮想ディスクをコピーして OS のホスト名だけを変える方式では、コンピューターアカウント・NTDS Settings・RID プールが重複し元の DC と衝突します[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。なお、VM-Generation ID による保護は AD DS に組み込まれており、無効化する設定はありません[[2]](#ch26-ref-2)。

現在の AD DS では、仮想化基盤の Advanced Configuration and Power Interface（ACPI）デバイスが公開する VM-Generation ID と、ローカルのデータベースに非複製属性として保存した `msDS-GenerationId` を照合します[[1]](#ch26-ref-1)[[8]](#ch26-ref-8)。値が変化していれば、`DCCloneConfig.xml` の有無によって同じ DC の安全復元と、PDC エミュレーター（`IDL_DRSAddCloneDC`）を介した別 DC としてのクローン作成へ分岐します[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)[[3]](#ch26-ref-3)。

ただし、保護は VM-Generation ID が変わる操作に限られます。非対応ハイパーバイザーやディスクの手作業上書きなど値が変化しない巻き戻しでは、パートナー DC との USN の矛盾が検出された場合に限り、USN ロールバック検疫（`Dsa Not Writable = 0x4`）が発動して DC を隔離します。復元後の USN がパートナーの受信済みの値を超えると検出されず、DC 間の内容が食い違ったまま残ります。検疫された DC は、強制降格と再構築で対処する例外経路になります[[19]](#ch26-ref-19)。また、クローン作成の前提が欠けた場合も、元の DC と同一 ID で稼働するのを防ぐため自動的に DSRM で停止します[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。

この設計では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
|---|---|---|
| 複製と DC 自身の識別子の分離 | 仮想ディスクの巻き戻しやコピーで何が変わり何が残るかを識別子ごとに見分ける | [`objectGUID`](../GLOSSARY.md#term-object-guid)・`invocationId`・USN・RID プール・`msDS-GenerationId` の役割整理 |
| 仮想化基盤からの世代変化の受け取り | ハイパーバイザーがどの操作で VM-Generation ID を変えるかを事前に確かめる | ACPI デバイスによる VM-Generation ID の公開と変化する操作・しない操作の判別 |
| USN ロールバックと RID 重複の防止 | 世代変化の検出時に複製の世代と RID プールを安全に切り替え、イベントで裏付ける | 安全復元（`invocationId` 切り替え・RID プール破棄・イベント 2170/1109/16654） |
| ディレクトリと別経路の SYSVOL 再同期 | [AD 複製](../GLOSSARY.md#term-ad-replication)とは独立した[グループポリシー](../GLOSSARY.md#term-group-policy)のファイル基盤を整合させる | DFSR データベースの初期化と SYSVOL の権限のない同期（イベント 2208/4604） |
| 保護が及ばない範囲と回復手段の切り分け | 未複製更新の消失や非対応復元を把握し、バックアップや Recycle Bin と使い分ける | 保護限界の整理、システム状態バックアップ、USN ロールバック検疫との境界 |
| クローン作成の前提と権限管理 | 不正な DC 複製を防ぎ、クローン元で動作するアプリと設定を事前に整える | PDC エミュレーター要件、`Cloneable Domain Controllers`、許可リストと `DCCloneConfig.xml` |
| クローンの別 DC としての安全な登録 | 元の DC の ID を引き継がず新しい DC オブジェクトと固有識別子を発行する | `IDL_DRSAddCloneDC` による新規オブジェクト作成と固有 ID の割り当て |
| 仮想化基盤・クラウドとの特権と配置境界 | ハイパーバイザー操作権限と障害ドメイン・クラウド電源状態を適切に管理する | Tier 0 としての仮想化基盤保護、可用性分離、Azure VM での電源状態管理 |

<a id="ch26-overview-0c5ec5f" name="ch26-overview-0c5ec5f"></a>

### 1.3 全体像

仮想 DC でスナップショットを適用したときに過去へ戻る要素と、ほかの DC に現在状態のまま残る要素の対比を、[図26-1](#figure-26-virtualized-domain-controllers-04)に示します。

<a id="figure-26-virtualized-domain-controllers-04" name="figure-26-virtualized-domain-controllers-04"></a>

![図26-1 スナップショットで戻るものと戻らないもの](../images/26-virtualized-domain-controllers-04.png)

**図26-1**　スナップショットで戻るものと戻らないもの

[図26-1](#figure-26-virtualized-domain-controllers-04)のとおり、スナップショットを適用した DC ではメモリーや OS、NTDS.DIT、SYSVOL が取得時点の状態へ戻り得ますが、ほかの DC が持つディレクトリデータや受信履歴は現在のまま残ります。その結果、戻した DC とほかの DC の間で複製の履歴に食い違いが生じます。AD DS は VM-Generation ID の変化を検出すると、安全復元またはクローン作成の処理へ分岐します。

<a id="ch26-basics" name="ch26-basics"></a>

## 2. 基本：仮想化 DC の復元保護とクローン作成を成り立たせる仕組み

<a id="ch26-disk-and-directory-time" name="ch26-disk-and-directory-time"></a>

### 2.1 仮想ディスクの時点と分散ディレクトリの時点

仮想マシンを過去のスナップショットへ戻すと、その DC のメモリー、OS、データベース（NTDS.DIT）、SYSVOL などは、スナップショットを取った時点の状態に戻り得ます。一方、ほかの DC が持つデータと、ほかの DC が「この DC からどこまで変更を受け取ったか」を記録した履歴は、そのまま残ります。ハイパーバイザー側の VM-Generation ID 対応は製品・バージョン・操作によって異なるため、仮想マシンや DC の構成を変更する前にベンダーが対象の操作をサポートしているかを確かめてください。ディレクトリの複製では各 DC がどの変更をどの DC からすでに受け取ったかを記録しながら複製を進めます（[第11章 2.4節](11-replication-model.md#ch11-progress)）。そのため、1台の VM を戻す操作は、フォレスト全体を過去の時点へ巻き戻すことにはなりません。戻した DC だけが過去の状態になり、ほかの DC の記録との間に食い違いが生じます[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)（[図26-1](#figure-26-virtualized-domain-controllers-04)）。

この食い違いが、USN ロールバックの原因になります。USN は、各 DC が自分のデータベースの更新に振る通し番号です。戻した DC が同じ複製の識別子（[invocation ID](../GLOSSARY.md#term-invocation-id)）を使ったまま、ほかの DC がすでに受け取った番号より小さい USN から更新を再開し、その番号を別の更新に使うと、ほかの DC は新しい更新を「すでに受け取った番号の更新」と判断し得ます。その更新は取り込まれず、DC ごとに内容が食い違ったまま残ります。ファイルシステムとして整合性を保ったチェックポイントであっても、この問題は防げません。ディスクの中身が壊れていないことと、複製の履歴の上で同じ識別子と番号が二度使われないことは、別の条件だからです。

安全復元（safe restore）は、この番号の再利用を防ぐ仕組みです。復元を検出した DC は、自分の識別子を変え、ほかの DC から差分を取り込み直します。このとき、ほかの DC の内容を正として、自分に足りない差分を受け取ります。ディレクトリでは Non-Authoritative Restore（権限のない復元）と同じ扱いになります。ただし、安全復元は、スナップショットの後に行われた変更をすべて取り戻す機能ではありません（[3.1.2節](#ch26-usn-rollback-example-f07f188)）。クローン作成は、既存の DC のコピーを、名前と ID の異なる**別の DC** として作り直す仕組みであり、ハイパーバイザー上で VM の表示名を変えるだけでは別の DC になりません。2つは、VM-Generation ID の変化を検出するところまでは同じ処理を使いますが、検出した後に行う処理と目的が違います。

さらに詳しく：[3.1 USN ロールバックと保護の具体例](#ch26-usn-rollback-example)、[3.3 バージョンによる違いと Windows Server 2025 での位置付け](#ch26-version-differences)

<a id="ch26-replication-identities" name="ch26-replication-identities"></a>

### 2.2 複製で使う識別子を分ける

復元やコピーの影響を考えるには、DC そのものを識別する値と、複製の進み具合を表す値を分けて見る必要があります。

|識別子・値|何を表すか|スナップショットやクローンとの関係|
|---|---|---|
|DC のコンピューターアカウント / [Domain Name System](../GLOSSARY.md#term-dns)（DNS）名|ネットワーク上で DC を識別する名前とアカウント|コピーしただけでは、元の DC と同じ名前とアカウントが残る|
|NTDS Settings オブジェクトの objectGUID|ディレクトリシステムエージェント（DSA）（各 DC でディレクトリを提供するサービス）を識別する|invocation ID とは別の値|
|Invocation ID|その DC のデータベースの世代を識別する|復元を検出すると新しい値に変え、過去の USN の更新と区別する|
|USN / highestCommittedUSN|その DC の中での更新の順序|DC ごとの番号で、フォレスト全体の通し番号ではない|
|[High-watermark](../GLOSSARY.md#term-high-watermark) / [up-to-dateness vector](../GLOSSARY.md#term-utd-vector)|ほかの DC からどこまで変更を受け取ったか|1台をスナップショットへ戻しても、ほかの DC が持つ記録は戻らない|
|RID プール|その DC が新しい SID を作るときに使う RID の範囲|過去と同じ範囲を使わないように破棄する|
|VM-Generation ID|VM の世代が変わったことを示す、ホストが公開する値|AD DS が保存値と比べて、復元やコピーを検出する|
|msDS-GenerationId|DC が自分のコンピューターオブジェクトに保存している VM-Generation ID の値|複製されない属性で、比較のために DC ごとに持つ[[1]](#ch26-ref-1)[[8]](#ch26-ref-8)|

invocation ID が表すのは複製の世代だけであり、DC の名前、[ドメイン](../GLOSSARY.md#term-domain)の SID、コンピューターアカウントのパスワードとは関係がありません。そのため、VM をコピーして起動し、安全復元の保護によって invocation ID が変わったとしても、元の DC と同じ名前のコピーが正当な2台目の DC になるわけではありません。クローン作成の処理を経ていないコピーでは、名前、コンピューターアカウント、DC としてのサービスの識別、IP アドレスなどのネットワーク情報が元の DC と重なったままなので、元の DC と衝突するおそれが残ります[[1]](#ch26-ref-1)。

RID プールの破棄は、既存のユーザーやグループの SID を変える処理ではありません。スナップショットの後に、その DC がプールの残りから RID を割り当ててオブジェクトを作っていた場合、戻した DC が同じプールを使い続けると、同じドメインで同じ RID を使うことになり、同じ SID を持つ別のオブジェクトを作ってしまいます。これを防ぐために、プールの残りを捨てます。その代わり、復元した DC は、新しい RID プールを [RID マスター](../GLOSSARY.md#term-rid-master)から受け取る必要があります。RID マスターは、RID プールを各 DC へ配る[操作マスター](../GLOSSARY.md#term-fsmo)です（[第14章 2.4節](14-operations-masters.md#ch14-rid-master)）。RID マスターに到達できなければ、その DC では新しい[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)（ユーザー、グループ、コンピューター）を作れません。同じプールを使い続けた場合と、破棄して新しいプールを受け取った場合の違いを[図26-2](#figure-26-virtualized-domain-controllers-14)で比較します。

<a id="figure-26-virtualized-domain-controllers-14" name="figure-26-virtualized-domain-controllers-14"></a>

![図26-2 RID プールを破棄する理由](../images/26-virtualized-domain-controllers-14.png)

**図26-2**　RID プールを破棄する理由

[図26-2](#figure-26-virtualized-domain-controllers-14)のとおり、戻した DC-A が過去の RID プールを使い続けると、使用済み RID の記録が巻き戻っているために割り当て済みの RID を再利用し、同じ SID を持つ別のオブジェクトを作ってしまいます。これに対して過去のプールを破棄し、RID マスターから新しいプールを受け取れば、未使用の RID が使われるため SID の重複を防げます。RID マスターに到達できず、新しいプールを受け取れないあいだは、その DC で新規のユーザーなどを作成できません。

実機で確かめる：[4.3.1 nTDSDSA から DSA GUID（objectGUID）と Invocation ID を並べて確認する](#ch26-observe-ntdsdsa-guid-vs-invocationid)、[4.3.4 全 DC の rIDSet オブジェクトから rIDAllocationPool と rIDNextRID を確認する](#ch26-observe-all-dcs-ridset-pools)

さらに詳しく：[3.1.1 番号の再利用による分岐と invocation ID の変更](#ch26-usn-rollback-example-83d6604)、[3.4 設定値・既定値・上限の一覧](#ch26-reference-values)

<a id="ch26-vm-generation-id" name="ch26-vm-generation-id"></a>

### 2.3 VM-Generation ID の入力

[2.2節](#ch26-replication-identities)の表のうち、復元やコピーを検出する入力になるのが VM-Generation ID です。ハイパーバイザーが提示する値と DC 側の保存値を比べることで、スナップショット適用やコピーを検知します。

<a id="ch26-vm-generation-id-e538bea" name="ch26-vm-generation-id-e538bea"></a>

#### 2.3.1 ホストが公開する値と DC の保存値

VM-Generation ID に対応したハイパーバイザーは、VM の世代を表す識別子をゲストへ公開し、スナップショットの適用や、コピーから新しい VM を作る操作で、その値を変えます。ゲストの Windows は、VMGenerationCounter ドライバー（vmgencounter.sys）を通してこの値を確認します。AD DS は、DC の昇格のときに値をデータベースに保存しておき、起動したときと、更新を確定する前に、現在の値と保存値を比べます。値が違えば、この VM はスナップショットへ戻されたか、コピーされたものであり、ディレクトリにとって以前と同じ時点の同じ DC ではない、と判断します[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。ホストが公開する値とデータベースの保存値を比べて保護が動き出すまでの流れを[図26-3](#figure-26-virtualized-domain-controllers-01)に示します。

<a id="figure-26-virtualized-domain-controllers-01" name="figure-26-virtualized-domain-controllers-01"></a>

![図26-3 VM-Generation ID の比較と保護の開始](../images/26-virtualized-domain-controllers-01.png)

**図26-3**　VM-Generation ID の比較と保護の開始

[図26-3](#figure-26-virtualized-domain-controllers-01)では、ホストが公開する VM-Generation ID がドライバー経由で AD DS へ渡され、DIT に保存された値と比較される流れを示しています。両者が異なったときにだけ保護が働き、invocation ID の変更と RID プールの破棄を行ったうえで、正常なパートナーから Non-Authoritative Restore と同じように差分を取り込みます。一方、値が一致したという結果はデータが安全である証明ではなく、検出機構が変化を認識しなかったことを意味するにすぎません。たとえば VHD ファイルを古いコピーで上書きしても値は変わらないため（[2.6節](#ch26-protection-limits)）、保護が働かないまま過去の状態の DC が起動してしまいます。

Hyper-V の VM の「世代」（第1世代・第2世代）や構成のバージョン、VM の識別子（VM ID）、仮想ディスクのグローバル一意識別子（GUID）は、名前が似ていても、AD DS が読む VM-Generation ID とは別の概念です。保護が機能するには、ゲスト OS の対応に加えて、ハイパーバイザーが VM-Generation ID をゲストへ公開し、復元やコピーの際に値を更新することが条件になります。仮想 DC の保護機能自体は Hyper-V 以外にも広く実装されていますが、どの操作で値が変わるかは仮想化製品ごとの仕様で決まるため[[2]](#ch26-ref-2)、使用する基盤の対応範囲をベンダー資料で確かめてください。

<a id="ch26-vm-generation-id-5465914" name="ch26-vm-generation-id-5465914"></a>

#### 2.3.2 仮想 DC による値の手掛かりの確認

ゲスト OS が VM-Generation ID を受け取れる状態かどうかは、ACPI を通じて公開されるシステムデバイス（`Microsoft Hyper-V Generation Counter`、ドライバー `vmgencounter.sys`）の有無で確かめられます。あわせて、各 DC のコンピューターオブジェクトにある非複製属性 `msDS-GenerationId` も確認します[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)[[8]](#ch26-ref-8)。デバイス名に `Hyper-V` が含まれていても、ACPI の VM-Generation ID 仕様を実装したほかのハイパーバイザーでも同じドライバーとデバイス名で認識されます。また、`msDS-GenerationId` は DC 間では複製されない属性（`isMemberOfPartialAttributeSet` も無効）であるため、調べる対象の DC 自身を照会先に指定して読み取ります[[8]](#ch26-ref-8)。[スキーマ](../GLOSSARY.md#term-schema)上の定義（`Range-Lower` / `Range-Upper`）は 16バイト（128ビット）ですが、実機の画面に表示されるのは 8バイト（64ビット）のオクテット列で、Directory Service イベント `2170` には 10進整数で出力されます[[8]](#ch26-ref-8)。なお、デバイスと保存値が見えることは「ゲスト側で比較する仕組みが動いている」ことを示すだけであり、どのハイパーバイザー操作で値が更新されるかは基盤側の仕様によります。

実機で確かめる：[4.2.3 仮想 DC の世代通知デバイスと保存値](#ch26-screen-verify-21-01-a-section)、[4.2.2 仮想マシンゲスト内の ACPI／仮想化デバイス一覧（Win32_PnPEntity）を確認する](#ch26-observe-vm-genid-pnp-device)

<a id="ch26-vm-generation-id-67843ae" name="ch26-vm-generation-id-67843ae"></a>

#### 2.3.3 値が変わる操作と比較の結果が示すもの

OS の再起動や、VM の定義を変えない通常のライブマイグレーション・対応ホスト間の移動では、VM-Generation ID の値は変わりません[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。値が変わるかどうかは、操作によって VM の定義が新しくなるかどうかで決まります。ハイパーバイザー間で VM を移す場合、移行元と移行先の両方が VM-Generation ID に対応していれば VM の定義も値も変わらず、保護は働きません。非対応の基盤から対応基盤へ移したときは値が新しくなって保護が動き、逆に、対応基盤から非対応基盤へ移したときは、VM-Generation ID の変化を検出できません。この場合に `DCCloneConfig.xml` が残っていると、DC は DSRM で起動します[[2]](#ch26-ref-2)。なお、個別のハイパーバイザー製品や現行バージョンのすべての操作で値がどう変わるかは製品仕様に依存するため、実運用前にベンダーの対応表と検証環境で確かめます。仮想マシンに対する操作ごとに VM-Generation ID の値が変わるかどうかを[図26-4](#figure-26-virtualized-domain-controllers-05)に示します。

<a id="figure-26-virtualized-domain-controllers-05" name="figure-26-virtualized-domain-controllers-05"></a>

![図26-4 値が変わる操作と変わらない操作](../images/26-virtualized-domain-controllers-05.png)

**図26-4**　値が変わる操作と変わらない操作

[図26-4](#figure-26-virtualized-domain-controllers-05)のとおり、値が変わるかどうかは操作によって VM の定義が新しくなるかどうかで分かれます。スナップショットの適用、コピーからの新規 VM 作成、非対応基盤から対応基盤への移行では値が変わり保護が働きます。OS の再起動や、VM の定義を変えない通常のライブマイグレーション・対応ホスト間の移動では値は変わりません。対応基盤どうしの移行、対応基盤から非対応基盤への移行、VHD/VHDX の上書き、バックアップソフトによる復元でも、値は変わらず、保護は動きません。

実機で確かめる：[4.2 管理ツールと PowerShell で仮想 DC の世代デバイス・複製状態・クローン設定箇所を確認する](#ch26-observe-vm-generation-id)

さらに詳しく：[3.3 バージョンによる違いと Windows Server 2025 での位置付け](#ch26-version-differences)、[3.4 設定値・既定値・上限の一覧](#ch26-reference-values)

<a id="ch26-safe-restore" name="ch26-safe-restore"></a>

### 2.4 安全復元（safe restore）の処理

[2.1節](#ch26-disk-and-directory-time)と[2.2節](#ch26-replication-identities)で触れた invocation ID の変更は、安全復元（safe restore）の処理の一部です。安全復元では DC 内部での invocation ID 更新と RID プール破棄に続いて、ほかの DC からの差分複製と SYSVOL の権限のない同期が順に進み、各段階がイベントログに記録されます。

<a id="ch26-safe-restore-7ceebe3" name="ch26-safe-restore-7ceebe3"></a>

#### 2.4.1 処理の順序

VM-Generation ID に対応した基盤で、意図したスナップショットの適用を検出すると、手順 1〜6 は DC が次の順に処理します[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。手順 7 は管理者が行う確認です。全体の流れを[図26-5](#figure-26-virtualized-domain-controllers-07)に示します。

<a id="figure-26-virtualized-domain-controllers-07" name="figure-26-virtualized-domain-controllers-07"></a>

![図26-5 安全復元の処理の順序](../images/26-virtualized-domain-controllers-07.png)

**図26-5**　安全復元の処理の順序

[図26-5](#figure-26-virtualized-domain-controllers-07)が示すように、安全復元は大きく3つの段階に分かれます。まず手順1〜4 は DC 自身の内部で完結する処理として進み、続いて手順5 と6 でほかの DC からディレクトリの差分と SYSVOL を取り込みます。最後に手順7 として、管理者が複製や SYSVOL の状態を確かめて完了とします。

1. ゲストは、現在の VM-Generation ID と DIT に保存された値を比べます。値が変わっていれば、復元またはコピーとして扱います。
2. クローン作成の設定ファイル（DCCloneConfig.xml）がない通常の復元では、過去の複製の世代を再び使わないように、invocation ID を変えます。
3. 過去の RID プールを破棄し、新しい SID が重複しないようにします。
4. 新しい VM-Generation ID を保存し、以後の比較の基準にします。
5. 正常な書き込み可能なパートナーから、ディレクトリ（NTDS）のオブジェクトと属性の新しい差分を、Non-Authoritative Restore と同じように取り込みます。
6. SYSVOL を、ディレクトリとは別に権限のない同期で取り直します。DFSR のデータベースを削除してからサービスを起動し直し、パートナーから SYSVOL の内容を取り込みます。
7. 管理者が DNS、[Netlogon](../GLOSSARY.md#term-netlogon)、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）、複製、SYSVOL の共有、新しいオブジェクトの作成などを確かめ、DC として正常に動作していることを検証します。

<a id="ch26-safe-restore-787c11f" name="ch26-safe-restore-787c11f"></a>

#### 2.4.2 復元後のイベント

安全復元の各段階は、1つのイベントログではなく、`Directory Service` ログ、`System` ログ、`DFS Replication` ログの3か所に分かれて記録されます[[1]](#ch26-ref-1)[[9]](#ch26-ref-9)[[14]](#ch26-ref-14)。まず仮想 DC の起動時に VM-Generation ID の機構が利用可能であることは `Directory Service` ログのイベント `2168` として記録されます。スナップショットの適用などで保存値と現在の VM-Generation ID の不一致を検出すると、`Directory Service` ログにイベント `2170`（変化の検出と新旧の値）と `1109`（`invocationId` の切り替えと切り替え時点の USN）が記録されます。続いて、`2208`（DFSR データベースの削除と SYSVOL の権限のない同期の開始）と `2179`（新しい `msDS-GenerationId` の保存）が順に記録されます[[1]](#ch26-ref-1)[[14]](#ch26-ref-14)。なお、`2170` と `1109` の本文には、ディレクトリを戻す正式な手段は AD DS 対応バックアップによるシステム状態のバックアップの復元である旨の注意も明記されています（[2.6節](#ch26-protection-limits)）。

[2.4.1節](#ch26-safe-restore-7ceebe3)の手順 3 にあたる RID プールの無効化は、`Directory Service` ログのイベント `2204`（保護処理の開始。RID プールの無効化を含む）と `2205`（RID プールを無効化した）に記録されます[[14]](#ch26-ref-14)。あわせて `System` ログにも、ソース `Directory-Services-SAM` のイベント `16654` が記録されます[[9]](#ch26-ref-9)。さらに手順 6 の SYSVOL の権限のない同期は `DFS Replication` ログに記録され、初期化して初期同期を待っている段階がイベント `4614`（Warning）、パートナー DC との初期同期が完了して SYSVOL 共有を再開できた段階がイベント `4604` として現れます。`invocationId` の変更（`1109`）、RID プールの破棄（`16654`）、SYSVOL の同期完了（`4604`）が別々のログに分かれているため、復元後の確認では3つのログを突き合わせます。手順とイベントの対応を[図26-6](#figure-26-virtualized-domain-controllers-15)に示します。

<a id="figure-26-virtualized-domain-controllers-15" name="figure-26-virtualized-domain-controllers-15"></a>

![図26-6 復元後のイベントと処理の手順の対応](../images/26-virtualized-domain-controllers-15.png)

**図26-6**　復元後のイベントと処理の手順の対応

[図26-6](#figure-26-virtualized-domain-controllers-15)では、2.4.1節の各手順で記録されるイベントを3つのログに分けて整理しています。2170、1109、2179 は Directory Service ログのイベントです。手順3 の RID プール破棄は、図では System ログの16654で示しています。また、SYSVOL の初期化と同期に関わるイベントのうち、2208 は Directory Service ログ、4614 と4604 は DFS Replication ログへ出力されます。手順5 と7 には、対応する独立したイベントがありません。

実機で確かめる：[4.5.1 イベントビューアーで DFS Replication ログを確認する](#ch26-screen-verify-21-03-a-section)、[4.5.2 復元後の主なイベントの本文（2170、1109、2208）](#ch26-screen-verify-21-03-c-section)、[4.5.3 イベントビューアーで新しい世代値の保存イベント（2179）を確認する](#ch26-screen-verify-21-03-d-section)、[4.5.4 復元後の System ログの RID プールの無効化（16654）](#ch26-screen-verify-21-03-e-section)、[4.4.1 DC の bcdedit 起動構成と VM-Generation ID 関連イベント（2168〜2173）を確認する](#ch26-observe-bcdedit-and-clone-events)

<a id="ch26-safe-restore-c3de8b3" name="ch26-safe-restore-c3de8b3"></a>

#### 2.4.3 保護が働く場面と条件

安全復元が働く場面は2つあります。電源を切った状態でスナップショットを適用し、そのあと DC を起動する場面と、稼働中の DC にスナップショットを適用する場面です。後者に備えて、DC は起動時だけでなく、更新を確定する前にも VM-Generation ID を確かめます[[1]](#ch26-ref-1)。また、スナップショットの中の DC が一時停止（サスペンド）の状態だった場合は、新しい RID プールを要求させるために、AD DS のサービスを再起動する必要があります（`Restart-Service NTDS -Force`）[[1]](#ch26-ref-1)。再起動するまでは、新しい RID プールは要求されません。どの状態のスナップショットが作られるかはハイパーバイザーやバックアップの方式によって違うので、使っている方式でスナップショットの中の DC がどの状態になるかを確かめてください。稼働中に作ったスナップショットだから何もしなくてよい、とは判断できません。

この仕組みは AD DS に組み込まれていて、使うために役割や機能を追加する必要はなく、取り除いたり無効にしたりすることもできません[[2]](#ch26-ref-2)。働くための条件は、ゲストの OS が対応していること、ハイパーバイザーが VM-Generation ID を正しく提供すること、復元した DC が正常な書き込み可能なパートナーに接続できることです[[2]](#ch26-ref-2)。設定を1つ有効にすれば、どんな方法でディスクを戻しても安全になる、というものではありません。保護が働く場面と条件を[図26-7](#figure-26-virtualized-domain-controllers-16)に示します。

<a id="figure-26-virtualized-domain-controllers-16" name="figure-26-virtualized-domain-controllers-16"></a>

![図26-7 安全復元が働く場面と条件](../images/26-virtualized-domain-controllers-16.png)

**図26-7**　安全復元が働く場面と条件

[図26-7](#figure-26-virtualized-domain-controllers-16)のように、安全復元は起動時や更新の確定前に VM-Generation ID を確認したタイミングで動作しますが、サスペンド状態で取得したスナップショットを戻した場合は新しい RID プールを要求させるために NTDS サービスの再起動が必要です。また、対応 OS・対応ハイパーバイザー・正常な書き込み可能パートナーへの到達という3つの条件のうち1つでも欠けると保護は働きません。

<a id="ch26-post-restore-checks-5924c7f" name="ch26-post-restore-checks-5924c7f"></a>

復元やクローンの後に読む対象と、そこから判断できることを、次の表にまとめます。

|確認する対象|判定すること|
|---|---|
|ベンダーの VM-Generation ID の対応と、行った操作の記録|今回の復元やコピーで、VM-Generation ID が変わるはずか|
|DIT の保存値とホストの現在の値（Directory Service ログの2170）|ゲストが復元やコピーを検出したか|
|invocation ID / DSA の ID（NTDS Settings の objectGUID）|復元による世代の変更か、クローンによる新しい DC か。安全復元では invocation ID だけが変わり、クローンでは NTDS Settings も新しくなる|
|RID プール / RID マスターへの到達（System ログの16654）|新しい SID を作れる状態か|
|正常な書き込み可能なパートナー / 複製のメタデータ|Non-Authoritative Restore と同じように差分を取り込む元があるか|
|クローンの設定ファイル / 許可リスト / PDC エミュレーター / クローンの権限|クローン作成が始まったか、失敗した原因はどれか|
|DNS / Netlogon / KDC / サイト|新しい DC として広告され、認証を処理しているか|
|DFSR / SYSVOL / NETLOGON / [グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）|ディレクトリとは別に複製されるポリシーが正常か|
|バックアップの時点、保存期間、媒体|スナップショットとは別に回復できる手段があるか|

実機で確かめる：[4.5 安全復元のイベントと復元後の受信複製を確認する](#ch26-observe-safe-restore)

さらに詳しく：[3.1.3 スナップショットへ戻した例](#ch26-usn-rollback-example-2e7efcd)、[3.4 設定値・既定値・上限の一覧](#ch26-reference-values)

<a id="ch26-sysvol-resync" name="ch26-sysvol-resync"></a>

### 2.5 SYSVOL の権限のない同期は別の工程

SYSVOL はディレクトリの複製ではなく DFSR で複製されるので（[第13章 2.1節](13-sysvol-dfsr.md#ch13-sysvol-role)）、invocation ID を変えてディレクトリの複製の世代を新しくしても、SYSVOL の食い違いは解消しません。スナップショットへ戻すと、DFSR のデータベースも過去の状態に戻るからです。そこで安全復元では、DFSR のデータベースを削除して SYSVOL を権限のない同期で取り直し、正常なパートナーからグループポリシーオブジェクト（GPO）やスクリプトの現在の状態を取り込みます。このとき、変わっていない SYSVOL のデータは、できるだけそのまま再利用されます。Windows Server 2025 の SYSVOL は DFSR で複製されます。旧ファイル複製サービス（[FRS](../GLOSSARY.md#term-frs)）で複製する場合は BurFlags に D2 を設定して権限のない同期を行いますが、FRS は Windows Server 2019 以降の DC を置く前に DFSR へ移行しておく必要があるので、この手順は当てはまりません（[第13章 2.7節](13-sysvol-dfsr.md#ch13-frs-migration)）[[1]](#ch26-ref-1)。

ドメインのすべての DC を同時にスナップショットへ戻すと、ディレクトリの複製は通常どおり動きますが、SYSVOL の複製は止まります。どの DC も、権限のない同期として、権限のある同期（authoritative synchronization）の基準になるパートナーから SYSVOL を取り込もうとしますが、そのパートナーもすべて権限のない同期を待つ状態だからです[[2]](#ch26-ref-2)。ディレクトリの複製が動いていても、ドメインが正常だとは限りません。この場合は、1台（通常はプライマリドメインコントローラー（PDC）エミュレーター。[第14章 2.5節](14-operations-masters.md#ch14-pdc-emulator)）の SYSVOL を権限のある同期の基準にし、ほかの DC がそこから取り込めるようにする必要があります（手順は[第27章 2.8節](27-recovery-recycle-bin.md#ch27-dfsr-recovery)）[[2]](#ch26-ref-2)。DFSR で複製している SYSVOL の権限のある同期は、FRS の BurFlags とは別の手順で進めるので、FRS の手順を流用してはなりません[[2]](#ch26-ref-2)。ディレクトリと SYSVOL の回復の違いと、全 DC を同時に戻した場合の結果を[図26-8](#figure-26-virtualized-domain-controllers-08)に示します。

<a id="figure-26-virtualized-domain-controllers-08" name="figure-26-virtualized-domain-controllers-08"></a>

![図26-8 NTDS と SYSVOL で異なる回復の工程](../images/26-virtualized-domain-controllers-08.png)

**図26-8**　NTDS と SYSVOL で異なる回復の工程

[図26-8](#figure-26-virtualized-domain-controllers-08)から分かるとおり、安全復元ではディレクトリ（NTDS）と SYSVOL（DFSR）が別の工程で回復します。NTDS は invocation ID を切り替えてパートナーから差分を取り込み、SYSVOL は DFSR データベースを削除して権限のない同期で取り直します。そのため、ドメインの全 DC を同時にスナップショットへ戻すと、NTDS の複製は動きますが、SYSVOL はどの DC も権限のない同期の状態のまま互いを待ち続けて同期が止まります。この状態になったときは、1台を権限のある同期の基準になる DC として指定して同期を再開させます。

復元の後は、次の表の5つを別々に確かめます。

|確かめる対象|判定の内容|
|---|---|
|SYSVOL と NETLOGON の共有|共有があること|
|DFSR のイベント|[4.5.1節](#ch26-screen-verify-21-03-a-section)で案内する DFS Replication ログの4614・4604 などが記録されていること|
|[GPC](../GLOSSARY.md#term-gpc) と GPT|ディレクトリ側の Group Policy Container（GPC）と SYSVOL 側の [Group Policy Template](../GLOSSARY.md#term-gpt)（GPT）で、GPO のバージョンと内容がそろっていること|
|Netlogon の DC 広告|Netlogon が DC として広告していること|
|クライアントへの適用|クライアントにポリシーが実際に適用されること|

共有が見えるようになっただけでは、すべてのポリシーのファイルが正しいことまでは分かりません。スナップショットの時点にあった誤ったスクリプトが戻っていないかも、安全性の確認に含めます。

実機で確かめる：[4.2.4 DC の SYSVOL・NETLOGON 共有と nltest /dsgetdc による DC 広告状態を確認する](#ch26-observe-sysvol-netlogon-ad-advertise)

さらに詳しく：[3.4 設定値・既定値・上限の一覧](#ch26-reference-values)、[第13章「旧 FRS と現行 SYSVOL DFSR 複製の仕組み」](13-sysvol-dfsr.md#ch13-overview)

<a id="ch26-protection-limits" name="ch26-protection-limits"></a>

### 2.6 何が保護されないか

VM-Generation ID による保護は、ハイパーバイザーが値を変える操作でだけ働きます。働いた場合も、失われた更新は戻りません。

|操作・状況|VM-Generation ID の保護だけでは足りない理由|
|---|---|
|既存の VHD/VHDX を古いコピーで上書きする|ハイパーバイザーが VM-Generation ID を更新する操作ではなく、値が変わらない[[2]](#ch26-ref-2)|
|ファイルのバックアップやディスク全体のバックアップのソフトウェアで任意に戻す|同じく値が変わらず、AD DS に対応した復元の手順と一致する保証もない[[2]](#ch26-ref-2)|
|Hyper-V のチェックポイント（標準チェックポイント／運用チェックポイント）|メモリー状態を含む標準チェックポイントは Active Directory のようにノード間で複製するシステムでデータ不整合を招くおそれがあり、ボリュームシャドウコピーサービス（VSS）を使う運用チェックポイント（Production Checkpoint）と仕組みが異なる[[18]](#ch26-ref-18)。Windows Server 2016 以降の DC はスナップショットと互換性がありますが、安定した永続的なバックアップの履歴にはなりません[[15]](#ch26-ref-15)。VSS を使うスナップショットは、ゲスト内の BitLocker と両立しません[[15]](#ch26-ref-15)。チェックポイントは、未複製の変更の消失も防げません[[2]](#ch26-ref-2)|
|NTDS.DIT だけを古いファイルに置き換える|OS の状態、複製の状態、SYSVOL と食い違う|
|スナップショットの後の、まだ複製されていない発生元の更新|ほかの DC に戻す元がなく、永久に失われる[[2]](#ch26-ref-2)|
|ドメインのすべての DC を同時にスナップショットへ戻す|差分を取り込む正常な DC がなく、SYSVOL もすべての DC が権限のない同期の状態で互いを待つ[[2]](#ch26-ref-2)|
|ホスト、ディスク、バックアップが同時に壊れる|スナップショットが同じ障害の範囲にあれば、一緒に失われる|
|ランサムウェアや資格情報の窃取|スナップショットの中に、侵害された状態、盗まれた秘密、外部に仕掛けられた永続化の仕組みが残る|
|クローン作成の設定がない VM のコピー|元の DC の名前と ID が残り、同じ DC が2台になる[[1]](#ch26-ref-1)|
|長く古いスナップショットと削除の保持期間|`tombstoneLifetime` の実際の値（多くのフォレストでは作成時に 180日。未設定の場合は 60日。[第27章 3.1節](27-recovery-recycle-bin.md#ch27-deletion-retention)）を超えた古いチェックポイントや保存状態（Saved State）を戻すと、[残留オブジェクト](../GLOSSARY.md#term-lingering-object)（lingering object）が生じるため使用してはならない[[2]](#ch26-ref-2)[[15]](#ch26-ref-15)|
|VM-Generation ID を提供しないハイパーバイザー|世代の変化を検出できない。ただし、Windows Server 2008 R2 以前からある USN ロールバックの検疫（quarantine）保護（`NTDS\Parameters` の `Dsa Not Writable` = `0x4`、イベント `2095`・`2103`）が働く場合がある[[1]](#ch26-ref-1)[[15]](#ch26-ref-15)[[19]](#ch26-ref-19)|

表に挙げた項目を、保護が働かない理由ごとの3つの分類として[図26-9](#figure-26-virtualized-domain-controllers-09)に示します。

<a id="figure-26-virtualized-domain-controllers-09" name="figure-26-virtualized-domain-controllers-09"></a>

![図26-9 VM-Generation ID の保護が及ばない場面](../images/26-virtualized-domain-controllers-09.png)

**図26-9**　VM-Generation ID の保護が及ばない場面

[図26-9](#figure-26-virtualized-domain-controllers-09)に示す保護の限界は、3つの場面に分かれます。第一に、VHD の上書きや非対応基盤への移行など値自体が変わらないため保護が起動しない操作、第二に、未複製の更新の消失や全 DC の同時復元、設定ファイルなしのコピーなど保護が働いても防ぎきれない場面、第三に、誤削除や侵害といったスナップショット保護の対象外となる障害や攻撃です。

VHD/VHDX ファイルを手作業で上書きすることと、ファイルのバックアップやディスク全体のバックアップのソフトウェアで戻すことは、安全復元の対象外です[[2]](#ch26-ref-2)。どちらも VM-Generation ID を変えない操作なので、USN ロールバックによって DC が隔離されたり、フォレスト全体の清掃が必要な残留オブジェクトを生んだりするおそれがあります[[2]](#ch26-ref-2)。一方、DSRM で起動して Windows Server バックアップなどの AD DS 対応製品でシステム状態を復元する正規の手順では、VM-Generation ID が変わらなくてもバックアップ API（VSS）を通じて復元が処理され、新しい `invocationId` が生成されます[[17]](#ch26-ref-17)。システム状態バックアップがなく未起動の旧 VHD から戻す緊急時のみ、DSRM で `NTDS\Parameters` に `Database restored from backup` = `1` を手動作成して新 `invocationId` を生成させる手順がありますが、Microsoft のサポート対象外です[[17]](#ch26-ref-17)。AD DS に対応した製品を使っていても、VHD 単位の丸ごと差し替えが VM-Generation ID を更新するか、VSS を通じたシステム状態復元として扱われるかは製品と方式ごとに異なるため、事前に確認してください。

回復の手段は、守る対象ごとに役割が分かれています。安全復元が守るのはスナップショットを適用した DC の複製世代であり、削除したオブジェクトの復元には AD Recycle Bin、ストレージ障害や広範な事故からの回復にはシステム状態のバックアップやフォレスト回復を使います[[2]](#ch26-ref-2)。スナップショット（チェックポイント）は元の VM と同じストレージに依存するため、ストレージごと壊れれば一緒に失われ、別の障害範囲への退避や改ざん耐性といったバックアップの要件を満たしません。フォレスト回復では、信頼できるバックアップから最初の DC を戻した後、VM-Generation ID に対応した基盤上の仮想 DC をクローンの元にして、隔離したネットワークで DC を増やす進め方も選べます[[5]](#ch26-ref-5)。

さらに詳しく：[3.1.4 保護が働かずに DC が隔離された場合](#ch26-usn-rollback-example-a8861c7)、[第27章「AD Recycle Bin とフォレスト回復の仕組み」](27-recovery-recycle-bin.md#ch27-overview)

<a id="ch26-clone-prerequisites" name="ch26-clone-prerequisites"></a>

### 2.7 クローン作成の前提

仮想 DC のクローン作成は、安全復元と同じく VM-Generation ID の変化を検出し、仮想 DC のコピーを正式な別の DC へ作り変える仕組みです。新しい DC のオブジェクトを作るため、ドメインの条件、権限、アプリケーションの対応確認、設定ファイルの準備が事前に必要になります。

<a id="ch26-clone-prerequisites-4bfe5a4" name="ch26-clone-prerequisites-4bfe5a4"></a>

#### 2.7.1 クローン作成の条件

クローン作成には、次の条件がそろっている必要があります[[2]](#ch26-ref-2)。

- ゲストの OS が対応していること
- ハイパーバイザーが VM-Generation ID に対応していること
- Windows Server 2012 以降で動く **PDC エミュレーターがオンラインで、クローンから直接到達できること**
- クローン元の DC がクローンの権限を持つこと
- クローン元に、クローンと両立しないアプリケーションがないこと
- 適切な DCCloneConfig.xml があること
- 複製が正常であること

PDC エミュレーターが必要なのは、クローンが PDC エミュレーターに直接接続して、新しい DC のオブジェクトを作らせるからです（[2.8節](#ch26-clone-identity)）。Windows Server 2012 の DC を使うには、スキーマのバージョンが56以上で、フォレストの機能レベルが Windows Server 2003 以上である必要があります[[2]](#ch26-ref-2)。Windows Server 2025 の DC を置くフォレストは機能レベルが2016 以上でなければならないため（[第23章 2.2.1節](23-functional-levels.md#ch23-dc-compatibility-ef4402a)）、この条件はすでに満たしています。書き込み可能な DC だけでなく、[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）、[グローバルカタログ](../GLOSSARY.md#term-gc)、操作マスターの役割を持つ DC も、クローンの元にできます[[2]](#ch26-ref-2)。クローン作成に必要な条件を環境側とクローン元 DC 側に分けて[図26-10](#figure-26-virtualized-domain-controllers-10)に示します。

<a id="figure-26-virtualized-domain-controllers-10" name="figure-26-virtualized-domain-controllers-10"></a>

![図26-10 クローン作成に必要な前提](../images/26-virtualized-domain-controllers-10.png)

**図26-10**　クローン作成に必要な前提

[図26-10](#figure-26-virtualized-domain-controllers-10)のとおり、仮想 DC のクローン作成を成立させるには、ハイパーバイザーがゲスト OS へ VM-Generation ID を公開できること、PDC エミュレーターへ到達してクローンの権限を検証できることなど、環境側とクローン元 DC 側の前提をすべて満たす必要があります。これらの条件が1つでも欠けるとクローン作成は完了せず、起動したコピーは安全のため DSRM で止まります。

<a id="ch26-clone-prerequisites-bce0b55" name="ch26-clone-prerequisites-bce0b55"></a>

#### 2.7.2 クローンの権限

クローン元の DC は、ドメインのルート（ドメイン[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）の先頭のオブジェクト）に対して、制御アクセス権 DS-Clone-Domain-Controller（表示名は Allow a DC to create a clone of itself）を持っている必要があります。既定では、Cloneable Domain Controllers グループにこの権利が与えられていて、グループのメンバーは空です。この権利は、クローンが PDC エミュレーターに新しい DC のオブジェクトを作らせるときに確かめられます[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。グループに DC を加えることは、「この DC のコピーを追加の DC に作り変えてよい」と認めることであり、DC を増やせる強い権限にあたります。そのため、クローンを作らないあいだは DC をグループに入れたままにせず、VM を操作するだけの一般の運用者にはグループへの追加権限を与えません。ドメインのルートの既定の権限を外し、個々の DC に直接与える方法もありますが、後の管理者が設定に気付かず保守が難しくなるうえ、安全性も上がらないため勧められません[[2]](#ch26-ref-2)。この権限のつながりを[図26-11](#figure-26-virtualized-domain-controllers-20)に示します。

<a id="figure-26-virtualized-domain-controllers-20" name="figure-26-virtualized-domain-controllers-20"></a>

![図26-11 クローンの権限の連鎖](../images/26-virtualized-domain-controllers-20.png)

**図26-11**　クローンの権限の連鎖

[図26-11](#figure-26-virtualized-domain-controllers-20)の仕組みでは、クローン元の DC のコンピューターアカウントを `Cloneable Domain Controllers` グループ（グローバルグループ、既定 RID `522`）へ追加すると、ドメイン NC の先頭オブジェクトに、制御アクセス権 `DS-Clone-Domain-Controller`（`rightsGuid` は `3e0f7e18-2c7a-4c10-ba82-4d926db99a3e`）の許可[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）（`ExtendedRight`）が付与されます。PDC エミュレーターは、クローンから新しい DC オブジェクトの作成依頼を受けたときにこの権利を検証します。DC へ直接権限を付与する方法は避け、グループへの追加自体がクローン作成の許可にあたるため、作業完了後は速やかにメンバーから外します。

実機で確かめる：[4.6.1 Cloneable Domain Controllers グループと DS-Clone-Domain-Controller 拡張権利を確認する](#ch26-observe-cloneable-dc-group-right)

<a id="ch26-clone-prerequisites-6865ece" name="ch26-clone-prerequisites-6865ece"></a>

#### 2.7.3 クローンしてよいアプリケーションの一覧

クローン元にインストールされたサービスやプログラムも、クローンしてよいものでなければなりません。Windows に含まれるもののうちクローンしてよいものは DefaultDCCloneAllowList.xml に、管理者が追加で認めるものは CustomDCCloneAllowList.xml に列挙されます。どちらの一覧にもないサービスやプログラムがあると、クローン作成は失敗し、DC は DSRM で起動します[[1]](#ch26-ref-1)。`Get-ADDCCloningExcludedApplicationList` は、どちらの一覧にもないものを表示します。表示されたサービスやプログラムは、ベンダーに対応を確かめ、クローンできないものはクローン元からアンインストールし、残すものだけを `-GenerateXml` で CustomDCCloneAllowList.xml に書き出します[[2]](#ch26-ref-2)[[10]](#ch26-ref-10)。一覧に名前を加えることは、検査を通すための宣言にすぎず、そのアプリケーションがクローンに耐えるようになるわけではありません。コンピューター固有の ID やライセンス、証明書、管理サーバーへのエージェントの登録、固定のパス、保存された秘密を使う製品は、コピーした先で元のサーバーと重複したり動かなくなったりするおそれがあります。たとえば Windows の役割のうち、DHCP サーバー、[Active Directory 証明書サービス](../GLOSSARY.md#term-ad-cs)（AD CS）、[Active Directory Lightweight Directory Services](../GLOSSARY.md#term-ad-lds)（AD LDS）は、クローン作成に対応しない役割とされています[[20]](#ch26-ref-20)。サードパーティ製品を含め、ベンダーがクローンに対応しているかを確かめてから加えます。また、スタンドアロンのマネージドサービスアカウント（MSA）をクローン元にインストールしている場合は、`Uninstall-ADServiceAccount` で外してからクローンします。グループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）はクローンに対応しています[[2]](#ch26-ref-2)。

<a id="ch26-clone-prerequisites-2999ece" name="ch26-clone-prerequisites-2999ece"></a>

#### 2.7.4 設定ファイル DCCloneConfig.xml

DCCloneConfig.xml には、クローンのコンピューター名、サイト、IP アドレスなどのネットワークの設定を書きます。空の項目には自動の値が使われます[[1]](#ch26-ref-1)。クローンは、DSA の作業ディレクトリ、%windir%\NTDS、書き込み可能なリムーバブルメディアのドライブのルート（ドライブ文字の順）の順にファイルを探し、最初に見つけたものを使います[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。そのため、別の場所に古い設定ファイルが残っていると、意図しない設定でクローンが作られます。ファイルの名前、形式、場所を誤るとクローンは失敗するので、手で作らずに `New-ADDCCloneConfigFile` で作成します[[2]](#ch26-ref-2)。また、クローン元にファイルを置いて普通に再起動しても、クローンにはなりません。VM-Generation ID が保存値と同じなので、DC は新しい VM ではないと判断し、ファイルの名前に日時を付けて変え、通常どおり起動します[[1]](#ch26-ref-1)。クローン作成は、設定ファイルと VM-Generation ID の変化の両方がそろったときにだけ始まります。設定ファイルを探す順序と、許可リストとの照合方法を[図26-12](#figure-26-virtualized-domain-controllers-18)に示します。

<a id="figure-26-virtualized-domain-controllers-18" name="figure-26-virtualized-domain-controllers-18"></a>

![図26-12 設定ファイルの探索順と許可リストの照合](../images/26-virtualized-domain-controllers-18.png)

**図26-12**　設定ファイルの探索順と許可リストの照合

[図26-12](#figure-26-virtualized-domain-controllers-18)にある探索順では、クローンは DSA の作業ディレクトリ、`%windir%\NTDS`、書き込み可能なリムーバブルメディアの順に `DCCloneConfig.xml` を探し、最初に見つけたファイルを採用します。また、インストール済みのサービスやプログラムは Default と Custom の2つの許可リストと照合され、どちらにも載っていないものが残っていればクローン作成は失敗し、DSRM で起動します。

実機で確かめる：[4.6.2 C:\Windows\NTDS\DCCloneConfig.xml の有無と NTDS データベース・ログパスを確認する](#ch26-observe-dccloneconfig-path-ntds)

<a id="ch26-clone-prerequisites-99b76a7" name="ch26-clone-prerequisites-99b76a7"></a>

#### 2.7.5 クローン元での準備の例

クローン元で行う準備は、次の順に進みます[[2]](#ch26-ref-2)。

1. 除外アプリケーションを棚卸しします。
2. クローン元 DC を `Cloneable Domain Controllers` グループに加えます。
3. 必要に応じて `CustomDCCloneAllowList.xml` を生成し、`New-ADDCCloneConfigFile` で `DCCloneConfig.xml` を作成します。
4. クローン元 DC を正常にシャットダウンします。
5. ハイパーバイザーでディスクをコピー（または VM をエクスポート）してクローンを起動します。
6. クローン完了後に、クローン元 DC をグループから削除します。

`New-ADDCCloneConfigFile` をクローン元 DC で実行すると、ファイルを書き出す前に、次の 4つを順に検査します。1つでも通らなければ、ファイルを生成しません[[2]](#ch26-ref-2)。

- PDC エミュレーターが Windows Server 2012 以降で、到達できるか
- クローン元が `Cloneable Domain Controllers` のメンバーか
- 許可リストにないアプリケーションやサービスが残っていないか
- 既存の `DCCloneConfig.xml` が配置先に残っていないか

クローン元と同じネットワークセグメントでクローンを起動する場合は、クローン元と衝突しない静的 IP アドレスと、ドメインの DNS サーバーを設定ファイルに明示します。クローン元での準備から完了後の後片付けまでの流れを[図26-13](#figure-26-virtualized-domain-controllers-11)に示します。

<a id="figure-26-virtualized-domain-controllers-11" name="figure-26-virtualized-domain-controllers-11"></a>

![図26-13 クローン元での準備の流れ](../images/26-virtualized-domain-controllers-11.png)

**図26-13**　クローン元での準備の流れ

[図26-13](#figure-26-virtualized-domain-controllers-11)のとおり、クローン元 DC では除外アプリケーションの棚卸し、PDC エミュレーターを介したグループへの追加、PDC エミュレーターの OS 版や前提条件の検査を伴う設定ファイルの作成、正常シャットダウンまでを順に進めます。クローン元を停止したあとにハイパーバイザー側でディスクのコピーまたは VM のエクスポートを行い、クローン作成が終わったらクローン元（必要に応じてクローン先も）をグループから外して完了します。

実機で確かめる：[4.6 仮想 DC クローンの権限・許可リスト・DCCloneConfig.xml の作成を確認する](#ch26-observe-clone-prerequisites)、[4.6.3 クローン元の DC で、既定の許可リストにないアプリの件数と先頭の数件を表示する](#ch26-screen-verify-21-05-a-section)、[4.6.4 グループに加える前の New-ADDCCloneConfigFile（グループと許可リストの検査が失敗する）](#ch26-screen-verify-21-05-b-section)、[4.6.5 Cloneable Domain Controllers グループにクローン元の DC を加える](#ch26-screen-verify-21-05-c-section)、[4.6.6 グループに加えた後の New-ADDCCloneConfigFile（許可リストの検査だけが失敗する）](#ch26-screen-verify-21-05-d-section)、[4.6.7 許可リストを作った後の New-ADDCCloneConfigFile、設定ファイルの内容](#ch26-screen-verify-21-05-e-section)、[4.6.8 クローン元の NTDS フォルダーにある許可リストと設定ファイル](#ch26-screen-verify-21-05-f-section)、[4.6.9 クローンを作った後で、クローン元の DC をグループから外す](#ch26-screen-verify-21-05-g-section)

さらに詳しく：[3.2 クローン作成が失敗したときの安全動作](#ch26-clone-failure)、[3.4 設定値・既定値・上限の一覧](#ch26-reference-values)

<a id="ch26-clone-identity" name="ch26-clone-identity"></a>

### 2.8 クローン作成の順序と新しい ID

[2.7節](#ch26-clone-prerequisites)の準備がそろったクローン元のコピーを起動すると、クローン作成の処理が始まります。起動したコピーは PDC エミュレーターへ新しい DC オブジェクトの作成を依頼し、新しい識別子と RID プールを得て独立した DC として組み込まれます。

<a id="ch26-clone-identity-d7041d6" name="ch26-clone-identity-d7041d6"></a>

#### 2.8.1 クローンが別の DC になるまでの手順

コピーした VM を起動してから独立した DC として組み込まれるまでの処理と DC 間通信を[図26-14](#figure-26-virtualized-domain-controllers-02)に示します。

<a id="figure-26-virtualized-domain-controllers-02" name="figure-26-virtualized-domain-controllers-02"></a>

![図26-14 クローンが別の DC になるまで](../images/26-virtualized-domain-controllers-02.png)

**図26-14**　クローンが別の DC になるまで

[図26-14](#figure-26-virtualized-domain-controllers-02)が示す流れでは、起動したクローンは VM-Generation ID の変化を検出して安全保護を働かせたうえで、PDC エミュレーターへ新しい DC オブジェクトの作成を依頼し、昇格処理を進めます。通信は PDC エミュレーターとのやり取りに続いて、RID マスターからの RID プール取得、正常なパートナーからの差分複製へと進みます。クローンの権限を検証できない場合は DSRM のまま停止し、VM を単にコピーしただけではこの過程を通らないため別の DC にはなりません。次の一覧は、同じ過程を12 の手順に分けたもので、1〜3 は管理者が行う準備、4〜11 はクローンが起動してから自動で進む処理、12 は管理者が行う確認です[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。

1. 管理者は、クローン元の DC と複製の状態、ハイパーバイザーの対応、PDC エミュレーター、クローンの権限、アプリケーションの互換性を確かめます。
2. 管理者は、クローン元に DCCloneConfig.xml を用意し、クローン元を正常にシャットダウンしてから、ディスクをコピーするか VM をエクスポートします。稼働中の DC はコピーできず、電源断で止まった DC はクローンの元にしません[[2]](#ch26-ref-2)。
3. 管理者は、コピーから新しい VM を作り、元と重ならないネットワーク設定や MAC アドレスを割り当てます。エクスポートした VM をインポートするときは、新しい ID を持つコピーとして取り込み、同じホストでの移動やその場でのインポートとは区別します[[2]](#ch26-ref-2)。
4. 新しい VM が起動すると、ゲストのクローン DC は VM-Generation ID の変化と DCCloneConfig.xml を検出し、invocation ID を変えて RID プールを破棄します。複製の識別と RID が再利用されないようにするためです。
5. クローン処理（`DsRoleSvc`）は、失敗しても重複した DC として動かないように、次回以降は DSRM で起動するよう設定し、DNS の自動登録と Netlogon による広告を一時停止します。
6. クローン処理は、設定ファイルの読み取りと内容、アプリケーションの許可リスト、ネットワーク、PDC エミュレーターへの到達を検証します。
7. クローン DC は、PDC エミュレーターへ DRSUAPI のリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）で `IDL_DRSAddCloneDC` を呼び、クローン元のオブジェクトをもとに新しい DC のコンピューター、サーバー、NTDS Settings などの関連オブジェクトを作らせます。クローン元の権限は、このときに確かめられます[[2]](#ch26-ref-2)。
8. クローン処理は、サーバーを新しい名前とサイトに作り変え、コピーした NTDS.DIT を出発点にして DC の昇格を進めます。
9. クローン DC は、RID マスターから新しい RID プールを受け取り、新しい invocation ID と NTDS Settings を確立し、正常なパートナーから不足している差分とグローバルカタログの情報を取り込みます。
10. クローン DC は、SYSVOL を権限のない同期で取り込み、時刻、[Kerberos](../GLOSSARY.md#term-kerberos)、DNS、サービスの識別などを新しい DC として整えます。
11. クローン処理は、設定ファイルの名前に日時を付けて再び読まれないようにし、DSRM で起動する指定を外して自動再起動します。
12. 再起動後、管理者は新しい DC の名前、オブジェクトの ID、複製、SYSVOL、DNS、KDC、サイト、アプリケーションを確かめます。

<a id="ch26-clone-identity-4708b54" name="ch26-clone-identity-4708b54"></a>

#### 2.8.2 クローンが別の DC として加わったことの確認

クローン作成が完了して再起動した後は、その VM がクローン元のコピーのままではなく「別の DC」としてディレクトリに登録されたことを、識別子・ファイル・複製のそれぞれから確かめます[[2]](#ch26-ref-2)。まず `Get-ADDomainController -Filter *` や Sites and Services で、クローン元とは別のコンピューター名、別の `NTDS Settings`（異なる DSA GUID）、別の `InvocationId`、別の IP アドレスで登録されていることを確認します。次に、クローン上の `%windir%\NTDS` で `DCCloneConfig.xml` が `DCCloneConfig.<日時>.xml` へ改名されて再実行されない状態になっていること、`%windir%\debug\dcpromo.log` の末尾に `Cloning Domain Controller succeeded.` と `Clearing Boot into DSRM flag succeeded.` が記録され、一時停止していた DNS 登録設定が元に戻されていることを確認します。あわせて `repadmin /replsummary` や `Get-ADReplicationPartnerMetadata`、SYSVOL/NETLOGON 共有を確認します（クローン元 DC を停止したままコピーした場合は、クローン元も再起動して複製の疎通を確かめます）。

実機で確かめる：[4.7.1 クローンが別の DC として加わったところ](#ch26-screen-verify-21-06-a-section)、[4.7.2 クローンのコンピューター名と改名された設定ファイル](#ch26-screen-verify-21-06-b-section)、[4.7.3 クローンの処理のログ（dcpromo.log の末尾）](#ch26-screen-verify-21-06-c-section)

<a id="ch26-clone-identity-fc00c6b" name="ch26-clone-identity-fc00c6b"></a>

#### 2.8.3 PDC エミュレーターへの到達と必要な通信

IDL_DRSAddCloneDC は、MS-DRSR（ディレクトリ複製サービスのリモートプロトコル）の RPC メソッド（Opnum 28）として定義されており[[2]](#ch26-ref-2)[[3]](#ch26-ref-3)、呼び出し側から PDC エミュレーターへ直接接続できる必要があります[[2]](#ch26-ref-2)。そのため、クローンがほかの DC にだけ接続でき、PDC エミュレーターへ届かないネットワークでは、クローン作成は完了しません。完全にはルーティングされていないネットワークでは、PDC エミュレーターに届くセグメントでクローンを作り、作った後で別のネットワークへ移します。移した場合は、AD のサイトの情報も直します[[2]](#ch26-ref-2)。クローン元が PDC エミュレーターの場合もクローンは作れ、このときクローンは、途中でコンピューター名を変えて一度再起動してから昇格処理に移ります[[1]](#ch26-ref-1)。クローン作成の間、クローンは PDC エミュレーターに連絡できなければなりません。クローン元が PDC エミュレーターの場合は、クローンを起動する前にクローン元を起動し直してください[[2]](#ch26-ref-2)。コピーしたクローンが元の DC の PDC エミュレーターの役割をそのまま引き継ぐわけではなく、役割をどの DC が持つかは、既存のドメインの状態のままです。

VM-Generation ID は、ホストがゲストへ仮想デバイスを通して伝える値であり、ネットワークの通信ではありません。ファイアウォールで「VM-Generation ID のポート」を開ける、という設定はありません。一方、クローンが PDC エミュレーターに接続する IDL_DRSAddCloneDC と、AD の複製は RPC を使うので、[エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)の TCP 135 と、動的に割り当てられるポート（既定は49152–65535）に届く必要があります[[2]](#ch26-ref-2)[[3]](#ch26-ref-3)[[7]](#ch26-ref-7)。このほか、DNS による PDC エミュレーターや DC の検索、Kerberos、Server Message Block（SMB）、SYSVOL の DFSR、[Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）による管理なども、それぞれの用途で必要な通信が許可されているかを確かめてください。クローン作成に関わる通知とネットワーク通信の経路を[図26-15](#figure-26-virtualized-domain-controllers-17)に示します。

<a id="figure-26-virtualized-domain-controllers-17" name="figure-26-virtualized-domain-controllers-17"></a>

![図26-15 クローン作成に必要な通信](../images/26-virtualized-domain-controllers-17.png)

**図26-15**　クローン作成に必要な通信

[図26-15](#figure-26-virtualized-domain-controllers-17)から読み取れるように、ハイパーバイザーからクローンへの VM-Generation ID の通知は仮想デバイス経由で行われるためネットワークポートは不要です。一方、クローンから PDC エミュレーターへ `IDL_DRSAddCloneDC` を送る通信には RPC を使うため、エンドポイントマッパー（TCP 135）と動的ポートへの到達が必須であり、あわせて DNS や Kerberos、SMB、DFSR、ADWS などの関連通信も確認します。

コピーした VM を元とは別のネットワークに置く場合は、PDC エミュレーターへ直接届く経路、DNS のリゾルバー、サイトとサブネットの対応、時刻、正常な書き込み可能なパートナーへの経路を確かめます。クローン作成が成功するには、IP で通信できるだけでなく、RPC の通信がファイアウォールで許可されている必要があります。安全復元の権限のない同期でも、パートナーの名前を解決できることに加えて、RPC と SYSVOL の同期の通信が許可されている必要があります。失敗したときは、ファイアウォールをすべて開ける前に、どの通信がどの段階で失敗しているかを特定します。そうしないと、原因が分からないまま、必要のない通信まで許可することになります。

実機で確かめる：[4.7 クローン起動後の新 DC 登録と dcpromo.log を確認する](#ch26-observe-clone-identity)

さらに詳しく：[3.2 クローン作成が失敗したときの安全動作](#ch26-clone-failure)、[3.4 設定値・既定値・上限の一覧](#ch26-reference-values)

<a id="ch26-hypervisor-trust" name="ch26-hypervisor-trust"></a>

### 2.9 配置と特権の境界

DC を何台作っても、同じホスト、ストレージ、バックアップの管理基盤、電源、ネットワークにまとめて置けば、その1つが止まったときに、すべての DC が同時に止まります。フォレストやドメインのすべての DC を同じハイパーバイザーのホストで動かすことは、DC を1台しか持たないのと同じ単一障害点になります[[2]](#ch26-ref-2)。DC は別々のホストに分け、どの障害にどこまで耐えるかを決めて配置します。また、ハイパーバイザーで VM のメモリーやディスク、コンソール、エクスポート、スナップショットを操作できる人は、ディスクのコピーを持ち出したり、スナップショットを戻したりして、ゲストの DC を事実上思いどおりにできます。そのため、DC の VM を操作できる運用者を、一般のサーバーを扱う運用者と同じ低い階層（tier）に置くことはできません（[第64章 1.3節](64-tier-model.md#ch64-administrative-boundaries)）。DC を配置するホスト構成と障害の影響範囲の違いを[図26-16](#figure-26-virtualized-domain-controllers-13)で比較します。

<a id="figure-26-virtualized-domain-controllers-13" name="figure-26-virtualized-domain-controllers-13"></a>

![図26-16 DC を置くホストと共通の障害](../images/26-virtualized-domain-controllers-13.png)

**図26-16**　DC を置くホストと共通の障害

[図26-16](#figure-26-virtualized-domain-controllers-13)のとおり、複数の DC を同じホストや共有基盤へまとめて配置した場合、その基盤が停止しただけで全 DC が同時に停止してしまいます。DC を別々のホストへ分散しておけば単一ホストの故障が全 DC へ波及するのを防げるため、ストレージや電源までどこまで分離するかは許容する障害範囲に合わせて設計します。

ホストの管理基盤が、その上で稼働する DC の AD 認証に依存する構成は避けます。たとえば、ホストへのサインイン、バックアップの復号、回復元 VM を置くストレージ制御が AD 認証に依存していると、AD が全面停止した際に回復手段そのものが塞がれ、最初の DC を復旧できなくなります。AD が停止していても使える緊急用のアクセス手段や独立した認証、オフラインで利用できる媒体と鍵を用意しておきます。AD の停止によって回復手段自体が塞がれてしまう循環依存を[図26-17](#figure-26-virtualized-domain-controllers-19)に示します。

<a id="figure-26-virtualized-domain-controllers-19" name="figure-26-virtualized-domain-controllers-19"></a>

![図26-17 AD の停止が回復を妨げる依存](../images/26-virtualized-domain-controllers-19.png)

**図26-17**　AD の停止が回復を妨げる依存

[図26-17](#figure-26-virtualized-domain-controllers-19)は、ホストへのサインイン、バックアップの復号、ストレージの制御が AD の認証に依存し、その AD が停止すると回復の手段が使えなくなる、循環した依存を示しています。

オンプレミスの Hyper-V などで仮想 DC を運用するときも、ストレージの書き込み保証と保存状態の扱いに同じ原則が当てはまります[[2]](#ch26-ref-2)[[15]](#ch26-ref-15)。[Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）はトランザクションログの永続化に Forced Unit Access（FUA）を使います。FUA の指定が仮想ディスクまで伝わるように、[`ntds.dit`](../GLOSSARY.md#term-ntds-dit)・ログ・SYSVOL を置く仮想ディスクは仮想 IDE ではなく仮想 SCSI コントローラーに接続し、ホストのディスクは、バッテリ バックアップ付きキャッシュの HBA、RAID などのストレージ コントローラー、UPS、ディスクの書き込みキャッシュの無効化のいずれかで、書き込みの耐久性を確保します。本番の仮想 DC には、性能劣化や親ディスク破損の影響を受けにくい固定サイズ VHDX を使い、誤って古い状態へ戻る事故を招きやすい差分ディスク（Differencing VHDX）は避けてください。パススルーディスクは仮想ディスクファイルを持たずクローン作成に使えないため、クローン作成の対象にしない DC に限って選べます[[2]](#ch26-ref-2)[[15]](#ch26-ref-15)。さらに、VM を長期間一時停止・保存状態（Saved State）のまま放置したり、`tombstoneLifetime` の実際の値を超える古いチェックポイントを残したりすると、再開・適用時に削除済みオブジェクトが復活する残留オブジェクトの原因になるため避けます[[2]](#ch26-ref-2)[[15]](#ch26-ref-15)。

仮想 DC の時刻には、AD のドメイン階層に沿って合わせる仕組みと、ホストが統合サービスでゲストの時計を補正する仕組みの2つが関係し、どちらを使うべきかはゲストのバージョンや役割、基盤によって違います（[第7章 3.1.3節](07-windows-time.md#ch07-precision-virtualization-1dafb32)）。実際に使われている同期の仕組みを確かめ、AD の階層に沿った同期とホストによる補正を同時に動かさないでください。Kerberos は時刻のずれに影響されるので、KDC の時刻、PDC エミュレーターが参照する外部の時刻源、一時停止や移動から戻ったときのゲストの時計を確かめておきます。VM-Generation ID による保護は、時刻の問題や DNS の設定を直すものではありません。

<a id="ch26-azure-dc" name="ch26-azure-dc"></a>

#### 2.9.1 Azure VM に置く DC のストレージ、ネットワーク、停止

Azure VM 上で動く AD DS も、複製相手を持つ通常のドメインコントローラーです。オンプレミスのドメインを拡張する場合は、Azure のサブネットを AD のサイトに登録し、オンプレミスとの経路を[サイトリンク](../GLOSSARY.md#term-site-link)に表します[[11]](#ch26-ref-11)。可用性ゾーンの配置は Azure の障害範囲を分け、AD のサイトとサブネットは、DC の探索と複製の経路を決めます。どちらか一方の設定で両方を代用できません。

| 決める項目 | Azure VM に置く DC の設計 |
|---|---|
| ディスク | OS には永続マネージドディスクを使い、エフェメラル OS ディスクは使いません。`NTDS.dit`、ログ、SYSVOL は別の永続データディスクに置き、そのディスクのホストキャッシュを `None` にします。ESE が書き込み順序を管理するためです。 |
| アドレスと DNS | Azure の NIC に静的なプライベート IP を割り当てます。DC が DNS を提供する場合、必要な仮想ネットワークから AD の名前を解決できるよう、カスタム DNS を構成します。 |
| 可用性 | DC を少なくとも 2台にし、異なる可用性ゾーンに配置します。リージョンでゾーンが利用できなければ、可用性セットを使います。可用性セットに 2台を置く構成は、Azure の導入例[[12]](#ch26-ref-12)にもあります。 |

ゲスト OS からシャットダウンした `Stopped` と、Azure がホストリソースの割り当てを解除した `Stopped (Deallocated)` は、異なる電源状態です[[13]](#ch26-ref-13)。Azure ポータルから DC の VM を停止すると、VM は割り当て解除されます。その VM を再起動すると、VM-Generation ID と invocation ID がリセットされ、現在の RID プールが破棄され、SYSVOL は権限のない同期の対象になります[[11]](#ch26-ref-11)（[2.4節](#ch26-safe-restore)と[2.5節](#ch26-sysvol-resync)）。割り当て解除と再起動をくり返すと、そのたびに RID プールが破棄されるため、ドメインの RID プールの枯渇につながることがあります[[11]](#ch26-ref-11)。そのため、ポータルから停止せず、ゲスト OS からシャットダウンして再起動します[[11]](#ch26-ref-11)。ドメインの DC がすべて Azure 上にあり、全台を同時に停止して割り当て解除すると、再起動したどの DC も権限のある同期の基準になる複製元を見つけられず、手動での対処が必要になります[[11]](#ch26-ref-11)。保守後は、DC の識別子、Directory Service と DFS Replication のイベント、複製の最終成功時刻を照合します。

さらに詳しく：[3.3 バージョンによる違いと Windows Server 2025 での位置付け](#ch26-version-differences)、[第62章「Active Directory への攻撃経路と検知」](62-security-attacks-defense-tier-model.md#ch62-overview)

<a id="ch26-observations" name="ch26-observations"></a>

### 2.10 状態の確認に使う値とコマンド

`msDS-GenerationId` は比較の基準になる保存値を、イベント `2170` は世代変化の検出を、`InvocationId` と DC 一覧は世代切り替えや別 DC としての登録を、`LastReplicationSuccess` は復元後の受信複製の成否を表します。安全復元やクローン作成の確認・切り分けに使う主な値とコマンドを次の表にまとめます。

| 値・状態 | 意味 | 確認方法・コマンド | 関連する節 |
| --- | --- | --- | --- |
| AD に保存された `msDS-GenerationId` と世代通知デバイス | 仮想 DC が世代の比較に用いる保存値と ACPI デバイス稼働状態 | `Get-PnpDevice`、`Get-ADComputer -Properties msDS-GenerationId`（[画面26-3](#ch26-screen-verify-21-01-a)） | [2.3.2節](#ch26-vm-generation-id-5465914)、[4.2.3節](#ch26-screen-verify-21-01-a-section) |
| Directory Service イベント `2170`・`1109`・`2208` と System イベント `16654` | 世代変化の検出、`invocationId` 切り替え、SYSVOL 初期化、RID プール破棄の記録 | `Get-WinEvent`・イベントビューアー（[画面26-11b](#ch26-screen-verify-21-03-c)） | [2.4.2節](#ch26-safe-restore-787c11f)、[4.5.2節](#ch26-screen-verify-21-03-c-section) |
| DC 一覧のクローンの名前と `InvocationId` | クローンが別の DC として加わり、別のデータベース世代を持つことを示す情報 | `Get-ADDomainController`、`repadmin /showutdvec`（[画面26-16a](#ch26-screen-verify-21-06-a)） | [2.8.2節](#ch26-clone-identity-4708b54)、[4.7.1節](#ch26-screen-verify-21-06-a-section) |
| `LastReplicationSuccess` と `LastReplicationResult` | 受信パートナーおよびパーティションごとの最後の成功時刻と直近の結果 | `Get-ADReplicationPartnerMetadata`（[画面26-12](#ch26-screen-verify-21-07-a)） | [4.5.5節](#ch26-post-restore-checks) |
| USN ロールバック検疫イベント（`2095`・`2103`）と `Dsa Not Writable` | 非対応の巻き戻しで DC が自己隔離した状態（`0x4`） | `Get-WinEvent`、`NTDS\Parameters\Dsa Not Writable`（[画面26-17](#ch26-screen-verify-21-18)） | [3.1.4節](#ch26-usn-rollback-example-a8861c7)、[4.8節](#ch26-observe-usn-rollback-quarantine-flag) |

<a id="ch26-details" name="ch26-details"></a>

## 3. 詳細：ロールバック保護・クローン失敗時の動作と仕様

<a id="ch26-usn-rollback-example" name="ch26-usn-rollback-example"></a>

### 3.1 USN ロールバックと保護の具体例

前提：[2.1 仮想ディスクの時点と分散ディレクトリの時点](#ch26-disk-and-directory-time)、[2.2 複製で使う識別子を分ける](#ch26-replication-identities)、[2.4 安全復元（safe restore）の処理](#ch26-safe-restore)

スナップショット適用の前後で更新番号（USN）と up-to-dateness vector がどう動くかによって、パートナー DC へ伝わる更新と、復元した DC へ戻る更新・失われる更新が分かれます。

<a id="ch26-usn-rollback-example-83d6604" name="ch26-usn-rollback-example-83d6604"></a>

#### 3.1.1 番号の再利用による分岐と invocation ID の変更

説明のための例として、DC-A の invocation ID が I1、スナップショットを取った時点の USN が100 で、その後 DC-A で USN 200 までの更新が行われ、DC-B がそれを I1 の USN 200 まで受け取ったとします。DC-A をスナップショットへ戻し、I1 のまま USN 101 を別の更新に使うと、DC-B は「I1 の200 までは受信済み」と記録しているので、新しい101 を受け取る必要がないと判断し得ます。これが番号の再利用による分岐であり、DC-A と DC-B は同じ番号に別の内容を持ったまま食い違います。時刻のずれや DNS の不調とは原因が違うので、それらを直しても解消しません。

VM-Generation ID が変わる基盤でスナップショットを適用した場合は、DC-A が保存値との違いを検出し、invocation ID を I2 へ変えます。USN が101 から再開しても、I2 の更新は DC-B が記録している I1 の受信履歴とは別の世代として扱われる仕組みです。DC-B は I2 の更新をまだ1つも受け取っていないため、I2 側の更新をすべて要求し、新しい変更が正しく伝わります。加えて、DC-A は DC-B が持つ現在のオブジェクトの差分を、Non-Authoritative Restore と同じように取り込み直します。スナップショットの後に DC-A で行われ、DC-B へ複製済みだった更新（例の USN 101〜200）も、この同期で DC-A へ戻ります[[1]](#ch26-ref-1)。

戻ってくる更新の範囲は、復元した DC の Up-To-Dateness（UTD）ベクトル（どの DC のどの世代の更新を、どの USN まで受け取ったかの記録。[第11章 2.4節](11-replication-model.md#ch11-progress)）で決まります。DC-B は、DC-A が示す UTD ベクトルにすでに含まれている更新を送らないからです。上の例で I1 の101〜200 が DC-A に戻るのは、DC-A が I1 について示す USN が、スナップショットの時点の100 を超えていないからです。invocation ID を変えた DC の UTD ベクトルには、古い invocation ID が `(retired)` として USN とともに残ります（後の[画面26-10b](#ch26-screen-verify-21-02-b)）。逆に、古い invocation ID に記録された USN が、スナップショットの後の更新の番号以上になっていれば、それらの更新は受け取り済みとみなされ、ほかの DC に残っていても戻りません。

DC-A が invocation ID を変えないまま戻る場合と、I2 へ切り替える場合の違いを、DC-B の受信履歴とあわせて[図26-18](#figure-26-virtualized-domain-controllers-03)で比較します。

<a id="figure-26-virtualized-domain-controllers-03" name="figure-26-virtualized-domain-controllers-03"></a>

![図26-18 invocation ID を変えない復元と変える復元](../images/26-virtualized-domain-controllers-03.png)

**図26-18**　invocation ID を変えない復元と変える復元

[図26-18](#figure-26-virtualized-domain-controllers-03)は、invocation ID を変えずに USN を再利用した場合と、invocation ID を変えた場合の違いを示しています。DC-A が I1 のまま USN 101 から再開すると、すでに「I1 は200 まで受信済み」と記録している DC-B は、同じ世代で再利用された USN の更新を処理済みとみなして取り込まないおそれがあります。一方、仮想化保護によって DC-A が世代を I2 へ切り替えれば、DC-B は新しい世代の更新をすべて要求するため不整合を防げます。ただし、世代を切り替えてもバックアップ以降に未複製だった変更までは戻りません。

実機で確かめる：[4.3.2 repadmin /showutdvec と/showrepl で Invocation ID・USN を確認する](#ch26-observe-utdvec-invocation-usn)

<a id="ch26-usn-rollback-example-f07f188" name="ch26-usn-rollback-example-f07f188"></a>

#### 3.1.2 失われる更新と戻す前の確認

更新が戻るには、DC-B のような正常な書き込み可能 DC が必要です。RODC は差分を送る元になりません[[2]](#ch26-ref-2)。また、DC-A でスナップショットの後に作ったオブジェクトが、一度もほかの DC へ複製されないうちにスナップショットへ戻されると、ほかの DC には戻す元がありません。安全復元は、失われた更新をバックアップなどから作り直す機能ではありません。**その DC で発生し、スナップショットの後にまだ複製されていなかった更新は、永久に失われます。**[[2]](#ch26-ref-2)復元した DC が操作マスターの役割を持っていた場合、次の受信複製で役割の所有を確かめるまで、その役割は使えません。

そのため、スナップショットを適用する前に、その DC で発生した変更がすべてパートナーへ送られたかを確かめます[[2]](#ch26-ref-2)。`repadmin /showrepl <復元するDC> /repsto` を実行すると、その DC から変更を受け取るパートナーと、その DC の DSA オブジェクト GUID が表示されます。次に `repadmin /showchanges <パートナー> <そのDSAオブジェクトGUID> <NC>` を実行すると、パートナーがその DC からまだ受け取っていない変更が表示されます（件数だけなら `/statistics` を付けます）。書き込み可能なパートナーのうち少なくとも1台がすべて受け取っていれば、残りのパートナーにも推移的な複製で届くので、一般に戻してよい状態とされます[[2]](#ch26-ref-2)。安全復元の後に取り戻せる更新と失われる更新の違いを[図26-19](#figure-26-virtualized-domain-controllers-06)に示します。

<a id="figure-26-virtualized-domain-controllers-06" name="figure-26-virtualized-domain-controllers-06"></a>

![図26-19 戻る更新と失われる更新](../images/26-virtualized-domain-controllers-06.png)

**図26-19**　戻る更新と失われる更新

[図26-19](#figure-26-virtualized-domain-controllers-06)では、スナップショットへ戻す前に DC-B へ複製済みだった更新1 と、未複製だった更新2 の扱いの違いが分かります。更新1 は安全復元後に DC-B から差分として取り戻せますが、どの DC にも複製されていなかった更新2 は復元元が存在しないため失われます。また、複製済みの変更であっても戻せる範囲は[3.1.1節](#ch26-usn-rollback-example-83d6604)のとおり UTD ベクトルで決まるため、戻す前に未複製の変更が残っていないかを必ず確認しておきます。

実機で確かめる：[4.5.5 復元後の受信複製とデータの状態を確認する](#ch26-post-restore-checks)、[4.3.3 repadmin /replsummary で保守前の複製遅延と失敗件数を確認する](#ch26-observe-replsummary-precheck)

<a id="ch26-usn-rollback-example-2e7efcd" name="ch26-usn-rollback-example-2e7efcd"></a>

#### 3.1.3 スナップショットへ戻した例

実際に仮想 DC をスナップショットへ戻すと、`highestCommittedUSN` の数値そのものは起動直後の内部更新によって復元前より大きくなる場合があります。安全復元は USN の値を巻き戻すのではなく、`invocationId` を新しい GUID に切り替えることで過去の世代と区別するため、`highestCommittedUSN` の大小だけでは保護が働いたかを判断できません[[1]](#ch26-ref-1)。確認すべきなのは、`invocationId` が新しい値に変わったこと（イベント `1109`）と、`repadmin /showutdvec` に古い `invocationId` が `(retired)` としてどの USN で記録されたかです。

スナップショットの後にその DC で作成し、パートナー DC へ複製済みだったオブジェクトは、安全復元によって戻ってきます。具体的には、パートナーが持つその更新の USN がイベント `1109` に記録された旧 `invocationId` の退避時 USN より大きければ、Non-Authoritative Restore と同じ差分の取り込みで復元されます。反対に、送信複製が止まっていたなどの理由でどのパートナーにも届いていなかった更新は、パートナー側にも存在しないため失われます。復元後は `LastReplicationResult` が `0` であることだけで安心せず、スナップショット後に行った変更が実際にディレクトリに残っているかをオブジェクト単位でも確認します。

実機で確かめる：[4.4 スナップショット復元前後の世代切り替えと複製状態を確認する](#ch26-observe-usn-rollback-example)、[4.4.2 復元前のユーザーと複製の記録](#ch26-screen-verify-21-02-a-section)、[4.4.3 復元後の invocation ID、USN、ユーザーの有無、UTD ベクトル](#ch26-screen-verify-21-02-b-section)

<a id="ch26-usn-rollback-example-a8861c7" name="ch26-usn-rollback-example-a8861c7"></a>

#### 3.1.4 保護が働かずに DC が隔離された場合

VM-Generation ID による保護が働かない方法（VHD ファイルの手作業での差し替えや非対応基盤でのロールバックなど）で戻した後に、複製相手との USN の矛盾から USN ロールバックが検出されると、その DC は複製の拡大を防ぐために自身を検疫（隔離）します[[15]](#ch26-ref-15)[[19]](#ch26-ref-19)。このとき `Directory Service` ログには、イベント `2095`（USN ロールバックの検知）と、サポート対象外の復元手順が検出されて Netlogon サービスを一時停止したことを示すイベント `2103` が記録されます。あわせて、レジストリ `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` に `Dsa Not Writable`（空白を含む名前、型は `REG_DWORD`）が値 `0x4` で書き込まれ、ディレクトリの書き込みと Netlogon の DC 広告が止められます（正常稼働時はこの値自体が存在しません）[[15]](#ch26-ref-15)[[19]](#ch26-ref-19)。

この `Dsa Not Writable` を手動で削除したり `0` に書き換えたりして無理に複製へ戻しても、データベース内部にある食い違った USN の更新は解消されないため回復にはならず、かえって不整合や残留オブジェクトを広げる原因になります[[19]](#ch26-ref-19)。原因が非対応の復元なのか、管理されていないコピーなのか、長期間のオフラインなのかを調べたうえで、その DC を強制降格（`-ForceRemoval`）してメタデータをクリーンアップし、正常な DC から改めて昇格し直すか、公式の回復手順に従います。復元した DC が起動したというだけで、本番のネットワークへつなぎ直さないでください。

実機で確かめる：[4.8 USN ロールバック検疫イベント（2095・2103）と NTDS\Parameters の Dsa Not Writable を確認する](#ch26-observe-usn-rollback-quarantine-flag)

<a id="ch26-clone-failure" name="ch26-clone-failure"></a>

### 3.2 クローン作成が失敗したときの安全動作

前提：[2.7 クローン作成の前提](#ch26-clone-prerequisites)、[2.8 クローン作成の順序と新しい ID](#ch26-clone-identity)

クローン作成は、[2.7節](#ch26-clone-prerequisites)の条件が1つでも欠けると完了しません。そのとき DC は、元の DC と同じ ID のコピーが通常の DC として動き出さないようにします。起動時に DC が VM-Generation ID と設定ファイルの有無で動作を振り分ける流れを[図26-20](#figure-26-virtualized-domain-controllers-12)に示します。

<a id="figure-26-virtualized-domain-controllers-12" name="figure-26-virtualized-domain-controllers-12"></a>

![図26-20 起動時に DC が選ぶ動作](../images/26-virtualized-domain-controllers-12.png)

**図26-20**　起動時に DC が選ぶ動作

[図26-20](#figure-26-virtualized-domain-controllers-12)のとおり、起動時に VM-Generation ID が保存値と一致していれば DC は通常起動し、設定ファイルが残っていれば日時を付けて改名します。値が変化していた場合は設定ファイルの有無で分岐し、ファイルがあればクローン作成を実行しますが、条件不足などで失敗したときは安全のため DSRM で起動します。設定ファイルがなければ安全復元だけが動いてクローンにはならないため、意図せず作られたコピーは速やかにネットワークから切り離してください。VM-Generation ID を提供しない基盤ではこの変化自体を検出できません。

VM-Generation ID が未提供の基盤で `DCCloneConfig.xml` が検出された場合、ゲストは `Directory Service` ログにイベント `2175` を記録し、ファイル名を変更して DSRM で起動します[[1]](#ch26-ref-1)[[14]](#ch26-ref-14)。設定ファイルの存在はクローン意図を示す一方、安全にクローンを進める基盤側の前提が欠けているためです。対応基盤上でも、次のいずれかがあるとクローン作成は失敗します。

- 設定ファイルの読み取り不良や値不備（`29249`）
- 許可リスト外のアプリケーションの残存（`29250`）
- PDC エミュレーターへの接続不可（`29253`・`29254`）
- クローン元の権限不足（`29255`）

このとき `Directory Service` ログにイベント `2160`（開始）と `2162`（失敗）、`System` ログ（ソース `DSROLE-Server`）にイベント `29218` と各原因イベントが記録され、`safeboot dsrepair` を維持したまま DSRM で起動します[[1]](#ch26-ref-1)[[14]](#ch26-ref-14)。この DSRM 起動は、AD DS 破損による復元要求ではなく、元の DC と同一の名前・ID を持つコピーが通常稼働して本番環境を乱すのを防ぐ安全措置です。非対応基盤で起動してしまった場合は、対応基盤へクローンのメディアを移してやり直せます[[1]](#ch26-ref-1)。

反対に、VM-Generation ID は変わったものの `DCCloneConfig.xml` が存在しないコピーでは、`invocationId` の変更と RID プール破棄という保護のみが働き、クローン作成は開始されません。そのコピーは元の DC と同じ名前と ID のまま稼働を続けるため、速やかにネットワークから切り離すことが求められます[[1]](#ch26-ref-1)。ゲスト OS 側でコンピューター名を変えたり、DSRM 起動指定を外して通常起動させたりしても、正式なクローン処理（[2.8節](#ch26-clone-identity)の手順 7）を経ない限り新しい DC オブジェクトは作られないので、こうした操作ではクローンになりません。

クローンをやり直すときは、ゲストがレジストリの `VDCisCloning` の値で最初の試行かやり直しかを見分け、やり直しでは最初の試行で行った保護の処理（invocation ID の変更と RID プールの破棄）を繰り返しません[[1]](#ch26-ref-1)。この状態を示すレジストリの値やファイルを削除して「最初の状態に戻す」処置は、公開されたサポート手順に載っている場合を除き、行わないでください。やり直す前には、失敗の原因、使った設定ファイル、VM-Generation ID、PDC エミュレーターへの接続、クローンのオブジェクトが作られたかどうかを記録しておきます。その際、クローン元の本番の DC を誤って変更しないように注意します。失敗した時点によっては、クローンが元の DC と同じ名前のまま残っているので、操作の対象を取り違えやすいです。

クローン元からインポートしたスナップショットがクローンに残っていると、後でそれを適用したときに、クローンがクローン元の DC の状態とネットワーク設定に戻ってしまいます。その結果、同じ DC が2台になり、複製の失敗や IP アドレスの重複を招きます[[2]](#ch26-ref-2)。そのため、ディスクをコピーする前か、インポートした後に、スナップショットを削除します[[2]](#ch26-ref-2)。また、クローン元に静的な MAC アドレスが割り当てられていると、コピーした VM は正しく通信できないので、新しい一意の MAC アドレスを割り当てます[[2]](#ch26-ref-2)。スナップショットの削除もストレージを変更する操作なので、本番のクローン元のものを誤って消さないように、どちらの VM のスナップショットかを確かめてから行います。

実機で確かめる：[4.4.1 DC の bcdedit 起動構成と VM-Generation ID 関連イベント（2168〜2173）を確認する](#ch26-observe-bcdedit-and-clone-events)

<a id="ch26-version-differences" name="ch26-version-differences"></a>

### 3.3 バージョンによる違いと Windows Server 2025 での位置付け

前提：[2.3 VM-Generation ID の入力](#ch26-vm-generation-id)、[2.4 安全復元（safe restore）の処理](#ch26-safe-restore)、[2.7 クローン作成の前提](#ch26-clone-prerequisites)

VM-Generation ID による保護とクローン作成は、Windows Server 2012 で導入された機能であり、Windows Server 2025 で新しく加わったものではありません。Windows Server 2016、2019、2022 のゲストでも、対応したホストと、[2.7節](#ch26-clone-prerequisites)で述べたドメインの条件がそろっていることが前提になります。公開されている製品対応表は Windows Server 2012 時点の Hyper-V を前提にしているため、現在サポートされる製品一覧としてそのまま当てはめることはできません。導入する Windows Server 2025 の DC、ドメインとフォレストの機能レベル、ハイパーバイザー、ゲストの統合サービスやドライバー、バックアップ製品の組み合わせについて、それぞれの対応を確かめます。たとえば Hyper-V [レプリカ](../GLOSSARY.md#term-replica)で仮想 DC を保護する場合、計画フェールオーバー（Planned Failover）と計画外フェールオーバー（Unplanned Failover）のどちらでも、切り替え先のレプリカ VM は起動時に VM-Generation ID の変化を検出します。その結果、安全復元（`invocationId` の変更・RID プールの破棄・SYSVOL の権限のない同期）を実行します[[16]](#ch26-ref-16)。両者の違いは未複製の変更の扱いにあります。計画フェールオーバーでは元の VM の停止後に未送信の差分をレプリカへ送ってから切り替えるため変更を失いませんが、計画外フェールオーバーでは停止前の未複製の変更は失われます[[16]](#ch26-ref-16)。

[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（LAPS）は、Windows Server 2025 と Windows 11 24H2 以降で、OS のイメージのロールバックを検出できます。この機能は、管理するローカルアカウントのパスワードを AD へ保存するたびに、ランダムな GUID を AD の `msLAPS-CurrentPasswordVersion` 属性とローカルの両方に書きます。処理のたびに2つを比べ、違っていればすぐにパスワードを変えます。この属性は Windows Server 2025 のフォレストスキーマで追加されます（`Update-LapsADSchema` では追加されず、Windows Server 2025 のスキーマ拡張が必要です）[[6]](#ch26-ref-6)。目的は、AD に保存されたパスワードと、ロールバックしたコンピューターのパスワードの食い違いを解消することであり、AD DS の VM-Generation ID による保護や USN ロールバックの保護の代わりにはなりません。また、この機能はコンピューターが AD に認証できることを前提にしているので、ロールバックによってコンピューターアカウントのパスワードまで食い違うと働きません[[6]](#ch26-ref-6)。

DC をスナップショットへ戻すと、DSRM の管理者のパスワードのように DC のローカルに保存された値もスナップショットの時点のものになります。安全復元がほかの DC から取り込むのはディレクトリの差分なので、こうしたローカルの値は、現在の値へ自動では更新されません。

<a id="ch26-reference-values" name="ch26-reference-values"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.2 複製で使う識別子を分ける](#ch26-replication-identities)、[2.4 安全復元（safe restore）の処理](#ch26-safe-restore)、[2.7 クローン作成の前提](#ch26-clone-prerequisites)

仮想 DC の復元保護・クローン作成・USN ロールバック検疫に関わる主要な属性、ファイル、レジストリ値、イベント ID をまとめます。

| 項目 | 格納場所・種別 | 既定値・仕様 | 意味と注意点 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| `msDS-GenerationId` | 各 DC コンピューターオブジェクトの属性 | 非複製・スキーマ定義 16バイト | DC がローカル DIT に持つ VM-Generation ID の基準値[[1]](#ch26-ref-1)[[8]](#ch26-ref-8) | [4.2.3節](#ch26-screen-verify-21-01-a-section)、[4.4.2節](#ch26-screen-verify-21-02-a-section) |
| `DCCloneConfig.xml` の探索順 | ファイルパス | ① DSA 作業フォルダー→② `%windir%\NTDS`→③ 書き込み可能リムーバブルメディアのルート（ドライブ文字順） | 最初に見つかった 1 ファイルを使用。成功時または同一世代起動時は日時付きファイル名へ改名[[1]](#ch26-ref-1)[[2]](#ch26-ref-2) | [4.6.7節](#ch26-screen-verify-21-05-e-section)、[4.7.2節](#ch26-screen-verify-21-06-b-section)、[4.6.2節](#ch26-observe-dccloneconfig-path-ntds) |
| クローン許可リスト | `%windir%\System32\DefaultDCCloneAllowList.xml` / `%windir%\NTDS\CustomDCCloneAllowList.xml` | DHCP・AD CS・AD LDS はクローン作成の対象外 | どちらにもないプログラム・サービスがあると設定ファイル生成およびクローン起動が停止[[1]](#ch26-ref-1)[[2]](#ch26-ref-2)。DHCP・AD CS・AD LDS の扱いは[[20]](#ch26-ref-20) | [4.6.3節](#ch26-screen-verify-21-05-a-section)、[4.6.8節](#ch26-screen-verify-21-05-f-section) |
| `Cloneable Domain Controllers` / `DS-Clone-Domain-Controller` | ドメイン NC ルートの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL） / グローバルグループ（RID `522`） | 既定メンバーは空、`rightsGuid` `3e0f7e18-2c7a-4c10-ba82-4d926db99a3e` | PDC エミュレーターが `IDL_DRSAddCloneDC`（Opnum 28）実行時にクローン元 DC の権限を検証[[2]](#ch26-ref-2)[[3]](#ch26-ref-3) | [4.6.5節](#ch26-screen-verify-21-05-c-section)、[4.6.1節](#ch26-observe-cloneable-dc-group-right) |
| `VDCisCloning` | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` | クローン試行中のみ設定 | クローン再試行時に `invocationId` 変更と RID プール破棄の二重実行を防ぐ内部状態値[[1]](#ch26-ref-1) | —（クローン完了ログの確認は[4.7.3節](#ch26-screen-verify-21-06-c-section)） |
| `Database restored from backup` | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters`（`REG_DWORD`） | 緊急 VHD 復元時に `1` を手動作成 | システム状態バックアップがない緊急時に未起動の旧 VHD を DSRM で起動して新 `invocationId` を生成させるサポート対象外の代替設定（正規のシステム状態バックアップ復元では手動設定不要）[[17]](#ch26-ref-17) | —（同じキーの `Dsa Not Writable` 確認は[4.8節](#ch26-observe-usn-rollback-quarantine-flag)） |
| `Dsa Not Writable` | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters`（`REG_DWORD`、空白入り） | 正常時は未設定、USN ロールバック検疫時は `0x4` | 非対応ロールバック検知時に書き込みと DC 広告を停止する検疫フラグ。手動クリアで復帰させてはならない[[15]](#ch26-ref-15)[[19]](#ch26-ref-19) | [4.8節](#ch26-observe-usn-rollback-quarantine-flag) |
| チェックポイント・保存状態の許容期間 | 仮想基盤の運用上限 | `tombstoneLifetime` の実際の値（[第27章 3.1節](27-recovery-recycle-bin.md#ch27-deletion-retention)）未満 | これを超える古い状態を適用・再開すると残留オブジェクトの原因になるため破棄する[[2]](#ch26-ref-2)[[15]](#ch26-ref-15) | [第27章 3.1.1節](27-recovery-recycle-bin.md#ch27-observe-tombstone-deleted-lifetime)（保守前の複製確認は[4.3.3節](#ch26-observe-replsummary-precheck)） |
| 主なイベント ID | `Directory Service` / `System` / `DFS Replication` | `2168`・`2170`・`1109`・`2179`・`2208` / `16654` / `4614`・`4604` / `2160`・`2162`・`2175` / `29218`・`29219`・`29249`〜`29255`・`29265` / `2095`・`2103` | `2168`〜`2173` は VM-Generation ID 関連、`16654` は RID プール無効化、`2160`・`2162`・`2175`（および `System` の `DSROLE-Server` `29218`・`29219`・`29249`〜`29255`）はクローン処理、`2095`・`2103` は USN ロールバック検疫[[1]](#ch26-ref-1)[[9]](#ch26-ref-9)[[14]](#ch26-ref-14)[[19]](#ch26-ref-19) | [4.5節](#ch26-observe-safe-restore)、[4.8節](#ch26-observe-usn-rollback-quarantine-flag)、[4.4.1節](#ch26-observe-bcdedit-and-clone-events) |
| Azure VM 上の DC データディスク条件 | 永続マネージドディスク（`NTDS.dit`・ログ・SYSVOL） | ホストキャッシュ `None`、保守停止はゲスト OS 内からシャットダウン | 割り当て解除（`Stopped (Deallocated)`）からの再起動は VM-Generation ID 変化と安全復元を引き起こす[[11]](#ch26-ref-11)[[13]](#ch26-ref-13) | —（配置設計は[2.9.1節](#ch26-azure-dc)） |

<a id="ch26-hands-on" name="ch26-hands-on"></a>

## 4. 実機で確かめる：安全復元とクローン作成の前後の変化

<a id="ch26-ho-tools" name="ch26-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章の仮想 DC の復元・クローン作成・USN ロールバック検疫の比較で使う隔離フォレストと DC の役割は次のとおりです。

| 表記 | 役割 |
| --- | --- |
| `contoso.net` | スナップショット復元とクローン作成を検証する隔離フォレスト |
| `fdc01` | `contoso.net` のドメインコントローラー（PDC エミュレーター） |
| `fdc02`・`fdc03` | `contoso.net` の追加ドメインコントローラー（`fdc03` をスナップショット復元・クローン元に使用） |
| `fdc04` | `fdc03` からクローン作成で生成される新しいドメインコントローラー |
| `bench.example.test` | USN ロールバック検疫と VM-Generation ID 安全復元を比較する隔離フォレスト（[4.8節](#ch26-observe-usn-rollback-quarantine-flag)） |
| `BENCHDC01`・`BENCHDC02` | `bench.example.test` のパートナー DC（`BENCHDC01`）と復元対象 DC（`BENCHDC02`） |

本章の確認で扱う状態変更操作と試験用オブジェクトは次のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 仮想 DC の復元 | 復元時点より新しい変更が失われることがあり、VM-Generation ID を使う安全策には対応環境が必要です。 | 本番 DC は、スナップショットを任意に戻して復旧しないでください。障害時は対応するバックアップ・復元手順を使い、受信複製とデータの新しさを確認してください。 |
| 送信複製の一時停止（`+DISABLE_OUTBOUND_REPL`） | 対象 DC からの送信複製が止まり、以降のローカル変更がほかの DC へ送られなくなります。 | 必ず事前スナップショットを取得した隔離フォレストの DC（`fdc03`）でのみ実行してください。スナップショットへ戻さずに解除する場合は `repadmin /options fdc03.contoso.net -DISABLE_OUTBOUND_REPL` を実行してください。 |
| DC のクローニングと許可グループ | 許可グループへの追加で元の DC のクローニングが可能になり、成功すると新しい DC が登録されます。 | 検証で加えた許可グループのメンバーと設定ファイルを片付けてください。作成した DC を不要と判断した場合は、正常な降格を優先し、DNS とサイトの登録を確認してください。 |
| USN ロールバック検疫の再現（`ntds.dit` とログの上書き復元） | 復元対象 DC に `Dsa Not Writable = 4`（`0x4`）が設定され、送受信複製が拒否（`8456`・`8457`）となり、`Netlogon` サービスが `Paused` になります。 | 破棄可能な隔離フォレストでのみ実行してください。検証後は事前スナップショットへ戻すか、復元対象 DC を強制降格・メタデータ清掃して再構築してください。 |

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `vmgid-keep` | 復元前に複製済みとする試験用ユーザー | [4.4.2節](#ch26-screen-verify-21-02-a-section)・[4.4.3節](#ch26-screen-verify-21-02-b-section)・[4.5.5節](#ch26-post-restore-checks) | [4.5.5節](#ch26-post-restore-checks)（確認後に削除） |
| `vmgid-lost` | 送信複製停止中に作成する未複製試験用ユーザー | [4.4.2節](#ch26-screen-verify-21-02-a-section)・[4.4.3節](#ch26-screen-verify-21-02-b-section)・[4.5.5節](#ch26-post-restore-checks) | [4.5.5節](#ch26-post-restore-checks)（スナップショット適用で自然消失。念のため削除を実行） |
| `C:\Windows\NTDS\CustomDCCloneAllowList.xml`・`DCCloneConfig.xml` | クローン元 DC の許可リストと設定ファイル | [4.6.7節](#ch26-screen-verify-21-05-e-section)・[4.6.8節](#ch26-screen-verify-21-05-f-section) | [4.6.9節](#ch26-screen-verify-21-05-g-section)（自動改名分も含め削除） |
| `fdc04` | クローン作成で登録される検証用 DC | [4.7節](#ch26-observe-clone-identity) | 不要時は `Uninstall-ADDSDomainController` で通常降格 |
| 試験用ユーザー 10件（ロールバック再現用） | バックアップ取得後に作成しパートナー DC へ複製する試験用ユーザー | [4.8.2節](#ch26-observe-usn-rollback-comparison) | 検証後に隔離フォレストごとスナップショット復元または破棄 |

<a id="ch26-observe-vm-generation-id" name="ch26-observe-vm-generation-id"></a>

### 4.2 管理ツールと PowerShell で仮想 DC の世代デバイス・複製状態・クローン設定箇所を確認する

ゲストが認識するデバイスと、ディレクトリに保存した世代の値を分けて確認します（[2.3節](#ch26-vm-generation-id)）。

<a id="ch26-ho-entry-gui" name="ch26-ho-entry-gui"></a>

#### 4.2.1 デバイスマネージャーと Active Directory 管理センターで仮想 DC のデバイスと Cloneable Domain Controllers グループを確認する

仮想 DC が VM-Generation ID を受け取るためのデバイスと、クローン作成の許可対象を管理する `Cloneable Domain Controllers` グループは、Windows の標準管理ツールから読み取りだけで確認できます（[2.3.1節](#ch26-vm-generation-id-e538bea)、[2.7.1節](#ch26-clone-prerequisites-4bfe5a4)）。Active Directory 管理センター（`dsac.exe`）では、画面操作に対応する PowerShell コマンドレットが下部の `WINDOWS POWERSHELL HISTORY` に記録されます。

1. 仮想 DC（例では `dc01`）でデバイスマネージャー（`devmgmt.msc`）を開き、`System devices`（システムデバイス）を展開して `Microsoft Hyper-V Generation Counter`（ハイパーバイザーにより名称が異なる場合があります）が表示され、正常に動作していることを確かめます。
2. 同じ DC で Active Directory 管理センター（`dsac.exe`）または Active Directory ユーザーとコンピューター（`dsa.msc`）を開き、`ad.example.com`→`Users` コンテナーから `Cloneable Domain Controllers` グループのプロパティを開きます。
3. `Members`（メンバー）一覧を開き、平時はメンバーが空であることを確かめます。`dsac.exe` では画面下部の `WINDOWS POWERSHELL HISTORY` を展開し、履歴ペイン右上の `Show All`（すべて表示）をオンにします。既定では書き込み系のコマンドレットだけが記録されるため、読み取り専用の `Get-ADGroup` と `Get-ADGroupMember` は、この操作で表示されます。

同じ状態は、管理者 PowerShell で `Get-CimInstance` と `Get-ADGroupMember` を実行しても確認できます。

```powershell
Get-CimInstance Win32_PnPEntity | Where-Object { $_.Name -like '*Generation Counter*' -or $_.PNPDeviceID -like '*VMBUS*' } |
    Select-Object Name, Status, PNPDeviceID | Format-Table -AutoSize
Get-ADGroup -Identity 'Cloneable Domain Controllers' -Server dc01 | Select-Object Name, DistinguishedName
Get-ADGroupMember -Identity 'Cloneable Domain Controllers' -Server dc01 | Select-Object Name, ObjectClass
```

<a id="ch26-screen-verify-26-20" name="ch26-screen-verify-26-20"></a>

![画面26-1 デバイスマネージャーの Microsoft Hyper-V Generation Counter と Active Directory 管理センターの Cloneable Domain Controllers](../images/captures/VERIFY-26-20.png)

**画面26-1**　デバイスマネージャーの Microsoft Hyper-V Generation Counter と Active Directory 管理センターの Cloneable Domain Controllers

[画面26-1](#ch26-screen-verify-26-20)は、仮想 DC（`DC01`）でデバイスマネージャー（`devmgmt.msc`）の `System devices` 配下と、Active Directory 管理センター（`dsac.exe`）の `Cloneable Domain Controllers` グループおよび PowerShell 履歴を並べた状態です。

| 項目 | 画面の表示 | 読み方 |
|---|---|---|
| `devmgmt.msc` の `System devices`（左側） | `Microsoft Hyper-V Generation Counter`（赤枠） | 仮想 DC ゲスト側に VM-Generation ID を受け取るデバイスが認識されており、ハイパーバイザーからの世代変化通知を検知できる状態であることを示します。 |
| `dsac.exe` の `Cloneable Domain Controllers`（右上） | `Members` セクションの一覧が空（赤枠） | 複製元 DC のクローンを許可する `Cloneable Domain Controllers` グループに平時はメンバーが入っておらず、意図しないクローン作成を防いでいます。 |
| `dsac.exe` の `WINDOWS POWERSHELL HISTORY`（右下） | 右上の `Show All` をオンにした履歴に `Get-ADGroup` と `Get-ADGroupMember`（赤枠） | `Show All` を有効にすると参照操作のコマンドレットも記録され、GUI で確認した `Cloneable Domain Controllers` の内容が `Get-ADGroup`・`Get-ADGroupMember` に対応することが分かります。 |

<a id="ch26-observe-vm-genid-pnp-device" name="ch26-observe-vm-genid-pnp-device"></a>

#### 4.2.2 仮想マシンゲスト内の ACPI／仮想化デバイス一覧（Win32_PnPEntity）を確認する

仮想マシンゲスト上で `Win32_PnPEntity` を照会し、VM-Generation ID を提供する ACPI デバイスのハードウェア ID（`DeviceID`）と稼働状態を確かめます（[2.3.1節](#ch26-vm-generation-id-e538bea)・[2.3.2節](#ch26-vm-generation-id-5465914)）。

```powershell
Get-CimInstance Win32_PnPEntity |
    Where-Object { $_.Name -match 'Generation|Hyper-V|ACPI' } |
    Select-Object -First 10 Name, Status, DeviceID |
    Format-Table -AutoSize
```

<a id="ch26-screen-verify-21-14" name="ch26-screen-verify-21-14"></a>

![画面26-2 Win32_PnPEntity によるゲスト内仮想化・ACPI デバイス一覧](../images/captures/VERIFY-26-14.png)

**画面26-2**　Win32_PnPEntity によるゲスト内仮想化・ACPI デバイス一覧

[画面26-2](#ch26-screen-verify-21-14)の最下行には、`Name : Microsoft Hyper-V Generation Counter`、`Status : OK`、`DeviceID : ACPI\QEMUVGID\...` が表示されています。ハイパーバイザーが QEMU/KVM 系（`QEMUVGID`）であっても、ACPI の VM-Generation ID 仕様を公開していれば Windows 標準の Generation Counter ドライバーがアタッチされて `OK` 状態になることが分かります。

<a id="ch26-screen-verify-21-01-a-section" name="ch26-screen-verify-21-01-a-section"></a>

#### 4.2.3 仮想 DC の世代通知デバイスと保存値

[2.3.2節](#ch26-vm-generation-id-5465914)のとおり、仮想 DC 上でシステム情報、世代通知デバイス、および各 DC のコンピューターオブジェクトに保存された `msDS-GenerationId` を表示します。デバイスが見つかることだけでは、すべての復元操作で世代が切り替わるとは判断できません。

```powershell
Get-CimInstance -ClassName Win32_ComputerSystem | Format-List Manufacturer, Model, HypervisorPresent
Get-PnpDevice -FriendlyName '*Generation*' | Format-List FriendlyName, Class, Status
[BitConverter]::ToString((Get-ADComputer -Identity FDC02 -Server 'fdc02.contoso.net' -Properties msDS-GenerationId).'msDS-GenerationId')
[BitConverter]::ToString((Get-ADComputer -Identity FDC01 -Server 'fdc01.contoso.net' -Properties msDS-GenerationId).'msDS-GenerationId')
```

<a id="ch26-screen-verify-21-01-a" name="ch26-screen-verify-21-01-a"></a>

![画面26-3 仮想 DC で VM-Generation ID の手掛かりを読む](../images/captures/VERIFY-26-01-a.png)

**画面26-3**　仮想 DC で VM-Generation ID の手掛かりを読む

[画面26-3](#ch26-screen-verify-21-01-a)は、フォレストの2台目のドメインコントローラーで、仮想ハードウェアの情報、Generation Counter のデバイス、各 DC の `msDS-GenerationId` を順に読んだところです。`Get-CimInstance -ClassName Win32_ComputerSystem` では、`HypervisorPresent` が `True` であり、この DC がハイパーバイザー上で動いていることが分かります。`Manufacturer` と `Model` には、Hyper-V ではない仮想化基盤が提供する仮想ハードウェアの名前が表示されています。それでも `Get-PnpDevice -FriendlyName '*Generation*'` は、`Microsoft Hyper-V Generation Counter`（`Class` は `System`、`Status` は `OK`）を返します。これは前述の `vmgencounter.sys` のデバイスであり[[2]](#ch26-ref-2)、Hyper-V 以外の基盤でも同じ名前で表示されるため、名前に Hyper-V が含まれていても基盤が Hyper-V であるとは限りません。また、どの操作で値が変わるかは、このデバイスからは分かりません。

画面の下の2つのコマンドは、各 DC のコンピューターオブジェクトの `msDS-GenerationId` を8バイトの値として表示したものです。画面では `FDC02` は `AB-B0-88-4F-09-E4-3A-41`、`FDC01` は `81-DB-06-A3-22-F0-23-4D` と、DC ごとに違います。この属性は複製されないため、それぞれの DC 自身を `-Server` に指定して読み取ります[[1]](#ch26-ref-1)[[8]](#ch26-ref-8)。

`msDS-GenerationId` の公式スキーマ定義（`Range-Lower` と `Range-Upper`）は 16バイト（128ビット）ですが[[8]](#ch26-ref-8)、[画面26-3](#ch26-screen-verify-21-01-a)と[画面26-10a](#ch26-screen-verify-21-02-a)には 8バイト（64ビット）のオクテット列が表示されています。[4.5.2節](#ch26-screen-verify-21-03-c-section)のイベント `2170`（[画面26-11c](#ch26-screen-verify-21-03-c-2170)）には、旧世代の値 `4702689143081478174` と新世代の値 `5022562764873161382` が 10進数で出力されます。

ハイパーバイザー側で VM-Generation ID の提供が有効か無効かで、ゲスト側の表示と復元時の動きは次のように分かれます。

| ハイパーバイザーの対応状態 | ゲスト側のデバイスと保存値 | スナップショット復元時の動作 |
| --- | --- | --- |
| 対応あり（有効） | `Microsoft Hyper-V Generation Counter` が `OK`、`msDS-GenerationId` に基準値が記録される | 値の変化を検出し、安全復元（`invocationId` 変更・RID プール破棄・SYSVOL の権限のない同期）が自動実行される |
| 非対応または値が変わらない操作（無効） | デバイスが見えない、または `msDS-GenerationId` とホスト値が変化しない | 保護が働かず、過去世代のまま起動して USN ロールバック検疫（イベント `2095`・`2103`）や不整合の原因になる |

<a id="ch26-observe-sysvol-netlogon-ad-advertise" name="ch26-observe-sysvol-netlogon-ad-advertise"></a>

#### 4.2.4 DC の SYSVOL・NETLOGON 共有と nltest /dsgetdc による DC 広告状態を確認する

ドメインコントローラー上で、安全復元やクローン完了後の点検項目（[2.4.3節](#ch26-post-restore-checks-5924c7f)・[2.5節](#ch26-sysvol-resync)）として、`SYSVOL`・`NETLOGON` の両共有がオンラインであることと、`nltest /dsgetdc` で必要なフラグを伴って広告されているかを確かめます。

```powershell
Get-SmbShare -Name SYSVOL, NETLOGON | Format-Table Name, Path, ShareState -AutoSize
nltest /dsgetdc:contoso.net | Select-Object -First 10
```

<a id="ch26-screen-verify-21-11" name="ch26-screen-verify-21-11"></a>

![画面26-4 ドメインコントローラーの Get-SmbShare（SYSVOL・NETLOGON）と nltest /dsgetdc 応答](../images/captures/VERIFY-26-11.png)

**画面26-4**　ドメインコントローラーの Get-SmbShare（SYSVOL・NETLOGON）と nltest /dsgetdc 応答

[画面26-4](#ch26-screen-verify-21-11)では、`NETLOGON` と `SYSVOL` の両方が `ShareState : Online` で公開され、`nltest /dsgetdc` の `Flags` 行にも `LDAP KDC TIMESERV WRITABLE ... DS_13` がそろっています。SYSVOL の権限のない同期が完了しない間や USN ロールバック検疫中はこれらの共有・広告が止まるため、復元後の必須確認点となります。

<a id="ch26-observe-baseline-replication" name="ch26-observe-baseline-replication"></a>

### 4.3 DSA GUID・Invocation ID・RID プールと保守前の複製状態を確認する

<a id="ch26-observe-ntdsdsa-guid-vs-invocationid" name="ch26-observe-ntdsdsa-guid-vs-invocationid"></a>

#### 4.3.1 nTDSDSA から DSA GUID（objectGUID）と Invocation ID を並べて確認する

ドメインコントローラー上で、構成 NC の `nTDSDSA` オブジェクトから `objectGUID`（DC の DSA そのものを指す識別子）と `invocationId`（データベース世代の識別子）を並べて取得し、両者が別個の GUID であることを確かめます（[2.2節](#ch26-replication-identities)）。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
Get-ADObject -SearchBase "CN=Sites,$cfg" -LDAPFilter '(objectClass=nTDSDSA)' -Properties objectGUID, invocationId |
    ForEach-Object {
        [pscustomobject]@{
            DC           = ($_.DistinguishedName -split ',')[1]
            DsaGUID      = $_.objectGUID
            InvocationID = [guid]$_.invocationId
        }
    } | Format-Table -AutoSize
```

<a id="ch26-screen-verify-21-09" name="ch26-screen-verify-21-09"></a>

![画面26-5 複数 DC の nTDSDSA における DsaGUID（objectGUID）と InvocationID 比較](../images/captures/VERIFY-26-09.png)

**画面26-5**　複数 DC の nTDSDSA における DsaGUID（objectGUID）と InvocationID 比較

[画面26-5](#ch26-screen-verify-21-09)では、2台の DC（画面では `FDC01` と `FDC02`）のそれぞれで `DsaGUID` と `InvocationID` が異なる GUID を持っています。安全復元では `DsaGUID` は変わらず `InvocationID` だけが新しい値に変わり、クローン作成では新しい `nTDSDSA` オブジェクトが作られるため `DsaGUID` と `InvocationID` の両方がクローン元とは別の値になります。

<a id="ch26-observe-utdvec-invocation-usn" name="ch26-observe-utdvec-invocation-usn"></a>

#### 4.3.2 repadmin /showutdvec と/showrepl で Invocation ID・USN を確認する

[2.2節](#ch26-replication-identities)と[3.1.1節](#ch26-usn-rollback-example-83d6604)で見た複製の世代を確かめるため、別フォレスト `contoso.net` のドメインコントローラー上の管理者 PowerShell で `repadmin /showutdvec` と `/showrepl` を並べて実行し、パーティションごとの UTD ベクトル（現役および `(retired)` の `Invocation ID` と最高 USN）とパートナー別の複製状態を比較します。

```powershell
repadmin /showutdvec fdc01 'DC=contoso,DC=net' | Select-Object -First 12
repadmin /showrepl fdc01 /csv | ConvertFrom-Csv |
    Select-Object -First 6 'Source DSA', 'Naming Context', 'Number of Failures' |
    Format-Table -AutoSize
```

<a id="ch26-screen-verify-21-08" name="ch26-screen-verify-21-08"></a>

![画面26-6 ドメインコントローラーのドメイン NC に対する repadmin /showutdvec および/showrepl 出力](../images/captures/VERIFY-26-08.png)

**画面26-6**　ドメインコントローラーのドメイン NC に対する repadmin /showutdvec および/showrepl 出力

[画面26-6](#ch26-screen-verify-21-08)の `/showutdvec` の出力では、現役の DC の行と並んで、過去の安全復元や降格で引退した DC の行（画面では `FDC01 (retired)`）および GUID のみの行が、当時の最終 USN と時刻付きで UTD ベクトルに残っていることが確認できます。続く `/showrepl` ではドメイン NC（`DC=contoso,DC=net`）の失敗数が `0` である一方、`Configuration` と `Schema` パーティションに `Number of Failures : 1` が記録されており、ドメイン NC だけでなく全パーティションの複製結果を個別に点検する重要性が読み取れます。

<a id="ch26-observe-replsummary-precheck" name="ch26-observe-replsummary-precheck"></a>

#### 4.3.3 repadmin /replsummary で保守前の複製遅延と失敗件数を確認する

ドメインコントローラー上で、保守やクローン作成の前に `repadmin /replsummary` を実行し、フォレスト内の各 DC で複製の失敗や大きな遅延が起きていないかを確かめます（[2.7.1節](#ch26-clone-prerequisites-4bfe5a4)・[3.1.2節](#ch26-usn-rollback-example-f07f188)）。

```powershell
repadmin /replsummary | Select-Object -First 18
```

<a id="ch26-screen-verify-21-12" name="ch26-screen-verify-21-12"></a>

![画面26-7 repadmin /replsummary による全 DC の複製遅延・失敗件数一覧](../images/captures/VERIFY-26-12.png)

**画面26-7**　repadmin /replsummary による全 DC の複製遅延・失敗件数一覧

[画面26-7](#ch26-screen-verify-21-12)では、`DC01`（`0 / 12`）と `DC02`（`0 / 18`）のいずれでも `fails/total` の失敗数が `0`、`largest delta` も 53分台に収まっています。ただし、`repadmin /replsummary` から分かるのは、複製トポロジ全体のエラー有無と最大経過時間です。これからスナップショットへ戻す DC の発生元更新が、すべてパートナーへ送出済みかどうかは分かりません。送出済みかどうかは、3.1.2節の `repadmin /showrepl <DC> /repsto` と `repadmin /showchanges <パートナー> <DSA GUID> <NC> /statistics` で確かめます。

<a id="ch26-observe-all-dcs-ridset-pools" name="ch26-observe-all-dcs-ridset-pools"></a>

#### 4.3.4 全 DC の rIDSet オブジェクトから rIDAllocationPool と rIDNextRID を確認する

ドメインコントローラー上で、ドメインコントローラーが置かれる[組織単位](../GLOSSARY.md#term-ou)（OU）である `OU=Domain Controllers` 配下の各書き込み可能 DC の `rIDSet` オブジェクトから、64ビット整数で格納された `rIDAllocationPool` と現在の `rIDNextRID` を確かめます（[2.2節](#ch26-replication-identities)、[図26-2](#figure-26-virtualized-domain-controllers-14)）。

```powershell
Get-ADObject -SearchBase 'OU=Domain Controllers,DC=ad,DC=example,DC=com' -LDAPFilter '(objectClass=rIDSet)' `
    -Properties rIDAllocationPool, rIDNextRID |
    Select-Object -First 6 DistinguishedName, rIDAllocationPool, rIDNextRID |
    Format-Table -AutoSize
```

<a id="ch26-screen-verify-21-17" name="ch26-screen-verify-21-17"></a>

![画面26-8 OU=Domain Controllers 配下の全 rIDSet（rIDAllocationPool・rIDNextRID）](../images/captures/VERIFY-26-17.png)

**画面26-8**　OU=Domain Controllers 配下の全 rIDSet（rIDAllocationPool・rIDNextRID）

[画面26-8](#ch26-screen-verify-21-17)では、書き込み可能な各 DC が互いに重ならない `rIDAllocationPool`（下位 32ビットが開始 RID、上位 32ビットが終了 RID を表す 64ビット整数）を持っています。安全復元で RID プールが破棄（イベント `16654`）された後は、RID マスターと通信して新しいプールが割り当てられることで SID の重複が防がれます（なお、まだオブジェクトを作成していない追加 DC では `rIDNextRID` が `0` と表示されます）。

<a id="ch26-observe-usn-rollback-example" name="ch26-observe-usn-rollback-example"></a>

### 4.4 スナップショット復元前後の世代切り替えと複製状態を確認する

復元の前後でデータベースの世代と複製の記録を比較します。[3.1節](#ch26-usn-rollback-example)で説明したように、復元後に戻るユーザーと戻らないユーザーの違いは、復元前にほかの DC へ複製されたかどうかです。

<a id="ch26-observe-bcdedit-and-clone-events" name="ch26-observe-bcdedit-and-clone-events"></a>

#### 4.4.1 DC の bcdedit 起動構成と VM-Generation ID 関連イベント（2168〜2173）を確認する

DC の現在のブート構成（`bcdedit /enum {current}` の `safeboot` 有無）と、イベントビューアーの `Directory Service` ログに記録される VM-Generation ID 関連イベント（`2168`〜`2173`）やクローン処理イベント（開始 `2160`・失敗 `2162`・非対応基盤検出 `2175`、および `System` ログの `29218`）を確認します（[2.4.2節](#ch26-safe-restore-787c11f)・[3.2節](#ch26-clone-failure)）。

イベントビューアー（`eventvwr.msc`）では `Applications and Services Logs`→`Directory Service`（アプリケーションとサービスログ→Directory Service）を開き、`Filter Current Log...`（現在のログをフィルター）でイベント ID `2168`（または `2168, 2170, 2160, 2162, 2175`）を指定します。ブート構成の `safeboot` 指定は管理者コマンドプロンプトや PowerShell で `bcdedit /enum '{current}'` を実行して確かめます。

```powershell
bcdedit /enum '{current}' | Select-String -Pattern 'identifier|description|safeboot|osdevice' | Select-Object -First 8
```

<a id="ch26-screen-verify-21-19" name="ch26-screen-verify-21-19"></a>

![画面26-9 イベントビューアーで見た Directory Service ログ（イベント 2168）](../images/captures/VERIFY-26-19.png)

**画面26-9**　イベントビューアーで見た Directory Service ログ（イベント 2168）

[画面26-9](#ch26-screen-verify-21-19)は、イベントビューアーで `Directory Service` ログをイベント ID `2168` に絞り込んだ画面です。記録内容と関連イベントの読み方は次のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Directory Service` | Active Directory データベースとサービスの運用ログ |
| ソース | `ActiveDirectory_DomainService` | AD DS コアサービスからの記録 |
| イベント ID | `2168` | 対応ハイパーバイザー上で動作し、VM-Generation ID を検出したことを示す |
| レベル / タスク | `Information` / `Internal Configuration` | DC 起動時の正常な初期化記録 |
| 主な内容 | `The DC is running on a supported hypervisor. VM Generation ID is detected.` と現在の VM-Generation ID 値（例：`5495808037979827871`） | 起動ごとに同じ値が記録されていれば通常起動。変化があった場合は警告イベント `2170` が出る |

`bcdedit /enum {current}` の `safeboot` 設定の有無によって、再起動時の起動モードは次のように変わります。

| `safeboot` 設定 | 起動モードと動作 | 発生する場面 |
| --- | --- | --- |
| 未設定（OFF・通常） | 通常モードで AD DS を起動し、認証・複製を処理する | 正常稼働時、またはクローン成功後の自動解除後 |
| `dsrepair`（ON） | DSRM で起動し、AD DS を動かさない | クローン実行中の一時保護、またはクローン前提不足・非対応基盤で失敗したときの安全停止時（`Directory Service` の `2160`・`2162`・`2175`、`System` の `29218`） |

<a id="ch26-screen-verify-21-02-a-section" name="ch26-screen-verify-21-02-a-section"></a>

#### 4.4.2 復元前のユーザーと複製の記録

> [!WARNING]
> スナップショットの適用と `+DISABLE_OUTBOUND_REPL` は複製の世代切り替えと未複製データの消失を再現する破壊的検証であるため、隔離フォレストでのみ実施してください。

実行前に、ハイパーバイザー上で復元対象の DC の仮想マシンスナップショットを 1つ取得してください。[3.1.3節](#ch26-usn-rollback-example-2e7efcd)の比較に向けて、複製済みユーザーと未複製ユーザーを用意し、復元前の世代値と USN を記録します。

```powershell
# スナップショット取得後：vmgid-keep を作成して他 DC へ複製
New-ADUser -Name 'vmgid-keep' -SamAccountName 'vmgid-keep' -Server 'fdc03.contoso.net'
repadmin /syncall fdc03.contoso.net /AdeP | Select-Object -Last 3
Get-ADUser -Identity 'vmgid-keep' -Server 'fdc01.contoso.net' | Select-Object Name, SamAccountName

# 送信複製を止めて未複製ユーザー vmgid-lost を作成し、世代と USN を記録
repadmin /options fdc03.contoso.net +DISABLE_OUTBOUND_REPL
New-ADUser -Name 'vmgid-lost' -SamAccountName 'vmgid-lost' -Server 'fdc03.contoso.net'
Get-ADComputer FDC03 -Server 'fdc03.contoso.net' -Properties msDS-GenerationId |
    Select-Object Name, @{ n = 'GenId'; e = { [BitConverter]::ToString($_.'msDS-GenerationId') } }
Get-ADDomainController -Identity FDC03 -Server 'fdc03.contoso.net' | Select-Object Name, InvocationId
(Get-ADRootDSE -Server 'fdc03.contoso.net').highestCommittedUSN
repadmin /showutdvec fdc03.contoso.net 'DC=contoso,DC=net'
```

<a id="ch26-screen-verify-21-02-a" name="ch26-screen-verify-21-02-a"></a>

![画面26-10a スナップショットの後に作ったユーザーを複製し、復元前の invocation ID、USN、UTD ベクトルを読む](../images/captures/VERIFY-26-02-a.png)

**画面26-10a**　スナップショットの後に作ったユーザーを複製し、復元前の invocation ID、USN、UTD ベクトルを読む

[画面26-10a](#ch26-screen-verify-21-02-a)は、3台構成のフォレストで、復元対象の DC のスナップショットを取得した後に、パートナー DC へ複製済みのユーザー `vmgid-keep` と、送信複製を止めて復元対象の DC にだけ存在する未複製ユーザー `vmgid-lost` を用意したところです。画面では、復元前の復元対象の DC（`FDC03`）の `msDS-GenerationId` は `D9-BB-75-A3-FC-01-92-42`、`InvocationId` は `b6c6a322-59b8-4918-a8ec-7c652e645cda`、`highestCommittedUSN` と UTD ベクトルの `FDC03` 行はともに `20599` です。

<a id="ch26-screen-verify-21-02-b-section" name="ch26-screen-verify-21-02-b-section"></a>

#### 4.4.3 復元後の invocation ID、USN、ユーザーの有無、UTD ベクトル

スナップショットへ戻して起動した後に、`InvocationId`、`highestCommittedUSN`、両ユーザーの残存有無、UTD ベクトルを確かめます（[3.1.3節](#ch26-usn-rollback-example-2e7efcd)）。

```powershell
Get-ADDomainController -Identity FDC03 -Server 'fdc03.contoso.net' | Select-Object Name, InvocationId
(Get-ADRootDSE -Server 'fdc03.contoso.net').highestCommittedUSN
repadmin /options fdc03.contoso.net
Get-ADUser -Filter { Name -like 'vmgid-*' } -Server 'fdc03.contoso.net' | Select-Object Name
Get-ADUser -Filter { Name -like 'vmgid-*' } -Server 'fdc01.contoso.net' | Select-Object Name
repadmin /showutdvec fdc03.contoso.net 'DC=contoso,DC=net'
```

試験用ユーザー `vmgid-keep` は[4.5.5節](#ch26-post-restore-checks)の確認でも使うため、4.5.5節の末尾で削除します（4.4節だけを実行した場合はここで `Remove-ADUser` を実行して削除してください）。

<a id="ch26-screen-verify-21-02-b" name="ch26-screen-verify-21-02-b"></a>

![画面26-10b 復元後の invocation ID、USN、ユーザーの有無、UTD ベクトル](../images/captures/VERIFY-26-02-b.png)

**画面26-10b**　復元後の invocation ID、USN、ユーザーの有無、UTD ベクトル

復元対象の DC をスナップショットへ戻して起動した[画面26-10b](#ch26-screen-verify-21-02-b)では、`InvocationId` が新しい `db131f89-6164-45cc-aa2e-c531e653373a` に切り替わり、送信複製停止フラグもスナップショット時点の `IS_GC` のみに戻っています（`highestCommittedUSN` は起動後の更新で `20602` となっており、USN の数値だけではロールバックの有無を判定できません）。`Get-ADUser` では、パートナー DC へ複製されていなかった `vmgid-lost` は復元対象の DC にもパートナー DC にもありません。一方、パートナー DC へ複製済みだった `vmgid-keep` は復元対象の DC に戻っています。画面の UTD ベクトルには旧世代 `FDC03 (retired)`（差分取り込み後の USN `20585`）と新世代の `InvocationId`（USN `20606`）が並んで記録されています。

VM-Generation ID が変化する前（復元前）と変化した後（安全復元後）の違いをまとめると次のとおりです。

| 確認項目 | 変化前（スナップショット復元前） | 変化後（VM-Generation ID 変化による安全復元後） |
| --- | --- | --- |
| `msDS-GenerationId` | `D9-BB-75-A3-FC-01-92-42` | ホストの新しい世代値へ更新（イベント `2179`） |
| `InvocationId` | `b6c6a322-59b8-4918-a8ec-7c652e645cda` | 新しい GUID `db131f89-6164-45cc-aa2e-c531e653373a` へ切り替え（イベント `1109`） |
| UTD ベクトル上の旧世代 | 現役エントリとして記載 | `FDC03 (retired)` として退避時 USN 付きで残る |
| 複製済みユーザー（`vmgid-keep`） | `FDC03`・`FDC01` の両方に存在 | パートナー `FDC01` からの差分の取り込み（Non-Authoritative Restore と同じ扱い）で `FDC03` へ戻る |
| 未複製ユーザー（`vmgid-lost`） | 送信複製停止中の `FDC03` のみに存在 | どのパートナーにも戻す元がなく永久に失われる |
| RID プール | 復元前のプールを使用 | 旧プールを破棄（イベント `16654`）し、RID マスターから新規取得 |

<a id="ch26-observe-safe-restore" name="ch26-observe-safe-restore"></a>

### 4.5 安全復元のイベントと復元後の受信複製を確認する

[2.4節](#ch26-safe-restore)の安全復元では、復元の検出、複製世代の変更、RID プールの破棄、SYSVOL の初期同期が別々のログに分かれて記録されます。イベントビューアー（`eventvwr.msc`）で発生時刻をそろえながら 3つのログを突き合わせます。

<a id="ch26-screen-verify-21-03-a-section" name="ch26-screen-verify-21-03-a-section"></a>

#### 4.5.1 イベントビューアーで DFS Replication ログを確認する

イベントビューアー（`eventvwr.msc`）を起動し、左ペインで `Applications and Services Logs`→`DFS Replication`（アプリケーションとサービスログ→DFS Replication）を開くと、SYSVOL 複製サービスの初期化や初期同期に関するイベントを確認できます（[2.4.2節](#ch26-safe-restore-787c11f)）。安全復元直後は `Filter Current Log...`（現在のログをフィルター）でイベント ID `4614, 4604` に絞り込むと、SYSVOL の権限のない同期の開始と完了（[第24章 画面24-19](24-installation-promotion.md#ch24-screen-verify-20-19)と同形式）をすぐに見つけられます。

<a id="ch26-screen-verify-21-03-a" name="ch26-screen-verify-21-03-a"></a>

![画面26-11a イベントビューアーで見た DFS Replication ログ（イベント 6102）](../images/captures/VERIFY-26-03-a.png)

**画面26-11a**　イベントビューアーで見た DFS Replication ログ（イベント 6102）

[画面26-11a](#ch26-screen-verify-21-03-a)は、`DFS Replication` ログに記録されたサービス初期化時のイベント `6102` のプロパティ画面です。表示項目と、安全復元後に同じログで絞り込んで確認するイベントは次のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / ソース | `DFS Replication` / `DFSR` | SYSVOL 複製を行う DFSR サービスの専用ログ |
| イベント ID（画面） | `6102`（`Information`） | DFSR サービスの Windows Management Instrumentation（WMI）プロバイダー登録完了を示す初期化記録 |
| 安全復元時に確認する ID | `4614`（警告）→`4604`（情報） | 安全復元に伴う SYSVOL の権限のない同期の開始・初期同期待ち（`4614`）と完了（`4604`）を示す |

<a id="ch26-screen-verify-21-03-c-section" name="ch26-screen-verify-21-03-c-section"></a>

#### 4.5.2 復元後の主なイベントの本文（2170、1109、2208）

安全復元を検出した直後の処理（[2.4.2節](#ch26-safe-restore-787c11f)）を確認するときは、イベントビューアーで `Applications and Services Logs`→`Directory Service`（アプリケーションとサービスログ→Directory Service）を開き、**［現在のログをフィルター］**（`Filter Current Log...`）→**［XML］** タブ→**［手動でクエリを編集する］** に次の XPath 1.0 式を指定します。同じ式は PowerShell の `Get-WinEvent -LogName 'Directory Service' -FilterXPath` でもそのまま使えます。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[(EventID=2170 or EventID=1109 or EventID=2208)]]
```

```powershell
Get-WinEvent -LogName 'Directory Service' `
    -FilterXPath "*[System[(EventID=2170 or EventID=1109 or EventID=2208)]]" -MaxEvents 3 |
    Sort-Object TimeCreated | Format-List TimeCreated, Id, Message
```

<a id="ch26-screen-verify-21-03-c" name="ch26-screen-verify-21-03-c"></a>

![画面26-11b イベントビューアーの Directory Service ログで復元後のイベント（2170・1109・2208）を絞り込んだ一覧](../images/captures/VERIFY-26-03-c-list.png)

**画面26-11b**　イベントビューアーの Directory Service ログで復元後のイベント（2170・1109・2208）を絞り込んだ一覧

<a id="ch26-screen-verify-21-03-c-2170" name="ch26-screen-verify-21-03-c-2170"></a>

![画面26-11c イベントのプロパティ（全般タブ）で確認したイベント 2170（VM-Generation ID 変化検出）](../images/captures/VERIFY-26-03-c-2170.png)

**画面26-11c**　イベントのプロパティ（全般タブ）で確認したイベント 2170（VM-Generation ID 変化検出）

[画面26-11b](#ch26-screen-verify-21-03-c)の一覧と[画面26-11c](#ch26-screen-verify-21-03-c-2170)のイベント `2170` の **［イベントのプロパティ］**（**［全般］** タブ）に現れる 3件のイベント内容を整理すると次のとおりです。

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `2170` | `Directory Service` | `ActiveDirectory_DomainService` | 保存値（`4702689143081478174`）と現在の VM-Generation ID の値（`5022562764873161382`）の不一致を検出（警告） | ゲストが VM-Generation ID の変化を検知し、安全復元を開始した |
| `1109` | `Directory Service` | `ActiveDirectory_DomainService` | 旧 `invocationId` から新 `invocationId` へ切り替え | 過去世代の USN を再利用しないよう複製世代を分離した |
| `2208` | `Directory Service` | `ActiveDirectory_DomainService` | DFSR データベースを削除し、SYSVOL の権限のない同期を初期化 | ディレクトリとは別に SYSVOL の同期し直しが始まった |

<a id="ch26-screen-verify-21-03-d-section" name="ch26-screen-verify-21-03-d-section"></a>

#### 4.5.3 イベントビューアーで新しい世代値の保存イベント（2179）を確認する

イベントビューアーで `Applications and Services Logs`→`Directory Service`（アプリケーションとサービスログ→Directory Service）を開き、右ペインの `Filter Current Log...`（現在のログをフィルター）でイベント ID `2179` を指定すると、DC のコンピューターオブジェクトに新しい `msDS-GenerationId` が書き込まれた記録を確認できます（[2.4.2節](#ch26-safe-restore-787c11f)。SYSVOL の初期同期待ち・完了 `4614`・`4604` は[4.5.1節](#ch26-screen-verify-21-03-a-section)と同じく `DFS Replication` ログで絞り込みます）。

<a id="ch26-screen-verify-21-03-d" name="ch26-screen-verify-21-03-d"></a>

![画面26-11d イベントビューアーで見た Directory Service ログ（イベント 2179）](../images/captures/VERIFY-26-03-d.png)

**画面26-11d**　イベントビューアーで見た Directory Service ログ（イベント 2179）

[画面26-11d](#ch26-screen-verify-21-03-d)は、イベントビューアーの `Directory Service` ログに記録されたイベント `2179` のプロパティ画面で、イベント `2179` は DC の初回構成時と安全復元時のどちらでも同じ形式で記録されます。画面の `GenerationID attribute` の欄には `5416540034210017151` が入っています。この値は[画面26-11c](#ch26-screen-verify-21-03-c-2170)の 2170 の値とは別の記録のものです。記録内容と読み方は次のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Directory Service` | Active Directory データベースとサービスの運用ログ |
| ソース | `ActiveDirectory_DomainService` | AD DS コアサービスからの記録 |
| イベント ID | `2179` | DC コンピューターオブジェクトへの `msDS-GenerationId` 更新完了を示す |
| レベル / タスク | `Information` / `Internal Configuration` | 世代変更に伴う正常な内部設定の更新 |
| 主な内容 | `msDS-GenerationId` 属性に新しい世代値（画面26-11d の値：`5416540034210017151`）を設定 | この値が次回以降の起動・更新時に比較する新しい基準値になる |

<a id="ch26-screen-verify-21-03-e-section" name="ch26-screen-verify-21-03-e-section"></a>

#### 4.5.4 復元後の System ログの RID プールの無効化（16654）

セキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）による RID プール無効化（[2.4.2節](#ch26-safe-restore-787c11f)）は、イベントビューアーで `Windows Logs`→`System`（Windows ログ→システム）を開き、**［現在のログをフィルター］**→**［XML］** タブ→**［手動でクエリを編集する］** に次の XPath 1.0 式（`Get-WinEvent -LogName 'System' -FilterXPath` でも共用可能）を指定して確認します。

```xml
*[System[Provider[@Name='Microsoft-Windows-Directory-Services-SAM'] and (EventID=16654)]]
```

```powershell
Get-WinEvent -LogName 'System' `
    -FilterXPath "*[System[Provider[@Name='Microsoft-Windows-Directory-Services-SAM'] and (EventID=16654)]]" `
    -MaxEvents 1 | Format-List TimeCreated, Id, Message
```

<a id="ch26-screen-verify-21-03-e" name="ch26-screen-verify-21-03-e"></a>

![画面26-11e イベントビューアーのイベントのプロパティ（全般タブ）で確認した System ログの RID プール無効化（イベント 16654）](../images/captures/VERIFY-26-03-e.png)

**画面26-11e**　イベントビューアーのイベントのプロパティ（全般タブ）で確認した System ログの RID プール無効化（イベント 16654）

[画面26-11e](#ch26-screen-verify-21-03-e)の記録内容を整理すると次のとおりです[[9]](#ch26-ref-9)。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `System` | OS およびコアサブシステムのイベントログ |
| ソース | `Directory-Services-SAM`（プロバイダー名：`Microsoft-Windows-Directory-Services-SAM`） | セキュリティアカウントマネージャー（SAM）からの記録 |
| イベント ID | `16654` | 現在の RID プールを無効化した記録 |
| 発生時刻 | `2170`・`1109` と同時刻帯（例：`14:00:45`） | 安全復元の一連の処理として同時に実行されたことを示す |
| 主な内容 | スナップショット復元などに伴う RID 重複を防ぐため現在の RID プールを破棄 | 以後は RID マスターから新しいプールを取得するまで新規アカウントを作成しない |

<a id="ch26-post-restore-checks" name="ch26-post-restore-checks"></a>

#### 4.5.5 復元後の受信複製とデータの状態を確認する

安全復元やクローン作成の処理が終わっても、DC として正しく動いているかは別に確かめる必要があります。復元の後に最初に確かめたいのは、その DC がほかの DC から変更を受け取れているかです（[3.1.2節](#ch26-usn-rollback-example-f07f188)）。次の例は、対象の DC の受信側のパートナーごとに、最後に複製を試みた時刻、最後に成功した時刻、最後の結果を表示します。実行には、リモートサーバー管理ツール（RSAT）の Active Directory モジュール、複製のメタデータを読む権限、対象の DC に接続できることが必要です[[4]](#ch26-ref-4)。

```powershell
Get-ADReplicationPartnerMetadata -Target 'fdc03.contoso.net' -PartnerType Inbound |
    Select-Object Partner, Partition, LastReplicationAttempt,
                  LastReplicationSuccess, LastReplicationResult |
    Format-List
Get-ADUser -Filter { Name -like 'vmgid-*' } -Server 'fdc03.contoso.net' | Select-Object Name
Get-ADUser -Filter { Name -like 'vmgid-*' } -Server 'fdc01.contoso.net' | Select-Object Name

# 確認後の後片付け（復元で戻った試験用ユーザーを削除）
Remove-ADUser -Identity 'vmgid-keep' -Server 'fdc01.contoso.net' -Confirm:$false -ErrorAction SilentlyContinue
Remove-ADUser -Identity 'vmgid-lost' -Server 'fdc01.contoso.net' -Confirm:$false -ErrorAction SilentlyContinue
```

<a id="ch26-screen-verify-21-07-a" name="ch26-screen-verify-21-07-a"></a>

![画面26-12 復元後の DC の受信パートナーの状態](../images/captures/VERIFY-26-07-a.png)

**画面26-12**　復元後の DC の受信パートナーの状態

[画面26-10a](#ch26-screen-verify-21-02-a)でスナップショットへ戻した仮想 DC（画面内は `FDC03`）を対象に、上の例を `-Target 'fdc03.contoso.net' -PartnerType Inbound` で実行すると、[画面26-12](#ch26-screen-verify-21-07-a)のようになります。`Partner` は `CN=NTDS Settings,CN=FDC01,…` と `CN=NTDS Settings,CN=FDC02,…` の2行、`Partition` はどちらも `DC=contoso,DC=net` で、復元した DC が 2台のパートナー DC からドメイン NC を受け取る関係が表示されています。`-Partition` を指定しないと、既定の名前付けコンテキスト（ドメイン NC）について表示されるからです[[4]](#ch26-ref-4)。

`LastReplicationAttempt` と `LastReplicationSuccess` は、画面では `FDC01` が 2026/11/17 16:39:07、`FDC02` が 2026/11/17 16:33:10 でそれぞれ同じ値、`LastReplicationResult` はどちらも 0 で、復元した DC がパートナーから変更を受け取れていることが分かります。

同じ画面の下の `Get-ADUser` では、パートナー DC へ複製済みだった `vmgid-keep` は復元した DC にもパートナー DC にもありますが、複製されていなかった `vmgid-lost` は、複製の結果が0 でもどちらにもありません（[画面26-10b](#ch26-screen-verify-21-02-b)）。

このように、最後の複製が成功していることは、スナップショットの後に発生した更新が失われていないことの保証にはなりません。最後の成功が示すのは、復元した DC がいまパートナーから変更を受け取れることだけで、スナップショットの後の更新がどの DC に残っているかは別の問題だからです。スナップショットの後のどの更新がほかのパートナーへ届いていたかを、パーティションごと、パートナーごとに調べ、発生元の DC と invocation ID（`repadmin /showutdvec` で見える古い invocation ID を含む）と照らし合わせます。SYSVOL はディレクトリとは別に複製されるので、両方を確かめます。

画面の例はドメイン NC の確認です。復元後に DC 全体を点検する場合は、[第10章のコマンド例](10-replication-overview.md#ch10-screen-verify-09-03-section)のように `-Partition '*'` を指定し、DC が持つ構成・スキーマ・DNS などの NC も確認します。同じ成功コード `0` が示すのは、表示されているパーティションの状態だけです。

<a id="ch26-observe-clone-prerequisites" name="ch26-observe-clone-prerequisites"></a>

### 4.6 仮想 DC クローンの権限・許可リスト・DCCloneConfig.xml の作成を確認する

クローン元の許可、インストール済みアプリケーション、設定ファイルは別々に検査されます（[2.7節](#ch26-clone-prerequisites)）。

<a id="ch26-observe-cloneable-dc-group-right" name="ch26-observe-cloneable-dc-group-right"></a>

#### 4.6.1 Cloneable Domain Controllers グループと DS-Clone-Domain-Controller 拡張権利を確認する

ドメインコントローラー上で、通常運用時の `Cloneable Domain Controllers` グループのメンバー有無と、構成 NC の `CN=Extended-Rights` に定義された `DS-Clone-Domain-Controller` 拡張権利の `rightsGuid` を確認します（[2.7.2節](#ch26-clone-prerequisites-bce0b55)）。

```powershell
Get-ADGroup 'Cloneable Domain Controllers' -Properties Members |
    Format-List Name, DistinguishedName, GroupScope, Members
Get-ADObject -SearchBase "CN=Extended-Rights,$((Get-ADRootDSE).configurationNamingContext)" `
    -LDAPFilter '(name=DS-Clone-Domain-Controller)' -Properties displayName, rightsGuid |
    Format-List Name, displayName, rightsGuid
```

<a id="ch26-screen-verify-21-13" name="ch26-screen-verify-21-13"></a>

![画面26-13 Cloneable Domain Controllers グループ属性と DS-Clone-Domain-Controller rightsGuid](../images/captures/VERIFY-26-13.png)

**画面26-13**　Cloneable Domain Controllers グループ属性と DS-Clone-Domain-Controller rightsGuid

[画面26-13](#ch26-screen-verify-21-13)では、`Cloneable Domain Controllers` が `GroupScope : Global` かつ `Members : {}`（空）に保たれており、続く `DS-Clone-Domain-Controller`（表示名 `Allow a DC to create a clone of itself`）の `rightsGuid` が `3e0f7e18-2c7a-4c10-ba82-4d926db99a3e` であることが分かります。クローン作業をしていない通常時は、`Members` が空であることを定期的に点検してください。

<a id="ch26-observe-dccloneconfig-path-ntds" name="ch26-observe-dccloneconfig-path-ntds"></a>

#### 4.6.2 C:\Windows\NTDS\DCCloneConfig.xml の有無と NTDS データベース・ログパスを確認する

ドメインコントローラー上で、DSA 作業ディレクトリ（`NTDS\Parameters` の `DSA Database file` の親フォルダー）と `C:\Windows\NTDS\DCCloneConfig.xml` の有無を確かめます（[2.7.4節](#ch26-clone-prerequisites-2999ece)）。

```powershell
Test-Path 'C:\Windows\NTDS\DCCloneConfig.xml'
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' |
    Select-Object 'DSA Database file', 'Database log files path' |
    Format-List
```

<a id="ch26-screen-verify-21-15" name="ch26-screen-verify-21-15"></a>

![画面26-14 DCCloneConfig.xml の存在確認と NTDS\Parameters の DB/ログパス](../images/captures/VERIFY-26-15.png)

**画面26-14**　DCCloneConfig.xml の存在確認と NTDS\Parameters の DB/ログパス

[画面26-14](#ch26-screen-verify-21-15)では、`Test-Path 'C:\Windows\NTDS\DCCloneConfig.xml'` が `False` であり、不要なクローン設定ファイルが残っていないことが分かります。また、DIT を別ドライブへ移している DC では探索順 1番目の `DSA Database file` のフォルダーもあわせて確かめます（[3.4節](#ch26-reference-values)）。

`DCCloneConfig.xml` の有無と VM-Generation ID の変化を組み合わせると、起動時の動作は次のように切り替わります。

| `DCCloneConfig.xml` | VM-Generation ID の変化 | 起動時の動作 |
| --- | --- | --- |
| なし（OFF） | 変化なし | 通常起動 |
| なし（OFF） | 変化あり | 安全復元（同じ DC のまま `invocationId` 変更・RID プール破棄・権限のない同期） |
| あり（ON） | 変化なし | 通常起動し、設定ファイルは日時付きファイル名へ自動改名（クローンは始まらない） |
| あり（ON） | 変化あり | クローン作成を開始（前提不足時は DSRM で停止） |

<a id="ch26-screen-verify-21-05-a-section" name="ch26-screen-verify-21-05-a-section"></a>

#### 4.6.3 クローン元の DC で、既定の許可リストにないアプリの件数と先頭の数件を表示する

[2.7.5節](#ch26-clone-prerequisites-99b76a7)の棚卸しとして、既定の許可リストにないアプリケーションをクローン元の DC で確認するコマンドの例です。許可リストのファイルは作成しません。

```powershell
$excluded = @(Get-ADDCCloningExcludedApplicationList)
$excluded.Count
$excluded | Select-Object -First 8 | Format-Table -AutoSize
```

<a id="ch26-screen-verify-21-05-a" name="ch26-screen-verify-21-05-a"></a>

![画面26-15a クローン元の DC で、既定の許可リストにないアプリの件数と先頭の数件を表示する](../images/captures/VERIFY-26-05-a.png)

**画面26-15a**　クローン元の DC で、既定の許可リストにないアプリの件数と先頭の数件を表示する

クローン元の DC（画面内は `FDC03`）で `Get-ADDCCloningExcludedApplicationList` を実行すると、[画面26-15a](#ch26-screen-verify-21-05-a)のようになります。一覧の件数を数えるとこの DC では115件あり、続いて先頭の8件を表示すると、`Name` が `Microsoft Windows Application Compatibility Fix Database`（`Program`）、`Virtio-win-driver-installer`（`Program`）、`QEMU guest agent`（`Program`）、`Microsoft Edge`（`WoW64Program`）、`AppVClient`（`Service`）などで、プログラム、32ビットのプログラム、サービスが混ざっています。仮想マシンの管理用に入れたドライバーやエージェント、Microsoft Edge など、既定の許可リスト（DefaultDCCloneAllowList.xml）にないアプリは、Windows に含まれるものであっても、このように除外の一覧に出ます。一覧に出たものは、クローンを作る前に、クローンに耐えるかを1つずつ確かめる対象になります。

<a id="ch26-screen-verify-21-05-b-section" name="ch26-screen-verify-21-05-b-section"></a>

#### 4.6.4 グループに加える前の New-ADDCCloneConfigFile（グループと許可リストの検査が失敗する）

クローン元 DC を `Cloneable Domain Controllers` に加える前に `New-ADDCCloneConfigFile` を実行し、[2.7.5節](#ch26-clone-prerequisites-99b76a7)の前提検査の動作を確認します（検査が失敗する間はファイルは作成されません）。

```powershell
New-ADDCCloneConfigFile -CloneComputerName fdc04 -SiteName 'Default-First-Site-Name' `
    -Static -IPv4Address 198.51.100.34 -IPv4SubnetMask 255.255.255.0 `
    -IPv4DefaultGateway 198.51.100.1 -IPv4DNSResolver 198.51.100.31, 198.51.100.32
```

<a id="ch26-screen-verify-21-05-b" name="ch26-screen-verify-21-05-b"></a>

![画面26-15b グループに加える前の New-ADDCCloneConfigFile（グループと許可リストの検査が失敗する）](../images/captures/VERIFY-26-05-b.png)

**画面26-15b**　グループに加える前の New-ADDCCloneConfigFile（グループと許可リストの検査が失敗する）

クローン元の DC で `New-ADDCCloneConfigFile` を実行すると（`Running in 'Local' mode.`）、ファイルを作る前に、PDC エミュレーターが Windows Server 2012 以降か、クローン元が `Cloneable Domain Controllers` のメンバーか、除外されるアプリケーションがないか、既存の設定ファイルがないかをこの順に検査します[[2]](#ch26-ref-2)。クローン元の DC がまだグループに入っていない状態の[画面26-15b](#ch26-screen-verify-21-05-b)では、PDC エミュレーターの検査は `Passed` ですが、グループの検査は `The local domain controller is not a member of the 'Cloneable Domain Controllers' group.` の警告になり、許可リストの検査も `Validation of the cloning allow list failed.` の警告になります。1つの検査が失敗しても残りの検査が続けて行われ、最後に `The clone configuration file will not be generated.` と表示されて設定ファイルは作られません。

<a id="ch26-screen-verify-21-05-c-section" name="ch26-screen-verify-21-05-c-section"></a>

#### 4.6.5 Cloneable Domain Controllers グループにクローン元の DC を加える

PDC エミュレーター上で `Cloneable Domain Controllers` グループにクローン元 DC を追加し、前後のメンバー数を確認します（[2.7.5節](#ch26-clone-prerequisites-99b76a7)）。クローン元 DC が PDC エミュレーターと別の DC の場合は、追加後に `repadmin /replicate fdc03.contoso.net fdc01.contoso.net 'DC=contoso,DC=net'` で複製します。

```powershell
Get-ADGroupMember -Identity 'Cloneable Domain Controllers' -Server 'fdc01.contoso.net' | Measure-Object | Select-Object Count
Add-ADGroupMember -Identity 'Cloneable Domain Controllers' -Members 'FDC03$' -Server 'fdc01.contoso.net'
Get-ADGroupMember -Identity 'Cloneable Domain Controllers' -Server 'fdc01.contoso.net' | Select-Object Name, objectClass
```

<a id="ch26-screen-verify-21-05-c" name="ch26-screen-verify-21-05-c"></a>

![画面26-15c Cloneable Domain Controllers グループにクローン元の DC を加える](../images/captures/VERIFY-26-05-c.png)

**画面26-15c**　Cloneable Domain Controllers グループにクローン元の DC を加える

[画面26-15c](#ch26-screen-verify-21-05-c)は、クローン元 DC（画面内は `FDC03`）のセッションから、PDC エミュレーターに対して、Cloneable Domain Controllers グループにクローン元 DC のコンピューターアカウントを加えたところです。`Get-ADGroupMember` の件数は最初は0 で、`Add-ADGroupMember` の後は画面では `FDC03`（`computer`）が1件表示されます。グループに加えることが、クローン元 DC に「自分のクローンを作ってよい」という権利を与える操作になります。

<a id="ch26-screen-verify-21-05-d-section" name="ch26-screen-verify-21-05-d-section"></a>

#### 4.6.6 グループに加えた後の New-ADDCCloneConfigFile（許可リストの検査だけが失敗する）

グループ追加後に同じ `New-ADDCCloneConfigFile` を再実行し、[2.7.5節](#ch26-clone-prerequisites-99b76a7)の検査結果の変化を確認します。

```powershell
New-ADDCCloneConfigFile -CloneComputerName fdc04 -SiteName 'Default-First-Site-Name' `
    -Static -IPv4Address 198.51.100.34 -IPv4SubnetMask 255.255.255.0 `
    -IPv4DefaultGateway 198.51.100.1 -IPv4DNSResolver 198.51.100.31, 198.51.100.32
```

<a id="ch26-screen-verify-21-05-d" name="ch26-screen-verify-21-05-d"></a>

![画面26-15d グループに加えた後の New-ADDCCloneConfigFile（許可リストの検査だけが失敗する）](../images/captures/VERIFY-26-05-d.png)

**画面26-15d**　グループに加えた後の New-ADDCCloneConfigFile（許可リストの検査だけが失敗する）

グループに加えた後で同じコマンドをクローン元 DC で実行すると、[画面26-15d](#ch26-screen-verify-21-05-d)のようになります。グループの検査が `Pass: The local domain controller is a member of the 'Cloneable Domain Controllers' group.` に変わりますが、許可リストの検査は同じ警告で失敗し、設定ファイルは作られません。権限があっても、除外されるアプリが残っている間はクローンを始められないことが分かります。

<a id="ch26-screen-verify-21-05-e-section" name="ch26-screen-verify-21-05-e-section"></a>

#### 4.6.7 許可リストを作った後の New-ADDCCloneConfigFile、設定ファイルの内容

[2.7.5節](#ch26-clone-prerequisites-99b76a7)の手順で `CustomDCCloneAllowList.xml` を作成してから `New-ADDCCloneConfigFile` を実行し、生成された設定ファイルの中身を確認します。

> [!WARNING]
> `-GenerateXml` と `New-ADDCCloneConfigFile` は `C:\Windows\NTDS` に XML ファイルを作成します。実際にクローンを作成しない場合は、確認後に両 XML ファイルを削除してください。

```powershell
Get-ADDCCloningExcludedApplicationList -GenerateXml -Force
New-ADDCCloneConfigFile -CloneComputerName fdc04 -SiteName 'Default-First-Site-Name' `
    -Static -IPv4Address 198.51.100.34 -IPv4SubnetMask 255.255.255.0 `
    -IPv4DefaultGateway 198.51.100.1 -IPv4DNSResolver 198.51.100.31, 198.51.100.32
Get-Content 'C:\Windows\NTDS\DCCloneConfig.xml'
```

<a id="ch26-screen-verify-21-05-e" name="ch26-screen-verify-21-05-e"></a>

![画面26-15e 許可リストを作った後の New-ADDCCloneConfigFile、設定ファイルの内容](../images/captures/VERIFY-26-05-e.png)

**画面26-15e**　許可リストを作った後の New-ADDCCloneConfigFile、設定ファイルの内容

`Get-ADDCCloningExcludedApplicationList -GenerateXml -Force` を実行すると、表示されたものをすべて含む CustomDCCloneAllowList.xml が `C:\WINDOWS\NTDS` に書き出されます。この状態で `New-ADDCCloneConfigFile` を実行すると、[画面26-15e](#ch26-screen-verify-21-05-e)のように、許可リストの検査が `No excluded applications were detected.`、既存の設定ファイルの検査が `No valid clone configuration files were found at any of the supported locations.` となり、`All preliminary validation checks passed.` の後に `C:\WINDOWS\NTDS\DCCloneConfig.xml` が生成されます。`Get-Content` で中身を確認すると、`ComputerName` は `fdc04`、`SiteName` は `Default-First-Site-Name`、`IPSettings` の `StaticSettings` には指定した固定 IPv4 アドレス・サブネットマスク（`255.255.255.0`）・既定ゲートウェイ・2台の DNS リゾルバーが記録された内容です。この画面では一括で許可リストへ書き出していますが、本番でクローンを作るときは[2.7.3節](#ch26-clone-prerequisites-6865ece)のとおり各ソフトウェアの対応を1つずつ確かめます。

<a id="ch26-screen-verify-21-05-f-section" name="ch26-screen-verify-21-05-f-section"></a>

#### 4.6.8 クローン元の NTDS フォルダーにある許可リストと設定ファイル

`C:\Windows\NTDS` に出力された XML ファイル一覧を確認します（[2.7.5節](#ch26-clone-prerequisites-99b76a7)）。

```powershell
Get-ChildItem 'C:\Windows\NTDS\*.xml' | Format-Table Name, Length, LastWriteTime -AutoSize
```

<a id="ch26-screen-verify-21-05-f" name="ch26-screen-verify-21-05-f"></a>

![画面26-15f クローン元の NTDS フォルダーにある許可リストと設定ファイル](../images/captures/VERIFY-26-05-f.png)

**画面26-15f**　クローン元の NTDS フォルダーにある許可リストと設定ファイル

[画面26-15f](#ch26-screen-verify-21-05-f)は、`C:\Windows\NTDS` にあるクローン関連の XML ファイルを一覧にしたもので、CustomDCCloneAllowList.xml（9598バイト）と DCCloneConfig.xml（562バイト）の2つがあります。この例ではクローンを作るので、2つとも削除せず、置いたままクローン元をシャットダウンし、ディスクをコピーするか VM をエクスポートします（[2.8節](#ch26-clone-identity)の手順2）。クローンを作らないときは、設定ファイルがクローン元に残っていると、後で意図しない場面でクローンの設定として使われるおそれがあるため、必ずファイルを削除してください。

<a id="ch26-screen-verify-21-05-g-section" name="ch26-screen-verify-21-05-g-section"></a>

#### 4.6.9 クローンを作った後で、クローン元の DC をグループから外す

クローン完了後（[2.7.5節](#ch26-clone-prerequisites-99b76a7)）、クローン元の DC および今後のクローン予定がないクローン先の DC を `Cloneable Domain Controllers` グループから外して確認します。

```powershell
Get-ADGroupMember -Identity 'Cloneable Domain Controllers' -Server 'fdc01.contoso.net' | Select-Object Name, objectClass
Remove-ADGroupMember -Identity 'Cloneable Domain Controllers' -Members 'FDC03$' -Server 'fdc01.contoso.net' -Confirm:$false
Get-ADGroupMember -Identity 'Cloneable Domain Controllers' -Server 'fdc01.contoso.net' | Select-Object Name, objectClass
# クローン先 FDC04 にもクローン権限を残さない場合はあわせて外す
Remove-ADGroupMember -Identity 'Cloneable Domain Controllers' -Members 'FDC04$' -Server 'fdc01.contoso.net' -Confirm:$false
# クローン元 FDC03 上で不要になった許可リストと設定ファイル（自動改名分を含む）を削除する場合
Remove-Item -Path 'C:\Windows\NTDS\CustomDCCloneAllowList.xml', 'C:\Windows\NTDS\DCCloneConfig*.xml' -Force -ErrorAction SilentlyContinue
```

<a id="ch26-screen-verify-21-05-g" name="ch26-screen-verify-21-05-g"></a>

![画面26-15g クローンを作った後で、クローン元の DC をグループから外す](../images/captures/VERIFY-26-05-g.png)

**画面26-15g**　クローンを作った後で、クローン元の DC をグループから外す

クローンを作り終えたら、クローン元の DC をグループから外してください。[画面26-15g](#ch26-screen-verify-21-05-g)は、`Remove-ADGroupMember` でクローン元の DC を外す前後の `Get-ADGroupMember` の結果です。外す前のメンバーは、クローン元（画面では `FDC03`）と、[2.8節](#ch26-clone-identity)で作ったクローン（画面では `FDC04`）の2つのコンピューターアカウントで、クローン元を外した後もクローンが残っています。クローンのコンピューターアカウントも、クローン元と同じようにグループのメンバーとして現れるので、クローンの権利を残す必要がなければ、クローンのほうも外してください。

[4.6.3節](#ch26-screen-verify-21-05-a-section)〜[4.6.7節](#ch26-screen-verify-21-05-e-section)で確かめた前提条件の有無による `New-ADDCCloneConfigFile` の挙動差をまとめると次のとおりです。

| 前提条件の状態 | 検査結果 | 設定ファイルの生成 |
| --- | --- | --- |
| グループ未所属（OFF）＋許可リスト未生成（OFF） | グループ検査・許可リスト検査の両方が警告で失敗 | 生成されない（[画面26-15b](#ch26-screen-verify-21-05-b)） |
| グループ所属（ON）＋許可リスト未生成（OFF） | グループ検査は `Pass`、許可リスト検査のみ失敗 | 生成されない（[画面26-15d](#ch26-screen-verify-21-05-d)） |
| グループ所属（ON）＋許可リスト生成済み（ON） | すべての前提検査が `Pass` | `C:\Windows\NTDS\DCCloneConfig.xml` が生成される（[画面26-15e](#ch26-screen-verify-21-05-e)） |

<a id="ch26-observe-clone-identity" name="ch26-observe-clone-identity"></a>

### 4.7 クローン起動後の新 DC 登録と dcpromo.log を確認する

[2.8節](#ch26-clone-identity)の登録処理が終わると、クローン元とは別に新しい DC が一覧に現れます。名前や `InvocationId` をクローン元と比較します。

<a id="ch26-screen-verify-21-06-a-section" name="ch26-screen-verify-21-06-a-section"></a>

#### 4.7.1 クローンが別の DC として加わったところ

[2.8.2節](#ch26-clone-identity-4708b54)の確認として、登録後の DC へ照会し、各 DC の名前と複製上のデータベース世代を表示します。

```powershell
Get-ADDomainController -Filter * -Server 'fdc04.contoso.net' |
    Select-Object Name, Site, IPv4Address, InvocationId
Get-ADComputer FDC04 -Properties whenCreated | Select-Object Name, whenCreated
repadmin /replsummary
```

<a id="ch26-screen-verify-21-06-a" name="ch26-screen-verify-21-06-a"></a>

![画面26-16a クローンが別の DC として加わったところ](../images/captures/VERIFY-26-06-a.png)

**画面26-16a**　クローンが別の DC として加わったところ

クローンが再起動した後に新しいクローン DC（画面内は `FDC04`）で `Get-ADDomainController -Filter *` を実行すると、[画面26-16a](#ch26-screen-verify-21-06-a)のように、4台の DC（画面では `FDC01`、`FDC02`、`FDC03`、`FDC04`）が、それぞれ別の `InvocationId` と別の IPv4 アドレスを持つ DC として並びます。サイトはどれも `Default-First-Site-Name` です。クローン元の `InvocationId` は、[画面26-10b](#ch26-screen-verify-21-02-b)で復元後に読んだ `db131f89-6164-45cc-aa2e-c531e653373a` のままで、クローンは `67b67c50-fffa-409f-9197-c2349d7d95fd` という別の値を持っています。クローンのコンピューターオブジェクトの `whenCreated` は `2026/11/17 17:05:34` で、次に示すログの昇格完了（17:06:32〜17:08:59）より前に新しいオブジェクトとして作られています（[2.8.1節](#ch26-clone-identity-d7041d6)の手順7）。

続く `repadmin /replsummary` では、稼働中の 3台の DC の間の複製がすべて失敗 `0` で動いていることが確認できます（画面末尾の `1326 - FDC03.contoso.net` は、この時点で停止していたクローン元に対する照会エラーです）。

<a id="ch26-screen-verify-21-06-b-section" name="ch26-screen-verify-21-06-b-section"></a>

#### 4.7.2 クローンのコンピューター名と改名された設定ファイル

新しいクローン DC 上の管理者 PowerShell で、ホスト名と、再実行を防ぐために改名された設定ファイルを確かめます（[2.8.2節](#ch26-clone-identity-4708b54)）。

```powershell
hostname
Get-ChildItem 'C:\Windows\NTDS' -Filter 'DCCloneConfig*'
```

<a id="ch26-screen-verify-21-06-b" name="ch26-screen-verify-21-06-b"></a>

![画面26-16b クローンのコンピューター名と、改名された設定ファイル](../images/captures/VERIFY-26-06-b.png)

**画面26-16b**　クローンのコンピューター名と、改名された設定ファイル

[画面26-16b](#ch26-screen-verify-21-06-b)では、コンピューター名が `FDC04` になっており、`C:\Windows\NTDS` の設定ファイルは `DCCloneConfig.20261117-170859.xml` に改名されています。`LastWriteTime`（`16:59`）はクローン元で作成した時刻のまま残り、ファイル名の日時（`170859`）がクローン完了時に改名された時刻を表します。

<a id="ch26-screen-verify-21-06-c-section" name="ch26-screen-verify-21-06-c-section"></a>

#### 4.7.3 クローンの処理のログ（dcpromo.log の末尾）

新しいクローン DC 上の管理者 PowerShell で、クローン作成の最終段階が記録された `dcpromo.log` の末尾を確認します（[2.8.2節](#ch26-clone-identity-4708b54)）。

```powershell
Get-Content 'C:\Windows\debug\dcpromo.log' -Tail 36
```

<a id="ch26-screen-verify-21-06-c" name="ch26-screen-verify-21-06-c"></a>

![画面26-16c クローンの処理のログ（dcpromo.log の末尾）](../images/captures/VERIFY-26-06-c.png)

**画面26-16c**　クローンの処理のログ（dcpromo.log の末尾）

[画面26-16c](#ch26-screen-verify-21-06-c)では、`vDC Cloning:` で始まる進捗行（80%・90%）に続き、一時停止していた DNS 登録設定の復元（`DsRolepRestoreDnsRegistrationSettings`）、sysprep プロバイダーの実行、`Cloning Domain Controller succeeded. Now rebooting...`、`Clearing Boot into DSRM flag succeeded.`、および `DCCloneConfig.xml` の日時付きファイル名への改名が順に記録されており、[2.8.1節](#ch26-clone-identity-d7041d6)の手順 5 と手順 11 の動作をログで裏付けられます。

クローン元の DC とクローン完了後の DC を比べると、次の違いが生まれています。

| 項目 | クローン元（`FDC03`） | クローン先（`FDC04`） |
| --- | --- | --- |
| コンピューター名・IP | `FDC03`（クローン元のアドレス） | `FDC04`（`DCCloneConfig.xml` で指定した新規アドレス） |
| `nTDSDSA` の `objectGUID`（DSA GUID） | 元の値のまま | 新規作成された別の GUID |
| `InvocationId` | `db131f89-6164-45cc-aa2e-c531e653373a` | `67b67c50-fffa-409f-9197-c2349d7d95fd` |
| `DCCloneConfig.xml` | 配置済み（クローン後は削除） | `DCCloneConfig.20261117-170859.xml` へ自動改名 |
| 起動モード | 通常起動 | 途中のみ DSRM 指定、完了時に `Clearing Boot into DSRM flag succeeded.` で解除 |

<a id="ch26-observe-usn-rollback-quarantine-flag" name="ch26-observe-usn-rollback-quarantine-flag"></a>

### 4.8 USN ロールバック検疫イベント（2095・2103）と NTDS\Parameters の Dsa Not Writable を確認する

VM-Generation ID による保護が働かないロールバックで DC が自己検疫した際（[2.6節](#ch26-protection-limits)・[3.1.4節](#ch26-usn-rollback-example-a8861c7)）に記録される `Directory Service` イベント `2095`・`2103` の有無と、レジストリ `HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` の `Dsa Not Writable`（空白入り）の状態を確かめます。さらに、隔離フォレストで実際に USN ロールバックを再現した検疫状態と、同じシナリオで VM-Generation ID の変化を伴う安全復元を行った状態の差を比較します。

<a id="ch26-observe-usn-rollback-baseline" name="ch26-observe-usn-rollback-baseline"></a>

#### 4.8.1 平時の状態（検疫イベント 0件・Dsa Not Writable 未設定）を確認する

イベントビューアー（`eventvwr.msc`）では `Applications and Services Logs`→`Directory Service`（アプリケーションとサービスログ→Directory Service）を開き、`Filter Current Log...`（現在のログをフィルター）でイベント ID `2095, 2103` を指定して有無を確認します。レジストリ値とあわせて PowerShell で確認する例は次のとおりです。

```powershell
$ev = Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 2095, 2103 } -MaxEvents 6 -ErrorAction SilentlyContinue
if ($ev) {
    $ev | Format-Table TimeCreated, Id, LevelDisplayName -AutoSize
} else {
    '(no USN-rollback quarantine events 2095/2103)'
}
$ntdsKey = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters'
$val = (Get-ItemProperty -Path $ntdsKey -Name 'Dsa Not Writable' -ErrorAction SilentlyContinue).'Dsa Not Writable'
[pscustomobject]@{
    KeyPath            = $ntdsKey
    'Dsa Not Writable' = if ($null -eq $val) { '(not set: writable)' } else { ('0x{0:X}' -f $val) }
} | Format-List
```

<a id="ch26-screen-verify-21-18" name="ch26-screen-verify-21-18"></a>

![画面26-17 Directory Service ログの 2095・2103 確認と NTDS\Parameters の Dsa Not Writable](../images/captures/VERIFY-26-18.png)

**画面26-17**　Directory Service ログの 2095・2103 確認と NTDS\Parameters の Dsa Not Writable

[画面26-17](#ch26-screen-verify-21-18)では、`Directory Service` ログに検疫イベント `2095`・`2103` がなく、`HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` の `Dsa Not Writable` も未設定（`(not set: writable)`）であることが分かります。`Dsa Not Writable` の有無によって DC の動作は次のように変わります。

| `Dsa Not Writable` の状態 | ディレクトリ書き込み・DC 広告 | イベントログ（`Directory Service`） | 対処 |
| --- | --- | --- | --- |
| 未設定（通常・OFF） | 書き込み可能、Netlogon で通常どおり DC として広告 | 検疫イベント `2095`・`2103` なし | 正常稼働 |
| `0x4`（検疫・ON） | 書き込みと Netlogon 広告を自動停止し、複製による不整合拡大を遮断 | イベント `2095`（USN ロールバック検知）・`2103`（検疫）を記録 | 手動で値を消さず、強制降格・メタデータ清掃・再昇格で回復する |

<a id="ch26-observe-usn-rollback-comparison" name="ch26-observe-usn-rollback-comparison"></a>

#### 4.8.2 VM-Generation ID 変化なしの巻き戻し（USN ロールバック検疫）と変化ありの安全復元を比較する

同じ 10 ユーザーの作成・複製シナリオに対し、VM-Generation ID が変化しない非対応の巻き戻しと、変化を伴うスナップショット復元をそれぞれ実行します。これにより、USN ロールバック検疫と安全復元の挙動の差を確かめます（[2.4節](#ch26-safe-restore)・[2.6節](#ch26-protection-limits)・[3.1.4節](#ch26-usn-rollback-example-a8861c7)）。

> [!WARNING]
> USN ロールバックを再現すると、復元対象 DC は `Dsa Not Writable = 4`（`0x4`）で自己検疫され、送受信複製が拒否され、`Netlogon` サービスも `Paused` で停止します。検疫された DC は手動でレジストリ値を消しても復旧できず、強制降格とメタデータ清掃、または事前スナップショットへの完全巻き戻しが必要です。この検証は本番ドメインや共有検証環境では実行せず、破棄可能な隔離フォレストでのみ実施してください。

試験用の隔離フォレストで、復元対象 DC の事前コピーまたはスナップショットを取得したあとに試験用ユーザー 10件を作成してパートナー DC へ複製します。その後、**[A] VM-Generation ID を変えずに `ntds.dit` とログを巻き戻した状態**と、**[B] ハイパーバイザー側で新しい `vmgenid` を発行してスナップショット復元した状態**のそれぞれで、次のコマンドと XPath 1.0 フィルターを実行して挙動を比較します。

```powershell
# 1. パートナー DC が保持している復元対象 DC の UTD ベクトル（受領済み USN）を確認する
repadmin /showutdvec BENCHDC01 DC=bench,DC=example,DC=test

# 2. 双方向の複製を実行する（検疫時は 8457 / 8456 で拒否される）
repadmin /replicate BENCHDC02 BENCHDC01 DC=bench,DC=example,DC=test
repadmin /replicate BENCHDC01 BENCHDC02 DC=bench,DC=example,DC=test

# 3. 復元対象 DC で検疫イベント（2095・2103）を XPath 1.0 フィルターで抽出する
Get-WinEvent -LogName 'Directory Service' `
    -FilterXPath '*[System[(EventID=2095 or EventID=2103)]]' -MaxEvents 4 |
    Format-List TimeCreated, Id, LevelDisplayName, MachineName, Message

# 4. 復元対象 DC で安全復元イベント（2170・1109・1587）を XPath 1.0 フィルターで抽出する
Get-WinEvent -LogName 'Directory Service' `
    -FilterXPath '*[System[(EventID=2170 or EventID=1109 or EventID=1587)]]' -MaxEvents 6 |
    Format-Table TimeCreated, Id, LevelDisplayName, Message -Wrap

# 5. Dsa Not Writable レジストリ値と Netlogon サービス状態、invocationId を確認する
(Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters').'Dsa Not Writable'
(Get-Service Netlogon).Status
(Get-ADDomainController -Identity BENCHDC02).InvocationId
```

<a id="ch26-screen-verify-26-21" name="ch26-screen-verify-26-21"></a>

![画面26-18a VM-Generation ID 変化なしの巻き戻し（USN ロールバック検疫）と変化ありのスナップショット復元（安全復元）の比較](../images/captures/VERIFY-26-21.png)

**画面26-18a**　VM-Generation ID 変化なしの巻き戻し（USN ロールバック検疫）と変化ありのスナップショット復元（安全復元）の比較

<a id="ch26-screen-verify-26-21-ev" name="ch26-screen-verify-26-21-ev"></a>

![画面26-18b USN ロールバック検疫時に復元対象 DC の Directory Service ログへ記録されたイベント 2095・2103](../images/captures/VERIFY-26-21-ev.png)

**画面26-18b**　USN ロールバック検疫時に復元対象 DC の Directory Service ログへ記録されたイベント 2095・2103

[画面26-18a](#ch26-screen-verify-26-21)と[画面26-18b](#ch26-screen-verify-26-21-ev)に表れた 2つのケースの違いは次のとおりです。

| 観測項目 | [A] VM-GenID 変化なしの巻き戻し（USN ロールバック検疫） | [B] VM-GenID 変化ありのスナップショット復元（安全復元） |
| --- | --- | --- |
| 復元方法（共通：試験ユーザー 10件を作成・複製後に戻す） | 事前コピーの `ntds.dit` とログを手作業で戻す（VM-Generation ID 変化なし） | ハイパーバイザーで新しい `vmgenid` を割り当ててスナップショット復元 |
| 復元対象 DC の `InvocationId` | 旧世代 `a7027a5a-2c8d-43e5-b9a2-0d170eefbee0` のまま変化しない | `18a6550a-c2cf-48ca-afc7-ca440e35134a`→`8b1af58e-bac1-435d-b3ff-03e0ae147560` へ自動切り替え |
| パートナー DC と復元対象 DC の USN 関係 | パートナー DC（`BENCHDC01`）が受領済みの USN `69721` に対し、復元対象 DC（`BENCHDC02`）のローカル USN が `69659` へ巻き戻る | 新しい `InvocationId` の別世代として扱われ、USN の矛盾が生じない |
| `Directory Service` ログのイベント | `2095`（Error：既知 USN の再利用・矛盾検出）と `2103`（Error：サポート対象外の復元手順の検出と Netlogon 一時停止） | `2170`（Warning：Generation ID 変化検出）、`1109`（Information：`invocationID` 変更）、`1587`（Information：旧 ID での複製要求を調整） |
| `NTDS\Parameters\Dsa Not Writable` | `4`（`0x4`）が自動設定される | 未設定（`(value does not exist)`）のまま |
| `repadmin /replicate` の結果 | 受信方向が `status 8457 (0x2109)`（宛先サーバーが拒否）、送信方向が `status 8456 (0x2108)`（ソースサーバーが拒否）で双方向とも失敗 | `Sync from BENCHDC01 to BENCHDC02 completed successfully.`（差分を正常に受信） |
| `Netlogon` サービスの状態 | `Paused`（DC 広告とログオン処理を停止） | `Running`（通常稼働を継続） |

[画面26-18a](#ch26-screen-verify-26-21)の `[A]` では、パートナー DC の `repadmin /showutdvec` が復元対象 DC（世代 `a7027a5a-2c8d-43e5-b9a2-0d170eefbee0`）を `USN 69721` まで受領済みと記録しているにもかかわらず、復元対象 DC のローカル USN が `69659` へ戻っています。そのため、復元対象 DC は受信複製で `status 8457 (0x2109)`、送信複製で `status 8456 (0x2108)` を返して双方向の複製を遮断し、`Dsa Not Writable` を `4` に設定して `Netlogon` を `Paused` へ移行します。

[画面26-18b](#ch26-screen-verify-26-21-ev)のイベント詳細では、イベント `2095`（`Level: Error`）に `Remote DC: afed80f1-f160-4d51-adec-0eba6e7f2b7c (BENCHDC01.bench.example.test)`、`Partition: DC=bench,DC=example,DC=test`、`USN reported by Remote DC: 69721`、`USN reported by Local DC: 69659` と具体的な矛盾値が記録され、`User Actions` として対象 DC の強制降格（`forcibly demote the DC`）が明示されています。直後に記録されるイベント `2103`（`Level: Error`）は、サポート対象外の復元手順が検出されたためユーザーログオンを処理できず、Netlogon サービスを一時停止したことを示します。

一方、[画面26-18a](#ch26-screen-verify-26-21)の `[B]` では、ハイパーバイザーが新しい `vmgenid` を通知したことで、イベント `2170`→`1109`→`1587` の順に安全復元が実行されています。`InvocationId` が `18a6550a-c2cf-48ca-afc7-ca440e35134a` から `8b1af58e-bac1-435d-b3ff-03e0ae147560` へ切り替わったことで、パートナー DC からの差分受信（`repadmin /replicate`）が成功し、`Dsa Not Writable` は未設定のまま、`Netlogon` も `Running` を維持します。この対比から、仮想化基盤でスナップショット復元を安全に扱えるかどうかは、ハイパーバイザーが復元操作時に `VM-Generation ID` を確実に更新するかどうかに依存していることが分かります。

<a id="ch26-summary" name="ch26-summary"></a>

## まとめ

仮想 DC のディスクを過去へ戻したりコピーしたりしても、ほかの DC が持つ複製の記録は戻りません（[2.1節](#ch26-disk-and-directory-time)）。VM-Generation ID に対応した基盤では、DC が保存値との違いを検出し、設定ファイルの有無によって安全復元とクローン作成のどちらかへ自動で分岐します。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 安全復元の前後で、どの識別子が変われば同じ DC の世代切り替えと判断できるか | NTDS Settings の `objectGUID`（DSA GUID）が変わらず、`invocationId` だけが新しい値へ切り替わり、`msDS-GenerationId` が更新されます。 | [2.2節](#ch26-replication-identities)、[4.3.1節](#ch26-observe-ntdsdsa-guid-vs-invocationid) |
| ハイパーバイザーが VM-Generation ID を提供しているか、どの操作で値が変わるかをどう確認するか | ゲスト内の世代通知デバイス（ACPI）と `msDS-GenerationId` の保存を確認し、スナップショット適用や復元で実際に値が変わるかをベンダー仕様と実機で確かめます。 | [2.3節](#ch26-vm-generation-id)、[4.2節](#ch26-observe-vm-generation-id) |
| 安全復元（safe restore）では、USN ロールバックと RID 重複をどのように防ぐか | `invocationId` を新しい世代へ切り替え、現在の RID プールを破棄し、正常な書き込み可能パートナーから差分を Non-Authoritative Restore と同じように取り込み直します（イベント `2170`・`1109`・`16654`）。 | [2.4節](#ch26-safe-restore)、[4.5節](#ch26-observe-safe-restore) |
| 復元後にディレクトリ検索は応答するのに、グループポリシーが配られないのはなぜか | SYSVOL は AD 複製とは別工程で DFSR が権限のない同期（イベント `2208`→`4614`→`4604`）を行うため、同期完了と共有再開を別に確認する必要があります。 | [2.5節](#ch26-sysvol-resync)、[4.2.4節](#ch26-observe-sysvol-netlogon-ad-advertise) |
| VM-Generation ID の保護が働いても防げない事象や、保護自体が働かない場面は何か | スナップショット適用前に他 DC へ未複製だった更新は失われます。また、非対応復元やディスクの手作業上書きでは値が変わらず、保護は働きません。この保護は、バックアップや Recycle Bin の代わりにもなりません。 | [2.6節](#ch26-protection-limits)、[3.1節](#ch26-usn-rollback-example)、[4.8節](#ch26-observe-usn-rollback-quarantine-flag) |
| サポートされる DC クローン作成を始めるために必要な前提は何か | PDC エミュレーターが対応 OS で到達可能であること、クローン元 DC が `Cloneable Domain Controllers` に属すること、除外アプリケーションの許可リストと `DCCloneConfig.xml` が整っていることです。 | [2.7節](#ch26-clone-prerequisites)、[4.6節](#ch26-observe-clone-prerequisites) |
| クローン作成は安全復元とどこから処理が分かれ、前提不足時はどう動作するか | 世代変化に加えて `DCCloneConfig.xml` があると PDC エミュレーターへ `IDL_DRSAddCloneDC` を呼び別の DC オブジェクトを作ります。前提が欠けると DSRM で安全停止します。 | [2.8節](#ch26-clone-identity)、[3.2節](#ch26-clone-failure)、[4.7節](#ch26-observe-clone-identity) |
| 仮想化基盤や Azure VM で仮想 DC を運用する際の配置・電源管理上の注意点は何か | ハイパーバイザー管理権限は Tier 0 相当として保護し、複数 DC を別ホスト・別可用性ゾーンへ分散します。Azure VM では割り当て解除（`Stopped (Deallocated)`）を避け、ゲスト OS からシャットダウンします。 | [2.9節](#ch26-hypervisor-trust) |

<a id="ch26-related" name="ch26-related"></a>

関係する章は次のとおりです。

- 複製の世代（`invocationId`・UTD ベクトル）：[第11章](11-replication-model.md#ch11-overview)
- SYSVOL の複製と DFSR の権限のない同期：[第13章](13-sysvol-dfsr.md#ch13-overview)
- DC の昇格：[第24章](24-installation-promotion.md#ch24-overview)
- 仮想 DC を扱うハイパーバイザー管理者の特権境界：[第62章](62-security-attacks-defense-tier-model.md#ch62-overview)
- 症状別の切り分け：[第70章](70-troubleshooting-diagnostics.md#ch70-overview)

[第27章](27-recovery-recycle-bin.md#ch27-overview)では、オブジェクトの誤削除を復旧する AD Recycle Bin から、System State の復元とフォレスト全体の回復までを説明します。

<a id="ch26-references" name="ch26-references"></a>

## 参考資料

- [1] <a id="ch26-ref-1" name="ch26-ref-1"></a>Virtualized Domain Controller Architecture。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/virtual-dc/virtualized-domain-controller-architecture
- [2] <a id="ch26-ref-2" name="ch26-ref-2"></a>Virtualized Domain Controller Deployment and Configuration。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/virtual-dc/virtualized-domain-controller-deployment-and-configuration
- [3] <a id="ch26-ref-3" name="ch26-ref-3"></a>MS-DRSR: IDL_DRSAddCloneDC (Opnum 28)。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-drsr/ef0bfb1d-037b-4626-a6d9-cc7589bc5786
- [4] <a id="ch26-ref-4" name="ch26-ref-4"></a>Get-ADReplicationPartnerMetadata。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adreplicationpartnermetadata?view=windowsserver2025-ps
- [5] <a id="ch26-ref-5" name="ch26-ref-5"></a>Forest Recovery: Determine how to recover。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-determine-how-to-recover
- [6] <a id="ch26-ref-6" name="ch26-ref-6"></a>Windows LAPS architecture（別機構の OS rollback detection）。https://learn.microsoft.com/en-us/windows-server/identity/laps/laps-concepts-overview
- [7] <a id="ch26-ref-7" name="ch26-ref-7"></a>Service overview and network port requirements。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [8] <a id="ch26-ref-8" name="ch26-ref-8"></a>ms-DS-Generation-Id attribute（スキーマの Range-Lower と Range-Upper は 16）。https://learn.microsoft.com/en-us/windows/win32/adschema/a-msds-generationid
- [9] <a id="ch26-ref-9" name="ch26-ref-9"></a>Managing RID Issuance。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/managing-rid-issuance
- [10] <a id="ch26-ref-10" name="ch26-ref-10"></a>Get-ADDCCloningExcludedApplicationList。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-addccloningexcludedapplicationlist?view=windowsserver2025-ps
- [11] <a id="ch26-ref-11" name="ch26-ref-11"></a>Deploy AD DS in an Azure Virtual Network（ディスク、DNS、サイトと障害範囲）。https://learn.microsoft.com/en-us/azure/architecture/example-scenario/identity/adds-extend-domain
- [12] <a id="ch26-ref-12" name="ch26-ref-12"></a>Install Active Directory Domain Services on an Azure virtual machine。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/virtual-dc/adds-on-azure-vm
- [13] <a id="ch26-ref-13" name="ch26-ref-13"></a>Azure Virtual Machines: States and billing status（ゲスト OS からの停止と割り当て解除）。https://learn.microsoft.com/en-us/azure/virtual-machines/states-billing
- [14] <a id="ch26-ref-14" name="ch26-ref-14"></a>Virtualized Domain Controller Troubleshooting（クローンおよび VM-Generation ID のイベント ID 一覧と対処）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/virtual-dc/virtualized-domain-controller-troubleshooting
- [15] <a id="ch26-ref-15" name="ch26-ref-15"></a>Virtualizing domain controllers with Hyper-V（仮想 SCSI と FUA、キャッシュ無効化、保存状態と tombstoneLifetime、VSS スナップショットと BitLocker の注意）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/virtual-dc/virtualized-domain-controllers-hyper-v
- [16] <a id="ch26-ref-16" name="ch26-ref-16"></a>Support for using Hyper-V Replica for virtualized domain controllers（計画・計画外フェールオーバー時の VM-Generation ID の動作）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/virtual-dc/support-for-using-hyper-v-replica-for-virtualized-domain-controllers
- [17] <a id="ch26-ref-17" name="ch26-ref-17"></a>Restore a virtual domain controller（Database restored from backup レジストリ値とシステム状態の復元）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/virtual-dc/restore-virtualized-domain-controller
- [18] <a id="ch26-ref-18" name="ch26-ref-18"></a>Using checkpoints in Hyper-V（標準チェックポイントと運用チェックポイントの違い）。https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/checkpoints
- [19] <a id="ch26-ref-19" name="ch26-ref-19"></a>How to detect and recover from a USN rollback in a Windows Server-based domain controller（KB875495。イベント 2095 と Dsa Not Writable = 0x4 検疫フラグおよび手動変更禁止）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/detect-and-recover-from-usn-rollback
- [20] <a id="ch26-ref-20" name="ch26-ref-20"></a>Virtualized Domain Controller Cloning Test Guidance for Application Vendors（クローン作成に対応しない役割として DHCP、AD CS、AD LDS を挙げる）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/reference/virtual-dc/virtualized-domain-controller-cloning-test-guidance-for-application-vendors

[前の章：第25章](25-domain-join-secure-channel.md)｜[目次](../README.md#章一覧)｜[次の章：第27章](27-recovery-recycle-bin.md)
