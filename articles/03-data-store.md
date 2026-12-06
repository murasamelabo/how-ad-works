# Active Directory データストアの仕組み

[前の章：第2章](02-schema.md)｜[目次](../README.md#章一覧)｜[次の章：第4章](04-database-32k-pages.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。Windows Server 2016、2019、2022 にも共通する動作と、データベース形式による違いを扱います。

<a id="ch03-key-points" name="ch03-key-points"></a>

**この章のキーポイント**

- [AD DS](../GLOSSARY.md#term-ad-ds) は、大量の疎な属性と深い論理階層を持つディレクトリを、単一のサーバープロセス内の組み込み [Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）で [`ntds.dit`](../GLOSSARY.md#term-ntds-dit) に永続化します。上位のディレクトリシステムエージェント（[DSA](../GLOSSARY.md#term-dsa)）が、すべての要求に対して[スキーマ](../GLOSSARY.md#term-schema)とアクセス制御の規則を強制します。
- [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）ではオブジェクトを階層としてたどり、各オブジェクトの属性を読めます。[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）は自分が保持するパーティションのデータを返します。
- 書き込みは要求を受けた DC でトランザクションとして確定します。LDAP の成功応答はその DC での確定を示すもので、別の DC への複製が完了したことまでは示しません。
- ESE はデータページを書き出す前に変更をログへ記録します。正常に停止できなかった場合は、チェックポイントとログを使って、確定済みの変更をデータベースへ反映します。

**目次**

- [1. 概要：Active Directory データストアとは何か、組み込みの ESE と3層構造のメリット](#ch03-overview)
  - [1.1 Active Directory データストアとは何か](#ch03-overview-directory-and-storage)
  - [1.2 組み込みの ESE と3層構造のメリット](#ch03-overview-lookup-and-write)
  - [1.3 全体像](#ch03-overview-recovery)
- [2. 基本：データストアを成り立たせる仕組み](#ch03-basics)
  - [2.1 データストアの全体像](#ch03-store-layers)
  - [2.2 オブジェクトと DC の識別子](#ch03-directory-identifiers)
  - [2.3 rootDSE と LDAP の操作](#ch03-rootdse-and-ldap)
  - [2.4 名前付けコンテキスト（NC）と論理的な階層](#ch03-naming-contexts)
  - [2.5 インデックスと検索](#ch03-indexes-and-search)
  - [2.6 書き込みとトランザクション](#ch03-transactions)
  - [2.7 ログ、チェックポイント、クラッシュ回復](#ch03-log-and-checkpoint)
  - [2.8 状態の確認に使う値とコマンド](#ch03-observations)
- [3. 詳細：データストアを支える表・ページ・削除・復元](#ch03-details)
  - [3.1 データベースの表、列、ページ](#ch03-tables-and-pages)
  - [3.2 削除、リンク、ファントム](#ch03-deletion-and-links)
  - [3.3 ガベージコレクション、空間の再利用、デフラグ](#ch03-garbage-collection)
  - [3.4 クォータ、動的オブジェクト、ログオン時刻](#ch03-quotas-and-operational-attributes)
  - [3.5 バックアップと復元](#ch03-backup-and-restore)
  - [3.6 バージョンによる違い](#ch03-version-effects)
  - [3.7 設定値・既定値・上限の一覧](#ch03-settings-limits)
- [4. 実機で確かめる：データストアの内部状態と操作による違い](#ch03-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch03-ho-tools)
  - [4.2 NC の一覧とその配下のオブジェクトを確認する](#ch03-observe-naming-contexts)
  - [4.3 属性値の書き換えを確認する](#ch03-observe-transactions)
  - [4.4 DB の配置とヘッダーの状態を確認する](#ch03-observe-log-and-checkpoint)
  - [4.5 セキュリティ記述子と表の内訳を確認する](#ch03-observe-tables-and-pages)
  - [4.6 ディスクの空き容量と DB の形式を確認する](#ch03-observe-garbage-collection)
  - [4.7 ログオン時刻と動的オブジェクトを確認する](#ch03-observe-quotas-and-operational-attributes)
  - [4.8 DB のロックとバックアップの対象を確認する](#ch03-observe-backup-and-restore)
  - [4.9 障害を調べる順序と読み取り結果を確認する](#ch03-diagnosis)
- [まとめ](#ch03-summary)
- [参考資料](#ch03-references)

<a id="ch03-overview" name="ch03-overview"></a>

## 1. 概要：Active Directory データストアとは何か、組み込みの ESE と3層構造のメリット

<a id="ch03-overview-directory-and-storage" name="ch03-overview-directory-and-storage"></a>

### 1.1 Active Directory データストアとは何か

パーティションの区切り（[第1章](01-domains-forests.md#ch01-overview)）とスキーマの定義（[第2章](02-schema.md#ch02-overview)）に基づくディレクトリデータは、各 DC のディスクとメモリー上にあるデータストアに保存されます。データストアの実体は、データベースファイル `ntds.dit`、トランザクションログ、チェックポイントファイル、およびそれらを管理する ESE データベースエンジンです[[1]](#ch03-ref-1)[[2]](#ch03-ref-2)。

AD DS のデータストアは、次の3つの層が役割を分担して動作します[[1]](#ch03-ref-1)[[2]](#ch03-ref-2)。

| 層 | 役割 |
|---|---|
| DSA（`Ntdsa.dll`） | LDAP や複製などの要求を受け付け、名前・スキーマ・アクセス制御・複製メタデータの規則を強制する |
| データベース層 | 上位の DSA が見せるオブジェクトと属性の階層を、ESE の表の行・列・リンク・セキュリティ記述子へ対応づける |
| ESE（JET Blue） | 固定長ページ、B+ツリー[インデックス](../GLOSSARY.md#term-directory-index)、ACID トランザクション、write-ahead log、チェックポイント、クラッシュ回復を提供する |

データストアで保証される範囲と、データストア単体では保証されない範囲は次のとおりです[[1]](#ch03-ref-1)[[4]](#ch03-ref-4)[[5]](#ch03-ref-5)。

| 保証すること | 保証しないこと |
|---|---|
| 1台の DC 内で、1回の LDAP 書き込み操作がトランザクションとして全部反映されるか全部取り消されること（原子性） | 複数の LDAP 操作にまたがるトランザクション、または別の DC への複製完了までを LDAP の成功応答で保証すること |
| 確定済みの変更をデータページより先にログへ書き出し、異常終了後にチェックポイントとログから整合状態へ回復すること | ログが欠落した状態やストレージの物理破損を通常のソフト回復だけで自動修復すること |
| tombstone の保持期間後にガベージコレクションで不要領域を DB 内部の空き領域として再利用すること | 大量にオブジェクトを削除しただけで `ntds.dit` のファイルサイズを OS へ自動で縮小・返却すること |

データストアの仕組みは、次の作業で必要になります。

- 運用：検索が遅い原因（[イベント 1644](../GLOSSARY.md#term-ldap-event-1644)）や `ntds.dit`・ログの肥大化を切り分け、`Dirty Shutdown` と物理破損を見分けるとき
- セキュリティ：データベースファイルやログの直接アクセス・持ち出しリスクを確認し、セキュリティ記述子（SD）表やクォータの仕組みを設計するとき
- 移行と回復：異常終了からのソフト回復とバックアップからの復元（ハード回復）を区別し、Windows Server 2025 の [32KB ページ](../GLOSSARY.md#term-32kb-pages)形式への移行前提を確認するとき

<a id="ch03-overview-lookup-and-write" name="ch03-overview-lookup-and-write"></a>

### 1.2 組み込みの ESE と3層構造のメリット

組み込みのインデックス順次アクセス方式（ISAM）エンジンである ESE と3層構造の組み合わせは、次の要件を満たします[[1]](#ch03-ref-1)[[2]](#ch03-ref-2)[[4]](#ch03-ref-4)。

- オブジェクトの種類ごとに使用する属性が大きく異なる疎な（sparse）データ構造と多値属性を、領域を無駄にせず格納できること
- 外部のデータベースサーバーを別に立てずに、認証を処理する `Lsass.exe` と同一プロセス内で高い並行性と低遅延のインデックス検索・更新を完結できること
- 電源断やプロセス異常終了が起きても、確定済みの変更を失わず整合した状態へ回復できること
- 1台の DC 内のトランザクション整合と、複数 DC 間の緩やかな複製整合を切り分けて大規模に拡張できること

生のフラットファイルやレジストリでは、大規模なインデックス検索や並行トランザクションの整合性を保てません[[2]](#ch03-ref-2)。逆に、独立したリレーショナル SQL サーバーを別サービスとして組み合わせる方式では、疎な多値属性の動的なスキーマ拡張に不向きであり、プロセス間通信と管理・セキュリティ境界の複雑さも増えます[[2]](#ch03-ref-2)。また、更新のたびにデータページを直接ディスクへ書き出す方式では、書き込み途中の電源断でページが壊れ、書き込み性能も確保できません[[4]](#ch03-ref-4)。

AD DS のデータストアは、広幅の疎な列・多値列・B+ ツリーインデックス・スナップショット分離・write-ahead log による ACID トランザクションを備えた組み込みエンジン ESE（JET Blue）を `Lsass.exe` 内に DLL として読み込み、その上に表変換を行うデータベース層とディレクトリの規則を処理する DSA を重ねた3層構造になっています[[1]](#ch03-ref-1)[[2]](#ch03-ref-2)[[4]](#ch03-ref-4)。

ただし、ESE 自体はネットワーク経由の接続手段を持たないため、すべての操作は LDAP や複製のリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）などの DSA の公開インターフェイスを通します[[2]](#ch03-ref-2)。また、[SYSVOL](../GLOSSARY.md#term-sysvol) のファイル群は `ntds.dit` の外で別に保管・複製され、削除済みオブジェクトの物理回収とファイル縮小（オフラインデフラグ）は通常の書き込み処理から分離されています。

この構成では、次の課題に対応する仕組みが必要になります。

| 課題 | 求められること | 主な仕組み |
|---|---|---|
| 論理階層と物理格納の分離 | ディレクトリの階層と規則を守りつつ、効率のよい表構造へ格納する | DSA・データベース層・ESE の3層構造、データ表・リンク表・SD 表 |
| 改名・移動や複製に耐える識別子と接続先の確認方法 | 名前が変わっても同一性を保ち、接続先 DC の状態と能力を照会できるようにする | [`objectGUID`](../GLOSSARY.md#term-object-guid)・[識別名](../GLOSSARY.md#term-dn)（DN）・[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）・DSA グローバル一意識別子（GUID）・[invocation ID](../GLOSSARY.md#term-invocation-id)・更新シーケンス番号（[USN](../GLOSSARY.md#term-usn)）、[rootDSE](../GLOSSARY.md#term-rootdse) と LDAP 操作 |
| 複数パーティションの共存と高速検索 | 複数の[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）を1つの DB に収め、大量レコードから高速に絞り込む | NC と論理階層、主インデックス・副インデックス、コストの高い検索の診断（イベント 1644） |
| 並行更新の整合とクラッシュ回復 | 読み書きの衝突を避けつつ、異常終了後に確定済み変更を確実に復元する | ACID トランザクションとスナップショット分離、write-ahead log とチェックポイント、flush map |
| 削除・空間再利用・バックアップ整合 | 削除を安全に伝えて領域を再利用し、復元時の履歴断絶を防ぐ | tombstone・リンク・ファントム、ガベージコレクションとデフラグ、バックアップと復元、`msDS-JetDBPageSize` |

<a id="ch03-overview-recovery" name="ch03-overview-recovery"></a>

### 1.3 全体像

1台の DC の内部での整合性と、複数 DC の間での整合性がどう分かれているかを、[図3-1](#figure-03-data-store-07)に示します。

<a id="figure-03-data-store-07" name="figure-03-data-store-07"></a>

![図3-1 整合が及ぶ範囲：DC の中と DC の間](../images/03-data-store-07.png)

**図3-1**　整合が及ぶ範囲：DC の中と DC の間

[図3-1](#figure-03-data-store-07)では、クライアントの書き込みを受けた DC-A において、DSA が検査した変更を ESE がトランザクションログへ記録した時点で、その DC の中での変更が確定します。DC-B への反映はその後に複製によって行われるため、単体 DC 内の整合（トランザクションとログ回復）と DC 間の整合（複製とメタデータ）は別の層として扱われます。

<a id="ch03-basics" name="ch03-basics"></a>

## 2. 基本：データストアを成り立たせる仕組み

<a id="ch03-store-layers" name="ch03-store-layers"></a>

### 2.1 データストアの全体像

AD DS のデータストアは、DSA、データベース層、ESE という、役割の違う層が重なってできています。外からの要求は、すべて DSA で受け付けて下の層へ渡します。

<a id="ch03-store-layers-9a1e9e5" name="ch03-store-layers-9a1e9e5"></a>

#### 2.1.1 データストアを構成する層

AD DS のデータストアは、`ntds.dit` のほかに複数の層とファイルが組み合わさって成り立ちます。ディレクトリとしての規則（名前、スキーマ、アクセス制御、複製）を守る DSA、階層と属性をデータベースの表へ対応づけるデータベース層、トランザクションとインデックスを提供する ESE が重なり、その下にメモリー上のキャッシュ、トランザクションログ、チェックポイントがあります。複製、削除、セキュリティ記述子の管理もこの上で動くため、ファイルがディスクに残っていても、DSA の起動失敗、必要な NC の未同期、LDAP 受け付け停止のいずれかが起きれば、クライアントからはその DC を利用できません。[[1]](#ch03-ref-1)[[2]](#ch03-ref-2)

1台の DC の中での整合と、複数の DC の間での整合は、別のものです。ESE がトランザクションをコミットしたことは、その DC のログに変更が記録されたことを意味するだけで、ほかの DC や SYSVOL へ届いたことは意味しません。逆に、複製の通信が正常でも、ローカルのストレージ障害で書き込みが永続化されないことがあります。どちらの故障も「DC によって見えるデータが違う」という同じ症状になりやすいですが、原因の層が違えば対処も違います。1台の DC の中の整合が崩れたならログによる回復やバックアップからの復元を検討する一方、DC の間の整合が崩れたなら複製の状態とメタデータを調べます。症状をまとめて「AD が不整合」と呼ぶと、どちらの対処に進むべきかを判断できなくなります。

要求を受けた DC での確定と、別の DC への複製が、それぞれどこまで及ぶかは[1.3節](#ch03-overview-recovery)の[図3-1](#figure-03-data-store-07)のとおりです。

本章は、LDAP のエントリ、属性、DN（識別名）、NC、Windows のセキュリティ識別子（SID）と[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）、データベースのページ・インデックス・ログの基本を知っていることを前提にします。なお、外部の SQL データベースのように、NTDS のデータベースへ直接接続して読み書きすることはできません。名前の検証、スキーマの規則、アクセス制御、複製メタデータの更新は DSA が行うので、利用者とアプリケーションは LDAP などの公開インターフェイスを通して操作します。

<a id="ch03-store-layers-9ff5c15" name="ch03-store-layers-9ff5c15"></a>

#### 2.1.2 DSA、データベース層、ESE の分担

DC の中で DSA、データベース層、ESE がどう役割を分担し、変更がどこへ書かれるかを[図3-2](#figure-03-data-store-01)に示します。

<a id="figure-03-data-store-01" name="figure-03-data-store-01"></a>

![図3-2 DC の境界と DSA・データベース層・ESE の分担](../images/03-data-store-01.png)

**図3-2**　DC の境界と DSA・データベース層・ESE の分担

[図3-2](#figure-03-data-store-01)のとおり、クライアントからの LDAP 要求や別 DC からの複製の RPC といったネットワーク通信は、すべて DSA が受け付けます。DSA、データベース層、ESE は同じ `Lsass.exe` プロセスの中で連携して動作し、ESE は同じプロセスに読み込まれる DLL として振る舞うため、エンジン自身はリモートからの接続手段を持ちません[[2]](#ch03-ref-2)。したがって、TCP 389 や複製の RPC を ESE が直接受け付けることはありません。変更を永続化するとき、ESE は先にトランザクションログへ変更を記録し、`ntds.dit` のページ本体は後から書き出します（[2.7節](#ch03-log-and-checkpoint)）。

ESE がログへの記録を終えると、その DC で書き込みが確定します。同じ変更が別の DC へ複製されたかどうかは、複製の状態とメタデータで確かめます（[2.6.5節](#ch03-transactions-7882a3d)）。

DSA は、各 DC の上でディレクトリとしての意味を守る構成要素です。DSA の本体の `Ntdsa.dll` は、認証と機密のアカウント情報を扱うローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）のプロセス `Lsass.exe` の中で動作します。DSA は、オブジェクトの識別、スキーマの適用、アクセス制御、複製、[リフェラル](../GLOSSARY.md#term-ldap-referral)（要求された対象を自分が持っていないときに、それを持つサーバーを案内する応答）、DC の能力の公開を処理します。そのため、LDAP の Modify 要求が届いても、DSA はそれをそのまま DB の列の更新として渡すわけではありません。要求者の権限、スキーマ上の型と制約を確かめ、複製用のメタデータを付けたうえで、データベース層へ渡します。[[1]](#ch03-ref-1)

データベース層は DSA と ESE の間にある内部インターフェイスで、オブジェクト・属性・値に対する操作を、ESE の表のレコードと列の操作に置き換えます。上位の DSA には LDAP の名前空間の階層を見せますが、DB の中に階層をフォルダーのような入れ子として保存しているわけではありません（[2.4.2節](#ch03-naming-contexts-f45f1ce)）。ある属性がどの列に当たり、どの型で格納されるかは、スキーマキャッシュ（DSA がメモリーに持つスキーマの写し）から得ます。

ESE（JET Blue とも呼ばれる）は、ISAM 型の組み込みストレージエンジンです。表、列、インデックス、B+ ツリー、トランザクション、write-ahead log、snapshot isolation、クラッシュ回復、キャッシュを提供します（[2.5節](#ch03-indexes-and-search)、[2.6節](#ch03-transactions)、2.7節、および[3.1節](#ch03-tables-and-pages)）。Microsoft Access が使う JET Red とは、実装も機能もまったく別のエンジンです。ESE は Windows の汎用のコンポーネントなので、ESE の API 資料にある機能や上限は、エンジンとして可能な範囲を示すにすぎません。AD DS が ESE をどの設定で使うか、LDAP でどこまでの要求を受け付けるかは DSA 側が決めるので、ESE の上限をそのまま AD DS の上限や推奨設計として解釈することはできません。[[2]](#ch03-ref-2)

<a id="ch03-store-layers-b267dfc" name="ch03-store-layers-b267dfc"></a>

#### 2.1.3 DSA の6つの処理

[2.1.2節](#ch03-store-layers-9ff5c15)で挙げた DSA の処理は、オブジェクトの識別、スキーマの検証、アクセス制御、リフェラル、複製、能力と状態の公開の6つに分けられます。それぞれが別の入力を受け取り、別の結果を出すので、DSA は、ネットワークから届いた要求をそのまま DB へ渡す中継にはなりません。6つの処理ごとの入力、DSA の処理、結果の影響先は次の表のとおりです[[1]](#ch03-ref-1)。

| 処理 | 主な入力 | DSA の処理 | 出力・保存への影響 |
|---|---|---|---|
| オブジェクト識別 | DN、グローバル一意識別子（GUID）、アカウント名など | 現在の名前と永続実体を対応づける | 移動・改名後も同じ実体を扱う |
| スキーマ検証 | クラス・属性・入力値 | 型、必須・任意、配置、特殊制約を確認 | 受理可能な変更だけを DB 層へ渡す |
| アクセス制御 | バインド主体、トークン、セキュリティ記述子（SD）、要求権限 | オブジェクト・属性・拡張権限を照合する | 操作可否、返却可能属性 |
| リフェラル | 要求 DN、NC の知識、crossRef | ローカルにない対象の場所を提示 | 別サーバーへ処理を続ける情報 |
| 複製 | NC、パートナー、更新メタデータ | 受信済みと必要な変更を整理 | ローカル適用・他[レプリカ](../GLOSSARY.md#term-replica)の追随 |
| 能力・状態 | rootDSE 照会、ローカル DSA 状態 | 対応制御・NC・準備を公開 | クライアントの対象選択 |

表の6つの処理は、それぞれクライアントから見える結果を決めています。識別の処理があるので、GUID、DN、SID は移動や名前の変更の後も同じオブジェクトを指せます。スキーマの検証があるので、ESE の列に技術的には格納できる値でも、LDAP から自由に書き込めるわけではありません。アクセス制御があるので、同じ DB に同じ検索をしても、要求者が違えば返る属性が違うことがあります。

6つの処理とそれぞれの働きを[図3-3](#figure-03-data-store-08)に示します。

<a id="figure-03-data-store-08" name="figure-03-data-store-08"></a>

![図3-3 DSA の6つの処理](../images/03-data-store-08.png)

**図3-3**　DSA の6つの処理

[図3-3](#figure-03-data-store-08)のように、`Lsass.exe` の中で動く DSA は、オブジェクトの識別、スキーマの検証、アクセス制御、リフェラル、複製、能力と状態の公開という6つの処理を行います。たとえば Modify 要求を受けた場合、DSA は対象のオブジェクトを識別し、スキーマと権限を確認し、複製用のメタデータを付与してからデータベース層へ渡します。各処理の入力と保存への影響は上の表のとおりです。

失敗の現れ方も、どの層で拒まれたかによって違います。対象 DN の不在、対象 NC の未保持、未知の属性名、値の型不一致、権限不足、レプリカの未準備、ESE のリソース不足といった原因は、LDAP の結果コードやエラーの本文に別々の形で現れます。これらをまとめて「LDAP が失敗した」と記録すると原因の層を特定しにくくなるため、結果コード、エラーの本文、対象の DC、NC、要求した主体を合わせて記録します。

<a id="ch03-store-layers-7e1bf98" name="ch03-store-layers-7e1bf98"></a>

#### 2.1.4 DSA が受け付ける通信経路

DSA が外から受け付ける通信経路は1つではありません。LDAP は、検索、比較、追加、削除、変更、DN の変更に使う主な経路です。DC どうしの複製と DC の管理には、専用の RPC インターフェイスを使います。アカウントの管理にはセキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）の API も使われます。SAM の API は Windows NT 4.0 の時代から続くインターフェイスですが、現在の AD DS が Windows NT 4.0 のバックアップドメインコントローラー（BDC）と互換性を保っていることを意味するわけではありません。どの経路から来た要求も、DSA を通ってから DB に届きます。[[1]](#ch03-ref-1)

以前の Windows Server では、メッセージング API（MAPI）で、ネームサービスプロバイダーインターフェイス（NSPI）を使うアドレス帳のクライアントが、DC に直接接続する経路もありました[[1]](#ch03-ref-1)。サイト間の複製に Simple Mail Transfer Protocol（SMTP）を使って、一部の NC を複製する方式もありました。どちらも現在は使われず、Windows Server 2025 では SMTP Server 機能そのものが削除されています[[26]](#ch03-ref-26)。

データストアへ要求が届く3つの経路と内部の流れを[図3-4](#figure-03-data-store-06)に示します。DSA は要求を解釈し、データベース層を通して ESE を使います。ESE は DC 内の部品なので、外から直接問い合わせる接続先ではありません。

<a id="figure-03-data-store-06" name="figure-03-data-store-06"></a>

![図3-4 データストアに届く3つの入口](../images/03-data-store-06.png)

**図3-4**　データストアに届く3つの入口

[図3-4](#figure-03-data-store-06)から分かるとおり、外部からの要求には LDAP、複製の RPC、SAM という3つの経路がありますが、いずれも必ず DSA を経由し、そこからプロセス内の呼び出しとしてデータベース層と ESE を通って `ntds.dit` へ到達します。通信プロトコルが違っても、データストアへのアクセスは必ず DSA の制御を通過します。

次の表は、DC が使う主な通信経路のポートと、その経路に接続できたことからは言えないことを示します。ある経路が通じることは、その機能が応答することを示すだけで、右の列の条件まで満たされていることは示しません。

| 機能 | 主なポート・経路 | 何を保証しないか |
|---|---|---|
| [Domain Name System](../GLOSSARY.md#term-dns)（DNS）／[DC Locator](../GLOSSARY.md#term-dc-locator) | DNS TCP/UDP 53、[LDAP ping](../GLOSSARY.md#term-ldap-ping) | サーバーが必要な NC を持っていること |
| LDAP | TCP 389、TLS 636 など | ESE ファイルへの直接アクセス |
| [グローバルカタログ](../GLOSSARY.md#term-gc)（GC） | TCP 3268、TLS 3269 | 他ドメインの全属性・書き込み可能性 |
| RPC／複製 | TCP 135、動的 RPC | ローカル DB や SYSVOL の正常性 |
| [Kerberos](../GLOSSARY.md#term-kerberos) | TCP/UDP 88、関連する464 | すべての LDAP 要求の認可 |
| Server Message Block（SMB） | TCP 445 | NTDS DB の複製 |
| [Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS） | TCP 9389 | LDAP の全機能との同一性 |

複製の RPC は、まず TCP 135 の[エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)に問い合わせて、実際に使うポートを教わってから接続します。そのため、TCP 135 だけを開けても複製は成り立ちません。動的に割り当てられるポートの範囲は、Windows Server 2008 以降の既定で TCP 49152–65535 ですが、範囲を変更している環境もあるので、実際の設定に合わせます。ファイアウォールを設計するときは、どの機器がどの役割で DC と通信するかを先に洗い出し、それに必要なポートだけを開けます。古い資料に並ぶポートを一括で開けると、使わない経路まで外にさらすことになります。なお、ESE はプロセス内の DLL で、ネットワークのデータベースサーバーではないので、ESE のためにポートを開ける必要はありません。[[2]](#ch03-ref-2)[[11]](#ch03-ref-11)

複製の RPC が接続先を確立するまでの順序を[図3-5](#figure-03-data-store-09)でたどります。

<a id="figure-03-data-store-09" name="figure-03-data-store-09"></a>

![図3-5 複製の RPC が接続するまで](../images/03-data-store-09.png)

**図3-5**　複製の RPC が接続するまで

[図3-5](#figure-03-data-store-09)のように、接続する側の DC は接続先 DC のエンドポイントマッパー（TCP 135）から動的ポートの番号を受け取り、そのポートへあらためて接続して、DSA の複製 RPC を呼び出します。割り当てられる動的ポートの番号は環境や起動ごとに変わります。

<a id="ch03-observe-store-layers" name="ch03-observe-store-layers"></a>
<a id="ch03-screen-verify-03-01-section" name="ch03-screen-verify-03-01-section"></a>

#### 2.1.5 NTDS サービスと LDAP の待ち受けの表示

DC 上で NTDS サービスの実行ファイル・プロセス ID と主要ポートの待ち受けプロセスを並べて表示すると、LDAP や Kerberos の待ち受けが `Lsass.exe` に集約され、ESE 独自の待ち受けポートがないことが分かります。

```powershell
Get-CimInstance Win32_Service -Filter "Name='NTDS'" | Select-Object Name, State, ProcessId, PathName
Get-NetTCPConnection -State Listen -LocalPort 88,389,3268,9389 |
    Select-Object LocalAddress, LocalPort, OwningProcess,
        @{n='ProcessName';e={(Get-Process -Id $_.OwningProcess).ProcessName}} |
    Sort-Object LocalPort, LocalAddress | Format-Table -AutoSize
```

<a id="ch03-screen-verify-03-01" name="ch03-screen-verify-03-01"></a>

![画面3-1 NTDS サービスと LDAP の待ち受けを読む](../images/captures/VERIFY-03-01.png)

**画面3-1**　NTDS サービスと LDAP の待ち受けを読む

NTDS サービスの情報を `Get-CimInstance Win32_Service` で読み、続けて TCP 88・389・3268・9389 で待ち受けているプロセスを `Get-NetTCPConnection -State Listen` で調べると、[画面3-1](#ch03-screen-verify-03-01)のように表示されます。NTDS サービスは `State` が `Running`、`PathName` が `C:\WINDOWS\System32\lsass.exe` で、`ProcessId` は 868 です。TCP 389（LDAP）、3268（GC。グローバルカタログ）、88（Kerberos）の `OwningProcess` も 868（`lsass`）なので、LDAP の要求は `Lsass.exe` の中の DSA が受け付けていることが分かります。ESE 専用の待ち受けポートは一覧に現れません。TCP 9389 だけは別のプロセス `Microsoft.ActiveDirectory.WebServices`（Active Directory Web サービス）が持っており、LDAP とは別の経路です。同じポートが複数行に現れることがあります（この画面では、88 が1行、9389・3268・389 が2行ずつです）。PID は起動のたびに変わるので、値そのものより、ポートの持ち主が NTDS サービスと同じプロセスかどうかを確認します。

<a id="ch03-observe-rpc-epm-and-service-ports" name="ch03-observe-rpc-epm-and-service-ports"></a>
<a id="ch03-screen-verify-03-33" name="ch03-screen-verify-03-33"></a>
<a id="ch03-observe-tcp-processes" name="ch03-observe-tcp-processes"></a>

#### 2.1.6 TCP の待ち受けとプロセスの対応の表示

DC（`dc01`）で主要な TCP ポートと `lsass` が持つ動的ポートの待ち受けを一覧表示すると、DNS・RPC・SMB・ADWS・LDAP・複製の各プロセス分担を読み取れます。`Sort-Object LocalPort -Unique` でアドレスごとの重複を除き、ポートごとに1行にまとめています。

```powershell
$p = (Get-Process lsass).Id
Get-NetTCPConnection -State Listen |
    Where-Object {
        $_.LocalPort -in 53,88,135,389,445,464,636,3268,3269,9389 -or
        $_.OwningProcess -eq $p
    } |
    Sort-Object LocalPort -Unique |
    Select-Object LocalPort,OwningProcess,
        @{n='Process';e={(Get-Process -Id $_.OwningProcess).ProcessName}} |
    Format-Table -AutoSize
```

<a id="ch03-screen-verify-03-20" name="ch03-screen-verify-03-20"></a>

![画面3-2 ドメインコントローラーの TCP 待ち受けとプロセス](../images/captures/VERIFY-03-20.png)

**画面3-2**　ドメインコントローラーの TCP 待ち受けとプロセス

[画面3-2](#ch03-screen-verify-03-20)では、TCP 53 は `dns`、135 は `svchost`、445 は `System`、9389 は ADWS のプロセスに対応しています。88・389・464・636・3268・3269 と、動的ポート範囲内の 49664・49674・64174・64175・64192 は、同じ PID 868 の `lsass` に対応しています。PID と動的ポートの番号は固定ではありません（[Active Directory Lightweight Directory Services](../GLOSSARY.md#term-ad-lds)（AD LDS）インスタンスを導入したメンバーサーバーで同様に待ち受けを調べた場合は、`lsass` ではなく `dsamain` プロセスが指定ポートで待ち受けます。[第21章](21-ad-lds.md#ch21-overview)）。

この一覧で確認できるのは、TCP の待ち受けとそのプロセスまでです。`svchost` という名前だけではホストするサービスを特定できず、`lsass` の動的ポートというだけでは、そのポートが [AD 複製](../GLOSSARY.md#term-ad-replication)のどの RPC インターフェイスを受け付けるかも識別できません。複製のエンドポイントとの対応には、エンドポイントの照会結果との突き合わせが必要です。UDP の待ち受けや、実際に複製が流れた経路も、この TCP 一覧からは判断できません。

さらに詳しく：[3.1 データベースの表、列、ページ](#ch03-tables-and-pages)

<a id="ch03-directory-identifiers" name="ch03-directory-identifiers"></a>

### 2.2 オブジェクトと DC の識別子

データストアの中では、オブジェクトも DC も、名前とは別の識別子で区別されています。DN は移動や改名で変わる一方、`objectGUID` や `invocationId` は変更される契機がそれぞれ異なり、複製・移動・復元の整合はこの対応関係で保たれます。

<a id="ch03-directory-identifiers-2595d9d" name="ch03-directory-identifiers-2595d9d"></a>

#### 2.2.1 objectGUID、DN、SID

オブジェクトを指す値には `objectGUID`、DN、SID の3つがあります。名前の変更や[組織単位](../GLOSSARY.md#term-ou)（OU）間の移動で変わるのは DN だけで、`objectGUID` と SID は変わりません（違いは[第1章 2.4.3節](01-domains-forests.md#ch01-identifiers-945c0df)、実測は[4.2.2節](#ch03-screen-verify-03-11-section)の[画面3-7](#ch03-screen-verify-03-11)）。オブジェクトを追跡し続けたいアプリケーションには、DN より `objectGUID` を鍵にするほうが適しています。

ユーザーを別の OU へ移したとき、3つの識別値がどう変化するかを[図3-6](#figure-03-data-store-10)で比較します。

<a id="figure-03-data-store-10" name="figure-03-data-store-10"></a>

![図3-6 OU 間の移動で変わる値と変わらない値](../images/03-data-store-10.png)

**図3-6**　OU 間の移動で変わる値と変わらない値

[図3-6](#figure-03-data-store-10)のとおり、ユーザーを `OU=Engineering` から `OU=Sales` へ移動すると、階層上の位置を表す DN だけが書き換わり、オブジェクトの同一性を表す `objectGUID` と SID は移動前と同じまま維持されます。位置を表す値と同一性を表す値は役割が別であることが分かります。ここでの値は、[4.2.2節](#ch03-screen-verify-03-11-section)の[画面3-7](#ch03-screen-verify-03-11)で `User01` を移動した実測例に基づいています。

<a id="ch03-directory-identifiers-990ceb0" name="ch03-directory-identifiers-990ceb0"></a>

#### 2.2.2 DSA GUID、invocation ID、更新シーケンス番号（USN）

DC 自身にも、性質の違う識別子が複数あります。DC の DSA は、構成 NC のサーバーオブジェクトの下にある NTDS Settings オブジェクトとして表現され、その `objectGUID` を DSA GUID と呼びます。DSA GUID は昇格のときに作られ、その後は変わりません[[24]](#ch03-ref-24)。複製の相手を探すときには `<DSA GUID>._msdcs.<フォレストのルートドメイン>` という DNS の別名（CNAME）を引くので、DSA GUID は名前解決にも使われます[[25]](#ch03-ref-25)。これとは別に、invocation ID は、その DC で動いているデータベースの世代を表します。invocation ID は、[システム状態のバックアップ](../GLOSSARY.md#term-system-state)から復元したときや、仮想マシンのスナップショットの適用、仮想マシンのインポート、ライブ マイグレーションなどで VM 世代 ID が変わったのを DSA が検出したときに、新しい値に変わります[[24]](#ch03-ref-24)。書き込み可能なアプリケーション NC のレプリカを持つよう DC を構成したときにも変わります[[43]](#ch03-ref-43)。アプリケーション NC を追加し、削除し、再び追加した場合にも変わります[[24]](#ch03-ref-24)。Hyper-V のホストが仮想 DC の VHD のあるパーティションで Volume Shadow Copy Service（VSS）のライターを動かしたときも、ゲスト側でバックアップと同じ処理が動くので変わります。

invocation ID が変わると、DC はイベント 1109 を記録し、変わる前と後の値を残します[[24]](#ch03-ref-24)[[43]](#ch03-ref-43)。`repadmin /showrepl` の `DSA invocationID` が以前と違っていても、復元や USN の巻き戻しとは限らないので、イベント 1109 の時刻とその時点の操作を照らし合わせて契機を確かめます。サーバー名は名前の変更で、DSA GUID は再昇格で、invocation ID は復元などデータベースの世代が変わるときに、更新シーケンス番号（USN）は書き込みのたびに変わります。これらを1つの「DC の ID」とみなすと、どの出来事が起きたのかを読み違えます。

DC の4つの識別子と、それぞれの値が変化する契機を[図3-7](#figure-03-data-store-11)に示します。

<a id="figure-03-data-store-11" name="figure-03-data-store-11"></a>

![図3-7 DC の識別子と、値が変わる出来事](../images/03-data-store-11.png)

**図3-7**　DC の識別子と、値が変わる出来事

[図3-7](#figure-03-data-store-11)が示すように、DSA GUID と invocation ID はどちらも GUID の形式をとりますが、値が変わる契機が異なります。DSA GUID は [DC の昇格](../GLOSSARY.md#term-dc-promotion)時に作られて再昇格まで変わらないのに対し、invocation ID は復元などでデータベースの世代が変わるときに新しく割り当てられます。USN はローカルでの書き込みだけでなく、複製で受け取った変更をデータベースに書き込むたびにも進みます。

たとえば、同じ名前で DC を作り直しても、昇格し直せば新しい NTDS Settings オブジェクトが作られ、DSA GUID も新しくなります。名前が同じでも、複製の上では別の DSA です。

USN（更新シーケンス番号）は、各 DC が自分の書き込みに付ける通し番号で、その DC の中での更新の順序を表します。複製で受け取った変更を書き込むときにも、受け取った DC の USN が進みます。[フォレスト](../GLOSSARY.md#term-forest)全体で共通の連番ではないので、別々の DC の `highestCommittedUSN` を比べて「数値が大きい DC のほうが新しいデータを持っている」と判断することはできません。書き込みの多い DC ほど値が早く進むだけです。複製では、どのデータベースで起きた変更かを invocation ID で、その中のどこまでを受け取ったかを USN で表し、この組で受信済みの変更を識別します。

<a id="ch03-directory-identifiers-1f17fad" name="ch03-directory-identifiers-1f17fad"></a>

#### 2.2.3 USN の巻き戻しと invocation ID の更新

復元のときに invocation ID を新しくする必要があるのは、USN の巻き戻しが起きるからです。ファイルを古い状態に戻しただけでは、invocation ID は変わらず、USN だけが過去の値に戻ります。その後にこの DC で起きた変更には、すでにほかの DC へ送ったことのある USN が再び付きます。相手の DC は「この invocation ID のこの USN までは受信済み」と判断するので、新しい変更を取りに来ず、その変更はほかの DC へ複製されません（[USN ロールバック](../GLOSSARY.md#term-usn-rollback)）。AD に対応したバックアップによる復元や、仮想 DC の復元保護（VM 世代 ID の変化の検出）では、invocation ID を新しくし、[相対識別子](../GLOSSARY.md#term-rid)（RID）プールを無効にするなどの処理によって、これを防ぎます[[24]](#ch03-ref-24)。ESE のデータベースが正常に閉じている（clean shutdown）ことと、複製の上で安全に復元されていることは別の条件であり、前者が満たされていても後者が満たされているとは限りません。[[1]](#ch03-ref-1)[[7]](#ch03-ref-7)

ファイルだけを戻した場合と、AD に対応した復元の場合を[図3-8](#figure-03-data-store-12)で比べます。

<a id="figure-03-data-store-12" name="figure-03-data-store-12"></a>

![図3-8 USN ロールバックと、それを防ぐ復元](../images/03-data-store-12.png)

**図3-8**　USN ロールバックと、それを防ぐ復元

[図3-8](#figure-03-data-store-12)から読み取れるように、ファイルだけを単純に書き戻すと、invocation ID が同じまま USN だけが過去の値へ戻ってしまいます。すると、すでに複製済みとして記録されている範囲の USN が再び割り当てられるため、相手の DC は変更を検知できず取り込みに来なくなります。一方、AD に対応した復元や仮想 DC の復元保護を通じた場合は invocation ID が新しく振り直され、相手の DC は変更の発生元を新しい世代のデータベースとして認識して安全に同期できます。

仮想マシンを古いディスクの状態に戻しただけでは、AD が安全な復元として認識するとは限りません。VM 世代 ID による保護がある場合でも、ハイパーバイザーとゲストの両方がそれに対応しているか、実際にどの経路で復元したか、どのイベントが記録されたかを確かめます（[第26章 2.3節](26-virtualized-domain-controllers.md#ch26-vm-generation-id)）。

復元の後に新しい invocation ID が使われても、DSA GUID とその DNS 名は変わりません。そのため、複製の相手からは同じ DC として見つけられ、その一方で、変更の発生元のデータベースは新しい世代として扱われます。DSA GUID と invocation ID を同じ GUID として1つの列にまとめた一覧では、この違いが見えなくなります。

<a id="ch03-directory-identifiers-480aca8" name="ch03-directory-identifiers-480aca8"></a>

#### 2.2.4 識別子と順序の情報の一覧

本章に出てくる識別子と順序の情報を、意味と、寿命や比較のしかたで並べると、次の表のようになります（リンク値のメタデータは[3.1.5節](#ch03-tables-and-pages-32bdbf1)、ESE の Long Value ID（LID）は[3.1.4節](#ch03-tables-and-pages-4cb6693)）。

| 識別・順序情報 | 主な意味 | 寿命・比較 |
|---|---|---|
| NTDS Settings `objectGUID` | DSA というレプリカ主体 | DC 昇格・降格のライフサイクルに関係 |
| DSA invocation ID | 元更新の DB 世代 | 適切な復元・世代切替・書き込み可能なアプリケーション NC のレプリカの構成で変わる（イベント 1109） |
| `uSNChanged` | ローカル DC での実体変更順序 | 別 DC との大小比較に使わない |
| `highestCommittedUSN` | ローカルの commit 済み順序上限 | 接続先 DSA の状態 |
| 複製属性バージョン | 属性更新の世代 | timestamp、発生元などと合わせる |
| リンク値メタデータ | 個別参照の変更状態 | スキーマ linkID と別 |
| ESE LID（Long Value ID） | 主レコードから分離して保存する長い値（Long Value）の内部識別子 | DB 内部の識別子であり LDAP オブジェクト ID ではない（[3.1.4節](#ch03-tables-and-pages-4cb6693)） |
| SID/RID | セキュリティ主体の識別 | 復元後の再発行重複を防ぐ |

さらに詳しく：[3.4 クォータ、動的オブジェクト、ログオン時刻](#ch03-quotas-and-operational-attributes)

実機で確かめる：[4.9.4 読み取りの例：DSA と NC の対応](#ch03-diagnosis-505c632)

<a id="ch03-rootdse-and-ldap" name="ch03-rootdse-and-ldap"></a>

### 2.3 rootDSE と LDAP の操作

クライアントがデータストアへアクセスする主な経路は、LDAP です。接続したクライアントは、まず rootDSE を読んで、接続先の DSA が何を持ち、何ができるかを知り、そのうえで検索や更新の操作を送ります。

<a id="ch03-rootdse-and-ldap-07485b5" name="ch03-rootdse-and-ldap-07485b5"></a>

#### 2.3.1 rootDSE が公開する情報

rootDSE は DN が空の特別なエントリで、接続先の DSA が自分の能力と状態を公開する場所です。クライアントは接続してすぐに rootDSE を読み、どの NC を使うか、どの LDAP の制御（control）を使えるか、GC として準備ができているかを知ります。rootDSE が返すのは接続先の DC についての値なので、DC が違えば値も違います。「フォレストで同じ値のはず」と考えて別々の DC の結果を混ぜると、USN や同期の状態を読み違えます。

クライアントが rootDSE を読んだときに得られる情報は、大きく3つに分類できます（[図3-9](#figure-03-data-store-13)）。

<a id="figure-03-data-store-13" name="figure-03-data-store-13"></a>

![図3-9 rootDSE が公開する3種類の情報](../images/03-data-store-13.png)

**図3-9**　rootDSE が公開する3種類の情報

[図3-9](#figure-03-data-store-13)のとおり、クライアントがベース DN を空にして検索すると、接続先 DC の rootDSE から「NC の場所」「対応している機能」「接続先 DC の状態と識別」の3種類の情報が返ります。返る値はすべて接続先 DC 自身の情報であるため、別の DC に同じ検索を送ると異なる値が返り得ます。

次の表は、rootDSE の主な属性と、その値から分かる内容です。前半は NC の場所、中ほどは対応している機能、後半は接続先 DC の状態と識別に関する属性です。

| 属性 | 解釈 |
|---|---|
| `defaultNamingContext` | 接続先の通常のドメイン NC |
| `schemaNamingContext` | スキーマ NC の DN |
| `configurationNamingContext` | 構成 NC の DN |
| `rootDomainNamingContext` | フォレストルートのドメイン NC |
| `namingContexts` | そのサーバーで公開される NC の集合 |
| `subschemaSubentry` | 抽象スキーマを読む場所 |
| `supportedControl` | 対応する LDAP 制御のオブジェクト識別子（OID） |
| `supportedExtension` | 対応する拡張 LDAP 操作の OID |
| `supportedSASLMechanisms` | 対応する [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）認証機構 |
| `supportedLDAPVersion` | LDAP プロトコルの対応バージョン |
| `supportedLDAPPolicies` | LDAP 管理制限に関係する項目 |
| `supportedCapabilities` | AD 固有の能力識別 |
| `isSynchronized` | 接続先 DC が同期を終えているか（TRUE／FALSE） |
| `isGlobalCatalogReady` | GC として完全に動作できる状態か（TRUE／FALSE） |
| `highestCommittedUSN` | ローカル DC のコミット済み USN の上限 |
| `dsServiceName` | その DSA の NTDS Settings の DN |
| `dnsHostName`／`serverName` | 接続先のサーバーを識別する情報 |
| `currentTime` | サーバーが返す時刻 |
| `domainControllerFunctionality` | その DC の機能能力に関係する情報 |

`supportedControl` に並ぶ OID は、その DC が制御を解釈できる能力を示す一覧であり、実際に使えるかどうかは要求者の権限と操作の条件で決まります。また、返却される rootDSE 属性は読み取りの条件、問い合わせ方、接続先の種類（AD DS か Active Directory Lightweight Directory Services（AD LDS）か、など）によって変わるため、期待した属性が見えないだけで「未対応」とは決めつけられません。たとえば `altServer` が空であっても、AD DS のクライアントは DNS と DC Locator を使って別の DC を探し、接続先を切り替えます（[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)）。[[1]](#ch03-ref-1)

<a id="ch03-rootdse-and-ldap-3b4df42" name="ch03-rootdse-and-ldap-3b4df42"></a>

#### 2.3.2 通信を始めるときに読む属性

クライアントが初めて DC に問い合わせるときは、ドメイン名を固定して検索を始める前に、rootDSE で接続先、NC、対応している機能を調べておくと、誤った相手や範囲に問い合わせることを減らせます。rootDSE の読み取りは、DN を空にしたスコープ base の検索であり、そのサーバーが持つ NC の一覧と能力を得るための特別な検索です。次の表は、rootDSE の属性を、通信を始めるときに使う順に並べ、読み取った値の解釈をまとめたものです（[2.3.1節](#ch03-rootdse-and-ldap-07485b5)の表を詳しくしたもの）。[[1]](#ch03-ref-1)

| 属性 | 使う段階 | 読み取り結果の解釈 |
|---|---|---|
| `dnsHostName` | 接続先確認 | 実際に応答した DC の DNS 名。入力名と同じか |
| `serverName` | 構成オブジェクト対応 | Configuration 内のサーバーオブジェクトの DN |
| `dsServiceName` | DSA 対応 | NTDS Settings の DN。コンピューターアカウントの DN とは別 |
| `defaultNamingContext` | 通常検索開始点 | その DC が所属するドメイン NC |
| `configurationNamingContext` | フォレスト構成照会 | Sites、Services、Partitions などの共有 NC |
| `schemaNamingContext` | 属性・クラス解決 | スキーマ定義を読む NC |
| `rootDomainNamingContext` | フォレストルート確認 | 接続先の所属ドメインと同じとは限らない |
| `namingContexts` | 保持 NC の確認 | 完全／部分の実体保持と公開範囲を照合する |
| `subschemaSubentry` | 抽象スキーマ取得 | この DN（`CN=Aggregate,…`）をスコープ base で検索して読む。通常のユーザー実体ではない |
| `supportedLDAPVersion` | プロトコル選択 | 対応バージョン。現在の推奨セキュリティ方針は別 |
| `supportedSASLMechanisms` | バインド選択 | サーバーが理解する機構。主体・ポリシーで利用不可の場合もある |
| `supportedControl` | 検索・更新の拡張 | ページング、並べ替え（ソート）、削除済み表示などの対応 OID |
| `supportedExtension` | 拡張操作 | [StartTLS](../GLOSSARY.md#term-starttls)、動的オブジェクトの有効期限延長（refresh）などの対応 |
| `supportedLDAPPolicies` | 管理制限確認 | 対応ポリシー名。実値の全一覧ではない |
| `supportedCapabilities` | AD 機能識別 | AD DS/AD LDS などの能力識別に関係 |
| `ldapServiceName` | 認証対象の識別 | LDAP サービスの名前。ほかのホストの別名と混同しない |
| `currentTime` | 時間軸の確認 | DC の時刻。クライアントの時計との差を別に読む |
| `isSynchronized` | 準備 | 初期同期の状態。全 NC が最新であることの完全な証明ではない |
| `isGlobalCatalogReady` | GC の準備 | GC 指定と実準備を分ける |
| `highestCommittedUSN` | ローカル変更の上限 | フォレスト共通の USN ではない。接続先 DC を必ず記録 |
| `domainControllerFunctionality` | DC の能力 | OS 由来の能力とドメイン・フォレスト機能を区別 |
| `domainFunctionality` | ドメイン状態 | 対象ドメインの機能レベル。全ドメインを示す値ではない |
| `forestFunctionality` | フォレスト状態 | スキーマバージョンや32k 有効状態と別 |

`supportedLDAPPolicies` に並ぶ `MaxPageSize` などの項目は対応するポリシー名の一覧であり、実際に適用されている設定値は LDAP のクエリポリシー、返った結果コード、制御の応答から確認します。また、`namingContexts` に並ぶ NC であっても書き込み可否は役割とパーティションによって異なり、GC の部分レプリカや[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）は読み取り専用、スキーマの変更は[スキーママスター](../GLOSSARY.md#term-schema-master)だけに制限されます。

<a id="ch03-rootdse-and-ldap-515323f" name="ch03-rootdse-and-ldap-515323f"></a>

#### 2.3.3 書き込むと処理が始まる操作の属性

rootDSE の属性には、2種類の性質があります。ふつうの情報の属性は、読むと接続先の状態が分かります。一方、操作の属性は、値を書き込むことが特別な処理の要求になるもので、書いた値がそのまま保存されるわけではありません。`schemaUpdateNow`（スキーマキャッシュの更新）、`updateCachedMemberships`（ユニバーサルグループのメンバーシップのキャッシュの更新）、役割の移動に関係する `become…` の属性、保守用の `doGarbageCollection` や `doOnlineDefrag` などがこれに当たります。rootDSE の属性を種類ごとに分け、それぞれの注意点を次の表に示します。[[1]](#ch03-ref-1)

| 種類 | 主な例 | 注意 |
|---|---|---|
| 情報の読取 | `namingContexts`, `dnsHostName` | 接続先固有の情報 |
| 準備状態 | `isSynchronized`, `isGlobalCatalogReady` | 準備の一観測。実通信も確認 |
| 能力 | `supportedControl`, `supportedExtension` | 対応と権限は別 |
| ローカル順序 | `highestCommittedUSN` | 全フォレスト共通順序ではない |
| スキーマ要求 | `schemaUpdateNow` | 書込みにより処理を要求 |
| グループキャッシュ要求 | `updateCachedMemberships` | 全 DC キャッシュの通常複製ではない |
| 役割要求 | `becomeSchemaMaster` など | 所有者 DN の直接編集とは別 |
| 保守要求 | `doGarbageCollection`, `doOnlineDefrag` | 通常は自動実行に任せ、手動実行には Do-Garbage-Collection 権限が必要 |
| 修復要求 | `fixupObjectState`（Windows Server 2025 以降） | 指定した属性を DC が計算して設定[[37]](#ch03-ref-37) |

rootDSE の属性は、Search で状態を読むものと Modify で処理を指示するものに分かれます（[図3-10](#figure-03-data-store-40)）。

<a id="figure-03-data-store-40" name="figure-03-data-store-40"></a>

![図3-10 rootDSE の読む属性と書く属性](../images/03-data-store-40.png)

**図3-10**　rootDSE の読む属性と書く属性

[図3-10](#figure-03-data-store-40)で比べると、rootDSE に対する Search は接続先 DC の状態や構成を読み取るために使います。一方、rootDSE の属性に対する Modify は値をデータベースへ保存するのではなく、スキーマキャッシュの更新、役割の移動、保守などの処理を DC へ指示する操作です。たとえば `schemaUpdateNow` へ書き込むと、スキーマキャッシュの再読み込みが始まります。

そのため、読み取りの診断と保守の要求を、同じスクリプトに無条件に混ぜてはいけません。値が属性に保存されるだけだと思って rootDSE に modify を送ると、実際にはキャッシュの更新、役割の移動、保守の処理が起きることがあります。rootDSE はふつうのオブジェクトクラスを持ちませんが、アクセス制御と状態の条件は働きます。操作の属性への書き込みには、それぞれ必要な権限があります。

Windows Server 2025 以降の `fixupObjectState` も、書き込みによって DC に処理を要求する操作の属性です。Enterprise Admins のメンバーが、既存オブジェクトの DN と修復対象の属性を指定します[[37]](#ch03-ref-37)。

| 属性 | DC が行う処理 |
|---|---|
| `sAMAccountType` | 値がないアカウントオブジェクトに、アカウント種別から求めた値を設定します。既に値のある対象は受け付けません。 |
| `objectCategory` | 値がないオブジェクトに、そのクラスの `defaultObjectCategory` を設定します。既に値のある対象は受け付けません。 |
| `lastLogonTimestamp` | 指定したアカウントオブジェクトの値を、処理した DC の現在時刻に設定します。実際にログオンしたことを示す操作ではありません。 |

この操作で属性を変える前に、読み取りで対象の DN、オブジェクトの種類、対象属性の状態を調べます。とくに `lastLogonTimestamp` は休眠アカウントの判定にも使われるため（`lastLogon` との違いは[3.4.4節](#ch03-quotas-and-operational-attributes-893016c)）、修復による変更を通常のログオンと区別して記録します。

<a id="ch03-rootdse-and-ldap-0bdb275" name="ch03-rootdse-and-ldap-0bdb275"></a>

#### 2.3.4 LDAP の基本操作、制御、拡張操作

LDAP は、認証、読み取り、更新、接続の終了を、それぞれメッセージとして扱うプロトコルです。基本の操作は Bind、Unbind、Abandon、Search、Compare、Add、Delete、Modify、ModifyDN の9つで、どれも DSA が権限、スキーマ、NC を確かめてから処理する要求であり、データベースに対する SQL の命令のように、そのまま表に作用するものではありません。9つの操作ごとの入力、主な出力、DSA の確認項目は次の表のとおりです[[1]](#ch03-ref-1)。

| 操作 | 入力 | 主な出力 | DSA が確認するもの |
|---|---|---|---|
| Bind | 認証名・方式・資格情報 | バインド結果とセキュリティコンテキスト | ポリシー、認証機構、接続保護 |
| Search | base/scope/filter/attributes/control | エントリ、リフェラル、結果状態 | NC、候補、ACL、制限 |
| Compare | DN、属性、値 | 比較の真偽・エラー | 構文、対象、読取条件 |
| Add | 親を含む DN、クラス・属性 | 受理・拒否 | 親、Create Child、スキーマ、SID/RID、quota |
| Modify | DN、追加・削除・置換の並び | 結果 | 属性権限、型、単一値・多値、システム制約 |
| ModifyDN | 対象、新しい[相対識別名](../GLOSSARY.md#term-rdn)（RDN）、必要なら新しい親 DN（newSuperior） | 結果 | 命名、親、移動制約、権限 |
| Delete | 対象 DN、必要な control | 結果 | Delete/Delete Child、子、特殊オブジェクト |
| Abandon | 対象要求 ID | 通常の要求取消 | 既に完了した更新をロールバックする万能命令ではない |
| Unbind | セッション終了 | サーバー応答を期待しない | 接続と handle の終了 |

9つの基本操作を働きごとに整理し、DSA との関係を示したのが[図3-11](#figure-03-data-store-41)です。

<a id="figure-03-data-store-41" name="figure-03-data-store-41"></a>

![図3-11 LDAP の基本操作と DSA の確認](../images/03-data-store-41.png)

**図3-11**　LDAP の基本操作と DSA の確認

[図3-11](#figure-03-data-store-41)のように、LDAP の9つの基本操作は接続・読み取り・変更の3種類に分類されますが、どの操作も必ず DSA が権限、スキーマ、対象 NC を確認したうえで処理します。リレーショナルデータベースに対する SQL 命令のように、表へ直接作用する仕組みではありません。

操作は、接続とバインドで要求する主体を確立してから始まります。表の操作のうち、Search と Compare は読み取り、Add、Delete、Modify、ModifyDN は変更の要求です。TLS のサーバー証明書の検証、SASL による認証、署名、権限の確認は、それぞれ別の層で行われます（[第18章](18-ldap-security.md#ch18-overview)）。バインドに成功したことは、主体が確立されたことを意味するだけで、その後のすべての操作が許されることは意味しません。個々の操作は、そのたびに対象のオブジェクトの ACL で判定されます。

拡張操作（extended operation）と制御（control）は別のものです。制御は、既存の操作に付けてその意味を広げるもの（たとえば Search に付けるページングや、削除済みオブジェクトの表示）で、拡張操作は、それ自体が独立した要求（たとえば StartTLS や動的オブジェクトの refresh）です。動的オブジェクトの refresh、StartTLS、削除済みの表示、ページング、ソート、範囲を指定した取得は、それぞれ対応する OID、critical の指定、必要な権限、結果の返り方が違います。

<a id="ch03-observe-rootdse-and-ldap" name="ch03-observe-rootdse-and-ldap"></a>
<a id="ch03-screen-verify-03-02-section" name="ch03-screen-verify-03-02-section"></a>

#### 2.3.5 2台の DC の rootDSE の表示

2台のドメインコントローラー（例では `dc01` と `dc02`）の rootDSE を照会して並べると、DC ごとに異なる属性（`dnsHostName` や `highestCommittedUSN`）と、フォレスト・ドメインで共通する NC の一覧を対比できます。

```powershell
Import-Module ActiveDirectory; $FormatEnumerationLimit = -1
Get-ADRootDSE -Server dc01.ad.example.com | Format-List dnsHostName, serverName, dsServiceName, highestCommittedUSN, currentTime, isSynchronized, isGlobalCatalogReady
Get-ADRootDSE -Server dc02.ad.example.com | Format-List dnsHostName, serverName, dsServiceName, highestCommittedUSN, currentTime, isSynchronized, isGlobalCatalogReady
Get-ADRootDSE -Server dc01.ad.example.com | Format-List defaultNamingContext, configurationNamingContext, schemaNamingContext, rootDomainNamingContext, namingContexts
Get-ADRootDSE -Server dc02.ad.example.com | Format-List defaultNamingContext, configurationNamingContext, schemaNamingContext, rootDomainNamingContext, namingContexts
```

<a id="ch03-screen-verify-03-02" name="ch03-screen-verify-03-02"></a>

![画面3-3 2台の DC の rootDSE を並べる](../images/captures/VERIFY-03-02.png)

**画面3-3**　2台の DC の rootDSE を並べる

`Get-ADRootDSE` を2台の DC に向けて実行し、同じ属性を並べると、[画面3-3](#ch03-screen-verify-03-02)のように表示されます（`namingContexts` のような多値の属性を省略せずに表示するため、先に `$FormatEnumerationLimit = -1` を設定しています）。接続先によって違うのは、`dnsHostName`、`serverName`、`dsServiceName`（NTDS Settings の DN）と、`highestCommittedUSN`（`DC01` が 20781、`DC02` が 17343）です。USN は DC ごとの通し番号なので、この差は `DC01` のほうが新しいデータを持っていることを意味しません。`currentTime` の8秒の差は、2つのコマンドを実行した時刻の差です。一方、`defaultNamingContext`、`configurationNamingContext`、`schemaNamingContext`、`rootDomainNamingContext` の値と、ドメイン、Configuration、Schema、DomainDnsZones、ForestDnsZones の5つの NC が並ぶ `namingContexts` は、2台で同じです。`isSynchronized` と `isGlobalCatalogReady` はどちらの DC も `TRUE` ですが、起動の直後などには `FALSE` になることがあります。

<a id="ch03-observe-rootdse-supported-caps-list" name="ch03-observe-rootdse-supported-caps-list"></a>
<a id="ch03-observe-rootdse-func-caps" name="ch03-observe-rootdse-func-caps"></a>

#### 2.3.6 rootDSE の機能レベル属性と supportedCapabilities の表示

複数の DC に対して `Get-ADRootDSE` を実行すると、ドメイン・フォレスト・DC ごとの機能レベル属性と、`supportedCapabilities` に並ぶ機能識別 OID の一覧を確認できます（[3.6.1節](#ch03-version-effects-89c25af)）。

```powershell
@('dc01.ad.example.com', 'dc03.ad.example.com') | ForEach-Object {
    $r = Get-ADRootDSE -Server $_
    [pscustomobject]@{
        DC = $_
        DomainFunc = $r.domainFunctionality
        ForestFunc = $r.forestFunctionality
        DCFunc = $r.domainControllerFunctionality
        Caps = $r.supportedCapabilities.Count
    }
} | Format-Table -AutoSize

(Get-ADRootDSE -Server dc01.ad.example.com).supportedCapabilities | Select-Object -First 14
```

<a id="ch03-screen-verify-03-27" name="ch03-screen-verify-03-27"></a>

![画面3-4 2台の DC の domainFunctionality・forestFunctionality・domainControllerFunctionality・supportedCapabilities 件数](../images/captures/VERIFY-03-27.png)

**画面3-4**　2台の DC の domainFunctionality・forestFunctionality・domainControllerFunctionality・supportedCapabilities 件数

<a id="ch03-screen-verify-03-32" name="ch03-screen-verify-03-32"></a>

![画面3-5 1台目の DC の rootDSE.supportedCapabilities OID 一覧](../images/captures/VERIFY-03-32.png)

**画面3-5**　1台目の DC の rootDSE.supportedCapabilities OID 一覧

[画面3-4](#ch03-screen-verify-03-27)では、`DC01` と `DC03` のどちらも `DomainFunc` が `Windows2016Domain`、`ForestFunc` が `Windows2016Forest` である一方、各 DC 個別のバージョンを示す `DCFunc`（`domainControllerFunctionality`）は `Windows2025` となっており、フォレストやドメインの機能レベルを引き上げる前でも個々の DC の世代を rootDSE から判別できます。続く[画面3-5](#ch03-screen-verify-03-32)は6件ある `supportedCapabilities` の内訳です。AD DS であること自体を示す `1.2.840.113556.1.4.800`（`LDAP_CAP_ACTIVE_DIRECTORY_OID`）から始まり、Windows Server 2008 R2 以降の `1.2.840.113556.1.4.2080`（`LDAP_CAP_ACTIVE_DIRECTORY_V61_R2_OID`）などが続きます。末尾は Windows Server 2012 以降の `1.2.840.113556.1.4.2237`（`LDAP_CAP_ACTIVE_DIRECTORY_W8_OID`）で、計6つの OID が列挙されています[[42]](#ch03-ref-42)。クライアントは認証前の匿名 rootDSE 照会でこれらの値を見て、接続先が AD DS か AD LDS か、どの世代の拡張に対応しているかを判断します。

さらに詳しく：[3.6 バージョンによる違い](#ch03-version-effects)、[第17章「Active Directory 検索の仕組み」](17-directory-search.md#ch17-overview)

<a id="ch03-naming-contexts" name="ch03-naming-contexts"></a>

### 2.4 名前付けコンテキスト（NC）と論理的な階層

rootDSE の `namingContexts` に並ぶ各 NC は、1台の DC のデータベース内でそれぞれ独立した階層として保存されます。構成 NC・ドメイン NC・アプリケーション NC は、格納するオブジェクトの役割と複製範囲が異なります。

<a id="ch03-naming-contexts-2e9520c" name="ch03-naming-contexts-2e9520c"></a>

#### 2.4.1 1台の DC が持つ NC

1台の DC の `ntds.dit` には、複数の NC が一緒に入っています。自分のドメインのドメイン NC、構成 NC、スキーマ NC の3つはどの DC にもあり、DNS のゾーンを置くアプリケーション NC や、GC であればほかのドメインの部分レプリカ（一部の属性だけの写し）が加わります。RODC では、パスワードなどの秘密の属性を保存する範囲が、パスワード複製ポリシーと RODC filtered attribute set で制限されます（[第1章 2.2.2節](01-domains-forests.md#ch01-partitions-8dcf49c)、[第11章 3.6節](11-replication-model.md#ch11-nc-state)）。どの場合も、NC ごとに別のファイルがあるわけではなく、ファイルをコピーして複製しているのでもありません。NC はどれも同じデータベースの中にあり、複製は NC ごとに、個々の変更を単位として行われます。

構成 NC とスキーマ NC は、フォレストのすべての DC が持ちます。スキーマ NC の DN（`CN=Schema,CN=Configuration,…`）は構成 NC の下にあるように見えますが、スキーマ NC は独立した NC であり、構成 NC とは別に複製されます。そのため、構成 NC の複製が成功していても、スキーマ NC の複製が成功しているとは限りません。ドメイン NC、構成 NC、スキーマ NC の複製の状態は、それぞれ別に確認する必要があります。フォレストにどの NC があり、それぞれがどの DNS 名に対応するかは、構成 NC の `CN=Partitions` にある crossRef オブジェクトが表します。

アプリケーション NC は、レプリカとして指定した DC だけにデータを置く NC であり、ドメインの境界を越えて複製することもできます。DomainDnsZones と ForestDnsZones はその代表例ですが、名前に Domain や Forest が付いているからといって、ドメインやフォレストのすべての DC が持つわけではありません。これらの NC を持つのは、レプリカとして登録された DC（通常は DNS サーバーを動かしている DC）だけです。どの DC がレプリカかは、crossRef の `msDS-NC-Replica-Locations` で確認できます（[4.9.4節](#ch03-diagnosis-505c632)）。また、DC を GC にしても、アプリケーション NC が部分レプリカとして GC に加わることはありません。アプリケーション NC のオブジェクトは GC に複製されないからです。[[13]](#ch03-ref-13)[[27]](#ch03-ref-27)

1台の DC の `ntds.dit` に収められる4つの NC と、それぞれの複製範囲を[図3-12](#figure-03-data-store-05)に示します。

<a id="figure-03-data-store-05" name="figure-03-data-store-05"></a>

![図3-12 1台の DC が持つディレクトリパーティション](../images/03-data-store-05.png)

**図3-12**　1台の DC が持つディレクトリパーティション

[図3-12](#figure-03-data-store-05)のとおり、4つの NC は別々のファイルに分かれているのではなく、すべて同じ `ntds.dit` の中に収められます。ただし複製される範囲は NC ごとに異なり、スキーマ NC と構成 NC はフォレストの全 DC に、ドメイン NC はそのドメインの DC に、アプリケーション NC は指定した DC だけに複製されます。なお、GC が持つ他ドメインの部分レプリカはこれら4つに加えて保持されますが、アプリケーション NC は GC には含まれません。

実機で確かめる：[4.2.1 ntdsutil で DC が持つ NC の一覧を表示する](#ch03-screen-verify-03-03-section)

<a id="ch03-naming-contexts-f45f1ce" name="ch03-naming-contexts-f45f1ce"></a>

#### 2.4.2 親への参照で表される階層

ディレクトリの階層は、各レコードが持つ親への参照と RDN（相対識別名。DN のうち、そのオブジェクト自身を表す部分）で表されます。データベース層は、親への参照を上へたどって RDN をつなぐことで DN を組み立て、検索の範囲、移動、名前の変更を処理します。そのため、オブジェクトを別の OU へ移しても、ディスク上でデータが移動するわけではありません。書き換わるのは親への参照で、DN はその結果として変わります（[画面3-7](#ch03-screen-verify-03-11)）。

データベース層は、オブジェクトごとに、現在の親、名前の値、変わらない GUID、属性、ほかのオブジェクトとの参照を扱います。LDAP で見える DN は、そのオブジェクトから親を順にたどって組み立てた論理的な名前であり、NT File System（NTFS）のフォルダーのパスのようなものではありません。

たとえば `CN=User01,OU=Engineering,DC=ad,DC=example,DC=com` のユーザーを別の OU へ移すと、DN の親の部分が変わります。オブジェクトの GUID は同じままですが、DN、OU から継承する ACL、適用される[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）、外部のアプリケーションが記録した名前は変わり得ます。そのため、移動は継承の再計算などのディレクトリとしての処理を伴う操作であり、ESE の行を単純にコピーする操作ではありません。

この移動でデータベース内部の何が書き換わり、DN がどう変わるのかを[図3-13](#figure-03-data-store-14)で確認します。

<a id="figure-03-data-store-14" name="figure-03-data-store-14"></a>

![図3-13 親への参照で DN を組み立てる](../images/03-data-store-14.png)

**図3-13**　親への参照で DN を組み立てる

[図3-13](#figure-03-data-store-14)のように、データベース内ではドメイン、OU、ユーザーの各レコードが親への参照で結びついています。DN は固定の文字列として保存されているのではなく、ユーザーのレコードから親レコードを順にたどり、各階層の RDN を連結して組み立てられます。そのため、ユーザーを移動すると、ユーザーレコードの親への参照だけが `OU=Sales` へ書き換わり、それに伴って組み立てられる DN も変わります。

LDAP で見える要素ごとに、その下でデータベース層が扱っている概念と、見え方どおりに単純化して考えられない理由は、次の表のとおりです。

| LDAP 上の見え方 | 下位層で必要な概念 | 単純化できない理由 |
|---|---|---|
| DN | RDN と親参照の鎖 | 名前変更は実体同一性の変更とは限らない |
| 子オブジェクト一覧 | 親に属するレコードの検索 | 物理ファイルのフォルダー列挙ではない |
| 属性名 | スキーマ定義と内部列の対応 | 名称だけでどの列にでもアクセスするわけではない |
| 多値 | 値集合と型・管理情報 | 順序付きテキスト配列ではない |
| DN 参照 | 実体識別とリンク管理 | 文字列置換だけでは整合しない |
| バックリンク | forward リンクからの計算 | 通常の直接書込列ではない |
| SD | セキュリティ記述子のデータと参照 | 同じ SD が共用され得る |
| NC | 名前空間とレプリカの単位 | NC ごとに別の DB ファイルがあるわけではない |

データベース層がこのように内部の構造を隠しているので、クライアントは LDAP や Active Directory Service Interfaces（ADSI）でオブジェクトを扱えます。逆に、ESE の内部の主キー、表の番号、列の番号を調べてアプリケーションに埋め込むことは、この抽象化の外に出ることであり、バージョンが変われば動かなくなるおそれがあります。公開されている歴史的な表の構造は理解のための資料であって、NTDS を直接編集するためのサポートされた API ではありません。

実機で確かめる：[4.2.2 OU 間の移動の前後で DN、GUID、SID の違いを確認する](#ch03-screen-verify-03-11-section)

<a id="ch03-naming-contexts-c191396" name="ch03-naming-contexts-c191396"></a>

#### 2.4.3 構成 NC のコンテナー

構成 NC の直下には、フォレスト全体で共有する設定が、コンテナーごとに分かれて置かれています。主なコンテナーと格納される情報は次のとおりです。

| 領域 | 主な情報と役割 |
|---|---|
| Sites | サイト、サブネット、サーバー、NTDS Settings、接続など |
| Partitions | NC の crossRef、フォレスト構造に関係する情報 |
| Services | ディレクトリサービス、公開鍵基盤（PKI）その他のサービス構成 |
| Extended-Rights | 拡張権限、property set、検証済み書き込みなどの定義 |
| DisplaySpecifiers | 管理 UI の表示名・作成メニューなど |
| WellKnown Security Principals | 既知のセキュリティ主体に関係する情報 |
| ForestUpdates | フォレスト準備・更新の状態を記録する領域 |
| NTDS Quotas | パーティション内オブジェクト所有に基づくクォータ情報 |
| LostAndFoundConfig | 構成 NC で親子関係などに問題が生じたオブジェクトの扱い |
| Physical Locations | プリンターの位置追跡などに使う物理的な場所（`physicalLocation`）の情報 |

構成 NC の直下に置かれる主なコンテナーを役割ごとに[図3-14](#figure-03-data-store-15)に示します。

<a id="figure-03-data-store-15" name="figure-03-data-store-15"></a>

![図3-14 構成 NC の直下にあるコンテナー](../images/03-data-store-15.png)

**図3-14**　構成 NC の直下にあるコンテナー

[図3-14](#figure-03-data-store-15)のとおり、構成 NC の直下には、`Sites` や `Partitions` のようにサイトと NC の構成を保持するコンテナー、`Services` のようにサービス設定を収めるコンテナー、`Extended-Rights` や `DisplaySpecifiers` のように権限と表示の定義を持つコンテナー、その他の補助コンテナーが並びます。構成 NC はフォレスト内の全 DC に複製されるため、ここでの ACL 変更はフォレスト全体へ影響します（実機での直下コンテナー一覧は[4.2.3節](#ch03-screen-verify-03-04-a-section)の[画面3-8a](#ch03-screen-verify-03-04-a)に示します）。

[Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）や Exchange のようなサービスを導入すると、Services などの下に追加の定義が置かれます。

構成 NC の `DisplaySpecifiers` は、言語（ロケール）ごとに、管理ツールに表示するクラス名や属性名、メニュー、プロパティページなどを定義します（[4.2.3節](#ch03-screen-verify-03-04-a-section)の[画面3-8b](#ch03-screen-verify-03-04-b)・[画面3-8c](#ch03-screen-verify-03-04-c)）。表示設定を変更しても、スキーマの定義や ACL は変わりません。日本語の管理ツールで見える名前が LDAP の名前と違うのは、この表示の層がスキーマの名前とは別にあるからです。[[1]](#ch03-ref-1)

`Extended-Rights` の下の `controlAccessRight` オブジェクトは、拡張権限、プロパティセット、検証済みの書き込みを識別し、それぞれがどのクラスに適用されるかを定義します。スキーマにクラスや属性を追加する製品は、同時にここへ権限の定義を追加することがあります。つまり、スキーマを更新する準備作業で書き込まれるのはスキーマ NC だけではありません。スキーマ NC だけを準備の前後で比べても、準備作業の全体を確かめたことにはならないので、スキーマ更新の影響を調べるときは、構成 NC の変更も対象に含める必要があります。

`Services` には、PKI などのフォレストで共通のサービスの設定と、`CN=Directory Service` の設定（tombstone lifetime など。[4.9.6節](#ch03-diagnosis-12063f3)）が置かれます。アプリケーションの公開データを、フォレスト共通の `Services` に置くか、ドメインの `Program Data` などに置くかで、配られる範囲が変わります。前者はフォレストのすべての DC に、後者はそのドメインの DC にだけ複製される仕組みです。そのため、すべての DC に複製する必要があるか、どれくらいの頻度で変わるかを先に考えてから保存先を決めます。

構成 NC のほかのコンテナーも、それぞれ役割が違います。`ForestUpdates` はフォレストの準備作業の記録、`Partitions` は NC の知識（crossRef）、`Sites` はサイト、DSA、接続の情報、`WellKnown Security Principals` は既知のセキュリティ主体の表現です。同じ構成 NC の下にあっても、必要な権限、更新する主体、変わる頻度は違います。`LostAndFoundConfig` は、親が別のレプリカで削除されたなどの複製の競合で行き場を失ったオブジェクトを置く場所であり、通常のサービスのデータを置く場所ではありません。

構成 NC はフォレストのすべての DC に複製されるので、その ACL の変更はフォレスト全体に及びます。アプリケーションに構成 NC への書き込み権限を与えるときは、そのアプリケーション自身のコンテナーだけを変更できるのか、ほかのサービスと共有している定義まで変更できるのかで、影響の範囲が大きく変わります。表示設定（DisplaySpecifiers）と認可に使う定義（Extended-Rights）は同じ NC に並んでいますが、前者は管理ツールの見た目を、後者はアクセス制御の判断を左右するもので、変更したときの影響はまったく違います。

実機で確かめる：[4.2.3 構成 NC の直下のコンテナー](#ch03-screen-verify-03-04-a-section)、[4.2.5 構成 NC の Extended-Rights と ForestUpdates を確認する](#ch03-observe-extended-rights-forestupdates)

<a id="ch03-naming-contexts-3822477" name="ch03-naming-contexts-3822477"></a>

#### 2.4.4 ドメイン NC のコンテナー

ドメイン NC の直下には、ドメインのアカウントと、ドメインの運用に使うシステムの情報が置かれます。次の表は、既定で作られる主な領域です。

| 領域 | 主な内容 |
|---|---|
| Users | 既定のユーザー・グループなど。通常の OU とは異なるコンテナー |
| Computers | 既定のコンピューター配置先 |
| Domain Controllers | DC のコンピューターオブジェクトを置く OU |
| Builtin | ドメインの組み込みグループ |
| ForeignSecurityPrincipals | 外部のセキュリティ主体を表すオブジェクト |
| System | 信頼、RID Manager、GPO、[AdminSDHolder](../GLOSSARY.md#term-adminsdholder) など |
| Infrastructure | ドメインの[インフラストラクチャマスター](../GLOSSARY.md#term-infrastructure-master)情報や更新機構 |
| Deleted Objects | 論理削除されたオブジェクトの管理 |
| LostAndFound | 複製競合などで通常の親を失ったオブジェクト |
| Program Data | アプリケーション関連の保存領域 |
| NTDS Quotas | 所有主体に対するクォータ設定 |

ドメイン NC の直下に既定で作られる主な領域を[図3-15](#figure-03-data-store-16)に示します。

<a id="figure-03-data-store-16" name="figure-03-data-store-16"></a>

![図3-15 ドメイン NC の直下にある領域](../images/03-data-store-16.png)

**図3-15**　ドメイン NC の直下にある領域

[図3-15](#figure-03-data-store-16)のように、ドメイン NC の直下には、既定のアカウント置き場である `Users` と `Computers`、DC 専用の OU である `Domain Controllers`、`System` などのシステム情報領域、そして `Deleted Objects` のように削除や複製の競合に関わる領域が配置されます。このうち `Users` と `Computers` は OU ではなくコンテナーであるため、GPO を直接リンクできません。また、`Deleted Objects` は、削除済みオブジェクトを表示する制御を付けない通常の検索では結果に現れません。

`ForeignSecurityPrincipals` の下のオブジェクトは、ほかのフォレストなどのセキュリティ主体を表す通常のディレクトリのオブジェクトで、内部のファントム（[3.2.5節](#ch03-deletion-and-links-b67693c)）とは違います。`CN=Infrastructure` は、ドメインの参照を更新するインフラストラクチャマスターの役割を記録していますが、DNS のアプリケーション NC にも同じ名前の役割の情報があります（3.2.5節）。そのため、役割に関するエラーでは、どの NC の `CN=Infrastructure` なのかを DN で確かめます。

ドメイン NC の頭のオブジェクトの `wellKnownObjects` には、既定の GUID と現在の DN の組が登録されています。対象は Users、Computers、System、Domain Controllers、Infrastructure、Deleted Objects、LostAndFound などのコンテナーで、構成 NC では Deleted Objects が登録されています。この GUID の定数は `Ntdsapi.h` にあり、ForeignSecurityPrincipals、Program Data、NTDS Quotas の GUID も定義されています。`wellKnownObjects` はシステムだけが書き込める属性で、コンテナーが移動・改名されると DSA が DN の部分を更新します。そのため、アプリケーションは `<WKGUID=<GUID>,<ドメインの DN>>` の形でバインドすれば、コンテナーの名前や場所に依存せずに見つけられます。[[52]](#ch03-ref-52)[[53]](#ch03-ref-53)

実機で確かめる：[4.2.4 ドメイン NC の直下と CN=System の直下のオブジェクト](#ch03-screen-verify-03-05-section)、[4.2.6 CN=ForeignSecurityPrincipals コンテナー内の外部セキュリティプリンシパル一覧を確認する](#ch03-observe-foreign-security-principals)

<a id="ch03-naming-contexts-53d06f9" name="ch03-naming-contexts-53d06f9"></a>

#### 2.4.5 CN=System の下のオブジェクト

`CN=System` の下のオブジェクトは、それぞれ別の仕組みに結びついています（[画面3-9](#ch03-screen-verify-03-05)）。`RID Manager$` は RID の割り当て、`AdminSDHolder` は特権グループのメンバーの記述子を保護するための ACL のひな型、`Policies` は GPO のディレクトリ側の情報、`DomainUpdates` はドメインの準備作業の記録、`MicrosoftDNS` はドメイン全体に複製する DNS ゾーンの旧来の保存先です。このほかに、DFS の構成や、ファイル複製サービス（[FRS](../GLOSSARY.md#term-frs)）、旧来の [IPsec](../GLOSSARY.md#term-ipsec) ポリシーの配布、COM+ のパーティション、Windows Management Instrumentation（WMI）フィルター、サービスの公開に使うコンテナーも並ぶことがあります。この領域は、ユーザーやコンピューターを置く通常の OU のような、業務に合わせて自由に組める階層ではありません。[[1]](#ch03-ref-1)

GPO は2つの部分に分かれて保存されます。ディレクトリ側のオブジェクトは `CN=Policies,CN=System` の下にあり、AD の複製でほかの DC へ届きます。テンプレートやスクリプトなどのファイルは SYSVOL にあり、分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）が AD の複製とは別に複製します。2つの複製は独立に進むので、ある時点で両者のバージョンがそろっているとは限りません。そのため、NTDS のデータベースだけを復元しても、SYSVOL と整合した GPO が戻るとは限らず、回復計画では両方をそろえる手順が必要になります（[第13章](13-sysvol-dfsr.md#ch13-overview)、[第42章](42-core-group-policy.md#ch42-overview)）。[[7]](#ch03-ref-7)

GPO が保存される2つの場所と、それぞれの複製の仕組みを[図3-16](#figure-03-data-store-17)に示します。

<a id="figure-03-data-store-17" name="figure-03-data-store-17"></a>

![図3-16 GPO の2つの保存先](../images/03-data-store-17.png)

**図3-16**　GPO の2つの保存先

[図3-16](#figure-03-data-store-17)が示すように、ディレクトリ側の GPO オブジェクトは AD の複製で、ファイル側のテンプレートは DFSR で、それぞれ別に複製されます（不整合からの回復は第13章、[第27章 2.8節](27-recovery-recycle-bin.md#ch27-dfsr-recovery)、[第42章 2.7節](42-core-group-policy.md#ch42-gpo-replication)）。

`CN=Policies` の下にある GPO のオブジェクトは、GUID、バージョン、使うクライアント側の拡張、有効・無効の状態などを持つ、AD 側のコンテナーです。`CN=System` の直下に見える `Default Domain Policy`（`domainPolicy` クラス、[画面3-9](#ch03-screen-verify-03-05)）のような古い名前のオブジェクトは、現在の GPO が保存されている場所ではありません。ユーザーやコンピューターにポリシーが適用されるかどうかは、GPO のリンク、ACL、クライアント側の拡張、SYSVOL のファイルまでがそろって決まります（第42章）。

`MicrosoftDNS` は、AD 統合の DNS ゾーンをドメイン NC に保存する構成（Windows 2000 と互換の、ドメインのすべての DC に複製する設定）で使われるコンテナーです。ゾーンを DomainDnsZones や ForestDnsZones に保存する構成では、同じ DNS サービスでも保存先の NC が違い、それぞれの NC の中の `CN=MicrosoftDNS` の下に置かれます。ゾーン（dnsZone）、名前（dnsNode）、レコード（`dnsRecord` 属性）の関係を読み、DNS の応答が古いときは、そのゾーンがどの NC にあり、その NC が複製されているかを調べます。

`WMIPolicy` は GPO の WMI フィルターの定義を置く場所で、認証の要求やアクセス制御を直接許可する規則ではありません。`RAS and IAS Servers Access Check` も、リモートアクセスのサービスがユーザーの属性を読めるかどうかに関係する、歴史的な経緯を持つ領域です。

`CN=System` には、ComPartitions、ComPartitionSets、FileLinks、Meetings、RpcServices、WinsockServices、IP Security などの保存先が並びます（[4.2.4節](#ch03-screen-verify-03-05-section)の[画面3-9](#ch03-screen-verify-03-05)にも現れます）。これらは、古いサービスの公開、リンクの追跡、会議、互換用の API などが使っていた場所で、過去の構成を読み解くための目印になります。Windows Server 2025 で新しい業務データを入れてよい汎用の領域という意味ではありません。[[1]](#ch03-ref-1)

`FileLinks`、`Meetings`、`ComPartitions`、`RpcServices`、`WinsockServices` のような古い機能のコンテナーには、ドメイン作成時に既定で作られるもの、旧バージョンから引き継いだもの、現在利用中のものが混在します。存在するだけでは現在使っている根拠にも過去に使った証拠にもならないため、整理や移行を検討するときは中身と利用状況を個別に調べます。削除する前には依存するサービスや製品の有無、バックアップ、サポート条件と回復要件を確かめたうえで判断し、名前が古いという理由だけで一括削除するのは避けます。

<a id="ch03-naming-contexts-0436105" name="ch03-naming-contexts-0436105"></a>

#### 2.4.6 アプリケーション NC の制約と参照ドメイン

アプリケーション NC は LDAP で読み書きでき、そのレプリカは同じフォレストの中で指定した DC に置けます。複製の範囲はフォレストの中に限られるので、別のフォレストへデータを配る手段にはなりません。アプリケーション NC を作ると構成 NC の `CN=Partitions` に crossRef が作られ、その作成には[ドメイン名前付けマスター](../GLOSSARY.md#term-domain-naming-master)が関わります。レプリカを追加・削除すると、crossRef に記録されたレプリカの一覧が変わります[[13]](#ch03-ref-13)[[27]](#ch03-ref-27)。作成を受け付けた DC は、要求者と同じ資格情報でドメイン名前付けマスターに接続します[[49]](#ch03-ref-49)。そのため、作成の要求は委任を許可したバインドで送ってください。アプリケーション NC には NetBIOS 名がなく[[49]](#ch03-ref-49)、crossRef の RDN は GUID の値になります（[画面3-29b](#ch03-screen-verify-03-15-b)）[[51]](#ch03-ref-51)。そのため、`CN=Partitions` の下でアプリケーション NC の crossRef を探すときは、名前ではなく `nCName` の値で探します[[50]](#ch03-ref-50)。

crossRef の `systemFlags` では、`0x1` は NC が AD DS の中にあること、`0x2` はその NC がドメインであることを表します[[54]](#ch03-ref-54)。Windows Server 2025 の DC で `CN=Partitions` の crossRef を読むと、DomainDnsZones と ForestDnsZones の crossRef は、どちらも CN が GUID の文字列で、`systemFlags` は `5`（`0x1` と `0x4`）でした。ドメイン NC の crossRef は `3`（`0x1` と `0x2`）、構成 NC とスキーマ NC の crossRef は `1` です。

アプリケーション NC を削除するには、その crossRef を削除します。削除が複製で各 DC に届くと、[Knowledge Consistency Checker](../GLOSSARY.md#term-kcc)（KCC）がその DC のレプリカを削除し、NC の頭の `domainDNS` オブジェクトと NC の中のオブジェクトは、tombstone を残さずに消えます。戻すには、そのレプリカを含むバックアップを復元し、crossRef を [Authoritative Restore](../GLOSSARY.md#term-authoritative-restore) するしかありません[[50]](#ch03-ref-50)。また、アプリケーション NC にも、その NC 用のインフラストラクチャマスターの役割があります（[第14章 2.6節](14-operations-masters.md#ch14-infrastructure-master)）[[41]](#ch03-ref-41)。

アプリケーション NC には、ユーザー、コンピューター、グループのようなセキュリティ主体を置けません[[27]](#ch03-ref-27)。そのため、アプリケーション NC を独立したドメインのように使い、そこに置いたアカウントで認証させることはできません。一方、アプリケーション NC のオブジェクトにもセキュリティ記述子があります。既定のセキュリティ記述子に含まれる Domain Admins のようなドメイン相対の SID を、どのドメインの SID として解釈するかを決めるのが、参照ドメインです。参照ドメインは、crossRef の `msDS-SDReferenceDomain` に記録されます。レプリカが複数のドメインの DC に置かれていても、アプリケーション NC が独自のドメイン SID を持つわけではなく、NC を作成した DC が属するドメインが、いつもその NC の参照ドメインになるとも限りません。[[1]](#ch03-ref-1)[[13]](#ch03-ref-13)

参照ドメインを明示しなかった場合の既定は次のように決まります。親が別のアプリケーション NC なら親の参照ドメイン、親がドメイン NC ならそのドメイン、親がなければフォレストのルートドメインです。この仕組みによって、独自のドメイン SID を持たない NC でも、ドメイン相対の既定の権限を解釈できます。実際のフォレストでどのドメインが参照ドメインになっているかは、DN の見た目からではなく、crossRef の値と実際の ACL を読んで確かめます（[4.9.4節](#ch03-diagnosis-505c632)）。

参照ドメインを明示しない場合に既定値がどう決まるのかを[図3-17](#figure-03-data-store-18)に示します。

<a id="figure-03-data-store-18" name="figure-03-data-store-18"></a>

![図3-17 参照ドメインの既定の決まり方](../images/03-data-store-18.png)

**図3-17**　参照ドメインの既定の決まり方

[図3-17](#figure-03-data-store-18)に整理したとおり、参照ドメインを指定しなかった場合は親の構成に応じて既定値が決まります。親が別のアプリケーション NC であればその親の参照ドメインを引き継ぎ、親がドメイン NC であればそのドメインが使われ、親が存在しない場合はフォレストのルートドメインが選ばれます。参照ドメインは `crossRef` オブジェクトに記録されますが、この規則は歴史的な公開設計に基づく既定の決まり方であるため、実運用では実際の `crossRef` の値と ACL を確認します。

複数のドメインの DC に同じ NC を置く場合、ACL にドメインローカルグループを使うと、利用者がどのドメインの DC に接続したかによって、[アクセストークン](../GLOSSARY.md#term-access-token)に含まれるグループが変わることがあります。ドメインローカルグループのメンバーシップは、そのドメインの中でアクセスするときに作られるトークンにしか入らないからです。そのため、レプリカのデータが一致していても、利用者の実効のアクセスが同じになるとは限りません。また、参照ドメインはドメイン相対の既定の SID を解釈するための値で、ローカルグループがどのドメインのものかの解釈には使えません。このため、アプリケーション NC のオブジェクトの ACL にはローカルグループを使わないよう勧められています[[40]](#ch03-ref-40)。権限を設計するときは、グローバルグループかユニバーサルグループを使い、利用者がどの DC に接続するかも合わせて考えます。

アプリケーション NC にオブジェクトを置けることと、ほかの NC のオブジェクトを DN で参照できることは別です。アプリケーション NC のオブジェクトは、同じ NC、構成 NC、スキーマ NC のオブジェクトと、ほかの NC の先頭のオブジェクトを DN で参照できます。ほかのアプリケーション NC とドメイン NC のオブジェクトは、先頭のオブジェクトを除いて参照できません。逆に、ドメイン NC、構成 NC、スキーマ NC のオブジェクトからも、アプリケーション NC のオブジェクト（先頭のオブジェクトを除く）は DN で参照できません。このほか、セキュリティ主体を置けないことと、NC をまたいでオブジェクトを移動できないことも制約です[[27]](#ch03-ref-27)。業務上のユーザーに関係する情報をアプリケーション NC に置く場合は、DN 参照の代わりに SID、GUID、外部の識別値などで関連づける設計を、サポートの条件と合わせて検討します。

DNS の動的更新のレコードをアプリケーション NC に置く場合は、だれが dnsNode オブジェクトを所有し、だれが後から変更・削除できるかが重要になります。大量の不正なレコード作成を抑えるクォータ（[3.4.1節](#ch03-quotas-and-operational-attributes-c0df492)）と、個々のレコードの ACL は別の制御であり、一方を設定しても他方の役割は果たしません。クォータは作れる数を制限するだけで、既存のレコードを書き換えられる人は ACL で決まります。また、レプリカを置く DC を絞ると複製の通信量は減りますが、そのデータを読める人が減るわけではないので、データの機密性は ACL で守る必要があります。

実機で確かめる：[4.2.7 アプリケーション NC の作成・crossRef・オブジェクト制約・レプリカ追加と削除を確認する](#ch03-observe-appnc-lifecycle)

<a id="ch03-naming-contexts-43b70f1" name="ch03-naming-contexts-43b70f1"></a>

#### 2.4.7 アプリケーション NC の変更通知の間隔

アプリケーション NC（およびドメイン NC）のサイト内の変更通知の間隔は、crossRef の `msDS-Replication-Notify-First-DSA-Delay` と `msDS-Replication-Notify-Subsequent-DSA-Delay` で NC ごとに設定できます（既定では crossRef 属性もレジストリも未設定です）[[22]](#ch03-ref-22)。前者は、元の更新が起きてから最初の複製相手に通知するまでの遅延、後者は、2番目以降の相手に順に通知する間隔であり、どちらも、変更がすべての DC に届くまでの最大の時間ではありません。

crossRef の値はその NC を持つすべての DC に作用し、各 DC のレジストリに設定した値はその DC が持つすべての NC に作用します。レジストリの値が設定されていれば crossRef の値より優先されます[[22]](#ch03-ref-22)。したがって、構成 NC の crossRef だけを変更しても、レジストリに値を設定した DC があれば、すべての DC が同じ間隔になるとは限りません。

サイト内の変更通知の間隔は、既定では最初の複製相手までが15秒、2番目以降の相手へは3秒ごとです[[22]](#ch03-ref-22)。ただし、これらはいずれも通知を出す間隔であり、変更がすべての DC に届くまでの時間ではありません。サイト間の複製は、既定では通知ではなく、[サイトリンク](../GLOSSARY.md#term-site-link)のスケジュール、コスト、接続に従います（サイトリンクの `options` 属性に `1` を設定すると、サイト間でも変更通知を使えます。[第12章 2.3節](12-replication-topology.md#ch12-site-links)）。どちらの場合も、通知の間隔を短くしても、WAN の複製が許されていない時間帯の問題や、利用できない複製元の問題は解決しません。[[22]](#ch03-ref-22)

頻繁に変わる短命なデータを持つ NC のレプリカを増やすと、変更のたびの通知と複製の負荷も増えます。アプリケーション NC はレプリカを広く配ることもできますが、実際に共有が必要な範囲と、許容できる遅れに合う最小の DC の集合に置くことを考えます。また、DC を GC にしても、アプリケーション NC がフォレスト全体に自動で配られるわけではありません（[2.4.1節](#ch03-naming-contexts-2e9520c)）。

さらに詳しく：[3.2 削除、リンク、ファントム](#ch03-deletion-and-links)

実機で確かめる：[4.2 NC の一覧とその配下のオブジェクトを確認する](#ch03-observe-naming-contexts)

<a id="ch03-indexes-and-search" name="ch03-indexes-and-search"></a>

### 2.5 インデックスと検索

表と列の上には、検索を速くするためのインデックスがあります。LDAP の Search は、インデックスで候補を絞り、残りの条件とアクセス権を確かめてから結果を返します。この段階が分かれているため、検索が遅い原因（インデックスが使われず候補が多い）と、結果が欠ける原因（フィルター条件やアクセス権で除外される）は別の問題として切り分けられます（検索の制御と管理制限は[第17章 3.3節](17-directory-search.md#ch17-query-limits)で詳しく扱います）。

<a id="ch03-indexes-and-search-41233e4" name="ch03-indexes-and-search-41233e4"></a>

#### 2.5.1 主インデックス、副インデックス、検索の段階

ESE の表には、主インデックスと副インデックスがあります。主インデックスはレコードの並び順そのものを決めるインデックスで、値の重複を許しません（clustered かつ unique）。副インデックスは、別の順序で並べたキーから、主インデックスのレコードをたどるための情報を持ちます。主インデックスを定義しない ESE の表では、追加した順に並ぶ sequential index が使われます。これはエンジンの一般的なモデルであり、LDAP のクライアントが NTDS の主キーを指定できるという意味ではありません。[[17]](#ch03-ref-17)

属性値のインデックスは、検索の候補になるレコードを絞るために使われます。副インデックスは、ある属性の値から候補のオブジェクトを見つけるための情報を持ちますが、レコードのすべての属性を別に写して持っているわけではありません。複数の条件を持つ LDAP フィルターでは、DSA はまずインデックスを使って候補を集め、その後で候補の1つ1つについて実際の値を読み、フィルターの残りの条件、ACL、返す属性を確かめます。そのため、インデックスがあることと、検索が効率よく、漏れなく結果を返すことは別です。検索で返ったオブジェクトが少なくても、評価したオブジェクトが少なかったとは限らず、インデックスが使われずに多数のオブジェクトを調べて数件だけを返す検索は、結果が小さくても DC の負荷は大きいです（[2.5.4節](#ch03-indexes-and-search-891e852)）。1回の検索が結果になるまでの各段階は次の表のとおりです。

| 検索の段階 | 利用する情報 | 仕事 |
|---|---|---|
| 構文解析 | LDAP フィルター、SearchBase、スコープ | 属性名・条件の意味を解決 |
| 候補選択 | 属性インデックス、objectCategory、親範囲など | 必要な実体候補を絞る |
| レコードアクセス | 主レコードと必要な値 | 候補の実値を取得 |
| 条件評価 | AND/OR/substring など | 完全な検索条件に一致するか |
| 認可評価 | 主体、SD、属性権限 | 一致・返却に必要なアクセスを確認 |
| 結果構成 | 要求属性、制限、制御 | エントリと状態・cookie などを返す |

検索要求が結果として返るまでの各段階を[図3-18](#figure-03-data-store-22)に示します。

<a id="figure-03-data-store-22" name="figure-03-data-store-22"></a>

![図3-18 検索が結果になるまでの段階](../images/03-data-store-22.png)

**図3-18**　検索が結果になるまでの段階

[図3-18](#figure-03-data-store-22)のように、検索は構文解析から始まり、インデックスによる候補の選択とレコードの読み出しを経て、残りの条件の評価、権限の確認、結果の組み立てという順で進みます。DSA はまずインデックスで候補を絞り込み、該当レコードの実際の値を読んでから残りの条件と ACL を検証します。したがって、インデックスが使われない条件では膨大な候補がレコードの読み出しと評価・権限確認へ流れ込むため、最終的に返る件数が少なくても DC に大きな負荷がかかります（2.5.4節）。

ESE の B+ ツリーでの並び順、DN の辞書順、管理ツールでの並び順、LDAP のサーバー側の並べ替え（ソート）の結果は、それぞれ別の順序です。クライアントが特定の順序で結果を受け取りたい場合は、サーバー側ソートの制御を使うか、受け取ってから並べ替えます。どちらの場合も、比較の規則と負荷を考える必要があります。また、多値属性の値の並び順も保証されていません。

<a id="ch03-indexes-and-search-cabc766" name="ch03-indexes-and-search-cabc766"></a>

#### 2.5.2 属性のインデックスの作成と費用

スキーマで属性の `searchFlags` にインデックスのビットを立てると、各 DC がそれぞれ自分のデータベースにインデックスを作り、ビットを外すとインデックスを捨てます。複製されるのは属性の定義とデータであって、インデックスそのものは複製されません。インデックスの追加で検索が速くなることはありますが、その代わりに、書き込みのたびのインデックスの更新、DB の空間、構築するときのディスク I/O と一時的な空間が増えます。

よく使うインデックスとデータがメモリーのキャッシュに収まっていれば、ディスクからの読み取りは減ります。しかし、DC を GC にしてほかのドメインの部分レプリカが加わったり、新しい属性にインデックスを追加したりすると、メモリーの量が同じでも、キャッシュに収まる割合は下がります。また、DB のサイズが増えたという事実だけでは、CPU、メモリー、ディスクの待ち、複製のどれが性能を制限しているのかは分かりません。性能を調べるときは、それぞれの指標を別に見る必要があります。

<a id="ch03-indexes-and-search-f101939" name="ch03-indexes-and-search-f101939"></a>

#### 2.5.3 検索結果が不完全になる条件

検索の結果が空になる、または一部しか返らない理由には、対象オブジェクトの不在、スコープ外への配置、属性値の未設定、読み取り権限の不足、処理の未完了があります。たとえば、GC の部分レプリカが保持するのは、GC に複製される属性の集合である[部分属性セット](../GLOSSARY.md#term-pas)（PAS）に含まれる属性だけであり、RODC には複製対象外の秘密属性があり、削除済みのオブジェクトは通常の検索から除外されます。したがって、結果が空であっても DB 層のデータ欠損とは限りません。結果が完全であるための条件と確認先は次のとおりです。

| 完全性の条件 | 確認するところ |
|---|---|
| 正しい NC と SearchBase | rootDSE、crossRef、対象 DN の所在 |
| 正しいレプリカ種類 | 完全／部分／RODC、GC ポート |
| 正しいフィルターと属性 | 構文、PAS、リンク、インデックス、要求属性 |
| 十分な権限 | バインド主体、SD、confidential/property set |
| 全結果の完了 | result code、page、range、リフェラル、timeout |

たとえば、GC（TCP 3268）への検索で、部分属性セットに含まれない属性を条件にすると、検索が遅くなるのではなく、一致するはずのオブジェクトが返らないという、結果の不完全さが生じます（[第15章 2.3節](15-global-catalog.md#ch15-gc-search)）。

Search がサイズの制限に達した場合も、返ったエントリは条件に一致する全件とは限りません。タイムアウト、たどらなかったリフェラル、ACL で見えないオブジェクト、ページングの途中での中断も、それぞれ別の理由で結果を不完全にします。そのため、アプリケーションは返ったエントリの数だけでなく、最後に返る結果の状態（結果コード）を確かめる必要があります。

<a id="ch03-indexes-and-search-891e852" name="ch03-indexes-and-search-891e852"></a>

#### 2.5.4 コストの高い検索とイベント 1644

返ったのが10件でも、DC が数十万のオブジェクトを調べている検索はあり得ます。そのため、検索の性能は、返った件数だけでなく、調べたオブジェクトの数、処理にかかった時間、呼び出しの頻度を合わせて確認します。広い範囲の subtree 検索、インデックスが使われない中間一致、全属性の要求、巨大な多値の読み出し、多くのオブジェクトに一致する選択性の低いフィルターは、それぞれ別の理由で重くなります。たとえば、スキーマに定義されたすべての属性を毎回要求すると、返すデータが増え、DC の負荷も増えるので、検索では必要な属性だけを要求します。遅い検索を調べるときは、検索のベース DN、スコープ、フィルター、要求した属性、サイズと時間の制限、ページングの有無、接続先のサーバーとポートを記録しておくと、どれが原因かを絞り込めます。

イベント 1644 は、コストが高い、効率の悪い、時間のかかる LDAP の検索を見つけるための記録です。イベントに記録されるフィルター、検索のベース DN、クライアント、調べたエントリの数と返したエントリの数、検索にかかった時間などを使って分析します。このイベントを記録させるには `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` の `15 Field Engineering`（`Field Engineering`）を `5` に設定し、収集が終わったら既定の `0` に戻します。しきい値は `NTDS\Parameters` の `Search Time Threshold (msecs)`（既定 30,000ミリ秒）、`Expensive Search Results Threshold`（既定 10,000）、`Inefficient Search Results Threshold`（既定 1,000）です（手順は[第69章 3.2節](69-performance-resource-consumption.md#ch69-ldap-event-1644)）。DC の負荷とログ量が増えるため、収集する期間と戻す手順を先に決めてから実施します[[20]](#ch03-ref-20)。観測された検索の型ごとに、DC 側とクライアント側で考えられる原因は、次の表のとおりです。

| 観測した型 | DSA/ESE 側の候補 | クライアント側の候補 |
|---|---|---|
| 少数返却・大量訪問 | 低選択性、インデックス不足、広い SearchBase | 不適切フィルター、必要以上の範囲 |
| 一回は速いが多数 | 累積 CPU/[ATQ](../GLOSSARY.md#term-atq)（非同期スレッドキュー）負荷 | ポーリング頻度、キャッシュなし |
| ディスク読み取り増大 | キャッシュに収まらないワーキングセット | 巨大な結果、全属性取得 |
| 大きい多値返却 | Long Value/リンク処理 | range/paging の扱い |
| 元更新時だけ遅い | インデックス・SD・ログ・バージョンストア | 大量一括更新 |
| WAN だけ遅い | サーバー時間と通信時間を分ける | サイト選択、固定遠隔 DC |

表の ATQ（Asynchronous Thread Queue）は、DC が要求の処理に使うスレッドのプールです。このプールの枯渇は、多すぎる検索や効率の悪い検索と並んで、LDAP の応答が遅くなる原因に挙げられています[[20]](#ch03-ref-20)。

GC 全体への検索、ドメインの検索、スキーマの一覧、構成 NC のサービスの列挙は、それぞれ対象の NC も件数も異なるため、対象ごとの条件で評価する必要があります。特定のフィルターが重い場合も、インデックスの追加だけでなく、検索のベース DN、返す属性、呼び出しの頻度、ページング、アプリケーションが本当に必要な情報を見直すほうが効果的なことがあります。また、クエリオプティマイザーの挙動は OS バージョンごとに改善されているため、古い資料の制限を現行環境にそのまま当てはめるのは避けます。

さらに詳しく：[3.1 データベースの表、列、ページ](#ch03-tables-and-pages)、[第17章「Active Directory 検索の仕組み」](17-directory-search.md#ch17-overview)

<a id="ch03-transactions" name="ch03-transactions"></a>

### 2.6 書き込みとトランザクション

変更の要求は、DSA の検査を通ったあと、ESE のトランザクションとして1台の DC のデータベースに書き込まれます。ESE が保証する原子性は、1台の DC の1回の LDAP 操作の中に限られます。

<a id="ch03-transactions-14fe979" name="ch03-transactions-14fe979"></a>

#### 2.6.1 1回の書き込みが処理される順序

1回の書き込みは、概念的には次の順序で処理されます。

1. クライアントが LDAP で更新を要求します。
2. DSA が対象 NC、対象オブジェクト、操作主体を確認し、ACL・スキーマ・システム制約を評価してデータベース層へ渡します。
3. データベース層が対象の値・リンク・メタデータの変更を組み立てて ESE へ引き継ぎます。
4. ESE がトランザクション内で変更をログへ記録してコミットし、永続性を確立して確定を DSA へ返します。
5. DSA がローカル操作の結果をクライアントへ返します。
6. 変更は、通常の複製で他 DC へ配送されます。

手順 2 で確かめる制約には、権限とスキーマのほかに、セキュリティ主体を作るときの RID や、所有者ごとのクォータ（[3.4.1節](#ch03-quotas-and-operational-attributes-c0df492)）があります。手順 4 でコミットした時点で、変更はその DC の上では確定しますが、ほかの DC に届くのは手順 6 の複製の後です。

この書き込みの順序を、クライアント、DSA、データベース層と ESE の役割ごとに[図3-19](#figure-03-data-store-23)に示します。

<a id="figure-03-data-store-23" name="figure-03-data-store-23"></a>

![図3-19 1回の書き込みが処理される順序](../images/03-data-store-23.png)

**図3-19**　1回の書き込みが処理される順序

[図3-19](#figure-03-data-store-23)が示すように、クライアントが LDAP で更新を送ると、DSA が確認と評価を済ませたうえでデータベース層へ渡し、データベース層が変更を組み立てて ESE へ引き継ぎます。ESE がログに記録してコミットを完了させた後、DSA はクライアントへ成功の応答を返します。ほかの DC への変更の配送はクライアントへの応答とは切り離されており、複製処理が後から同期します。

原子性（すべての変更が成功するか、すべてが行われないか）が保証される範囲は、1回の LDAP 操作の中だけです。1回の Modify に含めた複数の属性の変更は、まとめて成功するか、まとめて失敗します。しかし、アプリケーションが続けて発行する複数の LDAP 操作は、それぞれ別のトランザクションになります（[2.6.5節](#ch03-transactions-7882a3d)）。

実機で確かめる：[4.3.2 1回の Modify の原子性と単一値属性への追加拒否を確認する](#ch03-observe-modify-atomicity)

<a id="ch03-transactions-ed1abb7" name="ch03-transactions-ed1abb7"></a>

#### 2.6.2 Modify による値の変更

LDAP の Modify には、値を変更するしかたが3つあります。`add` は値の集合に指定した値を加え、`delete` は指定した値、または属性そのものを取り除き、`replace` は値の集合全体を置き換えます。ただし、単一値か多値か、リンクかどうか、system-only か、パスワードのような特別な属性かによって、使える操作と制約が違います。通常の文字列の属性の例を、そのまま秘密の属性に当てはめることはできません。次の表は、説明のための例で、それぞれの操作の結果を示したものです。

| 例示の操作 | 入力前の値 | 指定 | 概念上の結果 |
|---|---|---|---|
| multi add | {A,B} | C 追加 | {A,B,C}。順序保証はない |
| multi delete | {A,B,C} | B 除去 | {A,C} |
| multi replace | {A,B,C} | {D,E} | 旧集合を D,E へ。別クライアント更新の上書きに注意 |
| 属性 delete | 値あり | 属性全体除去 | スキーマで許される任意属性などの条件 |
| single add | 値あり | 第二値 | single-valued 制約により拒否の可能性 |
| linked add/delete | 個別参照 | 対象 GUID/DN など | 値のリンク状態と複製メタデータが関係 |

1回の Modify に含めた変更はまとめて成功するか失敗しますが、別々の Modify を続けて送った場合は、その間にほかの更新が入り得ます（[2.6.1節](#ch03-transactions-14fe979)）。アプリケーションが古い一覧を読み、それを書き換えて replace で保存すると、その間にほかのセッションが加えた値を消してしまうことがあります。DB の snapshot isolation（[2.6.3節](#ch03-transactions-8f873d1)）は1回のトランザクションの中で働くもので、アプリケーションが外部で行う「読んで、変えて、書く」の一連の処理を守るものではなく、まして複数の DC にまたがって守るものでもありません。

古い一覧を読んだクライアントが replace で書き戻したときに別のクライアントの更新が消える流れを[図3-20](#figure-03-data-store-24)でたどります。

<a id="figure-03-data-store-24" name="figure-03-data-store-24"></a>

![図3-20 replace が別のクライアントの値を消す流れ](../images/03-data-store-24.png)

**図3-20**　replace が別のクライアントの値を消す流れ

[図3-20](#figure-03-data-store-24)のように、まずクライアント X が多値属性の一覧 `{A,B}` を読み取り、その直後にクライアント Y が値 `C` を add で追加して DC 側が `{A,B,C}` になったとします。X の手元にある一覧は `{A,B}` のままなので、X が `D` を足した `{A,B,D}` を replace で書き戻すと、DC 上の値の集合は `{A,B,D}` へ上書きされ、Y が追加した `C` が失われます。[4.3.1節](#ch03-screen-verify-03-13-section)の[画面3-13](#ch03-screen-verify-03-13)はこの流れを PowerShell で再現した結果です。

属性によっては、書き込んだ値と読み出したときの表記が変わったり、値の正規化や比較の規則が適用されたりします。人が入力した文字列をバイト単位で同じに保つことは、すべての属性で約束されているわけではありません。そのため、スキーマの構文、アプリケーションの業務上の規則、LDAP での比較のしかたは、それぞれ分けて確かめる必要があります。

実機で確かめる：[4.3.1 古い一覧からの replace が、その間に加えた値を消す](#ch03-screen-verify-03-13-section)

<a id="ch03-transactions-8f873d1" name="ch03-transactions-8f873d1"></a>

#### 2.6.3 ESE のトランザクションと snapshot isolation

ESE のトランザクションは、atomic（一部だけが反映されることはない）、consistent（整合した状態から整合した状態へ移る）、isolated（実行中の変更はほかのトランザクションから見えない）、durable（コミットした変更は障害の後も失われない）の4つの性質（ACID）を提供します。ただし、consistent が保証する整合の範囲は、DB エンジンが理解できる単純な制約（一意のインデックスで値が重複しないことなど）に限られます。スキーマ、ACL、[信頼関係](../GLOSSARY.md#term-ad-trust)のような AD の意味の上での整合は DSA が維持するもので、ESE はそれらを解釈しません。[[2]](#ch03-ref-2)[[4]](#ch03-ref-4)

ESE は snapshot isolation を使うので、トランザクションは開始した時点の整合したデータを読み続けます。読み取り側が、ほかのセッションの書きかけの更新を見ることはありません。2つのトランザクションが同じレコードを更新しようとした場合、後から来た側が待たされて自動的に解決されるとは限りません。ESE では最初に更新した側が優先され、後の側には書き込みの競合（`JET_errWriteConflict`）がエラーとしてすぐに返り、ESE を呼び出すセッション（AD DS では DSA 内の処理）がトランザクションを中断してやり直します[[4]](#ch03-ref-4)。これは1台の DB の中での競合であり、別々の DC で同じ属性が変更されたときに、複製でどちらの値を残すかを属性のバージョンや時刻で決める AD の競合解決の規則（[第11章 2.5節](11-replication-model.md#ch11-conflict)）とは、層が違います。

ESE の API には、トランザクションのパラメーターや入れ子の上限（7段）などがありますが、これは LDAP で複数の要求をまとめて原子的に実行する機能ではありません。NTDS の内部のセッションと、一般の ESE アプリケーションの設計例は、共通のエンジンを理解するために使うもので、外部の LDAP クライアントに約束された動作として広げて読むことはできません。[[4]](#ch03-ref-4)

<a id="ch03-transactions-b4b5c30" name="ch03-transactions-b4b5c30"></a>

#### 2.6.4 バージョンストア

複数のトランザクションにそれぞれの時点のデータを見せるため、ESE は変更前のレコードの状態などを一時的に保持します。この領域がバージョンストア（version store）です。短いトランザクションが次々に終われば、古い状態はすぐに解放できます。一方、長い間終わらないトランザクションがあると、その開始より後に行われた更新の古い状態を保持し続けなければならず、バージョンストアの領域を使い続けます。大量の削除や連続する更新も、現在のレコードの大きさ以上の一時的な領域を必要とします。[[21]](#ch03-ref-21)

T1 と T2 の2つのトランザクションを例に、バージョンストアが何を保持しているかを[図3-21](#figure-03-data-store-25)に示します。

<a id="figure-03-data-store-25" name="figure-03-data-store-25"></a>

![図3-21 スナップショットとバージョンストア](../images/03-data-store-25.png)

**図3-21**　スナップショットとバージョンストア

[図3-21](#figure-03-data-store-25)から分かるとおり、トランザクション T2 がレコード R を更新すると、更新前の状態がバージョンストアに保持されます。T2 より先に開始していたトランザクション T1 は、更新後の値ではなく、バージョンストアに残った更新前の状態を読み取ります。この古い状態は T1 が完了するまで解放できないため、長時間のトランザクションがあるとバージョンストアが圧迫され、ディスクに十分な空きがあっても新しい更新が失敗する原因になります。また、同じレコードを同時に更新しようとする2つのトランザクションでは、先に更新した側が優先され、後から来た ESE セッション（AD DS では DSA 内の処理）には書き込みの競合エラーが返ります。

終わらない長いトランザクション、大きな更新、並行する多数の更新が重なると、バージョンストアが不足し、新しい変更が失敗することがあります。バージョンストアはディスクの空きとは別の領域なので、ディスクに空きがあっても不足は起こり得ます。症状ごとに、関係するリソースと、続いて確かめる点は次の表のとおりです。

| 観測 | 関係するリソース | 次に分ける問い |
|---|---|---|
| 読取りが長い | スナップショットの保持 | 大きい search、処理の停滞、制限 |
| 大量更新と同時に書込失敗 | バージョンストアなど | 空きディスク以外のリソースが不足か |
| 書き込み競合 | 同じ行の競合 | ローカル同時書き込みか、別 DC との複製競合か |
| DB 成長 | 古い値・空間回収・インデックス | どのリソースがいつ解放されるか |
| CPU 集中 | 変更と後処理 | スキーマ、SD、削除、リンク、インデックスのどれか |

バージョンストアに使えるメモリーの大きさは、OS の版で決まり方が違います[[46]](#ch03-ref-46)。

| 項目 | Windows Server 2019 より前（2016 を含む） | Windows Server 2019 |
|---|---|---|
| バージョンストアの大きさ | 64 ビットで最大約 400MB（CPU の数による） | NTDS の起動時に物理メモリーの10%（最小 400MB、最大 4GB） |

使用中の量は、パフォーマンスカウンター `\Database(lsass)\Version buckets allocated` で読めます。Windows Server 2025 の DC で、大きな更新をしていない平常時に読むと、物理メモリー 4GB の DC で `1`〜`2`、2GB の DC で `2` でした。

バージョンストアを使い果たしたことは、イベント 623 で記録されます。起きやすいのは、リンクの多いオブジェクト（メンバーの多いグループや、多くのユーザーのパスワードを保持した RODC のコンピューターアカウントなど）を削除したときです。リンクの削除は既定で 10,000件ずつ進みますが、リンク先のオブジェクトをほかの処理が更新していると待たされ、削除のトランザクションが終わるまでバージョンストアが解放されません。このとき、複製の遅延（イベント 2094）、書き込みの競合（イベント 1083、1955）、複製エラー 8409 が合わせて現れることがあります。一度に削除するリンクの数は、`HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` の DWORD 値 `Links process batch size`（100〜10000）で小さくできます[[47]](#ch03-ref-47)。

[Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin) が有効なフォレストでは、この問題は削除の直後ではなく、削除済みオブジェクトの寿命（60〜180 日）が過ぎてリサイクル済みの状態に移るときに現れることがあります[[47]](#ch03-ref-47)。

LDAP の利用者が ESE のセッションやバージョンストアを直接操作することはできません。トランザクションのリソースの不足を調べるときは、LDAP の時間制限への到達、ディレクトリサービスと ESENT のイベント、メモリーと I/O の状況、大量処理を行った時刻を、時系列で照らし合わせます。ESE の API の資料にあるパラメーターは、NTDS の調整項目として公開されたものではないので、それを根拠に独自に設定を変えてはいけません（[3.6.3節](#ch03-version-effects-115821c)）。

<a id="ch03-transactions-7882a3d" name="ch03-transactions-7882a3d"></a>

#### 2.6.5 DSA、ESE、複製とアプリケーションの境界

データストアには、性質の違う「ひとまとまり」の境界があります。ESE のトランザクションは、1台の DB の中で一貫して行われる更新の単位です。LDAP の1回の操作は、認可、スキーマ、リンクの処理を伴う DSA への要求です。複製は、元の DC での更新と、受け取る DC での適用を、別々の時点に行います。フォレスト全体で共通の DB のセッションがあるわけではありません。アプリケーションの一連の処理と GPO の編集も、別の境界です。それぞれの境界で成功したときに何が分かり、何が分からないかは、次の表のとおりです。[[1]](#ch03-ref-1)[[4]](#ch03-ref-4)

| 境界 | 成功した時に分かること | 分からないこと |
|---|---|---|
| ESE の commit | そのインスタンスの変更が規定の永続条件を満たす | 全 DC が受信したか |
| LDAP Modify 結果 | 対象 DC がその要求を受理した | 続く別 LDAP 要求、外部 DB も成功したか |
| 一 NC の受信複製 | そのパートナーの必要変更を適用できた | 他 NC・他 GC・SYSVOL まで全部最新か |
| アプリの一連処理 | アプリが選んだ複数操作の結果 | 分散 DB 全体の原子性 |
| GPO の編集 | AD 側・ファイル側の変更を管理 | 全クライアントが同時に適用したか |

たとえば、アプリケーションがユーザーを作り、パスワードを設定し、グループに加え、外部の業務 DB（人事 DB など）に登録する場合、これらは別々の境界で行われます。通常の LDAP 操作は要求単位で処理されるため、複数の要求や外部 DB にまたがる一括コミットは提供されません。ローカルの ESE が ACID を満たす範囲も個々のトランザクション内に限られるため、途中で失敗すると「ユーザーは作られたがグループには入っていない」といった中間状態が残り得ます。そのため、アプリケーションの側で途中失敗時の状態を管理し、後始末や再実行を行う仕組みを設計する必要があります。

この4つの処理が途中で止まったときにどのような中間状態が残るのかを[図3-22](#figure-03-data-store-26)に示します。

<a id="figure-03-data-store-26" name="figure-03-data-store-26"></a>

![図3-22 途中で失敗したアプリケーションの処理](../images/03-data-store-26.png)

**図3-22**　途中で失敗したアプリケーションの処理

[図3-22](#figure-03-data-store-26)のように、アプリケーションが続けて発行する4つの処理のうち、最初の2つが DC でコミットされたあとに3つ目のグループ追加が失敗すると、4つ目の外部 DB への登録は実行されません。すでにコミットされた2つの操作は確定したまま残るため、「ユーザーは作られたがグループには入っていない」という中間状態が生じます。こうした中間状態の管理や後始末、再実行の仕組みはアプリケーション側で設計する必要があります。

追加・削除・変更などのディレクトリ操作を1つの単位として扱う LDAP トランザクションでは、1 トランザクションあたりの操作数を 5,000 以下にとどめることが推奨されています。5,000 を超えるとリソースの上限やタイムアウトに当たり、トランザクション内の操作全体がロールバックされて変更がすべて失われるおそれがあるためです[[39]](#ch03-ref-39)。本章では、この単位を、1回の LDAP 要求の中で1つの単位として確定する変更の集まりとして読みます。複数の要求をまたぐ一括コミットはありません（[2.6.5節](#ch03-transactions-7882a3d)）。ただし、推奨の資料はこの単位と1回の要求との対応を明記していません。

クライアントが応答を受け取れずにタイムアウトしたときは、サーバー側で変更が実行されなかったのか、コミットした後に応答だけが失われたのかが、クライアントからは分かりません（[2.7.3節](#ch03-log-and-checkpoint-e359034)の例）。後者の場合にそのまま再試行すると、同じ名前のオブジェクトを二重に作ろうとして失敗したり、多値属性に同じ値を重ねて追加しようとしてエラーになったりします。確かめずに最初からすべての操作を繰り返せば、RID の消費、二重の登録、グループの重複した更新、監査記録の混乱も増えます。そのため、再試行の前に、同じ DC に対して、作ろうとしたオブジェクトを識別子で照会し、どの段階まで成立したかを確かめます（別の DC には、まだ複製が届いていないことがあります）。何度実行しても同じ結果になる形の操作と、結果を照合する手順を、あらかじめ設計しておきます。

さらに詳しく：[3.5 バックアップと復元](#ch03-backup-and-restore)

実機で確かめる：[4.3 属性値の書き換えを確認する](#ch03-observe-transactions)

<a id="ch03-log-and-checkpoint" name="ch03-log-and-checkpoint"></a>

### 2.7 ログ、チェックポイント、クラッシュ回復

コミットした変更が障害の後も失われないのは、ESE が変更を DB ファイル本体より先にトランザクションログへ書き出すためです。ログとチェックポイントの位置関係と、データベースフォルダー内の各ファイルの役割が、異常終了後の自動回復を支えています。

<a id="ch03-log-and-checkpoint-da41aa9" name="ch03-log-and-checkpoint-da41aa9"></a>

#### 2.7.1 write-ahead log とコミット

ESE は変更をログに書いてから DB に反映するため、コミットの確定、ページの書き出し、障害後の回復は別々の段階として進みます（[図3-23](#figure-03-data-store-02)）。

<a id="figure-03-data-store-02" name="figure-03-data-store-02"></a>

![図3-23 コミット、フラッシュ、クラッシュ回復](../images/03-data-store-02.png)

**図3-23**　コミット、フラッシュ、クラッシュ回復

[図3-23](#figure-03-data-store-02)に整理したとおり、メモリー上で変更されたページは、まずトランザクションログへ永続化され、後から `ntds.dit` へ書き出されます（フラッシュされます）。ログが記憶媒体へ書き込まれた時点でコミットは確定しますが、これはその DC 単位の永続性であり、全 DC の同期とは別です。ページの書き出しが進むとチェックポイントが前方へ進み、クラッシュ後の起動時に再生が必要となるログの範囲が決まります（[2.7.2節](#ch03-log-and-checkpoint-203d8d0)）。ログの再生で回復できるのは「コミット済みの変更がまだ DB ファイルへ書き出されていない状態」であり、物理的な破損までログだけで修復できるわけではありません。

ESE は、DB への操作をまずログに記録します（write-ahead log）。コミットした変更を含むページがまだ `ntds.dit` に書かれていなくても、そのログがディスクに永続化されていれば、障害の後にログを再生して整合した状態に戻せます。一方、通常の運転中は、メモリーの上で変更したページを後から DB に書き出すので、毎回ログを読み返してファイルを更新しているわけではありません。ログを読み返すのは、主に障害の後の回復のときです。[[5]](#ch03-ref-5)

ログは、変更を DB ファイルより先に永続化するための記録です。ここで、メモリーのログバッファーに記録したことと、安定したメディアに書き込んだことは同じではありません。コミットが durable になるのは、ログがメディアに書き込まれたときです。ESE には、性能のためにコミットの永続性を省く一般的なオプションがありますが、通常の AD の操作の耐久性を独自に緩める手段として使うものではありません。[[4]](#ch03-ref-4)[[18]](#ch03-ref-18)

複数の変更が、同じログの書き込みと同期をまとめて共有することで、効率を上げることがあります。変更したページは後から書き出され、ログは回復に必要な範囲を保持します。

<a id="ch03-log-and-checkpoint-203d8d0" name="ch03-log-and-checkpoint-203d8d0"></a>

#### 2.7.2 チェックポイント

チェックポイントは、その位置より前のログに記録された操作が、すべて DB ファイルに反映済みであることを示す位置です。チェックポイントより後の操作については、反映済みのものと未反映のものが混ざり得ます。性能のために、ページを DB に書き出す順序は、ログの順序と一致しないことがあるからです。

したがって、チェックポイントは「最後にコミットしたトランザクションの番号」ではありません。コミットはログへの記録で決まり、チェックポイントは DB へのページの書き出しに従って進みます。クラッシュの後の回復に必要なのは、チェックポイントより後のログです。更新が進んでページが書き出されると、チェックポイントも前へ進み、それより古いログはクラッシュ回復には要らなくなります。どのログが要らないかはチェックポイントとの関係で決まるので、ファイル名の新旧や更新時刻だけを見てログを削除すると、回復に必要なログを失うことがあります。

トランザクションログの列がチェックポイントによってどう区切られるのかを[図3-24](#figure-03-data-store-27)に示します。

<a id="figure-03-data-store-27" name="figure-03-data-store-27"></a>

![図3-24 チェックポイントが分けるログの列](../images/03-data-store-27.png)

**図3-24**　チェックポイントが分けるログの列

[図3-24](#figure-03-data-store-27)のように、チェックポイントより古いログに記録された操作はすべて DB へ反映済みなので、クラッシュ回復で再生する必要はありません。一方、チェックポイントから現在の `edb.log` までの範囲には DB へ反映済みの操作と未反映の操作が混在しており、クラッシュ回復ではこの範囲を再生します。チェックポイントはコミット位置ではなくページの書き出し状況に応じて進むため、ファイルの新旧だけを見てログを手動削除すると、回復に必要なログを失う危険があります。

チェックポイントの後のログには、DB に反映済みの操作と未反映の操作が混ざり、まだ終わっていないトランザクションがあれば、コミット済みの操作と未完了の操作も、同じ一連のログに入っています。操作の状態ごとの、ログと DB のページの状態、障害後の挙動は次の表のとおりです[[5]](#ch03-ref-5)。

| 操作の状態 | ログ | DB ページ | 障害後の意味 |
|---|---|---|---|
| 変更未完了 | 必要な記録がある場合 | 更新途中があり得る | commit されていない処理を戻す |
| commit 済み・未フラッシュ | 永続記録が必要 | 未反映部分がある | 必要ログから再現する |
| commit 済み・フラッシュ済み | 記録が残る場合 | 反映済み | 重複なく整合を保って回復する |
| checkpoint 前 | 反映済みの範囲 | 必要な変更が反映済み | 古いログの保持判断に関係 |
| checkpoint 後 | 必要範囲 | 一部反映済みかもしれない | 一律に全部未反映と考えない |

checkpoint depth は、チェックポイントが最新のログからどれだけ遅れてよいかを決める値で、DB へのページの書き出しをどれだけ積極的に進めるか、障害の後に再生するログの量をどれだけ抑えるかに関係します。小さくすれば再生する量は減りますが、ページを頻繁に書き出すことになり、ディスクへの書き込みや読み取りが増えることがあるので、小さいほど性能が良いわけではありません。ESE の一般的なパラメーターの説明と、NTDS が実際に使っている設定は別のものです。[[19]](#ch03-ref-19)

ログの I/O と DB ページの I/O は性質が異なります。ログは順番に書き足す連続書き込みであるのに対し、DB のページはあちこちの位置がランダムに書き換わるためです。ログ、DB のページ、インデックス、一時 DB、バックアップが同じストレージを共有すると、互いの I/O 待ちが発生し得ます。ログの書き込みだけを速くしても、DB ページの書き出しが追いつかなければチェックポイントは進まないので、両者は別の問題として切り分けます。

<a id="ch03-log-and-checkpoint-e359034" name="ch03-log-and-checkpoint-e359034"></a>

#### 2.7.3 コミット済みの変更と未コミットの変更の回復の例

ESE のクラッシュ回復では、コミット済みの変更を再現し、未コミットの変更を取り消します（以下は動作の考え方を示す概念例であり、実際の NTDS のバイナリーのログ形式ではありません）。レコード R と S があり、トランザクション T1 が R を変更してコミットし、トランザクション T2 が S を変更したがコミットしないうちにプロセスが止まったとします。

```text
時点t0: DBに R=old-R, S=old-S
時点t1: T1開始、R=new-Rをメモリー内で変更
時点t2: T1の必要操作とcommitのログが永続化
時点t3: クライアントはT1成功を受信
時点t4: T2開始、S=new-Sを変更、まだcommitしない
時点t5: 一部ページをDBへflushした後でプロセス停止
回復対象: 対応するDB、正しいログ列、checkpoint、必要なメタデータ
回復結果の原則: T1の確定変更を保持し、T2の未確定変更を残さない
```

t5 の時点で R のページが DB に書き出されていたかどうかは、T1 がコミット済みかどうかとは別の問いです。書き出されていなくても、T1 のログが永続化されていれば、回復はログから R=new-R を再現します。逆に、S の書きかけのページがディスクに書かれていても、T2 はコミットされていないので、回復はその変更を取り消します。どのページが反映済みかは、ログの連続性とチェックポイントを使って判断します（[2.7.2節](#ch03-log-and-checkpoint-203d8d0)）。DB 全体を古い写しに戻すだけの方式ではありません。

クラッシュ回復において T1 と T2 がどのように扱われるかを[図3-25](#figure-03-data-store-28)で比較します。

<a id="figure-03-data-store-28" name="figure-03-data-store-28"></a>

![図3-25 コミット済みと未コミットの変更の回復](../images/03-data-store-28.png)

**図3-25**　コミット済みと未コミットの変更の回復

[図3-25](#figure-03-data-store-28)のとおり、レコード R を変更してコミットまで完了した T1 は操作と commit の両方がログに永続化されている一方、レコード S を変更しただけでコミットしていない T2 には commit の記録がありません。プロセスが異常停止したあとの回復では、途中のページがすでに DB へフラッシュされていたかどうかに関係なく、T1 の変更 R は再現され、未コミットの T2 の変更 S は取り消されます。どのページがすでに反映済みかは、ログの連続性とチェックポイントをもとに判断されます。

T1 の変更がほかの DC へ複製されたかどうかは、このローカルの例には含まれません。また、プロセスが止まる直前に LDAP の応答が失われた場合、クライアントは T1 の成功を知りませんが、DB の側ではコミット済みのことがあります。そのため、再実行する前に同じ GUID や DN で読み取って結果を確かめ、追加の操作を二重に行わないようにします（[2.6.5節](#ch03-transactions-7882a3d)）。

<a id="ch03-log-and-checkpoint-c377301" name="ch03-log-and-checkpoint-c377301"></a>

#### 2.7.4 データベースのフォルダーにあるファイル

データベースのフォルダーにあるファイルと領域の役割は次の表のとおりです。右の列は、それぞれについて誤解しやすい点です。ログの保持は[2.7.5節](#ch03-log-and-checkpoint-fcb405e)、一時ログと予約ログは[2.7.6節](#ch03-log-and-checkpoint-1209825)、flush map は[2.7.7節](#ch03-log-and-checkpoint-9611939)で詳しく見ます。

| ファイル・領域 | 機能 | 注意 |
|---|---|---|
| `ntds.dit` | オブジェクト、属性、インデックスなどを保存 | 配置は昇格時などに設定でき、固定パスとは限らない |
| 現在のトランザクションログ | 新しい操作を先行記録 | テキストの運用ログではなくバイナリー |
| 世代番号付きログ | 既に満杯となったログの連続列 | 無作為な間引き・改名・混在をしない |
| チェックポイント | 必要なログ再生位置に関係 | コミットとフラッシュを混同しない |
| 予約ログ | 空き不足時の安全な処理に備える | 通常の保存余裕の代用ではない |
| 一時ログ | 次のログを事前準備する領域 | 内容を運用ログとして読まない |
| 一時 DB | 一時表・インデックス構築などを支える | 本 DB 以外の空間も必要 |
| flush map | lost flush 検知の永続メタデータ | 対応 OS・エンジンの仕組み。バックアップ製品の対応を確認 |

データベースのフォルダーに配置されるこれら8種類のファイルの構成を[図3-26](#figure-03-data-store-29)に示します。

<a id="figure-03-data-store-29" name="figure-03-data-store-29"></a>

![図3-26 データベースのフォルダーにあるファイル](../images/03-data-store-29.png)

**図3-26**　データベースのフォルダーにあるファイル

[図3-26](#figure-03-data-store-29)のように、データベースフォルダーには本体である `ntds.dit` に加えて、現在のログ・世代番号付きログ・予約ログ・一時ログといったログ関連ファイル、チェックポイントファイル、一時 DB、flush map が置かれます。フォルダーの配置先は DC 昇格時に変更できます。また、トランザクションログにもアカウント変更などの機密情報が含まれ得るため、DB 本体と同様に保護する必要があります。実際の DC のフォルダー一覧は[4.4.1節](#ch03-screen-verify-03-07-section)に示します。

ログはバイナリー形式ですが、アカウントの変更などの機密の情報が含まれ得ます。そのため、ログとバックアップの読み取り権限や、診断のために写したファイルの保存先と共有の範囲も、DB と同じように限る必要があります。

実機で確かめる：[4.4.1 NTDS の配置のレジストリ値とフォルダーのファイル](#ch03-screen-verify-03-07-section)

<a id="ch03-log-and-checkpoint-fcb405e" name="ch03-log-and-checkpoint-fcb405e"></a>

#### 2.7.5 ログの保持と circular logging

ESE の circular logging（循環ログ）は、クラッシュ回復に要らなくなった古いログを、エンジン自身が取り除く仕組みです。有効にすると、ディスクに残るのはチェックポイントより新しいログだけになります。名前から想像されるような、1つの小さなファイルを上書きし続ける方式ではなく、バックアップがなくても過去のどの時点にでも戻れる方式でもありません。一般の ESE では、circular logging が無効なら、完全バックアップを取るまでログがすべて残るので、古いバックアップを復元してから残ったログを再生し、障害の直前まで戻すことができます。有効にすると古いログが残らないので、このようにデータを失わずに戻す復元はできなくなります。AD DS のデータベースでは既定で circular logging が有効です（[4.4.2節](#ch03-screen-verify-03-08-e-section)）。[[18]](#ch03-ref-18)

あるログの中の最後の必要な操作をチェックポイントが越えると、そのログは削除されます[[1]](#ch03-ref-1)。そのため、終わらないトランザクションがあったり、ページの書き出しが遅れてチェックポイントが進まなかったりすると、ふだんより多くのログが残ります。ログの数が増えても、すぐに「削除の仕組みが壊れた」とは言えません。ログが増える主な状況とその理由、確認項目は次のとおりです。

| 状況 | ログが増える主な理由 | 確認 |
|---|---|---|
| 大量オブジェクト追加 | 変更の記録量が増える | 作成・複製の速度 |
| 新しいインデックス構築 | 大量の既存値を扱う仕事 | スキーマ変更と構築進行 |
| 大きい SD 変更 | 多数の継承記述子へ作用 | 対象 subtree・所有者・[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE） |
| 長いトランザクション | checkpoint が進めない範囲 | バージョンストアと処理の停滞 |
| ストレージが遅い | DB への flush が遅れる | latency、queue、lost flush |
| 復旧・初期複製 | 多くのデータを適用する | 対象 NC・段階・負荷 |

OS のファイル削除で世代番号の付いたログを間引いても、エンジンがログを不要と判断する仕組みの代わりにはならず、回復に必要なログを失うおそれがあります。ログのサイズ、世代の数、配置は対象の DC で確かめます。AD DS が作成するログの 10MB と、汎用 ESE の既定の 5MB（`JET_paramLogFileSize` の既定値 5120KB）のように、資料によって前提が違うので、混ぜて解釈しないようにします（[4.4.1節](#ch03-screen-verify-03-07-section)）。[[1]](#ch03-ref-1)[[18]](#ch03-ref-18)

<a id="ch03-log-and-checkpoint-1209825" name="ch03-log-and-checkpoint-1209825"></a>

#### 2.7.6 一時ログと予約ログ

一時ログ（`edbtmp.log`）は、次に使うログファイルを前もって準備しておくためのものです。ESE は、現在のログが使い切られる前に次のログを作り始めるので、ログを切り替えるときの待ちが短くなります。一時ログは、未処理の LDAP 要求をためておく業務のキューではありません。中身が通常のログと違って見えても、人が整理してよいファイルではありません。[[5]](#ch03-ref-5)[[18]](#ch03-ref-18)

予約ログ（`.jrs`）は、ディスクの空きがなくなったときでも、エンジンが安全に停止するために必要な記録を書けるよう、あらかじめ領域を確保しておくファイルです。予約があるからといって、ディスクの空きがゼロになるまで通常どおり動けるわけではありません。予約ログが使われる段階では、通常の変更はすでに失敗しており、ディレクトリの可用性は損なわれています。[[18]](#ch03-ref-18)

予約ログの名前は、インスタンスのベース名を付けた `.jrs`（`edbres00001.jrs` など）です。実際のファイル名を確かめるときは、DB のインスタンスのベース名、パス、旧来のファイル名を使う設定を確認します。名前が違う予約ファイルを、不要な古いファイルと判断して消してはいけません。[[5]](#ch03-ref-5)

ディスクの空きの監視には、DB、世代番号の付いたログ、次のログ、予約ログ、一時 DB、flush map、バックアップの領域を含めます。空きの不足を一時ログの削除でしのぐことを、通常の運用にしてはいけません。空きが足りなくなったときは、I/O の障害、空間の不足、権限の不足のどれが起きたのかを記録し、正規の回復の手順で対処します。

<a id="ch03-log-and-checkpoint-9611939" name="ch03-log-and-checkpoint-9611939"></a>

#### 2.7.7 flush map と lost flush の検出

ストレージが書き込みの成功を返したのに、実際の不揮発のメディアには書き込みが残っていない、という障害を lost flush と呼びます。ログを先に書く仕組みは、書き込みが成功したという報告が正しいことを前提にしているので、lost flush はこの前提を崩します。ESE は、Windows Server 2016 以降では flush map という永続的なメタデータを使い、プロセスを起動し直した後でも、書いたはずのページが失われていないかを検出できるようにしています。[[5]](#ch03-ref-5)

flush map は DB と同じ場所に関連ファイル（`ntds.jfm`。[4.4.1節](#ch03-screen-verify-03-07-section)）として置かれ、DB のサイズとページサイズに応じた量のメタデータを持ちます。一般の ESE の仕様では、DB を手作業でコピーしたり移動したりするときに、この関連ファイルも一緒に扱う必要があります。ただし、これは動作中の NTDS のファイルをふつうにコピーすれば正しいバックアップになる、という意味ではありません（[4.8.1節](#ch03-screen-verify-03-10-section)）。

検出できることは、防げることとも、修復できることとも違います。ストレージ、書き込みキャッシュ、仮想化、ドライバーの不具合で書き込みが失われれば、DB の論理的な更新の仕組みだけでは元に戻せません。lost flush のエラーが出た場合は、DB に手を加える前に、ストレージの経路、仮想化、キャッシュ、ドライバー、電源の保護、メディアの信頼性を調べます。原因がストレージの側に残っていれば、DB を直しても同じことが起きるからです。エンジンに検出の機能があるからといって、電源断で内容を失う書き込みキャッシュや、検証していないバックアップの手順を使ってよいことにはなりません。

ページのチェックサムの不一致、lost flush、ログの不足、Dirty Shutdown は、それぞれ別の故障であり、対処も違います（[4.9.3節](#ch03-diagnosis-a37cc43)）。イベントと ESE のエラー名、ファイルとページ、時刻を記録し、同じ時期のディスクと OS のイベントと照らし合わせます。どれも同じ「DB の修復」のコマンドで直せるわけではありません。

<a id="ch03-log-and-checkpoint-9604071" name="ch03-log-and-checkpoint-9604071"></a>

#### 2.7.8 クラッシュ回復と物理的な破損の違い

プロセスの異常終了や電源断の後に DB を開くと、ESE は起動時に soft 回復を行います。コミット済みのログと、DB に書き出されていなかった部分を突き合わせ、コミットされた操作は必要な範囲で再現し、コミットされていなかったトランザクションは取り消して、整合した状態にします。この回復は、DB とそのログが同じ系列でそろっていることを前提にしています。ログが欠けていたり、別の DB のログが混ざっていたりすると、回復できません。[[5]](#ch03-ref-5)

ESE のヘッダーの `State` が Dirty Shutdown であることは、DB が正常に閉じられず、開く前にログによる回復が必要な状態であることを示します。物理的に壊れていることを意味するわけではありません。ページのチェックサムの不一致、書き込みの消失、DB の論理的な破損は別の種類の故障であり、通常のログの再生では直らないことがあります。

異常終了の後にデータベースを開く際の判定の分岐を[図3-27](#figure-03-data-store-30)に示します。

<a id="figure-03-data-store-30" name="figure-03-data-store-30"></a>

![図3-27 Dirty Shutdown と物理的な破損の違い](../images/03-data-store-30.png)

**図3-27**　Dirty Shutdown と物理的な破損の違い

[図3-27](#figure-03-data-store-30)が示すように、データベースを開く際にはまずヘッダーの `State` が Dirty Shutdown かどうか、次に DB とログが同じ系列でそろっているかを確認します。`State` が Clean Shutdown であれば再生すべきログはなく、`Log Required` は `0-0` になります。Dirty Shutdown でも、チェックポイント以降に必要な世代のログがそろっていれば soft 回復によってコミット済みの操作が再現され、未コミットの操作は取り消されます。一方、必要なログが欠けていたり別 DB のログが混ざっていたりすると回復できません。これらとは別に、ヘッダーのチェックサム不一致などに現れる物理的な破損は、通常のログ再生だけでは修復できないことがあります。稼働中のシャドウコピーや正常停止後の実測値は[4.4.2節](#ch03-screen-verify-03-08-e-section)〜[4.4.4節](#ch03-observe-soft-recovery)に示します。

バックアップから復元した DB にログを再生する処理は hard 回復と呼ばれます[[5]](#ch03-ref-5)。名前は強そうに聞こえますが、「壊れた DB を、データの損失を承知で修復する」操作の名前ではありません。ESE レベルの soft 回復（起動時のログ再生）、バックアップからの復元に伴う hard 回復、および損傷データの損失を伴い得る修復は、それぞれ別の操作です。さらに AD レベルの Authoritative Restore（権限のある復元。復元データを複製で他の DC より優先させる操作）や[フォレスト回復](../GLOSSARY.md#term-forest-recovery)とも目的と失われうるデータが異なります（[3.5.2節](#ch03-backup-and-restore-2d223c3)、[3.5.4節](#ch03-backup-and-restore-c3e9e46)）。

どの回復を選ぶかは、健全なデータがどこに残っているかで決まります。1台の DC だけが故障し、ほかに健全な DC がある場合は、その DC を作り直して再昇格し、ほかの DC から複製でデータを受け取る方法が適していることが多いです。健全なデータがバックアップにしか残っていない場合や、フォレスト全体が侵害された場合は、フォレスト回復のような別の計画が必要になります。また、障害が起きた DB とログは、原因を調べるための証拠でもあります。最初から破壊的な修復を実行するとその証拠を失うので、まず保全してから回復の方法を選びます。

さらに詳しく：[3.5 バックアップと復元](#ch03-backup-and-restore)

実機で確かめる：[4.4 DB の配置とヘッダーの状態を確認する](#ch03-observe-log-and-checkpoint)、[4.4.2 AD DS を正常に停止した後のヘッダーとチェックポイント（Clean Shutdown）](#ch03-screen-verify-03-08-e-section)、[4.4.3 動いている DB のシャドウコピーのヘッダーとチェックポイント（Dirty Shutdown）](#ch03-screen-verify-03-08-f-section)、[4.4.4 Dirty Shutdown の DB コピーをソフト回復しログ欠落時の失敗を確認する](#ch03-observe-soft-recovery)

<a id="ch03-observations" name="ch03-observations"></a>

### 2.8 状態の確認に使う値とコマンド

画面やログに表示された値は、単体 DC 内のストレージ層の状態を示すのか、DC 間の複製や機能レベルの状態を示すのかを分けて読み取ります。ストレージ層（ESE と DB ファイル）の状態を示すのは、`ntds.dit` とログのヘッダー状態、DB の表と内部空き領域、`msDS-JetDBPageSize` です。NTDS サービスと待ち受けポートは DSA のプロセスの状態、`namingContexts` は接続先 DC が保持する NC の範囲、寿命とクォータの設定は複製される NC に格納された値です。本章で取り上げる主な値と、その確認方法を次の表にまとめます。

| 値・状態 | 意味 | 確認方法・表示 | 説明と実例 |
| --- | --- | --- | --- |
| NTDS サービスと待ち受けポート | DSA が `Lsass.exe` 内で動作し、LDAP/GC/Kerberos を待ち受けているか | `Get-CimInstance Win32_Service`、`Get-NetTCPConnection` | [2.1.2](#ch03-store-layers-9ff5c15)、[2.1.5](#ch03-screen-verify-03-01-section) |
| rootDSE の `namingContexts`・`highestCommittedUSN` | 接続先 DC が保持する NC の範囲、ローカル USN、機能レベル属性 | Ldp.exe または `Get-ADRootDSE` | [2.3](#ch03-rootdse-and-ldap)、[2.3.5](#ch03-screen-verify-03-02-section)、[2.3.6](#ch03-observe-rootdse-func-caps) |
| `ntds.dit` とログのパス・ヘッダー状態 | DB 本体・ログ・チェックポイントの配置、`Clean`/`Dirty Shutdown`、`Log Required` | NTDS パラメーター、`esentutl /mh`、`esentutl /mk` | [2.7](#ch03-log-and-checkpoint)、[4.4](#ch03-observe-log-and-checkpoint) |
| DB の表と内部空き領域（white space） | データ表・リンク表・SD 表の内訳とガベージコレクション後の空き | `esentutl /ms`、イベント 1646 | [3.1](#ch03-tables-and-pages)、[3.3](#ch03-garbage-collection)、[4.5](#ch03-observe-tables-and-pages)、[4.6](#ch03-observe-garbage-collection) |
| `msDS-JetDBPageSize` | DC ごとの DB のページ形式（`8192` または `32768`） | 構成 NC の NTDS Settings オブジェクト | [3.6](#ch03-version-effects)、[4.6.3](#ch03-screen-verify-03-12-a-section) |
| 寿命とクォータの設定 | `tombstoneLifetime`、`msDS-DeletedObjectLifetime`、`msDS-DefaultQuota` | `CN=Directory Service`、`CN=NTDS Quotas` | [3.2.3](#ch03-deletion-and-links-dcce1a5)、[3.4.1](#ch03-quotas-and-operational-attributes-c0df492)、[4.9.6](#ch03-diagnosis-12063f3) |

<a id="ch03-details" name="ch03-details"></a>

## 3. 詳細：データストアを支える表・ページ・削除・復元

<a id="ch03-tables-and-pages" name="ch03-tables-and-pages"></a>

### 3.1 データベースの表、列、ページ

前提：[2.1 データストアの全体像](#ch03-store-layers)

`ntds.dit` の内部では、NC もオブジェクトも ESE から見れば表の行と列であり、固定長のページに収められています。表・列・ページに加えて、長い値、多値とリンク、セキュリティ記述子はそれぞれ専用の構造で保存されます。

<a id="ch03-tables-and-pages-29b958e" name="ch03-tables-and-pages-29b958e"></a>

#### 3.1.1 データ表、リンク表、SD 表

NTDS の論理モデルでは、データベースの中心になる表が3つあります。オブジェクトと属性を表すデータ表、リンク属性の値を管理するリンク表、セキュリティ記述子を共用するための SD 表です。これはローカルの DB を理解するための概念モデルで、内部の表と列のうち主要なものだけを示します。内部の表の構造は公開されておらず、DB を直接操作することはサポートされません。[[1]](#ch03-ref-1)

データ表では、1つの行が1つのオブジェクトを表し、属性ごとに列があります。さらに各 DC は、データ表の行ごとにその DC 固有の整数識別子である [DNT](../GLOSSARY.md#term-dnt)（Distinguished Name Tag）を割り当てます[[39]](#ch03-ref-39)。DNT の範囲は `0` から `2,147,483,393`（`2^31 - 255`、約 21.5億）までで、ほかの DC には複製されません。オブジェクトを完全に削除しても同じ DNT は再利用されないため、1台の DC が生涯に作成できるオブジェクト数（ドメイン NC・構成 NC・スキーマ NC・アプリケーション NC および複製で受け取ったオブジェクトの合計）はこの上限で制約され、上限に達すると `000020EF: SvcErr: DSID-0208044C, problem 5012 (DIR_ERROR), data -1076` で作成が失敗します[[39]](#ch03-ref-39)。Windows Server 2012 以降の DC では、rootDSE の操作属性 `approximateHighestInternalObjectID` を照会して現在使用中の最大の DNT を確認できます。メディアからのインストール（[IFM](../GLOSSARY.md#term-ifm)）で昇格した DC は元になったバックアップ DB の DNT をそのまま引き継ぐため、DNT の消費をリセットして DC を作り直す場合は IFM を使わずネットワーク越しの複製で昇格させる必要があります（[第24章 2.5節](24-installation-promotion.md#ch24-directory-and-replicas)）[[39]](#ch03-ref-39)。また、ESE は値のない列に領域を使わない疎（sparse）な列を扱えるので、スキーマに多数の属性が定義されていても、すべてのオブジェクトが全属性分の領域を確保するわけではありません。DB の使用量を決めるのは、実際に値が入っている属性、値の長さ、多値の数、複製メタデータ、インデックスなどです（[3.1.2節](#ch03-tables-and-pages-6951795)）。

リンク表は、オブジェクトの間の参照（リンク属性）を管理します。グループの `member` のように、値として別のオブジェクトを指す属性が forward リンクであり、グループにメンバーを追加すると forward リンクの値が1つ増えます。相手側の `memberOf` のような back リンクは、forward リンクをもとに DSA が求めるもので、アプリケーションが直接書き込むものではありません（[第2章 2.2.4節](02-schema.md#ch02-attribute-definitions-9b0072c)）。[リンク値複製](../GLOSSARY.md#term-linked-value-replication)（LVR）では、リンクの値の1つ1つが状態と複製メタデータを持つので、属性全体で1つのメタデータを持つ通常の多値属性とは、競合の解決や削除の扱いが違います（[3.1.5節](#ch03-tables-and-pages-32bdbf1)）。

LDAP から見える階層と、データベース内部の3つの表の対応関係を[図3-28](#figure-03-data-store-04)に示します。

<a id="figure-03-data-store-04" name="figure-03-data-store-04"></a>

![図3-28 ディレクトリの階層とデータ表・リンク表・SD 表の対応（概念図）](../images/03-data-store-04.png)

**図3-28**　ディレクトリの階層とデータ表・リンク表・SD 表の対応（概念図）

[図3-28](#figure-03-data-store-04)は、OU とその配下のグループ・ユーザーという小さな階層が、データ表・リンク表・SD 表の3つの表でどのように表現されるかをまとめた概念図です。LDAP 上で見える OU・グループ・ユーザーの各オブジェクトはデータ表の個別の行に対応し、階層構造は子の行から親である OU の行への参照として保持されます（[2.4.2節](#ch03-naming-contexts-f45f1ce)）。グループの所属関係は、リンク表の1行がリンク元のグループの行とリンク先のユーザーの行を結びつけることで表されます。また、内容が同じセキュリティ記述子は SD 表に1つだけ保存され、データ表の複数の行から共用参照されます（[3.1.6節](#ch03-tables-and-pages-8328ee1)）。

実機で確かめる：[4.5.2 Clean Shutdown 後の DB コピーで表とスペースの内訳を確認する](#ch03-observe-table-space)

<a id="ch03-tables-and-pages-6951795" name="ch03-tables-and-pages-6951795"></a>

#### 3.1.2 列の形式と疎な列

ESE の列には、fixed（固定長）、variable（可変長）、tagged の3つの形式があります。fixed の列は行の中に決まった長さの領域を持ち、variable の列は値の長さと NULL かどうかを管理します。tagged の列は値があるときだけ行に現れるので、値のないオブジェクトでは領域を使いません（疎な列）。Long Text や Long Binary の列は、tagged の列として扱われます。次の表は、それぞれの形式で、値がないときと複数の値を持つときの扱いを比べたものです。[[14]](#ch03-ref-14)[[15]](#ch03-ref-15)[[16]](#ch03-ref-16)

| ESE 列形式 | 値がない時 | 複数値 | ディレクトリの理解への意味 |
|---|---|---|---|
| Fixed | 固定領域と NULL 表現が関係 | 通常の複数値列ではない | すべての属性を最大長で確保するモデルではない |
| Variable | 長さ・NULL の管理情報を持つ | 通常の複数値列ではない | 値の実長で保存量が変わる |
| Tagged/sparse | 未設定なら値領域を使わない | 複数値を扱える | 任意属性の多い広い表に適する |
| 長い値（Long Value） | 主レコード内または分離領域 | 型と列設定による | 主レコードサイズと全値サイズを分離できる |

そのため、スキーマに数百の任意属性が定義されていても、各ユーザーがすべての列の最大の領域を占めるわけではありません。使用量は、値が設定された属性、値の数と大きさ、インデックス、リンク、メタデータで決まります（[3.1.1節](#ch03-tables-and-pages-29b958e)）。なお、空の文字列、属性がないこと、NULL、既定値を、アプリケーションがいつも同じ意味として扱ってよいかは、DB の格納の仕方とは別の問題であり、アプリケーションの側で確かめる必要があります。

ESE の資料にある fixed、variable、tagged の列の最大の個数は、エンジンとしての一般的な上限です。これを、AD のスキーマに追加できる属性の数や、1人のユーザーに設定できる属性の数として読むことはできません。AD ではその上に、DSA のスキーマと内部の対応づけ、OS の実装、レコードの構成、アプリケーションの互換性の制約が加わるからです。

<a id="ch03-tables-and-pages-304fc23" name="ch03-tables-and-pages-304fc23"></a>

#### 3.1.3 ページとレコード

ESE はデータベースのファイルを固定長のページに分けて管理し、インデックスもレコードもページの単位で読み書きします。従来の AD DS のデータベースは 8KB のページを使ってきました。Windows Server 2025 では、32KB のページに対応したデータベースの形式と、それをフォレスト全体で有効にする任意機能が加わりました。新しく昇格した 2025 の DC のデータベースは 32k 対応形式（NTDS Settings の `msDS-JetDBPageSize` とヘッダーの `cbDbPage` が `32768`）ですが、任意機能を有効にするまでは 8k シミュレーション（8KB ページとしての動作）で動き、上書きアップグレードした DC は 8k 形式（`8192`）のままです（[第4章 2.2節](04-database-32k-pages.md#ch04-database-states)）。そのため、8KB ページを前提にした従来の資料のページやレコードの上限を、2025 のすべての DB にそのまま当てはめることはできません。[[6]](#ch03-ref-6)

「レコードは1つのページに収まらなければならない」という制約は、「オブジェクトの全属性値の合計がページサイズ以下でなければならない」という意味ではありません。Long Text や Long Binary のような長い値は、主レコードとは別の B+ ツリー（Long Value ツリー）に格納され、主レコードには LID（長い値の識別子）などによる参照が残ります（[3.1.4節](#ch03-tables-and-pages-4cb6693)）。ただし、主レコードには参照やメタデータが残るので、長い値を分離できても、レコードの大きさの上限がなくなるわけではありません。[[3]](#ch03-ref-3)

リンクでない多値属性は値ごとに管理情報を持つので、1つ1つの値が小さくても、数が多ければ主レコードを圧迫します。そのため、長い単一値、リンクでない多値、リンクの多値を「属性のバイト数」だけで比べても、レコードへの影響は分かりません。8KB ページでの約 1,200値、32KB ページでの約 3,200値といった数字は、どちらも特定の条件のもとでの規模の目安であり、どの属性にも保証された上限でも、LDAP で返せる値の数でもありません。[[1]](#ch03-ref-1)[[6]](#ch03-ref-6)

<a id="ch03-tables-and-pages-4cb6693" name="ch03-tables-and-pages-4cb6693"></a>

#### 3.1.4 長い値と Long Value ツリー

Long Value ツリーに置いた値は、Long Value ID（LID）とバイトのオフセットでストリームとして読み書きされ、主レコードには値への参照が残ります。値を主レコードに入れるか分離した領域に置くかは、エンジンの一般的な仕組みと、アプリケーションの設定で決まります。[[3]](#ch03-ref-3)

固定長ページ、主レコード、Long Value ツリーの関係を[図3-29](#figure-03-data-store-19)に示します。

<a id="figure-03-data-store-19" name="figure-03-data-store-19"></a>

![図3-29 ページ・レコード・Long Value ツリー](../images/03-data-store-19.png)

**図3-29**　ページ・レコード・Long Value ツリー

[図3-29](#figure-03-data-store-19)にまとめたように、固定長のページの中に置かれる主レコードでは、列が fixed、variable、tagged の形式に分かれます。サイズの大きい値は主レコードの外にある Long Value ツリーへ分離され、主レコード側には LID による参照だけが残ります。ただし、長い値を分離しても主レコード自体に参照情報やメタデータが積み上がるため、ページサイズ（8KB か 32KB か）に応じたレコードサイズの上限がなくなるわけではありません（[3.6.2節](#ch03-version-effects-dae4095)）。

ESE には、同じ長い値を複数のレコードから参照して共有する仕組みもありますが、AD のすべての文字列や画像が自動的に共有されるわけではありません。NTDS がセキュリティ記述子を共用する仕組み（[3.1.6節](#ch03-tables-and-pages-8328ee1)）はディレクトリ側の設計であり、ESE の API が提供する長い値の共有とは別のものです。

次の表は、長い値に関係する概念を、何を格納するものか、制限をどう読むかで整理したものです。

| 概念 | 格納の対象 | 制限の読み方 |
|---|---|---|
| 主レコード | オブジェクトの列・管理・参照 | 一ページ内の構成制約に関係 |
| Long Value | 長い文字列／バイナリー | 主レコード外に置けても通信・スキーマ制限は別 |
| LID | 分離値の識別 | objectGUID、SID、スキーマ linkID とは違う |
| byte オフセット | 分離値の一部の位置 | LDAP の多値 range とは別 |
| リンク値 | 他オブジェクト参照 | Long Value の保存容量とは別のモデル |
| 32k 対応形式 | ページ・LID などの規模拡張 | 全 DC・任意機能・バックアップ条件が必要 |

32KB ページの形式では LID が64ビットになり、DB の内部で長い値を識別する番号の範囲が広がります。外部に見える AD の識別子（ユーザーの SID や `objectGUID`）の長さは変わりません。また、ページが大きくなっても、巨大なバイナリーをドメイン NC に保存してすべての DC や GC に配ることが勧められるわけではありません。[[6]](#ch03-ref-6)

ESE の API としては非常に大きな長い値も扱えますが、AD DS に保存できる値の大きさは、それとは別の制約で決まります。スキーマの属性定義の上限（`rangeUpper`）、LDAP の管理制限、複製のバッファー、GC への複製、バックアップの大きさ、アプリケーションの待ち時間のどれもが制約になります。写真、バイナリーの文書、大きな JSON を「格納できるか」だけで AD に置く適性を判断すると、複製の量や、すべての DC の DB の大きさへの影響を見落とします。

<a id="ch03-tables-and-pages-32bdbf1" name="ch03-tables-and-pages-32bdbf1"></a>

#### 3.1.5 多値属性のインデックスとリンク値複製

ESE の tagged の列は複数の値を持て、列に多値のインデックスを設定すると、値ごとにインデックスの項目が作られます。AD のスキーマで多値属性にインデックスを付けると、その属性のすべての値が、その DC での検索に使われます。ただし、LDAP から ESE の列の設定を自由に切り替えられるわけではありません。[[16]](#ch03-ref-16)

リンクでない多値属性では、更新と複製の単位は属性全体の値の集合であり、複製の競合も属性全体で解決されます。一方、リンクの多値属性（グループの `member` など）では、リンク値複製（LVR）によって、リンクの値の1つ1つが状態とメタデータを持ちます。両方を「文字列の一覧を入れた1つの列」と考えると、同時に更新したとき、値を削除したとき、復元したときの動きの違いを説明できません。

たとえば、2台の DC で同じリンクでない多値属性の一覧を読み、一方が値 A を、もう一方が値 B を加えて、それぞれ一覧全体を replace で書き戻したとします。属性全体が競合の単位なので、複製の後に残るのはどちらか一方の一覧であり、もう一方が加えた値は消えます（[2.6.2節](#ch03-transactions-ed1abb7)）。グループのメンバーのようなリンク値では、LVR があるので、値ごとの add と delete で変更すれば、別々の DC で加えたメンバーがどちらも残ります。リンク値に対しても一覧全体を replace すると、変わっていない値まで書き換えることになり、不要な変更と複製が増えることがあります。LVR は[フォレスト機能レベル](../GLOSSARY.md#term-ffl)を Windows Server 2003 interim 以上にすると有効になります。機能レベルを上げる前に入っていたメンバーは、削除して加え直すまで LVR の対象になりません[[39]](#ch03-ref-39)。

2台の DC で別々の値を加えたとき、通常の多値属性とリンク値で結果がどう異なるのかを[図3-30](#figure-03-data-store-20)で比較します。

<a id="figure-03-data-store-20" name="figure-03-data-store-20"></a>

![図3-30 多値属性を同時に更新したときの違い](../images/03-data-store-20.png)

**図3-30**　多値属性を同時に更新したときの違い

[図3-30](#figure-03-data-store-20)のように、リンクではない多値属性では複製時の競合判定が属性全体を一単位として行われるため、2台の DC で別々の値を追加すると一方の一覧だけが勝ち残り、他方で加えた値は失われます。一方、グループの `member` のようなリンク値では値1つ1つが個別に状態と複製メタデータを持つため、別々の DC で追加したメンバーが両方とも残ります。ただし、リンク値であってもクライアントが一覧全体を replace で書き換えると、本来変わっていないメンバーまでまとめて更新してしまいます。

診断で「ID」と呼ばれる値は多いですが、指すものはそれぞれ違います。スキーマの `linkID` は forward リンクと back リンクの属性定義の組を表し、リンク値の内部の管理情報は個々の参照の世代を表し、`objectGUID` は参照先のオブジェクトを表し、LID は ESE の長い値を識別します。診断のデータを記録するときは、どの ID かが分かるように、列の名前を省略せずに記録します（[2.2.4節](#ch03-directory-identifiers-480aca8)の表）。

<a id="ch03-tables-and-pages-8328ee1" name="ch03-tables-and-pages-8328ee1"></a>

#### 3.1.6 セキュリティ記述子の単一インスタンス化

SD の単一インスタンス化とは、多数のオブジェクトがまったく同じセキュリティ記述子を持つとき、その記述子を SD 表に1つだけ保存し、各オブジェクトはそれを参照する仕組みです。同じ OU の下に同じ方法で作ったオブジェクトは、継承する ACE も既定の ACE も同じなので、記述子も同じになりやすいです。ただし、共用されるのは記述子全体が一致する場合だけで、ACL が同じに見えても、所有者やほかの部分が違えば別の記述子になります。そのため、多数のオブジェクトに個別の明示的な ACE をばらばらに加えると、記述子の種類が増えて共用できなくなり、DB の使用量や、継承の再計算などの変更の負担が増えることがあります（[3.1.7節](#ch03-tables-and-pages-2b2d0fc)）。

セキュリティ記述子を共用できる場合とできない場合の違いを[図3-31](#figure-03-data-store-21)で比較します。

<a id="figure-03-data-store-21" name="figure-03-data-store-21"></a>

![図3-31 セキュリティ記述子の共用](../images/03-data-store-21.png)

**図3-31**　セキュリティ記述子の共用

[図3-31](#figure-03-data-store-21)で比べると、同じ OU に属する3人のユーザーのうち、`acct01` と `acct02` はセキュリティ記述子の内容全体が完全に一致するため、SD 表の1行を共用します。これに対し、`acct03` は明示的な ACE が1つ多く記述子全体が異なるため、別の行として保存されます。ここでの `Sddl` の長さは、[4.5.1節](#ch03-screen-verify-03-06-section)の[画面3-20](#ch03-screen-verify-03-06)で3人の記述子を比較した実測値です。

2つのオブジェクトの[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）が見かけ上同じでも、所有者、[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）、制御フラグなどが違えば、セキュリティ記述子の全体は同じではありません。SD の単一インスタンス化は記述子の全体を単位に共用するので、オブジェクトごとに所有者や明示的な ACE がばらばらになると、共用できる記述子が減ります。[[1]](#ch03-ref-1)

所有者はクォータの使用量にも関わります（[3.4.1節](#ch03-quotas-and-operational-attributes-c0df492)）。オブジェクトを作成した主体、現在の所有者、現在そのオブジェクトを編集できる主体は、同じとは限りません。所有者を変更すると、記述子の同一性とクォータの数え先の両方が変わり得ます。ただし、容量を減らすためだけに所有者をそろえればよい、ということではありません。所有者は、だれが記述子を変更できるかという権限にも関わるからです。セキュリティ記述子の各部分が権限・保存・管理に与える影響は次の表のとおりです。

| 情報 | 権限の意味 | 保存・管理の意味 |
|---|---|---|
| 所有者 | SD 操作などの権限との関係 | クォータ、SD 同一性 |
| 明示 DACL | 対象だけのアクセス | 個別 SD の増加 |
| 継承 DACL | 親からのアクセス | 多数の実体へ整合処理 |
| SACL | 監査など | 記述子の同一性・監査負荷 |
| 保護状態 | 継承抑制など | 一般 OU の更新と違う処理 |
| スキーマ default SD | 新規実体の既定 | 全既存 SD の一括置換ではない |

実機で確かめる：[4.5.1 同じ OU のユーザー3人のセキュリティ記述子の比較（長さ、一致、差分）](#ch03-screen-verify-03-06-section)

<a id="ch03-tables-and-pages-2b2d0fc" name="ch03-tables-and-pages-2b2d0fc"></a>

#### 3.1.7 セキュリティ記述子の継承と大量の変更

親の OU の ACL を変更すると、その下の多数の子オブジェクトの継承に影響します。変更を要求する書き込みは親の1回だけでも、各子オブジェクトに継承されたセキュリティ記述子を計算し直す後続の処理は、子の数に応じて増えます。そのため、上位の OU で ACE を1つ変えただけでも、その下に大量のオブジェクトがあれば、CPU、ディスク I/O、処理時間がかかります。

大きなサブツリーの上位で ACL を変更すると、途中のコンテナー自身がその権限を使わなくても、さらに下の子へ継承させるための情報として、途中のコンテナーの記述子にもその ACE が入ります。特定のクラスだけを対象にした ACE であっても、ほかのコンテナーの記述子に継承のための情報が必要になることがあります。そのため、継承の処理の量は、管理ツールで変更した項目の数からは分かりません。

SD の共用は同じ記述子を重複して保存しないために役立ちますが、所有者が違えば記述子全体が違うので共用されません（[3.1.6節](#ch03-tables-and-pages-8328ee1)）。委任を設計するときは、各オブジェクトに個別の ACE を加える方法と、適切な親の OU に ACE を置いて子に継承させる方法を比べます。後者のほうが記述子の種類は少なくて済みますが、保存の効率のためだけに、権限の上で必要な分離をやめてはいけません。だれに何を許すかという権限の意味を先に決め、そのうえで保存の負担を考えます。

特権グループのメンバーなど、AdminSDHolder で保護される対象の記述子は、一般の OU の継承とは別の仕組みで決まります。SDProp という処理が、定期的に AdminSDHolder の ACL を保護対象のオブジェクトに書き込み、継承を無効にします。そのため、かつて特権グループのメンバーだったアカウントの権限が、OU で委任したとおりにならないことがあります。この場合は、保護の状態（`adminCount` など）と、継承が無効になっていないかを調べます（[第41章 2.6節](41-administrative-delegation.md#ch41-protected-inheritance)）。記述子が変わる原因は、親の ACL の変更だけではありません。

大量の変更を加えるときは、対象、開始した時刻、成功と失敗の件数、各 DC が追いついたか、負荷、アプリケーションへの影響を記録しておきます。途中で問題が起きたとき、どこまで適用されたかを判断する材料になるからです。ディレクトリのトランザクションが及ぶのは個々の操作の中だけなので（[2.6.1節](#ch03-transactions-14fe979)）、数十万のオブジェクトに対する業務上の変更を、後からまとめて安全に取り消せるわけではありません。

<a id="ch03-deletion-and-links" name="ch03-deletion-and-links"></a>

### 3.2 削除、リンク、ファントム

前提：[2.4 名前付けコンテキスト（NC）と論理的な階層](#ch03-naming-contexts)

オブジェクトを削除しても、変更が1台の DC の中で確定しただけでは終わりません。削除をほかの DC へ伝え、ほかのオブジェクトからの参照を保つために、削除されたオブジェクトはしばらく tombstone などの別の状態でデータベースに残ります。

<a id="ch03-deletion-and-links-987d2c4" name="ch03-deletion-and-links-987d2c4"></a>

#### 3.2.1 tombstone と Recycle Bin

オブジェクトを削除しても、DC はそのオブジェクトをすぐには消しません。削除したことを、ほかのレプリカへ伝える必要があるからです。複製は変更を送る仕組みなので、オブジェクトをただ消してしまうと、送るべき変更が残りません。Recycle Bin は既定では無効で、有効にすると元に戻せません（[第27章](27-recovery-recycle-bin.md#ch27-recycle-bin-enablement)）。Recycle Bin が無効な場合の従来の削除では、オブジェクトは tombstone になります。多くの属性が取り除かれ、`Deleted Objects` コンテナーへ移されて DN が書き換えられ、GUID などの最小限の情報が残ります。ほかの DC はこの tombstone を複製で受け取り、自分のレプリカにも削除を適用します。

Recycle Bin が有効な場合、削除されたオブジェクトはまず削除済みオブジェクト（deleted object）の段階に入り、この間は復元に必要な属性とリンクが保持されます。その寿命が過ぎると、属性が取り除かれたリサイクル済みオブジェクト（recycled object）の段階に移ります。従来の tombstone の再アニメーション（tombstone reanimation）では、取り除かれた属性やリンクは戻りませんが、Recycle Bin による復元では、削除前の属性と、グループのメンバーシップなどのリンクが戻ります。ただし、Recycle Bin を有効にする前に削除されたオブジェクトが、有効化によって完全に復元できるようになるわけではありません（[第27章](27-recovery-recycle-bin.md#ch27-deleted-object-states)）。

tombstone やリサイクル済みオブジェクトの寿命が過ぎると、ガベージコレクションがそれらを DB から取り除きます。ただし、ほかのオブジェクトからの参照が残っている場合には、参照先を表すファントム（[3.2.5節](#ch03-deletion-and-links-b67693c)）が残ることがあり、1回のガベージコレクションですべての痕跡が消えるとは限りません。また、動的オブジェクトは有効期限（TTL）が満了すると、tombstone を残さずに消えます（[3.4.3節](#ch03-quotas-and-operational-attributes-e97591e)）。[[1]](#ch03-ref-1)[[8]](#ch03-ref-8)[[9]](#ch03-ref-9)

削除されたオブジェクトが Recycle Bin の有無でどの状態を経て取り除かれるのかを[図3-32](#figure-03-data-store-03)で比較します。

<a id="figure-03-data-store-03" name="figure-03-data-store-03"></a>

![図3-32 削除状態と空間回収](../images/03-data-store-03.png)

**図3-32**　削除状態と空間回収

[図3-32](#figure-03-data-store-03)が示すように、削除後の状態遷移は Recycle Bin の有無で異なります。無効な場合は tombstone へ移り、保持期間の経過後にガベージコレクションによって取り除かれます。有効な場合は deleted object、recycled object の順に移行したあとに取り除かれます。ガベージコレクションが tombstone などを取り除くと、そのレコードの領域は DB の内部で再利用できる空きになります。ファイル自体が自動的に縮むわけではありません（[3.3.2節](#ch03-garbage-collection-02a3d98)、[3.3.4節](#ch03-garbage-collection-2818550)）。また、各状態にとどまる日数はフォレストの設定で決まるため、60日や180日に固定されているとは限りません。

<a id="ch03-deletion-and-links-4cb634b" name="ch03-deletion-and-links-4cb634b"></a>

#### 3.2.2 削除の状態を表す属性

削除されたオブジェクトの状態は、いくつかの属性に現れます。従来の削除では、`isDeleted` が設定され、DN が書き換えられて `Deleted Objects` へ移り、識別のための属性などが残ります。Recycle Bin が有効なら、さらに `isRecycled` などの状態と、復元できる期間、その後の保持期間が加わります。通常の検索で見えないからといって、物理的なレコードがすでに取り除かれたわけではありません。削除に関する状態や情報の読み方と、ありがちな誤解は、次の表のとおりです。

| 状態・情報 | 読み取りの意味 | 誤解 |
|---|---|---|
| `isDeleted` | 論理削除状態 | その時点でファイルから全データが消える |
| `isRecycled` | Recycle Bin の後段状態など | いつでも全属性復元可能 |
| `lastKnownParent` | 削除以前の親を示す情報 | その親が現在必ず存在する |
| `objectGUID` | 元実体の識別を保持 | 同名新規オブジェクトと同じ GUID |
| 改変された DN | Deleted Objects の名前衝突などを避ける表現 | 元の OU の通常オブジェクト |
| tombstone 保持属性 | 最小限の削除・復元情報 | すべての業務属性・リンクが残る |
| deleted-object lifetime | 復元可能段階の時間 | DNS TTL やチケット lifetime |
| tombstonelifetime | 削除・複製・回復安全性の時間 | OS 更新で必ず新既定へ変わる |

削除済みのオブジェクトを LDAP の検索結果に含める制御（Show Deleted）を使っても、アクセス権の確認が省かれるわけではありません。削除の情報を読むだけの診断と、復元の操作とでは、必要な権限も違います（[第27章](27-recovery-recycle-bin.md#ch27-overview)）。また、復元するときは、復元先の親が存在するか、同じ名前のオブジェクトがないか、関連するリンクがどうなっているか、現在の ACL がどうなっているかを確かめます。

<a id="ch03-deletion-and-links-dcce1a5" name="ch03-deletion-and-links-dcce1a5"></a>

#### 3.2.3 tombstone の寿命と残留オブジェクト

tombstone をどれだけの期間残すか（tombstone lifetime）は、フォレストの設定で決まります。現在のバージョンで新しく作ったフォレストの既定は180日です[[33]](#ch03-ref-33)。一方、Windows 2000 からアップグレードしたフォレストや、Service Pack のない Windows Server 2003 で作ったフォレストでは値が設定されておらず、内部の既定の60日が使われます。どちらの場合も、DC の OS を更新しても、そのフォレストに適用される値は変わりません[[8]](#ch03-ref-8)。実際の値は `tombstoneLifetime` と、Recycle Bin が有効なら `msDS-deletedObjectLifetime` で決まるので、フォレストの作成時期と変更の履歴を踏まえて確認します（[4.9.6節](#ch03-diagnosis-12063f3)）。[[8]](#ch03-ref-8)

ある DC が tombstone lifetime より長く複製から離れていると、その間にほかの DC は tombstone まで回収してしまいます。すると、その DC だけが、削除されたはずのオブジェクトを有効なものとして持ち続けることになります。これが、[残留オブジェクト](../GLOSSARY.md#term-lingering-object)（lingering object）が生じる主な経路です。ほかの DC にはもう tombstone がないので、通常の複製では削除が伝わりません。そのため、長く離れていた DC を「再接続すればすべて追いつく」と考えて、そのまま複製に戻してはいけません。

たとえば、次の経過で残留オブジェクトが生まれます。DC-A と DC-B がオブジェクト U を持っている時点を T0 とします。その後、T1 に DC-B が複製から切り離され、T2 に DC-A で U が削除され、T3 に削除の情報の保持期間が終わって回収され、T4 に DC-B が戻ってきます。T4 が、削除の情報を安全に受け取れる期間より後であれば、DC-B は U を有効なオブジェクトとして持ち続け、DC-A には U も削除の情報もない、という状態になります。各時点での2台の状態は次のとおりです。

| 時点 | DC-A | DC-B | 問題 |
|---|---|---|---|
| T0 | U 有効 | U 有効 | 正常に共有 |
| T1 | 通常運転 | 分離 | 後続変更を受信しない |
| T2 | U 削除状態 | U 有効 | B は削除を知らない |
| T3 | 削除保持終了・回収 | U 有効 | 追いつくための削除情報が失われる |
| T4 | U なし | U の更新を送ろうとする | 厳密整合性が止めるか、削除済みの U が不正に再導入される危険がある |

表の経過を、DC-A と DC-B それぞれの状態推移として[図3-33](#figure-03-data-store-31)に示します。

<a id="figure-03-data-store-31" name="figure-03-data-store-31"></a>

![図3-33 残留オブジェクトが生まれる経過](../images/03-data-store-31.png)

**図3-33**　残留オブジェクトが生まれる経過

[図3-33](#figure-03-data-store-31)から分かるとおり、時刻 T0 では DC-A と DC-B の両方がオブジェクト U を正常に共有していますが、T1 で複製から離れた DC-B は T2・T3 の間も U を有効なまま保持し続けます。一方、DC-A 側では T2 で削除が進み、T3 のガベージコレクションによって tombstone の情報まで回収されます。そのため、T4 で DC-B が再び複製に加わって U の更新を送ろうとしたとき、DC-A には U もその削除記録も残っていません。

T4 の後で DC-B が U の更新を送ろうとすると、受け取る DC-A は U を持っていません。このときの DC-A の動作は、厳密な複製整合性（strict replication consistency）の設定で決まります。有効なら、DC-A は U を作り直さず、その送信元からのその NC の受信を止めて、イベント 1988 を記録します。無効なら、DC-A は送信元にオブジェクト全体を要求して U を作り直すので、削除したはずのオブジェクトがフォレストに戻ります。この設定は、Windows Server 2003 以降で作ったフォレストに追加した DC では既定で有効、Windows 2000 Server で作ったフォレストでは既定で無効であり、機能レベルを上げても変わりません。[[8]](#ch03-ref-8)

厳密な複製整合性の有無によって DC-A の動作がどう分かれるのかを[図3-34](#figure-03-data-store-32)に示します。

<a id="figure-03-data-store-32" name="figure-03-data-store-32"></a>

![図3-34 厳密な複製整合性が決める DC-A の動作](../images/03-data-store-32.png)

**図3-34**　厳密な複製整合性が決める DC-A の動作

[図3-34](#figure-03-data-store-32)に整理したとおり、厳密な複製整合性が有効であれば、DC-A は削除済みのオブジェクト U を作り直さずに受信を拒否し、イベント 1988 を記録して U が残っている相手 DC を通知します。設定が無効な場合は DC-A が U を作り直してしまい、一度削除したはずのオブジェクトがフォレスト全体へ復活します。新規構築された環境ではこの設定が既定で有効になっています。

イベント 1988 が記録されたとき、U が残っているのは、イベントを記録した受信側の DC-A ではなく、送信元（source）の DC-B です。したがって、どの DC に残留オブジェクトがあるかは、イベントに示された送信元、NC、オブジェクトの GUID を読んで判断します。DC が長く複製から離れること以外にも、時刻の誤り、tombstone lifetime の短縮、DC ごとに異なる時点のバックアップからの復元が、残留オブジェクトの原因になります。GC の部分レプリカでも、長く切り離されていた場合や、復元の時点が違う場合に、同じ問題が起きます。[[8]](#ch03-ref-8)

バックアップの有効期間は、Recycle Bin が無効なら `tombstoneLifetime` の日数です。Recycle Bin が有効なら、`msDS-deletedObjectLifetime` が未設定のときは `tombstoneLifetime`、設定されているときは `msDS-deletedObjectLifetime` と `tombstoneLifetime` のうち短いほうの日数です。これより古いバックアップは残留オブジェクトを持ち込むので使えません[[38]](#ch03-ref-38)（[第27章 3.1節](27-recovery-recycle-bin.md#ch27-deletion-retention)）。それより新しいバックアップでも、次の条件を満たす必要があります（[3.5.3節](#ch03-backup-and-restore-fd3da69)）。

- 内容が信頼できること（侵害の前であること）
- 復旧方式に合うこと
- DC の OS に合うこと
- ページの形式が合うこと
- SYSVOL がそろっていること
- 資格情報が古すぎないこと
- 複製の世代が合うこと

32KB ページを有効にした後は、フォレスト全体を戻すフォレスト回復を除き、通常の復元には 32k 形式のバックアップだけが使えます（[第4章 2.4.5節](04-database-32k-pages.md#ch04-irreversibility-and-recovery-cbf6260)）。なお、ディスクを早く空けるために `tombstoneLifetime` や `msDS-deletedObjectLifetime` を短くすると、DC が複製から離れていられる期間とバックアップの有効期間が同時に短くなり、残留オブジェクトの危険が増します。

<a id="ch03-deletion-and-links-d7031b0" name="ch03-deletion-and-links-d7031b0"></a>

#### 3.2.4 リンクの追随と値の削除

グループ G がユーザー U をメンバーに持つとき、値が書き込まれているのは G の側の forward リンク（`member`）であり、U の側の `memberOf` は、その関係から求められます（[3.1.1節](#ch03-tables-and-pages-29b958e)）。リンク属性の値は、内部では参照先のオブジェクトの識別子で保持されています。そのため、U が移動や名前の変更で DN を変えても、リンクは切れずに追随し、LDAP で G の `member` を読むと新しい DN が返ります（[2.4.2節](#ch03-naming-contexts-f45f1ce)の[画面3-7](#ch03-screen-verify-03-11)）。しかし、外部のアプリケーションが DN を文字列として自分の DB に保存している場合、その文字列は自動では更新されません。AD の中のリンクが追随することと、外部の参照が追随することは別であり、外部のシステムでは `objectGUID` で参照するか、DN の変更に合わせて更新する仕組みが必要になります（[2.2.1節](#ch03-directory-identifiers-2595d9d)）。

G から U を外すことと、U そのものを削除することは違います。前者では U は有効なまま残り、G と U の間のリンクだけがなくなります。後者では U が削除済みの状態になり、U に関係するリンクは取り除かれるか、Recycle Bin が有効なら無効の状態で DB に保持されます[[9]](#ch03-ref-9)。リンク値複製は、こうした個々の参照の状態をほかの DC へ送るもので、リンクでない多値属性を属性全体で複製する従来の方式とは違います（[3.1.5節](#ch03-tables-and-pages-32bdbf1)）。U に対する変更ごとの、参照する側からの見え方とその後に考えるべきことは次の表のとおりです。

| 変更 | 対象実体 | 参照側の見え方 | 後続の考慮 |
|---|---|---|---|
| U の同ドメイン改名 | GUID 維持 | G のメンバーの表示 DN が追随 | 外部名キャッシュ |
| U の OU 移動 | GUID/SID 通常維持 | 内部リンクは実体を継続 | GPO と ACL 継承 |
| G から U 削除 | U は有効 | 該当メンバー値なし | リンク状態の複製、旧トークン |
| U 自体削除 | U は削除状態 | 通常検索の関連値が消える | Recycle Bin と復元情報 |
| U の復元 | 元実体を戻す | 方式によりリンク回復が必要 | 親・グループ・時点・権限 |
| U 同じ名前での再作成 | 別 GUID/SID | 古いリンクの代替とは限らない | ACL と外部登録を見直す |

リンクの参照先が削除されたときの扱いには、リンク値の有効・無効の状態、削除情報の保持、back リンクの計算が関わります。LVR が使われていれば、グループから外されたリンク値は、通常の LDAP の読み取りでは見えなくなっても、内部では削除済みの状態の値として一定期間残ります。そのため、グループの `member` に値が見えないからといって、回復に必要な情報がすべて即座に失われたとは限りません。

Recycle Bin がないときの従来の Authoritative Restore では、オブジェクトそのものだけでなく、ほかのオブジェクトからのリンク（たとえば、削除されたユーザーが所属していたグループの `member`）も戻す必要があり、手順が複雑になります。Recycle Bin はこの問題の一部を解決しますが、アプリケーションが外部に持つ参照、すでに発行されたアクセストークン、別の時点のバックアップの内容までは戻しません。そのため、復元した後は、グループのメンバーシップ、親コンテナー、ACL、関係するサービスの動作を確かめる必要があります（[第27章](27-recovery-recycle-bin.md#ch27-overview)）。

ユーザーが実際に属するグループの全体は、`memberOf` を直接読むだけでは得られません。プライマリグループ（通常は Domain Users）は `memberOf` に現れず、グループの入れ子もたどる必要があるからです。さらに、GC の部分属性の制約や、グループのスコープによる制約もあります。そのため、DB の back リンクとして見える値を、Windows のアクセストークンに入るグループの全体と同じものとして扱うことはできません（[第37章 2.3節](37-access-tokens.md#ch37-token-fields)）。

<a id="ch03-deletion-and-links-b67693c" name="ch03-deletion-and-links-b67693c"></a>

#### 3.2.5 ファントムとインフラストラクチャマスター

GC でない DC は、ほかのドメインのオブジェクトを持ちません。それでも、自分のドメインのグループの `member` などが、ほかのドメインのオブジェクトを参照することはあります。このとき DC は、参照先の最小限の情報（DN、GUID、セキュリティ主体であれば SID）だけを持つ内部のレコードを作ります。これがファントムです。ファントムは DB の内部にあるレコードで、LDAP や ADSI からは見えず、直接列挙して管理するものでもありません。LDAP で見える ForeignSecurityPrincipals コンテナーのオブジェクトや、削除済みオブジェクトの tombstone とも別のものです。[[9]](#ch03-ref-9)

ファントムが持つ DN は、参照先がそのドメインで名前の変更や移動、削除をされると古くなります。インフラストラクチャマスターは、自分のファントムの情報を、既定では 2 日ごとに GC の最新の情報と比べ（`HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` の `Days per database phantom scan` で変更できます）、参照先が変わっていれば、変更の内容を持つ infrastructureUpdate オブジェクトを `CN=Infrastructure` の下に作って、すぐに削除します。その tombstone がドメイン内のほかの DC に複製され、受け取った DC はその内容で自分のファントムを更新します。GC は参照先のオブジェクトの部分レプリカそのものを持っているので、このファントムの更新を必要としません。[[9]](#ch03-ref-9)

インフラストラクチャマスターがファントムを更新する流れを[図3-35](#figure-03-data-store-33)に示します。

<a id="figure-03-data-store-33" name="figure-03-data-store-33"></a>

![図3-35 ファントムとインフラストラクチャマスター](../images/03-data-store-33.png)

**図3-35**　ファントムとインフラストラクチャマスター

[図3-35](#figure-03-data-store-33)のように、インフラストラクチャマスターは GC が持つ最新情報と自身のファントムを照合し、参照先の変更を見つけると `infrastructureUpdate` オブジェクトを作成してただちに削除します。この tombstone が同じドメイン内のほかの DC へ複製されることで、各 DC は自身のファントムを最新の名前や SID へ更新します。

インフラストラクチャマスターが GC を兼ねている場合、その DC は他ドメインのオブジェクトの部分レプリカを持つためファントムを作らず、更新の必要を検知できません。その結果、同じドメインの非 GC DC にあるファントムが古いまま残ります。したがって、複数ドメインがあり、GC と非 GC の DC が混在し、Recycle Bin が無効なドメインでは、インフラストラクチャマスターを非 GC の DC に配置します。一方、ドメインのすべての DC が GC である構成、Recycle Bin が有効な構成（削除されたオブジェクトへのリンクがファントムではなく別の状態で DB に残る）、または単一ドメインフォレストでは、GC 上に配置しても支障はありません。「インフラストラクチャマスターを GC に置かない」という原則が当てはまるのは、上記の条件がそろう環境に限られます。[[9]](#ch03-ref-9)[[10]](#ch03-ref-10)

参照がすべてなくなったファントムは、不要な管理情報として回収されます。逆に、内部の参照が残っていれば、オブジェクトの通常のレコードが回収された後も、ファントムとして最小限の情報が残ります[[9]](#ch03-ref-9)。そのため、`Deleted Objects` に見えなくなったことは、内部の参照がすべて消えたことを意味しません。

グループの表示で、ほかのドメインのユーザーの名前が古いままになっている場合は、原因の候補がいくつかあります。参照先のオブジェクトの変更そのもの、その変更が GC の部分レプリカに届いているか、インフラストラクチャマスターによる更新、GC でない DC のファントムの表示、管理ツールのキャッシュを、順に分けて確かめます。同じドメインの中のリンクが正しく追随しているからといって、ほかのドメインへの参照の管理まで正常だとは言えません。

アプリケーション NC にも、NC ごとのインフラストラクチャマスターの役割があります。その役割は、NC の `CN=Infrastructure` オブジェクトの `fSMORoleOwner` が指す DC として記録されています。DNS のアプリケーション NC の役割を持っていた DC が強制的に取り除かれるなどして、存在しない DC を指したままになると、通常の5つの役割の表示では異常が見えないのに、DC の昇格・降格や準備作業が失敗することがあります。役割の状態は、パーティションごとに調べる必要があります（[第14章 2.6節](14-operations-masters.md#ch14-infrastructure-master)）。

実機で確かめる：[4.9.5 読み取りの例：属性とリンク値の複製メタデータ](#ch03-diagnosis-3d9ad69)

<a id="ch03-garbage-collection" name="ch03-garbage-collection"></a>

### 3.3 ガベージコレクション、空間の再利用、デフラグ

前提：[2.7 ログ、チェックポイント、クラッシュ回復](#ch03-log-and-checkpoint)

寿命の過ぎた tombstone は、ガベージコレクションによってデータベースから取り除かれます。取り除かれて空いた領域はデータベース内部で再利用されるため、`ntds.dit` のファイルサイズは自動的には縮みません。物理サイズを減らすにはオフラインデフラグが必要であり、ボリュームの空きと DB 内部の空きは別々に測ります。

<a id="ch03-garbage-collection-90befb3" name="ch03-garbage-collection-90befb3"></a>

#### 3.3.1 ガベージコレクション

ガベージコレクションは、寿命が過ぎて不要になった削除済みのオブジェクトなどを、各 DC が自分のレプリカから回収する処理です。それぞれの DC が、自分の持つ状態と時刻、参照の有無から判断します。[[1]](#ch03-ref-1)[[8]](#ch03-ref-8)

ガベージコレクションは、各 DC で既定では12時間ごとに実行されます。この間隔は `CN=Directory Service` の `garbageCollPeriod` で 1〜168時間の範囲に変えられます（[4.9.6節](#ch03-diagnosis-12063f3)の[画面3-31](#ch03-screen-verify-03-17)では、この属性は未設定です）[[34]](#ch03-ref-34)。1回の実行では、まず寿命の過ぎた tombstone を取り除き、次に不要になったログファイルを削除し、最後にオンラインのデフラグを始めます（[3.3.4節](#ch03-garbage-collection-2818550)）。

古い削除の情報を長く保持するのは、しばらく離れていたレプリカにも削除を届けるため、そして、バックアップから回復したときに、削除済みのオブジェクトが有効なものとして持ち込まれないようにするためです（[3.2.3節](#ch03-deletion-and-links-dcce1a5)）。寿命を極端に短くすると、この削除を安全に伝えられる期間と、回復に使える期間が削られます。ディスクを空けるために寿命を短くすることは、複製と回復の安全性を変える変更です。

寿命とガベージコレクションの間隔には、組み合わせの制約もあります。`tombstoneLifetime` の最小は 2 日で、さらにデータベース層は、寿命がガベージコレクションの間隔の 3 倍以上であることを求めます。たとえばガベージコレクションの間隔が 20 時間なら寿命の最小は 3 日、25 時間なら 4 日です。寿命がこの最小を下回ると、寿命は最小値ではなく既定値（60 日または 180 日）に戻され、このときガベージコレクションの間隔も既定の 12 時間に戻ります。寿命を短くしたつもりが、かえって既定の長さに戻ることになるので、2つの値はこの制約を満たす組み合わせで設定します。[[34]](#ch03-ref-34)

ガベージコレクションは一度に一定の件数を処理し、残りがあれば CPU やほかの処理との兼ね合いを見ながら続きを進めます[[1]](#ch03-ref-1)。1回に処理する件数を固定の値として、性能の計算に使うことはできません。進み具合は、現在の対象の件数、負荷、イベントから判断します。

回収された空間は DB の中の表やインデックスに戻り、後から追加されるデータに使われます。OS にファイルの末尾を返して小さくするわけではありません（[3.3.2節](#ch03-garbage-collection-02a3d98)）。`Deleted Objects` の中のオブジェクトが減ること、DB の中の空き（free space）が増えること、NTDS のファイルが小さくなることは、それぞれ別の現象であり、1つが起きても残りが起きるとは限りません。

空間回収の前後で DB 内部の空きとファイルサイズがどう変化するかを[図3-36](#figure-03-data-store-34)で比較します。

<a id="figure-03-data-store-34" name="figure-03-data-store-34"></a>

![図3-36 回収した空間はファイルの中に残る](../images/03-data-store-34.png)

**図3-36**　回収した空間はファイルの中に残る

[図3-36](#figure-03-data-store-34)から読み取れるように、ガベージコレクションが保持期間の過ぎた tombstone を取り除いても、回収された領域は `ntds.dit` の内部に空き領域として残るだけで、ファイルサイズ自体は変わりません。続けて動くオンラインデフラグも内部のページ配置を整える処理であり、ファイルを縮小することはありません。ファイルサイズが減り得るのは DB を作り直すオフラインデフラグを実行した後だけであり、実際にどれだけ縮むかは元の断片化の度合いによります（3.3.4節）。

<a id="ch03-garbage-collection-02a3d98" name="ch03-garbage-collection-02a3d98"></a>

#### 3.3.2 空間の成長と再利用

DB の空間を使うものは多いです。オブジェクトの追加、属性値の増加、インデックスの追加、GC になることによる部分レプリカの追加、オブジェクトごとに異なるセキュリティ記述子、リンクの増加、保持期間中の削除済みオブジェクト、トランザクションログが、それぞれ空間を使います。そのため、ユーザーの数だけから DB のサイズを予測することはできません。同じ 10万人のドメインでも、多値属性の量、写真の有無、グループの数と大きさ、独自に追加した属性、インデックス、フォレストのドメインの数（GC が持つ部分レプリカの量）によって、DB の大きさも負荷も変わります。

オブジェクトを削除した直後は、ほかの DC へ削除を伝えるために削除済みの状態でしばらく保持され、保持期間が過ぎた後のガベージコレクションで内部の空間が回収されます（[3.2.1節](#ch03-deletion-and-links-987d2c4)、[3.3.1節](#ch03-garbage-collection-90befb3)）。回収した空間は新しいレコードなどに再利用されるため、ファイル自体のサイズは維持されます。ファイルを物理的に縮小するにはオフラインのデフラグで DB を作り直す必要があり（[3.3.4節](#ch03-garbage-collection-2818550)）、削除直後に `ntds.dit` の大きさが変わらなくても通常の動作です。

大量に削除した後に新しいオブジェクトを追加したとき、ファイルがどれだけ大きくなるかは、回収された空間が DB のどこにあるか、それが再利用できるか、インデックスの状態、削除済みオブジェクトがまだ残っているかによって変わります。削除した件数と追加した件数から、ファイルの大きさを単純に予測することはできません。

回収された空間がどこでも使えるわけではないのは、ESE が空間を、DB、表、インデックス、Long Value ツリーという所有の階層で管理しているからです。あるインデックスで空いたページは、まずそのインデックスの空間として残り、別のインデックスがすぐに使える共通の空きになるとは限りません。必要な大きさのまとまった空間がその所有の階層になければ、ESE は親の階層に空間を求め、DB 全体にも使える空間がなければ、DB のファイルが大きくなります。[[1]](#ch03-ref-1)

たとえば、属性 A の大きな値を削除して空間が生じても、同時に属性 B のタプルインデックス（中間一致の検索に使うインデックス）を作る処理が、別の場所に別のまとまりの空間を求めれば、ファイルは一時的に大きくなることがあります。削除した件数が増えているのにファイルも大きくなっている、という状況だけでは、削除に失敗したとは言えません。

インデックスはキーの順序で並んでいるので、ページがいっぱいになって分割されるときも、値はキーの順序で決まる位置に置かれます。隣のページに空きがあるからといって、どのページにでも値を置けるわけではありません。検索の速さを保つためのキーの順序やページの所有と、ファイルをできるだけ小さく保つことは、別の目的です。オンラインのデフラグはこの内部の空間の使い方を改善し、オフラインのデフラグはファイルシステムへ返せる空間を作る、という違いがここから生じます（3.3.4節）。

大量の更新をするときは、バージョンストアの後処理が追いつくか、インデックスの保守がどれだけ発生するか、長い値の空間がいつ再利用できるかを合わせて見ます。100MB や数 % といった固定のしきい値は使わず、現在公開されているイベントと、実際のリソースの使用量で判断します（[3.6.2節](#ch03-version-effects-dae4095)）。

<a id="ch03-garbage-collection-76d9c02" name="ch03-garbage-collection-76d9c02"></a>

#### 3.3.3 ボリュームの空きとデータベースの内部の空き

ディスクの空きには、2つの別の尺度があります。OS から見えるボリュームの空きは、新しいファイル、ファイルの拡大、ログなどに使える DB の外側の空間です。一方、`ntds.dit` の内部の空き（white space）は、表、インデックス、Long Value などが再利用する DB の内側の空間です。内部に空きがあっても、必要な所有の階層やまとまりの大きさに合わなければ、ファイルは大きくなり得ます（[3.3.2節](#ch03-garbage-collection-02a3d98)）。

ディスクの空きを監視するときは、DB のファイルだけでなく、ログ、一時領域、バックアップ、オフラインのデフラグや形式の変換で一時的に必要になる別のファイルも対象に含めます。500MB や 1GB、または20% といった固定の最低限の空きは、数十 GB 以上の DB、32KB ページへの対応、インデックス、GC、バックアップ、一時的な再構築、復旧にかかる時間を含めて考える設計では、十分な容量の保証になりません（[3.6.2節](#ch03-version-effects-dae4095)）。必要な容量は、DB の増加の速さ、復旧にかかる時間、GC の追加、インデックスの再構築、ページ形式の移行を含めて見積もります。容量の余裕が何のために必要かは、次の表のとおりです。[[1]](#ch03-ref-1)

| 余裕 | 何に必要か |
|---|---|
| DIT の外部空間 | 新規値・ページ・表・インデックスの成長 |
| ログ空間 | 元更新・複製・長いトランザクション |
| 一時 DB 空間 | インデックス構築・一時処理 |
| DB 内部の空き（white space） | 削除・縮小後の再利用 |
| オフライン保守空間 | 別の再構築ファイル用の領域 |
| バックアップ空間 | 信頼できる複数世代の保管と復元試験 |
| 回復用余裕 | 暴走・復元・GC 再構成時のピーク |

空きが急に減った場合は、ログ、DB、一時領域、バックアップのどれが増えたのかを分けて調べます。内部の空きを測るためだけに、本番の DC で不要なオフラインの保守を行うのではなく、まず、イベント 1646 のようなサポートされた観測と、ふだんの増加の速さの記録で判断します。

実機で確かめる：[4.6.1 ntdsutil の files info と Get-Volume で ボリュームの空きの違いを確認する](#ch03-screen-verify-03-18-section)、[4.6.4 ガベージコレクション後の内部空きとオンラインデフラグを確認する](#ch03-observe-gc-online-defrag)

<a id="ch03-garbage-collection-2818550" name="ch03-garbage-collection-2818550"></a>

#### 3.3.4 オンラインとオフラインのデフラグ

オンラインのデフラグ（空間の整理）は、AD DS を動かしたまま、DB の中の断片化、空いたページ、Long Value やインデックスの空間を、再利用しやすいように整える処理です。ガベージコレクションに続いて始まり（[3.3.1節](#ch03-garbage-collection-90befb3)）、AD DS が動いている間に行うので、ほかの要求とリソースを分け合い、優先度の兼ね合いの中で進みます。ファイルを小さくして空いた領域を OS に返すわけではないので、削除の後に DB の中の空き（free space）が増えても、`ntds.dit` は小さくなりません。これはこの処理の性質であって、失敗ではありません（[4.6.4節](#ch03-observe-gc-online-defrag)の[画面3-24b](#ch03-screen-verify-03-12-b)）。

オフラインのデフラグ（再構築）は、DB の内容を別のファイルに書き出して作り直すことで空間を詰め、不要な空間をファイルシステムへ返します。そのため、AD DS を止める時間、新しいファイルを作るための作業用の空間、事前の確かなバックアップ、現在のログやチェックポイントと DB の整合、置き換えて再起動した後の確認が必要になります。性能を上げるために定期的に行う作業ではなく、ファイルを本当に小さくする必要があるか、DC を作り直すほうが安全ではないかを考えたうえで選びます。壊れたデータの修復や、32KB 形式への変換、スキーマの巻き戻しの手段でもありません（実機での実行例は[4.6.2節](#ch03-screen-verify-03-19-section)）。[[1]](#ch03-ref-1)[[6]](#ch03-ref-6)

32KB のページ形式への移行は、従来のオフラインのデフラグとは別のものです。上書きアップグレードした DC は既存の 8k 形式の DB を使い続けるため、圧縮や修復のコマンドを実行しても 32k 対応形式にはなりません（[第4章 2.2節](04-database-32k-pages.md#ch04-database-states)）[[6]](#ch03-ref-6)。

保守の目的ごとに、使う手段と、あわせて確かめる点を次の表に示します。

| 保守目的 | 使う手段 | あわせて確かめる点 |
|---|---|---|
| 内部空きの再利用 | オンラインのデフラグ（ガベージコレクションに続いて動く） | 現在の負荷 |
| OS へファイル容量を返す | オフラインのデフラグ（別のファイルへ DB を作り直す） | AD DS の停止時間と、作業用の空き容量 |
| 壊れた DB の回復 | 健全なレプリカまたはバックアップからの復元 | サポートの条件 |
| 古い DC の更新 | OS の更新、または新しい DC の昇格 | DB の作成経路（上書きアップグレードした DC の DB は 8KB 形式のまま） |
| 32KB ページの任意機能 | 任意機能の有効化 | 全 DC の適格性、[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）・フォレスト機能レベル（FFL）、復元の互換 |
| オブジェクトの誤削除 | Recycle Bin の有効化と復元 | 削除からの経過日数が寿命の範囲内か |

実機で確かめる：[4.6.2 ntdsutil の compact で別のフォルダーに DB を作り直す](#ch03-screen-verify-03-19-section)

<a id="ch03-quotas-and-operational-attributes" name="ch03-quotas-and-operational-attributes"></a>

### 3.4 クォータ、動的オブジェクト、ログオン時刻

前提：[2.2 オブジェクトと DC の識別子](#ch03-directory-identifiers)

DSA は、すべてのデータを同じ規則で保存し、複製するわけではありません。所有者ごとにオブジェクトの数を制限するクォータ、期限が来ると自動的に消える動的オブジェクト、複製を抑えて記録するログオン時刻の属性は、それぞれ特別な規則を持ちます。

<a id="ch03-quotas-and-operational-attributes-c0df492" name="ch03-quotas-and-operational-attributes-c0df492"></a>

#### 3.4.1 所有者ごとのオブジェクトクォータ

ディレクトリのクォータは、オブジェクトの所有者の SID ごとに、その NC の中で所有できるオブジェクトの数を制限する仕組みです。ある主体が大量のオブジェクトを作ってディレクトリを埋め尽くすことを防ぎます。名前は似ていても、LDAP の検索で返す件数の制限、ESE のページサイズ、ユーザーがドメインに参加させられるコンピューターの数の既定の制限、ファイルシステムのディスククォータとは、まったく別の仕組みです。[[1]](#ch03-ref-1)

クォータは、対象の NC の `NTDS Quotas` コンテナーに、割り当てを表す `msDS-QuotaControl` オブジェクトを置いて設定します。このオブジェクトは、対象の主体の SID を `msDS-QuotaTrustee` に、割り当てる量を `msDS-QuotaAmount` に持ちます。`NTDS Quotas` コンテナーは、NC のルートの `wellKnownObjects` に場所が記録されている既知のコンテナーの1つです（[2.4.4節](#ch03-naming-contexts-3822477)）[[53]](#ch03-ref-53)。`NTDS Quotas` コンテナー自身には、割り当てのない主体に使う既定値の `msDS-DefaultQuota` と、削除済みオブジェクトをどれだけの重みで数えるかを表す `msDS-TombstoneQuotaFactor` があります（[4.9.6節](#ch03-diagnosis-12063f3)の[画面3-31](#ch03-screen-verify-03-17)）。既定では `msDS-DefaultQuota` は未設定（無制限）、`msDS-TombstoneQuotaFactor` は `100`（削除済みオブジェクトも100% の重みで計上）です[[1]](#ch03-ref-1)。

主体に実際に適用される上限は、その主体に直接割り当てた値だけでなく、所属するグループに割り当てた値や、既定の値、例外の影響も受けます。1つの主体に、個別の割り当てと、所属するグループへの割り当てが複数当てはまる場合、当てはまる割り当てのうち最も大きい値が実効値になります[[1]](#ch03-ref-1)。所属するすべてのグループの割り当てを足し合わせるわけではありません。割り当てがひとつもなければ、NC の既定値が使われます。また、Domain Admins と Enterprise Admins のメンバーはクォータの対象から外れるので、「既定のクォータがあるからすべての主体に同じ上限がかかる」とは言えません。

削除済みのオブジェクトも、`msDS-TombstoneQuotaFactor` の重みに従って使用量に数えられるため、削除した直後に使用量がゼロに戻るとは限りません。たとえば重みを50% とすると、同じ主体が所有する削除済みオブジェクト2つが通常のオブジェクト1つ分として計上されます（これは保持期間中も所有量に数えられることを示す計算例であり、本番の推奨値とは別です）。実際の数え方と適用は Recycle Bin の状態なども含めて環境ごとに確かめます。また、使用量は作成者ではなく所有者ごとに集計されるため、クォータ超過の原因を調べるときは作成件数ではなく所有者の変更履歴と削除済み分も合わせて確認します。

<a id="ch03-quotas-and-operational-attributes-d349019" name="ch03-quotas-and-operational-attributes-d349019"></a>

#### 3.4.2 クォータが判定される場面

クォータが判定されるのは、元の更新（originating update）を受け付ける DC です。その DC は、作成、削除、再アニメーション、所有者の変更などが実効のクォータにどう影響するかを判定し、上限を超える更新を拒否します。一方、ほかの DC で受け付けられて複製で届いた更新を、受け取った側が同じ上限で拒否することはありません。複製は、元の DC で受け付けられた更新をすべての DC にそろえる仕組みだからです。複製の後も所有量は数えられますが、それは使用量の記録が進むだけで、元の更新のときに要求者の実効のクォータを判定することとは別の処理です。したがって、クォータは新しい更新を制限する仕組みであって、DC の間の整合を判断する手がかりにはなりません。次の表は、操作ごとに使用量がどう変わるかと、診断で注意する点を並べたものです。[[1]](#ch03-ref-1)

| 操作 | 使用量との関係 | 診断上の注意 |
|---|---|---|
| Create | 新しい所有者に量が増える | 要求者の権限・実効値・例外 |
| Delete | tombstonefactor で量が残る場合 | 即座に完全ゼロとは限らない |
| Restore/Reanimate | 有効実体へ戻る量 | 削除状態からの再計算 |
| Owner transfer | 主体間の使用量が変わる | 作成者件数だけでは追跡不可 |
| 複製による更新 | 受信側でも所有数の集計が進む | 発生元での上限判定と混同しない |
| 管理者免除 | 一般上限と違う | 厳しい default だけで全作成を止めない |

クォータを判定する DC と、複製で届いた更新の扱いの違いを[図3-37](#figure-03-data-store-35)に示します。

<a id="figure-03-data-store-35" name="figure-03-data-store-35"></a>

![図3-37 クォータを判定する DC](../images/03-data-store-35.png)

**図3-37**　クォータを判定する DC

[図3-37](#figure-03-data-store-35)のように、クライアントからオブジェクト作成要求を受け取った DC-A は実効のクォータを判定し、上限を超えていれば拒否し、範囲内であればコミットして受け付けます。こうして受け付けられた更新が複製で DC-B へ届いたとき、DC-B は同じクォータ上限を理由に複製を拒否することはありません。ただし DC-B でも所有数の集計は更新されるため、複製の後も使用量は正確に追跡されます。

DNS や DHCP では、1つのサービスの主体が多数のレコードを所有することがあります。たとえば DHCP サーバーがクライアントの代わりに DNS レコードを登録すると、レコードの所有者は DHCP サーバー側の主体になります。そのため、利用者の数から「1人10個」のような固定の値を決めて、すべての環境に当てはめることはできません。DC が登録するサービス（[SRV](../GLOSSARY.md#term-srv)）レコード、複数の NIC、DHCP による代理の更新、削除の保持、再登録の量を実際に測ってから値を決めます。

クォータを検討する対象は、DNS の動的登録、DHCP、プリンターの公開など、オブジェクトを大量に作れる機能を使う主体です。ただし、値を厳しくしすぎると、DC、サービス、インストール処理による正当な作成まで止めてしまいます。複製で届く更新にはクォータの上限は適用されないので、新しい DC や GC が複製でレプリカを受け取る処理が止まることはありません。変更の計画は、実効の値、例外、イベント、現在の所有の状態を読んでから立てます。

<a id="ch03-quotas-and-operational-attributes-e97591e" name="ch03-quotas-and-operational-attributes-e97591e"></a>

#### 3.4.3 期限が来ると消える動的オブジェクト

AD に置くのに向いているのは、意味がはっきりしていて、多くのシステムで共有すると役に立ち、複製の遅れを許容できるデータです。すべての拠点が毎秒書き換えるような頻度の高い測定値や、巨大なバイナリーは、格納できるとしてもドメイン NC に置くべきではありません。値が意味を持つ期間が複製の遅れより短ければ、ほかの DC に届くころには古くなっているうえ、書き換えのたびに複製の通信が発生するからです。

`dynamicObject` は、有効期間（TTL）を持つエントリを作るための補助クラスです。`entryTTL` は残りの秒数を返す計算属性（constructed attribute）で、実際には、絶対的な破棄の時刻を持つ system-only の属性から計算されます。そのため、`entryTTL` を読んで残りの秒数を知ることはできても、もとの system-only の時刻をクライアントが直接書き換えられるわけではありません。期限を延ばすには、refresh の拡張操作などで TTL を更新します。この拡張操作の OID は `1.3.6.1.4.1.1466.101.119.1` で、rootDSE の `supportedExtension` に載ります。`dynamicObject` の OID は `1.3.6.1.4.1.1466.101.119.2`、`entryTTL` の OID は `1.3.6.1.4.1.1466.101.119.3` です[[12]](#ch03-ref-12)。

クライアントが停止したり、通信が途絶えたり、更新に失敗したりして期限を過ぎれば、エントリは自動的に消えます。作成のときにクライアントが値を指定しなければ、既定の TTL が与えられます。`CN=Directory Service` の `msDS-Other-Settings` にある既定の TTL（`DynamicObjectDefaultTTL`）は `86400` 秒（1日）、最小値（`DynamicObjectMinTTL`）は `900` 秒（15分）です（実機確認は[4.9.6節](#ch03-diagnosis-12063f3)の[画面3-31](#ch03-screen-verify-03-17)）[[48]](#ch03-ref-48)。SDK の資料ではこの2つの名前を `DynamicObjectDefaultTTLSeconds`／`DynamicObjectMinTTLSeconds` としていますが、Windows Server 2025 の DC で読んだ `msDS-Other-Settings` の値は `Seconds` の付かない名前です（[画面3-31](#ch03-screen-verify-03-17)）[[48]](#ch03-ref-48)。

クライアントが要求できる TTL は 1〜31,557,600 秒（1年）で、この範囲は `entryTTL` の属性定義の `rangeLower` と `rangeUpper` で強制されます。設定した最小値より小さい TTL を要求すると、最小値に置き換えられます（Windows Server 2025 の DC で `entryTTL` に `10` を指定して動的オブジェクトを作ると、読み返した `entryTTL` は `900`、`msDS-Entry-Time-To-Die` は作成の15分後の時刻で、20秒後には `880` に減っていました）。最大値を設定する項目はなく、`rangeUpper` が上限になります。サーバーは要求と違う TTL を返すことがあるので、クライアントは返された値を refresh の周期に使います。[[48]](#ch03-ref-48)

TTL を持つかどうかは作成時に決まり、作成後に静的なエントリと動的なエントリを相互変換する操作はサポートされていません。また、親だけが期限で消えて子が取り残されるのを防ぐため、動的なエントリの下に静的なエントリを作ることも禁止されています。さらに、動的なエントリを置けるのはドメイン NC とアプリケーション NC に限られ、構成 NC とスキーマ NC は配置対象外です。[[12]](#ch03-ref-12)

動的なエントリは、期限が来ると tombstone を残さずに消えるので、通常の削除のような回復の手順や、tombstone lifetime の監視の対象にはなりません。動的なエントリを使うアプリケーションは、定期的な refresh が止まる原因（アプリケーションの停止、ネットワークの分断、接続先の DC の変化、複製の遅れ）を考えておく必要があります。期限のあるデータを、永続的なアカウントの情報の代わりに使ってはいけません。

`dynamicObject` の TTL は、Recycle Bin の削除済みオブジェクトの寿命、DNS レコードの TTL、Privileged Access Management（PAM）の期限付きのグループメンバーシップ、Kerberos のチケットの有効期間とは、別々の仕組みです。どれも「TTL」や「寿命」と呼ばれますが、設定する場所も、期限が来たときに起きることも違います。次の表は、本章と関連する章に出てくる「時間」の種類を、対象と意味で比べたものです。表中のユニバーサルグループメンバーシップキャッシュ（UGMC）は、DC が GC から得たグループの SID の一覧をキャッシュする仕組みです（[第15章 2.5節](15-global-catalog.md#ch15-ugmc)）。

| 時間の種類 | 対象 | 意味 |
|---|---|---|
| `entryTTL` | Dynamic オブジェクト | エントリが残る時間 |
| `tombstoneLifetime` | 削除状態 | 削除伝播と回復安全性 |
| `msDS-deletedObjectLifetime` | Recycle Bin の段階 | 属性などを保持する回復可能段階 |
| DNS TTL | DNS 応答キャッシュ | レコードの応答を保持する期間 |
| Kerberos lifetime | チケット | 認証情報の有効期間 |
| UGMC 鮮度許容期間 | DC の SID 一覧 | 取得した認可情報の鮮度 |

アプリケーション NC でレプリカの配置を絞り、動的オブジェクトを組み合わせても、AD がリアルタイムの分散データベースの代わりになるわけではありません。複製の遅れと、DC ごとの値の違いは残るからです。

実機で確かめる：[4.7.2 動的オブジェクト（dynamicObject）の作成と entryTTL を確認する](#ch03-observe-dynamic-object-ttl)

<a id="ch03-quotas-and-operational-attributes-893016c" name="ch03-quotas-and-operational-attributes-893016c"></a>

#### 3.4.4 lastLogon と lastLogonTimestamp

アカウントが使われていないかを調べるときに使う属性は2つあり、性質が違います。`lastLogon` は、認証を処理した DC がその DC の上だけで記録する値で、ほかの DC へは複製されません。そのため、全 DC を通しての最後の利用を知るには、すべての DC の値を集めて最も新しいものを選ぶ必要があります。`lastLogonTimestamp` は複製されますが、複製の負荷を抑えるため、ログオンのたびには更新されず、前の値から一定の間隔が過ぎたときにだけ更新されます。`lastLogon` を読んだ値は接続先の DC だけの値、`lastLogonTimestamp` を読んだ値は複製された近似値なので、どちらの属性を読んだかによって、値の意味が違います。[[1]](#ch03-ref-1)

`lastLogon` と `lastLogonTimestamp` の値が DC ごとにどう違うかを、[図3-38](#figure-03-data-store-36)で比較します。

<a id="figure-03-data-store-36" name="figure-03-data-store-36"></a>

![図3-38 lastLogon と lastLogonTimestamp の違い](../images/03-data-store-36.png)

**図3-38**　lastLogon と lastLogonTimestamp の違い

[図3-38](#figure-03-data-store-36)のとおり、認証を処理した1台目の DC ではログオン直後に `lastLogon` と `lastLogonTimestamp` の両方が更新されますが、この時点では2台目の DC の値は変わりません。複製が完了すると2台目の DC には `lastLogonTimestamp` だけが伝わり、`lastLogon` は記録のないまま（値が 0 の場合の表示で、日本時間では `1601/01/01 9:00:00`）とどまります。

`lastLogonTimestamp` は、成功したログオンのたびに時刻をドメイン全体へ複製すると負荷が大きくなるため、更新を間引いています。ログオンの際、DC は `msDS-LogonTimeSyncInterval`（既定14日）から最大5日のランダムな割合を差し引いた日数を基準間隔として求め、現在の `lastLogonTimestamp` が「現在時刻 − この基準間隔」より古い場合にだけ値を更新します（更新が特定の日に一斉に集中しないようにランダムな短縮を入れています）[[29]](#ch03-ref-29)。この仕組みにより、既定の構成では前回の値から 9〜14日が経過した後の最初のログオンで更新されます[[29]](#ch03-ref-29)[[31]](#ch03-ref-31)。そのため、`lastLogon` が DC ごとの正確な記録であるのに対し、`lastLogonTimestamp` は長い期間使われていないかを大まかに把握するのに向いた値であり、値が数日古いことはその日から使われていないことを意味しません。

`lastLogonTimestamp` の値は、利用者本人の対話型サインイン以外でも更新されます。Kerberos の Service-for-User（S4U。サービスが利用者の代わりにチケットを取る仕組み）でも更新されるので、本人がサインインしていなくても値が新しくなることがあり、DC の時刻が未来にずれていれば、値が未来の時刻になることもあります[[30]](#ch03-ref-30)。

値がない場合は、新しいアカウント、一度も使われていないアカウント、機能を導入する前の履歴などが考えられます。

現在のビルドのすべての認証の経路が同じきっかけで値を更新するかどうかは、公開された情報からは分かりません。また、どちらの属性からも、特定のユーザーがあるサービスに最後にアクセスした正確な時刻を再構成することはできません。それが必要なら、監査ログを使います。

アカウントの利用状況を調べるときに使える属性や記録と、それぞれの用途と限界は次のとおりです。

| 属性・記録 | 用途 | 限界 |
|---|---|---|
| `lastLogon` | DC ローカルのログオン時刻 | 一 DC だけで全体の最終を知れない |
| `lastLogonTimestamp` | 複製される近似的利用時刻 | 更新間引き、認証経路、欠落 |
| `pwdLastSet` | パスワード更新 | 実サービス利用の最終時刻ではない |
| `whenCreated` | 実体作成 | 最近作って未利用かの補助 |
| 認証監査 | 具体的な方式・主体・時刻 | 保存期間、監査設定、対象 DC |
| 業務所有者の確認 | 使う理由・予定 | AD の一属性で自動判定しない |

`lastLogonTimestamp` は未使用アカウントを探すのに便利ですが、値が古いことだけを理由にすぐ削除してよいわけではありません。サービスアカウントやコンピューターアカウントは、人が対話的にサインインしなくても使われていることがあり、年に一度しか使わない業務のアカウントもあります。長期の休職者、まれにしか動かないバッチ、災害対策用のアカウント、証明書による認証、S4U のように、使われ方によって値が更新されるきっかけも違います。そのため、未使用かどうかは、時刻の属性、利用の周期、認証の方式、監査ログ、パスワードの変更日、アカウントの種類、所有者への確認を組み合わせて判断します。削除の前に、まず無効にして影響を見る段階を設けるかどうかは、業務と回復の要件によって決めます。

実機で確かめる：[4.7.1 サインインの前後と複製の後の lastLogon・lastLogonTimestamp（2台の DC の比較）](#ch03-screen-verify-03-09-a-section)、[4.9.6 読み取りの例：寿命とクォータの設定](#ch03-diagnosis-12063f3)

<a id="ch03-backup-and-restore" name="ch03-backup-and-restore"></a>

### 3.5 バックアップと復元

前提：[2.7 ログ、チェックポイント、クラッシュ回復](#ch03-log-and-checkpoint)

ログによるクラッシュ回復（[2.7.8節](#ch03-log-and-checkpoint-9604071)）は、DB とログがそろって残っていることが前提です。ファイル自体が失われた場合やデータを過去の状態に戻す場合はバックアップから復元する必要があり、データストアの整合性を保つための固有の条件が課されます（復元の手順と Recycle Bin による復元は[第27章](27-recovery-recycle-bin.md#ch27-overview)）。

<a id="ch03-backup-and-restore-f73d22f" name="ch03-backup-and-restore-f73d22f"></a>

#### 3.5.1 AD に対応したバックアップ

バックアップを取っている間にも変更は続くので、取得した DB のイメージと、それを整合した状態にするためのログやメタデータが組になって、初めて復元に使えます。動作中の DB の、ある時点のファイルをそのままコピーしただけでは、この組になりません。コピーしたものの組み合わせごとに、それで復元できると考えてはいけない理由を次に示します。[[5]](#ch03-ref-5)[[7]](#ch03-ref-7)

| コピーしたもの | 復元できると仮定できない理由 |
|---|---|
| 動作中の DIT だけ | 途中 flush・必要ログ・OS 状態が揃わない可能性 |
| DIT と見かけ上新しいログだけ | 回復に必要なログ世代が欠ける可能性 |
| 別 DC のログと DIT | インスタンス・世代・識別子が一致しない |
| checkpoint だけ | 操作データと DB を持たない |
| 最も新しい OS バックアップ | 内容の信頼性・ページ形式・AD 対応方式かを確認 |
| GC のバックアップだけ | 他ドメインの完全秘密・データを復旧できるとは限らない |
| 旧8k バックアップ | 32k 有効後の通常復元には形式条件がある |

通常のファイルコピーと AD に対応したバックアップの違いを[図3-39](#figure-03-data-store-37)で比較します。

<a id="figure-03-data-store-37" name="figure-03-data-store-37"></a>

![図3-39 ファイルのコピーと AD に対応したバックアップ](../images/03-data-store-37.png)

**図3-39**　ファイルのコピーと AD に対応したバックアップ

[図3-39](#figure-03-data-store-37)が示すように、稼働中の `ntds.dit` を通常のファイルコピーで取得しようとすると使用中エラーで失敗し、仮に写し取れたとしても DB のイメージとログやメタデータの整合が取れません。一方、AD に対応したバックアップは静止点を作って整合した状態を取り出すため、DB イメージとログの組を保ったまま復元に使えます。復元時には invocation ID の更新といった AD 固有の処理もあわせて行われます（[2.2.3節](#ch03-directory-identifiers-1f17fad)）。

実機で確かめる：[4.8.1 動作中の ntds.dit はふつうにはコピーできない](#ch03-screen-verify-03-10-section)

<a id="ch03-backup-and-restore-2d223c3" name="ch03-backup-and-restore-2d223c3"></a>

#### 3.5.2 復元の種類

復元にはいくつかの種類があり、目的が違います。[Non-Authoritative Restore](../GLOSSARY.md#term-nonauthoritative-restore)（権限のない復元）は、復元した DC をほかの健全なレプリカに追いつかせるための回復で、復元の後に複製で新しい変更を受け取ります。Authoritative Restore は、復元したデータのうち選んだオブジェクトを、復元後の複製でほかの DC より優先させる特別な処理で、誤って削除したオブジェクトを戻すときなどに使います。フォレスト回復はさらに規模の大きい処理で、信頼できる時点を選び、フォレストのルートドメインから順に各ドメインの書き込み可能な DC を回復し、[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）、DNS、SYSVOL、資格情報、GC、残りの DC を作り直します。[[7]](#ch03-ref-7)

1台の DC の Non-Authoritative Restore は、その DC をほかの健全な DC に追いつかせるための仕組みであり、業務上の誤った変更をフォレスト全体から取り消す手段ではありません。誤った変更はすでにほかの DC に複製されているので、復元した DC も複製でその変更を受け取り直すからです。フォレスト全体を以前の時点に戻す場合も、戻るのは AD のデータだけです。外部のシステムの ACL、残っている古い SID、サービスの秘密情報、端末のドメイン参加の状態、アプリケーションの登録は、それぞれ別に扱う必要があります。

複数のドメインがあるフォレストを回復するときは、GC にも注意が要ります。復元した GC が持つほかのドメインの部分レプリカが、そのドメインを回復した時点より新しいと、回復後のドメインには存在しないオブジェクトが GC に残ります（残留オブジェクト）。そのため、フォレスト回復では、復元した DC が GC だった場合は、復元の後すぐに GC の役割を外し、部分レプリカを捨てさせます[[7]](#ch03-ref-7)。フォレストのドメインが1つだけなら、この手順は必要ありません。

ここまでに出てきた回復の用語は似ていますが、対象も目的も違います。ESE の層の回復（[2.7.8節](#ch03-log-and-checkpoint-9604071)）と AD の層の復元について、対象・目的・取り違えやすい点は次の表のとおりです。

| 用語 | 主要な対象 | 目的 | 取り違えてはいけないもの |
|---|---|---|---|
| Soft 回復 | DB と必要なログの組 | 不正常終了後のローカル整合 | 物理破損の万能修復 |
| Hard 回復 | バックアップから戻した DB とログ | 復元セットの整合 | 破損した DB を強制修復する一般名 |
| DB 修復（repair） | 破損データへの特別処理 | データ損失を伴い得る回復 | 通常の安全なログ再生 |
| Non-Authoritative Restore | DC の適切なバックアップ | 他健全レプリカから追随 | その DC の古い値を全体へ優先 |
| Authoritative Restore | 選択した復元データ | 特別な複製優先の回復 | ESE の hard 回復と同一 |
| フォレスト回復 | 信頼できる全体回復計画 | 各ドメイン・役割・秘密・DNS・SYSVOL の再建 | 一台の DB ファイル交換 |

表に挙げた回復の用語は、ESE の層と AD の層に分けて整理できます（[図3-40](#figure-03-data-store-38)）。

<a id="figure-03-data-store-38" name="figure-03-data-store-38"></a>

![図3-40 回復の用語：ESE の層と AD の層](../images/03-data-store-38.png)

**図3-40**　回復の用語：ESE の層と AD の層

[図3-40](#figure-03-data-store-38)のように、データベースファイルとトランザクションログを扱う ESE の層の回復と、複製やオブジェクトの世代管理を扱う AD の層の回復は別の概念です。それぞれに表で整理したような取り違えやすい点があり、ESE の層でデータベースが開ける状態になっても、AD の層で必要な復元処理や整合確認を省くことはできません。

ESE の DB が clean の状態になったことは、DB を整合した状態で開けることを示すだけです。復元した DC が、同じ invocation ID で古い USN を使い直さないこと、正しい複製の世代と RID を使うこと、GC の部分レプリカが一致していることまでは示しません（[2.2.3節](#ch03-directory-identifiers-1f17fad)）。AD に対応した回復では、ESE の回復に加えて、DSA と複製の側の処理が必要になります。[[7]](#ch03-ref-7)

<a id="ch03-backup-and-restore-fd3da69" name="ch03-backup-and-restore-fd3da69"></a>

#### 3.5.3 バックアップが復元に使える条件

バックアップが本当に使えるかは、1つの条件だけでは判断できません。バックアップの品質を5つの観点に分けて、それぞれで確かめることは、次の表のとおりです。

| 軸 | 必要な確認 |
|---|---|
| 内容の信頼性 | 誤削除・侵害・破損が起きる前のデータか |
| ローカル整合 | AD を理解したバックアップで DB・ログ・システム状態が揃うか |
| 分散整合 | 復元時の他 DC、NC、GC 部分レプリカ、削除寿命を扱えるか |
| 形式互換 | DC OS、8k／32k 形式、任意機能状態、バックアップ製品が合うか |
| 業務復旧 | DNS、SYSVOL、FSMO、資格情報、依存サービスまで戻せるか |

バックアップのファイルが開けることは、この5つをすべて満たすことを意味しません。特に侵害を受けた場合は、最後に成功したバックアップが、攻撃者による変更をすでに含んでいるかもしれません。そのため、復元の試験では、サービスが起動することだけでなく、選んだ時点が侵害の前であり、内容が信頼できることを示す必要があります。

バックアップのジョブが成功したことと、隔離した環境で復元したときに DSA が正しく動き、DNS、SYSVOL、役割、認証、GC が整合することも、別の検証です。フォレスト回復では、信頼できる時点、各ドメイン、RID と秘密情報、役割、部分レプリカを、決められた順序で扱う必要があります（[3.5.2節](#ch03-backup-and-restore-2d223c3)）。[[7]](#ch03-ref-7)

Windows Server 2025 で 32KB ページを有効にした後は、フォレスト全体を戻すフォレスト回復を除き、通常の DC の復元に使えるのは 32KB 形式のバックアップだけになります（[第4章 2.4.5節](04-database-32k-pages.md#ch04-irreversibility-and-recovery-cbf6260)）。OS が 2025 でも、上書きアップグレードした DC の DB は 8KB の形式なので、そのバックアップは 32KB 形式ではありません。そのため、バックアップの取得日、OS のバージョン、スキーマのバージョン（91）だけでは、復元に使えるかどうかは決まりません。バックアップごとに DB の形式と任意機能の状態を記録し、実際に復元できるかを試験で確かめておく必要があります。[[6]](#ch03-ref-6)

形式のほかに、バックアップの古さにも条件があり（[3.2.3節](#ch03-deletion-and-links-dcce1a5)）、32KB ページを有効にする前後で使えるバックアップの条件も変わります（[第4章 2.4節](04-database-32k-pages.md#ch04-irreversibility-and-recovery)）。

バックアップが取れているかは、NC ごとに記録される値で監視できます。標準のバックアップ API を呼ぶ製品でシステム状態をバックアップするたびに、各 NC の `dSASignature`（DSA Signature）が更新されます。この属性は複製されます。DC はこの値を監視します。書き込み可能なドメイン NC やアプリケーション NC が一定の日数バックアップされていなければ、イベント 2089 を NC ごとに 1 日 1 回記録します。記録先は Directory Service ログで、ソースは NTDS Replication、カテゴリは Backup です[[44]](#ch03-ref-44)。データベースのファイルを単にコピーしただけでは、この値は更新されません[[45]](#ch03-ref-45)。NC ごとの最後のバックアップの状態は、`repadmin /showbackup` で確かめられます[[45]](#ch03-ref-45)。

Windows Server 2025 の DC で `repadmin /showbackup` を実行すると、NC ごとに `dSASignature` の属性メタデータが1行ずつ表示されます。最後のバックアップから21日たった状態で読むと、5つの NC の行はどれも同じ日時で、`Originating DSA` の欄はバックアップを取った DC の invocation ID でした。ドメイン NC の `dSASignature` は40バイトの値で、末尾の16バイトはバックアップを取った DC の NTDS Settings の `objectGUID` と一致し、値は複製でどの DC でも同じでした。4台の DC のどれにも `Backup Latency Threshold (days)` の値はなく、Directory Service ログにイベント 2089 も記録されていませんでした。

イベント 2089 を記録するまでの日数（backup latency interval）の既定は、`tombstoneLifetime` の半分です。寿命が 180 日なら、最後のバックアップから 90 日たつまで記録されません。この既定値では、バックアップの頻度の不足を警告するには遅すぎます。この既定の日数は `tombstoneLifetime` だけを基準にしているので、Recycle Bin が有効で `msDS-deletedObjectLifetime` が短い環境では、警告が出る前にバックアップの有効期間が尽きることがあります（[3.2.3節](#ch03-deletion-and-links-dcce1a5)）。日数を短くするには、`HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` に DWORD 値 `Backup Latency Threshold (days)` を作ります。イベントの説明文はこれを「キー」と書いていますが、レジストリの値です。推奨されているバックアップの頻度は、各フォレスト・ドメイン・アプリケーション NC を含むシステム状態のバックアップを、少なくとも 2台で毎日取ることです。[[44]](#ch03-ref-44)

<a id="ch03-backup-and-restore-c3e9e46" name="ch03-backup-and-restore-c3e9e46"></a>

#### 3.5.4 事故の種類に合わせた回復元の選択

回復元は、何が起きたかで選びます。事故の種類ごとに、信頼できる回復元と回復後に追加で確かめることは次のとおりです。

| 事故 | 信頼できる元 | 回復後の追加確認 |
|---|---|---|
| 一 DC の物理破損 | 他健全 DC、適切バックアップ | DSA 再構築、NC、DNS、ロール、GC |
| 誤った属性更新 | 正しい業務値、変更記録 | 新しい正規更新として複製、アプリキャッシュ |
| オブジェクト誤削除 | Recycle Bin/適切復元 | 親、リンク、ACL、SID/GUID |
| フォレスト全体の侵害 | 侵害前の信頼できるバックアップと隔離計画 | ロール、RID、秘密、DNS、SYSVOL、GC |
| 長期分離の DC | 健全な現在レプリカ | 残留オブジェクトの検出・再構築 |
| 不適格 DB 形式 | 正規の新規昇格・対応メディア | 32k の全体条件、通常復元互換 |

事故の後では、「最も新しい」情報が信頼できるとは限りません。侵害の後に取ったバックアップには、攻撃者が加えた定義、権限、アカウントが含まれているかもしれません。反対に、業務上の属性の小さな誤りに対してフォレスト全体を回復すれば、その後に行われた多数の正しい更新を不必要に失います。そのため、ローカルの破損、DC の間の不整合、認可の侵害、業務上の誤った更新のどれが起きたのかを先に見きわめ、それに見合う回復元を選びます（[2.7.8節](#ch03-log-and-checkpoint-9604071)、[3.5.2節](#ch03-backup-and-restore-2d223c3)）。

<a id="ch03-version-effects" name="ch03-version-effects"></a>

### 3.6 バージョンによる違い

前提：[2.1 データストアの全体像](#ch03-store-layers)

AD DS のデータストア仕様には、Windows Server 2025 で変更された項目と、過去の公開資料や ESE の一般的な仕様に由来する項目があります。バージョンごとの違いと、古い数値や一般的なパラメーターの適用範囲を切り分けて読む必要があります。

<a id="ch03-version-effects-89c25af" name="ch03-version-effects-89c25af"></a>

#### 3.6.1 Windows Server 2016 から 2025 までの違い

現行サポート対象の Windows Server 2016 から 2025 までのデータストアに関する主な違いは次の表のとおりです。

| 項目 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
|---|---|---|---|---|
| データベースのページ形式 | 8k 形式のみ | 8k 形式のみ | 8k 形式のみ | 新規昇格 DC は 32k 対応形式（有効化前は 8k シミュレーション）、上書き更新 DC は 8k 形式のまま[[6]](#ch03-ref-6) |
| 長い値（LID）の幅 | 32ビット | 32ビット | 32ビット | 32k 対応形式の DB で64ビット[[6]](#ch03-ref-6) |
| SMTP による複製 | SMTP Server 機能あり（非推奨） | SMTP Server 機能あり（非推奨） | SMTP Server 機能あり（非推奨） | SMTP Server 機能を削除（選択不可）[[26]](#ch03-ref-26) |
| flush map（lost flush 検出） | 2016 の ESE で追加（`ntds.jfm`）[[5]](#ch03-ref-5) | 対応 | 対応 | 対応 |
| `tombstoneLifetime` の実設定 | フォレスト作成時の設定を引き継ぐ（OS 更新では変わらない）[[8]](#ch03-ref-8)[[33]](#ch03-ref-33) | 同左 | 同左 | 同左 |

Windows Server 2025 で任意機能を有効にした後は、通常の復元に使えるバックアップも 32k 形式のものに限られます（[3.1.3節](#ch03-tables-and-pages-304fc23)、[3.5.3節](#ch03-backup-and-restore-fd3da69)、[第4章](04-database-32k-pages.md#ch04-overview)）[[6]](#ch03-ref-6)。また、予約ログの名前は Windows Vista 以降の ESE で `.jrs` になっています（[2.7.6節](#ch03-log-and-checkpoint-1209825)）[[5]](#ch03-ref-5)。tombstone lifetime や厳密な複製整合性の既定のようにフォレスト作成時の設定を引き継ぐ値は、すべての DC が Windows Server 2025 であっても実際のフォレストで読んで確かめる必要があります（[4.9.6節](#ch03-diagnosis-12063f3)）[[8]](#ch03-ref-8)[[33]](#ch03-ref-33)。

実機で確かめる：[4.6.3 NTDS Settings の msDS-JetDBPageSize](#ch03-screen-verify-03-12-a-section)

<a id="ch03-version-effects-dae4095" name="ch03-version-effects-dae4095"></a>

#### 3.6.2 公開資料に残る古い数値の読み方

古い公開資料にある数値には、現在の AD DS の既定値や上限と一致しないものがあります。引用されやすい数値と、現行の読み方は次の表のとおりです。

| 数値 | 示すもの | 現行の読み方 |
|---|---|---|
| 8110バイトのレコード | 8KB ページでのオーバーヘッドを含む値 | すべての値サイズや DB 形式に共通する上限ではない |
| 約1200個の非リンク多値 | 8KB ページでの実用の概算 | 値サイズ・他属性・現在のページ形式で変わる（[第4章 3.1.3節](04-database-32k-pages.md#ch04-page-size-limits-ad30490)） |
| 100MB バージョンストア | 以前のメモリー構成での説明 | Windows Server 2019 では物理メモリーの10%（400MB〜4GB）。不足はイベント 623 で確かめる（[2.6.4節](#ch03-transactions-b4b5c30)）[[46]](#ch03-ref-46) |
| 5000件/パス | 処理の分割単位 | 負荷・後続処理・現行ビルドを区別する |
| 16TB（ESE） | エンジンの理論規模 | AD 設計上の実用保証やサポート上限とは別 |

過去バージョンの数値は当時の設計上の限界を理解する手がかりになりますが、そのまま現在の設定値として当てはめることはできません。各数値がページ、レコード、メタデータ、長い値、ログ、キャッシュ、寿命のどの層に属するかを区別したうえで、現行の設計や運用では実際の DC で観測した値を基準にします。

<a id="ch03-version-effects-115821c" name="ch03-version-effects-115821c"></a>

#### 3.6.3 ESE の一般的なパラメーター（参考）

以下の項目は一般的な ESE リファレンスに定義された代表的なパラメーターであり、NTDS でサポートされている調整項目の一覧ではありません。キャッシュ・ログ・回復に関わる内部の仕組みを把握する参考にとどめ、AD DS の運用でこれらを直接変更しないでください。[[18]](#ch03-ref-18)[[19]](#ch03-ref-19)

| ESE パラメーター | 作用するもの | 誤用しない観点 |
|---|---|---|
| `JET_paramBaseName` | インスタンスのログなどのファイル名の接頭辞（既定は `edb`） | 既存 NTDS ログを手動改名しない |
| `JET_paramLogFileSize` | ログ世代のサイズ | AD DS の 10MB と汎用 ESE 既定（5120KB）を混ぜない |
| `JET_paramCircularLog` | 古いログの保持方針 | 手動削除と同じ処理ではない |
| `JET_paramRecovery` | クラッシュ回復の有効／無効 | 障害回避のために無効化しない |
| `JET_paramCacheSizeMax` | DB ページキャッシュの最大値 | ホスト RAM とアプリ指定の関係を確認する |
| `JET_paramCheckpointDepthMax` | チェックポイントの積極度 | 小さければ常に高速とは限らない |

同じパラメーターでも、OS の世代によって、適用の範囲、設定できる時点、既定値、廃止されたかどうかが資料ごとに違います。ESE の一般資料にある値を NTDS のレジストリに書けば反映される、というものではありません。現在公開されている NTDS の設定項目か、サポートからの指示がある場合に限り、影響と元に戻す手順を含めた変更計画の中で扱います。

<a id="ch03-settings-limits" name="ch03-settings-limits"></a>

### 3.7 設定値・既定値・上限の一覧

前提：[2.6 書き込みとトランザクション](#ch03-transactions)、[2.7 ログ、チェックポイント、クラッシュ回復](#ch03-log-and-checkpoint)、[3.1 データベースの表、列、ページ](#ch03-tables-and-pages)、[3.2 削除、リンク、ファントム](#ch03-deletion-and-links)、[3.3 ガベージコレクション、空間の再利用、デフラグ](#ch03-garbage-collection)、[3.4 クォータ、動的オブジェクト、ログオン時刻](#ch03-quotas-and-operational-attributes)

本章で扱ったデータストアの上限、ログやページのサイズ、削除・回収・通知に関わる既定値と期間を次の表にまとめます。

| 項目 | 値 | 条件・適用範囲 | 説明 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| DC ごとの累計オブジェクト作成上限（DNT 範囲） | `0`〜`2,147,483,393`（`2^31 - 255`） | DC ローカルで全 NC 合算、削除後も再利用不可。現在値は `approximateHighestInternalObjectID`、超過時はエラー `5012`（`data -1076`）[[39]](#ch03-ref-39) | [3.1.1 データ表、リンク表、SD 表](#ch03-tables-and-pages-29b958e) | ― |
| ESE データベースのページサイズ（`cbDbPage`／`msDS-JetDBPageSize`） | `8192`（8KB）／`32768`（32KB） | 新規 2025 DC は 32k 対応形式で当初 8k シミュレーション動作。上書きアップグレード DC は 8k 形式のまま[[6]](#ch03-ref-6) | [3.1.3 ページとレコード](#ch03-tables-and-pages-304fc23)、[3.6.1 Windows Server 2016 から 2025 までの違い](#ch03-version-effects-89c25af) | [4.6.3 NTDS Settings の msDS-JetDBPageSize](#ch03-screen-verify-03-12-a-section) |
| 1回の LDAP トランザクションあたりの推奨操作数 | `5,000` 操作以下 | 超過するとリソース上限やタイムアウトでトランザクション全体がロールバックするおそれ[[39]](#ch03-ref-39) | [2.6.5 DSA、ESE、複製とアプリケーションの境界](#ch03-transactions-7882a3d) | ― |
| トランザクションログ・予約ログのサイズ | AD DS は `10MB`（10,485,760バイト） | `edb*.log`・`edbres*.jrs`・`edbtmp.log`（汎用 ESE の `JET_paramLogFileSize` 既定は `5120KB`）[[1]](#ch03-ref-1)[[18]](#ch03-ref-18) | [2.7.5 ログの保持と circular logging](#ch03-log-and-checkpoint-fcb405e) | [4.4.1 NTDS の配置のレジストリ値とフォルダーのファイル](#ch03-screen-verify-03-07-section) |
| tombstone の保持期間（`tombstoneLifetime`） | `180` 日（旧フォレストで未設定時は `60` 日） | Windows Server 2003 SP1 以降で新規作成されたフォレストの既定。OS 更新では自動変更されない[[8]](#ch03-ref-8)[[33]](#ch03-ref-33)。最小 `2` 日、かつガベージコレクションの間隔の 3 倍以上。下回ると既定値に戻り、ガベージコレクションの間隔も `12` 時間に戻る[[34]](#ch03-ref-34) | [3.2.3 tombstone の寿命と残留オブジェクト](#ch03-deletion-and-links-dcce1a5) | [4.9.6 読み取りの例：寿命とクォータの設定](#ch03-diagnosis-12063f3) |
| バックアップの有効期間 | `tombstoneLifetime`（Recycle Bin 有効時は `msDS-deletedObjectLifetime` と `tombstoneLifetime` の短いほう。`msDS-deletedObjectLifetime` が未設定なら `tombstoneLifetime` と同じ値） | この日数を超えたバックアップからの復元は残留オブジェクトの原因になる[[38]](#ch03-ref-38) | [3.2.3 tombstone の寿命と残留オブジェクト](#ch03-deletion-and-links-dcce1a5)、[3.5.3 バックアップが復元に使える条件](#ch03-backup-and-restore-fd3da69) | [4.8 DB のロックとバックアップの対象を確認する](#ch03-observe-backup-and-restore)、[4.9.6 読み取りの例：寿命とクォータの設定](#ch03-diagnosis-12063f3) |
| バックアップ漏れの警告（イベント 2089）までの日数 | 既定は `tombstoneLifetime` の半分 | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` の DWORD 値 `Backup Latency Threshold (days)` で変更。NC ごとに 1 日 1 回記録[[44]](#ch03-ref-44) | [3.5.3 バックアップが復元に使える条件](#ch03-backup-and-restore-fd3da69) | ― |
| ガベージコレクションの間隔（`garbageCollPeriod`） | 既定 `12` 時間（`1`〜`168` 時間） | `CN=Directory Service` で設定可能。実行後にオンラインデフラグを開始。`tombstoneLifetime` はこの間隔の 3 倍以上が必要[[34]](#ch03-ref-34) | [3.3.1 ガベージコレクション](#ch03-garbage-collection-90befb3) | [4.6.4 ガベージコレクション後の内部空きとオンラインデフラグを確認する](#ch03-observe-gc-online-defrag) |
| 動的オブジェクトの TTL | 既定 `86400` 秒（1日）、最小 `900` 秒（15分） | `CN=Directory Service` の `msDS-Other-Settings`（`DynamicObjectDefaultTTL`／`MinTTL`）[[48]](#ch03-ref-48)。要求できる範囲は `1`〜`31,557,600` 秒で、最小値未満の要求は最小値になる[[48]](#ch03-ref-48) | [3.4.3 期限が来ると消える動的オブジェクト](#ch03-quotas-and-operational-attributes-e97591e) | [4.9.6 読み取りの例：寿命とクォータの設定](#ch03-diagnosis-12063f3)、[4.7.2 動的オブジェクト（dynamicObject）の作成と entryTTL を確認する](#ch03-observe-dynamic-object-ttl) |
| `lastLogonTimestamp` の更新間隔（`msDS-LogonTimeSyncInterval`） | 既定 `14` 日（実効 `9`〜`14` 日） | 既定14日から最大5日のランダムな割合を差し引いた間隔を超えたログオンで更新[[29]](#ch03-ref-29)[[31]](#ch03-ref-31) | [3.4.4 lastLogon と lastLogonTimestamp](#ch03-quotas-and-operational-attributes-893016c) | [4.7.1 サインインの前後と複製の後の lastLogon・lastLogonTimestamp（2台の DC の比較）](#ch03-screen-verify-03-09-a-section) |
| サイト内の変更通知遅延 | 最初 `15` 秒、以降 `3` 秒ごと | `crossRef` またはレジストリで設定可能[[22]](#ch03-ref-22) | [2.4.7 アプリケーション NC の変更通知の間隔](#ch03-naming-contexts-43b70f1) | [第10章 2.3.4節](10-replication-overview.md#ch10-observe-intrasite-notify-timers) |
| クォータの tombstone 換算係数（`msDS-TombstoneQuotaFactor`） | 既定 `100`（%） | 削除済み状態のオブジェクトを所有者のクォータ使用量に数える重み[[1]](#ch03-ref-1) | [3.4.1 所有者ごとのオブジェクトクォータ](#ch03-quotas-and-operational-attributes-c0df492) | [4.9.6 読み取りの例：寿命とクォータの設定](#ch03-diagnosis-12063f3) |
| イベント 1644 の記録としきい値 | `15 Field Engineering`＝`5`（既定 `0`）、時間 `30,000` ミリ秒、Expensive `10,000`、Inefficient `1,000` | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` および `NTDS\Parameters`[[20]](#ch03-ref-20) | [2.5.4 コストの高い検索とイベント 1644](#ch03-indexes-and-search-891e852) | [第69章 4.6節](69-performance-resource-consumption.md#ch69-observe-field-engineering-1644) |

フォレストの作成時期や過去の構成変更によって `tombstoneLifetime` などの実効値は環境ごとに異なるため、バックアップや保守の計画を立てる前に対象環境の構成 NC を実際に照会して確かめます。

<a id="ch03-hands-on" name="ch03-hands-on"></a>

## 4. 実機で確かめる：データストアの内部状態と操作による違い

状態を変える確認は、試験用 OU、一時コピー、または隔離した検証用フォレストで行います。

<a id="ch03-ho-tools" name="ch03-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

アプリケーション NC の作成・削除（[4.2.7節](#ch03-observe-appnc-lifecycle)）は隔離された検証用フォレスト `contoso.net`（`fdc01`・`fdc02`）で、無効に戻せない `Recycle Bin Feature` の有効化（[4.6.5節](#ch03-observe-recycle-bin-off-on)）は使い捨ての隔離フォレスト（例：`bench.example.test`）で実行します。VSS シャドウコピーや一時コピーの `ntds.dit` には全アカウントの秘密情報が含まれるため、確認直後に削除してください。複数の機能にまたがる症状は、[第70章の切り分け](70-troubleshooting-diagnostics.md#ch70-overview)から確認できます。

[4.2.2節](#ch03-screen-verify-03-11-section)・[4.3.1節](#ch03-screen-verify-03-13-section)・[4.3.2節](#ch03-observe-modify-atomicity)・[4.5.1節](#ch03-screen-verify-03-06-section)・[4.7.1節](#ch03-screen-verify-03-09-a-section)・[4.7.2節](#ch03-observe-dynamic-object-ttl)では、共通の試験用 OU `OU=Tests,DC=ad,DC=example,DC=com` に一時的なオブジェクトを作成します。第4部の検証を始める前にドメインコントローラーでこの OU を作り、確認をすべて終えてから中身ごと削除してください。

```powershell
# ドメインコントローラーで、第4部で使う共通の試験用 OU を作る（削除できるよう誤削除防止を外す）
New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion:$false -Server dc01.ad.example.com
```

```powershell
# 第4部の確認をすべて終えたら、試験用 OU を中身ごと削除する
Remove-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -Recursive -Confirm:$false -Server dc01.ad.example.com
```

第4部で作成・削除する主な試験用オブジェクトと一時コピーの一覧は次のとおりです。各節で作ったオブジェクトや一時フォルダーは節の末尾（[4.4.4節](#ch03-observe-soft-recovery)の一時コピー `RecovA` は[4.5.2節](#ch03-observe-table-space)の末尾）で個別に片付けるため、頭から順に実行しても、1つの節だけを実行しても衝突しません。

| オブジェクト・フォルダー名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests` | OU | 本節（試験オブジェクトの格納先） | 本節（第4部完了後に削除） |
| `OU=Engineering`・`OU=Sales`・`User01`・`Group01` | OU・ユーザー・グループ | [4.2.2節](#ch03-screen-verify-03-11-section)（OU 間移動とリンク追随） | [4.2.2節](#ch03-screen-verify-03-11-section)の末尾 |
| `DC=AppData,DC=contoso,DC=net`（`contoso.net`） | アプリケーション NC | [4.2.7節](#ch03-observe-appnc-lifecycle)（作成・レプリカ追加・削除） | [4.2.7節](#ch03-observe-appnc-lifecycle)の末尾 |
| `user02` | ユーザー | [4.3.1節](#ch03-screen-verify-03-13-section)（多値属性 `-Replace`/`-Add` 比較） | [4.3.1節](#ch03-screen-verify-03-13-section)の末尾 |
| `OU=ModifyTest`・`mod01` | OU・ユーザー | [4.3.2節](#ch03-observe-modify-atomicity)（Modify の原子性・単一値拒否） | [4.3.2節](#ch03-observe-modify-atomicity)の末尾 |
| `C:\Temp\RecovA`・`C:\Temp\RecovB`・`C:\ShadowC` | 一時フォルダー・VSS | [4.4.4節](#ch03-observe-soft-recovery)（ソフト回復）、[4.5.2節](#ch03-observe-table-space)（`RecovA` の表・空間確認） | `RecovB` は[4.4.4節](#ch03-observe-soft-recovery)末尾、残りは[4.5.2節](#ch03-observe-table-space)末尾 |
| `acct01`・`acct02`・`acct03` | ユーザー | [4.5.1節](#ch03-screen-verify-03-06-section)（セキュリティ記述子の一致・差分比較） | [4.5.1節](#ch03-screen-verify-03-06-section)の末尾 |
| `C:\NTDS-Compact` | 一時フォルダー | [4.6.2節](#ch03-screen-verify-03-19-section)（オフラインデフラグ出力先） | [4.6.2節](#ch03-screen-verify-03-19-section)の末尾 |
| `helpdesk01` | ユーザー | [4.7.1節](#ch03-screen-verify-03-09-a-section)（`lastLogon`／`lastLogonTimestamp` の DC 間比較） | [4.7.1節](#ch03-screen-verify-03-09-a-section)の末尾 |
| `OU=DynTest`・`CN=DynObj1` | OU・動的オブジェクト | [4.7.2節](#ch03-observe-dynamic-object-ttl)（`dynamicObject` と `entryTTL`） | [4.7.2節](#ch03-observe-dynamic-object-ttl)の末尾 |

変更の影響と戻し方は、操作によって異なります。次の表に、本章の確認で扱う操作をまとめます。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 検証用 OU・ユーザー・動的オブジェクトの作成と属性変更 | DN、参照先、継承する ACL やポリシーが変わり、更新はほかの DC にも複製されます。 | 検証用の OU の下に作成し、確認後に検証用オブジェクトや OU を削除します。既存オブジェクトを変更した場合は元の親と属性値を控え、戻した後に複数の DC の値を照合します。 |
| NTDS の停止、DB のオフライン作業 | 停止した DC は AD DS を提供しません。DB のファイルを単独で差し替えると、ログと不整合を起こすおそれがあります。 | ヘッダーは作業用のコピーで確認し、停止した DC は `net start ntds` でサービスを再開して LDAP と複製を確認します。破損時はファイルの手戻しではなく、検証済みのシステム状態バックアップからの回復を選びます。 |
| ボリュームシャドウコピーサービス（VSS）シャドウコピーの作成と DB・ログの一時コピー | DC 上のコピーには全アカウントの秘密情報が含まれ、ボリュームの空き領域も消費します。 | 稼働中の `C:\Windows\NTDS` には触れず作業フォルダーのコピーだけを操作し、確認直後にコピー・シンボリックリンク・シャドウコピーを削除します。 |
| 診断ログ水準の一時変更と手動ガベージコレクション | `6 Garbage Collection` のイベント出力が増え、`doGarbageCollection` で即時の回収とオンラインデフラグが走ります。 | 確認が終わったら同じレジストリ値を変更前の元の値へ戻します。 |
| 複製の手動開始 | 指定の宛先に保留中の変更が適用されることがあります。複製した変更を `repadmin` で取り消すことはできません。 | 読み取りの確認を先に行います。検証用の値を変更した場合は発生元で元の値に戻し、その変更が宛先に届いたことを確かめます。 |
| アプリケーション NC の作成と削除 | 構成 NC の `CN=Partitions` に `crossRef` が追加・削除され、フォレスト全体に複製されます。 | 本番フォレストでは試さず、隔離した検証用の別フォレストで実行し、確認後に `ntdsutil` の `delete nc` で削除します。 |
| `Recycle Bin Feature` の有効化（[4.6.5節](#ch03-observe-recycle-bin-off-on)） | フォレスト全体の削除済みオブジェクトの保持方式が Tombstone から Deleted へ切り替わり、通常の操作では無効に戻せません。 | 本番や共有のフォレストでは実行せず、使い捨ての隔離検証フォレスト（例：`bench.example.test`）でのみ実行します。 |

<a id="ch03-observe-naming-contexts" name="ch03-observe-naming-contexts"></a>

### 4.2 NC の一覧とその配下のオブジェクトを確認する

DC が保持する名前付けコンテキスト（[2.4節](#ch03-naming-contexts)）と、その配下にある階層構造・既定コンテナーを実機で確認します。

<a id="ch03-screen-verify-03-03-section" name="ch03-screen-verify-03-03-section"></a>

#### 4.2.1 ntdsutil で DC が持つ NC の一覧を表示する

[2.4.1節](#ch03-naming-contexts-2e9520c)のパーティション構成を確かめるため、`ntdsutil` の `partition management` で接続先 DC が認識しているパーティション（NC）の一覧を表示します。

```powershell
ntdsutil "partition management" connections "connect to server dc01.ad.example.com" quit list quit quit
```

<a id="ch03-screen-verify-03-03" name="ch03-screen-verify-03-03"></a>

![画面3-6 ntdsutil で DC が持つ NC の一覧を表示する](../images/captures/VERIFY-03-03.png)

**画面3-6**　ntdsutil で DC が持つ NC の一覧を表示する

`ntdsutil` のメニューの入力を引数として続けて渡すと、[画面3-6](#ch03-screen-verify-03-03)のように、接続した DC の NC の一覧が表示されます。各メニューの入力が順に表示され、`list` の結果として `Found 5 Naming Context(s)` に続いて、Configuration、ドメイン NC、Schema、DomainDnsZones、ForestDnsZones の5つが並びます。Schema は DN の上では Configuration の下にありますが、一覧では Configuration とは別の項目として数えられており、独立した NC であることが分かります。この5つは、[画面3-3](#ch03-screen-verify-03-02)の `namingContexts` に並ぶ NC と同じです。

<a id="ch03-observe-client-gp-state-fqdn" name="ch03-observe-client-gp-state-fqdn"></a>
<a id="ch03-screen-verify-03-29" name="ch03-screen-verify-03-29"></a>
<a id="ch03-screen-verify-03-11-section" name="ch03-screen-verify-03-11-section"></a>

#### 4.2.2 OU 間の移動の前後で DN、GUID、SID の違いを確認する

[2.4.2節](#ch03-naming-contexts-f45f1ce)で扱った親参照による階層表現を確かめるため、[4.1節](#ch03-ho-tools)で作った試験用 OU の配下に2つの子 OU を作成し、その間でユーザーを移動したときに DN、`ObjectGUID`・`SID`、およびグループの `member` リンクがどう変わるかを確認します。確認後は作成したユーザー、グループ、子 OU を削除して元に戻します。

```powershell
# dc01 上で実行する
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name Engineering -Path $base -ProtectedFromAccidentalDeletion:$false
New-ADOrganizationalUnit -Name Sales -Path $base -ProtectedFromAccidentalDeletion:$false
New-ADUser -Name User01 -SamAccountName User01 -Path "OU=Engineering,$base"
New-ADGroup -Name Group01 -GroupScope Global -Path "OU=Engineering,$base"
Add-ADGroupMember -Identity Group01 -Members User01

Get-ADUser User01 -Properties memberOf | Select-Object DistinguishedName, ObjectGUID, SID, memberOf
Get-ADGroup Group01 -Properties member | Select-Object DistinguishedName, member

Move-ADObject -Identity "CN=User01,OU=Engineering,$base" -TargetPath "OU=Sales,$base"

Get-ADUser User01 -Properties memberOf | Select-Object DistinguishedName, ObjectGUID, SID, memberOf
Get-ADGroup Group01 -Properties member | Select-Object DistinguishedName, member

Remove-ADUser -Identity User01 -Confirm:$false
Remove-ADGroup -Identity Group01 -Confirm:$false
Remove-ADOrganizationalUnit -Identity "OU=Engineering,$base" -Recursive -Confirm:$false
Remove-ADOrganizationalUnit -Identity "OU=Sales,$base" -Recursive -Confirm:$false
```

<a id="ch03-screen-verify-03-11" name="ch03-screen-verify-03-11"></a>

![画面3-7 OU 間の移動の前後で DN、GUID、SID を比べる](../images/captures/VERIFY-03-11.png)

**画面3-7**　OU 間の移動の前後で DN、GUID、SID を比べる

OU を2つ（`Engineering`、`Sales`）作り、`Engineering` にユーザー `User01` と試験用グループ `Group01` を作って `User01` をメンバーに加えた後、`Move-ADObject` で `User01` を `Sales` へ移し、移動の前後で `Get-ADUser` と `Get-ADGroup` の結果を比べると、[画面3-7](#ch03-screen-verify-03-11)のようになります。`DistinguishedName` は `CN=User01,OU=Engineering,…` から `CN=User01,OU=Sales,…` に変わりますが、`ObjectGUID`（`fe187881-…`）と SID（RID は 1123）は移動の前後で同じです。グループの `member` は、グループを操作していないのに新しい DN（`OU=Sales`）に変わっており、リンクが DN の文字列ではなくオブジェクトそのものを指していることが分かります。`User01` の `memberOf` は移動後も `CN=Group01,OU=Engineering,…` のままですが、これはグループのほうは移していないからです。OU の間の移動で変わるのは位置を表す DN であり、同一性を表す GUID と SID は変わりません。

<a id="ch03-screen-verify-03-04-a-section" name="ch03-screen-verify-03-04-a-section"></a>

#### 4.2.3 構成 NC の直下のコンテナー

[2.4.3節](#ch03-naming-contexts-c191396)で整理した構成 NC 直下の既定コンテナーを ADSI Edit で確認します。

```powershell
adsiedit.msc
```

<a id="ch03-screen-verify-03-04-a" name="ch03-screen-verify-03-04-a"></a>

![画面3-8a 構成 NC の直下のコンテナー](../images/captures/VERIFY-03-04-a.png)

**画面3-8a**　構成 NC の直下のコンテナー

<a id="ch03-screen-verify-03-04-b" name="ch03-screen-verify-03-04-b"></a>

![画面3-8b 表示指定子 user-Display の classDisplayName](../images/captures/VERIFY-03-04-b.png)

**画面3-8b**　表示指定子 user-Display の classDisplayName

<a id="ch03-screen-verify-03-04-c" name="ch03-screen-verify-03-04-c"></a>

![画面3-8c 表示指定子 user-Display の attributeDisplayNames](../images/captures/VERIFY-03-04-c.png)

**画面3-8c**　表示指定子 user-Display の attributeDisplayNames

ADSI Edit（`adsiedit.msc`）で既知の名前付けコンテキスト「Configuration」に接続し、`CN=Configuration` を展開すると、[画面3-8a](#ch03-screen-verify-03-04-a)のように直下のコンテナーが表示されます。`DisplaySpecifiers`、`Extended-Rights`、`ForestUpdates`、`LostAndFoundConfig`、`NTDS Quotas`、`Partitions`、`Physical Locations`、`Services`、`Sites`、`WellKnown Security Principals` の10件が並びます。サイトの構成、サービスの定義、拡張権限、管理ツールの表示設定という性質の違う情報が、同じ NC に並んでいることが分かります。`CN=DisplaySpecifiers` の下には `404` から `C0A` までの言語ごとのコンテナーがあり、日本語は `CN=411` です。その下の `CN=user-Display` のプロパティを開くと、[画面3-8b](#ch03-screen-verify-03-04-b)では `classDisplayName` が `ユーザー`、[画面3-8c](#ch03-screen-verify-03-04-c)では `attributeDisplayNames` が `wWWHomePage,Web ページ アドレス; …` のように、LDAP 名と表示名を組にした値になっています。管理ツールに出る「ユーザー」や「Web ページアドレス」という名前は、スキーマの名前とは別に、この表示指定子によって言語ごとに決まることが分かります。

<a id="ch03-screen-verify-03-05-section" name="ch03-screen-verify-03-05-section"></a>

#### 4.2.4 ドメイン NC の直下と CN=System の直下のオブジェクト

[2.4.4節](#ch03-naming-contexts-3822477)で整理したドメイン NC 直下の既定コンテナー・OU と、`CN=System` 直下の機能別コンテナーを一覧表示します。

```powershell
$dom = (Get-ADRootDSE).defaultNamingContext
Get-ADObject -SearchBase $dom -SearchScope OneLevel -Filter * |
    Select-Object Name, ObjectClass | Format-Table -AutoSize
Get-ADObject -SearchBase "CN=System,$dom" -SearchScope OneLevel -Filter * |
    Select-Object Name, ObjectClass | Format-Table -AutoSize
```

<a id="ch03-screen-verify-03-05" name="ch03-screen-verify-03-05"></a>

![画面3-9 ドメイン NC の直下と CN=System の直下のオブジェクト](../images/captures/VERIFY-03-05.png)

**画面3-9**　ドメイン NC の直下と CN=System の直下のオブジェクト

`Get-ADObject -SearchScope OneLevel -Filter *` を、ドメイン NC とその下の `CN=System` に対して実行し、`Name` と `ObjectClass` を並べると、[画面3-9](#ch03-screen-verify-03-05)のように表示されます。ドメイン NC の直下では、`Users` と `Computers` が `container`、`Domain Controllers` が `organizationalUnit` で、既定の3つの配置先のうち OU なのは `Domain Controllers` だけであることが分かります。`Builtin`（`builtinDomain`）、`ForeignSecurityPrincipals`、`Infrastructure`（`infrastructureUpdate`）、`LostAndFound`、`Program Data`、`NTDS Quotas`、`System` も同じように並びます（このほかに、管理者が作った OU なども並びます）。[2.4.4節](#ch03-naming-contexts-3822477)の表に挙げた `Deleted Objects` は、削除済みのオブジェクトを表示する制御を付けない通常の検索では返らないので、この一覧にはありません。`CN=System` の直下には、`Policies`、`AdminSDHolder`、`RID Manager$`（`rIDManager`）、`MicrosoftDNS` のほか、`File Replication Service`（`nTFRSSettings`）、`IP Security`、`Meetings` のような古い機能のコンテナーもあります。名前が `BCKUPKEY_` で始まる `secret` クラスのオブジェクトは、Data Protection API（DPAPI）のドメインのバックアップ鍵です。この鍵があれば、ドメインのユーザーが DPAPI で保護したデータを復号できるので、AD のバックアップも DC と同じ水準で保護する必要があります[[28]](#ch03-ref-28)。

`Users` と `Computers` は既定のコンテナー（well-known コンテナー）で、OU とはクラスが違い、GPO をリンクできません（[画面3-9](#ch03-screen-verify-03-05)）。既定の場所に作られたオブジェクトを管理用の OU へ移すと、同じドメインの中なので SID と GUID は変わりませんが、適用される GPO、継承する ACL、アプリケーションが記録した DN は変わります（[2.4.2節](#ch03-naming-contexts-f45f1ce)）。

DC を表すオブジェクトは 2 か所にあります。`Domain Controllers` OU にある DC のコンピューターオブジェクトと、構成 NC の `Sites` の下にある DSA のオブジェクト（サーバーと NTDS Settings）は、別々のオブジェクトです。

<a id="ch03-observe-extended-rights-forestupdates" name="ch03-observe-extended-rights-forestupdates"></a>

#### 4.2.5 構成 NC の Extended-Rights と ForestUpdates を確認する

[2.4.3節](#ch03-naming-contexts-c191396)で扱った構成 NC の主要コンテナーを確かめるため、`CN=Extended-Rights` に格納された拡張権限・property set・検証済み書き込みの件数内訳（`validAccesses` 別）と、`CN=ForestUpdates` にあるフォレスト準備のリビジョンおよび `Operations` 件数を照会します。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
$er = Get-ADObject -SearchBase "CN=Extended-Rights,$cfg" -SearchScope OneLevel -Filter * -Properties validAccesses
"Extended-Rights count: $($er.Count)"
$er | Group-Object validAccesses | Select-Object Name,Count | Sort-Object Name | Format-Table -AutoSize
$fu = Get-ADObject -SearchBase "CN=ForestUpdates,$cfg" -SearchScope OneLevel -Filter * -Properties revision
"ForestUpdates child count: $($fu.Count) / Operations count: $((Get-ADObject -SearchBase "CN=Operations,CN=ForestUpdates,$cfg" -SearchScope OneLevel -Filter *).Count)"
$fu | Where-Object { $_.Name -like 'ActiveDirectoryUpdate*' -or $_.Name -eq 'Operations' } | Format-Table Name,revision -AutoSize
```

<a id="ch03-screen-verify-03-23" name="ch03-screen-verify-03-23"></a>

![画面3-10 構成 NC の Extended-Rights 内訳と ForestUpdates のリビジョン](../images/captures/VERIFY-03-23.png)

**画面3-10**　構成 NC の Extended-Rights 内訳と ForestUpdates のリビジョン

[画面3-10](#ch03-screen-verify-03-23)では、`CN=Extended-Rights` に83件のオブジェクトがあり、`validAccesses` で分類すると `256`（制御アクセス権）が60件、`48`（property set）が16件、`8`（検証済み書き込み）が7件に分かれています。また、`CN=ForestUpdates` の直下には4件があり、`ActiveDirectoryUpdate` の `revision` は `18`、`CN=Operations` の直下には `adprep /forestprep` が実行した操作記録が139件格納されています。

<a id="ch03-observe-foreign-security-principals" name="ch03-observe-foreign-security-principals"></a>

#### 4.2.6 CN=ForeignSecurityPrincipals コンテナー内の外部セキュリティプリンシパル一覧を確認する

[2.4.4節](#ch03-naming-contexts-3822477)で扱った外部[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)の格納先を確かめるため、ドメイン NC の `CN=ForeignSecurityPrincipals` コンテナーに格納されている `foreignSecurityPrincipal` オブジェクトの一覧を照会します。

```powershell
$dom = (Get-ADRootDSE).defaultNamingContext
Get-ADObject -SearchBase "CN=ForeignSecurityPrincipals,$dom" -Filter * |
    Select-Object -First 10 Name, ObjectClass | Format-Table -AutoSize
```

<a id="ch03-screen-verify-03-30" name="ch03-screen-verify-03-30"></a>

![画面3-11 CN=ForeignSecurityPrincipals 配下のオブジェクト一覧](../images/captures/VERIFY-03-30.png)

**画面3-11**　CN=ForeignSecurityPrincipals 配下のオブジェクト一覧

[画面3-11](#ch03-screen-verify-03-30)では、コンテナー自身の行に続いて `S-1-5-4`（Interactive）、`S-1-5-11`（Authenticated Users）、`S-1-5-17`（IUSR）、`S-1-5-9`（Enterprise Domain Controllers）の4つの `foreignSecurityPrincipal` オブジェクトが並んでいます。自ドメインのレコードを持たない既知の SID や信頼先フォレストの主体をドメインローカルグループの `member` リンクに入れる際、DSA はこのように SID を名前に持つ代理オブジェクトを `CN=ForeignSecurityPrincipals` に作ってリンク表の参照先を成立させます（信頼と外部セキュリティプリンシパルの扱いは[第29章](29-trusts.md#ch29-overview)および[第34章 2.5.8節](34-security-principals.md#ch34-group-scopes-6a0aec8)）。

<a id="ch03-observe-appnc-lifecycle" name="ch03-observe-appnc-lifecycle"></a>

#### 4.2.7 アプリケーション NC の作成・crossRef・オブジェクト制約・レプリカ追加と削除を確認する

[2.4.6節](#ch03-naming-contexts-0436105)で整理したアプリケーション NC の制約と参照ドメインを確かめます。隔離した検証用の別フォレスト（`contoso.net`）で `ntdsutil partition management` によりアプリケーション NC（`DC=AppData,DC=contoso,DC=net`）を作成します。確認するのは、`CN=Partitions` の `crossRef`（`msDS-NC-Replica-Locations`・`msDS-SDReferenceDomain`）、連絡先の作成成功とユーザーの作成拒否、2台目 DC へのレプリカ追加、および `delete nc` による削除です。構成 NC へ `crossRef` を作成・削除する操作のため、Enterprise Admins 権限を持つアカウントで隔離された検証用フォレストに対して実施し、確認後に `delete nc` で削除してください。

```powershell
ntdsutil "partition management" connections "connect to server fdc01.contoso.net" quit "create nc DC=AppData,DC=contoso,DC=net fdc01.contoso.net" quit quit | Select-String 'successfully|adding'
$cfg = (Get-ADRootDSE).configurationNamingContext
Get-ADObject -SearchBase "CN=Partitions,$cfg" -LDAPFilter '(nCName=DC=AppData,DC=contoso,DC=net)' -Properties nCName,msDS-NC-Replica-Locations,msDS-SDReferenceDomain | Format-List nCName,msDS-NC-Replica-Locations,msDS-SDReferenceDomain
New-ADObject -Type contact -Name appc1 -Path 'DC=AppData,DC=contoso,DC=net'; "Contact created in AppNC: $((Get-ADObject 'CN=appc1,DC=AppData,DC=contoso,DC=net').Name)"
try { New-ADObject -Type user -Name appu1 -Path 'DC=AppData,DC=contoso,DC=net' } catch { '[User in AppNC rejected] ' + $_.Exception.Message }
ntdsutil "partition management" connections "connect to server fdc01.contoso.net" quit "add nc replica DC=AppData,DC=contoso,DC=net fdc02.contoso.net" quit quit | Select-String 'successfully|adding'
Get-ADObject -SearchBase "CN=Partitions,$cfg" -LDAPFilter '(nCName=DC=AppData,DC=contoso,DC=net)' -Properties msDS-NC-Replica-Locations | Select-Object @{n='Replicas';e={($_.('msDS-NC-Replica-Locations')|%{$_.Split(',')[1]}) -join ', '}} | Format-List
ntdsutil "partition management" connections "connect to server fdc01.contoso.net" quit "delete nc DC=AppData,DC=contoso,DC=net" quit quit | Select-String 'successfully|deleting'
```

<a id="ch03-screen-verify-03-25" name="ch03-screen-verify-03-25"></a>

![画面3-12 アプリケーション NC 作成、crossRef、連絡先可・ユーザー不可、レプリカ追加と削除](../images/captures/VERIFY-03-25.png)

**画面3-12**　アプリケーション NC 作成、crossRef、連絡先可・ユーザー不可、レプリカ追加と削除

[画面3-12](#ch03-screen-verify-03-25)では、作成直後の `crossRef` で `msDS-SDReferenceDomain` が既定の親ドメイン NC（`DC=contoso,DC=net`）を指し、アプリケーション NC 内への `contact` 作成は成功する一方、`user` 作成は `Security principal objects can only be created inside domain naming contexts` で拒否されています。`add nc replica` の実行後に `crossRef` を再照会すると `msDS-NC-Replica-Locations` へ2台目の DC（`FDC02`）が加わっており、レプリカの配置先をドメイン全体とは独立に選べること、確認後は `delete nc` で `crossRef` ごとアプリケーション NC を削除して元に戻せることが確認できます（削除完了をコマンド出力で確かめる場合は、続けて同じ `Get-ADObject` を再実行し結果が空になることを確認します）。

アプリケーション NC でのオブジェクト種別とレプリカ追加前後の違いをまとめます。

| 条件・操作 | 結果 | 意味 |
|---|---|---|
| `contact`（非セキュリティ主体）を作成 | 成功 | アプリケーション NC は非セキュリティ主体の保存に対応 |
| `user`（セキュリティ主体）を作成 | `Security principal objects can only be created inside domain naming contexts` で拒否 | セキュリティ主体はドメイン NC にしか作れない |
| `add nc replica` 実行前 vs 実行後 | `FDC01` のみ → `FDC01, FDC02` へ増加 | ドメイン全体ではなく指定した DC だけに複製範囲を広げられる |

<a id="ch03-observe-transactions" name="ch03-observe-transactions"></a>

### 4.3 属性値の書き換えを確認する

書き込みとトランザクション（[2.6節](#ch03-transactions)）の挙動について、多値属性への `-Replace` と `-Add` の違い、および1回の Modify 要求の原子性を実機で確認します。

<a id="ch03-screen-verify-03-13-section" name="ch03-screen-verify-03-13-section"></a>

#### 4.3.1 古い一覧からの replace が、その間に加えた値を消す

[2.6.2節](#ch03-transactions-ed1abb7)で説明した Modify の更新方式の違いを確かめるため、[4.1節](#ch03-ho-tools)で作った試験用 OU に検証用ユーザー（`user02`）を作成し、多値属性 `otherTelephone` に対して `-Replace` と `-Add` を組み合わせ、古い読み取り結果をもとにした `-Replace` が別操作の追加分を上書き消去することを確認します。確認後は `-Clear otherTelephone` と作成したユーザーの削除で元に戻します。

```powershell
# dc01 上で実行する
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADUser -Name user02 -SamAccountName user02 -Path $ou
Set-ADUser -Identity user02 -Replace @{otherTelephone = 'A','B'}
$x = (Get-ADUser -Identity user02 -Properties otherTelephone).otherTelephone; $x -join ', '
Set-ADUser -Identity user02 -Add @{otherTelephone = 'C'}
(Get-ADUser -Identity user02 -Properties otherTelephone).otherTelephone -join ', '
Set-ADUser -Identity user02 -Replace @{otherTelephone = @($x) + 'D'}
(Get-ADUser -Identity user02 -Properties otherTelephone).otherTelephone -join ', '
Set-ADUser -Identity user02 -Add @{otherTelephone = 'E'}
(Get-ADUser -Identity user02 -Properties otherTelephone).otherTelephone -join ', '
Set-ADUser -Identity user02 -Clear otherTelephone
Remove-ADUser -Identity user02 -Confirm:$false
```

<a id="ch03-screen-verify-03-13" name="ch03-screen-verify-03-13"></a>

![画面3-13 古い一覧からの replace が、その間に加えた値を消す](../images/captures/VERIFY-03-13.png)

**画面3-13**　古い一覧からの replace が、その間に加えた値を消す

試験用ユーザーの多値属性 `otherTelephone` を `Set-ADUser` の `-Replace` と `-Add` で順に更新した結果が[画面3-13](#ch03-screen-verify-03-13)です。まず `A` と `B` を `-Replace` で設定すると、`B`、`A` と表示されます。この一覧を変数 `$x` に保存しておき、別の更新として `-Add` で `C` を加えた状態が `C`、`B`、`A` です。ここで、古い一覧 `$x` に `D` を足したものを `-Replace` で書き戻すと、結果は `D`、`B`、`A` となり、`C` が消えます。最後に `-Add` で `E` を加えると、既存の値は残ったまま `E`、`D`、`B`、`A` が並びます。`-Replace` は値の集合全体を置き換え、`-Add` は指定した値だけを加えるので、古い一覧から組み立てた replace は、その間に行われた別の更新を消しうることが分かります。また、表示の順は値を加えた順とは一致しておらず、多値属性の値の順序は保証されないことも読み取れます。

多値属性を更新するときの操作方法の違いは次のとおりです。

| 更新の操作 | 既存の別操作が追加した値（`C`） | 結果の一覧 |
|---|---|---|
| 古い一覧をもとに `-Replace` | 上書きされて消える | `D, B, A`（`C` が失われる） |
| 差分だけを指定する `-Add` | 既存の値がそのまま残る | `E, D, B, A`（追記される） |

<a id="ch03-observe-modify-atomicity" name="ch03-observe-modify-atomicity"></a>

#### 4.3.2 1回の Modify の原子性と単一値属性への追加拒否を確認する

[2.6.2節](#ch03-transactions-ed1abb7)と[2.6.5節](#ch03-transactions-7882a3d)で整理した 1 要求の原子性を、[4.1節](#ch03-ho-tools)で作った試験用 OU の子 OU と一時ユーザーで確かめます。1回の Modify 要求に正しい属性更新と値域（`rangeUpper`）を超える更新を混ぜて送ったときに要求全体が失敗して元の値が残ること、および単一値属性に2つ目の値を追加（`Add`）すると拒否されることを確認します。確認後は作成したユーザーと子 OU を削除して元に戻します。

```powershell
# dc01 上で実行する
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name ModifyTest -Path $base -ProtectedFromAccidentalDeletion:$false
$ou = "OU=ModifyTest,$base"
New-ADUser -Name mod01 -SamAccountName mod01 -Department 'Initial' -Path $ou
$sch = (Get-ADRootDSE).schemaNamingContext
Get-ADObject -SearchBase $sch -LDAPFilter '(|(lDAPDisplayName=employeeID)(lDAPDisplayName=department))' -Properties lDAPDisplayName,isSingleValued,rangeUpper | Format-Table lDAPDisplayName,isSingleValued,rangeUpper -AutoSize
try { Set-ADUser mod01 -Replace @{department='Sales'; employeeID=('1'*40)} } catch { '[atomic modify] ' + $_.Exception.Message }
Get-ADUser mod01 -Properties department,employeeID | Format-List department,employeeID
try { Set-ADUser mod01 -Add @{department='Second'} } catch { '[single-value add] ' + $_.Exception.Message }
Remove-ADUser -Identity mod01 -Confirm:$false
Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false
```

<a id="ch03-screen-verify-03-24" name="ch03-screen-verify-03-24"></a>

![画面3-14 1回の Modify 要求の原子的ロールバックと単一値属性への追加拒否](../images/captures/VERIFY-03-24.png)

**画面3-14**　1回の Modify 要求の原子的ロールバックと単一値属性への追加拒否

[画面3-14](#ch03-screen-verify-03-24)では、`department`（`isSingleValued: True`、`rangeUpper: 64`）と `employeeID`（`isSingleValued: True`、`rangeUpper: 16`）を事前に確認したうえで、`department='Sales'`（正当）と40文字の `employeeID`（`rangeUpper` 超過）を1回の `Set-ADUser -Replace` で送っています。要求は `A value for the attribute was not in the acceptable range of values` で失敗し、直後に読み直すと `department` も `Sales` にならず変更前の `Initial` のまま保たれています。続けて `department` に2つ目の値を `-Add` すると、`Multiple values were specified for an attribute that can have only one value` で拒否されます。

1回の Modify に違反が混ざった場合と単一値属性への追加で起きる動作は次のとおりです。

| 実行した更新 | サーバーの応答 | 属性値の残り方 |
|---|---|---|
| 正常な `department='Sales'` と上限超過の `employeeID` を同時送信 | `not in the acceptable range of values` で失敗 | トランザクション全体がロールバックし、`department` は元の `Initial` のまま |
| 単一値属性 `department` に2つ目の値を `-Add` | `Multiple values were specified...` で拒否 | 既存の `Initial` がそのまま残る |

<a id="ch03-observe-log-and-checkpoint" name="ch03-observe-log-and-checkpoint"></a>

### 4.4 DB の配置とヘッダーの状態を確認する

ログとチェックポイント、シャットダウン状態、およびソフト回復（[2.7節](#ch03-log-and-checkpoint)）を、レジストリ設定・ファイル一覧・`esentutl` 出力で確認します。

<a id="ch03-observe-ntds-folder-files-sizes" name="ch03-observe-ntds-folder-files-sizes"></a>
<a id="ch03-screen-verify-03-31" name="ch03-screen-verify-03-31"></a>
<a id="ch03-screen-verify-03-07-section" name="ch03-screen-verify-03-07-section"></a>

#### 4.4.1 NTDS の配置のレジストリ値とフォルダーのファイル

[2.7.4節](#ch03-log-and-checkpoint-c377301)で見た構成ファイルの配置を確かめるため、DC のレジストリに記録された NTDS のパス設定と、データベースのフォルダーに並ぶ `ntds.dit`・トランザクションログ・チェックポイント・予約ログの一覧およびサイズを確認します。

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' |
    Select-Object 'DSA Database file', 'Database log files path', 'DSA Working Directory' | Format-List
Get-ChildItem 'C:\Windows\NTDS' -Force |
    Select-Object Name, Length, LastWriteTime | Format-Table -AutoSize
```

<a id="ch03-screen-verify-03-07" name="ch03-screen-verify-03-07"></a>

![画面3-15 NTDS の配置のレジストリ値とフォルダーのファイル](../images/captures/VERIFY-03-07.png)

**画面3-15**　NTDS の配置のレジストリ値とフォルダーのファイル

NTDS のファイルの配置をレジストリ（`HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters`）から読み、そのフォルダーを `Get-ChildItem -Force` で一覧にすると、[画面3-15](#ch03-screen-verify-03-07)のように表示されます。`DSA Database file` は `C:\WINDOWS\NTDS\ntds.dit`、`Database log files path` と `DSA Working Directory` は `C:\WINDOWS\NTDS` です。配置は昇格のときに変えられるので、実際の場所はこのレジストリの値で確かめます。フォルダーには、`ntds.dit`（41,943,040バイト）のほかに、現在のログ `edb.log`、世代番号の付いたログ `edb00003.log`、チェックポイント `edb.chk`、予約ログ `edbres00001.jrs` と `edbres00002.jrs`、一時ログ `edbtmp.log`、一時 DB `temp.edb`、flush map `ntds.jfm` が並び、[2.7.4節](#ch03-log-and-checkpoint-c377301)の表に挙げたファイルがそろっています。ログの類（`edb.log`、`edb00003.log`、`edbres00001.jrs`、`edbres00002.jrs`、`edbtmp.log`）は、どれも10,485,760バイト（10MB）です。予約ログの名前は `edbres00001.jrs` の形です。世代番号の付いたログの数や番号は、DC の運用の経過によって変わります。

ESE の一般的なリファレンスでは、ログの拡張子に `.log` と `.jtx`、チェックポイントに `.chk` と `.jcp` のような選択肢があり、どちらを使うかはアプリケーションの設定で決まります。予約ログの `.jrs` も同じ資料に出てきます。そのため、AD DS で実際に使われるファイル名、ログのサイズ、配置は、ESE の一般的な既定値から、そのまま決まるわけではありません。実際の DC のファイルを見て確かめる必要があります（[画面3-15](#ch03-screen-verify-03-07)）[[5]](#ch03-ref-5)。

<a id="ch03-screen-verify-03-08-e-section" name="ch03-screen-verify-03-08-e-section"></a>

#### 4.4.2 AD DS を正常に停止した後のヘッダーとチェックポイント（Clean Shutdown）

[2.7.8節](#ch03-log-and-checkpoint-9604071)の正常停止状態を確かめるため、AD DS サービスを正常に停止した状態で、`esentutl /mh` と `esentutl /mk` により `ntds.dit` のヘッダー（`Clean Shutdown`）と `edb.chk` のチェックポイントを確認します。停止中の DC は認証やディレクトリ照会に応答しなくなるため、ほかに稼働中の DC がある検証環境で実施し、確認後は `net start ntds`（および一緒に停止した関連サービスの起動確認）で元に戻します。

```powershell
net stop ntds /y
esentutl /mh C:\Windows\NTDS\ntds.dit |
    Select-String 'Checksum|State:|Log Required|Last Consistent|Last Attach|cbDbPage'
esentutl /mk C:\Windows\NTDS\edb.chk |
    Select-String 'Checkpoint:|CircLog' -Context 0,1
net start ntds
```

<a id="ch03-screen-verify-03-08-e" name="ch03-screen-verify-03-08-e"></a>

![画面3-16a AD DS を正常に停止した後のヘッダーとチェックポイント（Clean Shutdown）](../images/captures/VERIFY-03-08-e.png)

**画面3-16a**　AD DS を正常に停止した後のヘッダーとチェックポイント（Clean Shutdown）

AD DS を `net stop ntds /y` で停止すると、[画面3-16a](#ch03-screen-verify-03-08-e)の先頭のように、依存するサービス（DNS Server、Microsoft Key Distribution Service、Kerberos [Key Distribution Center](../GLOSSARY.md#term-kdc)、Intersite Messaging、DFS Replication）も一緒に止まります。この状態で `esentutl /mh C:\Windows\NTDS\ntds.dit` を実行するとデータベースのヘッダーが表示され、`State` は `Clean Shutdown`、`Log Required` は `0-0 (0x0-0x0)` です。正常に閉じた DB には、開くときに再生すべきログがないことが分かります。`Last Consistent` は `(0xE,7BF,0)` で、この停止の時刻が記録されています。`esentutl /mk C:\Windows\NTDS\edb.chk` でチェックポイントのファイルを読むと、`Checkpoint` と次の行の `DbConsistency` がともに `(0xE,7C0,0)` にそろっており、メモリー上の更新がすべて DB に書き出されて閉じられた状態であることが確認できます。

<a id="ch03-screen-verify-03-08-f-section" name="ch03-screen-verify-03-08-f-section"></a>

#### 4.4.3 動いている DB のシャドウコピーのヘッダーとチェックポイント（Dirty Shutdown）

[2.7.8節](#ch03-log-and-checkpoint-9604071)の未閉鎖状態を確かめるため、稼働中の DC で C ドライブの VSS シャドウコピーを作成し、AD DS を止めずにスナップショット内の `ntds.dit` と `edb.chk` を読んで `Dirty Shutdown` と `Log Required` の意味を確認します。一時的なシャドウコピーとシンボリックリンクを作るため、確認後にリンクとシャドウコピーを削除します。

```powershell
$out = vssadmin create shadow /for=C:
$id  = ($out | Select-String 'Shadow Copy ID:\s*(\{[^}]+\})').Matches[0].Groups[1].Value
$vol = ($out | Select-String 'Shadow Copy Volume Name:\s*(.+)$').Matches[0].Groups[1].Value.Trim()
cmd /c mklink /d C:\ShadowC "$vol\"
esentutl /mh C:\ShadowC\Windows\NTDS\ntds.dit |
    Select-String 'Checksum|State:|Log Required|Last Consistent|Last Attach|cbDbPage'
esentutl /mk C:\ShadowC\Windows\NTDS\edb.chk |
    Select-String 'Checkpoint:|CircLog' -Context 0,1
cmd /c rmdir C:\ShadowC
Get-CimInstance Win32_ShadowCopy | Where-Object ID -eq $id | Remove-CimInstance
```

<a id="ch03-screen-verify-03-08-f" name="ch03-screen-verify-03-08-f"></a>

![画面3-16b 動いている DB のシャドウコピーのヘッダーとチェックポイント（Dirty Shutdown）](../images/captures/VERIFY-03-08-f.png)

**画面3-16b**　動いている DB のシャドウコピーのヘッダーとチェックポイント（Dirty Shutdown）

[画面3-16b](#ch03-screen-verify-03-08-f)は、AD DS が動いたままの DC で取得したシャドウコピーの出力です。シャドウコピーは取得時点のボリュームを記録した読み取り専用のコピーなので、DB を止めずにその瞬間のヘッダーを読めます。ここでは `State` が `Dirty Shutdown`、`Log Required` が `10-14 (0xa-0xe)` です。動いている DB をそのままコピーした時点では、まだ DB 本体に書き出されていないコミット済みの変更がログ側に残っているため、開くには世代 10〜14（`0xA`〜`0xE`）のログを再生する soft 回復が必要になります[[5]](#ch03-ref-5)。`edb.chk` の `Checkpoint` が `(0xA,1,0)`（世代 10）であることも、`Log Required` の下限（`10`）と一致しています。ESE を使う Exchange の検証手順でも、スナップショットから DB を回復するにはチェックポイント世代以降のログがすべて必要であることが説明されています[[36]](#ch03-ref-36)。また、`Last Consistent` は `(0x4,7D4,0)`、`Last Attach` は `(0x4,7D6,268)` で、`Last Attach` のほうが新しく、最後に DB が開かれてから一度も閉じられずに稼働中であることが読み取れます。

[画面3-16a](#ch03-screen-verify-03-08-e)と[画面3-16b](#ch03-screen-verify-03-08-f)のどちらでも、`Expected Checksum` と `Actual Checksum` は一致し、`Bad Checksum Error Count` は `none` です。`Dirty Shutdown` はログによる回復が必要な状態を示すもので、物理的な破損ではないことが分かります。また、`Env` の行の `CircLog` はどちらも `on` であり、[2.7.5節](#ch03-log-and-checkpoint-fcb405e)で説明した circular logging が有効です。

<a id="ch03-observe-soft-recovery" name="ch03-observe-soft-recovery"></a>

#### 4.4.4 Dirty Shutdown の DB コピーをソフト回復しログ欠落時の失敗を確認する

[2.7.2節](#ch03-log-and-checkpoint-203d8d0)と[2.7.8節](#ch03-log-and-checkpoint-9604071)で扱ったクラッシュ回復とログの役割を、稼働中 DC の VSS シャドウコピーから作業フォルダーへ複製した `ntds.dit` とログ一式で確かめます。`Dirty Shutdown` 状態のコピーが `esentutl /r` のソフト回復で `Clean Shutdown` に変わることと、必要なログを1つ欠いたコピーでは回復がエラーで止まることを比較します。DC 上に一時的なシャドウコピーと秘密情報を含む DB のコピーを作る操作なので、稼働中の `C:\Windows\NTDS` は一切変更しません。`C:\Temp\RecovB` は本節の末尾で削除し、回復済みの `C:\Temp\RecovA`・`C:\ShadowC`・シャドウコピーは次の[4.5.2節](#ch03-observe-table-space)で使ったあとに末尾でまとめて削除します（本節だけを実行する場合は、同じ手順で直後にすべて削除してください）。

```powershell
# 正常回復の確認（コピー先 C:\Temp\RecovA に対して実行）
$out = vssadmin create shadow /for=C:
$id  = ($out | Select-String 'Shadow Copy ID:\s*(\{[^}]+\})').Matches[0].Groups[1].Value
$vol = ($out | Select-String 'Shadow Copy Volume Name:\s*(.+)$').Matches[0].Groups[1].Value.Trim()
if (Test-Path C:\ShadowC) { cmd /c rmdir C:\ShadowC }
cmd /c mklink /d C:\ShadowC "$vol\"
New-Item -ItemType Directory -Force C:\Temp\RecovA, C:\Temp\RecovB | Out-Null
Copy-Item C:\ShadowC\Windows\NTDS\ntds.dit, C:\ShadowC\Windows\NTDS\edb*.log, C:\ShadowC\Windows\NTDS\edb.chk, C:\ShadowC\Windows\NTDS\edbres*.jrs C:\Temp\RecovA\
Copy-Item C:\Temp\RecovA\* C:\Temp\RecovB\
esentutl /mh C:\Temp\RecovA\ntds.dit | Select-String 'State:|Log Required:|Last Consistent:|cbDbPage:'
esentutl /r edb /l C:\Temp\RecovA /s C:\Temp\RecovA /d C:\Temp\RecovA
esentutl /mh C:\Temp\RecovA\ntds.dit | Select-String 'State:|Log Required:|Last Consistent:'

# 必要ログ欠落時の失敗確認（コピー先 C:\Temp\RecovB から edb.log を削除して実行）
Get-ChildItem C:\Temp\RecovB\edb*.log | Select-Object Name, Length
$log = Get-ChildItem C:\Temp\RecovB\edb*.log | Sort-Object Name | Select-Object -First 1
Remove-Item $log.FullName -Force; "Removed: $($log.Name)"
esentutl /r edb /l C:\Temp\RecovB /s C:\Temp\RecovB /d C:\Temp\RecovB
Remove-Item C:\Temp\RecovB -Recurse -Force
```

<a id="ch03-screen-verify-03-21-a-a" name="ch03-screen-verify-03-21-a-a"></a>

![画面3-17 Dirty Shutdown 状態の DB コピーに対する esentutl /r ソフト回復（前半）](../images/captures/VERIFY-03-21-a-a.png)

**画面3-17**　Dirty Shutdown 状態の DB コピーに対する esentutl /r ソフト回復（前半）

<a id="ch03-screen-verify-03-21-a-b" name="ch03-screen-verify-03-21-a-b"></a>

![画面3-18 ソフト回復後の Clean Shutdown と Log Required 0-0 の確認（後半）](../images/captures/VERIFY-03-21-a-b.png)

**画面3-18**　ソフト回復後の Clean Shutdown と Log Required 0-0 の確認（後半）

<a id="ch03-screen-verify-03-21-b" name="ch03-screen-verify-03-21-b"></a>

![画面3-19 必要なログを1つ欠いた場合の JET_errRequiredLogFilesMissing（-543）](../images/captures/VERIFY-03-21-b.png)

**画面3-19**　必要なログを1つ欠いた場合の JET_errRequiredLogFilesMissing（-543）

[画面3-17](#ch03-screen-verify-03-21-a-a)では、シャドウコピーから複製した `ntds.dit` の回復前は `cbDbPage: 32768`、`State: Dirty Shutdown`、`Log Required: 15-18 (0xf-0x12)` です。同じフォルダー内のログに対して `esentutl /r edb /l C:\Temp\RecovA /s C:\Temp\RecovA /d C:\Temp\RecovA` を実行すると2.94秒で完了し、[画面3-18](#ch03-screen-verify-03-21-a-b)のとおり `State: Clean Shutdown`、`Log Required: 0-0 (0x0-0x0)` へ変わり、`Last Consistent` も最新時点へ更新されます。一方、同じコピーから `edb.log` を1つ削除した[画面3-19](#ch03-screen-verify-03-21-b)では、回復が `error -543 (JET_errRequiredLogFilesMissing, The required log files for recovery is missing.)` で中断しています。`Dirty Shutdown` 自体は物理破損ではなく、必要な世代のログがそろえばソフト回復で整合状態へ戻せることと、ログ欠落時には開けないことが対比して確かめられます。`C:\Temp\RecovB` は確認直後に削除し、`C:\Temp\RecovA`・`C:\ShadowC`・一時シャドウコピーは次の 4.5.2節の確認を終えた時点で削除します（本節だけを実行する場合は同じ手順で直後にすべて削除します）。

トランザクションログの有無によるソフト回復の結果の違いは次のとおりです。

| ログファイルの状態 | `esentutl /r` の結果 | 回復後の `State` / `Log Required` |
|---|---|---|
| 必要な世代がそろっている（`RecovA`） | 正常完了（2.94秒） | `Clean Shutdown` / `0-0 (0x0-0x0)` |
| 必要なログを1つ欠いている（`RecovB`） | `error -543`（`JET_errRequiredLogFilesMissing`）で中断 | `Dirty Shutdown` のまま開けない |

ログはそろっていて、チェックポイントファイル（`edb.chk`）だけがない場合も試せます。Windows Server 2025 の DC で、別に取ったシャドウコピーから `ntds.dit`、`edb*.log`、`edbres*.jrs` だけを作業フォルダーへコピーし（`edb.chk` は除く）、同じ `esentutl /r edb` を実行した結果は次のとおりです。

| 項目 | 値 |
| --- | --- |
| 回復前のヘッダー | `State: Dirty Shutdown`、`Log Required: 56-63 (0x38-0x3f)` |
| シャドウコピー内の `edb.chk` | `Checkpoint: (0x38,1,0)`（世代 56。コピーはしていない） |
| 作業フォルダーのログ | 世代 54〜63（`edb00036.log`〜`edb0003E.log` と `edb.log`） |
| `esentutl /r` の結果 | 1.47秒で正常に完了 |
| 回復後のヘッダー | `State: Clean Shutdown`、`Log Required: 0-0 (0x0-0x0)`。作業フォルダーに新しい `edb.chk` が作られた |

この例では、ヘッダーの `Log Required` が示す世代 56〜63 のログがそろっていたので、チェックポイントファイルがなくても soft 回復できました。

この操作では、作業フォルダーに `ntds.dit`、`edb*.log`、`edbres*.jrs` をコピーし（`edb.chk` は対象から除きます）、`esentutl /r edb /l 作業フォルダー /s 作業フォルダー /d 作業フォルダー` を実行します。作業フォルダーには秘密情報を含む `ntds.dit` のコピーが、DC には追加のシャドウコピーが残るので、確認が済んだら作業フォルダーを `Remove-Item -Recurse -Force` で削除し、シャドウコピーも、その ID を `$id` に入れて `Get-CimInstance Win32_ShadowCopy | Where-Object ID -eq $id | Remove-CimInstance` で削除します。

<a id="ch03-observe-tables-and-pages" name="ch03-observe-tables-and-pages"></a>

### 4.5 セキュリティ記述子と表の内訳を確認する

データベース内部の表構造（[3.1節](#ch03-tables-and-pages)）について、セキュリティ記述子の単一インスタンス化の前提となるセキュリティ記述子定義言語（SDDL）の一致条件と、[4.4.4節](#ch03-observe-soft-recovery)で `Clean Shutdown` にした DB コピー（`C:\Temp\RecovA`）の表およびスペースの内訳を実機で確認します。

<a id="ch03-screen-verify-03-06-section" name="ch03-screen-verify-03-06-section"></a>

#### 4.5.1 同じ OU のユーザー3人のセキュリティ記述子の比較（長さ、一致、差分）

[3.1.6節](#ch03-tables-and-pages-8328ee1)で説明した単一インスタンス化の条件を確かめるため、[4.1節](#ch03-ho-tools)で作った試験用 OU に3人のユーザーを作成し、1人だけに明示的な ACE を追加してセキュリティ記述子（SDDL）が一致する条件と差分が生じる条件を確認します。確認後は作成した3人のユーザーを削除して元に戻します。

```powershell
# dc01 上で実行する
Import-Module ActiveDirectory
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADUser -Name acct01 -SamAccountName acct01 -Path $ou
New-ADUser -Name acct02 -SamAccountName acct02 -Path $ou
New-ADUser -Name acct03 -SamAccountName acct03 -Path $ou
dsacls "CN=acct03,$ou" /G 'AD\acct01:GR' | Out-Null

$acls = 'acct01','acct02','acct03' | ForEach-Object {
    $a = Get-Acl "AD:\CN=$_,$ou"
    [pscustomobject]@{ Name = $_; Owner = $a.Owner; SddlLength = $a.Sddl.Length; Sddl = $a.Sddl }
}
$acls | Select-Object Name, Owner, SddlLength | Format-Table -AutoSize
"acct01 == acct02: $($acls[0].Sddl -eq $acls[1].Sddl)"
"acct01 == acct03: $($acls[0].Sddl -eq $acls[2].Sddl)"
Compare-Object ($acls[0].Sddl -split '(?<=\))') ($acls[2].Sddl -split '(?<=\))')

Remove-ADUser -Identity acct01 -Confirm:$false
Remove-ADUser -Identity acct02 -Confirm:$false
Remove-ADUser -Identity acct03 -Confirm:$false
```

<a id="ch03-screen-verify-03-06" name="ch03-screen-verify-03-06"></a>

![画面3-20 同じ OU のユーザー3人のセキュリティ記述子の比較（長さ、一致、差分）](../images/captures/VERIFY-03-06.png)

**画面3-20**　同じ OU のユーザー3人のセキュリティ記述子の比較（長さ、一致、差分）

同じ OU に3人のユーザー（`acct01`、`acct02`、`acct03`）を作り、`acct03` にだけ `dsacls` で明示的な ACE を1つ加えてから、`Get-Acl` で3人の記述子を読み、`Owner` と `Sddl` の長さを表にして、`Sddl` どうしを比べると、[画面3-20](#ch03-screen-verify-03-06)のようになります。所有者は3人とも同じ `Domain Admins` です。`Sddl` の長さは `acct01` と `acct02` が4120文字、`acct03` が4181文字で、`acct01` と `acct02` の `Sddl` は文字列として完全に一致します（`-eq` の結果が `True`）。同じ場所に同じ方法で作ったので、OU から継承した ACE も既定の ACE も同じになり、記述子全体が一致して、SD 表の1つの記述子を共用できる状態になっています。一方、`acct01` と `acct03` を `-eq` で比べると `False` になります。`Sddl` を ACE の区切り（`)`）で分けて `Compare-Object` に渡すと、違う ACE だけが表示され、`acct03` の側にだけ、`acct01` に読み取りを許す `(A;;LCRPLORC;;;S-1-5-21-…-1267)` という明示的な ACE が1つあることが分かります。ACE が1つ違うだけで記述子全体が別のものになり、`acct03` はほかの2人と記述子を共用できなくなります。なお、記述子が実際に共用されているかどうかは、LDAP で読める値には現れません。

明示的な ACE を追加していない状態（OFF）と追加した状態（ON）でのセキュリティ記述子の違いをまとめます。

| 明示的な ACE の有無 | SDDL 長 | 他のユーザーとの一致（`-eq`） | SD 表での扱い |
|---|---|---|---|
| なし（継承・既定のみ：`acct01`・`acct02`） | `4120` 文字 | `True`（完全一致） | 同じ1行の記述子を共用できる |
| あり（`dsacls` で1件追加：`acct03`） | `4181` 文字 | `False`（差分 1 ACE） | 個別の記述子として別行になる |

<a id="ch03-observe-table-space" name="ch03-observe-table-space"></a>

#### 4.5.2 Clean Shutdown 後の DB コピーで表とスペースの内訳を確認する

[3.1.1節](#ch03-tables-and-pages-29b958e)の表構成と[3.3.2節](#ch03-garbage-collection-02a3d98)の空間再利用の単位を確かめるため、[4.4.4節](#ch03-observe-soft-recovery)で `Clean Shutdown` にしたコピー（`C:\Temp\RecovA`）に対し、`esentutl /mm` で中心の3つの表（`datatable`・`link_table`・`sd_table`）の存在を、`esentutl /ms` で表ごとの所有領域と内部の空き領域を確認します。確認対象は一時コピーのみで、終了後にコピー・リンク・シャドウコピーをすべて削除して元に戻します。

```powershell
esentutl /mh C:\Temp\RecovA\ntds.dit | Select-String 'State:|cbDbPage:'
esentutl /mm C:\Temp\RecovA\ntds.dit | Select-String 'datatable|link_table|sd_table'
esentutl /ms C:\Temp\RecovA\ntds.dit | Select-String 'SPACE DUMP|Name\s+Type|datatable|link_table|sd_table|Owned|Avail|Total' | Select-Object -First 28
Remove-Item C:\Temp\RecovA -Recurse -Force
cmd /c rmdir C:\ShadowC
# 別セッションで実行して $id が空の場合は vssadmin list shadows /for=C: で確認した Shadow Copy ID を $id に入れてから削除する
if ($id) { Get-CimInstance Win32_ShadowCopy | Where-Object ID -eq $id | Remove-CimInstance } else { vssadmin list shadows /for=C: }
```

<a id="ch03-screen-verify-03-22" name="ch03-screen-verify-03-22"></a>

![画面3-21 Clean Shutdown 後の ntds.dit コピーにおける表一覧と SPACE DUMP](../images/captures/VERIFY-03-22.png)

**画面3-21**　Clean Shutdown 後の ntds.dit コピーにおける表一覧と SPACE DUMP

[画面3-21](#ch03-screen-verify-03-22)では、`cbDbPage: 32768`・`State: Clean Shutdown` の DB に対して、`esentutl /mm` で `datatable`・`link_table`・`sd_table` の3つの表が並び、`esentutl /ms` の `SPACE DUMP` で表ごとの所有領域（`Owned(MB)`）と表内の空き領域（`Avail(MB)`）が別々に記録されています。この時点では `datatable` が 32.438MB 所有（空き 3.344MB）、`link_table` が 8.063MB 所有（空き 5.219MB）、`sd_table` が 1.438MB 所有（空き 0.032MB）となっています。空き領域が DB 全体で1か所にまとまっているのではなく、表ごとの所有単位に分かれて管理されていることが分かります。

<a id="ch03-observe-garbage-collection" name="ch03-observe-garbage-collection"></a>

### 4.6 ディスクの空き容量と DB の形式を確認する

ボリュームの空きと DB 内部の空きの違い、デフラグ、およびページ形式（[3.3節](#ch03-garbage-collection)）を実機で確認します。

<a id="ch03-screen-verify-03-18-section" name="ch03-screen-verify-03-18-section"></a>

#### 4.6.1 ntdsutil の files info と Get-Volume で ボリュームの空きの違いを確認する

[3.3.3節](#ch03-garbage-collection-76d9c02)で整理した2種類の空き容量を確かめるため、AD DS を一時停止した DC で `ntdsutil` の `files info` と `Get-Volume` を比べ、ファイルシステム上の空き容量と `ntds.dit`・ログの合計サイズを確認します。`ntdsutil` の `files` メニューはオフライン保守用のため、`net stop ntds /y` で停止できる検証用 DC で実行し、確認後に `net start ntds` で再開します。

```powershell
net stop ntds /y
ntdsutil "activate instance ntds" files info quit quit
Get-Volume -DriveLetter C | Format-List DriveLetter, SizeRemaining, Size
net start ntds
```

<a id="ch03-screen-verify-03-18" name="ch03-screen-verify-03-18"></a>

![画面3-22 ntdsutil の files info と Get-Volume でボリュームの空きを比べる](../images/captures/VERIFY-03-18.png)

**画面3-22**　ntdsutil の files info と Get-Volume でボリュームの空きを比べる

AD DS を停止した DC（`DC03`）で、`ntdsutil` の `activate instance ntds`、`files`、`info` と、`Get-Volume` を実行すると、[画面3-22](#ch03-screen-verify-03-18)のようになります。ドライブの空きは、`ntdsutil` では `free(39.7 Gb)`、`Get-Volume` では `SizeRemaining` が42,707,804,160バイト（約 39.8GiB）で、小数点以下の丸めが違うだけで同じ値を指しています。これは DB の外側の空きであり、`ntds.dit` の 48.0 Mb やログの合計の 90.0 Mb とは別の尺度です。ログの 90.0 Mb は 10.0 Mb のファイル9つの合計で、予約ログ（`edbres00001.jrs`、`edbres00002.jrs`）と一時ログ（`edbtmp.log`）を含みます。DB の内部の空き（white space）は、この出力には現れず、ガベージコレクションの後のイベント 1646 で確認できます（[4.6.4節](#ch03-observe-gc-online-defrag)）。

<a id="ch03-screen-verify-03-19-section" name="ch03-screen-verify-03-19-section"></a>

#### 4.6.2 ntdsutil の compact で別のフォルダーに DB を作り直す

[3.3.4節](#ch03-garbage-collection-2818550)のオフラインデフラグの動作を確かめるため、AD DS を一時停止した DC で `ntdsutil` の `compact to` を実行し、元の `ntds.dit` とは別のフォルダーに再構築ファイルが作られる動作を確認します。ここでは実際の DB 差し替えは行わず、確認後に作業用フォルダーを削除して `net start ntds` でサービスを再開します。

```powershell
net stop ntds /y
(Get-Item C:\Windows\NTDS\ntds.dit).Length
New-Item -ItemType Directory -Force C:\NTDS-Compact | Out-Null
ntdsutil "activate instance ntds" files "compact to C:\NTDS-Compact" quit quit
Get-Item C:\Windows\NTDS\ntds.dit, C:\NTDS-Compact\ntds.dit | Format-Table FullName, Length
Remove-Item C:\NTDS-Compact -Recurse -Force
net start ntds
```

<a id="ch03-screen-verify-03-19" name="ch03-screen-verify-03-19"></a>

![画面3-23 ntdsutil の compact で別のフォルダーに DB を作り直す](../images/captures/VERIFY-03-19.png)

**画面3-23**　ntdsutil の compact で別のフォルダーに DB を作り直す

AD DS を停止した DC（`DC03`）で、`ntdsutil` の `activate instance ntds`、`files` と進み、`compact to C:\NTDS-Compact` を実行すると、[画面3-23](#ch03-screen-verify-03-19)のようになります。進行状況の見出しの `(omplete)` は、`ntdsutil` の表示のままです。`ntdsutil` は元の `ntds.dit` を置き換えず、指定したフォルダーに作り直した DB を作ります。実行した後も、`C:\Windows\NTDS\ntds.dit` は50331648バイト（48MB）のままで、`C:\NTDS-Compact\ntds.dit` が別のファイルとして100663296バイト（96MB）できている状態です。出力の最後には、作り直した DB を元の場所へコピーし、古いログを削除するよう案内が出ます。実際に置き換えるのは、この案内に従ってコピーしたときであり、その前にバックアップを取り、置き換えた後に DB の整合を確かめる必要があります。この例では、作り直したほうが元より大きくなっています。サポート資料は、作り直したファイルの大きさは元のファイルの断片化の程度によって変わり、元より大きくなることも小さくなることもあると説明しています[[35]](#ch03-ref-35)。上のコードの最後の `Remove-Item` は、作り直した DB を置いた作業用のフォルダーを削除する操作で、案内に従った元の場所へのコピーは行っていません。

<a id="ch03-screen-verify-03-12-a-section" name="ch03-screen-verify-03-12-a-section"></a>

#### 4.6.3 NTDS Settings の msDS-JetDBPageSize

[3.1.3節](#ch03-tables-and-pages-304fc23)と[3.6.1節](#ch03-version-effects-89c25af)のページ形式の違いを確かめるため、構成 NC にある各 DC の NTDS Settings（`nTDSDSA`）オブジェクトの `msDS-JetDBPageSize` 属性を読み、DC ごとの DB ページ形式を確認します。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
Get-ADObject -LDAPFilter '(objectClass=nTDSDSA)' -SearchBase $cfg -Properties msDS-JetDBPageSize |
    Format-List distinguishedName, msDS-JetDBPageSize
```

<a id="ch03-screen-verify-03-12-a" name="ch03-screen-verify-03-12-a"></a>

![画面3-24a NTDS Settings の msDS-JetDBPageSize](../images/captures/VERIFY-03-12-a.png)

**画面3-24a**　NTDS Settings の msDS-JetDBPageSize

各 DC の NTDS Settings オブジェクトの `msDS-JetDBPageSize` を確認すると、[画面3-24a](#ch03-screen-verify-03-12-a)のように、`DC01` も `DC02` も `32768` で、どちらも 32k 対応形式の DB であることが分かります。32KB ページの任意機能を有効にするまでは 8k シミュレーション（8KB ページとしての動作）で動きます（詳しくは[第4章](04-database-32k-pages.md#ch04-overview)で扱います）。

<a id="ch03-observe-gc-online-defrag" name="ch03-observe-gc-online-defrag"></a>

#### 4.6.4 ガベージコレクション後の内部空きとオンラインデフラグを確認する

[3.3.1節](#ch03-garbage-collection-90befb3)と[3.3.4節](#ch03-garbage-collection-2818550)の回収とオンラインデフラグを確かめるため、対象の DC（`dc03`）上で診断ログの `6 Garbage Collection` を既定の `0`（OFF）から `1`（ON）へ上げ、rootDSE の `doGarbageCollection` への書き込みでガベージコレクションとオンラインデフラグを手動実行します。実行後、イベントビューアー（`eventvwr.msc`）で `Applications and Services Logs` → `Directory Service`（アプリケーションとサービスログ → Directory Service）を開き、右ペインの `Filter Current Log...`（現在のログをフィルター）でイベント ID に `700, 701, 1646` を指定して絞り込むと、DB 内部の空き容量とオンラインデフラグの開始・完了を確認できます。確認が終わったら診断ログを元の値へ戻します。

```powershell
# 対象のドメインコントローラー（dc03）自身の管理者 PowerShell で実行する
$diagPath = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics'
$origGcLog = (Get-ItemProperty -Path $diagPath -Name '6 Garbage Collection').'6 Garbage Collection'
Set-ItemProperty -Path $diagPath -Name '6 Garbage Collection' -Value 1
$root = [ADSI]'LDAP://dc03.ad.example.com/RootDSE'; $root.Put('doGarbageCollection', 1); $root.SetInfo()
Start-Sleep -Seconds 15

# イベントビューアーを開いて Directory Service ログをイベント ID 700,701,1646 で絞り込む
eventvwr.msc

# 確認後に診断ログを元の値へ戻す
Set-ItemProperty -Path $diagPath -Name '6 Garbage Collection' -Value $origGcLog
```

<a id="ch03-screen-verify-03-12-b" name="ch03-screen-verify-03-12-b"></a>

![画面3-24b Directory Service ログのイベント 701（オンラインデフラグの完了）](../images/captures/VERIFY-03-12-b.png)

**画面3-24b**　Directory Service ログのイベント 701（オンラインデフラグの完了）

[画面3-24b](#ch03-screen-verify-03-12-b)はオンラインデフラグ完了時に記録されたイベント 701 のプロパティです。同じ絞り込みで確認できるイベント 700・701・1646 の内容と読み方は次の表のとおりです。

| イベント ID | ログ名 | ソース | レベル / タスク | 主な記録内容と読み方 |
|---|---|---|---|---|
| `700` | `Directory Service` | `NTDS ISAM` | `Information` / `Online Defragmentation` | `Online defragmentation is beginning a full pass on database 'C:\WINDOWS\NTDS\ntds.dit'.` オンラインデフラグの開始を示す |
| `701` | `Directory Service` | `NTDS ISAM` | `Information` / `Online Defragmentation` | `Online defragmentation has completed a full pass on database 'C:\WINDOWS\NTDS\ntds.dit', freeing 3 pages.`（別回では `freeing 2 pages`）。完了と解放ページ数・所要時間・累計回数を示し、定期的に動いていれば空き領域が再利用されている |
| `1646` | `Directory Service` | `NTDS General` | `Information` / `Garbage Collection` | `6 Garbage Collection` を `1` 以上にしたときに出力。DB 内部の空き容量（`Free hard disk space`）と割り当て済み容量（`Total allocated hard disk space`）を示す |

診断ログ `6 Garbage Collection` を `0` にした場合と `1` 以上にした場合の、イベント出力の違いは次のとおりです。

| `6 Garbage Collection` の設定 | オンラインデフラグの記録（イベント 700・701） | DB 内部の空き容量の記録（イベント 1646） |
|---|---|---|
| `0`（既定） | 定期処理または手動実行のたびに記録される | 記録されない |
| `1` 以上 | 同様に記録される | ガベージコレクション後に MB 単位の空き容量と割り当て容量が記録される |

オンラインデフラグでページが解放されて DB 内部に空きができても、`ntds.dit` のファイルサイズ自体は小さくなりません。解放された空き領域はファイル内に残り、後から追加されるデータの保存先として再利用されます。ファイルシステムへ空きを返すには[4.6.2節](#ch03-screen-verify-03-19-section)のオフラインデフラグが必要ですが、同じ `DC03` の[画面3-23](#ch03-screen-verify-03-19)のとおり、内部に空きがあっても作り直した DB が必ず小さくなるとは限りません。

<a id="ch03-observe-recycle-bin-off-on" name="ch03-observe-recycle-bin-off-on"></a>

#### 4.6.5 tombstone と削除済みオブジェクトの挙動を Recycle Bin の OFF / ON で確認する

[3.2.1節](#ch03-deletion-and-links-987d2c4)・[3.2.2節](#ch03-deletion-and-links-4cb634b)・[3.2.4節](#ch03-deletion-and-links-d7031b0)で説明した削除時の属性剥離とリンク保持の違いを、隔離された検証フォレスト（`bench.example.test`）で `Recycle Bin Feature` が無効（OFF）の状態と有効（ON）の状態で並べて確かめます。

> [!WARNING]
> `Enable-ADOptionalFeature -Identity 'Recycle Bin Feature'` はフォレスト全体に対して不可逆であり、一度有効にすると無効へは戻せません。有効にするには、フォレストの機能レベルが Windows Server 2008 R2 以上であることと、Enterprise Admins のメンバーであることが必要です[[33]](#ch03-ref-33)。本番環境や共有の検証環境では実行せず、Enterprise Admins 権限を使って使い捨ての隔離検証フォレストでのみ実行してください。

検証では、同じ `Description`（`Dept-Finance`）とグループ所属（`G-RecTest`）を持つユーザーを、Recycle Bin 無効時（`u-recoff`）と有効化後（`u-recon`）でそれぞれ削除し、`-IncludeDeletedObjects` で読み取った `isDeleted`・`isRecycled`・`Description`・`memberOf` と、`Restore-ADObject` で復元した後の属性・グループ所属を比べます。

```powershell
# 隔離検証フォレスト（bench.example.test）のドメイン名前付けマスター上で実行する
$ou = 'OU=RecTest,DC=bench,DC=example,DC=test'

# [A] Recycle Bin 無効（OFF）の状態で u-recoff を削除し、tombstone と復元後の状態を確認する
Get-ADUser u-recoff -Properties Description,MemberOf | Select-Object Name,Description,MemberOf | Format-List
Remove-ADUser u-recoff -Confirm:$false
$tomb = Get-ADObject -Filter 'isDeleted -eq $true -and Name -like "u-recoff*"' -IncludeDeletedObjects `
    -Properties isDeleted,isRecycled,Description,memberOf,lastKnownParent
$tomb | Format-List Name,isDeleted,isRecycled,Description,memberOf,lastKnownParent
(Get-ADGroup G-RecTest -Properties member).member.Count
Restore-ADObject -Identity $tomb.ObjectGUID -NewName u-recoff -TargetPath $ou
Get-ADUser u-recoff -Properties Description,MemberOf | Select-Object Name,Enabled,Description,MemberOf | Format-List

# [B] Recycle Bin を有効化（不可逆）し、複製を確認してから u-recon で同じ手順を実行する
Enable-ADOptionalFeature -Identity 'Recycle Bin Feature' -Scope ForestOrConfigurationSet -Target 'bench.example.test' -Confirm:$false
(Get-ADOptionalFeature 'Recycle Bin Feature' -Server 'BENCHDC02').EnabledScopes

Remove-ADUser u-recon -Confirm:$false
$del = Get-ADObject -Filter 'isDeleted -eq $true -and Name -like "u-recon*"' -IncludeDeletedObjects `
    -Properties isDeleted,isRecycled,Description,memberOf,lastKnownParent
$del | Format-List Name,isDeleted,isRecycled,Description,memberOf,lastKnownParent
Restore-ADObject -Identity $del.ObjectGUID
Get-ADUser u-recon -Properties Description,MemberOf | Select-Object Name,Enabled,Description,MemberOf | Format-List
(Get-ADGroup G-RecTest -Properties member).member
```

<a id="ch03-screen-verify-03-34" name="ch03-screen-verify-03-34"></a>

![画面3-25 Recycle Bin 無効（OFF）時と有効（ON）時における削除直後の属性・isRecycled・Restore-ADObject 復元結果の比較](../images/captures/VERIFY-03-34.png)

**画面3-25**　Recycle Bin 無効（OFF）時と有効（ON）時における削除直後の属性・isRecycled・Restore-ADObject 復元結果の比較

[画面3-25](#ch03-screen-verify-03-34)の上段 `[A]`（Recycle Bin 無効時）では、削除前の `u-recoff` が `Description : Dept-Finance` と `MemberOf : {CN=G-RecTest,OU=RecTest,DC=bench,DC=example,DC=test}` を持っていたにもかかわらず、`Remove-ADUser` 直後に `isDeleted : True` と同時に `isRecycled : True` が立ち、`Description` は空、`memberOf` は `{}` に削られています。グループ側の `(Get-ADGroup G-RecTest -Properties member).member.Count` も `0` になり、その後 `Restore-ADObject` で `-NewName` と `-TargetPath` を明示して再アニメートしても、`Description` と `MemberOf` は空のまま戻りません。

一方、下段 `[B]` で `Enable-ADOptionalFeature 'Recycle Bin Feature'` を実行して2台目の DC でも `EnabledScopes` に `CN=NTDS Settings` と `CN=Partitions` が入った後、同じ構成の `u-recon` を削除すると、`isDeleted : True` であっても `isRecycled` は空のまま（Deleted 状態）にとどまり、`Description : Dept-Finance` と `memberOf : {CN=G-RecTest,...}` がそのまま保持されます。そのため、`Restore-ADObject -Identity <GUID>` を実行するだけで元の場所へ復元され、復元後の `u-recon` には `Description : Dept-Finance` と `MemberOf : {CN=G-RecTest,...}` がそのまま戻り、グループ側の `member` にも `CN=u-recon,OU=RecTest,DC=bench,DC=example,DC=test` が復活しています。

| 確認項目 | `[A]` Recycle Bin 無効（OFF：Tombstone） | `[B]` Recycle Bin 有効（ON：Deleted） |
| --- | --- | --- |
| 削除直後の `isDeleted` / `isRecycled` | `isDeleted : True` / `isRecycled : True` | `isDeleted : True` / `isRecycled` は空 |
| 削除直後の `Description` / `memberOf` | `Description` は空、`memberOf : {}`（剥離される） | `Description : Dept-Finance`、`memberOf` もそのまま保持 |
| グループ `G-RecTest` の `member` 件数 | 削除直後に `0` | 復元後に `CN=u-recon,...` がそのまま復活 |
| `Restore-ADObject` 後の復元状態 | `-NewName`・`-TargetPath` 指定が必要で、`Description`・`MemberOf` は空のまま | GUID 指定のみで復元でき、`Description`・`MemberOf` とも元どおりに回復 |

<a id="ch03-observe-quotas-and-operational-attributes" name="ch03-observe-quotas-and-operational-attributes"></a>

### 4.7 ログオン時刻と動的オブジェクトを確認する

複製されない `lastLogon` と複製される `lastLogonTimestamp` の違い、および有効期限（`entryTTL`）を持つ動的オブジェクトの挙動（[3.4節](#ch03-quotas-and-operational-attributes)）を実機で確認します。

<a id="ch03-screen-verify-03-09-a-section" name="ch03-screen-verify-03-09-a-section"></a>

#### 4.7.1 サインインの前後と複製の後の lastLogon・lastLogonTimestamp（2台の DC の比較）

[3.4.4節](#ch03-quotas-and-operational-attributes-893016c)で説明した2つのログオン時刻属性の差を確認するため、[4.1節](#ch03-ho-tools)で作った試験用 OU に一時ユーザー `helpdesk01` を作成して初回認証を行い、認証前・認証直後・手動複製後の3段階で2台の DC（`dc01` と `dc02`）の `lastLogon` および `lastLogonTimestamp` を比較します。ユーザー作成・パスワード設定・認証・手動複製を伴うため、試験用 OU 内で一時ユーザーを対象に実行し、確認後に SMB 接続を解除して作成したユーザーを削除します。

```powershell
# RSAT を導入したクライアントまたは管理端末で実行する（\\srv01\IPC$ への既存接続がある場合は先に解除する）
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
$pw = (New-Guid).Guid + 'aA1!'
New-ADUser -Name helpdesk01 -SamAccountName helpdesk01 -Path $ou -AccountPassword (ConvertTo-SecureString $pw -AsPlainText -Force) -Enabled $true -Server dc01
repadmin /replicate dc02 dc01 DC=ad,DC=example,DC=com | Out-Null
$q = {
    'dc01','dc02' | ForEach-Object {
        $u = Get-ADUser helpdesk01 -Server $_ -Properties lastLogon, lastLogonTimestamp
        [pscustomobject]@{
            DC = $_
            lastLogon = [DateTime]::FromFileTime($u.lastLogon)
            lastLogonTimestamp = if ($u.lastLogonTimestamp) { [DateTime]::FromFileTime($u.lastLogonTimestamp) } else { '(empty)' }
        }
    } | Format-Table -AutoSize
}
& $q
# 既存の \\srv01 接続があるとエラー 1219 になるため、先に net use \\srv01\IPC$ /delete で解除してから実行する
net use \\srv01\IPC$ /user:AD\helpdesk01 $pw
& $q
# dc01 と dc02 のどちらが認証を処理しても lastLogonTimestamp がもう一方へ届くよう双方向に複製する
repadmin /replicate dc02 dc01 DC=ad,DC=example,DC=com
repadmin /replicate dc01 dc02 DC=ad,DC=example,DC=com | Out-Null
& $q
net use \\srv01\IPC$ /delete
Remove-ADUser -Identity helpdesk01 -Server dc01 -Confirm:$false
```

<a id="ch03-screen-verify-03-09-a" name="ch03-screen-verify-03-09-a"></a>

![画面3-26 サインインの前後と複製の後の lastLogon・lastLogonTimestamp（2台の DC の比較）](../images/captures/VERIFY-03-09-a.png)

**画面3-26**　サインインの前後と複製の後の lastLogon・lastLogonTimestamp（2台の DC の比較）

一般ユーザー（ここでは `helpdesk01`）について、2台の DC（`dc01`、`dc02`）それぞれに `Get-ADUser -Server` で問い合わせ、`lastLogon` と `lastLogonTimestamp` を `[DateTime]::FromFileTime()` で時刻に直して表示します。この読み取りを、ユーザーが認証される前、`net use` で別のサーバー（`\\srv01\IPC$`）にそのユーザーとして接続した後、`repadmin /replicate` で `dc01` から `dc02` へドメイン NC を複製した後の3回続けて行うと、[画面3-26](#ch03-screen-verify-03-09-a)のようになります。認証の前は、どちらの DC も `lastLogon` が `1601/01/01 9:00:00`（値が 0 のときの表示で、一度も記録されていないことを表します）で、`lastLogonTimestamp` は空です。接続の後は、`dc01` にだけ `lastLogon` と `lastLogonTimestamp`（どちらも `14:27:29`）が入り、`dc02` は変わりません。この認証を処理したのは `dc01` だからです。`lastLogon` は認証を処理した DC にだけ記録されて複製されないので、1台の DC だけを見て最終ログオンを判断すると、別の DC で認証したログオンを見落とします。複製の後は、`dc02` の `lastLogonTimestamp` にも同じ値（`14:27:29`）が入りますが、`dc02` の `lastLogon` は `1601/01/01 9:00:00` のままで、`lastLogonTimestamp` だけが複製されることが分かります。この例はアカウントの最初のログオンなので値がすぐに設定されましたが、2回目以降のログオンでは、前回の値から一定の間隔が過ぎるまで更新されません。

認証前・認証直後・複製後の3段階で、2台の DC の値がどう変わるかをまとめます。

| 段階 | `dc01`（認証を処理した DC） | `dc02`（認証を処理していない DC） |
|---|---|---|
| 認証前 | `lastLogon`: 未記録（1601年）、`lastLogonTimestamp`: 空 | `lastLogon`: 未記録（1601年）、`lastLogonTimestamp`: 空 |
| 認証直後 | 両方とも `14:27:29` に更新 | 両方とも変化なし |
| 手動複製後 | 両方とも `14:27:29` | `lastLogonTimestamp` のみ `14:27:29` に更新（`lastLogon` は未記録のまま） |

<a id="ch03-observe-dynamic-object-ttl" name="ch03-observe-dynamic-object-ttl"></a>

#### 4.7.2 動的オブジェクト（dynamicObject）の作成と entryTTL を確認する

[3.4.3節](#ch03-quotas-and-operational-attributes-e97591e)で扱った動的オブジェクトの挙動を確かめるため、[4.1節](#ch03-ho-tools)で作った試験用 OU の下に補助クラス `dynamicObject` を付与したオブジェクトを `entryTTL = 900` で作成し、TTL 属性が保持されることを確認します。オブジェクトと子 OU を作成・削除する操作のため、`finally` ブロックで削除して元に戻します。

```powershell
# dc01 上で実行する
$ou = 'OU=DynTest,OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name DynTest -Path 'OU=Tests,DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false -ErrorAction SilentlyContinue
try {
    $p = [ADSI]"LDAP://$ou"
    $c = $p.Create('container', 'CN=DynObj1')
    $c.PutEx(2, 'objectClass', @('container', 'dynamicObject'))
    $c.Put('entryTTL', 900)
    $c.SetInfo()
    Get-ADObject "CN=DynObj1,$ou" -Properties objectClass, entryTTL | Format-List Name, objectClass, entryTTL
    Remove-ADObject "CN=DynObj1,$ou" -Confirm:$false
} finally {
    Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch03-screen-verify-03-26" name="ch03-screen-verify-03-26"></a>

![画面3-27 補助クラス dynamicObject を付与した動的オブジェクトの entryTTL=900 と削除復旧](../images/captures/VERIFY-03-26.png)

**画面3-27**　補助クラス dynamicObject を付与した動的オブジェクトの entryTTL=900 と削除復旧

[画面3-27](#ch03-screen-verify-03-26)では、`container` と補助クラス `dynamicObject` を同時に指定して `entryTTL = 900`（`DynamicObjectMinTTL` の設定値で、許される最小の TTL）で作成した `DynObj1` を `Get-ADObject` で読み取っています（`Get-ADObject` の `objectClass` プロパティは最も派生した構造クラスである `container` を表示します）。出力の `entryTTL : 900` は残り寿命が秒単位で保持されていることを示し、refresh 拡張操作で延長せずに放置すれば TTL 満了時に tombstone を残さず自動消滅します。ここでは満了を待たずに `Remove-ADObject` と子 OU の削除で片付けています。

<a id="ch03-observe-backup-and-restore" name="ch03-observe-backup-and-restore"></a>

### 4.8 DB のロックとバックアップの対象を確認する

AD に対応したバックアップの必要性（[3.5節](#ch03-backup-and-restore)）を、稼働中 `ntds.dit` に対する通常ファイル操作の拒否で確認します。

<a id="ch03-screen-verify-03-10-section" name="ch03-screen-verify-03-10-section"></a>

#### 4.8.1 動作中の ntds.dit はふつうにはコピーできない

[3.5.1節](#ch03-backup-and-restore-f73d22f)で整理したとおり、AD のバックアップは AD に対応した方法（システム状態のバックアップなど）で取る必要があります。このようなバックアップは、動作中の DB から整合した状態を取り出し、復元のときには invocation ID の更新のような処理が進むように作られています（[2.2.3節](#ch03-directory-identifiers-1f17fad)）。稼働中の DC で通常のファイルコピーとヘッダー読み取りを試み、ESE による排他ロックで拒否される動きを確かめます。

```powershell
Copy-Item C:\Windows\NTDS\ntds.dit C:\Temp\ntds-copy.dit
Test-Path C:\Temp\ntds-copy.dit
esentutl /mh C:\Windows\NTDS\ntds.dit
```

<a id="ch03-screen-verify-03-10" name="ch03-screen-verify-03-10"></a>

![画面3-28 動作中の ntds.dit はふつうにはコピーできない](../images/captures/VERIFY-03-10.png)

**画面3-28**　動作中の ntds.dit はふつうにはコピーできない

AD DS が動いている DC で、`C:\Windows\NTDS\ntds.dit` を `Copy-Item` でコピーしようとし、続けて `esentutl /mh` でヘッダーを読もうとすると、[画面3-28](#ch03-screen-verify-03-10)のようになります。`Copy-Item` は `The process cannot access the file … because it is being used by another process.`（`IOException`）で失敗し、最後の `Test-Path C:\Temp\ntds-copy.dit` が `False` を返してコピー先のファイルが未作成であることを示します。`esentutl /mh` も `Jet error -1032`（`JET_errFileAccessDenied`。ファイルがロックされているか使用中）で終了してヘッダー読み取りを拒否されます。動作中の DB は ESE が排他ロックして開いているため、通常のファイル操作でそのまま写し取ることはできず、AD に対応したバックアップ手段が必須となります。

<a id="ch03-diagnosis" name="ch03-diagnosis"></a>

### 4.9 障害を調べる順序と読み取り結果を確認する

これまでの節で見た層の分担は、障害を調べるときの道順にもなります。症状から最初に見る層を切り分け、起動の段階とエラーの名前を読み取ったうえで、読み取りコマンドで実際の状態を確認します。

<a id="ch03-diagnosis-9ade5fc" name="ch03-diagnosis-9ade5fc"></a>

#### 4.9.1 症状から最初に見る層

障害を調べるときは、症状から最初に見るべき層を決めると、関係のないところを調べる手間を減らせます。代表的な症状と、最初に見る層、そこで確かめることは次の表のとおりです。

| 症状 | 最初に確認する層 | 確かめること |
|---|---|---|
| AD DS が起動しない | ESE、ストレージ、回復 | ヘッダーが `Dirty Shutdown` を示すだけなのか、破損の記録があるのかを分けます。回復に必要なログがそろっているかも確認します（[4.4.3節](#ch03-screen-verify-03-08-f-section)、[4.4.4節](#ch03-observe-soft-recovery)）。 |
| LDAP に接続できない | ネットワーク、TLS、DSA | 名前解決、到達性、証明書、サービスの稼働のどこに問題があるかを調べます（[2.1.5節](#ch03-screen-verify-03-01-section)）。 |
| 書き込みだけ失敗する | DSA、ESE のリソース | エラーを基に、権限、スキーマ、RID、クォータの制約と、空き容量やバージョンストアの不足を切り分けます（[4.3.2節](#ch03-observe-modify-atomicity)、[4.6.1節](#ch03-screen-verify-03-18-section)）。 |
| ある DC だけ値が古い | 複製、問い合わせ先 | 接続先が対象の NC と属性を持つかを確認します。USN を比べる場合は、その値を発行した DC と invocation ID も確認します（[2.3.5節](#ch03-screen-verify-03-02-section)、[4.9.4節](#ch03-diagnosis-505c632)）。 |
| 大量の変更の後に DB が大きくなった | ログ、インデックス、セキュリティ記述子、削除 | 一時的に大きくなったのか、保存データが増えたのかを分け、DB 内の空き領域が再利用されるかも確認します（[4.5.2節](#ch03-observe-table-space)、[4.6.4節](#ch03-observe-gc-online-defrag)）。 |
| 削除済みの対象が検索結果に出る | 削除の保持期間、ガベージコレクション、グローバルカタログ（GC）、複製 | 残留オブジェクトがあるのか、GC の部分レプリカやアプリケーションのキャッシュに古い値があるのかを調べます（[4.9.6節](#ch03-diagnosis-12063f3)）。 |
| バックアップから復元できない | メディア、OS、DB の形式 | バックアップの時点が信頼でき、8KB と 32KB の形式や回復方式が復元先に合っているかを確認します（[4.6.3節](#ch03-screen-verify-03-12-a-section)）。 |

調査の記録には、DC の名前、DB とログの配置、ディスクの空き、OS のビルド、機能レベル、スキーマのバージョン、有効な任意機能、GC や RODC かどうか、エラーの全文と発生時刻、最近の変更を含めます。同じイベント ID でも原因は複数ありうるので、イベント ID 1つだけで修復の方法を決めてはいけません。Directory Service と ESENT のイベント、ストレージ、バックアップ、複製のログを同じ時間軸に並べると、どの層で最初に問題が起きたかが分かります。

次は、書き込み可能 DC（例では `dc01`）上の管理者 PowerShell で、サービス状態・DB とログの配置・Directory Service ログの直近エラーを一度に読み取る確認コマンドの例です。

```powershell
Get-Service NTDS, ADWS, Netlogon
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' |
  Select-Object 'DSA Database file', 'Database log files path'
Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Level = 1, 2, 3 } -MaxEvents 10 -ErrorAction SilentlyContinue |
  Select-Object TimeCreated, Id, ProviderName, Message
```

容量や性能を調べるときは、対象 DC の DB とログのサイズ、空き容量、エラーが起きた時刻の使用量を照合します。DB のファイルには秘密情報が含まれるので、診断用のコピーを扱う場合は、保存先とアクセス権を制限します。

<a id="ch03-diagnosis-895d38a" name="ch03-diagnosis-895d38a"></a>

#### 4.9.2 起動からサービスの広告までの段階

DC が起動してからサービスを提供できるようになるまでには、OS とストレージ、ESE の初期化、DSA の初期化、複製、FSMO、GC、[Netlogon](../GLOSSARY.md#term-netlogon) と DNS によるサービスの登録（広告）、クライアントの接続という8つの段階があります。そのため、`ntds.dit` を開けた段階は、DC のすべての機能、GC、FSMO の準備が整ったことを意味しません。層ごとに確かめることと典型的な失敗を次の表に示します。

| 層 | 確認 | 典型的な失敗 |
|---|---|---|
| OS/ストレージ | DB・ログへのアクセス | DiskFull、権限、I/O |
| ESE 初期化 | 必要ログとヘッダー | Dirty Shutdown、ログ不足、checksum |
| DSA 初期化 | スキーマ・NC・設定 | 不整合定義、必要データ |
| 複製 | 初期受信とパートナー | DNS、RPC、長期分断 |
| FSMO | 所有者と必要 NC 同期 | 所有者だが役割を開始できない |
| GC | 部分 NC と準備 | 一部ドメインの初期同期不足 |
| DNS/Netlogon | サービス SRV 広告 | 登録失敗、古いレコード |
| クライアント | Locator、バインド、認証 | サイト、キャッシュ、TLS、ACL |

DC が起動してからサービスを広告するまでの段階の順序を[図3-41](#figure-03-data-store-39)に示します。

<a id="figure-03-data-store-39" name="figure-03-data-store-39"></a>

![図3-41 DC が起動してサービスを広告するまで](../images/03-data-store-39.png)

**図3-41**　DC が起動してサービスを広告するまで

[図3-41](#figure-03-data-store-39)にまとめたとおり、DC の起動は8つの段階を経て進み、段階ごとに確認すべき点と典型的な失敗パターンが異なります。とくに `ntds.dit` を開けた初期の段階は起動の途中にすぎず、その時点で DC のすべての機能や GC、FSMO の準備が整ったことを意味するわけではありません。

FSMO の役割を持つ DC を復元すると、その DC は、受信の複製で現在の役割の所有者を確かめるまで、役割を使いません（[第14章 2.2節](14-operations-masters.md#ch14-role-owner)）。これは DB のファイルの状態とは別の層の安全の仕組みです。広告を急ぐために、通常の運用で必要な同期の条件を無効にする変更は、一般的な起動時の対処として使うものではありません。

書き込み可能 DC（例では `dc01`）上の管理者 PowerShell で、初期同期・GC 準備・サービス広告の段階を確かめる確認コマンドの例は次のとおりです。

```powershell
Get-ADRootDSE -Server dc01.ad.example.com |
  Select-Object dnsHostName, isSynchronized, isGlobalCatalogReady
dcdiag /s:dc01.ad.example.com /test:services /test:advertising
```

<a id="ch03-diagnosis-a37cc43" name="ch03-diagnosis-a37cc43"></a>

#### 4.9.3 エラーの名前から読む故障の種類

ESE のエラーコードは、成功か失敗かだけでなく、原因の種類も表します。一般的な規則として、0 は成功、正の値は警告、負の値はエラーです。警告は、操作は終わったが付け加える情報がある状態なので、単純に成功か失敗かの2つに分けると情報を失います。コードの意味は、現行の API のリファレンスとイベントの本文で確かめてください。次の表は、代表的なエラーや状態を、主な分類と、検討すべき対応で整理したものです[[21]](#ch03-ref-21)。

| エラー・状態の例 | 主な分類 | 対応の検討 |
|---|---|---|
| `JET_errSuccess` | API 成功 | 次の DSA・複製状態は別 |
| `JET_errWriteConflict` | ローカル同時書込 | トランザクション中止・適切な再試行の層 |
| `JET_errReadVerifyFailure` | ページ検証不一致 | ストレージと DB の破損を疑う。ログの再生では直らないことがある |
| `JET_errReadLostFlushVerifyFailure` | lost flush 検知 | ストレージ書き込み経路と DB 状態 |
| `JET_errDiskFull` | 空間不足 | ログ・DB・一時領域の空きを確かめる。予約ログの役割は[2.7.6節](#ch03-log-and-checkpoint-1209825) |
| `JET_errFileNotFound` | 必要なファイル不足 | パス、権限、DB とログのセット |
| Dirty Shutdown | 正常終了していないヘッダー状態 | 必要ログによる回復と物理破損を区別 |
| LDAP constraint violation | DSA の型・値域など | ESE 破損と同じではない |
| LDAP insufficient access | 認可 | DB 修復では解消しない |
| イベント 1988（複製）など | 複製の整合性 | 送信元の DC と NC に残留オブジェクトがないかを調べる |

ディスクの遅延や空き容量不足、スキーマ違反、RID の枯渇、クォータ超過、RPC の失敗、証明書の不一致といった別々の原因が、いずれも「アカウントを作成できない」という同じ症状として現れます。どの層から返されたエラーかを最初に確かめてから、ローカルの DB、通信、権限、複製のどれを調べるかを決めます（[4.9.1節](#ch03-diagnosis-9ade5fc)）。

書き込み可能 DC（例では `dc01`）上の管理者 PowerShell で、AD DS の ESE（`NTDS ISAM`）と DSA、および `Application` ログの `ESENT` からエラー・警告イベントをソース別に抽出する確認コマンドの例は次のとおりです。

```powershell
Get-WinEvent -FilterHashtable @{
  LogName      = 'Directory Service'
  ProviderName = 'NTDS ISAM', 'Microsoft-Windows-ActiveDirectory_DomainService'
  Level        = 1, 2, 3
} -MaxEvents 15 -ErrorAction SilentlyContinue |
  Select-Object TimeCreated, ProviderName, Id, Message
Get-WinEvent -FilterHashtable @{
  LogName      = 'Application'
  ProviderName = 'ESENT'
  Level        = 1, 2, 3
} -MaxEvents 10 -ErrorAction SilentlyContinue |
  Select-Object TimeCreated, ProviderName, Id, Message
```

<a id="ch03-diagnosis-505c632" name="ch03-diagnosis-505c632"></a>

#### 4.9.4 読み取りの例：DSA と NC の対応

リモートサーバー管理ツール（RSAT）の読み取り用 cmdlet を組み合わせると、接続先の DC の rootDSE、NTDS Settings、crossRef、スキーマのバージョン、任意機能を状態を変えずに一度に確認できます。実行には、照会の権限、明示した DC への到達、RSAT を入れた管理端末が必要です。NTDS Settings と crossRef を読む部分を実行した結果の例は、後の[画面3-29a](#ch03-screen-verify-03-15-a)〜[画面3-29c](#ch03-screen-verify-03-15-c)に示します[[23]](#ch03-ref-23)。

```powershell
Import-Module ActiveDirectory
$FormatEnumerationLimit = -1
$Server = 'dc01.ad.example.com'
$Root = Get-ADRootDSE -Server $Server
$Configuration = $Root.configurationNamingContext
$Schema = $Root.schemaNamingContext
$Domain = $Root.defaultNamingContext

$Root | Select-Object dnsHostName, serverName, dsServiceName,
    currentTime, highestCommittedUSN, isSynchronized,
    isGlobalCatalogReady, defaultNamingContext,
    schemaNamingContext, configurationNamingContext,
    rootDomainNamingContext, namingContexts

Get-ADObject -Server $Server -Identity $Root.dsServiceName `
    -Properties objectGUID, invocationId, options,
        hasMasterNCs, msDS-HasMasterNCs,
        msDS-HasInstantiatedNCs |
    Select-Object DistinguishedName, objectGUID, invocationId,
        options, hasMasterNCs, msDS-HasMasterNCs,
        msDS-HasInstantiatedNCs

Get-ADObject -Server $Server `
    -SearchBase ('CN=Partitions,' + $Configuration) `
    -SearchScope OneLevel -LDAPFilter '(objectClass=crossRef)' `
    -Properties nCName, dnsRoot, msDS-SDReferenceDomain,
        msDS-NC-Replica-Locations, msDS-NC-RO-Replica-Locations |
    Select-Object DistinguishedName, nCName, dnsRoot,
        msDS-SDReferenceDomain, msDS-NC-Replica-Locations,
        msDS-NC-RO-Replica-Locations

Get-ADObject -Server $Server -Identity $Schema `
    -Properties objectVersion, fSMORoleOwner |
    Select-Object DistinguishedName, objectVersion, fSMORoleOwner

Get-ADOptionalFeature -Server $Server -Filter * |
    Select-Object Name, FeatureGUID, RequiredDomainMode,
        RequiredForestMode, EnabledScopes
```

<a id="ch03-screen-verify-03-15-a" name="ch03-screen-verify-03-15-a"></a>

![画面3-29a 1台目の DC の NTDS Settings（DSA GUID、invocationId、持っている NC）](../images/captures/VERIFY-03-15-a.png)

**画面3-29a**　1台目の DC の NTDS Settings（DSA GUID、invocationId、持っている NC）

<a id="ch03-screen-verify-03-15-b" name="ch03-screen-verify-03-15-b"></a>

![画面3-29b CN=Partitions の crossRef](../images/captures/VERIFY-03-15-b.png)

**画面3-29b**　CN=Partitions の crossRef

<a id="ch03-screen-verify-03-15-c" name="ch03-screen-verify-03-15-c"></a>

![画面3-29c 2台目の DC の NTDS Settings](../images/captures/VERIFY-03-15-c.png)

**画面3-29c**　2台目の DC の NTDS Settings

上のコード例のうち NTDS Settings を読む `Get-ADObject` を、`$Server` を `dc01` にして実行すると[画面3-29a](#ch03-screen-verify-03-15-a)、`dc02` にして実行すると[画面3-29c](#ch03-screen-verify-03-15-c)のようになります（コード例の先頭の `$FormatEnumerationLimit = -1` で、多値の属性を省略せずに表示します）。`objectGUID`（DSA GUID）は `DC01` が `983345a2-337e-48a3-9184-fdd1c3d1c2ef`、`DC02` が `85daf1ae-ab89-45b9-bf93-22536566aedb` です。`invocationId` はバイト配列のまま表示されるので `{162, 69, 51, 152, …}` と `{87, 159, 242, 13, …}` のように見えますが、これも2台で違う値であり、`[guid]` に変換すれば GUID の形で確認できます。`options` はどちらも `1` です。`hasMasterNCs` には Schema、Configuration、ドメインの3つだけが並び、`msDS-HasMasterNCs` にはそれに DomainDnsZones と ForestDnsZones を加えた5つが並びます。古い属性の `hasMasterNCs` にはアプリケーション NC が含まれないので、DC が持つ NC をすべて知るには `msDS-HasMasterNCs` を読む必要があることが分かります。`msDS-HasInstantiatedNCs` は、同じ5つの DN の前に `B:8:0000000D:`（ドメイン NC だけ `B:8:00000005:`）が付いた値で、これは DN に 16進8桁のバイナリーの値を組にした DN-Binary 構文の表記です[[32]](#ch03-ref-32)。2台が持つ NC の一覧は同じです。

`CN=Partitions` の直下の crossRef を読み、`Format-List` で縦に並べると、[画面3-29b](#ch03-screen-verify-03-15-b)のようになります。`nCName` には、`DC=DomainDnsZones,…`、`CN=Configuration,…`、`CN=Schema,CN=Configuration,…`、`DC=ForestDnsZones,…`、およびドメイン NC の5件が並びます。`msDS-NC-Replica-Locations` に `DC02` と `DC01` の NTDS Settings の DN が入っているのは、DomainDnsZones と ForestDnsZones の2件だけです。`msDS-SDReferenceDomain` がドメイン NC を指すのも同じ2件で、Configuration、Schema、ドメインの crossRef ではどちらも空です。つまり、レプリカを持つ DC の一覧を crossRef から読めるのはアプリケーション NC だけであり、構成 NC、スキーマ NC、ドメイン NC を持つ DC は、各 DC の NTDS Settings の `msDS-HasMasterNCs`（[画面3-29a](#ch03-screen-verify-03-15-a)、[画面3-29c](#ch03-screen-verify-03-15-c)）から読みます。また、この例の2つの DNS のアプリケーション NC では、参照ドメイン（[2.4.6節](#ch03-naming-contexts-0436105)）がフォレストのルートドメインになっています。

NC を持っていることを表す属性には、属性の世代の違い（`hasMasterNCs` と `msDS-HasMasterNCs`）があるので、値の構文を確かめてから読みます。`options` はビットの組み合わせで表す値なので、値全体を「GC なら 1」のように単純に読まず、GC かどうかは rootDSE の `isGlobalCatalogReady` や GC としての広告と合わせて確かめます。

同じ NTDS Settings の `objectGUID` と `invocationId` は、意味が違います（[2.2.2節](#ch03-directory-identifiers-990ceb0)、[2.2.4節](#ch03-directory-identifiers-480aca8)）。どちらも GUID の形なので、一方だけを「ID」の列に残すと、復元の前後で何が変わったかが分からなくなります。DSA の対応（`objectGUID`）と、データベースの世代の対応（`invocationId`）は、別々に記録しておきます。

<a id="ch03-diagnosis-3d9ad69" name="ch03-diagnosis-3d9ad69"></a>

#### 4.9.5 読み取りの例：属性とリンク値の複製メタデータ

次は、指定したグループの属性とリンク値の複製メタデータを、2台の DC から読む例です（`$Server` は、[4.9.4節](#ch03-diagnosis-505c632)の例で設定したものを使います）。リンク値をすべて取得すると結果が大量になることがあるので、対象のグループ、権限、負荷、調べる期間を絞って実行します[[23]](#ch03-ref-23)。

```powershell
# 確認対象の実在するグループの DN に置き換える
$ObjectDN = 'CN=ExampleGroup,OU=Groups,DC=ad,DC=example,DC=com'
$Metadata = Get-ADReplicationAttributeMetadata `
    -Server $Server -Object $ObjectDN -ShowAllLinkedValues

$Metadata | Select-Object Object, AttributeName, AttributeValue,
    Version, FirstOriginatingCreateTime,
    LastOriginatingChangeTime, LastOriginatingDeleteTime,
    LastOriginatingChangeDirectoryServerIdentity,
    LastOriginatingChangeUsn, LocalChangeUsn

$OtherMetadata = Get-ADReplicationAttributeMetadata `
    -Server 'dc02.ad.example.com' -Object $ObjectDN `
    -ShowAllLinkedValues

$OtherMetadata | Select-Object Object, AttributeName, AttributeValue,
    Version, LastOriginatingChangeTime,
    LastOriginatingChangeDirectoryServerIdentity,
    LastOriginatingChangeUsn, LocalChangeUsn
```

<a id="ch03-screen-verify-03-16" name="ch03-screen-verify-03-16"></a>

![画面3-30 2台の DC でリンク値の複製メタデータを比べる](../images/captures/VERIFY-03-16.png)

**画面3-30**　2台の DC でリンク値の複製メタデータを比べる

グループ `ExampleGroup` に、1台目のドメインコントローラーで1人目の試験用ユーザーを、2台目のドメインコントローラーで2人目の試験用ユーザーを加え、`Sync-ADObject` で両方向に複製した後、上のコード例のように2台の DC で `Get-ADReplicationAttributeMetadata -ShowAllLinkedValues` を実行して `member` のリンク値のメタデータを確認すると、[画面3-30](#ch03-screen-verify-03-16)のようになります。1人目のユーザーの値は、発生元（`LastOriginatingChangeDirectoryServerIdentity`）が1台目の DC（`dc01`）の NTDS Settings、`LastOriginatingChangeUsn` が 21913 で、`LocalChangeUsn` は1台目の DC では 21913、2台目の DC（`dc02`）では 18322 です。2人目のユーザーの値は、発生元が2台目の DC、`LastOriginatingChangeUsn` が 18319 で、`LocalChangeUsn` は1台目の DC では 21917、2台目の DC では 18319 です。`Version` はどれも 1 で、発生元と `LastOriginatingChangeUsn` は2台で一致し、`LocalChangeUsn` だけが違います。発生元の DC では `LocalChangeUsn` が `LastOriginatingChangeUsn` と同じ値になり、複製で受け取った DC では、受け取ったときのその DC の USN が付くことが分かります。また、リンク値の1つ1つが自分のメタデータを持っているので、別々の DC で加えた2人のメンバーがどちらも残っています（[3.1.5節](#ch03-tables-and-pages-32bdbf1)）。

`LocalChangeUsn` は各 DC がその変更を適用した順序を表すので、2台で同じ数値になる必要はなく、大小を比べても新旧は分かりません（[2.2.2節](#ch03-directory-identifiers-990ceb0)）。2台の DC のメタデータを比べるときは、対象のオブジェクト、属性やリンク値、発生元のバージョン・時刻・DC が一致しているか、そして必要な複製の受信が終わっているかを確認します。時刻が1つ一致しているだけで、メタデータ全体が同じだと判断することはできません。

削除済みのオブジェクトや、無効になったリンク値も含めて読むには、`-IncludeDeletedObjects` のようなオプションと、それに見合う権限が必要であり、通常のグループの値を読む場合とは別に計画します。また、古いリンクの情報を読めることは、その値をそのまま作り直してよいことを意味しません。その間にグループの設計や権限が変わっているかもしれないからです。

<a id="ch03-observe-ntds-quotas-defaults" name="ch03-observe-ntds-quotas-defaults"></a>
<a id="ch03-screen-verify-03-28" name="ch03-screen-verify-03-28"></a>
<a id="ch03-diagnosis-12063f3" name="ch03-diagnosis-12063f3"></a>

#### 4.9.6 読み取りの例：寿命とクォータの設定

次は、tombstone lifetime などの寿命の設定と、ドメイン NC のクォータの設定を読む例です（`$Server`、`$Configuration`、`$Domain` は、[4.9.4節](#ch03-diagnosis-505c632)の例で設定したものを使います）[[23]](#ch03-ref-23)。

```powershell
$DirectoryServiceDN = 'CN=Directory Service,CN=Windows NT,CN=Services,' +
    $Configuration

Get-ADObject -Server $Server -Identity $DirectoryServiceDN `
    -Properties tombstoneLifetime, msDS-DeletedObjectLifetime,
        garbageCollPeriod, msDS-Other-Settings |
    Select-Object DistinguishedName, tombstoneLifetime,
        msDS-DeletedObjectLifetime, garbageCollPeriod,
        msDS-Other-Settings

$QuotaContainerDN = 'CN=NTDS Quotas,' + $Domain
Get-ADObject -Server $Server -Identity $QuotaContainerDN `
    -Properties msDS-DefaultQuota, msDS-TombstoneQuotaFactor |
    Select-Object DistinguishedName, msDS-DefaultQuota,
        msDS-TombstoneQuotaFactor

Get-ADObject -Server $Server -SearchBase $QuotaContainerDN `
    -SearchScope OneLevel -LDAPFilter '(objectClass=msDS-QuotaControl)' `
    -Properties msDS-QuotaTrustee, msDS-QuotaAmount |
    Select-Object DistinguishedName, msDS-QuotaTrustee, msDS-QuotaAmount

'count of QuotaControl: ' + @(Get-ADObject -Server $Server -SearchBase $QuotaContainerDN `
    -SearchScope OneLevel -LDAPFilter '(objectClass=msDS-QuotaControl)').Count
```

<a id="ch03-screen-verify-03-17" name="ch03-screen-verify-03-17"></a>

![画面3-31 寿命とクォータの設定](../images/captures/VERIFY-03-17.png)

**画面3-31**　寿命とクォータの設定

上のコード例を実行すると、[画面3-31](#ch03-screen-verify-03-17)のようになります（クォータの個別の割り当てが1件もないと一覧の出力は空になるので、最後の行で件数を表示します）。`CN=Directory Service` では、`tombstoneLifetime` が `180`、`msDS-DeletedObjectLifetime` と `garbageCollPeriod` は空で、`msDS-Other-Settings` は `DisableVLVSupport=0, DynamicObjectMinTTL=900, DynamicObjectDefaultTTL=86400` です。`DynamicObjectDefaultTTL` と `DynamicObjectMinTTL` は、動的オブジェクト（[3.4.3節](#ch03-quotas-and-operational-attributes-e97591e)）の TTL の既定値（86400秒＝1日）と最小値（900秒＝15分）に当たります。`CN=NTDS Quotas` では、`msDS-DefaultQuota` が空、`msDS-TombstoneQuotaFactor` が `100` で、`msDS-QuotaControl` の個別の割り当ては0件です。空の属性は未設定を意味し、0 を意味するわけではありません。これらの値は、フォレストの作成の履歴や設定によって変わります。

`NTDS Quotas` コンテナーの DN は、コード例ではドメイン NC の DN に `CN=NTDS Quotas,` を付けて組み立てています。また、得られた割り当ての一覧は、すべての主体の現在の使用量そのものではありません。実効の上限は、グループのメンバーシップ、対象外となる主体、既定値、削除済みオブジェクトの重みを合わせて考えます（[3.4.1節](#ch03-quotas-and-operational-attributes-c0df492)）。

使用量は、`CN=NTDS Quotas` の計算属性で読めます。Windows Server 2025 の DC で、DC 上の `SYSTEM` として `msDS-QuotaEffective`、`msDS-QuotaUsed`、`msDS-TopQuotaUsage` を読むと、次のようになりました。

| 属性 | 読み取った値 |
| --- | --- |
| `msDS-QuotaEffective` | `-1` |
| `msDS-QuotaUsed` | `1168`（`msDS-TopQuotaUsage` の `SYSTEM`（`S-1-5-18`）の `quotaUsed` と同じ値） |
| `msDS-TopQuotaUsage` | 所有者ごとの XML 形式の値。各値に `partitionDN`、`ownerSID`、`quotaUsed`、`deletedCount`、`liveCount` が入る。先頭は Domain Admins（RID `512`）の `quotaUsed` `2504`（`deletedCount` `2245`、`liveCount` `259`） |

どの値でも `quotaUsed` は `liveCount` と `deletedCount` の和で、`msDS-TombstoneQuotaFactor` の `100`（削除済みオブジェクトを生きているオブジェクトと同じ重みで数える）と合っています。

寿命の属性が空のとき、それを0日と読んではいけません。`tombstoneLifetime` が未設定なら内部の既定の60日が使われ、Windows Server 2003 SP1 以降で作られたフォレストでは180日が設定されています。`msDS-DeletedObjectLifetime` が未設定なら、`tombstoneLifetime` と同じ値が使われます[[33]](#ch03-ref-33)。Recycle Bin が有効なフォレストでは、バックアップの有効期間は `msDS-DeletedObjectLifetime` と `tombstoneLifetime` の短いほうになります[[38]](#ch03-ref-38)。どの値になるかはフォレストを作った時期と変更の履歴で決まり、OS を更新しただけでは変わりません。回復の安全性は、Recycle Bin の状態と寿命、最後のバックアップの時期、複製から離れている DC の期間を合わせて評価します。

<a id="ch03-summary" name="ch03-summary"></a>

## まとめ

AD DS のデータストアは、ディレクトリとしての規則を守る DSA、階層と属性を表の行と列に対応づけるデータベース層、トランザクションとインデックスを提供する ESE が重なった仕組みです。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 論理階層と物理格納はどう分離されているか | すべての要求は `Lsass.exe` 内の DSA を通り、データベース層がオブジェクト階層を ESE のデータ表・リンク表・SD 表へ対応づけます。1台の DC が生涯に作れるオブジェクト数には、再利用されないローカル識別子 DNT（上限 `2^31 - 255`）の制約があります | [2.1 データストアの全体像](#ch03-store-layers)、[3.1 データベースの表、列、ページ](#ch03-tables-and-pages) |
| 改名・移動や複製に耐える識別子と接続先の確認方法は何か | 移動や改名で DN は変わりますが `objectGUID` と同一ドメイン内 SID は維持されます。接続先 DC の保持 NC や機能世代は rootDSE から確認でき、USN は DC ごとの通し番号です | [2.2 オブジェクトと DC の識別子](#ch03-directory-identifiers)、[2.3 rootDSE と LDAP の操作](#ch03-rootdse-and-ldap) |
| 複数パーティションの共存と検索性能はどう支えられるか | 構成・スキーマ・ドメイン・アプリケーションの各 NC は1つの `ntds.dit` 内で独立した階層として管理されます。検索は主インデックス・副インデックスで候補を絞り込み、インデックスが使われない高負荷検索はイベント 1644 で切り分けます | [2.4 名前付けコンテキスト（NC）と論理的な階層](#ch03-naming-contexts)、[2.5 インデックスと検索](#ch03-indexes-and-search) |
| 並行更新の整合とクラッシュ回復はどう保証されるか | LDAP の成功応答は要求を受けた1台の DC で1回の操作がコミットされたことまでを保証し、他 DC への複製完了は含みません。ヘッダーの `State: Dirty Shutdown` は未閉鎖状態であり、チェックポイント以降のログがそろっていればソフト回復で整合状態に戻ります | [2.6 書き込みとトランザクション](#ch03-transactions)、[2.7 ログ、チェックポイント、クラッシュ回復](#ch03-log-and-checkpoint)、[4.4.4 Dirty Shutdown の DB コピーをソフト回復しログ欠落時の失敗を確認する](#ch03-observe-soft-recovery) |
| 削除・空間再利用・バックアップ整合はどう管理されるか | 保持期間後のガベージコレクションとオンラインデフラグは DB 内部の空き（white space）を整えるだけで、ファイル縮小にはオフラインデフラグが必要です。バックアップの有効期限は通常 `tombstoneLifetime`（Recycle Bin 有効時は `msDS-DeletedObjectLifetime` との短いほう）で決まり、ページ形式は `msDS-JetDBPageSize` で DC ごとに確認します | [3.2 削除、リンク、ファントム](#ch03-deletion-and-links)、[3.3 ガベージコレクション、空間の再利用、デフラグ](#ch03-garbage-collection)、[3.5 バックアップと復元](#ch03-backup-and-restore)、[3.6 バージョンによる違い](#ch03-version-effects) |

<a id="ch03-related" name="ch03-related"></a>

関係する章は次のとおりです。

- パーティションと論理構造：[第1章](01-domains-forests.md#ch01-overview)
- 属性とクラスの定義：[第2章](02-schema.md#ch02-overview)
- 32KB ページ形式：[第4章](04-database-32k-pages.md#ch04-overview)
- 複製の競合の解決とメタデータ：[第11章](11-replication-model.md#ch11-overview)
- インフラストラクチャマスターなどの役割：[第14章](14-operations-masters.md#ch14-overview)
- GC の部分レプリカと部分属性セット：[第15章](15-global-catalog.md#ch15-overview)
- 検索の制御と制限：[第17章](17-directory-search.md#ch17-overview)
- 仮想化した DC の復元保護：[第26章](26-virtualized-domain-controllers.md#ch26-overview)
- Recycle Bin による復元とフォレスト回復：[第27章](27-recovery-recycle-bin.md#ch27-overview)
- DC のリソース消費とイベント 1644 の診断：[第69章](69-performance-resource-consumption.md#ch69-overview)

[第4章](04-database-32k-pages.md#ch04-overview)では、Windows Server 2025 で追加された 32KB データベースページの任意機能と、その有効化の前提条件を扱います。

<a id="ch03-references" name="ch03-references"></a>

## 参考資料

- [1] <a id="ch03-ref-1" name="ch03-ref-1"></a>How the Data Store Works。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc772829(v=ws.10)
- [2] <a id="ch03-ref-2" name="ch03-ref-2"></a>Extensible Storage Engine。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/extensible-storage-engine
- [3] <a id="ch03-ref-3" name="ch03-ref-3"></a>Long Value Columns。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/long-value-columns
- [4] <a id="ch03-ref-4" name="ch03-ref-4"></a>Transactions。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/transactions
- [5] <a id="ch03-ref-5" name="ch03-ref-5"></a>Extensible Storage Engine Files。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/extensible-storage-engine-files
- [6] <a id="ch03-ref-6" name="ch03-ref-6"></a>Database 32k pages for Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/32k-pages-optional-feature
- [7] <a id="ch03-ref-7" name="ch03-ref-7"></a>AD Forest Recovery - Perform the initial recovery。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-perform-initial-recovery
- [8] <a id="ch03-ref-8" name="ch03-ref-8"></a>How to detect and remove lingering objects。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/information-lingering-objects
- [9] <a id="ch03-ref-9" name="ch03-ref-9"></a>Phantoms, tombstones, and the infrastructure master。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/phantoms-tombstones-infrastructure-master
- [10] <a id="ch03-ref-10" name="ch03-ref-10"></a>Transfer or seize Operation Master roles in AD DS。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/transfer-or-seize-operation-master-roles-in-ad-ds
- [11] <a id="ch03-ref-11" name="ch03-ref-11"></a>Service overview and network port requirements。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [12] <a id="ch03-ref-12" name="ch03-ref-12"></a>Dynamic Objects。https://learn.microsoft.com/en-us/windows/win32/ad/dynamic-objects
- [13] <a id="ch03-ref-13" name="ch03-ref-13"></a>Application Directory Partitions。https://learn.microsoft.com/en-us/windows/win32/ad/application-directory-partitions
- [14] <a id="ch03-ref-14" name="ch03-ref-14"></a>Columns。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/columns
- [15] <a id="ch03-ref-15" name="ch03-ref-15"></a>Tagged, Fixed and Variable Columns。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/tagged-fixed-and-variable-columns
- [16] <a id="ch03-ref-16" name="ch03-ref-16"></a>Multi-Valued Sparse Columns。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/multi-valued-sparse-columns
- [17] <a id="ch03-ref-17" name="ch03-ref-17"></a>Indexing in the Table。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/indexing-in-the-table
- [18] <a id="ch03-ref-18" name="ch03-ref-18"></a>Transaction Log Parameters。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/transaction-log-parameters
- [19] <a id="ch03-ref-19" name="ch03-ref-19"></a>Database Cache Parameters。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/database-cache-parameters
- [20] <a id="ch03-ref-20" name="ch03-ref-20"></a>Use Event1644Reader.ps1 to analyze LDAP query performance。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/event1644reader-analyze-ldap-query-performance
- [21] <a id="ch03-ref-21" name="ch03-ref-21"></a>Extensible Storage Engine Error Codes。https://learn.microsoft.com/en-us/windows/win32/extensible-storage-engine/extensible-storage-engine-error-codes
- [22] <a id="ch03-ref-22" name="ch03-ref-22"></a>Application Directory Partition Replication。https://learn.microsoft.com/en-us/windows/win32/ad/application-directory-partition-replication
- [23] <a id="ch03-ref-23" name="ch03-ref-23"></a>読取API: Get-ADRootDSE。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adrootdse?view=windowsserver2025-ps、Get-ADObject。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adobject?view=windowsserver2025-ps、Get-ADReplicationAttributeMetadata。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adreplicationattributemetadata?view=windowsserver2025-ps、Get-ADOptionalFeature。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-adoptionalfeature?view=windowsserver2025-ps
- [24] <a id="ch03-ref-24" name="ch03-ref-24"></a>Virtualizing domain controllers with Hyper-V（USN and USN rollback）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/virtual-dc/virtualized-domain-controllers-hyper-v
- [25] <a id="ch03-ref-25" name="ch03-ref-25"></a>Active Directory Replication Error 8524: The DSA operation is unable to proceed because of a DNS lookup failure。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/replication-error-8524
- [26] <a id="ch03-ref-26" name="ch03-ref-26"></a>Features removed or no longer developed in Windows Server。https://learn.microsoft.com/en-us/windows-server/get-started/removed-deprecated-features-windows-server
- [27] <a id="ch03-ref-27" name="ch03-ref-27"></a>About Application Directory Partitions。https://learn.microsoft.com/en-us/windows/win32/ad/about-application-directory-partitions
- [28] <a id="ch03-ref-28" name="ch03-ref-28"></a>DPAPI backup keys on Active Directory domain controllers。https://learn.microsoft.com/en-us/windows/win32/seccng/cng-dpapi-backup-keys-on-ad-domain-controllers
- [29] <a id="ch03-ref-29" name="ch03-ref-29"></a>Last-Logon-Timestamp attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-lastlogontimestamp
- [30] <a id="ch03-ref-30" name="ch03-ref-30"></a>User or computer accounts have the lastLogonTimestamp value set to a future time。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/accounts-lastlogontimestamp-future-time
- [31] <a id="ch03-ref-31" name="ch03-ref-31"></a>The lastLogonTimestamp attribute in System Center 2012 Configuration Manager may not be accurate。https://learn.microsoft.com/en-us/troubleshoot/mem/configmgr/discovery/lastlogontimestamp-not-accurate
- [32] <a id="ch03-ref-32" name="ch03-ref-32"></a>Object(DN-Binary) syntax。https://learn.microsoft.com/en-us/windows/win32/adschema/s-object-dn-binary
- [33] <a id="ch03-ref-33" name="ch03-ref-33"></a>Advanced AD DS Management using Active Directory Administrative Center (Level 200)。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/adac/advanced-ad-ds-management-using-active-directory-administrative-center--level-200-
- [34] <a id="ch03-ref-34" name="ch03-ref-34"></a>The Active Directory database garbage collection process and calculation of allowed intervals。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/database-garbage-collection-caculation-of-allowed-intervals
- [35] <a id="ch03-ref-35" name="ch03-ref-35"></a>Perform offline defragmentation of the Active Directory database。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/ad-database-offline-defragmentation
- [36] <a id="ch03-ref-36" name="ch03-ref-36"></a>Validate backup integrity by using the Eseutil tool in Exchange 2013（スナップショットからの回復には、チェックポイントの世代以降のログが必要）。https://learn.microsoft.com/en-us/exchange/client-developer/backup-restore/how-to-validate-backup-integrity-by-using-the-eseutil-tool-in-exchange-2013
- [37] <a id="ch03-ref-37" name="ch03-ref-37"></a>MS-ADTS: fixupObjectState（対象属性、要求元の権限と変更条件）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/37294765-9e7d-41a1-aded-2d6f744eee8c
- [38] <a id="ch03-ref-38" name="ch03-ref-38"></a>AD Forest Recovery - Determine how to recover。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-determine-how-to-recover
- [39] <a id="ch03-ref-39" name="ch03-ref-39"></a>Active Directory Domain Services Maximum Limits and Scalability。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/active-directory-domain-services-maximum-limits
- [40] <a id="ch03-ref-40" name="ch03-ref-40"></a>Application Directory Partition Security。https://learn.microsoft.com/en-us/windows/win32/ad/application-directory-partition-security
- [41] <a id="ch03-ref-41" name="ch03-ref-41"></a>[MS-ADTS]: Infrastructure FSMO Role。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/f2d2513a-dbce-43f7-be7a-0be5d25877af
- [42] <a id="ch03-ref-42" name="ch03-ref-42"></a>[MS-ADTS]: LDAP Capabilities。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/3ed61e6c-cfdc-487d-9f02-5a3397be3772
- [43] <a id="ch03-ref-43" name="ch03-ref-43"></a>Virtualized Domain Controller Troubleshooting（イベント 1109）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/virtual-dc/virtualized-domain-controller-troubleshooting
- [44] <a id="ch03-ref-44" name="ch03-ref-44"></a>NTDS Replication Event 2089 is logged if Windows Server 2003 SP1 and later domain controllers aren't backed up in a given time period。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/ntds-replication-event-2089-backup-latency-interval
- [45] <a id="ch03-ref-45" name="ch03-ref-45"></a>Investigate why the Active Directory partitions are not backed up for longer than half the Tombstone Lifetime。https://learn.microsoft.com/en-us/services-hub/health/remediation-steps-ad/investigate-why-active-directory-directory-partitions-are-not-backed-up-for-longer-than-half-the-tom
- [46] <a id="ch03-ref-46" name="ch03-ref-46"></a>Memory usage considerations for AD DS performance tuning。https://learn.microsoft.com/en-us/windows-server/administration/performance-tuning/role/active-directory-server/memory-usage-considerations
- [47] <a id="ch03-ref-47" name="ch03-ref-47"></a>Deleting Active Directory objects that have many links causes replication failures。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/replication-failures-delete-active-directory-objects
- [48] <a id="ch03-ref-48" name="ch03-ref-48"></a>Configuration of TTL Limits。https://learn.microsoft.com/en-us/windows/win32/ad/configuration-of-ttl-limits
- [49] <a id="ch03-ref-49" name="ch03-ref-49"></a>Creating an Application Directory Partition。https://learn.microsoft.com/en-us/windows/win32/ad/creating-an-application-directory-partition
- [50] <a id="ch03-ref-50" name="ch03-ref-50"></a>Deleting an Application Directory Partition。https://learn.microsoft.com/en-us/windows/win32/ad/deleting-an-application-directory-partition
- [51] <a id="ch03-ref-51" name="ch03-ref-51"></a>How to create and apply a custom application directory partition on an Active Directory integrated DNS zone。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/create-apply-custom-application-directory-partition
- [52] <a id="ch03-ref-52" name="ch03-ref-52"></a>Binding to Well-Known Objects Using WKGUID。https://learn.microsoft.com/en-us/windows/win32/ad/binding-to-well-known-objects-using-wkguid
- [53] <a id="ch03-ref-53" name="ch03-ref-53"></a>Well-Known-Objects attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-wellknownobjects
- [54] <a id="ch03-ref-54" name="ch03-ref-54"></a>System-Flags attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-systemflags

[前の章：第2章](02-schema.md)｜[目次](../README.md#章一覧)｜[次の章：第4章](04-database-32k-pages.md)
