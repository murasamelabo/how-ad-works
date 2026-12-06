# Active Directory 複製の全体像

[前の章：第9章](09-network-firewall-architecture.md)｜[目次](../README.md#章一覧)｜[次の章：第11章](11-replication-model.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。Windows Server 2016、2019、2022 にも共通する複製の動作を扱います。

<a id="ch10-key-points" name="ch10-key-points"></a>

**この章のキーポイント**

- [AD DS](../GLOSSARY.md#term-ad-ds) は、書き込み可能な複数の[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）で変更を受け付け、後から複製で収束させる方式です。書き込み可能な各 DC が変更をローカルで確定するため高い可用性と拠点ごとの応答性を得られる一方、変更を複製で受け取るまでの間、同じオブジェクトを別々の DC で読むと結果が異なることがあります。
- 変更を取得するのは宛先の DC です。[サイト](../GLOSSARY.md#term-ad-site)内では変更通知、サイト間では[サイトリンク](../GLOSSARY.md#term-site-link)のスケジュールが、そのきっかけになります。
- 同じオブジェクトが複数の DC で変更された場合、原則として属性ごとに競合を解決します。グループのメンバーシップなど、[リンク値複製](../GLOSSARY.md#term-linked-value-replication)（LVR）の対象では1つずつの値が複製の単位になります。
- ディレクトリオブジェクトを運ぶ [AD DS の複製](../GLOSSARY.md#term-ad-replication)と、[SYSVOL](../GLOSSARY.md#term-sysvol) のファイルを運ぶ分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）は別系統のサービスです。

**目次**

- [1. 概要：Active Directory 複製とは何か、どの DC でも書き込める方式のメリット](#ch10-overview)
  - [1.1 Active Directory 複製とは何か](#ch10-overview-e57c625)
  - [1.2 どの DC でも書き込める方式のメリット](#ch10-overview-3bfdd72)
  - [1.3 全体像](#ch10-overview-ee1ae71)
- [2. 基本：Active Directory 複製を成り立たせる仕組み](#ch10-basics)
  - [2.1 複製が必要な理由と DC ごとの時間差](#ch10-replica-consistency)
  - [2.2 複製の範囲と構成要素の役割](#ch10-nc-scope)
  - [2.3 データを運ぶ方法](#ch10-change-transfer)
  - [2.4 同じ属性への変更の競合](#ch10-attribute-conflicts)
  - [2.5 リンク値複製](#ch10-linked-values)
  - [2.6 削除の複製と長期の切断](#ch10-deletion-retention)
  - [2.7 状態の確認に使う値とコマンド](#ch10-observations)
- [3. 詳細：進捗管理の記録と歴史的背景・パラメータ](#ch10-details)
  - [3.1 不必要な複製を抑える2つの記録](#ch10-progress-records)
  - [3.2 歴史的背景：Simple Mail Transfer Protocol（SMTP）によるサイト間の複製](#ch10-change-transfer-d11bd4d)
  - [3.3 歴史的背景：LVR より前に書き込まれた値](#ch10-linked-values-0539857)
  - [3.4 設定値・既定値・上限の一覧](#ch10-settings-limits)
- [4. 実機で確かめる：複製の状態・通信と障害切り分け](#ch10-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch10-ho-tools)
  - [4.2 複製の成否と反映までの時間差を確認する](#ch10-observe-replica-consistency)
  - [4.3 名前付けコンテキスト（NC）ごとの複製状態と SYSVOL の処理を確認する](#ch10-observe-nc-scope)
  - [4.4 データを運ぶ方法を確認する](#ch10-observe-change-transfer)
  - [4.5 読み取りで複製が止まった段階を確認する](#ch10-diagnosis)
- [まとめ](#ch10-summary)
- [参考資料](#ch10-references)

<a id="ch10-overview" name="ch10-overview"></a>

## 1. 概要：Active Directory 複製とは何か、どの DC でも書き込める方式のメリット

<a id="ch10-overview-e57c625" name="ch10-overview-e57c625"></a>

### 1.1 Active Directory 複製とは何か

Active Directory 複製は、書き込み可能な DC が受け付けた変更を他の DC へ届け、全 DC のディレクトリを同じ状態へそろえる仕組みです[[1]](#ch10-ref-1)[[2]](#ch10-ref-2)。第II部（[第5章](05-dns-ad.md#ch05-overview)〜[第9章](09-network-firewall-architecture.md#ch09-overview)）で扱った [Domain Name System](../GLOSSARY.md#term-dns)（DNS）、時刻同期、リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）、ネットワーク境界が、その前提になります。

Active Directory 複製には、次の4つの特徴があります[[1]](#ch10-ref-1)[[2]](#ch10-ref-2)。

| 特徴 | 内容 |
| --- | --- |
| マルチマスターと時間差 | 書き込み可能な複数の DC がそれぞれ変更をローカルで確定させ、後から複製で全 DC へ届けるため、反映までに時間差が生じる |
| [名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）単位の範囲 | 複製はディレクトリ全体ではなく名前付けコンテキスト（NC）という区画ごとに行われ、保有する DC と成否の記録も NC ごとに分かれる |
| 宛先起点の取得（プル型）RPC | 知識整合性チェッカー（[KCC](../GLOSSARY.md#term-kcc)）が作る受信接続を使い、宛先の DC が提供元の DC へ未取得の変更を RPC で要求して取得する |
| 共通規則による収束と別系統の SYSVOL | 同時更新の競合と削除は全 DC 共通の規則で収束させ、SYSVOL のファイルは AD DS 複製とは別系統の DFSR で複製する |

保存の成功と、ほかの DC から新しい値を確認できるようになるまでの時間差を[図10-1](#figure-10-replication-overview-02)に示します。

<a id="figure-10-replication-overview-02" name="figure-10-replication-overview-02"></a>

![図10-1 保存の成功と、ほかの DC から読めるまでの時間差](../images/10-replication-overview-02.png)

**図10-1**　保存の成功と、ほかの DC から読めるまでの時間差

[図10-1](#figure-10-replication-overview-02)では、変更を受け付けた提供元 DC は保存に成功した時点から新しい値を確認できるのに対し、宛先 DC は複製が届くまで古い値のままになり、この区間が時間差になります。複製が届いた後になって初めて宛先 DC でも新しい値を確認できます。また、DC 間の複製がそろっても、[アクセストークン](../GLOSSARY.md#term-access-token)の更新は別のタイミングになります。

Active Directory 複製は全 DC の収束を保証しますが、保存直後の即時反映や業務上の正しさの判定は対象外です[[1]](#ch10-ref-1)[[2]](#ch10-ref-2)。

| 保証すること | 保証しないこと |
| --- | --- |
| 新しい更新が止まり、それまでの変更がすべて届けば、すべての DC が同じ状態に収束すること | 保存に成功した瞬間に、すべての DC から新しい値が読めること |
| 同時更新の競合を、どの DC で評価しても同じ結果になる規則で決めること | 同時更新のうち、どちらの入力が業務上正しかったかを判断すること |
| ディレクトリオブジェクトと属性を NC ごとに複製すること | AD DS の複製が正常なときに、SYSVOL のファイルやログオン済みユーザーのアクセストークンまで同時に最新になること |

複製の全体像は、次の作業で必要になります。

- 運用：ユーザーやグループの変更が別拠点の DC へ反映されない原因を、遅延・経路・SYSVOL 分離のどこにあるかで切り分ける
- セキュリティ：[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）の一方向複製や、複製 RPC の暗号化・ポート要件を境界設計と整合させる
- 移行と回復：長期間停止していた DC を再接続してよいか、あるいは復元で更新シーケンス番号（[USN](../GLOSSARY.md#term-usn)）が過去の値に戻る [USN ロールバック](../GLOSSARY.md#term-usn-rollback)が起きていないかを判断する

<a id="ch10-overview-3bfdd72" name="ch10-overview-3bfdd72"></a>

### 1.2 どの DC でも書き込める方式のメリット

マルチマスターのプル型モデルと NC 単位の分離を組み合わせた Active Directory 複製は、次の要件を満たします[[1]](#ch10-ref-1)[[2]](#ch10-ref-2)。

- 複数の拠点に分散した DC がそれぞれ認証と更新を受け付け、一部の DC や回線が止まっても運用を継続できること
- サイト内では変更を速やかに伝えつつ、帯域の限られたサイト間では通信量と回数を抑えて運用できること
- ディレクトリデータと SYSVOL のファイル群を、それぞれの更新特性に合った仕組みで独立に同期できること

AD DS の複製では、書き込み可能な各 DC がローカルで変更を確定し、宛先の DC が提供元へ未取得分を要求して取得します[[1]](#ch10-ref-1)[[3]](#ch10-ref-3)。サイト内では変更通知で遅延を小さくし、サイト間ではサイトリンクの複製間隔とスケジュールで通信量と回数を抑え、圧縮して転送します[[8]](#ch10-ref-8)[[10]](#ch10-ref-10)。

例外として、物理的な保護が弱い拠点や境界セグメントに置く RODC は変更を受け付けず、書き込み可能 DC からの一方向受信のみを行います[[2]](#ch10-ref-2)。また、[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）は他ドメインの NC について、すべての属性ではなく[部分属性セット](../GLOSSARY.md#term-pas)に含まれる属性だけの読み取り専用部分[レプリカ](../GLOSSARY.md#term-replica)を保持します[[2]](#ch10-ref-2)。

この方式では、次の課題に対応する仕組みが必要になります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 反映までの時間差の把握 | 保存の成功、他 DC への到達、アクセストークン更新の段階を切り分ける | ローカル確定と遅延の分離、状態集計 |
| NC ごとの範囲と役割・SYSVOL の分離 | どの DC がどの NC を持ち、どのサービスが経路の計算とデータ転送を行うかを明確にする | NC ごとの複製範囲、KCC とサイト間トポロジージェネレーター（[ISTG](../GLOSSARY.md#term-istg)）による受信接続、RODC 一方向複製、SYSVOL の DFSR 分離 |
| 帯域と即時性の両立および安全な転送 | サイト内は速やかに、サイト間は帯域を抑えて暗号化転送する | 宛先起点の RPC（`IDL_DRSGetNCChanges`）、パケットプライバシー、サイト内通知とサイト間複製間隔 |
| 同時更新と大規模グループの収束 | 複数 DC での同時更新やメンバー追加を全 DC で同じ結果にそろえる | 属性スタンプ比較、リンク値複製（LVR） |
| 削除の伝達と長期切断・重複転送の防止 | 削除の事実を確実に届け、保持期間超過や同じ変更の再送を防ぐ | tombstone と保持期間、strict replication consistency、[high-watermark](../GLOSSARY.md#term-high-watermark) と [up-to-dateness vector](../GLOSSARY.md#term-utd-vector)（UTD） |

<a id="ch10-overview-ee1ae71" name="ch10-overview-ee1ae71"></a>

### 1.3 全体像

ディレクトリの複製を行う3つの役割と、別系統で動く SYSVOL 複製の関係を[図10-2](#figure-10-replication-overview-01)に示します。

<a id="figure-10-replication-overview-01" name="figure-10-replication-overview-01"></a>

![図10-2 複製の3つの役割と、別系統の SYSVOL 複製](../images/10-replication-overview-01.png)

**図10-2**　複製の3つの役割と、別系統の SYSVOL 複製

[図10-2](#figure-10-replication-overview-01)のように、ディレクトリの複製は経路を作る役割、送る変更を選ぶ役割、データを運ぶ役割の3つに分かれています。複製の経路（接続）を作るのは KCC、送る変更を選ぶのは USN と複製進捗の記録（high-watermark・UTD ベクトル）を使う複製モデル、実際のデータを運ぶのは RPC です。一方、SYSVOL のファイルは別プロセスで動く DFSR が複製するため、AD DS の複製とは成否を別々に確かめます。

<a id="ch10-basics" name="ch10-basics"></a>

## 2. 基本：Active Directory 複製を成り立たせる仕組み

<a id="ch10-replica-consistency" name="ch10-replica-consistency"></a>

### 2.1 複製が必要な理由と DC ごとの時間差

複製は、複数の DC が同じディレクトリを持つための仕組みです。変更は書き込んだ DC で先に確定して後からほかの DC へ届くため、複製が終わるまでは DC ごとに見える内容が食い違います。

<a id="ch10-replica-consistency-04a5126" name="ch10-replica-consistency-04a5126"></a>

#### 2.1.1 複数の DC が同じデータを持つ理由

AD DS の DC は同じディレクトリデータの複製を持ち、認証や検索を複数の場所で提供します。書き込み可能 DC は通常の変更をローカルに確定でき、その変更を他 DC が取得します。各 DC が変更をローカルで受け付けるので、可用性が高く、近い DC から応答を得られる一方、変更直後には DC ごとに見える状態が違うことがあります[[1]](#ch10-ref-1)[[2]](#ch10-ref-2)。

複製には、次の4つの目的があります。

- 受け付けた変更を、その NC を持つすべての DC へ届ける
- 同じ変更を何度も送らない
- 別々の DC で同時に行われた変更を、共通の規則で解決する
- 最終的にすべての DC を同じ状態にそろえる

このため、「管理ツールで保存に成功した」ことと「すべての DC から新しい値が読める」ことの間には、時間差があります。

実機で確かめる：[4.2.1 複製全体の状態を replsummary で確認する](#ch10-screen-verify-09-01-section)

<a id="ch10-replica-consistency-e1d1b6b" name="ch10-replica-consistency-e1d1b6b"></a>

#### 2.1.2 保存の成功とほかの DC への反映の時間差

たとえば、中央の DC で利用者をグループへ追加した直後は、支店の DC に変更前の関係がまだ残っていることがあります。反映までの時間差は、[1.1節](#ch10-overview-e57c625)の[図10-1](#figure-10-replication-overview-02)に示したとおり、変更を受け付けた DC と、まだ受け取っていない DC で読み取れる値が異なる区間として表れます。

管理ツールで保存に成功したことは変更を受け付けた DC で確定したことを意味し、ほかの DC から読めるようになるのは複製という別の段階です。サイト間の複製間隔や通信障害があれば、その分だけ時間差は広がります。さらに、複製がそろった後も、ログオン済みのユーザーのアクセストークンは別のタイミングで更新されます（[第37章 2.4節](37-access-tokens.md#ch37-logon-token)）。

さらに詳しく：[第37章 2.4 トークンが作られる順序](37-access-tokens.md#ch37-logon-token)

実機で確かめる：[4.2 複製の成否と反映までの時間差を確認する](#ch10-observe-replica-consistency)、[4.2.2 宛先ドメインコントローラーの受信複製を止める](#ch10-screen-verify-09-02-a-section)

<a id="ch10-nc-scope" name="ch10-nc-scope"></a>

### 2.2 複製の範囲と構成要素の役割

[2.1節](#ch10-replica-consistency)で見た時間差は、ディレクトリ全体で一様に起きるわけではありません。複製は NC という区画ごとに行われ、経路の計算は KCC、送る変更の選択は AD DS の複製モデル、データの転送は RPC が行います。SYSVOL のファイルは、これとは別のサービスで複製されます。

<a id="ch10-nc-scope-edbdc98" name="ch10-nc-scope-edbdc98"></a>

#### 2.2.1 NC ごとに決まる複製の範囲

複製は、ディレクトリ全体を1つの単位として扱うのではなく、NC（名前付けコンテキスト。ディレクトリパーティション）ごとに進みます。NC によって、どの DC が持つかが違います。[スキーマ](../GLOSSARY.md#term-schema) NC と構成 NC は[フォレスト](../GLOSSARY.md#term-forest)のすべての DC が持ち、ドメイン NC はそのドメインの DC が持ち、DNS などのアプリケーション NC は、その NC を持つよう構成された DC だけが持ちます。GC は他ドメインのドメイン NC も持ちますが（[第15章 2.2節](15-global-catalog.md#ch15-replicas-and-pas)）、それは部分属性セットに含まれる属性だけの読み取り専用の部分レプリカであり、すべての属性を持つ完全なレプリカではありません。RODC は読み取り専用のレプリカを持ち、パスワードなどの秘密を保存できるアカウントも限られるので、書き込み可能な DC と同じ条件では複製されません[[2]](#ch10-ref-2)。

どの DC がどの NC を持つのか、複製の届く範囲の違いを[図10-3](#figure-10-replication-overview-03)に示します。

<a id="figure-10-replication-overview-03" name="figure-10-replication-overview-03"></a>

![図10-3 NC ごとに決まる複製の範囲](../images/10-replication-overview-03.png)

**図10-3**　NC ごとに決まる複製の範囲

[図10-3](#figure-10-replication-overview-03)のとおり、どの DC へ複製されるかは NC の種類によって決まります。スキーマ NC と構成 NC はフォレスト内のすべての DC が持ち、ドメイン NC はそのドメインに属する DC だけが持ちます。DNS のゾーンを格納するようなアプリケーション NC は、保持するよう構成された DC だけに複製されます。さらにドメイン A の GC は、ドメイン B の NC を部分レプリカとして保持します。

このため、ある2台の間で構成 NC が同期していても、それは DNS ゾーンのアプリケーション NC やドメイン NC まで同期した証拠にはなりません。複製の成否は、NC と相手の組ごとに記録されます。正常かどうかは、対象の NC、相手の DC、成功・失敗が起きた時刻まで見て初めて判断できます。

実機で確かめる：[4.3.1 NC ごとの受信状態を確認する](#ch10-screen-verify-09-03-section)

<a id="ch10-nc-scope-0ab621d" name="ch10-nc-scope-0ab621d"></a>

#### 2.2.2 経路、変更の選択、転送の3つの役割

[1.3節](#ch10-overview-ee1ae71)の[図10-2](#figure-10-replication-overview-01)に示した3つの役割は、それぞれ別の層で動きます。KCC は、構成 NC 上の接続オブジェクトとして「どの DC から受け取るか」の経路を決めます（[2.2.3節](#ch10-nc-scope-566648e)）。複製モデルは、USN・high-watermark・UTD ベクトルで「未取得の変更だけ」を選び出します（[3.1節](#ch10-progress-records)）。実際の変更データは、その接続に沿って宛先起点の RPC（`IDL_DRSGetNCChanges`）で転送されます（[2.3節](#ch10-change-transfer)）。このため、複製障害では、接続がない（経路）、進捗記録や保持期間で止まる（選択）、RPC の通信・DNS の名前解決・認証が成立しない（転送）のどこが原因かを切り分けます（調べる順序は[4.5節](#ch10-diagnosis)）。なお、SYSVOL のファイルは別プロセスの DFSR が複製するため（[2.2.6節](#ch10-nc-scope-75f8825)）、AD DS の複製と SYSVOL 複製の成否は別々に確かめます。

<a id="ch10-nc-scope-566648e" name="ch10-nc-scope-566648e"></a>

#### 2.2.3 KCC が作る経路と RODC への一方向の複製

KCC は各 DC で動き、複製のトポロジー（どの DC がどの DC から変更を受け取るか）を計算して、その DC を宛先とする受信接続を作ります。サイト内の書き込み可能な DC の間ではリングとそれを短絡する接続を、サイト間では NC ごとのスパニングツリー系の構成を使います。サイト間の接続は、サイトごとのISTG が計算します。サイトリンクは、コストと到達条件を KCC に与える設計の入力であり、物理的な回線を作る機能ではありません（[第12章 2.5節](12-replication-topology.md#ch12-kcc-processing)）[[2]](#ch10-ref-2)。KCC が作るサイト内・サイト間の接続の形を[図10-4](#figure-10-replication-overview-04)に示します。

<a id="figure-10-replication-overview-04" name="figure-10-replication-overview-04"></a>

![図10-4 KCC が作る受信接続](../images/10-replication-overview-04.png)

**図10-4**　KCC が作る受信接続

[図10-4](#figure-10-replication-overview-04)が示すように、サイト内では KCC が書き込み可能な DC どうしをリング状につなぎ、必要に応じてリングを短絡する接続も作ります。一方、サイト間の接続はサイトごとに選ばれた ISTG が、サイトリンクのコストと到達条件を入力にして計算します。

RODC のディレクトリ複製は、書き込み可能な DC から RODC への一方向です。RODC はディレクトリへの変更を受け付けないので、書き込み可能な DC が RODC から変更を取得する必要はなく、RODC がほかのサイトへ変更を中継する提供元になることもありません[[2]](#ch10-ref-2)。パスワードなどの秘密は、通常の NC の差分とは別に、パスワードレプリケーションポリシーで許されたアカウントについてだけ RODC に保存され、それ以外のアカウントの認証は書き込み可能な DC へ転送されます。この一方向の関係と RODC の制約を[図10-5](#figure-10-replication-overview-05)に示します。

<a id="figure-10-replication-overview-05" name="figure-10-replication-overview-05"></a>

![図10-5 RODC への複製は一方向](../images/10-replication-overview-05.png)

**図10-5**　RODC への複製は一方向

[図10-5](#figure-10-replication-overview-05)が表すように、RODC への複製は書き込み可能な DC から RODC へ向かう一方向に限られ、RODC がほかの DC への提供元になることはありません。

<a id="ch10-observe-kcc-connections" name="ch10-observe-kcc-connections"></a>

#### 2.2.4 KCC が作成した接続オブジェクトとサイトごとの ISTG の表示

KCC が自動生成した受信接続オブジェクト（`AutoGenerated : True`）の一覧とサイトごとの ISTG は、`Get-ADReplicationConnection` と `Get-ADReplicationSite` で確認できます。

```powershell
Get-ADReplicationConnection -Filter * |
    Select-Object @{n='From';e={($_.ReplicateFromDirectoryServer -split ',')[1]}}, @{n='To';e={($_.ReplicateToDirectoryServer -split ',') | Select-Object -First 1}}, AutoGenerated |
    Sort-Object To, From |
    Format-Table -AutoSize
Get-ADReplicationSite -Filter * -Properties InterSiteTopologyGenerator |
    Select-Object Name, @{n='ISTG';e={if($_.InterSiteTopologyGenerator){($_.InterSiteTopologyGenerator -split ',')[1]}else{'(none)'}}} |
    Format-Table -AutoSize
```

<a id="ch10-screen-verify-09-07" name="ch10-screen-verify-09-07"></a>

![画面10-1 KCC が生成した接続オブジェクトの一覧とサイトごとの ISTG](../images/captures/VERIFY-10-07.png)

**画面10-1**　KCC が生成した接続オブジェクトの一覧とサイトごとの ISTG

[画面10-1](#ch10-screen-verify-09-07)では、すべての接続が `AutoGenerated : True` として作成され、同一サイト内の書き込み可能 DC どうしが相互に接続される一方、別サイト（`Osaka`）の `DC03` は `DC02` からの受信接続を1本持っています。書き込み可能 DC 上の構成 NC から見える `CN=DC01` から `CN=RODC01` への接続は、SYSVOL 複製専用の接続（`RODC Connection (SYSVOL)`）です。`RODC01` が AD DS 複製に使う受信接続は、`RODC01` のローカルデータベース（DB）内に保持されます（次節の[画面10-2](#ch10-screen-verify-09-08)で確認する `DC01`・`DC03` からの接続。[第12章 4.4.4節](12-replication-topology.md#ch12-screen-verify-11-03-a-section)）。あわせて、`Default-First-Site-Name` の ISTG が `DC01`、`Osaka` の ISTG が `DC03` であることも確認できます。

<a id="ch10-observe-dc-types-and-rodc-repl" name="ch10-observe-dc-types-and-rodc-repl"></a>

#### 2.2.5 DC の役割一覧と RODC の受信複製パートナーの表示

ドメイン内の各 DC について書き込み可能 DC・GC・RODC の種別（`IsGlobalCatalog`・`IsReadOnly`）と、RODC が持つ受信複製パートナーおよび NC は、`Get-ADDomainController` と `repadmin /showrepl` で確認できます。

```powershell
Get-ADDomainController -Filter * |
    Select-Object HostName, Site, IsGlobalCatalog, IsReadOnly |
    Format-Table -AutoSize
repadmin /showrepl rodc01.ad.example.com /csv |
    ConvertFrom-Csv |
    Select-Object -First 6 'Source DSA', 'Naming Context', 'Number of Failures' |
    Format-Table -AutoSize
```

<a id="ch10-screen-verify-09-08" name="ch10-screen-verify-09-08"></a>

![画面10-2 Get-ADDomainController 一覧（GC/RODC）と RODC の repadmin /showrepl 結果](../images/captures/VERIFY-10-08.png)

**画面10-2**　Get-ADDomainController 一覧（GC/RODC）と RODC の repadmin /showrepl 結果

[画面10-2](#ch10-screen-verify-09-08)の上段では、書き込み可能な DC の `IsReadOnly` が `False` であるのに対し、サイト `Osaka` に置かれた `RODC01` のみが `IsReadOnly : True`（かつ `IsGlobalCatalog : True`）となっています。下段の `repadmin /showrepl` では、`RODC01` の受信元（`Source DSA`）に書き込み可能な `DC01` と `DC03` が並びます。子ドメインの読み取り専用部分レプリカ（GC として保持する NC）、所属ドメイン NC、`Configuration` NC のいずれも `Number of Failures` が `0` で、受信できています。[画面10-4](#ch10-screen-verify-09-01)で `RODC01` が `Source DSA` に現れなかったことと合わせると、RODC の複製が書き込み可能な DC からの一方向であることが確認できます。

<a id="ch10-nc-scope-75f8825" name="ch10-nc-scope-75f8825"></a>

#### 2.2.6 SYSVOL は別の仕組みで複製される

[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）は、2つの場所に分かれて保存されます。ディレクトリにある GPO のオブジェクトは AD DS の複製で配られ、SYSVOL にあるポリシーのファイル、テンプレート、スクリプトは、DFSR で配られます（[第13章 2.1節](13-sysvol-dfsr.md#ch13-sysvol-role)、[第42章 2.7節](42-core-group-policy.md#ch42-gpo-replication)）。

2つは別々に複製されるので、AD DS の複製が成功していても SYSVOL のファイルがそろっていないことがあり、DFSR が正常でも GPO のディレクトリ側の状態が古いことがあります。GPO が期待どおりに適用されないときは、ディレクトリ側と SYSVOL 側のそれぞれについて、バージョンと実際の内容、共有、権限を確かめる必要があります。Windows Server 2019 以降の DC を使うには SYSVOL を DFSR へ移行しておく必要があるので（[第13章 2.7節](13-sysvol-dfsr.md#ch13-frs-migration)）、旧来のファイル複製サービス（[FRS](../GLOSSARY.md#term-frs)）を前提にした説明は、Windows Server 2025 の標準の方式には当てはまりません。

さらに詳しく：[第13章「旧 FRS と現行 SYSVOL DFSR 複製の仕組み」](13-sysvol-dfsr.md#ch13-sysvol-role-eacc280)

実機で確かめる：[4.3 名前付けコンテキスト（NC）ごとの複製状態と SYSVOL の処理を確認する](#ch10-observe-nc-scope)、[4.3.2 ディレクトリ複製と SYSVOL 複製の実行主体を分ける](#ch10-screen-verify-09-04-section)

<a id="ch10-change-transfer" name="ch10-change-transfer"></a>

### 2.3 データを運ぶ方法

ディレクトリ複製は、変更を受け取る宛先 DC が提供元 DC へ要求して取得する方式であり、取得を始めるきっかけがサイトの内と外で異なります。

<a id="ch10-change-transfer-8a55545" name="ch10-change-transfer-8a55545"></a>

#### 2.3.1 宛先が提供元に変更を要求する

ディレクトリ複製は RPC over IP を使います。変更を受け取る側（宛先）の DC が、提供元の DC へ、まだ受け取っていない変更を送るよう要求し、属性、リンク値、メタデータ、どこまで送ったかを示す進捗を応答として受け取ります。この要求と応答は、ディレクトリ複製に使う RPC の仕様である MS-DRSR（Directory Replication Service Remote Protocol）の IDL_DRSGetNCChanges などで定義されています。変更通知は相手に複製を始めるよう促すだけで、通知そのものがデータを押し出すわけではありません[[1]](#ch10-ref-1)[[3]](#ch10-ref-3)。

変更通知から宛先が変更を取得するまでの通信の流れを[図10-6](#figure-10-replication-overview-06)に示します。

<a id="figure-10-replication-overview-06" name="figure-10-replication-overview-06"></a>

![図10-6 宛先が提供元から変更を取得する流れ](../images/10-replication-overview-06.png)

**図10-6**　宛先が提供元から変更を取得する流れ

[図10-6](#figure-10-replication-overview-06)の流れでは、変更を受け付けた提供元 DC がまず宛先 DC へ370バイトの短い変更通知を送ります（1）。通知を受けた宛先 DC がまだ取得していない変更を要求し（626バイト、2）、それに応えて提供元 DC が実際の変更データを返します（2994バイト、3）。変更データ本体が運ばれるのは3の応答だけであり、通知や要求のパケットは1属性の変更例で数百バイトと小さく保たれます。

実機で確かめる：[4.4.1 変更に伴う複製の呼び出し（DsBind、DsReplicaSync、DsGetNCChanges）の向きと大きさ](#ch10-screen-verify-09-05-a-section)

<a id="ch10-change-transfer-9b6f774" name="ch10-change-transfer-9b6f774"></a>

#### 2.3.2 認証、暗号化、ポート

MS-DRSR は、RPC を呼び出す側の DC（DC クライアント）に `RPC_C_AUTHN_LEVEL_PKT_PRIVACY` を要求し、RPC メッセージの完全性と暗号化を必須とします。DC クライアントは、呼び出し先の DC を、その DC が提供するサービスの[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）で認証し、相互認証を要求する場合は [Kerberos](../GLOSSARY.md#term-kerberos) プロバイダー `RPC_C_AUTHN_GSS_KERBEROS` を指定します。これは DC 複製固有の要件であり、任意の RPC が既定で同じ保護を使うという意味ではありません。また、複製は [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）の検索を繰り返して差分を集める方式ではなく、複製専用のプロトコルと、複製のための権限を使います[[7]](#ch10-ref-7)。

RPC の接続は、TCP 135 の [RPC エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)（EPM）を経て動的ポートへ張られます。ファイアウォールでは TCP 135 に加えて動的ポートの範囲も許可してください（[第8章 2.2節](08-rpc.md#ch08-endpoint-binding)・[2.7節](08-rpc.md#ch08-firewall-ports)、[第11章 2.9.2節](11-replication-model.md#ch11-ports)）[[5]](#ch10-ref-5)。

<a id="ch10-change-transfer-15547a0" name="ch10-change-transfer-15547a0"></a>

#### 2.3.3 サイト内の変更通知とサイト間の複製間隔

サイト内では、ネットワークが速く安定していることを前提に、変更通知で遅延を小さくします。DC は変更を書き込むと、既定では15秒後に最初の複製相手へ通知し、その後は3秒おきに次の相手へ通知します[[9]](#ch10-ref-9)。通知を受けた相手は、すぐに変更を取得します。サイト間では、既定では変更通知を使わず、サイトリンクに設定した複製間隔（既定180分、最小15分）とスケジュールに従って、定期的に取得します[[8]](#ch10-ref-8)[[10]](#ch10-ref-10)。サイト間の複製は既定で圧縮もされます[[8]](#ch10-ref-8)。ただし、圧縮は転送量を減らすためのもので、暗号化の代わりにはなりません。通信の機密性は、[2.3.2節](#ch10-change-transfer-9b6f774)で述べた RPC のパケットプライバシーで守られます。

サイト間では、変更が届くまでに最大でサイトリンクの複製間隔の分だけ待つことになります。同じ変更に対する2つの DC（同じサイトの宛先 DC と別サイトの宛先 DC）の取得タイミングの違いを[図10-7](#figure-10-replication-overview-07)で比較します。

<a id="figure-10-replication-overview-07" name="figure-10-replication-overview-07"></a>

![図10-7 同じサイトと別のサイトで違う取得の時刻](../images/10-replication-overview-07.png)

**図10-7**　同じサイトと別のサイトで違う取得の時刻

[図10-7](#figure-10-replication-overview-07)のとおり、変更を受け付けた提供元 DC と同じサイトにある宛先 DC は、変更から既定15秒後の通知（以降は3秒おき）を受け取って直後に差分を取得します。これに対して別サイトの宛先 DC は既定では変更通知を受け取らないため、変更の直後は前回の取得状態のまま変わらず、サイトリンクの複製間隔（既定180分・最小15分）の到来時に取得します。このように、サイト内では変更通知が、サイト間では複製間隔が取得のきっかけになります。

複製にかかわる時間の設定は、次の3つがあり、それぞれ独立しています。

- サイト内の変更通知の遅延：既定で最初の相手まで15秒、以降3秒おき[[9]](#ch10-ref-9)
- サイトリンクの複製間隔：既定180分、最小15分。スケジュールで開いている時間帯にだけ使う[[10]](#ch10-ref-10)
- KCC が経路を計算し直す周期：既定15分（[第12章 2.5.1節](12-replication-topology.md#ch12-kcc-processing-d63526e)）[[16]](#ch10-ref-16)

KCC の再計算は経路を作り直す処理であり、データを運ぶ周期ではありません。「AD は15分ごとにすべてを同期する」という説明は、これらを1つのタイマーと取り違えたものです。

<a id="ch10-observe-intrasite-notify-timers" name="ch10-observe-intrasite-notify-timers"></a>

#### 2.3.4 サイト内の変更通知タイマーと最終同期時刻の表示

サイト内の変更通知タイマーは、構成 NC の `CN=Partitions` 配下にある各 `crossRef` オブジェクトの `msDS-Replication-Notify-First-DSA-Delay` と `msDS-Replication-Notify-Subsequent-DSA-Delay` で NC ごとに管理されます。この値は `repadmin /notifyopt` で確認と変更ができます（[3.4節](#ch10-settings-limits)）[[9]](#ch10-ref-9)。次のコマンドは、DC ローカルの `HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` にある通知タイマー名のレジストリ値と、`repadmin /showrepl` による各 NC の最終成功時刻を表示します。ドメインコントローラー上の管理者 PowerShell で実行してください。

```powershell
# 1台目のドメインコントローラー（dc01）上の管理者 PowerShell で実行する
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' -ErrorAction SilentlyContinue |
    Select-Object 'Replicator notify pause after modify (secs)', 'Replicator notify pause between DSAs (secs)' |
    Format-List
repadmin /showrepl dc01.ad.example.com /csv |
    ConvertFrom-Csv |
    Select-Object -First 6 'Source DSA', 'Naming Context', 'Last Success Time' |
    Format-Table -AutoSize
```

<a id="ch10-screen-verify-09-09" name="ch10-screen-verify-09-09"></a>

![画面10-3 NTDS\Parameters の変更通知タイマー設定と repadmin /showrepl 最終成功時刻](../images/captures/VERIFY-10-09.png)

**画面10-3**　NTDS\Parameters の変更通知タイマー設定と repadmin /showrepl 最終成功時刻

[画面10-3](#ch10-screen-verify-09-09)の上段では、`NTDS\Parameters` の `Replicator notify pause after modify (secs)` と `Replicator notify pause between DSAs (secs)` の双方が空欄（レジストリ値は未作成）です。実効値は、`repadmin /notifyopt dc01.ad.example.com "DC=ad,DC=example,DC=com"` か、対象 `crossRef` オブジェクトの `msDS-Replication-Notify-First-DSA-Delay` と `msDS-Replication-Notify-Subsequent-DSA-Delay` で照会してください。`crossRef` の属性が未設定なら、既定値（最初の相手へ15秒後、以降の相手へ3秒おき）で動作します[[9]](#ch10-ref-9)。下段の `repadmin /showrepl` では、`Source DSA` と `Naming Context` の組ごとに `Last Success Time` が記録されており、変更の頻度や相手サイトの違いに応じて NC ごとに同期時刻が更新されていることを確認できます。

タイマーを短くすると反映は早まり、長くすると連続した変更がまとまりやすくなります（[3.4節](#ch10-settings-limits)）。試験用の環境で通知タイマーの違いを試すときは、`repadmin /notifyopt dc01.ad.example.com "DC=ad,DC=example,DC=com" /first:5 /sub:1` で `crossRef` の属性を変更し、試験用オブジェクトを更新してから別の DC へ反映されるまでの秒数を測ってください。確認後は `/first:15 /sub:3`（または該当属性のクリア）で既定値へ戻してください[[9]](#ch10-ref-9)。本番環境では実行しないでください。

さらに詳しく：[3.1 不必要な複製を抑える2つの記録](#ch10-progress-records)、[3.2 歴史的背景：Simple Mail Transfer Protocol（SMTP）によるサイト間の複製](#ch10-change-transfer-d11bd4d)

実機で確かめる：[4.4 データを運ぶ方法を確認する](#ch10-observe-change-transfer)、[4.4.2 同一サイトと別サイトでの最終複製時刻の差を確認する](#ch10-screen-verify-09-06-a-section)

<a id="ch10-attribute-conflicts" name="ch10-attribute-conflicts"></a>

### 2.4 同じ属性への変更の競合

変更を重複なく届けても、2台の DC が互いの変更を受け取る前に同じ属性を変えると、値が食い違います。複製は、どの DC で処理しても同じ結果になる規則でこれを解決します。

<a id="ch10-attribute-conflicts-fb08564" name="ch10-attribute-conflicts-fb08564"></a>

#### 2.4.1 スタンプを比べる順序

同時に変更が起きたときは、一般属性の競合解決スタンプに含まれるバージョン、発生元時刻、発生元 DC のデータベース世代を識別するグローバル一意識別子（GUID）である [invocation ID](../GLOSSARY.md#term-invocation-id) を順に比較して、結果が1つに決まるようにします。通常のバージョンの範囲では高いバージョンを優先し、同じバージョンなら後の時刻、それも同じなら発生元の invocation ID の大小で決めます[[4]](#ch10-ref-4)。

競合解決スタンプを比較する3段階の順序を[図10-8](#figure-10-replication-overview-09)に示します。

<a id="figure-10-replication-overview-09" name="figure-10-replication-overview-09"></a>

![図10-8 同じ属性への競合を決める順序](../images/10-replication-overview-09.png)

**図10-8**　同じ属性への競合を決める順序

[図10-8](#figure-10-replication-overview-09)のとおり、競合解決ではバージョン、発生元時刻、invocation ID の3つをこの順に比較します。バージョンが違えば高い側が勝ち、同じなら発生元時刻が後の側が勝ちます。時刻まで同じであっても、最後に invocation ID の大小で必ず1つに決まるため、どの DC で評価しても同じ結果になります。

勝つのは、より多く更新されてバージョンが大きくなった側であり、同じ回数なら後の時刻に変更した側です。最後に届いた値、プライマリドメインコントローラー（PDC）エミュレーターで変更した値、USN の大きい側の値は、いずれも無条件には勝ちません。USN は、各 DC が自分のデータベース更新ごとに振る通し番号です。バージョンは32ビットの整数で、最大値の次は0に戻るので、仕様は折り返しを考慮した比較の手順を定めています[[4]](#ch10-ref-4)。複製の結果を自作のツールで再現するときに単純な整数の大小比較で済ませると、折り返しが起きたときに結果がずれます。

<a id="ch10-attribute-conflicts-8ff49fc" name="ch10-attribute-conflicts-8ff49fc"></a>

#### 2.4.2 属性ごとの判断と構造にかかわる競合

競合の判断は属性ごとに行われるので、2台が同じオブジェクトの別々の属性を変更した場合は、両方の変更が採用され得ます。一方、同じ名前のオブジェクトが2台で作られた場合、移動先の親が別の DC で削除された場合、削除と変更が重なった場合などは、属性の値の比較だけでは決まらず、ディレクトリの構造を扱う別の規則で処理されます（[第11章 2.5節](11-replication-model.md#ch11-conflict)）。どの規則も、すべての DC を同じ結果にそろえるためのものであり、どちらの入力が業務上正しかったかを判断するものではありません。

さらに詳しく：[第11章「Active Directory 複製モデルの仕組み」](11-replication-model.md#ch11-conflict)

実機で確かめる：[第11章 4.7 2台で変更した属性の競合を確認する](11-replication-model.md#ch11-ho-conflict)、[第11章 4.9 同じ名前のオブジェクトの競合を確認する](11-replication-model.md#ch11-ho-cnf)

<a id="ch10-linked-values" name="ch10-linked-values"></a>

### 2.5 リンク値複製

グループの `member` のように多数の値を持つ属性を、[2.4節](#ch10-attribute-conflicts)の規則どおり属性全体で1つの単位として扱うと、1人を加えただけでも値の集合全体を送り直すことになります。別々の DC で同時に別の値を加えると、一方が失われることもあります。前方リンク属性では、これを値ごとの追跡で避けます。

<a id="ch10-linked-values-288ab6a" name="ch10-linked-values-288ab6a"></a>

リンク値複製（LVR）は、グループの `member` のような多値の前方リンク属性について、値ごとに追加と削除を記録し、複製する仕組みです。メンバーが多いグループで1人だけ変えた場合も、変わった値だけを送ればよく、メンバー全体を送り直さずに済みます。別々の DC で別々のユーザーを同時に追加しても、値ごとに扱われるので、両方の追加を取り込めます[[1]](#ch10-ref-1)。

ただし、LVR の対象は前方リンク属性だけです。非リンクの多値属性は値の集合全体が1つの属性として複製されるので、2台で別々の値を同時に追加すると、2.4節の規則でどちらか一方の集合だけが残り得ます。前方リンク属性でも、同じ値の追加と削除が別々の DC で重なれば競合になり、値ごとのメタデータで解決されます。バックリンク（`memberOf` など）は前方リンクから作られる値であり、独立した値の集合として直接複製されるわけではありません。属性全体の複製と LVR の違いを[図10-9](#figure-10-replication-overview-10)で比較します。

<a id="figure-10-replication-overview-10" name="figure-10-replication-overview-10"></a>

![図10-9 属性全体の複製とリンク値複製の違い](../images/10-replication-overview-10.png)

**図10-9**　属性全体の複製とリンク値複製の違い

[図10-9](#figure-10-replication-overview-10)では、別々の DC で別の利用者を同時に追加した場合、属性全体を単位とする複製では競合解決の規則によってどちらか一方の集合だけが残り得ます。これに対して LVR では追加や削除を値ごとに記録するため、両方の追加を欠かさずに取り込めます。変わった値だけを送ればよく、メンバー全体を送り直す必要もありません。

さらに詳しく：[3.3 歴史的背景：LVR より前に書き込まれた値](#ch10-linked-values-0539857)

実機で確かめる：[第11章 4.10 リンク値の追加・削除・再追加の履歴を確認する](11-replication-model.md#ch11-ho-link-stamp)、[第11章 4.11 非リンク多値属性とメンバーへの並行追加の違いを確認する](11-replication-model.md#ch11-ho-multivalue)

<a id="ch10-deletion-retention" name="ch10-deletion-retention"></a>

### 2.6 削除の複製と長期の切断

削除も、ほかの変更と同じく複製で届ける必要があります。そのため削除されたオブジェクトはすぐには消えず、この保持の期間が、長く切り離されていた DC を戻すときの問題につながります。

削除されたオブジェクトは、削除した事実をほかの DC へ複製で届けるため、識別情報とともに削除された状態で一定期間残ります。[Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin) を有効にしたフォレストの deleted オブジェクトと recycled オブジェクト、従来の tombstone は、状態と保持の条件が違います（[第27章 2.3節](27-recovery-recycle-bin.md#ch27-deleted-object-states)）。tombstone の保持期間（`tombstoneLifetime`、[3.4節](#ch10-settings-limits)）を超えて切り離されていた DC は、ほかの DC ではすでに消えたオブジェクトを持ち続けます。Windows Server 2003 以降の DC は、最後の複製成功から保持期間を超えた相手との複製を既定で拒否し（複製エラー 8614、NTDS Replication イベント 2042）、[残留オブジェクト](../GLOSSARY.md#term-lingering-object)の拡散を防ぎます[[15]](#ch10-ref-15)。この保護を解除して複製を再開すると、そのオブジェクトが残留オブジェクトとして残る危険があります。削除の複製から残留オブジェクトが生じるまでの流れを[図10-10](#figure-10-replication-overview-11)に示します。

<a id="figure-10-replication-overview-11" name="figure-10-replication-overview-11"></a>

![図10-10 削除の複製と、保持期間を超えた切断](../images/10-replication-overview-11.png)

**図10-10**　削除の複製と、保持期間を超えた切断

[図10-10](#figure-10-replication-overview-11)から分かるとおり、保持期間のうちに複製が届く DC では、削除されたオブジェクトが削除状態のままで伝わり、保持期間を過ぎた後に各 DC から消えます。一方、保持期間を超えて切り離されていた DC は削除の事実を受け取れないまま、ほかの DC ではすでに消えたオブジェクトを持ち続けることになります。

保持期間を超えた DC が持つオブジェクトはほかの DC ではすでに消えているため、同期を強制すると削除済みのデータを再び取り込む危険があります。strict replication consistency（[第11章 2.7.5節](11-replication-model.md#ch11-strict)）も、こうしたオブジェクトを送ってくる提供元からの複製を止めます。どちらの保護も維持したまま、残留オブジェクトを除去する専用の手順（[第11章 2.7.6節](11-replication-model.md#ch11-lingering-removal)）で対処してください。古いバックアップからの復元で USN が過去の値に戻る USN ロールバック（[3.1.2節](#ch10-progress-records-8d19ecf)）も、一時的な遅延とは性質が異なります。ほかの DC が巻き戻った後の変更を既知のものと誤認したまま収束しなくなるため、対象 NC、参照に使う DC、バックアップと復元の方式を含めた専用の調査が必要です。

さらに詳しく：[3.1.2 USN は invocation ID と組で意味を持つ](#ch10-progress-records-8d19ecf)、[第27章 2.3 削除されたオブジェクトの状態遷移](27-recovery-recycle-bin.md#ch27-deleted-object-states)

実機で確かめる：[第11章 4.12 削除済みのオブジェクトを確認する](11-replication-model.md#ch11-ho-deleted-object)、[第11章 2.7.3 保持期間の表示](11-replication-model.md#ch11-ho-lifetime)

<a id="ch10-observations" name="ch10-observations"></a>

### 2.7 状態の確認に使う値とコマンド

複製の集計、NC ごとの受信結果、RPC の呼び出しの向き、サービスとプロセスは、それぞれ別の状態を表し、確認に使うコマンドも異なります。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| ディレクトリシステムエージェント（DSA）ごとの Source DSA と Destination DSA の集計 | DC が提供元と宛先になったときの複製の集計。個々の NC の受信結果は別に確認 | `repadmin /replsummary` | [2.1.1 複数の DC が同じデータを持つ理由](#ch10-replica-consistency-04a5126)、[4.2.1 複製全体の状態を replsummary で確認する](#ch10-screen-verify-09-01-section) |
| INBOUND NEIGHBORS の NC ごとの受信結果 | 提供元 DC と、最後の試行の成否や時刻 | `repadmin /showrepl` | [2.2.1 NC ごとに決まる複製の範囲](#ch10-nc-scope-edbdc98)、[4.3.1 NC ごとの受信状態を確認する](#ch10-screen-verify-09-03-section) |
| DsGetNCChanges の要求の向き | 宛先 DC が提供元へ変更を要求すること | `pktmon` と `tshark`（`drsuapi` 抽出、[画面10-9a](#ch10-screen-verify-09-05-a)） | [2.3.1 宛先が提供元に変更を要求する](#ch10-change-transfer-8a55545)、[4.4.1 変更に伴う複製の呼び出し（DsBind、DsReplicaSync、DsGetNCChanges）の向きと大きさ](#ch10-screen-verify-09-05-a-section) |
| NT Directory Services（NTDS）と DFSR のサービスとプロセス | ディレクトリと SYSVOL で複製を行うサービスが異なること | `Get-CimInstance Win32_Service`、`Get-Process lsass, dfsrs`（[画面10-7](#ch10-screen-verify-09-04)） | [2.2.6 SYSVOL は別の仕組みで複製される](#ch10-nc-scope-75f8825)、[4.3.2 ディレクトリ複製と SYSVOL 複製の実行主体を分ける](#ch10-screen-verify-09-04-section) |

実機で確かめる：[4.2 複製の成否と反映までの時間差を確認する](#ch10-observe-replica-consistency)〜[4.5 読み取りで複製が止まった段階を確認する](#ch10-diagnosis)

<a id="ch10-details" name="ch10-details"></a>

## 3. 詳細：進捗管理の記録と歴史的背景・パラメータ

<a id="ch10-progress-records" name="ch10-progress-records"></a>

### 3.1 不必要な複製を抑える2つの記録

前提：[2.3 データを運ぶ方法](#ch10-change-transfer)

[2.3節](#ch10-change-transfer)で見たように、宛先の DC は提供元に「まだ受け取っていない変更」を要求します。どこまで受け取ったかを判断するために、各 DC は2種類の記録を持ちます。

<a id="ch10-progress-records-6d923b0" name="ch10-progress-records-6d923b0"></a>

#### 3.1.1 high-watermark と up-to-dateness vector

各 DC は、USN という、自分の DB への変更ごとに増やしていく番号を持ちます。high-watermark は、宛先の DC が、NC ごとに、直接の提供元ごとに、その提供元の USN でどこまでの変更を処理したかを記録する値です。これにより、次の複製では、それより後の変更だけを調べます。up-to-dateness vector（UTD）は、NC ごとに、変更を最初に行った DC（発生元）の invocation ID ごとに、その発生元の USN でどこまでの変更をすでに知っているかを記録します。invocation ID は、DC のデータベースの世代を識別する GUID です。ほかの経路で受け取った変更も UTD に記録されるので、同じ変更をもう一度受け取らずに済みます[[3]](#ch10-ref-3)。

たとえば、A での変更を C が B を経由して受け取った後、別の DC である D が同じ変更を提供してきても、C は、発生元（A）の invocation ID と USN が UTD に記録されていれば、既知の変更だと判断して不要な属性転送を省けます。ここで C が追跡している「B からどこまで取得したか」という進捗と、「A が発生させた変更のうちどこまで知っているか」という知識は、別々の値です。2つの進捗記録の役割の違いと、この例の DC 間の関係を[図10-11](#figure-10-replication-overview-08)に示します。

<a id="figure-10-replication-overview-08" name="figure-10-replication-overview-08"></a>

![図10-11 high-watermark と UTD が覚えること](../images/10-replication-overview-08.png)

**図10-11**　high-watermark と UTD が覚えること

[図10-11](#figure-10-replication-overview-08)では、high-watermark が直接の提供元ごとにどこまで取得したかを記録するのに対し、UTD は変更の発生元である invocation ID ごとにどこまで知っているかを記録する違いを示しています。そのため、A で行われた変更が B を経由して C へ届いたあと、別の DC である D が同じ変更を提供してきても、C は UTD に記録された A の進捗から既知の変更と判断して属性の転送を省けます。

実機で確かめる：[第11章 4.4 NC ごとの High-watermark を確認する](11-replication-model.md#ch11-ho-high-watermark)、[第11章 4.5 UTD ベクトルを確認する](11-replication-model.md#ch11-ho-utd-vector)

<a id="ch10-progress-records-8d19ecf" name="ch10-progress-records-8d19ecf"></a>

#### 3.1.2 USN は invocation ID と組で意味を持つ

USN は DC ごとに独立して採番されるため、どの DC のどの世代のデータベースで付けられたかを表す invocation ID と組にして初めて意味を持ちます。フォレスト共通の連番ではないため、A の USN 800 と B の USN 900 を直接比べて B の変更のほうが新しいと判断することはできません。DC を古いバックアップから戻すと、USN が過去の値に戻ります。このとき、復元した DC が以前と同じ invocation ID のままだと、ほかの DC は復元後の変更を既知のものと誤認します。復元や仮想化 DC の保護でこの世代の区別が重要になるのはこのためです（[第26章 2.4節](26-virtualized-domain-controllers.md#ch26-safe-restore)）。

<a id="ch10-change-transfer-d11bd4d" name="ch10-change-transfer-d11bd4d"></a>

### 3.2 歴史的背景：Simple Mail Transfer Protocol（SMTP）によるサイト間の複製

前提：[2.3 データを運ぶ方法](#ch10-change-transfer)

以前は、サイト間の複製に SMTP を使う方式がありましたが、Windows Server 2025 では SMTP Server 機能が削除され、OS の中に代わりの機能はありません[[2]](#ch10-ref-2)[[6]](#ch10-ref-6)。現在のディレクトリ複製は RPC over IP だけで、旧方式の条件や Windows Server 2025 での扱いは[第12章 3.5節](12-replication-topology.md#ch12-network-transfer-575d762)で説明しています。

実機で確かめる：[第12章 4.7.2 SMTP Server 機能の有無を OS ごとに確認する](12-replication-topology.md#ch12-screen-verify-11-10-a-section)

<a id="ch10-linked-values-0539857" name="ch10-linked-values-0539857"></a>

### 3.3 歴史的背景：LVR より前に書き込まれた値

前提：[2.5 リンク値複製](#ch10-linked-values)

LVR は Windows Server 2003 の[フォレスト機能レベル](../GLOSSARY.md#term-ffl)（またはその暫定レベル）で有効になった機能です。機能レベルを上げても、それより前に追加されていたメンバーの保存と複製の方式は変わらず、そうした値は値ごとのメタデータを持たない古い形式のまま残ります。機能レベルを上げた後に追加・削除した値だけが LVR で扱われるので、古いフォレストから使い続けているグループには、両方の形式の値が混在していることがあります[[12]](#ch10-ref-12)。 Windows Server 2025 の DC が動くフォレストの機能レベルは2016 以上なので（[第23章 2.2節](23-functional-levels.md#ch23-dc-compatibility)）、いま追加・削除される値はすべて LVR で扱われます。しかし、それは古い形式の値が残っていないことまでは意味しません。

<a id="ch10-settings-limits" name="ch10-settings-limits"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.3 データを運ぶ方法](#ch10-change-transfer)、[2.6 削除の複製と長期の切断](#ch10-deletion-retention)

複製の通信ポート、サイト内の変更通知、サイト間のスケジュール、トポロジーの再計算周期、削除の保持期間はそれぞれ別の設定です。

| 項目 | 値と適用条件 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| 複製 RPC のポート | エンドポイントマッパーが TCP 135、本体通信が既定の動的ポート範囲 TCP `49152–65535`（固定ポート構成時は設定したポート）[[5]](#ch10-ref-5) | [2.3.2 認証、暗号化、ポート](#ch10-change-transfer-9b6f774)、[第8章 2.7節](08-rpc.md#ch08-firewall-ports) | [4.4.1](#ch10-screen-verify-09-05-a-section)、[第8章 2.7.2節](08-rpc.md#ch08-screen-verify-08-04-section) |
| 複製 RPC の必須認証レベル | `RPC_C_AUTHN_LEVEL_PKT_PRIVACY`（`6`、メッセージの完全性検証と暗号化が必須）[[7]](#ch10-ref-7) | [2.3.2 認証、暗号化、ポート](#ch10-change-transfer-9b6f774) | [4.4.1](#ch10-screen-verify-09-05-a-section) |
| サイト内の変更通知 | 既定では変更確定から最初の相手まで15秒後、以降の相手へ3秒おき（`CN=Partitions` 配下の各 `crossRef` オブジェクトの `msDS-Replication-Notify-First-DSA-Delay` と `msDS-Replication-Notify-Subsequent-DSA-Delay`、または `repadmin /notifyopt` で NC ごとに設定）。例として最初の遅延を5秒・以降を1秒に短くすると反映は早まるが連続更新時の通知回数が増え、60秒へ延ばすと連続変更がまとまりやすくなる一方、反映までの待ち時間が延びる[[9]](#ch10-ref-9) | [2.3.3 サイト内の変更通知とサイト間の複製間隔](#ch10-change-transfer-15547a0) | [4.4.2](#ch10-screen-verify-09-06-a-section)、[2.3.4](#ch10-observe-intrasite-notify-timers) |
| サイトリンクの複製間隔 | 既定180分、最小15分。スケジュールの開いている時間帯に使う間隔[[8]](#ch10-ref-8)[[10]](#ch10-ref-10) | [2.3.3 サイト内の変更通知とサイト間の複製間隔](#ch10-change-transfer-15547a0) | [4.4.2](#ch10-screen-verify-09-06-a-section) |
| KCC のトポロジー再計算周期 | 既定15分（`Repl topology update period (secs)` の既定値900秒）。受信接続を再計算する周期であり、変更データを運ぶ間隔とは別[[16]](#ch10-ref-16) | [2.3.3 サイト内の変更通知とサイト間の複製間隔](#ch10-change-transfer-15547a0)、[第12章 2.5.1節](12-replication-topology.md#ch12-kcc-processing-d63526e) | [2.2.4](#ch10-observe-kcc-connections) |
| 削除の保持期間（`tombstoneLifetime`） | 既定は180日で、DC を新しい版の Windows Server に上げても既存の値は変わらない[[17]](#ch10-ref-17)。これを超えて切断された DC との複製は既定で拒否される（複製エラー 8614）[[15]](#ch10-ref-15)。保護を解除して再開すると残留オブジェクトの原因になる[[17]](#ch10-ref-17) | [2.6 削除の複製と長期の切断](#ch10-deletion-retention)、[第11章 2.7.2節](11-replication-model.md#ch11-lifetime) | [第11章 2.7.3](11-replication-model.md#ch11-ho-lifetime) |

<a id="ch10-hands-on" name="ch10-hands-on"></a>

## 4. 実機で確かめる：複製の状態・通信と障害切り分け

<a id="ch10-ho-tools" name="ch10-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

複製の状態確認では、従来の `repadmin` コマンドと `ActiveDirectory` PowerShell モジュールのコマンドレットの双方を使えます。次の表に主な対応を示します[[13]](#ch10-ref-13)[[14]](#ch10-ref-14)。PowerShell の複製状態照会コマンドレットでは、`-Target` と `-Scope`（`Server`・`Site`・`Domain`・`Forest`）を組み合わせて、サイト全体やフォレスト全体の DC を一括して照会できます。対象 DC の一覧を解決する `-EnumerationServer`（省略時は既定の接続先 DC）では、[Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）が TCP 9389 で稼働している必要があります[[14]](#ch10-ref-14)。[4.4.1節](#ch10-screen-verify-09-05-a-section)のパケット確認では、`pktmon` と `tshark` を使います。

| 確認・操作の内容 | `repadmin` コマンド | PowerShell コマンドレット |
| --- | --- | --- |
| 複製失敗の集計・一覧 | `repadmin /replsummary` | `Get-ADReplicationFailure` |
| NC・相手ごとの受信複製状態 | `repadmin /showrepl` | `Get-ADReplicationPartnerMetadata` |
| オブジェクト属性・リンク値のメタデータ | `repadmin /showobjmeta`、`repadmin /showvalue` | `Get-ADReplicationAttributeMetadata`（`-ShowAllLinkedValues`） |
| Up-To-Dateness（UTD）ベクター | `repadmin /showutdvec` | `Get-ADReplicationUpToDatenessVectorTable` |
| 複製キュー内の待機操作 | `repadmin /queue` | `Get-ADReplicationQueueOperation` |
| 単一オブジェクトの帯域外同期 | `repadmin /replsingleobj` | `Sync-ADObject` |

変更の影響と戻し方は、操作によって異なります。次の表に、本章の確認で扱う操作と試験用オブジェクトをまとめます。

| 操作・試験用オブジェクト | 作成・使用する節 | 変わること | 戻し方と片付ける節 |
|---|---|---|---|
| 受信複製の停止と再開（`DISABLE_INBOUND_REPL`） | [4.2.2](#ch10-screen-verify-09-02-a-section)、[4.3.2](#ch10-screen-verify-09-04-section) | 停止した DC に対し、対象の検証オブジェクト以外の変更も届かなくなります。 | 変更前の DSA オプションを記録し、試験で加えた `DISABLE_INBOUND_REPL` だけを解除します。保留していた NC の受信が成功したことを確認します。 |
| 試験用 SYSVOL ファイル `indep.txt` と試験用ユーザー `sync-a` | [4.3.2](#ch10-screen-verify-09-04-section) | 1台目の DC で試験用ユーザーの `description` 属性の変更と SYSVOL ファイル作成を同時に行い、NTDS と DFSR の独立性を確認します。 | 同じ[4.3.2](#ch10-screen-verify-09-04-section)の末尾で `-DISABLE_INBOUND_REPL` 解除後に SYSVOL ファイルを削除し、別 DC 側からもファイルが消えたことを確認してから、試験用ユーザーを削除します。 |
| 試験用グループ `repl-delay-grp`・ユーザー `repl-delay-user` | [4.2.2](#ch10-screen-verify-09-02-a-section) | 1台目の DC でメンバーを追加し、複製前後の差異を確認します。 | 同じ[4.2.2](#ch10-screen-verify-09-02-a-section)の末尾でメンバーを外し、グループとユーザーを削除します。 |
| 試験用ユーザー `repl-rpc-user` と `pktmon` キャプチャ（`C:\cap\repl.*`） | [4.4.1](#ch10-screen-verify-09-05-a-section) | `Description` 属性の変更が複製され、`pktmon` が一時的なフィルターとキャプチャファイルを作成します。 | 同じ[4.4.1](#ch10-screen-verify-09-05-a-section)の末尾で `pktmon stop`・`pktmon filter remove`、一時ファイル削除、および `repl-rpc-user` の削除を行います。 |
| 試験用ユーザー `repl-notify-user` | [4.4.2](#ch10-screen-verify-09-06-a-section) | `Description` 属性の変更が同一サイトと別サイトへ異なるタイミングで複製されます。 | 同じ[4.4.2](#ch10-screen-verify-09-06-a-section)の末尾で `-Clear Description` を確認した後、`repl-notify-user` を削除します。 |
| 対象 NC の `crossRef` の変更通知タイマー（`repadmin /notifyopt`） | [2.3.4](#ch10-observe-intrasite-notify-timers) | サイト内の変更通知の遅延が NC 単位で変わります。 | 変更前の値を控え、`/first:15 /sub:3` で既定値へ戻すか、該当の属性をクリアします。 |
| サイトリンクの `options`（`Default-Osaka`）と `repadmin /kcc` | [4.4.2](#ch10-screen-verify-09-06-a-section) | サイト間でも変更通知が使われ、別サイトの DC への反映が早まります。 | 変更前の `options` の値を控え、元の値（未設定ならクリア）に戻したうえで、構成 NC を複製し、両サイトの DC で `repadmin /kcc` を実行します。 |

<a id="ch10-observe-replica-consistency" name="ch10-observe-replica-consistency"></a>

### 4.2 複製の成否と反映までの時間差を確認する

[2.1節](#ch10-replica-consistency)で説明した複製全体の成否と、変更確定から別 DC への反映までの時間差を実機で確かめます。

<a id="ch10-screen-verify-09-01-section" name="ch10-screen-verify-09-01-section"></a>

#### 4.2.1 複製全体の状態を replsummary で確認する

最初に `repadmin /replsummary` で、提供元と宛先の両方から複製エラー（[2.1.1節](#ch10-replica-consistency-04a5126)）を確かめてください。

```powershell
repadmin /replsummary
```

<a id="ch10-screen-verify-09-01" name="ch10-screen-verify-09-01"></a>

![画面10-4 複製全体の状態を replsummary で確認する](../images/captures/VERIFY-10-01.png)

**画面10-4**　複製全体の状態を replsummary で確認する

管理者権限で `repadmin /replsummary` を実行すると、[画面10-4](#ch10-screen-verify-09-01)のように、フォレスト内の DC ごとの複製の状態が集計されます。ここでの DSA は各 DC を指します。上の表（`Source DSA`）は各 DC が提供元として送った複製、下の表（`Destination DSA`）は宛先として受け取った複製の集計です。どの行も `fails/total` の失敗は0で、`error` の列も空であるため、すべての複製リンクが正常に機能しています。

`total` は、相手の DC と NC（[2.2.1節](#ch10-nc-scope-edbdc98)）の組の数で、DC ごとに異なります（宛先の DC01 は22、サイト `Osaka` の DC03 は6）。RODC01 は書き込み可能な DC から複製を受け取る専用であるため、`Destination DSA` の表にだけ現れます。

`largest delta` は、最後に複製が成功してからの最も長い経過時間です。この例ではサイト内の DC の間でも約58分の行がありますが、サイト内の複製は変更通知のほかに定期的な確認でも行われるので、変更のない NC ではこのくらいの値になることがあります。ただし、この表は DC ごとの集計にとどまるため、個別の NC や相手の状況は[4.3.1節](#ch10-screen-verify-09-03-section)の[画面10-6](#ch10-screen-verify-09-03)のように `repadmin /showrepl` で確認します。

<a id="ch10-screen-verify-09-02-a-section" name="ch10-screen-verify-09-02-a-section"></a>

#### 4.2.2 宛先ドメインコントローラーの受信複製を止める

> [!WARNING]
> 受信複製の停止（`+DISABLE_INBOUND_REPL`）は、対象 DC へのほかの変更の到着もすべて止めます。隔離された試験用の環境で Domain Admins 権限により実施し、確認が終わったら必ず `-DISABLE_INBOUND_REPL` で解除して、対象の変更が届いたこととオプションが外れたことの両方を確認してください。

まず宛先ドメインコントローラー（`dc02`）の受信複製を一時停止し、提供元ドメインコントローラー（`dc01`）で作成した試験用グループへメンバーを追加した直後に両 DC の `Member` 属性を比較して時間差（[2.1.2節](#ch10-replica-consistency-e1d1b6b)）を確かめてください。その後、受信複製を再開して同期させ、最後に試験用のグループとユーザーを削除してください。

```powershell
# 試験用のグループとユーザーを用意し、両DCへ同期しておく
New-ADGroup -Name repl-delay-grp -GroupScope Global -Server dc01.ad.example.com
New-ADUser -Name repl-delay-user -Enabled $false -Server dc01.ad.example.com
repadmin /replicate dc02.ad.example.com dc01.ad.example.com "DC=ad,DC=example,DC=com" | Out-Null

# dc02 の受信複製を一時停止（画面10-5a）
repadmin /options dc02.ad.example.com +DISABLE_INBOUND_REPL

# dc01 でグループにメンバーを追加し、両DCの値を比較（画面10-5b）
Add-ADGroupMember -Identity repl-delay-grp -Members repl-delay-user -Server dc01.ad.example.com
Get-ADGroup -Identity repl-delay-grp -Properties Member -Server dc01.ad.example.com | Format-List Name, Member
Get-ADGroup -Identity repl-delay-grp -Properties Member -Server dc02.ad.example.com | Format-List Name, Member

# dc02 の受信複製を再開して同期し、反映とオプション解除を確認（画面10-5c）
repadmin /options dc02.ad.example.com -DISABLE_INBOUND_REPL
repadmin /replicate dc02.ad.example.com dc01.ad.example.com "DC=ad,DC=example,DC=com"
Get-ADGroup -Identity repl-delay-grp -Properties Member -Server dc02.ad.example.com | Format-List Name, Member
repadmin /options dc02.ad.example.com

# 後片付け：メンバーを外し、試験用グループとユーザーを削除する
Remove-ADGroupMember -Identity repl-delay-grp -Members repl-delay-user -Confirm:$false -Server dc01.ad.example.com
Remove-ADGroup -Identity repl-delay-grp -Confirm:$false -Server dc01.ad.example.com
Remove-ADUser -Identity repl-delay-user -Confirm:$false -Server dc01.ad.example.com
```

<a id="ch10-screen-verify-09-02-a" name="ch10-screen-verify-09-02-a"></a>

![画面10-5a 宛先ドメインコントローラーの受信複製を止める](../images/captures/VERIFY-10-02-a.png)

**画面10-5a**　宛先ドメインコントローラーの受信複製を止める

[画面10-5a](#ch10-screen-verify-09-02-a)では、`repadmin /options dc02.ad.example.com +DISABLE_INBOUND_REPL` で DC02 の受信複製を止めており、`New DSA Options` が `IS_GC DISABLE_INBOUND_REPL` になっています。

<a id="ch10-screen-verify-09-02-b" name="ch10-screen-verify-09-02-b"></a>

![画面10-5b 提供元ドメインコントローラーで追加したメンバーが宛先側ではまだ見えない](../images/captures/VERIFY-10-02-b.png)

**画面10-5b**　提供元ドメインコントローラーで追加したメンバーが宛先側ではまだ見えない

[画面10-5b](#ch10-screen-verify-09-02-b)では、DC01 に対して `Add-ADGroupMember` で試験用グループに試験用ユーザーを加え、同じグループの `Member` を DC01 と DC02 に問い合わせています。追加はエラーなく終わり、DC01 では `Member` に追加したユーザーの識別名が入っていますが、DC02 の `Member` は `{}` のままです。

<a id="ch10-screen-verify-09-02-c" name="ch10-screen-verify-09-02-c"></a>

![画面10-5c 受信複製を戻して同期すると宛先ドメインコントローラーにも反映される](../images/captures/VERIFY-10-02-c.png)

**画面10-5c**　受信複製を戻して同期すると宛先ドメインコントローラーにも反映される

[画面10-5c](#ch10-screen-verify-09-02-c)では、`-DISABLE_INBOUND_REPL` で受信複製を戻し、`repadmin /replicate` で DC01 から DC02 へ同期させると `completed successfully.` となり、DC02 の `Member` にも追加したユーザーが現れます。最後の `repadmin /options` は `IS_GC` だけに戻っています。

**受信複製停止（`DISABLE_INBOUND_REPL`）のオン／オフで変わる動作**

| `DISABLE_INBOUND_REPL` の状態 | DC01 で変更した直後の DC02 の値 | `repadmin /options`・複製の動き |
|---|---|---|
| オン（`+DISABLE_INBOUND_REPL`：[画面10-5a](#ch10-screen-verify-09-02-a)／[画面10-5b](#ch10-screen-verify-09-02-b)） | `Member` は `{}` のまま（反映されない） | `DSA Options` に `DISABLE_INBOUND_REPL` が付き、他 DC からの変更取得が止まる |
| オフへ戻す（`-DISABLE_INBOUND_REPL`＋同期：[画面10-5c](#ch10-screen-verify-09-02-c)） | DC02 の `Member` にも追加したメンバーが現れる | `DISABLE_INBOUND_REPL` が外れ、`repadmin /replicate` と通常の通知同期が再開する |

**調査例：グループの変更は保存されたか、別の DC まで届いたか**

| 調べる順序 | 画面で確認できること |
|---|---|
| 1. 受信を止めている DC を見分ける | [画面10-5a](#ch10-screen-verify-09-02-a)では DC02 に `DISABLE_INBOUND_REPL` が設定されています。 |
| 2. 同じグループを2台で照会する | [画面10-5b](#ch10-screen-verify-09-02-b)では DC01 にメンバーがあり、DC02 にはまだありません。追加そのものの失敗ではなく、宛先に変更が届く前の状態です。 |
| 3. 設定だけでなく、対象の変更が届いたかを確認する | [画面10-5c](#ch10-screen-verify-09-02-c)では、受信を再開して同期した後に DC02 の `Member` にも同じメンバーが表示されます。既存のログオンのトークンが更新されたかは、この出力だけでは判断できません。 |

<a id="ch10-observe-nc-scope" name="ch10-observe-nc-scope"></a>

### 4.3 名前付けコンテキスト（NC）ごとの複製状態と SYSVOL の処理を確認する

[2.2節](#ch10-nc-scope)で見た NC ごとの受信記録と、ディレクトリ複製と SYSVOL 複製の実行主体の違いを確かめます。

<a id="ch10-screen-verify-09-03-section" name="ch10-screen-verify-09-03-section"></a>

#### 4.3.1 NC ごとの受信状態を確認する

DC ごとの集計で問題が見つかった場合は、宛先を指定して、名前付けコンテキストと提供元（[2.2.1節](#ch10-nc-scope-edbdc98)）を絞り込んでください。

```powershell
repadmin /showrepl dc02.ad.example.com
```

<a id="ch10-screen-verify-09-03" name="ch10-screen-verify-09-03"></a>

![画面10-6 NC ごとの受信状態を showrepl で読む](../images/captures/VERIFY-10-03.png)

**画面10-6**　NC ごとの受信状態を showrepl で読む

`repadmin /showrepl` に DC の名前を指定して実行すると、[画面10-6](#ch10-screen-verify-09-03)のように、その DC が受信する複製の状態が NC ごとに表示されます。ここでは DC02 を指定しており、先頭の `DSA Options: IS_GC` から DC02 が GC であることが分かります（その下の `DSA object GUID` と `DSA invocationID` は、[第11章 2.3.5節](11-replication-model.md#ch11-invocation-id)で説明する DC の識別子です）。

`INBOUND NEIGHBORS` の下には、ドメイン、Configuration、Schema、DomainDnsZones、ForestDnsZones の5つの NC が見出しとして並び、どれも相手は `Default-First-Site-Name\DC01 via RPC` で、`Last attempt @ … was successful.` と記録されています。`Last attempt @` の時刻は、ドメイン NC が14:11:27、ほかの4つが13:47:30 と、NC ごとに違います。複製の成否と時刻が NC ごとに別々に記録されるので、構成 NC が同期していても、ドメイン NC やアプリケーション NC が同期した証拠にはならないことが分かります。子ドメインの DC や RODC を指定すると、並ぶ NC や相手が変わります。

`repadmin` の出力に成功と失敗が混じっているときは、コマンド全体の終了コードだけで判定せず、問題の NC と提供元の組を特定してください。次の**確認コマンドの例**は、対象 DC が持つすべての NC を対象に、受信相手の記録を照会します。`-Partition` を省くと既定の NC だけが照会対象になります[[13]](#ch10-ref-13)。

```powershell
Get-ADReplicationPartnerMetadata -Target dc02.ad.example.com -Partition '*' -PartnerType Inbound -ErrorAction Stop |
    Format-List Partition,Partner,LastReplicationAttempt,LastReplicationSuccess,LastReplicationResult
```

`LastReplicationResult` が `0` なら、その NC と提供元の組では最後の試行が成功しています。最後に成功した時刻は `LastReplicationSuccess` で確認します。対象の NC や提供元の行が返らない場合は、その組の受信結果が取得できておらず、成否は不明です。成功の記録は、個々のオブジェクトに目的の変更が反映されたことまでは示しません。

特定の設定変更が届かないときは、接続の成功時刻に加えて、変更したオブジェクトの属性を両 DC で比べます。たとえば、あるコンピューターの `dNSHostName` を調べるなら、同じオブジェクトを `repadmin /showobjmeta` で読み、属性のバージョン、発生元と発生元時刻を見てください。ローカル USN は DC ごとに別の値になります。オブジェクトが片方で見つからない場合は、検索先の NC とオブジェクトの識別子を照合します。属性が届いているのに GPO のファイルが古い場合は、[4.3.2節](#ch10-screen-verify-09-04-section)で実行主体を確認します。

<a id="ch10-screen-verify-09-04-section" name="ch10-screen-verify-09-04-section"></a>

#### 4.3.2 ディレクトリ複製と SYSVOL 複製の実行主体を分ける

ドメインコントローラー上で `NTDS` と `DFSR` のサービス情報および対応するプロセスのプロセス ID（PID）を確かめ、ディレクトリ複製と SYSVOL 複製が別プロセスで動くこと（[2.2.6節](#ch10-nc-scope-75f8825)）を確認してください。

```powershell
Get-CimInstance Win32_Service -Filter "Name='NTDS' or Name='DFSR'" |
    Select-Object Name, State, ProcessId, PathName |
    Format-List
Get-Process lsass, dfsrs | Select-Object Name, Id
```

<a id="ch10-screen-verify-09-04" name="ch10-screen-verify-09-04"></a>

![画面10-7 ディレクトリ複製と SYSVOL 複製の実行主体を分ける](../images/captures/VERIFY-10-04.png)

**画面10-7**　ディレクトリ複製と SYSVOL 複製の実行主体を分ける

[画面10-7](#ch10-screen-verify-09-04)では、`NTDS` は `State` が `Running`、`PathName` が `C:\WINDOWS\System32\lsass.exe` で、`ProcessId` は868 です。`DFSR` は `Running`、`PathName` が `C:\WINDOWS\system32\DFSRs.exe` で、`ProcessId` は3372 です。`Get-Process` の `lsass` の `Id` は868、`dfsrs` は3372 で、それぞれのサービスの `ProcessId` と一致します。ディレクトリを複製する `NTDS` は [`lsass.exe`](../GLOSSARY.md#term-lsass) のプロセスの中で動き、SYSVOL を複製する `DFSR` は別のプロセス `DFSRs.exe` で動いていることが分かります。したがって、`repadmin /replsummary` が正常でも SYSVOL の複製が正常とは限らず、SYSVOL の状態は DFSR 側のツールで確かめる必要があります（[第13章 2.1節](13-sysvol-dfsr.md#ch13-sysvol-role)）。

この独立した動作を確かめるには、隔離した検証環境で、宛先 DC（`dc02`）の NTDS 受信複製だけを `+DISABLE_INBOUND_REPL` で停止し、変更元 DC（`dc01`）で AD ユーザーの `description` 属性の更新と `SYSVOL\domain\scripts` 配下への一時ファイル作成を同時に実行してください。確認後は、`-DISABLE_INBOUND_REPL` を解除して手動複製で追いつかせ、一時ファイルと試験用ユーザーを削除してください。

```powershell
# dc01 上の管理者 PowerShell で実行する
Import-Module ActiveDirectory
$dn = (Get-ADDomain).DistinguishedName

# [0] 試験用ユーザーを作り、description に初期値を入れて dc02 へ複製しておく
New-ADUser -Name sync-a -Description "sync-$(Get-Random)" -Enabled $false -Server dc01.ad.example.com
repadmin /replicate dc02 dc01 $dn
$f  = 'indep.txt'
$v  = "desc-$(Get-Random)"
$sv = 'C:\Windows\SYSVOL\domain\scripts'

# [1] dc02のNTDS受信複製だけを停止する
repadmin /options dc02 +DISABLE_INBOUND_REPL

try {
  # [2] dc01でAD属性の更新とSYSVOLへのファイル作成を同時に行い、15秒待つ
  Set-ADUser sync-a -Server dc01 -Description $v
  Set-Content "$sv\$f" 'independence test'
  Start-Sleep 15

  # [3] 15秒後のdc02で、DFSR（SYSVOLファイル）とNTDS（description属性）の到達差を確認する
  'SYSVOL file (DFSR)   : ' + (Test-Path "\\dc02\SYSVOL\ad.example.com\scripts\$f")
  'description (NTDS)   : [' + (Get-ADUser sync-a -Server dc02 -Properties description).description + ']   DC01 has [' + $v + ']'
} finally {
  # [4] NTDS受信複製を再開してdc01から引き取り、属性が追いつくことを確認する
  repadmin /options dc02 -DISABLE_INBOUND_REPL
  repadmin /replicate dc02 dc01 $dn
  'description (NTDS)   : [' + (Get-ADUser sync-a -Server dc02 -Properties description).description + ']'

  # [5] 一時ファイルと属性を元に戻し、dc02側からもファイルが消えたことを確認する
  Remove-Item "$sv\$f" -Force -ErrorAction SilentlyContinue
  Set-ADUser sync-a -Server dc01 -Clear description
  Start-Sleep 8
  'file left on DC02: ' + (Test-Path "\\dc02\SYSVOL\ad.example.com\scripts\$f")

  # [6] 試験用ユーザーを削除する
  Remove-ADUser -Identity sync-a -Confirm:$false -Server dc01.ad.example.com
}
```

[画面10-8](#ch10-screen-verify-10-10)は、このコードの `[1]`〜`[5]` の出力です。

<a id="ch10-screen-verify-10-10" name="ch10-screen-verify-10-10"></a>

![画面10-8 NTDS の受信複製停止中に DFSR による SYSVOL 複製だけが先行する挙動と復旧](../images/captures/VERIFY-10-10.png)

**画面10-8**　NTDS の受信複製停止中に DFSR による SYSVOL 複製だけが先行する挙動と復旧

| 段階 | 画面の出力 | 読み方 |
|---|---|---|
| `[1]` NTDS 停止 | `New DSA Options: IS_GC DISABLE_INBOUND_REPL` | `dc02` のディレクトリ受信複製（NTDS）だけが停止状態になった |
| `[2]`〜`[3]` 15秒後の `dc02` | `SYSVOL file (DFSR) : True`、`description (NTDS) : [sync-252501315]   DC01 has [desc-121510951]` | NTDS が止まっている間も DFSR（`dfsrs.exe`）は独立して SYSVOL ファイルを複製し、AD 属性は旧値のまま滞留する |
| `[4]` 再開と強制複製 | `New DSA Options: IS_GC`、`Sync from dc01 to dc02 completed successfully.`、`description (NTDS) : [desc-121510951]` | 停止フラグ解除後に手動複製を実行すると、NTDS 側の `description` 属性も `dc01` の新しい値へ追いつく |
| `[5]` 後片付け | `file left on DC02: False` | 作成した一時ファイルと属性変更が削除され、DFSR 経由で `dc02` 側からも消去された |

[画面10-8](#ch10-screen-verify-10-10)の `[3]` が示すように、`DISABLE_INBOUND_REPL` はディレクトリ複製（`lsass.exe` 内の NTDS）だけを止めるため、同じタイミングで作成した SYSVOL ファイルは `dfsrs.exe` によって15秒以内に `dc02` へ到達しています。運用でGPO のバージョン不一致やスクリプト反映漏れを切り分けるときは、AD 側の `repadmin` と SYSVOL 側の DFSR 状態を必ず別々に点検する必要があります。

<a id="ch10-observe-change-transfer" name="ch10-observe-change-transfer"></a>

### 4.4 データを運ぶ方法を確認する

[2.3節](#ch10-change-transfer)の取得型 RPC 通信の向きと保護レベル、および同一サイトと別サイトでの反映タイミングの違いを実機で確かめます。

<a id="ch10-screen-verify-09-05-a-section" name="ch10-screen-verify-09-05-a-section"></a>

#### 4.4.1 変更に伴う複製の呼び出し（DsBind、DsReplicaSync、DsGetNCChanges）の向きと大きさ

1台目のドメインコントローラー（`dc01`）上で Windows 標準の `pktmon` を使って2台目（`dc02`）との通信を記録しながら、手動同期と属性変更を実行してください。続けて、Wireshark に付属する `tshark` で複製 RPC の呼び出し方向・サイズ・認証レベル（[2.3.1節](#ch10-change-transfer-8a55545)）を確認してください（`dc01` に Wireshark が未導入の場合は、`C:\cap\repl.pcapng` を導入済みの管理端末へコピーして実行してください）。コード内の `<dc02のIPアドレス>` は、実際の相手 DC の IP アドレスに置き換えてください。

> [!WARNING]
> 試験用ユーザーの属性変更はほかの DC へ複製され、`pktmon` は管理者権限でキャプチャを開始します。専用の試験用アカウント（`repl-rpc-user`）を作成して対象とし、確認後は `pktmon stop` と `pktmon filter remove` でキャプチャとフィルターを解除したうえで、一時ファイルと試験用アカウントを削除してください。

```powershell
# 1. dc01 で実行：dc02 との通信を採取しながら手動同期と属性変更を行う
New-Item -ItemType Directory -Path 'C:\cap' -Force | Out-Null
New-ADUser -Name repl-rpc-user -Enabled $false -Server dc01.ad.example.com
pktmon filter remove | Out-Null
pktmon filter add -i <dc02のIPアドレス>
pktmon start --capture --comp nics --pkt-size 0 -f C:\cap\repl.etl
repadmin /replicate dc02.ad.example.com dc01.ad.example.com "DC=ad,DC=example,DC=com" | Out-Null
Set-ADUser -Identity repl-rpc-user -Description "repl-capture" -Server dc01.ad.example.com
Start-Sleep -Seconds 25
Set-ADUser -Identity repl-rpc-user -Clear Description -Server dc01.ad.example.com
Start-Sleep -Seconds 20
pktmon stop
pktmon filter remove
pktmon etl2pcap C:\cap\repl.etl -o C:\cap\repl.pcapng
```

```powershell
# 2. Wireshark 導入済みの端末（または dc01）で実行：tshark で呼び出しの向き・サイズ・認証レベルを確認する
& 'C:\Program Files\Wireshark\tshark.exe' -r C:\cap\repl.pcapng -Y "drsuapi || dcerpc.pkt_type==0 || dcerpc.pkt_type==2"
& 'C:\Program Files\Wireshark\tshark.exe' -r C:\cap\repl.pcapng -Y "dcerpc.pkt_type==2 && dcerpc.auth_level" -T fields -e frame.number -e ip.src -e dcerpc.auth_type -e dcerpc.auth_level -E header=y
& 'C:\Program Files\Wireshark\tshark.exe' -r C:\cap\repl.pcapng -Y "dcerpc.encrypted_stub_data" -T fields -e frame.number -e ip.src -e frame.len -E header=y
```

```powershell
# 3. 解析完了後に dc01 で実行：一時キャプチャと試験用ユーザーを削除する（別の管理端末へ repl.pcapng をコピーした場合は管理端末側でも削除する）
Remove-Item 'C:\cap\repl.etl', 'C:\cap\repl.pcapng' -Force -ErrorAction SilentlyContinue
Remove-Item 'C:\cap' -Force -ErrorAction SilentlyContinue
Remove-ADUser -Identity repl-rpc-user -Confirm:$false -Server dc01.ad.example.com
```

<a id="ch10-screen-verify-09-05-a" name="ch10-screen-verify-09-05-a"></a>

![画面10-9a 変更に伴う複製の呼び出し（DsBind、DsReplicaSync、DsGetNCChanges）の向きと大きさ](../images/captures/VERIFY-10-05-a.png)

**画面10-9a**　変更に伴う複製の呼び出し（DsBind、DsReplicaSync、DsGetNCChanges）の向きと大きさ

<a id="ch10-screen-verify-09-05-b" name="ch10-screen-verify-09-05-b"></a>

![画面10-9b 複製の RPC の認証の種類と認証レベル（Packet privacy）、暗号化された本体](../images/captures/VERIFY-10-05-b.png)

**画面10-9b**　複製の RPC の認証の種類と認証レベル（Packet privacy）、暗号化された本体

[画面10-9a](#ch10-screen-verify-09-05-a)・[画面10-9b](#ch10-screen-verify-09-05-b)では、末尾 `.11` のアドレスが DC01、末尾 `.12` のアドレスが DC02 です。[画面10-9a](#ch10-screen-verify-09-05-a)は4つの部分に分かれます。

- 先頭の0.03秒付近：記録の最初に実行した `repadmin /replicate` による呼び出しです。DC01 が `DsBind` で DC02 に接続し、`DsReplicaSync request`（370バイト）を送ると、DC02 が DC01 へ626バイトの要求（opnum 3）を出し、2498バイトの応答で変更が届いたあとで `DsReplicaSync response` が返り、`DsUnbind` で終わります。DsReplicaSync は、呼び出された側の DC に、指定した提供元から NC を最新の状態にさせる要求です[[11]](#ch10-ref-11)。
- 19.46秒付近：変更に伴う自動の複製です。DC01 から DC02 へ370バイトの通知（opnum 2）が送られ、続いて DC02 から DC01 へ626バイトの要求（opnum 3）が出て、2994バイトの応答で変更のデータが届きます。
- 37.47秒付近：向きが逆の呼び出しで、`DsReplicaSync` と `DsGetNCChanges` の名前で表示されます。DC02 が DC01 へ370バイトの通知を送り、DC01 が178バイトの応答を返したあと、DC01 が DC02 へ610バイトの要求を出し、DC02 が1682バイトの応答でデータを運びます。
- 41.87秒付近：通知は DC01 から DC02 へ370バイトで、DC02 が DC01 へ610バイトの要求を出し、1682バイトの応答が返ります。向きは19.46秒付近と同じで、名前は37.47秒付近と同じく `DsReplicaSync` と `DsGetNCChanges` で表示されます。

19.46秒付近の通知と要求の大きさは、先頭の部分の `DsReplicaSync request` と `opnum 3` の要求と同じ370バイトと626バイトです。このことから、opnum 2が DsReplicaSync、opnum 3が複製のインターフェイス（drsuapi）の IDL_DRSGetNCChanges に当たることが分かります。通知は短く、データの本体は宛先の要求への応答で運ばれる、という取得型の流れが、向きと大きさから確認できます。

19.46秒付近の呼び出しが `drsuapi` ではなく `DCERPC` の `opnum` だけで表示されるのは、この呼び出しが以前から確立していた RPC の接続の上で送られ、記録の中にインターフェイスを決める `Bind` がないため、`tshark` が中身を解釈できないからです。`Bind` を含む接続では、先頭の部分や37.47秒以降のように名前で表示されます。

[画面10-9b](#ch10-screen-verify-09-05-b)の上の表は、応答のフレームの `dcerpc.auth_type` と `dcerpc.auth_level` です。先頭の部分の `DsBind`、`DsReplicaSync`、`DsUnbind` の応答（55、60、62）は `auth_type` が9（Simple and Protected GSSAPI Negotiation Mechanism（SPNEGO））、それ以外は16（Kerberos）で、どれも `auth_level` は6（Packet privacy）です。下の表は、暗号化された本体（`dcerpc.encrypted_stub_data`）を持つフレームの一覧で、要求も応答も並んでいます。複製の呼び出しの本体は暗号化されていて、中身は読めません。

<a id="ch10-screen-verify-09-06-a-section" name="ch10-screen-verify-09-06-a-section"></a>

#### 4.4.2 同一サイトと別サイトでの最終複製時刻の差を確認する

変更前と変更から約30秒後に、同一サイトの宛先 DC（`dc02`）と別サイトの宛先 DC（`dc03`）のドメイン NC の最終複製時刻を比べてください（[2.3.3節](#ch10-change-transfer-15547a0)）。

> [!WARNING]
> ここで変更する `Description` はほかの DC にも複製されます。試験用の環境で、専用の試験用ユーザー `repl-notify-user` を作成して使ってください。比較後に `-Clear Description` で未設定に戻し、確認完了後に試験用ユーザーを削除してください。

```powershell
Import-Module ActiveDirectory; $p = 'DC=ad,DC=example,DC=com'
New-ADUser -Name repl-notify-user -Enabled $false -Server dc01.ad.example.com
Get-ADReplicationPartnerMetadata -Target dc02.ad.example.com,dc03.ad.example.com -Partition $p |
    Format-List Server,Partner,LastReplicationAttempt,LastReplicationSuccess
Set-ADUser -Identity repl-notify-user -Description "notify-test-2" -Server dc01.ad.example.com; Get-Date
Start-Sleep -Seconds 30; Get-Date
Get-ADReplicationPartnerMetadata -Target dc02.ad.example.com,dc03.ad.example.com -Partition $p |
    Format-List Server,Partner,LastReplicationAttempt,LastReplicationSuccess
```

<a id="ch10-screen-verify-09-06-a" name="ch10-screen-verify-09-06-a"></a>

![画面10-10a 変更の約30秒後：同じサイトの宛先 DC だけが進む](../images/captures/VERIFY-10-06-a.png)

**画面10-10a**　変更の約30秒後：同じサイトの宛先 DC だけが進む

[画面10-10a](#ch10-screen-verify-09-06-a)では、変更の前後で DC02 の `LastReplicationSuccess` は13:06:19 から13:08:13 に進み、DC03 は13:03:03 のままです。さらに約11分後に同じ2台を照会し、試験用ユーザーの説明を未設定に戻してください。

```powershell
Import-Module ActiveDirectory; $p = 'DC=ad,DC=example,DC=com'
Get-ADReplicationPartnerMetadata -Target dc02.ad.example.com,dc03.ad.example.com -Partition $p |
    Format-List Server,Partner,LastReplicationAttempt,LastReplicationSuccess
Set-ADUser -Identity repl-notify-user -Clear Description -Server dc01.ad.example.com; Get-Date
```

<a id="ch10-screen-verify-09-06-b" name="ch10-screen-verify-09-06-b"></a>

![画面10-10b さらに約11分後：別のサイトの宛先 DC は15分おきに進む](../images/captures/VERIFY-10-06-b.png)

**画面10-10b**　さらに約11分後：別のサイトの宛先 DC は15分おきに進む

DC02 と DC03 のドメイン NC について、受信の相手と最後の複製の時刻を `Get-ADReplicationPartnerMetadata` で確認すると、[画面10-10a](#ch10-screen-verify-09-06-a)・[画面10-10b](#ch10-screen-verify-09-06-b)のようになります。DC02 は DC01 と同じサイト（`Default-First-Site-Name`）、DC03 は別のサイト（`Osaka`）にあり、2つのサイトを結ぶサイトリンクの複製間隔はこの例では最小の15分に設定してあります（既定は180分）。どちらの行も `Partner` は DC01 の NTDS Settings で、識別名（[DN](../GLOSSARY.md#term-dn)）に表れるのは提供元の DC01 のサイトだけなので、同じサイトの行と別のサイトの行は `Server`（DC02 か DC03）で見分けます。

[画面10-10a](#ch10-screen-verify-09-06-a)では、最初の実行で `LastReplicationSuccess` が DC02 は13:06:19、DC03 は13:03:03 です。13:07:40 に DC01 でユーザーの `Description` を変え、30秒待ってから再び照会すると、同じサイトの DC02 は変更通知を受けてすぐに変更を取得したため 13:08:13 に進む一方、別のサイトの DC03 は 13:03:03 のままです。[画面10-10b](#ch10-screen-verify-09-06-b)の照会（さらに約11分後）では、DC03 の最終成功時刻が前回の13:03:03 からちょうど15分後の13:18:03 に進んでおり、DC03 がサイトリンクに設定した複製間隔（15分）に従って定期的に取得していることが分かります。

**サイト間変更通知（`USE_NOTIFY`）のオフ／オンで変わる反映タイミング**

| サイトリンクの `options` 設定 | 別サイト DC（DC03）への反映タイミング | 特徴と注意点 |
|---|---|---|
| オフ（既定：`0`：[画面10-10a](#ch10-screen-verify-09-06-a)／[画面10-10b](#ch10-screen-verify-09-06-b)） | サイトリンクの複製間隔（15〜180分）ごと | 変更をまとめて圧縮転送するため WAN 帯域を抑えられる |
| オン（`options` に `0x1`：`USE_NOTIFY` を設定） | サイト内と同じく変更後約15秒で通知され即座に反映（実測は[第12章 4.7.3節](12-replication-topology.md#ch12-screen-verify-12-30)） | サイト間でも遅延が減るが、変更のたびに通信が走る |

試験用の環境でサイト間変更通知のオン／オフを比べる場合は、対象サイト間を結ぶサイトリンク（この例では `Default-Osaka`）の現在の `options` を控えたうえで、`Set-ADReplicationSiteLink -Identity 'Default-Osaka' -Replace @{options=1}` を実行してください。構成 NC を両サイトへ複製してから両サイトの DC（`dc01`・`dc03`）で `repadmin /kcc` を実行すると、サイト間接続オブジェクトに `USE_NOTIFY`（`0x8`）が反映されます（[第12章 4.7.3節](12-replication-topology.md#ch12-screen-verify-11-13-a-section)）。その状態で DC01 の変更が約30秒以内に DC03 へ届くことを確かめた後、元の `options` が未設定であれば `-Clear options`（値があった場合は元の値）へ戻し、同様に構成 NC の複製と `repadmin /kcc` を行ってください。後片付けでは、次のように各 DC で `Description` を確認します。

```powershell
# dc01 でのクリアを別サイト dc03 にも反映してから 3 台で確認し、最後に削除する
repadmin /replicate dc02.ad.example.com dc01.ad.example.com 'DC=ad,DC=example,DC=com' | Out-Null
repadmin /replicate dc03.ad.example.com dc01.ad.example.com 'DC=ad,DC=example,DC=com' | Out-Null
try {
    foreach ($dc in 'dc01.ad.example.com', 'dc02.ad.example.com', 'dc03.ad.example.com') {
        Get-ADUser -Identity repl-notify-user -Server $dc -Properties Description -ErrorAction Stop |
            Select-Object @{Name = 'Server'; Expression = { $dc }}, Description
    }
} finally {
    Remove-ADUser -Identity repl-notify-user -Confirm:$false -Server dc01.ad.example.com -ErrorAction SilentlyContinue
}
```

<a id="ch10-diagnosis" name="ch10-diagnosis"></a>

### 4.5 読み取りで複製が止まった段階を確認する

複製の問題は、次の4段階で、どの NC の、どの相手との、いつの記録かを絞り込んで調べます。

複製の成否は NC と相手の組ごとに記録されるので（[2.2.1節](#ch10-nc-scope-edbdc98)）、NC を決めないと、どの記録を読めばよいかが決まらないため、調査は NC の特定から始めます。

1. 対象のデータが属する NC と、本来それを持っているはずの DC（保有者）を特定します。
2. どの DC にデータが不足しているかを絞り込みます。
3. データが不足している DC について、相手の DC、最後に成功・失敗した時刻、エラーの種別を `repadmin /showrepl` などで確認し、DNS、RPC、認証、時刻、スケジュールのどこで止まっているかを見分けます。複製は、宛先が提供元の名前を解決し、RPC で到達し、認証に成功して初めて動き、サイト間ではスケジュールで開いている時間帯にしか行われないためです。
4. それでも原因が分からなければ、属性やリンク値のメタデータ、high-watermark、UTD を見て、変更がまだ届いていないのか、届いたうえで競合によって別の値が採用されたのかを判断します。前者は転送と記録（[2.3節](#ch10-change-transfer)、[3.1節](#ch10-progress-records)）の問題であり、後者は競合解決とリンク値複製の規則（[2.4節](#ch10-attribute-conflicts)、[2.5節](#ch10-linked-values)）による正常な結果です。

この4段階の調査順を[図10-12](#figure-10-replication-overview-12)に示します。

<a id="figure-10-replication-overview-12" name="figure-10-replication-overview-12"></a>

![図10-12 複製の問題を調べる順序](../images/10-replication-overview-12.png)

**図10-12**　複製の問題を調べる順序

[図10-12](#figure-10-replication-overview-12)の手順では、まず段階1と2で対象の NC とデータが不足している DC を特定し、段階3で DNS・RPC・認証・時刻・スケジュールのどこで止まっているかを見分けます。それでも原因が絞り込めない場合は、段階4でメタデータや進捗記録の中身を確認し、変更がまだ届いていないのか競合解決の結果なのかを判断します。

管理端末から DC への通信が成功しても、実際に変更を取得する宛先の DC から提供元の DC への通信が成功するとは限りません。複製は宛先の DC が提供元へ要求する方式なので、確かめる対象は宛先から提供元への名前解決、RPC の到達性、認証です。複数ある NC のうち1つだけを調べて、フォレスト全体が正常だと判断することもできません。また、強制同期や復元などの変更操作へ進む前に、参照元にする DC の状態が正しいかを確認します。

段階1〜3では、次の**確認コマンドの例**で失敗している NC と提供元の組を絞り込めます。

```powershell
repadmin /replsummary
repadmin /showrepl * /csv | ConvertFrom-Csv |
    Where-Object { [int]$_.'Number of Failures' -gt 0 } |
    Select-Object 'Destination DSA', 'Naming Context', 'Source DSA', 'Number of Failures', 'Last Failure Status' |
    Format-Table -AutoSize
```

<a id="ch10-summary" name="ch10-summary"></a>

## まとめ

Active Directory 複製は、書き込み可能な各 DC で確定した変更を NC ごとに宛先起点の RPC で届け、共通の競合解決規則と進捗記録によって全 DC を同じ状態へ収束させます。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 管理ツールで保存に成功しても、別の DC から古い値が返ることがあるのはなぜか | 変更は受け付けた DC で先に確定し、ほかの DC へは後から複製で届くため、反映までに時間差が生じるからです。 | [2.1 複製が必要な理由と DC ごとの時間差](#ch10-replica-consistency) |
| AD DS の複製が正常なのに GPO の設定ファイルが古い DC があるのはなぜか | ディレクトリオブジェクトを NC 単位で運ぶ AD DS の複製（`NTDS`）とは別系統で、SYSVOL のファイルを DFSR が複製しているためです。 | [2.2 複製の範囲と構成要素の役割](#ch10-nc-scope) |
| 同じサイト内より別サイトへの複製に時間がかかるのはなぜか | サイト内では変更通知で即座に取得が始まるのに対し、サイト間では既定で通知を使わずサイトリンクの複製間隔とスケジュールに従うためです。 | [2.3 データを運ぶ方法](#ch10-change-transfer) |
| 2台の DC で同じ属性やグループメンバーを同時に更新すると、結果はどのように収束するか | 一般属性はバージョン・発生元時刻・invocation ID の順にスタンプを比べて1つに決め、リンク属性は値ごとに追跡して両方の追加を取り込みます。 | [2.4 同じ属性への変更の競合](#ch10-attribute-conflicts)、[2.5 リンク値複製](#ch10-linked-values) |
| 長期間オフラインだった DC をそのまま複製へ戻してはいけないのはなぜか | 保持期間を超えて切り離された DC は削除の事実を受け取れていません。Windows Server 2003 以降の DC は既定でこの相手との複製を拒否して残留オブジェクトの拡散を防ぎますが、保護を解除して戻すと、ほかで削除済みのオブジェクトが残留オブジェクトとして復活する危険があるためです。 | [2.6 削除の複製と長期の切断](#ch10-deletion-retention) |
| 複数の経路がある環境で同じ変更が何度も転送されないのはなぜか | 直接の提供元ごとの進捗を持つ high-watermark と、発生元ごとの既知範囲を持つ up-to-dateness vector（UTD）で既知の変更を省くためです。 | [3.1 不必要な複製を抑える2つの記録](#ch10-progress-records) |

<a id="ch10-related" name="ch10-related"></a>

関係する章は次のとおりです。

- RPC の接続先解決とポート要件：[第8章 2.2節](08-rpc.md#ch08-endpoint-binding)、[第9章 2.3節](09-network-firewall-architecture.md#ch09-basics-rpc-ports)
- 宛先 DC が複製相手と経路を決めるトポロジー：[第12章 2.1節](12-replication-topology.md#ch12-topology-components)
- 旧ファイル複製サービス（FRS）から移行した DFSR による SYSVOL 複製：[第13章 2.1節](13-sysvol-dfsr.md#ch13-sysvol-role)
- 仮想化 DC の世代識別と USN ロールバック保護：[第26章 2.4節](26-virtualized-domain-controllers.md#ch26-safe-restore)
- 削除済みオブジェクトの保持期間と復元手順：[第27章 2.3節](27-recovery-recycle-bin.md#ch27-deleted-object-states)
- 症状から名前解決、認証、複製などを切り分ける手順：[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)、[第70章 3.6節](70-troubleshooting-diagnostics.md#ch70-replication-sysvol)

[第11章](11-replication-model.md#ch11-model)では、変更の識別、受け取った範囲の記録、属性のスタンプと競合の解決、リンク値複製、削除と残留オブジェクト、変更の要求と応答、復元と USN ロールバックの仕組みを説明します。

<a id="ch10-references" name="ch10-references"></a>

## 参考資料

- [1] <a id="ch10-ref-1" name="ch10-ref-1"></a>How replication works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc736978(v=ws.10)
- [2] <a id="ch10-ref-2" name="ch10-ref-2"></a>Active Directory Replication Concepts。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/replication/active-directory-replication-concepts
- [3] <a id="ch10-ref-3" name="ch10-ref-3"></a>MS-DRSR: IDL_DRSGetNCChanges。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-drsr/b63730ac-614c-431c-9501-28d6aca91894
- [4] <a id="ch10-ref-4" name="ch10-ref-4"></a>MS-DRSR: AttributeStampと比較規則。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-drsr/2973bb80-c8ed-450d-a981-59639e09820b
- [5] <a id="ch10-ref-5" name="ch10-ref-5"></a>Service overview and network port requirements for Windows。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [6] <a id="ch10-ref-6" name="ch10-ref-6"></a>Features removed or no longer developed in Windows Server。https://learn.microsoft.com/en-us/windows-server/get-started/removed-deprecated-features-windows-server-2025
- [7] <a id="ch10-ref-7" name="ch10-ref-7"></a>MS-DRSR: Security Provider。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-drsr/2fe42873-129f-4f10-a0fa-2e2360fe6ce9
- [8] <a id="ch10-ref-8" name="ch10-ref-8"></a>MS-ADTS: Connection Translation（完全・部分ドメイン複製とトランスポートの条件）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/9d184c3f-f514-4f86-ba3b-6059fcb283fb
- [9] <a id="ch10-ref-9" name="ch10-ref-9"></a>サイト内の変更通知の既定の遅延: How to Modify the Default Intra-Site Domain Controller Replication Interval。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/modify-default-intra-site-dc-replication-interval
- [10] <a id="ch10-ref-10" name="ch10-ref-10"></a>サイトリンクの複製間隔の既定値と最小値: Determining the Interval。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/determining-the-interval
- [11] <a id="ch10-ref-11" name="ch10-ref-11"></a>DsReplicaSyncの動作（宛先のNCを提供元に対して最新にする）: DsReplicaSyncW function (ntdsapi.h)。https://learn.microsoft.com/en-us/windows/win32/api/ntdsapi/nf-ntdsapi-dsreplicasyncw
- [12] <a id="ch10-ref-12" name="ch10-ref-12"></a>LVRの有効化と既存メンバーの扱い: Active Directory Domain Services maximum limits and scalability。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/active-directory-domain-services-maximum-limits
- [13] <a id="ch10-ref-13" name="ch10-ref-13"></a>Get-ADReplicationPartnerMetadata（Windows Server 2025）。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adreplicationpartnermetadata?view=windowsserver2025-ps
- [14] <a id="ch10-ref-14" name="ch10-ref-14"></a>Advanced Active Directory Replication and Topology Management Using Windows PowerShell (Level 200)。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/powershell/advanced-active-directory-replication-and-topology-management-using-windows-powershell--level-200-
- [15] <a id="ch10-ref-15" name="ch10-ref-15"></a>Troubleshoot Active Directory replication error 8614。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/replication-error-8614
- [16] <a id="ch10-ref-16" name="ch10-ref-16"></a>KCC のトポロジー更新周期の既定値: Settings for minimizing periodic WAN traffic。https://learn.microsoft.com/troubleshoot/windows-client/networking/settings-for-minimizing-periodic-wan-traffic
- [17] <a id="ch10-ref-17" name="ch10-ref-17"></a>tombstone の保持期間の既定値と残留オブジェクト: How to detect and remove lingering objects in a Windows Server Active Directory forest。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/information-lingering-objects

[前の章：第9章](09-network-firewall-architecture.md)｜[目次](../README.md#章一覧)｜[次の章：第11章](11-replication-model.md)
