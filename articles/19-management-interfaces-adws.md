# Active Directory 管理インターフェイスと Active Directory Web Services の仕組み

[前の章：第18章](18-ldap-security.md)｜[目次](../README.md#章一覧)｜[次の章：第20章](20-service-publication-spn.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と、Windows Server 2016・2019・2022・2025 および Windows クライアント上の管理ツールです。Active Directory Lightweight Directory Services（AD LDS）に対する Active Directory Web Services（ADWS）の仲介も扱います[[1]](#ch19-ref-1)[[2]](#ch19-ref-2)[[3]](#ch19-ref-3)。

<a id="ch19-key-points" name="ch19-key-points"></a>

**この章のキーポイント**

- PowerShell の `ActiveDirectory` モジュールと Active Directory 管理センター（ADAC）は [ADWS](../GLOSSARY.md#term-adws)（TCP 9389、暗号化）を経由して管理要求を送ります。ADWS が停止しているか TCP 9389 が遮断されていると、PowerShell コマンドレットと ADAC が失敗します。[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）やリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）を使う管理ツールは、同じ [DC](../GLOSSARY.md#term-dc) に対して正常に動きます。
- ADWS は Windows Communication Foundation（WCF）の `net.tcp` 通信と Negotiate 認証で受けた要求を、ドメインコントローラー（DC）ローカルのループバック LDAP や管理 API へ変換します。このとき呼び出し元のトークンを偽装するため、アクセス判定は呼び出し元の管理者に対して行われ、セキュリティ監査ログにも管理者のアカウントが記録されます。
- ADWS 経由の検索やグループ展開には、`Microsoft.ActiveDirectory.WebServices.exe.config` の上限と DC の `Default Query Policy`（`lDAPAdminLimits`）という二層の制限が掛かります。どちらの上限に達したかでエラー内容と対処先が分かれます。
- 複数 DC 環境の自動化スクリプトで `-Server` を固定せずに書き込みと読み取りを続けると、複製前に別の DC へ問い合わせて未検出エラーが起きます。さらに、`-Filter *` と `Where-Object` の組み合わせは全件転送による高負荷を招くため、サーバー側で絞り込む `-Filter` または `-LDAPFilter` を選びます。

**目次**

- [1. 概要：管理インターフェイスと ADWS とは何か、自己ホスト型 ADWS と従来経路の併存のメリット](#ch19-overview)
  - [1.1 管理インターフェイスと ADWS とは何か](#ch19-overview-paths)
  - [1.2 自己ホスト型の ADWS を従来の管理経路と併存させるメリット](#ch19-overview-divergence)
  - [1.3 全体像](#ch19-overview-adws-role)
- [2. 基本：管理インターフェイスと ADWS を成り立たせる仕組み](#ch19-basics)
  - [2.1 管理経路の分担と ADWS のローカル変換](#ch19-adws-architecture)
  - [2.2 PowerShell ActiveDirectory モジュールの動作とフィルター変換](#ch19-ps-module)
  - [2.3 ADSI・System.DirectoryServices.Protocols・一括入出力 CLI の比較](#ch19-api-comparison)
  - [2.4 運用スクリプトで性能と整合性を保つ設計](#ch19-ops-design)
  - [2.5 状態の確認に使う値とコマンド](#ch19-observations)
- [3. 詳細：ADWS プロトコル群と構成上限・LDAP ポリシーとの相互作用](#ch19-details)
  - [3.1 TCP 9389 上のプロトコルスタック（Open Specifications）](#ch19-protocol-stack)
  - [3.2 ADWS 構成ファイルの上限と Default Query Policy の相互作用](#ch19-limits-interaction)
  - [3.3 偽装による権限評価と監査ログ・ADWS イベントログ](#ch19-security-auditing)
  - [3.4 OS バージョン・PowerShell のバージョンによる違いと互換性](#ch19-version-diff)
  - [3.5 設定値・既定値・上限の一覧](#ch19-values)
- [4. 実機で確かめる：ADWS と LDAP の接続確立と切り分け](#ch19-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch19-ho-tools)
  - [4.2 ADSI による LDAP 389 直接接続（RootDSE）を確認する](#ch19-observe-adsi-rootdse)
  - [4.3 メンバーサーバーから DC への TCP 9389 確立セッションを確認する](#ch19-observe-tcp-9389)
  - [4.4 TCP 9389 遮断時のツール別挙動比較と切り分け手順](#ch19-observe-on-off-diagnosis)
- [まとめ](#ch19-summary)
- [参考資料](#ch19-references)

<a id="ch19-overview" name="ch19-overview"></a>

## 1. 概要：管理インターフェイスと ADWS とは何か、自己ホスト型 ADWS と従来経路の併存のメリット

<a id="ch19-overview-paths" name="ch19-overview-paths"></a>

### 1.1 管理インターフェイスと ADWS とは何か

実際の Active Directory 運用では、管理ツールやスクリプトがすべて直接 LDAP へ接続するわけではありません。ADWS、LDAP、RPC という 3つの通信経路を使い分けて、DC のディレクトリ本体へ到達します[[1]](#ch19-ref-1)[[2]](#ch19-ref-2)。

この 3つの通信経路の特徴を次の表にまとめます[[1]](#ch19-ref-1)[[2]](#ch19-ref-2)。

| 通信経路 | 主なポート | 代表的なツール・API | 特徴 |
| --- | --- | --- | --- |
| ADWS（WCF `net.tcp`） | TCP 9389 | PowerShell `ActiveDirectory` モジュール、ADAC（`dsac.exe`） | 検索・パスワード操作・[Flexible Single Master Operations](../GLOSSARY.md#term-fsmo)（FSMO）移動などを単一ポートで受け、DC ローカルの LDAP や管理 API へ変換する |
| LDAP / [LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS） / [グローバルカタログ](../GLOSSARY.md#term-gc)（GC） | TCP 389・636・3268・3269 | Active Directory ユーザーとコンピューター（ADUC）、Active Directory Service Interfaces（ADSI）、`ldp.exe`、`System.DirectoryServices.Protocols`、`ldifde` / `csvde` | ADWS を通さずにディレクトリへ直接接続する |
| RPC | TCP 135＋動的ポート、TCP 445 | `net user`、`repadmin`、`dcdiag`、`nltest` | [Security Account Manager](../GLOSSARY.md#term-sam) Remote Protocol（SAMR）、[Local Security Authority](../GLOSSARY.md#term-lsa) Remote Protocol（LSARPC）、Directory Replication Service Remote Protocol（DRSUAPI）などで管理・診断する（[第8章 2.6節](08-rpc.md#ch08-ad-interfaces)） |

ADWS は TCP 9389 上で要求を中継して DC ローカルへ変換しますが、背後のクエリポリシーや複製遅延まで解消する仕組みではありません[[1]](#ch19-ref-1)[[5]](#ch19-ref-5)[[8]](#ch19-ref-8)。

| 保証すること | 保証しないこと |
| --- | --- |
| TCP 9389 上で Negotiate 認証と通信暗号化を完結させ、呼び出し元のトークンを偽装して DC ローカルで操作を実行すること | ADWS を経由することで DC の `Default Query Policy`（`lDAPAdminLimits`）やオブジェクトの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）を回避できること |
| 単一の TCP 9389 エンドポイントから、同一ホスト上の [AD DS](../GLOSSARY.md#term-ad-ds) と構成済み [AD LDS](../GLOSSARY.md#term-ad-lds) の双方へ仲介できること | ADWS 自体がディレクトリデータベースの写しを保持し、背後の AD DS 停止中に応答し続けること |
| 複数操作（検索・アカウント管理・トポロジー管理）を標準化された Web サービス要求として扱うこと | `-Server` を固定しない複数コマンドレット実行で、DC 間の複製遅延による未検出を防ぐこと |

ディレクトリ本体（New Technology Directory Services（NTDS））と ADWS が別プロセス・別ポートで動いているため、TCP 9389 の遮断や ADWS の停止時にはツールごとに成否が分かれます。[図19-1](#figure-19-management-interfaces-adws-02)に、その分岐を示します[[1]](#ch19-ref-1)[[2]](#ch19-ref-2)。

<a id="figure-19-management-interfaces-adws-02" name="figure-19-management-interfaces-adws-02"></a>

![図19-1 ADWS 停止・TCP 9389遮断時に失敗するツールと成功するツール](../images/19-management-interfaces-adws-02.png)

**図19-1**　ADWS 停止・TCP 9389遮断時に失敗するツールと成功するツール

[図19-1](#figure-19-management-interfaces-adws-02)のとおり、DC 上の `ADWS` サービスが停止している場合や、管理ネットワークと DC の間のファイアウォールで TCP 9389 が閉じている場合、`Get-ADUser` や `Get-ADDomain` は `ADServerDownException` を返して失敗します。ADAC も同じ経路に依存するため使えなくなりますが、同じ DC の LDAP（TCP 389・636）や RPC は稼働したままなので、ADUC、`ldp.exe`、`[ADSI]`、`repadmin`、`nltest` は正常に応答を得られます。逆に、外部からの LDAPS 接続が証明書不備などで拒否されていても、ADWS は TCP 9389 上で Negotiate 認証と暗号化を完結させてループバック接続するため、PowerShell コマンドレットは接続できる場合があります。

管理インターフェイスと ADWS の仕組みは、次の作業で必要になります。

- 運用：ADUC や `ldp.exe` は動くのに `Get-ADUser` や ADAC だけが失敗する障害を切り分ける、検索タイムアウトや 5,000件超のグループ展開エラーの原因層を特定する
- セキュリティ：管理セグメントと DC 間のファイアウォールで TCP 9389 の許可範囲を設計する、ADWS 経由の操作が監査ログへどのアカウントで記録されるかを確かめる
- 自動化と移行：PowerShell スクリプトの負荷と複製整合性を保ち、リモートサーバー管理ツール（RSAT）未導入環境や高スループット連携に適した API を選ぶ

<a id="ch19-overview-divergence" name="ch19-overview-divergence"></a>

### 1.2 自己ホスト型の ADWS を従来の管理経路と併存させるメリット

Windows Server 2008 R2 以降で提供される ADWS と従来の LDAP・RPC 経路の併存構成は、次の要件を満たします[[1]](#ch19-ref-1)[[3]](#ch19-ref-3)[[5]](#ch19-ref-5)。

- オブジェクト検索（LDAP）、パスワード操作やグループ展開（SAMR）、FSMO 移動（LDAP のルート DSE 操作属性や管理 API）といった多様な管理操作を、クライアント側から単一の標準化されたエンドポイントで扱えること
- 各 DC へ Internet Information Services（IIS）を追加したり、ADWS 専用の TLS 証明書を個別に配布・更新したりせずに、既定で相互認証と通信暗号化を成立させること
- AD DS だけでなく同一ホスト上の AD LDS インスタンスも同じ仕組みで管理でき、かつ既存の LDAP・RPC ツールとの互換性を壊さないこと

ほかの方式では、次の制約が生じます。

- すべての管理操作をクライアントからの直接 LDAP と RPC 呼び出しに任せる方式：操作ごとに TCP 389・636・135・動的ポート・445 を使い分ける必要があり、PowerShell や ADAC のように操作を統一できず、ファイアウォールの設計も複雑になります[[1]](#ch19-ref-1)[[2]](#ch19-ref-2)。
- HTTP / HTTPS 上の IIS で管理 Web サービスをホストする方式：すべての DC に Web サーバー役割と個別証明書の運用負担が生じ、攻撃対象面も広がります[[1]](#ch19-ref-1)。

ADWS は IIS を使わない自己ホスト型の WCF サービスです。`net.tcp`（TCP 9389）と Negotiate 認証で暗号化通信を確立し、DC ローカルの LDAP・SAMR・[Netlogon](../GLOSSARY.md#term-netlogon)・DRS へ変換します[[1]](#ch19-ref-1)[[5]](#ch19-ref-5)[[7]](#ch19-ref-7)。例外として、RSAT を導入できない環境、ADWS が停止した緊急時、または仮想リストビュー（VLV）・DirSync のような低レベル LDAP 拡張制御が必要な場面では、ADSI・`System.DirectoryServices.Protocols`・`ldifde` などの直接 LDAP 経路を使います[[10]](#ch19-ref-10)[[11]](#ch19-ref-11)。

この仲介構造と3経路の併存では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 管理経路の分担と ADWS のローカル変換 | ツールごとの依存ポートと、ADWS が DC 内部で行う偽装・変換が分かること | 3経路（ADWS・LDAP・RPC）の対比、自己ホスト型 WCF とローカル LDAP 接続プール・管理 API 変換 |
| PowerShell の DC 検出とサーバー側絞り込み | ADWS 対応 DC の自動検出と、全件取得を避けるフィルター変換を正しく使う | `DS_WEB_SERVICE_REQUIRED` による DC 検出、`AD:` ドライブ、`-Filter` / `-LDAPFilter` と `Where-Object` の使い分け |
| ADWS 非依存・高スループット要件への対応 | RSAT なし環境、ADWS 障害時、拡張制御や一括投入に合うインターフェイスを選ぶ | ADSI、`System.DirectoryServices.Protocols`、`ldifde` / `csvde` の選定基準 |
| 負荷抑制と複数 DC での整合性確保 | 過大な属性取得やページング負荷、書き込み直後の複製遅延エラーを防ぐ | 必要属性のみの `-Properties` 指定、`-ResultPageSize` / `-ResultSetSize`、完全修飾ドメイン名（FQDN）による `-Server` 固定 |

<a id="ch19-overview-adws-role" name="ch19-overview-adws-role"></a>

### 1.3 全体像

管理端末側の各ツールから、ADWS・LDAP・RPC の 3つの通信スタックを経て DC のデータベース（[`ntds.dit`](../GLOSSARY.md#term-ntds-dit)）や [Local Security Authority Subsystem Service](../GLOSSARY.md#term-lsass)（LSASS）へ到達する全体像を[図19-2](#figure-19-management-interfaces-adws-01)に示します[[1]](#ch19-ref-1)[[2]](#ch19-ref-2)。

<a id="figure-19-management-interfaces-adws-01" name="figure-19-management-interfaces-adws-01"></a>

![図19-2 管理ツールからディレクトリへ届くまでの通信スタックの全体像](../images/19-management-interfaces-adws-01.png)

**図19-2**　管理ツールからディレクトリへ届くまでの通信スタックの全体像

[図19-2](#figure-19-management-interfaces-adws-01)が示すように、管理端末側のツールは、DC のどの待ち受けポートに接続するかによって3つの通信経路に分かれます。PowerShell `ActiveDirectory` モジュールと ADAC は、TCP 9389 の ADWS へ `net.tcp` 接続します。ADWS は DC 内部でローカル LDAP や管理 API へ変換し、NTDS へ渡します。ADUC・ADSI Edit・`ldp.exe`・ADSI・`System.DirectoryServices.Protocols`・`ldifde` / `csvde` は、LDAP（TCP 389・636・3268・3269）へ直接接続します。`net user`・`repadmin`・`dcdiag`・`nltest` は、TCP 135 と動的ポート、または TCP 445 の RPC で LSASS や NTDS へ到達します[[11]](#ch19-ref-11)[[12]](#ch19-ref-12)。

<a id="ch19-basics" name="ch19-basics"></a>

## 2. 基本：管理インターフェイスと ADWS を成り立たせる仕組み

<a id="ch19-adws-architecture" name="ch19-adws-architecture"></a>

### 2.1 管理経路の分担と ADWS のローカル変換

ADWS は、PowerShell や ADAC からの多様なディレクトリ管理要求を TCP 9389 の単一エンドポイントで受け、DC ローカルの LDAP や管理 API へ変換して仲介する仕組みです[[1]](#ch19-ref-1)[[5]](#ch19-ref-5)。その実体は、各 DC 上で `LocalSystem` 権限の Windows サービスとして自動起動する `C:\Windows\ADWS\Microsoft.ActiveDirectory.WebServices.exe` です[[1]](#ch19-ref-1)。このプロセスは .NET の WCF を用いて TCP ポート 9389 で待ち受け、外部から届く `net.tcp` 通信を終端します。[図19-3](#figure-19-management-interfaces-adws-03)に、クライアント要求が DC 内部で変換される流れを示します。

<a id="figure-19-management-interfaces-adws-03" name="figure-19-management-interfaces-adws-03"></a>

![図19-3 ADWS の内部構成とローカル変換の流れ](../images/19-management-interfaces-adws-03.png)

**図19-3**　ADWS の内部構成とローカル変換の流れ

[図19-3](#figure-19-management-interfaces-adws-03)のとおり、管理端末の PowerShell または ADAC は TCP 9389 へ `net.tcp` 接続を開きます。Negotiate 認証により、[Kerberos](../GLOSSARY.md#term-kerberos)、または条件によっては NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）で相互認証し、通信の署名・暗号化を確立します[[1]](#ch19-ref-1)[[7]](#ch19-ref-7)。ADWS の受信エンドポイントは Simple Object Access Protocol（SOAP）形式の要求を解析し、処理スレッドに呼び出し元の認証済みトークンを偽装させます。

偽装を完了したスレッドは、ADWS 内部のローカル LDAP 接続プール（既定 `MaxPoolConnections = 10`）を使って、同一マシン上の AD DS へループバック LDAP 要求を送ります[[1]](#ch19-ref-1)。さらに、パスワード変更やアカウントのロックアウト解除、FSMO 役割の転送、再帰的なグループメンバーシップ取得は、単一の LDAP 検索だけでは完結しません。ADWS はこうした操作を DC ローカルの LDAP ルート DSE 操作属性の書き込みや、SAMR、Netlogon、DRSUAPI などの管理 API へ変換して実行し、結果を SOAP 応答へ組み立てて返します[[5]](#ch19-ref-5)。

ADWS は IIS を使わない自己ホスト型の WCF サービスです。HTTP や HTTPS ではなく `net.tcp` と Negotiate 認証を採用しているため、各 DC へ Web サーバー役割を追加したり、ADWS 専用の TLS 証明書を個別に配布・更新したりせずに暗号化通信が成立します。ADWS のプロセスが起動すると、同一ホスト上の AD DS だけでなく、構成済みの AD LDS インスタンスも自動的に検出して TCP 9389 配下のエンドポイントとして公開します[[1]](#ch19-ref-1)。

ADWS 自体はディレクトリデータベースの写しを持たず、常に背後の AD DS または AD LDS へリアルタイムに問い合わせる仲介層として振る舞います。

ADAC（`dsac.exe`）は GUI の管理コンソールでありながら、内部では PowerShell の `ActiveDirectory` モジュールを呼び出して ADWS へ要求を送っています。そのため、ADAC 画面下部の「Windows PowerShell History（Windows PowerShell 履歴）」を開くと、GUI 上で実行したユーザー作成、パスワードポリシー設定、ごみ箱からの復元に対応するコマンドレット履歴をそのまま確認でき、自動化スクリプトへの移行に活用できます。

主要な管理ツールと通信スタックの対応を次の表にまとめます。

| 管理ツール・API | 主な通信経路 | 主な使用ポート | ADWS 依存 | 主な用途 |
| --- | --- | --- | --- | --- |
| PowerShell `ActiveDirectory` モジュール | ADWS（WCF `net.tcp`） | TCP 9389 | 必須 | 日常管理、自動化、アカウント・グループ・トポロジー操作 |
| AD 管理センター（ADAC、`dsac.exe`） | ADWS（WCF `net.tcp`） | TCP 9389 | 必須 | ごみ箱、きめ細かいパスワードポリシー、PowerShell 履歴生成 |
| ADUC（`dsa.msc`）・ADSI Edit・`ldp.exe` | LDAP / LDAPS / GC | TCP 389・636・3268・3269 | なし | オブジェクト編集、属性確認、スキーマ・ACL 参照 |
| `[ADSI]` / `[adsisearcher]` / `DirectoryEntry` | ADSI（LDAP / LDAPS） | TCP 389・636・3268・3269 | なし | RSAT 不要の軽量参照・更新 |
| `System.DirectoryServices.Protocols` | LDAP / LDAPS / GC | TCP 389・636・3268・3269 | なし | 高速検索、非同期処理、拡張制御、明示的バインド |
| `ldifde` / `csvde` | LDAP / LDAPS | TCP 389・636 | なし | LDAP Data Interchange Format（LDIF）や CSV による一括入出力 |
| `net user` / `repadmin` / `dcdiag` / `nltest` | RPC（SAMR・DRSUAPI・Netlogon） | TCP 135＋動的・TCP 445 | なし | 複製診断、DC 検出確認、Security Account Manager（SAM）アカウント操作 |

<a id="ch19-observe-adws-service" name="ch19-observe-adws-service"></a>

#### 2.1.1 DC の ADWS サービス稼働状態と TCP 9389 待ち受けの表示

稼働中の DC では、`ADWS` サービスが自動起動かつ実行中となり、同一のプロセスが IPv4 と IPv6 の双方で TCP 9389 を待ち受けます。DC の管理者 PowerShell でサービス状態と待ち受けソケットを取得するコマンドは次のとおりです。

```powershell
Get-Service ADWS | Format-Table Name,DisplayName,Status,StartType -AutoSize
Get-NetTCPConnection -LocalPort 9389 -State Listen | Format-Table LocalAddress,LocalPort,State,OwningProcess -AutoSize
```

<a id="ch19-screen-verify-19-01" name="ch19-screen-verify-19-01"></a>

![画面19-1 DC 上で ADWS サービスの稼働状態と TCP 9389 待ち受けを確認した出力](../images/captures/VERIFY-19-01.png)

**画面19-1**　DC 上で ADWS サービスの稼働状態と TCP 9389 待ち受けを確認した出力

[画面19-1](#ch19-screen-verify-19-01)の `Get-Service` の出力には `ADWS` サービスが `Running` かつ `StartType = Automatic` で稼働している行が表示され、`Get-NetTCPConnection` の出力には IPv6（`::`）と IPv4（`0.0.0.0`）の双方で TCP `9389` が `Listen` 状態になっている行が表示されています。どちらの待ち受け行も同一のプロセス ID（`OwningProcess = 3064`）が所有しており、ADWS プロセスが全アドレスで要求を受け付けていることが分かります。同じ DC の LDAP・LDAPS・GC（389・636・3268）の待ち受けポートは、ADWS とは別のプロセスが所有します（[第17章 2.1.4節](17-directory-search.md#ch17-observe-adws-vs-ldap-listeners)）。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `Name` / `DisplayName` | `ADWS` / `Active Directory Web Services` | Active Directory Web Services のサービス名と表示名 |
| `Status` / `StartType` | `Running` / `Automatic` | サービスが稼働中であり、DC 起動時に自動で立ち上がる既定状態 |
| `LocalAddress` | `::` および `0.0.0.0` | IPv6 と IPv4 のすべてのインターフェイスで接続を待ち受けている |
| `LocalPort` / `State` | `9389` / `Listen` | ADWS 専用の TCP 9389 ポートが受信待機状態にある |
| `OwningProcess` | `3064` | 両待ち受けソケットを所有する ADWS プロセスの PID（環境により変動） |

さらに詳しく：[3.1 TCP 9389 上のプロトコルスタック（Open Specifications）](#ch19-protocol-stack)、[3.3 偽装による権限評価と監査ログ・ADWS イベントログ](#ch19-security-auditing)

実機で確かめる：[4.3 メンバーサーバーから DC への TCP 9389 確立セッションを確認する](#ch19-observe-tcp-9389)

<a id="ch19-ps-module" name="ch19-ps-module"></a>

### 2.2 PowerShell ActiveDirectory モジュールの動作とフィルター変換

PowerShell の `ActiveDirectory` モジュールは、ADWS 対応 DC を自動検出し、フィルターをサーバー側へ変換して送る標準の ADWS クライアントです[[9]](#ch19-ref-9)。RSAT の一部としてメンバーサーバーや管理端末へ導入されます。モジュールの初期化からコマンドレット実行までの流れを[図19-4](#figure-19-management-interfaces-adws-04)に示します。

<a id="figure-19-management-interfaces-adws-04" name="figure-19-management-interfaces-adws-04"></a>

![図19-4 ActiveDirectory モジュールの DC 検出と AD:ドライブ初期化](../images/19-management-interfaces-adws-04.png)

**図19-4**　ActiveDirectory モジュールの DC 検出と AD:ドライブ初期化

[図19-4](#figure-19-management-interfaces-adws-04)の 4段階のうち、最初に起きるのが [DC Locator](../GLOSSARY.md#term-dc-locator) による接続先 DC の検索です。`Import-Module ActiveDirectory` を実行するか、いずれかの `*-AD*` コマンドレットを初めて呼び出すと、モジュールは [Domain Name System](../GLOSSARY.md#term-dns)（DNS）と DC Locator を介して、書き込み可能かつ ADWS が稼働している DC を探します。このとき DC Locator 要求には `DS_WEB_SERVICE_REQUIRED`（`0x00100000`）フラグ（および通常は `DS_WRITABLE_REQUIRED`）が付与されるため、ADWS を公開していない DC は候補から外れます[[1]](#ch19-ref-1)。

条件を満たす DC が見つかると、モジュールはその DC の TCP 9389 へ接続して既定の PowerShell ドライブ `AD:` を作成します。`-Server` パラメーターの既定値は、パイプラインで渡されたオブジェクトの `Server` の値、`AD:` ドライブ上で実行しているときはそのドライブに関連付けられたサーバー、それ以外は実行しているコンピューターのドメインの順で決まります[[18]](#ch19-ref-18)。`AD:` ドライブは、PowerShell のプロバイダー機構により、ディレクトリ階層をファイルシステムのように扱えます。そのため、`Set-Location AD:` の後に `Get-ChildItem` や `Get-ItemProperty` で[組織単位](../GLOSSARY.md#term-ou)（OU）やオブジェクトをたどれます。モジュール読み込み時に既定ドライブの自動作成を抑止したい場合は、事前に `$Env:ADPS_LoadDefaultDrive = 0` を設定します[[9]](#ch19-ref-9)。

`ActiveDirectory` モジュールの各コマンドレットは、既定で `-AuthType Negotiate` を使い、現在のログオンセッションまたは `-Credential` で渡した資格情報を用いて Kerberos（フォールバック時は NTLM）による相互認証と通信暗号化を行います[[9]](#ch19-ref-9)。`-AuthType Basic` は平文認証を TLS などで保護する前提の例外的な選択肢であり、通常のドメイン環境では既定の `Negotiate` をそのまま使います。

#### 2.2.1 -Identity・-Filter・-LDAPFilter の使い分けと変換の落とし穴

オブジェクトを検索する `Get-ADUser` や `Get-ADObject` には、対象を指定する方法として `-Identity`、`-Filter`、`-LDAPFilter` の 3つがあります[[9]](#ch19-ref-9)。

- **`-Identity`**：単一オブジェクトを識別名（[DN](../GLOSSARY.md#term-dn)）、グローバル一意識別子（GUID）、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）、または `sAMAccountName` で直接指定します。存在しない値を渡すとエラー（`ADIdentityNotFoundException`）を返します。
- **`-Filter`**：PowerShell の式に似た独自構文を文字列で受け取り、`ActiveDirectory` モジュール側で抽象構文木（AST）を解析して LDAP フィルターへ変換します。`Enabled` や `PasswordNeverExpires` のように PowerShell 側で定義された拡張プロパティ名も、変換時に適切な `userAccountControl` のビットマスク条件へ展開されます。
- **`-LDAPFilter`**：RFC 4515 形式の生の LDAP フィルター（例：`(sAMAccountName=alice)`）をそのまま ADWS 経由で DC へ渡します。拡張照合規則を使うビット演算（`1.2.840.113556.1.4.803`・`804`）や、入れ子グループをたどる `LDAP_MATCHING_RULE_IN_CHAIN`（`1.2.840.113556.1.4.1941`）を指定したい場合は `-LDAPFilter` を使います。

`-Filter` は直感的に書ける反面、PowerShell の変数展開や引用符の解釈で思わぬ不具合を起こしやすい点に注意が必要です。`-Filter` の値は PowerShell が文字列に変換して処理するため、変数を埋め込むときは PowerShell の引用符の規則に従う必要があります。Learn の `-Filter` の説明では、フィルター式を二重引用符で囲む場合は変数を単一引用符で囲み（`-Filter "Name -like '$UserName'"`）、波括弧で囲む場合は変数を引用符で囲まない（`-Filter {Name -like $UserName}`）と説明されています[[18]](#ch19-ref-18)。文字列内のシングルクォートやワイルドカード文字（`*`）を含む値を埋め込むときは、LDAP フィルターのメタ文字を正しくエスケープする必要があります。

#### 2.2.2 サーバー側絞り込みと Where-Object 全件取得の差

検索性能に最も大きく影響するのが、絞り込みを DC 側で行うかクライアント側で行うかの違いです。[図19-5](#figure-19-management-interfaces-adws-05)で両者の通信と負荷を対比します。

<a id="figure-19-management-interfaces-adws-05" name="figure-19-management-interfaces-adws-05"></a>

![図19-5 -Filter・-LDAPFilter・Where-Object の評価位置と通信量の違い](../images/19-management-interfaces-adws-05.png)

**図19-5**　-Filter・-LDAPFilter・Where-Object の評価位置と通信量の違い

[図19-5](#figure-19-management-interfaces-adws-05)のサーバー側で絞り込む構成では、`-Filter` や `-LDAPFilter` へ具体的な条件（インデックス付き属性の完全一致や前方一致）を指定してください。DC の NTDS はインデックスを使って候補を絞り込み、一致したオブジェクトだけを ADWS 経由で返します（[第17章 2.4節](17-directory-search.md#ch17-filter-evaluation)）。

一方、クライアント側で絞り込む構成として `Get-ADUser -Filter * | Where-Object { $_.Department -eq 'Sales' }` のように書くと、DC は全ユーザーオブジェクトをページングしながら ADWS へ読み出します。ADWS は全件を SOAP メッセージへ変換して管理端末へ転送し、管理端末はメモリー上で評価した大半のオブジェクトを破棄します。ユーザー数が数万件を超えるドメインではネットワーク帯域と DC の CPU・メモリーを浪費し、タイムアウトの原因になります。フィルターで表現できる条件は必ず `-Filter` または `-LDAPFilter` に寄せ、さらに `-SearchBase` で検索を始める OU を限定します。

さらに詳しく：[3.2 ADWS 構成ファイルの上限と Default Query Policy の相互作用](#ch19-limits-interaction)

実機で確かめる：[4.3 メンバーサーバーから DC への TCP 9389 確立セッションを確認する](#ch19-observe-tcp-9389)

<a id="ch19-api-comparison" name="ch19-api-comparison"></a>

### 2.3 ADSI・System.DirectoryServices.Protocols・一括入出力 CLI の比較

ADSI、`System.DirectoryServices.Protocols`、`ldifde` / `csvde` は、RSAT 未導入環境、ADWS 障害時、高スループット連携や低レベル LDAP 制御といった場面を補う管理インターフェイスです。[図19-6](#figure-19-management-interfaces-adws-06)に、これらと PowerShell `ActiveDirectory` モジュールを合わせた 4つの手段の選定基準を示します[[9]](#ch19-ref-9)[[10]](#ch19-ref-10)[[11]](#ch19-ref-11)。

<a id="figure-19-management-interfaces-adws-06" name="figure-19-management-interfaces-adws-06"></a>

![図19-6 管理インターフェイスと API の選定基準](../images/19-management-interfaces-adws-06.png)

**図19-6**　管理インターフェイスと API の選定基準

[図19-6](#figure-19-management-interfaces-adws-06)の 4つの手段の得意領域と制約は、次のとおりです。

- **PowerShell `ActiveDirectory` モジュール**：日常の運用と管理自動化における第一選択です。パスワード設定、FSMO 役割の移動、ごみ箱からの復元、グループ入れ子展開など、ADWS のカスタムアクション機能によって単一コマンドで安全に実行できる操作が豊富に用意されています[[5]](#ch19-ref-5)[[9]](#ch19-ref-9)。ただし、管理端末に RSAT が必要であり、DC の TCP 9389 が疎通していることが前提です。
- **ADSI（`DirectoryEntry` / `DirectorySearcher`、PowerShell の `[ADSI]` / `[adsisearcher]`）**：Windows に標準搭載された Component Object Model（COM）ベースのディレクトリインターフェイスで、.NET の `System.DirectoryServices` 名前空間からも利用できます[[11]](#ch19-ref-11)。RSAT が未導入のサーバーや、ADWS が停止している緊急時でも TCP 389・636 で直接ディレクトリを参照・更新できます。ただし、`DirectorySearcher` の既定では `PageSize` が 0（ページング無効）であるため、1,000件を超える検索では明示的に `PageSize`（例：1000）を指定しないと `MaxPageSize` 上限で結果が打ち切られます。
- **`System.DirectoryServices.Protocols`（`LdapConnection`）**：LDAP プロトコルに近い低レベルな .NET API です[[10]](#ch19-ref-10)。認証方式（`AuthType.Negotiate`、`Kerberos`、`Basic`）や署名・暗号化（`SessionOptions.Signing` / `Sealing` / `SecureSocketLayer`）を明示的に制御できます。実務では、`SessionOptions.ProtocolVersion = 3` と `SessionOptions.ReferralChasing = ReferralChasingOptions.None` を指定して、不要なリフェラル追跡を抑止します。あわせて、非同期検索（`BeginSendRequest` / `EndSendRequest`）を使えます。VLV、DirSync、削除済みオブジェクト表示（`LDAP_SERVER_SHOW_DELETED_OID`）などの拡張制御も、明示的に組み立てられます。高負荷なバッチ連携や他社製品との認証連携を実装する開発者に適しています。
- **`ldifde` と `csvde`**：コマンドラインから LDAP 経由で大量オブジェクトを一括入出力する標準ツールです。`ldifde` は RFC 2849 準拠の LDIF 形式を使い、オブジェクトの追加・変更・削除に加え、スキーマ拡張の投入にも対応します。インポート時に既存オブジェクトの重複エラーを無視して続行する `-k` や、SearchBase（`-d`）・フィルター（`-r`）・出力属性（`-l`）を指定するオプションが用意されています。一方、`csvde` は CSV 形式でエクスポートと新規オブジェクトの追加を行えますが、既存オブジェクトの変更・削除や `unicodePwd` 属性を使ったパスワード設定には対応していません。

4つのインターフェイスの技術特性を次の表で比較します。

| 観点 | PowerShell `ActiveDirectory` | ADSI（`[ADSI]` / `DirectorySearcher`） | `System.DirectoryServices.Protocols` | `ldifde` / `csvde` |
| --- | --- | --- | --- | --- |
| 通信プロトコル | ADWS（TCP 9389） | LDAP / LDAPS / GC | LDAP / LDAPS / GC | LDAP / LDAPS |
| 追加導入（RSAT） | 必要 | 不要（OS 標準） | 不要（.NET 標準 / NuGet） | DC または RSAT に付属 |
| ページングの既定 | 自動（`-ResultPageSize` 既定 256） | 無効（`PageSize` 明示が必要） | 明示的に `PageResultRequestControl` を付与 | ツール内部で処理 |
| 拡張制御・非同期 | 限定的なパラメーター経由 | 一部対応 | 全面対応（非同期・各種オブジェクト識別子（OID）制御） | 一部オプション対応 |
| パスワード変更・FSMO | 専用コマンドレットで対応 | `unicodePwd` の更新は暗号化セッションが条件 | `unicodePwd` の更新には、128 ビットの TLS/SSL または鍵長を満たす [SASL](../GLOSSARY.md#term-sasl) の暗号化セッションが必要 | `ldifde` は TLS/SSL（LDAPS）または SASL（`-h`）で可、`csvde` は不可 |

`unicodePwd` 属性の更新には、128 ビットの TLS/SSL 接続、または NTLM や Kerberos のセキュリティ サポート プロバイダーが作るセッション キーによる暗号化セッション（最小鍵長を満たすもの）が必要です[[16]](#ch19-ref-16)。`ldifde` では `-h` 引数で SASL 暗号化を使えます[[17]](#ch19-ref-17)。

さらに詳しく：[3.4 OS バージョン・PowerShell のバージョンによる違いと互換性](#ch19-version-diff)

実機で確かめる：[4.2 ADSI による LDAP 389 直接接続（RootDSE）を確認する](#ch19-observe-adsi-rootdse)

<a id="ch19-ops-design" name="ch19-ops-design"></a>

### 2.4 運用スクリプトで性能と整合性を保つ設計

自動運用スクリプトの設計では、不要な属性取得による負荷と複数 DC 間の複製遅延による未検出エラーを防ぐため、4つの基本方針を守ってください。

1. **`-Properties *` を避け、必要な属性だけを明示する**：`Get-ADUser` などで `-Properties *` を指定すると、対象オブジェクトが持つ数十〜百以上の属性（証明書のバイナリや大きな複数値属性を含む）をすべて ADWS が読み出して SOAP 化します。必要な属性（例：`-Properties Department, Title, Mail`）だけを配列で指定することで、DC の負荷と通信量を大幅に抑えられます。
2. **`-ResultPageSize` と `-ResultSetSize` を適切に扱う**：`ActiveDirectory` モジュールの既定の `-ResultPageSize` は `256` です[[9]](#ch19-ref-9)。数万件を返すレポート処理では `-ResultPageSize 1000` に引き上げると往復回数を減らせます。逆に件数上限を設けたい確認スクリプトでは `-ResultSetSize 100` のように上限を明示し、意図しない全件取得を防ぎます。
3. **書き込み直後の読み取りでは `-Server` を固定する**：複数 DC 環境でアカウント作成（`New-ADUser`）の直後にグループ追加（`Add-ADGroupMember`）や属性確認（`Get-ADUser`）を続ける場合、`-Server` を省略するとコマンドレットごとに別々の DC へ接続が分散することがあるため、同じ DC を `-Server` に指定してください。
4. **`-Server` に指定する DC は FQDN で書く**：短縮名や IP アドレスではなく FQDN（例：`dc01.ad.example.com`）を指定すると、Kerberos 認証の[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）解決が安定し、意図しない NTLM フォールバックを防げます。

このうち 3番目の `-Server` 未指定と固定の差を[図19-7](#figure-19-management-interfaces-adws-07)に示します。

<a id="figure-19-management-interfaces-adws-07" name="figure-19-management-interfaces-adws-07"></a>

![図19-7 書き込み直後の読み取りで-Server を固定すべき理由](../images/19-management-interfaces-adws-07.png)

**図19-7**　書き込み直後の読み取りで-Server を固定すべき理由

[図19-7](#figure-19-management-interfaces-adws-07)で `-Server` を指定しない構成を見ると、`New-ADUser` が `dc01` に新規ユーザーを作成した直後、後続の参照が複製未到達の `dc02` へ向かい、未検出エラーが発生しています。一方、`-Server` を固定する構成では、スクリプト冒頭で図の `$dc = "dc01"` のように 1台の書き込み可能 DC を決定します。固定先は、`$dc = (Get-ADDomainController -Discover -Writable).HostName[0]` で DC Locator に決めさせることもできます。すべてのコマンドレットへ `-Server $dc` を渡せば、作成・更新・参照が同じ DC へ集約され、複製待ちなしで整合した結果を得られます。

さらに詳しく：[3.2 ADWS 構成ファイルの上限と Default Query Policy の相互作用](#ch19-limits-interaction)

実機で確かめる：[4.3 メンバーサーバーから DC への TCP 9389 確立セッションを確認する](#ch19-observe-tcp-9389)

<a id="ch19-observations" name="ch19-observations"></a>

### 2.5 状態の確認に使う値とコマンド

ADWS と管理インターフェイスの状態を調べるときに確認する主な値と取得手段を次の表に整理します。

| 確認する値・記録 | 何を示すか | 読む方法（コマンド・ログ） | 説明と実例の節 |
| --- | --- | --- | --- |
| `ADWS` サービス状態・TCP 9389 待ち受け | DC 上で ADWS が起動し、ポート 9389 を公開しているか | `Get-Service ADWS`、`Get-NetTCPConnection -LocalPort 9389 -State Listen` | [2.1節](#ch19-adws-architecture)、[2.1.1節](#ch19-observe-adws-service) |
| `Microsoft.ActiveDirectory.WebServices.exe.config` | ADWS 側の同時実行数、タイムアウト、接続プール、展開上限 | `[xml](Get-Content 'C:\Windows\ADWS\Microsoft.ActiveDirectory.WebServices.exe.config')` | [3.2節](#ch19-limits-interaction)、[3.2.1節](#ch19-observe-adws-config) |
| `[ADSI]'LDAP://<DC>/RootDSE'` | ADWS を経由しない LDAP 389 の直接応答と[名前付けコンテキスト](../GLOSSARY.md#term-nc) | `$dse = [ADSI]'LDAP://dc01/RootDSE'` | [2.3節](#ch19-api-comparison)、[4.2節](#ch19-observe-adsi-rootdse) |
| `Default Query Policy` の `lDAPAdminLimits` | DC の LDAP 検索上限（`MaxPageSize`、`MaxQueryDuration` など） | `Get-ADObject "CN=Default Query Policy,..." -Properties lDAPAdminLimits` | [3.2節](#ch19-limits-interaction)、[3.2.2節](#ch19-observe-query-policy) |
| TCP 9389 の確立済みセッション | クライアントの PowerShell プロセスがどの DC の 9389 へ接続しているか | `Get-NetTCPConnection -RemotePort 9389 -State Established` | [2.2節](#ch19-ps-module)、[4.3節](#ch19-observe-tcp-9389) |
| `Active Directory Web Services` イベントログ | ADWS の起動、ポート公開、構成ファイル読み込みエラー、警告 | `Get-WinEvent -LogName 'Active Directory Web Services'` | [3.3節](#ch19-security-auditing)、[4.4節](#ch19-observe-on-off-diagnosis) |

実機で確かめる：[4.2 ADSI による LDAP 389 直接接続（RootDSE）を確認する](#ch19-observe-adsi-rootdse)、[4.3 メンバーサーバーから DC への TCP 9389 確立セッションを確認する](#ch19-observe-tcp-9389)、[4.4 TCP 9389 遮断時のツール別挙動比較と切り分け手順](#ch19-observe-on-off-diagnosis)

<a id="ch19-details" name="ch19-details"></a>

## 3. 詳細：ADWS プロトコル群と構成上限・LDAP ポリシーとの相互作用

<a id="ch19-protocol-stack" name="ch19-protocol-stack"></a>

### 3.1 TCP 9389 上のプロトコルスタック（Open Specifications）

前提：[2.1 管理経路の分担と ADWS のローカル変換](#ch19-adws-architecture)

ADWS が TCP 9389 上で使う通信仕様は、Microsoft Open Specifications として複数のプロトコル文書に分解して定義されています。[図19-8](#figure-19-management-interfaces-adws-08)に 4層のプロトコルスタックを示します[[3]](#ch19-ref-3)[[4]](#ch19-ref-4)[[5]](#ch19-ref-5)[[6]](#ch19-ref-6)[[7]](#ch19-ref-7)。

<a id="figure-19-management-interfaces-adws-08" name="figure-19-management-interfaces-adws-08"></a>

![図19-8 TCP 9389上の ADWS プロトコルスタック](../images/19-management-interfaces-adws-08.png)

**図19-8**　TCP 9389上の ADWS プロトコルスタック

[図19-8](#figure-19-management-interfaces-adws-08)の4層は、トランスポート層からアプリケーション層にかけて次の処理を行います。

- **トランスポート層（TCP 9389）**：`net.tcp://<DCのFQDN>:9389/ActiveDirectoryWebServices/...` 形式のエンドポイント URI に対して TCP 接続を確立します。AD DS 向けの `/Windows/Resource`・`/Windows/Enumeration`・`/Windows/AccountManagement`・`/Windows/TopologyManagement` といった機能別エンドポイントが同一の TCP 9389 上に多重化されています[[3]](#ch19-ref-3)[[5]](#ch19-ref-5)。
- **フレーミング・セキュリティ層（`[MC-NMF]`＋`[MS-NNS]`）**：`[MC-NMF]`（.NET Message Framing Protocol）が TCP ストリーム上にレコード境界とエンコーディング種別（`.NET Binary Format: XML Dictionary`）をネゴシエートします[[6]](#ch19-ref-6)。続いて `[MS-NNS]`（.NET NegotiateStream Protocol）が Security Support Provider Interface（SSPI）の Negotiate（既定は Kerberos、条件により NTLM）で相互認証とセッション保護（署名および暗号化）を確立します[[7]](#ch19-ref-7)。この層で通信全体が暗号化されるため、TCP 9389 のパケットをそのまま採取しても中の SOAP ペイロードは平文では読めません。
- **メッセージ層（SOAP 1.2＋WS-Addressing）**：要求と応答は SOAP 1.2 エンベロープと WS-Addressing ヘッダーで構造化され、帯域効率を高めるためにテキスト XML ではなく .NET バイナリ XML 形式で符号化されます[[3]](#ch19-ref-3)。
- **アプリケーション層（`[MS-WSDS]`・`[MS-ADDM]`・`[MS-ADCAP]`）**：
  - **`[MS-WSDS]`**（Web Services for Directory Services）：WS-Transfer（`Get`・`Put`・`Create`・`Delete`）と WS-Enumeration（`Enumerate`・`Pull`・`Release`）をディレクトリ操作へ拡張したプロトコルです[[3]](#ch19-ref-3)。単一オブジェクトの読み書きや LDAP フィルターによる一覧検索を担当します。
  - **`[MS-ADDM]`**（Active Directory Data Model）：ディレクトリオブジェクトや属性、シンタックス、拡張プロパティ（例：ユーザーアカウントの有効状態やロックアウト時刻の扱い）を XML スキーマとして定義します[[4]](#ch19-ref-4)。
  - **`[MS-ADCAP]`**（Active Directory Web Services: Custom Action Protocol）：標準の WS-Transfer や WS-Enumeration では表現できない Active Directory 固有の管理操作をカスタムアクションとして定義します[[5]](#ch19-ref-5)。具体的には、`Get-ADPrincipalGroupMembership`（トークンや入れ子を含む所属グループ取得）、`Move-ADDirectoryServerOperationMasterRole`（FSMO 役割の転送・強制転送）、`Set-ADAccountPassword`（パスワード変更・リセット）、`Get-ADDomainController`（DC 情報の収集）、`Get-ADOptionalFeature` などが `[MS-ADCAP]` のエンドポイントを呼び出します。

このように、同じ `ActiveDirectory` モジュールのコマンドレットであっても、`Get-ADUser` のような検索系は `[MS-WSDS]` の WS-Enumeration を使い、FSMO 移動やパスワード変更は `[MS-ADCAP]` の専用アクションを使う構造になっています。TCP 9389 配下で公開される代表的な WCF エンドポイントと対応プロトコルは次の表のとおりです。

| エンドポイントパス（`/ActiveDirectoryWebServices/Windows/` 配下） | 対応仕様 | 主な操作と対応コマンドレットの例 |
| --- | --- | --- |
| `Resource` / `ResourceFactory` | `[MS-WSDS]`（WS-Transfer） | 単一オブジェクトの取得・作成・変更・削除（`New-ADUser`・`Set-ADUser`・`Remove-ADObject`） |
| `Enumeration` | `[MS-WSDS]`（WS-Enumeration） | フィルターによる複数オブジェクトの[ページング検索](../GLOSSARY.md#term-ldap-paging)（`Get-ADUser -Filter`・`Get-ADObject`） |
| `AccountManagement` | `[MS-ADCAP]` | パスワード変更・リセット、再帰グループ取得、名前変換（`Set-ADAccountPassword`・`Get-ADPrincipalGroupMembership`） |
| `TopologyManagement` | `[MS-ADCAP]` | DC 情報収集、FSMO 役割の移動、オプション機能照会（`Get-ADDomainController`・`Move-ADDirectoryServerOperationMasterRole`） |

<a id="ch19-limits-interaction" name="ch19-limits-interaction"></a>

### 3.2 ADWS 構成ファイルの上限と Default Query Policy の相互作用

前提：[2.1 管理経路の分担と ADWS のローカル変換](#ch19-adws-architecture)、[2.2 PowerShell ActiveDirectory モジュールの動作とフィルター変換](#ch19-ps-module)

PowerShell や ADAC から大規模な検索や巨大グループのメンバー取得を実行したときに発生するタイムアウトや件数超過エラーには、ADWS 側の構成上限と DC の LDAP クエリポリシーという二層の制限が関係します。[図19-9](#figure-19-management-interfaces-adws-09)に二層の配置を示します[[1]](#ch19-ref-1)[[8]](#ch19-ref-8)。

<a id="figure-19-management-interfaces-adws-09" name="figure-19-management-interfaces-adws-09"></a>

![図19-9 ADWS 構成上限と Default Query Policy の二層制限](../images/19-management-interfaces-adws-09.png)

**図19-9**　ADWS 構成上限と Default Query Policy の二層制限

[図19-9](#figure-19-management-interfaces-adws-09)の第1層は、DC 上の `C:\Windows\ADWS\Microsoft.ActiveDirectory.WebServices.exe.config` の `<appSettings>` に定義される ADWS 固有の上限です[[1]](#ch19-ref-1)。既定の構成ファイルには、次の 10項目のパラメーターが明示的に記載されています（[3.2.1節](#ch19-observe-adws-config)の画面19-2でも確認できます）。

- **`MaxPoolConnections`**（既定 `10`）：ADWS がローカルのディレクトリインスタンスへ張る LDAP 接続プールの最大数です。
- **`MaxPercentageReservedConnections`**（既定 `50`）：プール接続のうち、各ディレクトリサービスインスタンスでのクエリ（検索）処理用に予約する割合（%）です[[1]](#ch19-ref-1)。
- **`MaxConnectionsPerUser`**（既定 `5`）：1人のユーザーが同時に占有できるローカル LDAP 接続数の上限です。
- **`MaxEnumContextExpiration`**（既定 `00:30:00`）：WS-Enumeration の列挙コンテキスト（検索途中のカーソル）をサーバー側に保持する最大時間（30分）です。
- **`MaxPullTimeout`**（既定 `00:02:00`）：1回の WS-Enumeration `Pull` 要求が応答を待つ最大時間（2分）です。
- **`MaxEnumCtxsPerSession`**（既定 `5`）：1つの WCF セッション内で同時に開ける列挙コンテキスト数の上限です。
- **`MaxEnumCtxsTotal`**（既定 `100`）：ADWS インスタンス全体で同時に保持できる列挙コンテキストの総数上限です。
- **`MaxConcurrentCalls`**（既定 `32`）：ADWS が同時に処理できる WCF 呼び出し数の上限です。
- **`MaxConcurrentSessions`**（既定 `500`）：ADWS が同時に受け入れる WCF セッション数の上限です。
- **`OperationTimeout`**（既定 `00:02:00`）：1回の ADWS 操作全体のタイムアウト（2分）です。

これらに加え、既定の `exe.config` には記述されていませんが、ADWS 内部に組み込まれている代表的な上限として **`MaxGroupOrMemberEntries`**（既定 `5000`）があります[[1]](#ch19-ref-1)。この上限は、`Get-ADGroupMember`、`Get-ADPrincipalGroupMembership`、`Get-ADAccountAuthorizationGroup` の 3つのコマンドレットが取得するグループメンバー（再帰・非再帰とも）、グループメンバーシップ、承認グループの件数にだけ適用されます。これらが返す件数が 5,000件を超えると、ADWS はサイズ上限超過エラー（`The size limit for this request was exceeded`）を返します。この上限を変更する場合は `<appSettings>` へ `<add key="MaxGroupOrMemberEntries" value="..." />` を追記し、`ADWS` サービスを再起動してください。極端に大きい結果を返す操作は、設定できない 5分のタイムアウトに達することがあります。ADWS の詳細トレースを有効化するための **`LogLevel`**（既定未設定・診断時に `Info` や `Verbose` 相当の値を指定）や **`DebugLevel`**（既定 `None`、`Error`・`Warn`・`Info`）も同じく `<appSettings>` で構成できます[[1]](#ch19-ref-1)。

第2層は、構成名前付けコンテキスト（NC）の `CN=Default Query Policy,CN=Query-Policies,CN=Directory Service,CN=Windows NT,CN=Services,CN=Configuration,<フォレストルートDN>` にある `lDAPAdminLimits` 属性です[[8]](#ch19-ref-8)（[第17章 3.3節](17-directory-search.md#ch17-query-limits)）。ADWS がローカル LDAP 接続プール経由で NTDS へ問い合わせるときも、通常の LDAP クライアントとまったく同じクエリポリシーが適用されます。

- **`MaxPageSize`**（既定 `1000`）：1回のページング検索で DC が返す最大オブジェクト数です。PowerShell の `ActiveDirectory` モジュールは既定で `-ResultPageSize 256` のページング要求を送るため、通常は 1,000件を超える検索でも自動的に複数ページへ分割して全件を取得できます。
- **`MaxValRange`**（既定 `1500`）：1つの複数値属性（例：`member`）に対して 1回の LDAP 要求で返せる値の最大数です。ADWS は `member` 属性などを読み取るときに内部で[範囲取得](../GLOSSARY.md#term-range-retrieval)（range retrieval）を自動的に繰り返して結合しますが、第1層の `MaxGroupOrMemberEntries` は前述の 3つのコマンドレットにだけ適用される上限であり、属性として `member` を読み取る場合の値の件数には適用されません。
- **`MaxQueryDuration`**（既定 `120` 秒）：1回の LDAP 検索が DC 側で消費できる最大時間です。ADWS の `OperationTimeout`・`MaxPullTimeout`（どちらも既定 2分＝120秒）と同じ値であるため、インデックスが使われない巨大な検索では DC 側の `MaxQueryDuration` と ADWS 側のタイムアウトがほぼ同時に到達します。
- **`MaxTempTableSize`**（既定 `10000`）：ソートや複雑なフィルター評価で NTDS が一時テーブルに保持できる最大レコード数です。これを超えてもエラーにはならず、NTDS はデータベース全体を順に調べる効率の悪い処理に切り替えます[[8]](#ch19-ref-8)。そのため検索が遅くなり、`MaxQueryDuration` や ADWS のタイムアウトに達しやすくなります。

どちらの層で止まったかを見極めるには、エラー種別と操作の種類を照らし合わせます。5,000件超の `Get-ADGroupMember` でのサイズ超過は ADWS の `MaxGroupOrMemberEntries` が原因です。この上限を引き上げるか、上限が適用されない `Get-ADGroup <名> -Properties member`（あるいは ADSI での範囲取得）でグループの `member` 属性を読み取る方法があります。一方、120秒前後で切れる検索タイムアウトは、`exe.config` の `OperationTimeout` だけを延ばしても DC 側の `MaxQueryDuration`（120秒）で止まるため、まずはフィルター条件とインデックスを見直すのが正攻法です。

監視ツールや自動化バッチが短時間に多数の並列要求を1台の DC へ集中させた場合は、タイムアウトよりも先に ADWS の同時実行上限に達します。WCF の同時呼び出し数が `MaxConcurrentCalls`（既定 32）を超えると後続要求が待機キューへ入り、1 ユーザーの同時ローカル接続が `MaxConnectionsPerUser`（既定 5）に達すると同じサービスアカウントからの並列検索が詰まります。さらに同時セッション数が `MaxConcurrentSessions`（既定 500）を超えると新規接続が拒否されるため、並列バッチを実行する際は同時実行数を制限し、処理対象の DC を分散する設計が有効です。

<a id="ch19-observe-adws-config" name="ch19-observe-adws-config"></a>

#### 3.2.1 ADWS 構成ファイル（appSettings）の上限値の表示

既定の `C:\Windows\ADWS\Microsoft.ActiveDirectory.WebServices.exe.config` には、10項目の `<appSettings>` が定義されています。DC で XML を読み込んで一覧表示するコマンドは次のとおりです。

```powershell
[xml]$cfg = Get-Content 'C:\Windows\ADWS\Microsoft.ActiveDirectory.WebServices.exe.config'
$cfg.configuration.appSettings.add | Select-Object key,value | Format-Table -AutoSize
```

<a id="ch19-screen-verify-19-02" name="ch19-screen-verify-19-02"></a>

![画面19-2 Microsoft.ActiveDirectory.WebServices.exe.config の appSettings 一覧](../images/captures/VERIFY-19-02.png)

**画面19-2**　Microsoft.ActiveDirectory.WebServices.exe.config の appSettings 一覧

[画面19-2](#ch19-screen-verify-19-02)の `<appSettings>` 一覧には、接続プール設定、列挙タイムアウト設定（`MaxEnumContextExpiration`・`MaxPullTimeout`）、同時実行上限と操作タイムアウト（`MaxConcurrentCalls`・`MaxConcurrentSessions`・`OperationTimeout`）が並んでいます。既定のファイルには 10項目だけが並び、`MaxGroupOrMemberEntries`（組み込み既定値 `5000`）は明示的には書かれていません。5,000件超のグループ展開で上限を引き上げたい場合は、この `<appSettings>` へキーを追加して `ADWS` サービスを再起動してください。

| キー名 | 画面の値 | 読み方 |
| --- | --- | --- |
| `MaxPoolConnections` / `MaxConnectionsPerUser` | `10` / `5` | ローカル LDAP 接続プールの総数上限と、1 ユーザーあたりの占有上限 |
| `MaxPercentageReservedConnections` | `50` | プール接続のうち、検索処理用に予約する割合（%） |
| `MaxEnumContextExpiration` | `00:30:00` | WS-Enumeration の列挙コンテキストを保持する最大時間（30分） |
| `MaxPullTimeout` | `00:02:00` | 1回の `Pull` 要求のタイムアウト（2分） |
| `MaxEnumCtxsPerSession` / `MaxEnumCtxsTotal` | `5` / `100` | 1 セッションおよび ADWS 全体で同時保持できる列挙コンテキスト上限 |
| `MaxConcurrentCalls` / `MaxConcurrentSessions` | `32` / `500` | 同時処理できる WCF 呼び出し数と同時接続セッション数の上限 |
| `OperationTimeout` | `00:02:00` | 1回の ADWS 操作全体のタイムアウト（2分）。DC の `MaxQueryDuration`（120秒）と並ぶ値 |

<a id="ch19-observe-query-policy" name="ch19-observe-query-policy"></a>

#### 3.2.2 Default Query Policy（lDAPAdminLimits）の既定上限の表示

ADWS の背後に位置する第2層の制限である `Default Query Policy` の `lDAPAdminLimits` 属性は、構成名前付けコンテキストに格納されています。メンバーサーバーまたは DC で既定上限の一覧を取得するコマンドは次のとおりです。

```powershell
$b = (Get-ADRootDSE).configurationNamingContext
(Get-ADObject "CN=Default Query Policy,CN=Query-Policies,CN=Directory Service,CN=Windows NT,CN=Services,$b" -Properties lDAPAdminLimits).lDAPAdminLimits | Sort-Object
```

<a id="ch19-screen-verify-19-04" name="ch19-screen-verify-19-04"></a>

![画面19-3 Default Query Policy の lDAPAdminLimits 一覧](../images/captures/VERIFY-19-04.png)

**画面19-3**　Default Query Policy の lDAPAdminLimits 一覧

[画面19-3](#ch19-screen-verify-19-04)の一覧には、運用で特に影響が大きい `MaxPageSize=1000`、`MaxQueryDuration=120`、`MaxTempTableSize=10000` および `MaxValRange=1500` が含まれています。ADWS 経由の問い合わせであっても、ローカル LDAP へ変換された段階でこれらの値がそのまま適用されます。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `MaxPageSize` | `1000` | 1回のページング検索で返る最大オブジェクト数 |
| `MaxQueryDuration` | `120` | 1回の LDAP 検索の最大実行秒数。ADWS の `OperationTimeout`（2分）と一致 |
| `MaxTempTableSize` | `10000` | ソートや複雑なフィルター評価に使う一時テーブルの最大行数 |
| `MaxValRange` | `1500` | 1回の LDAP 要求で返す複数値属性の最大値数（超過時は範囲取得で分割） |
| `MaxActiveQueries` / `MaxConnections` | `20` / `5000` | `MaxConnections` は DC が同時に受け入れる LDAP 接続数の上限。`MaxActiveQueries` は値が残っているが、Windows Server 2003 以降は適用されない[[8]](#ch19-ref-8) |

<a id="ch19-security-auditing" name="ch19-security-auditing"></a>

### 3.3 偽装による権限評価と監査ログ・ADWS イベントログ

前提：[2.1 管理経路の分担と ADWS のローカル変換](#ch19-adws-architecture)

ADWS サービス自体は DC 上で `LocalSystem` として動作しますが、管理者が `Set-ADUser` や `Add-ADGroupMember` を実行したときの操作は、`LocalSystem` の特権ではなく、呼び出し元の管理者の権限で許可または拒否されます。[図19-10](#figure-19-management-interfaces-adws-10)に、偽装と 2種類のログ記録の関係を示します[[1]](#ch19-ref-1)[[13]](#ch19-ref-13)。

<a id="figure-19-management-interfaces-adws-10" name="figure-19-management-interfaces-adws-10"></a>

![図19-10 ADWS の偽装とセキュリティ監査ログへの記録](../images/19-management-interfaces-adws-10.png)

**図19-10**　ADWS の偽装とセキュリティ監査ログへの記録

[図19-10](#figure-19-management-interfaces-adws-10)のとおり、管理者がメンバーサーバーから Kerberos（または NTLM）の Negotiate 認証で TCP 9389 へ接続すると、ADWS は要求を処理するスレッド上で呼び出し元のセキュリティトークンを偽装します。その偽装コンテキストのまま DC ローカルの NTDS や SAM へアクセスするため、対象オブジェクトの[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）と[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）は、すべて呼び出し元の管理者アカウントに対して評価されます。

この仕組みにより、ヘルプデスク担当者へ特定の OU に対するパスワードリセット権限だけを委任している場合でも、PowerShell 経由の操作で権限外のオブジェクトを変更されることはありません。DC の `Security` イベントログに記録されるディレクトリアクセス（イベント `4662`）や属性変更（イベント `5136`）の `Subject` 欄にも、`DC01$` や `SYSTEM` ではなく実際にコマンドを実行した管理者のアカウント名とログオン ID が記録されます（[第67章 2.5節](67-security-audit-logs.md#ch67-ds-access-changes)）。

一方、ADWS サービス自体の起動・停止・設定異常・接続エラーは、`Security` ログではなく、専用の **`Active Directory Web Services`** イベントログに記録されます[[1]](#ch19-ref-1)。このログは、`Applications and Services Logs`→`Active Directory Web Services`（アプリケーションとサービスログ→Active Directory Web Services）にあります。主なイベントは次のとおりです[[15]](#ch19-ref-15)。

| イベント ID | 意味と確認ポイント |
| --- | --- |
| `1000` | ADWS が起動中である記録（`Active Directory Web Services is starting`） |
| `1100` | 構成ファイル（`Microsoft.ActiveDirectory.WebServices.exe.config`）の `<appSettings>` の値がエラーなく読み込まれた記録 |
| `1200` | ADWS が指定のディレクトリインスタンス（`NTDS` など）のサービスを開始した記録。メッセージにインスタンス名と LDAP ポート・SSL ポートが入る |
| `1202` | このコンピューターは指定のディレクトリインスタンスをホストしているが、ADWS がそのインスタンスをサービスできない記録。ADWS は定期的に再試行する |
| `1400` | SSL/TLS 接続に必要なサーバー認証証明書が見つからない記録。メッセージに証明書名（サーバーの FQDN）が入る |

ADWS の構成ファイルを編集して `ADWS` サービスを再起動したあとは、イベント `1100`（`<appSettings>` の値をエラーなく読み込んだ）と `1200`（インスタンスのサービスを開始した）が記録されていることを確認してください。`1100` が見つからない場合は、構成ファイルの内容を確認してください。詳細な通信トラブルを追う場合は、`exe.config` の `<appSettings>` に `DebugLevel`（`Error`・`Warn`・`Info`）と `DebugLogFilePath` を一時的に設定してデバッグログを出力できます[[1]](#ch19-ref-1)。ただし、`Info` レベルのデバッグログは高頻度でディスクへ書き込まれるため、原因特定後は速やかに設定を外してサービスを再起動し、ログファイルを整理してください。

管理端末から踏み台サーバーへ PowerShell リモート処理（`Invoke-Command`）で接続し、その踏み台サーバー上からさらに DC の ADWS へ `Get-ADUser` を実行する場合は、Kerberos の二重ホップ制約に注意が必要です。委任や明示的な `-Credential` がないリモートセッションでは、踏み台サーバーが管理者の Kerberos チケットを DC の ADWS へ転送できず、`Unable to contact the server` やアクセス拒否が発生します。リモート自動化では、踏み台上で資格情報を安全に渡す方法、必要な範囲に限った制約付き委任、スケジュールタスクの実行コンテキストのうち、いずれかを選んで設計してください。

<a id="ch19-version-diff" name="ch19-version-diff"></a>

### 3.4 OS バージョン・PowerShell のバージョンによる違いと互換性

前提：[2.2 PowerShell ActiveDirectory モジュールの動作とフィルター変換](#ch19-ps-module)、[2.3 ADSI・System.DirectoryServices.Protocols・一括入出力 CLI の比較](#ch19-api-comparison)

ADWS の基本アーキテクチャと TCP 9389 のプロトコル群は、Windows Server 2016 から Windows Server 2025 まで後方互換性を保っています。違いが出るのは、管理端末側の PowerShell のバージョン（Windows PowerShell 5.1 と PowerShell 7）と、Windows Server 2025 の LDAP セキュリティ強化の既定値です。

| 項目 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
| --- | --- | --- | --- | --- |
| ADWS サービス・ポート | `ADWS`・TCP 9389（自動起動） | 同左 | 同左 | 同左 |
| `exe.config` の配置場所 | `C:\Windows\ADWS\` | 同左 | 同左 | 同左 |
| `MaxGroupOrMemberEntries` 既定値 | `5000`（ファイル未記載の組み込み値） | 同左 | 同左 | 同左 |
| DC の `Default Query Policy` 既定値 | `MaxPageSize=1000`、`MaxQueryDuration=120`、`MaxValRange=1500` | 同左 | 同左 | 同左 |
| 新規環境での外部 LDAP 保護強化 | 既定は強制なし | 既定は強制なし | 既定は強制なし | 機密属性の暗号化必須化や [LDAP 署名](../GLOSSARY.md#term-ldap-signing)・暗号化の既定強化（ADWS 経路は元から Negotiate 暗号化済み） |

管理端末側の PowerShell バージョンによる `ActiveDirectory` モジュールの挙動差は次のとおりです[[9]](#ch19-ref-9)。

- **Windows PowerShell 5.1**：RSAT を導入すると標準でネイティブに `ActiveDirectory` モジュールを読み込めます。戻り値は `Microsoft.ActiveDirectory.Management.ADUser` などの完全な .NET 型付きオブジェクトです。
- **PowerShell 7（Windows 上）**：Windows 10（1809 以降）・Windows 11・Windows Server 2019／2022／2025 に同梱される RSAT の `ActiveDirectory` モジュール（バージョン `1.0.1.0`）は、マニフェストの `CompatiblePSEditions` に `Desktop` と `Core` の双方を宣言しています。そのため PowerShell 7 からネイティブに読み込めます[[9]](#ch19-ref-9)[[14]](#ch19-ref-14)。1809 より前の旧 OS や互換性のない関連モジュールを併用する場合は、Windows PowerShell 互換機能（`Import-Module ... -UseWindowsPowerShell`／`WinPSCompatSession`）経由の暗黙的なリモート実行へフォールバックし、戻り値がシリアライズ済みオブジェクトへ変わります[[14]](#ch19-ref-14)。スクリプトで型のメソッドや高度な属性更新を使う場合は、対象端末で `Get-Module ActiveDirectory` の読み込み方式と戻り値の型（`GetType().FullName`）を事前に確かめてください。

PowerShell で[フォレスト](../GLOSSARY.md#term-forest)全体を検索するために `Get-ADUser -Filter ... -Server dc01.ad.example.com:3268` のように GC ポート `3268` を指定しても、クライアントから DC へのネットワーク通信は TCP 3268 ではなく TCP 9389 の ADWS へ送られます。ADWS が `:3268` の指定を受け取り、DC ローカルの GC（ポート 3268）へループバック問い合わせを行う仕組みです。したがって、GC を対象にする PowerShell スクリプトでも、ファイアウォールで開けるべきポートは TCP 3268 ではなく TCP 9389 になります。[信頼関係](../GLOSSARY.md#term-ad-trust)にある別ドメインの DC を `-Server` に指定した場合も同様に、管理端末から対象ドメインの DC の TCP 9389 への到達性と Kerberos の紹介チケット解決が必要です。

<a id="ch19-values" name="ch19-values"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.1 管理経路の分担と ADWS のローカル変換](#ch19-adws-architecture)、[3.2 ADWS 構成ファイルの上限と Default Query Policy の相互作用](#ch19-limits-interaction)

ADWS の待ち受けポート、`exe.config` の上限、`Default Query Policy` の上限、`-ResultPageSize` の主な既定値は、次の表のとおりです[[1]](#ch19-ref-1)[[8]](#ch19-ref-8)[[9]](#ch19-ref-9)。

| 設定項目 | 配置場所・対象 | 既定値 | 役割と制限内容 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- | --- |
| ADWS 待ち受けポート | DC 上の `ADWS` サービス | TCP `9389` | PowerShell `ActiveDirectory` モジュール・ADAC の `net.tcp` 接続先 | [2.1節](#ch19-adws-architecture)、[2.1.1節](#ch19-observe-adws-service) | [4.3節](#ch19-observe-tcp-9389) |
| `MaxPoolConnections` | `Microsoft.ActiveDirectory.WebServices.exe.config` | `10` | ADWS からローカルディレクトリへの LDAP 接続プール上限 | [3.2節](#ch19-limits-interaction) | [3.2.1節](#ch19-observe-adws-config) |
| `MaxPercentageReservedConnections` | 同上 | `50` | プール接続のうちクエリ（検索）処理用に予約する割合（%） | [3.2節](#ch19-limits-interaction) | [3.2.1節](#ch19-observe-adws-config) |
| `MaxConnectionsPerUser` | 同上 | `5` | 1 ユーザーあたりの同時ローカル LDAP 接続数上限 | [3.2節](#ch19-limits-interaction) | [3.2.1節](#ch19-observe-adws-config) |
| `MaxEnumContextExpiration` | 同上 | `00:30:00` | WS-Enumeration 列挙コンテキストの最大保持時間（30分） | [3.2節](#ch19-limits-interaction) | [3.2.1節](#ch19-observe-adws-config) |
| `MaxPullTimeout` | 同上 | `00:02:00` | 1回の WS-Enumeration `Pull` 要求のタイムアウト（2分） | [3.2節](#ch19-limits-interaction) | [3.2.1節](#ch19-observe-adws-config) |
| `MaxEnumCtxsPerSession` | 同上 | `5` | 1 セッションあたりの同時列挙コンテキスト上限 | [3.2節](#ch19-limits-interaction) | [3.2.1節](#ch19-observe-adws-config) |
| `MaxEnumCtxsTotal` | 同上 | `100` | ADWS 全体で同時保持できる列挙コンテキスト総数 | [3.2節](#ch19-limits-interaction) | [3.2.1節](#ch19-observe-adws-config) |
| `MaxConcurrentCalls` | 同上 | `32` | ADWS が同時に実行できる WCF 呼び出し数上限 | [3.2節](#ch19-limits-interaction) | [3.2.1節](#ch19-observe-adws-config) |
| `MaxConcurrentSessions` | 同上 | `500` | ADWS が同時に受け入れる WCF セッション数上限 | [3.2節](#ch19-limits-interaction) | [3.2.1節](#ch19-observe-adws-config) |
| `OperationTimeout` | 同上 | `00:02:00` | 1回の ADWS 操作全体のタイムアウト（2分） | [3.2節](#ch19-limits-interaction) | [3.2.1節](#ch19-observe-adws-config) |
| `MaxGroupOrMemberEntries` | 同上（既定ファイル未記載） | `5000` | `Get-ADGroupMember`・`Get-ADPrincipalGroupMembership`・`Get-ADAccountAuthorizationGroup` が返すメンバー・グループ数の最大件数 | [3.2節](#ch19-limits-interaction) | [3.2.1節](#ch19-observe-adws-config) |
| `MaxPageSize` | `Default Query Policy`（`lDAPAdminLimits`） | `1000` | DC が 1ページで返す最大オブジェクト数 | [3.2節](#ch19-limits-interaction) | [3.2.2節](#ch19-observe-query-policy) |
| `MaxQueryDuration` | 同上 | `120` 秒 | 1回の LDAP 検索の最大実行時間 | [3.2節](#ch19-limits-interaction) | [3.2.2節](#ch19-observe-query-policy) |
| `MaxTempTableSize` | 同上 | `10000` | ソートや複雑な検索で使う一時テーブルの最大行数 | [3.2節](#ch19-limits-interaction) | [3.2.2節](#ch19-observe-query-policy) |
| `MaxValRange` | 同上 | `1500` | 1回の LDAP 要求で返す複数値属性の最大値数 | [3.2節](#ch19-limits-interaction) | [3.2.2節](#ch19-observe-query-policy) |
| `-ResultPageSize` | PowerShell `ActiveDirectory` モジュール | `256` | コマンドレットが ADWS へ要求する 1ページあたりの件数 | [2.4節](#ch19-ops-design) | [4.3節](#ch19-observe-tcp-9389) |

<a id="ch19-hands-on" name="ch19-hands-on"></a>

## 4. 実機で確かめる：ADWS と LDAP の接続確立と切り分け

<a id="ch19-ho-tools" name="ch19-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

第4部の手順で使う構成を[図19-11](#figure-19-management-interfaces-adws-11)に示します。ドメイン `ad.example.com` に 2台のドメインコントローラーがあり、RSAT（`ActiveDirectory` PowerShell モジュール）を導入したメンバーサーバーから管理します。

<a id="figure-19-management-interfaces-adws-11" name="figure-19-management-interfaces-adws-11"></a>

![図19-11 第4部の手順で使う構成](../images/19-management-interfaces-adws-11.png)

**図19-11**　第4部の手順で使う構成

[図19-11](#figure-19-management-interfaces-adws-11)の各ホストの役割と、この部で使うツールおよび必要な権限は次の表のとおりです。

| ホスト名（例） | 役割 | 使うツール・機能 | 必要な権限 |
| --- | --- | --- | --- |
| `dc01` | ドメインコントローラー | PowerShell、`Get-Service`、`Get-WinEvent` | DC 上のローカル管理者（サービス・イベントログ参照） |
| `dc02` | 第2 ドメインコントローラー | 4.3節の既定ドライブ初期化で自動接続される応答先（コマンドの直接実行なし） | 通常のドメインユーザーまたは管理者（参照のみ） |
| `srv01` | メンバーサーバー（管理端末） | RSAT `ActiveDirectory` モジュール、`[ADSI]`、`Get-NetTCPConnection`、`Test-NetConnection`、`nltest` | ドメインユーザー（読み取り確認）または管理者（ファイアウォール試験時） |

[4.2節](#ch19-observe-adsi-rootdse)〜[4.3節](#ch19-observe-tcp-9389)の診断コマンドはすべて読み取り専用であり、ディレクトリ上に検証用オブジェクトを作成せず、OS の構成も変更しません。[4.4節](#ch19-observe-on-off-diagnosis)の TCP 9389 一時遮断の比較試験を試す場合のみ、次のように一時的なファイアウォール規則を作成し、確認後に必ず削除して元へ戻してください。

| 操作 | 影響範囲 | 戻し方 |
| --- | --- | --- |
| `srv01` で `dc01` 宛て送信側 TCP 9389 の一時遮断ルール（`Temp-Block-ADWS-DC01`）を作成 | `srv01` から `dc01` の ADWS への接続のみ遮断（他端末・他 DC・LDAP 389 へは影響なし） | `Remove-NetFirewallRule -DisplayName 'Temp-Block-ADWS-DC01'` でルールを削除し、ルールが残っていないこと（`False`）と `Get-ADDomain -Server dc01` の復旧を確認する |

<a id="ch19-observe-adsi-rootdse" name="ch19-observe-adsi-rootdse"></a>

### 4.2 ADSI による LDAP 389 直接接続（RootDSE）を確認する

ADWS（TCP 9389）を使わず、ADSI 経由で DC の LDAP（TCP 389）へ直接接続して `RootDSE` の属性を取得できることを確認します（[1.1節](#ch19-overview-paths)・[2.3節](#ch19-api-comparison)）。メンバーサーバーで次のコマンドを実行してください。

```powershell
$dse = [ADSI]'LDAP://dc01/RootDSE'
[pscustomobject]@{
  defaultNamingContext = $dse.defaultNamingContext[0]
  dnsHostName          = $dse.dnsHostName[0]
  ldapServiceName      = $dse.ldapServiceName[0]
  highestCommittedUSN  = $dse.highestCommittedUSN[0]
} | Format-List
```

<a id="ch19-screen-verify-19-03" name="ch19-screen-verify-19-03"></a>

![画面19-4 ADSI で DC の RootDSE へ LDAP 直接接続した出力](../images/captures/VERIFY-19-03.png)

**画面19-4**　ADSI で DC の RootDSE へ LDAP 直接接続した出力

[画面19-4](#ch19-screen-verify-19-03)の出力には、`[ADSI]` が TCP 389 の LDAP 通信だけで取得した 4つの `RootDSE` 属性が表示されています。RSAT の `ActiveDirectory` モジュールを読み込まなくても、ADWS を使わずに応答が返るため、PowerShell コマンドレットが失敗したときに、LDAP サービスが応答するかを最初に切り分ける手段として、そのまま使えます。

| 属性名 | 画面の読み方（例示ドメイン表記） | ここから分かること |
| --- | --- | --- |
| `defaultNamingContext` | `DC=ad,DC=example,DC=com` | DC が保持する既定のドメイン名前付けコンテキストの識別名 |
| `dnsHostName` | `DC01.ad.example.com` | 応答した DC 自身の FQDN |
| `ldapServiceName` | `ad.example.com:dc01$@AD.EXAMPLE.COM` | DC の LDAP サービス識別情報と Kerberos レルム |
| `highestCommittedUSN` | `232573`（環境により変動） | その DC でコミット済みの最新の更新シーケンス番号（USN） |

<a id="ch19-observe-tcp-9389" name="ch19-observe-tcp-9389"></a>

### 4.3 メンバーサーバーから DC への TCP 9389 確立セッションを確認する

メンバーサーバー上で `ActiveDirectory` モジュールのコマンドレットを実行した直後に、PowerShell プロセスから DC の TCP 9389 へ `Established` 状態の TCP 接続が張られることを確認します（[2.2節](#ch19-ps-module)・[2.4節](#ch19-ops-design)）。メンバーサーバーで次のコマンドを実行してください。

```powershell
Get-ADDomain -Server dc01 | Out-Null
Get-NetTCPConnection -RemotePort 9389 -State Established -ErrorAction SilentlyContinue |
  Select-Object LocalAddress,LocalPort,RemoteAddress,RemotePort,State,OwningProcess
```

<a id="ch19-screen-verify-19-05" name="ch19-screen-verify-19-05"></a>

![画面19-5 Get-ADDomain 実行後に確立された TCP 9389 セッション一覧](../images/captures/VERIFY-19-05.png)

**画面19-5**　Get-ADDomain 実行後に確立された TCP 9389 セッション一覧

[画面19-5](#ch19-screen-verify-19-05)の各接続エントリが示すように、同一の PowerShell プロセス（`OwningProcess : 5888`）から、`RemotePort : 9389` に対して`Established` 状態の接続が複数あります。明示的に `-Server dc01` を指定したコマンドの実行後でも、2つの異なる `RemoteAddress`（`10.10.10.11` と `10.10.10.12`）へ向けた TCP 9389 セッションが並行して残っています。モジュールの読み込み時に作られる既定の `AD:` ドライブが、DC Locator で選ばれた別の DC へ接続していることが、理由の一つと考えられます。`-Server` を省略したコマンドの要求先は、[2.2節](#ch19-ps-module)で述べた `-Server` の既定値の決まり方に従うため、直前の書き込み先と一致するとは限りません。複数 DC 環境で書き込み直後に読み取りを行うスクリプトでは、接続が複数の DC にまたがり得ることを前提として、`-Server` を一貫して固定してください。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `LocalAddress` / `LocalPort` | メンバーサーバーの IP / エフェメラルポート（例：`64046`〜`64050`） | 管理要求を発信しているメンバーサーバー側のエンドポイント |
| `RemoteAddress` | 2つの異なる DC の IP アドレス（`10.10.10.11`・`10.10.10.12`） | 明示指定した呼び出しに加え、既定の `AD:` ドライブの初期化などにより、複数の DC へ TCP 9389 の接続が残る |
| `RemotePort` | `9389` | すべての接続が ADWS の TCP 9389 へ向かっていることを示す |
| `State` | `Established` | WCF の `net.tcp` 接続が確立され、再利用可能な状態で保持されている |
| `OwningProcess` | `5888` | コマンドを実行した PowerShell プロセスの PID |

<a id="ch19-observe-on-off-diagnosis" name="ch19-observe-on-off-diagnosis"></a>

### 4.4 TCP 9389 遮断時のツール別挙動比較と切り分け手順

ファイアウォールで TCP 9389 を遮断した場合、または DC の `ADWS` サービスが停止した場合に、管理ツールごとの挙動がどう分かれるかを[図19-12](#figure-19-management-interfaces-adws-12)に示します（[1.1節](#ch19-overview-paths)、[第9章](09-network-firewall-architecture.md#ch09-overview)）。

<a id="figure-19-management-interfaces-adws-12" name="figure-19-management-interfaces-adws-12"></a>

![図19-12 TCP 9389遮断時の管理ツール別挙動比較（ON／OFF）](../images/19-management-interfaces-adws-12.png)

**図19-12**　TCP 9389遮断時の管理ツール別挙動比較（ON／OFF）

[図19-12](#figure-19-management-interfaces-adws-12)の状態 A（TCP 9389 許可）では、`Get-ADDomain -Server dc01`、`[ADSI]"LDAP://dc01/RootDSE"`、`nltest /dsgetdc:ad.example.com` の3つの経路すべてが成功します。一方、状態 B（TCP 9389 遮断または ADWS 停止）では、`Get-ADDomain` だけが `Unable to contact the server`（`ADServerDownException`）で失敗します。`[ADSI]` は TCP 389 を使うため、成功し続けます。`nltest` は、DNS の [SRV](../GLOSSARY.md#term-srv) 照会と LDAP の UDP ping（UDP 389）で DC を探すため、やはり成功し続けます。

この挙動差と、`-Server` を省略したときの別 DC への自動フェイルオーバーを、メンバーサーバー上で 1台目の DC 宛ての送信 TCP 9389 だけを一時的に遮断して確かめます。管理者権限の PowerShell から次のコマンドを実行し、末尾で必ず一時ルールを削除して元の状態へ戻してください。次のコードは、遮断先 DC の IP アドレスを名前解決で求め、`try`／`finally` で、途中で失敗しても一時ルールを削除します。

```powershell
# 1. dc01 の IP アドレスを名前から求め、宛ての送信 TCP 9389 のみを一時的に遮断する
$n = 'Temp-Block-ADWS-DC01'
$dc01Ip = (Resolve-DnsName 'dc01.ad.example.com' -Type A).IPAddress
try {
    New-NetFirewallRule -DisplayName $n -Direction Outbound -Protocol TCP -RemotePort 9389 -RemoteAddress $dc01Ip -Action Block |
      Select-Object DisplayName, Direction, Action

    # 2. TCP 9389 と TCP 389 の到達性を並べて確認する
    "TCP 9389 -> dc01 : " + (Test-NetConnection dc01 -Port 9389 -WarningAction SilentlyContinue).TcpTestSucceeded
    "TCP  389 -> dc01 : " + (Test-NetConnection dc01 -Port 389  -WarningAction SilentlyContinue).TcpTestSucceeded

    # 3. dc01 を明示指定した ADWS 呼び出しは失敗する
    try {
      Get-ADDomain -Server dc01 | Out-Null
    } catch {
      "Get-ADDomain -Server dc01 : $($_.Exception.Message)"
    }

    # 4. TCP 389 の ADSI 直接接続と DC Locator は成功し続ける
    "[ADSI] RootDSE on dc01:389 : " + ([ADSI]'LDAP://dc01.ad.example.com/RootDSE').defaultNamingContext
    nltest /dsgetdc:ad.example.com | Select-String 'DC:'

    # 5. -Server を省略すると別の DC（dc02）の TCP 9389 へ自動フェイルオーバーして成功する
    "Get-ADDomain (no -Server) : " + (Get-ADDomain).DNSRoot
    Get-NetTCPConnection -OwningProcess $PID -RemotePort 9389 |
      Select-Object RemoteAddress, RemotePort, State |
      Format-Table -AutoSize
}
finally {
    # 6. 後片付け：一時ファイアウォール規則を削除し、残存していないことを確認する
    Remove-NetFirewallRule -DisplayName $n -ErrorAction SilentlyContinue
    "temporary rule still present : " + [bool](Get-NetFirewallRule -DisplayName $n -ErrorAction SilentlyContinue)
}
```

<a id="ch19-screen-verify-19-06" name="ch19-screen-verify-19-06"></a>

![画面19-6 1台目の DC 宛て TCP 9389 一時遮断時のツール別挙動比較と別 DC への自動フェイルオーバー](../images/captures/VERIFY-19-06.png)

**画面19-6**　1台目の DC 宛て TCP 9389 一時遮断時のツール別挙動比較と別 DC への自動フェイルオーバー

[画面19-6](#ch19-screen-verify-19-06)では、同じ DC に対して TCP 9389 だけを遮断した状態で、通信経路ごとの成否と自動フェイルオーバーがはっきりと分かれています。

| 確認項目 | 画面の出力 | 読み方 |
| --- | --- | --- |
| `Test-NetConnection`（9389 / 389） | `TCP 9389 -> dc01 : False`・`TCP 389 -> dc01 : True` | LDAP（389）は疎通したまま ADWS（9389）だけが遮断された状態 |
| `Get-ADDomain -Server dc01` | `Unable to contact the server. ... it does not have the Active Directory Web Services running.` | `-Server` で `dc01` を固定しているため ADWS 接続が即座に失敗する |
| `[ADSI] RootDSE`・`nltest /dsgetdc` | `DC=ad,...` と応答 DC（`\\DC02...`）が返る | TCP 389 の LDAP と DC Locator は TCP 9389 遮断の影響を受けない |
| `Get-ADDomain`（`-Server` 省略）と `Get-NetTCPConnection` | ドメイン名が返り、`10.10.10.12` の `9389` が `Established` | `-Server` 未指定時は別の DC（`dc02`）の ADWS へ自動フェイルオーバーして成功する |
| `Remove-NetFirewallRule` 後 | `temporary rule still present : False` | 一時遮断ルールが削除され、元の通信状態へ戻ったことを確認 |

実運用の障害時にどの層で止まっているかを数秒で切り分けるには、管理端末から次の読み取り専用コマンドを順に実行してください。

```powershell
# 1. 3 つの通信経路（ADWS 9389・LDAP 389・LDAPS 636）の TCP 到達性を並べて確認する
9389, 389, 636 | ForEach-Object {
  Test-NetConnection -ComputerName dc01.ad.example.com -Port $_ |
    Select-Object ComputerName, RemotePort, TcpTestSucceeded
}

# 2. ADWS を通さずに LDAP 389 だけで RootDSE が返るか確認する
([ADSI]'LDAP://dc01.ad.example.com/RootDSE').dnsHostName

# 3. DC Locator が ADWS を動かしている DC を検出できるか確認する（どの DC でも ADWS が動いていなければ 1355 ERROR_NO_SUCH_DOMAIN）
nltest /dsgetdc:ad.example.com /ws /force

# 4. DC 側の ADWS サービス状態と直近の ADWS イベントログを確認する（DC 上または WinRM 経由）
Invoke-Command -ComputerName dc01.ad.example.com -ScriptBlock {
  Get-Service ADWS | Select-Object Name, Status, StartType
  Get-WinEvent -LogName 'Active Directory Web Services' -MaxEvents 10 |
    Select-Object TimeCreated, Id, LevelDisplayName, Message
}
```

TCP 389 が `True` で TCP 9389 だけが `False` なら、ファイアウォール遮断か DC 上の `ADWS` サービス停止が原因です。TCP 9389 も `True` なのにコマンドレットが失敗する場合は、DC の `Active Directory Web Services` イベントログで、`1202`（ADWS がディレクトリインスタンスをサービスできず再試行している）が記録されていないかを確認してください[[15]](#ch19-ref-15)。例外の種類からも、原因の層を絞り込めます。

| 例外・エラー | 考えられる原因 |
| --- | --- |
| `ADServerDownException` | TCP 9389 の到達不能、または ADWS 停止 |
| `ADIdentityNotFoundException` | 複製遅延、または `-SearchBase` の誤り |
| `TimeoutException` | 2分上限（`OperationTimeout` または `MaxQueryDuration`）への到達 |
| サイズ超過エラー | `MaxGroupOrMemberEntries`（既定 5,000）への到達 |

例外名と上の 4手順を組み合わせれば、ネットワーク・ADWS・LDAP ポリシー・権限のどこで止まったかを短時間で特定できます。

経路の確認からサービス状態、二層の上限、偽装権限と監査ログまでを 4段階で追う切り分けの全体像を[図19-13](#figure-19-management-interfaces-adws-13)に示します。

<a id="figure-19-management-interfaces-adws-13" name="figure-19-management-interfaces-adws-13"></a>

![図19-13 AD 管理インターフェイスと ADWS 切り分けの全体マップ](../images/19-management-interfaces-adws-13.png)

**図19-13**　AD 管理インターフェイスと ADWS 切り分けの全体マップ

[図19-13](#figure-19-management-interfaces-adws-13)のとおり、原因は 4段階で絞り込みます。まず TCP 9389・389・636 と RPC の到達性から通信経路を切り分けます。次に、ADWS サービスの状態とイベントログ、接続先 DC の固定を確認します。続いて、`exe.config` と `lDAPAdminLimits` の二層の上限と、フィルターの最適化を確認します。最後に、偽装された権限と、イベント `4662`・`5136` の監査ログを確認します。

<a id="ch19-summary" name="ch19-summary"></a>

## まとめ

ツールごとにどの通信経路を使うかと、ADWS・LDAP クエリポリシーの二層の上限を知っておくと、運用設計の判断と障害の切り分けができます。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| なぜ `ldp.exe` や ADUC が動くのに `Get-ADUser` や ADAC だけが失敗するか | `ldp.exe` や ADUC は TCP 389・636 の LDAP へ直接接続するのに対し、PowerShell `ActiveDirectory` モジュールと ADAC は TCP 9389 の ADWS を経由するためです。ADWS は呼び出し元トークンを偽装してローカル LDAP や SAMR へ変換します | [2.1 管理経路の分担と ADWS のローカル変換](#ch19-adws-architecture)、[3.3 偽装による権限評価と監査ログ・ADWS イベントログ](#ch19-security-auditing) |
| PowerShell の `-Filter`・`-LDAPFilter` と `Where-Object` は何が違うか | `-Filter` や `-LDAPFilter` は DC 側でインデックスを使って絞り込むのに対し、`-Filter *` と `Where-Object` は全件を ADWS 経由で転送してからクライアント側で破棄します | [2.2 PowerShell ActiveDirectory モジュールの動作とフィルター変換](#ch19-ps-module) |
| RSAT を入れられない環境や ADWS 障害時・高スループット連携では何を使うか | 軽量な読み取りや ADWS 非依存の切り分けには ADSI（`[ADSI]` / `DirectorySearcher`）、高度な LDAP 拡張制御や非同期処理には `System.DirectoryServices.Protocols`、一括投入には `ldifde` を使います | [2.3 ADSI・System.DirectoryServices.Protocols・一括入出力 CLI の比較](#ch19-api-comparison) |
| 自動化スクリプトの負荷と書き込み直後の未検出エラーをどう防ぐか | 必要な属性だけを `-Properties` で指定し、`-ResultPageSize` / `-ResultSetSize` を適切に設定したうえで、同一の書き込み可能 DC の FQDN を `-Server` に固定します | [2.4 運用スクリプトで性能と整合性を保つ設計](#ch19-ops-design)、[4.3 メンバーサーバーから DC への TCP 9389 確立セッションを確認する](#ch19-observe-tcp-9389) |
| 5,000件超のグループ展開エラーや 2分での検索タイムアウトの原因は何か | 5,000件超の `Get-ADGroupMember` 失敗は ADWS 内部の `MaxGroupOrMemberEntries`（既定 `5000`）が原因です。2分でのタイムアウトは ADWS の `OperationTimeout`（2分）と DC の `Default Query Policy` の `MaxQueryDuration`（120秒）の二層上限が関係します | [3.2 ADWS 構成ファイルの上限と Default Query Policy の相互作用](#ch19-limits-interaction) |

<a id="ch19-related" name="ch19-related"></a>

関係する章は次のとおりです。

| 内容 | 章 |
| --- | --- |
| SAMR・LSARPC・DRSUAPI などの RPC インターフェイスと動的ポート | [第8章 2.6節](08-rpc.md#ch08-ad-interfaces)、[第8章 2.7節](08-rpc.md#ch08-firewall-ports) |
| TCP 9389 を含む管理セグメント間のファイアウォール設計と遮断時の影響 | [第9章 4.3節](09-network-firewall-architecture.md#ch09-observe-adws-block) |
| LDAP フィルター評価、ページングと範囲取得、クエリポリシー、ADWS と LDAP の待ち受け比較 | [第17章 2.4節](17-directory-search.md#ch17-filter-evaluation)、[第17章 2.9節](17-directory-search.md#ch17-paging-and-range)、[第17章 3.3節](17-directory-search.md#ch17-query-limits)、[第17章 2.1.4節](17-directory-search.md#ch17-observe-adws-vs-ldap-listeners) |
| LDAP の保護層と LDAPS・Simple Authentication and Security Layer（SASL）暗号化の違い | [第18章 2.3節](18-ldap-security.md#ch18-protection-layers) |
| ADWS が仲介対象とする AD LDS インスタンスの構成 | [第21章 2.2節](21-ad-lds.md#ch21-instances-and-sets) |
| ADWS 経由の操作が偽装によって記録される監査イベント 4662・5136 | [第67章 2.5節](67-security-audit-logs.md#ch67-ds-access-changes) |
| 高負荷検索の[イベント 1644](../GLOSSARY.md#term-ldap-event-1644) と運用ログの調査手順 | [第71章 2.5節](71-ad-operational-event-logs.md#ch71-search-ldap) |

[第20章](20-service-publication-spn.md#ch20-overview)では、接続先を公開する[サービス接続ポイント](../GLOSSARY.md#term-scp)（SCP）と、Kerberos 認証で相手を特定するサービスプリンシパル名（SPN）の仕組みを説明します。

<a id="ch19-references" name="ch19-references"></a>

## 参考資料

- [1] <a id="ch19-ref-1" name="ch19-ref-1"></a>Microsoft Learn, Active Directory Web Services (ADWS) Overview, https://learn.microsoft.com/previous-versions/windows/it-pro/windows-server-2008-R2-and-2008/dd391908(v=ws.10)
- [2] <a id="ch19-ref-2" name="ch19-ref-2"></a>Microsoft Learn, Service overview and network port requirements for Windows, https://learn.microsoft.com/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [3] <a id="ch19-ref-3" name="ch19-ref-3"></a>Microsoft Learn, [MS-WSDS]: Web Services for Directory Services Protocol, https://learn.microsoft.com/openspecs/windows_protocols/ms-wsds/742694f3-2135-445e-a6b4-828312516e20
- [4] <a id="ch19-ref-4" name="ch19-ref-4"></a>Microsoft Learn, [MS-ADDM]: Active Directory Data Model, https://learn.microsoft.com/openspecs/windows_protocols/ms-addm/25750312-9072-472d-b65b-d71934603363
- [5] <a id="ch19-ref-5" name="ch19-ref-5"></a>Microsoft Learn, [MS-ADCAP]: Active Directory Web Services: Custom Action Protocol, https://learn.microsoft.com/openspecs/windows_protocols/ms-adcap/e2323254-7189-42b0-9a79-22792c8724e4
- [6] <a id="ch19-ref-6" name="ch19-ref-6"></a>Microsoft Learn, [MC-NMF]: .NET Message Framing Protocol, https://learn.microsoft.com/openspecs/windows_protocols/mc-nmf/dc1b0492-5d4d-4d6e-917f-e65301e6b3f0
- [7] <a id="ch19-ref-7" name="ch19-ref-7"></a>Microsoft Learn, [MS-NNS]: .NET NegotiateStream Protocol, https://learn.microsoft.com/openspecs/windows_protocols/ms-nns/0a908021-d2c7-4d75-9d8c-823a83029886
- [8] <a id="ch19-ref-8" name="ch19-ref-8"></a>Microsoft Learn, View and set Lightweight Directory Access Protocol (LDAP) policy in Active Directory by using Ntdsutil.exe, https://learn.microsoft.com/troubleshoot/windows-server/active-directory/view-set-ldap-policy-using-ntdsutil
- [9] <a id="ch19-ref-9" name="ch19-ref-9"></a>Microsoft Learn, ActiveDirectory Module (PowerShell), https://learn.microsoft.com/powershell/module/activedirectory/
- [10] <a id="ch19-ref-10" name="ch19-ref-10"></a>Microsoft Learn, LdapConnection Class (System.DirectoryServices.Protocols), https://learn.microsoft.com/dotnet/api/system.directoryservices.protocols.ldapconnection
- [11] <a id="ch19-ref-11" name="ch19-ref-11"></a>Microsoft Learn, Active Directory Service Interfaces (ADSI), https://learn.microsoft.com/windows/win32/adsi/active-directory-service-interfaces-adsi
- [12] <a id="ch19-ref-12" name="ch19-ref-12"></a>Microsoft Learn, Ldifde / Csvde command-line reference, https://learn.microsoft.com/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/cc731033(v=ws.11)
- [13] <a id="ch19-ref-13" name="ch19-ref-13"></a>Microsoft Learn, 5136(S): A directory service object was modified, https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-5136
- [14] <a id="ch19-ref-14" name="ch19-ref-14"></a>Microsoft Learn, PowerShell 7 module compatibility in Windows Server 2025, https://learn.microsoft.com/en-us/powershell/windows/module-compatibility?view=windowsserver2025-ps
- [15] <a id="ch19-ref-15" name="ch19-ref-15"></a>Microsoft Learn, Virtualized Domain Controller Troubleshooting, https://learn.microsoft.com/windows-server/identity/ad-ds/manage/virtual-dc/virtualized-domain-controller-troubleshooting
- [16] <a id="ch19-ref-16" name="ch19-ref-16"></a>Microsoft Learn, Change a Windows Active Directory and LDS user password through LDAP, https://learn.microsoft.com/troubleshoot/windows-server/active-directory/change-windows-active-directory-user-password
- [17] <a id="ch19-ref-17" name="ch19-ref-17"></a>Microsoft Learn, How to set a user's password with Ldifde, https://learn.microsoft.com/troubleshoot/windows-server/active-directory/set-user-password-with-ldifde
- [18] <a id="ch19-ref-18" name="ch19-ref-18"></a>Microsoft Learn, Get-ADUser, https://learn.microsoft.com/powershell/module/activedirectory/get-aduser

[前の章：第18章](18-ldap-security.md)｜[目次](../README.md#章一覧)｜[次の章：第20章](20-service-publication-spn.md)
