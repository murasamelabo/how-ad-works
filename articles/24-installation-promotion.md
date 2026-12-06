# AD DS のインストールと DC 昇格の仕組み

[前の章：第23章](23-functional-levels.md)｜[目次](../README.md#章一覧)｜[次の章：第25章](25-domain-join-secure-channel.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）で、既存の Windows Server 2016・2019・2022 からの移行を含みます。

<a id="ch24-key-points" name="ch24-key-points"></a>

**この章のキーポイント**

- [AD DS](../GLOSSARY.md#term-ad-ds) では役割の導入とディレクトリへの登録（[昇格](../GLOSSARY.md#term-dc-promotion)）が別の段階に分かれており、形態ごとの前提検査と段階的な準備を経て既存の[フォレスト](../GLOSSARY.md#term-forest)を止めずに[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）を追加・撤去できます。
- AD DS の役割を入れただけでは DC になりません。昇格によって、DS Role Server サービス（`DsRoleSvc`）が DC を表すオブジェクトをディレクトリに登録し、データの初期同期やサービスの準備を進めます。
- 既存[ドメイン](../GLOSSARY.md#term-domain)に DC を追加する場合、メディアからのインストールである [Install From Media](../GLOSSARY.md#term-ifm)（IFM）で初期データを用意しても、既存の DC との通信と差分複製が必要になります。
- 昇格の完了と、クライアントがその DC を使えることは別に確かめます。[Domain Name System](../GLOSSARY.md#term-dns)（DNS）の登録、AD DS の初期複製、[SYSVOL](../GLOSSARY.md#term-sysvol) の共有（`SysVolReady`）が確認点になります。

**目次**

- [1. 概要：AD DS のインストールと DC 昇格とは何か、役割導入と昇格・降格の分離が解決する課題](#ch24-overview)
  - [1.1 AD DS のインストールと DC 昇格とは何か](#ch24-overview-f20dca8)
  - [1.2 役割の導入と昇格を段階に分ける方式が解決する課題](#ch24-overview-0357bf9)
  - [1.3 全体像](#ch24-overview-32a14c2)
- [2. 基本：AD DS のインストールと DC 昇格を成り立たせる仕組み](#ch24-basics)
  - [2.1 役割の導入と昇格](#ch24-role-and-promotion)
  - [2.2 昇格の形態](#ch24-promotion-types)
  - [2.3 前提条件とその検査](#ch24-promotion-prerequisites)
  - [2.4 権限と Adprep](#ch24-permissions-and-adprep)
  - [2.5 ディレクトリの作成とレプリカの取得](#ch24-directory-and-replicas)
  - [2.6 DNS の構成と委任](#ch24-dns-delegation)
  - [2.7 SYSVOL と DC のサービス](#ch24-sysvol-and-services)
  - [2.8 DC として使い始める判断](#ch24-dc-readiness)
  - [2.9 降格](#ch24-dc-demotion)
  - [2.10 状態の確認に使う値とコマンド](#ch24-observations)
- [3. 詳細：展開パラメーター・RODC 事前作成・通信と仕様](#ch24-details)
  - [3.1 構成の入力と資格情報](#ch24-deployment-inputs)
  - [3.2 RODC の事前作成（ステージ済みの展開）](#ch24-staged-rodc)
  - [3.3 バージョンによる違いと歴史的背景](#ch24-version-differences)
  - [3.4 昇格と提供に使う通信](#ch24-promotion-prerequisites-24d84c0)
  - [3.5 設定値・既定値・上限の一覧](#ch24-reference-values)
- [4. 実機で確かめる：昇格・IFM・SYSVOL・降格の動作と違い](#ch24-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch24-ho-tools)
  - [4.2 サーバーマネージャーの構成ウィザードと PowerShell で昇格設定と DC 登録を確認する](#ch24-observe-role-and-promotion)
  - [4.3 昇格前の前提検査とポート・時刻到達性を確認する](#ch24-observe-promotion-prerequisites)
  - [4.4 adprep 更新リビジョン・既定コンテナー・操作マスターとドメイン構成を確認する](#ch24-observe-adprep-and-domain-config)
  - [4.5 DC 固有の識別子・NC 保有・RID プールと DNS 広告を確認する](#ch24-observe-dc-identity-nc-dns)
  - [4.6 SYSVOL・NETLOGON 公開と DC サービスの準備完了を確認する](#ch24-observe-sysvol-and-services)
  - [4.7 RODC の事前作成・読み取り専用構成・PRP キャッシュを確認する](#ch24-observe-staged-rodc)
  - [4.8 IFM メディアの作成と RODC 用 IFM 構文を確認する](#ch24-observe-directory-and-replicas)
  - [4.9 降格の前提検査と最後の DC 判定パラメーターを確認する](#ch24-observe-dc-demotion)
  - [4.10 展開ログと失敗した段階を確認する](#ch24-deployment-diagnosis)
- [まとめ](#ch24-summary)
- [参考資料](#ch24-references)

<a id="ch24-overview" name="ch24-overview"></a>

## 1. 概要：AD DS のインストールと DC 昇格とは何か、役割導入と昇格・降格の分離が解決する課題

<a id="ch24-overview-f20dca8" name="ch24-overview-f20dca8"></a>

### 1.1 AD DS のインストールと DC 昇格とは何か

ドメインやフォレストに参加できる DC の OS 世代の下限と機能の前提は機能レベルで定まります（[第23章](23-functional-levels.md#ch23-overview)）。その前提のもとで、サーバーに AD DS の役割を導入し、ディレクトリへ登録してディレクトリの作成または[レプリカ](../GLOSSARY.md#term-replica)の取得と SYSVOL の初期同期を行い、DC として稼働させる処理が DC 昇格です[[1]](#ch24-ref-1)。

既存のフォレストへ加える際は事前の権限と Adprep による準備が前提になります。[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）の2段階展開や使用を終えた DC の降格でも、ディレクトリ側の構成を段階ごとに整えます[[1]](#ch24-ref-1)[[3]](#ch24-ref-3)[[10]](#ch24-ref-10)[[12]](#ch24-ref-12)。AD DS のインストールと昇格の主な特徴は次のとおりです[[1]](#ch24-ref-1)[[10]](#ch24-ref-10)[[14]](#ch24-ref-14)。

| 特徴 | 内容 |
|---|---|
| 役割の導入と昇格の分離 | バイナリと管理ツールを入れる役割の追加はサーバー内で完結し、ディレクトリへの登録と初期同期は昇格で DS Role Server サービス（`DsRoleSvc`）が行う |
| 4つの昇格形態 | 新規フォレスト、既存フォレストへの新規ドメイン、既存ドメインへの追加 DC、RODC の4形態があり、作るパーティションと複製元が異なる |
| 複数基盤の協調 | ディレクトリの作成・複製だけでなく、DNS への [SRV](../GLOSSARY.md#term-srv)・グローバル一意識別子（GUID）に基づく CNAME 登録、分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）による SYSVOL 同期、認証サービスの稼働がそろって提供可能になる |
| 逆向きの降格処理 | DC を撤去する際も、[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）の転送とメタデータ整理を伴う降格手順でフォレスト側の整合を保つ |

昇格・降格の仕組みはディレクトリ上の DC 構成と操作マスター配置を整合させますが、再起動直後の SYSVOL 初期同期や IFM 時の無通信昇格までは保証しません[[1]](#ch24-ref-1)[[9]](#ch24-ref-9)[[10]](#ch24-ref-10)[[14]](#ch24-ref-14)。

| 保証すること | 保証しないこと |
|---|---|
| 前提検査（`Test-ADDS*`）により、機能レベル・権限・DNS・Adprep の不足を実行前に検出すること | 役割の導入が完了しただけで DC として認証や複製を行えること |
| 通常の昇格・降格によって、Server・NTDS Settings・コンピューターアカウント・FSMO 配置をディレクトリ全体で整合させること | 昇格完了の再起動直後に、SYSVOL の初期同期や DNS の反映、[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）の準備まで終わっていること |
| IFM によって初期データベースのネットワーク転送量を削減できること | IFM だけで既存 DC とのネットワーク通信や差分複製なしに昇格できること |

役割の追加、昇格、降格、Adprep の仕組みは、次の作業で必要になります。

- 運用：昇格後の新 DC が[グループポリシー](../GLOSSARY.md#term-group-policy)や認証を配らない原因を、初期複製・SYSVOL・DNS・サービスに分けて切り分ける
- セキュリティ：Adprep や昇格に必要な最小限の権限、RODC のステージ済み展開、IFM メディアや[ディレクトリサービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）パスワードの保護を設計する
- 移行と回復：Windows Server 2025 の DC を既存環境へ段階的に追加し、旧 DC を安全に降格する、または障害 DC の強制降格後にメタデータを整理する

<a id="ch24-overview-0357bf9" name="ch24-overview-0357bf9"></a>

### 1.2 役割の導入と昇格を段階に分ける方式が解決する課題

AD DS の展開は「役割の導入・前提検査・段階的な昇格・逆向きの降格」という段階に分かれており、次の要件を満たします[[1]](#ch24-ref-1)[[3]](#ch24-ref-3)[[10]](#ch24-ref-10)。

- 稼働中のフォレストやドメインを止めずに DC を追加・置換し、遠隔地の拠点や多ドメイン構成へ拡張できること
- 不備のあるサーバーが[ディレクトリの複製](../GLOSSARY.md#term-ad-replication)網や DNS へ中途半端に登録され、認証障害や残留メタデータを生む事態を防ぐこと

役割のインストールと同時に即座に DC 化する方式では、展開の形態（新規フォレストか既存ドメインへの追加か）や対象ドメインの機能レベル、[スキーマ](../GLOSSARY.md#term-schema)準備、権限を確かめないまま構成が始まります。処理の途中で失敗すると、ディレクトリに不完全なオブジェクトが残ります[[1]](#ch24-ref-1)[[9]](#ch24-ref-9)。既存 DC のファイルをコピーするだけ、あるいはサーバーの OS を初期化するだけで DC を増減させる方式も成り立ちません。各 DC は固有のコンピューターアカウント、NTDS Settings、[相対識別子](../GLOSSARY.md#term-rid)（RID）プール、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）、DNS レコードを持つため、単純な複製や削除ではフォレスト全体との整合が崩れます[[1]](#ch24-ref-1)[[10]](#ch24-ref-10)[[14]](#ch24-ref-14)。

現行の仕組みでは、サーバー内のバイナリ導入（役割のインストール）と、フォレスト全体のディレクトリ構成を変更する昇格（実行するのは DS Role Server サービスの `DsRoleSvc`）が明確に分かれています[[1]](#ch24-ref-1)[[28]](#ch24-ref-28)。昇格の前には形態ごとの検査（`Test-ADDS*`）と必要に応じた Adprep が実行され、撤去時にも操作マスターを自動転送してメタデータを整理する通常の降格が標準手順となっています[[1]](#ch24-ref-1)[[3]](#ch24-ref-3)[[10]](#ch24-ref-10)。

現場の制約に応じた例外手段もあります。広域回線の帯域が限られる拠点では IFM で初期データの転送量を減らせますが、既存 DC との通信と差分複製は残ります[[14]](#ch24-ref-14)。物理的な保護が弱い拠点では、Domain Admins が事前に RODC アカウントを作成し、現地の管理者に接続だけを委任する2段階展開を使えます[[12]](#ch24-ref-12)。また、既存 DC と通信できない故障 DC に限り、強制降格と事後のメタデータクリーンアップで撤去します[[10]](#ch24-ref-10)。

役割導入・昇格・降格を段階的に分離した構成では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
|---|---|---|
| 昇格形態ごとの構成差の把握 | 新規作成するパーティションと既存 DC から複製するレプリカの違いを形態ごとに見分ける | 4つの昇格形態（新規フォレスト・新規ドメイン・追加 DC・RODC）の使い分け |
| 事前の不備による途中失敗の防止 | 機能レベル・DNS・時刻・サイト・権限の不備を実行前に検出する | `Test-ADDS*` による前提検査とイベント・ログの記録 |
| 新 OS 導入に伴うフォレスト準備と権限管理 | 既存フォレストへ新世代の DC を加える準備を、必要な権限と順序で行う | 形態別の必要権限と Adprep（`forestprep`・`domainprep`・`rodcprep`） |
| 初期データの取得と DB 形式の整合 | 新規作成・ネットワーク複製・IFM の違いと、32KB/8KB の DB ページ形式を管理する | パーティション作成・初期レプリカ取得・IFM・DB ページ形式の選択 |
| 他 DC・クライアントからの探索性の確保 | 新 DC が DNS に登録され、委任や転送を含めて名前解決できる状態を作る | [AD 統合 DNS ゾーン](../GLOSSARY.md#term-ad-integrated-zone)、SRV・GUID CNAME レコード登録と委任 |
| ポリシー配信と DC 必須サービスの立ち上げ | ディレクトリ複製とは別の SYSVOL 初期同期と、認証・時刻サービスを整える | DFSR による SYSVOL 初期同期（`SysVolReady`）と DC 必須サービスの連携 |
| 昇格完了と実運用投入の切り分け | 再起動直後の新 DC を既存 DC と切り離して検証し、安全にサービス提供を始める | 初期複製・SYSVOL・DNS・GC・バックアップの提供開始基準 |
| 役割とメタデータを壊さない撤去 | 操作マスターや最後の DC の依存関係を確かめ、安全に DC を外す | 通常の降格、FSMO 自動転送、最後の DC 判定、強制降格とクリーンアップ |

<a id="ch24-overview-32a14c2" name="ch24-overview-32a14c2"></a>

### 1.3 全体像

役割の導入から昇格、初期データの準備、SYSVOL の同期、DC としてのサービス提供開始に至る段階の流れを、[図24-1](#figure-24-installation-promotion-01)に示します。

<a id="figure-24-installation-promotion-01" name="figure-24-installation-promotion-01"></a>

![図24-1 役割の導入から DC として提供するまでの段階](../images/24-installation-promotion-01.png)

**図24-1**　役割の導入から DC として提供するまでの段階

[図24-1](#figure-24-installation-promotion-01)のとおり、役割のインストールはサーバー内の構成変更だけで完了しますが、それに続く昇格は前提の検査、ディレクトリの構成、初期レプリカの取得、SYSVOL の準備、DC としての提供へと段階的に進みます。各段階は完了するタイミングも失敗する原因も異なり、ウィザードが完了を表示して再起動しても、SYSVOL の初期同期のように再起動後に進む処理が残ることがあります。

<a id="ch24-basics" name="ch24-basics"></a>

## 2. 基本：AD DS のインストールと DC 昇格を成り立たせる仕組み

<a id="ch24-role-and-promotion" name="ch24-role-and-promotion"></a>

### 2.1 役割の導入と昇格

DC を作る作業は、サーバーにプログラムを入れる段階と、そのサーバーをフォレストのディレクトリの一員にする段階に分かれます。段階ごとに、変わるものも、失敗する原因も違います。

<a id="ch24-role-and-promotion-3e7d269" name="ch24-role-and-promotion-3e7d269"></a>

#### 2.1.1 2つの段階

Windows Server で DC を作る作業は、2つの段階に分かれます。最初の段階は AD DS の役割（ロール）のインストールで、AD DS のプログラム（バイナリ）と管理ツールをサーバーに入れます。この時点では、サーバーはまだ DC ではありません。2つ目の段階が昇格です。昇格では、サーバーをどのフォレストとドメインに置くかを決め、ディレクトリのパーティションを新しく作るか既存の DC から複製し、DC を表すオブジェクト、SYSVOL、認証のサービス、DNS への登録（広告）を構成します[[1]](#ch24-ref-1)。役割のインストールはそのサーバーの中で完結する変更ですが、昇格はフォレストの全 DC が共有するディレクトリに新しい DC を書き加える変更です。

そのため、Server Manager で役割の追加に成功しても、サーバーはそれまでと同じメンバーサーバー（またはワークグループのサーバー）のままです。Server Manager は通知に「Promote this server to a domain controller」（このサーバーをドメインコントローラーに昇格する）というリンクを出し、構成がまだ残っていることを知らせます。このリンクから構成ウィザードを最後まで進めて初めて、サーバーは DC になります。なお、リモートサーバー管理ツール（RSAT）だけを別の端末に入れても、その端末は DC を管理できるようになるだけで、DC にはなりません。

実機で確かめる：[4.2.2 役割を導入しただけで昇格していないサーバーの状態](#ch24-screen-verify-20-01-a-section)

<a id="ch24-role-and-promotion-ca7dedc" name="ch24-role-and-promotion-ca7dedc"></a>

#### 2.1.2 役割の導入を行う層と DsRoleSvc

役割のインストールは、Windows のコンポーネントを追加する仕組み（Windows のサービシング）が行う処理で、AD のフォレストの準備や DC の構成とは別の層にあります。役割のファイルが追加された後、昇格・降格（および仮想化 DC のクローン作成）の実処理を行うのは、以前の [`lsass.exe`](../GLOSSARY.md#term-lsass) から分離された **DS Role Server サービス（`DsRoleSvc`）**です[[28]](#ch24-ref-28)。`DsRoleSvc` の既定のスタートアップの種類は「手動（Manual）」であり、これを「無効（Disabled）」に変更していると昇格・降格・クローンがエラー `0x80070422`（サービスが無効または開始できない）で失敗するため、無効にしないでください[[28]](#ch24-ref-28)。Server Manager では役割の追加から昇格までを続けて操作できますが、技術的には別々の状態の変化です。役割追加の失敗は Component-Based Servicing（CBS）などのサービシングログに、昇格の失敗は dcpromo 系の展開ログに記録されます[[9]](#ch24-ref-9)（[4.10.2節](#ch24-deployment-diagnosis-7503fc8)）。

<a id="ch24-role-and-promotion-cee9221" name="ch24-role-and-promotion-cee9221"></a>

#### 2.1.3 昇格が作るもの

昇格したサーバーが DC として働くには、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）で検索に答えるだけでは足りません。ディレクトリのレプリカを持ってほかの DC と複製し、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）として [Kerberos](../GLOSSARY.md#term-kerberos) のチケットを発行し、[Netlogon サービス](../GLOSSARY.md#term-netlogon)が DC として DNS に自分を登録し、SYSVOL を共有してグループポリシーのファイルを配る必要があります。DNS サーバーや GC を兼ねるかどうかは昇格のときの選択で決まり、兼ねる場合はそれぞれの機能も実際に動いていなければなりません。

昇格が作るものは、新しいフォレストを作る場合と、既存のドメインに DC を加える場合とで、次の表のように違います。新しいフォレストでは多くのものを新しく「作る」のに対し、既存のドメインへの追加では、既存のものを複製で「受け取る」ことが中心になります。

|構成対象|新規フォレスト|既存ドメインへの追加 DC|
|---|---|---|
|スキーマ・構成パーティション|新しく作成|既存レプリカを取得|
|ドメインパーティション|ルートドメインを作成|当該ドメインのレプリカを取得|
|DC のコンピューター・サーバー・NTDS Settings|新規生成と関連付け|既存ドメイン内で生成と関連付け|
|SYSVOL|初期ポリシーなどを含む基盤を作成|既存内容を初期同期|
|FSMO|最初の DC が必要役割を保持|通常既存ホルダーを維持|
|DNS|新規ゾーンや登録を構成|既存名前空間へ登録・必要パーティションを取得|
|セキュリティ|ドメインの初期権限と管理基盤|既存の権限・ポリシー基盤へ参加|

1台の DC は、3つのオブジェクトで表されます。1つは、[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）のドメイン NC の Domain Controllers [組織単位](../GLOSSARY.md#term-ou)（OU）に置かれるコンピューターアカウントです。残りの 2つは、構成 NC の対象サイト配下に置かれる Server オブジェクトと、その子の `NTDS Settings` です。`NTDS Settings` は、複製に参加するディレクトリシステムエージェント（DSA）を表します。Server オブジェクトの `serverReference` 属性が、コンピューターアカウントの識別名（[DN](../GLOSSARY.md#term-dn)）を結びます（管理ツールと PowerShell での確認は[4.2.3節](#ch24-screen-verify-20-02-a-section)を参照）。コンピューターアカウントはドメイン NC にあるため完全な形で複製されるのはそのドメインの DC だけですが、サイト配下の Server と `NTDS Settings` は構成 NC にあるためフォレストのすべての DC に複製されます。1台の DC を表す 3つのオブジェクトの配置と結び付きは、[図24-2](#figure-24-installation-promotion-04)のとおりです。

<a id="figure-24-installation-promotion-04" name="figure-24-installation-promotion-04"></a>

![図24-2 1台の DC を表す3つのオブジェクト](../images/24-installation-promotion-04.png)

**図24-2**　1台の DC を表す3つのオブジェクト

[図24-2](#figure-24-installation-promotion-04)では、DC のコンピューターアカウントがドメイン NC に、Server オブジェクトとその配下の NTDS Settings が構成 NC に置かれます。構成 NC にあるオブジェクトはフォレストの全 DC へ複製されますが、コンピューターアカウントを完全な形で受け取るのは同じドメインの DC だけです。2つのパーティションに分かれた Server オブジェクトとコンピューターアカウントは、`serverReference` 属性によって互いに結び付けられています。

実機で確かめる：[4.2 サーバーマネージャーの構成ウィザードと PowerShell で昇格設定と DC 登録を確認する](#ch24-observe-role-and-promotion)、[4.2.3 Sites and Services で DC ごとの Server と NTDS Settings を見る](#ch24-screen-verify-20-02-a-section)

さらに詳しく：[3.1 構成の入力と資格情報](#ch24-deployment-inputs)、[3.3 バージョンによる違いと歴史的背景](#ch24-version-differences)

<a id="ch24-promotion-types" name="ch24-promotion-types"></a>

### 2.2 昇格の形態

昇格で何を新しく作り、何を複製で受け取るかは、どの形態で昇格するかで決まります。形態は、新しいフォレスト、既存のフォレストへの新しいドメイン、既存のドメインへの DC の追加、RODC の 4つです。形態ごとの違いは、新しく作るパーティションと、複製で受け取るパーティションの違いに現れます（[2.5節](#ch24-directory-and-replicas)）。

<a id="ch24-promotion-types-1a1c60c" name="ch24-promotion-types-1a1c60c"></a>

#### 2.2.1 新しいフォレスト

新しいフォレストを作る場合は、フォレストルートドメインの DNS 名と NetBIOS 名を決め、スキーマ、構成、ドメインの 3つのパーティションを新しく作ります。最初の DC は、フォレストに 1つずつある[スキーママスター](../GLOSSARY.md#term-schema-master)と[ドメイン名前付けマスター](../GLOSSARY.md#term-domain-naming-master)、ドメインの 3つの操作マスターを合わせた 5つの役割すべてを持ち[[20]](#ch24-ref-20)、GC も兼ねます。新しいフォレストは、既存のフォレストとは独立したセキュリティの境界になります。作っただけでは既存のフォレストとの[信頼関係](../GLOSSARY.md#term-ad-trust)はなく、ユーザーやグループの[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）も別のドメイン SID から作られます。既存のフォレストのリソースを使わせるには、別に信頼を作る必要があります（[第29章 2.4節](29-trusts.md#ch29-trust-types-and-transitivity)）。

フォレストルートの名前には、組織が登録して管理している DNS 名のサブドメイン（たとえば `ad.example.com`）のように、自分で管理できる名前を使います。`example` のような単一ラベルの DNS 名は、新しいドメインには使いません。単一ラベルの名前はインターネットのレジストラーに登録できず、DNS への動的登録や名前解決のために、クライアントと DC に追加の構成が必要になり、対応しないアプリケーションもあります。Windows Server 2008 R2 以降のウィザードは、単一ラベルの名前でドメインを作ることを許しません[[19]](#ch24-ref-19)。また、フォレストの名前は後から変えるのが難しく、現在の Microsoft のアプリケーションは[ドメイン名の変更](../GLOSSARY.md#term-domain-rename)に対応していません[[19]](#ch24-ref-19)（[第28章 2.2節](28-domain-rename.md#ch28-support-boundary)）。会社名の変更などですぐに古くなる名前は避けます。なお、利用者がサインインに使う名前は[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）サフィックスで別に用意できるため、フォレストの DNS 名を利用者向けの名前に合わせる必要はありません。

<a id="ch24-promotion-types-a119549" name="ch24-promotion-types-a119549"></a>

#### 2.2.2 既存のフォレストへの新しいドメイン

既存のフォレストに新しいドメインを加える方法は 2つあります。子ドメインは、親ドメインの DNS 名の下に作るドメインです（`ad.example.com` の下の `eu.ad.example.com` など）。別ツリーのルートドメインは、既存の名前空間とは別の DNS 名を持つドメインです。どちらも、フォレストのスキーマと構成は既存のものを共有し、ドメインのパーティションだけを新しく作ります。新しいドメインには、独自のアカウント、パスワードなどのポリシー、ドメインの 3つの操作マスター、ドメイン NC の複製の範囲ができます（作成の処理順序は[2.5.4節](#ch24-directory-and-replicas-899913f)と[2.5.9節](#ch24-directory-and-replicas-18a2e94)）。

組織を分けたいという理由だけでドメインを増やす必要はありません。管理の委任やグループポリシーの適用範囲を分けるだけなら、OU で実現できることが多いです。一方、ドメインを追加すると、そのドメインの DC、DNS の名前空間、信頼、GC への部分レプリカ、バックアップと復旧の手順が新たに必要になり、運用する対象が増えます。しかも、同じフォレストのドメインはスキーマと構成を共有するので、ドメインを分けても独立したセキュリティの境界にはなりません（2.5.9節）。組織図の変更に合わせてドメインを足すと、運用の負担だけが増えることになります。

<a id="ch24-promotion-types-10b4928" name="ch24-promotion-types-10b4928"></a>

#### 2.2.3 既存のドメインへの DC の追加

既存のドメインに DC を追加する場合は、新しいドメインは作らず、既存のドメインの完全なレプリカを複製で受け取ります。新しい DC は、既存の DC と同じユーザーやコンピューターのアカウントで認証できるようになります。ただし、新しい DC は既存の DC の写しではありません。自分のコンピューターアカウントと、複製の相手として識別される自分の DSA（NTDS Settings）を新しく持ち、それに合わせて SPN と DNS のレコードを登録します。DC の OS を新しいバージョンにしたいときも、既存の DC をインプレースアップグレードするより、新しくインストールしたサーバーを DC に昇格し、古い DC を降格する方法が勧められています[[3]](#ch24-ref-3)。古い DC を残したまま新しい DC の動作を確かめられるので、問題があったときに元の構成へ戻しやすいです。仮想化した既存の DC を複製して追加の DC を作るクローン作成も利用できます（[第26章 2.7節](26-virtualized-domain-controllers.md#ch26-clone-prerequisites)）。

<a id="ch24-promotion-types-1b2051c" name="ch24-promotion-types-1b2051c"></a>

#### 2.2.4 RODC

RODC は、ドメインの読み取り専用のレプリカを持ちます。ユーザーとコンピューターの秘密（パスワードから作られる鍵など）は、パスワード複製ポリシー（Password Replication Policy、PRP）で許可されたアカウントのものだけを RODC がキャッシュします（RODC 自身のコンピューターアカウントと、RODC 専用の `krbtgt_<番号>` の鍵は最初から持ちます）。書き込みは RODC では完結せず、書き込み可能な DC に頼ります。そのため、支店に RODC を置いても、WAN が切れたときに認証できるのは、秘密が RODC にキャッシュされているユーザーとコンピューターだけです（[3.2.4節](#ch24-staged-rodc-66dac66)）。

RODC は、2つの段階に分けて展開することもできます（ステージ済みインストール）。第1段階では、Domain Admins のメンバーが RODC のアカウントを事前に作り、RODC のサーバーを接続する作業を任せるユーザーまたはグループを指定します。第2段階では、指定されたユーザー（または Domain Admins のメンバー）が、支店などで対象のサーバーを昇格してそのアカウントに接続します[[1]](#ch24-ref-1)。通常のメンバーサーバーのドメイン参加とは前提が違い、接続するサーバーはドメインに参加していてはならず、サーバー名は事前に作ったアカウントの名前と一致している必要があります[[1]](#ch24-ref-1)[[12]](#ch24-ref-12)（[3.2節](#ch24-staged-rodc)）。

4つの昇格形態ごとに、DC が新しく作るものと複製で受け取るものの違いを[図24-3](#figure-24-installation-promotion-03)で比較します。

<a id="figure-24-installation-promotion-03" name="figure-24-installation-promotion-03"></a>

![図24-3 昇格の形態ごとに作るものと受け取るもの](../images/24-installation-promotion-03.png)

**図24-3**　昇格の形態ごとに作るものと受け取るもの

[図24-3](#figure-24-installation-promotion-03)の 4つの形態のうち、新しいフォレストの最初の DC は複製元が存在しないため、スキーマ・構成 NC もドメイン NC もすべて新しく作ります。新しいドメインと追加の DC はスキーマと構成を既存環境から受け取り、そのうちドメイン NC を新規作成するのは新しいドメインだけです。追加の DC は同じドメインのデータを受け取りますが、既存 DC の複製コピーではなく固有の NTDS Settings を持ちます。RODC は読み取り専用のレプリカを保持し、書き込み処理は書き込み可能な DC へ委ねます。

実機で確かめる：[4.2.4 Install-ADDSForest の主要パラメーター定義（DomainName・ForestMode・DomainMode など）を確認する](#ch24-observe-install-addsforest-params)、[4.2.5 Install-ADDSDomainController の主要パラメーター（IFM・GC・RODC 指定）と DC 構成一覧を確認する](#ch24-observe-install-addsdc-params)、[4.7.1 RODC の IsReadOnly 状態と RODC 上 DNS ゾーンの読み取り専用構成を確認する](#ch24-observe-rodc-readonly-dns-zones)

さらに詳しく：[3.2 RODC の事前作成（ステージ済みの展開）](#ch24-staged-rodc)、[3.3 バージョンによる違いと歴史的背景](#ch24-version-differences)

<a id="ch24-promotion-prerequisites" name="ch24-promotion-prerequisites"></a>

### 2.3 前提条件とその検査

どの形態でも、昇格は既存のフォレスト、DNS、ネットワークの状態に依存します。前提には、機能レベル、DNS と通信、サイト、既存のディレクトリの健全性があります。ADDSDeployment モジュールの Test-ADDS 系の cmdlet は、昇格を実行せずに、これらの前提を検査します。

<a id="ch24-promotion-prerequisites-c25a5c1" name="ch24-promotion-prerequisites-c25a5c1"></a>

#### 2.3.1 前提の検査と Test-ADDS の cmdlet

Test-ADDS で始まる cmdlet は、対応する展開の形態の前提条件の検査を実行しますが、DC としての構成は何も行いません。役割が入っているか、名前、保存先、資格情報、フォレストの条件などが整っているかを評価し、エラーと警告を返します[[1]](#ch24-ref-1)。各検査の結果は `DirectoryServices-Deployment` の `Operational` イベントログにタスクカテゴリ `Core`・イベント `103` としても記録されます[[28]](#ch24-ref-28)。代表的な内部検査の意味は次のとおりです[[28]](#ch24-ref-28)。

| 内部検査 | 検査の内容 |
| --- | --- |
| `VerifyAdminTrustedForDelegation` | 昇格を実行する資格情報が、既存の複製元 DC で `SeEnableDelegationPrivilege`（コンピューターとユーザーアカウントに委任時の信頼を付与する特権）を持つかを検査します。 |
| `VerifyADPrepPrerequisites`（および関連する `CheckForestPrepGroupMembership`・`CheckDomainPrepGroupMembership`・`CheckRODCPrepGroupMembership`） | スキーママスターや[インフラストラクチャマスター](../GLOSSARY.md#term-infrastructure-master)（RODC 展開時はドメイン名前付けマスターも）への到達性とスキーマの `objectVersion` から必要な準備操作を判定し、Adprep を実行する場合に必要なグループ所属と `SeSecurityPrivilege` が揃っているかを検査します。 |
| `VerifyInitSyncAfterReboot` | スキーママスターが再起動後の初期同期を終えているかを [rootDSE](../GLOSSARY.md#term-rootdse) の `becomeSchemaMaster` で確かめます。 |
| `VerifyOutboundReplicationEnabled` | 複製元 DC の `NTDS Settings` の `options` 属性で送信方向の複製を無効にするビット（`0x4`、`DISABLE_OUTBOUND_REPL`）が立っていないかを検査します。 |

検査の結果は検査時点の状態についてのものであり、時間がたってから昇格する場合はやり直します。また、`-SkipPreChecks` で前提の検査を省くと昇格が途中で止まって中途半端な DC が残るおそれがあるため、省かずに実行します[[11]](#ch24-ref-11)。

実機で確かめる：[4.3.2 ADDSDeployment の cmdlet と昇格形態の対応](#ch24-screen-verify-20-09-section)

<a id="ch24-promotion-prerequisites-80f4f91" name="ch24-promotion-prerequisites-80f4f91"></a>

#### 2.3.2 OS と機能レベル

Windows Server 2025 の DC を加えるには、フォレストとドメインの機能レベルが Windows Server 2016 か Windows Server 2025 である必要があります。機能レベルが Windows Server 2012 R2 のフォレストへの 2025 の DC の追加は、対応表で非対応とされています。2016 の機能レベルでは 2016・2019・2022・2025 の DC が共存でき、2025 の機能レベルでは 2025 の DC だけになります。Windows Server 2019 と 2022 には独自の機能レベルがなく、2019・2022 という機能レベルは存在しません[[4]](#ch24-ref-4)（[第23章 2.2節](23-functional-levels.md#ch23-dc-compatibility)）。

DC のアップグレードの資料[[3]](#ch24-ref-3)には、「Windows Server 2019 以降はフォレストの機能レベルとして Windows Server 2008 以上が必要」という古い記述が残っています。これを 2025 に当てはめると、2008 の機能レベルのフォレストにも 2025 の DC を追加できると誤解してしまいます。Windows Server 2025 の判定では、最新の機能レベル対応表[[4]](#ch24-ref-4)に従います。実際の導入でも、構成ウィザードは選んだドメインが必要な機能レベルを満たしているかを確かめ、満たしていなければその場で知らせます[[11]](#ch24-ref-11)。また、Adprep でスキーマを新しいバージョンに更新しても機能レベルは変わらないので、スキーマのバージョンと機能レベルは別々に確かめます（[第2章 3.3節](02-schema.md#ch02-versions)、第23章 2.2節）。

<a id="ch24-promotion-prerequisites-c42ca04" name="ch24-promotion-prerequisites-c42ca04"></a>

#### 2.3.3 DNS、時刻、ネットワーク

既存のドメインに DC を加えるサーバーは、まずそのドメインの DC を DNS で見つけなければなりません。具体的には、`_ldap._tcp.dc._msdcs.<ドメイン名>` などの SRV レコードと、そこに書かれた DC のホスト名（A／AAAA レコード）を解決できる必要があります（[第5章 2.3節](05-dns-ad.md#ch05-dc-records)）。サーバーのネットワークアダプターの DNS に、AD のゾーンを持たない公開 DNS サーバーを指定していると、これらの名前を解決できず、昇格の前提検査は資格情報の権限確認（`Verification of user credential permissions failed`）の段階で `Error` となって止まります。DNS の参照先によって前提検査の結果がどう変わるかを[図24-4](#figure-24-installation-promotion-16)で比較します。

<a id="figure-24-installation-promotion-16" name="figure-24-installation-promotion-16"></a>

![図24-4 DNS の参照先で変わる前提の検査の結果](../images/24-installation-promotion-16.png)

**図24-4**　DNS の参照先で変わる前提の検査の結果

[図24-4](#figure-24-installation-promotion-16)が示すように、AD のゾーンを持つ正しい DNS サーバーを参照していれば、昇格するサーバーは SRV レコードと DC のホスト名を解決して複製元の既存 DC へ到達できます。

DNS のほかにも、昇格にはいくつかの通信が必要です。Kerberos で認証するには、サーバーの時刻が DC と大きくずれていてはなりません（[第7章 2.1節](07-windows-time.md#ch07-time-in-ad)）。複製元の DC には LDAP（389）と、複製に使うリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）（135番の[エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)と動的ポート）で接続します（[第8章 2.2節](08-rpc.md#ch08-endpoint-binding)）。SYSVOL の初期同期は DFSR の RPC で行われ、クライアントが SYSVOL を読むときは Server Message Block（SMB）を使います（[3.4節](#ch24-promotion-prerequisites-24d84c0)の表）。ping は ICMP で応答を確かめるだけなので、ping が通っても、これらのポートが通るとは限りません。次のものは、昇格の後も、複製やクライアントによる DC の選択に影響し続けます。

- NAT
- マルチホーム（複数のネットワークアダプター）
- 古い AAAA レコード
- どのサイトのサブネットにも属さない VPN のアドレス
- ファイアウォールによる動的 RPC ポートの制限

実機で確かめる：[4.3.3 昇格の前提確認を正常時と DNS 誤設定で比べる](#ch24-screen-verify-20-03-a-section)

<a id="ch24-promotion-prerequisites-abd538b" name="ch24-promotion-prerequisites-abd538b"></a>

#### 2.3.4 サイトとサブネット

新しい DC をどのサイトに置くかで、知識整合性チェッカー（[KCC](../GLOSSARY.md#term-kcc)）が作る複製の接続（[第12章 2.5節](12-replication-topology.md#ch12-kcc-processing)）と、クライアントがその DC を近い DC として見つけるかどうか（サイト別の SRV レコード）が決まります。構成ウィザードは、サーバーの IP アドレスが属するサブネットからサイトを選びます。サイトが 1つしかなければそのサイトが選ばれますが、サイトが複数あってサーバーのアドレスがどのサブネットにも属さない場合は何も選ばれず、サイトを選ぶまで先に進めません[[11]](#ch24-ref-11)。サブネットの定義が間違っていれば、意図しないサイトが選ばれます。PowerShell の `-SiteName` に指定するサイトは事前に作っておく必要があり、cmdlet はサイトを作りません[[11]](#ch24-ref-11)。サイト名を明示するときは、そのサイトの複製元となる DC、[サイトリンク](../GLOSSARY.md#term-site-link)のコストとスケジュールも合わせて決めてください。なお、DC のコンピューターアカウントを置く OU は複製の経路に関係しないので、OU を分けても近い DC から複製されるようにはなりません。

<a id="ch24-promotion-prerequisites-b6a8338" name="ch24-promotion-prerequisites-b6a8338"></a>

#### 2.3.5 既存のディレクトリの健全性

新しい DC は、既存の DC から複製でデータを受け取ります。そのため、既存の DC に複製のエラー、DNS 登録の誤り、SYSVOL の DFSR の停止、止まったままの DC、削除したはずの DC のメタデータが残っていると、新しい DC はその状態を受け継ぐか、昇格の途中で失敗します。複製がうまくいかないからといって新しい DC を増やしても問題は解決せず、壊れた状態の複製先を増やすだけになります。追加の前に `dcdiag` と `repadmin` でフォレスト全体の状態を調べ[[9]](#ch24-ref-9)、操作マスターと GC が稼働中の DC にあることを確かめてください。万一に備えて、復元できるバックアップと、それを使った回復の手順も用意してください。

実機で確かめる：[4.3 昇格前の前提検査とポート・時刻到達性を確認する](#ch24-observe-promotion-prerequisites)

さらに詳しく：[3.4 昇格と提供に使う通信](#ch24-promotion-prerequisites-24d84c0)

<a id="ch24-permissions-and-adprep" name="ch24-permissions-and-adprep"></a>

### 2.4 権限と Adprep

前提の中でも、権限とフォレストの準備は、昇格を実行する人とフォレスト全体に関わります。新しいバージョンの DC を初めて入れるときにスキーマと権限を更新する Adprep は、昇格の中で自動的に動く場合と、事前に手動で実行しなければならない場合があります。

<a id="ch24-permissions-and-adprep-8203c97" name="ch24-permissions-and-adprep-8203c97"></a>

#### 2.4.1 操作ごとに必要な権限

役割をサーバーに入れるにはそのサーバーの管理者であれば足りますが、昇格にはフォレストやドメインを変更する権限が要ります。必要なグループのメンバーシップは、操作によって次の表のように違います[[3]](#ch24-ref-3)。新しいフォレストを作る操作だけは、まだ管理するフォレストがないので、対象サーバーのローカルの管理者であれば構いません。

|操作|必要なメンバーシップ|
|---|---|
|新しいフォレストを作る|対象サーバーのローカルの管理者|
|既存のフォレストに新しいドメインを作る|Enterprise Admins|
|既存のドメインに DC を追加する|Domain Admins|
|`adprep /forestprep`|Schema Admins、Enterprise Admins、Domain Admins|
|`adprep /domainprep`|Domain Admins|
|`adprep /rodcprep`|Enterprise Admins|

新しいバージョンの Windows Server の最初の DC を既存のフォレストに昇格するときは、昇格の中で Adprep が動きます。そのため、昇格に使う資格情報にも Schema Admins と Enterprise Admins のメンバーシップが必要になり、構成ウィザードの Preparation Options のページがそれを確かめます[[11]](#ch24-ref-11)。

<a id="ch24-permissions-and-adprep-433625e" name="ch24-permissions-and-adprep-433625e"></a>

#### 2.4.2 Adprep の役割と実行の時期

Adprep は、新しいバージョンの Windows Server の DC を受け入れられるように、フォレストのスキーマを拡張し、ドメインの権限などを更新するツールです[[21]](#ch24-ref-21)。新しいサーバーを Server Manager や PowerShell で DC に昇格する場合は、必要な Adprep が昇格の処理に組み込まれているため自動で実行されます。これに対し、既存の DC の OS をインプレースアップグレードする場合は昇格の処理を通らないため、対象の Windows Server のバージョンに必要な `adprep /forestprep` と `adprep /domainprep` が未実行であれば、OS のアップグレード前に手動で実行することが必須です[[3]](#ch24-ref-3)。新しいサーバーの昇格で自動実行されることと混同せず、既存 DC のインプレースアップグレードでは、事前の手動実行を計画に組み込んでください。

新しいサーバーの昇格に Adprep が組み込まれている場合でも、その処理には[2.4.1節](#ch24-permissions-and-adprep-8203c97)の権限と、後で述べる操作マスターへの接続が必要です。また、自動の Adprep が動くのは構成ウィザードの Installation ページの段階なので[[11]](#ch24-ref-11)、役割のインストールが成功しただけでは、フォレストの準備はまだ行われておらず、Adprep と昇格がすべて済んだわけでもありません。アップグレードの資料[[3]](#ch24-ref-3)の手順には、役割の追加で Adprep が自動的に実行されるように読める記述がありますが、Adprep が実行されたかどうかは、`debug\adprep` のログやスキーマの `objectVersion` で確かめます。

forestprep は、新しい Windows Server のバージョンごとにフォレストで 1回、domainprep は、そのバージョンの DC を置く各ドメインで 1回実行します[[3]](#ch24-ref-3)。すでにそのバージョンの準備が終わっているフォレストやドメインで、DC ごとに繰り返す必要はありません。Adprep と昇格は、それぞれ特定の操作マスターに接続できなければ進みません[[3]](#ch24-ref-3)。forestprep はスキーママスターに、domainprep はインフラストラクチャマスターに接続できる必要があります。ドメインを追加・削除するにはドメイン名前付けマスターが、どの DC の昇格にも [RID マスター](../GLOSSARY.md#term-rid-master)が必要です。初めての RODC を既存のフォレストに入れるときは、各アプリケーションディレクトリパーティションのインフラストラクチャマスターにも接続できなければなりません[[3]](#ch24-ref-3)。これは、`adprep /rodcprep` が、RODC にアプリケーションパーティションを複製できるように、各パーティションのインフラストラクチャマスターに接続して権限を更新するためです[[21]](#ch24-ref-21)（[2.4.5節](#ch24-permissions-and-adprep-c58c241)）。3つの準備に必要な権限と接続先の操作マスターを[図24-5](#figure-24-installation-promotion-06)に示します。

<a id="figure-24-installation-promotion-06" name="figure-24-installation-promotion-06"></a>

![図24-5 Adprep の3つの準備と接続する操作マスター](../images/24-installation-promotion-06.png)

**図24-5**　Adprep の3つの準備と接続する操作マスター

[図24-5](#figure-24-installation-promotion-06)のように、forestprep と rodcprep はフォレストで 1回、domainprep は各ドメインで 1回実行し、それぞれ必要な管理者グループのメンバーシップと接続先の操作マスターが異なります。forestprep はスキーママスター、domainprep は対象ドメインのインフラストラクチャマスター、rodcprep は各アプリケーションパーティションのインフラストラクチャマスターへ接続できなければ進みません。

Adprep はスキーマと権限を書き換え、その変更はフォレスト全体に複製されるので、ローカルのファイルを入れ替える作業とは影響の範囲がまったく違います。Adprep は、必要なときだけ使う管理用の資格情報と承認された実行端末で実行し、事前にバックアップを取ってください。実行の後は、変更がすべての DC に複製されたことを確かめてください。エラーを無視して次の作業に進んだり、準備が済んだことを示す属性を手で書き換えて検査を通したりすると、スキーマや権限が中途半端な状態のまま新しい DC が加わり、原因を特定しにくい障害につながります。

<a id="ch24-permissions-and-adprep-27561d6" name="ch24-permissions-and-adprep-27561d6"></a>

#### 2.4.3 フォレストの準備（forestprep）

新しいバージョンの OS の DC を既存のフォレストに初めて入れるときのフォレストの準備（forestprep）は、そのバージョンに必要なスキーマを拡張し、フォレスト全体で共通の定義を更新します。スキーママスターに接続でき、Schema Admins、Enterprise Admins、Domain Admins のメンバーシップを持っている必要があります[[3]](#ch24-ref-3)。変更はスキーママスターに書き込まれ、複製でフォレストのすべての DC に届きます。各 DC にファイルをコピーする作業ではありません。Windows Server 2025 のスキーマの更新は Sch89〜Sch91 で、適用するとスキーマの `objectVersion` は 91 になります（[第2章](02-schema.md#ch02-versions)）。

新しいフォレストを作る場合は、更新すべき既存のスキーマがないので、その OS のバージョンの既定の定義からフォレストを作ります（[2.5.1節](#ch24-directory-and-replicas-add4cf9)）。既存のフォレストへの DC の追加では昇格の中で自動的に、既存の DC のインプレースアップグレードでは事前に手動で Adprep を実行します（[2.4.2節](#ch24-permissions-and-adprep-433625e)）。このように、3つの場合で、Adprep を実行する時期と方法が違います。

<a id="ch24-permissions-and-adprep-e0630ea" name="ch24-permissions-and-adprep-e0630ea"></a>

#### 2.4.4 ドメインの準備（domainprep）

ドメインの準備（domainprep）は、新しいバージョンの DC を置くドメインの権限や構成を更新します。フォレストの準備が済んでいても、ドメインの準備はドメインごとに必要なので、別のドメインの準備が済んでいるとは限りません。domainprep には、そのドメインのインフラストラクチャマスターへの接続と、Domain Admins のメンバーシップが必要です[[3]](#ch24-ref-3)。

forestprep が一度成功しても、すべてのドメインで DC を追加できる前提がそろったことにはなりません。DC を追加するドメインごとに、ドメインの準備の状態、スキーマのバージョン、操作マスターの所有者、準備の変更が複製されたこと、実際の昇格の前提の検査の結果を合わせて確かめます。

<a id="ch24-permissions-and-adprep-c58c241" name="ch24-permissions-and-adprep-c58c241"></a>

#### 2.4.5 RODC の準備（rodcprep）

フォレストに初めて RODC を入れるときは、RODC の準備（`adprep /rodcprep`）が必要になります。rodcprep は、DNS 用の NC などのアプリケーションディレクトリパーティションを RODC に複製できるように、それらのパーティションの権限を更新します。そのために、各ドメインとアプリケーションパーティションのインフラストラクチャマスターに接続し、実行には Enterprise Admins のメンバーシップが必要です[[3]](#ch24-ref-3)[[21]](#ch24-ref-21)。自分のドメインのドメイン NC の準備だけでは足りません。rodcprep はフォレストで 1回実行すればよく、インフラストラクチャマスターに接続できずに失敗した場合は、いつでも実行し直せます[[21]](#ch24-ref-21)。

ステージ済みでない RODC をドメインで初めて昇格すると、rodcprep は自動的に実行されます[[11]](#ch24-ref-11)。一方、RODC のアカウントを事前に作るステージ済みの展開は、この自動の準備を行いません。ステージ済みの RODC を使うなら、先にステージ済みでない RODC を 1台展開して自動の rodcprep を実行させるか、`adprep /rodcprep` を手動で実行しておく必要があります。そうしないと、RODC をインストールできないというエラーになります[[12]](#ch24-ref-12)。

実機で確かめる：[4.4.2 子ドメインの DomainUpdates とフォレストの ForestUpdates の ActiveDirectoryUpdate リビジョンを確認する](#ch24-observe-child-adprep-revisions)

さらに詳しく：[3.1 構成の入力と資格情報](#ch24-deployment-inputs)、[3.3 バージョンによる違いと歴史的背景](#ch24-version-differences)

<a id="ch24-directory-and-replicas" name="ch24-directory-and-replicas"></a>

### 2.5 ディレクトリの作成とレプリカの取得

入力が受け付けられると、昇格の本処理が始まります。最初に整うのはディレクトリで、新しいフォレストやドメインでは NC を新しく作り、既存のドメインへの追加では既存の DC から複製で受け取ります。本節の小節は、昇格形態と初期データ取得の方法に沿って、次の 4つのまとまりに分かれます。

- 新しいフォレストの作成（[2.5.1節](#ch24-directory-and-replicas-add4cf9)〜[2.5.3節](#ch24-directory-and-replicas-9699ef2)）
- 既存のフォレストへの新しい子ドメインと別ツリーの追加（[2.5.4節](#ch24-directory-and-replicas-899913f)〜[2.5.9節](#ch24-directory-and-replicas-18a2e94)）
- 既存のドメインへの追加 DC の初期複製（[2.5.10節](#ch24-directory-and-replicas-3b22f29)〜[2.5.14節](#ch24-directory-and-replicas-6909462)）
- IFM による初期データの取得と Windows Server 2025 のデータベース形式（[2.5.15節](#ch24-directory-and-replicas-0ed7e51)〜[2.5.19節](#ch24-directory-and-replicas-3a2a428)）

<a id="ch24-directory-and-replicas-add4cf9" name="ch24-directory-and-replicas-add4cf9"></a>

#### 2.5.1 新しいフォレストの最初の DC

新しいフォレストの最初の DC は、複製でデータを受け取る相手がいないので、ディレクトリの中身を自分で作ります。スキーマ NC には既定のクラスと属性の定義を、構成 NC にはサイト、サービス、Partitions などのコンテナーを、ドメイン NC には既定のアカウント、グループ、コンテナーを作ります。あわせて、ドメインの SID、最初の管理者アカウント、Kerberos のチケットを暗号化する krbtgt アカウント、SYSVOL の既定の[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）も用意します。LDAP で問い合わせられるサーバーが 1台増えるのとは違い、フォレストという新しいディレクトリの全体がここで作られます。

<a id="ch24-directory-and-replicas-8f8d60e" name="ch24-directory-and-replicas-8f8d60e"></a>

#### 2.5.2 スキーマと構成の起点

フォレストの最初の DC には、アカウントや構成を複製で受け取る相手がいません。そのため、既定のクラス、属性、コンテナーの構造、権限を備えたディレクトリを作ります。

スキーマ NC にはオブジェクトの種類と属性の定義が、構成 NC にはサイト、サービス、Partitions などのフォレスト全体で共有する情報が、ドメイン NC にはそのドメインのユーザー、グループ、コンピューター、ポリシーなどが入ります。スキーマ NC の DN（`CN=Schema,CN=Configuration,…`）は構成 NC の下にあるように見えますが、格納と複製の単位としては構成 NC とは別の NC です（[第1章 2.2節](01-domains-forests.md#ch01-partitions)）。DN の階層と複製の単位が一致しないので、DN の形だけを見てどの NC に属するかを判断しないようにします。

最初の DC は、フォレストとドメインの 5つの操作マスターをすべて持ちます[[20]](#ch24-ref-20)。その後に DC を追加しても、役割は自動的には移らず、最初の DC に残ります。2台目以降を追加した後に、運用の要件に合わせて役割の配置を見直す場合は、役割の転送と、転送の後の所有者の確認を、DC の追加とは別の変更として計画します（[第14章 2.8節](14-operations-masters.md#ch14-transfer-seizure)）。

<a id="ch24-directory-and-replicas-9699ef2" name="ch24-directory-and-replicas-9699ef2"></a>

#### 2.5.3 既定のアカウント、グループ、GPO

新しいドメインには、Administrator などの既定のアカウント、Domain Admins などの既定のグループ、ユーザーとコンピューターを置く既定のコンテナー（`CN=Users`、`CN=Computers`）、DC を置く Domain Controllers OU、既定の GPO が作られます。既定のコンテナーやグループは管理の出発点にすぎず、組織に合わせた OU の構造、管理の委任、最小権限の設計は、導入の後に別に行います（[第41章 2.1節](41-administrative-delegation.md#ch41-delegation-scope)）。

新しいドメインには、2つの既定の GPO が作られます。Default Domain Policy はドメインにリンクされ、パスワードやアカウントロックアウトなどのドメインのアカウントのポリシーを決めます。Default Domain Controllers Policy は Domain Controllers OU にリンクされ、DC に適用する監査やユーザー権利の割り当てなどを決めます。DC のコンピューターオブジェクトを Domain Controllers OU の外へ移動するとこのポリシーが適用されなくなるため、移動しないでください。

実機で確かめる：[4.4.3 既定のコンテナーと既定 GPO のリンク先を確認する](#ch24-observe-default-containers-gpo)

<a id="ch24-directory-and-replicas-899913f" name="ch24-directory-and-replicas-899913f"></a>

#### 2.5.4 新しい子ドメイン

新しい子ドメインを作成する昇格の流れは、[図24-6](#figure-24-installation-promotion-08)のとおりです。

<a id="figure-24-installation-promotion-08" name="figure-24-installation-promotion-08"></a>

![図24-6 子ドメインを作る昇格の流れ](../images/24-installation-promotion-08.png)

**図24-6**　子ドメインを作る昇格の流れ

[図24-6](#figure-24-installation-promotion-08)に示した流れでは、子ドメインの最初の DC がまず [DC ロケーター](../GLOSSARY.md#term-dc-locator)で親ドメインの DC を見つけ、Enterprise Admins の権限で認証します。続いて、フォレスト全体で共有するスキーマと構成を親側から複製で受け取りますが、親のドメイン NC は受け取りません。そのうえで独自のドメイン SID とドメインの 3つの操作マスターを持つ新しいドメイン NC を作成し、親ドメインとの双方向の推移的な信頼および構成 NC の crossRef を登録します。

<a id="ch24-directory-and-replicas-f3eb5de" name="ch24-directory-and-replicas-f3eb5de"></a>

#### 2.5.5 親ドメインの発見と認証

子ドメインを作る昇格は、まず親ドメインが存在し、そのフォレストに新しいドメインを作る権限（Enterprise Admins）があることを確かめます[[3]](#ch24-ref-3)。入力された親ドメインの DNS 名から、DC ロケーターで親ドメインの DC を見つけ、資格情報で認証し、フォレストの構成とスキーマを読み取ります。親ドメインの名前の DNS ゾーンがあるだけでは、AD の親ドメインがあることにはなりません。DNS のゾーンは AD とは別に作れるからです。

新しいドメインの名前は、DNS の名前として重複しないだけでなく、NetBIOS 名も含めて、フォレストのほかのドメインや信頼している相手の名前と衝突してはなりません。新しい DNS のラベルが使われていなくても、NetBIOS 名が既存のドメインと同じになることがあります。NetBIOS 名は 15文字までで、DNS 名の先頭のラベルと同じである必要はありません[[7]](#ch24-ref-7)。PowerShell で `-NewDomainNetBIOSName` を指定しなければ DNS 名の先頭のラベルから自動的に作られますが、先頭のラベルが 16文字以上ならこの自動生成はできず、昇格が失敗します。ウィザードは、切り詰めた候補を示します[[22]](#ch24-ref-22)。そのため、NetBIOS 名は別に決めて、重複しないことを確かめてください。

<a id="ch24-directory-and-replicas-577699b" name="ch24-directory-and-replicas-577699b"></a>

#### 2.5.6 共有するスキーマと構成、新しく作るドメイン NC

新しい子ドメインの最初の DC は、フォレストの既存のスキーマと構成を複製で受け取ります。しかし、親ドメインのドメイン NC は受け取りません。親ドメインのユーザーが子ドメインのセキュリティプリンシパルになるわけではなく、子ドメインには新しいドメイン NC が作られ、その中に子ドメインの既定のアカウント、グループ、ポリシーが作られます（[2.5.1節](#ch24-directory-and-replicas-add4cf9)）。

同じフォレストなのでスキーマと構成は共有しますが、子ドメインは独自のドメイン SID を持ち、独自のドメインの管理者と、プライマリドメインコントローラー（PDC）エミュレーター、RID マスター、インフラストラクチャマスターの 3つの操作マスターを持ちます。親ドメインの中で OU を分けた場合とは、主体が属するドメイン、ドメイン NC が複製される範囲、パスワードなどのポリシーの範囲が違います。

<a id="ch24-directory-and-replicas-2c7065b" name="ch24-directory-and-replicas-2c7065b"></a>

#### 2.5.7 信頼と crossRef

子ドメインを作ると、親ドメインとの間に双方向の推移的な信頼が自動的に作られ、フォレストの中で認証できる経路になります（[第29章 2.4節](29-trusts.md#ch29-trust-types-and-transitivity)）。信頼の情報は、それぞれのドメインの信頼オブジェクトに保持されます。一方、新しいドメインのドメイン NC が存在することは、構成 NC の Partitions コンテナーにある crossRef オブジェクトとして記録されます。信頼オブジェクトは認証の関係を、crossRef は NC が存在することとその DNS 名を表す、別々の情報です。

crossRef は構成 NC にあるので、フォレストのすべての DC に複製されます。これにより、ほかのドメインの DC も新しいドメインの NC があることを知り、そのドメインのオブジェクトを問い合わせたクライアントに LDAP の紹介（リフェラル）を返せるようになります。新しいドメインの DNS の登録、DC ロケーターのレコード、信頼、構成 NC の複製は、互いに関係しますが別々に収束します。DNS に新しいドメインの委任があるだけでは、フォレストのすべての DC がそのドメインを知っているとは限りません。

実機で確かめる：[4.4.4 子ドメインのドメイン SID・操作マスター3役割および親ドメインとのフォレスト内信頼を確認する](#ch24-observe-child-domain-sid-trust-fsmo)

<a id="ch24-directory-and-replicas-92d933f" name="ch24-directory-and-replicas-92d933f"></a>

#### 2.5.8 時刻と操作マスター

新しいドメインの DC の時刻が既存のフォレストと合っていることは、Kerberos の認証と、それを使う DC 間の複製の認証の前提です。昇格の時点で時刻が合っていても、時計は時間とともにずれるので、導入の後も [Windows Time](../GLOSSARY.md#term-w32time) の階層で同期し続ける必要があります。ドメインの階層では、子ドメインの [PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)は、自分のドメインの信頼できる時刻源か、親ドメインの DC から時刻を得ます（[第7章 2.4節](07-windows-time.md#ch07-domain-hierarchy)）。

フォレストに 1つずつのスキーママスターとドメイン名前付けマスターは既存のドメインの DC に残り、新しいドメインの最初の DC が持つのは、そのドメインの 3つの役割だけです[[20]](#ch24-ref-20)。ドメインが増えると操作マスターの数も増えて見えますが、すべての DC がすべての役割を持つわけではありません。それぞれの役割が対象とする範囲（フォレスト全体か、そのドメインだけか）と、どの DC がどの処理を受け付けるかを整理してください。

<a id="ch24-directory-and-replicas-18a2e94" name="ch24-directory-and-replicas-18a2e94"></a>

#### 2.5.9 別ツリーのルートドメイン

別ツリーのルートドメインを加えると、既存のドメインの DNS 名の下にない新しいドメインが、同じフォレストに加わります（`ad.example.com` のフォレストに `fabrikam.com` を加えるなど）。フォレストルートのスキーマと構成、フォレストとしての識別と運用の境界は既存のものを共有し、新しいドメインの DNS 名とドメイン NC だけを新しく作ります。DNS の名前空間が別でも、別のフォレストになるわけではありません。

新しいツリーのルートドメインとフォレストルートドメインの間には双方向の推移的な信頼が作られ、フォレストの中の認証の経路になります（[第29章 2.4節](29-trusts.md#ch29-trust-types-and-transitivity)）。昇格には Enterprise Admins の権限とドメイン名前付けマスターへの接続が必要で[[3]](#ch24-ref-3)、スキーマと構成の複製、2つの名前空間の間の DNS の相互の解決も整っていなければなりません。新しいドメインの DC は、自分のドメインの DNS 名だけでなく、フォレストルートドメインの DNS 名の下にある GC のレコードや、複製に使う GUID の CNAME レコード（`_msdcs.<フォレスト ルート ドメイン名>` の下）も解決できる必要があります。

新しいドメインの PDC エミュレーター、RID マスター、インフラストラクチャマスターは、そのドメインの最初の DC が持ちます[[20]](#ch24-ref-20)。一方、スキーマの変更とドメインの追加・削除を行う役割は、フォレスト全体で 1つのままです。新しいツリーを作っても、スキーマを別に管理できるようになるわけではなく、侵害を閉じ込める境界ができるわけでもありません。

別の名前空間を持つドメインは、事業の買収や再編を名前の上で表すのに使えます。しかし、フォレストを共有する以上、スキーマや構成の変更、フォレスト全体の管理者（Enterprise Admins など）の権限は、新しいドメインにも及びます。互いに独立したセキュリティや管理の境界が必要なら、ドメインの追加だけで満たせるかを先に判断し、満たせなければ別のフォレストを作って信頼で結ぶ方法を検討します（[第1章 2.10節](01-domains-forests.md#ch01-administration-boundaries)、[第29章 2.1節](29-trusts.md#ch29-trust-purpose)）。

<a id="ch24-directory-and-replicas-3b22f29" name="ch24-directory-and-replicas-3b22f29"></a>

#### 2.5.10 既存のドメインへの追加 DC

既存のドメインに追加する DC は、既存の DC からスキーマ、構成、ドメインの各パーティションを複製で受け取ります。昇格中に `-CriticalReplicationOnly:$true` を指定した場合は、再起動の前に重要なシステムオブジェクト（critical replication）だけを複製し、残りの通常オブジェクトは再起動後にバックグラウンドで複製します。既定の `$false` でも重要な複製が先行する点は同じです。この段階でネットワーク障害が起きると、昇格処理は無期限に再試行を続け、`dcpromo.log` に複製エラーを繰り返し記録するため、進捗が止まって見えるときは `dcpromo.log` を確認してください[[29]](#ch24-ref-29)。GC にする場合は、ほかのドメインのパーティションの部分レプリカも受け取ります（[第15章 2.2節](15-global-catalog.md#ch15-replicas-and-pas)）。DNS サーバーを兼ねる場合は、ゾーンを格納する DNS 用のアプリケーションパーティション（DomainDnsZones、ForestDnsZones）のレプリカも受け取ります。GC が持つのはドメインのパーティションの部分レプリカで、アプリケーションパーティションは含まれないので、GC であっても DNS のゾーンを持っているとは限りません。

初期複製は、新しい DC がどのパーティションを持つか、どの DC から受け取るか、どこまで受け取ったかが決まる段階です。ディレクトリのデータが届いても、SYSVOL の初期同期が終わっていなければ、その DC はまだグループポリシーのファイルを配れません。AD のオブジェクトの複製と、旧ファイル複製サービス（[FRS](../GLOSSARY.md#term-frs)）の後継である DFSR による SYSVOL のファイル複製は別の仕組みで、別々に進むからです（[第13章 2.6節](13-sysvol-dfsr.md#ch13-initial-sync-recovery)）。追加の DC が既存の DC から受け取るデータの種類は、[図24-7](#figure-24-installation-promotion-09)のとおりです。

<a id="figure-24-installation-promotion-09" name="figure-24-installation-promotion-09"></a>

![図24-7 追加の DC が既存の DC から受け取るもの](../images/24-installation-promotion-09.png)

**図24-7**　追加の DC が既存の DC から受け取るもの

[図24-7](#figure-24-installation-promotion-09)から分かるとおり、追加の DC は既存の DC の rootDSE から各 NC の名前を取得し、まず属性定義を含むスキーマ NC を受け取ったうえで、構成 NC とドメイン NC を複製します。GC や DNS サーバーを兼ねる場合は該当するパーティションも取得し、新しいセキュリティ主体を作成するための RID プールを RID マスターから割り当てられます。一方で、SYSVOL の初期同期はディレクトリ複製とは別に DFSR で進みます。

<a id="ch24-directory-and-replicas-25ca8a3" name="ch24-directory-and-replicas-25ca8a3"></a>

#### 2.5.11 DC としての識別

追加の DC は、既存のドメインのセキュリティプリンシパルを複製で受け取り、既存の DC と同じアカウントで認証できるようになります。そのために、昇格の処理は、対象のサーバーのコンピューターアカウントを DC のものとして Domain Controllers OU に置き、サイトの下に Server と NTDS Settings を作り、DC としての SPN を登録し、複製の識別子を割り当てます。新しい DC は別の DSA として自分のレプリカを持ちます。

DC のコンピューターオブジェクト、Server オブジェクト、NTDS Settings の 3つは、それぞれアカウント、物理的な配置（サイト）、複製に参加する DSA を表し、組になって 1台の DC を表します。NTDS Settings の [objectGUID](../GLOSSARY.md#term-object-guid) や、データベースの複製上の識別子である [Invocation ID](../GLOSSARY.md#term-invocation-id) は、DC ごとに固有の値です。これらの識別子は、サポートされた昇格や復元の処理の中で作られるもので、ほかの DC の値を複製して流用するものではありません。

障害で失った DC を同じ名前で作り直す場合は、以前のコンピューターアカウント、NTDS Settings、DNS のレコード、SPN が残っていないかを確かめます。残っていれば、メタデータのクリーンアップで整理してから昇格するか、構成ウィザードの「Reinstall this domain controller」を選び、残っているアカウントとメタデータを使って DC を作り直します。後者は、メタデータをクリーンアップした後には選べません[[12]](#ch24-ref-12)。古い DSA の GUID を新しいデータベースに当てはめて同じレプリカとして扱わせることは、サポートされた再昇格や復元の代わりにはなりません。

実機で確かめる：[4.5.1 DC 固有の識別子と SPN・DSA GUID CNAME の対応を確認する](#ch24-observe-dc-identifiers)

<a id="ch24-directory-and-replicas-48da980" name="ch24-directory-and-replicas-48da980"></a>

#### 2.5.12 rootDSE と NC の取得

rootDSE は、LDAP サーバーが自分について公開する特別なエントリで、その DC が持つ NC の名前などを返します（[第1章 2.5節](01-domains-forests.md#ch01-search-and-referrals)）。追加の DC は、既存の DC の rootDSE の `schemaNamingContext`、`configurationNamingContext`、`defaultNamingContext` などから、スキーマ、構成、ドメインの各 NC の DN を知り、それを使って初期データを受け取ります。ホスト名のサフィックスから NC の名前を推測するのではなく、フォレストとドメインの実際の構成を既存の DC から読む仕組みです。

初期複製では、スキーマが最初に必要になります。オブジェクトの種類と属性の定義がなければ、受け取ったオブジェクトの属性の意味がわからず、正しく格納できないからです。構成 NC は、サイト、Server と NTDS Settings、Partitions など、複製の相手と範囲を決める情報を持ちます。ドメイン NC には、実際のユーザー、グループ、コンピューターと、それらの権限が入っています。3つの NC は同じ [`ntds.dit`](../GLOSSARY.md#term-ntds-dit) のファイルに格納されますが、何のために受け取り、どの範囲で複製されるかはそれぞれ違います。

<a id="ch24-directory-and-replicas-7be0091" name="ch24-directory-and-replicas-7be0091"></a>

#### 2.5.13 RID の範囲と新しい主体の作成

新しい DC がユーザーやグループなどの[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)を作るには、SID の末尾に使う RID の範囲を、RID マスターから受け取っておく必要があります（[第14章 2.4節](14-operations-masters.md#ch14-rid-master)）。どの DC の昇格にも RID マスターへの接続が求められるのは[[3]](#ch24-ref-3)、このためです。レプリカとして既存の主体を読めることと、新しい主体を作れることは別の能力なので、新しい DC でアカウントの検索が成功しても、その DC で新しいアカウントを作れるとは限りません。昇格の時点では、前提の検査結果とあわせて RID マスターを含む必要な操作マスターがオンラインで到達可能であることを確かめます。

実機で確かめる：[4.5.2 DC ごとの RID Set と RidManager テストを確認する](#ch24-observe-rid-set)

<a id="ch24-directory-and-replicas-6909462" name="ch24-directory-and-replicas-6909462"></a>

#### 2.5.14 GC と DNS のための追加のレプリカ

追加の DC を GC にすると、自分のドメインの完全なレプリカに加えて、フォレストのほかのドメインの部分レプリカも持ちます。DNS サーバーを兼ねると、ゾーンを格納する DomainDnsZones や ForestDnsZones などのアプリケーション NC のレプリカも持ちます。この 2つは別の機能で、GC の役割にはアプリケーション NC のレプリカは含まれないので、GC だからすべての DNS ゾーンを持っているということにはなりません（[2.5.10節](#ch24-directory-and-replicas-3b22f29)）。

実機で確かめる：[4.5.3 DC が持つ Master NC 一覧と GC 部分レプリカに DNS アプリケーション NC が含まれないことを確認する](#ch24-observe-gc-excludes-dns-appnc)

そのため、すべての NC の初期同期、GC として使えること、DNS のゾーンの読み込み、SYSVOL の準備は、別々に確かめます。データの量が多い環境では、GC と DNS を兼ねるかどうかで、初期複製で受け取るデータの量、メモリーの使用量、バックアップの大きさが変わります。

<a id="ch24-directory-and-replicas-0ed7e51" name="ch24-directory-and-replicas-0ed7e51"></a>

#### 2.5.15 IFM による初期データの取得

IFM は、既存の DC で作ったメディア（データベースの写しなど）を新しい DC の初期データとして使い、初期複製でネットワークを流れるデータの量を減らす方法です。ネットワークに接続しなくても昇格できるようにする方法ではありません。メディアを作った後に追加・変更・削除されたオブジェクトは、既存の DC からネットワークで複製する必要があります[[14]](#ch24-ref-14)。昇格の処理そのものも、既存の DC に接続して行います。メディアは、新しい DC と同じ OS のバージョンの DC で作ったものでなければならず[[1]](#ch24-ref-1)[[11]](#ch24-ref-11)、古いメディアや形式の合わないメディアでは昇格できません。

IFM で昇格した DC は、メディア作成元の DC の [DNT](../GLOSSARY.md#term-dnt) カウンターをそのまま引き継ぎます[[27]](#ch24-ref-27)。**Distinguished Name Tag（DNT）**は、[Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）データベース内の行識別子で、1台の DC が生涯に作成・受信できるオブジェクトの総数は、`2^31 - 255`（`2,147,483,393` 件）が上限です。現在値は rootDSE の `approximateHighestInternalObjectID` で確認でき、上限まで使い切るとエラー `000020EF` / `data -1076` になります（[第3章 3.1.1節](03-data-store.md#ch03-tables-and-pages-29b958e)）。長年稼働して DNT が上限に近づいた DC を新しい DNT カウンターで作り直したい場合は、IFM ではなくネットワーク越しの通常昇格を使う必要があります[[27]](#ch24-ref-27)。

IFM を使った場合でも既存の DC との通信が必要になる範囲は、[図24-8](#figure-24-installation-promotion-02)のとおりです。

<a id="figure-24-installation-promotion-02" name="figure-24-installation-promotion-02"></a>

![図24-8 IFM を使っても残るネットワークへの依存](../images/24-installation-promotion-02.png)

**図24-8**　IFM を使っても残るネットワークへの依存

[図24-8](#figure-24-installation-promotion-02)のとおり、IFM では既存の DC で作成したメディアを新しい DC へ持ち込んで初期データを読み込みますが、それでも既存の DC とのネットワーク通信は欠かせません。メディアで削減できるのは初期データの転送量だけであり、メディア作成後に発生した差分の取得や、昇格時の認証、構成の確認はネットワーク越しに既存の DC とやり取りします。既存の DC と通信せずに、最新のアカウント状態や複製の関係を成立させることはできません。

実機で確かめる：[4.8.1 IFM メディアの作成（ntdsutil の出力）](#ch24-screen-verify-20-05-a-section)、[4.8.2 ntdsutil の ifm サブメニューで RODC 用 IFM メディア作成コマンド構文を確認する](#ch24-observe-ntdsutil-ifm-rodc-syntax)

<a id="ch24-directory-and-replicas-799f6c0" name="ch24-directory-and-replicas-799f6c0"></a>

#### 2.5.16 メディアが持つものと持たないもの

IFM は、メディアを作った DC が持っていたディレクトリのデータを初期データとして使い、ネットワークで送るデータの量を減らします。新しい DC は、メディアのデータベースを読み込んだうえで、自分の DC としての識別子（NTDS Settings や Invocation ID など）と構成を新しく作ります。メディアを作った DC をそのまま写すわけではありません。

メディアが使えるかどうかは、作成元の DC の条件で決まります。IFM はドメインの最初の DC には使えず[[1]](#ch24-ref-1)、メディアは同じドメインの DC で、新しい DC と同じ OS のバージョンで作ったものでなければなりません[[1]](#ch24-ref-1)[[14]](#ch24-ref-14)。新しい DC を GC にするならメディアも GC で、DNS サーバーにするならメディアも DNS サーバーを兼ねる DC で作る必要があり、書き込み可能な DC 用のメディアは書き込み可能な DC で作ります[[14]](#ch24-ref-14)。RODC 用のメディアは書き込み可能な DC 用のものとは別の種類で、キャッシュされた秘密を取り除いてあります[[14]](#ch24-ref-14)。RODC 用のメディアは書き込み可能な DC で作成します。RODC でも作成できますが、元の RODC が複製していないという誤った警告が出るためです[[12]](#ch24-ref-12)。種類を取り違えても、ウィザードのメディアの検証（Verify）では検出されず、昇格の途中で失敗します[[9]](#ch24-ref-9)。IFM メディアと新しい DC の間でそろえるべき条件は、[図24-9](#figure-24-installation-promotion-10)のとおりです。

<a id="figure-24-installation-promotion-10" name="figure-24-installation-promotion-10"></a>

![図24-9 IFM のメディアと新しい DC でそろえる条件](../images/24-installation-promotion-10.png)

**図24-9**　IFM のメディアと新しい DC でそろえる条件

[図24-9](#figure-24-installation-promotion-10)のように、書き込み可能な DC 用と RODC 用のメディアは別種であり、取り違えても事前の検証では見つからず昇格の途中で失敗します。なお、IFM はドメインの最初の DC の作成には使えません。

<a id="ch24-directory-and-replicas-568ec98" name="ch24-directory-and-replicas-568ec98"></a>

#### 2.5.17 通信を減らす効果と限界

データの量が多いドメインや、帯域の狭い WAN の先の拠点では、メディアを安全に拠点へ運ぶことで、最初の大量の転送を減らせます[[14]](#ch24-ref-14)。一方、LAN で既存の DC に高速に接続できる場合は、メディアの作成、運搬、保護、古くならないうちに使うための管理の手間のほうが大きく、ネットワークで複製するほうが簡単なこともあります。IFM は、すべての追加の DC に勧められる方法ではありません。

メディアを作ってから使うまでの間隔が長いほど、ネットワークで追いつくべき変更が増えます。この間隔は、削除されたオブジェクトを保持する期間（[第11章 2.7節](11-replication-model.md#ch11-deletion)）より短くしてください。

<a id="ch24-directory-and-replicas-6e40fcd" name="ch24-directory-and-replicas-6e40fcd"></a>

#### 2.5.18 メディアの保護

書き込み可能な DC 用の IFM のメディアやバックアップには、アカウントのパスワードから作られたハッシュや鍵が入っています[[15]](#ch24-ref-15)（[4.8.1節](#ch24-screen-verify-20-05-a-section)）。運ぶときの媒体、保管場所、アクセス許可、暗号化とその鍵の管理、使い終わった後の削除の方法を、あらかじめ決めてください。RODC 用のメディアは秘密を取り除いてありますが[[14]](#ch24-ref-14)、ドメインのそれ以外のデータは含んでいるので、RODC 用だからといって誰でも読める共有フォルダーに置いてよいわけではありません。

<a id="ch24-directory-and-replicas-3a2a428" name="ch24-directory-and-replicas-3a2a428"></a>

#### 2.5.19 Windows Server 2025 のデータベースの形式

Windows Server 2025 の DC は、昇格の方法で DB が 8KB 形式か 32KB 対応の形式かが決まり（[第4章 2.2節](04-database-32k-pages.md#ch04-database-states)）、バックアップもその DC の DB の形式のものになります[[5]](#ch24-ref-5)。[32KB ページ](../GLOSSARY.md#term-32kb-pages)の任意機能を有効にした後は 32KB 形式のバックアップだけが復元に使えるので[[5]](#ch24-ref-5)、使うメディアとバックアップの形式を確かめます。

データベースが 32KB に対応していることと、32KB ページの任意機能を有効にすることも別です。有効にするには、すべての DC が 2025 で 32KB に対応したデータベースを持ち、機能レベルが 2025 であることが条件で、有効にするとフォレスト全体に及び、元に戻せません[[5]](#ch24-ref-5)。そのため、新しい DC を導入する計画の段階で、各 DC のデータベースがどちらの形式かを記録しておくと、後でフォレスト全体で有効にできるかを判断しやすいです。インプレースアップグレードした 8KB の DC が 1台でも残っていれば、この条件は満たされません。

実機で確かめる：[4.8 IFM メディアの作成と RODC 用 IFM 構文を確認する](#ch24-observe-directory-and-replicas)

さらに詳しく：[3.1.3 データベース、ログ、SYSVOL の保存先](#ch24-deployment-inputs-7234ae1)、[3.5 設定値・既定値・上限の一覧](#ch24-reference-values)

<a id="ch24-dns-delegation" name="ch24-dns-delegation"></a>

### 2.6 DNS の構成と委任

ディレクトリの準備と並んで、昇格は DC を DNS に登録し、DNS サーバーを兼ねる場合はゾーンも構成します。クライアントもほかの DC も DNS で DC を見つけるので、この段階で誤ると、昇格の後に DC が見つからない、近い DC として選ばれない、といった問題が起きます。

<a id="ch24-dns-delegation-37faa26" name="ch24-dns-delegation-37faa26"></a>

#### 2.6.1 DNS サーバーを兼ねる DC で作られるもの

最初の DC に DNS サーバーを同時に入れる場合は、AD の名前空間の権威ゾーン、そのゾーンを格納する DNS 用のアプリケーション NC（DomainDnsZones と ForestDnsZones）、DC ロケーターのためのレコード、必要なら親ゾーンからの委任が作られます。DNS サーバーの役割が入ったことと、ゾーンを AD 統合で持ち、実際に問い合わせに答えられることは別の状態なので、昇格の後に名前解決を試して確かめます。なお、新しいフォレストの最初の DC で自分のための DNS ゾーンを作ると、DNS の構成についての警告（`ERROR_TIMEOUT`）が必ず出ます。これは既存の DNS サーバーを使うつもりだった場合に備えた意図的な警告で、無視して構いません[[9]](#ch24-ref-9)。

<a id="ch24-dns-delegation-e529df4" name="ch24-dns-delegation-e529df4"></a>

#### 2.6.2 DNS の委任と警告

新しいフォレストの名前を、公開 DNS で管理している親ドメインの下に置く場合（`example.com` の下の `ad.example.com` など）は、社内のクライアントがその名前を解決する経路を設計します。親ゾーンに委任を作る権限がないと、昇格のときに DNS の委任を作れないという警告が出ます。社内の DNS サーバーが条件付きフォワーダーなどで AD のゾーンを解決できるなら、委任がなくても昇格は成功し、名前解決にも困りません。ただし、そうした経路が本当にあるかを確かめずに警告を無視すると、一部のクライアントだけが名前を解決できない、という問題が後から出ます。

DNS の委任の警告は、昇格の処理が親ゾーンを見つけられないか、親ゾーンが Windows の DNS サーバーにないため、新しい DNS サーバーへの委任を作れないことを知らせるものです。既存の DNS の基盤と統合するなら、ドメインの外からも名前を解決できるように、親ゾーンに手動で委任を作ります。この場合、昇格は成功のコード（3 または 4）で終わります[[9]](#ch24-ref-9)。

DNS の委任を構成しない場合は、`-CreateDnsDelegation:$false` を指定します[[9]](#ch24-ref-9)。ただし、前提条件の確認の警告は、この値でも表示されます。いずれにしても、警告を消しても名前解決の経路が整うわけではありません。社内のクライアント、社外のクライアント、信頼先のドメイン、別のサイトのクライアントが、SRV レコードとその先の A／AAAA レコードを解決できるかを試し、必要な委任について親ゾーンの管理者と調整します。

<a id="ch24-dns-delegation-fff3a4d" name="ch24-dns-delegation-fff3a4d"></a>

#### 2.6.3 昇格の後の DNS の確認

昇格の後の DNS では、SRV レコードが新しい DC を返すかだけでなく、そのホスト名の A／AAAA レコード、複製に使う GUID の CNAME レコード、サイト別の SRV レコード、GC や PDC の役割を示すレコードが正しく登録されているかを確かめます（[第5章 2.3節](05-dns-ad.md#ch05-dc-records)）。新しい DC を DNS サーバーとしてクライアントに配る場合は、その DNS サーバーが必要なゾーンを持ち、インターネットの名前や信頼先のドメインの名前も解決できなければなりません。なお、AD 統合 DNS を伴う新しいフォレストの最初の DC では、ネットワークアダプターの優先 DNS サーバーが自動的にループバック（`127.0.0.1`）へ設定されます[[30]](#ch24-ref-30)。2台目以降の DC を追加した後は、起動直後に自分自身だけを参照して、ほかの DC のレコードを見つけられない状態（アイランド化）を防ぐため、優先 DNS に別 DC、代替 DNS に自分自身（`127.0.0.1`）を指定するなどの組織の DNS 設計に合わせて構成を見直します（[第5章 2.2節](05-dns-ad.md#ch05-ad-zone-storage)）。

実機で確かめる：[4.5.4 昇格後の AD 統合 DNS ゾーンと PDC・DC SRV 登録を確認する](#ch24-observe-promo-dns)

さらに詳しく：[3.4 昇格と提供に使う通信](#ch24-promotion-prerequisites-24d84c0)、[第5章「DNS による Active Directory サポートの仕組み」](05-dns-ad.md#ch05-overview)

<a id="ch24-sysvol-and-services" name="ch24-sysvol-and-services"></a>

### 2.7 SYSVOL と DC のサービス

ディレクトリと DNS がそろっても、DC はまだグループポリシーのファイルを配れず、DC として働くサービスもすべてそろってはいません。SYSVOL の初期同期とサービスの準備は、ディレクトリの複製とは別に進み、昇格の最後の再起動の後まで続くことがあります。

<a id="ch24-sysvol-and-services-e23082d" name="ch24-sysvol-and-services-e23082d"></a>

#### 2.7.1 GPO の 2つの部分と SYSVOL

SYSVOL には、GPO のファイル側の情報（セキュリティ設定やスクリプトなど）やログオンスクリプトが置かれ、AD の中の GPO のオブジェクトと組になって働きます。新しい DC で AD の検索ができても、SYSVOL と NETLOGON の共有が正しく提供されていなければ、その DC からポリシーを読んだクライアントのグループポリシーの処理は失敗し得ます。そのため、昇格の後には、ディレクトリと SYSVOL の両方を確かめます。

GPO は、AD の中の groupPolicyContainer オブジェクトと、SYSVOL の中のファイルの 2つの部分でできています（[第42章 2.1節](42-core-group-policy.md#ch42-gp-purpose)）。AD の初期複製で groupPolicyContainer が届いても、同じ GPO のファイルの内容とバージョンが同時にそろう保証はありません。AD の複製と SYSVOL の DFSR の複製は別々に進むからです。新しい DC で GPO の一覧を読めても、クライアントがその DC から必要なファイルを読んでポリシーを適用できるとは限りません。GPO を構成する 2つの要素が別々の経路で複製される仕組みは、[図24-10](#figure-24-installation-promotion-11)のとおりです。

<a id="figure-24-installation-promotion-11" name="figure-24-installation-promotion-11"></a>

![図24-10 GPO のオブジェクトとファイルの複製](../images/24-installation-promotion-11.png)

**図24-10**　GPO のオブジェクトとファイルの複製

[図24-10](#figure-24-installation-promotion-11)のとおり、オブジェクトとファイルで複製経路が分かれているため、AD 側の `groupPolicyContainer` が先に届いても SYSVOL 側のファイル同期が終わるまで GPO のバージョンがそろいません。昇格後の確認では、ディレクトリの複製と DFSR の同期完了を別々に確かめます。

SYSVOL の中の `scripts` フォルダーは NETLOGON という名前で共有され、ログオンスクリプトなどに使われます。共有が見えていても、中のファイルが古い、足りない、アクセス許可が違う、といった状態では、スクリプトの実行に失敗します。そのため、ディレクトリの複製と DFSR の初期同期の両方の状態を確かめます。

実機で確かめる：[4.6.2 GPO の DSVersion・SysvolVersion と NETLOGON 共有の実体を確認する](#ch24-observe-gpo-netlogon)

<a id="ch24-sysvol-and-services-3a39bcb" name="ch24-sysvol-and-services-3a39bcb"></a>

#### 2.7.2 初期同期と SysVolReady

SYSVOL の初期同期が終わらない場合は、同期元に正常な DC があるか、DC 間で DFSR の RPC 通信に接続できるか、ディスクの空きやアクセス許可に問題がないか、DFSR の構成が正しいか、DFSR が何を待っている状態かを調べます。AD の複製をやり直したり、DNS のレコードを登録し直したりしても、ファイルの複製の問題は直りません。SYSVOL の複製は、AD の複製とは別の DFSR が行っているからです。

実機で確かめる：[4.6.4 別の DC の SysVolReady と dcdiag の結果の確認](#ch24-screen-verify-20-06-a-section)、[4.6.5 自分自身の SysVolReady と dcdiag の結果の確認](#ch24-screen-verify-20-06-b-section)、[4.6.6 メンバーサーバーから SYSVOL と NETLOGON の共有の確認](#ch24-screen-verify-20-06-c-section)、[4.6.1 SYSVOL 初期同期完了イベント（4602・4604）と DFSR 状態を確認する](#ch24-observe-sysvol-init-events)

<a id="ch24-sysvol-and-services-f9158d7" name="ch24-sysvol-and-services-f9158d7"></a>

#### 2.7.3 FRS から DFSR への移行

現在の SYSVOL の複製は DFSR で行います。FRS に対応する最後のバージョンは Windows Server 2016 です。FRS で SYSVOL を複製している古いドメインに Windows Server 2019 以降の DC を加えるには、先に DFSR へ移行しておく必要があります（[第13章 2.7節](13-sysvol-dfsr.md#ch13-frs-migration)）。新しい OS の DC を加えても、ドメインの FRS が自動的に DFSR に切り替わるわけではありません。移行はドメイン全体の状態を変える作業なので、DC の追加とは別の作業として計画します[[4]](#ch24-ref-4)。

Windows Server 2025 の DC を追加するには、ドメインの SYSVOL の複製が DFSR に移行済みであることが前提です。FRS のステージングデータベース、レプリカのオブジェクト、ログは、DFSR へ移行した後の SYSVOL の状態を表さないので、確認には使えません。機能レベルが条件を満たしていても DFSR に移行済みとは限らないため、`dfsrmig /getglobalstate` などで状態を別に確認します（第13章 2.7節）。

DFSR への移行は、ドメイン全体の状態を段階的に変える作業で、移行の最後の段階（状態 3）は元に戻せません（第13章 2.7節）。個々の DC の OS を新しくしただけで移行が終わるわけではありません。新しい DC を導入する前に、移行を終えてすべての DC で状態がそろっていることとバックアップを確かめ、導入した後は、その DC の初期同期と、実際に SYSVOL が共有されていることを確かめます。

<a id="ch24-sysvol-and-services-028a5cf" name="ch24-sysvol-and-services-028a5cf"></a>

#### 2.7.4 DC として働くサービス

DC では、役割の違う複数のサービスが動いています。Netlogon は DC ロケーターへの応答、DNS への DC としての登録、[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)を、KDC は Kerberos のチケットの発行を、W32Time は認証と複製に必要な時刻の同期を、DNS サーバーを兼ねる DC では DNS がサービスの所在の通知を、DFSR は SYSVOL のファイルを複製します。AD DS のサービス（NTDS）が動いていても、これらのどれかが止まれば、DC としての機能の一部が失われます。DC として働く主なサービスと担当領域を[図24-11](#figure-24-installation-promotion-17)に示します。

<a id="figure-24-installation-promotion-17" name="figure-24-installation-promotion-17"></a>

![図24-11 DC として働く主なサービス](../images/24-installation-promotion-17.png)

**図24-11**　DC として働く主なサービス

[図24-11](#figure-24-installation-promotion-17)が示すように、DC の機能は NTDS だけでなく Netlogon、KDC、W32Time、DFSR、[ADWS](../GLOSSARY.md#term-adws) を含む 6つのサービス（DNS サーバーを兼ねる DC では DNS も加わります）が役割を分担して成り立っています。たとえば NTDS が正常に稼働していても、時刻を同期する W32Time だけが停止すれば `dcdiag` の Services テストは失敗します。どれか 1つのサービスが止まるだけで、DC としての機能の一部が失われます。

DC の状態を調べるときは、サービスの名前、その役割、実際に待ち受けているポートを対応付けて見ます。クライアントが DC を見つけた後に使う LDAP と Kerberos、DC 間の複製の RPC、SYSVOL を読む SMB はそれぞれ別の経路です。管理に使う Active Directory Web Services（ADWS）や Windows Remote Management（WinRM）も別経路で動きます（[3.4節](#ch24-promotion-prerequisites-24d84c0)）。1つのプロセスが動いていることや、ping に応答することだけで、DC のすべての機能が提供できていると判断することはできません。

DC として働くための要素は、互いに依存しています。サービスの起動、DC ロケーターのための広告、DNS のレコード、Kerberos、複製、GC の準備は、どれかが欠けると全体が働きません。必要な初期同期が終わる前に広告が済んだとみなすと、クライアントが準備の終わっていない DC を使い、認証やポリシーの適用に失敗しても原因に気づきにくいです。確かめるべきなのは、DC としての役割が実際に提供できているかどうかです。

実機で確かめる：[4.6.7 正常時のサービスと dcdiag の Services テスト](#ch24-screen-verify-20-10-a-section)

<a id="ch24-sysvol-and-services-1e5a79b" name="ch24-sysvol-and-services-1e5a79b"></a>

#### 2.7.5 DC になった後のローカルの状態とファイルの保護

DC に昇格すると、サーバーのアカウントの管理のしかたが変わります。メンバーサーバーのときに使っていたセキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）のローカルユーザーアカウントは通常の運用では使われなくなり、サインインにはドメインのアカウントを使います。DSRM で回復するときに使うローカル管理者のパスワードは、通常の運用とは分けて管理します（[3.1.4節](#ch24-deployment-inputs-ce036af)）。旧 OS からの SAM の移行や、互換性のためのアクセス許可（`Pre-Windows 2000 Compatible Access` への追加など）は、現在の既定の保護を緩める理由になりません（[3.3.4節](#ch24-version-differences-d4e2dab)）。

AD のデータベース、ログ、SYSVOL のファイルに付けるローカルのアクセス許可は、ディレクトリのオブジェクトの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）とは別の保護です。LDAP で属性を読める利用者でも、データベースのファイルそのものにはアクセスできません。逆に、サーバーの管理者がデータベースのファイルやその写し（バックアップや IFM のメディア）を手に入れれば、ディレクトリの ACL に関係なく秘密を取り出される危険があります。そのため、DC やそのメディアにアクセスできる管理者は、ドメインの最も強い管理者と同じように限ります。

データベースファイルを暗号化ファイルシステム（EFS）などのファイル単位の暗号化で保護することと、ボリュームやバックアップを暗号化することは、別の対策です。Microsoft は、可能なら DC にトラステッドプラットフォームモジュール（TPM）を備え、すべてのボリュームを BitLocker で保護するよう勧めています[[23]](#ch24-ref-23)。ファイルシステムや暗号化方式ごとに、Windows Server 2025 と使用する製品のサポートを確かめます。

実機で確かめる：[4.6 SYSVOL・NETLOGON 公開と DC サービスの準備完了を確認する](#ch24-observe-sysvol-and-services)、[4.6.3 NTDS と SYSVOL フォルダーのローカル ACL を確認する](#ch24-observe-ntds-sysvol-acl)

さらに詳しく：[3.1.4 DSRM のパスワードと秘密の扱い](#ch24-deployment-inputs-ce036af)、[3.5 設定値・既定値・上限の一覧](#ch24-reference-values)

<a id="ch24-dc-readiness" name="ch24-dc-readiness"></a>

### 2.8 DC として使い始める判断

昇格の処理が完了しても、その DC を業務で使い始めてよいとは限りません。実運用へ投入するには、役割と複製の完了条件、新旧 DC 併存期間の検証、旧 DC 撤去前の確認を段階ごとに満たす必要があります。

<a id="ch24-dc-readiness-535432c" name="ch24-dc-readiness-535432c"></a>

#### 2.8.1 使い始めるための条件

昇格の結果は、役割の状態とディレクトリの状態に分けて次の cmdlet で確かめます[[1]](#ch24-ref-1)[[8]](#ch24-ref-8)。`Get-Command -Module ADDSDeployment` は昇格と降格に使う cmdlet の一覧を表示します。`Get-ADForest` と `Get-ADDomain` はフォレストとドメインの構成（機能レベルや操作マスターの所有者など）を、`Get-ADDomainController -Filter *` はドメインのすべての DC と、そのサイト、GC かどうか、読み取り専用かどうかを表示します。

```powershell
Get-Command -Module ADDSDeployment
Get-ADForest
Get-ADDomain
Get-ADDomainController -Filter *
```

昇格が終わった後に、DC として使い始めてよいかを判断するには、次の項目を確かめます。右の列は、その項目が欠けたときに何が困るかを示しています。

|確認項目|理由|
|---|---|
|DC オブジェクトとサイトが正しい|複製と Locator の前提|
|全必要パーティションが同期している|認証・検索の整合|
|SYSVOL/NETLOGON を正常提供する|GPO・スクリプトの利用|
|DNS SRV・A/AAAA・GUID CNAME が正しい|クライアント探索と複製|
|GC/FSMO の配置と可用性|フォレスト横断機能と単一役割|
|Kerberos・LDAP の実効保護を確認|新既定値と旧クライアントの互換性|
|バックアップを取得し復元試験済み|障害時の回復可能性|
|旧 DC の依存を切り替えた|サーバー名固定の業務停止を防ぐ|

実機で確かめる：[4.4.5 メンバーサーバーからフォレスト・ドメイン機能レベルと全 FSMO 所有者を確認する](#ch24-observe-forest-domain-roleholders)

<a id="ch24-dc-readiness-be64dca" name="ch24-dc-readiness-be64dca"></a>

#### 2.8.2 新旧の DC が並ぶ間の確認

新しい DC を追加して古い DC と入れ替える方法では、古い DC を残したまま新しい DC の動作を確かめられます。ただし、クライアントは DC ロケーターで近い DC を選ぶので、ふつうに試験すると古い DC が応答してしまい、新しい DC の不備に気づかないことがあります。そこで、まず接続先に新しい DC を明示して（cmdlet の `-Server` や `dcdiag` の `/s:` で指定して）、必要なパーティション、DNS、SYSVOL、GC、LDAP の保護を確かめます。それから、DC ロケーターによる通常の経路でクライアントが新しい DC を選んだ場合にも動くことを試します。DNS で確かめる項目は、SRV レコード、DC のホスト名の A／AAAA レコード、複製に使う GUID の CNAME レコードです（[2.6.3節](#ch24-dns-delegation-fff3a4d)）。

GC は、ほかのドメインの部分レプリカを複製で受け取って初めて、それらのドメインのオブジェクトを検索できるようになります。昇格のときに GC のチェックを選んだだけでは足りず、GC のポート（3268）での検索で必要なデータが得られることを確かめます（[第15章 2.6節](15-global-catalog.md#ch15-gc-readiness)）。新しい OS の導入にあわせて GC の配置を変える場合は、拠点の数、WAN の帯域、ユニバーサルグループのメンバーシップの参照などを考え、負荷と可用性が足りるかを判断します。

操作マスターを新しい DC に移すときは、転送と強制転送を使い分けます。古い DC が正常に動いているなら転送を使います。強制転送は、元の所有者が失われて戻らないときのための手段です。強制転送の後に元の所有者がネットワークに戻ると、重複した RID の範囲のような矛盾が残るおそれがあるので、サーバーの入れ替えの手順に強制転送を組み込んではなりません（[第14章 2.8節](14-operations-masters.md#ch14-transfer-seizure)）。転送の後は、`Get-ADDomain` と `Get-ADForest` などで実際の所有者を読み[[3]](#ch24-ref-3)、古い DC を降格する前に、役割に依存する処理（アカウントの作成、パスワードの変更、時刻の同期など）が新しい所有者で動くことを確かめます。

実機で確かめる：[4.5.5 クライアント IP・所属サイト判定・DC ロケーター選択を確認する](#ch24-observe-subnet-site-locator)

<a id="ch24-dc-readiness-10abeb7" name="ch24-dc-readiness-10abeb7"></a>

#### 2.8.3 提供開始の記録と古い DC の撤去

新しい DC が業務で使える状態になったといえるには、いくつもの条件がそろう必要があります。新しい DC が存在すること、クライアントがその DC を選ぶこと、その DC で認証、LDAP、グループポリシーが成功すること、その DC をバックアップから回復できることは、それぞれ別の条件です。初期複製を終えた新しい DC で読み取りが成功しても、古い DC に直接接続している業務アプリケーションの接続先を移すまでは、入れ替えは終わっていません。

提供を始めるときの記録には、サイト、DNS の登録、保持するパーティション、GC かどうか、SYSVOL の状態、操作マスターの実際の配置、実際に適用されている LDAP の保護、試験したクライアントの種類を残します。OS が 2025 であるという1項目だけでは、古い DC と共存する期間に何が動くのか、障害のときにどの DC が代わりを務めるのかを説明できないからです。

古い DC を撤去する前に、新しい DC が止まったときにクライアントが別の DC を選び直せるか、DNS が冗長になっているかを確かめます。新旧の DC が並んでいる間は、新しい DC で失敗した処理を古い DC が代わりに処理するので、新しい DC の不備が表に出ないことがあります。古い DC を撤去した後に残る構成だけで必要な機能が提供されるかを確かめてください。実際に DC を止めて試す場合は、影響を分離できる環境か承認された時間帯を選び、別に計画します。

展開の検証の結果は、後で降格や復旧をするときにも使うので、どの DC のいつの状態かがわかるように残します。記録する項目は、サーバー名、サイト、保持するパーティション、データベースの形式（[2.5.15節](#ch24-directory-and-replicas-0ed7e51)）、DNS サーバーかどうか、GC と操作マスター、バックアップを取った時点です。DSRM のパスワードのような秘密そのものは、この記録には書かず、別の安全な仕組みで管理してください。構成の記録がそろっていても、秘密やメディアへのアクセスの管理が不十分なら、それらが漏れたときに回復の手段と安全性の両方を失います。

実機で確かめる：[4.10 展開ログと失敗した段階を確認する](#ch24-deployment-diagnosis)、[4.10.2 展開のログ](#ch24-deployment-diagnosis-7503fc8)

さらに詳しく：[3.3.2 2025 の DC を受け入れるとき](#ch24-version-differences-9258c32)、[3.4 昇格と提供に使う通信](#ch24-promotion-prerequisites-24d84c0)

<a id="ch24-dc-demotion" name="ch24-dc-demotion"></a>

### 2.9 降格

DC の入れ替えは、新しい DC の追加と古い DC の降格で完了します。降格は昇格の逆の処理で、昇格がフォレストに書き加えたものを整理します。

<a id="ch24-dc-demotion-3b2a0c5" name="ch24-dc-demotion-3b2a0c5"></a>

#### 2.9.1 降格で整理されるもの

降格は、DC から DC としての役割を外し、そのレプリカと、フォレストに残るその DC のオブジェクト（NTDS Settings など）や複製の関係を整理する操作です。OS を再インストールしたり、役割のファイルだけを削除したりしても、ほかの DC に残るこの DC のオブジェクトと複製の関係は消えません。そのため、ほかの DC と通信できる DC には通常の降格を使い、通信できなくなった DC を撤去する場合には、強制的な降格とメタデータのクリーンアップという別の手順を使います（[2.9.5節](#ch24-dc-demotion-d6310b8)）[[10]](#ch24-ref-10)。通常の降格と強制降格を使い分ける判断基準は、[図24-12](#figure-24-installation-promotion-14)のとおりです。

<a id="figure-24-installation-promotion-14" name="figure-24-installation-promotion-14"></a>

![図24-12 通常の降格と強制降格の使い分け](../images/24-installation-promotion-14.png)

**図24-12**　通常の降格と強制降格の使い分け

[図24-12](#figure-24-installation-promotion-14)にまとめた判断基準では、ほかの DC と通信できる場合は通常の降格を選び、通信できない場合でも障害を解消できるなら復旧させてから通常の降格を行います。強制降格を使うのは通信できず解消手段もない場合に限られ、実行するとほかの DC に孤立したメタデータが残り未複製の変更も失われるため、直後にメタデータのクリーンアップが必要です。また、ドメイン最後の DC の降格はドメイン自体の削除を意味するため、DC 1台の入れ替えと同じ承認では進めません（[2.9.4節](#ch24-dc-demotion-3c8d5ce)）。

追加の DC を降格する前に、その DC がなくなっても、ほかに正常な書き込み可能な DC、必要な GC と DNS サーバー、操作マスター、SYSVOL を提供する DC が残るかを確かめてください。AD としては冗長でも、アプリケーションが DC の名前や IP アドレスを直接指定して接続していれば、そのアプリケーションは降格と同時に止まります。DHCP がクライアントに配る DNS サーバーのアドレス、アプリケーションの LDAP の接続先、監視やバックアップの対象からも、降格する DC を外してください。

<a id="ch24-dc-demotion-6d15b4e" name="ch24-dc-demotion-6d15b4e"></a>

#### 2.9.2 降格の前提の検査と操作マスター

昇格と同様に、降格も `Test-ADDSDomainControllerUninstallation` を使って実際には降格せずに前提条件を検査できます。ほかの DC と通信できる通常の降格では、降格対象の DC が操作マスターの役割を持っていても、降格処理の中で残存する正常な DC へ役割が自動的に転送されるため、追加のスイッチなしで検査に通ります[[20]](#ch24-ref-20)。ただし、転送先は降格処理が自動で選ぶので、特定の DC に持たせたい場合は、降格の前に手動で転送してください（[第14章 2.8節](14-operations-masters.md#ch14-transfer-seizure)）。

これに対し、ほかの DC と通信できない状態で実行する強制降格（`-ForceRemoval`）では、役割をほかの DC へ安全に引き渡すことができません。そのため、操作マスターの役割を持っている DC や、GC・DNS サーバーを兼ねている DC に対して `-ForceRemoval` だけを指定すると前提検査は `Error` で止まり、それらの役割を持ったまま強制降格してよいことを `-DemoteOperationMasterRole` スイッチで明示する必要があります[[13]](#ch24-ref-13)。

実機で確かめる：[4.9.2 全操作マスターを持つ DC で通常の降格の前提確認を実行する](#ch24-screen-verify-20-08-section)

<a id="ch24-dc-demotion-786d546" name="ch24-dc-demotion-786d546"></a>

#### 2.9.3 通常の降格

通常の降格は、残る正常な DC に必要な変更を引き渡したうえで、その DC のレプリカ、DC としての識別子、DC のサービスを外し、サーバーをメンバーサーバーなどの状態に戻します。整理されるのは、NTDS Settings と複製の関係、DC としての DNS の広告、SYSVOL の提供などで、ローカルの Administrator のパスワードも新しく設定されます[[10]](#ch24-ref-10)。

降格する DC が操作マスター、GC、DNS サーバーを兼ねている場合は、残る DC でそれらの機能が足りるかを事前に確かめてください。操作マスターは降格の処理がほかの DC へ自動的に移しますが、移す先は降格の処理が選びます[[20]](#ch24-ref-20)。役割を置く DC を決めているなら、降格の前に転送して、所有者を確かめてください。アプリケーションが直接指定している LDAP の接続先、クライアントに配る DNS サーバーのアドレス、バックアップや監視の対象も、降格の前に切り替えてください。

降格すると、サーバーはメンバーサーバーかワークグループのコンピューターに戻り、ローカルの Administrator のパスワードが必要になります。このパスワードは降格のときに新しく指定するもので、DSRM のパスワードが引き継がれるわけではありません。降格のウィザードと cmdlet は、New Administrator Password のページ（PowerShell では `-LocalAdministratorPassword`）で、このパスワードの入力を別に求めます[[10]](#ch24-ref-10)。

<a id="ch24-dc-demotion-3c8d5ce" name="ch24-dc-demotion-3c8d5ce"></a>

#### 2.9.4 最後の DC とアプリケーション NC

ドメインの最後の DC を降格すると、ドメインそのものがなくなります。フォレストの最後のドメインなら、フォレストもなくなります。そのため、最後の DC の降格には Enterprise Admins のメンバーシップが必要で、ウィザードでは「Last domain controller in the domain」の確認を求められます[[10]](#ch24-ref-10)。ドメインのユーザーアカウントや、それを使う業務のアクセスは残らないので、サーバーの入れ替えと同じ感覚で扱ってはなりません。降格の前に、アプリケーションパーティションの最後のレプリカ、子ドメイン、DNS のゾーン、信頼、証明書など、そのドメインに依存しているものを洗い出します。

最後の DC の降格は、ドメインの crossRef、信頼、ドメイン NC の主体とポリシー、アプリケーション NC のレプリカ、DNS のゾーンに影響します（AD DS からクラウドの ID へ移り終えて最後の DC とドメインを退役させる条件は[第76章 2.6.2節](76-cloud-identity-migration.md#ch76-retire-dc-last)）。

子ドメインが残っているかどうかなど、ドメインの構造による条件もあります。降格の処理は、その DC がドメインの最後の DC かどうかを自分で判定し、管理者の指定（`-LastDomainControllerInDomain`）と食い違えば先に進みません。`-IgnoreLastDCInDomainMismatch` でこの食い違いを無視して続けることもできますが[[13]](#ch24-ref-13)、そうする前に、ほかに DC が残っていないか、削除し損ねた DC のメタデータが残っていないか、NC がどこに置かれているかを調べます。事前に作った未使用の RODC のアカウントが残っていると、最後の DC の降格が失敗するので、先に削除しておきます[[9]](#ch24-ref-9)。使われなくなったように見えるドメインでも、そのドメインの SID を使ったアクセス権や、外部のアプリケーションが頼っている主体が残っていることがあります。

アプリケーション NC の最後のレプリカを持つ DC を撤去すると、その NC のデータは失われ得ます。DomainDnsZones や ForestDnsZones に格納された DNS のゾーンや、アプリケーションが独自に作った NC のレプリカが、ほかの DC にもあるかを確かめます。GC の役割にはアプリケーション NC のレプリカは含まれないので（[2.5.10節](#ch24-directory-and-replicas-3b22f29)）、GC が残っていても、アプリケーション NC のバックアップやレプリカの代わりにはなりません。

現在の降格のウィザードには、最後の DC を降格するときに、アプリケーション NC の削除（Remove application partitions）や、親ゾーンからの DNS の委任の削除（Remove DNS Delegation）を選ぶページがあります[[10]](#ch24-ref-10)。既定で削除の対象になるのは DomainDnsZones と ForestDnsZones で、それ以外のパーティションは Windows 以外のアプリケーションのものです[[10]](#ch24-ref-10)。これらを選べば降格は進みますが、選んだ NC のデータは消えます。アプリケーション NC の削除は、最後の DC の降格に限らず、降格する DC がその NC の最後のレプリカを持つときに必要で、指定しないと降格は終了コード 51 で停止します[[9]](#ch24-ref-9)。最後の DC かどうかの指定（`-LastDomainControllerInDomain`）はこれとは別の条件で、実際と食い違うと終了コード 50 で停止します[[9]](#ch24-ref-9)。どの NC を消すのか、それが最後のコピーか、データの保管・移行・復旧を誰が担当するかをはっきりさせてから選びます。

実機で確かめる：[4.9.1 フォレスト内の DC 一覧と Uninstall-ADDSDomainController の最後の DC 判定パラメーターを確認する](#ch24-observe-demote-last-dc-params)

<a id="ch24-dc-demotion-d6310b8" name="ch24-dc-demotion-d6310b8"></a>

#### 2.9.5 強制降格とメタデータのクリーンアップ

強制的な降格は、ほかの DC と通信できず、ネットワークの問題を解決する手段もない場合だけに使う方法で、フォレストの側のメタデータは整理されません。強制的に降格すると、ほかの DC に孤立したメタデータが残り、その DC でまだ複製していなかったパスワードの変更や新しいアカウントが永久に失われます[[10]](#ch24-ref-10)。こうした孤立したメタデータは、AD DS や Exchange、SQL Server などの障害を引き起こす大きな原因になります[[10]](#ch24-ref-10)。

強制的な降格をした後に、元の DC のサーバーやディスクが残っている場合、そのサーバーを何事もなかったようにネットワークへ戻してはなりません。ほかの DC には強制的に降格した DC のメタデータが残っており、そのクリーンアップ、役割の強制転送、DNS のレコードの整理をすぐに行う必要があります[[10]](#ch24-ref-10)。そこへ元の DC が持っていた古いレプリカや資格情報が戻ってくると、整理した状態と食い違います。クリーンアップや役割の強制転送は環境ごとに前提が異なり、誤ると現役の DC に影響するため、対象のメタデータと依存関係を十分に確かめたうえで正規の手順に沿って進めます。

後処理の対象は、メタデータ、DNS のレコード、操作マスター（強制転送が必要）、複製の関係、同じ名前を再利用するかどうか、バックアップから復旧する場合の条件です[[10]](#ch24-ref-10)[[18]](#ch24-ref-18)。元の DC の OS を消しても、フォレストに残るその DC への参照は消えません。

<a id="ch24-dc-demotion-02dc2a9" name="ch24-dc-demotion-02dc2a9"></a>

#### 2.9.6 降格の後の役割の削除

逆向きの操作でも、役割の導入と DC の構成が別の層にあることが問題になります。DC に昇格した後のサーバーから、展開イメージのサービスと管理（DISM）の `Dism.exe` や PowerShell の DISM モジュールで AD DS の役割を外すことはサポートされておらず、実行するとサーバーが正常に起動しなくなります[[10]](#ch24-ref-10)。DISM は Windows の汎用のサービシングの仕組みで、AD DS やその構成を知らないからです。役割を外すときは、先に Server Manager か ADDSDeployment で降格し、再起動してから役割のファイルを外します。ServerManager モジュールの `Uninstall-WindowsFeature` は、降格していない DC から AD DS の役割を外そうとすると、それを拒否します[[10]](#ch24-ref-10)。

実機で確かめる：[4.9 降格の前提検査と最後の DC 判定パラメーターを確認する](#ch24-observe-dc-demotion)

さらに詳しく：[3.3.3 dcpromo から現在の展開の手段へ](#ch24-version-differences-7a6e56a)、[3.5 設定値・既定値・上限の一覧](#ch24-reference-values)

<a id="ch24-observations" name="ch24-observations"></a>

### 2.10 状態の確認に使う値とコマンド

AD DS の役割の導入済みの状態と `DomainRole` の値は昇格が済んでいるかを、`SysVolReady` は SYSVOL の準備を、`dcdiag` の `Services` テストは DC のサービスの状態を、`dcpromoui.log` と `dcpromo.log` は構成時の検査と昇格の本処理を、それぞれ別に表します。昇格・初期同期・降格の確認や切り分けに使う主な値とコマンドを次の表にまとめます。

| 値・状態 | 意味 | 確認方法・コマンド | 関連する節 |
| --- | --- | --- | --- |
| AD DS の役割の導入済み状態と `DomainRole` | 役割が導入済みで `DomainRole` が `3`（メンバーサーバー）なら昇格は未完了。`4`/`5` なら DC として昇格済み | `Get-WindowsFeature AD-Domain-Services`、`Win32_ComputerSystem.DomainRole`（[画面24-2a](#ch24-screen-verify-20-01-a)） | [2.1.1節](#ch24-role-and-promotion-3e7d269)、[4.2.2節](#ch24-screen-verify-20-01-a-section) |
| 昇格・降格の前提検査結果 | 実行前に機能レベル・権限・DNS・Adprep・FSMO の不備を検出した結果 | `Test-ADDSDomainControllerInstallation`、`Test-ADDSDomainControllerUninstallation`（[画面24-8a](#ch24-screen-verify-20-03-a)） | [2.3.1節](#ch24-promotion-prerequisites-c25a5c1)、[4.3.3節](#ch24-screen-verify-20-03-a-section)、[4.9節](#ch24-observe-dc-demotion) |
| Adprep の `revision` とスキーマ `objectVersion` | フォレスト準備（`ForestUpdates`）とドメイン準備（`DomainUpdates`）の完了状態 | `Get-ADObject` で `CN=ActiveDirectoryUpdate` とスキーマ NC ルートを参照（[画面24-10](#ch24-screen-verify-20-26)） | [2.4.3節](#ch24-permissions-and-adprep-27561d6)、[4.4.2節](#ch24-observe-child-adprep-revisions) |
| `SysVolReady` と DFSR 初期同期イベント（`4602`/`4604`） | SYSVOL の初期同期完了と共有・DC 広告の有効状態 | レジストリ `Netlogon\Parameters\SysVolReady`、`DFS Replication` ログ（[画面24-22a](#ch24-screen-verify-20-06-a)） | [2.7.2節](#ch24-sysvol-and-services-3a39bcb)、[4.6.4節](#ch24-screen-verify-20-06-a-section)、[4.6.1節](#ch24-observe-sysvol-init-events) |
| `dcdiag` の `Services` テスト | NTDS・Netlogon・KDC・W32Time・DFSR（DNS サーバーを兼ねる DC では DNS も）など DC 必須サービスの稼働状態 | `dcdiag /test:Services /s:<DC>`（[画面24-23a](#ch24-screen-verify-20-10-a)） | [2.7.4節](#ch24-sysvol-and-services-028a5cf)、[4.6.7節](#ch24-screen-verify-20-10-a-section) |
| `dcpromoui.log` と `dcpromo.log` | 構成時の前提検査と昇格・降格の本処理を段階別に記録した展開ログ | `%SystemRoot%\debug\dcpromoui.log`・`dcpromo.log`、`DirectoryServices-Deployment/Operational`（[画面24-32a](#ch24-screen-verify-20-11-a)） | [4.10.2節](#ch24-deployment-diagnosis-7503fc8)、[4.10節](#ch24-deployment-diagnosis) |

<a id="ch24-details" name="ch24-details"></a>

## 3. 詳細：展開パラメーター・RODC 事前作成・通信と仕様

<a id="ch24-deployment-inputs" name="ch24-deployment-inputs"></a>

### 3.1 構成の入力と資格情報

前提：[2.2 昇格の形態](#ch24-promotion-types)、[2.3 前提条件とその検査](#ch24-promotion-prerequisites)

前提が整ったら、昇格のときに指定する値を決めます。

<a id="ch24-deployment-inputs-fb99ca4" name="ch24-deployment-inputs-fb99ca4"></a>

#### 3.1.1 ウィザードと cmdlet で指定する値

昇格のときに指定する主な値と、その意味、間違えたときに起きることを次の表にまとめます。ウィザードのページの入力は、どれも ADDSDeployment の cmdlet の引数に対応します（[画面24-1c](#ch24-screen-verify-20-04-c)）。

|入力|技術的な意味|失敗・設計上の注意|
|---|---|---|
|DomainName / Forest 名|作成先または参加先の AD 名前空間|UPN やホスト名と混同しない|
|NetBIOS 名|短いドメイン識別|完全修飾ドメイン名（FQDN）の最初のラベルと同じとは限らない|
|SiteName|DC の物理配置とトポロジー|存在するサイトと IP 計画を整合させる|
|DNS 導入・委任|サービス探索の権威情報|委任権限と親ゾーン管理主体を確認|
|GC 設定|フォレスト横断の検索・認証支援|必要レプリカと WAN・容量を考慮|
|DatabasePath / LogPath|ESE DB とトランザクションログ|容量、性能、バックアップ、アクセス権|
|SysvolPath|GPO・スクリプトなどのファイル基盤|DFSR、容量、ボリューム要件|
|複製元・IFM|初期データ取得方法|新鮮さ、互換性、ネットワーク複製の残存|
|DSRM 秘密|回復モードの管理|通常ドメイン Administrator の秘密と別|

構成を集める段階では、ディレクトリにはまだ何も書かれません。新しいフォレストならどの名前空間を作るか、追加の DC ならどの既存のパーティションを複製するか、新しいドメインならどのフォレストに加わるかを決めるだけです。入力が受け付けられても、その対象の DC にたどり着いて認証し、準備を済ませられるかどうかは、この後の前提の検査と本処理で初めてわかります。ただし、ウィザードは一部の検査をページごとにも行い、たとえば選んだドメインの機能レベルが足りなければ、最後まで進まなくてもその場で知らせます[[11]](#ch24-ref-11)。

実機で確かめる：[4.2.1 構成ウィザードの入力とスクリプトの対応（展開構成）](#ch24-screen-verify-20-04-a-section)

<a id="ch24-deployment-inputs-dab0b51" name="ch24-deployment-inputs-dab0b51"></a>

#### 3.1.2 ドメインの名前とサイトの指定

昇格の cmdlet の名前に関する引数は、似ていても意味が違います。`Install-ADDSDomainController` の `-DomainName` は、参加する既存のドメインの FQDN です。`Install-ADDSDomain` で子ドメインを作る場合は、`-ParentDomainName` に親ドメインの FQDN を、`-NewDomainName` に子のラベルだけ（単一ラベル）を指定します。別ツリーのルートドメインを作る場合は、`-NewDomainName` に単一ラベルでない完全な DNS 名を指定します[[22]](#ch24-ref-22)。NetBIOS 名は `-NewDomainNetBIOSName` で別に指定でき（[2.5.5節](#ch24-directory-and-replicas-f3eb5de)）、サイトは `-SiteName`、複製元は `-ReplicationSourceDC` で指定します。古い例には、現在は使えない機能レベルの値を混ぜたコマンドもあるので、そのまま写さず、現在の cmdlet の仕様で確かめます。

<a id="ch24-deployment-inputs-7234ae1" name="ch24-deployment-inputs-7234ae1"></a>

#### 3.1.3 データベース、ログ、SYSVOL の保存先

データベースやログを置く場所は、書き込みの耐久性、ディスク容量、I/O の待ち時間、バックアップや復元に影響します。既定の場所は `%systemroot%` の下のフォルダーです[[11]](#ch24-ref-11)。場所を変更する場合も、データベース、ログ、SYSVOL は ReFS のボリュームに置けません[[1]](#ch24-ref-1)。保存先は、現在の仮想化やストレージの構成、サポートされるファイルシステム、バックアップ製品の条件に照らして決めます。

データベース、ログ、SYSVOL は、サーバーに固定で接続されたローカルのボリュームに置き、サポートの条件（前の段落で述べた ReFS を使わないことなど）に従います。汎用名前付け規則（UNC）パスによるネットワーク共有や一時的に割り当てたドライブは、ローカルの固定ディスクと同じようには使えません[[9]](#ch24-ref-9)。空き容量は、最初のデータベースの大きさだけでなく、ログ、インデックス、SYSVOL、バックアップ、将来の増加を見込んで決めます。IFM のメディアを作る DC では、作成の途中で一時的なデータベースを置くための空き容量が、`%TMP%` のあるドライブに（データベースの 110% 以上）要ります[[14]](#ch24-ref-14)。

<a id="ch24-deployment-inputs-ce036af" name="ch24-deployment-inputs-ce036af"></a>

#### 3.1.4 DSRM のパスワードと秘密の扱い

DC がふだん動いているときは、ドメインのアカウントでディレクトリにサインインします。一方、DSRM はディレクトリを止めて回復作業をするための起動モードで、ディレクトリが使えないので、DC ごとにローカルに保存された DSRM の Administrator とそのパスワードを使います。どちらも Administrator という名前なので混同しやすいものの、ドメインの Administrator とは別のアカウントです。DSRM のパスワードを設定・変更しても、ドメインの管理に使う資格情報は何も変わりません。同じ DC に対する 2通りのサインインの違いを[図24-13](#figure-24-installation-promotion-07)で比較します。

<a id="figure-24-installation-promotion-07" name="figure-24-installation-promotion-07"></a>

![図24-13 ふだんのサインインと DSRM のサインイン](../images/24-installation-promotion-07.png)

**図24-13**　ふだんのサインインと DSRM のサインイン

[図24-13](#figure-24-installation-promotion-07)では、通常起動時はドメインの Administrator がディレクトリサービスの稼働する DC へサインインします。一方、DSRM 起動時はディレクトリを停止した状態の DC へ、その DC にローカル保存された DSRM の Administrator とパスワードでサインインします。名前は同じでも両者は別のアカウントです。

DSRM のパスワードは、その DC を回復するときに使う秘密です。DSRM のパスワードを知っている者は、DSRM で起動した DC にサインインでき、最終的には DC になりすましてフォレストで最も高い権限を得られます[[11]](#ch24-ref-11)。そのため、応答ファイル、スクリプト、コマンドの履歴、スクリーンショットに平文で残してはなりません。PowerShell の `ConvertTo-SecureString -AsPlainText` で平文を SecureString に変換しても、元の平文はスクリプトや履歴に残るので、この問題は解決しません。したがって、この方法は避ける必要があります[[11]](#ch24-ref-11)。対話的に実行するなら、`-SafeModeAdministratorPassword` を省いて cmdlet にマスクされた入力と確認を求めさせるのが望ましいです[[11]](#ch24-ref-11)。自動化するなら承認された秘密の管理方法を使い、同時に、回復が必要になったときに管理者がそのパスワードを確実に取り出せるようにしておきます[[1]](#ch24-ref-1)。

昇格の作業では、ディレクトリの秘密を含むバックアップと IFM のメディア（[2.5.15節](#ch24-directory-and-replicas-0ed7e51)）、DSRM のパスワード、管理者の資格情報など、秘密を含むものを扱います。これらのそれぞれについて、誰がアクセスできるか、どこに保管し、いつ破棄するかを決めてください。

<a id="ch24-deployment-inputs-69ece57" name="ch24-deployment-inputs-69ece57"></a>

#### 3.1.5 遠隔からの実行と自動化

Server Manager では、操作する管理端末と、昇格を実行する対象のサーバーを分けられます。PowerShell でも、`Install-ADDSDomainController` を `Invoke-Command` の中に入れれば、別のサーバーで昇格を実行できます[[11]](#ch24-ref-11)。ただし、遠隔から実行するには、対象のサーバーで直接実行する場合にはない前提が加わります。管理端末と対象のサーバーが互いに認証できること、WinRM などの管理の経路がファイアウォールを通ること、昇格に使う資格情報を対象のサーバーに渡せることです。対象のサーバーにサインインして実行できたからといって、同じ資格情報で遠隔から実行できるとは限りません[[1]](#ch24-ref-1)。

PowerShell で昇格を自動化するときは、使う ADDSDeployment の cmdlet と引数、対象のサーバー、資格情報、DSRM のパスワードの渡し方、再起動の扱いを、スクリプトの中で明示します。旧 dcpromo の応答ファイル（`dcpromo /unattend`）は非推奨で、存在しない機能レベルのような無効な設定も受け付けてしまい、後になって昇格が失敗します[[9]](#ch24-ref-9)。Server Manager の「View script」で得たスクリプト（[画面24-1c](#ch24-screen-verify-20-04-c)）は構文の正しい出発点として使えますが[[11]](#ch24-ref-11)、対象の OS のバージョンとサポートされる値に合っているか、既存のフォレストの要件を満たしているかを確かめてから使います。

旧 dcpromo の応答ファイルは、旧ウィザードが集めた情報を `[DCInstall]` という節の形式で書いたものでした。これを現在の ADDSDeployment の cmdlet に移すときに、古いキーの名前と値を機械的に引数へ置き換えてはなりません。名前が似ていても意味や既定値が違うことがあり、前の段落で述べたように、無効な値がそのまま通って後で昇格が失敗するおそれがあるからです[[9]](#ch24-ref-9)。特に、確認を省く `-Force`、前提の検査を省く `-SkipPreChecks`、再起動を抑える `-NoRebootOnCompletion`、IFM のメディアの場所を指定する `-InstallationMediaPath` は、操作の安全性を左右するので、意味を確かめてから指定します。

昇格と降格は終了時に終了コードを返しますが、多くのコマンドと違って成功を `0` で表しません[[9]](#ch24-ref-9)。成功を表す終了コードは `1` から `4` までであり、`1` は成功（自動再起動の指定が外されたのみで再起動は必要）、`2` は成功で再起動が必要、`3` は非致命的警告（DNS 委任の警告など）を伴う成功、`4` は非致命的警告を伴う成功で再起動が必要、を意味します[[9]](#ch24-ref-9)。自動化スクリプトで `0` 以外を一律に失敗と判定すると、正常に完了した昇格・降格を失敗と誤認します。

<a id="ch24-deployment-inputs-027d046" name="ch24-deployment-inputs-027d046"></a>

#### 3.1.6 再起動の保留

コンピューター名の変更、前回の昇格や降格、役割の構成などで再起動が保留されているサーバーは、再起動の済んだ新しいサーバーとは状態が違います。昇格をやり直す前に、再起動が保留されていないか、前の処理の残りがないかを確かめます。`-NoRebootOnCompletion` は再起動の時点を遅らせるだけで、再起動を不要にするものではありません。構成が終わったサーバーは、再起動するまでメンバーサーバーとしても DC としても正しく動かないので、Microsoft はこの引数をテストやトラブルシューティング以外では使わないよう勧めています[[11]](#ch24-ref-11)[[13]](#ch24-ref-13)。

<a id="ch24-staged-rodc" name="ch24-staged-rodc"></a>

### 3.2 RODC の事前作成（ステージ済みの展開）

前提：[2.2.4 RODC](#ch24-promotion-types-1b2051c)、[2.4.5 RODC の準備（rodcprep）](#ch24-permissions-and-adprep-c58c241)

ここまでの処理は、書き込み可能な DC でも RODC でも共通です。RODC には、アカウントを先に作っておき、支店などで後からサーバーを接続する、2段階の展開の方法があります。

<a id="ch24-staged-rodc-e226efa" name="ch24-staged-rodc-e226efa"></a>

#### 3.2.1 2つの段階と事前作成のアカウント

ステージ済みの RODC の展開では、第1段階で Domain Admins のメンバーが、RODC のコンピューターアカウントを事前に作ります。このとき、RODC の名前、置くサイト、DNS サーバーと GC を兼ねるかどうか、PRP、サーバーの接続とその後の管理を任せるユーザーまたはグループ（委任された管理者）を決めます[[12]](#ch24-ref-12)。この段階でできるのはアカウントだけで、稼働する RODC はまだありません。第2段階で、対象のサーバーに AD DS の役割を入れ、事前に作ったアカウントに接続する形で昇格します[[1]](#ch24-ref-1)。第2段階では DC のオプションを変えられず、第1段階で決めた設定がそのまま使われます[[12]](#ch24-ref-12)。2つの段階に分かれる展開の流れを[図24-14](#figure-24-installation-promotion-12)に示します。

<a id="figure-24-installation-promotion-12" name="figure-24-installation-promotion-12"></a>

![図24-14 RODC の2段階の展開](../images/24-installation-promotion-12.png)

**図24-14**　RODC の2段階の展開

[図24-14](#figure-24-installation-promotion-12)では、第1段階で Domain Admins が書き込み可能な DC 上に RODC のコンピューターアカウントと専用の krbtgt アカウントを事前に作成します。この時点ではサーバーが未接続のため、アカウントは無効な未使用の DC アカウントとして保持されます。続く第2段階では、委任された管理者がドメイン未参加の同じ名前のサーバーをそのアカウントへ接続し、初期複製を受けて RODC として稼働させます（[画面24-26a](#ch24-screen-verify-20-07-a)〜[画面24-26e](#ch24-screen-verify-20-07-d)）。

実機で確かめる：[4.7 RODC の事前作成・読み取り専用構成・PRP キャッシュを確認する](#ch24-observe-staged-rodc)、[4.7.3 事前作成の直後の RODC アカウント（対象サイトの DC と実行元サイトの DC の差）](#ch24-screen-verify-20-07-a-section)

<a id="ch24-staged-rodc-598198b" name="ch24-staged-rodc-598198b"></a>

#### 3.2.2 アカウントに接続するサーバーの条件

RODC のアカウントを事前に作るときは、RODC の名前、サイト、委任された管理者、PRP などを決めます（[3.2.1節](#ch24-staged-rodc-e226efa)）。作られたアカウントは、未使用の DC アカウントとして表示されます（[画面24-26d](#ch24-screen-verify-20-07-c)）。対象のサーバーに AD DS の役割を入れても、そのアカウントに接続し、初期複製と RODC としての構成を終えるまでは、稼働する読み取り専用のレプリカではありません。

接続するサーバーは、ドメインに参加していてはなりません[[1]](#ch24-ref-1)。ドメインに参加したメンバーサーバーを書き込み可能な DC に昇格する通常の手順とは、この点が違います。また、サーバーの名前は事前に作ったアカウントの名前と一致していなければならず、一致しなければ、昇格の処理は事前に作ったアカウントを見つけられません[[12]](#ch24-ref-12)。PowerShell では、`Install-ADDSDomainController` に `-UseExistingAccount` を付けて既存のアカウントに接続します[[1]](#ch24-ref-1)。サイトや DNS・GC の有無などはアカウントに設定済みなので、`-SiteName` や `-InstallDns` のような、事前に作ったアカウントで決まっている引数を重ねて指定すると、パラメーターセットを解決できないというエラーになります[[9]](#ch24-ref-9)。

<a id="ch24-staged-rodc-05e608b" name="ch24-staged-rodc-05e608b"></a>

#### 3.2.3 委任された管理者

段階を分ける目的は、支店の担当者に Domain Admins の権限を渡さずに、RODC の導入を任せることにあります。第1段階で指定された委任された管理者は、そのアカウントにサーバーを接続できます。接続後の RODC ではコンピューターの Administrators グループと同等の権限を持ちますが、Domain Admins やドメインの Administrators グループのメンバーにはなりません[[12]](#ch24-ref-12)。そのため、委任された管理者が、ほかの書き込み可能な DC を追加したり、ドメインのデータを変更したりできるようにはなりません。第2段階で接続するサーバーはドメインに参加していてはならず、ローカルの Administrator でサインインして作業します[[1]](#ch24-ref-1)。

アカウントを事前に作る人（Domain Admins）とサーバーを接続する人（委任された管理者）を分け、それぞれの資格情報、承認、作業の記録の責任も分けてください。

<a id="ch24-staged-rodc-66dac66" name="ch24-staged-rodc-66dac66"></a>

#### 3.2.4 PRP と実際にキャッシュされた秘密

RODC が保持するユーザーとコンピューターの秘密は PRP で許可されたものに限られるので、RODC が盗まれても漏れる秘密の範囲は小さくなります。しかし、キャッシュされていた秘密は漏れうるので、危険がなくなるわけではありません。盗難や侵害のときは、[画面24-26e](#ch24-screen-verify-20-07-d)のダイアログの選択肢のように、キャッシュされていたアカウントのパスワードをリセットする必要があります。RODC の運用では、どのアカウントの秘密をキャッシュさせるか、委任された管理者に何を任せるか、盗難のときにどのパスワードをリセットするか、書き込み可能な DC への WAN にどこまで頼るかを、あらかじめ決めてください。支店でサインインに失敗したときは、利用者の秘密がキャッシュの対象か（PRP）、書き込み可能な DC に WAN でたどり着けるか、DNS と DC ロケーターが支店の RODC を正しく返しているかを順に分けて調べると、原因を絞り込みやすいです。

PRP は、その RODC に複製してよい秘密を決める方針です。PRP で許可されていても、その秘密がすでに RODC にキャッシュされているとは限りません。WAN が切れたときに支店で認証できるかを判断するには、PRP の設定と、実際にキャッシュされている秘密の両方を確かめます。ユーザーがサインインするにはコンピューターの認証も必要なので、ユーザーとコンピューターの両方の秘密が対象になります。

実機で確かめる：[4.7.2 RODC の PRP 設定・キャッシュ済みアカウント・認証済みアカウントを確認する](#ch24-observe-rodc-prp-usage)

RODC は、秘密を除けば、書き込み可能な DC と同じアカウントの情報を持っています。そのため、LDAP でユーザーが見えても、そのユーザーの秘密がキャッシュされておらず、書き込み可能な DC にもたどり着けなければ、認証は失敗し得ます。LDAP でユーザーが見えることを、WAN が切れても支店で認証できることの確認に使ってはなりません。

<a id="ch24-staged-rodc-6f0de4a" name="ch24-staged-rodc-6f0de4a"></a>

#### 3.2.5 書き込みと DNS の更新

RODC が読み取り専用であるとは、アカウントの変更や DNS の動的更新などを RODC だけでは完結できないということです。RODC で検索はできても、変更は書き込み可能な DC に紹介されるか、転送されます。DNS サーバーを兼ねる RODC でも、ゾーンの読み取りには RODC が答えますが、更新は書き込み可能な DC の DNS サーバーに頼ります。RODC だけで継続できる処理と、書き込み可能な DC に依存する処理の境界は、[図24-15](#figure-24-installation-promotion-13)のとおりです。

<a id="figure-24-installation-promotion-13" name="figure-24-installation-promotion-13"></a>

![図24-15 RODC だけで続くことと書き込み可能な DC に頼ること](../images/24-installation-promotion-13.png)

**図24-15**　RODC だけで続くことと書き込み可能な DC に頼ること

[図24-15](#figure-24-installation-promotion-13)のとおり、支店側の RODC だけで完結できるのは、ディレクトリの検索・参照と、PRP で許可され実際に秘密がキャッシュされているユーザーおよびコンピューターの認証に限られます。一方、秘密がキャッシュされていない主体の認証やディレクトリへの書き込み、DNS の動的更新は WAN 越しに本社の書き込み可能な DC へ依存します。PRP で許可されていてもキャッシュ済みとは限らないため、WAN 切断時に支店で認証できるかどうかは実際にキャッシュされた秘密の有無で判断します（[3.2.4節](#ch24-staged-rodc-66dac66)）。

支店の WAN を設計するときは、データの参照、認証、書き込み、DNS の登録、複製、管理のうち、どれが WAN の切断時にも支店の中で続けられ、どれが止まるかを明らかにしておきます。RODC を置いただけで、支店の AD の機能がすべて自立して動くわけではありません。

<a id="ch24-version-differences" name="ch24-version-differences"></a>

### 3.3 バージョンによる違いと歴史的背景

前提：[2.1 役割の導入と昇格](#ch24-role-and-promotion)、[2.5 ディレクトリの作成とレプリカの取得](#ch24-directory-and-replicas)、[2.7 SYSVOL と DC のサービス](#ch24-sysvol-and-services)

Windows Server 2025 の DC 展開では、機能レベルの下限（2016 以上）、32KB ページ対応データベース、[LDAP 署名](../GLOSSARY.md#term-ldap-signing)の既定必須化、NetBIOS 探索の既定無効化が加わっており、旧 OS 時代の前提や廃止された機能（`dcpromo.exe` や FRS など）はそのまま適用できません。

<a id="ch24-version-differences-b6618a6" name="ch24-version-differences-b6618a6"></a>

#### 3.3.1 Windows Server 2025 での変更

Windows Server 2025 の DC を導入するときは、まずフォレストとドメインの機能レベルが 2016 以上であることを確かめます（[2.3.2節](#ch24-promotion-prerequisites-80f4f91)）。データベースのページ形式は導入方法によって 32KB 対応か 8KB 形式かに分かれます（[2.5.19節](#ch24-directory-and-replicas-3a2a428)）。

LDAP の保護の既定値も変わりました。Windows Server 2025 で新しく AD を展開すると、DC は LDAP の署名を既定で必須にします。そのため、署名を要求しない [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）のバインドと、暗号化していない接続での simple bind は拒否されます。2025 の LDAP クライアントと Windows 11 バージョン 24H2 以降は、既定で暗号化した接続を使います。既存の DC を 2025 にアップグレードした場合は、署名のポリシーを構成していればその設定が保たれ、サーバー側の署名のポリシーが構成されていなければ署名が必須になります[[6]](#ch24-ref-6)。署名が守るのは完全性で、暗号化ではありません。機密性は SASL の暗号化（sealing）か TLS で守り、チャネルバインディングトークン（[CBT](../GLOSSARY.md#term-ldap-channel-binding)）は TLS と SASL を組み合わせた場合だけに働きます（[第18章 3.1節](18-ldap-security.md#ch18-server-defaults)）。古い LDAP アプリケーションが新しい DC に接続できるかどうかは、636番ポートを開けるかどうかではなく、そのアプリケーションが署名か暗号化を使うバインドに対応しているかで決まります。新しい DC を加える前に、既存の DC で署名なしのバインドを記録するイベント（2887、2889）を調べ、対応していないクライアントを洗い出しておきます[[6]](#ch24-ref-6)。

Windows Server 2025 の DC ロケーターは、Windows Internet Name Service（WINS）やメールスロットを使う NetBIOS 方式の DC の探索を既定で行いません（`BlockNetBIOSDiscovery` が既定で有効）。その代わり、アプリケーションが短い NetBIOS 形式のドメイン名を指定したときに、それを DNS のドメイン名に対応付けて DNS で探索する仕組みが強化されました[[7]](#ch24-ref-7)。この設定は DC を探す側の Netlogon に効くので、探す側が Windows Server 2025 以降のコンピューターであれば、DC の OS にかかわらず適用されます。短い NetBIOS 形式のドメイン名は、まず DNS のドメイン名への対応付けが試みられ、対応付けられなければ DC を見つけられません。対応付けられた後は DNS で探索するので、昇格した DC が DNS に正しく登録されている必要があります。短いドメイン名を使う古いクライアントやアプリケーションがあれば、その名前が DNS 名に対応付けられるかを確かめてください。NetBIOS 方式の探索を再び許す設定は、ほかの対策を進める間の一時的な手段であり[[7]](#ch24-ref-7)、展開の標準の手順にはしないでください。

OS のバージョンと導入方式（新規昇格かインプレースアップグレードか）による既定値と動作の違いを次の表に整理します[[4]](#ch24-ref-4)[[5]](#ch24-ref-5)[[6]](#ch24-ref-6)[[7]](#ch24-ref-7)[[26]](#ch24-ref-26)。

| 項目 | Windows Server 2016 | Windows Server 2019 / 2022 | Windows Server 2025（新規展開・新規昇格） | Windows Server 2025（インプレースアップグレード） |
| --- | --- | --- | --- | --- |
| 独自の機能レベル | 2016（値 `7`） | なし（2016 が最新） | 2025（値 `10`。新規フォレスト・昇格先の下限は 2016） | 2025（値 `10`。既存フォレストの昇格・更新時は 2016 以上） |
| SYSVOL の複製方式 | DFSR（FRS に対応した最終 OS） | DFSR のみ（昇格前に移行が必須） | DFSR のみ | DFSR のみ |
| データベースのページ形式 | 8KB | 8KB | 32KB 対応（有効化前は 8KB シミュレーション） | 8KB のまま |
| LDAP サーバー署名の既定 | 任意（必須ではない） | 任意（必須ではない） | 既定で必須 | 既存ポリシーを保持（未構成なら必須） |
| LDAP クライアント接続の既定 | 署名を求める（ネゴシエート）。署名も暗号化もない接続に戻れる | 署名を求める（ネゴシエート）。署名も暗号化もない接続に戻れる | 暗号化接続が既定。暗号化しない接続では署名を求める | 暗号化接続が既定。暗号化しない接続では署名を求める |

NetBIOS 方式の DC 探索は、DC を探す側の OS で決まります。探す側が Windows Server 2025 以降なら既定で無効（`BlockNetBIOSDiscovery = TRUE`）で、それより前の OS では許可されます。

実機で確かめる：[4.4.1 各 DC の OS・スキーマ91・機能レベル・DB ページサイズを一覧で確認する](#ch24-observe-ws2025-dc-props)

<a id="ch24-version-differences-9258c32" name="ch24-version-differences-9258c32"></a>

#### 3.3.2 2025 の DC を受け入れるとき

2025 の DC を受け入れるときは、役割の導入、昇格の前提、Adprep による準備、初期データの取得、SYSVOL、広告、業務の接続、バックアップを、段階ごとに確かめます。2025 では、対応する機能レベル、LDAP の新しい既定値、DC ロケーターの短い名前の扱い、データベースの形式といった条件が加わります（[3.3.1節](#ch24-version-differences-b6618a6)）。1台の昇格に成功したことは、その DC の昇格の条件がそろっていたことを示すだけで、環境全体の互換性の根拠にはなりません。

DC の構成は、次の選び方の組み合わせで決まります。

- 書き込み可能な DC か、RODC か
- GC にするか
- DNS サーバーにするか
- 新しいフォレストか、既存のドメインのレプリカか
- ネットワークで複製するか、IFM を使うか
- 新しくインストールするか、インプレースアップグレードするか

同じ 2025 の DC でも、これらの選び方によって、必要な入力、持つデータ、障害のときの可用性が変わります。どの構成を選んだかを記録に残しておけば、障害が起きたときにも、後で回復を計画するときにも、その DC に何が必要かを具体的に考えられます。

<a id="ch24-version-differences-7a6e56a" name="ch24-version-differences-7a6e56a"></a>

#### 3.3.3 dcpromo から現在の展開の手段へ

Windows Server 2012 からは、従来の `dcpromo.exe` ウィザードに代わり、Server Manager の AD DS 構成ウィザードと `ADDSDeployment` モジュールの PowerShell cmdlet が昇格・降格の標準手段になりました[[1]](#ch24-ref-1)[[2]](#ch24-ref-2)。無人応答ファイル形式（`dcpromo /unattend`。`[DCInstall]` の `DomainLevel` / `ForestLevel = 10` などの互換指定を含む[[26]](#ch24-ref-26)）は非推奨です。無効な設定値が事前検査を通過して後から失敗する原因になるため（[3.1.5節](#ch24-deployment-inputs-69ece57)）[[9]](#ch24-ref-9)、新規展開や自動化では `ADDSDeployment` の cmdlet を使ってください。

以前の展開で使われていた機能と、現在の扱いを次の表に示します。

|以前の機能や手順|現在の位置付け|
|---|---|
|dcpromo のウィザードと `[DCInstall]` の応答ファイル|非推奨。Server Manager の構成ウィザードと ADDSDeployment の cmdlet を使用|
|FRS による SYSVOL の複製|DFSR による複製|
|Windows NT 4.0 の BDC・PDC の変換と SAM の移行|廃止（歴史的背景）|
|Syskey によるメディアの保護|廃止。TPM / BitLocker やサポートされた秘密・メディア管理を使用|

ログの名前（`dcpromo.log`・`dcpromoui.log`）には古い名前が残っています。現在の昇格を行うのは ADDSDeployment で、`dcpromo.exe` ではありません。

<a id="ch24-version-differences-d4e2dab" name="ch24-version-differences-d4e2dab"></a>

#### 3.3.4 旧 OS との互換機能と現行の展開

現在の Windows Server では、新しいフォレストを作成しても、サーバーのローカル SAM ユーザーはドメインユーザーに変換されません（[第36章 3.3節](36-security-identifiers.md#ch36-domain-and-builtin-rids)）。旧来の Syskey 画面は使われず、SMTP によるディレクトリ複製も使えません（Windows Server 2025 で SMTP Server 機能自体が削除。[第10章 3.2節](10-replication-overview.md#ch10-change-transfer-d11bd4d)）。`Pre-Windows 2000 Compatible Access` グループへ `Everyone` や `Anonymous Logon` を追加する設定や、SMB・LDAP・セキュアチャネルの署名を無効にして古いクライアントを通す設定は、Windows Server 2025 の保護要件（[3.3.1節](#ch24-version-differences-b6618a6)）に反します。古いクライアントは、認証方式、署名、TLS 対応を整えてください。

<a id="ch24-promotion-prerequisites-24d84c0" name="ch24-promotion-prerequisites-24d84c0"></a>

### 3.4 昇格と提供に使う通信

前提：[2.3 前提条件とその検査](#ch24-promotion-prerequisites)

昇格と DC の提供に使う主な通信と、それぞれの通信で何を確かめるかを次の表にまとめます。

|通信|代表的な経路|昇格・提供での確認|
|---|---|---|
|DNS|TCP/UDP 53|ドメイン SRV、対象、GUID CNAME、委任・転送|
|DC 探索|UDP [LDAP ping](../GLOSSARY.md#term-ldap-ping)|候補のドメイン・能力・サイト応答|
|LDAP|TCP 389、TLS 636 など|バインド、スキーマ・構成・主体取得、実効保護|
|Kerberos|TCP/UDP 88 など|時刻・SPN・資格情報・信頼|
|複製|RPC エンドポイントマッパーと対応範囲|各 NC の相手・サイクル・失敗|
|SYSVOL|SMB と DFSR の関係|初期ファイル同期、共有・権限、GPO 内容|
|GC|3268/3269|必要な部分レプリカ・検索|
|管理|ADWS/WinRM などの選択経路|管理端末と対象の認証・権限|

この表は、どの通信をどの機器の間で通す必要があるかを設計するための一覧です。ポートは、必要な通信ごとに、必要な機器の間でだけ開いてください。ファイアウォールを通っても、資格情報、ACL、サービスの状態が正しくなければ処理は失敗します。接続できることを確かめた後に、その接続での保護と認証、実際に得られるデータまで調べます。昇格するサーバーが既存ドメインの DNS サーバーや既存 DC とやり取りする通信は、[図24-16](#figure-24-installation-promotion-05)のとおりです。

<a id="figure-24-installation-promotion-05" name="figure-24-installation-promotion-05"></a>

![図24-16 昇格するサーバーが既存の DC と使う通信](../images/24-installation-promotion-05.png)

**図24-16**　昇格するサーバーが既存の DC と使う通信

[図24-16](#figure-24-installation-promotion-05)が表すように、昇格するサーバーはまず DNS サーバーへ問い合わせて DC を探す SRV レコードと A レコードを解決し、そのうえで既存の DC と通信します。既存の DC との間では、DC の探索、LDAP、Kerberos、複製の RPC、SYSVOL の SMB と DFSR という複数の通信が必要です。ping の応答だけではこれらの通信が成立する保証にならないため、プロトコルと役割ごとに疎通を確かめます。

実機で確かめる：[4.3.1 昇格対象サーバーから DC 主要ポートへの到達性と時刻差を確認する](#ch24-observe-promo-ports-time)

<a id="ch24-reference-values" name="ch24-reference-values"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.1 役割の導入と昇格](#ch24-role-and-promotion)、[2.5 ディレクトリの作成とレプリカの取得](#ch24-directory-and-replicas)、[2.7 SYSVOL と DC のサービス](#ch24-sysvol-and-services)、[3.2 RODC の事前作成（ステージ済みの展開）](#ch24-staged-rodc)

本章で扱った展開サービス、前提検査・結果コード、レジストリ値、保存先制約、上限を一覧にまとめます。

| 項目 | 場所・識別子 | 既定値・仕様・上限 | 関連する節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| 展開実行サービス（`DsRoleSvc`） | DS Role Server サービス | 既定は手動開始。無効にすると昇格・降格・クローンが `0x80070422` で失敗 | [2.1.2節](#ch24-role-and-promotion-ca7dedc) | [4.2.2節](#ch24-screen-verify-20-01-a-section) |
| 前提検査イベントとログ | `DirectoryServices-Deployment/Operational`（ID `103`）、`%SystemRoot%\debug\dcpromoui.log`・`dcpromo.log`・`adprep\logs` | 既定で詳細記録が有効。段階ごとに参照ログを分ける | [2.3.1節](#ch24-promotion-prerequisites-c25a5c1) | [4.3.3節](#ch24-screen-verify-20-03-a-section)、[4.10.2節](#ch24-deployment-diagnosis-7503fc8) |
| 昇格・降格の終了コード | `1`〜`4` が成功（`0` ではない） | `1`/`2` = 成功、`3`/`4` = 非致命的警告（DNS 委任警告など）付きの成功 | [2.6.2節](#ch24-dns-delegation-e529df4)、[3.1.5節](#ch24-deployment-inputs-69ece57) | [4.10.3節](#ch24-deployment-diagnosis-30a2335) |
| SYSVOL 提供準備フラグ（`SysVolReady`） | `HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` | `1` で SYSVOL/NETLOGON 共有と DC 広告が有効（DFSR 状態 `4` = Normal と対応） | [2.7.2節](#ch24-sysvol-and-services-3a39bcb) | [4.6.4節](#ch24-screen-verify-20-06-a-section)、[4.6.1節](#ch24-observe-sysvol-init-events) |
| DB・ログ・SYSVOL の保存先条件 | 既定 `%SystemRoot%\NTDS`・`%SystemRoot%\SYSVOL` | NTFS のローカル固定ボリュームが必要（ReFS は非サポート）。IFM 作成時は `%TMP%` のドライブに DB の 110% 以上の空き容量が必要 | [3.1.3節](#ch24-deployment-inputs-7234ae1) | [4.8.1節](#ch24-screen-verify-20-05-a-section)、[4.6.3節](#ch24-observe-ntds-sysvol-acl) |
| DC ごとのオブジェクト作成上限（DNT） | `2^31 - 255`（`2,147,483,393` 件）、rootDSE `approximateHighestInternalObjectID` | IFM 昇格は作成元 DC の DNT を引き継ぐ（リセットにはネットワーク昇格が必要） | [2.5.15節](#ch24-directory-and-replicas-0ed7e51) | —（IFM の作成と指定パラメーターは[4.8.1節](#ch24-screen-verify-20-05-a-section)・[4.2.5節](#ch24-observe-install-addsdc-params)） |
| RODC アカウントの識別（`primaryGroupID` / UAC） | `primaryGroupID = 521`、`PARTIAL_SECRETS_ACCOUNT`（`0x4000000`） | ステージ済み未使用状態は `ACCOUNTDISABLE`（`0x2`）付き、専用 `krbtgt_<番号>` とリンク | [3.2.1節](#ch24-staged-rodc-e226efa) | [4.7.3節](#ch24-screen-verify-20-07-a-section)、[4.7.2節](#ch24-observe-rodc-prp-usage) |
| Adprep 準備リビジョンとスキーマ版（2025） | `CN=ActiveDirectoryUpdate`（`DomainUpdates` / `ForestUpdates`）の `revision`、スキーマ `objectVersion` | Windows Server 2025 準備完了時は `revision = 18`、スキーマ `objectVersion = 91`（Sch89〜Sch91） | [2.4.3節](#ch24-permissions-and-adprep-27561d6) | [4.4.2節](#ch24-observe-child-adprep-revisions)、[4.4.1節](#ch24-observe-ws2025-dc-props) |
| サーバー役割値と SYSVOL 初期同期イベント | `Win32_ComputerSystem.DomainRole`、`DFS Replication` ログ | `DomainRole` は `3`（メンバーサーバー）・`4`（通常 DC）・`5`（PDC）。DFSR 初期同期は `4614`（待機）→`4604`（追加 DC 完了、最初の DC は `4602`） | [2.1.1節](#ch24-role-and-promotion-3e7d269)、[2.7.2節](#ch24-sysvol-and-services-3a39bcb) | [4.2.2節](#ch24-screen-verify-20-01-a-section)、[4.6.1節](#ch24-observe-sysvol-init-events) |
| Windows Server 2025 の既定保護・名前上限 | LDAP 署名・`BlockNetBIOSDiscovery`・NetBIOS ドメイン名 | 新規展開は LDAP サーバー署名必須・クライアント暗号化既定、`BlockNetBIOSDiscovery = TRUE` 既定。NetBIOS ドメイン名は最大 `15` 文字 | [2.5.5節](#ch24-directory-and-replicas-f3eb5de)、[3.3.1節](#ch24-version-differences-b6618a6) | — |

<a id="ch24-hands-on" name="ch24-hands-on"></a>

## 4. 実機で確かめる：昇格・IFM・SYSVOL・降格の動作と違い

<a id="ch24-ho-tools" name="ch24-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

最後の DC 判定の比較には別フォレスト `contoso.net`（DC：`fdc01`・`fdc02`、`fdc01` が全操作マスターを保持）を使います。複数の機能にまたがる症状は、[第70章](70-troubleshooting-diagnostics.md#ch70-overview)の切り分けから確認できます。

本章の確認で扱う状態変更操作と一時出力先は次のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 役割の導入、昇格、降格、RODC の事前作成 | DNS、複製、SYSVOL、DC としての役割が変わります。降格の強制除去ではほかの DC にメタデータが残る場合があります。 | 昇格を取り消すときは正常な降格を優先し、DNS、複製、事前作成したアカウントの残りを点検します。最後の DC を降格すればそのドメインがなくなるため、同じ手戻しにはできません。 |
| IFM メディアの作成 | 書き込み可能な DC のメディアは、ディレクトリの機密データを含みます。 | 作業場所とアクセス権を先に決め、試験後は組織の媒体管理ルールに従って作業用のメディアを破棄します。通常の共有に置いたり、メディアを DB の書き戻しに使ったりしません。 |
| DNS クライアント設定や W32Time の一時変更 | 対象サーバーの名前解決や `dcdiag` の Services テスト結果が一時的に変わります。 | 変更前の設定値を控えておき、確認直後に元の DNS アドレスおよびサービス稼働状態へ戻します。 |

| オブジェクト・フォルダー名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `C:\IFM` | IFM メディア出力用ローカルフォルダー | [4.8.1節](#ch24-screen-verify-20-05-a-section) | 4.8.1節（`finally` で権限付与後に削除） |
| `rodc02`（および専用 `krbtgt_<番号>`） | 事前作成 RODC コンピューターアカウント | [4.7.3節](#ch24-screen-verify-20-07-a-section) | 4.7.3節（`dsa.msc` で削除し、残存 Server オブジェクトと `krbtgt_<番号>` の有無を PowerShell で確認） |

<a id="ch24-observe-role-and-promotion" name="ch24-observe-role-and-promotion"></a>

### 4.2 サーバーマネージャーの構成ウィザードと PowerShell で昇格設定と DC 登録を確認する

サーバー上の役割の状態と、ディレクトリに DC として登録された状態は別の情報です。[2.1節](#ch24-role-and-promotion)の違いを、各画面で確かめます。

構成ウィザードの選択がどの展開パラメーターに対応するかを確認します。構成ウィザードの各入力は ADDSDeployment コマンドレットの引数と 1対1に対応します（[3.1節](#ch24-deployment-inputs)）。

<a id="ch24-screen-verify-20-04-a-section" name="ch24-screen-verify-20-04-a-section"></a>

#### 4.2.1 構成ウィザードの入力とスクリプトの対応（展開構成）

[3.1.1節](#ch24-deployment-inputs-fb99ca4)の対応を確かめるため、Server Manager の AD DS 構成ウィザードを「前提条件の確認」まで進め、「View script」で生成されるスクリプトと比較します。

<a id="ch24-screen-verify-20-04-a" name="ch24-screen-verify-20-04-a"></a>

![画面24-1a 構成ウィザードの入力とスクリプトの対応（展開構成）](../images/captures/VERIFY-24-04-a.png)

**画面24-1a**　構成ウィザードの入力とスクリプトの対応（展開構成）

<a id="ch24-screen-verify-20-04-b" name="ch24-screen-verify-20-04-b"></a>

![画面24-1b 構成ウィザードの入力とスクリプトの対応（ドメインコントローラーオプション）](../images/captures/VERIFY-24-04-b.png)

**画面24-1b**　構成ウィザードの入力とスクリプトの対応（ドメインコントローラーオプション）

<a id="ch24-screen-verify-20-04-c" name="ch24-screen-verify-20-04-c"></a>

![画面24-1c 構成ウィザードの入力とスクリプトの対応（スクリプトの表示）](../images/captures/VERIFY-24-04-c.png)

**画面24-1c**　構成ウィザードの入力とスクリプトの対応（スクリプトの表示）

<a id="ch24-screen-verify-20-04-d" name="ch24-screen-verify-20-04-d"></a>

![画面24-1d 構成ウィザードの入力とスクリプトの対応（前提条件の確認）](../images/captures/VERIFY-24-04-d.png)

**画面24-1d**　構成ウィザードの入力とスクリプトの対応（前提条件の確認）

[画面24-1a](#ch24-screen-verify-20-04-a)〜[画面24-1d](#ch24-screen-verify-20-04-d)は、未昇格のメンバーサーバー（画面内は `SRV01`）の Server Manager から AD DS 構成ウィザードを開き、既存のドメインに DC を追加する設定で、前提条件の確認まで進めたところです。画面24-1a の Deployment Configuration では、「Add a domain controller to an existing domain」を選び、参加先のドメイン名を指定しています。資格情報の欄には、サインインしているユーザーが `(Current user)` として表示されます。[画面24-1b](#ch24-screen-verify-20-04-b)の Domain Controller Options では、DNS サーバーと GC にチェックがあり、RODC は外れています。GC は常に既定で選ばれ、DNS サーバーは、そのドメインの DC がすでに DNS を持っていれば既定で選ばれます[[11]](#ch24-ref-11)。サイト名は `Default-First-Site-Name` で、その下に DSRM のパスワードと確認の欄が続きます。

[画面24-1c](#ch24-screen-verify-20-04-c)は、Review Options のページの「View script」で開くスクリプトです。`Import-Module ADDSDeployment` に続いて `Install-ADDSDomainController` があり、次の引数が並びます。

- `-NoGlobalCatalog:$false`、`-CreateDnsDelegation:$false`、`-CriticalReplicationOnly:$false`
- `-DatabasePath "C:\WINDOWS\NTDS"`、`-LogPath "C:\WINDOWS\NTDS"`、`-SysvolPath "C:\WINDOWS\SYSVOL"`
- `-DomainName`、`-InstallDns:$true`、`-SiteName "Default-First-Site-Name"`
- `-NoRebootOnCompletion:$false`、`-Force:$true`

各ページの入力が引数になり、既定のままの値も省略せずに書かれていることがわかります。

Server Manager は、既定値が将来のバージョンで変わることがあるので、既定値に頼らずすべての引数に値を入れます。ただし、`-SafeModeAdministratorPassword` だけは例外で、スクリプトに含まれません[[11]](#ch24-ref-11)。

資格情報の `-Credential` もなく、複製元（`-ReplicationSourceDC`）と IFM（`-InstallationMediaPath`）の引数も現れません。複製元を「Any domain controller」のままにし、IFM を使わない設定だからです。

このスクリプトを実行すると、DSRM のパスワードは入力を求められます。

スクリプトは `tmp47ED.tmp` のような一時ファイルの名前で開かれ、役割のインストール（`Install-WindowsFeature`）は含まれないので、自動化に使うときは名前を `.ps1` に変え、役割のインストールを加える必要があります[[9]](#ch24-ref-9)。

画面24-1d の前提条件の確認では、`All prerequisite checks passed successfully. Click 'Install' to begin installation.` と表示され、静的 IP アドレスと DNS の委任についての 2件の警告が付きます。下の行の `If you click Install, the server automatically reboots at the end of the promotion operation.` のとおり、ここで Install を押すと昇格が始まり、昇格の結果にかかわらず最後にサーバーが再起動します[[11]](#ch24-ref-11)。昇格を始めずにウィザードを閉じるときは、Cancel を選んでください。

Server Manager の構成ウィザードは、ページを進めながら、展開の形態、対象のドメイン、DC のオプション、DNS、サイト、複製元、IFM のメディア、保存先、DSRM のパスワードなどを利用者から集めます。PowerShell では、これらを cmdlet の引数として指定します。ウィザードと cmdlet は同じ展開の処理を呼び出すので、ウィザードで選んだ設定は cmdlet の引数に置き換えられます（画面24-1c）。後で同じ構成を再現できるように、記録には、画面で選んだ設定か、既定値に任せたものか、引数で明示したものかを区別して残します。

<a id="ch24-screen-verify-20-01-a-section" name="ch24-screen-verify-20-01-a-section"></a>

#### 4.2.2 役割を導入しただけで昇格していないサーバーの状態

[2.1.1節](#ch24-role-and-promotion-3e7d269)の差を確かめるため、役割だけを導入したサーバー（`srv01`）と昇格済み DC（`dc02`）について、`AD-Domain-Services` の導入状態、`Win32_ComputerSystem.DomainRole`、およびディレクトリの DC 一覧を比較します。

```powershell
# 役割だけを導入したメンバー サーバー（srv01）上で確認
Get-WindowsFeature -Name AD-Domain-Services
(Get-CimInstance Win32_ComputerSystem).DomainRole
Get-ADDomainController -Filter { Name -eq 'srv01' } -Server 'dc01.ad.example.com'

# 昇格済みの DC（dc02）と比較
Get-WindowsFeature -Name AD-Domain-Services -ComputerName 'dc02.ad.example.com'
(Get-CimInstance Win32_ComputerSystem -ComputerName 'dc02.ad.example.com').DomainRole
Get-ADDomainController -Filter { Name -eq 'dc02' } -Server 'dc01.ad.example.com'
```

<a id="ch24-screen-verify-20-01-a" name="ch24-screen-verify-20-01-a"></a>

![画面24-2a 役割を導入しただけで昇格していないサーバーの状態](../images/captures/VERIFY-24-01-a.png)

**画面24-2a**　役割を導入しただけで昇格していないサーバーの状態

<a id="ch24-screen-verify-20-01-b" name="ch24-screen-verify-20-01-b"></a>

![画面24-2b 昇格済みの DC の状態](../images/captures/VERIFY-24-01-b.png)

**画面24-2b**　昇格済みの DC の状態

[画面24-2a](#ch24-screen-verify-20-01-a)〜[画面24-2c](#ch24-screen-verify-20-01-c)は、AD DS の役割を導入しただけのメンバーサーバー（画面内は `SRV01`）と、昇格済みの追加 DC（`DC02`）を比べたものです。メンバーサーバー（`SRV01`）の管理者 PowerShell で `Install-WindowsFeature -Name AD-Domain-Services -IncludeManagementTools` を実行すると、画面24-2a のように再起動不要（`Restart Needed` が `No`）で完了し、`InstallState` は `Installed` になります。しかし、`Win32_ComputerSystem` の `DomainRole` は `3`（メンバーサーバー）のままで、`Get-ADDomainController -Filter {Name -eq 'srv01'}` は何も返しません。一方、昇格済みの追加 DC（`DC02`）を確認した[画面24-2b](#ch24-screen-verify-20-01-b)では、`InstallState` は同じ `Installed` ですが、`DomainRole` は `4`（バックアップ DC＝PDC エミュレーター以外の DC）になり、`Get-ADDomainController` が `DC02` の `NTDS Settings` の DN、サイト、保持パーティションなどを返します。

<a id="ch24-screen-verify-20-01-c" name="ch24-screen-verify-20-01-c"></a>

![画面24-2c 昇格がまだであることを知らせる Server Manager の通知](../images/captures/VERIFY-24-01-c.png)

**画面24-2c**　昇格がまだであることを知らせる Server Manager の通知

画面24-2c はメンバーサーバー（画面内は `SRV01`）の Server Manager で、旗の通知に `Configuration required for Active Directory Domain Services at SRV01` と `Promote this server to a domain controller` のリンクが出ており、昇格がまだ行われていないことを示しています。役割の導入直後と昇格後でサーバーの状態は次のように変わります。

| 段階 | `AD-Domain-Services` | `Win32_ComputerSystem.DomainRole` | `Get-ADDomainController` |
| --- | --- | --- | --- |
| 昇格前（役割の導入のみ） | `Installed`（再起動不要） | `3`（メンバーサーバー） | 結果なし（ディレクトリ未登録） |
| 昇格後（DC 構成完了） | `Installed` | `4`（通常 DC）または `5`（PDC） | `NTDS Settings`・サイト・保持 NC が返る |

<a id="ch24-screen-verify-20-02-a-section" name="ch24-screen-verify-20-02-a-section"></a>

#### 4.2.3 Sites and Services で DC ごとの Server と NTDS Settings を見る

[2.1.3節](#ch24-role-and-promotion-cee9221)（[図24-2](#figure-24-installation-promotion-04)）で見た 3つのオブジェクトの結び付きを確かめるため、構成 NC にあるサイトの Server オブジェクト・`NTDS Settings` と、ドメイン NC の `OU=Domain Controllers` にあるコンピューターアカウント、および両者を結ぶ `serverReference` 属性を確認します。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
Get-ADObject -SearchBase "CN=Sites,$cfg" -LDAPFilter '(&(objectClass=server)(cn=DC02))' -Properties serverReference |
    Format-List DistinguishedName, serverReference
Get-ADComputer -Identity DC02 | Format-List Name, DistinguishedName, SamAccountName
```

<a id="ch24-screen-verify-20-02-a" name="ch24-screen-verify-20-02-a"></a>

![画面24-3a Sites and Services で DC ごとの Server と NTDS Settings を見る](../images/captures/VERIFY-24-02-a.png)

**画面24-3a**　Sites and Services で DC ごとの Server と NTDS Settings を見る

<a id="ch24-screen-verify-20-02-b" name="ch24-screen-verify-20-02-b"></a>

![画面24-3b Domain Controllers OU にある DC のコンピューターアカウント](../images/captures/VERIFY-24-02-b.png)

**画面24-3b**　Domain Controllers OU にある DC のコンピューターアカウント

<a id="ch24-screen-verify-20-02-c" name="ch24-screen-verify-20-02-c"></a>

![画面24-3c serverReference で Server オブジェクトとコンピューターアカウントを結ぶ](../images/captures/VERIFY-24-02-c.png)

**画面24-3c**　serverReference で Server オブジェクトとコンピューターアカウントを結ぶ

[画面24-3a](#ch24-screen-verify-20-02-a)は Active Directory Sites and Services（`dssite.msc`）で `Sites` > `Default-First-Site-Name` > `Servers` を開いたところで、各 DC（画面内は `DC01` と `DC02`）の下に複製 DSA を表す `NTDS Settings`（種類 `Domain Controller Settings`）が存在します。[画面24-3b](#ch24-screen-verify-20-02-b)は Active Directory Users and Computers（`dsa.msc`）の `Domain Controllers` OU で、`DC01` と `DC02` が `Computer`（DC Type は `GC`、Site は `Default-First-Site-Name`）として並んでいます。[画面24-3c](#ch24-screen-verify-20-02-c)では、構成 NC 側の Server オブジェクト `CN=DC02,CN=Servers,...` が持つ `serverReference` 属性の値が、ドメイン NC 側のコンピューターアカウント `CN=DC02,OU=Domain Controllers,...`（`SamAccountName : DC02$`）の DN と一致しており、[図24-2](#figure-24-installation-promotion-04)の参照関係が実機で確認できます。

<a id="ch24-observe-install-addsforest-params" name="ch24-observe-install-addsforest-params"></a>

#### 4.2.4 Install-ADDSForest の主要パラメーター定義（DomainName・ForestMode・DomainMode など）を確認する

[2.2.1節](#ch24-promotion-types-1a1c60c)と[3.1.1節](#ch24-deployment-inputs-fb99ca4)で示した入力項目に対応し、AD DS の役割を導入済みのサーバー（またはドメインコントローラー）の PowerShell で、新規フォレストを作成する `Install-ADDSForest` が受け取る主要パラメーター定義を確かめます。

```powershell
(Get-Command Install-ADDSForest).Parameters.Keys |
    Where-Object { $_ -in 'DomainName', 'ForestMode', 'DomainMode', 'InstallDns', 'DatabasePath', 'SysvolPath' } |
    Sort-Object
```

<a id="ch24-screen-verify-20-29" name="ch24-screen-verify-20-29"></a>

![画面24-4 ADDSDeployment モジュール Install-ADDSForest の主要パラメーター一覧](../images/captures/VERIFY-24-29.png)

**画面24-4**　ADDSDeployment モジュール Install-ADDSForest の主要パラメーター一覧

[画面24-4](#ch24-screen-verify-20-29)では、ルートドメイン名（`DomainName`）、初期の機能レベル（`ForestMode`・`DomainMode`。Windows Server 2025 では `Win2016` 以上、すなわち `Windows2016Forest` / `Windows2025Forest` などのみ有効）、DNS 導入（`InstallDns`）、保存先パス（`DatabasePath`・`SysvolPath`）が `Install-ADDSForest` の引数として定義されていることが確認できます（`-WhatIf` を付ければ実行前に既定値を含む引数の実効値を確認できます）。

<a id="ch24-observe-install-addsdc-params" name="ch24-observe-install-addsdc-params"></a>

#### 4.2.5 Install-ADDSDomainController の主要パラメーター（IFM・GC・RODC 指定）と DC 構成一覧を確認する

[2.2.3節](#ch24-promotion-types-10b4928)、[2.2.4節](#ch24-promotion-types-1b2051c)、[3.1.1節](#ch24-deployment-inputs-fb99ca4)で扱った選択肢を確かめるため、ドメインコントローラー上の PowerShell で、既存ドメインへ DC を追加する `Install-ADDSDomainController` の主要パラメーター（`InstallationMediaPath`・`NoGlobalCatalog`・`ReadOnlyReplica` など）と、現行ドメイン内の各 DC の構成一覧を対応付けます。

```powershell
(Get-Command Install-ADDSDomainController).Parameters.Keys |
    Where-Object { $_ -in 'DomainName', 'InstallDns', 'InstallationMediaPath', 'NoGlobalCatalog', 'ReadOnlyReplica' } |
    Sort-Object
Get-ADDomainController -Filter * |
    Select-Object HostName, IsGlobalCatalog, IsReadOnly, Site |
    Format-Table -AutoSize
```

<a id="ch24-screen-verify-20-31" name="ch24-screen-verify-20-31"></a>

![画面24-5 Install-ADDSDomainController の主要パラメーターとドメイン内 DC 構成一覧](../images/captures/VERIFY-24-31.png)

**画面24-5**　Install-ADDSDomainController の主要パラメーターとドメイン内 DC 構成一覧

[画面24-5](#ch24-screen-verify-20-31)のパラメーター一覧にある `NoGlobalCatalog`（既定 `$false`＝GC 有効）と `ReadOnlyReplica`（既定 `$false`＝書き込み可能 DC）の選択結果が、続く `Get-ADDomainController` の `IsGlobalCatalog` 列と `IsReadOnly` 列にそのまま表れています（`RODC01` のみ `IsReadOnly : True`）。また、初期データ取得で `InstallationMediaPath`（IFM）を指定するか省くかによって、昇格時の動作は次のように変わります。

| `InstallationMediaPath`（IFM）の指定 | 初期データの取り込み方法 | 既存 DC との通信・注意点 |
| --- | --- | --- |
| オフ（未指定・通常昇格） | 全パーティションをネットワーク経由で複製 | 転送量は増えるが、新 DC の DNT カウンターは新しく初期化される |
| オン（IFM メディアを指定） | `ntds.dit` / SYSVOL の初期コピーをローカル媒体から読み込み | 作成後の差分複製と構成確認に既存 DC との通信が必要。作成元 DC の DNT カウンターを引き継ぐ |

昇格完了後は[2.8.1節](#ch24-dc-readiness-535432c)の表に従い、この一覧の配置・役割に加えて複製・SYSVOL・DNS 広告が揃っていることを確かめてから、運用へ組み込んでください。

<a id="ch24-observe-promotion-prerequisites" name="ch24-observe-promotion-prerequisites"></a>

### 4.3 昇格前の前提検査とポート・時刻到達性を確認する

[2.3節](#ch24-promotion-prerequisites)に示した前提検査のコマンドを一覧にし、DNS の設定が検査結果にどう表れるかを確かめます。

<a id="ch24-observe-promo-ports-time" name="ch24-observe-promo-ports-time"></a>

#### 4.3.1 昇格対象サーバーから DC 主要ポートへの到達性と時刻差を確認する

[2.3.3節](#ch24-promotion-prerequisites-c42ca04)と[3.4節](#ch24-promotion-prerequisites-24d84c0)（[図24-16](#figure-24-installation-promotion-05)）で挙げた通信要件を確かめます。昇格前のメンバーサーバーから既存 DC の主要 TCP ポート（53・88・135・389・445・3268・9389）への疎通と、`w32tm /stripchart` による [NTP](../GLOSSARY.md#term-ntp) 時刻差（UDP 123）を確認します。

```powershell
@(53, 88, 135, 389, 445, 3268, 9389) | ForEach-Object {
    $r = Test-NetConnection 'dc01.ad.example.com' -Port $_ -WarningAction SilentlyContinue
    [pscustomobject]@{ Target = 'dc01'; Port = $_; TcpSucceeded = $r.TcpTestSucceeded }
} | Format-Table -AutoSize
w32tm /stripchart /computer:dc01.ad.example.com /dataonly /samples:3
```

<a id="ch24-screen-verify-20-22" name="ch24-screen-verify-20-22"></a>

![画面24-6 メンバーサーバーから DC 主要 7ポートへの TCP 到達性と w32tm /stripchart 時刻差](../images/captures/VERIFY-24-22.png)

**画面24-6**　メンバーサーバーから DC 主要 7ポートへの TCP 到達性と w32tm /stripchart 時刻差

[画面24-6](#ch24-screen-verify-20-22)では、DNS（`53`）、Kerberos（`88`）、RPC エンドポイントマッパー（`135`）、LDAP（`389`）、SMB/SYSVOL（`445`）、GC（`3268`）、ADWS（`9389`）の7ポートすべてで `TcpSucceeded : True` となり、下段の `w32tm /stripchart` でも DC との時刻差が `+00.001s`（約1ミリ秒）に収まっています。なお、実際のディレクトリ複製や DFSR では TCP 135 の後に動的 RPC ポート範囲（既定 49152〜65535）も使われるため、ファイアウォールがある環境では動的 RPC 範囲の許可もあわせて確認してください。

<a id="ch24-screen-verify-20-09-section" name="ch24-screen-verify-20-09-section"></a>

#### 4.3.2 ADDSDeployment の cmdlet と昇格形態の対応

[2.3.1節](#ch24-promotion-prerequisites-c25a5c1)の対応を確かめるため、ADDSDeployment モジュールが提供するコマンドを一覧にします。

```powershell
Get-Module -ListAvailable -Name ADDSDeployment | Format-Table Name, Version, ModuleType
Get-Command -Module ADDSDeployment | Sort-Object Name | Format-Table Name, CommandType
```

<a id="ch24-screen-verify-20-09" name="ch24-screen-verify-20-09"></a>

![画面24-7 ADDSDeployment の cmdlet と昇格形態の対応](../images/captures/VERIFY-24-09.png)

**画面24-7**　ADDSDeployment の cmdlet と昇格形態の対応

DC の管理者 PowerShell で `ADDSDeployment` モジュールの情報と cmdlet の一覧を確認すると、[画面24-7](#ch24-screen-verify-20-09)のように表示されます。`Get-Module -ListAvailable` は、Name が `ADDSDeployment`、Version が `1.0.0.0`、ModuleType が `Manifest` のモジュールを返し、`Get-Command -Module ADDSDeployment` は 10個の cmdlet を返します。

昇格と降格の cmdlet は 4つあり、それぞれに前提を検査する cmdlet があります。

| 昇格・降格の cmdlet | 対象 | 前提を検査する cmdlet |
| --- | --- | --- |
| `Install-ADDSForest` | 新しいフォレスト | `Test-ADDSForestInstallation` |
| `Install-ADDSDomain` | 既存のフォレストの新しいドメイン | `Test-ADDSDomainInstallation` |
| `Install-ADDSDomainController` | 既存のドメインへの DC の追加 | `Test-ADDSDomainControllerInstallation` |
| `Uninstall-ADDSDomainController` | 降格 | `Test-ADDSDomainControllerUninstallation` |

RODC のアカウントの事前作成にも、`Add-ADDSReadOnlyDomainControllerAccount` と `Test-ADDSReadOnlyDomainControllerAccountCreation` の組があります。展開の形態ごとに、実行する cmdlet と検査する cmdlet が 1組ずつ用意されていることがわかります。

<a id="ch24-screen-verify-20-03-a-section" name="ch24-screen-verify-20-03-a-section"></a>

#### 4.3.3 昇格の前提確認を正常時と DNS 誤設定で比べる

> [!WARNING]
> 後半の DNS 誤設定の比較では `Set-DnsClientServerAddress` で実行サーバーの参照先 DNS を一時変更します。リモート接続が切れない分離環境で行い、`finally` ブロックで元の DNS 設定（DHCP 自動取得か固定 DNS かも含めて）へ直ちに戻してください。正常時の確認だけを行う場合は、前半の読み取り・検査コマンドのみを実行してください。

[2.3.1節](#ch24-promotion-prerequisites-c25a5c1)と[2.3.3節](#ch24-promotion-prerequisites-c42ca04)の前提検査を確かめるため、正常な DNS 参照時と、AD ゾーンを持たない DNS へ一時的に切り替えた場合で `Test-ADDSDomainControllerInstallation` の結果を比べます。

```powershell
# 1) 正常時：AD DS が使用するポートの空き確認と前提検査
@(Get-NetTCPConnection -State Listen -LocalPort 88, 389, 636, 3268, 3269 -ErrorAction SilentlyContinue).Count
$dsrm = Read-Host -Prompt 'DSRM Password' -AsSecureString
Test-ADDSDomainControllerInstallation -DomainName 'ad.example.com' -SafeModeAdministratorPassword $dsrm |
    Format-List Status, Message

# 2) DNS 誤設定時との比較と復元（有効な IPv4 アダプターを特定し、DHCP か固定 DNS かも保持して戻す）
$nic = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -or $_.IPv4Address } | Select-Object -First 1
$idx = $nic.InterfaceIndex
$regPath = "HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\$($nic.NetAdapter.InterfaceGuid)"
$staticNameServer = (Get-ItemProperty -Path $regPath -Name NameServer -ErrorAction SilentlyContinue).NameServer
$orig = (Get-DnsClientServerAddress -InterfaceIndex $idx -AddressFamily IPv4 -ErrorAction Stop).ServerAddresses
Set-DnsClientServerAddress -InterfaceIndex $idx -ServerAddresses '203.0.113.53'
try {
    Test-ADDSDomainControllerInstallation -DomainName 'ad.example.com' -SafeModeAdministratorPassword $dsrm |
        Format-List Status, Message
} finally {
    if ([string]::IsNullOrEmpty($staticNameServer)) {
        Set-DnsClientServerAddress -InterfaceIndex $idx -ResetServerAddresses
    } else {
        Set-DnsClientServerAddress -InterfaceIndex $idx -ServerAddresses $orig
    }
}
Resolve-DnsName '_ldap._tcp.dc._msdcs.ad.example.com' -Type SRV | Where-Object Type -eq 'SRV' | Format-Table
```

<a id="ch24-screen-verify-20-03-a" name="ch24-screen-verify-20-03-a"></a>

![画面24-8a 昇格の前提確認を正常時と DNS 誤設定で比べる（正常時）](../images/captures/VERIFY-24-03-a.png)

**画面24-8a**　昇格の前提確認を正常時と DNS 誤設定で比べる（正常時）

<a id="ch24-screen-verify-20-03-b" name="ch24-screen-verify-20-03-b"></a>

![画面24-8b 昇格の前提確認を正常時と DNS 誤設定で比べる（DNS 誤設定時）](../images/captures/VERIFY-24-03-b.png)

**画面24-8b**　昇格の前提確認を正常時と DNS 誤設定で比べる（DNS 誤設定時）

AD DS の役割だけを導入した未昇格のサーバーで、正常な DNS 参照のまま `Test-ADDSDomainControllerInstallation` を実行した結果が[画面24-8a](#ch24-screen-verify-20-03-a)です。先頭の `Get-NetTCPConnection` は AD DS が使う 88・389・636・3268・3269番ポートを待ち受けている別プロセス（[Active Directory Lightweight Directory Services](../GLOSSARY.md#term-ad-lds)（AD LDS）など）がないことを確かめたもので、件数は `0` です。

続く検査では、`VerifyAdminTrustedForDelegation`、`VerifyADPrepPrerequisites`、`VerifyOutboundReplicationEnabled` の 3つの検査と、本処理の検査結果を示す `Operation completed successfully` の 4項目がすべて `Success` となり（各テストの意味は2.3.1節を参照）、静的 IP アドレスと DNS 委任の 2件の `Warning` が表示されています（DNS 委任の警告は[2.6.2節](#ch24-dns-delegation-e529df4)）。

一方、参照先 DNS を AD ゾーンを持たない `203.0.113.53` に変えて同じ検査を実行した[画面24-8b](#ch24-screen-verify-20-03-b)では、DC の SRV レコードを解決できないため `Verification of user credential permissions failed. An Active Directory domain controller ... could not be contacted.` の `Error` 1件だけで検査が止まります。元の DNS アドレスへ戻した後半では、`_ldap._tcp.dc._msdcs` の SRV レコードが正常に返っています。

| 参照先 DNS の状態 | `_ldap._tcp.dc._msdcs` の解決 | `Test-ADDSDomainControllerInstallation` の結果 |
| --- | --- | --- |
| 正常（AD ゾーンを引ける DNS） | 既存 DC の SRV レコードが返る | 前提検査 4項目が `Success`（警告のみ）で昇格可能 |
| 誤設定（AD ゾーンを持たない DNS） | 名前解決に失敗 | `An Active Directory domain controller ... could not be contacted` で即座に `Error` |

<a id="ch24-observe-adprep-and-domain-config" name="ch24-observe-adprep-and-domain-config"></a>

### 4.4 adprep 更新リビジョン・既定コンテナー・操作マスターとドメイン構成を確認する

<a id="ch24-observe-ws2025-dc-props" name="ch24-observe-ws2025-dc-props"></a>

#### 4.4.1 各 DC の OS・スキーマ91・機能レベル・DB ページサイズを一覧で確認する

[2.5.19節](#ch24-directory-and-replicas-3a2a428)と[3.3.1節](#ch24-version-differences-b6618a6)の違いを確かめるため、ドメインコントローラー（または RSAT 導入済み管理端末）の PowerShell から、フォレストのスキーマ版（`91`）・機能レベルと、全 DC の OS を並べて確認します。あわせて、`NTDS Settings` の `msDS-JetDBPageSize` で、新規昇格（`32768`）とインプレースアップグレード（`8192`）の差を確かめます。

```powershell
$sch = (Get-ADRootDSE).schemaNamingContext
"Schema objectVersion: $((Get-ADObject $sch -Properties objectVersion).objectVersion) / ForestMode: $((Get-ADForest).ForestMode) / DomainMode: $((Get-ADDomain).DomainMode)"
Get-ADDomainController -Filter * | Sort-Object Name | ForEach-Object {
    $n = Get-ADObject $_.NTDSSettingsObjectDN -Properties msDS-JetDBPageSize
    [pscustomobject]@{ DC = $_.Name; OS = $_.OperatingSystem; PageSize = $n.'msDS-JetDBPageSize' }
} | Format-Table -AutoSize
```

<a id="ch24-screen-verify-20-20" name="ch24-screen-verify-20-20"></a>

![画面24-9 スキーマ 91・機能レベル 2016 と全 DC の OS・msDS-JetDBPageSize 一覧](../images/captures/VERIFY-24-20.png)

**画面24-9**　スキーマ 91・機能レベル 2016 と全 DC の OS・msDS-JetDBPageSize 一覧

[画面24-9](#ch24-screen-verify-20-20)では、全 5台の `OS` がすべて `Windows Server 2025 Datacenter` であるにもかかわらず、新規に昇格した 4台（`DC01`・`DC02`・`DC03`・`RODC01`）は `PageSize : 32768`（32KB 対応 DB、8KB シミュレーション稼働中）、以前の OS からインプレースアップグレードした 1台は `PageSize : 8192`（8KB DB のまま）に分かれています。DC の入れ替え方式（新規昇格＋旧 DC 降格 vs インプレースアップグレード）が将来の 32KB ページ有効化可否に直接影響することがこの一覧から確認できます。

<a id="ch24-observe-child-adprep-revisions" name="ch24-observe-child-adprep-revisions"></a>

#### 4.4.2 子ドメインの DomainUpdates とフォレストの ForestUpdates の ActiveDirectoryUpdate リビジョンを確認する

[2.4.2節](#ch24-permissions-and-adprep-433625e)と[2.4.3節](#ch24-permissions-and-adprep-27561d6)の準備完了を確かめるため、ドメインコントローラー（または RSAT 導入済み管理端末）の PowerShell から、ドメインごとの準備状態を表す `CN=ActiveDirectoryUpdate,CN=DomainUpdates,CN=System,<ドメインNC>` と、フォレスト全体の準備状態を表す `CN=ActiveDirectoryUpdate,CN=ForestUpdates,<構成NC>` の `revision` 値を確認します。

```powershell
Get-ADObject "CN=ActiveDirectoryUpdate,CN=DomainUpdates,CN=System,$((Get-ADRootDSE).defaultNamingContext)" `
    -Properties revision, whenChanged | Format-List Name, revision, whenChanged
Get-ADObject "CN=ActiveDirectoryUpdate,CN=ForestUpdates,$((Get-ADRootDSE).configurationNamingContext)" `
    -Properties revision, whenChanged | Format-List Name, revision, whenChanged
```

<a id="ch24-screen-verify-20-26" name="ch24-screen-verify-20-26"></a>

![画面24-10 DomainUpdates および ForestUpdates の ActiveDirectoryUpdate revision 値](../images/captures/VERIFY-24-26.png)

**画面24-10**　DomainUpdates および ForestUpdates の ActiveDirectoryUpdate revision 値

[画面24-10](#ch24-screen-verify-20-26)では、`DomainUpdates`（`domainprep` の記録先）と `ForestUpdates`（`forestprep` の記録先）のどちらも Windows Server 2025 に対応する `revision : 18` となっています。既存の DC をインプレースアップグレードする前に手動で `adprep /forestprep` と `adprep /domainprep` を実行した後は、すべてのドメインと DC へこの `revision` 値が複製されたことを確かめてから、OS をアップグレードしてください。

<a id="ch24-observe-default-containers-gpo" name="ch24-observe-default-containers-gpo"></a>

#### 4.4.3 既定のコンテナーと既定 GPO のリンク先を確認する

[2.5.3節](#ch24-directory-and-replicas-9699ef2)で述べた既定の構成を確かめるため、ドメインコントローラー（または `ActiveDirectory`・`GroupPolicy` モジュールを導入した管理端末）の PowerShell から、ドメインの既定コンテナー（`Users`・`Computers`・`Domain Controllers`）と、ドメインルートおよび `OU=Domain Controllers` にリンクされた既定 GPO（`Default Domain Policy`・`Default Domain Controllers Policy`）を確認します。

```powershell
Get-ADDomain | Format-List UsersContainer, ComputersContainer, DomainControllersContainer
(Get-GPInheritance -Target 'DC=ad,DC=example,DC=com').GpoLinks | Format-Table DisplayName, Enabled, Order -AutoSize
(Get-GPInheritance -Target 'OU=Domain Controllers,DC=ad,DC=example,DC=com').GpoLinks | Format-Table DisplayName, Enabled, Order -AutoSize
```

<a id="ch24-screen-verify-20-15" name="ch24-screen-verify-20-15"></a>

![画面24-11 既定コンテナーとドメイン・Domain Controllers OU の既定 GPO リンク](../images/captures/VERIFY-24-15.png)

**画面24-11**　既定コンテナーとドメイン・Domain Controllers OU の既定 GPO リンク

[画面24-11](#ch24-screen-verify-20-15)では、`Users` と `Computers` が `CN=` コンテナー（GPO の直接リンク不可）、`Domain Controllers` が `OU=` であり、ドメインルートの順序 1 に `Default Domain Policy`、`OU=Domain Controllers` の順序 1 に `Default Domain Controllers Policy` がリンクされています。

<a id="ch24-observe-child-domain-sid-trust-fsmo" name="ch24-observe-child-domain-sid-trust-fsmo"></a>

#### 4.4.4 子ドメインのドメイン SID・操作マスター3役割および親ドメインとのフォレスト内信頼を確認する

[2.5.6節](#ch24-directory-and-replicas-577699b)と[2.5.7節](#ch24-directory-and-replicas-2c7065b)の内容を確かめるため、子ドメインの昇格で作られる独自のドメイン SID、ドメイン単位の 3つの操作マスター、および親ドメインとの双方向フォレスト内信頼を確認します。

```powershell
$d = Get-ADDomain -Server 'eu.ad.example.com'
[pscustomobject]@{
    DNSRoot   = $d.DNSRoot
    DomainSID = $d.DomainSID
    PDC       = $d.PDCEmulator
    RID       = $d.RIDMaster
    Infra     = $d.InfrastructureMaster
} | Format-List
Get-ADTrust -Filter * -Server 'eu.ad.example.com' | Format-Table Name, Direction, TrustType, IntraForest -AutoSize
```

<a id="ch24-screen-verify-20-25" name="ch24-screen-verify-20-25"></a>

![画面24-12 子ドメインの DomainSID・PDC/RID/Infra 所有者と親ドメインとの IntraForest 信頼](../images/captures/VERIFY-24-25.png)

**画面24-12**　子ドメインの DomainSID・PDC/RID/Infra 所有者と親ドメインとの IntraForest 信頼

[画面24-12](#ch24-screen-verify-20-25)では、子ドメイン（画面内は `emea.ad...`）が親ドメインとは別の固有 `DomainSID` を持ち、ドメインの 3役割（`PDC`・`RID`・`Infra`）を子ドメインの最初の DC が保持していることが分かります。下段の `Get-ADTrust` では、親ドメインに対して `Direction : BiDirectional`、`TrustType : Uplevel`、`IntraForest : True` の双方向推移的信頼が昇格処理によって自動作成されていることが確認できます（[図24-6](#figure-24-installation-promotion-08)の段階 3 に対応）。

<a id="ch24-observe-forest-domain-roleholders" name="ch24-observe-forest-domain-roleholders"></a>

#### 4.4.5 メンバーサーバーからフォレスト・ドメイン機能レベルと全 FSMO 所有者を確認する

[2.4.2節](#ch24-permissions-and-adprep-433625e)の事前確認や[2.8.1節](#ch24-dc-readiness-535432c)の確認項目として、メンバーサーバーからフォレスト・[ドメイン機能レベル](../GLOSSARY.md#term-dfl)と 5つの FSMO 役割の現在の担当 DC を確かめます。

```powershell
Get-ADForest | Select-Object Name, ForestMode, SchemaMaster, DomainNamingMaster | Format-List
Get-ADDomain | Select-Object DNSRoot, DomainMode, PDCEmulator, RIDMaster, InfrastructureMaster | Format-List
```

<a id="ch24-screen-verify-20-24" name="ch24-screen-verify-20-24"></a>

![画面24-13 Get-ADForest および Get-ADDomain による機能レベルと 5役割所有者一覧](../images/captures/VERIFY-24-24.png)

**画面24-13**　Get-ADForest および Get-ADDomain による機能レベルと 5役割所有者一覧

[画面24-13](#ch24-screen-verify-20-24)では、`ForestMode` と `DomainMode` がともに Windows Server 2025 DC の昇格要件である `2016` を満たしており、フォレストの 2役割（`SchemaMaster`・`DomainNamingMaster`）とドメインの 3役割（`PDCEmulator`・`RIDMaster`・`InfrastructureMaster`）のすべてが `DC01` に配置されていることが確認できます。昇格や Adprep の前には、この一覧にある操作マスター保持 DC が稼働してネットワーク到達可能であることを確かめてください。

<a id="ch24-observe-dc-identity-nc-dns" name="ch24-observe-dc-identity-nc-dns"></a>

### 4.5 DC 固有の識別子・NC 保有・RID プールと DNS 広告を確認する

<a id="ch24-observe-dc-identifiers" name="ch24-observe-dc-identifiers"></a>

#### 4.5.1 DC 固有の識別子と SPN・DSA GUID CNAME の対応を確認する

[2.5.11節](#ch24-directory-and-replicas-25ca8a3)と[2.8.1節](#ch24-dc-readiness-535432c)で扱った固有識別子を確かめるため、各 DC の `InvocationId`（データベース コピーごとの識別子）が DC ごとに異なることと、`NTDS Settings` の `objectGUID`（DSA GUID）が、`_msdcs` の CNAME、`ldap/<GUID>._msdcs...` などの SPN、`repadmin /showrepl` の `DSA object GUID` と一致することを確認します。

```powershell
Get-ADDomainController -Filter * | Sort-Object Name | Format-Table Name, Site, InvocationId -AutoSize
$g = (Get-ADObject (Get-ADDomainController dc02).NTDSSettingsObjectDN -Properties objectGUID).objectGUID
"DC02 DSA GUID: $g"
Resolve-DnsName "$g._msdcs.ad.example.com" -Type CNAME -DnsOnly | Format-Table Name, Type, NameHost -AutoSize
setspn -L DC02 | Select-String 'E3514235|HOST/|ldap/' | Select-Object -First 8
repadmin /showrepl dc02.ad.example.com | Select-String 'DSA Object GUID|DSA invocationID' | Select-Object -First 4
```

<a id="ch24-screen-verify-20-12" name="ch24-screen-verify-20-12"></a>

![画面24-14 DC ごとの InvocationId と追加 DC の DSA GUID・CNAME・SPN・showrepl の対応](../images/captures/VERIFY-24-12.png)

**画面24-14**　DC ごとの InvocationId と追加 DC の DSA GUID・CNAME・SPN・showrepl の対応

[画面24-14](#ch24-screen-verify-20-12)では、書き込み可能な DC がそれぞれ異なる `InvocationId` を持ち（RODC の `RODC01` は `00000000-...`）、`DC02` の DSA GUID（`85daf1ae-...`）が `_msdcs` の CNAME、`setspn -L DC02` の `ldap/<GUID>._msdcs...`、`repadmin /showrepl` の `DSA object GUID` の 3か所で一致しています。昇格が完了すると、これら 3つがそろって DC 間複製の名前解決と Kerberos 認証を支えます。

<a id="ch24-observe-rid-set" name="ch24-observe-rid-set"></a>

#### 4.5.2 DC ごとの RID Set と RidManager テストを確認する

[2.5.13節](#ch24-directory-and-replicas-7be0091)の前提を確かめるため、1台目のドメインコントローラー（`dc01`）上の管理者 PowerShell で、ドメインの RID マスターと、`OU=Domain Controllers` 配下に置かれた各書き込み可能 DC の `rIDSet` オブジェクト、および `dcdiag /test:ridmanager /v` の割り当て範囲を確認します。

```powershell
Get-ADDomain | Format-List RIDMaster
Get-ADObject -SearchBase 'OU=Domain Controllers,DC=ad,DC=example,DC=com' -LDAPFilter '(objectClass=rIDSet)' `
    -Properties rIDAllocationPool, rIDNextRID |
    Select-Object @{ n = 'DC'; e = { ($_.DistinguishedName -split ',')[1] } }, rIDNextRID |
    Format-Table -AutoSize
dcdiag /s:dc01.ad.example.com /test:ridmanager /v |
    Select-String 'rIDAllocationPool|rIDNextRID|passed test RidManager'
```

<a id="ch24-screen-verify-20-14" name="ch24-screen-verify-20-14"></a>

![画面24-15 書き込み可能 DC ごとの rIDSet 一覧と dcdiag RidManager の結果](../images/captures/VERIFY-24-14.png)

**画面24-15**　書き込み可能 DC ごとの rIDSet 一覧と dcdiag RidManager の結果

[画面24-15](#ch24-screen-verify-20-14)では、書き込み可能な DC の下にそれぞれ `rIDSet` があり、`RODC01` の下には `rIDSet` がありません（RODC は自分でセキュリティプリンシパルを作成しないためです。なお、`rIDNextRID` は複製されない属性のため、照会先の `DC01` 以外の行は `0` と表示されます）。下段の `dcdiag /test:ridmanager /v` では、次期範囲の `rIDAllocationPool`（`4100 to 4599`）と発行位置の `rIDNextRID`（`1429`）が表示され、`passed test RidManager` となっています。`1429` は、DC が現在 RID を発行している範囲の中の値です（各属性の内訳は[第14章 2.4.2節](14-operations-masters.md#ch14-rid-master-1597eaf)を参照）。

<a id="ch24-observe-gc-excludes-dns-appnc" name="ch24-observe-gc-excludes-dns-appnc"></a>

#### 4.5.3 DC が持つ Master NC 一覧と GC 部分レプリカに DNS アプリケーション NC が含まれないことを確認する

[2.5.10節](#ch24-directory-and-replicas-3b22f29)と[2.5.14節](#ch24-directory-and-replicas-6909462)の区別を確かめるため、GC と DNS サーバーを兼ねるルートドメインのドメインコントローラー上で、`nTDSDSA` オブジェクトの `msDS-HasMasterNCs` と `hasPartialReplicaNCs` を比べ、DNS 用のアプリケーション NC が GC の部分レプリカには含まれないことを確認します。

```powershell
$ntds = Get-ADObject (Get-ADRootDSE).dsServiceName -Properties msDS-HasMasterNCs, hasPartialReplicaNCs, options
'=== Master NCs ==='
$ntds.'msDS-HasMasterNCs'
'=== Partial Replica NCs (GC) ==='
$ntds.hasPartialReplicaNCs
'GC bit: ' + (($ntds.options -band 1) -eq 1)
```

<a id="ch24-screen-verify-20-23" name="ch24-screen-verify-20-23"></a>

![画面24-16 GC 有効 DC の msDS-HasMasterNCs と hasPartialReplicaNCs（DNS AppNC は GC 対象外）](../images/captures/VERIFY-24-23.png)

**画面24-16**　GC 有効 DC の msDS-HasMasterNCs と hasPartialReplicaNCs（DNS AppNC は GC 対象外）

[画面24-16](#ch24-screen-verify-20-23)では、`GC bit: True` のルートドメイン DC において、`Master NCs` には構成・スキーマ・自ドメイン NC に加えて `ForestDnsZones` と `DomainDnsZones` の 2つのアプリケーション NC が含まれる一方、`Partial Replica NCs (GC)` には子ドメインのドメイン NC だけが含まれ、子ドメイン側の `DomainDnsZones` アプリケーション NC は含まれていません。GC を有効にしてもアプリケーション NC は複製されません。そのため、最後の DC の降格時（[2.9.4節](#ch24-dc-demotion-3c8d5ce)）や DNS 冗長化ではアプリケーション NC のレプリカ配置を個別に確認してください。

<a id="ch24-observe-promo-dns" name="ch24-observe-promo-dns"></a>

#### 4.5.4 昇格後の AD 統合 DNS ゾーンと PDC・DC SRV 登録を確認する

[2.6.1節](#ch24-dns-delegation-37faa26)・[2.6.3節](#ch24-dns-delegation-fff3a4d)および確認項目（[2.8.1節](#ch24-dc-readiness-535432c)）として、DNS サーバーを兼ねるドメインコントローラー上の管理者 PowerShell で、AD 統合 DNS ゾーン（ドメインゾーンと `_msdcs` ゾーン）の複製範囲と、PDC・全 DC の `_ldap._tcp` SRV レコード登録を確かめます。

```powershell
Get-DnsServerZone | Where-Object { $_.ZoneName -like '*ad.example.com' } |
    Format-Table ZoneName, IsDsIntegrated, ReplicationScope, DirectoryPartitionName -AutoSize
Resolve-DnsName '_ldap._tcp.pdc._msdcs.ad.example.com' -Type SRV -DnsOnly |
    Where-Object Type -eq 'SRV' | Format-Table Name, NameTarget, Port -AutoSize
Resolve-DnsName '_ldap._tcp.dc._msdcs.ad.example.com' -Type SRV -DnsOnly |
    Where-Object Type -eq 'SRV' | Format-Table Name, NameTarget, Port -AutoSize
```

<a id="ch24-screen-verify-20-18" name="ch24-screen-verify-20-18"></a>

![画面24-17 AD 統合 DNS ゾーンの複製範囲と_pdc・_dc SRV レコード](../images/captures/VERIFY-24-18.png)

**画面24-17**　AD 統合 DNS ゾーンの複製範囲と_pdc・_dc SRV レコード

[画面24-17](#ch24-screen-verify-20-18)の上段では、`_msdcs` ゾーンが `ReplicationScope : Forest`（`ForestDnsZones` パーティション）でフォレスト全体に複製されています。一方、ドメインゾーンは `ReplicationScope : Domain`（`DomainDnsZones` パーティション）でドメイン内の DNS 兼任 DC に複製されています。中段の `pdc._msdcs` SRV レコードは PDC エミュレーター 1台（`dc01`）だけを返し、下段の `dc._msdcs` SRV レコードは Netlogon が登録した書き込み可能な全 DC を返しています。これは、2.8.1節の表にある「DNS SRV・A/AAAA が正しい」段階が完了していることを示します。RODC は通常の `dc._msdcs` には登録されず、サイト固有レコードなどで扱われます。

| DNS 登録・Netlogon 広告の状態 | `_ldap._tcp.dc._msdcs` の応答 | クライアントからの発見 |
| --- | --- | --- |
| 登録前（昇格直後・`SysVolReady = 0`・Netlogon が DC のレコードを登録していない） | 新 DC のホスト名が SRV 一覧に含まれない | DC ロケーターが新 DC を候補として選べない |
| 登録後（`SysVolReady = 1`・Netlogon による動的登録完了） | 新 DC のホスト名とポート `389` が SRV 一覧に現れる | サイト固有およびドメイン共通の SRV から新 DC を発見できる |

<a id="ch24-observe-subnet-site-locator" name="ch24-observe-subnet-site-locator"></a>

#### 4.5.5 クライアント IP・所属サイト判定・DC ロケーター選択を確認する

[2.3.4節](#ch24-promotion-prerequisites-abd538b)と[2.8.2節](#ch24-dc-readiness-be64dca)の経路を確かめるため、端末の IPv4 アドレス、`nltest /dsgetsite` が判定する所属サイト、および `nltest /dsgetdc /force` で選ばれる DC のサイトと広告フラグを確認します。

```powershell
Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.InterfaceAlias -notlike 'Loopback*' } |
    Format-Table InterfaceAlias, IPAddress, PrefixLength -AutoSize
nltest /dsgetsite
nltest /dsgetdc:ad.example.com /force
```

<a id="ch24-screen-verify-20-21" name="ch24-screen-verify-20-21"></a>

![画面24-18 IP アドレス、nltest /dsgetsite、nltest /dsgetdc /force の対応](../images/captures/VERIFY-24-21.png)

**画面24-18**　IP アドレス、nltest /dsgetsite、nltest /dsgetdc /force の対応

[画面24-18](#ch24-screen-verify-20-21)では、クライアントのサブネット（`/24`）に対応する所属サイトが `Default-First-Site-Name` と判定され、`nltest /dsgetdc` でも `Dc Site Name` と `Our Site Name` が一致して `CLOSE_SITE` フラグ付きの同一サイト内 DC が選ばれています。また、`Flags` 行には `GC DS LDAP KDC TIMESERV WRITABLE ... WS ... DS_13`（`DS_13` は Windows Server 2025 DC を示すフラグ）が並んでおり、昇格した DC が期待するサイトと能力フラグでクライアントから探索できることを[2.8.1節](#ch24-dc-readiness-535432c)の完了確認として検証できます。

<a id="ch24-observe-sysvol-and-services" name="ch24-observe-sysvol-and-services"></a>

### 4.6 SYSVOL・NETLOGON 公開と DC サービスの準備完了を確認する

[2.7節](#ch24-sysvol-and-services)で扱った初期同期の完了、共有の利用可否、および DC に必要なサービスの稼働を別々に調べます。昇格後の確認では、rootDSE の `isSynchronized` と `isGlobalCatalogReady`（これらが `TRUE` であることはディレクトリと GC の準備完了を示します）、`SysVolReady`、`dcdiag` の結果、別の端末からの共有への接続を並べて確認します（サイトによる探索は[第5章](05-dns-ad.md#ch05-site-selection)を参照）。

<a id="ch24-observe-sysvol-init-events" name="ch24-observe-sysvol-init-events"></a>

#### 4.6.1 SYSVOL 初期同期完了イベント（4602・4604）と DFSR 状態を確認する

[2.7.2節](#ch24-sysvol-and-services-3a39bcb)と[2.8.1節](#ch24-dc-readiness-535432c)で述べた SYSVOL の初期同期完了を確かめるため、追加 DC を昇格して再起動した後の `DFS Replication` ログと Windows Management Instrumentation（WMI）/CIM の `DfsrReplicatedFolderInfo` を確認します。

イベントログは、対象 DC 上でイベントビューアー（`eventvwr.msc`）を開き、左ペインの `Applications and Services Logs`→`DFS Replication`（アプリケーションとサービスログ→DFS Replication）を選択し、右ペインの `Filter Current Log...`（現在のログをフィルター）でイベント ID に `4604`（最初の DC なら `4602`、同期待ちも含めるなら `4602, 4604, 4614`）を指定して絞り込みます。同じ絞り込みを XPath で書くと `*[System[(EventID=4604)]]` で、複数の ID は `or` でつなぎます（`*[System[(EventID=4602 or EventID=4604 or EventID=4614)]]`）。あわせてレプリケートフォルダーの状態値を PowerShell で確認する場合は次のコマンドを使います。

```powershell
Get-CimInstance -Namespace root\microsoftdfs -ClassName DfsrReplicatedFolderInfo |
    Select-Object ReplicatedFolderName, State |
    Format-Table -AutoSize
```

<a id="ch24-screen-verify-20-19" name="ch24-screen-verify-20-19"></a>

![画面24-19 イベントビューアーで見た DFS Replication ログ（イベント 4604：SYSVOL 初期同期の完了）](../images/captures/VERIFY-24-19.png)

**画面24-19**　イベントビューアーで見た DFS Replication ログ（イベント 4604：SYSVOL 初期同期の完了）

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `DFS Replication` | `Applications and Services Logs` 配下の DFSR 運用ログ |
| ソース | `DFSR` | 分散ファイルシステム複製サービスからの記録 |
| イベント ID | `4604`（最初の DC の初期化は `4602`、同期待ちは `4614`） | 追加 DC がパートナー DC から SYSVOL の初期同期を完了したことを示す |
| レベル / タスク | `Information` / `None` | 正常な初期化完了 |
| 主な内容 | `C:\WINDOWS\SYSVOL\domain` の初期化成功、同期相手（例：`dc01.ad.example.com`）、`net share` での SYSVOL 共有確認の案内 | このイベントが記録されて初めて `SysVolReady = 1` となり、SYSVOL / NETLOGON 共有と DC 広告が整う |

[画面24-19](#ch24-screen-verify-20-19)では、追加 DC 上のイベントビューアーにイベント `4604` が記録されており、パートナー DC との SYSVOL 初期同期が完了したことが分かります。SYSVOL の初期同期が完了する前と後では、DC の状態と公開範囲が次のように切り替わります。

| SYSVOL 初期同期の状態 | `DFS Replication` のイベント | `DfsrReplicatedFolderInfo.State` / `SysVolReady` | クライアントへの提供 |
| --- | --- | --- | --- |
| 同期完了前（昇格直後） | `4614`（パートナーからの初期同期待ち） | `State = 2`（Initial Synchronization） / `SysVolReady = 0` | `SYSVOL`・`NETLOGON` 共有は未公開、Netlogon は DC として広告しない |
| 同期完了後 | `4604`（追加 DC の初期同期完了。最初の DC は `4602`） | `State = 4`（Normal） / `SysVolReady = 1` | `SYSVOL`・`NETLOGON` 共有が公開され、DNS SRV 登録・GPO 配布が始まる |

<a id="ch24-observe-gpo-netlogon" name="ch24-observe-gpo-netlogon"></a>

#### 4.6.2 GPO の DSVersion・SysvolVersion と NETLOGON 共有の実体を確認する

[2.7.1節](#ch24-sysvol-and-services-e23082d)で述べた両側の整合を確かめるため、ドメインコントローラー上の管理者 PowerShell で、各 GPO の AD 側バージョン（`DSVersion`）と SYSVOL 側バージョン（`SysvolVersion`）の一致、および `NETLOGON` 共有の実体が `SYSVOL` 配下の `SCRIPTS` であることを確認します。

```powershell
Get-GPO -All -Server 'dc01.ad.example.com' |
    Select-Object -First 10 DisplayName,
        @{ n = 'CompDS'; e = { $_.Computer.DSVersion } },
        @{ n = 'CompSysvol'; e = { $_.Computer.SysvolVersion } },
        @{ n = 'UserDS'; e = { $_.User.DSVersion } },
        @{ n = 'UserSysvol'; e = { $_.User.SysvolVersion } } |
    Format-Table -AutoSize
Get-SmbShare -Name SYSVOL, NETLOGON | Format-Table Name, Path -AutoSize
```

<a id="ch24-screen-verify-20-13" name="ch24-screen-verify-20-13"></a>

![画面24-20 GPO の DSVersion・SysvolVersion 一致と SYSVOL・NETLOGON 共有パス](../images/captures/VERIFY-24-13.png)

**画面24-20**　GPO の DSVersion・SysvolVersion 一致と SYSVOL・NETLOGON 共有パス

[画面24-20](#ch24-screen-verify-20-13)では、表示された 10件の GPO すべてでコンピューター側・ユーザー側ともに `DSVersion` と `SysvolVersion` が一致し、`NETLOGON` 共有が `C:\WINDOWS\SYSVOL\sysvol\<ドメイン名>\SCRIPTS` を指していることが確認できます。

<a id="ch24-observe-ntds-sysvol-acl" name="ch24-observe-ntds-sysvol-acl"></a>

#### 4.6.3 NTDS と SYSVOL フォルダーのローカル ACL を確認する

[2.7.5節](#ch24-sysvol-and-services-1e5a79b)で触れたローカルの保護を確かめるため、ドメインコントローラー上の管理者 PowerShell で、ローカルファイルシステム上にある `C:\Windows\NTDS` と `C:\Windows\SYSVOL\domain` の NTFS アクセス許可を `icacls` で確認します。

```powershell
icacls C:\Windows\NTDS
icacls C:\Windows\SYSVOL\domain
```

<a id="ch24-screen-verify-20-16" name="ch24-screen-verify-20-16"></a>

![画面24-21 C:\Windows\NTDS および C:\Windows\SYSVOL\domain の NTFS ACL](../images/captures/VERIFY-24-16.png)

**画面24-21**　C:\Windows\NTDS および C:\Windows\SYSVOL\domain の NTFS ACL

[画面24-21](#ch24-screen-verify-20-16)では、`C:\Windows\NTDS` が `SYSTEM`・`Administrators`・`CREATOR OWNER`・`LOCAL SERVICE` のみに制限されているのに対し、`C:\Windows\SYSVOL\domain` にはクライアントからの読み取りに必要な `Authenticated Users:(RX)` や `Server Operators:(RX)` が設定されています。フォルダーのローカル ACL はディレクトリ内のオブジェクト ACL とは別に管理されます。

<a id="ch24-screen-verify-20-06-a-section" name="ch24-screen-verify-20-06-a-section"></a>

#### 4.6.4 別の DC の SysVolReady と dcdiag の結果の確認

追加した DC は SYSVOL の初期同期が終わるまで、DC として広告されません。同期が終わると SYSVOL の共有が使えるようになり、Netlogon の `SysVolReady` は 1 になります（[2.7.2節](#ch24-sysvol-and-services-3a39bcb)、[第13章 2.6節](13-sysvol-dfsr.md#ch13-initial-sync-recovery)、[画面24-22a](#ch24-screen-verify-20-06-a)）。SYSVOL はフォレスト全体で 1つの共有ではなく、同じドメインの DC 間で DFSR によって複製されます。

既存のドメインコントローラー（`dc01`）の管理者 PowerShell から、追加したドメインコントローラー（`dc02`）と自分自身の `SysVolReady`、および SYSVOL・広告・Netlogon の診断結果を確認します。

```powershell
reg query \\dc02.ad.example.com\HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters /v SysVolReady
Get-ItemProperty -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters' -Name SysVolReady | Select-Object SysVolReady
dcdiag /s:dc02.ad.example.com /test:sysvolcheck /test:advertising /test:netlogons
```

<a id="ch24-screen-verify-20-06-a" name="ch24-screen-verify-20-06-a"></a>

![画面24-22a 別の DC の SysVolReady と dcdiag の結果を読む](../images/captures/VERIFY-24-06-a.png)

**画面24-22a**　別の DC の SysVolReady と dcdiag の結果を読む

<a id="ch24-screen-verify-20-06-b-section" name="ch24-screen-verify-20-06-b-section"></a>

#### 4.6.5 自分自身の SysVolReady と dcdiag の結果の確認

[2.7.2節](#ch24-sysvol-and-services-3a39bcb)の確認を対象 DC 自身でも行い、ローカルのレジストリ値と、同じ DC を対象にした診断結果を照合します。

```powershell
Get-ItemProperty -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters' -Name SysVolReady
dcdiag /s:dc01.ad.example.com /test:sysvolcheck /test:advertising /test:netlogons
```

<a id="ch24-screen-verify-20-06-b" name="ch24-screen-verify-20-06-b"></a>

![画面24-22b 自分自身の SysVolReady と dcdiag の結果を読む](../images/captures/VERIFY-24-06-b.png)

**画面24-22b**　自分自身の SysVolReady と dcdiag の結果を読む

<a id="ch24-screen-verify-20-06-c-section" name="ch24-screen-verify-20-06-c-section"></a>

#### 4.6.6 メンバーサーバーから SYSVOL と NETLOGON の共有の確認

[2.7.2節](#ch24-sysvol-and-services-3a39bcb)の共有提供をメンバーサーバー側から確認します。`dc01` を `dc02` に変えると、もう一方の DC について同じ項目を比較できます。

```powershell
Get-ChildItem -LiteralPath '\\dc01.ad.example.com\SYSVOL\ad.example.com\Policies'
Test-Path -LiteralPath '\\dc01.ad.example.com\NETLOGON'
```

<a id="ch24-screen-verify-20-06-c" name="ch24-screen-verify-20-06-c"></a>

![画面24-22c メンバーサーバーから SYSVOL と NETLOGON の共有を読む](../images/captures/VERIFY-24-06-c.png)

**画面24-22c**　メンバーサーバーから SYSVOL と NETLOGON の共有を読む

SYSVOL の準備ができているかどうかは、Netlogon のレジストリ値 `SysVolReady` と、`dcdiag` のテストで確かめられます。1台目の DC（画面内は `DC01`）から追加 DC（`DC02`）の値を読んだのが[画面24-22a](#ch24-screen-verify-20-06-a)です。`reg query` は `REG_DWORD 0x1` を返し、続く `Get-ItemProperty` の `DC01` 自身の値も `1` です。さらに `dcdiag /s:... /test:sysvolcheck /test:advertising /test:netlogons` では、Connectivity、Advertising、SysVolCheck、NetLogons の 4つのテストが `passed` になります。[画面24-22b](#ch24-screen-verify-20-06-b)は `DC01` 自身についての同じ確認で、`SysVolReady` が `1`、同じ 4つのテストが `passed` です。[画面24-22c](#ch24-screen-verify-20-06-c)は、メンバーサーバー（`SRV01`）から両 DC（`DC02` と `DC01`）の共有を UNC パスで読んだ結果です。どちらの SYSVOL にも `Policies` と `scripts` があり、`Policies` 配下の GPO フォルダー数も一致し、`\\<DC>\NETLOGON` の `Test-Path` も `True` を返しています。

<a id="ch24-screen-verify-20-10-a-section" name="ch24-screen-verify-20-10-a-section"></a>

#### 4.6.7 正常時のサービスと dcdiag の Services テスト

> [!WARNING]
> 後半の `Stop-Service W32Time` は対象 DC の時刻同期サービスを一時停止します。影響を分離できる環境でのみ実行し、直後に `Start-Service W32Time` で再開してください。通常の稼働確認では、先頭の `Get-Service` と `dcdiag /test:services` のみを実行してください。

[2.7.4節](#ch24-sysvol-and-services-028a5cf)の役割分担を確かめるため、主要 6サービスの状態と `dcdiag /test:services` の結果を、W32Time の停止前後で比較します。

```powershell
Invoke-Command -ComputerName 'dc02.ad.example.com' -ScriptBlock {
    Get-Service NTDS, Netlogon, Kdc, DFSR, W32Time, ADWS | Format-Table Name, Status, StartType -AutoSize
}
dcdiag /s:dc02.ad.example.com /test:services

# W32Time を一時停止して dcdiag の変化を確認した後に再開する例
Invoke-Command -ComputerName 'dc02.ad.example.com' -ScriptBlock { Stop-Service W32Time }
try {
    dcdiag /s:dc02.ad.example.com /test:services
} finally {
    Invoke-Command -ComputerName 'dc02.ad.example.com' -ScriptBlock { Start-Service W32Time }
}
dcdiag /s:dc02.ad.example.com /test:services
```

<a id="ch24-screen-verify-20-10-a" name="ch24-screen-verify-20-10-a"></a>

![画面24-23a 正常時のサービスと dcdiag の Services テスト](../images/captures/VERIFY-24-10-a.png)

**画面24-23a**　正常時のサービスと dcdiag の Services テスト

<a id="ch24-screen-verify-20-10-b" name="ch24-screen-verify-20-10-b"></a>

![画面24-23b W32Time を止めたときの dcdiag の Services テスト](../images/captures/VERIFY-24-10-b.png)

**画面24-23b**　W32Time を止めたときの dcdiag の Services テスト

<a id="ch24-screen-verify-20-10-c" name="ch24-screen-verify-20-10-c"></a>

![画面24-23c W32Time を再開した後の dcdiag の Services テスト](../images/captures/VERIFY-24-10-c.png)

**画面24-23c**　W32Time を再開した後の dcdiag の Services テスト

[画面24-23a](#ch24-screen-verify-20-10-a)〜[画面24-23c](#ch24-screen-verify-20-10-c)は、追加 DC（画面内は `DC02`）のサービスの状態と、`dcdiag /test:services` の結果を、Windows Time（W32Time）サービスを止める前、止めた後、再開した後で比べたものです。止める前の画面24-23a では、NTDS、Netlogon、KDC、DFSR、W32Time、ADWS がすべて `Running`（StartType は `Automatic`）で、dcdiag は `DC02 passed test Services` を返します。W32Time を止めた[画面24-23b](#ch24-screen-verify-20-10-b)では、NTDS は `Running` のままで Connectivity テストも通る一方、`w32time Service is stopped on [DC02]` と指摘されて `DC02 failed test Services` になります。W32Time を再開した画面24-23c では再び `passed` に戻ります。Connectivity の疎通だけでは必須サービスの停止を見落とすため、`Services` テストを合わせて確認します。

| W32Time サービスの状態 | `dcdiag` の Connectivity テスト | `dcdiag /test:services` の結果 |
| --- | --- | --- |
| オン（`Running`・通常状態） | `passed` | `passed test Services` |
| オフ（`Stopped`・停止中） | `passed`（Connectivity は W32Time の状態を検査しない） | `w32time Service is stopped` を出力し `failed test Services` |

<a id="ch24-observe-staged-rodc" name="ch24-observe-staged-rodc"></a>

### 4.7 RODC の事前作成・読み取り専用構成・PRP キャッシュを確認する

事前作成したアカウントがどの DC に届いたかを比較します。事前作成した RODC アカウントは未使用の間は無効化されており、現地サーバーの昇格時に結び付けられます（[3.2節](#ch24-staged-rodc)）。

<a id="ch24-observe-rodc-readonly-dns-zones" name="ch24-observe-rodc-readonly-dns-zones"></a>

#### 4.7.1 RODC の IsReadOnly 状態と RODC 上 DNS ゾーンの読み取り専用構成を確認する

[2.2.4節](#ch24-promotion-types-1b2051c)と[2.6.1節](#ch24-dns-delegation-37faa26)で述べた読み取り専用の構成を確かめるため、RODC の `Get-ADDomainController` の属性（`IsReadOnly`・`IsGlobalCatalog`）と、DNS サーバーを兼ねる RODC 上でホストされる AD 統合 DNS ゾーンの `IsReadOnly` 状態を確認します。

```powershell
Get-ADDomainController -Identity rodc01 |
    Select-Object HostName, IsReadOnly, IsGlobalCatalog, OperatingSystem, Site |
    Format-List
Get-DnsServerZone -ComputerName 'rodc01.ad.example.com' -ErrorAction SilentlyContinue |
    Select-Object -First 6 ZoneName, ZoneType, IsReadOnly |
    Format-Table -AutoSize
```

<a id="ch24-screen-verify-20-27" name="ch24-screen-verify-20-27"></a>

![画面24-24 RODC の IsReadOnly=True と RODC 側 DNS ゾーン一覧（IsReadOnly 確認）](../images/captures/VERIFY-24-27.png)

**画面24-24**　RODC の IsReadOnly=True と RODC 側 DNS ゾーン一覧（IsReadOnly 確認）

[画面24-24](#ch24-screen-verify-20-27)では、`RODC01` が `IsReadOnly : True`・`IsGlobalCatalog : True` であることが確認できます。RODC 上の DNS サーバーでも AD 統合ゾーン（`_msdcs` ゾーンとドメインゾーン）が `ZoneType : Primary` でありながら `IsReadOnly : True`（プライマリ読み取り専用ゾーン）として保持されています。RODC 上の DNS サーバーはローカルで名前解決の応答を返しますが、直接の書き込みは受け付けません。動的 DNS 更新に先立つ `SOA` 照会に対して書き込み可能な DC の DNS サーバーを `PrimaryServer` として返し、クライアントに書き込み可能な DNS サーバーへ直接更新を送らせます（[第5章 2.2.7節](05-dns-ad.md#ch05-observe-rodc-dns)）。

<a id="ch24-observe-rodc-prp-usage" name="ch24-observe-rodc-prp-usage"></a>

#### 4.7.2 RODC の PRP 設定・キャッシュ済みアカウント・認証済みアカウントを確認する

[2.2.4節](#ch24-promotion-types-1b2051c)と[3.2節](#ch24-staged-rodc)で見た資格情報キャッシュの境界を確かめます。Domain Admins 権限を持つドメインコントローラーまたは RSAT 導入済み管理端末の PowerShell から、RODC コンピューターオブジェクトの `managedBy` とパスワード複製ポリシー（許可・拒否）を確認します。あわせて、実際に秘密がキャッシュされた `RevealedAccounts` と認証履歴の `AuthenticatedAccounts` を並べて確かめてください（アカウント名のみが出力され、秘密の値は表示されません）。

```powershell
Get-ADComputer rodc01 -Properties managedBy, msDS-RevealOnDemandGroup, msDS-NeverRevealGroup |
    Format-List Name, managedBy,
        @{ n = 'RevealCnt'; e = { $_.('msDS-RevealOnDemandGroup').Count } },
        @{ n = 'NeverCnt'; e = { $_.('msDS-NeverRevealGroup').Count } }
Get-ADDomainControllerPasswordReplicationPolicy -Identity rodc01 -Allowed | Format-Table Name, objectClass -AutoSize
Get-ADDomainControllerPasswordReplicationPolicy -Identity rodc01 -Denied | Format-Table Name, objectClass -AutoSize
Get-ADDomainControllerPasswordReplicationPolicyUsage -Identity rodc01 -RevealedAccounts | Format-Table Name, objectClass -AutoSize
Get-ADDomainControllerPasswordReplicationPolicyUsage -Identity rodc01 -AuthenticatedAccounts | Format-Table Name, objectClass -AutoSize
```

<a id="ch24-screen-verify-20-17" name="ch24-screen-verify-20-17"></a>

![画面24-25 RODC の PRP 許可・拒否設定、RevealedAccounts と AuthenticatedAccounts の違い](../images/captures/VERIFY-24-17.png)

**画面24-25**　RODC の PRP 許可・拒否設定、RevealedAccounts と AuthenticatedAccounts の違い

[画面24-25](#ch24-screen-verify-20-17)では、PRP の許可グループ（`Allowed RODC Password Replication Group`）と拒否グループ（`Denied RODC Password Replication Group` および特権オペレーター各グループ）の定義に加え、実際に秘密が RODC にキャッシュされた `RevealedAccounts`（`RODC01` と専用 `krbtgt_29876` の 2件のみ）と、RODC を経由して書き込み可能 DC へ転送認証された `AuthenticatedAccounts`（9件）が明確に分かれています。WAN 切断時に RODC 単独で認証できるのは `RevealedAccounts` に入っているアカウントだけです。

<a id="ch24-screen-verify-20-07-a-section" name="ch24-screen-verify-20-07-a-section"></a>

#### 4.7.3 事前作成の直後の RODC アカウント（対象サイトの DC と実行元サイトの DC の差）

> [!WARNING]
> `Add-ADDSReadOnlyDomainControllerAccount` はディレクトリに RODC 用コンピューターアカウントと専用 `krbtgt_<番号>` アカウントを作成するため、Domain Admins 権限が必要です。不要になった事前作成アカウントは `dsa.msc` で削除し、メタデータと `krbtgt_<番号>` が整理されたことを確認してください。

[3.2.1節](#ch24-staged-rodc-e226efa)の動作を確かめるため、ここでは `Default-First-Site-Name` 側の `dc01` 上から、対象サイト `Osaka`（書き込み可能 DC は `dc03`）向けに事前作成コマンドを実行します。

```powershell
Add-ADDSReadOnlyDomainControllerAccount -DomainControllerAccountName 'rodc02' -DomainName 'ad.example.com' -SiteName 'Osaka' -Force
Get-ADComputer rodc02 -Server 'dc03.ad.example.com' -Properties whenCreated |
    Format-Table Name, DistinguishedName, whenCreated -AutoSize
Get-ADComputer rodc02 -Server 'dc01.ad.example.com'
```

<a id="ch24-screen-verify-20-07-a" name="ch24-screen-verify-20-07-a"></a>

![画面24-26a 事前作成の直後の RODC アカウント（対象サイトの DC にはあり、実行元サイトの DC にはまだない）](../images/captures/VERIFY-24-07-a.png)

**画面24-26a**　事前作成の直後の RODC アカウント（対象サイトの DC にはあり、実行元サイトの DC にはまだない）

複製を実行した後に属性と更新メタデータを確認するコマンドです。

```powershell
repadmin /replicate dc01 dc03 'DC=ad,DC=example,DC=com'
Get-ADComputer -Filter { Name -like 'rodc0*' } -Server 'dc01.ad.example.com' -Properties primaryGroupID, userAccountControl |
    Format-Table Name, primaryGroupID, userAccountControl -AutoSize
repadmin /showobjmeta dc01 'CN=rodc02,OU=Domain Controllers,DC=ad,DC=example,DC=com' |
    Select-String '^Loc\.USN|objectClass|userAccountControl'
```

<a id="ch24-screen-verify-20-07-b" name="ch24-screen-verify-20-07-b"></a>

![画面24-26b 複製の後の RODC アカウントの属性と、変更を最初に受け付けた DC](../images/captures/VERIFY-24-07-b.png)

**画面24-26b**　複製の後の RODC アカウントの属性と、変更を最初に受け付けた DC

画面で表示に使ったコマンドです。

```powershell
Get-ADComputer rodc02 -Properties msDS-KrbTgtLink | Format-List Name, msDS-KrbTgtLink
Get-ADUser -Filter "Name -like 'krbtgt*'" -Properties msDS-KrbTgtLinkBl | Format-List Name, DistinguishedName, msDS-KrbTgtLinkBl
```

<a id="ch24-screen-verify-20-07-e" name="ch24-screen-verify-20-07-e"></a>

![画面24-26c RODC ごとの krbtgt アカウントと RODC の対応](../images/captures/VERIFY-24-07-e.png)

**画面24-26c**　RODC ごとの krbtgt アカウントと RODC の対応

<a id="ch24-screen-verify-20-07-c" name="ch24-screen-verify-20-07-c"></a>

![画面24-26d Domain Controllers OU の稼働中の RODC と未使用の RODC アカウント](../images/captures/VERIFY-24-07-c.png)

**画面24-26d**　Domain Controllers OU の稼働中の RODC と未使用の RODC アカウント

<a id="ch24-screen-verify-20-07-d" name="ch24-screen-verify-20-07-d"></a>

![画面24-26e RODC のアカウントを削除するときのダイアログ](../images/captures/VERIFY-24-07-d.png)

**画面24-26e**　RODC のアカウントを削除するときのダイアログ

[画面24-26a](#ch24-screen-verify-20-07-a)〜[画面24-26e](#ch24-screen-verify-20-07-d)は、稼働中の RODC（画面内は `RODC01`）があるドメインで、RODC のアカウント `rodc02` をサイト `Osaka` 用に事前作成し、稼働中の `RODC01` と比べたものです。実行元サイト `Default-First-Site-Name` の DC（`DC01`）で `Add-ADDSReadOnlyDomainControllerAccount` を実行すると、画面24-26a のように `Status` は `Success` になります。続けて DC ごとに `-Server` を指定して読むと、サイト `Osaka` の書き込み可能な DC（`DC03`）には `RODC02` が `OU=Domain Controllers` 配下に存在する一方、コマンドを実行した `DC01` では `Cannot find an object with identity: 'rodc02'` となります。この結果は、`RODC02` が対象サイトの書き込み可能 DC（`DC03`）に作成され、`DC01` へはまだサイト間複製が届いていない状態を示しています。

`repadmin /replicate` で対象サイトの DC（`DC03`）から実行元の DC（`DC01`）へドメイン NC を複製してから、`Get-ADComputer` で `DC01` の内容を読んだのが[画面24-26b](#ch24-screen-verify-20-07-b)で、`RODC01` と `RODC02` の 2行が表示されます。`primaryGroupID` はどちらも `521`（Read-only Domain Controllers グループの RID[[17]](#ch24-ref-17)）であり、`userAccountControl` は `RODC01` が `83890176`（`0x5001000`）、`RODC02` が `83890178`（`0x5001002`、無効フラグ `ACCOUNTDISABLE` `0x2` 付き[[16]](#ch24-ref-16)）です。続く `repadmin /showobjmeta` でも `Originating DSA` が `Osaka\DC03` となっており、`DC01` にあるのが複製で届いたコピーであることがわかります。

[画面24-26c](#ch24-screen-verify-20-07-e)は、RODC のコンピューターアカウントと krbtgt アカウントの対応を確認したものです。`Get-ADComputer rodc02 -Properties msDS-KrbTgtLink` は、`RODC02` に対応するアカウントとして専用の `CN=krbtgt_22646,CN=Users,...` を返します。

`Get-ADUser -Filter "Name -like 'krbtgt*'"` に `msDS-KrbTgtLinkBl` を加えて読むと、ドメイン共通の `krbtgt` は何も指さず、`krbtgt_22646` は `RODC02`、`krbtgt_29876` は稼働中の `RODC01` を指しています。`msDS-KrbTgtLink` は RODC のコンピューターアカウントから krbtgt アカウントへの参照で、`msDS-KrbTgtLinkBl` はその逆向きの参照（バックリンク）です[[24]](#ch24-ref-24)。

RODC は、書き込み可能な DC の `krbtgt` とは別のパスワードを持つ krbtgt アカウントで、チケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）の署名と暗号化を行います[[25]](#ch24-ref-25)。そのため、1台の RODC が侵害されても、書き込み可能な DC の krbtgt の秘密は RODC に置かれません。この krbtgt アカウントは、アカウントの事前作成の時点ですでに作られていて、サーバーを接続する前から RODC との対応が決まっています。

[画面24-26d](#ch24-screen-verify-20-07-c)は、複製の後の Domain Controllers OU を `dsa.msc` で開いたところです。`RODC01` の DC Type は `Read-only, GC`、`RODC02` は `Unoccupied DC Account (Read-o…`（列の幅で切れていますが、読み取り専用の未使用の DC アカウント）で、どちらも Site は `Osaka` です。サーバーがまだ接続していない事前作成のアカウントは、このように未使用の DC アカウントとして表示されます[[12]](#ch24-ref-12)。

アカウントが複製されていない DC で開いた場合は、`RODC02` の DC Type と Site が空欄になります。

画面24-26e は、不要になった事前作成のアカウントを `dsa.msc` で削除するときに開く `Deleting Domain Controller` のダイアログです。ダイアログは、RODC が盗まれたり侵害されたりした場合に備え、その RODC にキャッシュされていたユーザーアカウントのパスワードのリセット（既定で選択）と、コンピューターアカウントのパスワードのリセット（既定で未選択）を選ばせます。あわせて、キャッシュされていたアカウントの一覧のエクスポート（既定で選択）も指定できます。サーバーがまだ接続していないアカウントは何もキャッシュしていないので、リセットの対象はありません。DC のアカウントが GC として構成されていれば、続けてその確認も求められます[[18]](#ch24-ref-18)。

`dsa.msc` で DC のコンピューターアカウントを削除すると、メタデータのクリーンアップは自動的に実行されますが[[18]](#ch24-ref-18)、サイトの下の Server オブジェクト（この例では `CN=RODC02,CN=Servers,CN=Osaka,…`）は残ることがあります。Server オブジェクトの下にほかのオブジェクトがなければ、Sites and Services で削除できます[[18]](#ch24-ref-18)。PowerShell の `Remove-ADComputer` でコンピューターアカウントだけを削除した場合は、対応する krbtgt アカウント（画面24-26c）も残るため、それも別に削除してください。事前作成した未使用の RODC アカウントが残っていると、ドメインの最後の DC の降格が失敗するため、降格の前に削除します[[9]](#ch24-ref-9)。

```powershell
# dsa.msc（および Sites and Services）で rodc02 を削除した後、コンピューター・Server・専用 krbtgt が残っていないことを確認する
Get-ADComputer -Filter "Name -eq 'rodc02'" -Server 'dc01.ad.example.com'
Get-ADObject -SearchBase "CN=Sites,$((Get-ADRootDSE).configurationNamingContext)" -LDAPFilter '(&(objectClass=server)(cn=RODC02))'
Get-ADUser -Filter "Name -like 'krbtgt_*'" -Properties msDS-KrbTgtLinkBl | Where-Object { -not $_.'msDS-KrbTgtLinkBl' }
```

<a id="ch24-observe-directory-and-replicas" name="ch24-observe-directory-and-replicas"></a>

### 4.8 IFM メディアの作成と RODC 用 IFM 構文を確認する

追加 DC の初期データに使う IFM メディアの内容を示します。メディアからの取得と既存 DC からの複製を組み合わせて初期データを整えます（[2.5節](#ch24-directory-and-replicas)）。

<a id="ch24-screen-verify-20-05-a-section" name="ch24-screen-verify-20-05-a-section"></a>

#### 4.8.1 IFM メディアの作成（ntdsutil の出力）

> [!WARNING]
> 書き込み可能な DC 用の IFM メディアには全アカウントのパスワードハッシュや鍵が含まれます。アクセスを管理者に限定したローカルフォルダーに出力し、確認後は直ちに削除して `Test-Path` で残存がないことを確かめてください。

[2.5.15節](#ch24-directory-and-replicas-0ed7e51)と[2.5.18節](#ch24-directory-and-replicas-6e40fcd)の内容を確かめるため、管理者に限定した `C:\IFM` へ `ntdsutil` で IFM メディアを作成し、構成とサイズを確認したうえで直ちに削除します。

```powershell
$ifmDir = 'C:\IFM'
New-Item -ItemType Directory -Path 'C:\IFM' -Force | Out-Null
icacls 'C:\IFM' /inheritance:r /grant:r '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' | Out-Null
try {
    ntdsutil "activate instance ntds" ifm "create sysvol full C:\IFM" quit quit
    cmd /c "tree C:\IFM"
    Get-ChildItem 'C:\IFM' -Recurse -File | Measure-Object -Property Length -Sum | Select-Object Count, Sum
} finally {
    icacls 'C:\IFM' /grant '*S-1-5-32-544:F' /t /c | Out-Null
    Remove-Item 'C:\IFM' -Recurse -Force -ErrorAction Stop
}
Test-Path $ifmDir
```

<a id="ch24-screen-verify-20-05-a" name="ch24-screen-verify-20-05-a"></a>

![画面24-27a IFM メディアの作成（ntdsutil の出力）](../images/captures/VERIFY-24-05-a.png)

**画面24-27a**　IFM メディアの作成（ntdsutil の出力）

<a id="ch24-screen-verify-20-05-b" name="ch24-screen-verify-20-05-b"></a>

![画面24-27b IFM メディアのフォルダー構造](../images/captures/VERIFY-24-05-b.png)

**画面24-27b**　IFM メディアのフォルダー構造

<a id="ch24-screen-verify-20-05-c" name="ch24-screen-verify-20-05-c"></a>

![画面24-27c IFM メディアの主なファイルのサイズと全体の大きさ](../images/captures/VERIFY-24-05-c.png)

**画面24-27c**　IFM メディアの主なファイルのサイズと全体の大きさ

<a id="ch24-screen-verify-20-05-d" name="ch24-screen-verify-20-05-d"></a>

![画面24-27d IFM メディアの削除（アクセス拒否への対処）と、削除できたことの確認](../images/captures/VERIFY-24-05-d.png)

**画面24-27d**　IFM メディアの削除（アクセス拒否への対処）と、削除できたことの確認

IFM のメディアは、DC の管理者 PowerShell（またはコマンドプロンプト）で `ntdsutil` を使って作ります。`activate instance ntds`、`ifm`、`create sysvol full C:\IFM` と続けて実行すると、[画面24-27a](#ch24-screen-verify-20-05-a)のように表示されます。`create sysvol full` は、書き込み可能な DC 用の、SYSVOL を含むメディアを作るコマンドです[[14]](#ch24-ref-14)。出力では、`Creating snapshot...` でボリュームのスナップショットを作り、`Initiating DEFRAGMENTATION mode...` でスナップショットの中のデータベース（`Source Database`）を最適化しながら `C:\IFM\Active Directory\ntds.dit`（`Target Database`）に書き出します。続いて `Copying registry files...` でレジストリの `SYSTEM` と `SECURITY` を、`Copying SYSVOL...` で SYSVOL をコピーし、スナップショットを外して `IFM media created successfully in C:\IFM` で終わります。メディアは稼働中のデータベースを止めずに、スナップショットから作られていることがわかります。

[画面24-27b](#ch24-screen-verify-20-05-b)は、できたメディアを `tree` で表示したもので、`Active Directory` の下に `ntds.dit` と `ntds.jfm`、`registry` の下に `SECURITY` と `SYSTEM`、`SYSVOL\<ドメイン名>` の下に `Policies`（[管理用テンプレート](../GLOSSARY.md#term-admx-adml)の `PolicyDefinitions` と、GPO ごとの GUID の名前のフォルダー）と `scripts` があります。メディアは、ディレクトリのデータベース、レジストリ、SYSVOL の 3つのフォルダーからできています。[画面24-27c](#ch24-screen-verify-20-05-c)は、`Get-ChildItem` でメディアのファイルのサイズを調べたもので、メディアの `ntds.dit` は 100663296バイト、`ntds.jfm` は 16384バイト、`registry\SECURITY` は 65536バイト、`registry\SYSTEM` は 18874368バイトであり、`C:\IFM` の全体ではファイルが 505個、合計 131628784バイトです。この例では、メディア全体は約130MB です。

メディアの `ntds.dit` には、ドメインのすべてのアカウントのパスワードから作られたハッシュや Kerberos の鍵が、暗号化された形で入っています[[15]](#ch24-ref-15)。メディアには、元の DC のレジストリ（`SYSTEM` と `SECURITY`）も一緒に入っています。メディアを手に入れた者は、DC に侵入しなくても、手元で秘密を取り出そうと試みることができるので、メディアは DC そのものと同じように扱い、アクセスできる人を限り、運ぶときも保管するときも保護し、使い終わったらすぐに削除します。なお、RODC 用のメディア（`create rodc`）を作ると、ntdsutil はキャッシュされたパスワードなどの秘密を取り除きます[[14]](#ch24-ref-14)。

[画面24-27d](#ch24-screen-verify-20-05-d)は、使い終わったメディアを管理者 PowerShell で削除したところです。`Remove-Item C:\IFM -Recurse -Force` を、最初のエラーで止めてメッセージを表示させる形（`try` と `-ErrorAction Stop`）で実行すると、`Access to the path '{31B2F340-016D-11D2-945F-00C04FB984F9}' is denied.` と表示され、`Test-Path C:\IFM` は `True` のままです。

メディアにコピーされた SYSVOL のフォルダーは元の DC の ACL を引き継いでおり、`Get-Acl` で `Policies` フォルダーを見ると、`BUILTIN\Administrators` の許可（`Write, ReadAndExecute, ChangePermissions, TakeOwnership, Synchronize`）に削除権限（`Delete`）が省かれています。

Administrators は `ChangePermissions` を持つため、`icacls C:\IFM /grant Administrators:F /t /c` で配下すべてにフルコントロールを付与（`Failed processing 0 files`。コードでは、表示言語に左右されないよう、同じ BUILTIN\Administrators を SID の `*S-1-5-32-544` で指定しています）してから `Remove-Item C:\IFM -Recurse -Force` を再実行すると削除が完了し、`Test-Path C:\IFM` は `False` を返します。同じ画面の `Win32_ShadowCopy` の件数は 0 で、作成時のスナップショットも解放済みです。

削除に `-ErrorAction SilentlyContinue` を付けるとアクセス拒否による残存を見落としやすいため、削除後は必ず `Test-Path` で消去を確かめてください。

<a id="ch24-observe-ntdsutil-ifm-rodc-syntax" name="ch24-observe-ntdsutil-ifm-rodc-syntax"></a>

#### 4.8.2 ntdsutil の ifm サブメニューで RODC 用 IFM メディア作成コマンド構文を確認する

[2.5.16節](#ch24-directory-and-replicas-799f6c0)で示したメディア種別の違いを確かめるため、`ntdsutil` の `ifm` サブメニューのヘルプを表示し、書き込み可能な DC 用と RODC 用、およびオフラインデフラグ省略（`NoDefrag`）のメディア作成コマンドを比較します。

```powershell
ntdsutil "activate instance ntds" ifm ? quit quit | Select-Object -First 16
```

<a id="ch24-screen-verify-20-28" name="ch24-screen-verify-20-28"></a>

![画面24-28 ntdsutil "activate instance ntds" ifm ?のヘルプ出力（create rodc など）](../images/captures/VERIFY-24-28.png)

**画面24-28**　ntdsutil "activate instance ntds" ifm ?のヘルプ出力（create rodc など）

[画面24-28](#ch24-screen-verify-20-28)には、`ntdsutil` で作成できる 6種類のメディアが並んでいます。

| 種類 | 用途 |
| --- | --- |
| `Create Full`、`Create Sysvol Full` | 書き込み可能 DC 用 |
| `Create Full NoDefrag`、`Create Sysvol Full NoDefrag` | 書き込み可能 DC 用。オフラインデフラグを省いて作成時間を短縮する |
| `Create RODC`、`Create Sysvol RODC` | RODC 用。秘密情報を除去する |

2.5.16節（[図24-9](#figure-24-installation-promotion-10)）のとおり、書き込み可能 DC 用と RODC 用のメディアは互換性がなく、種類を取り違えると昇格の途中で失敗します[[9]](#ch24-ref-9)。RODC 用メディアは RODC でも作れますが、元の RODC が複製していないという誤った警告が出るため、書き込み可能な DC 上で作成します[[12]](#ch24-ref-12)。

<a id="ch24-observe-dc-demotion" name="ch24-observe-dc-demotion"></a>

### 4.9 降格の前提検査と最後の DC 判定パラメーターを確認する

操作マスターを持つ DC の降格に先立って、前提検査にどの警告が出るかを示します。降格の前提検査では操作マスターや依存関係を事前に検出します（[2.9節](#ch24-dc-demotion)）。

<a id="ch24-observe-demote-last-dc-params" name="ch24-observe-demote-last-dc-params"></a>

#### 4.9.1 フォレスト内の DC 一覧と Uninstall-ADDSDomainController の最後の DC 判定パラメーターを確認する

[2.9.4節](#ch24-dc-demotion-3c8d5ce)と[2.9.5節](#ch24-dc-demotion-d6310b8)で述べた判定条件を確かめるため、フォレスト `contoso.net` の DC 配置（操作マスターの所有者を含む）と、`Uninstall-ADDSDomainController` の、最後の DC の降格と強制降格に関するパラメーターを確認します。

```powershell
Get-ADDomainController -Filter * -Server 'contoso.net' |
    Select-Object HostName, Site, IsGlobalCatalog, OperationMasterRoles |
    Format-Table -AutoSize
(Get-Command Uninstall-ADDSDomainController).Parameters.Keys |
    Where-Object { $_ -in 'DemoteOperationMasterRole', 'LastDomainControllerInDomain', 'RemoveApplicationPartitions', 'ForceRemoval' } |
    Sort-Object
```

<a id="ch24-screen-verify-20-30" name="ch24-screen-verify-20-30"></a>

![画面24-29 フォレスト内 DC 一覧と Uninstall-ADDSDomainController の主要パラメーター](../images/captures/VERIFY-24-30.png)

**画面24-29**　フォレスト内 DC 一覧と Uninstall-ADDSDomainController の主要パラメーター

[画面24-29](#ch24-screen-verify-20-30)の `Get-ADDomainController` の出力では、`contoso.net` に `FDC01`（全操作マスターを保持）と `FDC02` の 2台が存在するため、この状態ではどちらの DC も「ドメインの最後の DC」には当たりません。続く 4つのパラメーターのうち、`LastDomainControllerInDomain` は、ドメインを消滅させる最後の 1台を降格するときだけ指定します。2台以上ある状態で指定すると、最後の DC の判定と食い違って停止します（終了コード 50。2.9.4節）。`RemoveApplicationPartitions` は、降格する DC がアプリケーションパーティションの最後のレプリカを持つときに指定します。DC が複数あっても、この場合に指定しないと降格は終了コード 51 で停止します。

<a id="ch24-screen-verify-20-08-section" name="ch24-screen-verify-20-08-section"></a>

#### 4.9.2 全操作マスターを持つ DC で通常の降格の前提確認を実行する

[2.9.2節](#ch24-dc-demotion-6d15b4e)の違いを確かめるため、通常降格、`-ForceRemoval` のみの強制降格、および `-DemoteOperationMasterRole` を加えた強制降格の前提検査を比較します。`Test-ADDSDomainControllerUninstallation` は、前提だけを検査します。

```powershell
netdom query fsmo
$localAdminPw = Read-Host -Prompt 'New Local Administrator Password' -AsSecureString
# 1) 通常降格の前提検査
Test-ADDSDomainControllerUninstallation -LocalAdministratorPassword $localAdminPw | Format-List Status, Message
# 2) -ForceRemoval のみの前提検査（操作マスター・GC・DNS 保持時は Error）
Test-ADDSDomainControllerUninstallation -LocalAdministratorPassword $localAdminPw -ForceRemoval | Format-List Status, Message
# 3) -DemoteOperationMasterRole を明示した前提検査
Test-ADDSDomainControllerUninstallation -LocalAdministratorPassword $localAdminPw -ForceRemoval -DemoteOperationMasterRole | Format-List Status, Message
```

<a id="ch24-screen-verify-20-08" name="ch24-screen-verify-20-08"></a>

![画面24-30 全操作マスターを持つ DC での通常の降格の前提確認](../images/captures/VERIFY-24-08.png)

**画面24-30**　全操作マスターを持つ DC での通常の降格の前提確認

<a id="ch24-screen-verify-20-08-b" name="ch24-screen-verify-20-08-b"></a>

![画面24-31a 操作マスターを持つ DC の強制降格の前提確認（-ForceRemoval だけではエラー）](../images/captures/VERIFY-24-08-b.png)

**画面24-31a**　操作マスターを持つ DC の強制降格の前提確認（-ForceRemoval だけではエラー）

<a id="ch24-screen-verify-20-08-c" name="ch24-screen-verify-20-08-c"></a>

![画面24-31b 操作マスターを持つ DC の強制降格の前提確認（-DemoteOperationMasterRole を加えると成功）](../images/captures/VERIFY-24-08-c.png)

**画面24-31b**　操作マスターを持つ DC の強制降格の前提確認（-DemoteOperationMasterRole を加えると成功）

<a id="ch24-screen-verify-20-08-d" name="ch24-screen-verify-20-08-d"></a>

![画面24-31c 操作マスターを持たない追加 DC の強制降格の前提確認](../images/captures/VERIFY-24-08-d.png)

**画面24-31c**　操作マスターを持たない追加 DC の強制降格の前提確認

`Test-ADDSDomainControllerUninstallation` の `-LocalAdministratorPassword` には、降格後にサーバーのローカル Administrator に設定するパスワードを `SecureString` で渡します。[画面24-30](#ch24-screen-verify-20-08)は、全操作マスターを持つ DC（画面内は `DC01`）で `netdom query fsmo` により 5つの操作マスターすべてがその DC にあることを確かめたうえで、追加スイッチなしで検査したものです。ほかの DC と通信できる通常の降格では、降格処理が保持中の役割を既存の DC に自動転送するため[[20]](#ch24-ref-20)、`Status : Success` で通ります（特定の DC に持たせたい場合は降格前に転送しておきます。[2.9.3節](#ch24-dc-demotion-786d546)、[第14章 2.8節](14-operations-masters.md#ch14-transfer-seizure)）。

[画面24-31a](#ch24-screen-verify-20-08-b)は、同じ操作マスター保持 DC（`DC01`）で強制降格を表す `-ForceRemoval` だけを付けて検査したもので、`Status : Error` になり、`Message` には 5つの操作マスター役割と DNS サーバー・GC を兼ねている旨（`This domain controller holds operations master roles, is a global catalog server or is a DNS server.`）が並びます。`-DemoteOperationMasterRole` を加えた[画面24-31b](#ch24-screen-verify-20-08-c)では、DNS 統合ゾーンと委任の注意を知らせる警告を伴いつつ `Status : Success` になります。[画面24-31c](#ch24-screen-verify-20-08-d)は操作マスターを持たない追加 DC（`DC02`）で同じ検査を実行したもので、操作マスターがなくても DNS サーバーと GC を兼ねているため `-ForceRemoval` 単独では `Error` となり、`-DemoteOperationMasterRole` を加えると `Success` になります。

<a id="ch24-deployment-diagnosis" name="ch24-deployment-diagnosis"></a>

### 4.10 展開ログと失敗した段階を確認する

昇格や降格が失敗したときは、役割の導入・前提検査・Adprep・本処理・再起動後のサービス提供のどの段階で止まったかを見分け、段階ごとの展開ログと終了コード、ディレクトリに残ったオブジェクトを突き合わせて確認してください。

<a id="ch24-deployment-diagnosis-2cd826f" name="ch24-deployment-diagnosis-2cd826f"></a>

#### 4.10.1 失敗の種類と止まった段階

昇格で起きるエラーは、前提の検査で見つかるもの、本処理の初期複製やローカルの構成で起きるもの、再起動の後のサービスの提供で起きるものの 3種類に分けられます。前提の検査が成功しても、本処理の途中で WAN が切れれば、初期複製の段階で失敗し得ます。複製を終えても SYSVOL が準備できなければ、アカウントの検索には答えるのにグループポリシーは配れない、という不完全な状態になり得ます。前提の検査が見つけられるのは、このうち最初の種類だけです。

実際の切り分けでも、まずコマンドの構文の誤り、前提条件の失敗、本処理の致命的なエラーのどれに当たるかを分類して調べます。本処理のエラーなら、表示されたエラーを `dcpromoui.log` と `dcpromo.log` の中で見つけ、そこからさかのぼって原因を探します[[9]](#ch24-ref-9)。

昇格がうまくいかなかったときは、まず、前提条件、Adprep、ディレクトリの作成、初期複製、SYSVOL、広告、業務の接続のどの段階で問題が起きたかを分けます。段階によって調べるログと対処が違うからです（[4.10.2節](#ch24-deployment-diagnosis-7503fc8)）。調べるときは、ログに出た具体的な結果、接続先、パーティション、権限を記録してください。ログに書かれていない内部の段階やイベント ID は、推測で補わないでください。昇格と降格は、途中まで進めばディレクトリに何かを書き残す変更です。失敗した後に同じ操作をそのまま繰り返すと前回の残りと衝突することがあるので、繰り返す前に何が残っているかを確かめてください（[4.10.4節](#ch24-deployment-diagnosis-b9f9b6f)、[4.10.5節](#ch24-deployment-diagnosis-5f38325)）。

<a id="ch24-deployment-diagnosis-7503fc8" name="ch24-deployment-diagnosis-7503fc8"></a>

#### 4.10.2 展開のログ

昇格と降格のログは、処理の段階ごとに次の場所へ分かれて記録されます[[9]](#ch24-ref-9)。

| 段階 | ログの場所 |
| --- | --- |
| 役割の導入（Windows サービシング） | `%SystemRoot%\Logs\CBS\*` |
| 構成の操作（Server Manager / ADDSDeployment） | `%SystemRoot%\debug\dcpromoui.log` |
| 昇格・降格の本処理 | `%SystemRoot%\debug\dcpromo.log`、およびイベントログ（`System`、`Application`、`Directory Service`、`DFS Replication` など） |
| フォレストとドメインの準備 | `%SystemRoot%\debug\adprep\logs` のログ |
| 展開処理の全体 | `DirectoryServices-Deployment` の `Operational` イベントログ |

これらのログは、既定で最も詳しく記録するよう設定されています[[9]](#ch24-ref-9)。失敗した段階ごとに確認すべきログの対応は、[図24-17](#figure-24-installation-promotion-15)のとおりです。

<a id="figure-24-installation-promotion-15" name="figure-24-installation-promotion-15"></a>

![図24-17 失敗した段階と読むログ](../images/24-installation-promotion-15.png)

**図24-17**　失敗した段階と読むログ

[図24-17](#figure-24-installation-promotion-15)のとおり、昇格でつまずいた段階によって参照するログは明確に分かれます。役割の追加の失敗はサービシングのログ、構成の操作は `dcpromoui.log`、フォレストやドメインの準備は `adprep` 配下のログ、昇格の本処理は `dcpromo.log` とイベントログ、再起動後の提供に関わる問題は Directory Service・System・DFS Replication のイベントログを確認します。また、`dcpromoui.log` に詳しい記録がない場合や途中で途切れている場合は、DirectoryServices-Deployment の Operational ログを合わせて調べます。

対象 DC で展開ログのファイルと内容を確認するコマンドの例です。

```powershell
Get-ChildItem -LiteralPath "$env:SystemRoot\debug" -Filter 'dcpromo*.log'
Get-Content -LiteralPath "$env:SystemRoot\debug\dcpromoui.log" -TotalCount 30
Get-Content -LiteralPath "$env:SystemRoot\debug\dcpromo.log" -Tail 30
Test-Path -LiteralPath "$env:SystemRoot\debug\adprep"
Get-ChildItem -LiteralPath "$env:SystemRoot\debug\adprep"
```

<a id="ch24-screen-verify-20-11-a" name="ch24-screen-verify-20-11-a"></a>

![画面24-32a dcpromoui.log と dcpromo.log の場所と内容](../images/captures/VERIFY-24-11-a.png)

**画面24-32a**　dcpromoui.log と dcpromo.log の場所と内容

<a id="ch24-screen-verify-20-11-b" name="ch24-screen-verify-20-11-b"></a>

![画面24-32b Adprep のログのフォルダー](../images/captures/VERIFY-24-11-b.png)

**画面24-32b**　Adprep のログのフォルダー

昇格を終えた DC のログは、`%SystemRoot%\debug` で確認できます。昇格済みの追加 DC（画面内は `DC02`）の `%SystemRoot%\debug` にある昇格のログを確認したのが、[画面24-32a](#ch24-screen-verify-20-11-a)と[画面24-32b](#ch24-screen-verify-20-11-b)です。画面24-32a の `Get-ChildItem … -Filter dcpromo*.log` は、`DCPROMO.LOG` と `dcpromoui.log` を返します（Windows のファイル名は大文字と小文字を区別しないため、`DCPROMO.LOG` は `dcpromo.log` として読めます）。

`dcpromoui.log` の先頭 30行には、`opening log file C:\WINDOWS\debug\dcpromoui.log`、`running Windows NT 10.0 build 26100` に続いて、`VerifyUserCredentialPermissions` などの関数に入った記録が並び、構成の操作がどの検査から始まったかを追えます。

`dcpromo.log` の末尾 30行は本処理の最後の部分で、`Replicating data ...: Received 3918 out of approximately 3918 objects` のようにドメイン NC の複製の進み具合が記録され、続いて ForestDnsZones と DomainDnsZones の複製、`Configuring service NTDS` などのサービス構成があり、`The attempted domain controller operation has completed` の後、`DsRolepSetOperationDone returned 0` の行で終わります。UI の操作の記録と本処理の記録が別のファイルに分かれているので、失敗したときはどちらの段階で止まったかによって読むファイルを選びます。

最後の `Test-Path …\debug\adprep` は `True` を返し、画面24-32b のとおり `debug\adprep` の中には `logs` フォルダーがあります[[11]](#ch24-ref-11)。

どのログを読むかは、失敗した段階で決まります。役割の追加（`Install-WindowsFeature`）に失敗したなら CBS などの Windows のサービシングのログ、昇格の本処理なら dcpromo のログを確認します。フォレストやドメインの準備なら Adprep のログ、再起動の後の提供の問題なら Directory Service、System、DFS Replication のイベントログを確認してください[[9]](#ch24-ref-9)。すべてのログから最初の Error を探すのではなく、表示されたエラーをログの中で見つけ、そこからさかのぼって直前の処理と依存関係を追います。正常に昇格したときのログと比べると、異常が起きた箇所を特定できます。Adprep のログは、結果がスキーマの拡張やフォレスト・ドメインの準備の問題を示しているときに、DirectoryServices-Deployment のログは、`dcpromoui.log` に詳しい情報がないか途中で途切れているときに調べます[[9]](#ch24-ref-9)。

参考資料に掲載されているエラーの一覧には、旧 OS でしか起きないエラーや、Syskey のような歴史的な項目も含まれています[[9]](#ch24-ref-9)。一覧にあるからといって Windows Server 2025 で起きるものとして手順に組み込まず、実際に表示されたメッセージ、cmdlet の仕様、ログを優先してください。

<a id="ch24-deployment-diagnosis-30a2335" name="ch24-deployment-diagnosis-30a2335"></a>

#### 4.10.3 終了コード

昇格・降格の終了コード（`1`〜`4` が成功であり `0` ではない仕様。[3.1.5節](#ch24-deployment-inputs-69ece57)）とあわせて、対象サーバー上の管理者 PowerShell から `DirectoryServices-Deployment` の `Operational` ログを取得すると、前提検査（イベント `103`）や展開処理の結果メッセージを時系列で確認できます。

```powershell
Get-WinEvent -LogName 'Microsoft-Windows-DirectoryServices-Deployment/Operational' -MaxEvents 20 |
    Format-Table TimeCreated, Id, LevelDisplayName, Message -Wrap
```

終了コードが成功を示していても、それは昇格の処理が終わったことを表すだけです。再起動の後に DC として提供できているかどうかは、[2.8.1節](#ch24-dc-readiness-535432c)の条件で別に確かめます。

<a id="ch24-deployment-diagnosis-b9f9b6f" name="ch24-deployment-diagnosis-b9f9b6f"></a>

#### 4.10.4 失敗の後に残る状態

昇格が失敗したとき、どこまで進んでいたかによって残る状態は異なります。役割だけが入った状態、Adprep まで進んだ状態、DC のオブジェクトがディレクトリに作られた状態、データベースは受け取ったが初期同期が終わらない状態、SYSVOL が準備できていない状態など、いくつかの段階が考えられます。DC のオブジェクトがまだ作られていなければ昇格をそのままやり直せることが多いものの、作成後であれば整理を済ませてからやり直さなければなりません。そのため、「インストールに失敗したので最初から」と一律に扱わず、ディレクトリに何が書かれ、どのサービスが構成されたかを、ログ（[4.10.2節](#ch24-deployment-diagnosis-7503fc8)）とディレクトリの読み取りで確かめます。

役割のインストールは取り消せても、Adprep によるスキーマの拡張は、フォレストに複製された後は単純には元に戻せません。追加したスキーマの定義は削除できず、無効にすることしかできないからです（[第2章](02-schema.md#ch02-change-constraints)）。また、サーバーの OS を初期化しても、ディレクトリの側に作られた DC のメタデータ、SPN、DNS のレコードは残るので、別に整理が必要になる場合があります。逆に、DC のオブジェクトがまだ作られていない段階で失敗したのなら、メタデータのクリーンアップは必要ありません。

どう回復するかは、対象のサーバーの状態、フォレストの側に作られたもの、複製の相手、操作マスター、使えるバックアップによって決まります。やり直す前に、正常な DC の側で、失敗したサーバーのオブジェクトがどう見えているかを確かめ、その状態に合った現行の手順を選びます。内部のフラグや属性を手で書き換えて前提の検査を通すと、検査が守っていた条件が満たされないまま処理が進み、状態がさらに崩れます。そうした方法は取らないでください。

<a id="ch24-deployment-diagnosis-5f38325" name="ch24-deployment-diagnosis-5f38325"></a>

#### 4.10.5 失敗したときに記録する状態

昇格に失敗したときは、少なくとも次の状態を記録してください。

- 失敗したサーバーの役割の状態
- ドメインへの参加の状態
- 再起動の保留
- 選んだ展開の形態
- 対象のフォレストとドメイン
- ログの最後の処理
- Adprep の結果
- 作られた DC のオブジェクト
- 受け取った NC
- SYSVOL の状態

これらがそろえば、役割の導入、前提の検査、準備、初期複製、提供の開始のどこで止まったかを判断できます。対象サーバー上と正常な DC 側の状態をまとめて採取するコマンドの例は次のとおりです。

```powershell
# 対象サーバー上：役割・ドメイン参加状態・再起動保留・展開ログ末尾を確認
Get-WindowsFeature -Name AD-Domain-Services | Format-Table Name, InstallState
(Get-CimInstance Win32_ComputerSystem) | Format-List Name, Domain, PartOfDomain, DomainRole
[pscustomobject]@{
    CBSRebootPending  = Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending'
    WURebootRequired  = Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired'
    PendingFileRename = $null -ne (Get-ItemProperty -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager' -Name 'PendingFileRenameOperations' -ErrorAction SilentlyContinue)
} | Format-List
Get-Content -LiteralPath "$env:SystemRoot\debug\dcpromo.log" -Tail 20 -ErrorAction SilentlyContinue
```

```powershell
# 正常な既存 DC 上：失敗したサーバーのオブジェクト残存を確認
$target = 'srv01'
Get-ADComputer -Filter "Name -eq '$target'" -Server 'dc01.ad.example.com'
Get-ADObject -SearchBase "CN=Sites,$((Get-ADRootDSE -Server 'dc01.ad.example.com').configurationNamingContext)" `
    -LDAPFilter "(&(objectClass=server)(cn=$target))" -Server 'dc01.ad.example.com'
```

同じ名前で昇格をやり直す場合は特に、別の GUID を持つ古い NTDS Settings、SPN、DNS のレコード、操作マスターの割り当てが残っていないかを確かめてください。前回の失敗で残った同じ名前のオブジェクトと、現役のほかの DC のオブジェクトを取り違えないように、GUID やサーバー名で照合してください。何が残っているかを知らないまま一括でクリーンアップすると、現役の DC のレプリカやサービスの識別子まで消してしまう危険があります。

バックアップや IFM のメディアを使った場合は、作成元の OS、DC の種類（書き込み可能か RODC か、GC か）、含まれる NC、データベースの形式、作成した時点を記録と照合してください。メディアが同じフォルダーに置いてあるだけでは、今回の昇格に使えるとは限りません（[2.5.15節](#ch24-directory-and-replicas-0ed7e51)）。

<a id="ch24-summary" name="ch24-summary"></a>

## まとめ

DC になるとは、そのサーバーがフォレストのディレクトリに DC として書き加えられ、ほかの DC やクライアントから使える状態になることであり、AD DS のプログラムがサーバーに入ることではありません（[2.1節](#ch24-role-and-promotion)）。役割の導入はサーバーの中で完結しますが、昇格（`DsRoleSvc`）はスキーマ、構成、ドメインの各 NC に DC を表すオブジェクトを作り、複製、DNS、SYSVOL、サービスを整えます。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 4つの昇格形態（新規フォレスト・新規ドメイン・追加 DC・RODC）では、何が新しく作られ何が複製されるか | 新規フォレストの最初の DC は全パーティションを新規作成し、新規ドメインの最初の DC はスキーマ・構成 NC を複製してドメイン NC だけを新規作成します。追加 DC は既存ドメインの完全レプリカを、RODC は読み取り専用レプリカを受け取ります。 | [2.2節](#ch24-promotion-types) |
| 昇格を実行する前に、機能レベル・DNS・権限などの不備をどのように検出するか | 展開形態ごとの `Test-ADDS*` コマンドレット（`Test-ADDSDomainControllerInstallation` など）で昇格を実行せずに前提を検査し、イベント `103` や展開ログでエラーと警告を確認します。 | [2.3節](#ch24-promotion-prerequisites)、[4.3節](#ch24-observe-promotion-prerequisites) |
| 新しいバージョンの DC を導入するとき、Adprep を手動で実行しなければならないのはどのような場合か | 新しいサーバーを昇格する場合は昇格処理の中で自動実行されますが、既存の DC の OS をインプレースアップグレードする場合は昇格を通らないため、事前に手動で `forestprep` と `domainprep` を実行する必要があります。 | [2.4節](#ch24-permissions-and-adprep)、[4.4.2節](#ch24-observe-child-adprep-revisions) |
| IFM メディアを使って追加 DC を昇格すれば、既存の DC とのネットワーク通信は不要になるか | いいえ。IFM で削減できるのは初期データの転送量だけであり、メディア作成後の差分の複製や認証・構成登録には既存 DC との通信が必須です。また、作成元 DC の DNT カウンターも引き継がれます。 | [2.5節](#ch24-directory-and-replicas)、[4.8節](#ch24-observe-directory-and-replicas) |
| 昇格した DC をほかの DC やクライアントが見つけるために、DNS には何が登録されるか | Netlogon が `_ldap._tcp.dc._msdcs.<ドメイン名>` などの SRV レコードと `<DSA GUID>._msdcs.<フォレストルート>` の CNAME レコードを登録し、既存 DNS との委任や転送によって名前解決できる状態を作ります。 | [2.6節](#ch24-dns-delegation)、[4.5.4節](#ch24-observe-promo-dns) |
| ディレクトリの初期複製が終わったのに、新 DC からグループポリシーが配られないのはなぜか | SYSVOL のファイルは AD 複製とは別に DFSR で初期同期されるためです。同期が完了して `SysVolReady=1`（イベント `4604`）となり、NTDS・Netlogon・KDC・W32Time・DFSR が稼働して初めて提供可能になります。 | [2.7節](#ch24-sysvol-and-services)、[4.6節](#ch24-observe-sysvol-and-services) |
| 昇格完了の再起動が終われば、直ちに古い DC を降格してよいか | いいえ。全必要パーティションの同期、SYSVOL 初期同期（`SysVolReady=1`）、DNS 登録、GC の準備、FSMO 配置、固定接続アプリの切り替え、新 DC でのバックアップをすべて確かめてから旧 DC を降格します。 | [2.8節](#ch24-dc-readiness) |
| 操作マスターや GC・DNS を兼ねる DC で、通常の降格と強制降格（`-ForceRemoval`）の扱いはどう違うか | 通常の降格では保持中の操作マスターが既存 DC へ自動転送されメタデータも整理されますが、他 DC と通信できない強制降格では転送できず孤立メタデータが残るため、`-DemoteOperationMasterRole` の明示と直後のメタデータクリーンアップが必要です。 | [2.9節](#ch24-dc-demotion)、[4.9節](#ch24-observe-dc-demotion) |

<a id="ch24-related" name="ch24-related"></a>

関係する章は次のとおりです。スキーマとそのバージョンは[第2章](02-schema.md#ch02-overview)、昇格の前提になる DNS の登録と DC の探索は[第5章](05-dns-ad.md#ch05-overview)、SYSVOL の複製と FRS からの移行は[第13章](13-sysvol-dfsr.md#ch13-overview)、操作マスターの転送と強制転送は[第14章](14-operations-masters.md#ch14-overview)で解説しています。DC の世代と機能レベルの関係は[第23章](23-functional-levels.md#ch23-overview)、子ドメインや別ツリーで作られるフォレスト内の信頼は[第29章](29-trusts.md#ch29-overview)、仮想 DC の復元保護とクローン作成は[第26章](26-virtualized-domain-controllers.md#ch26-overview)、症状別の切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-overview)を参照してください。

[第25章](25-domain-join-secure-channel.md#ch25-overview)では、稼働した DC へメンバーサーバーやクライアント端末を参加させ、コンピューター アカウントのパスワードの自動更新と Netlogon セキュアチャネルを維持する仕組みを説明します。

<a id="ch24-references" name="ch24-references"></a>

## 参考資料

- [1] <a id="ch24-ref-1" name="ch24-ref-1"></a>Install Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/install-active-directory-domain-services--level-100-
- [2] <a id="ch24-ref-2" name="ch24-ref-2"></a>Active Directoryインストール ウィザードの技術参照（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc755901(v=ws.10)
- [3] <a id="ch24-ref-3" name="ch24-ref-3"></a>Upgrade domain controllers。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/upgrade-domain-controllers
- [4] <a id="ch24-ref-4" name="ch24-ref-4"></a>Active Directory Domain Services functional levels。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/active-directory-functional-levels
- [5] <a id="ch24-ref-5" name="ch24-ref-5"></a>Database 32k pages for Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/32k-pages-optional-feature
- [6] <a id="ch24-ref-6" name="ch24-ref-6"></a>LDAP signing overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing
- [7] <a id="ch24-ref-7" name="ch24-ref-7"></a>DC Locator。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/dc-locator
- [8] <a id="ch24-ref-8" name="ch24-ref-8"></a>ActiveDirectory module。https://learn.microsoft.com/en-us/powershell/module/activedirectory/?view=windowsserver2025-ps
- [9] <a id="ch24-ref-9" name="ch24-ref-9"></a>Troubleshoot domain controller deployment。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/troubleshooting-domain-controller-deployment
- [10] <a id="ch24-ref-10" name="ch24-ref-10"></a>Demote domain controllers and domains。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/demoting-domain-controllers-and-domains--level-200-
- [11] <a id="ch24-ref-11" name="ch24-ref-11"></a>Install a Replica Windows Server 2012 Domain Controller in an Existing Domain (Level 200)。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/install-a-replica-windows-server-2012-domain-controller-in-an-existing-domain--level-200-
- [12] <a id="ch24-ref-12" name="ch24-ref-12"></a>Install a Windows Server 2012 Active Directory Read-Only Domain Controller (RODC) (Level 200)。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/rodc/install-a-windows-server-2012-active-directory-read-only-domain-controller--rodc---level-200-
- [13] <a id="ch24-ref-13" name="ch24-ref-13"></a>Uninstall-ADDSDomainController。https://learn.microsoft.com/en-us/powershell/module/addsdeployment/uninstall-addsdomaincontroller
- [14] <a id="ch24-ref-14" name="ch24-ref-14"></a>Installing an Additional Domain Controller by Using IFM。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-R2-and-2008/cc816722(v=ws.10)
- [15] <a id="ch24-ref-15" name="ch24-ref-15"></a>Passwords technical overview。https://learn.microsoft.com/en-us/windows-server/security/kerberos/passwords-technical-overview
- [16] <a id="ch24-ref-16" name="ch24-ref-16"></a>Use the UserAccountControl flags to manipulate user account properties。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/useraccountcontrol-manipulate-account-properties
- [17] <a id="ch24-ref-17" name="ch24-ref-17"></a>Security identifiers。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-security-identifiers
- [18] <a id="ch24-ref-18" name="ch24-ref-18"></a>Clean up Active Directory Domain Controller server metadata。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/ad-ds-metadata-cleanup
- [19] <a id="ch24-ref-19" name="ch24-ref-19"></a>Best practices for Active Directory domains that use single-label DNS names。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/deployment-operation-ad-domains
- [20] <a id="ch24-ref-20" name="ch24-ref-20"></a>Transfer or seize Operation Master roles in Active Directory Domain Services。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/transfer-or-seize-operation-master-roles-in-ad-ds
- [21] <a id="ch24-ref-21" name="ch24-ref-21"></a>Adprep。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/adprep
- [22] <a id="ch24-ref-22" name="ch24-ref-22"></a>Install a New Windows Server 2012 Active Directory Child or Tree Domain (Level 200)。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/install-a-new-windows-server-2012-active-directory-child-or-tree-domain--level-200-
- [23] <a id="ch24-ref-23" name="ch24-ref-23"></a>Securing domain controllers against attack。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/securing-domain-controllers-against-attack
- [24] <a id="ch24-ref-24" name="ch24-ref-24"></a>ms-DS-KrbTgt-Link attribute。https://learn.microsoft.com/windows/win32/adschema/a-msds-krbtgtlink
- [25] <a id="ch24-ref-25" name="ch24-ref-25"></a>Active Directory accounts（KRBTGT account）。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-default-user-accounts#krbtgt-account
- [26] <a id="ch24-ref-26" name="ch24-ref-26"></a>What's new in Windows Server 2025（DomainLevel / ForestLevel 10 を含む AD DS の変更点）。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [27] <a id="ch24-ref-27" name="ch24-ref-27"></a>Active Directory Domain Services maximum limits and scalability（DNT によるオブジェクト作成数上限と IFM での引き継ぎ）。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/active-directory-domain-services-maximum-limits
- [28] <a id="ch24-ref-28" name="ch24-ref-28"></a>Simplified administration in Active Directory Domain Services（DsRoleSvc と前提検査項目）。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/ad-ds-simplified-administration
- [29] <a id="ch24-ref-29" name="ch24-ref-29"></a>What's new in Active Directory Domain Services installation and removal（CriticalReplicationOnly と既知の事象）。https://learn.microsoft.com/windows-server/identity/ad-ds/deploy/what-s-new-in-active-directory-domain-services-installation-and-removal
- [30] <a id="ch24-ref-30" name="ch24-ref-30"></a>Install a New Windows Server 2012 Active Directory Forest (Level 200)（最初の DC の優先 DNS ループバック設定）。https://learn.microsoft.com/windows-server/identity/ad-ds/deploy/install-a-new-windows-server-2012-active-directory-forest--level-200-

[前の章：第23章](23-functional-levels.md)｜[目次](../README.md#章一覧)｜[次の章：第25章](25-domain-join-secure-channel.md)
