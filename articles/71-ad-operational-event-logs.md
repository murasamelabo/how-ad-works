# Active Directory 運用イベントログの仕組み

[前の章：第70章](70-troubleshooting-diagnostics.md)｜[目次](../README.md#章一覧)｜[次の章：第72章](72-non-windows-integration.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と、Windows 11 24H2 以降のクライアントです。Windows Server 2016／2019／2022 との違いも扱います[[1]](#ch71-ref-1)[[2]](#ch71-ref-2)[[3]](#ch71-ref-3)。

<a id="ch71-key-points" name="ch71-key-points"></a>

**この章のキーポイント**

- Active Directory（AD）の運用イベントは `Directory Service`、`DFS Replication`、`DNS Server`、`System`（[Netlogon](../GLOSSARY.md#term-netlogon)、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）、[Security Accounts Manager](../GLOSSARY.md#term-sam)（SAM）、[Windows Time](../GLOSSARY.md#term-w32time)）、各種 `Operational` ログに分かれています。症状の原因となる層によって最初に見るログが決まります。
- `Directory Service` ログの詳細度はレジストリ `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` の各値（0〜5）で制御されます。1644（高負荷検索）や 2889（未署名バインドの個別記録）は既定のレベル 0 では出ないため、調査時だけ上げて、終了後に必ず 0 へ戻してください。
- 1つの障害は複数のログと診断コマンドに痕跡を残します。複製障害なら `Directory Service` のイベント（1311・1865・1925・1113 など）と `repadmin /showrepl` を、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）未適用なら `GroupPolicy/Operational` の同じ `ActivityId` と `System` の 1058・1030 を組み合わせて読みます。
- Windows Server 2025 の機密属性の非暗号化 [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）アクセス保護（3076〜3081）に加え、更新プログラムによって NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）拡張監査（4020〜4023・4030〜4033、Windows Server 2019 以降）と KDC の RC4 関連イベント（201〜209、KB5073381 以降）が加わり、セキュリティ移行の判断に直結する運用イベントが増えました。

**目次**

- [1. 概要：AD 運用イベントログとは何か](#ch71-overview)
  - [1.1 AD 運用イベントログとは何か](#ch71-overview-map)
  - [1.2 チャネル分割とオンデマンド診断レベルのメリット](#ch71-ov-why)
  - [1.3 全体像](#ch71-overview-relation)
- [2. 基本：各機構の運用ログと主要イベントの読み方](#ch71-basics)
  - [2.1 Directory Service ログと診断ログのレベル](#ch71-ds-log)
  - [2.2 データベースと起動の記録](#ch71-db-startup)
  - [2.3 複製の記録](#ch71-replication)
  - [2.4 SYSVOL の複製の記録](#ch71-sysvol-dfsr)
  - [2.5 検索と LDAP の保護の記録](#ch71-search-ldap)
  - [2.6 DC の検出とセキュアチャネルの記録](#ch71-netlogon)
  - [2.7 Kerberos と証明書の記録](#ch71-kdc)
  - [2.8 NTLM の記録](#ch71-ntlm-op)
  - [2.9 操作マスターと RID の記録](#ch71-rid-fsmo)
  - [2.10 時刻、DNS、グループポリシーの記録](#ch71-time-dns-gpo)
  - [2.11 状態の確認に使う値とコマンド](#ch71-overview-observations)
- [3. 詳細：運用イベント辞書・診断レベル・1644しきい値とバージョン差](#ch71-details)
  - [3.1 運用のイベントの辞書](#ch71-event-dictionary)
  - [3.2 診断ログのレベルの項目と既定](#ch71-diag-items)
  - [3.3 1644 の欄としきい値](#ch71-1644-thresholds)
  - [3.4 設定値・既定値・上限の一覧](#ch71-values)
  - [3.5 Windows Server 2025 と最近の更新での違い](#ch71-ws2025-diff)
- [4. 実機で確かめる：運用ログと診断レベルによる動作の違い](#ch71-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch71-ho-tools)
  - [4.2 KCC のトポロジー記録を確認する](#ch71-observe-kcc)
  - [4.3 パーティションごとの最終バックアップ時刻とイベント 2089 を確認する](#ch71-observe-showbackup-2089)
  - [4.4 負荷の高い検索のイベント 1644 を確認する](#ch71-observe-1644)
  - [4.5 LDAP 保護の 2888 と機密属性の 3079 を確認する](#ch71-observe-ldap-prot)
  - [4.6 KDC の System ログを確認する](#ch71-observe-kdc)
  - [4.7 NTLM Operational ログを確認する](#ch71-observe-ntlm-op)
  - [4.8 RID・時刻・DNS Server の記録を確認する](#ch71-observe-rid-time-dns)
  - [4.9 グループポリシー処理の流れを Operational ログで確認する](#ch71-observe-gpo-op)
  - [4.10 SYSVOL の DFSR の状態とログを確認する](#ch71-observe-dfsr)
  - [4.11 セキュアチャネルと Netlogon の記録を確認する](#ch71-observe-netlogon)
  - [4.12 受信複製の停止によるエラーとログを確認する](#ch71-observe-repl-stop)
- [まとめ](#ch71-summary)
- [参考資料](#ch71-references)

<a id="ch71-overview" name="ch71-overview"></a>

## 1. 概要：AD 運用イベントログとは何か

<a id="ch71-overview-map" name="ch71-overview-map"></a>

### 1.1 AD 運用イベントログとは何か

AD の日常運用では、複製エラー、[SYSVOL](../GLOSSARY.md#term-sysvol) の不整合、LDAP の高負荷、[セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)切れ、GPO の未適用といったサービスの稼働異常が起きます。これらの内部状態と異常を機構ごとのチャネルへ記録する仕組みが AD の運用イベントログです[[1]](#ch71-ref-1)[[4]](#ch71-ref-4)[[5]](#ch71-ref-5)。

AD の運用と調査で参照する記録は性質ごとに分かれます。NTDS・Netlogon・分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）・[Domain Name System](../GLOSSARY.md#term-dns)（DNS）・KDC・Windows Time（W32Time）・[グループポリシー](../GLOSSARY.md#term-group-policy)など各サービスの稼働状態や内部異常を記録するのが運用イベントログです。これに対し、誰がいつ認証し、特権操作をし、ディレクトリを変更したかというセキュリティ証跡は `Security` ログの監査基盤（[第67章](67-security-audit-logs.md#ch67-overview)）に記録されます。症状やエラーコードから原因の層を切り分ける順序は[第70章](70-troubleshooting-diagnostics.md#ch70-overview)の手順で決め、その層に当たるこの章のログで確認先を絞ります。

[AD DS](../GLOSSARY.md#term-ad-ds) を支えるサービスは多層に分かれているため、運用ログも単一のチャネルには集約されません[[1]](#ch71-ref-1)[[4]](#ch71-ref-4)[[5]](#ch71-ref-5)。どの機構がどのチャネルに記録するかは[図71-1](#figure-71-ad-operational-event-logs-01)と次の表のとおりです。

<a id="figure-71-ad-operational-event-logs-01" name="figure-71-ad-operational-event-logs-01"></a>

![図71-1 Active Directory に関係する運用イベントログの地図](../images/71-ad-operational-event-logs-01.png)

**図71-1**　Active Directory に関係する運用イベントログの地図

[図71-1](#figure-71-ad-operational-event-logs-01)のとおり、Active Directory の運用イベントは、ディレクトリと複製、SYSVOL、DNS、認証と基盤サービス、ポリシーと NTLM 詳細の5つの機能ごとに、別のイベントログチャネルへ記録されます。記録される機器も、[DC](../GLOSSARY.md#term-dc)・メンバー・クライアントに分かれます。

| ログ名 | 主なプロバイダー／ソース | 記録する機構 | 主な記録先 |
| --- | --- | --- | --- |
| `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService`（`NTDS General`／`NTDS Replication`／`NTDS KCC`／`NTDS LDAP`／`NTDS ISAM` など） | データベース、複製、知識整合性チェッカー（[KCC](../GLOSSARY.md#term-kcc)）、LDAP 検索と保護、スキーマ | ドメインコントローラー（DC） |
| `DFS Replication` | `DFSR` | SYSVOL の複製、初期化、停止、古い内容の上書きの防止 | DC |
| `DNS Server` | `Microsoft-Windows-DNS-Server-Service` | [AD 統合ゾーン](../GLOSSARY.md#term-ad-integrated-zone)の読み込み・更新・エラー | DNS を持つ DC |
| `System` | `NETLOGON`、`Microsoft-Windows-Kerberos-Key-Distribution-Center`、`Microsoft-Windows-Directory-Services-SAM`、`Microsoft-Windows-Time-Service` | セキュアチャネル、DC 検出、KDC、[相対識別子](../GLOSSARY.md#term-rid)（RID）プール、時刻同期 | DC・メンバー・クライアント |
| `Microsoft-Windows-NTLM/Operational` | `Microsoft-Windows-NTLM`、`Microsoft-Windows-Security-Netlogon`（DC 側の 4030〜4033・8004） | NTLM 拡張監査（4020〜4023・4030〜4033）、Restrict NTLM（8001〜8004） | クライアント・サーバー・DC |
| `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | GPO 処理の開始・DC 検出・適用一覧・拡張処理時間・完了 | クライアント・メンバー・DC |

運用イベントログの仕組みは、次の作業で必要になります。

- **運用**：複製停止・SYSVOL 未公開・セキュアチャネル破損・GPO 処理遅延の原因を、サービス固有のイベント ID と診断コマンドから特定する。
- **セキュリティ**：未署名 [LDAP バインド](../GLOSSARY.md#term-ldap-bind)、チャネルバインディング違反、機密属性への非暗号化アクセス、NTLM 依存を運用ログから洗い出す。
- **移行と変更**：Windows Server 2025 への移行や RC4／NTLM 削減の前に、影響を受けるクライアントとサービスを運用イベントで棚卸しする。

<a id="ch71-ov-why" name="ch71-ov-why"></a>

### 1.2 チャネル分割とオンデマンド診断レベルのメリット

AD の運用イベントは、サービスごとの専用チャネル分割と既定レベル `0` の診断制御で次の要件を満たします[[1]](#ch71-ref-1)[[4]](#ch71-ref-4)[[6]](#ch71-ref-6)。

- データベース複製、SYSVOL ファイル複製、DNS、認証、グループポリシーという独立したサービスごとに、ログの保持容量と検索性を分離できること
- 平常時の DC は重大なエラーと最小限の定常記録だけを残すこと（検索やバインドの詳細イベントを毎回書き出すと、CPU とディスク I/O の負荷が増え、重要なエラーが短時間で上書きされるため）
- 原因調査が必要なときだけ、NTDS サービスを再起動せずに特定カテゴリの詳細記録を即時有効化できること

この設計では、運用と調査で次の課題に対処する必要があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| チャネルと記録先の分散 | 症状の層に応じて DC・メンバー・クライアントの適切なチャネルを選ぶ | 運用ログの地図と層別の確認順（[1.1節](#ch71-overview-map)・[1.3節](#ch71-overview-relation)・[2.1節](#ch71-ds-log)〜[2.10節](#ch71-time-dns-gpo)） |
| 既定レベル `0` と既定約 1 MB 容量の制約 | 調査前にログ容量を拡張し、必要な項目だけ引き上げて終了後に必ず `0` へ戻す | `NTDS\Diagnostics`（27項目）、[イベント 1644](../GLOSSARY.md#term-ldap-event-1644) しきい値（[2.1.1節](#ch71-overview-diag-levels)・[3.2節](#ch71-diag-items)・[3.3節](#ch71-1644-thresholds)） |
| [AD 複製](../GLOSSARY.md#term-ad-replication)と SYSVOL 複製の別系統 | `Directory Service` と `DFS Replication` を分けて確認し、状態遷移を追う | `repadmin`・KCC／Replication イベント、DFSR イベントと `Get-DfsrState`（[2.3節](#ch71-replication)・[2.4節](#ch71-sysvol-dfsr)） |
| 移行・強化イベントを見分ける | [LDAP 署名](../GLOSSARY.md#term-ldap-signing)・チャネルバインディングトークン（[CBT](../GLOSSARY.md#term-ldap-channel-binding)）・機密属性・RC4・NTLM 拡張監査の記録条件と OS 差を見分ける | `2886〜2889`・`3039〜3041`・`3074〜3081`・`201〜209`・`4020〜4033`（[2.5節](#ch71-search-ldap)・[2.7節](#ch71-kdc)・[2.8節](#ch71-ntlm-op)・[3.5節](#ch71-ws2025-diff)） |
| 過去ログと現在状態の突き合わせ | ログ上のエラーが現在も継続中かを診断コマンドで確かめる | `repadmin`、`Get-DfsrState`、`nltest`、`ActivityId` 追跡（[2.11節](#ch71-overview-observations)） |

<a id="ch71-overview-relation" name="ch71-overview-relation"></a>

### 1.3 全体像

[第70章](70-troubleshooting-diagnostics.md#ch70-overview)の切り分け層に沿って、どの層でどの運用イベントログチャネルを開くかの順序を[図71-2](#figure-71-ad-operational-event-logs-03)に示します。

<a id="figure-71-ad-operational-event-logs-03" name="figure-71-ad-operational-event-logs-03"></a>

![図71-2 症状の切り分け層から運用イベントログを選ぶ順序](../images/71-ad-operational-event-logs-03.png)

**図71-2**　症状の切り分け層から運用イベントログを選ぶ順序

[図71-2](#figure-71-ad-operational-event-logs-03)のとおり、障害調査では名前解決・時刻とリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）の基盤から始め、複製・SYSVOL、認証・LDAP 保護、LDAP 検索・GPO の順に確認対象のチャネルを広げます。イベント本文だけで判断せず、現在のサービス状態や複製結果を示すコマンドと突き合わせることで、過去の単発エラーと継続中の障害を区別できます。

<a id="ch71-basics" name="ch71-basics"></a>

## 2. 基本：各機構の運用ログと主要イベントの読み方

<a id="ch71-ds-log" name="ch71-ds-log"></a>

### 2.1 Directory Service ログと診断ログのレベル

DC の `Directory Service` ログには、イベントプロバイダー `Microsoft-Windows-ActiveDirectory_DomainService` が AD DS の内部動作を記録します[[1]](#ch71-ref-1)。イベントビューアー上では NTDS General・NTDS Replication・NTDS KCC・NTDS LDAP・NTDS ISAM・NTDS Security などのカテゴリ／ソースとして表示されます。同じチャネルにデータベース、複製、トポロジー、LDAP のイベントが混在するため、PowerShell やイベントビューアーでは「イベント ID」または「タスクカテゴリ」で絞って読みます。主要ソースの分担を[図71-3](#figure-71-ad-operational-event-logs-04)に示します。

<a id="figure-71-ad-operational-event-logs-04" name="figure-71-ad-operational-event-logs-04"></a>

![図71-3 Directory Service ログ内の主要ソースと担当領域](../images/71-ad-operational-event-logs-04.png)

**図71-3**　Directory Service ログ内の主要ソースと担当領域

[図71-3](#figure-71-ad-operational-event-logs-04)に示した5つの領域（NTDS ISAM、NTDS Replication、NTDS KCC、LDAP Interface、NTDS General／Field Engineering）が `Directory Service` ログに集約され、それぞれ対応する代表的なイベント ID を記録します。

<a id="ch71-overview-diag-levels" name="ch71-overview-diag-levels"></a>

#### 2.1.1 診断ログのレベル

`Directory Service` ログは、通常の既定値（レベル `0`）では重大なエラーや起動・停止など最小限のイベントだけを記録します[[1]](#ch71-ref-1)。詳細な原因調査のために `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` の各エントリの値を `1`〜`5` に引き上げると、再起動なしで即座に詳細なイベントが出力されるようになります[[1]](#ch71-ref-1)。レベルと記録量の関係を[図71-4](#figure-71-ad-operational-event-logs-02)に示します。

<a id="figure-71-ad-operational-event-logs-02" name="figure-71-ad-operational-event-logs-02"></a>

![図71-4 NTDS 診断ログのレベルと出力されるイベントの増え方](../images/71-ad-operational-event-logs-02.png)

**図71-4**　NTDS 診断ログのレベルと出力されるイベントの増え方

[図71-4](#figure-71-ad-operational-event-logs-02)が示すように、診断レベルを引き上げるにつれてログ量と CPU／I/O 負荷が増えます。診断レベルの意味は項目ごとに違います。既定の `0`（None）は重大なイベントとエラーだけを記録し、`1`（Minimal）は主要な処理ごとに 1 件程度の高レベルのイベントを加え、`3`（Extensive）は処理段階の詳細を、`5`（Internal）はデバッグ文字列と構成変更を含むすべてのイベントを記録します[[1]](#ch71-ref-1)。値を上げた項目で初めて出るイベントがあります。`16 LDAP Interface Events` は `2` で署名なし・平文の単純バインドの個別記録 2889 を、`27 PDC Password Update Notifications` は `4`（Verbose）でプライマリドメインコントローラー（PDC）パスワード更新通知の成功通知 3035・3037（エラー時の警告 3036・3038 とは区別）を、`15 Field Engineering` は `5` で高負荷検索の 1644 を記録します。レベルを上げたまま放置すると `Directory Service` ログ（既定約 1 MB）が数分で上書きされるため、調査が終わったら必ず `0` に戻してください[[1]](#ch71-ref-1)。

<a id="ch71-observe-log-list" name="ch71-observe-log-list"></a>

#### 2.1.2 AD に関係するログの一覧と大きさの表示

各運用ログチャネルの有効状態・記録件数・最大サイズ（MB）は、イベントビューアー（**Windows Logs** の `Security`・`System`、**Applications and Services Logs** の `Directory Service`・`DFS Replication`・`DNS Server`・`Microsoft\Windows\NTLM\Operational`・`Microsoft\Windows\GroupPolicy\Operational`）または `Get-WinEvent -ListLog` で確認できます。

```powershell
'Security', 'System', 'Directory Service', 'DFS Replication', 'DNS Server',
'Microsoft-Windows-NTLM/Operational', 'Microsoft-Windows-GroupPolicy/Operational' |
  ForEach-Object { Get-WinEvent -ListLog $_ -ErrorAction SilentlyContinue } |
  Select-Object LogName, IsEnabled, RecordCount, @{ n = 'MaxMB'; e = { [math]::Round($_.MaximumSizeInBytes / 1MB, 1) } } |
  Format-Table -AutoSize
```

出力は、ログ名ごとの `IsEnabled`、`RecordCount`、`MaxMB` です。`Directory Service` と `Microsoft-Windows-NTLM/Operational` の最大サイズは既定で約 1 MB です（[3.4節](#ch71-values)）。`Directory Service` は、診断レベルを上げる前に上限を広げてください（手順は[4.1節](#ch71-ho-tools)）。

| 出力列 | 確認する点 |
| --- | --- |
| `LogName` | 対象の運用ログチャネル名 |
| `IsEnabled` | チャネルが `True`（有効）になっているか |
| `RecordCount` | 現在保持しているイベント件数 |
| `MaxMB` | 最大サイズ（MB）。`Directory Service` が約 1 MB のときは、診断レベル引き上げ前に拡張する |

さらに詳しく：[3.2 診断ログのレベルの項目と既定](#ch71-diag-items)

実機で確かめる：[3.2.1 NTDS 診断ログの現在値の表示](#ch71-observe-ntds-diag)、[4.1 道具、権限、状態を変える操作の注意](#ch71-ho-tools)

<a id="ch71-db-startup" name="ch71-db-startup"></a>

### 2.2 データベースと起動の記録

AD DS データベース（[`ntds.dit`](../GLOSSARY.md#term-ntds-dit)）の起動・停止・整合性・オンラインデフラグは、NTDS ISAM（[Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）エンジン）、NTDS General、LDAP Interface などが `Directory Service` ログへ記録します。通常の運用では、12時間ごとのオンラインデフラグ開始（`700`・`3027`）と完了（`701`）、アドレス帳階層の再構築（`1162`）、[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）証明書の読み込み完了（`1221`）などが情報イベントとして残ります。ログとチェックポイントによるクラッシュ回復（[第3章 2.7節](03-data-store.md#ch03-log-and-checkpoint)）と、データベースの 3つの状態、[32KB ページ](../GLOSSARY.md#term-32kb-pages)形式（[第4章 2.2節](04-database-32k-pages.md#ch04-database-states)）が、データベース関連のイベントを読む前提になります。起動から定常保守までの記録の流れを[図71-5](#figure-71-ad-operational-event-logs-05)に示します。

<a id="figure-71-ad-operational-event-logs-05" name="figure-71-ad-operational-event-logs-05"></a>

![図71-5 AD DS 起動・LDAPS 有効化・ESE オンラインデフラグのイベントの流れ](../images/71-ad-operational-event-logs-05.png)

**図71-5**　AD DS 起動・LDAPS 有効化・ESE オンラインデフラグのイベントの流れ

[図71-5](#figure-71-ad-operational-event-logs-05)のように、DC が起動するとまず LDAPS の利用可能通知（1221）が記録され、その後は定常保守としてオンラインデフラグ（700・701・3027）が定期的に走ります。DC 証明書の未配置や秘密鍵の権限不足で LDAPS を有効化できない場合は、代わりに警告 `1220` が記録されます（証明書の要件は[第18章 2.7節](18-ldap-security.md#ch18-tls-endpoints)、`1220`・`1221` の画面例は[第21章 4.5.2節](21-ad-lds.md#ch21-observe-bind-protection)）。

<a id="ch71-observe-maintenance-700-1221" name="ch71-observe-maintenance-700-1221"></a>

#### 2.2.1 データベースの定常保守イベントの表示

DC のイベントビューアー（`eventvwr.msc`）で **Applications and Services Logs → Directory Service**（アプリケーションとサービス ログ → Directory Service）を開きます。イベント ID **`700, 701`** で絞り込むと、ESE のオンラインデフラグの実行周期と解放ページ数を確認できます。アドレス帳再構築や LDAPS 読み込みも見るときは、**`1162, 1220, 1221`** を追加します。

<a id="ch71-screen-verify-59-14" name="ch71-screen-verify-59-14"></a>

![画面71-1 イベントビューアーで見た Directory Service ログのイベント 701 プロパティ（NTDS ISAM）](../images/captures/VERIFY-68-14.png)

**画面71-1**　イベントビューアーで見た Directory Service ログのイベント 701 プロパティ（NTDS ISAM）

[画面71-1](#ch71-screen-verify-59-14)は、DC の `Directory Service` ログに記録されたオンラインデフラグ完了イベント `701` のプロパティ画面です。記録されたイベントの内容は次の表のとおりです。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Directory Service` / `NTDS ISAM` | ESE データベースエンジンからの定常保守ログ |
| イベント ID | `701`（完了。開始時は対になる `700` を記録） | 約 12時間おきに対で出力されるオンラインデフラグの記録 |
| レベル / タスク | `Information` / `Online Defragmentation` | 正常な定期処理 |
| 主な内容 | `C:\WINDOWS\NTDS\ntds.dit` の最適化完了、解放ページ数（`freeing 0 pages`）、所要時間（`0 seconds`）、累計回数（`42 times`） | 定期的に `700`→`701` が出ていればガベージコレクション後の空き領域が再利用されている |

PowerShell で `1162` や `1220`・`1221` もまとめて時系列に並べる場合は、次を使います。

```powershell
Get-WinEvent -FilterHashtable @{LogName='Directory Service'; Id=700,701,1162,1220,1221} -MaxEvents 10 -ErrorAction SilentlyContinue | Select-Object TimeCreated,Id,@{n='Summary';e={($_.Message -split "`r?`n")[0]}} | Format-Table -AutoSize
```

さらに詳しく：[3.1 運用のイベントの辞書](#ch71-event-dictionary)

実機で確かめる：[2.2.1 データベースの定常保守イベントの表示](#ch71-observe-maintenance-700-1221)

<a id="ch71-replication" name="ch71-replication"></a>

### 2.3 複製の記録

複製とトポロジーの異常は、NTDS KCC と NTDS Replication が `Directory Service` ログへ記録します。代表的なイベント ID は次のとおりです（仕組みの詳細は[第11章 2.7節](11-replication-model.md#ch11-deletion)・[第12章 2.5節](12-replication-topology.md#ch12-kcc-processing)・[第27章 2.5節](27-recovery-recycle-bin.md#ch27-system-state-backup)）。

- **トポロジー（NTDS KCC）**：`1311`（パーティションのスパニングツリーを作成できない）、`1865`（サイト間トポロジーの完全なスパニングツリーを構築できない）、`1925`（複製リンクの確立失敗。エラーコード 1722＝RPC 不可、8456／8457＝複製拒否などを含む）。
- **複製停止と期限超過（NTDS Replication）**：`1113`（管理者により受信複製が無効化された）、`2042`（墓石の有効期間＝Tombstone Lifetime を超えて複製が途絶え、受信複製が自動停止した）、`2089`（最後のバックアップからバックアップ遅延しきい値を超過した）、`2092`（[操作マスター](../GLOSSARY.md#term-fsmo)（FSMO）役割所有者が最新複製を完了していない）。
- **残留オブジェクト（Lingering Objects）**：`1388`（厳密な複製整合性がない環境での[残留オブジェクト](../GLOSSARY.md#term-lingering-object)検出）、`1988`（厳密な複製整合性＝Strict Replication Consistency が有効な DC で、存在しないソース オブジェクトの更新を拒否して受信複製を停止）。

複製障害の進行に伴って出るイベントの順序を[図71-6](#figure-71-ad-operational-event-logs-06)に示します。

<a id="figure-71-ad-operational-event-logs-06" name="figure-71-ad-operational-event-logs-06"></a>

![図71-6 複製障害の発生からトポロジー警告・墓石期限超過までの時間軸](../images/71-ad-operational-event-logs-06.png)

**図71-6**　複製障害の発生からトポロジー警告・墓石期限超過までの時間軸

[図71-6](#figure-71-ad-operational-event-logs-06)で追えるように、複製障害を放置すると、①通信不能や受信無効化（`1113`・`1925`）、②KCC のスパニングツリー構築失敗（`1311`・`1865`）、③残留オブジェクト拒否（`1988`）や墓石有効期間超過（`2042`）のように、時間が経つほど深刻な状態を示すイベントが出やすくなります。

さらに詳しく：[3.1 運用のイベントの辞書](#ch71-event-dictionary)

実機で確かめる：[4.12 受信複製の停止によるエラーとログを確認する](#ch71-observe-repl-stop)、[4.2 KCC のトポロジー記録を確認する](#ch71-observe-kcc)、[4.3 パーティションごとの最終バックアップ時刻とイベント 2089 を確認する](#ch71-observe-showbackup-2089)

<a id="ch71-sysvol-dfsr" name="ch71-sysvol-dfsr"></a>

### 2.4 SYSVOL の複製の記録

GPO のテンプレート ファイル（GPT）とログオンスクリプトを配る SYSVOL は、AD DS のディレクトリ複製とは別系統の **DFS Replication**（DFSR）で複製されます（[第13章 2.6節](13-sysvol-dfsr.md#ch13-initial-sync-recovery)）[[4]](#ch71-ref-4)。SYSVOL の共有が見えない、または GPO が古いまま更新されないときは、`DFS Replication` ログで状態遷移を確認します[[4]](#ch71-ref-4)。

- **初期化の完了と待機**：`4602`（プライマリ DC で SYSVOL 複製フォルダーを初期化完了）、`4604`（追加 DC で初期同期を完了し SYSVOL を共有開始）、`4614`（初期同期の完了を待機中。4614 のまま 4604 が出ないと SYSVOL が共有されない）[[4]](#ch71-ref-4)。
- **異常停止と古い内容の上書きの防止**：`2212`（予期しないシャットダウン後の自動回復の開始）、`2213`（ダーティシャットダウンにより複製を自動停止。再開コマンドが必要）、`2214`（2212 の自動回復の完了）、`2218`（Windows Server 2025 の実機では、2212 と 2214 の間にデータベース整合性チェックの第2段階として記録される。[第13章 4.6.3節](13-sysvol-dfsr.md#ch13-screen-verify-13-25)）、`4012`（`MaxOfflineTimeInDays` を超えて通信が途絶え、古い内容の上書きを防ぐため複製を停止）、`4114`（SYSVOL 複製フォルダーが無効化された）[[4]](#ch71-ref-4)。

SYSVOL の DFSR 状態とイベントの対応を[図71-7](#figure-71-ad-operational-event-logs-07)に示します。

<a id="figure-71-ad-operational-event-logs-07" name="figure-71-ad-operational-event-logs-07"></a>

![図71-7 SYSVOL の DFSR 状態遷移と主なイベント ID](../images/71-ad-operational-event-logs-07.png)

**図71-7**　SYSVOL の DFSR 状態遷移と主なイベント ID

[図71-7](#figure-71-ad-operational-event-logs-07)の状態遷移では、SYSVOL の DFSR は初期同期待機（4614）を経て正常稼働（4602／4604）へ移行します。予期しない電源断のあとの動きは `StopReplicationOnAutoRecovery` で分かれます。DC 既定の自動回復有効（`= 0`）では、自動でボリュームのデータベース回復（2212 開始 → 2214 完了。Windows Server 2025 の実機では間に 2218）が走ります。`1` では仕様上、ダーティ停止（2213）となり、`ResumeReplication` を実行するまで複製が止まります（表と実機での結果は[4.10.2節](#ch71-observe-dfsr-dirty-shutdown-config)）。一方、長期オフラインによる古い内容の上書きの防止（4012）などで[権限のない同期](../GLOSSARY.md#term-sysvol-authoritative-sync)や権限のある同期による再初期化を行う場合は、複製フォルダーの無効化（4114）から初期同期待機（4614）を経て 4604（基準 DC は 4602）で正常稼働へ戻ります。

さらに詳しく：[3.1 運用のイベントの辞書](#ch71-event-dictionary)

実機で確かめる：[4.10 SYSVOL の DFSR の状態とログを確認する](#ch71-observe-dfsr)

<a id="ch71-search-ldap" name="ch71-search-ldap"></a>

### 2.5 検索と LDAP の保護の記録

LDAP の性能問題と保護設定の違反は、いずれも `Directory Service` ログに記録されます[[2]](#ch71-ref-2)[[6]](#ch71-ref-6)。

- **負荷の高い LDAP 検索（1644）とページ検索 Cookie 枯渇（2898・2899）**：`15 Field Engineering = 5` を設定した DC で、しきい値を超えた検索のクライアント IP・フィルター・調べた件数・返した件数・使用インデックス・参照ページ数・検索時間（ms）・実行ユーザーを `1644` として記録します[[6]](#ch71-ref-6)（[第17章 4.13節](17-directory-search.md#ch17-diagnosis)・[第69章 3.2節](69-performance-resource-consumption.md#ch69-ldap-event-1644)）。また、`16 LDAP Interface Events = 2` 以上を設定している場合は、ページ検索のサーバー側 Cookie が 1接続あたりの保持数上限（`MaxResultSetsPerConn`）に達して破棄されると `2898`、サーバー全体の合計サイズ上限（`MaxResultSetSize`）を超えて破棄されると `2899` が記録されます[[18]](#ch71-ref-18)。
- **LDAP 署名と単純バインド（2886〜2889）**：`2886`（署名不要設定の警告）、`2887`（過去 24時間の未署名／平文単純バインドの集計）、`2888`（署名必須の DC が過去 24時間に拒否した未署名／平文単純バインドの集計）、`2889`（`16 LDAP Interface Events = 2` 以上で、未署名／平文単純バインドを行った個別のクライアント IP とユーザーを記録）[[7]](#ch71-ref-7)。
- **LDAP チャネルバインディング（3039〜3041・3074・3075）**（[第18章 2.8.1節](18-ldap-security.md#ch18-audit-events)・[4.6.2節](18-ldap-security.md#ch18-signing-cbt-events-0faf693)）[[16]](#ch71-ref-16)：
  - `3039`：`When supported` または `Always` の下で、TLS 上のバインドがチャネルバインディングトークン（CBT）検証に失敗した個別記録（`16 LDAP Interface Events = 2` 以上）
  - `3040`：CBT が `Never` のときに、CBT で保護されずに完了した LDAPS バインドの過去 24時間の件数集計（診断レベル `0` 以上）
  - `3041`：CBT が `Never` のときに、起動時と 24時間ごとに CBT 検証の強制を促す通知（診断レベル `0` 以上）
  - `3074`：`When supported` または `Always` かつ `16 LDAP Interface Events = 2` 以上で（Server 2019／2022 は対応更新の適用が必要）、TLS 上のバインドについて `Always`（強制）にした場合に CBT 検証に失敗する接続元クライアントの個別記録（`Client supports channel binding` 欄などで非対応クライアントの許可状態も判別できる）
  - `3075`：同じ条件で、TLS 上のバインドで CBT 情報を提供せず、`Always`（強制）にした場合に拒否される接続元クライアントの個別記録
- **サービスプリンシパル名（SPN）・ユーザープリンシパル名（UPN）の一意性検査による変更拒否（2974）**：[フォレスト](../GLOSSARY.md#term-forest)内で既に別のオブジェクトが持つ [SPN](../GLOSSARY.md#term-spn) または [UPN](../GLOSSARY.md#term-upn) を設定しようとすると、DC の一意性チェックが書き込みを拒否します。このとき `Directory Service` ログに、重複した値と競合先の識別名（[DN](../GLOSSARY.md#term-dn)）を示す警告 `2974` が記録されます[[17]](#ch71-ref-17)。SPN の重複はエラー `8647`（`ERROR_DS_SPN_VALUE_NOT_UNIQUE_IN_FOREST`）、UPN の重複はエラー `8648`（`ERROR_DS_UPN_VALUE_NOT_UNIQUE_IN_FOREST`）になります（[第20章 4.6節](20-service-publication-spn.md#ch20-observe-dc-spn-uniqueness-check)）。
- **機密属性の非暗号化アクセス保護（3076〜3081）**：Windows Server 2025 の DC は、暗号化されていない LDAP 接続での機密属性（`searchFlags` の `fCONFIDENTIAL` ビット付き属性）の検索・変更・追加を制限します[[8]](#ch71-ref-8)。`3079` は検索で機密属性を結果から外したとき（クライアントにエラーは返りません）、`3080` は変更を、`3081` は追加をブロックしたとき（クライアントには `INSUFF_ACCESS_RIGHTS` が返ります）に記録されます[[8]](#ch71-ref-8)。`3076`〜`3078` は、`dsHeuristics` でこれらの要件を無効にしている DC の起動時に記録される警告で、要求をブロックせず、対応する `3079`〜`3081` も記録しない設定であることを示します[[8]](#ch71-ref-8)。

LDAP の性能・保護イベントがどの処理段階で記録されるかを[図71-8](#figure-71-ad-operational-event-logs-08)で確認します。

<a id="figure-71-ad-operational-event-logs-08" name="figure-71-ad-operational-event-logs-08"></a>

![図71-8 LDAP 検索負荷1644と LDAP 保護イベントの観測点](../images/71-ad-operational-event-logs-08.png)

**図71-8**　LDAP 検索負荷1644と LDAP 保護イベントの観測点

[図71-8](#figure-71-ad-operational-event-logs-08)では、LDAP クライアントからの要求が DC 内で「バインド／CBT 検査（2886〜2889・3039〜3041・3074・3075）」「機密属性の暗号化検査（3076〜3081）」「検索計画と実行（1644）」の3段階を通過します。それぞれの段階で該当するイベントが `Directory Service` ログに書き込まれます。

さらに詳しく：[3.3 1644 の欄としきい値](#ch71-1644-thresholds)、[3.5 Windows Server 2025 と最近の更新での違い](#ch71-ws2025-diff)、[第76章 3.3節](76-cloud-identity-migration.md#ch76-ldap-audit-events)

実機で確かめる：[4.4 負荷の高い検索のイベント 1644 を確認する](#ch71-observe-1644)、[4.5 LDAP 保護の 2888 と機密属性の 3079 を確認する](#ch71-observe-ldap-prot)

<a id="ch71-netlogon" name="ch71-netlogon"></a>

### 2.6 DC の検出とセキュアチャネルの記録

ドメイン参加済みのコンピューターと DC の間のセキュアチャネル、および DC 検出の異常は、`System` ログのプロバイダー `NETLOGON`（PowerShell では `Netlogon`）に記録されます[[9]](#ch71-ref-9)。

- `5719`：ドメインコントローラーとのセキュア セッションを確立できない。`An internal error occurred.`（`0xC00000E5`）の場合は、Windows Server 2025 のメンバーが旧版（Windows Server 2022・2019）の DC とセキュア チャネルを張るときに、新しい [Kerberos](../GLOSSARY.md#term-kerberos) 方式が拒否されて従来の Netlogon にフォールバックする過程で 1 回記録されます。フォールバックでセキュア チャネルを確立できていれば無害です[[9]](#ch71-ref-9)。ネットワークの準備前に Netlogon が DC を見つけられなかったときの 5719 は、Windows 8.1 以前の動作です。Windows 10 以降では、この状況は System ログではなく Netlogon.log に記録されます[[21]](#ch71-ref-21)。
- `5722`／`5723`：DC 側でセキュア セッションの設定が失敗した記録です。原因は機械アカウントのパスワード不一致に限らないため、イベント本文の対象、アカウント、状態値から原因を判断します。
- `5805`：コンピューターのセッション設定に失敗（アクセス拒否など）。
- `5807`：AD のどのサイトにも割り当てられていないサブネットのクライアントから接続があったことを集計して警告します（個別クライアント名と IP アドレスは `%windir%\debug\netlogon.log` の `NO_CLIENT_SITE:` 行に出力されます。[第5章 4.6.1節](05-dns-ad.md#ch05-site-selection-4c91a87)）。一方、`5809` は DC の Netlogon 固定 RPC ポート（`DCTcpipPort`）の登録エラーです（[第8章 2.7.4節](08-rpc.md#ch08-observe-netlogon-static-port-epm)）。
- `5823`：コンピューターアカウントのパスワード更新に成功（正常な定期更新の証跡）。

`System` ログに集まる Netlogon・KDC・SAM（RID）の分担を[図71-9](#figure-71-ad-operational-event-logs-09)に示します。

<a id="figure-71-ad-operational-event-logs-09" name="figure-71-ad-operational-event-logs-09"></a>

![図71-9 System ログに記録される Netlogon・KDC・SAM イベントの分担](../images/71-ad-operational-event-logs-09.png)

**図71-9**　System ログに記録される Netlogon・KDC・SAM イベントの分担

[図71-9](#figure-71-ad-operational-event-logs-09)のとおり、Netlogon は `5719`・`5805` などのセキュアチャネルの障害を、KDC は `19`・`39`〜`41`・`201`〜`209` などの証明書と暗号化の種類の移行を、SAM は `16647`〜`16658` の RID の割り当てを、それぞれ共通の `System` ログに記録します。

さらに詳しく：[3.1 運用のイベントの辞書](#ch71-event-dictionary)

実機で確かめる：[4.11 セキュアチャネルと Netlogon の記録を確認する](#ch71-observe-netlogon)

<a id="ch71-kdc" name="ch71-kdc"></a>

### 2.7 Kerberos と証明書の記録

DC の `System` ログには、プロバイダー `Microsoft-Windows-Kerberos-Key-Distribution-Center`（KDCSVC）が Public Key Cryptography for Initial Authentication（[PKINIT](../GLOSSARY.md#term-pkinit)）による証明書ログオン、証明書マッピング、RC4 の利用状況に関するイベントを記録します。

- **証明書の強いマッピング（39〜41）**：`39`（強いマッピングも[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）拡張もない証明書）、`40`（証明書の発行時刻がユーザー作成時刻より古い）、`41`（証明書の SID とアカウント SID が不一致）（[第58章 4.7節](58-certificate-account-mapping.md#ch58-mapping-diagnostics)）。
- **KDC 証明書の状態（19・29・32）**：`19` はスマートカードログオンの試行に対し KDC 証明書に不備があるエラー、`29` はスマートカードログオンに適した KDC 証明書が見つからない警告、`32` は KDC 証明書に拡張キー使用法（EKU）の `KDC Authentication` が含まれていない警告です。
- **RC4 に関するイベント（201〜209）**：KB5073381 以降の更新で追加された KDC イベント群です。初期展開フェーズでは 201・202・205〜207 が RC4 に依存する構成を、強制フェーズでは 203・204・208・209 がブロックされた要求とポリシーの問題を示します[[24]](#ch71-ref-24)。2026年7月の更新で監査モードが廃止され強制モードだけになったため[[23]](#ch71-ref-23)、現在は 203・204・208・209 が、RC4 に依存するサービスやアカウントの手がかりです（各 ID の記録条件の詳細は[第76章 3.4節](76-cloud-identity-migration.md#ch76-rc4-detection)、段階の詳細は[第31章 2.13節](31-kerberos.md#ch31-encryption-basics)）。

さらに詳しく：[3.1 運用のイベントの辞書](#ch71-event-dictionary)、[3.5 Windows Server 2025 と最近の更新での違い](#ch71-ws2025-diff)、[第76章 3.4節](76-cloud-identity-migration.md#ch76-rc4-detection)

実機で確かめる：[4.6 KDC の System ログを確認する](#ch71-observe-kdc)

<a id="ch71-ntlm-op" name="ch71-ntlm-op"></a>

### 2.8 NTLM の記録

`Microsoft-Windows-NTLM/Operational` ログは、NTLM の利用箇所と署名状態、制限ポリシーの動作を記録する専用チャネルです[[3]](#ch71-ref-3)[[10]](#ch71-ref-10)。

- **拡張された NTLM 監査（4020〜4023・4030〜4033）**：Windows Server 2025 と Windows 11 バージョン 24H2 以降では既定で有効です。Windows Server 2019／2022 では、2026年10月13日以降の更新プログラムを適用すると同じ監査が使えます。適用した DC で、チャネルとポリシーが有効かどうかを確認してください（[第76章 2.1.3節](76-cloud-identity-migration.md#ch76-visibility-windows)）。NTLM が選ばれた理由（`Reason ID`、例：`7`＝接続先に IP アドレスを含む）、交渉したフラグ（`Negotiated Flags`）、`Session Key Status`、`MIC Status` が記録されます[[3]](#ch71-ref-3)。クライアント側は 4020（情報）／4021（警告）、サーバー側は 4022（情報）／4023（警告）、DC での NTLM 検証詳細は **4030〜4033**（イベントソースは `Security-Netlogon`）で記録されます（[第32章 3.2節](32-ntlm-authentication.md#ch32-session-security)、[3.5節](#ch71-ws2025-diff)）。
- **Restrict NTLM の監査と拒否（8001〜8004）**：Restrict NTLM ポリシーを有効にすると、クライアントに 8001（発信）、接続先サーバーに 8002・8003（受信）、DC に 8004（パススルー認証。接続先サーバーのセキュアチャネル名を含む）が記録されます（[第32章 4.6節](32-ntlm-authentication.md#ch32-observe-ntlm-audit)）。

NTLM Operational ログの3台での記録分担を[図71-10](#figure-71-ad-operational-event-logs-10)で比べます。

<a id="figure-71-ad-operational-event-logs-10" name="figure-71-ad-operational-event-logs-10"></a>

![図71-10 NTLM Operational ログのクライアント・サーバー・DC の記録分担](../images/71-ad-operational-event-logs-10.png)

**図71-10**　NTLM Operational ログのクライアント・サーバー・DC の記録分担

[図71-10](#figure-71-ad-operational-event-logs-10)のとおり、NTLM Operational ログのイベントは役割ごとに記録先が分かれます。クライアントには発信側（4020・4021・8001）、メンバーサーバーには受信側（4022・4023・8002・8003）、DC にはパススルー検証（8004）と転送検証詳細（4030〜4033）が残るため、目的に応じて確認するコンピューターを選びます。

さらに詳しく：[3.1 運用のイベントの辞書](#ch71-event-dictionary)、[3.5 Windows Server 2025 と最近の更新での違い](#ch71-ws2025-diff)、[第76章 3.2節](76-cloud-identity-migration.md#ch76-ntlm-audit-events)

実機で確かめる：[4.7 NTLM Operational ログを確認する](#ch71-observe-ntlm-op)

<a id="ch71-rid-fsmo" name="ch71-rid-fsmo"></a>

### 2.9 操作マスターと RID の記録

RID プールの割り当てと枯渇保護は、DC の `System` ログにプロバイダー `Microsoft-Windows-Directory-Services-SAM` で記録されます（[第14章 3.2節](14-operations-masters.md#ch14-rid-master-da002ef)）[[11]](#ch71-ref-11)。通常の割り当てでは `16647`（新しい RID プール要求の開始）と `16648`（割り当て成功）が記録されます[[11]](#ch71-ref-11)。異常や枯渇保護では、次のイベントが出ます[[11]](#ch71-ref-11)。

| イベント ID | 意味 |
| --- | --- |
| `16650` | RID アロケーターの初期化失敗（成功するまで、この DC ではアカウントを作成できない。新しいプールの取得失敗は `16645`）[[20]](#ch71-ref-20) |
| `16653` | `RID Block Size` 上限超過警告 |
| `16654` | RID プール無効化 |
| `16655` | ドメイン全体の RID の上限が引き上げられた（31ビット目の解放） |
| `16656` | 人為的上限への接近警告 |
| `16657` | 上限到達による割り当て停止エラー |
| `16658` | 消費の節目 10% ごとの警告 |

FSMO 役割の初期化遅延は `Directory Service` ログに記録されます。[PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)へのパスワード更新通知は、Windows Server 2022 以降で診断ログ `27 PDC Password Update Notifications = 4` にすると、成功通知 `3035`・`3037` とエラー時の警告 `3036`・`3038` が記録されます（[第30章 4.6節](30-passwords-secrets.md#ch30-observe-pdc-notify)）。

さらに詳しく：[3.1 運用のイベントの辞書](#ch71-event-dictionary)

実機で確かめる：[4.8 RID・時刻・DNS Server の記録を確認する](#ch71-observe-rid-time-dns)

<a id="ch71-time-dns-gpo" name="ch71-time-dns-gpo"></a>

### 2.10 時刻、DNS、グループポリシーの記録

AD の下位基盤とクライアント適用の運用ログは、Windows Time、DNS Server、グループポリシーの3つです。

- **Windows Time（`System` ログ、プロバイダー `Microsoft-Windows-Time-Service`）**：`12`（フォレストルート PDC が外部時刻源未構成）、`24`／`29`（仮想化 DC がホストと PDC の両方で時刻を同期するときなどに記録される時刻同期のイベント[[25]](#ch71-ref-25)）、`35`／`37`（時刻源の選択と、有効な時刻データの受信[[19]](#ch71-ref-19)）、`36`（一定時間以上同期できていない警告）、`129`（ドメインピアの探索失敗）／`134`（手動で指定したピアの DNS 名前解決失敗）[[12]](#ch71-ref-12)、`142`（時刻サービスの通知停止[[19]](#ch71-ref-19)）（[第7章 4.6節](07-windows-time.md#ch07-diagnosis)）。
- **DNS Server（`DNS Server` ログ、プロバイダー `Microsoft-Windows-DNS-Server-Service`）**：`4000`（DNS サーバーが AD を開けない）[[26]](#ch71-ref-26)、`4004`（AD 統合ゾーンのディレクトリ サービス列挙の失敗）[[27]](#ch71-ref-27)、`4005`（AD のゾーンに関する記録。意味はメッセージ本文で確認してください）、`4013`（AD の初期複製完了を待って DNS 起動を遅延）[[13]](#ch71-ref-13)、`4015`（AD から重大なエラーを受信）[[14]](#ch71-ref-14)（[第6章 2.7節](06-dns.md#ch06-ad-zones)・[4.12節](06-dns.md#ch06-diagnosis)）。
- **グループポリシー（`Microsoft-Windows-GroupPolicy/Operational` と `System`）**：`System` ログには失敗の要約（`1058`＝`gpt.ini` の読み取り失敗、`1030`＝GPO 一覧の照会失敗）が出ます。原因の細部は、クライアントの `Microsoft-Windows-GroupPolicy/Operational` ログで、同じ `ActivityId` に属するイベントを時刻順に追うと分かります[[5]](#ch71-ref-5)（[第42章 4.10節](42-core-group-policy.md#ch42-gp-diagnosis)）。主なイベントは次のとおりです（[画面71-11a](#ch71-screen-verify-62-12-a)〜[画面71-11c](#ch71-screen-verify-62-01)で `4004`・`4016`・`5016`・`5312`・`5313`・`5320`・`8004` を確認できます。それ以外の ID は、イベント本文の文言と合わせて読んでください）。
  - 起動・ログオン処理：開始 `4000`／`4001`、完了 `8000`／`8001`
  - 手動・定期更新：開始 `4004`／`4005`、完了 `8004`／`8005`
  - DC 検出：`5308`／`5326`
  - 適用 GPO 一覧：`5312`、フィルタ除外：`5313`
  - 各拡張の開始・完了・失敗：`4016`／`5016`／`6016`
  - 処理の進行・セッション完了：`5321`／`5320`（処理の進行を示すメッセージ。`5320` は文言が複数あり、[画面71-11c](#ch71-screen-verify-62-01)は前回インスタンスを検出するためのサービス状態の初期化、[画面71-11b](#ch71-screen-verify-62-12-b)は拡張の確認を示します）、`5117`（セッション正常完了）

GPO 処理1回分を `ActivityId` でたどる流れを[図71-11](#figure-71-ad-operational-event-logs-11)に示します。

<a id="figure-71-ad-operational-event-logs-11" name="figure-71-ad-operational-event-logs-11"></a>

![図71-11 GroupPolicy ログで GPO 処理を ActivityId でたどる流れ](../images/71-ad-operational-event-logs-11.png)

**図71-11**　GroupPolicy ログで GPO 処理を ActivityId でたどる流れ

[図71-11](#figure-71-ad-operational-event-logs-11)の流れでは、1回の GPO 処理は開始（4000／4004）から始まり、DC 検出（5308・5326）と GPO 一覧確定（5312・5313）、拡張ごとの処理時間計測（4016・5016）を経て完了（8000／8004）に至ります。同じ `ActivityId` で絞り込めば、この一連の流れを 1本の記録として追えます。MS-GPOD には、起動やログオンなどの契機ごとにグループポリシーのプロトコルが送るメッセージの順序の例があります（イベント ID は載っていません）[[15]](#ch71-ref-15)。

さらに詳しく：[3.1 運用のイベントの辞書](#ch71-event-dictionary)

実機で確かめる：[4.8 RID・時刻・DNS Server の記録を確認する](#ch71-observe-rid-time-dns)、[4.9 グループポリシー処理の流れを Operational ログで確認する](#ch71-observe-gpo-op)

<a id="ch71-overview-observations" name="ch71-overview-observations"></a>

### 2.11 状態の確認に使う値とコマンド

イベントの本文は、サービスの現在の状態と複製の結果を合わせて読むと、障害が続いているかどうかまで分かります。確認に使う主なコマンドは、次の表のとおりです。

| 確認する対象 | 何が分かるか | 読む方法（コマンド） | 関連する節 |
| --- | --- | --- | --- |
| AD 関連ログの有効状態と容量 | 各ログの記録件数と上限サイズ | `Get-WinEvent -ListLog ...`、`wevtutil gl <Log>` | [1.1節](#ch71-overview-map)、[2.1.2節](#ch71-observe-log-list) |
| NTDS 診断ログ レベル | 27項目の現在値（既定はすべて 0） | `Get-ItemProperty HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` | [2.1.1節](#ch71-overview-diag-levels)、[3.2.1節](#ch71-observe-ntds-diag) |
| 複製の成否とエラー番号 | パートナーごとの最終成功・失敗コード | `repadmin /showrepl /errorsonly`、`repadmin /replsummary` | [2.3節](#ch71-replication)、[4.12節](#ch71-observe-repl-stop) |
| SYSVOL の DFSR 状態 | 複製状態と保留ファイル | `Get-DfsrState`、`Get-WinEvent -LogName 'DFS Replication'` | [2.4節](#ch71-sysvol-dfsr)、[4.10節](#ch71-observe-dfsr) |
| セキュアチャネルと GPO 処理 | 信頼先 DC と `ActivityId` ごとの GPO 処理 | `nltest /sc_query:<domain>`、`Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational'` | [2.6節](#ch71-netlogon)、[4.11節](#ch71-observe-netlogon)、[4.9節](#ch71-observe-gpo-op) |

さらに詳しく：[3.1 運用のイベントの辞書](#ch71-event-dictionary)、[3.2 診断ログのレベルの項目と既定](#ch71-diag-items)、[3.4 設定値・既定値・上限の一覧](#ch71-values)

実機で確かめる：[4.10 SYSVOL の DFSR の状態とログを確認する](#ch71-observe-dfsr)、[4.11 セキュアチャネルと Netlogon の記録を確認する](#ch71-observe-netlogon)、[4.12 受信複製の停止によるエラーとログを確認する](#ch71-observe-repl-stop)

<a id="ch71-details" name="ch71-details"></a>

## 3. 詳細：運用イベント辞書・診断レベル・1644しきい値とバージョン差

<a id="ch71-event-dictionary" name="ch71-event-dictionary"></a>

### 3.1 運用のイベントの辞書

前提：[1.1 AD 運用イベントログとは何か](#ch71-overview-map)、[2.1 Directory Service ログと診断ログのレベル](#ch71-ds-log)〜[2.10 時刻、DNS、グループポリシーの記録](#ch71-time-dns-gpo)

AD の運用障害と移行調査で参照する主要なイベントの一覧は次の表のとおりです。

| ログ | ソース／プロバイダー | イベント ID | 見る場面 | 詳しい章 |
| --- | --- | --- | --- | --- |
| `Directory Service` | NTDS ISAM／General | 700、701、1162、3027 | オンラインデフラグ、アドレス帳再構築 | [第3章 3.3節](03-data-store.md#ch03-garbage-collection) |
| `Directory Service` | NTDS KCC | 1311、1865、1925 | サイト接続の欠落、スパニングツリー失敗、複製リンク失敗 | [第12章 2.5節](12-replication-topology.md#ch12-kcc-processing) |
| `Directory Service` | NTDS Replication | 1113、1114、1388、1988、2042、2087、2088、2089、2092 | 受信複製無効化・再開、DNS 解決失敗、残留オブジェクト、墓石期限超過、バックアップ遅延 | [第11章 2.10.1節](11-replication-model.md#ch11-errors)、[第27章 2.5節](27-recovery-recycle-bin.md#ch27-system-state-backup)、[第70章 3.6節](70-troubleshooting-diagnostics.md#ch70-replication-sysvol) |
| `Directory Service` | NTDS General／SAM | 1644、2974 | 負荷の高い LDAP 検索（1644）、UPN／SPN 重複ブロック（2974） | [第17章 4.13節](17-directory-search.md#ch17-diagnosis)、[第20章 4.6節](20-service-publication-spn.md#ch20-observe-dc-spn-uniqueness-check)、[第69章 3.2節](69-performance-resource-consumption.md#ch69-ldap-event-1644) |
| `Directory Service` | LDAP Interface | 1220、1221、2886〜2889、2898、2899、3039〜3041、3074、3075、3076〜3081 | LDAPS 証明書状態、未署名／平文 LDAP、ページ検索 Cookie プール上限、チャネルバインディング、機密属性保護 | [第18章 2.8節](18-ldap-security.md#ch18-policy-rollout)、[第21章 4.5.2節](21-ad-lds.md#ch21-observe-bind-protection)、[第69章 2.1.2節](69-performance-resource-consumption.md#ch69-lsass-atq-88607e8) |
| `Directory Service` | NTDS General（PDC 通知） | 3035〜3038 | 非 PDC から PDC エミュレーターへのパスワード更新通知（Server 2022 以降） | [第30章 2.4節](30-passwords-secrets.md#ch30-change-reset) |
| `DFS Replication` | DFSR | 2212〜2214、4012、4114、4602、4604、4614 | SYSVOL の初期同期、ダーティ停止、オフライン期限超過 | [第13章 4.9節](13-sysvol-dfsr.md#ch13-diagnosis) |
| `System` | NETLOGON | 3210、5719、5722、5723、5805、5807、5809、5823 | セキュア セッションの確立失敗（5719。Windows Server 2025 のメンバーと旧版 DC の組み合わせでは無害な記録を含む）、セキュアチャネル認証失敗（3210・5722・5723）、未定義サブネット警告（5807）、固定 RPC ポート競合（5809）、コンピューターアカウントのパスワード更新（5823） | [第5章 4.6.1節](05-dns-ad.md#ch05-site-selection-4c91a87)、[第8章 2.7.4節](08-rpc.md#ch08-observe-netlogon-static-port-epm)、[第29章 4.10節](29-trusts.md#ch29-trust-diagnosis) |
| `System` | Kerberos-Key-Distribution-Center | 19、29、32、39〜41、201〜209 | KDC 証明書不備、証明書マッピング、RC4 依存の検知とブロック | [第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis)、[第58章 4.7節](58-certificate-account-mapping.md#ch58-mapping-diagnostics) |
| `System` | Directory-Services-SAM | 16645、16647、16648、16650、16653〜16658 | RID プールの要求の開始と成功（16647・16648）、プール取得の失敗（16645）、アロケーターの初期化失敗（16650）、無効化、上限保護と 31ビット解放 | [第14章 2.4節](14-operations-masters.md#ch14-rid-master) |
| `System` | Time-Service | 12、24、35、36、37、129、134、142 | PDC 外部時刻源、時刻源の探索失敗（129・134）、長時間未同期警告、時刻通知停止 | [第7章 4.6節](07-windows-time.md#ch07-diagnosis) |
| `DNS Server` | DNS-Server-Service | 4000、4004、4005、4013、4015 | AD 統合ゾーンの読み込み遅延・列挙失敗・AD 接続エラー | [第6章 4.12節](06-dns.md#ch06-diagnosis) |
| `Microsoft-Windows-NTLM/Operational` | NTLM／Security-Netlogon | 4020〜4023、4030〜4033、8001〜8004 | NTLM 拡張監査（理由・フラグ・署名、DC 側詳細）、Restrict NTLM の監査・拒否 | [第32章 2.7節](32-ntlm-authentication.md#ch32-audit-basics) |
| `Microsoft-Windows-GroupPolicy/Operational`／`System` | GroupPolicy | 1030、1058（System）／4000、4004、4016、5016、5117、5308、5312、5313、5320、5321、8000、8004 | GPO 取得エラー、DC 検出、適用・除外 GPO 一覧、[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）処理時間、処理の進行 | [第42章 4.10節](42-core-group-policy.md#ch42-gp-diagnosis) |

<a id="ch71-diag-items" name="ch71-diag-items"></a>

### 3.2 診断ログのレベルの項目と既定

前提：[2.1 Directory Service ログと診断ログのレベル](#ch71-ds-log)（[2.1.1節](#ch71-overview-diag-levels)）

Windows Server 2025 の DC の `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` には 27 の診断カテゴリが存在し、既定値はすべて `0` です[[1]](#ch71-ref-1)（実機の全一覧は[画面71-2](#ch71-screen-verify-62-02)）。調査でよく引き上げる主な項目は次のとおりです[[1]](#ch71-ref-1)。

| レジストリ値名 | 調査時の目安レベル | 増える主なイベントと用途 |
| --- | --- | --- |
| `1 Knowledge Consistency Checker` | 1〜3 | KCC の接続計算・サイト間トポロジー判断の詳細 |
| `5 Replication Events` | 1〜3 | 複製サイクルごとの送信・受信と遅延の追跡 |
| `8 Directory Access` | 2〜3 | ディレクトリオブジェクト操作の内部詳細 |
| `9 Internal Processing` | 1〜3 | DS 内部処理・インデックス処理の追跡 |
| `15 Field Engineering` | 5 | `1644`（高負荷・非効率・遅延 LDAP 検索）の記録 |
| `16 LDAP Interface Events` | 2 | `2889`（未署名・平文 LDAP バインド個別記録）、`2898`・`2899`（ページ検索 Cookie プール上限到達による破棄）、`3039`・`3074`・`3075`（CBT 失敗・非対応クライアントの個別記録） |
| `20 Group Caching` | 2〜3 | ユニバーサルグループメンバーシップ キャッシュ（UGMC）の更新 |
| `24 DS Schema` | 2〜3 | スキーマ変更・キャッシュ再構築・検証の追跡 |
| `27 PDC Password Update Notifications` | 4 | `3035`〜`3038`（非 PDC から PDC へのパスワード更新通知の成否） |

どの項目もレジストリの書き換え直後に反映され、NTDS サービスの再起動は不要です[[1]](#ch71-ref-1)。調査を終えたら、変更した値をすべて `0` に戻したことを必ず確認してください。全 27項目を個別にレベル 5 へ引き上げたときの操作別の出力イベント件数は[付録A 4節](appendix-a-ntds-diagnostics.md#appA-results)に、レベル 1・3・5 の段階差と症状別の逆引き指針は[付録A 5節](appendix-a-ntds-diagnostics.md#appA-discussion)に、確認できた全 52イベント ID のカテゴリ・最小の診断レベル・記録内容の一覧は[付録A 4.4節](appendix-a-ntds-diagnostics.md#appA-results-catalog)にあります。

<a id="ch71-observe-ntds-diag" name="ch71-observe-ntds-diag"></a>
<a id="ch71-observe-ntds-diag-levels" name="ch71-observe-ntds-diag-levels"></a>

#### 3.2.1 NTDS 診断ログの現在値の表示

`NTDS\Diagnostics` キーの全 27項目の現在値と、主要 4項目および `Directory Service` ログの直近イベント（`1535`・`2889`・`1644`）は、次の PowerShell コマンドで確認できます。

```powershell
(Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics').PSObject.Properties |
  Where-Object { $_.Name -notmatch '^PS' } |
  Select-Object Name, Value | Format-Table -AutoSize
```

<a id="ch71-screen-verify-62-02" name="ch71-screen-verify-62-02"></a>

![画面71-2 NTDS Diagnostics 全27項目の現在値](../images/captures/VERIFY-68-02.png)

**画面71-2**　NTDS Diagnostics 全27項目の現在値

[画面71-2](#ch71-screen-verify-62-02)では、`1 Knowledge Consistency Checker` から `27 PDC Password Update Notifications` までの27項目すべてが既定の `0` になっています。`15 Field Engineering` や `16 LDAP Interface Events` などを一時的に引き上げたあとは、このコマンドで全項目が `0` に戻っていることを確かめます。

イベントビューアーの `Applications and Services Logs` → `Directory Service` の XML フィルターおよび PowerShell の `Get-WinEvent -FilterXPath` で、診断イベント `1535`・`2889`・`1644` を絞り込む XPath 1.0 式は次のとおりです。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[(EventID=1535 or EventID=2889 or EventID=1644)]]
```

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics' | Select-Object '1 Knowledge Consistency Checker','5 Replication Events','15 Field Engineering','16 LDAP Interface Events' | Format-List
Get-WinEvent -LogName 'Directory Service' -FilterXPath "*[System[(EventID=1535 or EventID=2889 or EventID=1644)]]" -MaxEvents 10 -ErrorAction SilentlyContinue |
  Select-Object TimeCreated, Id, ProviderName, @{ n = 'Summary'; e = { ($_.Message -split "`r?`n")[0] } } |
  Format-Table -AutoSize
```

<a id="ch71-screen-verify-59-15" name="ch71-screen-verify-59-15"></a>

![画面71-3a NTDS\Diagnostics 主要4項目と Directory Service ログ（1535・2889・1644）の確認](../images/captures/VERIFY-68-15.png)

**画面71-3a**　NTDS\Diagnostics 主要4項目と Directory Service ログ（1535・2889・1644）の確認

<a id="ch71-screen-verify-59-15-ev" name="ch71-screen-verify-59-15-ev"></a>

![画面71-3b イベントビューアーで見た Directory Service ログ（1535・2889・1644）一覧](../images/captures/VERIFY-68-15-ev.png)

**画面71-3b**　イベントビューアーで見た Directory Service ログ（1535・2889・1644）一覧

<a id="ch71-screen-verify-59-15-ev-prop" name="ch71-screen-verify-59-15-ev-prop"></a>

![画面71-3c イベントビューアーで見た Directory Service イベント 1535 のプロパティ（全般タブ）](../images/captures/VERIFY-68-15-ev-prop.png)

**画面71-3c**　イベントビューアーで見た Directory Service イベント 1535 のプロパティ（全般タブ）

[画面71-3a](#ch71-screen-verify-59-15)では、`NTDS\Diagnostics` の主要 4項目が平常時の既定値 `0` であることを確認でき、[画面71-3b](#ch71-screen-verify-59-15-ev)（イベントビューアーの絞り込み一覧）と[画面71-3c](#ch71-screen-verify-59-15-ev-prop)（イベント `1535` の［全般］タブ）では `Directory Service` ログにイベント `1535`・`2889`・`1644` が残っています。各イベントの読み方は次の表のとおりです。

| イベント ID | レベル / タスク | ここから分かること |
|---|---|---|
| `1535` | `Information` / `LDAP Interface` | `16 LDAP Interface Events >= 2` のときに LDAP サーバーがエラーを返した内部記録（本文に未署名バインド拒否の `00002028` や構文・権限エラーコードが入る） |
| `2889` | `Information` / `LDAP Interface` | `16 LDAP Interface Events = 2` で記録される未署名・平文バインドの個別クライアント（[4.5節](#ch71-observe-ldap-prot)） |
| `1644` | `Information` / `Field Engineering` | `15 Field Engineering = 5` で記録される高負荷 LDAP 検索（[4.4節](#ch71-observe-1644)） |

<a id="ch71-1644-thresholds" name="ch71-1644-thresholds"></a>

### 3.3 1644 の欄としきい値

前提：[2.1.1 診断ログのレベル](#ch71-overview-diag-levels)、[2.5 検索と LDAP の保護の記録](#ch71-search-ldap)

イベント `1644` は、`15 Field Engineering` を `5` に設定したうえで、`HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` の3つのしきい値レジストリ（いずれも `REG_DWORD`）のいずれかを超えた LDAP 検索を記録します[[6]](#ch71-ref-6)。判定の仕組みを[図71-12](#figure-71-ad-operational-event-logs-12)で確認します。

<a id="figure-71-ad-operational-event-logs-12" name="figure-71-ad-operational-event-logs-12"></a>

![図71-12 イベント 1644 の 3つのしきい値判定と絞り込みの手順](../images/71-ad-operational-event-logs-12.png)

**図71-12**　イベント 1644 の 3つのしきい値判定と絞り込みの手順

[図71-12](#figure-71-ad-operational-event-logs-12)が示す条件に従い、実行された LDAP 検索は調べた件数（`Expensive Search Results Threshold`）、返した件数との比率（`Inefficient Search Results Threshold`）、処理時間（`Search Time Threshold (msecs)`）の 3条件で判定されます。いずれか 1つでもしきい値を超えたときにイベント `1644` が記録されます。

| レジストリ値（`NTDS\Parameters`） | 既定値 | 意味 |
| --- | --- | --- |
| `Expensive Search Results Threshold` | 10,000 | 調べたエントリ数（`Visited entries`）がこの値以上の検索を記録[[6]](#ch71-ref-6) |
| `Inefficient Search Results Threshold` | 1,000 | 返した件数に比べて調べた件数が多すぎる検索を記録[[6]](#ch71-ref-6) |
| `Search Time Threshold (msecs)` | 30,000（未設定または 0 のとき） | 検索実行時間（`Search time (ms)`）がこのミリ秒以上の検索を記録[[6]](#ch71-ref-6) |

実運用で遅延する検索だけを記録するときは、調べた件数に関する 2項目を大きな値（あるいは既定のまま）に保ち、`Search Time Threshold (msecs)` を 100 ms など大きめの値から段階的に下げて原因クライアントとフィルターを特定します[[6]](#ch71-ref-6)。1644 の本文には `Client`、`Starting node`、`Filter`、`Visited entries`、`Returned entries`、`Used indexes`、`Pages referenced`、`Search time (ms)`、`Attributes Preventing Optimization`、`User` が出力されます[[2]](#ch71-ref-2)[[6]](#ch71-ref-6)。これらを見れば、どのアプリケーションのどの検索でインデックスが使われていないかを直接確認できます（イベント `1644` の各項目の詳しい読み方と集計方法は[第69章 3.2節](69-performance-resource-consumption.md#ch69-ldap-event-1644)）。

実機で確かめる：[4.4 負荷の高い検索のイベント 1644 を確認する](#ch71-observe-1644)

<a id="ch71-values" name="ch71-values"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.1.1 診断ログのレベル](#ch71-overview-diag-levels)、[3.2 診断ログのレベルの項目と既定](#ch71-diag-items)、[3.3 1644 の欄としきい値](#ch71-1644-thresholds)

| 項目 | 既定値・仕様 | 説明している節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| `NTDS\Diagnostics` の全 27項目 | すべて `0`（再起動なしで即時反映）[[1]](#ch71-ref-1) | [2.1.1節](#ch71-overview-diag-levels)、[3.2節](#ch71-diag-items) | [3.2.1節](#ch71-observe-ntds-diag) |
| `Expensive Search Results Threshold` | `10,000`[[6]](#ch71-ref-6) | [3.3節](#ch71-1644-thresholds) | [4.4節](#ch71-observe-1644) |
| `Inefficient Search Results Threshold` | `1,000`[[6]](#ch71-ref-6) | [3.3節](#ch71-1644-thresholds) | [4.4節](#ch71-observe-1644) |
| `Search Time Threshold (msecs)` | 未設定または `0` のとき `30,000` ms（再起動不要）[[6]](#ch71-ref-6) | [3.3節](#ch71-1644-thresholds) | [4.4節](#ch71-observe-1644) |
| `Directory Service` ログの既定最大サイズ | 約 1 MB（1,052,672バイト） | [2.1.1節](#ch71-overview-diag-levels) | [2.1.2節](#ch71-observe-log-list) |
| `DFS Replication` ログの既定最大サイズ | 約 14.8 MB（15,532,032バイト） | [2.4節](#ch71-sysvol-dfsr) | [2.1.2節](#ch71-observe-log-list)、[4.10節](#ch71-observe-dfsr) |
| `DNS Server` ログの既定最大サイズ | 100 MB（104,857,600バイト） | [2.10節](#ch71-time-dns-gpo) | [2.1.2節](#ch71-observe-log-list)、[4.8節](#ch71-observe-rid-time-dns) |
| `Microsoft-Windows-NTLM/Operational` ログの既定状態と最大サイズ | Windows Server 2025・Windows 11 24H2 以降で既定有効、最大サイズ約 1 MB（1,052,672バイト） | [2.8節](#ch71-ntlm-op)、[3.5節](#ch71-ws2025-diff) | [2.1.2節](#ch71-observe-log-list)、[4.7節](#ch71-observe-ntlm-op) |

<a id="ch71-ws2025-diff" name="ch71-ws2025-diff"></a>

### 3.5 Windows Server 2025 と最近の更新での違い

前提：[2.5 検索と LDAP の保護の記録](#ch71-search-ldap)、[2.7 Kerberos と証明書の記録](#ch71-kdc)、[2.8 NTLM の記録](#ch71-ntlm-op)

Windows Server 2025 と最近の更新プログラムで、移行やハードニングの状況を運用イベントから判断できる項目が増えました。Windows Server 2025 に固有なのは機密属性の保護で、NTLM 拡張監査と KDC の RC4 関連イベントは、更新プログラムを適用した以前の版の Windows Server でも使えます。

- **機密属性の非暗号化アクセス保護（3076〜3081）**：Windows Server 2025 の DC は、暗号化されていない LDAP 接続での機密属性の検索では属性を結果から外して 3079 を、変更・追加では要求をブロックして 3080・3081 を、Directory Service ログに記録します[[8]](#ch71-ref-8)。
- **NTLM 拡張監査（4020〜4023・4030〜4033）**：Windows Server 2025 と Windows 11 バージョン 24H2 以降では既定で有効となり、`Microsoft-Windows-NTLM/Operational` に記録されます[[3]](#ch71-ref-3)。Windows Server 2019／2022 では、2026年10月13日以降の更新プログラムを適用すると同じ監査が使えます。適用した DC で、チャネルとポリシーが有効かどうかを確認してください（[第76章 3.8節](76-cloud-identity-migration.md#ch76-values)）。Restrict NTLM ポリシーを設定していなくても、NTLM の使用理由（`Reason ID`）や交渉フラグ（署名・セッション鍵）、DC 側での検証詳細を確認できます[[3]](#ch71-ref-3)。Windows 11 26H2（ビルド 26300）と Windows Server 2025（ビルド 26100）では、クライアント側が 4020（情報）／4021（警告）、サーバー側が 4022（情報）／4023（警告）で記録されます[[3]](#ch71-ref-3)。
- **KDC の RC4 イベント（201〜209）**：KB5073381 以降の更新で追加されました。2026年7月の更新で監査モードが廃止され強制モードだけになったため[[23]](#ch71-ref-23)、現在は RC4 に依存した要求がブロックされたときの記録（203・204・208・209）が、依存するサービスやアカウントを System ログから見つける手がかりです[[24]](#ch71-ref-24)（[第31章 2.13節](31-kerberos.md#ch31-encryption-basics)）。

イベント `1644` の追加統計フィールド（`Attributes Preventing Optimization`、`Search time (ms)` など）は、Windows Server 2012 R2 の更新として導入された機能で、更新プログラム KB 2800945 により Windows Server 2012 と Windows Server 2008 R2 SP1 にも提供されました。Windows Server 2025 に限らず使えます（[第69章 3.1節](69-performance-resource-consumption.md#ch69-server2025-performance)）[[2]](#ch71-ref-2)。

実機で確かめる：[4.5 LDAP 保護の 2888 と機密属性の 3079 を確認する](#ch71-observe-ldap-prot)、[4.6 KDC の System ログを確認する](#ch71-observe-kdc)、[4.7 NTLM Operational ログを確認する](#ch71-observe-ntlm-op)

<a id="ch71-hands-on" name="ch71-hands-on"></a>

## 4. 実機で確かめる：運用ログと診断レベルによる動作の違い

<a id="ch71-ho-tools" name="ch71-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

この部では、PowerShell の `Get-WinEvent`・`Get-ItemProperty`・`Get-DfsrState`・`Invoke-Command` と、`repadmin`・`nltest`・`gpupdate`・`wevtutil` を使います。DC の Directory Service・DFS Replication・DNS Server・System ログを読むには、ドメイン管理者または対象ログの読み取り権限が必要です。

状態を変えるのは、`Directory Service` ログの最大サイズを広げる操作、診断ログ レベルを切り替える[4.4節](#ch71-observe-1644)・[4.5節](#ch71-observe-ldap-prot)、`gpupdate /force` を実行する[4.9節](#ch71-observe-gpo-op)、受信複製を一時停止する[4.12節](#ch71-observe-repl-stop)です。そのほかの節は、ログと設定を読みます。状態を変える操作と戻し方は、次の表のとおりです。

| 操作 | 変わること | 戻し方 |
| --- | --- | --- |
| `Directory Service` ログの最大サイズの拡張（下記） | 最大サイズが増え、ログ ファイルが使うディスク容量が増える | 控えた最大サイズ（バイト）を `wevtutil sl` の `/ms` で指定して戻す |
| `15 Field Engineering` の一時引き上げとしきい値変更（[4.4節](#ch71-observe-1644)） | しきい値を下げると、ほぼすべての LDAP 検索でイベント `1644` が出力され、ログ量と I/O 負荷が増える | 調査後に `15 Field Engineering` を元の値（既定 `0`）へ戻し、下げたしきい値レジストリも元へ戻す |
| `16 LDAP Interface Events` の一時引き上げ（[4.5節](#ch71-observe-ldap-prot)） | 未署名・平文バインドのたびにイベント `2889` が出力される | 調査後に `16 LDAP Interface Events` を元の値（既定 `0`）へ戻す |
| クライアントでの `gpupdate /force` 実行（[4.9節](#ch71-observe-gpo-op)） | 端末のグループポリシーが再適用され、設定が変わる場合がある | 検証用クライアントで実行し、必要に応じて変更前のポリシー状態を確認する |
| 2台目の DC（`dc02`）の受信複製一時停止（[4.12節](#ch71-observe-repl-stop)） | 2台目の DC が受信複製を拒否し、エラー 8457 と Directory Service イベント 1113 が記録される | `repadmin /options dc02.ad.example.com -DISABLE_INBOUND_REPL` で再開し、`repadmin /syncall` と `repadmin /replsummary` で復旧を確かめる |

この章の手順で使う試験用の値は、[4.4節](#ch71-observe-1644)の検索フィルター `(description=*OnOffTest1644On*)` と、[4.5節](#ch71-observe-ldap-prot)の存在しないアカウント名 `nonexistent-ldap-check` だけです。どちらもオブジェクトを作成しません。

`Directory Service` ログは、既定の最大サイズが約 1 MB（[3.4節](#ch71-values)）で、診断レベルを上げると短時間で上書きされます。診断レベルを上げる前に、`wevtutil sl` の `/ms`（最大サイズ。バイト単位）で広げます[[22]](#ch71-ref-22)。[[1]](#ch71-ref-1) は、Field Engineering の記録に先立って `Directory Service` ログを 200 MB に増やすよう案内しています。`/ms` の最小値は 1048576 バイトで、値は 64 KB の倍数に丸められます[[22]](#ch71-ref-22)。

```powershell
wevtutil gl "Directory Service"                       # 現在の maxSize（バイト）を控える
wevtutil sl "Directory Service" /ms:209715200         # 200 MB に広げる
wevtutil sl "Directory Service" /ms:<控えたバイト数>  # 調査後に元へ戻す
```

<a id="ch71-observe-kcc" name="ch71-observe-kcc"></a>

### 4.2 KCC のトポロジー記録を確認する

イベントビューアー（`eventvwr.msc`）で **Applications and Services Logs → Directory Service** を開きます。右ペインの **Filter Current Log...**（現在のログをフィルター）でイベント ID **`1311, 1865`** を指定すると、KCC のトポロジー警告・エラーを確認できます（[2.3節](#ch71-replication)）。複製リンク失敗も含める場合は **`1925`** を追加します。GUI のフィルター画面にある **XML** タブで組み立てる XPath クエリは、PowerShell の `Get-WinEvent -LogName 'Directory Service' -FilterXPath "*[System[(EventID=1311 or EventID=1865 or EventID=1925)]]"` と同じ条件で抽出できるため、複数 DC へまとめて照会するときはコマンドへそのまま移せます。

<a id="ch71-screen-verify-62-06" name="ch71-screen-verify-62-06"></a>

![画面71-4 イベントビューアーで見た Directory Service ログの KCC イベント 1865 プロパティ](../images/captures/VERIFY-68-06.png)

**画面71-4**　イベントビューアーで見た Directory Service ログの KCC イベント 1865 プロパティ

[画面71-4](#ch71-screen-verify-62-06)は、DC の `Directory Service` ログに記録された KCC 警告イベント `1865` のプロパティ画面です。`1865` は到達できないサイト名を、同じチャネルで確認する `1311` は接続情報が不足するパーティションを記録します。読み方は次の表のとおりです。

| イベント ID | ログ名 / ソース | レベル / タスク | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `1865` | `Directory Service` / `Microsoft-Windows-ActiveDirectory_DomainService` | `Warning` / `Knowledge Consistency Checker` | 完全なスパニングツリーを作れず到達不能なサイト名（例：`CN=Osaka,CN=Sites,...`）を列挙 | どのサイトとの[サイトリンク](../GLOSSARY.md#term-site-link)や中継する DC に障害があるか |
| `1311` | `Directory Service` / `Microsoft-Windows-ActiveDirectory_DomainService` | `Error` / `Knowledge Consistency Checker` | 対象パーティション（`CN=Configuration,...` や `DC=DomainDnsZones,...`）で接続情報が不足 | パーティション単位でトポロジー構築に失敗している |

イベントが記録されていないことは、複製が成功している証拠の一部にすぎません。`repadmin /replsummary` で最新の複製成功時刻も確かめます。PowerShell で KCC 関連イベントをまとめて確認するには、次を使います。

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 1311, 1865, 1925 } -MaxEvents 10 -ErrorAction SilentlyContinue |
  Select-Object TimeCreated, Id, LevelDisplayName, @{ n = 'Summary'; e = { ($_.Message -split "`r?`n")[0] } } | Format-Table -AutoSize
```

<a id="ch71-observe-showbackup-2089" name="ch71-observe-showbackup-2089"></a>

### 4.3 パーティションごとの最終バックアップ時刻とイベント 2089 を確認する

`repadmin /showbackup` でパーティションごとの最終バックアップ記録（`dSASignature`）を確かめ、あわせてイベントビューアー（**Applications and Services Logs → Directory Service**、イベント ID **`2089`**、[2.3節](#ch71-replication)）でバックアップ遅延警告の有無を照合します。

```powershell
repadmin /showbackup dc01 | Select-String 'DC=|CN=|dSASignature|Last Backup'
$ev = Get-WinEvent -FilterHashtable @{LogName='Directory Service'; Id=2089} -MaxEvents 4 -ErrorAction SilentlyContinue; "Event 2089 count on DC01: $(@($ev).Count)"
$ev | Select-Object TimeCreated,Id,@{n='Summary';e={($_.Message -split "`r?`n")[0]}} | Format-Table -AutoSize
```

<a id="ch71-screen-verify-59-13" name="ch71-screen-verify-59-13"></a>

![画面71-5 repadmin /showbackup の dSASignature 最終時刻とイベント 2089 件数](../images/captures/VERIFY-68-13.png)

**画面71-5**　repadmin /showbackup の dSASignature 最終時刻とイベント 2089 件数

[画面71-5](#ch71-screen-verify-59-13)では、5つのパーティションすべてに直近の `dSASignature` 最終バックアップ時刻が記録され、バックアップ遅延警告のイベント `2089` が 0件であることが確認できます。正常時としきい値超過時の違いは次のとおりです。

| バックアップの状態 | `dSASignature` とイベント `2089` の現れ方 |
|---|---|
| 定期バックアップが正常（遅延しきい値以内） | 5 パーティション（`ForestDnsZones`・`DomainDnsZones`・`Schema`・`Configuration`・ドメインの[名前付けコンテキスト](../GLOSSARY.md#term-nc) `NC`）の最終時刻が新しく、`2089` は 0件 |
| しきい値超過：長期間ボリューム シャドウ コピー サービス（VSS）によるバックアップなし | `Directory Service` ログに警告 `2089` が記録される |

`dSASignature` はフォレスト内のいずれかの DC で正規の VSS バックアップが完了したときに複製されるため、特定 DC 単体の [System State](../GLOSSARY.md#term-system-state) 取得実績は `wbadmin get versions` も併用して確認します（[第27章 2.5節](27-recovery-recycle-bin.md#ch27-system-state-backup)）。

<a id="ch71-observe-1644" name="ch71-observe-1644"></a>

### 4.4 負荷の高い検索のイベント 1644 を確認する

検索診断ログ **`15 Field Engineering`** を **`0`（OFF・既定）** と **`5`（ON）** で切り替え、インデックスのない属性（`(description=*...*)`）で検索を実行したときの `Directory Service` ログの変化（[2.5節](#ch71-search-ldap)・[3.3節](#ch71-1644-thresholds)）を比べます。イベントビューアー（`eventvwr.msc`）で **Applications and Services Logs → Directory Service** を開き、右ペインの **Filter Current Log...**（現在のログをフィルター）でイベント ID **`1644`** を指定します。

| `15 Field Engineering` の設定（前後比較） | インデックスなし全検索を実行したときの動作 | `Directory Service` ログのイベント `1644` |
|---|---|---|
| **OFF（既定値 `0`）** | 高負荷・非効率な検索が走っても検索詳細はログに出ない | **0件**（記録されない） |
| **ON（`5`＋しきい値設定）** | 同じ検索を実行すると即座に検索詳細が記録される | **1件記録**（調べた件数・返した件数・使用インデックス・所要時間をイベントビューアーで確認できる） |
| **元に戻す（`0`＋しきい値を既定へ復元）** | 詳細出力が停止し、通常負荷に戻る | `1644` の出力が止まる |

> [!WARNING]
> `15 Field Engineering = 5` は検索ごとにログ量と I/O 負荷が増えます。確認が終わったら必ず値を `0` に戻し、一時的に下げたしきい値（`Expensive Search Results Threshold` など）も元へ戻してください。

検証環境で変更前の値を控え、一時的に ON にしてイベント `1644` を記録し、元へ戻す手順は次のとおりです。

```powershell
$diag = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics'
$parm = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters'

# 変更前の値を控える
$origFieldEng  = (Get-ItemProperty -Path $diag -Name '15 Field Engineering' -ErrorAction SilentlyContinue).'15 Field Engineering'
$origExpensive = (Get-ItemProperty -Path $parm -Name 'Expensive Search Results Threshold' -ErrorAction SilentlyContinue).'Expensive Search Results Threshold'
$origIneff     = (Get-ItemProperty -Path $parm -Name 'Inefficient Search Results Threshold' -ErrorAction SilentlyContinue).'Inefficient Search Results Threshold'

# ON（5＋検証用しきい値）へ切り替え、非索引属性を検索して 1644 を確認する
Set-ItemProperty -Path $diag -Name '15 Field Engineering' -Type DWord -Value 5
Set-ItemProperty -Path $parm -Name 'Expensive Search Results Threshold' -Type DWord -Value 1
Set-ItemProperty -Path $parm -Name 'Inefficient Search Results Threshold' -Type DWord -Value 1
Get-ADObject -LDAPFilter '(description=*OnOffTest1644On*)' | Out-Null

Get-WinEvent -LogName 'Directory Service' -FilterXPath "*[System[EventID=1644]]" -MaxEvents 1 |
  Select-Object TimeCreated, Id, ProviderName, Message | Format-List

# 元の値へ戻す（未設定だったしきい値は削除する）
Set-ItemProperty -Path $diag -Name '15 Field Engineering' -Type DWord -Value $(if ($null -ne $origFieldEng) { [int]$origFieldEng } else { 0 })
if ($null -ne $origExpensive) { Set-ItemProperty -Path $parm -Name 'Expensive Search Results Threshold' -Type DWord -Value $origExpensive } else { Remove-ItemProperty -Path $parm -Name 'Expensive Search Results Threshold' -ErrorAction SilentlyContinue }
if ($null -ne $origIneff) { Set-ItemProperty -Path $parm -Name 'Inefficient Search Results Threshold' -Type DWord -Value $origIneff } else { Remove-ItemProperty -Path $parm -Name 'Inefficient Search Results Threshold' -ErrorAction SilentlyContinue }
```

<a id="ch71-screen-verify-62-03" name="ch71-screen-verify-62-03"></a>

![画面71-6 イベントビューアーで見た Directory Service ログのイベント 1644 プロパティ](../images/captures/VERIFY-68-03.png)

**画面71-6**　イベントビューアーで見た Directory Service ログのイベント 1644 プロパティ

[画面71-6](#ch71-screen-verify-62-03)は、DC の `Directory Service` ログに記録されたイベント `1644` のプロパティ画面（上部）です。画面上部の項目と、本文を下へスクロールして確認する項目を次の表に整理します。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Directory Service` / `Microsoft-Windows-ActiveDirectory_DomainService` | AD DS の運用・診断ログ |
| イベント ID / タスク | `1644` / `Field Engineering` | しきい値を超えた LDAP 検索の詳細記録（イベント 1644） |
| 画面上部の項目 | `Client`（`[::1]:61590` などの接続元 IP・ポート）、`Starting node`、`Filter`、`Search scope`、`Attribute selection` | どのサーバー・端末からどの条件の検索が送られたか |
| 本文下部の項目 | `Visited entries`、`Returned entries`、`Used indexes`、`Pages referenced`、`Search time (ms)`、`Attributes Preventing Optimization` | `Visited entries`・`Pages referenced` が大きく、`Used indexes` が `DNT_index` になっている検索を優先して改善する |

<a id="ch71-observe-ldap-prot" name="ch71-observe-ldap-prot"></a>

### 4.5 LDAP 保護の 2888 と機密属性の 3079 を確認する

LDAP 署名・平文バインド診断ログ **`16 LDAP Interface Events`** を **`0`（OFF・既定）** と **`2`（ON）** で切り替えたときの変化と、機密属性保護イベント `3079`（[2.5節](#ch71-search-ldap)・[3.5節](#ch71-ws2025-diff)）を確認します。イベントビューアー（`eventvwr.msc`）で **Applications and Services Logs → Directory Service** を開き、イベント ID **`2888, 3079`** で絞り込みます。個別クライアントを特定するときは **`2889`** を追加します。

| `16 LDAP Interface Events` の設定（前後比較） | 未署名・平文の単純バインドが来たときの動作 | `Directory Service` ログの記録 |
|---|---|---|
| **OFF（既定値 `0`）** | 24時間ごとの件数集計だけを残し、個別の接続元は記録しない | 集計の `2888`（または `2887`）は出るが、個別の **`2889` は 0件** |
| **ON（`2`）** | 単純バインドを試行するたびに接続元を個別に記録する | **`2889` が記録**され、接続元 IP・バインドしたアカウント・署名なしを特定できる |
| **元に戻す（`0`）** | 個別記録を停止し、通常の集計のみへ戻る | `2889` の出力が止まる |

<a id="ch71-screen-verify-62-04" name="ch71-screen-verify-62-04"></a>

![画面71-7 イベントビューアーで見た Directory Service ログのイベント 2888 プロパティ](../images/captures/VERIFY-68-04.png)

**画面71-7**　イベントビューアーで見た Directory Service ログのイベント 2888 プロパティ

[画面71-7](#ch71-screen-verify-62-04)は、DC の `Directory Service` ログに記録されたイベント `2888` のプロパティ画面です。`2888` とあわせて確認する機密属性保護イベント `3079` の読み方を次の表に整理します。

| イベント ID | ログ名 / ソース | レベル / タスク | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `2888` | `Directory Service` / `Microsoft-Windows-ActiveDirectory_DomainService` | `Information` / `LDAP Interface` | 過去 24時間の未署名 [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）バインドや平文単純バインドの件数集計と、診断レベル 2 以上への案内 | 移行が必要なクライアントが存在する合図。個別特定のため `16 LDAP Interface Events = 2` にして `2889` を取得する |
| `3079` | `Directory Service` / `Microsoft-Windows-ActiveDirectory_DomainService` | `Warning` / `Security` | 非暗号化 LDAP 接続での検索で、機密属性を結果から外した記録（クライアントにエラーは返らない） | Windows Server 2025 で保護が働いている。該当アプリを LDAPS や署名・暗号化バインドへ切り替える |

`16 LDAP Interface Events` を一時的に `2` へ上げて個別記録 `2889` を確認して元へ戻す手順と、`2888`・`3079` の本文を抜き出すコマンドは次のとおりです。

```powershell
$diag = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics'
$origLdap = (Get-ItemProperty -Path $diag -Name '16 LDAP Interface Events' -ErrorAction SilentlyContinue).'16 LDAP Interface Events'
Set-ItemProperty -Path $diag -Name '16 LDAP Interface Events' -Type DWord -Value 2
# 検証環境で TCP 389 への単純バインドを 1 回試行し（署名必須 DC では拒否されつつ 2889 が記録される）、確認後に元の値へ戻す
Add-Type -AssemblyName System.DirectoryServices.Protocols
$c = [System.DirectoryServices.Protocols.LdapConnection]::new('dc01.ad.example.com:389')
$c.AuthType = [System.DirectoryServices.Protocols.AuthType]::Basic
$bad = [guid]::NewGuid().ToString('N')   # 存在しないアカウントに渡す失敗用の値（実行のたびに乱数で作る）
try { $c.Bind([System.Net.NetworkCredential]::new('nonexistent-ldap-check', $bad, 'AD')) } catch {} finally { $c.Dispose(); Remove-Variable bad }
Get-WinEvent -LogName 'Directory Service' -FilterXPath "*[System[EventID=2889]]" -MaxEvents 3 -ErrorAction SilentlyContinue |
  Select-Object TimeCreated, Id, Message | Format-List
Set-ItemProperty -Path $diag -Name '16 LDAP Interface Events' -Type DWord -Value $(if ($null -ne $origLdap) { [int]$origLdap } else { 0 })

Get-WinEvent -LogName 'Directory Service' -FilterXPath "*[System[EventID=2888]]" -MaxEvents 1 |
  Select-Object TimeCreated, Id, @{ n = 'Message'; e = { ($_.Message -split "`r?`n")[0..13] -join "`n" } } | Format-List

Get-WinEvent -LogName 'Directory Service' -FilterXPath "*[System[EventID=3079]]" -MaxEvents 1 |
  Select-Object TimeCreated, Id, Message | Format-List
```

<a id="ch71-observe-kdc" name="ch71-observe-kdc"></a>

### 4.6 KDC の System ログを確認する

DC の `System` ログから、プロバイダー `Microsoft-Windows-Kerberos-Key-Distribution-Center`（イベントビューアーではソース `Kerberos-Key-Distribution-Center`）のイベントを PowerShell で一覧します。対象は RC4 に関するイベント（`201`〜`209`、[2.7節](#ch71-kdc)）と、KDC 証明書に関するイベント（`19`・`29`・`32`）です。

イベントビューアーの `Windows Logs` → `System` の XML フィルターおよび `Get-WinEvent -FilterXPath` で KDC のイベント `19`・`29`・`32` を絞り込む XPath 1.0 式は次のとおりです。

```xml
*[System[Provider[@Name='Microsoft-Windows-Kerberos-Key-Distribution-Center'] and (EventID=19 or EventID=29 or EventID=32)]]
```

```powershell
Get-WinEvent -LogName System `
  -FilterXPath "*[System[Provider[@Name='Microsoft-Windows-Kerberos-Key-Distribution-Center'] and (EventID>=201 and EventID<=209)]]" `
  -MaxEvents 5 -ErrorAction SilentlyContinue

Get-WinEvent -LogName System `
  -FilterXPath "*[System[Provider[@Name='Microsoft-Windows-Kerberos-Key-Distribution-Center'] and (EventID=19 or EventID=29 or EventID=32)]]" `
  -MaxEvents 6 -ErrorAction SilentlyContinue |
  Select-Object TimeCreated, Id, LevelDisplayName, @{ n = 'Summary'; e = { ($_.Message -split "`r?`n")[0] } } |
  Format-Table -AutoSize
```

<a id="ch71-screen-verify-62-09" name="ch71-screen-verify-62-09"></a>

![画面71-8 イベントビューアーで見た DC の System ログの KDC イベント 19・29・32 一覧](../images/captures/VERIFY-68-09.png)

**画面71-8**　イベントビューアーで見た DC の System ログの KDC イベント 19・29・32 一覧

[画面71-8](#ch71-screen-verify-62-09)では、イベントビューアーの XML フィルターで KDC 証明書に関する警告 `32`（KDC EKU のない証明書を使用）、エラー `19`（スマートカードログオン試行時の KDC 証明書不備）、警告 `29`（スマートカードログオンに使える KDC 証明書が見つからない）を並べて表示しています（あわせて `201`〜`209` は 0件で、RC4 に関するイベントは記録されていません）。ソースを指定せず ID `19` だけで絞ると別プロバイダーのイベントも混ざるため、必ず KDC プロバイダーで絞り込みます。主な KDC イベントの読み方は次の表のとおりです。

| イベント ID | ログ名 / ソース | レベル | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `32` | `System` / `Microsoft-Windows-Kerberos-Key-Distribution-Center` | `Warning` | KDC 拡張キー使用法（EKU）を含まない証明書を使用している | DC 証明書のテンプレートや EKU 構成の見直しが必要 |
| `19` | `System` / `Microsoft-Windows-Kerberos-Key-Distribution-Center` | `Error` | スマートカードログオンが試行されたが、適切な KDC 証明書がなく PKINIT を使えなかった | DC に有効な KDC 証明書が入っていない状態で証明書ログオンが失敗した |
| `29` | `System` / `Microsoft-Windows-Kerberos-Key-Distribution-Center` | `Warning` | スマートカードログオンに使える KDC 証明書が見つからない、または検証できない | PKINIT を使う前に DC 証明書の登録と信頼チェーンを確認する必要がある |

<a id="ch71-observe-ntlm-op" name="ch71-observe-ntlm-op"></a>

### 4.7 NTLM Operational ログを確認する

DC やメンバーサーバーでイベントビューアー（`eventvwr.msc`）を開き、**Applications and Services Logs → Microsoft → Windows → NTLM → Operational** を選びます。続けて、イベント ID **`4020, 4021, 4022, 4023, 8004`** で絞り込みます（[2.8節](#ch71-ntlm-op)）。

<a id="ch71-screen-verify-62-10" name="ch71-screen-verify-62-10"></a>

![画面71-9 イベントビューアーで見た Microsoft-Windows-NTLM/Operational ログのイベント 4022 プロパティ](../images/captures/VERIFY-68-10.png)

**画面71-9**　イベントビューアーで見た Microsoft-Windows-NTLM/Operational ログのイベント 4022 プロパティ

[画面71-9](#ch71-screen-verify-62-10)は、`Microsoft-Windows-NTLM/Operational` ログに記録されたイベント `4022` のプロパティ画面（上部）です。イベントの項目と、NTLM 監査ポリシーの ON／OFF で記録が変わる仕組みを次の表に整理します。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Microsoft-Windows-NTLM/Operational` / `NTLM`（プロバイダー名 `Microsoft-Windows-NTLM`） | NTLM の利用理由・署名状態・制限ポリシーを記録する専用ログ |
| イベント ID / レベル / タスク | `4022` / `Information` / `Auditing NTLM` | リモート クライアントが NTLM でこのサーバーへ認証した記録（`Process Name: SYSTEM`、`Process PID: 0x4`） |
| 画面上部と下部の詳細欄 | 上部に `Negotiated Flags`・`NTLM Version`・`Session Key Status`、下部に `Reason ID`・`MIC Status` | NTLM にフォールバックした理由（IP 接続など）とセッション保護の強さを判断できる（[第32章 4.7節](32-ntlm-authentication.md#ch32-observe-signing)） |

| NTLM 監査ポリシーの状態 | 記録されるイベント | 違い |
|---|---|---|
| 既定（Windows Server 2025／Restrict NTLM 監査 OFF） | 拡張監査（KB5064479、既定有効）の `4020〜4023`（DC 側は `4030〜4033`）が記録される[[3]](#ch71-ref-3) | Restrict NTLM ポリシー未設定でも NTLM の利用理由とフラグを追えるが、`8001〜8004` は出ない |
| Restrict NTLM 監査 ON（GPO で発信・受信・ドメイン内 NTLM 監査を有効） | 上記に加えて `8001`（クライアント発信）・`8002`／`8003`（サーバー受信）・`8004`（DC パススルー）が記録される | 遮断ポリシー適用前に影響範囲をクライアント・サーバー・DC で洗い出せる |

Restrict NTLM を監査（発信 `8001`・受信 `8002`／`8003`・DC `8004`）から送信拒否へ切り替えると、IP アドレス指定の Server Message Block（SMB）共有接続は失敗し、発信側に NTLM の送信ブロックを示す `4001` が記録されます（このログの `4001` は、グループポリシーの `4001` とは別のイベントです）。さらに宛先を例外リストに加えると、その接続は再び成功し、発信側には `4001` が記録されず `4020` だけが記録されます（[第32章 4.6節](32-ntlm-authentication.md#ch32-screen-verify-32-19)）。

メンバーサーバーとドメインコントローラーを横断して並べたい場合は、次の PowerShell コマンドを使います。

```powershell
Invoke-Command -ComputerName srv01, dc01 -ScriptBlock {
  Get-WinEvent -LogName 'Microsoft-Windows-NTLM/Operational' `
    -FilterXPath "*[System[(EventID=4020 or EventID=4021 or EventID=4022 or EventID=4023 or EventID=8004)]]" `
    -MaxEvents 4 -ErrorAction SilentlyContinue |
    Select-Object @{ n = 'Host'; e = { $env:COMPUTERNAME } }, TimeCreated, Id, LevelDisplayName,
                  @{ n = 'Summary'; e = { ($_.Message -split "`r?`n")[0] } }
} | Sort-Object TimeCreated -Descending | Select-Object Host, TimeCreated, Id, LevelDisplayName, Summary | Format-Table -AutoSize
```

<a id="ch71-observe-rid-time-dns" name="ch71-observe-rid-time-dns"></a>

### 4.8 RID・時刻・DNS Server の記録を確認する

DC のイベントビューアー（`eventvwr.msc`）で **Windows Logs → System**（Windows ログ → システム）を開き、イベント ID **`16647, 16648`**（RID プール要求と割り当て成功、[2.9節](#ch71-rid-fsmo)）で絞り込みます。時刻同期（ソース `Microsoft-Windows-Time-Service`）と **Applications and Services Logs → DNS Server**（[2.10節](#ch71-time-dns-gpo)）もあわせて確認します。

<a id="ch71-screen-verify-62-11" name="ch71-screen-verify-62-11"></a>

![画面71-10 イベントビューアーで見た System ログの SAM イベント 16648 プロパティ](../images/captures/VERIFY-68-11.png)

**画面71-10**　イベントビューアーで見た System ログの SAM イベント 16648 プロパティ

[画面71-10](#ch71-screen-verify-62-11)は、DC の `System` ログに記録された RID プール要求完了イベント `16648` のプロパティ画面です。対になる要求開始の `16647` や、時刻・DNS Server ログの確認ポイントを次の表に整理します。

| イベント ID | ログ名 / ソース | レベル | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `16647` | `System` / `Microsoft-Windows-Directory-Services-SAM` | `Information` | DC が新しい相対識別子（RID）プールの要求を開始 | [RID マスター](../GLOSSARY.md#term-rid-master)へ新しい RID ブロックを要求した |
| `16648` | `System` / `Microsoft-Windows-Directory-Services-SAM` | `Information` | 新しい RID プールの要求が正常完了 | RID プール割り当てが完了し、新規オブジェクト作成を継続できる |
| `36` / `4005` など | `System`（`Time-Service`）／`DNS Server` | `Warning` / `Information` | 外部時刻源との未同期警告（`36`）や AD 統合ゾーンに関する記録（`4005`） | 下位基盤の時刻同期・AD 統合ゾーンの異常を早期に把握できる |

RID・時刻・DNS の3つをまとめて PowerShell で抜き出す場合は、次を使います。

```powershell
Get-WinEvent -LogName System `
  -FilterXPath "*[System[Provider[@Name='Microsoft-Windows-Directory-Services-SAM'] and (EventID>=16645 and EventID<=16658)]]" `
  -MaxEvents 5 -ErrorAction SilentlyContinue

Get-WinEvent -LogName System `
  -FilterXPath "*[System[Provider[@Name='Microsoft-Windows-Time-Service']]]" -MaxEvents 4 |
  Select-Object TimeCreated, Id, LevelDisplayName, @{ n = 'Summary'; e = { ($_.Message -split "`r?`n")[0] } } | Format-Table -AutoSize

Get-WinEvent -LogName 'DNS Server' -MaxEvents 5 |
  Select-Object TimeCreated, Id, LevelDisplayName, @{ n = 'Summary'; e = { ($_.Message -split "`r?`n")[0] } } | Format-Table -AutoSize
```

<a id="ch71-observe-gpo-op" name="ch71-observe-gpo-op"></a>

### 4.9 グループポリシー処理の流れを Operational ログで確認する

クライアント端末で `gpupdate /force` を実行します。続いてイベントビューアー（`eventvwr.msc`）で **Applications and Services Logs → Microsoft → Windows → GroupPolicy → Operational** を表示します。イベント ID **`4004, 5312, 5313, 8004`** で絞り込み（[2.10節](#ch71-time-dns-gpo)）、同じ `ActivityId` を持つイベントをたどると、1回のポリシー適用の開始から完了までを追えます。

<a id="ch71-screen-verify-62-12-a" name="ch71-screen-verify-62-12-a"></a>

![画面71-11a イベントビューアーで見た GroupPolicy/Operational ログのイベント 5313 プロパティ](../images/captures/VERIFY-68-12-a.png)

**画面71-11a**　イベントビューアーで見た GroupPolicy/Operational ログのイベント 5313 プロパティ

[画面71-11a](#ch71-screen-verify-62-12-a)は、フィルタ除外された GPO を示すイベント `5313` のプロパティ画面です。同じ `ActivityId` で並べて確認する開始（`4004`）・適用対象（`5312`）・完了（`8004`）とあわせて、読み方を次の表に整理します。

| イベント ID | ログ名 / ソース | 主な記録内容 | ここから分かること |
|---|---|---|---|
| `4004` | `Microsoft-Windows-GroupPolicy/Operational` / `Microsoft-Windows-GroupPolicy` | 手動ポリシー処理の開始 | 1回の `gpupdate` セッションの起点（`ActivityId` の開始） |
| `5312` | `Microsoft-Windows-GroupPolicy/Operational` / `Microsoft-Windows-GroupPolicy` | 適用対象の GPO 一覧（`List of applicable Group Policy objects`） | 端末が実際に適用対象と判定した GPO |
| `5313` | `Microsoft-Windows-GroupPolicy/Operational` / `Microsoft-Windows-GroupPolicy` | フィルタ除外された GPO 一覧（例：`Local Group Policy / Not Applied (Empty)`） | なぜ対象 GPO が外れたか（空・セキュリティ フィルタ・Windows Management Instrumentation（WMI）フィルタなど） |
| `8004` | `Microsoft-Windows-GroupPolicy/Operational` / `Microsoft-Windows-GroupPolicy` | コンピューター手動ポリシー処理の完了と所要時間（例：`0 seconds`） | 処理全体がエラーなく終わったか、遅延がなかったか |

<a id="ch71-screen-verify-62-12-b" name="ch71-screen-verify-62-12-b"></a>

![画面71-11b 同じ ActivityId で抽出した GPO 処理の後半（5320・4016・5016・8004）](../images/captures/VERIFY-68-12-b.png)

**画面71-11b**　同じ ActivityId で抽出した GPO 処理の後半（5320・4016・5016・8004）

同じ `ActivityId` に属するすべてのイベントを 1つの表で時系列に並べたい場合は、次の PowerShell コマンドを使います。

```powershell
gpupdate /force

$act = (Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' `
  -FilterXPath "*[System[(EventID=8004 or EventID=8000)]]" -MaxEvents 1).ActivityId
Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' -MaxEvents 120 |
  Where-Object { $_.ActivityId -eq $act } | Sort-Object RecordId |
  Select-Object TimeCreated, Id, @{ n = 'Summary'; e = { ($_.Message -split "`r?`n")[0] } } | Format-Table -AutoSize
```

[画面71-11b](#ch71-screen-verify-62-12-b)のように、拡張の確認を示す `5320` に続いて Registry 拡張や Security 拡張の `4016`→`5016`（処理時間）と完了 `8004` が並ぶため、GPO が適用されないときに、フィルターで除外されたのか、CSE の処理で失敗したのかをすぐに見分けられます。

同じ `Microsoft-Windows-GroupPolicy/Operational` チャネルでは、処理の進行やセッション完了のイベント（`5320`・`5321`・`5117`）も確認できます。

<a id="ch71-screen-verify-62-01" name="ch71-screen-verify-62-01"></a>

![画面71-11c イベントビューアーで見た GroupPolicy/Operational ログのイベント 5320 プロパティ](../images/captures/VERIFY-68-01.png)

**画面71-11c**　イベントビューアーで見た GroupPolicy/Operational ログのイベント 5320 プロパティ

[画面71-11c](#ch71-screen-verify-62-01)は、`Microsoft-Windows-GroupPolicy/Operational` に記録されたイベント `5320` のプロパティ画面です。`5320` は同じ ID で文言が複数あります。この画面は `Initializing service instance state to detect previous instances of the service.` を、画面71-11b は `Checking for Group Policy client extensions that are not part of the system.` を示します。処理の進行とセッション完了を示す主なイベントを次の表に整理します。

| イベント ID | ログ名 / ソース | 主な記録内容 | ここから分かること |
|---|---|---|---|
| `5321` / `5320` | `Microsoft-Windows-GroupPolicy/Operational` / `Microsoft-Windows-GroupPolicy` | 処理の進行を示すメッセージ（画面71-11c は `Initializing service instance state to detect previous instances of the service.`、画面71-11b は拡張の確認） | 処理が進んでいること。意味は文言で読み分ける |
| `5117` | `Microsoft-Windows-GroupPolicy/Operational` / `Microsoft-Windows-GroupPolicy` | `Group policy session completed successfully.` | グループポリシー セッションの正常完了 |

<a id="ch71-observe-dfsr" name="ch71-observe-dfsr"></a>

### 4.10 SYSVOL の DFSR の状態とログを確認する

DC の `DFS Replication` ログで、SYSVOL の初期同期イベントとダーティシャットダウン設定（[2.4節](#ch71-sysvol-dfsr)）を確認します。

#### 4.10.1 初期同期のイベントと状態を確認する

DC のイベントビューアー（`eventvwr.msc`）で **Applications and Services Logs → DFS Replication** を開き、イベント ID **`4604, 4614`** で絞り込みます。異常停止まで見る場合は **`2212, 2213, 2214, 4012, 4114, 4602`** を追加します。あわせて `Get-DfsrState` で現在の転送状況も確認します。

<a id="ch71-screen-verify-62-07" name="ch71-screen-verify-62-07"></a>

![画面71-12 イベントビューアーで見た DFS Replication ログのイベント 4604 プロパティ](../images/captures/VERIFY-68-07.png)

**画面71-12**　イベントビューアーで見た DFS Replication ログのイベント 4604 プロパティ

[画面71-12](#ch71-screen-verify-62-07)は、追加 DC の `DFS Replication` ログに記録された初期同期完了イベント `4604` のプロパティ画面です。同じチャネルで初期同期待機を示すイベント `4614` との違いを次の表に整理します。

| イベント ID | ログ名 / ソース | レベル | 主な記録内容 | 状態遷移での意味 |
|---|---|---|---|---|
| `4614` | `DFS Replication` / `DFSR` | `Warning` | `C:\WINDOWS\SYSVOL\domain` を初期化し、パートナー DC（`dc01.ad.example.com`）との初期同期を待機中 | 初期同期が完了する前（この段階では `SYSVOL` 共有は未公開） |
| `4604` | `DFS Replication` / `DFSR` | `Information` | パートナー DC との初期同期が完了し、SYSVOL 複製フォルダーが利用可能になった | 初期同期の完了（`SYSVOL`・`NETLOGON` 共有が公開される） |

共有の公開（`Get-SmbShare`）と `GPT.INI` のバージョン一致もあわせて確認します。`Get-DfsrState` の出力が空でも、バックログが 0 とは限らないためです。

<a id="ch71-observe-dfsr-dirty-shutdown-config" name="ch71-observe-dfsr-dirty-shutdown-config"></a>

#### 4.10.2 ダーティシャットダウンの記録と自動回復設定を確認する

DC のイベントビューアー（**Applications and Services Logs → DFS Replication**、イベント ID **`2212, 2213, 2214`**）または PowerShell で、ダーティシャットダウン関連イベントの有無を確認します。あわせて、レジストリ `HKLM:\SYSTEM\CurrentControlSet\Services\DFSR\Parameters` または WMI の `root\MicrosoftDFS` 名前空間にある `DfsrMachineConfig` クラスで、`StopReplicationOnAutoRecovery` の設定値を確かめます。停止時に `ResumeReplication` メソッドを呼ぶ対象は、ボリューム単位の `DfsrVolumeConfig` クラスです（[第13章 2.6.3節](13-sysvol-dfsr.md#ch13-initial-sync-recovery-a6f54da)・[4.6.3節](13-sysvol-dfsr.md#ch13-observe-offline-limits)）。

```powershell
# 確認コマンドの例：ダーティシャットダウン関連イベントと StopReplicationOnAutoRecovery を照会する
Get-WinEvent -FilterHashtable @{LogName='DFS Replication'; Id=2212,2213,2214} -MaxEvents 6 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,LevelDisplayName -AutoSize
Get-WmiObject -Namespace root\MicrosoftDFS -Class DfsrVolumeConfig | Select-Object VolumePath,StopReplicationOnAutoRecovery | Format-List
Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Services\DFSR\Parameters' -Name StopReplicationOnAutoRecovery -ErrorAction SilentlyContinue | Select-Object StopReplicationOnAutoRecovery
Get-CimInstance -Namespace root/MicrosoftDFS -ClassName DfsrMachineConfig | Select-Object StopReplicationOnAutoRecovery
```

<a id="ch71-screen-verify-59-16" name="ch71-screen-verify-59-16"></a>

![画面71-13 DFS Replication ログの 2212〜2214 検索と DfsrVolumeConfig の照会結果](../images/captures/VERIFY-68-16.png)

**画面71-13**　DFS Replication ログの 2212〜2214 検索と DfsrVolumeConfig の照会結果

[画面71-13](#ch71-screen-verify-59-16)の上段のとおり、平常時の DC ではダーティシャットダウンを示す `2212`〜`2214` は 0件です。画面下段はボリューム構成（`DfsrVolumeConfig`）の照会で、このクラスには `StopReplicationOnAutoRecovery` の値が入らないため空欄です。設定値自体はマシン単位の `DfsrMachineConfig` と `HKLM:\SYSTEM\CurrentControlSet\Services\DFSR\Parameters` に置かれ、Windows Server の DC では既定で **`0`**（自動回復有効）です（レジストリ値が `0` である実機確認画面は第13章 4.6.3節の[画面13-22](13-sysvol-dfsr.md#ch13-screen-verify-12-11)）。予期しない電源断が発生したときの動作は、この設定の `0`／`1` で次のように変わります[[4]](#ch71-ref-4)。

| `StopReplicationOnAutoRecovery` の状態 | 予期しない電源断からの起動時に起きる動作 | `DFS Replication` ログのイベント |
|---|---|---|
| `0`（DC の既定・自動回復有効） | 管理者の介入を待たずに自動でデータベースを復旧して複製を再開する | **`2212`**（自動回復の開始）→ **`2214`**（自動回復の完了）が記録される（Windows Server 2025 の実機では間に **`2218`**） |
| `1`（一般ファイルサーバーの既定、または管理者が明示的に設定） | 古いデータの上書きを防ぐため複製を一時停止する | 仕様上は **`2213`**（エラー）が記録され、`DfsrVolumeConfig` の `ResumeReplication` を実行するまで複製は止まる |

Windows Server 2025 の DC で強制リセットを実行して確かめると、`StopReplicationOnAutoRecovery` が `False` でも `True` でも `2212` → `2218` → `2214` の自動回復が完了し、`2213` は記録されませんでした。表の `1` の動作は仕様上のものであり、この結果とは異なります。条件と画面は[第13章 4.6.3節](13-sysvol-dfsr.md#ch13-screen-verify-13-25)にあります。

<a id="ch71-observe-netlogon" name="ch71-observe-netlogon"></a>

### 4.11 セキュアチャネルと Netlogon の記録を確認する

DC とクライアントの `System` ログで、Netlogon のセキュアチャネル障害と定期パスワード更新（[2.6節](#ch71-netlogon)）を確認します。

#### 4.11.1 セキュアチャネルの確立失敗（5719）とパスワード更新（5823）を確認する

イベントビューアー（`eventvwr.msc`）で **Windows Logs → System**（Windows ログ → システム）を開き、イベント ID **`5719, 5823`** で絞り込んで Netlogon のセキュア セッション障害とコンピューターアカウント パスワード更新を確認します。さらに `nltest /sc_query:ad.example.com` で現在の状態と照らし合わせます。

```powershell
nltest /sc_query:ad.example.com
```

<a id="ch71-screen-verify-62-08" name="ch71-screen-verify-62-08"></a>

![画面71-14 イベントビューアーで見た System ログの NETLOGON イベント 5719 プロパティ](../images/captures/VERIFY-68-08.png)

**画面71-14**　イベントビューアーで見た System ログの NETLOGON イベント 5719 プロパティ

[画面71-14](#ch71-screen-verify-62-08)は、`System` ログに記録された NETLOGON エラー イベント `5719` のプロパティ画面です。同じチャネルで正常な定期更新を示すイベント `5823` とあわせて、読み方を次の表に整理します。

| イベント ID | ログ名 / ソース | レベル | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `5719` | `System` / `NETLOGON` | `Error` | 指定ドメインの DC とセキュア セッションを確立できなかった。`An internal error occurred.`（`0xC00000E5`）は、Windows Server 2025 のメンバーが旧版の DC に接続するときに、フォールバックの前に 1 回記録される。確立できていれば無害[[9]](#ch71-ref-9) | 対処：`nltest /sc_query` で現在も失敗中かを確認し、続くときに DNS・通信を調べる。ネットワークの準備前に Netlogon が DC を見つけられなかったときの 5719 は Windows 8.1 以前の動作で、Windows 10 以降の同じ状況では System ログに記録されない[[21]](#ch71-ref-21) |
| `5823` | `System` / `NETLOGON` | `Information` | DC（`\\DC01.ad.example.com`）上でコンピューターアカウントのパスワード更新に成功 | セキュアチャネルが正常に機能し、定期パスワード更新も完了している |

<a id="ch71-observe-client-5722-5723-3210" name="ch71-observe-client-5722-5723-3210"></a>

#### 4.11.2 クライアントと DC の System ログでセキュアチャネル障害の有無を確認する

クライアント端末のイベントビューアー（**Windows Logs → System**（Windows ログ → システム）、イベント ID **`3210`**）と、接続先 DC の `System` ログ（イベント ID **`5722, 5723`**）で、セキュアチャネル認証失敗の有無を確認します。[画面71-15](#ch71-screen-verify-59-17)は、メンバー端末の `System` ログで `5722`・`5723`・`3210` を照会し、該当イベントが 0件だった例です。`5722`・`5723` は DC 側に記録されるイベントなので、DC の `System` ログは別に確認します。

```powershell
# メンバー端末で照会する（画面71-15）。端末側では 3210 の有無が手がかりになる
Get-WinEvent -FilterHashtable @{LogName='System'; Id=5722,5723,3210} -MaxEvents 6 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,ProviderName -AutoSize
# 接続先 DC 側で対になる 5722（認証失敗）・5723（信頼／機械アカウント未登録）を確認する
Get-WinEvent -ComputerName dc01.ad.example.com -FilterHashtable @{LogName='System'; Id=5722,5723} -MaxEvents 6 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,ProviderName -AutoSize
```

<a id="ch71-screen-verify-59-17" name="ch71-screen-verify-59-17"></a>

![画面71-15 メンバー端末の System ログにおける 5722・5723・3210 イベント検索結果](../images/captures/VERIFY-68-17.png)

**画面71-15**　メンバー端末の System ログにおける 5722・5723・3210 イベント検索結果

[画面71-15](#ch71-screen-verify-59-17)では、メンバー端末の `System` ログでイベント `5722`・`5723`・`3210` を照会した結果が 0件です。端末側の `3210` が 0件なので、端末から見たセキュアチャネルの認証失敗の記録はありません。DC 側の `5722`・`5723` は、DC の `System` ログで別に確認します。正常時とパスワード不一致時の現れ方は次のとおりです。

| セキュアチャネルの状態 | メンバー端末の `System` ログ | DC の `System` ログ | 確認と復旧 |
|---|---|---|---|
| 正常（画面の状態） | `3210` は 0件 | `5722`・`5723` は 0件 | `Test-ComputerSecureChannel` が `True` を返す |
| パスワード不一致（スナップショット巻き戻しなど） | `NETLOGON` の **`3210`**（`Failed to authenticate with \\DC...`） | 対となる **`5722`**（アカウント自体が未登録・削除済みの場合は `5723`） | `Test-ComputerSecureChannel -Repair` で修復し再起動する |

メンバー端末側で `3210` が出ているときは、接続先 DC の `System` ログにも対になる `5722` または `5723` が残るため、両側の時刻とコンピューター名を突き合わせてセキュアチャネル破損と単なる通信断を見分けます。破損状態で `NETLOGON` の `3210`・`5719` が記録され、`Test-ComputerSecureChannel -Repair` で `True` へ復旧する出力は、セキュアチャネルの修復手順にあります（[第25章 4.3節](25-domain-join-secure-channel.md#ch25-screen-verify-25-13)）。

<a id="ch71-observe-repl-stop" name="ch71-observe-repl-stop"></a>

### 4.12 受信複製の停止によるエラーとログを確認する

2台目の DC で受信複製を一時停止（`+DISABLE_INBOUND_REPL`）し、その前後で複製エラーとログ（[2.3節](#ch71-replication)）の変化を比べます。`repadmin /showrepl /errorsonly` とイベントビューアー（**Applications and Services Logs → Directory Service**、イベント ID **`1113`**）を確認したら、`-DISABLE_INBOUND_REPL` ですぐに再開してください。

```powershell
repadmin /options dc02.ad.example.com +DISABLE_INBOUND_REPL
repadmin /replicate dc02.ad.example.com dc01.ad.example.com $((Get-ADDomain).DistinguishedName)
repadmin /showrepl dc02.ad.example.com /errorsonly

# イベント 1113 の記録を確認したあと、直ちに受信複製を再開して復旧を確かめる
repadmin /options dc02.ad.example.com -DISABLE_INBOUND_REPL
repadmin /syncall dc02.ad.example.com /AdeP
repadmin /replsummary
```

<a id="ch71-screen-verify-62-05" name="ch71-screen-verify-62-05"></a>

![画面71-16 イベントビューアーで見た Directory Service ログのイベント 1113 プロパティ](../images/captures/VERIFY-68-05.png)

**画面71-16**　イベントビューアーで見た Directory Service ログのイベント 1113 プロパティ

[画面71-16](#ch71-screen-verify-62-05)は、DC の `Directory Service` ログに記録されたイベント `1113` のプロパティ画面です。記録されるイベントと受信複製 ON／OFF の前後差を次の表に整理します。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Directory Service` / `Microsoft-Windows-ActiveDirectory_DomainService` | AD DS の複製イベントログ |
| イベント ID / レベル / タスク | `1113` / `Warning` / `Replication` | `Inbound replication has been disabled by the user.` |
| 併用コマンドでのエラー | `repadmin /showrepl /errorsonly` に `result 8457 (0x2109)`（`ERROR_DS_DRA_SINK_DISABLED`） | この DC 自身が受信複製を無効にしている状態（送信側拒否の `8456` や通信不可の `1722` と区別できる） |

| `DISABLE_INBOUND_REPL` の状態 | 起きる動作 | `Directory Service` ログと `repadmin` の変化 |
|---|---|---|
| 無効化 ON（`+DISABLE_INBOUND_REPL`） | 他 DC からの受信複製を拒否する | 警告 `1113` が出力され、`repadmin` にエラー `8457` が出る |
| 再開（`-DISABLE_INBOUND_REPL`） | 受信複製を再開し、差分を取り込む | 情報 `1114`（再開）が出力され、`repadmin /replsummary` の失敗が解消する |

<a id="ch71-summary" name="ch71-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| AD の運用トラブルでは、症状ごとにどのログチャネルを開くか | 複製・LDAP は `Directory Service`、SYSVOL は `DFS Replication`、DNS ゾーンは `DNS Server`、DC 検出・KDC・RID・時刻は `System`、GPO と NTLM の詳細は各 Operational ログを見ます。 | [1.1節](#ch71-overview-map)、[1.3節](#ch71-overview-relation)、[3.1節](#ch71-event-dictionary) |
| `1644` や `2889` が既定の DC に記録されないのはなぜか | `NTDS\Diagnostics` の `15 Field Engineering` や `16 LDAP Interface Events` が既定では `0` だからです。調査前にログ容量を広げ、調査時だけ引き上げて、終了後に必ず `0` へ戻してください。 | [2.1.1節](#ch71-overview-diag-levels)、[3.2節](#ch71-diag-items)、[3.3節](#ch71-1644-thresholds)、[4.4節](#ch71-observe-1644)、[4.5節](#ch71-observe-ldap-prot) |
| SYSVOL の異常と AD 複製の異常はどう見分けるか | AD 複製は `Directory Service`（1311・1925・2042 など）と `repadmin`、SYSVOL は `DFS Replication`（2213・4012・4602・4604・4614 など）と `Get-DfsrState` で別系統として確認します。 | [2.3節](#ch71-replication)、[2.4節](#ch71-sysvol-dfsr)、[4.12節](#ch71-observe-repl-stop)、[4.10節](#ch71-observe-dfsr) |
| Windows Server 2025 移行やハードニング前に確認すべき運用イベントには何があるか | 未署名 LDAP バインド（2886〜2889）・CBT（3039〜3041・3074・3075）・機密属性非暗号化保護（3076〜3081）、KDC の RC4 関連イベント（201〜209）、NTLM 拡張監査（4020〜4023・4030〜4033）と Restrict NTLM 監査（8001〜8004）です。 | [2.5節](#ch71-search-ldap)、[2.7節](#ch71-kdc)、[2.8節](#ch71-ntlm-op)、[3.5節](#ch71-ws2025-diff) |
| RID プール割り当てや GPO 処理の障害はどのログとコマンドで突き合わせるか | RID プール（16647〜16658）は `System` ログの `Directory-Services-SAM` で、GPO は `Microsoft-Windows-GroupPolicy/Operational` の同じ `ActivityId` にある `5312`・`5313`・`4016`／`5016` で追います。 | [2.9節](#ch71-rid-fsmo)、[2.10節](#ch71-time-dns-gpo)、[2.11節](#ch71-overview-observations)、[4.8節](#ch71-observe-rid-time-dns)、[4.9節](#ch71-observe-gpo-op) |

<a id="ch71-overview-related" name="ch71-overview-related"></a>

**関係する章**

前提となる内部機構は、ESE データベースとオンラインデフラグ・32KB ページが[第3章](03-data-store.md#ch03-overview)・[第4章](04-database-32k-pages.md#ch04-overview)、DNS と時刻同期が[第6章](06-dns.md#ch06-overview)・[第7章](07-windows-time.md#ch07-overview)、複製と SYSVOL が[第11章](11-replication-model.md#ch11-overview)・[第12章](12-replication-topology.md#ch12-overview)・[第13章](13-sysvol-dfsr.md#ch13-overview)、FSMO と RID プールが[第14章](14-operations-masters.md#ch14-overview)にまとまっています。高負荷検索と LDAP 保護は[第17章](17-directory-search.md#ch17-overview)・[第18章](18-ldap-security.md#ch18-overview)・[第69章](69-performance-resource-consumption.md#ch69-overview)、認証と証明書マッピングは[第31章](31-kerberos.md#ch31-overview)・[第32章](32-ntlm-authentication.md#ch32-overview)・[第58章](58-certificate-account-mapping.md#ch58-overview)、グループポリシーは[第42章](42-core-group-policy.md#ch42-overview)、症状からの切り分けとセキュリティ監査ログは[第70章](70-troubleshooting-diagnostics.md#ch70-overview)・[第67章](67-security-audit-logs.md#ch67-overview)を参照してください。

次の[第72章](72-non-windows-integration.md#ch72-overview)は、Linux や macOS を含む非 Windows 環境が Kerberos・LDAP・[keytab](../GLOSSARY.md#term-keytab) で AD DS と連携する仕組みと診断点を扱います。

<a id="ch71-references" name="ch71-references"></a>

## 参考資料

- [1] <a id="ch71-ref-1" name="ch71-ref-1"></a>Configure Active Directory and LDS diagnostic event logging。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/configure-ad-and-lds-event-logging
- [2] <a id="ch71-ref-2" name="ch71-ref-2"></a>Directory Services component updates（1644 event improvements）。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/component-updates/directory-services-component-updates#1644-event-improvements
- [3] <a id="ch71-ref-3" name="ch71-ref-3"></a>Overview of NTLM auditing enhancements in Windows 11, version 24H2 and Windows Server 2025（KB5064479）。https://support.microsoft.com/topic/overview-of-ntlm-auditing-enhancements-in-windows-11-version-24h2-and-windows-server-2025-b7ead732-6fc5-46a3-a943-27a4571d9e7b
- [4] <a id="ch71-ref-4" name="ch71-ref-4"></a>Troubleshoot missing SYSVOL and Netlogon shares。https://learn.microsoft.com/troubleshoot/windows-server/networking/troubleshoot-missing-sysvol-and-netlogon-shares
- [5] <a id="ch71-ref-5" name="ch71-ref-5"></a>Applying Group Policy troubleshooting guidance。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/applying-group-policy-troubleshooting-guidance
- [6] <a id="ch71-ref-6" name="ch71-ref-6"></a>Use Event1644Reader.ps1 to analyze LDAP query performance。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/event1644reader-analyze-ldap-query-performance
- [7] <a id="ch71-ref-7" name="ch71-ref-7"></a>Enable LDAP signing in Windows Server。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/enable-ldap-signing-in-windows-server
- [8] <a id="ch71-ref-8" name="ch71-ref-8"></a>Confidential attributes unexpected behavior when using Windows Server 2025 domain controllers。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/confidential-attributes-unexpected-behavior-using-windows-server-2025-dc
- [9] <a id="ch71-ref-9" name="ch71-ref-9"></a>Event ID 5719 when the Netlogon service restarts。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/event-id-5719-when-netlogon-service-restarts
- [10] <a id="ch71-ref-10" name="ch71-ref-10"></a>NTLM signing security improvements in Windows（KB5135557）。https://support.microsoft.com/help/5135557
- [11] <a id="ch71-ref-11" name="ch71-ref-11"></a>Managing RID Issuance。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/managing-rid-issuance
- [12] <a id="ch71-ref-12" name="ch71-ref-12"></a>"w32tm /resync" fails with "The computer didn't resync because no time data was available."（イベント 129・134）。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/error-message-run-w32tm-resync-no-time-data-available
- [13] <a id="ch71-ref-13" name="ch71-ref-13"></a>Troubleshoot DNS Event ID 4013。https://learn.microsoft.com/troubleshoot/windows-server/networking/troubleshoot-dns-event-id-4013
- [14] <a id="ch71-ref-14" name="ch71-ref-14"></a>Problems occur with DCs in AD integrated DNS zones（Event ID 4015）。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/problems-with-dc-ad-integrated-dns-zones
- [15] <a id="ch71-ref-15" name="ch71-ref-15"></a>MS-GPOD: Example 1: Processing Group Policy Events。https://learn.microsoft.com/openspecs/windows_protocols/ms-gpod/2313c6b5-25ff-4f1e-bed0-8d3024fc878e
- [16] <a id="ch71-ref-16" name="ch71-ref-16"></a>Microsoft Support、KB4520412: 2020, 2023, and 2024 LDAP channel binding and LDAP signing requirements for Windows（Events 2886-2889, 3039-3041, 3074, 3075）。https://support.microsoft.com/en-us/topic/2020-2023-and-2024-ldap-channel-binding-and-ldap-signing-requirements-for-windows-kb4520412-ef185fb8-00f7-167d-744c-f299a66fc00a
- [17] <a id="ch71-ref-17" name="ch71-ref-17"></a>Microsoft Learn、SPN and UPN uniqueness（Event ID 2974 and error 8647 / 8648）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/component-updates/spn-and-upn-uniqueness
- [18] <a id="ch71-ref-18" name="ch71-ref-18"></a>Microsoft Learn、How LDAP server cookies are handled。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/how-ldap-server-cookies-are-handled
- [19] <a id="ch71-ref-19" name="ch71-ref-19"></a>Event 142: The time service has stopped advertising as a time source（イベント 35・37・142）。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/w32time-event-142-time-service-stopped-advertising
- [20] <a id="ch71-ref-20" name="ch71-ref-20"></a>Event ID 16650: The account-identifier allocator failed to initialize in Windows Server。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/event-16650-account-identifier-allocator-not-initialize
- [21] <a id="ch71-ref-21" name="ch71-ref-21"></a>Netlogon event ID 5719 or Group Policy event 1129 is logged when you start a domain member。https://learn.microsoft.com/troubleshoot/windows-server/group-policy/netlogon-event-id-5719-or-group-policy-event-1129
- [22] <a id="ch71-ref-22" name="ch71-ref-22"></a>wevtutil。https://learn.microsoft.com/windows-server/administration/windows-commands/wevtutil
- [23] <a id="ch71-ref-23" name="ch71-ref-23"></a>Windows message center（2026年7月14日の告知：Kerberos RC4 の強制フェーズ）。https://learn.microsoft.com/windows/release-health/windows-message-center
- [24] <a id="ch71-ref-24" name="ch71-ref-24"></a>Reports don't run when RBAC is enabled（KDC イベント 201〜209 のフェーズ別の意味）。https://learn.microsoft.com/troubleshoot/mem/configmgr/alerts-reports-queries/reports-rbac-cannot-get-usersid
- [25] <a id="ch71-ref-25" name="ch71-ref-25"></a>You receive Windows Time Service event IDs 24, 29, and 38 on a virtualized domain controller。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/windows-time-service-event-ids-24-29-38
- [26] <a id="ch71-ref-26" name="ch71-ref-26"></a>DNS zones don't load and event ID 4000 and 4007 are logged。https://learn.microsoft.com/troubleshoot/windows-server/networking/dns-zones-do-not-load-event-4000-4007
- [27] <a id="ch71-ref-27" name="ch71-ref-27"></a>Event IDs 4016 and 4004 when DNS updates time out。https://learn.microsoft.com/troubleshoot/windows-server/networking/event-4016-4004-dns-updates-time-out

[前の章：第70章](70-troubleshooting-diagnostics.md)｜[目次](../README.md#章一覧)｜[次の章：第72章](72-non-windows-integration.md)
