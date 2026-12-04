# パスワードレス認証と公開鍵資格情報の仕組み

[前の章：第58章](58-certificate-account-mapping.md)｜[目次](../README.md#章一覧)｜[次の章：第60章](60-privileged-access.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。Windows Server 2016、2019、2022 および現行 Windows クライアントでの違いも扱います。[[1]](#ch59-ref-1)[[2]](#ch59-ref-2)[[3]](#ch59-ref-3)

<a id="ch59-key-points" name="ch59-key-points"></a>

**この章のキーポイント**

- 公開鍵によるパスワードレス認証では、秘密鍵が Trusted Platform Module（TPM）やスマートカードの内部に留まり、ネットワーク上へ共有秘密が出ません。認証に成功すると、[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）はパスワード認証と同じ形式のチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）と特権属性証明書（PAC）を発行します。
- オンプレミスの AD リソースへアクセスする公開鍵認証には、スマートカード／証明書ベース認証（CBA）、[Windows Hello for Business](../GLOSSARY.md#term-whfb)（WHfB）の Key Trust、WHfB の Certificate Trust、[Cloud Kerberos Trust](../GLOSSARY.md#term-cloud-kerberos-trust)の4つのモデルがあります。Cloud Kerberos Trust は、WHfB と Fast Identity Online 2（FIDO2）に共通のモデルです。
- スマートカード ログオンと WHfB では、[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）側の KDC 証明書に `KDC Authentication` の拡張キー使用法（EKU）が必要です。証明書信頼では `NTAuthCertificates` への登録、クライアントと DC 双方からの[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）到達性、[強い証明書マッピング](../GLOSSARY.md#term-strong-certificate-mapping)のすべてがそろわなければ認証が成立しません。
- WHfB の Key Trust が使う `msDS-KeyCredentialLink` 属性は、書き込み権限の管理を誤ると Shadow Credentials のなりすまし経路になります。
- パスワードレスでサインインしても、Public Key Cryptography for Initial Authentication（[PKINIT](../GLOSSARY.md#term-pkinit)）では KDC が暗号化した NT ハッシュ（NT one-way function、NTOWF）を `PAC_CREDENTIAL_INFO` で返すことで NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）や Data Protection API（DPAPI）の互換が保たれます。

**目次**

- [1. 概要：パスワードレス認証と公開鍵資格情報とは何か、初期認証置き換えのメリット](#ch59-overview)
  - [1.1 パスワードレス認証と公開鍵資格情報とは何か](#ch59-why-public-key)
  - [1.2 初期認証だけを公開鍵や部分 TGT 交換へ置き換えるメリット](#ch59-four-models)
  - [1.3 全体像](#ch59-kerberos-convergence)
- [2. 基本：パスワードレス認証を成り立たせる仕組み](#ch59-basics)
  - [2.1 RFC 4556 の PKINIT と Microsoft 拡張（MS-PKCA）の動作](#ch59-pkinit-flow)
  - [2.2 スマートカードおよび仮想スマートカード ログオンの成立条件](#ch59-smartcard-requirements)
  - [2.3 Windows Hello for Business の Key Trust と msDS-KeyCredentialLink](#ch59-whfb-key-trust)
  - [2.4 Cloud Kerberos Trust による WHfB と FIDO2 セキュリティ キーの統一](#ch59-cloud-kerberos-fido2)
  - [2.5 パスワードレス認証が NTLM と DPAPI に与える影響と SCRIL](#ch59-ntlm-dpapi-scril)
  - [2.6 状態の確認に使う値とコマンド](#ch59-observations)
- [3. 詳細：公開鍵資格情報の内部構造とプロトコル仕様](#ch59-details)
  - [3.1 KEY_CREDENTIAL バイナリ構造（MS-ADTS 2.2.20）の内部仕様](#ch59-key-credential-struct)
  - [3.2 PKINIT 鍵配送方式（DH 対 RSA）と PKINIT Freshness（RFC 8070）](#ch59-dh-rsa-freshness)
  - [3.3 Authentication Mechanism Assurance（AMA）による保証水準の制御](#ch59-ama)
  - [3.4 SCRIL と msDS-ExpirePasswordsOnSmartCardOnlyAccounts によるハッシュ更新](#ch59-scril-rotation)
  - [3.5 Windows Server のバージョン差と歴史的背景](#ch59-version-diff)
  - [3.6 設定値・既定値・上限の一覧](#ch59-settings-limits)
- [4. 実機で確かめる：クライアント状態・KDC イベント比較と障害切り分け](#ch59-hands-on)
  - [4.1 道具、権限、環境構成と注意](#ch59-ho-tools)
  - [4.2 クライアントの dsregcmd /status とスマートカード関連サービスを確認する](#ch59-observe-client-state)
  - [4.3 KDC の System ログでイベント 19 と 29 を確認する（EKU あり／なしの比較）](#ch59-observe-kdc-events)
  - [4.4 パスワードレス認証が失敗した段階を切り分ける手順](#ch59-diagnostics)
- [まとめ](#ch59-summary)
- [参考資料](#ch59-references)

<a id="ch59-overview" name="ch59-overview"></a>

## 1. 概要：パスワードレス認証と公開鍵資格情報とは何か、初期認証置き換えのメリット

<a id="ch59-why-public-key" name="ch59-why-public-key"></a>

### 1.1 パスワードレス認証と公開鍵資格情報とは何か

AD の公開鍵によるパスワードレス認証は、パスワードのような共有秘密を使わず、ハードウェアで保護した非対称鍵ペアで本人を確認します。認証に成功した後は、標準の [Kerberos](../GLOSSARY.md#term-kerberos) の TGT と PAC を使う認可につなげます[[1]](#ch59-ref-1)[[2]](#ch59-ref-2)。[Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）の発行・検証（[第57章](57-certificate-services.md#ch57-overview)）と強い証明書マッピング（[第58章](58-certificate-account-mapping.md#ch58-overview)）が前提になります。

サインイン時に利用者が入力する個人識別番号（PIN）や生体認証は、TPM 2.0・スマートカード・FIDO2 セキュリティ キーの内部にある秘密鍵を使うための確認です。ネットワーク上へは送られません[[1]](#ch59-ref-1)[[5]](#ch59-ref-5)。パスワード認証と公開鍵認証における検証対象の違いを[図59-1](#figure-59-passwordless-public-key-auth-01)に示します。

<a id="figure-59-passwordless-public-key-auth-01" name="figure-59-passwordless-public-key-auth-01"></a>

![図59-1 パスワード認証と公開鍵認証の検証対象の違い](../images/59-passwordless-public-key-auth-01.png)

**図59-1**　パスワード認証と公開鍵認証の検証対象の違い

[図59-1](#figure-59-passwordless-public-key-auth-01)のとおり、パスワード認証ではクライアントと KDC が同じ長期鍵を共有します。これに対し、公開鍵認証ではハードウェア内の秘密鍵で作った署名を KDC または [Entra ID](../GLOSSARY.md#term-entra-id) が公開鍵で検証します。AD 環境における4つの公開鍵認証モデルの違いは次のとおりです[[5]](#ch59-ref-5)[[6]](#ch59-ref-6)[[7]](#ch59-ref-7)。

| 認証モデル | 資格情報の保管先 | KDC の検証根拠 | 必要な主な基盤 | 特徴と適した用途 |
| --- | --- | --- | --- | --- |
| 1. スマートカード／仮想スマートカード／CBA | 物理カードまたは TPM 仮想スマートカード内の X.509 証明書 | AD CS の証明書チェーン、`NTAuthCertificates`、CRL、強い証明書マッピング | AD CS（エンタープライズ [CA](../GLOSSARY.md#term-ca)）、KDC 証明書、CRL 配布点 | クラウド接続を持たない完全オンプレミス環境や特権アカウントの高保証運用に適する |
| 2. WHfB On-Premises Key Trust | 端末の TPM 2.0 内 Next Generation Cryptography（NGC）鍵ペア | ユーザーオブジェクトの `msDS-KeyCredentialLink` に登録された公開鍵 | Hybrid Entra Join、[Entra Connect Sync](../GLOSSARY.md#term-entra-connect-sync) または Active Directory Federation Services（ADFS）、KDC 証明書、Windows Server 2016 以降の DC | クライアント証明書発行を省ける一方、公開鍵の同期遅延と属性権限の管理が必要 |
| 3. WHfB Certificate Trust | 端末の TPM 2.0 内 NGC コンテナー内の X.509 証明書 | AD CS の証明書チェーン、`NTAuthCertificates`、CRL、強い証明書マッピング | AD CS、証明書の自動登録／プロビジョニング基盤、KDC 証明書 | オンプレミス公開鍵基盤（PKI）を既に運用しており、証明書ベースのアプリ連携も同時に使う構成向け |
| 4. Cloud Kerberos Trust（WHfB・FIDO2 共通） | 端末 TPM 2.0（WHfB）または FIDO2 ハードウェアトークン | AD 内の `AzureADKerberos` と `krbtgt_AzureAD` の鍵で署名された部分 TGT | Microsoft Entra ID、Entra Connect Sync／Cloud Sync、書き込み可能 DC への到達性 | ユーザー証明書発行も公開鍵の書き戻しも不要で、WHfB と FIDO2 を同一基盤で扱える |

公開鍵認証では、秘密鍵をハードウェア内に留めて共有秘密の窃取を防ぎますが、権限の誤設定やレガシー認証の互換までは自動では解消しません[[1]](#ch59-ref-1)[[6]](#ch59-ref-6)[[15]](#ch59-ref-15)。

| 保証すること | 保証しないこと |
| --- | --- |
| 秘密鍵がハードウェア内部に留まり、フィッシングや通信盗聴から再利用可能な共有秘密を奪われないこと | `msDS-KeyCredentialLink` の書き込み権限や CA テンプレート権限の誤設定によるなりすましを防ぐこと |
| 認証成功後は標準の Kerberos TGT・PAC を発行し、既存のファイルサーバーやアプリの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）を改修せず認可できること | Cloud Kerberos Trust で Entra ID が発行する部分 TGT だけで、オンプレミスのリソースへアクセスできること（書き込み可能 DC で完全な TGT へ交換する必要がある） |
| 証明書の発行ポリシーオブジェクト識別子（OID）を使う Authentication Mechanism Assurance（AMA）や既知[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）によって認証強度を PAC へ反映できること | `UF_SMARTCARD_REQUIRED`（Smart card is required for interactive logon、SCRIL）設定だけでランダム化 NT ハッシュを自動更新すること（別途設定が必要） |

公開鍵認証の仕組みは、次の場面で必要になります。

- 運用：KDC イベント 19・29 や `dsregcmd /status` から、証明書・鍵登録・部分 TGT 交換のどこで止まったかを切り分ける
- セキュリティ：`Key Admins` や `msDS-KeyCredentialLink` の ACL を棚卸しして Shadow Credentials を防ぎ、SCRIL 適用後の NT ハッシュを定期更新する
- 移行：Windows Server 2025 の KDC がサポートしなくなった RSA 鍵配送方式への旧クライアント依存を確認し、ハイブリッド環境で Cloud Kerberos Trust へ統合する

<a id="ch59-four-models" name="ch59-four-models"></a>

### 1.2 初期認証だけを公開鍵や部分 TGT 交換へ置き換えるメリット

パスワードレス認証の導入では、総当たり攻撃、パスワードスプレー、フィッシング、メモリーからのハッシュ窃取が成立しない仕組みが求められます[[1]](#ch59-ref-1)[[4]](#ch59-ref-4)[[6]](#ch59-ref-6)。あわせて、既存のオンプレミス業務サーバーや ACL を改修せずに接続でき、ハイブリッド環境では端末への証明書配布や鍵書き戻しの運用負担を抑えられることも必要です。

パスワードの複雑性要件や定期変更を強化する方式では、共有秘密を人間が入力する前提が残るためフィッシングやハッシュ再利用を防げません。反対に、すべての業務アプリケーションを WebAuthn や OpenID Connect（OIDC）へ一斉に書き換える方式は、既存の Kerberos 依存サーバーが多い企業環境では現実的ではありません。

AD のパスワードレス認証では、初期認証、つまり認証サービス（AS）交換だけを置き換えます。置き換え先は、非対称鍵ベースの PKINIT（RFC 4556／`[MS-PKCA]`）か、Entra ID の部分 TGT 交換（Cloud Kerberos Trust）です。これで上の要件を満たせます[[1]](#ch59-ref-1)[[2]](#ch59-ref-2)[[6]](#ch59-ref-6)。書き込み可能 DC が完全な TGT と PAC を発行した後は、既存の業務サーバーや ACL を改修せずに標準の Kerberos 認可へそのままつながります。ハイブリッド環境では、`AzureADKerberos` による部分 TGT 交換を使うと、Key Trust の同期遅延や Certificate Trust のクライアント PKI 負担がありません。WHfB と FIDO2 の両方から、オンプレミス AD へ認証できます[[6]](#ch59-ref-6)[[14]](#ch59-ref-14)。

ただし、クラウド接続を持たない閉域網や、クライアント証明書を直接要求する Wi-Fi・VPN が残る環境では Cloud Kerberos Trust だけでは対応できません。こうした環境では、スマートカード／仮想スマートカードや WHfB Certificate Trust を使えます。これらの PKINIT では、`PAC_CREDENTIAL_INFO` によって NTLM・DPAPI の互換も保たれます[[1]](#ch59-ref-1)[[5]](#ch59-ref-5)[[7]](#ch59-ref-7)。

AD のパスワードレス認証を成り立たせるには、次の5つの課題を解く必要があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 公開鍵による初期認証と KDC の相互検証 | クライアントと KDC が公開鍵で互いを検証し、前方秘匿性のある応答鍵を合意する | PKINIT（RFC 4556／`[MS-PKCA]`）、`KerberosAuthentication` 証明書（`KDC Authentication` EKU）、Diffie-Hellman（DH）鍵合意と PKINIT Freshness（RFC 8070） |
| スマートカード／CBA の成立条件 | 証明書が有効でも認証が成立するための条件（EKU・NTAuth・CRL・マッピング）をすべて満たす | `SmartcardLogon` テンプレート、`NTAuthCertificates`、クライアント・DC 双方からの CRL 到達性、強い証明書マッピング |
| WHfB Key Trust の公開鍵登録と権限境界 | ユーザー証明書なしで公開鍵を照合しつつ、属性の不正書き換え（Shadow Credentials）を防ぐ | `msDS-KeyCredentialLink`（`KEY_CREDENTIAL` 構造体）、`Key Admins`／`Enterprise Key Admins` の権限管理 |
| ハイブリッド環境での WHfB・FIDO2 統一 | クライアント PKI や鍵書き戻し同期なしで WHfB と FIDO2 からオンプレミス AD リソースへ接続する | Cloud Kerberos Trust（`AzureADKerberos`・`krbtgt_AzureAD`）、部分 TGT の交換と[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）相当のパスワード複製ポリシー（PRP）保護 |
| パスワードレス後の NTLM・DPAPI 互換と SCRIL | パスワード未入力時のレガシー互換と、スマートカード必須化後の NT ハッシュ管理を両立する | `PAC_CREDENTIAL_INFO`、DPAPI ドメインバックアップキー、SCRIL（`0x40000`）と `msDS-ExpirePasswordsOnSmartCardOnlyAccounts` |

<a id="ch59-kerberos-convergence" name="ch59-kerberos-convergence"></a>

### 1.3 全体像

4つの公開鍵認証モデルの構成は[1.1節](#ch59-why-public-key)の表のとおりで、初期認証の検証方法はモデルごとに異なります。スマートカード／CBA と WHfB Certificate Trust は AD CS の証明書チェーンと強いマッピングを使い、WHfB Key Trust は `msDS-KeyCredentialLink` の公開鍵を照合します。Cloud Kerberos Trust は Entra ID が発行した部分 TGT を使います。いずれのモデルでも、書き込み可能 DC が完全な TGT と PAC を発行した後は、クライアントのローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）が通常のチケット付与サービス（TGS）交換と Kerberos 認可を行います[[1]](#ch59-ref-1)[[2]](#ch59-ref-2)[[8]](#ch59-ref-8)。証明書の発行ポリシー OID を使う AMA では、認証強度に応じたユニバーサルグループの SID も PAC へ組み込まれます[[8]](#ch59-ref-8)。

<a id="ch59-basics" name="ch59-basics"></a>

## 2. 基本：パスワードレス認証を成り立たせる仕組み

<a id="ch59-pkinit-flow" name="ch59-pkinit-flow"></a>

### 2.1 RFC 4556 の PKINIT と Microsoft 拡張（MS-PKCA）の動作

標準の Kerberos（RFC 4120）は共有秘密に基づく事前認証を前提にしていますが、RFC 4556 は初期認証（AS 交換）に公開鍵暗号を組み込む PKINIT を定義しています。Microsoft の Windows 実装はこの標準に AD 固有の拡張を加えた `[MS-PKCA]` 仕様に従い、証明書信頼だけでなく登録済み公開鍵を直接照合する Key Trust や、暗号化 NTOWF を返す互換拡張を処理します。[[1]](#ch59-ref-1)[[9]](#ch59-ref-9)

PKINIT の AS 交換では、クライアントと KDC の双方が互いの正当性を公開鍵で検証します（[図59-2](#figure-59-passwordless-public-key-auth-03)）。クライアントは、現在時刻や要求のハッシュを含む `AuthPack` 構造体を作成し、自身の秘密鍵で署名します。署名したデータは事前認証データ `PA-PK-AS-REQ` として `AS_REQ` に載せ、DH 鍵合意に使うクライアント側の一時公開値も合わせて送ります。[[1]](#ch59-ref-1)[[9]](#ch59-ref-9)

<a id="figure-59-passwordless-public-key-auth-03" name="figure-59-passwordless-public-key-auth-03"></a>

![図59-2 PKINIT 初期認証（AS 交換）の署名検証と鍵合意の流れ](../images/59-passwordless-public-key-auth-03.png)

**図59-2**　PKINIT 初期認証（AS 交換）の署名検証と鍵合意の流れ

[図59-2](#figure-59-passwordless-public-key-auth-03)の流れで `AS_REQ` を受け取った KDC は、まず署名がクライアントの公開鍵と一致するかを検証します。証明書信頼では証明書のチェーン、有効期限、EKU、失効状態、強い証明書マッピングを確かめます。Key Trust では、対象アカウントの `msDS-KeyCredentialLink` に同じ公開鍵が登録されているかを照合します。検証を通過すると、KDC は自身の `KerberosAuthentication` テンプレート由来の証明書で署名した `PA-PK-AS-REP`（KDC 側の DH 一時公開値を含む）を `AS_REP` に含めて返します。[[1]](#ch59-ref-1)[[9]](#ch59-ref-9)

クライアント側が KDC の応答を信頼するには、DC が持つ KDC 証明書が次の要件を満たしている必要があります。

- **EKU**：`KDC Authentication`（`1.3.6.1.5.2.3.5`）を含むこと。旧来の `Domain Controller` テンプレートから発行された証明書にはこの EKU がなく、WHfB やドメイン未参加端末からのスマートカード認証では拒否されます。
- **サブジェクト代替名（SAN）**：DC の完全修飾ドメイン名（FQDN）とドメイン [Domain Name System](../GLOSSARY.md#term-dns)（DNS）名（`KDC_ALT_NAME`／`dNSName`）を含むこと。AD CS の `Kerberos Authentication` テンプレート（内部名 `KerberosAuthentication`）はこれらを自動付与します。
- **チェーンと失効**：クライアントが DC 証明書の発行元 CA を信頼し、CRL またはオンライン証明書状態プロトコル（[OCSP](../GLOSSARY.md#term-ocsp)）で失効していないことを確かめられること。

DC のローカルコンピューター個人ストア（`Cert:\LocalMachine\My`）に複数の証明書が存在する場合、KDC サービスは `KDC Authentication` EKU を備えた有効な証明書を優先して選択します。エンタープライズ CA で `KerberosAuthentication` テンプレートが公開されていれば、DC は自動登録によってその証明書を取得し、旧来の `Domain Controller` 証明書よりも優先的に PKINIT 応答の署名へ使います。逆に、自動登録が止まって有効期限が切れたり、`KDC Authentication` EKU を持たない証明書しか残っていなかったりすると、KDC は `System` ログへエラーイベント 19 と警告イベント 29 を記録します。イベント 19 は、KDC に適切な証明書がなく PKINIT を使えないことを示します。[[1]](#ch59-ref-1)[[7]](#ch59-ref-7)

双方の検証が完了すると、クライアントと KDC は DH 鍵合意で導出した共有秘密から応答鍵を生成します。KDC はその応答鍵で暗号化した `AS_REP`（TGT と PAC を含む）をクライアントへ返却します。Windows Server 2025 の KDC では、旧来の RSA 暗号化による応答鍵配送方式（RFC 4556 §3.2.3.2）がサポートされなくなり、DH 鍵合意だけが許可される点に注意してください（詳細は[3.2節](#ch59-dh-rsa-freshness)）。[[1]](#ch59-ref-1)[[19]](#ch59-ref-19)

さらに詳しく：[3.2 PKINIT 鍵配送方式（DH 対 RSA）と PKINIT Freshness（RFC 8070）](#ch59-dh-rsa-freshness)

実機で確かめる：[4.3 KDC の System ログでイベント 19 と 29 を確認する（EKU あり／なしの比較）](#ch59-observe-kdc-events)

<a id="ch59-observe-ca-templates" name="ch59-observe-ca-templates"></a>

#### 2.1.1 CA の公開テンプレート一覧の表示

エンタープライズ CA が KDC 証明書やスマートカード証明書向けのテンプレートを発行対象として公開しているかは、`Get-CATemplate` の出力に表れます（[2.2節](#ch59-smartcard-requirements)）。

```powershell
Get-CATemplate | Where-Object { $_.Name -match 'Kerberos|DomainController|Smartcard' } | Format-Table Name,Oid -AutoSize
```

<a id="ch59-screen-verify-57-02" name="ch59-screen-verify-57-02"></a>

![画面59-1 エンタープライズ CA に公開されている Kerberos・DC 関連テンプレート](../images/captures/VERIFY-59-02.png)

**画面59-1**　エンタープライズ CA に公開されている Kerberos・DC 関連テンプレート

[画面59-1](#ch59-screen-verify-57-02)の読み方は次のとおりです。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `KerberosAuthentication` | OID 末尾 `.16.1.33` | `KDC Authentication` EKU を持つ現行の DC 向けテンプレート。公開されていれば DC は自動登録で KDC 証明書を取得できる |
| `DomainControllerAuthentication` / `DomainController` | OID 末尾 `.16.1.28` / `.16.1.15` | 既定で公開される旧来からの DC テンプレート。`DomainController` 単体では `KDC Authentication` EKU を持たない |
| `SmartcardLogon` の不在 | 一覧に表示されない | 既定のエンタープライズ CA では `SmartcardLogon` テンプレートは自動公開されない。スマートカード運用を始める際は管理者が明示的に複製・公開する |

<a id="ch59-observe-kerb-template" name="ch59-observe-kerb-template"></a>

#### 2.1.2 KerberosAuthentication テンプレートの EKU と SubjectNameFlags の表示

DC へ発行される `Kerberos Authentication` テンプレートの EKU と `SubjectNameFlags` は、CA 上の `certutil -v -template` で参照できます（[3.6節](#ch59-settings-limits)）。

```powershell
certutil -v -template KerberosAuthentication | Select-String 'TemplatePropCommonName|TemplatePropOID|EKU|KeySpec|SubjectNameFlags' | Select-Object -First 18
```

<a id="ch59-screen-verify-57-03" name="ch59-screen-verify-57-03"></a>

![画面59-2 KerberosAuthentication テンプレートのプロパティ抽出](../images/captures/VERIFY-59-03.png)

**画面59-2**　`KerberosAuthentication` テンプレートのプロパティ抽出

[画面59-2](#ch59-screen-verify-57-03)に表示される `KerberosAuthentication` テンプレートの各行から読み取れる内容は次のとおりです。この画面では `TemplatePropCommonName` と `TemplatePropSubjectNameFlags` の実値を読み取れます。EKU と OID の値は次行以降に字下げして出力されるため、画面には見出し行だけが写っています。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `TemplatePropCommonName` | `KerberosAuthentication` | AD の構成パーティションに登録されたテンプレートの共通名 |
| `TemplatePropEKUs =` | 見出し行のみ（OID 値は次行以降） | `certutil -v -template` では EKU の OID 一覧が次行以降へ字下げ出力されるため、単一行検索では見出し行だけが表示される。`-Context 0,4` を付けて後続行まで表示すると `1.3.6.1.5.2.3.5`（KDC Authentication）などの OID 値を確認できる |
| `TemplatePropOID =` | 見出し行のみ（OID 値は次行以降） | テンプレートのオブジェクト識別子も次行以降へ字下げ出力される（末尾は[画面59-1](#ch59-screen-verify-57-02)の `.16.1.33` と同じ） |
| `TemplatePropSubjectNameFlags` | `8400000 (138412032)` | `0x08000000`（`CT_FLAG_SUBJECT_ALT_REQUIRE_DNS`）と `0x00400000`（`CT_FLAG_SUBJECT_ALT_REQUIRE_DOMAIN_DNS`）の論理和。DC の DNS FQDN とドメイン DNS／NetBIOS 名を SAN へ自動付与する設定[[18]](#ch59-ref-18) |

<a id="ch59-smartcard-requirements" name="ch59-smartcard-requirements"></a>

### 2.2 スマートカードおよび仮想スマートカード ログオンの成立条件

物理スマートカードや TPM 2.0 ベースの仮想スマートカード、あるいは証明書ベース認証（CBA）で AD へサインインする場合、クライアント証明書が有効であっても4つの条件のうち1つでも欠けると KDC は認証を拒否します（[図59-3](#figure-59-passwordless-public-key-auth-04)）。[[7]](#ch59-ref-7)[[11]](#ch59-ref-11)

<a id="figure-59-passwordless-public-key-auth-04" name="figure-59-passwordless-public-key-auth-04"></a>

![図59-3 スマートカード ログオンの 4つの成立条件](../images/59-passwordless-public-key-auth-04.png)

**図59-3**　スマートカード ログオンの 4つの成立条件

[図59-3](#figure-59-passwordless-public-key-auth-04)の4つの成立条件は、クライアント・AD・PKI の各要素に分かれて評価されます。

1. **ユーザー証明書の EKU 要件**：KDC は既定で、証明書に `Smart Card Logon`（`1.3.6.1.4.1.311.20.2.2`）の EKU が含まれていることを確かめます。`Client Authentication` は `Smart Card Logon` の代わりになりません。KDC の[グループ ポリシー](../GLOSSARY.md#term-group-policy)「Allow certificates with no extended key usage certificate attribute」を有効にすると、KDC はこの EKU を求めなくなります。公開鍵に基づくアカウント マッピング（SKI や SHA-1 公開鍵）でも `Smart Card Logon` EKU は必要ありません。AD CS の組み込みテンプレート `SmartcardLogon` や `SmartcardUser` は `Smart Card Logon` を持ち、利用者の[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）を SAN に自動設定します。
2. **`NTAuthCertificates` ストアへの登録**：クライアント証明書を発行したエンタープライズ CA（または第三者 CA の発行 CA）の証明書が、構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)の `CN=NTAuthCertificates,CN=Public Key Services,CN=Services,CN=Configuration` に登録されている必要があります。ここにない CA が発行した証明書は、ルート CA が信頼されていてもスマートカード ログオンでは拒否されます。[[7]](#ch59-ref-7)
3. **クライアントと DC 双方からの CRL／OCSP 到達性**：KDC はクライアント証明書の失効を確認し、クライアントは KDC 証明書の失効を確認します。そのため、失効情報の配布点（[CDP](../GLOSSARY.md#term-cdp)）や OCSP レスポンダーは、DC 側ネットワークからもクライアント端末からも到達できなければなりません。社内ファイアウォールで DC から HTTP の CDP への通信を遮断している環境では、証明書自体は正しくても PKINIT が失敗します。[[7]](#ch59-ref-7)
4. **強い証明書マッピングを満たすこと**：KB5014754 以降の強制モードでは、証明書内の UPN 一致だけでは足りません。証明書に含まれる SID 拡張（`1.3.6.1.4.1.311.25.2`）または AD の `altSecurityIdentities` 属性による強い対応付け（発行者とシリアル番号、サブジェクトキー識別子（SKI）、SHA-1 公開鍵など）を満たす必要があります（[第58章 2.2節](58-certificate-account-mapping.md#ch58-candidate-binding)、[3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline)）。

クライアント端末側では、`Smart Card` サービス（`SCardSvr`）がカードリーダーや仮想スマートカードとの通信を仲介します。カードの抜き差しに応じて画面ロックやログオフを強制する場合は、`Smart Card Removal Policy` サービス（`ScPolicySvc`）が連動します。どちらのサービスも既定は手動起動（`Manual`）で、スマートカードリーダーの接続やポリシー構成に応じて動きます。[[7]](#ch59-ref-7)

物理スマートカードの配布やカードリーダーの運用負担を抑える選択肢として、TPM 2.0 チップ上にソフトウェア的にスマートカードをエミュレートする仮想スマートカード（VSC）があります。VSC は物理カードと同じミニドライバーインターフェイスで LSA から扱われるため、KDC 側の検証要件は物理スマートカードとまったく同じです。ただし、VSC の秘密鍵は特定の端末の TPM に固定されるため、利用者が複数端末を移動する運用では端末ごとに証明書を登録する必要があります。CRL のキャッシュ有効期限が切れたオフライン環境や、CDP サーバーの停止によって最新 CRL を取得できない状態では、証明書そのものが有効期間内であっても KDC とクライアントの失効確認が失敗し、サインインできなくなる点に注意してください。[[7]](#ch59-ref-7)

さらに詳しく：[3.3 Authentication Mechanism Assurance（AMA）による保証水準の制御](#ch59-ama)

実機で確かめる：[4.2 クライアントの dsregcmd /status とスマートカード関連サービスを確認する](#ch59-observe-client-state)

<a id="ch59-observe-smartcard-template" name="ch59-observe-smartcard-template"></a>

#### 2.2.1 SmartcardLogon テンプレートの EKU と SubjectNameFlags の表示

CA に組み込まれている、利用者向けの `SmartcardLogon` テンプレートがサブジェクト名と SAN を組み立てる規則は、CA 上の `certutil -v -template` に表れます（[3.6節](#ch59-settings-limits)）。

```powershell
certutil -v -template SmartcardLogon | Select-String 'TemplatePropCommonName|EKU|SubjectNameFlags|EnrollmentFlags' | Select-Object -First 16
```

<a id="ch59-screen-verify-57-04" name="ch59-screen-verify-57-04"></a>

![画面59-3 SmartcardLogon テンプレートのプロパティ抽出](../images/captures/VERIFY-59-04.png)

**画面59-3**　`SmartcardLogon` テンプレートのプロパティ抽出

[画面59-3](#ch59-screen-verify-57-04)に表示される `SmartcardLogon` テンプレートの各プロパティの意味を整理します。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `TemplatePropCommonName` | `SmartcardLogon` | スマートカード ログオン用の組み込みテンプレート名 |
| `TemplatePropEnrollmentFlags` | `0` | 自動登録や保留承認などの追加フラグが未設定の既定状態。実運用では複製テンプレートで承認要件や再登録設定を加える |
| `TemplatePropSubjectNameFlags` | `82000000 (-2113929216)` | `0x80000000`（`CT_FLAG_SUBJECT_REQUIRE_DIRECTORY_PATH`）と `0x02000000`（`CT_FLAG_SUBJECT_ALT_REQUIRE_UPN`）の論理和。AD の識別名からサブジェクトを組み立て、利用者の UPN を SAN へ自動設定する。申請者による任意 SAN 指定（`0x00010000`）は含まれない[[18]](#ch59-ref-18) |

<a id="ch59-whfb-key-trust" name="ch59-whfb-key-trust"></a>

### 2.3 Windows Hello for Business の Key Trust と msDS-KeyCredentialLink

Windows Hello for Business（WHfB）は、端末の TPM 2.0 内にユーザー専用の非対称鍵ペア（NGC コンテナー）を作成し、PIN や生体認証でその秘密鍵を保護します。WHfB のオンプレミス認証モデルのうち、**Key Trust** はクライアントへ X.509 証明書を配布せず、証明書にしていない公開鍵（RSA 2048ビットなど）を AD のユーザーオブジェクト属性 `msDS-KeyCredentialLink` へ登録して KDC に照合させるモデルです（[図59-4](#figure-59-passwordless-public-key-auth-05)）。[[5]](#ch59-ref-5)[[12]](#ch59-ref-12)

<a id="figure-59-passwordless-public-key-auth-05" name="figure-59-passwordless-public-key-auth-05"></a>

![図59-4 Windows Hello for Business の Key Trust と msDS-KeyCredentialLink の権限境界](../images/59-passwordless-public-key-auth-05.png)

**図59-4**　Windows Hello for Business の Key Trust と msDS-KeyCredentialLink の権限境界

[図59-4](#figure-59-passwordless-public-key-auth-05)に示した Key Trust には、次の3つの特徴があります。

- **スキーマとデータ型**：`msDS-KeyCredentialLink` は Windows Server 2016 で追加された複数値属性です。`attributeSyntax` は `2.5.5.7`（`DN-Binary`、`oMSyntax = 127`）で定義されます。1人の利用者が複数の端末で WHfB を構成すると、端末ごとの公開鍵ブロブが同じ属性へ複数の値として追加されます。[[12]](#ch59-ref-12)
- **自己署名証明書での PKINIT**：クライアントは `AS_REQ` で TPM 内の公開鍵を自己署名証明書の形式にして送信し、秘密鍵で署名します。KDC はこの証明書を CA チェーンでは検証せず、`msDS-KeyCredentialLink` に同じ公開鍵が登録されているかだけで信頼を判定します。一方、DC 側の KDC 証明書（`KDC Authentication` EKU 付き）はクライアントが検証するため、DC への PKI 証明書配布は引き続き必須です。[[1]](#ch59-ref-1)[[5]](#ch59-ref-5)
- **書き込み権限と Shadow Credentials のリスク**：Windows Server 2016 の DC が昇格して [PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)のロールを引き継ぐと、2つのグループが作成されます。`Key Admins` は[相対識別子](../GLOSSARY.md#term-rid)（RID）`526` のグローバルグループ、`Enterprise Key Admins` は RID `527` のユニバーサルグループです。`adprep /domainprep` は、この2つのグループに `msDS-KeyCredentialLink` への書き込み権限を付与します。正規の同期アカウントだけでなく、対象オブジェクトに `GenericWrite`・`GenericAll`・全属性の `WriteProperty` を持つ主体もこの属性へ新しい公開鍵を書き込めます。任意の公開鍵を注入できれば、利用者のパスワードを知らなくても PKINIT で対象アカウントの TGT を取得できます。この攻撃手法は **Shadow Credentials** と呼ばれます。管理者は、権限の棚卸しとイベント 5136 の監視で、`msDS-KeyCredentialLink` への不正な書き込みを検知できます（[第62章 4.7節](62-security-attacks-defense-tier-model.md#ch62-observe-keycredentiallink-acl)）。[[13]](#ch59-ref-13)

Key Trust では、利用者が端末で WHfB をセットアップしてから Entra Connect Sync が公開鍵をオンプレミス AD の `msDS-KeyCredentialLink` へ書き戻すまで、同期の周期（既定 30分）に応じて待つ必要があります。また、Key Trust は WHfB の端末鍵を前提とするため、ローミング可能な FIDO2 セキュリティ キーによるオンプレミス AD リソースへのサインインにはそのまま適用できません。[[5]](#ch59-ref-5)[[6]](#ch59-ref-6)

同じ WHfB でも **Certificate Trust** モデルを選ぶと、端末の NGC コンテナー内に公開鍵だけでなく AD CS 発行の X.509 ユーザー証明書が格納されます。KDC は `msDS-KeyCredentialLink` ではなく、スマートカード ログオンと同じ AD CS 証明書チェーン・`NTAuthCertificates`・CRL・強い証明書マッピングで認証を判定します。証明書を直接要求する社内 Wi-Fi（[EAP-TLS](../GLOSSARY.md#term-eap-tls)）や VPN、電子メール署名（Secure/Multipurpose Internet Mail Extensions（S/MIME））と認証基盤を共用できる利点があります。その反面、ネットワークデバイス登録サービス（NDES）や Intune・AD CS を組み合わせた証明書配布と失効運用の設計負荷が大きくなります。[[5]](#ch59-ref-5)

さらに詳しく：[3.1 KEY_CREDENTIAL バイナリ構造（MS-ADTS 2.2.20）の内部仕様](#ch59-key-credential-struct)

実機で確かめる：[2.3.1 msDS-KeyCredentialLink のスキーマ定義と Key Admins グループの表示](#ch59-observe-keycred-schema)

<a id="ch59-observe-keycred-schema" name="ch59-observe-keycred-schema"></a>

#### 2.3.1 msDS-KeyCredentialLink のスキーマ定義と Key Admins グループの表示

WHfB Key Trust の公開鍵を格納する `msDS-KeyCredentialLink` 属性のスキーマ定義（[3.1節](#ch59-key-credential-struct)）と、同属性へ既定で書き込み権限を持つ2つの管理グループ（RID 526・527）は、スキーマ名前付けコンテキスト（NC）とドメインのオブジェクトに定義されています。

```powershell
$s = (Get-ADRootDSE).schemaNamingContext; Get-ADObject -SearchBase $s -LDAPFilter '(lDAPDisplayName=msDS-KeyCredentialLink)' -Properties lDAPDisplayName,attributeSyntax,oMSyntax,isSingleValued | Format-Table lDAPDisplayName,attributeSyntax,oMSyntax,isSingleValued -AutoSize
Get-ADGroup -Filter "Name -like '*Key Admins*'" | Format-Table Name,GroupScope,SID -AutoSize
```

<a id="ch59-screen-verify-57-01" name="ch59-screen-verify-57-01"></a>

![画面59-4 msDS-KeyCredentialLink のスキーマ定義と Key Admins グループ一覧](../images/captures/VERIFY-59-01.png)

**画面59-4**　`msDS-KeyCredentialLink` のスキーマ定義と `Key Admins` グループ一覧

[画面59-4](#ch59-screen-verify-57-01)に表示される `msDS-KeyCredentialLink` のスキーマ定義と2つの `Key Admins` グループの読み方を整理します。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `lDAPDisplayName` | `msDS-KeyCredentialLink` | WHfB Key Trust の公開鍵ブロブを格納する属性の [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）表示名 |
| `attributeSyntax` / `oMSyntax` | `2.5.5.7` / `127` | バイナリデータと対象オブジェクト識別名（[DN](../GLOSSARY.md#term-dn)）を組にする `DN-Binary` 構文であることを示す |
| `isSingleValued` | `False` | 複数値属性であり、1アカウントに複数端末の公開鍵を追加できる |
| `Enterprise Key Admins` | `Universal` / 末尾 `-527` | [フォレスト](../GLOSSARY.md#term-forest)全体の鍵管理グループ。メンバー管理を誤ると全ドメインで Shadow Credentials の経路になる |
| `Key Admins` | `Global` / 末尾 `-526` | ドメイン内の鍵管理グループ。不要なアカウントが所属していないか定期点検する |

<a id="ch59-cloud-kerberos-fido2" name="ch59-cloud-kerberos-fido2"></a>

### 2.4 Cloud Kerberos Trust による WHfB と FIDO2 セキュリティ キーの統一

ハイブリッド環境で WHfB Key Trust の同期遅延や、WHfB Certificate Trust のクライアント PKI 運用負担を解消する現行の標準のモデルが **Cloud Kerberos Trust**（Microsoft Entra Kerberos）です。Cloud Kerberos Trust は、WHfB だけでなく **FIDO2 セキュリティ キー** によるオンプレミス AD リソースへのシングルサインオン（SSO）も同一の仕組みで実現します（[図59-5](#figure-59-passwordless-public-key-auth-06)）。[[6]](#ch59-ref-6)[[14]](#ch59-ref-14)

<a id="figure-59-passwordless-public-key-auth-06" name="figure-59-passwordless-public-key-auth-06"></a>

![図59-5 Cloud Kerberos Trust による WHfB と FIDO2 のオンプレミス認証](../images/59-passwordless-public-key-auth-06.png)

**図59-5**　Cloud Kerberos Trust による WHfB と FIDO2 のオンプレミス認証

[図59-5](#figure-59-passwordless-public-key-auth-06)に沿って、Cloud Kerberos Trust の動作は次の流れで進みます。[[6]](#ch59-ref-6)[[14]](#ch59-ref-14)

1. **クラウド側の認証と部分 TGT 発行**：利用者が WHfB（PIN／生体認証）または FIDO2 セキュリティ キーで Microsoft Entra ID へサインインすると、Entra ID はプライマリ更新トークン（PRT）に加えてオンプレミス [AD ドメイン](../GLOSSARY.md#term-domain)向けの **部分 TGT** を発行します。部分 TGT は、事前に AD 内へ作成した `AzureADKerberos` コンピューターオブジェクトおよび `krbtgt_AzureAD` アカウントと共有された鍵で署名されます。含まれるのは利用者のオンプレミス SID だけで、グループ一覧を含む完全な PAC は持ちません。
2. **書き込み可能 DC での完全 TGT への交換**：クライアントは社内のファイル共有などオンプレミスのリソースへアクセスする際、取得済みの部分 TGT を書き込み可能な DC（KDC）へ提示します。DC は `AzureADKerberos` オブジェクトの PRP とアカウント状態を評価したうえで、グループ所属をすべて反映した完全な TGT と PAC を返却します。
3. **標準 Kerberos 接続**：完全な TGT を受け取ったあとは、通常の TGS 交換で[サービスチケット](../GLOSSARY.md#term-service-ticket)を取得してファイルサーバーや社内アプリへ接続します。

Cloud Kerberos Trust が Key Trust や Certificate Trust に代わって推奨される方式になった理由は3つあります。

- クライアント証明書の発行・失効管理、ADFS サーバーの構築、`msDS-KeyCredentialLink` へのデバイス書き戻し同期がいずれも不要です。セットアップ直後からオンプレミスのリソースへアクセスできます。
- WHfB と FIDO2 セキュリティ キーの双方を同じ `AzureADKerberos` 基盤で扱えるため、共有端末やローミング利用でもパスワードレスを一貫して展開できます。
- オンプレミス AD 側の `AzureADKerberos` オブジェクトは RODC と同じ PRP 機構で保護されています。既定で `Domain Admins` や `Enterprise Admins` などの特権グループに属するアカウントは、部分 TGT の交換が拒否されます（[第73章 2.6節](73-hybrid-identity-entra-connect.md#ch73-cloud-kerberos-trust)、[2.7節](73-hybrid-identity-entra-connect.md#ch73-kerberos-privileged-scope)）。[[6]](#ch59-ref-6)[[14]](#ch59-ref-14)

FIDO2 セキュリティ キーでは、端末が Client to Authenticator Protocol 2（CTAP2）経由でキーへ署名要求を送ります。その応答を Web Authentication（WebAuthn）として Microsoft Entra ID が検証します。検証後に返される部分 TGT はオンプレミス AD のグループ情報を含みません。そのため、クライアントが社内ネットワークや VPN 経由で書き込み可能な DC へ到達し、完全な TGT へ交換した時点で初めてオンプレミスのリソースに対するアクセス制御が機能します。RODC は `AzureADKerberos` の部分 TGT 交換を単独では処理できないため、拠点のネットワーク設計では書き込み可能 DC への TCP／UDP 88番ポートの到達性を確認してください。FIDO2 セキュリティ キーによるオンプレミス リソースへのサインインは、[AD DS](../GLOSSARY.md#term-ad-ds) だけに参加した端末では使えません。RDP や VDI、別の資格情報での実行、サーバーへのサインインでも使えません。AD のパスワードが期限切れの利用者は、FIDO でサインインする前にパスワードを変更する必要があります。[[6]](#ch59-ref-6)[[14]](#ch59-ref-14)

さらに詳しく：[3.5 Windows Server のバージョン差と歴史的背景](#ch59-version-diff)

実機で確かめる：[4.2 クライアントの dsregcmd /status とスマートカード関連サービスを確認する](#ch59-observe-client-state)

<a id="ch59-ntlm-dpapi-scril" name="ch59-ntlm-dpapi-scril"></a>

### 2.5 パスワードレス認証が NTLM と DPAPI に与える影響と SCRIL

利用者がパスワードを入力せずにサインインした場合、クライアント端末のメモリー（LSA）には本来パスワード由来の NT ハッシュ（NTOWF）が存在しません。しかし、現実の企業ネットワークには Kerberos に非対応で NTLM 認証だけを要求する古いサーバーが残っています。また、資格情報マネージャーや証明書秘密鍵を保護する DPAPI マスター鍵のローミングも、ユーザーのパスワード由来の鍵に依存しています。[[1]](#ch59-ref-1)[[15]](#ch59-ref-15)

PKINIT（スマートカードおよび WHfB Key Trust／Certificate Trust）では、この互換性を保つために **`PAC_CREDENTIAL_INFO`** 構造体が使われます。KDC は AS 交換で対象ユーザーの現在の NTOWF を AD の [Security Accounts Manager](../GLOSSARY.md#term-sam)（SAM）データベースから読み出し、PKINIT で合意した応答鍵で暗号化して TGT の PAC 内部へ格納します。クライアントの LSA は応答鍵で `PAC_CREDENTIAL_INFO` を復号し、ログオンセッション内へ NTOWF を展開します。これにより、パスワードを入力していなくても後続の NTLM 発信や DPAPI の復号を継続できます。[[1]](#ch59-ref-1)

DPAPI マスター鍵の保護では、ドメイン参加端末がユーザーのマスター鍵を AD のドメインバックアップキー（`BCKUPKEY`）で暗号化して保管しています。パスワードからパスワードレスへ移行したり、SCRIL で NT ハッシュがランダム値へ変わったりしても、書き込み可能な DC と通信できれば、既存の DPAPI マスター鍵を復号できます。LSA が、ドメインバックアップキーを用いた [Remote Procedure Call](../GLOSSARY.md#term-rpc)（RPC）呼び出しで復号するためです。逆に、DC へ到達できないオフライン状態で NT ハッシュが切り替わると、資格情報マネージャーやブラウザー保存パスワード、クライアント証明書の秘密鍵が一時的に復号できなくなります。SCRIL の適用やハッシュ更新のタイミングは社内接続時に計画してください（[図59-6](#figure-59-passwordless-public-key-auth-07)）。[[15]](#ch59-ref-15)

<a id="figure-59-passwordless-public-key-auth-07" name="figure-59-passwordless-public-key-auth-07"></a>

![図59-6 PAC_CREDENTIAL_INFO による NTLM・DPAPI 互換と SCRIL の影響](../images/59-passwordless-public-key-auth-07.png)

**図59-6**　PAC\_CREDENTIAL\_INFO による NTLM・DPAPI 互換と SCRIL の影響

[図59-6](#figure-59-passwordless-public-key-auth-07)の仕組みには、運用上見落としやすい側面が2つあります。

- **Cloud Kerberos Trust と NTLM の関係**：Cloud Kerberos Trust では、Entra ID が発行する部分 TGT に利用者の SID だけが入り、グループ所属などの認可データは入りません。したがって、部分 TGT から `PAC_CREDENTIAL_INFO` が渡されることはありません。クライアントは、部分 TGT を書き込み可能 DC で完全な TGT へ交換してから、オンプレミスのリソースへアクセスします[[6]](#ch59-ref-6)[[14]](#ch59-ref-14)。FIDO2 セキュリティ キーの手順書は、この構成で SSO できるオンプレミスのリソースに、NTLM 認証を使うリソースを含めています。NTLM のリソースへの SSO で資格情報を求められる場合は、同じ手順書の FAQ が、要求に応答できる更新済みの DC が足りているかを `nltest /dsgetdc:<ドメイン名> /keylist /kdc` で確かめるよう案内しています[[14]](#ch59-ref-14)。
- **SCRIL（`UF_SMARTCARD_REQUIRED`、`0x40000`）設定時の変化**：ユーザーアカウントの `userAccountControl` に SCRIL を設定すると、AD はその瞬間にアカウントのパスワードと NT ハッシュを利用者が知らない長いランダム値へ書き換えます。以後はパスワードによる対話型ログオンができなくなり、既知の旧パスワードを使った NTLM 認証やパスワードベースの外部システム連携も失敗します。さらに、既定のままではランダム化された NT ハッシュが期限切れになりません。そのため、Windows Server 2016 以降の[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）で自動更新を構成する必要があります（[3.4節](#ch59-scril-rotation)）。[[15]](#ch59-ref-15)[[16]](#ch59-ref-16)

さらに詳しく：[3.4 SCRIL と msDS-ExpirePasswordsOnSmartCardOnlyAccounts によるハッシュ更新](#ch59-scril-rotation)

実機で確かめる：[4.3 KDC の System ログでイベント 19 と 29 を確認する（EKU あり／なしの比較）](#ch59-observe-kdc-events)

<a id="ch59-observations" name="ch59-observations"></a>

### 2.6 状態の確認に使う値とコマンド

公開鍵認証の前提が整っているか、またサインインがどの段階で止まったかを調べるときは、AD スキーマと権限グループ、CA テンプレート、DC の KDC イベント、クライアントの状態の順に見ます。

| 確認対象の値・記録 | 何を示すか | 確認に使うコマンド | 関連する節 |
| --- | --- | --- | --- |
| `msDS-KeyCredentialLink` の構文と `Key Admins` グループ | Key Trust 用の公開鍵属性定義（構文 `2.5.5.7`、複数値）と、既定で書き込み権限を持つグループ（RID 526・527）の存在 | `Get-ADObject`（スキーマ NC）／`Get-ADGroup` | [2.3.1節](#ch59-observe-keycred-schema)、[3.1節](#ch59-key-credential-struct) |
| CA の公開テンプレート一覧 | DC 向け `Kerberos Authentication` やユーザー向け `SmartcardLogon` が CA から発行可能か | `Get-CATemplate` | [2.1.1節](#ch59-observe-ca-templates) |
| テンプレートの EKU と `SubjectNameFlags` | KDC 証明書の `KDC Authentication` EKU・DNS SAN 要件、スマートカード証明書の UPN SAN 要件 | `certutil -v -template` | [2.1.2節](#ch59-observe-kerb-template)、[2.2.1節](#ch59-observe-smartcard-template) |
| KDC の System ログ（Event 19・29） | DC に適切な KDC 証明書がなく PKINIT を処理できない状態（イベント 19 の本文） | `Get-WinEvent -LogName System` | [4.3節](#ch59-observe-kdc-events) |
| クライアントの `NgcSet` とスマートカードサービス | 端末の Hybrid Entra Join 状態、WHfB 鍵構成の有無、`SCardSvr`／`ScPolicySvc` の起動状態 | `dsregcmd /status`／`Get-Service SCardSvr,ScPolicySvc` | [4.2節](#ch59-observe-client-state) |

<a id="ch59-details" name="ch59-details"></a>

## 3. 詳細：公開鍵資格情報の内部構造とプロトコル仕様

<a id="ch59-key-credential-struct" name="ch59-key-credential-struct"></a>

### 3.1 KEY_CREDENTIAL バイナリ構造（MS-ADTS 2.2.20）の内部仕様

前提：[2.3 Windows Hello for Business の Key Trust と msDS-KeyCredentialLink](#ch59-whfb-key-trust)

AD の `msDS-KeyCredentialLink` 属性は `DN-Binary` 構文（`2.5.5.7`）を持ち、LDAP 上ではバイナリデータと対象オブジェクトの DN を組み合わせた `B:<16進の桁数>:<16進データ>:<対象オブジェクトDN>` の文字列形式で表現されます。先頭の数は、バイト数ではなく、`<16進データ>` の 16 進の桁数です。この `<16進データ>` の中身が、`[MS-ADTS]` §2.2.20 で定義された `KEYCREDENTIALLINK_BLOB`（通称 `KEY_CREDENTIAL` 構造体）です（[図59-7](#figure-59-passwordless-public-key-auth-08)）。[[12]](#ch59-ref-12)

<a id="figure-59-passwordless-public-key-auth-08" name="figure-59-passwordless-public-key-auth-08"></a>

![図59-7 KEY_CREDENTIAL バイナリ構造（MS-ADTS 2.2.20）の主要エントリ](../images/59-passwordless-public-key-auth-08.png)

**図59-7**　KEY\_CREDENTIAL バイナリ構造（MS-ADTS 2.2.20）の主要エントリ

[図59-7](#figure-59-passwordless-public-key-auth-08)では、先頭の4バイトに構造体のバージョンを示す `Version` フィールドが配置され、現行仕様では `0x00000200`（Version 2、リトルエンディアン）が入ります。その直後から、2バイトの長さ（`Length`）、1バイトの識別子（`Identifier`）、可変長のデータ（`Value`）から成る Type-Length-Value（TLV）形式の `KEYCREDENTIALLINK_ENTRY` が連続して並びます。[[12]](#ch59-ref-12)

| 識別子（Hex） | エントリ名 | 長さ（バイト） | 要件 | 内容と役割 |
| --- | --- | --- | --- | --- |
| `0x01` | `KeyID` | 32 | 必須 | `KeyMaterial` の `Value` に対する SHA-256 ハッシュ。鍵の一意識別子 |
| `0x02` | `KeyHash` | 32 | 推奨 | このエントリより後ろに続く全エントリの SHA-256 ハッシュ。改ざん検知用 |
| `0x03` | `KeyMaterial` | 可変 | 必須 | 公開鍵データ本体。`KeyUsage` が NGC の場合は `BCRYPT_RSAKEY_BLOB` 形式（先頭マジック `RSA1`）など |
| `0x04` | `KeyUsage` | 1 | 必須 | 鍵の用途。`KEY_USAGE_NGC`（`0x01`）、`KEY_USAGE_FIDO`（`0x07`）、`KEY_USAGE_FEK`（`0x08`）のいずれか |
| `0x05` | `KeySource` | 1 | 省略可 | 鍵の登録元。AD 登録では `KEY_SOURCE_AD`（`0x00`） |
| `0x06` | `DeviceId` | 16 | 省略可 | 紐付くデバイスオブジェクトのグローバル一意識別子（GUID）、または全ゼロ |
| `0x07` | `CustomKeyInformation` | 2以上 | 省略可 | `CUSTOM_KEY_INFORMATION` 構造体。TPM による構成証明（Attestation）や暗号強度のフラグを保持 |
| `0x08` | `KeyApproximateLastLogonTimeStamp` | 8 | 推奨 | この鍵が最後に認証へ使われたおおよその時刻（Windows `FILETIME` 形式） |
| `0x09` | `KeyCreationTime` | 8 | 推奨 | この鍵が作成されたおおよその時刻（Windows `FILETIME` 形式） |

`msDS-KeyCredentialLink` は複数の値を持てるため、攻撃者が Shadow Credentials で不正な鍵を追加しても、利用者の正規の WHfB 鍵は上書きされません。ただし、書き込み権限があれば既存の値の削除もできます。KDC が `PA-PK-AS-REQ` を検証する際は、クライアントが提示した自己署名証明書から公開鍵を取り出し、対象アカウントの `msDS-KeyCredentialLink` にある各値の `KeyMaterial` と照合します。さらに、`CustomKeyInformation` に記録されたフラグから、その鍵が TPM によって保護・構成証明されているか（`KeyStrength` や構成証明フラグ）を判別できます。侵害調査や定期監査では、`KeyCreationTime` と `DeviceId`、さらに `msDS-KeyCredentialLink` の件数が変わったタイミングをイベント 5136 と突き合わせて確認してください。[[12]](#ch59-ref-12)[[13]](#ch59-ref-13)

<a id="ch59-dh-rsa-freshness" name="ch59-dh-rsa-freshness"></a>

### 3.2 PKINIT 鍵配送方式（DH 対 RSA）と PKINIT Freshness（RFC 8070）

前提：[2.1 RFC 4556 の PKINIT と Microsoft 拡張（MS-PKCA）の動作](#ch59-pkinit-flow)

RFC 4556 の PKINIT には、KDC がクライアントへ応答鍵（`AS_REP` を暗号化する鍵）を渡す方法として、**Diffie-Hellman（DH）鍵合意方式**と**公開鍵（RSA）暗号化方式**の2種類が定義されています（[図59-8](#figure-59-passwordless-public-key-auth-09)）。[[1]](#ch59-ref-1)[[9]](#ch59-ref-9)

<a id="figure-59-passwordless-public-key-auth-09" name="figure-59-passwordless-public-key-auth-09"></a>

![図59-8 PKINIT 鍵配送方式（DH 対 RSA）と PKINIT Freshness（RFC 8070）](../images/59-passwordless-public-key-auth-09.png)

**図59-8**　PKINIT 鍵配送方式（DH 対 RSA）と PKINIT Freshness（RFC 8070）

[図59-8](#figure-59-passwordless-public-key-auth-09)の DH 方式では、クライアントと KDC が認証のたびに一時的な DH 鍵ペアを交換して共有秘密を導出します。そのため、将来クライアントの長期秘密鍵が漏えいしても過去の通信を復号できない前方秘匿性（Forward Secrecy）が成り立ちます。一方、RSA 暗号化方式は KDC が生成した応答鍵をクライアントの RSA 公開鍵で直接暗号化して返す旧方式です。前方秘匿性がなく、Credential Guard 環境との相性問題や暗号実装上の弱点も抱えていました。[[1]](#ch59-ref-1)[[10]](#ch59-ref-10)

`[MS-PKCA]` の製品動作仕様（Appendix A Note 20）によると、Windows Server 2025 の KDC は RSA 鍵配送方式（RFC 4556 §3.2.3.2）をサポートしません。`PA-PK-AS-REQ` で RSA 鍵配送を要求されると、**`KRB_ERROR_GENERIC`** を返して認証を拒否します[[1]](#ch59-ref-1)[[19]](#ch59-ref-19)。Windows クライアントは既定で DH 方式を使うため影響を受けません。古いサードパーティ製のスマートカードミドルウェアや Linux／UNIX の Kerberos クライアントが RSA 鍵配送を使っていると、認証が失敗します。Windows Server 2025 へ DC を移行する前に、非 Windows クライアントや特殊なスマートカード製品が DH 方式で動作するかを検証してください。[[1]](#ch59-ref-1)[[19]](#ch59-ref-19)

PKINIT には、事前署名リプレイの脅威もあります。攻撃者が一時的にスマートカードを借りるかマルウェアを経由して、未来の時刻を刻んだ `AuthPack` をあらかじめ大量に署名させ、カード返却後に KDC へ送り付けて TGT を得る手口です。これを防ぐのが **PKINIT Freshness 拡張（RFC 8070）** です。[[17]](#ch59-ref-17)

PKINIT Freshness を有効にした環境では、クライアントが最初に送る事前認証なしの `AS_REQ` に対する `KDC_ERR_PREAUTH_REQUIRED` 応答の中で、KDC が暗号学的に保護された一時トークン（`PA_AS_FRESHNESS`）を返します。クライアントはその直後に取得した Freshness トークンを `AuthPack` の内部へ埋め込んで秘密鍵で署名し、`PA-PK-AS-REQ` として送信します。KDC はトークンが自身が直前に発行した新鮮なものであることを検証するため、事前に作り置きした署名データのリプレイを遮断できます。KDC 側のグループポリシー「KDC support for PKInit Freshness Extension」（コンピューターの構成の `System > KDC`）は、既定では未構成で、KDC は鮮度を提供せず、確認なしで認証要求を受け入れます。ドメイン機能レベルが Windows Server 2016 以上のドメインで「Supported」にすると要求に応じて鮮度を提供し、「Required」にすると RFC 8070 に対応しないクライアントの公開鍵認証がすべて失敗します。「Required」へ引き上げる前には、ドメイン内のすべてのスマートカードクライアントが RFC 8070 に対応しているかを確認してください。[[1]](#ch59-ref-1)[[17]](#ch59-ref-17)

<a id="ch59-ama" name="ch59-ama"></a>

### 3.3 Authentication Mechanism Assurance（AMA）による保証水準の制御

前提：[1.3 全体像](#ch59-kerberos-convergence)、[2.2 スマートカードおよび仮想スマートカード ログオンの成立条件](#ch59-smartcard-requirements)

同じユーザーアカウントであっても、「パスワードでサインインしたセッション」と「ハードウェアトークンに格納された高保証のスマートカード証明書でサインインしたセッション」をリソースサーバー側で区別し、機密共有へのアクセスを後者だけに限定したい場合があります。これを Kerberos と AD CS の連携で実現する仕組みが **Authentication Mechanism Assurance（AMA）** です（[図59-9](#figure-59-passwordless-public-key-auth-10)）。[[8]](#ch59-ref-8)

<a id="figure-59-passwordless-public-key-auth-10" name="figure-59-passwordless-public-key-auth-10"></a>

![図59-9 Authentication Mechanism Assurance（AMA）による OID から PAC SID への変換](../images/59-passwordless-public-key-auth-10.png)

**図59-9**　Authentication Mechanism Assurance（AMA）による OID から PAC SID への変換

[図59-9](#figure-59-passwordless-public-key-auth-10)のとおり、AMA は、管理者の設定（段階 1・2・4）と KDC の動作（段階 3）の4段階で成り立ちます。[[8]](#ch59-ref-8)

1. **証明書への発行ポリシー OID 付与**：管理者が、AD CS の[証明書テンプレート](../GLOSSARY.md#term-certificate-template)で、ハードウェアトークン発行などの保証水準を表す発行ポリシー OID（`Certificate Policies` 拡張）を設定し、証明書へ埋め込みます。
2. **AD 内の OID とグループの対応付け**：フォレストの構成名前付けコンテキストにある `CN=OID,CN=Public Key Services,CN=Services,CN=Configuration` 配下の OID オブジェクト（`msPKI-Enterprise-Oid`）を管理者が開き、**`msDS-OIDToGroupLink`** 属性へ空のユニバーサルセキュリティグループの DN を設定します。
3. **PKINIT 時の PAC への SID 注入**：利用者がその証明書で PKINIT サインインすると、KDC は証明書のチェーン検証時に発行ポリシー OID を抽出し、`msDS-OIDToGroupLink` で紐付くユニバーサルグループの SID を TGT の PAC に動的に追加します。このグループ SID は証明書でサインインしたセッションにだけ現れ、パスワードログオンでは付与されません。
4. **ACL の設定とリソースサーバーの評価**：管理者がファイルサーバーやアプリケーションの ACL でそのユニバーサルグループへの許可（または拒否）を設定しておけば、認証方式の保証水準に応じたアクセス制御を Kerberos の標準認可だけで強制できます。

AMA を使うには、ドメイン機能レベルが Windows Server 2008 R2 以上であり、紐付けるグループがユニバーサルセキュリティグループであることが前提です。また、そのグループへ直接メンバーを追加してはいけません。直接所属させるとパスワードログオン時にも同じ SID がトークンに入ってしまい、証明書認証との区別が崩れるためです。AMA によって PAC へ追加されたグループ SID はそのログオンセッションの[アクセストークン](../GLOSSARY.md#term-access-token)内にだけ存在し、AD 上の `memberOf` 属性へは書き込まれません。そのため、AD グループ所属を LDAP で直接照会するレガシーアプリケーションではなく、Windows の標準アクセストークン評価（ACL や[動的アクセス制御](../GLOSSARY.md#term-dac)）を行うリソースサーバーと組み合わせて使います。[[8]](#ch59-ref-8)

<a id="ch59-scril-rotation" name="ch59-scril-rotation"></a>

### 3.4 SCRIL と msDS-ExpirePasswordsOnSmartCardOnlyAccounts によるハッシュ更新

前提：[2.5 パスワードレス認証が NTLM と DPAPI に与える影響と SCRIL](#ch59-ntlm-dpapi-scril)

ユーザーアカウントへ `UF_SMARTCARD_REQUIRED`（`userAccountControl` ビット `0x40000`、通称 SCRIL）を設定すると、AD はパスワードによる対話型ログオンを禁止し、その時点でアカウントの NT ハッシュをランダムな値へ1回書き換えます。しかし、既定の設定では SCRIL が有効なアカウントにはドメインのパスワード最大有効期間が適用されないため、ランダム化された NT ハッシュがそのまま何年も固定され続けます（[図59-10](#figure-59-passwordless-public-key-auth-11)）。[[15]](#ch59-ref-15)[[16]](#ch59-ref-16)

<a id="figure-59-passwordless-public-key-auth-11" name="figure-59-passwordless-public-key-auth-11"></a>

![図59-10 SCRIL（UF_SMARTCARD_REQUIRED）と NT ハッシュの自動更新](../images/59-passwordless-public-key-auth-11.png)

**図59-10**　SCRIL（UF\_SMARTCARD\_REQUIRED）と NT ハッシュの自動更新

[図59-10](#figure-59-passwordless-public-key-auth-11)が示すとおり、PKINIT では NTLM・DPAPI 互換のために `PAC_CREDENTIAL_INFO` 経由で NT ハッシュがクライアント LSA へ渡されます。端末侵害などで一度でもこのランダム NT ハッシュがメモリーから抜き取られると、SCRIL を有効にしていても Pass-the-Hash（PtH）や Overpass-the-Hash によって永続的に悪用される危険が残ります。

この問題に対処するため、Windows Server 2016 のドメイン機能レベル（DFL）からドメインルートオブジェクトに **`msDS-ExpirePasswordsOnSmartCardOnlyAccounts`** 属性（ブール型、既定値 `False`）が導入されました。この属性を `True` に設定すると、SCRIL が有効なアカウントに対してもドメインのパスワードポリシー、またはきめ細かいパスワードポリシーの Password Settings Object（PSO）の最大有効期間（既定42日、セキュリティベースラインなどで60日）が適用されます。有効期間に達すると、AD はそのアカウントのランダム NT ハッシュを自動的に新しいランダム値へ更新します。[[15]](#ch59-ref-15)[[16]](#ch59-ref-16)

自動更新を有効にする際は、ドメイン機能レベルが Windows Server 2016 以上であること、および過去の DPAPI 保護データを復号するためのドメインバックアップキーが健全であることを事前に確認してください。特権アカウントで、NTLM の利用と、`PAC_CREDENTIAL_INFO` による NTOWF の露出そのものを止めたい場合は、[第60章 2.4節](60-privileged-access.md#ch60-protected-users)の [`Protected Users`](../GLOSSARY.md#term-protected-users) グループと組み合わせる設計が有効です。[[15]](#ch59-ref-15)

<a id="ch59-version-diff" name="ch59-version-diff"></a>

### 3.5 Windows Server のバージョン差と歴史的背景

前提：[2.1 RFC 4556 の PKINIT と Microsoft 拡張（MS-PKCA）の動作](#ch59-pkinit-flow)、[3.2 PKINIT 鍵配送方式（DH 対 RSA）と PKINIT Freshness（RFC 8070）](#ch59-dh-rsa-freshness)

公開鍵認証とパスワードレス機構は、Windows Server の世代を追って強化されてきました。Windows Server 2016 で Key Trust と SCRIL ハッシュ自動更新が加わりました。強い証明書マッピングは、2022 年 5 月の更新プログラムで監査イベントが加わり、2025 年 2 月の更新プログラムで既定で強制され、2025 年 9 月 9 日の更新プログラムで互換モードへ戻すレジストリ キーが無効になりました。Windows Server 2025 では、PKINIT の RSA 鍵配送方式がサポートされなくなりました。現行サポート OS ごとの主な違いを次の表にまとめます。[[1]](#ch59-ref-1)[[10]](#ch59-ref-10)[[15]](#ch59-ref-15)

| 機能・挙動 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
| --- | --- | --- | --- | --- |
| WHfB Key Trust（`msDS-KeyCredentialLink`） | 対応（DFL／スキーマ 2016 以降） | 対応 | 対応 | 対応 |
| Cloud Kerberos Trust（`AzureADKerberos`） | 対応（更新適用済み DC） | 対応 | 対応 | 対応 |
| SCRIL の NT ハッシュ自動更新（`msDS-ExpirePasswordsOnSmartCardOnlyAccounts`） | 対応（DFL 2016 以降、既定 `False`） | 対応（既定 `False`） | 対応（既定 `False`） | 対応（既定 `False`） |
| 強い証明書マッピング（KB5014754） | 更新プログラム適用後は強制（2022 年 5 月に互換モードで導入、2025 年 2 月に既定で強制、2025 年 9 月 9 日に互換モードへ戻すキーが無効） | 更新プログラム適用後は強制（2022 年 5 月に互換モードで導入、2025 年 2 月に既定で強制、2025 年 9 月 9 日に互換モードへ戻すキーが無効） | 更新プログラム適用後は強制（2022 年 5 月に互換モードで導入、2025 年 2 月に既定で強制、2025 年 9 月 9 日に互換モードへ戻すキーが無効） | 2025 年 2 月以降の更新プログラムを適用した状態で強制 |
| PKINIT の RSA 暗号化鍵配送方式 | 対応（レガシー互換） | 対応（レガシー互換） | 対応（レガシー互換） | **サポートなし**（DH 方式のみ許可。RSA 要求は `KRB_ERROR_GENERIC` で拒否） |
| PKINIT Freshness（RFC 8070） | 対応（ポリシーで構成。既定は未構成） | 対応（ポリシーで構成。既定は未構成） | 対応（ポリシーで構成。既定は未構成） | 対応（ポリシーで構成。既定は未構成） |
| KDC 証明書の暗号強度・アルゴリズム拡張 | RSA 2048 推奨 | RSA 2048 推奨 | RSA 2048 推奨 | 強暗号化・ハードコード暗号の撤廃 |

<a id="ch59-settings-limits" name="ch59-settings-limits"></a>

### 3.6 設定値・既定値・上限の一覧

前提：[2.1節](#ch59-pkinit-flow)〜[3.5節](#ch59-version-diff)

本章で扱う主な属性、OID、レジストリ／ポリシー設定、イベント ID の一覧です。

| 項目 | 識別子・既定値・範囲 | 意味と動作 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| `msDS-KeyCredentialLink` 構文 | `attributeSyntax = 2.5.5.7`、`oMSyntax = 127`、`isSingleValued = False` | WHfB Key Trust の公開鍵ブロブ（`KEY_CREDENTIAL`）を複数値で格納する `DN-Binary` 属性 | [2.3節](#ch59-whfb-key-trust)、[3.1節](#ch59-key-credential-struct) | [2.3.1節](#ch59-observe-keycred-schema) |
| `Key Admins` / `Enterprise Key Admins` | ドメイン RID `526`（Global）／`527`（Universal） | Windows Server 2016 の DC が昇格して PDC エミュレーターのロールを引き継ぐと作成される。`adprep /domainprep` が `msDS-KeyCredentialLink` への書き込み権限を付与する | [2.3節](#ch59-whfb-key-trust) | [2.3.1節](#ch59-observe-keycred-schema) |
| `KDC Authentication` EKU | `1.3.6.1.5.2.3.5` | DC の KDC 証明書に必要な EKU。`Kerberos Authentication` テンプレートが付与 | [2.1節](#ch59-pkinit-flow) | [2.1.2節](#ch59-observe-kerb-template)、[4.3節](#ch59-observe-kdc-events) |
| `Smart Card Logon` EKU | `1.3.6.1.4.1.311.20.2.2` | スマートカード／CBA ユーザー証明書に付与する EKU。KDC は既定でこの EKU を要求する | [2.2節](#ch59-smartcard-requirements) | [2.2.1節](#ch59-observe-smartcard-template) |
| `Kerberos Authentication` の `SubjectNameFlags` | `0x08400000`（`138412032`） | `CT_FLAG_SUBJECT_ALT_REQUIRE_DNS`（`0x08000000`）と `CT_FLAG_SUBJECT_ALT_REQUIRE_DOMAIN_DNS`（`0x00400000`）の論理和 | [2.1節](#ch59-pkinit-flow) | [2.1.2節](#ch59-observe-kerb-template) |
| `SmartcardLogon` の `SubjectNameFlags` | `0x82000000`（`-2113929216`） | `CT_FLAG_SUBJECT_REQUIRE_DIRECTORY_PATH`（`0x80000000`）と `CT_FLAG_SUBJECT_ALT_REQUIRE_UPN`（`0x02000000`）の論理和 | [2.2節](#ch59-smartcard-requirements) | [2.2.1節](#ch59-observe-smartcard-template) |
| `UF_SMARTCARD_REQUIRED`（SCRIL） | `userAccountControl` ビット `0x40000`（`262144`） | 対話型ログオンにスマートカードを必須化し、NT ハッシュをランダム値へ置換 | [2.5節](#ch59-ntlm-dpapi-scril)、[3.4節](#ch59-scril-rotation) | [4.3節](#ch59-observe-kdc-events) |
| `msDS-ExpirePasswordsOnSmartCardOnlyAccounts` | ブール値（既定 `False`、DFL 2016 以降） | `True` にすると SCRIL アカウントのランダム NT ハッシュをパスワード最大有効期間で自動更新 | [3.4節](#ch59-scril-rotation) | — |
| `msDS-OIDToGroupLink` | `CN=OID` 配下の `msPKI-Enterprise-Oid` 属性 | AMA で証明書の発行ポリシー OID をユニバーサルセキュリティグループ SID へ写像 | [3.3節](#ch59-ama) | — |
| KDC System イベント `29` / `19` | `Microsoft-Windows-Kerberos-Key-Distribution-Center` | `19`（Error）は、スマートカード ログオンの試行に対し KDC に適切な証明書がなく PKINIT を使えないことを示し、`29`（Warning）は同じ時刻に記録される | [2.1節](#ch59-pkinit-flow) | [4.3節](#ch59-observe-kdc-events) |
| クライアントサービス `SCardSvr` / `ScPolicySvc` | 既定：`Stopped` / `Manual` | スマートカードリーダーとの通信とカード抜去時のポリシーを処理する Windows サービス | [2.2節](#ch59-smartcard-requirements) | [4.2節](#ch59-observe-client-state) |

<a id="ch59-hands-on" name="ch59-hands-on"></a>

## 4. 実機で確かめる：クライアント状態・KDC イベント比較と障害切り分け

<a id="ch59-ho-tools" name="ch59-ho-tools"></a>

### 4.1 道具、権限、環境構成と注意

実機確認では、単一ドメイン `ad.example.com`（NetBIOS 名 `AD`）上の、ドメイン コントローラーとクライアント端末の2台を使います（[図59-11](#figure-59-passwordless-public-key-auth-12)）。

<a id="figure-59-passwordless-public-key-auth-12" name="figure-59-passwordless-public-key-auth-12"></a>

![図59-11 実機確認環境の構成と役割分担](../images/59-passwordless-public-key-auth-12.png)

**図59-11**　実機確認環境の構成と役割分担

[図59-11](#figure-59-passwordless-public-key-auth-12)の各マシンの役割と、本章のコマンドを実行する権限の前提を次の表に整理します。

| 役割 | OS | 第4部での確認対象と必要権限 |
| --- | --- | --- |
| ドメイン コントローラー（AD DS／KDC） | Windows Server 2025 | System ログの KDC イベント 19・29、KDC 証明書・SCRIL 比較（管理者権限の PowerShell） |
| クライアント端末（ドメイン参加） | Windows 11 | `dsregcmd /status`、`SCardSvr`／`ScPolicySvc` サービス状態の基準値と切替後比較（一般ユーザーまたは管理者 PowerShell） |

4.2節と 4.3節前半の KDC ログ確認は構成とログを読み取るだけで、AD オブジェクト、レジストリ、サービス設定を変更しません。4.3節後半の SCRIL の ON／OFF 比較では検証専用の試験用[組織単位](../GLOSSARY.md#term-ou)（OU）とユーザーを作成して属性を切り替えるため、本番アカウントでは実行しないでください。作成した試験用ユーザーと OU は、スクリプトの `finally` ブロックが最後に削除します。本番環境で `msDS-ExpirePasswordsOnSmartCardOnlyAccounts` や SCRIL を適用する際は、事前に DPAPI バックアップと復元手順を確保してください。

<a id="ch59-observe-client-state" name="ch59-observe-client-state"></a>

### 4.2 クライアントの dsregcmd /status とスマートカード関連サービスを確認する

クライアント端末で、`dsregcmd /status` による参加状態・WHfB 鍵（`NgcSet`）の有無と、スマートカード関連サービス（`SCardSvr`・`ScPolicySvc`）の起動状態を確認してください（[2.2節](#ch59-smartcard-requirements)、[2.4節](#ch59-cloud-kerberos-fido2)）。サービス状態は管理ツールの `services.msc` でも確認でき、以下の PowerShell コマンドで参加状態とまとめて取得できます。

```powershell
dsregcmd /status | Select-String 'AzureAdJoined|DomainJoined|NgcSet|WamDefaultSet|KerberosTopLevelNames' -Context 0,1
Get-Service SCardSvr,ScPolicySvc | Format-Table Name,DisplayName,Status,StartType -AutoSize
```

<a id="ch59-screen-verify-57-06" name="ch59-screen-verify-57-06"></a>

![画面59-5 クライアント端末の dsregcmd /status とスマートカード サービス状態](../images/captures/VERIFY-59-06.png)

**画面59-5**　クライアント端末の `dsregcmd /status` とスマートカード サービス状態

[画面59-5](#ch59-screen-verify-57-06)の `dsregcmd /status` と `SCardSvr`・`ScPolicySvc` の出力から読み取れる状態は次のとおりです。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `AzureAdJoined` / `DomainJoined` | `NO` / `YES` | オンプレミス AD DS のみに参加し、Hybrid Entra Join が未構成の端末。Cloud Kerberos Trust やクラウド連携 WHfB はこの状態では動かない |
| `NgcSet` / `WamDefaultSet` | `NO` / `NO` | 現在のユーザーセッションに WHfB の NGC 鍵が構成されていない状態。WHfB をセットアップ済みの端末では `NgcSet : YES` へ変わる |
| `SCardSvr`（`Smart Card`） | `Stopped` / `Manual` | スマートカードリーダー未接続時の既定状態。リーダー接続やスマートカード ログオン開始時にオンデマンドで起動する |
| `ScPolicySvc`（`Smart Card Removal Policy`） | `Stopped` / `Manual` | カード抜去時の自動ロック／ログオフを制御するサービス。抜去ポリシーを強制する端末では自動起動へ構成する |

[画面59-5](#ch59-screen-verify-57-06)のように `AzureAdJoined : NO`・`NgcSet : NO` の状態は、純粋なオンプレミス AD DS 参加直後の基準値です。Hybrid Entra Join と WHfB ポリシーを展開した端末では、`AzureAdJoined : YES` かつ `NgcSet : YES` へ切り替わり、Cloud Kerberos Trust を構成した環境では同じ `dsregcmd /status` の `SSO State` に `OnPremTgt : YES` が現れます。スマートカード運用を導入する場合は、リーダー接続後に `SCardSvr` が `Running` へ移ることと、`certutil -scinfo` でカード内の証明書チェーンが正常に読み取れることを合わせて確認してください。

<a id="ch59-observe-kdc-events" name="ch59-observe-kdc-events"></a>

### 4.3 KDC の System ログでイベント 19 と 29 を確認する（EKU あり／なしの比較）

DC に適切な KDC 証明書がない状態で PKINIT が要求されると、DC の `System` ログに `Microsoft-Windows-Kerberos-Key-Distribution-Center` ソースのイベントが記録されます（[2.1節](#ch59-pkinit-flow)）。イベントビューアーの `Windows Logs` → `System`（Windows ログ → システム）の XML フィルター、および PowerShell の `Get-WinEvent -FilterXPath` で共通して使える XPath 1.0 式は次のとおりです。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[Provider[@Name='Microsoft-Windows-Kerberos-Key-Distribution-Center'] and (EventID=19 or EventID=29)]]
```

<a id="ch59-screen-verify-57-05" name="ch59-screen-verify-57-05"></a>

![画面59-6a イベントビューアーで見た KDC の System ログのイベント 19・29 一覧](../images/captures/VERIFY-59-05.png)

**画面59-6a**　イベントビューアーで見た KDC の `System` ログのイベント 19・29 一覧

<a id="ch59-screen-verify-57-05-prop" name="ch59-screen-verify-57-05-prop"></a>

![画面59-6b イベントビューアーで見た KDC イベント 19 のプロパティ（全般タブ）](../images/captures/VERIFY-59-05-prop.png)

**画面59-6b**　イベントビューアーで見た KDC イベント 19 のプロパティ（全般タブ）

[画面59-6a](#ch59-screen-verify-57-05)と[画面59-6b](#ch59-screen-verify-57-05-prop)の読み方は次のとおりです。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| イベント `19` | `Error`（`2026/11/30 14:03:24`） | スマートカード ログオンが試みられたが、KDC に適切な証明書がなく PKINIT を使えないことを示す（画面59-6b の本文） |
| イベント `29` | `Warning`（イベント 19 と同時刻） | イベント 19 と同じ時刻に Warning として記録されている（画面59-6a） |

複数の DC のログを集めたり件数を集計したりする場合は、同じ XPath を PowerShell の `Get-WinEvent` に渡して取得できます。

```powershell
Get-WinEvent -LogName 'System' -FilterXPath "*[System[Provider[@Name='Microsoft-Windows-Kerberos-Key-Distribution-Center'] and (EventID=19 or EventID=29)]]" -MaxEvents 5 | Select-Object TimeCreated,Id,LevelDisplayName | Format-Table -AutoSize
```

動作は、**KDC 証明書の `KDC Authentication` EKU の有無（ON／OFF）**と、**アカウント属性 `SCRIL`（`UF_SMARTCARD_REQUIRED`）の ON／OFF** で、次の表のように変わります。

| 比較軸 | OFF（未構成・欠如） | ON（構成済み・有効） | 確認に使う値・ログ |
| --- | --- | --- | --- |
| DC の `KDC Authentication` EKU（`1.3.6.1.5.2.3.5`） | WHfB やドメイン未参加端末の PKINIT が失敗し、DC の `System` ログに Event 29（Warning）・Event 19（Error）が記録される | DC が KDC 証明書で `PA-PK-AS-REP` に署名し、DH 鍵合意を経て TGT＋PAC を発行する | DC の `certutil -store My` と `System` ログ（Event 19・29） |
| ユーザーの `SCRIL`（`userAccountControl` `0x40000`） | `SmartcardLogonRequired` が `False`（`userAccountControl` は `512`＝`0x200`）。パスワードによるネットワークログオンが成功し、Security ログにイベント `4768`（`Status=0x0`）が記録される | `SmartcardLogonRequired` が `True`（`userAccountControl` に `0x40000` が加算され `262656`＝`0x40200`）。設定時点で AD が NT ハッシュをランダム値へ置換し `unicodePwd` の複製メタデータバージョンが進む（**`PasswordLastSet`／`pwdLastSet` は変化しない**）。パスワードによるネットワークログオンは Security ログのイベント `4625`（`Status=0xC000006E`、`SubStatus=0xC00002FA`、`STATUS_SMARTCARD_LOGON_REQUIRED`、Win32 エラー `0x8009033E`）で拒否される。`msDS-ExpirePasswordsOnSmartCardOnlyAccounts = True` と併用するとハッシュが定期更新される | `Get-ADUser`・`Get-ADReplicationAttributeMetadata`（`unicodePwd`／`pwdLastSet`）および Security ログのイベント `4625`（`SubStatus=0xC00002FA`） |

#### 4.3.1 SCRIL の ON／OFF による属性・複製メタデータとパスワードログオン結果の比較

Windows Server 2025 の DC 上で検証専用アカウント `u-scril01` を作成し、SCRIL（`Set-ADUser -SmartcardLogonRequired $true`）を有効化します。有効化の前後で、（1）`SmartcardLogonRequired`・`userAccountControl`・`PasswordLastSet`、（2）`pwdLastSet` と `unicodePwd` の複製メタデータバージョン、（3）パスワードを用いたネットワークログオン（`LogonUser`、LogonType `3`）の成否と Security ログ（イベント `4768`・`4625`）を比べます。

> [!WARNING]
> 本手順は、`$parentOu` で指定した OU の下に試験用の OU と検証専用ユーザーを一時作成し、パスワードによるログオン失敗イベント（`4625`）を発生させます。本番のドメインでは実行しないでください。作成した OU とユーザーは、スクリプトの `finally` ブロックが最後に削除します。

```powershell
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Win32Logon {
    [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    public static extern bool LogonUser(string u, string d, string p, int lt, int lp, out IntPtr tok);
    [DllImport("kernel32.dll")]
    public static extern bool CloseHandle(IntPtr h);
}
'@

$t0 = Get-Date
$parentOu = 'OU=Tests,DC=ad,DC=example,DC=com'
$ouDn = "OU=ch59h31,$parentOu"
$userName = 'u-scril01'
$domain = 'ad.example.com'
$pw = (-join ((48..57 + 65..90 + 97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ })) + 'aA1!'

function Show-ScrilState {
    $adUser = Get-ADUser $userName -Properties SmartcardLogonRequired, userAccountControl, PasswordLastSet
    $adUser | Select-Object SmartcardLogonRequired, userAccountControl,
        @{ Name = 'uac (hex)'; Expression = { '0x{0:x}' -f $_.userAccountControl } },
        PasswordLastSet | Format-Table -AutoSize
    Get-ADReplicationAttributeMetadata -Object $adUser.DistinguishedName -Server dc01 |
        Where-Object AttributeName -in 'pwdLastSet', 'unicodePwd' |
        Select-Object AttributeName, Version, LastOriginatingChangeTime | Format-Table -AutoSize
}

function Test-PwNetworkLogon {
    $tok = [IntPtr]::Zero
    $ok = [Win32Logon]::LogonUser($userName, $domain, $pw, 3, 0, [ref]$tok)
    if ($ok) {
        [void][Win32Logon]::CloseHandle($tok)
        'password network logon: SUCCEEDED'
    } else {
        'password network logon: REJECTED (Win32 error 0x{0:X8})' -f [Runtime.InteropServices.Marshal]::GetLastWin32Error()
    }
}

try {
    New-ADOrganizationalUnit -Name 'ch59h31' -Path $parentOu -ProtectedFromAccidentalDeletion $false
    New-ADUser -Name $userName -Path $ouDn -AccountPassword (ConvertTo-SecureString $pw -AsPlainText -Force) -Enabled $true
    Start-Sleep -Seconds 5

    '### SCRIL OFF'
    Show-ScrilState
    Test-PwNetworkLogon

    '### Set-ADUser -SmartcardLogonRequired $true'
    Set-ADUser -Identity $userName -SmartcardLogonRequired $true
    Start-Sleep -Seconds 2
    Show-ScrilState
    Test-PwNetworkLogon

    Start-Sleep -Seconds 3
    Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4625, 4768, 4771, 4776; StartTime = $t0 } |
        Where-Object Message -match $userName |
        Select-Object TimeCreated, Id, @{ Name = 'Data'; Expression = {
            $d = @{}
            ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
            ('Status', 'SubStatus', 'ResultCode', 'LogonType', 'AuthenticationPackageName' |
                Where-Object { $d[$_] } | ForEach-Object { "$_=$($d[$_])" }) -join ' '
        } } | Format-Table -AutoSize -Wrap
}
finally {
    Remove-ADUser -Identity $userName -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ouDn -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch59-screen-verify-59-20" name="ch59-screen-verify-59-20"></a>

![画面59-7 SCRIL の有効化前後における userAccountControl・unicodePwd 複製メタデータとパスワードログオン拒否（4625 SubStatus=0xC00002FA）の比較](../images/captures/VERIFY-59-20.png)

**画面59-7**　SCRIL の有効化前後における `userAccountControl`・`unicodePwd` 複製メタデータとパスワードログオン拒否（`4625` `SubStatus=0xC00002FA`）の比較

[画面59-7](#ch59-screen-verify-59-20)から読み取れる SCRIL の ON／OFF の変化は次のとおりです。

| 確認する項目 | SCRIL OFF（初期状態） | SCRIL ON（`-SmartcardLogonRequired $true` 適用後） | 読み方 |
| --- | --- | --- | --- |
| `SmartcardLogonRequired` / `userAccountControl` | `False` / `512`（`0x200`） | `True` / `262656`（`0x40200`） | `UF_SMARTCARD_REQUIRED` ビット（`0x40000`＝`262144`）が加算される |
| `PasswordLastSet` / `pwdLastSet` メタデータ | `2026/12/03 5:29:04` / `Version 2` | `2026/12/03 5:29:04` / `Version 2`（変化なし） | SCRIL 有効化だけでは `pwdLastSet`（`PasswordLastSet`）は更新されない |
| `unicodePwd` 複製メタデータ | `Version 2`（`5:29:04`） | **`Version 3`（`5:29:22`）** | `PasswordLastSet` を変えないまま、AD 内部で NT ハッシュ（`unicodePwd`）がランダム値へ書き換わっている |
| パスワードネットワークログオンと Security ログ | `SUCCEEDED`（イベント `4768` `Status=0x0`） | `REJECTED`（Win32 `0x8009033E`、イベント `4625` `Status=0xc000006e` / **`SubStatus=0xc00002fa`**、`LogonType=3`、`Negotiate`） | `0xC00002FA` は `STATUS_SMARTCARD_LOGON_REQUIRED` を示し、パスワードによるログオンが拒否される |

運用で監視するときは、SCRIL を有効化しても `PasswordLastSet` の日時自体は変わらないため、NT ハッシュが確実にランダム値へ置換されたかは `Get-ADReplicationAttributeMetadata` の `unicodePwd` バージョン（`2 → 3`）で確かめます。また、パスワードログオン拒否を Security ログで検索する際は、イベント `4625` の `Status=0xC000006E` かつ `SubStatus=0xC00002FA`（`STATUS_SMARTCARD_LOGON_REQUIRED`）を指標にします。なお、`0xC0000380` はスマートカード PIN 誤り（`STATUS_SMARTCARD_WRONG_PIN`）のコードであり、SCRIL によるパスワード拒否とは異なります。

<a id="ch59-diagnostics" name="ch59-diagnostics"></a>

### 4.4 パスワードレス認証が失敗した段階を切り分ける手順

公開鍵認証やパスワードレスサインインが失敗したときは、認証モデルを特定したうえで次の順に切り分けてください。

1. **モデルとクライアントの状態を調べる**：端末で `dsregcmd /status` を実行し、`DomainJoined`・`AzureAdJoined`・`NgcSet`・`OnPremTgt` の値を見ます。Cloud Kerberos Trust で `OnPremTgt : YES` にもかかわらず社内共有へ接続できない場合は、書き込み可能 DC への到達性と `AzureADKerberos` の PRP 拒否を調べます（[第73章 3.2節](73-hybrid-identity-entra-connect.md#ch73-hybrid-diagnostics)）。
2. **DC 側の KDC 証明書とイベントを確認する**：DC で `Get-WinEvent -LogName System` を使い、`Microsoft-Windows-Kerberos-Key-Distribution-Center` のイベント `19`・`29`・`39`・`40`・`41` がないか調べます。イベント `29` が出ている場合は、`certutil -store My` で DC に `KerberosAuthentication` テンプレート由来の有効な証明書（`KDC Authentication` EKU 付き）が入っているかを見ます。
3. **CA・NTAuth・CRL の双方からの到達性を確認する**：スマートカードや WHfB Certificate Trust では、`certutil -enterprise -viewstore NTAuth` で発行元 CA が登録されているか調べます。続いて、クライアントと DC の双方で `certutil -verify -urlfetch <証明書.cer>` を実行し、CRL／OCSP の取得失敗がないか確かめます。
4. **強い証明書マッピングと鍵登録を確認する**：証明書信頼でイベント `39`（強い対応付けなし）・`40`（証明書がアカウントより古い）・`41`（SID の不一致）が出ている場合は、証明書の SID 拡張や `altSecurityIdentities` に強い対応付けがあるかを調べます（[第58章 4.7節](58-certificate-account-mapping.md#ch58-mapping-diagnostics)）。WHfB Key Trust では対象ユーザーの `msDS-KeyCredentialLink` に鍵が同期済みかを見ます。
5. **Windows Server 2025 移行後の旧クライアントの失敗を調べる**：非 Windows クライアントや旧スマートカードミドルウェアだけが Windows Server 2025 の DC で `KRB_ERROR_GENERIC` になる場合は、サポートされなくなった RSA 鍵配送方式を使っていないか疑います。パケットキャプチャで、`PA-PK-AS-REQ` の `AuthPack` に `clientPublicValue`（DH のパラメーターと公開値）があるかを見ます。ない場合、クライアントは RSA 鍵配送を要求しています。

<a id="ch59-summary" name="ch59-summary"></a>

## まとめ

公開鍵によるパスワードレス認証は、秘密鍵をハードウェアの外へ出さないことで初期認証への攻撃を防ぎ、標準の Kerberos の TGT と PAC を使う認可につなげます。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 公開鍵による初期認証ではクライアントと KDC が何を相互に検証するか | クライアントは秘密鍵で署名した `PA-PK-AS-REQ` を送り、KDC は証明書または登録済み公開鍵を検証したうえで `KDC Authentication` EKU を持つ KDC 証明書で応答へ署名し、DH 鍵合意（Windows Server 2025 では RSA 鍵配送をサポートしない）で応答鍵を導出します。 | [2.1 RFC 4556 の PKINIT と Microsoft 拡張（MS-PKCA）の動作](#ch59-pkinit-flow)、[3.2 PKINIT 鍵配送方式（DH 対 RSA）と PKINIT Freshness（RFC 8070）](#ch59-dh-rsa-freshness) |
| スマートカードや仮想スマートカードのログオンが成立するための4条件は何か | ユーザー証明書の `Smart Card Logon` EKU（KDC のポリシーで EKU なしを許可した場合を除く）、発行 CA の `NTAuthCertificates` 登録、クライアントと DC 双方からの CRL／OCSP 到達性、強い証明書マッピングの4つすべてがそろう必要があります。 | [2.2 スマートカードおよび仮想スマートカード ログオンの成立条件](#ch59-smartcard-requirements) |
| WHfB Key Trust の管理と攻撃面はどこにあるか | `msDS-KeyCredentialLink`（`DN-Binary` 構文 `2.5.5.7`、`KEY_CREDENTIAL` 構造体）へ公開鍵を書き込める主体は対象アカウントの TGT を取得できるため、`Key Admins`／`Enterprise Key Admins` や `GenericWrite` の権限管理不備が Shadow Credentials につながります。 | [2.3 Windows Hello for Business の Key Trust と msDS-KeyCredentialLink](#ch59-whfb-key-trust)、[3.1 KEY_CREDENTIAL バイナリ構造（MS-ADTS 2.2.20）の内部仕様](#ch59-key-credential-struct) |
| ハイブリッド環境で Cloud Kerberos Trust が WHfB と FIDO2 をどう統一するか | Entra ID が `AzureADKerberos` 共有鍵で署名した部分 TGT を発行し、書き込み可能 DC が RODC 相当の PRP 判定を経て完全な TGT と PAC へ交換するため、クライアント PKI も鍵の書き戻し同期も不要になります。 | [2.4 Cloud Kerberos Trust による WHfB と FIDO2 セキュリティ キーの統一](#ch59-cloud-kerberos-fido2) |
| パスワードレス後の NTLM・DPAPI 互換と SCRIL はどう動くか | PKINIT では KDC が暗号化 NTOWF を `PAC_CREDENTIAL_INFO` で返すことで互換が保たれます（Cloud Kerberos Trust の部分 TGT には `PAC_CREDENTIAL_INFO` がなく、NTLM のリソースへの SSO には応答できる更新済みの DC が要ります）。SCRIL（`0x40000`）設定時はランダム化された NT ハッシュが残るため、DFL 2016 以降で自動更新を有効にする必要があります。 | [2.5 パスワードレス認証が NTLM と DPAPI に与える影響と SCRIL](#ch59-ntlm-dpapi-scril)、[3.4 SCRIL と msDS-ExpirePasswordsOnSmartCardOnlyAccounts によるハッシュ更新](#ch59-scril-rotation) |

<a id="ch59-related" name="ch59-related"></a>

関係する章は次のとおりです。

- Kerberos の AS／TGS 交換、PAC の署名構造、PKINIT の位置付け：[第31章 3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims)
- NTLM 認証の仕組みとレガシー互換経路：[第32章](32-ntlm-authentication.md#ch32-overview)
- Winlogon、資格情報プロバイダー、LSA でのログオンセッション作成：[第33章](33-interactive-logon.md#ch33-overview)
- 証明書テンプレート、チェーン検証、CRL／OCSP の公開と取得：[第57章](57-certificate-services.md#ch57-overview)
- KB5014754 の強い証明書マッピング（SID 拡張・`altSecurityIdentities`）：[第58章 3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline)
- `msDS-KeyCredentialLink` 書き込み権限を悪用する Shadow Credentials の検知と防御：[第62章 4.7節](62-security-attacks-defense-tier-model.md#ch62-observe-keycredentiallink-acl)
- `AzureADKerberos` の構築、PRP による特権保護、部分 TGT 交換の切り分け：[第73章 2.6節](73-hybrid-identity-entra-connect.md#ch73-cloud-kerberos-trust)

認証を公開鍵へ移行しても、特権アカウントの運用経路が守られていなければ、管理端末やサーバー経由の侵害を防ぎ切れません。[第60章](60-privileged-access.md#ch60-overview)では、管理端末の分離、Just-In-Time（[JIT](../GLOSSARY.md#term-jit)）、[Just Enough Administration](../GLOSSARY.md#term-jea)（JEA）、Protected Users による特権アクセスの保護の仕組みを扱います。

<a id="ch59-references" name="ch59-references"></a>

## 参考資料

- [1] <a id="ch59-ref-1" name="ch59-ref-1"></a>Microsoft Learn, `[MS-PKCA]: Public Key Cryptography for Initial Authentication (PKINIT) in Kerberos Protocol`, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/d0cf1763-3541-4008-a75f-a577fa5e8c5b
- [2] <a id="ch59-ref-2" name="ch59-ref-2"></a>Microsoft Learn, `[MS-KILE]: Kerberos Protocol Extensions`, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-kile/2a32282e-dd48-4ad9-a542-609804b02cc9
- [3] <a id="ch59-ref-3" name="ch59-ref-3"></a>Microsoft Learn, `What's new in Windows Server 2025`, https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025
- [4] <a id="ch59-ref-4" name="ch59-ref-4"></a>Microsoft Learn, `Passwordless authentication options for Microsoft Entra ID`, https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-passwordless
- [5] <a id="ch59-ref-5" name="ch59-ref-5"></a>Microsoft Learn, `How Windows Hello for Business works - Authentication`, https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/hello-how-it-works-authentication
- [6] <a id="ch59-ref-6" name="ch59-ref-6"></a>Microsoft Learn, `Windows Hello for Business Cloud Kerberos trust deployment guide`, https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/deploy/hybrid-cloud-kerberos-trust
- [7] <a id="ch59-ref-7" name="ch59-ref-7"></a>Microsoft Learn, `Smart card architecture in Windows`, https://learn.microsoft.com/en-us/windows/security/identity-protection/smart-cards/smart-card-architecture
- [8] <a id="ch59-ref-8" name="ch59-ref-8"></a>Microsoft Learn, `Authentication Mechanism Assurance for Active Directory Domain Services`, https://learn.microsoft.com/en-us/windows-server/security/credentials-protection-and-management/authentication-mechanism-assurance
- [9] <a id="ch59-ref-9" name="ch59-ref-9"></a>IETF, `RFC 4556: Public Key Cryptography for Initial Authentication in Kerberos (PKINIT)`, https://www.rfc-editor.org/rfc/rfc4556
- [10] <a id="ch59-ref-10" name="ch59-ref-10"></a>Microsoft Learn, `Credential Guard considerations and known issues (PKINIT RSA key delivery)`, https://learn.microsoft.com/en-us/windows/security/identity-protection/credential-guard/considerations-known-issues
- [11] <a id="ch59-ref-11" name="ch59-ref-11"></a>Microsoft Support, `KB5014754: Certificate-based authentication changes on Windows domain controllers`, https://support.microsoft.com/help/5014754
- [12] <a id="ch59-ref-12" name="ch59-ref-12"></a>Microsoft Learn, `[MS-ADTS]: 2.2.20 KEYCREDENTIALLINK_BLOB and KEYCREDENTIALLINK_ENTRY`, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/a99409ea-4982-4f72-b7ef-8596013a36c7
- [13] <a id="ch59-ref-13" name="ch59-ref-13"></a>Microsoft Learn, `Active Directory security groups (Key Admins and Enterprise Key Admins)`, https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-security-groups
- [14] <a id="ch59-ref-14" name="ch59-ref-14"></a>Microsoft Learn, `Enable passwordless security key sign-in to on-premises resources`, https://learn.microsoft.com/en-us/entra/identity/authentication/howto-authentication-passwordless-security-key-on-premises
- [15] <a id="ch59-ref-15" name="ch59-ref-15"></a>Microsoft Learn, `[MS-ADA2]: Attribute msDS-ExpirePasswordsOnSmartCardOnlyAccounts`, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-ada2/1ba3e699-77ab-4ba6-9d70-74616b1e11d4
- [16] <a id="ch59-ref-16" name="ch59-ref-16"></a>Microsoft Learn, `Smart card required for interactive logon (SCRIL) and automatic NTLM secret rolling`, https://learn.microsoft.com/en-us/windows/security/identity-protection/smart-cards/smart-card-windows-logon
- [17] <a id="ch59-ref-17" name="ch59-ref-17"></a>IETF, `RFC 8070: Public Key Cryptography for Initial Authentication in Kerberos (PKINIT) Freshness Extension`, https://www.rfc-editor.org/rfc/rfc8070
- [18] <a id="ch59-ref-18" name="ch59-ref-18"></a>Microsoft Learn, `[MS-CRTD]: msPKI-Certificate-Name-Flag Attribute`, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-crtd/1192823c-d839-4bc3-9b6b-fa8c53507ae1
- [19] <a id="ch59-ref-19" name="ch59-ref-19"></a>Microsoft Learn, `[MS-PKCA]: Appendix A: Product Behavior`（Note 20：Windows Server 2025 KDC における RFC 4556 §3.2.3.2 Public Key Encryption 非サポートと `KRB_ERROR_GENERIC` 返却）, https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pkca/eb360f66-86ed-4231-beb9-a66814003513

[前の章：第58章](58-certificate-account-mapping.md)｜[目次](../README.md#章一覧)｜[次の章：第60章](60-privileged-access.md)
