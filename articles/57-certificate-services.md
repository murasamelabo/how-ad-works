# Active Directory Certificate Services の仕組み

[前の章：第56章](56-group-policy-preferences.md)｜[目次](../README.md#章一覧)｜[次の章：第58章](58-certificate-account-mapping.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 です。Windows Server 2016、2019、2022 と現行 Windows クライアントでの違いも扱います。

<a id="ch57-key-points" name="ch57-key-points"></a>

**この章のキーポイント**

- [Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）は標準の X.509 公開鍵基盤（PKI）の上に、[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）のテンプレート、自動登録、信頼配布を重ねて大規模な証明書ライフサイクルを管理します。
- 証明書を発行するかは[認証局](../GLOSSARY.md#term-ca)（CA）が判定します。発行された証明書を受け入れるかは、利用側が証明書のチェーンや失効情報に基づいて判定します。
- テンプレートを使う発行には、テンプレートと CA の両方で申請するための権限が必要になります。CA 自身がテンプレートを読み取れ、発行対象にしていることも条件です。
- CA に失効を登録した時点と、利用側が新しい失効情報を取得する時点には時間差があります。CA を移行するときも、発行済みの証明書が参照する公開先（AIA・[CDP](../GLOSSARY.md#term-cdp)・[OCSP](../GLOSSARY.md#term-ocsp) の URL）を、移行後も引き続き提供します。

**目次**

- [1. 概要：Active Directory Certificate Services とは何か、AD 統合と分散検証のメリット](#ch57-overview)
  - [1.1 Active Directory Certificate Services とは何か](#ch57-overview-3216dfd)
  - [1.2 AD 統合による自動配布と署名チェーンの分散検証のメリット](#ch57-overview-6982980)
  - [1.3 全体像](#ch57-overview-0963114)
- [2. 基本：AD CS を成り立たせる仕組み](#ch57-basics)
  - [2.1 証明書サービスの役割と CA の構成](#ch57-ca-architecture)
  - [2.2 証明書テンプレートと証明書の拡張](#ch57-certificate-templates)
  - [2.3 申請から発行までの流れ](#ch57-issuance-flow)
  - [2.4 登録の経路と証明書の更新](#ch57-enrollment-renewal)
  - [2.5 CA の階層と証明書チェーン](#ch57-chain-of-trust)
  - [2.6 失効と CRL](#ch57-revocation-crl)
  - [2.7 OCSP と失効情報の公開先](#ch57-ocsp-publication)
  - [2.8 鍵の保護と CA の回復](#ch57-key-and-ca-recovery)
  - [2.9 状態の確認に使う値とコマンド](#ch57-observations)
- [3. 詳細：AD CS を支える内部の構造と仕様](#ch57-details)
  - [3.1 役割サービスと CA の内部の構成](#ch57-role-services)
  - [3.2 CA と AD DS に残る記録](#ch57-ca-records)
  - [3.3 通信の経路と権限の境界](#ch57-transport-permissions)
  - [3.4 2025〜2026年の変更](#ch57-platform-changes)
  - [3.5 設定値・既定値・上限の一覧](#ch57-settings-limits)
- [4. 実機で確かめる：AD CS の動作と設定による違い](#ch57-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch57-ho-tools)
  - [4.2 管理ツールとコマンドで証明書を申請し発行結果を確認する](#ch57-ho-entry)
  - [4.3 発行済み証明書と CA 証明書の拡張を比較する](#ch57-observe-certificate-templates)
  - [4.4 自動登録ポリシー適用前後の証明書ストアを確認する](#ch57-observe-enrollment-renewal)
  - [4.5 保留になった申請の処理結果を確認する](#ch57-observe-issuance-flow)
  - [4.6 ベース CRL とデルタ CRL の失効情報を確認する](#ch57-observe-revocation-crl)
  - [4.7 OCSP の状態と失効情報の公開先を確認する](#ch57-observe-ocsp-publication)
  - [4.8 CA の監査記録を有効化前後で確認する](#ch57-observe-ca-records)
  - [4.9 申請から失効までの CA の記録を確認する](#ch57-ca-records-4a1f62c)
  - [4.10 証明書の申請に使われた通信を確認する](#ch57-observe-transport-permissions)
  - [4.11 証明書の発行や検証が止まった段階を確認する](#ch57-certificate-diagnostics)
- [まとめ](#ch57-summary)
- [参考資料](#ch57-references)

<a id="ch57-overview" name="ch57-overview"></a>

## 1. 概要：Active Directory Certificate Services とは何か、AD 統合と分散検証のメリット

<a id="ch57-overview-3216dfd" name="ch57-overview-3216dfd"></a>

### 1.1 Active Directory Certificate Services とは何か

AD CS は、X.509 公開鍵証明書の発行・更新・失効と信頼配布を AD DS と連携して管理する Windows Server の役割です[[2]](#ch57-ref-2)。自動登録ポリシーの配布には[グループポリシー](../GLOSSARY.md#term-group-policy)（[第42章 2.5節](42-core-group-policy.md#ch42-processing-triggers)）が前提になります。

標準 PKI（X.509、RFC 5280・RFC 6960 など）は、証明書の形式・チェーン検証・失効確認の手順を定めます[[30]](#ch57-ref-30)[[31]](#ch57-ref-31)。また、[Kerberos](../GLOSSARY.md#term-kerberos) で証明書認証を行う拡張は Public Key Cryptography for Initial Authentication in Kerberos（[PKINIT](../GLOSSARY.md#term-pkinit)、RFC 4556）で定義されます。AD CS はその上に、AD 統合 CA・[証明書テンプレート](../GLOSSARY.md#term-certificate-template)・自動登録・`NTAuthCertificates` による認証 CA の許可といったドメイン連携層を重ねています[[3]](#ch57-ref-3)[[13]](#ch57-ref-13)。

| 層 | 役割 | 主な要素 |
| --- | --- | --- |
| 標準 PKI（X.509 / RFC 5280・6960） | 証明書の形式、署名チェーンの検証、失効情報の形式と問い合わせ手順を定める | X.509 証明書拡張（Basic Constraints、拡張キー使用法（EKU）、サブジェクト代替名（SAN）、機関情報アクセス（AIA）、CRL 配布ポイント（CDP））、ベース／デルタ[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）、オンライン証明書状態プロトコル（OCSP） |
| AD CS の AD 統合層 | ドメイン内の大量の端末・ユーザーへ発行ポリシーと信頼情報を自動配布し、AD 認証へ接続する | エンタープライズ CA、構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）の `Public Key Services`、証明書テンプレート、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）自動登録、`NTAuthCertificates`、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）拡張 |

AD CS の運用では、CA が発行と失効の記録を行う範囲と、利用側や認証基盤が決める範囲を分けて捉えます[[2]](#ch57-ref-2)。

| 保証すること | 保証しないこと |
| --- | --- |
| テンプレートと権限条件を満たした申請に対して、CA の秘密鍵で証明書へ署名し発行・失効履歴を記録すること | 発行した証明書を利用側のアプリケーションやサービスが自動的に受け入れること |
| 既定の申請で公開鍵に署名すること（秘密鍵は申請者側で生成・保持し、明示的な鍵アーカイブ設定時のみ暗号化して CA へ預ける） | 既定の構成で CA データベースに全利用者の秘密鍵を保管すること |
| 新規発行する証明書へ最新の公開先（AIA・CDP・OCSP）や拡張を埋め込むこと | CA の設定変更や失効登録を、発行済みの証明書や利用側のキャッシュへ即時反映すること |

AD CS の仕組みは、次の場面で必要になります。

- 運用：自動登録や更新が止まった原因を切り分ける、CRL／OCSP 公開先の障害から復旧する、CA 証明書を更新する
- セキュリティ：テンプレートの権限やサブジェクト指定フラグの誤設定（ESC1 相当など）を点検し、CA 監査ログから発行・失効を追跡する
- 移行と回復：既存証明書が依存する公開先 URL と旧鍵世代を維持したまま、CA サーバーを移行・復元する

<a id="ch57-overview-6982980" name="ch57-overview-6982980"></a>

### 1.2 AD 統合による自動配布と署名チェーンの分散検証のメリット

企業ネットワークの PKI には、数千から数万の端末・ユーザーへ人手を介さずに証明書を配布・更新できることと、発行権限をディレクトリ上の主体とグループで統制できることが求められます[[2]](#ch57-ref-2)[[3]](#ch57-ref-3)[[5]](#ch57-ref-5)。さらに、通信のたびに CA へオンライン照会しなくても各サービスが独立して証明書を検証でき、ドメイン認証でのなりすましを防げることも欠かせません。

スタンドアロン CA で 1件ずつ手動申請と承認を行う方式は、権限管理と更新作業が規模に耐えません。反対に、通信のたびに CA 本体へ有効性を問い合わせる集中型の方式は、CA が単一障害点となり遅延も大きくなります。

これに対し AD CS では、構成 NC の `Public Key Services` にテンプレート・公開 CA 一覧・信頼ルート・`NTAuthCertificates` を集約し、エンタープライズ CA と GPO 自動登録で配布・更新を自動化します[[3]](#ch57-ref-3)[[13]](#ch57-ref-13)。検証と失効確認には X.509 の署名チェーンと、CA から分離した公開先（AIA・CRL 配布ポイント（CDP）・Online Responder）を使う非同期・分散検証が用いられます[[19]](#ch57-ref-19)[[30]](#ch57-ref-30)[[33]](#ch57-ref-33)。

ただし、すべての CA をドメイン参加のオンライン構成にする必要はありません。ルート CA の秘密鍵が侵害されると、[フォレスト](../GLOSSARY.md#term-forest)内に限らずその PKI（ルート CA 証明書）を信頼するすべての端末・サービスに影響が及ぶため、2階層以上の設計ではオフラインのスタンドアロンルート CA を置き、日常発行をエンタープライズ下位 CA へ分ける構成が使われます[[5]](#ch57-ref-5)。また、秘密鍵は申請者側で保持する原則に対し、暗号化ファイルシステム（EFS）などのデータ復旧が必要な用途に限って鍵回復エージェント（KRA）によるアーカイブが利用できます[[4]](#ch57-ref-4)。

この方式では、次の5つの課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 発行の認可とテンプレート制御 | どの主体にどの用途の証明書を発行してよいかを正確に統制する | CA の構成区分、証明書テンプレートと3つの独立した[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）条件、ポリシーモジュールによる発行・保留・拒否の判定 |
| 大規模配布と登録経路の多様性 | ドメイン参加端末の自動更新と、ドメイン外端末・ネットワーク機器からの安全な申請を両立する | GPO 自動登録、Distributed Component Object Model（DCOM）/リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）、HTTPS（Certificate Enrollment Policy Web Service（CEP）/Certificate Enrollment Web Service（CES））、Network Device Enrollment Service（NDES）/Simple Certificate Enrolment Protocol（SCEP）、登録エージェント |
| 信頼チェーンと CA 階層の維持 | 利用側が上位 CA まで署名経路をたどり、信頼アンカーへ到達できるようにする | CA 階層とオフラインルート CA、AIA によるチェーン構築、信頼ストアと `NTAuthCertificates` |
| 失効の伝達遅延と公開先の依存 | 失効登録から利用側の検証結果へ反映されるまでの時間差を制御し、既発行証明書の依存先を維持する | ベース CRL とデルタ CRL、Online Responder（OCSP）、AIA/CDP 公開先の運用と維持 |
| 秘密鍵の保護と CA の回復・移行 | 利用者と CA の秘密鍵を守り、障害や移行時にも過去の履歴と失効配信を途切れさせない | 暗号サービスプロバイダー（CSP）/Cryptography API: Next Generation（CNG）・Trusted Platform Module（TPM）/Hardware Security Module（HSM）、鍵アーカイブと KRA、CA データベース・鍵・レジストリ・AD DS 構成の整合的な復元と移行 |

<a id="ch57-overview-0963114" name="ch57-overview-0963114"></a>

### 1.3 全体像

証明書の発行から検証・認可までに関わる5つの独立した判断と、それぞれを行う主体を[図57-1](#figure-57-certificate-services-09)に示します。

<a id="figure-57-certificate-services-09" name="figure-57-certificate-services-09"></a>

![図57-1 証明書による認証が成り立つ5つの判断](../images/57-certificate-services-09.png)

**図57-1**　証明書による認証が成り立つ5つの判断

[図57-1](#figure-57-certificate-services-09)では、発行の可否を CA が、ルート CA の信頼を検証する側が自身の信頼ストアで決めます。失効情報は CA が公開先へ配置したものを検証側が取得し、証明書をどの AD アカウントへ結び付けるかは[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）が、操作を許すかどうかはアプリケーションが決めます。どれか1つでも欠けると認証は成立せず、CA が発行したことと利用側が受け入れることは別の判断です。

<a id="ch57-basics" name="ch57-basics"></a>

## 2. 基本：AD CS を成り立たせる仕組み

<a id="ch57-ca-architecture" name="ch57-ca-architecture"></a>

### 2.1 証明書サービスの役割と CA の構成

証明書は、CA の署名、検証する側の信頼、アカウントとの対応付けがそろって初めて認証に使えます。CA の構成は、Enterprise／Standalone、Root／Subordinate など5つの区分で決まり、運用と発行の動作が変わります。

<a id="ch57-ca-architecture-9c5e19c" name="ch57-ca-architecture-9c5e19c"></a>

#### 2.1.1 証明書サービスが保証するもの、保証しないもの

AD CS は PKI の発行とライフサイクル管理を実装する Windows Server の役割です。CA は主体の公開鍵と識別情報、使用目的、有効期間などを含む証明書へ署名します。証明書を使う側はその署名と信頼経路を検証し、目的に適合するかを判断します。CA が「発行した」という事実と、あるアプリケーションが「受け入れる」という判断は別です。[[2]](#ch57-ref-2)

公開鍵証明書には秘密鍵そのものは含まれません。通常、申請者のコンピューター、スマートカード、TPM（端末に組み込まれた暗号処理チップ）または HSM の暗号プロバイダーが鍵対を生成し、秘密鍵を管理します。CA へ送る標準的な申請は公開鍵と署名された申請情報です。**秘密鍵アーカイブを明示的に構成した申請だけが、暗号化された秘密鍵情報を CA へ送る例外**となります。「CA データベースには全利用者の秘密鍵がある」という理解は誤りです。[[3]](#ch57-ref-3)[[4]](#ch57-ref-4)

AD CS で発行した証明書は、TLS、スマートカードログオン、[EAP-TLS](../GLOSSARY.md#term-eap-tls)、VPN、[IPsec](../GLOSSARY.md#term-ipsec)、コード署名、Secure/Multipurpose Internet Mail Extensions（S/MIME）、暗号化ファイルシステム（EFS）などで使われます。しかし同じ証明書をすべての目的に使えるとは限りません。鍵の能力、Key Usage、EKU、アプリケーションのポリシー、秘密鍵へのアクセス権が一致する必要があります。

鍵の用途によって、組織が求める扱いも変わります。暗号化用の鍵（EFS や S/MIME）は、失うと過去のデータを読めなくなるため、組織が保管して回復できるようにします。一方、認証用の鍵は本人だけが持つことが前提なので、外部に保管できないほうが安全です。1つの鍵を両方の用途に使うと、この2つの要件は両立しません（鍵のアーカイブは[2.8.2節](#ch57-key-and-ca-recovery-e7109fb)）。

標準 PKI（X.509、RFC 5280・RFC 6960 など）が定めるのは、証明書、チェーン、要求、失効情報の形式と手順です。Active Directory と連携する AD CS は、構成オブジェクト、テンプレート、自動登録、アカウント対応付けの強制などの独自の拡張と強制を、その上に加えています。

| 層・領域 | 標準 PKI（X.509 / RFC 5280・RFC 6960・PKINIT など） | Active Directory 証明書サービス（AD CS）の実装と拡張 |
| --- | --- | --- |
| 証明書・拡張・チェーン | X.509 証明書形式、Basic Constraints、Key Usage / EKU、SAN、AIA、CDP、経路検証規則（RFC 5280）[[30]](#ch57-ref-30) | AD DS の構成名前付けコンテキスト（NC）配下 `Public Key Services` による信頼ルート・AIA・CDP のフォレスト配布、テンプレート情報拡張（`1.3.6.1.4.1.311.21.7`）[[39]](#ch57-ref-39) |
| 発行ポリシーと申請経路 | PKCS #10 / Certificate Management over CMS（CMC）形式の要求、SCEP（RFC 8894）[[27]](#ch57-ref-27) | 証明書テンプレート（`pKICertificateTemplate`）、DCOM/RPC（MS-WCCE / MS-ICPR）と CEP／CES、グループポリシーオブジェクト（GPO）による自動登録（`AEPolicy`）[[3]](#ch57-ref-3)[[13]](#ch57-ref-13) |
| 失効情報の配信 | ベース CRL・デルタ CRL（RFC 5280）、OCSP 応答と署名者認可（RFC 6960）[[30]](#ch57-ref-30)[[31]](#ch57-ref-31) | CA の `CRLPublicationURLs`・AD DS の `CDP` コンテナー、Online Responder 役割サービスによる CRL ベース応答[[19]](#ch57-ref-19)[[33]](#ch57-ref-33) |
| ドメイン認証への接続 | PKINIT（RFC 4556）や TLS クライアント証明書認証のプロトコル手順 | `NTAuthCertificates` による認証用発行 CA の許可、セキュリティ識別子（SID）拡張（`1.3.6.1.4.1.311.25.2`）、KB5014754・KB5057784 による[強いマッピング](../GLOSSARY.md#term-strong-certificate-mapping)と NTAuth 検証の強制[[12]](#ch57-ref-12)[[24]](#ch57-ref-24)[[48]](#ch57-ref-48) |

CA が行うのは、証明書への署名と、発行した証明書の状態の管理です。TLS の通信の暗号化は通信する端末どうしが行い、CA はパケットごとの問い合わせを受けません。Kerberos のチケットを発行するのは、CA ではなく KDC です。1つの認証の結果は、CA の発行ポリシー、クライアントの信頼ストア、失効情報の配布、KDC（[DC](../GLOSSARY.md#term-dc) で Kerberos のチケットを発行するサービス）のアカウント対応付け、利用アプリケーションのアクセス制御という別々の判断がつながって成り立ちます。この5つの判断と、それぞれを行う主体を[図57-1](#figure-57-certificate-services-09)に並べます。

利用者の端末が証明書を申請し、サーバーがその証明書を検証する場合を例に、証明書に関わる主体どうしのやり取りを[図57-2](#figure-57-certificate-services-04)に示します。

<a id="figure-57-certificate-services-04" name="figure-57-certificate-services-04"></a>

![図57-2 CA、申請者、検証する側、失効情報の公開先の関係](../images/57-certificate-services-04.png)

**図57-2**　CA、申請者、検証する側、失効情報の公開先の関係

[図57-2](#figure-57-certificate-services-04)の流れでは、①申請者は自分の秘密鍵に対応する公開鍵を含む申請を CA へ送り、CA が署名した証明書を受け取ります。②認証などの場面では、その証明書を相手へ提示します。③証明書を受け取った検証側は、署名をたどるための CA 証明書と失効した証明書の一覧（CRL）を証明書に記載された公開先から取得します。CA はあらかじめ CA 証明書と CRL を公開先へ配置しておきます。CRL を直接取得する代わりに証明書ごとの失効状態を OCSP 応答者へ問い合わせる経路もあり、Windows の応答者は公開済みの CRL を取り込んで応答します（[2.7.1節](#ch57-ocsp-publication-5164aef)）。

検証する側が失効の確認で参照するのは、CA 本体ではなく公開先と OCSP の応答者です。そのため、CA が動いていても公開先に届かなければ失効の確認は失敗し、CA が停止していても、配布先に有効期間内の CRL や OCSP 応答が残っていて取得できれば失効確認を継続できます（[3.1.1節](#ch57-role-services-da233ae)）。CA が失効を記録してから検証する側がそれを知るまでに、公開と取得の時間差があることもこの経路から分かります（[2.6.1節](#ch57-revocation-crl-01cd144)）。検証する側がどのルート CA を信頼するか（[2.5.2節](#ch57-chain-of-trust-a2dea31)）、申請がどの経路で CA へ届くか（[2.4節](#ch57-enrollment-renewal)）、証明書をどの AD アカウントに結び付けるか（[第58章 2.1節](58-certificate-account-mapping.md#ch58-trust-and-mapping)）も、それぞれ独立した段階で決まります。

1つの申請でも、申請者と証明書の対象者が同じとは限りません。本人申請では通常一致しますが、登録エージェントや Network Device Enrollment Service（NDES）では別の主体になります。さらに、中継サービスは申請を運び、CA は発行を判断し、鍵回復エージェントは保存された鍵の回復を行います。失効情報の公開サーバーと証明書利用者もそれぞれ別の役割を持ちます。この役割分担が、発行認可、監査記録、対象アカウントの SID を証明書へ入れる SID 拡張（[3.4.1節](#ch57-platform-changes-615418e)、[第58章 2.3節](58-certificate-account-mapping.md#ch58-certificate-sid)）の解釈につながります。

<a id="ch57-ca-architecture-f3ad02d" name="ch57-ca-architecture-f3ad02d"></a>

#### 2.1.2 CA の構成を決める5つの軸

証明書の信頼は、AD DS のドメインの信頼とは別の仕組みで決まります。ドメインの信頼は認証の経路に関わり、証明書の信頼は、検証側の信頼ストアにどのルート証明書があるかで決まります。そのため、フォレスト間信頼があっても、対象 CA のルート証明書が検証側の信頼ストアにあるとは限りません。また、その CA がログオン証明書を発行してよいという認証上の許可も、フォレスト間信頼から自動的には得られません。

CA の階層位置、動作形態、発行ポリシー、配布と検証、アカウント対応付けは、それぞれ異なる判断を行います。例えば、上位 CA であることから、AD DS のテンプレートを使うかどうかは決まりません。CA の構成は、次の5つの区分の組み合わせで決まります。

| 区分 | 何を決めるか | 他の区分から自動的に決まらないこと |
|---|---|---|
| CA の階層位置 | Root か Subordinate か、だれが CA 証明書に署名するか | Enterprise か Standalone か |
| CA の動作形態 | AD DS テンプレートを使うか、手動確認を主体にするか | 常時オンラインかオフラインか |
| 発行ポリシー | 対象、用途、承認、鍵、名前、期間 | アプリケーションが証明書を信頼するか |
| 配布と検証 | 信頼アンカー、AIA、CDP、OCSP をどう届けるか | 新規申請経路の可用性 |
| アカウント対応付け | 証明書をどの AD アカウントに結び付けるか | TLS サーバー名検証や暗号アルゴリズムの強度 |

表の「配布と検証」にある機関情報アクセス（AIA）は発行者の CA 証明書の取得先、CDP は失効した証明書の一覧（CRL）の配布点（[2.6節](#ch57-revocation-crl)）、OCSP は証明書ごとの失効状態をオンラインで問い合わせる仕組み（[2.7節](#ch57-ocsp-publication)）です。

Enterprise Root CA も Standalone Subordinate CA も概念上存在します。2階層 PKI の一般的設計では、オフラインの Standalone Root CA が上位の信頼を保持し、ドメイン参加した Enterprise Subordinate CA が日常的な発行を行います。これは運用上の設計であって、Enterprise という語の定義が「下位」であるわけではありません。[[5]](#ch57-ref-5)[[6]](#ch57-ref-6)

CA で使える機能は、OS の名称だけでなく、インストールした更新プログラムでも決まります。たとえば2026年に追加された暗号機能（Module-Lattice-Based Digital Signature Algorithm（ML-DSA）。[3.4.2節](#ch57-platform-changes-9ab6464)）は、Windows Server 2025 という名称だけでは使えず、該当する更新が必要です。さらに、クライアントや第三者製機器もそのアルゴリズムを理解できなければなりません。テンプレートの互換性の選択肢は、テンプレートの機能を表示する条件を決めるもので、更新済み OS の能力をすべて並べたサポート表ではありません。

さらに詳しく：[3.1 役割サービスと CA の内部の構成](#ch57-role-services)、[3.2 CA と AD DS に残る記録](#ch57-ca-records)

<a id="ch57-observe-ca-architecture" name="ch57-observe-ca-architecture"></a>
<a id="ch57-screen-verify-50-01-a-section" name="ch57-screen-verify-50-01-a-section"></a>

#### 2.1.3 CA コンソールのノードと CA 情報の表示

CA の階層位置と動作形態、暗号プロバイダー（[2.8.1節](#ch57-key-and-ca-recovery-cbfb471)）、ポリシーモジュールの設定（[3.1.2節](#ch57-role-services-d94f0ff)）は、CA コンソール（`certsrv.msc`）と `certutil -CAInfo` の出力に表れます。

CA サーバー（`ca01`）で次のコマンドを実行して確認できます。

```powershell
certsrv.msc
certutil -CAInfo
```

<a id="ch57-screen-verify-50-01-a" name="ch57-screen-verify-50-01-a"></a>

![画面57-1a CA のコンソールのノード](../images/captures/VERIFY-57-01-a.png)

**画面57-1a**　CA のコンソールのノード

<a id="ch57-screen-verify-50-01-b" name="ch57-screen-verify-50-01-b"></a>

![画面57-1b CA のプロパティの General タブ](../images/captures/VERIFY-57-01-b.png)

**画面57-1b**　CA のプロパティの General タブ

<a id="ch57-screen-verify-50-01-c" name="ch57-screen-verify-50-01-c"></a>

![画面57-1c ポリシー モジュールの Request Handling](../images/captures/VERIFY-57-01-c.png)

**画面57-1c**　ポリシー モジュールの Request Handling

<a id="ch57-screen-verify-50-01-d" name="ch57-screen-verify-50-01-d"></a>

![画面57-1d certutil -CAInfo の CA type](../images/captures/VERIFY-57-01-d.png)

**画面57-1d**　certutil -CAInfo の CA type

CA サーバー（`ca01`）で `certsrv.msc` を開くと、[画面57-1a](#ch57-screen-verify-50-01-a)のようにエンタープライズ CA ノードの下に `Revoked Certificates`、`Issued Certificates`、`Pending Requests`、`Failed Requests`、`Certificate Templates` の 5つのノードが並びます。`Certificate Templates` は、この CA が発行対象として公開しているテンプレートの一覧です（[2.2.1節](#ch57-certificate-templates-a8bf56a)）。CA のプロパティの `General` タブを開くと[画面57-1b](#ch57-screen-verify-50-01-b)のようになり、CA certificates が `Certificate #0` の 1件、Cryptographic settings の Provider が `Microsoft Software Key Storage Provider`（CNG の KSP。2.8.1節）、Hash algorithm が `SHA256` です。この CA がルート CA かどうかは `General` タブの項目名だけでは決まらないため、`View Certificate` で証明書の Details を開き、Issuer と Subject が同じ（自己署名）かで判断します。

`Policy Module` タブの `Properties` を開くと、[画面57-1c](#ch57-screen-verify-50-01-c)のようになります。Policy Module は `Windows default` で、Request Handling は `Follow the settings in the certificate template, if applicable. Otherwise, automatically issue the certificate.` が選ばれ、`Set the certificate request status to pending…` は選ばれていません。Enterprise CA では承認要否をテンプレートごとに決めるため、CA 全体で全申請を保留にしない限り、テンプレート側の設定に従って発行されます（3.1.2節）。

管理者権限の PowerShell で `certutil -CAInfo` を実行すると、[画面57-1d](#ch57-screen-verify-50-01-d)のように `CA type: 0 -- Enterprise Root CA`（`ENUM_ENTERPRISE_ROOTCA -- 0`）、`CA cert[0]: 3 -- Valid`、および CA サーバーの [Domain Name System](../GLOSSARY.md#term-dns)（DNS）名が表示されます。階層の位置（Root）と動作形態（Enterprise）は[2.1.2節](#ch57-ca-architecture-f3ad02d)の表のとおり別々の軸であり、画面上でも証明書が自己署名かどうか（`General` タブから開く証明書）と、テンプレートに従うかどうか（`Policy Module` タブ）という別の項目に表れます。

<a id="ch57-certificate-templates" name="ch57-certificate-templates"></a>

### 2.2 証明書テンプレートと証明書の拡張

証明書テンプレートは、AD DS の構成名前付けコンテキスト（NC）にフォレスト共通で保存され、どの主体にどんな証明書を発行するかを決める発行ポリシーです（コンテナー構造の詳細は[3.2.3節](#ch57-ca-records-c748fe6)）。発行可否は3つの ACL 条件で決まり、テンプレートのバージョンと各種フラグによって発行証明書に入る X.509 拡張の内容が変わります。

<a id="ch57-certificate-templates-a8bf56a" name="ch57-certificate-templates-a8bf56a"></a>

#### 2.2.1 テンプレートを読むクライアントと CA、3つの ACL 条件

証明書テンプレートには2つの読者がいます。クライアントは「どの鍵と名前を用意し、どの申請形式にするか」を知るために読みます。CA は「この申請を受け入れ、どの証明書にするか」を決めるために読みます。同じ定義を使っていても、クライアントの自己申告だけで発行が許可されるわけではありません。[[3]](#ch57-ref-3)[[13]](#ch57-ref-13)

テンプレートの主な設定には、次のものがあります。

- Subject Name の構築方法
- SAN（DNS 名など、証明書の対象となる名前を入れる拡張）の由来
- Key Usage、Application Policies／EKU
- 鍵アルゴリズムとプロバイダー、鍵長、秘密鍵のエクスポート、鍵アーカイブ
- 証明書の有効期間と更新期間
- 管理者承認、必要な認可署名
- Enroll と Autoenroll の ACL

さらに、テンプレートを変更できる所有者と[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）は、発行ポリシーを変更する権限であり、証明書を取得できる権限より上位にあります。テンプレートを書き換えられる主体は、他の主体が取得できる証明書の名前や用途そのものを変えられるためです。

MS-WCCE の CA Policy Algorithm は、申請にテンプレート識別子があること、その CA が発行する設定になっていること、バージョンが適切であること、申請者がテンプレートの Enroll を持つことを検査します。テンプレートが AD DS にあるだけでは不十分であり、CA の発行一覧に載せる段階が必要です。[[14]](#ch57-ref-14)

この登録には、次の**3つの独立した ACL 条件**が関わります。同じ「Enroll」という表示でも、どの主体がどのオブジェクトに対して権利を持つかが異なります。1つの許可で他の条件を代替することはできません。[[14]](#ch57-ref-14)[[28]](#ch57-ref-28)[[29]](#ch57-ref-29)

| 条件 | 評価する主体と ACL | 必要な権利と役割 |
|---|---|---|
| 申請者のテンプレート権 | 申請ユーザーまたはコンピューター→テンプレートの ACL | Read と Enroll。自動登録では Autoenroll も確認する |
| CA のテンプレートの読み取り権限 | 発行 CA のコンピューターアカウント→同じテンプレートの ACL | Read。CA が AD DS から発行ポリシーを読み込むために必要 |
| 呼び出し元の CA 登録権 | 実際に CA へ到達した呼び出し元→CA 自身のセキュリティ ACL | CA-level Enroll、管理画面の「Request Certificates（証明書の要求）」に相当 |

発行に必要な3つの条件を、評価する主体と対象 ACL の組み合わせとして[図57-3](#figure-57-certificate-services-11)に示します。

<a id="figure-57-certificate-services-11" name="figure-57-certificate-services-11"></a>

![図57-3 発行に必要な3つの独立した ACL 条件](../images/57-certificate-services-11.png)

**図57-3**　発行に必要な3つの独立した ACL 条件

[図57-3](#figure-57-certificate-services-11)が示すように、発行が成立するにはテンプレート側と CA 側のそれぞれで権限条件を満たす必要があります。まず①申請者にはテンプレートの ACL に Read と Enroll が必要であり、②CA のコンピューターアカウントにも同じテンプレートの Read が必要です。さらに③CA に届いた呼び出し元は、CA 自身のセキュリティ ACL にある Request Certificates を持っていなければなりません。①と②はテンプレートに対する権限、③は CA に対する権限であるため、テンプレートに Enroll を与えただけでは③の条件は満たされません。

テンプレートと CA はそれぞれ別のオブジェクトであり、別の ACL を持ちます。既定のテンプレートでは Authenticated Users に Read が与えられているため、申請者と CA のコンピューターアカウントの双方がこの許可を通じて Read を満たします。Authenticated Users の Read を外した場合は、発行 CA のコンピューターアカウントへ明示して Read を与える必要があります。

テンプレートの Read はポリシーを取得するための可視性、Enroll はその証明書種類の申請権、Autoenroll は自動登録で扱うための権利です。Autoenroll を与えても、Read/Enroll がなければ発行に必要な権利はそろいません。逆に、Autoenroll を外しても Read/Enroll が残れば、手動要求できる場合があります。自動登録の停止と発行権の撤回で効果が異なるのは、このためです。

発行 CA もテンプレートの読者です。Authenticated Users の Read をテンプレート ACL から除いた場合、申請者への Read/Enroll だけを残しても、CA が定義を読み込めないことがあります。発行に使う各 CA のコンピューターアカウントにも Read が必要になります。KB283218 が示す `0x80094800 (CERTSRV_E_UNSUPPORTED_CERT_TYPE)` は、この読み取り権限の欠落でも生じ得るため、要求アルゴリズムの非対応だけを表すエラーではありません。[[28]](#ch57-ref-28)

CA-level Enroll はテンプレート Enroll とは別の許可です。MS-CSRA の権限表は CA セキュリティの Enroll をアクセスマスク `0x00000200` とし、`ICertRequestD::Request` と `ICertRequestD2::Request2` に要求します。テンプレートの Enroll から CA の Request Certificates 権が自動的に与えられることはなく、その逆も成立しません。直接申請では本人が、CES、NDES、登録エージェントを通す経路では中継・代理主体が呼び出し元になる場合があります。どの資格情報と委任を使うかによって、CA が評価する主体も変わります。これらの ACL を満たしても、テンプレート公開、名前・用途、必要な署名や承認などの発行条件は残ります。[[14]](#ch57-ref-14)[[29]](#ch57-ref-29)

テンプレートで申請者が Subject/SAN を指定できる設定は、Web サーバーや機器の登録では必要な場合があります。AD 上にアカウントがないサーバーや機器の名前は、AD の情報からは作れず、申請に書かせるしかないためです。しかし、そのテンプレートが認証に使える EKU を持ち、多くの主体が登録できる場合、登録者は別のアカウントやサーバーの名前を SAN に書いた証明書を得られます。CA は、申請に書かれた名前の正しさを自分では確かめないからです。名前をだれが保証するかが曖昧になるため、オンラインの AD DS 情報から名前を構築するテンプレート、登録エージェントが審査するテンプレート、サービス管理者が許可対象 DNS 名を審査するテンプレートを、用途ごとに分けることが重要です（[3.3.2節](#ch57-transport-permissions-299afb4)）。

<a id="ch57-certificate-templates-efc6a07" name="ch57-certificate-templates-efc6a07"></a>

#### 2.2.2 テンプレートのバージョンと互換性

歴史的背景として、テンプレートのバージョンは登録機能の拡張とともに増えてきました。Version 1 は既定テンプレートの限定された編集モデル、Version 2 はカスタマイズとユーザー自動登録、Version 3 は Cryptography API: Next Generation（CNG）系の暗号などの機能拡張に対応します。Windows 2000、XP、Server 2003、Terminal Services、Xenroll、CAPICOM の時代の Version 1/2 対応表は、当時のクライアント制約を表すものであり、現行クライアントの対応表ではありません。[[1]](#ch57-ref-1)[[13]](#ch57-ref-13)

テンプレートのスキーマバージョン、個体の改訂番号、CA 互換性、受領側互換性は別のフィールドです。テンプレートの概念の解説は3つのバージョンを概要として示しますが、プロトコル仕様（WCCE）の CA の処理規則は `msPKI-Template-Schema-Version` の2、3、4 を扱います。概要に3つのバージョンが列挙されていることは、「Version 4 は存在しない」という意味ではありません。[[13]](#ch57-ref-13)[[14]](#ch57-ref-14)

管理コンソールの互換性選択肢が Windows Server 2016 などの従来世代までで、Windows Server 2025 の項目を持たない場合でも、それ自体は 2025 で利用できないことを意味しません。ML-DSA の導入手順も CNG の選択肢を表示するために「Windows Server 2008 以降」を設定した上で、実際の CA とクライアントにははるかに新しい OS と更新を要求しています。[[15]](#ch57-ref-15)

下位の互換性を指定しても、古い端末に新しいアルゴリズムの実装が追加されるわけではありません。互換性欄は表示・機能要件の一部を決め、OS 更新は実装が存在する条件を決めます。そのうえで、利用アプリケーションや HSM、スマートカードの KSP がそのアルゴリズムを扱えることが、実際の利用条件になります。

テンプレート改訂時には、以後の申請や更新に新しい規則が使われ、既存証明書は変更されません。Supersedence などの置換設計を使う場合でも、利用アプリケーションの証明書選択、旧鍵の保持、暗号化データへのアクセス、失効方針を分けて計画します。新テンプレートを公開しただけでは、切り替えは完了していません。既存の証明書は旧テンプレートのまま残り、アプリケーションが旧証明書を選び続けることもあるためです。

<a id="ch57-certificate-templates-4b84ed6" name="ch57-certificate-templates-4b84ed6"></a>

#### 2.2.3 発行ポリシー OID と X.509拡張

オブジェクト識別子（OID）は意味を一意に指し示す名前であり、その OID を含むだけで本人確認の実施や権限の強さが自動的に証明されるわけではありません。証明書の Certificate Policies は、発行時の保証や手続の識別に用いられます。EKU は使用目的、Key Usage は鍵に許可する操作を表し、発行ポリシーとは異なります。[[1]](#ch57-ref-1)[[13]](#ch57-ref-13)[[30]](#ch57-ref-30)

Low/Medium/High assurance に相当するフォレスト固有 OID は、現行でも既定で作られます。Windows Server 2025 の Enterprise CA を既定の設定で構成したフォレストでは、`CN=OID,CN=Public Key Services,CN=Services,<構成名前付けコンテキスト>` に `Low Assurance`、`Medium Assurance`、`High Assurance` の 3つの `msPKI-Enterprise-Oid` オブジェクト（`flags` は `2`、OID はフォレスト固有の OID の末尾が `.400`・`.401`・`.402`）があります。現在の組織で「High」という表示にどの保証があるかは、OID の定義者、テンプレートへの配置、発行時の検査、審査記録によって決まります。表示だけで審査基準を満たすことは保証されません。また、`2.5.29.32.0` の anyPolicy はアプリケーションの無制限使用を意味する Any Purpose EKU とは別の識別子です。

証明書に入る主な拡張は、それぞれ異なる判断の根拠になり、次のように役割が分かれます。

| 拡張・値 | 主に答える問い | 誤った読み方 |
|---|---|---|
| Basic Constraints | CA として下位に署名できるか、経路長制約はあるか | Subject 名に CA と書いてあれば CA になる |
| Key Usage | 署名、鍵暗号化、鍵合意、証明書署名、CRL 署名などを許すか | EKU だけ見れば足りる |
| EKU / Application Policies | サーバー認証、クライアント認証、コード署名などの目的は何か | 認可グループが付与される |
| SAN | DNS、[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）、メール、URI などの代替識別は何か | 名前の一致だけで AD 本人性が確定する |
| サブジェクト鍵識別子（SKI）／機関鍵識別子（AKI） | 鍵と発行鍵を識別する手掛かりは何か | 証明書全体の Thumbprint と同じ |
| AIA | 発行 CA 証明書や OCSP 応答先はどこか | 取得先にある証明書はすべて信頼済み |
| CDP / Freshest CRL | ベース CRL やデルタ CRL の取得先はどこか | CA データベースのライブ検索 URL |
| NTDS CA Security Extension | AD DS 主体の SID の結び付けは何か | CA サーバーの SID や TLS サーバー必須識別 |

未知の critical 拡張を理解できない検証者は、その証明書を拒否する必要があります。non-critical 拡張は理解しない実装であれば読み飛ばせますが、SID 拡張のように KDC が理解して認証判断に使う拡張もあるため、non-critical であっても安全上の影響は大きくなります。[[24]](#ch57-ref-24)[[30]](#ch57-ref-30)

さらに詳しく：[3.2.3 AD DS の PKI コンテナー](#ch57-ca-records-c748fe6)、[3.3.2 発行ポリシーを左右する権限](#ch57-transport-permissions-299afb4)

実機で確かめる：[4.3 発行済み証明書と CA 証明書の拡張を比較する](#ch57-observe-certificate-templates)

<a id="ch57-screen-verify-50-05-a-section" name="ch57-screen-verify-50-05-a-section"></a>

#### 2.2.4 テンプレートと CA の権限の表示

発行に必要な 3つの独立した ACL 条件は、テンプレートのプロパティ（`certtmpl.msc`）と CA のプロパティ（`certsrv.msc`）の `Security` タブに分かれて表示されます。

次の管理コンソールを開いて確認できます。

```powershell
certtmpl.msc
certsrv.msc
```

<a id="ch57-screen-verify-50-05-a" name="ch57-screen-verify-50-05-a"></a>

![画面57-2a テンプレートの Security タブ（Authenticated Users）](../images/captures/VERIFY-57-05-a.png)

**画面57-2a**　テンプレートの Security タブ（Authenticated Users）

<a id="ch57-screen-verify-50-05-b" name="ch57-screen-verify-50-05-b"></a>

![画面57-2b テンプレートの Security タブ（Domain Computers）](../images/captures/VERIFY-57-05-b.png)

**画面57-2b**　テンプレートの Security タブ（Domain Computers）

<a id="ch57-screen-verify-50-05-c" name="ch57-screen-verify-50-05-c"></a>

![画面57-2c CA のプロパティの Security タブ](../images/captures/VERIFY-57-05-c.png)

**画面57-2c**　CA のプロパティの Security タブ

`certtmpl.msc` で自動登録用テンプレート（Workstation Authentication の複製）のプロパティの `Security` タブを開くと、[画面57-2a](#ch57-screen-verify-50-05-a)と[画面57-2b](#ch57-screen-verify-50-05-b)のようになります。主体は `Authenticated Users`、`Domain Admins`、`Domain Computers`、`Enterprise Admins` の 4つで、権限項目は `Full Control`、`Read`、`Write`、`Enroll`、`Autoenroll` の 5つです。`Authenticated Users` には `Read` だけが許可され（[画面57-2a](#ch57-screen-verify-50-05-a)）、`Domain Computers` には `Enroll` と `Autoenroll` が許可されています（[画面57-2b](#ch57-screen-verify-50-05-b)）。

`certsrv.msc` で CA のプロパティの `Security` タブを開くと、[画面57-2c](#ch57-screen-verify-50-05-c)のように、権限項目は `Read`、`Issue and Manage Certificates`、`Manage CA`、`Request Certificates` の 4つとなり、`Authenticated Users` には `Request Certificates` だけが許可されています（レジストリ上の対応は[3.3.3節](#ch57-observe-ca-security-descriptor)に表れます）。2.2.1節の3つの独立した ACL 条件のうち、①申請者のテンプレート権は `Domain Computers` の `Enroll`・`Autoenroll` と `Authenticated Users` の `Read`、②発行 CA のコンピューターアカウントによるテンプレートの読み取り権限は `Authenticated Users` の `Read` で満たされています。③呼び出し元の CA 登録権は、CA の `Security` タブにある `Authenticated Users` の `Request Certificates` で満たされています。テンプレートから `Authenticated Users` の `Read` を外す場合は、②を満たすために発行 CA のコンピューターアカウントへ明示して `Read` を付与する必要があります。

<a id="ch57-observe-template-attrs" name="ch57-observe-template-attrs"></a>

#### 2.2.5 証明書テンプレートのスキーマ版と名前指定フラグの表示

構成 NC の `CN=Certificate Templates` にある `pKICertificateTemplate` オブジェクトには、スキーマ版（`msPKI-Template-Schema-Version`）や申請者による名前指定フラグ（`0x1`）、Client Authentication EKU（`1.3.6.1.5.5.7.3.2`）が属性として格納されています（[3.2.3節](#ch57-ca-records-c748fe6)、[3.3.2節](#ch57-transport-permissions-299afb4)）。

```powershell
$config = (Get-ADRootDSE).configurationNamingContext
$tmpls = Get-ADObject -SearchBase "CN=Certificate Templates,CN=Public Key Services,CN=Services,$config" -LDAPFilter '(objectClass=pKICertificateTemplate)' -Properties 'msPKI-Template-Schema-Version','revision','msPKI-Certificate-Name-Flag','pKIExtendedKeyUsage','msPKI-Cert-Template-OID'
$tmpls | Group-Object 'msPKI-Template-Schema-Version' | Select-Object @{n='SchemaVer';e={$_.Name}},Count | Sort-Object SchemaVer | Format-Table -AutoSize
$tmpls | Where-Object { ($_.'msPKI-Certificate-Name-Flag' -band 1) -and ($_.pKIExtendedKeyUsage -contains '1.3.6.1.5.5.7.3.2') } | Select-Object Name,@{n='Ver';e={$_.'msPKI-Template-Schema-Version'}},@{n='NameFlag';e={$_.'msPKI-Certificate-Name-Flag'}},'msPKI-Cert-Template-OID' | Format-Table -AutoSize
$sampleOid = ($tmpls | Where-Object { $_.Name -eq 'User' }).'msPKI-Cert-Template-OID'; Get-ADObject -SearchBase "CN=OID,CN=Public Key Services,CN=Services,$config" -LDAPFilter "(msPKI-Cert-Template-OID=$sampleOid)" -Properties displayName,'msPKI-Cert-Template-OID' | Format-List Name,displayName,'msPKI-Cert-Template-OID'
```

<a id="ch57-screen-verify-50-22" name="ch57-screen-verify-50-22"></a>

![画面57-3 証明書テンプレートのスキーマ版別件数と名前フラグ 0x1・Client Auth EKU の抽出](../images/captures/VERIFY-57-22.png)

**画面57-3**　証明書テンプレートのスキーマ版別件数と名前フラグ 0x1・Client Auth EKU の抽出

Windows Server 2025 既定のテンプレート 33件を集計した[画面57-3](#ch57-screen-verify-50-22)では、スキーマ版 `1` が `24` 件、版 `2` が `8` 件、版 `3` が `1` 件に分かれています。[3.2.4節](#ch57-screen-verify-50-04-a-section)の[画面57-8d](#ch57-screen-verify-50-04-d)で総数が `37` 件になっているのは、この既定 33件にスキーマ版 2 の複製テンプレート 4件が加わっているためです。下段の抽出では、`msPKI-Certificate-Name-Flag` に `0x1`（`CT_FLAG_ENROLLEE_SUPPLIES_SUBJECT`）が立ち、かつ Client Authentication EKU を持つ既定テンプレートとして `OfflineRouter`（`Ver = 1`、`NameFlag = 1`）が表示されています。ESC1 相当のリスクが成立するかどうかは、この 2 条件に加えて、CA の `Enrollment Services`（`certificateTemplates`）で公開されているか、非特権主体に Enroll 権があるか、承認・RA 署名要件がないかを合わせて判定します（3.3.2節）。なお、画面末尾で既定の版 1 テンプレート `User` の OID を `CN=OID` コンテナーから検索して空になっているのは、`CN=OID` にフォレスト固有の `msPKI-Enterprise-Oid` エントリーが作られるのが版 2 以降のテンプレートと発行ポリシーであるためです。

既定の状態の `CN=OID` には 12件があり、内訳は既定の版 2・版 3 のテンプレート 9件（`Cross Certification Authority`、`CA Exchange`、`Key Recovery Agent`、`Domain Controller Authentication`、`Directory Email Replication`、`Workstation Authentication`、`RAS and IAS Server`、`OCSP Response Signing`、`Kerberos Authentication`。`flags` は `1`）と、発行ポリシー 3件（[2.2.3節](#ch57-certificate-templates-4b84ed6)。`flags` は `2`）です。

<a id="ch57-issuance-flow" name="ch57-issuance-flow"></a>

### 2.3 申請から発行までの流れ

テンプレートと権限がそろうと、クライアントは申請を作って CA へ送り、CA の応答（保留・拒否・発行）によって後続の回収や承認の手順が分かれます。内部 Web サービス向けの証明書発行も、同じ申請条件と発行判断の組み合わせで決まります。

<a id="ch57-issuance-flow-ba64633" name="ch57-issuance-flow-ba64633"></a>

#### 2.3.1 本人申請の順序

本人申請では、クライアントが鍵と申請を用意し、CA が認可して署名し、クライアントが証明書を鍵に結び付けます。この流れのどこで止まったかによって、鍵生成失敗、通信失敗、認可拒否、発行後のインストール失敗に分かれます。次の順序は論理的な流れであり、すべての実装の内部呼び出し順を固定するものではありません。[[3]](#ch57-ref-3)[[14]](#ch57-ref-14)

1. クライアントは利用者またはコンピューターの文脈でポリシーと発行者を取得します。
2. テンプレートとローカル能力を照合し、適合する暗号サービスプロバイダー（CSP）や鍵記憶域プロバイダー（KSP、[2.8.1節](#ch57-key-and-ca-recovery-cbfb471)）、またはハードウェアプロバイダーを選びます。
3. 申請者側で鍵対を生成し、公開鍵を含む申請に秘密鍵による署名を付けます。
4. クライアントは認証された登録経路で申請を CA へ送ります（CMC 形式では追加署名や鍵アーカイブ制御を含められます）。CA は実際の呼び出し元が CA レベルの登録権（Request Certificates）を持つかを評価します[[29]](#ch57-ref-29)。
5. CA は自身のコンピューターアカウントで読み取れるテンプレートを使い、申請者のテンプレート Read/Enroll、申請形式、署名、名前と用途などのポリシーを検査します。テンプレート権と CA 登録権は別の条件です。[[14]](#ch57-ref-14)[[28]](#ch57-ref-28)
6. CA は要求を追跡し、発行、保留、拒否の結果を記録します。
7. 発行する場合は、CA が決定した内容を符号化して CA 秘密鍵で署名します。
8. クライアントは証明書を受け取り、申請時の鍵との対応を確認して適切なストアに導入します。
9. アプリケーションは、証明書を選び、自身の実行アカウントでその秘密鍵を使います。

ドメインに参加したクライアントが AD DS の情報を読み、CA へ直接申請する場合を例に、クライアント、CA、AD DS の役割分担を[図57-4](#figure-57-certificate-services-10)に示します。

<a id="figure-57-certificate-services-10" name="figure-57-certificate-services-10"></a>

![図57-4 本人申請の流れ：クライアントと CA の分担](../images/57-certificate-services-10.png)

**図57-4**　本人申請の流れ：クライアントと CA の分担

[図57-4](#figure-57-certificate-services-10)では、①クライアントがまず AD DS から CA とテンプレートの情報を取得し、②認証された経路で申請を CA へ送ります。③CA は AD DS からテンプレートを読み込んで申請内容を審査し、④発行結果をクライアントへ返します。先ほどの手順と照らし合わせると、1〜3 が「申請の用意」、4 が「申請を送る」と「呼び出し元の評価」、5 が「申請の検査」、6 と 7 が「記録と署名」、8 が「証明書の導入」に対応します。手順 9 のアプリケーションによる証明書の選択と秘密鍵の使用は、証明書を導入した後に利用側で行われます。

PKCS #10 の自己署名は、その公開鍵に対応する秘密鍵を申請者が使用できることを示します。これだけでドメインアカウント、部署、DNS 名の所有権が証明されるわけではありません。そのため CA は、署名で鍵の所持を確かめたうえで、名前はテンプレートの規則や AD の情報で別に確かめます。認証された呼び出し元と、申請本文に書かれた名前も一致するとは限らず、検証せずに同一視できません。

申請署名を検証する対象は、申請経路によって異なります。自己署名 PKCS #10 では、その公開鍵に署名した既存 CA 証明書はまだありません。一方、旧証明書を使う更新や登録エージェントの CMC 署名では、既存の資格情報を発行認可に使うため、その署名者のチェーンと失効確認が必要になります。申請の署名検証と、ルートに至る証明書チェーン検証が同じ処理ではないのは、この違いによります。

<a id="ch57-issuance-flow-6838df8" name="ch57-issuance-flow-6838df8"></a>

#### 2.3.2 保留、拒否、発行の後の処理

保留は通信エラーの別名ではありません。CA が申請を受け付け、追加承認が必要な状態です。クライアントは申請 ID を記録しておき、発行された後に `certreq -retrieve <RequestID>` で同じ発行 CA から証明書を取得します。取得した証明書は `certreq -accept` で導入しますが、この操作は元の申請と同じユーザーまたはコンピューターの文脈で実行します。申請のときに作った鍵と結び付けるためです。[[37]](#ch57-ref-37) MS-WSTEP でも遅延発行は明示的に扱われ、結果は発行、拒否、引き続き保留に分岐します。[[16]](#ch57-ref-16)

管理者承認では申請対象、要求された用途、本人確認の証拠、申請署名者、テンプレートの期待する制約を審査します。単に保留キューの件数を減らす作業ではありません。承認者には CA の Security タブの証明書を管理する（Issue and Manage Certificates）権限が必要なため、一般利用者へ広く与えると保留を必須にした設計の意味が失われます[[17]](#ch57-ref-17)[[32]](#ch57-ref-32)。

拒否された要求は未発行です。利用者が申請しただけで何かを失効させる必要はありません。ただし秘密鍵は申請側で既に生成されている可能性があり、拒否された申請のために生成済みで使われない秘密鍵と、証明書要求の状態の整理は端末側の管理対象になります。再提出はネットワークの再送とは異なり新しい申請レコードを作る操作になるため、拒否の原因を確かめてから実行してください。

発行後の応答取得に失敗すると、CA には発行済み証明書が存在し、端末には鍵だけがある状態になります。これを「CA が発行しなかった」と誤認して再申請すると、別の証明書が作成されます。Request ID で元の要求をたどり、シリアル番号と CA の Disposition、クライアントの要求ストアを照合すると、発行と受け取りのどちらが止まったかが分かります。

証明書のインストールに成功しても、アプリケーションが新しい証明書を使うとは限りません。サービスが Current User ではなく Local Machine のストアを読む、特定 EKU や DNS 名で選択する、旧 Thumbprint を明示指定しているなどの条件があります。発行後も、アプリケーションの選択と秘密鍵使用までが利用に必要な処理として残ります。

実機で確かめる：[4.5.1 certreq -submit が保留を返す](#ch57-screen-verify-50-07-a-section)

<a id="ch57-issuance-flow-2ebb90c" name="ch57-issuance-flow-2ebb90c"></a>

#### 2.3.3 例：内部 Web サービスへ証明書を発行する

ここまでの条件を、説明用の設計例として、内部 Web サービスへの発行に当てはめます。

ドメイン参加した Web サーバーが Enterprise CA へ申請する場合を考えます。申請者は、実際に申請を提出するユーザーまたはコンピューターの文脈で識別されます。Web サービスで使用する鍵は Local Machine の適切なプロバイダーで生成し、サービス実行主体に必要最小限の鍵使用権を与えます。管理者の Current User ストアに証明書を入れても、サービスがその秘密鍵を使えるとは限りません。[[18]](#ch57-ref-18)

CA が発行するには、申請ユーザーまたはコンピューターのテンプレート Read/Enroll（自動時は Autoenroll）、発行 CA コンピューターアカウントのテンプレート Read、実際の呼び出し元の CA-level Enroll（Request Certificates）がそれぞれ必要になります。さらに、CA の発行一覧、Server Authentication 用途、要求する DNS 名の保証方法が発行の条件を決めます。SAN の指定を許可したテンプレートなら、その DNS 名の使用権を審査する主体が必要です。Computer 由来のテンプレートでも、対象名と用途を変更して発行した証明書が Web サービスの要求に合うとは限りません。[[28]](#ch57-ref-28)[[29]](#ch57-ref-29)

発行後は、利用するアプリケーションの証明書選択を切り替え、対象 DNS 名で接続してクライアント側で実際のチェーン構築と失効情報の取得を確かめてください。CA が返した証明書ファイルを開けたこと、サービスが秘密鍵を使えたこと、クライアントが Server Authentication として信頼したことは3つの別の確認です。Web サーバーの証明書で Windows アカウントを認証する必要がなければ、KDC の SID マッピングは、TLS サーバー名検証の前提になりません。TLS サーバー名検証はサーバーの名前とチェーンを確かめる判断であり、KDC の SID マッピングは証明書をアカウントに結び付ける判断で、対象が違うためです。

さらに詳しく：[3.1 役割サービスと CA の内部の構成](#ch57-role-services)

実機で確かめる：[4.5 保留になった申請の処理結果を確認する](#ch57-observe-issuance-flow)、[4.11.1 段階ごとに確かめる記録](#ch57-certificate-diagnostics-a0d2a01)

<a id="ch57-enrollment-renewal" name="ch57-enrollment-renewal"></a>

### 2.4 登録の経路と証明書の更新

[2.3節](#ch57-issuance-flow)の本人申請はクライアントから CA への直接経路ですが、運用ではグループポリシーによる自動登録、HTTPS で中継する CEP/CES、ネットワーク機器向けの NDES など複数の経路を使い分けます。経路ごとに要求の検証主体と通信プロトコルが異なり、更新時期や鍵の切替条件も連動します。

<a id="ch57-enrollment-renewal-05cd11a" name="ch57-enrollment-renewal-05cd11a"></a>

#### 2.4.1 自動登録、手動登録、カスタム登録

自動登録が成立するには、クライアント側のグループポリシー設定、端末の資格情報、暗号プロバイダーの能力、および CA への接続性がそろっている必要があります。あわせてディレクトリと CA 側では、申請者のテンプレート Read/Enroll/Autoenroll、発行 CA コンピューターアカウントのテンプレート Read、呼び出し元の CA 登録権（Request Certificates）、および CA の発行一覧への公開が必要です。CA が全ドメイン端末へ無条件に証明書を配布する仕組みではありません。端末側が必要な証明書と現在のストア状態を比較して申請します。[[1]](#ch57-ref-1)[[13]](#ch57-ref-13)[[28]](#ch57-ref-28)[[29]](#ch57-ref-29)

自動登録を有効にするには、テンプレートに Autoenroll の権限を与えるだけでなく、コンピューターまたはユーザーの[組織単位](../GLOSSARY.md#term-ou)（OU）やドメインにリンクしたグループポリシーオブジェクト（GPO）で、`Certificate Services Client - Auto-Enrollment`（Public Key Policies 配下）も有効にしてください[[47]](#ch57-ref-47)。このポリシーは、レジストリの `AEPolicy`（`REG_DWORD`）として反映されます。

- コンピューター設定：`HKLM\SOFTWARE\Policies\Microsoft\Cryptography\AutoEnrollment`
- ユーザー設定：`HKCU\SOFTWARE\Policies\Microsoft\Cryptography\AutoEnrollment`

未構成のときは値が存在せず、テンプレートに Autoenroll の権限があっても、端末は自動登録を開始しません。`Configuration Model` を `Enabled` にして2つの更新チェックボックス（期限切れ証明書の更新・保留要求の回収・失効証明書の削除、および証明書テンプレートを使う証明書の更新）を両方オンにすると、`AEPolicy` は `0x00000007`（10進の `7`）になる例があります。明示的に `Disabled` にした場合は `0x00008000` になる例があります。実際の値は、端末のレジストリで確認してください。新規取得や更新が必要かどうかは、証明書の Certificate Template Information 拡張（`1.3.6.1.4.1.311.21.7`。Version 2 以降のテンプレートで使用[[39]](#ch57-ref-39)）と AD DS 上のテンプレート定義を照合して、クライアントが判定します。

自動登録では、保留要求の回収、発行済み証明書の導入、更新対象の判定もクライアント側の処理になります。人手承認やスマートカード操作を要求するテンプレートでは、人や機器の操作を待つため、完全な無人更新ができないことがあります。自動登録の有効化だけで継続的な成功が保証されるわけではありません。

自動登録は、コンピューターでは起動時とグループポリシーの更新時（[第42章 2.5節](42-core-group-policy.md#ch42-processing-triggers)）[[38]](#ch57-ref-38)、ユーザーではサインイン時[[50]](#ch57-ref-50)に始まり、以後8時間ごとにも実行されます[[35]](#ch57-ref-35)（即時起動には `gpupdate /force` や `certutil -pulse`[[36]](#ch57-ref-36)を使います）。自動更新の対象になるのは、証明書の有効期間の 80% を経過しており、かつテンプレートで定められた更新期間に入っている証明書です（両方の条件を満たす必要があります）[[35]](#ch57-ref-35)。一方、失敗後の再試行までの時間や失敗と見なすまでの時間は、全経路に共通の固定値が定められているわけではないため、単一の数値を運用上の前提にはできません。

手動登録では Certificates MMC のウィザード、申請ファイルの作成と提出、CA Web Enrollment などを使います。コマンドを使うこと自体がカスタム登録を意味するわけではありません。登録方式の違いは本人確認、テンプレート、鍵生成の文脈、認可情報を、どの主体がどの経路で提供するかにあります。

カスタム登録アプリケーションを作る場合、申請データ形式、署名、認証、保留 ID の保持、結果のインストール、例外処理を実装します。CA に独自の HTTP 受付画面を追加しても、申請者をだれとして扱うかの認証と認可が別に必要なので、それだけでは安全な登録サービスになりません。中継サービスが自分自身の資格情報で CA へ申請するなら、対象者との結び付けをどこで保証するかが設計の要点になります。

CA Web Enrollment（役割サービス名 `ADCS-Web-Enrollment`）は、Windows Server 2025 でも引き続き提供されている役割サービスです（[3.1.4節](#ch57-observe-adcs-web-cep-ces-features)）[[43]](#ch57-ref-43)。Internet Information Services（IIS）上の Web ページと `CertEnroll` コンポーネントを通じて、ブラウザーから対話的に `PKCS #10` 要求を送信したり、CRL や CA 証明書を取得したりできます[[43]](#ch57-ref-43)。Certificates MMC スナップインから直接要求を送れないスタンドアロン CA への手動申請などで使われますが、自動登録を処理する CEP/CES とは別の仕組みです。導入する場合は HTTPS[[43]](#ch57-ref-43) と Extended Protection for Authentication（EPA）[[17]](#ch57-ref-17) で通信路と認証を保護します（[3.3.2節](#ch57-transport-permissions-299afb4)）。なお過去の Windows 2000 では自動登録が主にコンピューター証明書に限られており、Windows XP／Server 2003 時代の `Xenroll.dll`、CAPICOM、ActiveX コントロールは当時の実装であって現行クライアントでは使われません[[1]](#ch57-ref-1)[[43]](#ch57-ref-43)。

CA Web Enrollment では、接続先がスタンドアロン CA かエンタープライズ CA かによって申請後の処理が変わります（[図57-5](#figure-57-certificate-services-08)）。

<a id="figure-57-certificate-services-08" name="figure-57-certificate-services-08"></a>

![図57-5 Web 登録で CA の種類によって変わる処理](../images/57-certificate-services-08.png)

**図57-5**　Web 登録で CA の種類によって変わる処理

[図57-5](#figure-57-certificate-services-08)のとおり、スタンドアロン CA でもエンタープライズ CA でも、ブラウザーから登録ページへ申請し、IIS の登録サイトが申請を CA へ渡す点までは共通しています。異なるのは CA が申請を受け取った後に参照する情報であり、スタンドアロン CA はテンプレートを使わず、エンタープライズ CA は AD のテンプレートを参照します[[43]](#ch57-ref-43)。どちらの構成でも IIS と CA を別サーバーへ分けることができ、CEP/CES の通信経路とは独立して設計します。Web 登録のページを CA とは別のコンピューターに置く場合は、そのコンピューターのアカウントを委任に対して信頼する設定が必要です（委任の方式は[第31章 2.12節](31-kerberos.md#ch31-delegation-basics)）。[[43]](#ch57-ref-43)

実機で確かめる：[4.4 自動登録ポリシー適用前後の証明書ストアを確認する](#ch57-observe-enrollment-renewal)

<a id="ch57-enrollment-renewal-a470c37" name="ch57-enrollment-renewal-a470c37"></a>

#### 2.4.2 HTTPS による登録（CEP/CES）

CEP/CES はドメインの内部ネットワークに直接接続できないクライアントへ、ポリシー取得と登録の HTTPS 経路を提供します。CES は HTTPS で申請と結果を扱い、CA へは DCOM で接続します。外部クライアントに DCOM を公開する必要を減らせますが、CES と CA の間の DCOM 依存が消えるわけではありません。[[7]](#ch57-ref-7)[[9]](#ch57-ref-9)

認証方式には Windows 統合認証、クライアント証明書、ユーザー名とパスワードがあります。クライアント証明書認証には、初回の証明書をどこで安全に取得するかというブートストラップ問題があります。証明書を持たない端末へ「証明書認証で初回証明書を発行する」と説明しても循環してしまいます。

CA と CES が別のコンピューターにあり、CES が初回登録を処理し、かつ認証方式に Windows 統合認証またはクライアント証明書認証を使う構成では、CES の実行アカウントに委任の設定が必要です。実行アカウントには、組み込みのアプリケーションプール ID ならホストのコンピューターアカウント、ドメインユーザーアカウントなら適切な[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）を設定したアカウントを使います。委任の種類は認証方式によって異なり、Windows 統合認証では「Kerberos のみを使用（Use Kerberos only）」、クライアント証明書認証では「任意のプロトコルを使用（Use any authentication protocol）」を選びます。一方、CA と CES が同じコンピューターにある構成、ユーザー名とパスワード認証を使う構成、および更新専用モードでは、委任は不要です。[[7]](#ch57-ref-7)

**更新専用モード**は初回申請を CES で拒否し、既存証明書を用いた更新に処理範囲を狭めます。外部公開サービスに初回登録の委任能力を与えない設計を可能にします。**Key-based renewal** は、既存の有効な証明書を更新要求の認証に使います。CES でクライアント証明書認証を有効にする必要があり、初回の証明書は CA のフォレスト内のアカウントで取得しますが、配布後の更新にはフォレスト間の信頼は不要です[[7]](#ch57-ref-7)。初回証明書の発行時認可、更新できる用途、期限切れ前の接続、秘密鍵保護も前提になります。

CEP/CES の負荷分散は OCSP とは方式が異なり、クライアント自身が公開された複数 URI を切り替えるフェールオーバーの仕組みを持つため、単一 URI の手前に TCP だけを見るネットワーク負荷分散（NLB）を置いても改善になるとは限りません。そのため、複数の実体 URI とアプリケーション状態を認識する配置が重視されます[[7]](#ch57-ref-7)。これは[2.7.1節](#ch57-ocsp-publication-5164aef)で述べる OCSP の負荷分散に、そのまま同じ方式を要求するという意味ではありません。

クライアントに DCOM を公開しない構成でも、CES と CA の間の DCOM は残ります。CEP はポリシー、CES は申請と結果を扱います。更新専用モードのように受け付ける申請を限定する構成もあります。直接登録と HTTPS 経由の登録でクライアントの接続先がどう変わるかを[図57-6](#figure-57-certificate-services-06)で比較します。

<a id="figure-57-certificate-services-06" name="figure-57-certificate-services-06"></a>

![図57-6 直接登録と HTTPS 経由の登録で異なる接続先](../images/57-certificate-services-06.png)

**図57-6**　直接登録と HTTPS 経由の登録で異なる接続先

[図57-6](#figure-57-certificate-services-06)のように、直接登録ではクライアントが DCOM で CA へ直接接続します。一方、HTTPS 登録ではクライアントはまず CEP から登録ポリシーを HTTPS で取得し（①）、続いて申請を CES へ HTTPS で送ります（②）。申請を受け取った CES が CA へ引き渡す区間は DCOM になります（③）。ポリシー取得と申請は別の通信であり接続先も異なります。CA Web Enrollment の経路は、[2.4.1節](#ch57-enrollment-renewal-05cd11a)の[図57-5](#figure-57-certificate-services-08)に示します。

<a id="ch57-enrollment-renewal-aa8f340" name="ch57-enrollment-renewal-aa8f340"></a>

#### 2.4.3 NDES/SCEP と登録エージェント

NDES はドメインアカウントを持たないルーターなどが SCEP を使って証明書を取得できるようにする登録機関（Registration Authority、RA）です。IIS 上のサービスが一回限りの登録用パスワードなどを使って申請を受け、CA へ代理提出し、結果を機器へ戻します。CA は NDES の設定したテンプレート、サービス資格情報、署名などを発行ポリシーとして評価します。[[8]](#ch57-ref-8)

2026年10月13日のセキュリティ更新（CVE-2026-69802 の対策の1つ）から、NDES は独自のポリシーモジュールを構成していない場合、NTDS CA Security Extension（SID 拡張）または SAN の URI に SID 情報を含む登録要求を既定で拒否します[[42]](#ch57-ref-42)[[44]](#ch57-ref-44)。NDES 単体では要求内の SID が正当な対象主体のものであるかを検証できないためです。拒否された場合は Application ログ（ソース `Microsoft-Windows-NetworkDeviceEnrollmentService`）に、SID 拡張を含む要求ではイベント `59`、SAN URI に SID を含む要求ではイベント `60` が記録されます[[44]](#ch57-ref-44)。モバイルデバイス管理（MDM）など外部の信頼できる仕組みで SID を検証している環境に限り、`HKLM\SOFTWARE\Microsoft\Cryptography\MSCEP\OverrideSecureSettings` の `AllowSIDExtensionInRequest` または `AllowSIDInSANURI`（`REG_DWORD` の `1`、変更後は `iisreset`）で該当形式のみを許可できますが、検証なしに有効化すると任意の主体へのなりすましにつながるため注意が必要です[[44]](#ch57-ref-44)。

**機器の秘密鍵は、通常は機器自身のプロバイダーが生成・保持します。** RFC 8894 の SCEP 登録では、クライアントが PKCS #10 を作成し、ローカル証明書の鍵で CMS 要求に署名します。RA が証明書取得を支援することは、クライアント秘密鍵を必ず生成して配布することとは異なります。通常の証明書署名要求（CSR）と公開鍵保有証明の経路に加え、明示的なサーバー側鍵生成を持つ実装もあり得るため、実際の鍵生成者と保存場所は機器製品と登録実装に依存します。[[27]](#ch57-ref-27)

SCEP のメッセージの保護（CMS の署名と暗号化）と、登録用パスワードを表示する Web ページの TLS による保護は、対象が別です。登録用のパスワードは登録を許す資格情報であり、これを手に入れた者は、NDES のテンプレートで証明書を申請できます。そのため、管理者がパスワードを取り出す経路を保護し、パスワードと機器識別を結び付け、未使用の秘密情報をログやチケットへ残さないようにします。NDES へのネットワーク到達だけで、任意の DNS 名や AD アカウントの証明書を取得してよいことにはなりません。

登録エージェントは自分の Enrollment Agent 証明書で他人の登録要求を認可署名する主体です。通信上の呼び出し元が対象者と一致しないことを意図した仕組みであり、単なる代理ログオンではありません。エージェント証明書の用途、対象テンプレートの署名要件、CA の Enrollment Agent restrictions、対象者の範囲をセットで管理します。[[1]](#ch57-ref-1)[[17]](#ch57-ref-17)

鍵回復エージェント（Key Recovery Agent、KRA）は過去に保存した暗号化秘密鍵を回復する能力を持ち、Enrollment Agent は新たな証明書を代理で取得する能力を持ちます。両方を同一管理者へ無条件に集約すると、証明書の代理取得と秘密鍵の回収が一人に集中します。業務上の必要性、承認記録、二者承認を明確にするのは、この能力の集中を管理するためです。

証明書の対象者が自分で申請する場合と、登録エージェントが代理で署名する場合の違いを[図57-7](#figure-57-certificate-services-07)で比較します。

<a id="figure-57-certificate-services-07" name="figure-57-certificate-services-07"></a>

![図57-7 本人が申請する場合と登録エージェントが署名する場合](../images/57-certificate-services-07.png)

**図57-7**　本人が申請する場合と登録エージェントが署名する場合

[図57-7](#figure-57-certificate-services-07)で対比したとおり、本人申請では証明書の対象者自身が申請を送ります。これに対して代理登録では、登録エージェントが Enrollment Agent 証明書を使って申請に認可署名を付け、署名済みの申請を CA へ送ります。CA はエージェントの署名と対象者の範囲を評価し、代理で任せられる範囲は発行ポリシーによって決まります。なお、鍵回復を行う担当者がそのまま代理登録も行うとは限りません。

<a id="ch57-enrollment-renewal-89e7850" name="ch57-enrollment-renewal-89e7850"></a>

#### 2.4.4 有効期間、更新、新しい鍵への切替

証明書の `NotBefore` と `NotAfter` はその証明書の利用可能期間を示します。テンプレートの有効期間要求だけで決まらず、発行 CA の残存有効期間や CA ポリシーの制限を受けます。発行 CA が期限切れ間近なら、新規利用者証明書も期待より短い期間になります。CA 更新を放置して利用者更新だけを監視しても、証明書の期間が短くなることは防げません。利用者証明書の期間は、発行 CA の残りの期間に制限されるためです。[[5]](#ch57-ref-5)

Enterprise CA が発行する証明書の有効期間は、CA のレジストリ（`CertSvc\Configuration\<CA名>`）の `ValidityPeriod`／`ValidityPeriodUnits`、テンプレートの有効期間、CA の署名証明書の残りの有効期間のうち、最も短いものになります。ポリシーモジュールの `EditFlags` で `EDITF_ATTRIBUTEENDDATE` が有効なら、要求の属性で指定した期間もこの比較に加わります。スタンドアロン CA はテンプレートを処理しないので、テンプレートの有効期間は関係せず、レジストリの値で決まります。要求の属性による期間の指定は、スタンドアロン CA では既定で有効です。レジストリの既定は、Enterprise CA で 2年、スタンドアロン CA で 1年です。[[53]](#ch57-ref-53)

更新は古い証明書ファイルの日付を書き換える操作ではありません。旧証明書を参照する新しい要求を処理し、新しいシリアル番号と署名を持つ証明書を発行します。鍵を再利用する更新と、新しい鍵対を作る更新があります。鍵を再利用すればアプリケーション移行が簡単な場合がある一方、鍵の長期使用と漏えいの累積リスクが続きます。

利用者名や用途を変更した証明書を作る場合、旧証明書の識別情報が現在の発行条件を満たすとは限りません。テンプレート改訂、アカウントの変更、認可グループ、強いマッピングの要件が変わっている可能性があります。オンラインの AD DS 情報から値を構築する更新と、旧証明書の情報を利用する更新では、名前や認可の情報源が異なります。

期限切れや失効済みの証明書では、更新要求の認証にその証明書を使えない経路があります。更新専用 CES で期限を越えた端末は、初回発行経路へ戻す必要がある場合があります。自動登録で更新されるのは、有効期間の80%を過ぎ、テンプレートの更新期間に入った証明書です。更新期間は、8時間より長く、有効期間の20%未満にすることが推奨されています[[35]](#ch57-ref-35)。そのうえで、更新期間は通信断、管理者承認、ハードウェア操作、設定配布、アプリケーション切替を完了できる時間として設計します。

更新によって旧証明書が自動的に失効するとは限りません。新旧両方が有効な重複期間を意図的に設ける場合、利用アプリケーションがどちらを選ぶか、強い Issuer/Serial マッピングをどちらに付けるか、旧鍵で暗号化したデータをどう読むかを管理します。公開鍵は同じでも、証明書全体の Thumbprint とシリアル番号は変わり得ます。

<a id="ch57-enrollment-renewal-6632b83" name="ch57-enrollment-renewal-6632b83"></a>

#### 2.4.5 例：長期オフラインの端末が更新する

説明用の設計例として、外出用端末が内部で初回証明書を得た後、インターネットから更新専用 CES（[2.4.2節](#ch57-enrollment-renewal-a470c37)）に接続する場合を考えます。端末は初回証明書と秘密鍵を保有しており、CEP の URI と必要な信頼も備えた状態です。CES は更新要求の資格情報を評価し、更新専用ポリシーに従って CA へ送ります。初回証明書の取得を許可した経路と、外部からの更新を許可する経路には、それぞれ別の認可条件があります。[[7]](#ch57-ref-7)

端末が期限内に接続すれば、更新用証明書で認証できる可能性があります。期限を越えた場合や鍵を失った場合には、同じ証明書を用いる更新認証が成立しなくなる経路があります。そのため、復帰時に再登録するための安全な手続、初回申請できる内部経路、管理製品の回復経路を別途用意します。

更新後に Issuer/Serial 方式の強いマッピングを使うアプリケーションがある場合は、新しい Serial への更新が必要です。CEP/CES の更新が完了しても AD 属性は自動更新されないため、属性の書き換えを別手順として計画してください。新しい証明書が端末へ届いた後は、実際の VPN、無線 LAN、ログオンなどの経路で対象アカウントとして認証できるかを確かめてください。業務の周期が長い端末は監視期間に一度も証明書で認証しない場合があるため、日次監視に異常がないことだけを根拠にせず、実際の認証成功を確かめてください。

さらに詳しく：[3.1.1 役割サービスの分担と境界](#ch57-role-services-da233ae)、[3.3.1 主体ごとの通信の経路とポート](#ch57-transport-permissions-6b9871e)

実機で確かめる：[4.4 自動登録ポリシー適用前後の証明書ストアを確認する](#ch57-observe-enrollment-renewal)

<a id="ch57-observe-autoenrollment-cert-store" name="ch57-observe-autoenrollment-cert-store"></a>

#### 2.4.6 自動登録ポリシーのレジストリ値と CA 個人ストアの表示

自動登録ポリシーの適用状態はレジストリキー `HKLM:\SOFTWARE\Policies\Microsoft\Cryptography\AutoEnrollment` に表れ、CA 自身の署名用証明書と秘密鍵は個人ストア `Cert:\LocalMachine\My` に格納されています（[2.8.1節](#ch57-key-and-ca-recovery-cbfb471)）。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Cryptography\AutoEnrollment' -ErrorAction SilentlyContinue | Format-List
Get-ChildItem Cert:\LocalMachine\My | Select-Object -First 6 Subject,NotAfter,HasPrivateKey | Format-Table -AutoSize
```

<a id="ch57-screen-verify-50-25" name="ch57-screen-verify-50-25"></a>

![画面57-4 AutoEnrollment ポリシー キーと LocalMachine\My の証明書一覧](../images/captures/VERIFY-57-25.png)

**画面57-4**　AutoEnrollment ポリシー キーと LocalMachine\My の証明書一覧

[画面57-4](#ch57-screen-verify-50-25)では、1つ目の `Get-ItemProperty` が何も返しておらず、この CA サーバーにはコンピューター自動登録の GPO が適用されていない（`AEPolicy` が未構成の状態にある）ことが分かります（自動登録 GPO を有効化したクライアントでは、このキーに `AEPolicy` の値が作成されます。2.4.1節、[4.4.1節](#ch57-screen-verify-50-08-a-section)）。2つ目の `Cert:\LocalMachine\My` には、CA 自身の署名用証明書（`NotAfter: 2031/11/11`、`HasPrivateKey: True`）が 1件格納されており、CA サービスがこのコンピューターストアに関連付けられた秘密鍵を使って証明書や CRL に署名していることが確認できます。

<a id="ch57-chain-of-trust" name="ch57-chain-of-trust"></a>

### 2.5 CA の階層と証明書チェーン

証明書を受け取る側は、提示された証明書から発行 CA、さらに上位の Root CA へとたどる経路を組み立て、自身が信頼する Root に届くかを検証します。CA の階層設計と信頼ストアの配布状態が、チェーン構築の成否を決めます。

<a id="ch57-chain-of-trust-e003c24" name="ch57-chain-of-trust-e003c24"></a>

#### 2.5.1 CA 階層、オフライン Root、CA 鍵の更新

二階層の典型例では Root CA が Issuing CA の証明書に署名し、Issuing CA が利用者やサービスの証明書に署名します。各 CA は自分が発行した証明書の失効情報に責任を持ちます。Root CA の CRL は Root CA が発行した Issuing CA 証明書などの状態を示し、利用者証明書の失効一覧ではありません。[[5]](#ch57-ref-5)[[6]](#ch57-ref-6)

オフライン Root の目的は、上位秘密鍵へ到達するネットワーク攻撃面を減らすことです。Root を停止しても検証者がチェーンと失効を確認できるよう、Root CA 証明書と Root の CRL は必要な検証側へ配布できる状態に保ちます。公開サーバーを Root 本体と分離し、管理された媒体などで署名済みファイルだけを運ぶ設計が一般的です。オフライン環境から公開サーバーまでの運び方を[図57-8](#figure-57-certificate-services-16)に示します。

<a id="figure-57-certificate-services-16" name="figure-57-certificate-services-16"></a>

![図57-8 オフライン Root の署名済みファイルの公開](../images/57-certificate-services-16.png)

**図57-8**　オフライン Root の署名済みファイルの公開

[図57-8](#figure-57-certificate-services-16)の構成では、オフラインに置かれた Root とその秘密鍵はネットワークから切り離されたまま保持されます。Root が署名した CA 証明書と CRL は管理された媒体へ書き出し（①）、オンライン側の公開サーバーへ配置します（②）。検証する側は公開サーバーからそれらのファイルを取得します（③）。公開サーバーに置くのは署名済みのファイルだけであり、Root の秘密鍵は一切置きません。

Root を長期間オフラインにするなら、その間に Root 発行証明書の失効をどう公表するか、Root CRL の次回公開期限をだれが管理するかを決めます。長い CRL 有効期間は操作頻度を下げますが、変更を検証側が知るまでの猶予も長くなり得ます。オフラインの Root では、文書化された要件がない限りデルタ CRL を避けます。デルタ CRL を常用すると、更新頻度とオフライン運用が衝突するためです。[[5]](#ch57-ref-5)[[33]](#ch57-ref-33) Root の CRL の有効期間は `CRLPeriod`／`CRLPeriodUnits`（[3.5節](#ch57-settings-limits)）で決まります。[[54]](#ch57-ref-54) 後継の CRL は、現在の CRL の期限が切れる前に公開し、すべての取得先へ届ける必要があります。重複期間は、公開から取得先に届くまでの実際の遅延を覆う長さにします。[[33]](#ch57-ref-33)

オフライン Root やスタンドアロン CA の証明書と CRL は、`certutil -dspublish` で AD DS に公開します。証明書は `certutil -dspublish -f <証明書ファイル> RootCA` で AD DS の信頼されたルートのストア（[3.2.3節](#ch57-ca-records-c748fe6)の `Certification Authorities`）へ、`SubCA` を指定すると CA オブジェクトへ、`NTAuthCA` を指定すると `NTAuthCertificates` へ公開します。CRL は `certutil -dspublish -f <CRL ファイル> <CDP コンテナー名>` で CDP コンテナーへ公開し、コンテナー名には通常 CA のコンピューター名を指定します。`-f` は、AD DS に新しいオブジェクトを作るためのオプションです。[[36]](#ch57-ref-36)[[34]](#ch57-ref-34) HTTP の公開先へのコピーは、これとは別の作業です。公開した後は、Enterprise PKI（`pkiview.msc`）の `CA Certificate`、`AIA Location`、`CDP Location` の状態が `OK` になることを確かめます（[4.7.3節](#ch57-screen-verify-50-13-a-section)）。[[34]](#ch57-ref-34)

CA 証明書の更新では同一鍵で新しい CA 証明書を作る場合と、新しい CA 鍵を導入する場合を分けます。旧鍵で署名した利用者証明書が残っていれば、旧 CA 証明書、旧鍵に対応する失効情報、関連する OCSP 署名者を保持する必要があります。新 CA 鍵の公開と同時に古い CA 鍵を削除してよいとは限りません。

CA は起動するときに、期限切れのものも含めて、CA に発行されたすべての鍵と証明書を列挙します。そのうち 1枚でもローカルコンピューターの個人ストアから消えていると、証明書サービスは起動しません。CA 証明書を更新するたびに、その拇印がレジストリ（`CertSvc\Configuration\<CA名>`）の `CaCertHash` に追加されます。`CaCertHash` の拇印の数と、個人ストアにある CA 証明書の数は一致している必要があります。[[55]](#ch57-ref-55)

歴史的背景として、Root 更新時のクロス証明書、括弧付きの CA 証明書ファイル名、鍵世代ごとの CRL 名は、新旧の信頼経路を共存させる仕組みと結び付いています。ファイル名の括弧番号は単に「最新 CRL を何回公開したか」を表す通し番号ではありません。現在の公開ファイルがどの世代に属するかは、CA 証明書、AKI、CRL 署名鍵の対応から判断します。過去のファイル名の例だけでは現行の命名規則や鍵の対応を確定できません。[[1]](#ch57-ref-1)

<a id="ch57-chain-of-trust-a2dea31" name="ch57-chain-of-trust-a2dea31"></a>

#### 2.5.2 チェーンの構築と信頼アンカー

検証者がチェーンを構築するときにたどる署名階層と、失効情報の取得経路の関係を[図57-9](#figure-57-certificate-services-03)に示します。

<a id="figure-57-certificate-services-03" name="figure-57-certificate-services-03"></a>

![図57-9 署名階層と失効情報の取得](../images/57-certificate-services-03.png)

**図57-9**　署名階層と失効情報の取得

[図57-9](#figure-57-certificate-services-03)では、検証者が利用者証明書から上位 CA へ署名階層をさかのぼって経路を構築し、並行して公開先から失効情報を取得します。ただし、Root の公開情報を取得できてもそれだけで Root を信頼したことにはならず、信頼の根拠は検証者自身の信頼ポリシーにあります。また、Root の CRL と Issuing CA の CRL はそれぞれ別の階層を証明するものであり、OCSP は署名済みの状態回答を返します。検証者が保持するキャッシュは各主体ごとに独立しており、CA の失効登録と瞬時に同期するわけではありません。

チェーン構築では Issuer 名、AKI/SKI（発行された証明書の AKI と CA 証明書の SKI の一致は[4.3.1節](#ch57-screen-verify-50-06-a-section)で確認できます）、手元の中間証明書、AIA 取得先などを使って候補を探します。候補経路ができた後、署名、期間、CA としての制約、用途、ポリシー、失効などを評価します。AIA は不足している中間 CA 証明書を見つける手掛かりであり、そこから取得した Root 証明書を自動的に信頼させる命令ではありません。[[5]](#ch57-ref-5)[[18]](#ch57-ref-18)[[30]](#ch57-ref-30)

信頼アンカーは、検証側が別の安全な手段で信頼した公開鍵やルート証明書です。自己署名 Root の署名をその Root 自身で検証できても、正当な組織の Root であることまでは証明されません。AD DS やグループポリシー、管理されたイメージ、MDM（モバイルデバイス管理）などの配布経路の認可と監査が信頼の起点になります。

Windows 証明書ストアは Current User、Local Machine、サービスの文脈を持ち、論理ストアが複数の物理ストアをまとめて見せる場合があります。管理者のユーザーストアで検証が成功しても、サービス実行主体のストアで同じ結果になるとは限りません。証明書一覧の重複も実体の複製とは限りません。[[18]](#ch57-ref-18)

チェーンが1つとは限りません。CA 更新、クロス認証、中間 CA の複数証明書によって、複数の経路が候補になります。検証結果には、選ばれた Root、各段の EKU やポリシー、情報を取得した公開先が関わります。TLS ではサーバー名が一致しなければ、信頼チェーンが正常でも接続は失敗し得ます。逆に、名前が一致しても、未信頼の Root や失効した証明書が受け入れられるわけではありません。

さらに詳しく：[3.2.3 AD DS の PKI コンテナー](#ch57-ca-records-c748fe6)、[3.4.2 ML-DSA の対応と条件](#ch57-platform-changes-9ab6464)

実機で確かめる：[4.11.2 証明書ストアと検証の結果の確認](#ch57-certificate-diagnostics-1056be3)

<a id="ch57-revocation-crl" name="ch57-revocation-crl"></a>

### 2.6 失効と CRL

チェーンが信頼できても、有効期間内の証明書が途中で取り消されていることがあります。CA は取り消しを失効として記録してベース CRL とデルタ CRL で公開し、検証側は取得した CRL と失効理由コードから有効性を判定します。

<a id="ch57-revocation-crl-01cd144" name="ch57-revocation-crl-01cd144"></a>

#### 2.6.1 CRL の形式と失効が伝わる時間

失効は、CA が一度発行した証明書の利用を期間満了前に否定する手段です。失効を CA データベースへ登録した時点では、検証側はまだその証明書を拒否しません。CRL や OCSP として公開し、検証側がその情報を取得・検証する段階が必要です。検証者は、新しい CRL や OCSP の応答を取得するまで、キャッシュに従って証明書を信頼し続けます。公開や配布が壊れると、失効した証明書が使えたままになります。[[1]](#ch57-ref-1)[[19]](#ch57-ref-19)[[33]](#ch57-ref-33)

CA で証明書を失効させてから検証する側がそれを認識するまでには、複数の段階があります（[図57-10](#figure-57-certificate-services-13)）。

<a id="figure-57-certificate-services-13" name="figure-57-certificate-services-13"></a>

![図57-10 失効が検証する側に伝わるまでの5つの段階](../images/57-certificate-services-13.png)

**図57-10**　失効が検証する側に伝わるまでの5つの段階

[図57-10](#figure-57-certificate-services-13)のとおり、失効が検証側へ伝わるまでには5つの段階があり、各段階には「そこで起きること」と「まだ起きないこと」の境目があります。CA が失効を登録した段階ではデータベースに記録されるだけで、CRL にも OCSP にもまだ反映されません。CRL を公開すると CRL Number は増えますが、公開先に届いたとは限りません。公開先に届いても、Online Responder が取り込むまで OCSP の回答は変わらず、さらに検証する側はキャッシュの期限が切れるまで古い情報を使い続けます。

CRL の基本要素は Issuer、This Update、Next Update、失効証明書のシリアル番号と失効時刻、理由などのエントリー拡張、CRL Number、署名アルゴリズムと署名値です。AKI は署名鍵の特定を助けます。デルタ CRL では deltaCRLIndicator が対応するベース CRL を示します。証明書の `NotAfter` は証明書そのものの有効期間の終わり、CRL の `Next Update` は次の CRL が出るべき時刻で、同じ「期限」ではありません。[[30]](#ch57-ref-30)

CRL Number は、同じ CA が発行する CRL の順番を示す連番であり、CA 証明書ファイル名の鍵世代番号と同じものではありません。失効証明書一覧が空でも CRL は意味を持ちます。「その範囲に、この時刻の発行者が公表する失効はない」という署名済みの状態情報です。ただし未知のシリアル番号について発行の事実や対象者の本人性まで証明するものではありません。

バージョン 2 CRL には Reason Code、Invalidity Date、Certificate Issuer、Issuer Alternative Name、Issuing Distribution Point などの拡張があります。形式が拡張を定義していることと、Windows CA がその拡張を生成することは別です。Issuing Distribution Point 拡張については、現行の CA では CDP の各エントリーの `AddToCrlIdp` で、CRL のこの拡張に入れる URL を選べます（`Get-CACrlDistributionPoint` で確認できます）。[[33]](#ch57-ref-33) Windows Server 2025 の Enterprise CA の既定の構成では、4つの CDP エントリーのどれも `AddToCrlIdp` が `False` で、`certutil -dump` で見たベース CRL・デルタ CRL のどちらにも Issuing Distribution Point 拡張（`2.5.29.28`）はありません。既定のベース CRL に入る拡張は、`CA Version`、`CRL Number`、`Next CRL Publish`、`Freshest CRL`（`2.5.29.46`。デルタ CRL の [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）の URL）、`Published CRL Locations` です。

Next Update は新しい CRL を公開すべき時刻を知らせます。CA が CRL を書き出しても、Web サーバーへの転送や複製が止まれば、古いファイルが配られ続けます[[33]](#ch57-ref-33)。また、HTTP 公開先が200応答を返すだけでは、内容が新しいこと、正しい CA 鍵で署名されていること、対象証明書の範囲を含むことを保証しません。そのため、ファイルの時刻だけでは足りず、監視は公開ファイルの時刻、CRL 内部の時刻と番号、署名、対象鍵世代まで含めます。

実機で確かめる：[4.6.1 失効の前の CRL と公開後の変化](#ch57-screen-verify-50-09-a-section)

<a id="ch57-revocation-crl-49ce9a4" name="ch57-revocation-crl-49ce9a4"></a>

#### 2.6.2 ベース CRL とデルタ CRL

ベース CRL は対象範囲の失効状態の基準を提供し、デルタ CRL は指定されたベース以後の変更を提供します。デルタ CRL は直前に公開されたデルタとの差分を積み重ねて読むログではありません。対応する有効なベースとデルタの組み合わせで評価します。デルタはベースがなければ役に立ちません。[[1]](#ch57-ref-1)[[30]](#ch57-ref-30)[[33]](#ch57-ref-33)

ベース CRL とデルタ CRL が互いを参照し合い、検証側で組み合わされる仕組みを[図57-11](#figure-57-certificate-services-14)に示します。

<a id="figure-57-certificate-services-14" name="figure-57-certificate-services-14"></a>

![図57-11 ベース CRL とデルタ CRL の組み合わせ](../images/57-certificate-services-14.png)

**図57-11**　ベース CRL とデルタ CRL の組み合わせ

[図57-11](#figure-57-certificate-services-14)に整理した関係では、ベース CRL は Freshest CRL 拡張でデルタ CRL の取得先を示し、デルタ CRL は Delta CRL Indicator で基礎となるベース CRL の番号を示すことで互いを参照します。検証する側は両方を取得して組み合わせることで最新の失効状態を把握します。デルタ CRL だけでは失効状態がそろわず、保留の解除もデルタ CRL 上に Remove from CRL として現れます。

デルタは大規模な CA で毎回大きなベースを配布する負荷を減らせますが、検証側が両方に到達して組み合わせを検証できることが条件になります。完全な失効状態を構成するには、有効で同一鍵世代・同一適用範囲のベース CRL が必須です。検証側の実装がデルタに対応している場合に帯域削減の効果が得られるため、CA の設定とあわせて検証側の対応状況を確認します。

Certificate Hold の解除では Remove From CRL がデルタの変更として使われます。removeFromCRL（8）はデルタ CRL にだけ現れ、ベース CRL で Certificate Hold として載せた証明書を、保留の解除で運用に戻すことを示します。保留した証明書を復帰させる操作は、証明書マネージャー（CA の Security タブの Issue and Manage Certificates）の役割です[[33]](#ch57-ref-33)。永久失効を単純に一覧から消して復活させる運用とは異なります。失効履歴と利用当時の状態を後から説明するには、公開したベースとデルタの履歴を保全する必要があります。[[30]](#ch57-ref-30)

公開周期、重複期間、キャッシュ、タイムアウト、時計のずれは相互に作用します。失効が伝わる時間は実際の CA 設定と生成した CRL によって決まるため、過去の資料の既定例をそのまま当てはめず、現行 CA の値を読んで評価します。ベース CRL の有効期間は `CRLPeriod`／`CRLPeriodUnits`、デルタ CRL の有効期間は `CRLDeltaPeriod`／`CRLDeltaPeriodUnits` で決まり、`certutil -getreg CA\CRLPeriod` などで現在の値を読めます（[3.5節](#ch57-settings-limits)）。[[36]](#ch57-ref-36)[[54]](#ch57-ref-54)

Windows Server 2025 の Enterprise CA を `CAPolicy.inf` なしで構成した既定値は、ベース CRL が `CRLPeriod = Weeks`・`CRLPeriodUnits = 1`（1週間）、デルタ CRL が `CRLDeltaPeriod = Days`・`CRLDeltaPeriodUnits = 1`（1日）です。

重複期間の値は `CRLOverlapPeriod`／`CRLOverlapUnits`（ベース CRL）と `CRLDeltaOverlapPeriod`／`CRLDeltaOverlapUnits`（デルタ CRL）で、既定はそれぞれ `Hours`／`0` と `Minutes`／`0` です。既定の CA で読んだ例では、重複期間の値が `0` でも、CRL の有効期限は次回の公開予定より後になりました。ベース CRL は 22:04 に公開されて `ThisUpdate` が 21:54（10分前）、`NextUpdate` が公開から 7日と 12時間 10分後の 10:14 で、次回の公開予定 `CRLNextPublish`（7日後の 22:04）より 12時間 10分後でした。デルタ CRL も同様に、`NextUpdate` は次回の公開予定（`CRLDeltaNextPublish`、1日後）より 12時間 10分後でした。公開の間隔と CRL の有効期間は別の設定で、重複期間は、CA の公開、複製、ファイルの転送、クライアントへの到達までの実際の遅延を覆う長さにします。[[33]](#ch57-ref-33) 公開周期を短くしても、有効なキャッシュを保持するアプリケーションは期限が切れるまで古い CRL を使い続ける場合があり、逆に周期を長くしすぎると障害時の失効通知が遅れます。

デルタを使うかどうかは許容できる失効通知の遅延、対象数、回線帯域、LDAP 複製負荷、クライアント能力、公開サーバーの冗長性によって決まります。ベースの配布負荷を減らせても、対応する2つの状態情報を維持する負担が加わります。オフラインのルート CA では、文書化された要件がない限りデルタ CRL を避けます[[33]](#ch57-ref-33)。小規模なオフライン Root では、その負担に見合う効果が得られず、運用の複雑さだけが増えることがあります。

実機で確かめる：[4.6.2 保留の後のデルタ CRL と保留解除](#ch57-screen-verify-50-10-a-section)

<a id="ch57-revocation-crl-200c7c1" name="ch57-revocation-crl-200c7c1"></a>

#### 2.6.3 失効の理由、停止、侵害、廃止

失効理由は状況に応じて使い分けます。Key Compromise は利用者鍵の漏えいや紛失、CA Compromise は CA 署名鍵の侵害、Affiliation Changed は所属関係の変更を表します。Superseded は置換、Cessation of Operation は用途や運用の終了、Certificate Hold は一時保留です。Unspecified は理由を特定しません。CA 管理コンソールの選択肢は以上ですが、`certutil -revoke` では `Privilege Withdrawn` と `AA Compromise` も指定できます（失効ポリシーが求め、かつ検証側の解釈を確認した場合に限って使います）[[33]](#ch57-ref-33)。理由によって後の扱いが変わり、解除できるのは Certificate Hold だけです（[2.6.1節](#ch57-revocation-crl-01cd144)、[2.6.2節](#ch57-revocation-crl-49ce9a4)）。理由コードに加えて、人が理解できる事故・変更記録を別に保持します。[[1]](#ch57-ref-1)[[30]](#ch57-ref-30)

CA Compromise の影響は個々の利用者証明書の失効より大きいです。上位 CA が侵害された下位 CA 証明書を失効し、その失効情報を検証側へ届け、必要に応じて信頼アンカーを撤回し、再発行します。侵害された CA の署名鍵は攻撃者も使えるので、その鍵で署名された状態情報は攻撃者にも作れます。侵害された CA 自身が公表する状態だけでは、安全が回復したことの根拠になりません。Root 秘密鍵の侵害では、Root 自身が自分を失効したという署名だけで検証側の信頼アンカーが自動的に外れるわけではありません。

退職者の AD アカウントを無効化したことと、その証明書を失効したことも別です。ドメイン認証では無効化が作用しても、AD アカウントを参照しない別アプリケーション、署名検証、外部 TLS などでは証明書のライフサイクルが独立している場合があります。どの検証側が何を検証するかに合わせて両方の措置を設計します。

CA が新規発行を停止しただけなら、残存証明書の CRL 配布や回復のために運用を継続する必要があります。証明書が残っているのに CA、公開 URL、バックアップを一括で廃棄すると、認証と長期データアクセスを失います。CA 廃止計画は最後の対象証明書、旧鍵世代、署名時刻を扱う用途、監査保持義務まで見て作ります。

一時保留を多用すると、ある時点で証明書が有効だったかを後から評価しにくくなります。Certificate Hold は、後から復活できる便宜だけで選んでよい理由コードではありません。失効理由の選択や有効性の再開は明示的な承認を必要とするポリシー上の変更であり（保留した証明書を復帰させる操作は、証明書マネージャーの権限で行います[[33]](#ch57-ref-33)）、障害時に認証だけを暫定的に救済する操作とは異なります。

さらに詳しく：[3.2.2 CA の監査とイベントログ](#ch57-security-audit)、[3.5 設定値・既定値・上限の一覧](#ch57-settings-limits)

実機で確かめる：[4.6 ベース CRL とデルタ CRL の失効情報を確認する](#ch57-observe-revocation-crl)

<a id="ch57-observe-crl-dump-numbers" name="ch57-observe-crl-dump-numbers"></a>

#### 2.6.4 デルタ CRL の CRL Number と基礎ベース番号の表示

`CertEnroll` フォルダーに配置された CRL ファイルを `certutil -dump` で読むと、定期公開によって進んだ `CRL Number` と `Delta CRL Indicator` の関係が表示されます（[4.6.2節](#ch57-screen-verify-50-10-a-section)）。

```powershell
$crl = (Get-ChildItem 'C:\Windows\System32\CertSrv\CertEnroll\*.crl' | Select-Object -First 1).FullName
certutil -dump $crl | Select-String -Pattern 'Issuer:|ThisUpdate:|NextUpdate:|CRL Number|Delta' | Select-Object -First 14
```

<a id="ch57-screen-verify-50-28" name="ch57-screen-verify-50-28"></a>

![画面57-5 CertEnroll 配下 CRL ファイルの certutil -dump 出力（Issuer・ThisUpdate・NextUpdate・CRL Number）](../images/captures/VERIFY-57-28.png)

**画面57-5**　CertEnroll 配下 CRL ファイルの certutil -dump 出力（Issuer・ThisUpdate・NextUpdate・CRL Number）

文字コード順で `<CA名>+.crl` が `<CA名>.crl` より先に並ぶため、`Select-Object -First 1` ではデルタ CRL（`+.crl`）が選ばれています。[画面57-5](#ch57-screen-verify-50-28)では、`ThisUpdate: 2026/11/26 2:15`、`NextUpdate: 2026/11/27 14:35` とともに、`CRL Number=0f`（10進で 15）および `Delta CRL Indicator` の `Minimum Base CRL Number=0e`（10進で 14）が確認できます。CRL の番号は定期公開のたびに増加するため（4.6.2節では `04` の段階を確認しています）、この画面ではベース CRL が `0e`、その後に単独公開されたデルタ CRL が `0f` になっています。この画面から、検証側がこのデルタ CRL を番号 `0e` 以上の有効なベース CRL と組み合わせて評価することが読み取れます[[30]](#ch57-ref-30)。

<a id="ch57-ocsp-publication" name="ch57-ocsp-publication"></a>

### 2.7 OCSP と失効情報の公開先

証明書ごとの失効状態をオンラインで問い合わせる仕組みが OCSP です。CRL も OCSP も証明書に埋め込まれた AIA・CDP の URL から取得されるため、Online Responder の構成と公開先 URL の維持が、既発行証明書や CA 鍵更新時の検証可否を左右します。

<a id="ch57-ocsp-publication-5164aef" name="ch57-ocsp-publication-5164aef"></a>

#### 2.7.1 OCSP、キャッシュ、検証結果の限界

OCSP は CA から毎回 CRL 全体をダウンロードする代わりに、特定証明書の状態について署名された回答を取得する方式です。Windows Online Responder では、CA と鍵世代に対応する失効構成（revocation configuration）、失効データ取得元、応答署名証明書を管理します。応答署名者の鍵は利用者鍵でも CA の一般発行鍵でもありません。[[19]](#ch57-ref-19)

Online Responder の内部構造と、検証する側からの問い合わせに応答する流れを[図57-12](#figure-57-certificate-services-15)に示します。

<a id="figure-57-certificate-services-15" name="figure-57-certificate-services-15"></a>

![図57-12 Online Responder が失効状態を答える流れ](../images/57-certificate-services-15.png)

**図57-12**　Online Responder が失効状態を答える流れ

[図57-12](#figure-57-certificate-services-15)の仕組みでは、Online Responder の内部にある失効プロバイダーがまず CA が公開した CRL を取り込みます（①）。検証する側から OCSP で状態の問い合わせを受けると（②）、応答者は対象の CA と鍵世代に対応する失効構成に従い、応答署名証明書で署名した状態を返します（③）。この応答署名証明書は応答者自身のものであり、CA の発行鍵とは別物です。また、CA が新しい CRL を公開しても、応答者が次に取り込むまで OCSP の回答は変わりません。

OCSP の回答が示すのは対象証明書の失効状態だけであり、`good` は有効範囲内で未失効、`revoked` は失効済み、`unknown` は応答者が対象証明書の状態を把握していないこと（通信断とは別の応答）を表します[[31]](#ch57-ref-31)。接続や認証を許可するかどうかは別の判断なので、`good` が返った後も、利用側はチェーンの信頼、TLS の DNS 名一致、アカウントとの対応付けをそれぞれ検証します。

委任 OCSP 署名者には、OCSP Signing 用途と適切な発行者関係が必要になります。この委任は同じ CA 鍵との関係で検証されるため、CA の名称が同じでも、旧鍵発行の利用者証明書と新鍵発行の OCSP 署名者が自動的に適合するとは限りません。CA 鍵更新後も、旧鍵世代ごとに良好状態と失効状態の回答が正しく検証されることが、継続利用の条件になります。[[19]](#ch57-ref-19)[[31]](#ch57-ref-31)

キャッシュは端末のチェーンエンジン、アプリケーション、応答者、HTTP のプロキシなどの中継機器に存在し得ます。CA に失効を記録した時刻、CRL 公開時刻、応答者が取り込んだ時刻、クライアントが新回答を使った時刻は別です。OCSP を設置しても、失効が常に即時に反映されるとは限りません。Windows のチェーンエンジンがキャッシュした CRL は、`certutil -setreg chain\ChainCacheResyncFiletime @now` で事実上消去できます。[[36]](#ch57-ref-36)

失効情報を取得できない場合に拒否するか、取得不能として報告しつつ別の条件で継続するかは、API のフラグとアプリケーションの判断に依存します。一般的な証明書表示が正常でも、アプリケーションがオンラインで失効を確認したとは限りません。正しい証明書、失効証明書、古いデータ、停止した公開先を分けた試験が必要です。

複数の Online Responder へ要求を分散することと、応答者の設定をそろえることは別です。`Array Configuration` から応答者ごとの失効構成を確認し、各ネットワークから有効な証明書と失効済みの証明書の両方で応答を検証します[[19]](#ch57-ref-19)。外部の負荷分散は要求先を選ぶだけで、失効構成を作成・同期しません。署名証明書とその期限、失効情報の取得状態、検証側の OCSP の結果を応答者ごとに確認します。管理画面のノード名や TCP の疎通だけでは、構成が同じことや失効状態が正しく返ることの根拠にはなりません。

実機で確かめる：[4.7.1 Online Responder の失効構成と状態](#ch57-screen-verify-50-11-a-section)

<a id="ch57-ocsp-publication-358432c" name="ch57-ocsp-publication-358432c"></a>

#### 2.7.2 AIA と CDP の公開先

AIA や CDP、OCSP の URL は、発行済み証明書の署名対象の一部です。CA の設定を変更しても、既存証明書の拡張値は更新されません。サーバー移行時に新 URL だけを用意すると、古い証明書は古い URL へ問い合わせ続けます。CDP の構成を変更しても、既発行の証明書は直らず、古い CDP を動かし続ける必要が残ります。変更した後は、新しいテスト証明書を発行して確かめます。[[5]](#ch57-ref-5)[[11]](#ch57-ref-11)[[20]](#ch57-ref-20)[[33]](#ch57-ref-33)

CDP の設定を変更しても、変更前と変更後に発行した証明書では書き込まれている取得先が異なります（[図57-13](#figure-57-certificate-services-18)）。

<a id="figure-57-certificate-services-18" name="figure-57-certificate-services-18"></a>

![図57-13 証明書に書かれた取得先は発行時の設定のまま残る](../images/57-certificate-services-18.png)

**図57-13**　証明書に書かれた取得先は発行時の設定のまま残る

[図57-13](#figure-57-certificate-services-18)から分かるとおり、変更前に発行した証明書には当時の設定である LDAP の URL だけが書き込まれており、変更後に発行した証明書になって初めて LDAP の URL に加えて HTTP の URL が含まれます。CA の CDP 設定を変更しても既発行の証明書の内容は書き換わらないため、変更前の証明書が有効なうちは LDAP の取得先を残しておく必要があります。

公開先の設計では CA ホスト名より長く使える論理名、内部・外部双方の DNS、HTTP アクセス、LDAP アクセス、プロキシ、ファイアウォールを考えます。HTTP 配布は CRL の CA 署名で完全性を確認できるため、公開ファイルの取得に利用者認証を不要とする設計が可能です。ただし公開先の改ざんや差し替えは可用性を壊すため、署名があるからサーバー管理が不要という意味ではありません。

HTTPS で公開する場合、公開サーバーの TLS 証明書の検証にも失効情報の取得が必要になることがあります。その検証が取得対象の CRL に依存すると、CRL を取得するために同じ CRL が先に必要になる循環が生じ得ます。公開用証明書と URL の寿命まで含めた依存関係が、公開先を利用できる条件になります。

CA がファイルを生成できること、公開先へ書き込めること、公開サーバーが最新ファイルを配信すること、検証側が読むことは4つの段階です。`certutil -CRL` は CA の構成に従ってファイルを書き出すだけで、Web サーバー、複製、転送が新しいファイルを届けたことは示しません[[33]](#ch57-ref-33)。AD DS への書き込み ACL、Server Message Block（SMB）共有への書き込み ACL、HTTP 読取、外部配布を別に監視します。CA 移行でコンピューターアカウントが変わった場合、旧公開先の ACL に旧 SID しか残っていないことが障害原因になります。[[11]](#ch57-ref-11)

Enterprise PKI（`pkiview.msc`）の監視では、CA のサービスが稼働したままでも公開側の HTTP サーバー（IIS）が停止すると、その HTTP 取得先の行だけがエラーに変わり、復旧すると `OK` へ戻ります（[4.7.3節](#ch57-screen-verify-50-13-a-section)）。ただし、`pkiview.msc` は検証者の側での一連の経路検証の代わりにはなりません。各ネットワークから `certutil -verify -urlfetch`（[4.11.2節](#ch57-certificate-diagnostics-1056be3)）で確かめます[[34]](#ch57-ref-34)。`pkiview.msc` の警告だけでは、AD のオブジェクトを削除すべき根拠になりません[[34]](#ch57-ref-34)。

Windows クライアントは、CDP の URL を並び順に試し、有効な CRL が得られるまで進みます[[19]](#ch57-ref-19)。そのため、公開 URL の試行は順序にも影響されます。到達不能な先頭 URL で時間を使った後に第二 URL へ進む場合、最終的に成功してもログオンが遅くなります。内部 LDAP だけを先頭にする構成が外部端末や非 Windows 機器に適するとは限りません。URL の数を増やすだけでは、耐障害性が上がったことになりません。

実機で確かめる：[4.7.2 CDP への HTTP URL 追加と前後比較](#ch57-screen-verify-50-12-a-section)、[4.7.3 pkiview.msc による公開先の検証](#ch57-screen-verify-50-13-a-section)

<a id="ch57-ocsp-publication-d695bd8" name="ch57-ocsp-publication-d695bd8"></a>

#### 2.7.3 例：発行 CA の鍵を更新し、OCSP を継続する

説明用の設計例として、Issuing CA を新しい鍵で更新する場合を考えます（CA 鍵の更新は[2.5.1節](#ch57-chain-of-trust-e003c24)）。CA が新しい鍵になっても、旧鍵で署名されたリーフ証明書は残ります。そのため新旧 CA 証明書を検証側へ届け、各鍵世代に対応する CRL 公開と OCSP 回答を継続します。OCSP 署名者の選択と信頼の条件は CA の名前だけでは決まりません。旧鍵の対象と新鍵の対象を分けて、署名者、失効構成（revocation configuration）、データ取得を確認します。[[19]](#ch57-ref-19)

更新時の評価対象は少なくとも、旧証明書の良好状態、旧証明書の失効、新証明書の良好状態、新証明書の失効、公開先停止、応答署名証明書更新となります。CA の管理コンソールで新証明書が表示されることや、OCSP の TCP 接続が成功することだけでは、この組み合わせの検証になりません。旧鍵世代と新鍵世代では、署名者と回答が別々に検証されるためです。

ここで旧 URL を新 URL へ置換しても、旧証明書が新 URL を見るわけではありません。旧 CRL と旧 AIA/OCSP の公開先を継続するか、対象証明書を計画的に置換します。古い公開先を撤去する時点は、その公開先を埋め込んだ証明書と残存用途の依存が解消した日で判断します。[[5]](#ch57-ref-5)[[11]](#ch57-ref-11)[[20]](#ch57-ref-20)

さらに詳しく：[3.1.1 役割サービスの分担と境界](#ch57-role-services-da233ae)、[3.5 設定値・既定値・上限の一覧](#ch57-settings-limits)

実機で確かめる：[4.7 OCSP の状態と失効情報の公開先を確認する](#ch57-observe-ocsp-publication)

<a id="ch57-key-and-ca-recovery" name="ch57-key-and-ca-recovery"></a>

### 2.8 鍵の保護と CA の回復

証明書による認証と暗号化は、申請者と CA の秘密鍵が適切に保護されていることを前提に成り立ちます。秘密鍵の保管方式（CSP・CNG/KSP・TPM/HSM）、暗号化鍵のアーカイブと回復、および CA 全体のバックアップと復元要件が PKI の継続性を支えます。

<a id="ch57-key-and-ca-recovery-cbfb471" name="ch57-key-and-ca-recovery-cbfb471"></a>

#### 2.8.1 鍵の保存：CSP、CNG/KSP、DPAPI、ハードウェア

CryptoAPI/CSP と CNG/KSP は異なる世代の暗号 API・プロバイダー構造です。現行 AD CS のすべてから CSP 互換性が消えたわけではありません。PKI の設計の解説[[5]](#ch57-ref-5)も CSP と KSP の両方を扱います（[2.1.3節](#ch57-screen-verify-50-01-a-section)でも CNG の KSP を確認します）。一方、ML-DSA など耐量子暗号（Post-Quantum Cryptography、PQC）の機能では CNG KSP が必要で、レガシ CSP はその機能の対象外です。[[5]](#ch57-ref-5)[[21]](#ch57-ref-21)

証明書ストアの公開証明書は秘密鍵と関連付けられますが、秘密鍵の実体は同じ証明書ファイルにあるとは限らず、鍵を作ったプロバイダーが管理します。ソフトウェアプロバイダー、TPM、スマートカード、HSM では、保存場所と使える条件がそれぞれ違います。`HasPrivateKey` が True であることは、対応する秘密鍵があることを示すだけで、サービスの実行アカウントがその鍵で署名できることまでは示しません。[[18]](#ch57-ref-18)

歴史的な RSA CSP ではユーザープロファイルの RSA フォルダー、DPAPI（Windows のデータ保護 API）のマスター鍵、3DES による保護が説明されています。この配置と方式は、CNG KSP、TPM、現行 DPAPI のすべての鍵保存形式に共通するものではありません。現在の鍵のバックアップには、そのプロバイダーに適合した方式が必要であり、単なるフォルダーコピーや過去のマスター鍵長を設計の根拠にはできません。[[1]](#ch57-ref-1)

ハードウェア鍵の「非エクスポート」は、秘密鍵の抽出を防ぎますが、認可された署名呼び出しの悪用まで自動的に防ぐわけではありません。HSM を使っていても、CA サービスが不正な発行を許可できる状態なら HSM はその署名要求を処理してしまう場合があります。署名を要求できる主体が不正な発行を求める経路は、鍵の保護だけでは塞げないためです。鍵管理、CA ポリシー、管理者権限、OS 保護、監査を重ねる必要があります。

TPM の鍵構成証明（TPM key attestation）は、申請する RSA 鍵が TPM（`Microsoft Platform Crypto Provider` KSP）で保護され、TPM 固有の Endorsement Key（EK）と暗号学的に結び付いていることを CA が検査する仕組みであり、テンプレートの「エクスポート不可」表示より強い証拠を扱います[[2]](#ch57-ref-2)[[45]](#ch57-ref-45)。CA が TPM を信頼する方式は、次の3種類です。

- User credential：利用者のドメイン資格情報に基づく方式
- EKCert：製造元が発行した EK 証明書チェーンを検証する方式
- EKPub：管理者が許可一覧に登録した EK 公開鍵の SHA-2 ハッシュと照合する方式

どの方式も、テンプレートの Compatibility（Windows Server 2012 R2／Windows 8.1 以降）、Cryptography、Key Attestation の各タブで構成します。成功した方式に応じて異なる発行ポリシー OID が証明書に付与されるため、利用側はどの保証水準で検証された鍵かを識別できます[[45]](#ch57-ref-45)。ただし鍵証明を有効にしても、証明書アカウントマッピングやアプリケーション認可の審査が不要になるわけではありません。ハードウェアに束縛した鍵と、だれの鍵であるかは別の判断です。

<a id="ch57-key-and-ca-recovery-e7109fb" name="ch57-key-and-ca-recovery-e7109fb"></a>

#### 2.8.2 秘密鍵のアーカイブと鍵回復

鍵アーカイブは暗号化データを失わないための回復手段であると同時に、組織がそのデータへアクセスできるエスクロー能力を持つ仕組みです。利用者の利益だけでなく、プライバシーと権限集中の影響があります。MS-WCCE はテンプレートの `CT_FLAG_REQUIRE_PRIVATE_KEY_ARCHIVAL` でこのポリシーを伝え、CA Exchange 証明書を転送時の保護に使うと説明します。[[4]](#ch57-ref-4)

アーカイブ要求は PKCS #10 だけでは表現できません。申請者は、CMS に埋め込んだ CMC 構造に申請と暗号化された鍵を含めます。CA は暗号化鍵のハッシュ、受信対象の CA Exchange 証明書、秘密鍵と申請公開鍵の一致などを検査します。鍵が暗号化されているだけで安全なアーカイブ要求が成立するわけではありません。[[22]](#ch57-ref-22)

申請者は CA Exchange 証明書を取得・検証し、その公開鍵で申請鍵を保護して送ります。CA は受信した内容の整合性を確認し、回復エージェント向けに保護した鍵 BLOB を保存して、通常の発行処理を続けます。これは概念上の流れであり、CA へ届ける転送時の保護と、長期回復のために KRA へ結び付ける保護には異なる鍵と役割があります。

KRA 公開証明書は鍵 BLOB を保護する受信者情報に使われ、KRA 秘密鍵は別の安全な保管下で管理します。CA データベースから回復 BLOB を取り出せる権限と、その BLOB を復号できる秘密鍵を分離すれば、二者による承認を構成できます。CA の Certificate Manager と KRA を同じ人にまとめるかは明示的なリスク判断です。鍵のアーカイブから回復までの流れと権限の分け方を[図57-14](#figure-57-certificate-services-19)に示します。

<a id="figure-57-certificate-services-19" name="figure-57-certificate-services-19"></a>

![図57-14 鍵のアーカイブと回復の流れ](../images/57-certificate-services-19.png)

**図57-14**　鍵のアーカイブと回復の流れ

[図57-14](#figure-57-certificate-services-19)のとおり、アーカイブ時にはまず①申請者が CA Exchange 証明書を取得して検証し、②その公開鍵で保護した秘密鍵を CMC 申請に含めて CA へ送ります。CA は内容を検査したうえで、回復エージェント向けに保護した鍵 BLOB をデータベースへ保存し、通常どおり証明書を発行します（③）。回復時には、Certificate Manager が CA データベースから鍵 BLOB を取り出し（④）、別の担当である KRA が自身の秘密鍵で復号します。取り出し権限と復号の秘密鍵を分けることで、二者承認の構成を成り立たせます。

この 2段階は certutil の 2つのコマンドに当たります。Certificate Manager は `certutil -GetKey <検索値> <出力ファイル>` で回復 BLOB を取り出します。検索値に一致する候補が 1 件のときの動作で、複数件に一致するとスクリプトが生成されます。検索値には、証明書の共通名、シリアル番号、拇印、サブジェクトキー識別子、要求者名（`domain\user`）、UPN を使えます。取り出したファイル（`.rec`）には、証明書チェーンと、KRA 証明書に向けて暗号化されたままの秘密鍵が入っています。KRA は自分の秘密鍵を使い、`certutil -RecoverKey <.rec ファイル> <PFX ファイル>` で PFX ファイルにします。`certutil -GetKey <検索値> recover <出力ファイル名>` で 2段階を一度に行うこともできますが、その場合は KRA の証明書と秘密鍵を同じ場所で使います。[[36]](#ch57-ref-36)

歴史的な実装には RSA 暗号化鍵のみを対象とする制約、3DES による鍵の包み、Enterprise Edition の制限などがありました。現在のアーカイブ可否もプロバイダーと鍵の利用条件に依存するため、利用する KSP と鍵属性がアーカイブに対応しているかを事前に確認します。ML-DSA は署名専用アルゴリズムであり、暗号化用の鍵アーカイブには対応する暗号化鍵を使います。紛失後に復号できるのは、あらかじめアーカイブしておいた秘密鍵に限られます。

鍵回復は新しい証明書の発行とは異なります。過去の暗号化データに必要なのは対応する旧秘密鍵であり、同じ Subject で新しい鍵を発行しても旧暗号文は復号できません。EFS の Data Recovery Agent はファイル復旧の仕組み、CA の Key Recovery Agent は証明書鍵アーカイブの仕組みであり、役割が異なります。

<a id="ch57-key-and-ca-recovery-374a3c7" name="ch57-key-and-ca-recovery-374a3c7"></a>

#### 2.8.3 CA のバックアップ、復元、移行、災害回復

復旧の単位は「秘密鍵がある」「データベースがある」だけではありません。CA の移行や復旧では、CA データベース、CA 秘密鍵、レジストリ、CAPolicy.inf、Enterprise CA の発行テンプレート一覧を別々に保存します[[11]](#ch57-ref-11)。Windows PowerShell の `ADCSAdministration` モジュールにある `Backup-CARoleService` と `Restore-CARoleService` では、`-KeyOnly`（CA 証明書と秘密鍵のみ。`-Password` で SecureString を指定して保護）と `-DatabaseOnly`（CA データベースのみ。`-Password` は指定不可）によって鍵とデータベースを分けて扱え、復元するときは、事前に `certsvc` サービスを停止してください[[46]](#ch57-ref-46)。HSM 鍵は HSM 製品のバックアップ手順に従います。

復元後の CA は、名称と証明書・鍵の対応、申請と発行履歴、失効状態、公開先、AD DS 上の発行サービス、テンプレート関連、書き込み権限が整合して初めて、以前の CA として動作できます。秘密鍵を持っていても、旧データベースを失ったまま発行を再開すれば、過去の失効と管理履歴を同じ形で扱えなくなります。

復旧では、移行や停止の期間より長い有効期間を持つ CRL を事前に公開しておく計画も欠かせません。クライアントは、キャッシュした CRL の有効期間が切れて初めて新しい CRL を取得するため、停止の間も CRL が有効であれば検証を続けられます[[11]](#ch57-ref-11)。ただし CRL の寿命を無制限に延ばして可用性を確保すると、失効認識を遅らせる可能性があります。そのため、変更する前の値を記録しておき、計画停止のための一時的な期間変更と平常時の失効サービス水準を区別して、復旧後に元の値へ戻ったかまで確認します。

移行では、元 CA の追加発行を停止し、同じ CA の名前と鍵を同時に 2台で動かさないことが重要です[[11]](#ch57-ref-11)。移行先を導入した後に元 CA 役割を削除すると、同じ CA 名称に関連する AD DS 設定を消して移行先を壊す可能性があります。移行元を残す例外を選ぶなら、停止と隔離、撤去する時期を含む計画が必要になります。

レジストリには CA 固有値とホスト固有値、OS 固有値が混在します。古いレジストリ全体を新ホストへそのまま戻さず、保存先パス、サーバー名、公開 URL、暗号プロバイダー、サービス連携の設定を1つずつ確かめてください。CA テンプレートの関連付けは AD DS にあるため、データベースの復元だけで元の発行一覧が再現されたとはいえません。

バックアップの暗号化パスワード、HSM の回復材料、旧鍵世代、KRA 鍵、公開先設定を含む復旧試験は隔離環境で実施してください。復元した CA を本番と同時稼働させることは試験ではありません。同じ CA の名前と鍵を持つ 2台が動くと、発行の記録と失効状態が 2か所に分かれてしまうためです（[まとめ](#ch57-summary)）。正常な申請の発行、保留、拒否、旧証明書の失効情報公開、鍵回復などの必要な機能を、承認された試験対象で確かめてください。

さらに詳しく：[3.2.1 CA データベースと永続状態の配置](#ch57-ca-records-fb1990b)、[3.4.2 ML-DSA の対応と条件](#ch57-platform-changes-9ab6464)

<a id="ch57-observe-ca-kra-flags-count" name="ch57-observe-ca-kra-flags-count"></a>

#### 2.8.4 鍵回復エージェント（KRA）設定の表示

CA における秘密鍵アーカイブの構成状態は、`certutil -getreg CA\KRAFlags` と `certutil -getreg CA\KRACertCount` で参照するレジストリ値に表れます（[3.5節](#ch57-settings-limits)）。

```powershell
certutil -getreg CA\KRAFlags | Select-Object -First 10
certutil -getreg CA\KRACertCount | Select-Object -First 8
```

<a id="ch57-screen-verify-50-26" name="ch57-screen-verify-50-26"></a>

![画面57-6 certutil -getreg による CA\KRAFlags および CA\KRACertCount 確認](../images/captures/VERIFY-57-26.png)

**画面57-6**　certutil -getreg による CA\KRAFlags および CA\KRACertCount 確認

[画面57-6](#ch57-screen-verify-50-26)では、`CertSvc\Configuration\<CA名>` 配下の `KRAFlags` と `KRACertCount` がどちらも `REG_DWORD = 0` になっています。これは CA に鍵回復エージェント証明書が 1枚も登録されておらず、秘密鍵アーカイブが未構成である既定状態を示します（[2.1.1節](#ch57-ca-architecture-9c5e19c)で述べたとおり、既定の CA データベースには利用者の秘密鍵は保存されません）。鍵アーカイブを行うテンプレートを発行するには、CA のプロパティの `Recovery Agents` タブで有効な KRA 証明書を登録し、`KRACertCount` を 1 以上にしてアーカイブを有効化する必要があります[[4]](#ch57-ref-4)[[22]](#ch57-ref-22)。

<a id="ch57-observations" name="ch57-observations"></a>

### 2.9 状態の確認に使う値とコマンド

AD CS の運用では、申請処理・証明書ストア・公開先の状態を分けて確認します。Request ID と Disposition は CA が申請をどう処理したか、Thumbprint と HasPrivateKey はストアにある証明書と秘密鍵の有無、CDP の Location の状態は公開先の CRL の取得結果を示します。

| 値・状態 | 意味 | 主な確認コマンド・ツール | 関連する節 |
| --- | --- | --- | --- |
| Request ID と Disposition | 特定の申請を識別し、CA が発行・保留・拒否・失効のどれで処理したかを示す | `certsrv.msc`、`certutil -view` | [4.8 CA の監査記録を有効化前後で確認する](#ch57-observe-ca-records)、[4.9 申請から失効までの CA の記録を確認する](#ch57-ca-records-4a1f62c) |
| Thumbprint と HasPrivateKey | ストアにある証明書を識別し、対応する秘密鍵があるかを示す（サービスのアクセス権は別判定） | `Get-ChildItem Cert:\LocalMachine\My`、`certutil -store` | [2.4.6 自動登録ポリシーのレジストリ値と CA 個人ストアの表示](#ch57-observe-autoenrollment-cert-store)、[4.11.2 証明書ストアと検証の結果の確認](#ch57-certificate-diagnostics-1056be3) |
| CDP / AIA / OCSP Location の状態と日時 | 公開先の CRL・CA 証明書・OCSP 応答を取得して検証した結果と次の更新時刻を示す | `pkiview.msc`、`certutil -verify -urlfetch` | [2.7.2 AIA と CDP の公開先](#ch57-ocsp-publication-358432c)、[4.7.3 pkiview.msc による公開先の検証](#ch57-screen-verify-50-13-a-section) |
| CA 構成・公開テンプレート・ACL | CA の動作形態、公開済みテンプレート一覧、CA レベル権限と KRA 構成を示す | `certutil -CAInfo`、`certutil -CATemplates`、`certutil -getreg CA\Security` | [2.1.3 CA コンソールのノードと CA 情報の表示](#ch57-observe-ca-architecture)、[3.2.5 CA データベースの配置と公開テンプレートの表示](#ch57-observe-ca-db-templates)、[3.3.3 CA の役割権限（セキュリティ記述子）の表示](#ch57-observe-ca-security-descriptor) |

<a id="ch57-details" name="ch57-details"></a>

## 3. 詳細：AD CS を支える内部の構造と仕様

<a id="ch57-role-services" name="ch57-role-services"></a>

### 3.1 役割サービスと CA の内部の構成

前提：[2.1 証明書サービスの役割と CA の構成](#ch57-ca-architecture)、[2.3 申請から発行までの流れ](#ch57-issuance-flow)、[2.4 登録の経路と証明書の更新](#ch57-enrollment-renewal)

[2.1節](#ch57-ca-architecture)の CA 構成は、複数の役割サービスと CA 内部のポリシー／終了モジュールに分かれて実装されます。どの部品が処理するかは、要求の形式と通信手順の組み合わせで決まります。

<a id="ch57-role-services-da233ae" name="ch57-role-services-da233ae"></a>

#### 3.1.1 役割サービスの分担と境界

申請者のコンピューターから CA へ申請が届く2つの経路と、秘密鍵がどこに留まるかを[図57-15](#figure-57-certificate-services-01)に示します。

<a id="figure-57-certificate-services-01" name="figure-57-certificate-services-01"></a>

![図57-15 発行経路と秘密鍵の所有境界](../images/57-certificate-services-01.png)

**図57-15**　発行経路と秘密鍵の所有境界

[図57-15](#figure-57-certificate-services-01)のとおり、直接登録（DCOM）と HTTPS 登録（① CEP からのポリシー取得、② CES への申請送信）のどちらでも、秘密鍵は申請者の端末にとどまり、CA へ届くのは公開鍵を含む申請だけです（[2.4.2節](#ch57-enrollment-renewal-a470c37)）。CEP はポリシーを取得して返し、CES は申請を中継し、CA が最終的な発行判断と署名を行います。CEP と CA エンジンはテンプレートや対象の情報を AD DS から取得します[[3]](#ch57-ref-3)[[7]](#ch57-ref-7)。

申請の受付から発行、失効状態の回答までは、次の役割サービスが分担します。発行を判断するのは、このうち CA だけです。

| 役割サービス | 役割 | 証明書の発行 |
| --- | --- | --- |
| Certification Authority | 証明書の発行、申請状態の管理、失効、CRL の署名と公開を行う | 発行を判断して署名する |
| CA Web Enrollment | ブラウザーを用いた対話的申請や申請ファイルのアップロード、発行済み証明書などの取得を提供する。自動登録の CEP/CES と同じものではない | 発行しない |
| CEP | 申請者が利用可能なテンプレートと発行者のポリシー情報を提供する | 発行しない |
| CES | HTTPS で申請を受け、CA へ中継し、結果を返す | 発行しない |
| NDES | SCEP でネットワーク機器などの申請を受ける登録機関（RA）として働く | 発行しない |
| Online Responder | 特定証明書の失効状態要求を処理し、OCSP 応答に署名する[[2]](#ch57-ref-2)[[7]](#ch57-ref-7)[[8]](#ch57-ref-8) | 新規証明書の発行を認可しない |

表のとおり、受付、中継、応答を CA 以外のサービスが行っても、発行を判断する主体はあくまで CA に残ります。

これらを一台に同居させることと、同一のセキュリティ境界として管理することは別です。インターネットに公開する IIS エンドポイントが侵害された場合、そこから発行 CA やディレクトリへ到達できる権限と経路が被害範囲を左右します。公開系、発行系、上位信頼系、運用管理系を分ける意義は、秘密鍵使用、発行認可、委任、公開先書き込みの権限を分離できる点にあります。

新しい申請を受けられるか（CA）と、既存の証明書を検証できるか（CRL や OCSP の公開先）は、可用性が別のものです（[2.1.1節](#ch57-ca-architecture-9c5e19c)）。そのため、別々に監視します。片方だけを監視していると、もう片方の停止に気づきません。

<a id="ch57-role-services-d94f0ff" name="ch57-role-services-d94f0ff"></a>

#### 3.1.2 CA エンジン、ポリシーモジュール、終了モジュール

CA の中心となる Certificate Services engine は、クライアント申請の解析、状態管理、ポリシー呼び出し、証明書の符号化と署名、結果返却を調整します。現行の公開プロトコルが定める CA のポリシー処理（CA Policy Algorithm）と終了処理（CA Exit Algorithm）にも、発行判断と発行に伴う処理を分ける考え方が現れています。[[1]](#ch57-ref-1)[[3]](#ch57-ref-3)

ポリシーモジュールの役割は申請をそのまま証明書に変換することではありません。「この申請者に、この対象名と用途と鍵を持つ証明書を発行してよいか」を判断し、発行する場合には各フィールドをどう構成するかを決めます。Enterprise CA ではテンプレートと AD DS 情報が主な入力であり、Standalone CA では管理者による確認や独自の審査で判断します。

既定の Enterprise CA は、認可とポリシーが満たされれば即時発行できますが、テンプレートによって管理者承認や認可署名を要求できます。Standalone CA の既定の手動保留は、AD DS から本人情報を自動構築する仕組みがないことと結び付きます。Standalone CA を自動承認にすると、別途実装した本人確認がなければ「受け取った内容に署名する仕組み」になり得ます。[[32]](#ch57-ref-32)

終了モジュールは発行などのイベントを受け、証明書の追加公開、通知、監査連携などを実行します。現行の MS-WCCE（Windows クライアントの証明書登録のプロトコル仕様）では省略できる CA Exit Algorithm として扱われ、CA Policy Algorithm とは独立しています。そのため、公開先への処理が失敗しても、証明書の発行自体は完了している場合があります。たとえば `certutil -view` の記録で `Disposition` が `20 -- Issued` のまま `DispositionMessage` に `Could not publish Certificate.` と残る場合は、発行は済んでいて公開だけが失敗したことを示します（[4.9節](#ch57-ca-records-4a1f62c)）。申請の拒否と公開障害を取り違えて再申請すると、複数の発行レコードや鍵が生じる可能性があります。[[3]](#ch57-ref-3)

AD DS への公開も終了モジュールの処理です。Enterprise CA の終了モジュールは、発行した証明書を要求者のユーザーやコンピューターのオブジェクトの `userCertificate` 属性へ書き込みます。この公開は、CA のプロパティの `Exit Module` タブの `Configure` で `Allow certificates to be published in the Active Directory` を選ぶと行われます。Windows Server 2025 の Enterprise CA を既定の設定で構成すると、この設定は最初から有効で、`certutil -getreg exit` は `PublishCertFlags REG_DWORD = 2`（`EXITPUB_ACTIVEDIRECTORY`）を表示します。公開するかどうかはテンプレートの側でも決まり、テンプレートの `msPKI-Enrollment-Flag` の `0x8`（`EnrollmentPublishToDS`。証明書を `userCertificate` に追加する指定）がそれに当たります[[58]](#ch57-ref-58)。既定の 33件のテンプレートでこのビットが立つのは `User`、`Administrator`、`EFS`、`SmartcardUser`、`DomainController`、`DirectoryEmailReplication`、`CrossCA` の 7件で、`Machine`（Computer）、`WebServer`、`Workstation` などには立っていません。また、Enterprise CA を構成したドメインの Cert Publishers グループには、CA のコンピューターアカウントが入っています。CA が既定で `userCertificate` の読み取りと書き込みの権限を持つのは、CA と同じドメインのユーザーに対してだけです。そのため、子ドメインのユーザーに CA とテンプレートの登録権限を与えて親ドメインの Enterprise CA に登録させても、証明書は発行されるものの公開に失敗し、CA の Application ログにイベント ID `80`（`Insufficient access rights`）が記録されます。対処として、子ドメインの Cert Publishers グループに親ドメインの CA のコンピューターアカウントを加えてください。Cert Publishers がグローバルグループなら、ドメインローカルグループに変えてから加えてください。[[56]](#ch57-ref-56)

同じドメインでも、[AdminSDHolder](../GLOSSARY.md#term-adminsdholder) で保護されるアカウントでは、公開に失敗することがあります。出典は、AdminSDHolder が既定では Cert Publishers に `userCertificate` の権限を与えないことを原因とし、保護対象のグループとして Enterprise Admins、Schema Admins、Domain Admins、Administrators を挙げています。この記述は、ドメインコントローラーに修正プログラム KB327825 が入っていない構成を前提にしています。修正後は保護対象に Cert Publishers が加わるとも書かれており、現行の Windows Server で同じ失敗が起きるかは出典から判断できません。出典が示す対処は、`dsacls` で AdminSDHolder オブジェクトに Cert Publishers の `userCertificate` の読み取り（RP）と書き込み（WP）を加える方法です（AdminSDHolder の仕組みは[第38章 2.8節](38-security-descriptors-acls.md#ch38-adminsdholder)）。[[56]](#ch57-ref-56)

歴史的な内部連携では ICertPolicy、ICertServerPolicy、ICertExit、ICertServerExit、ICertDB を通じて、モジュールがエンジンの管理する要求情報にアクセスします。この内部インターフェイスの名称は、任意の現行管理ツールが呼べる公開ネットワーク API を示すものではありません。独自モジュールは署名や審査の信頼境界に入るため、その製品のサポート、障害時の動作、更新時互換性が CA 全体の安全性と可用性に影響します。

ポリシーモジュールで申請の条件を評価し、発行した場合は終了モジュールが公開などを実行することがあります。発行された証明書の公開だけが失敗した場合、申請を拒否したという意味ではありません。CA エンジン、ポリシーモジュール、終了モジュールの分担を[図57-16](#figure-57-certificate-services-05)に示します。

<a id="figure-57-certificate-services-05" name="figure-57-certificate-services-05"></a>

![図57-16 CA エンジンとポリシーモジュール、終了モジュール](../images/57-certificate-services-05.png)

**図57-16**　CA エンジンとポリシーモジュール、終了モジュール

[図57-16](#figure-57-certificate-services-05)のとおり、CA の内部ではまず CA エンジンが申請を解析して状態を管理します（①）。続いてエンジンがポリシーモジュールを呼び出し、発行してよいかを判断させます（②）。この判断では、Enterprise CA ならテンプレートと AD DS の情報、Standalone CA なら管理者の確認が入力になります。発行が決まると、エンジンが証明書を符号化して署名し、終了モジュールへ渡します（③）。終了モジュールは省略可能な後処理であり、ここでの公開に失敗しても証明書の発行自体は完了している場合があります。

<a id="ch57-role-services-dff3bae" name="ch57-role-services-dff3bae"></a>

#### 3.1.3 申請の形式、通信の方式、API

申請には、申請者が作るデータの形式と、それを CA へ運ぶ通信の方式という2つの層があります。データの形式には、公開鍵と申請情報に署名を付けた PKCS #10 と、署名者や追加の制御情報を含められる CMC/CMS があります。これらを運ぶのが DCOM（RPC の上でリモートのオブジェクトを呼び出す仕組み。[第8章 2.2節](08-rpc.md#ch08-endpoint-binding)）や HTTPS などの通信の方式で、TCP のポートが決まるのはこちらの層です。さらに、同じ CA の機能でも、ローカルの API とネットワークに出るインターフェイスは別の境界になります。AD CS の登録と管理に関わる主な仕様は、次のように層と役割が分かれます。

| 仕様・層 | 主な役割 | 混同してはいけないもの |
|---|---|---|
| MS-WCCE | ICertRequestD / ICertRequestD2 による DCOM 登録、CA 情報取得 | CA 管理者の全機能 |
| MS-ICPR | RPC の ICertPassage、CertServerRequest による登録の部分集合 | WCCE 全体が廃止されたという意味 |
| MS-CSRA | DCOM を用いた CA の状態・ポリシーの遠隔管理 | 一般利用者の登録権 |
| MS-CRTD | AD DS に保存されるテンプレートの属性構造 | 転送プロトコル |
| MS-XCEP | SOAP による登録ポリシー取得 | 証明書署名 |
| MS-WSTEP | WS-Trust ベースの発行、更新、保留結果取得 | SCEP や Web Enrollment 画面 |
| SCEP / NDES | ドメイン資格情報を持たない機器向け RA 登録 | クライアント秘密鍵を一般に CA が生成する仕組み |

MS-ICPR は DCOM を使えないクライアントに登録機能の部分集合を提供します。歴史的背景として、ICertPassage は Windows 2000 向けの経路とされ、後継への置換も説明されていましたが、それは現行 ICPR の不要・廃止を意味しません。遠隔管理は別の MS-CSRA が処理し、登録クライアントが CA の管理権限を必要とするわけではありません。[[9]](#ch57-ref-9)[[10]](#ch57-ref-10)[[26]](#ch57-ref-26)

ローカル COM ラッパーとしての ICertRequest、ICertAdmin、ICertView などと、ネットワークに出る D 系インターフェイスは同一の名前空間ではありません。管理レコードの閲覧を許可することと、証明書発行、保留承認、失効、CA 設定変更を許可することも別の権限です。CA の Security タブには 4つの権限が独立して定義されています（[2.2.4節](#ch57-screen-verify-50-05-a-section)、[3.3.3節](#ch57-observe-ca-security-descriptor)）。Read、Issue and Manage Certificates（Certificate Manager）、Manage CA（CA Administrator）、Request Certificates（Enroll）の 4つです。管理コンソール自体は Read だけでも開けるため、権限の委任を検証するときはコンソール起動の可否ではなく、発行承認・失効・CA 設定変更の成否を操作ごとに確かめてください。

<a id="ch57-observe-adcs-web-cep-ces-features" name="ch57-observe-adcs-web-cep-ces-features"></a>

#### 3.1.4 AD CS 役割サービスの導入状態の表示

6つの AD CS 役割サービスがサーバーへ導入されているかは、`Get-WindowsFeature ADCS-*` の一覧に表れます（[2.4.1節](#ch57-enrollment-renewal-05cd11a)）。

```powershell
Get-WindowsFeature ADCS-* | Select-Object Name,InstallState | Format-Table -AutoSize
```

<a id="ch57-screen-verify-50-29" name="ch57-screen-verify-50-29"></a>

![画面57-7 ADCS-* 役割サービスの導入状態一覧](../images/captures/VERIFY-57-29.png)

**画面57-7**　ADCS-* 役割サービスの導入状態一覧

[画面57-7](#ch57-screen-verify-50-29)では、3.1.1節で整理した 6つの役割サービスに対応する機能名が並び、`ADCS-Cert-Authority`（CA 本体）、`ADCS-Web-Enrollment`（CA Web Enrollment）、`ADCS-Online-Cert`（Online Responder）が `Installed`、`ADCS-Enroll-Web-Pol`（CEP）、`ADCS-Enroll-Web-Svc`（CES）、`ADCS-Device-Enrollment`（NDES）が `Available`（未導入）になっています。Windows Server 2025 でも `ADCS-Web-Enrollment` が独立した役割サービスとして存在することを確認でき、外部から HTTP や Web で到達できる範囲を減らすため（[3.3.2節](#ch57-transport-permissions-299afb4)）、各ホストに必要な役割サービスだけを導入しているかをこの一覧で確かめてください[[17]](#ch57-ref-17)[[43]](#ch57-ref-43)。

<a id="ch57-ca-records" name="ch57-ca-records"></a>

### 3.2 CA と AD DS に残る記録

前提：[2.2 証明書テンプレートと証明書の拡張](#ch57-certificate-templates)、[2.6 失効と CRL](#ch57-revocation-crl)、[2.8 鍵の保護と CA の回復](#ch57-key-and-ca-recovery)

CA が下した判断は、CA のデータベース、監査のイベント、AD DS の構成情報に分かれて残ります。申請や失効の経緯は、これらの記録からたどれます。CA を復旧するときに保存すべき対象も、どの情報がどこに残るかから分かります（[2.8.3節](#ch57-key-and-ca-recovery-374a3c7)）。

<a id="ch57-ca-records-fb1990b" name="ch57-ca-records-fb1990b"></a>

#### 3.2.1 CA データベースと永続状態の配置

CA の永続状態は CA データベース、トランザクションログ、レジストリ、CA の証明書と秘密鍵、AD DS の PKI オブジェクト、公開先ファイルなどに分散します。CA 証明書のファイルだけをコピーしても CA の復元にはなりません。逆に、CA データベースをバックアップしてもテンプレートの定義や発行 CA との関連付けがすべて入るわけではありません。[[5]](#ch57-ref-5)[[11]](#ch57-ref-11)

データベース関連の配置は `HKLM\SYSTEM\CurrentControlSet\Services\CertSvc\Configuration` の `DBDirectory`、`DBLogDirectory`、`DBSystemDirectory`、`DBTempDirectory` で管理されます。実際の保存先はこれらの設定から分かり、過去の既定パスに合わせて移動する必要はありません。論理的にログとデータを分けても、同じストレージ障害で両方を失うなら、耐障害性が独立したとはいえません。[[5]](#ch57-ref-5)

CA データベース（[Extensible Storage Engine](../GLOSSARY.md#term-ese)（ESE）のデータベース）には、要求と証明書、拡張、属性、CRL の表があります。`certutil -schema` は要求と証明書の表の列を、`certutil -schema Ext`、`-schema Attrib`、`-schema CRL` はそれぞれ拡張、属性、CRL の表の列を表示します。表の内容は `certutil -view` で読み、`Ext`、`Attrib`、`CRL` を指定するとそれぞれの表を表示します。`-restrict` や `-out` に指定する列名は、`-schema` の出力で確かめます。[[36]](#ch57-ref-36) 申請 ID、申請者、発行結果、証明書、拡張、失効記録はこれらの表で結び付きます。ただし、過去の資料にある列ごとの最大バイト数、インデックス、内部表の一対一関係は、現行の実装の固定 ABI や最大証明書サイズを保証する情報ではありません。[[1]](#ch57-ref-1)

申請と証明書の記録は同じ意味ではありません。申請には要求された名前、鍵、テンプレート、呼び出し元があり、発行証明書にはポリシー処理後の名前、用途、シリアル番号、有効期間などがあります。両者を比較すると、申請側の指定が採用されたのか、AD DS 由来の値に置き換えられたのかを追えます。

<a id="ch57-ca-records-61584d3" name="ch57-ca-records-61584d3"></a>
<a id="ch57-security-audit" name="ch57-security-audit"></a>

#### 3.2.2 CA の監査とイベントログ

ESE のトランザクションログ（`edb*.log`）はデータベース更新の整合性回復に必要な記録であり、セキュリティ監査イベントログの代用品ではありません。監査ログは「だれがいつどの申請・設定操作を行ったか」を CA の Security イベントログや Security Information and Event Management（SIEM）へ残すための仕組みです。データベースが正常でも監査が無効な構成や、監査が有効でもデータベースのバックアップが不完全な構成は起こり得るため、保存先・保持期間・復旧手順はそれぞれ別々に設計します[[41]](#ch57-ref-41)。

CA で監査イベントを記録するには、次の2段階の設定が**両方とも**有効になっている必要があります[[41]](#ch57-ref-41)。片方だけではイベントは生成されず、有効化する前の操作を後から遡って記録することもできません。

1. **OS の監査ポリシー**：CA サーバーの[高度監査](../GLOSSARY.md#term-advanced-audit-policy)ポリシー `Object Access > Audit Certification Services`（`auditpol /set /subcategory:"Certification Services" /success:enable /failure:enable` または GPO）で成功・失敗の記録を有効にします。
2. **CA 自身の監査フィルター**：CA のプロパティの Auditing タブ、またはレジストリ `HKLM\SYSTEM\CurrentControlSet\Services\CertSvc\Configuration\<CA名>\AuditFilter`（`certutil -setreg CA\AuditFilter 127` で全7項目 `0x7F` を有効化）で対象操作を選び、`certsvc` サービスを再起動します。

両方が有効なとき、CA サーバーの Security ログには操作ごとのイベントが記録されます。申請の受付は `4886`、承認と証明書の発行は `4887`、申請の拒否は `4888`（保留中の申請を証明書マネージャーが拒否した場合は `4868`）、保留への移行は `4889`、証明書の失効は `4870` であり、テンプレートの読み込みや更新には `4898`・`4899` が使われます[[41]](#ch57-ref-41)[[49]](#ch57-ref-49)。`4886` と `4887` には共通の `Request ID`、呼び出し元のアカウント、要求されたテンプレート名、認証方式（Kerberos など）、通信経路（DCOM または RPC）、CSR 内の Subject と発行された証明書の Subject・SAN などが記録されます。同じ `Request ID` を使うことで、Security ログの受付・発行・失効イベントと、CA データベース（`certutil -view`）に残る `Disposition`（`20 -- Issued`、`21 -- Revoked`、`31 -- Denied`、`9 -- Pending`）を突き合わせて追跡できます（[4.8.1節](#ch57-screen-verify-50-02-a-section)、[4.9節](#ch57-ca-records-4a1f62c)）。

実機で確かめる：[4.8.1 Certification Services の監査を有効にする前と後](#ch57-screen-verify-50-02-a-section)、[4.9 申請から失効までの CA の記録を確認する](#ch57-ca-records-4a1f62c)

<a id="ch57-ca-records-c748fe6" name="ch57-ca-records-c748fe6"></a>

#### 3.2.3 AD DS の PKI コンテナー

Enterprise PKI で共有する設定は、構成名前付けコンテキスト（NC）の `CN=Public Key Services,CN=Services,CN=Configuration,DC=...` 以下に配置されます。これはフォレスト共通の構成情報であり、CA ごとに独立したローカルデータベースや CA レジストリとは異なります。AD DS 複製によって各 DC へ到達することと、各端末や CA がローカルの信頼ストアやキャッシュへ取り込んで利用することの間にも時間差があります。[[1]](#ch57-ref-1)[[3]](#ch57-ref-3)[[11]](#ch57-ref-11)

Public Key Services の下にある8つのコンテナーおよびオブジェクトを、参照する側の役割ごとに[図57-17](#figure-57-certificate-services-17)に示します。

<a id="figure-57-certificate-services-17" name="figure-57-certificate-services-17"></a>

![図57-17 PKI の共通設定を置く AD DS のコンテナー](../images/57-certificate-services-17.png)

**図57-17**　PKI の共通設定を置く AD DS のコンテナー

[図57-17](#figure-57-certificate-services-17)に整理した Public Key Services の配下には、フォレスト共通の設定を保持する8つのオブジェクトがあり、大きく3つの用途に分かれます。申請と発行に使う領域では、Enrollment Services が各エンタープライズ CA の公開テンプレート一覧を、Certificate Templates がフォレスト共通のテンプレート定義と ACL を別々に管理します。OID にはテンプレートや発行ポリシーの識別情報、KRA には鍵回復エージェント証明書の公開情報が置かれます。端末や KDC が信頼と認可の根拠として参照する領域では、Certification Authorities がルート CA 証明書を、NTAuthCertificates がドメイン認証用証明書を発行できる CA の許可一覧を保持します。検証側が証明書内の LDAP URL からたどる公開情報としては、AIA に CA 証明書、CDP に CRL の取得先が置かれます。

各コンテナー・オブジェクトの AD クラス、主要属性、保存する内容、およびその存在だけでは保証されない事項は次のとおりです。

| コンテナー・オブジェクト | 主なクラス・属性と保存するもの | その存在だけでは保証しないもの |
|---|---|---|
| `Certification Authorities` | `certificationAuthority` オブジェクトの `cACertificate`。ドメイン参加端末へ自動配布する信頼されたルート CA 証明書 | AD ストアを参照しない独自アプリケーションの信頼 |
| `NTAuthCertificates` | Public Key Services 直下の `CN=NTAuthCertificates`（`certificationAuthority`）の `cACertificate`。スマートカードや PKINIT など AD 認証用の証明書を発行してよい CA の一覧 | ルート CA の暗号学的信頼、証明書と AD アカウントの強い対応付け |
| `AIA` | `certificationAuthority` オブジェクトの `cACertificate`・`crossCertificatePair`。チェーン構築で中間・発行 CA 証明書を取得する LDAP 公開先 | 取得した CA 証明書を信頼アンカーにしてよいこと |
| `CDP` | CA ホスト名コンテナー配下の `cRLDistributionPoint` オブジェクト（`certificateRevocationList`・`deltaRevocationList`）。ベース CRL とデルタ CRL の LDAP 公開先 | 外部ネットワークなどすべての検証者がその LDAP 先に到達できること |
| `Enrollment Services` | CA ごとの `pKIEnrollmentService` オブジェクト。`dNSHostName`、`cACertificate`、およびその CA が発行対象として公開するテンプレート名の複数値属性 `certificateTemplates`。CA のコンピューターが属する AD のサイトを入れる `msPKI-Site-Name` 属性もある（Windows Server 2008 R2 以降のスキーマ）[[57]](#ch57-ref-57)。Windows Server 2025 の Enterprise CA を既定で構成した直後は値がない | CA サービスが現在稼働中であること、申請者に登録権があること |
| `Certificate Templates` | `pKICertificateTemplate` オブジェクト。フォレスト共通のテンプレート定義（スキーマ版、名前フラグ、EKU、有効期間など）と登録・管理の DACL | いずれかのエンタープライズ CA で現在公開されていること |
| `OID` | `msPKI-Enterprise-Oid` オブジェクト。V2 以降のテンプレート（既定の 9件と複製テンプレート）や発行ポリシーの OID（`msPKI-Cert-Template-OID`）と表示名、Authentication Mechanism Assurance（AMA）のグループリンク（`msDS-OIDToGroupLink`） | 発行時に厳格な本人確認手続が実施されたこと |
| `KRA` | `msPKI-PrivateKeyRecoveryAgent` オブジェクト（`userCertificate`）。鍵アーカイブ時に CA が参照する鍵回復エージェント公開証明書 | 回復用の秘密鍵そのものが AD DS 上に保存されること |

NTAuthCertificates は「この CA の署名ならあらゆる署名を信用する」ための万能ストアではありません。スマートカードなどのドメイン認証では、通常の信頼チェーンに加えて認証用途としての発行 CA の許可が必要になります。TLS サーバー証明書の一般的な名前検証とは目的が異なります。[[1]](#ch57-ref-1)[[12]](#ch57-ref-12)

Enterprise CA とクライアントが別々の DC からテンプレートを読むと、変更の直後には、両者が違うバージョンの定義を見ていることがあります。CA が読み込んだ定義、AD DS 上の定義、クライアントの申請の指定には、複製や読み込みの時間差が表れます。また、テンプレートの ACL や発行 CA との関連はフォレストの構成情報にあり、CA のローカルの状態とは別に残ります。そのため、CA を再インストールしただけでは、テンプレートの危険な設定は直りません。

<a id="ch57-screen-verify-50-04-a-section" name="ch57-screen-verify-50-04-a-section"></a>

#### 3.2.4 Public Key Services コンテナーの表示

構成 NC の `CN=Public Key Services` 配下のコンテナー構成と `Enrollment Services` の `certificateTemplates` 属性は、`dssite.msc`・`adsiedit.msc`・PowerShell から確認できます。

```powershell
$config = (Get-ADRootDSE).configurationNamingContext
$ca = Get-ADObject "CN=AD-CA01-CA,CN=Enrollment Services,CN=Public Key Services,CN=Services,$config" -Properties certificateTemplates
[pscustomobject]@{
    PublishedOnCA = @($ca.certificateTemplates).Count
    AllTemplates  = @(Get-ADObject -SearchBase "CN=Certificate Templates,CN=Public Key Services,CN=Services,$config" -LDAPFilter '(objectClass=pKICertificateTemplate)').Count
}
```

<a id="ch57-screen-verify-50-04-a" name="ch57-screen-verify-50-04-a"></a>

![画面57-8a Sites and Services の Public Key Services](../images/captures/VERIFY-57-04-a.png)

**画面57-8a**　Sites and Services の Public Key Services

<a id="ch57-screen-verify-50-04-b" name="ch57-screen-verify-50-04-b"></a>

![画面57-8b Certification Authorities のルート CA](../images/captures/VERIFY-57-04-b.png)

**画面57-8b**　Certification Authorities のルート CA

<a id="ch57-screen-verify-50-04-c" name="ch57-screen-verify-50-04-c"></a>

![画面57-8c Enrollment Services の CA のオブジェクトと certificateTemplates](../images/captures/VERIFY-57-04-c.png)

**画面57-8c**　Enrollment Services の CA のオブジェクトと certificateTemplates

<a id="ch57-screen-verify-50-04-d" name="ch57-screen-verify-50-04-d"></a>

![画面57-8d 発行するテンプレートの数とテンプレートの総数](../images/captures/VERIFY-57-04-d.png)

**画面57-8d**　発行するテンプレートの数とテンプレートの総数

Active Directory Sites and Services（`dssite.msc`）で Services ノードを表示して `Public Key Services` を展開すると、[画面57-8a](#ch57-screen-verify-50-04-a)のように `AIA`、`CDP`、`Certificate Templates`、`Certification Authorities`、`Enrollment Services`、`KRA`、`OID` の 7つのコンテナーがあり、`Public Key Services` 直下の右ペインには `NTAuthCertificates`（`certificationAuthority` オブジェクト）も並びます。`Certification Authorities` を選ぶと、[画面57-8b](#ch57-screen-verify-50-04-b)のようにフォレストで信頼配布するルート CA の `certificationAuthority` オブジェクトが確認できます。

ADSI Edit で `CN=Enrollment Services` 配下のエンタープライズ CA オブジェクト（`pKIEnrollmentService`）のプロパティを開き、`certificateTemplates` 属性を表示すると、[画面57-8c](#ch57-screen-verify-50-04-c)のようになります。`dNSHostName` には CA サーバーの FQDN が入り、`certificateTemplates` には `Administrator`、`DirectoryEmailReplication`、`DomainController` などの既定テンプレートに加えて、複製して公開した 4件（`UserAuthV2`、`WorkstationAuthApproval`、`WorkstationAuthAutoenroll`、`WorkstationAuthV2`）の名前が格納されています。

DC の PowerShell で件数を集計すると、[画面57-8d](#ch57-screen-verify-50-04-d)のように、この CA の `certificateTemplates` は 15件、`CN=Certificate Templates` 直下のテンプレート定義は 37件（Windows Server 既定の 33件＋複製した 4件。複製前の 33件の内訳は[2.2.5節](#ch57-observe-template-attrs)に示しています）です。CA ごとの公開一覧（15件）とフォレスト全体のテンプレート定義（37件）は別であり、`Certificate Templates` に定義があっても `Enrollment Services` の `certificateTemplates` に載っていなければ、その CA は発行しません（[2.2.1節](#ch57-certificate-templates-a8bf56a)）。

| テンプレートの CA 公開状態（`certificateTemplates` 属性） | クライアントの申請・自動登録での見え方 | CA へ直接申請したときの挙動 |
| --- | --- | --- |
| 発行対象から外れている（オフ・未公開） | テンプレート一覧に現れず、自動登録の対象にならない | CA がテンプレート未公開として申請を拒否する（`0x80094800`） |
| 発行対象に含めている（オン・公開済み） | `Read`・`Enroll`（自動登録時は `Autoenroll`）を持つ主体が申請できる | テンプレート条件と ACL を満たせば発行または保留へ進む |

`certsrv.msc` の `Certificate Templates` ノードから「New > Certificate Template to Issue」で公開（オン）、該当テンプレートを右クリックして `Delete` で公開解除（オフ、テンプレート定義本体は `CN=Certificate Templates` に残る）を切り替えられます。一時的に公開したテンプレートは、確認後に発行一覧から外して元に戻してください。

<a id="ch57-observe-ca-db-templates" name="ch57-observe-ca-db-templates"></a>
<a id="ch57-observe-ca-published-templates" name="ch57-observe-ca-published-templates"></a>

#### 3.2.5 CA データベースの配置と公開テンプレートの表示

CA サーバーの `CertSvc\Configuration` レジストリには `DBDirectory` と `DBLogDirectory` が記録されており、`certutil -CATemplates` は公開テンプレート一覧と実行主体のアクセス許可判定を返します（[2.2.1節](#ch57-certificate-templates-a8bf56a)）。

```powershell
$db = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\CertSvc\Configuration').DBDirectory
$log = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\CertSvc\Configuration').DBLogDirectory
[pscustomobject]@{ DBDirectory=$db; DBLogDirectory=$log } | Format-List
Get-ChildItem $db | Where-Object { $_.Extension -in '.edb','.log','.chk' } | Select-Object Name,Length | Format-Table -AutoSize
certutil -CATemplates | Select-Object -First 16
```

<a id="ch57-screen-verify-50-23" name="ch57-screen-verify-50-23"></a>

![画面57-9 CA データベース・ログファイル一覧と certutil -catemplates 出力](../images/captures/VERIFY-57-23.png)

**画面57-9**　CA データベース・ログファイル一覧と certutil -catemplates 出力

<a id="ch57-screen-verify-50-24" name="ch57-screen-verify-50-24"></a>

![画面57-10 certutil -CATemplates の出力（公開済みテンプレートとアクセス許可判定）](../images/captures/VERIFY-57-24.png)

**画面57-10**　certutil -CATemplates の出力（公開済みテンプレートとアクセス許可判定）

[画面57-9](#ch57-screen-verify-50-23)の上段では、`DBDirectory` と `DBLogDirectory` が既定の `C:\WINDOWS\system32\CertLog` を指しており、その配下に CA データベース本体（`<CA名>.edb`）、トランザクションログ（`edb.log`、`edb00001.log`〜）、チェックポイントファイル（`edb.chk`）が格納されています。一方、エンタープライズ CA が発行対象として公開するテンプレートの一覧は、この `.edb` や CA のローカルレジストリではなく、AD DS の `CN=Enrollment Services` にある `pKIEnrollmentService` オブジェクトの `certificateTemplates` 属性で管理されます（3.2.3節、[3.2.4節](#ch57-screen-verify-50-04-a-section)）。[画面57-9](#ch57-screen-verify-50-23)の下段および[画面57-10](#ch57-screen-verify-50-24)は初期公開の 11 テンプレートに対して `certutil -CATemplates` を実行した結果で、テンプレート名と表示名の右側に `-- Access is denied.` や `-- Auto-Enroll: Access is denied.` が出力されています。これは公開自体が壊れているのではなく、コマンドを実行したアカウントが `DomainController` や `Machine` などのテンプレートに対して Enroll／Autoenroll 権を持たないことを現在の呼び出し元文脈で評価した結果です。

<a id="ch57-transport-permissions" name="ch57-transport-permissions"></a>

### 3.3 通信の経路と権限の境界

前提：[2.2 証明書テンプレートと証明書の拡張](#ch57-certificate-templates)、[2.4 登録の経路と証明書の更新](#ch57-enrollment-renewal)

AD CS の通信と権限は、申請、公開、検証、管理の役割ごとに分かれています。通信ポートは主体ごとに異なり、発行ポリシーを左右する権限は、テンプレートと CA の設定に分かれて置かれます。

<a id="ch57-transport-permissions-6b9871e" name="ch57-transport-permissions-6b9871e"></a>

#### 3.3.1 主体ごとの通信の経路とポート

申請者が CA へ送る要求、CA が公開先へ書く情報、検証者が取得する失効状態は、別々の通信です。そのため、AD CS 全体を1つのポート番号で表すことはできません。次の表は代表的な Windows 経路と、その通信で行う処理を示します。すべてのポートを全クライアントから開くための一覧ではありません。[[7]](#ch57-ref-7)[[9]](#ch57-ref-9)[[23]](#ch57-ref-23)

| 経路 | 一般的な通信 | 注目点 |
|---|---|---|
| 内部クライアント→CA | RPC/DCOM、TCP 135 と動的 RPC ポート | 登録と管理の認可を分け、必要な RPC サービスだけ許可 |
| クライアント→CEP/CES | HTTPS、通常 TCP 443 | 認証、TLS、公開サービスの最小権限 |
| CEP→AD DS | LDAP など | ポリシー取得に必要なディレクトリ到達 |
| CES→CA | DCOM/RPC | HTTPS で申請を受け付けてもここは残る |
| 機器→NDES | SCEP の HTTP(S)経路 | 登録用秘密情報、RA 署名、テンプレート制約 |
| 検証者→AIA/CDP/OCSP | URL に従う HTTP(S)、LDAP など | 証明書内の公開先、順序、キャッシュ、プロキシ |
| CA→公開先 | ローカル書込、LDAP、必要時 SMB | 生成と転送と配信を分離 |
| ドメイン認証者→DC | Kerberos、通常 TCP/UDP 88 など | 発行通信ではなく証明書認証の経路 |

内部クライアントから CA へ DCOM（MS-WCCE）で直接申請する場合、クライアントはまず TCP 135 に接続し、通常の[エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)（EPM）の `Map` ではなく DCOM の `ISystemActivator::RemoteCreateInstance` によって `ICertRequestD` オブジェクトの生成を求めます。その応答に含まれる String Binding で知らされた動的 RPC ポート（現行 Windows の既定範囲は `49152–65535`）へ2本目の TCP 接続を張り、`ICertRequestD2::Request2` で申請本体を送ります（[4.10.1節](#ch57-screen-verify-50-14-a-section)）。LDAP の389、[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）の636、SMB の445 も用途ごとに必要性を判断し、CRL 配布のために SMB 管理共有や CA 管理 RPC を外部へ開放する設計は避けます。

DCOM のパケット保護は RPC の通信、HTTPS は HTTP の通信路、IIS の Extended Protection for Authentication（EPA）は [NTLM 認証](../GLOSSARY.md#term-ntlm)と TLS 接続の結び付け、Kerberos 委任は代理での認証を対象にし、それぞれ別の対策です。TLS にしたという一点で NT LAN Manager（NTLM）中継などのリスクが消えるわけではありません。RPC/DCOM 登録で `Packet privacy`（認証レベル6）を必須とする設定は、各パケットの署名と暗号化を要求します。旧クライアント救済のためにその要件を弱めた設定が残っていると、申請の通信が暗号化されず中継などの攻撃の余地が残るため、現行のセキュリティ評価で確認します[[17]](#ch57-ref-17)。

実機で確かめる：[4.10.1 申請時のパケット一覧（TCP 135 と RemoteCreateInstance）](#ch57-screen-verify-50-14-a-section)

<a id="ch57-transport-permissions-299afb4" name="ch57-transport-permissions-299afb4"></a>

#### 3.3.2 発行ポリシーを左右する権限

CA の秘密鍵を守ること、テンプレートを守ること、発行・管理インターフェイスを守ること、ディレクトリのアカウント対応付けを守ることは一体の信頼基盤です。どれか1つだけを堅牢化しても、他の経路で本人性や用途を変更できれば信頼は崩れます。[[17]](#ch57-ref-17)

発行ポリシーを左右する権限には、テンプレート側の所有者・Write DACL・Write Property・Full Control・Enroll／Autoenroll と、CA 側の Manage CA・Issue and Manage Certificates があります。さらに Enrollment Agent の許可範囲、KRA 秘密鍵へのアクセス権、NTAuthCertificates と信頼ルート配布の変更権も同じ信頼境界に入ります。運用担当者の所属グループが変われば、こうした能力を持つ主体も変わり得ます。一般利用者へ「便利な登録権」を広げる変更が、認証資格情報を生成する権限の拡大でもある場合は、その範囲の再評価が必要です。

AD CS のセキュリティ評価（ESC1〜ESC8 などの分類で知られる誤設定の点検[[17]](#ch57-ref-17)）では、次の誤設定の組み合わせがないかを重点的に点検します。

- **申請者による名前指定と認証用途の重なり（ESC1 相当）**：次の4つがすべて重なる構成です。
  1. テンプレートの `msPKI-Certificate-Name-Flag` に `CT_FLAG_ENROLLEE_SUPPLIES_SUBJECT`（`0x00000001`）が立っている。
  2. Client Authentication（`1.3.6.1.5.5.7.3.2`）、Smart Card Logon、PKINIT Client Authentication などの認証 EKU を持つ（Any Purpose や EKU なしのような全用途の解釈、ESC2・ESC3 相当の代理登録用途を含む）。
  3. Domain Users、Authenticated Users、Domain Computers などの広い主体に Enroll 権がある。
  4. CA マネージャー承認（`CT_FLAG_PEND_ALL_REQUESTS`、`0x2`）や登録エージェント署名の要件がない。

  この4条件が重なると、低権限の主体が特権アカウントの UPN や DC の DNS 名・SID を要求に含めて、証明書を取得できてしまいます（[2.2.1節](#ch57-certificate-templates-a8bf56a)、[2.2.5節](#ch57-observe-template-attrs)）。対処として、不要なテンプレートは `Enrollment Services` の発行一覧から外し、名前指定が必要なサーバー用テンプレートでは、認証 EKU を分け、登録できる主体を絞り、承認または RA 署名を必須にしてください。
- **テンプレート・CA 設定の書き換え権限と危険なフラグ（ESC4・ESC6・ESC7 相当）**：非特権主体にテンプレートの `WriteOwner`・`WriteDacl`・`WriteProperty` があると、安全なテンプレートを後から名前指定可能・承認不要に書き換えられます。また、CA のポリシーモジュールに `EDITF_ATTRIBUTESUBJECTALTNAME2` を有効化すると、名前指定を許可していないテンプレートに対しても申請属性で任意の SAN を付加できるため、無効を維持します。CA 自身の `Manage CA` と `Issue and Manage Certificates` も [Tier 0](../GLOSSARY.md#term-tier-model) 相当の特権として最小限に絞ります[[17]](#ch57-ref-17)。
- **HTTP 登録エンドポイントへの NTLM 中継（ESC8 相当）**：CA Web Enrollment（`/certsrv`）や CES/CEP で HTTP や NTLM 認証を保護なしに公開すると、DC などの機械アカウントの NTLM 認証を中継して証明書を代理取得される経路になります。不要な CA Web Enrollment は導入せず、Web 登録経路を使う場合は HTTPS の強制と IIS の Extended Protection for Authentication（EPA）を有効化します[[17]](#ch57-ref-17)[[43]](#ch57-ref-43)。

Windows 更新も設定審査の代わりではありません。CVE-2024-49019 や CVE-2026-54121（CA が要求内の DC 指定を追跡する処理の悪用に関する問題）などの修正が適用されていても、組織が許可した危険な名前指定や管理 ACL は依然としてポリシー上のリスクになります。逆に、テンプレートを制限していても CA が未更新なら、想定した検証規則が成立するとは限りません。CA の監査（イベント `4886`・`4887`・`4888`）を有効にし、DC 用・特権用の証明書が不自然な呼び出し元から要求されていないかを継続して監視します[[17]](#ch57-ref-17)[[41]](#ch57-ref-41)。

発行条件の検証では、許可された環境で必要最小限の正・負テスト（許されるべき申請が通ることと、許されない申請が拒否されること）を行い、権限境界と認証者の拒否動作を確かめます。防御上の審査に、他者の資格情報の取得や設定の悪用は含めません。CA はドメインコントローラーとは異なる役割ですが、ドメインの認証に影響する最高度の信頼資産として保護する必要があります。

<a id="ch57-observe-ca-security-descriptor" name="ch57-observe-ca-security-descriptor"></a>

#### 3.3.3 CA の役割権限（セキュリティ記述子）の表示

CA レベルの役割権限（CA Administrator、Certificate Manager、Enroll）は、`CertSvc\Configuration\<CA名>\Security` のセキュリティ記述子として保存されており、`certutil -getreg CA\Security` で一覧表示できます（[2.2.1節](#ch57-certificate-templates-a8bf56a)、[3.1.3節](#ch57-role-services-dff3bae)、[2.2.4節](#ch57-screen-verify-50-05-a-section)）。

```powershell
certutil -getreg CA\Security | Select-Object -First 18
```

<a id="ch57-screen-verify-50-27" name="ch57-screen-verify-50-27"></a>

![画面57-11 certutil -getreg CA\Security による CA アクセス許可一覧](../images/captures/VERIFY-57-27.png)

**画面57-11**　certutil -getreg CA\Security による CA アクセス許可一覧

[画面57-11](#ch57-screen-verify-50-27)では、`CertSvc\Configuration\<CA名>\Security`（`REG_BINARY`）のセキュリティ記述子が人間が読める役割名に展開されて表示されます。`BUILTIN\Administrators`、`Domain Admins`、`Enterprise Admins` に `Allow CA Administrator`（GUI の `Manage CA`）と `Allow Certificate Manager`（GUI の `Issue and Manage Certificates`）が付与され、`NT AUTHORITY\Authenticated Users` には `Allow Enroll`（GUI の `Request Certificates`、アクセスマスク `0x00000200`[[29]](#ch57-ref-29)）だけが付与されています。[画面57-2c](#ch57-screen-verify-50-05-c)の GUI 表示と同じ内容をコマンドラインから一括監査でき、非特権グループに `CA Administrator` や `Certificate Manager`（ESC7 相当のリスク[[17]](#ch57-ref-17)）が誤って付与されていないかを点検できます。

<a id="ch57-platform-changes" name="ch57-platform-changes"></a>

### 3.4 2025〜2026年の変更

前提：[2.1 証明書サービスの役割と CA の構成](#ch57-ca-architecture)、[2.4 登録の経路と証明書の更新](#ch57-enrollment-renewal)、[2.8 鍵の保護と CA の回復](#ch57-key-and-ca-recovery)

2025〜2026年の更新では、KDC による強い証明書マッピングと `NTAuthCertificates` 検証の強制、CA・NDES の要求検証強化、および耐量子署名アルゴリズム ML-DSA への対応が進みました。CA が要求内の DC 指定を追跡する処理の悪用については、CVE-2026-54121 として対策が示されています（[3.3.2節](#ch57-transport-permissions-299afb4)）[[51]](#ch57-ref-51)。続く 2026年10月13日の更新からは、独自のポリシーモジュールを持たない NDES が SID 情報を含む SCEP 登録要求を既定で拒否し、Application ログにイベント `59`・`60` を記録します（CVE-2026-69802、[2.4.3節](#ch57-enrollment-renewal-aa8f340)）[[42]](#ch57-ref-42)[[44]](#ch57-ref-44)。耐量子暗号（PQC）のうち、現在利用できる ML-DSA（[3.4.2節](#ch57-platform-changes-9ab6464)）と計画中の ML-KEM など（[3.4.3節](#ch57-platform-changes-c86d3c6)）は提供段階が分かれています。

<a id="ch57-platform-changes-615418e" name="ch57-platform-changes-615418e"></a>

#### 3.4.1 強い証明書アカウントマッピング

KB5014754 による KDC の保護は、2025年2月11日更新で Full Enforcement が既定となり、2025年9月9日以降の更新で `StrongCertificateBindingEnforcement` により互換モードへ戻す設定がサポートされなくなりました。そのため、2026年の更新済み環境では従来の名前ベース対応付けだけでなく、証明書や鍵とアカウントを強く結び付ける根拠が必要になります。Full Enforcement では、強く対応付けられない証明書による認証は拒否されます。[[12]](#ch57-ref-12)

加えて、CVE-2025-26647 への対策（KB5057784）により、明示的な証明書マッピング（`altSecurityIdentities`）を使う PKINIT 認証でも発行元 CA が `NTAuthCertificates` にあるかの検証が段階的に強制されました。2025年4月8日の更新で監査モード（`AllowNtAuthPolicyBypass=1`、System ログに KDC イベント 45）が既定となり、同年 7月の更新で強制モード（値 `2`、拒否時にイベント 21）へ移行しました。2025年10月以降はバイパス用レジストリ値のサポートも廃止されています[[48]](#ch57-ref-48)（[第31章 3.7.3節](31-kerberos.md#ch31-pkinit-fast-and-claims-65cfacb)、[第58章 3.1節](58-certificate-account-mapping.md#ch58-enforcement-timeline)）。

更新済み Enterprise CA は、AD DS から対象情報を構築するオンラインテンプレートによる発行で、抑止フラグ（`CT_FLAG_NO_SECURITY_EXTENSION`、`0x00080000`）がなければ、AD DS 主体の `objectSid` を含む non-critical 拡張 `1.3.6.1.4.1.311.25.2`（`szOID_NTDS_CA_SECURITY_EXT`）を既定で追加します。既存証明書に後から SID が書き込まれるわけではありません。

一方、要求者がサブジェクトを指定するテンプレート（`CT_FLAG_ENROLLEE_SUPPLIES_SUBJECT`）では、CA が AD DS から対象アカウントの SID を取得して加える処理は行われません。抑止フラグ（`0x00080000`）が立っておらず、要求自体に SID 拡張が含まれている場合に限り、その拡張が使われます。要求に含まれていなければ SID 拡張は付きません（[4.3.1節](#ch57-screen-verify-50-06-a-section)）。NDES が2026年10月の更新で要求内の SID を既定で拒否するようになったのも、この処理規則を悪用したなりすましを防ぐためです[[44]](#ch57-ref-44)。

SID を含まない証明書も、強い明示マッピングなど別の手段で対応付けられる場合があります。詳細は[第58章 2.4節](58-certificate-account-mapping.md#ch58-explicit-mapping)（SID 拡張の条件は[2.3.2節](58-certificate-account-mapping.md#ch58-certificate-sid-86deb36)）を参照してください。[[12]](#ch57-ref-12)[[14]](#ch57-ref-14)[[24]](#ch57-ref-24)

これは TLS 証明書の一般的な有効期間規制や、すべての LDAPS サーバー証明書へ SID 拡張を要求する変更ではありません。KDC 認証と Schannel（Windows で TLS を実装するセキュリティパッケージ）のクライアント証明書アカウントマッピングは、証明書をどのアカウントとして扱うかを決める判断です。一方、TLS サーバーの検証は、接続先の名前とチェーンを確かめる判断です。

<a id="ch57-platform-changes-9ab6464" name="ch57-platform-changes-9ab6464"></a>

#### 3.4.2 ML-DSA の対応と条件

2026年の AD CS は Module-Lattice-Based Digital Signature Algorithm（ML-DSA）を、Root/Subordinate CA、発行テンプレート、OCSP 署名で利用できます。**CA/Online Responder は Windows Server 2025 の 2026年5月セキュリティ更新 KB5087539 以降、クライアントは Windows 11 24H2/25H2 の 2025年10月非セキュリティ更新 KB5067036 以降**が最低条件です。Server 2016/2019/2022 や未更新 2025 も同じ AD CS 機能を持つ、という意味ではありません。[[6]](#ch57-ref-6)[[15]](#ch57-ref-15)[[20]](#ch57-ref-20)[[21]](#ch57-ref-21)[[52]](#ch57-ref-52)

ML-DSA CA は**新規導入が必要**で、既存 CA をそのまま ML-DSA へ in-place 移行することはサポートされません。既存 PKI と並列に新しい階層を構築し、信頼配布、チェーン、失効、クライアントとアプリケーション、HSM などを検証します。通常の同一鍵 CA 移行手順と、暗号アルゴリズムを変えた新 PKI 導入は別の計画です。

ML-DSA は署名専用であり、暗号化と鍵交換は行いません。CNG KSP、Signature 目的、暗号化用途を含めない EKU、Key Encipherment/Key Agreement を含めない Key Usage が必要です。NoHash 表示は署名内部でハッシュ処理を扱う方式を示し、メッセージの完全性保護を省略する設定ではありません。[[6]](#ch57-ref-6)[[15]](#ch57-ref-15)

パラメーターは ML-DSA-44/65/87 の pure mode で、公開鍵/秘密鍵/署名サイズはそれぞれ1,312/2,560/2,420、1,952/4,032/3,309、2,592/4,896/4,627バイトとされます。サイズが RSA と大きく異なるので、RSA の鍵長欄と同じ直観で強度を比較せず、証明書サイズ、要求サイズ、通信と機器制限を評価します。リーフだけが ML-DSA でも、上位が古典署名なら全チェーンが耐量子署名になったわけではありません。[[21]](#ch57-ref-21)

ML-DSA の登録経路には MMC や certreq がありますが、**NDES 経由の ML-DSA 登録は現時点では利用できません**[[21]](#ch57-ref-21)。テンプレートで CNG の選択肢を表示する互換性設定と、アルゴリズムが動作する更新済み OS の条件は別です。TLS 用テンプレートを作れても、すべての TLS ライブラリー、ネットワーク機器、PKINIT（[第31章 3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims)）のログオン経路がその証明書を受け入れることまでは保証されません。

<a id="ch57-platform-changes-c86d3c6" name="ch57-platform-changes-c86d3c6"></a>

#### 3.4.3 計画中の PQC 機能

AD CS の PQC 対応段階では、ML-DSA が Phase 1 として利用可能（Available）であるのに対し、ML-KEM、Composite ML-DSA、Composite ML-KEM は Phase 2 の計画中（Planned）に位置付けられています[[25]](#ch57-ref-25)。Composite は古典暗号と PQC の両署名を検証する概念ですが、2026年12月時点では AD CS の一般利用可能機能としては提供されていません。ML-DSA 署名の利用は、通信の耐量子鍵交換や「収集して後から復号」の対策が自動的に完成したことを意味しません。

<a id="ch57-settings-limits" name="ch57-settings-limits"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.2 証明書テンプレートと証明書の拡張](#ch57-certificate-templates)、[2.4 登録の経路と証明書の更新](#ch57-enrollment-renewal)、[2.7 OCSP と失効情報の公開先](#ch57-ocsp-publication)

AD CS の発行ポリシー、自動登録、公開先、監査、および暗号対応に関わる主な設定値・既定値・上限を次の表にまとめます。

| 項目・設定 | 既定値・値の意味・条件 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| DCOM/RPC 登録の通信ポート | TCP `135`（`ISystemActivator::RemoteCreateInstance`）と動的 RPC ポート（既定 `49152–65535`、`ICertRequestD` / `ICertRequestD2`）[[9]](#ch57-ref-9)[[23]](#ch57-ref-23) | [3.3.1 主体ごとの通信の経路とポート](#ch57-transport-permissions-6b9871e) | [4.10.1 申請時のパケット一覧（TCP 135 と RemoteCreateInstance）](#ch57-screen-verify-50-14-a-section) |
| Web 系役割サービスの通信ポート | CEP/CES・CA Web Enrollment・NDES は HTTP（TCP `80`）／HTTPS（TCP `443`）。CES・Web Enrollment・NDES から CA への背後通信は DCOM/RPC を使用[[7]](#ch57-ref-7)[[8]](#ch57-ref-8)[[43]](#ch57-ref-43) | [2.4.2 HTTPS による登録（CEP/CES）](#ch57-enrollment-renewal-a470c37)、[3.3.1 主体ごとの通信の経路とポート](#ch57-transport-permissions-6b9871e) | [3.1.4 AD CS 役割サービスの導入状態の表示](#ch57-observe-adcs-web-cep-ces-features) |
| 自動登録ポリシー `AEPolicy` | `HKLM`（コンピューター）または `HKCU`（ユーザー）の `SOFTWARE\Policies\Microsoft\Cryptography\AutoEnrollment`（`REG_DWORD`）。未構成時は値なし、`Configuration Model` を `Enabled` にして更新2項目を両方オンにした例では `0x00000007`（10進の `7`）、明示的 `Disabled` の例では `0x00008000`（GPO の設定手順は[[47]](#ch57-ref-47)） | [2.4.1 自動登録、手動登録、カスタム登録](#ch57-enrollment-renewal-05cd11a) | [4.4 自動登録ポリシー適用前後の証明書ストアを確認する](#ch57-observe-enrollment-renewal)、[2.4.6 自動登録ポリシーのレジストリ値と CA 個人ストアの表示](#ch57-observe-autoenrollment-cert-store) |
| 自動登録の実行周期と更新時期 | 起動／サインイン時、GPO 更新時、および8時間ごとに実行。証明書の有効期間の80%経過かつテンプレートの更新期間内に入った時点で更新（更新期間は8時間超かつ有効期間の20%未満を推奨）[[35]](#ch57-ref-35)[[38]](#ch57-ref-38)[[50]](#ch57-ref-50) | [2.4.1 自動登録、手動登録、カスタム登録](#ch57-enrollment-renewal-05cd11a)、[2.4.4 有効期間、更新、新しい鍵への切替](#ch57-enrollment-renewal-89e7850) | [4.4.1 自動登録 GPO の有効化前後の個人ストア](#ch57-screen-verify-50-08-a-section) |
| CA 登録権（CA-level Enroll） | CA セキュリティ記述子のアクセスマスク `0x00000200`（GUI の `Request Certificates`）。テンプレートの Enroll 権とは独立に必要[[29]](#ch57-ref-29) | [2.2.1 テンプレートを読むクライアントと CA、3つの ACL 条件](#ch57-certificate-templates-a8bf56a) | [2.2.4 テンプレートと CA の権限の表示](#ch57-screen-verify-50-05-a-section)、[3.3.3 CA の役割権限（セキュリティ記述子）の表示](#ch57-observe-ca-security-descriptor) |
| `msPKI-Certificate-Name-Flag` の `0x00000001` | `CT_FLAG_ENROLLEE_SUPPLIES_SUBJECT`。申請者が CSR で Subject/SAN を指定する。認証 EKU・広い登録権・承認なしと重なると ESC1 相当のリスクになる[[14]](#ch57-ref-14)[[17]](#ch57-ref-17) | [2.2.1 テンプレートを読むクライアントと CA、3つの ACL 条件](#ch57-certificate-templates-a8bf56a)、[3.3.2 発行ポリシーを左右する権限](#ch57-transport-permissions-299afb4) | [2.2.5 証明書テンプレートのスキーマ版と名前指定フラグの表示](#ch57-observe-template-attrs) |
| `msPKI-Enrollment-Flag` の主なビット | `0x00000002`（`CT_FLAG_PEND_ALL_REQUESTS`：CA マネージャー承認必須）、`0x00080000`（`CT_FLAG_NO_SECURITY_EXTENSION`：CA による SID 拡張付与を抑止）[[12]](#ch57-ref-12)[[14]](#ch57-ref-14) | [3.4.1 強い証明書アカウントマッピング](#ch57-platform-changes-615418e) | [4.5 保留になった申請の処理結果を確認する](#ch57-observe-issuance-flow) |
| 証明書テンプレート・拡張の主要 OID | テンプレート情報（V2 以降）：`1.3.6.1.4.1.311.21.7`、NTDS CA Security Extension（SID 拡張）：`1.3.6.1.4.1.311.25.2`、SKI：`2.5.29.14`、Client Authentication EKU：`1.3.6.1.5.5.7.3.2`[[24]](#ch57-ref-24)[[30]](#ch57-ref-30)[[39]](#ch57-ref-39) | [2.2.3 発行ポリシー OID と X.509拡張](#ch57-certificate-templates-4b84ed6)、[3.4.1 強い証明書アカウントマッピング](#ch57-platform-changes-615418e) | [4.3.1 発行済み証明書の Details タブ（Basic Constraints がない）](#ch57-screen-verify-50-06-a-section) |
| CA データベースとログの配置 | `HKLM\SYSTEM\CurrentControlSet\Services\CertSvc\Configuration` の `DBDirectory`・`DBLogDirectory`（既定は `%SystemRoot%\System32\CertLog`）。公開テンプレート一覧は AD DS の `CN=Enrollment Services` 配下 `pKIEnrollmentService` の `certificateTemplates` 属性で管理[[5]](#ch57-ref-5)[[11]](#ch57-ref-11) | [3.2.1 CA データベースと永続状態の配置](#ch57-ca-records-fb1990b)、[3.2.3 AD DS の PKI コンテナー](#ch57-ca-records-c748fe6) | [3.2.4 Public Key Services コンテナーの表示](#ch57-screen-verify-50-04-a-section)、[3.2.5 CA データベースの配置と公開テンプレートの表示](#ch57-observe-ca-db-templates) |
| CA 監査設定とイベント ID | OS の `Audit Certification Services` 有効化＋`CertSvc\Configuration\<CA名>\AuditFilter`（全操作は `0x7F`＝`127`、要 `certsvc` 再起動）。Security ログに `4886`（受付）、`4887`（発行）、`4888`（拒否）、`4889`（保留）、`4868`（保留申請の拒否）、`4870`（失効）を記録[[41]](#ch57-ref-41)[[49]](#ch57-ref-49) | [3.2.2 CA の監査とイベントログ](#ch57-security-audit) | [4.8.1 Certification Services の監査を有効にする前と後](#ch57-screen-verify-50-02-a-section)、[4.9 申請から失効までの CA の記録を確認する](#ch57-ca-records-4a1f62c) |
| CA 鍵アーカイブ設定 | `CertSvc\Configuration\<CA名>` の `KRAFlags` と `KRACertCount`（未構成の既定はともに `0`）[[4]](#ch57-ref-4)[[22]](#ch57-ref-22) | [2.8.2 秘密鍵のアーカイブと鍵回復](#ch57-key-and-ca-recovery-e7109fb) | [2.8.4 鍵回復エージェント（KRA）設定の表示](#ch57-observe-ca-kra-flags-count) |
| CRL 公開 URL フラグと OCSP 更新間隔 | `CRLPublicationURLs` のフラグ `2` は発行証明書の CDP 拡張へ追加、`CACertPublicationURLs` のフラグ `32` は AIA へ OCSP URL を追加。Online Responder は設定した CRL 取得元・更新間隔に従って CRL を再読込[[19]](#ch57-ref-19)[[33]](#ch57-ref-33) | [2.7.1 OCSP、キャッシュ、検証結果の限界](#ch57-ocsp-publication-5164aef) | [4.7 OCSP の状態と失効情報の公開先を確認する](#ch57-observe-ocsp-publication) |
| CRL の有効期間 | ベース CRL は `CRLPeriod`／`CRLPeriodUnits`、デルタ CRL は `CRLDeltaPeriod`／`CRLDeltaPeriodUnits`。単位は `Hours`・`Days`・`Weeks`・`Months`・`Years`。CA のインストール前は `CAPolicy.inf` の `[certsrv_Server]`、インストール後は `certutil -setreg CA\CRLPeriodUnits` などで設定し、AD CS を再起動して反映[[54]](#ch57-ref-54)。Windows Server 2025 の既定はベース `Weeks`／`1`、デルタ `Days`／`1`、重複期間は `CRLOverlapPeriod`／`CRLOverlapUnits` が `Hours`／`0`、`CRLDeltaOverlapPeriod`／`CRLDeltaOverlapUnits` が `Minutes`／`0` | [2.6.2 ベース CRL とデルタ CRL](#ch57-revocation-crl-49ce9a4)、[2.5.1 CA 階層、オフライン Root、CA 鍵の更新](#ch57-chain-of-trust-e003c24) | [4.6.2 保留の後のデルタ CRL と保留解除](#ch57-screen-verify-50-10-a-section) |
| 発行する証明書の有効期間 | `CertSvc\Configuration\<CA名>` の `ValidityPeriod`／`ValidityPeriodUnits`（既定は Enterprise CA で 2年、スタンドアロン CA で 1年）。Enterprise CA ではこの値、テンプレートの有効期間、CA 署名証明書の残りの有効期間のうち最短になる[[53]](#ch57-ref-53) | [2.4.4 有効期間、更新、新しい鍵への切替](#ch57-enrollment-renewal-89e7850) | — |
| NDES の SID 要求拒否設定（2026年10月以降） | カスタムポリシーモジュールがない場合、SID を含む要求を既定拒否し Application ログにイベント `59`（SID 拡張）・`60`（SAN URI）を記録。外部検証がある場合の例外キーは `HKLM\SOFTWARE\Microsoft\Cryptography\MSCEP\OverrideSecureSettings` の `AllowSIDExtensionInRequest`・`AllowSIDInSANURI`（`1`、要 `iisreset`）[[42]](#ch57-ref-42)[[44]](#ch57-ref-44) | [2.4.3 NDES/SCEP と登録エージェント](#ch57-enrollment-renewal-aa8f340)、[3.4 2025〜2026年の変更](#ch57-platform-changes) | — |
| ML-DSA の鍵・署名サイズと最低 OS 条件 | pure mode で公開鍵／秘密鍵／署名サイズは、`ML-DSA-44` が `1,312 / 2,560 / 2,420` バイト、`ML-DSA-65` が `1,952 / 4,032 / 3,309` バイト、`ML-DSA-87` が `2,592 / 4,896 / 4,627` バイト。CA/OCSP は Windows Server 2025（2026年5月更新 KB5087539 以降）、クライアントは Windows 11 24H2/25H2（2025年10月更新 KB5067036 以降）が最低条件[[6]](#ch57-ref-6)[[21]](#ch57-ref-21)[[52]](#ch57-ref-52) | [3.4.2 ML-DSA の対応と条件](#ch57-platform-changes-9ab6464) | — |

<a id="ch57-hands-on" name="ch57-hands-on"></a>

## 4. 実機で確かめる：AD CS の動作と設定による違い

<a id="ch57-ho-tools" name="ch57-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章の実機確認で使う道具は、次のとおりです。

- 管理コンソール：`certlm.msc`（ローカルコンピューターの証明書）、`certsrv.msc`（認証局）、`pkiview.msc`（Enterprise PKI）、`ocsp.msc`（Online Responder）、`gpmc.msc`（グループポリシーの管理）
- コマンド：`certutil`、`certreq`、`auditpol`、`pktmon`、`tshark`
- PowerShell：`Get-Certificate`、`Get-WinEvent`、`Get-Service`、`Get-ChildItem Cert:`

管理操作には、対象に応じて CA の `Manage CA`・`Issue and Manage Certificates`、CA サーバーや対象端末のローカル管理者、AD 上の PKI 構成変更では `Enterprise Admins` などの権限が必要です。この構成では、エンタープライズルート CA の `ca01` に Online Responder と IIS 公開先を同居させています。複数の機能にまたがる症状は、[第70章 3.8節](70-troubleshooting-diagnostics.md#ch70-certificate-triage)から確認できます。

本章の第4部で作成・失効・変更する試験用オブジェクトは次のとおりです。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節・戻し方 |
| --- | --- | --- | --- |
| 承認必須複製テンプレート | 証明書テンプレート（構成 NC） | 4.5.1 で保留・承認・回収を確認 | 確認後に CA 公開一覧から外し、不要なら削除 |
| 自動登録用複製テンプレート・検証用 GPO | 証明書テンプレート／GPO | 4.4.1 で自動登録の前後比較に使用 | 4.4.1 末尾で検証用 OU の GPO リンクを解除 |
| OCSP 応答署名用複製テンプレート | 証明書テンプレート（構成 NC） | 4.7.1 で Online Responder の応答署名に利用 | 検証終了後に Online Responder の失効構成と CA 公開一覧から外す |
| 試験発行証明書・要求定義（`request.inf`・`srv01-leaf.cer`・`ca-root.cer`・`srv01-approved.cer`・`before-cdp.cer`・`after-cdp.cer`・`client01.cer`・`web01.cer`・`web02.cer`・`req-a.req`・`req-b.cer`） | INF／X.509 証明書 | 4.2・4.3.1・4.5.1・4.6.1・4.6.2・4.7.2・4.8.1・4.10.1・4.11.2・4.11.3 で作成・発行・検証 | `Certificate Hold`（`6`）は 4.6.2 で `unrevoke`、不要な証明書と一時ファイルはストア・作業フォルダーから削除 |
| 権限検証用テンプレート（`WebTest`、`Web Server` の複製）・申請用の試験ユーザー（`u-ca`）とその置き場の `OU=Tests`（なければ作成）・作業フォルダー（`C:\Temp\CertTest`。`req-a.inf`・`req-b.inf` など）・一時ファイアウォール規則（`CRLBlock`） | 証明書テンプレート／ユーザー／一時ファイル／送信ブロック規則 | 4.11.3 の冒頭で作成・公開し、`Enroll` 拡張権の有無と LDAP CDP 遮断時の失効確認失敗を検証 | 遮断規則は 4.11.3 の `finally` で削除。4.11.3 の末尾で、要求の鍵と作業フォルダーを削除し、`certutil -SetCATemplates -WebTest` で発行一覧から外してから、テンプレートの定義と試験ユーザーを削除。`OU=Tests` は 4.11.3 で作ったときだけ、空であることを確かめてから削除 |
| パケット記録ファイル（`$env:TEMP\ca-enroll.etl`・`$env:TEMP\ca-enroll.pcapng`・`request2.req`） | 一時ファイル | 4.10.1 で申請通信を採取・変換 | 4.10.1 末尾で `Remove-Item` により削除 |

変更の影響と戻し方は、操作によって異なります。次の表に、本章の確認で扱う状態変更操作をまとめます。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 監査設定（`auditpol`・`CA\AuditFilter`）の変更と `certsvc` の再起動 | 記録される監査イベントの種類が変わり、`certsvc` 再起動の瞬間に新規申請受付が一時中断します。 | 変更前の `auditpol` と `AuditFilter` の値を控えます。確認後は元の監査設定へ戻して `Restart-Service certsvc` を実行し、サービス稼働とログ記録状態を確認します。 |
| `certutil -revoke` による証明書の失効・保留と `certutil -CRL` | 対象証明書が失効状態になり、公開 CRL に載ります。**`Certificate Hold`（理由 `6`）以外の理由で失効させた証明書は元に戻せません。** | 検証用に新規発行した試験証明書だけを対象にします。`Certificate Hold`（`6`）は `certutil -revoke <シリアル番号> unrevoke` と `certutil -CRL` で解除できますが、`Key Compromise`（`1`）などは解除できないため必要なら新規証明書を再発行します。 |
| CA の公開先 URL（`CRLPublicationURLs`・`CACertPublicationURLs`）の変更、Online Responder 導入、テンプレート公開 | 変更後に発行する証明書の拡張（CDP・AIA/OCSP）や公開可能なテンプレート一覧が変わります。既発行証明書の拡張は書き換わりません。 | 変更前のレジストリ値と `certificateTemplates` 属性値を控えます。追加した URL は `certutil -setreg CA\CRLPublicationURLs -"<追加文字列>"` や `certutil -setreg CA\CACertPublicationURLs -"<追加文字列>"` と `Restart-Service certsvc` で外し、既存の公開先は依存する証明書が失効・期限切れになるまで残します。 |
| IIS（`W3SVC`）の一時停止と再開 | 停止中は同一ホスト上の HTTP 公開先（OCSP・HTTP CDP/AIA・Web 登録）への応答が止まります。 | 検証環境でのみ `Stop-Service W3SVC` を実行し、確認後ただちに `Start-Service W3SVC` で再開して `pkiview.msc` と `Get-Service` の両方から復旧を確かめます。 |
| 自動登録 GPO の有効化と保留申請の承認（`Issue`） | リンク先 OU の端末が対象テンプレートを自動申請し、承認した保留要求は発行済み証明書となって CA データベースに残ります。 | 検証用 OU と試験テンプレートに限定してリンクします。確認後は GPO リンクまたは設定を元に戻し、不要な試験証明書はストアからの削除と必要に応じた失効を行います。 |
| クライアントから CA への通信の一時遮断、試験発行、`pktmon` キャプチャ | 遮断中はその端末から CA への全 RPC/DCOM 通信が失敗し、再試行成功時は CA に発行履歴が残ります。`pktmon` は一時的なキャプチャを開始します。 | 一時ファイアウォール規則は確認直後に削除して疎通を戻し、`pktmon stop` と `pktmon filter remove` でキャプチャとフィルターを解除します。 |

<a id="ch57-ho-entry" name="ch57-ho-entry"></a>

### 4.2 管理ツールとコマンドで証明書を申請し発行結果を確認する

エンタープライズ CA では、証明書スナップイン（`certlm.msc`）と PowerShell（`Get-Certificate`）のどちらからでもテンプレートを選んで証明書を申請でき、発行された証明書は端末の個人ストアと CA のデータベースの両方に記録されます（[2.3節](#ch57-issuance-flow)）。

<a id="ch57-ho-entry-gui" name="ch57-ho-entry-gui"></a>

#### 4.2.1 証明書スナップインで申請し証明機関コンソールで発行を確認する

ドメイン参加サーバー（`srv01`）でローカルコンピューターの証明書スナップイン（`certlm.msc`）を開き、Active Directory 登録ポリシーから `Computer`（コンピューター）テンプレートを選んで申請します。発行された証明書は、`ca01` の証明機関コンソール（`certsrv.msc`）の `Issued Certificates`（発行した証明書）でも同じシリアル番号と申請 ID で確認できます。

> [!WARNING]
> エンタープライズ CA へ新規の証明書を発行すると、CA データベースに発行履歴が永続的に残ります。確認後に不要な試験証明書は `srv01` の個人ストアから削除してください。

1. `srv01` でローカル管理者として `certlm.msc` を起動します。
2. 左ペインで `Personal`（個人）→ `Certificates`（証明書）を開き、`Certificates` を右クリックして `All Tasks`（すべてのタスク）→ `Request New Certificate...`（新しい証明書の要求）を選びます。
3. ウィザードの `Select Certificate Enrollment Policy`（証明書登録ポリシーの選択）で `Active Directory Enrollment Policy`（Active Directory 登録ポリシー）を選び、`Next`（次へ）をクリックします。
4. `Request Certificates`（証明書の要求）の一覧で `Computer`（コンピューター）テンプレートにチェックを入れ、`Enroll`（登録）をクリックします。
5. `Status: Succeeded`（状態: 成功）を確認して `Finish`（完了）をクリックし、`Personal` → `Certificates` に `srv01.ad.example.com` 宛ての証明書が追加されたことを確かめます。
6. `ca01` で証明機関コンソール（`certsrv.msc`）を開き、`Issued Certificates`（発行した証明書）ノードで最新の申請 ID に `srv01.ad.example.com`（テンプレート `Computer`）が記録されていることを確かめます。

<a id="ch57-screen-verify-57-30" name="ch57-screen-verify-57-30"></a>

![画面57-12 証明機関コンソール（certsrv.msc）の Issued Certificates 一覧](../images/captures/VERIFY-57-30.png)

**画面57-12**　証明機関コンソール（certsrv.msc）の Issued Certificates 一覧

[画面57-12](#ch57-screen-verify-57-30)は、`srv01` から `Computer` テンプレートを申請した直後に、`ca01` の証明機関コンソール（`certsrv.msc`）で `Issued Certificates` を開いた状態です。

| 項目 | 画面の表示 | 読み方 |
|---|---|---|
| 左ペインの選択ノード | `Certification Authority (Local)` → CA 配下の `Issued Certificates`（赤枠） | エンタープライズ CA が自動発行を完了した証明書の一覧を開いており、`Pending Requests` や `Failed Requests` ではなく発行済みとして記録されたことが分かります。 |
| 発行された行の要求元とテンプレート | `Request ID`: `111`、`Requester Name`: `SRV01$`（ドメイン付き）、`Certificate Template`: `Computer (Machine)`（赤枠） | `srv01` のコンピューターアカウントから `Computer`（内部名 `Machine`）テンプレートへの申請が申請 ID `111` として受理・発行されています。 |
| シリアル番号と有効開始日時・CN | `Serial Number`、`Certificate Effective Date`、`Issued Common Name`（`SRV01` の FQDN）（赤枠） | 発行された証明書のシリアル番号・有効開始日時・コモンネームが CA データベースへ永続記録され、`srv01` の個人ストアへ格納された証明書と突合できます。 |

<a id="ch57-ho-entry-cli" name="ch57-ho-entry-cli"></a>

#### 4.2.2 同じ証明書の申請と発行確認を PowerShell と certutil で行う

4.2.1 と同じ申請と発行結果の確認は、申請側の `srv01` で `Get-Certificate` を実行し、CA 側の `ca01` で `certutil -view` を実行して行えます。

```powershell
# 1. srv01（ローカル管理者）：Computer テンプレート（内部名 Machine）で証明書を申請し、発行された拇印とシリアル番号を確認する
$enrolled = Get-Certificate -Template Machine -CertStoreLocation Cert:\LocalMachine\My
$enrolled.Certificate | Select-Object Subject, SerialNumber, Thumbprint, NotBefore, NotAfter

# 2. ca01（CA 管理者）：CA データベースの最新の発行済み要求を確認する
certutil -view -restrict "Disposition=20" -out "RequestID,CommonName,CertificateTemplate,SerialNumber,NotBefore"

# 3. 戻し方（srv01）：試験用に申請した証明書を個人ストアから削除する
Remove-Item -Path "Cert:\LocalMachine\My\$($enrolled.Certificate.Thumbprint)" -Confirm
```

<a id="ch57-observe-certificate-templates" name="ch57-observe-certificate-templates"></a>

### 4.3 発行済み証明書と CA 証明書の拡張を比較する

テンプレートから発行されたリーフ証明書と CA 証明書の X.509 拡張の違い（[2.2.3節](#ch57-certificate-templates-4b84ed6)、[3.4.1節](#ch57-platform-changes-615418e)）を確かめます。

<a id="ch57-screen-verify-50-06-a-section" name="ch57-screen-verify-50-06-a-section"></a>

#### 4.3.1 発行済み証明書の Details タブ（Basic Constraints がない）

メンバーサーバー（`srv01`）で、`WebServer` テンプレートの Enroll 権を持つ管理者（`Domain Admins` など）の昇格 PowerShell からリーフ証明書（`.cer`）と CA 証明書を書き出し、Basic Constraints、CDP、AKI/SKI、および SID 拡張（`1.3.6.1.4.1.311.25.2`）の有無を比較してください。申請者にテンプレートの `Enroll` 拡張権（`0e10c968-78fb-11d2-90d4-00c04f79dc55`）がない場合は `0x80094012`（`CERTSRV_E_TEMPLATE_DENIED`）で拒否されます（[画面57-27](#ch57-screen-verify-57-31)）。

```powershell
# 要求者がサブジェクトを指定するテンプレート（例：WebServer）で srv01-leaf.cer を取得し、CA 証明書も書き出して比較する
@"
[Version]
Signature = "`$Windows NT`$"
[NewRequest]
Subject = "CN=srv01.ad.example.com"
KeyLength = 2048
MachineKeySet = true
[RequestAttributes]
CertificateTemplate = WebServer
"@ | Set-Content -Path .\leaf.inf -Encoding ASCII
certreq -new .\leaf.inf .\leaf.req
certreq -submit -config "ca01.ad.example.com\AD-CA01-CA" .\leaf.req .\srv01-leaf.cer
certutil -config "ca01.ad.example.com\AD-CA01-CA" -ca.cert .\ca-root.cer

$leaf = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 (Resolve-Path '.\srv01-leaf.cer').Path
$ca   = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 (Resolve-Path '.\ca-root.cer').Path
$aki  = ($leaf.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.35' }).Format($false)
$ski  = ($ca.Extensions   | Where-Object { $_.Oid.Value -eq '2.5.29.14' }).Format($false)
$bc   = $null -ne ($leaf.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.19' })
$sid  = $null -ne ($leaf.Extensions | Where-Object { $_.Oid.Value -eq '1.3.6.1.4.1.311.25.2' })
[pscustomobject]@{
    LeafAKI                     = $aki
    CaSKI                       = $ski
    LeafBasicConstraintsPresent = $bc
    LeafSidExtensionPresent     = $sid
} | Format-List
Remove-Item .\leaf.inf, .\leaf.req, .\srv01-leaf.cer, .\srv01-leaf.rsp, .\ca-root.cer -ErrorAction SilentlyContinue
```

<a id="ch57-screen-verify-50-06-a" name="ch57-screen-verify-50-06-a"></a>

![画面57-13a 発行済み証明書の Details タブ（Basic Constraints がない）](../images/captures/VERIFY-57-06-a.png)

**画面57-13a**　発行済み証明書の Details タブ（Basic Constraints がない）

<a id="ch57-screen-verify-50-06-b" name="ch57-screen-verify-50-06-b"></a>

![画面57-13b 発行済み証明書の CRL Distribution Points](../images/captures/VERIFY-57-06-b.png)

**画面57-13b**　発行済み証明書の CRL Distribution Points

<a id="ch57-screen-verify-50-06-c" name="ch57-screen-verify-50-06-c"></a>

![画面57-13c CA 証明書の Basic Constraints](../images/captures/VERIFY-57-06-c.png)

**画面57-13c**　CA 証明書の Basic Constraints

<a id="ch57-screen-verify-50-06-d" name="ch57-screen-verify-50-06-d"></a>

![画面57-13d AKI と SKI、Basic Constraints、SID 拡張を PowerShell で比べる](../images/captures/VERIFY-57-06-d.png)

**画面57-13d**　AKI と SKI、Basic Constraints、SID 拡張を PowerShell で比べる

要求者がサブジェクトを指定するテンプレート（要求に SID 拡張を含めずに申請したもの）でメンバーサーバー向けに発行した証明書を開き、`Details` タブを見ると、[画面57-13a](#ch57-screen-verify-50-06-a)と[画面57-13b](#ch57-screen-verify-50-06-b)のようになります。[画面57-13a](#ch57-screen-verify-50-06-a)の一覧には `Basic Constraints` がありません。[画面57-13b](#ch57-screen-verify-50-06-b)の `CRL Distribution Points` には LDAP の URL が 1件だけ入っており、既定の CA 設定では HTTP の CDP が発行証明書へ含まれないこと（[画面57-19b](#ch57-screen-verify-50-12-b)で HTTP 行のフラグが `0`）と一致します。

一方、[画面57-13c](#ch57-screen-verify-50-06-c)の CA 証明書には `Basic Constraints`（`Subject Type=CA, Path Length Constraint=None`）が付いています。[画面57-13d](#ch57-screen-verify-50-06-d)のように PowerShell で比較すると、リーフ証明書の AKI の `KeyID` と CA 証明書の SKI が同じ値で一致し、チェーン構築の手掛かりになることが確認できます（[2.5.2節](#ch57-chain-of-trust-a2dea31)）。また `LeafBasicConstraintsPresent` が `False` のとおり CA 能力を示す拡張はリーフ証明書には付かず、`LeafSidExtensionPresent`（SID 拡張 `1.3.6.1.4.1.311.25.2` の有無）も `False` で、SID 拡張も付いていません。要求者がサブジェクトを指定するテンプレートでは、CA が AD DS から `objectSid` を取得して付加する処理を行いません。この申請のように要求自体に SID 拡張を含めなかった場合は証明書に SID が入らず、SID 拡張付き証明書の例とは対照的です（[3.4.1節](#ch57-platform-changes-615418e)、[第58章 2.3.2節](58-certificate-account-mapping.md#ch58-certificate-sid-86deb36)、[第58章 画面58-4b](58-certificate-account-mapping.md#ch58-screen-verify-51-03-b)）。

<a id="ch57-observe-enrollment-renewal" name="ch57-observe-enrollment-renewal"></a>

### 4.4 自動登録ポリシー適用前後の証明書ストアを確認する

自動登録を有効化する GPO の適用前後で、ドメイン参加クライアントのコンピューター個人ストア（`Cert:\LocalMachine\My`）に自動登録テンプレートの証明書が追加される条件（[2.4.1節](#ch57-enrollment-renewal-05cd11a)、[3.5節](#ch57-settings-limits)）を確認します。検証用 OU の GPO を変更してクライアントに証明書を自動発行させる操作を含むため、確認後は検証用 GPO リンクを外して元の状態に戻してください。

<a id="ch57-screen-verify-50-08-a-section" name="ch57-screen-verify-50-08-a-section"></a>

#### 4.4.1 自動登録 GPO の有効化前後の個人ストア

```powershell
# クライアント（client02）上で GPO 有効化の前後それぞれに実行
gpupdate /force
certutil -pulse
Start-Sleep -Seconds 40
@(Get-ChildItem Cert:\LocalMachine\My | Where-Object {
    ($_.Extensions | Where-Object { $_.Oid.Value -eq '1.3.6.1.4.1.311.21.7' }).Format($false) -like '*Autoenroll*'
}).Count
```

<a id="ch57-screen-verify-50-08-a" name="ch57-screen-verify-50-08-a"></a>

![画面57-14a ポリシーがない間の個人ストア](../images/captures/VERIFY-57-08-a.png)

**画面57-14a**　ポリシーがない間の個人ストア

<a id="ch57-screen-verify-50-08-b" name="ch57-screen-verify-50-08-b"></a>

![画面57-14b Certificate Services Client - Auto-Enrollment（Not configured）](../images/captures/VERIFY-57-08-b.png)

**画面57-14b**　Certificate Services Client - Auto-Enrollment（Not configured）

<a id="ch57-screen-verify-50-08-c" name="ch57-screen-verify-50-08-c"></a>

![画面57-14c 同（Enabled）](../images/captures/VERIFY-57-08-c.png)

**画面57-14c**　同（Enabled）

<a id="ch57-screen-verify-50-08-d" name="ch57-screen-verify-50-08-d"></a>

![画面57-14d ポリシーを有効にした後の個人ストア](../images/captures/VERIFY-57-08-d.png)

**画面57-14d**　ポリシーを有効にした後の個人ストア

前提として、Workstation Authentication を複製した自動登録用テンプレートに `Domain Computers` の `Enroll` と `Autoenroll` を与え、CA の発行一覧に加えてあります。ポリシーを有効化する前のクライアントの個人ストアは[画面57-14a](#ch57-screen-verify-50-08-a)のとおり既存の `Workstation Authentication v2` 証明書 1枚だけで、自動登録用テンプレートの証明書はありません。

[画面57-14b](#ch57-screen-verify-50-08-b)のように GPO（`Computer Configuration > Policies > Windows Settings > Security Settings > Public Key Policies > Certificate Services Client - Auto-Enrollment`）の `Configuration Model` が `Not configured` の間は、`gpupdate /force` と `certutil -pulse`（8時間周期を待たずに自動登録タスクを即時起動するコマンド[[36]](#ch57-ref-36)）を実行しても、Certificate Template Information 拡張（`1.3.6.1.4.1.311.21.7`[[39]](#ch57-ref-39)）に `Autoenroll` を含む証明書件数は `0` のままです。

次に、[画面57-14c](#ch57-screen-verify-50-08-c)のように `Configuration Model` を `Enabled` に変更し、`Renew expired certificates, update pending certificates, and remove revoked certificates` と `Update certificates that use certificate templates` の両方にチェックを入れて（レジストリの `AEPolicy` に反映されます）同じコマンドを実行すると、件数が `1` に増えます。

[画面57-14d](#ch57-screen-verify-50-08-d)の個人ストアには `Certificate Template` 列が `Workstation Authentication (Autoenroll)` の証明書が追加されており、テンプレート側の `Autoenroll` 権限と端末側の GPO（`AEPolicy`）の両方がそろって初めてクライアントが自動申請することが確認できます。

| 自動登録 GPO（`AEPolicy`）の状態 | クライアントのレジストリ値 | `gpupdate /force`＋`certutil -pulse` 後の個人ストア |
| --- | --- | --- |
| `Not configured`（オフ・[画面57-14b](#ch57-screen-verify-50-08-b)） | `AutoEnrollment` キーまたは `AEPolicy` 値なし | テンプレートに `Autoenroll` 権があっても証明書は増えない（`0` 件・[画面57-14a](#ch57-screen-verify-50-08-a)） |
| `Disabled`（明示的オフ） | `AEPolicy`（例：`0x8000`） | 自動登録・自動更新を抑止する |
| `Enabled`＋更新 2項目オン（[画面57-14c](#ch57-screen-verify-50-08-c)） | `AEPolicy`（例：`7`） | 対象テンプレートの証明書が自動で申請・導入される（`1` 件・[画面57-14d](#ch57-screen-verify-50-08-d)） |

確認後は試験用 OU の GPO リンクを外して `gpupdate /force` を実行し、`AutoEnrollment` キーから `AEPolicy` が消えたことを確かめてください。

<a id="ch57-observe-issuance-flow" name="ch57-observe-issuance-flow"></a>

### 4.5 保留になった申請の処理結果を確認する

CA マネージャー承認を必須にしたテンプレートへ `certreq` で申請し、保留（`Pending`）から承認（`Issue`）、証明書の回収（`-retrieve`）とストアへの導入（`-accept`）までの流れ（[2.3.2節](#ch57-issuance-flow-6838df8)）を確認してください。承認には CA の `Issue and Manage Certificates` 権限が必要であり、発行した証明書は CA データベースと対象サーバーの個人ストアに残ります。

<a id="ch57-screen-verify-50-07-a-section" name="ch57-screen-verify-50-07-a-section"></a>

#### 4.5.1 certreq -submit が保留を返す

```powershell
# メンバーサーバー srv01（管理者 PowerShell）で要求定義 request.inf を作成し提出（テンプレート名は承認必須の複製テンプレート名に合わせる）
@"
[Version]
Signature = "`$Windows NT`$"
[NewRequest]
Subject = "CN=srv01.ad.example.com"
KeyLength = 2048
MachineKeySet = true
[RequestAttributes]
CertificateTemplate = WorkstationAuthApproval
"@ | Set-Content -Path .\request.inf -Encoding ASCII
certreq -new .\request.inf .\srv01-pending.req
certreq -submit -config "ca01.ad.example.com\AD-CA01-CA" .\srv01-pending.req .\srv01-approved.cer

# CA コンソール（certsrv.msc）の Pending Requests で該当 RequestId（画面例では 55）を Issue 承認した後に回収・導入
$reqId = 55 # certreq -submit が表示した RequestId に置き換える
certreq -retrieve -config "ca01.ad.example.com\AD-CA01-CA" $reqId .\srv01-approved.cer
certreq -accept -machine .\srv01-approved.cer
Get-ChildItem Cert:\LocalMachine\My | Select-Object Subject, HasPrivateKey
Remove-Item .\request.inf, .\srv01-pending.req, .\srv01-approved.cer -ErrorAction SilentlyContinue
```

<a id="ch57-screen-verify-50-07-a" name="ch57-screen-verify-50-07-a"></a>

![画面57-15a certreq -submit が保留を返す](../images/captures/VERIFY-57-07-a.png)

**画面57-15a**　certreq -submit が保留を返す

<a id="ch57-screen-verify-50-07-b" name="ch57-screen-verify-50-07-b"></a>

![画面57-15b Pending Requests の申請](../images/captures/VERIFY-57-07-b.png)

**画面57-15b**　Pending Requests の申請

<a id="ch57-screen-verify-50-07-c" name="ch57-screen-verify-50-07-c"></a>

![画面57-15c 承認した後の Issued Certificates](../images/captures/VERIFY-57-07-c.png)

**画面57-15c**　承認した後の Issued Certificates

<a id="ch57-screen-verify-50-07-d" name="ch57-screen-verify-50-07-d"></a>

![画面57-15d certreq -retrieve と -accept、個人ストア](../images/captures/VERIFY-57-07-d.png)

**画面57-15d**　certreq -retrieve と -accept、個人ストア

`msPKI-Enrollment-Flag` に `CT_FLAG_PEND_ALL_REQUESTS`（`0x2`、`Issuance Requirements` タブの `CA certificate manager approval`）を設定したテンプレートに対し、メンバーサーバー（`srv01`）から `certreq -new` と `certreq -submit` を実行すると、[画面57-15a](#ch57-screen-verify-50-07-a)のように `RequestId: 55` と `Certificate request is pending: Taken Under Submission (0)` が返ります。

CA の `Pending Requests` ノードを開くと、[画面57-15b](#ch57-screen-verify-50-07-b)のように ID `55` の申請が `Taken Under Submission` として並びます。`Issue and Manage Certificates` 権限を持つ管理者が申請を右クリックして `All Tasks > Issue` で承認すると、[画面57-15c](#ch57-screen-verify-50-07-c)のように `Issued Certificates` の一覧へ移ります（拒否した場合は[画面57-22a](#ch57-screen-verify-50-03-a)の `31 -- Denied` として残ります）。

申請元のメンバーサーバーに戻り、申請したときと同じ管理者の PowerShell で `certreq -retrieve` と `certreq -accept` を実行すると、[画面57-15d](#ch57-screen-verify-50-07-d)のように `Certificate retrieved(Issued)` に続いて `Installed Certificate:` と表示され、個人ストアに `HasPrivateKey` が `True` の状態で証明書が導入されます。保留は通信の失敗ではなく、Request ID と CA 名を控えておけば承認後に回収して申請時の秘密鍵と結び付けられる状態です[[37]](#ch57-ref-37)。

<a id="ch57-observe-revocation-crl" name="ch57-observe-revocation-crl"></a>

### 4.6 ベース CRL とデルタ CRL の失効情報を確認する

証明書の失効登録と `certutil -CRL` による公開の前後で、ベース CRL とデルタ CRL の `CRL Number`・エントリー・理由コードがどう変化するか（[2.6.1節](#ch57-revocation-crl-01cd144)、[2.6.2節](#ch57-revocation-crl-49ce9a4)）を確認します。`Key Compromise`（`1`）での失効は元に戻せない不可逆操作であるため、必ず検証用の試験証明書だけを対象にし、`Certificate Hold`（`6`）で試した証明書は確認後に `unrevoke` で解除してください。

<a id="ch57-screen-verify-50-09-a-section" name="ch57-screen-verify-50-09-a-section"></a>

#### 4.6.1 失効の前の CRL と公開後の変化

```powershell
# CA サーバー ca01 上で試験証明書の失効前後と CRL 再公開後の内容を比較
Get-ChildItem C:\Windows\System32\CertSrv\CertEnroll -Filter *.crl | Format-Table Name, LastWriteTime -AutoSize
certutil -dump C:\Windows\System32\CertSrv\CertEnroll\AD-CA01-CA.crl

certutil -revoke <試験証明書のシリアル番号> 1
certutil -dump C:\Windows\System32\CertSrv\CertEnroll\AD-CA01-CA.crl

certutil -CRL
certutil -dump C:\Windows\System32\CertSrv\CertEnroll\AD-CA01-CA.crl
```

<a id="ch57-screen-verify-50-09-a" name="ch57-screen-verify-50-09-a"></a>

![画面57-16a 失効の前の CRL](../images/captures/VERIFY-57-09-a.png)

**画面57-16a**　失効の前の CRL

<a id="ch57-screen-verify-50-09-b" name="ch57-screen-verify-50-09-b"></a>

![画面57-16b 失効を登録した直後の CRL](../images/captures/VERIFY-57-09-b.png)

**画面57-16b**　失効を登録した直後の CRL

<a id="ch57-screen-verify-50-09-c" name="ch57-screen-verify-50-09-c"></a>

![画面57-16c certutil -CRL で公開した後の CRL](../images/captures/VERIFY-57-09-c.png)

**画面57-16c**　certutil -CRL で公開した後の CRL

<a id="ch57-screen-verify-50-09-d" name="ch57-screen-verify-50-09-d"></a>

![画面57-16d Revoked Certificates の失効した証明書](../images/captures/VERIFY-57-09-d.png)

**画面57-16d**　Revoked Certificates の失効した証明書

[画面57-16a](#ch57-screen-verify-50-09-a)は失効前の状態で、`CertEnroll` フォルダーのベース CRL（`.crl`）とデルタ CRL（`+.crl`）の `LastWriteTime` はともに `2026/11/11 10:39:00`、`certutil -dump` では `ThisUpdate` が `10:29`（時計ずれを見込んで公開時刻の 10分前に設定されるスキュー）、`NextUpdate` が `2026/11/18 22:49`、`CRL Entries: 0`、`CRL Number=01` です。

`certutil -revoke <シリアル番号> 1`（`Key Compromise`）を実行した直後の[画面57-16b](#ch57-screen-verify-50-09-b)では、まだ `CRL Number=01`・`CRL Entries: 0` のままで、CA データベースへの登録だけでは CRL ファイルに反映されないことが分かります。続いて `certutil -CRL` で公開した後の[画面57-16c](#ch57-screen-verify-50-09-c)では、`CRL Number=02`、`CRL Entries: 2` に更新され、今回失効させた証明書（`Revocation Date: 13:12`、`CRL Reason Code: Key Compromise (1)`）と既存の失効証明書（Request ID 9、理由 `Unspecified` のため RFC 5280 の推奨どおり理由拡張省略[[30]](#ch57-ref-30)）が並びます。なお、時刻スキューのため `ThisUpdate`（`13:02`）が `Revocation Date`（`13:12`）より前の時刻になることがあるため、`ThisUpdate` と失効時刻の前後関係だけで収録有無を判定せず、シリアル番号と `CRL Number` で確認します。[画面57-16d](#ch57-screen-verify-50-09-d)は `certsrv.msc` の `Revoked Certificates` にある同じ Request ID 12（`Key Compromise`）の記録です。

| 操作の段階 | 公開済み CRL の `CRL Number`・`CRL Entries` | 検証側からの見え方 |
| --- | --- | --- |
| 失効前（[画面57-16a](#ch57-screen-verify-50-09-a)） | `CRL Number=01`、`CRL Entries: 0` | 証明書は有効と判定される |
| `certutil -revoke` 直後・公開前（[画面57-16b](#ch57-screen-verify-50-09-b)） | `CRL Number=01`、`CRL Entries: 0`（変化なし） | CA DB 上は失効済みだが、公開 CRL が古いため検証側は証明書を引き続き有効と判定する |
| `certutil -CRL` 公開後（[画面57-16c](#ch57-screen-verify-50-09-c)） | `CRL Number=02`、`CRL Entries: 2`（理由 `Key Compromise (1)` 収録） | 新しい CRL を取得した検証側（および再読込後の OCSP）が失効と判定する |

公開済みの CRL に検証端末から到達できない場合（キャッシュ消去後に LDAP CDP ポート `389`・`3268` が遮断された状態など）は、失効確認自体が失敗して `0x80092013`（`CRYPT_E_REVOCATION_OFFLINE`）となります（[画面57-27](#ch57-screen-verify-57-31)）。

<a id="ch57-screen-verify-50-10-a-section" name="ch57-screen-verify-50-10-a-section"></a>

#### 4.6.2 保留の後のデルタ CRL と保留解除

```powershell
# デルタ CRL の有効確認、Certificate Hold（6）の設定と公開、unrevoke による解除と再公開
certutil -getreg CA\CRLDeltaPeriodUnits
certutil -revoke <試験証明書のシリアル番号> 6
certutil -CRL
Get-ChildItem C:\Windows\System32\CertSrv\CertEnroll -Filter *.crl | Format-Table Name, LastWriteTime -AutoSize
certutil -dump C:\Windows\System32\CertSrv\CertEnroll\AD-CA01-CA+.crl

certutil -revoke <試験証明書のシリアル番号> unrevoke
certutil -CRL
certutil -dump C:\Windows\System32\CertSrv\CertEnroll\AD-CA01-CA+.crl
certutil -dump C:\Windows\System32\CertSrv\CertEnroll\AD-CA01-CA.crl
```

<a id="ch57-screen-verify-50-10-a" name="ch57-screen-verify-50-10-a"></a>

![画面57-17a 保留の後のデルタ CRL（エントリー）](../images/captures/VERIFY-57-10-a.png)

**画面57-17a**　保留の後のデルタ CRL（エントリー）

<a id="ch57-screen-verify-50-10-b" name="ch57-screen-verify-50-10-b"></a>

![画面57-17b 同（CRL Number と Delta CRL Indicator）](../images/captures/VERIFY-57-10-b.png)

**画面57-17b**　同（CRL Number と Delta CRL Indicator）

<a id="ch57-screen-verify-50-10-c" name="ch57-screen-verify-50-10-c"></a>

![画面57-17c 保留を解除した後のデルタ CRL](../images/captures/VERIFY-57-10-c.png)

**画面57-17c**　保留を解除した後のデルタ CRL

<a id="ch57-screen-verify-50-10-d" name="ch57-screen-verify-50-10-d"></a>

![画面57-17d 解除した後のベース CRL](../images/captures/VERIFY-57-10-d.png)

**画面57-17d**　解除した後のベース CRL

`CRLDeltaPeriodUnits` が `1`（デルタ CRL 有効）であることを確かめたうえで、試験証明書を `certutil -revoke <シリアル番号> 6`（`Certificate Hold`）で一時保留にして `certutil -CRL` を実行すると、デルタ CRL（`+.crl`）は[画面57-17a](#ch57-screen-verify-50-10-a)・[画面57-17b](#ch57-screen-verify-50-10-b)のようになります。`NextUpdate` は `2026/11/13 1:22` で、ベース CRL の `2026/11/18 22:49` より早く、`CRL Entries` 3件の先頭に保留証明書の `Certificate Hold (6)` が入っています。`CRL Number` は `03`、`Delta CRL Indicator` は `Minimum Base CRL Number=01`（`Flags = 1(Critical)`）であり、critical 拡張によってデルタ非対応の検証者が誤って単体利用しないよう保護されています[[30]](#ch57-ref-30)。

続いて `certutil -revoke <シリアル番号> unrevoke` で保留を解除し `certutil -CRL` を実行すると、デルタ CRL は[画面57-17c](#ch57-screen-verify-50-10-c)のように `CRL Number=04`（`Minimum Base CRL Number=01`）となり、該当エントリーは消えるのではなく `CRL Reason Code: Remove from CRL (8)` に変わります。これにより、証明書が保留として載った古いベース CRL を持つ検証者にも、保留の解除が伝わります[[30]](#ch57-ref-30)。同時に公開されたベース CRL は[画面57-17d](#ch57-screen-verify-50-10-d)のように `Freshest CRL` 拡張でデルタ CRL の取得先を示し、解除された証明書を除いた `CRL Entries: 2`、デルタと同じ値の `CRL Number=04` になっています[[30]](#ch57-ref-30)。

<a id="ch57-observe-ocsp-publication" name="ch57-observe-ocsp-publication"></a>

### 4.7 OCSP の状態と失効情報の公開先を確認する

Online Responder（`ocsp.msc`）の失効構成（[2.7.1節](#ch57-ocsp-publication-5164aef)）、CA の CDP 拡張変更前後の証明書、および Enterprise PKI（`pkiview.msc`）での公開先ごとの検証結果（[2.7.2節](#ch57-ocsp-publication-358432c)）を確認します。役割追加・URL 設定変更・`W3SVC` 一時停止は状態を変える操作であるため、[4.1節](#ch57-ho-tools)の表に沿って検証環境でのみ実施してください。

<a id="ch57-screen-verify-50-11-a-section" name="ch57-screen-verify-50-11-a-section"></a>

#### 4.7.1 Online Responder の失効構成と状態

```powershell
# Online Responder の導入と CA の AIA への OCSP URL 追加例（検証環境）
Install-WindowsFeature ADCS-Online-Cert -IncludeManagementTools
Install-AdcsOnlineResponder -Force
certutil -setreg CA\CACertPublicationURLs "+32:http://ca01.ad.example.com/ocsp"
Restart-Service -Name certsvc
ocsp.msc
```

<a id="ch57-screen-verify-50-11-a" name="ch57-screen-verify-50-11-a"></a>

![画面57-18a Online Responder の失効構成](../images/captures/VERIFY-57-11-a.png)

**画面57-18a**　Online Responder の失効構成

<a id="ch57-screen-verify-50-11-b" name="ch57-screen-verify-50-11-b"></a>

![画面57-18b Array Configuration のメンバーの状態](../images/captures/VERIFY-57-11-b.png)

**画面57-18b**　Array Configuration のメンバーの状態

<a id="ch57-screen-verify-50-11-c" name="ch57-screen-verify-50-11-c"></a>

![画面57-18c 失効プロバイダーの CRL の取得元と更新間隔](../images/captures/VERIFY-57-11-c.png)

**画面57-18c**　失効プロバイダーの CRL の取得元と更新間隔

<a id="ch57-screen-verify-50-11-d" name="ch57-screen-verify-50-11-d"></a>

![画面57-18d 失効構成の Signing タブ](../images/captures/VERIFY-57-11-d.png)

**画面57-18d**　失効構成の Signing タブ

前提として、Online Responder 役割サービスを導入し、応答者のコンピューターアカウントだけに `Read`・`Enroll`・`Autoenroll` を許可した OCSP 応答署名用テンプレートを公開しています[[19]](#ch57-ref-19)。そのうえで CA の AIA にフラグ `32`（発行証明書の OCSP 拡張へ追加）で OCSP URL を登録し、対象 CA の失効構成を作成しています。`ocsp.msc` を開くと、[画面57-18a](#ch57-screen-verify-50-11-a)のように `Revocation Configuration` に CA の構成（`Signing Certificate Selection: Automatically detected`）が表示されます。

左ペインの `Array Configuration` 配下のサーバーノードを選ぶと、[画面57-18b](#ch57-screen-verify-50-11-b)のように `Revocation Configuration Status` に `Signing Certificate: Ok` と `Revocation Provider Status`（`Type: Microsoft CRL-based revocation status provider`、`The revocation provider is successfully using the current configuration`）が確認できます。応答者ごとの署名証明書状態とプロバイダー状態は、この `Array Configuration` 側で監視します[[19]](#ch57-ref-19)。

失効構成の `Edit Properties > Revocation Provider > Provider...` を開いた[画面57-18c](#ch57-screen-verify-50-11-c)では、`Base CRLs` と `Delta CRLs` に LDAP CDP の URL が設定され、`Update CRLs at this refresh interval (min)` が `15` 分になっています。CRL ベースのプロバイダーであるため、CA が新しい CRL を公開しても、応答者が次の再読込で取り込むまでは OCSP の回答は更新されません。[画面57-18d](#ch57-screen-verify-50-11-d)の `Signing` タブでは、ハッシュアルゴリズム、`Use any valid OCSP signing certificate`、`Enable NONCE extension support` の有無、および `Online Responder Identifiers`（`Key hash of the signing certificate`）を確認でき、署名証明書の有効期限は `View Signing Certificate` から確認します。

<a id="ch57-screen-verify-50-12-a-section" name="ch57-screen-verify-50-12-a-section"></a>

#### 4.7.2 CDP への HTTP URL 追加と前後比較

```powershell
# 変更前の確認と変更前証明書（before-cdp.cer）の取得
certutil -getreg CA\CRLPublicationURLs
$before = Get-Certificate -Template Machine -CertStoreLocation Cert:\LocalMachine\My
Export-Certificate -Cert $before.Certificate -FilePath .\before-cdp.cer | Out-Null

# 発行証明書の CDP 拡張に含める HTTP URL（フラグ 2）を追加して変更後証明書（after-cdp.cer）を取得
certutil -setreg CA\CRLPublicationURLs +"2:http://ca01.ad.example.com/CertEnroll/%3%8%9.crl"
Restart-Service -Name certsvc
$after = Get-Certificate -Template Machine -CertStoreLocation Cert:\LocalMachine\My
Export-Certificate -Cert $after.Certificate -FilePath .\after-cdp.cer | Out-Null

# 変更前後に発行した 2 枚の証明書の CDP 拡張（OID 2.5.29.31）を比較
foreach ($path in '.\before-cdp.cer', '.\after-cdp.cer') {
    $c = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 (Resolve-Path $path).Path
    ($c.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.31' }).Format($true)
}

# 確認後、検証用に追加した HTTP の CDP URL と一時ファイルを片付ける
certutil -setreg CA\CRLPublicationURLs -'2:http://ca01.ad.example.com/CertEnroll/%3%8%9.crl'
Restart-Service -Name certsvc
Remove-Item .\before-cdp.cer, .\after-cdp.cer -ErrorAction SilentlyContinue
```

<a id="ch57-screen-verify-50-12-a" name="ch57-screen-verify-50-12-a"></a>

![画面57-19a CDP を変える前の Extensions タブ](../images/captures/VERIFY-57-12-a.png)

**画面57-19a**　CDP を変える前の Extensions タブ

<a id="ch57-screen-verify-50-12-b" name="ch57-screen-verify-50-12-b"></a>

![画面57-19b 変える前の CRLPublicationURLs](../images/captures/VERIFY-57-12-b.png)

**画面57-19b**　変える前の CRLPublicationURLs

<a id="ch57-screen-verify-50-12-c" name="ch57-screen-verify-50-12-c"></a>

![画面57-19c HTTP の URL を加えた後の Extensions タブ](../images/captures/VERIFY-57-12-c.png)

**画面57-19c**　HTTP の URL を加えた後の Extensions タブ

<a id="ch57-screen-verify-50-12-d" name="ch57-screen-verify-50-12-d"></a>

![画面57-19d 変更の前後に発行した証明書の CDP](../images/captures/VERIFY-57-12-d.png)

**画面57-19d**　変更の前後に発行した証明書の CDP

CA のプロパティの `Extensions` タブで `CRL Distribution Point (CDP)` を選ぶと、[画面57-19a](#ch57-screen-verify-50-12-a)のようにローカルパス、`ldap:///`、`http://<ServerDNSName>/CertEnroll/...`、`file://` の 4行が並びます。GUI の `<ServerDNSName>` などの変数は、レジストリでは `%1`・`%3`・`%8`・`%9` の置換記号で表されます。`certutil -getreg CA\CRLPublicationURLs` を確認した[画面57-19b](#ch57-screen-verify-50-12-b)では、LDAP の行はフラグ `79`（`CSURL_ADDTOCERTCDP` を含む）であるのに対し、既定の `http://%1/CertEnroll/%3%8%9.crl` の行はフラグ `0` で、発行証明書の CDP 拡張には含まれません。同じ既定の構成を `Get-CACrlDistributionPoint` で読むと、次のようになります。

| エントリー | `PublishToServer`／`PublishDeltaToServer` | `AddToCertificateCdp` | `AddToFreshestCrl` | `AddToCrlCdp` | `AddToCrlIdp` |
| --- | --- | --- | --- | --- | --- |
| `C:\WINDOWS\system32\CertSrv\CertEnroll\...` | `True`／`True` | `False` | `False` | `False` | `False` |
| `ldap:///CN=<CATruncatedName><CRLNameSuffix>,CN=<ServerShortName>,CN=CDP,...` | `True`／`True` | `True` | `True` | `True` | `False` |
| `http://<ServerDNSName>/CertEnroll/...` | `False`／`False` | `False` | `False` | `False` | `False` |
| `file://<ServerDNSName>/CertEnroll/...` | `False`／`False` | `False` | `False` | `False` | `False` |

既定の HTTP の行は登録されていますが、どのフラグも付いていません。設計の指針は既定の `LDAP://` と `http://` の場所を要件に合わせて調整するよう求めており[[59]](#ch57-ref-59)、HTTP の URL を証明書に入れるには、このようにフラグを付ける変更が要ります。

`certutil -setreg CA\CRLPublicationURLs +"2:http://ca01.ad.example.com/CertEnroll/%3%8%9.crl"`（フラグ `2` は発行証明書の CDP 拡張に含める指定）を実行して `certsvc` を再起動すると、[画面57-19c](#ch57-screen-verify-50-12-c)のように 5行目に HTTP の URL が増え、`Include in the CDP extension of issued certificates` にチェックが入ります。

変更前後に 1枚ずつ発行した証明書の CDP 拡張を並べた[画面57-19d](#ch57-screen-verify-50-12-d)では、変更前の証明書には LDAP の URL 1件だけが入っており、変更後の証明書にだけ LDAP と HTTP の両方の URL が入っています。CA の設定変更は変更後に新規発行・更新された証明書にしか反映されず、既発行証明書の拡張は書き換わらないため、古い取得先は依存する証明書がなくなるまで維持します[[33]](#ch57-ref-33)。

<a id="ch57-screen-verify-50-13-a-section" name="ch57-screen-verify-50-13-a-section"></a>

#### 4.7.3 pkiview.msc による公開先の検証

Enterprise PKI（`pkiview.msc`）を開き、IIS（`W3SVC`）を一時停止・再開したときにどの公開先行だけが `Error` に変わるかを確認します（役割サービスの境界は[3.1.1節](#ch57-role-services-da233ae)）。CA の AIA と CDP が LDAP のみで、HTTP の公開先が[4.7.1節](#ch57-screen-verify-50-11-a-section)で追加した OCSP URL だけの状態（[4.7.2節](#ch57-screen-verify-50-12-a-section)で追加した HTTP CDP は外した状態）で実行し、確認後はただちに `Start-Service -Name W3SVC` で再開してください。

```powershell
pkiview.msc
Stop-Service -Name W3SVC
Get-Service -Name W3SVC, certsvc
Start-Service -Name W3SVC
Get-Service -Name W3SVC, certsvc
```

<a id="ch57-screen-verify-50-13-a" name="ch57-screen-verify-50-13-a"></a>

![画面57-20a pkiview.msc の正常時](../images/captures/VERIFY-57-13-a.png)

**画面57-20a**　pkiview.msc の正常時

<a id="ch57-screen-verify-50-13-b" name="ch57-screen-verify-50-13-b"></a>

![画面57-20b Web サーバーを止めた後](../images/captures/VERIFY-57-13-b.png)

**画面57-20b**　Web サーバーを止めた後

<a id="ch57-screen-verify-50-13-c" name="ch57-screen-verify-50-13-c"></a>

![画面57-20c W3SVC と certsvc の状態](../images/captures/VERIFY-57-13-c.png)

**画面57-20c**　W3SVC と certsvc の状態

<a id="ch57-screen-verify-50-13-d" name="ch57-screen-verify-50-13-d"></a>

![画面57-20d Web サーバーを開始した後](../images/captures/VERIFY-57-13-d.png)

**画面57-20d**　Web サーバーを開始した後

`pkiview.msc` は、フォレスト内の CA 証明書や CRL に記録された AIA・CDP・OCSP の取得先を順に取得・検証して状態を表示します[[34]](#ch57-ref-34)。HTTP CDP を追加する前の構成では、CA の AIA と CDP（ベース・デルタ）はすべて `ldap:///` で、HTTP を使う公開先は OCSP URL の 1行だけです。正常時の[画面57-20a](#ch57-screen-verify-50-13-a)では、`CA Certificate`、`AIA Location #1`（LDAP）、`CDP Location #1`（LDAP）、`DeltaCRL Location #1`（LDAP）、`OCSP Location #1`（HTTP）の 5行すべてが `OK` となり、CA 証明書の有効期限や各 CRL の次回更新日時が表示されます。

`Stop-Service -Name W3SVC` で IIS を止めて更新すると、[画面57-20b](#ch57-screen-verify-50-13-b)のように HTTP を使う `OCSP Location #1` の Status だけが `Error` に変わり、LDAP を使うほかの 4行は `OK` のまま残ります。[画面57-20c](#ch57-screen-verify-50-13-c)のとおり、この間も CA 本体である `certsvc` は `Running` で `W3SVC` だけが `Stopped` になっており、CA の発行サービス稼働と公開先 Web サーバーの可用性が独立していることが分かります。`Start-Service -Name W3SVC` で再開すると、[画面57-20d](#ch57-screen-verify-50-13-d)のように 5行すべてが `OK` に戻ります。

| `W3SVC`（IIS）の状態 | `certsvc`（CA 本体） | `pkiview.msc` の LDAP 公開先行 | `pkiview.msc` の HTTP（OCSP）行 |
| --- | --- | --- | --- |
| 稼働中（オン・[画面57-20a](#ch57-screen-verify-50-13-a)・[画面57-20d](#ch57-screen-verify-50-13-d)） | `Running` | すべて `OK` | `OK` |
| 停止中（オフ・[画面57-20b](#ch57-screen-verify-50-13-b)・[画面57-20c](#ch57-screen-verify-50-13-c)） | `Running`（影響なし） | すべて `OK` | `Error` に変化 |

<a id="ch57-observe-ca-records" name="ch57-observe-ca-records"></a>

### 4.8 CA の監査記録を有効化前後で確認する

CA の操作監査イベント（[3.2.2節](#ch57-security-audit)）を、監査設定を有効にする前と後で比較して確認します。

<a id="ch57-screen-verify-50-02-a-section" name="ch57-screen-verify-50-02-a-section"></a>

#### 4.8.1 Certification Services の監査を有効にする前と後

CA サーバー（`ca01`）で OS の監査ポリシーと CA の `AuditFilter` を有効化し、試験用の証明書要求と失効を行って Security イベント `4886`・`4887`・`4870` の記録を確認してください。状態を変える操作（監査変更、`certsvc` 再起動、試験証明書の失効）を含むため、CA 管理者およびローカル管理者権限のもとで検証環境に限定して実行し、変更前の監査設定は控えておいてください。この手順で失効させる証明書は、理由が既定の `Unspecified` のため解除できません。

```powershell
# 変更前の OS 監査ポリシーと CA\AuditFilter を保存する
auditpol /backup /file:.\audit-before.csv
$caName     = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\CertSvc\Configuration').Active
$caRegPath  = "HKLM:\SYSTEM\CurrentControlSet\Services\CertSvc\Configuration\$caName"
$origFilter = (Get-ItemProperty -Path $caRegPath -Name AuditFilter -ErrorAction SilentlyContinue).AuditFilter
auditpol /get /subcategory:"Certification Services"
certutil -getreg CA\AuditFilter

auditpol /set /subcategory:"Certification Services" /success:enable /failure:enable
certutil -setreg CA\AuditFilter 127
Restart-Service -Name certsvc
```

続いてメンバーサーバー（`srv01`）の管理者 PowerShell で `Machine` テンプレートの証明書を試験申請し、返ったシリアル番号を控えてください。

```powershell
$r = Get-Certificate -Template Machine -CertStoreLocation Cert:\LocalMachine\My
$r.Certificate | Select-Object SerialNumber, Thumbprint
```

CA サーバー（`ca01`）の管理者 PowerShell に戻り、取得したシリアル番号を指定して失効させてから Security ログを照会し、確認後に元の監査設定へ戻してください。

```powershell
$serial = '<srv01 で控えた SerialNumber>'
certutil -revoke $serial
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4886,4887,4870} -MaxEvents 5 | Format-List TimeCreated, Id, Message

# 確認後は保存した変更前の設定へ戻す
auditpol /restore /file:.\audit-before.csv
if ($null -ne $origFilter) { certutil -setreg CA\AuditFilter $origFilter } else { certutil -delreg CA\AuditFilter }
Restart-Service -Name certsvc
Remove-Item .\audit-before.csv -ErrorAction SilentlyContinue
```

<a id="ch57-screen-verify-50-02-a" name="ch57-screen-verify-50-02-a"></a>

![画面57-21a Certification Services の監査を有効にする前と後](../images/captures/VERIFY-57-02-a.png)

**画面57-21a**　Certification Services の監査を有効にする前と後

<a id="ch57-screen-verify-50-02-b" name="ch57-screen-verify-50-02-b"></a>

![画面57-21b イベントビューアーで見た Security ログの証明書監査イベント（4886・4887・4870）一覧](../images/captures/VERIFY-57-02-b.png)

**画面57-21b**　イベントビューアーで見た Security ログの証明書監査イベント（4886・4887・4870）一覧

<a id="ch57-screen-verify-50-02-b-prop" name="ch57-screen-verify-50-02-b-prop"></a>

![画面57-21c イベントビューアーで見たイベント 4887 のプロパティ（証明書発行・全般タブ）](../images/captures/VERIFY-57-02-b-prop.png)

**画面57-21c**　イベントビューアーで見たイベント 4887 のプロパティ（証明書発行・全般タブ）

<a id="ch57-screen-verify-50-02-c" name="ch57-screen-verify-50-02-c"></a>

![画面57-21d イベントビューアーで見たイベント 4870 のプロパティ（証明書失効・全般タブ）](../images/captures/VERIFY-57-02-c.png)

**画面57-21d**　イベントビューアーで見たイベント 4870 のプロパティ（証明書失効・全般タブ）

<a id="ch57-screen-verify-50-02-d" name="ch57-screen-verify-50-02-d"></a>

![画面57-21e Revoked Certificates の失効した申請（Request ID 68）](../images/captures/VERIFY-57-02-d.png)

**画面57-21e**　Revoked Certificates の失効した申請（Request ID 68）

[画面57-21a](#ch57-screen-verify-50-02-a)は、管理者の PowerShell で `auditpol /get /subcategory:"Certification Services"` と `certutil -getreg CA\AuditFilter` を有効化の前後で並べた結果です。変更前は `No Auditing` で、`AuditFilter` は `ERROR_FILE_NOT_FOUND`（値なし）です。`auditpol /set`、`certutil -setreg CA\AuditFilter 127`（全操作を監査する値 `0x7F`[[41]](#ch57-ref-41)）、`Restart-Service -Name certsvc` を実行した後は、`Success and Failure` と `REG_DWORD = 7f (127)` に変わります。実運用では OS 側の監査ポリシーを GPO で配布して維持します。

この状態でメンバーサーバー（`srv01`）のコンピューターアカウントから `Machine` テンプレートの証明書を要求し、`certutil -revoke` で失効させて CA の Security ログをイベントビューアーで確認すると、[画面57-21b](#ch57-screen-verify-50-02-b)のように新しい順に `4870` → `4887` → `4886` が並びます。個別のプロパティ（［全般］タブ）を開いたものが[画面57-21c](#ch57-screen-verify-50-02-b-prop)（`4887`）と[画面57-21d](#ch57-screen-verify-50-02-c)（`4870`）です。`4870`（`18:02:28`）は失効イベントで、`Reason: 0` の記録です。`4887`（`18:01:12`）は承認と発行のイベントで、`Request ID: 68`・呼び出し元のメンバーサーバー機械アカウント・`Disposition: 3`・`Certificate Template: Machine` が入ります。`4886`（同じ `18:01:12`）は申請受付イベントで、同じ `Request ID: 68`・`Requested Template: Machine`・`Process: powershell.exe` が残ります。`Machine` テンプレートは申請側にサブジェクトを指定させないため、`4886` の `Subject from CSR` は空欄です。発行後の `4887` にある `Certificate Subject` と `Certificate SAN` には、CA が AD DS のコンピューター情報から構築した FQDN が入ります。`4886` と `4887` はともに `Authentication Service: Kerberos`、`DCOMorRPC: DCOM` であり、申請が Kerberos 認証の DCOM 経路で届いたことが確認できます（[3.1.3節](#ch57-role-services-dff3bae)、[4.10.1節](#ch57-screen-verify-50-14-a-section)）。

同じ `Request ID 68` は、`certsrv.msc` の `Revoked Certificates` にも並びます。[画面57-21e](#ch57-screen-verify-50-02-d)では `Revocation Date` が `2026/11/15 18:02`、`Revocation Reason` が `Unspecified` です。Security ログの `4870`（`18:02:28`、`Reason: 0`）と CA コンソールの失効一覧が同じ申請を指していることが確認できます。

イベントビューアー（`eventvwr.msc`）でこれらの監査記録を見るには、CA サーバー上で **Windows Logs** → **Security**（Windows ログ → セキュリティ）を開き、右ペインの **Filter Current Log...**（現在のログをフィルター）の XML タブ（または PowerShell の `Get-WinEvent -FilterXPath`）に次の XPath 1.0 式を指定します（必要に応じ `4888, 4889, 4868, 4898, 4899` も加えます）。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[(EventID=4886 or EventID=4887 or EventID=4870)]]
```

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `4886` | `Security` | `Microsoft-Windows-Security-Auditing` | `Request ID`、申請元アカウント、`Requested Template`、認証方式（`Kerberos` など）、`DCOMorRPC` | CA がどの主体・経路から証明書申請を受け付けたか |
| `4887` | `Security` | `Microsoft-Windows-Security-Auditing` | 同じ `Request ID`、`Disposition`、`Certificate Template`、発行した `Certificate Subject`・`SAN` | CA が申請を承認して証明書を発行した事実と確定した名前 |
| `4888` / `4868` / `4889` | `Security` | `Microsoft-Windows-Security-Auditing` | `Request ID`、拒否理由または保留状態への移行 | CA が要求を拒否（`4888`）、証明書マネージャーが保留申請を拒否（`4868`）、または管理者承認待ちの保留へ移行（`4889`）した経緯 |
| `4870` | `Security` | `Microsoft-Windows-Security-Auditing` | 失効させた証明書のシリアル番号、操作者、`Reason` コード（`0`＝Unspecified など） | だれがいつどの理由で証明書を失効させたか |
| `4898` / `4899` | `Security` | `Microsoft-Windows-Security-Auditing` | テンプレートの読み込み（`4898`）や更新（`4899`） | CA がどのテンプレート定義を読み込んでいたか |

監査設定のオン／オフによる記録の違いは次のとおりです。確認後は、コード末尾の手順で元の `auditpol` と `CA\AuditFilter` に戻し、`Restart-Service -Name certsvc` を実行してください。

| OS 監査（Certification Services） | `CA\AuditFilter` | 申請・発行・失効時の Security ログ |
| --- | --- | --- |
| `No Auditing`（オフ） | 未設定（オフ・[画面57-21a](#ch57-screen-verify-50-02-a)上段） | `4886`・`4887`・`4870` は記録されない（0件） |
| 片方だけ有効（または `certsvc` 未再起動） | 片方のみ設定 | 監査イベントは生成されない |
| `Success and Failure`（オン） | `127`（`0x7F`・オン＋`certsvc` 再起動済み） | 受付 `4886`、発行 `4887`、失効 `4870` がすべて記録される（[画面57-21b](#ch57-screen-verify-50-02-b)・[画面57-21d](#ch57-screen-verify-50-02-c)） |

<a id="ch57-ca-records-4a1f62c" name="ch57-ca-records-4a1f62c"></a>

### 4.9 申請から失効までの CA の記録を確認する

CA データベース（`certutil -view`）に残る申請履歴・状態（`Disposition`）・3種類の識別子（[3.1.2節](#ch57-role-services-d94f0ff)、[3.2.1節](#ch57-ca-records-fb1990b)、[3.2.2節](#ch57-security-audit)）を確かめます。

申請が提出されてから失効情報が公開されるまでの状態遷移を[図57-18](#figure-57-certificate-services-02)に示します。

<a id="figure-57-certificate-services-02" name="figure-57-certificate-services-02"></a>

![図57-18 申請の状態と失効情報の公開までの流れ](../images/57-certificate-services-02.png)

**図57-18**　申請の状態と失効情報の公開までの流れ

[図57-18](#figure-57-certificate-services-02)のとおり、申請の提出、保留、発行済み、失効の登録、失効情報の公開は、別々の段階です。提出された申請は CA の審査で発行・保留・拒否に分かれ、保留になった申請は CA 管理者が承認して初めて発行されます。失効を登録できるのは発行済みの証明書に限られ、その後に失効情報の公開が続きます。段階は1回の通信や1つのトランザクションでは完結せず、特に失効の登録から公開・利用側の取得までには時間差が生じます。

管理記録には、申請の入力、CA の決定、発行後の失効を追うためのフィールドがあります。監査では次の群に分けて読みます。[[1]](#ch57-ref-1)[[11]](#ch57-ref-11)

CA のデータベースとログは既定で `%SystemRoot%\System32\CertLog` に置かれます。稼働中の CA のデータベースとログの位置は、CA 上で `certutil -databaselocations` またはレジストリ（[3.2.5節](#ch57-observe-ca-db-templates)）で照会します[[36]](#ch57-ref-36)。CA のデータベースに残るのは CA 側の申請受付・発行処理の記録であり、クライアント側のチェーン構築や失効検証の過程を調べるときはクライアントの `Microsoft-Windows-CAPI2/Operational` ログを確認します。

| 群 | 代表的な記録 | 読み方 |
|---|---|---|
| 識別 | RequestID、SerialNumber、CertificateHash | 申請単位、CA 内証明書単位、証明書内容単位を区別 |
| 入力 | RawRequest、RequestType、RequestAttributes | 申請形式と要求値を復元する手掛かり |
| 主体 | RequesterName、CallerName | 代理申請や中継の有無を調べる |
| 状態 | Disposition、DispositionMessage、StatusCode | 発行、保留、拒否と失敗理由を区別 |
| 時刻 | SubmittedWhen、ResolvedWhen、NotBefore、NotAfter | 提出、決定、証明書有効期間を区別 |
| 失効 | RevokedWhen、RevokedEffectiveWhen、RevokedReason | 登録時刻、効力時刻、理由を区別 |
| 発行内容 | RawCertificate、CertificateTemplate、EKU、公開鍵、名前 | 完成した証明書を申請と照合する |
| 更新・回復 | RawOldCertificate、RawArchivedKey、KeyRecoveryHashes | 旧証明書や明示的アーカイブがある場合のみ解釈 |

```powershell
certutil -view -out 'RequestId,RequesterName,CallerName,Disposition,DispositionMessage,SubmittedWhen,ResolvedWhen' csv
certutil -view -restrict 'RequestId=13' -out 'RequestId,SerialNumber,CertificateHash,CertificateTemplate,NotBefore,NotAfter'
certutil -view -restrict 'RequestId=9' -out 'RequestId,Disposition,RevokedWhen,RevokedEffectiveWhen,RevokedReason'
```

<a id="ch57-screen-verify-50-03-a" name="ch57-screen-verify-50-03-a"></a>

![画面57-22a certutil -view の csv 出力（申請ごとの状態）](../images/captures/VERIFY-57-03-a.png)

**画面57-22a**　certutil -view の csv 出力（申請ごとの状態）

<a id="ch57-screen-verify-50-03-b" name="ch57-screen-verify-50-03-b"></a>

![画面57-22b certutil -view -restrict で読む 2件の記録](../images/captures/VERIFY-57-03-b.png)

**画面57-22b**　certutil -view -restrict で読む 2件の記録

<a id="ch57-screen-verify-50-03-c" name="ch57-screen-verify-50-03-c"></a>

![画面57-22c 証明書の詳細（Serial number）](../images/captures/VERIFY-57-03-c.png)

**画面57-22c**　証明書の詳細（Serial number）

<a id="ch57-screen-verify-50-03-d" name="ch57-screen-verify-50-03-d"></a>

![画面57-22d 証明書の詳細（Thumbprint）](../images/captures/VERIFY-57-03-d.png)

**画面57-22d**　証明書の詳細（Thumbprint）

CA で `certutil -view` を CSV 形式で実行すると、[画面57-22a](#ch57-screen-verify-50-03-a)のように申請ごとの行が出力されます。`Disposition` 列では、ID `1` が `15 -- CA Cert`（CA 自身の証明書）、ID `2`〜`5`・`10`・`13` が `20 -- Issued`、ID `9`・`12` が `21 -- Revoked`、ID `11` が `31 -- Denied`、ID `14`〜`16` が `9 -- Pending`（`Taken Under Submission`）です。`DispositionMessage` 列には状態遷移の経緯が残り、ID `10` の `Resubmitted by` は保留申請の承認、ID `13` の `Unrevoked by` は `Certificate Hold` の解除、ID `2`・`5` の `Could not publish Certificate.` は発行完了後の公開失敗（3.1.2節）を表します。

`RequestId=13`（発行済み）と `RequestId=9`（失効済み）を `-restrict` で絞った[画面57-22b](#ch57-screen-verify-50-03-b)では、ID `13` に `SerialNumber`、`CertificateHash`（空白区切りの拇印）、および OID（`1.3.6.1.4.1.311.21.8...`）で記録された `CertificateTemplate`[[40]](#ch57-ref-40) が表示され、ID `9` に `Revocation Date`・`Effective Revocation Date`・`Revocation Reason: 0 -- Reason: Unspecified` が表示されます。`Issued Certificates` から ID `13` の証明書を開いた[画面57-22c](#ch57-screen-verify-50-03-c)・[画面57-22d](#ch57-screen-verify-50-03-d)の `Serial number` と `Thumbprint` は、[画面57-22b](#ch57-screen-verify-50-03-b)の `SerialNumber` と `CertificateHash` に一致します。申請 ID（CA 内部の追跡番号）、発行者と組で使うシリアル番号（TLS や CRL の識別子）、および証明書全体のハッシュである拇印（Thumbprint）は、それぞれ用途の異なる 3つの識別子です。また、登録エージェント、NDES、CES 更新専用モードを通した申請では `RequesterName` と `CallerName` が意図的に分かれるため、登録経路と署名者を合わせて評価します。

<a id="ch57-observe-transport-permissions" name="ch57-observe-transport-permissions"></a>

### 4.10 証明書の申請に使われた通信を確認する

ドメイン参加クライアントからエンタープライズ CA へ `certreq -submit` で直接申請したときのパケットを取得し、TCP 135 での DCOM オブジェクト生成と動的 RPC ポートでの申請送信、およびパケット保護レベル（[3.3.1節](#ch57-transport-permissions-6b9871e)、[3.5節](#ch57-settings-limits)）を確認します。`pktmon` によるキャプチャと試験発行を行うため、管理者権限で実行し、確認後は `pktmon stop` と `pktmon filter remove` で解除してください。

<a id="ch57-screen-verify-50-14-a-section" name="ch57-screen-verify-50-14-a-section"></a>

#### 4.10.1 申請時のパケット一覧（TCP 135 と RemoteCreateInstance）

昇格した PowerShell からコンピューター文脈で `Machine` テンプレートの証明書を申請し（`certreq -new -machine` と `certreq -submit -adminforcemachine`）、その通信を `pktmon` で記録して標準の `tshark` コマンドで TCP `135` の接続、DCOM の応答、動的ポートの会話を抽出してください。[画面57-23a](#ch57-screen-verify-50-14-a)〜[画面57-23d](#ch57-screen-verify-50-14-d)では、この通信から抽出した結果を示します（フレーム番号や動的ポート番号は実行するたびに変わるため、手元のキャプチャ結果に合わせて読み替えてください）。

```powershell
# クライアント client01 から CA ca01.ad.example.com への申請をキャプチャ
$caIp = (Resolve-DnsName ca01.ad.example.com -Type A).IPAddress
@"
[Version]
Signature = "`$Windows NT`$"
[NewRequest]
Subject = "CN=client01.ad.example.com"
KeyLength = 2048
MachineKeySet = true
[RequestAttributes]
CertificateTemplate = Machine
"@ | Set-Content -Path .\request.inf -Encoding ASCII

pktmon filter add CaRpc -i $caIp
pktmon start --capture --pkt-size 0 --file-name "$env:TEMP\ca-enroll.etl"

certreq -new -machine .\request.inf .\request2.req
certreq -submit -adminforcemachine -config "ca01.ad.example.com\AD-CA01-CA" .\request2.req .\client01.cer

pktmon stop
pktmon etl2pcap "$env:TEMP\ca-enroll.etl" --out "$env:TEMP\ca-enroll.pcapng"
pktmon filter remove

# 申請パケット一覧、RemoteCreateInstance 応答（例：フレーム 10）、ICertRequestD2 要求（例：フレーム 28）、動的ポート（例：60471）の会話を標準の tshark で確認
tshark -r "$env:TEMP\ca-enroll.pcapng" -Y "ip.addr == $caIp && (tcp.port == 135 || dcerpc)"
tshark -r "$env:TEMP\ca-enroll.pcapng" -Y "frame.number==10" -V | Select-String 'Frame 10:|Operation|IID: ICertRequestD|StringBinding|SecurityBinding'
tshark -r "$env:TEMP\ca-enroll.pcapng" -Y "frame.number==28" -V | Select-String 'Frame 28:|Opnum|Auth type|Auth level'
tshark -r "$env:TEMP\ca-enroll.pcapng" -q -z conv,tcp
tshark -r "$env:TEMP\ca-enroll.pcapng" -Y "tcp.port == 60471" | Select-Object -First 14

# 確認後に一時ファイルを削除する
Remove-Item .\request.inf, .\request2.req, .\client01.cer, "$env:TEMP\ca-enroll.etl", "$env:TEMP\ca-enroll.pcapng" -ErrorAction SilentlyContinue
```

<a id="ch57-screen-verify-50-14-a" name="ch57-screen-verify-50-14-a"></a>

![画面57-23a 申請時のパケット一覧（TCP 135 と RemoteCreateInstance）](../images/captures/VERIFY-57-14-a.png)

**画面57-23a**　申請時のパケット一覧（TCP 135 と RemoteCreateInstance）

<a id="ch57-screen-verify-50-14-b" name="ch57-screen-verify-50-14-b"></a>

![画面57-23b RemoteCreateInstance の応答（ICertRequestD と動的ポート）](../images/captures/VERIFY-57-14-b.png)

**画面57-23b**　RemoteCreateInstance の応答（ICertRequestD と動的ポート）

<a id="ch57-screen-verify-50-14-c" name="ch57-screen-verify-50-14-c"></a>

![画面57-23c ICertRequestD2 の Request と TCP の会話](../images/captures/VERIFY-57-14-c.png)

**画面57-23c**　ICertRequestD2 の Request と TCP の会話

<a id="ch57-screen-verify-50-14-d" name="ch57-screen-verify-50-14-d"></a>

![画面57-23d 動的ポートへの接続](../images/captures/VERIFY-57-14-d.png)

**画面57-23d**　動的ポートへの接続

[画面57-23a](#ch57-screen-verify-50-14-a)では、クライアントから CA の TCP `135` への接続後に `ISystemActivator` の Bind と `RemoteCreateInstance` の要求・応答が続き、EPM（`epm`）の `Map` 要求は発生していません。[画面57-23b](#ch57-screen-verify-50-14-b)はフレーム 10（`RemoteCreateInstance` 応答）の詳細で、IID が `ICertRequestD (d99e6e70-fc88-11d0-b498-00a0c90312f3)`、String Binding に動的ポート `60471`（既定範囲 `49152–65535` 内）が返されています。[画面57-23d](#ch57-screen-verify-50-14-d)は、その動的ポート `60471` へ別の TCP 接続（`49557 -> 60471`）が張られ、`IRemUnknown2` の Bind と `ICertRequestD2` の `Alter_context` が進む様子です。

[画面57-23c](#ch57-screen-verify-50-14-c)は申請本体を運ぶ `ICertRequestD2` への呼び出しで、Wireshark は `Request`（`Opnum: 6`）と表示しています。この呼び出しでは `Auth type` が `SPNEGO (9)`、`Auth level` が `Packet privacy (6)`（署名および暗号化）になっています。下部の `Conversations (TCP)` は `135` 番（11 フレーム）と動的ポート `60471` 番（23 フレーム）の 2本だけで、TCP `445`（SMB）や HTTPS は使われていません。内部クライアントからの直接申請が TCP `135` と動的 RPC ポートの二段階で進み、`Packet privacy` で保護されていることが確認できます。

<a id="ch57-certificate-diagnostics" name="ch57-certificate-diagnostics"></a>

### 4.11 証明書の発行や検証が止まった段階を確認する

ここまでの各段階のいずれかで処理が止まると、証明書は認証や暗号化に使えません。止まった段階によって、最初に保全する記録と、読むべき証明書ストアや失効の検証結果が異なります。

<a id="ch57-certificate-diagnostics-a0d2a01" name="ch57-certificate-diagnostics-a0d2a01"></a>

#### 4.11.1 段階ごとに確かめる記録

証明書を使えない原因は発行前だけにあるとは限りません。鍵生成、ポリシー取得、認証された申請提出、CA 審査、発行、結果取得、ストア導入、秘密鍵使用、チェーン・失効確認、アカウント対応付け、アプリケーション認可の各段階で、確かめる記録があります。CA コンソールの発行件数は発行の段階を示しますが、そこから先の失敗は別の記録に現れます。症状が出た段階と最初に見る記録を[図57-19](#figure-57-certificate-services-20)に示します。

<a id="figure-57-certificate-services-20" name="figure-57-certificate-services-20"></a>

![図57-19 証明書が使えないときに調べる段階と記録](../images/57-certificate-services-20.png)

**図57-19**　証明書が使えないときに調べる段階と記録

[図57-19](#figure-57-certificate-services-20)の切り分け手順では、証明書が使えないときに①から⑥まで処理の順に止まった段階を見極め、その段階に対応する記録を最初に確認します。たとえば②で止まった場合は、CA コンソールの発行件数ではなく Request ID と Disposition、実際の呼び出し元、CA の ACL を確認します。④から⑥で止まった証明書は CA 側ではすでに発行済みであるため、発行件数だけを見ても原因は分かりません。症状ごとの証拠と切り分けの詳細は、次の表に示します。

| 症状 | 最初に保全する証拠 | 主な切り分け |
|---|---|---|
| テンプレートが見えない | クライアント文脈、ポリシー取得先、テンプレート ACL | 申請者の Read/Enroll（自動時は Autoenroll）、公開 CA、互換性、[AD 複製](../GLOSSARY.md#term-ad-replication) |
| CA でテンプレートを読み込めない／0x80094800 | 発行 CA コンピューターアカウント、テンプレート ACL、CA 起動時と拒否時の記録 | CA 自身のテンプレート Read 欠落、発行一覧、識別・バージョンを区別して確認 |
| 申請が拒否される | Request ID、Disposition、申請本文、実際の CA 呼び出し元、CA セキュリティ ACL | 呼び出し元の CA-level Enroll と申請者のテンプレート Enroll を別々に確認し、用途、名前、署名を調査 |
| 保留が解消しない | CA と Request ID、承認状態 | 承認未実施と結果再取得失敗を区別 |
| 証明書はあるが使えない | ストア範囲、Thumbprint、HasPrivateKey、実行主体 | 鍵アクセス、EKU、選択、プロバイダー |
| 一部ネットワークだけ失敗 | 証明書内 URL、DNS、取得ログ、時間 | AIA/CDP/OCSP、プロキシ、期限、キャッシュ |
| ログオンだけ失敗 | 実際の DC、KDC イベント、証明書 SID | 強いマッピング、アカウント状態、信頼用途 |
| CA 移行後に失効公開失敗 | 新旧公開先、CA コンピューター SID、ACL | 書き込み権、旧 URL、旧鍵世代 |

ACL 関連の失敗では申請者、中継サービス、発行 CA の三主体と、テンプレート ACL・CA セキュリティ ACL の2つの対象が関わります。KB283218 は CA のテンプレート Read 欠落時の例として、テンプレート読込の警告77 や要求拒否の警告53 を示します。エラー名だけでは原因を決められないため、イベント本文、発行者、OS と更新プログラムの版を突き合わせます。CA-level Enroll の欠落は別の権限条件で、拒否のときに返るエラーは条件ごとに異なります。登録権の確認では、一般利用者に Manage CA や Issue and Manage Certificates を与えずに、テンプレートと CA の ACL を調べます。[[28]](#ch57-ref-28)[[29]](#ch57-ref-29)

CA データベース、OS の Application/System/Security ログ、Certificates 関連のクライアントイベント、IIS 要求ログ、CAPI2 Operational ログは、それぞれ異なる段階を記録します。詳細監査は設定されていなければ記録されず、過去に遡って生成できません。CA の監査のイベントが出ないときは、CA の監査フィルター、変更後の certsvc の再起動、OS の監査ポリシー、ローカルの Security ログを順に確かめます[[41]](#ch57-ref-41)。`certsrv.log`、`certutil.log`、`certmmc.log` は Windows Server 2003 世代の診断で使われたログで、現行のサーバーに存在するとは限りません。[[1]](#ch57-ref-1)[[18]](#ch57-ref-18)[[19]](#ch57-ref-19)

続いて、通信の遮断による申請失敗と手動再試行で CA に残る記録の違いを、クライアント 1台とエンタープライズルート CA 1台で確かめます。クライアントにはテンプレートの Enroll 権限があり、CA の監査ポリシーは `No Auditing`、`AuditFilter` は未設定の状態です。

クライアントから CA のアドレスへの送信だけを一時的に遮断し、SYSTEM のコンピューター文脈で申請を実行したあと、遮断を解除して同じコマンドをもう一度実行します。対象 CA とテンプレートを明示しているため、別の CA に申請先が切り替わる例ではありません。

通信の遮断と証明書の発行は、影響範囲と復旧方法を決めた検証環境で行ってください。遮断中は、そのクライアントから対象 CA へのほかの通信も失敗します。発行にはテンプレートの登録権限が必要で、成功すると CA に申請履歴が残り、クライアントには証明書と秘密鍵が作成されます。遮断規則を取り除いて通信を戻しても、発行された証明書、クライアントの秘密鍵、CA の発行履歴は残ります。証明書の削除と失効は、別に行ってください。

```powershell
# 検証環境で CA への送信を一時遮断して失敗を記録し、直後に遮断規則を削除して再実行する例
$caIp  = (Resolve-DnsName ca01.ad.example.com -Type A).IPAddress
$start = Get-Date
New-NetFirewallRule -Name 'TempBlockCA' -Direction Outbound -RemoteAddress $caIp -Action Block | Out-Null
try {
    certreq.exe -q -enroll -machine -config "ca01.ad.example.com\AD-CA01-CA" Machine
} finally {
    Remove-NetFirewallRule -Name 'TempBlockCA' -ErrorAction SilentlyContinue
}
$end = Get-Date
# 遮断解除後の再実行（成功して新しい RequestId が返る）
certreq.exe -q -enroll -machine -config "ca01.ad.example.com\AD-CA01-CA" Machine
```

最初の実行（`2026-11-24 12:09:25`）は `0x800706ba`（RPC サーバーを利用できない）で失敗します。イベントビューアー（`eventvwr.msc`）でクライアント側の失敗を追うときは、次のログを確認します。

- **Windows Logs** → **Application**（Windows ログ → アプリケーション。ソース `Microsoft-Windows-CertificateServicesClient-CertEnroll` で絞り込み）
- **Applications and Services Logs**（アプリケーションとサービスログ）→ **Microsoft** → **Windows** → **CertificateServicesClient-Lifecycle-System**（または **CertificateServicesClient-Lifecycle-User**）→ **Operational**
- チェーン・失効検証用の **Applications and Services Logs** → **Microsoft** → **Windows** → **CAPI2** → **Operational**。既定は無効なので、右クリックメニューの **Enable Log**（ログの有効化）でオンにして再現し、調査後は無効へ戻してください。

PowerShell で `Application` ログからイベント `82` と `13` を抜き出したものが[画面57-24a](#ch57-screen-verify-50-21-a)です。イベント中のエラーコードは原因の手がかりになりますが、コードだけで通信が遮断された箇所までは特定できません。

```powershell
# 失敗した申請の時刻（$start〜$end）に絞って CertEnroll のイベントを取り出す
Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Microsoft-Windows-CertificateServicesClient-CertEnroll'; Id=82,13; StartTime=$start; EndTime=$end} |
    Select-Object TimeCreated, Id, @{Name='Error';Expression={
        $xml = [xml]$_.ToXml()
        ($xml.Event.EventData.Data | ForEach-Object { if ($_ -is [string]) { $_ } else { $_.'#text' } } | Where-Object { $_ -match '0x[0-9a-fA-F]{8}' } | Select-Object -First 1)
    }} | Format-Table -AutoSize
```

<a id="ch57-screen-verify-50-21-a" name="ch57-screen-verify-50-21-a"></a>

![画面57-24a イベントビューアーで見た申請失敗時のクライアントのイベント（CertEnroll 13・82）一覧](../images/captures/VERIFY-57-21-a.png)

**画面57-24a**　イベントビューアーで見た申請失敗時のクライアントのイベント（CertEnroll 13・82）一覧

<a id="ch57-screen-verify-50-21-a-prop" name="ch57-screen-verify-50-21-a-prop"></a>

![画面57-24b イベントビューアーで見た CertEnroll イベントのプロパティ（全般タブ）](../images/captures/VERIFY-57-21-a-prop.png)

**画面57-24b**　イベントビューアーで見た CertEnroll イベントのプロパティ（全般タブ）

クライアント側の `Application` ログで `CertEnroll` のイベント `13`・`82` を絞り込む XPath 1.0 式（イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` 共通）は次のとおりです。

```xml
*[System[Provider[@Name='Microsoft-Windows-CertificateServicesClient-CertEnroll'] and (EventID=13 or EventID=82)]]
```

| イベント ID | ログ名（イベントビューアー上の場所） | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `82` / `13` | `Application` | `Microsoft-Windows-CertificateServicesClient-CertEnroll` | 対象テンプレート、CA 名、失敗時のエラーコード（`0x800706ba`＝RPC 到達不可など） | クライアントの自動登録・手動登録がどのエラーで失敗したか |
| `1001` / `1002` / `1003` / `1004` / `1006` | `CertificateServicesClient-Lifecycle-System`（または `-User`）`/Operational` | `CertificateServicesClient-Lifecycle-System` / `-User` | 証明書のライフサイクルに関する通知（導入、更新、有効期限の接近と超過、削除などに対応する。各 ID の割り当てはイベント本文で確かめる）と拇印 | ストアへの証明書追加・自動更新・期限接近のライフサイクル推移 |
| `11` / `30` / `41` / `53` | `CAPI2/Operational`（要有効化） | `CAPI2` | チェーン構築（`11`）、チェーンポリシー検証（`30`）、失効確認（`41`）、ネットワーク経由の AIA/CDP/OCSP 取得（`53`） | 利用側がどの URL にアクセスしてチェーンや失効検証に失敗したか |

遮断を解除した後の 2回目の実行（`12:09:43`〜`12:09:44`）は正常終了して `RequestId = 109` を返します。CA 上で次のようにその ID を照会すると、申請時刻は `12:09`、状態は `20 -- Issued`、テンプレートは `Machine` です（[画面57-24c](#ch57-screen-verify-50-21-b)）。CA データベースの表示は分単位であるため、この画面だけでは秒単位の処理時間は分かりません。ID `109` は成功した 2回目の申請に対応します。最初の実行は `0x800706ba`（RPC サーバーを利用できない）で失敗しており、通信の遮断によって CA へ届いていません。

```powershell
# RequestID=109 は 2 回目の certreq -enroll が返した番号に置き換える
certutil -view -restrict 'RequestID=109' -out 'RequestID,Request.SubmittedWhen,Request.Disposition,CertificateTemplate' |
    Select-String 'Issued Request ID:|Request Submission Date:|Request Disposition:|Certificate Template:'
```

<a id="ch57-screen-verify-50-21-b" name="ch57-screen-verify-50-21-b"></a>

![画面57-24c CA データベースの発行済み申請](../images/captures/VERIFY-57-21-b.png)

**画面57-24c**　CA データベースの発行済み申請

この例では、クライアントの個人ストアは実行前に 0件、2回目の成功後に 1件となります。証明書の発行は CA のデータベースに記録を残すため、試験用の証明書や鍵を扱う場合も、発行済みの記録、証明書の有効性、利用側のストアを別々に管理します。

<a id="ch57-certificate-diagnostics-1056be3" name="ch57-certificate-diagnostics-1056be3"></a>

#### 4.11.2 証明書ストアと検証の結果の確認

コンピューターと利用者の個人ストアにある証明書と秘密鍵の状態（[2.8.1節](#ch57-key-and-ca-recovery-cbfb471)）を別々に確認し（[画面57-25a](#ch57-screen-verify-50-15-a)、[画面57-25b](#ch57-screen-verify-50-15-b)）、続いて `certutil -verify -urlfetch` による有効証明書と失効証明書の公開先・検証結果（[2.7.2節](#ch57-ocsp-publication-358432c)）を比較します（[画面57-26a](#ch57-screen-verify-50-16-a)〜[画面57-26f](#ch57-screen-verify-50-16-f)）。ストア参照や `-dump` に対して、`-urlfetch` は証明書内の URL へ通信し、ローカルキャッシュを更新することがあります。失効の比較には、試験用に発行した証明書を失効させて使います。[[18]](#ch57-ref-18)[[20]](#ch57-ref-20)

```powershell
Get-ChildItem -Path Cert:\LocalMachine\My |
    Select-Object Subject, Thumbprint, NotAfter, HasPrivateKey
```

<a id="ch57-screen-verify-50-15-a" name="ch57-screen-verify-50-15-a"></a>

![画面57-25a LocalMachine の個人ストア（HasPrivateKey 付き）](../images/captures/VERIFY-57-15-a.png)

**画面57-25a**　LocalMachine の個人ストア（HasPrivateKey 付き）

調査対象の利用者文脈で、同じ項目をユーザーの個人ストアから表示する確認コマンドは次のとおりです。

```powershell
Get-ChildItem -Path Cert:\CurrentUser\My | Select-Object Subject, Thumbprint, NotAfter, HasPrivateKey
```

<a id="ch57-screen-verify-50-15-b" name="ch57-screen-verify-50-15-b"></a>

![画面57-25b CurrentUser の個人ストア](../images/captures/VERIFY-57-15-b.png)

**画面57-25b**　CurrentUser の個人ストア

メンバーサーバー（`srv01`）で `Cert:\LocalMachine\My` と `Cert:\CurrentUser\My` をそれぞれ表示すると、[画面57-25a](#ch57-screen-verify-50-15-a)と[画面57-25b](#ch57-screen-verify-50-15-b)のようになります。`LocalMachine` のストアには 2枚の証明書（1枚目は `Subject` が空欄で SAN の DNS 名だけで対象を示すテンプレート発行分、2枚目はサーバー FQDN の CN を持つ発行分）があり、どちらも `HasPrivateKey` が `True` です。`CurrentUser` のストアにはコマンドを実行したドメインユーザーの証明書が 1枚あり、`LocalMachine` ストアとは別の拇印（`Thumbprint`）を持ちます。同じ端末でも、どのストアの文脈を読むかで一覧は異なります。また、`HasPrivateKey` が `True` でも、サービスの実行アカウントに秘密鍵の読取・署名権限があるとは限りません（[2.8.1節](#ch57-key-and-ca-recovery-cbfb471)）。

```powershell
# メンバー サーバー srv01 の昇格 PowerShell（CA 管理者兼 WebServer の Enroll 権を持つ Domain Admins 文脈）で実行
# 4.7.1節の OCSP URL 追加後に WebServer テンプレートで 2 枚（web01.cer・web02.cer）を発行する
foreach ($name in 'web01', 'web02') {
    @"
[Version]
Signature = "`$Windows NT`$"
[NewRequest]
Subject = "CN=$name.ad.example.com"
KeyLength = 2048
MachineKeySet = true
[RequestAttributes]
CertificateTemplate = WebServer
"@ | Set-Content -Path ".\$name.inf" -Encoding ASCII
    certreq -new ".\$name.inf" ".\$name.req"
    certreq -submit -config "ca01.ad.example.com\AD-CA01-CA" ".\$name.req" ".\$name.cer"
}
# web02.cer を Key Compromise (1) で失効させて CRL を公開し、Online Responder（ca01）に最新 CRL を再読込させる
$revSerial = (New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 (Resolve-Path '.\web02.cer').Path).SerialNumber
certutil -config "ca01.ad.example.com\AD-CA01-CA" -revoke $revSerial 1
certutil -config "ca01.ad.example.com\AD-CA01-CA" -CRL
Invoke-Command -ComputerName ca01.ad.example.com -ScriptBlock { Restart-Service -Name ocspsvc }

certutil -dump .\web01.cer
certutil -verify -urlfetch .\web01.cer
certutil -verify -urlfetch .\web02.cer
Remove-Item .\web01.inf, .\web01.req, .\web01.rsp, .\web02.inf, .\web02.req, .\web02.rsp -ErrorAction SilentlyContinue
```

<a id="ch57-screen-verify-50-16-a" name="ch57-screen-verify-50-16-a"></a>

![画面57-26a 有効な証明書の verify（サブジェクトと AIA）](../images/captures/VERIFY-57-16-a.png)

**画面57-26a**　有効な証明書の verify（サブジェクトと AIA）

<a id="ch57-screen-verify-50-16-b" name="ch57-screen-verify-50-16-b"></a>

![画面57-26b 同（CDP と OCSP）](../images/captures/VERIFY-57-16-b.png)

**画面57-26b**　同（CDP と OCSP）

<a id="ch57-screen-verify-50-16-c" name="ch57-screen-verify-50-16-c"></a>

![画面57-26c 同（結果）](../images/captures/VERIFY-57-16-c.png)

**画面57-26c**　同（結果）

<a id="ch57-screen-verify-50-16-d" name="ch57-screen-verify-50-16-d"></a>

![画面57-26d 失効した証明書の verify（サブジェクトと失効の判定）](../images/captures/VERIFY-57-16-d.png)

**画面57-26d**　失効した証明書の verify（サブジェクトと失効の判定）

<a id="ch57-screen-verify-50-16-e" name="ch57-screen-verify-50-16-e"></a>

![画面57-26e 同（OCSP が Revoked）](../images/captures/VERIFY-57-16-e.png)

**画面57-26e**　同（OCSP が Revoked）

<a id="ch57-screen-verify-50-16-f" name="ch57-screen-verify-50-16-f"></a>

![画面57-26f 同（CRYPT_E_REVOKED）](../images/captures/VERIFY-57-16-f.png)

**画面57-26f**　同（CRYPT_E_REVOKED）

[4.7.1節](#ch57-screen-verify-50-11-a-section)で CA の AIA に OCSP URL を加えた後に `WebServer` テンプレートで発行した 2枚の試験証明書（有効な `web01.cer` と、`Key Compromise` で失効・CRL 公開し Online Responder の CRL 再読込後に検証した `web02.cer`）を `certutil -verify -urlfetch` で比較します。

有効な証明書の出力（[画面57-26a](#ch57-screen-verify-50-16-a)〜[画面57-26c](#ch57-screen-verify-50-16-c)）では、末端証明書の `Certificate AIA` が `Verified "Certificate (0)"`、`Certificate CDP` が `Verified "Base CRL (0b)"` と `Verified "Delta CRL (0b)"`、`Certificate OCSP` が `Verified "OCSP"` となり、末尾に `Leaf certificate revocation check passed` が表示されます。上位の自己署名ルート CA 要素には `No URLs "None"` と表示されます。

失効した証明書の出力（[画面57-26d](#ch57-screen-verify-50-16-d)〜[画面57-26f](#ch57-screen-verify-50-16-f)）では、`Certificate CDP` の欄は CRL の取得・署名検証自体に成功した意味で `Verified` と出ます。一方、`Certificate OCSP` は `Revoked "OCSP"` となり、末尾に `The certificate is revoked. 0x80092010 (-2146885616 CRYPT_E_REVOKED)`、`Leaf certificate is REVOKED (Reason=1)`、`dwErrorStatus=0x4 (CERT_TRUST_IS_REVOKED)` が表示されます。最終行のコマンド終了メッセージ自体は `-verify command completed successfully.` となるため、最終行の定型文ではなく `dwErrorStatus` や `Leaf certificate` の判定行で有効性を判断します。

| 検証対象の証明書 | `Certificate OCSP` の表示 | 判定行・`dwErrorStatus` |
| --- | --- | --- |
| 失効前（有効：`web01.cer`、[画面57-26a](#ch57-screen-verify-50-16-a)〜[画面57-26c](#ch57-screen-verify-50-16-c)） | `Verified "OCSP"` | `Leaf certificate revocation check passed`（エラーなし） |
| 失効＋CRL 公開＋OCSP 再読込後（`web02.cer`、[画面57-26d](#ch57-screen-verify-50-16-d)〜[画面57-26f](#ch57-screen-verify-50-16-f)） | `Revoked "OCSP"` | `CRYPT_E_REVOKED`、`Leaf certificate is REVOKED (Reason=1)`、`dwErrorStatus=0x4 (CERT_TRUST_IS_REVOKED)` |

障害調査では、キャッシュの削除や信頼ルートの追加を先に行うと失敗時の証拠が消えるため、先に状態を保全してから原因を切り分けます。

すべての確認を終え、[4.7.1節](#ch57-screen-verify-50-11-a-section)で検証用に追加した OCSP URL を外すときは、CA サーバー上で `certutil -setreg CA\CACertPublicationURLs -"32:http://ca01.ad.example.com/ocsp"` と `Restart-Service certsvc` を実行し、書き出した `web01.cer`・`web02.cer` を削除してください。

<a id="ch57-screen-verify-57-31-section" name="ch57-screen-verify-57-31-section"></a>

#### 4.11.3 テンプレートの Enroll 権限欠落と CRL 公開先到達不能による検証失敗を確認する

Part A の Security 監査ログ（`4888`・`4887`）の照合は、CA の監査を有効にした状態で行います。[4.8.1節](#ch57-screen-verify-50-02-a-section)の手順で `Audit Certification Services` の成功と失敗、`CA\AuditFilter` の `127`、`certsvc` の再起動を済ませてから進め、確認後は同じ節の手順で元に戻します。OS の監査と `AuditFilter` のどちらか一方だけでは、これらのイベントは記録されません（[3.2.2節](#ch57-security-audit)）。

実運用で起こりやすい 2つの失敗を、原因の前後で比べます。前半（Part A）は証明書テンプレートの `Enroll` 拡張権（`Certificate-Enrollment`、GUID `0e10c968-78fb-11d2-90d4-00c04f79dc55`）が欠落した申請の拒否と、権限付与後の発行成功・CA データベース・Security 監査ログ（イベント `4888`／`4887`）の対応です（[2.3節](#ch57-issuance-flow)、[3.2.2節](#ch57-security-audit)）。後半（Part B）はメンバーサーバー（`srv01`）で URL キャッシュを消去したうえで LDAP CDP 宛て送信（TCP `389`・`3268`）を一時遮断し、`certutil -verify -urlfetch` が `CRYPT_E_REVOCATION_OFFLINE` を返してから規則削除で即座に回復する挙動です（[2.6.1節](#ch57-revocation-crl-01cd144)、[2.7.2節](#ch57-ocsp-publication-358432c)）。

> [!WARNING]
> メンバーサーバー上で DC 宛ての送信 TCP `389`・`3268` を遮断すると、遮断中はそのサーバーからの LDAP 参照やグループポリシー更新なども失敗します。`try / finally` または確認直後の `Remove-NetFirewallRule` で必ず規則を削除してください。

Part A の前に、申請に使う試験用の利用者 `u-ca`（置き場の `OU=Tests` がなければ先に作り、ここで作ったときだけ片付けで削除します）と、`Web Server` を複製した試験用テンプレート `WebTest` を用意します。`u-ca` は自分の資格情報で申請するので、パスワードは画面に表示せずに入力します。複製元に `Web Server` を選ぶのは、申請者が要求の中でサブジェクトを指定でき（`msPKI-Certificate-Name-Flag` = `1`、`CT_FLAG_ENROLLEE_SUPPLIES_SUBJECT`）、CA マネージャーの承認や登録エージェントの署名を求めない（`msPKI-Enrollment-Flag` = `0`、`msPKI-RA-Signature` = `0`）ためです。この設定なら、要求の定義（INF）の `Subject` がそのまま証明書に入ります。CA が既定の動作（要求を保留にせず自動で発行する）のままなら、`Enroll` 権がある申請はすぐに発行されます。

1. ドメインコントローラーで、試験用の利用者を作成します。

   ```powershell
   # ドメイン コントローラー（dc01）：試験用 OU を未作成のときだけ作り、申請に使う試験用の利用者を作成する
   $domainDn = (Get-ADRootDSE).defaultNamingContext
   $testsOu  = "OU=Tests,$domainDn"
   $stateFile = "$env:TEMP\ca-handson-state.xml"
   $createdTestsOu = $false
   if (-not (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$testsOu'")) {
       New-ADOrganizationalUnit -Name 'Tests' -Path $domainDn -ProtectedFromAccidentalDeletion $false
       $createdTestsOu = $true
   }
   # PowerShell を開き直しても片付けで判断できるように、OU を作ったかどうかをファイルに残す
   if (-not (Test-Path $stateFile)) { @{ CreatedTestsOu = $createdTestsOu } | Export-Clixml $stateFile }
   $pw = Read-Host -AsSecureString 'u-ca の初期パスワード（英大文字・小文字・数字・記号を含む値）'
   New-ADUser -Name 'u-ca' -SamAccountName 'u-ca' -Path $testsOu `
       -AccountPassword $pw -Enabled $true
   ```

2. CA サーバーで `certtmpl.msc` を開き、`Web Server` を右クリックして `Duplicate Template` を選びます。
3. `General` タブの `Template display name` に `WebTest` と入力します。`Security` タブでは `u-ca` を追加せず（`Authenticated Users` の `Read` だけが及び、`Enroll` はない状態）、`OK` を選びます。
4. CA サーバーで、テンプレートを CA の発行一覧に加えます。

   ```powershell
   # CA サーバー（ca01）：テンプレートを CA の発行一覧に加える
   certutil -SetCATemplates +WebTest
   ```

5. メンバーサーバーの管理者の PowerShell で作業フォルダーを作り（`New-Item -ItemType Directory -Path 'C:\Temp\CertTest' -Force`）、`runas /user:AD\u-ca powershell.exe` で `u-ca` の PowerShell を開きます。`u-ca` の PowerShell で、要求の定義を2つ作ります。

   ```powershell
   # メンバー サーバー（srv01）の u-ca の PowerShell：作業フォルダーに要求の定義（INF）を作る
   Set-Location 'C:\Temp\CertTest'
   $inf = @(
       '[NewRequest]'
       'Subject = "CN=srv01.ad.example.com"'
       'KeyLength = 2048'
       'Exportable = FALSE'
       'RequestType = PKCS10'
   )
   $inf | Set-Content 'req-a.inf' -Encoding Ascii
   $inf | Set-Content 'req-b.inf' -Encoding Ascii
   ```

準備ができたら、Part A と Part B を次の順に実行します。Part A の申請は `u-ca` の PowerShell で、権限の付与はドメインコントローラーで、監査ログと CA DB の確認は CA サーバーで行います。Part B は、メンバーサーバーの管理者の PowerShell で行います。

```powershell
# Part A-1：メンバー サーバー（srv01）の u-ca の PowerShell で、Enroll 権がない状態で申請する
whoami
certreq -new req-a.inf req-a.req
certreq -submit -attrib CertificateTemplate:WebTest -config "ca01.ad.example.com\AD-CA01-CA" req-a.req req-a.cer
```

```powershell
# Part A 権限付与：ドメイン コントローラー（dc01）で、u-ca にテンプレートの Enroll 拡張権（Certificate-Enrollment）を与え、ACE を確かめる
Import-Module ActiveDirectory
$tpl = 'AD:CN=WebTest,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=ad,DC=example,DC=com'
$sid = (Get-ADUser 'u-ca').SID
$acl = Get-Acl -Path $tpl
$acl.AddAccessRule((New-Object System.DirectoryServices.ActiveDirectoryAccessRule(
    $sid, 'ReadProperty, ExtendedRight', 'Allow', [guid]'0e10c968-78fb-11d2-90d4-00c04f79dc55')))
Set-Acl -Path $tpl -AclObject $acl
(Get-Acl -Path $tpl).Access | Where-Object { $_.IdentityReference -like '*u-ca' }
```

```powershell
# Part A-2：メンバー サーバー（srv01）の u-ca の PowerShell で、同じテンプレートに再申請する
certreq -new req-b.inf req-b.req
certreq -submit -attrib CertificateTemplate:WebTest -config "ca01.ad.example.com\AD-CA01-CA" req-b.req req-b.cer
```

```powershell
# Part A 監査ログと CA DB：CA サーバー（ca01）で Security 監査ログ（4888 / 4887）と CA DB の Disposition（31 / 20）を照合する
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4887,4888} -MaxEvents 10
certutil -view -restrict "RequesterName=AD\U-CA" -out "RequestID,Request.Disposition,Request.DispositionMessage"
```

```powershell
# Part B：メンバー サーバー（srv01）の管理者の PowerShell で URL キャッシュを消去し、LDAP CDP 到達可／遮断／解除後を比較する
Set-Location 'C:\Temp\CertTest'
$cache = "$env:windir\System32\config\systemprofile\AppData\LocalLow\Microsoft\CryptnetUrlCache\*"
Remove-Item $cache -Recurse -Force -ErrorAction SilentlyContinue
certutil -verify -urlfetch req-b.cer | Select-String 'Base CRL|CDP|UNKNOWN|revocation|completed'

# ドメインの名前で登録された A レコードから、DC のアドレスを求める
$dcAddresses = (Resolve-DnsName -Name 'ad.example.com' -Type A).IPAddress
New-NetFirewallRule -DisplayName 'CRLBlock' -Direction Outbound -Action Block `
    -Protocol TCP -RemotePort 389,3268 -RemoteAddress $dcAddresses | Out-Null
try {
    Remove-Item $cache -Recurse -Force -ErrorAction SilentlyContinue
    certutil -verify -urlfetch req-b.cer | Select-String 'Base CRL|CDP|UNKNOWN|revocation|completed'
} finally {
    Remove-NetFirewallRule -DisplayName 'CRLBlock' -ErrorAction SilentlyContinue
}
Remove-Item $cache -Recurse -Force -ErrorAction SilentlyContinue
certutil -verify -urlfetch req-b.cer | Select-String 'Base CRL|CDP|UNKNOWN|revocation|completed'
```

確認を終えたら、作ったものを次の順に削除します。

```powershell
# 後片付け（srv01 の u-ca の PowerShell）：certreq -new が作った要求と鍵を削除する
Get-ChildItem Cert:\CurrentUser\REQUEST | Remove-Item -DeleteKey

# 後片付け（srv01 の管理者の PowerShell）：作業フォルダーを削除する
Set-Location C:\
Remove-Item 'C:\Temp\CertTest' -Recurse -Force

# 後片付け（ca01）：テンプレートを CA の発行一覧から外す
certutil -SetCATemplates -WebTest

# 後片付け（dc01）：テンプレートの定義と試験用の利用者を削除する
Remove-ADObject -Identity 'CN=WebTest,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=ad,DC=example,DC=com' -Confirm:$false
Remove-ADUser -Identity 'u-ca' -Confirm:$false

# 後片付け（dc01）：OU=Tests は、準備で新しく作り、しかも空の場合だけ削除する
$stateFile = "$env:TEMP\ca-handson-state.xml"
$testsOu   = "OU=Tests,$((Get-ADRootDSE).defaultNamingContext)"
if ((Test-Path $stateFile) -and (Import-Clixml $stateFile).CreatedTestsOu -and
    -not (Get-ADObject -SearchBase $testsOu -SearchScope OneLevel -Filter *)) {
    Remove-ADOrganizationalUnit -Identity $testsOu -Confirm:$false
}
Remove-Item $stateFile -ErrorAction SilentlyContinue
```

実行結果を[画面57-27](#ch57-screen-verify-57-31)に示します。

<a id="ch57-screen-verify-57-31" name="ch57-screen-verify-57-31"></a>

![画面57-27 テンプレート Enroll 権限の拒否・発行比較と LDAP CDP 遮断時の失効確認失敗](../images/captures/VERIFY-57-31.png)

**画面57-27**　テンプレート Enroll 権限の拒否・発行比較と LDAP CDP 遮断時の失効確認失敗

[画面57-27](#ch57-screen-verify-57-31)は、Part A でテンプレート `Enroll` 権限の有無による CA 応答、監査ログ、CA DB の違いを示し、Part B で CDP への到達性による失効検証の成否を示します。

| 段階 | 画面の値 | 読み方 |
| --- | --- | --- |
| Part A-1（`Enroll` 権なし・`12:50:36`） | `RequestId: 113`、`Certificate not issued (Denied) Denied by Policy Module`、`0x80094012 (-2146877422 CERTSRV_E_TEMPLATE_DENIED)` | 申請は CA へ到達して Request ID が採番されるが、テンプレートの `Enroll` 権不足によりポリシーモジュールが即座に拒否する |
| Part A 権限付与（`dc01`） | `ReadProperty, ExtendedRight Allow 0e10c968-78fb-11d2-90d4-00c04f79dc55 (Certificate-Enrollment)` | 対象ユーザーへテンプレートの `Enroll` 拡張権（GUID `0e10c968-78fb-11d2-90d4-00c04f79dc55`）を付与した状態 |
| Part A-2（`Enroll` 権付与後・`12:53:39`） | `RequestId: 114`、`Certificate retrieved(Issued) Issued` | 同じテンプレート・同じ申請者でも、`Enroll` 権付与後は直ちに証明書が発行・回収される |
| Part A CA 監査ログと CA DB（`ca01`） | `Id=4888`（`ReqId=113`、`Template=` 空欄）／`113 31 -- Denied`、`Id=4887`（`ReqId=114`、`Template=WebTest`）／`114 20 -- Issued` | 拒否された申請は CA DB に `Disposition 31 -- Denied` と Security イベント `4888`、発行された申請は `Disposition 20 -- Issued` とイベント `4887` として対になって残る |
| Part B-1（LDAP CDP 到達可・`12:55:27`） | `Verified "Base CRL (11)"`、`Leaf certificate revocation check passed` | URL キャッシュを消去した状態でも DC の LDAP CDP から Base CRL を取得し、失効確認に成功する |
| Part B-2（TCP `389,3268` 遮断・`12:55:28`） | `dwErrorStatus = CERT_TRUST_REVOCATION_STATUS_UNKNOWN (0x40)`、`Failed "CDP"`、`0x80092013 (-2146885613 CRYPT_E_REVOCATION_OFFLINE)` | キャッシュを消去した状態で LDAP CDP へ到達できないと、失効サーバーオフライン（`0x80092013`）で失敗する。最終行の `-verify command completed successfully.` に惑わされず `dwErrorStatus` とエラーコードを読む必要がある |
| Part B-3（`CRLBlock` 削除後） | `Verified "Base CRL (11)"`、`Leaf certificate revocation check passed` | 送信遮断規則を削除すれば、再度キャッシュを消去した状態でも検証成功へ戻る |

<a id="ch57-summary" name="ch57-summary"></a>

## まとめ

AD CS では、申請者が鍵を作り、CA がテンプレートと権限に従って発行を判断し、検証側がチェーンと失効情報で証明書を受け入れるかを決めます。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| テンプレートで申請者に Enroll 権を与えただけでは証明書が発行されないのはなぜか | 申請者のテンプレート Read/Enroll に加え、発行 CA のコンピューターアカウントによるテンプレート Read、呼び出し元の CA 登録権（`Request Certificates`）、および `Enrollment Services` の `certificateTemplates` への公開がそれぞれ独立に必要であり、自動登録では端末側の GPO（`AEPolicy`）も必要なためです。 | [2.2 証明書テンプレートと証明書の拡張](#ch57-certificate-templates)、[2.3 申請から発行までの流れ](#ch57-issuance-flow) |
| 自動登録はいつ実行され、代理経路では申請主体と証明書の対象者をどう見分けるか | 自動登録は起動・サインイン時、GPO 更新時、8時間ごとに実行されます[[35]](#ch57-ref-35)[[38]](#ch57-ref-38)[[50]](#ch57-ref-50)。CEP/CES・NDES・登録エージェントでは CA を呼び出す主体と証明書の対象者が分かれるため、`RequesterName`・`CallerName`・テンプレート・署名者を合わせて確認します。なお、2026年10月以降の NDES は独自ポリシーモジュールがない場合に SID を含む要求を既定で拒否します（イベント 59・60）[[42]](#ch57-ref-42)[[44]](#ch57-ref-44)。 | [2.4 登録の経路と証明書の更新](#ch57-enrollment-renewal)、[3.4 2025〜2026年の変更](#ch57-platform-changes) |
| CA の証明書チェーンはどの要素で検証されるか | 検証側はリーフ証明書の AKI と上位 CA 証明書の SKI をたどり、AIA から不足する中間 CA 証明書を取得して、自身の信頼ストアにあるルート CA まで到達できるかを判定します。ドメイン認証では発行元 CA が `NTAuthCertificates` にあることも条件です。 | [2.5 CA の階層と証明書チェーン](#ch57-chain-of-trust)、[3.2 CA と AD DS に残る記録](#ch57-ca-records) |
| 失効の反映が検証側で遅れ、CDP や AIA の旧公開先をすぐに撤去できないのはなぜか | CA データベースへの失効登録、CRL の生成・公開先への反映、Online Responder の CRL 取り込み、検証側のキャッシュ満了が別々の段階で進むためです。また、公開先 URL は発行済み証明書の拡張に埋め込まれており、CA 設定変更は新規発行分にしか反映されません。 | [2.6 失効と CRL](#ch57-revocation-crl)、[2.7 OCSP と失効情報の公開先](#ch57-ocsp-publication) |
| 秘密鍵の保護と CA の移行・災害回復では何をそろえる必要があるか | 秘密鍵は既定で申請者側の CSP/CNG・TPM/HSM に保持され、暗号化用途のみ KRA でアーカイブします。CA の移行や回復では、CA の秘密鍵とデータベースに加え、レジストリ設定、`CAPolicy.inf`、`Enrollment Services` の公開テンプレート一覧、新旧鍵世代の公開先と有効な CRL を整合させ、同一 CA を 2台同時に稼働させません。 | [2.8 鍵の保護と CA の回復](#ch57-key-and-ca-recovery)、[3.2 CA と AD DS に残る記録](#ch57-ca-records) |

<a id="ch57-related" name="ch57-related"></a>

関係する章は次のとおりです。

- 証明書の自動登録を配布するグループポリシーの適用順序：[第42章 2.5節](42-core-group-policy.md#ch42-processing-triggers)
- CA への申請に使う RPC と DCOM のエンドポイント解決：[第8章 2.2節](08-rpc.md#ch08-endpoint-binding)
- Kerberos の事前認証に証明書を使う PKINIT と KDC の検証：[第31章 3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims)
- AD CS の誤設定が悪用される条件と監査・検知の設計：[第62章 3.5節](62-security-attacks-defense-tier-model.md#ch62-replication-and-pki)
- 複数機能にまたがる証明書トラブルの切り分け手順：[第70章 3.8節](70-troubleshooting-diagnostics.md#ch70-certificate-triage)

AD CS が発行する証明書は Kerberos の PKINIT や Schannel によるサインインに使われますが、証明書の信頼と、証明書がどの AD アカウントを指すかの対応付けは別々の判断です。[第58章](58-certificate-account-mapping.md#ch58-overview)では、SID 拡張や `altSecurityIdentities` を使って証明書と AD アカウントを強く結び付ける仕組みを扱います。

<a id="ch57-references" name="ch57-references"></a>

## 参考資料

番号は本文の参照番号に対応します。[1] は Windows Server 2003、[49] は Windows Server 2012 R2 世代の資料で、そのほかは現行の資料です。

- [1] <a id="ch57-ref-1" name="ch57-ref-1"></a>How Certificate Services Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc783853(v=ws.10)
- [2] <a id="ch57-ref-2" name="ch57-ref-2"></a>What is Active Directory Certificate Services?。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/active-directory-certificate-services-overview
- [3] <a id="ch57-ref-3" name="ch57-ref-3"></a>MS-WCCE 1.3 Overview。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-wcce/b2e52002-7732-4ecf-977e-3a88016fd316
- [4] <a id="ch57-ref-4" name="ch57-ref-4"></a>MS-WCCE 1.3.2.1 Key Archival。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-wcce/d3f3ccb8-7771-428e-8f23-766fab3e39c2
- [5] <a id="ch57-ref-5" name="ch57-ref-5"></a>PKI design considerations。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/pki-design-considerations
- [6] <a id="ch57-ref-6" name="ch57-ref-6"></a>Configure a certification authority to use ML-DSA。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/configure-ml-dsa-certification-authority
- [7] <a id="ch57-ref-7" name="ch57-ref-7"></a>Certificate Enrollment Web Service overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/certificate-enrollment-web-service
- [8] <a id="ch57-ref-8" name="ch57-ref-8"></a>Network Device Enrollment Service overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/network-device-enrollment-service-overview
- [9] <a id="ch57-ref-9" name="ch57-ref-9"></a>MS-CERSOD 2.2 Protocol Summary。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-cersod/dd034cb3-99fc-4c10-92c8-1fbeb4788183
- [10] <a id="ch57-ref-10" name="ch57-ref-10"></a>MS-ICPR 1.3 Overview。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-icpr/021b19a6-a8ec-4732-8c76-70933bf53e94
- [11] <a id="ch57-ref-11" name="ch57-ref-11"></a>Migrate a Certification Authority。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/migrate-certification-authority
- [12] <a id="ch57-ref-12" name="ch57-ref-12"></a>KB5014754: Certificate-based authentication changes on Windows domain controllers。https://support.microsoft.com/en-us/servicing/os/windows-server/2022/05/kb5014754-certificate-based-authentication-changes-on-windows-domain-controllers
- [13] <a id="ch57-ref-13" name="ch57-ref-13"></a>Certificate templates concepts。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/certificate-template-concepts
- [14] <a id="ch57-ref-14" name="ch57-ref-14"></a>MS-WCCE 3.2.2.6.2.1.4 CA Policy Algorithm。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-wcce/e8e51249-b699-4004-97de-cb8cbe2c4c9c
- [15] <a id="ch57-ref-15" name="ch57-ref-15"></a>Configure certificate templates for ML-DSA。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/configure-ml-dsa-certificate-templates
- [16] <a id="ch57-ref-16" name="ch57-ref-16"></a>MS-WSTEP 1.3 Overview。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-wstep/ac55b8cc-9ade-4982-b135-991d574ade74
- [17] <a id="ch57-ref-17" name="ch57-ref-17"></a>Microsoft Defender for Identity: Certificates security assessment。https://learn.microsoft.com/en-us/defender-for-identity/security-posture-assessments/certificates
- [18] <a id="ch57-ref-18" name="ch57-ref-18"></a>Inspect certificates and manage certificate store contents。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/inspect-certificates-manage-certificate-stores
- [19] <a id="ch57-ref-19" name="ch57-ref-19"></a>Secure, monitor, renew, and scale Online Responders。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/secure-monitor-scale-online-responders
- [20] <a id="ch57-ref-20" name="ch57-ref-20"></a>Configure Online Responders (OCSP) to use ML-DSA。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/configure-ml-dsa-online-responder
- [21] <a id="ch57-ref-21" name="ch57-ref-21"></a>What is ML-DSA support in AD CS?。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/ml-dsa-overview
- [22] <a id="ch57-ref-22" name="ch57-ref-22"></a>MS-WCCE: Processing Rules for Requests That Include Private Key Information。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-wcce/3b391d9e-39aa-4e8f-b052-ff7a7715dbaf
- [23] <a id="ch57-ref-23" name="ch57-ref-23"></a>Service overview and network port requirements（ポートの共通参照）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [24] <a id="ch57-ref-24" name="ch57-ref-24"></a>MS-WCCE 2.2.2.7.7.4 szOID_NTDS_CA_SECURITY_EXT。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-wcce/e563cff8-1af6-4e6f-a655-7571ca482e71
- [25] <a id="ch57-ref-25" name="ch57-ref-25"></a>Post-Quantum Cryptography in AD CS overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/post-quantum-cryptography-overview
- [26] <a id="ch57-ref-26" name="ch57-ref-26"></a>MS-CSRA: Certificate Services Remote Administration Protocol。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-csra/40e74714-14bf-4f97-a264-35efbd63a813
- [27] <a id="ch57-ref-27" name="ch57-ref-27"></a>RFC 8894: Simple Certificate Enrolment Protocol（特に2.1–2.6の主体、鍵による認証、登録、更新）。https://www.rfc-editor.org/rfc/rfc8894.txt
- [28] <a id="ch57-ref-28" name="ch57-ref-28"></a>KB283218: Certification Authority can't use a certificate template。https://learn.microsoft.com/en-us/troubleshoot/windows-server/certificates-and-public-key-infrastructure-pki/ca-cant-use-certificate-template
- [29] <a id="ch57-ref-29" name="ch57-ref-29"></a>MS-CSRA 3.1.1.7 Permissions（CA-level Enroll と Request メソッドの権限）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-csra/509360cf-9797-491e-9dd1-795f63cb1538
- [30] <a id="ch57-ref-30" name="ch57-ref-30"></a>RFC 5280: Internet X.509 Public Key Infrastructure Certificate and Certificate Revocation List (CRL) Profile（RFC の §4 が証明書拡張、§5 が CRL、§6 が経路検証）。https://www.rfc-editor.org/rfc/rfc5280
- [31] <a id="ch57-ref-31" name="ch57-ref-31"></a>RFC 6960: X.509 Internet Public Key Infrastructure Online Certificate Status Protocol - OCSP（RFC の §2.2 が応答、§4.2.2.2 が署名者の認可）。https://www.rfc-editor.org/rfc/rfc6960
- [32] <a id="ch57-ref-32" name="ch57-ref-32"></a>Review and dispose of pending certificate requests（CA の種類と保留の既定動作）。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/review-dispose-pending-certificate-requests
- [33] <a id="ch57-ref-33" name="ch57-ref-33"></a>Operate certificate revocation, CRL publication, and CDP changes in AD CS。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/operate-certificate-revocation-crl-cdp
- [34] <a id="ch57-ref-34" name="ch57-ref-34"></a>Monitor AD CS publication health with Enterprise PKI。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/monitor-ad-cs-health-enterprise-pki
- [35] <a id="ch57-ref-35" name="ch57-ref-35"></a>Approval required for certificate renewals when certificate autoenrollment configured。https://learn.microsoft.com/en-us/troubleshoot/windows-server/certificates-and-public-key-infrastructure-pki/approval-required-certificate-renewals-autoenrollment
- [36] <a id="ch57-ref-36" name="ch57-ref-36"></a>certutil。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/certutil
- [37] <a id="ch57-ref-37" name="ch57-ref-37"></a>Request and renew certificates with Certificates MMC。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/request-renew-certificates-certificates-mmc
- [38] <a id="ch57-ref-38" name="ch57-ref-38"></a>On-premises certificate trust deployment guide（Windows Hello for Business）。https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/deploy/on-premises-cert-trust
- [39] <a id="ch57-ref-39" name="ch57-ref-39"></a>MS-WCCE 2.2.2.7.7.2 szOID_CERTIFICATE_TEMPLATE。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-wcce/9da866e5-9ce9-4a83-9064-0d20af8b2ccf
- [40] <a id="ch57-ref-40" name="ch57-ref-40"></a>ms-PKI-Cert-Template-OID attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-mspki-cert-template-oid
- [41] <a id="ch57-ref-41" name="ch57-ref-41"></a>Secure, delegate, and audit certification authority administration。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/secure-delegate-audit-certification-authority
- [42] <a id="ch57-ref-42" name="ch57-ref-42"></a>October 13, 2026—KB5126646 (OS Build 26100.33650)（NDES が SID の情報を含む登録要求を既定で拒否する変更。CVE-2026-69802）。https://support.microsoft.com/en-us/servicing/os/windows-server/2026/10/kb5126646-windows-server-2025-security-update
- [43] <a id="ch57-ref-43" name="ch57-ref-43"></a>Certification Authority Web Enrollment。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/certificate-authority-web-enrollment
- [44] <a id="ch57-ref-44" name="ch57-ref-44"></a>Configure NDES for SID certificate requests in Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/configure-ndes-sid-certificate-requests
- [45] <a id="ch57-ref-45" name="ch57-ref-45"></a>TPM Key Attestation。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/component-updates/tpm-key-attestation
- [46] <a id="ch57-ref-46" name="ch57-ref-46"></a>CA Backup and Restore Windows PowerShell cmdlets。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/component-updates/ca-backup-and-restore-windows-powershell-cmdlets
- [47] <a id="ch57-ref-47" name="ch57-ref-47"></a>Configure Certificate Auto-Enrollment for Network Policy Server（GPO による Certificate Services Client - Auto-Enrollment の構成）。https://learn.microsoft.com/en-us/windows-server/networking/core-network-guide/cncg/server-certs/configure-server-certificate-auto-enrollment
- [48] <a id="ch57-ref-48" name="ch57-ref-48"></a>KB5057784: Protections for CVE-2025-26647 (Kerberos Authentication)（PKINIT における NTAuth 検証の強制）。https://support.microsoft.com/help/5057784
- [49] <a id="ch57-ref-49" name="ch57-ref-49"></a>Securing PKI: Appendix A: Events to Monitor。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/dn786423(v=ws.11)
- [50] <a id="ch57-ref-50" name="ch57-ref-50"></a>ICertPropertyAutoEnroll (certenroll.h)。https://learn.microsoft.com/en-us/windows/win32/api/certenroll/nn-certenroll-icertpropertyautoenroll
- [51] <a id="ch57-ref-51" name="ch57-ref-51"></a>Microsoft Threat Protection Blog, Detecting CVE-2026-54121 (Certighost) with Microsoft Defender（2026年7月14日セキュリティ更新）。https://techcommunity.microsoft.com/blog/MicrosoftThreatProtectionBlog/detecting-cve-2026-54121-certighost-with-microsoft-defender/4542861
- [52] <a id="ch57-ref-52" name="ch57-ref-52"></a>May 12, 2026—KB5087539 (OS Build 26100.32860)（Windows Server 2025 の AD CS における ML-DSA 耐量子署名の追加）。https://support.microsoft.com/en-us/servicing/os/windows-server/2026/05/may-12-2026-kb5087539-os-build-26100-32860
- [53] <a id="ch57-ref-53" name="ch57-ref-53"></a>Change the expiration date of certificates that are issued by Certificate Authority（KB254632）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/certificates-and-public-key-infrastructure-pki/change-certificates-expiration-date
- [54] <a id="ch57-ref-54" name="ch57-ref-54"></a>CAPolicy.inf Syntax。https://learn.microsoft.com/en-us/windows-server/networking/core-network-guide/cncg/server-certs/prepare-the-capolicy-inf-file
- [55] <a id="ch57-ref-55" name="ch57-ref-55"></a>Certificate Services may not start on a computer that is running Windows Server（KB842210）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/certificates-and-public-key-infrastructure-pki/cs-cant-start-computer
- [56] <a id="ch57-ref-56" name="ch57-ref-56"></a>Certification Authority configuration to publish certificates in Active Directory of trusted domain（KB281271）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/certificates-and-public-key-infrastructure-pki/cannot-publish-certificate-trusted-domain
- [57] <a id="ch57-ref-57" name="ch57-ref-57"></a>ms-PKI-Site-Name attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-mspki-site-name
- [58] <a id="ch57-ref-58" name="ch57-ref-58"></a>X509CertificateTemplateEnrollmentFlag enumeration (certenroll.h)。https://learn.microsoft.com/en-us/windows/win32/api/certenroll/ne-certenroll-x509certificatetemplateenrollmentflag
- [59] <a id="ch57-ref-59" name="ch57-ref-59"></a>PKI design considerations using Active Directory Certificate Services（Authority Information Access and Certificate Revocation List Distribution Point settings）。https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/pki-design-considerations

[前の章：第56章](56-group-policy-preferences.md)｜[目次](../README.md#章一覧)｜[次の章：第58章](58-certificate-account-mapping.md)
