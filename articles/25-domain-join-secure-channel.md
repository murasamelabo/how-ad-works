# ドメイン参加と Netlogon セキュアチャネルの仕組み

[前の章：第24章](24-installation-promotion.md)｜[目次](../README.md#章一覧)｜[次の章：第26章](26-virtualized-domain-controllers.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）で、Windows Server 2016・2019・2022 および Windows クライアントとの違いを含みます。

<a id="ch25-key-points" name="ch25-key-points"></a>

**この章のキーポイント**

- Windows は機械アカウントのパスワードを 30日ごとに自動更新し、[AD DS](../GLOSSARY.md#term-ad-ds) 側の `computer` オブジェクトとローカル側の [Local Security Authority](../GLOSSARY.md#term-lsa)（LSA）シークレット `$MACHINE.ACC` に現在・前回の 2世代を保持します。これにより、管理者の手作業なしで端末と[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）の相互認証を維持でき、複製が追いついていない DC でも検証できます。
- 既定では認証済みユーザー全員が `ms-DS-MachineAccountQuota` により最大10台までコンピューターを作成できます。不正なコンピューターアカウントの作成を防ぐにはクォータを 0 に引き下げ、[組織単位](../GLOSSARY.md#term-ou)（OU）単位の権限委任と KB5020276 の所有者検証を組み合わせて運用します。
- [オフラインドメイン参加](../GLOSSARY.md#term-odj)（Offline Domain Join：ODJ、プロトコル仕様 Offline Domain Join Protocol：MS-ODJ）で `djoin.exe /provision` が書き出すプロビジョニングファイルには、初期のコンピューター アカウントのパスワードが平文相当の形で含まれます。通常の構成ファイルではなく秘密情報として保護し、適用後は速やかに削除してください。
- [Netlogon セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)（[Netlogon](../GLOSSARY.md#term-netlogon) Remote Protocol：MS-NRPC）は CVE-2020-1472（Zerologon）以降、[Remote Procedure Call](../GLOSSARY.md#term-rpc)（RPC）の暗号化（シール）が強制されます。スナップショット復元などでコンピューター アカウントのパスワードの世代が食い違って信頼関係が壊れても、再参加せずに修復コマンドで復旧できます。

**目次**

- [1. 概要：ドメイン参加と Netlogon セキュアチャネルとは何か、2世代保持と暗号化通信のメリット](#ch25-overview)
  - [1.1 ドメイン参加と Netlogon セキュアチャネルとは何か](#ch25-join-state)
  - [1.2 コンピューター アカウントのパスワードの2世代保持と暗号化通信のメリット](#ch25-ov-why)
  - [1.3 全体像](#ch25-lifecycle)
- [2. 基本：ドメイン参加と Netlogon セキュアチャネルを成り立たせる仕組み](#ch25-basics)
  - [2.1 オンラインドメイン参加と作成される状態](#ch25-online-join)
  - [2.2 参加権限の委任と既存アカウント再利用の保護](#ch25-join-delegation)
  - [2.3 オフラインドメイン参加の仕組み](#ch25-offline-join)
  - [2.4 Netlogon セキュアチャネルの確立と RPC シール強制](#ch25-secure-channel)
  - [2.5 コンピューター アカウントのパスワードの自動更新と信頼関係が壊れたときの復旧](#ch25-password-rotation)
  - [2.6 状態の確認に使う値とコマンド](#ch25-observations)
- [3. 詳細：MS-NRPC・MS-ODJ の内部仕様と Windows Server 2025 のパスワード保護](#ch25-details)
  - [3.1 MS-NRPC の認証子計算・ネゴシエーションと RPC 保護](#ch25-nrpc-internals)
  - [3.2 Windows Server 2025 のパスワード保護と NetSetup.LOG](#ch25-ws2025-join-hardening)
  - [3.3 MS-ODJ プロビジョニングパッケージの内部構造](#ch25-odj-structure)
  - [3.4 OS バージョン間の違いとセキュリティ更新の推移](#ch25-version-differences)
  - [3.5 設定値・既定値・上限の一覧](#ch25-reference-values)
- [4. 実機で確かめる：参加クォータ・セキュアチャネル・オフライン参加の動作](#ch25-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch25-ho-tools)
  - [4.2 ms-DS-MachineAccountQuota の既定値を確認する](#ch25-observe-quota)
  - [4.3 セキュアチャネルの状態と接続先 DC を確認する](#ch25-observe-secure-channel)
  - [4.4 コンピューターオブジェクトの userAccountControl・暗号化の種類・パスワード更新日時を確認する](#ch25-observe-computer-attrs)
  - [4.5 djoin.exe によるオフライン参加の事前作成と後片付けを確認する](#ch25-observe-odj)
  - [4.6 Netlogon\Parameters の保護・更新パラメーターを確認する](#ch25-observe-netlogon-params)
  - [4.7 DC ロケーターの強制再探索とセキュアチャネル検証を確認する](#ch25-observe-dc-locator-verify)
  - [4.8 クォータと自動更新設定の変更と戻し方](#ch25-observe-on-off)
  - [4.9 ドメイン参加とセキュアチャネルの障害切り分け](#ch25-diagnosis)
- [まとめ](#ch25-summary)
- [参考資料](#ch25-references)

<a id="ch25-overview" name="ch25-overview"></a>

## 1. 概要：ドメイン参加と Netlogon セキュアチャネルとは何か、2世代保持と暗号化通信のメリット

<a id="ch25-join-state" name="ch25-join-state"></a>

### 1.1 ドメイン参加と Netlogon セキュアチャネルとは何か

昇格済みの DC が [Domain Name System](../GLOSSARY.md#term-dns)（DNS）と RPC 基盤の上でサービスを提供し始めると、メンバーサーバーやクライアント端末はドメインへ参加して認証と管理の枠組みに加わります（[第5章](05-dns-ad.md#ch05-dc-locator)、[第8章](08-rpc.md#ch08-overview)、[第24章](24-installation-promotion.md#ch24-overview)）。ドメイン参加は、AD DS 側のコンピューターオブジェクトとローカル端末側の秘密領域 `$MACHINE.ACC` に共通のコンピューター アカウントのパスワードを設定し、再起動後から DC との間で継続的な相互認証を成立させる初期構成です[[1]](#ch25-ref-1)[[7]](#ch25-ref-7)。

参加が完了した端末は、DC との間に Netlogon セキュアチャネルを確立して認証の検証や[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）の取得を続け、既定では 30日ごとにコンピューター アカウントのパスワードを自動で更新します[[1]](#ch25-ref-1)[[7]](#ch25-ref-7)。主な特徴は次のとおりです[[1]](#ch25-ref-1)[[2]](#ch25-ref-2)[[5]](#ch25-ref-5)[[7]](#ch25-ref-7)。

| 特徴 | 内容 |
|---|---|
| AD 側とローカル側の対になる構成 | AD 側の `computer` オブジェクト（`WORKSTATION_TRUST_ACCOUNT`・[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）・鍵）と、ローカル側の `$MACHINE.ACC`・ローカルグループ・DNS サフィックス・時刻同期階層（`NT5DS`）を一括で構成する |
| 2世代のコンピューター アカウントのパスワードと自動更新 | AD 側と端末側の双方で現在・前回の 2世代を保持し、端末側の Netlogon サービスが既定 30日周期で自律更新する |
| MS-NRPC による保護された通信路 | チャレンジ応答と、Advanced Encryption Standard（AES）の CFB8 モードによる暗号化（AES-CFB8）、RPC シール（暗号化）により、認証検証・特権属性証明書（PAC）検証・コンピューター アカウントのパスワードの更新を保護する |
| オンラインとオフラインの 2経路 | DC へ直接接続して構成するオンライン参加に加え、隔離環境向けに `djoin.exe` による 2段階のオフライン参加（ODJ）を備える |

ドメイン参加と Netlogon セキュアチャネルは、端末と DC の相互認証と、通信の暗号化を提供します。長期間のスナップショット巻き戻しの後は、コンピューター アカウントのパスワードの世代が食い違うことがあります。ODJ BLOB の中の初期のコンピューター アカウントのパスワードは暗号化されません[[1]](#ch25-ref-1)[[4]](#ch25-ref-4)[[5]](#ch25-ref-5)[[7]](#ch25-ref-7)。

| 保証すること | 保証しないこと |
|---|---|
| 端末と DC が共有するコンピューター アカウントのパスワードに基づき、正規のドメインメンバーであることを相互認証すること | 60日以上のスナップショット巻き戻しや Sysprep なしクローン後も、2世代のコンピューター アカウントのパスワードが一致し続けること |
| CVE-2020-1472 以降の強制保護により、暗号化（シール）されない Netlogon セキュアチャネル接続を拒否すること | 既定の `ms-DS-MachineAccountQuota = 10` のまま一般ユーザーによるコンピューター作成を禁止すること |
| KB5020276 の所有者検証により、権限のないアカウントが既存のコンピューターオブジェクトを乗っ取って再利用するのを防ぐこと | オフライン参加用のプロビジョニングファイル（ODJ BLOB）に含まれる初期のコンピューター アカウントのパスワードを自動で暗号化すること |

ドメイン参加とセキュアチャネルの仕組みは、次の作業で必要になります。

- 運用：サインイン時に「このワークステーションとプライマリドメイン間の信頼関係に失敗しました」と表示される原因を切り分け、再参加せずに修復コマンドで復旧する
- セキュリティ：`ms-DS-MachineAccountQuota` を 0 にして OU 単位の委任へ移行し、KB5020276 の再利用拒否（`0xaac`）や CVE-2020-1472 の非シール拒否（イベント 5827・5828）へ対応する
- 移行と展開：隔離セグメントや仮想マシンイメージの大量展開で ODJ を安全に設計し、Windows Server 2025 のパスワード保護の変更に備える

<a id="ch25-ov-why" name="ch25-ov-why"></a>

### 1.2 コンピューター アカウントのパスワードの2世代保持と暗号化通信のメリット

ドメイン参加と Netlogon セキュアチャネルは、2世代のコンピューター アカウントのパスワードの自動更新、RPC シール強制、権限・所有者検証を組み合わせることで、次の要件を満たします[[1]](#ch25-ref-1)[[4]](#ch25-ref-4)[[5]](#ch25-ref-5)[[7]](#ch25-ref-7)。

- 数千台から数万台のメンバー端末を、管理者の手作業なしに継続的に相互認証させ、万が一のコンピューター アカウントのパスワードが漏えいしても不正に使える期間を限定すること
- DC 間の複製遅延や短期間の電源断では認証が途切れず、一方で一般ユーザーや攻撃者による不正なコンピューター作成・既存アカウント乗っ取り・通信改ざんを防ぐこと

参加時の固定パスワードを永久に使い続ける方式では、ディスクやバックアップから鍵が漏えいしたときに再参加までなりすましを止められません[[7]](#ch25-ref-7)。また、コンピューター アカウントのパスワードを1世代だけ保持して即座に上書きする方式では、更新直後に複製がまだ届いていない別の DC へ接続すると認証に失敗します[[7]](#ch25-ref-7)。さらに、非暗号化の RPC チャネルや所有者検証なしの再利用を許す従来の互換方式では、CVE-2020-1472（Zerologon）による認証偽装や CVE-2022-38042 による既存アカウント乗っ取りを防げないため、セキュリティ更新で移行期間用の互換設定が撤去されました[[4]](#ch25-ref-4)[[5]](#ch25-ref-5)。

現在の Windows では、AD 側とローカル側で現在・前回の 2世代を保持して端末主導で 30日ごとに自動更新し、MS-NRPC に AES-CFB8 と RPC シールを強制します[[1]](#ch25-ref-1)[[5]](#ch25-ref-5)[[7]](#ch25-ref-7)。また、展開時の権限管理は、クォータの 0 化と OU への委任による作成権限の制限と、KB5020276 の所有者検証による再利用の保護という 2層で構成されます[[4]](#ch25-ref-4)[[6]](#ch25-ref-6)。

例外として、展開時に DC へ直接到達できない隔離環境向けには、事前に AD 側でプロビジョニングファイル（ODJ BLOB）を生成して対象端末へ注入するオフライン参加（ODJ）が用意されています[[2]](#ch25-ref-2)[[3]](#ch25-ref-3)。ただし、BLOB には初期のコンピューター アカウントのパスワードが平文相当で含まれるため、通常の構成ファイルとは切り離して厳重に搬送・削除する必要があります[[2]](#ch25-ref-2)[[3]](#ch25-ref-3)。

この設計では、次の5つの課題が生じます。

| 課題 | 求められること | 主な仕組み |
|---|---|---|
| AD 側とローカル側の初期状態の整合 | 参加時にコンピューターオブジェクト、SPN、`$MACHINE.ACC`、グループ、DNS、時刻同期を漏れなく構成する | オンラインドメイン参加の5段階（`NetJoinDomain`）と両側の構成要素 |
| 不正な端末作成と既存アカウント乗っ取りの防止 | 一般ユーザーの追加上限（`ms-DS-MachineAccountQuota`、既定10台）を 0 に変更し、事前作成アカウントの再利用を正当な権限者だけに絞る | `ms-DS-MachineAccountQuota` の 0 化、OU 委任、KB5020276 の所有者検証 |
| DC 非到達環境での安全な事前展開 | ネットワーク未接続の端末へ参加構成を注入しつつ、初期パスワードの漏えいを防ぐ | `djoin.exe` によるオフラインドメイン参加（ODJ）と BLOB 保護 |
| 参加後の通信路の改ざん・偽装防止 | メンバー端末と DC 間の認証検証・パスワード更新を暗号化と認証子連鎖で守る | MS-NRPC による Netlogon セキュアチャネル確立と RPC シール強制 |
| 鍵の鮮度維持とスナップショット復元後の不一致からの復旧 | 30日周期の自律更新を保ちつつ、2世代を超えた不一致を[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）や所属を壊さずに復旧する | 2世代保持のコンピューター アカウントのパスワードの自動更新と `Test-ComputerSecureChannel -Repair` |

<a id="ch25-lifecycle" name="ch25-lifecycle"></a>

### 1.3 全体像

ドメイン参加を終えた端末が、[DC ロケーター](../GLOSSARY.md#term-dc-locator)による探索、Netlogon セキュアチャネルの確立、30日周期のコンピューター アカウントのパスワードの自動更新を継続する流れを、[図25-1](#figure-25-domain-join-secure-channel-02)に示します[[1]](#ch25-ref-1)[[7]](#ch25-ref-7)。

<a id="figure-25-domain-join-secure-channel-02" name="figure-25-domain-join-secure-channel-02"></a>

![図25-1 ドメイン参加後に自動継続する3つのライフサイクル](../images/25-domain-join-secure-channel-02.png)

**図25-1**　ドメイン参加後に自動継続する3つのライフサイクル

[図25-1](#figure-25-domain-join-secure-channel-02)のとおり、メンバー端末は起動時と運用中にまず DC ロケーター（DNS の [SRV レコード](../GLOSSARY.md#term-srv)照会と [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）Ping）で同一サイトの DC を特定します[[1]](#ch25-ref-1)[[9]](#ch25-ref-9)[[12]](#ch25-ref-12)。続いて `$MACHINE.ACC` のコンピューター アカウントのパスワードを使って MS-NRPC による Netlogon セキュアチャネルを確立し、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）パススルー認証や PAC 検証、GPO 取得に使う認証経路を維持します。さらに端末側の Netlogon サービスが既定で 30日ごとにコンピューター アカウントのパスワードを自律更新し、AD 側の `unicodePwd` とローカル側の `$MACHINE.ACC` を同期し続けます[[7]](#ch25-ref-7)。

<a id="ch25-basics" name="ch25-basics"></a>

## 2. 基本：ドメイン参加と Netlogon セキュアチャネルを成り立たせる仕組み

<a id="ch25-online-join" name="ch25-online-join"></a>

### 2.1 オンラインドメイン参加と作成される状態

Windows コンピューターがドメインへ参加すると、DC が管理するディレクトリデータベースと参加先端末のローカル構成の双方へ、コンピューター アカウントのパスワードを共有秘密とする対になる情報が書き込まれます。[図25-2](#figure-25-domain-join-secure-channel-01)は、両側に作られる主な状態を並べたものです。[[1]](#ch25-ref-1)[[7]](#ch25-ref-7)

<a id="figure-25-domain-join-secure-channel-01" name="figure-25-domain-join-secure-channel-01"></a>

![図25-2 ドメイン参加で AD 側とローカル端末側に作られる状態](../images/25-domain-join-secure-channel-01.png)

**図25-2**　ドメイン参加で AD 側とローカル端末側に作られる状態

[図25-2](#figure-25-domain-join-secure-channel-01)では、AD 側とローカル端末側がコンピューター アカウントのパスワードを共有秘密として結び付いています。AD 側には対象コンピューターの `computer` オブジェクトが作成され、`userAccountControl` 属性にワークステーションおよびメンバーサーバーを示す `WORKSTATION_TRUST_ACCOUNT`（`0x1000`、10進数で `4096`）が設定されます。DC 自身を表す `SERVER_TRUST_ACCOUNT`（`0x2000`）とは異なるビットであり、この違いによって DC と一般メンバー端末の権限境界が区別される仕組みです。同時に、コンピューターアカウントの末尾には `$` を付けた `sAMAccountName`（例：`SRV01$`）が割り当てられ、ドメイン固有の SID が発行されます。[[1]](#ch25-ref-1)[[7]](#ch25-ref-7)

[Kerberos](../GLOSSARY.md#term-kerberos) 認証で端末上のサービスを識別するため、`servicePrincipalName` 属性には `HOST/<コンピューター名>`、`HOST/<完全修飾ドメイン名（FQDN）>`、および `RestrictedKrbHost/<コンピューター名>` と `RestrictedKrbHost/<FQDN>` の SPN が登録されます。さらに、その端末の OS が対応する Kerberos 暗号化方式を示すビットマスクが `msDS-SupportedEncryptionTypes` 属性へ記録されます。Windows Server 2025 などの現行 OS では、暗号化方式を制限する[グループポリシー](../GLOSSARY.md#term-group-policy)が未設定の場合、参加時の既定値は、RC4（`4`）・AES128（`8`）・AES256（`16`）の合計である `28`（`0x1C`）です。AES のみへ制限するポリシーでは `24`（`0x18`）になります。[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）は最も強い AES256 鍵を選んで[サービスチケット](../GLOSSARY.md#term-service-ticket)を暗号化します。[[7]](#ch25-ref-7)[[8]](#ch25-ref-8)

ローカル端末側では、LSA が管理するレジストリの秘密領域（`HKLM\SECURITY\Policy\Secrets\$MACHINE.ACC`）にドメイン SID とコンピューター アカウントのパスワードが格納されます。この値は暗号化されており、通常の管理者は直接参照できません（読み取りには `SYSTEM` 権限と LSA の復号処理を要します）。端末が起動するたびに Netlogon サービスと Kerberos パッケージがこの秘密を参照します。ローカルの [Security Accounts Manager](../GLOSSARY.md#term-sam)（SAM）データベースでは、ビルトインの `Administrators` グループへ参加先ドメインの `Domain Admins` グループが、`Users` グループへ `Domain Users` グループが自動で組み込まれます。また、プライマリ DNS サフィックスが参加先ドメインの DNS 名へ変更され、[Windows Time](../GLOSSARY.md#term-w32time) Service（W32Time）の同期種別がドメイン階層から時刻を取得する `NT5DS` へ切り替わります。[[7]](#ch25-ref-7)[[9]](#ch25-ref-9)

| 構成側 | 作成・変更される要素 | 具体的な値と役割 |
| --- | --- | --- |
| AD 側（DC） | `computer` オブジェクトと `userAccountControl` | `0x1000`（`4096`：`WORKSTATION_TRUST_ACCOUNT`）でメンバー端末として登録 |
| AD 側（DC） | `servicePrincipalName` と `msDS-SupportedEncryptionTypes` | `HOST/`・`RestrictedKrbHost/` の SPN と AES 対応ビットを登録 |
| AD 側（DC） | `unicodePwd` と `pwdLastSet` | ランダム生成されたコンピューター アカウントのパスワード（現在・前回の 2世代）と更新時刻を記録 |
| ローカル端末側 | LSA シークレット `$MACHINE.ACC` | AD 側と対になるコンピューター アカウントのパスワード（現在・前回の 2世代）とドメイン SID を保管 |
| ローカル端末側 | ローカル SAM グループ | `Administrators` に `Domain Admins`、`Users` に `Domain Users` を追加 |
| ローカル端末側 | プライマリ DNS サフィックスと W32Time | ドメイン FQDN を付与し、時刻同期を `NT5DS` ドメイン階層へ切替 |

GUI のシステムのプロパティや PowerShell の `Add-Computer` コマンドレットからオンラインでドメインへ参加すると、Windows は内部的に Win32 の `NetJoinDomain` 関数を呼び出します。リモート端末に対して管理ツールから参加を指示する場合は、Workstation Service Remote Protocol（MS-WKST）の `NetrJoinDomain2` を経由して対象端末側で同じ処理が進みます。いずれの方法を使っても、端末が DC を探してから再起動に至る流れは共通です。[図25-3](#figure-25-domain-join-secure-channel-04)に、オンライン参加の5段階を示します。[[9]](#ch25-ref-9)

<a id="figure-25-domain-join-secure-channel-04" name="figure-25-domain-join-secure-channel-04"></a>

![図25-3 オンラインドメイン参加の5段階の処理フロー](../images/25-domain-join-secure-channel-04.png)

**図25-3**　オンラインドメイン参加の5段階の処理フロー

[図25-3](#figure-25-domain-join-secure-channel-04)のとおり、参加先端末は DC 探索から再起動まで次の5段階で処理を進めます。

1. **DC 探索**：指定されたドメイン名に対して DNS の SRV レコード（`_ldap._tcp.dc._msdcs.<ドメイン名>`）を照会し、[LDAP Ping](../GLOSSARY.md#term-ldap-ping) で応答を確認して書き込み可能な DC（`DS_WRITABLE_REQUIRED`）を特定します。[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）はコンピューターオブジェクトの新規作成を受け付けないため、書き込み可能な DC が必須です。
2. **資格認証**：管理者が入力したドメイン資格情報を使い、選定した DC へ LDAP（TCP 389）および RPC 接続を確立します。この時点で DNS 解決に失敗すると `0x54b`（`ERROR_NO_SUCH_DOMAIN`）、資格情報が誤っていると `0x52e`（`ERROR_LOGON_FAILURE`）が返ります。
3. **コンピューターオブジェクトの準備**：指定した OU（未指定ならドメインの既定コンテナー `CN=Computers`）に同名の `computer` オブジェクトがあるか LDAP で検索します。存在しない場合は `sAMAccountName`（末尾 `$`）と `objectClass=computer` を指定して新規作成します。すでに存在する場合は、参加を実行した資格情報が再利用の許可条件（KB5020276 の所有者検証を含む）を満たすか検査します。
4. **コンピューター アカウントのパスワードと属性の設定**：参加先端末側でランダムな初期のコンピューター アカウントのパスワードを生成し、AD 側のコンピューターオブジェクトへ設定します。あわせて `userAccountControl` を `0x1000`（`WORKSTATION_TRUST_ACCOUNT`）へ有効化し、`dNSHostName`、`servicePrincipalName`（`HOST/`・`RestrictedKrbHost/`）、`msDS-SupportedEncryptionTypes`、`operatingSystem` などの属性を書き込みます。続いて、DNS 動的更新により自身の A／AAAA レコードを [AD 統合 DNS ゾーン](../GLOSSARY.md#term-ad-integrated-zone)へ登録します。
5. **ローカル反映と再起動**：ローカルの LSA シークレット `$MACHINE.ACC` へドメイン SID と初期のコンピューター アカウントのパスワードを書き込み、ローカル SAM の `Administrators` と `Users` グループを更新します。プライマリ DNS サフィックスと W32Time の `NT5DS` 設定を保存した時点で参加コマンドは完了を返します。これらのローカル構成は OS の再起動後に有効になり、起動時に Netlogon サービスがセキュアチャネルを確立します。[[7]](#ch25-ref-7)[[9]](#ch25-ref-9)

各段階の開始・結果・返却された Win32 エラーコードは、参加先端末の `C:\Windows\debug\NetSetup.LOG` へ時系列で追記されます。参加が途中で止まった場合でも、どの段階で失敗したかをログの末尾から正確に追跡できます。参加時に登録される `HOST/` SPN は、構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)の `sPNMappings` 属性を通じて `cifs`・`http`・`rpcss`・`wsman` など多数の既定サービスエイリアスへ自動的に対応付けられます。そのため、メンバーサーバーへファイル共有や PowerShell リモート管理で接続する際、個別に SPN を手作業で足さなくても Kerberos 認証が成立します。一方、DNS 動的更新だけが権限不足やネットワーク設定の食い違いで失敗した場合は、ドメイン参加自体は完了しても `NetSetup.LOG` に DNS 登録の警告が残り、再起動後に他機からホスト名で接続できない原因になります。[[9]](#ch25-ref-9)

さらに詳しく：[3.2 Windows Server 2025 のパスワード保護と NetSetup.LOG](#ch25-ws2025-join-hardening)

実機で確かめる：[4.4 コンピューターオブジェクトの userAccountControl・暗号化の種類・パスワード更新日時を確認する](#ch25-observe-computer-attrs)

<a id="ch25-join-delegation" name="ch25-join-delegation"></a>

### 2.2 参加権限の委任と既存アカウント再利用の保護

既定の Active Directory ドメインでは、ドメインルートオブジェクトの `ms-DS-MachineAccountQuota` 属性が `10` に設定されています。あわせて Default Domain Controllers Policy により `Authenticated Users` へ「ワークステーションをドメインに追加する」ユーザー権利（`SeMachineAccountPrivilege`）が付与されています。そのため、管理権限を持たない一般ドメインユーザーであっても、既定の `CN=Computers` コンテナーに最大10台までコンピューターオブジェクトを作成し、端末をドメインへ参加させられます。[[6]](#ch25-ref-6)

この既定値は見直す必要があります。一般ユーザーの資格情報が1件でも侵害されると、攻撃者は自身が作成者かつ所有者となる偽のコンピューターオブジェクトをドメイン内へ追加できます。作成したコンピューターオブジェクトは SPN の登録権限を持ち、別のサーバーの `msDS-AllowedToActOnBehalfOfOtherIdentity` 属性を書き換えるリソースベース制約付き委任（RBCD）や、認証強制攻撃と組み合わせた権限昇格に悪用されます（[第62章](62-security-attacks-defense-tier-model.md#ch62-overview)）。[[4]](#ch25-ref-4)[[6]](#ch25-ref-6)

[図25-4](#figure-25-domain-join-secure-channel-05)に、既定設定のリスクと推奨構成の防御境界を対比します。

<a id="figure-25-domain-join-secure-channel-05" name="figure-25-domain-join-secure-channel-05"></a>

![図25-4 参加権限の既定設定と推奨構成の防御境界](../images/25-domain-join-secure-channel-05.png)

**図25-4**　参加権限の既定設定と推奨構成の防御境界

[図25-4](#figure-25-domain-join-secure-channel-05)の推奨構成では、作成権限の制限と再利用保護の2層を組み合わせます。第1層として、ドメインルートの `ms-DS-MachineAccountQuota` を `0` へ引き下げ、作成の権限を委任されていない一般ユーザーによるコンピューター作成を遮断します。そのうえで、端末のセットアップやサーバー展開を担当する専用グループを作り、対象となる OU に対して `Create Computer objects` と `Delete Computer objects`（必要に応じて属性書き込み権限）を委任します。OU 単位の委任では `ms-DS-MachineAccountQuota` の上限を受けずに必要な台数を展開でき、管理範囲も特定 OU に限定できます（[第41章](41-administrative-delegation.md#ch41-overview)）。[[6]](#ch25-ref-6)

第2層が、既存コンピューターアカウントを再利用するときの乗っ取り防止です。以前の Windows では、同名の既存コンピューターオブジェクトに対してパスワードリセット権限などを持つアカウントが参加を実行すると、所有者が異なっていてもアカウントを再利用できました。この仕様を悪用する脆弱性（CVE-2022-38042）に対処するため、Microsoft は **KB5020276** でドメイン参加時の所有者検証を強化しました。2022年10月11日の更新で所有者の検証が始まり、2023年3月14日の更新で許可リストのポリシーが加わりました。2023年9月12日の更新で残りの検証が DC 側（認証付きの SAM RPC）に移り、2024年8月13日の更新で旧互換設定（`NetJoinLegacyAccountReuse`）の対応が終わりました。許可リストを使うには、すべてのメンバー端末と DC に 2023年9月12日以降の更新が必要です。DC で「Network access: Restrict clients allowed to make remote calls to SAM」が設定されていると、条件を満たしていても参加が `0xaac` で失敗することがあります。DC を指定して参加するときは、DC の DNS FQDN で指定してください。拒否は端末の System ログのイベント 4101（Netjoin）、許可は 4100 に記録され、DC の System ログには Directory-Services-SAM のイベント 16998 などが記録されます。[[4]](#ch25-ref-4)

KB5020276 の強制以降、既存のコンピューターオブジェクトを再利用してドメインへ参加できるのは、次のいずれかの場合に限られます。[[4]](#ch25-ref-4)

- 参加を実行するユーザーが、対象コンピューターオブジェクトの作成者（`ms-DS-CreatorSID` 属性）である
- 対象コンピューターオブジェクトが、`Domain Admins` のメンバーによって作成されている（2023年3月14日以降の更新では、`Enterprise Admins` とビルトインの `Administrators` のメンバーによって作成された場合も含む）
- 対象コンピューターオブジェクトの所有者（セキュリティ記述子の Owner）が、DC に適用するグループポリシー「Domain controller: Allow computer account re-use during domain join」（コンピューターの構成→ポリシー→Windows の設定→セキュリティの設定→ローカル ポリシー→セキュリティ オプション）の許可リストにある[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)である。許可リストには、コンピューターアカウントの作成者・所有者を追加し、参加を実行するユーザーのアカウントは追加しない

これらの条件を満たさない参加が既存のコンピューター名で試みられると、エラー `0xaac`（10進 `2732`、`NERR_AccountReuseBlockedByPolicy`：同名のアカウントが既に存在し、再利用がセキュリティ ポリシーによって拒否された）で拒否されます。移行期間用に一時提供されていたクライアント側レジストリ `NetJoinLegacyAccountReuse` も段階的な強化の過程で撤去されており、現在は所有者検証を無効化して従来の動作へ戻すことはできません。実運用でよくあるつまずきは、展開担当者 A が事前に作成したコンピューターオブジェクトを、別の担当者 B が再利用して参加させようとして `0xaac` で止まるケースです。`Domain Admins` のメンバーが作成したオブジェクトは所有者の検証を通り、あとは AD の通常の権限で成否が決まります（権限が足りないときの失敗は `0x5` です）。担当者 A が作成したオブジェクトを再利用するときは、A 自身が参加を実行するか、A を上記の許可リストへ追加してください。あわせて、DC の Security ログでイベント ID `4741`（コンピューターアカウントの作成）を監視しておくと、想定外のアカウント作成やクォータ悪用を早期に検知できます。[[4]](#ch25-ref-4)

さらに詳しく：[3.2 Windows Server 2025 のパスワード保護と NetSetup.LOG](#ch25-ws2025-join-hardening)、[3.4 OS バージョン間の違いとセキュリティ更新の推移](#ch25-version-differences)

実機で確かめる：[4.2 ms-DS-MachineAccountQuota の既定値を確認する](#ch25-observe-quota)、[4.8 クォータと自動更新設定の変更と戻し方](#ch25-observe-on-off)

<a id="ch25-offline-join" name="ch25-offline-join"></a>

### 2.3 オフラインドメイン参加の仕組み

データセンターの隔離セグメント、仮想マシンテンプレートからの大量展開、あるいはリモート拠点へ配送する端末の事前セットアップのように、展開作業の時点で対象端末が DC へ到達できない環境では、ODJ を使います。ODJ は MS-ODJ に基づき、Windows 標準の `djoin.exe` コマンドでオンライン側とオフライン側の2段階に分けて実行します。[[2]](#ch25-ref-2)[[3]](#ch25-ref-3)

[図25-5](#figure-25-domain-join-secure-channel-06)に、2段階の流れとプロビジョニングデータの扱いを示します。

<a id="figure-25-domain-join-secure-channel-06" name="figure-25-domain-join-secure-channel-06"></a>

![図25-5 オフラインドメイン参加（ODJ）の二段階フロー](../images/25-domain-join-secure-channel-06.png)

**図25-5**　オフラインドメイン参加（ODJ）の二段階フロー

[図25-5](#figure-25-domain-join-secure-channel-06)のオンライン環境では、DC と通信できる管理端末または DC 上で `djoin.exe /provision /domain <ドメイン名> /machine <コンピューター名> /savefile <ファイルパス>` を実行します。このコマンドは AD 内に新しい `computer` オブジェクトを作成し、初期のコンピューター アカウントのパスワードを生成します（`/machineou` で配置先 OU を指定でき、既存オブジェクトを再利用する場合は `/reuse` を併用します）。生成したコンピューター アカウントのパスワードはドメイン SID や DC 情報とともに Base64 テキスト形式のプロビジョニングデータ（ODJ BLOB）へ書き出され、この段階では展開対象端末とのネットワーク通信は発生しません。[[3]](#ch25-ref-3)

続くオフライン環境では、対象端末のオフライン Windows イメージ（`/windowspath <マウント先\Windows>`）または稼働中のローカル OS（`/localos`）へ `djoin.exe /requestodj /loadfile <ファイルパス> /windowspath %SystemRoot% /localos` を実行して BLOB を注入します。注入処理はローカルのレジストリへ参加予定データを書き込むだけで完了し、DC への到達性を要求しません。対象端末を再起動すると、OS 起動処理の中でローカルの LSA シークレット `$MACHINE.ACC`、ドメイン SID、プライマリ DNS サフィックスが反映され、端末が企業ネットワークへ接続した初回通信で DC と自動的に Netlogon セキュアチャネルを確立します。[[2]](#ch25-ref-2)[[3]](#ch25-ref-3)

プロビジョニングファイル（ODJ BLOB）には、AD 側へ設定された初期のコンピューター アカウントのパスワードが、平文相当の Base64 符号化 Network Data Representation（NDR）構造体として格納されているため、ODJ の運用では **BLOB の機密性**を守る必要があります。このファイルが第三者へ漏えいすると、そのコンピューターアカウントになりすましてドメインへ認証でき、攻撃者の侵入経路になります。BLOB ファイルは暗号化された通信路やアクセス権を限定した共有経由で搬送し、対象端末への適用が完了したら元ファイル・一時コピー・配布メディアから速やかに削除してください。[[2]](#ch25-ref-2)[[3]](#ch25-ref-3)

さらに詳しく：[3.3 MS-ODJ プロビジョニングパッケージの内部構造](#ch25-odj-structure)

実機で確かめる：[4.5 djoin.exe によるオフライン参加の事前作成と後片付けを確認する](#ch25-observe-odj)

<a id="ch25-secure-channel" name="ch25-secure-channel"></a>

### 2.4 Netlogon セキュアチャネルの確立と RPC シール強制

ドメイン参加後のメンバー端末と DC は、MS-NRPC（Netlogon Remote Protocol）を使ってセキュアチャネルを確立します。この通信路は、メンバー端末自身の信頼検証、NTLM パススルー認証（`NetrLogonSamLogonEx`）、PAC 検証、およびコンピューター アカウントのパスワードの自動更新（`NetrServerPasswordSet2`）に使われます。ドメイン間の信頼関係でも同じ MS-NRPC が使われます（[第29章](29-trusts.md#ch29-overview)）。[[1]](#ch25-ref-1)

[図25-6](#figure-25-domain-join-secure-channel-07)は、チャレンジ応答から保護済み RPC 通信へ移る流れを示しています。[[1]](#ch25-ref-1)[[5]](#ch25-ref-5)

<a id="figure-25-domain-join-secure-channel-07" name="figure-25-domain-join-secure-channel-07"></a>

![図25-6 Netlogon セキュアチャネルの確立と RPC シール強制](../images/25-domain-join-secure-channel-07.png)

**図25-6**　Netlogon セキュアチャネルの確立と RPC シール強制

[図25-6](#figure-25-domain-join-secure-channel-07)のとおり、セキュアチャネルは次の3段階で確立します。

1. **チャレンジ交換（`NetrServerReqChallenge`）**：メンバー端末の Netlogon サービスが 8バイトの乱数（`ClientChallenge`）を DC へ送り、DC も 8バイトの乱数（`ServerChallenge`）を返します。
2. **相互認証とフラグ合意（`NetrServerAuthenticate3`）**：双方が共有するコンピューター アカウントのパスワードと 2つの乱数からセッション鍵を導出し、暗号化した資格情報（`ClientCredential`／`ServerCredential`）を検証します。同時に `NegotiateFlags` を交換し、AES 暗号化や RPC シール対応の有無を合意します。
3. **保護済み MS-NRPC 通信**：相互認証が成立すると、セッション鍵によって RPC ペイロード全体の署名（Signing）と暗号化（Sealing）を有効にした状態で、後続のパススルー認証やパスワード更新を処理します。[[1]](#ch25-ref-1)

2020年に公表された **CVE-2020-1472（Zerologon）** は、この確立手順の設計と実装の不備を突く脆弱性でした。AES-CFB8 の初期化ベクトル（IV）がすべてゼロに固定されていたため、チャレンジと資格情報にゼロを並べて試行を繰り返すと、約256回に1回の確率で認証を突破できました。さらに、RPC シールを使わない接続から DC 自身のコンピューター アカウントのパスワードを空へ書き換えられる危険があったため、Microsoft は **KB4557222** で対策を強制しています。2020年8月の初期展開フェーズと 2021年2月の強制フェーズを経て、現在はすべての Windows および非 Windows 機器に対して RPC シール付きの Netlogon セキュアチャネルが強制されています（許可リストで許可したアカウントを除く）。2021年2月の更新以降、`FullSecureChannelProtection` レジストリ値は不要となり、サポートされません。[[5]](#ch25-ref-5)

現在サポートされているすべての更新済み DC では、RPC シールを使わない Netlogon 接続は既定で拒否され、DC の System ログにイベント ID `5827`（メンバー端末のコンピューターアカウント）または `5828`（ドメイン間の信頼アカウント）が記録されます。グループポリシー「Domain controller: Allow vulnerable Netlogon secure channel connections」で明示的に許可したアカウントだけは拒否されず、その接続にはイベント `5830`（コンピューター）または `5831`（信頼）が記録されます。古い NAS や Linux Samba メンバーなど非 Windows 機器が未保護接続しか送れない場合は、DC 側の保護を緩めるのではなく、機器側の設定やソフトウェアを更新して AES と RPC シールを有効にしてください。セキュアチャネルの状態を調べるときは、ローカルキャッシュを読む `nltest /sc_query` と、実際に DC へ検証通信を送る `nltest /sc_verify` を使い分けます。RODC のみが配置された拠点では、メンバー端末は RODC とセキュアチャネルを結べますが、30日ごとのコンピューター アカウントのパスワードの更新（`NetrServerPasswordSet2`）は書き込み可能な DC へ到達できるタイミングで実行されます。[[5]](#ch25-ref-5)[[12]](#ch25-ref-12)

さらに詳しく：[3.1 MS-NRPC の認証子計算・ネゴシエーションと RPC 保護](#ch25-nrpc-internals)

実機で確かめる：[4.3 セキュアチャネルの状態と接続先 DC を確認する](#ch25-observe-secure-channel)、[4.6 Netlogon\Parameters の保護・更新パラメーターを確認する](#ch25-observe-netlogon-params)

<a id="ch25-password-rotation" name="ch25-password-rotation"></a>

### 2.5 コンピューター アカウントのパスワードの自動更新と信頼関係が壊れたときの復旧

ドメイン参加済みの Windows 端末は、既定で30日ごとにコンピューター アカウントのパスワードを自動で更新します。コンピューター アカウントのパスワードの更新を開始するのは、DC ではなく、**メンバー端末側の Netlogon サービス**です。端末の Netlogon サービスは起動時および稼働中の定期チェックで、`HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` 配下の `MaximumPasswordAge`（既定 `30` 日）と `DisablePasswordChange`（既定 `0`：自動更新有効）を読み取ります。前回の更新から所定日数が経過すると、端末自身が最大120文字相当のランダムな新しいパスワードを生成し、確立済みのセキュアチャネル経由（`NetrServerPasswordSet2`）で DC へ送信します。[[7]](#ch25-ref-7)

[図25-7](#figure-25-domain-join-secure-channel-08)に、自動更新の2世代保持と不一致時の復旧コマンドを示します。

<a id="figure-25-domain-join-secure-channel-08" name="figure-25-domain-join-secure-channel-08"></a>

![図25-7 30日周期のコンピューター アカウントのパスワードの自動更新と復旧コマンド](../images/25-domain-join-secure-channel-08.png)

**図25-7**　30日周期のコンピューター アカウントのパスワードの自動更新と復旧コマンド

[図25-7](#figure-25-domain-join-secure-channel-08)が示すように、DC が新しいコンピューター アカウントのパスワードを受け取って `unicodePwd` を更新すると、旧パスワードは前回世代として履歴へ残ります。メンバー端末側の LSA シークレット `$MACHINE.ACC` も現在と前回の 2世代を並行して持ちます。この仕組みにより、ある DC でパスワードを更新した直後に、まだ複製が届いていない別の DC へ接続した場合でも、前回世代の鍵を使って認証を継続できます。一方、DC 側の `RefusePasswordChange` が `1` に設定されていたり、端末側の `DisablePasswordChange` が `1` に変更されていたりすると自動更新が止まり、長期運用時のセキュリティ強度が低下します。[[7]](#ch25-ref-7)

スナップショット復元や誤ったアカウントリセットによって 2世代を超えて不一致になり信頼関係が壊れた場合でも、端末をワークグループへ戻してドメインへ再参加する必要はありません。ローカル管理者アカウントで対象端末へサインインし、PowerShell またはコマンドプロンプトから次の修復コマンドを使い分けます。[[7]](#ch25-ref-7)[[11]](#ch25-ref-11)

| コマンド | 用途と前提条件 | 動作 |
| --- | --- | --- |
| `Test-ComputerSecureChannel -Repair -Credential <資格情報>` | セキュアチャネル不一致時の標準修復（PowerShell） | 検証が失敗した場合、指定したドメイン管理資格情報で AD とローカルのコンピューター アカウントのパスワードを再同期 |
| `Reset-ComputerMachinePassword -Credential <資格情報>` | `Test-ComputerSecureChannel -Repair` で直らないときのコンピューター アカウントのパスワードの再設定 | 指定した資格情報でコンピューターアカウントのパスワードを新しい値へ変更する（`-Server` で DC を指定できる）。Learn の手順では、実行後に端末を再起動する |
| `netdom resetpwd /s:<DC名> /ud:<資格情報> /pd:*` | 特定 DC を明示して修復したい場合。リモートサーバー管理ツール（RSAT）またはサーバー上で実行 | 指定 DC とローカル `$MACHINE.ACC` のコンピューター アカウントのパスワードを強制的に再設定 |

ワークグループへの脱退と再参加ではなく修復コマンドを選ぶ大きな利点は、AD 側のコンピューターオブジェクトが持つ SID・グローバル一意識別子（GUID）・セキュリティグループ所属・OU 配置・GPO 適用履歴を一切壊さずに信頼関係だけを回復できる点です。再参加を行うと、既存オブジェクトを削除して作り直した場合に SID が変わり、コンピューターアカウントに付与していた共有権限や証明書マッピングまで再構成が必要になることがあります。

<a id="ch25-broken-trust" name="ch25-broken-trust"></a>

#### 2.5.1 スナップショット復元やクローンで信頼関係が壊れる原因

ドメイン参加済み端末のサインイン時に「このワークステーションとプライマリドメイン間の信頼関係に失敗しました（The trust relationship between this workstation and the primary domain failed）」と表示されることがあります。その代表的な原因は、ローカル側の `$MACHINE.ACC` と AD 側の `unicodePwd` の不一致です。[図25-8](#figure-25-domain-join-secure-channel-03)は、通常運用とスナップショット復元後の違いを対比したものです。[[7]](#ch25-ref-7)

<a id="figure-25-domain-join-secure-channel-03" name="figure-25-domain-join-secure-channel-03"></a>

![図25-8 スナップショット復元やクローンで信頼関係が破綻する仕組み](../images/25-domain-join-secure-channel-03.png)

**図25-8**　スナップショット復元やクローンで信頼関係が破綻する仕組み

[図25-8](#figure-25-domain-join-secure-channel-03)が示すように、仮想マシン（VM）のスナップショットを 60日以上前の時点へ戻した場合、稼働中に 2回以上の自動更新が進んだ AD 側の現在・前回世代と、スナップショット時点のローカル `$MACHINE.ACC` がどちらも一致しなくなります。ドメイン参加済みの OS ディスクを Sysprep せずにクローンして 2台を同時に稼働させた場合や、AD 側でアカウントを誤ってリセットした場合も同様に鍵が食い違います[[7]](#ch25-ref-7)。

世代が一致しなくなると、端末の System ログに Netlogon のイベント ID `3210`（DC との認証失敗）や `5719`（DC とのセキュアセッションを確立できない）が記録され、DC 側の System ログには `5722`（セッション設定の認証失敗）が残ります。なお、対象のコンピューターアカウント自体がセキュリティデータベースに存在しない場合は、DC 側の System ログに `5723`（セキュリティデータベースに信頼アカウントが存在しない）が記録されます。仮想 DC 自身のスナップショット復元では、コンピューター アカウントのパスワードだけでなくデータベースの複製世代（[Invocation ID](../GLOSSARY.md#term-invocation-id) と更新シーケンス番号（USN））が破損する別の機構が関わるため、第26章で切り分けて扱います。[[7]](#ch25-ref-7)

さらに詳しく：[3.5 設定値・既定値・上限の一覧](#ch25-reference-values)

実機で確かめる：[4.6 Netlogon\Parameters の保護・更新パラメーターを確認する](#ch25-observe-netlogon-params)、[4.8 クォータと自動更新設定の変更と戻し方](#ch25-observe-on-off)

<a id="ch25-observations" name="ch25-observations"></a>

### 2.6 状態の確認に使う値とコマンド

ドメイン参加の権限設計、セキュアチャネルの健全性、コンピューター アカウントのパスワードの更新状態を調べる際に参照する主な値とコマンドは次の表のとおりです。

| 確認対象 | 値・記録が示す内容 | 主な確認手段 | 説明節 | 実機確認節 |
| --- | --- | --- | --- | --- |
| `ms-DS-MachineAccountQuota` | 一般ユーザーが作成できるコンピューター台数の上限（既定 `10`） | `Get-ADObject` | [2.2節](#ch25-join-delegation) | [4.2節](#ch25-observe-quota) |
| セキュアチャネル状態 | 端末と接続先 DC の MS-NRPC 接続成否と認証方式 | `Test-ComputerSecureChannel`、`nltest /sc_query` | [2.4節](#ch25-secure-channel) | [4.3節](#ch25-observe-secure-channel) |
| `userAccountControl`・`PasswordLastSet`・暗号化の種類 | メンバー種別（`4096`）、最終鍵更新時刻、AES 対応ビット（`28`） | `Get-ADComputer` | [2.1節](#ch25-online-join) | [4.4節](#ch25-observe-computer-attrs) |
| ODJ 事前作成オブジェクト | `djoin.exe /provision` が AD へ作成したコンピューターの状態 | `djoin.exe`、`Get-ADComputer` | [2.3節](#ch25-offline-join) | [4.5節](#ch25-observe-odj) |
| `Netlogon\Parameters` レジストリ | 30日更新周期・自動更新無効化・RPC 署名／シール・強鍵要求 | `Get-ItemProperty` | [2.4節](#ch25-secure-channel)、[3.1節](#ch25-nrpc-internals) | [4.6節](#ch25-observe-netlogon-params) |
| DC 探索結果とチャネル再検証 | 選択された DC 名・サイト・機能フラグと再認証の成否 | `nltest /dsgetdc`、`nltest /sc_verify` | [1.3節](#ch25-lifecycle)、[2.4節](#ch25-secure-channel) | [4.7節](#ch25-observe-dc-locator-verify) |
| `NetSetup.LOG`・System イベント | 参加時の `NetSetup.LOG` のエラー コード（`0x54b`・`0x5`・`0x216d`・`0xaac`）と、System ログのイベント 3210・5722・5827・5828・5830・5831 | `Get-Content`・`Get-WinEvent` | [3.2節](#ch25-ws2025-join-hardening) | [4.9節](#ch25-diagnosis) |

<a id="ch25-details" name="ch25-details"></a>

## 3. 詳細：MS-NRPC・MS-ODJ の内部仕様と Windows Server 2025 のパスワード保護

Netlogon セキュアチャネルは、MS-NRPC のセッション鍵の交換と、呼び出しごとに更新される認証子で保護されます。オフライン参加の ODJ パッケージは、MS-ODJ が定めるバイナリ構造でコンピューター アカウントのパスワードなどを運びます。

<a id="ch25-nrpc-internals" name="ch25-nrpc-internals"></a>

### 3.1 MS-NRPC の認証子計算・ネゴシエーションと RPC 保護

前提：[2.4 Netlogon セキュアチャネルの確立と RPC シール強制](#ch25-secure-channel)

MS-NRPC は、最初に一度だけ認証して終わるのではなく、セッション鍵から生成する認証子（Authenticator）をすべての RPC 呼び出しで連鎖検証し、さらにトランスポートの RPC 層でペイロード全体を暗号化（シール）する多層構造をとります。この RPC 層では認証サービス `RPC_C_AUTHN_NETLOGON`（認証サービス番号 `68`）が利用され、通常の Kerberos 認証（`RPC_C_AUTHN_GSS_KERBEROS`）とは独立して Netlogon のセッション鍵を直接用います。[図25-9](#figure-25-domain-join-secure-channel-09)に、セッション鍵の導出から RPC シール保護までの階層を示します。[[1]](#ch25-ref-1)[[5]](#ch25-ref-5)

<a id="figure-25-domain-join-secure-channel-09" name="figure-25-domain-join-secure-channel-09"></a>

![図25-9 MS-NRPC の認証子・ネゴシエーションと RPC 保護層](../images/25-domain-join-secure-channel-09.png)

**図25-9**　MS-NRPC の認証子・ネゴシエーションと RPC 保護層

[図25-9](#figure-25-domain-join-secure-channel-09)のとおり、AES がネゴシエートされた現行 Windows 環境では、セッション鍵は、共有のコンピューター アカウントのパスワードの NT ハッシュを鍵とする HMAC-SHA256 ベースの鍵導出（`ComputeSessionKeyAES`）で算出します。入力は `ClientChallenge`（8バイト）と `ServerChallenge`（8バイト）で、出力は128ビットのセッション鍵です。旧式の RC4 や DES ベースの鍵導出と異なり、SHA-256 ベースの導出によってオフライン解析への耐性が高められています。[[1]](#ch25-ref-1)

セッション鍵が求まると、クライアントは前回の資格情報（`Credential`）に現在のタイムスタンプを加算した値をセッション鍵で AES-128-CFB8 暗号化して認証子（`NETLOGON_AUTHENTICATOR`）を作成し、RPC 呼び出しごとに添付します。DC は受け取った認証子を復号してタイムスタンプと連鎖状態を検証し、一致すれば応答用の認証子（`ReturnAuthenticator`）を計算して返します。呼び出しごとに資格情報が更新されるため、単純なパケット再送（リプレイ攻撃）は検出されます。確立されたセキュアチャネルでは、認証の検証に加えて、`NetrLogonGetDomainInfo` の呼び出しで、メンバー端末の最新状態が DC へ定期報告されます。報告されるのは、`operatingSystem`・`operatingSystemVersion`・`dNSHostName`・`msDS-SupportedEncryptionTypes` などです。OS のインプレースアップグレード後に AD 側の OS 名や暗号化の種類が自動更新されるのは、この報告機構によるものです。[[1]](#ch25-ref-1)

`NetrServerAuthenticate3` でクライアントと DC が交換する `NegotiateFlags` は、双方が利用できる暗号方式と保護機能をビットマスクで表します。現行運用で特に確認対象となるフラグは次のとおりです。[[1]](#ch25-ref-1)

| ビット値（16進） | 仕様の記号と意味 | 役割と現行環境での扱い |
| --- | --- | --- |
| `0x80000000` | 記号 Z：Kerberos | セキュアチャネルの確立に SSP として Kerberos を使うことへの対応 |
| `0x40000000` | 記号 Y：Secure RPC | RPC レベルの署名・暗号化（Secure RPC）への対応 |
| `0x01000000` | 記号 W：AES | AES-128（8ビット CFB モード）と SHA-256 ベースのセッション鍵・認証子を使用（現行 Windows の標準） |
| `0x00004000` | 記号 O：強鍵 | 128ビット強鍵のネゴシエーションに対応（`RequireStrongKey = 1` に対応） |
| `0x00000004` | 記号 C：RC4 | 旧互換の RC4 暗号化への対応。AES 非対応の古い機器以外では優先されない |

メンバー端末側の `HKLM\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters` では、`RequireSignOrSeal`（既定 `1`）、`SealSecureChannel`（既定 `1`）、`RequireStrongKey`（既定 `1`）の 3つの値がクライアント側の保護動作を制御します。これらは GPO「ドメイン メンバー: セキュアチャネル データのデジタル暗号化または署名（常に）」「ドメイン メンバー: セキュアチャネル データのデジタル暗号化（可能な場合）」「ドメイン メンバー: 強力なセッション キーが必要」に対応しています。[[1]](#ch25-ref-1)[[5]](#ch25-ref-5)

一方、DC 側では CVE-2020-1472 対応の更新以降、RPC シールの使用が強制されています。DC は、RPC 認証レベル `RPC_C_AUTHN_LEVEL_PKT_PRIVACY`（暗号化＋署名）を使わない Netlogon セキュアチャネル接続を拒否します。ただし、グループポリシー「Domain controller: Allow vulnerable Netlogon secure channel connections」の許可リストで許可したアカウントの接続は、強制後も通ります。[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）を示す `domainFunctionality` や DC 自身の動作バージョンを示す `domainControllerFunctionality` の値に依存せず、更新を適用したすべての DC で有効なので、機能レベルが低い環境でも、許可リストにない非シール接続は許可されません。[[5]](#ch25-ref-5)

実機で確かめる：[4.6 Netlogon\Parameters の保護・更新パラメーターを確認する](#ch25-observe-netlogon-params)

<a id="ch25-ws2025-join-hardening" name="ch25-ws2025-join-hardening"></a>

### 3.2 Windows Server 2025 のパスワード保護と NetSetup.LOG

前提：[2.1 オンラインドメイン参加と作成される状態](#ch25-online-join)、[2.2 参加権限の委任と既存アカウント再利用の保護](#ch25-join-delegation)

従来の Windows のドメイン参加では、LDAP で `computer` オブジェクトを作成または検出した後、初期のコンピューター アカウントのパスワードを設定する工程で Server Message Block（SMB）名前付きパイプ（`\pipe\samr`）が使われてきました。このパイプ上の Security Account Manager Remote Protocol（MS-SAMR）の `SamrSetInformationUser2` がパスワードを書き込む方式です。この古い経路は SMB セッション鍵に基づく RC4 暗号化に依存する場面があり、ネットワーク上の盗聴やダウングレード攻撃を受けやすい経路でした。[[8]](#ch25-ref-8)[[10]](#ch25-ref-10)

Windows Server 2025 では、パスワードの保護と既定の暗号要件が次のように変わりました。[[8]](#ch25-ref-8)

- コンピューターアカウント作成時の既定パスワードはランダム生成へ移行しました。Windows Server 2025 の DC は、コンピューター名と同じ既定パスワードの設定を拒否します。
- Active Directory 管理センター（ADAC）と Active Directory ユーザーとコンピューター（ADUC）での Windows 2000 以前互換アカウントの作成は廃止されました。
- DC に対するリモートの SAM RPC パスワード変更では、AES 暗号化を用いる `SamrUnicodeChangePasswordUser4` が既定で受け入れられ、古い `SamrChangePasswordUser`・`SamrOemChangePasswordUser2`・`SamrUnicodeChangePasswordUser2` は既定でブロックされます。
- KDC は既定で RC4 による [Ticket Granting Ticket](../GLOSSARY.md#term-tgt)（TGT）発行を行わなくなりました。参加から運用まで AES ベースで完結させるには、クライアント・DC 双方で AES の暗号化の種類が有効であることが前提になります。

仕様側では、`[MS-SAMR]` が `SamrSetInformationUser2` の `UserInternal7Information`／`UserInternal8Information` や `SamrUnicodeChangePasswordUser4` で、RC4 に代わる AES 暗号化形式（`SAMPR_ENCRYPTED_PASSWORD_AES`）を用いる経路を定義しています。[[10]](#ch25-ref-10)[[13]](#ch25-ref-13)[図25-10](#figure-25-domain-join-secure-channel-10)に、従来方式との違いと `NetSetup.LOG` で切り分ける主要エラーコードを示します。[[8]](#ch25-ref-8)[[9]](#ch25-ref-9)

<a id="figure-25-domain-join-secure-channel-10" name="figure-25-domain-join-secure-channel-10"></a>

![図25-10 Windows Server 2025のパスワード保護と NetSetup.LOG エラー](../images/25-domain-join-secure-channel-10.png)

**図25-10**　Windows Server 2025のパスワード保護と NetSetup.LOG エラー

[図25-10](#figure-25-domain-join-secure-channel-10)に示したエラーコードは、参加先端末の `C:\Windows\debug\NetSetup.LOG` を末尾からたどって特定します。ログ内では `NetpDoDomainJoin`・`NetpDsGetDcName`・`NetpCreateComputerObjectInDs`・`NetpJoinDomainOnDs` などの内部関数が返したステータスコードを確認します。代表的なコードと原因の対応は次のとおりです。[[4]](#ch25-ref-4)[[9]](#ch25-ref-9)

| 16進コード | 10進コード | シンボル名 | 典型的な原因と確認先 |
| --- | --- | --- | --- |
| `0x54b` | `1355` | `ERROR_NO_SUCH_DOMAIN` | DNS サーバー設定誤り、SRV レコード解決失敗、TCP/UDP 53・389 の通信遮断 |
| `0x5` | `5` | `ERROR_ACCESS_DENIED` | 参加資格情報の権限不足。既存のコンピューターアカウントを再利用する参加で、そのアカウントへの書き込み権限が足りないと `ldap_modify_s failed: 0x32 0x5` が記録される[[14]](#ch25-ref-14) |
| `0x216d` | `8557` | `ERROR_DS_MACHINE_ACCOUNT_QUOTA_EXCEEDED` | 一般ユーザーのコンピューター作成上限（既定 10台、推奨 0台）に到達。クォータが `0` のときは、作成の権限を委任されていない OU を指定した参加もこのコードで失敗する（[4.8.2節](#ch25-observe-join-quota)） |
| `0x8b0` | `2224` | `NERR_UserExists` | 同名コンピューターオブジェクトがすでに存在し、新規作成フラグで衝突 |
| `0xaac` | `2732` | `NERR_AccountReuseBlockedByPolicy` | KB5020276 による既存コンピューターアカウント再利用の所有者・作成者不一致 |
| `0x52e` | `1326` | `ERROR_LOGON_FAILURE` | 参加時に指定したドメイン資格情報のユーザー名またはパスワード誤り |
| `0x57` | `87` | `ERROR_INVALID_PARAMETER` | コンピューター名の文字数超過（15文字超の NetBIOS 名）や不正文字・OU 構文誤り |

`NetSetup.LOG` には、DC ロケーターが照会したドメイン名、選定された DC のホスト名と IP アドレス、指定された OU の識別名（[DN](../GLOSSARY.md#term-dn)）、および既存アカウント再利用チェックの判定結果まで記録されます。GUI のエラーダイアログには一般的な文言しか出ない場合でも、`NetSetup.LOG` の 16進コードを読めば DNS 障害・権限不足・KB5020276 の再利用拒否を一意に切り分けられます。[[9]](#ch25-ref-9)

実機で確かめる：[4.9 ドメイン参加とセキュアチャネルの障害切り分け](#ch25-diagnosis)

<a id="ch25-odj-structure" name="ch25-odj-structure"></a>

### 3.3 MS-ODJ プロビジョニングパッケージの内部構造

前提：[2.3 オフラインドメイン参加の仕組み](#ch25-offline-join)

`djoin.exe /provision` が生成するプロビジョニングファイルは、MS-ODJ で定義された `OP_PACKAGE` 構造体を NDR でシリアライズし、UTF-16LE の Base64 テキストとして書き出したものです。証明書やポリシーの拡張データを含める場合は、Abstract Syntax Notation One（ASN.1）で符号化された X.509 証明書バイナリなどがパート内部へ格納されます。[図25-11](#figure-25-domain-join-secure-channel-11)に、`OP_PACKAGE` の内部構造を示します。[[2]](#ch25-ref-2)

<a id="figure-25-domain-join-secure-channel-11" name="figure-25-domain-join-secure-channel-11"></a>

![図25-11 MS-ODJ プロビジョニングパッケージの内部構造](../images/25-domain-join-secure-channel-11.png)

**図25-11**　MS-ODJ プロビジョニングパッケージの内部構造

[図25-11](#figure-25-domain-join-secure-channel-11)が示す `OP_PACKAGE` のパッケージヘッダーは、バージョン情報とパート配列（`OP_PACKAGE_PART_COLLECTION`）を持ち、各パートは固有の GUID（`PartType`）で種別が識別されます。ドメイン参加に必須となるパートが `ODJ_WIN7BLOB` です。`ODJ_WIN7BLOB` には次のフィールドが格納されます。[[2]](#ch25-ref-2)

- 参加先ドメインの DNS 名（`lpDomain`）および NetBIOS 名、ドメイン SID（`PolicyDnsDomainInfo.Sid`）、ドメイン GUID
- 対象コンピューターのアカウント名（`lpMachineName`）と**初期のコンピューター アカウントのパスワード（`lpMachinePassword`）**
- プロビジョニング時に参照した DC の情報（`DcInfo`：DC 名、IP アドレス、[フォレスト](../GLOSSARY.md#term-forest)名、DC サイト名、クライアントサイト名）
- ローカルポリシーの補助情報（`PolicyDnsDomainInfo`）

拡張パート（`OP_JOINPROV2`・`OP_JOINPROV3` など）は省略可能で、[証明書テンプレート](../GLOSSARY.md#term-certificate-template)（`/certtemplate`）、ルート証明機関（[CA](../GLOSSARY.md#term-ca)）証明書（`/rootcacerts`）、ローカルポリシー（`/policynames`）を追加して 1つのプロビジョニングパッケージへ同梱できます。`djoin.exe /provision` 実行時に `/downlevel` を指定すると、Windows 7 / Windows Server 2008 R2 互換の単一 `ODJ_WIN7BLOB` 形式で出力されますが、現行 OS では拡張パートを扱える `OP_PACKAGE` 形式が既定です。また、`djoin.exe /provision` の `/reuse` は、同名の既存コンピューターアカウントを再利用します（ドメイン管理者、またはそのオブジェクトの所有者の資格情報が必要です）。すでに稼働中のコンピューター名に対して実行すると、AD 側のコンピューター アカウントのパスワードが新しい値に変わり、稼働中の端末のセキュアチャネルに影響が出る可能性があります。`/reuse` は対象端末の置き換えや再展開が確定している場面に限定して使用してください。[[2]](#ch25-ref-2)[[3]](#ch25-ref-3)

`ODJ_WIN7BLOB` の `lpMachinePassword` フィールドは暗号化されずに NDR 構造体へそのまま格納されるため、Base64 テキストをデコードすれば誰でも初期のコンピューター アカウントのパスワードを抽出できます。このデータ構造が、ODJ BLOB を秘密情報として扱い、適用後に速やかに削除する運用（[2.3節](#ch25-offline-join)）の技術的な根拠です。[[2]](#ch25-ref-2)[[3]](#ch25-ref-3)

実機で確かめる：[4.5 djoin.exe によるオフライン参加の事前作成と後片付けを確認する](#ch25-observe-odj)

<a id="ch25-version-differences" name="ch25-version-differences"></a>

### 3.4 OS バージョン間の違いとセキュリティ更新の推移

前提：[2.2 参加権限の委任と既存アカウント再利用の保護](#ch25-join-delegation)、[2.4 Netlogon セキュアチャネルの確立と RPC シール強制](#ch25-secure-channel)

現行サポート対象の Windows Server 各版で、`ms-DS-MachineAccountQuota` の既定値とコンピューター アカウントのパスワードの更新周期は同じです。違いは、Windows Server 2025 が既定で拒否するコンピューター アカウントのパスワードと SAM RPC の変更です。RPC シールと所有者検証は、更新を適用した DC で強制されます。主な違いを次の表に示します。[[4]](#ch25-ref-4)[[5]](#ch25-ref-5)[[8]](#ch25-ref-8)

| 項目 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
| --- | --- | --- | --- | --- |
| `ms-DS-MachineAccountQuota` 既定値 | `10` | `10` | `10` | `10` |
| コンピューター アカウントのパスワードの自動更新周期（既定） | 30日 | 30日 | 30日 | 30日 |
| Netlogon RPC シール強制（CVE-2020-1472） | 更新適用で強制 | 更新適用で強制 | 更新適用で強制 | 更新適用で強制 |
| 既存アカウント再利用の所有者検証（KB5020276） | 更新適用で強制 | 更新適用で強制 | 更新適用で強制 | 更新適用で強制 |
| 既定のコンピューター アカウントのパスワードの拒否・リモート SAM RPC 変更の AES 化[[8]](#ch25-ref-8) | 既定拒否なし（旧 SAM RPC 許可） | 既定拒否なし（旧 SAM RPC 許可） | 既定拒否なし（旧 SAM RPC 許可） | コンピューター名と同じ既定パスワードを拒否、旧 SAM RPC を既定拒否し AES（`SamrUnicodeChangePasswordUser4`）へ移行 |
| `msDS-SupportedEncryptionTypes` の既定値（参加時） | `28`（RC4＋AES128＋AES256） | `28` | `28` | `28`（ポリシーで AES 専用化可） |

ドメイン参加と Netlogon セキュアチャネルの運用に大きな影響を与えた2つのセキュリティ更新（KB）の強制履歴を次に示します。[[4]](#ch25-ref-4)[[5]](#ch25-ref-5)

| KB・CVE | 対象機構 | 強制完了時期 | 撤去された互換設定 | 拒否時の主な記録 |
| --- | --- | --- | --- | --- |
| KB4557222（CVE-2020-1472） | Netlogon セキュアチャネルの RPC シール強制 | 2021年2月 | `FullSecureChannelProtection` レジストリ値（`0` を設定しても効かない）とイベント `5829` のログ | DC System ログ `5827`・`5828`（例外ポリシーで許可した接続は `5830`・`5831`） |
| KB5020276（CVE-2022-38042） | ドメイン参加時の既存コンピューターアカウント再利用検証 | 2022年10月11日・2023年3月14日以降、段階的に強化され、旧互換設定（`NetJoinLegacyAccountReuse`）も廃止 | クライアント側レジストリ `NetJoinLegacyAccountReuse` | `NetSetup.LOG` の `0xaac`（`2732`）および拒否エラー |

`NetJoinLegacyAccountReuse` は撤去され、`FullSecureChannelProtection = 0` も効かなくなりました。古い自動化スクリプトや非 Windows 機器でエラーが出た場合は、所有者・委任権限の整備や機器側ファームウェアの AES・RPC シール対応で解決してください。対応できない機器は、グループポリシー「Domain controller: Allow vulnerable Netlogon secure channel connections」の許可リストへ入れて一時的に許可できますが、許可したアカウントはなりすましの危険にさらされます。[[4]](#ch25-ref-4)[[5]](#ch25-ref-5)

<a id="ch25-reference-values" name="ch25-reference-values"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.1 オンラインドメイン参加と作成される状態](#ch25-online-join)、[2.2 参加権限の委任と既存アカウント再利用の保護](#ch25-join-delegation)、[2.4 Netlogon セキュアチャネルの確立と RPC シール強制](#ch25-secure-channel)、[2.5 コンピューター アカウントのパスワードの自動更新と信頼関係が壊れたときの復旧](#ch25-password-rotation)

主要な設定値、属性、レジストリ値、既定値および推奨値は次のとおりです。設計レビューやベースライン監査の基準として参照してください。

| 項目名 | 格納先・属性 | 既定値 | 推奨・運用上の目安 | 説明節 | 実機確認節 |
| --- | --- | --- | --- | --- | --- |
| `ms-DS-MachineAccountQuota` | ドメインルート属性 | `10` | `0`（OU 単位の委任へ移行） | [2.2節](#ch25-join-delegation) | [4.2節](#ch25-observe-quota)、[4.8節](#ch25-observe-on-off) |
| `userAccountControl`（メンバー端末） | `computer` オブジェクト属性 | `4096`（`0x1000`） | 変更しない（`WORKSTATION_TRUST_ACCOUNT`） | [1.1節](#ch25-join-state) | [4.4節](#ch25-observe-computer-attrs) |
| `msDS-SupportedEncryptionTypes` | `computer` オブジェクト属性 | `28`（`0x1C`） | AES 専用化時は `24`（`0x18`） | [1.1節](#ch25-join-state) | [4.4節](#ch25-observe-computer-attrs) |
| `MaximumPasswordAge` | `Netlogon\Parameters`（REG_DWORD） | `30`（日） | 既定 `30` 日を維持（グループポリシーの範囲は 0〜999 日。`0` は更新の無効化にあたり、推奨しない） | [2.5節](#ch25-password-rotation) | [4.6節](#ch25-observe-netlogon-params) |
| `DisablePasswordChange` | `Netlogon\Parameters`（REG_DWORD） | `0`（自動更新有効） | `0` を維持（`1` は原則非推奨） | [2.5節](#ch25-password-rotation) | [4.6節](#ch25-observe-netlogon-params)、[4.8節](#ch25-observe-on-off) |
| `RefusePasswordChange` | DC 側 `Netlogon\Parameters`（REG_DWORD） | 未設定（`0` 扱い） | 未設定／`0`（`1` にすると端末の更新要求を拒否） | [2.5節](#ch25-password-rotation) | [4.6節](#ch25-observe-netlogon-params) |
| `RequireSignOrSeal` | `Netlogon\Parameters`（REG_DWORD） | `1`（必須） | `1` を維持 | [2.4節](#ch25-secure-channel)、[3.1節](#ch25-nrpc-internals) | [4.6節](#ch25-observe-netlogon-params) |
| `SealSecureChannel` | `Netlogon\Parameters`（REG_DWORD） | `1`（暗号化有効） | `1` を維持 | [3.1節](#ch25-nrpc-internals) | [4.6節](#ch25-observe-netlogon-params) |
| `RequireStrongKey` | `Netlogon\Parameters`（REG_DWORD） | `1`（強鍵必須） | `1` を維持 | [3.1節](#ch25-nrpc-internals) | [4.6節](#ch25-observe-netlogon-params) |
| コンピューター アカウントのパスワードの保持世代数 | AD `unicodePwd`・LSA `$MACHINE.ACC` | 2世代（現在＋前回） | 変更不可（60日超の巻き戻しで不一致） | [2.5.1節](#ch25-broken-trust)、[2.5節](#ch25-password-rotation) | [4.4節](#ch25-observe-computer-attrs) |

<a id="ch25-hands-on" name="ch25-hands-on"></a>

## 4. 実機で確かめる：参加クォータ・セキュアチャネル・オフライン参加の動作

<a id="ch25-ho-tools" name="ch25-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

[図25-12](#figure-25-domain-join-secure-channel-12)に、本章の実機確認で使用する環境の役割構成を示します。

<a id="figure-25-domain-join-secure-channel-12" name="figure-25-domain-join-secure-channel-12"></a>

![図25-12 第4部で使用する実機確認環境の役割構成](../images/25-domain-join-secure-channel-12.png)

**図25-12**　第4部で使用する実機確認環境の役割構成

[図25-12](#figure-25-domain-join-secure-channel-12)の3台のホストの役割、使用する道具と権限の対応を次の表にまとめます。

| ホスト名（例示） | 役割 | OS | 主な確認項目と必要権限 |
| --- | --- | --- | --- |
| `dc01.ad.example.com` | ドメインコントローラー | Windows Server 2025 Datacenter | クォータ確認、コンピューター属性確認、`djoin.exe /provision`（ドメイン管理者権限） |
| `srv01.ad.example.com` | メンバーサーバー | Windows Server 2025 Datacenter | セキュアチャネル確認、`Netlogon\Parameters` 確認、DC 探索と再検証（ローカル管理者権限） |
| `jointest01`（ワークグループ） | 参加する端末 | Windows 11 | クォータが `0` のときのドメイン参加の失敗と `NetSetup.LOG` の確認（ローカル管理者権限） |

第4部の手順のうち、ディレクトリやレジストリの状態を変更する操作と元への戻し方を次の表に整理します。4.5節で作成する試験用コンピューター `ODJ-TMP01` とプロビジョニングファイルは、同じ節の末尾で直ちに削除して元の状態へ戻します。

| 節 | 状態を変える操作・試験用オブジェクト | 対象 | 影響と戻し方 |
| --- | --- | --- | --- |
| [4.3節](#ch25-observe-secure-channel) | セキュアチャネル破損状態の再現と `Test-ComputerSecureChannel -Repair` によるオンライン修復（隔離された検証用メンバー VM のみ） | 検証用メンバー VM・AD 側コンピューターパスワード | 破損状態の再現は本番・共有サーバーで行わず、隔離された検証用メンバー VM でのみ実施する。`-Repair` 実行でコンピューター アカウントのパスワードが再同期され `True` へ戻る |
| [4.5節](#ch25-observe-odj) | `djoin.exe /provision` で `ODJ-TMP01` と `C:\Windows\Temp\odj-branch01.txt` を作成 | DC（AD）と一時ファイル | 確認直後に `Remove-ADComputer ODJ-TMP01` と `Remove-Item` で削除 |
| [4.8節](#ch25-observe-on-off) | 試験用ユーザー `u-join01`・`join-user`、試験用コンピューター `JOIN-T01`（必要なら `OU=Tests`）の作成、`ms-DS-MachineAccountQuota`（`10`→`0`）と `DisablePasswordChange`（`0`→`1`）の変更と戻し、ワークグループの端末からの参加の試行 | DC（AD）、メンバーサーバー、参加する端末 | 変更前の値を控え、確認後に元の値（`10`／`0`）へ戻す。参加はクォータで拒否されるので、端末はワークグループのまま変わらない。`JOIN-T01`・`u-join01`・`join-user` は同じ小節の末尾で削除し、`OU=Tests` は準備で作ったときだけ、空であることを確かめて削除する |

<a id="ch25-observe-quota" name="ch25-observe-quota"></a>

### 4.2 ms-DS-MachineAccountQuota の既定値を確認する

[2.2節](#ch25-join-delegation)で説明した、一般ドメインユーザーが作成できるコンピューター台数の上限（`ms-DS-MachineAccountQuota`）をドメインコントローラー上で確かめます。`Get-ADDomain` でドメインルートの識別名（DistinguishedName）を取得し、`Get-ADObject` で属性値を読み取ります。

```powershell
Get-ADObject (Get-ADDomain).DistinguishedName -Properties 'ms-DS-MachineAccountQuota' |
    Format-List DistinguishedName, 'ms-DS-MachineAccountQuota'
```

実行結果を[画面25-1](#ch25-screen-verify-24-01)に示します。

<a id="ch25-screen-verify-24-01" name="ch25-screen-verify-24-01"></a>

![画面25-1 ms-DS-MachineAccountQuota の既定値確認](../images/captures/VERIFY-25-01.png)

**画面25-1**　ms-DS-MachineAccountQuota の既定値確認

| 項目 | 表示された値 | 読み方 |
| --- | --- | --- |
| `DistinguishedName` | ドメインルートの識別名 | クォータ属性は OU 単位ではなくドメインルートオブジェクトに格納される |
| `ms-DS-MachineAccountQuota` | `10` | 既定の 10台が有効な状態。本番環境では `0` へ引き下げ、OU 委任へ切り替える判断材料になる |

<a id="ch25-observe-secure-channel" name="ch25-observe-secure-channel"></a>

### 4.3 セキュアチャネルの状態と接続先 DC を確認する

[2.4節](#ch25-secure-channel)で説明した Netlogon セキュアチャネルが正常に維持されているかを、メンバーサーバー上で PowerShell の `Test-ComputerSecureChannel` と `nltest /sc_query` で確かめます。`-Verbose` を付けると、対象コンピューター名と判定の詳細メッセージが表示されます。

```powershell
Test-ComputerSecureChannel -Verbose
nltest /sc_query:ad.example.com
```

実行結果を[画面25-2](#ch25-screen-verify-24-02)に示します。

<a id="ch25-screen-verify-24-02" name="ch25-screen-verify-24-02"></a>

![画面25-2 Test-ComputerSecureChannel と nltest /sc_query の実行結果](../images/captures/VERIFY-25-02.png)

**画面25-2**　Test-ComputerSecureChannel と nltest /sc_query の実行結果

| 項目 | 表示された値 | 読み方 |
| --- | --- | --- |
| `Test-ComputerSecureChannel` の戻り値 | `True` | ローカル `$MACHINE.ACC` と AD 側のコンピューター アカウントのパスワードが一致し、セキュアチャネルが健全 |
| `Flags` | `30 HAS_IP HAS_TIMESERV` | 接続先 DC の IP 解決と時刻サービス提供フラグ |
| `Authentication Service` | `Netlogon` | MS-NRPC による Netlogon セキュアチャネルで接続中 |
| `Trusted DC Name` | 接続先 DC の FQDN | 現在チャネルを結んでいる DC のホスト名 |
| `Trusted DC Connection Status` | `Status = 0 0x0 NERR_Success` | チャネル接続にエラーがないことを示す |

続いて、ローカルの `$MACHINE.ACC` と AD 側のコンピューター アカウントのパスワードが不一致になった破損状態から、`Test-ComputerSecureChannel -Repair` でオンライン修復して `True` へ戻るまでの変化を確かめます（[2.5節](#ch25-password-rotation)）。

> [!WARNING]
> セキュアチャネル破損の再現（DC 側でのコンピューターアカウントのリセットやスナップショット巻き戻しなど）と `-Repair` の検証は、必ず他の業務へ影響しない隔離された検証用メンバー VM だけで実行してください。`-Repair` はコンピューターアカウントのパスワードをドメイン側と再設定するため、対象コンピューターオブジェクトのパスワード再設定権限を持つ資格情報が必要です。

破損状態になった検証用メンバー VM へローカル管理者でサインインし、管理者権限の PowerShell から次のコマンドを実行してください。

```powershell
# 1. 破損状態の確認：Test-ComputerSecureChannel は False、nltest /sc_verify は 0x5 ERROR_ACCESS_DENIED を返す
'Test-ComputerSecureChannel : ' + (Test-ComputerSecureChannel)
nltest /sc_verify:ad.example.com | Select-String 'Trust Verification|Connection Status'

# 2. System ログに記録された NETLOGON イベント 3210・5719 を確認する
Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'NETLOGON'; Id = 3210, 5719 } -MaxEvents 3 |
  ForEach-Object { '{0:HH:mm:ss}  Event {1}  {2}' -f $_.TimeCreated, $_.Id, ($_.Message -split '\r?\n')[0] }

# 3. 権限を持つドメイン資格情報でセキュアチャネルをオンライン修復し、True への復帰を確認する
$cred = Get-Credential
Test-ComputerSecureChannel -Repair -Credential $cred -Verbose
'Test-ComputerSecureChannel : ' + (Test-ComputerSecureChannel)
```

実行結果を[画面25-3](#ch25-screen-verify-25-13)に示します。

<a id="ch25-screen-verify-25-13" name="ch25-screen-verify-25-13"></a>

![画面25-3 セキュアチャネル破損状態（False・0x5・イベント 3210/5719）から Test-ComputerSecureChannel -Repair によるオンライン修復まで](../images/captures/VERIFY-25-13.png)

**画面25-3**　セキュアチャネル破損状態（False・0x5・イベント 3210/5719）から Test-ComputerSecureChannel -Repair によるオンライン修復まで

[画面25-3](#ch25-screen-verify-25-13)の修復前と修復後の対比から、セキュアチャネル破損時の3つの観測点と修復結果を読み取ります。

| 確認項目 | 画面の出力 | 読み方 |
| --- | --- | --- |
| `Test-ComputerSecureChannel`（修復前） | `False` | ローカルの `$MACHINE.ACC` と AD 側のコンピューター アカウントのパスワードが食い違い、認証に失敗している |
| `nltest /sc_verify` | `Trusted DC Connection Status Status = 5 0x5 ERROR_ACCESS_DENIED`・`Trust Verification Status = 5 0x5 ERROR_ACCESS_DENIED` | DC への到達自体はあるが、コンピューター資格情報の不一致でアクセス拒否（`0x5`）が返っている |
| `System` ログの `NETLOGON` イベント | `10:58:10 Event 3210`（`could not authenticate with \\DC02...`）・`10:58:10 Event 5719`（`not able to set up a secure session`）・`10:54:00 Event 3210`（`\\DC01...`） | 複数の DC に対して認証失敗（`3210`）とセキュアセッション確立失敗（`5719`）が対になって記録される |
| `Test-ComputerSecureChannel -Repair -Verbose` | `True` と `The secure channel between the local computer and the domain ... was successfully repaired.` | 指定資格情報で AD 側とローカル側のコンピューター アカウントのパスワードを再同期し、ドメイン再参加なしで修復が完了した |
| `Test-ComputerSecureChannel`（修復後） | `True` | 再同期後の検証が成功へ復帰している |

<a id="ch25-observe-computer-attrs" name="ch25-observe-computer-attrs"></a>

### 4.4 コンピューターオブジェクトの userAccountControl・暗号化の種類・パスワード更新日時を確認する

[1.1節](#ch25-join-state)と[2.1節](#ch25-online-join)で述べた参加後の AD 側属性を、ドメインコントローラー上でメンバーサーバーのコンピューターオブジェクト（`SRV01`）に対して照会します。`PasswordLastSet` から次回の 30日更新時期を、`userAccountControl` からメンバー種別を、`msDS-SupportedEncryptionTypes` から AES 対応状況を一度に確認できます。

```powershell
Get-ADComputer SRV01 -Properties OperatingSystem, PasswordLastSet, userAccountControl, 'msDS-SupportedEncryptionTypes' |
    Format-List Name, OperatingSystem, PasswordLastSet, userAccountControl, 'msDS-SupportedEncryptionTypes'
```

実行結果を[画面25-4](#ch25-screen-verify-24-03)に示します。

<a id="ch25-screen-verify-24-03" name="ch25-screen-verify-24-03"></a>

![画面25-4 SRV01 コンピューターオブジェクトの主要属性](../images/captures/VERIFY-25-03.png)

**画面25-4**　SRV01 コンピューターオブジェクトの主要属性

| 項目 | 表示された値 | 読み方 |
| --- | --- | --- |
| `Name` / `OperatingSystem` | `SRV01` / `Windows Server 2025 Datacenter` | 参加時に自動登録されたコンピューター名と OS バージョン |
| `PasswordLastSet` | `2026/11/10 11:34:58` | コンピューター アカウントのパスワードの最終更新日時。経過日数の基準であり、端末の Netlogon サービスが定期チェックで `MaximumPasswordAge`（既定 30日）超過を検知したタイミングで次回更新を実行する（厳密に同一秒で発火するわけではない） |
| `userAccountControl` | `4096`（`0x1000`） | `WORKSTATION_TRUST_ACCOUNT` ビットのみが立った正常なメンバー端末状態 |
| `msDS-SupportedEncryptionTypes` | `28`（`0x1C`） | RC4（`4`）＋AES128（`8`）＋AES256（`16`）の合計。AES 暗号化に対応している |

<a id="ch25-observe-odj" name="ch25-observe-odj"></a>

### 4.5 djoin.exe によるオフライン参加の事前作成と後片付けを確認する

[2.3節](#ch25-offline-join)と[3.3節](#ch25-odj-structure)で説明したオフラインドメイン参加のプロビジョニング工程を、ドメインコントローラー上で実行します。試験用のコンピューターアカウント `ODJ-TMP01` を作成して ODJ BLOB ファイルへ書き出し、AD 側のオブジェクト属性を確かめた直後にアカウントとファイルを削除して元の状態へ戻します。

```powershell
$f = 'C:\Windows\Temp\odj-branch01.txt'
Remove-Item $f -Force -ErrorAction SilentlyContinue
djoin.exe /provision /domain ad.example.com /machine ODJ-TMP01 /savefile $f
Get-ADComputer ODJ-TMP01 -Properties userAccountControl, whenCreated |
    Format-List Name, Enabled, userAccountControl, whenCreated
Remove-ADComputer ODJ-TMP01 -Confirm:$false
Remove-Item $f -Force
```

実行結果を[画面25-5](#ch25-screen-verify-24-04)に示します。

<a id="ch25-screen-verify-24-04" name="ch25-screen-verify-24-04"></a>

![画面25-5 djoin /provision による ODJ-TMP01 の事前作成と削除](../images/captures/VERIFY-25-04.png)

**画面25-5**　djoin /provision による ODJ-TMP01 の事前作成と削除

| 項目 | 表示された値 | 読み方 |
| --- | --- | --- |
| `Successfully provisioned [ODJ-TMP01]` | 作成成功メッセージ | 対象端末がネットワークにいなくても、AD 側のコンピューター作成と BLOB 生成が完了した |
| `Provisioning data was saved successfully` | `C:\Windows\Temp\odj-branch01.txt` | Base64 形式の `OP_PACKAGE`（初期のコンピューター アカウントのパスワードを含む）が保存された |
| `Enabled` / `userAccountControl` | `True` / `4096` | 事前作成の段階で有効かつ `WORKSTATION_TRUST_ACCOUNT`（`0x1000`）として登録される |
| `whenCreated` | `2026/11/30 15:03:23` | プロビジョニングの実行時刻。コードは、確認後すぐに `Remove-ADComputer` と `Remove-Item` でオブジェクトとファイルを削除する |

<a id="ch25-observe-netlogon-params" name="ch25-observe-netlogon-params"></a>

### 4.6 Netlogon\Parameters の保護・更新パラメーターを確認する

[2.4節](#ch25-secure-channel)・[2.5節](#ch25-password-rotation)・[3.1節](#ch25-nrpc-internals)で解説したコンピューター アカウントのパスワードの自動更新とセキュアチャネル保護のレジストリ値を、メンバーサーバー上で読み取ります。

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters' |
    Select-Object RefusePasswordChange, MaximumPasswordAge, DisablePasswordChange, RequireSignOrSeal, RequireStrongKey
```

実行結果を[画面25-6](#ch25-screen-verify-24-05)に示します。

<a id="ch25-screen-verify-24-05" name="ch25-screen-verify-24-05"></a>

![画面25-6 メンバーサーバー上の Netlogon\Parameters レジストリ値](../images/captures/VERIFY-25-05.png)

**画面25-6**　メンバーサーバー上の Netlogon\Parameters レジストリ値

| 項目 | 表示された値 | 読み方 |
| --- | --- | --- |
| `RefusePasswordChange` | （空・未設定） | メンバーサーバー側では未設定。DC 側で `1` になっていると端末からの更新要求が拒否される |
| `MaximumPasswordAge` | `30` | コンピューター アカウントのパスワードの自動更新周期が既定の 30日に設定されている |
| `DisablePasswordChange` | `0` | 端末側からの自動パスワード更新が有効（`1` にすると更新が停止する） |
| `RequireSignOrSeal` | `1` | セキュアチャネル上のトラフィックに署名または暗号化（シール）を必須としている |
| `RequireStrongKey` | `1` | 128ビットの強セッション鍵のネゴシエーションを必須としている |

<a id="ch25-observe-dc-locator-verify" name="ch25-observe-dc-locator-verify"></a>

### 4.7 DC ロケーターの強制再探索とセキュアチャネル検証を確認する

[1.3節](#ch25-lifecycle)の DC ロケーター探索と、[2.4節](#ch25-secure-channel)のセキュアチャネルの実通信検証をメンバーサーバー上で実行します。`nltest /sc_query` が現在のキャッシュ状態を読むのに対し、`nltest /sc_verify` は実際に DC へ検証要求を送って信頼状態を再確認します。`/dsgetdc` に `/force` を付けると、ローカルキャッシュを無視して DNS SRV 照会からやり直します。

```powershell
nltest /dsgetdc:ad.example.com /force
nltest /sc_verify:ad.example.com
```

実行結果を[画面25-7](#ch25-screen-verify-24-06)に示します。

<a id="ch25-screen-verify-24-06" name="ch25-screen-verify-24-06"></a>

![画面25-7 nltest /dsgetdc /force と nltest /sc_verify の実行結果](../images/captures/VERIFY-25-06.png)

**画面25-7**　nltest /dsgetdc /force と nltest /sc_verify の実行結果

| 項目 | 表示された値 | 読み方 |
| --- | --- | --- |
| `DC` / `Address` | 選定された DC の FQDN と `10.10.10.11` | `/force` によりキャッシュを無視して DNS SRV と LDAP Ping で再選定された DC |
| `Dc Site Name` / `Our Site Name` | `Default-First-Site-Name`（一致） | メンバーサーバーと同一サイトの DC が優先選択されている（`CLOSE_SITE` フラグも有効） |
| `Flags`（`/dsgetdc`） | `PDC GC DS LDAP KDC ... WRITABLE ... DS_13` | `DsGetDcName`（`[MS-NRPC]`）応答で広告される DC の機能フラグ。書き込み可能（`WRITABLE`）かつ Windows Server 2025 相当の AD DS ディレクトリ機能レベル対応（`DS_13`）を示す（OS エディション自体の確認には `Get-ADComputer -Properties OperatingSystem` を使う） |
| `Flags`（`/sc_verify`） | `800000b0 ... Authentication Service: Kerberos` | 実検証が Kerberos 認証サービス経由で完了したことを示す |
| `Trust Verification Status` | `0 0x0 NERR_Success` | DC との実通信による信頼検証が成功した |

<a id="ch25-observe-on-off" name="ch25-observe-on-off"></a>

### 4.8 クォータと自動更新設定の変更と戻し方

`ms-DS-MachineAccountQuota` を既定の `10` から `0` へ変更すると、作成の権限を委任されていない一般ドメインユーザーはコンピューターアカウントを作れなくなります[[6]](#ch25-ref-6)。`DisablePasswordChange` を `0` から `1` へ変更すると、メンバー端末からの 30日周期のコンピューター アカウントのパスワードの自動更新が止まります[[7]](#ch25-ref-7)。

#### 4.8.1 クォータを 0 にしたときの作成の拒否

ドメイン参加の処理は、参加するユーザーの資格情報を使い、LDAP の追加操作でコンピューターアカウントを作成します。ユーザーがアカウントを作成できるのは、`SeMachineAccountPrivilege`（ワークステーションをドメインに追加）を持ちクォータに空きがある場合か、作成先の OU やコンテナーにコンピューター作成の権限を持つ場合です[[14]](#ch25-ref-14)。ここでは、試験用の一般ユーザー `u-join01` の資格情報で `New-ADComputer` を実行し、クォータが `10` のときと `0` のときを比べます。`u-join01` は共通の試験用 OU `OU=Tests` に作ります。OU がなければ作り、準備で作ったときだけ、空であることを確かめてから最後に削除します。コードはドメイン管理者として DC で実行します。

```powershell
# 準備：試験用 OU と一般ユーザー u-join01（パスワードは表示せずに入力する）
$dn = (Get-ADDomain).DistinguishedName
$ou = "OU=Tests,$dn"
$createdOu = -not (Get-ADOrganizationalUnit -LDAPFilter '(ou=Tests)' -SearchBase $dn -SearchScope OneLevel)
if ($createdOu) { New-ADOrganizationalUnit -Name Tests -Path $dn -ProtectedFromAccidentalDeletion $false }
$pw = Read-Host -AsSecureString 'u-join01 のパスワード'
New-ADUser -Name u-join01 -SamAccountName u-join01 -Path $ou -AccountPassword $pw -Enabled $true
$cred = [pscredential]::new('u-join01@ad.example.com', $pw)

# クォータが 10 のとき：DNS 名と SPN を付けずに作る（拒否される）、付けて作る（作成できる）
(Get-ADObject $dn -Properties 'ms-DS-MachineAccountQuota').'ms-DS-MachineAccountQuota'
try { New-ADComputer -Name JOIN-T00 -Path "CN=Computers,$dn" -Credential $cred -Server dc01 -ErrorAction Stop } catch { $_.Exception.Message }
New-ADComputer -Name JOIN-T01 -Path "CN=Computers,$dn" -DNSHostName join-t01.ad.example.com `
    -ServicePrincipalNames 'HOST/join-t01.ad.example.com', 'HOST/JOIN-T01' -Credential $cred -Server dc01 -PassThru |
    Format-List Name, DistinguishedName
Get-ADComputer JOIN-T01 -Properties 'mS-DS-CreatorSID' -Server dc01 | Format-List Name,
    @{ n = 'Creator'; e = { ([Security.Principal.SecurityIdentifier]$_.'mS-DS-CreatorSID').Translate([Security.Principal.NTAccount]) } }

# クォータを 0 にして同じ形で作る（拒否される）。変更前の値を控え、最後に戻す
$origQuota = (Get-ADObject $dn -Properties 'ms-DS-MachineAccountQuota').'ms-DS-MachineAccountQuota'
try {
    Set-ADDomain -Identity ad.example.com -Replace @{ 'ms-DS-MachineAccountQuota' = 0 } -Server dc01
    (Get-ADObject $dn -Properties 'ms-DS-MachineAccountQuota' -Server dc01).'ms-DS-MachineAccountQuota'
    try {
        New-ADComputer -Name JOIN-T02 -Path "CN=Computers,$dn" -DNSHostName join-t02.ad.example.com `
            -ServicePrincipalNames 'HOST/join-t02.ad.example.com', 'HOST/JOIN-T02' -Credential $cred -Server dc01 -ErrorAction Stop
    } catch { $_.Exception.Message; 'ErrorCode: {0} (0x{0:X})' -f $_.Exception.ErrorCode }
} finally {
    Set-ADDomain -Identity ad.example.com -Replace @{ 'ms-DS-MachineAccountQuota' = $origQuota } -Server dc01
}
(Get-ADObject $dn -Properties 'ms-DS-MachineAccountQuota' -Server dc01).'ms-DS-MachineAccountQuota'

# 片付け：作ったコンピューターアカウントとユーザー、準備で作った OU（空のときだけ）
Remove-ADComputer JOIN-T01 -Confirm:$false -Server dc01
Remove-ADUser u-join01 -Confirm:$false -Server dc01
if ($createdOu -and -not (Get-ADObject -SearchBase $ou -SearchScope OneLevel -Filter * -Server dc01)) {
    Remove-ADOrganizationalUnit $ou -Confirm:$false -Server dc01
}
```

クォータが `10` のときの結果を[画面25-8a](#ch25-screen-verify-25-14-a)に、`0` にしたときの結果を[画面25-8b](#ch25-screen-verify-25-14-b)に示します。

<a id="ch25-screen-verify-25-14-a" name="ch25-screen-verify-25-14-a"></a>

![画面25-8a クォータが 10 のときの、一般ユーザーによるコンピューターアカウントの作成](../images/captures/VERIFY-25-14-a.png)

**画面25-8a**　クォータが 10 のときの、一般ユーザーによるコンピューターアカウントの作成

<a id="ch25-screen-verify-25-14-b" name="ch25-screen-verify-25-14-b"></a>

![画面25-8b クォータを 0 にしたときの作成の拒否と、値の戻し](../images/captures/VERIFY-25-14-b.png)

**画面25-8b**　クォータを 0 にしたときの作成の拒否と、値の戻し

| 画面 | 操作 | 表示された結果 | 読み方 |
| --- | --- | --- | --- |
| 25-8a | クォータ `10`、DNS 名と SPN なしで作成 | `A required attribute is missing` | クォータに空きがあっても、DNS 名（`dNSHostName`）と SPN を同じ追加操作で渡さないと、一般ユーザーの作成は拒否される |
| 25-8a | クォータ `10`、DNS 名と SPN を付けて作成 | `JOIN-T01` が `CN=Computers` にできる。`Creator` は `LAB\u-join01` | 作成者は `mS-DS-CreatorSID` に記録され、クォータはこの属性で作成者ごとに数えられる[[6]](#ch25-ref-6) |
| 25-8b | クォータ `0` | `0` が読める | ドメインルートの属性が変わった |
| 25-8b | クォータ `0`、DNS 名と SPN を付けて作成 | `You have exceeded the maximum number of computer accounts ...`、`ErrorCode: 8557 (0x216D)` | クォータの超過で拒否された。ドメイン参加の処理での同じ拒否は[4.8.2節](#ch25-observe-join-quota)で確かめる |
| 25-8b | 戻し | `10` が読める | 控えた値へ戻した |

> **資料と実機の違い**
>
> Microsoft Learn の「Active Directory domain join permissions」[[14]](#ch25-ref-14) は、参加の処理がユーザーの資格情報の LDAP の追加操作でコンピューターアカウントを作成すると説明していますが、追加操作に含める属性の条件は書いていません。Windows Server 2025 の DC では、クォータで作るとき、`dNSHostName` と SPN を含めない追加操作は `8316`（`0x207C`、`A required attribute is missing`）で拒否されます。ドメイン参加の処理はこれらの属性を付けて作るので、参加そのものには影響しません。`New-ADComputer` や LDAP の追加操作でクォータを試すときは、本節のコードのように `-DNSHostName` と `-ServicePrincipalNames` を指定してください。

<a id="ch25-observe-join-quota" name="ch25-observe-join-quota"></a>

#### 4.8.2 クォータを 0 にしたときのドメイン参加の失敗

4.8.1節の `New-ADComputer` と同じ拒否が、ドメイン参加の処理ではどのコードで返るかを、ワークグループの Windows 11 端末から確かめます。参加に使うのは、`OU=Tests` に作る一般ユーザー `join-user` です。このユーザーは Domain Users に属するだけで、どの OU やコンテナーにもコンピューター作成の権限を委任されていません。クォータを `0` にしたうえで、作成先を指定しない参加（既定の `CN=Computers`）と、作成の権限がない `OU=Tests` を指定した参加を試します。ユーザーの作成、クォータの変更と戻しは DC でドメイン管理者として、同じ PowerShell のウィンドウで実行します。参加は端末で、管理者として開いた PowerShell で実行します。

```powershell
# DC：OU=Tests（なければ作る）に一般ユーザー join-user を作り（パスワードは表示せずに入力する）、クォータを控えてから 0 にする
$dn = (Get-ADDomain).DistinguishedName
$ou = "OU=Tests,$dn"
$createdOu = -not (Get-ADOrganizationalUnit -LDAPFilter '(ou=Tests)' -SearchBase $dn -SearchScope OneLevel)
if ($createdOu) { New-ADOrganizationalUnit -Name Tests -Path $dn -ProtectedFromAccidentalDeletion $false }
New-ADUser -Name join-user -SamAccountName join-user -Path $ou `
    -AccountPassword (Read-Host -AsSecureString 'join-user のパスワード') -Enabled $true
$origQuota = (Get-ADObject $dn -Properties 'ms-DS-MachineAccountQuota').'ms-DS-MachineAccountQuota'
Set-ADDomain -Identity ad.example.com -Replace @{ 'ms-DS-MachineAccountQuota' = 0 }
repadmin /syncall /AdeP   # 端末がどの DC に接続しても変更が見えるように、ほかの DC へ複製する
```

```powershell
# 端末（ワークグループ）：join-user の資格情報で、2通りの参加を試す
$cred = Get-Credential AD\join-user
Add-Computer -DomainName ad.example.com -Credential $cred
Add-Computer -DomainName ad.example.com -OUPath 'OU=Tests,DC=ad,DC=example,DC=com' -Credential $cred

# 端末：NetSetup.LOG から、作成先、作成の結果、参加の結果の行を取り出す（日付の列は除く）
$p = 'lpMachineAccountOU|ldap_add_s|LDAP creation failed|retry|NetUserAdd|NetpDoDomainJoin: status'
(Get-Content C:\Windows\debug\NetSetup.log -Tail 160 | Select-String $p).Line -replace '^\S+ ', ''
```

```powershell
# DC：クォータを控えた値へ戻して複製し、join-user と、準備で作った OU（空のときだけ）を削除する
Set-ADDomain -Identity ad.example.com -Replace @{ 'ms-DS-MachineAccountQuota' = $origQuota }
(Get-ADObject $dn -Properties 'ms-DS-MachineAccountQuota').'ms-DS-MachineAccountQuota'
Remove-ADUser join-user -Confirm:$false
if ($createdOu -and -not (Get-ADObject -SearchBase $ou -SearchScope OneLevel -Filter *)) {
    Remove-ADOrganizationalUnit $ou -Confirm:$false
}
repadmin /syncall /AdeP
```

作成先を指定しない参加の結果を[画面25-9a](#ch25-screen-verify-25-15-a)に、`OU=Tests` を指定した参加の結果を[画面25-9b](#ch25-screen-verify-25-15-b)に、2回の参加で `NetSetup.LOG` に残った行を[画面25-9c](#ch25-screen-verify-25-15-c)に示します。

<a id="ch25-screen-verify-25-15-a" name="ch25-screen-verify-25-15-a"></a>

![画面25-9a クォータが 0 のときの、作成先を指定しない参加の失敗](../images/captures/VERIFY-25-15-a.png)

**画面25-9a**　クォータが 0 のときの、作成先を指定しない参加の失敗

<a id="ch25-screen-verify-25-15-b" name="ch25-screen-verify-25-15-b"></a>

![画面25-9b クォータが 0 のときの、作成の権限がない OU を指定した参加の失敗](../images/captures/VERIFY-25-15-b.png)

**画面25-9b**　クォータが 0 のときの、作成の権限がない OU を指定した参加の失敗

<a id="ch25-screen-verify-25-15-c" name="ch25-screen-verify-25-15-c"></a>

![画面25-9c 2回の参加で NetSetup.LOG に残った作成と参加の結果](../images/captures/VERIFY-25-15-c.png)

**画面25-9c**　2回の参加で NetSetup.LOG に残った作成と参加の結果

| 画面 | 操作・行 | 表示された結果 | 読み方 |
| --- | --- | --- | --- |
| 25-9a | 作成先を指定しない参加 | `You have exceeded the maximum number of computer accounts you are allowed to create in this domain.` | 4.8.1節の `New-ADComputer` と同じく、クォータの超過で拒否された |
| 25-9b | 作成の権限がない `OU=Tests` を指定した参加 | 25-9a と同じメッセージ | 作成の権限がない OU を指定しても、拒否はアクセス拒否（`0x5`）ではなく、クォータの超過として返った |
| 25-9c | `lpMachineAccountOU: (NULL)` から始まる1回目 | `ldap_add_s failed: 0x35 0x216d`、`Retrying downlevel per options`、`NetUserAdd ... failed: 0x216d`、`NetpDoDomainJoin: status: 0x216d` | LDAP の追加操作が `0x35`（`unwillingToPerform`）と `0x216d` で拒否され、続く SAM の経路（`NetUserAdd`）での作成も同じコードで拒否された |
| 25-9c | `lpMachineAccountOU: OU=Tests,...` から始まる2回目 | `ldap_add_s failed: 0x35 0x216d`、`Cannot retry downlevel, specifying OU is not supported`、`NetpDoDomainJoin: status: 0x216d` | OU を指定した参加では SAM の経路でのやり直しは行われず、LDAP の追加操作のコードがそのまま参加の結果になった |

クォータを `0` にした環境では、作成の権限を委任されていないアカウントでの参加は、作成先が既定のコンテナーでも OU でも `0x216d` で失敗します。`NetSetup.LOG` に `0x216d` が残っていたら、クォータの値を上げるのではなく、参加に使ったアカウントに作成先の OU の `Create Computer objects` が委任されているかを確かめてください（[2.2節](#ch25-join-delegation)）。

#### 4.8.3 コンピューター アカウントのパスワードの自動更新を止める設定と戻し方

`DisablePasswordChange` を `1` にしても、変化が現れるのは次の更新の時期（既定で 30日ごと）なので、短い時間では前後の差を観察できません。メンバーサーバーで値を変え、読み直し、元の値へ戻す手順を示します。

```powershell
# 変更前の値を退避してから DisablePasswordChange を 1 へ変更（メンバーサーバー上）
$regPath = 'HKLM:\SYSTEM\CurrentControlSet\Services\Netlogon\Parameters'
$origDisable = (Get-ItemProperty -Path $regPath).DisablePasswordChange
Set-ItemProperty -Path $regPath -Name DisablePasswordChange -Value 1
Restart-Service Netlogon
(Get-ItemProperty -Path $regPath -Name DisablePasswordChange).DisablePasswordChange   # 1 になったことを確かめる

# 確認後に元の値（既定 0）へ戻す（変更前に値がなかった場合は削除する）
if ($null -ne $origDisable) { Set-ItemProperty -Path $regPath -Name DisablePasswordChange -Value $origDisable }
else { Remove-ItemProperty -Path $regPath -Name DisablePasswordChange }
Restart-Service Netlogon
```

| 対象パラメーター | 変更前（既定） | 変更後 | 期待される動作 | 確認・戻し方 |
| --- | --- | --- | --- | --- |
| `DisablePasswordChange`（メンバー `Netlogon\Parameters`） | `0`（有効） | `1`（無効） | `0` では 30日経過後に Netlogon が自動で `PasswordLastSet` を更新するが、`1` では自動更新が止まり、長期運用での鍵の定期更新が行われなくなる。セキュリティ上は `0` の維持が推奨[[7]](#ch25-ref-7) | 変更前の値を控えて `Set-ItemProperty` で切替＋Netlogon 再起動し、確認後に `0` へ戻す |

<a id="ch25-diagnosis" name="ch25-diagnosis"></a>

### 4.9 ドメイン参加とセキュアチャネルの障害切り分け

ドメイン参加の失敗や、運用中のセキュアチャネル破損を調査するときは、状態を変更する前にログと読み取りコマンドで原因を特定します。参加失敗は端末側の `C:\Windows\debug\NetSetup.LOG` を、参加後の通信障害は端末と DC 双方の System イベントログを調べます。[[5]](#ch25-ref-5)[[7]](#ch25-ref-7)[[9]](#ch25-ref-9)

```powershell
# 1. 参加ログの末尾 40 行を確認（参加先端末）
Get-Content 'C:\Windows\debug\NetSetup.LOG' -Tail 40

# 2. セキュアチャネル関連の System イベントを確認（端末・DC 共通）
Get-WinEvent -FilterHashtable @{
    LogName      = 'System'
    ProviderName = 'NETLOGON'
    Id           = 3210, 5719, 5722, 5723, 5827, 5828, 5830, 5831
} -MaxEvents 20 | Format-Table TimeCreated, Id, Message -Wrap
```

記録されたイベント ID とコードから原因と初動対応を切り分ける対応表を次に示します。[[4]](#ch25-ref-4)[[5]](#ch25-ref-5)[[7]](#ch25-ref-7)

| 記録場所と ID・コード | 意味 | 優先して確認する原因 | 初動対応 |
| --- | --- | --- | --- |
| `NetSetup.LOG` `0x54b` | ドメインが見つからない | DNS 参照先・SRV レコード・TCP/UDP 53/389 遮断 | `nltest /dsgetdc` と DNS 設定を確認 |
| `NetSetup.LOG` `0x5` | アクセス拒否 | 参加資格の権限不足。既存アカウントの再利用では、そのアカウントへの書き込み権限の不足（`ldap_modify_s failed: 0x32 0x5`） | 参加に使うアカウントの権限を、[3.2節](#ch25-ws2025-join-hardening)の表と[2.2節](#ch25-join-delegation)の委任で確かめる |
| `NetSetup.LOG` `0x216d` | クォータ超過 | クォータの上限への到達。クォータが `0` のときは、作成先の OU への作成の権限の委任漏れ（[4.8.2節](#ch25-observe-join-quota)） | 作成の権限を委任したアカウントで、委任先の OU を指定して参加する |
| `NetSetup.LOG` `0xaac` | 既存アカウント再利用拒否 | KB5020276 の所有者・作成者不一致 | 所有者を確認するか、不要な旧アカウント削除後に再作成 |
| 端末 System `3210` / `5719` | DC 認証失敗／DC とのセキュアセッション確立失敗 | コンピューター アカウントのパスワードの不一致またはネットワーク・DNS 障害 | まず DC 到達性を確認し、不一致なら `Test-ComputerSecureChannel -Repair` |
| DC System `5722` / `5723` | セッション設定の認証失敗／セキュリティデータベース上の信頼アカウント不在 | 端末側のスナップショット復元・クローン・アカウント削除やリセット | 対象端末で `-Repair` または `netdom resetpwd` を実行（不在時はアカウント確認・再参加） |
| DC System `5827` / `5828` | 非シール Netlogon 接続を拒否 | CVE-2020-1472 強制に対し古い機器が非暗号化接続を要求 | 機器側で RPC シールと AES を有効化（OS・ファームウェア更新） |
| DC System `5830`・`5831` | 例外ポリシーで許可した脆弱な接続 | 許可リストに残っているアカウント | 接続元を特定し、機器側を RPC シール対応へ移行して許可リストから外す |

イベントログだけではどの DC との認証やどの RPC 呼び出しで失敗しているか追いきれない場合は、`nltest /dbflag:0x2080ffff` で Netlogon の詳細デバッグログ（`C:\Windows\debug\netlogon.log`）を一時的に有効にして調査します。詳細ログは通信量に応じて急速に肥大化するため、事象を再現してログを採取したら直ちに `nltest /dbflag:0x0` で無効化してください。[[12]](#ch25-ref-12)

<a id="ch25-summary" name="ch25-summary"></a>

## まとめ

ドメイン参加は、AD 側の `computer` オブジェクトとローカル端末側の `$MACHINE.ACC` へ共通のコンピューター アカウントのパスワードを設定し、Netlogon セキュアチャネルと 30日周期の自動更新によって継続的な相互認証を維持する仕組みです（[2.1節](#ch25-online-join)）。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| ドメイン参加は AD 側とローカル側に何を作るか | AD 側に `computer` オブジェクト（`userAccountControl` `0x1000`・SPN・暗号化の種類・鍵）、ローカル側に `$MACHINE.ACC`・SAM グループ・プライマリ DNS サフィックス・W32Time の `NT5DS` 階層を作ります。 | [2.1節](#ch25-online-join)、[4.4節](#ch25-observe-computer-attrs) |
| 一般ユーザーによる不正な参加と既存アカウントの乗っ取りをどう防ぐか | `ms-DS-MachineAccountQuota` を `0` にして OU 単位で作成・削除権限を委任し、KB5020276 の所有者検証で権限のないアカウントによる既存コンピューター再利用（`0xaac`）を拒否します。 | [2.2節](#ch25-join-delegation)、[3.4節](#ch25-version-differences)、[4.2節](#ch25-observe-quota) |
| DC へ到達できない環境でのオフライン参加（ODJ）の注意点は何か | `djoin.exe /provision` が書き出す ODJ BLOB には初期のコンピューター アカウントのパスワードが平文相当で含まれるため、暗号化経路で搬送し、対象端末への適用後は速やかに削除します。 | [2.3節](#ch25-offline-join)、[3.3節](#ch25-odj-structure)、[4.5節](#ch25-observe-odj) |
| 参加後の Netlogon セキュアチャネルはどのように保護されているか | MS-NRPC の相互認証後に AES-CFB8 と認証子連鎖、さらに CVE-2020-1472 以降強制される RPC シールで通信の改ざんやなりすましを防ぎます。 | [2.4節](#ch25-secure-channel)、[3.1節](#ch25-nrpc-internals)、[4.3節](#ch25-observe-secure-channel) |
| スナップショット復元などで信頼関係が壊れる原因と復旧方法は何か | 30日ごとの自動更新で現在・前回の 2世代のみを保持するため、2回以上進んだ後に過去へ戻すと鍵が一致せずイベント 3210・5722 が発生します。再参加せず `Test-ComputerSecureChannel -Repair` などで復旧します。 | [2.5節](#ch25-password-rotation)、[4.6節](#ch25-observe-netlogon-params)、[4.9節](#ch25-diagnosis) |

<a id="ch25-related" name="ch25-related"></a>

関係する章は次のとおりです。DNS SRV 照会と DC ロケーターは[第5章](05-dns-ad.md#ch05-dc-locator)、RPC 基盤と暗号化レベルは[第8章](08-rpc.md#ch08-overview)、参加先となる [DC の昇格](../GLOSSARY.md#term-dc-promotion)は[第24章](24-installation-promotion.md#ch24-overview)、ドメイン間信頼での MS-NRPC は[第29章](29-trusts.md#ch29-overview)で解説しています。コンピューター アカウントのパスワードの保存構造は[第30章](30-passwords-secrets.md#ch30-overview)、参加後の Kerberos チケットと暗号化の種類は[第31章](31-kerberos.md#ch31-overview)、OU 単位の権限委任設計は[第41章](41-administrative-delegation.md#ch41-overview)、`ms-DS-MachineAccountQuota` 悪用と防御策は[第62章](62-security-attacks-defense-tier-model.md#ch62-overview)を参照してください。

[第26章](26-virtualized-domain-controllers.md#ch26-overview)では、仮想化ドメインコントローラーを復元・クローンする際に問題となる複製世代の不整合と、[VM-Generation ID](../GLOSSARY.md#term-vm-generation-id) による安全復元・クローン作成の仕組みを説明します。

<a id="ch25-references" name="ch25-references"></a>

## 参考資料

- [1] <a id="ch25-ref-1" name="ch25-ref-1"></a>Microsoft Learn, [MS-NRPC]: Netlogon Remote Protocol, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-nrpc/ff8f970f-3e37-40f7-bd4b-af7336e4792f
- [2] <a id="ch25-ref-2" name="ch25-ref-2"></a>Microsoft Learn, [MS-ODJ]: Offline Domain Join Protocol, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-odj/c7484f26-7f7d-4e54-b9d8-1ef2b89b8d48
- [3] <a id="ch25-ref-3" name="ch25-ref-3"></a>Microsoft Learn, djoin, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/djoin
- [4] <a id="ch25-ref-4" name="ch25-ref-4"></a>Microsoft Support, KB5020276—Netjoin: Domain join hardening changes, https://support.microsoft.com/en-us/topic/kb5020276-netjoin-domain-join-hardening-changes-2b65a0f3-1f4c-42ef-ac0f-1caaf421baf8
- [5] <a id="ch25-ref-5" name="ch25-ref-5"></a>Microsoft Support, How to manage the changes in Netlogon secure channel connections associated with CVE-2020-1472 (KB4557222), https://support.microsoft.com/en-us/topic/how-to-manage-the-changes-in-netlogon-secure-channel-connections-associated-with-cve-2020-1472-f7e8cc17-0309-1d6a-304e-5ba73cd1a11e
- [6] <a id="ch25-ref-6" name="ch25-ref-6"></a>Microsoft Learn, Default limit to number of workstations a user can join to the domain, https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/default-workstation-numbers-join-domain
- [7] <a id="ch25-ref-7" name="ch25-ref-7"></a>Microsoft Learn, Machine Account Password Process, https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/machine-account-password-process
- [8] <a id="ch25-ref-8" name="ch25-ref-8"></a>Microsoft Learn, What's new in Windows Server 2025, https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [9] <a id="ch25-ref-9" name="ch25-ref-9"></a>Microsoft Learn, Active Directory domain join troubleshooting guidance, https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/active-directory-domain-join-troubleshooting-guidance
- [10] <a id="ch25-ref-10" name="ch25-ref-10"></a>Microsoft Learn, [MS-SAMR]: Security Account Manager (SAM) Remote Protocol (Client-to-Server), https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-samr/4df07fab-1bbc-452f-8e92-7853a3c7e380
- [11] <a id="ch25-ref-11" name="ch25-ref-11"></a>Microsoft Learn, Test-ComputerSecureChannel (Microsoft.PowerShell.Management), https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/test-computersecurechannel
- [12] <a id="ch25-ref-12" name="ch25-ref-12"></a>Microsoft Learn, nltest, https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/nltest
- [13] <a id="ch25-ref-13" name="ch25-ref-13"></a>Microsoft Learn, [MS-SAMR]: AES Cipher Usage, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-samr/0fc25352-662b-40e7-9dee-f10c6244c4c9
- [14] <a id="ch25-ref-14" name="ch25-ref-14"></a>Microsoft Learn, Active Directory domain join permissions, https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/active-directory-domain-join-permissions

[前の章：第24章](24-installation-promotion.md)｜[目次](../README.md#章一覧)｜[次の章：第26章](26-virtualized-domain-controllers.md)
