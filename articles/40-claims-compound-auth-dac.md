# クレーム・複合認証・動的アクセス制御の仕組み

[前の章：第39章](39-permissions.md)｜[目次](../README.md#章一覧)｜[次の章：第41章](41-administrative-delegation.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。Windows Server 2016、2019、2022 に共通するクレーム・複合認証・動的アクセス制御および認証ポリシーサイロの仕組みも扱います。

<a id="ch40-key-points" name="ch40-key-points"></a>

**この章のキーポイント**

- [AD DS](../GLOSSARY.md#term-ad-ds) は、部門・機密区分・端末状態などの属性値やサイロ所属を[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）が署名したクレームとして [Kerberos](../GLOSSARY.md#term-kerberos) の特権属性証明書（PAC）へ組み込みます。静的セキュリティグループの掛け合わせによるグループ急増やトークン肥大化を抑えつつ、多軸の条件でアクセスを判定できます。
- 複合認証では、Kerberos Armoring（Flexible Authentication Secure Tunneling：FAST）で通信を保護したうえで、ユーザーと端末の情報を1つの[サービスチケット](../GLOSSARY.md#term-service-ticket)へ結合します。NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）の認証では、デバイスクレームと複合認証は使えません。
- 中央アクセスポリシー（Central Access Policy：CAP）はローカルの[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）と AND で評価され、導入前に提案ポリシー（`ProposedAcl`）とイベント `4818` で差分を監査できます。
- [認証ポリシーとサイロ](../GLOSSARY.md#term-authentication-silo)は KDC がチケットを発行する時点で端末条件や [Ticket-Granting Ticket](../GLOSSARY.md#term-tgt)（TGT）の有効期間を判定するため、導入するときは、まず監査モード（`Enforce: False`）で影響を確認してから強制へ切り替えてください。

**目次**

- [1. 概要：クレーム・複合認証・動的アクセス制御とは何か](#ch40-overview)
  - [1.1 定義と主な特徴](#ch40-group-bloat)
  - [1.2 クレームと複合認証による認可が解決する課題](#ch40-architecture)
  - [1.3 全体像](#ch40-standard-flow)
- [2. 基本：クレーム・複合認証・動的アクセス制御を成り立たせる仕組み](#ch40-basics)
  - [2.1 クレーム型定義とユーザー・デバイスクレームの伝達](#ch40-claim-types)
  - [2.2 Kerberos Armoring（FAST）と複合認証](#ch40-fast-compound-auth)
  - [2.3 ファイル分類・中央アクセス規則・中央アクセスポリシーとステージング](#ch40-fci-car-cap)
  - [2.4 認証ポリシーと認証ポリシーサイロ](#ch40-auth-policy-silos)
  - [2.5 状態の確認に使う値とコマンド](#ch40-observations)
- [3. 詳細：条件付き ACE のバイナリ式・信頼越えクレーム変換・前提条件](#ch40-details)
  - [3.1 条件付き ACE の型・バイナリ条件式と DACL・CAP の二重評価](#ch40-conditional-ace-binary)
  - [3.2 リソースサーバーの複合認証対応と NTLM の制約](#ch40-server-bit-ntlm)
  - [3.3 フォレスト信頼を越えるクレーム変換ポリシー](#ch40-claim-transformation)
  - [3.4 OS バージョン比較と前提条件](#ch40-version-matrix)
  - [3.5 設定値・既定値・上限の一覧](#ch40-settings-limits)
- [4. 実機で確かめる：クレーム定義・中央アクセスポリシー・認証サイロ・条件付き ACE](#ch40-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch40-ho-tools)
  - [4.2 クレーム型の作成と組み込みサイロクレームを確認する](#ch40-observe-claim-types)
  - [4.3 中央アクセス規則と中央アクセスポリシーの定義を確認する](#ch40-observe-car-cap)
  - [4.4 認証ポリシーと認証ポリシーサイロを監査モードで確認する](#ch40-observe-auth-silo)
  - [4.5 NTFS フォルダーの条件付き ACE を SDDL と icacls で比較する](#ch40-observe-ntfs-cond-ace)
  - [4.6 クライアント端末のクレーム状態と KDC・クライアント設定の ON／OFF 差を確認する](#ch40-observe-client-claims)
  - [4.7 クレーム・複合認証・CAP・認証サイロの障害切り分け](#ch40-diagnosis)
- [まとめ](#ch40-summary)
- [参考資料](#ch40-references)

<a id="ch40-overview" name="ch40-overview"></a>

## 1. 概要：クレーム・複合認証・動的アクセス制御とは何か

<a id="ch40-group-bloat" name="ch40-group-bloat"></a>

### 1.1 定義と主な特徴

従来の[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）と[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）によるアクセス判定（[第39章](39-permissions.md#ch39-effective-access)）だけでは、ユーザー属性や端末状態を条件に組み込めません。クレーム、複合認証（Compound Authentication）、[動的アクセス制御](../GLOSSARY.md#term-dac)（Dynamic Access Control：DAC）、および認証ポリシーサイロは、属性・端末・リソース分類を組み合わせて認可を拡張する仕組みです[[1]](#ch40-ref-1)[[3]](#ch40-ref-3)[[4]](#ch40-ref-4)。

この仕組みの主な特徴は次のとおりです[[1]](#ch40-ref-1)[[3]](#ch40-ref-3)[[4]](#ch40-ref-4)[[6]](#ch40-ref-6)。

| 特徴 | 内容 |
| --- | --- |
| KDC 署名付きの属性伝達（クレーム） | AD DS の構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（構成 NC）に定義した属性やサイロ所属を、KDC が Kerberos の PAC へ署名付きで格納する |
| ユーザーと端末の結合（複合認証） | FAST で保護した Kerberos 通信のうえで、ユーザー TGT とコンピューター TGT を1つのサービスチケットへ結合する |
| 条件付き [ACE](../GLOSSARY.md#term-ace) と中央アクセスポリシー | アクセス制御エントリ（ACE）の条件式とファイル分類（リソース属性）を照合し、中央アクセスポリシー（CAP）をローカル DACL と AND で評価する |
| 発行時制限と段階移行 | 認証ポリシーサイロでチケット発行時に端末条件や TGT 期間を制限し、CAP のステージング（イベント `4818`）やサイロ監査（`305`／`306`）で切替前に影響を検証できる |

クレーム・複合認証・DAC・認証ポリシーサイロが実現する範囲と、対象外の条件は次のとおりです[[1]](#ch40-ref-1)[[3]](#ch40-ref-3)[[4]](#ch40-ref-4)[[5]](#ch40-ref-5)[[10]](#ch40-ref-10)。

| 保証すること | 保証しないこと |
| --- | --- |
| クライアント・KDC・リソースサーバーがすべて Kerberos クレームと複合認証に対応しているとき、改ざん検知された属性・端末情報で条件式を評価すること | NTLM 認証へ後退した接続で、デバイスクレームや `@Device` 条件が成立すること。KDC の `Request compound authentication` を有効にした環境で、`0x20000` のないサーバーに複合認証が返ること |
| CAP の `ProposedAcl` と認証サイロの監査モードにより、実アクセスを遮断せずに差分イベントで影響を検証できること | AD 属性やサイロ所属を変更した直後に、既存の TGT やサービスチケットの PAC が自動更新されること |
| 認証ポリシーサイロにより、対象アカウントのチケット発行を許可された端末や短い TGT 期間へ制限できること | 組み込み `Administrator`（[相対識別子](../GLOSSARY.md#term-rid)（RID）500）やオフラインのキャッシュログオンまで認証ポリシーサイロで強制制限できること |

クレーム・複合認証・DAC・認証ポリシーサイロの仕組みは、次の作業で必要になります。

- 運用：`whoami /claims` が `User claims unknown.` になる原因や、`icacls` で許可に見えるフォルダーで拒否される原因を切り分ける
- セキュリティ：管理端末（[Privileged Access Workstation](../GLOSSARY.md#term-paw)：PAW）からのみ特権チケットを許す認証サイロや、全社共通の機密区分を強制する CAP を設計する
- 移行：[フォレスト信頼](../GLOSSARY.md#term-forest-trust)越しのクレーム変換ポリシーや、混在環境での FAST・CAP ステージングの段階移行を計画する

<a id="ch40-architecture" name="ch40-architecture"></a>

### 1.2 クレームと複合認証による認可が解決する課題

クレーム・複合認証・DAC・認証ポリシーサイロの組み合わせは、次の要件を満たします[[1]](#ch40-ref-1)[[2]](#ch40-ref-2)[[3]](#ch40-ref-3)[[4]](#ch40-ref-4)。

- 部門・拠点・機密区分といった多軸の条件が増えても、静的セキュリティグループの急増とトークンの肥大化を起こさずに認可を維持できること
- 同じユーザーであっても「どの管理状態の端末から接続しているか」を KDC が署名した情報で判定できること
- 既存のローカル DACL や Kerberos 基盤を置き換えるのではなく、監査モードとステージングを通じて段階的に導入できること

従来の SID ベース認可だけで 20の部門 × 5つの拠点 × 3段階の機密区分を表現しようとすると、組み合わせだけで 300個の静的グループが生まれます。異動のたびに所属更新の負担が増し、PAC サイズの上限（トークン肥大化）にも抵触しやすくなります。さらに従来の[アクセストークン](../GLOSSARY.md#term-access-token)にはユーザーとそのグループの SID しか入らず、接続元端末の SID や属性は入らないため、端末側の条件をファイルサーバーの ACL で判定できませんでした[[1]](#ch40-ref-1)[[2]](#ch40-ref-2)。

静的グループのみの制御とクレーム・条件付き ACE による制御の違いを[図40-1](#figure-40-claims-compound-auth-dac-01)で比較します。

<a id="figure-40-claims-compound-auth-dac-01" name="figure-40-claims-compound-auth-dac-01"></a>

![図40-1 静的グループのみの制御とクレーム・条件付き ACE による制御の比較](../images/40-claims-compound-auth-dac-01.png)

**図40-1**　静的グループのみの制御とクレーム・条件付き ACE による制御の比較

[図40-1](#figure-40-claims-compound-auth-dac-01)のとおり、クレームと複合認証では AD DS の属性値と端末情報を KDC がチケットへ組み込み、条件付き ACE で直接比較するため、静的グループの増殖を抑えられます[[1]](#ch40-ref-1)[[2]](#ch40-ref-2)。また、クレーム伝達は Kerberos の拡張（FAST と PAC バッファ）の上で動くため、NTLM 経路ではデバイスクレームと複合認証が使えません[[3]](#ch40-ref-3)[[5]](#ch40-ref-5)。KDC の `Request compound authentication` ポリシーを有効にした環境では、リソースサーバー側にも対応ビット（`0x20000`）が必要です（[3.2節](#ch40-server-bit-ntlm)）[[15]](#ch40-ref-15)。

この方式では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 属性の定義と署名付き伝達 | どの AD 属性をクレームとして発行するかを[フォレスト](../GLOSSARY.md#term-forest)共通で定義し、改ざんできない形でトークンへ運ぶ | 構成 NC のクレーム型定義と PAC クレームバッファ（[2.1節](#ch40-claim-types)） |
| 通信保護とユーザー・端末の結合 | 事前認証を保護しつつ、ユーザーと端末の双方の情報を1つのチケットへ結び付ける | Kerberos Armoring（FAST）と複合認証（[2.2節](#ch40-fast-compound-auth)） |
| 中央ポリシーの配布と安全な切替 | ファイル分類と中央アクセス規則をサーバーへ配布し、本番切替前に影響差分を観測する | ファイル分類インフラストラクチャ（FCI）・中央アクセス規則（CAR）・CAP とステージング（イベント `4818`）（[2.3節](#ch40-fci-car-cap)） |
| チケット発行時点での端末・期間制限 | 特権アカウントの利用端末や TGT 有効期間を KDC 側で制限し、監査から強制へ安全に移行する | 認証ポリシーと認証ポリシーサイロ（[2.4節](#ch40-auth-policy-silos)） |

<a id="ch40-standard-flow" name="ch40-standard-flow"></a>

### 1.3 全体像

AD DS 構成 NC の定義、KDC の FAST・PAC 発行、ファイルサーバーの FCI・CAP 判定、監査ログが連携する流れを[図40-2](#figure-40-claims-compound-auth-dac-02)に示します。

<a id="figure-40-claims-compound-auth-dac-02" name="figure-40-claims-compound-auth-dac-02"></a>

![図40-2 クレーム・複合認証・動的アクセス制御・認証サイロの全体像](../images/40-claims-compound-auth-dac-02.png)

**図40-2**　クレーム・複合認証・動的アクセス制御・認証サイロの全体像

[図40-2](#figure-40-claims-compound-auth-dac-02)のとおり、AD DS の構成 NC は `CN=Claims Configuration` 配下にクレーム型と変換規則を、`CN=AuthN Policy Configuration` 配下に認証ポリシーと認証ポリシーサイロを保持します。クライアント端末は FAST で保護された Kerberos 通信で KDC からユーザーと端末の複合チケットを取得し、ファイルサーバーへ提示します。ファイルサーバーでは、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）で配布された CAP と FCI のリソース属性を使い、ローカルセキュリティ機関（[Local Security Authority](../GLOSSARY.md#term-lsa)：LSA）がアクセスを判定します。強制適用前の検証には、CAP のステージング差分を記録するイベント `4818` と、認証サイロの監査結果を記録するイベントを使います（[2.4 節](#ch40-auth-policy-silos)）[[1]](#ch40-ref-1)[[4]](#ch40-ref-4)[[9]](#ch40-ref-9)。

<a id="ch40-basics" name="ch40-basics"></a>

## 2. 基本：クレーム・複合認証・動的アクセス制御を成り立たせる仕組み

<a id="ch40-claim-types" name="ch40-claim-types"></a>

### 2.1 クレーム型定義とユーザー・デバイスクレームの伝達

AD DS におけるクレーム（Claim）とは、ユーザーまたはコンピューターオブジェクトが持つ属性や所属状態を「クレーム ID と値の組」として表現し、KDC が PAC の中へ署名付きで格納する認可情報です[[1]](#ch40-ref-1)[[6]](#ch40-ref-6)。どの属性をクレームとして発行するかは、フォレスト全体で複製される構成 NC 配下の `CN=Claim Types,CN=Claims Configuration,CN=Services,CN=Configuration,<フォレストルート DN>` コンテナーに `msDS-ClaimType` オブジェクトとして定義します[[1]](#ch40-ref-1)。構成 NC に格納されるため、クレーム型を作成・変更するには Enterprise Admins 権限が必要であり、変更内容はフォレスト内のすべての[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）へ複製されます。

クレーム型は適用対象クラス（`AppliesToClasses`）によって、**ユーザークレーム**と**デバイスクレーム**に大別されます。

- **ユーザークレーム**：`User` クラスや `inetOrgPerson` クラスの属性（例：`department`、`company`、`c`（国コード）、カスタム属性）を元にして発行します。条件付き ACE の式の中では `@User.<クレーム ID>` として参照します。
- **デバイスクレーム**：`Computer` クラスの属性（例：管理区分や設置場所を示す属性）や、組み込みの認証ポリシーサイロ所属（`ad://ext/AuthenticationSilo`）を元にして発行します。条件式の中では `@Device.<クレーム ID>` として参照します。

構成 NC のクレーム型定義から KDC が PAC を生成し、接続先サーバーのアクセストークンへ展開される流れを[図40-3](#figure-40-claims-compound-auth-dac-04)に示します。

<a id="figure-40-claims-compound-auth-dac-04" name="figure-40-claims-compound-auth-dac-04"></a>

![図40-3 クレーム型定義から PAC とアクセス トークンへの伝達](../images/40-claims-compound-auth-dac-04.png)

**図40-3**　クレーム型定義から PAC とアクセス トークンへの伝達

[図40-3](#figure-40-claims-compound-auth-dac-04)のとおり、構成 NC の `CN=Claim Types` に置かれた定義が `SourceAttribute`（参照元スキーマ属性）と `ID`（例：`ad://ext/DepartmentClaim:...`）を指定します。KDC は有効（`Enabled: True`）なクレーム型だけを抽出し、対象ユーザーやコンピューターの属性実値を読み取って PAC の専用バッファへ書き込みます。ユーザークレームは `PAC_CLIENT_CLAIMS_INFO`（Buffer Type `0x0D`）、デバイスクレームは `PAC_DEVICE_CLAIMS_INFO`（Buffer Type `0x0F`）に格納されます[[6]](#ch40-ref-6)。サービスチケットを検証した接続先サーバーの LSA は両バッファを読み出し、アクセストークン内の `User Claims` と `Device Claims` として展開します[[6]](#ch40-ref-6)。

組み込みの `AuthenticationSilo`（ID は `ad://ext/AuthenticationSilo`）はスキーマ属性を直接参照せず（`SourceAttribute` が空）、KDC がアカウントのサイロ割り当て状態から動的に値を生成する特殊なクレーム型です。カスタムクレーム型を `New-ADClaimType` で作成すると、フォレスト内で一意になるよう ID 末尾に 16桁の 16進ランダム文字列（例：`ad://ext/DepartmentClaim:88df4ea6dc3c4677`）が自動付与されます。そのため、中央アクセス規則や条件付き ACE でカスタムクレームを参照するときは、`DisplayName` ではなくこの完全な `ID` 文字列を使用します。

クレームを実運用へ組み込む際は、属性データの品質管理と権限設計が欠かせません。たとえば `department` 属性をユーザーが自分自身で書き換えられる委任設定になっていると、利用者が属性値を変更して他部門のファイルへ不正にアクセスできる状態になります。クレームの参照元にする属性は、人事連携サービスや限られた管理グループだけが書き込めるよう AD DS のアクセス許可を見直してください。

AD DS のユーザー属性を書き換えても、すでに発行済みの Kerberos チケットに含まれる PAC は自動的に書き換わりません。グループメンバーシップの変更と同じく、新しい TGT とサービスチケットを取得し直した時点で新しいクレーム値が反映されます。

クレーム型を無制限に有効化すると PAC サイズが増大し認証処理やネットワーク転送の負荷が上がるため、アクセス制御や監査で実際に使う属性だけを厳選して有効化してください。

さらに詳しく：[3.3 フォレスト信頼を越えるクレーム変換ポリシー](#ch40-claim-transformation)

実機で確かめる：[4.2 クレーム型の作成と組み込みサイロクレームを確認する](#ch40-observe-claim-types)

<a id="ch40-fast-compound-auth" name="ch40-fast-compound-auth"></a>

### 2.2 Kerberos Armoring（FAST）と複合認証

クレームを安全にやり取りし、さらにユーザー情報と端末情報を1つのチケットへ結び付けるには、2つの Kerberos 拡張が必要です。**Kerberos Armoring（FAST）**と**複合認証（Compound Authentication）**です[[3]](#ch40-ref-3)[[5]](#ch40-ref-5)。

通常の Kerberos 認証（AS 交換）では、クライアントがユーザーのパスワード由来の鍵で暗号化した事前認証データ（タイムスタンプ）を KDC へ送信します。この通信はネットワーク上で盗聴されるとオフラインの辞書攻撃を受ける恐れがあり、平文で送られる KDC エラー応答やオプションフラグの改ざんも完全には防げません。RFC 6113 で定義され、`[MS-KILE]` で Windows に実装された FAST（Kerberos Armoring）は、この弱点を補う仕組みです[[3]](#ch40-ref-3)[[5]](#ch40-ref-5)[[11]](#ch40-ref-11)。ドメイン参加済みコンピューターが起動時に取得した**コンピューターアカウントの TGT**（または既存の装甲鍵）を使い、外側を暗号化する「装甲トンネル」を形成します。この装甲の中でユーザーの AS-REQ／AS-REP や Ticket-Granting Service（TGS）要求（TGS-REQ／TGS-REP）を交換することで、事前認証の保護とエラー応答の改ざん検知を両立します。

**複合認証（Compound Authentication）**は、この FAST 通信を発展させ、TGS 要求時に「ユーザーの TGT」に加えて「接続元コンピューターの TGT」を KDC へ併せて提示する仕組みです[[3]](#ch40-ref-3)[[5]](#ch40-ref-5)。KDC は両方の TGT を検証し、対象リソースサーバーが複合認証に対応していれば、発行するサービスチケットの PAC の中へユーザー情報（`PAC_LOGON_INFO` と `PAC_CLIENT_CLAIMS_INFO`）だけでなく、コンピューター側の SID 群を含む `PAC_DEVICE_INFO`（Buffer Type `0x0E`）とデバイスクレームを含む `PAC_DEVICE_CLAIMS_INFO`（Buffer Type `0x0F`）を同時に組み込みます[[6]](#ch40-ref-6)。これにより、接続先のファイルサーバーやアプリケーションサーバーは、リクエスト元のユーザーだけでなく「どのドメイン参加コンピューターから来た接続か」を KDC が署名した PAC で検証できます。

FAST による保護と複合認証によるチケット結合の流れを[図40-4](#figure-40-claims-compound-auth-dac-05)に示します。

<a id="figure-40-claims-compound-auth-dac-05" name="figure-40-claims-compound-auth-dac-05"></a>

![図40-4 Kerberos Armoring（FAST）と複合認証の仕組み](../images/40-claims-compound-auth-dac-05.png)

**図40-4**　Kerberos Armoring（FAST）と複合認証の仕組み

[図40-4](#figure-40-claims-compound-auth-dac-05)のとおり、クライアント端末は最初にコンピューター TGT を取得し（番号1）、コンピューター TGT を基に作った装甲鍵でユーザーの AS-REQ を FAST トンネル内で送信します（番号2）。続く TGS 要求ではユーザー TGT とコンピューター TGT を併せて KDC へ提示します（番号3）。DC の KDC は FAST 装甲と両 TGT を検証し、複合チケットの PAC にユーザー SID・ユーザークレームとデバイス SID・デバイスクレームをまとめて格納します。接続先サーバーの `0x20000` ビットが格納の条件になるかどうかは、KDC の `Request compound authentication` ポリシーの設定によって変わります（[3.2節](#ch40-server-bit-ntlm)）。

Windows の既定状態では、KDC 側もクライアント側もクレーム・複合認証・FAST を自動有効にしていません。有効化するには、次の 2系統の[グループポリシー](../GLOSSARY.md#term-group-policy)を構成する必要があります[[3]](#ch40-ref-3)。

1. **KDC 側（ドメインコントローラー向け GPO）**：`Computer Configuration\Policies\Administrative Templates\System\KDC\KDC support for claims, compound authentication and Kerberos armoring`（クレーム、複合認証、および Kerberos アーマリングに対する KDC のサポート）。
2. **クライアント側（ワークステーション・メンバーサーバー向け GPO）**：`Computer Configuration\Policies\Administrative Templates\System\Kerberos\Kerberos client support for claims, compound authentication and Kerberos armoring`（クレーム、複合認証、および Kerberos アーマリングに対する Kerberos クライアントのサポート）。

KDC 側のポリシーには、段階的な導入を可能にする 4つの動作レベルがあります[[3]](#ch40-ref-3)。

| KDC ポリシーの設定値 | 動作 | 運用での位置付け |
| --- | --- | --- |
| `Not Supported`（未構成または無効） | クレーム・複合認証・FAST を広告せず、要求されても処理しない | 既定状態。`whoami /claims` は無効と表示される |
| `Supported`（サポート） | クライアントが FAST やクレームを要求した場合にだけ応答し、未対応クライアントには従来の Kerberos で応答する | 混在環境での初期展開に使う標準設定 |
| `Always provide claims`（常にクレームを提供） | クライアントの明示要求がなくても、KDC がクレームを PAC へ付与する。[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）が Windows Server 2012 以上のときに働き、2008 R2 以下では `Supported` と同じ動作になる | クレーム利用を前提とするドメインでの推奨段階 |
| `Fail unarmored authentication requests`（アーマリングされていない認証要求を失敗させる） | FAST で保護されていない Kerberos 要求を KDC が拒否する。DFL が Windows Server 2012 以上のときに働き、2008 R2 以下では `Supported` と同じ動作になる | 非対応 OS やサードパーティ Kerberos クライアントが完全にない環境でのみ選択する |

クライアント側のポリシーを有効にすると、レジストリ `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters` に `EnableCbacAndArmor = 1` が書き込まれます。設定が未構成のままでは、AD DS 側でクレーム型を定義していてもクライアント端末のトークンにはクレームが入らず、`whoami /claims` は「このデバイスでは動的アクセス制御の Kerberos サポートが無効になっている」旨を返します。ファイルサーバーなどのメンバーサーバーにも、クライアント側のポリシー（上の 2.）を適用します。コンピューターアカウントの複合認証は、`Support compound authentication`（`ServerAcceptsCompound`）ポリシーで構成します（[3.2節](#ch40-server-bit-ntlm)）[[16]](#ch40-ref-16)。

さらに詳しく：[3.2 リソースサーバーの複合認証対応と NTLM の制約](#ch40-server-bit-ntlm)、[第31章 3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims)

サインイン時の認証からファイルサーバー上の条件付きアクセス判定までの 4段階の流れを[図40-5](#figure-40-claims-compound-auth-dac-03)に示します。

<a id="figure-40-claims-compound-auth-dac-03" name="figure-40-claims-compound-auth-dac-03"></a>

![図40-5 クレーム発行から条件付きアクセス判定までの処理フロー](../images/40-claims-compound-auth-dac-03.png)

**図40-5**　クレーム発行から条件付きアクセス判定までの処理フロー

[図40-5](#figure-40-claims-compound-auth-dac-03)では、認証から認可まで 4つの段階で処理が進みます。第1段階では、クライアント端末が起動時に取得したコンピューター TGT を使って FAST の装甲トンネルを形成し、ユーザーの TGT を安全に取得します。第2段階では、ファイルサーバー向けの Ticket-Granting Service（TGS）要求でユーザー TGT と端末 TGT を併せて提示し、KDC がユーザークレーム、デバイスクレーム、およびデバイス SID 群を1つの PAC へ結合します[[5]](#ch40-ref-5)[[6]](#ch40-ref-6)。第3段階では、サービスチケットを受け取ったファイルサーバーの LSA が PAC を展開し、ユーザークレームとデバイスクレームを含むアクセストークンを構築します。第4段階では、対象フォルダーやファイルの DACL に含まれる条件付き ACE と、[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）に紐付く CAP の条件式をトークンおよびリソース属性（`RA`）と照合し、最終的な許可・拒否を決定します[[1]](#ch40-ref-1)[[7]](#ch40-ref-7)。

この一連の経路は、Kerberos の拡張データと AD DS の構成 NC の定義を使って動作します。クライアント端末・DC・ファイルサーバーのいずれかで Kerberos サポート設定が抜けていたり、通信経路が NTLM へ後退したりすると、第2段階以降の情報が欠落して条件付きアクセス制御が成立しません。

実機で確かめる：[4.6 クライアント端末のクレーム状態と KDC・クライアント設定の ON／OFF 差を確認する](#ch40-observe-client-claims)

<a id="ch40-fci-car-cap" name="ch40-fci-car-cap"></a>

### 2.3 ファイル分類・中央アクセス規則・中央アクセスポリシーとステージング

動的アクセス制御（DAC）の中核は、多数のファイルサーバーに散らばったフォルダーのアクセス許可を、AD DS 側の中央ルールで一貫して制御する仕組みです[[1]](#ch40-ref-1)[[2]](#ch40-ref-2)。従来はサーバーごと、共有フォルダーごとに管理者が個別の DACL を保守していたため、全社的な機密情報のアクセス基準を徹底するのが困難でした。たとえば「個人情報を含むファイルは、該当部門の社員かつ管理端末からだけ閲覧可」といった方針を各サーバーへ手作業で維持し続けるのは現実的ではありません。DAC はこの課題を 4つの層で解決します。具体的には、**リソースプロパティ**、**ファイル分類インフラストラクチャ（FCI）**、**中央アクセス規則（CAR）**、および**中央アクセスポリシー（CAP）**を組み合わせます。

4層の階層構造とファイルサーバーへの配布・適用関係を[図40-6](#figure-40-claims-compound-auth-dac-06)に示します。

<a id="figure-40-claims-compound-auth-dac-06" name="figure-40-claims-compound-auth-dac-06"></a>

![図40-6 リソースプロパティ・中央アクセス規則・中央アクセス ポリシーの階層と配布](../images/40-claims-compound-auth-dac-06.png)

**図40-6**　リソースプロパティ・中央アクセス規則・中央アクセス ポリシーの階層と配布

[図40-6](#figure-40-claims-compound-auth-dac-06)のとおり、AD 構成 NC の定義からファイルサーバー上の適用まで 4つの層が連携します。

1. **リソースプロパティ（`CN=Resource Properties`）**：ファイルやフォルダーに付与できる分類ラベルの型（例：`Department`、`Impact`、`Personally Identifiable Information`）と許容値のリストを AD 構成 NC で定義します[[1]](#ch40-ref-1)。リソースプロパティは参照リスト（Resource Property List）へまとめることで、組織全体で一貫した語彙を共有できます。
2. **FCI による分類（FSRM）**：メンバーサーバーにファイルサーバーリソースマネージャー（File Server Resource Manager：FSRM）の役割を導入すると、AD のリソースプロパティ定義が自動同期されます。管理者はフォルダー単位の手動設定や、ファイル内容の正規表現・文字列一致による自動分類ルールでファイルへ分類ラベルを付与します[[12]](#ch40-ref-12)。付与された分類値は対象オブジェクトのシステムアクセス制御リスト（SACL）に `RA`（Resource Attribute）エントリとして記録されます[[7]](#ch40-ref-7)。
3. **CAR（`CN=Central Access Rules`）**：どのリソースに適用するかを示す**対象リソース条件**（Target Resource Condition、例：`@Resource.Department == "Finance"`）と、許可条件を表す**現行アクセス許可**（`CurrentAcl`、例：`@User.ad://ext/DepartmentClaim:... == "Finance"`）を定義します。後述する**提案アクセス許可**（`ProposedAcl`）も CAR に定義します[[1]](#ch40-ref-1)。対象リソース条件を空にすると、CAP が適用されたすべてのファイルへ無条件にその規則が該当します。
4. **中央アクセスポリシー（CAP：`CN=Central Access Policies`）**：複数の CAR を束ねて1つのポリシーにまとめ、専用の SID 形式の識別子（`PolicyID`：`S-1-17-<ランダムサブオーソリティ>`）を与えます。管理者は GPO の `Computer Configuration\Policies\Windows Settings\Security Settings\File System\Central Access Policy` を使って CAP をファイルサーバーへ配布し、対象共有フォルダーのセキュリティ設定で CAP を割り当てます。割り当てられた CAP の `PolicyID` はフォルダーの SACL に `SP`（Scoped Policy ID）エントリとして書き込まれます[[1]](#ch40-ref-1)[[7]](#ch40-ref-7)。

ファイルサーバーで CAP をいきなり本番適用すると、分類漏れや属性未設定のユーザーが一斉にアクセス拒否になり、業務停止を招く危険があります。このリスクを避けるために用意されているのが**ステージング（Staging Policy）**です[[1]](#ch40-ref-1)[[13]](#ch40-ref-13)。各 CAR には本番適用中の `CurrentAcl` と別に、移行予定の新条件を記述する `ProposedAcl` を設定できます。

ステージング評価とイベント `4818` の記録動作を[図40-7](#figure-40-claims-compound-auth-dac-07)に示します。

<a id="figure-40-claims-compound-auth-dac-07" name="figure-40-claims-compound-auth-dac-07"></a>

![図40-7 中央アクセス ポリシーのステージング評価とイベント 4818](../images/40-claims-compound-auth-dac-07.png)

**図40-7**　中央アクセス ポリシーのステージング評価とイベント 4818

[図40-7](#figure-40-claims-compound-auth-dac-07)のとおり、ファイルサーバーへアクセス要求が届くと、LSA は現行ポリシー（`CurrentAcl`）で実際の許可・拒否を決定して呼び出し元へ返し、同時に提案ポリシー（`ProposedAcl`）を同じトークンで試算します。両者の結果が一致するときは、何も記録しません。現行では許可されるのに提案では拒否される場合（またはその逆）にだけ、Security ログにイベント `4818`（Central Access Policy Staging）を記録します[[9]](#ch40-ref-9)[[13]](#ch40-ref-13)。イベント `4818` には、アクセス元のユーザー、対象ファイル名、要求した操作、現行結果と提案結果の違いが含まれます。

イベント `4818` を記録するには、ファイルサーバー側で[高度な監査ポリシー](../GLOSSARY.md#term-advanced-audit-policy)の `Object Access` → `Audit Central Access Policy Staging`（オブジェクトアクセス → 中央アクセスポリシーのステージングの監査）を有効にする必要があります[[9]](#ch40-ref-9)。一定期間イベント `4818` を収集して想定外の拒否が出ないことを確かめたうえで、`ProposedAcl` を `CurrentAcl` へ昇格させるのが安全な移行手順です。

さらに詳しく：[3.1 条件付き ACE の型・バイナリ条件式と DACL・CAP の二重評価](#ch40-conditional-ace-binary)

実機で確かめる：[4.3 中央アクセス規則と中央アクセスポリシーの定義を確認する](#ch40-observe-car-cap)

<a id="ch40-auth-policy-silos" name="ch40-auth-policy-silos"></a>

### 2.4 認証ポリシーと認証ポリシーサイロ

クレームと条件付き ACE の仕組みは、ファイルサーバーの認可だけでなく、**KDC が Kerberos チケットを発行する際の制限**にも使われます。それが**認証ポリシー（Authentication Policy：`msDS-AuthNPolicy`）**と**認証ポリシーサイロ（Authentication Policy Silo：`msDS-AuthNPolicySilo`）**です[[4]](#ch40-ref-4)。どちらも構成 NC 配下の `CN=AuthN Policy Configuration,CN=Services,CN=Configuration,<フォレストルート DN>` に保存され、ドメイン機能レベル（DFL）が Windows Server 2012 R2 以上のドメインで機能します[[4]](#ch40-ref-4)。TGT 有効期間の指定は DFL の条件だけで働きます。サインイン元の端末の条件（`UserAllowedToAuthenticateFrom`）と、ユーザーや端末のクレームにもとづくサービスチケットの制限（`UserAllowedToAuthenticateTo` など）には、KDC 側とクライアント側のクレーム・複合認証・FAST のサポートも必要です[[10]](#ch40-ref-10)。

認証ポリシーとサイロの役割分担は次のとおりです。

- **認証ポリシー（`msDS-AuthNPolicy`）**：アカウントの種類（ユーザー、コンピューター、サービス）ごとに、TGT の有効期間（`UserTGTLifetimeMins` など）、NTLM のネットワーク認証の可否（`UserAllowedNTLMNetworkAuthentication` など）[[18]](#ch40-ref-18)、および「どの端末からサインインを許可するか（`UserAllowedToAuthenticateFrom`）」「どのサービスへのチケット発行を許可するか（`UserAllowedToAuthenticateTo`／`ServiceAllowedToAuthenticateFrom`）」を条件付きセキュリティ記述子定義言語（SDDL）式で定義します[[4]](#ch40-ref-4)。
- **認証ポリシーサイロ（`msDS-AuthNPolicySilo`）**：特定の管理層（例：[Tier 0](../GLOSSARY.md#term-tier-model) 管理者、Tier 0 専用 PAW、Tier 0 サービス）に属するアカウント群を1つの論理境界にまとめる単位です。1つのアカウントは同時に1つのサイロにしか所属できません。サイロに所属するアカウントがサインインすると、KDC は組み込みの `AuthenticationSilo` クレーム（`ad://ext/AuthenticationSilo`）を PAC へ自動付与します[[4]](#ch40-ref-4)。

サイロと認証ポリシーが KDC の発行時判定で連動する構造を[図40-8](#figure-40-claims-compound-auth-dac-08)に示します。

<a id="figure-40-claims-compound-auth-dac-08" name="figure-40-claims-compound-auth-dac-08"></a>

![図40-8 認証ポリシーと認証ポリシー サイロによる KDC 発行時判定](../images/40-claims-compound-auth-dac-08.png)

**図40-8**　認証ポリシーと認証ポリシー サイロによる KDC 発行時判定

[図40-8](#figure-40-claims-compound-auth-dac-08)のとおり、認証ポリシーサイロで許可メンバーを登録し、アカウント側にサイロを割り当てると、KDC はサイロクレームを PAC へ付与します。認証ポリシーでは、TGT 有効期間の短縮や `UserAllowedToAuthenticateFrom` などの条件式によるサイロ一致を定義します。たとえば、Tier 0 管理者用の認証ポリシーで `UserAllowedToAuthenticateFrom` に `(@USER.ad://ext/AuthenticationSilo == "Tier0Silo")` を設定すると、同じ `Tier0Silo` に所属する PAW からのサインイン要求に対してだけ KDC が TGT を発行します。KDC が `UserAllowedToAuthenticateFrom` を評価するときは、サインイン元のコンピューターアカウントがアクセスチェックの主体になります。そのため、条件式では `@Device` ではなく `@USER.ad://ext/AuthenticationSilo` でサイロ所属を参照します（[第64章 4.7.1節](64-tier-model.md#ch64-screen-verify-54-02-a-section)）[[4]](#ch40-ref-4)。KDC の発行時判定は、ポリシーとサイロの `Enforce` 属性に応じて動作を切り替えます[[4]](#ch40-ref-4)。

- **監査モード（`Enforce: False`）**：条件を満たさない要求であってもチケットを発行しつつ、DC の `Microsoft-Windows-Authentication/AuthenticationPolicyFailures-DomainController` ログへ監査イベントを記録します（TGT はイベント `305`、サービスチケットはイベント `306`）。
- **強制モード（`Enforce: True`）**：条件を満たさない要求に対してチケット発行を拒否し、同じログへ失敗イベントを記録します（TGT はイベント `105`、サービスチケットはイベント `106`、NTLM 拒否はイベント `101`）。

これらのイベントを記録する `Microsoft-Windows-Authentication/AuthenticationPolicyFailures-DomainController` ログは、既定で無効です[[10]](#ch40-ref-10)。Windows Server 2025 の既定では、`Get-WinEvent -ListLog` の `IsEnabled` は `False` です。有効にする手順は[4.6節](#ch40-observe-client-claims)で示します。

特権アカウント保護で使われる **`Protected Users` セキュリティグループ**と認証ポリシーを併用した場合は、[`Protected Users`](../GLOSSARY.md#term-protected-users) の制限が優先されます。アカウントが `Protected Users` に所属していると、ドメインの機能レベルが Windows Server 2012 R2 以上で、サインイン先が Windows 8.1／Windows Server 2012 R2 以降であれば、NTLM 認証、Kerberos 事前認証での DES／RC4 暗号化の種類、Kerberos 委任は、認証ポリシーの設定にかかわらずブロックされます[[14]](#ch40-ref-14)。`Protected Users` に所属するアカウントの TGT の有効期間は、認証ポリシーで指定していなければ 4時間（240分、更新不可）になります。強制モードの認証ポリシーで指定していれば、その値を有効期間とする、更新できない TGT が発行されます[[10]](#ch40-ref-10)[[4]](#ch40-ref-4)。一方、`Protected Users` 単体では「どの端末（PAW）からのサインインだけを許可するか」というホスト制限は行えません。`UserAllowedToAuthenticateFrom` によるサインイン元端末の限定と、120分などアカウントごとの TGT 有効期間の指定は、認証ポリシーとサイロの機能です[[4]](#ch40-ref-4)[[10]](#ch40-ref-10)。そのため、Tier 0 管理者には `Protected Users` と認証ポリシーサイロを組み合わせて適用します。

認証ポリシーとサイロを運用するうえで、例外が 2つあります[[4]](#ch40-ref-4)[[10]](#ch40-ref-10)。第1に、ドメインの組み込み `Administrator` アカウント（相対識別子（RID）500）は、認証ポリシーの強制対象から常に除外されます[[10]](#ch40-ref-10)。第2に、すでに端末ローカルへキャッシュされた資格情報によるオフラインログオンは KDC を経由しないため、認証ポリシーだけでは止められません。このため、[第64章 3.2節](64-tier-model.md#ch64-kdc-auth-silos)で扱うとおり、接続先端末の GPO によるログオン拒否権（`SeDeny*LogonRight`）と認証ポリシーサイロを重ねて境界を作ります。

サイロへアカウントを追加しただけでは、制限は適用されません。アカウント側の `msDS-AssignedAuthNPolicySilo` 属性への割り当てが完了して初めて適用されます。

さらに詳しく：[第64章 3.2節](64-tier-model.md#ch64-kdc-auth-silos)

実機で確かめる：[4.4 認証ポリシーと認証ポリシーサイロを監査モードで確認する](#ch40-observe-auth-silo)

<a id="ch40-observations" name="ch40-observations"></a>

### 2.5 状態の確認に使う値とコマンド

クレーム、複合認証、CAP、認証サイロが期待どおりに動いているかを調べるときは、AD DS 側の定義、クライアント端末のトークンとポリシー、ファイルサーバーの ACL・SACL、およびイベントログの 4か所を突き合わせます。

| 確認する値・記録 | 何を示すか | 主な確認方法（コマンド・ログ） | 説明と実例の節 |
| --- | --- | --- | --- |
| クレーム型の定義と ID | どの AD 属性がどのクレーム ID（`ad://ext/...`）で発行対象になっているか | `Get-ADClaimType -Filter *` | [2.1節](#ch40-claim-types)、[4.2節](#ch40-observe-claim-types) |
| 中央アクセス規則・ポリシー | 適用条件の SDDL（`CurrentAcl`／`ProposedAcl`）と `PolicyID`（`S-1-17-...`） | `Get-ADCentralAccessRule`、`Get-ADCentralAccessPolicy` | [2.3節](#ch40-fci-car-cap)、[4.3節](#ch40-observe-car-cap) |
| 認証ポリシー・サイロの状態 | 監査モードか強制モードか（`Enforce`）、TGT 有効期間、条件式 | `Get-ADAuthenticationPolicy`、`Get-ADAuthenticationPolicySilo` | [2.4節](#ch40-auth-policy-silos)、[4.4節](#ch40-observe-auth-silo) |
| ファイル・フォルダーの条件付き ACE | DACL の `XA`／`XD` 条件式と SACL の `RA`／`SP` | `(Get-Acl <path>).Sddl` | [3.1節](#ch40-conditional-ace-binary)、[4.5節](#ch40-observe-ntfs-cond-ace) |
| ログオン中のトークンのクレーム | クライアント端末が実際にクレームを受け取っているか | `whoami /claims` | [2.2節](#ch40-fast-compound-auth)、[4.6節](#ch40-observe-client-claims) |
| KDC・クライアントの FAST／クレーム設定 | GPO 由来のレジストリ値（`EnableCbacAndArmor` など） | `Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters'` | [2.2節](#ch40-fast-compound-auth)、[4.6節](#ch40-observe-client-claims) |
| サーバーの複合認証対応ビット | `msDS-SupportedEncryptionTypes` に `0x20000` が含まれるか | `Get-ADComputer <server> -Properties msDS-SupportedEncryptionTypes` | [3.2節](#ch40-server-bit-ntlm)、[4.7節](#ch40-diagnosis) |
| ステージング差分・サイロ監査ログ | CAP 提案ポリシーの差分（`4818`）、サイロ監査（`305`／`306`）・拒否（`105`／`106`／`101`） | Security ログ、AuthenticationPolicyFailures-DomainController ログ | [2.3節](#ch40-fci-car-cap)、[2.4節](#ch40-auth-policy-silos)、[4.7節](#ch40-diagnosis) |

<a id="ch40-details" name="ch40-details"></a>

## 3. 詳細：条件付き ACE のバイナリ式・信頼越えクレーム変換・前提条件

<a id="ch40-conditional-ace-binary" name="ch40-conditional-ace-binary"></a>

### 3.1 条件付き ACE の型・バイナリ条件式と DACL・CAP の二重評価

前提：[2.1 クレーム型定義とユーザー・デバイスクレームの伝達](#ch40-claim-types)、[2.3 ファイル分類・中央アクセス規則・中央アクセスポリシーとステージング](#ch40-fci-car-cap)、[第38章 3.5節](38-security-descriptors-acls.md#ch38-conditional-ace-cap)

Windows のセキュリティ記述子では、条件式を持つ ACE は「コールバック ACE（Callback ACE）」として定義されています[[7]](#ch40-ref-7)。通常の許可 ACE（`ACCESS_ALLOWED_ACE_TYPE`：`0x00`）や拒否 ACE（`ACCESS_DENIED_ACE_TYPE`：`0x01`）と異なり、トラスティの SID の直後にバイナリ形式の条件式（ApplicationData 領域）を格納します[[7]](#ch40-ref-7)。

`[MS-DTYP]` §2.4.4 で定義される主要な条件付き ACE および関連 SACL エントリの種別と SDDL 表記は次のとおりです[[7]](#ch40-ref-7)。

| ACE 型名（`[MS-DTYP]`） | 型コード | SDDL 略号 | 配置先と役割 |
| --- | --- | --- | --- |
| `ACCESS_ALLOWED_CALLBACK_ACE_TYPE` | `0x09` | `XA` | DACL／CAP。トラスティ一致かつ条件式が真のとき権利を許可する |
| `ACCESS_DENIED_CALLBACK_ACE_TYPE` | `0x0A` | `XD` | DACL／CAP。トラスティ一致かつ条件式が真のとき権利を拒否する |
| `ACCESS_ALLOWED_CALLBACK_OBJECT_ACE_TYPE` | `0x0B` | `ZA` | AD DS オブジェクト固有の条件付き許可（ObjectType のグローバル一意識別子（GUID）付き） |
| `ACCESS_DENIED_CALLBACK_OBJECT_ACE_TYPE` | `0x0C` | `ZD` | AD DS オブジェクト固有の条件付き拒否 |
| `SYSTEM_RESOURCE_ATTRIBUTE_ACE_TYPE` | `0x12` | `RA` | SACL。ファイルなどのリソース属性（名前・型・値）を保持する |
| `SYSTEM_SCOPED_POLICY_ID_ACE_TYPE` | `0x13` | `SP` | SACL。適用する中央アクセスポリシーの `PolicyID`（`S-1-17-...`）を保持する |

条件付き ACE の末尾に収まるバイナリ条件式は、先頭に 4バイトの署名 `artx`（`0x61 0x72 0x74 0x78`）を持ち、その後ろに逆ポーランド記法（後置記法）のトークン列として演算子と被演算子が並びます[[7]](#ch40-ref-7)。評価エンジンは三値論理（`True`、`False`、`Unknown`）で条件式を評価します。参照したクレームやリソース属性がトークンに存在しない場合、比較結果は `Unknown` となり、条件付き許可 ACE（`XA`）では「条件不成立（許可しない）」、条件付き拒否 ACE（`XD`）では「拒否 ACE を適用する」（安全側へ倒す）規則で処理されます[[7]](#ch40-ref-7)。たとえば `NOT` 演算子を `Unknown` へ適用しても結果は `Unknown` のままであり、属性欠落を理由に意図せず条件が真へ反転することはありません。

SDDL の条件式でよく使う主要な演算子と属性プレフィックスは次のとおりです[[7]](#ch40-ref-7)。

| 構文・演算子 | 役割と使用例 |
| --- | --- |
| `@User.<ID>` / `@Device.<ID>` / `@Resource.<ID>` | ユーザークレーム、デバイスクレーム、リソース属性（SACL の `RA`）の参照 |
| `==`、`!=`、`<`、`<=`、`>`、`>=` | 単一値または数値・文字列の比較（例：`@User.ad://ext/Department == "Finance"`） |
| `Contains`、`Not_Contains` | 左辺の複数値集合が右辺の要素をすべて含むかの判定 |
| `Any_of`、`Not_Any_of` | 左辺の集合に右辺のいずれか 1つ以上が含まれるかの判定 |
| `Member_of`、`Device_Member_of` | ユーザーまたはデバイスが指定 SID 群のすべてに属するかの判定（例：`Member_of {SID(BA)}`） |
| `Member_of_Any`、`Device_Member_of_Any` | ユーザーまたはデバイスが指定 SID 群のいずれかに属するかの判定 |
| `Exists`、`Not_Exists` | 指定クレームまたはリソース属性が存在するかの判定 |

中央アクセスポリシー（CAP）が割り当てられたファイルサーバーのリソースでは、アクセスチェックは 1回で終わりません。ローカル DACL と CAP が二段階で評価されます[[1]](#ch40-ref-1)[[7]](#ch40-ref-7)。この二重評価の関係を[図40-9](#figure-40-claims-compound-auth-dac-09)に示します。

<a id="figure-40-claims-compound-auth-dac-09" name="figure-40-claims-compound-auth-dac-09"></a>

![図40-9 条件付き ACE（XA・XD）とローカル DACL・CAP の二重評価](../images/40-claims-compound-auth-dac-09.png)

**図40-9**　条件付き ACE（XA・XD）とローカル DACL・CAP の二重評価

[図40-9](#figure-40-claims-compound-auth-dac-09)のとおり、ローカル DACL と中央アクセスポリシーは **AND 条件**で結合されます。ローカル DACL が許可を返し、さらに SACL の `SP` から引き当てた CAP 内で対象リソース条件に一致したすべての CAR の `CurrentAcl` が許可を返したときにだけ、操作が成立します。CAP 側で広く許可を出してもローカル DACL が拒否していればアクセスできず、逆にローカル DACL で `Full Control` を持っていても CAP の条件式を満たさなければアクセスは拒否されます[[1]](#ch40-ref-1)。この性質があるため、CAP 導入時はローカル DACL の例外（例：バックアップアカウントや管理者グループ）を CAR 側にも明示して締め出しを防ぎます。

共有フォルダーへ Server Message Block（SMB）経由でアクセスする場合は、さらに共有のアクセス許可も重なります（[第39章 2.5節](39-permissions.md#ch39-smb-ntfs-access)）。したがって、SMB 共有＋NTFS DACL＋CAP の環境では、3つの層すべてで許可が揃って初めて操作が成功します。

`icacls` は、通常の権利マスクと継承フラグを表示しますが、条件付き ACE（`XA`／`XD`）の条件式は表示しません。条件付き ACE の有無と条件式は、`(Get-Acl <path>).Sddl` か、エクスプローラーの詳細セキュリティ設定画面で確認してください。

実機で確かめる：[4.5 NTFS フォルダーの条件付き ACE を SDDL と icacls で比較する](#ch40-observe-ntfs-cond-ace)

<a id="ch40-server-bit-ntlm" name="ch40-server-bit-ntlm"></a>

### 3.2 リソースサーバーの複合認証対応と NTLM の制約

前提：[2.2 Kerberos Armoring（FAST）と複合認証](#ch40-fast-compound-auth)

クライアント端末と KDC の両方で FAST・クレーム・複合認証を有効にしていても、複合認証がチケットへ入る条件は、KDC の `Request compound authentication` ポリシー（`RequestCompoundId`）の設定で変わります。このポリシーを有効にしている場合、KDC は、接続先のアカウントが複合認証を明示的に構成しているときだけ、サービスチケットへ `PAC_DEVICE_INFO` とデバイスクレームを組み込みます[[15]](#ch40-ref-15)。無効または未構成（既定）のときは、クライアントが複合認証の要求を送れば、アカウントの構成にかかわらず、複合認証を含むサービスチケットを返します[[15]](#ch40-ref-15)。クライアントは、`Always send compound authentication first` を構成していなければ、リソースドメインが複合認証を要求している場合（リソースドメインの DC で `KDC support for claims, compound authentication and Kerberos armoring` と `Request compound authentication` を有効にしている場合）に、まず非複合の要求を送り、サービスが複合認証を求めたときに複合の要求を送ります[[16]](#ch40-ref-16)。Windows Server 2025 の既定では、`HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\KDC\Parameters` のキーは存在せず、KDC のポリシーは未構成です。

接続先のアカウントが複合認証に対応しているかどうかは、AD DS 上のコンピューターオブジェクト（またはサービスアカウント）が持つ `msDS-SupportedEncryptionTypes` 属性のビットフラグで表されます[[5]](#ch40-ref-5)。この属性の下位のビットは暗号化の種類（DES、RC4、AES など）を表します。上位の拡張ビットのうち、本章に関わるのは次の 3つです。このほか、`0x80000`（`Resource-SID-compression-disabled`）などが定義されています[[5]](#ch40-ref-5)。

| ビット値（16進） | フラグ名（`[MS-KILE]`） | 意味 |
| --- | --- | --- |
| `0x10000` | `FAST-supported` | 対象アカウント（通常は DC／KDC）が FAST に対応していることを示す |
| `0x20000` | `Compound-identity-supported` | 対象サーバーが複合認証（`PAC_DEVICE_INFO` を含むサービスチケット）を処理できることを示す |
| `0x40000` | `Claims-supported` | 対象サーバーがクレーム（`PAC_CLIENT_CLAIMS_INFO`）を処理できることを示す |

コンピューターアカウントの複合認証は、`Support compound authentication`（`ServerAcceptsCompound`）ポリシーで構成します。`Never` は複合認証を提供せず、`Automatic` は Dynamic Access Control 向けに構成されたアプリケーションが 1つ以上あるときに提供し、`Always` は常に提供します。ポリシーを無効にすると `Never`、未構成のときは `Automatic` が使われます[[16]](#ch40-ref-16)。クラスター共有（フェールオーバークラスターのクライアントアクセスポイント）で DAC を使い、KDC の `Request compound authentication` を有効にしている場合は、ノード本体だけでなくクラスターの仮想コンピューターオブジェクトにも `0x20000` が立っているかを確かめてください。

一方で、認証プロトコルとして **NTLM** が選ばれた場合（IP アドレス直接指定、[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）の未登録、古いクライアントやアプリケーションの NTLM 固定呼び出しなど）、デバイスクレームと複合認証は機能しません。NTLM のチャレンジ／レスポンス検証（[Netlogon](../GLOSSARY.md#term-netlogon) パススルー認証）には Kerberos の PAC に相当するクレーム格納領域が存在せず、接続元コンピューターの TGT を結合する仕組みもないためです。ユーザークレームは、ファイルサーバーが「クレームを持たないトークンのユーザークレームを取得する」設定（既定は `Automatic`）で代わりに取得する場合に、NTLM 接続でも評価されることがあります[[2]](#ch40-ref-2)。

KDC の `Request compound authentication` の設定、`0x20000` ビットの有無、Kerberos／NTLM 経路の違いによって、デバイスクレームが入るかどうかの分岐を[図40-10](#figure-40-claims-compound-auth-dac-10)に示します。

<a id="figure-40-claims-compound-auth-dac-10" name="figure-40-claims-compound-auth-dac-10"></a>

![図40-10 KDC のポリシー・0x20000・認証方式で変わるデバイス クレームの有無](../images/40-claims-compound-auth-dac-10.png)

**図40-10**　KDC のポリシー・0x20000・認証方式で変わるデバイス クレームの有無

[図40-10](#figure-40-claims-compound-auth-dac-10)のとおり、FAST を有効にした Kerberos 経路では、KDC が複合 PAC を発行し、`@User` と `@Device` を参照する条件付き ACE が成立します。ただし、KDC の `Request compound authentication` を有効にしている場合は、対象サーバーの `msDS-SupportedEncryptionTypes` に `0x20000` があることが条件になります。この場合にサーバー側のビットが欠けていると、トークンにデバイス ID とデバイスクレームが入らず、`@Device` を参照する条件式が偽または未知となって意図しないアクセス拒否が起きます。IP 指定などで NTLM へ後退した場合も、デバイスクレームと複合認証が使えないため、`@Device` を参照する条件では同じ結果になります。たとえば共有へ `\\srv01.ad.example.com\Finance` で開くと成功するのに `\\10.10.10.20\Finance` で開くと拒否される症状は、条件式が `@Device` を参照しているときの、この NTLM 後退によるデバイスクレーム欠落が典型的な原因です。

実機で確かめる：[4.7 クレーム・複合認証・CAP・認証サイロの障害切り分け](#ch40-diagnosis)

<a id="ch40-claim-transformation" name="ch40-claim-transformation"></a>

### 3.3 フォレスト信頼を越えるクレーム変換ポリシー

前提：[2.1 クレーム型定義とユーザー・デバイスクレームの伝達](#ch40-claim-types)

単一フォレスト内では、構成 NC が全ドメインへ複製されるため、すべての DC が同じ `CN=Claim Types` 定義を共有します。しかし、複数の AD フォレストをフォレスト信頼で接続した場合、相手側フォレストの管理者が任意のクレーム型や任意の値（例：`@User.ad://ext/Clearance == "TopSecret"`）を自由に発行して自フォレストへ送り込める状態では、信頼境界の安全性が保てません。

この問題は、`[MS-CTA]`（Claims Transformation Algorithm）に基づく**クレーム変換ポリシー（Claims Transformation Policy）**で防ぎます[[8]](#ch40-ref-8)。AD DS では `New-ADClaimTransformPolicy` で変換ポリシーを作り、`Set-ADClaimTransformLink` でフォレスト信頼へ関連付けます。`-TrustRole Trusted` は自フォレストから信頼相手へ出ていくクレーム（送出：Outgoing）、`-TrustRole Trusting` は信頼相手から入ってくるクレーム（受信：Incoming）に適用されます[[1]](#ch40-ref-1)[[17]](#ch40-ref-17)。

フォレスト信頼を越える際の変換順序を[図40-11](#figure-40-claims-compound-auth-dac-11)に示します。

<a id="figure-40-claims-compound-auth-dac-11" name="figure-40-claims-compound-auth-dac-11"></a>

![図40-11 フォレスト信頼を越えるクレーム変換ポリシーの適用順序](../images/40-claims-compound-auth-dac-11.png)

**図40-11**　フォレスト信頼を越えるクレーム変換ポリシーの適用順序

[図40-11](#figure-40-claims-compound-auth-dac-11)のとおり、クレームは信頼境界を通過する際に 2回検査されます。

1. **アカウント側フォレストの送出変換（Outgoing）**：自フォレストの KDC が紹介 TGT を発行する時点で、外部フォレストへ送信してよいクレーム型と値だけを許可し、不要な内部属性を取り除くか外部向けの値へ変換します（番号1）。
2. **リソース側フォレストの受信変換（Incoming）**：紹介 TGT を受け取ったリソース側フォレストの KDC が、信頼先から届いたクレームを検査します（番号2・3）。受信変換ルールで明示的に許可・マッピングされていないクレームは既定で破棄されるため、相手フォレストが勝手に付与した未許可クレームでリソース側の条件付き ACE を突破するなりすましを防ぎます[[8]](#ch40-ref-8)。

変換ルール言語では、特定のクレーム型と値をそのまま通すフィルター（Allow）、特定値を除外するフィルター（Deny）、別のクレーム型や別値へ付け替える変換（Transform）を記述できます[[8]](#ch40-ref-8)。さらに、相手フォレストの属性体系が自フォレストと異なる場合でも、たとえば相手フォレストの `DeptCode == "FIN"` を自フォレストの `DepartmentClaim == "Finance"` へ変換して受け入れられます。複数フォレストにまたがって DAC や認証条件を使う設計では、信頼の双方で送出・受信ルールを合意し、相手側フォレストの属性運用変更で意図しない値が流入しないよう許可リスト形式で絞ってください。

<a id="ch40-version-matrix" name="ch40-version-matrix"></a>

### 3.4 OS バージョン比較と前提条件

前提：[2.2 Kerberos Armoring（FAST）と複合認証](#ch40-fast-compound-auth)、[2.4 認証ポリシーと認証ポリシーサイロ](#ch40-auth-policy-silos)

クレーム、FAST、複合認証、DAC の基本仕様は Windows Server 2012 で導入され、認証ポリシーと認証ポリシーサイロは Windows Server 2012 R2 で追加されました。現行サポート対象の Windows Server 2016〜2025 における対応状況と前提条件は次のとおりです[[1]](#ch40-ref-1)[[3]](#ch40-ref-3)[[4]](#ch40-ref-4)。

| 項目 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 |
| --- | --- | --- | --- | --- |
| クレーム・FAST・複合認証・DAC（CAR／CAP） | 対応（KDC・クライアント GPO が必要。KDC の `Always provide claims` と `Fail unarmored authentication requests` は DFL 2012 以上） | 対応（同左） | 対応（同左） | 対応（同左） |
| 認証ポリシー・認証ポリシーサイロ | 対応（DFL 2012 R2 以上。端末とクレームの条件には KDC とクライアントのクレーム／FAST サポートが必要） | 対応（同左） | 対応（同左） | 対応（同左） |
| 条件付き ACE（`XA`／`XD`）とステージング（`4818`） | 対応（NTFS・FSRM・高度な監査ポリシーが必要） | 対応（同左） | 対応（同左） | 対応（同左） |
| クレーム変換ポリシー（フォレスト信頼 `[MS-CTA]`） | 対応（両フォレストの信頼オブジェクトへ設定） | 対応（同左） | 対応（同左） | 対応（同左） |
| 認証ポリシーでの TGT 有効期間短縮・NTLM 制御 | 対応（組み込み RID 500 は強制対象外） | 対応（同左） | 対応（同左） | 対応（同左） |

OS のバージョンが Windows Server 2025 であっても、ドメイン機能レベル（DFL）が 2012 R2 未満のまま残っているドメインでは認証ポリシーとサイロを利用できません。また、すべての DC が Windows Server 2012 以降であっても、ドメインコントローラー向け GPO で KDC のクレーム／FAST サポートが未構成のままだとクレームは発行されません。導入前に、対象ドメインの DFL、全 DC の OS バージョン、GPO の適用範囲、および対象ファイルサーバーの `0x20000` ビット（KDC の `Request compound authentication` を有効にする場合）を一括して点検してください。

<a id="ch40-settings-limits" name="ch40-settings-limits"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.1 クレーム型定義とユーザー・デバイスクレームの伝達](#ch40-claim-types)、[2.2 Kerberos Armoring（FAST）と複合認証](#ch40-fast-compound-auth)、[2.3 ファイル分類・中央アクセス規則・中央アクセスポリシーとステージング](#ch40-fci-car-cap)、[2.4 認証ポリシーと認証ポリシーサイロ](#ch40-auth-policy-silos)

主要な設定値、既定値、プロトコル識別子、イベント番号を次の表にまとめます。

| 設定・識別子 | 既定値・仕様値 | 役割と注意点 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| クレーム型の格納先 | `CN=Claim Types,CN=Claims Configuration,CN=Services,CN=Configuration,<RootDN>` | フォレスト全体へ複製される。`Enabled: True` の型だけ KDC が発行する | [2.1節](#ch40-claim-types) | [4.2節](#ch40-observe-claim-types) |
| 組み込みサイロクレーム ID | `ad://ext/AuthenticationSilo` | `SourceAttribute` は空。サイロ所属アカウントへ KDC が動的付与する | [2.1節](#ch40-claim-types)、[2.4節](#ch40-auth-policy-silos) | [4.2節](#ch40-observe-claim-types) |
| PAC のクレーム・デバイスバッファ型 | `0x0D`（Client Claims）、`0x0E`（Device Info）、`0x0F`（Device Claims） | Kerberos PAC 内でユーザー・デバイスクレームとデバイス SID を格納する[[6]](#ch40-ref-6) | [2.1節](#ch40-claim-types)、[2.2節](#ch40-fast-compound-auth) | — |
| クライアントのクレーム・FAST レジストリ | `HKLM\...\Policies\System\Kerberos\Parameters\EnableCbacAndArmor`（既定は未作成） | GPO 有効化で `1` が設定される。未設定時は `whoami /claims` が無効を返す | [2.2節](#ch40-fast-compound-auth) | [4.6節](#ch40-observe-client-claims) |
| サーバーの複合認証対応ビット | `msDS-SupportedEncryptionTypes` の `0x20000`（`Compound-identity-supported`） | KDC の `Request compound authentication` を有効にした環境では、未設定のサーバー向けチケットに KDC が `PAC_DEVICE_INFO` を入れない。未構成（既定）では、クライアントが複合認証を要求すればアカウントの構成にかかわらず入る（クレーム対応は `0x40000` `Claims-supported`）[[5]](#ch40-ref-5)[[15]](#ch40-ref-15) | [3.2節](#ch40-server-bit-ntlm) | [4.7節](#ch40-diagnosis) |
| 条件付き ACE の型コード・SDDL | `0x09`（`XA`）、`0x0A`（`XD`）、`0x0B`（`ZA`）、`0x12`（`RA`）、`0x13`（`SP`） | `icacls` は条件式を表示しない。`Get-Acl` の SDDL で確認する[[7]](#ch40-ref-7) | [3.1節](#ch40-conditional-ace-binary) | [4.5節](#ch40-observe-ntfs-cond-ace) |
| CAP の識別子（`PolicyID`） | `S-1-17-<サブオーソリティ>` | CAP 作成時に自動採番され、対象フォルダーの SACL（`SP`）へ記録される | [2.3節](#ch40-fci-car-cap) | [4.3節](#ch40-observe-car-cap) |
| CAP ステージング差分イベント | Security イベント `4818` | `CurrentAcl` と `ProposedAcl` の評価結果が異なる場合だけ記録される[[9]](#ch40-ref-9) | [2.3節](#ch40-fci-car-cap) | [4.7節](#ch40-diagnosis) |
| 認証ポリシー・サイロの `Enforce` | 既定は `$false`（監査モード） | 監査と強制のイベント番号は 2.4 節を参照[[4]](#ch40-ref-4) | [2.4節](#ch40-auth-policy-silos) | [4.4節](#ch40-observe-auth-silo) |
| 認証ポリシーの例外アカウント | 組み込み `Administrator`（RID 500） | 強制対象外。別途ログオン拒否 GPO を重ねる[[10]](#ch40-ref-10) | [2.4節](#ch40-auth-policy-silos) | — |
| `Protected Users` との優先関係 | 条件（ドメインの機能レベルが Windows Server 2012 R2 以上、サインイン先が Windows 8.1／Windows Server 2012 R2 以降）を満たす場合、NTLM／DES／RC4／委任のブロックは認証ポリシーの設定にかかわらず優先 | `Protected Users` のメンバーの TGT 有効期間は、認証ポリシーで指定がなければ 4時間（更新不可）、強制モードで指定があればその値（更新不可）。端末制限（`UserAllowedToAuthenticateFrom`）は認証ポリシー側で併用する[[10]](#ch40-ref-10)[[14]](#ch40-ref-14) | [2.4節](#ch40-auth-policy-silos) | — |

<a id="ch40-hands-on" name="ch40-hands-on"></a>

## 4. 実機で確かめる：クレーム定義・中央アクセスポリシー・認証サイロ・条件付き ACE

<a id="ch40-ho-tools" name="ch40-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

第4部では、ドメイン `ad.example.com` のドメインコントローラー、メンバーサーバー、クライアント端末を使い、クレーム型・CAR・CAP・認証ポリシー／サイロ・NTFS 条件付き ACE・`whoami /claims` の動作を確かめます。各マシンの役割と確認対象を[図40-12](#figure-40-claims-compound-auth-dac-12)に示します。

<a id="figure-40-claims-compound-auth-dac-12" name="figure-40-claims-compound-auth-dac-12"></a>

![図40-12 第4部の実機確認環境の構成](../images/40-claims-compound-auth-dac-12.png)

**図40-12**　第4部の実機確認環境の構成

[図40-12](#figure-40-claims-compound-auth-dac-12)のとおり、ドメインコントローラーでは Active Directory PowerShell モジュールを使って構成 NC のオブジェクトを作成・確認します。メンバーサーバーではローカル NTFS フォルダーへ条件付き ACE を適用して SDDL と `icacls` の見え方を比べます。クライアント端末では一般ユーザーまたは管理者のセッションで `whoami /claims` と Kerberos ポリシーレジストリを読み取ります。コマンド例で使う表記と役割の対応は次のとおりです。

| コマンド例の表記 | 役割 | 必要な権限・ツール |
| --- | --- | --- |
| `dc01`（`ad.example.com`） | ドメインコントローラー（AD DS・KDC） | Enterprise Admins（構成 NC へのクレーム型・CAP・認証ポリシー作成）、Active Directory PowerShell モジュール |
| `srv01` | メンバーサーバー（ファイルサーバー役） | ローカル Administrators（テストフォルダーの ACL 変更）、PowerShell、`icacls` |
| `client01` | ドメイン参加クライアント端末 | ドメインユーザー（`whoami /claims` およびレジストリ読み取り） |
| `dc02` | 2台目のドメインコントローラー（[4.6節](#ch40-observe-client-claims)で、認証ポリシー `AP-Tier0-120` の許可端末として使う） | ドメインユーザー（テストユーザーのサインイン） |

構成 NC（`CN=Claims Configuration` および `CN=AuthN Policy Configuration`）への書き込みはフォレスト全体へ複製されます。各節で作成する試験用オブジェクトと戻し方は次のとおりです。

| 試験用オブジェクト・設定 | 作成する節 | 使う節 | 片付け・戻し方 |
| --- | --- | --- | --- |
| クレーム型 `DepartmentClaim` | [4.2節](#ch40-observe-claim-types) | [4.2節](#ch40-observe-claim-types)、[4.3節](#ch40-observe-car-cap) | `Remove-ADClaimType <ID> -Confirm:$false`（[4.3節](#ch40-observe-car-cap)の末尾で一括削除） |
| CAR `FinanceDocsRule`・CAP `FinanceDocsPolicy` | [4.3節](#ch40-observe-car-cap) | [4.3節](#ch40-observe-car-cap) | `Remove-ADCentralAccessPolicy` → `Remove-ADCentralAccessRule` の順に削除（同じ節の末尾で実施） |
| 認証ポリシー `SiloVerifyPolicy`・サイロ `SiloVerify` | [4.4節](#ch40-observe-auth-silo) | [4.4節](#ch40-observe-auth-silo) | 監査モード（`-Enforce:$false`）で作成し、`Remove-ADAuthenticationPolicySilo` → `Remove-ADAuthenticationPolicy` の順に削除（同じ節の末尾で実施） |
| 一時フォルダー `C:\Windows\Temp\DacVerify` | [4.5節](#ch40-observe-ntfs-cond-ace) | [4.5節](#ch40-observe-ntfs-cond-ace) | 事前に同名のフォルダーへ必要なファイルが存在しないことを確認してから実行し、同じ節の末尾で `Remove-Item C:\Windows\Temp\DacVerify -Recurse -Force` で削除 |
| クレーム型 `Department`・共有 `dac-fin`・認証ポリシー `AP-Tier0-120` | [4.6節](#ch40-observe-client-claims) | [4.6節](#ch40-observe-client-claims) | DC 上で実行し、確認後に `AP-Tier0-120`、共有、フォルダー、検証ユーザーを削除して元に戻す |

<a id="ch40-observe-claim-types" name="ch40-observe-claim-types"></a>

### 4.2 クレーム型の作成と組み込みサイロクレームを確認する

> [!WARNING]
> 構成 NC にテスト用クレーム型 `DepartmentClaim` を作成します（Enterprise Admins 権限が必要です）。[4.3節](#ch40-observe-car-cap)の末尾で `Remove-ADClaimType` を実行して削除してください。

[2.1節](#ch40-claim-types)で説明した構成 NC のクレーム型定義と、組み込みの `AuthenticationSilo` クレームをドメインコントローラー上で確かめます。まず `User` クラスの `department` 属性を参照元とする `DepartmentClaim` を作成し、`Get-ADClaimType` で全クレーム型を一覧表示します。ここで作成した `DepartmentClaim` は、続く[4.3節](#ch40-observe-car-cap)の中央アクセス規則でも参照するため、この節では削除せずに残します。

```powershell
# ドメイン コントローラー（dc01）で実行（Enterprise Admins 権限）
if (!(Get-ADClaimType -Filter "DisplayName -eq 'DepartmentClaim'" -ErrorAction SilentlyContinue)) {
    New-ADClaimType -DisplayName 'DepartmentClaim' -SourceAttribute department -AppliesToClasses User -Enabled $true | Out-Null
}
Get-ADClaimType -Filter * | Format-List DisplayName, ID, SourceAttribute, Enabled, CompatibleResourceTypes
```

実行結果を[画面40-1](#ch40-screen-verify-39-01)に示します。

<a id="ch40-screen-verify-39-01" name="ch40-screen-verify-39-01"></a>

![画面40-1 クレーム型の作成と組み込み AuthenticationSilo クレームの一覧](../images/captures/VERIFY-40-01.png)

**画面40-1**　クレーム型の作成と組み込み AuthenticationSilo クレームの一覧

[画面40-1](#ch40-screen-verify-39-01)に表示される 2つのクレーム型定義（組み込みの `AuthenticationSilo` と作成した `DepartmentClaim`）を順に読みます。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| 組み込みクレームの `DisplayName`／`ID` | `AuthenticationSilo`／`ad://ext/AuthenticationSilo` | 認証ポリシーサイロ用の組み込みクレーム型。`SourceAttribute` は空で、KDC がサイロ割り当てから動的生成する |
| 作成したクレームの `DisplayName`／`ID` | `DepartmentClaim`／`ad://ext/DepartmentClaim:88df4ea6dc3c4677` | フォレスト内で衝突しないよう、ID 末尾に 16桁の 16進ランダム文字列が自動付与される |
| `SourceAttribute` | `CN=Department,CN=Schema,CN=Configuration,...` | AD スキーマの `department` 属性定義を指す。KDC はこの属性の実値をユーザーから読み取る |
| `Enabled` | `True` | 有効化済みであり、KDC のクレーム発行が有効なドメインで PAC へ組み込まれる対象になる |
| `CompatibleResourceTypes` | `{MS-DS-MultivaluedText MS-DS-Text}` | 条件式で比較できるリソースプロパティのデータ型（単一・複数値テキスト）を示す |

有効化した `Department` クレーム型が KDC から実際に発行され、共有フォルダー上の条件付き ACE でユーザーごとに許可・拒否が分かれる動作は、[画面40-6](#ch40-screen-verify-40-06)で確認します。

<a id="ch40-observe-car-cap" name="ch40-observe-car-cap"></a>

### 4.3 中央アクセス規則と中央アクセスポリシーの定義を確認する

> [!WARNING]
> 構成 NC にテスト用の中央アクセス規則と中央アクセスポリシーを作成します（Enterprise Admins 権限が必要です）。末尾の `Remove-ADCentralAccessPolicy`、`Remove-ADCentralAccessRule`、`Remove-ADClaimType` で削除してください。

[2.3節](#ch40-fci-car-cap)で説明した中央アクセス規則（CAR）と中央アクセスポリシー（CAP）の階層をドメインコントローラー上で確認します。[4.2節](#ch40-observe-claim-types)で作成した `DepartmentClaim` の ID を取得し、`XA` 条件付き ACE を含む `CurrentAcl` で CAR `FinanceDocsRule` を作成し、CAP `FinanceDocsPolicy` へ紐付けます。確認の末尾で CAP、CAR、`DepartmentClaim` を依存関係の逆順に削除して元に戻します。

```powershell
# ドメイン コントローラー（dc01）で実行（4.2節の DepartmentClaim を参照）
$cid = (Get-ADClaimType -Filter "DisplayName -eq 'DepartmentClaim'").ID
New-ADCentralAccessRule -Name 'FinanceDocsRule' `
    -CurrentAcl "O:SYG:SYD:AR(A;;FA;;;BA)(XA;;FR;;;AU;(@User.$cid == `"Finance`"))" | Out-Null
New-ADCentralAccessPolicy -Name 'FinanceDocsPolicy' | Out-Null
Add-ADCentralAccessPolicyMember -Identity 'FinanceDocsPolicy' -Members 'FinanceDocsRule'

Get-ADCentralAccessRule 'FinanceDocsRule' | Format-List Name, CurrentAcl
Get-ADCentralAccessPolicy 'FinanceDocsPolicy' | Format-List Name, PolicyID, Members

# 後片付け（CAP -> CAR -> クレーム型の順に削除）
Remove-ADCentralAccessPolicy 'FinanceDocsPolicy' -Confirm:$false
Remove-ADCentralAccessRule 'FinanceDocsRule' -Confirm:$false
Remove-ADClaimType $cid -Confirm:$false
```

実行結果を[画面40-2](#ch40-screen-verify-39-02)に示します。

<a id="ch40-screen-verify-39-02" name="ch40-screen-verify-39-02"></a>

![画面40-2 中央アクセス規則の条件付き SDDL と中央アクセス ポリシーの PolicyID](../images/captures/VERIFY-40-02.png)

**画面40-2**　中央アクセス規則の条件付き SDDL と中央アクセス ポリシーの PolicyID

[画面40-2](#ch40-screen-verify-39-02)の `FinanceDocsRule` と `FinanceDocsPolicy` の出力から、CAR と CAP の結び付きを確認できます。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `FinanceDocsRule` の `CurrentAcl` | `O:SYG:SYD:AR(A;;FA;;;BA)(XA;;FR;;;AU;(@User.ad://ext/DepartmentClaim:... == "Finance"))` | 組み込み Administrators（`BA`）へフルコントロール（`FA`）を無条件許可しつつ、Authenticated Users（`AU`）には `DepartmentClaim == "Finance"` が真のときだけ読み取り（`FR`）を条件付き許可（`XA`）する |
| `FinanceDocsPolicy` の `PolicyID` | `S-1-17-3727281393-1090526412-3457930630-622366619` | `S-1-17-` プレフィックスで自動生成される CAP 固有の SID。ファイルサーバーのフォルダーへ適用すると SACL の `SP` エントリにこの ID が書かれる |
| `Members` | `CN=FinanceDocsRule,CN=Central Access Rules,CN=Claims Configuration,...` | CAP が構成 NC 内の CAR をメンバーとして束ねている構造を示す |

<a id="ch40-observe-auth-silo" name="ch40-observe-auth-silo"></a>

### 4.4 認証ポリシーと認証ポリシーサイロを監査モードで確認する

> [!WARNING]
> 構成 NC にテスト用の認証ポリシーと認証ポリシーサイロを作成します（Enterprise Admins 権限が必要です）。監査モード（`-Enforce:$false`）で試し、末尾の `Remove-ADAuthenticationPolicySilo` と `Remove-ADAuthenticationPolicy` で削除してください。

[2.4節](#ch40-auth-policy-silos)で説明した認証ポリシーと認証ポリシーサイロを、実運用への影響を出さない監査モード（`-Enforce:$false`）で作成して属性を確認します。ここでは TGT 有効期間を 120分へ短縮したポリシー `SiloVerifyPolicy` を作成し、サイロ `SiloVerify` のユーザー認証ポリシーとして割り当てた後、両オブジェクトを削除して戻します。

```powershell
# ドメイン コントローラー（dc01）で実行（Enterprise Admins 権限）
New-ADAuthenticationPolicy -Name 'SiloVerifyPolicy' -UserTGTLifetimeMins 120 -Enforce:$false
New-ADAuthenticationPolicySilo -Name 'SiloVerify' -UserAuthenticationPolicy 'SiloVerifyPolicy' -Enforce:$false

Get-ADAuthenticationPolicy 'SiloVerifyPolicy' | Format-List Name, Enforce, UserTGTLifetimeMins, RollingNTLMSecret
Get-ADAuthenticationPolicySilo 'SiloVerify' | Format-List Name, Enforce, UserAuthenticationPolicy

# 後片付け（サイロ -> ポリシーの順に削除）
Remove-ADAuthenticationPolicySilo 'SiloVerify' -Confirm:$false
Remove-ADAuthenticationPolicy 'SiloVerifyPolicy' -Confirm:$false
```

実行結果を[画面40-3](#ch40-screen-verify-39-03)に示します。

<a id="ch40-screen-verify-39-03" name="ch40-screen-verify-39-03"></a>

![画面40-3 監査モードの認証ポリシーと認証ポリシー サイロの属性確認](../images/captures/VERIFY-40-03.png)

**画面40-3**　監査モードの認証ポリシーと認証ポリシー サイロの属性確認

[画面40-3](#ch40-screen-verify-39-03)のポリシー（`SiloVerifyPolicy`）とサイロ（`SiloVerify`）の出力、および末尾の警告は次のとおりです。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `SiloVerifyPolicy` の `Enforce` | `False` | 監査モード。端末などの条件を設定した場合は、条件不一致でもチケットを発行し、イベント `305`／`306` に記録する（このポリシーは TGT 有効期間だけを指定しており、条件は未設定） |
| `UserTGTLifetimeMins` | `120` | ドメイン既定の 600分（10時間）ではなく、120分（2時間）へ短縮する設定 |
| `RollingNTLMSecret` | `0` | Windows 10 バージョン 1703 以降は非推奨で、Active Directory では構成しないとされている項目。値の型は `Disabled`／`Optional`／`Required`[[18]](#ch40-ref-18) |
| `SiloVerify` の `Enforce` と `UserAuthenticationPolicy` | `False`、`CN=SiloVerifyPolicy,CN=AuthN Policies,...` | サイロ自体も監査モードで作成され、構成 NC の `CN=AuthN Policy Configuration` 配下でポリシーとリンクしている |
| 削除時の `WARNING` | `SiloVerifyPolicy is linked to other objects in AD via attribute(s): msDS-AssignedAuthNPolicyBL, msDS-UserAuthNPolicyBL, msDS-ComputerAuthNPolicyBL, msDS-ServiceAuthNPolicyBL.` | 削除順序は、サイロを先、ポリシーを後にします。`Remove-ADAuthenticationPolicy` の確認メッセージはポリシーを参照しうる4つのバックリンク属性名を並べ、参照元のサイロを先に削除した後でも表示されます |

端末の条件を持つ認証ポリシー（[4.6節](#ch40-observe-client-claims)の `AP-Tier0-120`）を強制モード（`-Enforce:$true`）へ切り替えると、TGT の有効期間が 120分へ短縮され、許可対象外の端末からの要求ではイベント `305` に代わって拒否イベント `105` が記録されます（[画面40-6](#ch40-screen-verify-40-06)）。

<a id="ch40-observe-ntfs-cond-ace" name="ch40-observe-ntfs-cond-ace"></a>

### 4.5 NTFS フォルダーの条件付き ACE を SDDL と icacls で比較する

> [!WARNING]
> メンバーサーバーに一時フォルダー `C:\Windows\Temp\DacVerify` を作成して ACL を書き換えます（ローカル Administrators 権限が必要です）。既存データがないことを確認のうえ実行し、末尾の `Remove-Item` で削除してください。

[3.1節](#ch40-conditional-ace-binary)で説明したとおり、NTFS のフォルダーへ条件付き許可 ACE（`XA`）を設定した場合、`Get-Acl` の SDDL 出力と `icacls` の出力では見える情報が異なります。メンバーサーバー上の一時フォルダー `C:\Windows\Temp\DacVerify` へ `Authenticated Users` に対する条件付き読み取り許可 `(XA;OICI;0x1200a9;;;AU;(Member_of {SID(BA)}))` を設定し、両コマンドの出力を比較したうえでフォルダーを削除します。実行前に、対象パス `C:\Windows\Temp\DacVerify` に既存の必要なファイルが含まれていないことを必ず確認してください（既存フォルダーがある場合は上書き削除されます）。

```powershell
# メンバー サーバー（srv01）で実行（ローカル Administrators 権限）
$d = 'C:\Windows\Temp\DacVerify'
if (Test-Path $d) { Remove-Item $d -Recurse -Force }
New-Item -ItemType Directory -Path $d -Force | Out-Null

$acl = Get-Acl $d
$sddl = 'O:BAG:SYD:PAI(A;OICI;FA;;;BA)(A;OICI;FA;;;SY)(XA;OICI;0x1200a9;;;AU;(Member_of {SID(BA)}))'
$acl.SetSecurityDescriptorSddlForm($sddl)
Set-Acl -Path $d -AclObject $acl

(Get-Acl $d).Sddl
icacls $d

# 後片付け
Remove-Item $d -Recurse -Force
```

実行結果を[画面40-4](#ch40-screen-verify-39-04)に示します。

<a id="ch40-screen-verify-39-04" name="ch40-screen-verify-39-04"></a>

![画面40-4 NTFS 条件付き ACE の SDDL 出力と icacls 出力の比較](../images/captures/VERIFY-40-04.png)

**画面40-4**　NTFS 条件付き ACE の SDDL 出力と icacls 出力の比較

[画面40-4](#ch40-screen-verify-39-04)の `(Get-Acl $d).Sddl` と `icacls $d` の出力を比べると、条件式が表示されるのは `Get-Acl` の SDDL だけです。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `(Get-Acl $d).Sddl` の該当 ACE | `(XA;OICI;0x1200a9;;;AU;(Member_of {SID(BA)}))` | `XA`（条件付き許可）、継承フラグ `OICI`、読み取り・実行マスク `0x1200a9`、対象 `AU`、条件式 `(Member_of {SID(BA)})` が完全に表示される |
| `icacls $d` の該当行 | `NT AUTHORITY\Authenticated Users:(OI)(CI)(Rc,S,RD,REA,X,RA)` | 権利マスクと継承フラグだけは表示されるが、`XA` であることや条件式 `(Member_of {SID(BA)})` は表示されない |

この違いを知らずに `icacls` だけでフォルダーの権限を調査すると、「Authenticated Users に読み取りが許可されているのになぜか一般ユーザーが拒否される」という見落としが起きます。DAC や条件付き ACE を使うサーバーでは、必ず `(Get-Acl <path>).Sddl` を確認してください。`XA` 条件式で `@USER.<ClaimID> == "Finance"` を指定した共有フォルダーに対し、Kerberos チケットを持つ 2ユーザーの間で実際に許可と `Access is denied` が分かれる挙動は、[画面40-6](#ch40-screen-verify-40-06)で確認します。

<a id="ch40-observe-client-claims" name="ch40-observe-client-claims"></a>

### 4.6 クライアント端末のクレーム状態と KDC・クライアント設定の ON／OFF 差を確認する

[2.2節](#ch40-fast-compound-auth)で説明したとおり、Windows の既定状態では KDC 側もクライアント側もクレーム・複合認証・FAST のサポートが未構成です。クライアント端末で `whoami /claims` と Kerberos クライアントポリシーのレジストリを確認します。

```powershell
# クライアント端末（client01）で実行
whoami /claims
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Kerberos\Parameters' -ErrorAction SilentlyContinue
```

既定状態（ポリシー未構成）での実行結果を[画面40-5](#ch40-screen-verify-39-05)に示します。

<a id="ch40-screen-verify-39-05" name="ch40-screen-verify-39-05"></a>

![画面40-5 クライアント端末の既定状態での whoami /claims とレジストリ確認](../images/captures/VERIFY-40-05.png)

**画面40-5**　クライアント端末の既定状態での whoami /claims とレジストリ確認

[画面40-5](#ch40-screen-verify-39-05)の `whoami /claims` の出力と直後の `Get-ItemProperty` の空出力から、既定状態の挙動を読み取れます。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `whoami /claims` の状態表示 | `User claims unknown.` | 現在のアクセストークンにユーザークレームが存在しない |
| 補足メッセージ | `Kerberos support for Dynamic Access Control on this device has been disabled.` | クライアント端末側で Kerberos のクレーム／FAST サポートが無効（既定）であることを明示している |
| `Get-ItemProperty` の出力 | （出力なし） | `Policies\System\Kerberos\Parameters` キー自体が存在せず、`EnableCbacAndArmor` が未構成であることを示す |

GPO による KDC・クライアント設定の ON／OFF と、認証ポリシー・サイロの監査／強制による動作の違いは次のとおりです[[3]](#ch40-ref-3)[[4]](#ch40-ref-4)。

| 切り替え対象 | 状態 A（既定／監査） | 状態 B（有効／強制） | 観測される差 |
| --- | --- | --- | --- |
| KDC のクレーム／FAST サポート GPO | 未構成（`Not Supported`） | `Supported` または `Always provide claims` | 状態 A では KDC が PAC にクレームを入れない。状態 B では有効な `Claim Types` の値が PAC へ格納される |
| クライアントのクレーム／FAST サポート GPO | 未構成（`EnableCbacAndArmor` なし） | 有効（`EnableCbacAndArmor = 1`） | 状態 A では[画面40-5](#ch40-screen-verify-39-05)のとおり `User claims unknown.` になる。状態 B で再サインインすると `whoami /claims` にクレーム名と値が列挙される |
| 認証ポリシー・サイロの `Enforce` | `Enforce: False`（監査モード） | `Enforce: True`（強制モード） | 状態 A では条件不一致でもチケットを発行しイベント `305`／`306` を記録する。状態 B では発行を拒否し `105`／`106`（NTLM は `101`）を記録する |
| 中央アクセス規則のステージング | `ProposedAcl` 設定中（`CurrentAcl` が現行） | `ProposedAcl` を `CurrentAcl` へ昇格 | 昇格前は `CurrentAcl` で実アクセスを保ちつつ差分だけイベント `4818` に記録する。昇格後は新条件で実際に拒否・許可が変わる |

続いて、KDC およびクライアントのクレーム／FAST サポートを有効にした状態で、2つの一連の動作を確かめます。1つ目は `Department` クレーム型（`ad://ext/Department:88df50261c0c777b`）と共有フォルダー `\\dc01.ad.example.com\dac-fin` の条件付き ACE によるユーザー別の許可・拒否です（[2.1節](#ch40-claim-types)、[3.1節](#ch40-conditional-ace-binary)）。2つ目は認証ポリシー `AP-Tier0-120`（`UserTGTLifetimeMins = 120`、許可端末グループ `G-AuthPol-Hosts` は `dc02$` のみ）における監査モード（`-Enforce:$false`）と強制モード（`-Enforce:$true`）の TGT 有効期間およびイベント `305`／`105` の差です（[2.4節](#ch40-auth-policy-silos)）。

> [!WARNING]
> 認証ポリシーを強制モード（`-Enforce:$true`）へ切り替えると、許可端末以外からの TGT 要求が即座に拒否されます。本番ドメインや管理者アカウントへは適用せず、検証用の専用テストアカウント（`u-authpol`）で実行し、確認後に `Remove-ADAuthenticationPolicy`・共有削除・テストユーザー削除で元に戻してください。

認証ポリシーの失敗ログ `Microsoft-Windows-Authentication/AuthenticationPolicyFailures-DomainController` は既定で無効です。イベント `305`／`105` を確認する DC で、変更前の状態を控えてから有効にし、確認後に変更前の値へ戻します[[10]](#ch40-ref-10)[[19]](#ch40-ref-19)。

```powershell
# イベント 305／105 を確認する DC で実行（管理者）
$log = 'Microsoft-Windows-Authentication/AuthenticationPolicyFailures-DomainController'
$before = (Get-WinEvent -ListLog $log).IsEnabled   # 変更前の値を控える
wevtutil sl $log /e:true                           # ログを有効にする

# （続くコードで 305／105 を確認する）
```

```powershell
# 1. [dc01] Department クレーム型・検証ユーザー・共有フォルダーの条件付き ACE を確認する
Get-ADClaimType -Filter * | Select-Object DisplayName, ID, Enabled
Get-ADUser -Filter 'SamAccountName -like "u-*"' -Properties department | Select-Object SamAccountName, department
(Get-Acl C:\Temp\dac-fin).Sddl

# 2. [dc02] u-fin01（Finance）と u-sales01（Sales）でクレームと SMB アクセスを比較する
whoami /claims
dir \\dc01.ad.example.com\dac-fin
klist | findstr cifs

# 3. [dc01 / dc02] 認証ポリシー AP-Tier0-120 の監査モードと強制モードを比較する
# 監査モード（-Enforce:$false）で dc01（非許可）・dc02（許可）から AD\u-authpol でログオン後、
# klist の TGT StartTime / EndTime と次のイベント ログを確認する
Get-WinEvent -LogName AuthenticationPolicyFailures-DomainController -MaxEvents 1

# 強制モード（-Enforce:$true）へ切り替え、同じ 2 台からログオンして結果とイベントを比較する
Set-ADAuthenticationPolicy AP-Tier0-120 -Enforce:$true
Get-ADAuthenticationPolicy AP-Tier0-120 -Server dc02 | Select-Object Name, Enforce, UserTGTLifetimeMins
```

実行結果を[画面40-6](#ch40-screen-verify-40-06)に示します。

<a id="ch40-screen-verify-40-06" name="ch40-screen-verify-40-06"></a>

![画面40-6 クレーム条件付き ACE と認証ポリシー監査・強制モードの実機検証](../images/captures/VERIFY-40-06.png)

**画面40-6**　クレーム条件付き ACE と認証ポリシー監査・強制モードの実機検証

[画面40-6](#ch40-screen-verify-40-06)では、`Department` クレームと共有フォルダーの条件付き ACE 評価、および認証ポリシー `AP-Tier0-120` の監査モードと強制モードの比較結果を確認できます。

| 検証項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| クレーム型と対象ユーザー | `Department`（`ad://ext/Department:88df50261c0c777b`、`Enabled: True`）、`u-fin01`（`Finance`）、`u-sales01`（`Sales`） | `department` 属性を KDC がユーザークレームとして発行できる状態になっている |
| 共有フォルダー `C:\Temp\dac-fin` の DACL | `D:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(XA;OICI;0x1200a9;;;AU;(@USER.ad://ext/Department:88df50261c0c777b == "Finance"))` | `Authenticated Users`（`AU`）に対し、`Department` クレームが `"Finance"` のときだけ読み取り・実行（`0x1200a9`）を条件付き許可（`XA`）する |
| `u-fin01` の SMB アクセス | `whoami /claims` が `"Department" ... String "Finance"`、`dir` が `budget.txt`（`27` バイト）を表示、`klist` に `cifs/BENCHDC01.bench.example.test` | Kerberos サービスチケットの PAC に `"Finance"` クレームが入り、条件付き ACE が真となって共有内の一覧取得に成功する |
| `u-sales01` の SMB アクセス | `whoami /claims` が `"Department" ... String "Sales"`、`dir` が `Access to the path '\\BENCHDC01.bench.example.test\dac-fin' is denied.`、`klist` に `cifs/BENCHDC01.bench.example.test` | 有効な Kerberos サービスチケットを取得していても、クレーム値が条件式と一致しないためファイルサーバーのアクセス判定で拒否される |
| `AP-Tier0-120` 監査モード（`dc01`・非許可端末） | `StartTime 12/2/2026 12:53:52` → `EndTime 12/2/2026 22:53:52`（10時間 TGT）、イベント `305`（`Device Name: BENCHDC01$`、`Policy Name: AP-Tier0-120`、`TGT Lifetime: 120`、`Result Code: 0xC`） | 監査モード（`-Enforce:$false`）では非許可端末からのログオンを止めず既定 10時間の TGT を発行し、強制時に拒否される旨をイベント `305` に記録する |
| `AP-Tier0-120` 監査モード（`dc02`・許可端末） | `StartTime 12/2/2026 12:54:05` → `EndTime 12/2/2026 22:54:05`（10時間 TGT）、`(no events)` | 許可端末からのログオンは監査失敗イベントを出さない。監査モード中は TGT 短縮も適用されない |
| `AP-Tier0-120` 強制モード（`dc02`・許可端末） | `AP-Tier0-120 True 120`、`StartTime 12/2/2026 12:54:39` → `EndTime 12/2/2026 14:54:39`（120分 TGT）、`(no events)` | `-Enforce:$true` へ切り替えると、許可端末からのログオンは成功しつつ TGT 有効期間が 120分へ短縮される |
| `AP-Tier0-120` 強制モード（`dc01`・非許可端末） | `Logon failed: the Kerberos TGT request was rejected (no session was created)`、イベント `105`（`Device Name: BENCHDC01$`、`Policy Name: AP-Tier0-120`、`TGT Lifetime: 120`、`Result Code: 0xC`） | 非許可端末からの TGT 要求は KDC 時点で拒否され、監査時の `305` が強制時の `105` へ切り替わる |

確認が終わったら、同じ PowerShell セッションでログを変更前の値へ戻します。

```powershell
# 確認が終わったら、変更前の値へ戻す
if (-not $before) { wevtutil sl $log /e:false }
```

<a id="ch40-diagnosis" name="ch40-diagnosis"></a>

### 4.7 クレーム・複合認証・CAP・認証サイロの障害切り分け

前提：[2.2 Kerberos Armoring（FAST）と複合認証](#ch40-fast-compound-auth)、[2.4 認証ポリシーと認証ポリシーサイロ](#ch40-auth-policy-silos)

クレームや条件付き ACE、CAP、認証サイロに関わるアクセス拒否や認証失敗は、クライアント、DC（KDC）、リソースサーバーの順に、確認できる値から原因を絞ります。

1. **認証方式とトークンのクレームを確かめる（クライアント端末）**：まず `klist` で対象サーバー向け Kerberos サービスチケットが取得できているか、`whoami /claims` で期待するユーザークレームが表示されるかを確認します。IP アドレス指定や SPN 不備で NTLM へ後退している場合や、クライアント側の `EnableCbacAndArmor = 1` が欠けている場合は、ここで原因が特定できます。
2. **属性変更後のチケット再取得を確かめる（クライアント端末）**：AD DS 上で `department` 属性やサイロ割り当てを変更した直後は、古い TGT／サービスチケットに旧 PAC が残ります。サインアウト／再サインインまたは `klist purge` 後に再検証します。
3. **KDC の設定とリソースサーバーの複合認証対応ビットを確かめる（DC・AD DS）**：DC 側で KDC のクレーム／FAST サポート GPO が適用されているか、また、KDC の `Request compound authentication` を有効にしている場合は、接続先サーバーの `msDS-SupportedEncryptionTypes` に複合認証対応ビット（`0x20000`）が立っているかを `Get-ADComputer <server> -Properties msDS-SupportedEncryptionTypes` で確認します。ビットが立っていても、それだけでは複合認証が使われた証拠にはなりません。
4. **条件付き ACE と CAP の二重評価を確かめる（ファイルサーバー）**：`(Get-Acl <path>).Sddl` で DACL の `XA`／`XD` と SACL の `RA`（リソース属性）および `SP`（CAP ID）を確認します。`icacls` は条件式を表示しないため、「許可あり」に見えていても、条件を満たさなければ拒否されます。ステージング中であれば Security ログのイベント `4818` で差分を確認します。
5. **認証ポリシー・サイロの拒否記録を確かめる（DC）**：チケット発行自体が拒否されている場合は、全 DC の `Microsoft-Windows-Authentication/AuthenticationPolicyFailures-DomainController` ログ（既定は無効。有効にする手順は[4.6節](#ch40-observe-client-claims)）でイベント `105`（TGT 拒否）、`106`（サービスチケット拒否）、`101`（NTLM 拒否）、または監査モードの `305`／`306` を確認します。

<a id="ch40-summary" name="ch40-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| クレームは静的セキュリティグループのどの課題を解決するか | AD DS の属性値やサイロ所属を KDC が署名付きで PAC（`0x0D`／`0x0F`）へ格納し、部門×機密度の静的セキュリティグループの急増とトークンの肥大化を抑えます | [2.1 クレーム型定義とユーザー・デバイスクレームの伝達](#ch40-claim-types) |
| FAST と複合認証はどのようにユーザーと端末を結び付けるか | コンピューター TGT で FAST 装甲トンネルを作って事前認証を保護し、TGS 要求でユーザーと端末の情報を `PAC_DEVICE_INFO`（`0x0E`）付きチケットへ結合します | [2.2 Kerberos Armoring（FAST）と複合認証](#ch40-fast-compound-auth) |
| FCI・CAP・ステージングはどのように安全に導入するか | AD 構成 NC でリソースプロパティ・CAR・CAP を定義して GPO で配布し、対象 SACL の `RA`／`SP` で照合します。本番切替前に `ProposedAcl` とイベント `4818` で差分を監査できます | [2.3 ファイル分類・中央アクセス規則・中央アクセスポリシーとステージング](#ch40-fci-car-cap) |
| 認証ポリシーと認証ポリシーサイロは何をどこで制限するか | サイロ所属アカウントへ `AuthenticationSilo` クレームを付与し、KDC がチケット発行時点で TGT 期間や接続元端末を判定します（監査 `305`／`306`、強制 `105`／`106`／`101`） | [2.4 認証ポリシーと認証ポリシーサイロ](#ch40-auth-policy-silos) |
| 複合認証が成立しない代表的な前提欠落は何か | KDC の `Request compound authentication` を有効にした環境でリソースサーバーの `msDS-SupportedEncryptionTypes` に `0x20000` がない場合、または IP 指定などで NTLM へ後退した場合は、デバイスクレームとデバイス ID が欠落します | [3.2 リソースサーバーの複合認証対応と NTLM の制約](#ch40-server-bit-ntlm) |
| フォレスト信頼を越えるクレームの偽装をどう防ぐか | 信頼オブジェクトへ送出（Outgoing）と受信（Incoming）のクレーム変換ポリシーを設定し、許可リストにないクレームを信頼境界で破棄します | [3.3 フォレスト信頼を越えるクレーム変換ポリシー](#ch40-claim-transformation) |

<a id="ch40-related" name="ch40-related"></a>

関係する章は次のとおりです。

- KDC が PAC を署名してサービスチケットへ格納する構造と FAST のプロトコル拡張：[第31章 2.7節](31-kerberos.md#ch31-pac-and-authorization)、[第31章 3.7節](31-kerberos.md#ch31-pkinit-fast-and-claims)
- PAC から展開されたユーザークレーム・デバイスクレームがアクセストークンへ入る仕組み：[第37章 3.4節](37-access-tokens.md#ch37-claims-integrity)
- セキュリティ記述子の SDDL における `XA`・`XD`・`RA`・`SP` の定義：[第38章 3.5節](38-security-descriptors-acls.md#ch38-conditional-ace-cap)
- ローカル DACL の評価順序と[実効アクセス](../GLOSSARY.md#term-effective-access)の基本：[第39章 2.3節](39-permissions.md#ch39-effective-access)
- Tier 0 管理者・PAW 保護への認証ポリシーとサイロの実践適用：[第64章 3.2節](64-tier-model.md#ch64-kdc-auth-silos)

Active Directory 自身の[組織単位](../GLOSSARY.md#term-ou)（OU）やグループ、GPO の日常管理を複数チームで分担するには、AD オブジェクトに対する最小権限の委任設計が必要です。[第41章](41-administrative-delegation.md#ch41-overview)では、業務タスクを最小の権利へ分解し、OU の継承や [AdminSDHolder](../GLOSSARY.md#term-adminsdholder) の保護を踏まえた管理権限委任の仕組みを説明します。

<a id="ch40-references" name="ch40-references"></a>

## 参考資料

- [1] <a id="ch40-ref-1" name="ch40-ref-1"></a>Microsoft Learn、Dynamic Access Control: Scenario Overview（動的アクセス制御・クレーム・中央アクセス ポリシーの全体像）。https://learn.microsoft.com/en-us/windows-server/identity/solution-guides/dynamic-access-control--scenario-overview
- [2] <a id="ch40-ref-2" name="ch40-ref-2"></a>Microsoft Learn、Dynamic Access Control Overview（条件付き ACE・リソース プロパティ・中央アクセス規則・ステージング）。https://learn.microsoft.com/en-us/windows-server/identity/solution-guides/dynamic-access-control-overview
- [3] <a id="ch40-ref-3" name="ch40-ref-3"></a>Microsoft Learn、What's New in Kerberos Authentication（Kerberos Armoring（FAST）・複合認証・KDC／クライアント GPO 設定）。https://learn.microsoft.com/en-us/windows-server/security/kerberos/what-s-new-in-kerberos-authentication
- [4] <a id="ch40-ref-4" name="ch40-ref-4"></a>Microsoft Learn、Authentication Policies and Authentication Policy Silos（認証ポリシー・サイロ・監査／強制モード・イベント 101／105／106／305／306）。https://learn.microsoft.com/en-us/windows-server/security/credentials-protection-and-management/authentication-policies-and-authentication-policy-silos
- [5] <a id="ch40-ref-5" name="ch40-ref-5"></a>Microsoft Open Specifications、`[MS-KILE]` Kerberos Protocol Extensions（FAST・複合認証・`msDS-SupportedEncryptionTypes` の `0x10000`／`0x20000`／`0x40000` ビット）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-kile/2a32282e-dd48-4ad9-a542-609804b02cc9
- [6] <a id="ch40-ref-6" name="ch40-ref-6"></a>Microsoft Open Specifications、`[MS-PAC]` Privilege Attribute Certificate Data Structure（`PAC_CLIENT_CLAIMS_INFO` `0x0D`・`PAC_DEVICE_INFO` `0x0E`・`PAC_DEVICE_CLAIMS_INFO` `0x0F`）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-pac/166d8064-c863-41e1-9c23-edaaa5f36962
- [7] <a id="ch40-ref-7" name="ch40-ref-7"></a>Microsoft Open Specifications、`[MS-DTYP]` Windows Data Types（§2.4.4 条件付き ACE `0x09`／`0x0A`・`RA`／`SP`・§2.4.4.17 条件式バイナリ トークンと三値論理）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-dtyp/52ddd4c3-55b9-4e03-8287-5392aac0627f
- [8] <a id="ch40-ref-8" name="ch40-ref-8"></a>Microsoft Open Specifications、`[MS-CTA]` Claims Transformation Algorithm（フォレスト信頼を越える送出・受信クレーム変換規則）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-cta/1650b164-0745-4c8d-98f6-59e069051738
- [9] <a id="ch40-ref-9" name="ch40-ref-9"></a>Microsoft Learn、Event 4818（Central Access Policy Staging 差分監査イベント）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4818
- [10] <a id="ch40-ref-10" name="ch40-ref-10"></a>Microsoft Learn、Guidance about how to configure protected accounts（認証ポリシー構成と組み込み Administrator RID 500 の除外仕様）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/how-to-configure-protected-accounts
- [11] <a id="ch40-ref-11" name="ch40-ref-11"></a>IETF、RFC 6113 A Generalized Framework for Kerberos Pre-Authentication（FAST 標準仕様）。https://datatracker.ietf.org/doc/html/rfc6113
- [12] <a id="ch40-ref-12" name="ch40-ref-12"></a>Microsoft Learn、File Classification Infrastructure（FSRM によるファイル分類とリソース属性）。https://learn.microsoft.com/en-us/windows-server/storage/fsrm/fsrm-overview
- [13] <a id="ch40-ref-13" name="ch40-ref-13"></a>Microsoft Learn、Deploy a Central Access Policy（Demonstration Steps：ステージングと `ProposedAcl` の検証手順）。https://learn.microsoft.com/en-us/windows-server/identity/solution-guides/deploy-a-central-access-policy--demonstration-steps-
- [14] <a id="ch40-ref-14" name="ch40-ref-14"></a>Microsoft Learn、Protected Users Security Group（`Protected Users` の TGT 4時間・NTLM／DES／RC4／委任の強制制限）。https://learn.microsoft.com/en-us/windows-server/security/credentials-protection-and-management/protected-users-security-group
- [15] <a id="ch40-ref-15" name="ch40-ref-15"></a>Microsoft Learn、Policy CSP - ADMX_kdc（`Request compound authentication`：`RequestCompoundId` の有効・無効・未構成時の動作、`CbacAndArmor` の DFL の条件）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-kdc
- [16] <a id="ch40-ref-16" name="ch40-ref-16"></a>Microsoft Learn、Policy CSP - ADMX_Kerberos（`AlwaysSendCompoundId`、`ServerAcceptsCompound`）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-kerberos
- [17] <a id="ch40-ref-17" name="ch40-ref-17"></a>Microsoft Learn、Set-ADClaimTransformLink（`-TrustRole Trusted`／`Trusting`）。https://learn.microsoft.com/en-us/powershell/module/activedirectory/set-adclaimtransformlink
- [18] <a id="ch40-ref-18" name="ch40-ref-18"></a>Microsoft Learn、New-ADAuthenticationPolicy（`-RollingNTLMSecret`、`-UserAllowedNTLMNetworkAuthentication`）。https://learn.microsoft.com/en-us/powershell/module/activedirectory/new-adauthenticationpolicy
- [19] <a id="ch40-ref-19" name="ch40-ref-19"></a>Microsoft Learn、wevtutil（`sl`／`/e:`）。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/wevtutil

[前の章：第39章](39-permissions.md)｜[目次](../README.md#章一覧)｜[次の章：第41章](41-administrative-delegation.md)
