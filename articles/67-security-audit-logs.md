# Active Directory セキュリティ監査ログの仕組み

[前の章：第66章](66-post-compromise-forest-recovery.md)｜[目次](../README.md#章一覧)｜[次の章：第68章](68-routine-operations.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と、Windows 11 24H2 以降のクライアントです。Windows Server 2016／2019／2022 との違いも扱います[[1]](#ch67-ref-1)[[2]](#ch67-ref-2)[[3]](#ch67-ref-3)。

<a id="ch67-key-points" name="ch67-key-points"></a>

**この章のキーポイント**

- [ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）の Security ログは資格情報の検証（4768・4769・4776 など）とディレクトリの変更を記録し、ログオンそのもの（4624・4625）はログオンした先のコンピューターに残ります。1台のログだけを見ても全体は追えません。
- ディレクトリ サービスへのアクセス（4662）と変更（5136〜5141）は、[高度な監査ポリシー](../GLOSSARY.md#term-advanced-audit-policy)のサブカテゴリと、対象オブジェクトの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）に含まれるシステム ACL（[SACL](../GLOSSARY.md#term-sacl)）の両方がそろったときだけ記録されます。片方が欠けると操作が成功してもログに残りません。
- 1つの操作は複数のイベントに分かれるため、同じコンピューターの中では Logon ID と Linked Logon ID、機械をまたぐときは時刻・IP アドレスとポート・アカウント名、5136 の旧値と新値の対では Correlation ID を鍵にしてつなぎます。
- 監査を有効にするだけでなく、ログの最大サイズ、循環上書きの速さ、[Windows Event Forwarding](../GLOSSARY.md#term-wef)（WEF）や Security Information and Event Management（SIEM）へのイベント転送を合わせて設計しないと、調査の時点で記録が消えています。

**目次**

- [1. 概要：セキュリティ監査ログとは何か](#ch67-overview)
  - [1.1 セキュリティ監査ログとは何か](#ch67-overview-scope)
  - [1.2 ローカル記録と対象を限定した監査を組み合わせるメリット](#ch67-ov-why)
  - [1.3 全体像](#ch67-overview-machines)
- [2. 基本：監査ポリシーと主要カテゴリの仕組み](#ch67-basics)
  - [2.1 監査ポリシーのサブカテゴリと DC の既定](#ch67-subcategories)
  - [2.2 認証の記録](#ch67-auth-events)
  - [2.3 ログオンとログオフの記録](#ch67-logon-events)
  - [2.4 アカウントとグループの管理の記録](#ch67-account-group-events)
  - [2.5 ディレクトリ サービスのアクセスと変更](#ch67-ds-access-changes)
  - [2.6 ポリシー、信頼関係、特権の記録](#ch67-policy-trust-priv)
  - [2.7 記録の量と保存](#ch67-volume-retention)
  - [2.8 状態の確認に使う値とコマンド](#ch67-overview-observations)
- [3. 詳細：イベント辞書・欄の値・SACL 設計とバージョン差](#ch67-details)
  - [3.1 監査のイベントの辞書](#ch67-event-dictionary)
  - [3.2 欄の値の辞書](#ch67-field-dictionary)
  - [3.3 SACL の置き方と記録の量](#ch67-sacl-design)
  - [3.4 調査の目的ごとのイベントの組み合わせ](#ch67-investigation-combos)
  - [3.5 設定値・既定値・上限の一覧](#ch67-values)
  - [3.6 Windows Server 2025 での違い](#ch67-ws2025-diff)
- [4. 実機で確かめる：監査ポリシーとイベントの動作・相関](#ch67-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch67-ho-tools)
  - [4.2 DC の監査ポリシーの現在値を確認する](#ch67-observe-auditpol)
  - [4.3 対話型ログオンと認証の記録を確認する](#ch67-observe-interactive)
  - [4.4 ネットワーク ログオンの相関を確認する](#ch67-observe-network-logon)
  - [4.5 NTLM の資格情報の確認とログオンを並べる](#ch67-observe-ntlm)
  - [4.6 4769 の暗号の欄を確認する](#ch67-observe-4769-enc)
  - [4.7 パスワードの誤りとロックアウトの流れを確認する](#ch67-observe-lockout)
  - [4.8 ユーザーの作成・変更・削除に伴う 4720・4738・4726 を確認する](#ch67-observe-user-lifecycle-events)
  - [4.9 グループ メンバーの追加の記録を確認する](#ch67-observe-group-add)
  - [4.10 5136 の旧値と新値および Correlation ID を確認する](#ch67-observe-5136-pair)
  - [4.11 オブジェクトの作成・移動・削除の記録を確認する](#ch67-observe-ds-lifecycle)
  - [4.12 4662 と制御アクセスの GUID を確認する](#ch67-observe-4662)
  - [4.13 GPO の変更の記録を確認する](#ch67-observe-gpo-change)
  - [4.14 特権のログオンと監査ポリシーの変更（4672・4719）を確認する](#ch67-observe-priv-policy)
  - [4.15 ntdsutil による DSRM パスワードの再設定とイベント 4794 を確認する](#ch67-observe-dsrm-reset-and-1102-log)
- [まとめ](#ch67-summary)
- [参考資料](#ch67-references)

<a id="ch67-overview" name="ch67-overview"></a>

## 1. 概要：セキュリティ監査ログとは何か

<a id="ch67-overview-scope" name="ch67-overview-scope"></a>

### 1.1 セキュリティ監査ログとは何か

Active Directory で不審なログオンや特権操作、設定変更が疑われたとき、調査の出発点になるのが各コンピューターの `Security` イベント ログです[[1]](#ch67-ref-1)。認証チケットの発行、ログオンの成否、アカウントやグループの追加・削除、ディレクトリ属性の書き換え、監査設定自体の変更まで、Windows の [Local Security Authority](../GLOSSARY.md#term-lsa)（LSA）が「誰が、いつ、どの機械から、どの対象に何をしたか」という証跡を書き込みます[[2]](#ch67-ref-2)。

AD の運用と調査で参照する記録は性質ごとに分かれます。誰がいつどの認証・特権操作・ディレクトリ変更を行ったかという証跡を保全するのが `Security` ログの監査です。これに対し、NTDS・[Netlogon](../GLOSSARY.md#term-netlogon)・分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）・[Domain Name System](../GLOSSARY.md#term-dns)（DNS）・[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）・[W32Time](../GLOSSARY.md#term-w32time)・[グループポリシー](../GLOSSARY.md#term-group-policy)など各サービスの稼働状態や内部異常は運用イベント ログ（[第71章](71-ad-operational-event-logs.md#ch71-overview)）に記録されます。症状やエラーコードから原因の層を切り分けるときは、`Security` ログに加えて[第70章](70-troubleshooting-diagnostics.md#ch70-overview)の手順で確認先を絞ります。

一方で、監査ログだけでは見えない領域もあります。監査ポリシーのサブカテゴリが無効な操作は記録されず、ディレクトリ オブジェクトへのアクセスや変更は対象オブジェクトに SACL が設定されていなければ残りません[[1]](#ch67-ref-1)[[3]](#ch67-ref-3)。監査ログで見える範囲と見えない境界を[図67-1](#figure-67-security-audit-logs-01)に示します。

<a id="figure-67-security-audit-logs-01" name="figure-67-security-audit-logs-01"></a>

![図67-1 監査ログで分かる範囲と盲点](../images/67-security-audit-logs-01.png)

**図67-1**　監査ログで分かる範囲と盲点

[図67-1](#figure-67-security-audit-logs-01)のとおり、監査ログで追える範囲と盲点の境界は、監査ポリシーと SACL の前提がそろっているかどうかで決まります。認証やアカウント操作、ディレクトリ変更などの項目は、対応するサブカテゴリと SACL の前提を満たして初めて記録されます。逆に、サブカテゴリが無効な操作や SACL のないオブジェクトへのアクセス、ログの循環上書きで消えた過去の記録、ログオン先の端末だけに記録される事象については、DC の `Security` ログに痕跡が残りません。

セキュリティ監査ログは、次の表の作業で必要になります。

| 作業 | 必要になる場面 |
| --- | --- |
| 運用 | パスワード総当たり、アカウント ロックアウト、特権グループや[グループ ポリシー オブジェクト](../GLOSSARY.md#term-gpo)（GPO）の変更者を特定する。ログ保持と転送の設計を点検する |
| セキュリティ | DCSync や RC4 [サービス チケット](../GLOSSARY.md#term-service-ticket)の大量要求、監査ポリシー解除（4719）、ログ消去（1102）、[ディレクトリサービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）パスワード設定の試み（4794）といった侵害兆候を検知する |
| 移行と変更 | RC4 無効化や暗号化の種類の強化の前に、`4768`・`4769` の暗号の欄から AES 未対応アカウントを洗い出す |

<a id="ch67-ov-why" name="ch67-ov-why"></a>

### 1.2 ローカル記録と対象を限定した監査を組み合わせるメリット

Windows と AD のセキュリティ監査は、「処理を実行した機械ごとのローカル記録」「サブカテゴリ単位の監査ポリシー」「オブジェクト単位の SACL」「循環上書き＋中央転送」の組み合わせで次の要件を満たします[[1]](#ch67-ref-1)[[2]](#ch67-ref-2)[[3]](#ch67-ref-3)。

- 認証・ログオン・ディレクトリ操作の証跡を、改ざん耐性の高いローカルの LSA 層で確実に生成できること
- 大規模ドメインで全オブジェクトの読み取りや全操作を一律に記録すると、DC の性能とディスク容量を圧迫するため、監査対象をカテゴリとオブジェクト単位で限定できること
- 監査の有効化によるサービス停止を避けつつ、必要なイベントだけを WEF や SIEM へ中央収集して長期保全できること

既定で全カテゴリと全オブジェクトの読み取りを監査する方式や、操作のたびに外部ログサーバーへ同期書き込みする方式では、日常の [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）検索や認証だけで [`lsass.exe`](../GLOSSARY.md#term-lsass) の負荷とログ量が許容範囲を超えます。AD では、DC が資格情報の検証とディレクトリの変更を記録し、ログオン セッションは接続先のコンピューターが記録します。ディレクトリ サービスへのアクセスと変更（4662、5136〜5141）は、サブカテゴリと SACL の両方がそろったときだけ記録されます[[1]](#ch67-ref-1)[[2]](#ch67-ref-2)[[7]](#ch67-ref-7)。

この方式では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 基本監査と高度な監査の競合・既定値の不足 | 意図しない上書きを防ぎ、失敗監査や DS 変更監査を明示的に有効化する | `SCENoApplyLegacyAuditPolicy = 1`、高度な監査サブカテゴリ（[2.1節](#ch67-subcategories)） |
| 記録される機械の分散とイベントの分断 | DC・メンバー サーバー・クライアントのイベントを共通の鍵で 1つの行動へ復元する | `Logon ID`・時刻・IP・アカウント名・`OpCorrelationID`（[2.2節](#ch67-auth-events)・[2.3節](#ch67-logon-events)） |
| DS アクセス／変更の2段階条件と過剰記録 | 必要な対象にだけ SACL を配置し、4662 の大量発生を抑えながら証跡を残す | サブカテゴリ＋SACL、[`AdminSDHolder`](../GLOSSARY.md#term-adminsdholder) 継承（[2.5節](#ch67-ds-access-changes)・[3.3節](#ch67-sacl-design)） |
| 高影響操作の見落とし防止 | 監査ポリシー解除、ログ消去、特権変更、DSRM 変更を確実に監視する | `4719`・`1102`・`4672`・`4794`・`4688`（[2.4節](#ch67-account-group-events)・[2.6節](#ch67-policy-trust-priv)） |
| 循環上書きによる証跡消失 | 1日あたりの発生量に見合う最大サイズを確保し、DC 外へ継続転送する | `Security.evtx` サイズ設計、WEF／SIEM 転送（[2.7節](#ch67-volume-retention)） |

<a id="ch67-overview-machines" name="ch67-overview-machines"></a>

### 1.3 全体像

クライアントがドメインにサインインし、メンバー サーバーの共有へアクセスしたときに、どの機械へどのイベントが残るかを[図67-2](#figure-67-security-audit-logs-02)に示します。

<a id="figure-67-security-audit-logs-02" name="figure-67-security-audit-logs-02"></a>

![図67-2 1回のドメインログオンと共有アクセスで記録が残る機械](../images/67-security-audit-logs-02.png)

**図67-2**　1回のドメインログオンと共有アクセスで記録が残る機械

[図67-2](#figure-67-security-audit-logs-02)が示すように、1回のサインインと共有アクセスでも、記録が残る機械は分かれます。資格情報の検証（Account Logon）は認証を処理した DC に、ログオン セッションの開始（Logon/Logoff）は実際にアクセスされたクライアント端末やメンバー サーバーに残ります[[1]](#ch67-ref-1)[[4]](#ch67-ref-4)。クライアントが DC にチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を要求すると DC に `4768` が残り、サインインに伴ってクライアントに `4624`（種類 2）が書き込まれます。続いてメンバー サーバーの共有へ接続すると、[Kerberos](../GLOSSARY.md#term-kerberos) では DC に `4769`、メンバー サーバーに `4624`（種類 3）が残り、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）ではパススルー検証を受けた DC に `4776` が記録されます。また、ディレクトリの変更（5136〜5141）やアカウント管理（4720〜4767）は書き込みを受け付けた DC にだけ記録され、複製先の DC には生成されません[[1]](#ch67-ref-1)。

<a id="ch67-basics" name="ch67-basics"></a>

## 2. 基本：監査ポリシーと主要カテゴリの仕組み

<a id="ch67-subcategories" name="ch67-subcategories"></a>

### 2.1 監査ポリシーのサブカテゴリと DC の既定

Windows のセキュリティ監査ポリシーには、従来の 9 カテゴリで粗く指定する「基本監査ポリシー」と、10 カテゴリ・約 60 のサブカテゴリで細かく指定する「高度な監査ポリシー」があります[[2]](#ch67-ref-2)。両方を混在させると意図しない上書きが起きます。現行の Windows Server では、`SCENoApplyLegacyAuditPolicy = 1` を設定する GPO（Audit: Force audit policy subcategory settings ...）を有効にします。これにより高度な監査ポリシーだけが適用されます（GPO 配布と優先順位は[第47章 2.8節](47-security-settings.md#ch47-audit-policy)）[[2]](#ch67-ref-2)[[3]](#ch67-ref-3)。

基本監査と高度な監査はローカル ポリシーへ適用され、LSA がイベント記録の可否を決めます（[図67-3](#figure-67-security-audit-logs-04)）。

<a id="figure-67-security-audit-logs-04" name="figure-67-security-audit-logs-04"></a>

![図67-3 高度な監査ポリシーの適用とサブカテゴリによる記録判定](../images/67-security-audit-logs-04.png)

**図67-3**　高度な監査ポリシーの適用とサブカテゴリによる記録判定

[図67-3](#figure-67-security-audit-logs-04)で整理した分岐では、GPO で配られた監査設定のうちどちらが優先されるかが `SCENoApplyLegacyAuditPolicy` の設定で決まります。`SCENoApplyLegacyAuditPolicy = 1` が有効な環境では、従来の基本監査ではなく高度な監査のサブカテゴリ設定が LSA の実効値として採用され、Security ログへの記録可否を判定します。

**Windows Server 単体の OS 既定値**（`Audit policy recommendations` が示す `Windows Default`）と、**DC へ昇格した直後に `Default Domain Controllers Policy` の基本監査設定が当たった状態の実効値**は異なります[[3]](#ch67-ref-3)。昇格直後の `Default Domain Controllers Policy` は、従来の基本監査（`Audit account logon events = Success`、`Audit account management = Success`、`Audit directory service access = Success`、`Audit logon events = Success` など）を有効にします。そのため、`SCENoApplyLegacyAuditPolicy = 1` と高度な監査サブカテゴリを構成する前の DC では、OS 既定では無監査のサブカテゴリまで `Success` になることがあります。逆に、OS 既定では `Success and Failure` である `Logon` が `Success` のみに上書きされる場合もあります。

Windows Server 向けの OS 既定値、DC 初期 GPO 適用時の典型的な実効値、Microsoft Learn の推奨値（Baseline／Stronger）は、次の表のとおりです[[3]](#ch67-ref-3)。Microsoft Defender for Identity などのセンサーを導入した環境では、必要なサブカテゴリを推奨値に合わせて拡張する場合があります。

| カテゴリ | サブカテゴリ | Windows Server OS 既定 | DC 初期 GPO 適用時の典型値 | Baseline 推奨 | Stronger 推奨 | 主なイベント |
| --- | --- | --- | --- | --- | --- | --- |
| Account Logon | Credential Validation | No Auditing | Success | Success and Failure | Success and Failure | 4776 |
| Account Logon | Kerberos Authentication Service | No Auditing | Success | ―（DC 運用では有効化） | Success and Failure | 4768、4771 |
| Account Logon | Kerberos Service Ticket Operations | No Auditing | Success | ―（DC 運用では有効化） | Success and Failure | 4769、4770 |
| Account Management | User Account Management | Success | Success | Success and Failure | Success and Failure | 4720〜4726、4738、4740、4767 |
| Account Management | Computer Account Management | No Auditing | Success | Success（DC では Failure も推奨） | Success and Failure | 4741〜4743 |
| Account Management | Security Group Management | No Auditing | Success | Success and Failure | Success and Failure | 4728、4729、4732、4733、4756、4757 |
| Detailed Tracking | Process Creation | No Auditing | No Auditing | Success | Success and Failure | 4688 |
| DS Access | Directory Service Access | No Auditing | Success | DC で Success and Failure | DC で Success and Failure | 4662 |
| DS Access | Directory Service Changes | No Auditing | No Auditing | DC で Success and Failure | DC で Success and Failure | 5136〜5139、5141 |
| Logon/Logoff | Logon | Success and Failure | Success（または Success and Failure） | Success and Failure | Success and Failure | 4624、4625 |
| Logon/Logoff | Account Lockout | Success | No Auditing（または Success） | ―（個別仕様では Failure） | Failure（資料[[3]](#ch67-ref-3)の表表記は Success。4625 記録には Failure が必要） | 4625（ロックアウト済みアカウントへの失敗試行）、4740 は User Account Management |
| Logon/Logoff | Special Logon | Success | Success | Success | Success and Failure | 4672、4964 |
| Policy Change | Audit Policy Change | Success | Success | Success and Failure | Success and Failure | 4719、4907 |
| Policy Change | Authentication Policy Change | Success | Success | Success | Success and Failure | 4706、4707、4713、4716、4739 |

初期状態の DC では `Directory Service Changes` が無効であり、`Credential Validation` や `Kerberos Authentication Service` も `Success` のみにとどまります[[3]](#ch67-ref-3)。そのままではパスワード誤りによる 4771・4776 の失敗や、属性書き換えの 5136 が残りません。そのため、調査や設計を始める前に、`auditpol /get /category:*` で実効値を確かめてください。あわせて、`SCENoApplyLegacyAuditPolicy = 1` とともに、Baseline／Stronger 推奨のサブカテゴリを GPO で明示的に構成してください。なお、Microsoft の Security Compliance Toolkit（SCT）が配布する DC 用セキュリティ ベースライン GPO をそのまま適用すると、`Kerberos Service Ticket Operations` と `Directory Service Access` が `Failure` のみに設定され、`4769` や `4662` の成功イベントが記録されなくなります。RC4 調査や `4662` の相関に必要な成功ログを落とさないよう、優先順位の高い別の監査 GPO で `Success and Failure` を上書きしてください（詳細は[第63章 3.2.4節](63-ad-hardening.md#ch63-bl-dc-audit)）。

<a id="ch67-observe-ds-access-policy-change-audit" name="ch67-observe-ds-access-policy-change-audit"></a>

#### 2.1.1 メンバー端末の `Policy Change` カテゴリ設定の表示

メンバー端末上で `auditpol /get /category:'DS Access','Policy Change'` を実行すると、サブカテゴリ単位の成功／失敗監査設定を確認できます。

```powershell
auditpol /get /category:'DS Access','Policy Change' | Select-Object -First 16
```

<a id="ch67-screen-verify-58-18" name="ch67-screen-verify-58-18"></a>

![画面67-1 auditpol で確認した Policy Change サブカテゴリの監査設定](../images/captures/VERIFY-64-18.png)

**画面67-1**　auditpol で確認した Policy Change サブカテゴリの監査設定

[画面67-1](#ch67-screen-verify-58-18)では、先頭 16行に出力された `Policy Change` カテゴリのうち、`Authentication Policy Change` と `Audit Policy Change` が既定の `Success` になっています。一方、`Authorization Policy Change` などは `No Auditing` のままです（後半の `DS Access` まで含めて見る場合は `Select-Object -First 16` を外します）。

| サブカテゴリの設定（OFF vs ON） | 起きる動作の違い |
|---|---|
| `Audit Policy Change`：`Success` のみ（既定） | 権限のある管理者による監査ポリシー変更（`4719`）だけが記録される |
| `Audit Policy Change`：`Success and Failure`（Baseline 推奨） | 権限不足で監査ポリシー変更に失敗した試行も `4719` の失敗イベントとして検知できる |

さらに詳しく：[3.5 設定値・既定値・上限の一覧](#ch67-values)

実機で確かめる：[4.2 DC の監査ポリシーの現在値を確認する](#ch67-observe-auditpol)

<a id="ch67-auth-events" name="ch67-auth-events"></a>

### 2.2 認証の記録

Account Logon カテゴリに属するイベントは、資格情報を検証したコンピューター（ドメイン アカウントであれば DC）に記録されます[[4]](#ch67-ref-4)。Kerberos では、キー配布センター（KDC）が TGT 発行（4768）、サービス チケット発行（4769）、サービス チケット更新（4770）、事前認証失敗（4771）を記録します[[8]](#ch67-ref-8)[[9]](#ch67-ref-9)。TGT やサービス チケットの要求が失敗したときは、4768 と 4769 に 0x0 以外の結果コードが残ります。4772（TGT 要求失敗）と 4773（サービス チケット要求失敗）はイベントとして定義されていますが、OS は記録しません[[21]](#ch67-ref-21)[[22]](#ch67-ref-22)。NTLM では、メンバー サーバーからのパススルー検証を受けた DC に 4776 が記録されます[[10]](#ch67-ref-10)。

認証（Account Logon）とログオン（Logon/Logoff）の記録分担を[図67-4](#figure-67-security-audit-logs-05)で比較します。

<a id="figure-67-security-audit-logs-05" name="figure-67-security-audit-logs-05"></a>

![図67-4 認証イベントとログオンイベントの記録分担](../images/67-security-audit-logs-05.png)

**図67-4**　認証イベントとログオンイベントの記録分担

[図67-4](#figure-67-security-audit-logs-05)のとおり、Kerberos と NTLM では DC へ届く経路と記録の分担が異なります。Kerberos では、クライアントが DC と直接やり取りし、DC が 4768・4769・4771 を記録します。そのあと接続先サーバーが 4624 を記録します。NTLM では、接続先サーバーが検証要求を DC へ中継し、DC が 4776 を記録します。サーバーは検証の結果を、自身の 4624 または 4625 に記録します。

4768・4769 はクライアントの IP アドレス（IPv4 射影アドレス `::ffff:x.x.x.x` 形式を含む）と暗号化の種類を含みますが、4776 には接続先サーバーの名前も IP アドレスも含まれません[[9]](#ch67-ref-9)[[10]](#ch67-ref-10)。そのため、NTLM でどのサーバーへ接続したかを突き止めるには、接続先サーバーの 4624／4625、または[第32章](32-ntlm-authentication.md#ch32-observe-ntlm-audit)の Restrict NTLM 監査（8004）を併用します。

さらに詳しく：[3.2 欄の値の辞書](#ch67-field-dictionary)、[3.6 Windows Server 2025 での違い](#ch67-ws2025-diff)

実機で確かめる：[4.3 対話型ログオンと認証の記録を確認する](#ch67-observe-interactive)、[4.4 ネットワーク ログオンの相関を確認する](#ch67-observe-network-logon)、[4.5 NTLM の資格情報の確認とログオンを並べる](#ch67-observe-ntlm)、[4.6 4769 の暗号の欄を確認する](#ch67-observe-4769-enc)

<a id="ch67-logon-events" name="ch67-logon-events"></a>

### 2.3 ログオンとログオフの記録

Logon/Logoff カテゴリは、実際にログオン セッションが開かれた（または拒否された）コンピューターの Security ログに記録されます[[5]](#ch67-ref-5)。成功が 4624、失敗が 4625、ログオフ完了が 4634、ユーザー操作によるログオフ開始が 4647 です[[5]](#ch67-ref-5)[[11]](#ch67-ref-11)。別の資格情報を明示指定してプロセスやネットワーク接続を開いたときは、呼び出し元の端末に 4648 が記録されます[[12]](#ch67-ref-12)。また、新しいログオン セッションに管理者相当の特権が与えられたときは、4624 の直後に同じ `Logon ID` で 4672 が記録されます[[6]](#ch67-ref-6)。

1つのログオン セッションの開始から特権付与、別資格情報の使用、終了までを追う関係を[図67-5](#figure-67-security-audit-logs-06)に示します。

<a id="figure-67-security-audit-logs-06" name="figure-67-security-audit-logs-06"></a>

![図67-5 1つのログオンセッションを追うイベントの連鎖](../images/67-security-audit-logs-06.png)

**図67-5**　1つのログオンセッションを追うイベントの連鎖

[図67-5](#figure-67-security-audit-logs-06)では、一連のイベントを呼び出し元のセッションを軸にたどります。4648 の `SubjectLogonId` は、明示的資格情報を使った呼び出し元のセッションの ID です。この資格情報から新しく作られるログオンには別の ID が付くので、新しいログオンの ID や別の機械の ID を、この時間軸の呼び出し元のセッションに結び付けると誤ります。

4624 を読むときの要点は、`LogonType`（2＝対話型、3＝ネットワーク、10＝リモート対話型など）、`AuthenticationPackageName`（Kerberos／NTLM／Negotiate）、`ElevatedToken`（`%%1842`＝はい、`%%1843`＝いいえ）、`IpAddress` の4つです[[5]](#ch67-ref-5)。4625 の失敗理由は `Status` と `SubStatus` の組み合わせで決まります（コード一覧は[第70章 3.1節](70-troubleshooting-diagnostics.md#ch70-logon-secure-channel-971b229)）。

<a id="ch67-overview-correlation" name="ch67-overview-correlation"></a>

#### 2.3.1 イベントをつなぐ欄

複数のイベントと複数の機械を 1本の行動として復元するには、イベント内の対応する識別子を突き合わせます。同一コンピューター上の `4624`（ログオン）、`4672`（特権の割り当て）、`4647`・`4634`（ログオフ）は、同じセッションの `TargetLogonId` と `SubjectLogonId` で対応付けます[[5]](#ch67-ref-5)[[6]](#ch67-ref-6)。`4648` の `SubjectLogonId` は明示的資格情報を使った**呼び出し元**のセッションです。`runas` などで別のログオンを作る場合、その新しい `4624` の ID と同一とは限りません。対象アカウント、プロセス、時刻や、値が取得できた場合の `LogonGuid` もあわせて照合します[[12]](#ch67-ref-12)。ユーザーアカウント制御（UAC）で昇格したトークンと通常トークンの関係をつなぐのが `TargetLinkedLogonId` です[[5]](#ch67-ref-5)。

一方、`Logon ID` はそのコンピューター内だけで一意な値であり、DC とメンバー サーバーをまたいで一致しません。機械をまたぐ突き合わせでは、時刻（UTC または同期済みローカル時刻）、クライアントの IP アドレスとソース ポート、アカウント名を使います。また、ディレクトリ属性の書き換えを 2件に分けて記録する `5136` では、`OpCorrelationID` が同じ 1回の変更操作（旧値削除と新値追加）を結び付けます[[7]](#ch67-ref-7)。つなぐ欄の役割を[図67-6](#figure-67-security-audit-logs-03)に整理します。

<a id="figure-67-security-audit-logs-03" name="figure-67-security-audit-logs-03"></a>

![図67-6 複数イベントをつなぐ欄の対応](../images/67-security-audit-logs-03.png)

**図67-6**　複数イベントをつなぐ欄の対応

[図67-6](#figure-67-security-audit-logs-03)のとおり、鍵は、同一コンピューター内では `Logon ID`、機械をまたぐ接続では時刻・IP アドレス・アカウント名、ディレクトリ属性の書き換えでは `OpCorrelationID` です。

さらに詳しく：[3.1 監査のイベントの辞書](#ch67-event-dictionary)、[3.2 欄の値の辞書](#ch67-field-dictionary)

実機で確かめる：[4.3 対話型ログオンと認証の記録を確認する](#ch67-observe-interactive)、[4.4 ネットワーク ログオンの相関を確認する](#ch67-observe-network-logon)、[4.14 特権のログオンと監査ポリシーの変更（4672・4719）を確認する](#ch67-observe-priv-policy)

<a id="ch67-account-group-events" name="ch67-account-group-events"></a>

### 2.4 アカウントとグループの管理の記録

アカウントの作成・変更・有効化・無効化・削除・パスワード操作・ロックアウト、およびグループ メンバーの変更は、Account Management カテゴリのイベントとして書き込みを受けた DC に記録されます[[1]](#ch67-ref-1)[[4]](#ch67-ref-4)。

| 管理の種類 | 主なイベント | 記録される機械 |
| --- | --- | --- |
| ユーザー管理（User Account Management） | 4720（作成）、4722（有効化）、4723（本人によるパスワード変更の試み）、4724（管理者によるパスワード リセットの試み）、4725（無効化）、4726（削除）、4738（属性変更）、4740（ロックアウト）、4767（ロックアウト解除）、4781（アカウント名変更）[[1]](#ch67-ref-1) | 書き込みを受けた DC |
| コンピューター管理（Computer Account Management） | 4741（作成）、4742（変更）、4743（削除）[[1]](#ch67-ref-1) | 書き込みを受けた DC |
| セキュリティ グループ管理（Security Group Management） | グローバル グループへの追加・削除は 4728／4729、ドメイン ローカル グループは 4732／4733、ユニバーサル グループは 4756／4757。配布グループは Distribution Group Management の 4749〜4753・4759〜4763 に分かれる[[1]](#ch67-ref-1) | 書き込みを受けた DC |
| [SIDHistory](../GLOSSARY.md#term-sid-history) 追加（User Account Management） | 4765（アカウントへの SIDHistory 追加）、4766（失敗）[[1]](#ch67-ref-1) | 書き込みを受けた DC |

アカウントとグループの操作、およびロックアウトに関わるイベントの流れを[図67-7](#figure-67-security-audit-logs-07)に示します。

<a id="figure-67-security-audit-logs-07" name="figure-67-security-audit-logs-07"></a>

![図67-7 アカウント管理・グループ変更・ロックアウトのイベントの流れ](../images/67-security-audit-logs-07.png)

**図67-7**　アカウント管理・グループ変更・ロックアウトのイベントの流れ

[図67-7](#figure-67-security-audit-logs-07)が表すように、ユーザーやグループの管理操作の記録とは別に、誤ったパスワードの試行がしきい値に達するとロックアウト（4740）が記録され、管理者が解除すると 4767 が残ります。ドメインアカウントではプライマリドメインコントローラー（PDC）エミュレーターを調査の起点にしますが、4740 の記録先は PDC だけとは限りません。実際の記録元の `Computer` と対象[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）を確認し、`Caller Computer Name` から発信元をたどります[[20]](#ch67-ref-20)（[第30章 4.12節](30-passwords-secrets.md#ch30-observe-lockout-test)）。

さらに詳しく：[3.1 監査のイベントの辞書](#ch67-event-dictionary)、[3.4 調査の目的ごとのイベントの組み合わせ](#ch67-investigation-combos)

実機で確かめる：[4.7 パスワードの誤りとロックアウトの流れを確認する](#ch67-observe-lockout)、[4.8 ユーザーの作成・変更・削除に伴う 4720・4738・4726 を確認する](#ch67-observe-user-lifecycle-events)、[4.9 グループ メンバーの追加の記録を確認する](#ch67-observe-group-add)

<a id="ch67-ds-access-changes" name="ch67-ds-access-changes"></a>

### 2.5 ディレクトリ サービスのアクセスと変更

DS Access カテゴリには大きく 2種類のイベントがあります[[7]](#ch67-ref-7)[[13]](#ch67-ref-13)。1つは、オブジェクトへのアクセスや、グローバル一意識別子（GUID）で識別される制御アクセス権（Extended Right）の行使を記録する **4662**（Directory Service Access）です。もう 1つは、オブジェクトの変更・作成・復元・移動・削除を記録する **5136・5137・5138・5139・5141**（Directory Service Changes）です。

これらのイベントは、**サブカテゴリが有効であること**と、**対象オブジェクトの SACL がその操作と属性・権利を監査対象に含めていること**の2つの条件を同時に満たしたときだけ生成されます[[1]](#ch67-ref-1)[[7]](#ch67-ref-7)。この2段階の条件を[図67-8](#figure-67-security-audit-logs-08)で確認します。

<a id="figure-67-security-audit-logs-08" name="figure-67-security-audit-logs-08"></a>

![図67-8 4662と5136が記録されるまでの2つの条件](../images/67-security-audit-logs-08.png)

**図67-8**　4662と5136が記録されるまでの2つの条件

[図67-8](#figure-67-security-audit-logs-08)のとおり、ディレクトリへの操作が Security ログに記録されるまでには2つの条件があります。高度な監査サブカテゴリを有効にして第1の条件を満たしても、対象オブジェクトの SACL に該当する操作・属性・権利が継承または明示設定されていなければ、イベントは生成されません。

5136 は、属性の上書きを 1件ではなく 2件のイベントに分けて記録します。変更前の値の削除が `OperationType = %%14675`（Value Deleted）、新しい値の追加が `OperationType = %%14674`（Value Added）となり、同じ 1回の書き込み操作であることを示す同じ `OpCorrelationID` が両方に付きます[[7]](#ch67-ref-7)。この2件のイベントが対になる仕組みを[図67-9](#figure-67-security-audit-logs-09)に示します。

<a id="figure-67-security-audit-logs-09" name="figure-67-security-audit-logs-09"></a>

![図67-9 5136で旧値削除と新値追加が Correlation ID で対になる仕組み](../images/67-security-audit-logs-09.png)

**図67-9**　5136で旧値削除と新値追加が Correlation ID で対になる仕組み

[図67-9](#figure-67-security-audit-logs-09)のように、1回の属性更新は「旧値の削除（`%%14675`）」と「新値の追加（`%%14674`）」の2件の 5136 に分かれて記録され、共通する `OpCorrelationID` で突き合わせることで 1つの変更前後として復元できます。なお、初めて値を設定したときは `%%14674` だけが 1件記録されます。

さらに詳しく：[3.3 SACL の置き方と記録の量](#ch67-sacl-design)

実機で確かめる：[4.10 5136 の旧値と新値および Correlation ID を確認する](#ch67-observe-5136-pair)、[4.11 オブジェクトの作成・移動・削除の記録を確認する](#ch67-observe-ds-lifecycle)、[4.12 4662 と制御アクセスの GUID を確認する](#ch67-observe-4662)

<a id="ch67-policy-trust-priv" name="ch67-policy-trust-priv"></a>

### 2.6 ポリシー、信頼関係、特権の記録

セキュリティ設定そのものや信頼境界への変更は、件数が少ない一方で影響が大きいため、1件の発生でも確認対象になります[[4]](#ch67-ref-4)。

| 区分 | イベント | 内容と確認先 |
| --- | --- | --- |
| 監査ポリシーの変更と監査ログの消去 | 4719、1102 | 4719 は Audit Policy Change で記録され、変更されたカテゴリ・サブカテゴリの GUID・追加または削除された内容（Success／Failure）を示す[[14]](#ch67-ref-14)。1102 は監査ポリシーの設定にかかわらず Security ログが消去されたときに記録され、消去を実行した主体を残す[[4]](#ch67-ref-4) |
| ドメイン・Kerberos のポリシー変更 | 4739、4713 | 4739 はドメイン パスワード ポリシーの変更、4713 は Kerberos ポリシーの変更[[1]](#ch67-ref-1)[[4]](#ch67-ref-4) |
| ファイルなどの権限・監査設定の変更 | 4670、4907 | 4670 はファイル・レジストリ・トークンなどの権限変更、4907 はファイルやレジストリなどの SACL 変更。4907 は AD オブジェクトには生成されない。AD のセキュリティ記述子の変更は、4907 ではなく、5136 などの Directory Service 監査で確かめる[[7]](#ch67-ref-7)[[18]](#ch67-ref-18)[[19]](#ch67-ref-19) |
| [信頼関係](../GLOSSARY.md#term-ad-trust)と [SID フィルタリング](../GLOSSARY.md#term-sid-filtering) | 4706、4707、4716、4865〜4867、4675 | 信頼の作成（4706）、削除（4707）、変更（4716）、および信頼された[フォレスト](../GLOSSARY.md#term-forest)情報の追加・削除・変更（4865〜4867）は Authentication Policy Change として DC に記録される。信頼境界を越える認証要求から特権 SID が除去されたときは **4675**（SIDs were filtered）が残る[[4]](#ch67-ref-4) |
| ディレクトリサービス復元モード（DSRM）と特別なグループ（Special Groups） | 4794、4964、4908 | 4794 は DSRM 管理者パスワード設定の試みを記録する[[4]](#ch67-ref-4)。4964 は、レジストリ `HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Audit\SpecialGroups` にセミコロン区切りで登録した SID のグループのメンバーがログオンしたときに記録される。「Audit: Audit the use of Backup and Restore privilege」の設定とは別である。この `SpecialGroups` テーブル自体の書き換えは、**4908** として記録される[[4]](#ch67-ref-4)[[15]](#ch67-ref-15) |
| プロセス生成とコマンドライン・永続化監視 | 4688、4697、4698 | DC や管理端末上で `ntdsutil`・`dsacls`・`mimikatz` などの実行記録を残すには、Detailed Tracking の `Audit Process Creation`（**4688**）と[管理用テンプレート](../GLOSSARY.md#term-admx-adml)の「Include command line in process creation events」を有効にする。あわせて、サービスの追加（**4697**）やスケジュールされたタスクの登録（**4698**）も収集する[[1]](#ch67-ref-1)[[3]](#ch67-ref-3)[[4]](#ch67-ref-4) |

さらに詳しく：[3.1 監査のイベントの辞書](#ch67-event-dictionary)、[3.5 設定値・既定値・上限の一覧](#ch67-values)

実機で確かめる：[4.14 特権のログオンと監査ポリシーの変更（4672・4719）を確認する](#ch67-observe-priv-policy)、[4.15 ntdsutil による DSRM パスワードの再設定とイベント 4794 を確認する](#ch67-observe-dsrm-reset-and-1102-log)

<a id="ch67-volume-retention" name="ch67-volume-retention"></a>

### 2.7 記録の量と保存

監査ポリシーを有効にしても、ログ ファイルの最大サイズが小さいままだと、認証イベントの多い DC では数時間から数日で古い記録が上書きされます[[1]](#ch67-ref-1)。特に発生件数が多いのは、4624・4634・4768・4769・4776・4662（SACL の範囲が広い場合）です。

Security ログの既定の最大サイズは、環境や役割によって 20 MB〜128 MB 程度にとどまる場合があります。実運用では、DC の1日あたりの発生量から必要な保持日数分のサイズを確保したうえで、Windows Event Forwarding（WEF）や SIEM エージェントを使って中央の収集サーバーへ継続転送します[[1]](#ch67-ref-1)。記録の生成から上書き・転送までの構成を[図67-10](#figure-67-security-audit-logs-10)に示します。

<a id="figure-67-security-audit-logs-10" name="figure-67-security-audit-logs-10"></a>

![図67-10 監査イベントの生成から循環上書きと中央転送までの流れ](../images/67-security-audit-logs-10.png)

**図67-10**　監査イベントの生成から循環上書きと中央転送までの流れ

[図67-10](#figure-67-security-audit-logs-10)のとおり、LSA が生成した監査イベントはまずローカルの `Security.evtx` に書き込まれ、上限サイズに達すると古いイベントから順に上書きされます。これと並行してイベント収集基盤（WEF／SIEM）へ転送する2段構成にしておけば、DC 上でログが上書きされたり 1102 で消去されたりしても証跡を残せます。

<a id="ch67-observe-log-size" name="ch67-observe-log-size"></a>

#### 2.7.1 `Security` ログの大きさと上書き設定の表示

`wevtutil gl Security` と `Get-WinEvent -ListLog Security` を実行すると、`Security` ログの最大サイズ、現在のファイル サイズ、記録件数、および上限到達時の動作（循環上書きかアーカイブか）を数値で確認できます。GUI では、イベントビューアーの **Windows Logs → Security**（Windows ログ → セキュリティ）を右クリックして **Properties**（プロパティ）からも確認できます。

```powershell
wevtutil gl Security
Get-WinEvent -ListLog Security | Select-Object LogName, RecordCount, FileSize, MaximumSizeInBytes, LogMode | Format-List
```

<a id="ch67-screen-verify-61-13" name="ch67-screen-verify-61-13"></a>

![画面67-2 wevtutil と Get-WinEvent で確認した Security ログの最大サイズと循環上書き状態](../images/captures/VERIFY-64-13.png)

**画面67-2**　wevtutil と Get-WinEvent で確認した Security ログの最大サイズと循環上書き状態

[画面67-2](#ch67-screen-verify-61-13)では、`wevtutil gl Security` に `retention: false`・`autoBackup: false`・`maxSize: 134217728`（128 MB）が表示され、下段の `Get-WinEvent -ListLog Security` でも `MaximumSizeInBytes : 134217728`、`LogMode : Circular` と一致しています。`FileSize` は `134221824`、`RecordCount` は `158331` 件で、すでに上限付近に達していることが分かります。ただしサイズと件数だけではどの時刻のイベントがすでに上書きされたかまでは分からないため、最古イベントの時刻を別に確認し、調査期間が保持範囲より前なら中央の収集基盤も調べます。

| 保持設定（`retention` / `LogMode`） | 最大サイズ到達時の動作 | 運用での影響 |
|---|---|---|
| 循環上書き（`Circular`、既定） | 古いイベントから自動で上書きして記録を続ける | サイズが小さいと数時間で証跡が消えるため、容量拡大と WEF／SIEM 転送が必須 |
| アーカイブ（`AutoBackup`） | 上限到達時に `.evtx` ファイルを退避して新規ログを開く | 証跡は残るがディスク枯渇の監視が必要 |

<a id="ch67-observe-wec-winrm-and-subscription" name="ch67-observe-wec-winrm-and-subscription"></a>

#### 2.7.2 WEF 関連サービスと `SubscriptionManager` 設定の表示

WEF で `Security` ログを中央収集する前提として、Windows Event Collector サービス（`Wecsvc`）と Windows Remote Management（WinRM）サービス（`WinRM`）の状態、およびソース主導型サブスクリプションの送り先を指定する `EventForwarding\SubscriptionManager` ポリシー レジストリの有無を確認できます。

```powershell
Get-Service Wecsvc,WinRM | Format-Table Name,Status,StartType -AutoSize
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\EventLog\EventForwarding\SubscriptionManager' -ErrorAction SilentlyContinue | Format-List
```

<a id="ch67-screen-verify-58-17" name="ch67-screen-verify-58-17"></a>

![画面67-3 Wecsvc・WinRM サービス状態と EventForwarding\SubscriptionManager ポリシー キー](../images/captures/VERIFY-64-17.png)

**画面67-3**　Wecsvc・WinRM サービス状態と EventForwarding\SubscriptionManager ポリシー キー

[画面67-3](#ch67-screen-verify-58-17)では、転送路となる `WinRM` が `Running`（`Automatic`）である一方、コレクター側で使う `Wecsvc` は `Stopped`（`Manual`）であり、`SubscriptionManager` ポリシー キーも未設定です。WEF の構成前後で変わる動作は次の表のとおりです。

| WEF ポリシー設定の状態 | DC の動作 | 確認できる結果 |
|---|---|---|
| 未設定（OFF・画面の状態） | Security ログはローカルの `Security.evtx` にだけ保存される | `SubscriptionManager` キーが空で、中央コレクターへは転送されない |
| GPO で `SubscriptionManager` を設定（ON） | `WinRM` 経由でコレクターへ自動接続し、サブスクリプションに従ってイベントを転送する | コレクター側の `ForwardedEvents` に DC の Security イベントが蓄積される |

さらに詳しく：[3.5 設定値・既定値・上限の一覧](#ch67-values)

<a id="ch67-overview-observations" name="ch67-overview-observations"></a>

### 2.8 状態の確認に使う値とコマンド

記録される設定になっていなければイベントは残らず、ログの容量が小さければさかのぼれる期間も短くなります。監査ログを調べる前に確かめる対象とコマンドは、次の表のとおりです。

| 確認する対象 | 何が分かるか | 読む方法（コマンド） | 関連する節 |
| --- | --- | --- | --- |
| 高度な監査ポリシーの実効値 | サブカテゴリごとの Success／Failure／No Auditing | `auditpol /get /category:*` | [2.1節](#ch67-subcategories)、[4.2節](#ch67-observe-auditpol) |
| Security ログの容量と保持方式 | 最大サイズ（`maxSize`）、上書き設定（`retention`）、現在件数 | `wevtutil gl Security`、`Get-WinEvent -ListLog Security` | [2.7節](#ch67-volume-retention)、[2.7.1節](#ch67-observe-log-size) |
| オブジェクトの SACL | 4662・5136〜5141 の対象となる主体・権利・継承範囲 | `(Get-Acl -Path "AD:\$dn" -Audit).Audit` | [2.5節](#ch67-ds-access-changes)、[3.3節](#ch67-sacl-design) |
| Security ログの個別イベント | 認証・ログオン・管理操作・ディレクトリ変更の記録 | `Get-WinEvent -LogName Security -FilterXPath ...` | [4.3節](#ch67-observe-interactive)〜[4.15節](#ch67-observe-dsrm-reset-and-1102-log) |

さらに詳しく：[3.1 監査のイベントの辞書](#ch67-event-dictionary)、[3.2 欄の値の辞書](#ch67-field-dictionary)、[3.5 設定値・既定値・上限の一覧](#ch67-values)

<a id="ch67-details" name="ch67-details"></a>

## 3. 詳細：イベント辞書・欄の値・SACL 設計とバージョン差

<a id="ch67-event-dictionary" name="ch67-event-dictionary"></a>

### 3.1 監査のイベントの辞書

前提：[2.1 監査ポリシーのサブカテゴリと DC の既定](#ch67-subcategories)〜[2.6 ポリシー、信頼関係、特権の記録](#ch67-policy-trust-priv)

次の表は、Active Directory のセキュリティ調査で参照する主要な Security イベントの一覧です。

| 区分 | イベント ID | サブカテゴリ | 記録される機械 | 主な確認欄 | 詳しい章 |
| --- | --- | --- | --- | --- | --- |
| Kerberos | 4768[[8]](#ch67-ref-8) | Kerberos Authentication Service | DC | TargetUserName、IpAddress、TicketEncryptionType、ResultCode | [第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis) |
| Kerberos | 4769[[9]](#ch67-ref-9) | Kerberos Service Ticket Operations | DC | TargetUserName、ServiceName、IpAddress、TicketEncryptionType、SessionEncryptionType | [第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis) |
| Kerberos | 4770[[4]](#ch67-ref-4) | Kerberos Service Ticket Operations | DC | TargetUserName、ServiceName、TicketOptions | [第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis) |
| Kerberos | 4771[[4]](#ch67-ref-4) | Kerberos Authentication Service | DC | TargetUserName、IpAddress、Status（事前認証失敗） | [第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis) |
| Kerberos | 4768・4769 の失敗（4772・4773 は OS が記録しない）[[8]](#ch67-ref-8)[[9]](#ch67-ref-9)[[21]](#ch67-ref-21)[[22]](#ch67-ref-22) | Kerberos Authentication Service／Service Ticket Operations | DC | 4768 の Status（Result Code）、4769 の FailureCode | [第31章 4.14節](31-kerberos.md#ch31-kerberos-diagnosis) |
| NTLM 検証 | 4776[[10]](#ch67-ref-10) | Credential Validation | DC（ローカルは対象機） | TargetUserName、Workstation、Status、PackageName | [第32章 2.7節](32-ntlm-authentication.md#ch32-audit-basics) |
| ログオン | 4624、4625[[5]](#ch67-ref-5)[[11]](#ch67-ref-11) | Logon | ログオン先 | LogonType、TargetLogonId、AuthenticationPackageName、IpAddress、Status／SubStatus | [第33章 4.6節](33-interactive-logon.md#ch33-logon-diagnosis)、[第70章 3.1節](70-troubleshooting-diagnostics.md#ch70-logon-secure-channel-971b229) |
| ログオフ | 4634、4647[[4]](#ch67-ref-4) | Logoff | ログオン先 | TargetLogonId、LogonType | [第33章 2.7節](33-interactive-logon.md#ch33-logon-state-transitions) |
| 明示的資格情報 | 4648[[12]](#ch67-ref-12) | Logon | 呼び出し元 | SubjectLogonId、TargetUserName、TargetServerName、ProcessName | [第33章 2.7節](33-interactive-logon.md#ch33-logon-state-transitions) |
| 特権ログオン | 4672、4964[[6]](#ch67-ref-6)[[15]](#ch67-ref-15) | Special Logon | ログオン先 | SubjectLogonId、PrivilegeList、SidList（4964） | [第37章 2.3節](37-access-tokens.md#ch37-token-fields) |
| ロックアウト | 4740、4767[[4]](#ch67-ref-4)[[20]](#ch67-ref-20) | User Account Management | ドメインアカウントは DC。4740 の実際の記録元を確認 | TargetUserName、TargetSid、Caller Computer Name（4740）、SubjectUserName（4767） | [第30章 2.7節](30-passwords-secrets.md#ch30-lockout) |
| ユーザー管理 | 4720、4722、4723、4724、4725、4726、4738、4781[[4]](#ch67-ref-4) | User Account Management | 変更を受けた DC | SubjectUserName、TargetUserName、変更属性（4738） | [第30章 2.4節](30-passwords-secrets.md#ch30-change-reset)、[第34章 2.2節](34-security-principals.md#ch34-user-accounts) |
| コンピューター管理 | 4741、4742、4743[[4]](#ch67-ref-4) | Computer Account Management | 変更を受けた DC | SubjectUserName、TargetUserName、ServicePrincipalNames | [第34章 2.3節](34-security-principals.md#ch34-computer-accounts) |
| セキュリティ グループ | 4727〜4737、4754〜4758、4764[[4]](#ch67-ref-4) | Security Group Management | 変更を受けた DC | TargetUserName（グループ名）、MemberName／MemberSid | [第34章 2.5節](34-security-principals.md#ch34-group-scopes) |
| SIDHistory | 4765、4766[[4]](#ch67-ref-4) | User Account Management | 変更を受けた DC | SourceSid、TargetUserName | [第36章 2.4節](36-security-identifiers.md#ch36-sid-history) |
| DS アクセス | 4662[[13]](#ch67-ref-13) | Directory Service Access | DC（SACL 要） | SubjectUserName、ObjectType、ObjectName、AccessMask、Properties（GUID） | [第38章 2.3節](38-security-descriptors-acls.md#ch38-dacl-sacl) |
| DS 変更 | 5136、5137、5138、5139、5141[[7]](#ch67-ref-7) | Directory Service Changes | 変更を受けた DC（SACL 要） | ObjectDN、ObjectClass、AttributeLDAPDisplayName、OperationType、AttributeValue、OpCorrelationID | [第38章 2.3節](38-security-descriptors-acls.md#ch38-dacl-sacl) |
| DS 複製監査 | 4928〜4937[[4]](#ch67-ref-4) | Directory Service Replication／Detailed DS Replication | DC | SourceAddr、DestinationDRA、NamingContext | [第11章 2.1節](11-replication-model.md#ch11-model) |
| ポリシー・ACL 変更 | 4670、4713、4719、4739、4907[[4]](#ch67-ref-4)[[14]](#ch67-ref-14)[[18]](#ch67-ref-18)[[19]](#ch67-ref-19) | File System・Registry（4670、要 SACL）／Audit Policy Change（4719・4907）／Authentication・Authorization Policy Change（4713・4739 ほか） | 変更した機械。4907 は AD オブジェクトには生成されない（AD は 5136）。4670 の対象はファイル システム、レジストリ、トークン | SubcategoryGuid（4719）、OldSd／NewSd（4670・4907） | [第38章 2.3節](38-security-descriptors-acls.md#ch38-dacl-sacl)、[第47章 2.8節](47-security-settings.md#ch47-audit-policy) |
| 信頼関係 | 4706、4707、4716、4865〜4867、4675[[4]](#ch67-ref-4) | Authentication Policy Change／Logon | DC | DomainName、TrustType、TrustAttributes、SidList（4675：SID フィルタリング） | [第29章 2.8節](29-trusts.md#ch29-trust-lifecycle) |
| 特権保護・異常検知 | 4618、4649、4780、4897[[4]](#ch67-ref-4) | Security System Extension／Logon／User Account Management | DC・対象機 | リプレイ攻撃検出（4649）、`AdminSDHolder` による管理者 ACL 適用（4780）、役割分離（4897）、監視監査パターン発生（4618） | [第38章 2.8節](38-security-descriptors-acls.md#ch38-adminsdholder)、[第62章 2.3節](62-security-attacks-defense-tier-model.md#ch62-detection-and-correlation) |
| Special Groups 変更 | 4908[[4]](#ch67-ref-4) | Audit Policy Change | 変更した機械 | `Control\Lsa\Audit\SpecialGroups` テーブルの変更内容 | 本章 |
| DSRM | 4794[[4]](#ch67-ref-4) | User Account Management | DC | SubjectUserName、Workstation（DSRM パスワード設定試行） | [第27章 2.6節](27-recovery-recycle-bin.md#ch27-restore-authority)、[4.15節](#ch67-observe-dsrm-reset-and-1102-log) |
| ログ消去 | 1102[[4]](#ch67-ref-4) | 常時記録（Eventlog プロバイダー） | 消去した機械 | SubjectUserName、SubjectLogonId | 本章 |
| プロセス・サービス・タスク | 4688、4697、4698[[4]](#ch67-ref-4) | Process Creation／Security System Extension／Other Object Access Events | 実行・設定した機械 | NewProcessName・CommandLine（4688）、ServiceName・ServiceFileName（4697）、TaskName・TaskContent（4698） | [第62章 2.3節](62-security-attacks-defense-tier-model.md#ch62-detection-and-correlation) |

実機で確かめる：[4.15 ntdsutil による DSRM パスワードの再設定とイベント 4794 を確認する](#ch67-observe-dsrm-reset-and-1102-log)

<a id="ch67-field-dictionary" name="ch67-field-dictionary"></a>

### 3.2 欄の値の辞書

前提：[2.2 認証の記録](#ch67-auth-events)、[2.3 ログオンとログオフの記録](#ch67-logon-events)（[2.3.1節](#ch67-overview-correlation)）、[2.5 ディレクトリ サービスのアクセスと変更](#ch67-ds-access-changes)

イベント本体に数値や GUID のまま現れる代表的な欄の値と意味は、次の表のとおりです（4625 の `Status`／`SubStatus` コードは[第70章 3.1節](70-troubleshooting-diagnostics.md#ch70-logon-secure-channel-971b229)）。

**ログオンの種類（4624・4625 の `LogonType`）**[[5]](#ch67-ref-5)

| 値 | 名称 | 主な場面 |
| --- | --- | --- |
| 2 | Interactive | コンソール画面での直接サインイン |
| 3 | Network | Server Message Block（SMB）共有、Lightweight Directory Access Protocol（LDAP）、Windows Remote Management（WinRM）、Internet Information Services（IIS）などのネットワーク アクセス |
| 4 | Batch | タスク スケジューラのバッチ実行 |
| 5 | Service | Windows サービスの起動 |
| 7 | Unlock | 画面ロックの解除 |
| 8 | NetworkCleartext | 平文パスワードを受け取るネットワーク ログオン（Basic 認証など） |
| 9 | NewCredentials | `runas /netonly` などによる発信時のみの資格情報差し替え |
| 10 | RemoteInteractive | リモート デスクトップ（RDP）によるサインイン |
| 11 | CachedInteractive | DC に到達できないオフライン時のキャッシュ ログオン |

**Kerberos の暗号化の種類（4768・4769 の `TicketEncryptionType`／`SessionEncryptionType`）**[[8]](#ch67-ref-8)[[9]](#ch67-ref-9)[[16]](#ch67-ref-16)

| コード | 暗号化の種類 | 意味と判定 |
| --- | --- | --- |
| `0x11` | AES128-CTS-HMAC-SHA1-96 | AES-128。現行の安全な暗号化の種類 |
| `0x12` | AES256-CTS-HMAC-SHA1-96 | AES-256。Windows 既定の標準の暗号化の種類 |
| `0x17` | RC4-HMAC | RC4。NT ハッシュを鍵に使う旧方式。削減・移行の対象 |
| `0x18` | RC4-HMAC-EXP | 輸出規制時代の旧 RC4。通常は使用されない |
| `0xffffffff` | なし | 失敗イベントなどでチケットが発行されなかった場合 |

**Kerberos の代表的な `FailureCode`（4768・4769・4771）**[[8]](#ch67-ref-8)[[9]](#ch67-ref-9)

| コード | 名称 | 主な原因 |
| --- | --- | --- |
| `0x6` | KDC_ERR_C_PRINCIPAL_UNKNOWN | ユーザー名またはコンピューター名が存在しない |
| `0x7` | KDC_ERR_S_PRINCIPAL_UNKNOWN | 要求された[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）が AD に登録されていない |
| `0x12` | KDC_ERR_CLIENT_REVOKED | アカウントが無効、期限切れ、またはロックアウト中 |
| `0x17` | KDC_ERR_KEY_EXPIRED | パスワードの有効期限切れ |
| `0x18` | KDC_ERR_PREAUTH_FAILED | 誤ったパスワード（4771 に記録され、4768 は生成されない） |
| `0x25` | KRB_AP_ERR_SKEW | クライアントと DC の時刻差が許容範囲（既定 5分）を超過 |

**4662 の `Properties` に出る代表的な制御アクセス GUID と `AccessMask`**[[13]](#ch67-ref-13)[[17]](#ch67-ref-17)

| 欄の値 | 名称 | 意味 |
| --- | --- | --- |
| `AccessMask = 0x100` | Control Access（ADS_RIGHT_DS_CONTROL_ACCESS） | 制御アクセス権（Extended Right）の実行 |
| `{1131f6aa-9c07-11d1-f79f-00c04fc2dcd2}` | DS-Replication-Get-Changes | ディレクトリ変更の複製読み取り |
| `{1131f6ad-9c07-11d1-f79f-00c04fc2dcd2}` | DS-Replication-Get-Changes-All | パスワード ハッシュなどの秘密を含む複製読み取り |
| `{89e95b76-444d-4c62-991a-0facbeda640c}` | DS-Replication-Get-Changes-In-Filtered-Set | [読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）向けフィルター済み属性セットの複製読み取り |
| `{00299570-246d-11d0-a768-00aa006e0529}` | User-Force-Change-Password | ユーザーのパスワード強制リセット権の行使 |
| `{19195a5b-6da0-11d0-afd3-00c04fd930c9}` | `domainDNS`（Object Type） | ドメイン ルート オブジェクトのクラス GUID |

**5136 の `OperationType`**[[7]](#ch67-ref-7)

| 値 | 表示名 | 意味 |
| --- | --- | --- |
| `%%14674` | Value Added | 属性への値の追加（新規設定および変更後の新値） |
| `%%14675` | Value Deleted | 属性からの値の削除（変更前の旧値および値消去） |

実機で確かめる：[4.6 4769 の暗号の欄を確認する](#ch67-observe-4769-enc)、[4.12 4662 と制御アクセスの GUID を確認する](#ch67-observe-4662)

<a id="ch67-sacl-design" name="ch67-sacl-design"></a>

### 3.3 SACL の置き方と記録の量

前提：[2.5 ディレクトリ サービスのアクセスと変更](#ch67-ds-access-changes)、[2.7 記録の量と保存](#ch67-volume-retention)

4662 と 5136〜5141 を過不足なく出すには、どのコンテナーにどの権利の SACL を置くかが鍵になります。ドメイン ルート全体に「全オブジェクトの読み取り（ReadProperty）」の SACL を置くと、日常の LDAP 検索ごとに膨大な 4662 が発生して Security ログが数分で上書きされます[[1]](#ch67-ref-1)[[3]](#ch67-ref-3)。

そのため実務では、変更や悪用の影響が大きい対象に限定して SACL を配置します[[1]](#ch67-ref-1)[[3]](#ch67-ref-3)。配置先と監視対象の考え方を[図67-11](#figure-67-security-audit-logs-11)に示します。

<a id="figure-67-security-audit-logs-11" name="figure-67-security-audit-logs-11"></a>

![図67-11 SACL を配置する主要な対象と継承の範囲](../images/67-security-audit-logs-11.png)

**図67-11**　SACL を配置する主要な対象と継承の範囲

[図67-11](#figure-67-security-audit-logs-11)のとおり、SACL を置くのは、ドメイン ルート、`CN=AdminSDHolder`、`CN=Policies,CN=System`、特権グループや重要な[組織単位](../GLOSSARY.md#term-ou)（OU）の4か所です。ドメイン ルートには `WriteDacl`・`WriteOwner`・`Control Access`（複製権）と `groupPolicyContainer`・`user`・`group` への書き込み・作成・削除を限定して置きます。`AdminSDHolder` の保護を受ける特権アカウントについては、`AdminSDHolder` 側の SACL が `SDProp` によって自動的に反映されます（[第38章 2.8節](38-security-descriptors-acls.md#ch38-adminsdholder)）。

実機で確かめる：[4.10 5136 の旧値と新値および Correlation ID を確認する](#ch67-observe-5136-pair)、[4.12 4662 と制御アクセスの GUID を確認する](#ch67-observe-4662)

<a id="ch67-investigation-combos" name="ch67-investigation-combos"></a>

### 3.4 調査の目的ごとのイベントの組み合わせ

前提：[1.3 全体像](#ch67-overview-machines)、[2.2 認証の記録](#ch67-auth-events)〜[2.6 ポリシー、信頼関係、特権の記録](#ch67-policy-trust-priv)

セキュリティ調査では、目的に応じて複数のイベントと機械を組み合わせて読みます[[1]](#ch67-ref-1)[[4]](#ch67-ref-4)。調査の目的ごとの組み合わせは、次の表のとおりです。

| 調査の目的 | 組み合わせるイベント | 見るポイント | 関連章 |
| --- | --- | --- | --- |
| パスワード総当たり・スプレー | DC の 4771・4776（失敗）、対象機の 4625 | 短い時間に多数のアカウントで `0x18` や `0xc000006a` が同じ IP から発生していないか | [第30章 2.7節](30-passwords-secrets.md#ch30-lockout)、[第62章 3.1節](62-security-attacks-defense-tier-model.md#ch62-credential-protection) |
| ロックアウトの発信元特定 | 記録元の DC の 4740、対象機の 4625、DC の 4776／4771、解除の 4767 | 4740 の `Computer` で記録元を確認し、`Caller Computer Name` から端末やサーバーを特定する。同時刻の 4625／4776 で元 IP を追う | [第30章 2.7節](30-passwords-secrets.md#ch30-lockout)、[第70章 3.5節](70-troubleshooting-diagnostics.md#ch70-lockout-source) |
| 特権グループの変更 | DC の 4728・4732・4756、5136（`member`） | 変更した `Subject`、追加された `Member`、同時刻のログオン（4624） | [第34章 2.5節](34-security-principals.md#ch34-group-scopes)、[第62章 3.4節](62-security-attacks-defense-tier-model.md#ch62-delegation-and-policy) |
| GPO の変更・悪用 | DC の 5136（`groupPolicyContainer`、`gPLink`）、[SYSVOL](../GLOSSARY.md#term-sysvol) ファイルなどの権限変更には 4670 | `versionNumber`・`gPCMachineExtensionNames` の変更者と SYSVOL 変更の突合 | [第42章 3.1節](42-core-group-policy.md#ch42-gpc-links)、[第62章 3.4節](62-security-attacks-defense-tier-model.md#ch62-delegation-and-policy) |
| 複製権限の行使（DCSync 検知） | DC の 4662（`AccessMask = 0x100`、`1131f6aa`／`1131f6ad`） | DC コンピューター アカウントと承認済みの同期アカウント（[Microsoft Entra Connect](../GLOSSARY.md#term-entra-connect-sync) が使うアカウントなど）以外が `Subject` になっていないか | [第30章 2.4節](30-passwords-secrets.md#ch30-change-reset)、[第62章 3.5節](62-security-attacks-defense-tier-model.md#ch62-replication-and-pki) |
| サービス チケットの大量要求・RC4 利用 | DC の 4769（`TicketEncryptionType = 0x17` など） | 1台の端末から短時間に多数の SPN へ要求していないか、AES 対応環境で RC4 が選ばれていないか | [第31章 2.13節](31-kerberos.md#ch31-encryption-basics)、[第62章 3.2節](62-security-attacks-defense-tier-model.md#ch62-kerberos-protection) |

実機で確かめる：[4.7 パスワードの誤りとロックアウトの流れを確認する](#ch67-observe-lockout)、[4.9 グループ メンバーの追加の記録を確認する](#ch67-observe-group-add)、[4.13 GPO の変更の記録を確認する](#ch67-observe-gpo-change)

<a id="ch67-values" name="ch67-values"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.1 監査ポリシーのサブカテゴリと DC の既定](#ch67-subcategories)、[2.5 ディレクトリ サービスのアクセスと変更](#ch67-ds-access-changes)〜[2.7 記録の量と保存](#ch67-volume-retention)

次の表は、サブカテゴリ以外の主な設定値と既定値です（サブカテゴリごとの OS 既定、DC 初期 GPO の実効値、Microsoft の推奨値は[2.1節](#ch67-subcategories)の表）。

| 項目 | 既定値・仕様 | 説明している節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| `SCENoApplyLegacyAuditPolicy` | 高度な監査を優先するとき `1`（GPO の「Force audit policy subcategory settings…」）[[2]](#ch67-ref-2) | [2.1節](#ch67-subcategories) | [4.2節](#ch67-observe-auditpol) |
| `SpecialGroups` 監査レジストリ | `HKLM\SYSTEM\CurrentControlSet\Control\Lsa\Audit\SpecialGroups` に監視対象グループの SID をセミコロン区切りで登録（ログオン時 `4964`、設定変更時 `4908`）[[4]](#ch67-ref-4)[[15]](#ch67-ref-15) | [2.6節](#ch67-policy-trust-priv) | —（実機確認は特権ログオン `4672` の [4.14節](#ch67-observe-priv-policy)） |
| 1102（監査ログ消去）の記録条件 | 監査ポリシーの設定に関係なく記録される（プロバイダー：`Microsoft-Windows-Eventlog`）[[4]](#ch67-ref-4) | [2.6節](#ch67-policy-trust-priv) | —（ログ保持と上書きは [2.7.1節](#ch67-observe-log-size)） |
| Security ログの既定の最大サイズ | 20 MB〜128 MB 程度（OS の役割や構成による）[[1]](#ch67-ref-1) | [2.7節](#ch67-volume-retention) | [2.7.1節](#ch67-observe-log-size) |
| Security ログの保持方式（`retention`） | 既定は `false`（循環上書き、`LogMode = Circular`） | [2.7節](#ch67-volume-retention) | [2.7.1節](#ch67-observe-log-size) |

<a id="ch67-ws2025-diff" name="ch67-ws2025-diff"></a>

### 3.6 Windows Server 2025 での違い

前提：[2.2 認証の記録](#ch67-auth-events)、[3.2 欄の値の辞書](#ch67-field-dictionary)

Windows Server 2019 以降の DC と、2025年1月の累積更新プログラムを適用した Windows Server 2016 の DC は、Kerberos の監査イベント **4768** と **4769** に、暗号移行の判断用の欄を出力します[[16]](#ch67-ref-16)。従来の `Ticket Encryption Type` に加え、`Session Encryption Type`、アカウント・サービス・DC ごとの `MSDS-SupportedEncryptionTypes`、`Available Keys`、`Advertized Etypes` が出力されます[[16]](#ch67-ref-16)。

Windows Server 2025 の DC は、既定では RC4 の TGT を発行しません[[16]](#ch67-ref-16)。4768・4769 に出力される `MSDS-SupportedEncryptionTypes` 欄は、AD 属性値そのままではなく、KDC が内部条件を加味した処理済みの値です[[16]](#ch67-ref-16)。そのため、AD 属性値と表示が一致しないことがあります。たとえば Windows Server 2022 以前の DC は、旧世代の DC との互換性のために DES と RC4 を常に含めて表示し、Windows Server 2025 の DC は AES-SHA1 以上だけを表示します[[16]](#ch67-ref-16)。この表示の差は DC の OS 世代によって決まり、AD 属性や暗号ポリシーの違いを表すものではありません。4768・4769 の新しい欄を読むことで、RC4 を無効化する前にどのサービス アカウントに AES 鍵や AES 設定が不足しているかを事前に見分けられます（[第31章 2.13節](31-kerberos.md#ch31-encryption-basics)、[第76章 3.4節](76-cloud-identity-migration.md#ch76-rc4-detection)）。

2026年7月の Windows セキュリティ更新プログラムを適用した DC では、RC4 の保護は強制モードだけが残り、監査モードと一時的なレジストリ値 `RC4DefaultDisablementPhase` は撤去されています。明示の暗号化の種類の設定がないサービス アカウントについて、RC4 などの旧い暗号化の種類に頼るサービス チケットの要求は拒否されます[[23]](#ch67-ref-23)（経過は[第31章 3.4.4節](31-kerberos.md#ch31-encryption-selection-b5bd2af)）。RC4 を無効にした環境の例では、拒否は 4769 の `Failure Code` が `0xE`（`KDC_ERR_ETYPE_NOTSUPP`）の失敗として現れます[[16]](#ch67-ref-16)。RC4 が必要なサービス アカウントは `msDS-SupportedEncryptionTypes` に必要な暗号化の種類を明示し、AES 鍵がないアカウントはパスワードを再設定して AES 鍵を生成します[[16]](#ch67-ref-16)。

<a id="ch67-observe-4768-fields-ws2025" name="ch67-observe-4768-fields-ws2025"></a>

#### 3.6.1 Windows Server 2025 DC の Security ログ `4768` の表示

Windows Server 2025 の DC でイベントビューアー（`eventvwr.msc`）の **Windows Logs → Security**（Windows ログ → セキュリティ）からイベント ID **`4768`** のプロパティを開くと、TGT 発行時の暗号化の種類とアカウント情報を確認できます。

<a id="ch67-screen-verify-58-16" name="ch67-screen-verify-58-16"></a>

![画面67-4 イベントビューアーで見た Windows Server 2025 DC の Security ログ 4768 プロパティ](../images/captures/VERIFY-64-16.png)

**画面67-4**　イベントビューアーで見た Windows Server 2025 DC の Security ログ 4768 プロパティ

[画面67-4](#ch67-screen-verify-58-16)では、DC のイベントビューアーで開いたイベント `4768` のプロパティに、暗号移行の欄（`MSDS-SupportedEncryptionTypes`、`Available Keys`）が出ています。詳細欄の下部へスクロールすると `Result Code` や `Ticket Encryption Type` が続きます。各項目の読み方は次の表のとおりです。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Security` / `Microsoft-Windows-Security-Auditing` | DC の Kerberos TGT 監査ログ |
| イベント ID / タスク | `4768` / `Kerberos Authentication Service` | Kerberos 認証チケット（TGT）の要求結果 |
| レベル / 対象 | `Information` / 同期アカウント（例：`MSOL_...`）、レルム `AD.EXAMPLE.COM` | どのアカウントがどのレルムで TGT を取得したか |
| 暗号化の種類と結果 | 上部の `MSDS-SupportedEncryptionTypes`・`Available Keys`、および詳細欄下部の `TicketEncryptionType = 0x12`（AES-256）・`Status = 0x0`（成功） | Windows Server 2025 では既定で RC4（`0x17`）の TGT を発行せず、AES で発行される |

RC4 の TGT（`0x17`）が残っていないかを直近 4件で確かめたい場合は、次の PowerShell コマンドを併用します。

```powershell
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4768} -MaxEvents 4 -ErrorAction SilentlyContinue | ForEach-Object { $x=[xml]$_.ToXml(); [pscustomobject]@{ Time=$_.TimeCreated; Target=($x.Event.EventData.Data | Where-Object Name -eq 'TargetUserName').'#text'; EncType=($x.Event.EventData.Data | Where-Object Name -eq 'TicketEncryptionType').'#text'; Status=($x.Event.EventData.Data | Where-Object Name -eq 'Status').'#text' } } | Format-Table -AutoSize
```

実機で確かめる：[4.6 4769 の暗号の欄を確認する](#ch67-observe-4769-enc)

<a id="ch67-hands-on" name="ch67-hands-on"></a>

## 4. 実機で確かめる：監査ポリシーとイベントの動作・相関

<a id="ch67-ho-tools" name="ch67-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

この部では、`auditpol`、`wevtutil`、PowerShell の `Get-WinEvent`・`Invoke-Command`、ActiveDirectory モジュール、GroupPolicy モジュールを使います。DC の Security ログと監査ポリシーを読むには、ドメイン管理者または Event Log Readers（ログ読み取りのみ）の権限が必要です。リモート コンピューターの Security ログを `Invoke-Command` で取得する場合は、接続先で PowerShell リモート処理（WinRM）が有効であり、実行するアカウントが接続先の管理者権限を持つ必要があります。`auditpol` のカテゴリ名・サブカテゴリ名は、言語に依存しない GUID（`auditpol /list /subcategory:* /r` で確認可能）でも指定できます。

状態を変えるのは、4.2節（失敗監査のオン／オフ比較を行う場合）、4.7〜4.11節、4.13節、4.15節です。4.4節と4.5節は、記録を新しく発生させる共有接続を伴います。そのほかの節は、ログと設定を読みます。変更の内容と戻し方は、次の表のとおりです。

| 操作 | 変わること | 戻し方 |
| --- | --- | --- |
| `Kerberos Authentication Service` の失敗監査を一時有効化（[4.2節](#ch67-observe-auditpol)） | DC の監査サブカテゴリ設定が一時的に `Success and Failure` に変わり、イベント `4719` と失敗時の `4771` が記録される | 事前に `auditpol /backup` で退避した CSV から `auditpol /restore` で元へ戻し、一時ファイルを削除する |
| ロックアウト試験用ユーザーと一時 Password Settings Object（PSO）（[4.7節](#ch67-observe-lockout)） | 試験ユーザーのみしきい値 3 でロックアウトする | `Unlock-ADAccount` で解除し、PSO と試験ユーザーを削除する |
| ドメイン ルート直下の一時 OU と試験ユーザーの作成・変更・無効化・削除（[4.8節](#ch67-observe-user-lifecycle-events)） | 一時 OU（`OU=AuditUserTest`）と試験ユーザーが作成・削除され 4720・4738・4725・4726 が記録される | `Remove-ADOrganizationalUnit -Recursive` で一時 OU ごと削除する |
| テスト OU の一時 SACL と試験ユーザー・グループの作成・変更・移動・削除（[4.9節](#ch67-observe-group-add)〜[4.11節](#ch67-observe-ds-lifecycle)） | テスト OU の範囲で 5136〜5141・4728 が記録される | 試験ユーザー・グループ・サブ OU とテスト OU（`OU=AuditLab`）を削除する |
| 未リンク試験 GPO の作成と設定変更（[4.13節](#ch67-observe-gpo-change)） | `CN=Policies` に試験 GPO が作られ 5136 が記録される | `Remove-GPO` で試験 GPO を削除する |
| DSRM パスワード再設定（[4.15節](#ch67-observe-dsrm-reset-and-1102-log)） | 対象 DC のローカルのセキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）にある DSRM 管理者パスワードが上書きされ 4794 が記録される（元の値への自動復元はできない） | 使い捨ての検証用 DC または分離された別フォレストの DC に限定する。本番 DC で再設定する場合は保管庫の DSRM パスワード記録を同時更新する |

試験用オブジェクトの作成・使用・後片付けの対応は次のとおりです。

| オブジェクト名 | 種類 | 作成／使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `ev-lock`・`EvLockPso` | 試験ユーザー・一時 PSO | [4.7節](#ch67-observe-lockout) | [4.7節](#ch67-observe-lockout)（ロック解除後に PSO とユーザーを削除） |
| `OU=AuditUserTest`・`tmp-audituser` | 一時 OU（ドメイン ルート直下）・試験ユーザー | [4.8節](#ch67-observe-user-lifecycle-events) | [4.8節](#ch67-observe-user-lifecycle-events)（コード末尾で削除） |
| `OU=AuditLab`・`ev-grp`・`ev-u1`・`OU=EvLogSub` | テスト OU（一時 SACL 付き）・グループ・ユーザー・サブ OU | [4.9節](#ch67-observe-group-add)〜[4.11節](#ch67-observe-ds-lifecycle) | [4.11節](#ch67-observe-ds-lifecycle)（オブジェクトとテスト OU ごと削除） |
| `AuditTestGPO` | 未リンク試験 GPO（`groupPolicyContainer`） | [4.13節](#ch67-observe-gpo-change) | [4.13節](#ch67-observe-gpo-change)（`Remove-GPO` で削除） |

<a id="ch67-observe-auditpol" name="ch67-observe-auditpol"></a>

### 4.2 DC の監査ポリシーの現在値を確認する

DC の Security ログを調べる前に、[2.1節](#ch67-subcategories)で整理した主要 5 カテゴリのサブカテゴリが現在どう設定されているかを確かめます。

```powershell
auditpol /get /category:"Account Logon","Account Management","DS Access","Logon/Logoff","Policy Change"
```

<a id="ch67-screen-verify-61-01" name="ch67-screen-verify-61-01"></a>

![画面67-5 DC の高度な監査ポリシーの現在値](../images/captures/VERIFY-64-01.png)

**画面67-5**　DC の高度な監査ポリシーの現在値

ドメインコントローラーでコマンドを実行すると、[画面67-5](#ch67-screen-verify-61-01)のようにカテゴリごとの実効値が表示されます。`DS Access` の `Directory Service Access` と `Directory Service Changes`、`Account Logon` の `Credential Validation`、`Account Management` の主要サブカテゴリはいずれも `Success and Failure` です。同様に、`Logon/Logoff` の `Logon` と `Account Lockout` も `Success and Failure` になっています。一方、`Kerberos Authentication Service` と `Kerberos Service Ticket Operations` は `Success` のみなので、この状態では 4771（事前認証失敗）が記録されないと事前に判断できます。

高度な監査サブカテゴリおよびプロセス作成コマンドライン監査のオン／オフで出力がどう変わるかを次の表に整理します。

| 設定（OFF vs ON） | 起きる動作の違い | 確認できる結果・イベント |
|---|---|---|
| `Kerberos Authentication Service`：`Success` のみ（失敗監査 OFF）→ `Success and Failure`（ON） | 誤パスワード時の事前認証失敗を DC に記録するかどうかが変わる | OFF では `4771` が 0件、ON では失敗ごとに `4771`（`Status=0x18` など）が出力される |
| `Directory Service Changes`：`No Auditing`（OFF）→ `Success and Failure`（ON） | SACL 付きオブジェクト変更の記録可否が変わる | OFF では SACL があっても `5136〜5141` は 0件、ON かつ SACL ありで初めて記録される |
| `Process Creation`（`4688`）＋「プロセス作成イベントにコマンドラインを含める」：OFF → ON | `4688` の `Process Command Line` 欄に引数が載るかどうかが変わる | OFF では実行ファイル名のみ（引数は空欄）、ON では `ntdsutil` や `dsacls` の実行引数まで記録される |

検証環境で前後差を確かめる場合は、まず `auditpol /backup /file:"$env:TEMP\audit-bak.csv"` で現在の監査設定を退避します。そのうえで `auditpol /set /subcategory:"Kerberos Authentication Service" /success:enable /failure:enable` で失敗監査を一時的に有効にし、同じ誤パスワード試行に対するイベント `4719` と `4771` の出力を比較したあと、`auditpol /restore` で元の設定へ戻します。

```powershell
$f   = "$env:TEMP\audit-bak.csv"
$sub = 'Kerberos Authentication Service'
$t0  = Get-Date
$try = {
    try { $null = (New-Object DirectoryServices.DirectoryEntry('LDAP://dc01.ad.example.com', 'audit-test@ad.example.com', 'Wrong-Passw0rd!x', 'Secure')).NativeObject } catch {}
    'one Kerberos logon attempt with a wrong password was sent'
}
$n   = {
    $x = @(Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4771; StartTime = $t0 } -ErrorAction SilentlyContinue |
        Where-Object { $_.Message -match 'audit-test' })
    "4771 events since start: $($x.Count)"
    $x | ForEach-Object { '  ' + $_.TimeCreated.ToString('HH:mm:ss') + '  ' + (($_.Message -split "`r?`n" | Where-Object { $_ -match 'Account Name|Failure Code' } | ForEach-Object { $_.Trim() }) -join '  ') }
}

# [1] 現在の設定をバックアップして確認
auditpol /backup /file:$f | Out-Null; auditpol /get /subcategory:$sub | Select-String 'Kerberos'
# [2] 失敗監査 OFF のまま誤パスワード試行（4771 は 0 件）
auditpol /set /subcategory:$sub /success:enable /failure:disable | Out-Null
auditpol /get /subcategory:$sub | Select-String 'Kerberos'; & $try; Start-Sleep 3; & $n
# [3] 失敗監査 ON へ切り替え（4719 を確認）し、同じ誤パスワード試行（4771 が記録）
auditpol /set /subcategory:$sub /success:enable /failure:enable | Out-Null; Start-Sleep 2
Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4719; StartTime = $t0 } -ErrorAction SilentlyContinue |
    Where-Object { $_.Message -match 'Kerberos Authentication Service' } | Select-Object -First 1 |
    ForEach-Object { '4719 ' + $_.TimeCreated.ToString('HH:mm:ss') + '  ' + (($_.Message -split "`r?`n" | Where-Object { $_ -match 'Subcategory:|Success|Failure' } | ForEach-Object { $_.Trim() }) -join '  ') }
auditpol /get /subcategory:$sub | Select-String 'Kerberos'; & $try; Start-Sleep 3; & $n
# [4] バックアップから監査ポリシーを復元
auditpol /restore /file:$f | Out-Null; Remove-Item $f -Force
auditpol /get /subcategory:$sub | Select-String 'Kerberos'
```

<a id="ch67-screen-verify-64-21" name="ch67-screen-verify-64-21"></a>

![画面67-6 Kerberos Authentication Service の失敗監査オフ／オンによるイベント 4719 と 4771（0x18）の記録差](../images/captures/VERIFY-64-21.png)

**画面67-6**　Kerberos Authentication Service の失敗監査オフ／オンによるイベント 4719 と 4771（0x18）の記録差

[画面67-6](#ch67-screen-verify-64-21)では、同一アカウントの誤パスワード試行でも、`Kerberos Authentication Service` の失敗監査がオフの間は `4771` が 0件で、オンへ切り替えた直後に `4719` と `4771`（`0x18`）が続けて記録されています。

| 段階 | 画面の表示（赤枠） | 読み方 |
| --- | --- | --- |
| `[1]`・`[2]` 失敗監査 OFF（`Success` のみ） | `4771 events … since start: 0` | 誤パスワードで Kerberos 認証を試行しても、失敗監査が無効なためイベント `4771` は 1件も残りません。 |
| `[3]` 失敗監査 ON（`Success and Failure`） | `4719 14:19:33 Subcategory: Kerberos Authentication Service Changes: Failure added`、`4771 events … since start: 1`、`14:19:35 Account Name: …（試験アカウント） Failure Code: 0x18` | 失敗監査を追加した瞬間に `4719`（`Changes: Failure added`）が記録され、同じ誤パスワード試行で `4771`（`Failure Code: 0x18`＝事前認証失敗）が出力されます。 |
| `[4]` 復元後 | `Kerberos Authentication Service Success` | `auditpol /restore` により、検証前の設定へ戻っています。 |

<a id="ch67-observe-interactive" name="ch67-observe-interactive"></a>

### 4.3 対話型ログオンと認証の記録を確認する

#### 4.3.1 DC の認証記録と対話型ログオン（4624）を確認する

認証の検証とログオン セッションの開始が別の機械に分かれて残る動き（[1.3節](#ch67-overview-machines)・[2.2節](#ch67-auth-events)・[2.3節](#ch67-logon-events)）を、ここでは DC の画面で確認します。DC の `Security` ログで Kerberos 認証のイベント **`4768`・`4769`** を照会し、対話型ログオンの **`4624`**（`LogonType = 2`）を開きます。GUI ではイベントビューアーの **Windows Logs → Security**（Windows ログ → セキュリティ）で同じイベント ID を絞り込めます。

<a id="ch67-screen-verify-61-02-a" name="ch67-screen-verify-61-02-a"></a>

![画面67-7a PowerShell による DC の Security ログ（4768・4769）照会](../images/captures/VERIFY-64-02-a.png)

**画面67-7a**　PowerShell による DC の Security ログ（4768・4769）照会

[画面67-7a](#ch67-screen-verify-61-02-a)は、DC の `Security` ログに対して `4768`・`4769` を `TargetUserName` の完全一致（sAMAccountName 形式）で照会した出力です。ここでは該当 0件（`No events were found that match the specified selection criteria.`）となっています。`4769` の `TargetUserName` は [ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）形式（`ユーザー名@REALM`、[画面67-9](#ch67-screen-verify-61-03)）で記録されるため、sAMAccountName の完全一致では合いません。また `4768` は TGT を発行した DC のログにしか残らないため、別の DC で発行されていれば、単一の DC の照会では見つかりません。DC の `Security` ログに記録される Kerberos の TGT 発行（`4768`）、サービス チケット発行（`4769`）、ネットワーク ログオン（`4624`）の読み方は次のとおりです。

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `4624` | `Security` | `Microsoft-Windows-Security-Auditing` | タスク：`Logon`、ログオン種別・対象アカウント・`TargetLogonId` | DC 側へのネットワーク／サービス ログオンの開始（対話型は[画面67-7b](#ch67-screen-verify-61-02-b)） |
| `4768` / `4769` | `Security` | `Microsoft-Windows-Security-Auditing` | タスク：`Kerberos Authentication Service` / `Kerberos Service Ticket Operations`、IP アドレス・暗号化の種類（`4769` の `TargetUserName` は UPN 形式） | クライアントからの TGT・サービス チケット発行を DC 側で検証した記録 |

<a id="ch67-screen-verify-61-02-b" name="ch67-screen-verify-61-02-b"></a>

![画面67-7b イベントビューアーで見た DC の対話型ログオン 4624 のプロパティ（全般タブ）](../images/captures/VERIFY-64-02-b.png)

**画面67-7b**　イベントビューアーで見た DC の対話型ログオン 4624 のプロパティ（全般タブ）

一方、対話型サインインは、認証した DC ではなく、サインインした機械の `Security` ログに残ります。DC のコンソールでサインインすれば DC に、クライアント端末でサインインすればその端末に、同じ形式で `4624` が記録されます。DC のイベントビューアーで `LogonType = 2` の `4624` を絞り込む XPath 1.0 式（`Get-WinEvent -FilterXPath` と共通）は次のとおりです。

```xml
*[System[(EventID=4624)] and EventData[Data[@Name='LogonType']='2']]
```

DC のイベントビューアーでイベント `4624` の［全般］タブを開いた[画面67-7b](#ch67-screen-verify-61-02-b)は、DC のコンソールでの対話型サインインの記録です。`Logon Type: 2`、`New Logon` の `Logon ID: 0x56ADF7A1`、`Authentication Package: Negotiate`、`Elevated Token: No`（XML 値 `%%1843`、非昇格トークン）が記録されています。

| 項目 | 値・内容（ログオン先の機械の 4624） | 読み方 |
|---|---|---|
| ログ名 / イベント ID | `Security` / `4624` | ログオン先の機械に記録されるセッション開始 |
| `LogonType` | `2`（Interactive） | コンソール画面での対話型サインイン |
| `TargetLogonId`（`New Logon` の `Logon ID`） | `0x56ADF7A1` | 同一コンピューター上で後続の `4672`・`4634` などと束ねるローカル一意識別子（LUID） |
| `AuthenticationPackageName` | `Negotiate` | Kerberos／NTLM のネゴシエーション経由 |
| `ElevatedToken` | `%%1843`（いいえ） | UAC 昇格前の通常トークンで開始 |

```powershell
# 補助（dc01 で実行）：特定ユーザーの 4768・4769（DC）と 4624（クライアント端末）を一覧化する
Get-WinEvent -LogName Security `
  -FilterXPath "*[System[(EventID=4768 or EventID=4769)] and EventData[Data[@Name='TargetUserName']='user01']]" `
  -MaxEvents 6 | ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{ DC = $env:COMPUTERNAME; Time = $_.TimeCreated; Id = $_.Id; User = $d.TargetUserName; Service = $d.ServiceName; Ip = $d.IpAddress; Enc = $d.TicketEncryptionType }
  } | Format-Table -AutoSize

Invoke-Command -ComputerName client01 -ScriptBlock {
  Get-WinEvent -LogName Security -FilterXPath "*[System[EventID=4624] and EventData[Data[@Name='LogonType']='2']]" -MaxEvents 3 |
    ForEach-Object {
      $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
      [pscustomobject]@{ Host = $env:COMPUTERNAME; Time = $_.TimeCreated; Id = $_.Id; User = $d.TargetUserName; LogonType = $d.LogonType; Pkg = $d.AuthenticationPackageName; Elevated = $d.ElevatedToken }
    }
} | Select-Object Host, Time, Id, User, LogonType, Pkg, Elevated | Format-Table -AutoSize
```

<a id="ch67-observe-logonid-correlation" name="ch67-observe-logonid-correlation"></a>

#### 4.3.2 同一コンピューターの Security ログで LogonId による 4624・4672 の相関を確認する

イベントビューアー（`eventvwr.msc`）の **Windows Logs → Security**（Windows ログ → セキュリティ）でイベント ID **`4624, 4672`** を抽出し、同一 `Logon ID`（`0x56adfc95`）の `4624` と `4672` を［詳細］（XML）タブで突き合わせます。`4624` の `TargetLogonId` と `4672` の `SubjectLogonId` を照合することで、同じコンピューター上で発生したログオンと特権割り当ての連鎖（[2.3.1節](#ch67-overview-correlation)・[2.3節](#ch67-logon-events)）を1つのセッションとして束ねられます。イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` で共通して使える XPath 1.0 式は次のとおりです。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[(EventID=4624)] and EventData[Data[@Name='TargetLogonId']='0x56adfc95']]
*[System[(EventID=4672)] and EventData[Data[@Name='SubjectLogonId']='0x56adfc95']]
```

<a id="ch67-screen-verify-58-15-a" name="ch67-screen-verify-58-15-a"></a>

![画面67-8a イベントビューアーで見たイベント 4624 の詳細（XML タブ・TargetLogonId = 0x56adfc95）](../images/captures/VERIFY-64-15-a.png)

**画面67-8a**　イベントビューアーで見たイベント 4624 の詳細（XML タブ・`TargetLogonId = 0x56adfc95`）

<a id="ch67-screen-verify-58-15-b" name="ch67-screen-verify-58-15-b"></a>

![画面67-8b イベントビューアーで見た同一 LogonId（0x56adfc95）のイベント 4672 の詳細（XML タブ・SubjectLogonId と PrivilegeList）](../images/captures/VERIFY-64-15-b.png)

**画面67-8b**　イベントビューアーで見た同一 LogonId（`0x56adfc95`）のイベント 4672 の詳細（XML タブ・`SubjectLogonId` と `PrivilegeList`）

[画面67-8a](#ch67-screen-verify-58-15-a)のイベント `4624`（［詳細］XML タブ、`AuthenticationPackageName: NTLM`）の `TargetLogonId` は `0x56adfc95` です。[画面67-8b](#ch67-screen-verify-58-15-b)のイベント `4672`（［詳細］XML タブ）の `SubjectLogonId` も `0x56adfc95` で完全に一致しており、`PrivilegeList` に割り当てられた特権一覧が載っています。この一致から、`4672` の特権が `4624` のログオン セッションに割り当てられたことを確かめられます。`4624` と `4672` の関係は、次の表のとおりです。

| イベント ID | ログ名 / ソース | 突き合わせる欄 | 読み方 |
|---|---|---|---|
| `4624` | `Security` / `Microsoft-Windows-Security-Auditing` | `TargetLogonId`（例：固定の `0x3e7`＝LocalSystem、一般セッションは固有の LUID） | セッション開始の起点。`Subject` は `S-1-0-0`（`-`）または呼び出し元アカウント |
| `4672` | `Security` / `Microsoft-Windows-Security-Auditing` | `SubjectLogonId`（直前の `4624` の `TargetLogonId` と一致） | そのセッションに特権が与えられた記録（`DC01$` や管理者アカウント） |

PowerShell で特定の `TargetLogonId` に一致する `4624`・`4672`・`4634`・`4647` だけを抜き出すには、次を使います（一般ユーザーを追うときは固定値 `0x3e7`・`0x3e5`・`0x3e4` を除外します）。

```powershell
$e = Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4624} -MaxEvents 15 | ForEach-Object { $x=[xml]$_.ToXml(); $d=@{}; $x.Event.EventData.Data|%{$d[$_.Name]=$_.'#text'}; [pscustomobject]@{ Time=$_.TimeCreated; Id=$_.Id; User=$d['TargetUserName']; Type=$d['LogonType']; LogonId=$d['TargetLogonId'] } } | Where-Object { $_.LogonId -notin '0x0','0x3e7','0x3e5','0x3e4' } | Select-Object -First 1
"Tracked TargetLogonId=$($e.LogonId) User=$($e.User) Type=$($e.Type)"
$lid = $e.LogonId; Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4624,4672,4634,4647} -MaxEvents 80 | ForEach-Object { $x=[xml]$_.ToXml(); $d=@{}; $x.Event.EventData.Data|%{$d[$_.Name]=$_.'#text'}; $idVal = if($d['TargetLogonId']){$d['TargetLogonId']}else{$d['SubjectLogonId']}; if($idVal -eq $lid){ [pscustomobject]@{ Time=$_.TimeCreated; Id=$_.Id; LogonId=$idVal; User=$d['TargetUserName'] } } } | Format-Table -AutoSize
```

<a id="ch67-observe-network-logon" name="ch67-observe-network-logon"></a>

### 4.4 ネットワーク ログオンの相関を確認する

クライアント端末からメンバー サーバーの共有フォルダーへ完全修飾ドメイン名（FQDN）でアクセスした直後（例：`dir \\srv01.ad.example.com\share`）に、DC の `Security` ログのイベント **`4769`**（`ServiceName = SRV01$`）と、メンバー サーバー側の **`4624`**（`LogonType = 3`）を PowerShell で並べて突き合わせます（[2.3.1節](#ch67-overview-correlation)・[2.2節](#ch67-auth-events)）。

<a id="ch67-screen-verify-61-03" name="ch67-screen-verify-61-03"></a>

![画面67-9 DC のイベント 4769 とメンバー サーバーのイベント 4624 を時刻と IP で突き合わせた結果](../images/captures/VERIFY-64-03.png)

**画面67-9**　DC のイベント 4769 とメンバー サーバーのイベント 4624 を時刻と IP で突き合わせた結果

[画面67-9](#ch67-screen-verify-61-03)では、上段の DC と下段のメンバー サーバーの出力に同じ秒（`11:12:47`）のペアが現れています。上段の `4769` では `Service = SRV01$`、`Enc = 0x12`（AES-256）のサービス チケットが発行され、下段の `4624` では同じクライアント IP アドレスからの `Auth = Kerberos`、`LogonId = 0xae1488a` のセッション開始が記録されています（下段の過去の2行は `Auth = NTLM` であり、認証方式の違いも見分けられます）。DC とメンバー サーバーの間には共通の `LogonId` がありませんが、時刻・ユーザー名・IP アドレス・サービス名の4点で 1回の共有アクセスとして対応付けられます。突き合わせに使う主な欄は次の表のとおりです。

| イベント ID | 記録先 | ソース / タスク | 突き合わせに使う欄 | ここから分かること |
|---|---|---|---|---|
| `4769` | DC | `Microsoft-Windows-Security-Auditing` / `Kerberos Service Ticket Operations` | 時刻、`TargetUserName`、`ServiceName`（例：`SRV01$`）、`IpAddress`、`TicketEncryptionType`（`0x12`） | どの端末からどのサーバー向けの Kerberos サービス チケットを要求したか |
| `4624` | メンバー サーバー | `Microsoft-Windows-Security-Auditing` / `Logon` | 時刻、`TargetUserName`、`LogonType = 3`、`AuthenticationPackageName = Kerberos`、`IpAddress`、`TargetLogonId` | メンバー サーバーがネットワーク接続を受け入れてセッションを開始した時刻と認証方式 |

2台のイベントを 1つの画面に並べて比較したい場合は、まずクライアント端末から FQDN でメンバー サーバーへ接続し、続けて DC から次のように抽出します。

```powershell
# 1. クライアント端末（client01）で実行：FQDN でメンバー サーバーの共有へアクセスする
net use \\srv01.ad.example.com\IPC$ | Out-Null
net use \\srv01.ad.example.com\IPC$ /delete | Out-Null
```

```powershell
# 2. dc01 で srv01 宛ての 4769 を取得する
Get-WinEvent -LogName Security `
  -FilterXPath "*[System[EventID=4769] and EventData[Data[@Name='ServiceName']='SRV01$']]" -MaxEvents 3 |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{ DC = 'DC01'; Time = $_.TimeCreated; Id = 4769; User = $d.TargetUserName; Service = $d.ServiceName; Ip = $d.IpAddress; Enc = $d.TicketEncryptionType }
  } | Format-Table -AutoSize

# srv01 からネットワーク ログオン（LogonType = 3）の 4624 を取得する
Invoke-Command -ComputerName srv01 -ScriptBlock {
  Get-WinEvent -LogName Security `
    -FilterXPath "*[System[EventID=4624] and EventData[Data[@Name='LogonType']='3']]" -MaxEvents 3 |
    ForEach-Object {
      $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
      [pscustomobject]@{ Host = $env:COMPUTERNAME; Time = $_.TimeCreated; Id = 4624; User = $d.TargetUserName; LogonId = $d.TargetLogonId; Auth = $d.AuthenticationPackageName; Ip = $d.IpAddress }
    }
} | Select-Object Host, Time, Id, User, LogonId, Auth, Ip | Format-Table -AutoSize
```

<a id="ch67-observe-ntlm" name="ch67-observe-ntlm"></a>

### 4.5 NTLM の資格情報の確認とログオンを並べる

FQDN ではなく IP アドレスで共有フォルダーへ接続すると、Kerberos ではなく NTLM 認証へ切り替わります（[2.2節](#ch67-auth-events)・[2.3節](#ch67-logon-events)）。イベントビューアーでは DC の **Windows Logs → Security**（Windows ログ → セキュリティ）でイベント **`4776`**、メンバー サーバー側で **`4624`**（`AuthenticationPackageName = NTLM`）をそれぞれ絞り込み、時刻と端末名で並べます。

```powershell
# 1. クライアント端末（client01）で実行：IP アドレス指定で NTLM 接続を発生させる（既存接続がある場合は先に削除する）
net use \\192.0.2.20\IPC$ /delete 2>$null | Out-Null
net use \\192.0.2.20\IPC$ | Out-Null
net use \\192.0.2.20\IPC$ /delete | Out-Null
```

```powershell
# 2. dc01 で CLIENT01 からの 4776 を取得する
Get-WinEvent -LogName Security `
  -FilterXPath "*[System[EventID=4776] and EventData[Data[@Name='Workstation']='CLIENT01']]" -MaxEvents 3 |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{ DC = 'DC01'; Time = $_.TimeCreated; Id = 4776; Account = $d.TargetUserName; Workstation = $d.Workstation; Status = $d.Status }
  } | Format-Table -AutoSize

# srv01 から NTLM ログオンの 4624 を取得する
Invoke-Command -ComputerName srv01 -ScriptBlock {
  Get-WinEvent -LogName Security `
    -FilterXPath "*[System[EventID=4624] and EventData[Data[@Name='AuthenticationPackageName']='NTLM']]" -MaxEvents 3 |
    ForEach-Object {
      $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
      [pscustomobject]@{ Host = $env:COMPUTERNAME; Time = $_.TimeCreated; Id = 4624; User = $d.TargetUserName; Pkg = $d.LmPackageName; Workstation = $d.WorkstationName; Ip = $d.IpAddress }
    }
} | Select-Object Host, Time, Id, User, Pkg, Workstation, Ip | Format-Table -AutoSize
```

<a id="ch67-screen-verify-61-04" name="ch67-screen-verify-61-04"></a>

![画面67-10 DC の 4776 とメンバー サーバーの NTLM 4624 の対応](../images/captures/VERIFY-64-04.png)

**画面67-10**　DC の 4776 とメンバー サーバーの NTLM 4624 の対応

| 接続方式（FQDN vs IP アドレス） | DC に残るイベント | メンバー サーバーの 4624 | 調査時の違い |
|---|---|---|---|
| FQDN 接続（Kerberos） | `4769`（`ServiceName = SRV01$`、暗号化の種類あり） | `AuthenticationPackageName = Kerberos` | DC のイベントだけで接続先サーバー名まで分かる |
| IP アドレス接続（NTLM） | `4776`（`Workstation = CLIENT01`、接続先サーバー名なし） | `AuthenticationPackageName = NTLM`、`LmPackageName = NTLM V2` | 4776 だけでは接続先が分からないため、サーバー側の 4624 と突き合わせる |

[画面67-10](#ch67-screen-verify-61-04)では、同じ秒に、ドメインコントローラーの 4776（`Status = 0x0`、`Workstation = CLIENT01`）と、メンバー サーバーの 4624（`Pkg = NTLM V2`）が対になっています。サーバー側の記録を合わせると、接続先と NTLMv2 の利用が確定します。

<a id="ch67-observe-4769-enc" name="ch67-observe-4769-enc"></a>

### 4.6 4769 の暗号の欄を確認する

Windows Server 2025 の DC でイベントビューアー（`eventvwr.msc`）の **Windows Logs → Security**（Windows ログ → セキュリティ）を開きます。イベント ID **`4769`** のプロパティを開くと、サービス チケット発行時の暗号化の種類と対応鍵の新しい欄（[3.6節](#ch67-ws2025-diff)）を確認できます。なお、SCT の DC 用セキュリティ ベースライン GPO を適用した DC では成功の `4769` が出なくなるため（[2.1節](#ch67-subcategories)）、事前に `auditpol` で `Success` が有効かを確かめ、必要なら上位の監査 GPO で上書きしてください（[第63章 3.2.4節](63-ad-hardening.md#ch63-bl-dc-audit)）。

<a id="ch67-screen-verify-61-11" name="ch67-screen-verify-61-11"></a>

![画面67-11 イベントビューアーで見た Security ログのイベント 4769 プロパティ](../images/captures/VERIFY-64-11.png)

**画面67-11**　イベントビューアーで見た Security ログのイベント 4769 プロパティ

[画面67-11](#ch67-screen-verify-61-11)は、DC のイベントビューアーで開いたイベント `4769` のプロパティ画面です（詳細欄の下部へスクロールすると `Ticket Encryption Type`、`Session Encryption Type`、`Advertized Etypes` が続きます）。各項目の読み方を次の表に整理します。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Security` / `Microsoft-Windows-Security-Auditing` | DC の Kerberos サービス チケット監査ログ |
| イベント ID / タスク | `4769` / `Kerberos Service Ticket Operations` | サービス チケット（TGS）発行の記録 |
| レベル / アカウント | `Information` / 同期アカウント（例：`MSOL_...@AD.EXAMPLE.COM`）やドメイン ユーザー | チケットを要求した主体とドメイン |
| 暗号移行の確認欄 | `MSDS-SupportedEncryptionTypes`、`Available Keys`、および詳細欄下部の `Ticket Encryption Type`・`Session Encryption Type`（`0x12`＝AES-256）・`Advertized Etypes` | `0x17`（RC4）が残っていないか、サービス側に AES 鍵があるかを 1件のイベントだけで判断できる |

| 暗号設定の状態 | 4769 に現れる値 | RC4 無効化前の判断 |
|---|---|---|
| AES 対応済み（`msDS-SupportedEncryptionTypes` に AES あり・AES 鍵生成済み） | `Ticket Encryption Type = 0x12`、`Available Keys` に `AES256-SHA96` | RC4 を無効化しても継続動作できる |
| RC4 依存あり（旧設定または AES 鍵未生成）、2026年7月の更新プログラムを適用していない DC | 成功の 4769 で `Ticket Encryption Type = 0x17`、`Available Keys` に AES がない | パスワード再設定や暗号化の種類の属性の更新が必要（`msDS-SupportedEncryptionTypes` を `4`（RC4）と `24`（AES128／AES256）に切り替えた比較は[第62章 4.3.4節](62-security-attacks-defense-tier-model.md#ch62-screen-verify-61-43)） |
| RC4 依存あり、2026年7月の更新プログラムを適用した DC（明示の暗号化の種類の設定なし） | チケットは発行されず、4769 の失敗として残る（[3.6節](#ch67-ws2025-diff)） | `msDS-SupportedEncryptionTypes` に必要な暗号化の種類を明示するか、パスワード再設定で AES 鍵を生成する |

PowerShell でイベントのメッセージ（`Message`）の暗号に関する欄を確認するには、次を使います。

```powershell
Get-WinEvent -LogName Security -FilterXPath "*[System[EventID=4769]]" -MaxEvents 1 |
  Select-Object TimeCreated, Id, @{ n = 'Message'; e = { ($_.Message -split "`r?`n")[0..30] -join "`n" } } | Format-List
```

<a id="ch67-observe-lockout" name="ch67-observe-lockout"></a>

### 4.7 パスワードの誤りとロックアウトの流れを確認する

試験ユーザー `ev-lock` にしきい値 3 の一時 PSO（`EvLockPso`）を適用し、クライアント端末から誤ったパスワードでメンバー サーバーの IP アドレスへ接続を繰り返したあと、ロックアウト（`4740`）と解除（`4767`）までの記録（[2.4節](#ch67-account-group-events)・[3.4節](#ch67-investigation-combos)）を DC とサーバーの両方で時刻順に確かめます。イベントビューアーでは、DC の **Windows Logs → Security**（Windows ログ → セキュリティ）をイベント ID **`4776, 4740, 4767`** で、メンバー サーバーを **`4625`** で絞り込みます。

```powershell
# 1. 事前準備（dc01）：試験ユーザー ev-lock としきい値 3 の一時 PSO を作成する
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Server dc01 -Name 'ev-lock' -SamAccountName 'ev-lock' -AccountPassword $pw -Enabled $true
Remove-Variable pw
New-ADFineGrainedPasswordPolicy -Server dc01 -Name 'EvLockPso' -Precedence 50 `
  -LockoutThreshold 3 -LockoutDuration '00:15:00' -LockoutObservationWindow '00:15:00'
Add-ADFineGrainedPasswordPolicySubject -Server dc01 -Identity 'EvLockPso' -Subjects 'ev-lock'
```

```powershell
# 2. ロックアウト再現（client01）：メンバー サーバー（srv01、IP 例：192.0.2.20）宛てに誤ったパスワードで 3 回試行する
# （同じ IP への既存接続があるとエラー 1219 になるため、先に net use \\192.0.2.20\IPC$ /delete を確認する）
$bad = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 16 | ForEach-Object { [char]$_ })
1..3 | ForEach-Object { net use \\192.0.2.20\IPC$ $bad /user:AD\ev-lock }
Remove-Variable bad
```

```powershell
# 3. ロックアウト解除（dc01）：ev-lock のロックアウトを解除して 4767 を記録させる
Unlock-ADAccount -Server dc01 -Identity 'ev-lock'
```

```powershell
# 4. ログ確認（dc01）：4776・4740・4767 を時刻順に確認する
Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4776, 4740, 4767; StartTime = (Get-Date).AddMinutes(-10) } -MaxEvents 20 |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{
      Host = 'DC01'; Time = $_.TimeCreated; Id = $_.Id; User = $d.TargetUserName
      Detail = if ($_.Id -eq 4776) { "Status=$($d.Status) WS=$($d.Workstation)" } elseif ($_.Id -eq 4740) { "Caller=$($d.TargetDomainName)" } else { "By=$($d.SubjectUserName)" }
    }
  } | Where-Object { $_.User -eq 'ev-lock' } | Sort-Object Time | Format-Table -AutoSize

# srv01 で同じ時刻の 4625 を確認する
Invoke-Command -ComputerName srv01 -ScriptBlock {
  Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4625; StartTime = (Get-Date).AddMinutes(-10) } -MaxEvents 10 |
    ForEach-Object {
      $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
      [pscustomobject]@{ Host = $env:COMPUTERNAME; Time = $_.TimeCreated; Id = $_.Id; User = $d.TargetUserName; Status = $d.Status; SubStatus = $d.SubStatus; Ip = $d.IpAddress }
    }
} | Where-Object { $_.User -eq 'ev-lock' } | Sort-Object Time | Select-Object Host, Time, Id, User, Status, SubStatus, Ip | Format-Table -AutoSize
```

<a id="ch67-screen-verify-61-05" name="ch67-screen-verify-61-05"></a>

![画面67-12 誤ったパスワード試行からロックアウトと解除までの 4776・4740・4767・4625 の相関](../images/captures/VERIFY-64-05.png)

**画面67-12**　誤ったパスワード試行からロックアウトと解除までの 4776・4740・4767・4625 の相関

| イベント ID | 記録先 | 主な記録内容 | ここから分かること |
|---|---|---|---|
| `4776` | DC | `Status=0xc000006a`、`WS=CLIENT01`（ロックアウトまでの3回） | NTLM 検証でパスワード不一致が 3回起きた |
| `4625` | メンバー サーバー | `Status=0xc000006d`、`SubStatus=0xc000006a`、送信元 IP | 接続先のメンバー サーバーが受け取った要求の発信元 IP |
| `4740` | DC | `Caller=CLIENT01`（3回目の失敗と同時刻） | ロックアウトが成立した時刻と呼び出し元端末 |
| `4767` | DC | `SubjectUserName`（解除した管理者アカウント、または SYSTEM 実行時は `DC01$`） | ロックアウトを解除した記録 |

DC とサーバーの記録を並べた[画面67-12](#ch67-screen-verify-61-05)では、3回目の失敗と同じ秒に `4740` が記録され、解除時に `4767` が続いています。確認を終えたら、一時 PSO と試験ユーザーを削除してください。

```powershell
# 後片付け（dc01）：一時 PSO と試験ユーザーを削除する
Remove-ADFineGrainedPasswordPolicy -Identity 'EvLockPso' -Confirm:$false
Remove-ADUser -Identity 'ev-lock' -Confirm:$false
```

<a id="ch67-observe-user-lifecycle-events" name="ch67-observe-user-lifecycle-events"></a>

### 4.8 ユーザーの作成・変更・削除に伴う 4720・4738・4726 を確認する

ドメイン ルート直下に一時 OU と、パスワードを乱数で生成した有効な一時ユーザーを作成し、属性の更新、無効化、削除を実行します。DC の Security ログからアカウント管理イベント **`4720, 4738, 4725, 4726`**（[2.4節](#ch67-account-group-events)）を PowerShell（またはイベントビューアーの **Windows Logs → Security**（Windows ログ → セキュリティ））で確認します。最後に `Remove-ADOrganizationalUnit` で一時 OU を削除して、元の状態へ戻してください。

```powershell
$base = (Get-ADDomain).DistinguishedName
New-ADOrganizationalUnit -Name 'AuditUserTest' -Path $base -ProtectedFromAccidentalDeletion:$false
$ou = "OU=AuditUserTest,$base"
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'tmp-audituser' -SamAccountName 'tmp-audituser' -Path $ou -AccountPassword $pw -Enabled $true
Remove-Variable pw
Set-ADUser 'tmp-audituser' -Description 'updated'
Disable-ADAccount 'tmp-audituser'
Remove-ADUser 'tmp-audituser' -Confirm:$false
Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false

# 記録された 4720・4738・4725・4726 の一覧と、無効化時 4738 の主要項目を確認する
Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4720, 4738, 4725, 4726; StartTime = (Get-Date).AddMinutes(-5) } -MaxEvents 30 |
  Where-Object { $_.Message -match 'tmp-audituser' } |
  Sort-Object TimeCreated |
  Format-Table TimeCreated, Id, TaskDisplayName -AutoSize

$ev = Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4738; StartTime = (Get-Date).AddMinutes(-5) } -MaxEvents 20 |
  Where-Object { $_.Message -match 'tmp-audituser' } | Select-Object -First 1
([xml]$ev.ToXml()).Event.EventData.Data |
  Where-Object { $_.'#text' -and $_.'#text' -ne '-' } |
  Format-Table Name, @{ n = 'Value'; e = { $_.'#text' } } -AutoSize
```

<a id="ch67-screen-verify-58-14" name="ch67-screen-verify-58-14"></a>

![画面67-13a イベントビューアーで見たユーザー作成・変更・無効化・削除のイベント一覧（4720・4738・4725・4726）](../images/captures/VERIFY-64-14.png)

**画面67-13a**　イベントビューアーで見たユーザー作成・変更・無効化・削除のイベント一覧（4720・4738・4725・4726）

<a id="ch67-screen-verify-58-14-xml" name="ch67-screen-verify-58-14-xml"></a>

![画面67-13b イベントビューアーで見たイベント 4738 の詳細（XML タブ・OldUacValue 0x10 → NewUacValue 0x11）](../images/captures/VERIFY-64-14-xml.png)

**画面67-13b**　イベントビューアーで見たイベント 4738 の詳細（XML タブ・`OldUacValue` `0x10` → `NewUacValue` `0x11`）

イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` でユーザーの作成・変更・無効化・削除（`4720, 4738, 4725, 4726`）をまとめて絞り込む XPath 1.0 式は次のとおりです。

```xml
*[System[(EventID=4720 or EventID=4738 or EventID=4725 or EventID=4726)]]
```

[画面67-13a](#ch67-screen-verify-58-14)では、試験ユーザーの作成（`4720`）、属性変更（`4738`）、無効化（`4725`）、削除（`4726`）が連続して記録され、イベント `4738` の［詳細］（XML）タブを開いた[画面67-13b](#ch67-screen-verify-58-14-xml)では `OldUacValue`（`0x10`）から `NewUacValue`（`0x11`）への変化や対象・実行主体の SID を確認できます（一覧は新しい順に並びます）。ユーザーの作成・変更・無効化・削除で記録される主なイベントの違いを次の表に整理します。

| イベント ID | ログ名 / ソース | タスク | 発生する条件 |
|---|---|---|---|
| `4720` | `Security` / `Microsoft-Windows-Security-Auditing` | `User Account Management` | ユーザー アカウントの作成（`A user account was created.`） |
| `4738` | `Security` / `Microsoft-Windows-Security-Auditing` | `User Account Management` | ユーザー属性の変更（`A user account was changed.`、主体 `DC01$` や管理者） |
| `4725` | `Security` / `Microsoft-Windows-Security-Auditing` | `User Account Management` | **有効なアカウントを無効化**したときだけ発生（初めから無効状態のユーザーに `Disable-ADAccount` を実行しても出ない） |
| `4726` | `Security` / `Microsoft-Windows-Security-Auditing` | `User Account Management` | ユーザー アカウントの削除（`A user account was deleted.`） |

これらのイベントは、SACL を置かない新規 OU でも `User Account Management` サブカテゴリだけで記録されます。

<a id="ch67-observe-group-add" name="ch67-observe-group-add"></a>

### 4.9 グループ メンバーの追加の記録を確認する

SACL を設定したテスト OU（`OU=AuditLab`）内でグローバル セキュリティ グループ `ev-grp` に試験ユーザー `ev-u1` を追加し、Security Group Management の `4728`（[2.4節](#ch67-account-group-events)）と Directory Service Changes の `5136`（`member` 属性、[2.5節](#ch67-ds-access-changes)）の両方を確認します。イベントビューアーでは **Windows Logs → Security**（Windows ログ → セキュリティ）をイベント ID **`4728, 5136`** で絞り込みます。

```powershell
# 事前準備と操作（dc01）：SACL 付きテスト OU、試験グループ、試験ユーザーを作成しメンバー追加する
$base = (Get-ADDomain).DistinguishedName
New-ADOrganizationalUnit -Name 'AuditLab' -Path $base -ProtectedFromAccidentalDeletion:$false
$labOu = "OU=AuditLab,$base"
$acl = Get-Acl -Path "AD:\$labOu" -Audit
$everyone = New-Object System.Security.Principal.SecurityIdentifier('S-1-1-0')
$rule = New-Object System.DirectoryServices.ActiveDirectoryAuditRule(
  $everyone, 'WriteProperty,CreateChild,Delete,DeleteChild', 'Success', 'All'
)
$acl.AddAuditRule($rule)
Set-Acl -Path "AD:\$labOu" -AclObject $acl

New-ADGroup -Name 'ev-grp' -SamAccountName 'ev-grp' -GroupScope Global -GroupCategory Security -Path $labOu
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'ev-u1' -SamAccountName 'ev-u1' -Path $labOu -AccountPassword $pw -Enabled $true
Remove-Variable pw
Add-ADGroupMember -Identity 'ev-grp' -Members 'ev-u1'
```

```powershell
Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4728; StartTime = (Get-Date).AddMinutes(-5) } -MaxEvents 2 |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{ Time = $_.TimeCreated; Id = $_.Id; Group = $d.TargetUserName; Member = $d.MemberName }
  } | Format-Table -AutoSize

Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 5136; StartTime = (Get-Date).AddMinutes(-5) } -MaxEvents 60 |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{ Time = $_.TimeCreated; Id = $_.Id; Object = $d.ObjectDN; Attr = $d.AttributeLDAPDisplayName; Op = $d.OperationType; Val = $d.AttributeValue }
  } | Where-Object { $_.Attr -eq 'member' -and $_.Object -match 'ev-grp' } | Select-Object -First 2 | Format-List
```

<a id="ch67-screen-verify-61-06" name="ch67-screen-verify-61-06"></a>

![画面67-14a イベントビューアーで見たグループメンバー追加時の 4728 と 5136 の並び一覧](../images/captures/VERIFY-64-06.png)

**画面67-14a**　イベントビューアーで見たグループメンバー追加時の 4728 と 5136 の並び一覧

<a id="ch67-screen-verify-61-06-prop" name="ch67-screen-verify-61-06-prop"></a>

![画面67-14b イベントビューアーで見たイベント 4728 のプロパティ（全般タブ）](../images/captures/VERIFY-64-06-prop.png)

**画面67-14b**　イベントビューアーで見たイベント 4728 のプロパティ（全般タブ）

イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` で `4728` と `5136` を並べて確認する XPath 1.0 式は次のとおりです。

```xml
*[System[(EventID=4728 or EventID=5136)]]
```

| イベント ID | 記録に必要な条件 | 主な記録内容 | 読み方 |
|---|---|---|---|
| `4728` | `Security Group Management` が有効（SACL 不要） | グループ名 `ev-grp`、追加メンバーの識別名（[DN](../GLOSSARY.md#term-dn)）（`CN=ev-u1,...`） | グローバル セキュリティ グループへの追加 |
| `5136` | `Directory Service Changes` が有効**かつ**対象オブジェクトに SACL あり | `Attr = member`、`Op = %%14674`（値追加）、`Val = CN=ev-u1,...` | ディレクトリ属性レベルの追加履歴 |

[画面67-14a](#ch67-screen-verify-61-06)（同じ秒に並ぶ一覧）および[画面67-14b](#ch67-screen-verify-61-06-prop)（`4728` の［全般］タブ）には、`4728` と `5136` が記録されています。`4728` は SACL がなくても記録されますが、`5136` は対象オブジェクトに SACL が適用されている場合にだけ併せて残ります。作成した `OU=AuditLab`・`ev-grp`・`ev-u1` はそのまま[4.10節](#ch67-observe-5136-pair)・[4.11節](#ch67-observe-ds-lifecycle)で使い、4.11節の末尾で一括削除します。

<a id="ch67-observe-5136-pair" name="ch67-observe-5136-pair"></a>

### 4.10 5136 の旧値と新値および Correlation ID を確認する

`Directory Service Changes` 監査ポリシーが有効な DC でも、対象オブジェクトに SACL がなければ `5136` は記録されません（[2.5節](#ch67-ds-access-changes)）。SACL を設定したテスト OU 内のユーザーで、`description` 属性を初回設定したあと上書き変更します。Security ログに記録されるイベント `5136` の旧値・新値ペアと `OpCorrelationID` は、イベントビューアー（`eventvwr.msc`、**Windows Logs → Security**（Windows ログ → セキュリティ）、イベント ID **`5136`**）および PowerShell で確認できます。

| SACL の状態（前後比較） | テストユーザーの `description` を変更したときの動作 | Security ログのイベント `5136` |
|---|---|---|
| **OFF（対象 OU・オブジェクトに SACL なし）** | `Directory Service Changes` 監査ポリシーが有効でも属性変更は記録されない | **0件**（イベントが出ない） |
| **ON（対象 OU に `Everyone` の `WriteProperty` 成功監査 SACL を設定）** | 変更前の値削除と変更後の値追加が対で記録される | **2件**（旧値削除 `%%14675`＝`Value Deleted` と新値追加 `%%14674`＝`Value Added`、共通の `OpCorrelationID`） |

> [!NOTE]
> この手順は、[4.9節](#ch67-observe-group-add)で作成した SACL 付きテスト OU（`OU=AuditLab`）内の `ev-u1` をそのまま使います。本節だけを実行する場合は、先に[4.9節](#ch67-observe-group-add)の事前準備ブロックをドメインコントローラー上で実行してください。検証後は[4.11節](#ch67-observe-ds-lifecycle)の末尾でテスト OU ごと削除します。

<a id="ch67-screen-verify-61-07" name="ch67-screen-verify-61-07"></a>

![画面67-15 イベントビューアーで見た Security ログのイベント 5136 プロパティ](../images/captures/VERIFY-64-07.png)

**画面67-15**　イベントビューアーで見た Security ログのイベント 5136 プロパティ

[画面67-15](#ch67-screen-verify-61-07)は、DC のイベントビューアーで開いたイベント `5136` のプロパティ画面です（詳細欄の下部へスクロールすると `Attribute`・`Operation`・`Correlation ID` が続きます）。属性書き換え時に記録される 2件の対応を次の表に整理します。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Security` / `Microsoft-Windows-Security-Auditing` | DC のディレクトリ変更監査ログ |
| イベント ID / タスク | `5136` / `Directory Service Changes` | AD オブジェクトの属性が変更された記録 |
| レベル / 主体 | `Information` / `SYSTEM`（`S-1-5-18`）または変更した管理者アカウント | 誰の操作（またはシステム処理）による変更かを示す |
| `OperationType` と `OpCorrelationID` | 初回設定は `%%14674`（Value Added）のみ 1件。上書き変更は旧値の `%%14675`（Value Deleted）と新値の `%%14674`（Value Added）の2件に同じ `OpCorrelationID` が付く | 同じ `OpCorrelationID` の2件を並べると、変更前と変更後の値を 1回の操作として復元できる |

PowerShell で `ev-u1` の `description` を上書き変更し、対象オブジェクトの変更分だけを `OpCorrelationID` ごとに並べて確認するには、次のコマンドを使います。

```powershell
# ev-u1 の description を設定したあと上書き変更し、5136 の旧値・新値ペアを確認する
Set-ADUser -Identity 'ev-u1' -Description 'before-audit-check'
Set-ADUser -Identity 'ev-u1' -Description 'after-audit-check'

Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 5136; StartTime = (Get-Date).AddMinutes(-5) } -MaxEvents 60 |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{ Time = $_.TimeCreated; Id = $_.Id; Op = $d.OperationType; Attr = $d.AttributeLDAPDisplayName; Val = $d.AttributeValue; CorrId = $d.OpCorrelationID; Object = $d.ObjectDN }
  } | Where-Object { $_.Attr -eq 'description' -and $_.Object -match 'ev-u1' } | Sort-Object Time | Format-List
```

<a id="ch67-observe-ds-lifecycle" name="ch67-observe-ds-lifecycle"></a>

### 4.11 オブジェクトの作成・移動・削除の記録を確認する

SACL を設定したテスト OU（`OU=AuditLab`）内で作成した試験ユーザー `ev-u1` をサブ OU（`OU=EvLogSub`）へ移動し、さらに削除したときの `5137`・`5139`・`5141`（[2.5節](#ch67-ds-access-changes)）を確認します（[AD Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin) から復元したときは `5138` が記録されます）。イベントビューアーでは **Windows Logs → Security**（Windows ログ → セキュリティ）をイベント ID **`5137, 5138, 5139, 5141`** で絞り込みます。

> [!NOTE]
> この手順は、[4.9節](#ch67-observe-group-add)の事前準備コードで作成したテスト OU（`OU=AuditLab`）・試験グループ（`ev-grp`）・試験ユーザー（`ev-u1`）を前提とします。本節だけを実行する場合は、先に[4.9節](#ch67-observe-group-add)の事前準備ブロックをドメインコントローラー上で実行してください。

```powershell
# 移動先サブ OU を作成して ev-u1 を移動・削除し、5137・5139・5141 を確認する
$base = (Get-ADDomain).DistinguishedName
$labOu = "OU=AuditLab,$base"
New-ADOrganizationalUnit -Name 'EvLogSub' -Path $labOu -ProtectedFromAccidentalDeletion:$false
$subOu = "OU=EvLogSub,$labOu"
Move-ADObject -Identity (Get-ADUser 'ev-u1').DistinguishedName -TargetPath $subOu
Remove-ADUser -Identity 'ev-u1' -Confirm:$false

Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 5137, 5138, 5139, 5141; StartTime = (Get-Date).AddMinutes(-15) } -MaxEvents 60 |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{ Time = $_.TimeCreated; Id = $_.Id; Class = $d.ObjectClass; DN = if ($d.ObjectDN) { $d.ObjectDN } else { $d.OldObjectDN }; NewDN = $d.NewObjectDN }
  } | Where-Object { $_.DN -match 'ev-u1' -or $_.NewDN -match 'ev-u1' } | Sort-Object Time | Format-List

# 後片付け（dc01）：試験グループとテスト OU（サブ OU と一時 SACL を含む）を削除する
Remove-ADGroup -Identity 'ev-grp' -Confirm:$false
Remove-ADOrganizationalUnit -Identity $labOu -Recursive -Confirm:$false
```

<a id="ch67-screen-verify-61-08" name="ch67-screen-verify-61-08"></a>

![画面67-16a イベントビューアーで見たディレクトリオブジェクトの作成 5137・移動 5139・削除 5141 の一覧](../images/captures/VERIFY-64-08.png)

**画面67-16a**　イベントビューアーで見たディレクトリオブジェクトの作成 5137・移動 5139・削除 5141 の一覧

<a id="ch67-screen-verify-61-08-prop" name="ch67-screen-verify-61-08-prop"></a>

![画面67-16b イベントビューアーで見た移動イベント 5139 のプロパティ（移動元・移動先 DN・全般タブ）](../images/captures/VERIFY-64-08-prop.png)

**画面67-16b**　イベントビューアーで見た移動イベント 5139 のプロパティ（移動元・移動先 DN・全般タブ）

イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` で作成・移動・削除（`5137, 5139, 5141`）を絞り込む XPath 1.0 式は次のとおりです。

```xml
*[System[(EventID=5137 or EventID=5139 or EventID=5141)]]
```

[画面67-16a](#ch67-screen-verify-61-08)では、テスト OU で実行した作成（`5137`）、サブ OU への移動（`5139`）、削除（`5141`）が時系列に並んで記録されており、[画面67-16b](#ch67-screen-verify-61-08-prop)では移動イベント `5139` の［全般］タブ上で移動元と移動先の DN を確認できます。各イベントの記録欄と読み方は次のとおりです。

| イベント ID | 操作 | 主な記録欄 | 読み方 |
|---|---|---|---|
| `5137` | 作成 | `ObjectClass = user`、`ObjectDN`（作成先テスト OU 下） | 新規オブジェクトの作成先 OU |
| `5139` | 移動 | `OldObjectDN` と `NewObjectDN`（`OU=EvLogSub`） | 移動前後の OU 変更（GPO 適用範囲の変化を追える） |
| `5141` | 削除 | `ObjectDN`（`OU=EvLogSub`） | オブジェクトの削除記録（SACL がない OU では生成されない） |

移動のイベント `5139` では変更前後の識別名（`OldObjectDN` と `NewObjectDN`）が組で残るため、オブジェクトの移動によって適用される GPO や権限境界が変わった経緯を後から追えます。

<a id="ch67-observe-4662" name="ch67-observe-4662"></a>

### 4.12 4662 と制御アクセスの GUID を確認する

ドメイン ルートに複製権限の SACL が設定されている DC で、イベントビューアー（`eventvwr.msc`）の **Windows Logs → Security**（Windows ログ → セキュリティ）を開きます。イベント ID **`4662`** のプロパティを開くと、[ディレクトリの複製](../GLOSSARY.md#term-ad-replication)に伴う制御アクセスの記録（[2.5節](#ch67-ds-access-changes)・[3.2節](#ch67-field-dictionary)）を確認できます。

<a id="ch67-screen-verify-61-10" name="ch67-screen-verify-61-10"></a>

![画面67-17 イベントビューアーで見た Security ログのイベント 4662 プロパティ](../images/captures/VERIFY-64-10.png)

**画面67-17**　イベントビューアーで見た Security ログのイベント 4662 プロパティ

[画面67-17](#ch67-screen-verify-61-10)は、DC のイベントビューアーで開いたイベント `4662` のプロパティ画面です（詳細欄の下部へスクロールすると `Access Mask` や `Properties` の GUID が続きます）。各項目の読み方を次の表に整理します。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Security` / `Microsoft-Windows-Security-Auditing` | DC のディレクトリ アクセス監査ログ |
| イベント ID / タスク | `4662` / `Directory Service Access` | AD オブジェクトへのアクセスや拡張権利の行使 |
| レベル / 主体 | `Information` / `DC01$`（`S-1-5-18`）や Entra Connect 同期アカウント（`MSOL_...`） | 正規の DC・承認済み同期アカウントか、想定外の主体かを見分ける |
| 注目する詳細欄 | `Object Type = %{19195a5b-...}`（`domainDNS`）、および詳細欄下部の `Access Mask = 0x100`（Control Access）・`Properties = {1131f6ad-...}`（`DS-Replication-Get-Changes-All`） | 承認済み主体以外がこの GUID を行使していれば DCSync などの兆候として調査する |

| 設定の状態 | ドメイン ルートへの複製権アクセス時の動作 |
|---|---|
| `Directory Service Access` 無効、またはドメイン ルートの複製権 SACL なし（OFF） | `4662` が記録されず、DCSync 型の秘密読み出しを Security ログで検知できない |
| サブカテゴリ有効＋ドメイン ルートに `Control Access` の SACL あり（ON） | 同期アカウントや DC の複製操作ごとに `4662`（`0x100`）が記録される |

PowerShell で最新 1件のメッセージをそのまま表示したい場合は、次を実行します。

```powershell
Get-WinEvent -LogName Security -FilterXPath "*[System[EventID=4662]]" -MaxEvents 1 |
  Select-Object TimeCreated, Id, Message | Format-List
```

<a id="ch67-observe-gpo-change" name="ch67-observe-gpo-change"></a>

### 4.13 GPO の変更の記録を確認する

未リンクの試験 GPO（`AuditTestGPO`）にレジストリ設定を 1件追加し、`CN=Policies,CN=System` 下の `groupPolicyContainer` オブジェクトに残る `5136`（[3.4節](#ch67-investigation-combos)）を確認します。イベントビューアーでは **Windows Logs → Security**（Windows ログ → セキュリティ）をイベント ID **`5136`** で絞り込み、オブジェクト クラスが `groupPolicyContainer` の項目を開きます。

```powershell
# 検証用の未リンク GPO を作成してレジストリ設定を 1 件追加し、5136 を確認したあと削除する
$gpo = New-GPO -Name 'AuditTestGPO'
Set-GPRegistryValue -Name $gpo.DisplayName -Key 'HKLM\Software\Policies\Example' -ValueName 'AuditCheck' -Type DWord -Value 1

Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 5136; StartTime = (Get-Date).AddMinutes(-10) } -MaxEvents 40 |
  ForEach-Object {
    $d = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    [pscustomobject]@{ Time = $_.TimeCreated; Id = $_.Id; Class = $d.ObjectClass; Attr = $d.AttributeLDAPDisplayName; Op = $d.OperationType; Val = $d.AttributeValue; DN = $d.ObjectDN }
  } | Where-Object { $_.Class -eq 'groupPolicyContainer' -and $_.Attr -in 'versionNumber', 'gPCMachineExtensionNames' } | Select-Object -First 4 | Format-List

Remove-GPO -Name $gpo.DisplayName
```

<a id="ch67-screen-verify-61-09" name="ch67-screen-verify-61-09"></a>

![画面67-18a イベントビューアーで見た groupPolicyContainer に対するイベント 5136 一覧](../images/captures/VERIFY-64-09.png)

**画面67-18a**　イベントビューアーで見た `groupPolicyContainer` に対するイベント 5136 一覧

<a id="ch67-screen-verify-61-09-xml" name="ch67-screen-verify-61-09-xml"></a>

![画面67-18b イベントビューアーで見たイベント 5136 の詳細（XML タブ・versionNumber と OperationType %%14674）](../images/captures/VERIFY-64-09-xml.png)

**画面67-18b**　イベントビューアーで見たイベント 5136 の詳細（XML タブ・`versionNumber` と `OperationType` `%%14674`）

イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` で `ObjectClass='groupPolicyContainer'` の `5136` だけを絞り込む XPath 1.0 式は次のとおりです。

```xml
*[System[(EventID=5136)] and EventData[Data[@Name='ObjectClass']='groupPolicyContainer']]
```

| 変更された属性 | 記録内容の例 | 読み方 |
|---|---|---|
| `versionNumber` | `0`（`%%14675`）→ `1`（`%%14674`） | GPO の版が上がったタイミングと更新者 |
| `gPCMachineExtensionNames` | レジストリ拡張の[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）GUID（`{35378EAC-...}`）を追加 | どの種類のポリシー設定が追加されたかの手掛かり |

[画面67-18a](#ch67-screen-verify-61-09)（一覧）および[画面67-18b](#ch67-screen-verify-61-09-xml)（［詳細］XML タブ：`AttributeLDAPDisplayName = versionNumber`、`AttributeValue = 1`、`OperationType = %%14674`）には、GPO のバージョンの更新が出ています。GPO 設定の中身自体は SYSVOL 上のファイルに書かれるため、AD 側ではこの `5136` が「どの GPO をいつ誰が書き換えたか」を追う出発点になります。

<a id="ch67-observe-priv-policy" name="ch67-observe-priv-policy"></a>

### 4.14 特権のログオンと監査ポリシーの変更（4672・4719）を確認する

#### 4.14.1 DC の Security ログで 4672 と 4719 を確認する

DC のイベントビューアー（`eventvwr.msc`）で **Windows Logs → Security**（Windows ログ → セキュリティ）を開き、イベント ID **`4672`**（特権ログオン、[2.3節](#ch67-logon-events)）または **`4719`**（監査ポリシー変更、[2.6節](#ch67-policy-trust-priv)）のプロパティを確認します。

<a id="ch67-screen-verify-61-12" name="ch67-screen-verify-61-12"></a>

![画面67-19 イベントビューアーで見た Security ログのイベント 4672 プロパティ](../images/captures/VERIFY-64-12.png)

**画面67-19**　イベントビューアーで見た Security ログのイベント 4672 プロパティ

[画面67-19](#ch67-screen-verify-61-12)は、DC のイベントビューアーで開いたイベント `4672` のプロパティ画面です。特権ログオン（`4672`）と監査ポリシー変更（`4719`）の主要項目を次の表に整理します。

| イベント ID | ログ名 / ソース | タスク | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `4672` | `Security` / `Microsoft-Windows-Security-Auditing` | `Special Logon` | `Subject`（`S-1-5-18`・`DC01$` や管理者アカウント）、`Logon ID`、`PrivilegeList`（`SeSecurityPrivilege`、`SeDebugPrivilege` など） | 新しいログオン セッションへ管理者相当の特権が与えられた |
| `4719` | `Security` / `Microsoft-Windows-Security-Auditing` | `Audit Policy Change` | `Category`、`Subcategory`、`Subcategory GUID`、`Changes`（`Failure added`、`Success removed` など） | 監査ポリシーの追加・解除。イベントのメッセージ（`Message`）に計画外の `removed` がないか優先調査する |

| 監査設定の変更（前後比較） | 記録される `4719` の `Changes` 欄 | 運用での判断 |
|---|---|---|
| 失敗監査を追加（OFF → ON） | `Failure added`（実例は[4.2節](#ch67-screen-verify-64-21)） | 計画された監査強化か変更記録と突き合わせる |
| 成功／失敗監査を解除（ON → OFF） | `Success removed` / `Failure removed` | 無計画な解除は証跡隠滅の兆候として直ちに調査する |

PowerShell でイベントのメッセージの要点を並べて確認したい場合は、次を実行します。

```powershell
Get-WinEvent -LogName Security -FilterXPath "*[System[EventID=4672]]" -MaxEvents 1 |
  Select-Object TimeCreated, Id, @{ n = 'Message'; e = { ($_.Message -split "`r?`n")[0..13] -join "`n" } } | Format-List

Get-WinEvent -LogName Security -FilterXPath "*[System[EventID=4719]]" -MaxEvents 1 |
  Select-Object TimeCreated, Id, Message | Format-List
```

<a id="ch67-observe-security-4719-4670-5136" name="ch67-observe-security-4719-4670-5136"></a>

#### 4.14.2 DC での 4719 を確認し、4719・4670・5136 の記録先を整理する

イベント ID **`4719`・`4670`・`5136`** は、記録される機械が異なります（[2.6節](#ch67-policy-trust-priv)）。ここでは、DC で監査サブカテゴリが変更されたときの `4719` を確認します。

イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` で監査ポリシー変更（`4719`）を絞り込む XPath 1.0 式は次のとおりです。

```xml
*[System[(EventID=4719)]]
```

```powershell
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4719,4670,5136} -MaxEvents 6 -ErrorAction SilentlyContinue | Format-Table TimeCreated,Id,TaskDisplayName -AutoSize
```

<a id="ch67-screen-verify-58-19" name="ch67-screen-verify-58-19"></a>

![画面67-20a イベントビューアーで見たイベント 4719 のプロパティ（Other Account Logon Events・Failure added・全般タブ）](../images/captures/VERIFY-64-19.png)

**画面67-20a**　イベントビューアーで見たイベント 4719 のプロパティ（`Other Account Logon Events`・`Failure added`・全般タブ）

<a id="ch67-screen-verify-58-19-list" name="ch67-screen-verify-58-19-list"></a>

![画面67-20b イベントビューアーで見た Security ログのイベント 4719 一覧](../images/captures/VERIFY-64-19-list.png)

**画面67-20b**　イベントビューアーで見た Security ログのイベント 4719 一覧

| イベント ID | 記録される機械 | 記録される条件 | 読み方 |
|---|---|---|---|
| `4719` | 監査ポリシーを変更した機械（DC を含む） | システム監査ポリシーが変更されたとき[[14]](#ch67-ref-14) | サブカテゴリ単位の変更履歴。イベントのメッセージ（`Message`）に、計画外の `removed` がないかを確認する |
| `4670` | 権限を変更した機械 | ファイル・レジストリなどの権限が変更されたとき（SACL 要）[[18]](#ch67-ref-18) | ローカルリソースの権限変更。対象はファイル システム、レジストリ、トークン。AD オブジェクトの変更は 5136 で確かめる |
| `5136` | 変更を受けた DC | `Directory Service Changes` 有効＋SACL ありで記録[[7]](#ch67-ref-7) | AD オブジェクトの属性変更。[AD DS](../GLOSSARY.md#term-ad-ds) のディレクトリ変更に固有で、DC 以外の機械には記録されない |

[画面67-20a](#ch67-screen-verify-58-19)は、DC で監査サブカテゴリを変更したときの `4719` です。［全般］タブの `Subcategory: Other Account Logon Events` と `Changes: Failure added` が、変更されたサブカテゴリと、追加された失敗監査を示します。[画面67-20b](#ch67-screen-verify-58-19-list)は DC の `Security` ログを `4719` で絞り込んだ一覧で、設定の変更ごとに別のイベントとして記録されています。

<a id="ch67-observe-dsrm-reset-and-1102-log" name="ch67-observe-dsrm-reset-and-1102-log"></a>

### 4.15 ntdsutil による DSRM パスワードの再設定とイベント 4794 を確認する

DSRM パスワードの上書きは元へ戻せないため、使い捨ての2台目の DC または分離された別フォレストの DC 上で、`ntdsutil` の `set dsrm password` により DSRM 管理者パスワードを再設定し、実行前後で DC の `Security` ログにイベント **`4794`**（[2.6節](#ch67-policy-trust-priv)・[3.1節](#ch67-event-dictionary)）が記録されることを確かめます。イベントビューアーでは **Windows Logs → Security**（Windows ログ → セキュリティ）をイベント ID **`4794`** で絞り込みます。

> [!WARNING]
> `ntdsutil` の `reset password on server null` は、実行した DC のローカルのセキュリティアカウントマネージャー（SAM）にある緊急回復用の DSRM 管理者パスワードをすぐに上書きします。本番 DC で無計画に実行すると、オフライン復元時にサインインできなくなります。動作確認は、使い捨ての検証用 DC か分離された別フォレストの DC に限定してください。本番の定期更新や、Windows Local Administrator Password Solution（Windows LAPS）を導入していない環境で更新するときは、物理金庫や特権保管庫の控えも必ず同時に更新してください。

```powershell
# 検証用の DC 上で対話的に DSRM パスワードを再設定する
ntdsutil
# ntdsutil: set dsrm password
# reset DSRM administrator password: reset password on server null
# （プロンプトに従い新しいパスワードを 2 回入力し、q を 2 回入力して終了する）

Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4794} -MaxEvents 2 |
    Format-Table TimeCreated, Id, TaskDisplayName -AutoSize
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4794} -MaxEvents 1 |
    Select-Object TimeCreated, Id, Message | Format-List
```

イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` で DSRM パスワード設定試行（`4794`）を絞り込む XPath 1.0 式は次のとおりです。

```xml
*[System[(EventID=4794)]]
```

<a id="ch67-screen-verify-58-20" name="ch67-screen-verify-58-20"></a>

![画面67-21 イベントビューアーで見た Security ログのイベント 4794 のプロパティ（DSRM パスワード再設定・全般タブ）](../images/captures/VERIFY-64-20.png)

**画面67-21**　イベントビューアーで見た Security ログのイベント 4794 のプロパティ（DSRM パスワード再設定・全般タブ）

[画面67-21](#ch67-screen-verify-58-20)では、`ntdsutil` による DSRM パスワード再設定の直後に記録されたイベント `4794`（`User Account Management`、`Audit Success`）の［イベントのプロパティ］（［全般］タブ）が開かれており、実行主体の `Security ID`・`Account Name`・`Logon ID`（`0x4D72F`）と `Caller Workstation`・`Status Code`（`0x0`）が残っていることを確認できます。操作前後での記録の違いを次の表に整理します。

| DSRM 操作の前後 | Security ログのイベント `4794` | 読み方と監視のポイント |
|---|---|---|
| 通常運用中（変更なし） | 0件（発生しない） | 通常のパスワード管理や AD 複製では一切出ない |
| `ntdsutil` で DSRM パスワード再設定を実行 | 直後に `4794`（`User Account Management`）が 1件記録され、`Subject` に実行者の SID・アカウント名・Logon ID が残る | 変更計画のない `4794` はバックドア設置の疑いとして即座に調査する。`DsrmAdminLogonBehavior` の改変も確認する（DSRM パスワードの保護と回復は[第61章 2.4節](61-windows-laps.md#ch61-dsrm-recovery)） |

イベント `4794` は通常の運用や複製では記録されないため、SIEM や転送先で単独のアラート対象として監視し、発生時は実行者の `Logon ID` から直前の `4624`・`4688` と突き合わせて作業の正当性を確認してください。

<a id="ch67-summary" name="ch67-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 基本監査ポリシーと高度な監査ポリシーが混在するのを防ぎ、DC で失敗監査や DS 変更監査を確実に出すには何を設定するか | `SCENoApplyLegacyAuditPolicy = 1` を有効にして高度な監査ポリシーへ一本化し、`auditpol` で実効値を確認したうえで Baseline／Stronger 推奨のサブカテゴリを GPO で構成します。 | [2.1節](#ch67-subcategories)、[4.2節](#ch67-observe-auditpol) |
| 1回のログオンと共有アクセスの記録はどの機械に分かれ、どうやって1つの操作につなぐか | 資格情報の検証（`4768`・`4769`・`4776`）は認証した DC に、セッション開始（`4624`・`4625`・`4672`）はログオン先に残ります。同一機内は `Logon ID`、機械間は時刻・IP・アカウント名、`5136` の変更前後は `OpCorrelationID` でつなぎます。 | [1.3節](#ch67-overview-machines)、[2.2節](#ch67-auth-events)、[2.3節](#ch67-logon-events)（[2.3.1節](#ch67-overview-correlation)）、[4.3節](#ch67-observe-interactive)〜[4.5節](#ch67-observe-ntlm) |
| なぜ `Directory Service Changes` を有効にしても `5136` が出ないことがあり、4662 で複製権限の行使をどう見分けるか | サブカテゴリの有効化に加え、対象オブジェクトに該当属性・操作の SACL が必要です。`4662` では `Object Type` が `domainDNS`、`Access Mask` が `0x100`、`Properties` に `1131f6aa`／`1131f6ad` があり、`Subject` が承認済み主体かを見ます。 | [2.5節](#ch67-ds-access-changes)、[3.2節](#ch67-field-dictionary)、[3.3節](#ch67-sacl-design)、[4.10節](#ch67-observe-5136-pair)、[4.12節](#ch67-observe-4662) |
| 監査ポリシーの変更、ログ消去、DSRM パスワード再設定といった高影響操作はどのイベントで検知するか | 監査ポリシー変更は `4719`、ログ消去は常時記録の `1102`、DSRM パスワード再設定は `4794`、特権ログオンは `4672`・`4964` で検知します。 | [2.4節](#ch67-account-group-events)、[2.6節](#ch67-policy-trust-priv)、[4.14節](#ch67-observe-priv-policy)、[4.15節](#ch67-observe-dsrm-reset-and-1102-log) |
| 監査ログを有効にするだけで調査に足りるか | 足りません。上限に達すると循環上書きされるため、1日あたりの発生量に見合う最大サイズの確保と中央収集（WEF／SIEM）への継続転送を合わせて設計します。 | [2.7節](#ch67-volume-retention)（[2.7.1節](#ch67-observe-log-size)・[2.7.2節](#ch67-observe-wec-winrm-and-subscription)） |
| Windows Server 2025 の `4768`・`4769` で増えた欄は何に役立つか | `Session Encryption Type`、`MSDS-SupportedEncryptionTypes`、`Available Keys` により、RC4 を止める前に AES 鍵の不足を特定できます。2026年7月の更新プログラムを適用した DC は、明示の設定がない RC4 依存のサービス チケット要求を拒否するため、拒否された要求の原因を調べるときにも使います。 | [3.6節](#ch67-ws2025-diff)、[4.6節](#ch67-observe-4769-enc) |

<a id="ch67-overview-related" name="ch67-overview-related"></a>

**関係する章**

前提となる認証・アクセス制御の仕組みと関連する運用は、次の章にまとまっています。

| 章 | 関係する内容 |
| --- | --- |
| [第30章](30-passwords-secrets.md#ch30-overview) | パスワード変更・リセットとロックアウト |
| [第31章](31-kerberos.md#ch31-overview) | Kerberos の AS／TGS 交換と暗号化の種類 |
| [第32章](32-ntlm-authentication.md#ch32-overview) | NTLM のパススルー認証と監査 |
| [第33章](33-interactive-logon.md#ch33-overview) | 対話型ログオンとキャッシュ資格情報 |
| [第38章](38-security-descriptors-acls.md#ch38-overview) | SACL の構造と継承 |
| [第47章](47-security-settings.md#ch47-overview) | 監査ポリシーの GPO 配布 |
| [第62章](62-security-attacks-defense-tier-model.md#ch62-overview) | 攻撃経路ごとの検知設計 |
| [第63章 3.2.4節](63-ad-hardening.md#ch63-bl-dc-audit) | セキュリティ ベースラインの監査サブカテゴリ設定 |
| [第70章](70-troubleshooting-diagnostics.md#ch70-overview) | 症状からの切り分けと `4625` 状態コード一覧 |
| [第71章](71-ad-operational-event-logs.md#ch71-overview) | `Directory Service`・`DFS Replication`・`System`・各種 Operational ログの体系 |

ここまで第IX部で、特権アクセスの保護、攻撃経路と検知、ハーデニング、[Tier モデル](../GLOSSARY.md#term-tier-model)と[特権アクセス ワークステーション](../GLOSSARY.md#term-paw)（PAW）、侵害からの回復、そしてセキュリティ監査ログの仕組みを押さえました。続く[第68章「Active Directory 平時の運用」](68-routine-operations.md#ch68-overview)からは第X部へ進み、日次・週次・月次・四半期／年次の定常点検と更新プログラムの段階的適用、構成ドリフトやポスチャ評価を継続して回す運用を扱います。

<a id="ch67-references" name="ch67-references"></a>

## 参考資料

- [1] <a id="ch67-ref-1" name="ch67-ref-1"></a>Monitoring Active Directory for Signs of Compromise。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/monitoring-active-directory-for-signs-of-compromise
- [2] <a id="ch67-ref-2" name="ch67-ref-2"></a>Advanced security audit policy settings。https://learn.microsoft.com/windows/security/threat-protection/auditing/advanced-security-audit-policy-settings
- [3] <a id="ch67-ref-3" name="ch67-ref-3"></a>Audit policy recommendations。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/audit-policy-recommendations
- [4] <a id="ch67-ref-4" name="ch67-ref-4"></a>Appendix L: Events to Monitor。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/appendix-l--events-to-monitor
- [5] <a id="ch67-ref-5" name="ch67-ref-5"></a>4624(S): An account was successfully logged on。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4624
- [6] <a id="ch67-ref-6" name="ch67-ref-6"></a>4672(S): Special privileges assigned to new logon。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4672
- [7] <a id="ch67-ref-7" name="ch67-ref-7"></a>5136(S): A directory service object was modified。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-5136
- [8] <a id="ch67-ref-8" name="ch67-ref-8"></a>4768(S, F): A Kerberos authentication ticket (TGT) was requested。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4768
- [9] <a id="ch67-ref-9" name="ch67-ref-9"></a>4769(S, F): A Kerberos service ticket was requested。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4769
- [10] <a id="ch67-ref-10" name="ch67-ref-10"></a>4776(S, F): The computer attempted to validate the credentials for an account。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4776
- [11] <a id="ch67-ref-11" name="ch67-ref-11"></a>4625(F): An account failed to log on。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4625
- [12] <a id="ch67-ref-12" name="ch67-ref-12"></a>4648(S): A logon was attempted using explicit credentials。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4648
- [13] <a id="ch67-ref-13" name="ch67-ref-13"></a>4662(S, F): An operation was performed on an object。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4662
- [14] <a id="ch67-ref-14" name="ch67-ref-14"></a>4719(S): System audit policy was changed。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4719
- [15] <a id="ch67-ref-15" name="ch67-ref-15"></a>4964(S): Special groups have been assigned to a new logon。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4964
- [16] <a id="ch67-ref-16" name="ch67-ref-16"></a>Detect and remediate RC4 usage in Kerberos。https://learn.microsoft.com/windows-server/security/kerberos/detect-remediate-rc4-kerberos
- [17] <a id="ch67-ref-17" name="ch67-ref-17"></a>MS-ADTS 6.1.1.2.7.66 DS-Replication-Get-Changes。https://learn.microsoft.com/openspecs/windows_protocols/ms-adts/1878718d-ca72-472e-a612-ebbf22514236
- [18] <a id="ch67-ref-18" name="ch67-ref-18"></a>4670(S): Permissions on an object were changed。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4670
- [19] <a id="ch67-ref-19" name="ch67-ref-19"></a>4907(S): Auditing settings on object were changed。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4907
- [20] <a id="ch67-ref-20" name="ch67-ref-20"></a>4740(S): A user account was locked out。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4740
- [21] <a id="ch67-ref-21" name="ch67-ref-21"></a>4772(F): A Kerberos authentication ticket request failed。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4772
- [22] <a id="ch67-ref-22" name="ch67-ref-22"></a>4773(F): A Kerberos service ticket request failed。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4773
- [23] <a id="ch67-ref-23" name="ch67-ref-23"></a>Windows message center。https://learn.microsoft.com/windows/release-health/windows-message-center

[前の章：第66章](66-post-compromise-forest-recovery.md)｜[目次](../README.md#章一覧)｜[次の章：第68章](68-routine-operations.md)
