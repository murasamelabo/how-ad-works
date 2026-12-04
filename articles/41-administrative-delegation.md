# Active Directory 管理権限委任の仕組み

[前の章：第40章](40-claims-compound-auth-dac.md)｜[目次](../README.md#章一覧)｜[次の章：第42章](42-core-group-policy.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）です。Windows Server 2016、2019、2022 に共通する仕組みも扱います。

<a id="ch41-key-points" name="ch41-key-points"></a>

**この章のキーポイント**

- [AD DS](../GLOSSARY.md#term-ad-ds) の管理権限委任は、対象[組織単位](../GLOSSARY.md#term-ou)（OU）の[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）へ業務ロールグループ単位の[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）を記録します。日常のアカウント管理やヘルプデスク作業のために Domain Admins などの強い特権グループへ常時参加させずに済み、侵害時の影響範囲を抑えられます。
- 委任は ACE に記録されたグループの[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）で評価されるため、委任先グループのメンバーを変更できる主体も委任の設計対象に含めます。
- [グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）をリンクする許可は OU 側の属性にあり、GPO の設定を編集する許可は GPO 本体にあるため、別々に委任できます。
- OU の委任は継承条件とクラスの一致で子へ届きます。[AdminSDHolder](../GLOSSARY.md#term-adminsdholder) で保護されるアカウントには、OU からの通常の継承による委任は届きません。

**目次**

- [1. 概要：管理権限委任とは何か](#ch41-overview)
  - [1.1 管理権限委任とは何か](#ch41-overview-49199bc)
  - [1.2 OU の DACL と継承による管理権限委任のメリット](#ch41-overview-9b00ad1)
  - [1.3 全体像](#ch41-overview-02865a6)
- [2. 基本：管理権限委任を成り立たせる仕組み](#ch41-basics)
  - [2.1 管理委任とは何か](#ch41-delegation-scope)
  - [2.2 委任に関わる構成要素](#ch41-delegation-components)
  - [2.3 業務タスクを最小の権利へ分解する](#ch41-task-rights)
  - [2.4 制御の委任ウィザードが行うこと](#ch41-delegation-wizard)
  - [2.5 GPO の権限と OU の委任の関係](#ch41-gpo-delegation)
  - [2.6 OU の継承と保護されたアカウント](#ch41-protected-inheritance)
  - [2.7 グループベースの委任を設計する](#ch41-role-groups)
  - [2.8 状態の確認に使う値とコマンド](#ch41-observations)
- [3. 詳細：特権管理モデル・管理経路と既定値](#ch41-details)
  - [3.1 PAW、JIT、JEA との関係](#ch41-privileged-management)
  - [3.2 Windows Server 2025 での状態と歴史的背景](#ch41-version-history)
  - [3.3 管理経路のプロトコルとポート](#ch41-delegation-diagnosis-e7c1387)
  - [3.4 設定値・既定値・上限の一覧](#ch41-settings-limits)
- [4. 実機で確かめる：管理委任の ACE・継承と撤回の動作](#ch41-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch41-ho-tools)
  - [4.2 委任先のグループに至る所属を確認する](#ch41-observe-task-rights)
  - [4.3 委任ウィザードが作った ACE を確認する](#ch41-observe-delegation-wizard)
  - [4.4 GPO のリンク権限と編集権限を確認する](#ch41-observe-gpo-delegation)
  - [4.5 保護されたアカウントの継承とアクセス許可を確認する](#ch41-observe-protected-inheritance)
  - [4.6 委任が適用される範囲と撤回後の状態を確認する](#ch41-verification-revocation)
  - [4.7 委任された操作が失敗する箇所を確認する](#ch41-delegation-diagnosis)
- [まとめ](#ch41-summary)
- [参考資料](#ch41-references)

<a id="ch41-overview" name="ch41-overview"></a>

## 1. 概要：管理権限委任とは何か

<a id="ch41-overview-49199bc" name="ch41-overview-49199bc"></a>

### 1.1 管理権限委任とは何か

AD DS のアクセス許可と[実効アクセス](../GLOSSARY.md#term-effective-access)の仕組み（[第39章](39-permissions.md#ch39-ad-permissions)）を用いて、ヘルプデスクや拠点担当者へ「特定の OU の対象オブジェクトに対する特定の操作だけ」を分け与える仕組みが管理権限委任です[[1]](#ch41-ref-1)[[2]](#ch41-ref-2)。

管理権限委任の主な特徴は次のとおりです[[1]](#ch41-ref-1)[[2]](#ch41-ref-2)[[3]](#ch41-ref-3)[[13]](#ch41-ref-13)。

| 特徴 | 内容 |
| --- | --- |
| OU とオブジェクトの[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）への記録 | 担当グループに対する許可を、対象 OU などの DACL にオブジェクト固有 ACE として記録する |
| クラス・属性・拡張権利への細粒度分解 | ユーザー作成、パスワードリセット、特定属性の更新、GPO リンクなどをそれぞれ独立した権利とグローバル一意識別子（GUID）の組で与える |
| 継承による範囲制御 | 親 OU の継承フラグと `InheritedObjectType` により、指定した子孫クラスへ自動的に権限を行き渡らせる |
| 保護対象アカウントとの分離 | AdminSDHolder と Security Descriptor Propagator（SDProp）により、特権アカウントへ通常の OU 委任が波及しない境界を保つ |

管理権限委任で実現できる範囲と、対象外の条件は次のとおりです[[1]](#ch41-ref-1)[[2]](#ch41-ref-2)[[3]](#ch41-ref-3)[[13]](#ch41-ref-13)。

| 保証すること | 保証しないこと |
| --- | --- |
| 対象 OU の DACL と継承規則に従い、指定したロールグループへ最小限の AD 操作だけを許可すること | OU の区切りが、[フォレスト](../GLOSSARY.md#term-forest)管理者や[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）制御者から組織を隔離するセキュリティ境界になること |
| `InheritedObjectType` に一致する構造クラス（例：`user`）にだけ委任 ACE を有効化すること | `user` 向け委任がサブクラスの `inetOrgPerson` や `computer`、あるいは保護アカウントへ自動で届くこと |
| GPO のリンク権限（OU 側）と編集権限（GPO 本体側）を独立して委任できること | ロールグループから外した直後に、既存のトークンや入れ子グループ・直接 ACE などの別経路まで即座に遮断されること |

管理権限委任の仕組みは、次の作業で必要になります。

- 運用：ヘルプデスクへパスワードリセットやコンピューター参加だけを安全に任せ、一部アカウントで失敗する原因（保護対象、クラス不一致、KB5020276 の再利用制限）を切り分ける
- セキュリティ：委任先グループのメンバー管理権限、GPO リンクと編集の組み合わせ、[特権アクセスワークステーション](../GLOSSARY.md#term-paw)（PAW）・Just-In-Time（[JIT](../GLOSSARY.md#term-jit)）・[Just Enough Administration](../GLOSSARY.md#term-jea)（JEA）との併用を設計する
- 移行：旧環境から引き継いだ広すぎる OU 権限や組み込みオペレーターグループ依存を、ロールグループ中心の最小権限へ置き換える

<a id="ch41-overview-9b00ad1" name="ch41-overview-9b00ad1"></a>

### 1.2 OU の DACL と継承による管理権限委任のメリット

OU の DACL とオブジェクト固有 ACE の継承を使って管理権限を委任する仕組みは、次の要件を満たします[[1]](#ch41-ref-1)[[2]](#ch41-ref-2)[[3]](#ch41-ref-3)。

- Domain Admins や Account Operators のような広域の特権グループへ日常運用担当者を入れずに、拠点・部署・業務タスク単位で管理を分担できること
- 新しく追加されるユーザーやコンピューターへ毎回手作業で権限を付け直さず、OU 配置と継承によって一貫した委任を維持できること
- 通常の業務委任が広がっても、特権アカウントやフォレスト全体の制御権限が意図せず侵害されないこと

すべての管理作業を Domain Admins や組み込みオペレーターグループへ集約する方式では、パスワードリセットだけを任せたい担当者にまで[ドメイン](../GLOSSARY.md#term-domain)全体への過大な権限が渡ります。逆に、オブジェクト1件ごとに個別 ACE を付与する方式では運用が成り立たなくなります。これに対し、OU 階層へ業務ロールグループ単位のオブジェクト固有 ACE を置いて継承で子孫へ適用する方式では、過大な全体権限やオブジェクトごとの個別設定を避けながら権限範囲を維持できます[[1]](#ch41-ref-1)[[2]](#ch41-ref-2)[[16]](#ch41-ref-16)。

ただし、OU は管理スコープであってセキュリティ境界ではなく、フォレスト管理者はすべての OU を制御できます。また、特権アカウントだけは通常の OU 継承から外され、AdminSDHolder と SDProp による別の仕組みで保護されます[[3]](#ch41-ref-3)。さらに、名前が似ている [Kerberos](../GLOSSARY.md#term-kerberos) 委任（サービスが利用者の代わりに後続サービスへ認証する仕組み）や、各コンピューターのローカル特権とはまったく別の層として分離されています[[2]](#ch41-ref-2)。

この方式では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 委任の設計軸と他機構の区別 | 主体・対象・操作・期間・監査・再委任の 6要素を定め、Kerberos 委任やローカル特権と混同しない | 管理委任の定義と 6要素（[2.1節](#ch41-delegation-scope)） |
| 構成要素とセキュリティ境界 | ロールグループ、OU、2つの GUID、継承フラグ、複製の関係を整理し、OU とフォレスト境界を区別する | 委任に関わる構成要素とフォレスト境界（[2.2節](#ch41-delegation-components)） |
| 業務タスクの最小権利への分解 | パスワードリセット、グループ管理、ユーザー作成、コンピューター参加を必要な権利単位へ分解する | 業務タスク別の最小権利設計（[2.3節](#ch41-task-rights)） |
| ウィザードが作る ACE の検証 | 制御の委任ウィザードが生成する ACE の中身と差分をコマンドで確かめる | 制御の委任ウィザードの動作と差分確認（[2.4節](#ch41-delegation-wizard)） |
| GPO リンクと本体編集の分離 | OU 側の `gPLink`／`gPOptions` 権限と GPO 本体の編集権限を分けて管理し、結合リスクを評価する | GPO の権限と OU 委任の関係（[2.5節](#ch41-gpo-delegation)） |
| 継承の例外と保護アカウント | 継承保護や OU 移動、AdminSDHolder・SDProp により委任が届かない条件を確認する | OU の継承と保護されたアカウント（[2.6節](#ch41-protected-inheritance)） |
| ロールグループ中心の運用維持 | 組み込みオペレーター依存を避け、ロールグループ・命名・棚卸し・撤回経路を継続管理する | グループベースの委任設計（[2.7節](#ch41-role-groups)） |

<a id="ch41-overview-02865a6" name="ch41-overview-02865a6"></a>

### 1.3 全体像

AD DS の管理権限委任と、名前が似ている Kerberos 委任の違いを[図41-1](#figure-41-administrative-delegation-03)に示します。

<a id="figure-41-administrative-delegation-03" name="figure-41-administrative-delegation-03"></a>

![図41-1 管理権限委任と Kerberos 委任の違い](../images/41-administrative-delegation-03.png)

**図41-1**　管理権限委任と Kerberos 委任の違い

[図41-1](#figure-41-administrative-delegation-03)のとおり、管理権限委任は OU などの DACL に置いた ACE で「どのロールグループが AD オブジェクトのどの操作を行えるか」を決める仕組みであり、Kerberos 委任は認証フローにおいて「サービスが利用者の代わりに後続サービスへ認証できるか」を決める仕組みです。設定する場所も適用される場面も独立しているため、一方を構成してももう一方の効果は生まれません。

<a id="ch41-basics" name="ch41-basics"></a>

## 2. 基本：管理権限委任を成り立たせる仕組み

<a id="ch41-delegation-scope" name="ch41-delegation-scope"></a>

### 2.1 管理委任とは何か

管理委任は、担当者を Domain Admins や Enterprise Admins に常時参加させずに、特定の対象に対する特定の操作の権利だけを別の主体へ与える設計です。たとえば利用者 OU のパスワードリセット担当、特定グループの所属管理担当、特定 OU のコンピューター作成担当を分けます。委任は OU の DACL などに記録され、実行時にドメインコントローラー（DC）が主体のトークン、対象、要求権利を評価します。[[2]](#ch41-ref-2)

管理委任は、「管理者」という肩書きより細かい 6つの要素で設計します。**主体、対象集合、操作、期間、監査、再委任の可否**です。「ヘルプデスクを委任した」というだけでは、どの OU、どのクラス、どの属性、どの特権アカウント、どの時間まで管理できるか分かりません。委任は ACE に記録されたグループの SID で評価されるため、そのグループにメンバーを加えられる者は、委任された操作を行う者を選べます（自分自身を加えることもできます）。入れ子のグループ経由でも同じことが起きます（[2.3.2節](#ch41-task-rights-e2e400e)、[画面41-9a](#ch41-screen-verify-35-01-a)）。そのため、委任先グループのメンバーを管理する者も、委任権限の保持者と同じ扱いで設計の対象に含めます。

**管理権限委任と Kerberos 委任は、名前が似ていますが別の仕組みです（[図41-1](#figure-41-administrative-delegation-03)）。** アプリケーションのアカウントに OU への書き込み権を委任しても、そのアプリケーションが利用者の資格情報で後続サービスへ認証できるようにはなりません（二段目の認証、いわゆるダブルホップの問題は残ります）。逆に Kerberos の委任を構成しても、AD のオブジェクトを管理する権限は増えません。制御の委任ウィザード（Delegation of Control Wizard）が書くのは OU の ACE であり、サービスへ利用者のチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）を渡す設定は Kerberos 側で別に行います（Kerberos の委任は[第31章 2.12節](31-kerberos.md#ch31-delegation-basics)）。管理用アカウントの資格情報は、委任とは別に、PAW などの管理経路で保護します（[3.1節](#ch41-privileged-management)）。また、各コンピューターのローカルポリシーからトークンへ入る特権と、OU などの ACE に記録される AD の管理委任は別の仕組みです（[第39章 2.1節](39-permissions.md#ch39-authentication-authorization)）。

<a id="ch41-observe-current-token-privileges" name="ch41-observe-current-token-privileges"></a>

#### 2.1.1 現行ログオン セッションのトークン特権の表示

各コンピューターのローカルセキュリティポリシーからトークンへ付与された特権の一覧は、クライアント端末で `whoami /priv` を実行すると表示されます。AD の管理委任（OU などの ACL）とは別に管理される要素です。

```powershell
whoami /priv | Select-Object -First 18
```

<a id="ch41-screen-verify-35-08" name="ch41-screen-verify-35-08"></a>

![画面41-1 whoami /priv による現行トークン特権一覧](../images/captures/VERIFY-41-08.png)

**画面41-1**　whoami /priv による現行トークン特権一覧

[画面41-1](#ch41-screen-verify-35-08)では、`SeSecurityPrivilege`、`SeTakeOwnershipPrivilege`、`SeBackupPrivilege`、`SeRestorePrivilege` などのローカル OS 特権が `Disabled` 状態で一覧に表示されています。これらの特権は接続先コンピューターのローカルポリシーに基づくものであり、AD の OU に委任 ACE を追加しても端末上のトークン特権が増えるわけではなく、逆に端末上で昇格しても AD オブジェクトの委任範囲が広がるわけではないという境界を示しています。

DC のユーザー権利は、この境界の例外になります。DC で与えた特権には、AD のオブジェクトに及ぶものがあります。たとえば「Take ownership of files or other objects」（`SeTakeOwnershipPrivilege`）を持つ者は、AD のオブジェクトを含む任意のオブジェクトの所有者に、そのオブジェクトのアクセス許可にかかわらずなれます。所有者はアクセス許可を常に変更できるので、OU の ACE による委任を越えて操作できます。この権利の既定の割り当ては、DC でもメンバーサーバーでも Administrators です[[38]](#ch41-ref-38)。また、ドメインの DC はすべて Default Domain Controllers Policy の GPO を共有するので、たとえば「Allow log on locally」をあるアカウントに与えると、ドメインのすべての DC でログオンを許したことになります[[37]](#ch41-ref-37)。DC のユーザー権利は OU の委任より強い管理の手段として扱い、業務ロールのグループには与えません（ユーザー権利の設定は[第47章 2.5節](47-security-settings.md#ch47-user-rights)）。

Windows Server 2025 の DC で `secedit /export /areas USER_RIGHTS /cfg <ファイル>` で書き出したユーザー権利のうち、DC と AD の管理にかかわる主なものの割り当ては次のとおりです。

| ユーザー権利（定数） | 割り当て |
| --- | --- |
| Take ownership of files or other objects（`SeTakeOwnershipPrivilege`） | Administrators |
| Manage auditing and security log（`SeSecurityPrivilege`） | Administrators |
| Enable computer and user accounts to be trusted for delegation（`SeEnableDelegationPrivilege`） | Administrators |
| Back up files and directories（`SeBackupPrivilege`） | Administrators、Backup Operators、Server Operators |
| Restore files and directories（`SeRestorePrivilege`） | Administrators、Backup Operators、Server Operators |
| Allow log on locally（`SeInteractiveLogonRight`） | Account Operators、Administrators、Backup Operators、Enterprise Domain Controllers、Print Operators、Server Operators |

Account Operators、Backup Operators、Print Operators、Server Operators は、OU の委任とは別に、この割り当てによって DC でのログオン権や特権を持ちます。

さらに詳しく：[3.1 PAW、JIT、JEA との関係](#ch41-privileged-management)、[3.2 Windows Server 2025 での状態と歴史的背景](#ch41-version-history)

実機で確かめる：[4.2 委任先のグループに至る所属を確認する](#ch41-observe-task-rights)

<a id="ch41-delegation-components" name="ch41-delegation-components"></a>

### 2.2 委任に関わる構成要素

委任には業務ロールグループ、OU などの対象コンテナー、スキーマ[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）で定義されたクラス・属性や拡張権利、ACE の継承フラグ、主体トークン、DC での認可が関係します。管理ツールはその構成を作る手段です。ウィザードで委任した権限は、委任が完了すると ACE としてディレクトリに残り、通常の[ディレクトリ複製](../GLOSSARY.md#term-ad-replication)で他 DC へ伝わります。これらの構成要素が実行時の認可で結び付く流れを[図41-2](#figure-41-administrative-delegation-01)に示します。

<a id="figure-41-administrative-delegation-01" name="figure-41-administrative-delegation-01"></a>

![図41-2 ロールグループ、OU、ACE、実行時評価](../images/41-administrative-delegation-01.png)

**図41-2**　ロールグループ、OU、ACE、実行時評価

[図41-2](#figure-41-administrative-delegation-01)では、管理者の側でロールグループの所属がトークンの SID として現れ、対象の側で OU に設定した ACE から子オブジェクトの DACL へ限定された権利が継承される流れを示しています。実行時には、DC がトークンの SID、対象の DACL、要求マスク、およびグローバル一意識別子（GUID）を突き合わせて許可か拒否かを判定します。ロールグループを DACL に追加しても、そのグループが得るのは ACE に書かれた権利だけであり、OU の所有者や DC のローカル管理者になるわけではありません。

委任が適用されるまでに関わる要素と、起きやすい制約の例は次のとおりです。

|要素|役割|制約の例|
|---|---|---|
|ロールグループ|業務上の権限保持者をまとめる|グループメンバーシップ変更権も保護|
|対象の OU・コンテナー|委任の対象集合を定義|OU 移動で集合が変わる|
|アクセスマスク|Create、Read、Write、Control Access など|Full Control へまとめない|
|ObjectType GUID|クラス、属性、property set、拡張権利を特定|マスクに応じて GUID の意味が異なる（拡張権利、property set、validated write の関係は表の後ろ）|
|InheritedObjectType GUID|委任を受ける子クラスを特定|継承は InheritedObjectType の GUID に一致するクラスにだけ起きる[[13]](#ch41-ref-13)。computer は user の下位クラスだが[[14]](#ch41-ref-14)、user に限定した ACE は継承しない（[画面41-16c](#ch41-screen-verify-35-05-c)）|
|継承フラグ|自分/子/子孫/継承専用/深度を制御|OU の ACL に表示されても、OU 自身には適用されず子にだけ継承される ACE（inherit-only）がある[[16]](#ch41-ref-16)。[画面41-10c](#ch41-screen-verify-35-02-c)で `InheritanceType` が `Descendents` のものがその例|
|継承の保護（DACL の保護）|親からの ACL 変更を遮断|保護されたアカウントでは普通の OU 委任が届かない|
|DC とトークン|要求主体と権利を評価|グループ所属の変更は、新しくトークンを作るまで反映されない。変更直後は、複製が届いていない DC で結果が違うことがある（トークンは[第37章 2.4節](37-access-tokens.md#ch37-logon-token)）|

ObjectType GUID に指定する拡張権利、property set、validated write は、どれも構成 NC の Extended-Rights コンテナーの `controlAccessRight` オブジェクトで表されます。property set と validated write は拡張権利には含めず、validated write は新しく定義できません[[40]](#ch41-ref-40)。

AD DS の管理作業は、ディレクトリに保存したデータを管理するデータ管理と、ディレクトリ サービスそのものを管理するサービス管理に分かれます[[31]](#ch41-ref-31)[[34]](#ch41-ref-34)。サービス管理には、ドメイン単位で受け持てるものと、フォレストの所有者に残るものがあります[[32]](#ch41-ref-32)。

| 区分 | 主な作業 | 対象のデータがある場所 |
| --- | --- | --- |
| データ管理 | ユーザー、グループ、コンピューターのアカウントの管理、ドメインに参加したメンバーサーバーとワークステーションの管理[[31]](#ch41-ref-31) | ドメイン NC の OU とコンテナー |
| サービス管理（ドメイン単位） | DC の作成と削除、監視、DC で動くサービスの管理、ディレクトリのバックアップと復元、ドメインのパスワード・Kerberos・ロックアウトのポリシーとドメイン全体の GPO、OU の作成と委任、フォレスト外のドメインとの信頼[[32]](#ch41-ref-32) | DC 自身と、ドメイン NC |
| サービス管理（フォレスト単位） | スキーマの管理、複製トポロジ（サイト、サブネット、[サイト リンク](../GLOSSARY.md#term-site-link)）の管理などのフォレスト全体の構成[[32]](#ch41-ref-32)[[34]](#ch41-ref-34) | スキーマ NC と構成 NC。どちらもフォレストのすべての DC が同じ複製を持つ[[33]](#ch41-ref-33) |

データ管理者のアカウントは既定では用意されていません。ドメインの所有者がアカウントを作り、受け持つオブジェクトの集合に合わせて権限を委任します[[31]](#ch41-ref-31)。OU の委任は、ユーザーやコンピューターなどのオブジェクトの管理を、OU ごとにデータ管理者へ任せる手段です。既定の OU とコンテナーはサービス管理者の管理のままにし、委任には別の OU を作ります[[35]](#ch41-ref-35)。サービス管理者は DC のシステム ファイルを変更して AD DS の動作を変えられるので、信頼できる者に限り、人数を必要最小限にします[[31]](#ch41-ref-31)。

Domain Admins は、サービスの管理、データの管理、ドメインに参加したコンピューターへのリモート ログオンの3つを一緒に与えるグループです[[34]](#ch41-ref-34)。データ管理の作業のために Domain Admins へ加えると、サービス管理とリモート ログオンの能力まで与えることになります。

OU は管理スコープとして有用ですが、互いに信頼できない管理者どうしを隔てるセキュリティ境界にはなりません。フォレストの管理者や DC を制御できる者は、どの OU の ACL も書き換えられ、DC のデータベースも読めるので、OU の ACL だけでは隔離できません。部署間の通常管理を分ける目的と、相互に信頼できない管理機関を分ける目的は異なり、後者では組織ごとにフォレストを分ける必要があります。OU の管理スコープとフォレストのセキュリティ境界の違いを[図41-3](#figure-41-administrative-delegation-04)に示します。

<a id="figure-41-administrative-delegation-04" name="figure-41-administrative-delegation-04"></a>

![図41-3 OU の管理スコープとフォレストのセキュリティ境界](../images/41-administrative-delegation-04.png)

**図41-3**　OU の管理スコープとフォレストのセキュリティ境界

[図41-3](#figure-41-administrative-delegation-04)が示すように、フォレスト A 内の各 OU に設定した ACL は、部署ごとの通常管理を分けるスコープとしては機能します。しかし、フォレストの管理者はどの OU の ACL でも書き換えられるため、OU の区切りはセキュリティ境界にはなりません。互いに信頼できない管理機関を隔離する必要がある場合は、別のフォレストとして分ける必要があります。

<a id="ch41-observe-user-vs-inetorgperson-schema" name="ch41-observe-user-vs-inetorgperson-schema"></a>

#### 2.2.1 user クラスと inetOrgPerson クラスの継承関係と schemaIDGUID の表示

スキーマ NC 上で `user` と `inetOrgPerson` は別の `schemaIDGUID` を持ち、`InheritedObjectType` の一致判定は構造クラスの GUID で行われます。ドメインコントローラーで両クラスの `subClassOf` と `schemaIDGUID` を並べると、クラスの階層と GUID の違いが表示されます（ウィザードが作成する ACE の確認は[4.3.1節](#ch41-screen-verify-35-02-a-section)）。

```powershell
Import-Module ActiveDirectory
Get-ADObject -SearchBase (Get-ADRootDSE).schemaNamingContext `
    -LDAPFilter '(|(lDAPDisplayName=user)(lDAPDisplayName=inetOrgPerson))' `
    -Properties lDAPDisplayName, schemaIDGUID, subClassOf |
    Format-Table Name, lDAPDisplayName, subClassOf -AutoSize
```

<a id="ch41-screen-verify-35-11" name="ch41-screen-verify-35-11"></a>

![画面41-2 user および inetOrgPerson の lDAPDisplayName・subClassOf 比較](../images/captures/VERIFY-41-11.png)

**画面41-2**　user および inetOrgPerson の lDAPDisplayName・subClassOf 比較

[画面41-2](#ch41-screen-verify-35-11)では、`User`（`lDAPDisplayName : user`）の `subClassOf` が `organizationalPerson` であり、`inetOrgPerson` の `subClassOf` が `user`（すなわち `user` のサブクラス）であることが示されています。[4.3.1節](#ch41-screen-verify-35-02-a-section)で説明したとおり、`inetOrgPerson` はスキーマ上のクラス階層で `user` の下位クラスですが、それぞれ固有の `schemaIDGUID` を持ちます。AD DS の ACE 継承は、子の構造クラスの GUID と `InheritedObjectType` の一致で判定されます。そのため、`user` 限定の委任は `inetOrgPerson` には適用されません[[13]](#ch41-ref-13)[[16]](#ch41-ref-16)。

<a id="ch41-observe-ntsecuritydescriptor-repl-meta" name="ch41-observe-ntsecuritydescriptor-repl-meta"></a>

#### 2.2.2 CN=Users の nTSecurityDescriptor 複製メタデータの表示

AD 複製では個々の ACE ではなく `nTSecurityDescriptor` 属性全体が 1つの単位としてバージョン管理・複製されます。ドメインコントローラーで `repadmin /showobjmeta` を実行すると、`nTSecurityDescriptor` の発生元 DC・更新シーケンス番号（USN）・バージョンが表示されます（切り分けの手順は[4.7節](#ch41-delegation-diagnosis)）。

```powershell
repadmin /showobjmeta dc01.ad.example.com 'CN=Users,DC=ad,DC=example,DC=com' |
    Select-String -Pattern 'nTSecurityDescriptor|Attribute' | Select-Object -First 10
```

<a id="ch41-screen-verify-35-12" name="ch41-screen-verify-35-12"></a>

![画面41-3 CN=Users の nTSecurityDescriptor 更新バージョンと複製メタデータ](../images/captures/VERIFY-41-12.png)

**画面41-3**　CN=Users の nTSecurityDescriptor 更新バージョンと複製メタデータ

[画面41-3](#ch41-screen-verify-35-12)では、`nTSecurityDescriptor` 属性に対して `Originating DSA`（`Default-First-Site-Name\DC01`）、`Loc.USN`／`Org.USN`（`5672`）、更新日時、およびバージョン番号 `Ver`（`1`）が 1つの属性メタデータとして記録されています。AD 複製では個々の ACE ごとではなく `nTSecurityDescriptor` 属性単位でバージョン管理・複製が行われるため、委任変更の直後に DC 間で結果が異なる場合は、各 DC の `repadmin /showobjmeta` で `nTSecurityDescriptor` の `Ver` と `Originating Time` が収束しているかを確かめます。

さらに詳しく：[3.3 管理経路のプロトコルとポート](#ch41-delegation-diagnosis-e7c1387)、[3.4 設定値・既定値・上限の一覧](#ch41-settings-limits)

実機で確かめる：[4.6 委任が適用される範囲と撤回後の状態を確認する](#ch41-verification-revocation)

<a id="ch41-task-rights" name="ch41-task-rights"></a>

### 2.3 業務タスクを最小の権利へ分解する

日常の AD 管理タスクは、単一の Full Control ではなく、拡張権利・特定属性の書き込み・子オブジェクトの作成といった最小の権利の組み合わせへ分解して委任します。

<a id="ch41-task-rights-d77266e" name="ch41-task-rights-d77266e"></a>

#### 2.3.1 パスワードリセット

ヘルプデスクの「パスワードをリセットし、次回ログオンで変更させる」という要件は、2種類の権利の組み合わせになります。制御の委任ウィザードの「Reset user passwords and force password change at next logon」は、Reset Password の拡張権利と、`pwdLastSet` 属性の読み書きの2つを付けます（[画面41-10b](#ch41-screen-verify-35-02-b)）。Reset Password の拡張権利の CN は User-Force-Change-Password で、名前は「強制変更」に見えますが、表示名は Reset Password であり、パスワードのリセットを許す権利です。[[10]](#ch41-ref-10) 「次回ログオン時に変更させる」は `pwdLastSet` を0にすることで実現し（userAccountControl に UF_DONT_EXPIRE_PASSWD がない場合）、このために属性の書き込みが要ります。[[11]](#ch41-ref-11) 通常の Change Password（User-Change-Password）は別の拡張権利で、本人が既存のパスワードを使って変更する操作であり、管理者のリセットとは異なります。単なる Write Property all を与えても意味のある最小委任になりません。すべての属性の書き込みを許すと、userAccountControl や[サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）など、パスワードのリセットに要らない属性まで変えられるようになるためです。

パスワードをリセットできる者は、そのアカウントとして認証できるので、パスワードのリセットは低リスクの操作ではありません。委任の対象は、一般ユーザーのクラスと OU に限ります。管理者の特権アカウント、サービスアカウント、緊急用アカウント、認証機関の鍵を持つアカウントは、別のスコープに置きます。本人確認、ヘルプデスクの依頼との紐付け、監査、復旧時の通知も必要です。

Reset Password だけを許可した担当者が、アカウントのロック解除、無効化、削除、グループへの追加までできるかどうかは、別に試験する必要があります。[画面41-16a](#ch41-screen-verify-35-05-a)で、この委任ではアカウントの無効化に必要な `userAccountControl` の書き込みが許されないことを確かめられます。制御の委任ウィザードの定義済みタスク（「ユーザーの作成、削除および管理」など）は、名前から付く ACE が分かりません。委任の前後で ACL を比べ（[画面41-10b](#ch41-screen-verify-35-02-b)）、広い権利の束が付く場合は、業務上必要な範囲かを確認してください。

複数の属性を 1回の書き込みで変更すると、1つでも書き込めない属性があれば操作全体が失敗します。呼び出し元が書き込める属性は対象オブジェクトの `allowedAttributesEffective` 属性で、作成できる子のクラスは親の `allowedChildClassesEffective` 属性で確かめられます[[41]](#ch41-ref-41)[[42]](#ch41-ref-42)。ツールが同時に書き込む属性やディレクトリ側の追加検査（パスワードポリシーなど）で失敗することがあるため、実際に使うツールで試してください。

実機で確かめる：[4.3.2 委任先一般ユーザーによるパスワードリセット成功と未委任属性・対象外 OU 拒否を確認する](#ch41-observe-reset-pw-delegation)

<a id="ch41-task-rights-e2e400e" name="ch41-task-rights-e2e400e"></a>

#### 2.3.2 所属グループの管理

グループメンバーシップの委任は、多くの場合、対象グループのメンバー変更権です。グループに、ファイルの読み取り、[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（LAPS）の秘密の読み取り、サーバー管理、GPO 管理、特権アカウントでのサインインのいずれかの権限が付いていれば、そのメンバーを変更できる者は、その能力を得る者を選べます。「グループオブジェクトの管理だから OU のユーザー管理より安全」とは限りません。

グループに対する操作は、ACL 上は別々の権利です。作成と削除は親 OU の Create Child／Delete Child と子自身の DELETE、種類やスコープの変更は属性の書き込み、メンバーの変更は `member` 属性の書き込み、DACL の変更は Write DAC、所有者の変更は Write Owner にあたります（[第39章 2.6.1節](39-permissions.md#ch39-ad-permissions-2183290)の表を参照）。そのため「グループの管理を任せる」と言うときは、どの操作を任せるのかを決める必要があります。所有者にグループの DACL 変更まで任せるのか、所属の承認だけを任せるのかを明確にします。入れ子のグループの経路も評価します。直接メンバーの一覧が一般利用者だけでも、子グループが特権ロールへ到達する場合や、別の管理者が子グループを変更できる場合には、委任を受ける者の範囲が一覧より広がります。入れ子のグループを経由して委任が届く経路を[図41-4](#figure-41-administrative-delegation-05)に示します。実機での確認例は[画面41-9a](#ch41-screen-verify-35-01-a)で示します。

<a id="figure-41-administrative-delegation-05" name="figure-41-administrative-delegation-05"></a>

![図41-4 入れ子のグループ経由で届く委任](../images/41-administrative-delegation-05.png)

**図41-4**　入れ子のグループ経由で届く委任

[図41-4](#figure-41-administrative-delegation-05)のように、`alice` が `HD-Contractors` を経て `HelpDesk` に間接所属している場合、新しい認証コンテキストではその入れ子の所属を通じて OU の委任 ACE が適用されます。ここで `HD-Contractors` のメンバーを変更できる主体は、実質的に `HelpDesk` の委任先を左右できることになります。所属を外しても既存のトークンから直ちに SID が消えるわけではなく、撤回が反映されるのは新しい認証コンテキストからです。[画面41-9a](#ch41-screen-verify-35-01-a)で確認する `tokenGroups` も、既存のプロセストークンではなく DC が現在の所属から計算した一覧です。

実機で確かめる：[4.2.1 入れ子グループの直接メンバー・再帰展開と tokenGroups の差分を確認する](#ch41-screen-verify-35-01-a-section)

<a id="ch41-task-rights-feb7f64" name="ch41-task-rights-feb7f64"></a>

#### 2.3.3 ユーザー作成と削除

ユーザーの作成権は親コンテナーの Create Child と対象クラスで決まり、作成後の属性更新、グループ追加、パスワードのリセット、所有者や DACL の変更権は、ACE としては自動で付かないため、必要な操作ごとに別の ACE で付与します。作成直後に作成者へ属性の書き込み権が付くとは限らず、必要な権利は作成時に明示の DACL で与えます[[42]](#ch41-ref-42)。一方、作成したオブジェクトの所有者には、DACL を読み書きできる暗黙の権利があるので、作成だけを任せたつもりでも、作成者が所有者として残る構成では、作成者が対象の ACL を自分で広げ、意図したロール制限を迂回できる可能性があります。この経路（所有者、DACL の変更、属性の権限）により、OU にオブジェクトの作成を許すことは、作成者が自分で作ったオブジェクトのどの属性も操作できる能力を暗黙に与えることになる、と[[35]](#ch41-ref-35)は説明しています。作成したものがコンテナーなら、作成者はその中に置かれるオブジェクトも作成し変更できます[[35]](#ch41-ref-35)。所有者の既定は、作成者が Default Administrators Group（DAG）のメンバーならその DAG、そうでなければ作成者の TokenOwner、それもなければ作成者のユーザー SID です（[第38章 2.6.1節](38-security-descriptors-acls.md#ch38-initial-acl-83d2d48)）。暗黙の権利は、Owner Rights の ACE で制限できます[[4]](#ch41-ref-4)。dSHeuristics の `BlockOwnerImplicitRights` も所有者の暗黙の権利を使わせない仕組みですが、効く範囲は限られます。dSHeuristics が強制（Enforcement）で、要求者が Domain Admins にも Enterprise Admins にも属さず、対象が `computer` またはその派生クラスのオブジェクトであるときだけです（[第38章 2.3.3節](38-security-descriptors-acls.md#ch38-dacl-sacl-6ec0c89)）[[43]](#ch41-ref-43)。user や group を作成する者には働きません。CVE-2021-42291 の更新プログラムを適用しただけでは、動作は Audit のままで、強制にするには dSHeuristics の 28、29 文字目を設定します[[43]](#ch41-ref-43)。委任時は、作成されたオブジェクトの初期記述子を実際に確認してください。OU や container の作成を委任すると、作成者がその配下を支配できるので、作成を許すクラスは user、computer、group などの必要なクラスに限ります。

Windows Server 2025 の DC で、OU に user クラスの Create Child だけを委任した一般ユーザーにユーザーを作らせると、作成直後の状態は次のようになります。dSHeuristics は未設定で、`BlockOwnerImplicitRights` は動作していない状態です。

| 項目 | 結果 |
| --- | --- |
| 作成したオブジェクトの所有者 | 作成者 |
| DACL の中の、作成者を指す ACE | なし（明示の ACE も継承した ACE もない） |
| 作成者による属性の書き込み（`description`） | 拒否（`Insufficient access rights to perform the operation`） |
| 作成者による DACL の変更（自分に WriteProperty を足す） | 成功。そのあとは `description` を書けた |
| 作成者による削除 | 拒否（`Access is denied`） |

作成者は、ACE としては何も持たないまま、所有者として DACL を書き換え、属性を変えられます。[[35]](#ch41-ref-35)の述べる暗黙の能力は、この所有者を経る経路で現れます。

オブジェクトは、オブジェクト自身の DELETE と、親コンテナーでのそのクラスの Delete Child の、どちらか一方があれば削除できます。DC は削除を拒否する前に、オブジェクトと親の両方のセキュリティ記述子を調べます。そのため、オブジェクトに DELETE を拒否する ACE を置いても、親で Delete Child を持つ利用者には効きません。逆に、親で Delete Child を拒否しても、オブジェクトの DELETE を許可すれば削除できます[[36]](#ch41-ref-36)。削除を拒否で防ぐなら、オブジェクトの DELETE と親の Delete Child の両方を拒否します。子ツリー削除（Delete Subtree）を持つ者は、子オブジェクトの保護にかかわらず、オブジェクトとその配下をまとめて削除できます[[36]](#ch41-ref-36)。委任担当に「一般ユーザーを削除」させることと、「OU 全体を削除」させることは、必要な権利が違います。配下をまとめて削除できるのは Delete Subtree を持つ者です。持たない場合は、配下の各オブジェクトを、それぞれの DELETE か親での Delete Child で 1件ずつ削除する必要があります[[36]](#ch41-ref-36)。親 OU 側に広い Full Control を与えると、委任スコープを構成するコンテナー自体を変更できます。誤削除時の [Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin) の復元権、承認、ログも設計します。

オブジェクトの移動（`Move-ADObject`）には、元の場所から外す権利と、先の場所に置く権利の両方が要ります。Windows Server 2025 の DC で、ユーザーを OU から別の OU へ移す操作の結果は、委任した権利の組み合わせにより次のようになります。

| 委任した権利 | 結果 |
| --- | --- |
| なし | 拒否 |
| 元の OU の Delete Child（user）、先の OU の Create Child（user） | 拒否 |
| 上の 2つと、対象の `cn` と `name` の書き込み | 移動できた |
| 上の 2つと、対象の `cn` の書き込みだけ（または `name` だけ） | 拒否 |
| 先の OU の Create Child と、対象の `cn`・`name` の書き込み（元の OU の Delete Child なし） | 拒否 |
| 元の OU の Delete Child と、対象の `cn`・`name` の書き込み（先の OU の Create Child なし） | 拒否 |
| 対象自身の DELETE、先の OU の Create Child、対象の `cn`・`name` の書き込み | 移動できた |

移動には、元の親の Delete Child か対象自身の DELETE、先の親の Create Child、対象の `cn` と `name` の書き込みの 3つがすべて要ります。拒否は `Access is denied` で返ります。移動を委任するときは、移動元と移動先の両方の OU と、対象の名前の属性に ACE を置きます。

<a id="ch41-task-rights-0441f77" name="ch41-task-rights-0441f77"></a>

#### 2.3.4 コンピューターの参加と再参加

コンピューターのドメイン参加は複数の権利の組み合わせであり、新規作成と既存アカウント再利用とで必要な条件が分かれます。新しいアカウントを作って参加する場合は、「Add workstations to domain」ユーザー権利（SeMachineAccountPrivilege：作成台数は `ms-DS-MachineAccountQuota` で制限）か、対象 OU でのコンピューターオブジェクト作成権が必要です。前者は Microsoft が非推奨としているため[[24]](#ch41-ref-24)、委任では後者を使います。

既存のアカウントを再利用するには、KB5020276 以降の Windows の更新により、次のどれかを満たす必要があります[[7]](#ch41-ref-7)[[25]](#ch41-ref-25)。

1. 操作する者が、そのアカウントを作成した。
2. Domain Admins（2023年3月14日以降の更新では Enterprise Admins、組み込みの Administrators も含む）のメンバーが作成した。
3. アカウントの所有者が「Domain controller: Allow computer account re-use during domain join」の設定に載っている。

委任でコンピューターオブジェクトの作成権を与える場合も、この条件は別に評価されます。許可リストの設定と DC 側検証への移行、旧回避策の撤去の日付は[第1章 3.4節](01-domains-forests.md#ch01-logon-and-join-d761cb9)と[3.4節](#ch41-settings-limits)の表に示します[[7]](#ch41-ref-7)。あわせて、既存のアカウントを再利用する場合、参加を実行する主体には、そのコンピューターオブジェクトに対する Reset Password と Write account restrictions が要ります[[24]](#ch41-ref-24)。さらに、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）上のホスト名（DNS ホスト名）と SPN の Validated write も必要です[[24]](#ch41-ref-24)。このように、コンピューターオブジェクトの作成、既存オブジェクトの権利、パスワードのリセット、必要な validated write は、それぞれ別の権利として与えます。アカウント再利用の制限と、作成者や所有者の条件は、権利とは別に満たす必要があります。現行のドメイン参加の強化（hardening）による失敗に対しては、展開担当を Domain Admins へ恒久昇格する代わりに[[7]](#ch41-ref-7)、作成者や所有者をそろえるか、上の 3. の許可リストの設定を使います。

`ms-DS-MachineAccountQuota` は、ドメインのルートオブジェクトにある属性です。既定値は 10 で、ユーザー権利（`Add workstations to domain`）でコンピューターアカウントを作るとき、1ユーザーが作成できる台数の上限です[[24]](#ch41-ref-24)[[27]](#ch41-ref-27)。このクォータは、ドメイン内のコンピューター全体の上限ではありません。OU 上でコンピューターオブジェクトの作成を直接委任された主体は、このクォータの対象外です。制限を調べるときは、ドメインのクォータ、DC のユーザー権利、作成先 OU の実効権限を別々に確認します。クォータを 0 に設定すると `Add workstations to domain` 経由の作成だけが止まり、OU 委任による作成権や既存アカウントの再利用権限はそのまま残ります。ドメイン参加時に既存アカウントを再利用するかどうかで分岐する判断を[図41-5](#figure-41-administrative-delegation-06)に示します。

<a id="figure-41-administrative-delegation-06" name="figure-41-administrative-delegation-06"></a>

![図41-5 コンピューター参加の判断](../images/41-administrative-delegation-06.png)

**図41-5**　コンピューター参加の判断

[図41-5](#figure-41-administrative-delegation-06)のとおり、コンピューターのドメイン参加では既存のアカウントを再利用するかどうかで必要な条件が分かれます。新しくアカウントを作成する場合は、参加を実行する主体に Add workstations to domain のユーザー権利（`SeMachineAccountPrivilege`）か、OU でコンピューターオブジェクトを作成する権限があれば足ります[[24]](#ch41-ref-24)。一方、既存のアカウントを再利用する場合は、対象アカウントに対する再参加の条件（3つのうちいずれか）を満たさないと参加が失敗します。再利用の経路では、これに加えて、参加を実行する主体に、そのコンピューターオブジェクトへの Reset Password、Write account restrictions、DNS ホスト名と SPN の Validated write などの権限が要ります[[24]](#ch41-ref-24)。

参加を行う端末展開サービスには、自動化用の専用の主体とスコープを割り当て、その資格情報を一般の端末へ配布しないでください。LAPS が管理するローカルアカウントのパスワードが展開の途中で変わると、そのパスワードを使う手順が失敗することがあります。この失敗を避けるため、事前作成、展開用の OU、展開完了後の移動、LAPS ポリシーを適用するタイミングは、GPO と委任の両方から決めます（LAPS の構成と読み取り権限の委任は[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)・[2.2節](61-windows-laps.md#ch61-laps-storage-rights)）。

さらに詳しく：[3.2 Windows Server 2025 での状態と歴史的背景](#ch41-version-history)、[3.4 設定値・既定値・上限の一覧](#ch41-settings-limits)

<a id="ch41-observe-group-managedby-attr" name="ch41-observe-group-managedby-attr"></a>

#### 2.3.5 AD グループの managedBy 属性の表示

グループの管理者を記録する `managedBy` 属性と、実際に `member` 属性を書き換える DACL の ACE は別個に管理されます。ドメインコントローラーで `Get-ADGroup -Properties managedBy` を実行すると、各グループの `managedBy` の有無が表示されます（グループ設計は[2.7節](#ch41-role-groups)）。

```powershell
Import-Module ActiveDirectory
Get-ADGroup 'Domain Admins' -Properties managedBy |
    Format-List Name, DistinguishedName, managedBy
```

<a id="ch41-screen-verify-35-13" name="ch41-screen-verify-35-13"></a>

![画面41-4 Get-ADGroup -Properties managedBy の出力](../images/captures/VERIFY-41-13.png)

**画面41-4**　Get-ADGroup -Properties managedBy の出力

[画面41-4](#ch41-screen-verify-35-13)では、`Domain Admins` の `managedBy` 属性が空欄（未設定）となっています。`managedBy` 属性自体は責任者オブジェクトの識別名（[DN](../GLOSSARY.md#term-dn)）を記録するだけの属性であり、PowerShell などで `managedBy` に DN を書き込んだだけでは `member` 属性の書き込み権限は付きません。`dsa.msc` の `Managed By`（管理者）タブで `Manager can update membership list`（管理者はメンバーシップリストを更新できる）にチェックを入れたときに初めて、対象グループの DACL に `member` 属性への `WriteProperty` ACE が別に追加されます。棚卸しでは `managedBy` の表示だけでなく、実際の DACL 上に `member` 書き込み ACE があるかを確かめてください。

| 設定の状態 | グループの DACL への変化 | 指定した責任者によるメンバー追加・削除 |
| --- | --- | --- |
| **`managedBy` 属性に DN を設定しただけ（チェックオフ）** | DACL には ACE が追加されない | **拒否**（権限なし） |
| **`Manager can update membership list`（管理者はメンバーシップリストを更新できる）をオン** | 対象グループの DACL に `member` への `WriteProperty` ACE が追加される | **成功**（対象グループのメンバーを変更できる） |

<a id="ch41-observe-users-createchild-aces" name="ch41-observe-users-createchild-aces"></a>

#### 2.3.6 CN=Users コンテナーの CreateChild 権限の表示

既定の `CN=Users` コンテナーでどの主体が子オブジェクトの作成権限（`CreateChild`）を持つかは、ドメインコントローラーで `Get-Acl` の出力を絞り込むと表示されます。

```powershell
Import-Module ActiveDirectory
(Get-Acl 'AD:\CN=Users,DC=ad,DC=example,DC=com').Access |
    Where-Object { $_.ActiveDirectoryRights -match 'CreateChild' } |
    Select-Object -First 8 IdentityReference, ActiveDirectoryRights |
    Format-Table -AutoSize
```

<a id="ch41-screen-verify-35-10" name="ch41-screen-verify-35-10"></a>

![画面41-5 CN=Users の ACL における CreateChild 権限一覧](../images/captures/VERIFY-41-10.png)

**画面41-5**　CN=Users の ACL における CreateChild 権限一覧

[画面41-5](#ch41-screen-verify-35-10)では、`CN=Users` コンテナーでも `Domain Admins` と `BUILTIN\Administrators` に加え、`BUILTIN\Account Operators`（複数クラスに対する `CreateChild, DeleteChild`）と `BUILTIN\Print Operators` が `CreateChild` を持っています。`CN=Users` には `Domain Admins` などの特権グループ自身も配置されているため、一般ユーザーの作成委任は `CN=Users` ではなく業務・拠点ごとの専用 OU で行います。

<a id="ch41-observe-computers-createchild-acl" name="ch41-observe-computers-createchild-acl"></a>

#### 2.3.7 CN=Computers コンテナーの CreateChild 権限の表示

既定の `CN=Computers` コンテナーでどの主体にコンピューター作成権限（`CreateChild`）が付与されているかは、ドメインコントローラーで `Get-Acl` を実行すると表示されます。

```powershell
Get-ADObject 'CN=Computers,DC=ad,DC=example,DC=com' | Format-List Name, DistinguishedName
(Get-Acl 'AD:\CN=Computers,DC=ad,DC=example,DC=com').Access |
    Where-Object { $_.ActiveDirectoryRights -match 'CreateChild' } |
    Select-Object -First 6 IdentityReference, ActiveDirectoryRights, ObjectType |
    Format-Table -AutoSize

# 確認コマンドの例：ドメイン ルートの ms-DS-MachineAccountQuota を照会する
$server = 'dc01.ad.example.com'
$domainDn = (Get-ADDomain -Server $server -ErrorAction Stop).DistinguishedName
Get-ADObject -Identity $domainDn -Server $server -Properties ms-DS-MachineAccountQuota -ErrorAction Stop |
    Select-Object DistinguishedName, ms-DS-MachineAccountQuota
```

<a id="ch41-screen-verify-35-09" name="ch41-screen-verify-35-09"></a>

![画面41-6 CN=Computers の ACL における CreateChild 権限付与一覧](../images/captures/VERIFY-41-09.png)

**画面41-6**　CN=Computers の ACL における CreateChild 権限付与一覧

[画面41-6](#ch41-screen-verify-35-09)では、`CN=Computers`（OU ではなく `container` クラス）の ACL において、`Domain Admins` の包括的な権利のほか、`BUILTIN\Account Operators` にクラス別の `CreateChild, DeleteChild` が 4行、`BUILTIN\Print Operators` に 1行付与されていることが分かります。実運用の端末展開では既定の `CN=Computers` や `Account Operators` をそのまま使わず、展開専用の OU を作って、専用のロールグループへ `computer` クラスの `CreateChild` だけを委任してください。GPO は OU には直接リンクできますが、`CN=Computers` や `CN=Users` のような `container` クラスのコンテナーには直接リンクできません[[39]](#ch41-ref-39)。これらのコンテナーの中のオブジェクトには、ドメインにリンクした GPO が適用されます（[第42章](42-core-group-policy.md)）。参加の画面や `NET COMPUTER` など、作成先を指定しない従来の API で作られるコンピューターの置き場所を OU に変えるには、`redircmp` を使います（[第22章 2.4節](22-ad-design-decisions.md#ch22-ou-design)）[[39]](#ch41-ref-39)。

<a id="ch41-delegation-wizard" name="ch41-delegation-wizard"></a>

### 2.4 制御の委任ウィザードが行うこと

制御の委任ウィザードは、一般タスクまたはカスタムタスクを選び、ユーザーやグループ、対象クラス、操作、スコープを指定して ACE を作る管理手段です。主な一般タスクには、ユーザーの作成・削除・管理、パスワードのリセット、ユーザー情報の読み取り、グループメンバーシップ、コンピューターの参加、GPO リンクの管理、[ポリシーの結果セット](../GLOSSARY.md#term-rsop)（RSoP）などがあります[[2]](#ch41-ref-2)。タスクの名前からは、最終的にどの実効権限になるかまでは分かりません。名前は、生成される権利を確かめるための出発点として使います。

通常の流れは次のとおりです。

1. 対象 OU を選び、Delegate control を開始します。
2. 業務ロールグループを選びます。
3. タスクまたはカスタムタスクを選び、対象クラスと権利を確認します。
4. 完了後に ACL を読み、期待した ACE だけが付いたことを確かめます。
5. 委任先のアカウントで実際の操作を試します。

委任は親コンテナーの下のすべてのオブジェクトを対象にできます。[[2]](#ch41-ref-2) ウィザードの実行には、必要なリモートサーバー管理ツール（RSAT）と、実際に DACL を変更する権限を持つ主体が要ります。実行者に Domain Admins が必須とは限らず、必要な操作を再委任できる権利が委任済みである場合もあります。[[2]](#ch41-ref-2) パスワードのリセットを例に、ウィザードで選んだ 1つのタスクが OU にどのような ACE として残るかを[図41-6](#figure-41-administrative-delegation-07)に示します。

<a id="figure-41-administrative-delegation-07" name="figure-41-administrative-delegation-07"></a>

![図41-6 1つのタスクが OU に残る2つの ACE](../images/41-administrative-delegation-07.png)

**図41-6**　1つのタスクが OU に残る2つの ACE

[図41-6](#figure-41-administrative-delegation-07)から分かるとおり、ウィザードで「パスワードのリセット」という 1つのタスクを選ぶと、OU には 2つの ACE が記録されます。1つ目は Reset Password の拡張権利、2つ目は「次回ログオン時に変更」を付けるために必要な `pwdLastSet` の読み書きです。どちらも ObjectType で対象の権利を、InheritedObjectType で user クラスを指定しており、継承範囲が `Descendents` になっているため OU 自身には適用されず、配下のユーザーにだけ継承されます。実際の GUID の表示は[画面41-10c](#ch41-screen-verify-35-02-c)で確認します。

さらに詳しく：[3.2 Windows Server 2025 での状態と歴史的背景](#ch41-version-history)

実機で確かめる：[4.3.1 委任ウィザード実行前後の dsacls 差分と追加 ACE の GUID を確認する](#ch41-screen-verify-35-02-a-section)

<a id="ch41-gpo-delegation" name="ch41-gpo-delegation"></a>

### 2.5 GPO の権限と OU の委任の関係

GPO の編集、リンク管理、適用、作成は別の権利で、記録される場所が違います。

- **リンク**：OU（やドメイン、サイト）の `gPLink` と `gPOptions` への書き込みです[[17]](#ch41-ref-17)[[18]](#ch41-ref-18)。リンクの権限を持つ者は、その場所で GPO のリンク、リンク順序の変更、継承のブロックができ[[19]](#ch41-ref-19)、継承のブロックは `gPOptions` に保存されます[[20]](#ch41-ref-20)。そのため、ウィザードの「Manage [Group Policy](../GLOSSARY.md#term-group-policy) links」は、この2つの属性の書き込みを付けます（[画面41-12c](#ch41-screen-verify-35-03-c)）。OU のこれらの属性を変更できる者は、対象コンピューターへ適用するポリシーの経路を変えられます。
- **編集**：GPO 自身の ACL に記録されます。GPO は AD の[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC）と [SYSVOL](../GLOSSARY.md#term-sysvol) の[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT）の 2か所にあるので、編集の権限も両方に要り、OU の ACL では表現できません。[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）の［委任］タブで設定すると両方がそろえられます（SYSVOL 側と AD 側の許可がずれたときの GPMC の警告は[第43章 3.1.3節](43-gpmc.md#ch43-management-paths-d969b61)に示します）[[22]](#ch41-ref-22)。
- **適用**：GPO の Read と Apply Group Policy です[[21]](#ch41-ref-21)（詳しくは[第42章 2.3節](42-core-group-policy.md#ch42-security-wmi-filtering)）。
- **作成**：ドメインの `Group Policy Creator Owners` 所属や `CN=Policies` コンテナーでの作成権限で決まります（[第43章 2.4節](43-gpmc.md#ch43-management-rights)）。

GPO のリンク権限と編集権限がそれぞれどこに記録されるかを[図41-7](#figure-41-administrative-delegation-08)で比較します。

<a id="figure-41-administrative-delegation-08" name="figure-41-administrative-delegation-08"></a>

![図41-7 GPO のリンクの権限と編集の権限](../images/41-administrative-delegation-08.png)

**図41-7**　GPO のリンクの権限と編集の権限

[図41-7](#figure-41-administrative-delegation-08)のとおり、リンクの権限は OU の ACL に記録され、`LinkAdmins` は OU の `gPLink` と `gPOptions` への書き込みによって GPO のリンク、リンク順序の変更、継承のブロックを行えます。これに対して編集の権限はリンク先 GPO 自身の ACL に記録され、`GpoEditors` には AD の GPC と SYSVOL の GPT の双方での権限が必要です。2つの権限は記録先が異なるため、別々の主体へ委任でき、互いの画面には現れません。

一般ユーザー OU の管理者が特権コンピューター OU へ GPO をリンクできるなら、その管理者は、ログオン権、ローカルグループ、起動スクリプト、サービス、セキュリティ設定を変える強い GPO を別の OU にリンクして、その OU のコンピューターの設定を変えられます。逆に、編集の権限だけを持つ者でも、すでに DC や管理対象のサーバーにリンクされた GPO の中身を変えられます。そのため、GPO 管理者、SYSVOL 編集者、OU のリンク管理者、対象コンピューターの管理者を1つの一覧にまとめ、リンクと編集の両方の権利を持つ者がいないかを確かめてください。

RSoP（[第45章 3.1節](45-rsop.md#ch45-rsop-access)）の planning／logging の権利は変更権と同じではありませんが、結果に内部構成や利用者・コンピューター情報が含まれます。そのため、planning／logging の権利は、その結果に含まれる情報を見てよい担当者だけに委任してください。GPO のセキュリティフィルターや Windows Management Instrumentation（WMI）フィルターを変える権利も、対象集合を変える能力なので、GPO 内容の編集と別に管理します。

<a id="ch41-observe-gpo-owner-and-status" name="ch41-observe-gpo-owner-and-status"></a>

#### 2.5.1 Default Domain Policy の Owner・ID・GpoStatus の表示

GPO 本体（AD の GPC）の所有者、GUID、状態は、ドメインコントローラーで `Get-GPO` を実行すると表示されます。

```powershell
Import-Module GroupPolicy
$g = Get-GPO 'Default Domain Policy'
[pscustomobject]@{
    DisplayName = $g.DisplayName
    Id          = $g.Id
    Owner       = $g.Owner
    GpoStatus   = $g.GpoStatus
} | Format-List
```

<a id="ch41-screen-verify-35-14" name="ch41-screen-verify-35-14"></a>

![画面41-7 Default Domain Policy の DisplayName・Id・Owner・GpoStatus](../images/captures/VERIFY-41-14.png)

**画面41-7**　Default Domain Policy の DisplayName・Id・Owner・GpoStatus

[画面41-7](#ch41-screen-verify-35-14)では、`Default Domain Policy` の既知の GUID（`31b2f340-016d-11d2-945f-00c04fb984f9`）とともに、`Owner` が `Domain Admins`、`GpoStatus` が `AllSettingsEnabled` であることが出力されています。既定のドメイン全体 GPO は `Domain Admins` が所有しており、一般の GPO 編集ロールにはこの GPO の編集権限を与えず、ワークロード別の専用 GPO を作成して委任してください。`Get-GPO` は `GroupPolicy` モジュールのコマンドレットです（GPMC 導入済みの環境では自動読み込みされます）。

さらに詳しく：[第42章 2.3節](42-core-group-policy.md#ch42-security-wmi-filtering)、[第43章 2.4節](43-gpmc.md#ch43-management-rights)

実機で確かめる：[4.4 GPO のリンク権限と編集権限を確認する](#ch41-observe-gpo-delegation)

<a id="ch41-protected-inheritance" name="ch41-protected-inheritance"></a>

### 2.6 OU の継承と保護されたアカウント

通常 OU にユーザークラス限定の Reset Password ACE を置くと、該当する子オブジェクトへ継承されます。DACL の継承が保護されていればその配下には届きません。InheritedObjectType が対象のクラスと違えば、そのクラスのオブジェクトには継承されません。スコープが直下だけなら孫以下には届かず、ACE が inherit-only なら OU 自身には適用されません。OU を移動する操作は、継承する ACE の出どころを変えるため、アカウントの部署変更と権限変更をセットで承認します。

保護対象のアカウントとグループ（protected accounts/groups）では、プライマリドメインコントローラー（PDC）エミュレーターの DC で既定 60分ごとに Security Descriptor Propagator（SDProp）が動きます[[3]](#ch41-ref-3)。SDProp は AdminSDHolder オブジェクトの ACL と対象の ACL を比較し、違いがあれば AdminSDHolder に合わせて置き換えます[[3]](#ch41-ref-3)。このとき継承も無効になるため、一般の OU に置いた委任の ACE は保護対象には届きません（[第34章 3.3.1節](34-security-principals.md#ch34-protected-principals-8ebcddf)、[第38章 2.8節](38-security-descriptors-acls.md#ch38-adminsdholder)）。特権グループの直接・間接メンバーであるユーザーを一般 OU へ置いても、ヘルプデスクの通常委任は自動では届きません。

通常委任が届かないことを「障害」と見て、AdminSDHolder にヘルプデスクの ACE を追加してはいけません。AdminSDHolder の ACL は SDProp ですべての保護対象（Domain Admins やそのメンバーなど）にコピーされるので[[3]](#ch41-ref-3)、ヘルプデスクが特権アカウントのパスワードもリセットできるようになり、特権境界が広範囲に変わります。保護グループのメンバー管理用に、普段は無効化した専用管理アカウントを作り、`AdminSDHolder` で `member` 属性の読み書きだけを絞る手法もあります[[30]](#ch41-ref-30)。これは、一般業務の委任ロールとは別の仕組みです。通常の OU 委任と保護アカウントに対する制限の違いを[図41-8](#figure-41-administrative-delegation-02)に示します。

<a id="figure-41-administrative-delegation-02" name="figure-41-administrative-delegation-02"></a>

![図41-8 通常委任と保護アカウントの境界](../images/41-administrative-delegation-02.png)

**図41-8**　通常委任と保護アカウントの境界

[図41-8](#figure-41-administrative-delegation-02)では、`HelpDesk` に委任した OU の ACE が通常のユーザー `norm01` には継承される一方、保護されたユーザー `prot01` には届かない境界を表しています。保護対象では、SDProp が AdminSDHolder の ACL を基準に `prot01` の ACL を置き換え、継承を無効にするので、OU の ACE は届きません。一般の管理ロールはこの境界を越えるべきではなく、特権 ID のライフサイクルは別のロールと別の管理端末で扱います。

特権グループから外れた過去のユーザーには、`adminCount` や継承の保護が残る場合があります（[第34章 3.3.2節](34-security-principals.md#ch34-protected-principals-5d5afbc)）。`adminCount` だけでは、今も保護対象なのか、過去の印なのかを区別できません（第34章の[画面34-11](34-security-principals.md#ch34-screen-verify-29-06)）。そのため、通常の委任作業の中で `adminCount` を一括で 0 にしたり、全アカウントの継承を一括で有効にしたりすることは避けます。現在の保護対象、履歴、想定する標準 ACL、再発原因を確認してから個別に標準化します。

さらに詳しく：[3.4 設定値・既定値・上限の一覧](#ch41-settings-limits)、[第38章 2.8節](38-security-descriptors-acls.md#ch38-adminsdholder)

実機で確かめる：[4.5.1 SDProp 実行後の通常アカウントと保護アカウントの ACE・有効なアクセスを比較する](#ch41-screen-verify-35-04-a-section)

<a id="ch41-role-groups" name="ch41-role-groups"></a>

### 2.7 グループベースの委任を設計する

個人の SID を各 OU へ直接置くより、業務ロールグループを ACE へ置き、個人の所属を管理するほうが、変更点を少なくできます。ただし万能なグループスコープの定型はありません。グループのスコープによって、メンバーにできる主体と、ACL に使える範囲が違います（[第34章 2.5.3節](34-security-principals.md#ch34-group-scopes-b3fc740)）。そのため、グループがどのドメインにあり、どの主体をメンバーにでき、どの対象のトークンや ACL で利用されるかを確認してください。ファイル共有のために考えられた AGDLP（アカウントをグローバルグループへ、それをドメインローカルグループへ入れ、ドメインローカルグループにアクセス許可を与える）などの入れ子の型を、そのまま AD の委任に当てはめると、どのドメインの ACL でどのグループが使えるかの確認が抜けやすいです。

命名は例として Role-Helpdesk-UserReset-RegionA など、業務とスコープを判別できるものにします。description に Owner、承認者、期限、対象 OU、許可したタスクを残します。ロールグループの DACL、入れ子のメンバーシップ、管理者も同じ記録に入れます。委任先がグループメンバーシップを自己管理できる場合、その再委任を許した設計になっていることを明示します。

ロールごとに許可するタスクと許可しないタスクを対にした設計例を次に示します。右の列は、[4.6節](#ch41-verification-revocation)の手順7で拒否されることを確かめる項目になります。

|ロールの例|対象|許可するタスク|許可しないタスク|
|---|---|---|---|
|地域のヘルプデスク|地域の一般ユーザー OU|パスワードのリセット、必要な関連属性|特権ユーザー、グループ追加、DACL 変更|
|人事属性担当|一般ユーザーの限定属性|電話番号・所属情報など|認証・鍵・SPN・パスワード・Owner|
|端末展開担当|展開用のコンピューター OU|限定したコンピューターの作成と参加の手順|DC、高い権限を持つ既存のコンピューターアカウントの再利用|
|業務グループ管理担当|列挙した非特権グループ|メンバー変更|ロールグループの DACL、特権グループ|
|GPO 編集担当|列挙したワークロード GPO|内容の編集と承認の手順|DC OU へのリンク、無関係 GPO|

タスク名だけでは具体的な ACE は確定しません。実際に生成されるアクセスマスク、GUID、継承と、ディレクトリ側の追加の検査を記録します。各ロールの「許可しないタスク」を試験項目へ移すと、最小権限が正しく実装されたかを確認しやすいです。

OU の階層の深さは、ACL の継承経路の見通しや管理負担を保つため、**10段以内**に収めることが推奨されています（スキーマ上の技術的な段数上限はありません）[[28]](#ch41-ref-28)。OU の名前（`ou` 属性）は最大 **64文字**、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）の単純バインドで指定できる識別名（DN）の全長は最大 **255文字**です[[28]](#ch41-ref-28)[[29]](#ch41-ref-29)。アプリケーションが独自に DN 長や OU の深さの制約を持つ場合もあるため、委任スコープを細分化しようとして階層を深くしすぎないよう設計してください。

さらに詳しく：[3.1 PAW、JIT、JEA との関係](#ch41-privileged-management)、[3.4 設定値・既定値・上限の一覧](#ch41-settings-limits)

<a id="ch41-observe-account-operators-group" name="ch41-observe-account-operators-group"></a>

#### 2.7.1 組み込み委任グループ Account Operators の属性とスコープの表示

組み込み委任グループの `Account Operators` は `CN=Builtin` 配下のドメインローカルグループであり、ドメインコントローラーで `Get-ADGroup` を実行すると識別名・スコープ・メンバーが表示されます。

```powershell
Import-Module ActiveDirectory
Get-ADGroup 'Account Operators' -Properties Members, Description |
    Format-List Name, DistinguishedName, GroupScope
```

<a id="ch41-screen-verify-35-15" name="ch41-screen-verify-35-15"></a>

![画面41-8 Account Operators グループの DistinguishedName・GroupScope 確認](../images/captures/VERIFY-41-15.png)

**画面41-8**　Account Operators グループの DistinguishedName・GroupScope 確認

[画面41-8](#ch41-screen-verify-35-15)では、`Account Operators` が `CN=Builtin` コンテナーに属する `DomainLocal` スコープの組み込みグループであることが示されています。2.3.6節の[画面41-5](#ch41-screen-verify-35-10)と2.3.7節の[画面41-6](#ch41-screen-verify-35-09)で確認したとおり、`Account Operators` はドメイン全体の非保護ユーザー・グループ・コンピューターに対する広い作成・変更権限を持ち、自身も SDProp の保護対象であるため、最小権限の委任設計では `Account Operators` を使わず、対象 OU と操作を限定した専用の業務ロールグループを作成してください。

<a id="ch41-observations" name="ch41-observations"></a>

### 2.8 状態の確認に使う値とコマンド

管理委任が意図した範囲だけに適用されているかを確かめるときは、担当グループの入れ子所属、OU に記録された ACE の差分と 2つの GUID、GPO のリンク権限と編集権限、および保護アカウントの継承状態を確認します。主な値と確認方法は次のとおりです。

| 値・状態 | 何を示すか | 確認する方法 | 説明と実例 |
| --- | --- | --- | --- |
| 委任先グループの再帰所属と `tokenGroups` | 入れ子グループを経由して誰が委任先ロールへ到達するか | `Get-ADGroupMember -Recursive`、`tokenGroups` | [2.3.2節](#ch41-task-rights-e2e400e)、[4.2.1節](#ch41-screen-verify-35-01-a-section) |
| 委任前後の ACE の差分 | ウィザードやコマンドでどの ACE が対象 OU に追加されたか | `dsacls` | [2.4節](#ch41-delegation-wizard)、[4.3.1節](#ch41-screen-verify-35-02-a-section) |
| ACE の `ObjectType` と `InheritedObjectType` | 許可する権利・属性と継承対象クラスの GUID | `Get-Acl`（`AD:` ドライブ）、スキーマの `schemaIDGUID` | [2.2節](#ch41-delegation-components)、[2.2.1節](#ch41-observe-user-vs-inetorgperson-schema)、[4.3.1節](#ch41-screen-verify-35-02-a-section) |
| GPO のリンク権限と本体編集権限 | OU の `gPLink`／`gPOptions` 書き込みと GPO 本体の編集権限の分離 | GPMC の［委任］タブ、`Get-GPPermission`、`Get-GPO` | [2.5節](#ch41-gpo-delegation)、[2.5.1節](#ch41-observe-gpo-owner-and-status)、[4.4.1節](#ch41-screen-verify-35-03-a-section) |
| `adminCount`・継承保護・有効なアクセス | AdminSDHolder による保護状態と、実効の許可／拒否 | `Get-ADObject -Properties adminCount`、`AreAccessRulesProtected`、有効なアクセスタブ | [2.6節](#ch41-protected-inheritance)、[4.5.1節](#ch41-screen-verify-35-04-a-section)、[4.6.1節](#ch41-verification-revocation-a78f3b2) |
| `nTSecurityDescriptor` の複製メタデータ | 委任変更が全 DC へ収束しているか | `repadmin /showobjmeta` | [2.2.2節](#ch41-observe-ntsecuritydescriptor-repl-meta)、[4.7節](#ch41-delegation-diagnosis) |

<a id="ch41-details" name="ch41-details"></a>

## 3. 詳細：特権管理モデル・管理経路と既定値

<a id="ch41-privileged-management" name="ch41-privileged-management"></a>

### 3.1 PAW、JIT、JEA との関係

前提：[2.1 管理委任とは何か](#ch41-delegation-scope)、[2.7 グループベースの委任を設計する](#ch41-role-groups)

ACL の委任が制限するのは操作のスコープであり、委任先の資格情報は盗まれないように別に守る必要があります。管理用アカウントを一般業務端末で使い、メール・ブラウザーと同じセッションに置くと、委任スコープが侵害時の到達範囲になります。PAW、管理経路の分離、強い認証、ログオン境界を併せて設計します。[[6]](#ch41-ref-6)

JIT は、必要な時間だけロールを有効にして常設権限を減らす考え方です。一定時間後にグループから除く処理を付けても、既存のトークン、TGT、[サービスチケット](../GLOSSARY.md#term-service-ticket)、セッション、開いているハンドルは、それぞれの有効期間が切れるまで残ることがあります（[第31章 2.6.1節](31-kerberos.md#ch31-ticket-structure-and-lifetime-2ae3b61)）。

AD DS には、Windows Server 2016 で加わった特権アクセス管理（Privileged Access Management、PAM）のオプション機能があります。この機能は、有効期間付きのリンク（expiring links）で、ユーザーのグループメンバーシップに有効期間（Time-to-Live、TTL）を付けます。TTL は `Add-ADGroupMember` の `-MemberTimeToLive` パラメーターで指定できます[[44]](#ch41-ref-44)。申請・承認のワークフローは Microsoft Identity Manager（MIM）で構成します。[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）は、TGT の有効期間を、時間制限付きのメンバーシップに残っている時間（複数あれば最短のもの）に合わせます[[23]](#ch41-ref-23)。スクリプトで期限後にグループから外すだけの方法では、この短縮は起きません。

JIT を運用するときは、アクセスが有効な時間だけでなく、承認、期限切れ時の回収、異常時の遮断まで含めて決めます。Microsoft Entra Privileged Identity Management（PIM）を有効にしても、オンプレミス AD のグループは自動では JIT になりません。TTL 付きのメンバーシップを使う方法と、スクリプトで期限後に外す方法の違いを[図41-9](#figure-41-administrative-delegation-09)で比較します。

<a id="figure-41-administrative-delegation-09" name="figure-41-administrative-delegation-09"></a>

![図41-9 TTL 付きメンバーシップとスクリプトによる除去](../images/41-administrative-delegation-09.png)

**図41-9**　TTL 付きメンバーシップとスクリプトによる除去

[図41-9](#figure-41-administrative-delegation-09)のとおり、TTL 付きメンバーシップを使う方法では、KDC が残存有効期間に合わせて TGT の有効期間を短縮します。一方、スクリプトで期限後にグループから外すだけの方法では TGT の有効期間は短縮されず、既存チケットが残る間は権限が続き得ます。

JEA は PowerShell エンドポイントで公開するコマンド、引数、実行主体などを絞り、利用者が直接強い権限を持たず限定タスクを実行する方法です[[9]](#ch41-ref-9)。JEA エンドポイントの実行アカウント、ロール機能（role capability）、モジュール、スクリプトを書き換えられる者は、その能力を制御できます。AD のパスワードリセットを仲介する場合は、対象 DN／OU を検証し、本人確認をし、ログを保護し、引数を制限します。JEA のエンドポイントは利用者の代わりに強い権限のアカウントで操作するので、そのアカウントの AD 上の権限が広ければ、エンドポイントの設定の誤りがそのまま AD の操作につながります。そのため、JEA を使っても、ACL 自体の最小スコープは必要です。JEA は、ACL が果たすディレクトリの境界の代わりにはなりません。

<a id="ch41-version-history" name="ch41-version-history"></a>

### 3.2 Windows Server 2025 での状態と歴史的背景

前提：[2.3 業務タスクを最小の権利へ分解する](#ch41-task-rights)、[2.6 OU の継承と保護されたアカウント](#ch41-protected-inheritance)

業務ごとに必要な権利と対象の OU を決めるという委任の基本は、Windows Server 2003 の時代から変わっていません。[[1]](#ch41-ref-1) 現在の制御の委任ウィザードも、OU などの ACL に ACE を設定します。[[2]](#ch41-ref-2)[[3]](#ch41-ref-3) 保護されたアカウントは AdminSDHolder を基準に管理されるため、同じ OU にあっても通常の継承では委任が届きません。[[4]](#ch41-ref-4)

Windows Server 2025 の導入、[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）の変更、OS の更新、明示的なポリシーは、それぞれ別の変更の単位です。ドメイン参加の強化は機能レベルではなく段階的な OS の更新で入ります（段階ごとの日付は[3.4節](#ch41-settings-limits)の表と[第1章 3.4節](01-domains-forests.md#ch01-logon-and-join-d761cb9)）[[7]](#ch41-ref-7)[[25]](#ch41-ref-25)。何を変えたときにどの動作が変わるかは別々なので、「2025 にしたから」「機能レベルを上げたから」とまとめて検証すると原因を取り違えます。ドメイン参加の再利用の制限、[Protected Users](../GLOSSARY.md#term-protected-users)、Windows Local Administrator Password Solution（LAPS）、資格情報の保護、GPO や Server Message Block（SMB）の強化などは、既存の業務タスクに影響し得ます。旧環境で動いた ACE をそのまま移しただけでは、現行での成功も安全性も保証されません。

<a id="ch41-delegation-diagnosis-e7c1387" name="ch41-delegation-diagnosis-e7c1387"></a>

### 3.3 管理経路のプロトコルとポート

前提：[2.2 委任に関わる構成要素](#ch41-delegation-components)、[3.1 PAW、JIT、JEA との関係](#ch41-privileged-management)

委任の ACE はディレクトリのデータであり、それを読み、変更する管理プロトコルとは別です。`Ldp.exe` などが使う LDAP は通常 TCP 389 を、[LDAP over TLS](../GLOSSARY.md#term-ldaps)（LDAPS）は TCP 636 を使います。Active Directory 管理センター（ADAC）や `ActiveDirectory` モジュールが使う [Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）は TCP 9389 を使います。DNS で DC を発見し、Kerberos で認証する依存もあります[[8]](#ch41-ref-8)。LDAP の通信は TLS や署名・チャネルバインディングで保護されます（[第18章 2.3節](18-ldap-security.md#ch18-protection-layers)）。ポートへの到達が成功しても Write Property や Control Access が不足すれば変更は拒否され、権限があっても接続が拒否されればタスクは実行できません。管理ツールの操作が DC で処理されるまでの 3つの段階を[図41-10](#figure-41-administrative-delegation-11)に示します。

<a id="figure-41-administrative-delegation-11" name="figure-41-administrative-delegation-11"></a>

![図41-10 管理操作が通る接続・認証・ACL 判断](../images/41-administrative-delegation-11.png)

**図41-10**　管理操作が通る接続・認証・ACL 判断

[図41-10](#figure-41-administrative-delegation-11)が表すように、管理ツールからの操作は「接続」「認証」「DC の ACL 判断」という順で処理され、どの段階でも拒否され得ます。接続や認証の段階で止められている場合、ACL の権限を広げても解決しないため、まずどの段階で失敗したのかを特定します。

JEA や Windows Remote Management（WinRM）などの仲介経路を置くなら、クライアントからエンドポイントまでと、エンドポイントから DC までを分けて設計します。エンドポイントが使う専用の主体、必要な Kerberos 委任の有無、AD の ACL のスコープ、ログを検証する必要があり、利用者がエンドポイントへ認証しただけでその資格情報が DC へ安全に委任される保証はありません。[LDAP 署名](../GLOSSARY.md#term-ldap-signing)、チャネルバインディング、TLS の強化による失敗は接続や bind の段階で拒否されるため、DACL の権限不足とは原因が異なり、ACL を広げても解決しません（[第18章 3.1節](18-ldap-security.md#ch18-server-defaults)）。二段目（ダブルホップ）の認証設計は管理 ACL の委任とは独立して行います。

実機で確かめる：[4.7 委任された操作が失敗する箇所を確認する](#ch41-delegation-diagnosis)

<a id="ch41-settings-limits" name="ch41-settings-limits"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.3 業務タスクを最小の権利へ分解する](#ch41-task-rights)、[2.6 OU の継承と保護されたアカウント](#ch41-protected-inheritance)、[3.3 管理経路のプロトコルとポート](#ch41-delegation-diagnosis-e7c1387)

本章で扱った管理委任に関わるクォータ、OU 階層・名前長の上限、保護機構の間隔、および管理プロトコルのポートは次のとおりです。

| 項目・設定場所 | 既定値・上限 | 意味・影響 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| ドメイン NC ルート属性 `ms-DS-MachineAccountQuota` | `10` | `SeMachineAccountPrivilege` によるコンピューター作成台数の上限。OU で `CreateChild` を直接委任した主体には適用されない [[24]](#ch41-ref-24)[[27]](#ch41-ref-27) | [2.3.4節](#ch41-task-rights-0441f77) | [2.3.7節](#ch41-observe-computers-createchild-acl) |
| 既存コンピューターアカウント再利用の制限（KB5020276／CVE-2022-38042） | 2022年10月11日更新で作成者本人・Domain Admins 作成に制限、2023年3月14日に Enterprise Admins・組み込み Administrators 免除拡大と許可リスト追加。その後も DC 側検証を含め段階的に強化され、旧回避策（`NetJoinLegacyAccountReuse`）も廃止されました | それ以外の所有者の既存アカウントを再利用するには、DC 側のセキュリティポリシー `Allow computer account re-use during domain join` の構成が要る（[第1章 3.4節](01-domains-forests.md#ch01-logon-and-join-d761cb9)）[[7]](#ch41-ref-7)[[25]](#ch41-ref-25) | [2.3.4節](#ch41-task-rights-0441f77)、[3.2節](#ch41-version-history) | [4.7節](#ch41-delegation-diagnosis) |
| OU 階層の深さ | 技術上限なし、推奨は **10段以内** | 階層が深すぎると ACL 継承・GPO 処理・運用の見通しが悪化し、アプリの制限に触れる場合がある [[28]](#ch41-ref-28) | [2.7節](#ch41-role-groups) | — |
| OU 名（`ou`）および単純バインド DN の長さ上限 | OU 名は最大 **64文字**、単純バインド DN は最大 **255文字** | 深い OU 階層や長い OU 名を重ねて 255文字を超えると LDAP 単純バインドが失敗する [[29]](#ch41-ref-29) | [2.7節](#ch41-role-groups) | — |
| SDProp（`AdminSDHolder` 同期）の実行間隔 | [PDC エミュレーター](../GLOSSARY.md#term-pdc-emulator)上で既定 **60分**（`60〜7,200` 秒） | 保護対象のアカウント・グループの DACL を `AdminSDHolder` で上書きし継承を遮断する [[3]](#ch41-ref-3) | [2.6節](#ch41-protected-inheritance) | [4.5.1節](#ch41-screen-verify-35-04-a-section) |
| PAM 時間制限付きメンバーシップ（TTL） | メンバー追加時に有効期間を指定 | KDC が発行する TGT の有効期間を、メンバーシップの残り TTL の最短値に合わせて短縮する [[23]](#ch41-ref-23) | [3.1節](#ch41-privileged-management) | — |
| AD 管理経路の標準ポート | LDAP: TCP `389`、LDAPS: TCP `636`、ADWS: TCP `9389` | `Ldp` などは LDAP/LDAPS、`ActiveDirectory` モジュールや ADAC は ADWS を使うため、ACL とは別に到達性が必要 [[8]](#ch41-ref-8) | [3.3節](#ch41-delegation-diagnosis-e7c1387) | [4.7節](#ch41-delegation-diagnosis) |

<a id="ch41-hands-on" name="ch41-hands-on"></a>

## 4. 実機で確かめる：管理委任の ACE・継承と撤回の動作

<a id="ch41-ho-tools" name="ch41-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

第4部の確認には、`dsa.msc`（制御の委任ウィザード・`Effective Access`（有効なアクセス）タブ）、`gpmc.msc`、`dsacls`、PowerShell の ActiveDirectory・GroupPolicy モジュールを使います。OU への委任設定・試験オブジェクトの作成・SDProp 即時実行には Domain Admins 相当の権限が必要です。複数の機能にまたがる症状は、[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)の分岐の図から、最初の確認コマンドと該当する章を引けます。

AD 上に試験オブジェクトを作る節（[4.2節](#ch41-observe-task-rights)〜[4.6節](#ch41-verification-revocation)）は、試験用 OU `OU=Tests,DC=ad,DC=example,DC=com` を共通の格納先として使います。第4部を始める前にドメインコントローラーで試験用オブジェクトを作成し、すべての確認を終えた後に片付けます。

```powershell
# 第4部で使う共通の試験用 OU・グループ・アカウント・一時 GPO を DC（dc01）上で作成する
$dc = 'dc01.ad.example.com'
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false -Server $dc
New-ADOrganizationalUnit -Name 'Other-Users' -Path $ou -ProtectedFromAccidentalDeletion $false -Server $dc
foreach ($g in 'HelpDesk','HD-Contractors','LinkAdmins','GpoEditors') {
    New-ADGroup -Name $g -GroupScope Global -GroupCategory Security -Path $ou -Server $dc
}
foreach ($u in 'alice','bob','norm01','prot01','target01') {
    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    New-ADUser -Name $u -SamAccountName $u -Path $ou -AccountPassword $pw -Enabled $true -Server $dc
}
New-ADComputer -Name 'comp01' -SamAccountName 'comp01$' -Path $ou -Server $dc
Add-ADGroupMember -Identity 'HelpDesk' -Members 'HD-Contractors' -Server $dc
Add-ADGroupMember -Identity 'HD-Contractors' -Members 'alice' -Server $dc
Add-ADGroupMember -Identity 'LinkAdmins' -Members 'alice' -Server $dc
Add-ADGroupMember -Identity 'GpoEditors' -Members 'bob' -Server $dc
Add-ADGroupMember -Identity 'Print Operators' -Members 'prot01' -Server $dc
New-GPO -Name 'Branch Workstation Settings' -Server $dc | New-GPLink -Target $ou -Server $dc | Out-Null
Set-GPPermission -Name 'Branch Workstation Settings' -TargetName 'GpoEditors' -TargetType Group -PermissionLevel GpoEdit -Server $dc | Out-Null
dsacls "\\$dc\$ou" /I:T /G 'AD\LinkAdmins:RPWP;gPLink' 'AD\LinkAdmins:RPWP;gPOptions' | Out-Null
```

```powershell
# 第4部の確認をすべて終えたら、保護グループ所属と一時 GPO を片付けたうえで試験用 OU を削除する
$dc = 'dc01.ad.example.com'
Remove-ADGroupMember -Identity 'Print Operators' -Members 'prot01' -Server $dc -Confirm:$false -ErrorAction SilentlyContinue
Remove-GPO -Name 'Branch Workstation Settings' -Server $dc -Confirm:$false -ErrorAction SilentlyContinue
Remove-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -Server $dc -Recursive -Confirm:$false
```

第4部で使う主な試験用オブジェクトの一覧は次のとおりです。GUI 確認を中心とする 4.2節〜4.6節では上で作成した `OU=Tests` 配下のグループとアカウントを使い、[4.3.2節](#ch41-observe-reset-pw-delegation)と[4.4.2節](#ch41-observe-gpo-link-vs-edit)はコード内で作成から削除まで完結させます。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests`・`OU=Other-Users` | 試験用親 OU・移動先子 OU | 本節（以降の AD 試験オブジェクトの格納先と4.6節の移動先） | 本節（第4部完了後に削除） |
| `HelpDesk`・`HD-Contractors`・`alice` | AD グループ・ユーザー | [4.2.1節](#ch41-screen-verify-35-01-a-section)〜4.6節（入れ子展開・委任・有効アクセス） | 本節の `OU=Tests` 削除時 |
| `LinkAdmins`・`GpoEditors`・`bob`・`Branch Workstation Settings` | AD グループ・ユーザー・GPO | [4.4.1節](#ch41-screen-verify-35-03-a-section)（リンク権限と編集権限の対比） | 本節の片付け（GPO と `OU=Tests` 削除時） |
| `norm01`・`prot01`・`target01`・`comp01` | AD ユーザー・コンピューター | [4.5.1節](#ch41-screen-verify-35-04-a-section)・[4.5.2節](#ch41-screen-verify-41-16-section)・4.6節・[4.7節](#ch41-delegation-diagnosis)（SDProp・適用範囲検証・OU 移動・失敗診断） | 本節の片付け（保護グループ除外と `OU=Tests` 削除時） |
| `OU=ResetTest`・`HelpDeskUser`・`TargetUser` | 子 OU・AD ユーザー | 4.3.2節（Reset Password 委任 ON/OFF） | 4.3.2節の末尾 |
| `OU=GpoLinkTest`・`LinkDelegate`・`TestLinkOnlyGpo` | 子 OU・AD グループ・GPO | 4.4.2節（`gPLink` 委任と GPO 編集権限分離） | 4.4.2節の末尾 |

状態を変える操作ごとの影響と戻し方は、次の表のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| グループ所属の除外と OU 間の移動（4.2.1節・4.6節） | 委任が適用される対象、継承する ACL、GPO が変わり、既存トークンには以前の所属が残ることがある | 元の親と所属を別々に控え、元に戻ったことを DC の属性と新しいログオンの両方で確かめる |
| 委任 ACE・保護グループ所属・一時 GPO の作成（[4.3節](#ch41-observe-delegation-wizard)〜[4.5節](#ch41-observe-protected-inheritance)） | 試験 OU に委任 ACE・試験ユーザー・一時 GPO が追加され、SDProp で保護対象の ACL が上書きされる | 各節の末尾で一時 GPO・試験ユーザー・子 OU を削除し、第4部完了後に `OU=Tests` を削除する |

<a id="ch41-observe-task-rights" name="ch41-observe-task-rights"></a>

### 4.2 委任先のグループに至る所属を確認する

グループの入れ子による委任（[2.3.2節](#ch41-task-rights-e2e400e)）が届くときは、委任先の直接のメンバーと、入れ子を展開したメンバーが一致しません。

<a id="ch41-screen-verify-35-01-a-section" name="ch41-screen-verify-35-01-a-section"></a>

#### 4.2.1 入れ子グループの直接メンバー・再帰展開と tokenGroups の差分を確認する

> [!WARNING]
> 入れ子グループから検証用ユーザー（`alice`）を外して前後の所属展開を比較します（対象グループのメンバー変更権限または Domain Admins 権限が必要です）。検証用グループ・アカウントだけで実施し、確認後は `Add-ADGroupMember` などで元の状態へ戻してください。

ドメインコントローラー上で、`HelpDesk` の直接のメンバーと、入れ子を展開した利用者、および構築属性 `tokenGroups` を表示します（仕組みは[2.3.2節](#ch41-task-rights-e2e400e)）。

```powershell
Get-ADGroupMember HelpDesk | Format-Table Name, objectClass
Get-ADGroupMember HelpDesk -Recursive | Format-Table Name
$u = [ADSI]('LDAP://' + (Get-ADUser 'alice').DistinguishedName)
$u.RefreshCache(@('tokenGroups'))
$u.Properties['tokenGroups'] | ForEach-Object {
    (New-Object System.Security.Principal.SecurityIdentifier($_, 0)).Translate([System.Security.Principal.NTAccount]).Value
} | Select-String 'HelpDesk|HD-Contractors'
```

<a id="ch41-screen-verify-35-01-a" name="ch41-screen-verify-35-01-a"></a>

![画面41-9a 所属を外す前の HelpDesk の直接メンバー、再帰展開、alice の tokenGroups](../images/captures/VERIFY-41-01-a.png)

**画面41-9a**　所属を外す前の HelpDesk の直接メンバー、再帰展開、alice の tokenGroups

所属を外した後に再帰展開と `tokenGroups` を確認するコマンドは次のとおりです。

```powershell
Remove-ADGroupMember -Identity 'HD-Contractors' -Members 'alice' -Confirm:$false
Get-ADGroupMember HelpDesk -Recursive | Format-Table Name
$u = [ADSI]('LDAP://' + (Get-ADUser 'alice').DistinguishedName)
$u.RefreshCache(@('tokenGroups'))
$u.Properties['tokenGroups'] | ForEach-Object {
    (New-Object System.Security.Principal.SecurityIdentifier($_, 0)).Translate([System.Security.Principal.NTAccount]).Value
} | Select-String 'HelpDesk|HD-Contractors'

# 確認後に所属を元へ戻す
Add-ADGroupMember -Identity 'HD-Contractors' -Members 'alice'
```

<a id="ch41-screen-verify-35-01-b" name="ch41-screen-verify-35-01-b"></a>

![画面41-9b 所属を外した後の再帰展開と tokenGroups](../images/captures/VERIFY-41-01-b.png)

**画面41-9b**　所属を外した後の再帰展開と tokenGroups

グループ `HelpDesk` の中にグループ `HD-Contractors` を入れ、その中に `alice` を置いた状態で、直接メンバー、再帰展開、`alice` の `tokenGroups` を続けて読むと、[画面41-9a](#ch41-screen-verify-35-01-a)のようになります。

| コマンド | 写っている値 |
| --- | --- |
| `Get-ADGroupMember HelpDesk` | `HD-Contractors`（objectClass は `group`）の 1行 |
| `Get-ADGroupMember HelpDesk -Recursive` | `alice` の 1行 |
| `alice` の `tokenGroups` を SID から名前へ変換し、`HelpDesk\|HD-Contractors` で絞った結果 | `LAB\HD-Contractors` と `LAB\HelpDesk` の 2行 |

`tokenGroups` は DC が現在の推移的所属から計算する構築属性で、既存プロセスのトークンを読むものではありません。BASE スコープで取得する属性なので[[26]](#ch41-ref-26)、ADSI で対象ユーザーに結び付け、`RefreshCache('tokenGroups')` で読み取ります。

[画面41-9b](#ch41-screen-verify-35-01-b)に写っている値は次のとおりです。

| コマンド | 写っている値 |
| --- | --- |
| `Remove-ADGroupMember HD-Contractors -Members alice -Confirm:$false` | 出力なし（赤枠） |
| `Get-ADGroupMember HelpDesk -Recursive` と、絞り込んだ `tokenGroups` | コマンドのあとに出力の行がない |

所属の経路を外すと、DC が計算する SID の一覧は変わります。一方、既存のトークン、チケット、接続は同じ時点では変わらないので、委任された操作も直ちには拒否されません。撤回が既存のセッションに反映されるのは新しいログオンのときです（[第34章 2.6.1節](34-security-principals.md#ch34-membership-expansion-da8e444)）。

<a id="ch41-observe-delegation-wizard" name="ch41-observe-delegation-wizard"></a>

### 4.3 委任ウィザードが作った ACE を確認する

[画面41-10a](#ch41-screen-verify-35-02-a)〜[画面41-10d](#ch41-screen-verify-35-02-d)では、[制御の委任ウィザード](#ch41-delegation-wizard)で選んだタスクと、OU の DACL に記録された権利を対応付けます。

<a id="ch41-screen-verify-35-02-a-section" name="ch41-screen-verify-35-02-a-section"></a>

#### 4.3.1 委任ウィザード実行前後の dsacls 差分と追加 ACE の GUID を確認する

> [!WARNING]
> 対象 OU に制御の委任ウィザードで ACE を追加します（対象 OU の `WRITE_DAC` 権限または Domain Admins 権限が必要です）。[4.5節](#ch41-observe-protected-inheritance)と[4.6節](#ch41-verification-revocation)でもこの委任設定を引き続き使うため、通して確認する場合は第4部の完了時に検証用 OU ごと削除して片付けてください（本節だけを試した場合は `dsacls $ou /R 'AD\HelpDesk'` で削除してください）。

ドメインコントローラー上で、委任ウィザードで `Reset user passwords and force password change at next logon` を選び、前後の `dsacls` の差分と `Get-Acl` の GUID を比較します（仕組みは[2.4節](#ch41-delegation-wizard)）。

<a id="ch41-screen-verify-35-02-a" name="ch41-screen-verify-35-02-a"></a>

![画面41-10a ウィザードの Tasks to Delegate（パスワードのリセットを選択）](../images/captures/VERIFY-41-02-a.png)

**画面41-10a**　ウィザードの Tasks to Delegate（パスワードのリセットを選択）

対象 OU の識別名を指定して ACL を表示します。[画面41-10b](#ch41-screen-verify-35-02-b)は、委任前後の出力から増えた行を比較したものです。

```powershell
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
$before = dsacls $ou
# （dsa.msc の制御の委任ウィザードでパスワードリセットを委任）
$after = dsacls $ou
Compare-Object $before $after
```

<a id="ch41-screen-verify-35-02-b" name="ch41-screen-verify-35-02-b"></a>

![画面41-10b 委任の前後の dsacls の差分](../images/captures/VERIFY-41-02-b.png)

**画面41-10b**　委任の前後の dsacls の差分

[画面41-10c](#ch41-screen-verify-35-02-c)に対応する、追加された ACE の GUID と継承種別を表示するコマンドは次のとおりです。

```powershell
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
(Get-Acl "AD:\$ou").Access | Where-Object IdentityReference -like '*HelpDesk' |
    Format-Table ActiveDirectoryRights, InheritanceType, ObjectType, InheritedObjectType -AutoSize
```

<a id="ch41-screen-verify-35-02-c" name="ch41-screen-verify-35-02-c"></a>

![画面41-10c HelpDesk の ACE（Get-Acl）](../images/captures/VERIFY-41-02-c.png)

**画面41-10c**　HelpDesk の ACE（Get-Acl）

[画面41-10d](#ch41-screen-verify-35-02-d)に対応する、同じタスクを再実行した後の行数と ACE 件数を比較するコマンドは次のとおりです。

```powershell
# 同じウィザードタスクを同じグループにもう一度実行した後、行数と ACE 件数を比較する
$again = dsacls $ou
Compare-Object $after $again
$after.Count; $again.Count
(Get-Acl "AD:\$ou").Access | Where-Object IdentityReference -like '*HelpDesk' | Measure-Object | Select-Object Count
```

<a id="ch41-screen-verify-35-02-d" name="ch41-screen-verify-35-02-d"></a>

![画面41-10d 同じタスクを再実行した後の差分と ACE の数](../images/captures/VERIFY-41-02-d.png)

**画面41-10d**　同じタスクを再実行した後の差分と ACE の数

委任の前に OU の `dsacls` の出力を変数に保存しておき、Active Directory ユーザーとコンピューター（`dsa.msc`）でその OU に制御の委任ウィザードを実行して、後でもう一度 `dsacls` と `Get-Acl` を確認すると、ウィザードが残した ACE が分かります。

| 画面 | 写っている値 |
| --- | --- |
| [画面41-10a](#ch41-screen-verify-35-02-a) | 「Delegate the following common tasks」の一覧で `Reset user passwords and force password change at next logon` にチェックが入っている |
| [画面41-10b](#ch41-screen-verify-35-02-b) | `Compare-Object $before $after` の結果で、増えた `=>` の 4行は `Allow LAB\HelpDesk   Reset Password`、`Allow LAB\HelpDesk   SPECIAL ACCESS for pwdLastSet`、続く `READ PROPERTY`、`WRITE PROPERTY` |
| [画面41-10c](#ch41-screen-verify-35-02-c) | `Get-Acl` の `HelpDesk` の ACE が 2つ。1つ目は `ReadProperty, WriteProperty`／`Descendents`／ObjectType `bf967a0a-0de6-11d0-a285-00aa003049e2`／InheritedObjectType `bf967aba-0de6-11d0-a285-00aa003049e2`。2つ目は `ExtendedRight`／`Descendents`／`00299570-246d-11d0-a768-00aa006e0529`／`bf967aba-0de6-11d0-a285-00aa003049e2` |
| [画面41-10d](#ch41-screen-verify-35-02-d) | `Compare-Object $after $again` は何も返さない。`$after.Count` と `$again.Count` はどちらも 190。`HelpDesk` の ACE の数（`Count`）は 2 |

ObjectType の `bf967a0a-…` は `pwdLastSet` の schemaIDGUID[[11]](#ch41-ref-11)、`00299570-…` は Reset Password（User-Force-Change-Password）の rightsGuid[[10]](#ch41-ref-10)、`bf967aba-…` は `user` クラスの schemaIDGUID に当たります。

以上から、1つのタスクが、`user` クラスに限った 2つの ACE（拡張権利 1つと、属性の読み書き 1つ）として OU に残ることが分かります。`InheritanceType` が `Descendents` なので、この ACE は OU 自身には適用されず、中のユーザーに継承されます[[16]](#ch41-ref-16)。[画面41-10b](#ch41-screen-verify-35-02-b)の 4行は、この 2つの ACE を複数行で表示したものです。

カスタムタスクでは「すべてのオブジェクト」を安易に選ばず、必要なクラス、子の作成と削除、属性や拡張権利を限定します。ユーザークラスに限定した委任は、`inetOrgPerson` には届きません。`inetOrgPerson` も `computer`[[14]](#ch41-ref-14) と同じくスキーマ上は `user` の下位クラスですが（[2.2.1節](#ch41-observe-user-vs-inetorgperson-schema)参照）、AD DS の継承は ACE の `InheritedObjectType` の GUID に構造クラスが一致した子オブジェクトにだけ有効化されるため[[13]](#ch41-ref-13)[[16]](#ch41-ref-16)、`user` クラスの GUID に限った委任は `inetOrgPerson` にも `computer` にも届きません。ウィザードが `inetOrgPerson` 用のタスクを別に用意しているのはこのためであり[[2]](#ch41-ref-2)、`computer` に届かないことも[画面41-16c](#ch41-screen-verify-35-05-c)で確かめられます。OU の下位階層へどこまで伝わるか、オブジェクト自身にも有効か、inherit-only かを確認します。ウィザードの画面は GUID とアクセスマスクの内容を簡略化して見せるため、[画面41-10c](#ch41-screen-verify-35-02-c)のように GUID とマスクで確認すると、対象クラスと継承の範囲が分かり、その内容を設計記録に残せます。

ウィザードで同じタスクを同じグループに再実行しても、ACE は増えません（[画面41-10d](#ch41-screen-verify-35-02-d)）。ただし、別の実行者が別のスコープで設定した場合など、前の委任が置き換わらずに残ることがあります。委任を外すときは、ACL から該当する ACE を消す必要があるので、委任の前後の ACE の差分（[画面41-10b](#ch41-screen-verify-35-02-b)の形）とロールグループを記録に残し、撤回時に何を消すかを明確にします。

<a id="ch41-observe-reset-pw-delegation" name="ch41-observe-reset-pw-delegation"></a>

#### 4.3.2 委任先一般ユーザーによるパスワードリセット成功と未委任属性・対象外 OU 拒否を確認する

> [!WARNING]
> 検証用の子 OU と 2つのテスト用ユーザーを作成して `Reset Password` 拡張権利を委任し、パスワードリセットを試した後、検証用子 OU を再帰削除します（Domain Admins 権限が必要です）。必ず `OU=Tests` などの検証用 OU 配下だけで実施し、本番アカウントのパスワードを変更しないでください。

ドメインコントローラー上で、検証用 OU の一般ユーザー（`HelpDeskUser`）に委任を付ける**前**（アクセス拒否）と、`Reset Password` 拡張権利だけを委任した**後**（対象ユーザーへのリセット成功・未委任属性と対象外 OU の拒否）の違いを確かめます（仕組みは[2.3.1節](#ch41-task-rights-d77266e)と[4.6節](#ch41-verification-revocation)）。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'ResetTest' -Path $base -ProtectedFromAccidentalDeletion:$false
$ou = "OU=ResetTest,$base"
$pw1 = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
$pw2 = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Bb2!') -AsPlainText -Force
New-ADUser -Name 'HelpDeskUser' -SamAccountName 'HelpDeskUser' -Path $ou -AccountPassword $pw1 -Enabled $true
New-ADUser -Name 'TargetUser' -SamAccountName 'TargetUser' -Path $ou -AccountPassword $pw1 -Enabled $true
$cred = New-Object System.Management.Automation.PSCredential('AD\HelpDeskUser', $pw1)

# 1. 委任前（OFF）：一般ユーザーのままでは Reset Password が Access is denied で拒否される
try {
    Set-ADAccountPassword 'TargetUser' -Reset -NewPassword $pw2 -Credential $cred
} catch {
    '[Before delegation] ' + $_.Exception.Message
}

# 2. 委任後（ON）：Reset Password だけを委任すると、対象 OU 内ユーザーへのリセットのみ成功する
dsacls $ou /I:S /G 'AD\HelpDeskUser:CA;Reset Password;user' | Select-String 'completed'
Set-ADAccountPassword 'TargetUser' -Reset -NewPassword $pw2 -Credential $cred
'Reset Password by delegate: OK'
try {
    Set-ADUser 'TargetUser' -Description 'Denied' -Credential $cred
} catch {
    '[Description denied] ' + $_.Exception.Message
}
try {
    Set-ADAccountPassword 'Administrator' -Reset -NewPassword $pw2 -Credential $cred
} catch {
    '[Protected/outside OU denied] ' + $_.Exception.Message
}

# 3. 委任撤回・片付け：ACE を外し、検証用ユーザーと検証用 OU を削除する
dsacls $ou /R 'AD\HelpDeskUser' | Out-Null
Remove-ADUser -Identity 'HelpDeskUser' -Confirm:$false
Remove-ADUser -Identity 'TargetUser' -Confirm:$false
Remove-ADOrganizationalUnit $ou -Recursive -Confirm:$false
```

<a id="ch41-screen-verify-35-06" name="ch41-screen-verify-35-06"></a>

![画面41-11 Reset Password 委任ユーザーによるリセット成功、Description 拒否、Administrator 拒否](../images/captures/VERIFY-41-06.png)

**画面41-11**　Reset Password 委任ユーザーによるリセット成功、Description 拒否、Administrator 拒否

[画面41-11](#ch41-screen-verify-35-06)では、委任先ユーザーの資格情報による OU 内ユーザーへの `Set-ADAccountPassword -Reset` が成功して `Reset Password by delegate: OK` となる一方、同じユーザーへの `-Description 'Denied'` は `Insufficient access rights to perform the operation` で拒否されています。さらに委任 OU の外（`CN=Users`）にある `Administrator` へのリセットも `Access is denied` で拒否されています（なお、同じ委任 OU の内部に置いた保護対象アカウントに対する拒否の純粋な比較は[4.5.1節](#ch41-screen-verify-35-04-a-section)の `norm01` と `prot01` で確認できます）。

委任のオン／オフ前後での操作結果の違いをまとめると次のとおりです。

| 委任の状態 | 対象 OU 内ユーザーのパスワードリセット | 対象 OU 内ユーザーの `Description` 更新 | 範囲外 OU・保護アカウントのリセット |
| --- | --- | --- | --- |
| **委任前（オフ）** | **拒否（`Access is denied`）** | **拒否** | **拒否** |
| **委任後（オン：`CA;Reset Password;user`）** | **成功**（[画面41-11](#ch41-screen-verify-35-06)） | **拒否**（未委任属性） | **拒否**（範囲外・保護対象） |
| **撤回後（`dsacls $ou /R` で削除）** | **再び拒否** | **拒否** | **拒否** |

<a id="ch41-observe-gpo-delegation" name="ch41-observe-gpo-delegation"></a>

### 4.4 GPO のリンク権限と編集権限を確認する

[リンク先の OU と GPO 本体](#ch41-gpo-delegation)では、調べる ACL が異なります。OU にあるリンクの管理権限と、GPO を編集する権限を分けて確認します。

<a id="ch41-screen-verify-35-03-a-section" name="ch41-screen-verify-35-03-a-section"></a>

#### 4.4.1 OU のリンク管理権限と GPO 本体の編集権限を GPMC と PowerShell で確認する

> [!WARNING]
> 検証用 OU への GPO リンク管理権限と検証用 GPO の編集権限を設定します（Domain Admins または対象 OU・GPO の管理権限が必要です）。専用の検証用 OU と GPO で実施し、確認後は付与した権限または検証用オブジェクトを削除してください。

ドメインコントローラー上で、OU 側の `gPLink`／`gPOptions` の ACE と GPO 本体側のアクセス許可を `gpmc.msc` と PowerShell の双方で確認します（仕組みは[2.5節](#ch41-gpo-delegation)）。

```powershell
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
(Get-Acl "AD:\$ou").Access | Where-Object IdentityReference -like '*LinkAdmins' |
    Format-Table ActiveDirectoryRights, InheritanceType, ObjectType, InheritedObjectType -AutoSize
```

<a id="ch41-screen-verify-35-03-a" name="ch41-screen-verify-35-03-a"></a>

![画面41-12a OU の［委任］タブ（Link GPOs）](../images/captures/VERIFY-41-03-a.png)

**画面41-12a**　OU の［委任］タブ（Link GPOs）

<a id="ch41-screen-verify-35-03-b" name="ch41-screen-verify-35-03-b"></a>

![画面41-12b OU の下のリンクから開いた GPO の［委任］タブ](../images/captures/VERIFY-41-03-b.png)

**画面41-12b**　OU の下のリンクから開いた GPO の［委任］タブ

<a id="ch41-screen-verify-35-03-c" name="ch41-screen-verify-35-03-c"></a>

![画面41-12c OU に付いた LinkAdmins の ACE](../images/captures/VERIFY-41-03-c.png)

**画面41-12c**　OU に付いた LinkAdmins の ACE

[画面41-12d](#ch41-screen-verify-35-03-d)に対応する、GPO 本体側のアクセス許可一覧を表示するコマンドは次のとおりです。

```powershell
Get-GPPermission -Name 'Branch Workstation Settings' -All |
    Select-Object @{n='Trustee';e={$_.Trustee.Name}}, @{n='Type';e={$_.Trustee.SidType}}, Permission |
    Format-Table -AutoSize
```

<a id="ch41-screen-verify-35-03-d" name="ch41-screen-verify-35-03-d"></a>

![画面41-12d Get-GPPermission で読む GPO のアクセス許可](../images/captures/VERIFY-41-03-d.png)

**画面41-12d**　Get-GPPermission で読む GPO のアクセス許可

OU で `LinkAdmins`（`alice` が所属）に「Manage Group Policy links」を委任し、その OU にリンクした GPO `Branch Workstation Settings` で `GpoEditors`（`bob` が所属）に編集の権限を与えてから、グループポリシーの管理（`gpmc.msc`）と PowerShell で両方の権限を確認すると、[画面41-12a](#ch41-screen-verify-35-03-a)〜[画面41-12d](#ch41-screen-verify-35-03-d)のようになります。

**[画面41-12a](#ch41-screen-verify-35-03-a)**は、対象 OU の［委任］（Delegation）タブです。

Permission の欄は `Link GPOs` で、一覧は次のとおりです。

| Name | Applies To | Setting | Inherited |
| --- | --- | --- | --- |
| Administrators | This container and all child containers | Allow | Yes |
| Domain Admins (LAB\Domain Admins) | This container only | Allow | No |
| Enterprise Admins (LAB\Enterprise Admins) | This container and all child containers | Allow | Yes |
| LinkAdmins (LAB\LinkAdmins) | This container and all child containers | Allow | No |
| SYSTEM | This container only | Allow | No |

`LinkAdmins` は「このコンテナーとすべての子コンテナー」なので、下位の OU にもリンクできます。

**[画面41-12b](#ch41-screen-verify-35-03-b)**は、OU の下に表示される `Branch Workstation Settings` のリンクを選び、GPO の［委任］タブを開いた画面です。

| Name | Allowed Permissions | Inherited |
| --- | --- | --- |
| Authenticated Users | Read (from Security Filtering) | No |
| Domain Admins (LAB\Domain Admins) | Edit settings, delete, modify security | No |
| Enterprise Admins (LAB\Enterprise Admins) | Edit settings, delete, modify security | No |
| ENTERPRISE DOMAIN CONTROLLERS | Read | No |
| GpoEditors (LAB\GpoEditors) | Edit settings | No |
| SYSTEM | Edit settings, delete, modify security | No |

`LinkAdmins` はこのタブの一覧にありません。

**[画面41-12c](#ch41-screen-verify-35-03-c)**は、`Get-Acl` で読んだ OU の ACE です。

| コマンド | 写っている値 |
| --- | --- |
| `Get-Acl` | `LAB\LinkAdmins` の ACE が 2つ。どちらも `ReadProperty, WriteProperty`、`InheritanceType` は `All`、ObjectType は `f30e3bbf-…` と `f30e3bbe-…`、InheritedObjectType はすべて 0 |
| `dsacls` | `Allow LAB\LinkAdmins` の `SPECIAL ACCESS for gPLink` と `SPECIAL ACCESS for gPOptions`（どちらも次の行は `WRITE PROPERTY`）が 2回ずつ（計 4組） |

ObjectType の `f30e3bbf-…` は `gPOptions`、`f30e3bbe-…` は `gPLink` に当たります[[17]](#ch41-ref-17)[[18]](#ch41-ref-18)。`dsacls` で 2回ずつ出るのは、`InheritanceType` が `All` の ACE が OU 自身に適用される ACE であると同時に子へ継承される ACE でもあり[[16]](#ch41-ref-16)、`dsacls` が両方の一覧に表示するためです（[画面41-10b](#ch41-screen-verify-35-02-b)の `HelpDesk` の ACE が `Descendents` で 1回しか出ないのと比べると分かります）。

**[画面41-12d](#ch41-screen-verify-35-03-d)**は、`Get-GPPermission -Name 'Branch Workstation Settings' -All` の結果です。

| Trustee | [画面41-12d](#ch41-screen-verify-35-03-d)（`Permission`） | [画面41-12b](#ch41-screen-verify-35-03-b)（`Allowed Permissions`） |
| --- | --- | --- |
| Authenticated Users | `GpoApply` | Read (from Security Filtering) |
| GpoEditors | `GpoEdit` | Edit settings |
| Domain Admins | `GpoEditDeleteModifySecurity` | Edit settings, delete, modify security |
| Enterprise Admins | `GpoEditDeleteModifySecurity` | Edit settings, delete, modify security |
| SYSTEM | `GpoEditDeleteModifySecurity` | Edit settings, delete, modify security |
| ENTERPRISE DOMAIN CONTROLLERS | `GpoRead` | Read |

画面41-12b の `Read (from Security Filtering)` は Read と Apply Group Policy の組で[[21]](#ch41-ref-21)、画面41-12d の `GpoApply` と同じものです（GPMC と PowerShell で名前が違うだけです）。

リンクの委任は OU の ACL に、内容の編集は GPO 自身の ACL に記録され、互いの画面には現れません。

<a id="ch41-observe-gpo-link-vs-edit" name="ch41-observe-gpo-link-vs-edit"></a>

#### 4.4.2 OU への gPLink 権限と GPO 本体の編集権限が別オブジェクトで管理されることを確認する

> [!WARNING]
> 検証用の子 OU・テスト用グループ・一時 GPO を作成して `gPLink`・`gPOptions` の権限付与を行い、最後に一時 GPO・グループ・検証用子 OU を削除します（Domain Admins または GPO 作成権限＋対象 OU 管理権限が必要です）。既存の業務 GPO は削除しないでください。

ドメインコントローラー上で、検証用 OU に特定グループ（`LinkDelegate`）へのリンク管理属性の読み書き権限（`RPWP;gPLink` および `RPWP;gPOptions`）を付与した状態を作り、OU 側の ACL を変更しても `CN=Policies` 配下にある GPO 本体側のアクセス許可一覧（`Get-GPPermission`）にはそのグループの編集権限が加わらないことを確認します（仕組みは[2.5節](#ch41-gpo-delegation)）。

```powershell
$base = (Get-ADOrganizationalUnit -Filter "Name -eq 'Tests'").DistinguishedName
New-ADOrganizationalUnit -Name 'GpoLinkTest' -Path $base -ProtectedFromAccidentalDeletion:$false
$ou = "OU=GpoLinkTest,$base"
New-ADGroup -Name 'LinkDelegate' -GroupScope Global -Path $ou
New-GPO -Name 'TestLinkOnlyGpo' | Out-Null
try {
    dsacls $ou /G 'AD\LinkDelegate:RPWP;gPLink' 'AD\LinkDelegate:RPWP;gPOptions' | Select-String 'completed'
    Get-GPPermission -Name 'TestLinkOnlyGpo' -All |
        Select-Object @{N='Trustee';E={$_.Trustee.Name}}, Permission | Format-Table -AutoSize
} finally {
    Remove-GPO -Name 'TestLinkOnlyGpo' -ErrorAction SilentlyContinue
    Remove-ADGroup 'LinkDelegate' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit $ou -Recursive -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch41-screen-verify-35-07" name="ch41-screen-verify-35-07"></a>

![画面41-13 一時 OU の gPLink 委任と CN=Policies 側 GPO の Get-GPPermission 一覧](../images/captures/VERIFY-41-07.png)

**画面41-13**　一時 OU の gPLink 委任と CN=Policies 側 GPO の Get-GPPermission 一覧

[画面41-13](#ch41-screen-verify-35-07)に写っている値は次のとおりです。

| 項目 | 写っている値 |
| --- | --- |
| `dsacls` の出力 | `The command completed successfully` |
| `Get-GPPermission -All` の Trustee と Permission | 5行。`Authenticated Users` が `GpoApply`、`Domain Admins`・`Enterprise Admins`・`SYSTEM` が `GpoEditDeleteModifySecurity`、`ENTERPRISE DOMAIN CONTROLLERS` が `GpoRead`。`LinkDelegate` の行はない |

OU 側へ `gPLink`・`gPOptions` の権限を追加しても、GPO 本体の許可は既定の 5エントリのままです。OU のリンク管理委任と GPO 本体の編集権限が別々のオブジェクトで管理されていることが確認できます。

<a id="ch41-observe-protected-inheritance" name="ch41-observe-protected-inheritance"></a>

### 4.5 保護されたアカウントの継承とアクセス許可を確認する

同じ OU 内でも、通常のアカウントと[保護されたアカウント](#ch41-protected-inheritance)では、親からの ACE の有無と、委任先に許可される操作が異なります。

<a id="ch41-screen-verify-35-04-a-section" name="ch41-screen-verify-35-04-a-section"></a>

#### 4.5.1 SDProp 実行後の通常アカウントと保護アカウントの ACE・有効なアクセスを比較する

> [!WARNING]
> テスト用ユーザー `prot01` を保護対象グループ（`Print Operators`）に追加し、PDC エミュレーターの rootDSE で `RunProtectAdminGroupsTask` を即時実行します（Domain Admins 権限が必要です）。保護グループから外した後も `adminCount = 1` と継承無効化が残るため、専用の検証用アカウントだけで実施し、確認後はテスト用アカウントを削除してください。

ドメインコントローラー上で、通常ユーザー `norm01` と保護グループ所属ユーザー `prot01` の SDProp 実行後の `adminCount`・ACE・有効なアクセスを比較します（[2.6節](#ch41-protected-inheritance)）。対象は[4.3.1節](#ch41-screen-verify-35-02-a-section)で `HelpDesk` へパスワードリセットと `pwdLastSet` 読み書きを委任した `OU=Tests` です（単独で試す場合は `dsacls "\\dc01.ad.example.com\OU=Tests,DC=ad,DC=example,DC=com" /I:S /G 'AD\HelpDesk:CA;Reset Password;user' 'AD\HelpDesk:RPWP;pwdLastSet;user'` を先に実行してください）。

```powershell
$r = [ADSI]'LDAP://dc01.ad.example.com/RootDSE'
$r.Put('RunProtectAdminGroupsTask', 1)
$r.SetInfo()
Start-Sleep -Seconds 20
Get-ADUser -LDAPFilter '(|(cn=norm01)(cn=prot01))' -Server 'dc01.ad.example.com' -Properties adminCount | Format-Table Name, adminCount
```

<a id="ch41-screen-verify-35-04-a" name="ch41-screen-verify-35-04-a"></a>

![画面41-14a SDProp を実行した後の adminCount](../images/captures/VERIFY-41-04-a.png)

**画面41-14a**　SDProp を実行した後の adminCount

[画面41-14b](#ch41-screen-verify-35-04-b)に対応する、`norm01` と `prot01` の ACL から `HelpDesk` を含む行を抜き出すコマンドは次のとおりです。

```powershell
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
'--- norm01'; dsacls "\\dc01.ad.example.com\CN=norm01,$ou" | Select-String 'HelpDesk' -Context 0,1
'--- prot01'; dsacls "\\dc01.ad.example.com\CN=prot01,$ou" | Select-String 'HelpDesk' -Context 0,1
```

<a id="ch41-screen-verify-35-04-b" name="ch41-screen-verify-35-04-b"></a>

![画面41-14b norm01 と prot01 に付いた HelpDesk の ACE](../images/captures/VERIFY-41-04-b.png)

**画面41-14b**　norm01 と prot01 に付いた HelpDesk の ACE

<a id="ch41-screen-verify-35-04-c" name="ch41-screen-verify-35-04-c"></a>

![画面41-14c norm01 に対する alice の有効なアクセス](../images/captures/VERIFY-41-04-c.png)

**画面41-14c**　norm01 に対する alice の有効なアクセス

<a id="ch41-screen-verify-35-04-d" name="ch41-screen-verify-35-04-d"></a>

![画面41-14d prot01 に対する alice の有効なアクセス](../images/captures/VERIFY-41-04-d.png)

**画面41-14d**　prot01 に対する alice の有効なアクセス

Print Operators は保護対象のグループです[[3]](#ch41-ref-3)。SDProp は、PDC エミュレーターを持つ DC の [rootDSE](../GLOSSARY.md#term-rootdse) に `RunProtectAdminGroupsTask` を1で書き込むと、すぐに動きます（定期の実行には影響しません）[[3]](#ch41-ref-3)。`HelpDesk` に `user` の Reset Password を委任した OU に、通常のユーザー `norm01` と保護グループの Print Operators に加えたユーザー `prot01` を置き、SDProp を実行してから 2人を比べると、[画面41-14a](#ch41-screen-verify-35-04-a)〜[画面41-14d](#ch41-screen-verify-35-04-d)のようになります（`alice` は `HelpDesk` のメンバーです）。

| 画面 | 対象 | 写っている値 |
| --- | --- | --- |
| [画面41-14a](#ch41-screen-verify-35-04-a) | `norm01`、`prot01` | SDProp 実行後の `adminCount`。`norm01` は空、`prot01` は `1` |
| [画面41-14b](#ch41-screen-verify-35-04-b) | `norm01` | `dsacls` の出力のうち `HelpDesk` を含む行。`Allow LAB\HelpDesk   SPECIAL ACCESS for pwdLastSet`（次の行が `WRITE PROPERTY`）と `Allow LAB\HelpDesk   Reset Password` があり、どちらにも `<Inherited from parent>` が付く |
| [画面41-14b](#ch41-screen-verify-35-04-b) | `prot01` | `HelpDesk` を含む行がない |
| [画面41-14c](#ch41-screen-verify-35-04-c) | `norm01` | `alice` を指定した［有効なアクセス］で、`Reset password` と `Change password` が許可 |
| [画面41-14d](#ch41-screen-verify-35-04-d) | `prot01` | `alice` を指定した［有効なアクセス］で、`Reset password` が拒否（Access limited by は `Object permissions`）、`Change password` が許可 |

SDProp が `prot01` の ACL を AdminSDHolder のものに置き換え、継承を無効にしたので、OU から継承していた `HelpDesk` の ACE がなくなりました。`Change password` がどちらでも許可なのは、Everyone と SELF に Change Password を許す ACE があるためで[[15]](#ch41-ref-15)、今のパスワードを知らなければ使えない操作です（[2.3.1節](#ch41-task-rights-d77266e)）。`prot01` でも許可なので、保護後の ACL にも同じ許可があると読み取れます。

同じ委任 OU の配下でも、継承の保護（継承ブロック）の有無や SDProp による保護の前後で、委任の適用結果は次のように変わります（通常ユーザーへ個別に継承ブロックを試すときは `$acl.SetAccessRuleProtection($true, $false)` で遮断、`$acl.SetAccessRuleProtection($false, $false)` で元へ戻せます）。

| 対象アカウントの継承状態 | `AreAccessRulesProtected` | `HelpDesk` の継承 ACE | `alice` の `Reset password` 判定 |
| --- | --- | --- | --- |
| **通常ユーザー（継承オン：`norm01`）** | `False` | あり（[画面41-14b](#ch41-screen-verify-35-04-b)） | **許可**（[画面41-14c](#ch41-screen-verify-35-04-c)） |
| **保護アカウント／継承ブロック（継承オフ：`prot01`）** | `True`（`adminCount = 1`） | なし（SDProp が AdminSDHolder 基準へ上書き） | **拒否**（[画面41-14d](#ch41-screen-verify-35-04-d)） |

<a id="ch41-screen-verify-41-16-section" name="ch41-screen-verify-41-16-section"></a>

#### 4.5.2 委任 ACE の適用範囲（user 限定・最小権限）と SDProp 実行前後の成否変化を確認する

[2.3.1節](#ch41-task-rights-d77266e)の最小権限と[2.6節](#ch41-protected-inheritance)の SDProp による保護の切り替わりを、委任先アカウントの実操作で確かめます。試験用 OU に `User-Force-Change-Password`（`00299570-246d-11d0-a768-00aa006e0529`）を子孫の `user` クラス（`bf967aba-0de6-11d0-a285-00aa003049e2`）限定で付与し、通常ユーザー・コンピューター・未委任属性に対する結果と、保護グループ（`Account Operators`）追加直後の SDProp 実行前後での成否の反転を連続して確認します。

> [!WARNING]
> 試験用 OU への委任 ACE 追加、検証用ユーザーの `Account Operators` 追加、および PDC エミュレーターでの `runProtectAdminGroupsTask` 即時実行を行います（Domain Admins 権限が必要です）。保護グループから外した後も `adminCount = 1` と継承無効化は残るため、専用の検証用アカウントで実行し、末尾で保護グループ所属と委任 ACE を片付けてください。

```powershell
Import-Module ActiveDirectory
$dc = 'dc01.ad.example.com'
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
$hdCred = Get-Credential 'AD\alice' # 委任先アカウントの資格情報
$sid = (Get-ADUser 'alice' -Server $dc).SID
$rp  = [guid]'00299570-246d-11d0-a768-00aa006e0529' # User-Force-Change-Password
$usr = [guid]'bf967aba-0de6-11d0-a285-00aa003049e2' # user クラス
$pw  = { ConvertTo-SecureString ('Aa1!' + (New-Guid).Guid.Replace('-','').Substring(0,16)) -AsPlainText -Force }
$tryOp = {
    param($label, $sb)
    try { & $sb; '{0,-42} SUCCEEDED' -f $label }
    catch { '{0,-42} DENIED  ({1})' -f $label, $_.Exception.Message }
}

# [1] OU に子孫の user オブジェクト限定の Reset Password 委任 ACE を追加する
$acl = Get-Acl "AD:\$ou"
$ace = New-Object DirectoryServices.ActiveDirectoryAccessRule $sid, 'ExtendedRight', 'Allow', $rp, 'Descendents', $usr
$acl.AddAccessRule($ace)
Set-Acl "AD:\$ou" $acl
(Get-Acl "AD:\$ou").Access | Where-Object IdentityReference -like '*alice' |
    Select-Object IdentityReference, ActiveDirectoryRights, ObjectType, InheritedObjectType, InheritanceType | Format-List

try {
    # [2] 委任先アカウントによる対象クラス・権限範囲の検証
    & $tryOp 'reset password of user norm01'     { Set-ADAccountPassword 'norm01'  -Reset -NewPassword (& $pw) -Credential $hdCred -Server $dc -ErrorAction Stop }
    & $tryOp 'reset password of computer comp01' { Set-ADAccountPassword 'comp01$' -Reset -NewPassword (& $pw) -Credential $hdCred -Server $dc -ErrorAction Stop }
    & $tryOp 'write description of user norm01'  { Set-ADUser 'norm01' -Description 'x' -Credential $hdCred -Server $dc -ErrorAction Stop }

    # [3] 検証用ユーザーを保護グループへ追加した直後（SDProp 実行前）
    Add-ADGroupMember 'Account Operators' 'target01' -Server $dc
    & $tryOp 'reset target01 BEFORE SDProp' { Set-ADAccountPassword 'target01' -Reset -NewPassword (& $pw) -Credential $hdCred -Server $dc -ErrorAction Stop }

    # [4] PDC エミュレーターで SDProp を即時実行した直後
    $r = [ADSI]"LDAP://$dc/RootDSE"
    $r.Put('runProtectAdminGroupsTask', 1); $r.SetInfo()
    Start-Sleep -Seconds 15
    Get-ADUser 'target01' -Properties adminCount -Server $dc | Select-Object Name, adminCount
    'inheritance disabled: ' + (Get-Acl "AD:\$((Get-ADUser 'target01' -Server $dc).DistinguishedName)").AreAccessRulesProtected
    & $tryOp 'reset target01 AFTER SDProp' { Set-ADAccountPassword 'target01' -Reset -NewPassword (& $pw) -Credential $hdCred -Server $dc -ErrorAction Stop }
} finally {
    # [5] 保護グループ所属と委任 ACE を片付ける
    Remove-ADGroupMember 'Account Operators' 'target01' -Server $dc -Confirm:$false -ErrorAction SilentlyContinue
    $acl = Get-Acl "AD:\$ou"; $acl.RemoveAccessRule($ace) | Out-Null; Set-Acl "AD:\$ou" $acl
    (Get-Acl "AD:\$ou").Access | Where-Object IdentityReference -like '*alice' | Measure-Object |
        ForEach-Object { 'delegation ACEs left: ' + $_.Count }
}
```

<a id="ch41-screen-verify-41-16" name="ch41-screen-verify-41-16"></a>

![画面41-15 Reset Password 委任の user クラス限定・最小権限と SDProp 実行前後の成否変化](../images/captures/VERIFY-41-16.png)

**画面41-15**　Reset Password 委任の user クラス限定・最小権限と SDProp 実行前後の成否変化

[画面41-15](#ch41-screen-verify-41-16)は、`InheritedObjectType` によるクラス限定、`ObjectType` による最小権限、および保護グループ追加直後と SDProp 実行後の境界を 1つの連続出力で示しています。

| 段階 | 画面の表示（赤枠箇所を含む） | 読み方 |
| --- | --- | --- |
| `[1]` 委任 ACE の登録 | `ActiveDirectoryRights : ExtendedRight`、`ObjectType : 00299570-246d-11d0-a768-00aa006e0529`<br>1つ目の赤枠：`InheritedObjectType : bf967aba-0de6-11d0-a285-00aa003049e2`、`InheritanceType : Descendents` | `User-Force-Change-Password` 拡張権利を、子孫の `user` クラスだけへ継承する ACE を OU へ追加した状態 |
| `[2]` 適用範囲と最小権限の検証 | 2つ目の赤枠：<br>・`reset password of user u-norm` → `SUCCEEDED`<br>・`reset password of computer test-pc01` → `DENIED  (Access is denied)`<br>・`write description of user u-norm` → `DENIED  (Insufficient access rights to perform the operation)` | 同じ OU 内でも `InheritedObjectType` が `user` 限定のため `computer` は拒否され、`Reset Password` だけを委任したため別属性（`description`）の書き込みも拒否される |
| `[3]` 保護グループ追加直後（SDProp 前） | 3つ目の赤枠：`reset u-prot BEFORE SDProp` → `SUCCEEDED` | `Account Operators` へ追加した直後はまだ SDProp が動いていないため、OU から継承している委任 ACE が適用され、リセットが成功する |
| `[4]` SDProp 即時実行後 | 4つ目の赤枠：`u-prot` の `adminCount` が `1`、直下に `inheritance disabled: True`<br>5つ目の赤枠：`reset u-prot AFTER SDProp` → `DENIED  (Access is denied)` | PDC エミュレーターで `runProtectAdminGroupsTask` を実行すると、`AdminSDHolder` の ACL が適用されて継承が無効化され、同じリセットコマンドが即座に拒否へ反転する |
| `[5]` 片付け | `delegation ACEs left: 0` | 委任 ACE と保護グループ所属を取り除いた状態。保護グループから外しても `adminCount = 1` と継承無効化は自動で戻らないため、保護対象から外したアカウントを通常運用へ戻す場合は明示的な復旧手順が必要 |

<a id="ch41-verification-revocation" name="ch41-verification-revocation"></a>

### 4.6 委任が適用される範囲と撤回後の状態を確認する

委任を本番で維持するときの確認の対象は、導入前の差分記録、OU 移動・グループ撤回後に残る経路、AD 複製の収束です。

<a id="ch41-verification-revocation-a78f3b2" name="ch41-verification-revocation-a78f3b2"></a>

#### 4.6.1 委任の範囲と OU 移動・撤回後の有効なアクセス

> [!WARNING]
> 検証用ユーザー `target01` を別の OU へ移動して継承 ACE の変化を確かめます（移動元 OU の Delete Child（または対象自身の DELETE）、移動先 OU の Create Child、対象の `cn` と `name` の書き込み（[2.3.3節](#ch41-task-rights-feb7f64)）、または Domain Admins の権限が必要です）。本番アカウントを無断で移動すると適用 GPO と委任範囲が変わるため、必ず検証用ユーザーで試し、確認後は元の OU へ戻すか削除してください。

委任の導入から撤回までを、次の10の手順で進めます（構成要素と継承の仕組みは[2.2節](#ch41-delegation-components)と[2.6節](#ch41-protected-inheritance)）。

1. **要件化**：業務タスクを Create／Read／Write／Reset／Delete／Move／Link に分け、対象クラスと禁止対象を列挙します。
2. **境界分析**：対象が認証・グループ・GPO・DC・公開鍵基盤（PKI）・バックアップ・仮想化基盤を通じて上位権限へつながるかを調べます。
3. **ロール設計**：許可先グループ、グループ管理者、承認者、期限、管理端末を決めます。
4. **既存 ACL 取得**：Owner、保護フラグ、アクセスマスク、GUID、委任の重複を控え、先に評価される明示 ACE と継承 ACE を分けて記録します[[5]](#ch41-ref-5)。
5. **試験環境適用**：全スコープへ一括適用せず、まず試験環境でウィザードまたは管理 API を使って必要な ACE だけを作成します。
6. **差分検証**：想定した ACE だけが追加され、既存の[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）・Owner・保護状態が失われていないことを確かめます（[画面41-10b](#ch41-screen-verify-35-02-b)の比較がその例です）。
7. **正負試験**：許可したタスクが成功し、スコープ外・他属性・DACL 変更・特権ユーザーへの操作が拒否されることを試します。
8. **収束確認**：使用した DC と AD 複製の状態を記録し、別の DC でも同じ結果になることを確認します。
9. **監査と定期棚卸し**：グループメンバーシップ、ACL、GPO リンク、管理タスクのログを継続的に点検します。
10. **撤回**：ロールメンバーシップと不要な ACE の双方を整理し、入れ子の経路や既存セッションが残っていないかを確認します。

<a id="ch41-screen-verify-35-05-a" name="ch41-screen-verify-35-05-a"></a>

![画面41-16a target01 に対する alice の有効なアクセス（一覧の先頭）](../images/captures/VERIFY-41-05-a.png)

**画面41-16a**　target01 に対する alice の有効なアクセス（一覧の先頭）

<a id="ch41-screen-verify-35-05-b" name="ch41-screen-verify-35-05-b"></a>

![画面41-16b 同じ一覧の Write Description の行](../images/captures/VERIFY-41-05-b.png)

**画面41-16b**　同じ一覧の Write Description の行

<a id="ch41-screen-verify-35-05-c" name="ch41-screen-verify-35-05-c"></a>

![画面41-16c コンピューター comp01 に対する有効なアクセス](../images/captures/VERIFY-41-05-c.png)

**画面41-16c**　コンピューター comp01 に対する有効なアクセス

[画面41-16d](#ch41-screen-verify-35-05-d)では、委任のない別 OU へ移動した後の識別名と、移動先での［有効なアクセス］を並べて比べています。移動と識別名確認のコマンドは次のとおりです。

```powershell
$u = Get-ADUser 'target01'
Move-ADObject -Identity $u.DistinguishedName -TargetPath 'OU=Other-Users,OU=Tests,DC=ad,DC=example,DC=com'
Get-ADUser 'target01' | Select-Object DistinguishedName

# 有効なアクセスを確認したら、後の節で参照できるよう元の OU=Tests へ戻す
Move-ADObject -Identity (Get-ADUser 'target01').DistinguishedName -TargetPath 'OU=Tests,DC=ad,DC=example,DC=com'
```

<a id="ch41-screen-verify-35-05-d" name="ch41-screen-verify-35-05-d"></a>

![画面41-16d target01 を ACE のない OU へ移した後の有効なアクセス（左は移動のコマンドと移動後の DN）](../images/captures/VERIFY-41-05-d.png)

**画面41-16d**　target01 を ACE のない OU へ移した後の有効なアクセス（左は移動のコマンドと移動後の DN）

手順7の正負試験の前に、委任先のメンバーに許される範囲を見積もるには、対象オブジェクトの［セキュリティの詳細設定］（Advanced Security Settings）にある［有効なアクセス］（Effective Access）タブで委任先ユーザーを指定します。`HelpDesk` に Reset Password を委任した OU の中のユーザー `target01` とコンピューター `comp01`、および `HelpDesk` の ACE がない別の OU へ移した `target01` について、`alice`（`HD-Contractors` 経由で `HelpDesk` に所属するメンバー）を指定した結果が[画面41-16a](#ch41-screen-verify-35-05-a)〜[画面41-16d](#ch41-screen-verify-35-05-d)です。

[画面41-16a](#ch41-screen-verify-35-05-a)〜[画面41-16d](#ch41-screen-verify-35-05-d)に写っている値は次のとおりです。

| 画面 | 対象 | 写っている値 |
| --- | --- | --- |
| [画面41-16a](#ch41-screen-verify-35-05-a) | `target01` | `Reset password` と `Change password` が許可。`Write all properties` と `Write account restrictions` が拒否（Access limited by は `Object permissions`）。`Read` で始まる行は許可 |
| [画面41-16b](#ch41-screen-verify-35-05-b) | `target01` | `Write Description` が拒否（`Object permissions`） |
| [画面41-16c](#ch41-screen-verify-35-05-c) | `comp01` | `Reset password` が拒否（`Object permissions`）、`Change password` が許可 |
| [画面41-16d](#ch41-screen-verify-35-05-d) | 移動後の `target01` | 左は `Move-ADObject` のあとの DN が `CN=target01,OU=Other-Users,…`。右は `Reset password` が拒否、`Change password` が許可 |

[画面41-16a](#ch41-screen-verify-35-05-a)で許可されている拡張権利のうち、委任に由来するのは `Reset password` です。`Change password` は既定の ACE による許可です（次の段落）。ここからは画面ではなく ACE の説明です。`Write account restrictions` は個々の属性ではなくプロパティセット Account Restrictions への書き込みを表し、`pwdLastSet` のほか `userAccountControl` や `accountExpires` などが含まれます[[12]](#ch41-ref-12)。委任で書けるように ACE で与えた属性は `pwdLastSet` だけなので、セット全体の行は拒否となり、アカウントの無効化に必要な `userAccountControl` の書き込みはこの委任では拒否されます（[第39章 2.6.1節](39-permissions.md#ch39-ad-permissions-2183290)）。`comp01` で拒否になるのは、ACE の InheritedObjectType が user クラスの GUID であり、継承はその GUID に一致するクラスにだけ起きるためです[[13]](#ch41-ref-13)（computer は user の下位クラスですが[[14]](#ch41-ref-14)対象外になります）。

[画面41-16d](#ch41-screen-verify-35-05-d)は、移動によって親が変わり、継承していた ACE が外れた実例です（2.6節）。`Change password` が常に許可なのは Everyone と SELF への既定の ACE によるもので[[15]](#ch41-ref-15)（computer クラスの既定のセキュリティ記述子にも Everyone への Change Password があります[[14]](#ch41-ref-14)）、`HelpDesk` の委任とは独立した許可です。このタブは ACL とグループ所属から計算した見込みを示すものであり、実際の成否は委任先のアカウントで操作を実行して確かめます（手順7）。

撤回時は個人をグループから外しただけで完了しません。権限は ACE に記録された SID ごとに評価されるため、1つのグループから外しても別の経路が残っていれば操作を続けられます。残る経路には、別のグループ、直接の ACE、所有者、入れ子のメンバーシップ、JEA エンドポイント、サービスアカウント、アプリケーション内部のロールが挙げられます。また、[3.1節](#ch41-privileged-management)のとおり、既存のセッションはすぐには失効しません。ACE を削除しても、そのグループが別のスコープの ACE で使われていれば、メンバーはその権限を保ちます。対象タスクへ到達する全経路を、管理記録と突き合わせて確かめます。グループから外した後も対象タスクへ到達し得る経路を[図41-11](#figure-41-administrative-delegation-10)に示します。

<a id="figure-41-administrative-delegation-10" name="figure-41-administrative-delegation-10"></a>

![図41-11 撤回後に残る操作の経路](../images/41-administrative-delegation-10.png)

**図41-11**　撤回後に残る操作の経路

[図41-11](#figure-41-administrative-delegation-10)のとおり、対象タスクへ至る経路は 1つではありません。個人を 1つの業務ロールグループから外してその経路を閉じても、別のグループ、直接の ACE、所有者、入れ子のメンバーシップ、JEA エンドポイント、サービスアカウント、アプリケーション内部のロールという 7つの経路のいずれかが残っていれば操作は継続できます。加えて、既存のセッションはすぐには失効しない場合がある点も併せて確認します。

<a id="ch41-delegation-diagnosis" name="ch41-delegation-diagnosis"></a>

### 4.7 委任された操作が失敗する箇所を確認する

「アクセス拒否」は、認証、接続、ACL、保護、パスワードポリシーのどこで止まっても同じように見えます（権利の分解と管理経路は[2.3節](#ch41-task-rights)と[3.3節](#ch41-delegation-diagnosis-e7c1387)）。まずドメインコントローラー上で、実行したタスク、対象の DN、使用した DC、実際の主体、要求した権利、対象のクラスや属性を、ログと突き合わせてから調べます。

```powershell
Import-Module ActiveDirectory
$targetDn = 'CN=target01,OU=Tests,DC=ad,DC=example,DC=com' # 調査対象の識別名に置き換える
Get-ADObject -Identity $targetDn -Server 'dc01.ad.example.com' -Properties adminCount, ntSecurityDescriptor |
    Select-Object DistinguishedName, ObjectClass, adminCount
(Get-Acl "AD:\$targetDn").AreAccessRulesProtected
```

パスワードリセットの失敗は、ディレクトリの権限不足、アカウントの保護、接続・認証、パスワードポリシー、更新後の制約のどれが原因かで、直し方が変わります。対象の属性を書いた成功ログと、最終的な業務操作の成功は同じではありません。たとえば、Reset Password の権利と `pwdLastSet` の書き込みは別の ACE なので（[2.3.1節](#ch41-task-rights-d77266e)）、パスワードのリセットは成功しても `pwdLastSet` の書き込みが拒否されれば、「次回ログオン時に変更」は付きません。

委任でよく見る症状ごとに、先に見る点と避けたい安易な対処は次のとおりです。

|症状|主な観測点|避ける対処|
|---|---|---|
|OU 配下の一部だけ失敗|保護されたオブジェクト、クラス GUID、継承の保護、明示 Deny|OU Full Control 追加|
|作成はできるが管理できない|親の Create と子の Write/Reset、初期の Owner/ACL|全属性 Write と Write DAC の追加|
|グループメンバーシップ変更で拒否|対象グループのメンバー権、特権保護、スコープ|Domain Admins 常設参加|
|コンピューターの再参加だけが失敗|既存アカウントの作成者・所有者と、KB5020276 の条件（エラー「An account with the same name exists in Active Directory. Re-using the account was blocked by security policy.」）[[7]](#ch41-ref-7)[[25]](#ch41-ref-25)|無検証の所有者置換|
|直後だけ DC ごとに違う|委任変更の複製、接続 DC、トークン更新|全 DC 再起動|
|ロールを外したが続けて操作可能|既存のトークン・チケット・セッション、別のグループや ACE|即時失効を前提に放置|
|ACL が戻る|SDProp、通常親継承、管理製品|保護機構の無効化|

SACL とディレクトリサービスの監査（Directory Service 監査）は、ACL・メンバーシップ・属性変更などを観測します。すべての属性読み取りの成功監査を全ドメインへ広げるとログ量が増えるので、対象、操作、主体を絞ります。ログを取得する権利と、ログを改ざんできる権利は、別の主体に与えます。ロールグループ、AdminSDHolder、GPO リンクの変更は、1回の変更で多くのアカウントやコンピューターの権限が一度に変わるので、監査の対象にします。

<a id="ch41-summary" name="ch41-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| AD の管理権限委任と Kerberos 委任は何が違うか | 管理権限委任は OU などの DACL で AD オブジェクトの操作権限を与える仕組みであり、Kerberos 委任はサービスが利用者の代わりに後続サービスへ認証する仕組みです | [2.1 管理委任とは何か](#ch41-delegation-scope) |
| `user` クラスに限定した OU 委任が `inetOrgPerson` や `computer` に届かないのはなぜか | AD DS の ACE 継承は、子オブジェクトの構造クラスの `schemaIDGUID` が `InheritedObjectType` の GUID と一致したときにだけ有効化されるためです | [2.2 委任に関わる構成要素](#ch41-delegation-components) |
| パスワードリセットとコンピューター再参加はどの権利へ分解されるか | パスワードリセットと次回変更強制には `Reset Password` 拡張権利と `pwdLastSet` 書き込みの組が要ります。既存コンピューターの再参加には作成者・所有者や再利用許可リストの条件も加わります | [2.3 業務タスクを最小の権利へ分解する](#ch41-task-rights) |
| 制御の委任ウィザードが OU に何を作ったかをどう確かめるか | ウィザード実行前後の `dsacls` 差分と `Get-Acl` の `ObjectType`・`InheritedObjectType`・`InheritanceType` を記録して照合します | [2.4 制御の委任ウィザードが行うこと](#ch41-delegation-wizard) |
| GPO のリンク権限と設定の編集権限を別々に委任できるのはなぜか | リンクの権限はリンク先 OU の `gPLink`・`gPOptions` 属性への書き込みであるのに対し、編集の権限は GPO 本体（GPC と GPT）の ACL で別に管理されるためです | [2.5 GPO の権限と OU の委任の関係](#ch41-gpo-delegation) |
| 保護されたアカウントに OU の通常委任が届かないのはなぜか | PDC エミュレーター上の SDProp が AdminSDHolder の ACL で対象を上書きして DACL 継承を無効化するためです | [2.6 OU の継承と保護されたアカウント](#ch41-protected-inheritance) |
| 委任グループから外した後も操作が続くときに調べる経路は何か | 既存のトークン・チケットに加え、入れ子グループ、直接の ACE、所有者、JEA エンドポイント、サービスアカウントなどの別経路を確認します | [2.7 グループベースの委任を設計する](#ch41-role-groups)、[4.6 委任が適用される範囲と撤回後の状態を確認する](#ch41-verification-revocation) |
| 時間制限付きグループメンバーシップ（PAM の TTL）はスクリプト除去と何が違うか | TTL 付きメンバーシップでは、KDC が発行する Kerberos TGT の有効期間もメンバーシップの残り時間に合わせて短縮されます | [3.1 PAW、JIT、JEA との関係](#ch41-privileged-management) |

<a id="ch41-related" name="ch41-related"></a>

関係する章は次のとおりです。

- 委任の ACE を構成する `ObjectType`・`InheritedObjectType`・継承フラグと AdminSDHolder：[第38章](38-security-descriptors-acls.md#ch38-overview)
- 要求した操作を許可または拒否する実効アクセスの判定順序：[第39章](39-permissions.md#ch39-overview)
- サービスが利用者の代わりに認証する Kerberos 委任：[第31章 2.12節](31-kerberos.md#ch31-delegation-basics)
- ユーザー、コンピューター、グループと保護アカウント：[第34章](34-security-principals.md#ch34-overview)
- グループポリシーの取得、優先順位、GPMC の管理権限：[第42章](42-core-group-policy.md#ch42-overview)、[第43章 2.4節](43-gpmc.md#ch43-management-rights)
- PAW、JIT、JEA：[第60章](60-privileged-access.md#ch60-overview)
- LAPS の読み取り権限の委任：[第61章](61-windows-laps.md#ch61-overview)
- 症状からの横断的な診断：[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)

<a id="ch41-references" name="ch41-references"></a>

## 参考資料

- [1] <a id="ch41-ref-1" name="ch41-ref-1"></a>Chapter 2: How Delegation Works in Active Directory（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc773317(v=ws.10)
- [2] <a id="ch41-ref-2" name="ch41-ref-2"></a>Delegation of Control in AD DS on Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/delegation-control-wizard
- [3] <a id="ch41-ref-3" name="ch41-ref-3"></a>Appendix C: Protected Accounts and Groups。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/appendix-c--protected-accounts-and-groups-in-active-directory
- [4] <a id="ch41-ref-4" name="ch41-ref-4"></a>Special Identity Groups（Owner Rights など）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-special-identities-groups
- [5] <a id="ch41-ref-5" name="ch41-ref-5"></a>Order of ACEs in a DACL。https://learn.microsoft.com/en-us/windows/win32/secauthz/order-of-aces-in-a-dacl
- [6] <a id="ch41-ref-6" name="ch41-ref-6"></a>Securing privileged access: Enterprise access model。https://learn.microsoft.com/en-us/security/privileged-access-workstations/privileged-access-access-model
- [7] <a id="ch41-ref-7" name="ch41-ref-7"></a>KB5020276: Netjoin domain join hardening changes（account reuse 確認先）。https://support.microsoft.com/en-us/servicing/os/windows/2022/10/kb5020276-netjoin-domain-join-hardening-changes
- [8] <a id="ch41-ref-8" name="ch41-ref-8"></a>Service overview and network port requirements（LDAP、ADWS など）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [9] <a id="ch41-ref-9" name="ch41-ref-9"></a>Overview of Just Enough Administration（endpoint による最小 task）。https://learn.microsoft.com/en-us/powershell/scripting/security/remoting/jea/overview
- [10] <a id="ch41-ref-10" name="ch41-ref-10"></a>User-Force-Change-Password extended right。https://learn.microsoft.com/en-us/windows/win32/adschema/r-user-force-change-password
- [11] <a id="ch41-ref-11" name="ch41-ref-11"></a>Pwd-Last-Set attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-pwdlastset
- [12] <a id="ch41-ref-12" name="ch41-ref-12"></a>User-Account-Restrictions property set。https://learn.microsoft.com/en-us/windows/win32/adschema/r-user-account-restrictions
- [13] <a id="ch41-ref-13" name="ch41-ref-13"></a>ACE Inheritance Rules。https://learn.microsoft.com/en-us/windows/win32/secauthz/ace-inheritance-rules
- [14] <a id="ch41-ref-14" name="ch41-ref-14"></a>Computer class。https://learn.microsoft.com/en-us/windows/win32/adschema/c-computer
- [15] <a id="ch41-ref-15" name="ch41-ref-15"></a>Modifying User Cannot Change Password (LDAP Provider)。https://learn.microsoft.com/en-us/windows/win32/adsi/modifying-user-cannot-change-password-ldap-provider
- [16] <a id="ch41-ref-16" name="ch41-ref-16"></a>Access Control Inheritance。https://learn.microsoft.com/en-us/windows/win32/ad/access-control-inheritance
- [17] <a id="ch41-ref-17" name="ch41-ref-17"></a>GP-Link attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-gplink
- [18] <a id="ch41-ref-18" name="ch41-ref-18"></a>GP-Options attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-gpoptions
- [19] <a id="ch41-ref-19" name="ch41-ref-19"></a>Group Policy Management Console。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-management-console
- [20] <a id="ch41-ref-20" name="ch41-ref-20"></a>Group Policy processing。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-processing
- [21] <a id="ch41-ref-21" name="ch41-ref-21"></a>Can't apply user Group Policy settings if computer objects don't have GPO Read permissions。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/cannot-apply-user-gpo-when-computer-objects-dont-have-read-permissions
- [22] <a id="ch41-ref-22" name="ch41-ref-22"></a>"Permissions for this GPO in the SYSVOL folder are inconsistent with those in Active Directory" message when you run GPMC。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/permissions-this-gpo-inconsistent
- [23] <a id="ch41-ref-23" name="ch41-ref-23"></a>What's new in Windows Server 2016（Privileged access management）。https://learn.microsoft.com/en-us/windows-server/get-started/whats-new-in-windows-server-2016
- [24] <a id="ch41-ref-24" name="ch41-ref-24"></a>Active Directory domain join permissions。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/active-directory-domain-join-permissions
- [25] <a id="ch41-ref-25" name="ch41-ref-25"></a>Failure when you use an existing computer account to join a domain。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/failure-when-you-use-an-existing-computer-account-to-join-a-domain
- [26] <a id="ch41-ref-26" name="ch41-ref-26"></a>Token-Groups attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-tokengroups
- [27] <a id="ch41-ref-27" name="ch41-ref-27"></a>Default limit to number of workstations a user can join to the domain（クォータと委任された作成権）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/default-workstation-numbers-join-domain
- [28] <a id="ch41-ref-28" name="ch41-ref-28"></a>Reviewing OU Design Concepts（OU 階層 10段以内の推奨）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/reviewing-ou-design-concepts
- [29] <a id="ch41-ref-29" name="ch41-ref-29"></a>Active Directory Domain Services maximum limits and scalability（OU 名 64文字・単純バインド DN 255文字の上限）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/active-directory-domain-services-maximum-limits
- [30] <a id="ch41-ref-30" name="ch41-ref-30"></a>Appendix I: Creating Management Accounts for Protected Accounts and Groups in Active Directory。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/component-updates/appendix-i--creating-management-accounts-for-protected-accounts-and-groups-in-active-directory
- [31] <a id="ch41-ref-31" name="ch41-ref-31"></a>Identifying the Deployment Project Participants（サービス管理者とデータ管理者）。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/identifying-the-deployment-project-participants
- [32] <a id="ch41-ref-32" name="ch41-ref-32"></a>Using the Organizational Domain Forest Model（ドメイン単位のサービス管理）。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/using-the-organizational-domain-forest-model
- [33] <a id="ch41-ref-33" name="ch41-ref-33"></a>Naming Contexts and Directory Partitions。https://learn.microsoft.com/windows/win32/ad/naming-contexts-and-partitions
- [34] <a id="ch41-ref-34" name="ch41-ref-34"></a>Define roles for Privileged Access Management（MIM の特権アクセス管理の資料。Domain Admins の機能）。https://learn.microsoft.com/microsoft-identity-manager/pam/defining-roles-for-pam
- [35] <a id="ch41-ref-35" name="ch41-ref-35"></a>Delegating Administration by Using OU Objects。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/delegating-administration-by-using-ou-objects
- [36] <a id="ch41-ref-36" name="ch41-ref-36"></a>Access Control and Object Deletion。https://learn.microsoft.com/windows/win32/ad/access-control-and-object-deletion
- [37] <a id="ch41-ref-37" name="ch41-ref-37"></a>Allow log on locally - security policy setting（DC は Default Domain Controllers GPO を共有）。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/allow-log-on-locally
- [38] <a id="ch41-ref-38" name="ch41-ref-38"></a>Take ownership of files or other objects。https://learn.microsoft.com/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/take-ownership-of-files-or-other-objects
- [39] <a id="ch41-ref-39" name="ch41-ref-39"></a>Redirect the users and computers containers in Active Directory domains。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/redirect-users-computers-containers
- [40] <a id="ch41-ref-40" name="ch41-ref-40"></a>Control Access Rights (AD DS)。https://learn.microsoft.com/windows/win32/ad/control-access-rights
- [41] <a id="ch41-ref-41" name="ch41-ref-41"></a>Access Control and Write Operations。https://learn.microsoft.com/windows/win32/ad/access-control-and-write-operations
- [42] <a id="ch41-ref-42" name="ch41-ref-42"></a>Access Control and Object Creation。https://learn.microsoft.com/windows/win32/ad/access-control-and-object-creation
- [43] <a id="ch41-ref-43" name="ch41-ref-43"></a>KB5008383—Active Directory permissions updates (CVE-2021-42291)。https://support.microsoft.com/topic/kb5008383-active-directory-permissions-updates-cve-2021-42291-536d5555-ffba-4248-a60e-d6cbc849cde1
- [44] <a id="ch41-ref-44" name="ch41-ref-44"></a>Add-ADGroupMember。https://learn.microsoft.com/powershell/module/activedirectory/add-adgroupmember

[前の章：第40章](40-claims-compound-auth-dac.md)｜[目次](../README.md#章一覧)｜[次の章：第42章](42-core-group-policy.md)
