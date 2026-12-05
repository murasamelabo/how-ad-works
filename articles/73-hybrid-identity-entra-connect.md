# ハイブリッド ID 連携と Cloud Kerberos Trust の仕組み

[前の章：第72章](72-non-windows-integration.md)｜[目次](../README.md#章一覧)｜[次の章：第74章](74-windows-server-2025-migration.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）、Microsoft Entra Connect Sync（2.x）、Microsoft Entra Cloud Sync です。Cloud Kerberos Trust は Windows 10／11 のクライアントと Windows Server 2016 以降のドメインコントローラー（DC）が対象です[[1]](#ch73-ref-1)[[2]](#ch73-ref-2)[[3]](#ch73-ref-3)。

<a id="ch73-key-points" name="ch73-key-points"></a>

**この章のキーポイント**

- [AD DS](../GLOSSARY.md#term-ad-ds) と [Microsoft Entra ID](../GLOSSARY.md#term-entra-id) は構造も認証プロトコルも異なる別々のディレクトリであり、アカウントの同期、クラウドへのサインイン方式、オンプレミスのリソース向けの [Cloud Kerberos Trust](../GLOSSARY.md#term-cloud-kerberos-trust) という3つの経路で結び付きます。
- オンプレミス AD DS から Entra ID への同期には、ローカルの SQL Server 上にメタバースを持つ [Entra Connect Sync](../GLOSSARY.md#term-entra-connect-sync) と、クラウド側で規則を管理しグループ管理サービスアカウント（[gMSA](../GLOSSARY.md#term-gmsa)）で動く軽量エージェントを置く [Microsoft Entra Cloud Sync](../GLOSSARY.md#term-entra-cloud-sync) の2方式があります。
- [パスワードハッシュ同期](../GLOSSARY.md#term-phs)（PHS）に必要な複製の拡張権利は、DCSync に必要な権利と同じなので、コネクタアカウントと同期サーバー（待機系や Cloud Sync エージェントのホストを含む）は [DC](../GLOSSARY.md#term-dc) と同じ [Tier 0](../GLOSSARY.md#term-tier-model) として保護します。
- Cloud Kerberos Trust では、クライアントが Entra ID から受け取った部分チケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を書き込み可能な DC で完全な TGT へ交換します。組み込みの特権グループに属するアカウントは `AzureADKerberos` の既定のパスワード複製ポリシー（PRP）で交換が拒否されます。
- エンタープライズ アクセス モデルは、オンプレミスの AD Tier モデルをクラウドまで広げた枠組みで、Rapid Modernization Plan（RaMP）は、新しいリスクの蓄積を先に止める導入計画です。この 2 つに従って、オンプレミスとクラウドの特権アカウントと同期基盤の保護から優先して進めます。

**目次**

- [1. 概要：ハイブリッド ID 連携と Cloud Kerberos Trust とは何か](#ch73-overview)
  - [1.1 ハイブリッド ID 連携と Cloud Kerberos Trust とは何か](#ch73-overview-19c26ef)
  - [1.2 ID 同期と Cloud Kerberos Trust が解決する課題](#ch73-overview-53b499c)
  - [1.3 全体像](#ch73-overview-2aa5892)
- [2. 基本：アカウント同期・サインイン方式と Cloud Kerberos Trust の仕組み](#ch73-basics)
  - [2.1 AD DS と Microsoft Entra ID の違い](#ch73-directory-boundary)
  - [2.2 Entra Connect Sync と Entra Cloud Sync の同期の仕組み](#ch73-connect-sync-flow)
  - [2.3 sourceAnchor によるアカウントの対応付け](#ch73-source-anchor)
  - [2.4 クラウドへのサインインの方式とパスワードハッシュ同期](#ch73-cloud-sign-in)
  - [2.5 Seamless SSO と PRT によるシングルサインオン](#ch73-seamless-sso-prt)
  - [2.6 Cloud Kerberos Trust によるオンプレミスのリソースへのアクセス](#ch73-cloud-kerberos-trust)
  - [2.7 パスワード複製ポリシーによる特権アカウントの保護](#ch73-kerberos-privileged-scope)
  - [2.8 ハイブリッド環境の特権アクセス：エンタープライズ アクセス モデルと RaMP](#ch73-eam-ramp)
  - [2.9 状態の確認に使う値とコマンド](#ch73-observations)
- [3. 詳細：コネクタアカウント権限・ステージングモードと段階別の切り分け](#ch73-details)
  - [3.1 AD のコネクタアカウントの権限とステージングモード](#ch73-connector-staging)
  - [3.2 同期と Cloud Kerberos Trust が止まった段階の切り分け](#ch73-hybrid-diagnostics)
  - [3.3 設定値・既定値・上限の一覧](#ch73-values)
- [4. 実機で確かめる：同期サイクル・PRT と TGT 状態・コネクタ権限の点検と切り分け](#ch73-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch73-ho-tools)
  - [4.2 同期の実行履歴とオブジェクトの対応を確認する](#ch73-observe-connect-sync-flow)
  - [4.3 dsregcmd /status と klist cloud_debug で端末の参加状態と Cloud Kerberos ポリシーの反映を確認する](#ch73-observe-dsregcmd-join-and-tgt-state)
  - [4.4 AD コネクタアカウントの権限を確認する](#ch73-observe-connector-staging)
  - [4.5 同期と Cloud Kerberos Trust が失敗したときの切り分け](#ch73-observe-troubleshooting)
- [まとめ](#ch73-summary)
- [参考資料](#ch73-references)

<a id="ch73-overview" name="ch73-overview"></a>

## 1. 概要：ハイブリッド ID 連携と Cloud Kerberos Trust とは何か

<a id="ch73-overview-19c26ef" name="ch73-overview-19c26ef"></a>

### 1.1 ハイブリッド ID 連携と Cloud Kerberos Trust とは何か

[Windows Hello for Business](../GLOSSARY.md#term-whfb)（WHfB）の PIN やセキュリティキーで Windows にサインインした利用者が、パスワードを入力し直さずに社内のファイル共有を開ける構成では、AD DS と Entra ID のあいだでアカウントを対応付けます。そのうえで、Cloud Kerberos Trust により、クラウド側でサインインした利用者がオンプレミスの [Kerberos](../GLOSSARY.md#term-kerberos) 認証を使えるようにします[[1]](#ch73-ref-1)[[2]](#ch73-ref-2)。本章は、Entra ID 側の機能全般ではなく、AD DS 側から見える範囲として、同期の仕組みと AD コネクタ権限、サインイン方式ごとの AD 側負荷と依存、Cloud Kerberos Trust の `AzureADKerberos` オブジェクトと DC での TGT 交換、同期サーバーとコネクタアカウントの Tier 0 保護、ハイブリッド環境全体の特権アクセスの枠組み（エンタープライズ アクセス モデルと RaMP）を扱います。

オンプレミスの Kerberos 認証（[第31章](31-kerberos.md#ch31-overview)）、[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）のパスワード複製ポリシー（[第24章](24-installation-promotion.md#ch24-overview)）、パスワード保護（[第30章](30-passwords-secrets.md#ch30-overview)）、AD Tier モデル（[第64章](64-tier-model.md#ch64-overview)）は、ハイブリッド構成でも前提になります。

| 保証すること | 保証しないこと |
| --- | --- |
| 不変識別子（[`sourceAnchor`](../GLOSSARY.md#term-source-anchor)）により、ユーザー名変更や[フォレスト](../GLOSSARY.md#term-forest)移行を経ても AD DS と Entra ID の同一人物の対応を維持できること | AD DS と Entra ID が単一のディレクトリへ統合され、[組織単位](../GLOSSARY.md#term-ou)（OU）階層や[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）・AD 特権ロールがクラウドへ自動継承されること |
| パスワードハッシュ同期を使えば、オンプレミス DC や回線が停止してもクラウドへのサインインを継続できること | クラウドへのサインインが成功しただけで、DC へ到達せずにオンプレミスの Kerberos リソースへアクセスできること |
| Cloud Kerberos Trust により、公開鍵基盤（PKI）で証明書を配らずに WHfB や FIDO2 からオンプレミスのリソースへ Kerberos 認証できること | `Domain Admins` など組み込み特権グループに属するアカウントが、既定の PRP のまま Cloud Kerberos Trust でオンプレミスへ認証できること |

ハイブリッド ID 連携の仕組みは、次の作業で必要になります。

- 運用：同期の反映遅れ、PHS 障害、サインイン不能、Cloud Kerberos Trust での社内共有接続エラーを、同期・クラウド認証・DC 交換の3段階に分けて切り分ける
- セキュリティ：PHS 用コネクタアカウント（`MSOL_*`）や同期サーバー（ステージング系・Cloud Sync エージェントを含む）を Tier 0 として守り、`AzureADKerberos` の PRP と照合抑止設定で AD とクラウドのあいだで権限が及ぶ経路を断つ
- 移行：Entra Connect Sync から Entra Cloud Sync への移行や、AD DS フォレスト間移行時の `mS-DS-ConsistencyGuid` 維持、段階的なクラウド ID 移行に備える

<a id="ch73-overview-53b499c" name="ch73-overview-53b499c"></a>

### 1.2 ID 同期と Cloud Kerberos Trust が解決する課題

ハイブリッド ID 連携では、次の要件を同時に満たす必要があります。

- 既存のオンプレミス AD DS リソース（Server Message Block（SMB）ファイル共有や Kerberos 対応アプリ）を維持したまま、クラウド アプリやパスワードレス認証（WHfB・FIDO2）を利用できること
- オンプレミスの障害がクラウド全体のサインイン停止へ直結しない構成を選べること
- 証明書基盤（PKI）の構築・運用負荷を増やさずに、パスワードレス認証からオンプレミスの Kerberos 認証を使えるようにできること
- AD DS 側またはクラウド側の片方が侵害されても、もう一方の特権を自動的に奪われない境界を保てること

AD DS と Entra ID はデータ構造もプロトコルも異なるため、DC 同士のような Directory Replication Service Remote Protocol（MS-DRSR）による直接複製はできません。そこで、同期、サインイン方式、Cloud Kerberos Trust の 3 つの仕組みで結び付けます。各仕組みは [2.2節](#ch73-connect-sync-flow)〜[2.6節](#ch73-cloud-kerberos-trust)で説明します[[1]](#ch73-ref-1)[[2]](#ch73-ref-2)[[4]](#ch73-ref-4)。

この方式では、次の課題に対処する必要があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 異なるディレクトリの同期と方式選択 | 別々のディレクトリである AD DS と Entra ID の属性を整合させ、規模や構成に合う同期基盤を選ぶ | Entra Connect Sync（コネクタ空間・メタバース）と Entra Cloud Sync（クラウド規則＋軽量エージェント・gMSA） |
| 移行や改名に耐えるアカウント対応付け | ユーザー名変更やフォレスト移行でもクラウド側アカウントとの結び付きを失わず、既存のクラウドアカウントを誤って照合して乗っ取られることを防ぐ | `sourceAnchor`（`mS-DS-ConsistencyGuid`）と `ImmutableId`、ハード／ソフトマッチ抑止設定 |
| クラウド認証の可用性と AD 側への依存 | サインイン検証の場所と AD 側負荷・障害時の継続性、パスワード入力省略の経路を設計する | PHS（PBKDF2 変換）・パススルー認証（PTA）・フェデレーション、Primary Refresh Token（PRT）と Seamless SSO |
| パスワードレスからオンプレミスのリソースへの認証連携 | 証明書を配らずに WHfB や FIDO2 のサインインからオンプレミス Kerberos 認証を成立させる | Cloud Kerberos Trust（`AzureADKerberos`・`krbtgt_AzureAD` による部分 TGT と DC での完全な TGT 交換） |
| 同期基盤とハイブリッド信頼からの特権保護 | 複製権限を持つ同期サーバーや `AzureADKerberos` が、AD とクラウドのあいだの侵害経路にならないようにする | 同期サーバー（待機系・Cloud Sync 含む）の Tier 0 保護、ステージングモード、`AzureADKerberos` の PRP |

<a id="ch73-overview-2aa5892" name="ch73-overview-2aa5892"></a>

### 1.3 全体像

AD DS と Entra ID のあいだで動く同期と認証の3つの経路を[図73-1](#figure-73-hybrid-identity-entra-connect-04)に示します。

<a id="figure-73-hybrid-identity-entra-connect-04" name="figure-73-hybrid-identity-entra-connect-04"></a>

![図73-1 AD DS と Entra ID をつなぐ3つの経路](../images/73-hybrid-identity-entra-connect-04.png)

**図73-1**　AD DS と Entra ID をつなぐ3つの経路

[図73-1](#figure-73-hybrid-identity-entra-connect-04)のとおり、ハイブリッド環境は3つの経路に分かれます。1つ目はオンプレミスからクラウドへ渡る同期の経路で、同期サーバー（またはプロビジョニングエージェント）が DC の変更を読み取って Entra ID へ書き込みます。2つ目は Windows 端末からクラウドへのサインインで、パスワード検証方式（PHS・PTA・フェデレーション）とシングルサインオン（SSO：PRT・Seamless SSO）が関わります。3つ目はオンプレミスのリソースへの Kerberos 認証で、端末が Entra ID から受け取った部分 TGT を書き込み可能な DC で完全な TGT へ交換し、[サービスチケット](../GLOSSARY.md#term-service-ticket)を取得します。クラウドへのサインインが成功しても、3つ目の TGT 交換には DC への到達が必要です。

<a id="ch73-basics" name="ch73-basics"></a>

## 2. 基本：アカウント同期・サインイン方式と Cloud Kerberos Trust の仕組み

<a id="ch73-directory-boundary" name="ch73-directory-boundary"></a>

### 2.1 AD DS と Microsoft Entra ID の違い

AD DS のドメインと Microsoft Entra ID のテナントは、DC どうしが MS-DRSR のプロトコルで複製し合うような同じ種類のディレクトリではありません。両者はデータの構造、識別子、認証のプロトコル、管理の手段が異なる、別々のディレクトリです[[1]](#ch73-ref-1)。両者の違いを項目ごとに整理すると、次のとおりです。

| 比較軸 | オンプレミス AD DS | Microsoft Entra ID |
|---|---|---|
| 構造と階層 | フォレスト・ドメイン・組織単位（OU）のツリー階層。位置は、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）の識別名（[DN](../GLOSSARY.md#term-dn)）で表す（[第1章 2.4節](01-domains-forests.md#ch01-identifiers)） | テナント単位のフラットなディレクトリ（OU 階層やグループポリシーオブジェクト（GPO）リンクの概念はない） |
| 主体の不変識別子 | ドメイン[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）＋[相対識別子](../GLOSSARY.md#term-rid)（RID）（`objectSid`）および [`objectGUID`](../GLOSSARY.md#term-object-guid)（[第36章 2.3節](36-security-identifiers.md#ch36-identity-comparison)） | テナント内で発行されるグローバル一意識別子（GUID）形式の `ObjectId`（同期オブジェクトは `ImmutableId` で対応付け） |
| 主な認証・参照プロトコル | Kerberos、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）、LDAP／[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）、Server Message Block（SMB）、リモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)） | OpenID Connect（OIDC）、OAuth 2.0、Security Assertion Markup Language（SAML）2.0、WS-Federation、Microsoft Graph（HTTPS） |
| 端末管理と認可制御 | ドメイン参加、GPO（内部は[グループポリシー コンテナー](../GLOSSARY.md#term-gpc)（GPC）と[グループポリシー テンプレート](../GLOSSARY.md#term-gpt)（GPT））、NTFS／AD の[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL） | Entra Join／Hybrid Entra Join、条件付きアクセス（Conditional Access）、ロールベースアクセス制御（RBAC）ロール、Intune（モバイルデバイス管理（MDM）） |
| 特権ロールの関係 | Domain Admins／Enterprise Admins | Global Administrator／Privileged Role Administrator（**同期しても管理者権限は自動継承されない**） |

ハイブリッド環境では、広く標準化された認証プロトコルの上に、AD DS と Microsoft Entra ID それぞれの実装と拡張が組み合わさっています。標準仕様の役割と、AD／Entra ID 固有の拡張・実装の違いは次のとおりです。

| 技術の層 | 標準仕様・プロトコル | AD DS／Microsoft Entra ID での実装・拡張 |
|---|---|---|
| クラウド認証・認可 | OIDC／OAuth 2.0、SAML 2.0、FIDO2（WebAuthn／CTAP） | Entra ID の条件付きアクセス、デバイス結合型の Primary Refresh Token（PRT）、Microsoft Entra ロールベースアクセス制御（RBAC） |
| オンプレミス認証 | Kerberos v5（RFC 4120） | AD の特権属性証明書（[PAC](../GLOSSARY.md#term-pac)）、読み取り専用ドメインコントローラー（RODC）とパスワード複製ポリシー（PRP）、Seamless SSO 用 `AZUREADSSOACC$`、Cloud Kerberos Trust 用 `AzureADKerberos`・`krbtgt_AzureAD` による部分 TGT 交換 |
| ディレクトリ同期 | LDAP（検索・DirSync コントロール）、HTTPS | Entra Connect Sync のコネクタ空間・メタバース、`sourceAnchor`（`mS-DS-ConsistencyGuid`）、MS-DRSR を使うパスワードハッシュ同期（PBKDF2-HMAC-SHA256 変換） |

利用者が両方へ同じ `taro@example.com` という[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）でサインインできるのは、同期エンジンが AD DS のユーザーの属性を読み、Entra ID の対応するユーザーへ定期的に書き込み、認証の仕組みが両者をつないでいるからです。1つのディレクトリを共有しているわけではないので、AD でユーザーを別の OU へ移しても、クラウドのロールや権限は変わりません。クラウドで条件付きアクセスに多要素認証（MFA）を求めても、社内のファイルサーバーへの SMB のアクセスに MFA がかかるわけではありません。それぞれの制御は、それぞれの側の認証と認可の中で働きます。

さらに詳しく：[3.1 AD のコネクタアカウントの権限とステージングモード](#ch73-connector-staging)、[第76章 Active Directory からクラウド ID への移行の仕組み](76-cloud-identity-migration.md#ch76-overview)

<a id="ch73-connect-sync-flow" name="ch73-connect-sync-flow"></a>

### 2.2 Entra Connect Sync と Entra Cloud Sync の同期の仕組み

AD のオブジェクトを Entra ID へ届ける仕組みには、オンプレミスのサーバーで同期エンジンを動かす Entra Connect Sync と、エンジンをクラウドに置く Cloud Sync の2つがあります。

<a id="ch73-connect-sync-flow-4140928" name="ch73-connect-sync-flow-4140928"></a>

#### 2.2.1 コネクタ空間とメタバースを経由する同期の段階

Microsoft Entra Connect Sync は、AD の変更をいったん同期のサーバーのデータベースに取り込み、結合と変換をしてから Entra ID へ書き出します。このデータベースは SQL Server で、既定ではインストーラーに同梱の SQL Server Express LocalDB です。中には、接続先ごとの写しの領域であるコネクタ空間（Connector Space、CS）と、両側を結び付ける中央の領域であるメタバース（Metaverse、MV）があり、オブジェクトの状態を管理しながら同期します[[1]](#ch73-ref-1)[[4]](#ch73-ref-4)。AD の変更とパスワードのハッシュが、同期のサーバーを通って Entra ID へ届く経路を[図73-2](#figure-73-hybrid-identity-entra-connect-01)に示します。

<a id="figure-73-hybrid-identity-entra-connect-01" name="figure-73-hybrid-identity-entra-connect-01"></a>

![図73-2 同期のサーバーを通るオブジェクトの同期とパスワード ハッシュ同期](../images/73-hybrid-identity-entra-connect-01.png)

**図73-2**　同期のサーバーを通るオブジェクトの同期とパスワード ハッシュ同期

[図73-2](#figure-73-hybrid-identity-entra-connect-01)のとおり、オブジェクトの変更もパスワードのハッシュも DC から Entra ID へ直接届くのではなく、どちらも同期のサーバーを経由します。オブジェクトの同期では、AD から読み取った変更（1: Import）を同期のサーバーのデータベース内にある AD のコネクタ空間へ入れ、メタバースで結合と変換（2）をして、Entra ID のコネクタ空間からクラウドへ反映します（3: Export）。一方、パスワードハッシュ同期（PHS）はコネクタ空間もメタバースも通らず、同期のサーバーのエージェントが複製の権利を使って DC からハッシュを読み出し、変換した値を約 2分ごとに Entra ID へ送ります（[2.4節](#ch73-cloud-sign-in-8d01e96)）。どちらの経路でも AD を読む主体は同期のサーバーであるため、同期のサーバーは DC と同じ境界で守る必要があります（[3.1.1節](#ch73-connector-staging-f41ee9c)）。

同期のスケジューラーは、既定で 30分ごとに Import、Synchronization、Export の3つの段階を実行します[[4]](#ch73-ref-4)。その流れを[図73-3](#figure-73-hybrid-identity-entra-connect-05)に示します。

<a id="figure-73-hybrid-identity-entra-connect-05" name="figure-73-hybrid-identity-entra-connect-05"></a>

![図73-3 同期サイクルの Import・Synchronization・Export](../images/73-hybrid-identity-entra-connect-05.png)

**図73-3**　同期サイクルの Import・Synchronization・Export

[図73-3](#figure-73-hybrid-identity-entra-connect-05)が示すように、同期サイクルは AD DS、同期のサーバー、Microsoft Entra ID のあいだで 3つの段階を順に回します。1 の Import で同期のサーバーが両側の変更を取り込み、2 の Synchronization でオブジェクトを結合して属性を変換し、相手へ送る変更を決めます。3 の Export でその変更を相手へ書き出します。なお、AD DS 側への書き出しは書き戻しを有効にしている場合に限られ、Entra ID へ書き出した内容は次の Import で読み直して反映を確認します。

1. **Import（Delta／Full Import）**: AD DS と Entra ID の両方から変更を読み取り、それぞれのコネクタ空間に入れます。AD からは、LDAP の DirSync コントロールで前回からの差分を確認します。この段階では、まだ相手の側へは何も書き込みません。
2. **Synchronization（Delta／Full Sync）**: 受け入れ側の同期規則（Inbound Sync Rules）に従い、AD のコネクタ空間のオブジェクトをメタバースのオブジェクトに結合（Join）するか、新しく投影（Projection）し、属性を変換します。続いて送り出し側の同期規則（Outbound Sync Rules）に従い、メタバースから相手のコネクタ空間へ書き出す変更（Pending Exports）を計算します[[4]](#ch73-ref-4)。
3. **Export**: コネクタ空間にたまった Pending Exports を、Entra ID へ送ります。書き戻しの機能を有効にしている場合は、AD の一部の属性へも書きます。次の Import で相手の側からその変更を読み直して確かめる（Confirming Import）と、1つの変更の同期が完結します[[4]](#ch73-ref-4)。

送る前の変更が Pending Exports としてデータベースに残るので、同期規則を変えたときや、誤って多くのユーザーを同期の対象の OU から外したときでも、実際にクラウドへ送る前に、作成、更新、削除される予定のオブジェクトを調べられます。この確認に使うのが、[3.1.2節](#ch73-connector-staging-5252889)のステージングモードです。

同期の段階は、同期のサーバーで開く Synchronization Service Manager（`miisclient.exe`）で確かめられます。画面の上にある4つのボタン（`Operations`、`Connectors`、`Metaverse Designer`、`Metaverse Search`）のうち、`Operations` は実行の履歴、`Connectors` はコネクタの一覧、`Metaverse Search` はメタバースのオブジェクトの検索に使います。

実機で確かめる：[4.2 同期の実行履歴とオブジェクトの対応を確認する](#ch73-observe-connect-sync-flow)

<a id="ch73-connect-sync-flow-471d61b" name="ch73-connect-sync-flow-471d61b"></a>

#### 2.2.2 Microsoft Entra Cloud Sync との違い

**Microsoft Entra Cloud Sync** は、Entra Connect Sync と同期エンジンおよび構成規則を置く場所が異なります[[1]](#ch73-ref-1)[[10]](#ch73-ref-10)。両方式の主な違いは次のとおりです。

| 比較軸 | Microsoft Entra Connect Sync | Microsoft Entra Cloud Sync |
| --- | --- | --- |
| 同期エンジンと規則を置く場所 | オンプレミスの同期サーバー（ローカル SQL Server／LocalDB 上のコネクタ空間・メタバース） | クラウド側（Microsoft Entra 管理センターで規則を集中管理） |
| オンプレミスの構成要素 | 同期サーバー本体（AD DS コネクタアカウント `MSOL_*` を使用） | 軽量なプロビジョニングエージェント（gMSA で動作、自動更新） |
| 高可用性（HA） | アクティブ1台＋ステージングモードの待機系を手動切替 | 複数エージェントを同時稼働可能（Microsoft は3台を推奨）[[10]](#ch73-ref-10)[[11]](#ch73-ref-11) |
| 切断された複数フォレスト | ネットワーク到達や複雑な構成が必要 | [信頼関係](../GLOSSARY.md#term-ad-trust)のない切断フォレストごとにエージェントを配置して1テナントへ同期可能[[10]](#ch73-ref-10) |
| 規模の上限 | ドメインごとのオブジェクト数に上限なし、グループは25万人まで | ドメインごとに15万オブジェクト、グループは5万メンバーまで[[10]](#ch73-ref-10) |
| デバイス同期・高度な属性規則 | Hybrid Entra Join 用デバイス同期や複雑なカスタム同期規則に標準対応 | デバイス同期は別途有効化が必要。一部属性フィルターや高度なカスタム変換は Connect Sync 固有[[10]](#ch73-ref-10) |
| サーバーの保護位置づけ | 本番系・ステージング系とも Tier 0 として保護[[6]](#ch73-ref-6)[[7]](#ch73-ref-7) | プロビジョニングエージェントを置くサーバーも Tier 0 として保護[[11]](#ch73-ref-11) |

2つの同期の仕組みについて、同期エンジンがどこにあり、オンプレミスに何を置くかを[図73-4](#figure-73-hybrid-identity-entra-connect-06)で比べます。

<a id="figure-73-hybrid-identity-entra-connect-06" name="figure-73-hybrid-identity-entra-connect-06"></a>

![図73-4 同期エンジンの置き場所の違い](../images/73-hybrid-identity-entra-connect-06.png)

**図73-4**　同期エンジンの置き場所の違い

[図73-4](#figure-73-hybrid-identity-entra-connect-06)のとおり、Entra Connect Sync と Entra Cloud Sync の大きな違いは同期エンジンと構成をどこに置くかにあります。Entra Connect Sync は同期エンジンとデータベースをオンプレミスのサーバーに持つため、稼働する1台が止まると同期も止まります。待機系は別のサーバーをステージングモード（[3.1.2節](#ch73-connector-staging-5252889)）で用意して切り替えます[[4]](#ch73-ref-4)[[10]](#ch73-ref-10)。これに対し Entra Cloud Sync は同期の処理と構成をクラウド側に持ち、オンプレミスにはプロビジョニングエージェントだけを複数台置けるため、1台が止まっても残りのエージェントが処理を続けられます。Microsoft は新しい同期の機能を Cloud Sync に優先して加えるとしており、Entra Connect Sync 2.6.91.0（2026年9月）には Cloud Sync への移行を案内する機能が加わりました[[10]](#ch73-ref-10)[[12]](#ch73-ref-12)。

<a id="ch73-sync-scope-hybrid-join" name="ch73-sync-scope-hybrid-join"></a>

#### 2.2.3 同期の範囲と、Hybrid Entra Join のためのデバイスの同期

同期の既定の構成は、構成したフォレストのほとんどのドメインのほとんどのオブジェクトを Entra ID へ届けます。ドメイン、OU、属性（および初回インストール時のグループ）で、同期するオブジェクトを限定できます[[29]](#ch73-ref-29)。また、Entra Connect Sync と Cloud Sync のどちらでも、**`isCriticalSystemObject`** 属性が `True` のオブジェクトは自動的に除外されます。組み込みの `Administrator` のほか、`Domain Admins` と `Enterprise Admins` のグループが対象で、同期エンジンはこの2つのグループを既定では Entra ID に同期しません[[29]](#ch73-ref-29)。ただし、これらの特権グループに追加された一般の AD ユーザー オブジェクト自体は自動では除外されないため、特権アカウントを同期対象から外すには管理者が OU や属性のフィルタリングを明示的に構成してください[[29]](#ch73-ref-29)。

Hybrid Entra Join の端末を Entra ID に登録するには、端末のコンピューターオブジェクトがある OU を同期の対象にし、デバイスの既定の属性を同期の構成から除外しないことが要ります[[30]](#ch73-ref-30)。加えて、マネージド ドメインでは Entra Connect のウィザードなどで AD に[サービス接続ポイント](../GLOSSARY.md#term-scp)（Service Connection Point、SCP）を構成し、端末が組織内のネットワークから次の URL へ到達できる必要があります[[30]](#ch73-ref-30)。

- `https://enterpriseregistration.windows.net`
- `https://login.microsoftonline.com`
- `https://device.login.microsoftonline.com`（Seamless SSO を使う場合は `https://autologon.microsoftazuread-sso.com` も必要）

TLS を中継して検査するプロキシを使う環境では、`device.login.microsoftonline.com` と `enterpriseregistration.windows.net` への通信を検査の対象から外してください[[30]](#ch73-ref-30)。

同期のオプション機能として、クラウド側でのセルフサービス パスワードリセット（SSPR）などのパスワード変更をオンプレミスの AD へ戻す**パスワードの書き戻し（Password Writeback）**があります。書き戻しを有効にする場合は、AD DS コネクタアカウントにパスワードリセット権限が必要です（[3.1.1節](#ch73-connector-staging-f41ee9c)）[[7]](#ch73-ref-7)。また、同期エラーや同期サーバーの状態は、クラウドから監視する Microsoft Entra Connect Health エージェントで継続的に把握できます。

さらに詳しく：[3.1 AD のコネクタアカウントの権限とステージングモード](#ch73-connector-staging)、[3.3 設定値・既定値・上限の一覧](#ch73-values)

実機で確かめる：[4.2 同期の実行履歴とオブジェクトの対応を確認する](#ch73-observe-connect-sync-flow)

<a id="ch73-source-anchor" name="ch73-source-anchor"></a>

### 2.3 sourceAnchor によるアカウントの対応付け

同期では、同じ人を表す AD のユーザーと Entra ID のユーザーを、変わらない値で結び付けておく必要があります。この値が **`sourceAnchor`** で、Entra ID の側では **`ImmutableId`** と呼ばれます[[5]](#ch73-ref-5)。

<a id="ch73-source-anchor-2366a06" name="ch73-source-anchor-2366a06"></a>

#### 2.3.1 sourceAnchor と mS-DS-ConsistencyGuid

以前の Entra Connect（1.1.486.0以前）は、AD の `objectGUID` を `sourceAnchor` に使っていました。値は Base64 の文字列として `ImmutableId` に入ります。1.1.524.0以降の新しい導入では、ユーザーの `sourceAnchor` に **`mS-DS-ConsistencyGuid`** 属性を使えるようになりました。この場合、同期規則は次のように働きます。`mS-DS-ConsistencyGuid` が空のユーザーについては、Entra Connect がその `objectGUID` の値を `mS-DS-ConsistencyGuid` へ書き込み、値が入った後に Entra ID へ送ります。ユーザー以外のオブジェクトには、引き続き `objectGUID` を使います[[5]](#ch73-ref-5)。

`objectGUID` をそのまま使わないのは、ユーザーを別のフォレストへ移すと、移した先で新しいオブジェクトが作られ、`objectGUID` が変わるためです。`sourceAnchor` が変わると、Entra ID は別の人として扱います。`mS-DS-ConsistencyGuid` は書き込める属性なので、移行のときに元の値を引き継げば、クラウドの側のユーザー（メールボックスや OneDrive など）との対応を保てます[[5]](#ch73-ref-5)。この書き込みのため、AD のコネクタアカウントには `mS-DS-ConsistencyGuid` への書き込みの権限が要ります（[3.1.1節](#ch73-connector-staging-f41ee9c)）。Express の設定のインストールでは、すでに `mS-DS-ConsistencyGuid` に値を持つオブジェクトがあると、ほかのアプリケーションが使っていると判断して `objectGUID` を使います[[5]](#ch73-ref-5)。

ユーザーを別のフォレストへ移したときの `sourceAnchor` の扱いを、2つの方式について[図73-5](#figure-73-hybrid-identity-entra-connect-07)に示します。

<a id="figure-73-hybrid-identity-entra-connect-07" name="figure-73-hybrid-identity-entra-connect-07"></a>

![図73-5 ユーザーを別のフォレストへ移したときの sourceAnchor](../images/73-hybrid-identity-entra-connect-07.png)

**図73-5**　ユーザーを別のフォレストへ移したときの sourceAnchor

[図73-5](#figure-73-hybrid-identity-entra-connect-07)から読み取れるように、`objectGUID` を使う以前の方式では、移した先のフォレストで新しいオブジェクトが作られると `objectGUID` とともに `sourceAnchor` も変わるため、Entra ID は別の利用者として扱ってしまいます。これに対して `mS-DS-ConsistencyGuid` を使う方式では、移行時に元の値を新しいオブジェクトの `mS-DS-ConsistencyGuid` へ引き継げるため、`sourceAnchor` を変えずに済む仕組みです。

`sourceAnchor` に使う属性は、最初のインストールのときにしか選べません。AD のオブジェクトをいったんコネクタ空間へ取り込んだ後は、そのオブジェクトの `sourceAnchor` の値も変えられません[[5]](#ch73-ref-5)。

<a id="ch73-observe-sourceanchor-guid-base64" name="ch73-observe-sourceanchor-guid-base64"></a>

#### 2.3.2 同期対象ユーザーの objectGUID と mS-DS-ConsistencyGuid の表示

同期済みのユーザーでは、`objectGUID` と同じ 16バイトの値が `mS-DS-ConsistencyGuid` に書き込まれており、Base64 文字列へ変換すると Entra ID の `ImmutableId` と一致します。ドメインコントローラー（または `ActiveDirectory` モジュールを導入した管理端末）の PowerShell で同期対象 OU のユーザーを表示すると次のようになります（`-SearchBase` の OU パスは環境の同期対象 OU に合わせて指定してください）。

```powershell
$u=Get-ADUser -SearchBase 'OU=SyncUsers,DC=ad,DC=example,DC=com' -Filter * -Properties objectGUID,'mS-DS-ConsistencyGuid' | Select-Object -First 3; $u | ForEach-Object { $cg=$_.'mS-DS-ConsistencyGuid'; [pscustomobject]@{ Sam=$_.SamAccountName; ObjectGuidB64=[Convert]::ToBase64String($_.ObjectGUID.ToByteArray()); ConsistencyGuidB64=if($cg){[Convert]::ToBase64String($cg)}else{'(unset)'} } } | Format-Table -AutoSize
```

<a id="ch73-screen-verify-60-05" name="ch73-screen-verify-60-05"></a>

![画面73-1 同期対象ユーザーの objectGUID および mS-DS-ConsistencyGuid の Base64 変換結果](../images/captures/VERIFY-70-05.png)

**画面73-1**　同期対象ユーザーの objectGUID および mS-DS-ConsistencyGuid の Base64 変換結果

[画面73-1](#ch73-screen-verify-60-05)では、同期対象の 3ユーザーすべてで `mS-DS-ConsistencyGuid` に `objectGUID` と同じバイト列が書き込まれており、Base64 文字列が完全に一致しています。別フォレストへ移行するとき、`mS-DS-ConsistencyGuid` に同じ値を引き継げばクラウド側の同一 `ImmutableId` との結び付きを維持できます。

<a id="ch73-source-anchor-7978b8b" name="ch73-source-anchor-7978b8b"></a>

#### 2.3.3 既存のクラウドのユーザーとの照合

同期を始める前から Entra ID にユーザーがある場合、Entra ID は、新しく届いたオブジェクトを既存のユーザーと照合します。照合はまず `sourceAnchor` と `ImmutableId` の一致で行い、これをハードマッチ（hard match）と呼びます。見つからなければ、UPN か、`proxyAddresses` のうちのプライマリの SMTP アドレスの一致で照合し、これをソフトマッチ（soft match）と呼びます。一致すると、クラウドで管理していたユーザーはオンプレミスで管理するユーザーに変わり、AD に値のある属性はすべて AD の値で上書きされます。照合が行われるのは、オンプレミスから新しく届いたオブジェクトだけです[[13]](#ch73-ref-13)。

オンプレミスの複数のドメインの間や、すでに同期したオブジェクトとの間で `userPrincipalName` や `proxyAddresses` が重複していると、Export のときに重複属性エラー（`InvalidSoftMatch`／`AttributeValueMustBeUnique`）になります。重複は、AD DS 側のフォレスト全体の UPN 一意性検査（エラー `8648` とイベント `2974`。[第71章 2.5節](71-ad-operational-event-logs.md#ch71-search-ldap)）や `IdFix` ツールで見つけて、解消してください[[5]](#ch73-ref-5)[[13]](#ch73-ref-13)。

この照合は、AD を侵害した攻撃者にとって、クラウドのアカウントを乗っ取る経路になり得ます。たとえば、AD の一般のユーザーの UPN やメールアドレスを、クラウドの管理者と同じ値に書き換えて同期させる方法です。Entra ID は既定で、管理者のロールを持つクラウドのユーザーとオンプレミスのユーザーをソフトマッチしません。2026年7月1日から、特権のロールを割り当てられているか、割り当ての資格を持つクラウドのユーザーと、すでに `onPremisesObjectIdentifier` を持つユーザーへのハードマッチも止めています。テナント全体でソフトマッチとハードマッチを止める設定（`BlockSoftMatchEnabled`、`BlockCloudObjectTakeoverThroughHardMatchEnabled`）もあり、Microsoft は照合が必要な期間以外は有効にしておくよう勧めています[[13]](#ch73-ref-13)。

> [!WARNING]
> Microsoft は、オンプレミスのアカウントを、クラウドにすでにある管理者のアカウントと同期させないよう強く推奨しています[[13]](#ch73-ref-13)。クラウドの特権のロールは、同期の対象にしないクラウド専用のアカウントに割り当てます。そうすれば、AD が侵害されても、同期を通じてクラウドの管理者のアカウントを書き換えられることがありません[[6]](#ch73-ref-6)[[13]](#ch73-ref-13)（AD への依存を減らす前にこの保護を確かめる確認条件は[第76章 2.4.1節](76-cloud-identity-migration.md#ch76-gates-foundation)にあります）。

さらに詳しく：[3.1.1 同期のサーバーを Tier 0 として扱う理由](#ch73-connector-staging-f41ee9c)

<a id="ch73-cloud-sign-in" name="ch73-cloud-sign-in"></a>

### 2.4 クラウドへのサインインの方式とパスワードハッシュ同期

同期でユーザーが Entra ID に作られても、利用者がクラウドへサインインするときに入力したパスワードを、どこで検証するかは別に決めます。AD DS 側から見た認証負荷と依存関係、オンプレミスが止まったときの影響を3つの方式で比べると次のとおりです[[1]](#ch73-ref-1)[[8]](#ch73-ref-8)[[14]](#ch73-ref-14)。

| 認証方式 | 資格情報の検証場所 | AD 側の負荷と依存 | オンプレミス障害時の継続性 | セキュリティ・運用上の特徴 |
|---|---|---|---|---|
| **パスワードハッシュ同期（PHS）** | Microsoft Entra ID 側（同期済みの派生ハッシュと照合） | 約 2分ごとの MS-DRSR 差分読み取りのみで、サインインごとの DC 負荷はない | **継続可能**（オンプレミス DC や回線が全断してもクラウドサインインは動く） | 漏えい資格情報検知（Identity Protection）に標準対応し、構成が最もシンプル[[8]](#ch73-ref-8) |
| **パススルー認証（PTA）** | オンプレミス AD DS 側（軽量エージェントがアウトバウンド接続で中継） | クラウドサインインのたびにエージェント経由で DC が資格情報を検証する | オンプレミス DC または全 PTA エージェント停止時はサインイン不可（PHS をバックアップ併用しない場合） | パスワードもその派生値もクラウドに保存しない。AD のアカウントの状態とパスワードのポリシーを、サインインのその時に反映できる[[14]](#ch73-ref-14)[[19]](#ch73-ref-19) |
| **フェデレーション（Active Directory フェデレーション サービス（AD FS）など）** | オンプレミスのフェデレーション サーバー（SAML／WS-Fed トークン発行） | サインインのたびに AD FS サーバーおよび背後の DC へ依存する | AD FS 基盤や回線停止時はサインイン不可 | 特殊なスマートカードやサードパーティ MFA 要件がある場合の選択肢だが、インフラ維持とトークン署名証明書（Golden SAML 対策）の Tier 0 保護負荷が高い[[1]](#ch73-ref-1)[[6]](#ch73-ref-6)（AD FS をなくす手順は[第76章 2.4.2節](76-cloud-identity-migration.md#ch76-gates-federation)） |

PHS では、オンプレミスの AD や PTA のエージェントが止まっても、クラウドへのサインインは続きます。その代わり、AD のアカウントの状態はすぐには反映されません。アカウントの無効化は次の同期のサイクルで届きますが、パスワードの期限切れとロックアウトの状態は Entra Connect では同期されません[[14]](#ch73-ref-14)。PTA はサインインのたびにオンプレミスのエージェントが AD でパスワードを検証するので、AD の状態がその時に反映されます。エージェントは外向きの接続（443番ポート、失効リストの取得に80番ポート）だけを使い、Microsoft は3台を置くことと、エージェントのサーバーを Tier 0 として扱うことを勧めています[[14]](#ch73-ref-14)[[19]](#ch73-ref-19)。

表のとおり、サインインの継続性はパスワードをどこで検証するかで決まります。PHS では Entra ID 自身が検証するため、オンプレミスの DC や回線が止まってもクラウドへのサインインは続きます。一方、PTA ではオンプレミスの認証エージェントが、フェデレーションでは AD FS などが検証するため、これらが止まるとサインインできなくなります（PTA に PHS を併用しない場合）。

<a id="ch73-cloud-sign-in-8d01e96" name="ch73-cloud-sign-in-8d01e96"></a>

PHS については、AD の NT ハッシュ（MD4）がそのままクラウドに送られ、クラウドのデータが漏れればオンプレミスで Pass-the-Hash に使われる、という心配がよく聞かれます。実際の処理は、NT ハッシュそのものを送らない作りになっています[[8]](#ch73-ref-8)。処理の流れを[図73-6](#figure-73-hybrid-identity-entra-connect-10)に示します。

<a id="figure-73-hybrid-identity-entra-connect-10" name="figure-73-hybrid-identity-entra-connect-10"></a>

![図73-6 クラウドへ送るパスワード ハッシュの作り方](../images/73-hybrid-identity-entra-connect-10.png)

**図73-6**　クラウドへ送るパスワード ハッシュの作り方

[図73-6](#figure-73-hybrid-identity-entra-connect-10)の流れでは、PHS のエージェントがまず DC にハッシュを要求し、暗号化された応答を受け取ります（1・2）。続いてエージェント自身が MD4 のハッシュにソルトを加え、PBKDF2 で 32バイトのハッシュを作り直し（3）、その値を TLS で Entra ID へ送ります（4）。したがって、Entra ID に保存されるのは AD の MD4 ハッシュそのままではなく、さらにハッシュ変換した値です。

1. 同期のサーバーのパスワードハッシュ同期のエージェントは、2分ごとに、DC どうしの複製と同じ MS-DRSR のプロトコルで、DC に保存されたパスワードのハッシュ（`unicodePwd`）を要求します。このため、[3.1.1節](#ch73-connector-staging-f41ee9c)の2つの複製の拡張権利が要ります[[8]](#ch73-ref-8)。
2. DC は、RPC のセッション鍵とソルトから作った MD5 の値を鍵にして MD4 のハッシュを暗号化して送り、エージェントはそれを元の16バイトの MD4 のハッシュに戻します。エージェントが平文のパスワードを見ることはありません[[8]](#ch73-ref-8)。
3. エージェントは16バイトのハッシュを16進の文字列にし、UTF-16でバイト列に戻して64バイトにします。これにユーザーごとの10バイトのソルトを加え、**HMAC-SHA256 を1,000回繰り返す PBKDF2** で32バイトのハッシュを作ります[[8]](#ch73-ref-8)。
4. エージェントは、この32バイトのハッシュにソルトと繰り返しの回数を付けて、TLS で Entra ID へ送ります。利用者がクラウドでサインインすると、入力したパスワードに同じ処理をして、保存された値と比べます[[8]](#ch73-ref-8)。

Entra ID に送られて保存されるのは、MD4 のハッシュをさらにハッシュした値なので、それを手に入れても、オンプレミスでの Pass-the-Hash には使えません。パスワードのハッシュは同期のサーバーの SQL のデータベースにも保存されず、メモリーの上で処理されるだけです[[8]](#ch73-ref-8)。

<a id="ch73-observe-phs-config-and-events" name="ch73-observe-phs-config-and-events"></a>

#### 2.4.1 パスワード ハッシュ同期の構成とイベントの表示

パスワードハッシュ同期が有効な Entra Connect サーバーでは、`Get-ADSyncAADPasswordSyncConfiguration` が `Enabled : True` を表示します。`Windows Logs` → `Application`（Windows ログ → アプリケーション）のソース **`Directory Synchronization`** には、30分周期のハートビート（イベント ID `653`・`654`）、変更送信（`656`・`657`）、障害（`611`・`652`・`655`）が記録されます[[28]](#ch73-ref-28)。イベントビューアーの XML フィルターと PowerShell の `Get-WinEvent -FilterXPath` で共通して使える XPath 1.0 式は次のとおりです。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[Provider[@Name='Directory Synchronization'] and (EventID=653 or EventID=654 or EventID=655 or EventID=656 or EventID=657 or EventID=611 or EventID=652)]]
```

```powershell
Import-Module ADSync
Get-ADSyncAADPasswordSyncConfiguration -SourceConnector 'ad.example.com' -ErrorAction SilentlyContinue | Format-List
Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Directory Synchronization'; Id=653,654,656,657,611,906} -MaxEvents 8 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated,Id,LevelDisplayName -AutoSize
```

<a id="ch73-screen-verify-60-08" name="ch73-screen-verify-60-08"></a>

![画面73-2a Entra Connect のパスワード ハッシュ同期構成と Application ログ確認](../images/captures/VERIFY-70-08.png)

**画面73-2a**　Entra Connect のパスワード ハッシュ同期構成と Application ログ確認

<a id="ch73-screen-verify-60-08-ev" name="ch73-screen-verify-60-08-ev"></a>

![画面73-2b イベントビューアーで見た Application ログ（Directory Synchronization のイベント 611）一覧](../images/captures/VERIFY-70-08-ev.png)

**画面73-2b**　イベントビューアーで見た Application ログ（`Directory Synchronization` のイベント 611、RPC Error 8453）一覧

<a id="ch73-screen-verify-60-08-ev-prop" name="ch73-screen-verify-60-08-ev-prop"></a>

![画面73-2c イベントビューアーで見たイベント 611 のプロパティ（PHS のドメイン単位のエラー・全般タブ）](../images/captures/VERIFY-70-08-ev-prop.png)

**画面73-2c**　イベントビューアーで見たイベント 611 のプロパティ（PHS のドメイン単位のエラー・全般タブ）

| イベント ID | ログ名 / ソース | 意味と読み方 |
|---|---|---|
| `653` / `654` | `Application` / `Directory Synchronization` | PHS チャネルのハートビート（ping）の開始・完了（保留中の変更がない待機中は 30分周期で記録され、直近 3時間以内に `654` があれば疎通正常）[[28]](#ch73-ref-28) |
| `656` / `657` | `Application` / `Directory Synchronization` | パスワード変更検出時（またはフル同期時）のハッシュ同期要求・応答メッセージ（バッチの開始・完了は `650` / `651`）[[28]](#ch73-ref-28) |
| `611` / `652` / `655` | `Application` / `Directory Synchronization` | ドメイン単位の PHS エラー（`611`）、同期操作エラー（`652`）、ハートビート ping エラー（`655`）[[28]](#ch73-ref-28) |

[画面73-2a](#ch73-screen-verify-60-08)では、オンプレミス AD の `SourceConnector` から Entra ID の `TargetConnector` に対してパスワードハッシュ同期が `Enabled : True` になっています。イベントビューアーで `Directory Synchronization` のイベントを絞り込んだ画面が[画面73-2b](#ch73-screen-verify-60-08-ev)です。PHS のドメイン単位のエラー（イベント `611`）が約 2分ごとに記録された状態で、一覧の下のペインには `RPC Error 8453 : Replication access was denied`（複製へのアクセスが拒否された）と表示されています。そのうち 1件の［全般］タブを開いた画面が[画面73-2c](#ch73-screen-verify-60-08-ev-prop)です。正常な待機中は 30分周期でハートビートの `653`・`654` が記録されるため、運用では、直近 3時間以内の `654` の有無と障害イベント（`611`・`652`・`655`）が 0件であることで稼働を判断できます[[28]](#ch73-ref-28)。

さらに詳しく：[3.1.1 同期のサーバーを Tier 0 として扱う理由](#ch73-connector-staging-f41ee9c)、[第30章](30-passwords-secrets.md#ch30-phs)

<a id="ch73-seamless-sso-prt" name="ch73-seamless-sso-prt"></a>

### 2.5 Seamless SSO と PRT によるシングルサインオン

[2.4節](#ch73-cloud-sign-in)の方式は、パスワードをどこで検証するかを決めます。社内の PC で Windows にサインインした利用者が、クラウドのアプリを開くたびにパスワードを入力し直さなくて済むようにする仕組みは、これとは別にあります。古くからある **Seamless Single Sign-On（Seamless SSO）** と、Hybrid Entra Join または Entra Join のデバイスで使われる **Primary Refresh Token（PRT）** です[[1]](#ch73-ref-1)[[9]](#ch73-ref-9)。

- **Seamless SSO**: 有効にすると、同期するフォレストごとに AD へ **`AZUREADSSOACC`**（`sAMAccountName` は `AZUREADSSOACC$`）というコンピューターアカウントが作られます。このアカウントには、`HTTP/autologon.microsoftazuread-sso.com` など Entra ID のサインインで使う複数の Kerberos [サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）が登録されます。このアカウントの Kerberos の復号の鍵は、Entra ID と安全に共有されます。ドメインに参加した社内の PC のブラウザーで Entra ID のサインインのページを開くと、Entra ID はブラウザーに Kerberos のチケットを求めます。ブラウザーは DC から `AZUREADSSOACC` のサービスチケットを取得して送り、Entra ID は共有した鍵でチケットを復号して利用者を識別します。うまくいかなければ、通常のパスワードの入力に戻ります[[9]](#ch73-ref-9)。
- **PRT**: Windows 10 以降のデバイスを Hybrid Entra Join または Entra Join にすると、サインインのときに CloudAP のプラグインが Entra ID から PRT を取得します。PRT は、デバイスの登録のときに作られたデバイスの鍵で署名した要求に対して発行され、その後の要求の証明に使うセッションの鍵は、Trusted Platform Module（TPM）があれば TPM で守られます[[20]](#ch73-ref-20)。PRT はユーザーとデバイスのクレームを運ぶので、Entra ID はそれを使って、準拠したデバイスを求める条件付きアクセスなどを評価できます[[20]](#ch73-ref-20)。Microsoft は、Windows 10 以降と Windows Server 2016 以降には PRT によるシングルサインオンを、Windows 7 と 8.1 には Seamless SSO を勧めています。Entra Join や Hybrid Entra Join の Windows 10 のデバイスでは、Seamless SSO は使われません[[25]](#ch73-ref-25)。

Seamless SSO では、ブラウザーが DC から `AZUREADSSOACC$` のサービスチケットを取得して Entra ID へ渡し、サインインします（[図73-7](#figure-73-hybrid-identity-entra-connect-11)）。

<a id="figure-73-hybrid-identity-entra-connect-11" name="figure-73-hybrid-identity-entra-connect-11"></a>

![図73-7 Seamless SSO で Kerberos のチケットを使う流れ](../images/73-hybrid-identity-entra-connect-11.png)

**図73-7**　Seamless SSO で Kerberos のチケットを使う流れ

[図73-7](#figure-73-hybrid-identity-entra-connect-11)のように、Seamless SSO ではブラウザーが DC と Entra ID のあいだを仲介します。1 と 2 でブラウザーが Entra ID のサインインページを開くと、Entra ID が Kerberos のチケットを要求します。3 と 4 でブラウザーは DC から `AZUREADSSOACC$` のサービスチケットを取得し、5 でそれを Entra ID へ渡します。Entra ID はあらかじめ共有している鍵でチケットを復号して利用者を識別し、失敗した場合には通常のパスワード入力へ戻ります。

Seamless SSO を使い続ける場合、`AZUREADSSOACC` は Kerberos のサービスの秘密を持つアカウントとして守ります。Microsoft は、このアカウントを管理できるのを Domain Admins に限り、Kerberos の委任を無効にし、復号の鍵を少なくとも30日ごとに更新（ロールオーバー）するよう勧めています[[9]](#ch73-ref-9)。暗号の種類（`msDS-SupportedEncryptionTypes`）には AES-256などの AES を使うよう求めています。KB5073381 により、属性が未設定のサービスアカウントに対する[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）の既定の暗号は 2026年4月14日の更新で AES-SHA1（`0x18`）に切り替わり、2026年7月の更新で切り戻し用の設定も撤去されました（[第31章 2.13.3節](31-kerberos.md#ch31-encryption-selection-90262f2)）。このため、AES 鍵を持たない RC4 のままの `AZUREADSSOACC` アカウントでは Seamless SSO に問題が起きるおそれがあります[[9]](#ch73-ref-9)。RC4 から AES へ変えるときは、先に鍵をロールオーバーしておかないと、Seamless SSO が動かなくなることがあります[[9]](#ch73-ref-9)。

<a id="ch73-observe-azureadssoacc-account" name="ch73-observe-azureadssoacc-account"></a>

#### 2.5.1 AD 内の AZUREADSSOACC アカウントの表示

Seamless SSO を有効にしたフォレストの AD には `AZUREADSSOACC` コンピューターアカウントが作成され、SPN・`PasswordLastSet`・`msDS-SupportedEncryptionTypes` を持ちます。Seamless SSO を有効にしていない環境では、AD 検索で該当アカウントが返りません。

```powershell
$o=Get-ADComputer -LDAPFilter '(name=AZUREADSSOACC*)' -Properties servicePrincipalName,PasswordLastSet,Enabled,'msDS-SupportedEncryptionTypes'; if($o){$o | Format-List Name,DistinguishedName,Enabled,PasswordLastSet,'msDS-SupportedEncryptionTypes',servicePrincipalName}else{'AZUREADSSOACC account not present in AD (Seamless SSO not enabled)'}
```

<a id="ch73-screen-verify-60-07" name="ch73-screen-verify-60-07"></a>

![画面73-3 AD 検索による AZUREADSSOACC アカウント確認結果](../images/captures/VERIFY-70-07.png)

**画面73-3**　AD 検索による AZUREADSSOACC アカウント確認結果

[画面73-3](#ch73-screen-verify-60-07)は Seamless SSO を有効にしていない環境の出力であり、`AZUREADSSOACC account not present in AD` と表示されています。Seamless SSO を有効にしている環境では `AZUREADSSOACC$` が表示されるため、SPN・`PasswordLastSet`（30日ごとのロールオーバー状況）・AES 暗号対応を点検してください。

さらに詳しく：[3.2 同期と Cloud Kerberos Trust が止まった段階の切り分け](#ch73-hybrid-diagnostics)

実機で確かめる：[4.3 dsregcmd /status と klist cloud_debug で端末の参加状態と Cloud Kerberos ポリシーの反映を確認する](#ch73-observe-dsregcmd-join-and-tgt-state)

<a id="ch73-cloud-kerberos-trust" name="ch73-cloud-kerberos-trust"></a>

### 2.6 Cloud Kerberos Trust によるオンプレミスのリソースへのアクセス

[2.5節](#ch73-seamless-sso-prt)のシングルサインオンがクラウドのアプリを対象とするのに対し、Cloud Kerberos Trust は Entra ID でパスワードを使わずにサインインした利用者が、AD で保護されたオンプレミスのリソースへ Kerberos で認証するための仕組みです。

<a id="ch73-cloud-kerberos-trust-90229c8" name="ch73-cloud-kerberos-trust-90229c8"></a>

#### 2.6.1 証明書を使う方式との違いと要件

Windows Hello for Business（WHfB）や FIDO2 のセキュリティキー（パスキー）でサインインした Windows のデバイス（Entra Join または Hybrid Entra Join）が、AD のファイルサーバーの共有（`\\srv01\share`）を SMB で開く場面を考えます。ファイルサーバーが求めるのは、AD のドメインの Kerberos のサービスチケットです。WHfB の鍵や FIDO2 のキーは Entra ID に登録されているので、それだけでは AD の TGT は得られません。

WHfB には、AD の TGT を得る方式（信頼の種類）が3つあります。鍵信頼（key trust）と証明書信頼（certificate trust）は、公開鍵を使う Kerberos の初期認証である Public Key Cryptography for Initial Authentication in Kerberos（[PKINIT](../GLOSSARY.md#term-pkinit)）で TGT を要求します。そのため、DC の証明書を配る公開鍵基盤（PKI）が必要になり、証明書信頼ではユーザーの証明書も発行します（PKINIT と鍵信頼の仕組みは[第31章 3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims)、証明書とアカウントの対応付けは[第58章 2.2節](58-certificate-account-mapping.md#ch58-candidate-binding)）[[16]](#ch73-ref-16)。**Cloud Kerberos Trust** は、ハイブリッドの方式のうち、証明書をまったく配らずに済む唯一の方式です。Entra ID が AD のドメインのための Kerberos の TGT を発行する Microsoft Entra Kerberos の仕組みを使い、FIDO2 のキーによるオンプレミスへのサインインと同じ基盤で動きます。鍵信頼と違って公開鍵を AD へ同期する必要もないので、WHfB を登録した直後から AD へ認証できます。Microsoft は、証明書による認証が必要な場面がなければ、Cloud Kerberos Trust を推奨の方式としています[[2]](#ch73-ref-2)[[16]](#ch73-ref-16)。

Cloud Kerberos Trust には、次の版の条件があります。クライアントは Windows 10 21H2（KB5010415 以降）または Windows 11 21H2（KB5010414 以降）が対象です。DC は Windows Server 2016（KB4534307 以降）、Windows Server 2019（KB4534321 以降）、Windows Server 2022、Windows Server 2025 が対象です[[3]](#ch73-ref-3)[[16]](#ch73-ref-16)。FIDO2 のキーによるオンプレミスへのサインインは、Windows 10 2004以降が対象です[[3]](#ch73-ref-3)。ユーザーは Entra Connect で同期されていて、`onPremisesSamAccountName`、`onPremisesDomainName`、`onPremisesSecurityIdentifier` の属性が Entra ID に入っている必要があります[[3]](#ch73-ref-3)。

<a id="ch73-cloud-kerberos-trust-e1ac44a" name="ch73-cloud-kerberos-trust-e1ac44a"></a>

#### 2.6.2 AzureADKerberos オブジェクトと部分 TGT の交換

管理者が `AzureADHybridAuthenticationManagement` モジュールの `Set-AzureADKerberosServer` コマンドレットを、ドメインごとに実行します。実行には、そのドメインの Domain Admins とフォレストの Enterprise Admins のアカウント、Entra ID の Hybrid Identity Administrator のロールが要ります[[3]](#ch73-ref-3)。実行すると、AD の `OU=Domain Controllers` に **`AzureADKerberos`** というコンピューターオブジェクトが作られ、`CN=Users` に、その TGT の暗号化の鍵を持つ無効のユーザーアカウント **`krbtgt_AzureAD`** が作られます。この鍵は Entra ID にも安全に公開されます[[2]](#ch73-ref-2)[[3]](#ch73-ref-3)。`AzureADKerberos` は RODC のオブジェクトのように見えますが、実際のサーバーとは結び付いていません。Entra ID がこのドメインの TGT を作るためだけに使います[[2]](#ch73-ref-2)[[3]](#ch73-ref-3)。AD に作られるオブジェクトと必要な権限を[図73-8](#figure-73-hybrid-identity-entra-connect-12)に示します。

<a id="figure-73-hybrid-identity-entra-connect-12" name="figure-73-hybrid-identity-entra-connect-12"></a>

![図73-8 Set-AzureADKerberosServer が作るオブジェクト](../images/73-hybrid-identity-entra-connect-12.png)

**図73-8**　Set-AzureADKerberosServer が作るオブジェクト

[図73-8](#figure-73-hybrid-identity-entra-connect-12)に示した手順では、管理者が `Set-AzureADKerberosServer` を実行すると、AD の `OU=Domain Controllers` に `AzureADKerberos`、`CN=Users` に `krbtgt_AzureAD` という2つのオブジェクトが作られます。同時に `krbtgt_AzureAD` の鍵が Entra ID へ公開され、Entra ID はこの鍵を使ってドメイン向けの部分 TGT を発行できるようになります。

あわせて、Windows Hello for Business で Cloud Kerberos Trust を使う端末には、GPO（コンピューター構成の `Use cloud Kerberos trust for on-premises authentication`）または Intune（`UseCloudTrustForOnPremAuth`）でクラウド信頼のポリシーを有効にしてください。`Use certificate for on-premises authentication` が有効になっていると証明書信頼が優先されるので、このポリシーは未構成のままにしてください[[2]](#ch73-ref-2)。

作ったオブジェクトを使って、利用者がサインインしてからファイルサーバーへ接続するまでの流れを[図73-9](#figure-73-hybrid-identity-entra-connect-02)に示します。

<a id="figure-73-hybrid-identity-entra-connect-02" name="figure-73-hybrid-identity-entra-connect-02"></a>

![図73-9 Cloud Kerberos Trust で部分 TGT を交換する流れ](../images/73-hybrid-identity-entra-connect-02.png)

**図73-9**　Cloud Kerberos Trust で部分 TGT を交換する流れ

[図73-9](#figure-73-hybrid-identity-entra-connect-02)のとおり、Cloud Kerberos Trust では Entra ID と AD の `AzureADKerberos` が `krbtgt_AzureAD` の鍵を共有していることが前提になります[[2]](#ch73-ref-2)[[3]](#ch73-ref-3)[[15]](#ch73-ref-15)。まず 1 と 2 でデバイスが Entra ID にサインインして PRT と部分 TGT を受け取り、次に 3 と 4 で書き込み可能な DC へ部分 TGT を渡して完全な TGT へ交換します。最後に 5 でファイルサーバーへサービスチケットを提示して接続します。

- **①〜② Entra ID からの部分 TGT の取得**: 利用者が WHfB や FIDO2 のキーで Entra ID に認証すると、Entra ID は PRT に加えて、利用者の AD のドメイン向けの部分 TGT（partial TGT、`OnPremTgt`）を発行します。部分 TGT には利用者の SID だけが入り、グループなどの認可のデータは入りません。Entra ID は、これとは別に、Azure Files などのクラウドのリソースのためのクラウド TGT（レルム `KERBEROS.MICROSOFTONLINE.COM`）も発行します。クラウド TGT は、AD DS の Kerberos を使うオンプレミスのリソースには使えません。Microsoft Entra Kerberos を使うよう構成したリソースは、クラウド TGT で認証します[[3]](#ch73-ref-3)[[15]](#ch73-ref-15)。
- **③〜④ DC での完全な TGT への交換**: デバイスが AD のリソースを使おうとすると、[Local Security Authority Subsystem Service](../GLOSSARY.md#term-lsass)（LSASS）の Kerberos のプロバイダーが、[DC ロケーター](../GLOSSARY.md#term-dc-locator)で DC を探し、部分 TGT を DC に送ります。DC は部分 TGT が正しいことを確かめ、パスワード複製ポリシー（[2.7節](#ch73-kerberos-privileged-scope)）で交換を許すかどうかを判断したうえで、利用者の SID、すべてのグループの所属を含む特権属性証明書（PAC）、セッションの鍵を持つ完全な TGT を返します[[3]](#ch73-ref-3)[[15]](#ch73-ref-15)[[21]](#ch73-ref-21)。交換は書き込み可能な DC で行われるので、利用者が認証する各サイトに、更新を適用した書き込み可能な DC を十分な数だけ置く必要があります[[2]](#ch73-ref-2)[[3]](#ch73-ref-3)。
- **⑤ リソースへのアクセス**: デバイスは、この完全な TGT で `cifs/srv01` のサービスチケットを通常どおり要求し、ファイルサーバーへ認証します。サービスチケットと認可は、これまでどおり AD の DC が扱います[[3]](#ch73-ref-3)。ファイルサーバーから見れば通常の Kerberos のチケットなので、サーバーの側に変更は要りません。ただし、デバイスから DC へ、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）による名前解決と Kerberos（88番ポート）の通信が届くことが必要です[[15]](#ch73-ref-15)。Hybrid Entra Join のデバイスで WHfB の PIN を初めて使うときも、DC に届く必要があります[[2]](#ch73-ref-2)。

<a id="ch73-observe-azureadkerberos-and-krbtgt" name="ch73-observe-azureadkerberos-and-krbtgt"></a>

#### 2.6.3 AD 内の AzureADKerberos オブジェクトと krbtgt 一覧の表示

Cloud Kerberos Trust を構成したドメインでは `OU=Domain Controllers` に `AzureADKerberos`、`CN=Users` に `krbtgt_AzureAD` が存在し、未構成のドメインでは `krbtgt`（および物理 RODC 用アカウント）だけが表示されます。

```powershell
$o=Get-ADObject -LDAPFilter '(name=AzureADKerberos*)' -Properties distinguishedName,msDS-KrbTgtLink,msDS-RevealOnDemandGroup,msDS-NeverRevealGroup; if($o){$o | Format-List Name,distinguishedName,msDS-KrbTgtLink,msDS-RevealOnDemandGroup,msDS-NeverRevealGroup}else{'AzureADKerberos object not present in AD'}
Get-ADUser -Filter "Name -like 'krbtgt*'" | Select-Object Name,SamAccountName,Enabled | Format-Table -AutoSize
```

<a id="ch73-screen-verify-60-04" name="ch73-screen-verify-60-04"></a>

![画面73-4 AzureADKerberos オブジェクト検索とドメイン内 krbtgt アカウント一覧](../images/captures/VERIFY-70-04.png)

**画面73-4**　AzureADKerberos オブジェクト検索とドメイン内 krbtgt アカウント一覧

[画面73-4](#ch73-screen-verify-60-04)は Cloud Kerberos Trust を構成していないドメインの出力であり、`AzureADKerberos` は存在せず、後半には書き込み可能 DC 共通の `krbtgt` と物理 RODC 用の `krbtgt_29876`（いずれも `Enabled : False`）の2件だけが並んでいます。`Set-AzureADKerberosServer` を実行した環境では `CN=AzureADKerberos` と `krbtgt_AzureAD` が追加され、PRP の許可・拒否グループ属性も確認できます。

さらに詳しく：[3.2 同期と Cloud Kerberos Trust が止まった段階の切り分け](#ch73-hybrid-diagnostics)

実機で確かめる：[4.3 dsregcmd /status と klist cloud_debug で端末の参加状態と Cloud Kerberos ポリシーの反映を確認する](#ch73-observe-dsregcmd-join-and-tgt-state)

<a id="ch73-kerberos-privileged-scope" name="ch73-kerberos-privileged-scope"></a>

### 2.7 パスワード複製ポリシーによる特権アカウントの保護

Entra ID が AD のドメインの TGT を発行できるなら、Entra ID が侵害されたとき、`krbtgt_AzureAD` の鍵で Domain Admins の部分 TGT を作られ、AD まで乗っ取られるのではないか、という疑問が生じます。これを防ぐのが、RODC のために作られたパスワード複製ポリシー（Password Replication Policy、PRP）です。RODC は自分専用の krbtgt の鍵で TGT を保護し、どのアカウントの秘密を保存してよいかを PRP で決めます（[第31章 2.10.4節](31-kerberos.md#ch31-names-transport-and-time-2487f67)、[第24章 2.2.4節](24-installation-promotion.md#ch24-promotion-types-1b2051c)）。`AzureADKerberos` にも、RODC と同じような規則と制限が当てはまります[[2]](#ch73-ref-2)。

PRP は RODC のコンピューターオブジェクトの2つの属性で表されます。`msDS-RevealOnDemandGroup` は秘密の保存を許す主体の一覧（許可の一覧）、`msDS-NeverRevealGroup` は許さない主体の一覧（拒否の一覧）です[[22]](#ch73-ref-22)。Microsoft Entra Kerberos は、部分 TGT を完全な TGT に交換するときにこの2つの一覧を使い、利用者が許可の一覧に含まれ、拒否の一覧に含まれていない場合にだけ交換を認めます[[15]](#ch73-ref-15)。`AzureADKerberos` に既定で設定される PRP は、高い特権を持つアカウントが Cloud Kerberos Trust や FIDO2 のキーで AD のリソースにサインインすることを許しません。組み込みの特権のグループに直接または入れ子で所属するユーザーは、Cloud Kerberos Trust を使えません[[2]](#ch73-ref-2)。通常の RODC の拒否の一覧に入る `Denied RODC Password Replication Group` には、既定で次のグループとアカウントが含まれます[[23]](#ch73-ref-23)。

- Enterprise Domain Controllers
- Enterprise Read-Only Domain Controllers
- Enterprise Admins
- Domain Admins
- Schema Admins
- [Group Policy](../GLOSSARY.md#term-group-policy) Creator Owners
- Cert Publishers
- ドメインの `krbtgt`

`AzureADKerberos` の2つの属性に実際に何が入っているかは、[2.6.3節](#ch73-observe-azureadkerberos-and-krbtgt)と[3.2節](#ch73-hybrid-diagnostics)のコマンドで確かめます。

DC が部分 TGT を完全な TGT に交換するかどうかを判定する条件を[図73-10](#figure-73-hybrid-identity-entra-connect-13)に示します。

<a id="figure-73-hybrid-identity-entra-connect-13" name="figure-73-hybrid-identity-entra-connect-13"></a>

![図73-10 DC が部分 TGT を完全な TGT に交換する条件](../images/73-hybrid-identity-entra-connect-13.png)

**図73-10**　DC が部分 TGT を完全な TGT に交換する条件

[図73-10](#figure-73-hybrid-identity-entra-connect-13)にある判定の流れでは、クライアントから部分 TGT を受け取った DC が、`AzureADKerberos` の PRP にある許可と拒否の2つの一覧で対象ユーザーを確かめます。許可の一覧に含まれ、かつ拒否の一覧に含まれない場合にだけ PAC を含む完全な TGT を返し、それ以外は交換を拒否します。

組み込みの特権グループは既定で拒否されるので、仮に Entra ID の側で特権を持つユーザーの部分 TGT が作られても、DC は PRP に従って完全な TGT への交換を拒否します。Microsoft は、特権アカウントを使えるようにするために `CN=AzureADKerberos,OU=Domain Controllers,<ドメインのDN>` の PRP を緩めることを勧めていません。Entra ID から AD への攻撃の経路になりうるためです[[2]](#ch73-ref-2)。反対に、PRP は、許可していないアカウントを拒否する扱いを基本にして、Microsoft Entra Kerberos を使ってよいグループだけを明示的に許可するのがよいとされています[[15]](#ch73-ref-15)。組織で独自に作った Tier 0 や Tier 1 の管理グループは、組み込みのグループではないので、拒否の一覧の初期設定には含まれません。これらのグループが許可の一覧の対象に入っている場合は、拒否の一覧（`AzureADKerberos` の `msDS-NeverRevealGroup`、またはそこに含まれるグループ）へ追加してください。

`krbtgt_AzureAD` の鍵は、書き込み可能な DC が共有する `krbtgt` とは別の鍵です。Microsoft は、ほかの DC の `krbtgt` と同じ周期でこの鍵を更新するよう勧めています。更新には `Set-AzureADKerberosServer -RotateServerKey` を使います。ほかのツールで更新すると、AD と Entra ID の鍵がそろわなくなります[[3]](#ch73-ref-3)。AD と Entra ID の両方で鍵の版がそろっているかは、`Get-AzureADKerberosServer` の出力の `KeyVersion` と `CloudKeyVersion` を比べて確かめます[[3]](#ch73-ref-3)。

さらに詳しく：[3.2 同期と Cloud Kerberos Trust が止まった段階の切り分け](#ch73-hybrid-diagnostics)

<a id="ch73-eam-ramp" name="ch73-eam-ramp"></a>

### 2.8 ハイブリッド環境の特権アクセス：エンタープライズ アクセス モデルと RaMP

オンプレミスの AD DS だけを前提とした従来の AD Tier モデルや、専用の管理フォレストを別に立てる Enhanced Security Administrative Environment（ESAE）では、クラウドの管理ポータルや API 経由のアクセスまでは対象にできません。Microsoft は ESAE を例外的な要件向けの旧方式と位置付けています[[33]](#ch73-ref-33)。代わりに、オンプレミスとクラウドをまたぐ **エンタープライズ アクセス モデル（Enterprise Access Model、EAM）** と、段階的な導入計画の **Rapid Modernization Plan（RaMP、急速な近代化計画）** を提示しています[[31]](#ch73-ref-31)[[32]](#ch73-ref-32)。

<a id="ch73-eam-planes" name="ch73-eam-planes"></a>

#### 2.8.1 エンタープライズ アクセス モデルと従来の AD Tier モデルの対応

エンタープライズ アクセス モデルは、ゼロトラストの原則（侵害の想定、明示的な信頼の検証、最小特権）を社内・社外のあらゆるアクセス方法に適用し、下位のプレーンから上位のプレーンを制御させない階層制御を前提にします[[31]](#ch73-ref-31)。従来の AD Tier モデルの3層は、ハイブリッド環境ではコントロールプレーン（コントロール プレーン）・管理プレーン・データ／ワークロードプレーンの3プレーンと、ユーザーアクセス・アプリアクセスの2経路へ再編されます[[31]](#ch73-ref-31)。各区分の役割は Microsoft の整理[[31]](#ch73-ref-31)に基づきます。

| 従来の AD Tier モデル | エンタープライズ アクセス モデルの区分 | 主な対象（例）と役割 |
| --- | --- | --- |
| Tier 0 | コントロールプレーン（Control Plane、コントロール プレーン） | 組織全体の ID とアクセス制御を司る最上位のコントロール プレーン。主な対象（例）：Entra ID、AD DS、[Active Directory Certificate Services](../GLOSSARY.md#term-ad-cs)（AD CS）、Entra Connect などの同期基盤、条件付きアクセス（Conditional Access）。運用技術（Operational Technology、OT）のように ID 制御を適用できない古い機器に対するネットワーク アクセス制御も含む[[31]](#ch73-ref-31) |
| Tier 1（分割） | 管理プレーン（Management Plane） | オンプレミス・Azure・他社クラウドを横断する全社 IT 管理機能[[31]](#ch73-ref-31)。主な対象（例）：Microsoft Intune、Azure portal および Azure Resource Manager（ARM）、監視や Endpoint Detection and Response（EDR）基盤、継続的インテグレーション／継続的デリバリー（CI/CD） |
| Tier 1（分割） | データ／ワークロードプレーン（Data/Workload Plane） | 業務プロセスを実行するアプリケーションやワークロード、知的財産や業務データを保持する基盤（IT 部門だけでなく業務部門や開発者が管理する場合を含む）[[31]](#ch73-ref-31)。主な対象（例）：業務サーバー、データベース、業務アプリ基盤 |
| Tier 2（分割） | ユーザーアクセス（User Access） | 従業員・企業間取引（B2B）・消費者向け（B2C）・公開利用者が、日常端末やリモート アクセス経由で業務システムへ接続する経路[[31]](#ch73-ref-31) |
| Tier 2（分割） | アプリアクセス（App Access） | プロセス自動化やシステム連携のために、アプリケーションが API 経由でワークロードへ接続する経路[[31]](#ch73-ref-31) |

これら 3つのプレーンを IT 担当者や開発者が維持・操作する経路が **特権アクセス（Privileged Access）** 経路です。特権アクセス経路は業務上の重要資産へ強い制御力を持つため、他の経路よりも厳格に保護し、構成の脆弱性を継続的に監査して異常を監視します[[31]](#ch73-ref-31)。

表のとおり、Tier 0 は AD DS と DC だけでなく Entra ID・同期基盤・条件付きアクセス・PKI までを包含するコントロールプレーンへ広がります。Tier 1 は全社共通の運用基盤を束ねる管理プレーンと、個別の業務システムやデータを守るデータ／ワークロードプレーンに分かれ、開発者や業務部門が関わる運用実態に合わせやすくなっています[[31]](#ch73-ref-31)。Tier 2 は日常端末からのユーザーアクセスと API 経由のアプリアクセスに分かれ、それぞれの攻撃面を分けて管理します。オンプレミス AD DS 内での Tier 0・1・2 の境界設計とログオン制限は AD Tier モデルで具体化され（[第64章](64-tier-model.md#ch64-overview)）、同期サーバーをコントロールプレーン（Tier 0）として守る理由はコネクタアカウントの複製権限にあります（[3.1.1節](#ch73-connector-staging-f41ee9c)）。

<a id="ch73-ramp" name="ch73-ramp"></a>

#### 2.8.2 Rapid Modernization Plan（RaMP）の進め方と項目

既存の運用環境には、過去の経緯で積み上がった過剰な権限や未保護のアカウントが残っていることが一般的です。RaMP は、**新しいセキュリティリスクがこれ以上増えないようにする対策を先に行い、すでにある過剰な権限や未保護のアカウントの整理を後から進める**順序を原則としています[[32]](#ch73-ref-32)。

RaMP は「特権アカウントの分離と管理」「資格情報管理と認証の強化」「管理用端末の初期展開」の3領域で構成されます[[32]](#ch73-ref-32)。各項目について、オンプレミス AD 側の対策とクラウド側の対策を本書の該当章および一次資料と対応付けると、次のとおりです。

| RaMP の領域 | 取り組み項目 | 対象と要点 | 本書の対応章・一次資料 |
| --- | --- | --- | --- |
| 特権アカウントの分離と管理 | 緊急アクセス用アカウント（break-glass） | Entra ID からの誤ロックアウトに備える緊急用アカウントを整備し、90日以内の周期で見直しと試験を行う | クラウド側：Microsoft Learn「Manage emergency access accounts in Microsoft Entra ID」[[32]](#ch73-ref-32) |
| 特権アカウントの分離と管理 | Microsoft Entra Privileged Identity Management（PIM）の有効化 | 特権ロールの常設の権限を減らし、時間制限と承認に基づく Just-In-Time（[JIT](../GLOSSARY.md#term-jit)）昇格へ移行する | クラウド側：Microsoft Learn「Deploy Microsoft Entra Privileged Identity Management (PIM)」[[32]](#ch73-ref-32) |
| 特権アカウントの分離と管理 | 特権アカウントの特定と分類（Entra ID） | Global Administrator や Privileged Role Administrator など業務影響が大きいロールの所属者を棚卸しし、不要な割り当てを除いて用途別に分類する | クラウド側：Microsoft Learn「Administrator role permissions in Microsoft Entra ID」[[32]](#ch73-ref-32) |
| 特権アカウントの分離と管理 | 管理者アカウントの分離（オンプレミス AD） | 日常業務と管理作業のアカウントを分離し、共有アカウントを廃止したうえで、端末ごとに [Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（Windows LAPS）で固有のローカル管理者パスワードを設定し、特権管理の境界を整える | オンプレミス AD：[第63章 2.2.4節](63-ad-hardening.md#ch63-reduce-privilege-accounts)、[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)、[第64章 2.3節](64-tier-model.md#ch64-stage3-accounts-paw) |
| 特権アカウントの分離と管理 | Microsoft Defender for Identity の導入 | オンプレミス DC などの信号とクラウド解析を組み合わせ、資格情報窃取や権限昇格などの攻撃を検知・調査する | オンプレミス AD：[第62章 2.3.2節](62-security-attacks-defense-tier-model.md#ch62-detection-and-correlation-5016caa)、[第63章 2.7.1節](63-ad-hardening.md#ch63-control-plane-systems) |
| 資格情報管理と認証の強化 | セルフサービス パスワードリセット（Self-Service Password Reset、SSPR）とセキュリティ情報登録の統合 | 利用者自身によるパスワードリセットと MFA 情報の統合登録を整え、運用負荷と認証強度を両立させる | クラウド側：Microsoft Learn「Plan a Microsoft Entra self-service password reset deployment」[[32]](#ch73-ref-32) |
| 資格情報管理と認証の強化 | 特権アカウントへの強い MFA・パスワードレス認証／レガシー認証の遮断 | Entra ID の特権アカウントに FIDO2 セキュリティキーや WHfB などフィッシング耐性のある強い MFA・パスワードレス認証を導入し、条件付きアクセスで MFA を強制できないレガシー認証プロトコルを遮断する | クラウド側：Microsoft Learn「Plan a passwordless authentication deployment in Microsoft Entra ID」／「Block legacy authentication to Microsoft Entra ID with Conditional Access」[[32]](#ch73-ref-32) |
| 資格情報管理と認証の強化 | アプリケーション同意の集約／アカウントおよびサインインリスクの解消 | 一般利用者による Entra アプリへの同意を無効化して審査を集約し、Microsoft Entra ID Protection と条件付きアクセスで新規リスクの蓄積を止めながら既存リスクを解消する | クラウド側：Microsoft Learn「Managing consent to applications and evaluating consent requests」／「Configure and enable risk policies」[[32]](#ch73-ref-32) |
| 管理用端末の初期展開 | 特権アクセス用端末（[特権アクセスワークステーション](../GLOSSARY.md#term-paw)、PAW）とクラウド経由の AD 管理経路 | メールや Web 閲覧から分離した物理的な管理専用端末をエンタープライズ水準から初期展開し、専門・特権水準へ引き上げる。Intune で構成する PAW から Azure Bastion 経由でオンプレミス AD を管理する経路もコントロールプレーンの一部として設計する | オンプレミス AD／ハイブリッド：[第60章 2.2節](60-privileged-access.md#ch60-trusted-admin-workstations)、[第64章 2.3節](64-tier-model.md#ch64-stage3-accounts-paw)、[第65章](65-paw-build-example.md#ch65-overview) |

ハイブリッド環境では、オンプレミスとクラウドの片側だけを強化しても境界を越える攻撃経路が残ります。オンプレミスの AD DS を強化しても、Entra ID の特権ロール・条件付きアクセス・Intune・PIM の保護が弱ければ、クラウド側のコントロールプレーンや管理プレーンを経由して端末やポリシーを書き換えられます。反対に、クラウド側で強い MFA と PIM を導入しても、オンプレミスの同期サーバーや Tier 0 アカウントが保護されていなければ、オンプレミス側の侵害がハイブリッド基盤へ波及します。RaMP の項目を両側の対応付けとして確認することで、オンプレミスのハーデニングとクラウドの特権保護を同じ優先順位で進められます[[31]](#ch73-ref-31)[[32]](#ch73-ref-32)。

さらに詳しく：[3.1.1 同期のサーバーを Tier 0 として扱う理由](#ch73-connector-staging-f41ee9c)、[第63章 Active Directory のハーデニング](63-ad-hardening.md#ch63-overview)、[第65章 PAW の構築例](65-paw-build-example.md#ch65-overview)

<a id="ch73-observations" name="ch73-observations"></a>

### 2.9 状態の確認に使う値とコマンド

同期サーバー・AD DS・クライアントの3か所で状態を確認するときに使う主な値とコマンドは次のとおりです。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| Import／Synchronization／Export の結果 | 同期処理のどの段階まで進んだかを区別する | Synchronization Service Manager → Operations（[画面73-5a](#ch73-screen-verify-58-01-a)、[画面73-5b](#ch73-screen-verify-58-01-b)）、`Get-ADSyncRunProfileResult` | [2.2.1節](#ch73-connect-sync-flow-4140928)、[4.2.1節](#ch73-screen-verify-58-01-a-section) |
| `StagingModeEnabled`／`SyncCycleEnabled` | 同期サーバーが本番系かステージング待機系かを示す | `Get-ADSyncScheduler` | [3.1.2節](#ch73-connector-staging-5252889)、[4.2.6節](#ch73-observe-adsync-scheduler-and-runs) |
| PHS 構成とハートビートイベント | パスワードハッシュ同期の有効状態と直近の疎通正常性 | `Get-ADSyncAADPasswordSyncConfiguration`、Application ログ（`653`・`654`・`611`・`652`・`655`） | [2.4.1節](#ch73-observe-phs-config-and-events) |
| SSO State の `AzureAdPrt` | 利用者セッションに PRT があるかを示す | `dsregcmd /status`（[画面73-8](#ch73-screen-verify-60-03)） | [3.2節](#ch73-hybrid-diagnostics)、[4.3節](#ch73-observe-dsregcmd-join-and-tgt-state) |
| SSO State の `OnPremTgt` | Entra ID からオンプレミス用部分 TGT を受け取ったかを示す（DC 交換成功の証拠ではない） | `dsregcmd /status`、`klist cloud_debug` | [3.2節](#ch73-hybrid-diagnostics)、[4.3節](#ch73-observe-dsregcmd-join-and-tgt-state) |
| `KeyVersion`／`CloudKeyVersion` | AD と Entra ID の Cloud Kerberos Trust 用鍵の版を比較する | `Get-AzureADKerberosServer` | [2.7節](#ch73-kerberos-privileged-scope) |
| `MSOL_*` とドメイン[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）ルートの拡張権利 | DCSync 相当の `Replicating Directory Changes All` を持つ主体を点検する | `Get-ADUser`、`Get-Acl`（`1131f6ad-9c07-11d1-f79f-00c04fc2dcd2`） | [3.1.1節](#ch73-connector-staging-f41ee9c)、[4.4節](#ch73-observe-connector-staging) |

実機で確かめる：[4.2 同期の実行履歴とオブジェクトの対応を確認する](#ch73-observe-connect-sync-flow)、[4.3 dsregcmd /status と klist cloud_debug で端末の参加状態と Cloud Kerberos ポリシーの反映を確認する](#ch73-observe-dsregcmd-join-and-tgt-state)、[4.4 AD コネクタアカウントの権限を確認する](#ch73-observe-connector-staging)

<a id="ch73-details" name="ch73-details"></a>

## 3. 詳細：コネクタアカウント権限・ステージングモードと段階別の切り分け

<a id="ch73-connector-staging" name="ch73-connector-staging"></a>

### 3.1 AD のコネクタアカウントの権限とステージングモード

前提：[2.2 Entra Connect Sync と Entra Cloud Sync の同期の仕組み](#ch73-connect-sync-flow)、[2.3 sourceAnchor によるアカウントの対応付け](#ch73-source-anchor)、[2.4 クラウドへのサインインの方式とパスワードハッシュ同期](#ch73-cloud-sign-in)

[2.2節](#ch73-connect-sync-flow)の同期では、AD を読み書きするコネクタアカウントが同期のサーバー上で動きます。そのため、同期のサーバーはコネクタアカウントの権限に応じて Tier 0 として保護し、待機系はステージングモードで用意します。

<a id="ch73-connector-staging-f41ee9c" name="ch73-connector-staging-f41ee9c"></a>

#### 3.1.1 同期のサーバーを Tier 0 として扱う理由

Entra Connect Sync は、AD を読み書きする AD DS コネクタアカウント、同期のサービスを動かす ADSync サービスアカウント、Entra ID へ書き込むためのアカウントを使います[[7]](#ch73-ref-7)。Express の設定でインストールすると、AD DS コネクタアカウントはフォレストのルート ドメインの Users コンテナーに、`MSOL_` で始まる名前で作られ、期限のない長く複雑なパスワードを持ちます。カスタムの設定では、管理者が通常のユーザーとして作ったアカウントを指定し、必要な権限を自分で与えます（1.1.524.0以降は、ウィザードに作らせることもできます）[[7]](#ch73-ref-7)。このアカウントが持つ権限を見ると、同期のサーバーを DC と同じ **Tier 0（コントロール プレーン）** として守る必要がある理由が分かります（AD Tier モデルの考え方は[第64章 1.3節](64-tier-model.md#ch64-administrative-boundaries)）。

- **属性の同期に使う権限**: 既定のドメインユーザーの読み取りで足ります。Exchange のハイブリッド、パスワードの書き戻し、デバイスの書き戻し、`mS-DS-ConsistencyGuid` などの機能を有効にすると、それぞれの属性への書き込みの権限が加わります。Express の設定では、ユーザー、グループ、連絡先などのすべてのプロパティの読み書きと、パスワードのリセットの権限が与えられます[[7]](#ch73-ref-7)。
- **パスワードハッシュ同期（PHS）に使う権限**: ドメインの名前付けコンテキスト（NC）の先頭に対する **`Replicating Directory Changes`（`1131f6aa-9c07-11d1-f79f-00c04fc2dcd2`）** と **`Replicating Directory Changes All`（`1131f6ad-9c07-11d1-f79f-00c04fc2dcd2`）** の2つの拡張権利です。Express の設定では、この2つも与えられます[[7]](#ch73-ref-7)[[8]](#ch73-ref-8)。

この2つの拡張権利は、DC どうしがパスワードのハッシュを含む秘密の属性を複製するときに使う権利であり、DCSync と呼ばれる攻撃が必要とする権利と同じです（[第62章 3.5.1節](62-security-attacks-defense-tier-model.md#ch62-replication-and-pki-d354d55)）。同期のサーバーは、AD DS コネクタアカウントのパスワードを、Data Protection API（DPAPI）で保護した鍵で暗号化してデータベースに保存しています[[7]](#ch73-ref-7)。

一般のサーバー管理者が同期のサーバーのローカル `Administrators` に入っていたり、下位の Tier とバックアップや管理のエージェントを共用していたりすると、その経路からコネクタアカウントの資格情報を取り出されます。奪われた資格情報で複製を要求されると、`krbtgt` や `Domain Admins` を含むフォレスト内の全アカウントの NT ハッシュを読み取られるおそれがあります[[6]](#ch73-ref-6)[[7]](#ch73-ref-7)。

1.4以降のウィザードは、Enterprise Admins や Domain Admins のアカウントを AD DS コネクタアカウントに指定することを拒否します[[7]](#ch73-ref-7)。Cloud Sync のプロビジョニングエージェントを置くサーバーも、Microsoft は Tier 0 のサーバーとして扱うよう求めています[[11]](#ch73-ref-11)。

同期のサーバーから DC のパスワードハッシュへは、管理経路、資格情報の取り出し、複製の要求を経て届きます（[図73-11](#figure-73-hybrid-identity-entra-connect-08)）。

<a id="figure-73-hybrid-identity-entra-connect-08" name="figure-73-hybrid-identity-entra-connect-08"></a>

![図73-11 同期のサーバーから DC の秘密に届く経路](../images/73-hybrid-identity-entra-connect-08.png)

**図73-11**　同期のサーバーから DC の秘密に届く経路

[図73-11](#figure-73-hybrid-identity-entra-connect-08)が示す経路では、下位の Tier の管理者やエージェントが同期のサーバーへの管理経路（1）を持っていると、サーバーに保存されたコネクタアカウントの資格情報を取り出されます（2）。続いてそのアカウントの複製の拡張権利で DC に複製を要求され（3）、フォレスト内の全アカウントの NT ハッシュを読み取られる（4）おそれがあります。同期のサーバーを DC と同じ Tier 0 の境界で守るのは、図の 1 の管理経路を下位の Tier に残さないためです。

ドメイン NC の先頭で `1131f6ad-…`（`Replicating Directory Changes All`）を持つ主体は、通常は `Domain Controllers`、`Administrators`、PHS 用の AD DS コネクタアカウント（`MSOL_*`）です。それ以外の主体が見つかった場合は、DCSync を実行できる過剰な権限にあたるため、付与された理由を確かめてください（確認コマンドと出力は[4.4節](#ch73-observe-connector-staging)にあります）。

実機で確かめる：[4.4 AD コネクタアカウントの権限を確認する](#ch73-observe-connector-staging)

<a id="ch73-connector-staging-5252889" name="ch73-connector-staging-5252889"></a>

#### 3.1.2 ステージングモードの動作

同期のサーバーの OS の更新や Entra Connect の版の更新、障害のときに備えて用意する待機系の構成が、**ステージングモード** です[[4]](#ch73-ref-4)[[18]](#ch73-ref-18)。ステージングモードのサーバーも、Import と Synchronization は本番のサーバーと同じように実行し、コネクタ空間とメタバースを最新に保ちます。ただし、Export を実行せず（Entra ID への書き込みも、書き戻しのための AD への書き込みもしない）、変更はコネクタ空間に Pending Exports として残します。パスワードハッシュ同期とパスワードの書き戻しも停止します[[18]](#ch73-ref-18)。ステージングモードを解除すると、パスワードハッシュ同期は最後に記録した位置から再開するので、長くステージングモードにしていたサーバーでは、たまったパスワードの変更を処理し終えるまで時間がかかります[[18]](#ch73-ref-18)。Microsoft は、本番に切り替えたときに大きな同期をやり直さずに済むよう、ステージングモードのサーバーでも同期のサイクルを動かしておくことを勧めています[[18]](#ch73-ref-18)。

本番のサーバーとステージングモードのサーバーが段階ごとに何をするかを[図73-12](#figure-73-hybrid-identity-entra-connect-03)で比べます。

<a id="figure-73-hybrid-identity-entra-connect-03" name="figure-73-hybrid-identity-entra-connect-03"></a>

![図73-12 本番のサーバーとステージング モードのサーバー](../images/73-hybrid-identity-entra-connect-03.png)

**図73-12**　本番のサーバーとステージング モードのサーバー

[図73-12](#figure-73-hybrid-identity-entra-connect-03)では、本番のサーバーとステージングモードのサーバーのどちらも Import と Synchronization を実行しますが、通常のスケジュールで Entra ID へ Export して変更を届けるのは本番のサーバーだけです。ステージングモードのサーバーは書き出しを行わず、計算した変更を Pending Exports として手元にとどめます。

この動作により、同期規則を変えた後の Pending Exports を、ステージングモードのサーバーで送る前に確かめられます（`csexport` で書き出して調べます）。構成の変更は2台の間で自動では反映されないので、本番のサーバーで変えた規則は、ステージングモードのサーバーにも同じように反映してください[[18]](#ch73-ref-18)。本番のサーバーが故障したときは、待機系のステージングモードを解除して切り替えてください。その際、2台が同時に Entra ID へ書き込まないよう、古い本番のサーバーをステージングモードにするか停止してください。パスワードの書き戻しを使えるのは一度に1台だけなので、2台目を本番にすると、先の1台の書き戻しが動かなくなります[[18]](#ch73-ref-18)。ステージングモードのサーバーも同じ権限のコネクタアカウントの資格情報を持つため、本番のサーバーと同じく Tier 0 の境界で守ってください。

サーバーがステージングモードで動いているかは、そのサーバーで `Import-Module ADSync` の後に `Get-ADSyncScheduler` を実行し、`StagingModeEnabled` が `True` かどうかで確かめられます[[18]](#ch73-ref-18)。この値が `True` の間、スケジューラーは Export を実行せず、Import と Synchronization だけを実行します[[26]](#ch73-ref-26)。同じ出力の `SyncCycleEnabled` は、スケジューラーが同期のサイクルを動かしているかを表します[[26]](#ch73-ref-26)。ステージングモードのサーバーでも同期のサイクルを動かしておくという勧めに合っているかは、この値が `True` かどうかで確認します。差分同期は、前回の差分同期から 7日以内に実行する必要があり、この条件はステージングモードのサーバーにも当てはまります[[26]](#ch73-ref-26)。スケジューラーの設定は Entra ID に保存されるため、本番のサーバーで `SyncCycleEnabled` などを変えると、ステージングモードのサーバーにも及びます（`StagingModeEnabled` は除きます）[[26]](#ch73-ref-26)。Synchronization Service Manager の `Operations` の履歴では、ステージングモードのサーバーには Import と Synchronization の実行が並び、本番に切り替えた後は Export の実行が加わります[[18]](#ch73-ref-18)。ステージングモードでも、Synchronization Service Manager から手動で Export を実行することはできます[[18]](#ch73-ref-18)。待機系で Export を実行すると2台が Entra ID へ書き込むことになるため、切り替えのとき以外は手動の Export を実行しないでください。

実機で確かめる：[4.2.6 Entra Connect サーバーで実行履歴と差分同期の Export を確認する](#ch73-observe-adsync-scheduler-and-runs)

<a id="ch73-hybrid-diagnostics" name="ch73-hybrid-diagnostics"></a>

### 3.2 同期と Cloud Kerberos Trust が止まった段階の切り分け

前提：[2.2 Entra Connect Sync と Entra Cloud Sync の同期の仕組み](#ch73-connect-sync-flow)〜[2.7 パスワード複製ポリシーによる特権アカウントの保護](#ch73-kerberos-privileged-scope)

同期と Cloud Kerberos Trust の仕組みは、AD のオブジェクト、同期のサーバー、クライアントのデバイスの3か所に状態を残します。不具合が起きたときは、それぞれの場所の状態から、どの段階で止まっているかを絞り込みます。確かめる対象は 3つです。AD では `AzureADKerberos` と `krbtgt_AzureAD`（[2.6.3節](#ch73-observe-azureadkerberos-and-krbtgt)）、Seamless SSO 用の `AZUREADSSOACC`（[2.5.1節](#ch73-observe-azureadssoacc-account)）を、クライアントでは `dsregcmd /status` と `klist cloud_debug`（[4.3節](#ch73-observe-dsregcmd-join-and-tgt-state)）を読みます。

AD 側の確認では、`AzureADKerberos` のコンピューターオブジェクトがあること、`msDS-KrbTgtLink` が `krbtgt_AzureAD` を指していること、許可と拒否の一覧（[2.7節](#ch73-kerberos-privileged-scope)）に何が入っているかを確かめます。`AzureADKerberos` は実際のサーバーと結び付いていないため `Get-ADDomainController` には現れず、`Get-ADComputer` や `Get-ADObject` で確認します。この AD 側の読み取りだけではクラウドの鍵との一致を確認できません。`Get-AzureADKerberosServer` による `KeyVersion` と `CloudKeyVersion` の比較は、クラウド認証を要する別の確認です[[3]](#ch73-ref-3)。`AZUREADSSOACC$` の `PasswordLastSet` は AD 側の最終設定日時で、クラウド側と一致する鍵へのロールオーバーが完了した証拠ではありません。

クライアントでは、問題が起きた利用者のセッションで `dsregcmd /status` を実行してください。SSO State の `AzureAdPrt=YES` は PRT があること、`OnPremTgt=YES` はオンプレミスリソース向けの部分 TGT があることを示します。後者は、DC が完全な AD DS の TGT と交換した証拠ではありません[[27]](#ch73-ref-27)。`CloudTgt` はクラウドのリソース向けの TGT です。Windows 11 23H2 より前の `dsregcmd /status` では、現在の `OnPremTGT` に当たる項目が、Next Generation Credentials（NGC）の前提条件の欄（`Ngc Prerequisite Check`）に `CloudTGT` という名前で表示されていました。これは SSO State の `CloudTgt`（クラウドのリソース向けの TGT）とは別の項目なので、OS の版と表示欄を確かめてください[[17]](#ch73-ref-17)。

構成の有無によって、クライアントと AD の状態は次のように変わります[[2]](#ch73-ref-2)[[3]](#ch73-ref-3)[[9]](#ch73-ref-9)[[17]](#ch73-ref-17)。

| 確認対象 | 未構成・無効の状態 | 構成済み・有効の状態 |
|---|---|---|
| クライアント `dsregcmd /status` | AD 参加のみ：`AzureAdJoined=NO`、`DomainJoined=YES`、`AzureAdPrt=NO`、`OnPremTgt` 出力なし。Hybrid Entra Join（Cloud Kerberos Trust 無効）：`AzureAdJoined=YES`、`AzureAdPrt=YES`、`OnPremTgt=NO` | Hybrid Entra Join または Entra Join（Cloud Kerberos Trust 有効）：`AzureAdPrt=YES`、`OnPremTgt=YES`（部分 TGT を保持し、DC で完全な TGT へ交換する） |
| AD の `AzureADKerberos` と `krbtgt*` | `OU=Domain Controllers` に `AzureADKerberos` がなく、`CN=Users` は `krbtgt`（および物理 RODC 用）のみ | `Set-AzureADKerberosServer` 実行後、`CN=AzureADKerberos`（PRP 付き）と `krbtgt_AzureAD`（無効アカウント、鍵を Entra ID と共有）が存在する |
| AD の `AZUREADSSOACC$` | Seamless SSO 無効時は存在しない（Windows 10／11 は PRT を使う） | Seamless SSO 有効時は `CN=Computers` などに存在し、`HTTP/autologon.microsoftazuread-sso.com` などの SPN を持つ |

部分 TGT が必要な構成で `OnPremTgt=NO` なら、WHfB のクラウド信頼の設定（`UseCloudTrustForOnPremAuth`）、ユーザー属性の同期、サインイン方式、`AzureADKerberos` の公開を順に確かめます[[2]](#ch73-ref-2)[[27]](#ch73-ref-27)。`klist cloud_debug` の `Cloud Kerberos enabled by policy` が `0` なら、Kerberos クライアントの設定 `CloudKerberosTicketRetrievalEnabled` が適用されていません[[27]](#ch73-ref-27)。`YES` なら、AD DS のレルムのチケットが同じセッションにあるかを次に確認します。`klist cloud_debug` では、`Cloud Primary (Hybrid logon) TGT available:` が `1` になっているかを確認します。対応する DC の候補は `nltest /dsgetdc:<ドメイン名> /keylist /kdc` で確認できますが、`KEYLIST` は候補の能力であり、そのユーザーのチケット交換が成功した記録ではありません[[3]](#ch73-ref-3)[[24]](#ch73-ref-24)。

`dsregcmd /status` の値から、止まっている段階を絞り込む流れを[図73-13](#figure-73-hybrid-identity-entra-connect-14)に示します。

<a id="figure-73-hybrid-identity-entra-connect-14" name="figure-73-hybrid-identity-entra-connect-14"></a>

![図73-13 OnPremTgt の値で切り分ける](../images/73-hybrid-identity-entra-connect-14.png)

**図73-13**　OnPremTgt の値で切り分ける

[図73-13](#figure-73-hybrid-identity-entra-connect-14)のように、まず `dsregcmd /status` の SSO State に並ぶ 3つの値を確認し、`OnPremTgt` の値で原因を切り分けます。`NO` であれば Entra ID 側から部分 TGT が発行されていない段階を疑い、`YES` であれば DC とのチケット交換の段階を疑います。さらに `klist` で [AD ドメイン](../GLOSSARY.md#term-domain)の TGT が取得できているかを見れば、交換で止まっているかどうかを判断できます。交換の段階では、DC に届くこと、更新を適用した書き込み可能な DC があること、PRP で拒否されていないこと、`KeyVersion` と `CloudKeyVersion` が同じであることの 4点を確かめます。これらは、[2.6節](#ch73-cloud-kerberos-trust)と 2.7節で整理した交換の条件です。

`Get-ADComputer`（または 2.6.3節の `Get-ADObject`）の結果では、`DistinguishedName` が `CN=AzureADKerberos,OU=Domain Controllers,…` で、`msDS-KrbTgtLink` が `krbtgt_AzureAD` のアカウントを指していれば、`Set-AzureADKerberosServer` が作るオブジェクトがそろっています[[3]](#ch73-ref-3)。`msDS-NeverRevealGroup` と `msDS-RevealOnDemandGroup` には、拒否と許可の一覧に入っているグループやアカウントの DN が並びます[[22]](#ch73-ref-22)。ここで確かめるのは、組織で作った Tier 0 や Tier 1 の管理グループが、拒否の一覧に直接、または一覧にあるグループの入れ子を通じて入っているかです。入っていなければ、2.7節で説明したように、組み込みの特権グループに属さない管理者の部分 TGT は、拒否の一覧の初期設定では止まりません。一覧にあるグループの実際のメンバーは、`Get-ADGroupMember -Identity <グループ名> -Recursive` で展開して調べられます。

既存の利用者セッションを調べるときは、`klist tickets` で AD のレルムの TGT（`krbtgt/<ドメイン名>`）と対象サービスのサービスチケット（`cifs/srv01.ad.example.com` など）のメタデータを比べてください。`klist get krbtgt` は新しいチケット要求を発行するので、共有への新規接続と同じく、既存の状態を読み取るだけの操作ではありません[[15]](#ch73-ref-15)。レルムが `KERBEROS.MICROSOFTONLINE.COM` のチケットはクラウド TGT で、AD DS の Kerberos を使うオンプレミスのリソースには使われません[[15]](#ch73-ref-15)。`OnPremTgt=YES` でも AD の TGT がない場合は、DC への到達性、対応 DC、PRP を調べてください。AD の TGT があるのにサービスチケットがない場合は、既存の要求記録と SPN を確認してください。サービスチケットがあっても共有の許可やアクセスの成否は別です[[27]](#ch73-ref-27)。別の方式で得たチケットが残っていることもあるので、チケットがあるだけでは、Cloud Kerberos Trust の交換で得たものかどうかは分かりません。

実機で確かめる：[4.3 dsregcmd /status と klist cloud_debug で端末の参加状態と Cloud Kerberos ポリシーの反映を確認する](#ch73-observe-dsregcmd-join-and-tgt-state)

<a id="ch73-values" name="ch73-values"></a>

### 3.3 設定値・既定値・上限の一覧

前提：[2.2 Entra Connect Sync と Entra Cloud Sync の同期の仕組み](#ch73-connect-sync-flow)〜[2.7 パスワード複製ポリシーによる特権アカウントの保護](#ch73-kerberos-privileged-scope)

Entra Connect Sync の版は 2.x で、1.x の版はすでに同期が動きません。2026年11月16日時点の最新版は 2.6.92.0（2026年9月23日公開）です。Microsoft は、2027年4月7日までに 2.6.84.0 以降へ更新し、Entra ID への接続をアプリケーションによる認証（application-based authentication）へ切り替えることを求めています。これを満たさないと、その日以降に同期が止まります[[12]](#ch73-ref-12)。本章で扱った主な設定値、既定値、上限、期限を次にまとめます。

| 項目 | 値・期限 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| 同期サイクルの間隔 | 既定 30分[[4]](#ch73-ref-4) | [2.2.1節](#ch73-connect-sync-flow-4140928) | [4.2.6節](#ch73-observe-adsync-scheduler-and-runs) |
| パスワードハッシュ同期の間隔とハートビート | 変更送信は約 2分周期[[8]](#ch73-ref-8)。待機中のハートビート（イベント `654`）は 30分周期[[28]](#ch73-ref-28) | [2.4節](#ch73-cloud-sign-in-8d01e96) | [2.4.1節](#ch73-observe-phs-config-and-events) |
| パスワードハッシュ同期の変換仕様 | 16バイト MD4 を UTF-16 の64バイトへ展開＋10バイトのユーザー別ソルト＋PBKDF2-HMAC-SHA256（1,000回反復）で 32バイト派生ハッシュを生成[[8]](#ch73-ref-8) | [2.4節](#ch73-cloud-sign-in-8d01e96) | [2.4.1節](#ch73-observe-phs-config-and-events) |
| Connect Sync と Cloud Sync の規模の上限 | Connect Sync はドメインごとのオブジェクト数に上限なし、グループは 25万人まで。Cloud Sync はドメインごとに 15万、グループは 5万まで（プロビジョニングエージェントは 3台推奨）[[10]](#ch73-ref-10)[[11]](#ch73-ref-11) | [2.2.2節](#ch73-connect-sync-flow-471d61b) | — |
| Entra Connect Sync の版と移行期限 | 2027年4月7日までに 2.6.84.0 以降へ更新し、アプリケーションによる認証を構成する[[12]](#ch73-ref-12) | [2.2.2節](#ch73-connect-sync-flow-471d61b) | [4.2.6節](#ch73-observe-adsync-scheduler-and-runs) |
| 既存クラウドユーザーとの照合保護 | 管理者ロール保持者へのソフトマッチは既定で拒否。2026年7月1日から特権ロール割り当て／資格あり・`onPremisesObjectIdentifier` 設定済みアカウントへのハードマッチも抑止。テナント全体の抑止は `BlockSoftMatchEnabled`・`BlockCloudObjectTakeoverThroughHardMatchEnabled`[[13]](#ch73-ref-13) | [2.3.3節](#ch73-source-anchor-7978b8b) | — |
| `AZUREADSSOACC` の鍵の更新 | 少なくとも 30日ごと[[9]](#ch73-ref-9) | [2.5節](#ch73-seamless-sso-prt) | [2.5.1節](#ch73-observe-azureadssoacc-account) |
| Cloud Kerberos Trust の対応版 | クライアント：Windows 10 21H2（KB5010415 以降）／Windows 11 21H2（KB5010414 以降、FIDO2 は Windows 10 2004 以降）。DC：Windows Server 2016（KB4534307 以降）／2019（KB4534321 以降）／2022／2025[[3]](#ch73-ref-3)[[16]](#ch73-ref-16) | [2.6.1節](#ch73-cloud-kerberos-trust-90229c8) | [4.3節](#ch73-observe-dsregcmd-join-and-tgt-state)、[2.6.3節](#ch73-observe-azureadkerberos-and-krbtgt) |
| PHS 用 AD DS コネクタ拡張権利 | ドメイン NC ルートに対する `Replicating Directory Changes`（`1131f6aa-9c07-11d1-f79f-00c04fc2dcd2`）と `Replicating Directory Changes All`（`1131f6ad-9c07-11d1-f79f-00c04fc2dcd2`）[[7]](#ch73-ref-7)[[8]](#ch73-ref-8) | [3.1.1節](#ch73-connector-staging-f41ee9c) | [4.4節](#ch73-observe-connector-staging) |
| `StagingModeEnabled`（ステージングモード） | 本番系は `False`、待機系は `True`（Import・Synchronization のみ実行し、Export・PHS・パスワード書き戻しを停止）[[18]](#ch73-ref-18)[[26]](#ch73-ref-26) | [3.1.2節](#ch73-connector-staging-5252889) | [4.2.6節](#ch73-observe-adsync-scheduler-and-runs) |

<a id="ch73-hands-on" name="ch73-hands-on"></a>

## 4. 実機で確かめる：同期サイクル・PRT と TGT 状態・コネクタ権限の点検と切り分け

<a id="ch73-ho-tools" name="ch73-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

同期サイクル、コネクタアカウントの権限、および端末の参加状態と TGT 項目は、3か所のツールを組み合わせて確認します。同期サーバーでは Synchronization Service Manager と PowerShell（`ADSync` モジュール）、DC では PowerShell（`ActiveDirectory` モジュール）、クライアント端末では `dsregcmd` と `klist` を使います。ステージングモードのサーバーを置く構成では、本番系とステージング系の両方で確認します。

本章の 4.2.1節〜4.2.5節、4.4節、4.5節は読み取り専用の確認手順です。4.2.6節の差分同期の実測では試験用ユーザーの `Description` 属性を一時変更して確認後に元へ戻し、4.3節ではクライアント端末のレジストリ値 `CloudKerberosTicketRetrievalEnabled` を一時的に `1` へ変更・再起動したうえで確認後に削除します。変更後は必ず元の状態へ戻してください。

状態を変える操作と戻し方は次のとおりです。

| 対象 | 変える値 | 戻し方 | 節 |
| --- | --- | --- | --- |
| 試験用ユーザー（`sync-test01`）の AD の `Description` 属性 | 一時的な値 `Sync verification test (temporary)` | 控えた元の値へ戻し（元が空なら `-Clear Description`）、差分同期をもう一度実行する | [4.2.6節](#ch73-observe-adsync-scheduler-and-runs) |
| クライアント端末のレジストリ値 `CloudKerberosTicketRetrievalEnabled` | `1`（未設定から変更） | `Remove-ItemProperty` で値を削除する（`Parameters` キーを新規作成した場合はキーも削除する） | [4.3節](#ch73-observe-dsregcmd-join-and-tgt-state) |
| クライアント端末の再起動 | レジストリ値の反映を確認するために実施 | 戻す操作はない | [4.3節](#ch73-observe-dsregcmd-join-and-tgt-state) |

<a id="ch73-observe-connect-sync-flow" name="ch73-observe-connect-sync-flow"></a>

### 4.2 同期の実行履歴とオブジェクトの対応を確認する

Synchronization Service Manager の Operations で、[同期](#ch73-connect-sync-flow)の各段階の実行結果を確認します。Metaverse Object Properties を開くと、どのコネクタのオブジェクトが結合され、属性がどの規則で取り込まれたかが分かります。

<a id="ch73-screen-verify-58-01-a-section" name="ch73-screen-verify-58-01-a-section"></a>

#### 4.2.1 Operations の実行履歴と Import の結果

[2.2.1節](#ch73-connect-sync-flow-4140928)の同期サイクルのうち、実行履歴と `Delta Import` の結果を確かめます。

<a id="ch73-screen-verify-58-01-a" name="ch73-screen-verify-58-01-a"></a>

![画面73-5a Synchronization Service Manager の Operations。直近の同期サイクルの Import の実行を選んだところ](../images/captures/VERIFY-70-01-a.png)

**画面73-5a**　Synchronization Service Manager の Operations。直近の同期サイクルの Import の実行を選んだところ

[画面73-5a](#ch73-screen-verify-58-01-a)は、同期サーバーの `Synchronization Service Manager`（`miisclient.exe`）で `Operations` タブを開き、AD DS コネクタの `Delta Import` の行を選んだ画面です。上の一覧は新しい実行が上に並び、先頭の6行が1回の同期サイクル（AD の `Delta Import` → Entra ID の `Delta Import` → AD の `Delta Synchronization` → Entra ID の `Delta Synchronization` → Entra ID の `Export` → AD の `Export`）を表します。`Status` はすべて `success` で、その下にも30分ごとに同じ6行の組が続いています。下のペインには選んだ実行の詳細が出ており、`Step Type` は `Delta Import (Stage Only)`（AD からの読み取りをコネクタ空間へ入れるだけの段階）、`Connection Status` は DC の389番ポートへの接続が `success` です。`Synchronization Statistics` の `Staging` は `Unchanged`・`Adds`・`Updates`・`Renames`・`Deletes` がすべて `0`、`Discovery` の `Filtered Objects` だけが `1`（フィルターで除外されたオブジェクト1件）となっています。

<a id="ch73-screen-verify-58-01-b-section" name="ch73-screen-verify-58-01-b-section"></a>

#### 4.2.2 Delta Synchronization の実行結果

同じ同期サイクルの `Delta Synchronization`（[2.2.1節](#ch73-connect-sync-flow-4140928)）の統計を確認します。

<a id="ch73-screen-verify-58-01-b" name="ch73-screen-verify-58-01-b"></a>

![画面73-5b Synchronization Service Manager の Operations。Delta Synchronization の実行を選んだところ](../images/captures/VERIFY-70-01-b.png)

**画面73-5b**　Synchronization Service Manager の Operations。Delta Synchronization の実行を選んだところ

[画面73-5b](#ch73-screen-verify-58-01-b)は、同じサイクルの AD の `Delta Synchronization`（`6:03:23`）を選んだ画面です。下のペインの表題は `Inbound Synchronization` で、受け入れ側の同期規則をコネクタ空間のオブジェクトに適用した結果が、`Projections`（メタバースへの新しい投影）、`Joins`（既存のメタバースのオブジェクトへの結合）、`Connectors with Flow Updates`（属性の流れで更新があったコネクタ）などの項目で数えられます。この実行では `Disconnectors` が2で、そのほかの項目は0です。右側の `Flow Errors` は空で、属性の流れでエラーは出ていません。段階ごとに実行の行とこのような統計があるので、トラブルのときは、AD から読めていないのか（`Import`）、規則の適用で結合や投影に至っていないのか（`Synchronization`）、クラウドへの書き込みが拒否されたのか（`Export`）を、Profile Name と Status、下のペインの統計とエラーの欄で切り分けられます。

<a id="ch73-screen-verify-58-01-c-section" name="ch73-screen-verify-58-01-c-section"></a>

#### 4.2.3 Connectors に表示される同期先を確認する

`Connectors` タブでは、[2.2.1節](#ch73-connect-sync-flow-4140928)で触れた AD DS と Entra ID の2つのコネクタの状態を並べて確認できます。

<a id="ch73-screen-verify-58-01-c" name="ch73-screen-verify-58-01-c"></a>

![画面73-5c Synchronization Service Manager の Connectors。2つのコネクタの一覧](../images/captures/VERIFY-70-01-c.png)

**画面73-5c**　Synchronization Service Manager の Connectors。2つのコネクタの一覧

[画面73-5c](#ch73-screen-verify-58-01-c)は、`Connectors` タブです。一覧にはコネクタが2つあり、`Total number of Connectors: 2` と出ます。1つは `Type` が `Active Directory Domain Services` のオンプレミス AD DS コネクタ、もう1つは `Type` が `Windows Azure Active Directory` で始まる Entra ID のコネクタです。どちらも `State` は `Idle` で、実行中ではありません。右側の `Actions` には、`Properties`、`Configure Run Profiles`、`Run` などの操作が並びます。下のペインには、選んでいる Entra ID のコネクタの直近の実行（`Export`、`6:03:26`〜`6:03:32`、`success`）が出て、`Adds`、`Updates`、`Renames`、`Deletes`、`Delete Adds` がすべて0です。コネクタ空間はこのコネクタごとに1つずつあります。

<a id="ch73-screen-verify-58-01-d-section" name="ch73-screen-verify-58-01-d-section"></a>

#### 4.2.4 メタバースの属性の取得元と同期規則

`Metaverse Search` から同期ユーザーの `Properties` を開き、メタバースの属性がどちらのコネクタと同期規則から取り込まれたか（[2.2.1節](#ch73-connect-sync-flow-4140928)）を確かめます。

<a id="ch73-screen-verify-58-01-d" name="ch73-screen-verify-58-01-d"></a>

![画面73-5d Metaverse Object Properties の属性。属性ごとの元のコネクタと同期規則](../images/captures/VERIFY-70-01-d.png)

**画面73-5d**　Metaverse Object Properties の属性。属性ごとの元のコネクタと同期規則

[画面73-5d](#ch73-screen-verify-58-01-d)は、`Metaverse Search` で検索条件を付けずに `Search` を押し、一覧に並んだ同期ユーザーの1人を選んで `Properties` を開いた画面です。上の `Object type` は `person` で、これがメタバースのオブジェクトです。`Attributes` タブは、属性ごとに `Value`、その値の元になった `Contributing MA`（コネクタ）、使われた `Sync Rule`、`Type`、`Last Modified` を示します。`accountName`、`cn`、`displayName`、`givenName`、`sn`、`userPrincipalName`、`pwdLastSet` などは、`Contributing MA` が AD のコネクタで、`Sync Rule` が `In from AD - User ...` です。一方、`cloudAnchor` と `cloudSourceAnchor` は、`Contributing MA` が Entra ID のコネクタで、`Sync Rule` が `In from AAD - Us...`、`Last Modified` も、ほかの属性（`2026/11/10 13:10:55`）より後の `2026/11/10 13:40:53` です。同じ1つのメタバースのオブジェクトの属性が、AD と Entra ID の両方のコネクタから集まっていて、どちらから来た値かが属性ごとに分かります。このほかに `sourceAnchor` や `objectSid` などの識別子の属性も並び、どれも AD のコネクタが元です。

<a id="ch73-screen-verify-58-01-e-section" name="ch73-screen-verify-58-01-e-section"></a>

#### 4.2.5 AD と Entra ID のオブジェクトの結合

同じ `Metaverse Object Properties` の `Connectors` タブで、AD と Entra ID の2つのコネクタ空間が 1つのメタバース オブジェクトに結合している様子（[2.2.1節](#ch73-connect-sync-flow-4140928)）を確認します。

<a id="ch73-screen-verify-58-01-e" name="ch73-screen-verify-58-01-e"></a>

![画面73-5e Metaverse Object Properties の Connectors。AD と Entra ID の2つのコネクタ空間のオブジェクトの結合](../images/captures/VERIFY-70-01-e.png)

**画面73-5e**　Metaverse Object Properties の Connectors。AD と Entra ID の2つのコネクタ空間のオブジェクトの結合

[画面73-5e](#ch73-screen-verify-58-01-e)は、同じダイアログの `Connectors` タブです。このメタバースのオブジェクトに結び付いているコネクタ空間のオブジェクトが2行あり、1行目はオンプレミス AD DS のコネクタのユーザー DN、2行目は Entra ID のコネクタのオブジェクトです。`Join Method` は、どちらも `SyncRule` になっています。AD 側と Entra ID 側のオブジェクトが、直接つながるのではなく、1つのメタバースのオブジェクトを介してつながっていることが、この2行で確かめられます。

<a id="ch73-observe-adsync-scheduler-and-runs" name="ch73-observe-adsync-scheduler-and-runs"></a>

#### 4.2.6 Entra Connect サーバーで実行履歴と差分同期の Export を確認する

本番系の Entra Connect サーバー上で `Get-ADSyncScheduler` と直近 6件の `Get-ADSyncRunProfileResult` を取得し、GUI を開かずにスケジューラー設定と同期サイクルの成否（[2.2.1節](#ch73-connect-sync-flow-4140928)・[3.1.2節](#ch73-connector-staging-5252889)）を確かめます。続いて、AD の属性を一時的に変えて差分同期を実行し、本番系で `Export` まで書き出されることを確かめます。

```powershell
Import-Module ADSync; Get-ADSyncScheduler | Select-Object StagingModeEnabled,SyncCycleEnabled,CurrentlyEffectiveSyncCycleInterval,NextSyncCyclePolicyType | Format-List
Get-ADSyncRunProfileResult -NumberRequested 6 | Select-Object ConnectorName,RunProfileName,Result,StartDate | Format-Table -AutoSize
```

<a id="ch73-screen-verify-60-06" name="ch73-screen-verify-60-06"></a>

![画面73-6 本番系 Entra Connect の Get-ADSyncScheduler 設定と Get-ADSyncRunProfileResult 履歴](../images/captures/VERIFY-70-06.png)

**画面73-6**　本番系 Entra Connect の Get-ADSyncScheduler 設定と Get-ADSyncRunProfileResult 履歴

[画面73-6](#ch73-screen-verify-60-06)では、`Get-ADSyncScheduler` の出力に `StagingModeEnabled : False`（本番稼働系）、`SyncCycleEnabled : True`、有効同期間隔 `00:30:00`（30分）、次回ポリシー `Delta` が表示されています。`Get-ADSyncRunProfileResult` の出力には、両コネクタの `Delta Import` → `Delta Synchronization` → `Export` がすべて `success` で並んでいます。ステージング系では、同じ一覧に `Export` が現れません（[4.2.6節](#ch73-observe-adsync-scheduler-and-runs)の表）。

続いて、本番系の Entra Connect サーバー（`StagingModeEnabled = False`）で AD 側の属性変更が実際に `Export` まで書き出される挙動を確認します。DC 上で試験用ユーザー（`sync-test01`）の `Description` 属性を控え、一時的に `'Sync verification test (temporary)'` へ書き換えたうえで、本番系の同期サーバーから `Start-ADSyncSyncCycle -PolicyType Delta` を実行します。完了後の各ステップの `ExportUpdate` 件数と `csexport.exe` による Pending Exports 件数を確認したら、DC 側で `Description` を元の値へ戻し、もう一度差分同期を実行します。

```powershell
# 1. DC 上で変更前の Description を保存し、一時的な値へ書き換える
$orig = (Get-ADUser sync-test01 -Properties Description).Description
Set-ADUser sync-test01 -Description 'Sync verification test (temporary)'

# 2. 本番系の Entra Connect サーバー（ec01）で変更済みの Description と StagingModeEnabled を確かめ、Delta 同期後の ExportUpdate と Pending Exports を確認する
Import-Module ADSync
'AD description: ' + ([adsisearcher]'(sAMAccountName=sync-test01)').FindOne().Properties.description
'StagingModeEnabled = ' + (Get-ADSyncScheduler).StagingModeEnabled
$t0 = (Get-Date).ToUniversalTime()
Start-ADSyncSyncCycle -PolicyType Delta | Out-Null
Start-Sleep -Seconds 10
while ((Get-ADSyncScheduler).SyncCycleInProgress) { Start-Sleep -Seconds 5 }

Get-ADSyncRunProfileResult -NumberRequested 10 |
    Where-Object { $_.StartDate -ge $t0 } |
    Sort-Object StartDate |
    ForEach-Object {
        $step = @(Get-ADSyncRunStepResult -RunHistoryId $_.RunHistoryId)[0]
        [pscustomobject]@{
            Connector    = $_.ConnectorName
            RunProfile   = $_.RunProfileName
            Result       = $_.Result
            ExportUpdate = $step.ExportUpdate
        }
    } | Format-Table -AutoSize

# Pending Exports の確認（本番系は Export 完了後のため 0 件）
$bin = 'C:\Program Files\Microsoft Azure AD Sync\Bin'
foreach ($c in 'ad.example.com', 'contoso.onmicrosoft.com - AAD') {
    $out = Join-Path $env:TEMP 'pending-export.xml'
    & "$bin\csexport.exe" $c $out /f:x | Out-Null
    $count = @(([xml](Get-Content $out -Raw -Encoding UTF8)).SelectNodes('//cs-object')).Count
    "Pending Export on connector [$c]: $count object(s)"
    Remove-Item $out -ErrorAction SilentlyContinue
}

# 3. 確認後、DC 上で Description を元の値へ戻す
if ($null -ne $orig) {
    Set-ADUser sync-test01 -Description $orig
} else {
    Set-ADUser sync-test01 -Clear Description
}

# 4. 本番系の Entra Connect サーバー（ec01）で再度 Delta 同期を実行してクラウド側も元へ戻す
Start-ADSyncSyncCycle -PolicyType Delta | Out-Null
```

<a id="ch73-screen-verify-70-21" name="ch73-screen-verify-70-21"></a>

![画面73-7 本番系 Entra Connect（StagingModeEnabled = False）での差分同期による ExportUpdate = 1 と Pending Export = 0](../images/captures/VERIFY-70-21.png)

**画面73-7**　本番系 Entra Connect（StagingModeEnabled = False）での差分同期による ExportUpdate = 1 と Pending Export = 0

[画面73-7](#ch73-screen-verify-70-21)では、`sync-test01` の `Description` を `Sync verification test (temporary)` へ変更した直後に、本番系の Entra Connect サーバー（`StagingModeEnabled = False`）で `Delta` 同期を実行しています。両コネクタの `Delta Import` → `Delta Synchronization` に続いて Entra ID コネクタの `Export` が `Result = success`・`ExportUpdate = 1` で完了し、直後の `csexport.exe` による Pending Exports も両コネクタとも `0 object(s)` になっています。これに対してステージング系（`StagingModeEnabled = True`）では、`Delta Import` と `Delta Synchronization` だけが実行され、`Export` は実行されません[[18]](#ch73-ref-18)。変更はクラウドへ書き込まれず、Entra ID コネクタの Pending Exports に残ります。本番系と待機系の違いを次の表に整理します[[18]](#ch73-ref-18)[[26]](#ch73-ref-26)。

| サーバー（`StagingModeEnabled`） | `SyncCycleEnabled` | 実行される RunProfile | `ExportUpdate` / Pending Exports の変化 | PHS・パスワード書き戻し |
|---|---|---|---|---|
| **本番系（`False`・[画面73-7](#ch73-screen-verify-70-21)）** | `True` | `Delta Import` → `Delta Synchronization` → `Export` | Entra ID コネクタの `Export` で `ExportUpdate = 1` を書き込み、直後の Pending Exports は `0` 件 | 実行する |
| **待機系（`True`・ステージングモード）** | `True` | `Delta Import` → `Delta Synchronization` のみ（`Export` は実行しない） | クラウドへ書き込まず、変更は Pending Exports に残る（`csexport.exe` で送信前確認が可能） | 実行しない |

<a id="ch73-observe-dsregcmd-join-and-tgt-state" name="ch73-observe-dsregcmd-join-and-tgt-state"></a>

### 4.3 dsregcmd /status と klist cloud_debug で端末の参加状態と Cloud Kerberos ポリシーの反映を確認する

クライアント端末で、確認したい利用者の通常のセッションを使います。別の管理者アカウントへ昇格していないプロンプトから `dsregcmd /status` を実行し、ドメイン参加・Entra 参加の状態（`DomainJoined`・`AzureAdJoined`）と `AzureAdPrt` の出力を確かめてください（[2.5節](#ch73-seamless-sso-prt)）[[17]](#ch73-ref-17)[[27]](#ch73-ref-27)。

```powershell
dsregcmd /status | Select-String -Pattern 'AzureAdJoined|DomainJoined|EnterpriseJoined|PRT|OnPremTgt|CloudTgt' | Select-Object -First 14
```

<a id="ch73-screen-verify-60-03" name="ch73-screen-verify-60-03"></a>

![画面73-8 クライアント端末の dsregcmd /status（DomainJoined・AzureAdJoined・PRT 状態）](../images/captures/VERIFY-70-03.png)

**画面73-8**　クライアント端末の dsregcmd /status（DomainJoined・AzureAdJoined・PRT 状態）

[画面73-8](#ch73-screen-verify-60-03)では、`DomainJoined : YES` かつ `AzureAdJoined : NO` のため、この端末がオンプレミス AD DS のみに参加し、Hybrid Entra Join が構成されていないことが分かります（`AzureAdPrt : NO` となり、`OnPremTgt`・`CloudTgt` の行も出力されません）。

次に、このオンプレミス AD 参加のみの端末上で、Kerberos クライアントの設定（`HKLM:\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters\CloudKerberosTicketRetrievalEnabled`）を未設定から `1` へ切り替えたときの挙動を確認します。**設定前**・**設定直後（再起動前）**・**再起動後**の 3段階で、`klist cloud_debug`、`dsregcmd /status`、`nltest /dsgetdc:... /keylist /kdc` の出力を比べます（Hybrid Entra Join／Entra Join 構成済みの端末における `AzureAdPrt`・`OnPremTgt` の読み方は[3.2節](#ch73-hybrid-diagnostics)の対比表にあります[[27]](#ch73-ref-27)）。

```powershell
$p = 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters'

# 1. 変更前（未設定）の状態を確認する
klist cloud_debug | Select-String 'enabled by policy|AS_REP callback|Cloud Referral|CloudAP call failed'
dsregcmd /status  | Select-String 'AzureAdJoined|DomainJoined|AzureAdPrt |OnPremTgt|CloudTgt'
nltest /dsgetdc:ad.example.com /keylist /kdc | Select-String 'DC:|Flags'

# 2. CloudKerberosTicketRetrievalEnabled = 1 を設定し、再起動前の klist cloud_debug を確認する
#    再起動すると PowerShell の変数は消えるため、キーを新規作成したかどうかを再起動前に控えておく
if (-not (Test-Path $p)) {
    New-Item -Path $p | Out-Null   # 既存のキーを作り直さない（-Force を付けるとキーの中の値が消える）
    Write-Output 'Parameters キーを新規作成しました（再起動後の片付けでキーも削除してください）'
}
New-ItemProperty -Path $p -Name CloudKerberosTicketRetrievalEnabled -Value 1 -PropertyType DWord -Force | Out-Null
klist cloud_debug | Select-String 'enabled by policy'

# 3. 端末を再起動した後、同じ 3コマンドを再実行する
#    確認後は次のコマンドでレジストリ値を削除して元の未設定状態へ戻す（再起動で 0 に戻る）
# $p = 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa\Kerberos\Parameters'
# Remove-ItemProperty -Path $p -Name CloudKerberosTicketRetrievalEnabled -ErrorAction SilentlyContinue
# （手順 2 で「Parameters キーを新規作成しました」と表示された場合だけ）Remove-Item -Path $p
```

<a id="ch73-screen-verify-70-20" name="ch73-screen-verify-70-20"></a>

![画面73-9 CloudKerberosTicketRetrievalEnabled = 1 の設定前後および再起動前後の klist cloud_debug・dsregcmd /status・nltest の変化](../images/captures/VERIFY-70-20.png)

**画面73-9**　CloudKerberosTicketRetrievalEnabled = 1 の設定前後および再起動前後の klist cloud_debug・dsregcmd /status・nltest の変化

[画面73-9](#ch73-screen-verify-70-20)は、変更前と設定直後、再起動後の出力を並べています。キーがない端末では、手順 2 のとおり先に `New-Item $p` でキーを作ってから、値を設定してください。キーがすでにある端末では、キーを作らずに値だけを設定してください（`New-Item` に `-Force` を付けると、既存のキーの中の値が消えます）。

| 確認タイミング | レジストリ値 | `Cloud Kerberos enabled by policy` | `dsregcmd /status`（`AzureAdPrt`） | `nltest /keylist /kdc` と `klist cloud_debug` の結果 |
| --- | --- | --- | --- | --- |
| **変更前（未設定）** | 未設定 | **`0`** | `AzureAdJoined : NO`、`DomainJoined : YES`、`AzureAdPrt : NO` | DC は `KEYLIST` 対応（この例では `\\dc02...`）。`Cloud Referral TGT present in cache: 0`、`CloudAP call failed with 0xc000005f` |
| **値 `1` 設定直後（再起動前）** | `1` | **`0`**（変化しない） | 同上 | この例では、再起動前の `klist cloud_debug` には反映されていない |
| **値 `1` 設定・再起動後** | `1` | **`1`**（有効化） | `AzureAdJoined : NO`、`DomainJoined : YES`、`AzureAdPrt : NO` | ポリシー有効かつ DC は `KEYLIST` 対応でも、`AzureAdPrt : NO` のままで `Cloud Referral TGT` と `OnPremTgt` は取得されない（`CloudAP call failed with 0xc000005f` は変更前から出ている） |

この例では、`CloudKerberosTicketRetrievalEnabled = 1` は設定した直後には反映されず、端末を再起動した後に `Cloud Kerberos enabled by policy: 1` へ切り替わりました（ポリシーの更新でも反映されます[[34]](#ch73-ref-34)）。ポリシーが `1` になり、接続先 DC が `KEYLIST` フラグを持っていても、オンプレミス AD のみに参加した端末は `AzureAdPrt : NO` のままで、`Cloud Referral TGT` と `OnPremTgt` は取得されません。部分 TGT を受け取るには、クライアントのポリシーと DC の `KEYLIST` 対応に加えて、Hybrid Entra Join または Entra Join で PRT を持つことが必要です[[2]](#ch73-ref-2)[[27]](#ch73-ref-27)。確認後は、手順 3 のコマンドでレジストリ値を削除し、手順 2 でキーを新規作成した場合はキーも削除してください。必要に応じて再起動して、元の未設定の状態へ戻してください。

<a id="ch73-observe-connector-staging" name="ch73-observe-connector-staging"></a>
<a id="ch73-screen-verify-58-02-section" name="ch73-screen-verify-58-02-section"></a>

### 4.4 AD コネクタアカウントの権限を確認する

ドメインコントローラー（または管理端末）の PowerShell で、同期に使う AD コネクタアカウント（`MSOL_*`）を特定し、[3.1.1節](#ch73-connector-staging-f41ee9c)で整理した PHS 用の拡張権利をドメイン NC ルート上でどの主体が持っているかを点検します。

```powershell
# 1. AD DS内の Entra Connect コネクタ アカウント（MSOL_*）とパスワード最終設定日時を確認する
Get-ADUser -Filter "SamAccountName -like 'MSOL_*'" -Properties PasswordLastSet, Description, Enabled |
    Select-Object SamAccountName, Enabled, PasswordLastSet, DistinguishedName, Description

# 2. ドメインNCルート上で Replicating Directory Changes All (1131f6ad-...) を持つACEを確認する
$domainDn = (Get-ADDomain).DistinguishedName
(Get-Acl -Path "AD:$domainDn").Access |
    Where-Object { $_.ObjectType -eq [guid]'1131f6ad-9c07-11d1-f79f-00c04fc2dcd2' -or ($_.ActiveDirectoryRights -match 'ExtendedRight' -and $_.ObjectType -eq [guid]::Empty) } |
    Select-Object IdentityReference, AccessControlType, ActiveDirectoryRights, ObjectType
```

<a id="ch73-screen-verify-58-02" name="ch73-screen-verify-58-02"></a>

![画面73-10 Entra Connect のコネクタ アカウント（MSOL_）と、ドメインの NC の先頭で複製の拡張権利を持つ主体](../images/captures/VERIFY-70-02.png)

**画面73-10**　Entra Connect のコネクタ アカウント（MSOL_）と、ドメインの NC の先頭で複製の拡張権利を持つ主体

[画面73-10](#ch73-screen-verify-58-02)の前半には、`MSOL_` で始まる AD DS コネクタアカウントが2件表示されています。どちらも `CN=Users` にあり、`Enabled` は `True`、`Description` にはインストール識別子と稼働中の同期サーバー名（画面では本番系の `EC01` と待機系の `EC02`）、同期先テナント名が記録されています。後半はドメイン NC ルートの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）のうち `1131f6ad-9c07-11d1-f79f-00c04fc2dcd2`（`Replicating Directory Changes All`）または全拡張権利（`00000000-...`）を許可している[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）の一覧です。`BUILTIN\Administrators`・`Domain Admins`・`Domain Controllers` と並んで、2つの `MSOL_` アカウントが `1131f6ad-…` を持っています。使われなくなった旧同期サーバーの `MSOL_` アカウントが残っていないかも、この一覧で点検してください。

<a id="ch73-observe-troubleshooting" name="ch73-observe-troubleshooting"></a>

### 4.5 同期と Cloud Kerberos Trust が失敗したときの切り分け

同期の反映遅れや Cloud Kerberos Trust での社内共有接続エラーが起きたときは、[3.2節](#ch73-hybrid-diagnostics)と[図73-13](#figure-73-hybrid-identity-entra-connect-14)の順に次の5段階で確認します。

1. **同期サーバーで稼働側とサイクル結果を見る**：[4.2.6節](#ch73-observe-adsync-scheduler-and-runs)の `Get-ADSyncScheduler` で `StagingModeEnabled` と `SyncCycleEnabled` を確認し、本番系で `Import`・`Synchronization`・`Export` のどこで止まったかを `Operations`（[4.2.1節](#ch73-screen-verify-58-01-a-section)）で特定します。
2. **PHS の疎通とエラーを調べる**：クラウドサインインで最新パスワードが通らないときは、[2.4.1節](#ch73-observe-phs-config-and-events)で `Enabled : True` と直近 3時間以内のイベント `654` およびエラー（`611`・`652`・`655`）を確認します。
3. **クライアントで `OnPremTgt` とポリシーを見る**：[4.3節](#ch73-observe-dsregcmd-join-and-tgt-state)の `dsregcmd /status` と `klist cloud_debug` を利用者セッションで実行します。`OnPremTgt=NO` の場合は、Cloud Kerberos Trust のポリシー（`UseCloudTrustForOnPremAuth`）が有効で、証明書信頼のポリシーが未構成であること（[2.6.2節](#ch73-cloud-kerberos-trust-e1ac44a)）、および `sourceAnchor` 同期（[2.3.2節](#ch73-observe-sourceanchor-guid-base64)）を見直します。`Cloud Kerberos enabled by policy: 0` の場合は、Kerberos クライアントの設定 `CloudKerberosTicketRetrievalEnabled` が適用されているかを確かめます。
4. **DC への到達性と完全な TGT 交換を調べる**：`OnPremTgt=YES` なのに共有を開けない場合は、クライアントから `nltest /dsgetdc:<ドメイン名> /keylist /kdc` で対応 DC と DNS・TCP/UDP 88 到達性を確かめ、`klist tickets` で AD ドメインの TGT が発行されているかを確認します。
5. **AD 側の `AzureADKerberos` と PRP・鍵版数を見る**：[2.6.3節](#ch73-observe-azureadkerberos-and-krbtgt)で `AzureADKerberos` の `msDS-NeverRevealGroup` に該当利用者の特権グループが入っていないかを確認し、クラウド側の鍵版数と不一致が疑われる場合は `Get-AzureADKerberosServer` で `KeyVersion` と `CloudKeyVersion` を比べます[[3]](#ch73-ref-3)。

<a id="ch73-summary" name="ch73-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| Entra Connect Sync と Entra Cloud Sync はどう違い、同期の進捗はどこで確認するか | Entra Connect Sync はオンプレミス SQL Server のコネクタ空間・メタバースで同期し待機系をステージングモードで持ちます。Cloud Sync はクラウド側で規則を管理し、gMSA で動く軽量プロビジョニングエージェントを複数台同時稼働できます。 | [2.1節](#ch73-directory-boundary)、[2.2節](#ch73-connect-sync-flow)、[4.2節](#ch73-observe-connect-sync-flow) |
| 改名やフォレスト移行を経てもアカウントの対応を保ち、既存のクラウドアカウントの乗っ取りを防ぐにはどうするか | `sourceAnchor` に `mS-DS-ConsistencyGuid` を用いて移行先へ引き継ぎ、既存のクラウド特権アカウントへのソフト／ハードマッチを抑止してクラウド専用の管理者アカウントを使います。 | [2.3節](#ch73-source-anchor) |
| PHS・PTA・フェデレーションで AD 側の依存はどう違い、PHS の値が漏れても Pass-the-Hash に使えないのはなぜか | 可用性の面では、PHS は約2分ごとの差分読み取りのみでオンプレミス障害時もクラウドへのサインインが継続するのに対し、PTA とフェデレーションはサインインごとにオンプレミスへ依存します。また、PHS の値が漏れても Pass-the-Hash に使えないのは、AD の NT ハッシュ（MD4）をそのまま送らず、ソルトを加えて PBKDF2-HMAC-SHA256（1,000回）で不可逆変換した値のみを送信しているためです。 | [2.4節](#ch73-cloud-sign-in)、[2.5節](#ch73-seamless-sso-prt) |
| Cloud Kerberos Trust で `dsregcmd /status` の `OnPremTgt` が `YES` なのに社内共有を開けないときはどこを調べるか | `OnPremTgt=YES` は Entra ID から部分 TGT を受け取った段階までしか示さないため、書き込み可能 DC への DNS／TCP・UDP 88 到達性と `AzureADKerberos` の PRP による交換拒否を調べます。 | [2.6節](#ch73-cloud-kerberos-trust)、[3.2節](#ch73-hybrid-diagnostics)、[4.3節](#ch73-observe-dsregcmd-join-and-tgt-state) |
| 同期サーバー（待機系や Cloud Sync エージェントを含む）と `AzureADKerberos` の特権境界はどう守るか | PHS 用の AD DS コネクタアカウント（`MSOL_*`）は DCSync と同じ `Replicating Directory Changes All` 拡張権利を持つため同期サーバー全体を Tier 0 として保護し、`AzureADKerberos` の PRP は、組み込みの特権グループが既定の拒否の一覧に入っているので、独自に作った管理グループは `msDS-NeverRevealGroup` に追加します。 | [2.7節](#ch73-kerberos-privileged-scope)、[3.1節](#ch73-connector-staging)、[4.4節](#ch73-observe-connector-staging) |
| ハイブリッド環境全体の特権アクセスはどの枠組みで整理し、どのような順序で近代化を進めるか | 従来の AD Tier モデルの3層を、制御・管理・データ／ワークロードの3プレーンとユーザー／アプリアクセスの2経路へ広げたエンタープライズ アクセス モデルで整理します。導入は Rapid Modernization Plan（RaMP）に従い、新しいリスクの蓄積を先に止めてから既存の過剰な権限や未保護のアカウントを整理します。 | [2.8節](#ch73-eam-ramp) |

関係する章は次のとおりです。Kerberos の TGT・PAC・PKINIT と鍵信頼は[第31章](31-kerberos.md#ch31-overview)、RODC と特権グループ保護は[第24章](24-installation-promotion.md#ch24-overview)・[第41章](41-administrative-delegation.md#ch41-overview)、パスワードハッシュ同期は[第30章](30-passwords-secrets.md#ch30-overview)にあります。DCSync とハイブリッドの攻撃経路は[第62章](62-security-attacks-defense-tier-model.md#ch62-overview)、オンプレミス AD のハーデニングは[第63章](63-ad-hardening.md#ch63-overview)、AD Tier モデルの Tier 0 範囲は[第64章](64-tier-model.md#ch64-overview)、PAW の構築例とクラウド経由の管理経路は[第65章](65-paw-build-example.md#ch65-overview)にあります。侵害後の Entra Connect 再構築は[第66章 2.8.2節](66-post-compromise-forest-recovery.md#ch66-pki-hybrid-recovery-fa33c5c)、症状からの横断的な切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-overview)を参照してください。

次の[第74章](74-windows-server-2025-migration.md#ch74-overview)は、同じフォレストの中で AD DS を Windows Server 2025 へ段階的に移行する手順と確認条件を扱います。

<a id="ch73-references" name="ch73-references"></a>

## 参考資料

- [1] <a id="ch73-ref-1" name="ch73-ref-1"></a>Microsoft Learn、What is hybrid identity with Microsoft Entra ID and synchronization options（Entra Connect Sync vs Cloud Sync）。https://learn.microsoft.com/en-us/entra/identity/hybrid/whatis-hybrid-identity
- [2] <a id="ch73-ref-2" name="ch73-ref-2"></a>Microsoft Learn、Windows Hello for Business Cloud Kerberos trust deployment and architecture。https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/deploy/hybrid-cloud-kerberos-trust
- [3] <a id="ch73-ref-3" name="ch73-ref-3"></a>Microsoft Learn、Passwordless security key sign-in to on-premises resources（Microsoft Entra Kerberos `AzureADKerberos` and PRP protection）。https://learn.microsoft.com/en-us/entra/identity/authentication/howto-authentication-passwordless-security-key-on-premises
- [4] <a id="ch73-ref-4" name="ch73-ref-4"></a>Microsoft Learn、Microsoft Entra Connect Sync: Technical Concepts（Connector Space, Metaverse, Sync Pipeline and Staging Mode）。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/concept-azure-ad-connect-sync-architecture
- [5] <a id="ch73-ref-5" name="ch73-ref-5"></a>Microsoft Learn、Microsoft Entra Connect: Design concepts（`sourceAnchor` and `ms-DS-ConsistencyGuid`）。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/plan-connect-design-concepts
- [6] <a id="ch73-ref-6" name="ch73-ref-6"></a>Microsoft Learn、Protect your hybrid identity infrastructure and Microsoft Entra Connect Tier 0 guidance。https://learn.microsoft.com/en-us/entra/architecture/security-operations-infrastructure
- [7] <a id="ch73-ref-7" name="ch73-ref-7"></a>Microsoft Learn、Microsoft Entra Connect: Accounts and permissions（`MSOL_` account and replication extended rights）。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/reference-connect-accounts-permissions
- [8] <a id="ch73-ref-8" name="ch73-ref-8"></a>Microsoft Learn、Implement password hash synchronization with Microsoft Entra Connect Sync（PBKDF2-HMAC-SHA256 cryptographic pipeline）。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-password-hash-synchronization
- [9] <a id="ch73-ref-9" name="ch73-ref-9"></a>Microsoft Learn、Microsoft Entra Seamless Single Sign-On: Technical deep dive（`AZUREADSSOACC$` and Kerberos ticket validation）。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-sso-how-it-works
- [10] <a id="ch73-ref-10" name="ch73-ref-10"></a>Microsoft Learn、Migrate from Microsoft Entra Connect Sync to Cloud Sync: decision guide。https://learn.microsoft.com/en-us/entra/identity/hybrid/cloud-sync/connect-to-cloud-sync-decision-guide
- [11] <a id="ch73-ref-11" name="ch73-ref-11"></a>Microsoft Learn、Prerequisites for Microsoft Entra Cloud Sync。https://learn.microsoft.com/en-us/entra/identity/hybrid/cloud-sync/how-to-prerequisites
- [12] <a id="ch73-ref-12" name="ch73-ref-12"></a>Microsoft Learn、Microsoft Entra Connect: Version release history。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/reference-connect-version-history
- [13] <a id="ch73-ref-13" name="ch73-ref-13"></a>Microsoft Learn、Configure Microsoft Entra Connect for an existing tenant。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-install-existing-tenant
- [14] <a id="ch73-ref-14" name="ch73-ref-14"></a>Microsoft Learn、Choose the right authentication method for your Microsoft Entra hybrid identity solution。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/choose-ad-authn
- [15] <a id="ch73-ref-15" name="ch73-ref-15"></a>Microsoft Learn、Introduction to Microsoft Entra Kerberos。https://learn.microsoft.com/en-us/entra/identity/authentication/kerberos
- [16] <a id="ch73-ref-16" name="ch73-ref-16"></a>Microsoft Learn、Plan a Windows Hello for Business deployment。https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/deploy/
- [17] <a id="ch73-ref-17" name="ch73-ref-17"></a>Microsoft Learn、Troubleshoot devices by using the dsregcmd command。https://learn.microsoft.com/en-us/entra/identity/devices/troubleshoot-device-dsregcmd
- [18] <a id="ch73-ref-18" name="ch73-ref-18"></a>Microsoft Learn、Microsoft Entra Connect: Staging server and disaster recovery。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-sync-staging-server
- [19] <a id="ch73-ref-19" name="ch73-ref-19"></a>Microsoft Learn、Microsoft Entra pass-through authentication security deep dive。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-pta-security-deep-dive
- [20] <a id="ch73-ref-20" name="ch73-ref-20"></a>Microsoft Learn、Understanding Primary Refresh Token (PRT)。https://learn.microsoft.com/en-us/entra/identity/devices/concept-primary-refresh-token
- [21] <a id="ch73-ref-21" name="ch73-ref-21"></a>Microsoft Learn、Windows Hello for Business authentication。https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/how-it-works-authentication
- [22] <a id="ch73-ref-22" name="ch73-ref-22"></a>Microsoft Learn、ms-DS-Never-Reveal-Group attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-msds-neverrevealgroup
- [23] <a id="ch73-ref-23" name="ch73-ref-23"></a>Microsoft Learn、Review the removal of the default members from the Denied RODC Password Replication Group。https://learn.microsoft.com/en-us/services-hub/microsoft-engage-center/health/remediation-steps-ad/review-the-removal-of-default-members-from-the-denied-rodc-password-replication-group
- [24] <a id="ch73-ref-24" name="ch73-ref-24"></a>Microsoft Learn、Use Kerberos for single sign-on (SSO) to your resources with Microsoft Entra Private Access（Troubleshoot）。https://learn.microsoft.com/en-us/entra/global-secure-access/how-to-configure-kerberos-sso
- [25] <a id="ch73-ref-25" name="ch73-ref-25"></a>Microsoft Learn、Microsoft Entra seamless single sign-on。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-sso
- [26] <a id="ch73-ref-26" name="ch73-ref-26"></a>Microsoft Learn、Microsoft Entra Connect Sync: Scheduler。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-sync-feature-scheduler
- [27] <a id="ch73-ref-27" name="ch73-ref-27"></a>Microsoft Learn、Troubleshoot Microsoft Entra Kerberos（PRT、クラウド用 TGT、オンプレミス用の部分 TGT の見分け方）。https://learn.microsoft.com/en-us/entra/identity/authentication/troubleshoot-microsoft-entra-kerberos
- [28] <a id="ch73-ref-28" name="ch73-ref-28"></a>Microsoft Learn、Troubleshoot password hash synchronization with Microsoft Entra Connect Sync。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/tshoot-connect-password-hash-synchronization
- [29] <a id="ch73-ref-29" name="ch73-ref-29"></a>Microsoft Learn、Microsoft Entra Connect Sync: Configure filtering。https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-sync-configure-filtering
- [30] <a id="ch73-ref-30" name="ch73-ref-30"></a>Microsoft Learn、Configure Microsoft Entra hybrid join。https://learn.microsoft.com/en-us/entra/identity/devices/how-to-hybrid-join
- [31] <a id="ch73-ref-31" name="ch73-ref-31"></a>Microsoft Learn、Enterprise access model。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-access-model
- [32] <a id="ch73-ref-32" name="ch73-ref-32"></a>Microsoft Learn、Security rapid modernization plan。https://learn.microsoft.com/en-us/security/privileged-access-workstations/security-rapid-modernization-plan
- [33] <a id="ch73-ref-33" name="ch73-ref-33"></a>Microsoft Learn、ESAE retirement。https://learn.microsoft.com/en-us/security/privileged-access-workstations/esae-retirement
- [34] <a id="ch73-ref-34" name="ch73-ref-34"></a>Microsoft Learn、Enable Microsoft Entra Kerberos authentication for hybrid identities on Azure Files（Configure the clients to retrieve Kerberos tickets）。https://learn.microsoft.com/en-us/azure/storage/files/storage-files-identity-auth-hybrid-identities-enable#configure-the-clients-to-retrieve-kerberos-tickets

[前の章：第72章](72-non-windows-integration.md)｜[目次](../README.md#章一覧)｜[次の章：第74章](74-windows-server-2025-migration.md)
