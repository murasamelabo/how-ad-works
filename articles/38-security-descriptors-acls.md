# セキュリティ記述子と ACL の仕組み

[前の章：第37章](37-access-tokens.md)｜[目次](../README.md#章一覧)｜[次の章：第39章](39-permissions.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）と現行 Windows のアクセス制御基盤です。Windows Server 2016、2019、2022 に共通する機構も扱います。

<a id="ch38-key-points" name="ch38-key-points"></a>

**この章のキーポイント**

- Windows は、ファイルや [AD DS](../GLOSSARY.md#term-ad-ds) オブジェクトなどの対象ごとにセキュリティ記述子を付与します。記述子には、所有者と、[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）である[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）と[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）が収められます。これにより、対象ごとの独立したアクセス判定と階層的な権限委任を両立できます。
- DACL の評価では[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）を格納順に読み、要求した権利とトークンの[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）を照合します。許可と拒否のどちらが有効かは、SID の一致だけでなく ACE の正規順序と要求マスクで変わります。
- DACL の評価より先に強制整合性制御（Mandatory Integrity Control：MIC）が評価されるため、DACL で許可されていても整合性レベルの低いプロセスからの書き込みが拒否されることがあります。
- 親に設定した ACE は継承の対象にだけ伝わります。親に許可があっても、継承を保護している子オブジェクトや [AdminSDHolder](../GLOSSARY.md#term-adminsdholder) の保護アカウントには通常の継承が届きません。

**目次**

- [1. 概要：セキュリティ記述子と ACL とは何か](#ch38-overview)
  - [1.1 セキュリティ記述子と ACL とは何か](#ch38-overview-52a7218)
  - [1.2 オブジェクトごとのセキュリティ記述子と継承のメリット](#ch38-overview-5766ed4)
  - [1.3 全体像](#ch38-overview-d6c3eba)
- [2. 基本：セキュリティ記述子と ACL を成り立たせる仕組み](#ch38-basics)
  - [2.1 主体、対象、要求権限](#ch38-access-request)
  - [2.2 セキュリティ記述子の構造](#ch38-descriptor-fields)
  - [2.3 DACL と SACL](#ch38-dacl-sacl)
  - [2.4 アクセス チェックの評価順序](#ch38-ace-evaluation)
  - [2.5 強制整合性制御（MIC）と DACL の評価順](#ch38-mandatory-integrity)
  - [2.6 新しいオブジェクトに ACL が作られる過程](#ch38-initial-acl)
  - [2.7 継承フラグと伝播](#ch38-ace-inheritance)
  - [2.8 AdminSDHolder と SDProp](#ch38-adminsdholder)
  - [2.9 ACL を小さく、検証可能にする設計](#ch38-acl-design)
  - [2.10 状態の確認に使う値とコマンド](#ch38-observations)
- [3. 詳細：バイナリ構造・通信保護・形式と上限](#ch38-details)
  - [3.1 ACL と ACE のバイナリ構造](#ch38-ace-binary)
  - [3.2 通信の保護と ACL の保護](#ch38-transport-acl-protection)
  - [3.3 現行のバージョンと歴史的背景](#ch38-version-history)
  - [3.4 Self-relative と absolute](#ch38-descriptor-fields-16c66bc)
  - [3.5 条件付き ACE と中央アクセス ポリシー](#ch38-conditional-ace-cap)
  - [3.6 設定値・既定値・上限の一覧](#ch38-settings-limits)
- [4. 実機で確かめる：セキュリティ記述子と ACL の動作と設定による違い](#ch38-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch38-ho-tools)
  - [4.2 セキュリティ記述子の構造とフラグを確認する](#ch38-observe-descriptor-fields)
  - [4.3 整合性ラベル・SACL・所有者の権利を確認する](#ch38-observe-dacl-sacl)
  - [4.4 ACE の順序とアクセスの成否を確認する](#ch38-observe-ace-evaluation)
  - [4.5 新しいオブジェクトの ACL を確認する](#ch38-observe-initial-acl)
  - [4.6 継承と伝播を確認する](#ch38-observe-ace-inheritance)
  - [4.7 SDProp による ACL の変化を確認する](#ch38-observe-adminsdholder)
  - [4.8 ACE の GUID とマスクを確認する](#ch38-observe-ace-binary)
  - [4.9 アクセス制御が期待どおりに働かない箇所を確認する](#ch38-acl-diagnosis)
- [まとめ](#ch38-summary)
- [参考資料](#ch38-references)

<a id="ch38-overview" name="ch38-overview"></a>

## 1. 概要：セキュリティ記述子と ACL とは何か

<a id="ch38-overview-52a7218" name="ch38-overview-52a7218"></a>

### 1.1 セキュリティ記述子と ACL とは何か

[アクセストークン](../GLOSSARY.md#term-access-token)が要求側の身元を表す（[第37章](37-access-tokens.md#ch37-overview)）のに対し、セキュリティ記述子は、ファイルや AD オブジェクトなど保護対象のリソース側に付いて、誰にどの操作を許し何を監査するかを定める構造です[[1]](#ch38-ref-1)[[7]](#ch38-ref-7)。

セキュリティ記述子の主な特徴は次のとおりです[[1]](#ch38-ref-1)[[2]](#ch38-ref-2)[[3]](#ch38-ref-3)[[21]](#ch38-ref-21)。

| 特徴 | 内容 |
| --- | --- |
| 対象オブジェクトごとの保持 | 所有者（Owner）、主グループ（Primary Group）、DACL、SACL、制御フラグをリソースごとに持ち、AD DS では `nTSecurityDescriptor` 属性に格納する |
| DACL と SACL の分離 | DACL は許可・拒否の判定を行い、SACL は監査条件、整合性ラベル、リソース属性、中央アクセス ポリシー ID を保持する |
| 格納順のビットマスク評価 | DACL の ACE を明示優先・近い祖先優先の正規順序で順に読み、要求マスクの全ビットが満たされた時点または拒否された時点で結果を確定する |
| 継承と保護による階層管理 | 親コンテナーの継承可能な ACE を子へ伝播させつつ、継承保護フラグや AdminSDHolder で例外の境界を保つ |

セキュリティ記述子と ACL は、トークン、要求マスク、対象の記述子から、一貫した順序でアクセスを判定します。一方、継承保護された子オブジェクトへの自動適用や、保護グループから外れたアカウントの自動復旧は行いません[[1]](#ch38-ref-1)[[2]](#ch38-ref-2)[[3]](#ch38-ref-3)[[5]](#ch38-ref-5)[[28]](#ch38-ref-28)。

| 保証すること | 保証しないこと |
| --- | --- |
| 要求側のトークン、要求マスク、対象の記述子から一貫した順序で許可・拒否を判定すること | 親[組織単位](../GLOSSARY.md#term-ou)（OU）に付けた ACE が、継承保護された子オブジェクトや保護アカウントへ自動的に届くこと |
| AD DS の記述子で NULL DACL を禁止し、[スキーマ](../GLOSSARY.md#term-schema)の既定値と親の継承から安全な初期 ACL を組み立てること | 拒否 ACE を 1件追加すれば、格納順や要求ビットに関係なく必ずアクセスが止まること |
| 保護された特権アカウントの ACL を AdminSDHolder の基準へ定期的にそろえること | 保護グループから外したアカウントの `adminCount` や継承無効化が自動で元に戻ること |

セキュリティ記述子と ACL の仕組みは、次の作業で必要になります。

- 運用：親 OU へ委任したのに一部のユーザーに適用されない原因（継承保護、`InheritedObjectType`、AdminSDHolder）や、拒否 ACE を入れたのに操作が成功する原因を切り分ける
- セキュリティ：`Owner Rights` や `BlockOwnerImplicitRights` による所有者の暗黙権限の制限、MIC による低整合性プロセスからの書き込み遮断、SACL 監査の範囲を設計する
- 移行：オブジェクト移動時の継承再計算、`defaultSecurityDescriptor` と既存オブジェクトの違い、ACL サイズ上限（64 KB）を踏まえて権限を整理する

<a id="ch38-overview-5766ed4" name="ch38-overview-5766ed4"></a>

### 1.2 オブジェクトごとのセキュリティ記述子と継承のメリット

セキュリティ記述子と順序付き ACL・階層継承の組み合わせは、次の要件を満たします[[1]](#ch38-ref-1)[[2]](#ch38-ref-2)[[5]](#ch38-ref-5)[[6]](#ch38-ref-6)。

- ファイル、レジストリ、サービス、AD オブジェクトといった性質の異なるリソースを、共通のアクセスチェック基盤で一貫して保護できること
- 数十万件に及ぶディレクトリオブジェクトへ個別に権限を設定せず、OU の階層とオブジェクトクラスに応じて委任と継承を自動反映できること
- 通常の業務委任が特権アカウントの制御へ波及しない境界を保ちつつ、属性単位・拡張権利単位の細かい制御も表現できること

すべてのリソースの権限を中央の一覧表だけで管理する方式では、リソースの移動・複製・オフライン参照のたびに整合が崩れます。各オブジェクト自身がセキュリティ記述子を持つ分散型の表現では、移動や複製、オフライン参照でも対象と権限の対応を保てます[[1]](#ch38-ref-1)。また、すべてのオブジェクトに毎回手作業で ACE を付与する方式では大規模な運用が成り立たないため、作成時の既定値合成と親からの自動継承によって初期権限と階層変更を反映します[[6]](#ch38-ref-6)[[25]](#ch38-ref-25)。

評価方式としては、すべての ACE を毎回最後まで総当たりするのではなく、明示 ACE を継承 ACE より先、同階層では Deny を Allow より先に並べる正規順序で評価し、要求ビットが満たされた時点で打ち切る仕組みになっています[[2]](#ch38-ref-2)。なお、一般 Win32 では NULL DACL（無制限許可）が存在し得る一方、AD DS では NULL DACL が禁止されています[[8]](#ch38-ref-8)。さらに特権アカウントだけは、通常の OU 継承から切り離され、AdminSDHolder と SDProp による別経路で保護される例外があります[[5]](#ch38-ref-5)。所有者の暗黙の `READ_CONTROL`／`WRITE_DAC` についても、`Owner Rights`（`S-1-3-4`）や `BlockOwnerImplicitRights` で制限できます[[4]](#ch38-ref-4)[[12]](#ch38-ref-12)[[13]](#ch38-ref-13)。

この設計には、次の課題があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 記述子の部分管理と記法 | 所有者・DACL・SACL・制御フラグを破壊せずに読み書きし、状態を読み解く | セキュリティ記述子の構造、制御フラグ、セキュリティ記述子定義言語（SDDL）（[2.2節](#ch38-descriptor-fields)） |
| 許可・監査・所有者権限の分離 | NULL／空 DACL の違い、SACL の監査とラベル、所有者の暗黙権限と制限を区別する | DACL と SACL、Owner Rights、`BlockOwnerImplicitRights`（[2.3節](#ch38-dacl-sacl)） |
| 格納順と要求マスクの整合 | 明示と継承、Deny と Allow の順序、API ごとの要求マスクの差を正確に評価する | 正規順序と残余マスクによるアクセス チェック（[2.4節](#ch38-ace-evaluation)） |
| 低整合性プロセスからの保護 | DACL で広く許可された対象でも、低い整合性レベルからの改変を先に止める | 強制整合性制御（MIC）と DACL の評価順（[2.5節](#ch38-mandatory-integrity)） |
| 新規オブジェクトの初期 ACL | 明示指定・スキーマ既定値・親継承・所有者の規則を矛盾なく合成する | 新規オブジェクトの生成規則と `defaultSecurityDescriptor`（[2.6節](#ch38-initial-acl)） |
| 階層への伝播と例外境界 | 親の ACE を子へ伝えつつ、継承保護や移動時の再計算を整合的に扱う | 継承フラグ（OI／CI／IO／NP）と伝播・保護（[2.7節](#ch38-ace-inheritance)） |
| 特権アカウントの保護 | 通常の業務 OU 委任が特権アカウントへ及ぶ経路を遮断する | AdminSDHolder と SDProp による保護（[2.8節](#ch38-adminsdholder)） |
| 肥大化と検証不能の回避 | 個別 ACE の乱立や過剰な Deny を避け、ACL を小さく検証可能に保つ | ロール グループ中心の最小権限設計（[2.9節](#ch38-acl-design)） |

<a id="ch38-overview-d6c3eba" name="ch38-overview-d6c3eba"></a>

### 1.3 全体像

要求側のトークン、要求マスク、対象側のセキュリティ記述子がアクセス チェックへ渡される関係を[図38-1](#figure-38-security-descriptors-acls-07)に示します。

<a id="figure-38-security-descriptors-acls-07" name="figure-38-security-descriptors-acls-07"></a>

![図38-1 アクセス チェックの3つの入力](../images/38-security-descriptors-acls-07.png)

**図38-1**　アクセス チェックの3つの入力

[図38-1](#figure-38-security-descriptors-acls-07)のとおり、アクセス チェックは要求側のアクセストークンと要求マスク、対象側のセキュリティ記述子という3つの入力を突き合わせて、許可か拒否かを返します。対象側のセキュリティ記述子に含まれる整合性ラベルや DACL の ACE が、要求側の SID・属性・整合性レベルと順に照合されます。

<a id="ch38-basics" name="ch38-basics"></a>

## 2. 基本：セキュリティ記述子と ACL を成り立たせる仕組み

<a id="ch38-access-request" name="ch38-access-request"></a>

### 2.1 主体、対象、要求権限

Windows のアクセス チェックは、画面に表示される許可の一覧とユーザー名を照合するだけの処理ではありません。操作するスレッドのセキュリティコンテキスト、対象オブジェクトのセキュリティ記述子、要求されたアクセス権の3つの入力を組み合わせて判断します。主体は通常アクセストークンで表され、対象はファイル、レジストリ キー、サービス、プロセス、AD オブジェクトなどです。アプリケーションが偽装しているときは、プロセスのアカウントではなくスレッドの偽装トークンが実効主体となり得ます。判断に使う3つの入力と結果の関係は、[図38-1](#figure-38-security-descriptors-acls-07)のとおりです。

SID はユーザーやグループの識別子であり、権限そのものではありません。同じ SID でも、対象が違えば許可は異なります。同じ対象でも、読み取り要求と DACL 変更要求では結果が異なります。トークンにはユーザー SID、グループ SID、その有効性、deny-only などの属性、特権、整合性レベルなどがあります。アクセス チェックが使うのは、トークンの中で有効なグループ SID だけです。無効な SID は無視され、deny-only の SID は Allow の判断には使われません[[7]](#ch38-ref-7)。 SID はログオン時にトークンへ集められる（[第37章](37-access-tokens.md#ch37-logon-token)）ため、ディレクトリ上のグループ所属と、その時点のトークンの中身は一致しないことがあります。

リソースが「securable」であるとは、セキュリティ記述子を持ってアクセスを制御できることをいいます。名前のあるファイルやサービスだけでなく、プロセス、スレッド、イベント、mutex、section、アクセストークン、window station、desktop なども対象になります。各オブジェクト型は固有のアクセス権（access rights）を定義します。AD オブジェクトの Write Property とファイルの Write Data は、同じ「書き込み」という表示でも違う権利です。アクセスマスクの下位16ビットは、対象の型ごとに意味が違うためです（[3.1.2節](#ch38-ace-binary-9bd86ca)）。

さらに詳しく：[3.1.2 アクセスマスク](#ch38-ace-binary-9bd86ca)

<a id="ch38-descriptor-fields" name="ch38-descriptor-fields"></a>

### 2.2 セキュリティ記述子の構造

セキュリティ記述子は可変長の構造で、制御情報、Owner、Primary Group、DACL、SACL を組み合わせます。AD DS では `nTSecurityDescriptor` 属性がディレクトリ上の表現となります。記述子は部分ごとに読み書きでき、必要な権利も部分ごとに違います。たとえば DACL を読むには `READ_CONTROL` があればよいものの、監査 SACL を読むには `ACCESS_SYSTEM_SECURITY` が要ります。整合性ラベルは SACL に入っていますが、読むのに必要なのは `READ_CONTROL` です[[21]](#ch38-ref-21)。 そのため、DACL だけを読んだ記述子を全体として書き戻すと、読んでいない SACL や保護のフラグまで書き換わります。Owner や DACL だけを変えるときは、変更する部分だけを指定する API を使い、読み取る範囲も明示してください。

|構成部分|意味|誤解しやすい点|
|---|---|---|
|Revision / Control|形式と各部分の存在、既定値、継承、self-relative など|フラグは説明用ラベルではなく解釈に影響する|
|Owner|現在の所有者 SID|所有者であることはデータ読み取りの無条件許可ではない|
|Primary Group|主グループ SID|AD DS では使われない。グループ所属や Windows の認可とは関係しない|
|DACL|許可/拒否の ACE を順序付きで保持|一般 Win32 の空と NULL は逆の意味。AD DS では NULL を許さない|
|SACL|監査 ACE、整合性ラベルなど|現行では監査だけを表すリストではない|

各部分とアクセス チェックの関係を[図38-2](#figure-38-security-descriptors-acls-01)に示します。

<a id="figure-38-security-descriptors-acls-01" name="figure-38-security-descriptors-acls-01"></a>

![図38-2 セキュリティ記述子の構成部分](../images/38-security-descriptors-acls-01.png)

**図38-2**　セキュリティ記述子の構成部分

[図38-2](#figure-38-security-descriptors-acls-01)では、セキュリティ記述子の内部に Owner、Primary Group、DACL、SACL などが収まり、トークンや要求マスクは記述子の外からアクセス チェックへ渡される関係を整理しています。DACL は許可と拒否の判定に、SACL は整合性ラベルによる MIC の制限と監査条件に使われます。DACL の中にユーザーのトークンが保存されるわけではなく、SACL の整合性ラベルと DACL の SID による許可も別の制御です。

<a id="ch38-descriptor-fields-82681d1" name="ch38-descriptor-fields-82681d1"></a>

#### 2.2.1 Control フラグ

SE_DACL_PRESENT は DACL の存在を示します。SE_DACL_DEFAULTED は、DACL が既定の仕組みに由来することを表します。SE_DACL_PROTECTED は親からの自動継承による変更を防ぎます。SE_DACL_AUTO_INHERITED は、親の継承可能な ACE を既存の子へ自動で伝える仕組みに対応した DACL であることを表します。SDDL では、AUTO_INHERITED が `AI`（[画面38-8a](#ch38-screen-verify-33-01-a)。略号の読み方は[2.2.2節](#ch38-sddl-reading)）、PROTECTED が `P` です[[15]](#ch38-ref-15)。 SACL についても PRESENT、DEFAULTED、PROTECTED、AUTO_INHERITED があり、Owner と Group にも DEFAULTED があります。ただし DEFAULTED のフラグは SDDL の文字列には残りません[[15]](#ch38-ref-15)。 そのため、SDDL だけを見ても、その DACL が既定値に由来するかどうかは判別できません。

`SE_DACL_PROTECTED` が止めるのは、親の継承 ACE による更新だけです。DACL 上の明示の許可・拒否はそのまま有効で、`WRITE_DAC` を持つ主体は DACL を変更できます。このフラグは、オブジェクトを削除できなくすることや、Domain Admins から保護すること、監査を有効にすることを意味しません。同じ記述子で DACL の継承を遮断しても、SACL の継承は別に扱えます。

「既定値」「明示」「継承」は、ACE の由来として別のものです。クラスの既定のセキュリティ記述子から作られた ACE は、そのオブジェクトでは明示の ACE として存在します。たとえば[画面38-8b](#ch38-screen-verify-33-01-b)の OU の ACE は、OU クラスの既定値に由来するのに `IsInherited` が `False` であり、[画面38-14b](#ch38-screen-verify-33-08-b)でも、既定値由来の明示の ACE が継承の ACE より前に並びます。画面の先頭に見えている ACE が、継承の ACE であるとは限りません。既定の DACL や既定の Owner が何に由来したかは、生成した API、トークン、対象の型、親コンテナーを合わせて調べます。

<a id="ch38-sddl-reading" name="ch38-sddl-reading"></a>

#### 2.2.2 SDDL の読み方

管理ツールやコマンドの出力では、セキュリティ記述子を SDDL の文字列で表示することが多くあります。SDDL の各欄と主な略号は次のとおりです。

|欄|書式と略号|
|---|---|
|全体|`O:` 所有者、`G:` 主グループ、`D:` DACL、`S:` SACL。`D:` や `S:` の直後の `P` は保護、`AI` は自動継承のフラグで、DACL では SE_DACL_PROTECTED と SE_DACL_AUTO_INHERITED に当たる[[15]](#ch38-ref-15)。|
|ACE の書式|`(種類;フラグ;権利;ObjectTypeのGUID;InheritedObjectTypeのGUID;SID)`[[16]](#ch38-ref-16)|
|ACE の種類|`A` 許可、`D` 拒否、`OA` オブジェクト固有の許可、`OD` オブジェクト固有の拒否、`AU` 監査、`OU` オブジェクト固有の監査、`ML` 整合性ラベル、`XA` 条件付き許可、`XD` 条件付き拒否、`ZA` オブジェクト固有の条件付き許可、`RA` リソース属性、`SP` 中央アクセス ポリシー ID[[16]](#ch38-ref-16)|
|ACE のフラグ|`CI` コンテナーの子へ継承、`OI` 非コンテナーの子へ継承、`IO` 継承専用、`NP` 孫へ伝えない、`ID` 継承された ACE、`SA` 成功を監査、`FA` 失敗を監査[[16]](#ch38-ref-16)|
|権利|generic：`GA`、`GR`、`GW`、`GX`。標準：`RC`、`SD`、`WD`、`WO`。AD：`RP`、`WP`、`CC`、`DC`、`LC`、`SW`、`LO`、`DT`、`CR`。ファイル：`FA`、`FR`、`FW`、`FX`。ラベル：`NW`、`NR`、`NX`。または `0x1200a9` のような16進数[[16]](#ch38-ref-16)|
|SID|略号 `SY` SYSTEM、`BA` Administrators、`DA` Domain Admins、`AU` Authenticated Users、`ED` Enterprise Domain Controllers、`WD` Everyone、`PS` Principal Self、`AO` Account Operators、`BU` Users、`HI` 高い整合性レベル、または `S-1-…`[[17]](#ch38-ref-17)|

AD DS のオブジェクト固有権利（アクセスマスク下位ビット）と SDDL の2文字略号の対応は次のとおりです[[16]](#ch38-ref-16)[[24]](#ch38-ref-24)。

| SDDL 略号 | アクセス権定数 | ビット値 | AD DS での意味 |
| --- | --- | --- | --- |
| `CC` | `ADS_RIGHT_DS_CREATE_CHILD` | `0x1` | 子オブジェクトの作成（Create Child） |
| `DC` | `ADS_RIGHT_DS_DELETE_CHILD` | `0x2` | 子オブジェクトの削除（Delete Child） |
| `LC` | `ADS_RIGHT_ACTRL_DS_LIST` | `0x4` | 子オブジェクトの一覧表示（List Contents） |
| `SW` | `ADS_RIGHT_DS_SELF` | `0x8` | 検証付き書き込み（Self / Validated Write） |
| `RP` | `ADS_RIGHT_DS_READ_PROP` | `0x10` | 属性またはプロパティ セットの読み取り（Read Property） |
| `WP` | `ADS_RIGHT_DS_WRITE_PROP` | `0x20` | 属性またはプロパティ セットの書き込み（Write Property） |
| `DT` | `ADS_RIGHT_DS_DELETE_TREE` | `0x40` | サブツリーの削除（Delete Subtree） |
| `LO` | `ADS_RIGHT_DS_LIST_OBJECT` | `0x80` | オブジェクト自体の表示（List Object） |
| `CR` | `ADS_RIGHT_DS_CONTROL_ACCESS` | `0x100` | 拡張権利の制御アクセス（Control Access / Extended Right） |

表のとおり、同じ2文字が欄によって別の意味になります。権利の欄の `WD` は WRITE_DAC ですが、SID の欄の `WD` は Everyone を指します。権利の欄の `CR` は Control Access、フラグの欄の `CR` は critical であり、権利の欄の `FA` はファイルのフル アクセス、フラグの欄の `FA` は失敗の監査を意味します。略号を読むときは、どの欄の略号かを先に確かめてください。OU の継承 ACE の文字列を6つの欄に分けた構成を[図38-3](#figure-38-security-descriptors-acls-08)に示します。

<a id="figure-38-security-descriptors-acls-08" name="figure-38-security-descriptors-acls-08"></a>

![図38-3 SDDL の ACE 文字列の6つの欄](../images/38-security-descriptors-acls-08.png)

**図38-3**　SDDL の ACE 文字列の6つの欄

[図38-3](#figure-38-security-descriptors-acls-08)のとおり、SDDL の ACE 文字列はセミコロンで区切られた6つの欄で構成され、ObjectType と InheritedObjectType の2つの欄にグローバル一意識別子（GUID）が入ります。`ObjectType` には操作対象とする属性・プロパティ セット・拡張権利・子クラスの GUID を、`InheritedObjectType` にはその ACE を継承して有効化する子オブジェクトのクラスの GUID を指定します（[3.1.3節](#ch38-ace-binary-e0aeecd)）。この例は user クラスに限ってパスワードリセットを許可する ACE であり、フラグに `IO` が付いているため OU 自身には適用されず、配下の user オブジェクトにだけ有効になります。

さらに詳しく：[3.4 Self-relative と absolute](#ch38-descriptor-fields-16c66bc)、[3.5 条件付き ACE と中央アクセス ポリシー](#ch38-conditional-ace-cap)

<a id="ch38-observe-ad-ou-acl-protection" name="ch38-observe-ad-ou-acl-protection"></a>

#### 2.2.3 OU=Domain Controllers の ACL 保護フラグと ACE 件数の表示

`OU=Domain Controllers` の `SE_DACL_PROTECTED` は既定では立っていません。[ドメインコントローラー](../GLOSSARY.md#term-dc)上の昇格した PowerShell でセキュリティ記述子を読むと、所有者・継承保護フラグ（`AreAccessRulesProtected`）・ACE の総数が確認できます。

```powershell
Import-Module ActiveDirectory
$a = Get-Acl 'AD:\OU=Domain Controllers,DC=ad,DC=example,DC=com'
[pscustomobject]@{
    Owner                   = $a.Owner
    AreAccessRulesProtected = $a.AreAccessRulesProtected
    AceCount                = $a.Access.Count
} | Format-List
```

<a id="ch38-screen-verify-33-18" name="ch38-screen-verify-33-18"></a>

![画面38-1 OU=Domain Controllers の Owner・AreAccessRulesProtected・AceCount](../images/captures/VERIFY-38-18.png)

**画面38-1**　OU=Domain Controllers の Owner・AreAccessRulesProtected・AceCount

[画面38-1](#ch38-screen-verify-33-18)では、`Owner` が `Domain Admins`、`AreAccessRulesProtected` が `False`、`AceCount` が `38`（[画面38-7](#ch38-screen-verify-33-11)のバイナリ解析と同じ件数）となっています。`AreAccessRulesProtected` が `False` なので、この OU は親の継承可能な ACE を受け取れる状態です。

実機で確かめる：[4.2 セキュリティ記述子の構造とフラグを確認する](#ch38-observe-descriptor-fields)

<a id="ch38-dacl-sacl" name="ch38-dacl-sacl"></a>

### 2.3 DACL と SACL

セキュリティ記述子に含まれる 2種類の ACL のうち、DACL はアクセス許否を、SACL は監査条件や整合性ラベルなどを保持し、それぞれ空・NULL の意味や所有者の暗黙権限との関係が異なります。

<a id="ch38-dacl-sacl-41acc3e" name="ch38-dacl-sacl-41acc3e"></a>

#### 2.3.1 一般 Win32 の NULL DACL と空 DACL、AD DS の禁止条件

**NULL DACL は DACL によるアクセス制限を設けず、DACL 評価上はアクセスを許します。これに対して空 DACL は有効な ACL 構造に ACE が0件ある状態であり、通常の DACL 評価では権利を許可しません。**[[1]](#ch38-ref-1) 最後の ACE を削除してできるのは空の DACL であり、NULL DACL とは逆の結果になります。

SDDL でも、空の DACL は `D:` の直後に ACE を持たない形、NULL DACL は `D:NO_ACCESS_CONTROL` と区別して表記されます[[15]](#ch38-ref-15)。「ACL が見えない」という見た目だけでは、読み取り権限の不足、ツール側での未要求、NULL DACL、空 DACL のいずれであるかを区別できません。NULL DACL、空の DACL、ACE のある DACL の違いを次の表で比較します。

| 観点 | NULL DACL | 空の DACL | ACE のある DACL |
|---|---|---|---|
| SDDL の書き方 | `D:NO_ACCESS_CONTROL` | `D:`（後ろは空） | `D:(A;;FA;;;BA)` など |
| 状態 | DACL そのものがない | ACE が 0件の ACL（最後の ACE を消すとこの状態になる） | ACE が 1件以上ある ACL |
| 評価の結果 | 制限なし（DACL の評価ではアクセスを許す） | 誰にも許可しない（通常の DACL 評価では権利を許可しない） | ACE の順に評価し、要求したビットが許可か拒否かで決まる |

表のとおり、一般の Win32 オブジェクトでは、NULL DACL は DACL 自体が存在しないため DACL 評価上アクセスを許可します。一方、空の DACL は ACE が 0件のため通常の DACL 評価では権利を許可せず、ACE がある通常の DACL では先頭からの評価順で結果が決まります。なお、AD DS では NULL DACL の作成自体が禁止されています。

ただし、これは一般の Win32 オブジェクトにおける NULL DACL の意味です。指定・継承・既定のいずれの DACL もない場合に NULL DACL になるという規則[[6]](#ch38-ref-6)は、AD DS のオブジェクト作成には当てはまりません。**AD DS では、DC が管理する記述子の NULL DACL が禁止されています。Lightweight Directory Access Protocol（LDAP）の Add 操作で記述子を明示しながら DACL がない場合、その Add は失敗します。** 記述子自体を省略し、クラスの既定値から生成させる要求は、この失敗の対象になりません[[8]](#ch38-ref-8)[[9]](#ch38-ref-9)。 生成規則では、親の継承、スキーマの既定値、明示の指定が合成されます（[2.6.1節](#ch38-initial-acl-83d2d48)、[第2章 2.6.3節](02-schema.md#ch02-access-control-39ec43a)）。

空 DACL でも、Owner、Owner Rights、特権、整合性ラベルのポリシー（mandatory policy）、オブジェクト型の追加条件などは別の入力として結果に影響します。たとえば空の DACL に Owner Rights の ACE がなければ、所有者が暗黙の READ_CONTROL と WRITE_DAC で DACL を読み直して書き直せます（[2.3.3節](#ch38-dacl-sacl-6ec0c89)）。同様に NULL DACL でも、DACL より前に評価される MIC のラベル制限（[2.5節](#ch38-mandatory-integrity)）[[3]](#ch38-ref-3)や、認証・共有など DACL の外にある制御は残ります。そのため、空 DACL や NULL DACL の結果は、DACL の評価だけでなく、これらの別の入力も含めて判断する必要があります。NULL DACL は特に危険な設計であり、意図した限定的アクセスには正しい主体と操作の ACE を作り、Everyone Full Control への置き換えも避けます。

一般 Win32 の NULL/空の違いは自動継承でも重要です。親に継承可能な ACE が追加されたとき、継承を受ける子の DACL にその ACE が反映される場合があります。逆に最後の継承 ACE が除かれた子は、無制限許可の NULL ではなく空 DACL として残ります。親変更の結果が偶然「制限なし」になることを期待してはなりません。AD DS ではこの一般論に加えて NULL DACL 禁止を適用します。

<a id="ch38-dacl-sacl-341ba17" name="ch38-dacl-sacl-341ba17"></a>

#### 2.3.2 SACL の監査と整合性ラベル

system-audit ACE はどの SID のどの操作を、成功・失敗のどちらで監査するかを表します。FAILED_ACCESS_ACE_FLAG、SUCCESSFUL_ACCESS_ACE_FLAG とアクセスマスクが判断の入力になります。監査 ACE はアクセスの許否には関わりません。DACL で拒否される操作を監査 ACE が許可することも、監査対象から外れたことで操作が許可されることもありません。

監査イベントが記録されるのは、監査ポリシーが有効で、アクセスが対象の SACL の ACE に一致したときだけです[[29]](#ch38-ref-29)。 そのため、イベントを得るには SACL だけでなく、適切な監査ポリシーとログの収集も必要になります。Directory Service Access はオブジェクトへのアクセス（権利の利用など）をイベント 4662で記録し、Directory Service Changes は作成・削除・変更・移動・削除の取り消しを変更前後の値とともに記録します（[第67章 2.5節](67-security-audit-logs.md#ch67-ds-access-changes)、攻撃検知での活用は[第62章 2.3節](62-security-attacks-defense-tier-model.md#ch62-detection-and-correlation)）[[29]](#ch38-ref-29)。詳細な属性読み取りをすべて成功監査するとログ量が大きくなるため、対象・主体・操作・成功／失敗を絞り、ACL 変更や特権属性変更を優先してください。

SACL には、監査 ACE のほかに、MIC の整合性ラベルを表す SYSTEM_MANDATORY_LABEL_ACE が置かれます[[3]](#ch38-ref-3)。 リソース属性や中央アクセス ポリシー（central access policy）の ID を表す ACE も SACL に入ります（[3.5節](#ch38-conditional-ace-cap)）[[21]](#ch38-ref-21)。 ACE の種類は、許可・拒否・監査の3つと、それぞれのオブジェクト固有の形式で 6種類になります[[1]](#ch38-ref-1)。整合性ラベルやリソース属性、中央アクセス ポリシー ID の ACE はこの 6種類に含まれないため、6種類だけでは記述子の全体を表せません。

実機で確かめる：[4.3.1 整合性ラベルを付ける前後のファイルと既定の整合性レベル](#ch38-screen-verify-33-02-a-section)、[4.3.3 SACL 読み取りにおける SeSecurityPrivilege の差と監査記録](#ch38-observe-sacl-privilege)

<a id="ch38-dacl-sacl-6ec0c89" name="ch38-dacl-sacl-6ec0c89"></a>

#### 2.3.3 Owner と Owner Rights

Owner には通常、DACL を読み、変更する暗黙の READ_CONTROL、WRITE_DAC が認められます。これはオブジェクトを共有し直すための仕組みですが、Owner が必ずファイル内容を読めるということではありません。現行の **Owner Rights、SID S-1-3-4**を持つ ACE が対象にある場合、システムは Owner の暗黙の READ_CONTROL/WRITE_DAC を無条件に付与せず、その ACE による制御を使います[[4]](#ch38-ref-4)。

したがって、所有者だからといって常に DACL を変更できるとは限りません。たとえば Owner Rights（`S-1-3-4`）に `READ_CONTROL` だけを与えた ACE を置くと、暗黙の `WRITE_DAC` は使われず、所有者による DACL の変更は拒否されます（[4.3.2節](#ch38-screen-verify-33-03-a-section)）。また、Owner Rights は現在の所有者を表す特殊 SID であるのに対し、CREATOR OWNER は継承時に作成者または所有者の具体的な SID に置き換わります。既存オブジェクトの所有者を変更しても、すでに置き換わった ACE の SID が自動で変わるわけではありません。

AD DS には、Owner Rights ACE とは独立した **BlockOwnerImplicitRights** の条件もあります。CVE-2021-42291 の更新を入れた DC では、次の3つの条件がすべて成り立つとき、Owner に既定で与える暗黙の READ_CONTROL と WRITE_DAC を使わずに権限を評価します[[12]](#ch38-ref-12)[[13]](#ch38-ref-13)。

1. `dSHeuristics` の該当する文字の値が `1`（強制）です。
2. 要求者が Domain Admins にも Enterprise Admins にも属しません。
3. 追加・変更するオブジェクトのクラスが `computer` またはその派生クラスです。

背景には、`computer` の作成者や Owner がそのオブジェクトの記述子を自由に書き換えられると、セキュリティ上重要な属性に任意の値を入れられ、権限の昇格に使われうるという問題があります[[13]](#ch38-ref-13)。 したがって、`computer` の作成者や Owner であるだけでは、`nTSecurityDescriptor` を自由に書き換えられるとは限りません。`computer` オブジェクトの記述子を変更する必要がある主体には、所有権に由来する暗黙の許可に頼らず、DACL で明示の `WRITE_DAC` などを付与してください。

条件に当たるかどうかは、DC に更新が入っているかと、[フォレスト](../GLOSSARY.md#term-forest)の `dSHeuristics` の設定（監査か強制か）で決まります（更新の経緯と設定値は[3.3節](#ch38-version-history)）。所有者の暗黙の権利が適用される条件を[図38-4](#figure-38-security-descriptors-acls-10)に示します。

<a id="figure-38-security-descriptors-acls-10" name="figure-38-security-descriptors-acls-10"></a>

![図38-4 所有者の暗黙の権利が使われる条件](../images/38-security-descriptors-acls-10.png)

**図38-4**　所有者の暗黙の権利が使われる条件

[図38-4](#figure-38-security-descriptors-acls-10)が示すように、所有者が DACL を読み取ったり変更したりする際の暗黙の権利は、無条件に与えられるわけではありません。対象に Owner Rights の ACE があれば暗黙の権利は付与されず、その ACE に書かれた権利だけが所有者に適用されます。Owner Rights の ACE がなくても、BlockOwnerImplicitRights の3つの条件がすべてそろうと暗黙の権利は使えません。どちらにも該当しない場合に限って、所有者は READ_CONTROL と WRITE_DAC で DACL の読み取りと変更ができます。なお、Owner Rights と BlockOwnerImplicitRights は互いに独立した仕組みです。

所有者を変更する権利である WRITE_OWNER と SeTakeOwnershipPrivilege は、DACL を変更する権利とは別に扱われます。AD DS（Windows Server 2008 R2 以降）では、Owner を書き換える [LDAP](../GLOSSARY.md#term-ldap) Modify は、新しい Owner が要求者自身の SID、または要求者のトークンにあって SE_GROUP_OWNER を持ち deny-only でないグループの SID でなければ失敗します。SeRestorePrivilege を持つ場合は例外です[[9]](#ch38-ref-9)。 SeTakeOwnershipPrivilege は、DACL の許可がなくても所有権を取れる特権ですが、設定できる Owner は、保持者が正当に割り当てられる値に限られます。SeRestorePrivilege を持つと、任意の有効なユーザーやグループの SID を所有者にできます[[23]](#ch38-ref-23)。 どちらの特権も、トークンに入っているだけでは使われず、有効化して初めて働きます（[第37章](37-access-tokens.md#ch37-token-fields)）。つまり、通常の所有権の取得は、自分、またはトークンで所有者にできるグループへ変更する操作であり、任意の第三者へ自由に所有者を移す権利ではありません。

<a id="ch38-observe-dsheuristics-owner" name="ch38-observe-dsheuristics-owner"></a>

#### 2.3.4 dSHeuristics の現在値とイベント 3049・3046 の表示

構成 [NC](../GLOSSARY.md#term-nc) の `CN=Directory Service` にある `dSHeuristics` 属性と、DC の `Directory Service` ログに記録されるイベント `3049`・`3046` は、PowerShell やイベントビューアー（`eventvwr.msc` の `Applications and Services Logs` → `Directory Service`）で表示できます。

```powershell
$cfg = (Get-ADRootDSE).configurationNamingContext
Get-ADObject "CN=Directory Service,CN=Windows NT,CN=Services,$cfg" -Properties dSHeuristics |
    Format-List DistinguishedName, dSHeuristics
$ev = Get-WinEvent -FilterHashtable @{ LogName = 'Directory Service'; ProviderName = 'Microsoft-Windows-ActiveDirectory_DomainService'; Id = 3049, 3046 } -MaxEvents 5 -ErrorAction SilentlyContinue
"Event 3049/3046 count on DC01: $(@($ev).Count)"
```

<a id="ch38-screen-verify-33-09" name="ch38-screen-verify-33-09"></a>

![画面38-2 Directory Service の dSHeuristics 未設定状態とイベント 3049・3046 件数](../images/captures/VERIFY-38-09.png)

**画面38-2**　Directory Service の dSHeuristics 未設定状態とイベント 3049・3046 件数

[画面38-2](#ch38-screen-verify-33-09)では、`CN=Directory Service` の `dSHeuristics` が空欄（未設定）であり、第28・29文字とも既定の `0`（監査モード）として動作していることが分かります。続く Directory Service ログの照会結果は `0` 件であり、現時点で非管理者所有者によるコンピューターオブジェクトの暗黙権限変更（監査時の `3049` や強制時の拒否 `3046`）は発生していません。

`dSHeuristics` 第29文字（`BlockOwnerImplicitRights`）の値によって、非 Domain Admins / 非 Enterprise Admins の所有者がコンピューター派生オブジェクトのセキュリティ記述子を変更しようとしたときの動作とイベント記録は次のように変わります[[13]](#ch38-ref-13)。

| `dSHeuristics` 第29文字の設定 | 暗黙の所有者権（`READ_CONTROL`/`WRITE_DAC`）の扱い | `Directory Service` ログに記録されるイベント |
| --- | --- | --- |
| **`0`（既定：監査モード）** | 変更は成功するが、強制時に拒否される操作を監査として記録 | イベント **`3049`**（監査警告） |
| **`1`（強制モード：オン）** | 暗黙の所有者権を使わず評価し、明示 `WRITE_DAC` がなければ **拒否** | イベント **`3046`**（拒否の警告イベント） |
| **`2`（無効：オフ）** | 監査も強化も行わない | `3049` / `3046` とも記録されない |

イベントビューアーの `Directory Service` ログで `3049`・`3046` を読むときの主な確認項目は次のとおりです。`Get-WinEvent` で読むと、`3046` の `ProviderName` は `Microsoft-Windows-ActiveDirectory_DomainService`、タスク カテゴリ（`TaskDisplayName`）は `Security` です。

| イベント ID | ログ名 | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- |
| `3049` | `Directory Service` | 対象コンピューターオブジェクト、要求元のアカウント、暗黙の所有者権に頼った変更操作 | 強制モード（`1`）へ切り替えた場合に拒否される運用やアプリを事前に洗い出せる |
| `3046` | `Directory Service` | 対象オブジェクト、要求元アカウント、暗黙の所有者権を除去したために拒否された変更要求 | 明示的な `WRITE_DAC` 許可を委任すべきか、不正な権限変更かを切り分けられる |

さらに詳しく：[3.3 現行のバージョンと歴史的背景](#ch38-version-history)、[3.6 設定値・既定値・上限の一覧](#ch38-settings-limits)

実機で確かめる：[4.3.2 Owner Rights の ACE を足すと所有者の DACL 変更が拒否される](#ch38-screen-verify-33-03-a-section)

<a id="ch38-ace-evaluation" name="ch38-ace-evaluation"></a>

### 2.4 アクセス チェックの評価順序

DACL によるアクセス判定は、要求されたビットマスクを格納順の ACE で順に満たしていく仕組みで動き、ACE の並び順と要求マスクの広さがそのまま成否を左右します。

<a id="ch38-ace-evaluation-1cb2417" name="ch38-ace-evaluation-1cb2417"></a>

#### 2.4.1 基本の判断

通常の DACL による指定アクセス要求の概念モデルでは、まだ許可されていない要求ビットを残余マスクとして追跡します。主体 SID に一致し、現在対象へ適用される ACE を格納順で調べます。Deny ACE が残余要求ビットを拒否すれば失敗となり、Allow ACE でビットが満たされれば残余から除かれます。すべてを満たした時点で成功し、最後まで未許可ビットが残れば暗黙に拒否します[[1]](#ch38-ref-1)[[2]](#ch38-ref-2)。

この説明は、通常の指定マスク要求の基本モデルです。MAXIMUM_ALLOWED や object type list を伴うアクセス チェック、制限付きトークンには個別の評価規則があります（[2.4.4節](#ch38-ace-evaluation-a9291d0)）。条件付き ACE（conditional ACE）や中央アクセス ポリシー（central access policy）では、クレームとリソース属性も加わります（[3.5節](#ch38-conditional-ace-cap)）。同じ ACL でも、API、要求マスク、トークンによって結果が変わるので、実際に判断した API、対象型、トークン、要求マスクを記録してください。

<a id="ch38-ace-evaluation-2d415fd" name="ch38-ace-evaluation-2d415fd"></a>

#### 2.4.2 正規順序

現行 Win32 の ACE の正規順序（canonical order）は次のとおりです[[2]](#ch38-ref-2)。

1. すべての明示 ACE が、継承 ACE より前に並びます。
2. 明示 ACE の中では、Deny が Allow より前に並びます。
3. 継承 ACE は、親由来、祖父母由来、さらに上の祖先由来の順で並びます。
4. **各継承元の階層ごとに**、Deny が Allow より前に並びます。

「Deny を全部先頭へ、Allow を全部後方へ並べる」は正しい説明ではありません。明示 Allow は祖先から継承した Deny より前に並びます。したがって指定した要求権が明示 Allow で満たされれば、後方の継承 Deny を読む前に成功することがあります。明示 Deny と明示 Allow が同じ要求ビットへ一致すると、前者が先に拒否します。異なるビットや異なる GUID の ACE を「許可と拒否が衝突している」と一括りにはできません。正規の並び順と、よくある誤解との違いを[図38-5](#figure-38-security-descriptors-acls-02)で対比します。

<a id="figure-38-security-descriptors-acls-02" name="figure-38-security-descriptors-acls-02"></a>

![図38-5 祖先階層ごとの DACL 正規順序](../images/38-security-descriptors-acls-02.png)

**図38-5**　祖先階層ごとの DACL 正規順序

[図38-5](#figure-38-security-descriptors-acls-02)のとおり、正規順序は「すべての Deny を先頭に集める」のではなく、明示 Deny、明示 Allow、親の Deny／Allow、祖父母の Deny／Allow のように祖先階層ごとに並びます。この順序はそのままアクセス評価に影響します。一般の Win32 で生の ACE 追加 API が ACE を末尾へ付加する場合、正しい順序を構築する責任は呼び出し側にあります[[2]](#ch38-ref-2)。 これに対して AD DS では、[フォレスト機能レベル](../GLOSSARY.md#term-ffl)（FFL）が Windows Server 2003 以上で、`dSHeuristics` の `fDontStandardizeSDs`（第12文字）が既定（`0`：FALSE）のとき、DC が ACE を正規の順序に並べ替えて保存します[[8]](#ch38-ref-8)[[35]](#ch38-ref-35)。[画面38-8a](#ch38-screen-verify-33-01-a)で明示の ACE が先に並ぶのも、この順序によります。

<a id="ch38-ace-evaluation-b7756ac" name="ch38-ace-evaluation-b7756ac"></a>

#### 2.4.3 具体的なマスク評価

架空例として、利用者 U が Ops と Readers の両方に所属し、ファイルの READ_DATA と WRITE_DATA を一回で要求します。最初の明示 Deny が Ops の WRITE_DATA を拒否すれば、後の Readers の READ_DATA 許可で要求全体を救えません。拒否されているのは WRITE ビットであり、「読む権利もない」とは限りません。読み取りだけを要求すると成功し得ます。同じ ACL に2つの要求を当てた場合の結果の違いを[図38-6](#figure-38-security-descriptors-acls-12)で比較します。

<a id="figure-38-security-descriptors-acls-12" name="figure-38-security-descriptors-acls-12"></a>

![図38-6 同じ DACL に当てる2つの要求](../images/38-security-descriptors-acls-12.png)

**図38-6**　同じ DACL に当てる2つの要求

[図38-6](#figure-38-security-descriptors-acls-12)では、同じ DACL に対して要求マスクが違うと判定結果が変わることを示しています。読み取りと書き込みを同時に要求すると、先頭の ACE 1 の Deny が WRITE_DATA に一致した時点で要求全体が拒否され、後続の ACE 2 は評価されません。一方、読み取りだけを要求すると ACE 1 には該当せず、続く ACE 2 の Allow で READ_DATA が満たされて許可されます。

ユーザーアカウント制御（UAC）の昇格していないトークンでは、Administrators が deny-only になります（[画面38-11a](#ch38-screen-verify-33-03-a)の状態）。deny-only のグループ SID は、Allow ACE の一致には使われず、Deny の一致には使われます。そのため、昇格していない管理者のトークンでは、Administrators グループの Allow ACE は一致しません。制限付きトークンでは、通常の SID の群と制限 SID の群の両方の条件を満たす必要があり、単純に権限を足し合わせるモデルでは説明できません。

実機で確かめる：[4.4.1 要求マスクの違いと明示 Allow・継承 Deny の評価順を確認する](#ch38-screen-verify-33-05-a-section)

<a id="ch38-ace-evaluation-a9291d0" name="ch38-ace-evaluation-a9291d0"></a>

#### 2.4.4 API と要求マスクによる結果の違い

AccessCheck は、呼び出し元のトークン、セキュリティ記述子、要求するアクセス権（desired access）、汎用権利の対応表（generic mapping）などを入力にして、アクセスを判断します。対象の型が固有の権利（specific rights）を定義していても、アプリケーションが汎用権利（generic rights）を対応するマスクへ正しく変換しなければ、画面に出る権利名と実際の判定が一致しません。オブジェクト固有のアクセス（object-specific access）では、対象の属性やクラスの GUID に基づく適切な型情報を使う必要があります。

READ だけを必要とするタスクで GENERIC_ALL を要求すれば、要求に含まれる余分なビットが許可されていないので、要求全体が失敗します。診断で Read GUI が成功し、アプリケーションが Access denied でも、ACL が矛盾しているとは限りません。同じ対象に対する要求アクセス権（desired access）が違うことがあるからです。管理者へ昇格すると動く場合も、要求の広さ、有効な SID、特権、MIC を分けて原因を特定してください。

MAXIMUM_ALLOWED は利用可能な最大権利を求める要求で、通常の「このビットをすべて欲しい」要求と評価条件が違います。制限付きトークンや deny-only のグループ、条件付き ACE（callback/conditional ACE）、中央アクセス ポリシー（central access policy）を使う対象では、通常の Allow ACE に加えて制限 SID や条件式の評価が重なります（[3.5節](#ch38-conditional-ace-cap)）。通常のユーザーやグループの Allow を足し合わせるだけでは結果は決まりません。本章の残余マスクモデルは基本 DACL の指定要求を理解するためのもので、全 API の完全な再実装仕様ではありません。

アクセス チェックには、偽装中はスレッドの偽装トークンが使われます[[7]](#ch38-ref-7)。 そのため、Windows サービスが利用者を偽装する場合、実効主体はサービスのプロセスのアカウントとは限りません。逆に、利用者の操作を受けたサービスが偽装せず、自分のアカウントでファイルを開くなら、アクセス判断はそのサービス側のコンテキストで行われます。「利用者にファイルの読み取り権限があるからサービスが読める」「サービスに読み取り権限があるから利用者も直接読める」は、どちらも誤りです。

アプリケーションが AccessCheck で判断した後に、別のハンドルを別の主体で開く場合など、API の使い方自体が安全性を左右します。公開されていない実装を推測して説明せず、実際のログオンのコンテキスト、監査、要求マスク、対象のパス、ベンダーの資料を照合して判断してください。ディレクトリの検索結果に属性が返らない場合も、検索フィルター、属性の存在、読み取りの許可、機密属性の追加条件（[第2章 2.6.2節](02-schema.md#ch02-access-control-5c48bf9)）などを分けて調べます。

さらに詳しく：[3.1 ACL と ACE のバイナリ構造](#ch38-ace-binary)、[3.3 現行のバージョンと歴史的背景](#ch38-version-history)、[3.5 条件付き ACE と中央アクセス ポリシー](#ch38-conditional-ace-cap)

実機で確かめる：[4.4 ACE の順序とアクセスの成否を確認する](#ch38-observe-ace-evaluation)、[4.9 アクセス制御が期待どおりに働かない箇所を確認する](#ch38-acl-diagnosis)

<a id="ch38-mandatory-integrity" name="ch38-mandatory-integrity"></a>

### 2.5 強制整合性制御（MIC）と DACL の評価順

Mandatory Integrity Control は、トークンの整合性レベルと対象のラベルとそのポリシー（mandatory policy）によって、DACL とは別の制約を課します。**MIC の評価は DACL のアクセス チェックより先**に行われます[[3]](#ch38-ref-3)。低整合性プロセスが中整合性オブジェクトへ書き込もうとすると、DACL でそのユーザーに Write があっても NO_WRITE_UP により拒否され得ます。ラベルを付けたファイルへ書き込む際の評価順を[図38-7](#figure-38-security-descriptors-acls-13)に示します。

<a id="figure-38-security-descriptors-acls-13" name="figure-38-security-descriptors-acls-13"></a>

![図38-7 MIC が DACL より先に書き込みを止める](../images/38-security-descriptors-acls-13.png)

**図38-7**　MIC が DACL より先に書き込みを止める

[図38-7](#figure-38-security-descriptors-acls-13)から分かるとおり、書き込み要求はまず MIC で検査され、その後で DACL が評価されます。対象のファイルが SACL に High の整合性ラベルを持ち、DACL で Users に Modify を許可していても、Medium で動作するシェルからの書き込みは MIC の NO_WRITE_UP によって DACL を読む前に拒否されます。[画面38-9c](#ch38-screen-verify-33-02-c)で `Add-Content` が失敗するのは、この順序によります。

代表的なレベルは Low、Medium、High、System です。標準ユーザーのプロセスは Medium、昇格したプロセスは High で動き、ラベルのないオブジェクトは Medium として扱われます。オブジェクトのラベルの既定のポリシーは NO_WRITE_UP なので、既定では、低い整合性のプロセスは Medium のファイルを読めても書けません[[3]](#ch38-ref-3)。 [画面38-9b](#ch38-screen-verify-33-02-b)の `ML;;NW;;;HI` が、High のラベルに NO_WRITE_UP を付けた例です。SYSTEM_MANDATORY_LABEL_NO_WRITE_UP、NO_READ_UP、NO_EXECUTE_UP は、低い整合性から高い対象への書き込み、読み取り、実行をそれぞれ制限するポリシーのビットです。ただし、NO_READ_UP がすべてのオブジェクトで既定有効になるわけではないため、対象オブジェクトに実際に付いたラベルのポリシーを確認してください。

MIC は DACL の前に制限を足す仕組みであり、新しい許可を増やすものではありません[[3]](#ch38-ref-3)。 High で動いていても DACL の拒否はそのまま適用されます。AD DS のオブジェクトに対する委任が足りないときに、利用者の端末の整合性レベルを上げても補えません。同様に、Medium のプロセスが Medium のファイルを開く場合も DACL の許可が別途必要です。整合性レベルは、ドメインの階層、OU、ユーザーの機密分類、ファイルの秘密ラベルとは別の概念です。MIC は Windows オブジェクトに対する実行コンテキストの隔離を、AD DS の DACL はディレクトリ操作の権利を、それぞれ扱います。

さらに詳しく：[3.6 設定値・既定値・上限の一覧](#ch38-settings-limits)、[第37章 3.4節](37-access-tokens.md#ch37-claims-integrity)

実機で確かめる：[4.3.1 整合性ラベルを付ける前後のファイルと既定の整合性レベル](#ch38-screen-verify-33-02-a-section)

<a id="ch38-initial-acl" name="ch38-initial-acl"></a>

### 2.6 新しいオブジェクトに ACL が作られる過程

セキュリティ記述子の生成元には、作成プロセスが渡す明示の記述子、親コンテナーの継承可能な ACE、対象型の既定値、作成者のトークンの既定の Owner と既定の DACL などがあります。一般の Win32 オブジェクトで DACL が決まる順序は次のとおりです[[27]](#ch38-ref-27)。

1. 作成者が記述子を渡した場合は、その DACL を使います。SE_DACL_PROTECTED がなければ、親の継承可能な ACE を合わせます。
2. 渡さなかった場合は、親の継承可能な ACE から作ります。
3. それもなければ、作成者のトークンの既定の DACL を使います。
4. どれもなければ、DACL なし（NULL DACL）になります。

優先と合成の条件は、対象の API とオブジェクト型によって異なります。明示の記述子を指定しても親の継承が完全に不要になるとは限らず、継承保護の指定も合わせて評価されます[[1]](#ch38-ref-1)。AD オブジェクトの生成規則はこれとは別です（[2.6.1節](#ch38-initial-acl-83d2d48)）[[27]](#ch38-ref-27)。

AD DS ではクラススキーマの defaultSecurityDescriptor が関係します。ユーザー、グループ、コンピューターという型の既定値と、親 OU の対象クラス限定継承、作成者の指定を組み合わせて初期の記述子を作ります。AD DS では NULL DACL が禁止されており、Owner の既定値にも NC と要求者から求める Default Administrators Group（DAG）を用いるため、一般 Win32 のトークンの既定値だけでは説明できません[[8]](#ch38-ref-8)[[10]](#ch38-ref-10)[[11]](#ch38-ref-11)[[14]](#ch38-ref-14)。defaultSecurityDescriptor の変更は、既存の全オブジェクトの ACL を即座に再生成する操作ではありません。defaultSecurityDescriptor が決めるのは新しく作るオブジェクトの初期 ACL であり、既存のオブジェクトに届くのは親の継承可能な ACE の伝播です。初期のセキュリティ記述子が組み立てられる材料の組み合わせを[図38-8](#figure-38-security-descriptors-acls-14)に示します。

<a id="figure-38-security-descriptors-acls-14" name="figure-38-security-descriptors-acls-14"></a>

![図38-8 新しい AD オブジェクトの記述子の材料](../images/38-security-descriptors-acls-14.png)

**図38-8**　新しい AD オブジェクトの記述子の材料

[図38-8](#figure-38-security-descriptors-acls-14)のとおり、新しい AD オブジェクトの記述子は4つの材料から組み立てられます。初期の DACL と SACL の基には、LDAP Add で明示的に指定されたセキュリティ記述子か、省略時のクラスの既定値（defaultSecurityDescriptor）が使われます。そこへ親オブジェクトの継承可能な ACE と、Owner・Group の既定値が加わり、DC が1つの記述子として確定します。既定設定では、DC は ACE を正規順序に並べ替えて保存し、NULL DACL は作りません。

同じ OU で同じ管理者が作ったオブジェクトでも、型、作成 API、明示記述子、親の継承状態が違えば初期 ACL が違います。初期 ACL の作成後も、移行ツールが持ち込んだ明示 ACE、古いアプリケーションが独自に設定した Owner、継承保護の設定は、オブジェクトに残ります。新しい OU へ移動しても、すべての ACL が標準になるとは限りません。

SACL の作成も、明示の SACL、親の継承、型の既定の SACL などが関わります。SACL の監査の部分を読み書きするには ACCESS_SYSTEM_SECURITY が要り、それは SeSecurityPrivilege が有効なときだけ与えられます[[22]](#ch38-ref-22)。 一方、DACL は READ_CONTROL で確認できます。整合性ラベルは、読むには READ_CONTROL、変えるには WRITE_OWNER が要ります[[21]](#ch38-ref-21)。 したがって、「SACL を読めないから DACL も不明」という理解も、「READ_CONTROL があるから監査も編集できる」という理解も、どちらも誤りです。

<a id="ch38-initial-acl-83d2d48" name="ch38-initial-acl-83d2d48"></a>

#### 2.6.1 AD DS の新規オブジェクトの生成規則

一般の Win32 の規則[[6]](#ch38-ref-6)とは異なり、AD DS では DC が管理する記述子の NULL DACL が禁止され、明示的な LDAP Add でも DACL の有無が検証されます[[8]](#ch38-ref-8)[[9]](#ch38-ref-9)[[14]](#ch38-ref-14)。この生成規則では、親の継承、スキーマの既定値、明示の指定、トークンの既定値が組み合わされ、どれか1つだけで決まることはありません。

LDAP Add でセキュリティ記述子（SD）を明示した場合、その DACL/SACL を入力とし、明示 ACE を権威データとして扱います。クライアントが同時に送った継承 ACE をそのまま信用せず、DC は親と対象クラスから継承分を再計算します。明示 SD 値に DACL がなければ Add は unwillingToPerform で失敗し、無制限の NULL DACL のオブジェクトを作ることはありません。一方、SACL がない場合は失敗せず、NULL の SACL が書かれます[[8]](#ch38-ref-8)[[9]](#ch38-ref-9)。

SD を省略した Add では、対象の最も具体的な structural objectClass に対応する classSchema の defaultSecurityDescriptor から、初期の SD を求めます。この SDDL は、ドメイン SID とフォレストルートドメイン SID の文脈でバイナリへ変換されます。たとえば Domain Admins のような略号はそのドメインの SID で、Enterprise Admins はフォレストルートドメインの SID で解決されます（[画面38-14a](#ch38-screen-verify-33-08-a)）[[14]](#ch38-ref-14)。 そのうえで、Owner/Group の既定の処理と親の継承が組み合わされます。アプリケーション NC では、crossRef の `msDS-SDReferenceDomain` が指すドメインが、既定の記述子にある `DA` などのドメイン相対の略号を解釈する基準になります。親 SD を合成する CreateSecurityDescriptor の処理では、NC ルートは親なし、継承保護された ACL は親の継承なしとして扱い、AD では IsContainerObject を TRUE として、クラス GUID などを用います[[8]](#ch38-ref-8)[[14]](#ch38-ref-14)。

独自クラスの既定値が不十分だと、その型のオブジェクトはすべて、その既定値と親の継承だけで作られてしまいます。「新しいクラスだから ACL が空でもよい」「アプリケーションが作成できれば安全」とはなりません。独自クラスの defaultSecurityDescriptor、明示 SD、対象 OU の継承、Owner、SACL を合わせて試験します。NULL DACL の扱いは、一般の Win32 オブジェクトと AD DS で異なります。既存オブジェクトの標準化は、新規作成の規則とは別の変更として計画してください。

Owner を指定しない、または OWNER 指定で Owner が NULL の場合、DC はまず DAG を、NC の位置と要求者の所属から順序付きで求めます。要求者が DAG のメンバーである場合はそのグループの SID、そうでなければ要求者の TokenOwner、さらにそれがなければユーザーの SID を Owner へ設定します。Owner SID そのものは NULL を許しません。DC の機能レベルが Windows Server 2008以上で DAG を Owner の既定に使った場合、Group にも同じ SID を設定します[[8]](#ch38-ref-8)[[10]](#ch38-ref-10)[[11]](#ch38-ref-11)。 DAG は、Owner を書き込むときのアクセス検査にも使われます[[11]](#ch38-ref-11)。

DAG は、対象の NC の種類と要求者の所属から、次の表の順で決まります。

|対象 NC|DAG を決める所属の優先順。最初に成立したものを使う|
|---|---|
|Domain NC|そのドメインの Domain Admins → フォレストの Enterprise Admins → 未定義|
|Configuration NC|Enterprise Admins → 現在 DC のドメインの Domain Admins → 未定義|
|Schema NC|Schema Admins → Enterprise Admins → 現在 DC のドメインの Domain Admins → 未定義|
|Application NC|`msDS-SDReferenceDomain` が指すドメインの Domain Admins → Enterprise Admins → 未定義|

作成者が管理者でも、Owner が常に Built-in Administrators になるとは限りません。作成者が Enterprise Admins のメンバーでも、Enterprise Admins が DAG の最優先になるのは Configuration NC だけです。Owner を指定しない場合は、対象 NC の DAG、要求者の TokenOwner、ユーザーの SID の順に決まります。Owner を明示した場合は、その Owner が妥当かを確認してください。セキュリティ記述子の Group は、通常の DACL のグループ評価には使われませんが、作成時にはこの Group の既定値の規則で値が設定されます[[10]](#ch38-ref-10)[[11]](#ch38-ref-11)。

架空例として、アプリケーションが OU-X にユーザーを作る際に独自 DACL を渡します。親 OU-X にはユーザー限定 Reset Password をヘルプデスクへ継承する ACE があります。作成時に継承保護がなければ、アプリケーションの DACL に親委任が合成されます。保護した場合は親委任が入らず、同じ OU の他ユーザーと挙動が違います。これをグループ不足と誤認してヘルプデスクへドメイン全体の権利を足すべきではありません。

別例として、class の default DACL に管理者の許可があり、親 OU には属性限定の委任があります。新オブジェクトでは default と継承が共存します。親の委任を消しても、class 既定に由来する明示 ACE まで消えるわけではありません。全権限を撤回できたかは、子の実際の DACL とその生成元を調べて判断します。

さらに詳しく：[3.4 Self-relative と absolute](#ch38-descriptor-fields-16c66bc)、[3.6 設定値・既定値・上限の一覧](#ch38-settings-limits)

<a id="ch38-observe-nc-owners-comparison" name="ch38-observe-nc-owners-comparison"></a>

#### 2.6.2 ドメイン NC・構成 NC・スキーマ NC の Owner と Group の表示

ドメイン NC・構成 NC・スキーマ NC の各先頭オブジェクトのセキュリティ記述子を読むと、NC ごとの所有者（`Owner`）とプライマリ グループ（`Group`）の違いが表れます。

```powershell
$r = Get-ADRootDSE
@($r.defaultNamingContext, $r.configurationNamingContext, $r.schemaNamingContext) | ForEach-Object {
    $a = Get-Acl "AD:\$_"
    [pscustomobject]@{ NC = $_; Owner = $a.Owner; Group = $a.Group }
} | Format-Table -AutoSize
```

<a id="ch38-screen-verify-33-16" name="ch38-screen-verify-33-16"></a>

![画面38-3 3つの名前付けコンテキスト（Domain・Configuration・Schema）の Owner/Group 比較](../images/captures/VERIFY-38-16.png)

**画面38-3**　3つの名前付けコンテキスト（Domain・Configuration・Schema）の Owner/Group 比較

[画面38-3](#ch38-screen-verify-33-16)では、構成 NC（`CN=Configuration,...`）の `Owner` と `Group` が `Enterprise Admins`、スキーマ NC（`CN=Schema,CN=Configuration,...`）が `Schema Admins`、ドメイン NC ルート（`DC=ad,...`）が `BUILTIN\Administrators` です。NC ごとに先頭のオブジェクトの所有者が違うことが分かります。ドメイン NC 内に Domain Admins が後から作った子オブジェクトの所有者は `Domain Admins` です（[画面38-14b](#ch38-screen-verify-33-08-b)、[画面38-1](#ch38-screen-verify-33-18)）。

実機で確かめる：[4.5.1 user クラスの defaultSecurityDescriptor](#ch38-screen-verify-33-08-a-section)、[4.5.2 新規作成フォルダーの所有者と継承保護フラグを確認する](#ch38-observe-temp-dir-owner-acl)

<a id="ch38-ace-inheritance" name="ch38-ace-inheritance"></a>

### 2.7 継承フラグと伝播

継承フラグは、ある ACE が現在のオブジェクトに対して有効か、下位への伝播専用か、どこまで再継承するかを決めます。

|ACE ヘッダーのフラグ|意味|設計上の確認|
|---|---|---|
|OBJECT_INHERIT_ACE（`OI`）|非コンテナーの子には有効な ACE として、コンテナーの子には継承専用の ACE として継承される（NO_PROPAGATE がなければ）|NTFS と AD の型固有規則を区別|
|CONTAINER_INHERIT_ACE（`CI`）|コンテナーの子に有効な ACE として継承され、さらに下へ伝わる（NO_PROPAGATE がなければ）。非コンテナーの子には影響しない|下位 OU へ伝播するだけか、現在の対象にも有効か|
|INHERIT_ONLY_ACE（`IO`）|付いているオブジェクト自身のアクセスは制御しない。継承のための ACE|OU 上の表示だけでその OU 自体の操作許可としない|
|NO_PROPAGATE_INHERIT_ACE（`NP`）|子に継承されるときに OI と CI が外され、孫へは伝わらない|直下と深い子孫で結果が違う|
|INHERITED_ACE（`ID`）|祖先から受けた ACE である（システムが付ける）|編集すべき元の親を特定する|

AD では、記述子を計算するときにすべてのオブジェクトをコンテナーとして扱います（IsContainerObject は常に TRUE）[[8]](#ch38-ref-8)。 そのため、AD の ACE の継承は CONTAINER_INHERIT（`CI`）で決まります（[画面38-8a](#ch38-screen-verify-33-01-a)の `CI`）。NTFS のフォルダーで OBJECT_INHERIT だけの ACE が階層を下る仕組みを[図38-9](#figure-38-security-descriptors-acls-15)に示します。

<a id="figure-38-security-descriptors-acls-15" name="figure-38-security-descriptors-acls-15"></a>

![図38-9 OI の ACE がフォルダー階層を下る様子](../images/38-security-descriptors-acls-15.png)

**図38-9**　OI の ACE がフォルダー階層を下る様子

[図38-9](#figure-38-security-descriptors-acls-15)のように、フォルダー `Inh` に利用者への `(OI)(R)` を設定すると、ACE はフォルダー `Inh` 自身と、配下のファイル `f1.txt` および `f2.txt` で有効になります。途中のサブフォルダー `Child` と `GrandChild` には継承専用を示す `(IO)` が付くため、フォルダー自身へのアクセス権としては適用されずに下位へだけ伝播し、ファイルに到達した段階で再び有効になります（実機の出力は[画面38-16a](#ch38-screen-verify-33-06-a)）。

<a id="ch38-ace-inheritance-9e97ae7" name="ch38-ace-inheritance-9e97ae7"></a>

#### 2.7.1 コンテナーを通過する ACE

NTFS でファイルだけへ適用する ACE がフォルダーに伝わると、そのフォルダーでは inherit-only として保持され、下位ファイルに到達して有効になる場合があります。コンテナー上に ACE があるのに対象操作が許可されないのは、この伝播専用の性質によります。INHERIT_ONLY を「無効なので削除してよい ACE」とみなすと、その先への委任を壊します。

AD DS では InheritedObjectType の GUID がクラスを限定し、継承フラグと組み合わせて適用を判断します。InheritedObjectType を持つ継承の ACE は、子の最も具体的な構造クラス（と動的な補助クラス）がその型に当たらなければ、INHERIT_ONLY が付いて、適用されない ACE として子に残ります[[8]](#ch38-ref-8)。 例は、[画面38-8a](#ch38-screen-verify-33-01-a)の `(OA;CIIOID;CR;00299570-…;bf967aba-…;…)` です。そのため、ユーザーへのパスワードリセットの ACE が途中の OU に見えることと、OU 自体を変更できることは別です。ObjectType と InheritedObjectType の両 GUID、ACE が現在有効か継承専用か、子の側で保護されているかを確かめます。

<a id="ch38-ace-inheritance-d199dbf" name="ch38-ace-inheritance-d199dbf"></a>

#### 2.7.2 既存オブジェクトへの伝播

親の継承可能 DACL/SACL を変更すると、対象型がサポートする自動継承により既存の子にも変更が反映されます。旧 Windows NT の「作成時だけ継承」とは異なります[[1]](#ch38-ref-1)。 子の明示 ACE は通常の継承更新だけで消えるものではありません。継承更新では親由来の ACE を差し替え、子が明示した継承可能な ACE は差し替えの対象にならず、そのまま子の下位のオブジェクトへ伝播します。

親で全子オブジェクトの許可を置換する類の操作は、単なる継承の更新ではありません。子の明示の ACE や保護の設定にも影響し得ます。子の明示の ACE や保護には、業務アプリケーションの個別の許可が含まれていることがあり、置換するとそれが消えるからです。そのため、障害対応の最初の手段として全子オブジェクトを標準 ACL へ一括で戻すことは避け、先に親と子の差分、保護設定、委任の意図、対象型の既定の ACL を取得して限定的に修正してください。

NTFS のフォルダーで、親の継承可能な ACE を読み取りから変更へ書き換えると、通常の自動継承では子にある親由来の行が新しい内容に変わります。子の明示 ACE や、子の継承を保護している場合は分けて読みます。親の ACE を書き換えた前後の変化を[図38-10](#figure-38-security-descriptors-acls-06)で比較します。

<a id="figure-38-security-descriptors-acls-06" name="figure-38-security-descriptors-acls-06"></a>

![図38-10 親の ACE を変更したときに差し替わる行](../images/38-security-descriptors-acls-06.png)

**図38-10**　親の ACE を変更したときに差し替わる行

[図38-10](#figure-38-security-descriptors-acls-06)のとおり、自動継承が有効な子フォルダーでは、ACL にある行のうち親から継承した行だけが「読み取り」から「変更」へ差し替わります。子に明示設定したグループ B の行はそのまま残ります。一方、途中で継承を保護した子には、親の変更がそのまま反映されません。

<a id="ch38-ace-inheritance-34cddf4" name="ch38-ace-inheritance-34cddf4"></a>

#### 2.7.3 移動と複製による更新の時差

OU を変えると親コンテナーと継承経路が変わります。旧親由来の権利が失われ、新親の権利が現れ、明示 ACE は残る場合があります。DACL が継承保護されていれば、新しい親の ACE は入りません。OU を移動すると、DC は移動を確定する時点で、移動したオブジェクトの記述子を新しい親に合わせて計算し直します。その下のオブジェクトは、移動の処理とは別に、後から更新されます[[9]](#ch38-ref-9)。 移動の業務承認と権限変更の承認は同じではありません。利用者の部署を変えたつもりで、そのアカウントを管理できるグループまで入れ替わることがあります。

AD DS では、変更を受けた DC でのセキュリティ記述子の伝播と、DC 間の[ディレクトリ複製](../GLOSSARY.md#term-ad-replication)が、別々に進みます。親の記述子を変えたときも、子孫の更新は変更処理とは別にあとから進みます[[9]](#ch38-ref-9)。複製で記述子の変更を受け取った DC は、受け取った値をそのまま使わず、自分で子孫の継承 ACE を親と一致させます[[9]](#ch38-ref-9)。そのため、DC ごと、時刻ごとに見える ACL が違うことがあります。収束時間を固定値で仮定せず、対象 DC、更新元、継承元、複製の成功時刻を照合します。

<a id="ch38-ace-inheritance-e4aa020" name="ch38-ace-inheritance-e4aa020"></a>

#### 2.7.4 継承の組み合わせの具体例と試験

NTFS で親に OBJECT_INHERIT だけの ACE がある場合、非コンテナーの子では有効な ACE として使われ、コンテナーの子では継承専用になります（[画面38-16a](#ch38-screen-verify-33-06-a)）。CONTAINER_INHERIT だけなら、非コンテナーの子には影響せず、コンテナーの子で有効になります。両方があれば、どちらの子でも有効になります。NO_PROPAGATE では、子に継承されるときに OBJECT_INHERIT と CONTAINER_INHERIT が外れ、孫へは伝わりません[[1]](#ch38-ref-1)[[25]](#ch38-ref-25)[[26]](#ch38-ref-26)。

CREATOR OWNER や generic rights を持つ ACE は、子で有効になる継承の ACE では、具体的な SID と型固有の権利（specific rights）に置き換えられます。継承専用の ACE では置き換えずに、そのまま残します[[25]](#ch38-ref-25)[[8]](#ch38-ref-8)。 AD では、CREATOR OWNER を使った適用されない（継承専用の）ACE に、現在の Owner に与える有効な ACE が対で付きます[[8]](#ch38-ref-8)。 したがって、見た目の似た2つの ACE が並んでいても、単なる無駄な重複とは限りません。継承経路と、置き換え前後の違いを確認してから整理してください。

AD DS でユーザークラス限定 Reset Password を OU-A の子孫に継承させる場合、OU-A 自身に Reset Password という操作があるわけではありません。中間 OU に表示される ACE は、ユーザーへ届くための情報です。ユーザーオブジェクトの DACL が継承保護されていれば、ACE はそこで止まります。子が user 以外のクラスなら、クラス限定の ACE は適用されません。

試験では、新規の子だけでなく、既存の子、深い階層の子、保護された子、別クラスの子、移動した子、および元の親から ACE を削除した後の状態を確認してください。新規の子だけを試すと、既存の子への伝播や保護の例外を見落とすからです。親の変更で既存の子に新しい継承 ACE が入っても、子の明示 Allow が残っている可能性があります。継承された Deny は子の明示 Allow より後に評価されるので、親に Deny を追加しても、同じ権利を許可している子の明示 Allow は取り消せません。

試験ケースごとに確かめる構造と注意点は次のとおりです。

|試験ケース|検証する構造|注意点|
|---|---|---|
|新規 User 作成|スキーマの既定値＋親の継承＋明示の指定|初期生成と後続伝播の区別|
|既存 User への親 ACE 追加|AUTO_INHERITED など、子オブジェクトの実 DACL|新規オブジェクトだけ試して終わらない|
|深い OU の User|inherit-only、class 限定、深度|中間 OU の表示と実適用の区別|
|保護アカウント|PROTECTED、AdminSDHolder、SDProp|OU 委任が届かない正常例外|
|OU 移動|旧/新継承、明示 ACE、保護|人事移動が管理権限を変える|
|親委任撤回|子オブジェクトの他 Allow、Owner、特権|継承 ACE を消すだけで全経路撤回ではない|
|SACL 変更|監査ポリシーと実際のアクセス|SACL があるだけでログが出るとは限らない|

<a id="ch38-observe-class-specific-inherited-ace" name="ch38-observe-class-specific-inherited-ace"></a>

#### 2.7.5 OU=Domain Controllers のクラス限定継承 ACE の表示

`OU=Domain Controllers` のセキュリティ記述子には、OU 自体ではなく配下の特定クラスにだけ継承される ACE が含まれます。ドメインコントローラー上の昇格した PowerShell で `InheritedObjectType` が空でない ACE を抽出すると、継承範囲（`InheritanceType`）が表示されます（GUID の構造は[3.1.3節](#ch38-ace-binary-e0aeecd)）。

```powershell
Import-Module ActiveDirectory
(Get-Acl 'AD:\OU=Domain Controllers,DC=ad,DC=example,DC=com').Access |
    Where-Object { $_.InheritedObjectType -ne [guid]::Empty } |
    Select-Object -First 8 IdentityReference, ActiveDirectoryRights, InheritanceType |
    Format-Table -AutoSize
```

<a id="ch38-screen-verify-33-17" name="ch38-screen-verify-33-17"></a>

![画面38-4 OU=Domain Controllers における InheritedObjectType 付き継承 ACE 一覧](../images/captures/VERIFY-38-17.png)

**画面38-4**　OU=Domain Controllers における InheritedObjectType 付き継承 ACE 一覧

[画面38-4](#ch38-screen-verify-33-17)では、抽出された先頭 8行すべての `InheritanceType` が `Descendents`（SDDL の `CI`＋`IO` に相当する子孫オブジェクト専用）になっています。`S-1-5-32-554`（`Pre-Windows 2000 Compatible Access`）への `ReadProperty` など、OU 自体への操作を許さず配下の特定クラスにだけ適用する ACE が OU 上に保持されていることが確認できます。ディレクトリ同期ツールなどを導入した環境では、そのサービス アカウント向けのクラス限定 ACE も同様に `Descendents` として並びます。

<a id="ch38-observe-ntfs-inheritance-flags" name="ch38-observe-ntfs-inheritance-flags"></a>

#### 2.7.6 NTFS ファイルの IsInherited と InheritanceFlags の表示

非コンテナーであるファイルへ親フォルダーから継承された ACE は、`IsInherited` が `True`、`InheritanceFlags` が `None` として格納されます。クライアント端末の PowerShell で `C:\Windows\System32\drivers\etc\hosts` の NTFS ACL を表示すると、この構成が確認できます。

```powershell
(Get-Acl 'C:\Windows\System32\drivers\etc\hosts').Access |
    Select-Object -First 10 IdentityReference, FileSystemRights, IsInherited, InheritanceFlags |
    Format-Table -AutoSize
```

<a id="ch38-screen-verify-33-15" name="ch38-screen-verify-33-15"></a>

![画面38-5 hosts ファイルの Get-Acl における IdentityReference・IsInherited・InheritanceFlags](../images/captures/VERIFY-38-15.png)

**画面38-5**　hosts ファイルの Get-Acl における IdentityReference・IsInherited・InheritanceFlags

[画面38-5](#ch38-screen-verify-33-15)では、`NT AUTHORITY\SYSTEM` と `BUILTIN\Administrators` に `FullControl`、`BUILTIN\Users` と 2つの `APPLICATION PACKAGE AUTHORITY` 主体に `ReadAndExecute, Synchronize` が並び、5行すべてで `IsInherited` が `True` になっています。右端の `InheritanceFlags` 列はすべて `None`（画面では折り返されて `one` と見えます）であり、非コンテナーであるファイルへ ACE が継承された時点で `ObjectInherit`（`OI`）や `ContainerInherit`（`CI`）の伝播フラグが外れ、そのファイル自身に有効な ACE として格納されていることが分かります[[25]](#ch38-ref-25)。

さらに詳しく：[3.1.3 AD DS の ObjectType と InheritedObjectType](#ch38-ace-binary-e0aeecd)

実機で確かめる：[4.6.1 各階層の ACE（icacls /T）](#ch38-screen-verify-33-06-a-section)、[4.6.2 親 OU の ACE 追加が通常の子へ伝播し継承保護した子では遮断されることを確認する](#ch38-observe-inheritance-protection)

<a id="ch38-adminsdholder" name="ch38-adminsdholder"></a>

### 2.8 AdminSDHolder と SDProp

通常の OU 委任には大きな例外があります。特権のある保護されたアカウントとグループでは、ドメインの System 配下にある AdminSDHolder の記述子を基準として、Security Descriptor Propagator（SDProp）が許可を再設定します。既定の保護対象は、アカウントが Administrator・krbtgt の 2つ、グループが 13個です[[5]](#ch38-ref-5)。保護グループには、Administrators、Account Operators、Server Operators、Print Operators、Backup Operators、Replicator、Domain Admins が含まれます。加えて、Domain Controllers、Read-only Domain Controllers、Schema Admins、Enterprise Admins、Key Admins、Enterprise Key Admins も対象です（各グループのスコープと保護経路は[第34章 3.2.1節](34-security-principals.md#ch34-built-in-privilege-paths-75e9eb9)・[3.3.1節](34-security-principals.md#ch34-protected-principals-8ebcddf)）。SDProp は、保護されたアカウントとグループの記述子を AdminSDHolder と比べ、違えば AdminSDHolder に合わせて置き換えます[[5]](#ch38-ref-5)。SDProp は、ドメインのプライマリドメインコントローラー（PDC）エミュレーターで既定60分ごとに動作します[[5]](#ch38-ref-5)。この再設定は、[GPO](../GLOSSARY.md#term-gpo) の更新や、通常のオブジェクトへの継承の伝播とは別の処理で、保護されたアカウントとグループだけが対象になります。

保護されたオブジェクトでは継承が無効になり、OU を移動しても新しい親から通常の委任 ACE を受けません。直接の ACL 変更が一時成功しても、AdminSDHolder の基準へ戻される場合があります。ヘルプデスクが一部のユーザーだけパスワードをリセットできないときは、グループの間接所属、過去に保護対象であった履歴、`adminCount`、DACL の保護を確認してください。OU 側の権限をさらに広げても解決しないことが多いです。通常のユーザーと保護アカウントとで ACL が決まる経路の違いを[図38-11](#figure-38-security-descriptors-acls-03)に示します。

<a id="figure-38-security-descriptors-acls-03" name="figure-38-security-descriptors-acls-03"></a>

![図38-11 通常 OU 継承と AdminSDHolder の別経路](../images/38-security-descriptors-acls-03.png)

**図38-11**　通常 OU 継承と AdminSDHolder の別経路

[図38-11](#figure-38-security-descriptors-acls-03)では、通常のユーザーは配置された業務 OU の ACE を継承して権限が決まるのに対し、保護アカウントはまったく別の経路で制御される対比を示しています。保護アカウントでは、[PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)上の SDProp が AdminSDHolder の ACL に合わせて対象の ACL を置き換えます。業務 OU に設定した委任 ACE は保護アカウントに届かないため、通常の管理委任が特権アカウントへ及ぶのを防げます。AdminSDHolder を変更して全特権アカウントへ業務委任を押し込むことは、この境界を壊す重大な変更になります。

保護グループから外したアカウントは保護の対象から外れ、SDProp による ACL の上書きも止まります。ただし、`adminCount` は手動で変更するまで1のまま残り、継承の無効化も維持されるため、委任した OU へ置いても委任 ACE は届きません[[28]](#ch38-ref-28)。 保護グループから外しただけで初期状態へ戻るとは限らず、逆に `adminCount` の値だけでは現在も保護対象かどうかを判定できません。現在の直接・間接のグループ所属、ACL の実際の状態、SDProp の対象条件を確認したうえで、標準化の作業を個別に検証します。通常のユーザー、保護グループのメンバー、保護グループから外した後のアカウントの状態を次の表で比較します。

| 項目 | 通常のユーザー | 保護グループのメンバー | 保護グループから外した後 |
|---|---|---|---|
| DACL の継承 | 有効（OU から受け取る） | 無効（OU の委任は届かない） | 無効のまま |
| SDProp の対象 | 対象ではない | 対象（AdminSDHolder に合わせて置き換える） | 対象ではなくなる（ACL を更新しない） |
| `adminCount` | 値なし | `1` | `1` のまま（手で変えない限り） |

表が示すように、保護グループのメンバーになると、SDProp が AdminSDHolder に合わせて ACL を置き換え、DACL の継承を無効にしたうえで `adminCount` を 1 にします。その後、保護グループから外すと SDProp の対象ではなくなるため ACL の自動上書きは止まりますが、継承の無効化と `adminCount=1` は自動的には元に戻りません。その結果、外したアカウントを委任済みの OU に置いても、委任の ACE は届かないままになります。

AdminSDHolder の既定の所有者は `Domain Admins` です（`Administrators` や `Enterprise Admins` も所有権を取得できます）[[5]](#ch38-ref-5)。AdminSDHolder の編集権、PDC 管理権、保護グループの所属変更権は、ディレクトリ全体の制御に及ぶ権利なので、普通のユーザー OU の委任とは別に管理します。

`dSHeuristics` の第16文字（`dwAdminSDExMask`）に16進のビットマスクを指定すると、組み込みの Operators グループを SDProp の保護対象から外せます。ビットは `Account Operators` が `1`、`Server Operators` が `2`、`Print Operators` が `4`、`Backup Operators` が `8` です[[5]](#ch38-ref-5)[[36]](#ch38-ref-36)。ただし、これらのオペレーター グループ自体の強い権限は変わらないので、除外して通常 OU 委任の対象に戻すと権限境界が緩みます。

SDProp の間隔（既定60分、PDC エミュレーターの `AdminSDProtectFrequency` で60〜7,200秒）は、短くしてもセキュリティ境界は強くなりません。間隔の変更は通常不要で、短くしすぎると [LSASS](../GLOSSARY.md#term-lsass) の負荷が増えます[[5]](#ch38-ref-5)。

さらに詳しく：[3.6 設定値・既定値・上限の一覧](#ch38-settings-limits)、[第41章 2.6節](41-administrative-delegation.md#ch41-protected-inheritance)

実機で確かめる：[4.7.1 SDProp の手動実行前後で保護対象の ACE と adminCount を比較する](#ch38-screen-verify-33-07-a-section)

<a id="ch38-acl-design" name="ch38-acl-design"></a>

### 2.9 ACL を小さく、検証可能にする設計

ユーザー個別 ACE を大量に付けると、退職、配置転換、移行、SID 変化のたびに対象全体を編集する必要が生じます。業務ロールを表すグループ、対象スコープ、必要操作を先に設計し、ACL に少数のロールグループを置きます。グループに対するメンバー書き込み権も、ACL を通してリソース権限を獲得できる経路なので管理対象です。

明示 Deny は既に広い Allow のある集合から限定的な主体を除く場合などに使えます。しかし Deny は、一致したグループのメンバー全員に適用され、明示の Deny は明示の Allow より前に評価されます（[2.4.2節](#ch38-ace-evaluation-2d415fd)）。そのため、Deny の対象グループに管理者も所属していると、管理者自身も拒否され、明示の Allow でも覆せません。Deny を大量に追加するより、広すぎる Allow とグループ所属を整理するほうが理解しやすいです。ドメインの最上位や上位の OU へ広い継承 ACE を入れると、多数の子に影響し、複製・監査・運用上の負担も増えます。

「読み取りができる者」「内容を変更できる者」「DACL を変更できる者」「Owner を変更できる者」「グループを変更できる者」は別の権限として洗い出してください。データや属性の読み書きの権限だけを見て READ_CONTROL、WRITE_DAC、WRITE_OWNER を見落とすと、自分自身に権限を足せる主体を見逃します。AD DS ではパスワード、認証マッピング、サービス識別、複製権利なども、通常の属性の書き込みより大きな影響があります。

さらに詳しく：[3.1 ACL と ACE のバイナリ構造](#ch38-ace-binary)、[第41章 2.7節](41-administrative-delegation.md#ch41-role-groups)

<a id="ch38-observations" name="ch38-observations"></a>

### 2.10 状態の確認に使う値とコマンド

アクセス拒否や継承の異常を切り分けるときは、表示名だけでなく、所有者 SID、制御フラグ、各 ACE のマスク・2つの GUID・継承フラグを生の値で確認します。主な値と確認方法は次のとおりです。

| 値・状態 | 何を示すか | 確認する方法 | 説明と実例 |
| --- | --- | --- | --- |
| Owner SID、DACL の保護、明示／継承 | 所有者、`SE_DACL_PROTECTED`、明示 ACE と継承 ACE の区別 | `Get-Acl`（`AD:` ドライブ）、`icacls` | [2.2.1節](#ch38-descriptor-fields-82681d1)、[2.2.3節](#ch38-observe-ad-ou-acl-protection)、[4.2.1節](#ch38-screen-verify-33-01-a-section) |
| 整合性ラベルと SACL 監査 | DACL より前に働く MIC ラベル（`ML`）と監査条件（`AU`） | `icacls /save`、`Get-Acl -Audit` | [2.3.2節](#ch38-dacl-sacl-341ba17)、[2.5節](#ch38-mandatory-integrity)、[4.3.1節](#ch38-screen-verify-33-02-a-section) |
| `dSHeuristics` とイベント 3049・3046 | `BlockOwnerImplicitRights` の監査／強制モードと拒否記録 | `Get-ADObject`（`CN=Directory Service`）、イベントビューアー（`Directory Service` ログ） | [2.3.3節](#ch38-dacl-sacl-6ec0c89)、[2.3.4節](#ch38-observe-dsheuristics-owner) |
| `ObjectType` と `InheritedObjectType` | ACE が対象とする権利・属性・子クラスの GUID | `Get-Acl`（`AD:` ドライブ）、`dsacls`、`CN=Extended-Rights` | [3.1.3節](#ch38-ace-binary-e0aeecd)、[3.1.5節](#ch38-observe-ace-guids)、[4.8.1節](#ch38-screen-verify-33-04-a-section) |
| 子の ACE と継承元・継承フラグ | 親の ACE が子へ実際に伝播しているか、`IsInherited` と `InheritanceFlags` | `Advanced Security Settings`（セキュリティの詳細設定）、`Get-Acl`、`icacls /T` | [2.7節](#ch38-ace-inheritance)、[2.7.5節](#ch38-observe-class-specific-inherited-ace)、[2.7.6節](#ch38-observe-ntfs-inheritance-flags)、[4.6.1節](#ch38-screen-verify-33-06-a-section) |
| `adminCount` と SDProp の保護状態 | AdminSDHolder による上書きと継承無効化の対象か | `Get-ADUser -Properties adminCount`、`Get-Acl` | [2.8節](#ch38-adminsdholder)、[4.7.1節](#ch38-screen-verify-33-07-a-section) |

<a id="ch38-details" name="ch38-details"></a>

## 3. 詳細：バイナリ構造・通信保護・形式と上限

<a id="ch38-ace-binary" name="ch38-ace-binary"></a>

### 3.1 ACL と ACE のバイナリ構造

前提：[2.2 セキュリティ記述子の構造](#ch38-descriptor-fields)、[2.4 アクセス チェックの評価順序](#ch38-ace-evaluation)

ACL のヘッダーには revision、ACL 全体の size、ACE count などが入り、その後に可変長 ACE が順番に続く構造です。各 ACE には type、フラグ、size、アクセスマスク、SID が含まれます。object-specific ACE では、GUID の有無を表すフラグと、ObjectType、InheritedObjectType の GUID が追加されます。SID の長さと GUID の有無によって ACE サイズは変わるため、固定件数を「ACL の上限」として設計してはいけません。ACL とオブジェクト固有 ACE の構成要素を[図38-12](#figure-38-security-descriptors-acls-05)に示します。

<a id="figure-38-security-descriptors-acls-05" name="figure-38-security-descriptors-acls-05"></a>

![図38-12 ACL の構造とオブジェクト固有の ACE](../images/38-security-descriptors-acls-05.png)

**図38-12**　ACL の構造とオブジェクト固有の ACE

[図38-12](#figure-38-security-descriptors-acls-05)のように、ACL は先頭のヘッダーに続いて可変長の ACE が並ぶ構造を持ちます。各 ACE には、種類・フラグ・サイズ・アクセスマスク・SID という共通の項目が含まれ、オブジェクト固有の ACE ではそこへ GUID の有無を示すフラグと、操作対象を絞る ObjectType、継承先を絞る InheritedObjectType の2つの GUID が加わります。

ACL に収まる ACE の件数は、SID の長さや GUID の有無、ACE の形式によって変わります。ACL 構造全体の最大サイズは **64 KB**（`AclSize` の16ビット上限である 65,535バイト付近）であり、約 1,820 ACE という値は標準 ACE での目安にすぎず、GUID を2つ持つ AD DS のオブジェクト固有 ACE では上限件数がさらに少なくなります[[1]](#ch38-ref-1)[[34]](#ch38-ref-34)。 サイズ上限に達する前でも、アクセス チェックやディレクトリ複製の負荷が増え、継承の更新や設定の点検も難しくなります。個人ごとに ACE を追加する代わりに、グループと対象範囲を使って ACL を小さく保ってください。

<a id="ch38-ace-binary-3eb4edd" name="ch38-ace-binary-3eb4edd"></a>

#### 3.1.1 Allow、Deny、Audit

通常の access-allowed ACE（SDDL では `A`）は、一致する主体に指定した権利を許可します。access-denied ACE（`D`）は指定した権利を拒否します。system-audit ACE（`AU`）は、アクセス結果の監査条件を定めます。それぞれの object-specific 形式（`OA`、`OD`、`OU`）では、対象の属性やクラス、拡張権利、継承する子の型などをさらに限定できます。

「generic ACE」の generic と、「generic access rights」の generic は、別のものを指します。前者は ACE の形式（通常形式か object-specific 形式か）を指し、後者はアクセスマスクの中の GENERIC_READ などの権利を指します。通常形式の ACE のアクセスマスクにも、GENERIC_READ などが含まれ得ます。generic rights は、対象の型ごとの GENERIC_MAPPING によって、実際の型固有の権利（specific rights）や標準の権利に置き換えられます。たとえばファイルの GENERIC_READ は、READ_CONTROL、SYNCHRONIZE、データ・拡張属性・属性の読み取りに、AD では READ_CONTROL、List Contents、Read Property、List Object に置き換えられます[[19]](#ch38-ref-19)[[8]](#ch38-ref-8)。 同じ GENERIC_READ でも対象の型によって実際の権利が違うので、GUID を持たない ACE だからといって、すべての対象型で同じ操作を許すとは限りません。

<a id="ch38-ace-binary-9bd86ca" name="ch38-ace-binary-9bd86ca"></a>

#### 3.1.2 アクセスマスク

アクセスマスクは32ビットの値で、ビット位置ごとに領域が決まっています。ビット 0〜15 は型固有の権利、ビット 16〜23 は標準の権利（16 が `DELETE`、17 が `READ_CONTROL`、18 が `WRITE_DAC`、19 が `WRITE_OWNER`、20 が `SYNCHRONIZE`）です。ビット 24 は `ACCESS_SYSTEM_SECURITY`、ビット 25 は `MAXIMUM_ALLOWED`、ビット 28〜31 は汎用の権利（`GENERIC_ALL`・`GENERIC_EXECUTE`・`GENERIC_WRITE`・`GENERIC_READ`）に割り当てられています[[18]](#ch38-ref-18)。型固有の権利は型ごとに意味が違い、たとえば0x10 は、AD では Read Property（`RP`）[[16]](#ch38-ref-16)、ファイルでは FILE_WRITE_EA[[19]](#ch38-ref-19) です。アプリケーションも、欲しい権利をマスクで要求します。UI の「変更」「読み取り」は、このマスクを人間向けにまとめた名前です。32ビット内の各領域の割り当てを、上位のビットから次の表に示します。

| 領域 | ビット | 権利 |
|---|---|---|
| 汎用の権利 | 28〜31 | `GENERIC_READ`、`GENERIC_WRITE`、`GENERIC_EXECUTE`、`GENERIC_ALL` |
| 最大の権利 | 25 | `MAXIMUM_ALLOWED`（許される最大の権利を求める） |
| 監査の権利 | 24 | `ACCESS_SYSTEM_SECURITY`（SACL の読み書き） |
| 標準の権利 | 16〜23 | 16 `DELETE`、17 `READ_CONTROL`、18 `WRITE_DAC`、19 `WRITE_OWNER`、20 `SYNCHRONIZE` |
| 型固有の権利 | 0〜15 | 意味は型で違う（0x10 は、AD では Read Property、ファイルでは `FILE_WRITE_EA`） |

表から読み取れるように、32ビットのアクセスマスクは下位 0〜15ビットがオブジェクト型ごとに意味が変わる固有の権利、上位側が標準の権利や汎用の権利という役割分担になっています。型によって意味が変わるのは 0〜15ビットだけで、同じ 0x10 でも AD では Read Property、ファイルでは FILE_WRITE_EA を表します。汎用の権利（GENERIC_*）は、対象の型に応じた具体的な権利へ変換されて評価されます。

要求が READ と WRITE の両方なら、READ を許可する ACE だけでは要求全体を満たしません。ある API が GENERIC_ALL を要求して失敗しても、同じ主体の READ_PROPERTY だけなら成功する場合があります。管理ツールが業務に要る権利より広いマスクを要求していると、ACL に権利を足して操作を成功させようとしても、狙いより広い許可になりがちです。そこで、権利を足す前に、対象の API やツールが実際に何を要求しているかを調べ、監査記録の Accesses（アクセスマスク）を業務操作と対応付けます。

<a id="ch38-ace-binary-e0aeecd" name="ch38-ace-binary-e0aeecd"></a>

#### 3.1.3 AD DS の ObjectType と InheritedObjectType

ObjectType は「何の操作対象か」を GUID で限定します。マスクが Create Child なら子クラスの schemaIDGUID、Read/Write Property なら属性 schemaIDGUID または property set の GUID、Control Access なら extended right の rightsGUID などが意味を持ちます。GUID の解釈はマスクと組み合わせて決まります。「GUID があるからユーザークラス限定」とだけ読んではなりません。

InheritedObjectType は「どの子クラスへ継承されるか」を限定します。たとえば OU に配置した ACE の ObjectType を Reset Password の rightsGUID、InheritedObjectType をユーザークラスの schemaIDGUID とすれば、継承対象はユーザー型で、許す操作はパスワードリセットとなります。逆に GUID の位置を入れ替えるとまったく違う意味になります。GUI が分かりやすい権利名に変換していても、監査用一覧では両 GUID とフラグを残します。

Property set は、複数の属性を1つの権利としてまとめる仕組みです。Extended-Rights コンテナーの control-access-right オブジェクトで表され、attributeSecurityGUID にその rightsGuid を持つ属性が集合のメンバーになります[[24]](#ch38-ref-24)。ObjectType に property set の GUID を入れて Read Property や Write Property を許すと、集合の全属性に適用されます。一方、validated write は値の検査を伴う書き込みで、マスクには SELF（`SW`）を使います。たとえば、computer オブジェクトで [Domain Name System](../GLOSSARY.md#term-dns)（DNS）上のホスト名（DNS ホスト名）や[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）に、コンピューター名やドメイン名に合う値だけを書ける権利がその例です。拡張権利には Control Access（`CR`）のマスクを使います。拡張権利、validated write、単なる Write Property は別物なので、「この属性を書けるか」は Write Property の ACE だけでは判断できません。書き込み対象の属性を制限するだけでなく、どの種類の操作権を与えるかも確かめます。

実機で確かめる：[4.8.1 dsacls と Get-Acl で見た Reset Password の ACE](#ch38-screen-verify-33-04-a-section)

<a id="ch38-ace-binary-2dabfa8" name="ch38-ace-binary-2dabfa8"></a>

#### 3.1.4 GUID、フラグ、SID を組み合わせた読み方

object-specific ACE には2種類の GUID フィールドがありますが、どちらも必須ではありません。ObjectType の有無を示すフラグがなく GUID が省略されている場合と、存在して特定の GUID を持つ場合は意味が違います。InheritedObjectType も同様です。ツールが GUID 未指定を「All」と表示する場合、何についての「すべて」かは、アクセスマスクで決まります。`RP`/`WP` なら全属性、`CR` なら全拡張権利、`CC`/`DC` なら全子クラスです。All Properties、All Extended Rights、All Child Classes は同じ「All」ではないので、マスクが何を許しているかまで確認してください。

AD の schemaIDGUID はクラスと属性の識別に使い、controlAccessRight の rightsGUID は拡張権利や関連集合の識別に関わります。property set との対応付けに用いられるのが attributeSecurityGUID です。GUID を人間向けの名前へ対応付けるときは、対象フォレストのスキーマ NC と構成 NC の定義から引いてください。別フォレストの名称やカスタム拡張を固定辞書で処理すると、未知 GUID を誤って一般属性に分類する危険があります。

トラスティの SID は、種類によって読み方が違います。普通のユーザー/グループの SID は、トークンとの一致に使います。Principal Self は、AD のユーザー・グループ・コンピューターの ACE で使う代わりの SID で、アクセス チェックのときに、そのオブジェクトが表す主体の SID に置き換えられます[[4]](#ch38-ref-4)。 そのため、そのオブジェクト自身としてアクセスしたときに限って一致します。CREATOR OWNER は、継承で具体的な Owner の SID へ展開する代わりの SID、Owner Rights は、現在の Owner の暗黙の権利の扱いを限定する特殊な SID です[[4]](#ch38-ref-4)。

ACE の欄は、単独ではなく組み合わせて読みます。

|確認する組み合わせ|読み取れること|単独では分からないこと|
|---|---|---|
|Mask＋ObjectType|属性 write、子作成、拡張操作など|GUID だけでは操作種別は不明|
|継承フラグ＋InheritedObjectType|どの子型・深度へ届くか|クラス GUID だけでは継承有効性は不明|
|トラスティの SID＋トークン内の SID の属性|Allow/Deny の一致|ディレクトリ上のグループ所属だけでは、SID が有効かどうかは不明|
|Owner＋Owner Rights ACE＋AD の BlockOwnerImplicitRights 条件|暗黙 READ_CONTROL/WRITE_DAC の扱い|Owner 名だけでは常に ACL 変更できるとはいえない|
|SACL のラベル＋トークンの整合性レベル＋ポリシー|MIC の制限|DACL Allow だけでは write 成功は不明|
|制御フラグ＋親 ACL|継承保護と合成|親 DACL だけでは子の実効 DACL は不明|

技術調査では、表示名を解決した一覧と、生の SID/mask/GUID/flags を保った一覧を並べるとよいです。後のスキーマ拡張やグループ名の変更で表示名が変わっても、当時何を許可したかを追えるからです。生の値を保存しても、外部へ公開してよいわけではありません。内部の対象識別名（[DN](../GLOSSARY.md#term-dn)）や SID も情報保護の対象です。

<a id="ch38-observe-ace-guids" name="ch38-observe-ace-guids"></a>

#### 3.1.5 property set・validated write・拡張権利と GUID なし ACE の表示

`CN=Extended-Rights` の `controlAccessRight` オブジェクトは、`validAccesses` の値（`256`＝拡張権利、`48`＝property set、`8`＝検証付き書き込み）で 3種類に分かれます。ドメインコントローラー上の昇格した PowerShell でこの分類とコンピューター オブジェクトの ACL を並べると、GUID 付き ACE と GUID なし（全 0）ACE の役割の違いが表示されます。

```powershell
$c = (Get-ADRootDSE).configurationNamingContext
$s = (Get-ADRootDSE).schemaNamingContext
Get-ADObject -SearchBase "CN=Extended-Rights,$c" `
    -LDAPFilter '(|(displayName=Personal Information)(displayName=Validated write to DNS host name)(displayName=Reset Password))' `
    -Properties displayName, rightsGuid, validAccesses |
    Format-Table displayName, rightsGuid, validAccesses -AutoSize

$pg = [guid](Get-ADObject -SearchBase "CN=Extended-Rights,$c" -LDAPFilter '(displayName=Personal Information)' -Properties rightsGuid).rightsGuid
$b = ($pg.ToByteArray() | ForEach-Object { '\{0:X2}' -f $_ }) -join ''
$attrs = Get-ADObject -SearchBase $s -LDAPFilter "(attributeSecurityGUID=$b)" -Properties lDAPDisplayName |
    Select-Object -ExpandProperty lDAPDisplayName | Sort-Object
"Personal Information attrs ($($attrs.Count)): $(($attrs | Select-Object -First 8) -join ', ') ..."

(Get-Acl "AD:$((Get-ADComputer 'client01').DistinguishedName)").Access |
    Where-Object { $_.IdentityReference -eq 'NT AUTHORITY\SELF' -and $_.ObjectType -ne [guid]::Empty } |
    Select-Object IdentityReference, ActiveDirectoryRights, ObjectType | Select-Object -First 6 | Format-Table -AutoSize
(Get-Acl "AD:$((Get-ADComputer 'client01').DistinguishedName)").Access |
    Where-Object { $_.ObjectType -eq [guid]::Empty } |
    Select-Object IdentityReference, ActiveDirectoryRights | Select-Object -First 6 | Format-Table -AutoSize
```

<a id="ch38-screen-verify-33-10" name="ch38-screen-verify-33-10"></a>

![画面38-6 validAccesses の 3分類とコンピューター ACL における GUID 有無の ACE 対比](../images/captures/VERIFY-38-10.png)

**画面38-6**　validAccesses の 3分類とコンピューター ACL における GUID 有無の ACE 対比

[画面38-6](#ch38-screen-verify-33-10)の主な読み取り点は次のとおりです。

- `validAccesses` の 3分類：同じ `controlAccessRight` クラスでも、`Reset Password` は `256`（`ADS_RIGHT_DS_CONTROL_ACCESS`）、`Personal Information` は `48`（`READ_PROP` `16` ＋ `WRITE_PROP` `32`）、`Validated write to DNS host name` は `8`（`ADS_RIGHT_DS_SELF`）と、対象マスクによって 3種類に分かれます。
- スキーマ検索：`attributeSecurityGUID` に `Personal Information` の GUID を持つ属性は、`homePhone` や `streetAddress` を含め 71個あります。
- GUID の有無の対比：コンピューター オブジェクトの ACL では、`NT AUTHORITY\SELF` の検証付き書き込み（`Self`、`72e39547-…` など）やプロパティ セットの読み書きが、`ObjectType` GUID 付きのオブジェクト固有 ACE として入ります。一方、`Authenticated Users` の `GenericRead` や `SYSTEM`・`Domain Admins` の `GenericAll` は、`ObjectType` が全 0（GUID なし）の ACE としてオブジェクト全体に適用されています。

<a id="ch38-transport-acl-protection" name="ch38-transport-acl-protection"></a>

### 3.2 通信の保護と ACL の保護

前提：[2.2 セキュリティ記述子の構造](#ch38-descriptor-fields)、[2.3 DACL と SACL](#ch38-dacl-sacl)

LDAP の通信の保護と、ACL による保護は、別の仕組みです。[LDAP 署名](../GLOSSARY.md#term-ldap-signing)・TLS・チャネルバインディングが守るのは接続とメッセージであり、AD の DACL が守るのは認証された主体による対象への操作です。強い TLS で接続しても Write DAC がある主体は DACL を変更できます。逆に読み取り専用の DACL でも、機密情報を弱い接続で読む設計なら通信上の問題は残ります。

`Ldp.exe` などは LDAP を、PowerShell の `ActiveDirectory` モジュールや Active Directory 管理センター（ADAC）は [Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）などの管理経路を利用します。LDAP（TCP 389／636）や ADWS（TCP 9389）への到達条件と、ディレクトリ上の Read／Write 権限は別です。通信の失敗は、権限の不足が原因とは限りません。ポートに届かなければ、権限を増やしても通信は拒否されたままで、ポートを開いても、不足している extended right は得られません。署名・暗号・認証方式の変更による失敗は、DACL の問題とは別に調べます。

AD の nTSecurityDescriptor を部分的に取得・変更するときは、Owner/Group/DACL/SACL のどの情報を要求したかを明示します。部分ごとに要る権利が違う（[2.2節](#ch38-descriptor-fields)）[[21]](#ch38-ref-21)ので、SACL を読む権利がなくて取得できなかっただけなのに NULL の SACL だと判断したり、DACL だけを取得した記述子を全体として保存し直したりすると、読んでいない部分を壊してしまいます。管理 API の SECURITY_INFORMATION の指定、必要な権限、部分更新の意味を確認し、読み取っていない部分を上書きしないようにしてください。

実機で確かめる：[4.3.3 SACL 読み取りにおける SeSecurityPrivilege の差と監査記録](#ch38-observe-sacl-privilege)

<a id="ch38-version-history" name="ch38-version-history"></a>

### 3.3 現行のバージョンと歴史的背景

前提：[2.3 DACL と SACL](#ch38-dacl-sacl)、[2.5 強制整合性制御（MIC）と DACL の評価順](#ch38-mandatory-integrity)

Windows Server 2025 でも、要求マスクと ACE の照合や継承がアクセス制御の基本です。判定には、操作や対象によって[強制整合性制御](#ch38-mandatory-integrity)、[Owner Rights と BlockOwnerImplicitRights](#ch38-dacl-sacl-6ec0c89)、[条件付き ACE と中央アクセス ポリシー](#ch38-conditional-ace-cap)も関わります。アプリケーションがどの認可 API をどのフラグで呼ぶかは、公開されていないことがあります。その場合は、実際の要求マスクや監査の記録から判断します（[2.4.4節](#ch38-ace-evaluation-a9291d0)）。

AD DS の `BlockOwnerImplicitRights` と LDAP Add の追加認可検査は、CVE-2021-42291（KB5008383）で導入された段階的な強化です[[12]](#ch38-ref-12)[[13]](#ch38-ref-13)。更新と `dSHeuristics`、イベントの対応は次のとおりです。

- 更新：KB5008383（CVE-2021-42291）
- 対象と導入日：DC に 2021年11月9日以降の更新を適用した環境（初期導入の既定は監査モード）
- `dSHeuristics` の制御文字：第28文字（`AttributeAuthorizationOnLDAPAdd`）：LDAP Add の属性ごとの追加認可検査。第29文字（`BlockOwnerImplicitRights`）：LDAP Modify および `nTSecurityDescriptor` を明示した LDAP Add での暗黙の所有者権除去。値は `0`＝監査（既定）、`1`＝強制、`2`＝無効。第28・29文字を設定するときは、属性が10文字以上なら第10文字を `1`、20文字以上なら第20文字を `2` にします
- 動作：非 Domain Admins／非 Enterprise Admins による `computer` 派生オブジェクトの作成・記述子変更を監査または拒否する
- Directory Service ログのイベント：モード変更：`3050`〜`3055`（強制は情報、監査は警告、無効はエラー）。監査モードの検出：`3047`・`3048`（LDAP Add）、`3049`（LDAP Modify）、`3056`（`sdRightsEffective` 照会）（いずれも警告）。強制モードの拒否：`3044`・`3045`（LDAP Add）、`3046`（LDAP Modify）（いずれも警告）[[13]](#ch38-ref-13)

強制されているかどうかは、OS の名前だけでは決まりません。Windows Server 2025 でも、対象 DC に更新が入っているか、`dSHeuristics` の値が `0`（監査）か `1`（強制）か、接続した DC がどれかによって結果が変わります。値が `0` の監査モードでは操作は拒否されず、警告イベント `3047`〜`3049` が記録されます。Windows 11 version 26H1 では、値が `0` でも暗黙の所有者権が除去されます[[12]](#ch38-ref-12)。

READ_CONTROL は、セキュリティ記述子のうち、SACL の監査 ACE を除く部分（Owner、Group、DACL、整合性ラベル）を読む権利です。SACL の監査 ACE の取得には ACCESS_SYSTEM_SECURITY が必要です[[21]](#ch38-ref-21)[[22]](#ch38-ref-22)。

安全な委任は、マスクと GUID の一致、正規順序、継承の到達、例外対象、権限を変更できる主体まで説明できることが条件です。「Full Control」と表示されていても、マスクと GUID の一致や継承の到達まで確かめなければ、設計は完了していません。

<a id="ch38-descriptor-fields-16c66bc" name="ch38-descriptor-fields-16c66bc"></a>

### 3.4 Self-relative と absolute

前提：[2.2 セキュリティ記述子の構造](#ch38-descriptor-fields)

self-relative 形式では記述子を1つの連続したバイト列にし、Owner、Group、SACL、DACL の位置を先頭からのオフセットで表します。ディスク保存、LDAP などの通信、別メモリーへのコピーで、プロセス内部のポインター値を持ち込まずに扱えます。absolute 形式では各部分をポインターで参照し、それぞれを独立に用意できます。SE_SELF_RELATIVE の制御フラグによって形式を識別します[[1]](#ch38-ref-1)。 2つの形式のメモリー配置の違いを[図38-13](#figure-38-security-descriptors-acls-04)で比較します。

<a id="figure-38-security-descriptors-acls-04" name="figure-38-security-descriptors-acls-04"></a>

![図38-13 セキュリティ記述子の相対形式と絶対形式](../images/38-security-descriptors-acls-04.png)

**図38-13**　セキュリティ記述子の相対形式と絶対形式

[図38-13](#figure-38-security-descriptors-acls-04)で比べると、self-relative 形式では Owner・Group・SACL・DACL を1つの連続したバイト列に収め、先頭の制御情報から各部分へのオフセットで位置を表します。一方、absolute 形式では各部分を別々のメモリー領域に配置し、先頭の制御情報からポインターで参照します。どちらの形式で格納されているかは、制御フラグ（SE_SELF_RELATIVE）で識別できます。

この違いは SDDL の文字列とは別の層です。AD DS は nTSecurityDescriptor 属性をバイナリで保存し、SDDL は所有者、グループ、DACL、SACL を文字で表す記法として、API や管理ツールがバイナリとの間で変換します[[15]](#ch38-ref-15)。 ただしクラスの defaultSecurityDescriptor だけは例外で、SDDL の文字列のまま保存され、オブジェクトの作成時にバイナリへ変換されます（[2.6.1節](#ch38-initial-acl-83d2d48)、[画面38-14a](#ch38-screen-verify-33-08-a)）[[14]](#ch38-ref-14)。 SDDL を編集して取り込むときは、同じ2文字の略号が欄によって別の意味になること（[2.2.2節](#ch38-sddl-reading)の表）と、アクセスマスクのビットの意味が対象の型で違うこと（[3.1.2節](#ch38-ace-binary-9bd86ca)）に注意し、GUID、継承フラグ、Owner Rights の扱いまで確かめます。

<a id="ch38-observe-sd-binary" name="ch38-observe-sd-binary"></a>

#### 3.4.1 セキュリティ記述子のバイナリ制御フラグと ACE サイズの表示

LDAP で取得した `nTSecurityDescriptor` のバイト列を `RawSecurityDescriptor` で解析すると、self-relative 形式の制御フラグ（`SelfRelative` など）と `CommonAce`／`ObjectAce` のバイト長の違いが表示されます（制御フラグは[2.2.1節](#ch38-descriptor-fields-82681d1)、ACE の構造は[3.1節](#ch38-ace-binary)）。

```powershell
Add-Type -AssemblyName System.DirectoryServices.Protocols
$c = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:389')
$c.SessionOptions.ProtocolVersion = 3
$c.Bind()
$dn = 'OU=Domain Controllers,DC=ad,DC=example,DC=com'
$req = New-Object System.DirectoryServices.Protocols.SearchRequest($dn, '(objectClass=*)', 'Base', @('nTSecurityDescriptor'))
$ctrl = New-Object System.DirectoryServices.Protocols.SecurityDescriptorFlagControl(
    [System.DirectoryServices.Protocols.SecurityMasks]::Owner -bor
    [System.DirectoryServices.Protocols.SecurityMasks]::Group -bor
    [System.DirectoryServices.Protocols.SecurityMasks]::Dacl
)
[void]$req.Controls.Add($ctrl)
$r = $c.SendRequest($req)
$bytes = [byte[]]$r.Entries[0].Attributes['nTSecurityDescriptor'].GetValues([byte[]])[0]
$sd = New-Object System.Security.AccessControl.RawSecurityDescriptor($bytes, 0)
[pscustomobject]@{
    ControlFlags     = $sd.ControlFlags
    DaclRevision     = $sd.DiscretionaryAcl.Revision
    AceCount         = $sd.DiscretionaryAcl.Count
    DaclBinaryLength = $sd.DiscretionaryAcl.BinaryLength
    TotalLength      = $sd.BinaryLength
} | Format-List
$sd.DiscretionaryAcl | Group-Object { $_.GetType().Name } | ForEach-Object {
    [pscustomobject]@{
        AceType  = $_.Name
        Count    = $_.Count
        MinBytes = ($_.Group.BinaryLength | Measure-Object -Minimum).Minimum
        MaxBytes = ($_.Group.BinaryLength | Measure-Object -Maximum).Maximum
    }
} | Format-Table -AutoSize
```

<a id="ch38-screen-verify-33-11" name="ch38-screen-verify-33-11"></a>

![画面38-7 RawSecurityDescriptor の制御フラグと CommonAce・ObjectAce のバイト長比較](../images/captures/VERIFY-38-11.png)

**画面38-7**　RawSecurityDescriptor の制御フラグと CommonAce・ObjectAce のバイト長比較

[画面38-7](#ch38-screen-verify-33-11)では、`ControlFlags` に `DiscretionaryAclPresent, DiscretionaryAclAutoInherited, SystemAclAutoInherited, SelfRelative` が立ち、LDAP で返される記述子が連続バイト列の self-relative 形式（全体で `2020` バイト）であることが分かります。DACL の `DaclRevision` はオブジェクト固有 ACE に対応する `4`（`ACL_REVISION_DS`）です。全 `38` 件（`1944` バイト）の内訳は、GUID を持たない `CommonAce` が `7` 件（1件あたり `20`〜`36` バイト）、`ObjectType` や `InheritedObjectType` の GUID を持つ `ObjectAce` が `31` 件（1件あたり `40`〜`72` バイト）です。16バイトの GUID 欄と SID 長によって ACE 1件ごとのバイト長が `20`〜`72` バイトと大きく変わるため、64 KB 上限を固定件数で扱えない理由が数値で確認できます。

実機で確かめる：[4.2.1 新規作成した OU の所有者、グループ、ACE、SACL を SDDL で確認する](#ch38-screen-verify-33-01-a-section)

<a id="ch38-conditional-ace-cap" name="ch38-conditional-ace-cap"></a>

### 3.5 条件付き ACE と中央アクセス ポリシー

前提：[2.3.2 SACL の監査と整合性ラベル](#ch38-dacl-sacl-341ba17)、[2.4.4 API と要求マスクによる結果の違い](#ch38-ace-evaluation-a9291d0)

[動的アクセス制御](../GLOSSARY.md#term-dac)（Dynamic Access Control：DAC）を使う環境では、通常の SID 一致だけでなく、ユーザーのクレーム、デバイスのクレーム、リソース属性（resource properties）を使った条件式がアクセス判定に加わります[[37]](#ch38-ref-37)。

- **条件付き ACE（コールバック ACE）**：トラスティの SID に加えて条件式を持つ ACE です。SDDL では `XA`（条件付き許可：`SDDL_CALLBACK_ACCESS_ALLOWED`）、`XD`（条件付き拒否：`SDDL_CALLBACK_ACCESS_DENIED`）、`ZA`（オブジェクト固有の条件付き許可：`SDDL_CALLBACK_OBJECT_ACCESS_ALLOWED`）で表します[[16]](#ch38-ref-16)。アクセス チェック時に条件式が真になった場合にだけ、その ACE の許可または拒否が適用されます。
- **リソース属性と中央アクセス ポリシーの識別子**：ファイルなどのリソースに付けた分類ラベル（リソース属性）は対象オブジェクトの SACL に `RA`（`SDDL_RESOURCE_ATTRIBUTE`）として格納され、適用する中央アクセス ポリシーの識別子は同じく SACL に `SP`（`SDDL_SCOPED_POLICY_ID`）として格納されます[[16]](#ch38-ref-16)[[21]](#ch38-ref-21)。
- **中央アクセス規則と中央アクセス ポリシー**：中央アクセス規則（Central Access Rule）は、ユーザー グループ、ユーザー クレーム、デバイス クレーム、リソース属性を含む条件式で認可条件を定義する規則です[[37]](#ch38-ref-37)。複数の中央アクセス規則を束ねたものが中央アクセス ポリシー（Central Access Policy）であり、ファイル サーバーのリソースに適用すると、対象自身の DACL に加えて中央アクセス ポリシー側の条件も満たす必要があります。移行前の影響確認には、実際の拒否を起こさずに監査だけを行う提案されたアクセス許可（Proposed permissions：ステージング）が使えます[[37]](#ch38-ref-37)。

クレームは、[Kerberos](../GLOSSARY.md#term-kerberos) の特権属性証明書（PAC）を経由してアクセストークンへ格納されます（[第37章 3.4節](37-access-tokens.md#ch37-claims-integrity)）。条件付き ACE や中央アクセス ポリシーが適用されているリソースでは、通常の DACL だけを見ても[実効アクセス](../GLOSSARY.md#term-effective-access)は決まらないため、SACL の `RA`・`SP` とクレームの内容をあわせて確かめます。

<a id="ch38-settings-limits" name="ch38-settings-limits"></a>

### 3.6 設定値・既定値・上限の一覧

前提：[2.3 DACL と SACL](#ch38-dacl-sacl)、[2.8 AdminSDHolder と SDProp](#ch38-adminsdholder)、[3.1 ACL と ACE のバイナリ構造](#ch38-ace-binary)

| 項目・設定場所 | 既定値・上限 | 意味・影響 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| ACL（DACL／SACL）の最大サイズ | 最大 **64 KB**（標準 ACE で約 1,820件目安、ObjectAce ではさらに減少） | `AclSize` が 16ビット整数で表現される上限。肥大化はアクセス評価と複製の負荷を増やす [[1]](#ch38-ref-1)[[34]](#ch38-ref-34) | [3.1節](#ch38-ace-binary) | [3.4.1節](#ch38-observe-sd-binary)、[2.2.3節](#ch38-observe-ad-ou-acl-protection) |
| AD DS における NULL DACL | 禁止（LDAP Add 時は `unwillingToPerform` で失敗） | DC が管理する記述子では無制限許可の NULL DACL を作らない [[8]](#ch38-ref-8)[[9]](#ch38-ref-9) | [2.3.1節](#ch38-dacl-sacl-41acc3e)、[2.6.1節](#ch38-initial-acl-83d2d48) | [4.5.1節](#ch38-screen-verify-33-08-a-section) |
| `dSHeuristics` 第12文字（`fDontStandardizeSDs`） | `0`（既定：正規順序への並べ替え有効） | FFL Windows Server 2003 以上で DC が ACE を正規順序へ整列して保存する [[8]](#ch38-ref-8)[[35]](#ch38-ref-35) | [2.4.2節](#ch38-ace-evaluation-2d415fd) | [4.2.1節](#ch38-screen-verify-33-01-a-section)、[4.4.1節](#ch38-screen-verify-33-05-a-section) |
| `dSHeuristics` 第28・29文字（`AttributeAuthorizationOnLDAPAdd`／`BlockOwnerImplicitRights`） | 未設定時 `0`（監査モード：イベント `3047`〜`3049`）、`1`＝強制（拒否時に警告イベント `3044`〜`3046`）、`2`＝無効 | `1`（強制）にすると Domain Admins／Enterprise Admins 以外による `computer` 派生オブジェクトの追加・変更で追加認可と暗黙所有者権（`READ_CONTROL`／`WRITE_DAC`）の除去を強制する（第28・29文字を設定するときは、属性が10文字以上なら第10文字を `1`、20文字以上なら第20文字を `2` にする）[[12]](#ch38-ref-12)[[13]](#ch38-ref-13) | [2.3.3節](#ch38-dacl-sacl-6ec0c89)、[3.3節](#ch38-version-history) | [2.3.4節](#ch38-observe-dsheuristics-owner) |
| `dSHeuristics` 第16文字（`dwAdminSDExMask`） | `0`（4種の Operators をすべて保護） | 16進マスク（`1`=Account、`2`=Server、`4`=Print、`8`=Backup）で指定した組み込み Operators を SDProp から除外する [[5]](#ch38-ref-5)[[36]](#ch38-ref-36) | [2.8節](#ch38-adminsdholder) | [4.7.1節](#ch38-screen-verify-33-07-a-section) |
| `HKLM\SYSTEM\CurrentControlSet\Services\NTDS\Parameters` `AdminSDProtectFrequency` | 未設定時 **3,600秒**（60分）、設定範囲 **60〜7,200秒** | PDC エミュレーターで動く SDProp の実行間隔。即時実行は [rootDSE](../GLOSSARY.md#term-rootdse) の `RunProtectAdminGroupsTask = 1` を使う [[5]](#ch38-ref-5) | [2.8節](#ch38-adminsdholder) | [4.7.1節](#ch38-screen-verify-33-07-a-section) |
| `controlAccessRight` の `validAccesses` | `256`（拡張権利：`CR`）／`48`（プロパティ セット：`RP`+`WP`）／`8`（検証付き書き込み：`SW`） | `CN=Extended-Rights` 上の定義がどのアクセスマスクと組み合わされるかを決める [[24]](#ch38-ref-24) | [3.1.3節](#ch38-ace-binary-e0aeecd) | [4.8.1節](#ch38-screen-verify-33-04-a-section)、[3.1.5節](#ch38-observe-ace-guids) |
| オブジェクトの既定整合性ラベルと MIC 方針 | ラベルなしは `Medium`（`S-1-16-8192`）、`NO_WRITE_UP`（`NW`） | DACL 評価より前に、低い整合性レベルのトークンからの書き込みを遮断する [[3]](#ch38-ref-3) | [2.5節](#ch38-mandatory-integrity) | [4.3.1節](#ch38-screen-verify-33-02-a-section) |

<a id="ch38-hands-on" name="ch38-hands-on"></a>

## 4. 実機で確かめる：セキュリティ記述子と ACL の動作と設定による違い

<a id="ch38-ho-tools" name="ch38-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

第4部では、ドメインコントローラーとクライアント端末で、セキュリティ記述子の SDDL、整合性ラベル、Owner Rights、ACE の評価順序、継承伝播、SDProp、SACL 監査の動きを実機で確かめます。

確認に使う主な道具は、`Get-Acl`、`Set-Acl`、`dsacls`、`icacls`、`whoami`、イベントビューアー（`eventvwr.msc`）、PowerShell の ActiveDirectory モジュールと `System.DirectoryServices.Protocols` です。SACL の取得には `SeSecurityPrivilege` が、OU・ユーザー作成や SDProp の即時実行には Domain Admins 相当の権限が必要です。複数の機能にまたがる症状は、[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)から確認できます。

AD 上に試験オブジェクトを作る節（[4.2節](#ch38-observe-descriptor-fields)・[4.3.3節](#ch38-observe-sacl-privilege)・[4.5.1節](#ch38-screen-verify-33-08-a-section)・[4.6.2節](#ch38-observe-inheritance-protection)・[4.7.1節](#ch38-screen-verify-33-07-a-section)・[4.8.1節](#ch38-screen-verify-33-04-a-section)・[4.9節](#ch38-acl-diagnosis)）は、試験用 OU `OU=Tests,DC=ad,DC=example,DC=com` と試験用一般ユーザー `alice` を共通の前提として使います。第4部を始める前にドメインコントローラーで作成し、すべての確認を終えた後に削除してください。

```powershell
# 第4部で使う共通の試験用 OU と検証用一般ユーザー alice を作る（既定どおり誤削除防止が有効な状態で作成）
New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com'
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'alice' -SamAccountName 'alice' -Path 'OU=Tests,DC=ad,DC=example,DC=com' -AccountPassword $pw -Enabled $true
```

```powershell
# 第4部の確認をすべて終えたら、誤削除防止を外して試験用 OU（alice を含む）を削除する
Set-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false
Remove-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -Recursive -Confirm:$false
```

第4部で作成・削除する主な試験用オブジェクトの一覧は次のとおりです。各節で作ったオブジェクトはその節の末尾で片付けるため、どの節から単独で試しても衝突しません。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests`・`alice` | 試験用親 OU・試験用一般ユーザー | 本節（以降の AD 試験オブジェクトの格納先・[4.7.1節](#ch38-screen-verify-33-07-a-section)の検証主体） | 本節（第4部完了後に `OU=Tests` ごと再帰削除） |
| `delprot-test` | AD ユーザー | [4.2.2節](#ch38-observe-accidental-deletion)（誤削除防止 ON/OFF 比較） | [4.2.2節](#ch38-observe-accidental-deletion)の末尾 |
| `$env:TEMP\MicReport`（`report.txt`・`acl.sddl`） | 一時フォルダー・ファイル | [4.3.1節](#ch38-screen-verify-33-02-a-section)（整合性ラベル比較） | [4.3.1節](#ch38-screen-verify-33-02-a-section)の末尾 |
| `$env:TEMP\OwnerTest` | 一時フォルダー | [4.3.2節](#ch38-screen-verify-33-03-a-section)（Owner Rights 比較） | [4.3.2節](#ch38-screen-verify-33-03-a-section)の末尾 |
| `OU=SaclTest`・`ReadOnlyUser` | 子 OU・AD ユーザー | [4.3.3節](#ch38-observe-sacl-privilege)（SACL 読み取り権限比較） | [4.3.3節](#ch38-observe-sacl-privilege)の末尾 |
| `OU=SaclAuditTest`・`sacl-user1` | 子 OU・AD ユーザー | [4.3.3節](#ch38-observe-sacl-privilege)（SACL 監査 ON/OFF 比較） | [4.3.3節](#ch38-observe-sacl-privilege)の末尾 |
| `$env:TEMP\AclOrder`（`mask.txt`・`explicit.txt`） | 一時フォルダー・ファイル | [4.4.1節](#ch38-screen-verify-33-05-a-section)（ACE 順序比較） | [4.4.1節](#ch38-screen-verify-33-05-a-section)の末尾 |
| `testuser01` | AD ユーザー | [4.5.1節](#ch38-screen-verify-33-08-a-section)（既定記述子と新規 ACL 確認） | [4.5.1節](#ch38-screen-verify-33-08-a-section)の末尾 |
| `$env:TEMP\TempAclTest` | 一時フォルダー | [4.5.2節](#ch38-observe-temp-dir-owner-acl)（所有者・継承確認） | [4.5.2節](#ch38-observe-temp-dir-owner-acl)の末尾 |
| `$env:TEMP\Inh`（`Child`・`GrandChild`・`f1.txt`・`f2.txt`） | 一時フォルダー・ファイル | [4.6.1節](#ch38-screen-verify-33-06-a-section)（継承フラグ比較） | [4.6.1節](#ch38-screen-verify-33-06-a-section)の末尾 |
| `OU=InhTest`・`RoleOps`・`u-inh`・`u-prot` | 子 OU・グループ・ユーザー | [4.6.2節](#ch38-observe-inheritance-protection)（継承保護の伝播比較） | [4.6.2節](#ch38-observe-inheritance-protection)の末尾 |
| `sdp-norm`・`sdp-prot` | AD ユーザー | [4.7.1節](#ch38-screen-verify-33-07-a-section)（SDProp による上書き比較） | [4.7.1節](#ch38-screen-verify-33-07-a-section)の末尾 |
| `HelpDesk` | AD グループ | [4.8.1節](#ch38-screen-verify-33-04-a-section)（委任 ACE の確認） | [4.8.1節](#ch38-screen-verify-33-04-a-section)の末尾で委任解除・削除 |

状態を変える操作ごとの影響と戻し方は、次の表のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| OU の作成と ACL・SACL・監査ポリシーの一時変更（[4.2.1節](#ch38-screen-verify-33-01-a-section)・[4.3.3節](#ch38-observe-sacl-privilege)・[4.6.2節](#ch38-observe-inheritance-protection)・[4.8.1節](#ch38-screen-verify-33-04-a-section)） | 継承する ACE や監査 SACL を加えると下位のオブジェクトへ伝わり、`Directory Service Changes` を有効にすると DC の Security ログ記録が増える | 隔離した試験用 OU で試し、変更前に `auditpol /backup` で控えた監査設定を `finally` で `auditpol /restore` して戻したうえで、追加したユーザー・グループ・子 OU を削除する |
| 保護グループ所属と SDProp の即時実行（[4.7.1節](#ch38-screen-verify-33-07-a-section)） | `sdp-prot` に保護グループ特権が付き、SDProp が保護対象全体の ACL を再点検して `adminCount = 1` と継承保護を設定する | 専用の試験ユーザーだけで実行し、確認後に `Print Operators` から外したうえで `sdp-norm`・`sdp-prot` を削除する |
| ファイル・フォルダーの整合性ラベル・Owner Rights・ACE 変更（[4.3節](#ch38-observe-dacl-sacl)・[4.4節](#ch38-observe-ace-evaluation)・[4.5.2節](#ch38-observe-temp-dir-owner-acl)・[4.6節](#ch38-observe-ace-inheritance)） | テスト用ファイルやフォルダーの ACL・整合性ラベルが変わる | Owner Rights や拒否 ACE を外したうえでテスト用フォルダーごと削除する |

<a id="ch38-observe-descriptor-fields" name="ch38-observe-descriptor-fields"></a>

### 4.2 セキュリティ記述子の構造とフラグを確認する

OU のセキュリティ記述子を SDDL・ACE 一覧・SACL で表示し、所有者や継承保護フラグの状態、さらに誤削除防止のオン／オフで削除動作がどう変わるかを確かめます（構造は[2.2節](#ch38-descriptor-fields)と[2.2.2節](#ch38-sddl-reading)。SACL の取得には `SeSecurityPrivilege` が必要です）。

<a id="ch38-screen-verify-33-01-a-section" name="ch38-screen-verify-33-01-a-section"></a>

#### 4.2.1 新規作成した OU の所有者、グループ、ACE、SACL を SDDL で確認する

ドメインコントローラー上の昇格した PowerShell で対象 OU の識別名を `$dn` に指定します。[画面38-8a](#ch38-screen-verify-33-01-a)に対応する確認コマンドは次のとおりです。

```powershell
Import-Module ActiveDirectory
$dn = 'OU=Tests,DC=ad,DC=example,DC=com'
$sd = Get-Acl -Path ('AD:\' + $dn)
$sd | Select-Object Owner, Group, Sddl | Format-List
```

<a id="ch38-screen-verify-33-01-a" name="ch38-screen-verify-33-01-a"></a>

![画面38-8a 新しく作った OU の所有者、グループ、SDDL](../images/captures/VERIFY-38-01-a.png)

**画面38-8a**　新しく作った OU の所有者、グループ、SDDL

[画面38-8b](#ch38-screen-verify-33-01-b)に対応する、同じ OU の ACE 先頭 8行を表示するコマンドは次のとおりです。

```powershell
Import-Module ActiveDirectory
$dn = 'OU=Tests,DC=ad,DC=example,DC=com'
$sd = Get-Acl -Path ('AD:\' + $dn)
$sd.Access | Select-Object -First 8 |
    Format-Table IdentityReference, ActiveDirectoryRights, AccessControlType, ObjectType, InheritedObjectType, IsInherited -AutoSize
```

<a id="ch38-screen-verify-33-01-b" name="ch38-screen-verify-33-01-b"></a>

![画面38-8b 同じ OU の ACE の一覧（先頭の 8行）](../images/captures/VERIFY-38-01-b.png)

**画面38-8b**　同じ OU の ACE の一覧（先頭の 8行）

[画面38-8c](#ch38-screen-verify-33-01-c)に対応する、`-Audit` を付けて SACL まで含めた SDDL を表示するコマンドは次のとおりです。

```powershell
Import-Module ActiveDirectory
$dn = 'OU=Tests,DC=ad,DC=example,DC=com'
(Get-Acl -Audit -Path ('AD:\' + $dn)).Sddl
```

<a id="ch38-screen-verify-33-01-c" name="ch38-screen-verify-33-01-c"></a>

![画面38-8c SACL も要求して読んだ SDDL](../images/captures/VERIFY-38-01-c.png)

**画面38-8c**　SACL も要求して読んだ SDDL

Domain Admins のメンバーが昇格した PowerShell で `New-ADOrganizationalUnit` を実行して OU を作り、`Get-Acl -Path ('AD:\' + $dn)` を実行すると、OU のセキュリティ記述子を確認できます。[画面38-8a](#ch38-screen-verify-33-01-a)の主な読み取り点は次のとおりです。

- `Owner` と `Group`：どちらも `Domain Admins`（`O:DAG:DA`）です。Domain Admins のメンバーが作成したため、[2.6.1節](#ch38-initial-acl-83d2d48)の DAG の規則により所有者とグループに Domain Admins が設定されています（[画面38-14b](#ch38-screen-verify-33-08-b)の新規ユーザーも同じです）。
- DACL の制御フラグと先頭 ACE：`D:` の直後は `AI` だけで、保護を表す `P` は付きません。SDDL の略号の表（[2.2.2節](#ch38-sddl-reading)）で確認すると、先頭の `(D;;DTSD;;;WD)` は Everyone への DELETE_TREE（`DT`）と DELETE（`SD`）の拒否で、`New-ADOrganizationalUnit` が既定で有効にする誤削除防止に当たります。続く `(A;;LCRPLORC;;;ED)` は Enterprise Domain Controllers への許可です。
- 明示 ACE と継承 ACE の順序：フラグが空の明示 ACE が先に並び、`ID` の付いた継承 ACE が後に並ぶ正規順序です（[2.4.2節](#ch38-ace-evaluation-2d415fd)）。末尾は `(A;CIID;CCLCSWRPWPLOCRSDRCWDWO;;;BA)` で、`OA` の ACE には `bf967aba-…` や `5b47d60f-…` などの GUID が入ります。`(OA;CIIOID;CR;00299570-…;bf967aba-…;…)` のように `IO` の付いた user 向けパスワード リセットは、OU 自身には適用されません（[2.7.1節](#ch38-ace-inheritance-9e97ae7)）。

[画面38-8b](#ch38-screen-verify-33-01-b)は、同じ OU の `$sd.Access` の先頭 8行です。

- 先頭 8行の内訳：`Everyone` に `DeleteTree, Delete` の `Deny`（誤削除防止）、`ENTERPRISE DOMAIN CONTROLLERS` と `Authenticated Users` に `GenericRead`、`SYSTEM` と `Domain Admins` に `GenericAll` の `Allow` があり、続いて `BUILTIN\Account Operators` が `CreateChild, DeleteChild` を `ObjectType` の `bf967aba-…`、`bf967a9c-…`、`bf967a86-…` ごとに 1行ずつ持ちます（9行目以降に `4828cc14-…` の行が続きます）。
- 既定値と明示 ACE：この 8行はすべて `IsInherited` が `False`、`InheritedObjectType` が全 0 です。これらは `organizationalUnit` クラスの既定のセキュリティ記述子と誤削除防止に由来します。`Account Operators` には `user`・`group`・`computer`・`inetOrgPerson` の子を作成・削除する許可が、`Authenticated Users` と `ENTERPRISE DOMAIN CONTROLLERS` には読み取りの許可が付いています[[30]](#ch38-ref-30)。この OU の ACE は明示 10件・継承 34件であり、既定値に由来する ACE が `IsInherited = False`（明示）として現れる具体例です（[2.2.1節](#ch38-descriptor-fields-82681d1)）。
- 権利名と GUID：`GenericRead` と表示されるのは、保存されているビット（`LCRPLORC`）が AD での GENERIC_READ の対応づけ（READ_CONTROL、List Contents、Read Property、List Object）と同じだからです[[8]](#ch38-ref-8)。`ObjectType` は型を限定しない ACE では全 0、`OA` の ACE では GUID になります。

`Get-Acl` に `-Audit` を付けて SACL も要求すると、[画面38-8c](#ch38-screen-verify-33-01-c)のように末尾に `S:` が現れます。通常の `Get-Acl` の `Sddl` には出なかった `S:AI(OU;CIIDSA;WP;f30e3bbe-…;bf967aa5-…;WD)(OU;CIIDSA;WP;f30e3bbf-…;bf967aa5-…;WD)` です。どちらも ACE の種類 `OU`（オブジェクト固有の監査 ACE）で、`ID` があるので継承された ACE です。organizationalUnit（`bf967aa5-…`）[[30]](#ch38-ref-30) の `gPLink`（`f30e3bbe-…`）[[32]](#ch38-ref-32) と `gPOptions`（`f30e3bbf-…`）[[33]](#ch38-ref-33) への、Everyone（SID の欄の `WD`）の書き込み（`WP`）を、成功時（`SA`）に監査します。これはドメインの最上位（domainDNS）の既定の SACL にある ACE です[[31]](#ch38-ref-31)。 SACL を読む権利は DACL とは別で（ACCESS_SYSTEM_SECURITY と SeSecurityPrivilege）[[22]](#ch38-ref-22)、要求しなければ SACL は返りません。したがって、`S:` が出ないことだけでは SACL がないとは言えません。

<a id="ch38-observe-accidental-deletion" name="ch38-observe-accidental-deletion"></a>

#### 4.2.2 誤削除防止（ProtectedFromAccidentalDeletion）のオン／オフによる削除動作の違い

[画面38-8a](#ch38-screen-verify-33-01-a)の先頭にあった `(D;;DTSD;;;WD)`（`Everyone` への `Delete` / `DeleteTree` 拒否 ACE）は、オブジェクトの誤削除防止設定に対応します。保護をオンにすると、親コンテナー側でも `Everyone` の `DeleteChild` が拒否され、親の削除権限（`DeleteChild`）を使った削除も防がれます（[第39章 2.6.2節](39-permissions.md#ch39-ad-permissions-df08d73)）。親の ACE は[画面38-8a](#ch38-screen-verify-33-01-a)・[画面38-8b](#ch38-screen-verify-33-01-b)には写っていません。親 OU の ACE は、保護をオンにする前後に `(Get-Acl "AD:$parentDn").Access | Where-Object AccessControlType -eq 'Deny'` で比べると確かめられます。Windows Server 2025 の DC で、保護なしの試験用 OU の下の無効のユーザーに `Set-ADObject -ProtectedFromAccidentalDeletion $true` を実行すると、実行前の親 OU には Deny の ACE がなく、実行後は `Everyone` の `DeleteChild` の Deny（明示、継承なし）が増え、ユーザー自身には `(D;;DTSD;;;WD)` が付きます。Microsoft Learn は、親の `DeleteChild` の拒否を `dsacls` で足す別の手順として示していますが、この設定は同じ ACE を親にも自動で付けます。DC 上の試験用ユーザーで `ProtectedFromAccidentalDeletion` をオンとオフに切り替えて `Remove-ADUser` を実行すると、動作は次のように変わります。

| 誤削除防止の設定 | DACL 内の `Everyone` 拒否 ACE | `Remove-ADUser` の実行結果 |
| --- | --- | --- |
| **オン（`$true`）** | 対象に `Everyone` の `Delete` / `DeleteTree` 拒否 ACE（および親に `DeleteChild` 拒否 ACE）が入る | **`Access Denied`（アクセス拒否）で失敗**（対象自身と親の両方の削除経路が `Everyone` の明示 Deny で塞がれる） |
| **オフ（`$false`）** | 対象の `Everyone` の `Delete` / `DeleteTree` 拒否 ACE が取り除かれる | **削除が成功**（通常の削除権限どおりに実行される） |

```powershell
# 確認コマンドの例（ドメイン コントローラー上の昇格した PowerShell で実行）
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADUser -Name 'delprot-test' -SamAccountName 'delprot-test' -Path $ou -ProtectedFromAccidentalDeletion $true

# 1. 誤削除防止 ON：Everyone への Delete/DeleteTree 拒否 ACE により Access Denied で拒否される
Remove-ADUser -Identity 'delprot-test' -Confirm:$false

# 2. 誤削除防止 OFF へ切り替え：拒否 ACE が外れ、同じ Remove-ADUser が成功して片付く
Set-ADObject -Identity (Get-ADUser 'delprot-test').DistinguishedName -ProtectedFromAccidentalDeletion $false
Remove-ADUser -Identity 'delprot-test' -Confirm:$false
```

<a id="ch38-observe-dacl-sacl" name="ch38-observe-dacl-sacl"></a>

### 4.3 整合性ラベル・SACL・所有者の権利を確認する

DACL と SACL（[2.3節](#ch38-dacl-sacl)）および MIC（[2.5節](#ch38-mandatory-integrity)）の違いが表れる例として、ファイルの整合性ラベル、Owner Rights、SACL の読み取りと監査を順に確かめます。

<a id="ch38-screen-verify-33-02-a-section" name="ch38-screen-verify-33-02-a-section"></a>

#### 4.3.1 整合性ラベルを付ける前後のファイルと既定の整合性レベル

> [!WARNING]
> 試験用ファイルに整合性ラベル（`High`）を設定します。既存の業務ファイルには実行せず、専用のテスト用フォルダーとファイルを作成して実施し、確認後はテスト用フォルダーを削除します。

クライアント端末上の昇格した PowerShell（ローカル管理者権限）で、テスト用ファイルに `High` の整合性ラベルを付ける前後の ACL・SDDL を確認します。続けて昇格していない PowerShell から書き込みを試みます（[2.3.2節](#ch38-dacl-sacl-341ba17)、[2.5節](#ch38-mandatory-integrity)）。

```powershell
# 1. 昇格した PowerShell でテスト用ファイルを作成し、ラベル付与前後の icacls と SDDL を確認する
$d = "$env:TEMP\MicReport"
New-Item -ItemType Directory -Force $d | Out-Null
Set-Content "$d\report.txt" 'x'
icacls "$d\report.txt" /grant 'BUILTIN\Users:(M)'
icacls "$d\report.txt"
icacls "$d\report.txt" /save "$d\acl.sddl"
Get-Content "$d\acl.sddl"
icacls "$d\report.txt" /setintegritylevel H
icacls "$d\report.txt"
icacls "$d\report.txt" /save "$d\acl.sddl"
Get-Content "$d\acl.sddl"

# 2. 昇格していない PowerShell で整合性レベルと読み書きを確認する
$d = "$env:TEMP\MicReport"
whoami /groups | Select-String 'Mandatory Label'
Get-Content "$d\report.txt"
Add-Content "$d\report.txt" 'y'

# 3. 確認後、昇格した PowerShell でテスト用フォルダーごと削除する
Remove-Item "$env:TEMP\MicReport" -Recurse -Force
```

<a id="ch38-screen-verify-33-02-a" name="ch38-screen-verify-33-02-a"></a>

![画面38-9a ラベルを付ける前のファイル（icacls と icacls /save の SDDL）](../images/captures/VERIFY-38-02-a.png)

**画面38-9a**　ラベルを付ける前のファイル（icacls と icacls /save の SDDL）

<a id="ch38-screen-verify-33-02-b" name="ch38-screen-verify-33-02-b"></a>

![画面38-9b High のラベルを付けた後（同じ 2つのコマンド）](../images/captures/VERIFY-38-02-b.png)

**画面38-9b**　High のラベルを付けた後（同じ 2つのコマンド）

<a id="ch38-screen-verify-33-02-c" name="ch38-screen-verify-33-02-c"></a>

![画面38-9c 昇格していないシェルでのラベル付きファイルへの書き込み](../images/captures/VERIFY-38-02-c.png)

**画面38-9c**　昇格していないシェルでのラベル付きファイルへの書き込み

昇格した PowerShell で、ファイルに `icacls <ファイル> /setintegritylevel H` で High の整合性ラベルを付け、その前後の ACL を確認すると、[画面38-9a](#ch38-screen-verify-33-02-a)〜[画面38-9c](#ch38-screen-verify-33-02-c)のようになります。

- [画面38-9a](#ch38-screen-verify-33-02-a)（ラベルを付ける前の `report.txt`）：あらかじめ `BUILTIN\Users` に `(M)`（Modify）の許可を明示で付けてあります。`icacls` の出力は `BUILTIN\Users:(M)`、`NT AUTHORITY\SYSTEM:(I)(F)`、`BUILTIN\Administrators:(I)(F)`、`BUILTIN\Users:(I)(RX)` の 4行で、`Mandatory Label` の行はありません。続く `icacls report.txt /save` の出力には `D:AI(A;;0x1301bf;;;BU)(A;ID;FA;;;SY)(A;ID;FA;;;BA)(A;ID;0x1200a9;;;BU)` が出て、`S:` はありません。この SDDL の `FA` はファイルのフル アクセス、`0x1301bf` は `(M)`、`0x1200a9` は SYNCHRONIZE・READ_CONTROL とデータ／拡張属性／属性の読み取り・実行（0x1、0x8、0x80、0x20）の組で `icacls` の `(RX)` に当たります[[18]](#ch38-ref-18)[[19]](#ch38-ref-19)。
- [画面38-9b](#ch38-screen-verify-33-02-b)（`icacls report.txt /setintegritylevel H` の後）：同じ 2つのコマンドを実行すると、`icacls` の出力に `Mandatory Label\High Mandatory Level:(NW)` の行が加わり、SDDL の末尾に `S:AI(ML;;NW;;;HI)` が付きます（DACL 側にも `AI` が付きます）。`icacls` の `Mandatory Label` の行と SDDL の `ML` の ACE は、同じラベルの別の表記です。`NW` は低い整合性からの書き込みを禁じる NO_WRITE_UP、`HI` は High を表します[[16]](#ch38-ref-16)[[17]](#ch38-ref-17)。
- [画面38-9c](#ch38-screen-verify-33-02-c)（昇格していない PowerShell での結果）：`whoami /groups` に `Mandatory Label\Medium Mandatory Level`（`S-1-16-8192`）があり、このシェルは Medium で動いています。`Get-Content report.txt` は `x` を返して成功する一方、`Add-Content report.txt y` は `Access to the path ... is denied.` で失敗します。利用者は `BUILTIN\Users` のメンバーで DACL には `BUILTIN\Users:(M)` がありますが、ラベルの NO_WRITE_UP が DACL より先に評価されるため、Medium からの書き込みが止まります（2.5節）[[3]](#ch38-ref-3)。

ラベルは SACL に収まるものの、API では監査の部分とは別の情報（LABEL_SECURITY_INFORMATION）として扱われ、読むには READ_CONTROL、変えるには WRITE_OWNER が要ります[[21]](#ch38-ref-21)。整合性ラベルの有無は、`icacls` の `Mandatory Label` の行か、`icacls /save` で書き出した SDDL の `ML` の ACE で確かめます。

<a id="ch38-observe-mandatory-level-and-icacls" name="ch38-observe-mandatory-level-and-icacls"></a>

明示の整合性ラベルを持たない既定のシステム ファイル（`C:\Windows\System32\drivers\etc\hosts`）でも、現行トークンの整合性レベル（`Mandatory Level`）と `icacls` 出力を並べて比較できます。

```powershell
whoami /groups | Select-String -Pattern 'Mandatory Level'
icacls 'C:\Windows\System32\drivers\etc\hosts' | Select-Object -First 10
```

<a id="ch38-screen-verify-33-20" name="ch38-screen-verify-33-20"></a>

![画面38-10 whoami /groups の Mandatory Level と hosts ファイルの icacls 出力](../images/captures/VERIFY-38-20.png)

**画面38-10**　whoami /groups の Mandatory Level と hosts ファイルの icacls 出力

[画面38-10](#ch38-screen-verify-33-20)では、昇格セッションのトークンに `Mandatory Label\High Mandatory Level`（`S-1-16-12288`）が入っています。`hosts` ファイルの `icacls` 出力には `SYSTEM:(I)(F)`、`Administrators:(I)(F)`、`Users:(I)(RX)` などの継承 DACL のみが表示され、`Mandatory Label` の行はありません。明示の整合性ラベルを持たないファイルは暗黙の既定値として `Medium`（`S-1-16-8192`）で評価されるため[[3]](#ch38-ref-3)、一般ユーザーによる `hosts` の編集を防いでいるのは、MIC ではなく DACL（`Users` が `(RX)` のみであること）です。

<a id="ch38-screen-verify-33-03-a-section" name="ch38-screen-verify-33-03-a-section"></a>

#### 4.3.2 Owner Rights の ACE を足すと所有者の DACL 変更が拒否される

> [!WARNING]
> テスト用フォルダーの継承を外して `Owner Rights`（`S-1-3-4`）の ACE を付与します。既存の業務フォルダーには実行せず、専用のテスト用フォルダー（`$env:TEMP\OwnerTest`）を作成して試し、確認後は昇格した PowerShell から削除します。

この操作は、まずクライアント端末上の昇格していない PowerShell から行います（仕組みは[2.3.3節](#ch38-dacl-sacl-6ec0c89)）。管理者グループのメンバーでも、昇格していないトークンでは `BUILTIN\Administrators` が `Group used for deny only`（deny-only）になり、Administrators への許可は適用されないため、所有者の暗黙の権利だけを試せます（[第37章 2.7節](37-access-tokens.md#ch37-uac)）。

```powershell
# 1. 昇格していない PowerShell でテスト用フォルダーを作り、Owner Rights (RC のみ) を付与する
$d = "$env:TEMP\OwnerTest"
New-Item -ItemType Directory -Force $d | Out-Null
(Get-Acl $d).Owner
icacls $d /inheritance:r /grant 'BUILTIN\Administrators:(OI)(CI)(F)' /grant "$($env:USERDOMAIN)\$($env:USERNAME):(OI)(CI)(R)"
icacls $d /grant 'BUILTIN\Users:(R)'
icacls $d /grant '*S-1-3-4:(RC)'
icacls $d
icacls $d /grant 'BUILTIN\Users:(M)'

# 2. 昇格した PowerShell で Owner Rights ACE を削除する
icacls "$env:TEMP\OwnerTest" /remove '*S-1-3-4'
icacls "$env:TEMP\OwnerTest"

# 3. 再び昇格していない PowerShell で DACL 変更を試し、確認後にテスト用フォルダーを削除する
icacls $d /grant 'BUILTIN\Users:(M)'
icacls $d
Remove-Item $d -Recurse -Force
```

<a id="ch38-screen-verify-33-03-a" name="ch38-screen-verify-33-03-a"></a>

![画面38-11a Owner Rights の ACE を足すと所有者の DACL 変更が拒否される](../images/captures/VERIFY-38-03-a.png)

**画面38-11a**　Owner Rights の ACE を足すと所有者の DACL 変更が拒否される

<a id="ch38-screen-verify-33-03-b" name="ch38-screen-verify-33-03-b"></a>

![画面38-11b Owner Rights の ACE を外す](../images/captures/VERIFY-38-03-b.png)

**画面38-11b**　Owner Rights の ACE を外す

<a id="ch38-screen-verify-33-03-c" name="ch38-screen-verify-33-03-c"></a>

![画面38-11c 外した後は DACL 変更が成功する](../images/captures/VERIFY-38-03-c.png)

**画面38-11c**　外した後は DACL 変更が成功する

昇格していない PowerShell で試験用フォルダー（`$env:TEMP\OwnerTest`）を作り、Owner Rights の ACE の有無で所有者による DACL の変更がどう変わるかを `icacls` で試すと、[画面38-11a](#ch38-screen-verify-33-03-a)〜[画面38-11c](#ch38-screen-verify-33-03-c)のようになります。

- [画面38-11a](#ch38-screen-verify-33-03-a)：`New-Item` で作ったフォルダーの `(Get-Acl $d).Owner` は操作している利用者自身です。`icacls $d /inheritance:r /grant …` で継承を外し、Administrators の `(OI)(CI)(F)` と利用者自身の `(OI)(CI)(R)` の明示 ACE 2件だけにすると、利用者の ACE は読み取りだけで Administrators は deny-only のため、以降の DACL 変更は所有者の暗黙の権利だけで通る状態になります。この状態で `/grant 'BUILTIN\Users:(R)'` と `/grant '*S-1-3-4:(RC)'` は成功し、一覧に `OWNER RIGHTS:(Rc)` が入りますが（`icacls` は、入力した `(RC)` の READ_CONTROL を `(Rc)` と表示します）、次の `/grant 'BUILTIN\Users:(M)'` は `Access is denied.`（`Failed processing 1 files`）で失敗します。
- [画面38-11b](#ch38-screen-verify-33-03-b)：昇格したシェルで `icacls "$env:TEMP\OwnerTest" /remove '*S-1-3-4'` を実行し、一覧から `OWNER RIGHTS` の行を取り除いています。Owner Rights の ACE が残っている間は昇格していないシェルから DACL を変更できないため、ACE を外す操作だけは昇格したシェルで行う必要があります。
- [画面38-11c](#ch38-screen-verify-33-03-c)：元の昇格していないシェルに戻って同じ `Users:(M)` の付与を実行すると成功し、一覧の `BUILTIN\Users` が `(M)` に変わります。

Owner Rights の ACE がない状態では所有者が暗黙の WRITE_DAC で DACL を変えられるのに対し、READ_CONTROL だけの Owner Rights ACE があると暗黙の権利は使われず、WRITE_DAC がないために拒否されます[[4]](#ch38-ref-4)。

<a id="ch38-observe-sacl-privilege" name="ch38-observe-sacl-privilege"></a>

#### 4.3.3 SACL 読み取りにおける SeSecurityPrivilege の差と監査記録

> [!WARNING]
> 試験用の子 OU と一般ユーザーを作成して LDAP 検索を行った後、作成した子 OU を再帰削除します（Domain Admins 権限が必要です）。必ず `OU=Tests` などの試験用 OU 配下だけで実行し、業務オブジェクトを含む OU に対して `-Recursive` 削除を実行しないでください。

ドメインコントローラー上の昇格した PowerShell で、`SeSecurityPrivilege` を持つ管理者と `SeSecurityPrivilege` を持たない一般ユーザーの双方から LDAP の `SecurityDescriptorFlagControl` で `Sacl` のみを要求し、`nTSecurityDescriptor` の返却結果を比較します（仕組みは[2.2節](#ch38-descriptor-fields)と[3.2節](#ch38-transport-acl-protection)）。

```powershell
whoami /priv | Select-String 'SeSecurityPrivilege'
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'SaclTest' -Path $base -ProtectedFromAccidentalDeletion:$false
$ou = "OU=SaclTest,$base"
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'ReadOnlyUser' -SamAccountName 'ReadOnlyUser' -Path $ou -AccountPassword $pw -Enabled $true

Add-Type -AssemblyName System.DirectoryServices.Protocols
$c1 = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:389')
$c1.Bind()
$req = New-Object System.DirectoryServices.Protocols.SearchRequest($ou, '(objectClass=*)', 'Base', @('nTSecurityDescriptor'))
[void]$req.Controls.Add((New-Object System.DirectoryServices.Protocols.SecurityDescriptorFlagControl([System.DirectoryServices.Protocols.SecurityMasks]::Sacl)))
$r1 = $c1.SendRequest($req)
"Admin SACL bytes: $(@($r1.Entries[0].Attributes['nTSecurityDescriptor'].GetValues([byte[]])[0]).Length)"

$c2 = New-Object System.DirectoryServices.Protocols.LdapConnection('dc01.ad.example.com:389')
$c2.Credential = New-Object System.Net.NetworkCredential('ReadOnlyUser', $pw, 'AD')
$c2.Bind()
try {
    $r2 = $c2.SendRequest($req)
    "Standard user SACL attr present: $($r2.Entries[0].Attributes.Contains('nTSecurityDescriptor'))"
} catch {
    '[Standard user SACL] ' + $_.Exception.Message
}
Remove-ADUser -Identity 'ReadOnlyUser' -Confirm:$false
Remove-ADOrganizationalUnit $ou -Recursive -Confirm:$false
```

<a id="ch38-screen-verify-33-12" name="ch38-screen-verify-33-12"></a>

![画面38-12 管理者と一般ユーザーでの SACL 要求結果の比較](../images/captures/VERIFY-38-12.png)

**画面38-12**　管理者と一般ユーザーでの SACL 要求結果の比較

[画面38-12](#ch38-screen-verify-33-12)では、昇格した管理者のローカルシェル上で `SeSecurityPrivilege` が入っており、DC へ管理者としてバインドした LDAP 検索では `Admin SACL bytes: 420` と SACL を含む記述子バイト列が返されています。これに対し、`SeSecurityPrivilege` を持たない一般ユーザーで同じ `SecurityMasks::Sacl` 指定の検索を送ると、検索自体は例外にならず `Standard user SACL attr present: False`（返却エントリに `nTSecurityDescriptor` 属性が含まれない状態）になります。権限不足で属性が返らなかった結果を「SACL が空または未設定である」と誤認しないよう、要求した `SecurityMasks` と実行主体の特権を併せて確認する必要があります。

**SACL のオン／オフによるイベント 5136 記録件数の違い**

[2.3.2節](#ch38-dacl-sacl-341ba17)で説明したとおり、AD の変更監査は「監査ポリシー（`Directory Service Changes`）」と「対象オブジェクトの SACL」の**両方**がそろったときにだけ記録されます。DC で試験用 OU とテストユーザーを用意し、対象 OU に `Everyone` の `WriteProperty` 成功監査 SACL を付ける前（オフ）と付けた後（オン）で `description` 属性を書き換えると、Security ログへの記録は次のように変わります。

| 対象 OU の SACL 設定 | `Directory Service Changes` 監査ポリシー | `description` 属性を変更したときのイベント `5136` |
| --- | --- | --- |
| **オフ（対象 OU・ユーザーに属性書き込み監査 SACL なし）** | 有効（成功） | **0件**（監査ポリシーが有効でも、SACL が一致しないため記録されない） |
| **オン（対象 OU に `Everyone` の `WriteProperty` 成功監査 SACL を付与）** | 有効（成功） | **2件**（変更前の値削除 `Value Deleted` と変更後の値追加 `Value Added` が即座に記録される） |

```powershell
# 確認コマンドの例（DC dc01 上の昇格した PowerShell で実行）。現在の監査設定を一時ファイルに保存してから Directory Service Changes の成功監査を有効化する
$dc = 'dc01.ad.example.com'
$auditBackup = Join-Path $env:TEMP 'auditpol-before.csv'
Remove-Item $auditBackup -Force -ErrorAction SilentlyContinue
auditpol /backup /file:$auditBackup | Out-Null
try {
    # {0CCE923C-69AE-11D9-BED3-505054503030} = Directory Service Changes（OS 言語に依存しないサブカテゴリ GUID）
    auditpol /set /subcategory:'{0CCE923C-69AE-11D9-BED3-505054503030}' /success:enable | Out-Null

    $base = 'OU=Tests,DC=ad,DC=example,DC=com'
    New-ADOrganizationalUnit -Name 'SaclAuditTest' -Path $base -ProtectedFromAccidentalDeletion:$false -Server $dc
    $ou = "OU=SaclAuditTest,$base"
    New-ADUser -Name 'sacl-user1' -SamAccountName 'sacl-user1' -Path $ou -Description 'before' -Server $dc
    $uDn = (Get-ADUser -Identity 'sacl-user1' -Server $dc).DistinguishedName
    # 1. SACL オフの状態：監査ポリシーが有効でも description 変更に対する 5136 は 0 件
    $t1 = (Get-Date).ToUniversalTime().ToString('o')
    Set-ADUser -Identity 'sacl-user1' -Description 'after-no-sacl' -Server $dc
    Start-Sleep -Seconds 1
    @(Get-WinEvent -LogName 'Security' -FilterXPath "*[System[Provider[@Name='Microsoft-Windows-Security-Auditing'] and EventID=5136 and TimeCreated[@SystemTime>='$t1']] and EventData[Data[@Name='ObjectDN']='$uDn']]" -ErrorAction SilentlyContinue).Count

    # 2. SACL オンへ切り替え：対象 OU に Everyone の WriteProperty 成功監査を追加
    $acl = Get-Acl -Audit "AD:\$ou"
    $rule = New-Object System.DirectoryServices.ActiveDirectoryAuditRule(
        [System.Security.Principal.SecurityIdentifier]'S-1-1-0',
        [System.DirectoryServices.ActiveDirectoryRights]'WriteProperty',
        [System.Security.AccessControl.AuditFlags]'Success',
        [System.DirectoryServices.ActiveDirectorySecurityInheritance]'All'
    )
    $acl.AddAuditRule($rule)
    Set-Acl -Path "AD:\$ou" -AclObject $acl

    # 3. 同じ属性を変更すると 5136 が 2 件（Value Deleted / Value Added）記録される
    $t2 = (Get-Date).ToUniversalTime().ToString('o')
    Set-ADUser -Identity 'sacl-user1' -Description 'after-with-sacl' -Server $dc
    Start-Sleep -Seconds 1
    @(Get-WinEvent -LogName 'Security' -FilterXPath "*[System[Provider[@Name='Microsoft-Windows-Security-Auditing'] and EventID=5136 and TimeCreated[@SystemTime>='$t2']] and EventData[Data[@Name='ObjectDN']='$uDn']]" -ErrorAction SilentlyContinue).Count
} finally {
    Remove-ADUser -Identity 'sacl-user1' -Server $dc -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $ou -Server $dc -Recursive -Confirm:$false -ErrorAction SilentlyContinue
    auditpol /restore /file:$auditBackup | Out-Null
    Remove-Item $auditBackup -Force -ErrorAction SilentlyContinue
}
```

記録されたイベントは、操作を受け付けた DC 上のイベントビューアー（`eventvwr.msc`）で確認してください。`Windows Logs` → `Security`（Windows ログ → セキュリティ）を開き、`Filter Current Log...`（現在のログをフィルター）にイベント ID `5136, 4662` を入力してください（[第67章 2.5節](67-security-audit-logs.md#ch67-ds-access-changes)、実機画面例は[第67章 4.10節](67-security-audit-logs.md#ch67-observe-5136-pair)・[4.12節](67-security-audit-logs.md#ch67-observe-4662)）。イベントビューアーで確認すべき主な項目は次のとおりです。

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `5136` | `Security` | `Microsoft Windows security auditing.` | 操作したアカウント（`Subject`）、対象オブジェクトの DN（`Object DN`）、変更された属性（`Attribute LDAP Display Name: description`）、操作種別（`Value Deleted` / `Value Added`）と値 | 誰がどの属性を何から何へ書き換えたかを変更前後で追える（既存値の書き換えは削除＋追加の 2件になる） |
| `4662` | `Security` | `Microsoft Windows security auditing.` | 対象オブジェクト（`Object Name` の GUID）、要求された権利（`Accesses`、`Write Property` や拡張権利など）、操作したアカウント（`Subject`） | 属性の中身ではなく、オブジェクトや拡張権利に対するアクセス要求自体が発生したことを確認できる |

<a id="ch38-observe-ace-evaluation" name="ch38-observe-ace-evaluation"></a>

### 4.4 ACE の順序とアクセスの成否を確認する

ファイルの ACE を格納順に並べ、読み取りと書き込みの結果を[2.4節](#ch38-ace-evaluation)と比べます。

<a id="ch38-screen-verify-33-05-a-section" name="ch38-screen-verify-33-05-a-section"></a>

#### 4.4.1 要求マスクの違いと明示 Allow・継承 Deny の評価順を確認する

> [!WARNING]
> テスト用フォルダーとファイルを作成し、拒否 ACE と明示の許可 ACE を設定します。専用の試験用ディレクトリ（`$env:TEMP\AclOrder`）を作成して実施し、確認後はテスト用フォルダーごと削除してください。

クライアント端末上の昇格した PowerShell で、書き込みビットだけを拒否したファイル（`mask.txt`）での要求マスク差と、親から継承した拒否 ACE を持つファイル（`explicit.txt`）へ明示の許可 ACE を追加した前後の結果を比較します（仕組みは[2.4.2節](#ch38-ace-evaluation-2d415fd)と[2.4.3節](#ch38-ace-evaluation-b7756ac)）。

```powershell
# 1. 昇格した PowerShell でテスト用ファイルと初期 ACL を準備して確認する
$d = "$env:TEMP\AclOrder"
New-Item -ItemType Directory -Force $d | Out-Null
icacls $d /inheritance:r /grant 'BUILTIN\Administrators:(OI)(CI)(F)' /deny 'BUILTIN\Users:(OI)(CI)(RD)'
Set-Content "$d\explicit.txt" 'x'
Set-Content "$d\mask.txt" 'x'
icacls "$d\mask.txt" /inheritance:r /grant 'BUILTIN\Administrators:(F)' /grant 'BUILTIN\Users:(R)' /deny 'NT AUTHORITY\Authenticated Users:(WD)'
icacls "$d\mask.txt"
icacls "$d\explicit.txt"

# 2. 昇格していない PowerShell で Read と ReadWrite、および explicit.txt の読み取りを試す
$d = "$env:TEMP\AclOrder"
$s = [System.IO.File]::Open("$d\mask.txt", 'Open', 'Read'); $s.Close()
[System.IO.File]::Open("$d\mask.txt", 'Open', 'ReadWrite')
[System.IO.File]::ReadAllText("$d\explicit.txt")

# 3. 昇格した PowerShell で explicit.txt に明示の読み取り許可 (R) を追加し、昇格していないシェルで再度読み取る
icacls "$env:TEMP\AclOrder\explicit.txt" /grant "$($env:USERDOMAIN)\$($env:USERNAME):(R)"
icacls "$env:TEMP\AclOrder\explicit.txt"
[System.IO.File]::ReadAllText("$env:TEMP\AclOrder\explicit.txt")

# 4. 確認後、昇格した PowerShell でテスト用フォルダーごと削除する
Remove-Item "$env:TEMP\AclOrder" -Recurse -Force
```

<a id="ch38-screen-verify-33-05-a" name="ch38-screen-verify-33-05-a"></a>

![画面38-13a 2つのファイルの ACE の並び（許可を付ける前）](../images/captures/VERIFY-38-05-a.png)

**画面38-13a**　2つのファイルの ACE の並び（許可を付ける前）

<a id="ch38-screen-verify-33-05-b" name="ch38-screen-verify-33-05-b"></a>

![画面38-13b 昇格していないシェルでの読み取りと読み書きの結果](../images/captures/VERIFY-38-05-b.png)

**画面38-13b**　昇格していないシェルでの読み取りと読み書きの結果

<a id="ch38-screen-verify-33-05-c" name="ch38-screen-verify-33-05-c"></a>

![画面38-13c 明示の許可を付けた後の ACE の並び](../images/captures/VERIFY-38-05-c.png)

**画面38-13c**　明示の許可を付けた後の ACE の並び

<a id="ch38-screen-verify-33-05-d" name="ch38-screen-verify-33-05-d"></a>

![画面38-13d 明示の許可を付けた後の読み取り](../images/captures/VERIFY-38-05-d.png)

**画面38-13d**　明示の許可を付けた後の読み取り

ACE の並びが違う 2つのファイルを、昇格していない PowerShell から開くと、[画面38-13a](#ch38-screen-verify-33-05-a)〜[画面38-13d](#ch38-screen-verify-33-05-d)のようになります。操作する利用者は、`BUILTIN\Users` と `NT AUTHORITY\Authenticated Users` のメンバーです。

- [画面38-13a](#ch38-screen-verify-33-05-a)（許可を付ける前の `icacls`）：`mask.txt` の ACE は `NT AUTHORITY\Authenticated Users:(DENY)(WD)`、`BUILTIN\Users:(R)`、`BUILTIN\Administrators:(F)` の順に並びます（`icacls` の `(WD)` は write data です。SDDL の SID の欄の `WD` は Everyone を表し、別のものです[[20]](#ch38-ref-20)）。`explicit.txt` には、フォルダーから継承した `BUILTIN\Users:(I)(DENY)(RD)` と `BUILTIN\Administrators:(I)(F)` の 2行だけがあります（ここでも `(RD)` は `icacls` の read data です[[20]](#ch38-ref-20)）。
- [画面38-13b](#ch38-screen-verify-33-05-b)（昇格していないシェルでの結果）：`mask.txt` を `Open(...,'Read')` で開く操作は出力なしで成功し、`Open(...,'ReadWrite')` は `Access to the path ... is denied.` で失敗します。拒否されたのは書き込みのビットだけなので、読み取りだけの要求は通り、読み書きの要求は全体が失敗します（2.4.3節の READ_DATA と WRITE_DATA を一度に要求する例と同じです）。末尾の `explicit.txt` に対する `[System.IO.File]::ReadAllText` も、継承された `BUILTIN\Users` への読み取り拒否に一致して `Access to the path ... is denied.` で失敗します。
- [画面38-13c](#ch38-screen-verify-33-05-c)（`explicit.txt` に明示の `(R)` を付けた後）：昇格したシェルから `icacls` でこの利用者に明示の `(R)` を付けると、ACE は利用者の `(R)`、`BUILTIN\Users:(I)(DENY)(RD)`、`BUILTIN\Administrators:(I)(F)` の順になります（`icacls` は明示の拒否、明示の許可、継承の拒否、継承の許可の順を保ちます[[20]](#ch38-ref-20)）。
- [画面38-13d](#ch38-screen-verify-33-05-d)（明示の許可を付けた後の読み取り）：同じ `ReadAllText` が `x` を返します。明示の許可が継承の拒否より前に並ぶので、読み取りの要求はそこで満たされ、継承の拒否は評価されません（2.4.2節）。

このように[画面38-13c](#ch38-screen-verify-33-05-c)・[画面38-13d](#ch38-screen-verify-33-05-d)の `explicit.txt` では、利用者の明示 Allow が読み取り（READ_DATA）を許可し、親から継承した Deny が `BUILTIN\Users` の READ_DATA を拒否していても、通常の読み取り要求は先頭の明示 Allow で満たされ、後ろの継承 Deny に覆されません。拒否 ACE が効くかどうかは、明示と継承の順序、同じビットへの適用かどうか、要求マスクがどの時点で満たされるかで決まります。ACE の並びから確かめてください。

<a id="ch38-observe-initial-acl" name="ch38-observe-initial-acl"></a>

### 4.5 新しいオブジェクトの ACL を確認する

スキーマの既定のセキュリティ記述子と、新規ユーザーに付いた ACL を比べ、作成時の初期値の生成規則（[2.6節](#ch38-initial-acl)）を確かめます。

<a id="ch38-screen-verify-33-08-a-section" name="ch38-screen-verify-33-08-a-section"></a>

#### 4.5.1 user クラスの defaultSecurityDescriptor

> [!WARNING]
> 既定 ACL との比較用にテスト用ユーザーを新規作成します（Domain Admins または対象 OU でのユーザー作成権限が必要です）。試験用の OU で実施し、確認後は `Remove-ADUser` でテスト用ユーザーを削除してください。

ドメインコントローラー上の昇格した PowerShell で、スキーマ NC にある `user` クラスの `defaultSecurityDescriptor`（SDDL）を読み取り、続けてテスト用 OU に新規作成したユーザーの `Owner`・`Group`・明示／継承 ACE の並びを確認します（生成規則は[2.6.1節](#ch38-initial-acl-83d2d48)）。

```powershell
Import-Module ActiveDirectory
$schema = (Get-ADRootDSE).schemaNamingContext
Get-ADObject "CN=User,$schema" -Properties defaultSecurityDescriptor |
    Select-Object -ExpandProperty defaultSecurityDescriptor

$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADUser -Name 'testuser01' -SamAccountName 'testuser01' -Path $ou
$uDn = (Get-ADUser 'testuser01').DistinguishedName
$acl = Get-Acl "AD:\$uDn"
$acl | Select-Object Owner, Group | Format-List
$acl.Access | Select-Object IdentityReference, ActiveDirectoryRights, IsInherited | Format-Table -AutoSize

# 確認後にテスト用ユーザーを削除する
Remove-ADUser -Identity 'testuser01' -Confirm:$false
```

<a id="ch38-screen-verify-33-08-a" name="ch38-screen-verify-33-08-a"></a>

![画面38-14a user クラスの defaultSecurityDescriptor](../images/captures/VERIFY-38-08-a.png)

**画面38-14a**　user クラスの defaultSecurityDescriptor

<a id="ch38-screen-verify-33-08-b" name="ch38-screen-verify-33-08-b"></a>

![画面38-14b 作成直後のユーザーの Owner と ACE](../images/captures/VERIFY-38-08-b.png)

**画面38-14b**　作成直後のユーザーの Owner と ACE

スキーマの user クラスの `defaultSecurityDescriptor` を読み、続けて `New-ADUser` で作ったユーザーの ACL を `Get-Acl` で確認すると、[画面38-14a](#ch38-screen-verify-33-08-a)・[画面38-14b](#ch38-screen-verify-33-08-b)のようになります。作成した利用者は Domain Admins のメンバーです。[画面38-14a](#ch38-screen-verify-33-08-a)の SDDL は `D:(A;;RPWPCRCCDCLCLORCWOWDSDDTSW;;;DA)(A;;RPWPCRCCDCLCLORCWOWDSDDTSW;;;SY)(A;;RPWPCRCCDCLCLORCWOWDSDDTSW;;;AO)(A;;RPLCLORC;;;PS)(OA;;CR;ab721a53-…` で始まり、`(OA;;WPRP;5805bc62-bdc9-4428-a5e2-856a0f4c185e;;S-1-5-32-561)` で終わります。`D:` だけで `S:` はありません。SID は `DA` などの略号と、`S-1-5-32-560`・`S-1-5-32-561` の組み込みのものだけで、ドメイン固有の SID は書かれていません。既定値は、どのドメインでも使える形の SDDL で保存され、作成時にそのドメインの SID で解決されるからです[[14]](#ch38-ref-14)。 `ab721a53-…` は Change Password の rightsGUID です[[16]](#ch38-ref-16)。

[画面38-14b](#ch38-screen-verify-33-08-b)は、作成直後のユーザーの ACL です。

- `Owner` と `Group`：どちらも `Domain Admins` で、作成者個人ではありません。ドメイン NC では、作成者が Domain Admins のメンバーなので、DAG が Domain Admins になります。さらに DC の機能レベルが Windows Server 2008 以上なので、Group にも同じ SID が入ります[[10]](#ch38-ref-10)[[11]](#ch38-ref-11)。
- ACE：全 58行です。`IsInherited` が `False` の 24行は既定の SDDL の ACE（`Authenticated Users`、`Windows Authorization Access Group`、`Terminal Server License Servers`、`RAS and IAS Servers`、`Cert Publishers`、`Account Operators`、`Domain Admins`、`Everyone`、`SELF`、`SYSTEM` など）、続く `True` の 34行は上位のオブジェクト（OU の階層とドメインの最上位）から継承した ACE（`Enterprise Admins`、`Administrators`、`Pre-Windows 2000 Compatible Access`、`ENTERPRISE DOMAIN CONTROLLERS`、`Key Admins`、`Enterprise Key Admins`、`CREATOR OWNER` など）です。

クラスの既定値に由来する明示の ACE と、上位から継承した ACE が 1つの ACL に共存し、明示の ACE が先に並びます。

<a id="ch38-observe-temp-dir-owner-acl" name="ch38-observe-temp-dir-owner-acl"></a>

#### 4.5.2 新規作成フォルダーの所有者と継承保護フラグを確認する

クライアント端末上の昇格した PowerShell（ローカル管理者権限）でユーザー一時ディレクトリ（`$env:TEMP`）配下にテスト用フォルダーを作成し、初期状態の `Owner`・`AreAccessRulesProtected`・`AceCount` を確認します（仕組みは[2.2.1節](#ch38-descriptor-fields-82681d1)と[2.6節](#ch38-initial-acl)）。コマンド末尾の `finally` ブロックで一時フォルダーを削除します。

```powershell
$d = "$env:TEMP\TempAclTest"
New-Item -ItemType Directory -Force -Path $d | Out-Null
try {
    $a = Get-Acl $d
    [pscustomobject]@{
        Path      = $d
        Owner     = $a.Owner
        Protected = $a.AreAccessRulesProtected
        AceCount  = $a.Access.Count
    } | Format-List
} finally {
    Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue
}
```

<a id="ch38-screen-verify-33-19" name="ch38-screen-verify-33-19"></a>

![画面38-15 一時フォルダーの Get-Acl（Owner・Protected・AceCount）と finally ブロックでの削除](../images/captures/VERIFY-38-19.png)

**画面38-15**　一時フォルダーの Get-Acl（Owner・Protected・AceCount）と finally ブロックでの削除

[画面38-15](#ch38-screen-verify-33-19)では、明示のセキュリティ記述子を指定せずに作成した新規フォルダーの `Owner` が、昇格トークンの既定所有者である `BUILTIN\Administrators` になっています。`Protected`（`AreAccessRulesProtected`）は `False` で、親の `Temp` フォルダーから自動継承した ACE により、`AceCount` は `3` 件です。

<a id="ch38-observe-ace-inheritance" name="ch38-observe-ace-inheritance"></a>

### 4.6 継承と伝播を確認する

親から子への ACE の継承（[2.7節](#ch38-ace-inheritance)）を、フォルダーの階層ごとの ACL と、子ファイルの読み取りの結果から確かめます。

<a id="ch38-screen-verify-33-06-a-section" name="ch38-screen-verify-33-06-a-section"></a>

#### 4.6.1 各階層の ACE（icacls /T）

クライアント端末上の昇格した PowerShell でテスト用フォルダー階層を作成して `(OI)(R)` を付けた状態で、配下の ACL 一覧と昇格していないシェルからの読み取り結果を比べます（仕組みは[2.7節](#ch38-ace-inheritance)と[2.7.4節](#ch38-ace-inheritance-e4aa020)）。

```powershell
# 1. 昇格した PowerShell でテスト用階層を作成し、(OI)(R) を設定して各階層の ACE を確認する
$d = "$env:TEMP\Inh"
New-Item -ItemType Directory -Force "$d\Child\GrandChild" | Out-Null
Set-Content "$d\Child\f1.txt" 'x'
Set-Content "$d\Child\GrandChild\f2.txt" 'x'
icacls $d /inheritance:r /grant 'BUILTIN\Administrators:(OI)(CI)(F)' /grant "$($env:USERDOMAIN)\$($env:USERNAME):(OI)(R)"
icacls $d /T
```

<a id="ch38-screen-verify-33-06-a" name="ch38-screen-verify-33-06-a"></a>

![画面38-16a 各階層の ACE（icacls /T）](../images/captures/VERIFY-38-06-a.png)

**画面38-16a**　各階層の ACE（icacls /T）

[画面38-16b](#ch38-screen-verify-33-06-b)では、昇格していないシェルでフォルダーの一覧表示と子ファイルの読み取りを比べています。確認後は昇格した PowerShell からテスト用フォルダーごと削除します。

```powershell
# 2. 昇格していないシェルで一覧表示と子ファイル読み取りを確認する
$d = "$env:TEMP\Inh"
Get-ChildItem $d
Get-ChildItem "$d\Child"
Get-Content "$d\Child\f1.txt"

# 3. 確認後、昇格した PowerShell でテスト用フォルダーごと削除する
Remove-Item "$env:TEMP\Inh" -Recurse -Force
```

<a id="ch38-screen-verify-33-06-b" name="ch38-screen-verify-33-06-b"></a>

![画面38-16b 昇格していないシェルでの一覧と読み取り](../images/captures/VERIFY-38-06-b.png)

**画面38-16b**　昇格していないシェルでの一覧と読み取り

<a id="ch38-screen-verify-33-06-c" name="ch38-screen-verify-33-06-c"></a>

![画面38-16c 子フォルダーの Advanced Security Settings](../images/captures/VERIFY-38-06-c.png)

**画面38-16c**　子フォルダーの Advanced Security Settings

試験用フォルダー `$env:TEMP\Inh` に利用者への `(OI)(R)`（ファイルにだけ継承する読み取り）を付け、下位の ACE を `icacls /T` で確認すると、[画面38-16a](#ch38-screen-verify-33-06-a)のようになります。`icacls /T` の出力で、パスごとの利用者の ACE は次のとおりです。どのパスでも、利用者の ACE の直後の行は `BUILTIN\Administrators` です。

| パス | 利用者の ACE |
|---|---|
| `Inh` | `(OI)(R)` |
| `Child` | `(I)(OI)(IO)(R)` |
| `f1.txt` | `(I)(R)` |
| `GrandChild` | `(I)(OI)(IO)(R)` |
| `f2.txt` | `(I)(R)` |

OI だけの ACE は子フォルダーでは継承専用（`IO`）、ファイルでは有効な ACE として入り、`IO` の ACE が孫フォルダーにも残るため深い階層のファイルまで届きます[[25]](#ch38-ref-25)。

- [画面38-16b](#ch38-screen-verify-33-06-b)（昇格していないシェル）：`Get-ChildItem $d` は `Child` を 1行表示する一方、`Get-ChildItem "$d\Child"` は `Access to the path ... is denied.` で失敗し、`Get-Content "$d\Child\f1.txt"` は `x` を返します。`Inh` は ACE が有効なため一覧でき、`Child` は `IO` のため一覧できません。それでも `Child\f1.txt` を読めるのは、既定で Bypass traverse checking の特権があり途中のフォルダーを通過する権利（FILE_TRAVERSE）が検査されず[[19]](#ch38-ref-19)、ファイル自身に有効な読み取り ACE があるためです。
- [画面38-16c](#ch38-screen-verify-33-06-c)（`Child` の「Advanced Security Settings」）：利用者の行は Allow・Read・Inherited from が親フォルダー `Inh`・Applies to が `Files only`（`(OI)(IO)` に相当）であり、`Administrators` は Full control・`This folder, subfolders and files` です。ファイルだけに適用される ACE はフォルダーでは継承専用として残るため、フォルダー自体は開けないのに下位のファイルへ届きます。

<a id="ch38-observe-inheritance-protection" name="ch38-observe-inheritance-protection"></a>

#### 4.6.2 親 OU の ACE 追加が通常の子へ伝播し継承保護した子では遮断されることを確認する

> [!WARNING]
> 試験用の子 OU・グループ・ユーザーを作成して ACL の継承保護と `dsacls` による ACE 追加を試した後、試験用子 OU を再帰削除します（Domain Admins 権限が必要です）。必ず `OU=Tests` 配下の専用の試験用 OU で試してください。

ドメインコントローラー上の昇格した PowerShell で、テスト用 OU に通常のユーザー（`u-inh`）と `SetAccessRuleProtection($true, $true)` で DACL 継承を保護したユーザー（`u-prot`）を作成します。そのうえで親 OU へ ACE を追加し、子オブジェクト側の実 DACL を確認します（[2.2.1節](#ch38-descriptor-fields-82681d1)、[2.7.2節](#ch38-ace-inheritance-d199dbf)、[4.9節](#ch38-acl-diagnosis)）。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'InhTest' -Path $base -ProtectedFromAccidentalDeletion:$false
$ou = "OU=InhTest,$base"
New-ADGroup -Name 'RoleOps' -GroupScope Global -Path $ou
New-ADUser -Name 'u-inh' -SamAccountName 'u-inh' -Path $ou
New-ADUser -Name 'u-prot' -SamAccountName 'u-prot' -Path $ou
try {
    $pDn = (Get-ADUser 'u-prot').DistinguishedName
    $acl = Get-Acl "AD:$pDn"
    $acl.SetAccessRuleProtection($true, $true)
    Set-Acl "AD:$pDn" $acl

    # 子孫クラス（user）を指定するときは /I:S と対象属性・権利を指定し、子側の実 ACE 件数まで検証する
    dsacls $ou /I:S /G 'AD\RoleOps:RP;telephoneNumber;user' | Select-String 'completed'
    "u-inh has RoleOps ACE: $((Get-Acl "AD:$((Get-ADUser 'u-inh').DistinguishedName)").Access | Where-Object { $_.IdentityReference -like '*RoleOps' } | Measure-Object | Select-Object -ExpandProperty Count)"
    "u-prot (inheritance blocked) has RoleOps ACE: $((Get-Acl "AD:$pDn").Access | Where-Object { $_.IdentityReference -like '*RoleOps' } | Measure-Object | Select-Object -ExpandProperty Count)"
} finally {
    Remove-ADUser -Identity 'u-inh' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADUser -Identity 'u-prot' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADGroup -Identity 'RoleOps' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch38-screen-verify-33-13" name="ch38-screen-verify-33-13"></a>

![画面38-17 親 OU への ACE 追加時における子オブジェクト側の実 ACE 件数検証](../images/captures/VERIFY-38-13.png)

**画面38-17**　親 OU への ACE 追加時における子オブジェクト側の実 ACE 件数検証

[画面38-17](#ch38-screen-verify-33-13)では、`u-prot` に `SetAccessRuleProtection($true, $true)`（既存の継承 ACE を明示 ACE としてコピーしたうえで以後の親継承を遮断）を適用した後、親 OU へ子孫の `user` クラスに対する `telephoneNumber` 読み取り許可（`/I:S`・`RP;telephoneNumber;user`）を追加しています。`dsacls` が `The command completed successfully` を返した直後に両ユーザーの DACL を確認すると、継承が有効な `u-inh` では `RoleOps` の ACE が `1` 件伝播しているのに対し、継承を保護した `u-prot` では `0` 件のまま遮断されています。[4.9節](#ch38-acl-diagnosis)で扱うとおり、親 OU への委任後はコマンドの終了表示だけでなく、子オブジェクト側の実 DACL に目的の ACE が入ったことと保護対象で遮断されたことの両方を件数で確かめます。

継承の保護のオン／オフによる子オブジェクト側への伝播の違いは次のとおりです（既存オブジェクトの保護を解除して親の継承を再開するときは `$acl.SetAccessRuleProtection($false, $false)` で戻します）。

| 子オブジェクトの継承保護 | `AreAccessRulesProtected` | 親 OU へ新規 ACE を追加した後の子側 DACL |
| --- | --- | --- |
| **オフ（既定：`u-inh`）** | `False` | 親 OU の継承可能 ACE が自動で伝播し、子側の `RoleOps` ACE が **1件** になる |
| **オン（`SetAccessRuleProtection($true, $true)`：`u-prot`）** | `True`（SDDL に `P`） | 親 OU からの新規伝播が遮断され、子側の `RoleOps` ACE は **0件** のまま変わらない |

<a id="ch38-observe-adminsdholder" name="ch38-observe-adminsdholder"></a>

### 4.7 SDProp による ACL の変化を確認する

SDProp（[2.8節](#ch38-adminsdholder)）による更新の前後で、保護グループの所属者の DACL に個別に設定した ACE が残るかを比べます。

<a id="ch38-screen-verify-33-07-a-section" name="ch38-screen-verify-33-07-a-section"></a>

#### 4.7.1 SDProp の手動実行前後で保護対象の ACE と adminCount を比較する

> [!WARNING]
> テスト用ユーザーを保護グループ（`Print Operators`）に追加し、PDC エミュレーターの rootDSE で `RunProtectAdminGroupsTask` を即時実行します（Domain Admins 権限が必要です）。保護グループへの追加は特権を与え、外した後も `adminCount = 1` と継承保護が残るため、専用の試験用アカウントだけで実施し、確認後はテスト用アカウントを削除します。

通常のユーザーと保護グループ所属ユーザーの両方に同じ明示 ACE を付けた後、PDC エミュレーター上で SDProp を即時実行して前後の ACL と `adminCount` を比較します（仕組みは[2.8節](#ch38-adminsdholder)）。

```powershell
# PDC エミュレーター（dc01）上の昇格した PowerShell で実行する
$dc = 'dc01.ad.example.com'
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADUser -Name 'sdp-norm' -SamAccountName 'sdp-norm' -Path $ou -Server $dc
New-ADUser -Name 'sdp-prot' -SamAccountName 'sdp-prot' -Path $ou -Server $dc
Add-ADGroupMember -Identity 'Print Operators' -Members 'sdp-prot' -Server $dc

$nDn = (Get-ADUser 'sdp-norm' -Server $dc).DistinguishedName
$pDn = (Get-ADUser 'sdp-prot' -Server $dc).DistinguishedName
dsacls "\\$dc\$nDn" /G 'AD\alice:GR' | Out-Null
dsacls "\\$dc\$pDn" /G 'AD\alice:GR' | Out-Null
dsacls "\\$dc\$nDn" | Select-String 'alice'
dsacls "\\$dc\$pDn" | Select-String 'alice'

# PDC エミュレーターの rootDSE に RunProtectAdminGroupsTask = 1 を書き込んで即時実行する
$r = [ADSI]"LDAP://$dc/RootDSE"
$r.Put('RunProtectAdminGroupsTask', 1)
$r.SetInfo()
Start-Sleep -Seconds 20

Get-ADUser -LDAPFilter '(|(cn=sdp-norm)(cn=sdp-prot))' -Properties adminCount -Server $dc | Format-Table Name, adminCount
dsacls "\\$dc\$nDn" | Select-String 'alice'
dsacls "\\$dc\$pDn" | Select-String 'alice'

# 確認後に保護グループから外し、検証用アカウントを削除する
Remove-ADGroupMember -Identity 'Print Operators' -Members 'sdp-prot' -Server $dc -Confirm:$false
Remove-ADUser -Identity 'sdp-norm' -Server $dc -Confirm:$false
Remove-ADUser -Identity 'sdp-prot' -Server $dc -Confirm:$false
```

<a id="ch38-screen-verify-33-07-a" name="ch38-screen-verify-33-07-a"></a>

![画面38-18a SDProp の手動実行の前](../images/captures/VERIFY-38-07-a.png)

**画面38-18a**　SDProp の手動実行の前

<a id="ch38-screen-verify-33-07-b" name="ch38-screen-verify-33-07-b"></a>

![画面38-18b SDProp の手動実行の後](../images/captures/VERIFY-38-07-b.png)

**画面38-18b**　SDProp の手動実行の後

OU に通常のユーザー `sdp-norm` と保護グループのメンバー `sdp-prot` を作り（`sdp-prot` だけを `Print Operators` に加えます）、両方に `dsacls ... /G 'AD\alice:GR'` で alice の ACE を付けてから SDProp を手動で実行すると、[画面38-18a](#ch38-screen-verify-33-07-a)・[画面38-18b](#ch38-screen-verify-33-07-b)のようになります。SDProp を手動で即時実行するには、PDC エミュレーターの rootDSE の `RunProtectAdminGroupsTask` に `1` を書き込みます。上のコードは ADSI（`$r.Put('RunProtectAdminGroupsTask', 1); $r.SetInfo()`）で書き込んでおり、Ldp で PDC エミュレーターの DC に接続して同じ属性を変更しても実行できます。この操作で SDProp はただちに動作し、定期実行の間隔には影響しません[[5]](#ch38-ref-5)。

[画面38-18a](#ch38-screen-verify-33-07-a)は実行前で、どちらのユーザーにも `Allow LAB\alice   SPECIAL ACCESS` の行があります（`GR` で付けた ACE は `dsacls` では権利名でなく `SPECIAL ACCESS` と表示されます）。[画面38-18b](#ch38-screen-verify-33-07-b)は、実行して 20秒待った後です。`sdp-prot` の `adminCount` は 1 になり、alice の行が消えて `Select-String` は何も返しません。`sdp-norm` には `Allow LAB\alice   SPECIAL ACCESS` が残っています。AdminSDHolder の ACL には alice の ACE がないので、SDProp が `sdp-prot` の記述子を AdminSDHolder に合わせると、alice の行は消え、`adminCount` が 1 になります。同じ ACE でも、保護グループの所属者だけが SDProp の実行後に戻り、通常のユーザーには残ります。したがって、ACL が時間とともに戻ることは、通常の継承ではなく SDProp を疑う根拠になります。

SDProp 実行前後の通常アカウントと保護アカウントの違いをまとめると次のとおりです。

| 対象アカウント | SDProp 実行前の `alice` ACE | SDProp 実行後の `alice` ACE | `adminCount` と DACL 継承保護 |
| --- | --- | --- | --- |
| **通常ユーザー（`sdp-norm`）** | あり（[画面38-18a](#ch38-screen-verify-33-07-a)） | **そのまま残る**（[画面38-18b](#ch38-screen-verify-33-07-b)） | `adminCount` 未設定、親 OU の継承有効 |
| **保護グループ所属（`sdp-prot`）** | あり（[画面38-18a](#ch38-screen-verify-33-07-a)） | **消去され AdminSDHolder 基準へ上書き**（[画面38-18b](#ch38-screen-verify-33-07-b)） | `adminCount = 1`、継承無効（保護グループから外した後も自動では戻らない） |

確認が終わったら、`Remove-ADUser -Identity 'sdp-norm' -Confirm:$false` と `Remove-ADUser -Identity 'sdp-prot' -Confirm:$false` で試験用アカウントを削除して元に戻します。

<a id="ch38-observe-ace-binary" name="ch38-observe-ace-binary"></a>

### 4.8 ACE の GUID とマスクを確認する

ACE の ObjectType と InheritedObjectType（[3.1節](#ch38-ace-binary)）を、管理ツールが表示する権利名と対象クラスに対応付けます。

<a id="ch38-screen-verify-33-04-a-section" name="ch38-screen-verify-33-04-a-section"></a>

#### 4.8.1 dsacls と Get-Acl で見た Reset Password の ACE

> [!WARNING]
> テスト用 OU に `dsacls` で委任 ACE を追加します（Domain Admins または対象 OU の `WRITE_DAC` 権限が必要です）。試験用の OU で実施し、確認後は `dsacls $ou /R 'AD\HelpDesk'` または試験用 OU の削除で元に戻します。

ドメインコントローラー上の昇格した PowerShell で、テスト用 OU に `AD\HelpDesk` への `Reset Password` を子孫の `user` オブジェクト限定で付与し、`dsacls`、`Get-Acl`、および `dsa.msc` の GUI 表示を突き合わせます（仕組みは[3.1.3節](#ch38-ace-binary-e0aeecd)）。

```powershell
Import-Module ActiveDirectory
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADGroup -Name 'HelpDesk' -GroupScope Global -GroupCategory Security -Path $ou
try {
    dsacls $ou /I:S /G 'AD\HelpDesk:CA;Reset Password;user'
    dsacls $ou | Select-String 'HelpDesk'
    (Get-Acl "AD:\$ou").Access | Where-Object IdentityReference -like '*HelpDesk' |
        Format-List IdentityReference, ActiveDirectoryRights, InheritanceType, ObjectType, InheritedObjectType
    $root = Get-ADRootDSE
    Get-ADObject -SearchBase "CN=Extended-Rights,$($root.configurationNamingContext)" -LDAPFilter '(displayName=Reset Password)' -Properties displayName, rightsGuid |
        Format-Table Name, displayName, rightsGuid -AutoSize
    [guid](Get-ADObject -SearchBase $root.schemaNamingContext -LDAPFilter '(lDAPDisplayName=user)' -Properties schemaIDGUID).schemaIDGUID
} finally {
    dsacls $ou /R 'AD\HelpDesk' | Out-Null
    Remove-ADGroup -Identity 'HelpDesk' -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch38-screen-verify-33-04-a" name="ch38-screen-verify-33-04-a"></a>

![画面38-19a dsacls と Get-Acl で見た Reset Password の ACE](../images/captures/VERIFY-38-04-a.png)

**画面38-19a**　dsacls と Get-Acl で見た Reset Password の ACE

OU に `dsacls $ou /I:S /G 'AD\HelpDesk:CA;Reset Password;user'` を実行して、グループ `HelpDesk` に user オブジェクトへの Reset Password を、子孫だけに継承する形で与えます（`/I:S` は子孫だけ、`CA` は control access です）。同じ ACE を `dsacls`、`Get-Acl`、GUI で確認すると、[画面38-19a](#ch38-screen-verify-33-04-a)〜[画面38-19c](#ch38-screen-verify-33-04-c)のようになります。[画面38-19a](#ch38-screen-verify-33-04-a)では、`dsacls` が `Allow LAB\HelpDesk   Reset Password` を示します。`Get-Acl` の ACE は `ActiveDirectoryRights : ExtendedRight`、`InheritanceType : Descendents`、`ObjectType : 00299570-246d-11d0-a768-00aa006e0529`、`InheritedObjectType : bf967aba-0de6-11d0-a285-00aa003049e2` です。`rightsGuid` が `00299570-…` の `controlAccessRight` は、`DisplayName` が `Reset Password`、`Name` が `User-Force-Change-Password` です。user クラスの `schemaIDGUID` は `bf967aba-…` で、`InheritedObjectType` と一致します。

<a id="ch38-screen-verify-33-04-b" name="ch38-screen-verify-33-04-b"></a>

![画面38-19b 同じ ACE の Advanced Security Settings](../images/captures/VERIFY-38-04-b.png)

**画面38-19b**　同じ ACE の Advanced Security Settings

[画面38-19b](#ch38-screen-verify-33-04-b)は、dsa.msc で OU を開いた「Advanced Security Settings」で、先頭の `HelpDesk (LAB\HelpDesk)` の行は Allow、Access が `Reset password`、Inherited from が `None`、Applies to が `Descendant User objects` です。

<a id="ch38-screen-verify-33-04-c" name="ch38-screen-verify-33-04-c"></a>

![画面38-19c 同じ ACE の Permission Entry](../images/captures/VERIFY-38-04-c.png)

**画面38-19c**　同じ ACE の Permission Entry

[画面38-19c](#ch38-screen-verify-33-04-c)は、その行の「Permission Entry」で、Applies to が `Descendant User objects`、Permissions では `Reset password` だけにチェックが入っています。GUI の 1行（Reset password、Descendant User objects）は、マスク、2つの GUID、継承フラグの組を 1つの名前にまとめて見せています。権利名が ACE の `ObjectType`（`rightsGuid`）に、適用先が `InheritedObjectType`（`schemaIDGUID`）に対応します。この `ObjectType`（`00299570-246d-11d0-a768-00aa006e0529`）と `InheritedObjectType`（`bf967aba-0de6-11d0-a285-00aa003049e2`）の組によって、パスワード リセットは `user` だけに適用され、`computer` へのリセットや別の属性への書き込みは拒否されます。この動作は、[第41章](41-administrative-delegation.md#ch41-screen-verify-41-16)の実機画面で確認できます。

<a id="ch38-acl-diagnosis" name="ch38-acl-diagnosis"></a>

### 4.9 アクセス制御が期待どおりに働かない箇所を確認する

アクセスが期待と違うときは、ドメインコントローラー上の PowerShell などで構造の要素を生の値のまま記録してから読み解きます（評価の順序と読み方は[2.4節](#ch38-ace-evaluation)と[3.1.4節](#ch38-ace-binary-2dabfa8)）。

```powershell
Import-Module ActiveDirectory
$dn = 'OU=Tests,DC=ad,DC=example,DC=com'
$sd = Get-Acl -Path "AD:\$dn"
[pscustomobject]@{
    DistinguishedName       = $dn
    Owner                   = $sd.Owner
    AreAccessRulesProtected = $sd.AreAccessRulesProtected
    AceCount                = $sd.Access.Count
} | Format-List
$sd.Access | Select-Object IdentityReference, AccessControlType, ActiveDirectoryRights, ObjectType, InheritedObjectType, InheritanceType, IsInherited |
    Format-Table -AutoSize
```

診断記録には、対象の DN またはリソースのパス、対象の DC またはサーバー、Owner SID、DACL の保護、明示/継承、各 ACE のトラスティの SID、マスク、種類、ObjectType、InheritedObjectType、継承フラグを含めます。表示名は変わることがあり、解決に失敗することもあるので、生の SID・マスク・GUID・フラグまで記録しておくと、後から当時の許可を再現できます。表示名を解決できない SID を「不明だから不要」と削除してはいけません。信頼先に届かない、アカウントが削除された、名前を解決する権限がないなどで、名前を解決できないだけで、ACE は有効である可能性があります。到達しない DC や名前解決の権限の問題を、先に調べます。

有効アクセスの GUI は便利ですが、認証、アプリケーション、暗号、ネットワークの条件まで評価した結果とは限りません。実際のトークン、対象型、要求マスク、偽装、MIC、中央アクセス規則、共有層などが違うと結果は変わります。DACL だけを解析するツールの「許可」は、業務操作が成功する証明にはなりません。

読み取りに使う管理ツールには、Active Directory Users and Computers（Active Directory ユーザーとコンピューター、`dsa.msc`）の `Advanced Security Settings`（セキュリティの詳細設定）、ADAC、`Ldp.exe` のほか、`Get-Acl`（`AD:` ドライブ）、`dsacls`、`icacls` があります。監査 SACL の取得には SeSecurityPrivilege が必要です[[22]](#ch38-ref-22)。 整合性ラベルは、監査の SACL とは別の情報として READ_CONTROL で読めます[[21]](#ch38-ref-21)。 取得した情報を「全体」と呼ぶ前に、要求した範囲を確認してください。診断で保存する記録には対象の内部名が含まれうるので、収集場所と閲覧者を制限してください。

AD の属性変更では、DACL が書き込みを許したかどうかと、SACL と監査ポリシーがその書き込みを記録したかどうかが、別々に決まります。監査ポリシーと対象の SACL が合っていても、変更を受け付けた DC とは別の DC の Security ログを見ていれば、目当ての記録は見つかりません。イベントがなくても、変更がなかったとは限らないので、[第47章 2.8.6節](47-security-settings.md#ch47-ad-directory-audit)に沿って、操作を受けた DC のログを開き、そのログが操作の時刻まで残っているかを確かめてください。

症状から原因の層を切り分ける手順は、[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)にあります。

ACL を変更したときは、次の項目を記録してください。

| 項目 | 記録する内容 |
| --- | --- |
| 対象 | 対象の DN またはリソースのパス、型 |
| Owner と制御フラグ | 旧／新の Owner、旧／新の制御フラグ |
| ACE | SID、type、mask、GUID、flags、継承元 |
| 変更の経緯 | 変更者、承認、タスク、時間 |
| 検証と復旧 | 使用した DC、想定外の操作が拒否されることの確認、復旧方法 |

SACL を読む権利がなければ、SACL は取得できていません[[22]](#ch38-ref-22)。 DACL と SACL のそれぞれについて、取得できた範囲と取得できなかった範囲を書いてください。SACL を読めていなければ、「差分なし」ではなく「DACL の差分なし」と書きます。

ACL が変わる原因として、通常の親継承と保護アカウントの SDProp は別です。変更前のスナップショットと変更後の子オブジェクトの結果を比べて、どちらの原因で変わったかを分けてください。60分待って戻った ACL がすべて SDProp とは限らず、管理製品や GPO、親からの伝播も原因として考えられます。対象が何の基準で管理されているかを特定してください。

記述子を保存できただけでは、変更は完了しません。許したい操作（必要な mask/GUID）だけが成功し、スコープ外の操作、Owner/DACL の変更、保護対象、低整合性などの想定した制約が引き続き働き、全関係 DC に収束したことを確認して、完了とします。

<a id="ch38-summary" name="ch38-summary"></a>

## まとめ

セキュリティ記述子は、対象の所有者、DACL、SACL、制御フラグを束ね、要求側のトークンと照合してアクセスを判定する仕組みです。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| セキュリティ記述子のどの部分をどう読み書きするか | 所有者、主グループ、DACL、SACL、制御フラグは部分ごとに必要な権利が異なり、変更する部分だけを指定して読み書きします。SDDL は各欄の略号で記述子を表します | [2.2 セキュリティ記述子の構造](#ch38-descriptor-fields) |
| DACL・SACL・所有者の暗黙権限はどう分かれるか | DACL は許可と拒否（AD DS では NULL DACL 禁止）、SACL は監査と整合性ラベルを保持します。所有者の暗黙権限は `Owner Rights`（`S-1-3-4`）や `BlockOwnerImplicitRights` で制限されます | [2.3 DACL と SACL](#ch38-dacl-sacl) |
| DACL の ACE はどの順で評価されるか | 明示 ACE が継承 ACE より先、同階層では Deny が Allow より先に並ぶ正規順序で評価され、要求ビットがすべて満たされた時点または拒否された時点で決まります | [2.4 アクセス チェックの評価順序](#ch38-ace-evaluation) |
| DACL で許可されているのに書き込みが拒否されるのはなぜか | DACL の評価より先に MIC がトークンの整合性レベルと対象の整合性ラベルを比べ、低い整合性レベルからの書き込みを `NO_WRITE_UP` で遮断するためです | [2.5 強制整合性制御（MIC）と DACL の評価順](#ch38-mandatory-integrity) |
| 新しい AD オブジェクトの初期 ACL はどう決まるか | 明示の指定、クラスの `defaultSecurityDescriptor`、親の継承可能 ACE、および NC ごとの DAG の規則を組み合わせて DC が生成します | [2.6 新しいオブジェクトに ACL が作られる過程](#ch38-initial-acl) |
| 親 OU の ACE が子オブジェクトへ届かないのはなぜか | 親 ACE の継承フラグや `InheritedObjectType` のクラス指定に一致しない場合、または子側で `SE_DACL_PROTECTED` により継承が保護されているためです | [2.7 継承フラグと伝播](#ch38-ace-inheritance) |
| 保護グループから外したユーザーにも OU 委任が届かないのはなぜか | SDProp による定期上書きは止まりますが、無効化された継承フラグと `adminCount = 1` は自動では元に戻らないためです | [2.8 AdminSDHolder と SDProp](#ch38-adminsdholder) |
| ACL の肥大化と検証不能をどう防ぐか | ユーザー個別の ACE や過剰な Deny を避け、ロール グループ中心の最小権限で設計し、`WRITE_DAC` や `WRITE_OWNER` の権限を別に洗い出します | [2.9 ACL を小さく、検証可能にする設計](#ch38-acl-design) |
| AD DS のオブジェクト固有 ACE にある 2つの GUID は何を限定するか | `ObjectType` は対象の属性・プロパティ セット・拡張権利・子クラスを限定し、`InheritedObjectType` はその ACE を継承して有効化する子クラスを限定します | [3.1 ACL と ACE のバイナリ構造](#ch38-ace-binary) |

<a id="ch38-related" name="ch38-related"></a>

関係する章は次のとおりです。

- ACE のトラスティや所有者として記録される SID の構造：[第36章](36-security-identifiers.md#ch36-overview)
- 認証した主体の SID と特権から作るアクセストークン：[第37章](37-access-tokens.md#ch37-overview)
- クラスと属性の定義、`defaultSecurityDescriptor` の元となるスキーマ：[第2章](02-schema.md#ch02-overview)
- 保護グループのスコープと権限経路：[第34章 3.2.1節](34-security-principals.md#ch34-built-in-privilege-paths-75e9eb9)、[第34章 3.3.1節](34-security-principals.md#ch34-protected-principals-8ebcddf)
- クレーム、複合認証、動的アクセス制御（DAC）：[第40章](40-claims-compound-auth-dac.md#ch40-overview)
- OU とオブジェクト固有 ACE を用いた管理権限の委任設計：[第41章](41-administrative-delegation.md#ch41-overview)
- AD DS の監査設定とイベント 5136・4662 の読み方：[第47章 2.8.6節](47-security-settings.md#ch47-ad-directory-audit)、[第67章 2.5節](67-security-audit-logs.md#ch67-ds-access-changes)
- 症状からの横断的な診断：[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)

[第39章](39-permissions.md#ch39-overview)では、ファイル共有、NTFS、AD オブジェクト、特権、ユーザー権利をまたいで最終的な実効アクセスが決まる仕組みを説明します。

<a id="ch38-references" name="ch38-references"></a>

## 参考資料

- [1] <a id="ch38-ref-1" name="ch38-ref-1"></a>How Security Descriptors and Access Control Lists Work（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc781716(v=ws.10)
- [2] <a id="ch38-ref-2" name="ch38-ref-2"></a>Order of ACEs in a DACL（明示優先、階層ごとの Deny/Allow、追加 API の責任）。https://learn.microsoft.com/en-us/windows/win32/secauthz/order-of-aces-in-a-dacl
- [3] <a id="ch38-ref-3" name="ch38-ref-3"></a>Mandatory Integrity Control（DACL より前の評価、整合性ラベル）。https://learn.microsoft.com/en-us/windows/win32/secauthz/mandatory-integrity-control
- [4] <a id="ch38-ref-4" name="ch38-ref-4"></a>Special Identity Groups（Owner Rights、Creator Owner、Principal Self）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-special-identities-groups
- [5] <a id="ch38-ref-5" name="ch38-ref-5"></a>Appendix C: Protected Accounts and Groups（AdminSDHolder、PDC、SDProp、60分、継承遮断）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/appendix-c--protected-accounts-and-groups-in-active-directory
- [6] <a id="ch38-ref-6" name="ch38-ref-6"></a>How Security Descriptors are Set on New Directory Objects（現行の明示・schema・親継承の合成）。https://learn.microsoft.com/en-us/windows/win32/ad/how-security-descriptors-are-set-on-new-directory-objects
- [7] <a id="ch38-ref-7" name="ch38-ref-7"></a>How DACLs Control Access to an Object（主体トークンと ACE の順序付き評価）。https://learn.microsoft.com/en-us/windows/win32/secauthz/how-dacls-control-access-to-an-object
- [8] <a id="ch38-ref-8" name="ch38-ref-8"></a>MS-ADTS: Security Descriptor Requirements（NULL DACL 禁止、親継承、CreateSecurityDescriptor 入力）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/081c41f0-4c8d-4ab0-971d-77ec2504375a
- [9] <a id="ch38-ref-9" name="ch38-ref-9"></a>MS-ADTS: Processing Specifics（DACL なしの明示 Add 失敗、継承 ACE の再計算）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/e42f988c-72a0-4f8d-a705-7235eac175d9
- [10] <a id="ch38-ref-10" name="ch38-ref-10"></a>MS-ADTS: Owner and Group Defaulting Rules（DAG、TokenOwner、user SID）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/3ac403a6-4e8e-488d-8ef6-c7fa1aa785b6
- [11] <a id="ch38-ref-11" name="ch38-ref-11"></a>MS-ADTS: Default Administrators Group（NC 別の所属優先順）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/33abc217-7906-429e-b66c-dac92ce4f453
- [12] <a id="ch38-ref-12" name="ch38-ref-12"></a>MS-ADTS: Blocking Implicit Owner Rights（computer/派生クラス、要求者、OS/更新条件）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/fb7c101d-ec8b-4fbf-bca8-7d7c2d747d0c
- [13] <a id="ch38-ref-13" name="ch38-ref-13"></a>KB5008383: Active Directory permissions updates（dSHeuristics 第28/29文字、監査/強制）。https://support.microsoft.com/en-us/servicing/os/windows-server/2021/11/kb5008383-active-directory-permissions-updates-cve-2021-42291
- [14] <a id="ch38-ref-14" name="ch38-ref-14"></a>MS-ADTS: SD Defaulting Rules（classSchema の defaultSecurityDescriptor、SID 文脈）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/5ba06266-a8ef-4d34-9c29-411676249bcd
- [15] <a id="ch38-ref-15" name="ch38-ref-15"></a>Security Descriptor String Format（`O:`/`G:`/`D:`/`S:`、`P`/`AI`、空の ACL と `NO_ACCESS_CONTROL`、DEFAULTED は文字列に残らない）。https://learn.microsoft.com/en-us/windows/win32/secauthz/security-descriptor-string-format
- [16] <a id="ch38-ref-16" name="ch38-ref-16"></a>ACE Strings（ACE 文字列の欄、種類・フラグ・権利の略号）。https://learn.microsoft.com/en-us/windows/win32/secauthz/ace-strings
- [17] <a id="ch38-ref-17" name="ch38-ref-17"></a>SID Strings（SID の略号）。https://learn.microsoft.com/en-us/windows/win32/secauthz/sid-strings
- [18] <a id="ch38-ref-18" name="ch38-ref-18"></a>ACCESS_MASK（ビットの割り当て）。https://learn.microsoft.com/en-us/windows/win32/secauthz/access-mask
- [19] <a id="ch38-ref-19" name="ch38-ref-19"></a>File Access Rights Constants（ファイルの権利の値、FILE_TRAVERSE と Bypass traverse checking）。https://learn.microsoft.com/en-us/windows/win32/fileio/file-access-rights-constants
- [20] <a id="ch38-ref-20" name="ch38-ref-20"></a>icacls（略号、継承の表示、正規の順序の維持）。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/icacls
- [21] <a id="ch38-ref-21" name="ch38-ref-21"></a>SECURITY_INFORMATION（部分ごとの読み書きに要る権利、ラベル・リソース属性・CAP ID も SACL にある）。https://learn.microsoft.com/en-us/windows/win32/secauthz/security-information
- [22] <a id="ch38-ref-22" name="ch38-ref-22"></a>SACL Access Right（ACCESS_SYSTEM_SECURITY と SeSecurityPrivilege）。https://learn.microsoft.com/en-us/windows/win32/secauthz/sacl-access-right
- [23] <a id="ch38-ref-23" name="ch38-ref-23"></a>Privilege Constants (Authorization)（SeTakeOwnershipPrivilege、SeRestorePrivilege）。https://learn.microsoft.com/en-us/windows/win32/secauthz/privilege-constants
- [24] <a id="ch38-ref-24" name="ch38-ref-24"></a>Control Access Rights (AD DS)（拡張権利、property set、validated write）。https://learn.microsoft.com/en-us/windows/win32/ad/control-access-rights
- [25] <a id="ch38-ref-25" name="ch38-ref-25"></a>ACE Inheritance Rules（OI/CI の組み合わせ、generic な権利と CREATOR OWNER の置き換え）。https://learn.microsoft.com/en-us/windows/win32/secauthz/ace-inheritance-rules
- [26] <a id="ch38-ref-26" name="ch38-ref-26"></a>ACE_HEADER structure (winnt.h)（継承フラグの意味）。https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-ace_header
- [27] <a id="ch38-ref-27" name="ch38-ref-27"></a>DACL for a New Object（一般の Win32オブジェクトの DACL の決め方）。https://learn.microsoft.com/en-us/windows/win32/secauthz/dacl-for-a-new-object
- [28] <a id="ch38-ref-28" name="ch38-ref-28"></a>Reducing the Active Directory Attack Surface（保護グループから外しても adminCount と継承の無効が残る）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/reducing-the-active-directory-attack-surface
- [29] <a id="ch38-ref-29" name="ch38-ref-29"></a>Advanced Audit Policy Configuration（4662、変更前後の値、SACL に一致したときだけ記録）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/advanced-audit-policy-configuration
- [30] <a id="ch38-ref-30" name="ch38-ref-30"></a>Organizational-Unit class（schemaIDGUID と既定のセキュリティ記述子）。https://learn.microsoft.com/en-us/windows/win32/adschema/c-organizationalunit
- [31] <a id="ch38-ref-31" name="ch38-ref-31"></a>Domain-DNS class（既定の SACL に OU の gPLink・gPOptions の監査 ACE）。https://learn.microsoft.com/en-us/windows/win32/adschema/c-domaindns
- [32] <a id="ch38-ref-32" name="ch38-ref-32"></a>GP-Link attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-gplink
- [33] <a id="ch38-ref-33" name="ch38-ref-33"></a>GP-Options attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-gpoptions
- [34] <a id="ch38-ref-34" name="ch38-ref-34"></a>Active Directory Domain Services maximum limits and scalability（ACL の 64 KB 上限と ACE 件数の目安）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/active-directory-domain-services-maximum-limits
- [35] <a id="ch38-ref-35" name="ch38-ref-35"></a>MS-ADTS: dSHeuristics（`fDontStandardizeSDs` 第12文字・`tenthChar` 第10文字・`AttributeAuthorizationOnLDAPAdd` 第28文字・`BlockOwnerImplicitRights` 第29文字）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/e5899be4-862e-496f-9a38-33950617d2c5
- [36] <a id="ch38-ref-36" name="ch38-ref-36"></a>MS-ADTS: Configurable State（`dwAdminSDExMask` 第16文字のビット割り当て）。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/50097362-ede5-40fa-973e-8d65e782e384
- [37] <a id="ch38-ref-37" name="ch38-ref-37"></a>Dynamic Access Control Overview（条件付き ACE・中央アクセス規則・中央アクセス ポリシー・Proposed permissions）。https://learn.microsoft.com/en-us/windows-server/identity/solution-guides/dynamic-access-control-overview

[前の章：第37章](37-access-tokens.md)｜[目次](../README.md#章一覧)｜[次の章：第39章](39-permissions.md)
