# Active Directory パフォーマンスと内部リソース消費の仕組み

[前の章：第68章](68-routine-operations.md)｜[目次](../README.md#章一覧)｜[次の章：第70章](70-troubleshooting-diagnostics.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。NTDS・Extensible Storage Engine（ESE）・キー配布センター（KDC）・Netlogon の性能の仕組みは、Windows Server 2016／2019／2022 と共通です[[1]](#ch69-ref-1)[[2]](#ch69-ref-2)。Windows Server 2025 では、マルチコアおよび Non-Uniform Memory Access（NUMA）への対応と診断項目が拡張されています[[3]](#ch69-ref-3)。

<a id="ch69-key-points" name="ch69-key-points"></a>

**この章のキーポイント**

- Active Directory（AD）ではディレクトリ検索と認証が 1つの [`lsass.exe`](../GLOSSARY.md#term-lsass) プロセス内で CPU・スレッド・キャッシュを共有しているため、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）検索の負荷が高まると、同じ[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）上のログオン処理まで遅れることがあります。
- LDAP 検索では、返す件数が少なくても[インデックス](../GLOSSARY.md#term-directory-index)を使えない部分一致などの条件だと DC が多数のオブジェクトを走査し、`lsass.exe` の CPU 消費が急増します。[イベント 1644](../GLOSSARY.md#term-ldap-event-1644)には、調べた件数と返した件数、実際に使ったインデックスが記録されます。
- 認証の遅れが CPU の不足によるとは限りません。たとえば NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）のパススルー認証で同時処理の上限に達した場合は、[Netlogon](../GLOSSARY.md#term-netlogon) のカウンターに待ちが表れます。
- データベースのよく使うページがメモリー上の [ESE](../GLOSSARY.md#term-ese) キャッシュに収まらないと、CPU 使用率が低く見えてもディスク読み取り待ちで応答が劣化します。
- 検索自体が軽くても、要求のたびに [LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）接続を張り直すと毎回 TLS ハンドシェイクとバインドが発生し、クライアント側の応答時間が大きく伸びるとともに DC 上の `lsass.exe` の CPU も消費します。

**目次**

- [1. 概要：AD のパフォーマンスと内部リソース消費とは何か](#ch69-overview)
  - [1.1 AD のパフォーマンスと内部リソース消費とは何か](#ch69-overview-0878a43)
  - [1.2 lsass.exe への処理集約と動的キャッシュのメリット](#ch69-overview-a83cc44)
  - [1.3 全体像](#ch69-ov-flow)
- [2. 基本：lsass.exe のリソース共有・インデックス・認証・接続負荷の仕組み](#ch69-basics)
  - [2.1 `lsass.exe` に集まる処理と ATQ のスレッド](#ch69-lsass-atq)
  - [2.2 ESE のキャッシュとメモリー、ディスクの読み書き](#ch69-ese-cache-io)
  - [2.3 インデックスと検索の費用](#ch69-ldap-search-cost)
  - [2.4 認証の方式と DC の負荷](#ch69-authentication-load)
  - [2.5 LDAPS の接続の張り直しと TLS の処理の負荷](#ch69-ldaps-connection-reuse)
  - [2.6 グループポリシー、トークン、複製に由来する負荷](#ch69-background-load)
  - [2.7 容量の目安と平常時の基準](#ch69-capacity-baseline)
  - [2.8 状態の確認に使う値とコマンド](#ch69-observations)
- [3. 詳細：Windows Server 2025 の性能変更と 1644・包括診断](#ch69-details)
  - [3.1 Windows Server 2025 での性能に関する変更](#ch69-server2025-performance)
  - [3.2 イベント 1644 による高負荷検索の特定](#ch69-ldap-event-1644)
  - [3.3 Active Directory Diagnostics による包括診断](#ch69-ad-diagnostics-report)
  - [3.4 設定値・既定値・上限の一覧](#ch69-values)
- [4. 実機で確かめる：診断レポート・認証カウンター・LDAPS 再利用・WMI・イベント 1644 の動作](#ch69-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch69-ho-tools)
  - [4.2 DC の主要カウンターと診断レポートを確認する](#ch69-observe-ad-diagnostics-report)
  - [4.3 認証方式ごとのカウンターの変化を確認する](#ch69-observe-authentication-load)
  - [4.4 LDAPS 接続の再利用による所要時間と検索条件別の lsass.exe CPU 消費を確認する](#ch69-observe-ldaps-connection-reuse)
  - [4.5 軽量な WMI クラス（Win32_OperatingSystem）の応答時間で WMI 基盤を切り分ける](#ch69-observe-fast-wmi-query-timing)
  - [4.6 NTDS\Diagnostics の設定とイベント 1644 の記録を確認する](#ch69-observe-field-engineering-1644)
- [まとめ](#ch69-summary)
- [参考資料](#ch69-references)

<a id="ch69-overview" name="ch69-overview"></a>

## 1. 概要：AD のパフォーマンスと内部リソース消費とは何か

<a id="ch69-overview-0878a43" name="ch69-overview-0878a43"></a>

### 1.1 AD のパフォーマンスと内部リソース消費とは何か

AD のディレクトリ検索（[第17章](17-directory-search.md#ch17-overview)）、[Kerberos](../GLOSSARY.md#term-kerberos) や NTLM の認証（[第31章](31-kerberos.md#ch31-overview)・[第32章](32-ntlm-authentication.md#ch32-overview)）、対話型ログオン（[第33章](33-interactive-logon.md#ch33-overview)）、およびデータストアのページ管理（[第3章](03-data-store.md#ch03-overview)・[第4章](04-database-32k-pages.md#ch04-overview)）は、すべて DC の `lsass.exe` 内で CPU 時間、スレッド、メモリー上の ESE キャッシュを共有して動きます[[1]](#ch69-ref-1)[[12]](#ch69-ref-12)。始業時などに要求が集中すると、AD がエラーを返していなくても DC の応答が遅れ、サインインや検索の遅延として表れます。

AD の性能とリソース消費には、次の特徴があります。

- **単一プロセスでのリソース共有**：LDAP・LDAPS の検索、[KDC](../GLOSSARY.md#term-kdc) によるチケット発行、NTLM 検証、複製、さらに複製が `lsass.exe` 内で同じ CPU、[Asynchronous Thread Queue](../GLOSSARY.md#term-atq)（ATQ）スレッド、ESE キャッシュを分け合います[[12]](#ch69-ref-12)。AD 統合 [Domain Name System](../GLOSSARY.md#term-dns)（DNS）ゾーンのレコードの読み取りと更新も、ディレクトリ処理として同じ `lsass.exe` 内で行われます（DNS サーバーサービス自体は別プロセス `dns.exe` で動作します）。
- **応答件数と走査量の分離**：LDAP 検索の負荷は返した件数ではなく、条件に合う候補を絞るまでに DC が調べたオブジェクト数とページ参照数で決まります[[7]](#ch69-ref-7)[[13]](#ch69-ref-13)。
- **CPU 以外の待ち行列の存在**：メモリー不足によるディスク読み取り待ちや、NTLM パススルー認証の同時処理上限（`MaxConcurrentApi`）によるセマフォ待ちでは、CPU 使用率が低く見えても応答が遅れます[[2]](#ch69-ref-2)[[9]](#ch69-ref-9)。

| 保証すること | 保証しないこと |
| --- | --- |
| LDAP 管理制限（`MaxPageSize`・`MaxQueryDuration`・`MaxTempTableSize`）により、1回の応答件数や実行時間・一時表の肥大に上限をかけること[[4]](#ch69-ref-4) | 管理制限だけで DC が走査するオブジェクト数や CPU 消費を抑えること[[4]](#ch69-ref-4) |
| 空きメモリーの範囲で ESE キャッシュを自動拡張し、よく使うデータベースページをメモリー上に保持すること[[21]](#ch69-ref-21) | ほかのプロセスがメモリーを要求したときに ESE キャッシュの大きさを固定して守ること[[21]](#ch69-ref-21) |
| Kerberos で発行済みチケットを再利用することで、業務サーバーから DC への毎回の問い合わせを省くこと[[9]](#ch69-ref-9) | NTLM パススルー認証や使い捨ての LDAPS 接続で DC 側の同時処理待ちや TLS 負荷が発生しないこと[[9]](#ch69-ref-9) |

パフォーマンスとリソース消費の仕組みは、次の作業で必要になります。

| 作業 | 必要になる場面 |
| --- | --- |
| 運用 | DC の CPU 高騰やログオン遅延が起きたときに、重い LDAP 検索・ディスク I/O・NTLM セマフォ待ち・LDAPS ハンドシェイクのどれが支配的かを切り分け、平常時の基準値と比べて異常を判断する |
| セキュリティ | 広すぎる監査の[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）や過剰なディレクトリ列挙が DC の可用性を下げていないかを確かめ、保護強度を保ったまま負荷を抑える |
| 移行と設計 | DC のハードウェアサイジングや仮想化のメモリー配分、Windows Server 2025 のマルチコア／NUMA 対応・[32KB ページ](../GLOSSARY.md#term-32kb-pages)の適用の可否を判断する |

<a id="ch69-overview-a83cc44" name="ch69-overview-a83cc44"></a>
<a id="ch69-overview-1872080" name="ch69-overview-1872080"></a>

### 1.2 lsass.exe への処理集約と動的キャッシュのメリット

AD では、ディレクトリ処理と認証処理が1つの `lsass.exe` プロセスに統合されており、動的な ESE キャッシュと ATQ のスレッドで次の要件を満たします[[1]](#ch69-ref-1)[[12]](#ch69-ref-12)[[21]](#ch69-ref-21)。

- 1台の DC が多数のクライアントからの認証要求とディレクトリ検索を低い遅延で同時に処理できること
- 認証（KDC・NTLM・セキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)））とディレクトリ検索（LDAP）が同じアカウント情報とデータベースページをプロセス間通信なしで直接参照できること
- データベースの大きさに合わせて利用可能なメモリーを柔軟にキャッシュへ割り当て、ディスク I/O を最小化できること

AD では `lsass.exe` 内にディレクトリシステムエージェント（[DSA](../GLOSSARY.md#term-dsa)）、ESE、KDC、Netlogon が同居し、同じアカウント情報とデータベースページを直接参照しながら非同期 I/O でスレッドを共有します[[12]](#ch69-ref-12)[[21]](#ch69-ref-21)。また、既定の LDAP 管理制限が応答件数と実行時間に上限を設け、検索の負荷軽減自体は[スキーマ](../GLOSSARY.md#term-schema)のインデックスとクライアントのフィルター設計で行います[[4]](#ch69-ref-4)[[13]](#ch69-ref-13)。

この設計では、運用とチューニングで次の課題に対処する必要があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| `lsass.exe` のリソース競合 | 重い検索が ATQ スレッドと CPU を占有して認証や他の検索を待たせる状態を確認し、切り分ける | `MaxPoolThreads`、ATQ カウンター、LDAP 管理制限（[2.1節](#ch69-lsass-atq)） |
| キャッシュ溢れと書き込み遅延 | データベースがメモリーに収まっているかと、ログ書き込みが阻害されていないかを調べる | ESE キャッシュ カウンター、`Avg Disk sec/Read`、ウイルス対策の除外（[2.2節](#ch69-ese-cache-io)） |
| 非効率な LDAP 検索の走査 | 返した件数ではなく調べた件数と使用インデックスから重い検索を特定し、フィルターとインデックスを整える | `searchFlags`、イベント 1644（[2.3節](#ch69-ldap-search-cost)・[3.2節](#ch69-ldap-event-1644)） |
| NTLM パススルー認証の詰まり | CPU に余裕があっても発生する同時検証の上限待ちを検出し、Kerberos 化や上限調整で解消する | Kerberos チケット再利用、Netlogon セマフォ カウンター、`MaxConcurrentApi`（[2.4節](#ch69-authentication-load)） |
| 接続確立と背景処理の負荷 | 使い捨て LDAPS の TLS 負荷、重い Windows Management Instrumentation（WMI）フィルター、トークン肥大、非リンク属性複製の影響を抑える | LDAPS 接続再利用、Kerberos [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）、軽量 WMI クラス、平常時のベースライン計測（[2.5節](#ch69-ldaps-connection-reuse)〜[2.7節](#ch69-capacity-baseline)） |

<a id="ch69-ov-flow" name="ch69-ov-flow"></a>

### 1.3 全体像

`lsass.exe` 内部の ATQ スレッドと ESE キャッシュを複数の処理が共有する経路を、[図69-1](#figure-69-performance-resource-consumption-01)に示します。

<a id="figure-69-performance-resource-consumption-01" name="figure-69-performance-resource-consumption-01"></a>

![図69-1 lsass.exe 内部の ATQ スレッドと ESE キャッシュの処理経路](../images/69-performance-resource-consumption-01.png)

**図69-1**　lsass.exe 内部の ATQ スレッドと ESE キャッシュの処理経路

[図69-1](#figure-69-performance-resource-consumption-01)では、DC に届く LDAP と LDAPS の検索・更新を `lsass.exe` 内の ATQ スレッドが受け取り、DSA を経て ESE キャッシュまたはディスク上の [`ntds.dit`](../GLOSSARY.md#term-ntds-dit) へ渡します。Kerberos と NTLM の認証も同じプロセスの中で ESE キャッシュを参照し、CPU 時間・スレッド・キャッシュを分け合います。そのため、ある業務システムがインデックスを使えない重い LDAP 検索を大量に送るとスレッドやキャッシュが使い尽くされ、関係がないように見えるログオンの応答や [AD 統合 DNS ゾーン](../GLOSSARY.md#term-ad-integrated-zone)の読み取りまで遅くなります。

<a id="ch69-basics" name="ch69-basics"></a>

## 2. 基本：lsass.exe のリソース共有・インデックス・認証・接続負荷の仕組み

<a id="ch69-lsass-atq" name="ch69-lsass-atq"></a>

### 2.1 `lsass.exe` に集まる処理と ATQ のスレッド

DC では、ディレクトリと認証の処理が 1つの `lsass.exe` プロセスに集まっているため、要求を受け取る ATQ スレッドが詰まると、DC 全体の応答が遅れます。

<a id="ch69-lsass-atq-6f30e2a" name="ch69-lsass-atq-6f30e2a"></a>

#### 2.1.1 1つのプロセスで動くディレクトリと認証の処理

DC では、**`lsass.exe`（Local Security Authority Subsystem Service）** という1つのプロセスの中で、LDAP の検索、Kerberos のチケットの発行（KDC）、NTLM の検証、SAM のリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）、[ディレクトリの複製](../GLOSSARY.md#term-ad-replication)（DRA）、ガベージコレクションが動いています（[第3章 2.1節](03-data-store.md#ch03-store-layers)）[[12]](#ch69-ref-12)。

要求がどこで受け取られ、何を共有するかを[図69-1](#figure-69-performance-resource-consumption-01)に示します。

<a id="ch69-lsass-atq-88607e8" name="ch69-lsass-atq-88607e8"></a>

#### 2.1.2 ATQ のスレッドと LDAP の管理制限

ATQ は、LDAP の要求などを非同期の I/O で受け取り、スレッドに割り当てて処理する仕組みです。LDAP のポリシーの `MaxPoolThreads` は、DC がネットワークの入出力の待ち受けに使うスレッド数の、プロセッサあたりの上限です。この値は、同時に LDAP の要求を処理できるスレッド数の上限も決めます。既定値はプロセッサあたり4スレッドです[[4]](#ch69-ref-4)。

軽い検索なら、1つの要求はすぐに終わり、少ないスレッドで多くの要求を処理できます。ところが、1回に数百ミリ秒から数秒かかる重い検索が同時にいくつも届くと、その検索がスレッドを使い続け、後から届いた軽い要求は順番を待たされます。時間のかかる検索が大量に届くと ATQ の LDAP 用スレッドが使い尽くされ、その状態はパフォーマンスカウンターに現れます[[13]](#ch69-ref-13)。主なカウンターの意味と詰まっているときの兆候は次のとおりです。

| パフォーマンスカウンター | 示す内部動作 | 負荷が高いときの典型的な兆候 |
|---|---|---|
| `NTDS\ATQ Threads Total` / `ATQ Threads LDAP` | 現在確保・稼働している ATQ スレッド数と LDAP 用スレッド数 | 上限付近から下がらない |
| `NTDS\ATQ Request Latency` / `ATQ Estimated Queue Delay` | 要求の処理にかかる時間と、要求がスレッドに割り当てられるまで待つ時間 | 待ち時間は0に近いのが望ましい。処理時間は絶対値より、平常時の値からの変化で判断する[[13]](#ch69-ref-13) |
| `Process(lsass)\% Processor Time` | `lsass.exe` による CPU 消費率 | 非効率なメモリー内走査や TLS ハンドシェイク多発時に論理コア上限へ達する |
| `NTDS\LDAP Searches/sec` / `DS Search Sub-Operations/sec` | 1秒あたりの LDAP 検索要求数と、その内部で発生した DB 副操作数 | 検索の数と並べて見る。副操作が検索より大幅に多いときは、イベント 1644 で走査の多い検索がないかを確かめる |

表の `ATQ Request Latency` について、DC は既定で120秒を超えた要求を打ち切りますが、ほとんどの要求はずっと速く終わるため、平均値には長い検索が埋もれて見えにくくなります[[13]](#ch69-ref-13)。平均値が大きいときは、ほかのドメインへの要求の転送や、[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）の確認の遅れが原因のこともあります[[13]](#ch69-ref-13)。

重い検索がスレッドを占め、軽い検索が待たされる流れと、そのときに動くカウンターを[図69-2](#figure-69-performance-resource-consumption-05)に示します。

<a id="figure-69-performance-resource-consumption-05" name="figure-69-performance-resource-consumption-05"></a>

![図69-2 重い検索が ATQ のスレッドを占める様子](../images/69-performance-resource-consumption-05.png)

**図69-2**　重い検索が ATQ のスレッドを占める様子

[図69-2](#figure-69-performance-resource-consumption-05)のように、重い検索が ATQ スレッドを使い切ると、後から届いた軽い検索はスレッドが空くまで待ち行列で順番を待つことになります。この状態では `ATQ Threads LDAP` が上限付近にとどまり、`ATQ Estimated Queue Delay` が伸びます。実際のスレッド上限は、プロセッサ数と `MaxPoolThreads` の設定値で決まります。

LDAP の管理制限（`lDAPAdminLimits`。[第17章 3.3節](17-directory-search.md#ch17-query-limits)）は、返す件数、検索の時間、一時表の大きさに上限をかけるもので、DC が調べるオブジェクトの数を減らす仕組みではありません。`MaxPageSize`（既定 1,000）は 1回の検索結果で返すオブジェクトの数の上限です。DC が条件に合う 1件を見つけるために何万件を調べるかは制限しません。`MaxQueryDuration`（既定 120秒）は 1回の検索に使う時間の上限で、これを超えると `timeLimitExceeded` のエラーを返しますが、それまでは CPU を使い続けます。`MaxTempTableSize`（既定 10,000レコード）は検索の途中の結果を入れる一時表の大きさの上限です。一時表がこれを超える検索では、DC はデータベースのすべてのオブジェクトを調べる、ずっと効率の悪い処理に切り替えます[[4]](#ch69-ref-4)。

ページ検索（[Paged Results](../GLOSSARY.md#term-ldap-paging)）や Virtual List View（VLV）では、継続位置を示すサーバー側 Cookie が、DC のメモリー上の Cookie プール（`MinResultSets`・`MaxResultSetsPerConn`・`MaxResultSetSize`）に保持されます[[4]](#ch69-ref-4)[[23]](#ch69-ref-23)。クライアントがページ検索を完了・破棄せずに中断と再実行を繰り返すと上限に達し、古い結果セットが破棄されて継続中のページ検索がエラーで失敗することがあります[[13]](#ch69-ref-13)[[23]](#ch69-ref-23)。`NTDS\Diagnostics` の `16 LDAP Interface Events` を `2` 以上にしておくと、破棄の理由に応じたイベントが `Directory Service` ログに記録されます。1接続あたりの保持数の上限（`MaxResultSetsPerConn`、既定 10）に達した破棄はイベント **`2898`**、サーバー全体の合計サイズの上限（`MaxResultSetSize`、既定 262,144バイト）を超えた破棄は **`2899`** です[[23]](#ch69-ref-23)。2つのイベントは、保持していた結果セットを破棄したことを示すもので、クライアントがエラーを受け取ったことまでは示しません。Microsoft は、2898 が出る場合は `MaxResultSetsPerConn` を 25 に、2899 が出る場合は、空きメモリーが十分な DC で `MaxResultSetSize` を 250 MB 以上にすることを勧めています[[23]](#ch69-ref-23)。

重い検索は、検索フィルターとインデックスの設計で防ぐ必要があります。タイムアウトの120秒を延ばすより、効率のよい検索に直すほうが根本的な対策になります[[4]](#ch69-ref-4)。3つの管理制限が検索処理のどの段階に適用されるかを[図69-3](#figure-69-performance-resource-consumption-06)に示します。

<a id="figure-69-performance-resource-consumption-06" name="figure-69-performance-resource-consumption-06"></a>

![図69-3 LDAP の管理制限が効く場所](../images/69-performance-resource-consumption-06.png)

**図69-3**　LDAP の管理制限が効く場所

[図69-3](#figure-69-performance-resource-consumption-06)が示すように、LDAP 検索の3段階のうち、`MaxQueryDuration` は全体の実行時間に、`MaxTempTableSize` は一時表の大きさに、`MaxPageSize` は返す件数に上限をかけます。最初の「DC が調べる」段階の件数に上限をかける管理制限はないため、調べる件数は、検索フィルターとインデックスの設計で減らしてください。

どの要因が詰まっているか分からないときは、問題が起きている間に Active Directory Diagnostics のデータコレクターセットを 300秒実行してください。レポートの Diagnostic Results、Active Directory、CPU、Network の各節で候補を絞れます（[3.3節](#ch69-ad-diagnostics-report)）。

実機で確かめる：[4.2 DC の主要カウンターと診断レポートを確認する](#ch69-observe-ad-diagnostics-report)

さらに詳しく：[3.1 Windows Server 2025 での性能に関する変更](#ch69-server2025-performance)、[3.3 Active Directory Diagnostics による包括診断](#ch69-ad-diagnostics-report)

<a id="ch69-ese-cache-io" name="ch69-ese-cache-io"></a>

### 2.2 ESE のキャッシュとメモリー、ディスクの読み書き

スレッドが要求を受け取った後、検索や更新の処理はデータベースのページを確認します。そのページがメモリーにあるか、ディスクから読む必要があるかで、同じ検索でも応答の時間が大きく変わります。読み取り性能は ESE キャッシュに載るメモリー量で、書き込み性能はトランザクションログの順次 I/O とウイルス対策の除外設定で決まります。

<a id="ch69-ese-cache-io-e627015" name="ch69-ese-cache-io-e627015"></a>

#### 2.2.1 データベースがメモリーに収まるかどうか

[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）のデータベースエンジンである ESE は、ディスク上の `ntds.dit` のページ（8KB または32KB）をメモリー上の **ESE のキャッシュ** に読み込んで、検索と更新を処理します（[第3章 2.1節](03-data-store.md#ch03-store-layers)、[第4章 2.1節](04-database-32k-pages.md#ch04-page-size-and-feature)）。このキャッシュは `lsass.exe` の中で最も大きく変わるメモリーで、ESE はできるだけ大きく保とうとします。ほかにメモリーの要求がなければ、`ntds.dit` の大きさまで、条件によってはそれを30〜40%上回るまで大きくなります[[21]](#ch69-ref-21)。一方、メモリーが足りなくなると `lsass.exe` は使うメモリーを減らします。そのため、いま動いている DC のメモリーの使用量は、必要な量より少なく見えることがあります[[2]](#ch69-ref-2)。

DC に載せるメモリーの量を決めるときの考え方は単純で、キャッシュに置けるデータが多いほど、ディスクを読む回数が減ります。必要なメモリーは、データベースの大きさ、OS の推奨量、ウイルス対策・監視・バックアップのエージェントの分、将来の増加分を足して見積もります（CPU とネットワークの容量目安は[2.7節](#ch69-capacity-baseline)）[[2]](#ch69-ref-2)。ESE のキャッシュのほかに、`lsass.exe` はバージョン ストア（Windows Server 2019 以降は起動時に物理メモリーの 10% を計算し、最小 400 MB、最大 4 GB）と、コードやスキーマ キャッシュなどの固定の領域（平均 100〜300 MB）にもメモリーを使います[[21]](#ch69-ref-21)。

データがメモリーに収まる場合と収まらない場合の違いを、[図69-4](#figure-69-performance-resource-consumption-07)で比較します。

<a id="figure-69-performance-resource-consumption-07" name="figure-69-performance-resource-consumption-07"></a>

![図69-4 ESE のキャッシュに収まる場合と収まらない場合](../images/69-performance-resource-consumption-07.png)

**図69-4**　ESE のキャッシュに収まる場合と収まらない場合

[図69-4](#figure-69-performance-resource-consumption-07)のとおり、よく使うページが ESE のキャッシュに収まっていれば `ntds.dit` のディスク読み取りはほとんど発生しません。逆にデータベースがメモリーに収まらないとキャッシュから古いページが追い出され、`ntds.dit` の読み取りが増えて応答が遅くなります。2つの状態と観測するカウンターの詳しい内容は次のとおりです。

- **よく使うページがメモリーに収まっている状態**：`Database ==> Instances(lsass/NTDSA)\Database Cache % Hit` が高い値を保ちます。インデックスを使えない検索が来ても、メモリー上のページを調べるだけで済むため、CPU の使用率は上がりますが、ディスクの読み取りを待つことはほとんどありません。
- **メモリーが足りずにキャッシュに収まらない状態**：広い範囲を調べる検索が来るたびに、キャッシュから古いページが追い出され、`Database ==> Instances(lsass/NTDSA)\I/O Database Reads/sec` が急に増えます。スレッドはディスクの読み取りが終わるまで待つので、CPU の使用率は低く見えても、DC 全体の応答が遅くなります。データベースのドライブの `Avg Disk sec/Read` が10〜15ミリ秒を超えているときは、`lsass.exe` の CPU 使用率が実際より低く出ており、ボトルネックはストレージの性能にあります[[2]](#ch69-ref-2)。

仮想化の環境では、ゲストが実際に使うメモリーの量がホストの物理メモリーを超えると、ホストがページングを始め、DC の処理がディスクの速さに縛られて、性能が大きく落ちます[[2]](#ch69-ref-2)。ゲストに割り当てたメモリーの合計が物理メモリーを超えていても、実際の使用量が収まっていれば、この問題は起こりません。同じ DC で別のプログラムを動かす場合も、ESE のキャッシュに使える量が減ります。`lsass.exe` は、ほかのプロセスが求めればメモリーを手放すからです。DC で [SYSVOL](../GLOSSARY.md#term-sysvol) 以外のファイルを共有すると、OS のファイルキャッシュが ESE のキャッシュとメモリーを奪い合います。監視製品が大量に送る WMI のクエリも、WMI のサービスのメモリー消費を増やします。そのため、DC で動かすプログラムはできるだけ減らしてください[[21]](#ch69-ref-21)。

<a id="ch69-ese-cache-io-3e04b9c" name="ch69-ese-cache-io-3e04b9c"></a>

#### 2.2.2 トランザクション ログの書き込みとウイルス対策の除外

読み取りの速さが ESE のキャッシュで決まるのに対し、パスワードの変更、`lastLogonTimestamp` の更新、オブジェクトの変更、受け取った複製の適用といった書き込みの速さは、トランザクションログ（`edb.log`）への順次の書き込みにかかる時間に左右されます（コミットの手順は[第3章 2.7.1節](03-data-store.md#ch03-log-and-checkpoint-da41aa9)）。ウイルス対策のソフトウェアがリアルタイムの検査で `C:\Windows\NTDS\`（データベースとログ）や `C:\Windows\SYSVOL\` を調べていると、書き込みのたびに検査を待つことになります。Microsoft Defender ウイルス対策は、Windows Server 2016 以降で AD DS の役割を導入すると、`ntds.dit` や `EDB*.log`、`Temp.edb` などのファイルと `lsass.exe` のプロセスを、リアルタイム保護の対象から自動で除外します[[24]](#ch69-ref-24)。この自動の除外は、クイック・フル・カスタムのスキャンには適用されません[[24]](#ch69-ref-24)。ほかの製品を使う場合は、同じ対象を除外してください。バックアップやウイルス対策のフルスキャンなどがストレージを大量に読み書きすると、同じストレージを使う `ntds.dit` やログの読み書きが待たされます[[2]](#ch69-ref-2)。こうした処理は、業務の多い時間帯から外してください。

実機で確かめる：[4.2 DC の主要カウンターと診断レポートを確認する](#ch69-observe-ad-diagnostics-report)

さらに詳しく：[3.1 Windows Server 2025 での性能に関する変更](#ch69-server2025-performance)、[第3章 2.7節](03-data-store.md#ch03-log-and-checkpoint)、[第4章 2.1節](04-database-32k-pages.md#ch04-page-size-and-feature)

<a id="ch69-ldap-search-cost" name="ch69-ldap-search-cost"></a>

### 2.3 インデックスと検索の費用

前の2つの節で確認したスレッドとキャッシュを最も多く使うのは、多くのオブジェクトを調べる検索です。DC が1回の検索で調べるオブジェクトの数は、属性にインデックスがあるかどうかと、検索フィルターの書き方で決まります。インデックスと検索の仕組みそのものは[第3章 2.5節](03-data-store.md#ch03-indexes-and-search)と[第17章 3.2節](17-directory-search.md#ch17-search-plans)で扱っており、負荷の面では属性のインデックス有無と非効率フィルターによる走査件数の増加が焦点になります。

検索のほかに、認証と接続の確立も DC に負荷をかけます。この3つは、負荷が生じる場所と観測の方法が違います（[図69-5](#figure-69-performance-resource-consumption-02)）。

<a id="figure-69-performance-resource-consumption-02" name="figure-69-performance-resource-consumption-02"></a>

![図69-5 検索、認証、接続の確立で負荷が生じる場所と観測の方法](../images/69-performance-resource-consumption-02.png)

**図69-5**　検索、認証、接続の確立で負荷が生じる場所と観測の方法

[図69-5](#figure-69-performance-resource-consumption-02)のとおり、検索・認証・接続の確立は負荷の現れ方、観測の方法、軽減策が異なります。

- **検索**：インデックスで候補を絞れないと、DC が範囲内のオブジェクトを 1件ずつ調べます。イベント 1644 の調べた件数・返した件数・使用インデックスで特定し、検索の書き方とインデックスを見直します（[2.3.3節](#ch69-ldap-search-cost-1b7df05)、[3.2節](#ch69-ldap-event-1644)）。
- **認証**：NTLM では接続のたびに業務サーバーが DC へ検証を依頼するため、詰まりが Netlogon のカウンターに現れます（[2.4節](#ch69-authentication-load)）。
- **接続の確立**：検索のたびに LDAPS 接続を作り直すと TLS ハンドシェイクが繰り返され、検索自体が軽くても `lsass.exe` の CPU を消費します（[2.5節](#ch69-ldaps-connection-reuse)）。

どれが支配的かは環境ごとに異なるため、メモリー・ディスク I/O（[2.2節](#ch69-ese-cache-io)）や[グループポリシー](../GLOSSARY.md#term-group-policy)・トークン・複製（[2.6節](#ch69-background-load)）の負荷とも併せてカウンターで観測して判断してください。

<a id="ch69-ldap-search-cost-ecf5fc3" name="ch69-ldap-search-cost-ecf5fc3"></a>

#### 2.3.1 `searchFlags` で指定するインデックスの種類

LDAP の検索が DC の中でどれだけのページを読むかは、スキーマの属性の定義（`attributeSchema`）にある `searchFlags` のビットと、クライアントが送った LDAP フィルターの組み合わせで決まります（スキーマの定義は[第2章 2.3節](02-schema.md#ch02-index-and-replication)）[[6]](#ch69-ref-6)[[19]](#ch69-ref-19)。`searchFlags` のビットのうち、インデックスに関係するのは次の4つです。

| `searchFlags` ビット | 10進値 | インデックスの種類 | 内部で作られるインデックスと高速化される検索の形 |
|---|---:|---|---|
| `fATTINDEX` | `1` (`0x1`) | 単一属性インデックス | 属性値そのものをキーにした B+ ツリー インデックス。完全一致 `(employeeID=12345)` や前方一致 `(employeeID=123*)` を `O(log N)` で検索できる[[6]](#ch69-ref-6)[[7]](#ch69-ref-7) |
| `fPDNTATTINDEX` | `2` (`0x2`) | コンテナー内（PDNT）インデックス | 親オブジェクトの [DNT](../GLOSSARY.md#term-dnt)（PDNT）と属性値の複合インデックス。特定の[組織単位](../GLOSSARY.md#term-ou)（OU）直下（OneLevel）に絞った検索を高速化する[[6]](#ch69-ref-6) |
| `fANR` | `4` (`0x4`) | 曖昧名前解決（ANR）対象 | `(anr=tanaka)` の検索時に展開される属性群（`displayName`、`givenName`、`sn`、`sAMAccountName` など）へ含める（必ず `0x1` と併用する）[[6]](#ch69-ref-6)[[7]](#ch69-ref-7) |
| `fTUPLEINDEX` | `32` (`0x20`) | タプルインデックス | 属性値を部分文字列（タプル）に分けて登録したインデックス。通常のインデックスでは使えない**中間一致 `(cn=*admin*)` や後方一致**を高速化する[[6]](#ch69-ref-6)[[18]](#ch69-ref-18) |

タプルインデックスは、たとえば「Active Directory」という値を「Active Dir」「ctive Dire」…「ory」のような部分文字列に分けて登録します。そのため、値ごとに多くの断片が作られ、データベースが大きくなり、値の更新も遅くなります[[18]](#ch69-ref-18)。前方一致の検索には通常のインデックスで足り、タプルインデックスが必要になるのは中間一致と後方一致の検索です[[13]](#ch69-ref-13)。

`sAMAccountName` や `displayName`・`mail` には既定で単一属性インデックス（`0x1`）が付いていますが、人事システム連携で検索キーになりやすい `employeeID` や `employeeNumber`、自由記述の `description` には既定でインデックスのビットが立っていません。これらの属性をフィルターの条件にした検索はインデックスを使えず、検索のベース DN の下のオブジェクトを1件ずつ調べる走査になります（[2.3.3節](#ch69-ldap-search-cost-1b7df05)）。

<a id="ch69-observe-ldap-search-cost" name="ch69-observe-ldap-search-cost"></a>
<a id="ch69-screen-verify-56-01-a-section" name="ch69-screen-verify-56-01-a-section"></a>
<a id="ch69-screen-verify-56-01-b-section" name="ch69-screen-verify-56-01-b-section"></a>
<a id="ch69-screen-verify-56-01-c-section" name="ch69-screen-verify-56-01-c-section"></a>

#### 2.3.2 スキーマ属性のインデックス設定の表示

属性に単一属性インデックス（`0x1`）や ANR（`0x4`）が設定されているかは、Active Directory スキーマのスナップイン（`schmmgmt.dll`）のチェック欄と `searchFlags` 属性の整数値で確認できます。インデックスが設定されていても検索がそれを使うとは限らず、実際に使われたかはイベント 1644 の `Used indexes` で確かめます（[3.2.1節](#ch69-ldap-event-1644-febb5ee)）。

<a id="ch69-screen-verify-56-01-a" name="ch69-screen-verify-56-01-a"></a>

![画面69-1a sAMAccountName の属性のプロパティ（インデックスと ANR にチェックがある）](../images/captures/VERIFY-66-01-a.png)

**画面69-1a**　sAMAccountName の属性のプロパティ（インデックスと ANR にチェックがある）

`schmmgmt.dll` で `Attributes` から属性のプロパティを開くと、`searchFlags` のビットがチェックボックスで表示されます。[画面69-1a](#ch69-screen-verify-56-01-a)の `sAMAccountName` は、`Index this attribute`、`Ambiguous Name Resolution (ANR)`、`Replicate this attribute to the Global Catalog` にチェックがあり、`Index this attribute for containerized searches` にはありません。

<a id="ch69-screen-verify-56-01-b" name="ch69-screen-verify-56-01-b"></a>

![画面69-1b description の属性のプロパティ（インデックスにチェックがない）](../images/captures/VERIFY-66-01-b.png)

**画面69-1b**　description の属性のプロパティ（インデックスにチェックがない）

[画面69-1b](#ch69-screen-verify-56-01-b)の `description` は、`Index this attribute` にチェックがなく、ANR には単一属性インデックス（`0x1`）が前提になるため ANR のチェックボックスは灰色で選べません。[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）への複製のチェックだけが付いています。

DC またはリモートサーバー管理ツール（RSAT）の ActiveDirectory モジュールを導入した管理端末の PowerShell では、スキーマ[名前付けコンテキスト](../GLOSSARY.md#term-nc)から主要属性の `searchFlags` を一覧取得できます。

```powershell
$sch = (Get-ADRootDSE).schemaNamingContext
Get-ADObject -SearchBase $sch -LDAPFilter '(|(lDAPDisplayName=sAMAccountName)(lDAPDisplayName=displayName)(lDAPDisplayName=cn)(lDAPDisplayName=mail)(lDAPDisplayName=employeeID)(lDAPDisplayName=employeeNumber)(lDAPDisplayName=description))' -Properties lDAPDisplayName,searchFlags |
    Select-Object lDAPDisplayName,searchFlags | Format-Table -AutoSize
```

<a id="ch69-screen-verify-56-01-c" name="ch69-screen-verify-56-01-c"></a>

![画面69-1c 主な属性の searchFlags の値](../images/captures/VERIFY-66-01-c.png)

**画面69-1c**　主な属性の searchFlags の値

[画面69-1c](#ch69-screen-verify-56-01-c)では、`sAMAccountName` が `13`（`1` インデックス ＋ `4` ANR ＋ `8` 削除済みオブジェクトでの値保存）、`displayName` が `5`（`1` ＋ `4`）、`cn` と `mail` が `1` であり、チェックボックスの状態と一致します。一方、`employeeID`・`employeeNumber`・`description` はすべて `0` で、既定ではインデックスのビットが立っていません。

インデックスのオン／オフによって、同じ 1件を返す Subtree 検索でも DC 内部の走査量は次のように変わります（実測は[第17章の画面17-17](17-directory-search.md#ch17-screen-verify-15-04)）。

| インデックス設定（`searchFlags` の `0x1`） | 代表属性 | 使用されるインデックス | 調べた件数（1件を返すとき） | ページ参照回数 |
| --- | --- | --- | ---: | ---: |
| **オン（`0x1` あり）** | `sAMAccountName`（`13`）・`mail`（`1`） | `idx_sAMAccountName` など属性インデックス | **1件** | **32** |
| **オフ（`0x1` なし）** | `department`・`description`・`employeeID`（`0`） | `DNT_index` / `Ancestors_index` | **5,655件**（全走査） | **50,054** |

<a id="ch69-ldap-search-cost-1b7df05" name="ch69-ldap-search-cost-1b7df05"></a>

#### 2.3.3 インデックスが使われない検索の例

属性に `0x1` のインデックスが付いていても、検索の書き方によってはインデックスが使われず、検索のベース DN（SearchBase）の下のオブジェクトを1件ずつ調べることになります。このときイベント 1644 には、使ったインデックスとして `Ancestors_index` や `DNT_index` が記録されます（[2.3.4節](#ch69-ldap-search-cost-event1644)、[3.2節](#ch69-ldap-event-1644)、[第17章 4.13.2節](17-directory-search.md#ch17-diagnosis-a0398b7)）。`(objectClass=*)` 以外のフィルターで `Ancestors_index` を使っている検索は、インデックスの追加を検討する目安になります[[13]](#ch69-ref-13)。DC の CPU 使用率を急に上げる検索には、[図69-6](#figure-69-performance-resource-consumption-08)の4つの型がよく見られます。

<a id="figure-69-performance-resource-consumption-08" name="figure-69-performance-resource-consumption-08"></a>

![図69-6 インデックスが効かない検索の 4つの型](../images/69-performance-resource-consumption-08.png)

**図69-6**　インデックスが効かない検索の 4つの型

[図69-6](#figure-69-performance-resource-consumption-08)のとおり、インデックスが使われない検索は、インデックスのない属性の条件、先頭に `*` が付く一致、否定や広い OR、入れ子のグループをたどる検索という4つの型に分けられます。対処するときは、まず送り元の検索フィルターや頻度を見直し、インデックスの追加は更新や記憶容量の費用も踏まえて判断してください。

1. **インデックスのない属性での検索**：人事システムとの連携ツールや独自のアプリケーションが、既定ではインデックスのない属性（`employeeNumber`、`department`、`description`、拡張属性など）を条件に、ドメインのルートから subtree で頻繁に検索する場合です。10万のオブジェクトがあるドメインなら、1人のユーザーを見つけるために、毎回10万件近いオブジェクトを調べることになります[[7]](#ch69-ref-7)。
2. **中間一致と後方一致（`*文字列*`、`*文字列`）**：通常のインデックス（`0x1`）は値の先頭からの順に並んでいるので、先頭に `*` が付くと、インデックスで範囲を絞れません。タプルインデックス（`0x20`）のない属性に対する `(description=*VIP*)` や `(mail=*@sub.example.com)` は、通常のインデックスがあっても、範囲内のオブジェクトをすべて調べる検索になります[[7]](#ch69-ref-7)[[13]](#ch69-ref-13)。
3. **否定（`(!(...))`）、存在しないことの条件（`(!(attribute=*))`）、広い OR**：PowerShell の ActiveDirectory モジュールのフィルターに関するガイドは、論理 NOT を避けるよう勧めています[[29]](#ch69-ref-29)。存在しないことを条件にする `(!(attribute=*))` も、否定の一種です。インデックスのない条件を `|`（OR）で結んだフィルターは、片方の条件をインデックスで絞れても、もう片方を評価するために範囲内のすべてのオブジェクトを調べることになりやすくなります。絞り込む力の強い、インデックスのある条件（`objectCategory` や `sAMAccountType` など）を `&`（AND）で加え、候補を先に小さくしておくと、調べる数を減らせます。フィルターには、インデックス付きの属性を少なくとも 1つ含めるのが基本です[[7]](#ch69-ref-7)。
4. **グループの入れ子をたどる `LDAP_MATCHING_RULE_IN_CHAIN`（`1.2.840.113556.1.4.1941`）の多用**：`(memberOf:1.2.840.113556.1.4.1941:=CN=AppUsers,...)` のような規則は、入れ子のグループのメンバーかどうかを1回の検索で調べられるため便利です（[第17章 4.10節](17-directory-search.md#ch17-observe-tokengroups-1941)）。ただし、DC の中でリンクを順にたどるため、ユーザーが属するすべてのグループを列挙するような、たどる先の多い subtree の検索では CPU を多く使います[[16]](#ch69-ref-16)。Web アプリケーションやリバースプロキシが要求のたびにこの検索を送ると、少ないクライアントからでも DC の CPU を使い尽くすことがあります。代わりに `tokenGroups` の構築属性を読む方法もありますが、これも DC にとって重い処理で、大きな環境で多用すると DC がほかの要求を処理できなくなるほど影響し得ます[[17]](#ch69-ref-17)。どちらを使う場合も、アプリケーションの側で結果をキャッシュし、同じ問い合わせを繰り返さないようにしてください。

これらは走査が増えやすい検索の型で、実際に全件を走査するかどうかは、AND で組み合わせた別の条件、SearchBase、検索範囲、実際のデータで変わります。実際に調べた量は、イベント 1644 の調べた件数（Visited）、返した件数（Returned）、使用したインデックスと時間を、同じ条件の検索ごとに比べると分かります[[7]](#ch69-ref-7)[[13]](#ch69-ref-13)。

インデックスは、追加するほど有利になるとは限りません。インデックスを加えると、データベースは少なくともその属性のデータの量だけ大きくなり、属性を追加・変更するたびにインデックスも更新するため、書き込みが遅くなります[[13]](#ch69-ref-13)。インデックスは各 DC がバックグラウンドで低い優先度で作るため複製の通信量はほとんど増えませんが、作る間はディスクの読み書きが増えます。書き込みの多い環境では、業務の時間外に行うほうが安全です[[13]](#ch69-ref-13)。まずは検索の書き方を見直し、それでも改善しないときにインデックスを追加します。ハードウェア不足をインデックスで隠す対処は避けてください[[13]](#ch69-ref-13)。インデックスを加える属性は、[2.3.4節](#ch69-ldap-search-cost-event1644)と[3.2節](#ch69-ldap-event-1644)のイベント 1644 で、実際に検索の条件に多く使われていることを確かめてから選んでください[[1]](#ch69-ref-1)[[6]](#ch69-ref-6)。

<a id="ch69-ldap-search-cost-event1644" name="ch69-ldap-search-cost-event1644"></a>

#### 2.3.4 イベント 1644 で重い検索を特定する

重い検索の送り元と条件は、Directory Service ログのイベント 1644 で特定します。イベント 1644 は既定では記録されないため、調べる間だけ `15 Field Engineering` を `5` に設定してください。DC は、調べた件数と検索時間のいずれかがしきい値を超えた検索をイベント 1644 として記録します。既定のしきい値は、調べた件数が 10,000件（Expensive）と 1,000件（Inefficient）、検索時間が 30,000ミリ秒です[[14]](#ch69-ref-14)。`Visited entries` が `Returned entries` よりずっと多く、`Used indexes` に `Ancestors_index` や `DNT_index` が出る検索は、インデックスで絞れていません。調べ終えたら、`15 Field Engineering` を既定の `0` に戻してください。

実機で確かめる：[4.6 NTDS\Diagnostics の設定とイベント 1644 の記録を確認する](#ch69-observe-field-engineering-1644)

さらに詳しく：[3.2 イベント 1644 による高負荷検索の特定](#ch69-ldap-event-1644)、[第17章 3.2節](17-directory-search.md#ch17-search-plans)

<a id="ch69-authentication-load" name="ch69-authentication-load"></a>

### 2.4 認証の方式と DC の負荷

検索と並んで DC に負荷をかけるのが認証です。認証の方式によって、業務サーバーが DC に問い合わせる回数と、問い合わせを待つ場所が違います。

<a id="ch69-authentication-load-4e0c15a" name="ch69-authentication-load-4e0c15a"></a>

#### 2.4.1 Kerberos と NTLM のパススルー認証の違い

NTLM から Kerberos への移行はセキュリティを強めるためと説明されることが多いものの、大きな環境では DC と業務サーバーの性能にも関わります（プロトコルの詳細は[第31章 2.4節](31-kerberos.md#ch31-tgs-exchange)、NTLM のパススルー認証は[第32章 2.3節](32-ntlm-authentication.md#ch32-pass-through)）。業務サーバーへの接続のたびに、DC とどのような通信が起きるかを[図69-7](#figure-69-performance-resource-consumption-09)で比べます。

<a id="figure-69-performance-resource-consumption-09" name="figure-69-performance-resource-consumption-09"></a>

![図69-7 Kerberos と NTLM のパススルー認証の通信の違い](../images/69-performance-resource-consumption-09.png)

**図69-7**　Kerberos と NTLM のパススルー認証の通信の違い

[図69-7](#figure-69-performance-resource-consumption-09)で比べると、Kerberos 認証ではクライアントが初回に DC から取得したチケットを業務サーバーへ提示し、有効期間内であれば再接続でも業務サーバーが DC へ問い合わせずに検証できます。これに対し NTLM 認証では、業務サーバーが新しい認証のたびに Netlogon の[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)経由で DC へ検証を依頼し、同時に処理できる数が `MaxConcurrentApi` で制限されます。Kerberos と NTLM では、接続のたびに DC に起きる通信と、待ちが生じる場所が次のように違います。

| 比較項目 | Kerberos 認証 | NTLM 認証（ドメインアカウント） |
|---|---|---|
| クライアントが業務サーバーへ毎回アクセスするときの DC 通信 | 初回に認証サービス（AS）交換でチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を、チケット付与サービス（TGS）交換で対象サーバー用の[サービスチケット](../GLOSSARY.md#term-service-ticket)を取得すれば、有効期間（既定 10時間）内の再接続は**DC への問い合わせなし**で業務サーバーがローカル検証する。ただし特権属性証明書（[PAC](../GLOSSARY.md#term-pac)）の検証を DC へ要求する構成は除く | 業務サーバーはユーザーのパスワードハッシュを持たないため、新規認証のたびに**業務サーバーから DC へ Netlogon セキュアチャネル RPC（`NetrLogonSamLogonEx`）でパススルー検証**を送る[[9]](#ch69-ref-9) |
| 業務サーバー側の同時認証ボトルネック | サーバー自身の CPU でチケット復号できるためスケールしやすい | Netlogon サービスが同時に処理できるパススルー認証の数 **`MaxConcurrentApi`**（既定値10）のセマフォ制限を受ける[[9]](#ch69-ref-9) |
| 朝のログオン・再接続集中時の挙動 | TGS 発行が分散すれば安定して処理される | Web プロキシ、メール、ファイルサーバー上でセマフォ待ちが発生し、タイムアウトと再試行の連鎖で DC と業務サーバーの双方が詰まる[[9]](#ch69-ref-9) |

<a id="ch69-authentication-load-51c5783" name="ch69-authentication-load-51c5783"></a>

#### 2.4.2 `MaxConcurrentApi` のセマフォの詰まりの観測

NTLM のパススルー認証を多く使う Web サーバー、リバースプロキシ、古いアプリケーションのサーバーや、[信頼関係](../GLOSSARY.md#term-ad-trust)を越える認証が集まる DC では、`MaxConcurrentApi` の上限に達して認証が詰まることがあります。`MaxConcurrentApi` は、Netlogon が同時に処理できる NTLM のパススルー認証の数の上限で、この上限をセマフォで管理します。`MaxConcurrentApi` の既定値は、Windows Server 2012 以降のメンバーサーバーと DC で10、クライアントの OS で1です[[9]](#ch69-ref-9)。この詰まりは、Netlogon のカウンター以外には現れないことが多いです。CPU、ディスク、ネットワークの使用率には負荷が見えないのに、利用者には資格情報の入力の画面が繰り返し出たり、タイムアウトが起きたりします[[9]](#ch69-ref-9)。

観測には、業務サーバーと、認証にかかわる DC（信頼先のドメインの DC を含む）の `Netlogon` のパフォーマンスカウンターを使います。認証の多い時間帯に、関係するすべてのサーバーで採取してください[[9]](#ch69-ref-9)。

| カウンター | 意味 | 見るときの目安 |
| --- | --- | --- |
| `Netlogon\Semaphore Waiters` | セマフォが空くのを待っている認証の数 | 0 より大きい状態が続くかどうかを、`Semaphore Holders` と組み合わせて見る |
| `Netlogon\Semaphore Holders` | いまセマフォを持って DC に問い合わせている数 | `MaxConcurrentApi` の値に達しているかを見る。`Semaphore Waiters` が続くのに達していなければ、詰まりはそのサーバーにない[[9]](#ch69-ref-9) |
| `Netlogon\Semaphore Acquires`／`Netlogon\Semaphore Timeouts` | セマフォを取得した回数と、待ちきれずにタイムアウトした回数の累計 | タイムアウトが増えていれば、利用者の認証が実際に失敗している |
| `Netlogon\Average Semaphore Hold Time` | 1回の問い合わせでセマフォを持っていた平均の秒数 | 遠い DC に問い合わせている（サイトとサブネットが定義されていないなど。[第5章 2.6節](05-dns-ad.md#ch05-site-selection)、[第12章 2.3節](12-replication-topology.md#ch12-site-links)）と伸び、少ない認証の数でもセマフォを使い切る |

詰まりがそのサーバーにあるのか、問い合わせ先の DC にあるのかは、`Semaphore Waiters` と `Semaphore Holders` の組み合わせで分かります。`Semaphore Waiters` が 0 より大きい状態が続いているのに、`Semaphore Holders` が `MaxConcurrentApi` より小さいなら、詰まりはそのサーバーではなく、問い合わせ先の DC にあります。カウンターのインスタンス名に出る DC の `Semaphore Waiters` と `Semaphore Holders` を続けて調べます[[9]](#ch69-ref-9)。Netlogon のイベント 5816・5817（タイムアウト）と5818・5819（待ち）も、同じ状態を示します[[9]](#ch69-ref-9)。なお、`Security System-Wide Statistics` の `NTLM Authentications/sec` は、このセマフォの使用とは1対1に対応しないので、`MaxConcurrentApi` の値を決める根拠にはなりません[[9]](#ch69-ref-9)。詰まりの場所の見分け方と、次に述べる対処の方向を、[図69-8](#figure-69-performance-resource-consumption-10)にまとめます。

<a id="figure-69-performance-resource-consumption-10" name="figure-69-performance-resource-consumption-10"></a>

![図69-8 Netlogon のセマフォの詰まりの見分け方](../images/69-performance-resource-consumption-10.png)

**図69-8**　Netlogon のセマフォの詰まりの見分け方

[図69-8](#figure-69-performance-resource-consumption-10)から分かるとおり、NTLM 認証では業務サーバー側で待ち状態の認証がセマフォを取得し、DC へ検証を問い合わせます。`Semaphore Holders` が上限の `MaxConcurrentApi` に達しているなら、そのサーバー自身のセマフォが使い切られています。一方、`Semaphore Waiters` が0より大きい状態が続くのに `Semaphore Holders` が上限より小さいなら、詰まりの原因は問い合わせ先の DC 側にあります。

対処の方法は 2つあります。1つは、問い合わせの時間を短くし、問い合わせの数を減らすことです。サイトとサブネットを正しく定義して近い DC に問い合わせさせ、信頼先の DC と業務サーバーを同じ場所に置き、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）や接続に使う名前を整えて NTLM に戻らず Kerberos で認証させます[[9]](#ch69-ref-9)。もう 1つは `MaxConcurrentApi` を引き上げることです。新しい設定の目安は、採取した期間のセマフォ取得数とタイムアウト数の合計に平均保持時間を掛け、採取秒数で割った値から見積もれます[[9]](#ch69-ref-9)。設定できる最大値は 150 で、見積りの値が 150 以上なら、そのサーバーで引き上げるのではなく、サーバーを増やしてください[[9]](#ch69-ref-9)。10より大きくする場合は、本番の前に負荷を試験し、ほかのリソースが詰まらないことを確かめてください[[9]](#ch69-ref-9)。値を変えた後は Netlogon サービスの再起動が必要です[[9]](#ch69-ref-9)。

<a id="ch69-observe-netlogon-maxconcurrentapi" name="ch69-observe-netlogon-maxconcurrentapi"></a>

#### 2.4.3 `MaxConcurrentApi` 設定の表示

DC またはメンバーサーバーの PowerShell で、`HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` 配下に `MaxConcurrentApi` レジストリ値が明示設定されているかどうかを確認できます。

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters' -ErrorAction SilentlyContinue | Select-Object MaxConcurrentApi | Format-List
```

<a id="ch69-screen-verify-56-11" name="ch69-screen-verify-56-11"></a>

![画面69-2 Services\Netlogon\Parameters\MaxConcurrentApi の既定（未設定）状態の確認](../images/captures/VERIFY-66-11.png)

**画面69-2**　Services\Netlogon\Parameters\MaxConcurrentApi の既定（未設定）状態の確認

[画面69-2](#ch69-screen-verify-56-11)では、`MaxConcurrentApi` の値が空（レジストリ値自体が未作成の既定状態）で返っています。未設定の既定値はサーバー・DC で `10`、クライアント OS で `1` であり、上限を引き上げた場合は `Netlogon` サービスの再起動で反映されます（[3.4節](#ch69-values)）。

実機で確かめる：[4.3 認証方式ごとのカウンターの変化を確認する](#ch69-observe-authentication-load)（[4.3.1節](#ch69-screen-verify-56-03-a-section)・[4.3.2節](#ch69-screen-verify-56-03-b-section)）

さらに詳しく：[3.3 Active Directory Diagnostics による包括診断](#ch69-ad-diagnostics-report)、[第31章 2.4節](31-kerberos.md#ch31-tgs-exchange)、[第32章 2.3節](32-ntlm-authentication.md#ch32-pass-through)

<a id="ch69-ldaps-connection-reuse" name="ch69-ldaps-connection-reuse"></a>

### 2.5 LDAPS の接続の張り直しと TLS の処理の負荷

[2.4節](#ch69-authentication-load)の認証の方式と同じように、LDAP の通信をどう保護するか（[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)）も、DC の CPU の使い方に影響します。性能の面でよく問題になるのは、認証や属性の取得をする Web アプリケーションやスクリプトが、要求のたびに DC の636番ポート（LDAPS）に新しい TCP の接続を張り、TLS のハンドシェイク、バインド、1件の検索、切断を繰り返す作り方です。

TLS の最初のハンドシェイクには、公開鍵暗号（RSA や ECDHE）の計算と証明書のチェーンの確認が含まれるので、確立した接続の上での共通鍵暗号による通信より、CPU の負荷がずっと重いです。使い捨ての LDAPS の接続が大量に届くと、検索そのものはインデックスで速く終わっても、`lsass.exe` の TLS の処理（Schannel）で CPU を多く使います。

この負荷は、次の3つの方法で減らせます。どれも、保護の強さを下げずに、ハンドシェイクの回数を減らす方法です。

1. **接続を使い回す（接続プール）**：アプリケーションの側で接続を保ち、1本の TLS または SASL の接続の上で、複数の検索やバインドを処理します。
2. **TLS のセッションの再開を使う**：接続を張り直す場合でも、クライアントのライブラリで TLS のセッションのキャッシュを有効のままにして、セッションの再開を使います。
3. **Kerberos の SASL バインドで署名と暗号化を使う**：Windows の環境の中の通信なら、ポート 389での Kerberos の SASL バインドと暗号化（sealing）で通信を保護でき、接続のたびの証明書の確認も要りません（[第18章 2.2節](18-ldap-security.md#ch18-bind-methods)）。Windows Server 2025 で新しく作った AD DS の DC では [LDAP 署名](../GLOSSARY.md#term-ldap-signing)が既定で必須になり、Windows Server 2025 および Windows 11 24H2 以降の組み込み LDAP クライアントは TLS を使わない SASL バインド後の通信で既定で暗号化（sealing）も使います。また、LDAPS では TLS 1.3 も利用できます（[第18章 3.1節](18-ldap-security.md#ch18-server-defaults)）[[3]](#ch69-ref-3)[[22]](#ch69-ref-22)。

LDAPS の検索 100回の所要時間は、毎回接続を張り直す方式（A）が 1,780ミリ秒、1本の接続を使い回す方式（B）が 117ミリ秒で、約 15倍の差になりました（[図69-9](#figure-69-performance-resource-consumption-03)、[画面69-7](#ch69-screen-verify-56-04)）。検索はどちらもインデックスで 1件を返す軽いもので、この差は、接続のたびに繰り返す TCP 接続、TLS のハンドシェイク、バインドの費用に由来すると考えられます（この測定では内訳を分けていません）。この測定は各 1回の実行で、倍率は環境によって変わります。

<a id="figure-69-performance-resource-consumption-03" name="figure-69-performance-resource-consumption-03"></a>

![図69-9 LDAPS の検索100回の所要時間：毎回接続する場合と使い回す場合（実測）](../images/69-performance-resource-consumption-03.png)

**図69-9**　LDAPS の検索100回の所要時間：毎回接続する場合と使い回す場合（実測）

[図69-9](#figure-69-performance-resource-consumption-03)では、同じ 100回の LDAPS 検索でも、毎回 TCP と TLS のハンドシェイクおよびバインドをやり直す場合と、1本の接続を使い回す場合とで所要時間に約 15倍の差が生じました（[4.4節](#ch69-observe-ldaps-connection-reuse)）。

実機で確かめる：[4.4 LDAPS 接続の再利用による所要時間と検索条件別の lsass.exe CPU 消費を確認する](#ch69-observe-ldaps-connection-reuse)（[4.4.1節](#ch69-screen-verify-56-04-section)）

さらに詳しく：[第18章](18-ldap-security.md#ch18-overview)

<a id="ch69-background-load" name="ch69-background-load"></a>

### 2.6 グループポリシー、トークン、複製に由来する負荷

検索と認証のほかに、グループポリシー、トークン、複製の3つが、クライアントの応答の速さや DC の間の通信量を悪くする要因として、よく問題になります（[図69-10](#figure-69-performance-resource-consumption-11)）。

<a id="figure-69-performance-resource-consumption-11" name="figure-69-performance-resource-consumption-11"></a>

![図69-10 グループ ポリシー、トークン、複製の負荷](../images/69-performance-resource-consumption-11.png)

**図69-10**　グループ ポリシー、トークン、複製の負荷

[図69-10](#figure-69-performance-resource-consumption-11)のとおり、グループポリシーでは重い WMI フィルターがクライアント側の処理を長引かせ、起動やログオンの遅延を招きます。トークンでは所属グループが多いほど PAC とトークンが膨らみ、`MaxTokenSize` の上限に近づく原因になります。複製では大きな非リンク属性を頻繁に書き換えると、変更のたびに値全体が複製されて通信量が増えます。

1. **重い WMI フィルターによるグループポリシーの処理の遅れ**：[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）にリンクした WMI フィルターは、クライアントがポリシーを評価するたびに、クライアントの上で WMI のクエリを実行します（[第42章 2.3節](42-core-group-policy.md#ch42-security-wmi-filtering)、[第43章 2.2節](43-gpmc.md#ch43-console-tree)）。`SELECT * FROM Win32_Product WHERE ...` のように `Win32_Product` クラスを参照するクエリは最適化されず、WMI は Windows Installer を使ってインストールされたすべての製品を列挙し、パッケージの整合性の確認と修復まで始めます。その結果、起動やログオンが遅くなり、Application ログには製品ごとにイベント 1035が記録されます[[10]](#ch69-ref-10)。WMI フィルターでは `Win32reg_AddRemovePrograms`（Configuration Manager のクライアントが必要）か、レジストリを読む `StdRegProv` クラス、または軽量な OS クラス（`Win32_OperatingSystem` など。[4.5節](#ch69-observe-fast-wmi-query-timing)）を使います[[10]](#ch69-ref-10)。
2. **所属するグループの数が多すぎる状態（トークンの肥大）**：ユーザーが直接または入れ子で数百を超えるセキュリティグループに属すると、PAC と[アクセストークン](../GLOSSARY.md#term-access-token)が大きくなります。Kerberos のチケットが `MaxTokenSize` の上限に近づくだけでなく、ログオンのときのグローバルカタログ（GC）への問い合わせ（ユニバーサルグループの展開。[第15章 2.4節](15-global-catalog.md#ch15-logon-and-gc)）や、アクセス チェックの負荷も増えます。
3. **大きな非リンク属性の頻繁な更新と複製**：[リンク値複製](../GLOSSARY.md#term-linked-value-replication)（LVR）で値ごとに複製される `member` 属性と違い、大きなバイナリ属性や非リンクの多値属性は、変更のたびに属性の値全体が複製されます（[第11章 3.4.3節](11-replication-model.md#ch11-multivalue)）。頻繁に書き換えると、複製の通信量と、各 DC での適用の負荷が増えます。

このほか、すべての DC で広すぎる監査の SACL（Everyone のすべての読み取りの成功を監査するなど）を設定すると、Security ログの書き込みが DC の負荷になります。監査の SACL は、監視に必要なオブジェクトと権利に絞ってください（[第62章 2.3節](62-security-attacks-defense-tier-model.md#ch62-detection-and-correlation)）。

実機で確かめる：[4.5 軽量な WMI クラス（Win32_OperatingSystem）の応答時間で WMI 基盤を切り分ける](#ch69-observe-fast-wmi-query-timing)

さらに詳しく：[第11章 3.4.3節](11-replication-model.md#ch11-multivalue)、[第42章](42-core-group-policy.md#ch42-overview)

<a id="ch69-capacity-baseline" name="ch69-capacity-baseline"></a>

### 2.7 容量の目安と平常時の基準

容量計画は、障害の調査とは別に、ピーク時の負荷が決めた範囲に収まるように DC の数と性能を見積もる作業です。Microsoft の資料は、負荷が最も高い時間帯の CPU 使用率の目標を 40%、性能の問題を知らせる警告のしきい値を 5分間で 90% とする例を示しています[[2]](#ch69-ref-2)。目標を継続して超えるときは、プロセッサを増やすか速くするか、サービスを複数のサーバーに分けます[[2]](#ch69-ref-2)。見積りに使う値は、1日のうち最も忙しい時間帯を 30分または 1時間の間隔で測って取ります。1時間より長い間隔ではピークが隠れ、30分より短い間隔では一時的な増加が大きく見えるためです[[2]](#ch69-ref-2)。必要な台数が決まったら、1台が止まってもピークを超えないように、n + 1台などの余裕を見込みます[[2]](#ch69-ref-2)。

平常時に次のベースライン値を[4.2節](#ch69-observe-ad-diagnostics-report)の方法で取得して記録しておくと、日次・月次の定常点検における正常範囲の基準値として使えるほか、障害発生時にどの指標が基準から外れたかを即座に特定できます。

| 分類 | 記録するカウンター |
| --- | --- |
| LSASS CPU と ATQ 負荷 | `Process(lsass)\% Processor Time`、`NTDS\ATQ Threads Total`、`NTDS\ATQ Request Latency`、`NTDS\ATQ Estimated Queue Delay` |
| メモリーと ESE キャッシュ | `Database ==> Instances(lsass/NTDSA)\Database Cache % Hit`、`I/O Database Reads/sec` |
| ディスク I/O | データベースおよびログのドライブの `Avg Disk sec/Read`、`Avg Disk sec/Write` |
| 複製待ちとネットワーク | `NTDS\DRA Pending Replication Synchronizations`、`Network Interface` の `Bytes Received/sec`・`Bytes Sent/sec` |
| 認証と Netlogon セマフォ | `Security System-Wide Statistics` の Kerberos／NTLM 認証数、`Netlogon(_Total)\Semaphore Waiters`・`Semaphore Timeouts` |

日次の点検では ATQ 待ち・複製待ち・Netlogon セマフォのタイムアウトなど即時異常の兆候を基準値と見比べ、月次の点検ではピーク時の LSASS CPU・ESE キャッシュヒット率・ディスク応答時間の推移を比べて増設やチューニングの時期を判断します（[第68章 2.1節](68-routine-operations.md#ch68-daily-ops)・[2.3節](68-routine-operations.md#ch68-monthly-ops)）。

実機で確かめる：[4.2 DC の主要カウンターと診断レポートを確認する](#ch69-observe-ad-diagnostics-report)

さらに詳しく：[3.3 Active Directory Diagnostics による包括診断](#ch69-ad-diagnostics-report)、[3.4 設定値・既定値・上限の一覧](#ch69-values)

<a id="ch69-observations" name="ch69-observations"></a>

### 2.8 状態の確認に使う値とコマンド

スレッドの待ち、ESE キャッシュ、検索の費用、診断レポートは、それぞれ別の値とコマンドで確認します。主な観測点と確認方法は次の表のとおりです。

| 値・状態 | 意味 | 確認方法・コマンド | 関連する節 |
| --- | --- | --- | --- |
| `ATQ Request Latency`／`ATQ Threads Total` | ATQ が処理する要求の遅れとスレッド使用状況を示し、CPU 使用率と合わせて調べる | `Get-Counter`（[画面69-5](#ch69-screen-verify-56-06)） | [2.1節](#ch69-lsass-atq)、[4.2節](#ch69-observe-ad-diagnostics-report) |
| `Database Cache % Hit`／`I/O Database Reads/sec` | ESE のページ要求がキャッシュで満たされた割合と、ディスクから読み取る頻度 | `Get-Counter`（[画面69-5](#ch69-screen-verify-56-06)） | [2.2節](#ch69-ese-cache-io)、[4.2節](#ch69-observe-ad-diagnostics-report) |
| `searchFlags` | スキーマ属性に設定された単一属性・PDNT・ANR・タプルインデックスのビット値 | `Get-ADObject`／`schmmgmt.dll`（[画面69-1c](#ch69-screen-verify-56-01-c)） | [2.3.1節](#ch69-ldap-search-cost-ecf5fc3)、[2.3.2節](#ch69-observe-ldap-search-cost) |
| `Netlogon\Semaphore Waiters`／`Semaphore Timeouts`／`MaxConcurrentApi` | NTLM パススルー認証のセマフォ待ち・タイムアウトと同時処理上限 | `Get-Counter`、`Get-ItemProperty`（[画面69-2](#ch69-screen-verify-56-11)） | [2.4.2節](#ch69-authentication-load-51c5783)、[2.4.3節](#ch69-observe-netlogon-maxconcurrentapi) |
| イベント `1644` の調べた件数・返した件数・使用インデックス | 応答件数からは分からない LDAP 検索の走査費用と実際の絞り込み方 | `Directory Service` ログのイベント 1644（[画面69-10](#ch69-screen-verify-56-08)） | [3.2.1節](#ch69-ldap-event-1644-febb5ee)、[4.6節](#ch69-observe-field-engineering-1644) |
| `Unique Searches` の `Client`／`Filter Name`／`Index` | 採取期間の検索を、送信元・検索条件・使用したインデックスで対応付ける | `perfmon.msc` の `Active Directory Diagnostics`（[画面69-4b](#ch69-screen-verify-56-05-b)） | [3.3節](#ch69-ad-diagnostics-report)、[4.2節](#ch69-observe-ad-diagnostics-report) |

さらに詳しく：[3.2 イベント 1644 による高負荷検索の特定](#ch69-ldap-event-1644)、[3.3 Active Directory Diagnostics による包括診断](#ch69-ad-diagnostics-report)、[3.4 設定値・既定値・上限の一覧](#ch69-values)

<a id="ch69-details" name="ch69-details"></a>

## 3. 詳細：Windows Server 2025 の性能変更と 1644・包括診断

<a id="ch69-server2025-performance" name="ch69-server2025-performance"></a>

### 3.1 Windows Server 2025 での性能に関する変更

前提：[2.1 `lsass.exe` に集まる処理と ATQ のスレッド](#ch69-lsass-atq)、[2.2 ESE のキャッシュとメモリー、ディスクの読み書き](#ch69-ese-cache-io)

ここまでの仕組みは、Windows Server 2016 から2025までの DC に共通します。Windows Server 2025 の AD DS では、これに加えて、性能と調査に関係する次の変更が入りました[[3]](#ch69-ref-3)。

1. **NUMA とプロセッサ グループへの対応**：以前の AD は、プロセッサ グループ0の CPU しか使いませんでした。Windows Server 2025 では、NUMA に対応したハードウェアで、すべてのプロセッサ グループの CPU を使い、64 を超える論理プロセッサにも処理を広げられます[[3]](#ch69-ref-3)。64 を超える論理プロセッサを持つサーバーでも、以前の OS の DC ではグループ 1 以降の CPU が使われないため、CPU を追加しても `lsass.exe` の処理能力は増えません。
2. **32KB のデータベースページ**：32KB ページの形式（[第4章 2.1節](04-database-32k-pages.md#ch04-page-size-and-feature)）は、1つのレコードに収まる量の上限を広げる任意機能で、非リンクの多値属性に持てる値は約3,200に増えます[[3]](#ch69-ref-3)[[11]](#ch69-ref-11)。ただし、メモリーの使用量が増えて性能に影響するおそれがあります[[11]](#ch69-ref-11)。走査する件数は、検索フィルターとインデックスで決まり、ページ サイズの切り替えでは減りません（[第4章 2.5節](04-database-32k-pages.md#ch04-migration)・[3.1節](04-database-32k-pages.md#ch04-page-size-limits)）。
3. **新しいパフォーマンスカウンター**：従来の `NTDS`／`DirectoryServices` カウンターセット（[3.1.1節](#ch69-observe-ws2025-ds-counters)）に加えて、Windows Server 2025 では次のカウンターが加わりました[[3]](#ch69-ref-3)。
   - [DC ロケーター](../GLOSSARY.md#term-dc-locator)のカウンター（クライアント側と DC 側の応答件数と所要時間）
   - ローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）による名前と[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）の参照のカウンター（`LsaLookupNames`、`LsaLookupSids` の呼び出し頻度と遅延）
   - クライアント側の `LDAP Client` カウンター

   `LDAP Client` カウンターは、Windows Server 2025 および Windows 11 24H2 で導入されたとする資料[[25]](#ch69-ref-25)[[22]](#ch69-ref-22)と、Windows Server 2022 でも更新プログラム KB 5029250 で利用できるとする資料[[3]](#ch69-ref-3)があります。KB 5029250 の更新内容には、このカウンターの記載がありません[[28]](#ch69-ref-28)。Windows Server 2022 で使えるかどうかは、KB 5029250 以降を適用した端末で `LDAP Client` カウンター セットがあるかを確かめて判断してください。

   `LDAP Client` カウンターはプロセスごとの値を示すので[[25]](#ch69-ref-25)、DC へ大量の LDAP 検索を送っているプロセスを、端末側から絞り込めます。クライアント側では、`wldap32` の Event Tracing for Windows（ETW）トレース（`Microsoft-Windows-LDAP-Client`。[第70章 3.2節](70-troubleshooting-diagnostics.md#ch70-diagnostic-tools)）で、指定したプロセスの LDAP クライアントの動作を記録できます[[27]](#ch69-ref-27)。SAM RPC の呼び出しは、`Microsoft-Windows-SAMLIB/Debug` ログに、呼び出したプロセスの名前とともに記録されます[[26]](#ch69-ref-26)。ただし、Learn の SAM クライアント ログの前提条件に書かれているのは Windows 11 の更新プログラムだけで、Windows Server で使える更新プログラムは書かれていません[[26]](#ch69-ref-26)。業務サーバーで使えるかどうかは、対象のサーバーで `SAMLIB` の `Debug` ログを有効にできるかで確かめてください。
4. **複製の優先順位の調整**：システムが計算した複製の優先順位を、特定の複製の相手と名前付けコンテキストについて、管理者が引き上げられるようになりました[[3]](#ch69-ref-3)。

1つ目の NUMA とプロセッサ グループへの対応で、`lsass.exe` が使える CPU の範囲がどう変わったかを[図69-11](#figure-69-performance-resource-consumption-14)で比較します。

<a id="figure-69-performance-resource-consumption-14" name="figure-69-performance-resource-consumption-14"></a>

![図69-11 NUMA とプロセッサ グループへの対応の違い](../images/69-performance-resource-consumption-14.png)

**図69-11**　NUMA とプロセッサ グループへの対応の違い

[図69-11](#figure-69-performance-resource-consumption-14)のとおり、Windows Server 2025 より前の DC では `lsass.exe` が使う CPU はプロセッサ グループ 0 に限られ、64 を超える論理プロセッサを搭載してもグループ 1 以降は使われませんでした。Windows Server 2025 ではすべてのプロセッサ グループの CPU を利用できるようになり、64 を超える論理プロセッサの構成でも処理能力を引き出せます。

<a id="ch69-observe-ws2025-ds-counters" name="ch69-observe-ws2025-ds-counters"></a>

#### 3.1.1 Windows Server 2025 DC の `DirectoryServices` カウンター一覧の表示

Windows Server 2025 の DC で公開されている `DirectoryServices` と `NTDS` のカウンターセット名、総カウンター数、および LDAP・ATQ・DRA 関連カウンターの内訳は、`Get-Counter -ListSet` で確認できます。

```powershell
(Get-Counter -ListSet '*DirectoryServices*','*NTDS*' -ErrorAction SilentlyContinue).CounterSetName
$c = (Get-Counter -ListSet 'DirectoryServices' -ErrorAction SilentlyContinue).Counter; "DirectoryServices total counters: $($c.Count)"
$c | Select-String 'LDAP|ATQ|DRA' | Select-Object -First 12
```

<a id="ch69-screen-verify-56-07" name="ch69-screen-verify-56-07"></a>

![画面69-3 DirectoryServices カウンター総数と LDAP・ATQ・DRA 系カウンター抜粋](../images/captures/VERIFY-66-07.png)

**画面69-3**　DirectoryServices カウンター総数と LDAP・ATQ・DRA 系カウンター抜粋

[画面69-3](#ch69-screen-verify-56-07)では、DC 上で `DirectoryServices` と `NTDS` の両方のカウンターセットが利用可能であり、`DirectoryServices` セットに合計 `203` 個のカウンターが含まれることが確認できます。抜粋行には `LDAP Outbound Bytes/sec` や `LDAP busy retries/sec`、各種更新操作の毎秒数などが並んでおり、検索だけでなく書き込みやビジー再試行の内訳もこのセットから追跡できます。

<a id="ch69-ldap-event-1644" name="ch69-ldap-event-1644"></a>

### 3.2 イベント 1644 による高負荷検索の特定

前提：[2.1 `lsass.exe` に集まる処理と ATQ のスレッド](#ch69-lsass-atq)、[2.3 インデックスと検索の費用](#ch69-ldap-search-cost)

アプリケーションが送った条件と、DC が実際に評価した条件は同じとは限りません。どのクライアントのどの検索が何件を調べたかは、Directory Service ログの **イベント 1644** で確認できます。イベント 1644 の調べた件数・使用したインデックス・所要時間を、同じ時間帯の CPU や認証の負荷と突き合わせると、DC 全体が遅くなる原因を特定できます（記録の条件と画面は[第17章 4.13.2節](17-directory-search.md#ch17-diagnosis-a0398b7)、クラウド移行前の LDAP 利用元の棚卸しは[第76章 2.2.5節](76-cloud-identity-migration.md#ch76-ledger-ldap-search)）。

<a id="ch69-ldap-event-1644-febb5ee" name="ch69-ldap-event-1644-febb5ee"></a>

#### 3.2.1 記録の条件とイベントの項目

イベント 1644 は既定では記録されず、`HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` の `15 Field Engineering` を `5` にすると、調べた件数・検索時間のしきい値（[第71章 3.3節](71-ad-operational-event-logs.md#ch71-1644-thresholds)）を超えた検索が記録されます[[14]](#ch69-ref-14)。

時間のしきい値と、イベントに記録される使用したインデックス、検索時間などの項目は、Windows Server 2012 R2 で加わりました（Windows Server 2012 以前には更新プログラム KB 2800945 で追加されました）[[14]](#ch69-ref-14)[[15]](#ch69-ref-15)。検索時間のしきい値は、まず 100ミリ秒ほどに設定し、検索を直しながら少しずつ下げます（既定は 30,000ミリ秒です）[[14]](#ch69-ref-14)。

イベント 1644 には、次の項目がこの順に記録されます[[15]](#ch69-ref-15)。

| 項目 | 内容 |
| --- | --- |
| `Client` | 検索を送ったクライアントの IP アドレスとポート番号 |
| `Starting node`／`Filter`／`Search scope` | 検索のベース [DN](../GLOSSARY.md#term-dn)、DC が評価した LDAP フィルター、スコープ（base、onelevel、subtree）。この後に、要求した属性（`Attribute selection`）とサーバー制御（`Server controls`）が続きます |
| `Visited entries` と `Returned entries` | DC が調べたエントリの数（調べた件数）と、条件に一致して返したエントリの数（返した件数）。たとえば `Visited entries` が85,000で `Returned entries` が1なら、1件を得るために85,000件を調べたことになります |
| `Used indexes` | DC が使ったインデックスの名前と、それで候補にした数。`Ancestors_index` や `DNT_index` は、検索のベース DN の下のオブジェクトをたどるときに使われるインデックスです。名前だけで非効率と決めず、調べた件数と返した件数を併せて確認してください。属性のインデックスを使った例が `idx_objectClass:71:N;` です（[第17章の画面17-33b](17-directory-search.md#ch17-screen-verify-15-07-b)） |
| `Pages referenced` などのページの数と `Search time` | `Pages referenced` はページの参照回数で、ディスクから読んだ回数とは別の値です。ディスクからの読み取りが増えているときは、[2.2.1節](#ch69-ese-cache-io-e627015)のキャッシュと I/O の指標も見てください |
| `Attributes Preventing Optimization` | 最適化を妨げた属性。インデックスのない属性の条件がここに出ます |

イベント 1644 の項目は「だれのどの検索か」を示す情報と、「走査の重い検索かどうか」を見分ける情報の2つに分けて読みます。特に `Visited entries` が `Returned entries` よりずっと多く、`Used indexes` に `Ancestors_index` や `DNT_index` が出ている場合は、DC が範囲内のオブジェクトを順に走査しています。そのとき `Attributes Preventing Optimization` に挙がる属性が、インデックスを追加するかどうかを検討する手がかりになります。

[図69-12](#figure-69-performance-resource-consumption-04)は、インデックスで絞れる検索と広い範囲を走査する検索で、DC が調べる件数と返す件数がどう違うかを比べたものです。

<a id="figure-69-performance-resource-consumption-04" name="figure-69-performance-resource-consumption-04"></a>

![図69-12 LDAP 検索が調べた数と返した数を比べる](../images/69-performance-resource-consumption-04.png)

**図69-12**　LDAP 検索が調べた数と返した数を比べる

[図69-12](#figure-69-performance-resource-consumption-04)から読み取れるように、インデックスで候補を絞れる検索では DC が調べる件数を少なく抑えられる一方、広い範囲を走査する検索では返す件数よりはるかに多くのオブジェクトを調べます。実際の検索を比べるときは、イベント 1644 の調べた件数と返した件数に加え、使ったインデックス、ページ参照、検索時間をあわせて確認します。

1台の DC に対する検索で、`sAMAccountName` の完全一致は調べた件数 1件、`department` の完全一致は調べた件数 5,655件で、どちらも返した件数は 1件です（[第17章の画面17-17](17-directory-search.md#ch17-screen-verify-15-04)）。返した件数が同じでも DC の作業量は違い、返した件数だけでは負荷は分かりません。そのため、1回あたりの費用と、同じ時間帯の呼び出し回数を別々に確かめます。

<a id="ch69-ldap-event-1644-38fe818" name="ch69-ldap-event-1644-38fe818"></a>

#### 3.2.2 記録の集計と調査後の設定の戻し方

1つのイベントから分かるのは、その検索を DC がどう処理したかです。どの時間帯にその種類の検索が増えたかや、認証の要求が同時に増えたかは、[図69-13](#figure-69-performance-resource-consumption-15)のように別の記録を合わせて判断します。

<a id="figure-69-performance-resource-consumption-15" name="figure-69-performance-resource-consumption-15"></a>

![図69-13 検索 1件の費用と DC 全体の負荷](../images/69-performance-resource-consumption-15.png)

**図69-13**　検索 1件の費用と DC 全体の負荷

[図69-13](#figure-69-performance-resource-consumption-15)では、イベント 1644 に残る検索1件の処理記録と、同じ DC の同じ時間帯における CPU 使用率などの負荷記録を時刻でそろえて比較します。調べた件数の多い検索が1件あっても、それだけで DC 全体の CPU 上昇の原因とは決められず、認証要求だけが増えているなら[4.3節](#ch69-observe-authentication-load)の認証の記録も調べます。反対に、DC 側の処理時間が伸びていないのに利用者側の待ち時間だけが長い場合は、接続から応答までを区間ごとに測って切り分けます。

> [!IMPORTANT]
> `15 Field Engineering` を `5` にすると、1644 以外の記録も増えます。低いしきい値で長く記録すると、検索の多い DC では複製や起動のイベントが早く上書きされます。Directory Service ログの最大サイズを 200 MB に広げてから記録を始め、対象の DC と時間を絞ってください[[20]](#ch69-ref-20)。収集が終わったら `15 Field Engineering`（既定は `0`）と、変更したしきい値を元へ戻してください（未設定だった値は削除して未設定へ戻します）。ログ容量も変更した場合は、必要なログを保管してから元へ戻してください。診断レベルを戻すために DC を再起動する必要はありません[[14]](#ch69-ref-14)[[20]](#ch69-ref-20)。

記録されたイベント 1644 を集計した結果、特定の属性の完全一致の検索が上位を占め、スキーマでその属性の `searchFlags` に `1` が立っていなければ、インデックスを加えることで DC の負荷を大きく下げられる可能性が高いです。ただし、[2.3.3節](#ch69-ldap-search-cost-1b7df05)で確認したように、先に送り元のアプリケーションの検索の頻度や書き方を直せないかを確かめ、インデックスはスキーマの変更として計画して加えます。解析用スクリプト（`Event1644Reader.ps1`）を使うと、保存したログから、呼び出しの多いクライアント、多いフィルター、検索時間の合計の多いものを表にまとめられます[[8]](#ch69-ref-8)[[14]](#ch69-ref-14)。インデックスを使えた検索と使えなかった検索の 1644 の違いは[第17章の画面17-33b](17-directory-search.md#ch17-screen-verify-15-07-b)・[画面17-33c](17-directory-search.md#ch17-screen-verify-15-07-c)で比較でき、PowerShell による集計とレジストリ既定値の確認手順は[4.6節](#ch69-observe-field-engineering-1644)に示します。

実機で確かめる：[4.6 NTDS\Diagnostics の設定とイベント 1644 の記録を確認する](#ch69-observe-field-engineering-1644)

<a id="ch69-ad-diagnostics-report" name="ch69-ad-diagnostics-report"></a>

### 3.3 Active Directory Diagnostics による包括診断

前提：[2.1 `lsass.exe` に集まる処理と ATQ のスレッド](#ch69-lsass-atq)、[2.2 ESE のキャッシュとメモリー、ディスクの読み書き](#ch69-ese-cache-io)、[2.3 インデックスと検索の費用](#ch69-ldap-search-cost)、[2.4 認証の方式と DC の負荷](#ch69-authentication-load)

[2.1節](#ch69-lsass-atq)から[2.6節](#ch69-background-load)で確認した負荷の原因のどれが起きているかを、DC の上で一度に調べる手段があります。Windows Server 2008 以降の DC には、パフォーマンスカウンターとトレースを集めてレポートにまとめる **Active Directory Diagnostics** のデータコレクターセットが組み込まれており、ツールを追加でインストールする必要はありません[[5]](#ch69-ref-5)[[12]](#ch69-ref-12)。

パフォーマンスモニター（`perfmon.msc`）で `Data Collector Sets` > `System` > `Active Directory Diagnostics` を右クリックして開始すると、既定では300秒（5分）間データを集めて止まります。その後、集めた量に応じた時間をかけてレポートを作り、`Reports` > `System` > `Active Directory Diagnostics` の下に置きます[[12]](#ch69-ref-12)。`lsass.exe` の CPU 使用率が高いときは、問題が発生している最中にこのセットを実行します[[12]](#ch69-ref-12)。レポートの主な 4つの節は次のとおりです[[12]](#ch69-ref-12)。

| 節 | 分かること | 対応する画面 |
| --- | --- | --- |
| `Diagnostic Results` | 8つの大きな分類で、性能の問題の候補と所見をまとめます。原因を特定できるとは限りませんが、どこを調べればよいかの手がかりになります | [画面69-4a](#ch69-screen-verify-56-05-a) |
| `Active Directory` | DC がその間に何の処理で忙しかったか、たとえばどの LDAP の検索が性能に影響しているかを示します | [画面69-4b](#ch69-screen-verify-56-05-b) |
| `CPU` | プロセスごとの CPU 使用率を示します。`lsass.exe` がどれだけ使っているかを、LDAP やディレクトリ操作の件数とあわせて確かめられます | [画面69-4c](#ch69-screen-verify-56-05-c) |
| `Network` | 採取の間に DC と最も多く通信したリモートのクライアントを示します。重い検索や大量の検索を送っているクライアントを見つけるのに使います | [画面69-4d](#ch69-screen-verify-56-05-d) |

「DC が重い」という漠然とした相談を受けたときは、まずこのレポートを取ります。CPU、メモリー不足によるディスクの読み取り、Netlogon のセマフォ、特定のクライアントの検索のどれが詰まっているかの見当がつき、次に見るものを絞れます（症状から切り分ける順序は[第70章 2.1節](70-troubleshooting-diagnostics.md#ch70-layered-triage)）。レポートを構成する4つの節と、各節から分かることを[図69-14](#figure-69-performance-resource-consumption-13)に示します。

<a id="figure-69-performance-resource-consumption-13" name="figure-69-performance-resource-consumption-13"></a>

![図69-14 Active Directory Diagnostics のレポートで見る場所](../images/69-performance-resource-consumption-13.png)

**図69-14**　Active Directory Diagnostics のレポートで見る場所

[図69-14](#figure-69-performance-resource-consumption-13)のように、Active Directory Diagnostics のレポートは 4つの節ごとに観測する対象と得られる手がかりが分かれています。どの LDAP 検索が性能に影響しているかは Active Directory の節で調べ、その検索を送っているクライアントは Network の節の IP アドレスから特定します（[4.2節](#ch69-observe-ad-diagnostics-report)）。

実機で確かめる：[4.2 DC の主要カウンターと診断レポートを確認する](#ch69-observe-ad-diagnostics-report)

<a id="ch69-values" name="ch69-values"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.1 `lsass.exe` に集まる処理と ATQ のスレッド](#ch69-lsass-atq)〜[2.7 容量の目安と平常時の基準](#ch69-capacity-baseline)

DC の性能とリソース消費の監視・調査で扱う主な設定値、既定値、目安は次のとおりです。

| 項目 | 既定値・目安 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| `MaxPoolThreads` | プロセッサあたり 4スレッド | [2.1.2節](#ch69-lsass-atq-88607e8) | — |
| `MaxPageSize`／`MaxQueryDuration`／`MaxTempTableSize` | 1,000件／120秒／10,000レコード | [2.1.2節](#ch69-lsass-atq-88607e8) | — |
| `MaxResultSetsPerConn`／`MaxResultSetSize` | 1接続あたり 10個／サーバー全体 262,144バイト（超過破棄はイベント 2898・2899） | [2.1.2節](#ch69-lsass-atq-88607e8) | — |
| `Expensive Search Results Threshold`／`Inefficient Search Results Threshold`／`Search Time Threshold (msecs)` | 10,000件／1,000件／30,000ミリ秒 | [2.3.4節](#ch69-ldap-search-cost-event1644)・[3.2.1節](#ch69-ldap-event-1644-febb5ee) | [4.6節](#ch69-observe-field-engineering-1644) |
| `15 Field Engineering` | 既定 `0`、調査時 `5`（DC の再起動は不要） | [3.2.2節](#ch69-ldap-event-1644-38fe818) | [4.6節](#ch69-observe-field-engineering-1644) |
| イベント 1644 採取時の Directory Service ログ最大サイズ | 200 MB への拡張を推奨（既定約 1 MB のままでは早期に上書きされる） | [3.2.2節](#ch69-ldap-event-1644-38fe818) | [4.6節](#ch69-observe-field-engineering-1644) |
| `MaxConcurrentApi` | サーバーと DC は 10、クライアント OS は 1。見積りが 150 以上ならサーバーを増やす（変更後は `Netlogon` 再起動が必要） | [2.4.2節](#ch69-authentication-load-51c5783) | [2.4.3節](#ch69-observe-netlogon-maxconcurrentapi) |
| データベースのドライブの `Avg Disk sec/Read` | 10〜15ミリ秒を超えると、ストレージが詰まっている目安 | [2.2.1節](#ch69-ese-cache-io-e627015) | [4.2節](#ch69-observe-ad-diagnostics-report) |
| 容量計画の CPU 使用率目安 | ピーク時目標 40%、警告しきい値 5分間で 90%（30分〜1時間間隔で測定） | [2.7節](#ch69-capacity-baseline) | [4.2節](#ch69-observe-ad-diagnostics-report) |
| Active Directory Diagnostics の採取時間 | 既定 300秒で自動停止 | [3.3節](#ch69-ad-diagnostics-report) | [4.2節](#ch69-observe-ad-diagnostics-report) |

<a id="ch69-hands-on" name="ch69-hands-on"></a>

## 4. 実機で確かめる：診断レポート・認証カウンター・LDAPS 再利用・WMI・イベント 1644 の動作

<a id="ch69-ho-tools" name="ch69-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

実機確認では、DC 上でパフォーマンスモニター（`perfmon.msc`）、イベントビューアー（`eventvwr.msc`）、PowerShell（ActiveDirectory モジュールと `Get-Counter`）を使います。認証カウンターの比較や WMI 応答時間の計測では、メンバーサーバーとクライアント端末も併用します。複数の機能にまたがる症状は、[第70章](70-troubleshooting-diagnostics.md#ch70-overview)の手順で切り分けます。

状態を変える操作と戻し方は、次の表のとおりです。

| 状態を変える操作（該当節） | 影響すること | 戻し方と確認 |
|---|---|---|
| `Active Directory Diagnostics` の実行と LDAPS／Server Message Block（SMB）試験負荷（[4.2節](#ch69-observe-ad-diagnostics-report)・[4.3節](#ch69-observe-authentication-load)・[4.4節](#ch69-observe-ldaps-connection-reuse)） | 採取中のトレース出力と試験要求により、一時的に CPU とディスク I/O が増える | 既定 300秒で自動停止する。試験負荷を止めた後、主要カウンターが平常時の範囲へ戻ったことを確かめる |
| `15 Field Engineering` と 1644 しきい値の一時変更（[4.6節](#ch69-observe-field-engineering-1644)） | `Directory Service` ログへのイベント `1644` 記録が増え、高負荷な DC ではログが早く上書きされる | 変更前の値を控えておき、確認直後に元の値（既定 `0` と元のしきい値）へ戻す（DC 再起動不要） |
| スキーマ属性 `employeeType` の `searchFlags` 変更と `NTDS` サービス再起動（[4.6節](#ch69-observe-field-engineering-1644)） | スキーマ変更が[フォレスト](../GLOSSARY.md#term-forest)全体へ複製され、各 DC でインデックス構築と `NTDS` 再起動時の短時間停止が発生する | 本番環境では実行せず、使い捨ての隔離フォレスト（例：`bench.example.test`）でのみ実行する。確認後に `searchFlags` を元の値へ戻し、`schemaUpdateNow` と `NTDS` の再起動で反映して、試験 OU をユーザーごと削除する |

<a id="ch69-observe-ntds-atq-perf-counters" name="ch69-observe-ntds-atq-perf-counters"></a>
<a id="ch69-screen-verify-56-09" name="ch69-screen-verify-56-09"></a>
<a id="ch69-observe-ese-database-cache-counters" name="ch69-observe-ese-database-cache-counters"></a>
<a id="ch69-screen-verify-56-10" name="ch69-screen-verify-56-10"></a>
<a id="ch69-observe-ad-diagnostics-report" name="ch69-observe-ad-diagnostics-report"></a>

### 4.2 DC の主要カウンターと診断レポートを確認する

`perfmon.msc` の `Active Directory Diagnostics` データコレクターセット（[3.3節](#ch69-ad-diagnostics-report)）を 300秒実行すると、レポートの各節が得られます（[画面69-4a](#ch69-screen-verify-56-05-a)〜[画面69-4d](#ch69-screen-verify-56-05-d)）。ATQ スレッドや ESE キャッシュ（[2.1節](#ch69-lsass-atq)・[2.2節](#ch69-ese-cache-io)）を含む主要 11 カウンターは、`Get-Counter` で一括取得できます（[画面69-5](#ch69-screen-verify-56-06)）。データコレクターセットの実行中はトレース採取自体の I/O と CPU 消費が加わり、既定の300秒経過後に自動停止します。

<a id="ch69-screen-verify-56-05-a" name="ch69-screen-verify-56-05-a"></a>

![画面69-4a レポートの先頭：採取の条件、診断の警告、リソースの概況](../images/captures/VERIFY-66-05-a.png)

**画面69-4a**　レポートの先頭：採取の条件、診断の警告、リソースの概況

<a id="ch69-screen-verify-56-05-b" name="ch69-screen-verify-56-05-b"></a>

![画面69-4b Active Directory の節の Search：検索の送信元、条件、使われたインデックス](../images/captures/VERIFY-66-05-b.png)

**画面69-4b**　Active Directory の節の Search：検索の送信元、条件、使われたインデックス

<a id="ch69-screen-verify-56-05-c" name="ch69-screen-verify-56-05-c"></a>

![画面69-4c CPU の節の Process：プロセスごとの CPU 使用率と LDAP・ディレクトリ操作の件数](../images/captures/VERIFY-66-05-c.png)

**画面69-4c**　CPU の節の Process：プロセスごとの CPU 使用率と LDAP・ディレクトリ操作の件数

<a id="ch69-screen-verify-56-05-d" name="ch69-screen-verify-56-05-d"></a>

![画面69-4d Network の節の TCP：DC と通信したリモートのマシン](../images/captures/VERIFY-66-05-d.png)

**画面69-4d**　Network の節の TCP：DC と通信したリモートのマシン

[画面69-4a](#ch69-screen-verify-56-05-a)〜[画面69-4d](#ch69-screen-verify-56-05-d)は、`Active Directory Diagnostics` を 300秒実行し、生成されたレポートを `Reports` > `System` > `Active Directory Diagnostics` の下から開いたものです。この採取では、クライアントからの LDAP の検索（インデックスのない `description=*admin*` を含む）と SMB の接続が続いていました。[画面69-4a](#ch69-screen-verify-56-05-a)の先頭には `Computer`、`Collected`、`Duration`（300 Seconds）が並び、その下の `Diagnostic Results` に警告と `Resource Overview` の表が表示されます。`Resource Overview` は CPU が 10%、ネットワークが 0%、ディスクが毎秒 86回、メモリーが 58%（1,684 MB 空き）で、いずれも `Idle` か `Normal` です。警告欄は、ディレクトリ サーバーでは `Ntds.dit` と `Edb.log` が最も I/O の多いファイルのはずなのに、この採取では `C:\$Mft` が最も多い（毎秒 38,620回）と指摘しています。この警告が、次に調べる箇所の手がかりになります。

[画面69-4b](#ch69-screen-verify-56-05-b)は、`Active Directory` の節の `Search` です。`Unique Searches` の表は、検索ごとに `Client`（送信元の IP アドレスとポート。DC 内部のコンポーネントは `KCC`（知識整合性チェッカー）や `LSA` のように名前で出ます）、`Scope`、`Object Name`（検索のベース DN）、`Filter Name`（フィルター）、`Index`（使われたインデックス）を並べます。メンバーサーバーからの `ms-DFSR-LocalSettings` を探す検索は `Ancestors_index`（起点配下の走査）を使っており、`KCC` の検索は `idx_objectCategory` を使っています。どのフィルターがどのインデックスで処理されたかを送信元ごとに確認できます。

[画面69-4c](#ch69-screen-verify-56-05-c)は、`CPU` の節の `Process` です。`Image Statistics` には採取中に CPU を使った上位プロセス（`Idle` 90.0%、`dfsrs.exe` 0.8%、`icacls.exe` 0.6%）が並び、`Exclusive Activity Statistics` には DC 内部の処理ごとの件数（`LdapRequest` 毎秒 1.1件、`DsDirSearch` 0.5件、`DsDirMod` 0.0件）が表示されます。負荷のかかった DC なら、LDAP 要求やディレクトリ検索が CPU のどのくらいを占めるかをここで確認できます。

[画面69-4d](#ch69-screen-verify-56-05-d)は、`Network` の節の `TCP` です。`TCP Inbound Traffic` は DC へ入ってきた通信を相手マシン・プロセス ID・ポート・要求数・バイト数で並べ、先頭はクライアント端末からのポート 389（LDAP）の通信（毎秒 0.2件、107バイト）です。重い検索や大量の検索を送ってくるクライアントは、この一覧の送信元 IP アドレスから特定できます。

レポートを取るほどではないときや、平常時の値を記録しておきたいときは、主なカウンターを DC ローカルで 1回読む方法もあります。ESE のカウンターのインスタンス名は `\Database(lsass)` ではなく `\Database ==> Instances(lsass/NTDSA)` です[[5]](#ch69-ref-5)。

```powershell
# DCの主要パフォーマンス カウンター（lsass CPU、ATQ、ESEキャッシュ、LDAP、Kerberos、Netlogon）を2秒おきに2回読み、2回目の値を表示する
$counters = @(
    '\Process(lsass)\% Processor Time',
    '\NTDS\ATQ Threads Total',
    '\NTDS\ATQ Request Latency',
    '\NTDS\LDAP Searches/sec',
    '\NTDS\DS Search Sub-Operations/sec',
    '\Security System-Wide Statistics\Kerberos Authentications',
    '\Security System-Wide Statistics\NTLM Authentications',
    '\Netlogon(_Total)\Semaphore Waiters',
    '\Netlogon(_Total)\Semaphore Timeouts',
    '\Database ==> Instances(lsass/NTDSA)\Database Cache % Hit',
    '\Database ==> Instances(lsass/NTDSA)\I/O Database Reads/sec'
)
(Get-Counter -Counter $counters -SampleInterval 2 -MaxSamples 2 -ErrorAction SilentlyContinue)[-1].CounterSamples |
    Select-Object Path, @{N='Value';E={[math]::Round($_.CookedValue, 2)}} |
    Format-Table -AutoSize
```

<a id="ch69-screen-verify-56-06" name="ch69-screen-verify-56-06"></a>

![画面69-5 DC の主要なカウンター11項目を1回に読んだ結果](../images/captures/VERIFY-66-06.png)

**画面69-5**　DC の主要なカウンター11項目を1回に読んだ結果

[画面69-5](#ch69-screen-verify-56-06)は、DC の管理者 PowerShell で上の 11 カウンターを 2秒間隔で 2回読み、2回目の値を表示した結果です。`Security System-Wide Statistics` の `Kerberos Authentications` と `NTLM Authentications` は名前に `/sec` が付きませんが、値は 1秒あたりの回数です。割合や毎秒値を求めるカウンターは、1回だけの読み取りでは `0` になるものがあるため、`-SampleInterval 2 -MaxSamples 2` で差分を取っています。`-ErrorAction SilentlyContinue` を付けると、存在しないカウンター名やリモート取得の失敗も空の出力になります。出力が空のときは、DC ローカルで実行しているか、インスタンス名が正しいかを確かめてください。

表の値は、`lsass` の CPU が `0.78`%、`ATQ Threads Total` が `4`、`ATQ Request Latency` が `0` です。`LDAP Searches/sec` は毎秒 `7.94` 件、`DS Search Sub-Operations/sec` は毎秒 `3.97` 件で、検索数の半分ほどです。`Semaphore Waiters` と `Semaphore Timeouts` はともに `0`、`Database Cache % Hit` は `100`%、`I/O Database Reads/sec` は `0` で、必要なページはすべてキャッシュから返っています。障害時には同じ式を実行し、平常時の基準（[2.7節](#ch69-capacity-baseline)）から外れたカウンターを特定します。

<a id="ch69-observe-authentication-load" name="ch69-observe-authentication-load"></a>

### 4.3 認証方式ごとのカウンターの変化を確認する

同じ共有へ完全修飾ドメイン名（FQDN）と IP アドレスで接続したときの記録を比較します。認証方式による負荷の違い（[2.4節](#ch69-authentication-load)）は、DC とメンバーサーバーのどちらの認証カウンターが変わったかから確かめられます。SMB の一時接続を張って切る確認例です。

<a id="ch69-screen-verify-56-03-a-section" name="ch69-screen-verify-56-03-a-section"></a>

#### 4.3.1 クライアントから、FQDN と IP アドレスで同じ共有へ6回ずつ接続する

クライアント端末で既存の SMB 接続がないことを確かめたうえで、メンバーサーバーの `IPC$` へ FQDN で 6回、続けて IP アドレスで 6回接続と切断を繰り返します（別の資格情報で同じサーバーへの接続が残っているとエラー 1219 になるため、先に `net use` で確認します）。画面のコマンドは、掲載したコードと一部異なります。

```powershell
# クライアント端末で実行：FQDN（Kerberos）と IP アドレス（NTLM）で 6 回ずつ接続・切断する
'--- Kerberos: FQDN ---'
1..6 | ForEach-Object {
    net use \\srv01.ad.example.com\IPC$ | Out-Null
    net use \\srv01.ad.example.com\IPC$ /delete | Out-Null
    Start-Sleep -Seconds 16
}
'--- NTLM: IP address ---'
1..6 | ForEach-Object {
    net use \\192.0.2.20\IPC$ | Out-Null
    net use \\192.0.2.20\IPC$ /delete | Out-Null
    Start-Sleep -Seconds 16
}
```

<a id="ch69-screen-verify-56-03-a" name="ch69-screen-verify-56-03-a"></a>

![画面69-6a クライアントから、FQDN と IP アドレスで同じ共有へ6回ずつ接続する](../images/captures/VERIFY-66-03-a.png)

**画面69-6a**　クライアントから、FQDN と IP アドレスで同じ共有へ6回ずつ接続する

[画面69-6a](#ch69-screen-verify-56-03-a)は、クライアントからメンバーサーバーの `IPC$` へ、FQDN（`srv01.ad.example.com` 相当）で 6回、IP アドレスで 6回接続した操作です。Windows クライアントは既定では IP アドレス宛ての接続に Kerberos を試みないため、Negotiate が NTLM を選びます（IP アドレスでも Kerberos を使うにはクライアント側の `TryIPSPN` 設定と IP の SPN 登録が必要です。[第31章 4.2.1節](31-kerberos.md#ch31-screen-verify-26-28-section)、[第32章 3.6.1節](32-ntlm-authentication.md#ch32-observe-kerberos-tryipspn-registry)）。同じサーバーとの SMB セッションが残っている間は再認証が行われないため、1回ごとに切断して 16秒待ってから次の接続を張っています。

<a id="ch69-screen-verify-56-03-b-section" name="ch69-screen-verify-56-03-b-section"></a>

#### 4.3.2 接続の前後で読んだ、DC とメンバー サーバーの認証のカウンター

ドメイン管理者の権限を持つ管理端末または DC の PowerShell から、英語版 Windows のカウンター名を使って同じ時点で DC とメンバーサーバーの値を読む例です（[2.4.2節](#ch69-authentication-load-51c5783)）。リモートのパフォーマンスカウンターを読める権限が必要です。開始前（`$s0`）、FQDN 接続 6回完了後（`$s1`）、IP アドレス接続 6回完了後（`$s2`）の 3 時点で読み、ホスト名とカウンター名が同じ行の `RawValue` の差を取ります。

```powershell
$counters = '\Security System-Wide Statistics\Kerberos Authentications',
            '\Security System-Wide Statistics\NTLM Authentications',
            '\Netlogon(_Total)\Semaphore Acquires'
function Get-Snap {
    (Get-Counter -ComputerName dc01.ad.example.com,srv01.ad.example.com `
        -Counter $counters -ErrorAction Stop).CounterSamples |
        Select-Object Path, RawValue |
        Sort-Object Path
}
# $s0（開始前）、$s1（FQDN 6 回完了後）、$s2（IP アドレス 6 回完了後）を順に取得して差分を計算する
$s0 = Get-Snap
# （ここでクライアント端末の FQDN 接続 6 回を実行）
$s1 = Get-Snap
# （ここでクライアント端末の IP アドレス接続 6 回を実行）
$s2 = Get-Snap
@(for ($i = 0; $i -lt $s0.Count; $i++) {
    [PSCustomObject]@{
        Counter         = $s0[$i].Path
        'Kerberos case' = $s1[$i].RawValue - $s0[$i].RawValue
        'NTLM case'     = $s2[$i].RawValue - $s1[$i].RawValue
    }
}) | Format-Table -AutoSize
```

<a id="ch69-screen-verify-56-03-b" name="ch69-screen-verify-56-03-b"></a>

![画面69-6b 接続の前後で読んだ、DC とメンバー サーバーの認証のカウンター](../images/captures/VERIFY-66-03-b.png)

**画面69-6b**　接続の前後で読んだ、DC とメンバー サーバーの認証のカウンター

[画面69-6b](#ch69-screen-verify-56-03-b)は、同じ共有へ FQDN と IP アドレスで 6回ずつ接続を試み、DC 1台とメンバーサーバー 1台で `RawValue` の差分を読んだ結果です。FQDN の区間（`Kerberos case`）では、メンバーサーバーの `Kerberos Authentications` が 5 増えました。チケットを受け取ったメンバーサーバーが自分で検証できるため、DC の `NTLM Authentications` とメンバーの `Netlogon\Semaphore Acquires` の増分は 0 でした。IP アドレスの区間（`NTLM case`）では、接続のたびにメンバーサーバーが Netlogon で DC へ検証を依頼するため、DC の `NTLM Authentications` とメンバーの `Semaphore Acquires` がそれぞれ 6 増えています。メンバー自身の `NTLM Authentications` が 0 のままなのは、NTLM の検証を処理した DC 側で数えられるためです。DC の `Kerberos Authentications` は両方の区間で 16〜17 増えていますが、これにはほかの端末やサービスの認証も含まれます。接続先の指定方式によるカウンター差は次のとおりです。

| 接続方式（6回接続） | 使われる認証方式 | メンバーサーバー `Kerberos Authentications` 増分 | DC `NTLM Authentications` 増分 | メンバーサーバー `Netlogon\Semaphore Acquires` 増分 |
| --- | --- | ---: | ---: | ---: |
| **FQDN 指定**（`\\srv01.ad.example.com\IPC$`） | Kerberos（チケット再利用・ローカル検証） | **+5** | **0** | **0** |
| **IP アドレス指定**（`\\192.0.2.20\IPC$`） | NTLM（毎回 DC へパススルー検証） | **0** | **+6** | **+6** |

<a id="ch69-observe-ldaps-connection-reuse" name="ch69-observe-ldaps-connection-reuse"></a>

### 4.4 LDAPS 接続の再利用による所要時間と検索条件別の lsass.exe CPU 消費を確認する

<a id="ch69-screen-verify-56-04-section" name="ch69-screen-verify-56-04-section"></a>

#### 4.4.1 LDAPS の検索100回の所要時間：毎回接続する場合と1本の接続を使い回す場合

```powershell
Add-Type -AssemblyName System.DirectoryServices.Protocols
$baseDn = [System.DirectoryServices.DirectoryEntry]::new('LDAP://dc01.ad.example.com:636/RootDSE', $null, $null, [System.DirectoryServices.AuthenticationTypes]'Secure,SecureSocketsLayer').Properties['defaultNamingContext'][0]
$req = [System.DirectoryServices.Protocols.SearchRequest]::new($baseDn, '(sAMAccountName=Administrator)', 'Subtree', @('distinguishedName'))

# A: 1回ごとに LDAPS（636）接続・バインド・検索・破棄を 100 回繰り返す
$swA = [Diagnostics.Stopwatch]::StartNew()
1..100 | ForEach-Object {
    $c = [System.DirectoryServices.Protocols.LdapConnection]::new('dc01.ad.example.com:636')
    $c.SessionOptions.SecureSocketLayer = $true
    $c.SessionOptions.ReferralChasing = 'None'
    $c.AuthType = 'Negotiate'
    $c.Bind()
    $null = $c.SendRequest($req)
    $c.Dispose()
}
$swA.Stop()

# B: 1本の LDAPS（636）接続で 100 回検索する
$swB = [Diagnostics.Stopwatch]::StartNew()
$c = [System.DirectoryServices.Protocols.LdapConnection]::new('dc01.ad.example.com:636')
$c.SessionOptions.SecureSocketLayer = $true
$c.SessionOptions.ReferralChasing = 'None'
$c.AuthType = 'Negotiate'
$c.Bind()
1..100 | ForEach-Object { $null = $c.SendRequest($req) }
$c.Dispose()
$swB.Stop()

"A: new connection each time  {0:N0} ms for 100 searches" -f $swA.Elapsed.TotalMilliseconds
"B: one connection reused     {0:N0} ms for 100 searches" -f $swB.Elapsed.TotalMilliseconds
```

<a id="ch69-screen-verify-56-04" name="ch69-screen-verify-56-04"></a>

![画面69-7 LDAPS の検索100回の所要時間：毎回接続する場合と、1本の接続を使い回す場合](../images/captures/VERIFY-66-04.png)

**画面69-7**　LDAPS の検索100回の所要時間：毎回接続する場合と、1本の接続を使い回す場合

[画面69-7](#ch69-screen-verify-56-04)は、`System.DirectoryServices.Protocols` の `LdapConnection` で、DC の636番ポートへインデックスのある `(sAMAccountName=Administrator)` の検索を 100回送り、所要時間を比べた結果です。子ドメインへの参照追跡が入らないよう `ReferralChasing` は `None` にしています。測定のコードは Negotiate でバインドします。画面のコマンドは、掲載したコードと一部異なります。毎回接続を張り直す A が `1780 ms`（1回あたり約 18ミリ秒）かかったのに対し、1本の接続を使い回す B は初回のハンドシェイクとバインドを含めて `117 ms`（1回あたり約 1ミリ秒）で完了しました。接続を使い回すかどうかで、この測定では所要時間が約 15倍違いました。測ったのは各 1回の実行で、TCP 接続、TLS ハンドシェイク、バインドの内訳は分けていません。所要時間は DC とクライアントの性能、ネットワーク、TLS セッション再開の有無で変わります。

この測定が対象とするのは、クライアント側の所要時間です。検索条件ごとの DC 側 `lsass.exe` の CPU 消費は[4.4.2節](#ch69-observe-lsass-cpu-search-comparison)で測っています。Kerberos・NTLM・LDAPS の接続再利用の有無を含めた DC 側 `lsass` の CPU 使用率とスループットは、[付録B 4.3節 実験 B-3：認証方式と接続再利用の有無](appendix-b-performance-benchmarks.md#appB-results-b3)で比較しています。

| LDAPS 接続の使い回し | TLS ハンドシェイク・バインド回数（100回検索時） | 実測合計時間 | 1回あたり平均 |
| --- | ---: | ---: | ---: |
| **オフ（A：毎回接続・切断）** | 100回 | **1,780 ms** | 約 18 ms |
| **オン（B：1本の接続を再利用）** | 1回 | **117 ms** | 約 1 ms（約 15倍高速） |

<a id="ch69-observe-lsass-cpu-search-comparison" name="ch69-observe-lsass-cpu-search-comparison"></a>

#### 4.4.2 インデックス付きの検索とインデックスのない中間一致の検索による lsass.exe の CPU 消費の比較

DC（例では 2 vCPU 構成の `dc01`）上で、インデックス付きの完全一致 `(sAMAccountName=Administrator)` と、インデックスのない中間一致 `(description=*h31zzqq*)`（一致 0件で、全件を走査する）を、それぞれ 600回のサブツリー検索として実行します。比べる値は、総経過時間（`Elapsed`）、`lsass.exe` の積算 CPU 時間（`TotalProcessorTime` の差分）、`\Process(lsass)\% Processor Time` の平均値と最大値です（[2.3節](#ch69-ldap-search-cost)）。画面のコマンドは、掲載したコードと一部異なります。

```powershell
# [1] 無負荷時の lsass.exe % Processor Time（基準値）
(Get-Counter '\Process(lsass)\% Processor Time' -SampleInterval 1 -MaxSamples 5).CounterSamples |
    ForEach-Object { [math]::Round($_.CookedValue) }

function Invoke-SearchCpuBenchmark {
    param([string]$Filter, [int]$Count = 600)
    $rootDse = [ADSI]'LDAP://RootDSE'
    $baseDn = $rootDse.defaultNamingContext[0]
    $searcher = [adsisearcher]::new([ADSI]"LDAP://$baseDn", $Filter, @('distinguishedName'))
    $searcher.SearchScope = 'Subtree'
    $proc = Get-Process -Name lsass
    $samples = [System.Collections.Generic.List[double]]::new()
    $job = Start-Job -ScriptBlock {
        (Get-Counter '\Process(lsass)\% Processor Time' -SampleInterval 1 -MaxSamples 20).CounterSamples.CookedValue
    }
    $cpuBefore = $proc.TotalProcessorTime.TotalSeconds
    $sw = [Diagnostics.Stopwatch]::StartNew()
    for ($i = 0; $i -lt $Count; $i++) { $null = $searcher.FindAll() }
    $sw.Stop()
    $cpuAfter = (Get-Process -Name lsass).TotalProcessorTime.TotalSeconds
    Stop-Job $job -ErrorAction SilentlyContinue
    $vals = @(Receive-Job $job -ErrorAction SilentlyContinue)
    Remove-Job $job -Force -ErrorAction SilentlyContinue
    foreach ($v in $vals) { $samples.Add([double]$v) }
    $cpuDelta = $cpuAfter - $cpuBefore
    [pscustomobject]@{
        Filter           = $Filter
        Queries          = $Count
        'Elapsed (s)'    = [math]::Round($sw.Elapsed.TotalSeconds, 1)
        'lsass CPU (s)'  = [math]::Round($cpuDelta, 2)
        'CPU ms/query'   = [math]::Round(($cpuDelta * 1000) / $Count, 1)
        'lsass % avg'    = if ($samples.Count) { [math]::Round(($samples | Measure-Object -Average).Average) } else { 0 }
        'lsass % max'    = if ($samples.Count) { [math]::Round(($samples | Measure-Object -Maximum).Maximum) } else { 0 }
        Samples          = $samples.Count
    }
}

# [2] インデックス付き検索 600回
Invoke-SearchCpuBenchmark -Filter '(sAMAccountName=Administrator)' -Count 600 | Format-Table -AutoSize
# [3] 非インデックス中間部分一致検索 600回（全件走査）
Invoke-SearchCpuBenchmark -Filter '(description=*h31zzqq*)' -Count 600 | Format-Table -AutoSize
```

<a id="ch69-screen-verify-68-20" name="ch69-screen-verify-68-20"></a>

![画面69-8 2 vCPU の DC 上で 600回のインデックス付きの検索とインデックスのない中間一致の検索を実行したときの lsass.exe CPU 消費の比較](../images/captures/VERIFY-68-20.png)

**画面69-8**　2 vCPU の DC 上で 600回のインデックス付きの検索とインデックスのない中間一致の検索を実行したときの `lsass.exe` CPU 消費の比較

[画面69-8](#ch69-screen-verify-68-20)の測定値をまとめると次のとおりです。

| 条件（600回実行・2 vCPU の DC） | 経過時間（`Elapsed`） | `lsass.exe` CPU 時間 | 1クエリあたり CPU | `lsass.exe` `% Processor Time`（平均／最大） |
| --- | ---: | ---: | ---: | ---: |
| 無負荷時（基準値） | — | — | — | `0%`〜`2%` |
| インデックス付き `(sAMAccountName=Administrator)` | `5.6` 秒 | `1.09` 秒 | `1.8` ms/query | 平均 `19%`／最大 `42%` |
| インデックスのない中間一致 `(description=*h31zzqq*)` | `11.3` 秒 | `8.67` 秒 | `14.5` ms/query | 平均 `77%`／最大 `85%` |

経過時間の差は約 2倍（`5.6` 秒対 `11.3` 秒）ですが、DC 側の `lsass.exe` が消費した CPU 時間は `1.09` 秒（`1.8` ms/query）から `8.67` 秒（`14.5` ms/query）へと **約 8倍** に増えています。`% Processor Time` も、平均 `19%`（最大 `42%`）から平均 `77%`（最大 `85%`）に上がっています。クライアント側の応答時間だけでは見落としがちな DC 内部の CPU 負荷は、経過時間と `lsass.exe` の CPU 消費を並べると分かります。

<a id="ch69-observe-fast-wmi-query-timing" name="ch69-observe-fast-wmi-query-timing"></a>

### 4.5 軽量な WMI クラス（Win32_OperatingSystem）の応答時間で WMI 基盤を切り分ける

GPO の WMI フィルター評価でログオンや起動が遅い疑いがあるときは、問題の切り分けとして「WMI クエリ自体が重い（`Win32_Product` のような高負荷クラスを使っている。[2.6節](#ch69-background-load)）」のか、「端末側の WMI リポジトリや Common Information Model（CIM）基盤そのものの応答が劣化している」のかを分ける必要があります。クライアント端末の PowerShell で軽量な `Win32_OperatingSystem` クラスのベースライン応答時間を測り、対象の WMI フィルターのクエリ時間と比べることで、どちらが原因かを切り分けられます。

```powershell
$sw=[diagnostics.stopwatch]::StartNew(); $null=Get-CimInstance Win32_OperatingSystem; $sw.Stop(); [pscustomobject]@{ Query='Win32_OperatingSystem (fast WMI)'; ElapsedMs=$sw.ElapsedMilliseconds } | Format-List
```

<a id="ch69-screen-verify-56-12" name="ch69-screen-verify-56-12"></a>

![画面69-9 Get-CimInstance Win32_OperatingSystem の所要時間計測（Stopwatch）](../images/captures/VERIFY-66-12.png)

**画面69-9**　Get-CimInstance Win32_OperatingSystem の所要時間計測（Stopwatch）

[画面69-9](#ch69-screen-verify-56-12)では、`Get-CimInstance Win32_OperatingSystem` が `ElapsedMs : 217`（約 0.2秒）で完了しています。切り分けの読み取り基準は次の表のとおりです。

| 軽量クラス（`Win32_OperatingSystem`）の応答時間 | 対象 WMI フィルターのクエリ時間 | 切り分けの判断と次の対処 |
| --- | --- | --- |
| 数百ミリ秒以下（正常） | 数秒〜数十秒以上 | WMI 基盤は正常であり、対象の WMI Query Language（WQL）クエリ自体（`Win32_Product` 参照や広範囲の走査など）が遅延の原因。クエリを軽量クラスや `StdRegProv` へ置き換える |
| 数秒以上かかる／タイムアウトする | 同様に遅延する | クエリ以前の問題として、端末の WMI リポジトリ破損・プロバイダー停滞・WMI サービス過負荷が疑われる。`winmgmt /verifyrepository` や端末側の WMI 運用ログを確認する |

GPO に新しい WMI フィルターをリンクする際も、事前に軽量クラスのベースラインと対象 WQL クエリの所要時間を同じ端末で計測して比べておくと、展開後のログオン遅延を防げます。

<a id="ch69-observe-field-engineering-1644" name="ch69-observe-field-engineering-1644"></a>

### 4.6 NTDS\Diagnostics の設定とイベント 1644 の記録を確認する

DC 上の `NTDS\Diagnostics` レジストリで `15 Field Engineering` を既定値 **`0`（オフ）** のまま検索した場合と、**`5`（オン）** に切り替えて同じ検索を実行した場合とで、`Directory Service` ログへのイベント **`1644`**（[3.2節](#ch69-ldap-event-1644)）の記録がどう変わるかをイベントビューアーで確かめます。

> [!WARNING]
> `15 Field Engineering` を `5` にして低いしきい値を長く残すと、検索の多い DC で `Directory Service` ログが急速に上書きされます。検証が終わったら必ず `15 Field Engineering` を元の値へ、一時変更したしきい値も元の状態へ戻してください（DC の再起動は不要です）。

オフ／オンの違いを試す手順は次のとおりです。変更前の値を変数に保存し、確認後に元へ戻します。

```powershell
$diag = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics'
$parm = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters'

# 0. 変更前の値を保存する
$origFieldEng   = (Get-ItemProperty -Path $diag -Name '15 Field Engineering' -ErrorAction SilentlyContinue).'15 Field Engineering'
$origExpensive  = (Get-ItemProperty -Path $parm -Name 'Expensive Search Results Threshold' -ErrorAction SilentlyContinue).'Expensive Search Results Threshold'
$origIneff      = (Get-ItemProperty -Path $parm -Name 'Inefficient Search Results Threshold' -ErrorAction SilentlyContinue).'Inefficient Search Results Threshold'

# 1. オフ（既定 0）の状態でインデックスのない属性を検索 → イベント 1644 は 0 件
$origFieldEng
Get-ADObject -LDAPFilter '(description=*OnOffTest1644Off*)' | Out-Null

# 2. オン（5＋検証用しきい値）へ切り替え、同じ形の検索を実行 → イベント 1644 が即座に記録
Set-ItemProperty -Path $diag -Name '15 Field Engineering' -Type DWord -Value 5
Set-ItemProperty -Path $parm -Name 'Expensive Search Results Threshold' -Type DWord -Value 1
Set-ItemProperty -Path $parm -Name 'Inefficient Search Results Threshold' -Type DWord -Value 1
Get-ADObject -LDAPFilter '(description=*OnOffTest1644On*)' | Out-Null

# 3. 確認後、保存した元の値へ戻す（未設定だったしきい値は削除する）
Set-ItemProperty -Path $diag -Name '15 Field Engineering' -Type DWord -Value $(if ($null -ne $origFieldEng) { [int]$origFieldEng } else { 0 })
if ($null -ne $origExpensive) { Set-ItemProperty -Path $parm -Name 'Expensive Search Results Threshold' -Type DWord -Value $origExpensive } else { Remove-ItemProperty -Path $parm -Name 'Expensive Search Results Threshold' -ErrorAction SilentlyContinue }
if ($null -ne $origIneff) { Set-ItemProperty -Path $parm -Name 'Inefficient Search Results Threshold' -Type DWord -Value $origIneff } else { Remove-ItemProperty -Path $parm -Name 'Inefficient Search Results Threshold' -ErrorAction SilentlyContinue }
```

DC でイベントビューアー（`eventvwr.msc`）を開き、左ツリーから **Applications and Services Logs** → **Directory Service**（アプリケーションとサービス ログ → Directory Service）を選択します。右ペインの **Filter Current Log...**（現在のログをフィルター）でイベント ID に **`1644`** を指定すると、[画面69-10](#ch69-screen-verify-56-08)のように高負荷検索の詳細を確認できます。

<a id="ch69-screen-verify-56-08" name="ch69-screen-verify-56-08"></a>

![画面69-10 イベントビューアーで見た Directory Service ログのイベント 1644](../images/captures/VERIFY-66-08.png)

**画面69-10**　イベントビューアーで見た Directory Service ログのイベント 1644

[画面69-10](#ch69-screen-verify-56-08)に記録されたイベント `1644` の主な項目は次の表のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 / ソース | `Directory Service` / `ActiveDirectory_DomainService` | AD DS のディレクトリ運用ログ |
| イベント ID / タスク | **`1644`** / `Field Engineering`（`Information`） | しきい値を超えた LDAP 検索の診断記録 |
| `Client` | `[::1]:61590`（別端末からならクライアント IP:ポート） | 検索を送ってきた接続元ホスト |
| `Starting node` / `Search scope` | `DC=ad,DC=example,DC=com` / `subtree` | 検索のベース DN と探索範囲 |
| `Filter` | `(description=*OnOffTest1644On*)` | DC が実際に評価した LDAP フィルター（先頭ワイルドカード＋インデックスのない属性） |
| `Attribute selection` | `name,objectClass,objectGUID` | クライアントが要求した取得属性 |
| `Visited entries` / `Returned entries` / `Used indexes`（詳細下部） | 調べた件数・返した件数・使用インデックス・所要時間 | 返した件数が 0〜1件でも調べた件数とページ参照が大きければ走査負荷の原因と特定できる |

`15 Field Engineering` のオフ／オンによる実機での動作差をまとめると、次のようになります。

| `15 Field Engineering` の設定 | インデックスのない中間一致検索 `(description=*...*)` の実行結果 | `Directory Service` ログのイベント `1644` |
| --- | --- | --- |
| **オフ（既定値 `0`）** | 検索自体は通常どおり実行される | **0件**（記録されない） |
| **オン（`5`＋しきい値設定）** | 同じ検索を実行した直後に診断イベントを出力 | **`1644` が即座に記録**（[画面69-10](#ch69-screen-verify-56-08)）され、接続元・フィルター・調べた件数・使用インデックスを特定できる |
| **元に戻した後（`0`＋しきい値削除）** | 通常運用へ復帰 | 新たな `1644` の出力は即座に止まる（DC 再起動不要） |

大量の `1644` を集計して調べた件数の上位の検索を一覧化したい場合は、補助として次のコマンドを使えます。

```powershell
# 記録済みのイベント 1644 から調べたエントリ数の多い検索を集計する例
Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 1644 } -MaxEvents 500 -ErrorAction SilentlyContinue |
    ForEach-Object {
        $xml = [xml]$_.ToXml()
        $d = $xml.Event.EventData.Data
        [PSCustomObject]@{
            TimeCreated    = $_.TimeCreated
            Client         = $d[4]
            StartingNode   = $d[0]
            Filter         = $d[1]
            VisitedEntries = [int]($d[2])
            Returned       = [int]($d[3])
            UsedIndex      = $d[8]
        }
    } |
    Sort-Object VisitedEntries -Descending |
    Select-Object -First 20 |
    Format-Table TimeCreated, Client, VisitedEntries, Returned, UsedIndex, Filter -Wrap
```

イベント `1644` を使って、属性インデックス（`searchFlags` の `0x1`：`fATTINDEX`）と曖昧な名前解決（`0x4`：`fANR`）の有無が走査件数・使用インデックス・`(anr=...)` の一致結果に与える実測差も確認できます。隔離フォレスト（`bench.example.test`）に、2,000ユーザーの試験 OU（`OU=IdxTest`）を作成します。`employeeType` の `searchFlags` は既定で `16`（`0x10`：オブジェクトのコピー時に値を写す `fCOPY`）で、`fATTINDEX` も `fANR` も無効です。次の3段階で、`(employeeType=ENG-1500)` と `(anr=ENG-1500)` のイベント `1644` を比べます。`[1]` は変更前、`[2]` は `fATTINDEX`（`0x1`）と `fANR`（`0x4`）を足して `schemaUpdateNow = 1` を実行した直後、`[3]` は `Restart-Service NTDS` の後です。

> [!WARNING]
> スキーマの名前付けコンテキスト（NC）の `searchFlags` 変更はフォレスト全体へ複製され、各 DC でバックグラウンドでインデックスが構築されます。また、`Restart-Service NTDS` は対象 DC の AD DS を一時停止させます。本番環境では実行せず、Schema Admins 権限で使い捨ての隔離フォレストに限って検証してください。

次のコードは確認コマンドの例です。`[0]` で試験 OU とユーザー、診断レベルとしきい値を準備し、`[4]` で `searchFlags`・診断レベル・しきい値を元の値へ戻して試験 OU を削除します。

```powershell
# 隔離フォレスト（bench.example.test）のスキーママスター上で、Schema Admins と Domain Admins の権限で実行する
$sch    = (Get-ADRootDSE).schemaNamingContext
$attrDn = "CN=Employee-Type,$sch"
$diag   = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics'
$parm   = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters'
$names  = 'Expensive Search Results Threshold', 'Inefficient Search Results Threshold', 'Search Time Threshold (msecs)'

# [0] 準備：試験 OU に 2,000 ユーザー（idx0001〜idx2000、employeeType は ENG-0001〜ENG-2000）を作る
$ou = New-ADOrganizationalUnit -Name 'IdxTest' -Path (Get-ADDomain).DistinguishedName -ProtectedFromAccidentalDeletion $false -PassThru
1..2000 | ForEach-Object {
    $n = '{0:D4}' -f $_
    New-ADUser -Name "idx$n" -SamAccountName "idx$n" -Path $ou.DistinguishedName -OtherAttributes @{ employeeType = "ENG-$n" }
}
#     元の値を控えてから、15 Field Engineering を 5、3つのしきい値を 1 にする
$origSearchFlags = (Get-ADObject $attrDn -Properties searchFlags).searchFlags
$origFieldEng    = (Get-ItemProperty $diag -Name '15 Field Engineering' -ErrorAction SilentlyContinue).'15 Field Engineering'
$origThresholds  = @{}
foreach ($name in $names) { $origThresholds[$name] = (Get-ItemProperty $parm -Name $name -ErrorAction SilentlyContinue).$name }
Set-ItemProperty $diag -Name '15 Field Engineering' -Type DWord -Value 5
foreach ($name in $names) { Set-ItemProperty $parm -Name $name -Type DWord -Value 1 }

# [1] 変更前：searchFlags は既定の 16（0x10。fATTINDEX なし、fANR なし）
$origSearchFlags
Get-ADObject -LDAPFilter '(employeeType=ENG-1500)' | Select-Object Name
Get-ADObject -LDAPFilter '(anr=ENG-1500)' | Select-Object Name
Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 1644 } -MaxEvents 3 | Format-List TimeCreated, Message

# [2] 元の値に fATTINDEX（0x1）と fANR（0x4）を足し（既定の 16 なら 21）、schemaUpdateNow = 1 で即時反映する
Set-ADObject -Identity $attrDn -Replace @{ searchFlags = ($origSearchFlags -bor 5) }
$root = [ADSI]'LDAP://RootDSE'; $root.Put('schemaUpdateNow', 1); $root.SetInfo()
# インデックス構築完了（イベント 1137）後に再検索する
Get-ADObject -LDAPFilter '(employeeType=ENG-1500)' | Select-Object Name
Get-ADObject -LDAPFilter '(anr=ENG-1500)' | Select-Object Name
Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 1644 } -MaxEvents 3 | Format-List TimeCreated, Message

# [3] NTDS サービスを再起動して ANR 属性集合を再読み込みした後に再検索する
Restart-Service NTDS -Force
Get-ADObject -LDAPFilter '(employeeType=ENG-1500)' | Select-Object Name
Get-ADObject -LDAPFilter '(anr=ENG-1500)' | Select-Object Name
Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 1644 } -MaxEvents 3 | Format-List TimeCreated, Message

# [4] 後片付け：searchFlags を元の値へ戻してスキーマキャッシュを更新し、NTDS を再起動する
Set-ADObject -Identity $attrDn -Replace @{ searchFlags = $origSearchFlags }
$root = [ADSI]'LDAP://RootDSE'; $root.Put('schemaUpdateNow', 1); $root.SetInfo()
Restart-Service NTDS -Force
#     診断レベルとしきい値を元の値へ戻し（未設定だったしきい値は削除する）、試験 OU をユーザーごと削除する
Set-ItemProperty $diag -Name '15 Field Engineering' -Type DWord -Value $(if ($null -ne $origFieldEng) { [int]$origFieldEng } else { 0 })
foreach ($name in $names) {
    if ($null -ne $origThresholds[$name]) { Set-ItemProperty $parm -Name $name -Type DWord -Value $origThresholds[$name] }
    else { Remove-ItemProperty $parm -Name $name -ErrorAction SilentlyContinue }
}
Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false
```

<a id="ch69-screen-verify-66-13" name="ch69-screen-verify-66-13"></a>

![画面69-11 employeeType の searchFlags 変更（16 から 5）・schemaUpdateNow・NTDS 再起動前後におけるイベント 1644 と ANR 検索結果の比較](../images/captures/VERIFY-66-13.png)

**画面69-11**　employeeType の searchFlags 変更（16 から 5）・schemaUpdateNow・NTDS 再起動前後におけるイベント 1644 と ANR 検索結果の比較

[画面69-11](#ch69-screen-verify-66-13)の `[1]`（変更前：`searchFlags = 16`）では、`(employeeType=ENG-1500)` は 1件（`idx1500`）を返しますが、`employeeType` にインデックスがないため、イベント `1644` には `Used indexes: DNT_index:1417:N;` と記録され、`Visited entries: 6064` 件を調べて `Search time (ms): 31` かかっています。また、`fANR`（`0x4`）がないため `(anr=ENG-1500)` は `0 match(es)` です。

`[2]` の[画面69-11](#ch69-screen-verify-66-13)は、`searchFlags` を `5` に置き換えた状態の結果です。`5` への置き換えでは既定で立っている `0x10`（`fCOPY`）が消えるため、コード例では元の値に `0x1` と `0x4` を足した値（既定の `16` なら `21`）にしています。インデックスと ANR の動作に関わるのは `0x1` と `0x4` のビットです。

`[2]` で `fATTINDEX`（`0x1`）と `fANR`（`0x4`）を立てて `schemaUpdateNow = 1` を実行すると、インデックス構築（イベント `1137`）の直後に `(employeeType=ENG-1500)` のイベント `1644` は `Used indexes: idx_employeeType:1:N;` へ切り替わり、`Visited entries: 1`・`Search time (ms): 0` まで減ります。一方で、`(anr=ENG-1500)` はこの時点ではまだ `0 match(es)` のままです。`schemaUpdateNow` は属性インデックスを即時構築するものの、DC 内部の ANR 対象属性集合を再構築しないためです。`[3]` で `Restart-Service NTDS` を実行して ANR 属性集合を再読み込みすると、`(anr=ENG-1500)` も `1 match(es) idx1500` を返すようになり、イベント `1644` でも `Visited entries: 1`・`Search time (ms): 0`、`Used indexes` の中に `idx_employeeType:1:N;` が含まれていることが確認できます。

| 段階 | `employeeType` の `searchFlags` | `(employeeType=ENG-1500)` のイベント `1644` | `(anr=ENG-1500)` の検索結果 |
| --- | --- | --- | --- |
| `[1]` 変更前（Index OFF） | `16`（`fATTINDEX`・`fANR` なし） | `Visited entries: 6064`、`Search time (ms): 31`、`Used indexes: DNT_index:1417:N;` | `0 match(es)` |
| `[2]` `fATTINDEX`・`fANR` を立てる＋`schemaUpdateNow` | 画面は `5`（`fATTINDEX \| fANR`）、コード例は元の値に足した `21` | `Visited entries: 1`、`Search time (ms): 0`、`Used indexes: idx_employeeType:1:N;` | `0 match(es)`（ANR 集合は未再読み込み） |
| `[3]` `Restart-Service NTDS` 後 | `[2]` と同じ値（ANR 集合を再読み込み済み） | `Visited entries: 1`、`Search time (ms): 0`、`Used indexes: idx_employeeType:1:N;` | `1 match(es) idx1500`（`Visited entries: 1`、`idx_employeeType:1:N;` を使用） |

オブジェクト件数（1万件・10万件など）や検索条件（前方一致・中間一致・インデックス有無）を変えたときの応答時間と CPU・I/O の定量比較は、[付録B 4.1節 実験 B-1：インデックス有無・オブジェクト数・検索条件](appendix-b-performance-benchmarks.md#appB-results-b1)で示しています。

<a id="ch69-summary" name="ch69-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 1件しか返さない LDAP 検索や管理制限（`MaxPageSize`）の範囲内の検索でも DC の応答全体を遅くし得るのはなぜか | `MaxPageSize` は返した件数しか制限せず、インデックスが使われない条件では何万件もの走査が `lsass.exe` の ATQ スレッドと ESE キャッシュを占有して他のログオン要求まで待たせるためです。 | [2.1節](#ch69-lsass-atq)、[2.3節](#ch69-ldap-search-cost) |
| DC の CPU 使用率が低いのに応答全体が遅いとき、ストレージと Netlogon のどちらの待ちかをどう見分けるか | ESE の `Database Cache % Hit` 低下と `I/O Database Reads/sec` 増加があればディスク読み取り待ちであり、`Netlogon\Semaphore Waiters` や `Semaphore Timeouts` の増加があれば NTLM パススルー認証の同時処理の上限による待ちです。 | [2.2節](#ch69-ese-cache-io)、[2.4節](#ch69-authentication-load) |
| どのクライアントのどの検索が DC の負荷になっているかを、返した件数だけでは判断せず特定するには何を見るか | `15 Field Engineering` を一時的に `5` にして記録するイベント 1644（調べた件数・返した件数・使用インデックス）と、`Active Directory Diagnostics` レポートの `Search`／`Network` と突き合わせます。 | [3.2節](#ch69-ldap-event-1644)、[3.3節](#ch69-ad-diagnostics-report)、[4.2節](#ch69-observe-ad-diagnostics-report)、[4.6節](#ch69-observe-field-engineering-1644) |
| インデックス付きの軽い検索でも LDAPS（636）で応答時間が伸びたり `lsass.exe` の負荷が高くなったりするのはどのような実装のときか | アプリケーションが要求のたびに新しい TCP/TLS 接続を張って切断を繰り返し、公開鍵計算と証明書検証を伴う TLS ハンドシェイクが毎回発生しているときです。接続の再利用または Kerberos SASL 暗号化で抑えます（DC 側の CPU・スループット実測は[付録B 4.3節](appendix-b-performance-benchmarks.md#appB-results-b3)）。 | [2.5節](#ch69-ldaps-connection-reuse)、[4.4節](#ch69-observe-ldaps-connection-reuse) |
| 検索や認証以外にクライアントのログオン遅延や DC 間の負荷を引き起こす要因と、平常時の備えは何か | 重い WMI フィルター、所属グループ過多によるトークン肥大、大きな非リンク属性の頻繁な複製が代表例です。ほかに、広すぎる監査 SACL も Security ログの書き込みで DC の負荷になります。平常時の CPU・ATQ・ESE キャッシュ・ディスク・複製・Netlogon の基準値を記録しておくと日次・月次の点検や異常切り分けに使えます。 | [2.6節](#ch69-background-load)、[2.7節](#ch69-capacity-baseline)、[4.5節](#ch69-observe-fast-wmi-query-timing) |
| Windows Server 2025 の 32KB ページ機能を有効化すると、インデックスのない LDAP 検索も速くなるか | 走査件数を減らす機能ではありません。32KB ページはレコード容量と多値属性の上限を広げる機能であり、走査件数は、フィルターの見直しと `searchFlags` のインデックス設計で減らします。一方、64 を超える論理プロセッサのマルチコア環境では全プロセッサ グループの CPU を利用できるようになりました。 | [2.3.1節](#ch69-ldap-search-cost-ecf5fc3)、[3.1節](#ch69-server2025-performance) |

<a id="ch69-related" name="ch69-related"></a>

**関係する章**

前提となる LDAP 検索の評価順序と管理制限・イベント 1644 の画面は[第17章](17-directory-search.md#ch17-overview)（[3.2節](17-directory-search.md#ch17-search-plans)・[3.3節](17-directory-search.md#ch17-query-limits)・[4.13.2節](17-directory-search.md#ch17-diagnosis-a0398b7)）を参照してください。データストアと ESE の構造は[第3章](03-data-store.md#ch03-overview)（[2.1節](03-data-store.md#ch03-store-layers)）、32KB ページは[第4章](04-database-32k-pages.md#ch04-overview)（[2.1節](04-database-32k-pages.md#ch04-page-size-and-feature)）にあります。リンク値複製は[第11章](11-replication-model.md#ch11-overview)（[3.4節](11-replication-model.md#ch11-d-lvr)）、LDAPS と Kerberos SASL の保護は[第18章](18-ldap-security.md#ch18-overview)（[2.3節](18-ldap-security.md#ch18-protection-layers)）にあります。認証と運用ログでは、Kerberos チケットの再利用が[第31章](31-kerberos.md#ch31-overview)（[2.4節](31-kerberos.md#ch31-tgs-exchange)）、NTLM パススルー認証が[第32章](32-ntlm-authentication.md#ch32-overview)（[2.3節](32-ntlm-authentication.md#ch32-pass-through)）、WMI フィルターが[第42章](42-core-group-policy.md#ch42-overview)（[2.3節](42-core-group-policy.md#ch42-security-wmi-filtering)）、イベント 1644 と診断レベルの辞書が[第71章](71-ad-operational-event-logs.md#ch71-overview)（[3.2節](71-ad-operational-event-logs.md#ch71-diag-items)・[3.3節](71-ad-operational-event-logs.md#ch71-1644-thresholds)）にまとまっています。

次の[第70章](70-troubleshooting-diagnostics.md#ch70-overview)は、名前解決・認証・複製・グループポリシーにまたがる障害について、症状から原因の層と確認手順を切り分ける方法を扱います。

<a id="ch69-references" name="ch69-references"></a>

## 参考資料

- [1] <a id="ch69-ref-1" name="ch69-ref-1"></a>Microsoft Learn、Performance tuning guidelines for Windows Server - Active Directory Server Role。https://learn.microsoft.com/en-us/windows-server/administration/performance-tuning/role/active-directory-server/
- [2] <a id="ch69-ref-2" name="ch69-ref-2"></a>Microsoft Learn、Capacity planning for Active Directory Domain Services。https://learn.microsoft.com/en-us/windows-server/administration/performance-tuning/role/active-directory-server/capacity-planning-for-active-directory-domain-services
- [3] <a id="ch69-ref-3" name="ch69-ref-3"></a>Microsoft Learn、What's new in Windows Server 2025（Active Directory Domain Services）。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025#active-directory-domain-services
- [4] <a id="ch69-ref-4" name="ch69-ref-4"></a>Microsoft Learn、View and set Lightweight Directory Access Protocol (LDAP) policy by using Ntdsutil（MaxPoolThreads, MaxPageSize, MaxTempTableSize）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/view-set-ldap-policy-using-ntdsutil
- [5] <a id="ch69-ref-5" name="ch69-ref-5"></a>Microsoft Learn、Troubleshoot replication error 8461（Active Directory Diagnostics Data Collector Set）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/adrepl-troubleshoot-replication-error-8461
- [6] <a id="ch69-ref-6" name="ch69-ref-6"></a>Microsoft Open Specifications、[MS-ADTS]: Search Flags（`fATTINDEX`, `fPDNTATTINDEX`, `fANR`, `fTUPLEINDEX`）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/7c1cdf82-1ecc-4834-827e-d26ff95fb207
- [7] <a id="ch69-ref-7" name="ch69-ref-7"></a>Microsoft Learn、Creating Efficient Queries。https://learn.microsoft.com/en-us/windows/win32/ad/creating-efficient-queries
- [8] <a id="ch69-ref-8" name="ch69-ref-8"></a>Microsoft Tech Community、How to find expensive, inefficient and long running LDAP queries in Active Directory。https://techcommunity.microsoft.com/blog/coreinfrastructureandsecurityblog/how-to-find-expensive-inefficient-and-long-running-ldap-queries-in-active-direct/257859
- [9] <a id="ch69-ref-9" name="ch69-ref-9"></a>Microsoft Learn、How to do performance tuning for NTLM authentication by using the MaxConcurrentApi setting。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/performance-tuning-ntlm-authentication-maxconcurrentapi
- [10] <a id="ch69-ref-10" name="ch69-ref-10"></a>Microsoft Learn、Event ID 1035 when Win32_Product WMI class is queried in Group Policy WMI filters。https://learn.microsoft.com/en-us/troubleshoot/windows-server/admin-development/windows-installer-reconfigured-all-applications
- [11] <a id="ch69-ref-11" name="ch69-ref-11"></a>Microsoft Learn、Database 32k pages for Active Directory on Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/32k-pages-optional-feature
- [12] <a id="ch69-ref-12" name="ch69-ref-12"></a>How to troubleshoot high Lsass.exe CPU utilization on Active Directory Domain Controllers。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/troubleshoot-high-lsass.exe-cpu-utilization
- [13] <a id="ch69-ref-13" name="ch69-ref-13"></a>LDAP considerations in ADDS performance tuning。https://learn.microsoft.com/en-us/windows-server/administration/performance-tuning/role/active-directory-server/ldap-considerations
- [14] <a id="ch69-ref-14" name="ch69-ref-14"></a>Use Event1644Reader.ps1 to analyze LDAP query performance in Windows Server。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/event1644reader-analyze-ldap-query-performance
- [15] <a id="ch69-ref-15" name="ch69-ref-15"></a>Directory Services component updates（1644 Event improvements）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/component-updates/directory-services-component-updates
- [16] <a id="ch69-ref-16" name="ch69-ref-16"></a>Search Filter Syntax。https://learn.microsoft.com/en-us/windows/win32/adsi/search-filter-syntax
- [17] <a id="ch69-ref-17" name="ch69-ref-17"></a>Token-Groups attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-tokengroups
- [18] <a id="ch69-ref-18" name="ch69-ref-18"></a>How Tuple Indexing Works。https://learn.microsoft.com/en-us/windows/win32/ad/how-tuple-indexing-works
- [19] <a id="ch69-ref-19" name="ch69-ref-19"></a>Search-Flags attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-searchflags
- [20] <a id="ch69-ref-20" name="ch69-ref-20"></a>How to configure Active Directory and LDS diagnostic event logging。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/configure-ad-and-lds-event-logging
- [21] <a id="ch69-ref-21" name="ch69-ref-21"></a>Memory usage considerations for AD DS performance tuning。https://learn.microsoft.com/en-us/windows-server/administration/performance-tuning/role/active-directory-server/memory-usage-considerations
- [22] <a id="ch69-ref-22" name="ch69-ref-22"></a>Microsoft Learn、LDAP Signing Overview for Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-signing
- [23] <a id="ch69-ref-23" name="ch69-ref-23"></a>Microsoft Learn、How LDAP server cookies are handled。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/how-ldap-server-cookies-are-handled
- [24] <a id="ch69-ref-24" name="ch69-ref-24"></a>Microsoft Learn、Microsoft Defender Antivirus exclusions on Windows Server。https://learn.microsoft.com/en-us/defender-endpoint/microsoft-defender-antivirus-exclusions-windows-server
- [25] <a id="ch69-ref-25" name="ch69-ref-25"></a>Microsoft Learn、Active Directory LDAP client performance counters。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/ldap-client-performance-counters
- [26] <a id="ch69-ref-26" name="ch69-ref-26"></a>Microsoft Learn、Enable SAM client logging and diagnostics。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/enable-sam-client-logging-diagnostics
- [27] <a id="ch69-ref-27" name="ch69-ref-27"></a>Microsoft Learn、How to turn on debug logging of the LDAP client (Wldap32.dll)。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/turn-on-debug-logging-ldap-client
- [28] <a id="ch69-ref-28" name="ch69-ref-28"></a>Microsoft、August 8, 2023—KB5029250 (OS Build 20348.1906)。https://support.microsoft.com/topic/august-8-2023-kb5029250-os-build-20348-1906-2db4a1ac-8e18-443e-b4d6-ee17435cf94c
- [29] <a id="ch69-ref-29" name="ch69-ref-29"></a>Microsoft Learn、about_ActiveDirectory_Filter。https://learn.microsoft.com/en-us/powershell/module/activedirectory/about/about_activedirectory_filter

[前の章：第68章](68-routine-operations.md)｜[目次](../README.md#章一覧)｜[次の章：第70章](70-troubleshooting-diagnostics.md)
