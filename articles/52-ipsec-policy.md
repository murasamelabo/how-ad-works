# IPsec ポリシーと接続セキュリティ規則の仕組み

[前の章：第51章](51-folder-redirection.md)｜[目次](../README.md#章一覧)｜[次の章：第53章](53-wireless-policy.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。対象は Windows Server 2025 とサポート中の Windows クライアントです。

<a id="ch52-key-points" name="ch52-key-points"></a>

**この章のキーポイント**

- 現行の Windows は、Windows Defender Firewall with Advanced Security（WFAS）の接続セキュリティ規則で [IPsec](../GLOSSARY.md#term-ipsec) を構成します。アプリケーション個別の暗号化に頼らずネットワーク層で相手端末を認証・保護でき、複数の[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）の規則を統合して適用できます。
- 接続セキュリティ規則は通信の保護方法（認証と鍵交換によるセキュリティアソシエーション（SA）の確立）を、ファイアウォール規則はその通信を通すかを決めます。SA が成立しても、ファイアウォール規則が許可しなければ通信は届きません。
- [ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）への [Kerberos](../GLOSSARY.md#term-kerberos)・GPO 通信まで IPsec を必須にすると、認証に必要な通信が通らず、循環依存で認証できなくなります。これを避けるには、Request から Require へ段階的に切り替え、認証と GPO 取得に必要な通信は IPsec を必須にする対象から外す設計が必要です。
- 障害時は端末の ActiveStore の実効規則、メインモード・クイックモード SA、ファイアウォールの許可を順に切り分けます。規則が配られただけでは、交渉や通信の成立は確認できません。

**目次**

- [1. 概要：IPsec ポリシーと接続セキュリティ規則とは何か、WFP 統合のメリット](#ch52-overview)
  - [1.1 IPsec ポリシーと接続セキュリティ規則とは何か](#ch52-overview-7c7d36a)
  - [1.2 WFP 上で接続セキュリティ規則とファイアウォールを統合するメリット](#ch52-overview-e2d0fcd)
  - [1.3 全体像](#ch52-overview-86a179f)
- [2. 基本：IPsec と接続セキュリティ規則を成り立たせる仕組み](#ch52-basics)
  - [2.1 IPsec が提供する保護](#ch52-ipsec-protection)
  - [2.2 現行モデル：WFAS の規則とポリシーストア](#ch52-effective-rules)
  - [2.3 IKE、AuthIP、IKEv2 と認証](#ch52-ike-authentication)
  - [2.4 SA と実データの保護](#ch52-security-associations)
  - [2.5 通信の順序と保護を必須にするか要求するかの違い](#ch52-request-and-require)
  - [2.6 段階的な配布と運用](#ch52-staged-rollout)
  - [2.7 ドメイン隔離とサーバー隔離の例](#ch52-isolation-design)
  - [2.8 規則の撤去と復旧の確認方法](#ch52-rule-withdrawal)
  - [2.9 状態の確認に使う値とコマンド](#ch52-observations)
- [3. 詳細：IPsec と接続セキュリティ規則を支える内部の構造と動作](#ch52-details)
  - [3.1 WFP とユーザーモード・カーネルモードの役割](#ch52-filtering-platform)
  - [3.2 旧モデル：1つの IPsec ポリシーを割り当てる](#ch52-legacy-policy)
  - [3.3 プロトコルと経路上の制約](#ch52-protocol-path-limits)
  - [3.4 IPv4/IPv6、複数 NIC、プロファイルの評価](#ch52-interface-profiles)
  - [3.5 設定値・既定値・上限の一覧](#ch52-values)
- [4. 実機で確かめる：IPsec と接続セキュリティ規則の動作と設定による違い](#ch52-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch52-ho-tools)
  - [4.2 接続セキュリティ規則とその取得元を確認する](#ch52-observe-effective-rules)
  - [4.3 メインモード SA の認証方式を確認する](#ch52-observe-ike-authentication)
  - [4.4 クイックモード SA の保護方式を確認する](#ch52-observe-security-associations)
  - [4.5 IPsec 交渉の順序と Request・Require の動作を確認する](#ch52-observe-request-and-require)
  - [4.6 サーバー隔離の暗号化要件を確認する](#ch52-observe-isolation-design)
  - [4.7 IPv4 アドレス指定の規則におけるアドレスフィルターの範囲を確認する](#ch52-observe-ipv4-rule-filter)
  - [4.8 実効規則、SA、通信の許可を順に確認する](#ch52-ipsec-diagnostics)
- [まとめ](#ch52-summary)
- [参考資料](#ch52-references)

<a id="ch52-overview" name="ch52-overview"></a>

## 1. 概要：IPsec ポリシーと接続セキュリティ規則とは何か、WFP 統合のメリット

<a id="ch52-overview-7c7d36a" name="ch52-overview-7c7d36a"></a>

### 1.1 IPsec ポリシーと接続セキュリティ規則とは何か

ファイル共有（SMB）の通信を含め、通信経路上の相手認証とパケット保護を IP 層で行う仕組みが IPsec です。現行の Windows では、WFAS の接続セキュリティ規則として[グループポリシー](../GLOSSARY.md#term-group-policy)で配布します（前提：[第31章](31-kerberos.md#ch31-as-exchange)、[第38章](38-security-descriptors-acls.md#ch38-descriptor-fields)、[第42章](42-core-group-policy.md#ch42-gpo-selection)）[[1]](#ch52-ref-1)[[2]](#ch52-ref-2)。

IPsec を構成する方式は 2 つあります。現行の WFAS の接続セキュリティ規則と、旧 IP Security Policies です。以降、旧方式は「旧 IPsec ポリシー」（正式名は IP Security Policies）と呼びます（[3.2節](#ch52-legacy-policy)）。

WFAS の接続セキュリティ規則による IPsec には、次の4つの特徴があります[[1]](#ch52-ref-1)[[2]](#ch52-ref-2)[[4]](#ch52-ref-4)[[9]](#ch52-ref-9)。

| 特徴 | 内容 |
| --- | --- |
| 複数ポリシーストアの合成 | ローカル（`PersistentStore`）と複数 GPO の規則を端末の `ActiveStore` へ統合し、Windows Filtering Platform（WFP）の実効フィルターとして展開する |
| 保護と許可の役割分離 | 接続セキュリティ規則が相手認証とパケット保護（SA の確立）を行い、ファイアウォール規則が保護済み通信の通過許可とグループ条件を制御する |
| 2段階の交渉と SA | メインモードで相手認証と鍵交換を行い、クイックモードで方向ごとの実データ保護（完全性・任意の暗号化）の SA を確立する |
| ドメイン ID に基づく隔離 | Kerberos や証明書で認証したコンピューター ID・ユーザー ID を認可条件に使い、ドメイン隔離やサーバー隔離を実現する |

IPsec が提供するのは IP 層での相手認証とパケット保護であり、アプリケーション層の認可は代替せず、既定の暗号セットだけでは通信内容の暗号化までは行われません[[1]](#ch52-ref-1)[[2]](#ch52-ref-2)[[4]](#ch52-ref-4)[[6]](#ch52-ref-6)。

| 保証すること | 保証しないこと |
| --- | --- |
| 条件に一致した IP 通信で、相手ホストの認証、データの出所の認証、パケットの完全性検証、リプレイ防止、および設定に応じた暗号化を行うこと | アプリケーション層の利用者認証、ファイルの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）、端末内マルウェアやサーバー脆弱性の防御を代替すること |
| 保護を必須（Require）にした接続で、合意した認証・暗号条件を満たさない通信を遮断すること | 既定のクイックモード暗号セットだけで通信内容が暗号化されること（セキュリティが強化された Windows ファイアウォール（WFAS）の既定の先頭提案は完全性保護のみで暗号化を含まないため、Windows Server 2025・Windows 11 でも同じ） |
| 複数 GPO の接続セキュリティ規則を合成して端末へ適用できること | 接続セキュリティ規則を適用しただけで通信が許可されること（対応するファイアウォール許可規則が別に必要） |

IPsec と接続セキュリティ規則の仕組みは、次の場面で必要になります。

- 運用：GPO で規則を配ったのに通信が保護されない・遮断された原因を、ActiveStore の実効規則、メインモード／クイックモード SA、ファイアウォール許可規則、経路上の NAT／MTU に分けて切り分ける
- セキュリティ：ドメイン参加端末だけを受け入れるドメイン隔離や、承認グループと暗号化必須を組み合わせたサーバー隔離を設計する
- 移行と保守：旧 IPsec ポリシー（`CN=IP Security` 参照型）が残る環境を特定し、割り当て解除と WFAS 接続セキュリティ規則への移行を安全に進める

<a id="ch52-overview-e2d0fcd" name="ch52-overview-e2d0fcd"></a>

### 1.2 WFP 上で接続セキュリティ規則とファイアウォールを統合するメリット

接続セキュリティ規則とファイアウォール規則を WFP 上で統合した構成は、次の要件を満たします[[1]](#ch52-ref-1)[[2]](#ch52-ref-2)[[3]](#ch52-ref-3)[[4]](#ch52-ref-4)。

- [組織単位](../GLOSSARY.md#term-ou)や役割ごとに分割した複数の GPO から、共通の隔離規則とサーバー固有の規則を端末上で重ね合わせて適用すること
- IP 層の相手認証で得たコンピューター ID やユーザー ID を、そのままホストファイアウォールの受信許可条件へ引き渡すこと
- 毎パケットの認証処理を避けつつ、認証と鍵交換（ユーザーモード）とパケット保護（カーネルモード）を安全に分担すること

旧 Windows Server 2003 世代の IP Security Policies は、`CN=IP Security` コンテナーに置いた単一のポリシーを1つだけ割り当てる方式でした。この方式では複数 GPO の規則を合成できず、GPO バックアップにもポリシー本体が含まれないため、部門別・サーバー別の細かな隔離設計と管理の分離が困難でした[[3]](#ch52-ref-3)[[4]](#ch52-ref-4)。

これに対し現行の Windows では、WFP 上で WFAS の接続セキュリティ規則とファイアウォール規則が統合され、複数 GPO の規則が `ActiveStore` へ合成されます[[1]](#ch52-ref-1)[[4]](#ch52-ref-4)。鍵交換は標準の Internet Key Exchange（IKEv1・IKEv2）に加え、Microsoft 拡張の AuthIP に対応し、ドメイン参加機同士の既定では AuthIP とコンピューター Kerberos 認証を優先します[[4]](#ch52-ref-4)[[9]](#ch52-ref-9)。現行の Windows にも、旧 IP Security Policies のノードと `CN=IP Security` コンテナーは互換性のために残っています。また、Authentication Header（AH）は NAT を越えられず、IKEv2 はコンピューター証明書が必須で第2段階認証を使えません[[3]](#ch52-ref-3)[[4]](#ch52-ref-4)[[6]](#ch52-ref-6)。

接続セキュリティ規則の設計と運用で扱う論点は、次の 6 つです。

| 論点 | 求められること | 主な仕組み |
| --- | --- | --- |
| 複数ストアとプロファイルの合成管理 | ローカル規則と複数 GPO の衝突、プロファイル判定（DomainAuthenticated など）のずれを防ぐ | `PersistentStore`／GPO ストア／`ActiveStore`、`AllowLocalIPsecRules`、`PolicyStoreSource` |
| 相手認証と循環依存の回避 | Kerberos・証明書による認証を成立させつつ、DC への認証・GPO 通信の遮断を防ぐ | IKE／AuthIP／IKEv2、メインモード SA、DC 免除（ブートストラップ例外） |
| 実データ保護と暗号化有無の制御 | 既定の完全性保護のみと暗号化必須を区別し、方向ごとの保護と SA 寿命を管理する | クイックモード SA、ESP（IP プロトコル 50）／AH（51）、セキュリティパラメータインデックス（SPI）、暗号セット |
| 保護の要求／必須と通信許可の整合 | 交渉に失敗したときに平文で通すか遮断するかと、ファイアウォールの許可の2つを合わせて制御する | `Request`／`Require`、`Allow the connection if it is secure`、セキュリティ記述子定義言語（SDDL）条件 |
| 段階的な配布と隔離設計 | 既存業務を止めずに展開し、ドメイン隔離とサーバー隔離の範囲・例外を設計する | Request 段階検証、免除グループ、承認グループによる暗号化必須隔離 |
| 規則撤去後の残存 SA と復旧確認 | GPO 削除後も寿命まで残る既存 SA と新規接続を区別して安全に撤去する | SA 寿命・手動削除、`ActiveStore` 反映確認、旧ポリシー割り当て解除 |

<a id="ch52-overview-86a179f" name="ch52-overview-86a179f"></a>

### 1.3 全体像

IPsec が提供する保護と、代替しない範囲は、[1.1節](#ch52-overview-7c7d36a)の表のとおりです。ここでは、その保護が実際に成立し、通信がアプリケーションに届くまでの道筋と、その途中で止まる場所を[図52-1](#figure-52-ipsec-policy-05)に示します。

<a id="figure-52-ipsec-policy-05" name="figure-52-ipsec-policy-05"></a>

![図52-1 IPsec 通信が成立するまでの道筋と止まる場所](../images/52-ipsec-policy-05.png)

**図52-1**　IPsec 通信が成立するまでの道筋と止まる場所

[図52-1](#figure-52-ipsec-policy-05)では、送信側の端末から受信側のアプリケーションへ至る道筋を「接続セキュリティ規則（ActiveStore）」「メインモード SA の認証・鍵交換（2.3節）」「クイックモード SA と通信経路の NAT／MTU（3.3節）」「受信側のファイアウォール許可規則（2.5節）」の4段階に分けて示しています。障害の切り分けでは、この順に `Get-NetIPsecMainModeSA`、`Get-NetIPsecQuickModeSA`、受信ファイアウォール規則とログを突き合わせます。

<a id="ch52-basics" name="ch52-basics"></a>

## 2. 基本：IPsec と接続セキュリティ規則を成り立たせる仕組み

<a id="ch52-ipsec-protection" name="ch52-ipsec-protection"></a>

### 2.1 IPsec が提供する保護

IPsec は IP 通信の相手認証、データの出所認証、完全性、必要に応じた機密性、リプレイ防止を提供します。相手の認証と鍵の交渉には IKE（Internet Key Exchange）を使い、その結果として、通信ごとの保護の取り決めである SA（Security Association。詳しくは[2.4節](#ch52-security-associations)）ができます。アプリケーションが独自の暗号化を持たなくてもネットワーク層で保護できる一方、アプリケーションのユーザー認証やファイルのアクセス制御を代替するものではありません。[[1]](#ch52-ref-1)

たとえば、ドメイン参加コンピューターからだけ管理サーバーへ通信させる設計では、IP アドレスだけでなく、IPsec が認証したコンピューターの ID を使えます。機密性も要求すれば、許可された端末からの通信を暗号化できます。しかし端末内のマルウェアが正当なユーザーとして要求する処理や、サーバーのアプリケーション脆弱性まで IPsec が防ぐわけではありません。

通信保護は、双方の端末が互換性のある認証方法、鍵交換、暗号提案を持ち、経路上の機器が必要な IPsec 通信を通すときに成立します。条件が欠けると、通信の保護は次のように失敗します。相手を認証できなければ、最初のメインモードの SA ができず、保護は始まりません（[2.3節](#ch52-ike-authentication)）。SA ができても、受信側に許可する規則がなければ、通信はアプリケーションに届きません（[2.5節](#ch52-request-and-require)）。NAT や MTU の問題があると、経路上で失敗します（[3.3節](#ch52-protocol-path-limits)）。したがって、片側の GPO（[第42章 2.2節](42-core-group-policy.md#ch42-gpo-selection)）だけを作成しても、相手の認証、証明書、受信許可、NAT、MTU のどれかが欠ければ成立しません。通信が成立するまでの道筋と失敗しやすい箇所は、[1.3節](#ch52-overview-86a179f)の[図52-1](#figure-52-ipsec-policy-05)のとおりです。

Windows ファイアウォール（WFAS）はホスト上のフィルターで、既定では、要求に対応しない受信を阻止し、送信を許可します。製品名は「Windows ファイアウォール（Windows Firewall）」ですが、管理コンソール `wf.msc` や [GPO エディター](../GLOSSARY.md#term-gpo-editor)では「Windows Defender Firewall with Advanced Security」と表示され、サービス名は `MpsSvc` です。いずれも同じ基盤を指します [[2]](#ch52-ref-2)。IPsec はそのフィルターに認証済みの相手 ID や保護状態を供給できます。接続セキュリティ規則で通信を保護し、ファイアウォール規則でその保護された通信を許可するという分担が基本になります。[[2]](#ch52-ref-2)

IPsec 自体は、Internet Engineering Task Force（IETF）が定めた標準プロトコル群です。鍵交換の IKEv1・IKEv2、パケット保護の Encapsulating Security Payload（ESP）と Authentication Header（AH）、論理モデルの Security Policy Database（SPD）と Security Association Database（SAD）などから構成され、Windows 以外の OS やネットワーク機器でも広く使われています。Active Directory と Windows では、この標準仕様の上に独自の拡張とグループポリシー配布を組み合わせてドメイン隔離やサーバー隔離を実現しています [[1]](#ch52-ref-1)[[4]](#ch52-ref-4)。標準の IPsec と Windows／Active Directory での実装・配布の違いは次のとおりです。

| 観点 | 標準の IPsec（IETF 仕様） | Windows／Active Directory の実装と GPO 配布 |
| --- | --- | --- |
| 鍵交換と認証方式 | IKEv1・IKEv2 を用い、証明書や事前共有鍵などで相手ホストを認証 | 標準の IKEv1・IKEv2 に加え、Microsoft 拡張の **AuthIP** を実装。ドメイン参加機同士の既定（`KeyModule = Default`）では AuthIP＋コンピューター Kerberos 認証が優先され、ユーザー資格情報の第2段階認証にも対応 [[4]](#ch52-ref-4)[[9]](#ch52-ref-9) |
| 方針と状態の管理 | 論理モデルとして SPD（方針集合）と SAD（確立済み SA 集合）を定義 | WFP の各層フィルター（`IKEEXT`・`IPSEC`・`ALE`）と WFAS ポリシーストア（PersistentStore／GPO ストア／ActiveStore）で管理し、SA は `Get-NetIPsecMainModeSA` / `Get-NetIPsecQuickModeSA` で参照 [[1]](#ch52-ref-1)[[4]](#ch52-ref-4) |
| 認可との連携 | IP 層の相手認証とパケット保護までが主役割 | 認証済みの相手コンピューター ID・ユーザー ID を WFAS ファイアウォール規則（`RemoteMachine` / `RemoteUser` の SDDL 条件）へ渡し、承認グループ単位で通信許可を制御 [[1]](#ch52-ref-1)[[4]](#ch52-ref-4) |
| ポリシー配布と統合 | 機器ごとの個別構成やベンダー固有の管理基盤で配布 | 現行は GPO の WFAS 接続セキュリティ規則で複数 GPO・ローカル規則を ActiveStore へ合成配布。旧 IPsec ポリシーは `CN=IP Security` 参照型で単一ポリシーのみ適用 [[1]](#ch52-ref-1)[[3]](#ch52-ref-3) |

さらに詳しく：[3.1 WFP とユーザーモード・カーネルモードの役割](#ch52-filtering-platform)、[3.3節](#ch52-protocol-path-limits)

<a id="ch52-effective-rules" name="ch52-effective-rules"></a>

### 2.2 現行モデル：WFAS の規則とポリシーストア

WFAS では接続セキュリティ規則と、認証セット、メインモード暗号セット、クイックモード暗号セットなどの関連オブジェクトを組み合わせて通信保護を定義します。管理者はローカルまたは GPO のストアに規則を作り、端末では、ローカルの PersistentStore の規則と GPO の規則が合わさって、実効方針である ActiveStore になります（[4.2.2節](#ch52-screen-verify-46-03-b-section)）。[[1]](#ch52-ref-1)

接続セキュリティ規則の `InboundSecurity`・`OutboundSecurity` は、保護を交渉するかどうかを指定する項目です。一方、ファイアウォール受信規則の「Allow the connection if it is secure」（`Get-NetFirewallSecurityFilter` で確認する `Authentication`・`Encryption`・`OverrideBlockRules`）は、保護された通信を許可する条件を指定する別の規則の項目です（実機の UI とコマンドの対応は[4.2.1節](#ch52-screen-verify-46-02-a-section)で確認します）。片方だけでは「保護された通信だけを許可する」状態になりません [[1]](#ch52-ref-1)。

端末で規則が置かれる場所は3つあります。PersistentStore は端末の永続的なローカル方針、GPO ストアはドメインから配る方針、ActiveStore はいまその端末に適用されている実効方針で、稼働状態の確認に使います。ローカルで作った規則が残っていても、ドメイン方針と合わさった後にそのまま有効になるとは限りません。GPO はプロファイルごとに、ローカルで作った接続セキュリティ規則を実効方針に加えるかどうかを決められます（`Set-NetFirewallProfile` の `-AllowLocalIPsecRules`。値は `True`・`False`・`NotConfigured`）[[12]](#ch52-ref-12)[[13]](#ch52-ref-13)。加えない設定なら、PersistentStore の規則は ActiveStore に入りません。規則の識別には `IPsecRuleName` のグローバル一意識別子（GUID）を使い、取得元の GPO 名は `-TracePolicyStore` を付けて `PolicyStoreSource` 列で確認します（[4.2.2節](#ch52-screen-verify-46-03-b-section)の[画面52-11b](#ch52-screen-verify-46-03-c)）[[1]](#ch52-ref-1)。これら3つのストアの関係を[図52-2](#figure-52-ipsec-policy-06)に示します。

<a id="figure-52-ipsec-policy-06" name="figure-52-ipsec-policy-06"></a>

![図52-2 端末の規則を置く3つのストア](../images/52-ipsec-policy-06.png)

**図52-2**　端末の規則を置く3つのストア

[図52-2](#figure-52-ipsec-policy-06)のとおり、DC の GPO ストアにあるドメインの規則は GPO の処理によって端末の ActiveStore へ取り込まれます。これに対し、端末の PersistentStore にあるローカル規則が ActiveStore へ加わるのは、GPO 側でローカル規則の許可が有効な場合だけです。実際に適用されている規則は ActiveStore のものなので、各規則の出所は `PolicyStoreSourceType` の `Local` と `GroupPolicy` で見分けます。

旧 IPsec ポリシーでは、1台のコンピューターで実効になるポリシーは 1つでした [[4]](#ch52-ref-4)。WFAS の接続セキュリティ規則にはこの制約がありません。取得元の異なる規則も同時に実効になり、ActiveStore に並びます [[1]](#ch52-ref-1)（[画面52-11b](#ch52-screen-verify-46-03-c)）。

GPO ストアへ規則を保存する操作と、クライアントの ActiveStore が更新されることは同時ではありません。間には、AD と [SYSVOL](../GLOSSARY.md#term-sysvol)（GPO の設定ファイルを置く共有。[第42章 2.7節](42-core-group-policy.md#ch42-gpo-replication)）の複製、クライアントの GPO 処理、プロファイルの一致、規則の有効化があります。さらに、既に存在する SA は寿命まで使われうるため（既定の暗号セットではメインモード28,800秒、クイックモード3,600秒など。[4.3.1節](#ch52-screen-verify-46-05-b-a-section)・[4.4.1節](#ch52-screen-verify-46-06-c-a-section)）、「規則を変えた瞬間に全通信の暗号方式が切り替わる」とは限りません。

逆に、規則を変えていなくても、GPO の再適用で IPsec の接続が切れることがあります。WFAS の GPO の設定は端末のレジストリに保存され、グループポリシーのバックグラウンド更新は既定で 90分ごと（0〜30分のランダムな遅延つき）に行われます。既定では、GPO が変わったときにだけレジストリへの書き込みが起きます。Windows ファイアウォールはこのレジストリの場所を監視しており、書き込みか削除があると、実際に設定が変わったかどうかにかかわらず、WFP がすべての規則と設定を読み直し、新しいフィルターを適用して古いフィルターを削除します。この処理の間、IPsec の接続は切断されます。`Computer Configuration` > `Administrative Templates` > `System` > `Group Policy` > `Configure registry policy processing` で「Process even if the Group Policy objects haven't changed」を有効にすると、バックグラウンド更新のたびに、適用される GPO の数だけ WFP のフィルターが再適用されます。処理の途中でエラーが起きると設定が不完全になります。起きる問題は 3つです。GPO で許可した通信が遮断されます。GPO ではなくローカルの設定が適用されます。IPsec の接続を確立できなくなります。一時的な回復には、DC に接続できる状態で `gpupdate /force` を実行してください。`Configure registry policy processing` の「Process even if the Group Policy objects haven't changed」は、既定の `Not Configured` のままにするか、構成済みなら `Disabled` にしてください。[[18]](#ch52-ref-18)

さらに詳しく：[3.2 旧モデル：1つの IPsec ポリシーを割り当てる](#ch52-legacy-policy)、[3.4 IPv4/IPv6、複数 NIC、プロファイルの評価](#ch52-interface-profiles)

実機で確かめる：[4.2.1 接続セキュリティ規則 Request Authentication (File Server) の Authentication タブ](#ch52-screen-verify-46-02-a-section)、[4.2.2 GPO の更新前後の ActiveStore と各ポリシーストアの比較](#ch52-screen-verify-46-03-b-section)、[3.4.1 DomainAuthenticated 判定とプロファイル・ローカル規則統合設定の表示](#ch52-observe-domain-profile)

<a id="ch52-ike-authentication" name="ch52-ike-authentication"></a>

### 2.3 IKE、AuthIP、IKEv2 と認証

IKEv1 ではまず相手認証と鍵交換のための保護されたチャネルを確立し、その上で実データを保護する SA の条件を交渉します。Windows の管理・観測用語ではメインモードとクイックモードが用いられます。メインモードの SA が確立しただけでは、対象アプリケーションのデータ用 SA も完成したとは言えません。[[5]](#ch52-ref-5) この2段階の交渉からデータ保護までの流れを[図52-3](#figure-52-ipsec-policy-07)に示します。

<a id="figure-52-ipsec-policy-07" name="figure-52-ipsec-policy-07"></a>

![図52-3 メインモードとクイックモード](../images/52-ipsec-policy-07.png)

**図52-3**　メインモードとクイックモード

[図52-3](#figure-52-ipsec-policy-07)のとおり、クライアントとサーバーの間ではまずメインモードで相手の認証と暗号提案を交換し、双方にメインモード SA を確立します。続いてクイックモードでデータ用 SA の条件を交渉すると、送信と受信の各方向に 1本ずつ、計 2本の SA が作られます。その後はデータ用 SA で保護された ESP パケットがやり取りされ、受信側はヘッダーの Security Parameters Index（SPI）から対応する SA を特定して検証します。

メインモードで決める要素には、コンピューター認証方法、暗号方式、ハッシュ方式、Diffie-Hellman グループなどがあります。互換性のある提案がない場合、相手を認証できない場合、証明書が使えない場合には SA が成立しません。事前共有鍵は小規模の互換用途で使われることがありますが、同じ秘密を多数の端末に置くと、1台から漏れればそれを持つ者は誰でも認証を通れてしまい、変更するには全台を更新する必要があります。証明書やドメイン認証とは、リスクの性質が異なります。

規則側の `KeyModule` を既定の `Default` にしている場合、IKE と AuthIP の両方に対応している Windows 同士では共通の鍵モジュールが交渉され、AuthIP が優先して選ばれます [[9]](#ch52-ref-9)。また既定の認証ではコンピューターの Kerberos（[第31章 2.3節](31-kerberos.md#ch31-as-exchange)）で互いを認証します（`Get-NetIPsecMainModeSA` と `netsh advfirewall monitor show mmsa` の違いは[4.3.1節](#ch52-screen-verify-46-05-b-a-section)と[4.8節](#ch52-ipsec-diagnostics)で確認します）。

AuthIP は IKEv1 を拡張したものです [[4]](#ch52-ref-4)。IKEv1 が使う資格情報はコンピューターのものだけですが、AuthIP はユーザーの資格情報（NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）、Kerberos、証明書）やその組み合わせにも対応し、設定したすべての認証方法を試してから失敗にする再試行の仕組みや、必要に応じて使う追加認証のための匿名認証も扱います。これによりサーバー隔離で「認証されたコンピューターだけでなく、認証されたユーザーも許可グループに属する」といった条件を作れます（[2.7節](#ch52-isolation-design)の第2段階の認証）。[[4]](#ch52-ref-4)

歴史的背景として、AuthIP はかつて NAP（Network Access Protection）の正常性証明書にも対応していましたが、NAP は Windows Server 2012 R2 で非推奨となり、Windows Server 2016 以降および Windows 10 以降では削除されています [[7]](#ch52-ref-7)[[8]](#ch52-ref-8)。

IKEv2 は標準に基づく鍵交換で、Microsoft は可能な場合は IKEv2 を使うよう勧めています [[4]](#ch52-ref-4)。WFAS のエンドツーエンド IPsec では、Windows Server 2012 以降でトランスポートモード、ほかの OS との相互運用、Suite B、AuthIP／IKEv1 との共存、証明書による認証に対応しています [[1]](#ch52-ref-1)[[6]](#ch52-ref-6)。この方式は管理 UI からは選べないため、PowerShell で規則の `-KeyModule IKEv2` を指定して構成します [[1]](#ch52-ref-1)[[6]](#ch52-ref-6)。ただし、WFAS の IKEv2トランスポート規則はコンピューター証明書の認証でしか使えず、第2段階の認証とは組み合わせられません [[1]](#ch52-ref-1)。VPN トンネル用の IKEv2 の EAP 設定をそのままトランスポート規則に当てはめないでください。

証明書認証では、証明書の秘密鍵へ実行主体がアクセスできること、信頼チェーン、有効期限、用途（EKU）、相手方の方針との適合が必要です（証明書の確認は[2.3.1節](#ch52-observe-ipsec-mainmode-cert)、発行と管理は[第57章 2.2節](57-certificate-services.md#ch57-certificate-templates)・[2.4節](57-certificate-services.md#ch57-enrollment-renewal)）。ドメインに参加していないコンピューターの手順では、接続に参加するすべてのコンピューターにルート証明書とコンピューター証明書が必要とされています [[6]](#ch52-ref-6)。

失効の確認は、端末全体の設定 `CertValidationLevel`（`Set-NetFirewallSetting`）で決まります。資料の記述は分かれています。`Set-NetFirewallSetting` の説明は、既定値を `None`（IPsec は失効リスト（[CRL](../GLOSSARY.md#term-crl)）を確認しない）としています [[24]](#ch52-ref-24)。`IKEEXT_CERTIFICATE_AUTHENTICATION2` の説明は、既定で弱い確認が有効（CRL を取得でき、失効が確認できた証明書だけを拒否する）としています [[26]](#ch52-ref-26)。Windows Server 2025 の既定では、`Get-NetFirewallSetting -PolicyStore ActiveStore` の `CertValidationLevel` は `None`（PersistentStore は `NotConfigured`）で、`netsh advfirewall show global` の `StrongCRLCheck` は `0:Disabled` です。cmdlet の説明どおり、失効リストを確認しない設定です。

ドメイン認証では [Domain Name System](../GLOSSARY.md#term-dns)（DNS）、DC 到達性、Kerberos、時刻、コンピューターアカウントが前提になります。ここには循環依存の落とし穴があります。IPsec の認証には Kerberos のチケットが要り、チケットを得るには DC と通信します。その DC との通信まで IPsec を必須にすると、認証に必要な通信が認証の成立するまで通らず、どちらも始められません。そのため、認証と GPO 取得に必要な通信は、IPsec を必須にする対象から外す必要があります。外す範囲は無制限に広げず、検証します。この循環依存の仕組みと断ち切り方を[図52-4](#figure-52-ipsec-policy-08)に示します。

<a id="figure-52-ipsec-policy-08" name="figure-52-ipsec-policy-08"></a>

![図52-4 DC との通信を必須にしたときの循環依存](../images/52-ipsec-policy-08.png)

**図52-4**　DC との通信を必須にしたときの循環依存

[図52-4](#figure-52-ipsec-policy-08)から分かるとおり、IPsec の認証には Kerberos チケットが必要であり、チケットを取得するには DC との通信が欠かせません。ここで DC との通信にも IPsec を必須にしてしまうと、認証が成立するまで通信が通らず、結果として認証も成立しない循環依存に陥ります（GPO の取得にも同じ依存があります）。この循環を断つには、DNS、Kerberos、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）、SYSVOL を読む Server Message Block（SMB）など、認証と GPO 取得に必要な通信を、IPsec を必須にする対象から外します。

さらに詳しく：[3.1 WFP とユーザーモード・カーネルモードの役割](#ch52-filtering-platform)、[3.5 設定値・既定値・上限の一覧](#ch52-values)

<a id="ch52-observe-ipsec-mainmode-cert" name="ch52-observe-ipsec-mainmode-cert"></a>

#### 2.3.1 メインモード暗号セットとコンピューター証明書の EKU の表示

グローバル既定のメインモード暗号セット（グローバル一意識別子（GUID） `{E5A5D32A-4BCE-4e4d-B07F-4AB1BA7E5FE1}`）のカスタマイズ有無と、IKEv2 や証明書認証で用いる `Cert:\LocalMachine\My` ストアのコンピューター証明書の拡張キー使用法（EKU）は、次のコマンドで表示できます。

```powershell
Get-NetIPsecMainModeCryptoSet -Name '{E5A5D32A-4BCE-4e4d-B07F-4AB1BA7E5FE1}' -ErrorAction SilentlyContinue |
    Select-Object DisplayName,MaxMinutes | Format-List
Get-ChildItem Cert:\LocalMachine\My | Select-Object -First 4 Subject,EnhancedKeyUsageList | Format-Table -AutoSize
```

<a id="ch52-screen-verify-46-14" name="ch52-screen-verify-46-14"></a>

![画面52-1 Get-NetIPsecMainModeCryptoSet と LocalMachine\My 証明書の EnhancedKeyUsageList](../images/captures/VERIFY-52-14.png)

**画面52-1**　Get-NetIPsecMainModeCryptoSet と LocalMachine\My 証明書の EnhancedKeyUsageList

[画面52-1](#ch52-screen-verify-46-14)の `Get-NetIPsecMainModeCryptoSet` 出力では、既定のメインモード暗号セット（`{E5A5D32A-4BCE-4e4d-B07F-4AB1BA7E5FE1}`）に対する明示的な上書き定義がストアに作られていないため出力が空になっています（未カスタマイズ時の組み込み提案は[4.8節](#ch52-ipsec-diagnostics)の `netsh advfirewall monitor show consec rule name=all` の `MainModeSecMethods` で確認できます）。続く `Get-ChildItem Cert:\LocalMachine\My` の結果では、ホスト FQDN をサブジェクトに持つコンピューター証明書が存在し、`EnhancedKeyUsageList` に `Client Authentication (1.3.6.1.5.5.7.3.2)` と `Server Authentication (1.3.6.1.5.5.7.3.1)` が含まれています。WFAS の IKEv2 トランスポート規則や証明書認証を構成する際は、このようにローカルコンピューターの個人ストアに有効な証明書と秘密鍵があることを確かめます [[6]](#ch52-ref-6)。あわせて、相手側の認証条件が求める EKU と信頼チェーンに合うかも確かめます。

| 認証方式・証明書の条件 | メインモード交渉の結果 | 確認できる結果・エラー |
| --- | --- | --- |
| 既定（Kerberos コンピューター認証、`KeyModule = Default`） | ドメイン参加機同士で `AuthIP` が選ばれ、コンピューター証明書なしでも成立 | `Get-NetIPsecMainModeSA` に `KeyModule : AuthIP` が出る |
| 証明書認証／`KeyModule = IKEv2` かつ有効なコンピューター証明書あり（オン） | 証明書で相手を認証してメインモード SA が成立 | `KeyModule : IKEv2`（または `AuthIP`）の SA が生成され、通信が成功する |
| 証明書認証／`KeyModule = IKEv2` で有効なコンピューター証明書が使えない（オフ） | メインモード交渉が失敗し、`Require` 規則では通信が遮断される | 証明書の問題の例として `wfpdiag.xml` に `ERROR_IPSEC_IKE_NO_CERT` が出る [[6]](#ch52-ref-6)。Security ログにはメインモード交渉失敗のイベント `4652` または `4653` が記録される [[16]](#ch52-ref-16)[[17]](#ch52-ref-17) |

認証方式の違いを試すときは、試験用接続セキュリティ規則の `-Phase1AuthSet` や `-KeyModule IKEv2` を切り替えて SA の成否とイベント `4650`・`4651`（成立時）および `4652`・`4653`（失敗時）を比べ、終了後に試験規則と SA を削除します。

<a id="ch52-observe-ipsec-mainmode-sa-count" name="ch52-observe-ipsec-mainmode-sa-count"></a>

#### 2.3.2 DC 上のメインモード SA 件数の表示

DC 上で現在確立されているメインモード SA の一覧と件数は、次のコマンドで表示できます（SA の詳しい確認手順は[4.8節](#ch52-ipsec-diagnostics)）。

```powershell
Get-NetIPsecMainModeSA -ErrorAction SilentlyContinue | Select-Object -First 6 LocalEndpoint,RemoteEndpoint | Format-Table -AutoSize
'Active MainMode SAs: ' + @(Get-NetIPsecMainModeSA -ErrorAction SilentlyContinue).Count
```

<a id="ch52-screen-verify-46-17" name="ch52-screen-verify-46-17"></a>

![画面52-2 DC における Get-NetIPsecMainModeSA 確認結果](../images/captures/VERIFY-52-17.png)

**画面52-2**　DC における Get-NetIPsecMainModeSA 確認結果

[画面52-2](#ch52-screen-verify-46-17)では `Active MainMode SAs: 0` となっています。この DC には接続セキュリティ規則がなく、IPsec で保護する通信がないため、SA は作られていません。免除した通信にも SA は作られません（循環依存は[図52-4](#figure-52-ipsec-policy-08)）。保護の対象にした通信で `0` 件のままなら、`ActiveStore` の規則の有無と、通信を起こした時刻を突き合わせます。

| DC への IPsec 適用設計 | DC 上のメインモード SA | クライアントからの認証・GPO 取得 |
| --- | --- | --- |
| DC 向け通信を免除する | 免除した通信では作られない（[画面52-2](#ch52-screen-verify-46-17)は規則のない DC の例） | 免除した通信は IPsec を必須にされないので、Kerberos・DNS・LDAP・SMB（SYSVOL）の取得を妨げない |
| DC 向け通信まで `Require` の対象に含める（誤設定） | Kerberos チケット取得前に遮断されるため成立しない | 循環依存に陥り、GPO 更新やドメイン認証自体が失敗する |

実機で確かめる：[4.3.1 クライアントとサーバーのメインモード SA](#ch52-screen-verify-46-05-b-a-section)

<a id="ch52-security-associations" name="ch52-security-associations"></a>

### 2.4 SA と実データの保護

クイックモード SA は実データを保護する取り決めであり、受信（`Inbound`）と送信（`Outbound`）の各方向に1本ずつ（計2本）作られます。片方の送信 SA と相手側の受信 SA は同じ SPI を共有し、受信側はパケットの ESP ヘッダーにある SPI を使って対応する SA を選びます（実機の SA 出力は[4.4.1節](#ch52-screen-verify-46-06-c-a-section)で確認します）。方向ごとの SA と SPI、ESP パケットの対応関係を[図52-5](#figure-52-ipsec-policy-09)に示します。

<a id="figure-52-ipsec-policy-09" name="figure-52-ipsec-policy-09"></a>

![図52-5 方向ごとの SA と SPI、ESP パケット](../images/52-ipsec-policy-09.png)

**図52-5**　方向ごとの SA と SPI、ESP パケット

[図52-5](#figure-52-ipsec-policy-09)にまとめたように、クライアントとサーバーの間では送信と受信の方向ごとに別のクイックモード SA が作られ、片方の送信 SA と相手側の受信 SA が同じ SPI を共有します。各 SA には既定の暗号セットに応じた寿命が設定されます。ESP で保護されたパケットが届くと、受信側は ESP ヘッダーに記された SPI を手がかりに対応する SA を選び出して処理します。

クイックモード SA で `FirstTransformType` が `EspAuth`、`FirstCipherAlgorithm` が `None` となっている場合、その SA は完全性だけを保護し暗号化を行わない ESP（Encapsulating Security Payload。データの認証と、必要に応じて暗号化も行う IPsec の保護プロトコル）です。接続セキュリティ規則もファイアウォール規則も暗号化を必須としておらず、WFAS 既定のクイックモード暗号セットの先頭提案が `ESP:SHA1-None` であるため（[4.8節](#ch52-ipsec-diagnostics)）、そのまま交渉すると `ESP:SHA1-None` の SA が成立します。ESP を使うことと暗号化することは別であり、暗号化の有無は `FirstCipherAlgorithm`（または WFAS Monitoring の `ESP Encryption` 列。[画面52-23d](#ch52-screen-verify-46-09-e)）で確認します。

ESP はデータの認証と、選択した方式による暗号化を提供し、NAT traversal（NAT-T。UDP 4500 に包む）を使えば NAT を越えられます。AH は認証だけで暗号化を提供せず、NAT を越えられません [[4]](#ch52-ref-4)。ESP を使っていても暗号化が必須になっているとは限らないため、実際の暗号提案と SA の中身を確かめてください。

トランスポートモードでは基本的に通信する端末間のデータを保護します。トンネルモードでは元の IP パケットを別の IP パケット内に包み、トンネル終端間を保護します。トンネルモードでは、内側の通信主体、外側のトンネル終端、認証された相手、ルーティングを、それぞれ別に設定します。単なるポート許可ではトンネル経路は完成せず、規則にトンネルの終端のアドレス（`-LocalTunnelEndpoint`、`-RemoteTunnelEndpoint`）と内側のアドレス範囲を書く必要があります [[1]](#ch52-ref-1)。

リプレイ防止は SA に対応するシーケンスの状態を使って古いパケットの再送攻撃を識別します。[画面52-19b](#ch52-screen-verify-46-07-b)の ESP パケットにも、`ESP Sequence: 1` というシーケンス番号が入っています。通常の TCP の再送とセキュリティ上のリプレイ防止は別の層です。

SA には時間・転送量・アイドルの寿命があり、必要に応じて再交渉します。既定の暗号セットではメインモードが28,800秒（8時間）、クイックモードが3,600秒（60分）・100,000 KB、アイドルが300秒です（[4.3.1節](#ch52-screen-verify-46-05-b-a-section)、[4.4.1節](#ch52-screen-verify-46-06-c-a-section)）。短い寿命は鍵更新を頻繁にし、長い寿命は交渉の負荷を抑えますが、方針変更の反映や鍵の利用期間との兼ね合いがあるため、対象の規則と暗号セットの実際の値を SA で確認します。

既定の暗号提案の一覧には Diffie-Hellman（DH）グループ 2、3DES、SHA-1、`AH:SHA1` といった古い方式も含まれています（4.8節）。AES-256 や SHA-256 などの強い方式に限定するには、提案と暗号セットを作成して（`New-NetIPsecQuickModeCryptoProposal`、`New-NetIPsecQuickModeCryptoSet`）規則の `-QuickModeCryptoSet` で参照するか、「Customize IPsec Defaults」で既定を変えます [[1]](#ch52-ref-1)（実例は[4.6.1節](#ch52-screen-verify-46-10-a-section)）。

さらに詳しく：[3.3節](#ch52-protocol-path-limits)、[3.5 設定値・既定値・上限の一覧](#ch52-values)

実機で確かめる：[4.4.1 クライアントとサーバーのクイックモード SA](#ch52-screen-verify-46-06-c-a-section)

<a id="ch52-request-and-require" name="ch52-request-and-require"></a>

### 2.5 通信の順序と保護を必須にするか要求するかの違い

送信するアプリケーションがデータを生成すると、実効方針によりそのフローが保護対象か判定されます。必要な SA がなければ鍵交換を行い、双方の提案と認証を確認します。このとき、SA ができるまでの最初のパケットの扱いは、保護の要求の強さで変わります。保護を必須（Require）にする構成では、対象の平文は IKE または AuthIP の交渉が成功するまで捨てられ、失敗するとその相手との通信はつながらないままになります [[9]](#ch52-ref-9)。保護を要求（Request）する構成では、平文を送りながら同時に交渉を始め、成功すれば接続を IPsec の保護に切り替え、失敗すれば平文のまま通信を続けます。いったん保護された接続は平文に戻りません [[10]](#ch52-ref-10)[[11]](#ch52-ref-11)。交渉が成功すればデータ用 SA でパケットを保護し、相手側は対応する SA で検証・復号して、ファイアウォールのアプリケーション許可と ID 条件へ渡します。接続セキュリティ規則とファイアウォール規則の評価順序を[図52-6](#figure-52-ipsec-policy-02)に示します。

<a id="figure-52-ipsec-policy-02" name="figure-52-ipsec-policy-02"></a>

![図52-6 通信保護とアプリケーション許可](../images/52-ipsec-policy-02.png)

**図52-6**　通信保護とアプリケーション許可

[図52-6](#figure-52-ipsec-policy-02)が表すように、通信が成立するには接続セキュリティ規則の判定とファイアウォール規則の判定の両方を通る必要があります。保護を必須にしている構成では認証などに失敗した時点で通信が止まり、認証が成立していてもプログラムやポートのファイアウォール許可が足りなければアプリケーションは通信できません。また、ファイアウォールで許可された後のアプリケーション自身の利用者認証はさらに別段階です（Request 構成で最初の TCP 接続が平文で進みながら並行して AuthIP 交渉が完了し、次の接続から ESP に切り替わるパケット列は[4.5.1節](#ch52-screen-verify-46-07-a-section)の[画面52-19a](#ch52-screen-verify-46-07-a)で確認します）。

WFP の公開仕様では、受信・送信の要求度の組み合わせに応じて次の3つのトランスポートモード シナリオが定義されており、[4.5.2節](#ch52-screen-verify-46-08-b-section)の実機結果とも一致します。

1. **受信・送信とも Request（WFP の Negotiation Discovery Transport Mode in Boundary Mode、`IPSEC_POLICY_FLAG_ND_BOUNDARY` に相当）**：交渉に失敗した場合は受信・送信とも平文へフォールバックでき、IPsec 対応機と非対応機の両方からアクセスされる境界サーバーや段階導入の初期確認に使います [[11]](#ch52-ref-11)。
2. **受信 Require・送信 Request（WFP の Negotiation Discovery Transport Mode、`IPSEC_POLICY_FLAG_ND_SECURE` に相当）**：送信時は平文へのフォールバックを許してドメイン外の相手や未展開機へ発信できる一方、着信は認証・保護が成立しない平文を拒否します。ドメイン隔離の標準構成がこの組み合わせです [[1]](#ch52-ref-1)[[10]](#ch52-ref-10)。
3. **受信・送信とも Require（WFP の Transport Mode に相当）**：交渉が成功するまで平文を破棄し、相手が交渉に応じなければタイムアウトして接続自体が失敗します [[9]](#ch52-ref-9)。

段階移行で Request を使っている間は、通信が保護・暗号化されているとは限りません。Request は交渉失敗時の平文通過を許し、既定の暗号セットでは暗号化も行わないためです（[4.4.1節](#ch52-screen-verify-46-06-c-a-section)）。保護が実際に適用されているかは、Request で接続できたことではなく SA の成立（[4.5.2節](#ch52-screen-verify-46-08-b-section)の[画面52-20a](#ch52-screen-verify-46-08-b)〜[画面52-20c](#ch52-screen-verify-46-08-e)）で確かめます。保護を要求する場合と必須にする場合の挙動の違いを[図52-7](#figure-52-ipsec-policy-10)で比較します。

<a id="figure-52-ipsec-policy-10" name="figure-52-ipsec-policy-10"></a>

![図52-7 保護を要求する場合と必須にする場合](../images/52-ipsec-policy-10.png)

**図52-7**　保護を要求する場合と必須にする場合

[図52-7](#figure-52-ipsec-policy-10)のとおり、保護を要求する構成（Request）と必須にする構成（Require）では、最初のパケットと交渉の成否に応じた扱いが大きく分かれます。要求する構成では交渉に失敗しても平文のまま通信が続きますが、必須にする構成では交渉が成功するまで平文が捨てられ、失敗するとその相手とはつながりません。相手側に規則がない場合も、要求なら平文で通信が成立する一方、必須なら平文のパケットが破棄されるため、接続元は応答のないまま待ち、タイムアウトして失敗します（[4.5.2節](#ch52-screen-verify-46-08-b-section)の例では、TCP 445 と Ping の両方が失敗するまでに約34秒）。

サーバー隔離では、接続セキュリティ規則と、「Allow the connection if it is secure」のファイアウォール規則を整合させます。この受信規則は、通信が IPsec で認証と完全性の保護を受けていることを求め、暗号化は必要に応じて追加できます（[画面52-10d](#ch52-screen-verify-46-02-d)）。サーバー隔離は、認証を強制する IPsec 規則の上に、許可する利用者・コンピューターを限るファイアウォール規則を重ねる形で作ります。[[1]](#ch52-ref-1)

Authenticated bypass は、特定の認証済み管理端末やユーザーへ、通常の遮断規則を超えるアクセスを与えます。ポート単位の例外を作らずに、スキャンのサーバーなどから監視・更新するときに使います。設定は、ファイアウォール規則の「Override block rules」（[画面52-10d](#ch52-screen-verify-46-02-d)）で、PowerShell では `-OverrideBlockRules $true` に、許可する `-RemoteMachine` と `-RemoteUser` を組み合わせます [[1]](#ch52-ref-1)。全ポートでブロックを越えるため、対象のグループの機械が侵害されるとブロックで守っていたサービスにも到達できてしまいます。対象 ID と用途を厳格に限定し、広いグループへ全ポートの迂回を与えません。

さらに詳しく：[3.1 WFP とユーザーモード・カーネルモードの役割](#ch52-filtering-platform)、[3.3節](#ch52-protocol-path-limits)

実機で確かめる：[4.5.1 鍵交換と ESP のパケットの一覧（tshark）](#ch52-screen-verify-46-07-a-section)、[4.5.2 相手に規則がないときの Request と Require の比較](#ch52-screen-verify-46-08-b-section)

<a id="ch52-staged-rollout" name="ch52-staged-rollout"></a>

### 2.6 段階的な配布と運用

検証では、相手の OS と認証方法を代表的にそろえ、閉域、NAT 越し、無線、VPN、IPv4/IPv6 の各環境を試します。サーバーごとにネットワークプロファイルが異なる場合も試します。ネットワークプロファイルは、ドメイン参加の状態だけでは決まりません。実際のネットワーク分類を確かめます。Domain のネットワークの種類は、ドメインのメンバーが、いずれかの接続を通じてそのドメインの DC に認証できたときに検出され、管理者が手で割り当てることはできません [[14]](#ch52-ref-14)。DNS や DC への経路がない場所では、ドメイン参加のコンピューターでも Domain になりません。[[2]](#ch52-ref-2)

接続セキュリティ規則には、[App Control](../GLOSSARY.md#term-app-control) の監査モードのような「記録するだけ」の切り替えはありません。そのため、第一段階では Request（交渉に失敗しても平文に戻れる [[11]](#ch52-ref-11)）で始め、SA で実際に交渉できる相手を確かめてから、第二段階で限定的な Require へ進めます。代表的なドメイン隔離の構成は、コンピューターの Kerberos 認証を用い、受信 Require・送信 Request の規則を Domain プロファイルへ配置する形です [[1]](#ch52-ref-1)。規則の要求度、監査ログ、SA 観測を使って段階展開します。

GPO 編集の権限、規則の保存先、関連認証セットと暗号セットをバージョン管理します。規則だけを別ストアへコピーして関連オブジェクトを落とすと、参照する認証・暗号方針が成立しないことがあります。そのため、規則を別のストアへコピーするときは、関連するオブジェクトも合わせてコピーしてください（たとえば `Copy-NetIPsecRule` と `Copy-NetIPsecPhase1AuthSet`）。ファイアウォールのフィルターはコピー不要です。[[1]](#ch52-ref-1)

GPO をローカルのセッションへ読み込み（`Open-NetGPO`）、変更後まとめて保存する（`Save-NetGPO`）方式は、忙しい DC への負担を減らせます。ただし、GPO 全体を読み込んで保存するので、その間に他の管理者や別の窓で行った変更は上書きされます [[1]](#ch52-ref-1)。これは実効規則の確認とは別の、管理操作の整合性の問題です。変更を記録し、バックアップを取り、だれが編集するかを決めておいてください。

Windows Defender Firewall サービス（MpsSvc）は常時稼働させたまま運用します。ファイアウォール自体を無効にすると接続セキュリティ規則も機能しなくなるため、既定では有効のまま保ちます。やむを得ずファイアウォールを無効にする必要がある場合でも、サービスは止めずにプロファイル単位で無効にします（サービスの停止はサポートされておらず、スタートメニューの動作不良やアプリの導入・更新の失敗などを引き起こし得ます）。障害の切り分けでもサービスを止めるのではなく、対象規則、プロファイル、実効フィルターを確認して原因を特定します。[[1]](#ch52-ref-1)

さらに詳しく：[3.4 IPv4/IPv6、複数 NIC、プロファイルの評価](#ch52-interface-profiles)、[3.5 設定値・既定値・上限の一覧](#ch52-values)

実機で確かめる：[3.4.1 DomainAuthenticated 判定とプロファイル・ローカル規則統合設定の表示](#ch52-observe-domain-profile)

<a id="ch52-isolation-design" name="ch52-isolation-design"></a>

### 2.7 ドメイン隔離とサーバー隔離の例

ドメイン隔離では、社内端末の受信を認証必須、送信を認証要求にします。対象端末へ接続セキュリティ規則を配り、双方がドメイン資格情報で認証できれば、その通信は対応する SA で保護されます。受信 Require・送信 Request を組み合わせたこの形が、ドメイン隔離の基本構成です [[1]](#ch52-ref-1)。

ドメイン外機器が同じ IP ネットワークへ入っても、相手が認証を必要とするなら通信条件を満たせません。ただし、次の通信は認証なしで通り得ます。

- [2.3節](#ch52-ike-authentication)で述べたブートストラップの通信
- Request としている相手との通信
- 規則の対象外のアドレスやプロファイルの通信

このため、規則名が「ドメイン隔離」であっても、上の例外に当たる通信は認証なしで通過します。設計・監査の際は、免除リストや `Request` 規則、対象外プロファイルの範囲が必要最小限になっているかを確かめてください。

さらに機密サーバーだけを限定グループの端末・ユーザーへ許すサーバー隔離では、認証された相手 ID をファイアウォール側の承認に用います。グループは、SDDL（セキュリティ記述子を文字列で表す形式。[第38章 2.2節](38-security-descriptors-acls.md#ch38-descriptor-fields)）の `D:(A;;CC;;;<SID>)` の形で、`-RemoteUser` や `-RemoteMachine` に指定します。`Set-NetFirewallSetting -RemoteMachineTransportAuthorizationList` で、トランスポートモードの通信を許すコンピューターのグループを、全体に設定することもできます。認証に成功したドメインメンバーであっても、承認されたグループへ属さなければ対象サービスを使えません。これは相手が名乗った IP アドレスではなく、認証後の ID を検査する違いです。[[1]](#ch52-ref-1)[[4]](#ch52-ref-4) ドメイン隔離とサーバー隔離が守る範囲の違いを[図52-8](#figure-52-ipsec-policy-11)に示します。

<a id="figure-52-ipsec-policy-11" name="figure-52-ipsec-policy-11"></a>

![図52-8 ドメイン隔離とサーバー隔離の範囲](../images/52-ipsec-policy-11.png)

**図52-8**　ドメイン隔離とサーバー隔離の範囲

[図52-8](#figure-52-ipsec-policy-11)のように、外側の境界となるドメイン隔離では受信で認証必須・送信で認証要求を設定するため、例外に当たる通信を除き、ドメイン外の機器は認証条件を満たせません。さらに内側の境界となるサーバー隔離では、認証された相手の ID に基づいて許可グループによる承認を行います。そのため、ドメイン認証に成功したメンバー端末であっても、許可グループに属さなければ機密サーバーへ接続できません。

ユーザー ID を要求する構成でも、コンピューター認証しか確立していない通信は、ユーザー認証済みになりません。AuthIP は IKEv1 と違ってユーザーの資格情報も使えます [[4]](#ch52-ref-4)。ドメイン隔離の第2段階の認証には、利用者の Kerberos、NTLM、匿名などを設定できます [[1]](#ch52-ref-1)。ただし、既定の接続セキュリティ規則では第2段階の認証が `No authentication`（`Auth2: None`。[画面52-23c](#ch52-screen-verify-46-09-d)）になるため、ユーザーは認証されません。ユーザーの条件を使う場合は、AuthIP の追加認証、相手の資格情報、ソケットの作成主体、ファイアウォールの RemoteUser 条件などを揃える必要があります。サービスとして動く通信と対話ユーザーの通信は、同じ端末上でも違う認証主体になります。

暗号化を必須にするなら、接続セキュリティの暗号提案と、ファイアウォールの暗号要求を整合させます。整合しない場合の例として、暗号化を必須にしたファイアウォール規則では、IPsec が暗号化の条件まで満たして承認できなければ、アプリケーションの通信は何も許可されません [[1]](#ch52-ref-1)。SA があっても、暗号化の条件を満たさなければ遮断されます。逆に、ファイアウォール規則が暗号化を求めていなければ（`Encryption: NotRequired`）、暗号化のない ESP の SA（[画面52-15](#ch52-screen-verify-46-06-c-a)）でも、認証済みの通信として許可されます。「保護なし」で通るのではなく、「暗号化なし」で通るのです。SA の実際の方式を検証します。

さらに詳しく：[3.4 IPv4/IPv6、複数 NIC、プロファイルの評価](#ch52-interface-profiles)、[第38章「セキュリティ記述子と ACL の仕組み」](38-security-descriptors-acls.md#ch38-descriptor-fields)

実機で確かめる：[4.6.1 暗号セットと暗号化を必須にした受信規則（サーバー）](#ch52-screen-verify-46-10-a-section)

<a id="ch52-rule-withdrawal" name="ch52-rule-withdrawal"></a>

### 2.8 規則の撤去と復旧の確認方法

規則を配った後には、止める、外す、元に戻すという操作も必要になります。これらの操作は、規則の定義、実効の規則、活動中の SA に別々に影響します。

接続セキュリティ規則を無効化すること、規則を削除すること、GPO の対象から外すこと、活動 SA を削除することは異なる操作で、結果も異なります。無効化は規則を残したまま適用を止め、削除は規則の定義を消します（ファイアウォール規則の `Disable-NetFirewallRule` と `Remove-NetFirewallRule` の関係と同じ考え方です [[1]](#ch52-ref-1)）。GPO の対象から外すと、次の GPO 更新で、その規則が ActiveStore から消えます。SA の削除は活動通信を中断し、再交渉が必要になります。規則を変更しても、既存通信に利用される SA は寿命まで使われうるので、SA の状態と寿命を確認する必要があります。

GPO のストアを対象に `netsh advfirewall reset` を実行すると、その GPO のすべての設定が `notconfigured` に戻り、接続セキュリティ規則とファイアウォール規則がすべて削除されます [[25]](#ch52-ref-25)。一部の規則だけを撤去するときは、規則を名前で指定して削除します。

ローカルの規則を消しても GPO に同じ管理方針が残っていれば、次の適用で元へ戻り得ます。また、旧 IPsec ポリシーでは、GPO を削除しても、ポリシー本体は `CN=IP Security` に残り、端末には参照やキャッシュが残ることがあります（[3.2節](#ch52-legacy-policy) [[3]](#ch52-ref-3)）。撤去するときは、現行の接続セキュリティ規則と旧ポリシーの割り当てのどちらを外すのかを決めて、それぞれの手順で行います。

復旧の受入れ条件は、望む規則が実効で、必要な認証と暗号提案が一致し、両方向の SA が期待どおりで、許可されたアプリケーションだけが通り、許可されない相手が拒否されることです。成功する通信だけでは Request による平文フォールバックや広い例外を見落とします。[4.5.2節](#ch52-screen-verify-46-08-b-section)（[画面52-20a](#ch52-screen-verify-46-08-b)〜[画面52-20c](#ch52-screen-verify-46-08-e)）では、相手に規則がない状態で Request なら通信が成立し、Require にすると失敗します。この2つの結果を合わせて確認して初めて、保護が適用されていることがわかります。拒否されるべき通信の試験も、本番とは分けた試験用の環境で行います。

WFP の公開 API には、SA を直接指定して鍵モジュールの交渉方針を迂回する仕組みも用意されています。しかし、その API の存在は通常のドメイン管理で鍵を手動共有してよいという推奨ではありません。管理者が WFAS と NetSecurity の規則を使う方法と、アプリケーション開発者が WFP で独自のフィルター・SA を管理する方法とでは、管理責任が別です。[[4]](#ch52-ref-4)

同じ端末に第三者の WFP フィルターがある場合、WFAS の許可規則に一致したことだけで必ずアプリケーションまで通信が届くとは限りません。ネットワーク保護製品や独自ドライバーが別の層で判断することがあります。原因を調べる時は、Windows の規則を全面無効化するより、実効フィルターとプロバイダー、失敗した段階を確認します。

証拠には相手の実アドレス、ローカルアドレス、プロファイル、規則識別、取得元、SA の相手 ID と暗号方式、失敗の時刻を含め、通信方向と調査時刻を付けて保存します。方向を残すのは、SA が方向ごとにあり、規則も受信と送信で要求が違うため、ある方向の結果が逆の方向にも当てはまるとは限らないからです。管理画面の規則表示名だけでは同名の別ストアや片方向だけの不一致を区別できません。論理方針と活動状態を結ぶ識別を残すことが、再発時の比較に必要になります。

認証された相手 ID を使う規則では、グループ所属の変更が既存の認証状態へいつ反映されるかも確認します。AD のグループを編集しても、活動中の全 SA と既存通信の承認が瞬時に変わるとは限りません。資格情報、トークン、SA の再作成と、規則の実効適用には異なる時点があり、既存の SA は寿命（クイックモードなら3600秒など）まで使われ得ます。

このため、変更の試験は新しい通信と既存の通信を分けて実施します。新規接続が拒否されても、既に許可されていた長時間接続が同じ瞬間に切断されるとは限らないため、実際の SA とアプリケーション接続の両方を観測してください。

さらに詳しく：[3.2 旧モデル：1つの IPsec ポリシーを割り当てる](#ch52-legacy-policy)、[3.1 WFP とユーザーモード・カーネルモードの役割](#ch52-filtering-platform)

実機で確かめる：[4.8 実効規則、SA、通信の許可を順に確認する](#ch52-ipsec-diagnostics)

<a id="ch52-observations" name="ch52-observations"></a>

### 2.9 状態の確認に使う値とコマンド

IPsec と接続セキュリティ規則の適用状態や交渉の成否を切り分ける際は、実効ポリシーストア、メインモード SA、クイックモード SA、WFP フィルターを順に確認します。主な値と確認手段は次のとおりです。

| 値・状態 | 意味 | 確認方法・コマンド | 関連する節 |
| --- | --- | --- | --- |
| 実効規則の `Profile`・対象アドレス・取得元 | どのプロファイルと相手を対象とする規則がどのストアから有効になっているか | `Get-NetIPsecRule -PolicyStore ActiveStore -TracePolicyStore`、WFAS > Monitoring > Connection Security Rules（[画面52-23b](#ch52-screen-verify-46-09-c)） | [2.2節](#ch52-effective-rules)、[4.8.1節](#ch52-ipsec-diagnostics-rules) |
| Main Mode SA | 相手との認証・鍵交換の状態（通信がない間は一覧が空の場合がある） | `Get-NetIPsecMainModeSA`、`netsh advfirewall monitor show mmsa`（[画面52-23c](#ch52-screen-verify-46-09-d)） | [2.3節](#ch52-ike-authentication)、[4.8.2節](#ch52-ipsec-diagnostics-sa) |
| Quick Mode SA の ESP Integrity と ESP Encryption | 実データの完全性保護と暗号化のうち、どちらが成立したかを区別する | `Get-NetIPsecQuickModeSA`、`netsh advfirewall monitor show qmsa`（[画面52-23d](#ch52-screen-verify-46-09-e)） | [2.4節](#ch52-security-associations)、[4.8.2節](#ch52-ipsec-diagnostics-sa) |
| ネットワークプロファイルとローカル規則統合 | `DomainAuthenticated` 判定の有無と `AllowLocalIPsecRules` の有効状態 | `Get-NetConnectionProfile`、`Get-NetFirewallProfile -PolicyStore ActiveStore` | [3.4.1節](#ch52-observe-domain-profile) |
| 旧 IPsec ポリシーの割り当て | GPO で旧 IPsec ポリシーが割り当てられているか。割り当てのない Windows 11 Enterprise（ビルド 26300）では `No currently assigned Policy` と表示され、`HKLM\Software\Policies\Microsoft\Windows\IPSec` の下には `Policy\Local` キーだけがある | `netsh ipsec static show gpoassignedpolicy`、`reg query HKLM\Software\Policies\Microsoft\Windows\IPSec /s`、`Get-Service PolicyAgent` | [3.2節](#ch52-legacy-policy) |
| WFP フィルター層と IPsec 監査イベント | `IKEEXT`・`IPSEC`・`ALE` 層の展開件数と Security ログ（`4650`〜`4654`・`5451`・`5156`／`5157`） | `netsh wfp show filters`、`netsh wfp capture`、イベントビューアーの Security ログ | [3.1.1節](#ch52-screen-verify-46-04-a-section)、[4.8.3節](#ch52-ipsec-diagnostics-audit) |

<a id="ch52-details" name="ch52-details"></a>

## 3. 詳細：IPsec と接続セキュリティ規則を支える内部の構造と動作

<a id="ch52-filtering-platform" name="ch52-filtering-platform"></a>

### 3.1 WFP とユーザーモード・カーネルモードの役割

前提：[2.2 現行モデル：WFAS の規則とポリシーストア](#ch52-effective-rules)、[2.4 SA と実データの保護](#ch52-security-associations)

Windows Filtering Platform（WFP）は WFAS の基盤であり、ネットワーク層と Application Layer Enforcement（ALE）の各層でフィルターと呼び出しを扱います。各層は役割が分かれており、IKEEXT 層がメインモード認証と暗号提案を、IPSEC 層がクイックモードなどの保護提案を、トランスポート層が保護すべきフローの選択を、ALE 受信・接続層が相手 ID やアプリケーションの承認を処理します [[4]](#ch52-ref-4)。このうち IKEEXT、IPSEC、IPSEC_KM_DEMUX の各層はユーザーモードのフィルター層に位置付けられ、鍵交換を行う鍵モジュール（IKE や AuthIP）が交渉の方針を参照する場所です。IPSEC_KM_DEMUX は、自分が開始側のときに、どの鍵モジュールを呼ぶかを決める層です [[15]](#ch52-ref-15)。一方、どの通信を保護するか（トランスポート層）と、ID による承認（ALE の層）は、通信の通り道で判定されます。

この構造では IPsec の結果を「暗号化済み」という1個のフラグとして扱うだけでなく、認証されたリモートコンピューターとユーザーの ID をフィルター条件に利用できます。ネットワークアドレスが変化しても、適切な認証が成立すれば ID に基づく制御を設計できます。一方、GPO と証明書の到達がなく認証できない相手には、その条件を満たせません。

鍵交換を行う IKE/AuthIP/IKEv2 の処理と、各パケットへ暗号化と完全性の保護を適用する処理は別です。毎パケット LDAP へ問い合わせたり、毎パケット証明書認証をやり直したりするわけではありません。方針は実効フィルターとして保持され、交渉で作られた SA が通信保護に用いられます。

WFAS の接続セキュリティ規則の方針をユーザーモードで扱うのは 2つのサービスです。Base Filtering Engine（サービス名 `BFE`）はファイアウォールと IPsec の方針を管理し、IKEEXT サービスは IKE と AuthIP の鍵モジュールを持ちます [[20]](#ch52-ref-20)。BFE は受け取った認証の設定を鍵モジュールへ渡します [[22]](#ch52-ref-22)。BFE が起動する前の時間は、ブート時のフィルター（boot-time filter）が守ります。TCP/IP スタックのドライバー（tcpip.sys）が起動した直後から、カーネルモードのフィルターエンジンがブート時のフィルターで方針を強制し、BFE が起動すると永続的なフィルターが加わってブート時のフィルターは無効になります。この切り替えは原子的で、同じプロバイダーがブート時と永続の両方のフィルターを持っていれば、どちらも効いていない時間はありません [[22]](#ch52-ref-22)。ブート時の方針は `netsh wfp show boottimepolicy` で XML に書き出せます。Windows 11 Enterprise（ビルド 26300）で管理者権限で実行すると、`Data collection successful; output = btpol.xml` と表示され、カレントフォルダーに `btpol.xml` が作られます。

SPD（Security Policy Database）は、どの通信を保護・迂回・拒否するかを表す IPsec の論理的な方針集合です。SAD（Security Association Database）は、現在存在する SA を表す論理的な状態集合です。Windows では、SPD に当たるのは WFP のフィルターとプロバイダーコンテキスト、SAD に当たるのは `Get-NetIPsecMainModeSA` と `Get-NetIPsecQuickModeSA` で確認できる SA です [[4]](#ch52-ref-4)。SPD や SAD という名前の固定ファイルや、管理者が直接編集するデータベースは公開されていません。確認には、WFP のフィルターと、`Get-NetIPsecMainModeSA`・`Get-NetIPsecQuickModeSA` を使います。方針を実効フィルターへ反映する経路と、SA を生成する経路の分担を[図52-9](#figure-52-ipsec-policy-01)に示します。

<a id="figure-52-ipsec-policy-01" name="figure-52-ipsec-policy-01"></a>

![図52-9 方針の経路と、SA を作る経路](../images/52-ipsec-policy-01.png)

**図52-9**　方針の経路と、SA を作る経路

[図52-9](#figure-52-ipsec-policy-01)では、管理データから実効フィルター（SPD 相当）を組み立てる経路と、相手端末と鍵を交渉して SA（SAD 相当）を作る経路が別々に動作する構造を示しています。GPO が配布するのはあくまで接続セキュリティ規則などの保護方針であり、通信用の暗号鍵ではありません。鍵は相手との認証と鍵交換の結果として SA ごとに動的に生成されます。

次の3つの状態は、原因も確認する場所も異なります。規則があるが SA がない状態は、通信がまだ起きていないか、交渉に失敗している状態で、[画面52-23a](#ch52-screen-verify-46-09-a)で通信の前の SA の一覧が空になることがその例です。SA はあるがアプリケーションのファイアウォール許可がない状態では、保護は成立しているのに通信が通りません（[2.5節](#ch52-request-and-require)）。方針を変更したが旧 SA が残る状態では、古い設定の SA がその寿命まで使われ得ます（[2.8節](#ch52-rule-withdrawal)）。トラブルシューティングでは、方針と動作状態を分けて調べます。

<a id="ch52-observe-filtering-platform" name="ch52-observe-filtering-platform"></a>

<a id="ch52-screen-verify-46-04-a-section" name="ch52-screen-verify-46-04-a-section"></a>

#### 3.1.1 WFP のフィルターの層ごとの件数の表示

現在の実効フィルターが WFP のどの層に展開されているかは、`netsh wfp show filters` で XML に書き出して `<layerKey>` 要素を集計すると表示できます（確認後は一時出力した `filters.xml` を削除します）。

```powershell
$filterXml = Join-Path $env:TEMP 'filters.xml'
netsh wfp show filters file="$filterXml"
Select-String -Path $filterXml -Pattern '<layerKey>(.+)</layerKey>' |
    ForEach-Object { ($_.Matches | Select-Object -First 1).Groups[1].Value } |
    Group-Object | Sort-Object Count -Descending | Select-Object -First 20 Count,Name
Select-String -Path $filterXml -Pattern 'FWPM_LAYER_(IKEEXT|IPSEC)' |
    Group-Object Line | Select-Object Count,Name
Remove-Item -LiteralPath $filterXml -Force -ErrorAction SilentlyContinue
```

<a id="ch52-screen-verify-46-04-a" name="ch52-screen-verify-46-04-a"></a>

![画面52-3a WFP のフィルターの層ごとの件数](../images/captures/VERIFY-52-04-a.png)

**画面52-3a**　WFP のフィルターの層ごとの件数

<a id="ch52-screen-verify-46-04-b" name="ch52-screen-verify-46-04-b"></a>

![画面52-3b IKEEXT・IPSEC の層の行](../images/captures/VERIFY-52-04-b.png)

**画面52-3b**　IKEEXT・IPSEC の層の行

[画面52-3a](#ch52-screen-verify-46-04-a)では、上位に `ALE_AUTH_RECV_ACCEPT_V6`（278件）・`_V4`（188件）・`ALE_AUTH_CONNECT_V6`（123件）・`_V4`（99件）などのファイアウォール認可層が並び、`IPSEC_V4` と `IKEEXT_V4` が各 2件現れています（規則の対象相手が IPv4 アドレス 1つのため V4層のみが増えています。[3.4節](#ch52-interface-profiles)）。[画面52-3b](#ch52-screen-verify-46-04-b)で IPsec 関連層だけを抜き出すと、鍵モジュール選択層の `FWPM_LAYER_IPSEC_KM_DEMUX_V4`（1行）[[15]](#ch52-ref-15)、クイックモード方針の `FWPM_LAYER_IPSEC_V4`（2行）、メインモード方針の `FWPM_LAYER_IKEEXT_V4`（2行）に分かれて展開されていることが確認できます。

実機で確かめる：[4.8 実効規則、SA、通信の許可を順に確認する](#ch52-ipsec-diagnostics)

<a id="ch52-legacy-policy" name="ch52-legacy-policy"></a>

### 3.2 旧モデル：1つの IPsec ポリシーを割り当てる

前提：[2.2 現行モデル：WFAS の規則とポリシーストア](#ch52-effective-rules)

現行の Windows Server 2025 でも、グループポリシー管理エディターには「IP Security Policies on Active Directory」のノードと既定の3つのポリシーが残り、ドメインの `CN=IP Security,CN=System` コンテナーにも旧オブジェクトが存在します（[3.2.1節](#ch52-screen-verify-46-01-a-section)）。歴史的背景として、Windows Server 2003 世代の IP Security Policies では複数の規則をまとめた単一の IPsec ポリシーをコンピューターに割り当て、Policy Agent がポリシーストアとローカルキャッシュを扱い、IKE モジュール、IPsec ドライバー、TCP/IP ドライバーが通信処理を行いました [[3]](#ch52-ref-3)。

GPO は旧ポリシーへの参照だけを持ち、ポリシー本体は別のコンテナーにあります。そのため、[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）の GPO バックアップだけでは旧 IPsec ポリシー本体を保存できません。GPO の割り当て参照は戻っても、参照先のポリシーが失われていれば規則は取得できません。また GPO を編集する権限と、`CN=IP Security` のコンテナーのポリシーを作成・変更・削除する権限は別なので、分けて委任する必要があります。[[3]](#ch52-ref-3) 旧モデルにおける GPO、[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）、端末の連携構造を[図52-10](#figure-52-ipsec-policy-03)に示します。

<a id="figure-52-ipsec-policy-03" name="figure-52-ipsec-policy-03"></a>

![図52-10 旧 IPsec ポリシーの参照と端末での反映](../images/52-ipsec-policy-03.png)

**図52-10**　旧 IPsec ポリシーの参照と端末での反映

[図52-10](#figure-52-ipsec-policy-03)のとおり、AD DS 側では GPO が旧ポリシーへの参照だけを保持し、ポリシー本体は `CN=IP Security` コンテナーに置かれます。端末では GPO の適用によって参照を受け取ると、Policy Agent が参照先の本体を AD DS から取得してローカルにキャッシュし、IKE と IPsec ドライバーへ方針を引き渡します。このように参照と本体が分離しているため、GPO のバックアップだけでは旧 IPsec ポリシー本体は含まれません。

`netsh ipsec static exportpolicy file=<ファイル>` は IPsec ポリシーの構成をファイルに書き出し、`netsh ipsec static importpolicy file=<ファイル>` はファイルから読み込みます。コマンドの対象になるストアは、`netsh ipsec static set store location=(local|domain)` で選びます（`domain` を選ぶときは `domain=` でドメイン名も指定します）[[21]](#ch52-ref-21)。

旧ポリシーの作成・変更・削除の委任は、`CN=IP Security` コンテナーの ACL に設定し、変更を子オブジェクトへ伝播させます。伝播させないと、旧ポリシーを正しく適用できなくなることがあります [[3]](#ch52-ref-3)。`ipsecPolicy` クラスの既定のセキュリティ記述子は、Windows Server 2003 以降のスキーマでは明示の[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）を持たない `D:` です [[23]](#ch52-ref-23)。新しく作るポリシーは、コンテナーから継承したアクセス権で保護されます [[3]](#ch52-ref-3)。

Windows Server 2025 の DC で `dsacls "CN=IP Security,CN=System,<ドメインの DN>"` を実行すると、このコンテナーの所有者は Domain Admins で、主な ACE は次のとおりです。コンテナーに明示された ACE は、すべて子オブジェクトへ継承される設定です。

| 主体 | 許可されている操作 | 明示か継承か |
|---|---|---|
| SYSTEM | フルコントロール | 明示 |
| Domain Admins | 子オブジェクトの作成・削除、プロパティの読み書き、アクセス許可の変更、所有権の取得など | 明示 |
| Domain Computers、Group Policy Creator Owners、NETWORK SERVICE、Enterprise Read-only Domain Controllers | 読み取りだけ（アクセス許可の読み取り、内容の一覧、プロパティの読み取り、オブジェクトの一覧） | 明示 |
| Enterprise Admins | フルコントロール | 親（ドメイン）から継承 |
| Administrators（BUILTIN） | 削除、子オブジェクトの作成、プロパティの読み書き、アクセス許可の変更など | 親から継承 |
| Pre-Windows 2000 Compatible Access | 内容の一覧 | 親から継承 |

この表のほかに、親から継承された `NT AUTHORITY\SELF` の ACE が 2件あります（`msDS-AllowedToActOnBehalfOfOtherIdentity` と Private Information に対するものです）。Group Policy Creator Owners は GPO を作れても、このコンテナーには読み取りしか持ちません。GPO の作成・編集を委任された管理者に旧ポリシーの作成や変更もさせるなら、このコンテナーの ACL を別に委任します。

旧モデルで実効になるのは、ローカル、サイト、ドメイン、組織単位（OU）への割り当てのうち、優先される 1つだけです。複数の旧 IPsec ポリシーは合成されません [[4]](#ch52-ref-4)。また、GPO を削除した後も参照やキャッシュが残る場合があるため、旧ポリシーを撤去するときは、割り当てを解除してから GPO を削除します [[3]](#ch52-ref-3)。参照は GPO の側に置かれるため、AD DS の側では、GPO を先に削除してもポリシー本体に参照は残りません（[3.2.1節](#ch52-screen-verify-46-01-a-section)）。残る可能性があるのは、それまでに GPO を適用した端末の側の状態です。

旧ポリシーを適用するのは IPsec Policy Agent サービス（サービス名 `PolicyAgent`）で、[図52-10](#figure-52-ipsec-policy-03)の Policy Agent に当たります。このサービスは IP Security Policies スナップインか `netsh ipsec` で作ったポリシーを適用します。止めると、IPsec を要求するポリシーがある環境で接続の問題が起き、Windows ファイアウォールのリモート管理も使えなくなります [[20]](#ch52-ref-20)。`BFE` と `IKEEXT`（[3.1節](#ch52-filtering-platform)）は、WFAS の接続セキュリティ規則の方針の管理と鍵モジュールを担う、別の役割のサービスです。GPO で割り当てられた旧ポリシーは、`netsh ipsec static show gpoassignedpolicy` で表示するものとされています [[21]](#ch52-ref-21)。割り当てのない端末では `No currently assigned Policy` と表示されます。Windows Server 2025 の DC で `set store location=domain` の後に、旧ポリシーを割り当てた GPO の名前を `name=` に指定して実行すると、`ERR IPsec[05081] : Either invalid GPO name or no currently assigned policy` が返ります。旧ポリシーが残る環境を特定するときは、[3.2.1節](#ch52-screen-verify-46-01-a-section)の GPO の配下の `CN=IPSEC` を LDAP で探す方法を使います。

旧モデルでは、ポリシー本体の変更を 180分間隔のポーリングで検出していました [[3]](#ch52-ref-3)。現行の WFAS 接続セキュリティ規則に、この 180分のポーリングはありません。現行の規則は GPO の通常処理でクライアントに取り込まれます。旧モデルでは GPO 本体とポリシーの保存先が分かれています。この構造は、[2.2節](#ch52-effective-rules)で説明した WFAS の規則の保存先（GPO の SYSVOL／Registry ストア）とは別のものです。

旧ポリシーをいつ処理するかは、[2.2節](#ch52-effective-rules)の `Configure registry policy processing` とは別の[管理用テンプレート](../GLOSSARY.md#term-admx-adml) `Configure IP security policy processing`（`Computer Configuration` > `Administrative Templates` > `System` > `Group Policy`）で決まります。この設定の値を書くレジストリのキーは `Software\Policies\Microsoft\Windows\Group Policy\{e437bc1c-aa7d-11d2-a382-00c04f991e27}` です。選択肢は 3つあります。「Allow processing across a slow network connection」は低速リンクでも処理します。「Do not apply during periodic background processing」はバックグラウンド更新では適用しません。「Process even if the Group Policy objects haven't changed」は GPO が変わっていなくても処理します。無効か未構成なら動作に影響しません [[19]](#ch52-ref-19)。

<a id="ch52-observe-legacy-policy" name="ch52-observe-legacy-policy"></a>
<a id="ch52-observe-legacy-ipsec-ad-container" name="ch52-observe-legacy-ipsec-ad-container"></a>

<a id="ch52-screen-verify-46-01-a-section" name="ch52-screen-verify-46-01-a-section"></a>

#### 3.2.1 旧 IPsec ポリシーの保存先と割り当ての表示

旧ポリシーの本体は GPO とは別の `CN=IP Security,CN=System,<ドメインの識別名（DN）>` コンテナーに保存されます。このコンテナーの既定オブジェクトと GPO 側の 2つのノードは、次のコマンドと ADSI Edit・グループポリシー管理エディターで表示できます。

```powershell
$domainDn = (Get-ADRootDSE).defaultNamingContext
Get-ADObject -SearchBase "CN=IP Security,CN=System,$domainDn" -SearchScope OneLevel -Filter * |
    Select-Object -First 10 Name,ObjectClass | Format-Table -AutoSize
```

<a id="ch52-screen-verify-46-01-a" name="ch52-screen-verify-46-01-a"></a>

![画面52-4 ADSI Edit で確認する CN=IP Security の中身](../images/captures/VERIFY-52-01-a.png)

**画面52-4**　ADSI Edit で確認する CN=IP Security の中身

<a id="ch52-screen-verify-46-15" name="ch52-screen-verify-46-15"></a>

![画面52-5 Get-ADObject による CN=IP Security 配下オブジェクトの一覧](../images/captures/VERIFY-52-15.png)

**画面52-5**　Get-ADObject による CN=IP Security 配下オブジェクトの一覧

<a id="ch52-screen-verify-46-01-b" name="ch52-screen-verify-46-01-b"></a>

![画面52-6a GPO の IP Security Policies on Active Directory ノード](../images/captures/VERIFY-52-01-b.png)

**画面52-6a**　GPO の IP Security Policies on Active Directory ノード

<a id="ch52-screen-verify-46-01-c" name="ch52-screen-verify-46-01-c"></a>

![画面52-6b 同じ GPO の Connection Security Rules ノード（空）](../images/captures/VERIFY-52-01-c.png)

**画面52-6b**　同じ GPO の Connection Security Rules ノード（空）

ADSI Edit で既定の[名前付けコンテキスト](../GLOSSARY.md#term-nc)の `CN=System` 配下にある `CN=IP Security` を開いた[画面52-4](#ch52-screen-verify-46-01-a)と、`Get-ADObject` で同じコンテナーを照会した[画面52-5](#ch52-screen-verify-46-15)では、既定で 22件のオブジェクト（`ipsecFilter` 2件、`ipsecISAKMPPolicy` 3件、`ipsecNegotiationPolicy` 6件、`ipsecNFA` 8件、`ipsecPolicy` 3件）が格納されていることがわかります。旧ポリシーは、ポリシー本体・フィルター・交渉方針などの複数の AD オブジェクトに分けて保持されます [[3]](#ch52-ref-3)。

いずれかの GPO をグループポリシー管理エディターで開き、`Computer Configuration` > `Policies` > `Windows Settings` > `Security Settings` > `IP Security Policies on Active Directory` を選ぶと、[画面52-6a](#ch52-screen-verify-46-01-b)のように `Client (Respond Only)`・`Secure Server (Require Security)`・`Server (Request Security)` の 3件（`ipsecPolicy` の 3件に対応）が並びます。`Policy Assigned` はすべて `No` です。一方、同じ GPO の `Windows Defender Firewall with Advanced Security` > `Connection Security Rules` を開いた[画面52-6b](#ch52-screen-verify-46-01-c)は空（`There are no items to show in this view.`）です。旧ポリシーのノードと現行の接続セキュリティ規則のノードが完全に別であることが分かります（[2.2節](#ch52-effective-rules)）。

GPO が持つ「参照」の実体は、GPO の[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC）の下に作られるオブジェクトです。Windows Server 2025 の DC で、どこにもリンクしていない新しい GPO に `netsh ipsec static` で `Client (Respond Only)` を割り当てると（`set store location=domain domain=<ドメイン名>` の後に `set policy name="Client (Respond Only)" gponame="<GPO 名>" assign=y`）、割り当ての前後と GPO の削除後で次のようになります。

| 項目 | 割り当て前 | 割り当て後 | GPO を先に削除した後 |
|---|---|---|---|
| GPO の `CN=Machine` 配下 | 空 | `CN=IPSEC,CN=Windows,CN=Microsoft,CN=Machine,CN={GPO の GUID},...` が作られる（クラス `ipsecPolicy`）。`ipsecName` と `description` は割り当てたポリシーと同じで、`ipsecOwnersReference` に `CN=ipsecPolicy{72385236-...},CN=IP Security,CN=System,...`（ポリシー本体の [DN](../GLOSSARY.md#term-dn)）が入る | GPO ごと削除される |
| GPO の `gPCMachineExtensionNames` | 空 | `[{E437BC1C-AA7D-11D2-A382-00C04F991E27}{DEA8AFA0-CC85-11D0-9CE2-0080C7221EBD}]`（前者が IP セキュリティの [CSE](../GLOSSARY.md#term-cse)） | — |
| GPO の SYSVOL 側（`Machine` フォルダー） | ファイルなし | ファイルなし | — |
| ポリシー本体（`CN=IP Security` の `ipsecPolicy`）の `ipsecOwnersReference` | 値なし | 値なし（GPO を指す逆向きの参照は作られない） | 値なし |

GPO からポリシー本体への参照は、GPO の配下の `ipsecPolicy` オブジェクトの `ipsecOwnersReference` 属性です。Windows Server 2003 向けの資料 [[3]](#ch52-ref-3) は、この参照を GPO の `IPSecOwnersReference` 属性と記しています。Windows Server 2025 の DC では、この参照は GPO 本体ではなく、GPO の配下に作られる `ipsecPolicy` オブジェクトの属性です。ポリシー本体の `ipsecOwnersReference` には、割り当てた GPO を指す値は入りません。そのため、旧ポリシーを割り当てている GPO を探すときは、各 GPO の配下にある `CN=IPSEC` オブジェクトを LDAP で探します（例：`Get-ADObject -SearchBase "CN=Policies,CN=System,<ドメインの DN>" -LDAPFilter '(&(objectClass=ipsecPolicy)(cn=IPSEC))' -Properties ipsecOwnersReference`）。なお、この `netsh` の割り当てでは、ポリシー本体の属性も書き換えられ、`whenChanged` が割り当ての時刻に更新されます。

<a id="ch52-protocol-path-limits" name="ch52-protocol-path-limits"></a>

### 3.3 プロトコルと経路上の制約

前提：[2.3 IKE、AuthIP、IKEv2 と認証](#ch52-ike-authentication)、[2.4 SA と実データの保護](#ch52-security-associations)

IKE の鍵交換には一般に UDP 500、NAT traversal では UDP 4500、ESP は IP プロトコル50、AH は IP プロトコル51 が関係します。IP プロトコル番号と TCP/UDP のポート番号は別のものです。ESP は IP プロトコル50 で、TCP のポート50 ではありません（[画面52-19b](#ch52-screen-verify-46-07-b)では、IP ヘッダーの `Protocol` に `ESP (50)` と表示されています）。ESP を通すには、IP プロトコル50 を許可します。[[4]](#ch52-ref-4)

GPO 取得には DC への DNS、Kerberos、LDAP および SYSVOL を読む SMB などが必要になります（[第42章](42-core-group-policy.md#ch42-protocol-boundaries)）。[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）だけを許可しても GPO 全体は取得できません。DNS、Kerberos、LDAP、SMB など GPO の取得に使う管理用の通信は、IPsec で保護するアプリケーション通信とは別のフローなので、規則の対象と免除を別々に決めます。管理の通信まで IPsec 必須の対象に入れると、[2.3節](#ch52-ike-authentication)の循環依存になり、GPO を取得できないために IPsec 規則も届かなくなります。

NAT はアドレスを書き換えるため、AH は越えられません [[4]](#ch52-ref-4)。ESP は、UDP 4500 を使う NAT traversal（NAT-T）で NAT を越えられます。NAT の内側にいる相手と SA を作るかどうかは、全体の設定 `Set-NetFirewallSetting -AllowIPsecThroughNAT` で決まります。値は `None`（どちらかが NAT の内側なら SA を作らない。端末の既定）、`Server`（サーバーだけが NAT の内側なら作る）、`Both`（クライアント・サーバーのどちらか、または両方が NAT の内側でも作る）で、GPO では既定が `NotConfigured` です [[24]](#ch52-ref-24)。中間機器が UDP 500/4500 を通していても、フラグメントやアイドルタイムアウト、経路変更で失敗することがあります。端末両端と経路上の機器の記録を突き合わせて確認します。

IPsec はヘッダーと暗号処理のオーバーヘッドを追加します。小さなパケットでは成功するのに大きな転送だけ止まる場合があります。ESP のヘッダーが加わってパケットが大きくなり、経路の MTU を超えると、断片化か、ICMP による Path MTU の通知（Path MTU Discovery）が必要になります。ICMP が遮断されていると、送り手は気づけず、大きなパケットだけが届きません。そのため、MTU、フラグメント、Path MTU Discovery に必要な ICMP、トンネルのオーバーヘッドを調べます。IPsec 規則を無効にする前に、認証段階とデータ段階のどちらで失敗しているかを確認します。ICMP などを IPsec の保護の対象から外す設定もあり、`Set-NetFirewallSetting -Exemptions` で端末全体に指定します。値は `None`・`NeighborDiscovery`・`Icmp`・`RouterDiscovery`・`Dhcp` で、GPO では `NotConfigured` も選べます。`Icmp` と `Dhcp` は Windows 7 以降の端末で使えます [[24]](#ch52-ref-24)。

パケットキャプチャで ESP だけが見えても、暗号化されているとは限りません。[画面52-15](#ch52-screen-verify-46-06-c-a)の SA は、暗号化なしの ESP です。暗号化の有無は、SA の `FirstCipherAlgorithm` か `QM Offer` で確認し、相手の ID は `show mmsa` の `Auth1 Remote ID` で確かめます。逆に、アプリケーションの平文が見えないからといって、必ず望むユーザー・コンピューター条件で認証したとも言えません。暗号化の有無と相手 ID の承認は、別の証拠で確かめます。

実機で確かめる：[4.5.1 鍵交換と ESP のパケットの一覧（tshark）](#ch52-screen-verify-46-07-a-section)

<a id="ch52-interface-profiles" name="ch52-interface-profiles"></a>

### 3.4 IPv4/IPv6、複数 NIC、プロファイルの評価

前提：[2.2 現行モデル：WFAS の規則とポリシーストア](#ch52-effective-rules)、[2.6 段階的な配布と運用](#ch52-staged-rollout)

端末が IPv4 と IPv6 を持つ場合、片方だけ規則の対象へ入れた設計では、もう片方の通信が違う条件で評価されることがあります。たとえば、[画面52-3a](#ch52-screen-verify-46-04-a)で IPSEC と IKEEXT の層が V4 だけに出ているとおり、IPv4アドレス1つを指定した規則は、名前が IPv6 のアドレスに解決された通信には当たりません（アドレスフィルターの確認は[4.7節](#ch52-observe-ipv4-rule-filter)）。アプリケーションが名前からどちらを選ぶか、DNS の応答、通信の実際のアドレス、WFAS の対象を確認します。IPv4 の試験成功だけで名前ベースの全通信が保護されたとは言えません。

複数 NIC を持つサーバーでは、NIC ごと（たとえば管理ネットワークと業務ネットワーク）に、Domain／Private／Public の分類と、使われるローカルアドレスが異なることがあります。ネットワークの種類は接続（アダプター）ごとに決まり、アダプターが複数あれば、それぞれ異なる種類のネットワークにつながり得ます [[14]](#ch52-ref-14)。インターフェイスを追加しただけで、既存のすべての規則が意図どおりの範囲へ適用されるとは限りません。接続先と送信元アドレス、プロファイルを実通信で確認します。

ポリシーが特定のプロファイルだけに適用される場合、DC 到達性やネットワーク分類の変更で実効対象が変わります。ネットワークの種類は、IP アドレスや経路の追加・削除、アダプターの切断・再接続などのたびに判定し直され、DC に認証できなければ Domain になりません [[14]](#ch52-ref-14)（[3.4.1節](#ch52-observe-domain-profile)）。そのため、ドメイン参加端末だから常に Domain プロファイルと決めると、起動の直後や VPN 切断時に別のプロファイルになり、その間は Domain 用の規則が適用されない穴を見落とします。Domain 以外のプロファイルになった間も DC に到達できるよう、ブートストラップ通信だけを限定して免除します。

名前解決に問題があるときは、相手のアドレスを固定して試験すると、切り分けに役立ちます。ただし、これを恒久的な回避として、固定 IP へ広く許可してはいけません。認証した ID による隔離の要件が、IP だけの許可に弱まるからです。

<a id="ch52-observe-domain-profile" name="ch52-observe-domain-profile"></a>
<a id="ch52-observe-firewall-ipsec-rules" name="ch52-observe-firewall-ipsec-rules"></a>
<a id="ch52-observe-allow-local-ipsec-rules" name="ch52-observe-allow-local-ipsec-rules"></a>

#### 3.4.1 DomainAuthenticated 判定とプロファイル・ローカル規則統合設定の表示

ドメイン参加端末のアダプターごとのネットワークプロファイル判定（`DomainAuthenticated`）、`ActiveStore` と設定ストアにおける各ファイアウォールプロファイル（`Domain`・`Private`・`Public`）の状態、およびローカル規則の統合を制御する `AllowLocalFirewallRules`・`AllowLocalIPsecRules`（[2.2節](#ch52-effective-rules)・[2.6節](#ch52-staged-rollout)）は、次のコマンドで表示できます。

```powershell
Get-NetConnectionProfile | Format-List InterfaceAlias,NetworkCategory,DomainAuthenticationKind,IPv4Connectivity
Get-NetFirewallProfile -PolicyStore ActiveStore | Format-Table Name,Enabled,DefaultInboundAction,DefaultOutboundAction -AutoSize
Get-NetFirewallProfile | Select-Object Name,Enabled,DefaultInboundAction,DefaultOutboundAction,AllowLocalFirewallRules,AllowLocalIPsecRules |
    Format-Table -AutoSize
'IPsec Rules count: ' + @(Get-NetIPsecRule -ErrorAction SilentlyContinue).Count
```

<a id="ch52-screen-verify-46-11" name="ch52-screen-verify-46-11"></a>

![画面52-7 DomainAuthenticated プロファイル判定と ActiveStore の各プロファイル](../images/captures/VERIFY-52-11.png)

**画面52-7**　DomainAuthenticated プロファイル判定と ActiveStore の各プロファイル

<a id="ch52-screen-verify-46-13" name="ch52-screen-verify-46-13"></a>

![画面52-8 既定ストアの Get-NetFirewallProfile と Get-NetIPsecRule 件数](../images/captures/VERIFY-52-13.png)

**画面52-8**　既定ストアの Get-NetFirewallProfile と Get-NetIPsecRule 件数

<a id="ch52-screen-verify-46-16" name="ch52-screen-verify-46-16"></a>

![画面52-9 プロファイル別の AllowLocalFirewallRules・AllowLocalIPsecRules 一覧](../images/captures/VERIFY-52-16.png)

**画面52-9**　プロファイル別の AllowLocalFirewallRules・AllowLocalIPsecRules 一覧

[画面52-7](#ch52-screen-verify-46-11)では、`Ethernet` が DC への認証に成功して `NetworkCategory : DomainAuthenticated`（`DomainAuthenticationKind : Ldap`）と判定され [[14]](#ch52-ref-14)、`-PolicyStore ActiveStore` の実効状態では 3 プロファイルすべてで `Enabled : True`・既定受信 `Block`・既定送信 `Allow` になっています。一方、`-PolicyStore` を省略して `PersistentStore` を読んだ[画面52-8](#ch52-screen-verify-46-13)では、`Enabled` は `True`、既定の動作（`DefaultInboundAction`・`DefaultOutboundAction`）は個別上書きがないため `NotConfigured` と表示されます（実効動作を知りたいときは必ず `-PolicyStore ActiveStore` を指定してください）。また[画面52-9](#ch52-screen-verify-46-16)では `AllowLocalFirewallRules` と `AllowLocalIPsecRules` がともに `NotConfigured` であり、GPO で `False` が強制されていないためローカル規則も `ActiveStore` に統合される状態であることが確認できます [[12]](#ch52-ref-12)[[13]](#ch52-ref-13)。

| 設定・判定の状態 | `ActiveStore` での実効動作 | 確認できる違い |
| --- | --- | --- |
| `AllowLocalIPsecRules` が `NotConfigured` または `True`（オン） | ローカルの `PersistentStore` の接続セキュリティ規則が GPO 規則と合算される | `Get-NetIPsecRule -PolicyStore ActiveStore` に `Local` と `GroupPolicy` の両方が並ぶ |
| `AllowLocalIPsecRules` を GPO で `False`（オフ）に変更 | GPO で配った規則だけが有効になり、端末ローカルの規則は無視される | `ActiveStore` から `Local` の行が消え、GPO 規則だけが残る（戻すときは `NotConfigured` へ戻し `gpupdate`） |
| ネットワーク分類が `DomainAuthenticated` 以外（DC 未到達時） | `Domain` プロファイル専用の接続セキュリティ規則が適用されない | `Get-NetConnectionProfile` が `Private` または `Public` に変わり、`Domain` 限定の規則が適用されなくなる |

実機で確かめる：[4.7 IPv4 アドレス指定の規則におけるアドレスフィルターの範囲を確認する](#ch52-observe-ipv4-rule-filter)

<a id="ch52-values" name="ch52-values"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.2 現行モデル：WFAS の規則とポリシーストア](#ch52-effective-rules)、[2.3 IKE、AuthIP、IKEv2 と認証](#ch52-ike-authentication)、[2.4 SA と実データの保護](#ch52-security-associations)、[3.3節](#ch52-protocol-path-limits)

本章で扱う主なプロトコル番号・ポート、ポリシーストア、既定動作、SA 寿命を次の表にまとめます。[[1]](#ch52-ref-1)[[2]](#ch52-ref-2)[[4]](#ch52-ref-4)[[6]](#ch52-ref-6)[[9]](#ch52-ref-9)[[13]](#ch52-ref-13)[[14]](#ch52-ref-14)

| 項目 | 識別子・設定名 | 既定値・仕様 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| 鍵交換ポート | IKE / AuthIP / IKEv2 | UDP `500`、NAT Traversal 時は UDP `4500` | [3.3節](#ch52-protocol-path-limits) | [4.5.1節](#ch52-screen-verify-46-07-a-section) |
| データ保護プロトコル番号 | ESP / AH（IP ヘッダー `Protocol`） | ESP = IP プロトコル `50`（完全性＋選択できる暗号化、NAT-T 使用時は NAT 通過可）、AH = IP プロトコル `51`（完全性のみ、NAT 通過不可） | [2.4節](#ch52-security-associations)、[3.3節](#ch52-protocol-path-limits) | [4.5.1節](#ch52-screen-verify-46-07-a-section) |
| Windows ファイアウォールサービス | `MpsSvc` | 常時稼働必須（停止は非サポート。無効化が必要な場合もプロファイル設定で行いサービスは止めない） | [2.6節](#ch52-staged-rollout) | [3.4.1節](#ch52-observe-domain-profile) |
| ファイアウォール各プロファイルの既定動作 | `Domain`・`Private`・`Public`（`ActiveStore`） | `Enabled = True`、既定受信 `Block`、既定送信 `Allow` | [2.1節](#ch52-ipsec-protection) | [3.4.1節](#ch52-observe-domain-profile) |
| ローカル接続セキュリティ規則の統合 | `AllowLocalIPsecRules`（`Set-NetFirewallProfile`） | `NotConfigured`（既定で `PersistentStore` の規則を `ActiveStore` に統合）。`False` でローカル規則を除外 | [2.2節](#ch52-effective-rules) | [4.2.2節](#ch52-screen-verify-46-03-b-section)、[3.4.1節](#ch52-observe-domain-profile) |
| 鍵モジュールの既定選択 | `KeyModule = Default` | IKE と AuthIP の双方に対応していれば `AuthIP` を優先。`IKEv2` は明示指定時のみ（コンピューター証明書必須、第2段階認証なし） | [2.3節](#ch52-ike-authentication) | [4.3.1節](#ch52-screen-verify-46-05-b-a-section)、[2.3.1節](#ch52-observe-ipsec-mainmode-cert) |
| クイックモード既定先頭提案 | `QuickModeCryptoSet = Default` | 先頭提案は `ESP:SHA1-None`（完全性保護のみ・暗号化なし）。暗号化必須時は専用暗号セットと受信規則 `Encryption=Required` を揃える | [2.4節](#ch52-security-associations) | [4.4.1節](#ch52-screen-verify-46-06-c-a-section)、[4.6.1節](#ch52-screen-verify-46-10-a-section) |
| SA の既定寿命（既定暗号セット） | メインモード SA／クイックモード SA | メインモード：`28,800` 秒（8時間）。クイックモード：`3,600` 秒（60分）・`100,000` KB・アイドル `300` 秒 | [2.4節](#ch52-security-associations) | [4.3.1節](#ch52-screen-verify-46-05-b-a-section)、[4.4.1節](#ch52-screen-verify-46-06-c-a-section) |
| 旧 IPsec ポリシー格納先・ポーリング間隔 | `CN=IP Security,CN=System,<ドメインDN>`（ポーリング間隔既定 `180` 分） | 1端末につき1ポリシーのみ実効（合成なし）。GPO バックアップには本体が含まれない（ポリシー構成のファイルへの書き出しは `netsh ipsec static exportpolicy` [[21]](#ch52-ref-21)） | [3.2節](#ch52-legacy-policy) | [3.2.1節](#ch52-screen-verify-46-01-a-section) |
| 旧 IPsec ポリシーを適用するサービス | `PolicyAgent`（IPsec Policy Agent） | `BFE` は方針の管理、`IKEEXT` は鍵モジュールを担う（WFAS の接続セキュリティ規則の側）[[20]](#ch52-ref-20) | [3.1節](#ch52-filtering-platform)、[3.2節](#ch52-legacy-policy) | — |
| NAT の内側の相手との SA | `AllowIPsecThroughNAT`（`Set-NetFirewallSetting`） | 端末の既定は `None`（NAT の内側の相手と SA を作らない）。GPO では `NotConfigured` [[24]](#ch52-ref-24)。Windows 11 Enterprise（ビルド 26300）では、`Get-NetFirewallSetting -PolicyStore ActiveStore` が `None`、`-PolicyStore PersistentStore` が `NotConfigured` | [3.3節](#ch52-protocol-path-limits) | — |
| IPsec の保護の対象から外すプロトコル | `Exemptions`（`Set-NetFirewallSetting`） | `None`・`NeighborDiscovery`・`Icmp`・`RouterDiscovery`・`Dhcp`（GPO では `NotConfigured` も）から選ぶ。`Icmp`・`Dhcp` は Windows 7 以降 [[24]](#ch52-ref-24)。Windows 11 Enterprise（ビルド 26300）の既定は、ActiveStore・PersistentStore とも `NeighborDiscovery, Dhcp` | [3.3節](#ch52-protocol-path-limits) | — |
| GP のバックグラウンド更新と WFP の再読み込み | `Configure registry policy processing` | 更新は既定 90分ごと（0〜30分の遅延）。「変更されていなくても処理する」は既定で無効のまま保つ（有効にすると更新のたびに IPsec の接続が切れる）[[18]](#ch52-ref-18) | [2.2節](#ch52-effective-rules) | — |
| 主な IPsec・WFP 監査イベント ID | `Security` ログ（`4650`・`4651`・`4652`・`4653`・`4654`・`5451`・`5156`・`5157`） | `4650`/`4651` はメインモード SA 確立、`4652`/`4653` は同失敗、`4654`/`5451` はクイックモード失敗・確立、`5156`/`5157` は WFP 接続許可・遮断 [[16]](#ch52-ref-16)[[17]](#ch52-ref-17) | [2.3節](#ch52-ike-authentication)、[2.5節](#ch52-request-and-require) | [4.8.3節](#ch52-ipsec-diagnostics-audit) |

<a id="ch52-hands-on" name="ch52-hands-on"></a>

## 4. 実機で確かめる：IPsec と接続セキュリティ規則の動作と設定による違い

<a id="ch52-ho-tools" name="ch52-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、Windows Defender ファイアウォール（`wf.msc`）、GPMC（`gpmc.msc`）、`pktmon`、`tshark`、`netsh wfp capture`、PowerShell の NetSecurity・GroupPolicy モジュールです。GPO ストアへの規則追加には Domain Admins 相当の権限、クライアント端末と通信先のメンバーサーバー（TCP 445 待ち受け）での IPsec・ファイアウォール規則の操作やキャプチャ実行にはローカル Administrators 権限が必要です。相手先アドレスフィルターの検証には文書用の例示 IPv4 アドレス `192.0.2.10` を使います。複数の機能にまたがる症状は、[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)から確認できます。

試験用オブジェクトや一時ファイルを作成して確認する手順では、次の対象を使い、各節の末尾または第4部の完了時に片付けます。

| 試験用オブジェクト | 種類 | 作成・使用する節 | 片付ける節・方法 |
|---|---|---|---|
| `Request Authentication (File Server)` | 接続セキュリティ規則（両端） | [4.2.1節](#ch52-screen-verify-46-02-a-section)〜[4.8節](#ch52-ipsec-diagnostics) | [4.8.3節](#ch52-ipsec-diagnostics-audit)末尾で `Remove-NetIPsecRule` と SA 削除 |
| `SMB - Allow if secure` | 受信ファイアウォール規則（`srv01`） | [4.2.1節](#ch52-screen-verify-46-02-a-section)〜[4.8節](#ch52-ipsec-diagnostics) | [4.8.3節](#ch52-ipsec-diagnostics-audit)末尾で `Remove-NetFirewallRule` |
| `ad.example.com\IPsec-Example`・`Example GPO Rule` | 試験用 GPO／GPO 内規則 | [4.2.2節](#ch52-screen-verify-46-03-b-section) | [4.2.2節](#ch52-screen-verify-46-03-b-section)末尾で規則・GPO を削除し `gpupdate` |
| `ESP AES256 (File Server)` | クイックモード暗号セット（両端） | [4.6.1節](#ch52-screen-verify-46-10-a-section) | [4.6.1節](#ch52-screen-verify-46-10-a-section)末尾で既定へ戻し `Remove-NetIPsecQuickModeCryptoSet` |
| `Test-IPv4Only-Filter` | 試験用送信ファイアウォール規則 | [4.7節](#ch52-observe-ipv4-rule-filter) | [4.7節](#ch52-observe-ipv4-rule-filter)内で作成・確認直後に `Remove-NetFirewallRule` |
| `ipsec.etl`・`ipsec.pcapng` | 一時キャプチャファイル（`$env:TEMP`） | [4.5.1節](#ch52-screen-verify-46-07-a-section) | 節末尾で `Remove-Item` により削除 |

状態を変える操作ごとの影響と戻し方は、次の表のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 接続セキュリティ規則・ファイアウォール規則の作成・変更と GPO の適用 | 認証や暗号化の条件が相手と一致しない場合や `Require` に切り替えた場合、SMB や ICMP を含む対象通信が遮断されます。 | 対象を試験用の相手 IP アドレスまたは試験用 OU に限定してください。確認後は `Remove-NetIPsecRule`・`Remove-NetFirewallRule`（または元の設定への変更）と `Remove-NetIPsecMainModeSA`・`Remove-NetIPsecQuickModeSA` を実行し、組み込みの `File and Printer Sharing (SMB-In)` を無効化した場合は有効に戻して疎通の復帰を両端で確認してください。 |
| `pktmon` / `netsh wfp capture` によるキャプチャの開始 | キャプチャ中はパケットや WFP 診断イベントが記録され続けます。 | 再現直後に `pktmon stop`・`netsh wfp capture stop` を実行し、確認後に `.etl`・`.pcapng`・`wfpdiag.cab` を削除してください。 |

<a id="ch52-observe-effective-rules" name="ch52-observe-effective-rules"></a>

### 4.2 接続セキュリティ規則とその取得元を確認する

GPO に設定した認証方式と、端末の ActiveStore に現れる規則の取得元を照合します。WFAS のポリシーストアには、規則の設定を保存するストアと、端末の実効規則を表示するストアがあります（[2.2節](#ch52-effective-rules)）。

<a id="ch52-screen-verify-46-02-a-section" name="ch52-screen-verify-46-02-a-section"></a>

#### 4.2.1 接続セキュリティ規則 Request Authentication (File Server) の Authentication タブ

関連する説明：[2.2節](#ch52-effective-rules)

サーバーとクライアントの双方に互いの IPv4 アドレスを対象とした Request/Request の接続セキュリティ規則を作成し、サーバー側に「Allow the connection if it is secure」の受信ファイアウォール規則を置いたうえで、`wf.msc` の画面と PowerShell のプロパティ（`Get-NetIPsecRule`・`Get-NetFirewallSecurityFilter`）の対応を確かめます。Windows Firewall では同じポート（TCP 445）に対する複数の有効な `Allow` 規則がある場合、暗号化や認証を要求しない組み込み規則 `File and Printer Sharing (SMB-In)`（`Domain` プロファイル用の内部名は `FPS-SMB-In-TCP-NoScope`、`Private`／`Public` 用は `FPS-SMB-In-TCP`）が有効なままだと、`SMB - Allow if secure` の条件を満たさない通信でも組み込み規則側で許可され得ます。そのため、`Domain` プロファイルで `SMB - Allow if secure` の遮断動作を単独で検証する際は、`FPS-SMB-In-TCP-NoScope` の元の有効状態を変数へ控えたうえで一時無効化し（[4.5.2節](#ch52-screen-verify-46-08-b-section)のように接続セキュリティ規則単体の平文フォールバックを確かめるときだけ有効に戻し）、すべての確認を終えたあと[4.8.3節](#ch52-ipsec-diagnostics-audit)で元の状態へ戻してください。

```powershell
# サーバー（srv01）：相手クライアント IP を対象にした接続セキュリティ規則と安全な接続のみ許可する受信規則を作成
$clientIp = '<クライアントのIPv4アドレス>'
New-NetIPsecRule -DisplayName 'Request Authentication (File Server)' `
    -RemoteAddress $clientIp -InboundSecurity Request -OutboundSecurity Request | Out-Null
New-NetFirewallRule -DisplayName 'SMB - Allow if secure' `
    -Direction Inbound -Protocol TCP -LocalPort 445 -RemoteAddress $clientIp `
    -Action Allow -Authentication Required -Encryption NotRequired | Out-Null
# Domain プロファイルで平文の TCP 445 を許可する組み込み規則の元の状態を控え、一時無効化（確認完了後に 4.8.3 節で復元）
$origSmbRuleEnabled = (Get-NetFirewallRule -Name 'FPS-SMB-In-TCP-NoScope' -ErrorAction SilentlyContinue).Enabled
Disable-NetFirewallRule -Name 'FPS-SMB-In-TCP-NoScope' -ErrorAction SilentlyContinue

# クライアント端末：サーバー IP を対象にした対向の接続セキュリティ規則を作成
$serverIp = '<srv01のIPv4アドレス>'
New-NetIPsecRule -DisplayName 'Request Authentication (File Server)' `
    -RemoteAddress $serverIp -InboundSecurity Request -OutboundSecurity Request | Out-Null

# サーバー（srv01）：作成した接続セキュリティ規則と受信規則のセキュリティ条件を確認
Get-NetIPsecRule -DisplayName 'Request Authentication (File Server)' |
    Format-List DisplayName, Mode, InboundSecurity, OutboundSecurity, KeyModule
Get-NetFirewallRule -DisplayName 'SMB - Allow if secure' |
    Get-NetFirewallSecurityFilter | Format-List Authentication, Encryption, OverrideBlockRules
```

<a id="ch52-screen-verify-46-02-a" name="ch52-screen-verify-46-02-a"></a>

![画面52-10a 接続セキュリティ規則 Request Authentication (File Server) の Authentication タブ](../images/captures/VERIFY-52-02-a.png)

**画面52-10a**　接続セキュリティ規則 Request Authentication (File Server) の Authentication タブ

<a id="ch52-screen-verify-46-02-b" name="ch52-screen-verify-46-02-b"></a>

![画面52-10b 接続セキュリティ規則の Protocols and Ports タブ](../images/captures/VERIFY-52-02-b.png)

**画面52-10b**　接続セキュリティ規則の Protocols and Ports タブ

<a id="ch52-screen-verify-46-02-c" name="ch52-screen-verify-46-02-c"></a>

![画面52-10c 受信規則 SMB - Allow if secure の General タブ（Allow the connection if it is secure）](../images/captures/VERIFY-52-02-c.png)

**画面52-10c**　受信規則 SMB - Allow if secure の General タブ（Allow the connection if it is secure）

<a id="ch52-screen-verify-46-02-d" name="ch52-screen-verify-46-02-d"></a>

![画面52-10d Customize で選ぶ安全な接続の条件](../images/captures/VERIFY-52-02-d.png)

**画面52-10d**　Customize で選ぶ安全な接続の条件

[画面52-10a](#ch52-screen-verify-46-02-a)の「Authentication」タブでは「Authentication mode」が「Request inbound and outbound」（PowerShell の `InboundSecurity : Request`・`OutboundSecurity : Request`）、Method が「Default」（`KeyModule : Default`）になっています。[画面52-10b](#ch52-screen-verify-46-02-b)の「Protocols and Ports」タブでは Protocol type が「Any」、両端のポートが「All Ports」であり、ICMP を含む相手との全通信が対象になります。[画面52-10c](#ch52-screen-verify-46-02-c)の受信ファイアウォール規則では、Action が「Allow the connection if it is secure」に設定されています。そこから「Customize...」を開いた[画面52-10d](#ch52-screen-verify-46-02-d)では、「Allow the connection if it is authenticated and integrity-protected」だけがオンで、暗号化と Override block rules はオフになっています。PowerShell でこれらのセキュリティ条件を確認するには、`Get-NetFirewallRule` 単体ではなくパイプで `Get-NetFirewallSecurityFilter` を通して `Authentication : Required`・`Encryption : NotRequired`・`OverrideBlockRules : False` を取得します [[1]](#ch52-ref-1)。画面に写っている値は、次の表のとおりです。

| 画面 | 写っている項目 | 値 | 読み方 |
| --- | --- | --- | --- |
| [画面52-10a](#ch52-screen-verify-46-02-a) | Authentication mode / Method | Request inbound and outbound / Default | 認証を求めるが、必須にはしない（`Request`） |
| [画面52-10b](#ch52-screen-verify-46-02-b) | Protocol type / Endpoint 1・2 port | Any / All Ports | 相手との全通信が対象 |
| [画面52-10c](#ch52-screen-verify-46-02-c) | Action | Allow the connection if it is secure | 保護された通信だけを許可する受信規則 |
| [画面52-10d](#ch52-screen-verify-46-02-d) | 選択された条件 / Override block rules | authenticated and integrity-protected / オフ | 認証と完全性保護を条件にし、暗号化は求めない |

<a id="ch52-screen-verify-46-03-b-section" name="ch52-screen-verify-46-03-b-section"></a>

#### 4.2.2 GPO の更新前後の ActiveStore と各ポリシーストアの比較

関連する説明：[2.2節](#ch52-effective-rules)

GPO ストアに新しい接続セキュリティ規則を追加し、クライアントで `gpupdate /target:computer /force` を実行する前後の `ActiveStore`、ローカルの `PersistentStore`、および GPO ストアの内容を比較します（GPO への規則追加は試験用 OU に限定し、確認後は `Remove-NetIPsecRule -PolicyStore 'ad.example.com\IPsec-Example'` で削除します）。

```powershell
# DCまたは管理端末：試験用GPOを作成して試験用OUへリンクし、GPOストアに試験用規則を作成・確認
New-GPO -Name 'IPsec-Example' | New-GPLink -Target 'OU=Tests,DC=ad,DC=example,DC=com' | Out-Null
New-NetIPsecRule -PolicyStore 'ad.example.com\IPsec-Example' -DisplayName 'Example GPO Rule' `
    -InboundSecurity Request -OutboundSecurity Request -RemoteAddress 192.0.2.10 | Out-Null
Get-NetIPsecRule -PolicyStore 'ad.example.com\IPsec-Example' |
    Select-Object DisplayName, Enabled, PolicyStoreSourceType

# クライアント端末で更新前後のActiveStoreとPersistentStoreを比較
Get-NetIPsecRule -PolicyStore ActiveStore | Select-Object DisplayName, Enabled, PolicyStoreSourceType
gpupdate /target:computer /force
Get-NetIPsecRule -PolicyStore ActiveStore -TracePolicyStore |
    Select-Object DisplayName, Enabled, PolicyStoreSourceType, PolicyStoreSource
Get-NetIPsecRule -PolicyStore PersistentStore | Select-Object DisplayName, Enabled, PolicyStoreSourceType

# 確認後の片付け（DCまたは管理端末で試験用規則とGPOを削除し、クライアントで更新）
Remove-NetIPsecRule -PolicyStore 'ad.example.com\IPsec-Example' -DisplayName 'Example GPO Rule'
Remove-GPO -Name 'IPsec-Example'
gpupdate /target:computer /force
```

<a id="ch52-screen-verify-46-03-b" name="ch52-screen-verify-46-03-b"></a>

![画面52-11a GPO の更新の前のクライアントの ActiveStore](../images/captures/VERIFY-52-03-b.png)

**画面52-11a**　GPO の更新の前のクライアントの ActiveStore

<a id="ch52-screen-verify-46-03-c" name="ch52-screen-verify-46-03-c"></a>

![画面52-11b gpupdate の後のクライアントの ActiveStore（-TracePolicyStore で規則の出所を表示）](../images/captures/VERIFY-52-03-c.png)

**画面52-11b**　gpupdate の後のクライアントの ActiveStore（-TracePolicyStore で規則の出所を表示）

<a id="ch52-screen-verify-46-03-d" name="ch52-screen-verify-46-03-d"></a>

![画面52-11c クライアントの PersistentStore](../images/captures/VERIFY-52-03-d.png)

**画面52-11c**　クライアントの PersistentStore

<a id="ch52-screen-verify-46-03-e" name="ch52-screen-verify-46-03-e"></a>

![画面52-11d DC から確認した GPO ストア](../images/captures/VERIFY-52-03-e.png)

**画面52-11d**　DC から確認した GPO ストア

GPO に規則を作成した直後の[画面52-11a](#ch52-screen-verify-46-03-b)では、クライアントの `ActiveStore` に出ているのはローカル規則の 1行（`True`・`Local`）だけで、GPO の規則はまだ反映されていません。クライアントで `gpupdate /target:computer /force` を実行した後の[画面52-11b](#ch52-screen-verify-46-03-c)では、`ActiveStore` に GPO の規則（`GroupPolicy`）とローカルの規則（`Local`）の 2行が同時に並び、`-TracePolicyStore` を付けると `PolicyStoreSource` 列に GPO 名（`IPsec-Example`）と `PersistentStore` がそれぞれ表示されます [[1]](#ch52-ref-1)。[画面52-11c](#ch52-screen-verify-46-03-d)の `PersistentStore` にはローカル規則 1行のみ、[画面52-11d](#ch52-screen-verify-46-03-e)の GPO ストアには GPO 規則 1行のみが格納されており、両方から合成された結果が `ActiveStore` であることが確認できます。

| 状態 | `ActiveStore` に現れる規則 | `PolicyStoreSource` の見え方 |
| --- | --- | --- |
| GPO 適用前（`gpupdate` 前） | ローカル規則のみ（`Local`） | `PersistentStore` のみ表示 |
| GPO 適用後（既定：`AllowLocalIPsecRules` 未構成／`True`） | GPO 規則（`GroupPolicy`）＋ローカル規則（`Local`）が両方並ぶ | それぞれの行に GPO 名と `PersistentStore` が表示 |
| GPO でローカル規則統合をオフ（`AllowLocalIPsecRules = False`） | GPO 規則のみ（ローカル規則は `ActiveStore` から除外） | GPO 名の行だけが残り、`PersistentStore` にあるローカル規則は適用されない |

検証後は `Remove-NetIPsecRule -PolicyStore 'ad.example.com\IPsec-Example' -DisplayName 'Example GPO Rule'` で試験用規則を削除し、クライアントで `gpupdate /target:computer /force` を実行して `ActiveStore` から消えたことを確認します。

<a id="ch52-observe-ike-authentication" name="ch52-observe-ike-authentication"></a>

### 4.3 メインモード SA の認証方式を確認する

IKE と AuthIP による認証の結果を、クライアントとサーバーのメインモード SA で比較します（[2.3節](#ch52-ike-authentication)）。両側で、ローカルとリモートの識別子が対応します。

<a id="ch52-screen-verify-46-05-b-a-section" name="ch52-screen-verify-46-05-b-a-section"></a>

#### 4.3.1 クライアントとサーバーのメインモード SA

関連する説明：[2.3節](#ch52-ike-authentication)

クライアントからサーバーの TCP 445 へ通信を発生させた直後に、両端で確立したメインモード SA の全プロパティを表示し、相手認証と鍵モジュールの結果を確かめます。

```powershell
Test-NetConnection srv01.ad.example.com -Port 445 | Select-Object ComputerName, RemotePort, TcpTestSucceeded
Get-NetIPsecMainModeSA | Format-List *
```

<a id="ch52-screen-verify-46-05-b-a" name="ch52-screen-verify-46-05-b-a"></a>

![画面52-12 クライアントのメインモード SA（Format-List * の前半）](../images/captures/VERIFY-52-05-b-a.png)

**画面52-12**　クライアントのメインモード SA（Format-List * の前半）

<a id="ch52-screen-verify-46-05-b-b" name="ch52-screen-verify-46-05-b-b"></a>

![画面52-13 クライアントのメインモード SA（Format-List * の後半）](../images/captures/VERIFY-52-05-b-b.png)

**画面52-13**　クライアントのメインモード SA（Format-List * の後半）

<a id="ch52-screen-verify-46-05-d" name="ch52-screen-verify-46-05-d"></a>

![画面52-14 サーバーのメインモード SA（Format-List * の前半）](../images/captures/VERIFY-52-05-d.png)

**画面52-14**　サーバーのメインモード SA（Format-List * の前半）

クライアント側（[画面52-12](#ch52-screen-verify-46-05-b-a)・[画面52-13](#ch52-screen-verify-46-05-b-b)）とサーバー側（[画面52-14](#ch52-screen-verify-46-05-d)）を比べると、`LocalEndpoint` と `RemoteEndpoint` が逆になり、`CipherAlgorithm : AES128`・`HashAlgorithm : SHA1`・`KeyModule : AuthIP`・`LifetimeSeconds : 28800`（8時間）および `InitiatorCookie`・`ResponderCookie` が一致しています。規則側の `KeyModule` は `Default` ですが、Windows 同士の交渉では `AuthIP` が優先して選ばれています [[9]](#ch52-ref-9)。なお PowerShell の `Get-NetIPsecMainModeSA` では `LocalFirstId` などが型名 `MSFT_NetIPsecIdentity` と表示されるため、具体的なコンピューター Kerberos ID を文字列で読むときは[4.8節](#ch52-ipsec-diagnostics)の `netsh advfirewall monitor show mmsa` や `wf.msc` の Monitoring 画面を併用します。

| 画面 | 項目 | 写っている値 | 読み方 |
| --- | --- | --- | --- |
| [画面52-12](#ch52-screen-verify-46-05-b-a) | `CipherAlgorithm` / `HashAlgorithm` / `GroupId` | `AES128` / `SHA1` / `None` | メインモードの暗号とハッシュ |
| [画面52-12](#ch52-screen-verify-46-05-b-a) | `KeyModule` / `LifetimeSeconds` | `AuthIP` / `28800` | 鍵モジュールは AuthIP。寿命は 8 時間 |
| [画面52-14](#ch52-screen-verify-46-05-d) | `LocalEndpoint` / `RemoteEndpoint` | `10.10.10.163` / `10.10.10.179` | サーバー側の SA に写る両端のアドレス |
| [画面52-14](#ch52-screen-verify-46-05-d) | `LocalFirstId` / `RemoteFirstId` | `MSFT_NetIPsecIdentity` | 型名だけが表示され、ID の文字列は読めない |

<a id="ch52-observe-security-associations" name="ch52-observe-security-associations"></a>

### 4.4 クイックモード SA の保護方式を確認する

クイックモード SA に表示される方向、完全性保護、暗号化の値から、どの通信がどの方式で保護されているかを確認します（[2.4節](#ch52-security-associations)）。

<a id="ch52-screen-verify-46-06-c-a-section" name="ch52-screen-verify-46-06-c-a-section"></a>

#### 4.4.1 クライアントとサーバーのクイックモード SA

関連する説明：[2.4節](#ch52-security-associations)

クライアントからサーバーの TCP 445 へ通信を発生させた直後に、クライアントとサーバーの双方でクイックモード SA の全プロパティを表示し、方向ごとの SPI と保護方式を突き合わせます。

```powershell
# クライアント端末から TCP 445 へ接続して SA を確立させた後、両端でクイックモード SA を確認
Test-NetConnection srv01.ad.example.com -Port 445 | Out-Null
Get-NetIPsecQuickModeSA | Format-List *
```

<a id="ch52-screen-verify-46-06-c-a" name="ch52-screen-verify-46-06-c-a"></a>

![画面52-15 クライアントのクイックモード SA（Format-List * の前半）](../images/captures/VERIFY-52-06-c-a.png)

**画面52-15**　クライアントのクイックモード SA（Format-List * の前半）

<a id="ch52-screen-verify-46-06-c-b" name="ch52-screen-verify-46-06-c-b"></a>

![画面52-16 クライアントのクイックモード SA（Format-List * の続き）](../images/captures/VERIFY-52-06-c-b.png)

**画面52-16**　クライアントのクイックモード SA（Format-List * の続き）

<a id="ch52-screen-verify-46-06-d-a" name="ch52-screen-verify-46-06-d-a"></a>

![画面52-17 サーバーのクイックモード SA（Format-List * の前半）](../images/captures/VERIFY-52-06-d-a.png)

**画面52-17**　サーバーのクイックモード SA（Format-List * の前半）

<a id="ch52-screen-verify-46-06-d-b" name="ch52-screen-verify-46-06-d-b"></a>

![画面52-18 サーバーのクイックモード SA（Format-List * の続き）](../images/captures/VERIFY-52-06-d-b.png)

**画面52-18**　サーバーのクイックモード SA（Format-List * の続き）

クライアント側（[画面52-15](#ch52-screen-verify-46-06-c-a)・[画面52-16](#ch52-screen-verify-46-06-c-b)）とサーバー側（[画面52-17](#ch52-screen-verify-46-06-d-a)・[画面52-18](#ch52-screen-verify-46-06-d-b)）のいずれにも `Direction : Inbound` と `Outbound` の 2本の SA があり、クライアントの送信 SPI（`3728636748`）がサーバーの受信 SPI に、サーバーの送信 SPI（`4142287808`）がクライアントの受信 SPI に一致しています。また `EncapsulationMode : Transport`・`FirstTransformType : EspAuth`・`FirstCipherAlgorithm : None`・`FirstIntegrityAlgorithm : SHA1`・`LifetimeSeconds : 3600`・`LifetimeKilobytes : 100000`・`IdleDurationSeconds : 300` となっており、既定暗号セットでは完全性保護のみの ESP（暗号化なし）が選ばれていることが確認できます。

| 画面 | 項目 | 写っている値 | 読み方 |
| --- | --- | --- | --- |
| [画面52-15](#ch52-screen-verify-46-06-c-a)・[画面52-17](#ch52-screen-verify-46-06-d-a) | `EncapsulationMode` / `Direction` | `Transport` / `Inbound` | トランスポートモードで、方向ごとに 1 本（もう 1 本は `Outbound`） |
| [画面52-15](#ch52-screen-verify-46-06-c-a)・[画面52-17](#ch52-screen-verify-46-06-d-a) | `FirstTransformType` / `FirstIntegrityAlgorithm` / `FirstCipherAlgorithm` | `EspAuth` / `SHA1` / `None` | 完全性だけを保護する ESP。暗号化なし |
| [画面52-17](#ch52-screen-verify-46-06-d-a) | `IdleDurationSeconds` / `LifetimeKilobytes` / `LifetimeSeconds` | `300` / `100000` / `3600` | アイドル 300 秒、100,000 KB、60 分 |

<a id="ch52-observe-request-and-require" name="ch52-observe-request-and-require"></a>

### 4.5 IPsec 交渉の順序と Request・Require の動作を確認する

パケットの一覧で鍵交換とデータ通信の順序を確かめます。次に、Request と Require の動作を、相手側の規則と SA の有無から比較します（[2.5節](#ch52-request-and-require)）。

<a id="ch52-screen-verify-46-07-a-section" name="ch52-screen-verify-46-07-a-section"></a>

#### 4.5.1 鍵交換と ESP のパケットの一覧（tshark）

関連する説明：[2.5節](#ch52-request-and-require)、[3.3節](#ch52-protocol-path-limits)

両端に Request/Request の規則を置き、SA がない状態から `Test-NetConnection` と共有参照を実行して `pktmon` でパケットを取得し、`tshark` で鍵交換（UDP 500）とデータ通信（TCP 445 → ESP プロトコル 50）の順序を確認します（確認後は `pktmon stop` で停止しキャプチャファイルを削除します）。

```powershell
$tshark = 'C:\Program Files\Wireshark\tshark.exe'
$etl    = Join-Path $env:TEMP 'ipsec.etl'
$pcap   = Join-Path $env:TEMP 'ipsec.pcapng'
Remove-NetIPsecMainModeSA -All -ErrorAction SilentlyContinue
Remove-NetIPsecQuickModeSA -All -ErrorAction SilentlyContinue
pktmon start --capture --comp nics --pkt-size 0 --file-name $etl
Test-NetConnection srv01.ad.example.com -Port 445 | Out-Null
Get-ChildItem '\\srv01.ad.example.com\Shares' -ErrorAction SilentlyContinue | Out-Null
pktmon stop
pktmon etl2pcap $etl --out $pcap
& $tshark -r $pcap -Y 'isakmp || esp || tcp.port == 445' | Select-Object -First 25
& $tshark -r $pcap -Y 'esp' -c 1 -O ip,esp
Remove-Item -LiteralPath $etl, $pcap -Force -ErrorAction SilentlyContinue
```

<a id="ch52-screen-verify-46-07-a" name="ch52-screen-verify-46-07-a"></a>

![画面52-19a 鍵交換と ESP のパケットの一覧（tshark）](../images/captures/VERIFY-52-07-a.png)

**画面52-19a**　鍵交換と ESP のパケットの一覧（tshark）

<a id="ch52-screen-verify-46-07-b" name="ch52-screen-verify-46-07-b"></a>

![画面52-19b 最初の ESP パケットの IP ヘッダー（tshark -O ip,esp）](../images/captures/VERIFY-52-07-b.png)

**画面52-19b**　最初の ESP パケットの IP ヘッダー（tshark -O ip,esp）

[画面52-19a](#ch52-screen-verify-46-07-a)では、フレーム 1〜3 が TCP 445 の 3 ウェイハンドシェイク（平文）で、直後のフレーム 4〜6・21・22・72〜75 が UDP 500 の鍵交換です（フレーム 4 が `Identity Protection (Main Mode)`、5 以降の `Unknown 243`・`244` は Microsoft の AuthIP ペイロードです）。Request 構成では平文を送りながら並行して交渉を進めるため [[10]](#ch52-ref-10)、この TCP 接続はフレーム 7〜9 で平文のまま閉じています。約 0.53秒後のフレーム 75 で交渉が完了すると、後続の通信（フレーム 91 以降）はすべて `ESP` パケットへ切り替わり、TCP 445 のヘッダー自体がカプセル化されます。[画面52-19b](#ch52-screen-verify-46-07-b)は最初の ESP パケット（フレーム 91）の展開表示で、IP ヘッダーの `Protocol` が `ESP (50)`、`ESP SPI` が `0x4b379da6`、`ESP Sequence` が `1` であることが確認できます（NAT を経由していないため UDP 4500 は使われていません）。

| 画面 | フレーム | 写っている内容 | 読み方 |
| --- | --- | --- | --- |
| [画面52-19a](#ch52-screen-verify-46-07-a) | 1〜3 | TCP 445 の SYN、SYN/ACK、ACK | 最初の接続は平文 |
| [画面52-19a](#ch52-screen-verify-46-07-a) | 4〜6、21、22、72〜75 | `IKE`（`Identity Protection (Main Mode)`、`Unknown 243`・`244`） | UDP 500 の鍵交換 |
| [画面52-19a](#ch52-screen-verify-46-07-a) | 91 以降 | `ESP`（`SPI=0x4b379da6`、`SPI=0xea511e54`） | 後続の通信は ESP に切り替わる |
| [画面52-19b](#ch52-screen-verify-46-07-b) | 91 | `Protocol : ESP (50)`、`ESP SPI`、`ESP Sequence : 1` | 最初の ESP パケットのヘッダー |

<a id="ch52-screen-verify-46-08-b-section" name="ch52-screen-verify-46-08-b-section"></a>

#### 4.5.2 相手に規則がないときの Request と Require の比較

関連する説明：[2.5節](#ch52-request-and-require)

接続セキュリティ規則だけの動作を比べるため、受信ファイアウォール規則 `SMB - Allow if secure` を一時的に無効にし、`Domain` プロファイル用の組み込み規則 `File and Printer Sharing (SMB-In)`（`FPS-SMB-In-TCP-NoScope`）を有効にして通常の平文 TCP 445 が通る状態にします。そのうえで、次の 3つの場合の接続結果とメインモード SA を比べます。クライアント側の規則を無効にしてサーバー側を `Request` にした場合、同じ状態でサーバー側を `Require` にした場合、クライアント側の規則を有効に戻した場合です（相手アドレスを試験端末だけに絞った規則で実施し、確認後は規則と SA を元の状態へ戻してください）。

```powershell
# サーバー（srv01）：SMB - Allow if secure を一時無効化し、組み込みの File and Printer Sharing (SMB-In) を有効にして既存 SA を消去
Disable-NetFirewallRule -DisplayName 'SMB - Allow if secure'
Enable-NetFirewallRule -Name 'FPS-SMB-In-TCP-NoScope' -ErrorAction SilentlyContinue
Remove-NetIPsecMainModeSA -All -ErrorAction SilentlyContinue
Remove-NetIPsecQuickModeSA -All -ErrorAction SilentlyContinue

# 手順 1：クライアント端末で規則を無効化して接続し、サーバー（srv01）で SA が空かつ Request であることを確認（画面52-20a）
# （クライアント端末で実行）
Disable-NetIPsecRule -DisplayName 'Request Authentication (File Server)'
Test-NetConnection srv01.ad.example.com -Port 445 | Select-Object ComputerName, RemotePort, TcpTestSucceeded
# （srv01 で実行：画面52-20a）
Get-NetIPsecMainModeSA
Get-NetIPsecRule -DisplayName 'Request Authentication (File Server)' |
    Format-List DisplayName, Enabled, InboundSecurity, OutboundSecurity

# 手順 2：サーバー（srv01）で InboundSecurity を Require に変更し、クライアント端末から待機時間と接続失敗を確認（画面52-20b）
# （srv01 で実行）
Set-NetIPsecRule -DisplayName 'Request Authentication (File Server)' -InboundSecurity Require
# （クライアント端末で実行：画面52-20b）
Measure-Command { $r = Test-NetConnection srv01.ad.example.com -Port 445 -WarningAction SilentlyContinue } | Select-Object TotalSeconds
Test-NetConnection srv01.ad.example.com -Port 445

# 手順 3：クライアント端末で規則を再び有効化して接続し、サーバー（srv01）でメインモード SA 成立を確認（画面52-20c）
# （クライアント端末で実行）
Enable-NetIPsecRule -DisplayName 'Request Authentication (File Server)'
Test-NetConnection srv01.ad.example.com -Port 445 | Select-Object ComputerName, RemotePort, TcpTestSucceeded
# （srv01 で実行：画面52-20c）
Get-NetIPsecMainModeSA | Format-List LocalEndpoint, RemoteEndpoint, CipherAlgorithm, HashAlgorithm, KeyModule, LifetimeSeconds
Get-NetIPsecRule -DisplayName 'Request Authentication (File Server)' |
    Format-List DisplayName, Enabled, InboundSecurity, OutboundSecurity

# 確認後の復元（srv01 で Request と受信規則を元に戻す）
Set-NetIPsecRule -DisplayName 'Request Authentication (File Server)' -InboundSecurity Request
Enable-NetFirewallRule -DisplayName 'SMB - Allow if secure'
Disable-NetFirewallRule -Name 'FPS-SMB-In-TCP-NoScope' -ErrorAction SilentlyContinue
```

<a id="ch52-screen-verify-46-08-b" name="ch52-screen-verify-46-08-b"></a>

![画面52-20a 相手に規則がないときのサーバーのメインモード SA（Request）](../images/captures/VERIFY-52-08-b.png)

**画面52-20a**　相手に規則がないときのサーバーのメインモード SA（Request）

<a id="ch52-screen-verify-46-08-c" name="ch52-screen-verify-46-08-c"></a>

![画面52-20b サーバーを Require にしたときの Test-NetConnection](../images/captures/VERIFY-52-08-c.png)

**画面52-20b**　サーバーを Require にしたときの Test-NetConnection

<a id="ch52-screen-verify-46-08-e" name="ch52-screen-verify-46-08-e"></a>

![画面52-20c 双方に規則を置いたときのサーバーのメインモード SA](../images/captures/VERIFY-52-08-e.png)

**画面52-20c**　双方に規則を置いたときのサーバーのメインモード SA

クライアントの規則を無効にした状態でサーバー側が `InboundSecurity : Request` の[画面52-20a](#ch52-screen-verify-46-08-b)では、交渉が成立しないため `Get-NetIPsecMainModeSA` は空のままですが、平文へフォールバックして TCP 445 接続自体は成功します [[11]](#ch52-ref-11)。続いてサーバー側を `InboundSecurity : Require` に変更した[画面52-20b](#ch52-screen-verify-46-08-c)では、交渉できない相手からの平文が破棄されるため [[9]](#ch52-ref-9)、約 34.3秒待機した後に TCP 445 も Ping（規則の `Protocol: Any` に ICMP も含まれるため）も `False` で失敗します。その状態でクライアント側の規則を有効に戻した[画面52-20c](#ch52-screen-verify-46-08-e)では、`AuthIP` のメインモード SA が確立して接続が成功します。

| クライアント側の規則 | サーバー側の `InboundSecurity` | 起きる動作と接続結果 | メインモード SA の状態 |
| --- | --- | --- | --- |
| 無効（OFF） | `Request`（要求） | 交渉は失敗するが平文へフォールバックし、TCP 445 接続は成功（[画面52-20a](#ch52-screen-verify-46-08-b)） | 空（SA なし） |
| 無効（OFF） | `Require`（必須） | 平文パケットが破棄され、TCP 445・Ping とも `False` で失敗するまでに約 34.3秒かかる（[画面52-20b](#ch52-screen-verify-46-08-c)） | 空（SA なし） |
| 有効（ON） | `Require`（必須） | `AuthIP` で相互認証と鍵交換が成立し、ESP 保護付きで接続成功（[画面52-20c](#ch52-screen-verify-46-08-e)） | `KeyModule : AuthIP` の SA が両端に生成 |

Request で接続できても、保護が適用されている証拠にはなりません。この比較から、Require に切り替える前に、SA が成立していることを確かめる必要があると分かります。確認が終わったら、上の復元コマンドでサーバー側の規則を `Request` と受信規則有効の状態へ戻し、不要な SA を `Remove-NetIPsecMainModeSA -All`・`Remove-NetIPsecQuickModeSA -All` で削除してください。

<a id="ch52-observe-isolation-design" name="ch52-observe-isolation-design"></a>

### 4.6 サーバー隔離の暗号化要件を確認する

サーバー隔離の例では、受信規則と暗号セットを突き合わせ、端末のクイックモード SA から実際に選ばれた暗号方式を確認します（[2.7節](#ch52-isolation-design)）。

<a id="ch52-screen-verify-46-10-a-section" name="ch52-screen-verify-46-10-a-section"></a>

#### 4.6.1 暗号セットと暗号化を必須にした受信規則（サーバー）

関連する説明：[2.7節](#ch52-isolation-design)

`ESP`・`SHA256`・`AES256` の暗号セットを作成して両端の接続セキュリティ規則に関連付け、サーバーの受信ファイアウォール規則で `Encryption = Required` を指定した場合と、暗号セットを既定（先頭 `ESP:SHA1-None`）に戻した場合の接続成否とクイックモード SA を比較します。平文を許可する組み込みの `File and Printer Sharing (SMB-In)`（`Domain` プロファイルでは `FPS-SMB-In-TCP-NoScope`）が有効なままだと暗号化なしの通信もそちらで許可されてしまうため、この確認では `FPS-SMB-In-TCP-NoScope` を無効にした状態で `SMB - Allow if secure` の遮断動作を確かめ、終了後に元へ戻してください（試験用規則で実施します）。

```powershell
# 手順 1：両端（srv01・クライアント）で AES256+SHA256 のクイックモード暗号セットを作成して規則へ関連付け、既存 SA を消去
$proposal = New-NetIPsecQuickModeCryptoProposal -Encapsulation ESP -ESPHash SHA256 -Encryption AES256
$qmSet = New-NetIPsecQuickModeCryptoSet -DisplayName 'ESP AES256 (File Server)' -Proposal $proposal
Set-NetIPsecRule -DisplayName 'Request Authentication (File Server)' -QuickModeCryptoSet $qmSet.Name
Remove-NetIPsecMainModeSA -All -ErrorAction SilentlyContinue
Remove-NetIPsecQuickModeSA -All -ErrorAction SilentlyContinue

# サーバー（srv01）：組み込みの平文 SMB 受信規則が無効であることを確認し、受信規則で暗号化を必須に変更（画面52-21a）
Disable-NetFirewallRule -Name 'FPS-SMB-In-TCP-NoScope' -ErrorAction SilentlyContinue
Set-NetFirewallRule -DisplayName 'SMB - Allow if secure' -Encryption Required
Get-NetIPsecRule -DisplayName 'Request Authentication (File Server)' | Get-NetIPsecQuickModeCryptoSet | Format-List Name, DisplayName
Get-NetIPsecQuickModeCryptoSet -DisplayName 'ESP AES256 (File Server)' | Select-Object -ExpandProperty Proposal
Get-NetFirewallRule -DisplayName 'SMB - Allow if secure' |
    Get-NetFirewallSecurityFilter | Format-List Authentication, Encryption

# 手順 2：クライアント側で疎通と成立したQuickMode SAを確認（画面52-21b）
Test-NetConnection srv01.ad.example.com -Port 445 | Format-List ComputerName, RemotePort, TcpTestSucceeded
Get-NetIPsecQuickModeSA | Format-List Direction, FirstTransformType, FirstCipherAlgorithm, FirstIntegrityAlgorithm
netsh advfirewall monitor show qmsa

# 手順 3：両端の接続セキュリティ規則を既定暗号セット（Default）へ戻して SA を消去し、暗号化必須の遮断を比較（画面52-21c）
Set-NetIPsecRule -DisplayName 'Request Authentication (File Server)' -QuickModeCryptoSet Default
Remove-NetIPsecMainModeSA -All -ErrorAction SilentlyContinue
Remove-NetIPsecQuickModeSA -All -ErrorAction SilentlyContinue
# （クライアント側で接続し、SA 成立と TCP 445 遮断を確認）
Test-NetConnection srv01.ad.example.com -Port 445 | Format-List ComputerName, RemotePort, TcpTestSucceeded
Get-NetIPsecQuickModeSA | Format-List Direction, FirstTransformType, FirstCipherAlgorithm, FirstIntegrityAlgorithm

# 確認後の復元（srv01 で受信規則の暗号化必須を戻し、両端で試験用暗号セットと SA を削除）
Set-NetFirewallRule -DisplayName 'SMB - Allow if secure' -Encryption NotRequired
Remove-NetIPsecQuickModeCryptoSet -DisplayName 'ESP AES256 (File Server)'
Remove-NetIPsecMainModeSA -All -ErrorAction SilentlyContinue
Remove-NetIPsecQuickModeSA -All -ErrorAction SilentlyContinue
```

<a id="ch52-screen-verify-46-10-a" name="ch52-screen-verify-46-10-a"></a>

![画面52-21a 暗号セットと、暗号化を必須にした受信規則（サーバー）](../images/captures/VERIFY-52-10-a.png)

**画面52-21a**　暗号セットと、暗号化を必須にした受信規則（サーバー）

<a id="ch52-screen-verify-46-10-b" name="ch52-screen-verify-46-10-b"></a>

![画面52-21b 暗号セットをそろえたときのクライアントの接続とクイックモード SA](../images/captures/VERIFY-52-10-b.png)

**画面52-21b**　暗号セットをそろえたときのクライアントの接続とクイックモード SA

<a id="ch52-screen-verify-46-10-c" name="ch52-screen-verify-46-10-c"></a>

![画面52-21c 暗号セットが既定のままで暗号化を必須にしたときの接続と SA](../images/captures/VERIFY-52-10-c.png)

**画面52-21c**　暗号セットが既定のままで暗号化を必須にしたときの接続と SA

[画面52-21a](#ch52-screen-verify-46-10-a)はサーバー側の設定確認で、接続セキュリティ規則が暗号セット `ESP AES256 (File Server)`（`Encapsulation: ESP`・`Encryption: AES256`・`EspHash: SHA256`）を参照し、受信規則の `Authentication` と `Encryption` がともに `Required` になっています。この状態でクライアントから接続した[画面52-21b](#ch52-screen-verify-46-10-b)では、`TcpTestSucceeded : True` となり、クイックモード SA の `FirstTransformType` が `EspAuthAndCipher`・`FirstCipherAlgorithm` が `AES256`・`FirstIntegrityAlgorithm` が `SHA256`（`QM Offer` は `ESP:SHA256-AES256+60min+100000kb`）となって暗号化付き通信が成立しています。

一方、両端の接続セキュリティ規則から専用暗号セットを外して既定に戻し、受信規則だけ `Encryption : Required` のまま残した[画面52-21c](#ch52-screen-verify-46-10-c)では、SA 自体は `EspAuth`・`FirstCipherAlgorithm : None`（暗号化なし）で成立しているにもかかわらず、受信ファイアウォール規則の暗号化必須条件を満たせないため約 25.2秒後に `TcpTestSucceeded : False` で遮断されています。

| 接続セキュリティ規則の暗号セット | 受信規則の `Encryption` | クイックモード SA の中身 | TCP 445 接続結果 |
| --- | --- | --- | --- |
| 既定（先頭 `ESP:SHA1-None`） | `NotRequired`（オフ） | `EspAuth`・`FirstCipherAlgorithm : None`（完全性のみ） | 成功（暗号化なし） |
| 既定（先頭 `ESP:SHA1-None`） | `Required`（オン） | `EspAuth`・`FirstCipherAlgorithm : None`（SA 自体は成立） | 約 25.2秒後に `False` で遮断（[画面52-21c](#ch52-screen-verify-46-10-c)） |
| 専用（`ESP:SHA256-AES256`） | `Required`（オン） | `EspAuthAndCipher`・`AES256`・`SHA256` | `True` で暗号化通信が成功（[画面52-21b](#ch52-screen-verify-46-10-b)） |

「SA が成立していること」と「受信規則の暗号化条件を満たしていること」は別であるため、両方を揃えて設計・確認します [[1]](#ch52-ref-1)。確認後は、受信規則の `-Encryption NotRequired`（または試験用規則と暗号セットの削除）と SA の削除で元の状態に戻します。

<a id="ch52-observe-ipv4-rule-filter" name="ch52-observe-ipv4-rule-filter"></a>

### 4.7 IPv4 アドレス指定の規則におけるアドレスフィルターの範囲を確認する

[3.4節](#ch52-interface-profiles)で説明した IPv4／IPv6 デュアルスタック環境での規則範囲を確かめるため、相手先として IPv4 アドレス（例示用の `192.0.2.10`）のみを指定した一時規則を作成し、`Get-NetFirewallAddressFilter` の格納内容を確認した直後に削除します。

```powershell
New-NetFirewallRule -DisplayName 'Test-IPv4Only-Filter' -Direction Outbound -RemoteAddress 192.0.2.10 -Action Block | Out-Null
Get-NetFirewallRule -DisplayName 'Test-IPv4Only-Filter' | Get-NetFirewallAddressFilter | Format-List LocalAddress,RemoteAddress
Remove-NetFirewallRule -DisplayName 'Test-IPv4Only-Filter'
```

<a id="ch52-screen-verify-46-12" name="ch52-screen-verify-46-12"></a>

![画面52-22 IPv4 アドレス指定規則の Get-NetFirewallAddressFilter 出力と削除](../images/captures/VERIFY-52-12.png)

**画面52-22**　IPv4 アドレス指定規則の Get-NetFirewallAddressFilter 出力と削除

[画面52-22](#ch52-screen-verify-46-12)では、`LocalAddress : Any` に対して `RemoteAddress` が `192.0.2.10`（IPv4 単一アドレス）のみになっています。接続セキュリティ規則やファイアウォール規則でこのように IPv4 アドレスだけを指定すると、[3.1.1節](#ch52-screen-verify-46-04-a-section)で見たとおり V4 の WFP 層にしかフィルターが作られないため、クライアントが DNS 名前解決で相手の IPv6（AAAA）アドレスを選んで通信した場合にはその規則の対象外になります。デュアルスタック環境では IPv6 アドレス範囲も含めるか、対象サブネット・プロファイル設計を揃えます。

<a id="ch52-ipsec-diagnostics" name="ch52-ipsec-diagnostics"></a>

### 4.8 実効規則、SA、通信の許可を順に確認する

障害の切り分けは、方針、SA、ファイアウォールの許可の順に、上流から確認します。規則が実効か、SA ができたか、ファイアウォールが通信を許可したかを、それぞれの観測点で確かめます。調べる順序を[図52-11](#figure-52-ipsec-policy-12)に示します。

<a id="figure-52-ipsec-policy-12" name="figure-52-ipsec-policy-12"></a>

![図52-11 障害の切り分けの順序](../images/52-ipsec-policy-12.png)

**図52-11**　障害の切り分けの順序

[図52-11](#figure-52-ipsec-policy-12)のとおり、切り分けは方針の適用（実効規則）、メインモード SA、クイックモード SA、ファイアウォール規則による通信の許可の順で、上流から確認します。各観測点で期待する状態が確認できれば次の段階へ進み、欠けていればその段階で該当する原因を調査します。SA がそろっていても通信が成立しない場合は、ファイアウォール規則やアプリケーション側の条件を確認します。

<a id="ch52-ipsec-diagnostics-rules" name="ch52-ipsec-diagnostics-rules"></a>

#### 4.8.1 実効規則を確認する

クライアントおよびサーバーで `ActiveStore` の接続セキュリティ規則と展開後の提案一覧を照会し、規則の `Enabled`、`Profile`、対象アドレス、方向、認証・暗号セット、取得元 GPO（`-TracePolicyStore` の `PolicyStoreSource`）が調査対象の通信と一致しているかを確かめます [[1]](#ch52-ref-1)[[6]](#ch52-ref-6)。

```powershell
Get-NetIPsecRule -PolicyStore ActiveStore -TracePolicyStore |
    Format-Table DisplayName, Enabled, Profile, InboundSecurity, OutboundSecurity, PolicyStoreSource -AutoSize
netsh advfirewall monitor show consec rule name=all
```

<a id="ch52-ipsec-diagnostics-sa" name="ch52-ipsec-diagnostics-sa"></a>

#### 4.8.2 メインモードとクイックモードの SA を確認する

次にメインモード SA とクイックモード SA を調べます。メインモード SA がないなら、相手到達性、認証、提案、証明書、時刻などを調べ、必要に応じて管理者権限の `netsh wfp capture start` → 再現 → `netsh wfp capture stop` で取得した `wfpdiag.cab` 内の `wfpdiag.xml`（末尾の `errorFrequencyTable` にある `ERROR_IPSEC_IKE_NO_CERT` など）を確認します [[6]](#ch52-ref-6)。メインモードは成立するがデータ SA がないなら保護対象とクイックモード提案を、両方あるのに通信できないならファイアウォール許可規則・グループ条件・MTU を調べます [[5]](#ch52-ref-5)[[6]](#ch52-ref-6)。

WFAS スナップイン（`wf.msc`）の Monitoring ノードおよび `netsh advfirewall monitor` コマンドを使って、通信発生前後の実効規則・メインモード SA・クイックモード SA を順に確かめます。

```powershell
# WFASのMonitoring画面を開く場合
wf.msc

# コマンドラインから実効接続セキュリティ規則（展開後の提案一覧を含む）とSAを確認する場合
netsh advfirewall monitor show consec rule name=all
netsh advfirewall monitor show mmsa
netsh advfirewall monitor show qmsa
```

<a id="ch52-screen-verify-46-09-a" name="ch52-screen-verify-46-09-a"></a>

![画面52-23a 通信の前の Main Mode の一覧（空）](../images/captures/VERIFY-52-09-a.png)

**画面52-23a**　通信の前の Main Mode の一覧（空）

<a id="ch52-screen-verify-46-09-c" name="ch52-screen-verify-46-09-c"></a>

![画面52-23b Monitoring の Connection Security Rules](../images/captures/VERIFY-52-09-c.png)

**画面52-23b**　Monitoring の Connection Security Rules

<a id="ch52-screen-verify-46-09-d" name="ch52-screen-verify-46-09-d"></a>

![画面52-23c 通信の後の Main Mode の SA](../images/captures/VERIFY-52-09-d.png)

**画面52-23c**　通信の後の Main Mode の SA

<a id="ch52-screen-verify-46-09-e" name="ch52-screen-verify-46-09-e"></a>

![画面52-23d 通信の後の Quick Mode の SA](../images/captures/VERIFY-52-09-e.png)

**画面52-23d**　通信の後の Quick Mode の SA

クライアントで `wf.msc` を開き、「Monitoring」>「Security Associations」>「Main Mode」を選ぶと、通信発生前は[画面52-23a](#ch52-screen-verify-46-09-a)のように一覧が空（`There are no items to show in this view.`）です。一方、「Monitoring」>「Connection Security Rules」（[画面52-23b](#ch52-screen-verify-46-09-c)）には、現在のプロファイルで有効な実効規則（Profile=All、Endpoint 2=サーバー IP、1st Authentication Methods=`Computer (Kerberos V5)`）が表示されます。`netsh advfirewall monitor show consec rule name=all` を実行すると、`Default` に展開される具体的な提案一覧（`MainModeSecMethods: DHGroup2-AES128-SHA1,...`、`QuickModeSecMethods: ESP:SHA1-None+60min+100000kb,...`）も確認できます [[6]](#ch52-ref-6)。

クライアントからサーバーの TCP 445 へ通信を起こして F5 で更新すると、Main Mode（[画面52-23c](#ch52-screen-verify-46-09-d)）に、`1st Authentication Method : Computer (Kerberos V5)`・`2nd Authentication Method : No authentication`・`Encryption : AES-CBC...`・`Integrity : SHA-1` の行が現れます。`netsh advfirewall monitor show mmsa` では、`Auth1 Local ID` に `host/<クライアントFQDN>`、`Auth1 Remote ID` に `<ドメイン>\<サーバー名>$` の識別子も表示されます。Quick Mode（[画面52-23d](#ch52-screen-verify-46-09-e)）には、`ESP Integrity : SHA-1`・`ESP Encryption : None` の行が現れます。SA はアイドルや寿命で消えるため、一覧が空であることだけで規則未適用とは判断せず、必ず対象通信を発生させた直後の状態と対応付けて確認してください。

<a id="ch52-ipsec-diagnostics-audit" name="ch52-ipsec-diagnostics-audit"></a>

#### 4.8.3 監査イベントで交渉の成否を確認する

交渉の成否は、監査ログで追えます。先に、[高度な監査ポリシー](../GLOSSARY.md#term-advanced-audit-policy)で、`Logon/Logoff`（ログオン/ログオフ）配下の `IPsec Main Mode`・`IPsec Quick Mode`・`IPsec Extended Mode` と、`Object Access`（オブジェクトアクセス）配下の `Filtering Platform Connection` の監査を有効にします。パケット破棄の `5152` も追うときは、`Filtering Platform Packet Drop` も有効にします。記録は、`eventvwr.msc`（イベントビューアー）で `Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、右ペインの `Filter Current Log...`（現在のログをフィルター）でイベント ID を指定して見ます[[16]](#ch52-ref-16)[[17]](#ch52-ref-17)。

```powershell
# 関連する高度な監査サブカテゴリの有効状態を確認
auditpol /get /subcategory:"{0CCE9218-69AE-11D9-BED3-505054503030}","{0CCE9219-69AE-11D9-BED3-505054503030}","{0CCE9226-69AE-11D9-BED3-505054503030}","{0CCE9225-69AE-11D9-BED3-505054503030}"
```

イベントビューアーの `Filter Current Log...` で XML のクエリを直接指定するときや、`Get-WinEvent` で絞り込むときは、次の XPath を使います。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```powershell
$xpath = '*[System[(EventID=4650 or EventID=4651 or EventID=4652 or EventID=4653)]]'
Get-WinEvent -LogName Security -FilterXPath $xpath -MaxEvents 5
```

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `4650` / `4651` | `Security` | `Microsoft-Windows-Security-Auditing` | 交渉相手の IP、使用した認証方式（`4650` は Kerberos など証明書以外、`4651` は証明書認証で拇印・発行元の認証局（[CA](../GLOSSARY.md#term-ca)）を含む）、暗号・ハッシュ方式 | メインモード SA が正常に確立した（拡張モード有効時は `4979`〜`4982`）[[16]](#ch52-ref-16)[[17]](#ch52-ref-17) |
| `4652` / `4653` | `Security` | `Microsoft-Windows-Security-Auditing` | 相手の IP、失敗箇所と失敗理由コード | メインモード交渉がどの理由で失敗したか（拡張モード失敗時は `4983` / `4984`）[[16]](#ch52-ref-16)[[17]](#ch52-ref-17) |
| `4654` | `Security` | `Microsoft-Windows-Security-Auditing` | 相手の IP、クイックモード提案と失敗理由 | メインモードは通ったがデータ用 SA の条件が合わず失敗した [[16]](#ch52-ref-16) |
| `5451` | `Security` | `Microsoft-Windows-Security-Auditing` | クイックモード SA の確立、プロトコル（ESP/AH）、暗号・完全性アルゴリズム | 実データ保護の SA が期待した暗号方式で成立した [[16]](#ch52-ref-16) |
| `5156` / `5157`（破棄は `5152`） | `Security` | `Microsoft-Windows-Security-Auditing` | アプリケーションパス、方向、送受信アドレス・ポート、一致した Filter Run-Time ID | SA 成立後に WFP の ALE 接続層で通信が許可（`5156`）または遮断（`5157`）されたか [[16]](#ch52-ref-16) |

第4部のすべての確認を終えたら、最初に作成した試験用の接続セキュリティ規則と受信ファイアウォール規則、および残存する SA を両端で削除し、一時無効化した組み込みの `File and Printer Sharing (SMB-In)`（`Domain` プロファイルでは `FPS-SMB-In-TCP-NoScope`）を元の状態に戻してください。

```powershell
# 両端（srv01・クライアント）で試験用の接続セキュリティ規則と SA を削除
Remove-NetIPsecRule -DisplayName 'Request Authentication (File Server)' -ErrorAction SilentlyContinue
Remove-NetIPsecMainModeSA -All -ErrorAction SilentlyContinue
Remove-NetIPsecQuickModeSA -All -ErrorAction SilentlyContinue

# サーバー（srv01）で試験用の受信ファイアウォール規則を削除し、組み込みの SMB 受信規則を 4.2.1 節で控えた元の状態へ戻す
Remove-NetFirewallRule -DisplayName 'SMB - Allow if secure' -ErrorAction SilentlyContinue
if ($null -eq $origSmbRuleEnabled -or $origSmbRuleEnabled -eq 'True') {
    Enable-NetFirewallRule -Name 'FPS-SMB-In-TCP-NoScope' -ErrorAction SilentlyContinue
}
```

<a id="ch52-summary" name="ch52-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 旧 IPsec ポリシーと現行 WFAS の接続セキュリティ規則では、複数 GPO の扱いはどう違うか | 旧モデルでは優先される 1つのポリシーしか実効になりませんが、WFAS では複数 GPO の規則とローカル規則（許可時）が合成されて ActiveStore に並びます。 | [2.2節](#ch52-effective-rules)、[3.2節](#ch52-legacy-policy) |
| ドメイン認証を使う IPsec で DC との通信まで一律に Require にすると何が起きるか | IPsec 交渉に必要な Kerberos チケットや GPO の取得自体が IPsec 未確立のため遮断され、どちらも進められない循環依存に陥ります。 | [2.3節](#ch52-ike-authentication) |
| メインモード SA とクイックモード SA はそれぞれ何を処理し、ESP があっても暗号化されていないのはどのような場合か | メインモード SA は相手認証と鍵交換チャネルを、クイックモード SA は方向ごとの実データ保護を処理します。既定の先頭提案（`ESP:SHA1-None`）のように暗号アルゴリズムが `None` の場合は完全性保護のみで暗号化は行われません。 | [2.4節](#ch52-security-associations) |
| 接続セキュリティ規則の Request／Require とファイアウォール規則の「Allow the connection if it is secure」はどう役割分担するか | 接続セキュリティ規則は鍵交渉を行うかと失敗時に平文へ戻れるかを決め、ファイアウォール規則は保護（認証や暗号化）を満たした通信だけをアプリケーションへ通すかを決めます。 | [2.5節](#ch52-request-and-require) |
| Request から Require への移行やサーバー隔離を安全に進めるには何を確認する必要があるか | 先に Request で SA の成立を確認し、DC への認証・GPO 取得の通信は必須の対象から外したうえで、暗号化必須のサーバー隔離では専用暗号セットと受信規則の `Encryption = Required` の両方をそろえます。 | [2.6節](#ch52-staged-rollout)、[2.7節](#ch52-isolation-design) |
| GPO から規則を撤去した直後でも、既存の通信が保護されたまま残ることがあるのはなぜか | ActiveStore から規則が消えても確立済みの SA は寿命まで残るため、撤去後の確認では既存接続と新規接続を分けて観測する必要があります。 | [2.8節](#ch52-rule-withdrawal) |

<a id="ch52-related" name="ch52-related"></a>

関係する章は次のとおりです。

- [第31章](31-kerberos.md#ch31-as-exchange)：既定のコンピューター認証で使う Kerberos チケットの取得と DC への到達性
- [第38章](38-security-descriptors-acls.md#ch38-descriptor-fields)：ACL の基本と、サーバー隔離の `RemoteMachine` / `RemoteUser` 条件に使う SDDL 表記
- [第42章](42-core-group-policy.md#ch42-gpo-selection)：グループポリシーの取得、優先順位、適用の順序
- [第51章](51-folder-redirection.md#ch51-share-ntfs-permissions)：[フォルダーリダイレクト](../GLOSSARY.md#term-folder-redirection)でユーザーデータの保存先が変わる条件
- [第53章](53-wireless-policy.md#ch53-overview)：無線ネットワークのプロファイルと接続時の認証
- [第57章](57-certificate-services.md#ch57-certificate-templates)：証明書認証で使うコンピューター証明書、EKU、失効確認
- [第70章](70-troubleshooting-diagnostics.md#ch70-symptom-reference)：複数機能にまたがる症状を切り分ける順序

<a id="ch52-references" name="ch52-references"></a>

## 参考資料

- [1] <a id="ch52-ref-1" name="ch52-ref-1"></a>Manage Windows Firewall with the command line。https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/configure-with-command-line
- [2] <a id="ch52-ref-2" name="ch52-ref-2"></a>Windows Firewall overview。https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/
- [3] <a id="ch52-ref-3" name="ch52-ref-3"></a>How IPSec Policy Extension Works（Windows Server 2003）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc737195(v=ws.10)
- [4] <a id="ch52-ref-4" name="ch52-ref-4"></a>IPsec Configuration（Windows Filtering Platform）。https://learn.microsoft.com/en-us/windows/win32/fwp/ipsec-configuration
- [5] <a id="ch52-ref-5" name="ch52-ref-5"></a>Get-NetIPsecMainModeSA（NetSecurity、Windows Server 2025）。https://learn.microsoft.com/en-us/powershell/module/netsecurity/get-netipsecmainmodesa?view=windowsserver2025-ps
- [6] <a id="ch52-ref-6" name="ch52-ref-6"></a>Securing End-to-End IPsec Connections by Using IKEv2 in Windows Server 2012。https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/securing-end-to-end-ipsec-connections-by-using-ikev2
- [7] <a id="ch52-ref-7" name="ch52-ref-7"></a>Network Policy Server (NPS) overview。https://learn.microsoft.com/en-us/windows-server/networking/technologies/nps/nps-top
- [8] <a id="ch52-ref-8" name="ch52-ref-8"></a>Network Access Protection（Win32）。https://learn.microsoft.com/en-us/windows/win32/nap/network-access-protection-start-page
- [9] <a id="ch52-ref-9" name="ch52-ref-9"></a>Transport Mode（Windows Filtering Platform）。https://learn.microsoft.com/en-us/windows/win32/fwp/regular-transport-mode
- [10] <a id="ch52-ref-10" name="ch52-ref-10"></a>Negotiation Discovery Transport Mode。https://learn.microsoft.com/en-us/windows/win32/fwp/negotiation-discovery-transport-mode
- [11] <a id="ch52-ref-11" name="ch52-ref-11"></a>Negotiation Discovery Transport Mode in Boundary Mode。https://learn.microsoft.com/en-us/windows/win32/fwp/negotiation-discovery-transport-mode-in-boundary-mode
- [12] <a id="ch52-ref-12" name="ch52-ref-12"></a>Windows Firewall rules。https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/rules
- [13] <a id="ch52-ref-13" name="ch52-ref-13"></a>Set-NetFirewallProfile（NetSecurity、Windows Server 2025）。https://learn.microsoft.com/en-us/powershell/module/netsecurity/set-netfirewallprofile?view=windowsserver2025-ps
- [14] <a id="ch52-ref-14" name="ch52-ref-14"></a>Domain-joined machines can't detect the domain profile。https://learn.microsoft.com/en-us/troubleshoot/windows-client/networking/domain-joined-machines-cannot-detect-domain-profile
- [15] <a id="ch52-ref-15" name="ch52-ref-15"></a>Filtering layer identifiers（Windows Filtering Platform）。https://learn.microsoft.com/en-us/windows/win32/fwp/management-filtering-layer-identifiers-
- [16] <a id="ch52-ref-16" name="ch52-ref-16"></a>Auditing（Windows Filtering Platform）。https://learn.microsoft.com/en-us/windows/win32/fwp/auditing-and-logging
- [17] <a id="ch52-ref-17" name="ch52-ref-17"></a>Audit IPsec Main Mode。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/audit-ipsec-main-mode
- [18] <a id="ch52-ref-18" name="ch52-ref-18"></a>Windows Firewall tools（Group policy processing considerations）。https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/tools
- [19] <a id="ch52-ref-19" name="ch52-ref-19"></a>Policy CSP - ADMX_GroupPolicy（CSE_IPSecurity）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy
- [20] <a id="ch52-ref-20" name="ch52-ref-20"></a>Guidance on disabling system services on Windows Server 2016 with Desktop Experience。https://learn.microsoft.com/en-us/windows-server/security/windows-services/security-guidelines-for-disabling-system-services-in-windows-server
- [21] <a id="ch52-ref-21" name="ch52-ref-21"></a>netsh ipsec。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netsh-ipsec
- [22] <a id="ch52-ref-22" name="ch52-ref-22"></a>WFP Operation（Windows Filtering Platform）。https://learn.microsoft.com/en-us/windows/win32/fwp/basic-operation
- [23] <a id="ch52-ref-23" name="ch52-ref-23"></a>Ipsec-Policy class（Active Directory Schema）。https://learn.microsoft.com/en-us/windows/win32/adschema/c-ipsecpolicy
- [24] <a id="ch52-ref-24" name="ch52-ref-24"></a>Set-NetFirewallSetting（NetSecurity、Windows Server 2025）。https://learn.microsoft.com/en-us/powershell/module/netsecurity/set-netfirewallsetting?view=windowsserver2025-ps
- [25] <a id="ch52-ref-25" name="ch52-ref-25"></a>netsh advfirewall。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netsh-advfirewall
- [26] <a id="ch52-ref-26" name="ch52-ref-26"></a>IKEEXT_CERTIFICATE_AUTHENTICATION2 structure（iketypes.h）。https://learn.microsoft.com/en-us/windows/win32/api/iketypes/ns-iketypes-ikeext_certificate_authentication2

[前の章：第51章](51-folder-redirection.md)｜[目次](../README.md#章一覧)｜[次の章：第53章](53-wireless-policy.md)
