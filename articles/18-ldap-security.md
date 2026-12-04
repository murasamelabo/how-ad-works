# LDAP 署名・暗号化・チャネルバインディングの仕組み

[前の章：第17章](17-directory-search.md)｜[目次](../README.md#章一覧)｜[次の章：第19章](19-management-interfaces-adws.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）における Lightweight Directory Access Protocol（LDAP）セッション保護であり、比較対象として Windows Server 2016・2019・2022、既存環境からのアップグレード、Windows 10 および Windows 11 クライアントを扱います。

<a id="ch18-key-points" name="ch18-key-points"></a>

**この章のキーポイント**

- [LDAP](../GLOSSARY.md#term-ldap) の通信保護は、署名、暗号化（sealing）、TLS、[チャネルバインディング](../GLOSSARY.md#term-ldap-channel-binding)の 4つの層に分かれており、[バインド](../GLOSSARY.md#term-ldap-bind)方式や既存機器の対応状況に応じて、盗聴・改ざん・認証の中継（リレー）という異なる脅威に対応します。[LDAP 署名](../GLOSSARY.md#term-ldap-signing)は通信内容の改ざんを検出するだけで、内容を読み取られないようにするには [Simple Authentication and Security Layer](../GLOSSARY.md#term-sasl)（SASL）の暗号化や TLS が必要です。
- チャネルバインディングは、TLS 上の SASL 認証で使う情報を実際の TLS 接続に結び付けます。TLS を使っていることだけでは、この結び付きが検証されたとはいえません。
- Windows Server 2025 で新しく展開した環境の既定値を、アップグレードした環境にも当てはめることはできません。[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）に適用されたポリシーと、クライアントが使うバインド方式を合わせて確かめる必要があります。

**目次**

- [1. 概要：LDAP の通信保護とチャネルバインディングとは何か、4層の通信保護のメリット](#ch18-overview)
  - [1.1 LDAP 通信保護とチャネルバインディングとは何か](#ch18-overview-4da7eeb)
  - [1.2 LDAP の通信保護を4つの層に分けるメリット](#ch18-overview-5d5f8f7)
  - [1.3 全体像](#ch18-overview-14955a2)
- [2. 基本：LDAP 署名・暗号化・TLS・チャネルバインディングを成り立たせる仕組み](#ch18-basics)
  - [2.1 LDAP の機能と守る対象](#ch18-ldap-protection-scope)
  - [2.2 バインドの方式](#ch18-bind-methods)
  - [2.3 4つの保護層](#ch18-protection-layers)
  - [2.4 チャネルバインディング](#ch18-channel-binding)
  - [2.5 チャネルバインディングのポリシー](#ch18-cbt-policy)
  - [2.6 保護の組み合わせと残るリスク](#ch18-protection-combinations)
  - [2.7 プロキシ、ロードバランサー、接続に使う名前](#ch18-tls-endpoints)
  - [2.8 監査イベントと署名・CBT を必須にする順序](#ch18-policy-rollout)
  - [2.9 状態の確認に使う値とコマンド](#ch18-observations)
- [3. 詳細：Windows Server 2025 の既定とポリシーの内部仕様](#ch18-details)
  - [3.1 Windows Server 2025 の既定とアップグレード](#ch18-server-defaults)
  - [3.2 設定値・既定値・上限の一覧](#ch18-reference-values)
- [4. 実機で確かめる：LDAP 保護の動作と設定による違い](#ch18-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch18-ho-tools)
  - [4.2 ldp.exe と PowerShell で保護された LDAP バインドを行う](#ch18-ho-entry)
  - [4.3 GPO とレジストリで署名と CBT の設定を確認する](#ch18-cbt-policy-250e863)
  - [4.4 LDAPS 接続の TLS ネゴシエーションと保護プロパティを確認する](#ch18-observe-ldaps-tls)
  - [4.5 セッション保護の既定動作とバインド後の認可分離を確認する](#ch18-observe-protection-and-authz)
  - [4.6 署名と CBT のイベントを確認する](#ch18-signing-cbt-events)
  - [4.7 バインド方式・TLS 開始位置・ペイロード暗号化をパケットで確認する](#ch18-observe-bind-methods)
  - [4.8 FQDN・別名・IP アドレス接続による LDAPS TLS 検証結果の差を確認する](#ch18-observe-ldaps-name-check)
  - [4.9 TLS とバインドの失敗箇所を確認する](#ch18-diagnosis)
- [まとめ](#ch18-summary)
- [参考資料](#ch18-references)

<a id="ch18-overview" name="ch18-overview"></a>

## 1. 概要：LDAP の通信保護とチャネルバインディングとは何か、4層の通信保護のメリット

<a id="ch18-overview-4da7eeb" name="ch18-overview-4da7eeb"></a>

### 1.1 LDAP 通信保護とチャネルバインディングとは何か

ディレクトリの検索や更新は、クライアントと DC のあいだで確立した LDAP 接続の上で行われます（[第17章](17-directory-search.md#ch17-connection-bind)）。その接続を盗聴、改ざん、認証の中継（リレー）から守る仕組みが、LDAP の通信保護とチャネルバインディングです[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)。

LDAP のバインドで使う認証方式と、通信路やメッセージをどう保護するかは別に決まります。Active Directory の LDAP 保護は、次の 4つの層で脅威を分担します[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)[[3]](#ch18-ref-3)。

| 保護層 | 役割 |
| --- | --- |
| LDAP 署名 | TLS を使わない SASL セッションで、メッセージごとの改ざんを検出する |
| SASL 暗号化（sealing） | TLS を使わない SASL セッションで、通信内容の機密性と完全性をともに守る |
| TLS（[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）・[StartTLS](../GLOSSARY.md#term-starttls)） | 通信路全体を暗号化し、サーバー証明書によって接続先 DC の身元を確かめる |
| チャネルバインディング | TLS 上の SASL 認証を、その TLS セッションから求めたチャネルバインディングトークン（CBT）で結び付け、認証の中継を検出する |

LDAP 通信路における 3つの脅威と、それぞれに対応する保護の仕組みを[図18-1](#figure-18-ldap-security-04)に示します。

<a id="figure-18-ldap-security-04" name="figure-18-ldap-security-04"></a>

![図18-1 通信路の3つの脅威と対策](../images/18-ldap-security-04.png)

**図18-1**　通信路の3つの脅威と対策

[図18-1](#figure-18-ldap-security-04)のとおり、経路上の第三者による脅威には盗聴・改ざん・認証の中継の 3つがあり、有効な保護はそれぞれ異なります。署名は改ざんを検出できますが通信内容を隠さないため、盗聴を防ぐには sealing か TLS が必要です。認証の中継は暗号化だけでは防げません。TLS 上の SASL では、チャネルバインディングが、TLS セッションから求めたチャネルバインディングトークン（CBT）を使って認証の中継を検出します。

それぞれの通信保護が防ぐ脅威は決まっており、別の層の脅威やバインド後の認可までは対象外です[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)[[3]](#ch18-ref-3)。

| 保証すること | 保証しないこと |
| --- | --- |
| 署名により非 TLS の SASL メッセージの改ざんを検出すること | 署名だけで検索条件や属性値を隠すこと（機密性には sealing か TLS が必要） |
| TLS や sealing により通信経路上の盗聴を防ぐこと | TLS だけで内側の SASL 認証の中継（リレー）を防ぐこと |
| チャネルバインディングにより、TLS 上の SASL 認証が別の TLS セッションから中継されていないことを検証すること | TLS 上のシンプルバインドにチャネルバインディングを適用すること（シンプルバインドは対象外） |
| 認証と通信路の保護を確立すること | バインド後の操作権限を制限すること（オブジェクトと属性のアクセス可否は[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）で別に評価される） |

LDAP の通信保護とチャネルバインディングの仕組みは、運用、セキュリティ、移行とアップグレードの作業で必要になります。運用では、LDAPS や STARTTLS の接続失敗が、証明書の検証、CBT 検証、権限のどの段階で起きたかを切り分け、ロードバランサーや [Domain Name System](../GLOSSARY.md#term-dns)（DNS）の別名経由での接続障害を調べます。セキュリティでは、平文のシンプルバインドや署名なしの SASL バインド、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）リレーのリスクを監査イベントから洗い出し、保護の水準を段階的に引き上げます。移行とアップグレードでは、既存環境を Windows Server 2025 へアップグレードしたときや新規 DC を展開したときに、署名と CBT の既定値の違いによる接続断を防ぎます。

<a id="ch18-overview-5d5f8f7" name="ch18-overview-5d5f8f7"></a>

### 1.2 LDAP の通信保護を4つの層に分けるメリット

[AD DS](../GLOSSARY.md#term-ad-ds) の LDAP 通信保護は4つの層に分かれており、3つの要件を同時に満たします。1つ目は、標準 LDAP（RFC 4513）に従う多様なクライアント、業務アプリケーション、ネットワーク機器との互換性を保ちながら、段階的に保護の水準を引き上げられることです。2つ目は、エンタープライズ証明機関（[CA](../GLOSSARY.md#term-ca)）やサーバー証明書を持たない環境でも、Windows の認証基盤（[Kerberos](../GLOSSARY.md#term-kerberos) や NTLM）のセッション鍵で改ざんや盗聴を防げることです。3つ目は、通信路の暗号化だけでは防げない TLS 上の認証中継（リレー）を、既存の TLS と SASL の仕組みを組み合わせて検出できることです[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)[[3]](#ch18-ref-3)[[5]](#ch18-ref-5)。

単一の方式では、要件を満たせない場面が生じます。すべての LDAP 接続を最初から LDAPS（TLS＋サーバー証明書）と CBT Always に強制すると、エンタープライズ CA を運用していない環境や、CBT に対応していない機器・サードパーティー製ライブラリーの認証が一斉に停止します[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)[[5]](#ch18-ref-5)。ポート番号（TCP 389 か TCP 636 か）だけで保護水準を固定する方法も成り立ちません。389番ポートでも STARTTLS や SASL の署名・sealing で保護できる一方、636番ポートでも TLS 上の SASL 認証リレーは残るため、ポート番号だけでは安全性を判定できません[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)[[3]](#ch18-ref-3)。

AD DS では、バインド方式と保護層が分離されており、TLS を使わない SASL には署名と sealing が、TLS 上の SASL にはチャネルバインディングが適用されます[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)。ただし例外として、TLS 上のシンプルバインドとクライアント証明書認証はチャネルバインディングの対象外です[[2]](#ch18-ref-2)[[3]](#ch18-ref-3)。また、Windows Server 2025 の新規展開では署名必須と CBT の When supported を既定としつつ、既存環境のアップグレードでは設定済みのポリシーを維持する扱いになっています[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)。

この分担では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| バインド方式ごとの保護の切り分け | 資格情報の送り方ごとに、適用できる保護層と残る限界を区別する | シンプルバインド、SASL バインド（Negotiate／Kerberos・NTLM）、証明書による認証 |
| 通信路の改ざん・盗聴・なりすまし防止 | 改ざん検出、機密性、接続先 DC の身元確認を適切な層で確保する | LDAP 署名、SASL 暗号化（sealing）、LDAPS と STARTTLS、DC サーバー証明書 |
| TLS 上の認証中継（リレー）の検出と制御 | 内側の SASL 認証を特定の TLS セッションへ結び付け、未対応クライアントを段階的に移行する | チャネルバインディングと CBT、ポリシーの 3段階（Never／When supported／Always） |
| 保護の抜け漏れと中間機器・接続名の不整合 | 保護の組み合わせで残るリスクと、TLS 終端・証明書名・[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）の食い違いを防ぐ | 保護の組み合わせの評価、TLS 終端機器の扱い、接続名と証明書・SPN の照合、`LdapSPNVerificationLevel` |
| 既存クライアントを止めない設定強化 | 非保護バインドや CBT 非対応の接続元を事前に特定し、安全に要求の水準を引き上げる | Directory Service ログの監査イベント（2886〜2889・3039〜3041・3074・3075）、段階的な展開手順 |

<a id="ch18-overview-14955a2" name="ch18-overview-14955a2"></a>

### 1.3 全体像

4つの保護層は、TLS を使うかどうかとバインド方式の組み合わせによって[図18-2](#figure-18-ldap-security-01)のように分担して働きます。

<a id="figure-18-ldap-security-01" name="figure-18-ldap-security-01"></a>

![図18-2 LDAP の保護層](../images/18-ldap-security-01.png)

**図18-2**　LDAP の保護層

[図18-2](#figure-18-ldap-security-01)のとおり、TLS を使わない 389番ポートの SASL セッションでは、署名が改ざんを検出し、sealing が内容の機密性もあわせて守ります。一方、LDAPS（636番ポート）や STARTTLS で TLS を使う場合は、TLS 自体が通信路の機密性と完全性を提供するため LDAP 署名は重ねて適用されません[[1]](#ch18-ref-1)。そのうえで、TLS 上の SASL バインドではチャネルバインディングが CBT で内側の認証と TLS セッションを結び付け、TLS 上のシンプルバインドでは TLS とクライアント側の証明書検証だけがパスワードを保護します。

<a id="ch18-basics" name="ch18-basics"></a>

## 2. 基本：LDAP 署名・暗号化・TLS・チャネルバインディングを成り立たせる仕組み

<a id="ch18-ldap-protection-scope" name="ch18-ldap-protection-scope"></a>

### 2.1 LDAP の機能と守る対象

LDAP の通信保護は、クライアントと DC のあいだで張る 1つの接続と、その上で行うバインドおよびメッセージのやり取りを単位に働きます。LDAP はディレクトリへの接続、バインド（bind。接続した相手がだれかを認証する操作）、検索、属性の読み取り、変更などの操作を提供し、AD DS のユーザー、グループ、コンピューター、構成情報を管理ツールや業務アプリケーションから読み書きします。バインドで決まるのは、接続した相手がだれかということだけです。個々のオブジェクトや属性を読めるか、変更できるかは、その後の操作のたびに、オブジェクトの ACL で判断されます（[第38章 2.4節](38-security-descriptors-acls.md#ch38-ace-evaluation)）。そのため、バインドに成功しても、要求した変更が許可されるとは限りません。

守る必要があるのは、バインドで送る資格情報だけではありません。検索フィルター、検索結果、グループの一覧、読み取る属性、変更要求、操作の結果も、経路上で読まれたり書き換えられたりすれば被害につながります。署名はデータの改ざんを検出できますが、内容を隠さないため、経路上の第三者は内容を読めます。暗号化は内容を隠しますが、攻撃者が利用者の認証のやり取りを別の接続へ中継して利用者になりすます、リレー攻撃を防ぐ仕組みではありません。どの保護も一部の脅威にしか有効でないため、組み合わせを考える必要があります。3つの脅威とそれぞれに有効な保護を[図18-1](#figure-18-ldap-security-04)に示します。

LDAP の代表的なポートは、TCP 389 と、接続の最初から TLS を使う LDAP over TLS（LDAPS）の TCP 636 です（[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）では、それぞれ 3268 と 3269）[[3]](#ch18-ref-3)[[9]](#ch18-ref-9)。ただし、389 でも STARTTLS の操作で途中から TLS を開始でき、TLS を使わずに SASL の署名や暗号化（sealing）で保護する場合もあります。そのため、ポート番号だけでは、セッションが平文か、署名だけか、SASL で暗号化されているか、TLS で保護されているかは決まりません。

本章でいうチャネルバインディングは、DC のポリシー「Domain controller: LDAP server channel binding token requirements」で制御する、TLS 上の SASL バインドの保護を指します。[Active Directory Lightweight Directory Services](../GLOSSARY.md#term-ad-lds)（AD LDS）にも署名などの考え方は同じように当てはまりますが、設定の方法が違います。AD LDS の署名の要件は、DC 用の[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）ではなく、インスタンスごとのレジストリ値 `LDAPServerIntegrity`（`HKLM\SYSTEM\CurrentControlSet\Services\<サービス名（ADAM_インスタンス名）>\Parameters`、例：`ADAM_Instance1`）で設定します[[4]](#ch18-ref-4)（[第21章 2.7.3節](21-ad-lds.md#ch21-bind-protection-9cb3256)）。

標準 LDAP（RFC 4513・RFC 5929 など）が定める保護の仕組みと、Active Directory／Windows における実装・拡張の違いは次のとおりです。

| 領域 | 標準 LDAP のセキュリティ仕様（RFC 4513・RFC 5929 など） | Active Directory（Windows）での実装・拡張 |
| --- | --- | --- |
| **バインドとセッション保護** | Simple Bind と SASL 認証（整合性・機密性のセキュリティ層を含む）の仕組みを定義 | SASL（Negotiate／Kerberos・NTLM）で LDAP 署名と sealing を提供。2026年10月13日以降の更新（KB5134907）で `LdapSPNVerificationLevel`（既定 `1`）による `ldap/` SPN チケット検証が導入済み[[10]](#ch18-ref-10) |
| **TLS の開始と証明書管理** | StartTLS 拡張操作（オブジェクト識別子（OID）`1.3.6.1.4.1.1466.20037`）や暗黙 TLS（LDAPS 636）を規定 | NTDS サービス個人用ストアを優先し `renewServerCertificate` で無停止再読み込み可能。Windows Server 2025 では TLS 1.3 と組み込みクライアント既定の sealing に対応 |
| **チャネルバインディング** | TLS と上位認証を結び付けるチャネルバインディング型（`tls-server-end-point` など、RFC 5929）を定義 | DC ポリシー `LdapEnforceChannelBinding`（Never／When supported／Always）で TLS 上の SASL バインドを制御（シンプルバインドや証明書認証は対象外） |
| **既定強制と監査ログ** | 強制方針やログ形式は各ディレクトリ実装に委ねる | GPO で署名要件・チャネルバインディング要件を配布（AD LDS はインスタンス別レジストリで制御）。Windows Server 2025 新規展開は署名必須・チャネルバインディング `When supported` が既定で、Directory Service ログ（2886〜2889・3039〜3041・3074・3075）で未対応端末を特定する |

<a id="ch18-observe-adlds-instance-signing-reg" name="ch18-observe-adlds-instance-signing-reg"></a>

#### 2.1.1 AD LDS インスタンス固有レジストリの設定の表示

AD LDS インスタンスでは、DC 用の GPO ではなく、インスタンスのサービス名（`ADAM_<インスタンス名>`）配下の `Parameters` キーでポート番号と `LDAPServerIntegrity` を管理します（[第21章 2.7.3節](21-ad-lds.md#ch21-bind-protection-9cb3256)）。AD LDS が稼働するメンバーサーバー（`srv01`）で該当キーを取得するコマンドは次のとおりです。

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\ADAM_Instance1\Parameters' -ErrorAction SilentlyContinue |
    Select-Object 'Port LDAP', 'Port SSL', 'LDAPServerIntegrity' |
    Format-List
```

<a id="ch18-screen-verify-16-11" name="ch18-screen-verify-16-11"></a>

![画面18-1 ADAM_Instance1\Parameters の Port LDAP・Port SSL・LDAPServerIntegrity](../images/captures/VERIFY-18-11.png)

**画面18-1**　ADAM_Instance1\Parameters の Port LDAP・Port SSL・LDAPServerIntegrity

[画面18-1](#ch18-screen-verify-16-11)では、`ADAM_Instance1\Parameters` の `Port LDAP` が `389`、`Port SSL` が `636` で、`LDAPServerIntegrity` は空欄（未設定）となっています。AD LDS の既定では署名は任意（`0` または未設定）で、署名を必須にするにはこのインスタンス固有キーに DWORD 値 `LDAPServerIntegrity = 2` を設定します（サービスの再起動なしで即座に反映されます）[[4]](#ch18-ref-4)。

| `LDAPServerIntegrity` の値 | AD LDS インスタンスの動作 | 切り替えと戻し方 |
| --- | --- | --- |
| `0` または未設定（オフ・既定） | 平文ポートでの署名なし SASL やシンプルバインドも受け入れる | `Remove-ItemProperty ... -Name LDAPServerIntegrity`（または値を `0` に設定）で既定へ戻る |
| `2`（オン・署名必須） | 署名のない SASL と平文シンプルバインドを `Strong authentication is required` で拒否 | `New-ItemProperty ... -Name LDAPServerIntegrity -PropertyType DWord -Value 2 -Force` で即時有効 |

さらに詳しく：[3.2 設定値・既定値・上限の一覧](#ch18-reference-values)

実機で確かめる：[4.5.2 一般ユーザーでのバインド成功と変更権限拒否の分離を確認する](#ch18-observe-bind-vs-authz)

<a id="ch18-bind-methods" name="ch18-bind-methods"></a>

### 2.2 バインドの方式

バインドの方式は、資格情報の送り方と、認証後のセッションに適用できる保護層を決めます。シンプルバインド、SASL バインド、証明書による認証の特徴を[図18-3](#figure-18-ldap-security-05)で比べます。

<a id="figure-18-ldap-security-05" name="figure-18-ldap-security-05"></a>

![図18-3 バインドの3つの方式の比較](../images/18-ldap-security-05.png)

**図18-3**　バインドの3つの方式の比較

[図18-3](#figure-18-ldap-security-05)では、3つのバインド方式は送信する資格情報の種類だけでなく、組み合わせられる保護の仕組みと注意点も異なります。とりわけチャネルバインディングが働くのは TLS 上の SASL バインドに限られ、シンプルバインドはその対象外であり、証明書による認証でも CBT は交換されません。

<a id="ch18-bind-methods-c1cb851" name="ch18-bind-methods-c1cb851"></a>

#### 2.2.1 シンプルバインド（simple bind）

シンプルバインド（simple bind）は、識別名（[DN](../GLOSSARY.md#term-dn)）などの名前とパスワードをそのままバインドの要求に入れて送る、最も基本的な方式です。シンプルバインドの要求では、パスワードが平文のまま運ばれます。この方式にはパスワードを隠す仕組みも、LDAP 署名も適用されないため、資格情報はこれらの仕組みでは保護されません[[1]](#ch18-ref-1)。そのため、TLS を使わずに送ると、パスワードは平文のままネットワークを流れ、経路上で通信を採取できる者に読まれます。[IPsec](../GLOSSARY.md#term-ipsec) などで経路全体を別に保護している場合は例外になり得ますが、一般のディレクトリ接続で平文のシンプルバインドを選ぶ理由にはなりません。なお、AD DS のシンプルバインドで DN を指定する場合、DN の長さは最大 255文字に制限されており、これを超えると LDAP 結果コード `49`（`invalidCredentials`、サブコード `data 57`）で拒否されます[[13]](#ch18-ref-13)。

TLS 上でシンプルバインドを送れば、TLS が機密性と完全性を提供し、サーバー証明書によって接続先の身元も確かめられます。ただし、身元の確認が働くのは、クライアントが証明書を正しく検証する場合だけです。証明書の名前の不一致や、信頼できない発行元を無視して接続を続けるコードでは、攻撃者が自分の証明書で TLS を終端しても気づけません。通信は暗号化されていても、その相手が攻撃者であれば、パスワードは攻撃者に渡ります。

TLS を使っても、シンプルバインドのパスワードをその TLS のセッションに結び付ける仕組みはありません。チャネルバインディングもシンプルバインドには働かないため（[2.4.5節](#ch18-channel-binding-ba3893b)）、この方式でパスワードを守るのは TLS とクライアントによる証明書の検証だけです。

実機で確かめる：[4.7.1 シンプルバインドの TLS による保護](#ch18-screen-verify-16-01-a-section)

<a id="ch18-bind-methods-f29aa8f" name="ch18-bind-methods-f29aa8f"></a>

#### 2.2.2 SASL バインド

SASL は、認証の方式と、認証の後のセッションの保護を、LDAP から切り離して選べる仕組みです。SASL の機構には Kerberos、NTLM、Digest があり[[1]](#ch18-ref-1)、Windows のクライアントは通常、Negotiate を指定して Kerberos か NTLM を選ばせます。Windows ではセキュリティサポートプロバイダーインターフェイス（SSPI）が認証のやり取りを作り、LDAP のクライアントとサーバーはそのデータをバインドの要求と応答で運びます。認証が成功すると、クライアントとサーバーは同じセッション鍵を持ち、後で説明する署名と sealing はこの鍵を使います。

Negotiate を指定しても、Kerberos が使われるとは限りません。Negotiate はまず Kerberos を試し、接続に使った名前に対応する SPN（[第20章 2.3節](20-service-publication-spn.md#ch20-spn-and-tickets)）のチケットを得られなければ、NTLM に切り替えます。たとえば、IP アドレスで接続した場合、Windows は既定では Kerberos を試さず、NTLM などのほかの方式を使います[[8]](#ch18-ref-8)。このほか、SPN の登録の誤り、名前解決、資格情報、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）（Kerberos のチケットを発行する、DC 上のサービス）への到達性、ポリシーなどの条件によっても NTLM が選ばれることがあります。実際にどちらが使われたかは、クライアントで `klist` を実行し、接続先の `ldap/` の SPN のチケットがあるかで判断できます（[画面18-14](#ch18-screen-verify-16-02)）。署名の仕組みはどの SASL 機構でも使えますが、NTLM と Digest は非推奨とされており、Kerberos を使うことが勧められています[[1]](#ch18-ref-1)。

Negotiate を指定したときに Kerberos と NTLM のどちらへ分岐するかを[図18-4](#figure-18-ldap-security-14)に示します。

<a id="figure-18-ldap-security-14" name="figure-18-ldap-security-14"></a>

![図18-4 Negotiate で Kerberos か NTLM が選ばれる条件](../images/18-ldap-security-14.png)

**図18-4**　Negotiate で Kerberos か NTLM が選ばれる条件

[図18-4](#figure-18-ldap-security-14)では、Negotiate でまず接続先に指定した名前が IP アドレスかどうかによって処理が分岐します。IP アドレスで接続した場合は既定で Kerberos を試みず、NTLM などの方式になります。ホスト名であれば KDC へ `ldap/` の SPN に対するチケットを要求し、取得できれば Kerberos、取得できなければ NTLM へ切り替わります。

SASL の認証が成功した後のセッションは、署名で完全性だけを守ることも、sealing で機密性と完全性を守ることもできます。どちらになるかは、クライアントが要求する保護（アプリケーションの指定と、クライアントの署名のポリシー）と、サーバーが要求する保護の組み合わせで決まります。たとえば Windows の LDAP クライアントは、TLS を使わない接続では既定で署名を交渉し（Negotiate signing）、Windows 11 24H2 以降と Windows Server 2025 は既定で暗号化も使います[[1]](#ch18-ref-1)（[3.1.4節](#ch18-server-defaults-dbf1103)）。そのため、「SASL を使っている」というだけでは、署名だけなのか暗号化されているのかはわかりません。

同じ DC に対して TCP 389 のシンプルバインド、TCP 389 の Negotiate バインド、TCP 636 のシンプルバインドを順に試すと、署名要求が有効な DC での拒否応答と Kerberos [サービスチケット](../GLOSSARY.md#term-service-ticket)発行の有無を比較できます（[4.7.2節](#ch18-screen-verify-16-02-section)）。

実機で確かめる：[4.7.2 バインド方式ごとの応答と Kerberos チケット](#ch18-screen-verify-16-02-section)

<a id="ch18-bind-methods-0cf2f01" name="ch18-bind-methods-0cf2f01"></a>

#### 2.2.3 証明書による認証

TLS のサーバー証明書は、クライアントが接続先の身元を確かめるためのものです。これとは別に、クライアントが自分の証明書で認証する構成もあり、その場合は、証明書をアカウントへ対応付けること（[第58章 2.1節](58-certificate-account-mapping.md#ch58-trust-and-mapping)）と、クライアントが秘密鍵を持っていることの証明が必要になります。TLS を使っているだけでは、ユーザーが証明書で認証されたことにはなりません。

クライアント証明書による認証は、TLS のハンドシェイクの中で、クライアントが証明書の秘密鍵を持っていることを示して行われます。SASL の認証データを中継する NTLM リレーとは仕組みが違い、証明書による認証そのものがリレーを防ぐのに十分なので、TLS 上のクライアント証明書による認証では CBT は交換されません[[2]](#ch18-ref-2)。ただし、CBT が要らないことは、証明書の検証を省いてよいという意味ではありません。DC 側では証明書の信頼、用途、アカウントへの強いマッピング、失効、権限を確かめる必要があり、クライアント側でもサーバー証明書を正しく検証しなければ、リレー以外の種類の攻撃は防げません[[3]](#ch18-ref-3)。ユーザーの通常のパスワード認証に代えて導入する場合は、証明書の強いアカウントマッピングを含めて評価してください。

さらに詳しく：[3.1 Windows Server 2025 の既定とアップグレード](#ch18-server-defaults)

実機で確かめる：[4.7 バインド方式・TLS 開始位置・ペイロード暗号化をパケットで確認する](#ch18-observe-bind-methods)

<a id="ch18-protection-layers" name="ch18-protection-layers"></a>

### 2.3 4つの保護層

4つの保護層（署名、暗号化（sealing）、TLS、チャネルバインディング）は、それぞれ異なる脅威とセッションの種類に対応します（全体像は[図18-2](#figure-18-ldap-security-01)）。次の表は、各保護機構が主に何を保証し、どのセッションに適用され、何を保証しないかを比べたものです。

| 保護機構 | 主な保証 | 主な適用対象 | 保証しないもの |
|---|---|---|---|
| LDAP 署名 | SASL メッセージの完全性・真正性 | 非 TLS の SASL セッション | 検索内容などの機密性 |
| SASL 暗号化（sealing） | SASL セッションの機密性と完全性 | 非 TLS の SASL セッション | すべての認証リレーへの万能な対策 |
| TLS | トランスポートの機密性・完全性・サーバー身元 | LDAPS または STARTTLS | 内側認証を別 TLS へ中継するリレーの完全排除 |
| チャネルバインディング | SASL 認証を TLS のチャネル情報（CBT）に結合 | TLS＋SASL | シンプルバインドのパスワード保護、リソースの ACL による認可 |

<a id="ch18-protection-layers-5bdb7e3" name="ch18-protection-layers-5bdb7e3"></a>

#### 2.3.1 署名

LDAP 署名は SASL の認証で双方が得たセッション鍵を使い、メッセージごとに改ざんを検出するための値を付ける仕組みです。受信側は同じ鍵で値を検証するので、経路上でメッセージを書き換えれば検証に失敗し、そのメッセージは拒否されます。名前は「署名」ですが、証明書と公開鍵を使う電子署名とは違い、LDAP の要求のたびに証明書を検証するわけではありません。DC が署名を要求している場合は、署名を求めない SASL バインドと、暗号化されていない接続のシンプルバインドを拒否します[[1]](#ch18-ref-1)。

署名はメッセージを暗号化しないので、署名だけのセッションでは、検索のフィルターや検索結果の属性の値を経路上から読めます（[4.5.1節](#ch18-observe-server-defaults)の[画面18-10a](#ch18-screen-verify-16-04-a)）。ディレクトリの属性、組織の構造、グループの一覧などを読まれたくなければ、sealing か TLS で機密性を確保する必要があります。DC の「署名を要求する」設定は、署名のない通信を拒否するだけであり、通信の暗号化を要求する設定ではありません。

<a id="ch18-protection-layers-cc0c312" name="ch18-protection-layers-cc0c312"></a>

#### 2.3.2 暗号化（sealing）

sealing は署名と同じ SASL のセッション鍵でメッセージを暗号化します。暗号化と同時に完全性も守られるので、TLS を使わない 389番ポートの LDAP でも、内容を読まれず、改ざんもされない通信にできます。鍵を SASL の認証から得るので、サーバー証明書がなくても使える点が、TLS を使う LDAPS や STARTTLS との違いです。署名だけの場合と sealing の場合で、経路上の第三者に何が見えるかを[図18-5](#figure-18-ldap-security-06)に示します。

<a id="figure-18-ldap-security-06" name="figure-18-ldap-security-06"></a>

![図18-5 署名と暗号化（sealing）で経路上から見えるもの](../images/18-ldap-security-06.png)

**図18-5**　署名と暗号化（sealing）で経路上から見えるもの

[図18-5](#figure-18-ldap-security-06)が示すように、同じ検索要求であっても、署名だけのセッションでは DN、フィルター、属性の内容が経路上の第三者から読み取れます。これに対して sealing を使えばメッセージ全体が暗号化されるため中身は読めません。改ざんすればどちらの場合も検証に失敗して拒否されます。Windows Server 2025 と Windows 11 24H2 以降の組み込みクライアントは非 TLS の SASL セッションで既定で sealing を使い、それより前のクライアントは署名のみを使います（実際の通信での違いは[4.5.1節](#ch18-observe-server-defaults)の[画面18-10a](#ch18-screen-verify-16-04-a)と[画面18-10b](#ch18-screen-verify-16-04-b)で確認できます）。

ただし、sealing が守るのは、確立したセッションの中身です。署名や sealing の鍵は利用者のパスワードを知らなければ得られないので、確立したセッションの途中に割り込んで内容を書き換える攻撃は防げます[[3]](#ch18-ref-3)。一方、NTLM の場合は攻撃者が中継した認証で別の sealing されたセッションを確立できるため、sealing では NTLM リレーを防げません[[2]](#ch18-ref-2)。Kerberos の場合は、相互認証とサービスへの結び付けが、こうした古典的なリレーを防ぐのに役立ちます[[2]](#ch18-ref-2)[[6]](#ch18-ref-6)。

<a id="ch18-protection-layers-d1c18ec" name="ch18-protection-layers-d1c18ec"></a>

#### 2.3.3 TLS

LDAPS は TCP 636（GC では 3269）の接続の直後に TLS のハンドシェイクを行い、その後のすべての LDAP メッセージを TLS の中で送ります。STARTTLS は 389番ポート（GC では 3268）の平文の LDAP 接続で、まず StartTLS の拡張操作（OID `1.3.6.1.4.1.1466.20037`、`LDAP_START_TLS_OID`）を送り、成功の応答を受けてから同じ TCP 接続の上で TLS を開始します。TLS が始まった後のバインドや検索は保護されます。STARTTLS が失敗したときに、そのまま平文でシンプルバインドを続けるクライアントでは、攻撃者が STARTTLS を妨害するだけでパスワードが平文で送られてしまいます。STARTTLS が失敗したときは、平文のままバインドを続けず、接続を閉じる設計にしてください。LDAPS と STARTTLS で TLS が始まるタイミングの違いと、STARTTLS が失敗したときの危険を[図18-6](#figure-18-ldap-security-07)に示します。

<a id="figure-18-ldap-security-07" name="figure-18-ldap-security-07"></a>

![図18-6 LDAPS と STARTTLS で TLS が始まる位置](../images/18-ldap-security-07.png)

**図18-6**　LDAPS と STARTTLS で TLS が始まる位置

[図18-6](#figure-18-ldap-security-07)では、LDAPS の場合 TCP 接続の直後に Client Hello が送られるため、LDAP メッセージは最初からすべて TLS で保護されます。一方、STARTTLS では最初の StartTLS 要求と成功応答が平文の LDAP として流れ、その後の Client Hello から TLS の保護区間が始まります。ここで StartTLS が妨害されて失敗したにもかかわらず平文のままシンプルバインドを続行してしまうと、パスワードがそのまま経路上に流れてしまいます。

TLS を使うには、DC にサーバー証明書が必要です。LDAPS の証明書は、次の 4つの条件を満たす必要があります[[9]](#ch18-ref-9)。

- 拡張キー使用法（EKU）にサーバー認証（`1.3.6.1.5.5.7.3.1`）を含むこと
- サブジェクトかサブジェクト代替名（SAN）に DC の完全修飾ドメイン名（FQDN）を持つこと
- Schannel に対応する暗号化サービスプロバイダーで生成した秘密鍵（強力な秘密鍵保護が有効でないもの）が DC にあり、DC が利用できること
- DC とクライアントの両方が信頼する CA から発行されていること

エンタープライズ CA の Domain Controller テンプレートで発行した証明書は、これらの条件を満たします[[9]](#ch18-ref-9)。

証明書の格納先には **NTDS サービスの個人用ストア**と**ローカルコンピューターの個人用ストア**（`Cert:\LocalMachine\My`）の 2つがあり、AD DS は NTDS サービスのストアを先に調べます[[9]](#ch18-ref-9)（意図しない証明書が選ばれる場合の切り分けは[第70章 3.8節](70-troubleshooting-diagnostics.md#ch70-certificate-triage)も参照）。NTDS サービスのストアに置いた新しい証明書は DC を再起動しなくても検出され、[rootDSE](../GLOSSARY.md#term-rootdse) の運用属性 `renewServerCertificate` への書き込みで即時に再読み込みさせることもできます[[9]](#ch18-ref-9)。ローカルコンピューターのストアに新規登録した場合は、再起動または `renewServerCertificate` で反映させます[[9]](#ch18-ref-9)。クライアントは、信頼チェーン、名前、有効期限、失効を検証します。クライアントが接続に使う名前を IP アドレスや別名に変えると、その名前が証明書に入っていなければ名前の検証に失敗し、Kerberos で使う SPN も変わります（[2.7節](#ch18-tls-endpoints)）。DNS で名前を解決できても、その名前が証明書に入っているとは限りません。

TLS のバージョンや暗号スイートは、LDAP ではなく、Windows の TLS の実装（Schannel）と OS の設定が決めます。そのため、LDAP 署名の設定を変えても、TLS のバージョンは変わりません。また、TLS の鍵はハンドシェイクで決まり、SASL の認証で得るセッション鍵とは別です。この 2つの鍵が別々であることが、次に述べるチャネルバインディングが必要になる理由につながります。

Windows Server 2025 の AD DS は、LDAP over TLS で TLS 1.3 を使えます[[11]](#ch18-ref-11)。対象の DC が対応していても、すべてのクライアント接続が TLS 1.3 になるわけではありません。双方の TLS の設定とハンドシェイクでバージョンが決まります。LDAPS の動作確認では、TCP 636 の疎通だけでなく、信頼と名前の検証を有効にしたクライアントでハンドシェイクが成立するかを確かめてください。また、TLS 1.3 は選ばれたバージョンを ServerHello の `supported_versions` 拡張で通知し、`legacy_version` 欄には互換性のための固定値を残します[[12]](#ch18-ref-12)。パケットから TLS のバージョンを確認するときは、`legacy_version` ではなく `supported_versions` を見てください。

<a id="ch18-observe-dc-ldaps-cert-store" name="ch18-observe-dc-ldaps-cert-store"></a>

#### 2.3.4 DC のコンピューター証明書ストアの表示

AD DS は NTDS サービス専用の個人用ストアを先に探し、そこに証明書がなければローカルコンピューターの個人用ストア（`Cert:\LocalMachine\My`）のサーバー証明書を LDAPS と STARTTLS に使用します[[9]](#ch18-ref-9)。DC（`dc01`）上で `Cert:\LocalMachine\My` の証明書一覧と秘密鍵の有無を取得するコマンドは次のとおりです。

```powershell
Get-ChildItem Cert:\LocalMachine\My |
    Select-Object Subject, NotAfter, Thumbprint, HasPrivateKey |
    Format-List
```

<a id="ch18-screen-verify-16-12" name="ch18-screen-verify-16-12"></a>

![画面18-2 DC の Cert:\LocalMachine\My 証明書（Subject・NotAfter・Thumbprint・HasPrivateKey）](../images/captures/VERIFY-18-12.png)

**画面18-2**　DC の Cert:\LocalMachine\My 証明書（Subject・NotAfter・Thumbprint・HasPrivateKey）

[画面18-2](#ch18-screen-verify-16-12)では、`Subject` に DC の FQDN（`CN=DC01...`）を持つ証明書が 1枚登録されており、`NotAfter` が有効期間内であることと、`HasPrivateKey : True` として対応する秘密鍵を DC が持っていることが分かります。AD DS はまず NTDS サービス専用の個人用ストアを探し、そこになければこの `Cert:\LocalMachine\My` の証明書を LDAPS および STARTTLS に使用します[[9]](#ch18-ref-9)。複数の証明書が存在して意図しない証明書が提示される場合は、NTDS サービスストアの有無と各証明書の有効期限・EKU・SAN を突き合わせてください。

さらに詳しく：[3.1 Windows Server 2025 の既定とアップグレード](#ch18-server-defaults)

実機で確かめる：[4.7.3 LDAPS と STARTTLS で TLS が始まる位置を確認する](#ch18-observe-protection-layers)、[4.7.4 アプリケーション指定（Signing=True, Sealing=True）の LDAP 検索ペイロード暗号化を pktmon で確認する](#ch18-observe-ldap-sign-seal-pktmon)、[4.4.1 LDAPS（636）接続時のネゴシエート TLS バージョン・暗号方式・DC 証明書を確認する](#ch18-observe-ldaps-tls-version-cert)、[4.4.2 メンバーサーバーから DC の LDAPS（636）へ TLS 接続し SslStream の保護プロパティを確認する](#ch18-observe-ldaps-tls-encrypted-signed)

<a id="ch18-channel-binding" name="ch18-channel-binding"></a>

### 2.4 チャネルバインディング

チャネルバインディングは、別々に決まる TLS の鍵と SASL のセッション鍵のずれを突いた認証の中継（リレー）を検出する仕組みです（[2.3.3節](#ch18-protection-layers-d1c18ec)）。2つの鍵と CBT の関係は[図18-7](#figure-18-ldap-security-13)のとおりです。

<a id="figure-18-ldap-security-13" name="figure-18-ldap-security-13"></a>

![図18-7 TLS の鍵と SASL のセッション鍵は別々に決まる](../images/18-ldap-security-13.png)

**図18-7**　TLS の鍵と SASL のセッション鍵は別々に決まる

[図18-7](#figure-18-ldap-security-13)のように、外側の TLS の鍵はハンドシェイクで決まり、内側の SASL バインドで得られるセッション鍵（TLS を使わないときの署名や sealing に使う鍵）とは独立して生成されます。そのため、SASL の認証データはそのままではどの TLS セッション上で送られたかに結び付いていません。CBT は TLS セッションから求めた値を SASL の認証データに含めることで、内側の認証と特定の TLS セッションを結び付けます。

<a id="ch18-channel-binding-b177170" name="ch18-channel-binding-b177170"></a>

#### 2.4.1 TLS の上の認証を中継する攻撃

TLS は通信の外側を暗号化し、証明書によって接続先を確かめます。しかし、内側の SASL の認証は、そのままではどの TLS セッションの中で行われたかに結び付いていません。SSPI の認証メッセージは、ベアラートークンのように秘匿されるものではなく、ネットワーク上をそのまま流れるので、攻撃者は別のセッションからそれを送り直せます[[2]](#ch18-ref-2)。たとえば、攻撃者がクライアントからの TLS を自分で終端し、自分から DC へ別の TLS を張って、クライアントの NTLM の認証データをそのまま DC へ送ると、DC はそれを正規の認証と区別できません[[2]](#ch18-ref-2)。NTLM は、認証を特定の接続に結び付ける仕組みを持たないので、特にこの中継の対象になります。Kerberos は相互認証と再送の検出を持つので、この危険は小さいです[[2]](#ch18-ref-2)。NTLM の認証データが別々の TLS セッション越しに中継される流れを[図18-8](#figure-18-ldap-security-08)に示します。

<a id="figure-18-ldap-security-08" name="figure-18-ldap-security-08"></a>

![図18-8 TLS の上で認証を中継する攻撃](../images/18-ldap-security-08.png)

**図18-8**　TLS の上で認証を中継する攻撃

[図18-8](#figure-18-ldap-security-08)に示した中継の経路では、攻撃者がクライアントとの間に TLS A、DC との間に TLS B という別々の TLS 接続を張り、クライアントが送ってきた NTLM の認証データをそのまま DC へ転送します。CBT による検証がなければ、DC はその認証データが別の TLS セッションから中継されたものだと見抜けず、正規のバインドとして受け入れてしまいます。NTLM はサーバーを認証しない構造のため中継を受けやすくなります（[第32章](32-ntlm-authentication.md#ch32-weaknesses)）。

<a id="ch18-channel-binding-0c502f6" name="ch18-channel-binding-0c502f6"></a>

#### 2.4.2 CBT による中継の検出

CBT は、この中継を検出するための値です。クライアントとサーバーはそれぞれ、自分の側の TLS セッションから CBT を求めます。クライアントはこの値を SASL の認証データに含めて送り、サーバーは受け取った値を自分の TLS セッションから求めた値と比べます[[2]](#ch18-ref-2)。CBT はサーバー証明書に基づく値です[[2]](#ch18-ref-2)。LDAP のチャネルバインディングは、拡張保護（Extended Protection for Authentication、EPA）という仕組みを LDAP の TLS に実装したものです[[2]](#ch18-ref-2)[[3]](#ch18-ref-3)。直接つないだ場合と途中で TLS が終端される場合の違いを[図18-9](#figure-18-ldap-security-02)で比べます。

<a id="figure-18-ldap-security-02" name="figure-18-ldap-security-02"></a>

![図18-9 CBT が TLS 終端での中継を検出する](../images/18-ldap-security-02.png)

**図18-9**　CBT が TLS 終端での中継を検出する

[図18-9](#figure-18-ldap-security-02)から分かるとおり、クライアントと DC が単一の TLS 接続で直接つながっている場合は、両者が TLS セッションから求める CBT が一致します。一方、途中のプロキシ機器や攻撃者が TLS を終端して前後に別々の TLS 接続（TLS A と TLS B）を張ると、クライアント側と DC 側で計算する CBT が食い違うため、DC が中継を検出できます。

攻撃者が中継した認証データには、クライアントと攻撃者の間の TLS セッションから求めた CBT が入っています。攻撃者と DC の間の TLS セッションはそれとは別なので、DC が求める CBT とは一致せず、DC は認証を拒否します[[2]](#ch18-ref-2)。CBT は、利用者かサーバーの資格情報を知らなければ得られないセッション鍵で署名または暗号化されて送られるので、攻撃者が DC 側の値に書き換えることもできません[[3]](#ch18-ref-3)。正規の構成でも、ロードバランサーなどの機器がクライアントの TLS を終端し、DC へ別の TLS を張る構成では、TLS セッションが別になるので、クライアントの CBT と DC の CBT が一致しません（[2.7節](#ch18-tls-endpoints)）。機器を通した接続で CBT の検証に失敗した場合は、まず機器が TLS をどこで終端しているかと、製品が CBT に対応しているかを調べてください。

<a id="ch18-channel-binding-6ac71a2" name="ch18-channel-binding-6ac71a2"></a>

#### 2.4.3 TLS＋SASL のバインドの順序

TLS 上の SASL バインドは、次の順で進みます。どの段階で失敗したかによって調べる対象が変わるため、クライアントと DC のやり取りの順序を[図18-10](#figure-18-ldap-security-09)に示します。

<a id="figure-18-ldap-security-09" name="figure-18-ldap-security-09"></a>

![図18-10 TLS 上の SASL バインドが進む順序](../images/18-ldap-security-09.png)

**図18-10**　TLS 上の SASL バインドが進む順序

[図18-10](#figure-18-ldap-security-09)では、TLS の開始から LDAP 操作の送信までが複数の段階に分かれており、証明書の検証で失敗するとその時点で接続が止まるため、SASL の認証や ACL の評価へは進みません。TLS が確立した後にクライアントと DC の双方が自身の TLS セッションから CBT を計算し、直接つながっていれば同じ値が一致してバインドが完了します。各段階の具体的な内容は次の一覧のとおりです。

1. クライアントが DC の名前を解決し、TCP の接続を確立します。636 の LDAPS なら接続の直後に、389 の STARTTLS なら StartTLS の拡張操作の後に、TLS を開始します。
2. TLS ハンドシェイクでサーバー証明書を受け取り、名前、信頼、用途などを検証します。ここで失敗した場合は、SASL や LDAP の ACL より前の段階の問題です。
3. クライアントは、TLS セッションから CBT を求めます。サーバー側も、自分の TLS セッションから同じように値を求めます。
4. クライアントが SASL バインドを開始し、SSPI に CBT を渡して、CBT を含む認証データを作ります。
5. DC が認証と CBT を検証します。ポリシーに応じて、必要な CBT の欠落、不正な形式、不一致を拒否します。
6. バインドが成立した後、LDAP の操作を TLS の保護の下で送ります。オブジェクトや属性へのアクセスの可否は、操作のたびに別に評価されます。

チャネルバインディングは NTLM のためだけのものではありません。TLS 上の Kerberos の SASL バインドにも適用され、Kerberos 自身の相互認証と再送の検出に、TLS セッションへの結び付けという保証を加えます[[2]](#ch18-ref-2)。チャネルバインディングの主な対象が NTLM のリレーとされるのは、Kerberos がもともとサービス名と相互認証によって、リレーの危険を小さくしているからです。NTLM のリレーと拡張保護は LDAP 以外の受信サービスにも共通します（[第32章](32-ntlm-authentication.md#ch32-relay-epa)）。

<a id="ch18-channel-binding-67b8c96" name="ch18-channel-binding-67b8c96"></a>

#### 2.4.4 TLS を使わない SASL のセッション

389番ポートで TLS を使わない SASL のセッションには、結び付ける TLS セッションがないので、チャネルバインディングは適用されません[[2]](#ch18-ref-2)。このセッションを守るのは LDAP 署名と sealing です。したがって、チャネルバインディングのポリシーを Always にしても、TLS を使わない SASL の通信には何の効果もありません。署名のないバインドを拒否するには署名を要求し、内容を読まれないようにするには sealing か TLS を使います。

<a id="ch18-channel-binding-ba3893b" name="ch18-channel-binding-ba3893b"></a>

#### 2.4.5 TLS 上のシンプルバインドとクライアント証明書

TLS 上のシンプルバインドは、LDAP のチャネルバインディングの対象外です。このセッションでは、パスワードを守るのは TLS だけで、CBT の情報は加わらず、LDAP 署名も働きません[[1]](#ch18-ref-1)[[3]](#ch18-ref-3)。チャネルバインディングのポリシーを Always にした DC でも、TLS 上のシンプルバインドは受け入れられ、パスワードが TLS のセッションに結び付けられることはありません。これはチャネルバインディングの設定が適用されていないのではなく、Always が TLS 上の SASL バインドにだけ働く設定だからです。このセッションの安全性は、クライアントがサーバー証明書をどれだけ正しく検証するかで決まります[[3]](#ch18-ref-3)。より強い構成にできるなら、TLS 上で Kerberos の SASL バインドを使い、チャネルバインディングを有効にします[[2]](#ch18-ref-2)。

TLS 上のクライアント証明書による認証でも、CBT は交換されません。[2.2.3節](#ch18-bind-methods-0cf2f01)で述べたとおり、証明書による認証そのものがリレーを防ぐからです[[2]](#ch18-ref-2)。この場合も、DC 側の証明書のアカウントへの対応付け（強いマッピングを含みます。[第58章 2.1節](58-certificate-account-mapping.md#ch58-trust-and-mapping)）と、クライアント側のサーバー証明書の検証は引き続き必要です[[3]](#ch18-ref-3)。

さらに詳しく：[3.1 Windows Server 2025 の既定とアップグレード](#ch18-server-defaults)

実機で確かめる：[4.6.2 CBT のイベント](#ch18-signing-cbt-events-0faf693)

<a id="ch18-cbt-policy" name="ch18-cbt-policy"></a>

### 2.5 チャネルバインディングのポリシー

チャネルバインディングのポリシーは、CBT 未対応クライアントとの互換性を保ちながら段階的にリレー対策を強制するために 3つの値で制御します。ポリシーが未構成のときは、OS ごとの既定値が適用されます（[3.1節](#ch18-server-defaults)）。

<a id="ch18-cbt-policy-8a834fc" name="ch18-cbt-policy-8a834fc"></a>

#### 2.5.1 ポリシーの3つの値

次の表は、チャネルバインディングのポリシー「Domain controller: LDAP server channel binding token requirements」の 3つの値と、TLS 上の SASL バインドでの意味を示します。値の列は、このポリシーが設定するレジストリ値 `LdapEnforceChannelBinding` の数値です[[2]](#ch18-ref-2)。

| 値 | ポリシー名 | TLS＋SASL での意味 |
|---|---|---|
| 0 | Never | CBT を検証しない |
| 1 | When supported | 対応クライアントには正しい CBT を求め、非対応を許容し、監査のイベントを記録 |
| 2 | Always | 適用対象のすべてのクライアントに有効な CBT を求める |

When supported は、クライアントが送ってきた CBT を確かめずに通す設定ではありません。形式の正しくない CBT を送ったクライアントや、CBT に対応しているのに CBT を送らなかったクライアントは、CBT の検証に失敗します（[2.8.1節](#ch18-audit-events)のイベント 3039）[[2]](#ch18-ref-2)。拒否されずに済むのは、CBT に対応していないクライアントだけです。Always にすると、TLS 上の SASL バインドのすべてに有効な CBT が求められます。ただし、シンプルバインドが CBT を伴う方式に変わるわけではないので、TLS 上のシンプルバインドは引き続き受け入れられます（[2.4.5節](#ch18-channel-binding-ba3893b)）。3つの設定値によってクライアントごとの扱いがどう変わるかを[図18-11](#figure-18-ldap-security-11)で比較します。

<a id="figure-18-ldap-security-11" name="figure-18-ldap-security-11"></a>

![図18-11 チャネルバインディングのポリシーの値とクライアントの扱い](../images/18-ldap-security-11.png)

**図18-11**　チャネルバインディングのポリシーの値とクライアントの扱い

[図18-11](#figure-18-ldap-security-11)では、Never・When supported・Always の 3つの設定値では、クライアントの挙動に応じた受け入れ条件が異なります。形式の正しくない CBT を送った場合や、CBT に対応しているのに送らなかった場合（「誤った CBT」）は、Never とは異なり When supported の時点ですでに拒否されます。さらに Always へ引き上げると、CBT に未対応のクライアントも拒否対象になります。Alwaysへ引き上げたときに拒否される接続元を事前に洗い出すための監査イベント 3074 と 3075 は、When supported または Always の下で診断レベルが 2 のときに記録されます[[2]](#ch18-ref-2)[[5]](#ch18-ref-5)。When supported では 3039 に現れない CBT 未提供の接続も 3074・3075 に記録され、イベント本文の `Client supports channel binding` と `Client permitted in when supported mode` から CBT 対応の有無と When supported での許可有無を判別できます（2.8.1節、[4.6.2節](#ch18-signing-cbt-events-0faf693)）。

さらに詳しく：[3.1 Windows Server 2025 の既定とアップグレード](#ch18-server-defaults)

実機で確かめる：[4.3 GPO とレジストリで署名と CBT の設定を確認する](#ch18-cbt-policy-250e863)

<a id="ch18-protection-combinations" name="ch18-protection-combinations"></a>

### 2.6 保護の組み合わせと残るリスク

構成ごとに、機密性と完全性を提供する層と、残るリスクが決まります。

保護の仕組みの組み合わせごとに、機密性と完全性をどの層が提供し、何に注意が要るかを次に示します[[2]](#ch18-ref-2)。

| セッション | 機密性 | 完全性 | 主な注意 |
|---|---|---|---|
| 389 シンプルバインド、TLS なし | なし | なし | 資格情報が平文で流れる |
| 389 SASL、署名のみ | なし | SASL 署名 | 内容は読める。NTLM ではリレーを防げない |
| 389 SASL 暗号化（sealing） | SASL | SASL | NTLM ではリレーを防げない。Kerberos なら相互認証が働く |
| TLS＋シンプルバインド | TLS | TLS | 証明書の検証が必要。チャネルバインディングの対象外 |
| TLS＋NTLM SASL、CBT なし | TLS | TLS | NTLM のリレーを防げない |
| TLS＋SASL、CBT あり | TLS | TLS＋認証の結び付け | クライアントが CBT に対応し、正しく渡す必要がある |
| TLS＋Kerberos SASL＋CBT | TLS | TLS＋Kerberos＋認証の結び付け | 最も強い組み合わせ。ライブラリーの対応、SPN、証明書がそろう必要がある |

社内のネットワークだけで使う LDAP でも、通信の保護は要ります。社内の端末が 1台侵害されれば、そこから同じネットワークの通信を採取でき、経路上の機器や設定の誤りからも通信は漏れ得ます。一方で、TLS が守れるのは通信路の上だけです。バインドに使うアカウントへの過大な権限、検索結果のログへの書き出し、アプリケーションによる資格情報の保存、誤ったオブジェクトの変更は、TLS では防げません。

署名・CBT を強制しても、認証した主体に過大な ACL を与えればディレクトリの改変は正規操作として行えます。通信保護と最小権限は両方必要であり、どちらかが他方を置き換えるものではありません。

さらに詳しく：[3.2 設定値・既定値・上限の一覧](#ch18-reference-values)

実機で確かめる：[4.5.2 一般ユーザーでのバインド成功と変更権限拒否の分離を確認する](#ch18-observe-bind-vs-authz)

<a id="ch18-tls-endpoints" name="ch18-tls-endpoints"></a>

### 2.7 プロキシ、ロードバランサー、接続に使う名前

中間機器と接続名の設計は、TLS の証明書検証、Kerberos の SPN 照合、CBT の一致をすべて成立させるために重要です。

ロードバランサーが TCP の接続をそのまま DC へ転送するだけなら、TLS はクライアントと DC の間で張られるので、両者が求める CBT は一致します。これに対し、ロードバランサーが TLS を終端し、そこから DC へ別の TLS を張る構成では、クライアントが見る TLS セッション（とサーバー証明書）と DC が見る TLS セッションが別になるので、クライアントが求めた CBT は DC の値と一致しません。この構成は[図18-9](#figure-18-ldap-security-02)の TLS を途中で終端する経路と同じです。CBT を要求する DC の前にこのような機器を置くなら、その製品が SASL と CBT をどう扱うかを、製品ごとに確かめる必要があります。

接続に失敗したときは、どの段階で失敗したかで原因が分かれます。TLS のハンドシェイクが証明書の名前の不一致などで失敗するなら、バインドより前の段階で止まっているので、CBT のイベントは DC に記録されません。ハンドシェイクに成功した後に SASL のバインドが拒否され、DC に 3039 が記録されるなら（診断レベル、つまり DC の `NTDS\Diagnostics` の `16 LDAP Interface Events` の値が 2 のとき。[4.6.1節](#ch18-signing-cbt-events-ab3a57d)）、CBT の検証で失敗しています[[2]](#ch18-ref-2)。どちらも署名の要件とは別の問題なので、署名の設定を変えても直りません。証明書検証で止まる場合とバインド検証で止まる場合の違いを[図18-12](#figure-18-ldap-security-03)に示します。

<a id="figure-18-ldap-security-03" name="figure-18-ldap-security-03"></a>

![図18-12 LDAP で証明書を検証する段階とバインドを検証する段階](../images/18-ldap-security-03.png)

**図18-12**　LDAP で証明書を検証する段階とバインドを検証する段階

[図18-12](#figure-18-ldap-security-03)が示すように、接続名とサーバー証明書の名前が一致しない場合は TLS の確立前に処理が止まるため、SASL バインドは始まらず DC にも CBT のイベントは残りません。一方、TLS の確立後に SASL バインドの CBT 検証で拒否された場合は、診断レベルが 2 であれば DC にイベント 3039 が記録されます。どちらも接続失敗として見えますが、原因は別です。TLS の確立前に止まったのか、SASL バインドの CBT の検証で拒否されたのかで、調べる対象が変わります。

クライアントが接続に使う名前は、2つの別々の場所で突き合わせます。TLS では、その名前がサーバー証明書に含まれているかを調べ[[9]](#ch18-ref-9)、Kerberos では、その名前から作った `ldap/<名前>` の SPN のチケットを要求します（[第20章 2.3節](20-service-publication-spn.md#ch20-spn-and-tickets)）。DNS に別名を加えても、証明書の名前と SPN は自動では増えないため、別名で接続すると証明書の検証に失敗したり、Kerberos のチケットが得られずに NTLM になったりします。名前解決の障害を避けるために IP アドレスで接続した場合も同じで、IP アドレスが証明書に入っていなければ TLS の検証に失敗し、既定では Kerberos も使われません[[8]](#ch18-ref-8)。接続に指定する名前の種類によって証明書検証と SPN 照合の結果がどう変わるかを[図18-13](#figure-18-ldap-security-12)に示します。

<a id="figure-18-ldap-security-12" name="figure-18-ldap-security-12"></a>

![図18-13 接続に使う名前は証明書と SPN で照合される](../images/18-ldap-security-12.png)

**図18-13**　接続に使う名前は証明書と SPN で照合される

[図18-13](#figure-18-ldap-security-12)のとおり、DC の FQDN で接続した場合はサーバー証明書にも SPN にも一致するため、TLS 検証も Kerberos チケット取得も両方成立します。これに対し、DNS の別名や IP アドレスで接続すると、その名前やアドレスが証明書に含まれていなければ TLS の検証に失敗します。Kerberos 認証も、DNS の別名では対応する SPN が登録されていないためチケットを得られず、NTLM に切り替わります。IP アドレスでは、クライアントが既定で Kerberos を試みないため、NTLM などの方式が使われます[[8]](#ch18-ref-8)。なお、TLS を使わない SASL セッションでは証明書の検証が行われないため、Kerberos の成否だけが影響します。

2026年10月13日以降の更新を適用した DC は、LDAP への Kerberos の認証で、提示されたサービスチケットが、その DC に登録された LDAP の SPN（`ldap/<DC の FQDN>`）に対して発行されたものかを確かめます。ほかのサービスの SPN、たとえば `cifs/<DC の FQDN>` のチケットでバインドしようとすると、DC は `Invalid credentials` で拒否します。対象は Windows Server 2016〜2025 と、拡張セキュリティ更新プログラム（ESU）適用下の Windows Server 2012／2012 R2 の DC です。LDAP の署名や sealing を使わずに Common Internet File System（CIFS）の SPN のチケットでバインドしていた一部のストレージ製品では、この変更で AD への接続が失敗しました。この確認の動作は、DC のレジストリ `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` の `LdapSPNVerificationLevel`（REG_DWORD、既定は 1）で決まります[[10]](#ch18-ref-10)。

サードパーティー製 LDAP ライブラリーの CBT 対応、TLS 終端製品の透過動作、独自 SASL 実装の鍵・チャネルバインディング処理は、製品によって違います。チャネルバインディングの仕組みは、認証と TLS セッションの結合を定めるだけで、個々の製品やライブラリーがどの値をどのバイト列として扱うかは実装に依存するので、製品資料と実機で確かめてください。

<a id="ch18-observe-spn-verification" name="ch18-observe-spn-verification"></a>

#### 2.7.1 LdapSPNVerificationLevel と OS 更新ビルドの表示

2026年10月13日以降の更新を適用した DC では、`NTDS\Parameters` の `LdapSPNVerificationLevel` が未設定のとき既定値 `1` として動作し、`ldap/` SPN に対するサービスチケットを検証します[[10]](#ch18-ref-10)。DC（`dc01`）上の管理者 PowerShell で設定有無と OS ビルド・適用済み更新を取得するコマンドは次のとおりです。

```powershell
$v = Get-ItemProperty -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' -Name LdapSPNVerificationLevel -ErrorAction SilentlyContinue
"LdapSPNVerificationLevel: $(if ($v) { $v.LdapSPNVerificationLevel } else { '(not set -> default 1)' })"
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' | Select-Object ProductName, CurrentBuild, UBR | Format-List
Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 5 HotFixID, Description, InstalledOn | Format-Table -AutoSize
```

<a id="ch18-screen-verify-16-08" name="ch18-screen-verify-16-08"></a>

![画面18-3 LdapSPNVerificationLevel の未構成状態と OS ビルド・更新一覧](../images/captures/VERIFY-18-08.png)

**画面18-3**　LdapSPNVerificationLevel の未構成状態と OS ビルド・更新一覧

[画面18-3](#ch18-screen-verify-16-08)では、1行目の出力が `LdapSPNVerificationLevel: (not set -> default 1)` となっており、明示的な値は設定されていません。中段の `ProductName` は `Windows Server 2025 Datacenter`（`CurrentBuild: 26100`、`UBR: 33650`）、下段の `Get-HotFix` には `2026/10/13` 適用のセキュリティ更新プログラムが表示されています。2026年 10月以降のセキュリティ更新を含むビルドで `LdapSPNVerificationLevel` が未設定（既定値 `1`）であるため、この DC は Kerberos による LDAP バインド時に `ldap/<DC の FQDN>` の SPN に対して発行されたサービスチケットであることを検証し、`cifs/` など別サービスのチケットを使ったバインドを `Invalid credentials` で拒否する状態にあると判断できます[[10]](#ch18-ref-10)。

`LdapSPNVerificationLevel` が `1` または未設定のとき、DC は `ldap/` 以外の SPN（例：`cifs/`）のチケットによる LDAP バインドを `Invalid credentials` で拒否します。これが既定の状態です[[10]](#ch18-ref-10)。

さらに詳しく：[3.2 設定値・既定値・上限の一覧](#ch18-reference-values)

実機で確かめる：[4.8 FQDN・別名・IP アドレス接続による LDAPS TLS 検証結果の差を確認する](#ch18-observe-ldaps-name-check)

<a id="ch18-policy-rollout" name="ch18-policy-rollout"></a>

### 2.8 監査イベントと署名・CBT を必須にする順序

監査イベントの収集と段階的な展開は、既存のクライアントや機器の接続を止めずに署名と CBT を必須にするための手順です。

<a id="ch18-audit-events" name="ch18-audit-events"></a>

#### 2.8.1 署名と CBT の監査イベント

DC は LDAP 署名と CBT の状態を Directory Service ログ（`Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service））に記録します[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)[[5]](#ch18-ref-5)。個別の接続元（IP アドレスやアカウント名）まで記録するイベントを出すには、DC のレジストリ `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` の `16 LDAP Interface Events`（診断レベル）を既定の `0` から `2` に上げる必要があります。署名のイベント（2886〜2889）と CBT のイベント（3039〜3041、3074、3075）の意味と記録条件は次のとおりです（実機での取得例は[4.6節](#ch18-signing-cbt-events)を参照）。

| イベント | 対象 | 診断レベル | 意味と記録される条件 |
| --- | --- | --- | --- |
| 2886 | LDAP 署名 | 0以上 | DC が署名のない SASL バインドや平文のシンプルバインドを拒否しない構成であることを、起動時と 24時間ごとに警告します。 |
| 2887 | LDAP 署名 | 0以上 | 過去 24時間に許可した非保護バインド（平文シンプルバインドおよび署名なし SASL バインド）の件数を集計して記録します。 |
| 2888 | LDAP 署名 | 0以上 | 署名の要件を満たさないため拒否したバインドの件数を、24時間分まとめて記録します。 |
| 2889 | LDAP 署名 | 2以上 | 非保護バインドごとにクライアントの IP アドレス、認証を試みたアカウント名、`Binding Type` を記録します。 |
| 3039 | CBT | 2以上 | When supported または Always の下で、TLS 上のバインドが CBT 検証に失敗したことを記録します（不正な形式、対応クライアントの未送信、Always での未送信）。 |
| 3040 | CBT | 0以上 | CBT が Never のときに、CBT で保護されずに完了した LDAPS バインドの 24時間の件数集計を記録します。 |
| 3041 | CBT | 0以上 | CBT が Never のときに、起動時と 24時間ごとに CBT 検証の強制を促す通知を記録します。 |
| 3074 | CBT | 2以上 | TLS 上の SASL バインドで、不正な形式の CBT を送ったため、Always にすると CBT 検証に失敗する接続元クライアントを記録します（When supported または Always のとき）。イベント内の `Client supports channel binding`・`Client permitted in when supported mode`・`Audit result flags` で対応有無と許可有無を確認できます（対応更新の適用が必要）[[2]](#ch18-ref-2)[[5]](#ch18-ref-5)。 |
| 3075 | CBT | 2以上 | TLS 上の SASL バインドで CBT 情報を提供せず、Always にすると拒否される接続元クライアントを記録します（When supported または Always のとき）。イベント内のクライアント IP・アカウント・対応有無・監査フラグを確認できます（対応更新の適用が必要）[[2]](#ch18-ref-2)[[5]](#ch18-ref-5)。 |

<a id="ch18-policy-rollout-steps" name="ch18-policy-rollout-steps"></a>

#### 2.8.2 段階的に設定を厳しくする手順

監査イベントの意味を踏まえ、次の 8つの手順で影響を調べてから段階的に設定を厳しくします。全体の進め方は[図18-14](#figure-18-ldap-security-17)のとおりです。

<a id="figure-18-ldap-security-17" name="figure-18-ldap-security-17"></a>

![図18-14 要件を強める前の手順](../images/18-ldap-security-17.png)

**図18-14**　要件を強める前の手順

[図18-14](#figure-18-ldap-security-17)の手順では、保護の強化を現状を調べる段階（手順 1〜3）、未対応クライアントを直す段階（手順 4〜6）、ポリシーを厳しくする段階（手順 7・8）の 3つに分けて進めます。途中で問題が見つかったとしても環境全体の保護水準を引き下げるのではなく、未対応のシステム側を個別に修正するのが原則です。

1. LDAP を使うシステム、機器、ライブラリー、バインド方式、接続名、DC、TLS 終端を棚卸しします。
2. 全 DC の OS、更新、GPO の実効値、既定と明示設定を記録します。
3. 署名と CBT のイベントを、通常処理・月次処理・復旧処理を含む期間で確認します。
4. 平文のシンプルバインドを TLS へ移し、証明書の名前・信頼・失効確認を検証します。
5. SASL を使える構成は Kerberos、署名／暗号化（sealing）または TLS、CBT の対応を確かめます。
6. 非対応クライアントの更新・代替・隔離を決め、段階的に設定を厳しくします。
7. フェイルオーバー、別サイト、別 DC、証明書更新、SPN 変更、接続プール再作成を試験します。
8. 必要な承認・変更計画・影響範囲を用意し、ポリシー変更後も拒否と許可の両方を確認します。

この一覧は計画の順序であり、そのまま実行するコマンドではありません。診断レベルを上げると、DC の負荷と、ログに残るクライアントの名前や IP アドレスが増えるので、どの DC で、いつまで上げ、だれが読み、いつ戻すかを先に決めておいてください。問題が出たときは、環境全体の保護を下げず、未対応のシステムを特定して、そのシステムだけを直してください。こうすると、保護を保ったまま移行できます。LDAP 署名とチャネルバインディングを、NTLMv1 や RC4・NTLM の段階的な廃止と同じ手順に並べ、それぞれの未対応件数がゼロになったことを確かめながら順に厳しくする例は、[第76章 2.4.4節](76-cloud-identity-migration.md#ch76-gates-protocols)にあります。

<a id="ch18-observe-ldap-signing-2886-2889" name="ch18-observe-ldap-signing-2886-2889"></a>

#### 2.8.3 Windows Server 2025 新規 DC の署名関連イベントの表示

署名を必須にしている Windows Server 2025 の新規 DC では、既定の診断レベル `0` の下で警告 `2886` や許可集計 `2887` は記録されず、拒否した非保護バインドの 24時間集計であるイベント `2888` が記録されます（[3.1.1節](#ch18-server-defaults-46768b6)）。**イベントビューアー（`eventvwr.msc`）** で `Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service）を開いてください。**［現在のログをフィルター］**（`Filter Current Log...`）→ **［XML］** タブ → **［手動でクエリを編集する］** に、次の XPath 1.0 式を指定して絞り込みます。同じ式は `Get-WinEvent -LogName 'Directory Service' -FilterXPath` でも使えます。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[(EventID=2886 or EventID=2887 or EventID=2888 or EventID=2889)]]
```

```powershell
Get-WinEvent -LogName 'Directory Service' `
    -FilterXPath "*[System[(EventID=2886 or EventID=2887 or EventID=2888 or EventID=2889)]]" `
    -MaxEvents 8 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, LevelDisplayName -AutoSize
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' |
    Select-Object LDAPServerIntegrity, LdapEnforceChannelBinding |
    Format-List
```

<a id="ch18-screen-verify-16-14" name="ch18-screen-verify-16-14"></a>

![画面18-4a イベントビューアーの Directory Service ログで署名関連イベント（2886〜2889）を絞り込んだ一覧（Windows Server 2025 新規 DC）](../images/captures/VERIFY-18-14.png)

**画面18-4a**　イベントビューアーの Directory Service ログで署名関連イベント（2886〜2889）を絞り込んだ一覧（Windows Server 2025 新規 DC）

<a id="ch18-screen-verify-16-14-prop" name="ch18-screen-verify-16-14-prop"></a>

![画面18-4b イベントのプロパティ（全般タブ）で確認したイベント 2888（拒否した非保護バインドの24時間集計）](../images/captures/VERIFY-18-14-prop.png)

**画面18-4b**　イベントのプロパティ（全般タブ）で確認したイベント 2888（拒否した非保護バインドの24時間集計）

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Directory Service` | イベントビューアーで `Directory Service` ログのイベント ID `2886〜2889` を絞り込んだ結果 |
| ソース | `ActiveDirectory_DomainService`（プロバイダー名：`Microsoft-Windows-ActiveDirectory_DomainService`） | AD DS の LDAP インターフェイスからの記録 |
| イベント ID | 画面に見える 3行は `2888` が 2件、`2889` が 1件 | 見えている行に、署名任意を示す警告 `2886` や許可集計の `2887` はない。既定の診断レベル `0` でも記録される拒否した非保護バインドの 24時間集計（`2888`、`Information`）が 2件（2026/11/14 と 2026/11/27）、診断レベルを `2` にしたときだけ記録される個別の記録（`2889`、`Information`）が 1件（2026/11/26）ある |
| 対象 DC の既定動作 | Windows Server 2025 新規展開 | 強制ポリシー未構成でも実効動作は署名必須・CBT When supported になっている（[3.1.5節](#ch18-observe-ws2025-ldap-signing-cbt)） |

[画面18-4a](#ch18-screen-verify-16-14)のフィルター一覧では、署名が任意だった Windows Server 2022 の DC（[画面18-19a](#ch18-screen-verify-16-07-a)）とは対照的に、見えている行には警告の `2886` や許可集計の `2887` がなく、既定の診断レベル `0` の下で拒否した非保護バインドの 24時間集計であるイベント `2888`（`Information`）が 2件記録されています。この一覧には、診断レベルを `2` にしたときだけ記録されるイベント `2889` も 1件含まれています（[2.8.1節](#ch18-audit-events)）。[画面18-4b](#ch18-screen-verify-16-14-prop)の **［イベントのプロパティ］**（**［全般］** タブ）では、直近 24時間に拒否した未署名 SASL バインド件数と平文シンプルバインド件数の内訳を確認できます。個別の接続元とアカウントまで特定したい場合は、[4.6.1節](#ch18-signing-cbt-events-ab3a57d)のように診断レベルを `2` に上げてイベント `2889` を採取してください。DC が署名を要求するかどうかによって、記録されるイベントの組は次のように切り替わります。

| DC の署名の要求 | 診断レベル `0` で記録されるイベント | 診断レベル `2` で追加されるイベント |
| --- | --- | --- |
| 署名任意（署名のレベルが `None` で、強制のポリシーも無効） | `2886`（警告・24時間ごと）、`2887`（許可した非保護バインドの 24時間集計） | `2889`（許可された非保護バインドの接続元・アカウント・方式） |
| 署名必須（Windows Server 2025 新規展開の既定） | `2888`（拒否した非保護バインドの 24時間集計。`2886`/`2887` は出ない） | `2889`（拒否されたものを含む非保護バインド試行の接続元・アカウント・方式） |

さらに詳しく：[3.1 Windows Server 2025 の既定とアップグレード](#ch18-server-defaults)

実機で確かめる：[4.6 署名と CBT のイベントを確認する](#ch18-signing-cbt-events)、[4.9.1 Directory Service ログのイベントの取得](#ch18-diagnosis-23566b8)

<a id="ch18-observations" name="ch18-observations"></a>

### 2.9 状態の確認に使う値とコマンド

LDAP の保護設定と接続障害の調査では、DC 側のポリシー実効値、監査イベント、クライアント側の署名・暗号化設定、証明書と SPN 検証を分けて確認します。

| 値・状態 | 何を示すか | 確認する方法 | 説明と実例 |
| --- | --- | --- | --- |
| `LDAPServerIntegrity` と `LdapEnforceChannelBinding` | DC の署名レベルとチャネルバインディングのポリシー構成値（未設定時は OS と展開条件の既定が働く） | `Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters'`、[画面18-7d](#ch18-screen-verify-16-05-d) | [2.5.1節](#ch18-cbt-policy-8a834fc)、[3.1.5節](#ch18-observe-ws2025-ldap-signing-cbt)、[4.3節](#ch18-cbt-policy-250e863) |
| `LDAPClientIntegrity` と `ldapclientconfidentiality` | クライアント側の署名要件と非 TLS SASL 暗号化（sealing）の既定設定 | `Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\ldap'` | [3.1.4節](#ch18-server-defaults-dbf1103)、[4.5.1節](#ch18-observe-server-defaults)、[4.3節](#ch18-cbt-policy-250e863) |
| イベント 2886〜2888 | 署名任意時の警告（2886）、許可した非保護バインドの 24時間集計（2887）、拒否件数集計（2888） | `Get-WinEvent -FilterHashtable @{ LogName='Directory Service'; Id=2886..2888 }` | [2.8.1節](#ch18-audit-events)、[2.8.3節](#ch18-observe-ldap-signing-2886-2889)、[4.9.1節](#ch18-diagnosis-23566b8) |
| イベント 2889 の `Client IP address` と `Binding Type` | 診断レベル 2 で記録される個々の非保護バインドの接続元、アカウント、方式 | `Get-WinEvent -FilterHashtable @{ LogName='Directory Service'; Id=2889 }`、[画面18-12b](#ch18-screen-verify-16-06-b) | [2.8.1節](#ch18-audit-events)、[4.6.1節](#ch18-signing-cbt-events-ab3a57d) |
| イベント 3039〜3041、3074・3075 | CBT 検証失敗（3039）、Never 時の集計・通知（3040・3041）、Always 時に拒否される接続元（3074・3075） | `Get-WinEvent -FilterHashtable @{ LogName='Directory Service'; Id=3039,3040,3041,3074,3075 }` | [2.8.1節](#ch18-audit-events)、[4.6.2節](#ch18-signing-cbt-events-0faf693)、[4.9.1節](#ch18-diagnosis-23566b8) |
| `LdapSPNVerificationLevel` | Kerberos による LDAP バインドで `ldap/` SPN のチケットを検証するか（既定 `1`） | `Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' -Name LdapSPNVerificationLevel` | [2.7節](#ch18-tls-endpoints)、[2.7.1節](#ch18-observe-spn-verification) |
| LDAPS サーバー証明書 | DC の個人用ストアにある証明書の Subject、SAN、EKU、有効期限、秘密鍵 | `Get-ChildItem Cert:\LocalMachine\My`、[画面18-2](#ch18-screen-verify-16-12) | [2.3.3節](#ch18-protection-layers-d1c18ec)、[2.3.4節](#ch18-observe-dc-ldaps-cert-store)、[4.4.1節](#ch18-observe-ldaps-tls-version-cert) |
| AD LDS の `LDAPServerIntegrity` | AD LDS インスタンス固有の LDAP 署名要件とポート番号 | `Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\ADAM_<インスタンス名>\Parameters'` | [2.1節](#ch18-ldap-protection-scope)、[2.1.1節](#ch18-observe-adlds-instance-signing-reg) |

<a id="ch18-details" name="ch18-details"></a>

## 3. 詳細：Windows Server 2025 の既定とポリシーの内部仕様

<a id="ch18-server-defaults" name="ch18-server-defaults"></a>

### 3.1 Windows Server 2025 の既定とアップグレード

前提：[2.3 4つの保護層](#ch18-protection-layers)、[2.5 チャネルバインディングのポリシー](#ch18-cbt-policy)、[2.8 監査イベントと署名・CBT を必須にする順序](#ch18-policy-rollout)

どの保護が実際に働くかは、DC とクライアントの既定値で決まります。その既定は Windows のバージョンによって違い、DC については、新しく展開したのかアップグレードしたのかによっても違います。DC の署名とチャネルバインディングの既定が決まる条件分岐を[図18-15](#figure-18-ldap-security-10)に示します。

<a id="figure-18-ldap-security-10" name="figure-18-ldap-security-10"></a>

![図18-15 DC の署名と CBT の既定を決める分岐](../images/18-ldap-security-10.png)

**図18-15**　DC の署名と CBT の既定を決める分岐

[図18-15](#figure-18-ldap-security-10)から読み取れるように、Windows Server 2016／2019／2022 の DC では署名が任意、チャネルバインディングのポリシーは Never が既定です。一方、Windows Server 2025 の DC は新規展開かアップグレードかで動作が変わり、新規展開なら署名を要求しチャネルバインディングは When supported が既定になります。アップグレードした場合は設定済みの署名・チャネルバインディングのポリシーがそれぞれ維持され、署名のポリシーが未設定だった DC は署名を要求する動作に変わります（チャネルバインディングが既定で When supported になるのは新規展開のみであるため、アップグレード環境では GPO とレジストリの実効値を確認します）。また、強制のポリシーが有効になっている場合は、署名のレベル設定にかかわらず署名が要求されます。

<a id="ch18-server-defaults-46768b6" name="ch18-server-defaults-46768b6"></a>

#### 3.1.1 新しい AD 展開

Windows Server 2025 以降の新しい AD 展開では、既定で署名が要求されます[[1]](#ch18-ref-1)。DC の署名の要件は、2つのポリシーで決まります。1つは署名のレベルを決める「Domain controller: LDAP server signing requirements」（None か Require signing）で、もう 1つは強制の「Domain controller: LDAP server signing requirements enforcement」です。強制のポリシーが有効なら、レベルの設定にかかわらず署名が要求されます。新規展開では、強制のポリシーを構成していない状態が、有効と同じ扱いになります[[1]](#ch18-ref-1)[[4]](#ch18-ref-4)。

このため、署名のレベルのポリシーが None になっていても、強制のポリシーが有効なら DC は署名を要求します（[画面18-7a](#ch18-screen-verify-16-05-a)と[画面18-7d](#ch18-screen-verify-16-05-d)）。DC 側で既定になるのは**署名の要求**であり、署名のみを使う古いクライアントも要件を満たします。SASL 暗号化（sealing）自体は DC 側で必須として強制されません。DC が実際に署名を要求しているかは、2つのポリシーの実効値、DC の OS と更新、その[フォレスト](../GLOSSARY.md#term-forest)を新しく作ったのかアップグレードしたのかを合わせて判断する必要があります。署名の要件は各 DC に適用されたポリシーと OS で個別に決まるため、既存フォレストに Windows Server 2025 の DC を加えても、ほかの DC の要件は変わりません。

チャネルバインディングのポリシーは、Windows Server 2025 の新規展開では **When supported** が既定（Always とは別）です。When supported の下では、CBT に対応したクライアントに正しい CBT の送信を求めつつ、未対応のクライアントの接続は許容します。さらに、CBT を伴わない接続の監査が既定で有効になるため[[2]](#ch18-ref-2)、記録されたイベント（[2.8.1節](#ch18-audit-events)、[4.6.2節](#ch18-signing-cbt-events-0faf693)）で未対応クライアントを洗い出してから Always へ進める段階的な移行が可能です。

<a id="ch18-server-defaults-ee0bd3a" name="ch18-server-defaults-ee0bd3a"></a>

#### 3.1.2 既存環境のアップグレード

既存の環境を Windows Server 2025 へアップグレードしても、以前から設定済みのサーバー側・クライアント側の LDAP 署名ポリシーおよびチャネルバインディングのポリシー（`LdapEnforceChannelBinding`）は維持されます[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)。一方、**既存の LDAP サーバー署名ポリシーが設定されていない場合、Windows Server 2025 は既定で署名を要求します**[[1]](#ch18-ref-1)。チャネルバインディングが既定で When supported になるのは新しい AD 展開であり[[2]](#ch18-ref-2)、既存フォレストのアップグレードや DC 追加では GPO と各 DC の `NTDS\Parameters` の実効値を確認します。

アップグレードした DC が署名を要求するかどうかは、アップグレードの前に署名のポリシーを設定していたかで分かれます。たとえば Windows Server 2022 の DC で署名のポリシーを明示していたなら、2025 にアップグレードしてもその設定が保たれます[[1]](#ch18-ref-1)。何も設定していなかったなら、アップグレードの後は署名が要求されるので、署名をしないクライアントは接続できなくなります。アップグレードの前に、イベント 2887 や 2889（[2.8.1節](#ch18-audit-events)、[4.6.1節](#ch18-signing-cbt-events-ab3a57d)）で署名をしないクライアントを調べておく必要があるのはこのためです。新しい [DC の昇格](../GLOSSARY.md#term-dc-promotion)、既存の DC のインプレースアップグレード、ドメイン内のほかの DC では、どのポリシーが適用されるかが違うので、DC ごとに確かめてください。

<a id="ch18-server-defaults-86fa26e" name="ch18-server-defaults-86fa26e"></a>

#### 3.1.3 Windows Server 2016／2019／2022

Windows Server 2016／2019／2022 も LDAP 署名とチャネルバインディングの機能を持ち、ポリシーで要求できます。ただし既定では、署名は任意（署名のあるバインドもないバインドも受け入れる）で、チャネルバインディングのポリシーは Never です[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)。チャネルバインディングのポリシーと監査イベントは、セキュリティ更新（KB4520412）によって段階的に加わりました。どの更新も、署名とチャネルバインディングの既定値は変えていません[[2]](#ch18-ref-2)[[5]](#ch18-ref-5)。

| 更新の日付 | 対象の OS | 加わったもの |
| --- | --- | --- |
| 2020年 3月 10日 | サポート対象の Windows Server 各世代 | チャネルバインディングのポリシー（`LdapEnforceChannelBinding`）、イベント `3039`・`3040`・`3041` |
| 2023年 8月 8日 | Windows Server 2022 | CBT 非対応のクライアントを調べるイベント `3074`・`3075`（手動の有効化が必要） |
| 2023年 10月 10日 | Windows Server 2019 | イベント `3074`・`3075`（手動の有効化が必要） |
| 2023年 11月 14日 | Windows Server 2022 | `3074`・`3075` の手動の有効化が不要になり、既定で監査可能 |
| 2024年 1月 9日 | Windows Server 2019 | `3074`・`3075` の手動の有効化が不要になり、既定で監査可能 |

ここでいう手動の有効化は、更新を適用した後にイベント `3074`・`3075` を記録できるようにする追加の手順で、診断レベルの設定とは別のものです。診断レベルは、更新の日付にかかわらず `2` 以上が必要です[[5]](#ch18-ref-5)。参考資料 [2] には、2023年 3月の更新で CBT の監査が既定で有効になると読める記述がありますが、更新ごとの日付は KB4520412 の表に従ってください。上の表は後者に合わせています。同じ OS でも、どの更新まで適用したかで記録されるイベントが違うので、ポリシーの値が同じでも、得られる監査の情報が同じとは限りません。

既定が任意なのは、既存のアプリケーションや機器との互換性を保つためであり、保護しない通信を勧めているわけではありません[[1]](#ch18-ref-1)。古い OS の DC でも、イベントで署名や CBT に対応しないクライアントを見つけてから、要求の水準を引き上げられます。また、DC の OS をアップグレードしても、LDAP を使うアプリケーションのライブラリーは変わらないので、クライアント側の対応は別に計画する必要があります。

セキュリティアドバイザリ ADV190023 とサポート記事 KB4520412 には、LDAP の署名とチャネルバインディングを段階的に展開した表が載っています。この表は 2020年から 2024年にかけての移行日程を記録したものであり、Windows Server 2025 の既定値は本節の区分に従います[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)[[3]](#ch18-ref-3)[[5]](#ch18-ref-5)。

<a id="ch18-server-defaults-dbf1103" name="ch18-server-defaults-dbf1103"></a>

#### 3.1.4 クライアント

クライアント側の既定も、Windows のバージョンで違います。Windows Server 2025 と Windows 11 24H2 以降の組み込み LDAP クライアント（`wldap32.dll`）は、TLS を使わない SASL バインドの後に**既定で LDAP 暗号化（sealing）**を有効にします[[1]](#ch18-ref-1)[[11]](#ch18-ref-11)。それより前の Windows クライアントは、既定では暗号化せずに署名だけを交渉（Negotiate signing）し、暗号化するかどうかはアプリケーションが決めます[[1]](#ch18-ref-1)。

Windows クライアントの署名要件は、セキュリティオプションのポリシー「**Network security: LDAP client signing requirements**」（レジストリ `HKLM\SYSTEM\CurrentControlSet\Services\ldap` の `LDAPClientIntegrity`）で構成します[[4]](#ch18-ref-4)。選択肢は `None`（`0`）、`Negotiate signing`（`1`、Windows の既定）、`Require signing`（`2`）の 3つです。`Negotiate signing` は段階的な展開に適しており、サーバーが対応していれば署名を使います。一方、クライアント側を `Require signing` に設定すると、LDAP 署名に対応しないサーバーとは接続できなくなります[[4]](#ch18-ref-4)。サービスの中断を防ぐには、DC 側で署名を必須にする前にクライアント側の構成を整えてください。DC のイベント 2889 が記録されなくなったことを確かめてから、DC 側の要件を引き上げてください[[4]](#ch18-ref-4)。Windows Server 2025 と Windows 11 24H2 以降の組み込み LDAP クライアントが既定で暗号化（sealing）を有効にしていることは[[1]](#ch18-ref-1)[[11]](#ch18-ref-11)、`HKLM\SYSTEM\CurrentControlSet\Services\ldap` キーの `ldapclientconfidentiality = 1` として確認できます（[第17章 4.12節](17-directory-search.md#ch17-observe-client-ldap-service-reg)）。

この既定とポリシーが適用されるのは、Windows に組み込まれた LDAP クライアント（それを使う Active Directory Service Interfaces（ADSI）や `System.DirectoryServices` / `System.DirectoryServices.Protocols` を含む）です。OpenLDAP や Java、機器独自の LDAP ライブラリーは、Windows 上で動いていてもそれぞれのライブラリーの既定に従います。アプリケーションがシンプルバインドを使っていたり、独自の TLS 設定を持っていたりすれば、OS 標準クライアントの既定はその通信に関係しません。プロキシや接続プールを経由する場合は、DC から見た接続元がその機器やプロセスになるので、実際に DC へ接続している主体も合わせて確かめてください。

Windows Server 2025 の DC と AD LDS インスタンスは、機密属性を対象にする追加・検索・変更の LDAP 操作を、接続が暗号化されているときにだけ受け付けます[[11]](#ch18-ref-11)[[16]](#ch18-ref-16)。Windows 11 24H2 以降と Windows Server 2025 のメンバーサーバー上のクライアントは既定で暗号化するので、この要件の影響を受けません。それより前の Windows や Windows 以外のクライアントが暗号化されていない接続で操作すると、機密属性を含むオブジェクトの追加と、機密属性の変更は `INSUFF_ACCESS_RIGHTS` で失敗します（イベント `3081`・`3080`）。検索はエラーにならず、結果に機密属性が含まれません（イベント `3079`）[[16]](#ch18-ref-16)。クライアント側で `LDAP_OPT_ENCRYPT` セッションオプションを設定するか、Windows 11 24H2 以降または Windows Server 2025 をクライアントにすると、暗号化した接続で操作できます[[16]](#ch18-ref-16)。

<a id="ch18-observe-ws2025-ldap-signing-cbt" name="ch18-observe-ws2025-ldap-signing-cbt"></a>

#### 3.1.5 Windows Server 2025 新規 DC の既定値の表示

Windows Server 2025 で新規展開したフォレストの DC では、`NTDS\Parameters` の `LDAPServerIntegrity` が `1`、`LdapEnforceChannelBinding` が未設定であっても、強制ポリシー未構成と OS 既定により実効動作は署名必須・CBT When supported になります[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)。DC（`dc01`）上で初期値と OS エディションを取得するコマンドは次のとおりです。

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' |
    Select-Object LDAPServerIntegrity, LdapEnforceChannelBinding |
    Format-List
(Get-CimInstance Win32_OperatingSystem).Caption
```

<a id="ch18-screen-verify-16-13" name="ch18-screen-verify-16-13"></a>

![画面18-5 Windows Server 2025 新規 DC の NTDS\Parameters 署名・CBT 設定](../images/captures/VERIFY-18-13.png)

**画面18-5**　Windows Server 2025 新規 DC の NTDS\Parameters 署名・CBT 設定

[画面18-5](#ch18-screen-verify-16-13)では、`Microsoft Windows Server 2025 Datacenter` 上の `NTDS\Parameters` で `ldapserverintegrity : 1`、`LdapEnforceChannelBinding` が空欄（未設定）となっています。[3.1.1節](#ch18-server-defaults-46768b6)のとおり、`ldapserverintegrity` の数値が `1` でも、新規展開では強制ポリシー（`Enforcement`）の未構成状態が有効として働くため LDAP 署名が要求され、未設定の `LdapEnforceChannelBinding` は OS 既定の When supported（`1` 相当）として評価されます[[1]](#ch18-ref-1)[[2]](#ch18-ref-2)。レジストリ値だけを見ると「署名なし・CBT 無効」に見えますが、この DC は署名を要求し、チャネルバインディングは When supported で動作します。

実機で確かめる：[4.5.1 クライアントが使う署名と暗号化を確認する](#ch18-observe-server-defaults)

<a id="ch18-reference-values" name="ch18-reference-values"></a>

### 3.2 設定値・既定値・上限の一覧

前提：[2.1 LDAP の機能と守る対象](#ch18-ldap-protection-scope)〜[2.8 監査イベントと署名・CBT を必須にする順序](#ch18-policy-rollout)

本章で扱ったポート、拡張操作 OID、レジストリ値、既定値、上限を一覧にまとめます。

| 項目 | 場所・識別子 | 既定値・選択肢・上限 | 説明している節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| LDAP / LDAPS ポート | TCP `389` / `636`（GC は `3268` / `3269`） | `389` / `3268` でも STARTTLS や SASL sealing が動作し得る | [2.1節](#ch18-ldap-protection-scope)、[2.3.3節](#ch18-protection-layers-d1c18ec) | [4.7.3節](#ch18-observe-protection-layers)、[4.7.4節](#ch18-observe-ldap-sign-seal-pktmon)、[4.4.1節](#ch18-observe-ldaps-tls-version-cert) |
| StartTLS 拡張操作 OID | `1.3.6.1.4.1.1466.20037`（`LDAP_START_TLS_OID`） | 平文接続上で TLS ハンドシェイクを開始する拡張操作 | [2.3.3節](#ch18-protection-layers-d1c18ec) | [4.7.3節](#ch18-observe-protection-layers) |
| LDAPS サーバー証明書の EKU と格納先 | EKU `1.3.6.1.5.5.7.3.1`、`NTDS\Personal` → `LocalMachine\My` | NTDS サービスストアを優先検索。`renewServerCertificate` で無停止再読み込み | [2.3.3節](#ch18-protection-layers-d1c18ec)、[2.3.4節](#ch18-observe-dc-ldaps-cert-store) | [4.4.1節](#ch18-observe-ldaps-tls-version-cert) |
| シンプルバインドの DN 長上限 | BindRequest の `name`（DN 指定時） | 最大 `255` 文字（超過時は結果コード `49`、`data 57`） | [2.2.1節](#ch18-bind-methods-c1cb851) | [4.7.1節](#ch18-screen-verify-16-01-a-section) |
| DC の署名レベル（`LDAPServerIntegrity`） | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` | `1` = None、`2` = Require signing。WS2025 新規展開は強制ポリシー未構成で署名必須 | [3.1.1節](#ch18-server-defaults-46768b6)、[3.1.5節](#ch18-observe-ws2025-ldap-signing-cbt) | [4.3節](#ch18-cbt-policy-250e863) |
| AD LDS の署名レベル（`LDAPServerIntegrity`） | `HKLM\SYSTEM\CurrentControlSet\Services\ADAM_<インスタンス名>\Parameters` | `0`（または未設定）= 署名任意（既定）、`2` = 署名必須（再起動不要で即時反映） | [2.1節](#ch18-ldap-protection-scope)、[2.1.1節](#ch18-observe-adlds-instance-signing-reg) | ― |
| クライアントの署名・暗号化要件（`LDAPClientIntegrity` / `ldapclientconfidentiality`） | `HKLM\SYSTEM\CurrentControlSet\Services\ldap` | `0` = None、`1` = Negotiate signing（既定）、`2` = Require signing。WS2025 / Win11 24H2 以降は同キーの `ldapclientconfidentiality = 1` により SASL sealing も既定有効 | [3.1.4節](#ch18-server-defaults-dbf1103) | [4.5.1節](#ch18-observe-server-defaults)、[4.3節](#ch18-cbt-policy-250e863) |
| DC のチャネルバインディング要件（`LdapEnforceChannelBinding`） | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` | `0` = Never（WS2022 以前既定）、`1` = When supported（WS2025 新規既定）、`2` = Always | [2.5.1節](#ch18-cbt-policy-8a834fc)、[3.1.1節](#ch18-server-defaults-46768b6)、[3.1.5節](#ch18-observe-ws2025-ldap-signing-cbt) | [4.3節](#ch18-cbt-policy-250e863) |
| LDAP SPN 検証（`LdapSPNVerificationLevel`） | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` | 既定 `1`（`ldap/` SPN へのチケットを検証）[[10]](#ch18-ref-10) | [2.7節](#ch18-tls-endpoints)、[2.7.1節](#ch18-observe-spn-verification) | ― |
| LDAP 診断ログレベル（`16 LDAP Interface Events`） | `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics` | 既定 `0`。`2` 以上で個別接続元の 2889・3039・3074・3075 を記録 | [2.8.1節](#ch18-audit-events)、[2.8.3節](#ch18-observe-ldap-signing-2886-2889) | [4.6節](#ch18-signing-cbt-events) |

<a id="ch18-hands-on" name="ch18-hands-on"></a>

## 4. 実機で確かめる：LDAP 保護の動作と設定による違い

<a id="ch18-ho-tools" name="ch18-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章では、`ldp.exe`、Active Directory 管理センター（`dsac.exe`）、Active Directory PowerShell モジュール、`System.DirectoryServices.Protocols`、および `pktmon` を使います。Windows Server 2022 世代の既定イベント比較には `dc2022.ad.example.com`（`dc2022`）を使います。複数の機能にまたがる症状は、[第70章の切り分け](70-troubleshooting-diagnostics.md#ch70-overview)から確認できます。

変更の影響と戻し方は、操作によって異なります。次の表に、本章の確認で扱う操作をまとめます。

| 操作 | 対象となる節 | 変わること | 戻し方と確認 |
|---|---|---|---|
| LDAP の署名・チャネルバインディングのポリシー | [4.3](#ch18-cbt-policy-250e863)、[4.7.2](#ch18-screen-verify-16-02-section) | 既存クライアントのバインドが失敗し、検索や認証に影響する場合があります。 | 変更前に監査イベントで依存先を確認し、設定値と適用元の GPO を控えます。検証用の設定やリンクだけを元に戻し、同じクライアントでバインドを再確認します。 |
| `NTDS\Diagnostics` の `16 LDAP Interface Events` 変更 | [4.6.1](#ch18-signing-cbt-events-ab3a57d)、[4.7.2](#ch18-screen-verify-16-02-section) | 値を `2` にすると非保護バインドや CBT 監査イベントが接続ごとに記録され、ログ量が増えます。 | 調査が終わったら変更前に控えた値（既定 `0`）に戻し、`Get-ItemPropertyValue` で戻ったことを確認します。 |
| クライアント `hosts` の一時追記・`pktmon` キャプチャ | [4.7.1](#ch18-screen-verify-16-01-a-section)、[4.7.4](#ch18-observe-ldap-sign-seal-pktmon)、[4.8](#ch18-observe-ldaps-name-check) | ローカル端末の名前解決やパケット採取フィルターが一時的に変わります。 | 実行直後に `hosts` を元の内容へ復元し、`pktmon stop` と `pktmon filter remove` でキャプチャを解除し、一時ファイルを削除します。 |
| テスト用[組織単位](../GLOSSARY.md#term-ou)（OU）・ユーザーの一時作成と削除 | [4.1](#ch18-ho-tools)、[4.5.2](#ch18-observe-bind-vs-authz) | 検証用の OU と一般ユーザーがディレクトリに作成されます。 | 4.5.2節の一時ユーザーと子 OU は同節の `finally` ブロックで削除し、共通の `ldap-test01` は第4部完了後に削除して残存がないことを確認してください。`OU=Tests` は、事前準備で新しく作った場合だけ、空であることを確かめてから削除します。 |

第4部で一時的に作成する試験用オブジェクトは、共通の親 OU（`OU=Tests,DC=ad,DC=example,DC=com`）配下で完結させます。4.6.1・4.7.1・4.7.2 で使う試験用一般ユーザー `ldap-test01` は、既存アカウントのパスワードを手入力せず、乱数パスワードで事前作成して第4部完了後に削除します。なお、[4.2節](#ch18-ho-entry)では `ldp.exe`・Active Directory 管理センター（`dsac.exe`）・PowerShell による読み取り専用の保護付きバインドのみを行います。

| 試験用オブジェクト | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests` と配下の `ldap-test01` | 組織単位（OU）・一時一般ユーザー（乱数パスワード） | 本節（[4.6.1](#ch18-signing-cbt-events-ab3a57d)・[4.7.1](#ch18-screen-verify-16-01-a-section)・[4.7.2](#ch18-screen-verify-16-02-section) で使用） | 第4部完了後に `ldap-test01` を削除し、事前準備で作った場合だけ空の `OU=Tests` を削除 |
| `BindAuthzTest` と配下の `testuser01` | 組織単位（OU）・一般ユーザー | [4.5.2](#ch18-observe-bind-vs-authz) | [4.5.2](#ch18-observe-bind-vs-authz)（同節 `finally` ブロックでユーザーと OU を削除） |

```powershell
# 事前準備（client01 上の管理者 PowerShell から Domain Admins 権限で実行し、同じウィンドウで 4.6.1・4.7.1・4.7.2 のクライアント手順を実行する）
$plainPw = [guid]::NewGuid().ToString('N') + 'Aa1!'
$testPw = ConvertTo-SecureString $plainPw -AsPlainText -Force
# OU=Tests を新しく作ったかを $createdTestsOU に受け取り、後片付けで使う
$createdTestsOU = Invoke-Command -ComputerName dc01.ad.example.com -ArgumentList $plainPw -ScriptBlock {
    param($p)
    $dom = 'DC=ad,DC=example,DC=com'
    $created = $false
    if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'Tests'" -SearchBase $dom -SearchScope OneLevel -Server localhost)) {
        New-ADOrganizationalUnit -Name 'Tests' -Path $dom -ProtectedFromAccidentalDeletion:$false -Server localhost
        $created = $true
    }
    $sec = ConvertTo-SecureString $p -AsPlainText -Force
    if (Get-ADUser -Filter "SamAccountName -eq 'ldap-test01'" -Server localhost) {
        Set-ADAccountPassword -Identity 'ldap-test01' -NewPassword $sec -Reset -Server localhost
    } else {
        New-ADUser -Name 'ldap-test01' -SamAccountName 'ldap-test01' -UserPrincipalName 'ldap-test01@ad.example.com' `
            -Path "OU=Tests,$dom" -AccountPassword $sec -Enabled $true -Server localhost
    }
    $created
}
# PowerShell を開き直しても判断できるように、OU=Tests を新しく作ったかをファイルに残す
$createdTestsOU | Export-Clixml "$env:TEMP\ldap-handson-tests-ou.xml"
Remove-Variable plainPw
$cred = New-Object System.Management.Automation.PSCredential('ldap-test01@ad.example.com', $testPw)
```

第4部の確認をすべて終えた後に、次の削除コマンドを実行して一時ユーザーを削除してください。PowerShell を開き直していても、`OU=Tests` を新しく作ったかどうかはファイルから読み戻します。`OU=Tests` はほかの章の試験用オブジェクトの親にもなるため、事前準備で新しく作った場合だけ、空であることを確かめてから削除します。

```powershell
# 第 4 部完了後の後片付け（client01 から Domain Admins 権限で実行）
$createdTestsOU = Import-Clixml "$env:TEMP\ldap-handson-tests-ou.xml"
Invoke-Command -ComputerName dc01.ad.example.com -ArgumentList $createdTestsOU -ScriptBlock {
    param($createdTestsOU)
    $dom = 'DC=ad,DC=example,DC=com'
    Remove-ADUser -Identity 'ldap-test01' -Confirm:$false -Server localhost -ErrorAction SilentlyContinue
    if ($createdTestsOU -and -not (Get-ADObject -SearchBase "OU=Tests,$dom" -SearchScope OneLevel -Filter * -Server localhost)) {
        Remove-ADOrganizationalUnit -Identity "OU=Tests,$dom" -Confirm:$false -Server localhost
    }
}
Remove-Item "$env:TEMP\ldap-handson-tests-ou.xml"
```

<a id="ch18-ho-entry" name="ch18-ho-entry"></a>

### 4.2 ldp.exe と PowerShell で保護された LDAP バインドを行う

DC の FQDN に対して LDAPS（TCP 636）または SASL 署名・暗号化（sealing）付きの Negotiate バインドを行い、接続の保護状態と認証された主体を確認します（[2.2節](#ch18-bind-methods)・[2.3節](#ch18-protection-layers)）。

<a id="ch18-ho-entry-gui" name="ch18-ho-entry-gui"></a>

#### 4.2.1 ldp.exe で LDAPS 接続と Negotiate バインドを実行する

Windows に付属する `ldp.exe`（AD DS の役割を入れた DC またはリモート サーバー管理ツール（RSAT）を導入した端末で利用可能）を使うと、TCP 636 での TLS 接続と Negotiate バインドの結果を対話的に確認できます。

1. `dc01.ad.example.com`（またはリモート サーバー管理ツールを導入した管理端末）で `ldp.exe` を起動します。
2. メニューの `Connection` → `Connect...` を開き、`Server` に `dc01.ad.example.com`、`Port` に `636` を入力し、`SSL` にチェックを入れて `OK` を選びます。
3. 右ペインに `ld = ldap_sslinit("dc01.ad.example.com", 636, 1);` に続いて確立した TLS の暗号強度（`Established connection to dc01.ad.example.com.`）と `rootDSE` の属性一覧（`dnsHostName`、`defaultNamingContext` など）が表示されることを確かめます。
4. 続けてメニューの `Connection` → `Bind...` を開き、`Bind as currently logged on user` を選んで `OK` を押します。
5. 右ペインに `res = ldap_bind_s(ld, NULL, &NtAuthIdentity, NEGOTIATE (1158));` と `Authenticated as:` が表示され、TLS 接続上で Negotiate バインドが完了したことを確かめます。

<a id="ch18-screen-verify-18-18" name="ch18-screen-verify-18-18"></a>

![画面18-6 ldp.exe での LDAPS（636）接続と Negotiate バインド結果](../images/captures/VERIFY-18-18.png)

**画面18-6**　ldp.exe での LDAPS（636）接続と Negotiate バインド結果

[画面18-6](#ch18-screen-verify-18-18)は、`dc01` 上で `ldp.exe` を起動し、`dc01` のポート `636` へ `SSL` 有効で接続した直後に `Bind as currently logged on user` で Negotiate バインドを実行した結果です。

| 項目 | 画面の表示 | 読み方 |
|---|---|---|
| ウィンドウタイトルと TLS 接続（上段赤枠） | `ldaps://DC01...`、`ld = ldap_sslinit("...", 636, 1);`、`Host supports SSL, SSL cipher strength = 256 bits`、`Established connection to ...` | ポート `636`・`SSL` 有効で接続したことで 256ビットの TLS セッションが確立され、続いて `RootDSE`（`domainControllerFunctionality: 10 = ( WIN2025 )` や `supportedSASLMechanisms (4): GSSAPI; GSS-SPNEGO; EXTERNAL; DIGEST-MD5`）が返されています。 |
| TLS 上での `LDAP_OPT_ENCRYPT`（下段赤枠の直前） | `53 = ldap_set_option(ld, LDAP_OPT_ENCRYPT, 1)` | すでに TLS で暗号化された接続上で SASL 暗号化を重ねようとしたため `53`（`LDAP_UNWILLING_TO_PERFORM`）でスキップされ、そのままバインドへ進みます。 |
| Negotiate バインド完了（下段赤枠） | `res = ldap_bind_s(ld, NULL, &NtAuthIdentity, NEGOTIATE (1158)); // v.3`、`Authenticated as:` | 現在のログオン資格情報による `NEGOTIATE (1158)` バインドが LDAPv3 で成功し、認証済みアカウントが表示されています。 |

日常の管理操作で使う Active Directory 管理センター（`dsac.exe`）も、暗号化されたディレクトリ接続の上でオブジェクトを参照・更新します。管理センターでユーザーや OU を開いた後に下部の `WINDOWS POWERSHELL HISTORY` を展開すると、画面上の参照・更新に対応する `Get-ADUser` や `Get-ADObject` などのコマンドレットを確認できます。

<a id="ch18-ho-entry-ps" name="ch18-ho-entry-ps"></a>

#### 4.2.2 同じ保護付きバインドを PowerShell で確認する

4.2.1節で `ldp.exe` から行った LDAPS（TCP 636）での Negotiate バインドと、TCP 389 で `Signing = $true`・`Sealing = $true` を明示した Negotiate バインドは、PowerShell では .NET の `System.DirectoryServices.Protocols.LdapConnection` を使って読み取り専用で確認できます。

```powershell
# client01.ad.example.com 上の PowerShell で実行する（読み取り専用）
Add-Type -AssemblyName System.DirectoryServices.Protocols

# 1) LDAPS (TCP 636) + Negotiate バインドで rootDSE を読む
$ldaps = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:636')
$ldaps.AuthType = [System.DirectoryServices.Protocols.AuthType]::Negotiate
$ldaps.SessionOptions.ProtocolVersion = 3
$ldaps.SessionOptions.SecureSocketLayer = $true
try {
    $ldaps.Bind()
    $req = New-Object System.DirectoryServices.Protocols.SearchRequest('', '(objectClass=*)', 'Base', @('dnsHostName', 'defaultNamingContext'))
    $res = [System.DirectoryServices.Protocols.SearchResponse]$ldaps.SendRequest($req)
    [pscustomobject]@{
        Mode        = 'LDAPS (636) + Negotiate'
        ResultCode  = $res.ResultCode
        DnsHostName = $res.Entries[0].Attributes['dnsHostName'][0]
        DefaultNC   = $res.Entries[0].Attributes['defaultNamingContext'][0]
    }
} finally {
    $ldaps.Dispose()
}

# 2) LDAP (TCP 389) + Negotiate + Signing/Sealing で rootDSE を読む
$sasl = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:389')
$sasl.AuthType = [System.DirectoryServices.Protocols.AuthType]::Negotiate
$sasl.SessionOptions.ProtocolVersion = 3
$sasl.SessionOptions.Signing = $true
$sasl.SessionOptions.Sealing = $true
try {
    $sasl.Bind()
    $req2 = New-Object System.DirectoryServices.Protocols.SearchRequest('', '(objectClass=*)', 'Base', @('dnsHostName', 'defaultNamingContext'))
    $res2 = [System.DirectoryServices.Protocols.SearchResponse]$sasl.SendRequest($req2)
    [pscustomobject]@{
        Mode        = 'LDAP (389) + Negotiate (Signing/Sealing)'
        ResultCode  = $res2.ResultCode
        DnsHostName = $res2.Entries[0].Attributes['dnsHostName'][0]
        DefaultNC   = $res2.Entries[0].Attributes['defaultNamingContext'][0]
    }
} finally {
    $sasl.Dispose()
}
```

<a id="ch18-cbt-policy-250e863" name="ch18-cbt-policy-250e863"></a>

### 4.3 GPO とレジストリで署名と CBT の設定を確認する

DC 側の署名・チャネルバインディングの GPO と `NTDS\Parameters` レジストリ値、およびクライアント側の署名・暗号化要件を確認します（[2.5節](#ch18-cbt-policy)、[3.1節](#ch18-server-defaults)）。

レジストリ値 `LdapEnforceChannelBinding` は、DC の `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` にあります[[5]](#ch18-ref-5)（[画面18-7d](#ch18-screen-verify-16-05-d)）。GPO で構成していなければ OS の既定が使われます。既定は Windows Server 2025 の新規展開では When supported、2022 以前では Never です[[2]](#ch18-ref-2)。そのため、値がないことだけでは Never と判断できません。クライアント端末側も、GPO の「Network security: LDAP client signing requirements」（`HKLM\SYSTEM\CurrentControlSet\Services\ldap` の `LDAPClientIntegrity`）および暗号化既定の `ldapclientconfidentiality` と合わせて確かめてください[[4]](#ch18-ref-4)[[11]](#ch18-ref-11)。

```powershell
# DC 側（dc01 上で実行）
Get-ItemProperty -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters' |
    Select-Object LDAPServerIntegrity, LdapEnforceChannelBinding

# クライアント側（メンバー端末上で確認する場合）
Get-ItemProperty -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Services\ldap' -ErrorAction SilentlyContinue |
    Select-Object LDAPClientIntegrity, ldapclientconfidentiality
```

<a id="ch18-screen-verify-16-05-a" name="ch18-screen-verify-16-05-a"></a>

![画面18-7a Default Domain Controllers Policy の LDAP 関連のセキュリティオプション](../images/captures/VERIFY-18-05-a.png)

**画面18-7a**　Default Domain Controllers Policy の LDAP 関連のセキュリティオプション

<a id="ch18-screen-verify-16-05-b" name="ch18-screen-verify-16-05-b"></a>

![画面18-7b チャネルバインディングのポリシーの選択肢（Never、When supported、Always）](../images/captures/VERIFY-18-05-b.png)

**画面18-7b**　チャネルバインディングのポリシーの選択肢（Never、When supported、Always）

<a id="ch18-screen-verify-16-05-c" name="ch18-screen-verify-16-05-c"></a>

![画面18-7c 署名のレベルのポリシーの選択肢（None、Require signing）](../images/captures/VERIFY-18-05-c.png)

**画面18-7c**　署名のレベルのポリシーの選択肢（None、Require signing）

<a id="ch18-screen-verify-16-05-d" name="ch18-screen-verify-16-05-d"></a>

![画面18-7d NTDS\Parameters の LDAPServerIntegrity と LdapEnforceChannelBinding](../images/captures/VERIFY-18-05-d.png)

**画面18-7d**　NTDS\Parameters の LDAPServerIntegrity と LdapEnforceChannelBinding

[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）で Default Domain Controllers Policy を編集し、`Computer Configuration` > `Policies` > `Windows Settings` > `Security Settings` > `Local Policies` > `Security Options`（コンピューターの構成 → ポリシー → Windows の設定 → セキュリティの設定 → ローカルポリシー → セキュリティオプション）を開くと、[画面18-7a](#ch18-screen-verify-16-05-a)のように表示されます。`Domain controller: LDAP server channel binding token requirements` は `Not Defined`、`Domain controller: LDAP server signing requirements` は `None`、`Domain controller: LDAP server signing requirements Enforcement` は `Not Defined` です。CBT のポリシーのプロパティを開いて `Define this policy setting` をオンにすると、[画面18-7b](#ch18-screen-verify-16-05-b)のように `Never`、`When supported`、`Always` の 3つから選べます。署名のレベルのポリシーでは、[画面18-7c](#ch18-screen-verify-16-05-c)のように `None` と `Require signing` の 2つから選べます。選択肢を見るだけなら、OK を押さずに閉じてください。設定は変わりません。

[画面18-7d](#ch18-screen-verify-16-05-d)は、Windows Server 2025 の DC で `NTDS\Parameters` のレジストリ値を読んだ結果で、`LDAPServerIntegrity` は GPO の None に当たる `1`[[5]](#ch18-ref-5)、`LdapEnforceChannelBinding` は未設定（空欄）です。署名のレベルだけを見ると署名を要求していないように見えますが、Windows Server 2025 の新規展開では強制のポリシー（`Enforcement`）が未構成のとき有効として扱われ、レベルの `None` より優先されます[[1]](#ch18-ref-1)[[4]](#ch18-ref-4)。[画面18-14](#ch18-screen-verify-16-02)で 389番ポートのシンプルバインドが `Strong authentication is required` で拒否されたことも、この DC が署名を要求していることを裏付けています。CBT は GPO にもレジストリにも値がないため OS の既定が使われ、Windows Server 2025 の新規展開では When supported として動作します[[2]](#ch18-ref-2)。

試験用の DC で `LdapEnforceChannelBinding` の値を切り替えると、TLS 上の SASL バインドの扱いとイベントは次のように変わります（検証後は GPO 設定またはレジストリ値を変更前の状態へ戻し、`gpupdate /force` で反映を確かめます）。

| `LdapEnforceChannelBinding` の値 | TLS＋SASL での動作 | 確認できる結果・イベント |
| --- | --- | --- |
| `0`（Never） | CBT を検証しない | 非対応・不正 CBT でも許可。起動時と 24時間ごとにイベント `3041`、CBT で保護されなかったバインドの件数の `3040` |
| `1`（When supported・WS2025 既定） | 対応クライアントには正しい CBT を求め、非対応は許容 | 形式の正しくない CBT と、対応しているのに送らなかった CBT は拒否（診断レベル `2` で `3039`／監査 `3074`・`3075`） |
| `2`（Always・完全オン） | 適用対象のすべてのクライアントに有効な CBT を必須化 | 非対応クライアントも拒否（診断レベル `2` で `3039`）。TLS 上のシンプルバインドは対象外 |

<a id="ch18-observe-ldaps-tls" name="ch18-observe-ldaps-tls"></a>

### 4.4 LDAPS 接続の TLS ネゴシエーションと保護プロパティを確認する

LDAPS（TCP 636）接続でネゴシエートされる TLS バージョン、暗号アルゴリズム、DC 証明書、および SslStream が返すトランスポート層の保護プロパティを確認します（[2.3.3節](#ch18-protection-layers-d1c18ec)・[2.4節](#ch18-channel-binding)）。
<a id="ch18-observe-ldaps-tls-version-cert" name="ch18-observe-ldaps-tls-version-cert"></a>

#### 4.4.1 LDAPS（636）接続時のネゴシエート TLS バージョン・暗号方式・DC 証明書を確認する

クライアント端末（`client01`）から、既定のサーバー証明書検証を有効にした `SslStream` で DC の LDAPS（TCP 636）へ接続し、ネゴシエートされた TLS バージョン、暗号アルゴリズム、提示された DC 証明書の Subject と Issuer を確かめます（[2.3.3節](#ch18-protection-layers-d1c18ec)）。

```powershell
$tcp = New-Object System.Net.Sockets.TcpClient('dc01.ad.example.com', 636)
$ssl = New-Object System.Net.Security.SslStream($tcp.GetStream(), $false)
try {
    $ssl.AuthenticateAsClient('dc01.ad.example.com')
    [pscustomobject]@{
        Protocol = $ssl.SslProtocol
        Cipher   = $ssl.CipherAlgorithm
        Subject  = $ssl.RemoteCertificate.Subject
        Issuer   = $ssl.RemoteCertificate.Issuer
    } | Format-List
} finally {
    $ssl.Dispose()
    $tcp.Dispose()
}
```

<a id="ch18-screen-verify-16-16" name="ch18-screen-verify-16-16"></a>

![画面18-8 SslStream による LDAPS（636番ポート）の SslProtocol・CipherAlgorithm・Subject・Issuer](../images/captures/VERIFY-18-16.png)

**画面18-8**　SslStream による LDAPS（636番ポート）の SslProtocol・CipherAlgorithm・Subject・Issuer

[画面18-8](#ch18-screen-verify-16-16)では、Windows Server 2025 の DC に対して `Protocol : Tls13`、`Cipher : Aes256` が選択され、DC の FQDN を持つ証明書（`Subject : CN=DC01...`）とエンタープライズ CA の発行者名（`Issuer`）を確認できます。なお、テストコードなどで `SslStream` の第3 引数へ常に `$true` を返すコールバック（`{$true}`）を渡すと、証明書の信頼チェーンやホスト名の不一致があっても接続が成功してしまい、本番クライアントでの検証失敗を見落とします（[2.2.1節](#ch18-bind-methods-c1cb851)、[4.9.2節](#ch18-diagnosis-6e090c0)）。実環境の確認では、上のコードブロックのようにコールバックを省略し、OS 既定の証明書検証を使ってください。

<a id="ch18-observe-ldaps-tls-encrypted-signed" name="ch18-observe-ldaps-tls-encrypted-signed"></a>

#### 4.4.2 メンバーサーバーから DC の LDAPS（636）へ TLS 接続し SslStream の保護プロパティを確認する

メンバーサーバーから DC の LDAPS（TCP 636）へ既定の証明書検証付きで TLS 接続し、`SslStream` が返すトランスポート層の保護プロパティ（`SslProtocol`・`IsEncrypted`・`IsSigned`）の意味を確かめます（[2.3節](#ch18-protection-layers)、[2.4節](#ch18-channel-binding)）。

```powershell
$tcp = New-Object System.Net.Sockets.TcpClient('dc01.ad.example.com', 636)
$ssl = New-Object System.Net.Security.SslStream($tcp.GetStream(), $false)
try {
    $ssl.AuthenticateAsClient('dc01.ad.example.com')
    [pscustomobject]@{
        Target      = 'dc01:636'
        SslProtocol = $ssl.SslProtocol
        IsEncrypted = $ssl.IsEncrypted
        IsSigned    = $ssl.IsSigned
    } | Format-List
} finally {
    $ssl.Dispose()
    $tcp.Dispose()
}
```

<a id="ch18-screen-verify-16-17" name="ch18-screen-verify-16-17"></a>

![画面18-9 メンバーサーバーから DC の LDAPS（636番ポート）への SslStream 接続（SslProtocol・IsEncrypted・IsSigned）](../images/captures/VERIFY-18-17.png)

**画面18-9**　メンバーサーバーから DC の LDAPS（636番ポート）への SslStream 接続（SslProtocol・IsEncrypted・IsSigned）

[画面18-9](#ch18-screen-verify-16-17)では、`Target : dc01:636` に対して `SslProtocol : Tls13`、`IsEncrypted : True`、`IsSigned : True` が返っています（[4.4.1節](#ch18-observe-ldaps-tls-version-cert)と同様、実環境の検証では証明書検証を無効化するコールバックを使わず既定検証を有効にします）。ここで表示される `IsSigned : True` は **TLS レコード層の完全性保護（認証付き暗号（AEAD）やメッセージ認証コード（MAC））**が有効であることを示しており、非 TLS セッションの SASL メッセージを守る **LDAP 署名**とは別の仕組みです。また、TLS セッションが確立して `IsEncrypted` と `IsSigned` が `True` になった段階ではまだ LDAP バインド自体を行っていないため、内側の SASL 認証で CBT が送られたかどうかはこの値からは判断できません（[図18-7](#figure-18-ldap-security-13)）。

<a id="ch18-observe-protection-and-authz" name="ch18-observe-protection-and-authz"></a>

### 4.5 セッション保護の既定動作とバインド後の認可分離を確認する

クライアント OS による SASL 署名・暗号化（sealing）の既定動作の違いと、バインド成功後にオブジェクトの ACL による変更権限の評価が別段階で行われることを確認します（[2.1節](#ch18-ldap-protection-scope)・[2.6節](#ch18-protection-combinations)・[3.1.4節](#ch18-server-defaults-dbf1103)）。

<a id="ch18-observe-server-defaults" name="ch18-observe-server-defaults"></a>

#### 4.5.1 クライアントが使う署名と暗号化を確認する

Windows 10 と Windows 11（24H2 以降）のそれぞれから、署名・暗号化のオプションを明示せずに TCP 389 で Negotiate バインドと Base 検索を実行し、Generic Security Services Application Program Interface（GSS-API）ペイロードの `Sealed` フラグが「署名のみ（Integrity）」になるか「暗号化（Privacy / sealing）」になるかを比べます（[3.1.4節](#ch18-server-defaults-dbf1103)）。

```powershell
Add-Type -AssemblyName System.DirectoryServices.Protocols
$c = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:389')
$c.SessionOptions.ProtocolVersion = 3
$c.AuthType = 'Negotiate'
$c.Bind()
$req = New-Object System.DirectoryServices.Protocols.SearchRequest('DC=ad,DC=example,DC=com', '(objectClass=*)', 'Base', $null)
$null = $c.SendRequest($req)
$c.Dispose()
```

<a id="ch18-screen-verify-16-04-a" name="ch18-screen-verify-16-04-a"></a>

![画面18-10a Windows 10 からの SASL バインドと検索（Integrity。DN・フィルター・属性の数が読める）](../images/captures/VERIFY-18-04-a.png)

**画面18-10a**　Windows 10 からの SASL バインドと検索（Integrity。DN・フィルター・属性の数が読める）

<a id="ch18-screen-verify-16-04-b" name="ch18-screen-verify-16-04-b"></a>

![画面18-10b Windows 11 からの SASL バインドと検索（Privacy。Sealed: Set で中身が読めない）](../images/captures/VERIFY-18-04-b.png)

**画面18-10b**　Windows 11 からの SASL バインドと検索（Privacy。Sealed: Set で中身が読めない）

Windows 10（ビルド 19044）と Windows 11（24H2 以降、ビルド 26300）から同じコードを実行した通信を `tshark` で比べた結果が[画面18-10a](#ch18-screen-verify-16-04-a)と[画面18-10b](#ch18-screen-verify-16-04-b)です。バインド前の rootDSE 検索（`<ROOT>`）はどちらも平文で見えます。バインド後の検索フレームを見ると、Windows 10（[画面18-10a](#ch18-screen-verify-16-04-a)）では一覧に `SASL GSS-API Integrity: searchRequest(4) ... baseObject` と表示され、フレーム詳細も `Sealed: Not set` となって `Filter: (objectClass=*)` や応答の属性数（`attributes: 54 items`）が経路上からそのまま読めます。一方、Windows 11（[画面18-10b](#ch18-screen-verify-16-04-b)）では一覧が `SASL GSS-API Privacy: payload (79 bytes)` と表示され、フレーム詳細も `Sealed: Set` となって検索対象の DN・フィルター・属性数のいずれも平文では現れません。同じコードでも、SASL 暗号化（sealing）がオフかオンかで通信内容の可視性が次のように分かれます。

| クライアント既定 / Sealing の状態 | パケット上の表示 | 検索フィルター・DN・属性の可視性 |
| --- | --- | --- |
| オフ（署名のみ・Windows 10 既定） | `SASL GSS-API Integrity` / `Sealed: Not set` | 改ざんは検出されるが、フィルターや属性名は経路上から読める |
| オン（暗号化あり・Windows 11 24H2 / WS2025 既定） | `SASL GSS-API Privacy` / `Sealed: Set` | ペイロード全体が暗号化され、フィルターや属性名は読めない |

<a id="ch18-observe-bind-vs-authz" name="ch18-observe-bind-vs-authz"></a>

#### 4.5.2 一般ユーザーでのバインド成功と変更権限拒否の分離を確認する

ActiveDirectory モジュールを使える管理端末またはドメインコントローラー上で、一般ユーザーの資格情報でバインドと読み取りには成功しても、ACL で許可されていない属性変更は拒否されることを確認し、認証（バインド）と認可（ACL）が別段階であることを確かめます（[2.1節](#ch18-ldap-protection-scope)、[2.6節](#ch18-protection-combinations)）。

> [!WARNING]
> 次の例はテスト用 [OU](../GLOSSARY.md#term-ou) と一般ユーザーを一時的に作成します。確認後は末尾で一時 OU ごと削除して元に戻してください。

```powershell
# 4.1節の準備のあとで実行する（OU=Tests は 4.1節で作成済み）
$dom = 'DC=ad,DC=example,DC=com'
$base = "OU=Tests,$dom"
New-ADOrganizationalUnit -Name 'BindAuthzTest' -Path $base -ProtectedFromAccidentalDeletion:$false -Server 'dc01'
$ou = "OU=BindAuthzTest,$base"
try {
    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    New-ADUser -Name 'testuser01' -SamAccountName 'testuser01' -UserPrincipalName 'testuser01@ad.example.com' `
        -Path $ou -AccountPassword $pw -Enabled $true -Server 'dc01'
    $authzCred = New-Object System.Management.Automation.PSCredential('testuser01@ad.example.com', $pw)
    "Bind & Read OK: $((Get-ADUser 'testuser01' -Credential $authzCred -Server 'dc01').SamAccountName)"
    try {
        Set-ADUser 'testuser01' -Description 'denied' -Credential $authzCred -Server 'dc01'
    } catch {
        '[Modify denied after bind OK] ' + $_.Exception.Message
    }
} finally {
    Remove-ADUser -Identity 'testuser01' -Confirm:$false -Server 'dc01' -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ou -Recursive -Confirm:$false -Server 'dc01'
}
```

<a id="ch18-screen-verify-16-09" name="ch18-screen-verify-16-09"></a>

![画面18-11 一般ユーザーでのバインド・読み取り成功と Set-ADUser 拒否](../images/captures/VERIFY-18-09.png)

**画面18-11**　一般ユーザーでのバインド・読み取り成功と Set-ADUser 拒否

[画面18-11](#ch18-screen-verify-16-09)では、一般ユーザーの資格情報を使った `Get-ADUser` が `Bind & Read OK` として `SamAccountName` を返した一方、同じ資格情報での `Set-ADUser -Description` は `[Modify denied after bind OK] Insufficient access rights to perform the operation`（LDAP の `insufficientAccessRights` に相当）で拒否されています。バインドの成立は「接続主体が誰であるか」を確定するだけであり、各属性の読み書き可否はオブジェクトの ACL で操作ごとに判定されます。

<a id="ch18-signing-cbt-events" name="ch18-signing-cbt-events"></a>

### 4.6 署名と CBT のイベントを確認する

署名や CBT の要件に対応しないクライアントを見つける手がかりは、DC が記録するイベントです。どのイベントが記録されるかは、ポリシー、適用した更新、診断レベルで決まります。署名と CBT に関わるイベントの対応関係を[図18-16](#figure-18-ldap-security-15)に示します。

<a id="figure-18-ldap-security-15" name="figure-18-ldap-security-15"></a>

![図18-16 署名と CBT のイベントの一覧](../images/18-ldap-security-15.png)

**図18-16**　署名と CBT のイベントの一覧

[図18-16](#figure-18-ldap-security-15)のように、署名に関するイベントとチャネルバインディングに関するイベントは記録条件が異なります。特に 2889、3039、3074、3075 は、DC の `NTDS\Diagnostics` にある `16 LDAP Interface Events` の診断レベルを 2 にしておかないと記録されません。さらに 3074 と 3075 については、診断レベルの設定に加えて該当する更新プログラムの適用も必要です。

<a id="ch18-signing-cbt-events-ab3a57d" name="ch18-signing-cbt-events-ab3a57d"></a>

#### 4.6.1 署名のイベント

[2.8.1節](#ch18-audit-events)で整理した署名関連イベント（2886〜2889）のうち、個々の非保護バインドの接続元を記録するイベント `2889` が、`NTDS\Diagnostics` の `16 LDAP Interface Events` を `2` にしたときと `0` のときで、どう記録されるかを確かめます。

> [!WARNING]
> 診断レベル `16 LDAP Interface Events` を `2` にすると、非保護バインドが来るたびにイベント `2889` が記録され、DC の負荷とログ量が増えます。採取が終わったら、末尾の手順で必ず `0` へ戻してください[[1]](#ch18-ref-1)[[4]](#ch18-ref-4)。

**オン／オフ前後で変わる動作**

| `16 LDAP Interface Events` の値 | 保護されないシンプルバインドが来たときの動作 | Directory Service ログのイベント `2889` |
| --- | --- | --- |
| オフ（既定値 `0`） | バインド自体の成否はポリシーに従うが、個別の接続元は記録しない | **0件（記録されない）** |
| オン（診断レベル `2`） | バインドが試行されるたびに、接続元 IP・認証アカウント・`Binding Type` を記録 | **即座に記録される**（イベントビューアーで移行対象の端末を特定可能） |
| 元に戻す（`0` へ復元） | 新規の個別記録が止まり、通常の負荷に戻る | 過去の記録はログに残るが、新たな `2889` は増えない |

**手順（オフ → オンで 2889 を記録 → 元に戻す）**

1. まず既定（`0`）のまま平文のシンプルバインドを試し、`Directory Service` ログに新たなイベント `2889` が増えないことを確かめます。
2. 次に DC 上で `16 LDAP Interface Events` を `2` へ切り替えます。
3. クライアント端末から平文シンプルバインドを 1回試行します。
4. DC 上で `Get-WinEvent` またはイベントビューアー（`eventvwr.msc`）の `Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service）から、右ペインの `Filter Current Log...`（現在のログをフィルター）でイベント ID `2889` を絞り込んで確認します。
5. 記録を確認したら、`16 LDAP Interface Events` を変更前の値（既定 `0`）へ戻し、再試行して新たな `2889` が増えないことを確かめます。

```powershell
# 1) 既定（0）のまま client01 でシンプルバインドを試行し、dc01 で新規 2889 が増えないことを確認する
#    （シンプルバインドの実行コードは下の 3) と同じ。確認コマンドは下の 4) を使用）
```

```powershell
# 2) DC（dc01）上で管理者実行：元の値を控えて診断レベルを 2 へ切り替える
$diagPath = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics'
$origDiag = Get-ItemPropertyValue -Path $diagPath -Name '16 LDAP Interface Events'
Set-ItemProperty -Path $diagPath -Name '16 LDAP Interface Events' -Value 2
```

```powershell
# 3) クライアント端末（client01）上で 389 番ポートへシンプルバインドを 1 回試行する（4.1 節で作成した $cred を使用）
Add-Type -AssemblyName System.DirectoryServices.Protocols
$c = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:389')
$c.SessionOptions.ProtocolVersion = 3
$c.AuthType = 'Basic'
$c.Credential = $cred.GetNetworkCredential()
try { $c.Bind() } catch { if ($_.Exception.InnerException) { $_.Exception.InnerException.Message } else { $_.Exception.Message } } finally { $c.Dispose() }
```

```powershell
# 4) DC（dc01）上でイベント 2889 の一覧と本文を確認する
Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 2889 } -MaxEvents 3 -ErrorAction SilentlyContinue |
    Select-Object TimeCreated, Id, LevelDisplayName | Format-Table -AutoSize
(Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 2889 } -MaxEvents 1 -ErrorAction SilentlyContinue).Message
```

```powershell
# 5) DC（dc01）上で変更前の診断レベル（0）へ戻し、client01 から 3) を再試行後に新規 2889 が増えないことを確認する
Set-ItemProperty -Path $diagPath -Name '16 LDAP Interface Events' -Value $origDiag
Get-ItemPropertyValue -Path $diagPath -Name '16 LDAP Interface Events'
Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 2889 } -MaxEvents 5 -ErrorAction SilentlyContinue |
    Select-Object TimeCreated, Id
```

<a id="ch18-screen-verify-16-06-a" name="ch18-screen-verify-16-06-a"></a>

![画面18-12a 診断レベルを 2 にしてシンプルバインドを実行した様子](../images/captures/VERIFY-18-06-a.png)

**画面18-12a**　診断レベルを 2 にしてシンプルバインドを実行した様子

<a id="ch18-screen-verify-16-06-b" name="ch18-screen-verify-16-06-b"></a>

![画面18-12b イベントビューアーのイベントのプロパティ（全般タブ）で確認したイベント 2889（接続元 IP・アカウント・Binding Type）](../images/captures/VERIFY-18-06-b.png)

**画面18-12b**　イベントビューアーのイベントのプロパティ（全般タブ）で確認したイベント 2889（接続元 IP・アカウント・Binding Type）

イベントビューアーの `Directory Service` ログで **［現在のログをフィルター］** → **［XML］** タブ → **［手動でクエリを編集する］** に次の XPath 1.0 式を指定すると、イベント `2889` だけを素早く抽出できます。同じ式は `Get-WinEvent -LogName 'Directory Service' -FilterXPath` でも使えます。

```xml
*[System[(EventID=2889)]]
```

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Directory Service` | `Applications and Services Logs` 配下の AD DS 運用ログ |
| ソース | `Microsoft-Windows-ActiveDirectory_DomainService` | AD DS のディレクトリサービス本体からの記録 |
| イベント ID | `2889` | 非保護バインド（署名なし SASL または平文シンプルバインド）の個別記録 |
| レベル / タスク | `Information` / `LDAP Interface` | 診断レベル `2` 以上で出力される調査用イベント |
| 主な内容 | `Client IP address`（送信元アドレスとポート）、`Identity the client attempted to authenticate as`（認証を試みたアカウント名）、`Binding Type: 1`（シンプルバインド） | どの端末のどのアカウントが非保護バインドを送ったかを特定できる（`0` は署名なし SASL、`1` はシンプルバインド） |

<a id="ch18-screen-verify-16-06-c" name="ch18-screen-verify-16-06-c"></a>

手順 5 で診断レベルを `0` へ戻し、シンプルバインドを再試行した後の確認項目です。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| `16 LDAP Interface Events` | `0`（復元後の値） | 診断レベルが既定値へ戻り、新規の個別記録が止まったことを示す |
| `Get-WinEvent`（イベント ID `2889`） | 診断レベル `2` の間に記録された時刻のみ（復元後の再試行分は増えない） | 既に出力済みの記録はログに残ったまま、後続の新規記録だけが止まっていることを確かめられる |

`16 LDAP Interface Events` を既定の `0` のままにした状態では、保護されないシンプルバインドを試行してもイベント `2889` は 1件も記録されません。一方、`0` から `2` に切り替えてシンプルバインドを実行すると（[画面18-12a](#ch18-screen-verify-16-06-a)）、バインドが許可されたか拒否されたかに関わらず `Directory Service` ログにイベント `2889` が記録されます。[画面18-12b](#ch18-screen-verify-16-06-b)は、2889 の記録を読む例です。出力本文の `Client IP address`、`Identity the client attempted to authenticate as`、`Binding Type`（`1` はシンプルバインド）を見れば、署名を必須化する前に移行すべきクライアントとアカウントを絞り込めます。調査後に手順 5 のとおり診断レベルを `0` へ戻せば、既存の記録はログに残ったまま、以降の余計なイベント出力を止められます[[1]](#ch18-ref-1)[[4]](#ch18-ref-4)。

イベント `2887` の記録が 0件でも、環境全体に非保護クライアントがいる可能性は残ります。`2887` が集計するのはその DC が直近 24時間に受けたバインドに限られるため、ほかの DC に接続するクライアントや、月次バッチ・障害切替時だけ動く平文 LDAP クライアントは調査期間外の集計から漏れます。互換性を判断するには、すべての DC で、そうした処理を含む十分な期間を確認する必要があります。

**調査例：署名の強制前に、非保護バインドの送信元を確かめる**

| 調べる順序 | 操作と、画面で確認できること |
| --- | --- |
| 1. 接続を受けた DC の `Directory Service` ログを確認する | [画面18-12b](#ch18-screen-verify-16-06-b)のように、`Get-WinEvent` またはイベントビューアーで `Directory Service` ログをイベント ID `2889` に絞り込んで確認します。 |
| 2. 送信元と使われた方式を見分ける | `Client IP address` と `Identity the client attempted to authenticate as`、`Binding Type` を突き合わせます。ほかの DC や調査期間外の接続は別途確認が必要です。 |
| 3. 採取後に診断レベルを `0` へ戻す | 採取が終わったら `16 LDAP Interface Events` を `0` へ戻し、手順 5 の `Get-WinEvent` で戻した時刻以降に新たな `2889` が増えないことを確認します。イベントが見つかった場合は、すぐ署名ポリシーを変えず、接続元の設定と影響を先に調べます。 |

<a id="ch18-signing-cbt-events-0faf693" name="ch18-signing-cbt-events-0faf693"></a>

#### 4.6.2 CBT のイベント

[2.8.1節](#ch18-audit-events)の表のとおり、チャネルバインディングに関するイベントは Directory Service ログに 3039、3040、3041、3074、3075 として記録されます[[2]](#ch18-ref-2)。3040 と 3041 はポリシーが Never のときに診断レベル `0` で記録され、3039、3074、3075 は When supported か Always のときに診断レベル `2` で記録されます[[2]](#ch18-ref-2)。

3074 と 3075 は、診断レベルを `2` にした DC で記録されます。手動の有効化なしに記録されるのは、Windows Server 2022 では 2023年 11月 14日以降、Windows Server 2019 では 2024年 1月 9日以降の更新を適用した DC です。それより前の 2023年 8月（Windows Server 2022）と 10月（Windows Server 2019）の更新では、手動の有効化が必要でした（[3.1.3節](#ch18-server-defaults-86fa26e)）[[5]](#ch18-ref-5)。また、3039 が記録されていなくても、CBT に対応しないクライアントがいる可能性は残ります。When supported では、CBT に対応していないクライアントは検証に失敗せずに接続でき、3039 には現れないからです。KB4520412 は、CBT に対応できないクライアントを 3074 と 3075 から特定するよう勧めており、これらのイベントには、クライアントの IP アドレスと名前に加えて、CBT に対応しているか（`Client supports channel binding`）と、When supported の下で許可されたか（`Client permitted in when supported mode`）が記録されます[[5]](#ch18-ref-5)。また、署名とチャネルバインディングは別々の設定と別々のイベントを持つ仕組みなので[[3]](#ch18-ref-3)、2887 がなくても CBT の問題が残っている可能性があり、その逆も同じです。

DC 側のイベント 2889 や 3074・3075 で接続元のクライアント端末までは特定できても、その端末上のどのプロセスがシンプルバインドや NTLM バインドを送っているかまでは DC からは分かりません。Windows Server 2025 では[[14]](#ch18-ref-14)、クライアント側でプロセス単位の **LDAP Client パフォーマンスカウンター**を取得して該当プロセスを絞り込めます[[14]](#ch18-ref-14)。このカウンターでは、バインド種別（Simple / NTLM / Negotiate / Digest）、接続種別（TCP / TLS）、検索スコープ（Base / Subtree）などの内訳をプロセスごとに確認できます（[第69章 3.1節](69-performance-resource-consumption.md#ch69-server2025-performance)）。

<a id="ch18-observe-bind-methods" name="ch18-observe-bind-methods"></a>

### 4.7 バインド方式・TLS 開始位置・ペイロード暗号化をパケットで確認する

シンプルバインドと SASL（Negotiate）バインド、LDAPS と STARTTLS、および SASL sealing の保護がネットワークパケットと Kerberos チケットにどう現れるかを確認します（[2.2節](#ch18-bind-methods)・[2.3節](#ch18-protection-layers)）。

<a id="ch18-screen-verify-16-01-a-section" name="ch18-screen-verify-16-01-a-section"></a>

#### 4.7.1 シンプルバインドの TLS による保護

TCP 389 の平文接続と TCP 636 の LDAPS 接続のそれぞれにシンプルバインドを送ったとき、経路上のパケットから資格情報が読めるかどうかを比較します（[2.2.1節](#ch18-bind-methods-c1cb851)）。パケットの採取にはクライアント端末（`client01`）のローカル管理者権限が必要です。

> [!WARNING]
> 乱数の一時パスワードであっても、TCP 389 の平文シンプルバインドはパケットキャプチャにそのまま記録されます。次のスクリプトは、末尾でキャプチャファイル（`.etl`・`.pcapng`）を削除します。途中で中断したときは、平文のパスワードを含むファイルが残るので、直ちに削除してください。また、本節（[4.7.1節](#ch18-screen-verify-16-01-a-section)）および[4.7.2節](#ch18-screen-verify-16-02-section)・[4.6.1節](#ch18-signing-cbt-events-ab3a57d)の確認がすべて終わり次第、[4.1節](#ch18-ho-tools)の後片付けコマンドで一時ユーザー（`ldap-test01`）も削除してください。

```powershell
# client01 上の管理者 PowerShell で実行する（4.1 節で作成した $cred を使用）
$etl  = Join-Path $env:TEMP 'ldap-simple.etl'
$pcap = Join-Path $env:TEMP 'ldap-simple.pcapng'
pktmon filter remove | Out-Null
pktmon filter add -p 389 | Out-Null
pktmon filter add -p 636 | Out-Null
pktmon start --capture --pkt-size 0 --file-name $etl | Out-Null
try {
    Add-Type -AssemblyName System.DirectoryServices.Protocols
    foreach ($port in 389, 636) {
        $id = New-Object System.DirectoryServices.Protocols.LdapDirectoryIdentifier('dc01.ad.example.com', $port)
        $c = New-Object System.DirectoryServices.Protocols.LdapConnection($id)
        $c.SessionOptions.ProtocolVersion = 3
        $c.SessionOptions.SecureSocketLayer = ($port -eq 636)
        $c.AuthType = 'Basic'
        $c.Credential = $cred.GetNetworkCredential()
        try { $c.Bind() } catch { "$port -> $($_.Exception.InnerException.Message)" } finally { $c.Dispose() }
    }
} finally {
    pktmon stop | Out-Null
    pktmon filter remove | Out-Null
}
pktmon etl2pcap $etl --out $pcap | Out-Null
$env:Path += ';C:\Program Files\Wireshark'
tshark -r $pcap -Y 'ldap'
tshark -r $pcap -Y 'ldap.protocolOp == 0' -V -O ldap | Select-String '^\s*(LDAPMessage|protocolOp|version|name:|authentication|simple:)'
tshark -r $pcap -Y 'tcp.port == 636'
Remove-Item -Path $etl, $pcap -Force -ErrorAction SilentlyContinue
```

<a id="ch18-screen-verify-16-01-a" name="ch18-screen-verify-16-01-a"></a>

![画面18-13a 389番ポートのシンプルバインド（名前とパスワードが平文で読める）](../images/captures/VERIFY-18-01-a.png)

**画面18-13a**　389番ポートのシンプルバインド（名前とパスワードが平文で読める）

<a id="ch18-screen-verify-16-01-b" name="ch18-screen-verify-16-01-b"></a>

![画面18-13b 636番ポート（LDAPS）のシンプルバインド（TLS で暗号化される）](../images/captures/VERIFY-18-01-b.png)

**画面18-13b**　636番ポート（LDAPS）のシンプルバインド（TLS で暗号化される）

クライアントから DC の 389番ポートへシンプルバインドを送り、その通信を `tshark` で表示すると、[画面18-13a](#ch18-screen-verify-16-01-a)のようになります。上半分は LDAP の一覧で、`bindRequest(1) "... " simple` の行からバインドに使った名前がそのまま読めます。下半分は要求フレームの LDAP 展開で、`authentication: simple (0)` の下の `simple:` 欄に送ったパスワード文字列が平文のまま入っています。DC が署名必須構成で `strongerAuthRequired` を返した場合でも、署名任意構成で `invalidCredentials`（`data 52e`）を返した場合でも、応答が返る時点で要求フレームのパスワードはすでに平文で経路を通っています。同じバインドを 636番ポート（LDAPS）へ送ると、[画面18-13b](#ch18-screen-verify-16-01-b)のように、`Client Hello` と `Server Hello` の後は `Application Data` だけが続き、`bindRequest` の行は現れません。バインド要求が TLS の中で暗号化されるため、経路上からは名前もパスワードも読めません。この接続が成立するのは、DC が有効なサーバー証明書を持ち、クライアントがその発行元 CA を信頼して証明書の名前検証に成功するからです。

<a id="ch18-screen-verify-16-02-section" name="ch18-screen-verify-16-02-section"></a>

#### 4.7.2 バインド方式ごとの応答と Kerberos チケット

.NET の `System.DirectoryServices.Protocols.LdapConnection` を使う関数 `Test-Bind` を定義し、TCP 389 のシンプルバインド、TCP 389 の Negotiate バインド、TCP 636 のシンプルバインドを比較したうえで、Kerberos サービスチケットの発行有無を `klist` で確認します（[2.2.2節](#ch18-bind-methods-f29aa8f)）。`klist purge` は現在のログオンセッションのキャッシュ済みチケットだけを消去する操作で、必要に応じて再取得されます。

```powershell
# client01 上で実行する（4.1 節で作成した $cred を使用）
Add-Type -AssemblyName System.DirectoryServices.Protocols
function Test-Bind($Port, $Ssl, $Auth) {
    $id = New-Object System.DirectoryServices.Protocols.LdapDirectoryIdentifier('dc01.ad.example.com', $Port)
    $c = New-Object System.DirectoryServices.Protocols.LdapConnection($id)
    $c.SessionOptions.ProtocolVersion = 3
    $c.SessionOptions.SecureSocketLayer = $Ssl
    if ($Auth -eq 'Simple') {
        $c.AuthType = 'Basic'
        $c.Credential = $cred.GetNetworkCredential()
    } else {
        $c.AuthType = 'Negotiate'
    }
    try { $c.Bind(); $r = 'Bind succeeded' } catch { $r = $_.Exception.InnerException.Message }
    '{0,-9} bind  port {1}  ssl={2} -> {3}' -f $Auth, $Port, $Ssl, $r
    $c.Dispose()
}

klist purge
Test-Bind 389 $false 'Simple'
Test-Bind 389 $false 'Negotiate'
Test-Bind 636 $true  'Simple'
klist | Select-String 'Server: ldap/'
```

<a id="ch18-screen-verify-16-02" name="ch18-screen-verify-16-02"></a>

![画面18-14 klist purge の後に 3種類のバインドを試し、取得されたチケットを確認する](../images/captures/VERIFY-18-02.png)

**画面18-14**　klist purge の後に 3種類のバインドを試し、取得されたチケットを確認する

メンバー端末で `klist purge` により現在のサービスチケットを空にした後、`Test-Bind` で 3種類のバインドを順に試して `klist` を確認した結果が[画面18-14](#ch18-screen-verify-16-02)です。389番ポートのシンプルバインドは `Strong authentication is required for this operation.`（`ldp.exe` では `Strong Authentication Required`）で拒否され、389番ポートの Negotiate と 636番ポートのシンプルバインドは `Bind succeeded` になります。DC が署名を要求している構成では、暗号化されていない接続上のシンプルバインドはこのエラーで拒否されます[[4]](#ch18-ref-4)（ただし要求パケット自体は DC まで送信されているため、平文で送ったパスワードが保護されるわけではありません）。Negotiate バインドが受け入れられるのは、Windows の LDAP クライアントが既定で署名を交渉し、Windows Server 2025 では暗号化も有効にするからです[[1]](#ch18-ref-1)。末尾の `klist` には接続先 DC の `ldap/` SPN に対するサービスチケットが 1枚だけ現れており、シンプルバインドは Kerberos を使わないため、このチケットが 389番ポートの Negotiate バインドで取得された（Kerberos が選択された）ことが分かります。

DC 側の署名要求と TLS の有無を組み合わせると、シンプルバインドの挙動は次のように変わります。

| DC の署名要求 | 接続方式 | 起きる動作 | 確認できる結果 |
| --- | --- | --- | --- |
| オフ（任意・WS2022 以前の既定） | TCP 389（TLS なし） | シンプルバインドを受け入れる | `Bind succeeded`（パスワードは平文で流れる。診断レベル 2 ならイベント `2889`） |
| オン（必須・WS2025 新規の既定） | TCP 389（TLS なし） | 暗号化なしのシンプルバインドを拒否 | `Strong authentication is required`（24時間集計でイベント `2888`） |
| オン（必須） | TCP 636（LDAPS） | TLS で保護されているため受け入れる | `Bind succeeded`（パケット上は `Application Data` のみ。パスワードは平文に出ない） |

Windows Server 2025 の DC では、`LDAPServerIntegrity` が `1`（None）のままでも `LDAPServerEnforceIntegrity` が未設定であれば署名強制が既定で有効になります。`dc02` で `LDAPServerEnforceIntegrity` と `LDAPServerIntegrity`、`16 LDAP Interface Events` を段階的に切り替えると、平文シンプルバインドの拒否と許可、および `Directory Service` ログへのイベント `2889` 記録が切り替わる様子を一連で確認できます。次のコードは、`dc02` の設定を段階的に切り替えながら、同じ 4通りのバインドを試す例です。

```powershell
# client01 上の管理者 PowerShell で実行（4.1 節で作成した $cred を使用）
Add-Type -AssemblyName System.DirectoryServices.Protocols
$t0 = Get-Date
function Test-Bind($Port, $Ssl, $Auth, $Sign = $true) {
    $c = New-Object System.DirectoryServices.Protocols.LdapConnection(
        (New-Object System.DirectoryServices.Protocols.LdapDirectoryIdentifier('dc02.ad.example.com', $Port)))
    $c.SessionOptions.ProtocolVersion = 3
    $c.SessionOptions.SecureSocketLayer = $Ssl
    $c.Credential = $cred.GetNetworkCredential()
    if ($Auth -eq 'Simple') { $c.AuthType = 'Basic' } else {
        $c.AuthType = 'Negotiate'
        $c.SessionOptions.Signing = $Sign
        $c.SessionOptions.Sealing = $Sign
    }
    try { $c.Bind(); $r = 'Bind succeeded' } catch { $r = $_.Exception.InnerException.Message }
    '{0,-9} port {1} ssl={2,-5} signing={3,-5} -> {4}' -f $Auth, $Port, $Ssl, $Sign, $r
    $c.Dispose()
}
$all = {
    Test-Bind 389 $false 'Simple'
    Test-Bind 389 $false 'Negotiate' $false
    Test-Bind 389 $false 'Negotiate' $true
    Test-Bind 636 $true  'Simple'
}
$set = {
    param($enf, $int, $diag)
    Invoke-Command -ComputerName dc02 -ArgumentList $enf, $int, $diag -ScriptBlock {
        param($enf, $int, $diag)
        $p = 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Parameters'
        if ($null -eq $enf) { Remove-ItemProperty $p LDAPServerEnforceIntegrity -ErrorAction SilentlyContinue }
        else { Set-ItemProperty $p LDAPServerEnforceIntegrity $enf -Type DWord }
        Set-ItemProperty $p LDAPServerIntegrity $int -Type DWord
        Set-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\NTDS\Diagnostics' '16 LDAP Interface Events' $diag -Type DWord
    }
}

# [1] Windows Server 2025 既定（LDAPServerIntegrity = 1, LDAPServerEnforceIntegrity 未設定）
& $set $null 1 0; & $all
# [2] 強制を解除（0）し LDAPServerIntegrity = 2（Require signing）
& $set 0 2 0; & $all
# [3] 強制解除（0）＋ LDAPServerIntegrity = 1（None）＋ 診断レベル 2
& $set 0 1 2; & $all
# [4] DC02 の Directory Service ログでイベント 2889 を確認
Start-Sleep 5
Invoke-Command -ComputerName dc02 -ArgumentList $t0 -ScriptBlock {
    param($t0)
    Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; Id = 2889; StartTime = $t0 } |
        Sort-Object TimeCreated | ForEach-Object {
            '{0} id {1} client {2} identity {3} binding type {4}' -f $_.TimeCreated.ToString('HH:mm:ss'), $_.Id, $_.Properties[0].Value, $_.Properties[1].Value, $_.Properties[2].Value
        }
}
# [5] 元の Windows Server 2025 既定へ復元
& $set $null 1 0; Test-Bind 389 $false 'Simple'
```

<a id="ch18-screen-verify-18-19" name="ch18-screen-verify-18-19"></a>

![画面18-14b LDAPServerEnforceIntegrity・LDAPServerIntegrity 切り替えによる平文シンプルバインドの拒否・許可とイベント 2889 の記録](../images/captures/VERIFY-18-19.png)

**画面18-14b**　LDAPServerEnforceIntegrity・LDAPServerIntegrity 切り替えによる平文シンプルバインドの拒否・許可とイベント 2889 の記録

[画面18-14b](#ch18-screen-verify-18-19)の赤枠は、レジストリ設定の組み合わせに応じてポート 389 の平文シンプルバインドが拒否から許可へ切り替わり、受け入れられた接続だけがイベント `2889` として記録される流れを示しています。

| 段階 | DC の設定 | 画面の表示（赤枠） | 読み方 |
| --- | --- | --- | --- |
| `[1]` WS2025 既定 | `LDAPServerIntegrity = 1`、`LDAPServerEnforceIntegrity = (not set)` | `Simple port 389 ssl=False -> Strong authentication is required for this operation.` | `LDAPServerIntegrity` が `1`（None）でも、WS2025 既定の強制有効により平文シンプルバインドは拒否されます（Negotiate とポート 636 LDAPS は成功）。 |
| `[2]` 明示強制 | `LDAPServerEnforceIntegrity = 0`、`LDAPServerIntegrity = 2` | `Simple port 389 ssl=False -> Strong authentication is required for this operation.` | 強制をオフにしても `Require signing`（`2`）が設定されているため、平文シンプルバインドは引き続き拒否されます。 |
| `[3]` 署名任意＋診断レベル 2 | `LDAPServerEnforceIntegrity = 0`、`LDAPServerIntegrity = 1`、`16 LDAP Interface Events = 2` | `Simple port 389 ssl=False -> Bind succeeded` | 強制と署名要求の双方を外すと、平文シンプルバインドが成功します。 |
| `[4]` `Directory Service` ログ | `[3]` の直後に `dc02` で照会 | `13:57:21 id 2889 client 10.10.10.11:60891`、バインドした試験用アカウントの `identity`、`binding type 1` | 受け入れられた平文シンプルバインド（`binding type 1`）の接続元 IP・ポートと認証アカウントがイベント `2889` に記録されます。 |
| `[5]` 復元後 | `LDAPServerIntegrity = 1`、`LDAPServerEnforceIntegrity = (not set)`、`16 LDAP Interface Events = 0` | `Simple port 389 ssl=False -> Strong authentication is required for this operation.` | 既定へ戻すと平文シンプルバインドは再び拒否されます。 |

<a id="ch18-observe-protection-layers" name="ch18-observe-protection-layers"></a>

#### 4.7.3 LDAPS と STARTTLS で TLS が始まる位置を確認する

クライアント端末またはメンバーサーバーから、LDAPS（TCP 636）と STARTTLS（TCP 389、拡張操作 OID `1.3.6.1.4.1.1466.20037`）のそれぞれで rootDSE を 1回検索し、TLS ハンドシェイクが始まる位置の違いと、証明書検証を有効にしたクライアントでの接続成否を確認します（[2.3.3節](#ch18-protection-layers-d1c18ec)）。

```powershell
Add-Type -AssemblyName System.DirectoryServices.Protocols
# 1) LDAPS (TCP 636)
$c1 = [System.DirectoryServices.Protocols.LdapConnection]::new('dc01.ad.example.com:636')
$c1.AuthType = 'Anonymous'
$c1.SessionOptions.ProtocolVersion = 3
$c1.SessionOptions.SecureSocketLayer = $true
$null = $c1.SendRequest([System.DirectoryServices.Protocols.SearchRequest]::new('', '(objectClass=*)', 'Base', @('defaultNamingContext')))
$c1.Dispose()

# 2) STARTTLS (TCP 389)
$c2 = [System.DirectoryServices.Protocols.LdapConnection]::new('dc01.ad.example.com:389')
$c2.AuthType = 'Anonymous'
$c2.SessionOptions.ProtocolVersion = 3
$c2.SessionOptions.StartTransportLayerSecurity($null)
$null = $c2.SendRequest([System.DirectoryServices.Protocols.SearchRequest]::new('', '(objectClass=*)', 'Base', @('defaultNamingContext')))
$c2.SessionOptions.StopTransportLayerSecurity()
$c2.Dispose()
```

<a id="ch18-screen-verify-16-03" name="ch18-screen-verify-16-03"></a>

![画面18-15 LDAPS と STARTTLS の TLS の開始の違い](../images/captures/VERIFY-18-03.png)

**画面18-15**　LDAPS と STARTTLS の TLS の開始の違い

2つの接続の通信を `tshark` で表示した結果が[画面18-15](#ch18-screen-verify-16-03)です。左から 2列目が TCP ストリーム番号で、`0` が 636番ポート、`1` が 389番ポートの接続を示します。ストリーム `0`（LDAPS）は、`[SYN]`・`[SYN, ACK]` の直後に `Client Hello` が始まり、その後は `Application Data` だけが続いて平文の LDAP 行は一度も現れません。ストリーム `1`（STARTTLS）は、TCP 接続の後に平文の `extendedReq(8) LDAP_START_TLS_OID` と `extendedResp(8) LDAP_START_TLS_OID` が往復し、その直後の `Client Hello` から `Application Data` に切り替わります。StartTLS の拡張操作の往復だけが平文の LDAP として見え、それ以降のバインドや検索は TLS の中に入ることが確認できます。

続けて、既定のサーバー証明書検証を有効にしたまま、TCP 636 での TLS ハンドシェイク（`SslStream`）と `LdapConnection` による Negotiate バインドおよび rootDSE 検索を順に確かめるコードを示します。

```powershell
$ErrorActionPreference = 'Stop'
$server = 'dc01.ad.example.com'
$tcp = [Net.Sockets.TcpClient]::new(); $tls = $null
try {
    if (-not $tcp.ConnectAsync($server, 636).Wait(5000)) { throw 'TCP timeout' }
    $tls = [Net.Security.SslStream]::new($tcp.GetStream(), $false)
    if (-not $tls.AuthenticateAsClientAsync($server).Wait(10000)) { throw 'TLS timeout' }
    Write-Output "TLS and default certificate validation: success; protocol=$($tls.SslProtocol)"
} finally {
    if ($tls) { $tls.Dispose() }
    $tcp.Dispose()
}

Add-Type -AssemblyName System.DirectoryServices.Protocols
$id = [System.DirectoryServices.Protocols.LdapDirectoryIdentifier]::new($server, 636, $true, $false)
$ldap = [System.DirectoryServices.Protocols.LdapConnection]::new($id)
$ldap.AuthType = [System.DirectoryServices.Protocols.AuthType]::Negotiate
$ldap.SessionOptions.ProtocolVersion = 3
$ldap.SessionOptions.SecureSocketLayer = $true
try {
    $ldap.Bind()
    Write-Output 'LDAP Negotiate bind: success'
    $request = [System.DirectoryServices.Protocols.SearchRequest]::new('', '(objectClass=*)', 'Base', [string[]]@('dnsHostName','defaultNamingContext'))
    $response = [System.DirectoryServices.Protocols.SearchResponse]$ldap.SendRequest($request)
    Write-Output "rootDSE base search: $($response.ResultCode); entries=$($response.Entries.Count)"
} finally {
    $ldap.Dispose()
}
```

<a id="ch18-screen-verify-16-03-b" name="ch18-screen-verify-16-03-b"></a>

![画面18-16 SYSTEM で実行した TLS と LDAP の確認結果](../images/captures/VERIFY-18-03-b.png)

**画面18-16**　SYSTEM で実行した TLS と LDAP の確認結果

[画面18-16](#ch18-screen-verify-16-03-b)では、既定の証明書検証を有効にした `SslStream` が `protocol=Tls13` で確立し、続く `LdapConnection` の Negotiate バインドも `success`、rootDSE の Base 検索も `Success; entries=1` となって `dnsHostName` と `defaultNamingContext` が返っています。なお、`SslStream` の接続と `LdapConnection` の接続は別々の TCP セッションであるため、後者のバインドで Kerberos が使われたかや CBT が検証されたかまでは、この出力単体ではなく `klist` や DC 側のイベントと合わせて判断します。また、`NT AUTHORITY\SYSTEM` で実行した場合はそのコンピューターアカウントの資格情報、対話ユーザーで実行した場合はそのユーザーの資格情報が Negotiate バインドに使われます。

<a id="ch18-observe-ldap-sign-seal-pktmon" name="ch18-observe-ldap-sign-seal-pktmon"></a>

#### 4.7.4 アプリケーション指定（Signing=True, Sealing=True）の LDAP 検索ペイロード暗号化を pktmon で確認する

クライアント端末（`client01`）またはメンバーサーバー（`srv01`）から `SessionOptions.Signing = $true` と `SessionOptions.Sealing = $true` を明示して DC（`dc01`）の TCP 389 へ SASL バインドし、特徴的な文字列を含む検索フィルターを送信したとき、パケット全体のキャプチャバイナリに平文のフィルター文字列が現れないことを確認します（[2.3.2節](#ch18-protection-layers-cc0c312)）。接続先の DC 自身の上で実行するとループバック通信になり `pktmon` にパケットが記録されないため、必ず接続先の DC 以外のドメイン参加端末で実行してください。

> [!WARNING]
> `pktmon` によるパケット採取にはローカル管理者権限が必要です。次のコマンドは `finally` ブロックでキャプチャ停止とフィルター解除を行い、最後に一時 ETL ファイルを削除します。

```powershell
# dc01 以外のクライアント端末（client01）の管理者 PowerShell で実行する
$e = Join-Path $env:TEMP 'ldap-seal-check.etl'
pktmon filter remove | Out-Null
pktmon filter add -p 389 | Out-Null
pktmon start --capture --pkt-size 0 --file-name $e | Out-Null
try {
    Add-Type -AssemblyName System.DirectoryServices.Protocols
    $c = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com')
    $c.SessionOptions.Signing = $true
    $c.SessionOptions.Sealing = $true
    $c.Bind()
    $req = New-Object System.DirectoryServices.Protocols.SearchRequest(
        'DC=ad,DC=example,DC=com',
        '(description=SealCheckSecretString)',
        'Subtree',
        @('cn')
    )
    $res = $c.SendRequest($req)
    [pscustomobject]@{
        Signing = $c.SessionOptions.Signing
        Sealing = $c.SessionOptions.Sealing
        Entries = $res.Entries.Count
    } | Format-List
    $c.Dispose()
} finally {
    pktmon stop | Out-Null
    pktmon filter remove | Out-Null
}
$bytes = [IO.File]::ReadAllBytes($e)
$ascii = [Text.Encoding]::ASCII.GetString($bytes)
[pscustomobject]@{
    EtlBytes                        = $bytes.Length
    CleartextFilterVisibleInCapture = $ascii.Contains('SealCheckSecretString')
} | Format-List
Remove-Item $e -Force -ErrorAction SilentlyContinue
```

<a id="ch18-screen-verify-16-15" name="ch18-screen-verify-16-15"></a>

![画面18-17 Signing=True/Sealing=True での LDAP 検索と pktmon 全体キャプチャの平文検査](../images/captures/VERIFY-18-15.png)

**画面18-17**　Signing=True/Sealing=True での LDAP 検索と pktmon 全体キャプチャの平文検査

[画面18-17](#ch18-screen-verify-16-15)の上段では、`Signing : True`・`Sealing : True` で Negotiate バインドした接続上で `(description=SealCheckSecretString)` のサブツリー検索を実行し、応答（`Entries : 0`）まで完了しています。下段では、`--pkt-size 0`（パケット切り詰めなし）で採取した `EtlBytes : 42691`（約 42 KB）のキャプチャバイナリ全体を検査した結果が `CleartextFilterVisibleInCapture : False` になっています。TCP 389 上であっても SASL sealing によって検索フィルター文字列が暗号化され、経路上から平文では読み取れないことが分かります（`tshark` で GSS-API の `Sealed: Set` を確認した[画面18-10b](#ch18-screen-verify-16-04-b)と同じ保護です）。上のスクリプトで `$c.SessionOptions.Sealing = $false` に切り替えて比べると、オン／オフの差がはっきり現れます。

| `SessionOptions` の指定 | 検索の成否 | キャプチャ内の平文フィルター（`CleartextFilterVisibleInCapture`） |
| --- | --- | --- |
| `Signing = $true`, `Sealing = $false`（暗号化オフ） | 署名要件は満たすため成功 | `True`（検索フィルター文字列が平文のままパケットに現れる） |
| `Signing = $true`, `Sealing = $true`（暗号化オン） | 成功 | `False`（ペイロード全体が暗号化され、平文の文字列は現れない） |

<a id="ch18-observe-ldaps-name-check" name="ch18-observe-ldaps-name-check"></a>

### 4.8 FQDN・別名・IP アドレス接続による LDAPS TLS 検証結果の差を確認する

クライアント端末（`client01`）から、接続先として指定する名前が DC の正規 FQDN、証明書に含まれない別名、IP アドレスのどれであるかによって、LDAPS（TCP 636）のサーバー証明書検証とバインドの成否がどう変わるかを確認します（[2.7節](#ch18-tls-endpoints)・[図18-13](#figure-18-ldap-security-12)）。

> [!WARNING]
> 次の例は実行端末の `C:\Windows\System32\drivers\etc\hosts` に一時的な別名を追記するため、ローカル管理者権限が必要です。スクリプト末尾の `Set-Content` で元の内容へ直ちに復元しますが、中断した場合は手動で追記行を削除してください。

```powershell
# クライアント端末（client01）の管理者 PowerShell で実行する
$dcFqdn = 'dc01.ad.example.com'
$dcIp   = (Resolve-DnsName $dcFqdn -Type A | Select-Object -First 1).IPAddress
$hf     = 'C:\Windows\System32\drivers\etc\hosts'
$orig   = Get-Content -Raw $hf
Add-Content $hf "`r`n$dcIp alias-dc01.ad.example.com"
try {
    Add-Type -AssemblyName System.DirectoryServices.Protocols
    @($dcFqdn, 'alias-dc01.ad.example.com', $dcIp) | ForEach-Object {
        $target = $_
        $c = New-Object System.DirectoryServices.Protocols.LdapConnection("${target}:636")
        $c.SessionOptions.SecureSocketLayer = $true
        try {
            $c.Bind()
            [pscustomobject]@{ Target = $target; LDAPS = 'Bind OK' }
        } catch {
            [pscustomobject]@{ Target = $target; LDAPS = $_.Exception.Message }
        } finally {
            $c.Dispose()
        }
    } | Format-Table -AutoSize
} finally {
    Set-Content -Path $hf -Value $orig -NoNewline
}
```

<a id="ch18-screen-verify-16-10" name="ch18-screen-verify-16-10"></a>

![画面18-18 DC の FQDN・別名・IP アドレスへの LDAPS 接続比較](../images/captures/VERIFY-18-10.png)

**画面18-18**　DC の FQDN・別名・IP アドレスへの LDAPS 接続比較

[画面18-18](#ch18-screen-verify-16-10)では、3行は上から順に DC の FQDN、別名、IP アドレスへの接続です。FQDN の行（1行目）の `LDAPS` 列だけが `Bind OK` となり、別名（2行目）と IP アドレス（3行目）はいずれも `The LDAP server is unavailable.` の例外で失敗しています。同じ IP アドレスの同じ DC に到達していても、サーバー証明書のサブジェクトまたは SAN に含まれない別名や IP アドレスを指定すると、SASL バインドへ進む前の TLS ハンドシェイク（証明書名照合）の段階でクライアントが接続を打ち切るため、このエラーになります（[図18-12](#figure-18-ldap-security-03)の証明書検証で止まる段階に対応）。

<a id="ch18-diagnosis" name="ch18-diagnosis"></a>

### 4.9 TLS とバインドの失敗箇所を確認する

[4.6節](#ch18-signing-cbt-events)のイベントから、DC が受け入れたバインドと拒否したバインドを調べます。接続を受けた DC を特定し、TLS の確立とバインドの成否を分けると、イベントが何を示すかを判断できます。

別の管理端末で TLS に接続できても、業務アプリケーションが同じ名前、ポート、信頼ストアを使うとは限りません。比較するときは、アプリケーションが指定した名前と実際に応答したサーバーを控えてください。TLS の確立後に拒否されたなら、バインド方式、署名または CBT のイベントを照合してください。バインドが成功して検索結果だけが違う場合は、[第17章](17-directory-search.md#ch17-diagnosis)の検索範囲とアクセス制御を確認してください。

<a id="ch18-diagnosis-23566b8" name="ch18-diagnosis-23566b8"></a>

#### 4.9.1 Directory Service ログのイベントの取得

過去 7日間の署名と CBT のイベントを DC の `Directory Service` ログから確認します[[7]](#ch18-ref-7)。GUI で確認する場合は、イベントビューアー（`eventvwr.msc`）で `Applications and Services Logs` → `Directory Service`（アプリケーションとサービス ログ → Directory Service）を開いてください。右ペインの `Filter Current Log...`（現在のログをフィルター）で、イベント ID に `2886,2887,2888,2889,3039,3040,3041,3074,3075` を指定して絞り込んでください。PowerShell で一覧と本文を取り出す場合は次のコマンドを使います。

```powershell
# 確認対象の DC 上で実行する
(Get-CimInstance Win32_OperatingSystem).LastBootUpTime
Get-Date
$events = Get-WinEvent -FilterHashtable @{
    LogName   = 'Directory Service'
    Id        = 2886,2887,2888,2889,3039,3040,3041,3074,3075
    StartTime = (Get-Date).AddDays(-7)
} -MaxEvents 200
$events | Select-Object TimeCreated, Id, ProviderName | Format-Table -AutoSize
$events | Select-Object -First 2 Id, TimeCreated, Message | Format-List
```

<a id="ch18-screen-verify-16-07-a" name="ch18-screen-verify-16-07-a"></a>

![画面18-19a Windows Server 2022 の DC の署名・CBT イベントの一覧](../images/captures/VERIFY-18-07-a.png)

**画面18-19a**　Windows Server 2022 の DC の署名・CBT イベントの一覧

<a id="ch18-screen-verify-16-07-b" name="ch18-screen-verify-16-07-b"></a>

![画面18-19b イベント 2886 と 3041 の本文](../images/captures/VERIFY-18-07-b.png)

**画面18-19b**　イベント 2886 と 3041 の本文

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `2886` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | 署名なし SASL や平文シンプルバインドを拒否しない構成である旨の警告（起動時および 24時間ごと） | DC の LDAP 署名が任意（オフ）になっている。`2887` で 24時間集計、`16 LDAP Interface Events = 2` で個別 `2889` が取れる |
| `3041` | `Directory Service` | `Microsoft-Windows-ActiveDirectory_DomainService` | LDAPS での CBT 検証を強制すると安全性が高まる旨の通知（起動時および 24時間ごと） | DC の CBT ポリシーが `Never`（`0`）になっている |

Windows Server 2022 の DC（`dc2022`）で上のコマンドを実行すると、[画面18-19a](#ch18-screen-verify-16-07-a)のようになります。イベントビューアーの `Directory Service` ログで同じ署名・CBT 関連イベントを絞り込む場合は、**［現在のログをフィルター］** → **［XML］** タブ → **［手動でクエリを編集する］**（または `Get-WinEvent -LogName 'Directory Service' -FilterXPath`）に次の XPath 1.0 式を指定します。

```xml
*[System[(EventID=2886 or EventID=2887 or EventID=2888 or EventID=2889 or EventID=3039 or EventID=3040 or EventID=3041)]]
```

先頭で取得した DC の最終起動時刻の直後に `3041` と `2886`、それより前の起動時にも `3041` と `2886` が組で記録されています。2つが同じ時刻に組で記録されているのは、どちらも Directory Service の開始時（と 24時間ごと）に記録される通知だからです[[5]](#ch18-ref-5)。`2887`、`2888`、`2889`、`3039`、`3040`、`3074`、`3075` は 1件もありません。

[画面18-19b](#ch18-screen-verify-16-07-b)は、2886 と 3041 の本文を `Format-List` で表示したものです。Windows Server 2022 の既定では署名は任意で CBT は Never のため、診断レベルが 0 のままでも、開始のたびにこの 2つの通知が記録されます。

<a id="ch18-diagnosis-6e090c0" name="ch18-diagnosis-6e090c0"></a>

#### 4.9.2 接続先の DC と段階ごとの試験

イベントは、LDAP の接続を受けた DC にだけ記録されます。クライアントがどの DC に接続するかは、[DC ロケーター](../GLOSSARY.md#term-dc-locator)（[第5章 2.5節](05-dns-ad.md#ch05-dc-locator)）やロードバランサーが決めるため、1台の DC のイベントだけを読んでも、ほかの DC に接続したクライアントは見つかりません。見つけたクライアントについては、名前、IP アドレス、アカウント、時刻、接続先の DC、使っているアプリケーションとライブラリーのバージョンを組にして控えておくと、後で同じクライアントを特定し、対応の前後を比べられます。

接続の試験も、TLS の確立、SASL の認証、CBT の検証、LDAP の操作の認可という段階ごとに結果を見る必要があります。389番や 636番ポートへ TCP で接続できても、それはバインドがどう保護されるかとは関係がありません。証明書を検証しない試験用のクライアントで接続に成功しても、本番のクライアントが証明書の検証に成功するとは限りません。Windows の組み込み LDAP クライアント（`wldap32.dll`）を使うアプリケーションで失敗段階をさらに詳しく追うには、クライアント側で `HKLM\SYSTEM\CurrentControlSet\Services\ldap\Tracing\<プロセス名>` サブキーを作成し、Event Tracing for Windows（ETW）プロバイダーを `tracelog.exe` で採取してください。プロバイダーのグローバル一意識別子（GUID）は `099614a5-5dd7-4788-8bc9-e29f43db28fc` で、フラグには `DEBUG_BIND` `0x80000` や `DEBUG_SSL` `0x20` などがあります[[15]](#ch18-ref-15)。調査が終わったら、作成したサブキーを削除してください（[第70章 3.2節](70-troubleshooting-diagnostics.md#ch70-diagnostic-tools)）。

<a id="ch18-diagnosis-beb5644" name="ch18-diagnosis-beb5644"></a>

#### 4.9.3 よくある誤診

LDAP の保護についてよくある誤った結論と、その見分け方を次に整理します。

| 誤った結論 | 正しい切り分け |
|---|---|
| 389 は必ず平文 | STARTTLS、SASL 署名、暗号化（sealing）を確認 |
| 636ならリレーを防止済み | SASL 方式と CBT を確認 |
| 署名必須なら検索内容も暗号化 | 機密性は暗号化（sealing）／TLS |
| CBT Always ならシンプルバインドも CBT 必須 | 適用は TLS＋SASL |
| 2025 は CBT Always が既定 | 新規展開は When supported |
| アップグレードで全既存ポリシー消去 | 既存設定の維持と未設定時の既定を区別 |
| バインド成功なら変更権限もある | オブジェクト・属性 ACL を別評価 |
| Windows アプリなら OS の LDAP 既定を必ず継承 | 利用する API・ライブラリー・明示オプションを確認 |

これらの誤りは、署名、暗号化、TLS、チャネルバインディングを、どれか 1つを選べば済む 4つのチェックボックスのように扱うことから生じます。実際には、外側の通信路（TLS）、内側の認証（SASL とその機構）、個々のメッセージ（署名と sealing）、認証された主体と、その主体が行う操作（ACL）という 4つの階層があり、それぞれを別の仕組みが守っています。どの階層で何が守られているかを順に追えば、上の表の左の列の結論がなぜ成り立たないかがわかります。階層ごとの保護の仕組みと、それぞれの階層で陥りやすい誤った結論を[図18-17](#figure-18-ldap-security-16)に示します。

<a id="figure-18-ldap-security-16" name="figure-18-ldap-security-16"></a>

![図18-17 LDAP の保護の階層とよくある誤った結論](../images/18-ldap-security-16.png)

**図18-17**　LDAP の保護の階層とよくある誤った結論

[図18-17](#figure-18-ldap-security-16)では、外側の通信路（TLS）、内側の認証（SASL）、個々のメッセージ（署名と sealing）、操作の認可（ACL）がそれぞれ別の脅威を分担しており、ある階層が保護されていても、別の階層の弱点は補えません。

<a id="ch18-summary" name="ch18-summary"></a>

## まとめ

LDAP のセッションを守る仕組みは、バインドの方式と 4つの保護層で脅威を分担しています。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| バインドの方式ごとに、どの保護層が適用できるか | シンプルバインドはパスワードを平文で送るため TLS とサーバー証明書検証で守ります。SASL バインドはセッション鍵で署名・sealing を行え、TLS 上ではチャネルバインディングも働きます。クライアント証明書認証はハンドシェイク自体でリレーを防ぐため CBT は交換されません | [2.2 バインドの方式](#ch18-bind-methods) |
| LDAP 署名、SASL 暗号化（sealing）、TLS はそれぞれ何を守るか | 署名は非 TLS の SASL メッセージの改ざんを検出し、sealing は機密性と完全性をともに守ります。TLS（LDAPS・STARTTLS）は通信路全体を暗号化し、サーバー証明書で接続先 DC の身元を確かめます | [2.3 4つの保護層](#ch18-protection-layers) |
| TLS 上の認証中継（リレー）をどう検出し、どう制御するか | クライアントと DC がそれぞれの TLS セッションから求めた CBT を SASL バインドで照合します。ポリシーは Never・When supported・Always の 3段階で段階的に引き上げられます | [2.4 チャネルバインディング](#ch18-channel-binding)、[2.5 チャネルバインディングのポリシー](#ch18-cbt-policy) |
| 保護の抜け漏れや中間機器・接続名の不整合はどう防ぐか | 保護の組み合わせごとに残るリスク（TLS 上のシンプルバインドは CBT 対象外、認証と ACL 認可は別など）を踏まえ、TLS 終端機器の挙動と、DC の FQDN による証明書・SPN 照合、`LdapSPNVerificationLevel` を確認します | [2.6 保護の組み合わせと残るリスク](#ch18-protection-combinations)、[2.7 プロキシ、ロードバランサー、接続に使う名前](#ch18-tls-endpoints) |
| 既存クライアントを止めずに署名と CBT を必須にするにはどうするか | 全 DC の Directory Service ログで診断レベル 2 の個別イベント（2889・3039・3074・3075）を十分な期間見て、未対応クライアントを修正してからポリシーを段階的に引き上げます | [2.8 監査イベントと署名・CBT を必須にする順序](#ch18-policy-rollout)、[4.6 署名と CBT のイベントを確認する](#ch18-signing-cbt-events) |
| Windows Server 2025 におけるサーバー側とクライアント側の既定はどう違うか | 新規展開の DC は署名必須・CBT When supported が既定で、既存環境のアップグレードでは設定済みのポリシーを維持し、署名のポリシーが未設定だった DC だけが署名必須になります。Windows Server 2025 と Windows 11 24H2 以降の組み込みクライアントは非 TLS SASL で既定で sealing を使います | [3.1 Windows Server 2025 の既定とアップグレード](#ch18-server-defaults) |

<a id="ch18-related" name="ch18-related"></a>

関係する章は次のとおりです。

- LDAP の接続、バインド、検索評価の順序：[第17章 2.5節](17-directory-search.md#ch17-connection-bind)、[第17章 2.3節](17-directory-search.md#ch17-search-messages)
- [サービス接続ポイント](../GLOSSARY.md#term-scp)（SCP）によるサービス公開と Kerberos で使う SPN の登録・解決：[第20章 2.3節](20-service-publication-spn.md#ch20-spn-and-tickets)
- AD LDS インスタンス固有の `LDAPServerIntegrity` と LDAPS 保護：[第21章 2.7節](21-ad-lds.md#ch21-bind-protection)
- NTLM リレーと拡張保護（EPA）の仕組み：[第32章 2.5節](32-ntlm-authentication.md#ch32-weaknesses)、[第32章 3.3節](32-ntlm-authentication.md#ch32-relay-epa)
- バインド後の操作ごとに評価される ACL の仕組み：[第38章 2.4節](38-security-descriptors-acls.md#ch38-ace-evaluation)
- LDAPS 用サーバー証明書の発行と証明書による強いアカウントマッピング：[第57章 2.2節](57-certificate-services.md#ch57-certificate-templates)、[第58章 2.1節](58-certificate-account-mapping.md#ch58-trust-and-mapping)
- NTLM リレー対策を含む Active Directory 防御の全体像：[第62章 2.2節](62-security-attacks-defense-tier-model.md#ch62-control-plane-scope)
- LDAP クライアントのプロセス別パフォーマンスカウンター：[第69章 3.1節](69-performance-resource-consumption.md#ch69-server2025-performance)
- 症状から名前解決、証明書、認証を切り分ける順序：[第70章 3.2節](70-troubleshooting-diagnostics.md#ch70-diagnostic-tools)、[第70章 3.8節](70-troubleshooting-diagnostics.md#ch70-certificate-triage)
- レガシープロトコルとあわせた段階的な要件強化：[第76章 2.4.4節](76-cloud-identity-migration.md#ch76-gates-protocols)

[第19章](19-management-interfaces-adws.md#ch19-overview)では、PowerShell の ActiveDirectory モジュールや管理センターが使う [Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）と、LDAP や [Remote Procedure Call](../GLOSSARY.md#term-rpc)（RPC）を使う管理経路との違いを説明します。

<a id="ch18-references" name="ch18-references"></a>

## 参考資料

- [1] <a id="ch18-ref-1" name="ch18-ref-1"></a>LDAP signing overview for AD DS。https://learn.microsoft.com/windows-server/identity/ad-ds/ldap-signing
- [2] <a id="ch18-ref-2" name="ch18-ref-2"></a>LDAP channel binding overview for AD DS。https://learn.microsoft.com/windows-server/identity/ad-ds/ldap-channel-binding
- [3] <a id="ch18-ref-3" name="ch18-ref-3"></a>LDAP session security after ADV190023。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/ldap-session-security-settings-requirements-adv190023
- [4] <a id="ch18-ref-4" name="ch18-ref-4"></a>LDAP署名のGPO設定。https://learn.microsoft.com/windows-server/identity/manage-ldap-signing-group-policy
- [5] <a id="ch18-ref-5" name="ch18-ref-5"></a>LDAP signing／channel binding更新の履歴。https://support.microsoft.com/topic/2020-2023-and-2024-ldap-channel-binding-and-ldap-signing-requirements-for-windows-kb4520412-ef185fb8-00f7-167d-744c-f299a66fc00a
- [6] <a id="ch18-ref-6" name="ch18-ref-6"></a>Kerberos authentication overview。https://learn.microsoft.com/windows-server/security/kerberos/kerberos-authentication-overview
- [7] <a id="ch18-ref-7" name="ch18-ref-7"></a>Get-WinEvent。https://learn.microsoft.com/powershell/module/microsoft.powershell.diagnostics/get-winevent
- [8] <a id="ch18-ref-8" name="ch18-ref-8"></a>Kerberos clients allow IPv4 and IPv6 address hostnames in Service Principal Names (SPNs)。https://learn.microsoft.com/windows-server/security/kerberos/configuring-kerberos-over-ip
- [9] <a id="ch18-ref-9" name="ch18-ref-9"></a>Configure certificates for LDAP over SSL in Active Directory Domain Services。https://learn.microsoft.com/windows-server/identity/ad-ds/configure-ldap-signing-certificates
- [10] <a id="ch18-ref-10" name="ch18-ref-10"></a>KB5134907（2026年10月13日以降の更新で、DC が LDAP のバインドに LDAP の SPN のチケットを求める変更と、レジストリ LdapSPNVerificationLevel（既定 1）。2026年11月30日改訂で Azure NetApp Files 修正完了と既定値 1 への復元を案内）。https://support.microsoft.com/help/5134907
- [11] <a id="ch18-ref-11" name="ch18-ref-11"></a>What's new in Windows Server 2025（LDAP over TLS の TLS 1.3 対応および LDAP クライアント暗号化既定）。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [12] <a id="ch18-ref-12" name="ch18-ref-12"></a>RFC 8446 §4.2.1: Supported Versions。https://www.rfc-editor.org/rfc/rfc8446.html#section-4.2.1
- [13] <a id="ch18-ref-13" name="ch18-ref-13"></a>Active Directory Domain Services maximum limits and scalability（LDAP simple bind DN length limit）。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/active-directory-domain-services-maximum-limits
- [14] <a id="ch18-ref-14" name="ch18-ref-14"></a>LDAP client performance counters。https://learn.microsoft.com/windows-server/identity/ad-ds/ldap-client-performance-counters
- [15] <a id="ch18-ref-15" name="ch18-ref-15"></a>Troubleshoot LDAP connections using ETW。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/troubleshoot/troubleshoot-ldap-using-etw
- [16] <a id="ch18-ref-16" name="ch18-ref-16"></a>Unexpected results for operations on confidential attributes on Windows Server 2025 DCs。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/confidential-attributes-unexpected-behavior-using-windows-server-2025-dc

[前の章：第17章](17-directory-search.md)｜[目次](../README.md#章一覧)｜[次の章：第19章](19-management-interfaces-adws.md)
