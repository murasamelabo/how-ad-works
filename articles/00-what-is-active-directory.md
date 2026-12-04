# 序章 Active Directory とは

<!-- chapter-format: intro -->

[目次](../README.md#章一覧)｜[次の章：第1章](01-domains-forests.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。Windows NT 4.0 ドメインからの歴史的経緯と、Windows Server 2016、2019、2022およびクラウド ID サービスとの位置づけの違いを扱います。

<a id="ch00-key-points" name="ch00-key-points"></a>

**この章のキーポイント**

- [Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）は、ネットワーク上のアカウントと組織階層の管理、認証、認可、設定の配布を[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）で一元的に行うディレクトリサービスです。
- AD DS は Windows NT 4.0 の単一マスター型ドメインから Windows 2000 のマルチマスター型ディレクトリへ転換し、Windows Server 2025 では [32KB データベースページ](../GLOSSARY.md#term-32kb-pages)や既定の [LDAP 署名](../GLOSSARY.md#term-ldap-signing)要求など、中核の機能の見直しが続いています。
- 「Active Directory」の名を持つ Windows Server の役割（AD DS、[AD LDS](../GLOSSARY.md#term-ad-lds)、[AD CS](../GLOSSARY.md#term-ad-cs)、AD FS）とクラウドの [Microsoft Entra ID](../GLOSSARY.md#term-entra-id)・Microsoft Entra Domain Services は、対象範囲も認証プロトコルも異なる別の製品・サービスです。
- DC 側の管理コンソールとクライアント側のドメイン参加状態・[Kerberos](../GLOSSARY.md#term-kerberos) チケット・トークングループを見ることで、認証と設定配布の仕組みを実機上で観測できます。

**目次**

- [1. Active Directory とは何か](#ch00-what-is-ad)
- [2. Active Directory の歴史](#ch00-history)
- [3. 「AD」の名前の製品群とクラウド ID](#ch00-product-family)
- [4. 画面で見る Active Directory](#ch00-screens)
  - [4.1 ドメインコントローラー側の管理画面](#ch00-screens-server)
  - [4.2 クライアント端末側のドメイン参加とサインイン状態](#ch00-screens-client)
- [5. 本書の構成と読み方](#ch00-how-to-read)
- [まとめ](#ch00-summary)
- [参考資料](#ch00-references)

<a id="ch00-what-is-ad" name="ch00-what-is-ad"></a>

## 1. Active Directory とは何か

企業や組織のネットワークでは、数百台から数万台のクライアント端末やサーバー、利用者アカウント、ファイル共有、プリンター、業務アプリケーションが同時に稼働します。これらを端末ごとに個別管理すると、入社・異動・退職のたびに全端末のパスワードや権限を書き換える必要があり、セキュリティ設定の統一も困難になります。

こうしたネットワーク上のリソースと利用者の情報を階層構造で整理して保持する仕組みが**ディレクトリ（Directory）**であり、その格納・検索・更新・認証をネットワーク越しに提供する基盤ソフトウェアが**ディレクトリサービス（Directory Service）**です。Windows Server に組み込まれた中核的なディレクトリサービスが **Active Directory Domain Services（AD DS）**であり、現場で単に「Active Directory」または「AD」と呼ぶときは、通常この AD DS を指します[[1]](#ch00-ref-1)。

AD DS が稼働するサーバーを**ドメインコントローラー（DC）**と呼びます。DC は同じディレクトリデータを保持し、主に次の4つを行います[[1]](#ch00-ref-1)。

1. **アカウントと組織階層の管理**：ユーザー、コンピューター、グループ、[組織単位](../GLOSSARY.md#term-ou)（OU）といったオブジェクトを階層構造で登録し、属性情報とともにディレクトリデータベースへ格納します。
2. **認証（Authentication）**：利用者がドメインアカウントでサインインする際、Kerberos または NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）によって本人性を検証し、ドメイン内で通用する資格情報（チケットなど）を発行します。
3. **認可（Authorization）に必要な情報の提供**：認証時に発行するチケットへ、利用者と所属グループの[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）を含めます。接続先のメンバーサーバーや業務アプリケーションは、この SID から[アクセストークン](../GLOSSARY.md#term-access-token)を構成し、リソースの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）と照合してアクセス可否を判断します。
4. **設定の配布**：[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）をドメインや OU へ関連付け、参加済みのコンピューターやユーザーへセキュリティ設定・環境設定を自動配布します。

これら4つの役割が1つの DC 上で連動し、管理者・利用者・メンバーサーバーの間でやり取りされる流れを[図0-1](#figure-00-what-is-active-directory-01)に示します。

<a id="figure-00-what-is-active-directory-01" name="figure-00-what-is-active-directory-01"></a>

![図0-1 Active Directory Domain Services が担う4つの役割と利用の流れ](../images/00-what-is-active-directory-01.png)

**図0-1**　Active Directory Domain Services が担う4つの役割と利用の流れ

[図0-1](#figure-00-what-is-active-directory-01)のとおり、管理者がアカウントや OU を登録すると（番号1）、DC（AD DS・[Domain Name System](../GLOSSARY.md#term-dns)（DNS）・[Key Distribution Center](../GLOSSARY.md#term-kdc)（KDC））のディレクトリデータベースへ格納されます。利用者がクライアント端末からサインインを要求すると（番号2）、DC の KDC などが認証を行ってチケットを返します。メンバーサーバーや業務アプリへ接続する際は、利用者が DC から得た SID を含むチケット（番号3）を提示し（番号4）、サーバー側がチケットの SID からアクセストークンを作り、ACL と照合して認可を決めます。メンバーサーバーへの接続で DC が担うのは、SID をチケットに入れるところまでです。並行して DC は GPO と [SYSVOL](../GLOSSARY.md#term-sysvol) を通じて端末へ設定を配布し（番号5）、起動時やサインイン時にポリシーを適用します。

AD DS の内部は、次の4つの主要コンポーネントで構成されています[[1]](#ch00-ref-1)。

| コンポーネント | 役割 |
|---|---|
| **スキーマ（Schema）** | ディレクトリに格納できるオブジェクトの種類（クラス）と、各オブジェクトが持つ項目（属性）の定義。[フォレスト](../GLOSSARY.md#term-forest)全体で共通の規則を定める |
| **グローバルカタログ（Global Catalog）** | 自ドメインの完全な[レプリカ](../GLOSSARY.md#term-replica)に加えて、フォレスト内のほかのドメインのすべてのオブジェクトについて、検索頻度の高い一部の属性の読み取り専用のコピー（部分レプリカ）を持つ DC の役割。複数ドメインを横断した検索やユニバーサルグループ展開に使われる |
| **クエリとインデックスの機構** | [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）による検索要求を受け、データベースのインデックスを用いて高速にオブジェクトを特定して返す仕組み |
| **複製サービス（Replication Service）** | 複数の DC 間でディレクトリデータの変更を相互に同期する仕組み。1台の DC へ書き込んだ変更をドメイン・フォレスト全体の DC へ収束させる |

これら4つの要素がそろうことで、どの拠点のどの DC へ接続しても同じアカウント情報で認証でき、1台の DC が停止しても業務を継続できる耐障害性が成り立ちます[[1]](#ch00-ref-1)。

<a id="ch00-history" name="ch00-history"></a>

## 2. Active Directory の歴史

Active Directory は2000年に Windows 2000 Server で登場して以来、25年以上にわたり Windows Server の世代交代とともに拡張され続けています。Windows NT 4.0 ドメインの制約から、Windows 2000 でのマルチマスター化、Windows Server 2025 に至るセキュリティと拡張性の強化という順に変わってきました。

Windows NT 4.0 のドメインは単一マスター構成でした。書き込みを受け付けられるのはドメインに1台だけのプライマリドメインコントローラー（PDC）に限られ、バックアップドメインコントローラー（BDC）は PDC から [Netlogon](../GLOSSARY.md#term-netlogon) Remote Protocol（MS-NRPC）による複製を受け取る読み取り専用の立場でした[[2]](#ch00-ref-2)[[3]](#ch00-ref-3)。アカウントとグループはフラットな構造で管理され、拠点が増えるほど PDC への書き込み集中と複製負荷がボトルネックになっていました[[2]](#ch00-ref-2)[[3]](#ch00-ref-3)。

Windows 2000 Server で登場した Active Directory は、この制約を根本から作り直しました。すべての書き込み可能な DC が更新を受け付けて相互に同期するマルチマスター複製を採用し、名前解決に DNS、検索と更新に LDAP、認証に Kerberos v5 を統合しました[[3]](#ch00-ref-3)[[4]](#ch00-ref-4)。さらにドメイン・ツリー・フォレスト・OU という階層構造と[グループポリシー](../GLOSSARY.md#term-group-policy)を導入し、大規模組織の管理と委任を単一のディレクトリ基盤で扱えるようにしました[[3]](#ch00-ref-3)[[4]](#ch00-ref-4)。

その後の各世代では、OS の新機能だけでなく、ドメイン全体・フォレスト全体で有効化する[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）・[フォレスト機能レベル](../GLOSSARY.md#term-ffl)（FFL）、およびスキーマバージョン（`objectVersion`）の引き上げによって機能が段階的に解禁されてきました[[4]](#ch00-ref-4)[[12]](#ch00-ref-12)[[18]](#ch00-ref-18)。また、Windows Server 2019や2022 のように新しい機能レベルを設けず、OS 層の強化や累積更新プログラムで AD 関連の保護を追加した世代もあります[[12]](#ch00-ref-12)[[15]](#ch00-ref-15)[[16]](#ch00-ref-16)。OS の版・機能レベル・更新プログラムの違いを意識しながら、主な節目を次の表に示します。

| OS の版 | 主な追加・変更 | 機能レベル・スキーマの節目 | 主な出典 |
|---|---|---|---|
| **Windows NT 4.0 ドメイン**（前身） | 単一マスター構成（PDC のみ書き込み可能、BDC へ Netlogon 複製）。フラットなドメイン単位の管理、PDC と BDC 間の変更通知にリモートメールスロットを使用 | AD 以前（フラット構造、NTLM 中心） | [[2]](#ch00-ref-2)[[3]](#ch00-ref-3) |
| **Windows 2000 Server** | Active Directory 誕生。マルチマスター複製、DNS・LDAP・Kerberos v5統合、ドメイン・ツリー・フォレスト・OU の階層構造、[グローバルカタログ](../GLOSSARY.md#term-gc)、グループポリシー、ユニバーサルグループ（Native モード）、[SID 履歴](../GLOSSARY.md#term-sid-history)を導入 | Windows 2000 機能レベル（Mixed / Native） | [[3]](#ch00-ref-3)[[4]](#ch00-ref-4) |
| **Windows Server 2003 / 2003 R2** | フォレスト間の信頼、[ドメイン名変更](../GLOSSARY.md#term-domain-rename)、[リンク値複製](../GLOSSARY.md#term-linked-value-replication)（LVR：グループメンバーを個別値で複製）、`lastLogonTimestamp` の複製、制約付き委任（Constrained Delegation）、[選択的認証](../GLOSSARY.md#term-selective-authentication)、スキーマの無効化と再定義、[Knowledge Consistency Checker](../GLOSSARY.md#term-kcc)（KCC）のスケーラビリティ改善。2003 R2 で ADAM（のちの AD LDS）や AD FS を追加 | Windows Server 2003 DFL / FFL | [[4]](#ch00-ref-4) |
| **Windows Server 2008** | [読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）、SYSVOL の Distributed File System Replication（[DFSR](../GLOSSARY.md#term-dfsr)）複製対応、Kerberos の AES 128/256対応、きめ細かいパスワードポリシー（FGPP）、最終対話型ログオン情報、Active Directory Lightweight Directory Services（AD LDS）のサーバー役割化、再起動可能な AD DS | Windows Server 2008 DFL / FFL | [[4]](#ch00-ref-4)[[5]](#ch00-ref-5)[[6]](#ch00-ref-6) |
| **Windows Server 2008 R2** | Active Directory ごみ箱（[AD Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin)、FFL 2008 R2 以上・不可逆）、Active Directory 管理センター（ADAC）、Windows PowerShell 用 Active Directory モジュール、スタンドアロン管理サービスアカウント（[sMSA](../GLOSSARY.md#term-smsa)、自動[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）管理）、認証メカニズム保証（AMA） | Windows Server 2008 R2 DFL / FFL（スキーマ `objectVersion` 47） | [[4]](#ch00-ref-4)[[7]](#ch00-ref-7)[[18]](#ch00-ref-18) |
| **Windows Server 2012** | 仮想化 DC の保護（[VM-Generation ID](../GLOSSARY.md#term-vm-generation-id) による Update Sequence Number（USN）ロールバック防止）と仮想 DC クローン作成、グループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）、[動的アクセス制御](../GLOSSARY.md#term-dac)（DAC）・クレーム・複合認証・Kerberos アーマリング（Flexible Authentication Secure Tunneling（FAST））、サーバーマネージャー／PowerShell 統合による DC 昇格（`dcpromo` 刷新、Adprep 自動実行）、ADAC でのごみ箱 GUI 操作 | Windows Server 2012 DFL / FFL | [[8]](#ch00-ref-8)[[9]](#ch00-ref-9)[[10]](#ch00-ref-10)[[11]](#ch00-ref-11) |
| **Windows Server 2012 R2** | [`Protected Users`](../GLOSSARY.md#term-protected-users) セキュリティグループ（DC 側での NTLM・DES/RC4 拒否、委任禁止、[Ticket Granting Ticket](../GLOSSARY.md#term-tgt)（TGT）4時間制限）、認証ポリシーと[認証ポリシーサイロ](../GLOSSARY.md#term-authentication-silo)、[イベント 1644](../GLOSSARY.md#term-ldap-event-1644) の検索時間・使用インデックス拡張、[File Replication Service](../GLOSSARY.md#term-frs)（FRS）の非推奨化（サーバーマネージャー／PowerShell での新規フォレスト・新規ドメイン作成時の最小 DFL を Windows Server 2008 へ引き上げ） | Windows Server 2012 R2 DFL / FFL | [[12]](#ch00-ref-12)[[13]](#ch00-ref-13) |
| **Windows Server 2016** | Privileged Access Management（PAM：時間制限付きグループメンバーシップと MIM 連携）、スマートカード必須アカウントの NTLM 秘密自動更新、Public Key Cryptography for Initial Authentication（[PKINIT](../GLOSSARY.md#term-pkinit)）Freshness Extension。FRS をサポートする最後の版 | Windows Server 2016 DFL / FFL | [[12]](#ch00-ref-12)[[14]](#ch00-ref-14) |
| **Windows Server 2019** | FRS サポート完全終了（SYSVOL は DFSR 必須）、Windows Admin Center の導入、Server Core App Compatibility FOD | DFL / FFL は2016 を継続（新機能レベルなし） | [[12]](#ch00-ref-12)[[15]](#ch00-ref-15) |
| **Windows Server 2022** | Secured-core サーバー、OS 層の TLS 1.3 対応など基盤セキュリティ強化。更新プログラムにより [LDAP チャネルバインディング](../GLOSSARY.md#term-ldap-channel-binding)監査イベント（3074/3075）や LDAP クライアントパフォーマンスカウンターにも対応 | DFL / FFL は2016 を継続（新機能レベルなし） | [[12]](#ch00-ref-12)[[16]](#ch00-ref-16)[[17]](#ch00-ref-17) |
| **Windows Server 2025** | 32KB データベースページオプション機能（64-bit LID、非リンク多値属性約3,200値）、委任管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）、NUMA・64コア超対応、新規展開での LDAP 署名（[SASL](../GLOSSARY.md#term-sasl) シーリング）既定要求、[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）の TLS 1.3 対応、機密属性の暗号化接続必須化、Kerberos PKINIT の暗号アジリティと TGT での RC4 廃止、既定コンピューターパスワードのランダム化、[DC Locator](../GLOSSARY.md#term-dc-locator) の改善（DC の探索でメールスロットを使わず、NetBIOS 方式の探索を既定で無効化）、[Local Security Authority](../GLOSSARY.md#term-lsa)（LSA）名前/SID 参照の Kerberos 化、複製優先度指定、オブジェクト修復（`fixupObjectState`）、[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（Windows LAPS）機能拡張 | Windows Server 2025 DFL / FFL（`DomainLevel 10` / `ForestLevel 10`、スキーマ `objectVersion` 91、Windows Server 2025 DC 配置の最小 DFL / FFL は2016） | [[12]](#ch00-ref-12)[[17]](#ch00-ref-17)[[18]](#ch00-ref-18) |

Windows Server 2025 では、Windows Server 2016 以来およそ8年ぶりに新しい機能レベル（`DomainLevel 10` / `ForestLevel 10`）とスキーマ拡張（`objectVersion` 91）が導入されました[[12]](#ch00-ref-12)[[17]](#ch00-ref-17)[[18]](#ch00-ref-18)。ただし 32KB データベースページのように、全 DC を Windows Server 2025 へ上げたうえで FFL 2025 にし、さらにオプション機能を明示的に有効化して初めて切り替わる機能もあります[[17]](#ch00-ref-17)。既存のドメインを段階的にアップグレードする場合は、「OS の版」「機能レベル」「スキーマ」「累積更新プログラム」の4層を別々に確認する必要があります。

<a id="ch00-product-family" name="ch00-product-family"></a>

## 3. 「AD」の名前の製品群とクラウド ID

Windows Server には「Active Directory」の名を冠するサーバー役割が複数存在し、さらにクラウド側にも「旧 Azure Active Directory」と呼ばれていた Microsoft Entra ID や、マネージドドメインを提供する Microsoft Entra Domain Services があります[[19]](#ch00-ref-19)[[22]](#ch00-ref-22)。名前が似ているため混同されやすいものの、対象範囲・使うプロトコル・管理責任の範囲は明確に異なります。

オンプレミス側の4つの役割と、クラウド側の2つの ID サービスの位置づけを[図0-2](#figure-00-what-is-active-directory-02)に示します。

<a id="figure-00-what-is-active-directory-02" name="figure-00-what-is-active-directory-02"></a>

![図0-2 「Active Directory」の名を持つ役割群とクラウド ID の位置づけ](../images/00-what-is-active-directory-02.png)

**図0-2**　「Active Directory」の名を持つ役割群とクラウド ID の位置づけ

[図0-2](#figure-00-what-is-active-directory-02)のとおり、オンプレミスの4つの Windows Server 役割（AD DS、AD LDS、Active Directory Certificate Services（AD CS）、Active Directory Federation Services（AD FS））のうち、日常で「AD」と呼ぶのは AD DS です。Microsoft Entra ID は AD DS のクラウド版ではなく、Web・クラウド向けのプロトコル（OIDC、OAuth 2.0、SAML 2.0）で認証する別の ID 基盤です。両者を併用するハイブリッド環境では、[Microsoft Entra Connect](../GLOSSARY.md#term-entra-connect-sync) などで AD DS のアカウントを Microsoft Entra ID へ同期し、マネージドドメインが必要な場合だけ Microsoft Entra ID から Microsoft Entra Domain Services へ同期します[[19]](#ch00-ref-19)[[22]](#ch00-ref-22)。

各製品・サービスの役割、プロトコル、管理形態、本書の対応章を次の表にまとめます。

| 製品・サービス名 | 主な役割 | 主な認証・プロトコル | 管理形態・配置 | 本書の対応章 |
|---|---|---|---|---|
| **Active Directory Domain Services（AD DS）** | オンプレミス／IaaS におけるディレクトリ、アカウント管理、認証・認可、グループポリシー、[信頼関係](../GLOSSARY.md#term-ad-trust)の中核 | Kerberos、NTLM、LDAP / LDAPS、DNS、[Remote Procedure Call](../GLOSSARY.md#term-rpc)（RPC）、Server Message Block（SMB） | 組織自身が Windows Server 上の DC を構築・運用（ドメイン／フォレスト管理権限あり） | [第1章](01-domains-forests.md#ch01-overview)〜[第76章](76-cloud-identity-migration.md#ch76-overview)（主対象）[[1]](#ch00-ref-1)[[19]](#ch00-ref-19) |
| **Active Directory Lightweight Directory Services（AD LDS）** | ドメインやフォレスト、単一スキーマの制約なしでアプリケーション専用ディレクトリを提供（旧 ADAM）。1台に複数インスタンスを配置可能 | LDAP / LDAPS（独自スキーマ・独自アプリケーションパーティション） | メンバーサーバーまたはスタンドアロンサーバー上で組織が運用 | [第21章](21-ad-lds.md#ch21-overview) [[6]](#ch00-ref-6) |
| **Active Directory Certificate Services（AD CS）** | オンプレミスの公開鍵基盤（PKI）としてユーザー・コンピューター・サービス向け X.509証明書を発行・失効管理（認証局（[CA](../GLOSSARY.md#term-ca)）、[Online Certificate Status Protocol](../GLOSSARY.md#term-ocsp)（OCSP）など） | X.509証明書、RPC/DCOM、HTTP（[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）/AIA/OCSP）、Simple Certificate Enrollment Protocol（SCEP） | Windows Server の役割として組織が運用（AD DS 統合エンタープライズ CA またはスタンドアロン CA） | [第57章](57-certificate-services.md#ch57-overview)〜[第59章](59-passwordless-public-key-auth.md#ch59-overview) [[20]](#ch00-ref-20) |
| **Active Directory Federation Services（AD FS）** | 組織境界を越えた Web アプリケーション向けフェデレーションシングルサインオン（SSO）とクレーム発行。Microsoft は新規構築ではなく Microsoft Entra ID への移行を推奨 | Security Assertion Markup Language（SAML）2.0、WS-Federation、OpenID Connect（OIDC）、OAuth 2.0 | Windows Server の役割として組織が運用（Microsoft Entra ID への移行を推奨） | [第73章](73-hybrid-identity-entra-connect.md#ch73-overview)・[第76章](76-cloud-identity-migration.md#ch76-overview) [[21]](#ch00-ref-21) |
| **Microsoft Entra ID**（旧 Azure AD） | クラウドベースの ID・アクセス管理。Microsoft 365、Azure、SaaS アプリケーション、クラウド端末の認証と条件付きアクセスを提供 | OIDC、OAuth 2.0、SAML 2.0、FIDO2、Microsoft Graph（Kerberos/LDAP/GPO は直接提供しない） | Microsoft 管理のマルチテナントクラウドサービス（ハイブリッド同期に対応） | [第73章](73-hybrid-identity-entra-connect.md#ch73-overview)・[第76章](76-cloud-identity-migration.md#ch76-overview) [[19]](#ch00-ref-19)[[22]](#ch00-ref-22) |
| **Microsoft Entra Domain Services** | クラウド上の既存アプリ向けにドメイン参加・GPO・LDAP・Kerberos/NTLM の一部を提供するマネージドドメイン | Kerberos、NTLM、LDAP / LDAPS、GPO（スキーマ拡張や Domain/Enterprise Admins 権限は不可） | Microsoft が基盤 DC をマネージド提供（Microsoft Entra ID と連携） | [第76章](76-cloud-identity-migration.md#ch76-overview) [[19]](#ch00-ref-19)[[22]](#ch00-ref-22) |

設計や障害切り分けの場面では、「社内の Windows 端末が GPO を受け取れない」「ファイルサーバーへ Kerberos 認証できない」といった課題は AD DS（または Microsoft Entra Domain Services）の領域であり、「SaaS への SAML サインインや条件付きアクセスが失敗する」といった課題は Microsoft Entra ID（または AD FS）の領域です[[19]](#ch00-ref-19)[[21]](#ch00-ref-21)[[22]](#ch00-ref-22)。まず、どのプロトコルとどの製品が関与しているかを切り分けます。

<a id="ch00-screens" name="ch00-screens"></a>

## 4. 画面で見る Active Directory

Active Directory は目に見えないデータベースとプロトコルの集合体ですが、実際の運用では Windows Server 上の管理コンソールと、クライアント端末上の設定画面・コマンド出力を通じてその状態を読み取ります。

<a id="ch00-screens-server" name="ch00-screens-server"></a>

### 4.1 ドメインコントローラー側の管理画面

AD DS は独立した専用 OS ではなく、Windows Server へ追加する「役割（Role）」として動作します。サーバーマネージャー（`ServerManager.exe`）のダッシュボードを開くと、その DC に導入された役割と稼働状態がタイル単位で一覧表示されます（[画面0-1](#ch00-screen-verify-00-01)）。

<a id="ch00-screen-verify-00-01" name="ch00-screen-verify-00-01"></a>

![画面0-1 サーバーマネージャー（ServerManager.exe）のダッシュボードに表示される AD DS と DNS の役割](../images/captures/VERIFY-00-01.png)

**画面0-1**　サーバーマネージャー（`ServerManager.exe`）のダッシュボードに表示される AD DS と DNS の役割

[画面0-1](#ch00-screen-verify-00-01)では、`ROLES AND SERVER GROUPS` に `AD DS` と `DNS` のタイルが並んで表示されています。多くの環境では DC が DNS サーバーの役割も兼ねるため、両方の状態とサービスの異常、あるいは OS 更新後の再起動待ち通知などを1画面で確認できます。

アカウントや組織階層を管理する最も基本的な Microsoft Management Console（MMC）スナップインが、Active Directory ユーザーとコンピューター（`dsa.msc`）です（[画面0-2](#ch00-screen-verify-00-02)）。

<a id="ch00-screen-verify-00-02" name="ch00-screen-verify-00-02"></a>

![画面0-2 Active Directory ユーザーとコンピューター（dsa.msc）のドメインツリーと Users コンテナー](../images/captures/VERIFY-00-02.png)

**画面0-2**　Active Directory ユーザーとコンピューター（`dsa.msc`）のドメインツリーと Users コンテナー

[画面0-2](#ch00-screen-verify-00-02)の左ペインにはドメインを頂点とするツリーが表示され、`Builtin`・`Computers`・`Domain Controllers`・`Users` といった既定のコンテナーや OU の下にオブジェクトが整理されています。右ペインでは `Users` コンテナーに格納された `Administrator` や `Guest` などのユーザー、および `Domain Admins`・`Domain Users` などのセキュリティグループを一覧できます。

Windows Server 2008 R2 以降で導入された Active Directory 管理センター（`dsac.exe`）は、[Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）と Windows PowerShell を基盤とした管理 UI です[[11]](#ch00-ref-11)。画面下部の `WINDOWS POWERSHELL HISTORY` を展開すると、GUI 上で行った操作に対応する PowerShell コマンドレットの履歴を確認できます（[画面0-3](#ch00-screen-verify-00-03)）。

<a id="ch00-screen-verify-00-03" name="ch00-screen-verify-00-03"></a>

![画面0-3 Active Directory 管理センター（dsac.exe）のドメイン概要と Windows PowerShell History](../images/captures/VERIFY-00-03.png)

**画面0-3**　Active Directory 管理センター（`dsac.exe`）のドメイン概要と Windows PowerShell History

[画面0-3](#ch00-screen-verify-00-03)では、上部でドメイン配下のコンテナーや OU を表示しつつ、下部の `WINDOWS POWERSHELL HISTORY` で `Show All` を有効にすることで、裏側で実行された `Get-ADObject` などのコマンドレットが記録されていることが分かります。GUI 操作に対応するコマンドレットをそのまま自動化スクリプトへ移せる点が特徴です[[11]](#ch00-ref-11)。

ドメイン参加済みのコンピューターやユーザーへ設定を配布するグループポリシーは、[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（`gpmc.msc`）で管理します（[画面0-4](#ch00-screen-verify-00-04)）。

<a id="ch00-screen-verify-00-04" name="ch00-screen-verify-00-04"></a>

![画面0-4 グループポリシー管理コンソール（gpmc.msc）の Domain Controllers OU と GPO リンク一覧](../images/captures/VERIFY-00-04.png)

**画面0-4**　グループポリシー管理コンソール（`gpmc.msc`）の Domain Controllers OU と GPO リンク一覧

[画面0-4](#ch00-screen-verify-00-04)では、ドメイン直下に `Default Domain Policy`、その下の `Domain Controllers` OU に `Default Domain Controllers Policy` がリンクされています。右ペインの `Linked Group Policy Objects` タブでリンク順（`Link Order`）や有効状態（`Link Enabled`）を確認でき、OU 階層に沿ってどの設定がどの範囲へ適用されるかを把握できます。

複数の DC や複数拠点を持つ環境では、物理ネットワークの区分（サイト）と DC 間の複製接続を Active Directory サイトとサービス（`dssite.msc`）で確認します（[画面0-5](#ch00-screen-verify-00-05)）。

<a id="ch00-screen-verify-00-05" name="ch00-screen-verify-00-05"></a>

![画面0-5 Active Directory サイトとサービス（dssite.msc）のサイト構成と NTDS Settings 接続オブジェクト](../images/captures/VERIFY-00-05.png)

**画面0-5**　Active Directory サイトとサービス（`dssite.msc`）のサイト構成と NTDS Settings 接続オブジェクト

[画面0-5](#ch00-screen-verify-00-05)の左ペインには `Default-First-Site-Name` と `Osaka` の2つのサイトがあり、`Default-First-Site-Name` 配下の `Servers` → `DC01` → `NTDS Settings` を選択すると、右ペインに3本の `<automatically generated>` 接続オブジェクトが表示されます。これらは各 DC の KCC が自動生成した複製経路であり、マルチマスター複製がどの相手から変更を取り込むかを示しています。

クライアント端末やメンバーサーバーが認証先・検索先の DC を発見する際は、DNS に登録されたサービスロケーション（[SRV](../GLOSSARY.md#term-srv)）レコードを参照します。DNS マネージャー（`dnsmgmt.msc`）で `_msdcs` ゾーンを展開すると、AD DS が自動登録したレコードを確認できます（[画面0-6](#ch00-screen-verify-00-06)）。

<a id="ch00-screen-verify-00-06" name="ch00-screen-verify-00-06"></a>

![画面0-6 DNS マネージャー（dnsmgmt.msc）の _msdcs ゾーンに登録された _kerberos と _ldap の SRV レコード](../images/captures/VERIFY-00-06.png)

**画面0-6**　DNS マネージャー（`dnsmgmt.msc`）の `_msdcs` ゾーンに登録された `_kerberos` と `_ldap` の SRV レコード

[画面0-6](#ch00-screen-verify-00-06)では、前方参照ゾーンの `_msdcs` 配下にある `dc` → `_tcp` に、ポート `88` を指す `_kerberos` とポート `389` を指す `_ldap` の `Service Location (SRV)` レコードが各 DC 分だけ登録されています。DNS の名前解決が止まると、クライアントは DC を見つけられず認証もグループポリシー適用も機能しなくなります。

AD DS の認証やディレクトリ操作は、DC 上のイベントログとして記録されます。イベントビューアー（`eventvwr.msc`）の `Windows Logs` → `Security` でイベントを開くと、認証チケットの発行履歴などを個別に追跡できます（[画面0-7](#ch00-screen-verify-00-07)）。

<a id="ch00-screen-verify-00-07" name="ch00-screen-verify-00-07"></a>

![画面0-7 イベントビューアー（eventvwr.msc）の Security イベント 4768 のプロパティ（General タブ）](../images/captures/VERIFY-00-07.png)

**画面0-7**　イベントビューアー（`eventvwr.msc`）の Security イベント 4768 のプロパティ（`General` タブ）

[画面0-7](#ch00-screen-verify-00-07)は、Kerberos の初回認証チケット（TGT）が要求されたときに記録されるイベント `4768`（`Task Category: Kerberos Authentication Service`）のプロパティ画面です。`Account Name: SRV01$`、`Service Name: krbtgt`、利用可能な暗号化方式（`AES128-SHA96`、`AES256-SHA96` など）やクライアント IP アドレスが記録されており、障害調査やセキュリティ監査の一次資料になります。

<a id="ch00-screens-client" name="ch00-screens-client"></a>

### 4.2 クライアント端末側のドメイン参加とサインイン状態

クライアント端末が AD DS の管理下に入ると、端末自身にもドメイン上のコンピューターアカウントが作成され、DNS 名と所属ドメインが設定されます。システムのプロパティ（`sysdm.cpl`）の `Computer Name` タブでその状態を確認できます（[画面0-8](#ch00-screen-verify-00-08)）。

<a id="ch00-screen-verify-00-08" name="ch00-screen-verify-00-08"></a>

![画面0-8 システムのプロパティ（sysdm.cpl）の Computer Name タブに表示されるドメイン参加状態](../images/captures/VERIFY-00-08.png)

**画面0-8**　システムのプロパティ（`sysdm.cpl`）の `Computer Name` タブに表示されるドメイン参加状態

[画面0-8](#ch00-screen-verify-00-08)では、`Full computer name` に完全修飾ドメイン名（FQDN）、`Domain` に所属先の [AD ドメイン](../GLOSSARY.md#term-domain)名が表示されています。ワークグループ構成ではなくドメインへ参加していることで、この端末はドメインユーザーでのサインインや GPO の適用を受けられる状態になります。

ドメインユーザーでサインインしたクライアント端末では、コマンドラインから自分の識別名、接続先の DC、保持している Kerberos チケットを確認できます。次のコマンドを実行して状態を取得します。

```powershell
whoami /fqdn
nltest /dsgetdc:ad.example.com
klist | Select-Object -First 15
```

実行結果を[画面0-9](#ch00-screen-verify-00-09)に示します。

<a id="ch00-screen-verify-00-09" name="ch00-screen-verify-00-09"></a>

![画面0-9 クライアント端末での whoami /fqdn、nltest /dsgetdc、klist による DC 探索と TGT の確認](../images/captures/VERIFY-00-09.png)

**画面0-9**　クライアント端末での `whoami /fqdn`、`nltest /dsgetdc`、`klist` による DC 探索と TGT の確認

[画面0-9](#ch00-screen-verify-00-09)の上部では、`whoami /fqdn` がログイン中ユーザーのディレクトリ上の識別名（[DN](../GLOSSARY.md#term-dn)）を返し、`nltest /dsgetdc` が同一サイト（`Default-First-Site-Name`）内で応答した DC と提供フラグ（`GC`、`LDAP`、`KDC` など）を表示しています。下部の `klist` 出力では、`Server: krbtgt/...` の TGT が `AES-256-CTS-HMAC-SHA-96` で発行・キャッシュされており、Kerberos 認証が完了していることが確認できます。

認証が成功すると、Windows はそのログオンセッションに対してアクセストークンを作成し、利用者が属するグループの SID を格納します。次のコマンドでトークンに含まれるグループ一覧と名前解決結果を確認できます。

```powershell
whoami /groups
[Security.Principal.WindowsIdentity]::GetCurrent().Groups | ForEach-Object { try { $_.Translate([Security.Principal.NTAccount]).Value } catch { $_.Value } }
```

実行結果を[画面0-10](#ch00-screen-verify-00-10)に示します。

<a id="ch00-screen-verify-00-10" name="ch00-screen-verify-00-10"></a>

![画面0-10 クライアント端末での whoami /groups とトークン内グループ SID の名前解決結果](../images/captures/VERIFY-00-10.png)

**画面0-10**　クライアント端末での `whoami /groups` とトークン内グループ SID の名前解決結果

[画面0-10](#ch00-screen-verify-00-10)の上部では、`whoami /groups` が `NT AUTHORITY\Authenticated Users`（`S-1-5-11`）をはじめとする Well-known グループや、ドメインのセキュリティグループに対応する SID と属性を出力しています。下部でトークンの `Groups` コレクションを名前へ変換すると、既定のプライマリグループ（`primaryGroupID` に基づく `Domain Users`）を含むドメイングループ名を確認できます。ファイル共有やアプリケーションへアクセスする際は、このトークン内の SID 群がリソース側の ACL と照合されて認可が決まります。

<a id="ch00-how-to-read" name="ch00-how-to-read"></a>

## 5. 本書の構成と読み方

本書は全75章（第I部〜第XI部）と2つの実測付録（付録A・付録B）で構成されています。仕組みを解説する章は「1. 概要」「2. 基本」「3. 詳細」「4. 実機で確かめる」「まとめ」「参考資料」の共通形式です。導入・構築・回復・移行を段階を追って進める5つの章（第64章、第65章、第66章、第74章、第76章）は、判断の枠組み、段階ごとの進め方、詳細と備え、段階ごとの確認手順、まとめの順を基本とするプレイブック形式です。どちらも、前から順に通読する読み方と、必要な話題や既定値・診断手順だけを直接参照するリファレンス的な読み方の両方に対応しています。

本書が扱う処理は、DC を中心とする3つの経路に分けられます。3つの経路と、それぞれを詳しく説明する部を[図0-3](#figure-00-what-is-active-directory-03)に示します。

<a id="figure-00-what-is-active-directory-03" name="figure-00-what-is-active-directory-03"></a>

![図0-3 本書の案内図：3つの経路と11の部](../images/00-what-is-active-directory-03.png)

**図0-3**　本書の案内図：3つの経路と11の部

[図0-3](#figure-00-what-is-active-directory-03)の利用者の要求では、端末が DC を見つけ（第II部）、認証を受け、リソースを持つサーバーでアクセスの可否が判定されます（第VI部）。設定の配布では、管理者が管理端末で GPO を編集し、端末がそれを DC から取得して適用します（第VII部）。DC 間の複製では、1台の DC が受け付けた変更がほかの DC へ届きます（第III部）。3つの経路は1本の時系列ではなく同時に動きますが、互いに依存することもあります。たとえば、管理者が編集した設定が端末に届くまでには、DC 間の複製と端末への配布の両方が関わります。3つの経路は、DC が持つデータの構造（第I部）と、DC の役割と検索の仕組み（第IV部）の上で動きます。

下の段に示した5つの部は、3つの経路を設計して導入する第V部、証明書で認証を強める第VIII部、攻撃から守って回復する第IX部、平時に運用して障害を診断する第X部、ほかの環境とつないで移行する第XI部です。各部の章の範囲と扱う内容は次のとおりです。

| 部 | 章の範囲 | 扱う内容 |
|---|---|---|
| **第I部** | [第1章](01-domains-forests.md#ch01-overview)〜[第4章](04-database-32k-pages.md#ch04-overview) | AD の構造とデータ（ドメイン・フォレスト、スキーマ、データストア [`ntds.dit`](../GLOSSARY.md#term-ntds-dit)、32KB データベースページ） |
| **第II部** | [第5章](05-dns-ad.md#ch05-overview)〜[第9章](09-network-firewall-architecture.md#ch09-overview) | 名前解決・時刻・RPC・通信の基盤（DC Locator と DNS、[Windows Time](../GLOSSARY.md#term-w32time)、RPC、ネットワークとファイアウォール設計） |
| **第III部** | [第10章](10-replication-overview.md#ch10-overview)〜[第13章](13-sysvol-dfsr.md#ch13-overview) | 複製（複製の全体像、複製モデル、複製トポロジー、SYSVOL DFSR 複製） |
| **第IV部** | [第14章](14-operations-masters.md#ch14-overview)〜[第21章](21-ad-lds.md#ch21-overview) | DC の役割・検索・管理基盤・サービス公開（[操作マスター](../GLOSSARY.md#term-fsmo)、グローバルカタログ、RODC、LDAP 検索と保護、ADWS、SPN、AD LDS） |
| **第V部** | [第22章](22-ad-design-decisions.md#ch22-overview)〜[第29章](29-trusts.md#ch29-overview) | 設計・導入・回復と信頼関係（設計判断、機能レベル、DC 昇格、ドメイン参加、仮想化 DC 保護、AD Recycle Bin と回復、ドメイン名変更、信頼関係） |
| **第VI部** | [第30章](30-passwords-secrets.md#ch30-overview)〜[第41章](41-administrative-delegation.md#ch41-overview) | 認証とアクセス制御（パスワードと秘密、Kerberos、NTLM、対話型ログオン、[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)、gMSA・dMSA、SID、アクセストークン、ACL、[実効アクセス](../GLOSSARY.md#term-effective-access)、DAC、権限委任） |
| **第VII部** | [第42章](42-core-group-policy.md#ch42-overview)〜[第56章](56-group-policy-preferences.md#ch56-overview) | グループポリシーと各拡張機能（基盤・GPMC・編集・[RSoP](../GLOSSARY.md#term-rsop)・[ADMX](../GLOSSARY.md#term-admx-adml) からセキュリティ設定、アプリケーション制御、[IPsec](../GLOSSARY.md#term-ipsec)、[GPP](../GLOSSARY.md#term-gpp) と MDM 併用まで） |
| **第VIII部** | [第57章](57-certificate-services.md#ch57-overview)〜[第59章](59-passwordless-public-key-auth.md#ch59-overview) | 証明書サービスと公開鍵認証（AD CS、証明書とアカウントの強いマッピング、PKINIT・スマートカード・[Windows Hello for Business](../GLOSSARY.md#term-whfb)・FIDO2） |
| **第IX部** | [第60章](60-privileged-access.md#ch60-overview)〜[第67章](67-security-audit-logs.md#ch67-overview) | 特権アクセス保護・攻撃検知・ハーデニング・[Tier モデル](../GLOSSARY.md#term-tier-model)・[PAW](../GLOSSARY.md#term-paw)・回復と監査（PAW・LAPS・Protected Users、攻撃経路と検知、ハーデニング、Tier モデル、PAW の構築例、侵害からの[フォレスト回復](../GLOSSARY.md#term-forest-recovery)、セキュリティ監査ログ） |
| **第X部** | [第68章](68-routine-operations.md#ch68-overview)〜[第71章](71-ad-operational-event-logs.md#ch71-overview) | 平時の運用・パフォーマンスと障害診断（定常点検、パフォーマンスと内部リソース消費、症状からの横断診断、AD 運用イベントログ） |
| **第XI部** | [第72章](72-non-windows-integration.md#ch72-overview)〜[第76章](76-cloud-identity-migration.md#ch76-overview) | 外部連携と移行（Linux・macOS 連携、Microsoft Entra Connect と [Cloud Kerberos Trust](../GLOSSARY.md#term-cloud-kerberos-trust)、Windows Server 2025 移行、フォレスト再編、クラウド ID 移行） |
| **付録** | [付録A](appendix-a-ntds-diagnostics.md#appA-executive-summary)・[付録B](appendix-b-performance-benchmarks.md#appB-executive-summary) | 実測データ（`NTDS\Diagnostics` 全27項目のイベント実測、10万オブジェクト規模での LDAP 検索・認証・DB 容量・[ESE](../GLOSSARY.md#term-ese) キャッシュの実測） |

目的ごとに、最初に読む章と続けて読む章は次のとおりです。

| 目的 | 最初に読む章 | 続けて読む章 |
|---|---|---|
| 仕組みを基礎から理解する | 本章（Active Directory とは）、[第1章](01-domains-forests.md)（ドメインとフォレスト）、[第5章](05-dns-ad.md)（DNS による DC の探索）、[第10章](10-replication-overview.md)（複製の全体像） | 第I〜IV部を順に読み、続けて第VI部（認証とアクセス制御）。各章は概要と基本だけでも話がつながる |
| 新しく設計する | [第22章](22-ad-design-decisions.md)（設計の判断） | 第9章（ネットワークとファイアウォール）、第12章（複製トポロジー）、第23章（機能レベル）、第24章（[DC の昇格](../GLOSSARY.md#term-dc-promotion)） |
| 認証と権限を理解する | [第31章](31-kerberos.md)（Kerberos）、[第37章](37-access-tokens.md)（アクセストークン） | 第30章、第32〜41章。証明書とパスワードレス認証は第57〜59章 |
| グループポリシーを設計・運用する | [第42章](42-core-group-policy.md)（グループポリシーの基盤） | 第43〜56章 |
| セキュリティを強化する | [第60章](60-privileged-access.md)（特権アクセスの保護）、[第63章](63-ad-hardening.md)（ハーデニング） | 第62章（攻撃経路と検知）、第64章（Tier モデル）、第65章（PAW の構築例）、第67章（監査ログ）、第18章（LDAP の保護）、第58章（証明書のマッピング） |
| 日常の点検を整える | [第68章](68-routine-operations.md)（平時の運用） | 第71章（運用イベントログ）、第69章（性能とリソース消費） |
| 障害を調べる | [第70章](70-troubleshooting-diagnostics.md)（症状からたどる診断） | 複製の遅れや失敗は第III部、名前解決・時刻・通信は第II部（ポートは第9章）、サインインやアクセスの拒否は第VI部、設定が届かないときは第VII部、CPU の高騰や応答の遅れは第69章 |
| 移行や回復を計画する | [第74章](74-windows-server-2025-migration.md)（Windows Server 2025 への移行）、[第66章](66-post-compromise-forest-recovery.md)（侵害からの回復） | 第27章（Recycle Bin と回復）、第73章（ハイブリッド ID）、第75章（フォレストの再編）、第76章（クラウド ID への移行） |
| 診断ログや性能を数値で確かめる | [付録A](appendix-a-ntds-diagnostics.md)（NTDS 診断ログの実測） | 付録B（性能の実測）、第69章（性能とリソース消費）、第71章（運用イベントログ） |

<a id="ch00-summary" name="ch00-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
|---|---|---|
| Active Directory（AD DS）はネットワーク上で何を行うか | アカウントと組織階層の管理、認証（Kerberos・NTLM）、認可に必要な情報（チケットに入れる SID）の提供、設定配布（GPO）の4つを DC 上で一元的に行う。アクセストークンの作成と ACL との照合は接続先のサーバーが行う | [1.](#ch00-what-is-ad) |
| AD DS はどのように発展してきたか | Windows NT 4.0 の単一マスター型ドメインから Windows 2000 でマルチマスター型ディレクトリへ転換し、RODC・ごみ箱・仮想化保護・Protected Users を経て、Windows Server 2025 で 32KB ページ・dMSA・既定の LDAP 署名要求・LDAPS の TLS 1.3 対応へ進化した | [2.](#ch00-history) |
| 「AD」の名を持つ製品群や Microsoft Entra ID とはどう違うか | オンプレミスの4役割（AD DS・AD LDS・AD CS・AD FS）は用途とプロトコルがそれぞれ異なる。Microsoft Entra ID はクラウド向けの別サービスであり、AD DS とは Microsoft Entra Connect などで同期して連携する | [3.](#ch00-product-family) |
| 実機ではどの画面とコマンドから AD DS の状態を観測できるか | DC 側ではサーバーマネージャー、`dsa.msc`、`dsac.exe`、`gpmc.msc`、`dssite.msc`、`dnsmgmt.msc`、イベントビューアーで役割・階層・GPO・複製・DNS・監査を確認し、クライアント側では `sysdm.cpl`、`whoami`、`nltest`、`klist` で参加状態・チケット・トークングループを確認する | [4.](#ch00-screens) |

[第1章](01-domains-forests.md#ch01-overview)では、フォレスト・ドメイン・OU の論理構造とサイトによる物理構造の分離、パーティション単位の複製と境界の仕組みを説明します。

<a id="ch00-references" name="ch00-references"></a>

## 参考資料

- [1] <a id="ch00-ref-1" name="ch00-ref-1"></a>Active Directory Domain Services overview — <https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/virtual-dc/active-directory-domain-services-overview>
- [2] <a id="ch00-ref-2" name="ch00-ref-2"></a>[MS-NRPC]: Netlogon Remote Protocol — Appendix B: Product Behavior — <https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-nrpc/0c858a52-732a-43ec-85dd-e44b357c1898>
- [3] <a id="ch00-ref-3" name="ch00-ref-3"></a>Users in Active Directory Domain Services — <https://learn.microsoft.com/en-us/windows/win32/ad/users-in-active-directory-domain-services>
- [4] <a id="ch00-ref-4" name="ch00-ref-4"></a>Understanding Active Directory Functional Levels — <https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2008-R2-and-2008/cc754918(v=ws.10)>
- [5] <a id="ch00-ref-5" name="ch00-ref-5"></a>Read-Only DCs and the Active Directory Schema — <https://learn.microsoft.com/en-us/windows/win32/ad/rodc-and-active-directory-schema>
- [6] <a id="ch00-ref-6" name="ch00-ref-6"></a>Active Directory Lightweight Directory Services Overview — <https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/hh831593(v=ws.11)>
- [7] <a id="ch00-ref-7" name="ch00-ref-7"></a>Enable Active Directory Recycle Bin in Windows Server — <https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/adac/active-directory-recycle-bin>
- [8] <a id="ch00-ref-8" name="ch00-ref-8"></a>Introduction to Active Directory Domain Services (AD DS) Virtualization (Level 100) — <https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2012-r2-and-2012/hh831734(v=ws.11)>
- [9] <a id="ch00-ref-9" name="ch00-ref-9"></a>What's New in Active Directory Domain Services Installation and Removal — <https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/what-s-new-in-active-directory-domain-services-installation-and-removal>
- [10] <a id="ch00-ref-10" name="ch00-ref-10"></a>Group Managed Service Accounts Overview — <https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2012-R2-and-2012/hh831782(v=ws.11)>
- [11] <a id="ch00-ref-11" name="ch00-ref-11"></a>Advanced AD DS Management Using Active Directory Administrative Center (Level 200) — <https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/adac/Advanced-AD-DS-Management-Using-Active-Directory-Administrative-Center--Level-200->
- [12] <a id="ch00-ref-12" name="ch00-ref-12"></a>Active Directory Domain Services Functional Levels — <https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/active-directory-functional-levels>
- [13] <a id="ch00-ref-13" name="ch00-ref-13"></a>Directory Services component updates — <https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/component-updates/directory-services-component-updates>
- [14] <a id="ch00-ref-14" name="ch00-ref-14"></a>What's new in Windows Server 2016 — <https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-in-windows-server-2016>
- [15] <a id="ch00-ref-15" name="ch00-ref-15"></a>What's new in Windows Server 2019 — <https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-in-windows-server-2019>
- [16] <a id="ch00-ref-16" name="ch00-ref-16"></a>What's New in Windows Server 2022 — <https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-in-windows-server-2022>
- [17] <a id="ch00-ref-17" name="ch00-ref-17"></a>What's new in Windows Server 2025 — <https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-windows-server-2025>
- [18] <a id="ch00-ref-18" name="ch00-ref-18"></a>Schema updates in Windows Server — <https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/schema-updates>
- [19] <a id="ch00-ref-19" name="ch00-ref-19"></a>Compare Microsoft directory-based services — <https://learn.microsoft.com/en-us/entra/identity/domain-services/compare-identity-solutions>
- [20] <a id="ch00-ref-20" name="ch00-ref-20"></a>What is Active Directory Certificate Services in Windows Server? — <https://learn.microsoft.com/en-us/windows-server/identity/ad-cs/active-directory-certificate-services-overview>
- [21] <a id="ch00-ref-21" name="ch00-ref-21"></a>Active Directory Federation Services Overview — <https://learn.microsoft.com/en-us/windows-server/identity/ad-fs/ad-fs-overview>
- [22] <a id="ch00-ref-22" name="ch00-ref-22"></a>What is Microsoft Entra? — <https://learn.microsoft.com/en-us/entra/fundamentals/what-is-entra>
