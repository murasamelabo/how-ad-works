# 証明書と AD アカウントの強いマッピングの仕組み

[前の章：第57章](57-certificate-services.md)｜[目次](../README.md#章一覧)｜[次の章：第59章](59-passwordless-public-key-auth.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と Active Directory Certificate Services（AD CS）です。Windows Server 2016、2019、2022、現行 Windows クライアント、および第三者の認証局（CA）との違いも扱います。

<a id="ch58-key-points" name="ch58-key-points"></a>

**この章のキーポイント**

- 証明書のチェーンを信頼できることと、証明書をどの AD アカウントに対応付けられるかは別の判断です。
- [ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）などの名前は候補アカウントを見つける手掛かりにすぎず、[強い対応付け](../GLOSSARY.md#term-strong-certificate-mapping)を強制する環境では、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）拡張や発行者・シリアル番号などの明示的な対応付けが必要です。
- [Kerberos](../GLOSSARY.md#term-kerberos) の証明書認証（Public Key Cryptography for Initial Authentication in Kerberos（[PKINIT](../GLOSSARY.md#term-pkinit)））と Schannel の TLS クライアント証明書認証では、処理の経路が異なります。
- 2025年2月以降の更新済み[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）は Full Enforcement が既定であり、2025年9月以降は互換モードへ戻せません。

**目次**

- [1. 概要：証明書と AD アカウントの強いマッピングとは何か、2段階方式が解決する課題](#ch58-overview)
  - [1.1 証明書と AD アカウントの強いマッピングとは何か](#ch58-overview-97bbc24)
  - [1.2 強い識別子で本人確認する2段階方式が解決する課題](#ch58-overview-4fb54a6)
  - [1.3 全体像](#ch58-overview-23c4785)
- [2. 基本：証明書と AD アカウントの強いマッピングを成り立たせる仕組み](#ch58-basics)
  - [2.1 証明書の検証とアカウントの対応付け](#ch58-trust-and-mapping)
  - [2.2 候補アカウントの発見と強い結び付け](#ch58-candidate-binding)
  - [2.3 SID 拡張による結び付け](#ch58-certificate-sid)
  - [2.4 altSecurityIdentities による明示的な対応付け](#ch58-explicit-mapping)
  - [2.5 Schannel と TLS の経路](#ch58-schannel-path)
  - [2.6 証明書の更新、アカウントの作り直し、移行での挙動](#ch58-identity-lifecycle)
  - [2.7 強い対応付けへの移行と再発行の検証](#ch58-mapping-migration)
  - [2.8 状態の確認に使う値とコマンド](#ch58-observations)
- [3. 詳細：強制の日程・例外経路と内部仕様](#ch58-details)
  - [3.1 KB5014754 による強制の日程と2026年の前提](#ch58-enforcement-timeline)
  - [3.2 追加の対応付けの経路と例外のポリシー](#ch58-mapping-policy-variants)
  - [3.3 ML-DSA との関係と環境ごとに確かめる範囲](#ch58-ml-dsa-scope)
  - [3.4 設定値・既定値・上限の一覧](#ch58-settings-limits)
- [4. 実機で確かめる：証明書マッピングの動作と設定による違い](#ch58-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch58-ho-tools)
  - [4.2 証明書の SID 拡張とアカウントの SID を確認する](#ch58-observe-certificate-sid)
  - [4.3 明示的な対応付けの対象証明書を確認する](#ch58-observe-explicit-mapping)
  - [4.4 altSecurityIdentities の複数値追加と個別削除を確認する](#ch58-observe-altsecurityidentities-add-remove)
  - [4.5 KDC と Schannel の証明書マッピング設定と強制動作を確認する](#ch58-observe-kdc-strong-cert-binding)
  - [4.6 アカウントを作り直す前後の SID を確認する](#ch58-observe-identity-lifecycle)
  - [4.7 証明書の対応付けに失敗した理由を確認する](#ch58-mapping-diagnostics)
- [まとめ](#ch58-summary)
- [参考資料](#ch58-references)

<a id="ch58-overview" name="ch58-overview"></a>

## 1. 概要：証明書と AD アカウントの強いマッピングとは何か、2段階方式が解決する課題

<a id="ch58-overview-97bbc24" name="ch58-overview-97bbc24"></a>

### 1.1 証明書と AD アカウントの強いマッピングとは何か

証明書と AD アカウントの強いマッピングは、証明書の名前文字列だけでなく、発行時に埋め込まれた SID 拡張や AD 属性上の特定証明書・鍵の識別子によって、証明書をただ1つの AD アカウントへ結び付ける仕組みです[[1]](#ch58-ref-1)[[2]](#ch58-ref-2)。証明書の発行・信頼チェーン・失効の仕組みは[第57章](57-certificate-services.md#ch57-overview)が前提になります。

証明書のチェーン・有効期限・失効が検証できても、提示した相手をどの AD アカウントとして認証するかは別に決まります。[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）は PKINIT の事前認証でこの対応を判定し、TLS クライアント証明書ではアプリケーションサーバーの Schannel が Service for User（S4U）を経由して KDC へ判定を委ねます[[1]](#ch58-ref-1)[[2]](#ch58-ref-2)。

| 項目 | 弱い対応付け（名前ベース） | 強い対応付け（Strong Certificate Mapping） |
| --- | --- | --- |
| 根拠とする情報 | サブジェクト代替名（SAN）の UPN、RFC822名、Subject、Issuer など変更・再利用できる名前 | [CA](../GLOSSARY.md#term-ca) が付与した SID 拡張（`1.3.6.1.4.1.311.25.2`）、`altSecurityIdentities` の Issuer/Serial・サブジェクトキー識別子（SKI）・公開鍵 SHA-1 ハッシュ、Key Trust など |
| アカウント再作成時の挙動 | 同名で作り直した別アカウントへ旧証明書が結び付くおそれがある | `objectSid` が変わるため、旧証明書の SID 拡張は一致せず拒否される（イベント 41） |
| 2025年9月以降の DC での扱い | Full Enforcement で拒否される（イベント 39） | 認証の成立に必要な根拠として受け入れられる |

証明書マッピングでは特定の一意なアカウントとの結び付けを確認しますが、CA の審査ポリシーの安全性やサーバー証明書の検証までは対象外です[[1]](#ch58-ref-1)[[2]](#ch58-ref-2)[[13]](#ch58-ref-13)。

| 保証すること | 保証しないこと |
| --- | --- |
| 証明書または公開鍵が、特定の一意な AD アカウント（`objectSid` や登録済み証明書・鍵）に結び付いていること | 発行元の CA や[証明書テンプレート](../GLOSSARY.md#term-certificate-template)の権限・審査ポリシーが安全であること |
| 同名で作り直した別アカウントや名前衝突によるなりすましを KDC 側で拒否すること | 証明書チェーンの信頼・失効確認・拡張キー使用法（EKU）の検証を代替すること |
| Schannel 既定（`0x18`）の TLS クライアント証明書認証でも KDC の強い対応付け規則を適用すること | [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）over TLS（[LDAPS](../GLOSSARY.md#term-ldaps)）サーバー証明書などのサーバー認証に SID 拡張を要求すること |

証明書マッピングの仕組みは、次の場面で必要になります。

- 運用：スマートカードやクライアント証明書でサインインできない原因を、チェーン検証・KDC イベント（39・40・41）・Schannel 経路に分けて切り分ける
- セキュリティ：名前衝突やテンプレート誤設定によるアカウントなりすましを防ぎ、`altSecurityIdentities` の書き込み権限を統制する
- 移行と更新：第三者 CA や旧証明書を強い対応付けへ移行し、証明書更新やアカウント再作成時に認証が途切れない運用を設計する

<a id="ch58-overview-4fb54a6" name="ch58-overview-4fb54a6"></a>

### 1.2 強い識別子で本人確認する2段階方式が解決する課題

証明書によるドメイン認証には、AD 統合 CA だけでなく第三者 CA やスマートカード、TLS クライアント証明書からも安全にアカウントを特定できることが求められます[[1]](#ch58-ref-1)[[2]](#ch58-ref-2)。さらに、名前変更や同名でのアカウント再作成が起きても別人の証明書を受け入れず、既存の認証基盤を段階的に移行できることも必要です。

従来の名前ベース対応付け（Subject や SAN の UPN だけで一致を判定する方式）は、UPN や `sAMAccountName` の変更・再利用と、コンピューター名末尾の `$` の有無による名前の衝突を利用して、別のアカウントになりすませる欠陥がありました[[1]](#ch58-ref-1)[[3]](#ch58-ref-3)。一方で、証明書の発行者をすべて AD 統合 CA だけに限定する方式は、第三者 CA や外部発行基盤を使う組織に適用できません。

これに対し現行の Windows の強い証明書マッピングは、名前を「候補アカウントを探す手掛かり」にとどめます。本人性の確認には、不変の `objectSid` を含む SID 拡張（`szOID_NTDS_CA_SECURITY_EXT`）または `altSecurityIdentities` 上の強い識別子（Issuer/Serial、SKI、公開鍵 SHA-1 ハッシュ）を要求し、この2段階の検証でこれらの要件を満たします[[1]](#ch58-ref-1)[[2]](#ch58-ref-2)[[5]](#ch58-ref-5)。KB5014754 により 2022年5月から互換モードで段階導入され、2025年2月に Full Enforcement が既定化、2025年9月に互換モードが廃止されています[[1]](#ch58-ref-1)。さらに KB5057784 では、明示マッピング時にも発行元 CA が `NTAuthCertificates` にあるかの検証が強制されました[[23]](#ch58-ref-23)。

ただし、[AD DS](../GLOSSARY.md#term-ad-ds) から対象情報を構築できないオフライン申請や第三者 CA では、CA が自動で SID 拡張を付けられません。こうした例外では、管理者が AD 側へ強い値を登録する `altSecurityIdentities`、鍵自体を登録する Key Trust、あるいは発行者・ポリシーオブジェクト識別子（OID）・MappingType の3つ組で限定許可する例外ポリシーが使えます[[3]](#ch58-ref-3)[[4]](#ch58-ref-4)[[9]](#ch58-ref-9)。

この2段階の検証が答える課題は、次の5つです。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 候補発見と本人確認の分離 | 証明書内の名前から候補アカウントを見つけつつ、名前一致だけでは認証を許可しない | PKINIT／Schannel の経路分離、候補検索順序、弱い対応付けと強い対応付けの分類 |
| 証明書の改ざん不能な結び付け（SID 拡張） | AD 統合 CA が対象アカウントの `objectSid` を証明書へ埋め込み、KDC が照合する | SID 拡張（`1.3.6.1.4.1.311.25.2`）、付与条件と抑止フラグ（`0x00080000`）、KDC の `UseSubjectAltName` |
| AD 側での明示的な対応付けと権限管理 | SID 拡張を使えない証明書を AD 属性で安全に結び付け、属性の書き換えを統制する | `altSecurityIdentities`（Issuer/Serial、SKI、公開鍵 SHA-1 ハッシュ）、`-Add`/`-Remove` 運用と[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）保護 |
| PKINIT と Schannel（TLS）の経路の違い | TLS クライアント証明書認証にも強い対応付けを適用し、サーバー証明書検証と混同しない | Schannel の `CertificateMappingMethods`（既定 `0x18`）と証明書 S4U2Self、LDAPS・[EAP-TLS](../GLOSSARY.md#term-eap-tls) との境界 |
| 更新・アカウント再作成・移行時の継続性 | 証明書更新や同名アカウント再作成時の失敗を防ぎ、旧経路から強い対応付けへ安全に移行する | 更新時の新旧値並行登録、アカウント再作成時の SID 変化、移行検証と KDC イベント 39・40・41 による診断 |

<a id="ch58-overview-23c4785" name="ch58-overview-23c4785"></a>

### 1.3 全体像

証明書の信頼とアカウントの対応付けは別々の判断で、両方が成立すると認証された主体が決まり、リソースの認可はその主体に対して判断されます。この関係を[図58-1](#figure-58-certificate-account-mapping-03)に示します。

<a id="figure-58-certificate-account-mapping-03" name="figure-58-certificate-account-mapping-03"></a>

![図58-1 信頼とアカウントの2つの判断で主体が決まり、認可が続く](../images/58-certificate-account-mapping-03.png)

**図58-1**　信頼とアカウントの2つの判断で主体が決まり、認可が続く

[図58-1](#figure-58-certificate-account-mapping-03)では、クライアントが証明書と秘密鍵の所有証明を提示すると、証明書の信頼（チェーン、用途、期限、失効）とアカウントとの対応付け（SID、Serial、鍵の一致）の両方が確認されます。両方が成立し、対象アカウントが無効やロックにかかっていないときに認証された主体が確定し、リソースの認可（トークン、アクセス制御リスト（ACL）、ポリシー）はその主体に対して判断されます。

<a id="ch58-basics" name="ch58-basics"></a>

## 2. 基本：証明書と AD アカウントの強いマッピングを成り立たせる仕組み

<a id="ch58-trust-and-mapping" name="ch58-trust-and-mapping"></a>

### 2.1 証明書の検証とアカウントの対応付け

証明書による認証では、証明書が信頼できるかという判断と、提示した相手をどの AD アカウントとして扱うかという判断が別々に進みます。アカウントを決める処理は、Kerberos（PKINIT）では KDC が、TLS のクライアント証明書ではアプリケーションサーバーの Schannel が行います。

<a id="ch58-trust-and-mapping-4265c9b" name="ch58-trust-and-mapping-4265c9b"></a>

#### 2.1.1 有効な証明書と正しいアカウント

証明書には Subject、SAN（ユーザープリンシパル名（UPN）や [Domain Name System](../GLOSSARY.md#term-dns)（DNS）名を入れる拡張）、Issuer、シリアル番号、公開鍵、有効期間、用途、CA 署名などがあります。チェーンが信頼され、期間内で、失効しておらず、相手が対応する秘密鍵を使えることを確認しても、「その相手をどの AD アカウントとして認証するか」という問題は残ります。

例えば、証明書の SAN にある UPN（`user@domain` の形のログオン名）が、ある AD アカウントの UPN と同じなら、候補アカウントを見つける手掛かりになります。しかし名前は変更や再利用が可能であり、申請経路によっては申請者が名前を指定できます（サブジェクトを要求に書かせるテンプレート。[2.3.2節](#ch58-certificate-sid-86deb36)）。「同じ文字列」という条件だけを本人性の根拠にすると、CA が審査した内容と、AD が信頼する内容が一致しなくなります。実際に、2022年5月の更新の前は、コンピューター名の末尾の `$` の有無や、UPN と sAMAccountName の衝突を利用して、証明書を別のアカウントとして受け入れさせることができました[[1]](#ch58-ref-1)[[3]](#ch58-ref-3)。

強い対応付け（Strong Certificate Mapping）は、名前の一致だけに依存しない識別情報によって、証明書または鍵とアカウントとの関係を確認する仕組みです。標準の X.509 や PKINIT（RFC 4556）が定める範囲と、Active Directory／Windows が加えた強い対応付けや強制規則の違いは次のとおりです。

| 層・領域 | 標準仕様（X.509 / RFC 5280・PKINIT RFC 4556・TLS） | Active Directory／Windows 実装と強制規則 |
| --- | --- | --- |
| 証明書の検証と用途 | X.509 チェーン構築、署名・期限・失効確認、SAN・EKU の構文（RFC 5280） | ドメイン認証用 CA の許可一覧（`NTAuthCertificates`）、KB5057784 による明示マッピング時の NTAuth 検証強制[[23]](#ch58-ref-23)（[3.1節](#ch58-enforcement-timeline)） |
| 公開鍵による認証交換 | PKINIT（RFC 4556）と Freshness 拡張（RFC 8070）[[19]](#ch58-ref-19)、TLS クライアント証明書ハンドシェイク | KDC の MS-PKCA（候補探索・マッピング強度・Key Trust）[[2]](#ch58-ref-2)[[3]](#ch58-ref-3)、Schannel 既定 `0x18` による証明書 S4U2Self 経路[[1]](#ch58-ref-1) |
| アカウントへの強い結び付け | 標準 X.509 自体は AD アカウントとの結び付け方式を規定しない | Enterprise CA による SID 拡張（`1.3.6.1.4.1.311.25.2`）[[5]](#ch58-ref-5)[[6]](#ch58-ref-6)、`altSecurityIdentities` の強い形式（Issuer/Serial・SKI・SHA1-PUKEY・Issuer/SID）[[4]](#ch58-ref-4)、KB5014754 による Full Enforcement 強制[[1]](#ch58-ref-1) |

KB5014754 では DC の `HKLM\SYSTEM\CurrentControlSet\Services\Kdc` にある `StrongCertificateBindingEnforcement` で段階的な移行が行われました。2025年2月11日の更新から **Full Enforcement（完全な強制、値 `2` 相当）** が既定となり、2025年9月9日以降の更新では互換モード（値 `1`）へ戻す設定もサポートされなくなりました[[1]](#ch58-ref-1)（[3.1節](#ch58-enforcement-timeline)）。

| `StrongCertificateBindingEnforcement` | モード名 | 更新済み DC での扱い |
| --- | --- | --- |
| 未設定または `2` | Full Enforcement（強制モード） | **現在の標準動作**（2025年2月11日更新以降の既定）。強い対応付けも有効な SID 拡張もない証明書による認証を拒否し、イベント `39` を記録します[[1]](#ch58-ref-1)。 |
| `1` | Compatibility（互換モード） | 移行期にはアカウント作成が証明書より前なら警告イベント `39` を出して許可する互換モードでしたが、**2025年9月9日以降の更新を適用した DC では互換モードが無効化され、Full Enforcement と同じ拒否動作になります**[[1]](#ch58-ref-1)。 |
| `0` | Disabled | 2023年4月11日の更新以降は設定自体が無視されます[[1]](#ch58-ref-1)。 |

強い対応付けは、RSA から楕円曲線デジタル署名アルゴリズム（ECDSA）や耐量子署名アルゴリズムの Module-Lattice-Based Digital Signature Algorithm（ML-DSA）へ署名アルゴリズムを変えて暗号の強度を上げる取り組み（[3.3節](#ch58-ml-dsa-scope)）とは、守る対象が違います。署名アルゴリズムが強くても、誤ったアカウントへ結び付ければ認証は誤ります。反対に、強い対応付けがあっても、信頼されていない CA の証明書や、使えない署名アルゴリズムの証明書を認証できるようにする手段にはなりません。

発行者を信頼できることと、正しいアカウントへ結び付けられることは、1つの成功表示では表せません。認証からリソースへのアクセスまでには、次の判断があります。

1. 提示された証明書と秘密鍵操作は、改ざんや再送の条件を含めて有効か。
2. その認証経路で証明書の発行者、チェーン、用途、期間、失効が許可されるか。
3. 候補となる AD アカウントを特定できるか。
4. 証明書をその候補へ強く結び付けられるか。
5. アカウントが無効、ロック、利用制限などの制限にかかっていないか。
6. 認証後に要求先リソースのアクセス許可を持つか。

実装には Key Trust 経路などの例外があり、これらの判断を常に同じ順序で実行するわけではありません。たとえば Key Trust では、KDC は証明書のチェーン検証の誤りを無視し、アカウントに登録済みの鍵との一致を根拠にするので、上の2 の判断が別の形になります（[3.2.1節](#ch58-mapping-policy-variants-d6c4ba7)）[[9]](#ch58-ref-9)。 それでも、失敗した判断が分かれば、調べる対象を鍵、信頼、対応付け、アカウント、認可へ絞り込めます。1つの「証明書エラー」として扱うと、この違いが見えなくなります。

ここまでの6つの判断は、[図58-1](#figure-58-certificate-account-mapping-03)のように、提示、2つの別の判断（証明書の信頼、アカウントの対応付け）、認証された主体とリソースの認可の3つの段に分けて表せます。失敗した判断を絞り込むときの調べる対象は、鍵、信頼、対応付け、アカウント、認可の5つです。

<a id="ch58-trust-and-mapping-1e9e944" name="ch58-trust-and-mapping-1e9e944"></a>

#### 2.1.2 アカウントを決める主体：PKINIT と Schannel

証明書の認証で AD アカウントを決める処理は、PKINIT と TLS クライアント証明書とで処理の経路が違います。前者は KDC が直接受け、後者はアプリケーションサーバーの Schannel が受けて、KDC へ証明書 S4U を要求します。2つの経路の違いを[図58-2](#figure-58-certificate-account-mapping-01)で比較します。

<a id="figure-58-certificate-account-mapping-01" name="figure-58-certificate-account-mapping-01"></a>

![図58-2 PKINIT と証明書 S4U の経路](../images/58-certificate-account-mapping-01.png)

**図58-2**　PKINIT と証明書 S4U の経路

[図58-2](#figure-58-certificate-account-mapping-01)のとおり、PKINIT ではクライアントが KDC へ直接認証要求を送るのに対し、TLS クライアント証明書ではアプリケーションサーバーが TLS 接続を受けたうえで（1）、DC へ証明書 S4U を要求します（2）。いずれの経路でも最終的に AD アカウントの情報と照合するのは KDC です。CA は事前に証明書を発行しますが、認証要求のたびに CA が AD アカウントを決めるわけではありません[[1]](#ch58-ref-1)[[2]](#ch58-ref-2)。

PKINIT は Kerberos の初期 AS 交換（[第31章 2.3節](31-kerberos.md#ch31-as-tgs-ap-exchanges)、PKINIT の詳細は[3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims)）で公開鍵暗号を使う仕組みです。スマートカードなどの秘密鍵で初期認証データを保護し、KDC は証明書とアカウントの関係を評価します。この経路は CA への登録要求とは別で、クライアントと DC の間の Kerberos の通信です。チケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を発行するのも KDC であり、[Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）の CA ではありません。

Schannel（Windows の TLS の実装）は TLS のサーバー側でクライアント証明書を受け取り、アプリケーションが Windows アカウント対応付けを求める場合に、設定した方法で対応付けを試行します。現在の既定には S4U2Self（サービスが利用者に代わって自分宛てのチケットを得る Kerberos の拡張。[第31章 3.6.4節](31-kerberos.md#ch31-delegation-0ff1ec1)）関連の方法が含まれ、この経路ではアプリケーションサーバーから DC へ要求が進みます。たとえば Internet Information Services（IIS）のイントラネットのアプリケーションで TLS の証明書マッピングを使うと、既定では Kerberos の証明書 S4U が使われ、要求はアプリケーションサーバーから DC へ流れます。そのため、関係するイベントはアプリケーションサーバーにも残ります。TLS クライアントが DC に直接 PKINIT を送る経路とは異なります[[1]](#ch58-ref-1)。

TLS ハンドシェイクが成立して証明書がサーバーへ届いても、その後の Schannel のマッピングや KDC の S4U 処理で Windows 認証が失敗することがあります。認証後には、アプリケーションが Windows トークンを作成し、認可を判断する段階も残ります。そのため、クライアントが「証明書は正常」と表示しても、それは TLS のハンドシェイクが成功したことを示すにすぎず、アカウント対応付けまで成功したことは意味しません。失敗した場所を知るには、アプリケーションサーバーと DC の両方の記録が必要です。

次の認証にも、それぞれ異なる実装経路があります。

- IIS が独自に設定する一対一・多対一マッピング
- アプリケーション独自の証明書認証
- Remote Authentication Dial-In User Service（RADIUS）/[NPS](../GLOSSARY.md#term-nps)（Windows の RADIUS サーバー）による EAP-TLS（無線 LAN や VPN の接続で、証明書を使って端末やユーザーを認証する方式）
- Lightweight Directory Access Protocol（LDAP）を TLS で保護する LDAP over TLS（LDAPS）のサーバー認証

同じ「証明書認証」という呼び名でも、AD アカウントを決める主体が違えば、KB の適用範囲や障害の調べ方も異なります。たとえば KDC の設定を直しても、IIS が自前のマッピングで決めている経路は変わらず、逆に、IIS のマッピングを直しても、KDC が拒否する経路は通りません。どの主体がアカウントを決めているかを先に確かめると、見るべき記録と設定が絞れます。

<a id="ch58-pkinit-freshness" name="ch58-pkinit-freshness"></a>

#### 2.1.3 PKINIT の暗号方式と Freshness

Windows Server 2025 の PKINIT は、特定の暗号方式への固定をなくして暗号アジリティを高めています[[18]](#ch58-ref-18)。一方で RFC 4556 第3.2.3.2節の公開鍵暗号方式による鍵配送（Public Key Encryption モード）は廃止され、該当要求には `KRB_ERROR_GENERIC` を返します（鍵配送には Diffie-Hellman 方式を使います）[[10]](#ch58-ref-10)。これは Kerberos の初期認証で用いる公開鍵処理の変更です。TLS の版や、発行された[サービスチケット](../GLOSSARY.md#term-service-ticket)を保護する共通鍵の暗号方式とは別です。

PKINIT Freshness は、KDC が発行した値をクライアントが署名対象に含め、その交換の時点で秘密鍵を持つことを確かめる拡張です[[19]](#ch58-ref-19)。[ドメイン機能レベル](../GLOSSARY.md#term-dfl) 2016 以降では、KDC の **KDC support for PKInit Freshness Extension** で利用を制御できます[[20]](#ch58-ref-20)。未構成または無効のときは、KDC は Freshness 拡張を使いません。`Supported` では対応するクライアントに拡張を提供し、この方法で認証した利用者に Fresh Public Key Identity SID を加えます。`Required` では、公開鍵で事前認証する対応しないクライアントを拒否します（設定値は[3.4節](#ch58-settings-limits)）。

事前認証が失敗した場合は、証明書とアカウントの対応付け、KDC の有効なポリシー、利用端末の拡張への対応を分けて調べます。Freshness の検証に通っても、証明書の信頼や強い対応付けの確認は残ります。

<a id="ch58-issuance-policy-assurance" name="ch58-issuance-policy-assurance"></a>

#### 2.1.4 発行ポリシーを認可に使う仕組み

認証メカニズムの保証（Authentication Mechanism Assurance、AMA）では、証明書の発行ポリシーのオブジェクト識別子（OID）を認証時の認可情報に反映できます。AD の `msPKI-Enterprise-Oid` オブジェクトでは `msDS-OIDToGroupLink` が、発行ポリシーに対応するメンバーなしのユニバーサルセキュリティグループを指します（ドメイン機能レベル Windows Server 2008 R2 以降）[[21]](#ch58-ref-21)[[22]](#ch58-ref-22)。スマートカードなど証明書を使うログオンでこの仕組みが働くと、対応するグループの所属が[アクセストークン](../GLOSSARY.md#term-access-token)に加わります。同じ利用者でもパスワードでログオンした場合はこの所属が加わらず、アカウントが恒久的にグループへ追加されるわけではありません[[22]](#ch58-ref-22)。また、証明書をどのアカウントに結び付けるかという強い対応付けの条件も変わりません[[1]](#ch58-ref-1)。

権限の監査では、OID とグループの対応だけでなく、その OID を含めて発行するテンプレートの登録権、承認条件、グループに与えた権限を突き合わせて確かめます[[13]](#ch58-ref-13)。AMA 用のグループは仕様上メンバーを空にしておくため、グループのメンバー一覧が空でも、そのグループを使った認可が働くことがあります[[22]](#ch58-ref-22)。

さらに詳しく：[3.1 KB5014754 による強制の日程と2026年の前提](#ch58-enforcement-timeline)、[3.2 追加の対応付けの経路と例外のポリシー](#ch58-mapping-policy-variants)

<a id="ch58-candidate-binding" name="ch58-candidate-binding"></a>

### 2.2 候補アカウントの発見と強い結び付け

KDC は、証明書から候補のアカウントを探し、そのアカウントと証明書を強く結び付ける根拠があるかを確かめます。MS-PKCA が定める探索順序と各分岐で返る応答、および KB5014754 による強い対応付けと弱い対応付けの分類によって認証の成否が決まります。

<a id="ch58-candidate-binding-cbd4141" name="ch58-candidate-binding-cbd4141"></a>

#### 2.2.1 候補アカウントを探す順序と返る応答

MS-PKCA の対応付け処理では、KDC はまず要求の cname（AS 要求に書かれたクライアント名）でアカウントを探します。見つからず、名前の種類が NT-X500-PRINCIPAL（X.500 の識別名の形の名前）なら、明示的な対応付けの欄（altSecurityIdentities。[2.4.1節](#ch58-explicit-mapping-f01b0a3)）で探します。候補が見つかった後、KDC は userAccountControl の WT または ST ビットが立つアカウント（コンピューターや DC のアカウント）であれば SAN の DNSName と照合します。どちらも立たないアカウントでは、KDC は SAN の UPNName を先に調べ、次に明示的な対応付けで照合します。どれでも見つからなければ、KDC_ERR_C_PRINCIPAL_UNKNOWN になります[[2]](#ch58-ref-2)。 KDC が候補を探し確かめる順序を[図58-3](#figure-58-certificate-account-mapping-05)に示します。

<a id="figure-58-certificate-account-mapping-05" name="figure-58-certificate-account-mapping-05"></a>

![図58-3 KDC が候補アカウントを探す順序](../images/58-certificate-account-mapping-05.png)

**図58-3**　KDC が候補アカウントを探す順序

[図58-3](#figure-58-certificate-account-mapping-05)では、KDC の処理がアカウントの候補を探す段階（①）と、見つけた候補を証明書内の名前と照らし合わせて確かめる段階（②）に分かれます。①の段階で候補が決まらない場合は KDC_ERR_C_PRINCIPAL_UNKNOWN で失敗します。候補が見つかった後に②でどの名前を照合するかは、アカウントの userAccountControl のビットによって決まります。

UPN や DNSName による検索は、**候補の発見**であって、それだけで最終認証を許可する判断ではありません。MS-PKCA の Mapping Strength では、弱い対応付けが見つかっても、強い対応付けの探索を続けます。強い対応付けが見つからなければ、KDC は認証を KDC_ERR_CERTIFICATE_MISMATCH で失敗させてよいとされています（MAY）。名前で見つけた候補を、証明書や鍵に強く結び付ける根拠が別に必要になるのは、このためです[[3]](#ch58-ref-3)。

名前でアカウントが見つかるかどうかと、その後の結び付けが成立するかどうかは別の段階であり、段階ごとに返る応答が異なります。分岐ごとの応答は次のとおりです。

* アカウントが見つからない場合は、強度を評価する前に対象が不明となり、KDC_ERR_C_PRINCIPAL_UNKNOWN になります[[2]](#ch58-ref-2)。
* 明示的な対応付けの文字列が一致しない場合、または Key Trust で鍵から見つけたアカウントと名前で見つけたアカウントが違う場合は、仕様上は KDC が KDC_ERR_CLIENT_NAME_MISMATCH を返すものとされています（SHOULD）[[4]](#ch58-ref-4)[[9]](#ch58-ref-9)。
* 名前で候補は見つかるが証明書の SID が違う場合は、証明書と候補の不一致として、KDC_ERR_CERTIFICATE_MISMATCH になります。DC にはイベント41 が記録されます[[1]](#ch58-ref-1)[[7]](#ch58-ref-7)。
* 弱い候補しかなく強い対応付けがない場合は、仕様上は KDC_ERR_CERTIFICATE_MISMATCH で失敗させてよいとされています（MAY）。更新済みの DC の強制モードでは拒否され、イベント 39 が記録されます[[1]](#ch58-ref-1)[[3]](#ch58-ref-3)。

明示マッピングでアカウントは見つかりますが、その証明書の秘密鍵署名が失敗するなら、これらとは別の段階の失敗です。

これらの応答名は公開仕様が定めるプロトコル上の結果で、画面やアプリケーションには別の文字列や数値で表示されることがあります。DC のログ、Kerberos の応答、アプリケーションのエラーは、同じ失敗をそれぞれの層で表したものなので、同じ要求の記録として結び付けて読む必要があります。

証明書の UPN で対象を見つけ、対象の objectSid と証明書の SID が一致して強い対応付けになる場合も、UPN そのものが強い対応付けに変わったわけではありません。弱い検索の手掛かりである UPN に、名前とは別の識別子である SID の確認が加わったから、強い対応付けになったのです。

<a id="ch58-candidate-binding-5f4adc2" name="ch58-candidate-binding-5f4adc2"></a>

#### 2.2.2 弱い対応付けと強い対応付け

KB5014754 は、再利用できない識別子に基づく方式を強いとし、ユーザー名とメールアドレスに基づく方式はすべて弱いとします[[1]](#ch58-ref-1)。 altSecurityIdentities（AD のアカウントの属性に、証明書を識別する値を管理者が登録する方式。[2.4.1節](#ch58-explicit-mapping-f01b0a3)）に登録する従来の明示マッピングには、6種類の形式があります。この基準で分けると、Issuer/Subject、Subject のみ、RFC822メールの3つが弱く、Issuer/Serial、SKI、公開鍵の SHA-1ハッシュの3つが強いとされます。SAN UPN や SAN DNSName はこの6種類には含まれず、通常の名前だけの対応付けとして弱いです。対応付けに使う情報ごとの強弱の分類を[図58-4](#figure-58-certificate-account-mapping-06)に示します。

<a id="figure-58-certificate-account-mapping-06" name="figure-58-certificate-account-mapping-06"></a>

![図58-4 弱い対応付けと強い対応付けの分類](../images/58-certificate-account-mapping-06.png)

**図58-4**　弱い対応付けと強い対応付けの分類

[図58-4](#figure-58-certificate-account-mapping-06)に整理した分類では、弱い対応付けは名前やメールアドレスのように変更・再利用できる情報に基づくのに対し、強い対応付けは再利用できない識別子に基づきます。強い対応付けのうち、証明書の SID、Key Trust、Issuer と SID の3つは、6種類の明示的な対応付けとは別の形式です。SAN の UPN や DNSName は候補アカウントを探す手掛かりにはなりますが、それだけで認証を許す根拠にはなりません。また、強い分類に属する方式であっても、値を登録する時点での本人確認は別に必要です。

次の表は、情報ごとの分類と、その理由です。表の最後の Issuer と SID は、6種類に含まれない追加の形式で、対応する OS と更新の条件があります（[3.2.1節](#ch58-mapping-policy-variants-d6c4ba7)）[[1]](#ch58-ref-1)[[3]](#ch58-ref-3)[[4]](#ch58-ref-4)[[10]](#ch58-ref-10)。

| 情報 | 分類 | 結び付ける対象と理由 |
|---|---|---|
| SAN UPN / SAN DNSName | 通常は弱い | 変更・再利用できる名前を候補に使う |
| Issuer と Subject | 弱い | 発行者と対象名が同じ別証明書を区別しない |
| Subject のみ | 弱い | 発行者や鍵を固定しない |
| RFC822メール | 弱い | メールアドレスの再利用が可能 |
| Issuer と Serial Number | 強い | ある発行者が識別する特定証明書を固定 |
| Subject Key Identifier（SKI） | 強い | 証明書の鍵識別値に基づく |
| SHA1 Hash of Public Key | 強い | 公開鍵の SHA-1 ハッシュで識別 |
| 証明書 SID と objectSid の一致 | 強い | 対象アカウントの SID と照合する |
| Key Trust | 強い | アカウントに登録済みの公開鍵との一致 |
| altSecurityIdentities の Issuer と SID | 強い（OS と更新の条件付き） | 発行者と対象の SID を固定する。[3.2.1節](#ch58-mapping-policy-variants-d6c4ba7) |

強い対応付けは再利用できない識別子で証明書や鍵を固定する分類であり、その識別子を登録する時点の本人確認と書き込み権限の保護が前提になります。たとえば低権限の第三者が対象アカウントの altSecurityIdentities を書き換えられる状態では、形式上は強い値を登録できても別人の証明書を結び付けられてしまいます。

Issuer/Serial の値が一致しても、その証明書を発行した CA が信頼されるわけではありません。同じ認証経路で、証明書の信頼検証も成立している必要があります。

対応付けを使う主体が違えば、強化の効果が及ぶ範囲も変わります。[2.1.2節](#ch58-trust-and-mapping-1e9e944)で見たように、アカウントを決める主体には KDC、Schannel、IIS などがあります。KDC の対応付けを強い方式へ変えても、別のアプリケーションが独自のメールアドレス対応を続けていれば、その経路ではメールアドレスの再利用などによる誤った対応付けが残ります。強い方式へ移行するときは、主体ごとに設定を確かめて進めることが欠かせません。

さらに詳しく：[3.1 KB5014754 による強制の日程と2026年の前提](#ch58-enforcement-timeline)、[3.2 追加の対応付けの経路と例外のポリシー](#ch58-mapping-policy-variants)

実機で確かめる：[4.7.1 KDC のイベント39、40、41](#ch58-mapping-diagnostics-0739751)、[4.7.2 読み取りだけで進める診断の手順](#ch58-mapping-diagnostics-e8b178b)

<a id="ch58-certificate-sid" name="ch58-certificate-sid"></a>

### 2.3 SID 拡張による結び付け

強い対応付けのうち、証明書の中に根拠を持つのが SID 拡張です。CA が発行のときに対象アカウントの SID を証明書へ入れ、KDC が認証のときにその SID を候補アカウントの objectSid と比べます。拡張の構造、CA が SID を加える条件と例外、さらに KDC 側の比較分岐によって結び付けが成立するかどうかが決まります。

<a id="ch58-certificate-sid-2a2b82c" name="ch58-certificate-sid-2a2b82c"></a>

#### 2.3.1 SID 拡張の構造と意味

証明書に SID を入れる処理と、その SID を KDC が使う処理は、別の時点に起きます。発行時と認証時の流れを[図58-5](#figure-58-certificate-account-mapping-02)に示します。

<a id="figure-58-certificate-account-mapping-02" name="figure-58-certificate-account-mapping-02"></a>

![図58-5 発行時 SID と認証時 SID の比較](../images/58-certificate-account-mapping-02.png)

**図58-5**　発行時 SID と認証時 SID の比較

[図58-5](#figure-58-certificate-account-mapping-02)のように、発行時には CA が証明書の対象情報を構築する AD オブジェクトから SID を取得し（1）、署名対象に含めて証明書を発行します（2）。一方、認証時には KDC が証明書内の SID（3）と候補アカウントの現在の objectSid（4）を比較し、一致すれば強い対応付けとして認め、一致しなければ拒否します。発行と認証は別の時点の処理であるため、AD CS を更新してもすでに発行済みの証明書は書き換わりません[[5]](#ch58-ref-5)[[6]](#ch58-ref-6)。

拡張の OID は `1.3.6.1.4.1.311.25.2` で、MS-WCCE では `szOID_NTDS_CA_SECURITY_EXT` と呼ばれます。その内側の SID 識別 OID は `1.3.6.1.4.1.311.25.2.1` です。仕様は、DER（ASN.1 で定義したデータをバイト列にする符号化規則）で符号化した OtherName 構造と、その中の OCTET STRING（バイト列の型）の値を定め、Subject 情報を構築する元の AD オブジェクトの objectSid を含めると説明します。CA は、この OCTET STRING に対象の objectSid を文字列の形で入れます。拡張の critical は FALSE にするものとされています（SHOULD）[[5]](#ch58-ref-5)[[6]](#ch58-ref-6)。 この入れ子構造を[図58-6](#figure-58-certificate-account-mapping-07)に示します。

<a id="figure-58-certificate-account-mapping-07" name="figure-58-certificate-account-mapping-07"></a>

![図58-6 SID 拡張の構造](../images/58-certificate-account-mapping-07.png)

**図58-6**　SID 拡張の構造

[図58-6](#figure-58-certificate-account-mapping-07)の構造では、SID 拡張（`1.3.6.1.4.1.311.25.2`）は critical を FALSE としたうえで、値として OtherName 構造を内包しています。その OtherName 構造の中に SID 識別 OID（`1.3.6.1.4.1.311.25.2.1`）と OCTET STRING が収まり、対象アカウントの objectSid の文字列がいちばん内側の OCTET STRING に格納されます。

この SID は証明書の対象者を表し、発行 CA コンピューターや CA 運用者を表すものではありません。通常の本人申請では対象者と申請者が一致しますが、登録エージェント、機器登録、中継サービスでは異なることがあります。CallerName（CA の申請の記録で、CA を呼び出した主体を示す欄。[第57章 4.9節](57-certificate-services.md#ch57-ca-records-4a1f62c)）は呼び出し元を示すため、それだけでは SID の対象は決まりません。対象テンプレートと登録経路、完成した証明書を合わせると、だれの SID が保証されたかを追えます。

この拡張は non-critical として付与されるため、理解しない一般的な検証者も証明書をそのまま扱える一方、SID を理解する KDC では認証上の重要な入力になります。non-critical とは「無視してよい」という意味ではありません[[1]](#ch58-ref-1)[[5]](#ch58-ref-5)。

証明書は CA が署名した不変のデータです。後から拡張を付け足せば CA 署名が一致しなくなります。したがって、CA 更新後に既存証明書へ自動的に SID が追加されることはありません。新たな発行や更新で SID 付き証明書を取得するか、強い明示マッピングなどを採る必要があります[[1]](#ch58-ref-1)。

実機で確かめる：[4.2.1 証明書の Issuer と Subject（certutil -dump の先頭）](#ch58-screen-verify-51-03-a-section)、[4.2.2 SAN の UPN と SID 拡張](#ch58-screen-verify-51-03-b-section)、[4.2.3 同じユーザーの SID（Get-ADUser）](#ch58-screen-verify-51-03-c-section)

<a id="ch58-certificate-sid-86deb36" name="ch58-certificate-sid-86deb36"></a>

#### 2.3.2 CA が SID 拡張を加える条件と例外

更新済み Enterprise CA は、オンラインテンプレートで発行する証明書へ、原則として SID 拡張を追加します。拡張は non-critical で、既定で加わります[[1]](#ch58-ref-1)。 ここでいうオンラインテンプレートは、要求（CSR）内のサブジェクト情報を使わず AD DS の情報からサブジェクトを構築するテンプレートを指します。MS-WCCE の規則では、CA がディレクトリ情報に基づいて対象を構築する処理と SID 拡張の追加が結び付いています[[6]](#ch58-ref-6)。

MS-WCCE の名前処理規則では、Subject を申請者が供給しない場合、CA は申請の Subject を無視し、テンプレートの条件に従って AD 情報から構築します。この経路で security extension を抑止するフラグがなければ、CA は申請者のオブジェクトの `objectSid` を文字列の形で取り出し、SID 拡張として追加します[[6]](#ch58-ref-6)。

Subject を申請側が供給する場合（テンプレートに `CT_FLAG_ENROLLEE_SUPPLIES_SUBJECT` が立つ場合）は、CA は要求の Subject と SAN を使い、SID 拡張は抑止フラグ（`CT_FLAG_NO_SECURITY_EXTENSION`）が立っておらず、かつ要求に拡張として含まれていれば加えます。CA が要求の中の SID 拡張を考慮するのは、この場合だけです[[5]](#ch58-ref-5)[[6]](#ch58-ref-6)。 したがって、この経路で証明書に入る SID は、CA が AD から取り出した値ではなく、要求に含まれていた値であり、含まれていなければ証明書に SID は入りません（例：[第57章 画面57-13d](57-certificate-services.md#ch57-screen-verify-50-06-d)）。そのため、Enterprise CA という名称だけでは、SID が必ず正しく付くことは保証されません。想定した登録対象に結び付いたかどうかは、完成証明書の SID と対象の objectSid を比較して確かめる必要があります。

テンプレートの `msPKI-Enrollment-Flag` にある `CT_FLAG_NO_SECURITY_EXTENSION`、値 `0x00080000` は、拡張の追加を抑止する条件になります。これは読み取りで確認すべき例外条件であって、ログオン障害の一般的な回避策として設定するものではありません。拡張を外せば、SID による保護に依存していた認証を成立させる根拠を失うからです。KB も、この設定を検討するのは、その証明書が KDC で PKINIT に使われないことを確かめた後か、別の強い対応付けがある場合だけとしています[[1]](#ch58-ref-1)。 CA が SID 拡張を加えるかどうかの判断条件を[図58-7](#figure-58-certificate-account-mapping-08)に示します。

<a id="figure-58-certificate-account-mapping-08" name="figure-58-certificate-account-mapping-08"></a>

![図58-7 CA が SID 拡張を加える条件](../images/58-certificate-account-mapping-08.png)

**図58-7**　CA が SID 拡張を加える条件

[図58-7](#figure-58-certificate-account-mapping-08)の分岐が示すように、Enterprise CA が SID 拡張を加えるかどうかは、抑止フラグ（`0x00080000`）の有無と、申請者が Subject を供給する設定かどうかで決まります。抑止フラグが立っていれば、どちらのテンプレートでも SID 拡張は加わりません。抑止フラグが立っていない場合、CA が AD の情報から対象を構築するテンプレートでは CA が AD から objectSid を取り出して証明書へ加え、申請者が Subject を供給するテンプレートでは要求自体に SID 拡張が含まれているときだけその値が加わります。なお、第三者 CA などには Enterprise CA による既定の SID 拡張追加は及びません。

第三者 CA、Standalone CA、管理製品による代理発行では、AD の対象情報を得る方法が異なります。Enterprise CA の既定の SID 拡張は、Microsoft 以外の CA の証明書には及ばないので、KB は、CA のベンダーとの対応か、別の強い対応付けを求めています[[1]](#ch58-ref-1)。 DC 更新だけで第三者 CA の証明書形式は変わらないため、ベンダーの SID 対応、管理された明示マッピング、別認証方式などで結び付けを確保することになります。証明書に SID 拡張があることは、その発行者が正しい対象を認可した証拠そのものではありません。

実機で確かめる：[4.2.4 テンプレートの msPKI-Enrollment-Flag（0x80000 の有無）](#ch58-screen-verify-51-04-a-section)、[4.2.5 2枚の証明書の SID 拡張の有無](#ch58-screen-verify-51-04-b-section)

<a id="ch58-certificate-sid-8f7fddc" name="ch58-certificate-sid-8f7fddc"></a>

#### 2.3.3 KDC による SID の確認

MS-PKCA の SID 確認は、他の対応付けを調べても強い対応付けが得られず、弱い候補を得ている場合の処理です。KDC は証明書に SID があるかを調べ、候補アカウントの SID と一致すれば強く対応付けます。SID が一致しなければ、認証は必ず失敗します（KDC_ERR_CERTIFICATE_MISMATCH。MUST）。証明書に SID がない場合は、強い対応付けがないものとして、仕様上は失敗させてよい（MAY）と定められており、更新済み DC の Full Enforcement では拒否されます[[1]](#ch58-ref-1)[[7]](#ch58-ref-7)。 こうした判定の流れを[図58-8](#figure-58-certificate-account-mapping-09)に示します。

<a id="figure-58-certificate-account-mapping-09" name="figure-58-certificate-account-mapping-09"></a>

![図58-8 KDC が証明書を結び付ける判定の流れ](../images/58-certificate-account-mapping-09.png)

**図58-8**　KDC が証明書を結び付ける判定の流れ

[図58-8](#figure-58-certificate-account-mapping-09)の判定順では、KDC は強い明示的な対応付けが成立するか、証明書に SID が含まれるか、その SID が候補アカウントと一致するか、の順に判定します。候補アカウント自体が見つからない場合や SID が不一致の場合は対応するエラー応答とイベントを記録して拒否します。証明書に SID がなく「強い対応付けなし」となった場合に実際に拒否するかどうかは、KDC の強制モードの設定で決まります。

KDC が証明書をアカウントへ結び付けるときの主な状態と、それぞれで調べることは次のとおりです。

| 状態 | 論理的な判断 | 調査すべきこと |
|---|---|---|
| 有効な強い明示マッピングが成立 | その対応付けを利用する経路 | 正しいアカウントの認可下で登録したか |
| 名前で候補が見つかり SID も一致 | SID により強い対応付け | CA が対象 SID を正しく構築したか |
| 名前で候補が見つかるが SID が違う | 証明書と候補の不一致（KDC_ERR_CERTIFICATE_MISMATCH、イベント41） | 別人への発行、再作成、移行、名前変更 |
| SID がなく強い対応付けもない | 更新済み強制環境では拒否（イベント39） | 再発行または管理された強い対応付け |
| どの候補も見つからない | アカウント発見の失敗（KDC_ERR_C_PRINCIPAL_UNKNOWN） | UPN/DNS/要求名、明示属性、接続先ドメイン |

この表は主要な分岐を論理的に並べたもので、複数の明示値、Key Trust、特殊なポリシーがある環境では、分岐が増えます。強い明示的な対応付けが先に成立する経路では、その対応付けが判断の根拠になるので、SID だけが判定材料になるとは限りません。

SID 拡張を使うかどうかには、`UseSubjectAltName` も関わります。この値は、DC の `HKLM\SYSTEM\CurrentControlSet\Services\Kdc` にあります。KB が示す条件は、値が存在しないか `1` なら SID 拡張を使用し、`0` なら使用しないというものです。`UseSubjectAltName` は、もともと SAN の UPN による暗黙の対応付けを使うかを決める値です。`0` では暗黙の対応付けを使わず、`altSecurityIdentities` による明示的な対応付けか Key Trust が必須になり、`1`（既定）では暗黙の対応付けを使えます[[24]](#ch58-ref-24)[[25]](#ch58-ref-25)。KB5014754 は、この値が `0` のときは SID 拡張も使われないと記しています。過去の独自構成で `0` が残っていれば、証明書に SID があっても認証でその根拠が使われない原因になります。この設定は診断時に読み取る条件であり、`0` へ変更することを推奨するものではありません[[1]](#ch58-ref-1)。

SID はアカウント名と異なります。アカウントを削除して同名で作り直すと、新しい `objectSid` になります（[2.6節](#ch58-identity-lifecycle)、実機確認は[4.6.1節](#ch58-screen-verify-51-07-section)）。以前の証明書が同じ UPN を持っていても、新アカウントへ自動的に強く結び付きません。この性質は、名前の再利用だけで資格情報を引き継がせない保護の一部です。

さらに詳しく：[3.1 KB5014754 による強制の日程と2026年の前提](#ch58-enforcement-timeline)、[3.4 設定値・既定値・上限の一覧](#ch58-settings-limits)

実機で確かめる：[4.2 証明書の SID 拡張とアカウントの SID を確認する](#ch58-observe-certificate-sid)、[4.5 KDC と Schannel の証明書マッピング設定と強制動作を確認する](#ch58-observe-kdc-strong-cert-binding)

<a id="ch58-explicit-mapping" name="ch58-explicit-mapping"></a>

### 2.4 altSecurityIdentities による明示的な対応付け

SID 拡張は、更新済みの Enterprise CA がオンラインテンプレートで発行する証明書に既定で加わりますが、第三者 CA の証明書や更新の前に発行された証明書には入っていないことがあります。そうした証明書を強く結び付けるには、AD 側の複数値属性 `altSecurityIdentities` に証明書や鍵を識別する値を登録し、Issuer/Serial、SKI、公開鍵の SHA-1 ハッシュといった強い形式で固定します。

<a id="ch58-explicit-mapping-f01b0a3" name="ch58-explicit-mapping-f01b0a3"></a>

#### 2.4.1 altSecurityIdentities の保存と書き込みの権限

altSecurityIdentities は AD アカウント上に保存する複数値の属性で、証明書や外部 Kerberos 識別とアカウントとの対応付けを表します。証明書を変更しないで、AD 側から対応付けを管理する方式です[[4]](#ch58-ref-4)[[8]](#ch58-ref-8)。

管理者は「この特定証明書または鍵を、このアカウントの認証に使ってよい」と決定して値を登録します。その書き込み権は認証資格情報を追加する権限に近いです。既定では、この属性を更新できるのはドメイン管理者だけです。委任する場合には本人確認、対象、変更記録、権限取消しを含めて狭い範囲に限定します[[1]](#ch58-ref-1)。

altSecurityIdentities は Active Directory Domain Services（AD DS）に保存されるため、変更は DC 間複製の対象になります。ある DC で値を確認した直後に別 DC へ認証すると、反映差によって結果が分かれる場合があります。管理者が見た属性値と認証 DC が使った値を結び付けるには、接続先 DC、複製状態、アプリケーションの再試行やキャッシュまで追う必要があります。

複数値属性なので、更新の重複期間には新旧証明書の値を並べられます。一方、値をまとめて置き換える操作は、別用途の既存値まで消してしまうおそれがあります。`Set-ADUser` の `-Replace` がこれに当たり、KB の例も `-Replace` を使っています[[1]](#ch58-ref-1)。`-Add` は属性へ値を追加し、`-Remove` は指定した値を取り除きます[[17]](#ch58-ref-17)。変更前には必ず現在の全値を読み取り、追加・削除・置換のどれを使うかを計画段階で決めてください。証明書の更新と、ほかの認証経路の撤回を意図せず同時に進めないためです。3つの操作で属性値がどう変わるかを[図58-9](#figure-58-certificate-account-mapping-10)で比較します。

<a id="figure-58-certificate-account-mapping-10" name="figure-58-certificate-account-mapping-10"></a>

![図58-9 複数値属性への追加・削除・置換](../images/58-certificate-account-mapping-10.png)

**図58-9**　複数値属性への追加・削除・置換

[図58-9](#figure-58-certificate-account-mapping-10)のとおり、操作前に旧証明書の値と別用途の値が両方入っている状態に対して、`-Add` は新証明書の値を加えるため3つの値がすべて残ります。`-Remove` は旧証明書の値だけを外し、別用途の値は保持します。これに対して `-Replace` は指定した新しい値へ丸ごと置き換えるため、別用途の値まで意図せず消えてしまいます。

1つの証明書を複数アカウントへ意図的に対応付けると、秘密鍵の保有者と選択されるアカウントの関係が一対一ではなくなります。KB には、1枚の証明書で複数のアカウントを認証する場合は、アカウントごとに altSecurityIdentities の値が必要になるという説明がありますが、これは一般的な推奨ではありません。秘密鍵を共有した複数人を個別に監査できるか、アカウント選択が要求のどの情報に依存するかが、この構成の制約になります[[1]](#ch58-ref-1)。

実機で確かめる：[4.3 明示的な対応付けの対象証明書を確認する](#ch58-observe-explicit-mapping)、[4.4 altSecurityIdentities の複数値追加と個別削除を確認する](#ch58-observe-altsecurityidentities-add-remove)

<a id="ch58-explicit-mapping-9312c33" name="ch58-explicit-mapping-9312c33"></a>

#### 2.4.2 Issuer/Serial：特定の証明書を固定する

Issuer とシリアル番号の強い明示マッピングは、一般に次の形で表現します。

```text
X509:<I>発行者の名前<SR>シリアル番号の対応付け表現
```

発行者とシリアルの組み合わせが重要です。シリアル番号だけでは別 CA の同じ番号を区別できません。Subject が同じ新旧証明書でも、Serial が変われば別の対応付け値が必要になります。KB は SID 付き再発行ができない場合に、この方式を推奨される強い明示方式として示します[[1]](#ch58-ref-1)。

Issuer の表示順と Serial のバイト順は、証明書 GUI や出力ツールの表示からそのまま転記すると誤る場合があります。KB の説明では、Issuer の[相対識別名](../GLOSSARY.md#term-rdn)（RDN）（`CN=…` や `DC=…` のように、識別名を区切った1つ1つの要素）の順と、Serial のバイト列を、対応付けの表現に合わせて逆順にします。Serial は**バイト単位**で逆順にし、16進数字一文字ずつを反転しません。KB の例では、`A1B2C3` は `C3B2A1` になり、`3C2B1A` にはなりません[[1]](#ch58-ref-1)[[4]](#ch58-ref-4)。

架空の例を使って、画面に表示される Issuer と Serial が対応付け表現でどの順序に並び替わるかを[図58-10](#figure-58-certificate-account-mapping-11)に示します。実際のアカウントへ登録する値ではありません。

<a id="figure-58-certificate-account-mapping-11" name="figure-58-certificate-account-mapping-11"></a>

![図58-10 表示された Issuer と Serial から登録値へ](../images/58-certificate-account-mapping-11.png)

**図58-10**　表示された Issuer と Serial から登録値へ

[図58-10](#figure-58-certificate-account-mapping-11)の変換手順では、Issuer は表示された値から RDN を逆順に並べ替え、Serial は 1バイト（2桁）単位で逆順に並べ替えます。Serial は 16進数字を 1文字ずつ反転するのではなく、KB の例では `A1B2C3` が `C3B2A1` となり、`3C2B1A` にはなりません。こうして変換した Issuer と Serial をつないだものが最終的な登録値の形であり、次の表に同じ変換結果を文字列で示します。

| 項目 | 説明用の値 |
|---|---|
| 表示 Issuer | `CN=Demo-Issuing-CA,DC=ad,DC=example,DC=com` |
| 表示 Serial | `7A10B2C3` |
| 対応付け Issuer 表現 | `DC=com,DC=example,DC=ad,CN=Demo-Issuing-CA` |
| 対応付け Serial 表現 | `C3B2107A` |

この例は順序の説明であり、任意の識別名（[DN](../GLOSSARY.md#term-dn)）をカンマで単純分割すればよいというアルゴリズムではありません。エスケープ文字、多値 RDN、ツールごとの表現、先頭ゼロの扱いがあり得ます。正規の証明書解析と Microsoft の管理機能で得た値を比較してください。架空の文字列は実在のアカウントへ登録しないでください。

更新後は新証明書の Issuer/Serial を追加し、複製、認証、アプリケーションの切り替えを確認してから旧値を除去してください。鍵再利用更新でも Serial は変わるので、同じ秘密鍵を使うことが Issuer/Serial 値の自動更新を意味しません。

実機で確かめる：[4.3.4 証明書の Issuer と SerialNumber の表示と登録値の比較](#ch58-screen-verify-51-06-a-section)

<a id="ch58-explicit-mapping-50b5541" name="ch58-explicit-mapping-50b5541"></a>

#### 2.4.3 SKI と公開鍵の SHA-1ハッシュ

SKI 方式は `X509:<SKI>...`、公開鍵ハッシュ方式は `X509:<SHA1-PUKEY>...` の形で表現します。前者は Subject Key Identifier 拡張の値、後者は KB5014754 が公開鍵の SHA-1 ハッシュ（SHA1 hash of public key）として示す値です[[1]](#ch58-ref-1)[[4]](#ch58-ref-4)。

Windows で「拇印」や Thumbprint として表示される値は、証明書全体を識別するハッシュです。証明書の公開鍵が同じでも、期間、Serial、拡張、CA 署名が変われば Thumbprint は変わります。`X509:<SHA1-PUKEY>` に入れる値の算出対象について、Microsoft Entra の資料は、同じ形式の値を証明書の Thumbprint として説明しています[[26]](#ch58-ref-26)。AD DS の KDC が期待する算出対象は、公開されている資料では明示されていないため、運用で使う前に、自分の環境で認証が通る値を確かめてください。

`SHA1-PUKEY` が SHA-1 を使うのは公開鍵の識別のためであり、**SHA-1署名の証明書を推奨するものではありません**。証明書や[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）を保護する署名アルゴリズムと、対応付け構文で鍵を識別するハッシュは、目的が異なります。明示方式を選ぶ際も、公式の推奨と用途に沿って判断し、新規発行の署名アルゴリズムを弱める理由にはしません。

SKI として使うのは、発行 CA が Subject Key Identifier 拡張に入れた値です。自分で公開鍵を SHA-1計算した値と常に同じとは限りません。一方、公開鍵ハッシュは KB5014754 が公開鍵の SHA-1 ハッシュとして示す値です。3つの識別値が証明書のどの部分から作られるかを[図58-11](#figure-58-certificate-account-mapping-12)で比較します。

<a id="figure-58-certificate-account-mapping-12" name="figure-58-certificate-account-mapping-12"></a>

![図58-11 Thumbprint・公開鍵ハッシュ・SKI の違い](../images/58-certificate-account-mapping-12.png)

**図58-11**　Thumbprint・公開鍵ハッシュ・SKI の違い

[図58-11](#figure-58-certificate-account-mapping-12)にある3つの識別値は、証明書の中で参照する対象が異なります。Thumbprint は証明書全体のハッシュであるため、有効期間や Serial が変わると値も変わります。公開鍵ハッシュは公開鍵の SHA-1 ハッシュとされるため、同じ鍵を再利用した更新では値が変わらないと考えられます。SKI は発行 CA が拡張に入れた値であり、自分で計算した公開鍵の SHA-1値と一致するとは限りません。

鍵を再利用した更新では、公開鍵ベースの対応付けを維持できる場合があります。公開鍵単位の対応付けは同じ鍵に結び付く証明書を扱う方式なので、証明書が変わっても、鍵が同じなら値が続くと考えられます（算出対象は前の段落のとおり、環境で確かめてください）。これに対し、特定の証明書だけに限定する Issuer/Serial 方式は、証明書が変わるたびに値が変わります。ただし、SKI の生成方法や更新条件は実際の証明書で確認する必要があり、鍵を更新したなら新しい値が必要になります。

さらに詳しく：[3.2 追加の対応付けの経路と例外のポリシー](#ch58-mapping-policy-variants)、[3.4 設定値・既定値・上限の一覧](#ch58-settings-limits)

実機で確かめる：[4.3 明示的な対応付けの対象証明書を確認する](#ch58-observe-explicit-mapping)

<a id="ch58-observe-cert-thumbprint-ski" name="ch58-observe-cert-thumbprint-ski"></a>
<a id="ch58-observe-client-auth-cert-eku" name="ch58-observe-client-auth-cert-eku"></a>
<a id="ch58-observe-cert-thumbprint-ski-cmp" name="ch58-observe-cert-thumbprint-ski-cmp"></a>

#### 2.4.4 証明書の Thumbprint・SKI・公開鍵アルゴリズムの表示

同一の証明書オブジェクトから `Thumbprint`、`Subject Key Identifier`（SKI、OID `2.5.29.14`）、公開鍵アルゴリズムを並べて取得すると、証明書全体のハッシュと鍵識別値が別の値であることが表れます。

```powershell
$c = Get-ChildItem Cert:\LocalMachine\My | Select-Object -First 1
$ski = ($c.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.14' }).Format($false)
[pscustomobject]@{
    Subject      = $c.Subject
    Thumbprint   = $c.Thumbprint
    SKI          = $ski
    PublicKeyAlg = $c.PublicKey.Oid.FriendlyName
} | Format-List
```

<a id="ch58-screen-verify-51-10" name="ch58-screen-verify-51-10"></a>

![画面58-1 証明書の Subject・Thumbprint・SKI・PublicKeyAlg 比較](../images/captures/VERIFY-58-10.png)

**画面58-1**　証明書の Subject・Thumbprint・SKI・PublicKeyAlg 比較

[画面58-1](#ch58-screen-verify-51-10)では、同じ RSA 証明書であっても、証明書全体のハッシュである `Thumbprint`（`1CC6E08A...`）と、OID `2.5.29.14` の拡張に格納された鍵識別値 `SKI`（`724a9045...`）がまったく異なる 40桁の 16進文字列であることが確認できます。2.4.3節で説明したとおり、`altSecurityIdentities` の `X509:<SKI>...` には `SKI` の値を使い、`Thumbprint` を転記しても一致しません。

<a id="ch58-schannel-path" name="ch58-schannel-path"></a>

### 2.5 Schannel と TLS の経路

TLS のクライアント証明書で Windows のアカウントを決める場合は、PKINIT を受ける KDC ではなく、アプリケーションサーバーの Schannel が対応付けを試み、その中で DC へ S4U の要求を送ります。Schannel の既定は S4U 経路（`0x18`）に絞られています。TLS のサーバー証明書の検証、LDAPS のサーバー認証、EAP-TLS は、AD アカウントへ対応付ける処理とは別です。

<a id="ch58-schannel-path-5e0b919" name="ch58-schannel-path-5e0b919"></a>

#### 2.5.1 Schannel の既定値と S4U の経路

KB5014754 の更新により、Schannel の `CertificateMappingMethods`（`HKLM\System\CurrentControlSet\Control\SecurityProviders\Schannel` の値）の既定は、以前の `0x1F` から `0x18` へ変わりました[[1]](#ch58-ref-1)。値は方法を選ぶビットマスクであり、KDC の強制モードを選ぶ値とは異なります。`0x18` は `0x0008` と `0x0010` の和で、S4U2Self の2つだけが有効になります。各ビットが表す方法と分類を次の表に整理します。

| ビット | 方法 | 現行 KB の分類・位置 |
|---|---|---|
| 0x0001 | Subject/Issuer | 弱い、既定では無効 |
| 0x0002 | Issuer | 弱い、既定では無効 |
| 0x0004 | UPN | 弱い、既定では無効 |
| 0x0008 | S4U2Self | 強い経路として既定に含まれる |
| 0x0010 | S4U2Self explicit | 強い経路として既定に含まれる |

以前の値と現在の既定値でどのビットが有効かを[図58-12](#figure-58-certificate-account-mapping-18)で比較します。

<a id="figure-58-certificate-account-mapping-18" name="figure-58-certificate-account-mapping-18"></a>

![図58-12 Schannel の CertificateMappingMethods の既定値](../images/58-certificate-account-mapping-18.png)

**図58-12**　Schannel の CertificateMappingMethods の既定値

[図58-12](#figure-58-certificate-account-mapping-18)から分かるとおり、以前の `0x1F` では弱い3つの方法と強い2つの方法を含む5つのビットがすべて有効でした。現在の既定である `0x18` では、`0x0001`、`0x0002`、`0x0004` の弱い方法が無効になり、S4U2Self を使う強い2つの方法だけが有効に残ります。

Schannel は有効な方法を1つずつ、成功するまで試し、その中では S4U2Self の方法を先に扱います。TLS クライアント証明書を受け取ったサーバーが、DC へ証明書による Service-for-User 処理を要求する経路です。この要求元はアプリケーションサーバーなので、障害を追うには、そのサーバーの関連イベントと、処理した DC の System/Kdcsvc イベントを結び付ける必要があります[[1]](#ch58-ref-1)。

`0x18` は使用する方法を選ぶ値であり、誤った SID や欠落した強い対応付けを補う値ではありません。S4U 経路でも KDC の認証処理が必要なので、アプリケーションサーバー→DC の接続、サービス資格情報、証明書の信頼、対象アカウント、強い結び付けの条件が残ります。

Schannel を使うアプリケーションで認証に失敗したときの切り分けとして、KB5014754 は、現在も `CertificateMappingMethods` を `0x1F` にして試す方法を示しています。ただし、`0x1F` に戻すと弱い方法が再び使われます。そのため、旧値は切り分けのための値で、2026年の恒久的な修復策にはなりません。KDC 側のサポートされない戻し設定と、Schannel 側で方法を選ぶ設定は別のものです。どちらを弱めても、強い対応付けの要件を満たしたことにはなりません[[1]](#ch58-ref-1)。

<a id="ch58-schannel-path-8ffe11a" name="ch58-schannel-path-8ffe11a"></a>

#### 2.5.2 TLS サーバーの検証、LDAPS、EAP-TLS との境界

証明書を使う場面でも、だれがだれの証明書を何のために調べるかは異なります。LDAPS のサーバー証明書、クライアント証明書による AD アカウントの認証、EAP-TLS の3つの違いを[図58-13](#figure-58-certificate-account-mapping-14)で比較します。

<a id="figure-58-certificate-account-mapping-14" name="figure-58-certificate-account-mapping-14"></a>

![図58-13 だれがだれの証明書を何のために調べるか](../images/58-certificate-account-mapping-14.png)

**図58-13**　だれがだれの証明書を何のために調べるか

[図58-13](#figure-58-certificate-account-mapping-14)のように、LDAPS ではクライアントが DC から提示されたサーバー証明書を受け取り、サーバー名、用途、チェーン、期間、失効を評価します。一方、クライアント証明書による AD アカウントの認証では、サーバー側が証明書の信頼に加えて AD アカウントへの対応付けを判断する形になります。EAP-TLS では、端末が認証サーバーの証明書を信頼する判断と、サーバー側が端末の証明書を AD アカウントへ対応付ける判断の双方が向き合って成立します。

LDAPS で DC が提示するサーバー証明書をクライアントが検証する場合、クライアントは TLS のサーバー名、Server Authentication 用途、信頼チェーン、秘密鍵利用、期間、必要な失効条件を評価します。**LDAPS のサーバー証明書に SID 拡張は要求されません。**

LDAPS 接続の上でクライアント証明書を使って AD アカウントとして認証する構成には、そのクライアント証明書の対応付けが必要になります。これは、TLS で通信を暗号化することや、TLS の後に別の方式で LDAP のユーザー認証を通すこととは別の処理です。そのため、ポート636 を使うという情報だけでは、どの本人認証の経路になるかは決まりません。

EAP-TLS では、端末が認証サーバーの証明書を信頼する判断と、端末の証明書をユーザー/コンピューターの AD アカウントへ対応付ける判断があります。両者は逆向きの判断であり、NPS、機器、管理製品の構成によって処理主体も異なります。KB の影響範囲は、この処理の分担によって決まります。

強い対応付けが決めるのは、証明書をどのアカウントへ結び付けるかであり、証明書の有効期間は対象外です。NotBefore/NotAfter、失効、CA 信頼、名前、EKU、アカウント SID は、それぞれ別の利用条件です。更新で期間だけが変わり、誤った名前や対応付けが残れば、新しい証明書でも同じ問題が続きます。

さらに詳しく：[3.1 KB5014754 による強制の日程と2026年の前提](#ch58-enforcement-timeline)、[3.4 設定値・既定値・上限の一覧](#ch58-settings-limits)

実機で確かめる：[4.5 KDC と Schannel の証明書マッピング設定と強制動作を確認する](#ch58-observe-kdc-strong-cert-binding)

<a id="ch58-observe-cert-eku" name="ch58-observe-cert-eku"></a>

#### 2.5.3 個人ストアの証明書における拡張キー使用法（EKU）の表示

証明書ストア内の各証明書が持つ拡張キー使用法（EKU、`EnhancedKeyUsageList`）は PowerShell で一覧表示できます（[2.1.1節](#ch58-trust-and-mapping-4265c9b)）。

```powershell
Get-ChildItem Cert:\LocalMachine\My | ForEach-Object {
    [pscustomobject]@{
        Subject    = $_.Subject
        Thumbprint = $_.Thumbprint
        EKU        = (($_.EnhancedKeyUsageList | ForEach-Object { $_.FriendlyName }) -join ', ')
    }
} | Format-List
```

<a id="ch58-screen-verify-51-14" name="ch58-screen-verify-51-14"></a>

![画面58-2 Cert:\LocalMachine\My における Subject・Thumbprint・EKU 一覧](../images/captures/VERIFY-58-14.png)

**画面58-2**　Cert:\LocalMachine\My における Subject・Thumbprint・EKU 一覧

[画面58-2](#ch58-screen-verify-51-14)は CA サーバー自身の `Cert:\LocalMachine\My` を表示したもので、[画面58-1](#ch58-screen-verify-51-10)と同じ CA 署名証明書（`Thumbprint: 1CC6E08A...`）の `EKU` 欄が空欄になっています。CA 証明書にはリーフ用途の EKU を付けない構成が一般的であるためです。一方、実際に AD アカウント認証（PKINIT や TLS クライアント証明書認証）へ提示する証明書は、コンピューター認証なら対象端末の `Cert:\LocalMachine\My`、ユーザー認証なら対象ユーザー文脈の `Cert:\CurrentUser\My` で確認します。対応付けとは別に、`EKU` に `Client Authentication`（`1.3.6.1.5.5.7.3.2`）や `Smart Card Logon`（`1.3.6.1.4.1.311.20.2.2`）が含まれているかを確かめてください（2.1.1節、2.5.2節）。

<a id="ch58-identity-lifecycle" name="ch58-identity-lifecycle"></a>

### 2.6 証明書の更新、アカウントの作り直し、移行での挙動

ここまでの対応付けは、ある時点の証明書とアカウントの組を前提にしていました。証明書は期限が来れば更新され、アカウントも名前の変更、作り直し、ドメインの移行で変わります。証明書更新では新しい証明書が作られますが、AD 側の対応付けに必要な変更は方式によって異なります。Issuer/Serial 方式では新 Serial の追加が必要になります。公開鍵ハッシュ方式では鍵を再利用したか新しい鍵にしたかが、新しい値の要否に関わります。SID 拡張方式では、新証明書に正しい対象 SID が入ることが必要です[[1]](#ch58-ref-1)[[5]](#ch58-ref-5)。

同じドメイン内でアカウントの UPN や表示名を変えても、同じオブジェクトの objectSid は変わりません。ただし、名前から候補を探す経路では、新しい名前と古い証明書の SAN が合わず、候補が見つからない場合があります。名前変更の影響は実際の要求名、明示マッピング、認証経路によって異なります。

アカウントを削除して同名で再作成すると、新しい SID になります。旧証明書の SID と一致せず、名前が同じでも認証が拒否されます（DC にはイベント41 が記録され、応答は KDC_ERR_CERTIFICATE_MISMATCH になります）[[1]](#ch58-ref-1)[[7]](#ch58-ref-7)。 旧証明書の所有者が新アカウントの本人であるかを確かめずに強い明示値を付け直すと、強制モードの DC が拒否していた資格情報の引き継ぎを、管理者が承認することになります。同名アカウントを再作成したときに SID が食い違う関係を[図58-14](#figure-58-certificate-account-mapping-15)に示します。

<a id="figure-58-certificate-account-mapping-15" name="figure-58-certificate-account-mapping-15"></a>

![図58-14 同じ名前で作り直したアカウントの SID](../images/58-certificate-account-mapping-15.png)

**図58-14**　同じ名前で作り直したアカウントの SID

[図58-14](#figure-58-certificate-account-mapping-15)では、削除前のアカウントに対して発行された証明書の SID 拡張に旧アカウントの SID（末尾 1311）が入っています。削除前のアカウントとはこの SID が一致しますが、同じ名前と UPN で作り直した新アカウントは SID の末尾が 1312 へ変わるため、証明書の SID と一致せず強制モードの DC は認証を拒否します。

ドメイン移行、[フォレスト](../GLOSSARY.md#term-forest)移行、アカウント統合は、対象 objectSid、旧証明書、発行 CA の信頼、NTAuth（AD に置く、スマートカードログオンなどの認証に使う証明書の発行を許した CA の一覧。[第57章 3.2.3節](57-certificate-services.md#ch57-ca-records-c748fe6)）、名前、明示値の関係を変え得ます。公開処理規則が示すのは対象アカウントの SID との一致であり、[SIDHistory](../GLOSSARY.md#term-sid-history) があるだけで証明書 SID と現行 objectSid の比較を自動的に満たすという保証はありません。移行履歴だけを根拠に、比較が成立したとみなすことはできません[[7]](#ch58-ref-7)。

旧値の削除は旧証明書の失効とは異なります。あるアプリケーションが altSecurityIdentities を使わず独自対応付けを持つなら、AD 側の値を削除しても受け入れる場合があります。逆に証明書を失効しても、失効情報を確認しない独自アプリケーションでは拒否まで保証できません。認証者ごとのライフサイクル管理が必要です。

さらに詳しく：[3.1 KB5014754 による強制の日程と2026年の前提](#ch58-enforcement-timeline)、[3.2 追加の対応付けの経路と例外のポリシー](#ch58-mapping-policy-variants)

実機で確かめる：[4.6 アカウントを作り直す前後の SID を確認する](#ch58-observe-identity-lifecycle)、[4.6.1 同じ名前で作り直す前後の SID](#ch58-screen-verify-51-07-section)

<a id="ch58-mapping-migration" name="ch58-mapping-migration"></a>

### 2.7 強い対応付けへの移行と再発行の検証

強い対応付けを満たしていない証明書や認証経路が見つかった場合、修復の方法は対象の認証経路と発行者が提供できる情報によって変わります。SID 付き再発行、強い明示値、管理製品の対応、別の認証方式から、対象ごとに手段を選ぶ必要があります。弱い方式を一括で再許可しても、正しいアカウントへ結び付ける根拠は増えず、誤ったアカウントへの結び付きを許すだけになります。また、移行後も期限内の旧証明書が残る期間には、新旧両方の認証経路が管理対象になります。旧証明書を放置すると、その間は旧経路の弱さが残るからです。

SID 付き再発行では、次の状態であることを確かめてください。CA が更新済みであること。オンラインテンプレートで、CA が対象の情報を AD から構築していること（CA が SID を AD から入れる経路。[2.3.2節](#ch58-certificate-sid-86deb36)）。テンプレートで security extension の抑止（`0x00080000`）が立っていないこと。登録エージェントや Network Device Enrollment Service（NDES）（[第57章 2.4.3節](57-certificate-services.md#ch57-enrollment-renewal-aa8f340)）を経由する申請でも、SID 拡張が付くこと。証明書の SID が対象の `objectSid` と一致すること。強い明示方式では、次の状態であることを確かめてください。登録前に本人確認ができていること。値が特定の証明書または鍵を固定していること。属性への書き込み権限（だれが値を書けるか。[2.4.1節](#ch58-explicit-mapping-f01b0a3)）が必要な管理者に限られていること。値が各 DC へ複製されていること。新旧の値が重複する期間を経て、旧値が撤去されていること。どれか1つでも欠けると、証明書が正しい対象に結び付かないまま、発行や登録が進むおそれがあります。両方式とも、実際に認証されたアカウントが期待する対象であることを最終テストで確かめます。

表は隔離した試験用主体を使う正・負テストの条件を示します。

| 許可された検証ケース | 期待する結果 |
|---|---|
| 正しい SID の新証明書 | 期待アカウントへの認証が成立し、用途・チェーンも正常 |
| SID なしだが正しい強い明示値 | 対応方式を使う経路で期待アカウントへ結び付く |
| SID なし・強い値なし | 強制環境で認証を許可しない |
| 不一致 SID の試験証明書 | SID 確認経路で拒否される |
| 失効した試験証明書 | 実際の利用経路の失効ポリシーに従って拒否される |
| 証明書更新・鍵更新 | 必要な新対応値とアプリケーション切替を確認 |
| 複数 DC・複数アプリサーバー | 更新、複製、経路が一致し、結果が一貫する |
| 同名の再作成アカウント | 旧資格情報を無審査で引き継がない |

検証では、SID を偽装した申請、実アカウントへの権限昇格、保護の無効化を行わないでください。

強い方式へ移行しても、CA の管理 ACL、テンプレート所有者、登録エージェント、NTAuth、ルート配布、秘密鍵保護に不備があれば、信頼の前提は崩れます。特に CA が誤った SID や用途を証明書へ入れられる設定になっている場合、発行段階の誤りは KDC の比較では防げません[[13]](#ch58-ref-13)。

さらに詳しく：[3.1 KB5014754 による強制の日程と2026年の前提](#ch58-enforcement-timeline)、[3.3 ML-DSA との関係と環境ごとに確かめる範囲](#ch58-ml-dsa-scope)

実機で確かめる：[4.7 証明書の対応付けに失敗した理由を確認する](#ch58-mapping-diagnostics)

<a id="ch58-observations" name="ch58-observations"></a>

### 2.8 状態の確認に使う値とコマンド

証明書マッピングの運用では、DC 側のイベント記録とレジストリ設定、提示された証明書の内容、AD アカウント属性を分けて確認します。イベント 39・40・41 は KDC の評価結果を示し、発行者・シリアル番号・SID 拡張は証明書側の根拠を示します。

| 値・状態 | 意味 | 主な確認コマンド・ツール | 関連する節 |
| --- | --- | --- | --- |
| KDC イベント 39・40・41 | 強い対応付けの欠如（39）、互換モードでの事前発行拒否（40）、証明書 SID と候補ユーザー SID の不一致（41）を示す | DC の System ログ（`Get-WinEvent`、ソース `Kerberos-Key-Distribution-Center`） | [4.7.1 KDC のイベント39、40、41](#ch58-mapping-diagnostics-0739751) |
| 発行者・シリアル番号・SID 拡張・SKI・EKU | 提示された公開証明書を特定し、候補アカウントへ結び付ける根拠や用途を示す | `certutil -dump`、`Get-ChildItem Cert:\` | [2.4.4 証明書の Thumbprint・SKI・公開鍵アルゴリズムの表示](#ch58-observe-cert-thumbprint-ski)、[4.2 証明書の SID 拡張とアカウントの SID を確認する](#ch58-observe-certificate-sid) |
| `altSecurityIdentities` と `objectSid` | AD アカウント側の明示的な対応付け値と不変のアカウント識別子を示す | `Get-ADUser -Properties altSecurityIdentities`、`dsa.msc` | [4.3 明示的な対応付けの対象証明書を確認する](#ch58-observe-explicit-mapping)、[4.4 altSecurityIdentities の複数値追加と個別削除を確認する](#ch58-observe-altsecurityidentities-add-remove) |
| KDC／Schannel レジストリ設定と OS ビルド | DC の強制モード水準、SID 拡張検証の有効状態、Schannel の対応付け方式ビットマスクを示す | `Get-ItemProperty`（`Services\Kdc`・`SecurityProviders\Schannel`） | [3.1.1 DC ごとの KDC の設定値と OS ビルドの表示](#ch58-observe-enforcement-timeline)、[4.5 KDC と Schannel の証明書マッピング設定と強制動作を確認する](#ch58-observe-kdc-strong-cert-binding) |

<a id="ch58-details" name="ch58-details"></a>

## 3. 詳細：強制の日程・例外経路と内部仕様

<a id="ch58-enforcement-timeline" name="ch58-enforcement-timeline"></a>

### 3.1 KB5014754 による強制の日程と2026年の前提

前提：[2.1 証明書の検証とアカウントの対応付け](#ch58-trust-and-mapping)、[2.2 候補アカウントの発見と強い結び付け](#ch58-candidate-binding)、[2.3 SID 拡張による結び付け](#ch58-certificate-sid)

[2.1.1節](#ch58-trust-and-mapping-4265c9b)で見た名前だけの対応付けの弱さが、KB5014754 の変更の理由です。KB5014754 は、証明書に書かれたユーザー名やコンピューター名をアカウントへ結び付ける処理の保護を扱います。2022年5月10日の更新で、CA の SID 拡張（証明書に対象アカウントの SID を入れる拡張。[2.3.1節](#ch58-certificate-sid-2a2b82c)）と、KDC の監査および強い対応付けへの移行が導入されました。この変更は、コンピューター名末尾の `$` や UPN と sAMAccountName の衝突を悪用したなりすましを防ぐためのものです[[1]](#ch58-ref-1)。

DC の KDC の動作は、Kdc キーの `StrongCertificateBindingEnforcement` の値で制御されます。値 `2` の Full Enforcement（完全な強制）モードでは、強い対応付けも SID 拡張もなければ認証を拒否します。値 `1` の互換モード（Compatibility mode）は、移行期間の動作でした。強い対応付けがあるか、証明書の SID 拡張が一致すれば、認証を許しました。どちらもない場合は、アカウントが証明書より前に作られていれば警告（イベント `39`）を記録して許可し、証明書のほうが古ければ拒否（イベント `40`）しました。ただし、証明書の発行時刻がアカウントの作成時刻より古くても、その差が Certificate Backdating Compensation の範囲内（未設定時は10分）なら許可しました。

2025年2月11日の更新で未設定時の既定が Full Enforcement へ移り、2025年9月9日以降の更新では互換モードへ戻す設定がサポートされなくなりました（[図58-16](#figure-58-certificate-account-mapping-17)と、その後の表）。以前は確認を止める値 `0`（Disabled モード）もありましたが、2023年4月11日の更新以降は設定が無視されます[[1]](#ch58-ref-1)。 強い対応付けがないときの判定の分かれ方を[図58-15](#figure-58-certificate-account-mapping-04)に示します。

<a id="figure-58-certificate-account-mapping-04" name="figure-58-certificate-account-mapping-04"></a>

![図58-15 強い対応付けがないときの KDC の判定（互換モードは2025年9月より前の動作）](../images/58-certificate-account-mapping-04.png)

**図58-15**　強い対応付けがないときの KDC の判定（互換モードは2025年9月より前の動作）

[図58-15](#figure-58-certificate-account-mapping-04)のとおり、強い対応付けか SID の一致があればどちらのモードでも認証を許可します。どちらも満たさない場合、強制モード（値 2）はイベント 39 を記録して拒否します。移行期間の動作だった互換モード（値 1）は 2025年9月9日以降の更新では戻せなくなりましたが、当時はアカウントのほうが証明書より古ければ警告つきで許可し（イベント 39）、証明書のほうが古ければ拒否していました（イベント 40）。なお、証明書が古くても Certificate Backdating Compensation の範囲内（未設定時は10分）なら許可され、値 0 の Disabled は 2023年4月11日の更新以降は設定自体が無視されます。

KB5014754 に伴う段階的な動作変更の節目を、時系列で[図58-16](#figure-58-certificate-account-mapping-17)に示します。

<a id="figure-58-certificate-account-mapping-17" name="figure-58-certificate-account-mapping-17"></a>

![図58-16 KB5014754 の主な時点](../images/58-certificate-account-mapping-17.png)

**図58-16**　KB5014754 の主な時点

[図58-16](#figure-58-certificate-account-mapping-17)から読み取れるように、Full Enforcement が既定になるまでの段階では、SID 拡張と互換モードの導入、Disabled モードの無視、Active Directory ユーザーとコンピューター（ADUC）の既定動作の変更が順に進められました。その後、2025年2月11日に既定が Full Enforcement へ移行し、2025年9月9日以降の更新で互換モードへ戻せなくなった状態が現在（2026年12月時点）まで続いています。

KB5014754 の主な節目と、各時点の変更内容は次のとおりです。右の列は、2026年時点でよくある誤った解釈です。最終行の 2026年12月1日は、更新済みの現行環境を前提とする基準日です。

| 時点 | 意味 | 2026年に誤用しやすい解釈 |
|---|---|---|
| 2022年5月10日更新 | SID 拡張、監査、互換モードを含む移行開始 | CA 更新だけで旧証明書も SID 付きになる |
| 2023年4月11日更新 | Disabled モード（値0）の設定を無視するようになる | 値0なら恒久的に保護を無効化できる |
| 2024年2月13日以降 | Windows Server 2019 以降とリモートサーバー管理ツール（RSAT）を入れた対応クライアントの ADUC が、名前のマッピングで強い Issuer/Serial を既定で選ぶ（[画面58-6c](#ch58-screen-verify-51-05-c)） | 既存の弱いマッピングがすべて変換される |
| **2025年2月11日更新** | Full Enforcement への既定移行 | 日付だけで全未更新 DC の実装が変わる |
| **2025年9月9日以降の更新** | StrongCertificateBindingEnforcement による戻し設定がサポート対象外 | 互換モードに戻す運用を現在も推奨できる |
| 2026年12月1日 | 更新済み環境は強い対応付けを前提に設計 | 名前だけの対応付けを通常の解決策にする |

この日程は更新プログラムを適用した DC の挙動を表します。更新プログラムを適用するまでは、未更新 DC の実装は変わらず、異なる DC で認証結果が分かれることがあります。「2026年の状態」は、サポート対象 OS に適切な更新がある環境を前提とします。実際の結果を左右するのは、OS の名称だけではなく、累積更新、明示的ポリシー、サーバー役割の組み合わせです。

移行期間に用意された `CertificateBackdatingCompensation` は互換モード（値 `1`）に限る設定であり、2025年9月9日以降の更新を適用した DC では適用されません[[1]](#ch58-ref-1)。現行環境では旧証明書の再発行、強い明示マッピング、または認証方式の再設計で対処します。

あわせて、CVE-2025-26647 への対策（KB5057784）により、`altSecurityIdentities` の明示的な証明書マッピングを使う PKINIT 認証でも、発行元 CA が `NTAuthCertificates` ストアに存在するかの検証が段階的に強制されました。2025年4月8日の更新で監査モード（`AllowNtAuthPolicyBypass=1`、System ログに KDC イベント `45`）が既定となり、同年7月の更新で強制モード（値 `2`、拒否時にイベント `21`）へ移行しました。2025年10月以降はバイパス用レジストリ値のサポートも廃止されています[[23]](#ch58-ref-23)（[第31章 3.7.3節](31-kerberos.md#ch31-pkinit-fast-and-claims-65cfacb)）。

実機で確かめる：[4.3.2 Name Mappings の Add Certificate（Issuer と Serial Number が既定）](#ch58-screen-verify-51-05-c-section)

<a id="ch58-observe-enforcement-timeline" name="ch58-observe-enforcement-timeline"></a>
<a id="ch58-screen-verify-51-01-section" name="ch58-screen-verify-51-01-section"></a>

#### 3.1.1 DC ごとの KDC の設定値と OS ビルドの表示

認証を処理する各 DC の OS ビルド番号（`CurrentBuild`・`UBR`）と `Services\Kdc` レジストリキーの設定値によって、SID 拡張や強い明示マッピングを持たない証明書でのログオンが拒否されるか許可されるかが決まります（[2.1.1節](#ch58-trust-and-mapping-4265c9b)、[2.3.3節](#ch58-certificate-sid-8f7fddc)）。

```powershell
$dcs = 'dc01','dc02'
$p = 'PSComputerName','StrongCertificateBindingEnforcement','UseSubjectAltName'
Invoke-Command -ComputerName $dcs -ScriptBlock {
    Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Kdc'
} | Select-Object $p

Invoke-Command -ComputerName $dcs -ScriptBlock {
    Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
} | Select-Object PSComputerName, CurrentBuild, UBR
```

<a id="ch58-screen-verify-51-01" name="ch58-screen-verify-51-01"></a>

![画面58-3 DC ごとの KDC の設定値と OS のビルド](../images/captures/VERIFY-58-01.png)

**画面58-3**　DC ごとの KDC の設定値と OS のビルド

管理者の PowerShell で各 DC の `HKLM:\SYSTEM\CurrentControlSet\Services\Kdc` と `Windows NT\CurrentVersion` を `Invoke-Command` で確認すると、[画面58-3](#ch58-screen-verify-51-01)のようになります。`StrongCertificateBindingEnforcement` と `UseSubjectAltName` の列は `dc01` と `dc02` のどちらも空欄（未設定）です。2025年2月11日以降の更新を適用した DC では、`StrongCertificateBindingEnforcement` が未設定なら Full Enforcement（値 `2` 相当）で動作し、2025年9月9日以降の更新では値を設定しても互換モードへ戻せません（3.1節の表）。`UseSubjectAltName` も未設定（既定 `1` 相当）であるため、KDC は SID 拡張の検証を使用します（2.3.3節）。下段の `CurrentBuild` は 2台とも `26100`、`UBR` は `33650` で更新水準がそろっています。すべての DC で更新水準と設定値が一致しているかを横断して確かめるのは、クライアントが接続した DC によって認証の成否が分かれる事態を防ぐためです。

<a id="ch58-mapping-policy-variants" name="ch58-mapping-policy-variants"></a>

### 3.2 追加の対応付けの経路と例外のポリシー

前提：[2.2 候補アカウントの発見と強い結び付け](#ch58-candidate-binding)、[2.4 altSecurityIdentities による明示的な対応付け](#ch58-explicit-mapping)

SID 拡張と KB5014754 の6種類の明示マッピングのほかにも、MS-PKCA は証明書や鍵をアカウントへ結び付ける経路を定めています。[Windows Hello for Business](../GLOSSARY.md#term-whfb) などの Key Trust、SAN の URL に入れた SID、`altSecurityIdentities` の Issuer/SID、さらに発行者とポリシー OID を指定して名前による対応付けを強く扱う例外ポリシーがあり、いずれも使える OS と更新に条件があります。

<a id="ch58-mapping-policy-variants-d6c4ba7" name="ch58-mapping-policy-variants-d6c4ba7"></a>

#### 3.2.1 Key Trust、SAN の URL、Issuer/SID

MS-PKCA の Key Trust（Windows Hello for Business などで、アカウントに登録した公開鍵で認証する方式）では、KDC はアカウントに信頼された公開鍵を探し、AD DS では `msDS-KeyCredentialLink` に同じ鍵があることを確認します。名前で取得したアカウントと鍵で取得したアカウントが違えば、仕様上は KDC が KDC_ERR_CLIENT_NAME_MISMATCH を返すものとされています（SHOULD）。これは altSecurityIdentities の証明書対応付けとは異なる信頼モデルです[[9]](#ch58-ref-9)。

この Key Trust 経路には、証明書チェーン検証のエラーを無視する分岐があります。この経路は、アカウントに登録済みの鍵との一致を信頼の根拠にするからです。したがって、この経路では、ユーザー側の CA チェーンの信頼は必須ではありません。ただし、この例外が当てはまるのは Key Trust の経路だけで、任意のクライアント証明書や、ほかの強い対応付けの経路でチェーンの確認を省いてよいわけではありません。鍵を登録する権限と、登録した人の本人性は、別の基盤で保証する必要があります。

ここで例外になるのは、KDC が利用者の登録鍵を信頼する側の判断です。KDC 証明書の検証は別に必要で、利用者側が接続先の KDC を信頼する判断まで省略されるわけではありません。Windows Hello for Business のキー信頼（key trust）の展開でも、DC の証明書はクライアントが正当な DC を識別するために必要とされています[[16]](#ch58-ref-16)。 Key Trust での認証の流れを[図58-17](#figure-58-certificate-account-mapping-13)に示します。

<a id="figure-58-certificate-account-mapping-13" name="figure-58-certificate-account-mapping-13"></a>

![図58-17 Key Trust が信頼の根拠にするもの](../images/58-certificate-account-mapping-13.png)

**図58-17**　Key Trust が信頼の根拠にするもの

[図58-17](#figure-58-certificate-account-mapping-13)の経路では、Key Trust でクライアントがアカウントに登録済みの鍵で署名した要求を送り（1）、DC の証明書を受け取って別途検証します（2）。KDC 側は名前（3）と鍵（4）の両方からアカウントを検索し、2つの結果が別のアカウントを指していれば、仕様上は KDC が KDC_ERR_CLIENT_NAME_MISMATCH を返すものとされています（SHOULD）。ユーザー側の CA チェーンの信頼が必須にならないのは、この Key Trust の経路だけです。

SAN の URL 型にも、`tag:microsoft.com,2022-09-14:sid:<string-sid>` という文字列で SID を表す確認経路があります。これは拡張 OID `1.3.6.1.4.1.311.25.2` と同じ ASN.1 拡張ではなく、別の SAN 表現です。KDC は、SID 拡張による強い対応付けが得られなかった場合に、この文字列を確かめます。弱い対応付けで見つかった候補アカウントの SID と一致すれば、強い対応付けとして扱います。この分岐は Windows Server 2019 以降で使えます[[7]](#ch58-ref-7)[[10]](#ch58-ref-10)。

MS-PKCA は、altSecurityIdentities の Issuer と SID による明示形式も定めます。形は、`X509:<I>`、発行者名、`<SID>`、SID をこの順につないだ文字列です。この形は、Windows Server 2022 と 2025 で KB5060525 または KB5060841 を入れた後に使えます[[3]](#ch58-ref-3)[[4]](#ch58-ref-4)[[10]](#ch58-ref-10)。

これらの追加経路には、対応する OS と更新の条件があります。すべての OS 世代や未更新の DC で利用できるわけではありません。また、Issuer/SID や SAN URI を使えるかどうかは、CA の発行認可、各 DC の解析、既存の認証経路にも左右されます。SID 文字列を証明書や altSecurityIdentities に含めても、発行者が対象 SID を正しく保証したことにはなりません。したがって、追加経路を使う前に、対象の OS と更新、CA の発行認可、既存の認証経路を環境ごとに確かめる必要があります。

<a id="ch58-mapping-policy-variants-93ea1f4" name="ch58-mapping-policy-variants-93ea1f4"></a>

#### 3.2.2 例外のポリシーと名前ベースの強い対応付け

MS-PKCA は、Issuer・ポリシー OID・MappingType の3つ組を構成した場合に、特定発行者と特定ポリシー OID を持つ証明書について、対応付けを強く扱う条件を記載します。MappingType には、IssuerSubject と、`UPNSuffix=<domainname>`（`@<domainname>` で終わる UPN に限る）の2種類があります。この3つ組のポリシーは、Windows Server 2019 以降で使えます[[3]](#ch58-ref-3)[[10]](#ch58-ref-10)。

この例外では、管理者が発行者、発行保証のポリシー OID、対象の名前形式と範囲を組にして指定し、その組に合う証明書だけを強く扱います。一般的な UPN の対応付けが無条件に強くなるわけではありません。発行者が本人確認を行い、その保証をポリシー OID で明確に示せる用途に向けたポリシーであり、任意の社内 CA の証明書や、メールアドレスによる対応付けの問題をまとめて回避する仕組みではありません。

KB5014754 は、名前ベースの強い対応付けを必要とする環境で起きる既知問題を記載します。この対応付けは、Computer Configuration > Administrative Templates > System > KDC にある「Allow name-based strong mappings for certificates」で定義します。一方、System > [Group Policy](../GLOSSARY.md#term-group-policy) > Configure registry policy processing には「Process even if the Group Policy objects have not changed」があります。DC でこの設定を有効にしていると、名前ベースの強い対応付けに間欠的に干渉することがあります。したがって特殊なポリシーを使用する環境では、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）の実効設定と既知問題も調査対象になります[[1]](#ch58-ref-1)。

この干渉への回避策として、KB は DC で「Process even if the Group Policy objects have not changed」を無効にすることを挙げます。ただし、それは名前ベースの対応付けが必要な場合に限ります。そのポリシーを使わない DC にまで一律に適用することは推奨されません。OS と更新、実効 GPO、変更の影響を確認し、承認された計画で扱う必要があります。

<a id="ch58-ml-dsa-scope" name="ch58-ml-dsa-scope"></a>

### 3.3 ML-DSA との関係と環境ごとに確かめる範囲

前提：[2.1 証明書の検証とアカウントの対応付け](#ch58-trust-and-mapping)、[2.7 強い対応付けへの移行と再発行の検証](#ch58-mapping-migration)

AD CS で ML-DSA の発行・署名を利用するには、サーバー側に 2026年5月のセキュリティ更新（KB5087539）以降を適用した Windows Server 2025 が必要です。クライアント側には、2025年10月の非セキュリティ更新（KB5067036）以降を適用した Windows 11 24H2 または 25H2 が必要です[[14]](#ch58-ref-14)。しかし新署名アルゴリズムは証明書のアカウント対応付けとは独立した能力です。公開鍵が ML-DSA なら UPN だけの弱いマッピングを許可してよい、という規則はありません[[14]](#ch58-ref-14)。

ML-DSA の User/Computer や TLS テンプレートを作れても、あらゆる PKINIT、Schannel、第三者 TLS、スマートカード、NDES の認証経路で利用できることまでは保証されません。ML-DSA は署名専用であり、既存 CA の in-place 移行や NDES による ML-DSA 登録は現行のサポート対象ではありません。Phase 2 の ML-KEM や Composite も計画中であり、現在利用できる機能とは異なります[[14]](#ch58-ref-14)[[15]](#ch58-ref-15)。

本章で見た仕組みは、ML-DSA に限らず、適用できる OS と更新が決まっています。KB の 2025年の強制の日程、SID 拡張、従来の3つの強い明示形式も同じです。KDC と Schannel では要求を処理する経路が異なり、追加の対応方式にも OS と更新の条件があります。公開仕様に方式が定義されていることと、個々の環境で相互運用できることは同じではありません。

そのため、次の範囲は、製品と環境ごとの検証が必要なものとして残ります。第三者 CA の SID 構築、管理製品の RA（登録機関。CA に代わって申請者を確かめ、申請を取り次ぐ役割）の処理、Issuer/SID 追加経路の個々の更新済み実装、特殊な GPO、ML-DSA による各認証者の相互運用です。

<a id="ch58-settings-limits" name="ch58-settings-limits"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.3 SID 拡張による結び付け](#ch58-certificate-sid)、[2.4 altSecurityIdentities による明示的な対応付け](#ch58-explicit-mapping)、[2.5 Schannel と TLS の経路](#ch58-schannel-path)

証明書と AD アカウントの強い対応付けに関わる KDC および Schannel のレジストリ値、ポリシー設定、テンプレートフラグ、識別子、およびイベント ID を次の表にまとめます。

| 項目・設定 | キー・場所と既定値・上限・適用条件 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| `StrongCertificateBindingEnforcement` | `HKLM\SYSTEM\CurrentControlSet\Services\Kdc`（`REG_DWORD`、再起動不要）。`2` は Full Enforcement（2025年2月11日更新以降の未設定時の実効既定）。`1` は互換モード（2025年9月9日以降の更新ではサポート対象外）。`0` は Disabled（2023年4月11日更新以降は無視）[[1]](#ch58-ref-1) | [2.1.1 有効な証明書と正しいアカウント](#ch58-trust-and-mapping-4265c9b)、[3.1 KB5014754 による強制の日程と2026年の前提](#ch58-enforcement-timeline) | [3.1.1 DC ごとの KDC の設定値と OS ビルドの表示](#ch58-observe-enforcement-timeline)、[4.5 KDC と Schannel の証明書マッピング設定と強制動作を確認する](#ch58-observe-kdc-strong-cert-binding) |
| `UseSubjectAltName` | `HKLM\SYSTEM\CurrentControlSet\Services\Kdc`（`REG_DWORD`、再起動不要）。未設定または `0x1` のとき KDC は SID 拡張の検出・検証を使用し、`0x0` のとき SID 拡張を使用しない[[1]](#ch58-ref-1)。Learn は、この値を SAN の UPN による暗黙の対応付けを使うかの設定として説明し、`0` では明示的な対応付けか Key Trust が必須になる[[24]](#ch58-ref-24)[[25]](#ch58-ref-25) | [2.3.3 KDC による SID の確認](#ch58-certificate-sid-8f7fddc) | [4.5 KDC と Schannel の証明書マッピング設定と強制動作を確認する](#ch58-observe-kdc-strong-cert-binding) |
| `AllowNtAuthPolicyBypass`（廃止済み） | `HKLM\SYSTEM\CurrentControlSet\Services\Kdc`（`REG_DWORD`）。CVE-2025-26647（KB5057784）で 2025年4月に監査（`1`、イベント `45`）、7月に強制既定（`2`、拒否時イベント `21`）へ移行し、2025年10月以降の更新ではレジストリ値自体のサポートを廃止[[23]](#ch58-ref-23) | [3.1 KB5014754 による強制の日程と2026年の前提](#ch58-enforcement-timeline) | — |
| `CertificateMappingMethods` | `HKLM\SYSTEM\CurrentControlSet\Control\SecurityProviders\Schannel`（`REG_DWORD`、再起動不要）。現在の既定は `0x18`（`0x0008` S4U2Self＋`0x0010` S4U2Self explicit）。弱い `0x0001`（Subject/Issuer）・`0x0002`（Issuer）・`0x0004`（UPN）を含む旧既定は `0x1F`[[1]](#ch58-ref-1) | [2.5.1 Schannel の既定値と S4U の経路](#ch58-schannel-path-5e0b919) | [4.5 KDC と Schannel の証明書マッピング設定と強制動作を確認する](#ch58-observe-kdc-strong-cert-binding) |
| `KDC support for PKInit Freshness Extension` | ドメイン機能レベル 2016 以降の KDC グループポリシー。未構成／無効、`Supported`（対応クライアントに Fresh Public Key Identity SID を追加）、`Required`（非対応クライアントの公開鍵事前認証を拒否）[[19]](#ch58-ref-19)[[20]](#ch58-ref-20) | [2.1.3 PKINIT の暗号方式と Freshness](#ch58-pkinit-freshness) | — |
| `Allow name-based strong mappings for certificates` | Windows Server 2019 以降の KDC グループポリシー。特定の発行者・ポリシー OID・MappingType（`IssuerSubject` または `UPNSuffix=<domain>`）の3つ組に限って名前ベース対応付けを強く扱う。DC で `Process even if the Group Policy objects have not changed` が有効だと間欠干渉の既知問題あり[[1]](#ch58-ref-1)[[3]](#ch58-ref-3)[[10]](#ch58-ref-10) | [3.2.2 例外のポリシーと名前ベースの強い対応付け](#ch58-mapping-policy-variants-93ea1f4) | — |
| `CT_FLAG_NO_SECURITY_EXTENSION` | 証明書テンプレートの `msPKI-Enrollment-Flag` ビット `0x00080000`（10進 `524288`）。設定すると Enterprise CA による SID 拡張の自動追加を抑止する[[1]](#ch58-ref-1)[[6]](#ch58-ref-6) | [2.3.2 CA が SID 拡張を加える条件と例外](#ch58-certificate-sid-86deb36) | [4.2.4 テンプレートの msPKI-Enrollment-Flag（0x80000 の有無）](#ch58-screen-verify-51-04-a-section) |
| SID 拡張および追加対応付けの識別子・構文 | NTDS CA Security Extension OID：`1.3.6.1.4.1.311.25.2`（内部 SID 識別 OID：`1.3.6.1.4.1.311.25.2.1`、critical=`FALSE`）[[5]](#ch58-ref-5)。SAN URI 形式：`tag:microsoft.com,2022-09-14:sid:<SID>`（Windows Server 2019 以降）[[7]](#ch58-ref-7)[[10]](#ch58-ref-10)。`altSecurityIdentities` の `X509:<I>...<SID>...` 形式：Windows Server 2022/2025＋KB5060525または KB5060841 以降[[4]](#ch58-ref-4)[[10]](#ch58-ref-10) | [2.3.1 SID 拡張の構造と意味](#ch58-certificate-sid-2a2b82c)、[3.2.1 Key Trust、SAN の URL、Issuer/SID](#ch58-mapping-policy-variants-d6c4ba7) | [4.2.2 SAN の UPN と SID 拡張](#ch58-screen-verify-51-03-b-section)、[4.3.4 証明書の Issuer と SerialNumber の表示と登録値の比較](#ch58-screen-verify-51-06-a-section) |
| KDC の対応付け監査・拒否イベント | DC の System ログ、プロバイダー `Microsoft-Windows-Kerberos-Key-Distribution-Center`（KB 表記 `Kdcsvc`）。サポート対象の DC（Windows Server 2008 SP2／2008 R2 SP1 を除く）では、`39` が強い対応付けなし（互換時は警告、強制時はエラー）、`40` が互換モードでの事前発行拒否、`41` が証明書 SID と候補ユーザー SID の不一致エラー[[1]](#ch58-ref-1) | [2.2.1 候補アカウントを探す順序と返る応答](#ch58-candidate-binding-cbd4141) | [4.7.1 KDC のイベント39、40、41](#ch58-mapping-diagnostics-0739751)、[4.7.2 読み取りだけで進める診断の手順](#ch58-mapping-diagnostics-e8b178b) |

<a id="ch58-hands-on" name="ch58-hands-on"></a>

## 4. 実機で確かめる：証明書マッピングの動作と設定による違い

<a id="ch58-ho-tools" name="ch58-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章の実機確認では、管理コンソールとして `dsa.msc`（Active Directory ユーザーとコンピューター、Advanced Features 有効）を使います。コマンドは `certutil` と PowerShell です。PowerShell では、`ActiveDirectory` モジュールの `Get-ADUser`・`Set-ADUser`・`New-ADUser`・`Remove-ADUser`・`Get-ADObject`・`Set-ADObject`、`PKI` モジュールの `Get-Certificate`・`Get-PfxCertificate`、`Get-WinEvent`、`Invoke-Command` を使います。`altSecurityIdentities` の更新や試験用[組織単位](../GLOSSARY.md#term-ou)（OU）・ユーザーの作成・削除には `Domain Admins` または委任された書き込み権、証明書テンプレート属性の変更には `Enterprise Admins` またはテンプレートの書き込み権が必要です。既存の試験用一般ドメインユーザーとして `user01`・`sales01` を例にします。

本章の第4部で作成・変更・削除する試験用オブジェクトは次のとおりです。共通の試験用 OU（`OU=Tests,DC=ad,DC=example,DC=com`）は確認の最初に作成し、第4部のすべての確認を終えた後にまとめて削除します。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節・戻し方 |
| --- | --- | --- | --- |
| `Tests`（`OU=Tests,DC=ad,DC=example,DC=com`） | OU | 4.1 で作成し、4.4・4.5・4.6.1 で使用 | 第4部完了後に 4.1 の片付け手順で削除 |
| `User-NoSecurityExtension` | 複製テンプレート（構成 [NC](../GLOSSARY.md#term-nc)） | 4.2.4・4.2.5・4.5 で `msPKI-Enrollment-Flag` を変更・比較（4.5 では `ENROLLEE_SUPPLIES_SUBJECT` も設定） | 4.2.5 と 4.5 の末尾でフラグを元に戻し、CA 公開一覧から除外 |
| 一時証明書ファイル（`authentication.cer`・`user-with-sid.cer`・`user-without-sid.cer`） | 公開証明書ファイル（`.cer`） | 4.2.1・4.2.5 で書き出し、4.2.2・4.3.4・4.7.2 で確認 | `user-with-sid.cer`・`user-without-sid.cer` は 4.3.4 末尾、`authentication.cer` は 4.7.2 確認後に削除 |
| `sales01` の `altSecurityIdentities` 試験値 | 既存ユーザーの属性値 | 4.3.2 で ADUC から追加し、4.3.3・4.3.4 で確認 | 4.3.4 末尾で `-Remove` により削除 |
| `certmap-enf01` と SID 拡張なし試験証明書（証明書 A・B） | 試験用ユーザー（`OU=Tests` 配下）およびユーザー証明書2枚 | 4.5 で作成・発行し、PKINIT 強制動作比較で使用 | 4.5 末尾で証明書を失効・削除し、ユーザーを削除 |
| `maptest01` | ユーザー（`OU=Tests` 配下） | 4.4 で作成し `altSecurityIdentities` の追加・削除を確認 | 4.4 末尾（`finally`）で削除 |
| `sales02` | ユーザー（`OU=Tests` 配下） | 4.6.1 で作成・削除・再作成して SID 変化を確認 | 4.6.1 末尾で削除 |

```powershell
# 第4部の開始前に共通の試験用 OU を作成する（試験用の環境・Domain Admins 権限）
if (-not (Get-ADOrganizationalUnit -Filter "Name -eq 'Tests'" -SearchBase 'DC=ad,DC=example,DC=com' -SearchScope OneLevel -ErrorAction SilentlyContinue)) {
    New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false
}
```

```powershell
# 第4部の確認をすべて終えたら、試験用 OU を中身ごと削除する
Remove-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -Recursive -Confirm:$false
```

複数の機能にまたがる症状の切り分けは、[第70章 3.8節](70-troubleshooting-diagnostics.md#ch70-certificate-triage)の手順に従います。

変更の影響と戻し方は、操作によって異なります。次の表に、本章の確認で扱う状態変更操作をまとめます。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 複製テンプレートの `msPKI-Enrollment-Flag`（`0x00080000`）変更 | `CT_FLAG_NO_SECURITY_EXTENSION` を立てたテンプレートから発行する証明書には CA が SID 拡張を付けなくなります。構成名前付けコンテキスト（NC）の変更としてフォレスト全体へ複製されます。 | 既定の `User` テンプレートは変更せず、試験用に複製した試験テンプレートだけを対象にします。戻すときは `$t.'msPKI-Enrollment-Flag' -band (-bnot 0x80000)` で書き戻すか `certutil -dstemplate <テンプレート名> msPKI-Enrollment-Flag -0x00080000` を実行し、不要な試験テンプレートは公開一覧から外します。 |
| `altSecurityIdentities` 属性への値の追加・削除・置換 | 対象アカウントへ明示マッピングが登録・解除され、他 DC へ複製されます。`-Replace` を使うと別用途の既存値がすべて消えます。 | 変更前に `Get-ADUser -Properties altSecurityIdentities` で現在の全値を控え、追加には `-Add`、個別削除には `-Remove` を使います。確認後は追加した試験値だけを `-Remove` で外し、残る値を再確認します。 |
| 試験用 OU・ユーザーの作成と削除（同じ名前での再作成の比較） | AD DS 上にオブジェクトが作成・削除され、複製されます。削除したアカウントを同名で再作成しても元の `objectSid` には戻りません。 | 検証専用の OU（例：`OU=Tests`）配下に限定して作成し、確認後は対象 DN を確かめてから試験用ユーザー・OU を削除します。 |
| `StrongCertificateBindingEnforcement` の一時変更（[4.5節](#ch58-observe-kdc-strong-cert-binding)） | `1` を設定して 2025年9月以降の更新済み DC で互換モードが廃止されていることを確認します（再起動不要）。 | 変更前の値を保存し、確認直後に元の値へ戻します（未設定だった場合は `Remove-ItemProperty` で削除して既定の Full Enforcement へ戻します）。 |
| Schannel の `CertificateMappingMethods` 一時変更（[4.5節](#ch58-observe-kdc-strong-cert-binding)） | `0x1F` にすると弱い名前マッピング（Subject/Issuer・Issuer・UPN）が一時的に許可されます（再起動不要）。 | 変更前の値を保存し、確認直後に元の値へ戻します（未設定だった場合は `Remove-ItemProperty` で削除して既定 `0x18` に戻します）。 |

<a id="ch58-observe-certificate-sid" name="ch58-observe-certificate-sid"></a>

### 4.2 証明書の SID 拡張とアカウントの SID を確認する

オンラインテンプレートから発行された公開証明書の SID 拡張の値（[2.3.1節](#ch58-certificate-sid-2a2b82c)）と対応する AD アカウントの `objectSid` を照合し、さらにテンプレートの `msPKI-Enrollment-Flag`（`0x00080000`）のオン／オフで SID 拡張の有無と KDC の受け入れ結果がどう変わるか（[2.3.2節](#ch58-certificate-sid-86deb36)、[3.4節](#ch58-settings-limits)）を確かめます。4.2.4〜4.2.5 では試験用の複製テンプレートの属性を変更します。

<a id="ch58-screen-verify-51-03-a-section" name="ch58-screen-verify-51-03-a-section"></a>

#### 4.2.1 証明書の Issuer と Subject（certutil -dump の先頭）

ドメインの一般ユーザーでサインインして `User` テンプレートの証明書を取得し、公開部分だけを書き出した `.cer` ファイルを `certutil -dump` で確認してください。

```powershell
$cert = Get-Certificate -Template User -CertStoreLocation Cert:\CurrentUser\My
Export-Certificate -Cert $cert.Certificate -FilePath .\authentication.cer | Out-Null
certutil -dump .\authentication.cer
```

<a id="ch58-screen-verify-51-03-a" name="ch58-screen-verify-51-03-a"></a>

![画面58-4a 証明書の Issuer と Subject（certutil -dump の先頭）](../images/captures/VERIFY-58-03-a.png)

**画面58-4a**　証明書の Issuer と Subject（certutil -dump の先頭）

[画面58-4a](#ch58-screen-verify-51-03-a)は `certutil -dump` 出力の先頭部分で、`Issuer` にはエンタープライズ CA の識別名、`Subject` には申請したドメインユーザーの識別名が表示されています。`User` テンプレートはサブジェクトを申請者に指定させないオンラインテンプレートであるため、この `Subject` は CA が AD DS のユーザー属性から構築した値です（[2.3.2節](#ch58-certificate-sid-86deb36)）。

<a id="ch58-screen-verify-51-03-b-section" name="ch58-screen-verify-51-03-b-section"></a>

#### 4.2.2 SAN の UPN と SID 拡張

同じ `certutil -dump .\authentication.cer` の出力から、証明書拡張（`Certificate Extensions`）の箇所を確認してください。

```powershell
certutil -dump .\authentication.cer | Select-String -Pattern '2.5.29.17|1.3.6.1.4.1.311.25.2' -Context 0,12
```

<a id="ch58-screen-verify-51-03-b" name="ch58-screen-verify-51-03-b"></a>

![画面58-4b SAN の UPN と SID 拡張](../images/captures/VERIFY-58-03-b.png)

**画面58-4b**　SAN の UPN と SID 拡張

[画面58-4b](#ch58-screen-verify-51-03-b)は拡張の部分です。`Subject Alternative Name` の `Principal Name` には対象ユーザーの UPN が入り、その次の `1.3.6.1.4.1.311.25.2: Flags = 0` が SID 拡張です。`Flags = 0` は、この拡張が non-critical（`FALSE`）であることを示します[[5]](#ch58-ref-5)。さらに下の ASN.1 解析結果では、`SEQUENCE` の中に内部 OID `1.3.6.1.4.1.311.25.2.1` と `OCTET_STRING` が並び、`OCTET_STRING` の中身に文字列形式の SID が格納されています[[5]](#ch58-ref-5)[[6]](#ch58-ref-6)。UPN（候補探索の手掛かり）と SID（強い結び付けの根拠）が同じ証明書にそろうことで、KDC は UPN で候補アカウントを見つけ、SID の一致で本人性を確定できます（[2.2.1節](#ch58-candidate-binding-cbd4141)、[2.3.3節](#ch58-certificate-sid-8f7fddc)）。

<a id="ch58-screen-verify-51-03-c-section" name="ch58-screen-verify-51-03-c-section"></a>

#### 4.2.3 同じユーザーの SID（Get-ADUser）

証明書の SID 拡張（[2.3.1節](#ch58-certificate-sid-2a2b82c)）と照合するため、対象ユーザーの `SID`（`objectSid`）を DC から読み取ります。

```powershell
Get-ADUser -Identity 'user01' -Server 'dc01.ad.example.com' | Select-Object SamAccountName, SID
```

<a id="ch58-screen-verify-51-03-c" name="ch58-screen-verify-51-03-c"></a>

![画面58-4c 同じユーザーの SID（Get-ADUser）](../images/captures/VERIFY-58-03-c.png)

**画面58-4c**　同じユーザーの SID（Get-ADUser）

[画面58-4c](#ch58-screen-verify-51-03-c)では、対象ユーザーの `SID` の末尾（[相対識別子](../GLOSSARY.md#term-rid)（RID））が `-1115` と表示されます。証明書の SID 拡張には同じ SID が入ります（[画面58-4b](#ch58-screen-verify-51-03-b)の `1.3.6.1.4.1.311.25.2` の欄。値は塗りつぶしてあります）。CA は発行時に申請者の `objectSid` を AD DS から取得して証明書に入れます[[6]](#ch58-ref-6)。

<a id="ch58-screen-verify-51-04-a-section" name="ch58-screen-verify-51-04-a-section"></a>

#### 4.2.4 テンプレートの msPKI-Enrollment-Flag（0x80000 の有無）

`User` を複製した試験用テンプレート（`User-NoSecurityExtension`）の `msPKI-Enrollment-Flag` に対して現在の値と `0x80000`（`CT_FLAG_NO_SECURITY_EXTENSION`）のビット論理和（`-bor`）を書き込み、元の `User` テンプレートと値を比較してください。構成 NC 上のテンプレート属性を変更するため、`Enterprise Admins` などの権限で試験用複製テンプレートだけを対象とし、確認後は[4.2.5節](#ch58-screen-verify-51-04-b-section)末尾のコマンド（または KB5014754 が示す `certutil -dstemplate User-NoSecurityExtension msPKI-Enrollment-Flag -0x00080000`[[1]](#ch58-ref-1)）で元に戻してください。

```powershell
$base = 'CN=Certificate Templates,CN=Public Key Services,CN=Services,' + (Get-ADRootDSE).configurationNamingContext
$t = Get-ADObject ('CN=User-NoSecurityExtension,' + $base) -Properties msPKI-Enrollment-Flag
Set-ADObject $t -Replace @{ 'msPKI-Enrollment-Flag' = $t.'msPKI-Enrollment-Flag' -bor 0x80000 }
Get-ADObject -SearchBase $base -LDAPFilter '(|(cn=User)(cn=User-NoSecurityExtension))' -Properties msPKI-Enrollment-Flag |
    Select-Object Name, msPKI-Enrollment-Flag
```

<a id="ch58-screen-verify-51-04-a" name="ch58-screen-verify-51-04-a"></a>

![画面58-5a テンプレートの msPKI-Enrollment-Flag（0x80000 の有無）](../images/captures/VERIFY-58-04-a.png)

**画面58-5a**　テンプレートの msPKI-Enrollment-Flag（0x80000 の有無）

[画面58-5a](#ch58-screen-verify-51-04-a)では、スクリプトが現在の属性値と `0x80000` のビット論理和を計算して `Set-ADObject -Replace` で書き込んだ結果、`msPKI-Enrollment-Flag` が `User` の `41` に対し、`User-NoSecurityExtension` では `524329`（`41 + 524288`）になっています（コマンドラインからは `certutil -dstemplate <テンプレート名> msPKI-Enrollment-Flag +0x00080000` でも同じビットを設定できます[[1]](#ch58-ref-1)）。この `0x00080000` ビットが `CT_FLAG_NO_SECURITY_EXTENSION` であり、立っていると CA は発行時に SID 拡張を追加しません[[6]](#ch58-ref-6)。

<a id="ch58-screen-verify-51-04-b-section" name="ch58-screen-verify-51-04-b-section"></a>

#### 4.2.5 2枚の証明書の SID 拡張の有無

試験用ユーザー（`sales01`）が `User` テンプレートと `User-NoSecurityExtension` テンプレートで取得した2枚の証明書（`user-with-sid.cer` と `user-without-sid.cer`）を `certutil -dump` で検査し、SID 拡張（`1.3.6.1.4.1.311.25.2`）の有無を比較します。`User-NoSecurityExtension` はあらかじめ CA に複製・公開しておきます（テンプレートの公開と権限は[第57章 3.2.4節](57-certificate-services.md#ch57-screen-verify-50-04-a-section)・[4.3節](57-certificate-services.md#ch57-observe-certificate-templates)）。

```powershell
# クライアント端末（client01）上で sales01 として 2 つのテンプレートから証明書を取得し公開部分を書き出す
$cWithSid = Get-Certificate -Template User -CertStoreLocation Cert:\CurrentUser\My
Export-Certificate -Cert $cWithSid.Certificate -FilePath .\user-with-sid.cer | Out-Null
$cNoSid   = Get-Certificate -Template User-NoSecurityExtension -CertStoreLocation Cert:\CurrentUser\My
Export-Certificate -Cert $cNoSid.Certificate -FilePath .\user-without-sid.cer | Out-Null

foreach ($f in '.\user-with-sid.cer', '.\user-without-sid.cer') {
    "=== $f ==="
    certutil -dump $f | Select-String '1.3.6.1.4.1.311.25.2'
}
```

<a id="ch58-screen-verify-51-04-b" name="ch58-screen-verify-51-04-b"></a>

![画面58-5b 2枚の証明書の SID 拡張の有無](../images/captures/VERIFY-58-04-b.png)

**画面58-5b**　2枚の証明書の SID 拡張の有無

[画面58-5b](#ch58-screen-verify-51-04-b)では、`user-with-sid.cer` の下に `1.3.6.1.4.1.311.25.2: Flags = 0, Length = 41` と `1.3.6.1.4.1.311.25.2.1` が出力される一方、抑止フラグ付きテンプレートで発行した `user-without-sid.cer` の下には何も出力されません。`CT_FLAG_NO_SECURITY_EXTENSION` のオン／オフによる違いを整理すると、次のようになります。

| `CT_FLAG_NO_SECURITY_EXTENSION`（`0x00080000`） | 発行される証明書への SID 拡張 | Full Enforcement の DC での証明書ログオン | 確認できる結果・イベント |
| --- | --- | --- | --- |
| **オフ（既定：`User` テンプレート）** | CA が自動で `1.3.6.1.4.1.311.25.2`（SID 拡張）を埋め込む | 候補アカウントの `objectSid` と一致すれば**許可** | `certutil -dump` に `1.3.6.1.4.1.311.25.2.1` と SID 文字列が出る |
| **オン（抑止あり：`User-NoSecurityExtension`）** | CA は SID 拡張を入れない | 強い明示マッピングが別になければ**拒否** | `certutil -dump` に SID 拡張が出ず、DC の System ログにイベント **`39`** が記録される |

ここでの抑止設定は比較確認のためのものであり、ログオン障害の回避策として使用しないでください。確認が終わったら、次のコマンドで試験用テンプレートのフラグを戻し、`certsrv.msc` から不要な試験テンプレートを公開対象から外してください。

```powershell
# 確認後、検証用複製テンプレートの 0x80000 ビットを戻す（Enterprise Admins 権限）
$base = 'CN=Certificate Templates,CN=Public Key Services,CN=Services,' + (Get-ADRootDSE).configurationNamingContext
$t = Get-ADObject ('CN=User-NoSecurityExtension,' + $base) -Properties msPKI-Enrollment-Flag
Set-ADObject $t -Replace @{ 'msPKI-Enrollment-Flag' = ($t.'msPKI-Enrollment-Flag' -band (-bnot 0x80000)) }
```

<a id="ch58-observe-explicit-mapping" name="ch58-observe-explicit-mapping"></a>

### 4.3 明示的な対応付けの対象証明書を確認する

ADUC の Name Mappings でアカウントの `altSecurityIdentities` に証明書を対応付け（[2.4.1節](#ch58-explicit-mapping-f01b0a3)）、未登録（オフ）から強い形式（オン）へ切り替えたときの属性変化と、証明書ファイル上の `Issuer`・`SerialNumber` の表示順と登録文字列の反転規則（[2.4.2節](#ch58-explicit-mapping-9312c33)）を照合します。

> [!NOTE]
> `altSecurityIdentities` の変更はアカウントの認証根拠を書き換える操作です。`Domain Admins` などの権限を使い、試験用アカウントだけを対象に試してください。確認後は追加した値を `-Remove` で外して元へ戻せます。

<a id="ch58-screen-verify-51-05-a-section" name="ch58-screen-verify-51-05-a-section"></a>

#### 4.3.1 altSecurityIdentities が未設定の状態

ADUC と PowerShell で、対応付け追加前の `altSecurityIdentities` と `objectSid` を確認してください。

```powershell
dsa.msc
Get-ADUser sales01 -Properties altSecurityIdentities, objectSid | Select-Object SamAccountName, objectSid, altSecurityIdentities
```

<a id="ch58-screen-verify-51-05-a" name="ch58-screen-verify-51-05-a"></a>

![画面58-6a altSecurityIdentities が未設定の状態](../images/captures/VERIFY-58-05-a.png)

**画面58-6a**　altSecurityIdentities が未設定の状態

ADUC（`dsa.msc`、`View > Advanced Features` 有効）で試験用ユーザー（`sales01`）のプロパティの `Attribute Editor` タブを開くと、[画面58-6a](#ch58-screen-verify-51-05-a)のように対応付け追加前の `altSecurityIdentities` は `<not set>` です。

<a id="ch58-screen-verify-51-05-b" name="ch58-screen-verify-51-05-b"></a>

![画面58-6b 同じユーザーの objectSid](../images/captures/VERIFY-58-05-b.png)

**画面58-6b**　同じユーザーの objectSid

[画面58-6b](#ch58-screen-verify-51-05-b)には同じ属性一覧の `objectSid` 行が表示されています。SID 拡張による結び付けで KDC が照合するのは `objectSid`、明示的な対応付けで照合するのは `altSecurityIdentities` であり、同じアカウント上の別々の属性です。

<a id="ch58-screen-verify-51-05-c-section" name="ch58-screen-verify-51-05-c-section"></a>

#### 4.3.2 Name Mappings の Add Certificate（Issuer と Serial Number が既定）

[4.2.5節](#ch58-screen-verify-51-04-b-section)で書き出した `user-without-sid.cer` を作業フォルダーへ用意し、ドメインコントローラー（`dc01`）上の ADUC で対象ユーザー（`sales01`）を右クリックして `Name Mappings` を開き、`X.509 Certificates` タブの `Add` から `user-without-sid.cer` を指定してください。

```powershell
dsa.msc
```

<a id="ch58-screen-verify-51-05-c" name="ch58-screen-verify-51-05-c"></a>

![画面58-6c Name Mappings の Add Certificate（Issuer と Serial Number が既定）](../images/captures/VERIFY-58-05-c.png)

**画面58-6c**　Name Mappings の Add Certificate（Issuer と Serial Number が既定）

[画面58-6c](#ch58-screen-verify-51-05-c)の `Add Certificate` ダイアログでは、`Use Issuer for alternate security identity` と `Use Serial Number for alternate security identity` の2つが既定でチェックされています。この組み合わせが強い `X509IssuerSerialNumber` であり、2024年2月13日以降の更新で ADUC の既定になりました（[3.1節](#ch58-enforcement-timeline)の表）[[1]](#ch58-ref-1)。`Issuer/Serial` の登録文字列は発行者とシリアル番号だけから作られ、証明書の `Subject` を含みません[[4]](#ch58-ref-4)。そのため ADUC 上では別ユーザーの証明書ファイルであっても任意のアカウントへ登録できてしまう構造になっており、対象本人の証明書であることを管理者が事前に確かめる手続が不可欠です（[2.2.2節](#ch58-candidate-binding-5f4adc2)）。

<a id="ch58-screen-verify-51-05-d-section" name="ch58-screen-verify-51-05-d-section"></a>

#### 4.3.3 追加後の altSecurityIdentities

ADUC の `Attribute Editor` タブで追加後の `altSecurityIdentities` を開き、格納形式を確認してください。

```powershell
Get-ADUser sales01 -Properties altSecurityIdentities | Select-Object -ExpandProperty altSecurityIdentities
```

<a id="ch58-screen-verify-51-05-d" name="ch58-screen-verify-51-05-d"></a>

![画面58-6d 追加後の altSecurityIdentities](../images/captures/VERIFY-58-05-d.png)

**画面58-6d**　追加後の altSecurityIdentities

`altSecurityIdentities` を `Edit` で開くと、[画面58-6d](#ch58-screen-verify-51-05-d)のように `Multi-valued String Editor` に `X509:<I>DC=...,CN=...<SR>...` 形式の文字列が格納されています。複数値属性なので、新旧証明書の並行期間には複数行を並べておけます。SID 拡張のない証明書を使うときの、登録前（未設定）と強い形式の登録後の動作の違いは次のとおりです。

| `altSecurityIdentities` の状態 | SID 拡張のない証明書での認証（Full Enforcement） | 記録されるイベント・確認点 |
| --- | --- | --- |
| **未設定（`<not set>`）** | 強い対応付けの根拠がなく**拒否** | DC の System ログにイベント **`39`** |
| **弱い形式のみ登録（`Issuer/Subject` など）** | 強い対応付けとは認められず**拒否** | DC の System ログにイベント **`39`** |
| **強い形式を登録（`X509:<I>...<SR>...`）** | 証明書の発行者・シリアル番号が一致すれば**許可** | 属性に `X509:<I>...<SR>...` が保存され、他 DC へ複製される |

<a id="ch58-screen-verify-51-06-a-section" name="ch58-screen-verify-51-06-a-section"></a>

#### 4.3.4 証明書の Issuer と SerialNumber の表示と登録値の比較

対応付けた証明書の `Issuer`・`SerialNumber` と、AD アカウントの `altSecurityIdentities` に登録された文字列を並べて出力し、RDN 順とバイト順の反転規則を確かめます。

```powershell
Get-PfxCertificate -FilePath .\user-without-sid.cer | Format-List Issuer, SerialNumber
Get-ADUser sales01 -Properties altSecurityIdentities | Select-Object -ExpandProperty altSecurityIdentities
```

<a id="ch58-screen-verify-51-06-a" name="ch58-screen-verify-51-06-a"></a>

![画面58-7a 証明書の Issuer と SerialNumber の表示](../images/captures/VERIFY-58-06-a.png)

**画面58-7a**　証明書の Issuer と SerialNumber の表示

<a id="ch58-screen-verify-51-06-b" name="ch58-screen-verify-51-06-b"></a>

![画面58-7b altSecurityIdentities に登録された値](../images/captures/VERIFY-58-06-b.png)

**画面58-7b**　altSecurityIdentities に登録された値

[画面58-7a](#ch58-screen-verify-51-06-a)の証明書表示と、ADUC が生成した[画面58-7b](#ch58-screen-verify-51-06-b)の `altSecurityIdentities` 登録値を比べると、`Issuer` は RDN の並び順（`CN=..., DC=..., DC=...`）が末尾から逆順（`DC=...,DC=...,CN=...`）になり、カンマ直後の空白も除かれています。`<I>` と `<SR>` が発行者とシリアル番号の区切り記号です。さらに `SerialNumber` を2桁（1バイト）単位で区切って照合すると、登録値は表示の大文字 16進バイト列を末尾バイトから小文字で並べ直したものであり、16進数字を1文字ずつ反転したものではないことが確認できます（[2.4.2節](#ch58-explicit-mapping-9312c33)）[[1]](#ch58-ref-1)[[4]](#ch58-ref-4)。スクリプトで登録値を組み立てる際も、まず 1件を ADUC で生成した値と突き合わせて順序と形式を検証します。

確認後は、次のコマンドで `sales01` に追加した試験用の `altSecurityIdentities` 値と 4.2.5節の一時証明書ファイルを削除してください（`.\authentication.cer` は 4.7.2節の確認でも使うため残します）。既存の別値があるアカウントで試した場合は、追加前に控えた値以外だけを指定して外してください。

```powershell
# 確認後、sales01 に追加した試験用の altSecurityIdentities 値と 4.2.5 節の一時証明書ファイルを片付ける
$added = Get-ADUser sales01 -Properties altSecurityIdentities | Select-Object -ExpandProperty altSecurityIdentities
foreach ($v in $added) { Set-ADUser -Identity sales01 -Remove @{ altSecurityIdentities = $v } }
Remove-Item .\user-with-sid.cer, .\user-without-sid.cer -ErrorAction SilentlyContinue
```

<a id="ch58-observe-altsecurityidentities-add-remove" name="ch58-observe-altsecurityidentities-add-remove"></a>

### 4.4 altSecurityIdentities の複数値追加と個別削除を確認する

[4.1節](#ch58-ho-tools)で用意した試験用 OU に一時ユーザーを作成し、`Set-ADUser -Add` で `altSecurityIdentities`（[2.4.1節](#ch58-explicit-mapping-f01b0a3)）の値を 2件登録した後、`-Remove` で 1件だけを削除しても残りの値が消えずに残ることを確かめます。試験用ユーザーの作成と削除を伴うため、`Domain Admins` などの権限のもとで試験用の環境でのみ実行してください（試験ユーザーはスクリプト末尾の `finally` ブロックで自動削除されます）。なお、コード中の `'X509:<I>CN=CA1<S>CN=u1'` などは複数値属性の追加・削除動作だけを確かめるための簡略文字列であり、実際の認証に使う強い明示マッピングでは[2.2.2節](#ch58-candidate-binding-5f4adc2)・[2.4.2節](#ch58-explicit-mapping-9312c33)で示した `X509:<I>...<SR>...` などの強い形式を使用します。

```powershell
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
try {
    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    New-ADUser -Name 'maptest01' -SamAccountName 'maptest01' -Path $ou -AccountPassword $pw -Enabled $false
    Set-ADUser -Identity 'maptest01' -Add @{altSecurityIdentities = 'X509:<I>CN=CA1<S>CN=u1'}
    Set-ADUser -Identity 'maptest01' -Add @{altSecurityIdentities = 'X509:<I>CN=CA1<S>CN=u2'}
    $a  = (Get-ADUser -Identity 'maptest01' -Properties altSecurityIdentities).altSecurityIdentities
    Set-ADUser -Identity 'maptest01' -Remove @{altSecurityIdentities = 'X509:<I>CN=CA1<S>CN=u1'}
    $b  = (Get-ADUser -Identity 'maptest01' -Properties altSecurityIdentities).altSecurityIdentities
    [pscustomobject]@{
        AfterAdd    = ($a -join '; ')
        AfterRemove = ($b -join '; ')
    } | Format-List
} finally {
    Remove-ADUser -Identity 'maptest01' -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch58-screen-verify-51-12" name="ch58-screen-verify-51-12"></a>

![画面58-8 一時ユーザーへの altSecurityIdentities 2件追加と 1件削除の結果比較](../images/captures/VERIFY-58-12.png)

**画面58-8**　一時ユーザーへの altSecurityIdentities 2件追加と 1件削除の結果比較

[画面58-8](#ch58-screen-verify-51-12)では、2回の `-Add` を実行した直後の `AfterAdd` に `; ` 区切りで 2件の値（`u2` と `u1`）が両方残り、続いて `u1` だけを指定した `-Remove` 実行後の `AfterRemove` には `u2` の 1件だけが残っています。[図58-9](#figure-58-certificate-account-mapping-10)で示したとおり、証明書の更新期間に新旧2枚の強い明示マッピングを並行して置き、切替後に旧値だけを外す運用では、既存の別値を消してしまう `-Replace` ではなく `-Add` と `-Remove` を使い分けます[[17]](#ch58-ref-17)。

<a id="ch58-observe-kdc-strong-cert-binding" name="ch58-observe-kdc-strong-cert-binding"></a>
<a id="ch58-observe-kdc-usesubjectaltname-reg" name="ch58-observe-kdc-usesubjectaltname-reg"></a>

### 4.5 KDC と Schannel の証明書マッピング設定と強制動作を確認する

KDC の設定キー `HKLM:\SYSTEM\CurrentControlSet\Services\Kdc`（`StrongCertificateBindingEnforcement`・`UseSubjectAltName`）と、Schannel の設定キー `HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\Schannel`（`CertificateMappingMethods`）は別のレジストリパスに置かれており、それぞれが証明書ログオンの挙動を制御します（[2.3.3節](#ch58-certificate-sid-8f7fddc)、[2.5.1節](#ch58-schannel-path-5e0b919)、[3.1節](#ch58-enforcement-timeline)、[3.4節](#ch58-settings-limits)）。まず、ドメインコントローラー上で2つのキーを一括読み取りして現在の適用状態を確認します。

```powershell
$kdc = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\Kdc' -ErrorAction SilentlyContinue
$sch = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\Schannel' -ErrorAction SilentlyContinue
@(
    [pscustomobject]@{
        Key       = 'Services\Kdc'
        ValueName = 'StrongCertificateBindingEnforcement'
        Value     = if ($null -ne $kdc.StrongCertificateBindingEnforcement) { $kdc.StrongCertificateBindingEnforcement } else { '(unset: Full Enforcement on 2025-02+ DCs)' }
    },
    [pscustomobject]@{
        Key       = 'Services\Kdc'
        ValueName = 'UseSubjectAltName'
        Value     = if ($null -ne $kdc.UseSubjectAltName) { $kdc.UseSubjectAltName } else { '(unset: default 1)' }
    },
    [pscustomobject]@{
        Key       = 'SecurityProviders\Schannel'
        ValueName = 'CertificateMappingMethods'
        Value     = if ($null -ne $sch.CertificateMappingMethods) { '0x{0:X}' -f $sch.CertificateMappingMethods } else { '(unset: default 0x18)' }
    }
) | Format-Table -AutoSize
```

<a id="ch58-screen-verify-51-11" name="ch58-screen-verify-51-11"></a>
<a id="ch58-screen-verify-51-13" name="ch58-screen-verify-51-13"></a>

![画面58-9 KDC と Schannel の証明書マッピング設定値の一括確認](../images/captures/VERIFY-58-11.png)

**画面58-9**　KDC と Schannel の証明書マッピング設定値の一括確認

[画面58-9](#ch58-screen-verify-51-11)では、KDC 側の `Services\Kdc` キーと Schannel 側の `SecurityProviders\Schannel` キーをそれぞれの正しいサブキーから読み取っています（`CertificateMappingMethods` は `Services\Kdc` には存在しないため、必ず `SecurityProviders\Schannel` 側を参照します[[1]](#ch58-ref-1)）。3つの値はいずれもレジストリ上で未設定（`$null`）です。`StrongCertificateBindingEnforcement` が未設定の DC は、2025年2月以降の更新で Full Enforcement で動作します[[1]](#ch58-ref-1)。

それぞれの設定値を切り替えたとき（オン／オフ）の動作とイベントの違いは、次の表のとおりです。

| 設定名（レジストリキー） | 設定の状態 | 証明書ログオンの動作（SID なし／弱い証明書） | 確認できる結果・イベント |
| --- | --- | --- | --- |
| `StrongCertificateBindingEnforcement`（`Services\Kdc`） | **`0`（Disabled）** | 2023年4月以降の更新済み DC では**設定自体が無視**され、強制側の既定に従う | `0` を入れても弱い証明書は通らない |
| `StrongCertificateBindingEnforcement`（`Services\Kdc`） | **`1`（Compatibility）** | 移行期にはアカウント作成が証明書より古ければ許可、逆なら拒否する互換モードでしたが、**2025年9月以降の更新適用済み DC では互換モードが無効化され、Full Enforcement と同じ拒否動作になります** | 移行期は警告 `39`（許可）またはエラー `40`（拒否）。2025年9月以降の更新適用済み DC では Full Enforcement と同じ拒否動作となりエラー **`39`** |
| `StrongCertificateBindingEnforcement`（`Services\Kdc`） | **未設定 または `2`（Full Enforcement：現行既定）** | 強い明示マッピングも有効な SID 拡張もない証明書を**拒否**（SID 不一致も**拒否**） | 強い根拠なしはエラー **`39`**、SID 不一致はエラー **`41`** |
| `UseSubjectAltName`（`Services\Kdc`） | **未設定 または `1`（既定・オン）** | 証明書の SID 拡張（`1.3.6.1.4.1.311.25.2`）を KDC が読み取り、候補の `objectSid` と照合する | SID 拡張付き証明書が強く対応付いて**許可** |
| `UseSubjectAltName`（`Services\Kdc`） | **`0`（オフ）** | 証明書に正しい SID 拡張が入っていても KDC が使わない。SAN の UPN による暗黙の対応付けも使われず、明示的な対応付けか Key Trust が必須になる[[24]](#ch58-ref-24)[[25]](#ch58-ref-25) | 強い明示マッピングが別になければ**拒否**される |
| `CertificateMappingMethods`（`SecurityProviders\Schannel`） | **未設定 または `0x18`（既定・強い経路のみオン）** | TLS クライアント証明書で `S4U2Self`（`0x0008`）と `S4U2Self explicit`（`0x0010`）だけを使う | KDC 側の強い対応付けに従い、弱い名前マッピングの証明書は**拒否** |
| `CertificateMappingMethods`（`SecurityProviders\Schannel`） | **`0x1F`（弱い3方式も一時的にオン）** | `Subject/Issuer`・`Issuer`・`UPN` の弱い方式も試す（切り分け専用で恒久運用は不可）[[1]](#ch58-ref-1) | KDC の拒否で失敗していた TLS クライアント証明書の認証が一時的に成功することで、原因がマッピング強度にあると切り分けられる |

続いて、2025年9月以降の更新を適用した Windows Server 2025 DC（[3.1.1節](#ch58-screen-verify-51-01-section)のビルド `26100.33650`）で、実際に Kerberos PKINIT の証明書ログオンを実行し、次の 3条件で前後を比較します。

- 前提：試験用ユーザー `certmap-enf01` を作成して `altSecurityIdentities` に弱い明示マッピング（`X509:<I>...<S>CN=certmap-enf01`）だけを登録し、SID 拡張（`1.3.6.1.4.1.311.25.2`）を含まない同じテンプレートから証明書 A・B の2枚を発行する（PKINIT には `Client Authentication`［`1.3.6.1.5.5.7.3.2`］または `Smart Card Logon` の EKU が必要なため［[2.5.3節](#ch58-observe-cert-eku)］、エンタープライズ CA `ca01.ad.example.com\AD-CA01-CA` で[4.2.4節](#ch58-screen-verify-51-04-a-section)の `User-NoSecurityExtension` に `CT_FLAG_NO_SECURITY_EXTENSION`［`0x80000`］と `CT_FLAG_ENROLLEE_SUPPLIES_SUBJECT`［`0x1`］を設定し、CA へ公開して登録できる権限を前提とします）
- 条件 `[1]`：`StrongCertificateBindingEnforcement = 1`（旧・互換モード）を設定した状態で、証明書 A による PKINIT 証明書ログオンを実行する
- 条件 `[2]`：`StrongCertificateBindingEnforcement` を削除した既定状態（未設定＝Full Enforcement）で、証明書 B による PKINIT 証明書ログオンを実行する
- 条件 `[3]`：未設定のまま、`altSecurityIdentities` に証明書 B の強い明示マッピング（`X509:<I>...<SR>...`、シリアル番号をバイト単位で逆順化）を追加して PKINIT 証明書ログオンを再実行する

以下のスクリプトは、試験用テンプレートと試験用ユーザー・SID 拡張なし証明書 A・B の準備、`CredMarshalCredential` と `LogonUser` を使った PKINIT 証明書ログオン、レジストリ値の保存と切り替え、および直後の `System` ログ（`Microsoft-Windows-Kerberos-Key-Distribution-Center` イベント `39`）と `Security` ログ（イベント `4768`、`PreAuthType = 16`、`Status = 0x0`）の照合を順に実行します。

```powershell
$kdcPath = 'HKLM:\SYSTEM\CurrentControlSet\Services\Kdc'
$ouPath  = 'OU=Tests,DC=ad,DC=example,DC=com'
$user    = 'certmap-enf01'
$ca      = 'ca01.ad.example.com\AD-CA01-CA'
$issuer  = 'DC=com,DC=example,DC=ad,CN=AD-CA01-CA'

# 変更前の StrongCertificateBindingEnforcement を保存する
$origEnf = (Get-ItemProperty -Path $kdcPath -Name StrongCertificateBindingEnforcement -ErrorAction SilentlyContinue).StrongCertificateBindingEnforcement

# 準備: 4.2.5 で戻した検証用テンプレートに 0x80000（CT_FLAG_NO_SECURITY_EXTENSION）と 0x1（CT_FLAG_ENROLLEE_SUPPLIES_SUBJECT）を設定し、CA に公開する
certutil -dstemplate User-NoSecurityExtension msPKI-Enrollment-Flag +0x00080000
certutil -dstemplate User-NoSecurityExtension msPKI-Certificate-Name-Flag +0x00000001
certutil -config $ca -SetCATemplates +User-NoSecurityExtension

# 準備: 検証用ユーザー（4.5 でだけ使う新しいユーザー）を作成し、弱い明示マッピング（<I>...<S>...）だけを登録する
if (-not (Get-ADUser -Filter "SamAccountName -eq '$user'" -ErrorAction SilentlyContinue)) {
    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    New-ADUser -Name $user -SamAccountName $user -Path $ouPath -AccountPassword $pw -Enabled $true
} else {
    throw "$user は既に存在します"
}
Set-ADUser -Identity $user -Replace @{ altSecurityIdentities = "X509:<I>$issuer<S>CN=$user" }

# 準備: Client Authentication EKU を備えた SID 拡張なしテンプレート（User-NoSecurityExtension）から証明書を発行して CurrentUser\My へ登録する補助関数
#       上で 0x80000（CT_FLAG_NO_SECURITY_EXTENSION）と 0x1（CT_FLAG_ENROLLEE_SUPPLIES_SUBJECT）を設定し CA へ公開したテンプレートを使う（2.5.3節・4.2.4節）
function New-TestCert {
    $old = @(Get-ChildItem Cert:\CurrentUser\My | ForEach-Object Thumbprint)
    $dir = Join-Path $env:TEMP 'certmap-enf'
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    Remove-Item "$dir\cert.cer", "$dir\req.req" -ErrorAction SilentlyContinue
@"
[NewRequest]
Subject = "CN=$user"
KeyLength = 2048
Exportable = FALSE
MachineKeySet = FALSE
RequestType = PKCS10
KeyUsage = 0xA0
ProviderName = "Microsoft Software Key Storage Provider"
"@ | Set-Content "$dir\req.inf" -Encoding ascii
    certreq -new -f "$dir\req.inf" "$dir\req.req" | Out-Null
    certreq -submit -f -config $ca -attrib 'CertificateTemplate:User-NoSecurityExtension' "$dir\req.req" "$dir\cert.cer" | Out-Null
    certreq -accept "$dir\cert.cer" | Out-Null
    Get-ChildItem Cert:\CurrentUser\My |
        Where-Object { $_.Subject -eq "CN=$user" -and $old -notcontains $_.Thumbprint } |
        Select-Object -First 1
}

# 準備: CredMarshalCredential と LogonUser で証明書ハッシュによる PKINIT ネットワークログオンを実行する定義
Add-Type -TypeDefinition @"
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class PkinitHelper {
    [StructLayout(LayoutKind.Sequential)]
    public struct CERT_CREDENTIAL_INFO {
        public uint cbSize;
        [MarshalAs(UnmanagedType.ByValArray, SizeConst = 20)]
        public byte[] rgbHashOfCert;
    }
    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    public static extern bool CredMarshalCredential(int credType, IntPtr cred, out IntPtr marshaled);
    [DllImport("advapi32.dll", SetLastError = true)]
    public static extern void CredFree(IntPtr buffer);
    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    public static extern bool LogonUser(string user, string domain, string password, int logonType, int provider, out IntPtr token);
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern bool CloseHandle(IntPtr handle);

    public static string MarshalCertHash(byte[] hash) {
        var ci = new CERT_CREDENTIAL_INFO { cbSize = (uint)Marshal.SizeOf(typeof(CERT_CREDENTIAL_INFO)), rgbHashOfCert = hash };
        IntPtr p = Marshal.AllocHGlobal((int)ci.cbSize);
        IntPtr s = IntPtr.Zero;
        try {
            Marshal.StructureToPtr(ci, p, false);
            if (!CredMarshalCredential(1, p, out s)) throw new Win32Exception(Marshal.GetLastWin32Error());
            return Marshal.PtrToStringUni(s);
        } finally {
            if (s != IntPtr.Zero) CredFree(s);
            Marshal.FreeHGlobal(p);
        }
    }
    public static int TestLogon(byte[] hash) {
        IntPtr tok;
        if (LogonUser(MarshalCertHash(hash), null, "", 3, 0, out tok)) { CloseHandle(tok); return 0; }
        return Marshal.GetLastWin32Error();
    }
}
"@

function Invoke-PkinitTest {
    param([Security.Cryptography.X509Certificates.X509Certificate2]$Cert)
    $t0 = Get-Date
    $rc = [PkinitHelper]::TestLogon($Cert.GetCertHash())
    if ($rc -eq 0) { 'PKINIT certificate logon: SUCCEEDED' } else { 'PKINIT certificate logon: REJECTED (Win32 0x{0:X8})' -f $rc }
    Start-Sleep -Seconds 3
    Get-WinEvent -FilterHashtable @{
        LogName      = 'System'
        ProviderName = 'Microsoft-Windows-Kerberos-Key-Distribution-Center'
        Id           = 39, 40, 41
        StartTime    = $t0
    } -ErrorAction SilentlyContinue | Select-Object TimeCreated, Id, LevelDisplayName, Message
    Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4768; StartTime = $t0 } -ErrorAction SilentlyContinue |
        ForEach-Object {
            $d = @{}
            ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
            [pscustomobject]@{ User = $d.TargetUserName; PreAuthType = $d.PreAuthType; Status = $d.Status }
        }
}

# [0] 証明書 A・B を発行し、双方に SID 拡張がなく弱い明示マッピングだけが登録されていることを確認する
$certA = New-TestCert
$certB = New-TestCert
'Cert A SID ext: ' + [bool]($certA.Extensions | Where-Object { $_.Oid.Value -eq '1.3.6.1.4.1.311.25.2' })
'Cert B SID ext: ' + [bool]($certB.Extensions | Where-Object { $_.Oid.Value -eq '1.3.6.1.4.1.311.25.2' })
(Get-ADUser $user -Properties altSecurityIdentities).altSecurityIdentities

# [1] 互換モード値 1 を設定し、証明書 A で PKINIT 証明書ログオンを実行（Win32 0x0000052E・イベント 39 で拒否）
Set-ItemProperty -Path $kdcPath -Name StrongCertificateBindingEnforcement -Type DWord -Value 1
Invoke-PkinitTest -Cert $certA

# [2] 値を削除（未設定＝Full Enforcement 既定）し、証明書 B で再実行（同じく Win32 0x0000052E・イベント 39 で拒否）
Remove-ItemProperty -Path $kdcPath -Name StrongCertificateBindingEnforcement -ErrorAction SilentlyContinue
Invoke-PkinitTest -Cert $certB

# [3] 未設定のまま証明書 B の強い明示マッピング X509:<I>...<SR>... を追加して再実行（成功・イベント 4768）
$sn  = $certB.SerialNumber
$rev = (($sn -split '(..)' | Where-Object { $_ })[-1..-($sn.Length / 2)]) -join ''
Set-ADUser -Identity $user -Add @{ altSecurityIdentities = "X509:<I>$issuer<SR>$rev" }
Start-Sleep -Seconds 3
Invoke-PkinitTest -Cert $certB
```

<a id="ch58-screen-verify-58-20" name="ch58-screen-verify-58-20"></a>

![画面58-10a 弱い明示マッピングのみの拒否（値 1・未設定）と強い明示マッピング追加後の PKINIT 成功](../images/captures/VERIFY-58-20.png)

**画面58-10a**　弱い明示マッピングのみの拒否（値 1・未設定）と強い明示マッピング追加後の PKINIT 成功

<a id="ch58-screen-verify-58-20-b" name="ch58-screen-verify-58-20-b"></a>

![画面58-10b 拒否時に DC の System ログへ記録された Kerberos-Key-Distribution-Center イベント 39](../images/captures/VERIFY-58-20-b.png)

**画面58-10b**　拒否時に DC の System ログへ記録された Kerberos-Key-Distribution-Center イベント 39

[画面58-10b](#ch58-screen-verify-58-20-b)に記録された `System` ログの `Kerberos-Key-Distribution-Center` イベント `39` の主要項目は次のとおりです。

| 項目 | 値 | 読み方 |
| --- | --- | --- |
| `Level` | `Error` | 強制モードにより証明書ログオンが拒否されたことを示す（旧・互換モードの許可時は `Warning`） |
| `User` | `certmap-enf01` | 弱いマッピング候補として照合されたが、強い対応付けを欠いた対象ユーザー |
| `Certificate Issuer` | `LAB-CA01-CA`（本文の例では `AD-CA01-CA`） | 拒否された証明書を発行した証明機関の一般名 |
| `Certificate Serial Number` | `620000007CA73387797320EF0700000000007C` | 拒否された証明書のシリアル番号。`<SR>` を作る際はこの値をバイト単位で逆順にする |
| `Certificate Thumbprint` | `3CF0F2C9EA9F7D72648AB24BD94CFA18BD0E3C9E` | 証明書の SHA-1 拇印。端末上の対象証明書を特定するときに照合する |

[画面58-10a](#ch58-screen-verify-58-20)の `[1]` と `[2]`・`[3]` では、同じテンプレートから発行した SID 拡張なしの別の証明書（`[1]` は証明書 A、`[2]`・`[3]` は証明書 B）を使っています。どちらも `altSecurityIdentities` には弱い明示マッピング（`X509:<I>...<S>CN=certmap-enf01`）だけを登録した状態から開始しています。3つの条件の比較結果は次のとおりです。

| 実行条件 | `StrongCertificateBindingEnforcement` | 証明書と `altSecurityIdentities` | PKINIT 証明書ログオン結果 | DC のイベント記録 |
| --- | --- | --- | --- | --- |
| **`[1]` 値 `1`（旧・互換モード）** | `1` | 証明書 A（弱い形式 `<I>...<S>...` のみ） | **拒否**（`Win32 0x0000052E`） | `System` ログに `Kdcsvc` **Error イベント `39`** |
| **`[2]` 未設定（Full Enforcement 既定）** | 未設定（`2` 相当） | 証明書 B（弱い形式 `<I>...<S>...` のみ） | **拒否**（`Win32 0x0000052E`） | `System` ログに `Kdcsvc` **Error イベント `39`** |
| **`[3]` 強い明示マッピングを追加** | 未設定（`2` 相当） | 証明書 B（弱い形式＋強い `<I>...<SR>...` の 2件） | **成功**（`SUCCEEDED`） | `Kdcsvc` の 39/40/41 なし。`Security` ログに **イベント `4768`**（`user=certmap-enf01`、`PreAuthType=16`、`Status=0x0`） |

`[1]` では、`StrongCertificateBindingEnforcement` に互換モードの `1` を設定しても、未設定の `[2]` と同じく `Win32 0x0000052E` で拒否されます。2025年9月以降の更新を適用した DC では互換モードが廃止されているためで、[画面58-10b](#ch58-screen-verify-58-20-b)のとおり `System` ログに `Kerberos-Key-Distribution-Center` の Error イベント `39` が記録されます[[1]](#ch58-ref-1)。一方、`[3]` で未設定のまま強い明示マッピング（`X509:<I>...<SR>...`）を `Set-ADUser -Add` で 1件追加して再試行すると、PKINIT 証明書ログオンが成功します。直後の `Security` ログには、TGT 発行を示すイベント `4768`（PKINIT を示す `PreAuthType=16`、`Status=0x0`）が記録されます。

確認が終わったら、次のコマンドで `StrongCertificateBindingEnforcement` と試験用テンプレートを変更前の状態へ戻し、試験用証明書・一時フォルダー・ユーザーを片付けてください。

```powershell
# 確認後、StrongCertificateBindingEnforcement とテンプレートを変更前の状態へ戻し、検証用証明書・一時フォルダー・ユーザーを片付ける
if ($null -ne $origEnf) {
    Set-ItemProperty -Path $kdcPath -Name StrongCertificateBindingEnforcement -Type DWord -Value $origEnf
} else {
    Remove-ItemProperty -Path $kdcPath -Name StrongCertificateBindingEnforcement -ErrorAction SilentlyContinue
}
$ca = 'ca01.ad.example.com\AD-CA01-CA'
Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.Subject -eq 'CN=certmap-enf01' } | ForEach-Object {
    # 証明書を失効してストアから削除する（CA の証明書マネージャーの権限が要る）
    certutil -config $ca -revoke $_.SerialNumber 5 | Out-Null
    Remove-Item -Path $_.PSPath -DeleteKey -ErrorAction SilentlyContinue
}
Remove-Item (Join-Path $env:TEMP 'certmap-enf') -Recurse -ErrorAction SilentlyContinue
Remove-ADUser -Identity 'certmap-enf01' -Confirm:$false -ErrorAction SilentlyContinue
certutil -dstemplate User-NoSecurityExtension msPKI-Enrollment-Flag -0x00080000
certutil -dstemplate User-NoSecurityExtension msPKI-Certificate-Name-Flag -0x00000001
certutil -config $ca -SetCATemplates -User-NoSecurityExtension
```

TLS クライアント証明書の切り分けで Schannel の `CertificateMappingMethods`（再起動不要）を一時的に切り替える場合も、次のように変更前の値を保存し、確認後は必ず元の値へ戻してください（未設定だった場合のみ `Remove-ItemProperty` で削除して既定 `0x18` へ戻します）。

```powershell
# 変更前の値を保存したうえで一時的に 0x1F にし、確認後に元の状態へ戻す
$schPath = 'HKLM:\SYSTEM\CurrentControlSet\Control\SecurityProviders\Schannel'
$origMap = (Get-ItemProperty -Path $schPath -Name CertificateMappingMethods -ErrorAction SilentlyContinue).CertificateMappingMethods
Set-ItemProperty -Path $schPath -Name CertificateMappingMethods -Type DWord -Value 0x1F
# 動作確認後、保存した元の値へ戻す（未設定だった場合は削除して既定 0x18 へ戻す）
if ($null -ne $origMap) {
    Set-ItemProperty -Path $schPath -Name CertificateMappingMethods -Type DWord -Value $origMap
} else {
    Remove-ItemProperty -Path $schPath -Name CertificateMappingMethods -ErrorAction SilentlyContinue
}
```

> [!WARNING]
> `UseSubjectAltName` を `0` にすると SID 拡張が使われなくなり、SAN の UPN による暗黙の対応付けも止まって明示的な対応付けか Key Trust が必須になります。`CertificateMappingMethods` を `0x1F` にすると弱いマッピングが再開します。切り替えの確認は試験用の環境にとどめ、確認直後に元の値へ戻してください（未設定だった場合は削除して既定へ戻します）。

<a id="ch58-observe-identity-lifecycle" name="ch58-observe-identity-lifecycle"></a>

### 4.6 アカウントを作り直す前後の SID を確認する

試験用ユーザーを作成して `SID` と `whenCreated` を記録した後、一度削除して同じ `SamAccountName` と `UserPrincipalName` で再作成し、作り直したアカウント（[2.6節](#ch58-identity-lifecycle)）に別の SID が割り当てられることを確認してください。アカウントの削除は元の SID を失う不可逆操作であるため、必ず[4.1節](#ch58-ho-tools)で用意した試験用 OU 配下の試験ユーザーだけで実行し、確認後に試験ユーザーを削除してください。

<a id="ch58-screen-verify-51-07-section" name="ch58-screen-verify-51-07-section"></a>

#### 4.6.1 同じ名前で作り直す前後の SID

```powershell
$path = 'OU=Tests,DC=ad,DC=example,DC=com'
$pw   = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force

New-ADUser -Name 'sales02' -SamAccountName 'sales02' -UserPrincipalName 'sales02@ad.example.com' -Path $path -AccountPassword $pw -Enabled $true
Get-ADUser -Identity 'sales02' -Properties whenCreated | Select-Object SamAccountName, UserPrincipalName, SID, whenCreated

Remove-ADUser -Identity 'sales02' -Confirm:$false
New-ADUser -Name 'sales02' -SamAccountName 'sales02' -UserPrincipalName 'sales02@ad.example.com' -Path $path -AccountPassword $pw -Enabled $true
Get-ADUser -Identity 'sales02' -Properties whenCreated | Select-Object SamAccountName, UserPrincipalName, SID, whenCreated

# 確認後に試験ユーザーを削除する
Remove-ADUser -Identity 'sales02' -Confirm:$false
```

<a id="ch58-screen-verify-51-07" name="ch58-screen-verify-51-07"></a>

![画面58-11 同じ名前で作り直す前後の SID](../images/captures/VERIFY-58-07.png)

**画面58-11**　同じ名前で作り直す前後の SID

[画面58-11](#ch58-screen-verify-51-07)では、削除前と再作成後の出力が上下に並びます。`SamAccountName`（`sales02`）と `UserPrincipalName` は同じ文字列のままですが、`SID` 末尾の RID は削除前の `1311` から再作成後の `1312` へ変わり、`whenCreated` も `18:43:11` から `18:43:27` に変わっています。名前と UPN が同じでも再作成されたアカウントは新しい `objectSid` を持つ別オブジェクトになるため、削除前のアカウント向けに発行された証明書（SID 拡張に末尾 `1311` を持つ）を提示すると SID 不一致となり、KDC はイベント `41` を記録して認証を拒否します（[2.3.3節](#ch58-certificate-sid-8f7fddc)、[2.6節](#ch58-identity-lifecycle)）。

| 状態 | `SamAccountName` / `UPN` | `objectSid` 末尾の RID | 旧証明書（SID 末尾 `1311`）でのログオン | DC のイベント |
| --- | --- | --- | --- | --- |
| **削除前（元アカウント）** | `sales02` / `sales02@ad.example.com` | `1311` | 証明書の SID と一致し**許可** | 異常イベントなし |
| **削除して同じ名前で再作成した後** | `sales02` / `sales02@ad.example.com` | `1312` | SID 不一致（`KDC_ERR_CERTIFICATE_MISMATCH`）で**拒否** | System ログに KDC イベント **`41`** |

<a id="ch58-mapping-diagnostics" name="ch58-mapping-diagnostics"></a>

### 4.7 証明書の対応付けに失敗した理由を確認する

対応付けの失敗は、クライアント、アプリケーションサーバー、DC のどこで判断されたかによって残る記録が異なります。KB5014754 が示す DC のイベント 39・40・41（[2.2.1節](#ch58-candidate-binding-cbd4141)、[2.3.3節](#ch58-certificate-sid-8f7fddc)、[3.4節](#ch58-settings-limits)）の読み方と、設定を変えずにイベントビューアーと証明書解析で原因を絞り込む手順を確かめます。

<a id="ch58-mapping-diagnostics-0739751" name="ch58-mapping-diagnostics-0739751"></a>

#### 4.7.1 KDC のイベント39、40、41

KB5014754 は DC の System ログ、ソース Kdcsvc の主要イベントを示します。ただし、イベントビューアーのイベントの詳細や `Get-WinEvent` の `ProviderName` では、KDC のイベントのソースは `Microsoft-Windows-Kerberos-Key-Distribution-Center` と表示されます（[画面58-10b](#ch58-screen-verify-58-20-b)）。現行サポート対象の DC の診断ではイベント 39・40・41 を主要な手掛かりとし、旧 Windows Server 2008 SP2／2008 R2 SP1 の別番号（41、48、49。古い OS では 41 が「強い対応付けがない」を意味した）と混同しないでください[[1]](#ch58-ref-1)。

表は、サポート対象の DC（Windows Server 2008 SP2／2008 R2 SP1 を除く）で見る3つのイベントの意味と、読むときの注意です。

| イベント | 意味 | 解釈上の注意 |
|---|---|---|
| **39** | 強い対応付けが見つからず、使用できる SID 拡張もない | 互換時は警告、強制時はエラー。証明書自体が改ざんされたという意味ではない |
| **40** | 強い対応付けがなく、証明書が候補アカウントより古い | 互換モードでだけ記録されるエラーで、この証明書による認証は拒否されている。強制モードで強い対応付けがなければ、40 ではなく39 が記録される |
| **41** | 証明書 SID と候補ユーザー SID が一致しない | エラー。同じ名前での再作成、別対象、登録経路、移行を確認 |

イベントの本文には、対象のユーザー（User）、Certificate Subject、Certificate Issuer、Certificate Serial Number、Certificate Thumbprint が含まれます。40 にはさらに Certificate Issuance Time と Account Creation Time が、41 には User SID と Certificate SID が加わります。40 の2つの時刻を比べれば証明書がアカウントより古いこと、41 の2つの SID を比べれば別のアカウントに発行された証明書であることが分かります[[1]](#ch58-ref-1)。 調査時はサーバー名と発生時刻、実際に提示した証明書ファイルを保全したうえで、CA の Request ID や発行レコードと結び付けて確認するのが基本です。Event 39 を見て無条件に新証明書を発行しても、第三者 CA の発行経路や例外テンプレートが同じなら SID 欠落が続く可能性があります。

強い明示マッピングを登録していても、発行元 CA が `NTAuthCertificates` にない証明書は、KDC が PKINIT で拒否し、DC の System ログにイベント 21 が残ります（2025年4月8日の更新から7月の更新の前までは、拒否の代わりに監査のイベント 45 が残ります）。この拒否では 39・40・41 が手掛かりにならないため、CA が NTAuth に登録されているかを確かめます[[23]](#ch58-ref-23)。イベント 21 は NTAuth 以外の理由でも記録されるため、イベント 21 が出ていても原因が NTAuth とは限りません。

更新前後の証明書が同じ端末にあるときは、サブジェクトが同じでも実際に提示した1枚を識別します。イベントの拇印と、発行者・シリアル番号を端末や CA の記録と照合します。CA の Request ID はその CA の申請記録で使う番号であり、DC のイベントの拇印とは別です。診断には公開証明書とログがあれば足り、秘密鍵を持ち出す必要はありません。

イベントがない期間にも、低頻度のスマートカード利用や長期間オフラインの端末など、まだ認証していない主体があり得ます。無線のコンピューター認証、VPN、サービスの証明書更新も、実際に使われる周期が異なります。移行期の KB の手順は、更新を入れた後、DC に監査のイベントが1か月記録されなければ Full Enforcement を有効にする、というものです[[1]](#ch58-ref-1)。 この1か月は、あらゆる業務周期の経路を確かめ終えたという安全証明ではありません。

認証が失敗したとき、記録はクライアント、アプリケーションサーバー、DC、CA に分かれて残ります。経路ごとの記録の所在を[図58-18](#figure-58-certificate-account-mapping-16)に示します。

<a id="figure-58-certificate-account-mapping-16" name="figure-58-certificate-account-mapping-16"></a>

![図58-18 対応付けの失敗で記録が残る場所](../images/58-certificate-account-mapping-16.png)

**図58-18**　対応付けの失敗で記録が残る場所

[図58-18](#figure-58-certificate-account-mapping-16)に示すとおり、失敗の記録が残る場所は PKINIT と証明書 S4U の経路で異なります。PKINIT では、まずクライアントの Security-Kerberos Operational ログから認証に失敗した接続先 DC を特定し、その DC の System イベントと突き合わせます。このログはイベントビューアーの **Applications and Services Logs**（アプリケーションとサービスログ）→ **Microsoft** → **Windows** → **Security-Kerberos** → **Operational** で開けます。一方、TLS 証明書 S4U ではアプリケーションサーバーが要求元となるため、そのサーバー側の関連情報も不可欠です。調査では、クライアント、DC、CA のどれか 1か所に限らず、すべての記録を集めてください[[1]](#ch58-ref-1)。

<a id="ch58-mapping-diagnostics-e8b178b" name="ch58-mapping-diagnostics-e8b178b"></a>

#### 4.7.2 読み取りだけで進める診断の手順

障害の切り分けでは、設定を変更する前に公開証明書・イベントログ・AD 属性の読み取りから進めます。なお、LDAP やイベントログの出力には証明書の識別情報やアカウント名が含まれるため、集めたログの扱いには注意が必要です。読み取りだけで進める診断の順序を[図58-19](#figure-58-certificate-account-mapping-19)に示します。

<a id="figure-58-certificate-account-mapping-19" name="figure-58-certificate-account-mapping-19"></a>

![図58-19 読み取りだけで進める診断の順序](../images/58-certificate-account-mapping-19.png)

**図58-19**　読み取りだけで進める診断の順序

[図58-19](#figure-58-certificate-account-mapping-19)のとおり、診断は5つの手順を順に進めます。①で提示された証明書を特定して項目を読み取り、②で認証経路と処理した DC を特定します。③でその DC の System ログからイベント ID 39・40・41 を確認し、④で候補アカウントの objectSid と altSecurityIdentities を証明書と照合します。最後に⑤でチェーンと失効を調べます。対象 DC のイベントが 0件でも、失敗が起きなかったとは限りません。別の DC が認証要求を処理した可能性があるためです。

まず提示された公開証明書を固定し、Subject、SAN、Issuer、Serial、SKI、公開鍵、期間、用途、OID `1.3.6.1.4.1.311.25.2` を確認してください。PFX（秘密鍵を含めて証明書を書き出したファイル）は、通常は収集する必要がありません。秘密鍵を障害調査のメールに添付しないでください。次に、認証経路と実際の DC、候補アカウントの objectSid、altSecurityIdentities、更新状態を取得します[[11]](#ch58-ref-11)。

```powershell
# 調査対象の公開証明書ファイル（4.2.1節で書き出した .\authentication.cer など）を確認し、不要になったら削除する
certutil -dump .\authentication.cer
Remove-Item .\authentication.cer -ErrorAction SilentlyContinue
```

続いて、イベントビューアー（`eventvwr.msc`）で DC の **Windows Logs** → **System**（Windows ログ → システム）を開き、右ペインの **Filter Current Log...**（現在のログをフィルター）で絞り込みます。このとき重要なのは、**イベント ID に `39,40,41` を入力するだけでなく、イベントソースにも `Kerberos-Key-Distribution-Center`（KB 表記は `Kdcsvc`）を指定すること**です。ソースを指定せずにイベント ID `41` だけで絞り込むと、[画面58-12](#ch58-screen-verify-51-09)の例のようにどの Windows サーバーにも記録され得る別ソース（`Kernel-Power`）のイベント 41 が混ざって拾われます。

同じ絞り込みは、XPath の式でも書けます。`Get-WinEvent` の `-FilterXPath` は、`*[System[...]]` の形の XPath クエリを受け取ります[[27]](#ch58-ref-27)。

```text
*[System[Provider[@Name='Microsoft-Windows-Kerberos-Key-Distribution-Center'] and (EventID=39 or EventID=40 or EventID=41)]]
```

<a id="ch58-screen-verify-51-09" name="ch58-screen-verify-51-09"></a>

![画面58-12 System ログで拾われる別ソース（Kernel-Power）のイベント 41 のプロパティ](../images/captures/VERIFY-58-09.png)

**画面58-12**　System ログで拾われる別ソース（Kernel-Power）のイベント 41 のプロパティ

[画面58-12](#ch58-screen-verify-51-09)に記録されたイベントと、KDC の証明書対応付けエラー（`39`・`40`・`41`）の違いは次の表のとおりです。

| ログ名 | ソース（Provider） | イベント ID | レベル | 主な記録内容 | 読み方 |
| --- | --- | --- | --- | --- | --- |
| `System` | `Kernel-Power`（`Microsoft-Windows-Kernel-Power`） | `41` | `Critical` | `The system has rebooted without cleanly shutting down first...`（異常再起動） | [画面58-12](#ch58-screen-verify-51-09)で表示されている別ソースのイベント。証明書マッピングとは無関係 |
| `System` | `Kerberos-Key-Distribution-Center`（KB 表記 `Kdcsvc`） | `39` | `Warning`（互換） / `Error`（強制） | 強い対応付けも有効な SID 拡張も見つからない（User・Issuer・Serial・Thumbprint を記録） | Full Enforcement の DC で証明書ログオンが拒否された典型ログ |
| `System` | `Kerberos-Key-Distribution-Center` | `40` | `Error` | 強い対応付けがなく証明書発行時刻がアカウント作成時刻より古い | 互換モード時のみの事前発行拒否（2025年9月以降の更新済み DC では原則 `39`） |
| `System` | `Kerberos-Key-Distribution-Center` | `41` | `Error` | `User SID` と `Certificate SID` の不一致 | 同じ名前での再作成・別ユーザー証明書提示などの SID 不一致エラー |

イベントビューアーの一覧やイベントプロパティの **Source（ソース）** が `Kernel-Power` ではなく `Kerberos-Key-Distribution-Center` になっていることを確かめてから、上の表の読み方を当てはめてください。該当イベントが 0件であっても、別の DC が認証要求を処理した場合にはその DC 側だけに記録されるため、クライアントの `Security-Kerberos/Operational` ログやアプリケーションサーバー側のログで接続先 DC を特定してから見直します[[1]](#ch58-ref-1)[[12]](#ch58-ref-12)。

PowerShell で一括照会するときは、KB5014754 の表記ではソース名が `Kdcsvc` ですが、`Get-WinEvent` の `ProviderName` には完全名 `Microsoft-Windows-Kerberos-Key-Distribution-Center` を指定します。

```powershell
Get-WinEvent -FilterHashtable @{
    LogName      = 'System'
    ProviderName = 'Microsoft-Windows-Kerberos-Key-Distribution-Center'
    Id           = 39,40,41
    StartTime    = (Get-Date).AddDays(-7)
} -ErrorAction SilentlyContinue | Select-Object TimeCreated, Id, LevelDisplayName, Message
```

アカウント属性は AD 管理機能などで読み取り、証明書が結び付くべき対象の SID と照合します。何らかの SID が表示されるだけでは一致の条件を満たしません。既存の強い明示値がある場合には、Issuer の表現と Serial のバイト順、SKI、公開鍵ハッシュの対象を証明書解析結果と比較することで、対応付けの根拠を確かめられます。

チェーンや失効の調査で `certutil -verify -urlfetch` を使う場合には、証明書内 URL への通信とキャッシュ更新を伴い得るため、承認されたネットワークで実行してください。その成功は KDC のアカウント対応付け成功を直接証明しません。逆にマッピング値が正しくても、証明書の失効や未信頼発行者で認証が失敗します。

<a id="ch58-summary" name="ch58-summary"></a>

## まとめ

証明書による AD 認証は、証明書の信頼検証と、提示した相手を特定の AD アカウントへ強く結び付ける判断の両方がそろって成立します。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 証明書の SAN にある UPN が AD ユーザーの UPN と一致しているのに、KDC が認証を拒否することがあるのはなぜか | UPN や DNS 名は候補アカウントを探す手掛かりにすぎず、Full Enforcement の DC では SID 拡張の一致や強い `altSecurityIdentities`、Key Trust などの強い結び付けが別に必要なためです。 | [2.1 証明書の検証とアカウントの対応付け](#ch58-trust-and-mapping)、[2.2 候補アカウントの発見と強い結び付け](#ch58-candidate-binding) |
| 更新済みのエンタープライズ CA が発行した証明書でも、SID 拡張（`1.3.6.1.4.1.311.25.2`）が付かないのはどのような場合か | テンプレートで申請者がサブジェクトを指定する設定（`CT_FLAG_ENROLLEE_SUPPLIES_SUBJECT`）になっており要求内に SID 拡張が含まれていない場合、またはテンプレートの `msPKI-Enrollment-Flag` に抑止フラグ `0x00080000` が立っている場合です。 | [2.3 SID 拡張による結び付け](#ch58-certificate-sid) |
| `altSecurityIdentities` の強い形式のうち、証明書を更新したときに値の追加・入れ替えが必ず必要なのはどれか | 特定の発行者とシリアル番号を固定する `X509:<I>...<SR>...`（Issuer/Serial）方式です。鍵を再利用した更新でもシリアル番号は新しくなるため、`-Add` と `-Remove` で段階的に入れ替えます。 | [2.4 altSecurityIdentities による明示的な対応付け](#ch58-explicit-mapping) |
| TLS のクライアント証明書認証と LDAPS のサーバー証明書検証で、KB5014754 の影響はどう分かれるか | Schannel がクライアント証明書を AD アカウントへ対応付ける経路では既定 `0x18`（証明書 S4U）を通じて KDC の強い対応付けが適用されますが、クライアントが DC の LDAPS サーバー証明書の名前とチェーンを検証するだけの通信には SID 拡張は要求されません。 | [2.5 Schannel と TLS の経路](#ch58-schannel-path) |
| アカウントを削除して同じ名前と UPN で作り直すと、以前の証明書でサインインできなくなるのはなぜか | 再作成されたアカウントには新しい `objectSid` が割り当てられ、旧証明書の SID 拡張と一致しなくなるため、KDC が `KDC_ERR_CERTIFICATE_MISMATCH`（イベント `41`）で拒否するからです。移行時は複数 DC・アプリサーバーを含め実経路で検証します。 | [2.6 証明書の更新、アカウントの作り直し、移行での挙動](#ch58-identity-lifecycle)、[2.7 強い対応付けへの移行と再発行の検証](#ch58-mapping-migration) |

<a id="ch58-related" name="ch58-related"></a>

関係する章は次のとおりです。

- 証明書の発行、テンプレート、チェーン検証、失効の仕組み：[第57章](57-certificate-services.md#ch57-overview)
- Kerberos の PKINIT と S4U のプロトコル基盤：[第31章 3.6節](31-kerberos.md#ch31-delegation)、[第31章 3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims)
- 特権アクセスの保護：[第60章](60-privileged-access.md#ch60-overview)
- [Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（Windows LAPS）：[第61章](61-windows-laps.md#ch61-overview)
- AD CS や証明書マッピングの誤設定が悪用される条件と検知：[第62章 3.5節](62-security-attacks-defense-tier-model.md#ch62-replication-and-pki)
- LDAPS・PKINIT・KB5014754 失敗時の横断的な切り分け手順：[第70章 3.8節](70-troubleshooting-diagnostics.md#ch70-certificate-triage)

[第59章](59-passwordless-public-key-auth.md#ch59-overview)では、スマートカード、Windows Hello for Business、FIDO2 セキュリティキーなど公開鍵資格情報を使ったパスワードレス認証が AD の Kerberos 認可につながる仕組みを扱います。

<a id="ch58-references" name="ch58-references"></a>

## 参考資料

- [1] <a id="ch58-ref-1" name="ch58-ref-1"></a>KB5014754: Certificate-based authentication changes on Windows domain controllers。https://support.microsoft.com/en-us/servicing/os/windows-server/2022/05/kb5014754-certificate-based-authentication-changes-on-windows-domain-controllers
- [2] <a id="ch58-ref-2" name="ch58-ref-2"></a>MS-PKCA 3.1.5.2.1 Certificate Mapping。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/01c4acb8-c366-4d31-93a5-fbf2d59c8b27
- [3] <a id="ch58-ref-3" name="ch58-ref-3"></a>MS-PKCA 3.1.5.2.1.5 Mapping Strength。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/95c6f0e3-3565-41d7-80ed-2333c4c5e107
- [4] <a id="ch58-ref-4" name="ch58-ref-4"></a>MS-PKCA 3.1.5.2.1.3 Explicit Mapping。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/282ed46a-97c2-4fab-8456-a6bd67b9ba71
- [5] <a id="ch58-ref-5" name="ch58-ref-5"></a>MS-WCCE 2.2.2.7.7.4 szOID_NTDS_CA_SECURITY_EXT。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-wcce/e563cff8-1af6-4e6f-a655-7571ca482e71
- [6] <a id="ch58-ref-6" name="ch58-ref-6"></a>MS-WCCE 3.2.2.6.2.1.4.5.9 msPKI-Certificate-Name-Flag。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-wcce/a1f27ffb-7f74-4fa1-8841-7cde4ba0bcfe
- [7] <a id="ch58-ref-7" name="ch58-ref-7"></a>MS-PKCA 3.1.5.2.1.6 SID。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/e8fd2c1d-50d3-493a-9b58-5e453850c567
- [8] <a id="ch58-ref-8" name="ch58-ref-8"></a>Alt-Security-Identities attribute（属性の構造参照）。https://learn.microsoft.com/en-us/windows/win32/adschema/a-altsecurityidentities
- [9] <a id="ch58-ref-9" name="ch58-ref-9"></a>MS-PKCA 3.1.5.2.1.4 Key Trust。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/43cc84aa-4575-4452-bfd5-9758994b8f6f
- [10] <a id="ch58-ref-10" name="ch58-ref-10"></a>MS-PKCA Appendix A: Product Behavior。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/eb360f66-86ed-4231-beb9-a66814003513
- [11] <a id="ch58-ref-11" name="ch58-ref-11"></a>Inspect certificates and manage certificate store contents。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/inspect-certificates-manage-certificate-stores
- [12] <a id="ch58-ref-12" name="ch58-ref-12"></a>Creating Get-WinEvent queries with FilterHashtable。https://learn.microsoft.com/en-us/powershell/scripting/samples/creating-get-winevent-queries-with-filterhashtable
- [13] <a id="ch58-ref-13" name="ch58-ref-13"></a>Microsoft Defender for Identity: Certificates security assessment。https://learn.microsoft.com/en-us/defender-for-identity/security-posture-assessments/certificates
- [14] <a id="ch58-ref-14" name="ch58-ref-14"></a>What is ML-DSA support in AD CS?。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/ml-dsa-overview
- [15] <a id="ch58-ref-15" name="ch58-ref-15"></a>Post-Quantum Cryptography in AD CS overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/post-quantum-cryptography-overview
- [16] <a id="ch58-ref-16" name="ch58-ref-16"></a>Hybrid key trust deployment guide（key trust での DC 証明書とクライアントの信頼）。https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/deploy/hybrid-key-trust-pki
- [17] <a id="ch58-ref-17" name="ch58-ref-17"></a>Set-ADUser。https://learn.microsoft.com/en-us/powershell/module/activedirectory/set-aduser
- [18] <a id="ch58-ref-18" name="ch58-ref-18"></a>What's new in Windows Server 2025（PKINIT の暗号アジリティ）。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [19] <a id="ch58-ref-19" name="ch58-ref-19"></a>RFC 8070: PKINIT Freshness Extension。https://www.rfc-editor.org/rfc/rfc8070.html
- [20] <a id="ch58-ref-20" name="ch58-ref-20"></a>ADMX_kdc: KDC support for PKInit Freshness Extension。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-kdc
- [21] <a id="ch58-ref-21" name="ch58-ref-21"></a>MS-ADA2: msDS-OIDToGroupLink。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-ada2/d1878b77-fbda-4245-99fc-7fecdc131522
- [22] <a id="ch58-ref-22" name="ch58-ref-22"></a>Authentication Mechanism Assurance for AD DS in Windows Server 2008 R2 Step-by-Step Guide（発行ポリシーとユニバーサル グループの対応、ログオン時にアクセス トークンへ加わる所属）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-r2-and-2008/dd378897(v=ws.10)
- [23] <a id="ch58-ref-23" name="ch58-ref-23"></a>KB5057784: Protections for CVE-2025-26647 (Kerberos Authentication)（明示マッピングにおける NTAuth 検証の強制）。https://support.microsoft.com/help/5057784
- [24] <a id="ch58-ref-24" name="ch58-ref-24"></a>How to disable the Subject Alternative Name for UPN mapping（KB4043463）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/windows-security/disable-subject-alternative-name-upn-mapping
- [25] <a id="ch58-ref-25" name="ch58-ref-25"></a>What's new in Windows Server 2016（KDC support for Key Trust account mapping）。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-in-windows-server-2016
- [26] <a id="ch58-ref-26" name="ch58-ref-26"></a>Microsoft Entra certificate-based authentication technical deep dive（Username binding policy）。https://learn.microsoft.com/en-us/entra/identity/authentication/concept-certificate-based-authentication-technical-deep-dive
- [27] <a id="ch58-ref-27" name="ch58-ref-27"></a>Get-WinEvent。https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.diagnostics/get-winevent

[前の章：第57章](57-certificate-services.md)｜[目次](../README.md#章一覧)｜[次の章：第59章](59-passwordless-public-key-auth.md)
