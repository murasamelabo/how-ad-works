# AD Recycle Bin とフォレスト回復の仕組み

[前の章：第26章](26-virtualized-domain-controllers.md)｜[目次](../README.md#章一覧)｜[次の章：第28章](28-domain-rename.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。扱うのは、AD Recycle Bin、System State（システム状態）のバックアップ、Authoritative Restore（権限のある復元）と Non-Authoritative Restore（権限のない復元）です。これらは Windows Server 2016、2019、2022 にも共通します。あわせて、フォレスト回復と SYSVOL の分散ファイルシステム複製（DFSR）の関係も解説します。

<a id="ch27-key-points" name="ch27-key-points"></a>

**この章のキーポイント**

- Active Directory（AD）は誤削除や不正な変更も通常の複製で全[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）へ広げるため、DC の冗長化だけでは過去の安全な状態を守れません。障害の範囲に応じて、[Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin)、[System State](../GLOSSARY.md#term-system-state) の復元、[フォレスト回復](../GLOSSARY.md#term-forest-recovery)を使い分けます。
- Recycle Bin で戻せるのは、有効化した後に削除され、まだ削除済みオブジェクトとして有効期間内に残っているものに限られます。
- System State の [Non-Authoritative Restore](../GLOSSARY.md#term-nonauthoritative-restore) では、戻した DC が正常な DC から変更を受け取ります。[Authoritative Restore](../GLOSSARY.md#term-authoritative-restore) では逆に、復元対象の属性バージョンを引き上げて新しい変更としてほかの DC に伝えます。
- フォレスト全体の回復では、隔離した環境で安全な時点のバックアップから [AD DS](../GLOSSARY.md#term-ad-ds) と [SYSVOL](../GLOSSARY.md#term-sysvol) を別々の系統として回復します。SYSVOL の [DFSR](../GLOSSARY.md#term-dfsr) は 1台を基準に[権限のある同期](../GLOSSARY.md#term-sysvol-authoritative-sync)（authoritative synchronization）を行い、ほかの DC は権限のない同期（non-authoritative synchronization）で取り込みます。

**目次**

- [1. 概要：AD Recycle Bin とフォレスト回復とは何か、段階的な削除保持と権限別復元のメリット](#ch27-overview)
  - [1.1 AD Recycle Bin とフォレスト回復とは何か](#ch27-overview-84c4cd0)
  - [1.2 段階的な削除保持と権限別復元のメリット](#ch27-overview-bf8578a)
  - [1.3 全体像](#ch27-overview-75f6a98)
- [2. 基本：回復と復元を成り立たせる仕組み](#ch27-basics)
  - [2.1 回復手段を故障の種類で選ぶ](#ch27-recovery-selection)
  - [2.2 Recycle Bin を有効にする条件と不可逆性](#ch27-recycle-bin-enablement)
  - [2.3 削除されたオブジェクトの状態遷移](#ch27-deleted-object-states)
  - [2.4 リンク属性の保持とグループメンバーシップ](#ch27-link-recovery)
  - [2.5 System State とフルサーバーバックアップ](#ch27-system-state-backup)
  - [2.6 Non-Authoritative Restore と Authoritative Restore](#ch27-restore-authority)
  - [2.7 フォレストの回復](#ch27-forest-recovery)
  - [2.8 SYSVOL の DFSR の回復](#ch27-dfsr-recovery)
  - [2.9 状態の確認に使う値とコマンド](#ch27-observations)
- [3. 詳細：有効期間・バックアップ期限と仕様](#ch27-details)
  - [3.1 tombstone と削除済みオブジェクトの有効期間](#ch27-deletion-retention)
  - [3.2 設定値・既定値・上限の一覧](#ch27-reference-values)
- [4. 実機で確かめる：Recycle Bin・Authoritative Restore・回復動作の検証](#ch27-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch27-ho-tools)
  - [4.2 Recycle Bin が有効な範囲を確認する](#ch27-observe-recycle-bin-enablement)
  - [4.3 バックアップの記録と通常モードの NTDS の状態を確認する](#ch27-observe-system-state-backup)
  - [4.4 誤削除が複製された範囲を確認する](#ch27-observe-recovery-selection)
  - [4.5 削除されたオブジェクトの状態を属性で確認する](#ch27-observe-deleted-object-states)
  - [4.6 復元前後の SID とグループ所属を確認する](#ch27-observe-link-recovery)
  - [4.7 Recycle Bin の復元対象と親の状態を確認する](#ch27-object-restore-checks)
  - [4.8 同じ名前での再作成による別主体化と Recycle Bin 復元時の名前衝突を確認する](#ch27-observe-recreate-conflict)
  - [4.9 グループとメンバーを両方削除した後に復元してメンバーリンクが戻ることを確認する](#ch27-observe-restore-group-and-member)
  - [4.10 DSRM での NTDS 停止状態を確認する](#ch27-observe-dsrm-state)
  - [4.11 Authoritative Restore の前後を複製メタデータで確認する](#ch27-observe-restore-authority)
  - [4.12 フォレスト回復の確認：最初の DC の復元後に役割と複製の状態を確認する](#ch27-observe-first-dc-restore)
  - [4.13 フォレスト回復の確認：SYSVOL Subscription の msDFSR-Options と DFSR 同期イベントを確認する](#ch27-observe-sysvol-auth-sync-and-events)
  - [4.14 フォレスト回復の確認：DC の rIDSet と System ログの RID イベントを確認する](#ch27-observe-rid-set-pools-and-16654)
- [まとめ](#ch27-summary)
- [参考資料](#ch27-references)

<a id="ch27-overview" name="ch27-overview"></a>

## 1. 概要：AD Recycle Bin とフォレスト回復とは何か、段階的な削除保持と権限別復元のメリット

<a id="ch27-overview-84c4cd0" name="ch27-overview-84c4cd0"></a>

### 1.1 AD Recycle Bin とフォレスト回復とは何か

仮想化 DC の世代識別とスナップショット復元時の保護は[第26章](26-virtualized-domain-controllers.md#ch26-overview)で説明しました。本章では、誤って削除したオブジェクトの復元、System State バックアップによる DC 復元、[フォレスト](../GLOSSARY.md#term-forest)全体と SYSVOL の回復を扱います。

AD DS の回復は、1つの操作で完結する仕組みではありません。誤って消したユーザーやグループを戻すのか、故障した1台の DC を再構築するのか、複製で広がった誤削除を上書きするのか、フォレスト全体の信頼を作り直すのかで、使う機構と影響範囲が分かれます[[1]](#ch27-ref-1)[[4]](#ch27-ref-4)。主な回復手段の役割は次のとおりです。

| 回復手段 | 主な対象 | 仕組みの特徴 |
| --- | --- | --- |
| AD Recycle Bin | 正常なフォレストでのオブジェクト誤削除 | 削除後の一定期間、属性とリンクを保持したままオンラインで元の状態へ戻す[[1]](#ch27-ref-1)[[2]](#ch27-ref-2) |
| Non-Authoritative Restore | 1台の DC の故障（ほかの DC は正常） | バックアップから戻した DC が、正常な DC からの複製で最新状態へ追いつく[[4]](#ch27-ref-4) |
| Authoritative Restore | Recycle Bin 対象外の誤削除や属性変更の押し戻し | [ディレクトリサービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）で対象の属性バージョンを引き上げ、他 DC の削除や変更を上書きして複製する[[12]](#ch27-ref-12)[[16]](#ch27-ref-16) |
| フォレスト回復と SYSVOL 同期 | フォレスト全体の破損や侵害 | 隔離ネットワークで信頼できるバックアップからルート[ドメイン](../GLOSSARY.md#term-domain)を起点に再構築し、SYSVOL は DFSR の権限のある同期で別系統としてそろえる[[4]](#ch27-ref-4)[[5]](#ch27-ref-5) |

AD DS の回復機構は障害の範囲に応じた復元手段を提供しますが、冗長化や VM スナップショットをバックアップの代わりにはできません[[1]](#ch27-ref-1)[[4]](#ch27-ref-4)[[6]](#ch27-ref-6)。

| 保証すること | 保証しないこと |
| --- | --- |
| Recycle Bin 有効化後に削除され、有効期間内にあるオブジェクトを、元の識別子・属性・グループ所属を含めてオンラインで戻せること | 有効化前に削除されたオブジェクトや、有効期間を過ぎて属性が除かれたオブジェクトの完全復元 |
| 有効期間内の System State バックアップから、整合した AD DS データベースと OS 状態を DSRM で復元できること | 複製による冗長化だけで誤削除や侵害前の過去状態を保つことや、VM スナップショットをバックアップの代わりとして使うこと |
| 隔離環境で安全なバックアップからルートドメイン順に再構築すれば、NTDS と SYSVOL を信頼できる基準状態から広げ直せること | 侵害後に取得したバックアップからの安全な回復や、AD 外の業務システム・独自データの自動復元 |

回復と復元の仕組みは、次の作業で必要になります。

- 運用：誤削除時に同名アカウントを作り直してよいか、Recycle Bin とバックアップ復元のどちらを選ぶかを判断する
- セキュリティ：侵害やランサムウェア被害の後に、単一 DC の復元ではなく隔離したフォレスト回復へ切り替える境界を判断する
- 移行と基盤設計：バックアップの保管方針と、tombstone・削除済みオブジェクトの有効期間の整合、DSRM パスワードの保管方法、SYSVOL の独立した回復手順を設計する

<a id="ch27-overview-bf8578a" name="ch27-overview-bf8578a"></a>

### 1.2 段階的な削除保持と権限別復元のメリット

AD DS の回復は、削除済みオブジェクトの段階的保持、Non-Authoritative Restore と Authoritative Restore の分離、および隔離したフォレスト回復と SYSVOL の別系統同期によって、分散マルチマスター複製という AD の性質と次の要件を両立させます[[1]](#ch27-ref-1)[[3]](#ch27-ref-3)[[4]](#ch27-ref-4)。

- 複数の DC へ削除の事実を確実に複製し、削除済みデータが復活する不整合（[残留オブジェクト](../GLOSSARY.md#term-lingering-object)）を防ぐこと
- 日常的な誤削除を、DC の停止やバックアップの復元を伴わずにオンラインで戻せること
- 1台の DC 障害からフォレスト全体の破損・侵害まで、被害の範囲に応じた回復手段を用意すること

削除したオブジェクトの全属性を無期限に保持し続ける方式では、フォレスト内のすべての DC でデータベース容量と複製負荷が増え続けます[[2]](#ch27-ref-2)[[3]](#ch27-ref-3)。すべての DC を仮想マシンのスナップショットやバックアップから一斉に巻き戻す方式では、複製履歴の不整合や侵害要素の再持ち込みを防げません[[4]](#ch27-ref-4)[[6]](#ch27-ref-6)。また、AD DS のデータベース（NTDS）の Authoritative Restore で[グループポリシー](../GLOSSARY.md#term-group-policy)のファイル実体（SYSVOL）まで自動同期させることは、NTDS の属性単位の複製と DFSR のファイル単位の複製が独立しているためできません[[5]](#ch27-ref-5)。

AD DS の既定の削除は最小限の属性だけを残す tombstone で、削除の事実を全 DC へ複製しながらデータベース肥大化を抑えます。任意機能として AD Recycle Bin を有効化した場合に限り、全属性とリンクを保持する削除済みオブジェクト（Deleted）と、属性を取り除いた recycled オブジェクト（Recycled）の2段階に分かれます[[1]](#ch27-ref-1)[[2]](#ch27-ref-2)[[3]](#ch27-ref-3)[[24]](#ch27-ref-24)。バックアップ復元では、既定を他 DC に追いつく Non-Authoritative Restore とし、他 DC の削除を上書きしたいときだけ DSRM でバージョンを引き上げる Authoritative Restore を重ねます[[12]](#ch27-ref-12)[[16]](#ch27-ref-16)。フォレスト全体の信頼が失われた場合は、古い DC を遮断した隔離ネットワークでルートドメインから再構築し、SYSVOL は DFSR の権限のある同期で別系統として回復します[[4]](#ch27-ref-4)[[5]](#ch27-ref-5)。例外として、Recycle Bin 有効化前の削除や有効期間経過後のオブジェクトはオンライン復元できず[[1]](#ch27-ref-1)[[24]](#ch27-ref-24)、`sAMAccountType` や `objectCategory` が欠損したオブジェクトの修復は Windows Server 2025 の `fixupObjectState` を使います[[28]](#ch27-ref-28)。

これらの回復手段を運用に取り入れると、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 障害範囲に応じた手段の切り分け | 誤削除、単一 DC 故障、フォレスト破損、SYSVOL 破損を見分け、影響最小の手段を選ぶ | 故障種別ごとの回復手段選択と誤削除複製の把握 |
| 有効化の徹底と不可逆性の管理 | Recycle Bin を全 DC へ行き渡らせ、容量増加と閲覧権限を統制する | 構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）への任意機能登録、`EnabledScopes` 確認、`CN=Deleted Objects` の保護[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL） |
| 復元可能な状態とリンクの識別 | Deleted と Recycled・Tombstone を見分け、親の順序とグループ所属を含めて正確に戻す | 削除後の状態遷移、リンク属性の保持、親子順の復元 |
| 整合したバックアップとオフライン復元 | AD DS と OS 状態を整合した形で取得し、NTDS を停止した状態で復元する | ボリュームシャドウコピーサービス（VSS）による System State・フルサーバーバックアップ、DSRM |
| 他 DC の削除・更新との複製上の決着 | 単一 DC 復旧では他 DC に追いつき、誤削除の巻き戻しでは他 DC の削除を上書きする | Non-Authoritative Restore、Authoritative Restore（バージョン引き上げとリンク復元ファイルの適用） |
| フォレストの隔離再構築と SYSVOL の分離回復 | 危険な旧 DC を遮断して各ドメインを再確立し、SYSVOL を別系統で同期する | 隔離ネットワークでのフォレスト回復、[相対識別子](../GLOSSARY.md#term-rid)（RID）プール無効化・引き上げ、SYSVOL の DFSR 権限のある同期 |

<a id="ch27-overview-75f6a98" name="ch27-overview-75f6a98"></a>

### 1.3 全体像

障害の範囲を見極めて適切な回復手段へ分岐する流れを、[図27-1](#figure-27-recovery-recycle-bin-03)に示します。

<a id="figure-27-recovery-recycle-bin-03" name="figure-27-recovery-recycle-bin-03"></a>

![図27-1 回復する範囲から手段を選ぶ分岐](../images/27-recovery-recycle-bin-03.png)

**図27-1**　回復する範囲から手段を選ぶ分岐

[図27-1](#figure-27-recovery-recycle-bin-03)では、故障発生後の「何を回復するか」を起点に、4つの経路へ分岐します。フォレスト全体を信頼できない場合は隔離環境でフォレストを作り直し、1台の DC だけが壊れた場合は再昇格（[第24章 2.1節](24-installation-promotion.md#ch24-role-and-promotion)）または Non-Authoritative Restore を選び、SYSVOL だけが破損した場合は正常な DC を基準に DFSR を同期します。オブジェクトの誤削除では、Recycle Bin の復元条件を満たすかを判定し、満たせば対象だけをオンラインで復元し、満たさない場合だけバックアップから対象を絞って Authoritative Restore を行います。

<a id="ch27-basics" name="ch27-basics"></a>

## 2. 基本：回復と復元を成り立たせる仕組み

<a id="ch27-recovery-selection" name="ch27-recovery-selection"></a>

### 2.1 回復手段を故障の種類で選ぶ

障害の範囲と原因を先に確かめると、不要なダウンタイムやデータの上書きを避けて、最小限の回復手段を選べます。正常なフォレストで誤って消したユーザーを戻すこと、壊れた1台の DC を直すこと、複製で広がった不正な変更を巻き戻すこと、フォレスト全体を信頼できる状態に戻すことは、戻す範囲も使う手段も違います。Recycle Bin は削除されたオブジェクトを、バックアップは取った時点の DC の状態を保存するもので、VM のスナップショットはそのどちらとも違います（[第26章 2.6節](26-virtualized-domain-controllers.md#ch26-protection-limits)）。守る範囲がそれぞれ違うので、まず何が壊れたのかを見極めてから手段を選びます[[1]](#ch27-ref-1)[[4]](#ch27-ref-4)。見極めから手段までの道筋は[図27-1](#figure-27-recovery-recycle-bin-03)のとおりです。

よくある故障の状況ごとに、最初に検討する回復の手段と、その手段では戻らないものを次に整理します。

|状況|第一候補|何を回復しないか|
|---|---|---|
|Recycle Bin 有効化後の単一ユーザー・グループの誤削除|Recycle Bin から対象を限定して復元|削除以外の属性の改ざんや OS の破損|
|[組織単位](../GLOSSARY.md#term-ou)（OU）と子の誤削除|親から順に Recycle Bin で復元|同じ名前での再作成や、外部システムとの整合は自動では解決しない|
|単一 DC の故障で、ほかの DC は正常|再構築・再昇格。必要なら適切なバックアップから復元|誤削除がほかの DC へ複製済みなら、Non-Authoritative Restore だけでは戻らない|
|Recycle Bin の対象外の誤削除|信頼できるバックアップから対象の Authoritative Restore などを計画|削除の後に失われたすべてのリンクを無条件に回復する保証はない|
|`sAMAccountType`・`objectCategory` が失われたオブジェクト|Windows Server 2025 では、Enterprise Admins が [rootDSE](../GLOSSARY.md#term-rootdse) の `fixupObjectState` で修復する（[第3章 2.3.3節](03-data-store.md#ch03-rootdse-and-ldap-515323f)）[[28]](#ch27-ref-28)|削除の取り消しや、ほかの属性の改ざんの回復は含まない|
|全体の破損、危険な[スキーマ](../GLOSSARY.md#term-schema)や構成の変更|フォレストの回復の計画|単一オブジェクトの復元では、フォレストの安全は保証されない|
|ランサムウェア、資格情報や DC の侵害|隔離、信頼できるバックアップ、フォレストの回復、秘密と管理経路の再確立|スナップショットへの巻き戻しだけでは、攻撃者の権限や持ち出された秘密は消えない|
|SYSVOL だけの破損|正常なコピーを基準に分散ファイルシステム複製（DFSR）を回復|NTDS のオブジェクトの Authoritative Restore とは別の操作|

複製によって DC は冗長になりますが、誤削除や不正な変更も、正しい変更と同じようにすべての DC へ複製されます。そのため、DC が2台あることは、過去の安全なデータがあることの代わりにはなりません。同じように、最新のバックアップでも、侵害された後に取ったものなら安全な回復点ではありません。新しいバックアップほど多くのデータを戻せますが、侵害や破損の後のデータを含むおそれも高まります。Microsoft のフォレスト回復ガイドは、原因と発生時点が分かっている場合に、その数日前の安全なバックアップを選ぶよう勧めています[[4]](#ch27-ref-4)。データの新しさと安全性は別々に評価します。

誤削除が複製によってほかの DC へ広がる流れを[図27-2](#figure-27-recovery-recycle-bin-04)に示します。

<a id="figure-27-recovery-recycle-bin-04" name="figure-27-recovery-recycle-bin-04"></a>

![図27-2 誤削除は複製で全 DC に広がる](../images/27-recovery-recycle-bin-04.png)

**図27-2**　誤削除は複製で全 DC に広がる

[図27-2](#figure-27-recovery-recycle-bin-04)では、2台の DC（図の例は `dc01` と `dc02`）が同じユーザーを保持している状態で片方の DC（`dc01`）からユーザーを削除すると、その削除が通常の複製でもう一方の DC（`dc02`）へ伝わる様子を示しています。ほかの DC に削除前のコピーが自動的に残ることはなく、全 DC から同じように削除されます。

<a id="ch27-recovery-validation" name="ch27-recovery-validation"></a>

回復の手順は平時に試しておき、成功する場合だけでなく、期限切れのバックアップ、親の不在、読み取り権限の不足、AD の全面停止、媒体の復号不可といった失敗条件も確認しておきます。主な試験の対象は、次のとおりです。

- 単一のユーザー、リンク属性を持つグループ、入れ子の OU
- 同じ名前の衝突、別の場所への復元、保護されたアカウント、ドメインをまたぐメンバーシップ
- 単一の DC の復元、隔離したフォレストの回復、SYSVOL の同期

回復の後に確認する項目と、それを確かめる理由を次に整理します。

|確認項目|確かめる理由|
|---|---|
|バックアップの時刻と識別子、OS、ドメイン、DC、書き込み可能か[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）か|回復に使うバックアップが正しいか、復元先と互換性があるかを判断するため|
|tombstoneLifetime と msDS-DeletedObjectLifetime の実際の値|バックアップが有効期間を過ぎていないか、対象を復元できる期間かを判断するため|
|isDeleted・isRecycled、グローバル一意識別子（GUID）・[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）、lastKnownParent|同名の別オブジェクトや、復元できない状態のオブジェクトを見分けるため|
|複製のパートナー、成功の時刻、エラー|オブジェクトを戻した後の、ドメインとフォレストへの行き渡り|
|[Domain Name System](../GLOSSARY.md#term-dns)（DNS）、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）、時刻、[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）、[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）|最初の認証と名前解決が依存するもの|
|DFSR、SYSVOL、NETLOGON、[Group Policy Container](../GLOSSARY.md#term-gpc)（GPC）・[Group Policy Template](../GLOSSARY.md#term-gpt)（GPT）|[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）の基盤を別の系統として確かめる|
|新しいトークンと実際の業務の試験|復元したメンバーシップとアクセス制御リスト（ACL）が実際に反映されているか|
|特権の ACL、GPO、グループ、秘密の管理|侵害を再び持ち込まないための確認|

復元が完了したといえるのは、次をすべて確かめたときです。

- オブジェクトが一覧に戻っている
- 必要なサービスが動いている
- 範囲外の権限が増えていない
- 古い危険な DC とつながっていない
- バックアップと秘密の管理を再開できている
- 原因の対策と手順書の更新まで済んでいる

侵害後は、復旧した DC でログオンと権限を再検証したうえで段階的に本番へ復帰させます（[第66章](66-post-compromise-forest-recovery.md#ch66-dc-redeployment)）。

実機で確かめる：[4.4 誤削除が複製された範囲を確認する](#ch27-observe-recovery-selection)、[4.4.1 誤削除がほかの DC へ複製される様子](#ch27-screen-verify-22-01-section)

さらに詳しく：[3.1 tombstone と削除済みオブジェクトの有効期間](#ch27-deletion-retention)、[3.2 設定値・既定値・上限の一覧](#ch27-reference-values)

<a id="ch27-recycle-bin-enablement" name="ch27-recycle-bin-enablement"></a>

### 2.2 Recycle Bin を有効にする条件と不可逆性

AD Recycle Bin は**既定では無効**で、有効にした後は**無効へ戻せません**。[フォレスト機能レベル](../GLOSSARY.md#term-ffl)は Windows Server 2008 R2 以上が必要です[[1]](#ch27-ref-1)[[2]](#ch27-ref-2)。現在サポートされるフォレスト機能レベル（2016 以上。[第23章 3.2節](23-functional-levels.md#ch23-feature-requirements)）なら、この条件は満たしています。ただし、条件を満たしていても自動では有効にならず、Windows Server 2025 の DC を追加しても有効にはなりません。Recycle Bin はフォレスト全体の任意機能（optional feature）で、有効にしたという記録は構成 NC に書かれ、すべての DC へ複製されます。Active Directory 管理センター（ADAC）の有効化の確認画面にも、すべての DC がこの変更を複製するまで Recycle Bin は完全には機能しないと表示されます[[2]](#ch27-ref-2)。そのため、すべての DC に変更が行き渡るまでを、有効化の作業に含めます。

任意機能を有効にすると、構成 NC の `Recycle Bin Feature`（`FeatureGUID : 766ddcd8-acd0-445e-f3b9-a7f9b6744f2a`、`RequiredForestMode : Windows2008R2Forest`）[[7]](#ch27-ref-7)[[24]](#ch27-ref-24)の `EnabledScopes` に、フォレスト全体を表す `CN=Partitions,CN=Configuration,...` と各 DC の `CN=NTDS Settings,...` の識別名（[DN](../GLOSSARY.md#term-dn)）が記録されます[[24]](#ch27-ref-24)。この `EnabledScopes` は、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）属性では `msDS-EnabledFeatureBL` に対応します。対応するスコープ側のオブジェクトには、順方向属性として `msDS-EnabledFeature`（[第23章 3.1節](23-functional-levels.md#ch23-behavior-version)）が入ります[[25]](#ch27-ref-25)。記録の格納先を[図27-3](#figure-27-recovery-recycle-bin-05)に示します。

<a id="figure-27-recovery-recycle-bin-05" name="figure-27-recovery-recycle-bin-05"></a>

![図27-3 Recycle Bin を有効にした記録の置き場所](../images/27-recovery-recycle-bin-05.png)

**図27-3**　Recycle Bin を有効にした記録の置き場所

[図27-3](#figure-27-recovery-recycle-bin-05)が示すように、管理者が Recycle Bin を有効にすると、構成 NC 内の Recycle Bin Feature にある `EnabledScopes` 属性へ `CN=Partitions,CN=Configuration` と各 DC の `CN=NTDS Settings` が記録され、複製によって各 DC へ伝わります。一度有効にすると無効へは戻せず、また構成 NC の更新がすべての DC へ複製されるまではフォレスト全体で完全には機能しません。

ただし、`EnabledScopes` から分かるのは、任意機能を有効にした範囲と必要なフォレスト機能レベルだけです。すべての DC で複製が成功していることや、目的のオブジェクトが有効期間の中にあって復元できることまでは示しません。そのため、どの DC に問い合わせたか、任意機能の範囲、各 DC での複製の成功を別々に確かめます。削除されたオブジェクトの値を調べるときは、秘密に関わる属性を出力せず、識別と状態の属性（`isDeleted`、`lastKnownParent` など）だけを取得します。

Recycle Bin で復元できるのは、**有効にした後に削除され、まだ復元できる状態と期間の中にある**オブジェクトだけです[[1]](#ch27-ref-1)。有効にする前に削除されて tombstone になったオブジェクトの属性は、後から作り直せません。また、同じ displayName や sAMAccountName でユーザーを作り直しても、新しいオブジェクトには新しいセキュリティ識別子（SID）と [objectGUID](../GLOSSARY.md#term-object-guid) が割り当てられます。既存のアクセス制御リスト（ACL）やグループのメンバーシップは古い SID を指しているので、作り直したユーザーには、元の主体が持っていた権限もグループ所属も引き継がれません。

有効にする操作は取り消せず、フォレスト全体に及ぶため、変更の承認、DB の容量、既存の DC との互換性、バックアップと復元の試験を前提に計画します。フォレスト全体の任意機能の有効化は、[ドメイン名前付けマスター](../GLOSSARY.md#term-domain-naming-master)上で `CN=Partitions` コンテナーに対する `Manage-Optional-Features` 制御アクセス権を要求するため、既定では `Enterprise Admins` のメンバーシップが必要です[[2]](#ch27-ref-2)[[26]](#ch27-ref-26)（単一ドメイン構成の手順書[[1]](#ch27-ref-1)には `Domain Admins` と記載された箇所もありますが、子ドメインの `Domain Admins` では構成 NC を更新できません）。`Enterprise Admins` の権限は必要なときだけ一時的に付与して実行します。

Recycle Bin は、削除したオブジェクトのすべての属性とリンク（`objectSid`、`sidHistory`、現在のパスワードハッシュとパスワード履歴、グループ所属、ACL など[[1]](#ch27-ref-1)[[2]](#ch27-ref-2)）を残します。そのため、フォレストのすべての DC で NTDS.DIT の必要な容量が増え、オブジェクトを削除するたびに増えていきます[[2]](#ch27-ref-2)。

コンピューターオブジェクトの下に子オブジェクトとして保存されている BitLocker 回復パスワード（`msFVE-RecoveryInformation`）は、親のコンピューターだけを復元しても自動では戻らないので、子オブジェクトもあわせて復元します[[2]](#ch27-ref-2)。

削除済みオブジェクトの有効期間を延ばせば復元できる期間は長くなりますが、DB やバックアップの媒体に機密情報が残る期間も長くなります。削除したオブジェクトにも、パスワードに関わる認証の状態や所属の情報が残っています。既定では、`CN=Deleted Objects` コンテナーの内容を読み取れるのは `SYSTEM` と `Administrators` だけです。`Administrators` に許されているのは一覧の表示とプロパティの読み取りで、`SYSTEM` は ACL の読み取りと変更もできます。それ以外の主体に閲覧を許すには、所有権の取得を伴う明示的な権限変更が必要です[[15]](#ch27-ref-15)。閲覧の権限は、必要な主体にだけ与えます。

<a id="ch27-observe-disposable-deleted-objects" name="ch27-observe-disposable-deleted-objects"></a>
<a id="ch27-screen-verify-22-21" name="ch27-screen-verify-22-21"></a>
<a id="ch27-observe-recycle-bin-deleted-objects" name="ch27-observe-recycle-bin-deleted-objects"></a>

#### 2.2.1 Recycle Bin の有効状態と CN=Deleted Objects の表示

`Recycle Bin Feature` の `FeatureGUID` と `EnabledScopes`、および `CN=Deleted Objects` 配下に残っている削除済みオブジェクト（`isDeleted=TRUE`）の一覧は、次のコマンドで表示できます。

```powershell
Get-ADOptionalFeature -Filter 'Name -like "Recycle*"' | Format-List Name, EnabledScopes, FeatureGUID
Get-ADObject -SearchBase 'CN=Deleted Objects,DC=ad,DC=example,DC=com' -IncludeDeletedObjects -Filter 'isDeleted -eq $true' |
    Select-Object -First 6 Name, ObjectClass | Format-Table -AutoSize
```

<a id="ch27-screen-verify-22-12" name="ch27-screen-verify-22-12"></a>

![画面27-1 Recycle Bin Feature 有効状態と CN=Deleted Objects の検索一覧](../images/captures/VERIFY-27-12.png)

**画面27-1**　Recycle Bin Feature 有効状態と CN=Deleted Objects の検索一覧

[画面27-1](#ch27-screen-verify-22-12)では、`FeatureGUID : 766ddcd8-acd0-445e-f3b9-a7f9b6744f2a` の `Recycle Bin Feature` の `EnabledScopes` に、親・子ドメインを含む各 DC の `NTDS Settings` が並びます。`CN=Deleted Objects` の検索結果には、コンテナー自身と、その下にある `DEL:<GUID>` 付きの削除済み `user` や `contact` が並びます。コンテナー自身も `isDeleted=TRUE` を持つ特殊なコンテナーです。

<a id="ch27-observe-deleted-objects-acl" name="ch27-observe-deleted-objects-acl"></a>

#### 2.2.2 CN=Deleted Objects コンテナーの保護されたアクセス許可の表示

`CN=Deleted Objects` コンテナーのセキュリティ記述子は特別な保護状態にあるため、Domain Admins の権限で `dsacls` を直接実行しても読み取りが拒否されます。

```powershell
dsacls 'CN=Deleted Objects,DC=ad,DC=example,DC=com' | Select-Object -First 18
```

<a id="ch27-screen-verify-22-17" name="ch27-screen-verify-22-17"></a>

![画面27-2 dsacls による CN=Deleted Objects コンテナーへの通常読み取り拒否](../images/captures/VERIFY-27-17.png)

**画面27-2**　dsacls による CN=Deleted Objects コンテナーへの通常読み取り拒否

[画面27-2](#ch27-screen-verify-22-17)では、`Insufficient access rights to perform the operation.` と返ります。`CN=Deleted Objects` コンテナーの既定の[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）で、組み込み `Administrators` に許されているのは一覧の表示（`LIST CONTENTS`）とプロパティの読み取り（`READ PROPERTY`）だけです。`SYSTEM` には、`READ PERMISSIONS` と `WRITE PERMISSIONS` を含む権限が許されています。非管理者に削除済みオブジェクトの閲覧を委任する際は、`dsacls "CN=Deleted Objects,<ドメインDN>" /takeownership` で所有権を取得してから最小限の読み取り[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）を与えます[[15]](#ch27-ref-15)。

実機で確かめる：[4.2 Recycle Bin が有効な範囲を確認する](#ch27-observe-recycle-bin-enablement)、[4.2.1 Recycle Bin が無効のときの管理センター](#ch27-screen-verify-22-02-a-section)、[4.2.2 有効化を取り消せないことを示す警告](#ch27-screen-verify-22-02-b-section)、[4.2.3 有効化前後の Get-ADOptionalFeature を確認する](#ch27-screen-verify-22-06-a-section)、[4.8 同じ名前での再作成による別主体化と Recycle Bin 復元時の名前衝突を確認する](#ch27-observe-recreate-conflict)

さらに詳しく：[3.1 tombstone と削除済みオブジェクトの有効期間](#ch27-deletion-retention)、[3.2 設定値・既定値・上限の一覧](#ch27-reference-values)

<a id="ch27-deleted-object-states" name="ch27-deleted-object-states"></a>

### 2.3 削除されたオブジェクトの状態遷移

Recycle Bin が無効のときにオブジェクトを削除すると、多くの属性が取り除かれた tombstone になります。tombstone は、削除が起きたことをほかの DC へ複製で知らせるために、tombstone の有効期間（tombstone lifetime）のあいだ残されます。Recycle Bin が有効なときは、まず属性とリンクをほぼすべて残した削除済みオブジェクト（deleted-object）になり、削除済みオブジェクトの有効期間（deleted-object lifetime）が過ぎると、属性を取り除かれた recycled オブジェクトになります。recycled オブジェクトは tombstone と同じように扱われ、さらに tombstone lifetime のあいだ残ってから、ガベージコレクションで DB から取り除かれます[[2]](#ch27-ref-2)[[3]](#ch27-ref-3)[[14]](#ch27-ref-14)。そのため、Recycle Bin が有効な場合に削除したオブジェクトが DB に残る期間は、2つの有効期間を足した長さになります[[15]](#ch27-ref-15)。deleted オブジェクトと recycled オブジェクトはいずれも `CN=Deleted Objects` コンテナー内で `isDeleted` が `TRUE` のまま残ります。ADAC の `Deleted Objects` と `Get-ADObject -IncludeDeletedObjects` が表示するのは deleted の段階までで、recycled のオブジェクトは表示されません。Recycle Bin で元に戻せるのも、`isRecycled` が未設定の deleted の段階だけです[[2]](#ch27-ref-2)[[23]](#ch27-ref-23)。

削除済みオブジェクトをもう一度削除した場合も、`isRecycled` が True の recycled オブジェクトになります（[画面27-13](#ch27-screen-verify-22-03)）。また、Recycle Bin を有効にした時点ですでに存在していた tombstone も、有効化に伴ってすべて `isRecycled` が True の recycled オブジェクトへ変換され、tombstone と同じように扱われます[[14]](#ch27-ref-14)[[24]](#ch27-ref-24)。一方、Recycle Bin が無効なフォレストの tombstone には `isRecycled` が設定されず `isDeleted` だけが True になるため、あるオブジェクトを完全復元できるかどうかは、フォレストで Recycle Bin が有効か、`isRecycled` が未設定か、属性が残っているかを合わせて判断します。

削除にかかわる状態ごとに、見分ける手がかりと、回復の上での意味を次に整理します。

|状態|代表的な識別|回復上の意味|
|---|---|---|
|Live|通常の DN と属性|通常操作の対象|
|Deleted（Recycle Bin 有効後）|`isDeleted` が True、Deleted Objects コンテナーの下、元の親の情報（`lastKnownParent`）|リンク属性と非リンク属性の値を残す、復元できる期間|
|Recycled|`isRecycled` が True、属性が取り除かれている|Recycle Bin で完全に復元する対象ではない|
|Removed|ガベージコレクションの後|ディレクトリ上から回復できない|
|Tombstone（Recycle Bin が無効のときの削除）|削除を複製するための、属性を減らしたオブジェクト|tombstone からの復活では、属性とリンクは完全には戻らない|

Recycle Bin が有効なフォレストで削除した直後の削除済みオブジェクト（`isDeleted = TRUE` かつ `isRecycled` が未設定）には、`lastKnownParent`、`msDS-LastKnownRDN`、`objectSid` に加えて `department` などの一般属性やリンク属性も残ります。一方、削除済みオブジェクトの有効期間が過ぎるか、削除済みオブジェクトに対してもう一度 `Remove-ADObject` を実行すると、`isRecycled = TRUE` の recycled オブジェクトへ移り、レプリケーション追跡に必要な最小限の属性（`objectSid`、`lastKnownParent`、`msDS-LastKnownRDN` など）を残して大半の属性が取り除かれます[[14]](#ch27-ref-14)。Recycle Bin を有効にする前に削除された tombstone も同様に属性が取り除かれた状態にあるため、後から Recycle Bin を有効にしても完全復元の対象にはなりません[[1]](#ch27-ref-1)。ここまでの状態の移り変わりを[図27-4](#figure-27-recovery-recycle-bin-01)に示します。

<a id="figure-27-recovery-recycle-bin-01" name="figure-27-recovery-recycle-bin-01"></a>

![図27-4 Recycle Bin 有効後の状態遷移](../images/27-recovery-recycle-bin-01.png)

**図27-4**　Recycle Bin 有効後の状態遷移

[図27-4](#figure-27-recovery-recycle-bin-01)にある状態遷移では、Recycle Bin を有効にした後に削除されたオブジェクトは Live から Deleted へ移り、削除済みオブジェクトの有効期間を過ぎると Recycled へ、さらにガベージコレクションを経て Removed へと遷移します。全属性を保ったまま Live へ復元できるのは Deleted の期間だけであり、有効化前に削除された Tombstone は Recycled と同じ扱いになるため、後から有効化しても完全復元の対象には入りません。なお、Recycle Bin による復元はオブジェクトを Live へ戻す新しいディレクトリ変更として記録・複製される処理であり、フォレストの時刻や複製状態を過去へ巻き戻すものではありません。

削除されたオブジェクトを調べるときは、`isDeleted`、`isRecycled`、`objectGUID`、`lastKnownParent`、元の[相対識別名](../GLOSSARY.md#term-rdn)（RDN）（`msDS-LastKnownRDN`）、削除や変更の時刻を合わせて見ます。名前だけで探すと、以前に削除された同じ名前のオブジェクトや、別の OU にあった同名のオブジェクトも一緒に見つかるからです（[画面27-15a](#ch27-screen-verify-22-05-a)）。`lastKnownParent` で元の親を特定したら、その親が今も存在するか、復元先に同じ名前のオブジェクトがないかを確かめます。

元の親 OU なども一緒に削除されている場合は、子オブジェクトをいきなり戻すのではなく、最上位の親コンテナーから順に別操作で復元します（[4.7節](#ch27-object-restore-checks)）。また、ADAC の `Deleted Objects` 画面が扱えるのはドメイン NC に限られ、既定の表示上限も 20,000件であるため、構成 NC やアプリケーション NC のオブジェクトや大量の削除済みオブジェクトを扱うときは PowerShell（`Get-ADObject -IncludeDeletedObjects` と `Restore-ADObject`）を使います[[2]](#ch27-ref-2)。

実機で確かめる：[4.5 削除されたオブジェクトの状態を属性で確認する](#ch27-observe-deleted-object-states)、[4.5.1 削除済みオブジェクトともう一度削除した recycled オブジェクトの属性](#ch27-screen-verify-22-03-section)、[4.7 Recycle Bin の復元対象と親の状態を確認する](#ch27-object-restore-checks)、[4.7.1 復元に必要な権限と同じ NC という制約](#ch27-object-restore-checks-d8702cb)、[4.7.2 誤削除防止（ProtectedFromAccidentalDeletion）の ON / OFF で変わる削除の挙動](#ch27-observe-protected-deletion)

さらに詳しく：[3.1 tombstone と削除済みオブジェクトの有効期間](#ch27-deletion-retention)、[3.2 設定値・既定値・上限の一覧](#ch27-reference-values)

<a id="ch27-link-recovery" name="ch27-link-recovery"></a>

### 2.4 リンク属性の保持とグループメンバーシップ

所属は、グループの `member`（前方リンク）に保存されています。ユーザーの `memberOf` は、その `member` から求められるバックリンクなので、所属を戻すには、グループ側の `member` の値が戻る必要があります（リンク属性。[第11章 2.6節](11-replication-model.md#ch11-lvr)）。別のドメインのグループのメンバーシップも同じです。Recycle Bin を有効にした後の削除では、リンク属性（linked）と非リンク属性（nonlinked）の値がすべて保持されるので、復元すると、ドメインをまたぐものも含めて、削除の直前のグループメンバーシップとそれに伴うアクセス権が戻ります[[1]](#ch27-ref-1)。削除と復元に伴うリンク属性の動きを[図27-5](#figure-27-recovery-recycle-bin-06)に示します。

<a id="figure-27-recovery-recycle-bin-06" name="figure-27-recovery-recycle-bin-06"></a>

![図27-5 リンク属性は削除と復元でどう動くか](../images/27-recovery-recycle-bin-06.png)

**図27-5**　リンク属性は削除と復元でどう動くか

[図27-5](#figure-27-recovery-recycle-bin-06)のように、ユーザーを削除するとグループ側の `member` からは見えなくなりますが、Recycle Bin 有効後の削除であれば削除済みオブジェクト側に `memberOf` や SID、ObjectGUID の情報が保持されます。そのため、対象を復元するとグループ側の `member` とユーザー側の `memberOf` の対応も削除前の状態へ戻ります。

復元で戻るのは、ディレクトリの中の情報です。外部の業務 DB、Exchange などの製品のデータ、証明書、共有フォルダー、クラウドとの同期、アプリケーションの内部のロールは、それぞれ別の回復と同期の条件を持ちます。ディレクトリのユーザーを復元しても、外部のアプリケーションが削除のイベントを処理して独自のデータを消していれば、別の復旧が必要になります。

グループとメンバーを同時に削除した場合は、どれをどの順序で戻すかを考える必要があります。リンクの値が残っていても、リンクの相手がまだ削除済みのままだったり、親が存在しなかったり、別のドメインとの複製が終わっていなかったりすれば、所属はすぐには元に戻りません。また、ユーザーの[アクセストークン](../GLOSSARY.md#term-access-token)はログオンのときに作られるので、所属が戻っても、すでにログオンしているセッションには反映されません（[第37章 2.4節](37-access-tokens.md#ch37-logon-token)）。最後に、グループのメンバーシップ、ユーザーの SID と GUID、複製の状態を確かめ、改めてログオンして作った新しいトークンで動作を試します。

<a id="ch27-observe-member-linkid-schema" name="ch27-observe-member-linkid-schema"></a>

#### 2.4.1 member 属性の linkID と systemFlags の表示

スキーマ NC 上では、`member` 属性は偶数の `linkID`（前方リンク）として定義されており、対応する奇数 `3` の `memberOf` がバックリンクになります。実際の定義は次のコマンドで表示できます。

```powershell
Get-ADObject -SearchBase (Get-ADRootDSE).schemaNamingContext -LDAPFilter '(lDAPDisplayName=member)' `
    -Properties lDAPDisplayName, linkID, systemFlags |
    Format-List Name, lDAPDisplayName, linkID, systemFlags
```

<a id="ch27-screen-verify-22-14" name="ch27-screen-verify-22-14"></a>

![画面27-3 スキーマ NC における member 属性の linkID（2）と systemFlags 定義](../images/captures/VERIFY-27-14.png)

**画面27-3**　スキーマ NC における member 属性の linkID（2）と systemFlags 定義

[画面27-3](#ch27-screen-verify-22-14)では、`member` 属性が `linkID : 2`（前方リンク）および `systemFlags : 18`（基本スキーマ `0x10`＋GC の[部分属性セット](../GLOSSARY.md#term-pas)の複製対象 `0x2`）として定義されています。このスキーマ定義自体はリンク構造を表すものであり、削除時にリンク値を消さずに非アクティブ状態で残すかどうかはフォレストの `Recycle Bin Feature` が有効かどうかで決まります。

実機で確かめる：[4.6 復元前後の SID とグループ所属を確認する](#ch27-observe-link-recovery)、[4.6.1 削除前・削除中・復元後の SID と memberOf の比較](#ch27-screen-verify-22-04-a-section)、[4.9 グループとメンバーを両方削除した後に復元してメンバーリンクが戻ることを確認する](#ch27-observe-restore-group-and-member)

さらに詳しく：[3.2 設定値・既定値・上限の一覧](#ch27-reference-values)、[第11章 2.6節](11-replication-model.md#ch11-lvr)

<a id="ch27-system-state-backup" name="ch27-system-state-backup"></a>

### 2.5 System State とフルサーバーバックアップ

Recycle Bin は正常なフォレストの中で削除を取り消す仕組みなので、Recycle Bin を有効にしていなかった場合や、DC そのものが壊れた場合には、バックアップが回復の出発点になります。System State のバックアップは、AD DS の DB を含む OS の状態を、互いに整合した形で取得して回復するための仕組みであり、NTDS.DIT というファイル1つのコピーではありません。DC のバックアップでは、ディレクトリ、関係する OS の状態、SYSVOL、バックアップの方式、復元先との互換性をまとめて考えます。VM のディスクのコピーやスナップショットを、System State のバックアップと同じものとして扱ってはなりません（[第26章 2.6節](26-virtualized-domain-controllers.md#ch26-protection-limits)）[[4]](#ch27-ref-4)[[6]](#ch27-ref-6)。

オンラインの DC で System State をバックアップする際は、AD DS の DB を処理する `NTDS` ライターのほか、SYSVOL を複製する `DFS Replication service writer`、`Registry Writer`、`System Writer` などの VSS ライターが連携して静止点を取ります。また、バックアップが完了するたびに各 NC ルートの `dSASignature` 属性が更新されてほかの DC へ複製されるため、`repadmin /showbackup` で各 NC の最終バックアップ時刻を確認できます。既定では tombstone の有効期間の半分を超えてバックアップされていない NC があるとイベント `2089` が記録されます[[13]](#ch27-ref-13)。過去の属性値やグループ所属だけを確認したい場合は、`ntdsutil snapshot` で取得した VSS スナップショットやバックアップから [`ntds.dit`](../GLOSSARY.md#term-ntds-dit) を取り出し、`dsamain.exe`（Active Directory データベースマウントツール）で別ポート（例：`:51389`）に読み取り専用でマウントする方法もあります。DC を DSRM へ入れずに稼働中の状態と比較・抽出できます[[21]](#ch27-ref-21)。

各ドメインで少なくとも2台の書き込み可能な DC を定期的にバックアップし、複数の回復点から選べるようにしておきます[[4]](#ch27-ref-4)。Windows Server 2025 で [32KB データベースページ](../GLOSSARY.md#term-32kb-pages)の任意機能を有効化したフォレストでは、有効化前に取得した 8KB 形式のバックアップは通常の DC 復元に使えません。そのため、Windows Server 2025 以降の DC で取得した 32KB 形式のバックアップから復元します（[第4章 2.4節](04-database-32k-pages.md#ch04-irreversibility-and-recovery)）。読み取り専用ドメインコントローラー（RODC）のバックアップから書き込み可能な DC を復元することはできません[[4]](#ch27-ref-4)。回復に使えるバックアップとは、ジョブが成功したというだけでなく、媒体を読めること、暗号化の鍵があること、正しい OS とハードウェアの条件で復元できること、有効期間の中にあること、安全な時点のものであること、の条件をすべて満たすものです。

System State のバックアップを、新しくインストールした Windows Server へ復元することは、同じハードウェアでも新しいハードウェアでもサポートされていません。別のサーバーへの復元も勧められていません[[4]](#ch27-ref-4)。別のハードウェア（または新しい仮想マシン）へ AD を戻す必要がある場合に備えて、`wbadmin start backup -allCritical`（System State を含むベアメタル回復対応のフルサーバーバックアップ）を取得しておきます[[4]](#ch27-ref-4)[[20]](#ch27-ref-20)。回復の方法は2つあります。Windows 回復環境（WinRE）からフルサーバー復元を進める方法と、既存 OS 上で System State だけを復元する方法です。後者では、必ず DC を DSRM で起動してから `wbadmin start systemstaterecovery` を実行します[[4]](#ch27-ref-4)[[16]](#ch27-ref-16)。

DSRM の資格情報、ドメインの Administrator の回復に必要な資格情報、バックアップの暗号化の鍵、媒体、署名や検証の結果は、AD がすべて止まっていても取り出せるように保管します。フォレストの回復には各ドメインの Domain Admins のアカウントのパスワードと、DSRM のパスワードが必要です[[4]](#ch27-ref-4)。DSRM のパスワードを取り出す手段が AD の中にしかないと、最初の DC を起動するために AD が必要になるという循環が起きます。[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（Windows LAPS）で DSRM のパスワードを管理する場合も、AD 全体が停止した状態で履歴やバックアップから復号して取り出せる手順を別に用意しておきます（[第61章 2.4節](61-windows-laps.md#ch61-dsrm-recovery)）。

DSRM では AD DS（`NTDS` サービス）が停止した状態で起動するため、ドメインアカウントによる認証は使えず、DC ローカルのセキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）レジストリにある DSRM Administrator とそのパスワードでサインインします[[16]](#ch27-ref-16)。通常起動から DSRM へ切り替えるときは `bcdedit /set safeboot dsrepair` を設定して再起動し、復元作業が終わったら `bcdedit /deletevalue safeboot` で指定を消して通常モードへ戻します。2つのモードの違いを[図27-6](#figure-27-recovery-recycle-bin-10)に示します。

<a id="figure-27-recovery-recycle-bin-10" name="figure-27-recovery-recycle-bin-10"></a>

![図27-6 通常のモードと DSRM の違い](../images/27-recovery-recycle-bin-10.png)

**図27-6**　通常のモードと DSRM の違い

[図27-6](#figure-27-recovery-recycle-bin-10)のとおり、通常モードと DSRM ではサービス状態と認証先が明確に分かれます。通常モードでは NTDS が稼働し、ドメインのアカウントでディレクトリに対してサインインするのに対し、DSRM では NTDS を停止した状態で起動し、ローカルの SAM レジストリに保存された DSRM 管理者アカウントでサインインします。起動設定に `safeboot` を指定して DSRM へ切り替え、復元が終わったらその指定を削除して通常モードへ戻します。

実機で確かめる：[4.3 バックアップの記録と通常モードの NTDS の状態を確認する](#ch27-observe-system-state-backup)、[4.3.1 System State を構成する VSS ライター（前半）](#ch27-screen-verify-22-08-a-section)、[4.3.2 System State を構成する VSS ライター（後半と NTDS）](#ch27-screen-verify-22-08-b-section)、[4.3.3 バックアップのバージョンと NC ごとのバックアップ時刻](#ch27-screen-verify-22-08-c-section)、[4.3.4 通常モードでは NTDS が動いている](#ch27-screen-verify-22-09-a-section)、[4.10.1 DSRM では NTDS が止まっている](#ch27-screen-verify-22-09-b-section)、[4.10.2 DSRM のデスクトップ](#ch27-screen-verify-22-09-c-section)

さらに詳しく：[3.1 tombstone と削除済みオブジェクトの有効期間](#ch27-deletion-retention)、[3.2 設定値・既定値・上限の一覧](#ch27-reference-values)

<a id="ch27-restore-authority" name="ch27-restore-authority"></a>

### 2.6 Non-Authoritative Restore と Authoritative Restore

前節の System State のバックアップを戻す方法は、戻した DC をほかの DC とどう同期させるかによって、Non-Authoritative Restore と Authoritative Restore に分かれます。Non-Authoritative Restore は、バックアップから戻した DC のデータをほかの正常な DC との複製で最新状態へ追いつかせる方式です。バックアップの後にほかの DC で行われた変更も複製で戻ってくるため、1台の DC の故障からの回復に適しています。しかし、誤削除がすでにすべての DC へ複製されていれば、その削除も復元した DC へ複製で届き、戻したオブジェクトは再び削除されます。古いコピーを戻しただけでは、誤って削除したオブジェクトを取り戻せません。

Authoritative Restore では、戻したいオブジェクトやサブツリーの複製メタデータのバージョンを大きく引き上げて、ほかの DC が持つ削除や変更より新しいものとして扱わせ、ほかの DC へ複製で広げます[[12]](#ch27-ref-12)。Authoritative Restore は、対象を絞り、バックアップの状態、戻すべきリンク、ほかのドメインのグループメンバーシップ、バックアップの後に行われた正しい更新、名前の衝突を確かめてから実行します。対象を広く取るほど、バックアップの後の正しい変更まで古い値で上書きするため[[12]](#ch27-ref-12)、ディレクトリ全体の押し戻しには使いません。Non-Authoritative Restore と Authoritative Restore で変更が複製される向きの違いを[図27-7](#figure-27-recovery-recycle-bin-11)で比較します。

<a id="figure-27-recovery-recycle-bin-11" name="figure-27-recovery-recycle-bin-11"></a>

![図27-7 Non-Authoritative と Authoritative の違い](../images/27-recovery-recycle-bin-11.png)

**図27-7**　Non-Authoritative と Authoritative の違い

[図27-7](#figure-27-recovery-recycle-bin-11)から分かるとおり、Non-Authoritative Restore ではほかの DC が持つ削除情報が戻した DC へ複製されるため、バックアップから戻したオブジェクトは再び削除されます。これに対して Authoritative Restore では戻した DC 上で対象のバージョンを引き上げるため、対象が削除より新しい変更として扱われほかの DC へ広がります。意図しない上書きを防ぐため Authoritative Restore は対象を絞って実行します。具体的な作業の流れを[図27-8](#figure-27-recovery-recycle-bin-12)に示します。

<a id="figure-27-recovery-recycle-bin-12" name="figure-27-recovery-recycle-bin-12"></a>

![図27-8 Authoritative Restore の手順](../images/27-recovery-recycle-bin-12.png)

**図27-8**　Authoritative Restore の手順

[図27-8](#figure-27-recovery-recycle-bin-12)の流れでは、手順1 と2 を DSRM で起動した状態で行い、手順3〜5 は通常モードで起動してから行います。

1. DSRM で、`wbadmin start systemstaterecovery` により System State をバックアップの時点に戻します[[12]](#ch27-ref-12)。通常起動する前に、手順2 へ進みます。
2. DSRM のまま、`ntdsutil` の `authoritative restore`（`restore object <DN>` または `restore subtree <DN>`）を実行します。対象の属性バージョン番号が引き上げられ（加算の既定値は `100,000` です。`ntdsutil` のリファレンスは、この値にバックアップからの経過日数を掛けた分だけ増えると記載し[[27]](#ch27-ref-27)、KB の手順は既定値 100000 とだけ記載しています[[12]](#ch27-ref-12)）、復元オブジェクト一覧（`ar_<日時>_objects.txt`）と、同一ドメイン内のグループバックリンクを戻す LDAP Data Interchange Format（LDIF）ファイル（`ar_<日時>_links_<ドメイン名>.ldf`）が作業フォルダーに出力されます[[12]](#ch27-ref-12)[[27]](#ch27-ref-27)。
3. 通常モードで起動し、新しい `invocationId` を得た復元 DC から、バージョンを引き上げた対象をほかの DC へ複製します[[12]](#ch27-ref-12)。
4. `ldifde -i -k -f` により、リンク LDIF を適用します[[12]](#ch27-ref-12)。
5. ユーザー・メンバーシップ・複製の状態を確認します[[12]](#ch27-ref-12)。

Recycle Bin が有効なフォレストで削除済みオブジェクトの有効期間内にある誤削除であれば、DC を DSRM に入れてバックアップを戻す Authoritative Restore よりも、オンラインのまま対象だけを戻せる Recycle Bin を優先してください。Authoritative Restore が必要になるのは、Recycle Bin 無効時、削除済みオブジェクトが recycled 状態へ進んだ後、または削除以外の広範な属性変更をバックアップ時点へ押し戻す必要がある場合です。

実機で確かめる：[4.11 Authoritative Restore の前後を複製メタデータで確認する](#ch27-observe-restore-authority)、[4.11.1 削除する前のユーザーと複製メタデータ](#ch27-screen-verify-22-07-a-section)、[4.11.2 削除した後の削除済みオブジェクト](#ch27-screen-verify-22-07-b-section)、[4.11.3 Authoritative Restore の後の複製メタデータ](#ch27-screen-verify-22-07-c-section)、[4.11.4 ldifde で Sales Team のメンバーシップを戻す](#ch27-screen-verify-22-07-d-section)、[4.11.5 Authoritative Restore の後のユーザー、invocation ID、複製の状態](#ch27-screen-verify-22-07-e-section)

さらに詳しく：[3.2 設定値・既定値・上限の一覧](#ch27-reference-values)、[第11章 2.5節](11-replication-model.md#ch11-conflict)

<a id="ch27-forest-recovery" name="ch27-forest-recovery"></a>

### 2.7 フォレストの回復

フォレストの回復では、各ドメインの信頼できるバックアップから少なくとも1台の DC を戻し、フォレストルートドメインから順に基盤を作り直します。回復した各ドメインは最後の信頼できるバックアップの時点の状態に戻るので、その後に追加したユーザーやコンピューター、既存のオブジェクトへの変更、構成やスキーマの変更は失われます[[4]](#ch27-ref-4)。どの時点までのデータの損失を許すか、つまり目標復旧時点（RPO）を、回復点を選ぶ前に評価しておきます。ドメインを1つだけ戻して、侵害されたままの別のドメインとつなぐ設計では、フォレスト全体の信頼を取り戻せません。隔離した回復用ネットワークで基盤を再構築する構成を[図27-9](#figure-27-recovery-recycle-bin-02)に示します。

<a id="figure-27-recovery-recycle-bin-02" name="figure-27-recovery-recycle-bin-02"></a>

![図27-9 隔離した回復用ネットワークと2つの系統](../images/27-recovery-recycle-bin-02.png)

**図27-9**　隔離した回復用ネットワークと2つの系統

[図27-9](#figure-27-recovery-recycle-bin-02)のとおり、フォレストの回復では信頼できるバックアップから隔離ネットワーク上に回復用の DC を立て、そこから NTDS（[ディレクトリ複製](../GLOSSARY.md#term-ad-replication)）と SYSVOL（DFSR 同期）をそれぞれ別系統として広げていきます。汚染や不整合のおそれがある古い DC は停止して隔離し、回復用ネットワークへ接続しないでください。また、NTDS の復旧を確認しても、SYSVOL や資格情報まで安全になったとは限らないため個別に検証します。

フォレストの回復には公式の回復ガイドと環境ごとの手順書に従い、厳密な順序で進めます。すべての DC をスナップショットから一斉に戻す処理は、この手順の代わりにはなりません（[第26章 2.6節](26-virtualized-domain-controllers.md#ch26-protection-limits)）。

フォレスト回復でたどる主な工程の順序を[図27-10](#figure-27-recovery-recycle-bin-13)に示します。

<a id="figure-27-recovery-recycle-bin-13" name="figure-27-recovery-recycle-bin-13"></a>

![図27-10 フォレスト回復の主な工程](../images/27-recovery-recycle-bin-13.png)

**図27-10**　フォレスト回復の主な工程

[図27-10](#figure-27-recovery-recycle-bin-13)のとおり、フォレストの回復は事故宣言と隔離、回復点の選択から始まり、ルートドメイン最初の DC の復元、DNS・時刻・ログオンと FSMO の再確立、他ドメインの回復、古い DC メタデータの削除、秘密のリセット、追加 DC の再構築を経て業務接続の再開に至ります。Microsoft は、フォレストの回復手順を一連のページにまとめています[[29]](#ch27-ref-29)。

侵害が原因の場合は、バックアップに含まれる悪意のある ACL、グループポリシーオブジェクト（GPO）、サービス、グループメンバーシップ、証明書、認証のマッピング、同期の設定も調べます。侵害からのフォレスト回復では、キー配布サービス（KDS）ルートキー、グループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）（[第35章](35-managed-service-accounts.md#ch35-gmsa-password-and-hosts)）、`krbtgt`、信頼ドメインオブジェクト（Trusted Domain Object、TDO）、およびコンピューターの秘密をリセットします（[第66章 2.7節](66-post-compromise-forest-recovery.md#ch66-credential-rotation)）[[4]](#ch27-ref-4)。鍵をリセットしても、すでに読み出されたデータや、攻撃者が作った管理用の権限・経路は消えません。

古い書き込み可能な DC を停止・隔離できないと、意図しない複製で危険な状態が回復したフォレストへ戻ってくるおそれがあります。できる限り書き込み可能な DC をオフラインにして、複製が起きないようにします[[4]](#ch27-ref-4)。RODC はほかの DC へ変更を送らないので、書き込み可能な DC ほどの危険はありません。ただし、RODC は、すべての書き込み可能な DC を回復した後に作り直す必要があります[[4]](#ch27-ref-4)。RODC にキャッシュされていた資格情報が侵害されているおそれがある場合は、それらのパスワードもリセットします。

System State 以外の手段で戻した DC では、回復前の相対識別子（RID）を再利用しないように、その DC の手元の範囲を `invalidateRidPool` で無効にします（System State を復元したときは自動で無効化されます。手順は[2.7.4節](#ch27-forest-recovery-seize-cleanup)、イベント 16654 の読み方は[第14章の RID の説明](14-operations-masters.md#ch14-functional-level-recovery-5674560)）[[19]](#ch27-ref-19)。これはドメイン全体の未割り当て範囲を引き上げる工程とは別です[[22]](#ch27-ref-22)。

<a id="ch27-forest-recovery-c4379c2" name="ch27-forest-recovery-c4379c2"></a>

#### 2.7.1 隔離した回復用ネットワークで必要な通信

隔離した回復用のネットワークでも、DNS（TCP/UDP 53）、[Kerberos](../GLOSSARY.md#term-kerberos)（TCP/UDP 88）、LDAP（TCP 389）と Connectionless LDAP（CLDAP、UDP 389）の通信が必要です[[8]](#ch27-ref-8)。あわせて、Server Message Block（SMB）の TCP 445 と、リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）の[エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)（TCP 135）および動的ポート範囲も通します。PowerShell 管理モジュールを使う場合は、[Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）の TCP 9389 も通るようにします[[8]](#ch27-ref-8)。ディレクトリの複製、SYSVOL の DFSR、管理ツール、クライアントのログオンは、それぞれ別の通信を使うので、用途ごとに必要な経路を確かめます。DFSR は動的 RPC ポートを使うため、古い資料にある5722番ポートの固定を前提にせず、現在の待ち受けポートを確かめます。

隔離とは、信頼できる回復の構成要素の間だけで必要な通信を通し、危険な古い本番の DC とはつながらないようにすることであり、すべてのポートを閉じることではありません。DNS が誤って古い本番の DC を返す、仮想スイッチが本番のネットワークにブリッジされている、バックアップの管理インターフェイスを侵害されたネットワークから操作できる、といった経路がないかを確かめます。回復点を選ぶ段階から、媒体、コンソール、管理用の資格情報を保護します。

<a id="ch27-forest-recovery-base" name="ch27-forest-recovery-base"></a>

#### 2.7.2 復元先の基盤と、復元に使うバックアップの確認

復元を始める前に、復元先の基盤と管理端末が障害や侵害から独立していること、および復元に使うバックアップが信頼できる時点のもので、復元先の OS でサポートされる形式であることを確かめます。

復元先の仮想化ホスト、ストレージ、管理端末、OS のインストール メディアは、影響を受けた環境から切り離された安全な基盤にします。侵害からの回復の場合は、既存のインストール メディア、ISO、OS イメージを使いません。侵害やすり替えの可能性があるためです。Microsoft の公式のページなどから新たに取得してハッシュを確かめたメディアを用意します（クリーン ソース原則：[第60章 2.2節](60-privileged-access.md#ch60-trusted-admin-workstations)）[[30]](#ch27-ref-30)[[31]](#ch27-ref-31)。侵害されたハイパーバイザー上で DC を復元すると、新しく作った `krbtgt` の鍵も仮想ディスクやメモリーから再び抜き取られます。

隔離は、物理サーバーではネットワーク ケーブルを外し、仮想マシンでは仮想ネットワーク アダプターを外すか隔離ネットワークへ接続して実現します[[4]](#ch27-ref-4)。本番に残る古い DC が1台でも通信できると、名前解決・複製・操作マスターの競合が起きて、汚染されたデータや古い状態が流れ込みます。隔離ネットワークの内側で通す通信は[2.7.1節](#ch27-forest-recovery-c4379c2)のとおりです。最初に復元する DC には、IP アドレスを変えずに隔離した仮想ネットワークへ接続できる仮想化 DC が望ましいとされます。物理 DC を移して IP アドレスが変わると DNS レコードが不整合になり、GC が使えない間は[セキュリティで保護された動的更新](../GLOSSARY.md#term-secure-dynamic-update)も失敗するためです[[32]](#ch27-ref-32)[[36]](#ch27-ref-36)。

バックアップの形式と有効期間の条件は[2.5節](#ch27-system-state-backup)と[3.1節](#ch27-deletion-retention)のとおりです。新規インストールした Windows Server に System State だけを戻す復元はサポート対象外のため、新しい OS インスタンスへ復元する場合は、信頼できる時点のフルサーバーバックアップから回復します（[2.5節](#ch27-system-state-backup)）[[4]](#ch27-ref-4)。侵害からの回復の場合は、さらに次の点を確かめます。

> [!WARNING]
> 侵害後のベアメタル回復（BMR）用バックアップや仮想マシン全体のイメージには、ディレクトリの不正な変更だけでなく、OS のドライバー、サービス、レジストリの改変も含まれ得ます。復元できることと、安全に本番へ戻せることは別です。

- 侵害の疑いがあるバックアップは、本番復帰の根拠にできません。隔離環境のまま設定とログを調べ、必要に応じて `dsamain.exe` でバックアップ内の `ntds.dit` をオフライン参照して、復元点を選びます（[2.5節](#ch27-system-state-backup)）[[21]](#ch27-ref-21)。

実機で確かめる：バックアップのバージョン一覧と NC ごとのバックアップ時刻は[4.3.3節](#ch27-screen-verify-22-08-c-section)で確認できます。

<a id="ch27-forest-recovery-first-dc" name="ch27-forest-recovery-first-dc"></a>

#### 2.7.3 復元する DC の選び方と Non-Authoritative Restore

各ドメインで復元するのは、書き込み可能な DC 1台だけです[[32]](#ch27-ref-32)。復元した1台で必要な整理を終えてから、ほかの DC を新しくインストールするか、仮想 DC のクローンで追加します。バックアップから戻さなかった DC のメタデータは削除されるため、その DC の既存のバックアップは再利用できません[[33]](#ch27-ref-33)。

復元する1台は、次の条件に当てはまるものを優先して選びます[[4]](#ch27-ref-4)。

- [VM-Generation ID](../GLOSSARY.md#term-vm-generation-id) に対応したハイパーバイザー上の仮想 DC（後で複製元として利用できる）
- 隔離しやすい場所にある DC
- 信頼できるフルサーバーバックアップがある DC
- フォレストとドメインのゾーンを持つ DNS サーバーの DC
- GC の DC

ただし、BitLocker ネットワーク ロック解除を唯一のキー保護機能にしている DC（`HKLM\Software\Policies\Microsoft\SystemCertificates\FVE_NKP` に証明書があるかで確認できる）は、起動時のロック解除に AD と [Windows Deployment Services](../GLOSSARY.md#term-wds)（WDS）を要するため、最初の復元 DC には選べません[[4]](#ch27-ref-4)。GC でない DC を最初に復元した場合は、RID 500の既定の `Administrator` でサインインするか、`HKLM\SYSTEM\CurrentControlSet\Control\Lsa\IgnoreGCFailures`（`REG_DWORD`、既定 `0`）を一時的に `1` にして GC 照会なしのログオンを許可します[[4]](#ch27-ref-4)。RODC は書き込み可能なディレクトリを持たないため、回復の起点に使えません。

複数ドメインのフォレストでは、フォレストルートドメインの DC を最初に復元し、親ドメインを子ドメインより先に回復します。ルートドメインには Schema Admins と Enterprise Admins、および複製に使う CNAME レコードを含む DNS ゾーンがあるためです[[32]](#ch27-ref-32)。

各ドメインの最初の DC では、AD DS は Non-Authoritative Restore（[2.6節](#ch27-restore-authority)）で戻し、SYSVOL は権限のある（primary）復元で初期化するとされています[[32]](#ch27-ref-32)。これは SYSVOL の複製を新しい状態から始め直す操作であり、AD オブジェクトの Authoritative Restore ではありません。Windows Server Backup では、DSRM で `wbadmin start systemstaterecovery` に `-authsysvol` を付けて、復元した DC の SYSVOL を権限のあるものにする方法があります（[2.8節](#ch27-dfsr-recovery)）[[5]](#ch27-ref-5)。ただし、同じ手順の警告は、SYSVOL の権限のある（primary）復元を行うのはフォレストルートドメインで最初に復元する DC だけとしており、各ドメインの最初の DC とする記述と食い違っています[[32]](#ch27-ref-32)。どのドメインのどの DC で行うかは回復計画で決め、同じ引数を全 DC に一律適用しないでください。

復元後に再起動し、DC が正常に起動して、ディレクトリのデータが読めることを確認します。復元した DC が操作マスターを持っていた場合は、初期同期の待機を避けるため、`HKLM\System\CurrentControlSet\Services\NTDS\Parameters` の `Repl Perform Initial Synchronizations` を一時的に `0` にします。回復後は `1` へ戻します（[第14章 2.8.2節](14-operations-masters.md#ch14-transfer-seizure-5b49e5c)）[[32]](#ch27-ref-32)。

実機で確かめる：[4.12 フォレスト回復の確認：最初の DC の復元後に役割と複製の状態を確認する](#ch27-observe-first-dc-restore)

<a id="ch27-forest-recovery-seize-cleanup" name="ch27-forest-recovery-seize-cleanup"></a>

#### 2.7.4 役割の強制転送、メタデータの削除、RID の引き上げ

復元直後の DC には、ほかの DC の `NTDS Settings` や DNS レコードが残ります。バックアップ後に発行された RID を持つアカウントの権限も、ACL に残っていることがあります。復元した直後と整えた後の違いを[図27-11](#figure-27-recovery-recycle-bin-16)に示します。

<a id="figure-27-recovery-recycle-bin-16" name="figure-27-recovery-recycle-bin-16"></a>

![図27-11 復元した直後と整えた後の DC の状態](../images/27-recovery-recycle-bin-16.png)

**図27-11**　復元した直後と整えた後の DC の状態

[図27-11](#figure-27-recovery-recycle-bin-16)の整えた後の状態へ移るため、次の順序で整理します[[32]](#ch27-ref-32)（内部機構は[第14章 3.1.3節](14-operations-masters.md#ch14-functional-level-recovery-5674560)）。

1. **操作マスターの強制転送（seize）**：ルートドメインの最初の DC へ全5役割、子ドメインの最初の DC へドメインの3役割を強制転送します。フォレスト役割の強制転送には Enterprise Admins と Schema Admins の資格情報が要ります[[32]](#ch27-ref-32)。
2. **ほかの書き込み可能 DC のメタデータ削除**：復元しなかった書き込み可能 DC のメタデータをすべて削除します。Active Directory ユーザーとコンピューター（`dsa.msc`）や管理センター（`dsac.exe`）で DC のコンピューター オブジェクトを削除すると、メタデータ削除が自動実行されます（「誤って削除されないようにオブジェクトを保護する」を解除しないと `Access is denied` になります）[[32]](#ch27-ref-32)[[34]](#ch27-ref-34)[[35]](#ch27-ref-35)。Active Directory サイトとサービス（`dssite.msc`）では、先に `NTDS Settings` を削除してからサーバー コンテナーを削除します[[34]](#ch27-ref-34)[[35]](#ch27-ref-35)。`ntdsutil` の `metadata cleanup` を使った場合は、サイトのサーバー オブジェクトや NS・一部の [SRV レコード](../GLOSSARY.md#term-srv)が残ることがあるため、手動で検索して削除します。ほかの DC のメタデータが残る間は、[RID マスター](../GLOSSARY.md#term-rid-master)が新しい RID を発行できません（System ログのイベント 16650、削除後にイベント 16648）[[32]](#ch27-ref-32)。RODC のメタデータはここでは削除せず、[2.7.5節](#ch27-forest-recovery-redeploy)で作り直します[[33]](#ch27-ref-33)。
3. **DNS の整理**：DNS Server サービスが稼働していることを確認し、ルートドメイン DC の優先 DNS を自身の IP アドレス、子ドメイン DC の優先 DNS をルートドメインの最初の DNS サーバーへ向けます。`_msdcs` とドメイン ゾーンから旧 DC の NS レコードを削除し、SRV レコードが消えていることを確かめます（セキュリティで保護された動的更新は GC が使えるときに機能します[[36]](#ch27-ref-36)）。削除を早めるには `nltest.exe /dsderegdns:<サーバーのFQDN>` を使います[[32]](#ch27-ref-32)。
4. **RID 範囲の引き上げと現在の RID プールの無効化**：未割り当ての `rIDAvailablePool`（[2.7.7節](#ch27-observe-rid-manager-available-pool)）を 100,000 引き上げ、現在の RID プールを無効化します。バックアップ後に作成されたアカウントの SID が ACL に残っていた場合、同じ RID を再発行すると、その権限が新しいアカウントへ渡るためです。System State を復元したときは現在の RID プールが自動で無効化されますが、それ以外の手段で戻した場合は `invalidateRidPool` を手動で実行します[[32]](#ch27-ref-32)。無効化の後、SID を持つオブジェクトの初回作成はエラーになりますが、これが新しいプールを要求する契機となり、再試行で成功します[[32]](#ch27-ref-32)（[第36章 2.2節](36-security-identifiers.md#ch36-rid-allocation)）。
5. **SYSVOL の確認**：`SYSVOL` と `NETLOGON` の共有が公開されていることを確かめます。DFSR のログにイベント 4602 があれば、初期化は済んでいます。イベント 4614 や 4612 のまま共有が出ない場合は、SYSVOL Subscription の `msDFSR-Options` を `1` にして `DFSR` サービスを再起動し、イベント 4602 を確かめます（[第13章 2.6節](13-sysvol-dfsr.md#ch13-initial-sync-recovery)、[2.8節](#ch27-dfsr-recovery)）。

複数ドメインのフォレストでは、障害前に GC だった復元 DC からいったん GC を外します。ほかのドメインの復元に使ったバックアップより新しいバックアップから GC を復元すると、その GC が持つ別ドメインの部分複製が、そのドメイン自身より新しくなり、残留オブジェクトを生むためです。続いて、ルートドメインのプライマリ ドメインコントローラー（PDC）エミュレーターの [Windows Time](../GLOSSARY.md#term-w32time) を構成します。各ドメイン1台の回復が終わったら、隔離された共通ネットワークへ接続し、`repadmin /replsum` と `dcdiag /v` で正常性を確かめてから、ルートドメインの DC へ GC を追加します[[32]](#ch27-ref-32)。

侵害ではなく運用事故などで、複数ドメインフォレストのうち1つのドメインだけをバックアップ時点へ戻し、残りのドメインをそのまま維持する場合は、追加の作業が要ります。他ドメインのグローバルカタログ（GC）が持つ当該ドメインの読み取り専用パーティションに、残留オブジェクトが残らないようにするためです。厳密な複製整合性（`Strict Replication Consistency`）を有効にしたうえで、`repadmin /unhost` と `repadmin /rehost` で GC の部分[レプリカ](../GLOSSARY.md#term-replica)を再構築するか、`repadmin /removelingeringobjects` で清掃します[[4]](#ch27-ref-4)。

侵害からの回復の場合は、この1台目の DC の上で、管理環境の作り直しと最小の [Tier 0](../GLOSSARY.md#term-tier-model) 制限、永続化の除去、`krbtgt` の2回のリセットを含むすべての資格情報の更新、1台だけになった DC の `Reset-ComputerMachinePassword` の2回実行、[AD CS](../GLOSSARY.md#term-ad-cs) とクラウド信頼の再構築まで終えます（[第66章 2.5節](66-post-compromise-forest-recovery.md#ch66-post-recovery-hardening)〜[2.8節](66-post-compromise-forest-recovery.md#ch66-pki-hybrid-recovery)）。そのうえで、隔離環境で安定したフォレストの新しいフルサーバーバックアップを取得してから、次の再展開へ進みます[[32]](#ch27-ref-32)。

実機で確かめる：[4.12 フォレスト回復の確認：最初の DC の復元後に役割と複製の状態を確認する](#ch27-observe-first-dc-restore)、[4.13 フォレスト回復の確認：SYSVOL Subscription の msDFSR-Options と DFSR 同期イベントを確認する](#ch27-observe-sysvol-auth-sync-and-events)、[4.14 フォレスト回復の確認：DC の rIDSet と System ログの RID イベントを確認する](#ch27-observe-rid-set-pools-and-16654)

<a id="ch27-forest-recovery-redeploy" name="ch27-forest-recovery-redeploy"></a>

#### 2.7.5 残りの DC の再展開と事後処理

2台目以降の DC を増やす際、隔離していた古い DC の電源を入れて戻してはなりません。侵害からの回復の場合は、Microsoft の公式のページなどから取得してハッシュを確かめたメディアで新しくインストールした Windows Server を、新しい DC として昇格させます。旧ハードウェアを再利用する場合も OS を入れ直し、メタデータを削除した旧 DC の既存バックアップは再利用しません[[33]](#ch27-ref-33)。

追加の DC を作る方法は2つあります[[33]](#ch27-ref-33)。1つは、復元した仮想 DC を複製元とする仮想 DC クローンです。もう1つは、1台目の DC の整理を終えた状態で `ntdsutil` の `ifm` メディアを作成して昇格させる方法です（[第24章 3.1節](24-installation-promotion.md#ch24-deployment-inputs)）。各 DC の優先 DNS サーバーには、ルートドメインで最初に復元した DC を指定します[[33]](#ch27-ref-33)。RODC は、書き込み可能 DC の回復が終わってから作り直します。RODC の AD DS を削除するときにメタデータを保持すると、RODC 用の `krbtgt`、委任管理者、パスワード複製ポリシー（PRP）を残せます。侵害された RODC にキャッシュされていたアカウントのパスワードは、リセットしてください[[33]](#ch27-ref-33)。

追加 [DC の昇格](../GLOSSARY.md#term-dc-promotion)後、復元済みの DC との複製を検証します[[33]](#ch27-ref-33)。`repadmin /replsummary` と `dcdiag` に加え、DC 一覧、NC ごとの複製、DNS、SYSVOL・NETLOGON 共有、GC を確かめます。回復中に `Repl Perform Initial Synchronizations` を `0` に変更していた場合は、既定の `1` へ戻します[[32]](#ch27-ref-32)。事後処理（Cleanup）として、操作マスターの配置と各 DC の優先・代替 DNS の設定を本来の設計へ戻し、GC を追加し、バックアップから自動では復旧しない外部[信頼関係](../GLOSSARY.md#term-ad-trust)を相手側と再確立します[[37]](#ch27-ref-37)。

DC 側で複製・DNS・SYSVOL・GC が正常でも、確認できたのは DC 側の健全性までです。本番へ戻す際は、試験端末と試験アカウントで名前解決、認証、GPO の適用、業務リソースへのアクセスが通ることを確かめてから、クリーンなメンバー サーバーとクライアントを段階的に本番ネットワークへ戻します。1つでも失敗した場合は次の接続を保留し、ログと時刻を確認してください。侵害からの回復の場合の再接続の手順は[第66章 2.9節](66-post-compromise-forest-recovery.md#ch66-dc-redeployment)にあります。

実機で確かめる：[4.12.9 整理後の複製状態と SYSVOL・NETLOGON 共有の公開を確認する](#ch27-screen-verify-55-02-i-section)

<a id="ch27-observe-recovery-ports" name="ch27-observe-recovery-ports"></a>

#### 2.7.6 動的ポート範囲と lsass・dfsrs の待ち受けポートの表示

隔離した回復用ネットワークでは、TCP 動的ポート範囲（既定 `49152`〜`65535`）上で AD DS（`lsass`）と DFSR（`dfsrs`）が動的 RPC ポートを待ち受けます。現在の設定と待ち受けポートは次のコマンドで表示できます。

```powershell
netsh int ipv4 show dynamicport tcp
Get-NetTCPConnection -State Listen |
    Where-Object { (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).Name -in 'dfsrs', 'lsass' } |
    Select-Object LocalAddress, LocalPort, @{ n = 'Process'; e = { (Get-Process -Id $_.OwningProcess).Name } } |
    Sort-Object Process, LocalPort -Unique | Select-Object -First 18 |
    Format-Table -AutoSize
```

<a id="ch27-screen-verify-22-11" name="ch27-screen-verify-22-11"></a>

![画面27-4 netsh 動的ポート範囲と lsass・dfsrs の TCP 待ち受けポート](../images/captures/VERIFY-27-11.png)

**画面27-4**　netsh 動的ポート範囲と lsass・dfsrs の TCP 待ち受けポート

[画面27-4](#ch27-screen-verify-22-11)では、IPv4 TCP の動的ポート範囲が `Start Port : 49152`・`Number of Ports : 16384`（`49152`〜`65535`）となっています。`lsass` は固定ポート（`88`・`389`・`464`・`636`・`3268`・`3269`）に加えて複数の動的 RPC ポートを待ち受け、`dfsrs` も動的 RPC ポート（`64228`）を待ち受けています。回復用ネットワーク内の DC 同士の間にファイアウォールを挟む場合は、TCP `135` だけでなくこの動的ポート範囲も開ける必要があります[[8]](#ch27-ref-8)。

<a id="ch27-observe-rid-manager-available-pool" name="ch27-observe-rid-manager-available-pool"></a>

#### 2.7.7 CN=RID Manager$の rIDAvailablePool と fSMORoleOwner の表示

フォレスト回復時にドメイン全体の未割り当て RID 範囲を引き上げる対象は、`CN=RID Manager$,CN=System,<ドメインNC>` の `rIDAvailablePool` です。RID マスター所有者とあわせて次のコマンドで表示できます。

```powershell
Get-ADObject 'CN=RID Manager$,CN=System,DC=ad,DC=example,DC=com' -Properties rIDAvailablePool, fSMORoleOwner |
    Format-List Name, rIDAvailablePool, fSMORoleOwner
```

<a id="ch27-screen-verify-22-20" name="ch27-screen-verify-22-20"></a>

![画面27-5 CN=RID Manager$,CN=System の rIDAvailablePool および fSMORoleOwner](../images/captures/VERIFY-27-20.png)

**画面27-5**　CN=RID Manager$,CN=System の rIDAvailablePool および fSMORoleOwner

[画面27-5](#ch27-screen-verify-22-20)の `rIDAvailablePool`（`4611686014132425708`）は64ビット整数で、下位32ビットが次に DC へ配る開始 RID（ここでは `5100`）、上位32ビットが上限 RID（`1073741823`＝`0x3FFFFFFF`）を表しています。フォレスト回復では、復元した DC の手元プールを `invalidateRidPool` で無効化するのに加え[[19]](#ch27-ref-19)、バックアップ後に割り当て済みだった RID との衝突を防ぐため、この `rIDAvailablePool` の下位32ビットに `100,000` を加算して引き上げます[[22]](#ch27-ref-22)。

さらに詳しく：[2.7.4 役割の強制転送、メタデータの削除、RID の引き上げ](#ch27-forest-recovery-seize-cleanup)、[第14章の RID の説明](14-operations-masters.md#ch14-functional-level-recovery-5674560)、[第66章 3.2節](66-post-compromise-forest-recovery.md#ch66-isolated-restore)

<a id="ch27-dfsr-recovery" name="ch27-dfsr-recovery"></a>

### 2.8 SYSVOL の DFSR の回復

GPO には、AD 側の Group Policy Container（GPC）と、SYSVOL の Group Policy Template（GPT）があります。NTDS のユーザーやグループを回復できても、SYSVOL のスクリプトやポリシーのファイルが壊れていれば、GPO は正しく動きません。DFSR の複製の状態、SYSVOL と NETLOGON の共有、内容とバージョンを別に確かめます。

DFSR で複製している SYSVOL で権限のある同期（authoritative synchronization）を行う方法は、復元方式によって分かれます。同じハードウェアと OS に System State を復元できるなら `wbadmin` の `-authsysvol` を使い、ベアメタルの復元が必要な場合は、復元した DC の SYSVOL Subscription の `msDFSR-Options` を1 にします[[5]](#ch27-ref-5)。NTDS のオブジェクトに Authoritative Restore を行うコマンドは、SYSVOL を権限のある同期の基準にはしません。ファイル複製サービス（[FRS](../GLOSSARY.md#term-frs)）の時代の BurFlags（D4／D2）を、現在の DFSR の修復にそのまま使うことも誤りです。

1台を信頼できる SYSVOL の出発点に定め、ほかの DC はその正常なコピーから権限のない同期（non-authoritative synchronization）で取り込みます。すべての DC を同時に権限のない同期の状態にすると、どの DC もほかの正常な複製元を待つことになり、同期が進まなくなることがあります。権限のある同期の完了確認には DFS Replication のイベント 4602 が使われますが[[5]](#ch27-ref-5)、このイベントが示すのはその DC での初期化完了までであり、すべての GPO が全 DC へ行き渡ったことまでは意味しません。1台を出発点に定める場合と、全 DC を同時に権限のない同期の状態にした場合の違いを[図27-12](#figure-27-recovery-recycle-bin-14)で比較します。

<a id="figure-27-recovery-recycle-bin-14" name="figure-27-recovery-recycle-bin-14"></a>

![図27-12 SYSVOL の権限のある同期](../images/27-recovery-recycle-bin-14.png)

**図27-12**　SYSVOL の権限のある同期

[図27-12](#figure-27-recovery-recycle-bin-14)のとおり、1台の DC を `wbadmin` の `-authsysvol` または `msDFSR-Options` の 1 設定によって権限のある同期の基準に定めれば、ほかの DC はそのコピーから権限のない同期を進められます。これに対してすべての DC を同時に権限のない同期の状態にすると、どの DC も正常な複製元を待ち続けて同期が止まることがあります。なお、NTDS オブジェクトの Authoritative Restore だけでは、SYSVOL は権限のある同期の基準になりません。

<a id="ch27-observe-dfsr-options-authoritative" name="ch27-observe-dfsr-options-authoritative"></a>

#### 2.8.1 SYSVOL Subscription の msDFSR 属性の表示

SYSVOL の権限のある同期（`msDFSR-Options=1`）や権限のない同期（`msDFSR-Enabled=FALSE`→`TRUE`）では、`CN=SYSVOL Subscription` オブジェクトの属性を切り替えます。通常稼働時の属性値は次のコマンドで表示できます。

```powershell
Get-ADObject -SearchBase 'CN=DC01,OU=Domain Controllers,DC=ad,DC=example,DC=com' `
    -LDAPFilter '(objectClass=msDFSR-Subscription)' `
    -Properties msDFSR-Enabled, msDFSR-Options, msDFSR-Flags |
    Format-List Name, msDFSR-Enabled, msDFSR-Options, msDFSR-Flags
```

<a id="ch27-screen-verify-22-18" name="ch27-screen-verify-22-18"></a>

![画面27-6 ドメインコントローラーの msDFSR-Subscription における msDFSR-Enabled・msDFSR-Options・msDFSR-Flags](../images/captures/VERIFY-27-18.png)

**画面27-6**　ドメインコントローラーの msDFSR-Subscription における msDFSR-Enabled・msDFSR-Options・msDFSR-Flags

[画面27-6](#ch27-screen-verify-22-18)では、通常稼働時の `SYSVOL Subscription` は `msDFSR-Enabled : True`・`msDFSR-Options : 0` になっています。`msDFSR-Enabled` と `msDFSR-Options` の切り替えによって、DFSR の同期動作とイベントビューアー（**アプリケーションとサービスログ→DFS Replication**）の記録は次のように変わります[[5]](#ch27-ref-5)。

| 設定の組み合わせ | 同期モード | 完了時に確認するイベント（`DFS Replication`） |
| --- | --- | --- |
| `msDFSR-Enabled=TRUE` / `msDFSR-Options=0`（通常） | 通常複製 | 初期同期イベントは出ない |
| `msDFSR-Enabled=FALSE`→`TRUE`＋`msDFSR-Options=1` | 権限のある同期（この DC を SYSVOL の正本とする） | イベント `4602`（初期化完了後、`msDFSR-Options` は自動で `0` に戻る） |
| `msDFSR-Enabled=FALSE`→`TRUE`＋`msDFSR-Options=0` | 権限のない同期（他 DC から SYSVOL を取り込み直す） | イベント `4614`（初期同期待ち）→イベント `4604`（初期同期完了） |

さらに詳しく：[3.2 設定値・既定値・上限の一覧](#ch27-reference-values)、[第13章 2.6節](13-sysvol-dfsr.md#ch13-initial-sync-recovery)

<a id="ch27-observations" name="ch27-observations"></a>

### 2.9 状態の確認に使う値とコマンド

回復や復元の調査では、Recycle Bin の有効範囲、削除されたオブジェクトの状態、元の親コンテナー、バックアップの取得時点、有効期間、SYSVOL と RID プールの設定をそれぞれ別の値で確認します。主な確認項目とコマンドは次のとおりです。

| 値・状態 | 何を示すか | 確認に使うコマンド | 説明と実例の節 |
| --- | --- | --- | --- |
| `Recycle Bin Feature` の `EnabledScopes` | Recycle Bin が有効な範囲（対象が復元可能かとは別） | `Get-ADOptionalFeature -Filter 'Name -like "Recycle*"'` | [2.2節](#ch27-recycle-bin-enablement)、[4.2節](#ch27-observe-recycle-bin-enablement) |
| `isDeleted` と `isRecycled` | 削除後に Deleted（復元可）と Recycled（復元不可）のどちらの段階にあるか | `Get-ADObject -IncludeDeletedObjects`（Recycled は返しません）、LDAP コントロール `.417`/`.2064` | [2.3節](#ch27-deleted-object-states)、[4.5節](#ch27-observe-deleted-object-states) |
| `lastKnownParent` と `msDS-LastKnownRDN` | 削除済みオブジェクトの元の親コンテナーと相対識別名 | `Get-ADObject -IncludeDeletedObjects -Properties lastKnownParent,msDS-LastKnownRDN` | [2.3節](#ch27-deleted-object-states)、[4.7節](#ch27-object-restore-checks) |
| バックアップバージョンと NC ごとのバックアップ時刻 | 回復元の候補と `dSASignature` に記録された各 NC の取得時点 | `wbadmin get versions`、`repadmin /showbackup`、`vssadmin list writers` | [2.5節](#ch27-system-state-backup)、[4.3節](#ch27-observe-system-state-backup) |
| 属性バージョンと `invocationId` | Authoritative Restore によるバージョン加算（既定値 `100,000`）と DC 世代の切り替え | `repadmin /showobjmeta`、`Get-ADDomainController` | [2.6節](#ch27-restore-authority)、[4.11節](#ch27-observe-restore-authority) |
| `tombstoneLifetime` と `msDS-DeletedObjectLifetime` | 削除済み・tombstone の有効期間と、安全に復元できるバックアップの上限 | `Get-ADObject "CN=Directory Service,..." -Properties tombstoneLifetime,msDS-DeletedObjectLifetime` | [3.1節](#ch27-deletion-retention)、[3.1.1節](#ch27-observe-tombstone-deleted-lifetime) |
| `msDFSR-Enabled` と `msDFSR-Options` | SYSVOL の通常複製・権限のある同期・権限のない同期の状態 | `Get-ADObject -LDAPFilter '(objectClass=msDFSR-Subscription)'` | [2.8節](#ch27-dfsr-recovery)、[2.8.1節](#ch27-observe-dfsr-options-authoritative)、[4.13節](#ch27-observe-sysvol-auth-sync-and-events) |
| `rIDAvailablePool` と動的ポート範囲 | フォレスト回復時の RID 引き上げ対象と隔離ネットワークで開ける動的 RPC ポート | `Get-ADObject 'CN=RID Manager$,CN=System,...'`、`netsh int ipv4 show dynamicport tcp` | [2.7節](#ch27-forest-recovery)、[2.7.6節](#ch27-observe-recovery-ports)、[2.7.7節](#ch27-observe-rid-manager-available-pool) |
| 操作マスターの保持先と DC の一覧 | 失われた DC が役割を持ったまま残っていないか、強制転送とメタデータ削除の後に整理できたか | `netdom query fsmo`、`Get-ADDomainController -Filter *`、`repadmin /replsummary` | [2.7.4節](#ch27-forest-recovery-seize-cleanup)、[4.12節](#ch27-observe-first-dc-restore) |
| `rIDAllocationPool` と RID 関連の `System` ログ | DC の RID プールの範囲と、無効化・新プール要求・枯渇のイベント（`16654`・`16643`・`16647`・`16648`・`16645`・`16646`） | `Get-ADObject 'CN=RID Set,CN=<DC>,...'`、`Get-WinEvent`（`Microsoft-Windows-Directory-Services-SAM`） | [2.7.4節](#ch27-forest-recovery-seize-cleanup)、[4.14節](#ch27-observe-rid-set-pools-and-16654) |

<a id="ch27-details" name="ch27-details"></a>

## 3. 詳細：有効期間・バックアップ期限と仕様

<a id="ch27-deletion-retention" name="ch27-deletion-retention"></a>

### 3.1 tombstone と削除済みオブジェクトの有効期間

前提：[2.3 削除されたオブジェクトの状態遷移](#ch27-deleted-object-states)、[2.5 System State とフルサーバーバックアップ](#ch27-system-state-backup)

tombstone の有効期間は、構成 NC の Directory Service オブジェクト（`CN=Directory Service,CN=Windows NT,CN=Services,CN=Configuration,…`）の `tombstoneLifetime` 属性で、日数として決まります。この属性に値が設定されていない場合は既定の**60日**が使われ、2日より小さい値が設定されている場合は Windows Server 2008 R2 以降では2日として扱われます。削除済みオブジェクトの有効期間は、同じオブジェクトの `msDS-DeletedObjectLifetime` で決まり、値がなければ、上で求めた tombstone の有効期間と同じになります[[3]](#ch27-ref-3)。そのため、「Windows Server 2025 のフォレストならどれも180日」と決めつけず、実際の値を読んで確かめます。

一方、Windows Server 2003 SP1 以降で新しく作成したフォレストでは、作成時に `tombstoneLifetime` へ180日が書き込まれます。Windows 2000 からアップグレードしたフォレストや SP なしの Windows Server 2003 で作ったフォレストでは属性が未設定のままになり、内部の既定値である60日が使われます[[2]](#ch27-ref-2)。つまり、**フォレストを作るときに属性へ書き込まれる値**（180日）と、**属性が未設定のときに使われる内部の既定値**（60日）は役割が異なります。OS や機能レベルを更新しても、既存の値が新しい既定値へ書き換わるとは限りません。Windows Server 2003 に SP1 を適用しただけでは180日にならず、SP1 を適用したサーバーでフォレストを作った場合にだけ180日になりました[[13]](#ch27-ref-13)。古くから使っているフォレストでは、60日のままのことがあります。

有効期間に関わる値と、それぞれが決めるもの、運用で確かめることを次に比べます。

|項目|決めるもの|運用上の確認|
|---|---|---|
|tombstoneLifetime|tombstone と recycled オブジェクトが残る期間|実際の値、値がないときの60日、フォレストを作った経緯|
|msDS-DeletedObjectLifetime|Recycle Bin の削除済みオブジェクトが残る期間|値がなければ tombstoneLifetime と同じ|
|ガベージコレクション|有効期間を過ぎたオブジェクトの除去|期間が過ぎた瞬間に消えるわけではない|
|バックアップの有効期間|AD の回復に使える期間|Recycle Bin が有効なら、`tombstoneLifetime` と `msDS-DeletedObjectLifetime` の短いほう|
|業務の RPO・目標復旧時間（RTO）|許容できるデータの損失と停止の時間|ディレクトリの有効期間とは別に決める|

表の最後の行の RPO（[2.7節](#ch27-forest-recovery)）と目標復旧時間（RTO。どれだけの停止を許すか）は業務の側で決める値で、ディレクトリの有効期間からは決まりません。一方、バックアップの有効期間はディレクトリの値から決まります。Recycle Bin が有効な場合、バックアップの有効期間は **`msDS-DeletedObjectLifetime` と `tombstoneLifetime` の短いほう**になります[[4]](#ch27-ref-4)。削除したオブジェクトは2つの期間を足した長さだけ DB に残りますが、その合計期間だけ古いバックアップまで安全に復元できるわけではありません。有効期間より古いバックアップを戻すと、ほかの DC ではすでに状態が進んだり取り除かれたりした削除されたオブジェクトが、戻した DC にだけ古い状態で残り、不整合（残留オブジェクトなど。[第11章](11-replication-model.md#ch11-deletion)）を起こします。バックアップは、作った日時、安全か、復元先と互換性があるか、有効期間の中か、をそれぞれ確かめます。

2つの有効期間と、復元に使えるバックアップの期限の関係を[図27-13](#figure-27-recovery-recycle-bin-07)に示します。

<a id="figure-27-recovery-recycle-bin-07" name="figure-27-recovery-recycle-bin-07"></a>

![図27-13 削除済みオブジェクトとバックアップの期間](../images/27-recovery-recycle-bin-07.png)

**図27-13**　削除済みオブジェクトとバックアップの期間

[図27-13](#figure-27-recovery-recycle-bin-07)のように、オブジェクトを削除するとまず削除済みオブジェクト（Deleted）として、削除済みオブジェクトの有効期間のあいだ保持され、この期間内であれば Recycle Bin で復元できます。期間を過ぎると Recycled へ移って tombstone の有効期間のあいだ残りますが、完全復元はできなくなります。オブジェクトがデータベースに残る日数は両者の合計ですが、安全に復元へ使えるバックアップの期限は短いほうの期間までであり、それを超えた古いバックアップを使うと残留オブジェクトの原因になります。具体的な日数は環境ごとに設定値を確認します。

有効期間を短くすると、すでに削除済みの状態にあるオブジェクトを復元できる期間が短くなるうえ、長くネットワークから切り離されていた DC を戻したときの不整合も起きやすくなります。容量のために短くする場合も、複製が止まりうる最長の期間、バックアップの保管方針、削除に気づくまでの遅れ、法的な保存の要件のどれよりも長い値にします。逆に、値を長くしても、バックアップをいくらでも古いものまで使えるようになるわけではなく、安全な回復点かどうかは別に確かめる必要があります。

<a id="ch27-observe-tombstone-deleted-lifetime" name="ch27-observe-tombstone-deleted-lifetime"></a>

#### 3.1.1 tombstoneLifetime と msDS-DeletedObjectLifetime の表示

構成 NC の `CN=Directory Service` オブジェクトに保存された `tombstoneLifetime` と `msDS-DeletedObjectLifetime` の実値は、次のコマンドで表示できます。

```powershell
Get-ADObject "CN=Directory Service,CN=Windows NT,CN=Services,$((Get-ADRootDSE).configurationNamingContext)" `
    -Properties tombstoneLifetime, msDS-DeletedObjectLifetime |
    Format-List Name, tombstoneLifetime, msDS-DeletedObjectLifetime
```

<a id="ch27-screen-verify-22-15" name="ch27-screen-verify-22-15"></a>

![画面27-7 構成 NC CN=Directory Service の tombstoneLifetime・msDS-DeletedObjectLifetime](../images/captures/VERIFY-27-15.png)

**画面27-7**　構成 NC CN=Directory Service の tombstoneLifetime・msDS-DeletedObjectLifetime

[画面27-7](#ch27-screen-verify-22-15)では、`tombstoneLifetime` が `180`（日）、`msDS-DeletedObjectLifetime` が空（未設定）となっています。`msDS-DeletedObjectLifetime` が未設定のときは `tombstoneLifetime` の値が使われるため、このフォレストでは削除済みオブジェクトの有効期間と tombstone の有効期間がどちらも180日となり、回復に使えるバックアップの有効期間は180日になります[[3]](#ch27-ref-3)[[4]](#ch27-ref-4)。

<a id="ch27-reference-values" name="ch27-reference-values"></a>

### 3.2 設定値・既定値・上限の一覧

前提：[2.2 Recycle Bin を有効にする条件と不可逆性](#ch27-recycle-bin-enablement)、[2.5 System State とフルサーバーバックアップ](#ch27-system-state-backup)、[2.6 Non-Authoritative Restore と Authoritative Restore](#ch27-restore-authority)、[2.7 フォレストの回復](#ch27-forest-recovery)、[2.8 SYSVOL の DFSR の回復](#ch27-dfsr-recovery)

AD Recycle Bin、System State バックアップ、Authoritative Restore、SYSVOL 回復に関わる主な属性・オブジェクト識別子（OID）・既定値・上限をまとめます。

| 項目 | 格納場所・種別 | 既定値・仕様 | 意味と注意点 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| `Recycle Bin Feature` | `CN=Recycle Bin Feature,CN=Optional Features,CN=Directory Service,...` | 既定は無効、フォレスト機能レベル（FFL）`Windows2008R2Forest` 以上、GUID `766ddcd8-acd0-445e-f3b9-a7f9b6744f2a` | 一度有効にすると無効化不可。全 DC の `NTDS Settings` へ複製されるまで完全には機能しない[[1]](#ch27-ref-1)[[2]](#ch27-ref-2) | [2.2.1節](#ch27-observe-recycle-bin-deleted-objects)、[4.2.3節](#ch27-screen-verify-22-06-a-section) |
| `tombstoneLifetime` | `CN=Directory Service,CN=Windows NT,CN=Services,CN=Configuration,...` | 新規作成時 `180` 日（属性未設定時はプロトコル既定 `60` 日、最小 `2` 日） | tombstone および Recycled オブジェクトがガベージコレクションされるまでの日数[[2]](#ch27-ref-2)[[3]](#ch27-ref-3) | [3.1.1節](#ch27-observe-tombstone-deleted-lifetime) |
| `msDS-DeletedObjectLifetime` | 同上 | 未設定（実効値は `tombstoneLifetime` と同じ） | Recycle Bin 有効時に Deleted オブジェクトが Recycled へ移るまでの日数[[3]](#ch27-ref-3) | [3.1.1節](#ch27-observe-tombstone-deleted-lifetime) |
| バックアップの有効期間 | System State / ベアメタル回復（BMR）バックアップ | `min(tombstoneLifetime, msDS-DeletedObjectLifetime)` | これより古いバックアップの復元は残留オブジェクトの原因になるため不可[[4]](#ch27-ref-4) | [3.1.1節](#ch27-observe-tombstone-deleted-lifetime)、[4.3.3節](#ch27-screen-verify-22-08-c-section) |
| バックアップ遅延警告イベント | `Directory Service` ログイベント `2089` | 既定しきい値は `tombstoneLifetime` の半分（例：90日） | 各 NC ルートの `dSASignature`（`repadmin /showbackup`）に基づき長期未バックアップを警告[[13]](#ch27-ref-13) | —（`repadmin /showbackup` による `dSASignature` 確認は[4.3.3節](#ch27-screen-verify-22-08-c-section)） |
| 削除オブジェクト検索 LDAP コントロール | `LDAP_SERVER_SHOW_DELETED_OID` / `LDAP_SERVER_SHOW_DEACTIVATED_LINK_OID` / `LDAP_SERVER_SHOW_RECYCLED_OID` | `1.2.840.113556.1.4.417` / `1.2.840.113556.1.4.2065` / `1.2.840.113556.1.4.2064` | `Get-ADObject -IncludeDeletedObjects` は `.417` と `.2065` を使い `.2064` を付けないため Recycled オブジェクトは返さない[[18]](#ch27-ref-18)[[23]](#ch27-ref-23) | [4.5.1節](#ch27-screen-verify-22-03-section) |
| ADAC のコンテナー表示上限 | Active Directory 管理センター（`dsac.exe`） | 既定 `20,000` 件（フィルターで絞り込み推奨） | ドメイン NC のみ対応。構成 NC や DNS アプリケーション NC の復元には `Restore-ADObject` を使用[[2]](#ch27-ref-2) | [4.2.1節](#ch27-screen-verify-22-02-a-section)、[4.7節](#ch27-object-restore-checks) |
| Authoritative Restore のバージョン加算値 | `ntdsutil` `authoritative restore` | 既定値 `100,000`（リファレンスでは経過日数を掛ける） | DSRM で System State 復元直後・通常起動前に実行。同一ドメイン内バックリンク用 `.ldf` を出力[[12]](#ch27-ref-12)[[27]](#ch27-ref-27) | [4.11.2節](#ch27-screen-verify-22-07-b-section)、[4.11.3節](#ch27-screen-verify-22-07-c-section) |
| DFSR SYSVOL の権限のある同期・権限のない同期の属性 | `CN=SYSVOL Subscription,CN=Domain System Volume,CN=DFSR-LocalSettings,CN=<DC>,...` | 通常時は `msDFSR-Enabled=TRUE`、`msDFSR-Options=0` | 権限のある同期は `msDFSR-Options=1`（または `wbadmin -authsysvol`、完了イベント `4602`）、権限のない同期は `msDFSR-Enabled` の `FALSE`→`TRUE`（完了イベント `4604`）[[5]](#ch27-ref-5) | [2.8.1節](#ch27-observe-dfsr-options-authoritative)、[4.13節](#ch27-observe-sysvol-auth-sync-and-events) |
| Undelete（復元）の必須権限 | NC ルート / 対象 / 復元先親 | `Reanimate-Tombstones`＋rename 権限＋`CREATE_CHILD` | 対象の `DELETE` と元の親の `DELETE_CHILD` は不要。同一 NC 内に限定[[9]](#ch27-ref-9)[[11]](#ch27-ref-11) | [2.2.2節](#ch27-observe-deleted-objects-acl)、[4.7.1節](#ch27-object-restore-checks-d8702cb) |
| `ProtectedFromAccidentalDeletion` | 各オブジェクトの DACL | OU 新規作成時は既定 `$true`、ユーザー・グループは既定 `$false` | `Everyone` に対する `Delete` / `DeleteTree` 拒否 ACE を付与[[17]](#ch27-ref-17) | [4.7.2節](#ch27-observe-protected-deletion) |
| フォレスト回復時の RID 処理 | rootDSE / `CN=RID Manager$,CN=System` | `invalidateRidPool` 実行＋`rIDAvailablePool` 下位 32ビットへ `+100,000` | バックアップ後に発行済みだった RID の再割り当て衝突を防止[[19]](#ch27-ref-19)[[22]](#ch27-ref-22) | [2.7.7節](#ch27-observe-rid-manager-available-pool)、[2.7.4節](#ch27-forest-recovery-seize-cleanup)、[4.14節](#ch27-observe-rid-set-pools-and-16654) |
| `Repl Perform Initial Synchronizations` | `HKLM\System\CurrentControlSet\Services\NTDS\Parameters` | 既定 `1` | 操作マスターを持っていた DC を復元した直後は、初期同期の待機を避けるため一時的に `0` にし、回復後に `1` へ戻す（[2.7.3節](#ch27-forest-recovery-first-dc)・[2.7.5節](#ch27-forest-recovery-redeploy)）[[32]](#ch27-ref-32) | — |
| `IgnoreGCFailures` | `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` | 既定 `0` | GC でない DC を最初に復元した場合に、一時的に `1` にして GC 照会なしのログオンを許可する（[2.7.3節](#ch27-forest-recovery-first-dc)）[[4]](#ch27-ref-4) | — |
| `fixupObjectState` | rootDSE 操作属性（Windows Server 2025 以降） | Enterprise Admins のみ実行可 | `sAMAccountType`・`objectCategory` 欠損オブジェクトをオンライン修復（削除復元は対象外）[[28]](#ch27-ref-28) | —（[第3章 2.3.3節](03-data-store.md#ch03-rootdse-and-ldap-515323f)） |

<a id="ch27-hands-on" name="ch27-hands-on"></a>

## 4. 実機で確かめる：Recycle Bin・Authoritative Restore・回復動作の検証

<a id="ch27-ho-tools" name="ch27-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

Recycle Bin 有効化前後の比較や DSRM での Authoritative Restore は、本番から切り離した別フォレスト `contoso.net`（DC：`fdc01`・`fdc03`）で行います。フォレスト回復の確認（[4.12節](#ch27-observe-first-dc-restore)〜[4.14節](#ch27-observe-rid-set-pools-and-16654)）では、次のホストを使います。複数の機能にまたがる症状は、[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)から確認できます。

| ホスト | 役割 | 扱う節 |
| --- | --- | --- |
| `FDC01`・`FDC02`・`FDC05`（`contoso.net`） | 役割の強制転送とメタデータ削除を確かめる DC。`FDC05` は失われた旧 DC で、RID マスターと[インフラストラクチャ マスター](../GLOSSARY.md#term-infrastructure-master)を持っている | [4.12節](#ch27-observe-first-dc-restore) |
| `dc-restore01.ad.example.com` | SYSVOL の初期同期のイベントと、DC の RID プールの状態を読み取りで確かめる DC | [4.13節](#ch27-observe-sysvol-auth-sync-and-events)・[4.14節](#ch27-observe-rid-set-pools-and-16654) |
| `BENCHDC01.bench.example.test` | `rIDAvailablePool` の引き上げと `invalidateRidPool` を実行する、本番から隔離した別フォレストの RID マスター | [4.14節](#ch27-observe-rid-set-pools-and-16654) |

本章の確認で扱う状態変更操作と試験用オブジェクトは次のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| AD Recycle Bin 任意機能の有効化 | フォレスト全体で削除後オブジェクトの全属性・リンク保持が有効になります。 | **一度有効にすると無効へは戻せません**（機能レベルの Windows Server 2008 以前への引き下げも不可になり、下限は 2008 R2 になります）。 |
| オブジェクトの削除と Recycle Bin からの復元 | 削除も復元も複製されます。同じ名前の再作成では元の SID は戻りません。 | 削除前に Recycle Bin の有効状態、有効期間、親、SID、所属を確認してください。復元できる状態なら元の親を先に用意し、同じ SID と所属が戻ったことを確認してください。可能な条件を満たさない場合はバックアップからの回復を計画してください。 |
| System State の復元と Authoritative Restore | System State を戻すとその DC の状態が過去に戻ります。Authoritative Restore では対象に対する古い値がほかの DC にも伝わります。 | 元に戻す単独のコマンドはありません。隔離した復元先でバックアップと対象の範囲を確認し、誤った場合は作業を停止して回復計画からやり直してください。 |
| 操作マスターの強制転送、`ntdsutil` のメタデータ削除、サーバー オブジェクトと DNS レコードの削除（[4.12節](#ch27-observe-first-dc-restore)） | 強制転送とメタデータ削除は、フォレスト全体の DC 一覧と複製に影響します。削除したメタデータとレコードは、旧 DC を再接続するだけでは元に戻りません。 | 稼働中の本番では実行せず、隔離した検証環境で行います。撤去した DC を再び使う場合は、OS を入れ直して新規に昇格します。作業前に、`netdom query fsmo` と `repadmin /replsummary` で役割の保持先と複製の状態を確かめます。 |
| `rIDAvailablePool` の引き上げと `invalidateRidPool` の実行（[4.14節](#ch27-observe-rid-set-pools-and-16654)） | 未割り当ての RID の開始位置を引き上げると元へ戻せません。無効化したローカルの RID プールは再利用されません。 | 稼働中の本番フォレストでは試さず、隔離した使い捨てのフォレストで手順を確かめます。 |

```powershell
# 第4部を始める前に、ad.example.com に試験用の親 OU を作成する（すでにある場合はそのまま使う）
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'Tests'" -SearchBase 'DC=ad,DC=example,DC=com' -SearchScope OneLevel)) {
    New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false
}
```

```powershell
# 第4部の確認をすべて終えたら、親 OU を削除する
Remove-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -Confirm:$false
```

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests` | 試験用の一時 OU を収める親 OU | [4.1節](#ch27-ho-tools) | [4.1節](#ch27-ho-tools)（第4部完了後に削除） |
| `demo.copy01` | 複製確認用の試験ユーザー | [4.4.1節](#ch27-screen-verify-22-01-section) | [4.4.1節](#ch27-screen-verify-22-01-section)（手順内で削除） |
| `deluser01` / `tombuser01` | Deleted と Recycled の比較用試験ユーザー（`contoso.net`） | [4.5.1節](#ch27-screen-verify-22-03-section) | [4.5.1節](#ch27-screen-verify-22-03-section)（手順内で削除・再削除。有効期間経過後に自動消去） |
| `LinkTest` / `demo-grp01`・`demo.link01` | リンク復元確認用の OU・グループ・ユーザー | [4.6.1節](#ch27-screen-verify-22-04-a-section) | [4.6.1節](#ch27-screen-verify-22-04-a-section)（`finally` で削除） |
| `RestoreTestOU` / `demo.child01` | 親子順復元確認用の OU とユーザー | [4.7節](#ch27-object-restore-checks) | [4.7節](#ch27-object-restore-checks)（`finally` で削除） |
| `ProtDelTest` / `demo.prot01` | 誤削除防止確認用の OU とユーザー | [4.7.2節](#ch27-observe-protected-deletion) | [4.7.2節](#ch27-observe-protected-deletion)（`finally` で削除） |
| `RecreateTest` / `demo-grp02`・`demo.recreate01` | 同じ名前での再作成・衝突確認用の OU・グループ・ユーザー | [4.8節](#ch27-observe-recreate-conflict) | [4.8節](#ch27-observe-recreate-conflict)（`finally` で削除） |
| `LinkRestoreTest` / `demo-recgrp01`・`demo.rec01` | 同時削除・復元確認用の OU・グループ・ユーザー | [4.9節](#ch27-observe-restore-group-and-member) | [4.9節](#ch27-observe-restore-group-and-member)（`finally` で削除） |
| `OU=Sales` / `sales01`・`Sales Team` | Authoritative Restore の確認に使う OU・ユーザー・グループ（`contoso.net`） | [4.11.1節](#ch27-screen-verify-22-07-a-section)〜[4.11.5節](#ch27-screen-verify-22-07-e-section) | [4.11.5節](#ch27-screen-verify-22-07-e-section)（確認後に検証用 OU ごと削除） |
| `FDC05` の `NTDS Settings`・サーバー オブジェクト・DNS レコード | 失われた旧 DC の残骸（`contoso.net`） | [4.12.4節](#ch27-screen-verify-55-02-d-section)〜[4.12.7節](#ch27-screen-verify-55-02-g-section) | [4.12.7節](#ch27-screen-verify-55-02-g-section)（手順内で削除） |
| `u-rid-before` / `u-rid-after2` | RID の払い出しを確かめる試験ユーザー | [4.14節](#ch27-observe-rid-set-pools-and-16654) | RID を確かめた隔離フォレストごと破棄 |

第2部・第3部の解説と、第4部の各確認節の対応は次のとおりです。

| 第2部・第3部の解説 | 対応する第4部の節 |
| --- | --- |
| [2.2 Recycle Bin を有効にする条件と不可逆性](#ch27-recycle-bin-enablement) | [4.2節](#ch27-observe-recycle-bin-enablement)（有効範囲）、[4.8節](#ch27-observe-recreate-conflict)（同じ名前での再作成と名前衝突） |
| [2.5 System State とフルサーバーバックアップ](#ch27-system-state-backup) | [4.3節](#ch27-observe-system-state-backup)（VSS ライター、バックアップ記録、通常モードの NTDS）、[4.10節](#ch27-observe-dsrm-state)（DSRM での NTDS 停止状態） |
| [2.1 回復手段を故障の種類で選ぶ](#ch27-recovery-selection) | [4.4節](#ch27-observe-recovery-selection)（誤削除が複製された範囲） |
| [2.3 削除されたオブジェクトの状態遷移](#ch27-deleted-object-states) | [4.5節](#ch27-observe-deleted-object-states)（Deleted と Recycled の属性）、[4.7節](#ch27-object-restore-checks)（復元対象と親の状態・誤削除防止） |
| [2.4 リンク属性の保持とグループメンバーシップ](#ch27-link-recovery) | [4.6節](#ch27-observe-link-recovery)（復元前後の SID とグループ所属）、[4.9節](#ch27-observe-restore-group-and-member)（グループとメンバーの同時削除・復元） |
| [2.6 Non-Authoritative Restore と Authoritative Restore](#ch27-restore-authority) | [4.11節](#ch27-observe-restore-authority)（Authoritative Restore の前後の複製メタデータと `ldifde`） |
| [2.7 フォレストの回復](#ch27-forest-recovery)（[2.7.3節](#ch27-forest-recovery-first-dc)〜[2.7.5節](#ch27-forest-recovery-redeploy)） | [4.12節](#ch27-observe-first-dc-restore)（強制転送、メタデータと DNS の整理後の役割と複製）、[4.14節](#ch27-observe-rid-set-pools-and-16654)（RID プールの無効化と引き上げ） |
| [2.8 SYSVOL の DFSR の回復](#ch27-dfsr-recovery) | [4.13節](#ch27-observe-sysvol-auth-sync-and-events)（`msDFSR-Options` と DFSR の初期同期イベント） |

<a id="ch27-observe-recycle-bin-enablement" name="ch27-observe-recycle-bin-enablement"></a>

### 4.2 Recycle Bin が有効な範囲を確認する

管理センターの表示と、構成 NC に記録された `EnabledScopes` を照合することで、有効化が全 DC へ複製されたかを確認できます（[2.2節](#ch27-recycle-bin-enablement)）。

<a id="ch27-screen-verify-22-02-a-section" name="ch27-screen-verify-22-02-a-section"></a>

#### 4.2.1 Recycle Bin が無効のときの管理センター

<a id="ch27-screen-verify-22-02-a" name="ch27-screen-verify-22-02-a"></a>

![画面27-8a Recycle Bin が無効のときの管理センター](../images/captures/VERIFY-27-02-a.png)

**画面27-8a**　Recycle Bin が無効のときの管理センター

<a id="ch27-screen-verify-22-02-b-section" name="ch27-screen-verify-22-02-b-section"></a>

#### 4.2.2 有効化を取り消せないことを示す警告

<a id="ch27-screen-verify-22-02-b" name="ch27-screen-verify-22-02-b"></a>

![画面27-8b 有効化の確認ダイアログで不可逆の警告を読む](../images/captures/VERIFY-27-02-b.png)

**画面27-8b**　有効化の確認ダイアログで不可逆の警告を読む

Recycle Bin が無効のフォレストで、Active Directory 管理センター（ADAC、`dsac.exe`）の左のナビゲーションペインで対象ドメインを選ぶと、[画面27-8a](#ch27-screen-verify-22-02-a)のように、右の `Tasks`（タスク）ペインのドメインの節に `Change domain controller`、`Raise the forest functional level`、`Raise the domain functional level`、`Enable Recycle Bin ...` が並びます。中央の一覧は Builtin から Users までの14件で、`Deleted Objects` はありません。ADAC は、Recycle Bin を有効にすると各ドメインパーティションの下に `Deleted Objects` コンテナーを表示するため[[2]](#ch27-ref-2)、ここにないことも Recycle Bin が無効であることを示しています。

`Enable Recycle Bin ...` を選ぶと、[画面27-8b](#ch27-screen-verify-22-02-b)の `Enable Recycle Bin Confirmation` ダイアログが開き、`Are you sure you want to perform this action? Once Recycle Bin has been enabled, it cannot be disabled.` と、一度有効にすると無効へ戻せないことを警告します。ボタンは OK と Cancel で、Cancel が選ばれた状態で開きます。OK を選ぶと有効になり、続いて、すべての DC への複製が終わるまで Recycle Bin が完全には機能しないことを知らせるダイアログが出ます[[2]](#ch27-ref-2)。

<a id="ch27-screen-verify-22-06-a-section" name="ch27-screen-verify-22-06-a-section"></a>

#### 4.2.3 有効化前後の Get-ADOptionalFeature を確認する

ドメインコントローラー上で、Recycle Bin 有効化の前後における `EnabledScopes` を確かめるコマンドです。

> [!WARNING]
> `Enable-ADOptionalFeature` による Recycle Bin の有効化は取り消せません。Enterprise Admins 権限で、必ず影響を分離できる環境のドメイン名前付けマスターに対してのみ実行してください。

```powershell
# 有効化前の確認
Get-ADOptionalFeature -Filter * -Server 'fdc01.contoso.net' |
    Select-Object Name, EnabledScopes, RequiredForestMode

# AD Recycle Bin を有効化し、構成 NC を双方向に複製して収束させる（取り消せない操作）
Enable-ADOptionalFeature -Identity 'Recycle Bin Feature' `
    -Scope ForestOrConfigurationSet -Target 'contoso.net' `
    -Server 'fdc01.contoso.net' -Confirm:$false
repadmin /replicate fdc03.contoso.net fdc01.contoso.net 'CN=Configuration,DC=contoso,DC=net'
repadmin /replicate fdc01.contoso.net fdc03.contoso.net 'CN=Configuration,DC=contoso,DC=net'

# 有効化後に 2 台の DC で長い DN を省略せず見比べる確認
$FormatEnumerationLimit = -1
Get-ADOptionalFeature -Filter * -Server 'fdc01.contoso.net' |
    Select-Object Name, EnabledScopes, RequiredForestMode | Format-List
Get-ADOptionalFeature -Filter * -Server 'fdc03.contoso.net' |
    Select-Object Name, EnabledScopes, RequiredForestMode | Format-List
```

<a id="ch27-screen-verify-22-06-a" name="ch27-screen-verify-22-06-a"></a>

![画面27-9a 有効化前の Get-ADOptionalFeature の出力](../images/captures/VERIFY-27-06-a.png)

**画面27-9a**　有効化前の Get-ADOptionalFeature の出力

<a id="ch27-screen-verify-22-06-b" name="ch27-screen-verify-22-06-b"></a>

![画面27-9b 有効化後に 2台の DC で読んだ出力](../images/captures/VERIFY-27-06-b.png)

**画面27-9b**　有効化後に 2台の DC で読んだ出力

有効化前の[画面27-9a](#ch27-screen-verify-22-06-a)では、`Recycle Bin Feature`（`RequiredForestMode : Windows2008R2Forest`）の `EnabledScopes` は `{}` と空です（`Privileged Access Management Feature` と `Database 32k Pages Feature` も同様に空です）。有効化と構成 NC の複製が完了した後の[画面27-9b](#ch27-screen-verify-22-06-b)では、`EnabledScopes` にフォレストの `CN=Partitions,CN=Configuration,...` とフォレスト内の各ドメインコントローラーの `CN=NTDS Settings,...` の DN が並び、2台目のドメインコントローラーに直接問い合わせても同じ値が返ることから、有効化が複製されたことが分かります。

AD Recycle Bin が無効（OFF）のときと有効（ON）のときの違いは次のとおりです（一度有効にすると無効へは戻せません）。

| 確認項目 | 無効（OFF・既定） | 有効（ON・`Enable-ADOptionalFeature` 後） |
| --- | --- | --- |
| `EnabledScopes` | `{}`（空） | `CN=Partitions` と全 DC の `CN=NTDS Settings` が登録される |
| ADAC の `Deleted Objects` | 表示されない | 各ドメイン配下に表示される |
| 削除直後のオブジェクト状態 | 属性を削った Tombstone になる | 全属性・リンク値を残した Deleted 状態になる |
| オンライン復元（`Restore-ADObject`） | 属性とグループ所属が戻らない | SID・GUID・属性・グループ所属をそのまま復元できる |

削除したユーザーの `isRecycled`・`Description`・`memberOf` とグループの `member` 件数、および `Restore-ADObject` 後の復元結果が Recycle Bin の無効時（Tombstone）と有効時（Deleted）でどう分かれるかの実測比較は、[第3章 4.6.5節](03-data-store.md#ch03-screen-verify-03-34)で確認できます。

<a id="ch27-observe-recycled-objects-query" name="ch27-observe-recycled-objects-query"></a>

<a id="ch27-observe-system-state-backup" name="ch27-observe-system-state-backup"></a>

### 4.3 バックアップの記録と通常モードの NTDS の状態を確認する

[2.5節](#ch27-system-state-backup)で説明した System State について、関係する VSS ライター、バックアップの記録、通常起動時の `NTDS` の状態を確かめます（DSRM での停止状態は[4.10節](#ch27-observe-dsrm-state)で確認します）。

<a id="ch27-screen-verify-22-08-a-section" name="ch27-screen-verify-22-08-a-section"></a>

#### 4.3.1 System State を構成する VSS ライター（前半）

DC 上の VSS ライターを一覧にし、`NTDS` と SYSVOL に関わるライターの状態を確かめます。

```text
vssadmin list writers
```

<a id="ch27-screen-verify-22-08-a" name="ch27-screen-verify-22-08-a"></a>

![画面27-10a System State を構成する VSS ライター（前半）](../images/captures/VERIFY-27-08-a.png)

**画面27-10a**　System State を構成する VSS ライター（前半）

<a id="ch27-screen-verify-22-08-b-section" name="ch27-screen-verify-22-08-b-section"></a>

#### 4.3.2 System State を構成する VSS ライター（後半と NTDS）

<a id="ch27-screen-verify-22-08-b" name="ch27-screen-verify-22-08-b"></a>

![画面27-10b System State を構成する VSS ライター（後半と NTDS）](../images/captures/VERIFY-27-08-b.png)

**画面27-10b**　System State を構成する VSS ライター（後半と NTDS）

[画面27-10a](#ch27-screen-verify-22-08-a)と[画面27-10b](#ch27-screen-verify-22-08-b)では、Windows Server Backup を導入済みの DC で `vssadmin list writers` を実行すると、SYSVOL を扱う `DFS Replication service writer`、`Registry Writer`、`System Writer`、および AD DS データベースを扱う `NTDS` ライターを含む11個の VSS ライターがすべて `State: [1] Stable`・`Last error: No error` で並んでいます。

<a id="ch27-screen-verify-22-08-c-section" name="ch27-screen-verify-22-08-c-section"></a>

#### 4.3.3 バックアップのバージョンと NC ごとのバックアップ時刻

<a id="ch27-observe-repadmin-showbackup" name="ch27-observe-repadmin-showbackup"></a>
<a id="ch27-screen-verify-22-16" name="ch27-screen-verify-22-16"></a>

バックアップ先の `E:` にあるバージョンの識別子と、DC に記録された各パーティションのバックアップ時刻（`dSASignature`）を並べて確かめます。

```powershell
wbadmin get versions -backupTarget:E:
repadmin /showbackup fdc03.contoso.net
```

<a id="ch27-screen-verify-22-08-c" name="ch27-screen-verify-22-08-c"></a>

![画面27-10c バックアップのバージョンと NC ごとのバックアップ時刻](../images/captures/VERIFY-27-08-c.png)

**画面27-10c**　バックアップのバージョンと NC ごとのバックアップ時刻

[画面27-10c](#ch27-screen-verify-22-08-c)の上段では、`wbadmin get versions -backupTarget:E:` がローカル時刻の `Backup time: 2026/11/17 18:44` と UTC 基準の `Version identifier: 11/17/2026-09:44`、`Can recover: ... System State` を返しています。復元の `-version:` には表示時刻から推測せず、この `Version identifier` の文字列をそのまま渡してください。下段の `repadmin /showbackup` では、5つの NC それぞれの `dSASignature` 属性メタデータに最終バックアップ日時と発生元 DC の `invocationId` が記録されており、ほかの DC からもバックアップ取得状況を監査できます[[13]](#ch27-ref-13)。

<a id="ch27-screen-verify-22-09-a-section" name="ch27-screen-verify-22-09-a-section"></a>

#### 4.3.4 通常モードでは NTDS が動いている

通常起動時のサインイン主体、`NTDS` サービス状態、`bcdedit` の `safeboot` の設定有無を確かめます。

```powershell
whoami
Get-Service NTDS | Select-Object Name, Status
bcdedit /enum '{current}' | Select-String 'identifier|safeboot'
```

<a id="ch27-screen-verify-22-09-a" name="ch27-screen-verify-22-09-a"></a>

![画面27-11 通常モードでは NTDS が動いている](../images/captures/VERIFY-27-09-a.png)

**画面27-11**　通常モードでは NTDS が動いている

<a id="ch27-observe-recovery-selection" name="ch27-observe-recovery-selection"></a>

### 4.4 誤削除が複製された範囲を確認する

同じアカウントの状態を DC ごとに確認します。誤削除が正常な複製でほかの DC にも届いた場合は、DC が残っていても回復手段が必要です（[2.1節](#ch27-recovery-selection)）。

<a id="ch27-screen-verify-22-01-section" name="ch27-screen-verify-22-01-section"></a>

#### 4.4.1 誤削除がほかの DC へ複製される様子

> [!WARNING]
> 検証用の一時ユーザーを作成・削除して複製します。本番のオブジェクトには実行せず、専用の検証用アカウント名で試してください。

```powershell
$u = 'demo.copy01'
New-ADUser -Name 'demo.copy01' -SamAccountName 'demo.copy01' -Server 'dc01.ad.example.com'
repadmin /syncall dc01.ad.example.com /AdeP
Get-ADUser -Identity 'demo.copy01' -Server 'dc02.ad.example.com' | Select-Object Name, DistinguishedName

Remove-ADUser -Identity 'demo.copy01' -Server 'dc01.ad.example.com' -Confirm:$false
repadmin /syncall dc01.ad.example.com /AdeP
try { Get-ADUser -Identity $u -Server 'dc02.ad.example.com' -ErrorAction Stop } catch { $_.Exception.Message }
try { Get-ADUser -Identity $u -Server 'dc01.ad.example.com' -ErrorAction Stop } catch { $_.Exception.Message }
```

<a id="ch27-screen-verify-22-01" name="ch27-screen-verify-22-01"></a>

![画面27-12 誤削除がほかの DC へ複製される様子](../images/captures/VERIFY-27-01.png)

**画面27-12**　誤削除がほかの DC へ複製される様子

テスト用のユーザーを 1台目のドメインコントローラー（`dc01`）で作成して 2台目（`dc02`）へ複製し、1台目で削除してもう一度複製してから両方の DC へ照会すると、[画面27-12](#ch27-screen-verify-22-01)のようになります。削除前は 2台目への `Get-ADUser` がユーザー名と DN を返しますが、1台目で `Remove-ADUser` を実行して `repadmin /syncall` で複製した後は、どちらの DC への問い合わせでも該当オブジェクトが見つからなくなります（`-Identity` 指定では `ADIdentityNotFoundException`）。2台目の DC は削除前のコピーを保持し続けるのではなく、1台目の削除を複製で受け取ります。Recycle Bin を有効にしても、通常の `Get-ADUser` で削除済みオブジェクトが見えない点は同じであり、削除済みオブジェクトを読むには `Get-ADObject` に `-IncludeDeletedObjects` を付けます（[画面27-14a](#ch27-screen-verify-22-04-a)）。

<a id="ch27-observe-deleted-object-states" name="ch27-observe-deleted-object-states"></a>

### 4.5 削除されたオブジェクトの状態を属性で確認する

<a id="ch27-screen-verify-22-19" name="ch27-screen-verify-22-19"></a>

削除済み（Deleted）と recycled の両方の状態について、`isDeleted`、`isRecycled`、および残っている属性数を比較します（[2.3節](#ch27-deleted-object-states)）。

<a id="ch27-screen-verify-22-03-section" name="ch27-screen-verify-22-03-section"></a>

#### 4.5.1 削除済みオブジェクトともう一度削除した recycled オブジェクトの属性

`Get-ADObject -IncludeDeletedObjects` は LDAP コントロール `1.2.840.113556.1.4.417`（`LDAP_SERVER_SHOW_DELETED_OID`）と `1.2.840.113556.1.4.2065`（`LDAP_SERVER_SHOW_DEACTIVATED_LINK_OID`）を付けますが、`1.2.840.113556.1.4.2064`（`LDAP_SERVER_SHOW_RECYCLED_OID`）[[18]](#ch27-ref-18)[[23]](#ch27-ref-23)は付けないため、recycled オブジェクト（`isRecycled=TRUE`）を返しません。両方の状態を並べて比較するには、`System.DirectoryServices.Protocols` で `1.2.840.113556.1.4.2064` も付けて `CN=Deleted Objects` を検索します。

> [!WARNING]
> 隔離フォレスト（`contoso.net`）に試験用ユーザー（`deluser01`・`tombuser01`）を作成して削除・再削除します。対象ドメインのユーザー作成・削除権限（Domain Admins など）で、影響を分離できる環境でのみ実行してください。削除・再削除したオブジェクトは有効期間経過後に自動消去されます。

```powershell
Add-Type -AssemblyName System.DirectoryServices.Protocols
function Get-DeletedEntry {
    param([string]$Server, [string]$DeletedObjectsDN, [string]$Filter)
    $conn = [System.DirectoryServices.Protocols.LdapConnection]::new($Server)
    $conn.Bind()
    try {
        $req = [System.DirectoryServices.Protocols.SearchRequest]::new(
            $DeletedObjectsDN, $Filter,
            [System.DirectoryServices.Protocols.SearchScope]::OneLevel, $null
        )
        # 1.2.840.113556.1.4.417 = SHOW_DELETED, 1.2.840.113556.1.4.2064 = SHOW_RECYCLED
        [void]$req.Controls.Add([System.DirectoryServices.Protocols.DirectoryControl]::new('1.2.840.113556.1.4.417', $null, $false, $true))
        [void]$req.Controls.Add([System.DirectoryServices.Protocols.DirectoryControl]::new('1.2.840.113556.1.4.2064', $null, $false, $true))
        $resp = [System.DirectoryServices.Protocols.SearchResponse]$conn.SendRequest($req)
        foreach ($e in $resp.Entries) {
            [pscustomobject]@{
                RDN            = $e.Attributes['msDS-LastKnownRDN'][0]
                isDeleted      = $e.Attributes['isDeleted'][0]
                isRecycled     = if ($e.Attributes.Contains('isRecycled')) { $e.Attributes['isRecycled'][0] } else { $null }
                department     = if ($e.Attributes.Contains('department')) { $e.Attributes['department'][0] } else { $null }
                AttributeCount = $e.Attributes.Count
            }
        }
    } finally { $conn.Dispose() }
}

$srv = 'fdc01.contoso.net'
Get-ADOptionalFeature 'Recycle Bin Feature' -Server $srv | Select-Object Name, EnabledScopes | Format-List

# 比較用の 2 ユーザーを一時作成して削除し、tombuser01 のみ削除済みオブジェクトを再削除して recycled 状態へ進める
if (-not (Get-DeletedEntry -Server $srv -DeletedObjectsDN 'CN=Deleted Objects,DC=contoso,DC=net' -Filter '(|(msDS-LastKnownRDN=deluser01)(msDS-LastKnownRDN=tombuser01))')) {
    New-ADUser -Name 'deluser01'  -SamAccountName 'deluser01'  -Department 'Sales' -Enabled $false -Server $srv
    New-ADUser -Name 'tombuser01' -SamAccountName 'tombuser01' -Department 'Sales' -Enabled $false -Server $srv
    Remove-ADUser -Identity 'deluser01'  -Server $srv -Confirm:$false
    Remove-ADUser -Identity 'tombuser01' -Server $srv -Confirm:$false
    Get-ADObject -Filter "msDS-LastKnownRDN -eq 'tombuser01' -and isDeleted -eq `$true" -IncludeDeletedObjects -Server $srv |
        Select-Object -First 1 | Remove-ADObject -Server $srv -Confirm:$false
}

Get-DeletedEntry -Server $srv -DeletedObjectsDN 'CN=Deleted Objects,DC=contoso,DC=net' `
    -Filter '(|(msDS-LastKnownRDN=deluser01)(msDS-LastKnownRDN=tombuser01))'
```

<a id="ch27-screen-verify-22-03" name="ch27-screen-verify-22-03"></a>

![画面27-13 削除済みオブジェクトと、もう一度削除した recycled オブジェクトの属性](../images/captures/VERIFY-27-03.png)

**画面27-13**　削除済みオブジェクトと、もう一度削除した recycled オブジェクトの属性

Recycle Bin が有効なフォレストで、`department` に `Sales` を設定したユーザーを 2人（`deluser01` と `tombuser01`）作成して削除し、`tombuser01` だけ削除済みオブジェクトに対してもう一度 `Remove-ADObject` を実行した結果が[画面27-13](#ch27-screen-verify-22-03)です。1回だけ削除した `deluser01` は `isDeleted` が `TRUE` で `isRecycled` は空であり、`LastKnownParent`、`msDS-LastKnownRDN`、`department`（`Sales`）、`objectSid` を含む 28個の属性（`AttributeCount : 28`）が残っています。一方、もう一度削除した `tombuser01` は `isRecycled` が `TRUE` になり、`department` などの属性が取り除かれて属性数が `17` に減っています。削除済みオブジェクトの有効期間を過ぎたオブジェクトもこの `tombuser01` と同じ recycled 状態に移るため、Recycle Bin では完全復元できなくなります[[14]](#ch27-ref-14)。

<a id="ch27-observe-link-recovery" name="ch27-observe-link-recovery"></a>

### 4.6 復元前後の SID とグループ所属を確認する

[2.4節](#ch27-link-recovery)のリンク属性を、削除の前、削除済みの状態、復元の後で比較します。表示からリンクが消えることと、リンクそのものが失われることは別です。

<a id="ch27-screen-verify-22-04-a-section" name="ch27-screen-verify-22-04-a-section"></a>

#### 4.6.1 削除前・削除中・復元後の SID と memberOf の比較

> [!WARNING]
> 検証用 OU・グループ・ユーザーを一時作成して削除・復元します。確認後は `finally` で検証用 OU ごと削除して元に戻してください。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou = "OU=LinkTest,$base"
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'LinkTest'" -SearchBase $base)) {
    New-ADOrganizationalUnit -Name 'LinkTest' -Path $base -ProtectedFromAccidentalDeletion $false
}
$grpName = 'demo-grp01'
$usrName = 'demo.link01'
try {
    New-ADGroup -Name $grpName -GroupScope Global -Path $ou
    New-ADUser -Name $usrName -SamAccountName $usrName -Path $ou -Enabled $false
    Add-ADGroupMember -Identity $grpName -Members $usrName

    # 削除前の確認
    Get-ADUser -Filter "Name -eq '$usrName'" -Properties MemberOf | Select-Object Name, SID, ObjectGUID, MemberOf
    Get-ADGroup -Filter "Name -eq '$grpName'" -Properties Member | Select-Object Name, Member

    # 削除直後の確認（ユーザーは Deleted Objects 内、グループの Member は空に見える）
    Remove-ADUser -Identity $usrName -Confirm:$false
    Get-ADObject -Filter "msDS-LastKnownRDN -eq '$usrName'" -IncludeDeletedObjects `
        -Properties objectSid, memberOf, lastKnownParent |
        Format-List Name, ObjectGUID, objectSid, memberOf, lastKnownParent
    Get-ADGroup -Filter "Name -eq '$grpName'" -Properties Member | Select-Object Name, Member

    # Restore-ADObject でユーザー 1 件だけを復元した後の確認
    Get-ADObject -Filter "msDS-LastKnownRDN -eq '$usrName'" -IncludeDeletedObjects -Properties whenChanged |
        Sort-Object whenChanged -Descending | Select-Object -First 1 | Restore-ADObject
    Get-ADUser -Filter "Name -eq '$usrName'" -Properties MemberOf | Select-Object Name, SID, ObjectGUID, MemberOf
    Get-ADGroup -Filter "Name -eq '$grpName'" -Properties Member | Select-Object Name, Member
} finally {
    Remove-ADUser -Identity $usrName -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADGroup -Identity $grpName -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch27-screen-verify-22-04-a" name="ch27-screen-verify-22-04-a"></a>

![画面27-14a 削除前と削除中の SID と memberOf](../images/captures/VERIFY-27-04-a.png)

**画面27-14a**　削除前と削除中の SID と memberOf

グローバルグループ（例：`demo-grp01`）のメンバーにしたユーザー（例：`demo.link01`）を削除して復元し、各時点でユーザーの `SID`、`ObjectGUID`、`MemberOf` とグループの `Member` を確認すると、[画面27-14a](#ch27-screen-verify-22-04-a)・[画面27-14b](#ch27-screen-verify-22-04-b)のようになります。削除の前（[画面27-14a](#ch27-screen-verify-22-04-a)の上半分）は、SID の RID が1166、`ObjectGUID` が `6a5609f5-…` で、`MemberOf` が対象グループを指し、グループの `Member` にも対象ユーザーがあります。削除した後に `Get-ADObject -IncludeDeletedObjects` で削除されたオブジェクトを確認すると、名前に `DEL:` と GUID が付きますが、`ObjectSid`（RID 1166）、`ObjectGUID`、`MemberOf` は削除の前と同じ値で読め、`LastKnownParent` は元の OU を指します。一方、グループの `Member` は `{}` と空になります。削除されたオブジェクトへのリンクは、通常の検索では見えなくなりますが、失われてはいないことが分かります。

<a id="ch27-screen-verify-22-04-b" name="ch27-screen-verify-22-04-b"></a>

![画面27-14b 復元後に SID と memberOf が同じに戻る](../images/captures/VERIFY-27-04-b.png)

**画面27-14b**　復元後に SID と memberOf が同じに戻る

[画面27-14b](#ch27-screen-verify-22-04-b)では、`Restore-ADObject` でこのユーザー1件だけを復元すると、SID（RID 1166）と `ObjectGUID` は削除の前と同じで、`MemberOf` は対象グループに、グループの `Member` は対象ユーザーに戻っています。グループを操作しなくても、ユーザーを復元しただけで所属が戻ります。

削除前・削除中・復元後の変化をまとめると次のとおりです。

| 段階 | `SID` / `ObjectGUID` | ユーザーの `MemberOf` | グループの `Member` | 通常の `Get-ADUser` |
| --- | --- | --- | --- | --- |
| 削除前（Live） | RID `1166` / `6a5609f5-...` | 対象グループ（例：`demo-grp01`） | 対象ユーザー（例：`demo.link01`） | 取得できる |
| 削除直後（Deleted） | 同じ値のまま残る | 対象グループが内部に残る | `{}`（空に見える） | 見つからない（`-IncludeDeletedObjects` が必要） |
| 復元後（Live） | 削除前と完全に同一 | 対象グループへ復帰 | 対象ユーザーへ自動復帰 | 取得できる |

<a id="ch27-object-restore-checks" name="ch27-object-restore-checks"></a>

### 4.7 Recycle Bin の復元対象と親の状態を確認する

Recycle Bin で復元する前の確認と分岐を[図27-14](#figure-27-recovery-recycle-bin-15)に示します。

<a id="figure-27-recovery-recycle-bin-15" name="figure-27-recovery-recycle-bin-15"></a>

![図27-14 Recycle Bin で復元する前の判断](../images/27-recovery-recycle-bin-15.png)

**図27-14**　Recycle Bin で復元する前の判断

[図27-14](#figure-27-recovery-recycle-bin-15)のとおり、復元の前に「原因が誤削除だけか」「Recycle Bin が有効で対象が有効期間内にあるか」「元の親オブジェクトが存在するか」の3点を順に確かめます。3つすべてを満たすと、対象だけを復元できます。原因が誤削除だけでなければ、原因への対処を先に行います。Recycle Bin が無効、または有効期間を過ぎている場合は、Authoritative Restore を選びます。元の親も削除されている場合は、親から順に復元します。次の一覧では、手順1・2・4 がこの3つの判断にあたります。

1. フォレストが正常か、原因が誤削除だけかを確かめます。侵害やデータの破損が広がっている場合は、1件だけの復元より先に、原因への対処を行ってください。原因が残っていると、復元しても同じことが起きるからです。
2. Recycle Bin が有効か、対象のドメインとパーティション、削除の時点、対象が有効期間の中にあるかを確かめます。
3. objectGUID、元の DN と親、オブジェクトの種類、SID、関係するグループ、削除した操作の監査の記録を使って、対象を絞り込みます。
4. 元の親が存在するかを確かめます。親も削除済みなら、上の親から順に復元するか、承認を得て同じ NC の中の別の場所へ戻します。別のドメインや別の NC へは戻せません。
5. 名前の衝突、作り直された別のオブジェクト、保護されたアカウント（特権グループのメンバーなど）、外部のアプリケーションとの同期を確かめます。
6. [4.7.1節](#ch27-object-restore-checks-d8702cb)の権限（NC のルートでの `Reanimate-Tombstones`、名前の変更に必要な権限、復元先の親での対象クラスに対する `CREATE_CHILD`）を持つアカウントで、ADAC または `Restore-ADObject` を使って対象だけを復元します。
7. 配下も削除されている場合は、親、直接の子、さらにその下の順に復元して状態を確かめます（OU を戻しただけでは配下は復元されません）。
8. 復元したオブジェクトの GUID と SID、属性、リンク、ACL、所有者、継承、グループ所属、複製の状態を確かめます。
9. 対象の利用者で新しくログオンして業務の操作を試し、変更した権限が反映されていることを確かめます（既存のトークンには復元結果が反映されません）。
10. 誤削除の原因を直し、広すぎる Delete や Full Control の権限、管理の手順（ワークフロー）、誤削除防止を見直します。

ADAC が扱えるのはドメインパーティションだけなので、構成パーティションや DomainDnsZones・ForestDnsZones のパーティションで削除されたオブジェクトは、ADAC では復元できず、`Restore-ADObject` を使います。スキーマパーティションのオブジェクトは、そもそも削除できません[[2]](#ch27-ref-2)。また、ADAC が1つのコンテナーから取得して表示するオブジェクトの数は、既定で20,000件に制限されています（Manage メニューの Management List Options で100,000件まで増やせます）。Deleted Objects にそれより多くのオブジェクトがあると一覧に全部は表示されないので、見つからないからといって削除されたオブジェクトが存在しないとは判断せず、Search under this node でサーバー側の検索を使います[[2]](#ch27-ref-2)。

ADAC で複数のオブジェクトを選んで復元すると、選んだ範囲の中で親が子より先になるように並べ替えますが、これは「できる限り」の処理です。親の一部が選択に含まれていない場合や、親の復元が失敗した場合は、子の復元が期待どおりにいきません。親を復元した後は、配下を別の操作として復元します[[2]](#ch27-ref-2)。削除されたオブジェクトを絞り込まずに `Get-ADObject` ですべて取り出し、そのまま `Restore-ADObject` に渡す一括の処理は行わないでください。意図して削除したアカウントまで復活させてしまうからです。

親オブジェクトも削除されているときの復元の順序を、具体例で[図27-15](#figure-27-recovery-recycle-bin-08)に示します。

<a id="figure-27-recovery-recycle-bin-08" name="figure-27-recovery-recycle-bin-08"></a>

![図27-15 親から順に復元する](../images/27-recovery-recycle-bin-08.png)

**図27-15**　親から順に復元する

[図27-15](#figure-27-recovery-recycle-bin-08)が表すのは、親子関係にあるオブジェクトを復元する順序の制約です。親の `RestoreTestOU` が削除されたまま子オブジェクトだけを先に復元しようとしても失敗します。まず親の OU を復元すると OU 自体は戻りますが、その配下にあったオブジェクトまでは自動では戻りません。親が復元された状態で子を改めて復元することで、元の親である `RestoreTestOU` の配下へ正しく戻ります。次のコードと[画面27-15a](#ch27-screen-verify-22-05-a)・[画面27-15b](#ch27-screen-verify-22-05-b)は、同じ例を実際に実行した結果です。

> [!WARNING]
> 次の例は試験用の OU とユーザーを一時作成して削除・復元します。影響を分離できる環境で実行し、`finally` で検証用 OU ごと削除して元に戻してください。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou = "OU=RestoreTestOU,$base"
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'RestoreTestOU'" -SearchBase $base)) {
    New-ADOrganizationalUnit -Name 'RestoreTestOU' -Path $base -ProtectedFromAccidentalDeletion $false
}
try {
    New-ADUser -Name 'demo.child01' -SamAccountName 'demo.child01' -Path $ou -Enabled $false
    Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false

    # 削除済みの親 OU と子ユーザーの LastKnownParent を確認
    $ouDel = Get-ADObject -Filter "msDS-LastKnownRDN -eq 'RestoreTestOU'" -IncludeDeletedObjects -Properties lastKnownParent, whenChanged |
        Sort-Object whenChanged -Descending | Select-Object -First 1
    $ouDel | Format-List Name, ObjectGUID, lastKnownParent, whenChanged
    $childDel = Get-ADObject -Filter "msDS-LastKnownRDN -eq 'demo.child01' -and lastKnownParent -eq '$($ouDel.DistinguishedName)'" -IncludeDeletedObjects -Properties lastKnownParent, whenChanged |
        Sort-Object whenChanged -Descending | Select-Object -First 1
    $childDel | Format-List Name, ObjectGUID, lastKnownParent

    # 1) 親が削除済みのまま子を復元しようとすると失敗する
    try { Restore-ADObject -Identity $childDel.ObjectGUID -ErrorAction Stop } catch { $_.Exception.Message }

    # 2) 親 OU を先に復元してから 3) 子ユーザーを復元する
    Restore-ADObject -Identity $ouDel.ObjectGUID
    @(Get-ADObject -Filter * -SearchBase $ou -SearchScope OneLevel).Count
    Restore-ADObject -Identity $childDel.ObjectGUID
    Get-ADUser -Identity 'demo.child01' | Select-Object Name, DistinguishedName
} finally {
    Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch27-screen-verify-22-05-a" name="ch27-screen-verify-22-05-a"></a>

![画面27-15a 削除した OU と子の LastKnownParent](../images/captures/VERIFY-27-05-a.png)

**画面27-15a**　削除した OU と子の LastKnownParent

OU `RestoreTestOU` とその下のユーザー `demo.child01` を作り、OU ごと削除してから、子の復元（失敗）、OU の復元、子の復元の順に実行すると、[画面27-15a](#ch27-screen-verify-22-05-a)・[画面27-15b](#ch27-screen-verify-22-05-b)のようになります。`New-ADOrganizationalUnit` で作った OU は、既定で誤削除防止が有効です[[17]](#ch27-ref-17)。この例では、削除できるように作成時に `-ProtectedFromAccidentalDeletion $false` を指定しています。[画面27-15a](#ch27-screen-verify-22-05-a)のように、削除済みの親 OU の `LastKnownParent` は元の親 OU を指し、子ユーザーの `LastKnownParent` は `OU=…\0ADEL:…,CN=Deleted Objects,…` として削除済みの親 OU を指しています（同じ名前で過去に別 OU 配下で削除されたオブジェクトが存在する場合は名前だけの検索に混ざるため、`LastKnownParent` と `whenChanged` で今回の対象を特定します）。

<a id="ch27-screen-verify-22-05-b" name="ch27-screen-verify-22-05-b"></a>

![画面27-15b 親 OU が削除済みだと子は復元できない](../images/captures/VERIFY-27-05-b.png)

**画面27-15b**　親 OU が削除済みだと子は復元できない

[画面27-15b](#ch27-screen-verify-22-05-b)では、`LastKnownParent` で今回の OU に絞り込んでから、まず子に `Restore-ADObject` を実行すると、`The operation could not be performed because the object's parent is either uninstantiated or deleted` で失敗します。OU を復元しても、その下を `Get-ADObject` で調べると `children: 0` で、配下は戻っていません。子をもう一度復元すると、元の OU の下に戻ります。親を復元すると、子の `LastKnownParent` は復元された親を指すように変わる[[2]](#ch27-ref-2)ので、2回目の復元は成功します。親から順に復元する必要があること、OU を戻しただけでは配下は戻らないこと、`LastKnownParent` が復元先の手がかりになることが分かります。

<a id="ch27-object-restore-checks-d8702cb" name="ch27-object-restore-checks-d8702cb"></a>

#### 4.7.1 復元に必要な権限と同じ NC という制約

Recycle Bin を有効にする権限、削除されたオブジェクトを検索・閲覧する権限、復元（undelete）を実行する権限は、それぞれ別のものです。DC で最初に行われる復元（発生元の復元。複製で受け取る復元には権限の確認がない）には、次の3つの権限が必要です[[9]](#ch27-ref-9)。

|設定先|必要な権利|意味|
|---|---|---|
|対象が属する NC のルート|Reanimate-Tombstones の制御アクセス権|その NC での復活の操作を認可する|
|復元対象オブジェクト|名前の変更（rename）に必要な権限|通常の名前の変更では `name` 属性への書き込み（RIGHT_DS_WRITE_PROPERTY）など。該当する追加の条件も評価される|
|復元先の親コンテナー|対象の objectClass についての CREATE_CHILD|その種類のオブジェクトをその親の下に置くことを認可する|

**通常の Modify DN による移動と異なり、復元では対象の DELETE や元の親の DELETE_CHILD が不要です。**[[9]](#ch27-ref-9)[[10]](#ch27-ref-10) そのため、復元の担当者へ削除権限を渡さずに、名前変更の権限・復元先コンテナーでの作成権限・NC ルートの Reanimate-Tombstones を組み合わせて委任できます。一方で、削除されたオブジェクトの閲覧・検索権限や復元後の管理権限は別個の権利です。NC ルートの `Reanimate-Tombstones` だけでは、どの親の下へも任意のクラスのオブジェクトを戻せるわけではなく、復元先の親での対象のクラスについての `CREATE_CHILD` も必要です。

権限とは別に、復元には配置と整合性の制約があります。復元先の親は**同じ NC の中**に限定され、NC をまたいだ移動や接続中ユーザー自身の復元は拒否されます[[11]](#ch27-ref-11)。ADAC の Restore To も、同じ NC 内の別 OU などへ戻す機能です。このほか、次の条件が検証されます[[11]](#ch27-ref-11)。

- 対象が復元可能な状態であること（Recycle Bin 有効時は `isRecycled` 未設定の削除済みオブジェクト）
- スキーマの属性規則を満たすこと
- 新しい DN が文字列形式で指定されていること
- [ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）と[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）が一意であること
- リンク処理が進行中でないこと

これらの制約を満たさなければ Full Control を与えても復元は失敗するため、権限と制約を分けて調べます。権限と制約を[図27-16](#figure-27-recovery-recycle-bin-09)に示します。

<a id="figure-27-recovery-recycle-bin-09" name="figure-27-recovery-recycle-bin-09"></a>

![図27-16 復元に必要な権限と制約](../images/27-recovery-recycle-bin-09.png)

**図27-16**　復元に必要な権限と制約

[図27-16](#figure-27-recovery-recycle-bin-09)から読み取れるように、同一のドメイン NC 内でオブジェクトを復元するには、NC ルートに対する `Reanimate-Tombstones`、復元対象の名前変更に関わる権限、そして復元先の親コンテナーに対する `CREATE_CHILD` の3つの権限が必要です。一方で、対象への `DELETE` や元の親に対する `DELETE_CHILD` は不要です。さらに、これらの権限がそろっていても、同一 NC 内であることや UPN・SPN の一意性といった制約を満たしていなければ復元は成功しません。

復元を実行する前に、ドメインコントローラーまたはリモートサーバー管理ツール（RSAT）導入済み管理端末の PowerShell から、対象オブジェクトの `lastKnownParent`、親コンテナーの存否、NC ルート上の `Reanimate-Tombstones` 許可、および実行アカウントの所属グループを次の読み取り専用コマンドで確認できます。

```powershell
# 確認コマンドの例：復元対象の親・NC・Reanimate-Tombstones 権限と自分の所属グループを事前確認する（読み取り専用）
$dse     = Get-ADRootDSE
$domDn   = $dse.defaultNamingContext
$cfgDn   = $dse.configurationNamingContext
$delObjs = Get-ADObject -SearchBase "CN=Deleted Objects,$domDn" -IncludeDeletedObjects `
    -LDAPFilter '(&(isDeleted=TRUE)(!(isRecycled=TRUE)))' -Properties lastKnownParent, msDS-LastKnownRDN
$delObjs | Select-Object -First 5 Name, ObjectClass, lastKnownParent,
    @{ n = 'ParentExists'; e = { [bool](Get-ADObject -LDAPFilter '(objectClass=*)' -SearchBase $_.lastKnownParent -SearchScope Base -ErrorAction SilentlyContinue) } } |
    Format-Table -AutoSize

$reanimateGuid = (Get-ADObject -SearchBase "CN=Extended-Rights,$cfgDn" -LDAPFilter '(cn=Reanimate-Tombstones)' -Properties rightsGuid).rightsGuid
(Get-Acl "AD:\$domDn").Access |
    Where-Object { $_.ObjectType -eq [guid]$reanimateGuid -or $_.ActiveDirectoryRights.ToString() -match 'GenericAll' } |
    Select-Object IdentityReference, AccessControlType, ActiveDirectoryRights -Unique |
    Format-Table -AutoSize
whoami /groups /fo table
```

<a id="ch27-observe-protected-deletion" name="ch27-observe-protected-deletion"></a>

#### 4.7.2 誤削除防止（ProtectedFromAccidentalDeletion）の ON / OFF で変わる削除の挙動

オブジェクトの誤削除を未然に防ぐ設定が、**誤削除防止**（`ProtectedFromAccidentalDeletion`）です。この設定をオン（`$true`）にしたときとオフ（`$false`）にしたときでは、オブジェクトの ACL に入る ACE と削除コマンドの成否が次のように切り替わります。

| `ProtectedFromAccidentalDeletion` | オブジェクトの ACL に入る設定 | `Remove-ADUser` 実行時の動作 |
| --- | --- | --- |
| ON（`$true`） | `Everyone` に対する削除拒否（Deny `Delete` / `DeleteTree`）の ACE が入る | Domain Admins でも `Access is denied` で削除が拒否される |
| OFF（`$false`） | 上記の拒否 ACE が外れる | 同じ `Remove-ADUser` コマンドが成功し、削除が実行される |

検証用 OU に一時ユーザーを作ってオン／オフの動作差を確かめ、確認後に検証用 OU ごと削除して元へ戻す手順は次のとおりです。

> [!WARNING]
> 検証用 OU と一時ユーザーを作成・削除します。本番の OU やユーザーには実行せず、確認後は検証用 OU ごと片付けてください。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou = "OU=ProtDelTest,$base"
$protDn = "CN=demo.prot01,$ou"
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'ProtDelTest'" -SearchBase $base)) {
    New-ADOrganizationalUnit -Name 'ProtDelTest' -Path $base -ProtectedFromAccidentalDeletion:$false
}
try {
    # 1) 誤削除防止 ON（$true）でテストユーザーを作成し、削除が拒否されることを確かめる
    New-ADUser -Name 'demo.prot01' -SamAccountName 'demo.prot01' -Path $ou -Enabled $false
    Set-ADObject -Identity $protDn -ProtectedFromAccidentalDeletion $true
    try {
        Remove-ADUser -Identity 'demo.prot01' -Confirm:$false -ErrorAction Stop
    } catch {
        "[ON: protected] $($_.Exception.Message)"
    }

    # 2) 誤削除防止を OFF（$false）へ切り替え、同じ削除コマンドが成功することを確かめる
    Set-ADObject -Identity $protDn -ProtectedFromAccidentalDeletion $false
    Remove-ADUser -Identity 'demo.prot01' -Confirm:$false
    '[OFF: unprotected] delete succeeded'
} finally {
    # 3) 元に戻す（保護解除のうえ検証用オブジェクトと OU を削除）
    Set-ADObject -Identity $protDn -ProtectedFromAccidentalDeletion $false -ErrorAction SilentlyContinue
    Remove-ADUser -Identity 'demo.prot01' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

確かめると、ON（`$true`）の状態では `Everyone` への削除拒否 ACE が優先されるため `Remove-ADUser` が Access Denied で止まり、OFF（`$false`）へ切り替えた直後に同じ `Remove-ADUser` が成功します。OU を新規作成するときは既定で誤削除防止が ON になりますが、ユーザーやグループは既定で OFF のため、重要なアカウントや共有グループにも意図的に ON を付けておくと誤操作の歯止めになります。

<a id="ch27-observe-recreate-conflict" name="ch27-observe-recreate-conflict"></a>

### 4.8 同じ名前での再作成による別主体化と Recycle Bin 復元時の名前衝突を確認する

[2.2節](#ch27-recycle-bin-enablement)と[4.7節](#ch27-object-restore-checks)の挙動を確かめるため、試験用 OU にグループとユーザーを作成して所属させた後、ユーザーを削除して同じ名前で作り直します。作り直したユーザーの SID・GUID が別になりグループ所属が戻らないことと、同名オブジェクトがある状態で元の削除済みオブジェクトに `Restore-ADObject` を実行すると名前衝突エラーになることを確認します。

> [!WARNING]
> 検証用 OU と一時オブジェクトを作成・削除するため状態が変わる操作です。確認後は試験用 OU ごと削除して元に戻してください。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou = "OU=RecreateTest,$base"
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'RecreateTest'" -SearchBase $base)) {
    New-ADOrganizationalUnit -Name 'RecreateTest' -Path $base -ProtectedFromAccidentalDeletion:$false
}
try {
    New-ADGroup -Name 'demo-grp02' -GroupScope Global -Path $ou
    New-ADUser -Name 'demo.recreate01' -SamAccountName 'demo.recreate01' -Path $ou -Enabled $false
    Add-ADGroupMember -Identity 'demo-grp02' -Members 'demo.recreate01'
    $u1 = Get-ADUser -Identity 'demo.recreate01' -Properties MemberOf
    "[1 orig] SID=$($u1.SID) GUID=$($u1.ObjectGUID) MemberOf=$($u1.MemberOf.Count)"

    Remove-ADUser -Identity 'demo.recreate01' -Confirm:$false
    New-ADUser -Name 'demo.recreate01' -SamAccountName 'demo.recreate01' -Path $ou -Enabled $false
    $u2 = Get-ADUser -Identity 'demo.recreate01' -Properties MemberOf
    "[2 new ] SID=$($u2.SID) GUID=$($u2.ObjectGUID) MemberOf=$($u2.MemberOf.Count) grpMembers=$(@(Get-ADGroupMember -Identity 'demo-grp02').Count)"

    $del = Get-ADObject -Filter "msDS-LastKnownRDN -eq 'demo.recreate01'" -IncludeDeletedObjects -Properties objectSid, lastKnownParent, whenChanged |
        Sort-Object whenChanged -Descending | Select-Object -First 1
    "[deleted] GUID=$($del.ObjectGUID) SID=$($del.objectSid)"
    try { Restore-ADObject -Identity $del.ObjectGUID } catch { '[restore conflict] ' + $_.Exception.Message }
} finally {
    Remove-ADUser -Identity 'demo.recreate01' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADGroup -Identity 'demo-grp02' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch27-screen-verify-22-10" name="ch27-screen-verify-22-10"></a>

![画面27-16 同じ名前での再作成による別 SID/GUID 化と Restore-ADObject の名前衝突エラー](../images/captures/VERIFY-27-10.png)

**画面27-16**　同じ名前での再作成による別 SID/GUID 化と Restore-ADObject の名前衝突エラー

[画面27-16](#ch27-screen-verify-22-10)では、元のユーザー（SID 末尾 `1428`・GUID `e3e29415-...`・`MemberOf=1`）を削除して同名で作り直すと、別の SID（末尾 `1429`）と別の GUID（`24677e10-...`）になり、`MemberOf=0`・`grpMembers=0` で所属は戻りません。一方、元のオブジェクトは `Deleted Objects` に残っており、同名ユーザーが存在するまま `Restore-ADObject` を実行すると `An attempt was made to add an object to the directory with a name that is already in use` で失敗します。誤削除の後に慌てて同名アカウントを作り直すと、元のオブジェクトを同じ名前では復元できません。再作成側を改名または削除するか、`Restore-ADObject` の `-NewName` で別の名前を指定して復元します[[39]](#ch27-ref-39)。

<a id="ch27-observe-restore-group-and-member" name="ch27-observe-restore-group-and-member"></a>

### 4.9 グループとメンバーを両方削除した後に復元してメンバーリンクが戻ることを確認する

[2.4節](#ch27-link-recovery)のリンク属性保持を確かめるため、試験用 OU に一時ユーザーとグループを作成して所属させた後、ユーザーとグループの両方を削除し、続けて両方を `Restore-ADObject` で復元するとグループ所属のリンクも元に戻ることを確認します。

> [!WARNING]
> 一時 OU・ユーザー・グループを作成して削除・復元します。確認後は `finally` ブロックで試験用 OU ごと削除して元に戻してください。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
$ou = "OU=LinkRestoreTest,$base"
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'LinkRestoreTest'" -SearchBase $base)) {
    New-ADOrganizationalUnit -Name 'LinkRestoreTest' -Path $base -ProtectedFromAccidentalDeletion $false
}
try {
    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    $u = New-ADUser -Name 'demo.rec01' -Path $ou -AccountPassword $pw -Enabled $false -PassThru
    $g = New-ADGroup -Name 'demo-recgrp01' -Path $ou -GroupScope Global -PassThru
    Add-ADGroupMember -Identity 'demo-recgrp01' -Members 'demo.rec01'
    Remove-ADUser -Identity 'demo.rec01' -Confirm:$false
    Remove-ADGroup -Identity 'demo-recgrp01' -Confirm:$false
    Restore-ADObject $u.ObjectGUID
    Restore-ADObject $g.ObjectGUID
    [pscustomobject]@{
        RestoredGroup = (Get-ADGroup $g.ObjectGUID).Name
        Members       = ((Get-ADGroupMember $g.ObjectGUID).Name -join ',')
    } | Format-List
} finally {
    Remove-ADUser -Identity 'demo.rec01' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADGroup -Identity 'demo-recgrp01' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch27-screen-verify-22-13" name="ch27-screen-verify-22-13"></a>

![画面27-17 ユーザーとグループを削除後に Restore-ADObject で復元したメンバー一覧確認](../images/captures/VERIFY-27-13.png)

**画面27-17**　ユーザーとグループを削除後に Restore-ADObject で復元したメンバー一覧確認

[画面27-17](#ch27-screen-verify-22-13)では、ユーザーとグループの双方を削除した後でも、両オブジェクトを `Restore-ADObject` で復元すれば非アクティブ化されていたリンク値が再び有効化され、`RestoredGroup` の `Members` に元のユーザーが自動的に戻ることが確認できます（片方だけを復元した段階では相手が削除済みのままなのでメンバーには現れません）。

<a id="ch27-observe-dsrm-state" name="ch27-observe-dsrm-state"></a>

### 4.10 DSRM での NTDS 停止状態を確認する

[2.5節](#ch27-system-state-backup)の System State 復元に使うディレクトリサービス復元モード（DSRM）へ切り替えたときの、`NTDS` サービスの停止状態とデスクトップ表示を確かめます。

<a id="ch27-screen-verify-22-09-b-section" name="ch27-screen-verify-22-09-b-section"></a>

#### 4.10.1 DSRM では NTDS が止まっている

<a id="ch27-observe-bcdedit-dsrepair-syntax" name="ch27-observe-bcdedit-dsrepair-syntax"></a>
<a id="ch27-screen-verify-22-22" name="ch27-screen-verify-22-22"></a>

> [!WARNING]
> `bcdedit /set safeboot dsrepair` を設定して再起動すると DC は DSRM で起動し、AD DS の認証・複製提供が止まります。検証後は必ず `bcdedit /deletevalue safeboot` を実行して通常モードへ戻してください。

```powershell
# DSRM へ切り替えるとき（再起動前）
bcdedit /set safeboot dsrepair

# DSRM 起動後の確認
whoami
Get-Service NTDS | Select-Object Name, Status
bcdedit /enum '{current}' | Select-String 'identifier|safeboot'

# 作業完了後に通常起動へ戻すとき
bcdedit /deletevalue safeboot
```

<a id="ch27-screen-verify-22-09-b" name="ch27-screen-verify-22-09-b"></a>

![画面27-18a DSRM では NTDS が止まっている](../images/captures/VERIFY-27-09-b.png)

**画面27-18a**　DSRM では NTDS が止まっている

<a id="ch27-screen-verify-22-09-c-section" name="ch27-screen-verify-22-09-c-section"></a>

#### 4.10.2 DSRM のデスクトップ

<a id="ch27-screen-verify-22-09-c" name="ch27-screen-verify-22-09-c"></a>

![画面27-18b DSRM のデスクトップ](../images/captures/VERIFY-27-09-c.png)

**画面27-18b**　DSRM のデスクトップ

通常モードの[画面27-11](#ch27-screen-verify-22-09-a)では、`whoami` がドメインアカウント（`contoso\administrator`）を返し、`NTDS` は `Running`、`bcdedit` に `safeboot` 行はありません。一方、`bcdedit /set safeboot dsrepair` で再起動した DSRM の[画面27-18a](#ch27-screen-verify-22-09-b)では、`whoami` がローカル SAM の `fdc03\administrator` を返し、`NTDS` は `Stopped`、`safeboot` は `DsRepair` になっています。[画面27-18b](#ch27-screen-verify-22-09-c)のようにデスクトップ四隅には `Safe Mode` が表示されます。このオフライン状態のあいだに `wbadmin start systemstaterecovery` や `ntdsutil` の `authoritative restore` を実行してください[[16]](#ch27-ref-16)。

| 項目 | 通常起動（`safeboot` 未設定） | DSRM（`safeboot dsrepair` 有効） |
| --- | --- | --- |
| サインイン主体（`whoami`） | ドメインアカウント（例：`contoso\administrator`） | ローカル SAM の DSRM 管理者（例：`fdc03\administrator`） |
| `NTDS` サービス | `Running`（認証・複製を提供） | `Stopped`（AD DS はオフライン） |
| `bcdedit` の `safeboot` | 行なし | `DsRepair` |
| 可能な作業 | 通常運用、オンラインの Recycle Bin 復元 | System State 復元、`ntdsutil` による Authoritative Restore |

<a id="ch27-observe-restore-authority" name="ch27-observe-restore-authority"></a>

### 4.11 Authoritative Restore の前後を複製メタデータで確認する

[2.6節](#ch27-restore-authority)（[図27-8](#figure-27-recovery-recycle-bin-12)）で説明した Authoritative Restore では、対象を新しい変更として伝えるために属性のバージョン番号が大きく引き上げられます。削除前、削除直後、Authoritative Restore の後の複製メタデータを順に比較します。

<a id="ch27-screen-verify-22-07-a-section" name="ch27-screen-verify-22-07-a-section"></a>

#### 4.11.1 削除する前のユーザーと複製メタデータ

`OU=Sales,DC=contoso,DC=net` 配下のユーザー `sales01` をグループ `Sales Team` に所属させ、`fdc03.contoso.net` の System State バックアップ（`wbadmin start systemstatebackup -backupTarget:E: -quiet`）を取得します。そのうえで、削除前の属性・グループ所属と `repadmin /showobjmeta` のバージョン番号を確かめます。

> [!WARNING]
> 隔離フォレスト（`contoso.net`）の DC（`fdc03`）上に試験用 OU・グループ・ユーザーを作成し、`E:` へ System State バックアップを取得します。Windows Server Backup 導入済みかつ `E:` が利用可能な検証 DC 上で、管理者権限（Domain Admins／Backup Operators 相当）で実行してください。確認後は [4.11.5節](#ch27-screen-verify-22-07-e-section)の手順で `OU=Sales` を削除してください。

```powershell
# 事前準備（fdc03.contoso.net 上で実行。OU・グループ・ユーザーは未作成の場合のみ作成し、System State バックアップは毎回取得する）
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'Sales'" -SearchBase 'DC=contoso,DC=net' -Server 'fdc03.contoso.net')) {
    New-ADOrganizationalUnit -Name 'Sales' -Path 'DC=contoso,DC=net' -ProtectedFromAccidentalDeletion $false -Server 'fdc03.contoso.net'
    New-ADGroup -Name 'Sales Team' -GroupScope Global -Path 'OU=Sales,DC=contoso,DC=net' -Server 'fdc03.contoso.net'
    New-ADUser -Name 'sales01' -SamAccountName 'sales01' -Path 'OU=Sales,DC=contoso,DC=net' -Enabled $false -Server 'fdc03.contoso.net'
    Add-ADGroupMember -Identity 'Sales Team' -Members 'sales01' -Server 'fdc03.contoso.net'
    repadmin /replicate fdc01.contoso.net fdc03.contoso.net 'DC=contoso,DC=net'
}
wbadmin start systemstatebackup -backupTarget:E: -quiet
```

```powershell
Get-ADUser sales01 -Server 'fdc03.contoso.net' -Properties MemberOf |
    Format-List Name, DistinguishedName, Enabled, MemberOf
repadmin /showobjmeta fdc03.contoso.net 'CN=sales01,OU=Sales,DC=contoso,DC=net'
```

<a id="ch27-screen-verify-22-07-a" name="ch27-screen-verify-22-07-a"></a>

![画面27-19a 削除する前のユーザーと複製メタデータ](../images/captures/VERIFY-27-07-a.png)

**画面27-19a**　削除する前のユーザーと複製メタデータ

[画面27-19a](#ch27-screen-verify-22-07-a)では、削除前の `sales01` が `Sales Team` のメンバーであり、21個の属性メタデータの `Ver` は `userAccountControl` が `2`、それ以外が `1` です。

<a id="ch27-screen-verify-22-07-b-section" name="ch27-screen-verify-22-07-b-section"></a>

#### 4.11.2 削除した後の削除済みオブジェクト

ユーザーを削除して複製した後の `Deleted Objects` 内の状態と、続く DSRM での Authoritative Restore コマンドです。

> [!WARNING]
> System State の復元と `authoritative restore` は対象 DC のデータベースをバックアップ時点へ戻し、指定オブジェクトで他 DC を上書きします。復元対象の範囲とバックアップ時点を事前に確認してください。

```powershell
# 1) 通常モード（隔離フォレストの DC 上）：削除と複製後の Deleted 状態を確認し、DSRM 起動を設定する
Remove-ADUser -Identity 'sales01' -Server 'fdc01.contoso.net' -Confirm:$false
repadmin /replicate fdc03.contoso.net fdc01.contoso.net 'DC=contoso,DC=net'
Get-ADObject -Filter "msDS-LastKnownRDN -eq 'sales01'" -IncludeDeletedObjects -Server 'fdc03.contoso.net' `
    -Properties isDeleted, lastKnownParent | Format-List Name, DistinguishedName, isDeleted, lastKnownParent
# 復元対象のドメインコントローラー（fdc03）上で実行して DSRM へ再起動する
bcdedit /set safeboot dsrepair
Restart-Computer -Force
```

```powershell
# 2) DSRM 起動後（fdc03 のローカル DSRM 管理者）：最新バックアップの Version identifier を取得して復元し、Authoritative Restore を行ってから通常起動へ戻す
$ver = (wbadmin get versions -backupTarget:E: | Select-String 'Version identifier:\s*(.+)$' | Select-Object -Last 1).Matches[0].Groups[1].Value.Trim()
wbadmin start systemstaterecovery -version:$ver -backupTarget:E: -quiet
ntdsutil "activate instance ntds" "authoritative restore" `
    "restore object CN=sales01,OU=Sales,DC=contoso,DC=net" quit quit
bcdedit /deletevalue safeboot
Restart-Computer -Force
```

<a id="ch27-screen-verify-22-07-b" name="ch27-screen-verify-22-07-b"></a>

![画面27-19b 削除した後の削除済みオブジェクト](../images/captures/VERIFY-27-07-b.png)

**画面27-19b**　削除した後の削除済みオブジェクト

[画面27-19b](#ch27-screen-verify-22-07-b)では、削除が復元先のドメインコントローラー（`fdc03`）にも複製されて `sales01\0ADEL:...` となり、`isDeleted : True` になっています。この後 `fdc03` を DSRM で起動してバックアップを戻し、`ntdsutil` の `restore object` を実行すると、`Increasing attribute version numbers by 100000.` と表示されて属性バージョンが `100,000` 加算され、バックリンク復元用の `ar_<日時>_links_contoso.net.ldf` が出力されます。

<a id="ch27-screen-verify-22-07-c-section" name="ch27-screen-verify-22-07-c-section"></a>

#### 4.11.3 Authoritative Restore の後の複製メタデータ

Authoritative Restore を行ったドメインコントローラー（`fdc03`）を通常モードへ戻して複製させた後、別のドメインコントローラー（`fdc01`）から `sales01` の複製メタデータを確かめます。

```powershell
repadmin /showobjmeta fdc01.contoso.net 'CN=sales01,OU=Sales,DC=contoso,DC=net'
```

<a id="ch27-screen-verify-22-07-c" name="ch27-screen-verify-22-07-c"></a>

![画面27-19c Authoritative Restore の後の複製メタデータ](../images/captures/VERIFY-27-07-c.png)

**画面27-19c**　Authoritative Restore の後の複製メタデータ

[画面27-19c](#ch27-screen-verify-22-07-c)では、別 DC（`fdc01`）上でも `objectClass`・`name` などの `Ver` が `100001`、`userAccountControl` が `100002`、`isDeleted` が `100000` になり、発生元 `fdc03` の新しい更新として `fdc01` 側の削除状態を上書きして復活したことが確認できます。この画面からは、バックアップの経過日数と加算量の関係までは読み取れません。

<a id="ch27-screen-verify-22-07-d-section" name="ch27-screen-verify-22-07-d-section"></a>

#### 4.11.4 ldifde で Sales Team のメンバーシップを戻す

Authoritative Restore を行ったドメインコントローラー（`fdc03`）を通常モードへ戻して複製させた後、`ntdsutil` を実行した作業フォルダーにある最新のバックリンク用 LDIF ファイルを `ldifde -i -k -f` で適用し、複製後にグループのメンバーシップを確認します。

```powershell
# fdc03 を通常モードへ戻して複製させた後、ntdsutil を実行したフォルダーで生成済み .ldf を適用し、他 DC へ複製する
$ldf = Get-ChildItem -Filter 'ar_*_links_contoso.net.ldf' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
ldifde -i -k -f $ldf.FullName
repadmin /replicate fdc01.contoso.net fdc03.contoso.net 'DC=contoso,DC=net'
Get-ADGroupMember 'Sales Team' -Server 'fdc01.contoso.net' |
    Select-Object Name, distinguishedName | Format-List
```

<a id="ch27-screen-verify-22-07-d" name="ch27-screen-verify-22-07-d"></a>

![画面27-19d ldifde で Sales Team のメンバーシップを戻す](../images/captures/VERIFY-27-07-d.png)

**画面27-19d**　ldifde で Sales Team のメンバーシップを戻す

[画面27-19d](#ch27-screen-verify-22-07-d)では、生成された `.ldf`（対象メンバーの削除と再追加の 2 エントリで構成）を `ldifde -i -k -f` で読み込んで `2 entries modified successfully.` となり、`repadmin /replicate` で別 DC（`fdc01`）へ複製した後に `Sales Team` のメンバーに `sales01` が存在することを確かめています[[12]](#ch27-ref-12)。

<a id="ch27-screen-verify-22-07-e-section" name="ch27-screen-verify-22-07-e-section"></a>

#### 4.11.5 Authoritative Restore の後のユーザー、invocation ID、複製の状態

復元後のユーザーの DN・有効状態、バックアップから戻したドメインコントローラー（`fdc03`）の新しい `InvocationId`、フォレスト全体の複製状態を確かめます。

```powershell
Get-ADUser -Filter "Name -eq 'sales01'" -Server 'fdc01.contoso.net' | Select-Object Name, Enabled, DistinguishedName | Format-List
Get-ADDomainController -Identity FDC03 -Server 'fdc01.contoso.net' | Select-Object Name, InvocationId | Format-List
repadmin /replsummary
```

<a id="ch27-screen-verify-22-07-e" name="ch27-screen-verify-22-07-e"></a>

![画面27-19e Authoritative Restore の後のユーザー、invocation ID、複製の状態](../images/captures/VERIFY-27-07-e.png)

**画面27-19e**　Authoritative Restore の後のユーザー、invocation ID、複製の状態

[画面27-19e](#ch27-screen-verify-22-07-e)では、`sales01` が元の OU 配下の DN で復活し、バックアップから復元した `FDC03` の `InvocationId` が復元前の `db131f89-...` から新しい `eb61c2a7-...` に切り替わり、`repadmin /replsummary` の失敗数も全3台で `0 / 10` に収まっています。確認を終えたら、検証用に作成した `OU=Sales` ごと削除して元の状態へ戻してください。

```powershell
# 確認完了後、検証用 OU ごと削除して片付ける
Remove-ADOrganizationalUnit -Identity 'OU=Sales,DC=contoso,DC=net' -Server 'fdc01.contoso.net' -Recursive -Confirm:$false
```

<a id="ch27-observe-first-dc-restore" name="ch27-observe-first-dc-restore"></a>

### 4.12 フォレスト回復の確認：最初の DC の復元後に役割と複製の状態を確認する

4.12節〜4.14節の操作は、稼働中の DC を停止せず、隔離した環境で行ってください。

- **どこで、だれが**：隔離した回復先ドメインの稼働中 DC（`FDC01.contoso.net`）の管理者 PowerShell／Enterprise Admins・Schema Admins・Domain Admins 権限を持つ管理者アカウント

最初の DC の復元後には、停止した DC がディレクトリ上に残っていないか、操作マスターの役割がどこにあるかを確認し、役割の強制転送とメタデータ・DNS の整理を進めます。

<a id="ch27-screen-verify-55-02-a-section" name="ch27-screen-verify-55-02-a-section"></a>

#### 4.12.1 失われた DC が保持していた FSMO 役割と DC 一覧を確認する

ここからの[画面27-20a](#ch27-screen-verify-55-02-a)〜[画面27-20i](#ch27-screen-verify-55-02-i)は、`FDC01` と `FDC02` の2台に加えて、RID マスターとインフラストラクチャ マスターの2つの役割を持つ DC（`FDC05`）が失われた状態から始め、役割の強制転送とメタデータの削除（[2.7.4節](#ch27-forest-recovery-seize-cleanup)）でフォレストを整理する手順です。まず、隔離した回復先のドメインで、操作マスターの役割の保持先とディレクトリに登録された DC 一覧を確かめます。

```powershell
netdom query fsmo
Get-ADDomainController -Filter * -Server 'FDC01.contoso.net'
```

<a id="ch27-screen-verify-55-02-a" name="ch27-screen-verify-55-02-a"></a>

![画面27-20a 失われた DC が役割を持っている状態：netdom query fsmo と Get-ADDomainController](../images/captures/VERIFY-63-02-a.png)

**画面27-20a**　失われた DC が役割を持っている状態：netdom query fsmo と Get-ADDomainController

[画面27-20a](#ch27-screen-verify-55-02-a)は、`FDC05` が止まった後に、`FDC01` で `netdom query fsmo` と `Get-ADDomainController -Filter *` を実行した画面です。`RID pool manager` と `Infrastructure master` は `FDC05.contoso.net` のままで、`Schema master`、`Domain naming master`、`PDC` が `FDC01` にあります。`Get-ADDomainController` の一覧にも、止まっているはずの `FDC05` が `{RIDMaster, InfrastructureMaster}` を持つ DC として残っています。DC が応答しなくなっても、ディレクトリは `FDC05` のオブジェクトと役割の所有者を、そのまま保持し続けることが分かります。

<a id="ch27-screen-verify-55-02-b-section" name="ch27-screen-verify-55-02-b-section"></a>

#### 4.12.2 失われた DC が残る状態の複製エラーを確認する

隔離した回復環境で `repadmin /replsummary` を実行し、複製相手の状態と失われた DC に対するエラーを調べます。

```text
repadmin /replsummary
```

<a id="ch27-screen-verify-55-02-b" name="ch27-screen-verify-55-02-b"></a>

![画面27-20b 失われた DC がある状態の repadmin /replsummary](../images/captures/VERIFY-63-02-b.png)

**画面27-20b**　失われた DC がある状態の repadmin /replsummary

[画面27-20b](#ch27-screen-verify-55-02-b)は、同じ状態で `repadmin /replsummary` を実行した画面です。`FDC01` と `FDC02` のあいだの複製は、失敗が0件です。しかし、一覧の下には `Experienced the following operational errors trying to retrieve replication information:` に続けて `58 - FDC05.contoso.net` があり、`FDC05` から複製の情報を取得できなかったことを示しています。`FDC05` を複製元とする行は失敗が0件のままで、複製先の一覧には `FDC05` が現れません。残ったメタデータは、こうして複製の状態の表示にまで影響します。

<a id="ch27-screen-verify-55-02-c-section" name="ch27-screen-verify-55-02-c-section"></a>

#### 4.12.3 通常転送の失敗と -Force による FSMO 役割の強制転送を実行する

稼働中のドメインコントローラー（`FDC01`）の管理者 PowerShell で、まず `-Force` なしの通常転送が失敗することを確かめ、次に `-Force` を付けて強制転送（seize）を実行します。

```powershell
Move-ADDirectoryServerOperationMasterRole -Identity FDC01 -OperationMasterRole RIDMaster,InfrastructureMaster -Confirm:$false
Move-ADDirectoryServerOperationMasterRole -Identity FDC01 -OperationMasterRole RIDMaster,InfrastructureMaster -Force -Confirm:$false
netdom query fsmo
```

<a id="ch27-screen-verify-55-02-c" name="ch27-screen-verify-55-02-c"></a>

![画面27-20c 役割の転送の失敗と、-Force による強制転送](../images/captures/VERIFY-63-02-c.png)

**画面27-20c**　役割の転送の失敗と、-Force による強制転送

[画面27-20c](#ch27-screen-verify-55-02-c)は、`Move-ADDirectoryServerOperationMasterRole` で、RID マスターとインフラストラクチャ マスターを `FDC01` へ移そうとした画面です。`-Force` を付けない最初の実行は、現在の所有者の `FDC05` と通信できず、`The directory service is unavailable`（`ActiveDirectoryServer:8207`）で失敗します。正常な転送は、現在の所有者と通信できることが前提だからです。`-Force` を付けた2回目の実行は、エラーなしで終わります。これが強制転送（seize）で、[第14章 2.8節](14-operations-masters.md#ch14-transfer-seizure)で確認した `ntdsutil` の `seize` と同じ操作を行います。`netdom query fsmo` を実行すると、5つの役割がすべて `FDC01.contoso.net` に集まっています。

<a id="ch27-screen-verify-55-02-d-section" name="ch27-screen-verify-55-02-d-section"></a>

#### 4.12.4 ntdsutil の metadata cleanup で失われた DC を選択する

`FDC01` で `ntdsutil` を起動し、対話プロンプトで `metadata cleanup` から失われた旧 DC（`FDC05`）を選択します。

```text
ntdsutil
metadata cleanup
popups off
connections
connect to server FDC01
quit
select operation target
list domains
select domain 0
list sites
select site 0
list servers in site
select server 2
quit
```

<a id="ch27-screen-verify-55-02-d" name="ch27-screen-verify-55-02-d"></a>

![画面27-20d ntdsutil の metadata cleanup：失われた DC を選ぶまで](../images/captures/VERIFY-63-02-d.png)

**画面27-20d**　ntdsutil の metadata cleanup：失われた DC を選ぶまで

[画面27-20d](#ch27-screen-verify-55-02-d)のとおり、確認のダイアログが出ないように `popups off` を先に実行し、`connect to server FDC01` で接続してから `list domains`、`list sites`、`list servers in site` を順に実行します。サイト内の3台のうち番号 `2` が `FDC05` です。`select server 2` を実行すると、`DSA object`（`NTDS Settings`）、`DNS host name`（`FDC05.contoso.net`）、`Computer object`（`CN=FDC05,OU=Domain Controllers,DC=contoso,DC=net`）が表示されるので、削除対象の DC であることを確かめてください。

<a id="ch27-screen-verify-55-02-e-section" name="ch27-screen-verify-55-02-e-section"></a>

#### 4.12.5 remove selected server で旧 DC のメタデータを削除する

続けて `metadata cleanup:` プロンプトで選択済みサーバーのメタデータを削除します。

```text
remove selected server
quit
quit
```

<a id="ch27-screen-verify-55-02-e" name="ch27-screen-verify-55-02-e"></a>

![画面27-20e ntdsutil の metadata cleanup：remove selected server の結果](../images/captures/VERIFY-63-02-e.png)

**画面27-20e**　ntdsutil の metadata cleanup：remove selected server の結果

[画面27-20e](#ch27-screen-verify-55-02-e)の `remove selected server` では、役割が残っていれば強制転送する処理（`Transferring / Seizing FSMO roles off the selected server.`）、ファイル複製サービス（FRS）のメタデータの削除、`CN=FDC05,OU=Domain Controllers,DC=contoso,DC=net` の下のサブツリーの削除が順に走ります。SYSVOL の複製に DFSR を使っているため、FRS の設定の削除は `Element not found.` で失敗するものの処理は止まらず、最後に `FDC05` が `FDC01` から削除された旨が出力されます。

<a id="ch27-screen-verify-55-02-f-section" name="ch27-screen-verify-55-02-f-section"></a>

#### 4.12.6 メタデータ削除後に残ったサーバー オブジェクトと DNS レコードを検索する

メタデータ削除後に、ディレクトリと DNS ゾーンに `FDC05` を指す項目が残っていないかを検索します。

```powershell
Get-ADDomainController -Filter * | Select-Object Name,HostName,OperationMasterRoles | Format-Table -AutoSize
foreach ($b in 'DC=contoso,DC=net','CN=Configuration,DC=contoso,DC=net') {
    Get-ADObject -SearchBase $b -Filter "Name -eq 'FDC05'" | Select-Object ObjectClass,DistinguishedName | Format-List
}
foreach ($z in 'contoso.net','_msdcs.contoso.net') {
    Get-DnsServerResourceRecord -ZoneName $z |
        Where-Object { $_.HostName -eq 'fdc05' -or $_.RecordData.NameServer -like 'fdc05*' -or $_.RecordData.DomainName -like 'fdc05*' -or $_.RecordData.HostNameAlias -like 'fdc05*' } |
        Select-Object @{n='Zone';e={$z}},HostName,RecordType,@{n='Data';e={$_.RecordData.NameServer + $_.RecordData.DomainName + $_.RecordData.HostNameAlias + $_.RecordData.IPv4Address}} |
        Format-Table -AutoSize
}
```

<a id="ch27-screen-verify-55-02-f" name="ch27-screen-verify-55-02-f"></a>

![画面27-20f メタデータの削除の後に残ったもの：サーバー オブジェクトと DNS のレコード](../images/captures/VERIFY-63-02-f.png)

**画面27-20f**　メタデータの削除の後に残ったもの：サーバー オブジェクトと DNS のレコード

[画面27-20f](#ch27-screen-verify-55-02-f)は、メタデータの削除の直後に、`FDC05` の名前を持つオブジェクトと DNS のレコードを探した画面です。`Get-ADDomainController` には `FDC01` と `FDC02` だけが残り、ドメインの中には `FDC05` のオブジェクトが残っていません。一方、構成 NC には、サイトの下のサーバー オブジェクト（`CN=FDC05,CN=Servers,CN=Default-First-Site-Name,CN=Sites,CN=Configuration,DC=contoso,DC=net`）が残っています。DNS には、`contoso.net` と `_msdcs.contoso.net` のゾーンの NS レコード、および `_ldap._tcp.DomainDnsZones` と `_ldap._tcp.ForestDnsZones`（サイト付きを含む）の4つの SRV レコードが、`fdc05.contoso.net` を指したままです。画面27-20f の出力では、`FDC05` の A レコードや `_msdcs` の [DC ロケーター](../GLOSSARY.md#term-dc-locator)のレコードはすでに消えている一方、サイトのサーバー オブジェクトと DNS の NS・一部 SRV レコードが残ります。`ntdsutil` で自動的に消えるのはディレクトリ側のメタデータの一部であり、残ったオブジェクトとレコードは手動で確かめて削除します。

<a id="ch27-screen-verify-55-02-g-section" name="ch27-screen-verify-55-02-g-section"></a>

#### 4.12.7 残存するサーバー オブジェクトと DNS レコードを削除する

残存していたサイトのサーバー オブジェクトと DNS レコードを削除し、再検索で0件になったことを確認します。

```powershell
Remove-ADObject -Identity 'CN=FDC05,CN=Servers,CN=Default-First-Site-Name,CN=Sites,CN=Configuration,DC=contoso,DC=net' -Recursive -Confirm:$false
foreach ($z in 'contoso.net','_msdcs.contoso.net') {
    Get-DnsServerResourceRecord -ZoneName $z |
        Where-Object { $_.HostName -eq 'fdc05' -or $_.RecordData.NameServer -like 'fdc05*' -or $_.RecordData.DomainName -like 'fdc05*' -or $_.RecordData.HostNameAlias -like 'fdc05*' } |
        Remove-DnsServerResourceRecord -ZoneName $z -Force
}
foreach ($b in 'DC=contoso,DC=net','CN=Configuration,DC=contoso,DC=net') {
    Get-ADObject -SearchBase $b -Filter "Name -eq 'FDC05'"
}
foreach ($z in 'contoso.net','_msdcs.contoso.net') {
    Get-DnsServerResourceRecord -ZoneName $z |
        Where-Object { $_.HostName -eq 'fdc05' -or $_.RecordData.NameServer -like 'fdc05*' -or $_.RecordData.DomainName -like 'fdc05*' -or $_.RecordData.HostNameAlias -like 'fdc05*' }
}
Get-DnsServerResourceRecord -ZoneName 'contoso.net' -RRType NS | Select-Object HostName,RecordType,@{n='NameServer';e={$_.RecordData.NameServer}}
```

<a id="ch27-screen-verify-55-02-g" name="ch27-screen-verify-55-02-g"></a>

![画面27-20g 残ったサーバー オブジェクトと DNS のレコードの削除](../images/captures/VERIFY-63-02-g.png)

**画面27-20g**　残ったサーバー オブジェクトと DNS のレコードの削除

[画面27-20g](#ch27-screen-verify-55-02-g)は、残ったオブジェクトとレコードを削除した画面です。サーバー オブジェクトは `Remove-ADObject -Recursive` で、DNS のレコードは `Get-DnsServerResourceRecord` で `fdc05` を指すものを選び、`Remove-DnsServerResourceRecord` で削除してください。続く検索でどちらのパーティションにも `FDC05` のオブジェクトが返らず、DNS にも `fdc05` を指すレコードが残っていないこと、`contoso.net` の NS レコードが `fdc02` と `fdc01` だけになっていることを確かめてください。

<a id="ch27-screen-verify-55-02-h-section" name="ch27-screen-verify-55-02-h-section"></a>

#### 4.12.8 整理後の FSMO 役割配置と DC 一覧を確認する

整理後の操作マスター配置と DC 一覧を確認します。

```powershell
netdom query fsmo
Get-ADDomainController -Filter * | Select-Object Name,HostName,@{n='Roles';e={$_.OperationMasterRoles -join ', '}} | Format-Table -AutoSize
```

<a id="ch27-screen-verify-55-02-h" name="ch27-screen-verify-55-02-h"></a>

![画面27-20h 強制転送とメタデータの削除の後：netdom query fsmo と Get-ADDomainController](../images/captures/VERIFY-63-02-h.png)

**画面27-20h**　強制転送とメタデータの削除の後：netdom query fsmo と Get-ADDomainController

[画面27-20h](#ch27-screen-verify-55-02-h)のとおり、`netdom query fsmo` の5つの役割はすべて `FDC01.contoso.net` へ集約され、`Get-ADDomainController` の一覧も稼働中の `FDC01`（5つの役割）と `FDC02` の2台だけになっています。

<a id="ch27-screen-verify-55-02-i-section" name="ch27-screen-verify-55-02-i-section"></a>

#### 4.12.9 整理後の複製状態と SYSVOL・NETLOGON 共有の公開を確認する

整理後の複製状態と `SYSVOL`・`NETLOGON` 共有の公開を確認します。

```powershell
repadmin /replsummary
net share
```

<a id="ch27-screen-verify-55-02-i" name="ch27-screen-verify-55-02-i"></a>

![画面27-20i 後の状態の repadmin /replsummary と net share](../images/captures/VERIFY-63-02-i.png)

**画面27-20i**　後の状態の repadmin /replsummary と net share

[画面27-20i](#ch27-screen-verify-55-02-i)の `repadmin /replsummary` では、送信元と受信先のどちらも `FDC01` と `FDC02` だけになり、失敗は0件で、画面27-20b にあった `FDC05` についてのエラーの表示も消えています。あわせて `net share` には、`NETLOGON`（`C:\WINDOWS\SYSVOL\sysvol\contoso.net\SCRIPTS`）と `SYSVOL`（`C:\WINDOWS\SYSVOL\sysvol`）の共有が公開されており、この DC が SYSVOL を提供できる状態にあります。整理後に残る DC が1台だけの場合も、手順は同じです。`krbtgt` のリセットや新しいレプリカの追加へ進む前に、停止した DC のメタデータとレコードをすべて削除しておく必要があります。復元直後（整理前）とメタデータ・DNS 整理後の違いは次の表のとおりです。

| 確認項目 | 復元直後（旧 DC 残存・整理前） | 役割強制転送・メタデータ／DNS 整理後 |
| --- | --- | --- |
| `netdom query fsmo` | 失われた旧 DC（`FDC05`）が RID／インフラストラクチャ マスターを持ったまま | 稼働中の `FDC01` に全5役割が集約（画面27-20h） |
| `repadmin /replsummary` | `FDC05` 宛ての複製エラーが残る（画面27-20b） | 失敗 **0件**・旧 DC の行が消滅（画面27-20i） |
| `CN=Servers` と DNS ゾーン | 旧 DC のサーバー オブジェクトと NS／SRV レコードが残存（画面27-20f） | 不要オブジェクトと旧 DNS レコードをすべて削除済み |
| `net share`（`SYSVOL` / `NETLOGON`） | 初期同期待ちで未公開になる場合あり | `SYSVOL` と `NETLOGON` が公開済み（画面27-20i） |

- **成功の確認**：`netdom query fsmo` の全5役割が復元した稼働中 DC に集約され、`CN=Servers` と `_msdcs`・ドメイン ゾーンに失われた旧 DC の項目が0件、`repadmin /replsummary` の失敗が0件、`net share` に `SYSVOL` と `NETLOGON` が公開されていること。
- **失敗したとき**：サーバー オブジェクトの削除で `Access is denied` になる場合は「誤って削除されないようにオブジェクトを保護する」を解除し、DNS レコードが残る場合は DNS サーバー サービスと [AD 統合ゾーン](../GLOSSARY.md#term-ad-integrated-zone)の複製状態を確認して再削除します。

<a id="ch27-observe-sysvol-auth-sync-and-events" name="ch27-observe-sysvol-auth-sync-and-events"></a>

### 4.13 フォレスト回復の確認：SYSVOL Subscription の msDFSR-Options と DFSR 同期イベントを確認する

- **どこで、だれが**：本番から隔離したフォレストの、復元先の DC（コードの例は `dc-restore01.ad.example.com`）／Domain Admins 権限を持つ管理者アカウント

DC のイベント ビューアーで `DFS Replication` ログの初期化完了イベント（`4602`・`4604`）を見ると、SYSVOL の権限のある同期（`4602`）と初期同期（`4604`）（[2.7.3節](#ch27-forest-recovery-first-dc)・[2.7.4節](#ch27-forest-recovery-seize-cleanup)・[2.8節](#ch27-dfsr-recovery)）が完了しているかどうかを判断できます。画面27-21 は、パートナー DC からの初期同期の完了（`4604`）を示します。画面の `Computer` 欄は `4604` を記録した対象の DC、イベント本文の `Sync partner` は同期の相手です。あわせて `CN=SYSVOL Subscription` オブジェクトの `msDFSR-Options` 属性のオン／オフによる挙動の違いを確認します。

DC でイベント ビューアー（`eventvwr.msc`）を開き、`Applications and Services Logs` → `DFS Replication`（アプリケーションとサービス ログ → DFS Replication）を選びます。右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に **`4604`**（パートナー DC からの初期同期の完了。1台目 DC での権限のある同期の完了 `4602` や、複製の停止 `4114` も見る場合は `4602,4604,4114`）を指定します。

<a id="ch27-screen-verify-55-10" name="ch27-screen-verify-55-10"></a>

![画面27-21 イベント ビューアーで見た DFS Replication ログ（SYSVOL 初期同期完了イベント 4604）](../images/captures/VERIFY-63-10.png)

**画面27-21**　イベント ビューアーで見た DFS Replication ログ（SYSVOL 初期同期完了イベント 4604）

[画面27-21](#ch27-screen-verify-55-10)に記録されたイベント `4604` と、回復時に確認する DFSR 主要イベントの内容は次の表のとおりです。

| イベント ID | ログ名 | ソース | レベル | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- | --- |
| **`4604`** | `DFS Replication` | `DFSR` | `Information` | `The DFS Replication service successfully initialized the SYSVOL replicated folder at local path C:\WINDOWS\SYSVOL\domain. This member has completed initial synchronization of SYSVOL with partner dc01.ad.example.com.` | 追加 DC がパートナー DC から SYSVOL の初期同期を終え、`SYSVOL` 共有の公開準備が整った（画面27-21） |
| `4602` | `DFS Replication` | `DFSR` | `Information` | 最初の DC で SYSVOL が権限のある同期で初期化された | フォレスト回復時の1台目 DC で SYSVOL の権限のある同期が完了したことを示すイベント |
| `4114` | `DFS Replication` | `DFSR` | `Warning` | `msDFSR-Enabled=FALSE` により SYSVOL 複製が一時停止した | 複数 DC 環境で `msDFSR-Enabled=FALSE` により権限のある同期を行う手順（[2.8節](#ch27-dfsr-recovery)）で、複製停止の区切りを確認するときに使う |

あわせて `SYSVOL Subscription` オブジェクトの `msDFSR-Options` を確かめるコマンド（対象 DC 名は復元する DC の名前へ読み替えてください）と、設定値の違いは次のとおりです。

```powershell
Get-ADObject -SearchBase 'CN=dc-restore01,OU=Domain Controllers,DC=ad,DC=example,DC=com' -LDAPFilter '(objectClass=msDFSR-Subscription)' -Properties msDFSR-Enabled,msDFSR-Options,msDFSR-RootPath |
    Format-List Name,msDFSR-Enabled,msDFSR-Options,msDFSR-RootPath
```

| `msDFSR-Options` の値 | DC の SYSVOL 同期の扱い | 確認できる結果・イベント |
| --- | --- | --- |
| **`0`（既定・通常稼働）** | 通常のメンバーとしてパートナーから同期（初期同期待ちなら共有が出ない場合あり） | 同期完了で **`4604`** が記録され、`net share` に `SYSVOL`/`NETLOGON` が現れる |
| **`1`（権限のある同期の指示：一時設定）** | `msDFSR-Options` を `1` にして `DFSR` サービスを再起動すると、その DC の SYSVOL を正（Primary）として強制初期化する（完了後に自動で `0` へ戻る） | 権限のある同期による初期化が完了すると **`4602`** が記録され、他 DC へ正のコピーを配布できる |

- **成功の確認**：1台目 DC の権限のある同期では `4602`、追加 DC の初期同期では `4604` が記録され、`msDFSR-Options` が `0` へ戻ったうえで `net share` に `SYSVOL` と `NETLOGON` が公開されていること。
- **失敗したとき**：イベント `4614` や `4612` のまま共有が公開されない場合は、[2.7.4節](#ch27-forest-recovery-seize-cleanup)の手順で `msDFSR-Options` を `1` に設定し `DFSR` サービスを再起動して `4602` の記録を確かめます。

`msDFSR-Options = 1` を設定すると、基準 DC に `4602` が記録され、パートナー DC では `4614` から `4604` へ進んで SYSVOL ファイルが置き換わります（[第13章 4.3.4節](13-sysvol-dfsr.md#ch13-screen-verify-13-24)）。

<a id="ch27-observe-rid-set-pools-and-16654" name="ch27-observe-rid-set-pools-and-16654"></a>

### 4.14 フォレスト回復の確認：DC の rIDSet と System ログの RID イベントを確認する

- **どこで、だれが**：本番から隔離したフォレストの RID マスター（読み取り確認は復元先の DC、不可逆な引き上げと無効化は別の隔離したフォレストの RID マスターで実行）／Domain Admins 権限を持つ管理者アカウント

RID 範囲の引き上げとプール無効化（[2.7.4節](#ch27-forest-recovery-seize-cleanup)）に先立ち、DC の `CN=RID Set` オブジェクトに記録される現在・前回の RID プール範囲（`rIDAllocationPool`・`rIDPreviousAllocationPool`）と次に払い出す `rIDNextRID`、および `System` ログの RID プール無効化・割り当て・異常イベント（無効化 `16654`、初期プール未割り当て `16643`、新プール要求開始・完了 `16647`・`16648`、枯渇・範囲外エラー `16645`・`16646`）を確かめます。

```powershell
Get-ADObject 'CN=RID Set,CN=dc-restore01,OU=Domain Controllers,DC=ad,DC=example,DC=com' -Properties rIDAllocationPool,rIDPreviousAllocationPool,rIDNextRID | Format-List Name,rIDAllocationPool,rIDPreviousAllocationPool,rIDNextRID
Get-WinEvent -FilterHashtable @{LogName='System'; ProviderName='Microsoft-Windows-Directory-Services-SAM'; Id=16654,16647,16648,16645,16646} -MaxEvents 4 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,ProviderName -AutoSize
```

<a id="ch27-screen-verify-55-09" name="ch27-screen-verify-55-09"></a>

![画面27-22a ドメインコントローラーの rIDAllocationPool・rIDPreviousAllocationPool・rIDNextRID と System ログ RID イベント](../images/captures/VERIFY-63-09.png)

**画面27-22a**　ドメインコントローラーの rIDAllocationPool・rIDPreviousAllocationPool・rIDNextRID と System ログ RID イベント

[画面27-22a](#ch27-screen-verify-55-09)では、`RID Set` の `rIDAllocationPool`（下位32ビットが開始 RID、上位32ビットが終了 RID を表す64ビット整数）と `rIDNextRID : 1459` が表示されています。`System` ログでは、無効化イベント `16654` と枯渇・範囲外エラー（`16645`・`16646`）がいずれも0件です。`16654` は、DC をバックアップから戻したときや、仮想マシン上の DC をスナップショットから戻したときにも、管理者が手動でプールを無効化したときと同じく記録されます[[38]](#ch27-ref-38)。フォレスト回復で `rIDAvailablePool` を 100,000 引き上げて RID プールを無効化する前後の動作差は次のとおりです（[第14章 3.1.3節](14-operations-masters.md#ch14-functional-level-recovery-5674560)）。

| RID プール無効化・引き上げの状態 | `rIDAllocationPool` / `rIDNextRID` | 新規アカウント作成時の動作 | DC の `System` ログ |
| --- | --- | --- | --- |
| **無効化前（通常稼働）** | バックアップ時点のプール（例：`rIDNextRID : 1459`）をそのまま使用 | 復元前の旧アカウントと同じ RID を再利用してしまう危険が残る | `16654`・`16645`・`16646` は0件 |
| **無効化・100,000 引き上げ後**（`rIDAvailablePool` 増加＋`invalidateRidPool`） | 引き上げ後の新しい範囲へ切り替わる | 初回作成は新プール取得のため一時失敗し、再試行で新 RID 範囲から安全に払い出される | **`16654`**（プール無効化）および新プール要求・割り当て（**`16647`**・**`16648`**）が記録される |

> [!WARNING]
> `CN=RID Manager$` の `rIDAvailablePool` を引き上げる操作と `RootDSE` の `invalidateRidPool` は不可逆です。引き上げた下限 RID は元へ戻せず、無効化したローカル RID プールは再利用されません。稼働中の本番フォレストでは実行せず、以下の手順は本番から隔離した、作り直せるフォレスト（4.1 の表の `BENCHDC01`）だけで実行してください。本番のフォレスト回復では、Microsoft のフォレスト回復ガイドに従い通常 `100,000` を加算します（下の確認コマンドでは例として `+10,000` を加算しています）。

本番から隔離したフォレストの RID マスターで、`rIDAvailablePool` の引き上げ、`invalidateRidPool` によるローカル RID プールの無効化、初回アカウント作成の一時失敗、`System` ログのイベント遷移、再試行による新プールからの RID 払い出しまでを一連で確かめるコマンドは次のとおりです。

```powershell
# [1] 引き上げ前の通常プールからテスト用ユーザーを作成し、RID と rIDAvailablePool を確認する
$domDn = (Get-ADDomain).DistinguishedName
$ridMgrDn = "CN=RID Manager`$,CN=System,$domDn"
$ridSetDn = (Get-ADComputer $env:COMPUTERNAME -Properties rIDSetReferences).rIDSetReferences[0]
$pw = Read-Host -Prompt '試験用ユーザーのパスワード' -AsSecureString
New-ADUser -Name 'u-rid-before' -SamAccountName 'u-rid-before' -AccountPassword $pw -Enabled $true
$uBefore = Get-ADUser 'u-rid-before'
"u-rid-before  SID = $($uBefore.SID)  (RID = $($uBefore.SID.Value.Split('-')[-1]))"

$poolBefore = (Get-ADObject $ridMgrDn -Properties rIDAvailablePool).rIDAvailablePool
$startBefore = $poolBefore -band 0xFFFFFFFFL
$endBefore   = ($poolBefore -shr 32) -band 0xFFFFFFFFL
"[before] RID Manager$ : rIDAvailablePool (end=$endBefore start=$startBefore)"

# [2] rIDAvailablePool の下位 32 ビット（開始 RID）を +10000 引き上げる（本番回復では +100000 が目安）
$newStart = $startBefore + 10000L
$newPool  = ($endBefore -shl 32) -bor $newStart
Set-ADObject $ridMgrDn -Replace @{ rIDAvailablePool = $newPool }

# [3] RootDSE の invalidateRidPool にドメイン SID（バイナリー）を渡してローカル RID プールを無効化する
#     ※ 整数 1 を渡すと "The server cannot handle directory requests" で拒否される
$domSid = (Get-ADDomain).DomainSID
$sidBytes = New-Object byte[] $domSid.BinaryLength
$domSid.GetBinaryForm($sidBytes, 0)
$rootDse = [ADSI]'LDAP://RootDSE'
$rootDse.Put('invalidateRidPool', $sidBytes)
$rootDse.SetInfo()

# 無効化直後の CN=RID Set を確認し、初回作成が一時失敗することを確かめる
Get-ADObject $ridSetDn -Properties rIDPreviousAllocationPool,rIDAllocationPool,rIDNextRID |
    Format-List rIDPreviousAllocationPool,rIDAllocationPool,rIDNextRID
try {
    New-ADUser -Name 'u-rid-after2' -SamAccountName 'u-rid-after2' -AccountPassword $pw -Enabled $true -ErrorAction Stop
} catch {
    "New-ADUser u-rid-after2 -> ERROR: $($_.Exception.Message)"
}

# [4] System ログ（Microsoft-Windows-Directory-Services-SAM）のイベント遷移を確認する
Get-WinEvent -FilterHashtable @{
    LogName      = 'System'
    ProviderName = 'Microsoft-Windows-Directory-Services-SAM'
    Id           = 16654,16643,16647,16648
} -MaxEvents 10 | Sort-Object TimeCreated, RecordId | Format-Table TimeCreated, Id, Message -Wrap

# [5] 新プール取得後に再試行し、引き上げ後の範囲から RID が払い出されることを確認する
New-ADUser -Name 'u-rid-after2' -SamAccountName 'u-rid-after2' -AccountPassword $pw -Enabled $true
$uAfter = Get-ADUser 'u-rid-after2'
"u-rid-after2  SID = $($uAfter.SID)  (RID = $($uAfter.SID.Value.Split('-')[-1]))"
Get-ADObject $ridSetDn -Properties rIDPreviousAllocationPool,rIDAllocationPool,rIDNextRID |
    Format-List rIDPreviousAllocationPool,rIDAllocationPool,rIDNextRID
Get-ADObject $ridMgrDn -Properties rIDAvailablePool | Format-List rIDAvailablePool
```

<a id="ch27-screen-verify-63-13" name="ch27-screen-verify-63-13"></a>

![画面27-22b 隔離フォレストでの rIDAvailablePool 引き上げ・invalidateRidPool 実行・初回作成失敗・SAM イベント（16654/16643/16647/16648）・新プールからの RID 払い出し](../images/captures/VERIFY-63-13.png)

**画面27-22b**　隔離フォレストでの rIDAvailablePool 引き上げ・invalidateRidPool 実行・初回作成失敗・SAM イベント（16654/16643/16647/16648）・新プールからの RID 払い出し

[画面27-22b](#ch27-screen-verify-63-13)の各段階で確認する項目と読み取れる動作は次のとおりです。

| 段階 | 確認する主な値・メッセージ（括弧内は画面の例） | 読み取れる動作 |
| --- | --- | --- |
| `[1]` 引き上げ前 | 既存プールからの RID 払い出しと `CN=RID Manager$` の `rIDAvailablePool` 開始値（例：`u-rid-before` の `RID = 103990`、`start=104600`・`end=1073741823`） | 変更前の DC は既存のローカル プール（例では `103600`〜`104099`）から順次 RID を払い出している |
| `[2]` `rIDAvailablePool` 引き上げ | 下位32ビットの開始位置が加算値だけ進み、上位32ビットの終了位置は変わらないこと（例：`start=114600`、`end=1073741823`） | ドメイン全体の未割り当て RID 開始位置が加算分（例では `+10,000`、本番では `+100,000`）だけ引き上げられた |
| `[3]` `invalidateRidPool` と初回作成 | `RootDSE.Put('invalidateRidPool', <domain SID>); SetInfo()` の成功直後に `rIDPreviousAllocationPool`（`end=0 start=0`）と `rIDNextRID = 0` になり、初回 `New-ADUser` が `unable to allocate a relative identifier` で一時失敗すること | `invalidateRidPool` には整数 `1` ではなくドメイン SID のバイナリー値を渡す必要がある（`1` を渡すと `The server cannot handle directory requests` で拒否される）。無効化直後は使用中プールが空になるため初回作成が一時失敗し、これが新プール要求の契機となる |
| `[4]` `System` ログ（`Directory-Services-SAM`） | `16654` → `16643` → `16647` → `16648` がこの順に記録されること | 無効化（`16654`）、初期プール未割り当て（`16643`）、新プール要求開始（`16647`）、要求完了（`16648`）の4イベントが順に記録される |
| `[5]` 再試行後 | 再試行したオブジェクトの RID が引き上げ後の開始位置から払い出され、`rIDAllocationPool` と `CN=RID Manager$` が次の500個枠へ進むこと（例：`u-rid-after2` の `RID = 114601`、プール `114600`〜`115099`、次の開始 `115100`） | 引き上げ後の未割り当て範囲から500個の新プールが割り当てられ、旧 RID 範囲と重複しない新 RID が払い出された |

- **成功の確認**：`invalidateRidPool` 後に `System` ログへ `16654`・`16643`・`16647`・`16648` が順に記録され、再試行で作成したオブジェクトの RID が引き上げ後の新しい開始位置から払い出されていること。
- **失敗したとき**：`invalidateRidPool` で `The server cannot handle directory requests` が出る場合は整数ではなくドメイン SID のバイナリー値を渡しているかを確認します。`16650`（RID アロケーターの初期化の失敗）が出てアカウントを作れない場合は、他の失われた DC のメタデータ削除が完了しているか（[4.12節](#ch27-observe-first-dc-restore)）を確認します。

<a id="ch27-summary" name="ch27-summary"></a>

## まとめ

AD DS の回復は、障害の範囲に応じて、Recycle Bin、System State のバックアップ復元、隔離環境でのフォレスト回復と SYSVOL の DFSR 同期を使い分けることで成り立ちます。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 障害の範囲に応じて、回復手段をどう選ぶか | 誤削除は条件を満たせば Recycle Bin を優先し、単一 DC の故障は再昇格か Non-Authoritative Restore、Recycle Bin 対象外の誤削除は Authoritative Restore、フォレスト全体の破損・侵害は隔離環境でのフォレスト回復、SYSVOL 単独の破損は DFSR 同期を選びます | [2.1 回復手段を故障の種類で選ぶ](#ch27-recovery-selection) |
| Recycle Bin はいつから使え、有効化すると何が変わるか | 既定では無効で、フォレスト機能レベル Windows Server 2008 R2 以上で有効化すると取り消せません。構成 NC の `EnabledScopes` が全 DC へ複製されてから機能し、有効化後に削除されたオブジェクトの全属性とリンクを保持します | [2.2 Recycle Bin を有効にする条件と不可逆性](#ch27-recycle-bin-enablement) |
| 削除されたオブジェクトはどの状態なら復元でき、親やグループ所属はどう戻るか | `isDeleted=TRUE` かつ `isRecycled` 未設定の Deleted 状態の間だけ完全復元できます。親 OU が削除済みなら親から順に復元し、リンク属性は有効化後の削除であれば復元時に元の SID・グループ所属ごと戻ります（同じ名前での再作成では別 SID になります） | [2.3 削除されたオブジェクトの状態遷移](#ch27-deleted-object-states)、[2.4 リンク属性の保持とグループメンバーシップ](#ch27-link-recovery)、[4.7 Recycle Bin の復元対象と親の状態を確認する](#ch27-object-restore-checks) |
| System State バックアップはどのように取得され、どの状態で復元するか | `NTDS` や DFSR などの VSS ライターで整合した状態を取得し、別ハードウェアへの復元には `-allCritical` のフルサーバーバックアップを用意します。既存 OS 上の復元は AD DS を停止した DSRM で行います | [2.5 System State とフルサーバーバックアップ](#ch27-system-state-backup) |
| Non-Authoritative Restore と Authoritative Restore は、複製の向きと用途がどう違うか | Non-Authoritative Restore は他 DC の変更を取り込んで1台の DC 故障から追いつく方式です。Authoritative Restore は DSRM で対象オブジェクトの属性バージョンを、バックアップ取得からの経過日数1日につき既定で `100,000` 引き上げ、他 DC の削除・変更を上書きしたうえで LDIF でバックリンクを戻します | [2.6 Non-Authoritative Restore と Authoritative Restore](#ch27-restore-authority) |
| フォレスト全体や SYSVOL が破損したとき、どう回復するか | 危険な旧 DC を遮断した隔離ネットワークで安全なバックアップからルートドメイン順に再構築し、RID プールの無効化と引き上げを行います。SYSVOL は別系統として1台の DC を基準に DFSR の権限のある同期を行い、他 DC は権限のない同期で取り込みます | [2.7 フォレストの回復](#ch27-forest-recovery)、[2.8 SYSVOL の DFSR の回復](#ch27-dfsr-recovery) |
| フォレスト回復で、なぜ各ドメイン1台だけを復元し、その後に何を整えるか | 各ドメインで復元する書き込み可能な DC は1台だけです。復元した1台に操作マスターの全役割を強制転送し、ほかの DC のメタデータとサーバー オブジェクト、NS・SRV レコードを削除し、`rIDAvailablePool` を引き上げて RID プールを無効化し、SYSVOL の公開を確かめます。残りの DC は、新しくインストールした OS で昇格させて再展開します。 | [2.7.3 復元する DC の選び方と Non-Authoritative Restore](#ch27-forest-recovery-first-dc)、[2.7.4 役割の強制転送、メタデータの削除、RID の引き上げ](#ch27-forest-recovery-seize-cleanup)、[2.7.5 残りの DC の再展開と事後処理](#ch27-forest-recovery-redeploy)、[4.12 フォレスト回復の確認：最初の DC の復元後に役割と複製の状態を確認する](#ch27-observe-first-dc-restore) |
| tombstone・削除済みオブジェクトの有効期間とバックアップの有効期間はどう関係するか | オブジェクトがデータベースに残る期間は `msDS-DeletedObjectLifetime` と `tombstoneLifetime` の合計ですが、残留オブジェクトを起こさず復元に使えるバックアップの期限は両者の短いほうです | [3.1 tombstone と削除済みオブジェクトの有効期間](#ch27-deletion-retention) |
| 削除済みオブジェクトの復元（undelete）に削除権限は必要か | 不要です。NC ルートの `Reanimate-Tombstones` 制御アクセス権、対象の名前変更権限、復元先親コンテナーの `CREATE_CHILD` があれば同一 NC 内へ復元できます | [4.7.1 復元に必要な権限と同じ NC という制約](#ch27-object-restore-checks-d8702cb) |

<a id="ch27-related" name="ch27-related"></a>

関係する章は次のとおりです。

- 仮想化 DC の世代識別（VM-Generation ID）とスナップショット復元時の保護：[第26章 2.3節](26-virtualized-domain-controllers.md#ch26-vm-generation-id)、[第26章 2.4節](26-virtualized-domain-controllers.md#ch26-safe-restore)
- 複製のメタデータ、tombstone の伝播、残留オブジェクトが生じる仕組み：[第11章 2.7節](11-replication-model.md#ch11-deletion)
- 旧ファイル複製サービス（FRS）から移行された SYSVOL の DFSR 回復：[第13章 2.6節](13-sysvol-dfsr.md#ch13-initial-sync-recovery)
- Recycle Bin を有効にするフォレスト機能レベルの条件：[第23章 3.2節](23-functional-levels.md#ch23-feature-requirements)
- Windows LAPS による DSRM パスワードの管理と履歴：[第61章 2.4節](61-windows-laps.md#ch61-dsrm-recovery)
- 侵害後の永続化排除と、侵害からのバックアップからの回復の流れ：[第66章 3.2節](66-post-compromise-forest-recovery.md#ch66-isolated-restore)
- 症状から名前解決・認証・複製を切り分ける診断手順：[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)

[第28章](28-domain-rename.md#ch28-overview)では、サインイン名やドメイン名を変更したいときの代替手段、現行製品のサポート境界、および歴史的な[ドメイン名変更](../GLOSSARY.md#term-domain-rename)の仕組みを説明します。

<a id="ch27-references" name="ch27-references"></a>

## 参考資料

- [1] <a id="ch27-ref-1" name="ch27-ref-1"></a>Enable Active Directory Recycle Bin（既定で無効、不可逆、有効化後に削除した対象、全属性・リンクの保持、必要な権限）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/adac/active-directory-recycle-bin
- [2] <a id="ch27-ref-2" name="ch27-ref-2"></a>Advanced AD DS Management Using ADAC（状態、GUI の制約、親子の順序、180日の設定と60日の既定、必要な権限、一覧の件数の上限）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/adac/advanced-ad-ds-management-using-active-directory-administrative-center--level-200-
- [3] <a id="ch27-ref-3" name="ch27-ref-3"></a>MS-ADTS: Tombstone Lifetime and Deleted-Object Lifetime（未設定・最小値の規則）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/1887de08-2a9e-4694-95e2-898cde411180
- [4] <a id="ch27-ref-4" name="ch27-ref-4"></a>Active Directory Forest Recovery: Determine how to recover（有効期間、バックアップ、隔離、回復点）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-determine-how-to-recover
- [5] <a id="ch27-ref-5" name="ch27-ref-5"></a>Forest Recovery: Authoritative synchronization of DFSR-replicated SYSVOL。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-authoritative-recovery-sysvol
- [6] <a id="ch27-ref-6" name="ch27-ref-6"></a>Virtualized Domain Controller Deployment and Configuration（スナップショットはバックアップの代わりではない）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/virtual-dc/virtualized-domain-controller-deployment-and-configuration
- [7] <a id="ch27-ref-7" name="ch27-ref-7"></a>Get-ADOptionalFeature。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adoptionalfeature?view=windowsserver2025-ps
- [8] <a id="ch27-ref-8" name="ch27-ref-8"></a>Service overview and network port requirements。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [9] <a id="ch27-ref-9" name="ch27-ref-9"></a>MS-ADTS: Undelete Security Considerations（Reanimate-Tombstones、rename、CREATE_CHILD、DELETE 不要）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/c7279698-8aed-4e0b-b750-97c29f11b004
- [10] <a id="ch27-ref-10" name="ch27-ref-10"></a>MS-ADTS: Modify DN Security Considerations（name 属性への書き込みなど、名前の変更の条件）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/8b33677d-490f-4f6d-864f-d9677a8f3cff
- [11] <a id="ch27-ref-11" name="ch27-ref-11"></a>MS-ADTS: Undelete Constraints（同一 NC、状態、スキーマ、名前の制約）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/aea6c584-06b0-475c-a1fe-8e8105a1eaa2
- [12] <a id="ch27-ref-12" name="ch27-ref-12"></a>How to restore deleted user accounts and their group memberships in Active Directory（KB840001。Authoritative Restore によるバージョン番号の引き上げ、作られるファイル、メンバーシップの復元）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/retore-deleted-accounts-and-groups-in-ad
- [13] <a id="ch27-ref-13" name="ch27-ref-13"></a>NTDS Replication Event 2089 is logged if domain controllers aren't backed up in a given time period（KB914034。System State のバックアップと dSASignature、tombstoneLifetime の既定値）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/ntds-replication-event-2089-backup-latency-interval
- [14] <a id="ch27-ref-14" name="ch27-ref-14"></a>Abandoned objects block replication for Global Catalog naming contexts（recycled オブジェクトは tombstone と同じに扱われる）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/abandoned-objects-block-replication-global-catalog-naming-contexts
- [15] <a id="ch27-ref-15" name="ch27-ref-15"></a>Let nonadministrators view the contents of the Active Directory deleted objects container（削除したオブジェクトが残る期間、既定の閲覧権限）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/non-administrators-view-deleted-object-container
- [16] <a id="ch27-ref-16" name="ch27-ref-16"></a>Restoring an Active Directory Server（DSRM でのユーザーの確認と、復元に使う資格情報）。https://learn.microsoft.com/en-us/windows/win32/ad/restoring-an-active-directory-server
- [17] <a id="ch27-ref-17" name="ch27-ref-17"></a>New-ADOrganizationalUnit（誤削除防止の既定）。https://learn.microsoft.com/en-us/powershell/module/activedirectory/new-adorganizationalunit?view=windowsserver2025-ps
- [18] <a id="ch27-ref-18" name="ch27-ref-18"></a>[MS-ADTS] 3.1.1.3.4.1 LDAP Extended Controls（LDAP_SERVER_SHOW_DELETED_OID と LDAP_SERVER_SHOW_RECYCLED_OID の OID と意味）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/3c5e87db-4728-4f29-b164-01dd7d7391ea
- [19] <a id="ch27-ref-19" name="ch27-ref-19"></a>AD Forest Recovery: Invalidating the Current RID Pool。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-invaildate-rid-pool
- [20] <a id="ch27-ref-20" name="ch27-ref-20"></a>AD Forest Recovery: Backing up a full server（wbadmin -allCritical によるベアメタル回復対応バックアップ）。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-backing-up-a-full-server
- [21] <a id="ch27-ref-21" name="ch27-ref-21"></a>Dsamain（Active Directory Database Mounting Tool）。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/cc772168(v=ws.11)
- [22] <a id="ch27-ref-22" name="ch27-ref-22"></a>AD Forest Recovery: Raising RID pools（rIDAvailablePool の構造と +100,000 引き上げ手順）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-raise-rid-pool
- [23] <a id="ch27-ref-23" name="ch27-ref-23"></a>Get-ADObject（-IncludeDeletedObjects が付与する LDAP コントロール .417 と .2065）。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adobject?view=windowsserver2025-ps
- [24] <a id="ch27-ref-24" name="ch27-ref-24"></a>[MS-ADTS] 3.1.1.9.1 Recycle Bin Optional Feature（有効化に伴う既存 tombstone の recycled-object 変換とスコープ登録）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/e9482178-ee53-4b6c-841d-5259d6261985
- [25] <a id="ch27-ref-25" name="ch27-ref-25"></a>[MS-ADTS] 3.1.1.9 Optional Features（msDS-EnabledFeature と msDS-EnabledFeatureBL の対応）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/9ae2a9ad-970c-4938-a6bf-9c1fdc0b8b3e
- [26] <a id="ch27-ref-26" name="ch27-ref-26"></a>[MS-ADTS] 3.1.1.3.3.28 enableOptionalFeature（Manage-Optional-Features 制御アクセス権とドメイン名前付けマスター要件）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/3177e885-8912-471b-8fa5-761cabd6b3ff
- [27] <a id="ch27-ref-27" name="ch27-ref-27"></a>authoritative restore（ntdsutil サブコマンド仕様。既定値 100,000 にバックアップからの経過日数を掛けた分のバージョン引き上げと記載。[12] は既定値 100000 のみ記載）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/cc732211(v=ws.11)
- [28] <a id="ch27-ref-28" name="ch27-ref-28"></a>[MS-ADTS] 3.1.1.3.3.47 fixupObjectState（Windows Server 2025 での sAMAccountType・objectCategory 欠損修復）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/37294765-9e7d-41a1-aded-2d6f744eee8c
- [29] <a id="ch27-ref-29" name="ch27-ref-29"></a>Active Directory Forest Recovery Guide（隔離、DC の選び方、役割の強制転送、メタデータの削除、RID プール、DC の再展開）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-guide
- [30] <a id="ch27-ref-30" name="ch27-ref-30"></a>Privileged access devices（クリーン ソース原則）。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-devices
- [31] <a id="ch27-ref-31" name="ch27-ref-31"></a>Success criteria for privileged access strategy（クリーン ソース原則、セキュリティと生産性の両立）。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-success-criteria
- [32] <a id="ch27-ref-32" name="ch27-ref-32"></a>AD Forest Recovery - Perform initial recovery（最初の DC の復元、SYSVOL、RID プールの無効化と隔離内での確認）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-perform-initial-recovery
- [33] <a id="ch27-ref-33" name="ch27-ref-33"></a>AD Forest Recovery - Redeploy remaining DCs（追加の DC の再展開）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-restore-additional-dcs
- [34] <a id="ch27-ref-34" name="ch27-ref-34"></a>AD Forest Recovery - Clean up metadata of removed DCs（管理ツールごとのメタデータ削除手順）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-cleaning-metadata-of-removed-dcs
- [35] <a id="ch27-ref-35" name="ch27-ref-35"></a>Clean up AD DS server metadata。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/ad-ds-metadata-cleanup
- [36] <a id="ch27-ref-36" name="ch27-ref-36"></a>AD Forest Recovery - Configure the DNS server service（動的更新と GC の前提）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-configure-dns
- [37] <a id="ch27-ref-37" name="ch27-ref-37"></a>AD Forest Recovery - Cleanup（FSMO・DNS・外部信頼の再確立）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-cleanup
- [38] <a id="ch27-ref-38" name="ch27-ref-38"></a>Managing RID Issuance（イベント 16654 が記録される場合）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/managing-rid-issuance
- [39] <a id="ch27-ref-39" name="ch27-ref-39"></a>Restore-ADObject（`-NewName`、`-TargetPath`）。https://learn.microsoft.com/en-us/powershell/module/activedirectory/restore-adobject?view=windowsserver2025-ps

[前の章：第26章](26-virtualized-domain-controllers.md)｜[目次](../README.md#章一覧)｜[次の章：第28章](28-domain-rename.md)
