# セキュリティ識別子 SID の仕組み

[前の章：第35章](35-managed-service-accounts.md)｜[目次](../README.md#章一覧)｜[次の章：第37章](37-access-tokens.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。Windows Server 2016／2019／2022 と現行 Windows クライアントに共通する動作も扱います[[1]](#ch36-ref-1)[[2]](#ch36-ref-2)。

<a id="ch36-key-points" name="ch36-key-points"></a>

**この章のキーポイント**

- Windows はアカウント名ではなく[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）で主体を判定するため、改名しても既存のアクセス許可が保たれ、削除したアカウントを同じ名前で作り直しても SID が異なり旧 SID に付けた許可は引き継がれません。
- [ドメイン](../GLOSSARY.md#term-domain) アカウントの SID はドメインを識別する部分と、そのドメイン内で主体を識別する[相対識別子](../GLOSSARY.md#term-rid)（RID）から成ります。[`objectGUID`](../GLOSSARY.md#term-object-guid) はディレクトリのオブジェクトを識別する値であり、アクセスの判定に使う SID とは役割が異なります。
- 移行前の SID を [`sIDHistory`](../GLOSSARY.md#term-sid-history) に残しても、信頼を越えた先で旧 SID が許可に使われるかどうかは、[SID フィルタリング](../GLOSSARY.md#term-sid-filtering)の設定でも決まります。

**目次**

- [1. 概要：セキュリティ識別子（SID）とは何か、SID と RID プールが解決する課題](#ch36-overview)
  - [1.1 セキュリティ識別子（SID）とは何か](#ch36-overview-d670aa1)
  - [1.2 SID と RID プールによる識別が解決する課題](#ch36-ov-why)
  - [1.3 全体像](#ch36-ov-flow)
- [2. 基本：セキュリティ識別子（SID）を成り立たせる仕組み](#ch36-basics)
  - [2.1 名前ではなく SID を使う理由](#ch36-sid-based-access)
  - [2.2 発行と RID 割り当て](#ch36-rid-allocation)
  - [2.3 SID、GUID、名前、DN の比較](#ch36-identity-comparison)
  - [2.4 SIDHistory](#ch36-sid-history)
  - [2.5 特殊な主体を表す SID](#ch36-well-known-sids)
  - [2.6 SID 解決と未解決表示](#ch36-sid-name-resolution)
  - [2.7 状態の確認に使う値とコマンド](#ch36-observations)
- [3. 詳細：SID のバイナリー構造・主要 RID・制約とパラメータ](#ch36-details)
  - [3.1 バイナリー構造と文字列表現](#ch36-sid-encoding)
  - [3.2 ACL のプレースホルダー](#ch36-acl-placeholders)
  - [3.3 ドメインと Builtin の主要 RID](#ch36-domain-and-builtin-rids)
  - [3.4 クレームとの関係](#ch36-claims-and-sids)
  - [3.5 セキュリティ上の制約](#ch36-sid-protection)
  - [3.6 現行のバージョンと歴史的背景](#ch36-version-differences)
  - [3.7 設定値・既定値・上限の一覧](#ch36-values-and-limits)
- [4. 実機で確かめる：SID の不変性・解決・SIDHistory・特殊 SID の動作と設定による違い](#ch36-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch36-ho-tools)
  - [4.2 同名で再作成したアカウントと ACL の SID を確認する](#ch36-observe-sid-based-access)
  - [4.3 移行前後の SID と SIDHistory を確認する](#ch36-observe-sid-history)
  - [4.4 既知の SID とサービス SID の名前を確認する](#ch36-observe-well-known-sids)
  - [4.5 ローカルとドメインの同名アカウントを確認する](#ch36-observe-sid-name-resolution)
  - [4.6 新規作成ファイルの所有者と Creator Owner 継承を確認する](#ch36-observe-creator-owner-sid-replace)
  - [4.7 トークンとディレクトリの SID、RID プールの割り当てを確認する](#ch36-sid-diagnosis)
- [まとめ](#ch36-summary)
- [参考資料](#ch36-references)

<a id="ch36-overview" name="ch36-overview"></a>

## 1. 概要：セキュリティ識別子（SID）とは何か、SID と RID プールが解決する課題

<a id="ch36-overview-d670aa1" name="ch36-overview-d670aa1"></a>

### 1.1 セキュリティ識別子（SID）とは何か

ユーザー、コンピューター、サービス、セキュリティ グループといった主体は[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）やトークンで識別され（[第34章](34-security-principals.md#ch34-overview)）、ドメイン間の[信頼関係](../GLOSSARY.md#term-ad-trust)を越える際にも境界検査を受けます（[第29章](29-trusts.md#ch29-overview)）。このアクセス制御上で主体を一意に指し示す不変の識別子が、SID です[[2]](#ch36-ref-2)[[3]](#ch36-ref-3)。

SID は、ドメインやローカル コンピューターを識別する部分と、その中で主体を区別する RID の組、または OS があらかじめ値と意味を定めた既知の SID で表されます[[2]](#ch36-ref-2)[[6]](#ch36-ref-6)。アクセス許可のエントリ（[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE））や[アクセストークン](../GLOSSARY.md#term-access-token)には、表示名ではなくこの SID が記録されます[[3]](#ch36-ref-3)[[4]](#ch36-ref-4)。

SID には次の 4つの特徴があります[[2]](#ch36-ref-2)[[3]](#ch36-ref-3)[[6]](#ch36-ref-6)[[9]](#ch36-ref-9)。

| 特徴 | 内容 |
| --- | --- |
| 名前から独立した不変の識別子 | 改名しても SID は変わらず既存 ACL が維持される一方、削除後に同名で作り直すと別 SID になり旧許可は一致しない |
| 分散発行を支える RID プール | [RID マスター](../GLOSSARY.md#term-rid-master)が各書き込み可能[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）へ重複しない RID ブロックを割り当て、同一ドメイン内の一意性を保つ |
| 移行用の SIDHistory | ドメイン間移行で新しい SID が割り当てられても、`sIDHistory` に旧 SID を保持することで旧リソースへのアクセスを継続できる |
| 既知 SID と名前解決の分離 | OS 固定の特殊 SID や Builtin SID を持ち、管理画面での名前表示（解決）と実際のアクセス判定（SID 照合）は別に動く |

SID は同一ドメインやローカルのセキュリティ アカウント マネージャー（[SAM](../GLOSSARY.md#term-sam)）内での再利用禁止と未解決 ACE の維持を保証しますが、削除後の同名アカウントへの権限継承や信頼境界での無条件な SIDHistory 保持は保証しません[[2]](#ch36-ref-2)[[3]](#ch36-ref-3)[[11]](#ch36-ref-11)[[12]](#ch36-ref-12)。

| 保証すること | 保証しないこと |
| --- | --- |
| 発行元のドメインまたはローカルのセキュリティ アカウント マネージャー（SAM）の中で、一度使用されたアカウント SID が別の主体へ再利用されないこと | 削除したアカウントを同じ名前で再作成したときに、以前のアクセス許可が引き継がれること |
| ACL 上の SID を名前に解決できなくても、その ACE 自体が消えたり破損したりしないこと | `sIDHistory` に旧 SID が入っていれば、すべての信頼境界を越えて無条件にトークンへ残ること（SID フィルタリングが働く） |
| 既知 SID（`S-1-5-32-544` など）がどの Windows でも同じ値を持つこと | 既知 SID がどのコンピューターでも同じメンバーを指すこと（Builtin グループは評価先コンピューターごとに決まる） |

SID の仕組みは、次の作業で必要になります。

- 運用：ACL に `Account Unknown` と SID 文字列が出た原因の切り分け、同じ名前での再作成によるアクセス拒否の確認、RID プール枯渇の監視
- セキュリティ：`sIDHistory` の悪用防止と信頼境界での SID フィルタリング、`Group used for deny only` やサービス SID・整合性レベルの判定
- 移行と再編：ドメイン間移行での `sIDHistory` 運用と撤去計画、移行前後の ACL 書き換えと名前解決の確認

<a id="ch36-ov-why" name="ch36-ov-why"></a>

### 1.2 SID と RID プールによる識別が解決する課題

Windows と [AD DS](../GLOSSARY.md#term-ad-ds) は、アカウント名ではなく SID と RID プールで主体を識別することで、次の要件を満たします[[2]](#ch36-ref-2)[[3]](#ch36-ref-3)[[5]](#ch36-ref-5)[[12]](#ch36-ref-12)。

- ユーザーやグループを改名しても、ファイル サーバーや AD 全体に散らばる膨大な ACL を書き換えずに済ませること
- 退職者のアカウントを削除して同名の別人を登録したときに、旧権限が誤って引き継がれないようにすること
- 複数の書き込み可能 DC が同時にアカウントを作成しても、作成のたびに単一サーバーへ問い合わせずに一意な識別子を発行できること
- ドメインをまたぐ移行期間中も、旧ドメインの ACL をすべて書き換える前に業務アクセスを継続できること

アカウント名をそのまま ACL に書く方式では、改名のたびに全リソースの ACL 更新が必要になり、同じ名前での再作成による権限漏えいも防げません。また、新規アカウントの作成のたびに 1台のサーバーへ RID を問い合わせる方式は、マルチマスターの可用性を損ないます[[2]](#ch36-ref-2)。

現在の AD DS では、ドメイン SID と RID を組み合わせた不変の SID を使い、RID マスターが各書き込み可能 DC へ重ならない RID ブロック（既定 500個）をあらかじめ割り当てます[[2]](#ch36-ref-2)。さらにドメイン間の移行向けに `sIDHistory` を備え[[12]](#ch36-ref-12)、OS 共通の主体や、ログオン方式・サービス・整合性レベルといった実行時の情報には、既知 SID・特殊 SID を割り当てています[[9]](#ch36-ref-9)。

ただし、信頼境界では、`sIDHistory` を含む特権属性証明書（[PAC](../GLOSSARY.md#term-pac)）の SID が SID フィルタリングの検査を受けます（[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)）。これにより、相手ドメインの管理者が `sIDHistory` にリソース側ドメインの特権グループの SID を入れて、権限を得るのを防ぎます[[23]](#ch36-ref-23)。また、`CREATOR OWNER` のような ACL プレースホルダーはトークンに入らず、子オブジェクト作成時に所有者の実 SID へ置き換わります[[2]](#ch36-ref-2)[[9]](#ch36-ref-9)。

この設計には、次の課題があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 名前変更と再作成の区別 | 改名では許可を維持し、削除後の同じ名前での再作成では旧許可を遮断する | 不変の SID による ACE 記録と再利用禁止 |
| マルチマスターでの一意な発行 | 複数 DC で衝突なく SID を発行し、単一障害点を避ける | ローカル SAM と AD DS の RID マスター・RID プール割り当て |
| 識別子の役割分担 | アクセス判定、オブジェクト追跡、検索・表示の識別子を混同しない | SID、グローバル一意識別子（GUID）である `objectGUID`、`sAMAccountName`／[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）、識別名（[DN](../GLOSSARY.md#term-dn)）の使い分け |
| ドメイン間移行時のアクセス継続 | 新ドメインで SID が変わった後も旧リソースへアクセスでき、不要になった後に撤去できる | `sIDHistory` 属性と信頼境界の SID フィルタリング |
| ログオン方式とサービスの識別 | ログオン方式、サービス、整合性レベルを通常のグループと区別して評価する | 既知 SID、ログオン SID、サービス SID、強制整合性レベル |
| 名前表示と判定の分離 | SID と名前の変換遅延や解決不能を、ACL 破損と切り分ける | ローカル優先の解決順序、ローカル セキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）の名前キャッシュ、`LSA Lookups` カウンター |

<a id="ch36-ov-flow" name="ch36-ov-flow"></a>

### 1.3 全体像

アカウントの改名・削除・作り直しによって SID と ACE の対応がどう変わるかを[図36-1](#figure-36-security-identifiers-03)に示します。

<a id="figure-36-security-identifiers-03" name="figure-36-security-identifiers-03"></a>

![図36-1 改名・削除・作り直しで変わる SID と ACE](../images/36-security-identifiers-03.png)

**図36-1**　改名・削除・作り直しで変わる SID と ACE

[図36-1](#figure-36-security-identifiers-03)のとおり、①の作成から④の作り直しまで、ACE 側に記録された SID（…-1284）は一貫して変わりません。②の改名ではアカウントの SID が維持されるため同じ ACE が新しい名前で表示されますが、③で削除すると対応するアカウントが失われて ACE は SID の文字列のまま表示されます。④で同じ名前のアカウントを作り直しても新しい SID（…-1285）が割り当てられるため、…-1284 を指す既存の ACE は一致しません。

<a id="ch36-basics" name="ch36-basics"></a>

## 2. 基本：セキュリティ識別子（SID）を成り立たせる仕組み

<a id="ch36-sid-based-access" name="ch36-sid-based-access"></a>

### 2.1 名前ではなく SID を使う理由

利用者はアカウントを名前で選びますが、Windows のアクセス制御は一般に SID で主体を見分けます。名前は変更でき、同じ名前を別のコンピューターやドメインで使えます。一方、SID はアカウント名を変更しても変わらず、アクセス制御で主体を識別するために使われます[[5]](#ch36-ref-5)。ユーザー名を変更しても既存ファイルの ACL を書き直さずに済むのは、ACL が名前ではなく同じ SID を記録しているためです。

同名アカウントを削除して作り直すと、新しい主体になります。一度ユーザーやグループの識別に使われた SID は、別のユーザーやグループの識別に二度と使われません[[2]](#ch36-ref-2)[[3]](#ch36-ref-3)。したがって、以前のユーザーに許可した ACL は新しいユーザーには自動的に引き継がれません。表示名、メールアドレス、UPN が同じでも、この原則は変わりません。

たとえばユーザー `pjones` を作ってフォルダーの読み取りを許可した後に `paul.jones` へ改名すると、アカウントの SID（たとえば末尾 RID `1284`）は変わらないため、ACL 内の同じ ACE が新しい名前 `paul.jones` で表示されます。ところが、このアカウントを削除すると ACE は解決先を失い、SID 文字列（`S-1-5-21-…-1284`）として残ります。その後に同じ名前 `paul.jones` で作り直しても、新しいアカウントには別の RID（たとえば `1285`）が割り当てられるため、残っている `1284` の ACE は一致しません[[11]](#ch36-ref-11)。各段階の変化は[図36-1](#figure-36-security-identifiers-03)、一連のコマンドと実機の表示は[4.2.1節](#ch36-screen-verify-31-01-section)にあります。

SID は主体を区別する識別子であり、認証に使う秘密鍵やパスワードとは役割が異なります。ACL に SID を書くことは「この SID を持つ信頼されたトークンを許可する」という意味であり、どの SID をトークンに含めて受け入れるかはLSA、[Kerberos](../GLOSSARY.md#term-kerberos) の[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）、サービスの認証、トークン生成、信頼境界での SID フィルタリングが決めます。したがって、SID 文字列を知って通信に添えただけではそのユーザーとして認証したり権限を得たりできません。

SID に関する次の4つの条件は、それぞれ別に成り立ちます。SID が存在すること、グループに所属していること、トークンの中でその SID が有効であること、対象の ACL がその SID を許可していることです。たとえば、AD でグループに加えても、すでにログオンしているセッションのトークンにはそのグループの SID は入りません（[第37章 2.4.6節](37-access-tokens.md#ch37-logon-token-2269378)）。トークンに SID があっても、拒否の判定にだけ使う deny-only の属性であれば、許可には使われません（[4.7節](#ch36-sid-diagnosis)）。ACL にその SID の ACE がなければ、トークンに SID が入っていても許可されません（[第38章](38-security-descriptors-acls.md#ch38-ace-evaluation)）。

さらに詳しく：[3.1 バイナリー構造と文字列表現](#ch36-sid-encoding)

実機で確かめる：[4.2 同名で再作成したアカウントと ACL の SID を確認する](#ch36-observe-sid-based-access)、[4.2.1 削除したアカウントの ACE（Account Unknown と表示される）](#ch36-screen-verify-31-01-section)

<a id="ch36-overview-306cce0" name="ch36-overview-306cce0"></a>
<a id="ch36-rid-allocation" name="ch36-rid-allocation"></a>

### 2.2 発行と RID 割り当て

アカウントの SID は、発行元の中で一度しか使われません。ローカルの SAM は、自分のアカウントの RID を自分で管理します。AD DS では、複数の DC が、RID マスターから受け取ったプールの中から RID を割り当てます。

<a id="ch36-rid-allocation-da8bdf2" name="ch36-rid-allocation-da8bdf2"></a>

#### 2.2.1 ローカル SAM

1つの SAM は自分のアカウント ドメイン内で使用済み RID を管理し、新しいアカウントやグループへ新しい RID を割り当てます。アカウントを削除した後も、その SID が別の主体に使われることはありません[[2]](#ch36-ref-2)。一般の利用者やアプリケーションが RID を指定して、既存の管理者と同じ SID のローカル アカウントを作ることは、正常な管理の手段ではありません。

ローカルの RID は、そのコンピューターの SAM が自分で管理します。AD ドメインの RID マスターは、ローカルの RID を割り当てません。ドメインに参加しても、ローカル SAM のアカウントは AD のユーザーに変換されず、ローカル アカウントとドメイン アカウントは参加後も別々に存在します。

<a id="ch36-rid-allocation-823d060" name="ch36-rid-allocation-823d060"></a>

#### 2.2.2 AD DS と複数 DC

AD DS は複数の書き込み可能 DC でユーザーやセキュリティ グループの作成を受け付けます。同じ RID を 2つの DC が独立に割り当てると、同一ドメイン部分を持つ同じ SID ができてしまいます。この衝突を避けるため、ドメインごとに RID マスターという[操作マスター](../GLOSSARY.md#term-fsmo)を置きます（[第14章 2.4節](14-operations-masters.md#ch14-rid-master)）[[1]](#ch36-ref-1)[[2]](#ch36-ref-2)。

RID マスターは各書き込み可能 DC に重ならない RID のブロックを割り当てます。各 DC は自分のプールからアカウント作成に必要な RID を消費します。残りが減ると、新しいプールを要求します。ユーザー作成のたびに RID マスターへ問い合わせる方式ではないので、RID マスターが一時停止しても、各 DC に未使用プールが残れば作成を継続できます。

プールが枯渇し、新しいブロックを取得できないと、SID が必要なアカウント作成が失敗します。RID は新しい SID を作るときにだけ使うので、失敗するのは、ユーザー、グループ、コンピューターのように、新しい SID が必要なオブジェクトの作成です。既存のアカウントの認証は RID を使わないので、既存ユーザーの認証や、SID を必要としないオブジェクトの処理まで同じ理由で停止するとは限りません。障害が出たときは、RID が必要な処理だけが失敗していないかを調べます。

RID の安全性は複製と復元の安全性にも依存します。DC を不適切に複製し、古い RID 状態を再利用させることは SID 衝突の危険を招きます。仮想化した DC をスナップショットから戻したことを [VM-Generation ID](../GLOSSARY.md#term-vm-generation-id) の変化で検出すると、DC はプールの残りを破棄し、RID マスターから新しいプールを受け取ります。過去と同じ RID で別のオブジェクトを作らないためです（[第26章](26-virtualized-domain-controllers.md#ch26-safe-restore)）。この破棄は System ログのイベント `16654` に記録されます（[第14章 3.2節](14-operations-masters.md#ch14-rid-master-da002ef)の表）。

RID マスター、各 DC のプール、新規アカウントの SID の関係と、プールに起き得る問題を[図36-2](#figure-36-security-identifiers-04)に示します。

<a id="figure-36-security-identifiers-04" name="figure-36-security-identifiers-04"></a>

![図36-2 RID マスターが RID のブロックを配る仕組み](../images/36-security-identifiers-04.png)

**図36-2**　RID マスターが RID のブロックを配る仕組み

[図36-2](#figure-36-security-identifiers-04)では、RID マスターが各 DC へ重複しない RID のブロックを割り当て、各 DC は手元のプールから RID を 1つ取り出してドメイン SID の末尾に付けることで新しいアカウントの SID を発行します。手元のプールが残っている間は RID マスターが一時停止しても作成を続けられますが、プールが枯渇すると新規作成できなくなり、さらにスナップショットからの不適切な復元などでは RID の重複やプール無効化の問題が生じます。

<a id="ch36-rid-allocation-22a85bc" name="ch36-rid-allocation-22a85bc"></a>

#### 2.2.3 操作マスターとの関係

RID マスターはドメインごとに 1つ置かれ、RID のプールもドメインごとにあります。別ドメインではドメイン SID 自体が異なるため、同じ RID の数値を使っても SID は重なりません。ドメイン名を変更しても、ユーザーの SID は振り直されません。[Domain Name System](../GLOSSARY.md#term-dns)（DNS）名と SID は別々の仕組みであり、SID で付けたアクセス許可は[ドメイン名の変更](../GLOSSARY.md#term-domain-rename)後もそのまま働き続けます（[第28章 2.3.1節](28-domain-rename.md#ch28-names-and-identities-022316c)）。

DC が一度に受け取る RID の範囲は、通常 500 です。レジストリの `RID Block Size` で変更でき、Windows Server 2012 以降は 15,000 が上限です。[第14章 4.3.2節](14-operations-masters.md#ch14-observe-rid-request)で、Windows Server 2025 の DC に 500個の範囲を割り当てて確かめると、残りが 250個のときは次の範囲を確保せず、249個になった直後に次の範囲が割り当てられました。次の範囲を確保したかは、対象 DC の `rIDAllocationPool` と `rIDPreviousAllocationPool` を比べて確認します（[第14章](14-operations-masters.md#ch14-rid-master-1597eaf)）。ドメイン全体で発行できる RID は既定で約10億（2^30）で、Windows Server 2012 以降は 31ビット目を解放して倍にできます。また Windows Server 2012 以降は、グローバル RID 空間の残りが 10% になると、RID マスターが新しい RID プールの割り当てを止めます。このとき RID マスターは System ログにイベント `16657` を記録し、`CN=RID Manager$,CN=System` の `msDS-RIDPoolAllocationEnabled` を `FALSE` にします。手動で解除するまで、各 DC は割り当て済みのプールの範囲内でしか RID を使えません。10% の保護が働く上限の1% 手前では、RID プールを要求した DC が警告 `16656` を記録します。消費が全体の 10% に達すると警告 `16658` が記録され、以降は残りの 10% を消費するたびに記録されます[[24]](#ch36-ref-24)。

さらに詳しく：[3.3 ドメインと Builtin の主要 RID](#ch36-domain-and-builtin-rids)

実機で確かめる：[4.7 トークンとディレクトリの SID、RID プールの割り当てを確認する](#ch36-sid-diagnosis)

<a id="ch36-identity-comparison" name="ch36-identity-comparison"></a>

### 2.3 SID、GUID、名前、DN の比較

AD のオブジェクトには、SID のほかにも GUID、名前、DN という識別の手段があります。どの識別子が変わるかは操作ごとに異なるため、移行やアプリケーションの設計では、変わらない識別子をキーにします。ドメイン間の移動で各識別子がどう変わるかは、[図36-3](#figure-36-security-identifiers-02)に示します。

<a id="figure-36-security-identifiers-02" name="figure-36-security-identifiers-02"></a>

![図36-3 ドメイン間の移動と SIDHistory](../images/36-security-identifiers-02.png)

**図36-3**　ドメイン間の移動と SIDHistory

[図36-3](#figure-36-security-identifiers-02)のとおり、ドメイン A のユーザーをドメイン B へ移動すると、objectGUID は移動前の値のまま保たれる一方、objectSID はドメイン B の新しい SID へ変わります。移動前に空だった sIDHistory にはドメイン A 時代の旧 SID が記録されますが、その旧 SID がリソース側のアクセス判定で使われるかどうかは、信頼関係の種類と SID フィルタリングの設定で決まります。

AD の `objectGUID` はディレクトリオブジェクトを識別する 128ビットの値です。[セキュリティプリンシパル](../GLOSSARY.md#term-security-principal)だけでなく、[組織単位](../GLOSSARY.md#term-ou)（OU）などの一般オブジェクトも持ちます。一方、`objectSID` は Windows アクセス制御上の主体識別に使います。ファイル ACL の通常の ACE はユーザーオブジェクトの GUID ではなく SID を指定します[[1]](#ch36-ref-1)[[2]](#ch36-ref-2)。次の表は、よくある操作ごとに、3つの識別子が変わるかどうかを比べます。

| 変化 | objectGUID | objectSID | 名前・DN |
|---|---|---|---|
| 同一オブジェクトの表示名変更 | 原則維持 | 原則維持 | 表示名などが変化 |
| 同一ドメイン内で OU を移動 | 維持 | 維持 | DN が変化 |
| サポートされたドメイン間移動 | 同一オブジェクトの移動なら維持 | 新ドメインの SID へ変化 | ドメイン・DN などが変化 |
| 削除後に新規作成 | 新しい値 | 新しい値 | 同名にできる |
| コピー型の移行で新規オブジェクト作成 | 新しい値 | 新しい値 | 移行設計による |

ドメイン間の移行で GUID が保たれるのは、サポートされた方法で同じオブジェクトを移動する場合です。別[フォレスト](../GLOSSARY.md#term-forest)へ新規オブジェクトを作る移行ツールの処理では、GUID は新しい値になります。サポートされたドメイン間移動では、RID マスターと連携して同一フォレスト内でオブジェクトを移動します（[第14章 2.4.4節](14-operations-masters.md#ch14-rid-master-6854225)）。

アプリケーションが DN を永続キーにすると、OU 移動で参照先を失うことがあります。GUID を永続キーに使えば、OU を移動しても参照先を失いません。ただし、アプリケーションのユーザー対応付けを GUID へ統一しただけで、NTFS の SID ベース ACL が自動更新されるわけではありません。ディレクトリ内のオブジェクト参照と OS 認可の識別子は、別のデータ構造に保存されます。

さらに詳しく：[3.1 バイナリー構造と文字列表現](#ch36-sid-encoding)

実機で確かめる：[4.7 トークンとディレクトリの SID、RID プールの割り当てを確認する](#ch36-sid-diagnosis)

<a id="ch36-sid-history" name="ch36-sid-history"></a>

### 2.4 SIDHistory

<a id="ch36-sid-history-3c6a957" name="ch36-sid-history-3c6a957"></a>

#### 2.4.1 何を継続するか

`sIDHistory` は過去の SID を保持する多値属性であり、アカウントやグループを移行した後、旧 SID を参照する ACL と新しい主体の関係を一定期間維持するための仕組みです。移行した主体は新しいドメインの `objectSID` を持ち、以前の SID は `sIDHistory` に別の値として残ります。ログオンのトークンには、ユーザーの SIDHistory と所属グループの SIDHistory も組み込まれるため、以前の SID を指す ACL が引き続き適用されます[[1]](#ch36-ref-1)[[2]](#ch36-ref-2)[[12]](#ch36-ref-12)。

たとえば旧ドメインのグループ SID に読み取りを許可した共有があり、新しいグループの SIDHistory に旧 SID が正当に移行され、認証・信頼・SID フィルタリングの条件が満たされると、サーバー側で作られる利用者のトークンで旧 SID が評価され、既存 ACL を利用できる場合があります。ACL は、トークンなどの SID リストに旧 SID があるかを照合します。

旧 SID を指す ACL が移行後も一致する条件を[図36-4](#figure-36-security-identifiers-05)に示します。

<a id="figure-36-security-identifiers-05" name="figure-36-security-identifiers-05"></a>

![図36-4 旧 SID を指す ACL が適用される条件](../images/36-security-identifiers-05.png)

**図36-4**　旧 SID を指す ACL が適用される条件

[図36-4](#figure-36-security-identifiers-05)が示すように、移行したユーザーが旧ドメイン側のリソースへアクセスするとき、信頼の境界にある SID フィルタリングが `sIDHistory` の SID を除かなければトークンに旧 SID が含まれ、ACL にある旧 SID の ACE と一致してアクセスが許可されます。これに対して SID フィルタリングで除かれるとトークンに旧 SID が入らず既存の ACE に一致しないため、ACL を新しい SID へ書き換えていない限りアクセスは失敗します。

SIDHistory に SID を加えることは、移行元の主体がアクセスできたすべてのリソースへのアクセスを、移行先の主体に与えるのと同じです（リソースのドメインが移行先を信頼している場合）[[12]](#ch36-ref-12)。高権限主体の旧 SID を悪意あるアカウントへ付加できれば、SID ベースの認可を乗っ取る可能性があります。このため、`sIDHistory` の追加には厳しい前提条件が課されます。また、信頼境界では、信頼の種類で決まる範囲の外にある SID（既定の[フォレスト信頼](../GLOSSARY.md#term-forest-trust)では、リソース側フォレスト自身の SID と相手フォレスト外の SID）が、SID フィルタリングで除外されます。

具体的には、SIDHistory を追加する API である `DsAddSidHistory` の実行条件は厳格です。移行元と移行先は別のフォレストでなければならず、呼び出す主体は移行先ドメインの Domain Admins のメンバーである必要があり、移行元の管理者の資格情報も求められます。移行元と移行先の両方でアカウント管理の監査（成功と失敗）が有効でなければ失敗し、移行先 DC の Security ログにはイベント `4765`（追加成功）または `4766`（追加失敗）が記録されます[[12]](#ch36-ref-12)[[21]](#ch36-ref-21)。加える SID が移行先のフォレストにすでに存在していると、追加できません[[12]](#ch36-ref-12)。そのうえで、ドメイン／フォレストの信頼境界では SID フィルタリングが働きます（[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)）。信頼境界で `sIDHistory` などの SID が除外されると、`Audit Logon` が有効なリソース側 DC の Security ログにイベント `4675`（`SIDs were filtered.`）が除外された SID の一覧とともに記録されます[[22]](#ch36-ref-22)。特定の SIDHistory が属性に見えていることだけで、リモートサーバーの実効トークンに必ず入るとはいえません。

実機で確かめる：[4.3.1 移行先のドメインで読んだ移行済みアカウントの SID と SIDHistory](#ch36-screen-verify-31-03-a-section)

<a id="ch36-sid-history-cb8176b" name="ch36-sid-history-cb8176b"></a>

#### 2.4.2 グループと移行の注意

SIDHistory は、ユーザーのほか、移行するセキュリティ グループにも関係します。ユーザーを新しいグループへ移しても、旧グループの SID を指定する ACL を使うリソースが残っていれば、その ACL は新しいグループには一致しません。そのため、旧グループの SID を継続させる方法を、リソースごとに別に検討する必要があります。グループを移行できるかどうかは、移行ツールと設計によって決まります。

移行の前に記録しておくのは、旧 SID がどの ACL に存在するか、移行先の主体がどれか、どの信頼経路で評価されるか、対象のサービスが新しいトークンを作るタイミングはいつか、の 4点です。これらが分からないと、移行後に許可・拒否が変わったときに原因を追えません。移行後は、実際にサーバー側で作られるトークンで許可・拒否を確認します。[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）属性が正しく見えても、SID フィルタリングやトークンが作られるタイミングによって、[実効アクセス](../GLOSSARY.md#term-effective-access)は変わり得るからです。

<a id="ch36-sid-history-ddfe197" name="ch36-sid-history-ddfe197"></a>

#### 2.4.3 撤去と失効

SIDHistory を削除しても、すでに発行したチケットやトークンが同時に全コンピューターで消えるわけではありません。トークンはログオンのときに作られ、その後の AD の変更は反映されません（[第37章 2.4.6節](37-access-tokens.md#ch37-logon-token-2269378)）。そのため、古いトークンが有効な間は、旧 SID が残る場合があります。反対に、旧 ACL を新しい SID に書き換えていなければ、削除後に作られる新しいトークンには旧 SID がないので、アクセスが突然失敗します。

移行の完了は、新アカウントでログオンできるだけでは判断できません。旧 SID は、ファイルなどのリソースの ACL のほか、ローカル グループ、サービスの設定、タスク、アプリケーション内部の認可、監査の対応付けにも残り得ます。これらを確認し、旧 SID への依存をなくしてから SIDHistory の撤去を計画します。SID フィルタリングは、SIDHistory を悪用した権限の持ち込みを防ぐ境界です。症状を隠すために SID フィルタリングを一括で無効にすると、安全性が失われます。

さらに詳しく：[3.5 セキュリティ上の制約](#ch36-sid-protection)

実機で確かめる：[4.3 移行前後の SID と SIDHistory を確認する](#ch36-observe-sid-history)

<a id="ch36-observe-sidhistory-trust-filter" name="ch36-observe-sidhistory-trust-filter"></a>

#### 2.4.4 sIDHistory 保持オブジェクトと信頼の SID フィルタリング設定の表示

アカウント側ドメイン内で `sIDHistory` 属性に値を持つオブジェクトの一覧と、リソース側ドメインの発信（`Outbound`）信頼の SID フィルタリング状態（`SIDFilteringQuarantined`・`SIDFilteringForestAware`）は、PowerShell で並べて表示できます。[4.3.1節](#ch36-screen-verify-31-03-a-section)のように `contoso.net` から `ad.example.com` へ移行したユーザーが旧 `contoso.net` 側のリソースへアクセスする場合は、リソース側にあたる `contoso.net` の DC で、`ad.example.com` を信頼する向きの信頼を確認します（画面36-1 の読み方の最後の段落）。

```powershell
Get-ADObject -LDAPFilter '(sIDHistory=*)' -Server 'dc01.ad.example.com' `
    -Properties sAMAccountName,objectSid,sIDHistory |
    Select-Object sAMAccountName,objectSid,@{n='sIDHistory';e={$_.sIDHistory -join ','}} |
    Format-Table -AutoSize
Get-ADTrust -Filter * -Server 'dc01.ad.example.com' |
    Select-Object Name,Direction,ForestTransitive,SIDFilteringQuarantined,SIDFilteringForestAware |
    Format-Table -AutoSize
```

<a id="ch36-screen-verify-31-08" name="ch36-screen-verify-31-08"></a>

![画面36-1 ドメイン内の sIDHistory 保持アカウントと Get-ADTrust の SIDFiltering 設定](../images/captures/VERIFY-36-08.png)

**画面36-1**　ドメイン内の sIDHistory 保持アカウントと Get-ADTrust の SIDFiltering 設定

[画面36-1](#ch36-screen-verify-31-08)の上段は、`sIDHistory` を持つオブジェクトがないドメインでは結果が空になることを示します。下段では、同一フォレスト内の子ドメイン信頼（`ForestTransitive = False`）と、外部フォレスト `contoso.net` を信頼するフォレスト信頼（`Direction = Outbound`、`ForestTransitive = True`）の検疫・フォレスト認識設定を並べています。`SIDFilteringForestAware = False` は `/enablesidhistory:no`（既定の厳格なフォレスト境界 SID フィルタリングが有効な状態）を表します。

この下段は、`contoso.net` の利用者が `ad.example.com` のリソースを使う向きの信頼です。`contoso.net` から移行したユーザーが旧 `contoso.net` のリソースを使うには、`contoso.net` も `ad.example.com` を信頼している（`contoso.net` から見て `Outbound` か `BiDirectional` の信頼がある）必要があります。その信頼の SID フィルタリングは、`contoso.net` の資格情報で、`fdc01.contoso.net` に対して同じコマンドを実行して確かめます（例：`Get-ADTrust -Filter * -Server 'fdc01.contoso.net' -Credential (Get-Credential)`）。

画面36-1 のように `Outbound` だけの一方向の信頼では、`contoso.net` 側にこの向きの信頼はなく、旧リソースへのアクセスそのものが成り立ちません。信頼境界を越えるリソース側では、`Get-ADTrust` のフラグとあわせて実際にどの SID がトークンに残るかを検証します（[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)）。

発信のフォレスト信頼における `/enablesidhistory`（`netdom trust <自ドメイン> /domain:<信頼先フォレスト> /enablesidhistory:yes|no`）の切り替えによって、信頼先フォレストの移行済みユーザーが持つ `sIDHistory` の扱いはリソース側で次のように変わります。

| フォレスト信頼の設定 | リソース側トークンへの `sIDHistory` 反映 | 旧 SID を指すリソース ACL の判定 |
| --- | --- | --- |
| **既定（`enablesidhistory:no`、`SIDFilteringForestAware = False`）** | 信頼先フォレスト内（`FtInfo` 登録済み）のドメイン SID のみ通過し、それ以外の外部ドメイン由来の `sIDHistory` とリソース側フォレスト自身の SID は除外される | 信頼先フォレスト外の旧 SID だけに許可があるリソースは **アクセス拒否**（新 SID の ACL が必要） |
| **緩和（`enablesidhistory:yes`、`SIDFilteringForestAware = True`）** | 外部信頼相当（`TREAT_AS_EXTERNAL`）に緩和され、RID `1000` 以上の一般 SID（`S-1-5-21-<Domain>-R`、`R >= 1000`）は、リソース側フォレスト内の別ドメインの旧 SID も含めて `sIDHistory` から残る。RID `1000` 未満の特権・予約 SID（`ForestSpecific`／`DomainSpecific`）、`EDC`、`AlwaysFilter` の SID は引き続き除外される | 旧 SID（RID `1000` 以上）を指すリソース ACL に一致して **アクセス許可** |

> [!WARNING]
> 本番のフォレスト信頼で `enablesidhistory:yes` や外部信頼の検疫無効化（`/quarantine:no`）を行うと、信頼先の管理者が主張できる SID の範囲が広がります。動作の比較は検証用の信頼関係だけで行い、確認後は必ず `netdom trust <自ドメイン> /domain:<信頼先フォレスト> /enablesidhistory:no` を実行して既定値へ戻してください。

<a id="ch36-well-known-sids" name="ch36-well-known-sids"></a>

### 2.5 特殊な主体を表す SID

ドメインやローカルの SAM が RID を付けて発行するアカウント SID とは別に、OS が値と意味をあらかじめ定めた既知の SID や、ログオン・サービス・整合性レベルを表す特殊な SID があります。`S-1-5-32-544` のような Builtin の SID は、どのコンピューターでも同じ値ですが、指すグループは評価するコンピューターで変わります。DC ではドメインの `CN=Builtin` のグループを、メンバーサーバーではそのサーバーのローカル グループを指します（[3.3節](#ch36-domain-and-builtin-rids)、[第34章 2.1.5節](34-security-principals.md#ch34-principal-authorities-2d18ca2)）。この節から 3.3節で扱う SID の系統と発行元を[図36-5](#figure-36-security-identifiers-06)に示します。

<a id="figure-36-security-identifiers-06" name="figure-36-security-identifiers-06"></a>

![図36-5 SID の系統と値を定めるもの](../images/36-security-identifiers-06.png)

**図36-5**　SID の系統と値を定めるもの

[図36-5](#figure-36-security-identifiers-06)に示すとおり、SID は先頭の接頭辞と値を決める仕組みによって9つの系統に分類できます。ドメインやローカルの SAM が RID を付けて発行するアカウント SID のほか、OS が値と意味を固定で定める既知の SID・Builtin・ログオン方式の SID、実行時に生成されるログオン SID・サービス SID、さらに整合性レベルやアプリ パッケージを表す SID があります。また、Creator Owner と Principal Self は特定のアカウントではなく、ACL の中で別の主体へ置き換わるプレースホルダーとして機能します。

<a id="ch36-well-known-sids-749e443" name="ch36-well-known-sids-749e443"></a>

#### 2.5.1 認証とログオン方式

特殊 ID（OS が値と意味をあらかじめ定めた特殊な SID を持つ主体）は通常の AD グループのように管理者がメンバーを追加するものではありません。OS がログオン方式や認証結果に応じてトークンへ付加します。なお AD DS では、これらの既知の特殊 ID は構成パーティションの `CN=WellKnown Security Principals,CN=Configuration,DC=<フォレスト名>` に `foreignSecurityPrincipal` オブジェクトとしても保持されています[[9]](#ch36-ref-9)。

| SID | 意味 | 注意点 |
|---|---|---|
| `S-1-1-0` | Everyone | Windows Server 2003 以降、既定では Authenticated Users と Guest を含み、Anonymous Logon は含まない。レジストリで変更可能[[9]](#ch36-ref-9) |
| `S-1-5-7` | Anonymous Logon | 匿名ネットワーク セッション。Guest アカウントとは別 |
| `S-1-5-11` | Authenticated Users | 認証されたユーザー・コンピューターなど。Guest は含まないが、信頼されたドメインの認証済み主体は含む[[2]](#ch36-ref-2) |
| `S-1-5-12` | Restricted Code | 制限付きトークン（制限 SID リストによるアクセス絞り込み）を表す特殊 ID[[9]](#ch36-ref-9) |
| `S-1-5-2`／`3`／`4`／`6`／`14` | Network／Batch／Interactive／Service／Remote Interactive Logon | ログオン方式に応じて OS がトークンへ付加する特殊 ID（Remote Desktop Services（RDS）の接続では `S-1-5-14` と `S-1-5-4` の両方が入る）[[2]](#ch36-ref-2) |
| `S-1-5-9` | Enterprise Domain Controllers | フォレスト内の DC を表す特殊 ID |
| `S-1-5-15`／`S-1-5-1000` | This Organization／Other Organization | 同一組織（フォレスト）内か外部信頼先かを区別し、[選択的認証](../GLOSSARY.md#term-selective-authentication)でも使われる特殊 ID[[9]](#ch36-ref-9) |
| `S-1-5-64-10`／`14`／`21` | NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）／SChannel／Digest Authentication | 使用された認証パッケージを表す SID[[9]](#ch36-ref-9) |
| `S-1-5-113`／`S-1-5-114` | Local account／Local account and member of Administrators group | ローカル SAM アカウント、およびそのうちローカル Administrators に属するアカウントを表す既知 SID[[2]](#ch36-ref-2)[[19]](#ch36-ref-19) |
| `S-1-18-1`〜`S-1-18-6` | Asserted Identity／Key Property 系 SID | 資格情報の直接検証（`-1`）や Service for User（S4U）代理（`-2`）に加え、公開鍵の所持証明 Fresh public key（`-3`）、Key trust（`-4`）、多要素認証（`-5`）、ハードウェア構成証明 Attested key（`-6`）をトークンに表す SID[[9]](#ch36-ref-9) |

`Authenticated Users` に許可する ACL は、認証済みであることだけを条件にします。この SID には、コンピューター アカウントや、信頼されたドメインの認証済みの主体が含まれるので、組織内の一般社員だけが対象になるわけではありません。一方で Guest は含まれません[[2]](#ch36-ref-2)。

`S-1-5-113`（Local account）と `S-1-5-114`（Local account and member of Administrators group）は、アカウント名を変えた場合でも、ローカル アカウントに自動で付きます。そのため、ユーザー権利の割り当てでは、次の 2 つにこれらの SID を指定する構成が推奨されています。`Deny access to this computer from the network`（ネットワーク経由でコンピューターへアクセスすることを拒否する）と、`Deny log on through Remote Desktop Services`（リモート デスクトップ サービスを使ったログオンを拒否する）です。この設定により、ローカル管理者アカウントを使ったネットワーク越しの横展開を防げます[[2]](#ch36-ref-2)[[19]](#ch36-ref-19)。`S-1-5-113` はすべてのローカル アカウントに付くので、拒否すると管理者ではないローカル アカウントのログオンも止まります。フェールオーバー クラスターのノードの管理に使う、管理者ではないローカル アカウント（`CLIUSR`）も含まれるため、クラスターでは `S-1-5-114` を使います（[第60章](60-privileged-access.md#ch60-overview)）。[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（LAPS）とも組み合わせます（[第61章](61-windows-laps.md#ch61-laps-platform)）。

`Everyone` に匿名のアクセスが含まれるかどうかは、OS のバージョンとセキュリティ設定で決まります。Windows Server 2003 以降、`Everyone` は既定では Authenticated Users と Guest を含み、Anonymous Logon は含みません。レジストリ `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` の `everyoneincludesanonymous` を `1` にすると含まれます[[9]](#ch36-ref-9)。匿名アクセスを許す設定、Guest によるログオン、サービスが匿名の HTTP リクエストを内部のアカウントへ対応付ける動作は、それぞれ別のものです。たとえば IIS 7.0 以降の匿名認証は、既定で組み込みアカウント `IUSR`（`S-1-5-17`）を使います（IIS 6.0 までは `IUSR_<コンピューター名>`）。ローカルでは、IIS がログオンさせた `Authenticated Users` の一員として振る舞いますが、ネットワーク上には匿名資格情報で出ます。そのため、`Anonymous Logon`（`S-1-5-7`）とは別の主体です[[2]](#ch36-ref-2)[[18]](#ch36-ref-18)。

実機で確かめる：[4.4.1 メンバーサーバーで既知の SID を名前に解決した結果](#ch36-screen-verify-31-04-a-section)

<a id="ch36-well-known-sids-7b32942" name="ch36-well-known-sids-7b32942"></a>

#### 2.5.2 ログオン SID

`S-1-5-5-X-Y` はログオン セッションを識別する SID の形で、アクセストークンには現在のログオン セッションを表すログオン SID が入ります[[4]](#ch36-ref-4)が、`whoami /groups` の一覧には表示されません（[第37章 2.3.8節](37-access-tokens.md#ch37-observe-whoami-logonid)）。同じユーザーが 2回ログオンすれば、ユーザー SID は同じでもログオン SID は異なり得ます。この SID はあるログオン セッションのウィンドウステーションやデスクトップなどのアクセス制御に利用します。アカウントの恒久 SID を置き換えるものではありません。

ログオン SID の数値を AD の `objectSID` として検索しても、対応する永続ユーザーオブジェクトは見つかりません。LookupAccountSid 関数の資料は、ログオン SID のように対応するアカウント名のない SID では ERROR_NONE_MAPPED になると説明しています[[11]](#ch36-ref-11)。Windows Server 2025 の DC で `LookupAccountSid` を呼ぶと、存在しないログオン SID `S-1-5-5-0-999999` も `NT AUTHORITY\LogonSessionId_0_999999`（SID の種類は SidTypeLogonSession）に解決され、ERROR_NONE_MAPPED にはなりませんでした。名前に解決できても、ログオン SID に対応する AD のオブジェクトはありません。アカウント SID、LSA のログオン ID、ログオン SID、Terminal Services のセッション ID は、それぞれ別の識別子です。1つの識別子として扱うと別の主体や別の期間のものを取り違えるので、調査ではそれぞれの意味と有効期間を分けて記録してください。

<a id="ch36-well-known-sids-e4dcdae" name="ch36-well-known-sids-e4dcdae"></a>

#### 2.5.3 LocalSystem、LocalService、NetworkService

`S-1-5-18`、`S-1-5-19`、`S-1-5-20` は、それぞれ LocalSystem、LocalService、NetworkService を表します。これらは端末上で動くサービスの実行アカウントであり、利用者が AD に作成する通常のパスワードアカウントではありません[[2]](#ch36-ref-2)。

LocalSystem、LocalService、NetworkService は端末内の権限とネットワーク上の身元がそれぞれ異なります（[第34章 2.4.2節](34-security-principals.md#ch34-service-identities-e4dcdae)）。`S-1-5-18` の権限をそのままリモート ファイル サーバーが認めるわけではなく、リモート側のサーバーは認証したコンピューター アカウントなどの SID でトークンを作り、そのトークンでアクセスを判定します。3つのサービス実行アカウントと SID の対応を[図36-6](#figure-36-security-identifiers-11)に示します。

<a id="figure-36-security-identifiers-11" name="figure-36-security-identifiers-11"></a>

![図36-6 サービスの実行コンテキスト3つの身元](../images/36-security-identifiers-11.png)

**図36-6**　サービスの実行コンテキスト3つの身元

[図36-6](#figure-36-security-identifiers-11)のとおり、`S-1-5-18`（LocalSystem）、`S-1-5-19`（LocalService）、`S-1-5-20`（NetworkService）はいずれも端末ローカルの既知 SID であり、外へ出るときに使う資格情報とリモート側で評価される SID は異なります。

<a id="ch36-well-known-sids-5edb51e" name="ch36-well-known-sids-5edb51e"></a>

#### 2.5.4 サービス SID

Windows は個別サービスを区別するサービス SID を利用できます。代表的な形は `S-1-5-80-...` で、サービス名に対応する識別子が生成されます。これは通常の AD の RID 割り当てで生成したドメイン アカウント SID ではありません。サービス SID をリソース ACL に指定することで、同じ実行アカウントの別サービスから分離できます[[2]](#ch36-ref-2)。

サービス SID がトークンへ入るかどうかは、サービスごとの SID の種類（`sc qsidtype <サービス名>` で確認）で決まります。UNRESTRICTED（1）ではサービスのプロセスのトークンにサービス SID が加わり、RESTRICTED（3）ではさらに制限 SID の一覧にもサービス SID などが加わります。一方、NONE（0）ではトークンに含まれません[[14]](#ch36-ref-14)。このため、`sc showsid` で名前に対応する SID を計算できても、実際にプロセスのトークンへ有効な SID が入るかは `SERVICE_SID_TYPE` の設定に依存します。また、サービス SID はローカルリソースの分離に使う仕組みであり、リモート Kerberos 用のサービス アカウント資格情報とは別の仕組みです。

<a id="ch36-well-known-sids-682e00d" name="ch36-well-known-sids-682e00d"></a>

#### 2.5.5 整合性レベルとアプリケーションの SID

強制整合性制御（MIC）は、トークンと対象オブジェクトの整合性ラベルを使います。識別子機関 16 は強制ラベルの機関で、整合性レベルの SID を定義します[[8]](#ch36-ref-8)。代表的な SID は `S-1-16-4096` が低、8192 が中、12288 が高、16384 がシステムです。整合性レベルの SID は、グループへの所属を表すものではなく、強制アクセス制御で使うラベルです。RID が大きいほど高い整合性レベルを表します[[19]](#ch36-ref-19)。

中整合性のプロセスにファイルの[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）で書き込み許可があっても、高整合性オブジェクトのラベルとポリシーで書き込みを拒否される場合があります（[第38章 2.5節](38-security-descriptors-acls.md#ch38-mandatory-integrity)）。整合性 SID はトークンの一覧に普通のグループ SID と並んで現れますが、属性と用途が違うので区別して読んでください。ユーザーアカウント制御（UAC）のフィルター済みトークンと昇格トークンは、整合性レベルとグループ・特権が異なります。

AppContainer のパッケージ SID や capability SID は、アプリケーションの隔離・機能許可に関係する別の系統の SID です。識別子機関 15 はアプリケーション パッケージの機関で、capability の SID を定義します[[8]](#ch36-ref-8)。これらの SID は、ユーザーの AD グループ所属だけを見てアクセスを説明できない理由の1つになります。パッケージ SID は AD の RID 割り当てとは別の仕組みで扱われるので、その生成アルゴリズムを AD の RID 割り当ての規則から推測しないでください。

さらに詳しく：[3.2 ACL のプレースホルダー](#ch36-acl-placeholders)、[3.3 ドメインと Builtin の主要 RID](#ch36-domain-and-builtin-rids)

実機で確かめる：[4.4 既知の SID とサービス SID の名前を確認する](#ch36-observe-well-known-sids)

<a id="ch36-observe-logon-sid-session" name="ch36-observe-logon-sid-session"></a>

#### 2.5.6 アカウント SID・ログオン SID・ログオン セッション LUID の表示

永続アカウント SID（`whoami /user`）、ログオン SID（`whoami /logonid`、`S-1-5-5-0-...`）、および `Win32_LogonSession` の `LogonId` と `LogonType` は、クライアント端末のセッションで並べて表示できます。`LogonId` は、ローカル一意識別子（LUID）の形のログオン セッション ID です。

```powershell
whoami /user
whoami /logonid
Get-CimInstance -ClassName Win32_LogonSession |
    Select-Object -First 6 LogonId,LogonType,AuthenticationPackage | Format-Table -AutoSize
```

<a id="ch36-screen-verify-31-07" name="ch36-screen-verify-31-07"></a>

![画面36-2 whoami /user・whoami /logonid と Win32_LogonSession の対比](../images/captures/VERIFY-36-07.png)

**画面36-2**　whoami /user・whoami /logonid と Win32_LogonSession の対比

[画面36-2](#ch36-screen-verify-31-07)では、ドメイン ユーザーの永続 `SID`（`S-1-5-21-...-1194`）とは別に、現在のログオン セッションを表す一時的なログオン SID `S-1-5-5-0-117369` が `whoami /logonid` で返っています。さらに `Win32_LogonSession` には、LSA が管理する 64ビット整数の `LogonId`（`999` のシステム セッションや `LogonType = 2` の対話型 Kerberos セッションなど）が並びます。[2.5.2節](#ch36-well-known-sids-7b32942)のとおり、これらはそれぞれ役割と寿命が異なる識別子であり、`S-1-5-5-...` を AD 上のオブジェクトとして検索しても該当はありません[[11]](#ch36-ref-11)。

<a id="ch36-observe-service-sid-types" name="ch36-observe-service-sid-types"></a>

#### 2.5.7 主要 Windows サービスの SERVICE_SID_TYPE の表示

サービスごとの `SERVICE_SID_TYPE` 設定値は、`sc.exe qsidtype` で表示できます。

```powershell
'EventLog', 'W32Time', 'Spooler', 'WinRM' | ForEach-Object {
    $o = (sc.exe qsidtype $_ | Select-String 'SERVICE_SID_TYPE').Line.Trim()
    [pscustomobject]@{
        Service = $_
        SidType = $o
    }
} | Format-Table -AutoSize
```

<a id="ch36-screen-verify-31-10" name="ch36-screen-verify-31-10"></a>

![画面36-3 EventLog・W32Time・Spooler・WinRM に対する sc qsidtype 出力比較](../images/captures/VERIFY-36-10.png)

**画面36-3**　EventLog・W32Time・Spooler・WinRM に対する sc qsidtype 出力比較

[画面36-3](#ch36-screen-verify-31-10)では、`EventLog`・`W32Time`・`Spooler`・`WinRM` のいずれも `SERVICE_SID_TYPE: UNRESTRICTED` に構成されていることが分かります。`SERVICE_SID_TYPE` の設定によって、サービス起動時のトークンと ACL の評価結果は次のように変わります[[14]](#ch36-ref-14)。

| `SERVICE_SID_TYPE` の設定 | プロセストークンに入るサービス SID | `NT SERVICE\<サービス名>` を指定した ACL の扱い |
| --- | --- | --- |
| **`NONE`（`0`）** | 入らない（`sc.exe showsid` で計算はできてもトークンには含まれない） | サービス SID 宛ての ACE に **一致しない** |
| **`UNRESTRICTED`（`1`）** | `NT SERVICE\<サービス名>`（`S-1-5-80-…`）がグループ SID として入る | 同じ `LocalService` などを共有する他サービスへ広げず、このサービスだけに **許可できる** |
| **`RESTRICTED`（`3`）** | 通常グループに加え、制限 SID リストにもサービス SID などが入る | 制限 SID 側でも許可されたリソースにしか **アクセスできない**（より強い隔離） |

検証用サービスで挙動を比べるときは、`sc.exe sidtype <サービス名> none` と `sc.exe sidtype <サービス名> unrestricted` を切り替え、サービス SID 宛てのフォルダー ACL へのアクセス可否が変わるかを見ます。変更が反映される時点は、資料によって書き方が異なります。SERVICE_SID_INFO 構造体の資料は「変更は次にシステムを起動したときに反映される」とし[[14]](#ch36-ref-14)、System Center Operations Manager の SQL Server 管理パックの資料は、`sc sidtype HealthService unrestricted` の後に Health Service を再起動する手順を示しています[[25]](#ch36-ref-25)。切り替えの結果は、プロセスのトークンに `NT SERVICE\<サービス名>` が入っているかで確かめます。検証後は元の値へ戻し、同じ方法で反映してください。

<a id="ch36-overview-8483980" name="ch36-overview-8483980"></a>
<a id="ch36-sid-name-resolution" name="ch36-sid-name-resolution"></a>

### 2.6 SID 解決と未解決表示

ACL は SID を保存し、管理ツールは人間が理解しやすいよう SID を名前へ解決します。SID を名前に解決できない理由には、ネットワークのタイムアウトのほか、ログオン SID のように対応するアカウント名がもともとない場合があります[[11]](#ch36-ref-11)。ドメイン／DC 到達性、信頼、削除、キャッシュ、問い合わせ権限などの事情で解決できない場合、ツールは SID 文字列を表示します。SID を名前へ解決するときは、既知の SID、ローカル、プライマリ ドメイン、信頼されたドメインの順に問い合わせ、フォレストの[グローバルカタログ](../GLOSSARY.md#term-gc)（GC）（[第15章](15-global-catalog.md#ch15-gc-search)）にも問い合わせます。そのため、SIDHistory にだけある SID も、移行したアカウントの名前で表示されることがあります[[11]](#ch36-ref-11)。解決できない表示は、ACL 自体が必ず壊れているという意味ではありません[[3]](#ch36-ref-3)。

未解決 SID への ACE が残っていても、実効トークンに正当な同 SID が入れば、名前表示できるかにかかわらずアクセス チェックの対象になります。一方、削除されたアカウントの SID に対する ACE は、新しい同名アカウントには適用されません。旧ドメインを廃止した結果の未解決表示は、対応する主体がもう存在しないことを示します。まだ存在する主体の未解決表示は、DC への到達性、信頼、キャッシュなどによる一時的な名前解決の失敗かもしれないので、照会先を変えて名前を解決し直してから判断してください。

Windows Server 2025 では、コンピューター間で LSA の名前・SID 照会（`LsaLookupNames`／`LsaLookupSids`）を転送する際、従来の [Netlogon セキュアチャネル](../GLOSSARY.md#term-netlogon-secure-channel)ではなく Kerberos 認証と [DC Locator](../GLOSSARY.md#term-dc-locator) を使います。旧 OS との互換性のために [Netlogon](../GLOSSARY.md#term-netlogon) へフォールバックする経路も残されています[[16]](#ch36-ref-16)。また、メンバーサーバーとワークステーションは解決結果の LSA 名前キャッシュを持ちますが、DC はこのキャッシュを持たず、自ドメイン分をローカルで解決して別ドメイン分を GC へ転送します[[17]](#ch36-ref-17)。

キャッシュ エントリには、有効（`Valid`）、古い（`Stale`）、期限切れ（`Expired`）の 3状態があり、期限切れの既定は `7` 日（`10,080` 分）です。調整には `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` のレジストリ値を使います。具体的には `LsaLookupCacheMaxSize`（Windows Server 2019 以降の既定は `4,096` 件、`0` で無効）、`LsaLookupCacheExpireTime`、`LsaLookupCacheRefreshTime` があります。`LsaLookupCacheRefreshTime` は、キャッシュを参照したときに有効期間（Time to Live、TTL）を延ばす時間で、既定は `10` 分です[[17]](#ch36-ref-17)。加えてメンバー端末は、解決できなかったドメイン修飾なしの分離名を最大 `8,000` 件・各 `2` 時間残すネガティブ分離名キャッシュ（構成不可）も持ちます[[17]](#ch36-ref-17)。照会件数やキャッシュのヒット状況は、Windows Server 2025 とクライアントに追加された `LSA Lookups` パフォーマンス カウンター セットで確認できます[[16]](#ch36-ref-16)[[17]](#ch36-ref-17)（[2.6.1節](#ch36-observe-lsa-counters)）。DC への名前解決照会はリモート プロシージャ コール（[RPC](../GLOSSARY.md#term-rpc)）インターフェイスを通じて行われます（[第8章](08-rpc.md#ch08-ad-interfaces)）。

名前から SID へ解決するときは、どのドメインまたはコンピューターの名前なのかを、名前に含めて指定します。名前から SID への解決は、既知の SID、組み込みとローカルのアカウント、プライマリ ドメイン、信頼されたドメインの順に探します[[10]](#ch36-ref-10)。修飾のない名前は、ローカルに同じ名前があればそれが先に見つかるので、完全修飾名 `domain\user` を使うのが確実です[[10]](#ch36-ref-10)。つまり `user1` という修飾のない名前と `AD\user1`、`SRV01\user1` は同じ検索条件ではありません。LookupAccountName 関数は UPN も受け付けます[[10]](#ch36-ref-10)。UPN に対応する AD オブジェクトを探す操作と、Win32 のアカウント名解決は、問い合わせ先も処理も異なる場合があります。調査では、完全な SID と、解決したときの対象を記録してください。名前を探す順序と修飾のない名前が解決される先を[図36-7](#figure-36-security-identifiers-10)に示します。

<a id="figure-36-security-identifiers-10" name="figure-36-security-identifiers-10"></a>

![図36-7 名前から SID へ解決するときに探す順序](../images/36-security-identifiers-10.png)

**図36-7**　名前から SID へ解決するときに探す順序

[図36-7](#figure-36-security-identifiers-10)のとおり、修飾のない `user1` を渡すとローカルの探索で同名のローカル アカウントが先に見つかってしまい、ドメインの `user1` には届きません。

名前が解決できない SID を「不明ユーザーだから不要」と機械的に全部削除すると、移行中の SIDHistory、サービス SID、アプリケーションの capability、オフラインの信頼先主体などに必要な ACE を失う可能性があります。削除判断は主体の存在確認とリソースのアクセス要件を踏まえて行い、名前表示だけに依存しません。

さらに詳しく：[3.7 設定値・既定値・上限の一覧](#ch36-values-and-limits)

実機で確かめる：[4.5 ローカルとドメインの同名アカウントを確認する](#ch36-observe-sid-name-resolution)、[4.5.1 メンバーサーバーで名前を SID に解決した結果（ローカルとドメインの user1）](#ch36-screen-verify-31-05-a-section)

<a id="ch36-observe-lsa-counters" name="ch36-observe-lsa-counters"></a>

#### 2.6.1 LSA Lookups と Security System-Wide Statistics カウンターの表示

Windows Server 2025 および Windows 11 では、名前・SID 照会とキャッシュの挙動を計測する専用の `LSA Lookups` カウンター セットがクライアント・サーバー双方に追加されています[[16]](#ch36-ref-16)[[17]](#ch36-ref-17)。`*Security*` で検索したときに現れる `Security System-Wide Statistics` は Kerberos／NTLM 認証回数や KDC クレーム・Armoring・Schannel セッション キャッシュ（[3.4節](#ch36-claims-and-sids)）の統計セットであり、`LSA Lookups` とは別です。両者を取得するコマンドは次のとおりです。

```powershell
# 1. Windows Server 2025 / Windows 11 の名前・SID 照会専用カウンター セット（LSA Lookups）を確認
Get-Counter -ListSet 'LSA Lookups' | Select-Object CounterSetName,Paths
Get-Counter -Counter '\LSA Lookups\Isolated Names Outbound Requests/sec',
                     '\LSA Lookups\Name/SID cache entries added/sec'

# 2. 認証・KDC・Schannel 全体の統計セット（Security System-Wide Statistics）を確認
(Get-Counter -ListSet '*Security*' -ErrorAction SilentlyContinue).CounterSetName
(Get-Counter -Counter '\Security System-Wide Statistics\*' -ErrorAction SilentlyContinue).CounterSamples |
    Select-Object @{n='Counter';e={$_.Path.Split('\')[-1]}},CookedValue | Format-Table -AutoSize
```

<a id="ch36-screen-verify-31-06" name="ch36-screen-verify-31-06"></a>

![画面36-4 メンバーサーバーにおける Security System-Wide Statistics カウンター](../images/captures/VERIFY-36-06.png)

**画面36-4**　メンバーサーバーにおける Security System-Wide Statistics カウンター

[画面36-4](#ch36-screen-verify-31-06)は手順 2 の `*Security*` と `\Security System-Wide Statistics\*` をメンバーサーバーで実行した出力で、Kerberos／NTLM 認証数や KDC 要求（メンバーサーバーのため KDC 系は `0`）、Schannel セッション キャッシュ数が並びます。名前文字列中に `Security` を含まないため `*Security*` の検索には出ませんが、LSA の名前・SID 照会の過多やメンバー端末のキャッシュ ヒット・分離名送信（`Isolated Names Outbound Requests/sec` など）を調べるときは、手順 1 のようにセット名 `'LSA Lookups'` を直接指定して取得します[[17]](#ch36-ref-17)。

<a id="ch36-observations" name="ch36-observations"></a>

### 2.7 状態の確認に使う値とコマンド

SID の調査で確認する主な値とコマンド、対応する節を次の表にまとめます。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| ACL 上の `Account Unknown` と SID | 名前が解決できない状態でも、ACE が参照する SID は残る | [画面36-5](#ch36-screen-verify-31-01) | [2.1節](#ch36-sid-based-access)、[4.2.1節](#ch36-screen-verify-31-01-section) |
| 移行先の `SID` と `SIDHistory` | 現在の主体の SID と、移行前から引き継いだ SID の違い | [画面36-7a](#ch36-screen-verify-31-03-a) | [2.4.1節](#ch36-sid-history-3c6a957)、[4.3.1節](#ch36-screen-verify-31-03-a-section) |
| `AccountDomainSid` と `DomainSID` | アカウント SID のドメイン部分と、発行元と考えられるドメインを照合する値 | `Get-ADUser` と `Get-ADDomain` | [4.7節](#ch36-sid-diagnosis) |
| `Group used for deny only` | トークン内で、拒否の ACE との判定にだけ使うグループ SID の属性 | `whoami /groups` | [4.7節](#ch36-sid-diagnosis) |

<a id="ch36-details" name="ch36-details"></a>

## 3. 詳細：SID のバイナリー構造・主要 RID・制約とパラメータ

<a id="ch36-sid-encoding" name="ch36-sid-encoding"></a>

### 3.1 バイナリー構造と文字列表現

前提：[2.1 名前ではなく SID を使う理由](#ch36-sid-based-access)、[2.3 SID、GUID、名前、DN の比較](#ch36-identity-comparison)

SID は可変長のバイナリー構造として ACL やトークンに格納され、管理ツールでは文字列表現へ変換して表示します。文字列で書いた SID の各部分が何を表すかを[図36-8](#figure-36-security-identifiers-01)で確認します。

<a id="figure-36-security-identifiers-01" name="figure-36-security-identifiers-01"></a>

![図36-8 SID の文字列の読み方](../images/36-security-identifiers-01.png)

**図36-8**　SID の文字列の読み方

[図36-8](#figure-36-security-identifiers-01)の構造では、`S-1-5-21-120000001-220000002-320000003-1107` という SID は先頭から印（`S`）、版（`1`）、識別子機関（`5`）、サブオーソリティ（`21`）、ドメインの識別値、そして末尾の RID で構成されます。ドメインの識別値がどのドメインのセキュリティプリンシパルかを示し、末尾の RID がそのドメイン内で個々のアカウントを区別します。ただし、`S-1-5-18` のようにサブオーソリティが 1つだけの SID はドメインと RID には分けられません。

通常目にする `S-1-5-21-...` は、表示するときに `ConvertSidToStringSid` で文字列にした結果で、`ConvertStringSidToSid` でバイナリーに戻せます[[6]](#ch36-ref-6)。API には SID を検証・比較・文字列変換するものがあり、アクセス チェックは SID の意味に従って行います[[2]](#ch36-ref-2)[[3]](#ch36-ref-3)。

<a id="ch36-sid-encoding-db132d6" name="ch36-sid-encoding-db132d6"></a>

#### 3.1.1 フィールド

バイナリー形式の SID を構成する各フィールドの意味は次のとおりです。

| フィールド | 基本的な意味 |
|---|---|
| Revision | SID 構造のリビジョン。1（0x01）でなければならない[[7]](#ch36-ref-7) |
| SubAuthorityCount | 続くサブオーソリティの数。最大 15[[7]](#ch36-ref-7) |
| IdentifierAuthority | 最上位の識別子機関を識別する 6バイトの値。NT Authority は `{0,0,0,0,0,5}`[[7]](#ch36-ref-7) |
| SubAuthority 配列 | 各 32ビットの値。SID の系統により意味が異なる |

公開 Win32 の SID 構造では、先頭のリビジョンとサブオーソリティ数が各 1バイト、続く識別子機関が 6バイトで、その後ろに 32ビット整数のサブオーソリティ配列が並びます[[7]](#ch36-ref-7)。識別子機関はビッグエンディアン配置（NT Authority の `5` は 6バイト目）であるのに対し、各サブオーソリティはリトルエンディアン配置（`21` は `15-00-00-00`、RID `1107` は `53-04-00-00`）で格納されます[[7]](#ch36-ref-7)。したがって、サブオーソリティが `n` 個の SID のバイナリー長は `8 + 4 × n` バイトになり、`S-1-5-18`（`n = 1`）なら `12` バイト、`S-1-5-32-544`（`n = 2`）なら `16` バイト、ドメイン ユーザー（`n = 5`）なら `28` バイトになります。任意の SID のバイト列と各フィールドを PowerShell で確かめる手順は[4.7節](#ch36-sid-diagnosis)にあります（文字列を独自に分割・連結せず、必ず API や `SecurityIdentifier` 型で変換・検証してください[[6]](#ch36-ref-6)）。

文字列表現の `S-1-5-21-…` とバイナリー構造の対応を[図36-9](#figure-36-security-identifiers-08)に示します。

<a id="figure-36-security-identifiers-08" name="figure-36-security-identifiers-08"></a>

![図36-9 SID のバイナリー構造](../images/36-security-identifiers-08.png)

**図36-9**　SID のバイナリー構造

[図36-9](#figure-36-security-identifiers-08)から分かるとおり、バイナリーの SID は先頭の Revision と SubAuthorityCount、続く 6バイトの IdentifierAuthority までが固定の 8バイトで、どの SID でも同じ並びになります。その後ろに 4バイト単位のサブオーソリティが n 個並び、最後の値が RID です。そのため全体の長さは 8 + 4 × n バイトとなり、n が 5 のこの例では 28バイトになります。

文字列表現は `S-Revision-Authority-SubAuthority1-...` の形です。先頭の S は SID の印、1 は版（リビジョン）、次の数は識別子機関を示します。たとえば `S-1-5-32-544` は Builtin の Administrators を表す SID です。リビジョン `1`、識別子機関 `5`（`SECURITY_NT_AUTHORITY`）、第1サブオーソリティ `32`（`SECURITY_BUILTIN_DOMAIN_RID`）、第2サブオーソリティ `544`（`DOMAIN_ALIAS_RID_ADMINS`）から成ります[[6]](#ch36-ref-6)。このように `S-1-5-32` は各コンピューターにある Builtin のドメインを表し、`S-1-5-18` のようにサブオーソリティが 1つだけの既知 SID もあります。ドメイン SID と RID の組で読めるのはアカウント ドメインの SID（`S-1-5-21-…`）に限られるため、すべての SID を一律にその式へ当てはめることはできません。識別子機関は 5 以外にもあり、`S-1-16-…`（16 は整合性レベル）、`S-1-15-…`（15 はアプリケーション パッケージ）、`S-1-3-…`（3 は Creator）などがあります[[8]](#ch36-ref-8)。整合性レベルやアプリケーション パッケージの SID は[2.5.5節](#ch36-well-known-sids-682e00d)のとおりトークンへ入り、Creator 系は ACL のプレースホルダーとして機能します（[3.2節](#ch36-acl-placeholders)）。

<a id="ch36-sid-encoding-9805ca2" name="ch36-sid-encoding-9805ca2"></a>

#### 3.1.2 ドメインアカウントの場合

次の SID は例で、実在のドメインの識別子ではありません。

`S-1-5-21-120000001-220000002-320000003-1107`

この SID では、`S-1-5-21-120000001-220000002-320000003` がアカウント ドメインを識別し、末尾の `1107` がそのドメイン内の RID です。別ドメインのアカウントが同じ RID `1107` を持っても、ドメイン部分が違えば別 SID になります。RID の数値だけでユーザーを見分けてはいけません。

ローカル SAM のアカウントでも、同種の機械固有のアカウント ドメイン SID と RID を組み合わせます。ローカル `PC-A\user1` と `PC-B\user1` は名前が同じでも別 SID です。ファイルを別のコンピューターへ移したときに ACL が未解決 SID として残るのは、その SID の主体が、移動先のコンピューターの SAM に存在しないためです。

<a id="ch36-sid-encoding-eee985d" name="ch36-sid-encoding-eee985d"></a>

#### 3.1.3 既知 SID の場合

既知 SID は OS が定義する共通の意味を持ちます。`S-1-5-18` は LocalSystem、`S-1-5-11` は Authenticated Users、`S-1-16-8192` は中整合性レベルを表します。末尾の `18` や `8192` を普通のユーザー作成用 RID プールから割り当てたわけではありません。

既知の SID の値は、どの OS でも同じです[[2]](#ch36-ref-2)。そのため各コンピューターに同じ `S-1-5-32-544` があります。一方、ドメインやローカルのアカウントの SID は、発行元の中で一度しか使われません[[2]](#ch36-ref-2)[[3]](#ch36-ref-3)。つまり、アカウント SID には主体を一意に区別する役割があり、既知 SID には共通の意味を表す役割があります。同じ既知 SID でも、どのコンピューターのトークンとセキュリティポリシーで評価されるかによって、指す対象が変わります。たとえば `S-1-5-32-544` は、評価するコンピューターの Administrators を指します。

<a id="ch36-acl-placeholders" name="ch36-acl-placeholders"></a>

### 3.2 ACL のプレースホルダー

前提：[2.5 特殊な主体を表す SID](#ch36-well-known-sids)

`S-1-3-0` の Creator Owner と `S-1-3-1` の Creator Group は、継承 ACE で使うプレースホルダーです。親オブジェクトの ACL にあるこれらの SID は、子オブジェクトの作成・継承時に OS（または AD DS）が対応する所有者やプライマリ グループの SID に置き換えて適用します。Creator Owner は、利用者が加入する通常のグループではありません[[1]](#ch36-ref-1)[[2]](#ch36-ref-2)。

`S-1-5-10` の Principal Self は AD オブジェクトに関する ACE で、対象オブジェクトが表す主体自身を意味します。ユーザー A のオブジェクトの SELF と、ユーザー B のオブジェクトの SELF は、同じプレースホルダー文字列でも、評価対象の主体が異なります。

この区別がないと「SELF にパスワード変更を許可したので、どのユーザーも他人のパスワードを変えられる」という誤解が生じます。AD DS のアクセス チェックは、対象オブジェクト自身が表す SID に加えて、要求された拡張権利、拒否 ACE、認証状態などをあわせて評価します。SELF と Creator Owner も同じではありません。前者は対象が表すセキュリティプリンシパル、後者は所有者に関する継承の意味をもちます。

実機で確かめる：[4.6 新規作成ファイルの所有者と Creator Owner 継承を確認する](#ch36-observe-creator-owner-sid-replace)

<a id="ch36-domain-and-builtin-rids" name="ch36-domain-and-builtin-rids"></a>

### 3.3 ドメインと Builtin の主要 RID

前提：[2.2 発行と RID 割り当て](#ch36-rid-allocation)、[2.5 特殊な主体を表す SID](#ch36-well-known-sids)

以下の表は識別に役立つ代表例であり、現行すべての既定グループと権利の完全一覧ではありません。名前は言語や改名により変わり得るため、SID の系統（`S-1-5-21-…` や `S-1-5-32-…` など）と RID で見分けます。

| アカウント ドメイン SID の末尾 | 代表的な主体 |
|---|---|
| 500 | Administrator |
| 501 | Guest |
| 502 | krbtgt |
| 512 | Domain Admins |
| 513 | Domain Users |
| 514 | Domain Guests |
| 515 | Domain Computers |
| 516 | Domain Controllers |
| 517 | Cert Publishers |
| 518 | フォレストルートの Schema Admins |
| 519 | フォレストルートの Enterprise Admins |
| 520 | [Group Policy](../GLOSSARY.md#term-group-policy) Creator Owners |
| 521 | Read-only Domain Controllers |
| 525 | [Protected Users](../GLOSSARY.md#term-protected-users) |
| 526／527 | Key Admins／Enterprise Key Admins |

518・519・527 のグループは、フォレスト ルート ドメインにだけあります。末尾が `519` の SID を見ただけで、Enterprise Admins と判断してはいけません。フォレスト ルート ドメインの SID かどうかを、ドメイン部分を含む完全な SID で確かめてください[[2]](#ch36-ref-2)。

どのコンピューターでも同じ値を持つ代表的な Builtin グループの SID は次のとおりです。548（Account Operators）、549（Server Operators）、550（Print Operators）は、DC にだけ存在するグループです。

| Builtin SID | 代表的なグループ |
|---|---|
| S-1-5-32-544 | Administrators |
| S-1-5-32-545 | Users |
| S-1-5-32-546 | Guests |
| S-1-5-32-548 | Account Operators |
| S-1-5-32-549 | Server Operators |
| S-1-5-32-550 | Print Operators |
| S-1-5-32-551 | Backup Operators |
| S-1-5-32-552 | Replicator |
| S-1-5-32-554 | Pre-Windows 2000 Compatible Access |
| S-1-5-32-555 | Remote Desktop Users |
| S-1-5-32-556 | Network Configuration Operators |
| S-1-5-32-558／559 | Performance Monitor Users／Performance Log Users |
| S-1-5-32-560 | Windows Authorization Access Group |
| S-1-5-32-580 | Remote Management Users |

同じ Builtin の Administrators の SID（`S-1-5-32-544`）でも、指す対象はコンピューターの種類で異なります。DC では、Builtin のグループは AD の `CN=Builtin,DC=<ドメイン>` にあり、ドメインの Administrators はそのドメインのすべての DC へのアクセスを制御します[[15]](#ch36-ref-15)。メンバーサーバーやクライアントの Administrators は、それぞれのコンピューターのローカルのグループです。同じ SID でも、DC ではドメインの Builtin グループ、メンバーサーバーではそのサーバーのグループを指します（[画面36-8a](#ch36-screen-verify-31-04-a)・[画面36-8b](#ch36-screen-verify-31-04-b)でどちらも `BUILTIN\Administrators` と表示されるのはこのためです）。メンバー一覧と実効ポリシーも各コンピューターで異なるので、名前や既知 SID が同じだからといって、A のローカル管理者を B もそのまま認める、という意味にはなりません。

同じ Builtin SID が評価先のコンピューターによって別のグループを指す様子を[図36-10](#figure-36-security-identifiers-07)に示します。

<a id="figure-36-security-identifiers-07" name="figure-36-security-identifiers-07"></a>

![図36-10 同じ SID でも評価するコンピューターで指す対象が変わる](../images/36-security-identifiers-07.png)

**図36-10**　同じ SID でも評価するコンピューターで指す対象が変わる

[図36-10](#figure-36-security-identifiers-07)のように、`S-1-5-32-544` という値自体はどのコンピューターでも同一ですが、その SID が指す実体のグループは評価するコンピューターによって変わります。DC 上ではドメインの Builtin Administrators を指してドメイン内の全 DC へのアクセスを制御するのに対し、メンバーサーバーやクライアント上ではそれぞれの端末のローカル Administrators を指し、所属メンバーも実効ポリシーもコンピューターごとに独立しています。

<a id="ch36-claims-and-sids" name="ch36-claims-and-sids"></a>

### 3.4 クレームとの関係

前提：[2.4 SIDHistory](#ch36-sid-history)、[2.5 特殊な主体を表す SID](#ch36-well-known-sids)

クレームは、「部門」「デバイスの状態」などの属性と値を認可に提供する機構です。SID が誰であるかを表すのに対し、クレームはその主体の属性を表します。現行 Windows ではユーザー クレーム、デバイス クレーム、複合 ID、条件付き ACE、中央アクセス ポリシーなどが関係することがあります。SID によるグループ判定に加え、これらの情報が実効アクセスを制限し得ます[[2]](#ch36-ref-2)。

たとえば「人事グループ SID があり、かつ必要な部門クレームをもつ」といった条件なら、グループ所属だけで許可の結論は出せません。SIDHistory を移しただけで旧環境の全クレームも再現されるとは限りません。逆に、クレームにユーザー名が載っていても、アカウント SID を指定した通常の ACE の判定は、それとは別に行われます。

クレームや SID の値は信頼された認証・認可情報として発行・検証される必要があります。クロスフォレストでは許可する情報を変換・フィルタリングする境界があります（[第29章 3.1.5節](29-trusts.md#ch29-pac-and-sid-filtering-54835a6)）。そのため Windows のクレーム認可は、クライアントが自己申告した任意の属性値をそのまま受け入れる方式を採らず、KDC などが発行・署名した認可情報だけを使います。自己申告の値をそのまま認可に使うと、任意の権限を名乗れてしまうためです。

実機で確かめる：[第37章 4.6.1 department のクレームの種類を作る](37-access-tokens.md#ch37-screen-verify-32-05-a-section)

<a id="ch36-sid-protection" name="ch36-sid-protection"></a>

### 3.5 セキュリティ上の制約

前提：[2.1 名前ではなく SID を使う理由](#ch36-sid-based-access)、[2.4 SIDHistory](#ch36-sid-history)

SID はアクセス制御の判定にそのまま使われるので、SID の正確性を守るには、アカウントの作成・削除、SIDHistory、グループ所属、トークン操作、DC の復元をまとめて保護する必要があります。SID の値を知られても認証や権限の取得はできませんが（[2.1節](#ch36-sid-based-access)）、その SID を持つ信頼されたトークンを誰が作れるかは守る必要があります。管理者が主体の資格情報や認可情報を操作できれば、同じ SID を持つトークンを作る経路が生じます。

バックアップとドメイン一意性の保護も欠かせません。DC のデータベースや鍵、トークンの生成に必要な秘密が盗まれると、SID の一覧が正しいだけでは不正な認証・認可情報を防げません。Kerberos の特権属性証明書（PAC）の署名（[第31章](31-kerberos.md#ch31-pac-enforcement-and-filtering)）、チケットの検証、信頼境界のフィルタリングは、この識別子に対する信頼を守る別の層です。また、同じドメインのインスタンスは常に 1つに保つ必要があり、DC を複製・分割・コピーして同じドメイン SID を持つ 2つ目のドメインを作ることや、ドメイン名を変えた同じドメイン SID 同士で信頼関係を結ぶことはサポート対象外です[[20]](#ch36-ref-20)。事業分割などで資産を引き取るときのサポート対象の方法は、フォレスト全体の引き取りか、新しいドメインへの移行に限られます[[20]](#ch36-ref-20)。

トークンを複製したり制限したりする API は既存トークンの権限を絞るための仕組みであり、通常アプリケーションが `AdjustTokenGroups` で AD の管理者 SID を新たに付け足す用途には使えません。既存 SID の状態変更にも制約があり、`AdjustTokenGroups` で操作できるのは許可側グループの有効／無効の切り替えに限られます。一度 `deny-only` 属性が付いた SID は属性を外して許可 SID へ戻すことができません[[13]](#ch36-ref-13)。トークン操作 API の制約は権限縮小の原則に基づいています（[第37章 3.2.2節](37-access-tokens.md#ch37-token-api-7fd508a)）。

<a id="ch36-version-differences" name="ch36-version-differences"></a>

### 3.6 現行のバージョンと歴史的背景

前提：[2.1 名前ではなく SID を使う理由](#ch36-sid-based-access)、[2.5 特殊な主体を表す SID](#ch36-well-known-sids)

SID の基本構造と SID で判定する ACL の仕組みは、Windows Server 2025 でも引き継がれています。ユーザーの SID は、引き続き Windows のアクセス制御に使われています。[Entra ID](../GLOSSARY.md#term-entra-id) のオブジェクト ID、アプリケーションのサブジェクト、Windows トークンの SID はそれぞれ異なる識別体系に属するため、値の形式や名称が似ているだけで同一視すると別の主体へ誤って権限を付与したり必要な権限を見落としたりする原因になります。

NT 4.0 混在モード、POSIX サブシステム専用の用途、以前の Terminal Server 互換モード、Support_388945a0、旧 IIS 匿名アカウントは、参考資料 [1]（Windows Server 2003 の資料）に出てくる構成です[[1]](#ch36-ref-1)。現行の Windows Server での Enterprise Admins の所属先、Guest の有効状態、Everyone と匿名の関係は、対象バージョンと実際の設定で確認してください。Everyone と匿名の既定の関係が変わった経緯は[2.5.1節](#ch36-well-known-sids-749e443)にあります[[9]](#ch36-ref-9)。

証明書マッピング、PAC 検証、委任された管理サービスアカウント（[dMSA](../GLOSSARY.md#term-dmsa)）といった機能が加わっても、SID と鍵の役割分担は変わりません。SID は「誰か」、資格情報は「その主体として認証できるか」、トークンは「この実行でどの SID と特権を使うか」、ACL は「どの操作を許すか」を表します。この4つの層の関係を[図36-11](#figure-36-security-identifiers-09)に示します。新機能も、どの層が変わるかを見れば、従来のアクセス制御モデルに位置付けられます。

<a id="figure-36-security-identifiers-09" name="figure-36-security-identifiers-09"></a>

![図36-11 アクセス制御の4つの層](../images/36-security-identifiers-09.png)

**図36-11**　アクセス制御の4つの層

[図36-11](#figure-36-security-identifiers-09)のとおり、アクセス制御は、「誰か」を表す SID、「本人確認できるか」を示す資格情報、ログオン時に作られるトークン、対象のリソースに付く ACL の 4つで決まります。認証に成功してトークンに SID が含まれていても、対象リソースの ACL がその SID を許可していなければ操作は認められません。

<a id="ch36-values-and-limits" name="ch36-values-and-limits"></a>

### 3.7 設定値・既定値・上限の一覧

この章で扱った SID・RID・名前解決キャッシュの主な設定値、既定値、上限を一覧にします。

| 項目 | 値・既定 | 説明の節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| SID バイナリー構造の `Revision`／`SubAuthorityCount` | `Revision = 1`（`0x01`）、`SubAuthorityCount` 最大 `15`（バイト長は `8 + 4 × n` バイト） | [3.1.1節](#ch36-sid-encoding-db132d6) | [4.7節](#ch36-sid-diagnosis) |
| DC ごとの RID ブロック割り当てサイズ | 既定 `500`（`RID Block Size` で変更可能、Windows Server 2012 以降の上限は `15,000`） | [2.2.3節](#ch36-rid-allocation-22a85bc) | [4.7節](#ch36-sid-diagnosis) |
| ドメイン全体で発行可能な RID 空間 | 既定 `2^30`（約10億。Windows Server 2012 以降は 31ビット目解放で約20億へ拡張可能） | [2.2.3節](#ch36-rid-allocation-22a85bc) | [4.7節](#ch36-sid-diagnosis) |
| RID の上限の保護と警告（Windows Server 2012 以降） | グローバル RID 空間の残りが 10% で RID マスターが新しいプールの割り当てを止める（`16657`）。手前の DC の警告は `16656`、消費の節目の警告は `16658` | [2.2.3節](#ch36-rid-allocation-22a85bc) | — |
| VM スナップショット復元による RID プール破棄イベント | System ログ イベント `16654` | [2.2.2節](#ch36-rid-allocation-823d060) | — |
| `sIDHistory` 追加・SID フィルタリングの監査イベント | Security ログ イベント `4765`／`4766`（`sIDHistory` 追加の成功・失敗）、`4675`（信頼境界での SID 除外） | [2.4.1節](#ch36-sid-history-3c6a957) | [2.4.4節](#ch36-observe-sidhistory-trust-filter) |
| ローカル アカウントのネットワーク ログオン拒否用 SID | `S-1-5-113`（Local account）、`S-1-5-114`（Local account and member of Administrators group） | [2.5.1節](#ch36-well-known-sids-749e443) | [4.4.1節](#ch36-screen-verify-31-04-a-section) |
| サービス SID の種別（`SERVICE_SID_TYPE`） | `0`（NONE）、`1`（UNRESTRICTED）、`3`（RESTRICTED） | [2.5.4節](#ch36-well-known-sids-5edb51e) | [4.4.1節](#ch36-screen-verify-31-04-a-section)、[2.5.7節](#ch36-observe-service-sid-types) |
| 強制整合性レベル（MIC）の代表的な RID | `4096`（Low）、`8192`（Medium）、`12288`（High）、`16384`（System） | [2.5.5節](#ch36-well-known-sids-682e00d) | [4.4.1節](#ch36-screen-verify-31-04-a-section) |
| LSA 名前キャッシュ（メンバー端末、`Control\Lsa`） | `LsaLookupCacheMaxSize` 既定 `4,096`（Windows Server 2019 以降。それ以前の版は `128`。`0` で無効）、`LsaLookupCacheExpireTime` 既定 `10,080` 分（7日）、`LsaLookupCacheRefreshTime` 既定 `10` 分 | [2.6節](#ch36-sid-name-resolution) | [2.6.1節](#ch36-observe-lsa-counters) |
| ネガティブ分離名キャッシュ（メンバー端末） | 最大 `8,000` 件、保持期間 `2` 時間（構成不可） | [2.6節](#ch36-sid-name-resolution) | [2.6.1節](#ch36-observe-lsa-counters) |

出典は、各行の説明の節に示した参照番号のとおりです。

<a id="ch36-hands-on" name="ch36-hands-on"></a>

## 4. 実機で確かめる：SID の不変性・解決・SIDHistory・特殊 SID の動作と設定による違い

<a id="ch36-ho-tools" name="ch36-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

[4.3節](#ch36-observe-sid-history)の移行前後の比較では、`contoso.net`（DC：`fdc01.contoso.net`）を移行元、`ad.example.com` を移行先としています。SID に関係する症状を機能横断で切り分けるときは、[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)の症状の表を使います。

本章でアカウントやフォルダーの状態を変える確認手順と、元に戻す方法は次のとおりです。

| 節・操作 | 変わること | 戻し方と確認 |
|---|---|---|
| [4.2.1節](#ch36-screen-verify-31-01-section) 検証用ユーザーの改名・削除・再作成と検証用フォルダーの ACL 変更 | 検証用 OU に一時ユーザーが作られて削除・再作成され、検証用フォルダー `C:\Data\Projects` に未解決 SID の ACE が残ります。 | 必ず検証専用のユーザーとフォルダーで試し、確認後に `Remove-ADUser` と `Remove-Item -Recurse -Force` で両方を削除します（本番アカウントを誤削除した場合は再作成せず[第27章 2.2節](27-recovery-recycle-bin.md#ch27-recycle-bin-enablement)・[4.8節](27-recovery-recycle-bin.md#ch27-observe-recreate-conflict)の Recycle Bin 復元を使います）。 |
| [4.5.1節](#ch36-screen-verify-31-05-a-section) メンバーサーバーでの検証用ローカル ユーザー作成 | メンバーサーバーのローカル SAM にドメインと同名の `user1` が作られ、修飾なしの名前解決先がローカル側へ変わります。 | 確認後に `Remove-LocalUser -Name 'user1'` で検証用ローカル ユーザーを削除します。 |
| [4.6節](#ch36-observe-creator-owner-sid-replace) 検証用一時フォルダーとファイルの作成 | `$env:TEMP` 配下に検証用サブフォルダーとファイルが一時作成されます。 | `finally` ブロックの `Remove-Item -Recurse -Force` で検証用フォルダーごと削除します。 |

第4部で作成・使用する試験用オブジェクトの一覧は次のとおりです。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `TempSidTest`、`pjones`（改名後 `paul.jones`）、`C:\Data\Projects` | 一時 OU、ドメイン ユーザー、検証用フォルダー | 4.2.1節で作成・改名・再作成・ACL 確認 | 4.2.1節の末尾で削除 |
| `user1`（ローカル） | ローカル ユーザー | 4.5.1節でメンバーサーバー上に作成・解決比較 | 4.5.1節の末尾で削除 |
| `$env:TEMP\creator-owner-test` | 一時フォルダー・ファイル | 4.6節で作成・所有者確認 | 4.6節の末尾で削除 |

第2〜3部の仕組みと第4部の確認節の対応は次のとおりです。

| 第2〜3部の主題 | 対応する第4部の節 |
| --- | --- |
| [2.1節](#ch36-sid-based-access) | [4.2節](#ch36-observe-sid-based-access)（同じ名前での再作成と ACL の SID） |
| [2.2節](#ch36-rid-allocation)、[2.3節](#ch36-identity-comparison)、[3.1節](#ch36-sid-encoding) | [4.7節](#ch36-sid-diagnosis)（トークン・ディレクトリ SID と RID プール） |
| [2.4節](#ch36-sid-history) | [4.3節](#ch36-observe-sid-history)（移行前後の SID と SIDHistory） |
| [2.5節](#ch36-well-known-sids) | [4.4節](#ch36-observe-well-known-sids)（既知 SID とサービス SID の名前） |
| [2.6節](#ch36-sid-name-resolution) | [4.5節](#ch36-observe-sid-name-resolution)（ローカルとドメインの同名解決） |
| [3.2節](#ch36-acl-placeholders) | [4.6節](#ch36-observe-creator-owner-sid-replace)（新規作成ファイルの所有者と Creator Owner 継承） |

<a id="ch36-observe-sid-based-access" name="ch36-observe-sid-based-access"></a>

### 4.2 同名で再作成したアカウントと ACL の SID を確認する

ACL に残る SID と、同じ名前で作り直したアカウントの SID は別物です。改名、削除、再作成の各段階で、ACE の表示とアクセス結果がどう変わるかを、[2.1節](#ch36-sid-based-access)の仕組みに沿って確かめます。

<a id="ch36-screen-verify-31-01-section" name="ch36-screen-verify-31-01-section"></a>

#### 4.2.1 削除したアカウントの ACE（Account Unknown と表示される）

> [!WARNING]
> 同名のアカウントを作り直しても SID は戻らず、元の ACE は新しいアカウントには適用されません。必ず検証専用のアカウントとフォルダーだけで試してください。誤削除した本番アカウントを元の SID のまま回復するときは、再作成ではなく、条件を満たす場合の Recycle Bin からの復元など、[第27章 2.2節](27-recovery-recycle-bin.md#ch27-recycle-bin-enablement)・[4.8節](27-recovery-recycle-bin.md#ch27-observe-recreate-conflict)の方法を使ってください。

ドメインコントローラー（`dc01`）の管理者 PowerShell で、検証用ユーザー `pjones` を作って検証用フォルダー `C:\Data\Projects` に読み取り ACE を付けます。続けて、[2.1節](#ch36-sid-based-access)で説明した `paul.jones` への改名、削除、同名の `paul.jones` での再作成を順に試します（メンバーサーバー上で実行する場合は、[2.6節](#ch36-sid-name-resolution)の LSA 名前キャッシュに `AD\pjones` が残るため、改名・削除の直後も旧名が表示されることがあります）。

```powershell
$domainDn = (Get-ADDomain -Server 'dc01.ad.example.com').DistinguishedName
$ou = "OU=TempSidTest,$domainDn"
New-ADOrganizationalUnit -Name 'TempSidTest' -Path $domainDn -Server 'dc01.ad.example.com' -ProtectedFromAccidentalDeletion $false
$pw = ConvertTo-SecureString -String ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'pjones' -SamAccountName 'pjones' -Path $ou -Server 'dc01.ad.example.com' -AccountPassword $pw -Enabled $true
New-Item -ItemType Directory -Path 'C:\Data\Projects' -Force | Out-Null
icacls 'C:\Data\Projects' /inheritance:r /grant 'BUILTIN\Administrators:(OI)(CI)F' 'AD\pjones:(OI)(CI)R'

# 改名 → 削除 → 同名で再作成し、各段階の SID と icacls 表示を確認
Set-ADUser -Identity 'pjones' -SamAccountName 'paul.jones' -Server 'dc01.ad.example.com'
icacls 'C:\Data\Projects'
Remove-ADUser -Identity 'paul.jones' -Server 'dc01.ad.example.com' -Confirm:$false
icacls 'C:\Data\Projects'
New-ADUser -Name 'paul.jones' -SamAccountName 'paul.jones' -Path $ou -Server 'dc01.ad.example.com' -AccountPassword $pw -Enabled $true
Get-ADUser -Identity 'paul.jones' -Server 'dc01.ad.example.com' | Select-Object SamAccountName,SID
icacls 'C:\Data\Projects'
```

<a id="ch36-screen-verify-31-01" name="ch36-screen-verify-31-01"></a>

![画面36-5 削除したアカウントの ACE（Account Unknown と表示される）](../images/captures/VERIFY-36-01.png)

**画面36-5**　削除したアカウントの ACE（Account Unknown と表示される）

<a id="ch36-screen-verify-31-01-b" name="ch36-screen-verify-31-01-b"></a>

![画面36-6 作り直したアカウントの実効アクセス（すべて拒否）](../images/captures/VERIFY-36-01-b.png)

**画面36-6**　作り直したアカウントの実効アクセス（すべて拒否）

再作成まで進めた状態で、エクスプローラーから `C:\Data\Projects` のプロパティを開き、`Security`（セキュリティ）タブの `Advanced`（詳細設定）を選ぶと、[画面36-5](#ch36-screen-verify-31-01)のようになります。`Permissions`（アクセス許可）タブには、`Administrators` の Full control と、`Account Unknown(S-1-5-21-…)` の Read が並びます。削除したアカウントの ACE は ACL から消えたわけではなく、旧 SID と許可の内容を保ったまま残り、GUI では `Account Unknown`（不明なアカウント）と SID で表示されます。同じダイアログの `Effective Access`（有効なアクセス）タブで作り直した `paul.jones` を選び、`View effective access`（有効なアクセスの表示）を押します。すると[画面36-6](#ch36-screen-verify-31-01-b)のように、`Read attributes`（属性の読み取り）や `List folder / read data`（フォルダーの一覧／データの読み取り）を含むすべての項目が拒否（赤い ×）になり、`Access limited by`（アクセス制限の要因）は `File Permissions` となります。古い ACE が残っていても、作り直したアカウントは別の RID（別の SID）を持つため、旧 SID の許可は一致しません。

エクスプローラーでの確認を終えたら、次のコマンドを実行して検証用ユーザー・一時 OU・検証用フォルダーを削除してください。

```powershell
$domainDn = (Get-ADDomain -Server 'dc01.ad.example.com').DistinguishedName
$ou = "OU=TempSidTest,$domainDn"
Remove-ADUser -Identity 'paul.jones' -Server 'dc01.ad.example.com' -Confirm:$false -ErrorAction SilentlyContinue
Remove-ADUser -Identity 'pjones' -Server 'dc01.ad.example.com' -Confirm:$false -ErrorAction SilentlyContinue
Remove-ADOrganizationalUnit -Identity $ou -Server 'dc01.ad.example.com' -Recursive -Confirm:$false -ErrorAction SilentlyContinue
Remove-Item -Path 'C:\Data\Projects' -Recurse -Force -ErrorAction SilentlyContinue
if ((Test-Path 'C:\Data') -and -not (Get-ChildItem -Path 'C:\Data' -Force)) { Remove-Item -Path 'C:\Data' -Force }
```

各段階でのアカウント SID・ACL の表示・実効アクセスの変化をまとめると次のとおりです。

| 操作の段階 | アカウントの SID | `C:\Data\Projects` の ACE 表示 | フォルダー読み取りの実効アクセス |
| --- | --- | --- | --- |
| 1. `pjones` 作成＋読み取り許可 | `S-1-5-21-…-1284`（例） | `AD\pjones`（Read） | **許可**（トークン SID と ACE の SID が一致） |
| 2. `paul.jones` へ改名 | 同じ `…-1284` のまま | `AD\paul.jones`（Read）へ自動反映 | **許可のまま**（SID が変わらないため） |
| 3. `paul.jones` を削除 | 対象アカウントなし | `Account Unknown(S-1-5-21-…-1284)`（[画面36-5](#ch36-screen-verify-31-01)） | 該当主体なし（ACE 自体は消えず残る） |
| 4. 同名 `paul.jones` を作り直し | 新しい `S-1-5-21-…-1285` | `Account Unknown(…-1284)` のまま | **すべて拒否**（[画面36-6](#ch36-screen-verify-31-01-b)。SID 不一致） |

<a id="ch36-observe-sid-history" name="ch36-observe-sid-history"></a>

### 4.3 移行前後の SID と SIDHistory を確認する

移行先の `sIDHistory` を、移行元のアカウントの SID と照合します。移行後のアクセス判定では、旧 SID が SID フィルタリングで除かれないことが条件です（[2.4節](#ch36-sid-history)）。

<a id="ch36-screen-verify-31-03-a-section" name="ch36-screen-verify-31-03-a-section"></a>

#### 4.3.1 移行先のドメインで読んだ移行済みアカウントの SID と SIDHistory

移行元フォレスト（`contoso.net`）から移行先ドメイン（`ad.example.com`）へ SIDHistory 付きで移行されたユーザー `migrated1` について、[2.4.1節](#ch36-sid-history-3c6a957)のとおり両方の DC を指定して `SID` と `SIDHistory` を比べます。

```powershell
Get-ADUser -Identity 'migrated1' -Server 'dc01.ad.example.com' -Properties sIDHistory |
    Select-Object Name,SID,SIDHistory
Get-ADUser -Identity 'migrated1' -Server 'fdc01.contoso.net' |
    Select-Object Name,SID
```

<a id="ch36-screen-verify-31-03-a" name="ch36-screen-verify-31-03-a"></a>

![画面36-7a 移行先のドメインで読んだ移行済みアカウントの SID と SIDHistory](../images/captures/VERIFY-36-03-a.png)

**画面36-7a**　移行先のドメインで読んだ移行済みアカウントの SID と SIDHistory

<a id="ch36-screen-verify-31-03-b" name="ch36-screen-verify-31-03-b"></a>

![画面36-7b 移行元のドメインで読んだ同じアカウントの SID](../images/captures/VERIFY-36-03-b.png)

**画面36-7b**　移行元のドメインで読んだ同じアカウントの SID

別フォレスト `contoso.net` のユーザー `migrated1` を Active Directory Migration Tool（ADMT）3.2 で SIDHistory を含めて移行した後の、移行先の DC の出力が[画面36-7a](#ch36-screen-verify-31-03-a)、移行元の DC（`fdc01.contoso.net`）の出力が[画面36-7b](#ch36-screen-verify-31-03-b)です。[画面36-7a](#ch36-screen-verify-31-03-a)では、移行先で新たに割り当てられた `SID` の RID が `2605`、`SIDHistory` が `{S-1-5-21-…-5109}` の 1件になっています。`SID` は移行先 `ad.example.com` のドメイン SID を持ち、`SIDHistory` は[画面36-7b](#ch36-screen-verify-31-03-b)の移行元 `contoso.net` の `migrated1` と同じドメイン SID および RID `5109` を持ちます。手元でドメイン部分の違いまで確かめるには、`($u = Get-ADUser 'migrated1' -Properties sIDHistory).SID.AccountDomainSid -eq ($u.SIDHistory | Select-Object -First 1).AccountDomainSid` を実行し、`False` になることを確認します。したがって、移行後の `migrated1` は移行先ドメインの新しい `objectSID` を持ち、移行元の SID は `sIDHistory` に保持されています。ただし、属性に旧 SID があることと、リソース側のトークンに旧 SID が入ることは別であり、後者は信頼の SID フィルタリング設定で決まります（[2.4.4節](#ch36-observe-sidhistory-trust-filter)、[第29章 3.1.3節](29-trusts.md#ch29-pac-and-sid-filtering-60407b3)）。

<a id="ch36-observe-well-known-sids" name="ch36-observe-well-known-sids"></a>

### 4.4 既知の SID とサービス SID の名前を確認する

同じ既知の SID がメンバーサーバーと DC でどの名前になるかを比較し、サービス名に対応する SID も確認します。各 SID の意味は[2.5節](#ch36-well-known-sids)にあります。

<a id="ch36-screen-verify-31-04-a-section" name="ch36-screen-verify-31-04-a-section"></a>

#### 4.4.1 メンバーサーバーで既知の SID を名前に解決した結果

メンバーサーバーと DC の双方で、[2.5.1節](#ch36-well-known-sids-749e443)の代表的な 17個の既知 SID を `SecurityIdentifier.Translate` で名前に解決し、あわせて[2.5.4節](#ch36-well-known-sids-5edb51e)の `sc.exe showsid` でサービス SID を確認します。

```powershell
$ids = 'S-1-1-0','S-1-5-7','S-1-5-11','S-1-5-2','S-1-5-4','S-1-5-14','S-1-5-3','S-1-5-6',
       'S-1-5-9','S-1-5-18','S-1-5-19','S-1-5-20','S-1-5-32-544','S-1-16-8192',
       'S-1-3-0','S-1-3-1','S-1-5-10'
$ids | ForEach-Object {
    [pscustomobject]@{
        SID  = $_
        Name = ([Security.Principal.SecurityIdentifier]$_).Translate([Security.Principal.NTAccount]).Value
    }
}
sc.exe showsid TrustedInstaller
```

<a id="ch36-screen-verify-31-04-a" name="ch36-screen-verify-31-04-a"></a>

![画面36-8a メンバーサーバーで既知の SID を名前に解決した結果（S-1-16-8192 は Translate で変換できない）](../images/captures/VERIFY-36-04-a.png)

**画面36-8a**　メンバーサーバーで既知の SID を名前に解決した結果（S-1-16-8192 は Translate で変換できない）

<a id="ch36-screen-verify-31-04-b" name="ch36-screen-verify-31-04-b"></a>

![画面36-8b DC で同じ SID を解決した結果](../images/captures/VERIFY-36-04-b.png)

**画面36-8b**　DC で同じ SID を解決した結果

<a id="ch36-screen-verify-31-04-c" name="ch36-screen-verify-31-04-c"></a>

![画面36-8c TrustedInstaller のサービス SID](../images/captures/VERIFY-36-04-c.png)

**画面36-8c**　TrustedInstaller のサービス SID

17個の既知の SID を `SecurityIdentifier.Translate` で名前に解決すると、メンバーサーバーでは[画面36-8a](#ch36-screen-verify-31-04-a)、DC では[画面36-8b](#ch36-screen-verify-31-04-b)のようになります。`S-1-1-0` は `Everyone`、`S-1-5-7` は `NT AUTHORITY\ANONYMOUS LOGON`、`S-1-5-11` は `NT AUTHORITY\Authenticated Users` に解決されます。同様に `S-1-5-18` は `NT AUTHORITY\SYSTEM`、`S-1-5-32-544` は `BUILTIN\Administrators` になり、`S-1-3-0`・`S-1-3-1`・`S-1-5-10` も含めて 2台で同じ名前です。ただし `S-1-16-8192`（中整合性レベル）だけは、どちらでも `Translate` が `IdentityNotMappedException`（`Some or all identity references could not be translated.`）となり、`NTAccount` に変換できませんでした。一方、Windows Server 2025 の DC で `LookupAccountSid` を呼ぶと、`S-1-16-4096`・`8192`・`12288`・`16384` は `Mandatory Label\Low／Medium／High／System Mandatory Level`（SID の種類は SidTypeLabel）に解決されます。どの API で引くかで結果が変わります。`whoami /groups` の出力では、この SID は `Mandatory Label\Medium Mandatory Level` として表示されます（[第37章 4.5節](37-access-tokens.md#ch37-observe-uac)の[画面37-12a](37-access-tokens.md#ch37-screen-verify-32-04-a)）。

続いてメンバーサーバーで `sc.exe showsid TrustedInstaller` を実行すると、`SERVICE SID: S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464` と `STATUS: Active` が表示されます。この SID を同じ方法で解決すると `NT SERVICE\TrustedInstaller` になります（[画面36-8c](#ch36-screen-verify-31-04-c)）。サービス SID はサービス名から決定論的に算出され、`NT SERVICE\<サービス名>` に解決できます。

<a id="ch36-observe-sid-name-resolution" name="ch36-observe-sid-name-resolution"></a>

### 4.5 ローカルとドメインの同名アカウントを確認する

同名のアカウントが端末とドメインの両方にある場合、名前に所属先を付けて別々に照会します。[2.6節](#ch36-sid-name-resolution)で説明した名前解決の順序も確かめます。

<a id="ch36-screen-verify-31-05-a-section" name="ch36-screen-verify-31-05-a-section"></a>

#### 4.5.1 メンバーサーバーで名前を SID に解決した結果（ローカルとドメインの user1）

メンバーサーバーにドメイン ユーザーと同名の検証用ローカル ユーザー `user1` を一時作成し、[2.6節](#ch36-sid-name-resolution)の探索順どおりに修飾なしの `user1`、`SRV01\user1`、ドメイン修飾付きの `AD\user1` をそれぞれ SID へ解決します。スクリプト末尾の `finally` ブロックはローカルの `user1` を削除するため、`user1` はドメイン上の既存ユーザー名へ読み替え、メンバーサーバー側に同名のローカル アカウントが存在しないことを必ず事前に確かめてください。続けて DC 側でドメイン SID からの逆引きと未割当 RID（`-99999`）の解決失敗を確認します。

```powershell
# 1. メンバー サーバー（srv01）の管理者 PowerShell で検証用ローカル ユーザーを一時作成して名前解決を比較する
$pw = ConvertTo-SecureString -String ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-LocalUser -Name 'user1' -Password $pw | Out-Null
try {
    'user1', 'SRV01\user1', 'AD\user1' | ForEach-Object {
        '{0} {1}' -f $_, ([Security.Principal.NTAccount]$_).Translate([Security.Principal.SecurityIdentifier]).Value
    }
} finally {
    Remove-LocalUser -Name 'user1' -ErrorAction SilentlyContinue
}
```

```powershell
# 2. ドメイン コントローラー（dc01）でドメインの user1 の SID 検索と、存在しない RID（-99999）の解決失敗を確認する
$sid = (Get-ADUser -Identity 'user1' -Server 'dc01.ad.example.com').SID.Value
dsquery * -s dc01.ad.example.com -filter "(objectSid=$sid)" -attr sAMAccountName distinguishedName
Get-ADUser -Identity $sid -Server 'dc01.ad.example.com' | Select-Object Name,SamAccountName,SID
$bad = [Security.Principal.SecurityIdentifier]((Get-ADDomain -Server 'dc01.ad.example.com').DomainSID.Value + '-99999')
$bad.Translate([Security.Principal.NTAccount])
```

<a id="ch36-screen-verify-31-05-a" name="ch36-screen-verify-31-05-a"></a>

![画面36-9a メンバーサーバーで名前を SID に解決した結果（ローカルとドメインの user1）](../images/captures/VERIFY-36-05-a.png)

**画面36-9a**　メンバーサーバーで名前を SID に解決した結果（ローカルとドメインの user1）

[画面36-9a](#ch36-screen-verify-31-05-a)では、修飾のない `user1` はローカルの `SRV01\user1` と同じ SID（末尾 RID `1000`）に解決され、ドメイン修飾を付けた `user1` は別の SID（末尾 RID `1168`、ドメイン部分も異なる値）に解決されます。名前解決がプライマリ ドメインより先にローカル SAM を探すためです[[10]](#ch36-ref-10)。

<a id="ch36-screen-verify-31-05-b" name="ch36-screen-verify-31-05-b"></a>

![画面36-9b DC で SID からアカウントを引いた結果](../images/captures/VERIFY-36-05-b.png)

**画面36-9b**　DC で SID からアカウントを引いた結果

[画面36-9b](#ch36-screen-verify-31-05-b)では、RID `1168` の SID を使った `dsquery` の `objectSid` 検索と `Get-ADUser -Identity $sid` がどちらもドメインの `user1` を返します。一方、同じドメイン SID に存在しない RID `99999` を付けた SID を `Translate` すると、`IdentityNotMappedException` で失敗します。

<a id="ch36-observe-creator-owner-sid-replace" name="ch36-observe-creator-owner-sid-replace"></a>

### 4.6 新規作成ファイルの所有者と Creator Owner 継承を確認する

一時フォルダー内にファイルを作成し、そのファイルの `Owner` が実行トークンの既定所有者（昇格管理者セッションでは `BUILTIN\Administrators`）に設定されることを確認します。また[3.2節](#ch36-acl-placeholders)のとおり、親フォルダーに `CREATOR OWNER`（`S-1-3-0`）の継承 ACE がある場合は、子ファイル作成時にその所有者の具体的な SID へ展開されます。確認後は `finally` ブロックで検証用フォルダーを削除します。

```powershell
$d = Join-Path $env:TEMP 'creator-owner-test'
New-Item -ItemType Directory -Force -Path $d | Out-Null
try {
    $f = Join-Path $d 'file1.txt'
    Set-Content -Path $f -Value 'x'
    $a = Get-Acl -Path $f
    [pscustomobject]@{
        Owner        = $a.Owner
        ExplicitAces = ($a.Access | Where-Object { -not $_.IsInherited } |
            Select-Object -First 3 |
            ForEach-Object { "$($_.IdentityReference):$($_.FileSystemRights)" }) -join '; '
    } | Format-List

    # 参考：親フォルダーに CREATOR OWNER (S-1-3-0) の継承専用 ACE を付けた場合の子ファイルでの展開確認
    icacls $d /grant '*S-1-3-0:(OI)(CI)(IO)F' | Out-Null
    $f2 = Join-Path $d 'file2.txt'
    Set-Content -Path $f2 -Value 'y'
    (Get-Acl -Path $f2).Access | Select-Object IdentityReference,FileSystemRights,IsInherited
} finally {
    Remove-Item -Path $d -Recurse -Force -ErrorAction SilentlyContinue
}
```

<a id="ch36-screen-verify-31-09" name="ch36-screen-verify-31-09"></a>

![画面36-10 一時フォルダー内に作成したファイルの Owner および明示 ACE 確認と後片付け](../images/captures/VERIFY-36-09.png)

**画面36-10**　一時フォルダー内に作成したファイルの Owner および明示 ACE 確認と後片付け

[画面36-10](#ch36-screen-verify-31-09)では、管理者として昇格したセッションで作成した `file1.txt` の `Owner` が `BUILTIN\Administrators`（昇格トークンで `Group owner` 属性を持つ SID）になり、明示 ACE（`ExplicitAces`）は空であることが分かります。この状態で、上の参考手順のように親フォルダーへ `*S-1-3-0:(OI)(CI)(IO)F`（`CREATOR OWNER` に対する継承専用のフル コントロール）を設定し、`file2.txt` を作ります。すると、子ファイルの ACL には、`CREATOR OWNER` という文字列のままではなく、作成時の所有者に置き換わった ACE が生成されます。作成時の所有者は、昇格セッションなら `BUILTIN\Administrators`、通常ユーザーならそのユーザーの SID です[[1]](#ch36-ref-1)[[2]](#ch36-ref-2)。

<a id="ch36-sid-diagnosis" name="ch36-sid-diagnosis"></a>

### 4.7 トークンとディレクトリの SID、RID プールの割り当てを確認する

現在のプロセスのトークンと、DC 上のアカウント属性（`objectGUID`、`SID`、`SIDHistory`）、SID のバイナリー構造、さらに DC が手元に持つ RID 割り当てプール（`rIDAllocationPool` と `rIDPreviousAllocationPool`）を比較します（仕組みは[2.1節](#ch36-sid-based-access)・[2.2.3節](#ch36-rid-allocation-22a85bc)・[2.3節](#ch36-identity-comparison)・[2.4.1節](#ch36-sid-history-3c6a957)・[3.1.1節](#ch36-sid-encoding-db132d6)）。`user1` は手元のドメイン ユーザー名へ読み替えてください。`rIDNextRID` と `rIDPreviousAllocationPool` は DC 間で複製されない属性のため、`-Server` には調べる対象の DC 自身を指定してください。

```powershell
whoami /user
whoami /groups
$u = Get-ADUser -Identity 'user1' -Server 'dc01.ad.example.com' `
    -Properties objectGUID,objectSID,sIDHistory,DistinguishedName
$d = Get-ADDomain -Server 'dc01.ad.example.com'
$u | Select-Object Name,DistinguishedName,ObjectGUID,SID,SIDHistory
$d | Select-Object DNSRoot,DomainSID,RIDMaster
[pscustomobject]@{
    DomainSidMatches = ($u.SID.AccountDomainSid -eq $d.DomainSID)
    RID              = $u.SID.Value.Split('-')[-1]
}

# SID のバイナリー形式（Revision・SubAuthorityCount・IdentifierAuthority・各 SubAuthority）を確認
$b = New-Object byte[] $u.SID.BinaryLength
$u.SID.GetBinaryForm($b, 0)
[BitConverter]::ToString($b)
'Revision={0} SubAuthorityCount={1} IdentifierAuthority={2} BinaryLength={3}' -f $b[0], $b[1], $b[7], $u.SID.BinaryLength
0..($b[1] - 1) | ForEach-Object { [BitConverter]::ToUInt32($b, 8 + 4 * $_) }

# 対象 DC（dc01）に直接接続し、RID 割り当てプール（下位32ビット＝開始RID、上位32ビット＝終了RID）を確認
$ridSetDn = (Get-ADComputer -Identity 'DC01' -Server 'dc01.ad.example.com' -Properties rIDSetReferences).rIDSetReferences[0]
Get-ADObject -Identity $ridSetDn -Server 'dc01.ad.example.com' `
    -Properties rIDAllocationPool,rIDPreviousAllocationPool,rIDNextRID |
    Select-Object rIDNextRID,
        @{n='CurrentPool';e={"$($_.rIDPreviousAllocationPool -band 0xFFFFFFFFL)-$($_.rIDPreviousAllocationPool -shr 32)"}},
        @{n='NextPool';e={"$($_.rIDAllocationPool -band 0xFFFFFFFFL)-$($_.rIDAllocationPool -shr 32)"}}
```

この手順では、`whoami /user` で実行中のプロセスのアカウント SID を確認し、DC から読んだ `$u.SID` と一致するかを比べます。さらに `$u.SID.AccountDomainSid -eq $d.DomainSID` が `True` であれば、そのアカウントがそのドメインで発行された主体であることが確かめられ、末尾の数値（`Split('-')[-1]`）がドメイン内の RID を示します（移行済みアカウントでは[画面36-7a](#ch36-screen-verify-31-03-a)のように `SIDHistory` に旧ドメインの SID が入ります）。また `whoami /groups` の `Attributes` 列に `Group used for deny only` とある SID は拒否 ACE の判定にしか使われず、許可 ACE には使われません[[13]](#ch36-ref-13)（UAC の制限トークンでの扱いは[第37章 2.7節](37-access-tokens.md#ch37-uac)）。一覧に SID があるだけでは、許可に使えるグループとは限りません。属性、整合性ラベル、ログオン種別を見て、その SID の役割を読み取ってください。

RID 割り当てプールの状態とアカウント作成の挙動は、プール残数と RID マスターへの到達性で次のように変わります（検証用 OU に一時ユーザーを作成して `rIDNextRID` が 1 増えることを確かめた後、`Remove-ADUser` でそのユーザーを削除できます。消費した RID は戻りません）。

| RID プールの状態 | 新規ユーザー・グループ作成の動作 | 既存ユーザーの認証・参照 | 確認する値・ログ |
| --- | --- | --- | --- |
| 通常（残数 50% 超） | 対象 DC が自分のプールから `rIDNextRID` を 1つ消費して即座に作成 | 正常に動作 | `rIDNextRID` が 1 増える |
| 残数が 50% を下回った直後（既定 500個なら残り 249個） | 作成は成功し、バックグラウンドで RID マスターから次のブロックを取得 | 正常に動作 | `rIDAllocationPool` が新しい範囲へ更新、System ログ（`Directory-Services-SAM`）に `16647`・`16648`（[第14章 4.3.2節](14-operations-masters.md#ch14-observe-rid-request)） |
| RID マスター停止中・未使用プール残あり | 手元のプールが尽きるまで作成を継続できる | 正常に動作 | 新ブロックの取得要求だけが失敗 |
| グローバル RID 空間の残りが 10% に達した（Windows Server 2012 以降） | RID マスターが新しいプールを割り当てないので、DC は手元のプールを使い切るまで作成を続け、使い切ると失敗する | RID を使わないので影響しない | RID マスターの System ログにイベント `16657`、`CN=RID Manager$,CN=System` の `msDS-RIDPoolAllocationEnabled` が `FALSE`。手前の警告は `16656`・`16658`[[24]](#ch36-ref-24) |
| 未使用プールが枯渇（RID マスター到達不可） | SID が必要なオブジェクト作成が失敗する | 既存の認証や SID 不要な処理は継続 | System ログ（`Directory-Services-SAM`）のエラー イベント `16645`（RID プールの取得の失敗）、`16650`（RID アロケーターの初期化の失敗）など |

[フォレスト回復](../GLOSSARY.md#term-forest-recovery)時に `rIDAvailablePool` を引き上げて `RootDSE` の `invalidateRidPool` でローカルの RID プールを無効化すると、初回作成が一時失敗して `System` ログに `16654`・`16643`・`16647`・`16648` が記録され、再試行で新しい範囲の RID が払い出されます（[第27章 4.14節](27-recovery-recycle-bin.md#ch27-screen-verify-63-13)）。

同じ名前での再作成の疑いがあれば、ACL にある SID と現在のアカウントの SID が一致するかを確認してください。作り直したアカウントは別の SID を持つので（2.1節）、一致しなければ、同じ名前での再作成が原因だと分かります。ドメイン間移行の場合は、現在の SID、SIDHistory、リソース側のトークン、SID フィルタリングを順に調べます。属性に旧 SID があっても、トークンに入るかどうかは信頼の条件で決まるからです（2.4.1節）。RID 枯渇が疑われる場合は、新規アカウント作成の失敗と RID マスター・プールの状態を突き合わせてください。RID は新しい SID の作成にだけ使うので、既存の認証の問題とは分けて調べてください（[2.2.2節](#ch36-rid-allocation-823d060)）。

AD の照会結果はその DC の現在の複製状態を反映します。別の DC で違う属性が見えたときは、複製が追いついていないだけの可能性があるため、値を手動で書き換える前に複製の遅延と問い合わせ先の DC を確認してください。トークンはログオンのときに作られ、その後に DC の属性を変えても既存のプロセスの SID リストは更新されません（[第37章 2.4.6節](37-access-tokens.md#ch37-logon-token-2269378)）。古いトークンが残っている疑いがあるときは、チケットやトークンの作成時刻と再サインイン・サービス再起動の有無も確かめてください。

<a id="ch36-summary" name="ch36-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 削除したアカウントを同じ名前で作り直しても以前のファイルを開けないのはなぜか | ACL は名前ではなく SID を記録しており、作り直したアカウントには新しい RID を持つ別の SID が割り当てられるためです。 | [2.1節](#ch36-sid-based-access) |
| 複数の DC が同時にアカウントを作成しても SID が衝突しないのはなぜか | RID マスターが各 DC へ重複しない RID プールを割り当て、各 DC は自身のプールから順番に RID を払い出すためです。 | [2.2節](#ch36-rid-allocation) |
| SID と `objectGUID`、名前、DN はどう使い分けるか | SID はアクセス制御の主体識別、`objectGUID` はディレクトリオブジェクトの不変識別、名前や DN は検索・ログオン・階層配置にそれぞれ使います。 | [2.3節](#ch36-identity-comparison) |
| `sIDHistory` に旧 SID が残っているのに旧 SID を ACL に持つリソースへアクセスできないことがあるのはなぜか | 信頼境界の SID フィルタリングが、信頼の種類で決まる範囲の外にある SID（既定のフォレスト信頼ではリソース側フォレスト自身の SID と相手フォレスト外の SID、検疫された外部信頼では相手ドメイン以外の SID）を、リソース側のトークンから取り除くためです。 | [2.4節](#ch36-sid-history) |
| 既知の SID（`S-1-5-32-544` など）はどのコンピューターでも同じ値なのに、指すメンバーが異なるのはなぜか | 既知の SID は値と意味が OS で固定されていますが、Builtin グループなどの所属メンバーは評価するコンピューターごとに管理されるためです。 | [2.5節](#ch36-well-known-sids)、[3.3節](#ch36-domain-and-builtin-rids) |
| ACL に `Account Unknown` と SID 文字列が表示されるとき、必ずアカウントが削除されたと言えるか | いいえ。削除以外にも DC や信頼先への到達不可、名前解決タイムアウトなどで SID を名前へ変換できない場合にも SID 文字列が表示されます。 | [2.6節](#ch36-sid-name-resolution) |

<a id="ch36-related" name="ch36-related"></a>

関係する章は次のとおりです。SID を持つ主体の種類とトークン展開は[第34章](34-security-principals.md#ch34-overview)、信頼関係と SID フィルタリングの仕組みは[第29章](29-trusts.md#ch29-overview)が前提になります。RID マスターの役割は[第14章](14-operations-masters.md#ch14-overview)、仮想マシン（VM）スナップショット復元による RID プール破棄は[第26章](26-virtualized-domain-controllers.md#ch26-safe-restore)、アクセストークンの構造は[第37章](37-access-tokens.md#ch37-overview)、セキュリティ記述子と ACL・プレースホルダーは[第38章](38-security-descriptors-acls.md#ch38-overview)、症状からの切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-overview)で扱っています。

[第37章](37-access-tokens.md#ch37-overview)では、ログオン時に主体の SID と所属グループの SID をまとめて作られるアクセストークンの構造と作成手順を説明します。

<a id="ch36-references" name="ch36-references"></a>

## 参考資料

- [1] <a id="ch36-ref-1" name="ch36-ref-1"></a>How Security Identifiers Work（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc778824(v=ws.10)
- [2] <a id="ch36-ref-2" name="ch36-ref-2"></a>Security identifiers。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-security-identifiers
- [3] <a id="ch36-ref-3" name="ch36-ref-3"></a>Security identifiers: Win32 Authorization。https://learn.microsoft.com/windows/win32/secauthz/security-identifiers
- [4] <a id="ch36-ref-4" name="ch36-ref-4"></a>Access tokens。https://learn.microsoft.com/windows/win32/secauthz/access-tokens
- [5] <a id="ch36-ref-5" name="ch36-ref-5"></a>Security principals。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-security-principals
- [6] <a id="ch36-ref-6" name="ch36-ref-6"></a>SID Components。https://learn.microsoft.com/windows/win32/secauthz/sid-components
- [7] <a id="ch36-ref-7" name="ch36-ref-7"></a>[MS-DTYP] 2.4.2.2 SID--Packet Representation。https://learn.microsoft.com/openspecs/windows_protocols/ms-dtyp/f992ad60-0fe4-4b87-9fed-beb478836861
- [8] <a id="ch36-ref-8" name="ch36-ref-8"></a>[MS-DTYP] 2.4.1 SID_IDENTIFIER_AUTHORITY。https://learn.microsoft.com/openspecs/windows_protocols/ms-dtyp/c6ce4275-3d90-4890-ab3a-514745e4637e
- [9] <a id="ch36-ref-9" name="ch36-ref-9"></a>Special identity groups。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-special-identities-groups
- [10] <a id="ch36-ref-10" name="ch36-ref-10"></a>LookupAccountNameW function。https://learn.microsoft.com/windows/win32/api/winbase/nf-winbase-lookupaccountnamew
- [11] <a id="ch36-ref-11" name="ch36-ref-11"></a>LookupAccountSidW function。https://learn.microsoft.com/windows/win32/api/winbase/nf-winbase-lookupaccountsidw
- [12] <a id="ch36-ref-12" name="ch36-ref-12"></a>Using DsAddSidHistory。https://learn.microsoft.com/windows/win32/ad/using-dsaddsidhistory
- [13] <a id="ch36-ref-13" name="ch36-ref-13"></a>SID Attributes in an Access Token。https://learn.microsoft.com/windows/win32/secauthz/sid-attributes-in-an-access-token
- [14] <a id="ch36-ref-14" name="ch36-ref-14"></a>SERVICE_SID_INFO structure。https://learn.microsoft.com/windows/win32/api/winsvc/ns-winsvc-service_sid_info
- [15] <a id="ch36-ref-15" name="ch36-ref-15"></a>Active Directory security groups。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/understand-security-groups
- [16] <a id="ch36-ref-16" name="ch36-ref-16"></a>What's new in Windows Server 2025（名前・SID 照会の転送と LSA Lookups カウンター）。https://learn.microsoft.com/windows-server/get-started/whats-new-windows-server-2025
- [17] <a id="ch36-ref-17" name="ch36-ref-17"></a>LSA Lookup performance counters。https://learn.microsoft.com/windows-server/identity/ad-ds/lsa-lookup-performance-counters
- [18] <a id="ch36-ref-18" name="ch36-ref-18"></a>Understanding Built-In User and Group Accounts in IIS 7。https://learn.microsoft.com/iis/get-started/planning-for-security/understanding-built-in-user-and-group-accounts-in-iis
- [19] <a id="ch36-ref-19" name="ch36-ref-19"></a>Well-known SIDs。https://learn.microsoft.com/windows/win32/secauthz/well-known-sids
- [20] <a id="ch36-ref-20" name="ch36-ref-20"></a>Determining the Number of Forests Required（Restructuring limitations）。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/determining-the-number-of-forests-required
- [21] <a id="ch36-ref-21" name="ch36-ref-21"></a>4765(S): SID History was added to an account / 4766(F): An attempt to add SID History to an account failed。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4765 、https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4766
- [22] <a id="ch36-ref-22" name="ch36-ref-22"></a>4675(S): SIDs were filtered。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4675
- [23] <a id="ch36-ref-23" name="ch36-ref-23"></a>Microsoft Defender for Identity、Account security posture assessments（Unsecure SID History attributes）。https://learn.microsoft.com/en-us/defender-for-identity/security-posture-assessments/accounts#unsecure-sid-history-attributes
- [24] <a id="ch36-ref-24" name="ch36-ref-24"></a>Managing RID Issuance。https://learn.microsoft.com/windows-server/identity/ad-ds/manage/managing-rid-issuance
- [25] <a id="ch36-ref-25" name="ch36-ref-25"></a>Service SID（SQL Server 管理パックの監視構成）。https://learn.microsoft.com/system-center/scom/sql-server-management-pack-service-sid

[前の章：第35章](35-managed-service-accounts.md)｜[目次](../README.md#章一覧)｜[次の章：第37章](37-access-tokens.md)
