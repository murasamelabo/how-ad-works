# アクセス許可と実効アクセスの仕組み

[前の章：第38章](38-security-descriptors-acls.md)｜[目次](../README.md#章一覧)｜[次の章：第40章](40-claims-compound-auth-dac.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 です。Windows Server 2016、2019、2022 に共通するアクセス制御も扱います。

<a id="ch39-key-points" name="ch39-key-points"></a>

**この章のキーポイント**

- Windows は、対象オブジェクトの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）に置くアクセス許可と、コンピューターのローカルポリシーに置く特権・ログオン権を分離しています。これにより、ファイル・共有・Active Directory（AD）のオブジェクト・レジストリ・サービスそれぞれの操作粒度に合わせて権限を絞り込めます。
- 同じ「読み取り」「書き込み」でも、具体的な権利ビットの意味は対象の種類によって異なります。Server Message Block（SMB）共有経由のファイル操作では、共有と NTFS の双方で許可が必要です。
- ファイルや Active Directory（AD）のオブジェクトを削除できるかは、対象自身の `DELETE` だけでなく、親コンテナーに `Delete Child` があるかにもよります。
- [実効アクセス](../GLOSSARY.md#term-effective-access)は、実際に使われるトークン、対象、要求操作、経路をそろえて確かめます。許可を変えても、開いたままのハンドルや既存のセッションには変更前の権限が残ります。

**目次**

- [1. 概要：アクセス許可と実効アクセスとは何か](#ch39-overview)
  - [1.1 アクセス許可と実効アクセスとは何か](#ch39-overview-563bf23)
  - [1.2 許可・特権・ログオン権に分けて判定するメリット](#ch39-overview-199834c)
  - [1.3 区別が必要になる課題](#ch39-overview-challenges)
  - [1.4 全体像](#ch39-overview-f30df04)
- [2. 基本：アクセス許可と実効アクセスを成り立たせる仕組み](#ch39-basics)
  - [2.1 認証と認可、許可と特権](#ch39-authentication-authorization)
  - [2.2 要求マスクと型固有の権利](#ch39-object-rights)
  - [2.3 ACE の順序と実効アクセス](#ch39-effective-access)
  - [2.4 NTFS のファイルとフォルダー](#ch39-ntfs-permissions)
  - [2.5 SMB 共有と NTFS の二層の許可](#ch39-smb-ntfs-access)
  - [2.6 AD DS のオブジェクトと属性のアクセス許可](#ch39-ad-permissions)
  - [2.7 特権とアクセス許可の関係](#ch39-privileges)
  - [2.8 状態の確認に使う値とコマンド](#ch39-observations)
- [3. 詳細：レジストリ・サービスの許可と既定値](#ch39-details)
  - [3.1 レジストリの許可](#ch39-registry-permissions)
  - [3.2 Windows サービスの許可](#ch39-service-permissions)
  - [3.3 Windows Server 2025 での状態と歴史的背景](#ch39-version-history)
  - [3.4 設定値・既定値・上限の一覧](#ch39-settings-limits)
- [4. 実機で確かめる：アクセス許可と実効アクセスの動作](#ch39-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch39-ho-tools)
  - [4.2 グループ所属による有効なアクセスの違いを確認する](#ch39-observe-object-rights)
  - [4.3 NTFS の許可を確認する](#ch39-observe-ntfs-permissions)
  - [4.4 SMB 共有と NTFS の重なりを確認する](#ch39-observe-smb-ntfs-access)
  - [4.5 AD DS で委任した属性と操作を確認する](#ch39-observe-ad-permissions)
  - [4.6 特権とアクセス許可の違いを確認する](#ch39-observe-privileges)
  - [4.7 レジストリキーの ACL を確認する](#ch39-observe-registry-permissions)
  - [4.8 サービスと SCM のセキュリティ記述子を確認する](#ch39-observe-service-permissions)
  - [4.9 実効アクセスを検証する順序を確認する](#ch39-access-verification)
- [まとめ](#ch39-summary)
- [参考資料](#ch39-references)

<a id="ch39-overview" name="ch39-overview"></a>

## 1. 概要：アクセス許可と実効アクセスとは何か

<a id="ch39-overview-563bf23" name="ch39-overview-563bf23"></a>

### 1.1 アクセス許可と実効アクセスとは何か

セキュリティ記述子と ACL の評価規則（[第38章](38-security-descriptors-acls.md#ch38-ace-evaluation)）のうえで、ファイル、SMB 共有、[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）オブジェクト、レジストリ、サービスなどのリソースごとに定められる個々の操作の権利がアクセス許可です[[1]](#ch39-ref-1)。ある主体が実際にその操作を行えるかの最終結果が実効アクセスです[[11]](#ch39-ref-11)。

アクセス許可と実効アクセスの主な特徴は次のとおりです[[1]](#ch39-ref-1)[[12]](#ch39-ref-12)[[13]](#ch39-ref-13)[[14]](#ch39-ref-14)。

| 特徴 | 内容 |
| --- | --- |
| 許可・特権・ログオン権の分離 | 対象ごとの操作の権利は対象の[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）に、システム操作の特権とログオン可否は各コンピューターのローカルセキュリティポリシーに置く |
| リソースの型ごとに展開される要求マスク | `GENERIC_READ` や `GENERIC_WRITE` は共通名だが、ファイル・サービス・AD オブジェクトごとに異なる型固有ビットへ展開される |
| 経路に応じた複数の許可の層 | SMB 共有経由では共有許可と NTFS 許可の両方、サービス操作ではサービスコントロールマネージャー（SCM）とサービス本体の両方の許可を満たす必要がある |
| トークン・ハンドル単位の確定 | 許可の評価は対象を開く時点で行われてハンドルへ対応付けられ、グループ所属や DACL を後から変えても既存セッションや開いたハンドルへは遡らない |

アクセス許可と実効アクセスの仕組みは対象を開く時点で要求マスクの全ビットをすべての認可層で判定しますが、単一の ACL 表示だけで最終的な操作成否を確定させたり既存ハンドルの権限を即座に失効させたりするものではありません[[1]](#ch39-ref-1)[[13]](#ch39-ref-13)[[21]](#ch39-ref-21)[[26]](#ch39-ref-26)。

| 保証すること | 保証しないこと |
| --- | --- |
| 対象を開く時点で、要求マスクの全ビットが該当するすべての認可層で許可された場合にのみハンドルを発行すること | 単一の画面や ACL 表示だけを見て、SMB 共有・強制整合性制御（MIC）・暗号化ファイルシステム（EFS）・認証条件を含む最終的な操作成否が確定すること |
| バックアップ特権が、トークン保有・有効化・バックアップ用の開き方（`FILE_FLAG_BACKUP_SEMANTICS`）の3条件を満たしたときにだけ ACL を越えて読み取れること | DACL から許可を外したりグループから除いたりした瞬間に、すでに開いているハンドルや既存セッションの操作が止まること |
| AD DS では、属性ごとのグローバル一意識別子（GUID）や拡張権利により、管理タスクごとに最小限の操作の権利だけを委任できること | ファイルや AD オブジェクト自身の `DELETE` を拒否すれば、親コンテナーの `Delete Child` があっても削除を防げること |

アクセス許可と実効アクセスの仕組みは、次の作業で必要になります。

- 運用：サーバー上では書き込めるのに SMB 共有経由では拒否される原因や、削除権限がないはずのファイルが消せる原因を切り分ける
- セキュリティ：AD の単一属性委任とプロパティセット委任の境界、サービス再起動権限と構成変更・バイナリ書き換えの分離、特権の乱用防止を設計する
- 移行：OS 世代による SMB 署名・ゲスト拒否・認証レート制限や `adprep /domainprep` で追加された既定の[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）の影響を確認する

<a id="ch39-overview-199834c" name="ch39-overview-199834c"></a>

### 1.2 許可・特権・ログオン権に分けて判定するメリット

アクセス許可・特権・ログオン権を分離し、リソースの型ごとに固有の権利ビットと複数の許可の層を設ける構成は、次の要件を満たします[[1]](#ch39-ref-1)[[9]](#ch39-ref-9)[[12]](#ch39-ref-12)[[14]](#ch39-ref-14)。

- ファイル、ディレクトリ属性、レジストリキー、Windows サービスといったまったく異なるリソースを、単一の 32ビットアクセスマスクと共通のアクセスチェック基盤で一貫して扱えること
- バックアップや所有権取得のように個別 ACL を越える必要があるシステム操作を、通常のオブジェクト許可と混ぜずにコンピューター単位で制御できること
- ネットワーク共有、ディレクトリ階層、サービス管理などの境界ごとに、過大な管理者権限を与えずに最小権限の委任を実現できること

すべてのリソースに共通の「読み取り／書き込み」フラグだけを持たせる方式では、AD のパスワードリセットと属性更新、サービスの開始停止と構成変更、ファイルの削除と子の削除を区別できません。32ビットのアクセスマスクを汎用（Generic）・標準（Standard）・型固有（Object-specific）の3層へ分ける構成では、共通の評価機構のままリソース固有の操作を区別できます[[10]](#ch39-ref-10)[[12]](#ch39-ref-12)。AD DS ではさらに、GUID によって属性・プロパティセット・拡張権利の単位まで指定できます[[23]](#ch39-ref-23)。

SMB 共有と NTFS を2つの許可の層に分ける構成では、ファイルシステム固有の細かい保護と、ネットワーク公開時の公開範囲を独立に管理できます。特権は、所有しているだけでは ACL を越えて動きません。プロセスが特権を明示的に有効化し、対応する API フラグで呼び出したときにだけ、例外として働きます[[1]](#ch39-ref-1)[[20]](#ch39-ref-20)。

<a id="ch39-overview-challenges" name="ch39-overview-challenges"></a>

### 1.3 区別が必要になる課題

この設計では、次の点を区別して扱う必要があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 認証・許可・特権・ログオン権の区別 | 設定する場所と働く範囲が異なる4つの概念を混同せず設計・切り分けする | 認証と認可、許可・特権・ログオン権の分離（[2.1節](#ch39-authentication-authorization)） |
| 要求マスクと型固有ビットの対応 | 同じ「読み取り／書き込み」表示の裏にある型ごとの権利と、要求マスク・クライアントトークン（ユーザー・デバイスクレームを含む）・セキュリティ記述子（共有許可と NTFS／AD DACL）の各入力を正確に読む | 要求マスクの展開と型固有の権利（[2.2節](#ch39-object-rights)） |
| ACE の順序と評価の確定 | 明示・継承と Deny・Allow の評価順を踏まえ、許可と拒否の根拠を追う | ACE の正規順序と残余ビット評価（[2.3節](#ch39-effective-access)） |
| NTFS の削除・所有者・DACL 外の制約 | 親の `Delete Child`、トラバース特権、`CREATOR OWNER`、EFS などの条件を漏れなく扱う | NTFS の基本・詳細許可と削除の2経路（[2.4節](#ch39-ntfs-permissions)） |
| 共有と NTFS の二重評価と経路差 | ローカル操作と SMB 経由の差、MIC の先行評価、既存セッションの維持を整理する | SMB 共有と NTFS の二層の許可（[2.5節](#ch39-smb-ntfs-access)） |
| AD DS の細粒度な操作と親子関係 | 単一属性・プロパティセット・拡張権利・親の `Delete Child`・保護対象を区別する | AD DS のオブジェクト・属性・拡張権利の許可（[2.6節](#ch39-ad-permissions)） |
| ACL を越える特権の成立条件 | 特権が働く3条件を押さえ、通常操作の拒否と特権操作の成功を切り分ける | 特権とアクセス許可の関係（[2.7節](#ch39-privileges)） |

<a id="ch39-overview-f30df04" name="ch39-overview-f30df04"></a>

### 1.4 全体像

アクセス許可・特権・ログオン権それぞれの設定場所と働きを[図39-1](#figure-39-permissions-04)に示します。

<a id="figure-39-permissions-04" name="figure-39-permissions-04"></a>

![図39-1 許可・特権・ログオン権の置き場所](../images/39-permissions-04.png)

**図39-1**　許可・特権・ログオン権の置き場所

[図39-1](#figure-39-permissions-04)のとおり、アクセス許可は対象オブジェクトの DACL に置かれ、特権とログオン権は各コンピューターのローカルセキュリティポリシーに置かれます。特権はログオン時に[アクセストークン](../GLOSSARY.md#term-access-token)へ入り、プロセスが有効にして API で使うときに働き、ログオン権はそのコンピューターへのログオン自体を許可または拒否します。3つは互いに独立しており、どれか1つを与えてもほかの2つの権利は得られません。

<a id="ch39-basics" name="ch39-basics"></a>

## 2. 基本：アクセス許可と実効アクセスを成り立たせる仕組み

<a id="ch39-authentication-authorization" name="ch39-authentication-authorization"></a>

### 2.1 認証と認可、許可と特権

認証は「誰として接続したか」を確定します。認可は「その主体にこの対象のこの操作を許すか」を判断します。権限設計ではさらに、対象オブジェクトに付くアクセス許可、コンピューターのポリシーによりトークンへ与えられる特権（privilege）、ログオンを許可・拒否するログオン権（logon right）を分けます。たとえば、AD ユーザーのパスワードが正しければ認証は成功しますが、そのユーザーがサービスを停止できるかどうかは、サービスの DACL で別に決まります。

アクセス許可はセキュリティ記述子の DACL の ACE に記録されます。たとえばファイルの Read Data、サービスの Start、ユーザーオブジェクトの Reset Password がこれにあたります。特権は SeBackupPrivilege、SeRestorePrivilege、SeTakeOwnershipPrivilege など、一定の操作を行うための特別な権利です。ログオン権は、ネットワーク、対話型、バッチ、サービスなどのログオンを許可または拒否する条件で、対象ファイルの DACL とは別です[[1]](#ch39-ref-1)。3つの設定場所と働く場面の関係は、[図39-1](#figure-39-permissions-04)のとおりです。

コンピューター A の Backup Operators に所属しても、別サーバー B で同じ特権を持つとは限りません。ユーザー権利（特権とログオン権）は各コンピューターのローカルセキュリティポリシーに置かれます。特権はそのコンピューターでのログオン時にトークンへ入り、ログオン権はログオンの種類ごとの許可・拒否条件として評価されるからです（[第37章 2.4.2節](37-access-tokens.md#ch37-logon-token-6cfd8d2)）。

[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）で中央から設定しても、有効になるのは設定が適用された対象コンピューターだけです。一方、AD の[組織単位](../GLOSSARY.md#term-ou)（OU）への Write Property の委任は、AD のオブジェクトの DACL に書かれます。設定する場所も、働く範囲も違うので、片方を与えてももう片方は得られません。[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）の OS へのログオン権は、AD の委任とは別に与えます。

許可しない操作は通常、暗黙に拒否します。拒否 ACE を作ることは「権利を与えない」より強い例外設計であり、許可された大きい集合の一部を明示的に排除したい場合に使います。Domain Users へ広い Deny を作ると、そのグループに含まれる管理者も拒否されることがあります。最小権限の出発点は Deny の追加ではなく、必要な主体に必要な操作だけを Allow することです。

<a id="ch39-observe-local-user-rights" name="ch39-observe-local-user-rights"></a>

#### 2.1.1 ローカルセキュリティポリシーの特権とログオン権の表示

ローカルセキュリティポリシーに記録されている特権とログオン権の[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）割り当ては、クライアント端末上の昇格した PowerShell（ローカル管理者権限）で `secedit /export /areas USER_RIGHTS` を実行すると表示できます（出力用の一時フォルダー `$env:TEMP\UserRightsExport` は、作成したら末尾で削除してください）。

```powershell
$dir = "$env:TEMP\UserRightsExport"
New-Item -ItemType Directory -Force $dir | Out-Null
secedit /export /areas USER_RIGHTS /cfg "$dir\rights.inf" /quiet
Get-Content "$dir\rights.inf" |
    Select-String 'SeInteractiveLogonRight|SeNetworkLogonRight|SeRemoteInteractiveLogonRight|SeBackupPrivilege|SeDebugPrivilege'
Remove-Item $dir -Recurse -Force
```

<a id="ch39-screen-verify-34-10" name="ch39-screen-verify-34-10"></a>

![画面39-1 クライアント端末で secedit /export した USER_RIGHTS の抜粋](../images/captures/VERIFY-39-10.png)

**画面39-1**　クライアント端末で secedit /export した USER_RIGHTS の抜粋

[画面39-1](#ch39-screen-verify-34-10)では、`SeNetworkLogonRight` に `*S-1-1-0`（Everyone）・`*S-1-5-32-544`（Administrators）・`*S-1-5-32-545`（Users）・`*S-1-5-32-551`（Backup Operators）、`SeBackupPrivilege` に `544` と `551`、`SeDebugPrivilege` に `544` のみ、`SeRemoteInteractiveLogonRight` に `544` と `*S-1-5-32-555`（Remote Desktop Users）が割り当てられています。[図39-1](#figure-39-permissions-04)のとおり、特権とログオン権は各オブジェクトの DACL ではなく各コンピューターのローカルポリシーに記録されていることが分かります。ローカルポリシーの割り当ては、その端末へのログオン時に評価されます。このうち特権はアクセストークンに格納されます。

さらに詳しく：[2.7 特権とアクセス許可の関係](#ch39-privileges)、[3.4 設定値・既定値・上限の一覧](#ch39-settings-limits)

<a id="ch39-object-rights" name="ch39-object-rights"></a>

### 2.2 要求マスクと型固有の権利

アプリケーションは対象を開くとき、欲しい権利をアクセスマスク（権利をビットで表した指定）で要求します。DACL は、そのビットに対する許可と拒否を表します。GENERIC_READ、GENERIC_WRITE、GENERIC_EXECUTE、GENERIC_ALL は全オブジェクト共通の名前ですが、具体的な権利への対応付けは型によって異なります。たとえばファイルの GENERIC_READ は、READ_CONTROL、SYNCHRONIZE、FILE_READ_DATA、FILE_READ_EA、FILE_READ_ATTRIBUTES に対応付けられます[[12]](#ch39-ref-12)[[13]](#ch39-ref-13)。サービスの GENERIC_READ は、READ_CONTROL、SERVICE_QUERY_CONFIG、SERVICE_QUERY_STATUS、SERVICE_INTERROGATE、SERVICE_ENUMERATE_DEPENDENTS に対応付けられます[[14]](#ch39-ref-14)。同じ名前でも中身は型ごとに違うので、「Write」という表示だけを比べて、ファイルと AD 属性を同じ権限とみなしてはなりません。ファイル、サービス、AD オブジェクトで GENERIC_READ がどのように展開されるかを[図39-2](#figure-39-permissions-03)で比較します。

<a id="figure-39-permissions-03" name="figure-39-permissions-03"></a>

![図39-2 アクセスマスクの汎用・標準・型固有の権利](../images/39-permissions-03.png)

**図39-2**　アクセスマスクの汎用・標準・型固有の権利

[図39-2](#figure-39-permissions-03)で比べると、同じ GENERIC_READ でも対象の型によって対応付けられる具体的な権利が異なります。標準の権利としてはいずれも READ_CONTROL を含みますが、型固有の権利はファイル・サービス・AD オブジェクトそれぞれで別々の内容になります。そのため、GUI 上の「読み取り」という同じ表示だけを見て、異なるオブジェクト間で同じ操作が許可されると判断しないでください。

標準アクセス権には DELETE、READ_CONTROL、WRITE_DAC、WRITE_OWNER、SYNCHRONIZE などがあります[[9]](#ch39-ref-9)。READ_CONTROL は所有者、プライマリグループ、DACL を読む権利で、[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）は含みません[[9]](#ch39-ref-9)。SACL を読み書きするには ACCESS_SYSTEM_SECURITY を要求する必要があり、これには呼び出し側が SE_SECURITY_NAME（Manage auditing and security log）の特権を持つことが条件になります[[10]](#ch39-ref-10)。WRITE_DAC は DACL を変更する権利、WRITE_OWNER は所有者を変更する権利です。データの Read/Write だけ許可しても、管理ツールが WRITE_DAC まで要求すると失敗します。要求したビットが1つでも許可されなければ、開く操作全体が失敗するからです（[2.3節](#ch39-effective-access)）。そのため、管理ツールの要求範囲と業務操作を照らし合わせる必要があります。

アクセス許可を与えるときは、表示名だけでなく、次のどの種類の権利かを確かめてください。

| 権利の種類 | 例 | 与える前に確認すること |
| --- | --- | --- |
| Generic | GENERIC_READ / GENERIC_ALL | 対象型で具体的にどのビットへ展開されるか |
| Standard | DELETE / WRITE_DAC / WRITE_OWNER | 内容操作だけでなく権限変更・所有者変更まで含むか |
| Object-specific | FILE_READ_DATA / KEY_SET_VALUE / SERVICE_START | 何の対象を、どの API が扱うか |
| AD DS specific | READ_PROP / WRITE_PROP / CREATE_CHILD / CONTROL_ACCESS | GUID、クラス、プロパティセット、拡張権利 |
| Special request | MAXIMUM_ALLOWED / ACCESS_SYSTEM_SECURITY | MAXIMUM_ALLOWED は、呼び出し側に許される限りのアクセス権で開くよう求める指定で、ACE には書けない[[11]](#ch39-ref-11)。ACCESS_SYSTEM_SECURITY は、DACL ではなく SE_SECURITY_NAME 特権で制御される[[10]](#ch39-ref-10) |

「実効アクセス」は1つの固定したユーザー属性ではありません。**主体の現在のトークン × 対象 × 要求操作 × 認証/ログオン条件 × 追加ポリシー**の結果です。グループに追加しても、既存のセッションのトークンは変わりません。グループから除いても、開いているハンドルは使い続けられます。実効アクセスを左右する5つの入力と、グループ変更時の注意点を[図39-3](#figure-39-permissions-05)に示します。

<a id="figure-39-permissions-05" name="figure-39-permissions-05"></a>

![図39-3 実効アクセスを決める5つの入力](../images/39-permissions-05.png)

**図39-3**　実効アクセスを決める5つの入力

[図39-3](#figure-39-permissions-05)が示すように、実効アクセスはトークン・対象・要求操作に加えて、認証やログオンの条件、さらには MIC や条件付き ACE などの追加ポリシーを合わせた結果として決まります。設定の一部を見ただけでは実効アクセスを断定できません。

さらに詳しく：[3.1 レジストリの許可](#ch39-registry-permissions)、[3.2 Windows サービスの許可](#ch39-service-permissions)

実機で確かめる：[4.2.1 グループ追加前後の有効なアクセス（Effective Access）を比較する](#ch39-screen-verify-34-01-a-section)

<a id="ch39-effective-access" name="ch39-effective-access"></a>

### 2.3 ACE の順序と実効アクセス

ビットを指定して開く通常の要求（MAXIMUM_ALLOWED などを除く）に対する DACL の評価では、要求したビットのうち許可されていないものを残余として追跡し、すべて許可されれば成功、拒否 ACE に当たれば失敗、最後まで残れば暗黙の拒否になります（ACE の正規順序と具体例は[第38章 2.4節](38-security-descriptors-acls.md#ch38-ace-evaluation)）[[2]](#ch39-ref-2)。強制整合性制御（MIC）は DACL より先に評価されます（[第38章 2.5節](38-security-descriptors-acls.md#ch38-mandatory-integrity)）[[4]](#ch39-ref-4)。所有者の暗黙の権利は、Owner Rights（`S-1-3-4`）の ACE で制限できます[[3]](#ch39-ref-3)。AD DS にはこれとは別に、CVE-2021-42291 で導入された `BlockOwnerImplicitRights`（`dSHeuristics` 第29文字）があり、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）の Modify 操作や記述子を明示した Add 操作で所有者の暗黙の権利を使わないよう強制できます（[第38章 2.3.3節](38-security-descriptors-acls.md#ch38-dacl-sacl-6ec0c89)・[3.3節](38-security-descriptors-acls.md#ch38-version-history)）[[7]](#ch39-ref-7)[[8]](#ch39-ref-8)。権限の差分を記録するときは、トラスティ（ACE が対象にする主体）の名前、Allow／Deny、ビットに加えて、明示か継承か、継承元の階層、実際の格納順を残します。

さらに詳しく：[3.3 Windows Server 2025 での状態と歴史的背景](#ch39-version-history)、[3.4 設定値・既定値・上限の一覧](#ch39-settings-limits)

実機で確かめる：[4.9 実効アクセスを検証する順序を確認する](#ch39-access-verification)、[4.9.1 許可変更と既存のハンドル](#ch39-access-verification-793e36a)、[第38章 2.3.4節](38-security-descriptors-acls.md#ch38-observe-dsheuristics-owner)

<a id="ch39-ntfs-permissions" name="ch39-ntfs-permissions"></a>

### 2.4 NTFS のファイルとフォルダー

NTFS のファイルとフォルダーでは、UI 上の基本アクセス許可が複数の詳細なアクセス許可（special permissions）の束に対応付けられ、対象オブジェクトの DACL で評価されます。

<a id="ch39-ntfs-permissions-fed564e" name="ch39-ntfs-permissions-fed564e"></a>

#### 2.4.1 基本のアクセス許可と詳細なアクセス許可

Full Control、Modify、Read & Execute、List Folder Contents、Read、Write は UI 上の集合名で、それぞれが複数の詳細なアクセス許可（special permissions）の束です。たとえば Modify は通常、内容を読み書き・削除する権利を含みますが、DACL 変更や所有者変更まで含む Full Control とは異なります。Write を与えたからファイルを削除できるとは限りません。Read & Execute と List Folder Contents は似たビットを持つ場合も、ファイル/フォルダーへの適用と継承範囲が異なります[[1]](#ch39-ref-1)。

同じビットが、ファイルでは内容の書き込み、フォルダーではファイルの作成、のように別の操作になります。

| special right | ファイル上の意味 | フォルダー上の意味 |
| --- | --- | --- |
| Read Data / List Directory | 内容を読む | 子の名前を列挙する |
| Write Data / Add File | 内容を書き換える | 新しいファイルを作る |
| Append Data / Add Subdirectory | 末尾へ追加する | 子フォルダーを作る |
| Execute / Traverse | 実行する | 経路上のフォルダーを通過する |
| Read / Write Attributes | 属性を読む/変える | フォルダー属性を読む/変える |
| Read / Write Extended Attributes | 拡張属性を扱う | 拡張属性を扱う |
| Delete | 当該ファイルを削除 | 当該フォルダーを削除 |
| Delete Child | 通常ファイルには適用しない | 配下の子を削除する権利 |
| Read Control / Write DAC / Write Owner | 記述子・DACL・Owner の操作 | 記述子・DACL・Owner の操作 |

Traverse の許可は、対象ファイルのデータの読み取りを意味しません。経路の途中を通れること、フォルダー名を一覧できること、既知のパスの対象を開けること、内容を読めることは別の操作です。既定ではすべての利用者が、通過チェック（traverse checking）を省略する特権（Bypass traverse checking、SeChangeNotifyPrivilege）を持ちます[[29]](#ch39-ref-29)。そのため、途中のフォルダーの Traverse の許可はふつう確かめられず、FILE_TRAVERSE を強制するにはこの特権を利用者から外す必要があります。ただし、多くのプログラムは通過のエラーを正しく扱えないので、一般には推奨されません[[13]](#ch39-ref-13)。一方、最終的に開くファイルやフォルダーへのアクセスは、そのオブジェクトの ACL で決まります[[13]](#ch39-ref-13)。[第37章 画面37-2b](37-access-tokens.md#ch37-screen-verify-32-01-b) では、標準ユーザーのトークンにも SeChangeNotifyPrivilege が Enabled で入っています。

<a id="ch39-ntfs-permissions-46b06bf" name="ch39-ntfs-permissions-46b06bf"></a>

#### 2.4.2 削除の2つの判定

NTFS で子を削除する権利は、子自身の DELETE だけではありません。親フォルダーの Delete Subfolders and Files、すなわち Delete Child で削除可能になる場合があります[[1]](#ch39-ref-1)。したがって、子ファイルに Delete を与えなくても、親に広い削除権を持つ利用者は子ファイルを削除できます。削除できない構成にするには、親と子の双方、継承、管理者による権限変更まで評価します。削除が成立する2つの経路を[図39-4](#figure-39-permissions-06)に示します。実機での結果は[画面39-12a](#ch39-screen-verify-34-02-a)〜[画面39-12d](#ch39-screen-verify-34-02-d)で確認します。

<a id="figure-39-permissions-06" name="figure-39-permissions-06"></a>

![図39-4 ファイルを削除できる2つの権利](../images/39-permissions-06.png)

**図39-4**　ファイルを削除できる2つの権利

[図39-4](#figure-39-permissions-06)では、利用者が子ファイルを削除できる経路として「親フォルダーの Delete Child」と「子ファイル自身の DELETE」の2つがあり、どちらか一方が満たされれば削除が成立することを示しています。親フォルダーに Delete Child がある場合は、子ファイルに DELETE の明示拒否が設定されていても削除できます。

エディターは保存のときに一時ファイルを作り、元のファイルを削除して名前を変えることがあるので、Write Data だけを許すと保存に失敗します。そのため、業務で「編集できる」とされる要件は、作成、名前の変更、削除、属性の更新のどれが必要かに分けて確かめてください。

実機で確かめる：[4.3.1 親フォルダーの Delete Child 有無による子ファイル削除の成否を確認する](#ch39-screen-verify-34-02-a-section)

<a id="ch39-ntfs-permissions-cdf6858" name="ch39-ntfs-permissions-cdf6858"></a>

#### 2.4.3 所有権と提出フォルダー

CREATOR OWNER を継承 ACE に使うと、作成された子では、この ACE が作成者の具体的な SID に置き換わります[[3]](#ch39-ref-3)。提出フォルダーで利用者に親の Add File だけを与え、作成した自分のファイルを扱う権利を子へ与える例は、この応用です。ただし、新しいオブジェクトの所有者は作成したプロセスのトークンの既定の所有者になり、所有者は暗黙の WRITE_DAC を持つので、[[28]](#ch39-ref-28) 作成者は自分のファイルの DACL を変えて他人に読ませることもできます。これを防ぐには、Owner Rights の ACE で所有者の権利を限ります[[3]](#ch39-ref-3)。そのため、「他人は一覧できない」だけでは機密提出の要件を満たしません。ファイルの作成から所有者の暗黙の権利と Owner Rights による制限までの流れを[図39-5](#figure-39-permissions-13)に示します。

<a id="figure-39-permissions-13" name="figure-39-permissions-13"></a>

![図39-5 提出フォルダーで作られるファイルの所有者と権利](../images/39-permissions-13.png)

**図39-5**　提出フォルダーで作られるファイルの所有者と権利

[図39-5](#figure-39-permissions-13)のとおり、提出フォルダーに CREATOR OWNER の継承 ACE を設定しておくと、利用者が作成した子ファイルのセキュリティ記述子ではその ACE が作成者の SID に置き換わります。同時に、ファイルを作成した利用者が所有者になるため、暗黙の WRITE_DAC によって自分のファイルの DACL を書き換えることもできてしまいます。この暗黙の権利を制限するのが Owner Rights の ACE です。

架空の課題提出システムでは、次の条件を先に決めてください。

- 利用者が提出後にファイルの読み取り・更新・削除を行えるか。
- 他人のファイル名を推測されたときにアクセスをどう防ぐか。
- 同名ファイルの衝突、管理者の集計、ウイルス検査をどう扱うか。

必要ならアプリケーションが受領後に管理用保存領域へ移す方式を採り、ファイル DACL だけで業務上の「提出完了」を管理しません。

<a id="ch39-ntfs-permissions-9f13f76" name="ch39-ntfs-permissions-9f13f76"></a>

#### 2.4.4 EFS など DACL の外の条件

暗号化ファイルシステム（EFS）で暗号化したファイルは、DACL が読み取りを許可しても、必要な EFS 鍵または回復能力がなければ内容を復号できません[[1]](#ch39-ref-1)。所有権を取っても EFS の鍵は回復できません。BitLocker が保護するのはボリュームであり、ロックを解除したボリューム上では、ファイルへのアクセスは DACL で決まります。データの削除、閲覧、バックアップ、復号を別々の権限要件として扱います。

さらに詳しく：[3.4 設定値・既定値・上限の一覧](#ch39-settings-limits)

<a id="ch39-observe-bypass-traverse-checking" name="ch39-observe-bypass-traverse-checking"></a>

#### 2.4.5 SeChangeNotifyPrivilege と既知パス到達の表示

標準ユーザーにも既定で有効な `SeChangeNotifyPrivilege`（トラバースチェックのバイパス）により、親フォルダーの列挙権限がなくても既知のファイルパスへ到達できます。クライアント端末の PowerShell で `whoami /priv` と `Test-Path` を実行すると、この状態が表示されます。

```powershell
whoami /priv | Select-String -Pattern 'SeChangeNotifyPrivilege'
Test-Path 'C:\Windows\System32\drivers\etc\hosts'
```

<a id="ch39-screen-verify-34-16" name="ch39-screen-verify-34-16"></a>

![画面39-2 whoami /priv の SeChangeNotifyPrivilege 有効状態と既知パスの Test-Path 確認](../images/captures/VERIFY-39-16.png)

**画面39-2**　whoami /priv の SeChangeNotifyPrivilege 有効状態と既知パスの Test-Path 確認

[画面39-2](#ch39-screen-verify-34-16)では、`SeChangeNotifyPrivilege`（`Bypass traverse checking`）の状態が初期状態から `Enabled` であり、続く `Test-Path 'C:\Windows\System32\drivers\etc\hosts'` が `True` を返しています。途中フォルダーに一覧表示（List Folder）の許可がない構成であっても、この特権が有効な主体はフルパスを知っていれば最終対象の ACL 評価まで直接到達できます[[13]](#ch39-ref-13)。

<a id="ch39-observe-efs-service-cipher" name="ch39-observe-efs-service-cipher"></a>

#### 2.4.6 EFS サービス状態と cipher /c の表示

Encrypting File System（EFS）のサービス状態と対象ファイルの暗号化属性は、クライアント端末の PowerShell で `Get-Service EFS` と `cipher /c` を実行すると表示されます。

```powershell
Get-Service EFS | Format-Table Name, Status, StartType -AutoSize
cipher /c 'C:\Windows\System32\drivers\etc\hosts' | Select-Object -First 10
```

<a id="ch39-screen-verify-34-19" name="ch39-screen-verify-34-19"></a>

![画面39-3 EFS サービス状態と hosts ファイルに対する cipher /c 出力](../images/captures/VERIFY-39-19.png)

**画面39-3**　EFS サービス状態と hosts ファイルに対する cipher /c 出力

[画面39-3](#ch39-screen-verify-34-19)では、`EFS` サービスが `StartType : Manual`（オンデマンド起動）・`Status : Stopped` であり、`cipher /c` の出力には親ディレクトリの新規ファイルが暗号化されない旨と `U hosts`（`U` は非暗号化、`E` なら EFS 暗号化済み）が表示されています。DACL 上は Read が許可されていても、ここが `E`（暗号化済み）になっているファイルは対応する EFS 秘密鍵または回復エージェント鍵を持たない主体からは復号できないため、ACL 調査と併せて `cipher /c` で暗号化の有無を切り分けます。

<a id="ch39-observe-windows-temp-creator-owner" name="ch39-observe-windows-temp-creator-owner"></a>

#### 2.4.7 C:\Windows\Temp の CREATOR OWNER と Users 権限の表示

提出フォルダー型の代表的な既定構成である `C:\Windows\Temp` の ACL を `icacls` で表示すると、`CREATOR OWNER` と `BUILTIN\Users` に割り当てられた継承フラグと権利の組み合わせが表れます。

```powershell
icacls 'C:\Windows\Temp' | Select-Object -First 14
```

<a id="ch39-screen-verify-34-22" name="ch39-screen-verify-34-22"></a>

![画面39-4 icacls C:\Windows\Temp の出力（CREATOR OWNER・Users 権限）](../images/captures/VERIFY-39-22.png)

**画面39-4**　icacls C:\Windows\Temp の出力（CREATOR OWNER・Users 権限）

[画面39-4](#ch39-screen-verify-34-22)では、`BUILTIN\Users:(CI)(S,WD,AD,X)` によって一般ユーザーにファイル作成（`WD`）とサブフォルダー作成（`AD`）だけを許し（フォルダー内の一覧読み取り `RD` は含みません）、作成された子オブジェクトに対しては `CREATOR OWNER:(OI)(CI)(IO)(F)`（継承専用の Full Control）が作成者本人の SID へ置き換わる構成になっています。ただし `C:\Windows\Temp` には `Owner Rights`（`S-1-3-4`）による暗黙権利の制限がないため、作成者は自分のファイルの DACL を書き換えられます。[2.4.3節](#ch39-ntfs-permissions-cdf6858)のような機密提出フォルダーを設計する場合は、この `CREATOR OWNER` の仕組みに加えて `Owner Rights` ACE で作成者による DACL 変更を制限する必要があることが比較から分かります。

実機で確かめる：[4.3 NTFS の許可を確認する](#ch39-observe-ntfs-permissions)

<a id="ch39-smb-ntfs-access" name="ch39-smb-ntfs-access"></a>

### 2.5 SMB 共有と NTFS の二層の許可

共有 DACL と NTFS DACL は別の構成で、一方を変えても他方は変わりません。SMB 経由のアクセスでは両層を満たす必要があり、一般に同じ操作に対してより限定的な条件が結果を制約します。ローカルアクセスでは SMB 共有 DACL が関与しません。共有を Read にしても、ローカルの利用者が書き込めるかどうかは NTFS の DACL で決まります[[1]](#ch39-ref-1)。SMB 経由とローカルの2つのアクセス経路と、MIC が評価される位置関係を[図39-6](#figure-39-permissions-01)に示します。
<a id="figure-39-permissions-01" name="figure-39-permissions-01"></a>

![図39-6 アクセス経路と MIC の先行評価](../images/39-permissions-01.png)

**図39-6**　アクセス経路と MIC の先行評価

[図39-6](#figure-39-permissions-01)から分かるとおり、SMB 経由では共有の層と NTFS の DACL の双方で要求された操作が満たされる必要がある一方、ローカル経路は NTFS の DACL だけで判定されます。共有の Change と NTFS の Modify は異なる型の権利なので、UI 上の許可名を並べるだけでは結果を判定できません。**MIC は対象の DACL 評価より前**に評価される独立した制御で、EFS やアプリケーション固有の条件とも別に働きます[[4]](#ch39-ref-4)。ログオン、署名・暗号化、復号鍵の有無も、DACL とは別の条件です。

次の表は、共有と NTFS のアクセス許可の組み合わせごとに、SMB 経由の変更がどちらの層で止まるかを示します。ローカルのアクセスには共有の層がありません。最後の行は、両層で同じ主体とスコープを使う設計の例です。

| 例示の共有層 | 例示の NTFS 層 | 期待される制約 |
| --- | --- | --- |
| Read | Modify | SMB からの変更は共有側で制限 |
| Change | Read | SMB からの変更は NTFS 側で制限 |
| Full Control | Modify | 共有が広くても NTFS の DACL 変更権までは自動付与されない |
| 限定したリソースグループ | 同じリソースグループへ必要なビットのみ | 主体・スコープを両層で照合しやすい |

同じフォルダーに対して、共有層が Read の経路、共有層が Change の経路、およびローカルパスの3通りで書き込むときの判定の違いを[図39-7](#figure-39-permissions-07)で比較します（実機の出力は[4.4.1節](#ch39-screen-verify-34-03-a-section)で示します）。

<a id="figure-39-permissions-07" name="figure-39-permissions-07"></a>

![図39-7 同じフォルダーへ書き込む3つの経路](../images/39-permissions-07.png)

**図39-7**　同じフォルダーへ書き込む3つの経路

[図39-7](#figure-39-permissions-07)で比べると、同じフォルダー `Combo` へ書き込む場合でも、経由する経路によって結果が変わります。共有が Read の経路では共有の層で書き込みが拒否されますが、共有が Change の経路では共有層と NTFS の DACL の両方が書き込みを許すため成功します。一方、ローカルのパスには共有の層が存在しないため、NTFS のアクセス許可だけで成否が決まります。

SMB で接続するとサーバー側でネットワークログオンのトークンが作られ、ローカルの `Administrators` に属するドメインアカウントは、そのトークンで管理者として扱われます（ローカルアカウントと異なりユーザーアカウント制御（UAC）のリモート制限を受けません）[[17]](#ch39-ref-17)。共有の許可に `Administrators` のフルコントロールが残っていると、対象者がそのメンバーである限り共有層で書き込みが許可されるため注意してください。

「Everyone を共有 Full Control、NTFS だけで制御」は、従来から使われてきた構成です。現在も使えますが、唯一の選択肢ではありません。この構成にするときは、匿名、ゲスト、外部の信頼先の利用者、接続方式、監査要件が許可の範囲に入らないかを確かめてください。Everyone と Authenticated Users の範囲は異なり、Authenticated Users にも信頼先の認証済み利用者が含まれ得ます。全社員用の共有を作る場合でも、組織で定義した業務グループを使う方が範囲を明示しやすいです[[3]](#ch39-ref-3)。

新しいグループ所属が反映される時点は、状態ごとに異なります。[ディレクトリ複製](../GLOSSARY.md#term-ad-replication)、利用者のチケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）／特権属性証明書（PAC）、サーバー側ネットワークログオントークン、SMB セッション、開いているハンドルは、それぞれ別の状態です。SMB セッションのトークンは、サーバー側でセッションを張るときのネットワークログオンで作られる（[第37章 2.4.2節](37-access-tokens.md#ch37-logon-token-6cfd8d2)）ため、グループを変えても既存のセッションのトークンは変わりません。そのため、権限変更の検証では、どの状態（複製、チケット、セッション、ハンドル）を作り直したかを記録してください。全セッションの切断や DC の再起動は、すべての利用者に影響するうえ、どの状態の変更が反映されたのかも分からなくなるので、最初の対策にしません。

<a id="ch39-observe-token-groups-smb-session" name="ch39-observe-token-groups-smb-session"></a>

#### 2.5.1 アクセストークン所属グループと SMB 接続セッションの表示

SMB 接続セッションのトークンは接続開始時のログオンで作成されるため、現行プロセスのグループ一覧と既存の SMB セッションは別個に確認してください。クライアント端末の PowerShell で `whoami /groups` と `Get-SmbConnection` を並べると、現在の所属と確立済みセッションが表示されます（検証の順序は[4.9節](#ch39-access-verification)）。

```powershell
whoami /groups /fo list | Select-String -Pattern 'Group Name|Type' | Select-Object -First 16
Get-SmbConnection -ErrorAction SilentlyContinue |
    Format-Table ServerName, ShareName, UserName, Dialect -AutoSize
```

<a id="ch39-screen-verify-34-15" name="ch39-screen-verify-34-15"></a>

![画面39-5 whoami /groups 一覧と Get-SmbConnection による既存 SMB セッション状態](../images/captures/VERIFY-39-15.png)

**画面39-5**　whoami /groups 一覧と Get-SmbConnection による既存 SMB セッション状態

[画面39-5](#ch39-screen-verify-34-15)では、`whoami /groups /fo list` に `Everyone`、`BUILTIN\Administrators`、`BUILTIN\Users`、`NT AUTHORITY\INTERACTIVE`、`Authenticated Users`、`LOCAL` などの現在のトークン所属が並び、この時点では `Get-SmbConnection` の出力が空（確立済みの SMB セッションなし）となっています。もし `Get-SmbConnection` に既存の共有接続が残っている状態で AD グループ所属を変更した場合、サーバー側の SMB セッションは接続確立時のネットワークログオントークンを使い続けるため、権限変更の検証では既存セッションの有無をこのコマンドで確かめてください。

<a id="ch39-observe-smb-connect-vs-share-enum" name="ch39-observe-smb-connect-vs-share-enum"></a>

#### 2.5.2 SMB ポート 445 到達と net view 共有列挙の表示

SMB へのネットワーク到達（TCP 445）と共有リソースの列挙認可は別の段階です。クライアント端末で `Test-NetConnection` と `net view` を順に実行すると、接続段階と認可段階を分けて表示できます（切り分けの全体手順は[4.9節](#ch39-access-verification)）。

```powershell
Test-NetConnection -ComputerName dc01.ad.example.com -Port 445 |
    Select-Object ComputerName, RemotePort, TcpTestSucceeded | Format-List
net view \\dc01.ad.example.com
```

<a id="ch39-screen-verify-34-20" name="ch39-screen-verify-34-20"></a>

![画面39-6 ドメインコントローラーの TCP 445 到達確認と net view による共有リソース列挙結果](../images/captures/VERIFY-39-20.png)

**画面39-6**　ドメインコントローラーの TCP 445 到達確認と net view による共有リソース列挙結果

[画面39-6](#ch39-screen-verify-34-20)では、`RemotePort : 445` への `TcpTestSucceeded` が `True` となってネットワーク接続が成功したうえで、`net view` により DC 上の `NETLOGON` と `SYSVOL` が列挙されています。共有アクセスが失敗したときは、NTFS や共有の ACL を広げる前に、TCP `445` の到達（接続段階）とセッション確立（認証段階）が成功しているかを順に切り分けてください（失敗を切り分ける 4 つの段階は[図39-14](#figure-39-permissions-14)）。

さらに詳しく：[3.3 Windows Server 2025 での状態と歴史的背景](#ch39-version-history)、[3.4 設定値・既定値・上限の一覧](#ch39-settings-limits)

実機で確かめる：[4.4.1 共有 Read・共有 Change・ローカルパスの3経路で書き込み結果を比較する](#ch39-screen-verify-34-03-a-section)、[4.4.2 SMB 共有のアクセス許可と NTFS フォルダー ACL の重なりを確認する](#ch39-observe-share-vs-ntfs-acl)

<a id="ch39-ad-permissions" name="ch39-ad-permissions"></a>

### 2.6 AD DS のオブジェクトと属性のアクセス許可

AD DS のアクセス制御では、オブジェクト単位の操作だけでなく、属性・プロパティセット・拡張権利・子クラスを GUID で細かく分けて許可を与えられます。

<a id="ch39-ad-permissions-2183290" name="ch39-ad-permissions-2183290"></a>

#### 2.6.1 オブジェクト、属性、拡張権利

AD DS では OU への Create Child、ユーザーの Read Property、グループのメンバー属性への Write Property、Reset Password などの Control Access はそれぞれ別の権利です。ObjectType GUID に属性、プロパティセット、子クラス、拡張権利を指定でき、InheritedObjectType GUID で継承先のクラスを限定できます[[1]](#ch39-ref-1)[[5]](#ch39-ref-5)。1つの管理ロールを別々の AD 権利へ分解する例を[図39-8](#figure-39-permissions-02)に示します。

<a id="figure-39-permissions-02" name="figure-39-permissions-02"></a>

![図39-8 AD の管理タスクから権利への分解](../images/39-permissions-02.png)

**図39-8**　AD の管理タスクから権利への分解

[図39-8](#figure-39-permissions-02)のとおり、1つの「管理」ロールであっても、ユーザー作成・電話番号更新・パスワードリセットはそれぞれ別の権利として切り分けます。ユーザー作成は親 OU への Create Child、電話番号更新とパスワードリセットは OU 配下のユーザーへ継承で届く ACE です。権利の種類も、ユーザー作成は Create Child、電話番号更新は Write Property、パスワードリセットは Control Access Right と異なります。

よくある管理操作と AD の権利の対応は次のとおりです。

| 操作 | 典型的な権利の読み方 | 注意点 |
| --- | --- | --- |
| OU 配下にユーザーを作成 | 親の Create Child、ユーザークラス限定 | 作成後の管理権限と同一ではない |
| 電話番号属性の更新 | Write Property、対象属性 GUID | 全属性 Write に広げない |
| パスワードのリセット | Reset Password の Control Access | Change Password と別の操作。Change は現在のパスワードを知っている本人の変更、Reset は現在のパスワードなしで置き換える[[24]](#ch39-ref-24) |
| 次回ログオンで変更要求 | `pwdLastSet` を 0 にする書き込み[[27]](#ch39-ref-27) | Reset Password の権利とは別に、`pwdLastSet` への書き込みの権利が要る |
| グループ所属変更 | 対象グループの `member` 属性への Write Property など | グループが持つリソース／特権まで得られる |
| [サービスプリンシパル名](../GLOSSARY.md#term-spn)（SPN）などの限定更新 | 検証付きの書き込み（validated write）または対象属性の権利 | 値の制約と直接 Write Property を区別 |
| DACL の変更 | Write DAC | 対象権利を自己拡張できる強い権利 |
| Owner の変更 | Write Owner など | 内容管理だけの委任ではない |

プロパティセット（property set）を許可すると、関連する複数属性をまとめて許可することになります。たとえば `telephoneNumber` は Personal-Information のプロパティセットに属し、このセットには住所（`streetAddress` など）、自宅の電話、携帯電話なども含まれます[[22]](#ch39-ref-22)。プロパティセットに属する属性は、各属性の `attributeSecurityGUID` に、プロパティセットの `rightsGuid` が設定されています。業務要件が「電話番号だけ」なのに、このセットの書き込みを与えると、これらも書き換えられます。属性1つを許す場合とプロパティセットを許す場合の範囲の違いを[図39-9](#figure-39-permissions-08)で比較します。

<a id="figure-39-permissions-08" name="figure-39-permissions-08"></a>

![図39-9 属性の権利とプロパティ セットの権利](../images/39-permissions-08.png)

**図39-9**　属性の権利とプロパティ セットの権利

[図39-9](#figure-39-permissions-08)のとおり、ObjectType に `telephoneNumber` の `schemaIDGUID` を指定した ACE ではその属性だけに書き込みを許可できます。一方、ObjectType に Personal-Information の `rightsGuid` を指定した ACE では、`telephoneNumber` だけでなく住所、自宅の電話、携帯電話など、セットに含まれるすべての属性へ書き込めてしまいます。要件が電話番号の更新だけなら、属性単位の GUID で与える必要があります。

プロパティセットと拡張権利は、どちらも構成パーティションの `controlAccessRight` オブジェクトで定義され、ACE ではその `rightsGuid` で指定します。プロパティセットは読み書き（`validAccesses` に READ_PROP と WRITE_PROP）に、拡張権利は `CONTROL_ACCESS` に使います[[23]](#ch39-ref-23)。クラスや属性の `schemaIDGUID` と、Control Access Right の `rightsGuid` は、識別する対象が違います。GUI で似た名前に見えても別のものなので、GUID とマスクをセットで確認します。

<a id="ch39-ad-permissions-df08d73" name="ch39-ad-permissions-df08d73"></a>

#### 2.6.2 親の操作と子の操作

親 OU への Create Child（ユーザークラス）で許可されるのは、ユーザーの作成だけです。既存ユーザーのパスワードリセットには、別に Reset Password が要ります。AD では、オブジェクトへの DELETE、または親コンテナーでのその型の DELETE_CHILD のどちらかがあれば削除できます。システムは両方の記述子を確かめてから拒否するので、オブジェクトへの DELETE の明示拒否があっても、親の DELETE_CHILD を持つ利用者の削除は止められません。また、Delete Subtree（`ADS_RIGHT_DS_DELETE_TREE`）があれば、子の保護にかかわらず木ごと削除できます[[21]](#ch39-ref-21)。オブジェクトの移動には、元・先コンテナーの権利、型制約、追加ディレクトリ条件が伴います。アカウントを「管理」する大きな権利の束にまとめる前に、Create、Read、Write、Reset、Delete、Move を分けます。

AD の「Protect object from accidental deletion」は誤削除の抑止であり、完全な改ざん防止ではありません。アクセス許可を変えられる主体はこの設定も外せるので、許可を変更できる高権限主体や、親コンテナー、関連 Deny の配置まで含めて評価します。誤削除保護と [Recycle Bin](../GLOSSARY.md#term-ad-recycle-bin)、バックアップは別の層であり、1つで残りを代替できません。この設定は、対象に `Everyone` の Delete／DeleteTree の拒否、親コンテナーに `Everyone` の DeleteChild の拒否を付けます。実機の確認は[第38章 4.2.2節](38-security-descriptors-acls.md#ch38-observe-accidental-deletion)に示します。

<a id="ch39-ad-permissions-f5fbad2" name="ch39-ad-permissions-f5fbad2"></a>

#### 2.6.3 継承と protected オブジェクト

OU のクラス限定 ACE は多数オブジェクトに同じ管理操作を委任するために使います。適用先は「このオブジェクトだけ」「子クラス」「この OU と下位」などに分かれます。ACE には、継承専用（inherit-only）の指定と、深度の制限もあります。親を変えると委任元が変わり、DACL が継承保護されていれば親 ACE は届きません。

保護されたアカウントとグループでは、[AdminSDHolder](../GLOSSARY.md#term-adminsdholder) とプライマリドメインコントローラー（PDC）エミュレーターの Security Descriptor Propagator（SDProp）が、通常の OU 継承とは別に記述子を管理します。SDProp は既定で 60分ごとに動き、AdminSDHolder の ACL と比べて対象の記述子を上書きし、継承も無効にします[[6]](#ch39-ref-6)。そのため、OU に委任した ACE は届きません。保護されたグループから外しても `adminCount` は 1 のまま残り、SDProp の対象からは外れますが、継承は無効のままなので、委任した OU に置いても委任の ACE を受け継ぎません[[25]](#ch39-ref-25)。移動した OU のヘルプデスク委任が適用されないときは、OU の Full Control を広げて直すのではなく、保護されたグループへの直接または入れ子による所属、DACL_PROTECTED、`adminCount` を先に調べます。

<a id="ch39-ad-permissions-871094b" name="ch39-ad-permissions-871094b"></a>

#### 2.6.4 ディレクトリ全体に影響する ACL

ドメイン[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）の先頭であるドメインのルートオブジェクト、Configuration、Schema、AdminSDHolder、DC オブジェクトの ACL は、一般のユーザー OU より広い範囲の制御に影響します。証明書とアカウントの対応付け（[第58章 2.1節](58-certificate-account-mapping.md#ch58-trust-and-mapping)）、鍵情報、SPN、複製の制御アクセス権、GPO、特権グループのメンバーを変更できる主体は、見た目が「属性書き込み」でもディレクトリ全体に影響する強い制御能力を持ちます。業務委任の対象をドメイン全体へ広げると、この能力まで委任することになります。

ドメインルートの継承 ACE を点検するときは、OS の世代更新に伴う `adprep /domainprep` が追加した既定 ACE と、運用で後から足したカスタム委任 ACE を区別します（[3.3節](#ch39-version-history)）。

AD DS は、同じ内容の ACL を持つオブジェクトでは ACL を1つだけ保存します。ただし、子へ継承される ACE が多いと、各子に ACE のコピーが入ってデータ量が増え、ネットワークの性能に影響することがあります[[1]](#ch39-ref-1)。

さらに詳しく：[3.3 Windows Server 2025 での状態と歴史的背景](#ch39-version-history)、[3.4 設定値・既定値・上限の一覧](#ch39-settings-limits)、[第41章](41-administrative-delegation.md#ch41-overview)

<a id="ch39-observe-ou-deletechild-aces" name="ch39-observe-ou-deletechild-aces"></a>

#### 2.6.5 OU=Domain Controllers の DeleteChild 権限 ACE の表示

AD DS のコンテナーに付与された `DeleteChild` 権限は、配下のオブジェクト自身の `DELETE` とは独立して削除を許します。ドメインコントローラー上の昇格した PowerShell で `OU=Domain Controllers` の ACL を絞り込むと、`DeleteChild` を持つ ACE の一覧が表示されます。

```powershell
Import-Module ActiveDirectory
(Get-Acl 'AD:\OU=Domain Controllers,DC=ad,DC=example,DC=com').Access |
    Where-Object { $_.ActiveDirectoryRights -match 'DeleteChild' } |
    Select-Object -First 8 IdentityReference, ActiveDirectoryRights, AccessControlType |
    Format-Table -AutoSize
```

<a id="ch39-screen-verify-34-21" name="ch39-screen-verify-34-21"></a>

![画面39-7 OU=Domain Controllers の DeleteChild 権限 ACE 一覧](../images/captures/VERIFY-39-21.png)

**画面39-7**　OU=Domain Controllers の DeleteChild 権限 ACE 一覧

[画面39-7](#ch39-screen-verify-34-21)では、`OU=Domain Controllers` に対する `ActiveDirectoryRights -match 'DeleteChild'` の抽出結果が 0件（出力なし）となっています。通常の OU（[第38章 画面38-8b](38-security-descriptors-acls.md#ch38-screen-verify-33-01-b)）では `Account Operators` にクラス別の `CreateChild, DeleteChild` が既定で与えられますが、`OU=Domain Controllers` には `Account Operators` の `DeleteChild` ACE が存在せず、DC オブジェクトの削除から保護されています。なお、`Domain Admins` や `SYSTEM` などが持つ `GenericAll` は内部ビットとして `DeleteChild` も含みますが、文字列化すると `'GenericAll'` と表示されるため、全削除権限の保持者を漏れなく列挙するときは文字列一致だけでなくビット演算（`-band [System.DirectoryServices.ActiveDirectoryRights]::DeleteChild`）や `GenericAll` も併せて確認します。

実機で確かめる：[4.5 AD DS で委任した属性と操作を確認する](#ch39-observe-ad-permissions)

<a id="ch39-privileges" name="ch39-privileges"></a>

### 2.7 特権とアクセス許可の関係

SeBackupPrivilege は、バックアップのために、ファイルの ACL にかかわらず読み取りのアクセス（READ_CONTROL、ACCESS_SYSTEM_SECURITY、FILE_GENERIC_READ、FILE_TRAVERSE）を与えます。読み取り以外の要求は ACL で評価されます。SeRestorePrivilege は、復元のために書き込みのアクセス（WRITE_DAC、WRITE_OWNER、FILE_GENERIC_WRITE など）を与え、任意の SID を所有者に設定できます[[19]](#ch39-ref-19)。ただし、これはバックアップ用の開き方（バックアップセマンティクス）で開いたときの話であり、普通にファイルを開くアプリケーションの操作で拒否 ACE が無視されるわけではありません（[画面39-18a](#ch39-screen-verify-34-07-a)のとおり）。通常の DACL の制約を越えて読めるのは、特権がトークンに存在し、有効（enabled）で、API がその目的で特権を使用する場合に限られます。3つの条件の働きと昇格の有無による結果の違いを[図39-10](#figure-39-permissions-11)に示します。

<a id="figure-39-permissions-11" name="figure-39-permissions-11"></a>

![図39-10 特権が ACL を越える3つの条件](../images/39-permissions-11.png)

**図39-10**　特権が ACL を越える3つの条件

[図39-10](#figure-39-permissions-11)が表すように、特権が DACL を越えて働くには「トークンに存在する」「有効（enabled）である」「API がバックアップセマンティクスなど特権を使う形で呼び出される」という3つの条件がすべてそろう必要があり、1つでも欠けると働きません。[画面39-18a](#ch39-screen-verify-34-07-a)〜[画面39-18c](#ch39-screen-verify-34-07-c)の検証でも、昇格していない PowerShell はトークンに特権がないため `robocopy /B` が動作せず、昇格した PowerShell では通常の `Get-Content` が拒否 ACE で止められる一方、バックアップセマンティクスを使う `robocopy /B` は複製できます。

SeTakeOwnershipPrivilege は、DACL で許可されていなくてもオブジェクトの所有権を取得する権利です[[19]](#ch39-ref-19)。この特権を持つプロセスは自分を所有者に設定でき、所有者になれば暗黙の WRITE_DAC で DACL を書き換えて、自分にアクセスを与えられます[[28]](#ch39-ref-28)。ただし Owner Rights の ACE があれば、所有者の暗黙の権利は制限されます[[3]](#ch39-ref-3)。所有権の取得だけでは、直ちにすべてのデータ操作を許す権利にはなりません。EFS 鍵やアプリケーション認可が別にある場合、その回復は別の問題です。単純な「特権はアクセス許可に勝つ」という標語だけでは、復元・監査・委任の条件を説明できません。

Backup Operators などのロールはデータ保護の運用上必要でも、機密データ、OS 状態、DC のバックアップを扱えるため高い信頼を必要とします。バックアップを読む権利、バックアップから OS を復元する権利、媒体の暗号鍵、復元先を選ぶ権利、ログを変更する権利は、別々の主体に与えてください。AD DS の [System State](../GLOSSARY.md#term-system-state) には、[フォレスト](../GLOSSARY.md#term-forest)の認証に必要なデータ（アカウントのパスワードのハッシュ、[Kerberos](../GLOSSARY.md#term-kerberos) の鍵など）が入っているので、バックアップ運用主体を一般の作業者と同じ境界へ置きません。

さらに詳しく：[3.3 Windows Server 2025 での状態と歴史的背景](#ch39-version-history)、[第37章 2.3.3節](37-access-tokens.md#ch37-token-fields-b841ae7)

<a id="ch39-observe-acl-modify-privileges-owner" name="ch39-observe-acl-modify-privileges-owner"></a>

#### 2.7.1 DACL・SACL・所有者変更に関わる特権状態とドメイン NC 所有者の表示

SACL 操作や所有権取得・復元に関わる特権（`SeSecurityPrivilege`、`SeTakeOwnershipPrivilege`、`SeRestorePrivilege`）の保有・有効状態とドメイン NC の所有者は、ドメインコントローラー上の昇格した PowerShell で並べて表示できます（権利の対応は[2.2節](#ch39-object-rights)）。

```powershell
Import-Module ActiveDirectory
whoami /priv | Select-String -Pattern 'SeSecurityPrivilege|SeTakeOwnershipPrivilege|SeRestorePrivilege'
'Domain NC Owner: ' + (Get-Acl 'AD:\DC=ad,DC=example,DC=com').Owner
```

<a id="ch39-screen-verify-34-17" name="ch39-screen-verify-34-17"></a>

![画面39-8 SeSecurityPrivilege・SeTakeOwnershipPrivilege・SeRestorePrivilege 状態とドメイン NC 所有者](../images/captures/VERIFY-39-17.png)

**画面39-8**　SeSecurityPrivilege・SeTakeOwnershipPrivilege・SeRestorePrivilege 状態とドメイン NC 所有者

[画面39-8](#ch39-screen-verify-34-17)では、SACL 操作用の `SeSecurityPrivilege`、所有権取得用の `SeTakeOwnershipPrivilege`、任意所有者設定を含む復元用の `SeRestorePrivilege` の3つがいずれもトークン内に存在しつつ既定では `Disabled` になっており、末尾に `Domain NC Owner: BUILTIN\Administrators` が出力されています。強い管理特権は保持しているだけでは働かず、プロセスが特権を有効化し、対応する API を呼び出したときに限り機能することと、ドメイン NC 先頭オブジェクトの所有者が `BUILTIN\Administrators` であることが確認できます。

<a id="ch39-observe-blockowner-dsheuristics" name="ch39-observe-blockowner-dsheuristics"></a>
<a id="ch39-screen-verify-34-13" name="ch39-screen-verify-34-13"></a>

実機で確かめる：[4.6.1 Deny ACE で読めないファイルを robocopy /B で複製する（昇格あり）](#ch39-screen-verify-34-07-a-section)、[第38章 2.3.4節](38-security-descriptors-acls.md#ch38-observe-dsheuristics-owner)

<a id="ch39-observations" name="ch39-observations"></a>

### 2.8 状態の確認に使う値とコマンド

実効アクセスが期待と食い違うときは、実行コンテキストのトークン、共有と NTFS の双方の許可、対象ごとのセキュリティ記述子、および既存のセッションやハンドルを対応付けて確認してください。主な値と確認方法は次のとおりです。

| 値・状態 | 何を示すか | 確認する方法 | 説明と実例 |
| --- | --- | --- | --- |
| 実行中のグループ SID と特権 | 操作と同じコンテキストで判定に使われるグループ属性と特権の有効／無効 | `whoami /all`、`whoami /priv` | [2.4.5節](#ch39-observe-bypass-traverse-checking)、[2.7.1節](#ch39-observe-acl-modify-privileges-owner)、[4.9節](#ch39-access-verification) |
| ローカルの特権とログオン権 | 対象コンピューターのローカルセキュリティポリシーに割り当てられたユーザー権利 | `secedit /export /areas USER_RIGHTS` | [2.1.1節](#ch39-observe-local-user-rights) |
| 共有と NTFS の制限の切り分け | UNC パスで共有許可と NTFS 許可のどちらが要求を止めているか | ［Effective Access］タブ、`Get-SmbShareAccess`、`icacls` | [2.5節](#ch39-smb-ntfs-access)、[4.4.1節](#ch39-screen-verify-34-03-a-section)、[4.9節](#ch39-access-verification) |
| AD DS の属性・プロパティセット・拡張権利 | 委任 ACE の `ObjectType`・`InheritedObjectType`・`DeleteChild` | `dsacls`、`Get-Acl`（`AD:` ドライブ） | [2.6.1節](#ch39-ad-permissions-2183290)、[2.6.5節](#ch39-observe-ou-deletechild-aces)、[4.5.1節](#ch39-screen-verify-34-04-a-section) |
| レジストリ・サービスの記述子 | レジストリキーの ACL、SCM とサービス本体・構成キー・実行ファイルの記述子 | `Get-Acl`（`HKLM:`）、`sc.exe sdshow` | [3.1節](#ch39-registry-permissions)、[3.2.1節](#ch39-observe-service-reg-binary-sd)、[4.7.1節](#ch39-screen-verify-34-05-a-section)、[4.8.1節](#ch39-screen-verify-34-06-a-section) |

<a id="ch39-details" name="ch39-details"></a>

## 3. 詳細：レジストリ・サービスの許可と既定値

<a id="ch39-registry-permissions" name="ch39-registry-permissions"></a>

### 3.1 レジストリの許可

前提：[2.2 要求マスクと型固有の権利](#ch39-object-rights)、[2.3 ACE の順序と実効アクセス](#ch39-effective-access)

レジストリでセキュリティ記述子を持つのはキーで、値には個別の DACL がありません[[16]](#ch39-ref-16)。Read（`KEY_READ`）は `STANDARD_RIGHTS_READ`、`KEY_QUERY_VALUE`、`KEY_ENUMERATE_SUB_KEYS`、`KEY_NOTIFY` をまとめたものです[[16]](#ch39-ref-16)。値の設定は `KEY_SET_VALUE`、サブキーの作成は `KEY_CREATE_SUB_KEY`、Delete、Write DAC、Write Owner も、それぞれ別の操作です。新しいキーの既定のセキュリティ記述子は親キーから継承する[[16]](#ch39-ref-16)ので、親キーとサブキーの継承範囲を確認します。[画面39-20a](#ch39-screen-verify-34-05-a)で `IsInherited` が `True` になっているのは、その例です。キーと値の関係、親からの継承、および ReadKey に含まれる権利の範囲を[図39-11](#figure-39-permissions-09)に示します。

<a id="figure-39-permissions-09" name="figure-39-permissions-09"></a>

![図39-11 レジストリではキーだけが記述子を持つ](../images/39-permissions-09.png)

**図39-11**　レジストリではキーだけが記述子を持つ

[図39-11](#figure-39-permissions-09)では、親キー `SOFTWARE` から子キー `DemoAppKey` へ DACL が継承され、値 `Setting1` には個別の DACL が付かない構造を示しています。値へのアクセスはすべてキーの DACL に従って評価されます。また、Users に許可される ReadKey には値の照会やサブキーの列挙は含まれますが、値の設定やサブキーの作成は含まれないため、値は読み取れても変更できません。

サービス設定やアプリケーション設定を含むキーへの書き込みは、単なる表示値の変更より影響が大きいです。実行ファイルのパス、起動時パラメーター、ロードするモジュール、セキュリティ設定など、書いた値をどのプロセスが読むかまで追跡してください。標準ユーザーへ Full Control を与えてアプリケーションの起動を直すと、権限昇格につながる設定変更を許す可能性があります。

レジストリキーの許可は、レジストリエディターの［セキュリティの詳細設定］などで確認できます。ACL を確認するときは、ACE の順序、所有者、継承保護も見てください。SYSTEM や Administrators の既定の権利は、一括で削除しないでください。

64ビットの Windows では、32ビットのアプリケーションは、指定しない限り 32ビットのレジストリビューを操作します（`KEY_WOW64_64KEY`／`KEY_WOW64_32KEY` で選べます）[[16]](#ch39-ref-16)。管理者が調べたキーと、アプリケーションが実際に読むキーが同じかを確かめるため、対象のビューとアクセスするアカウントを記録してください。

キーを読み取れる主体は、そのキーの値をすべて見られます。機密値は、読み取りを許可する主体を限ったキーに置いてください。

<a id="ch39-observe-wow64-registry-view" name="ch39-observe-wow64-registry-view"></a>

#### 3.1.1 64ビットと32ビットプロセスのレジストリビューの表示

64ビット Windows では WOW64 リダイレクトにより、64ビットと32ビットのプロセスが `HKLM:\SOFTWARE` で参照する実際のキーが異なります。双方の PowerShell でサブキー数を並べると、ビューの違いが表示されます。

```powershell
"64-bit PS: Is64BitProcess=$([Environment]::Is64BitProcess) / HKLM Software subkeys=$((Get-ChildItem HKLM:\SOFTWARE).Count)"
$p32 = "$env:SystemRoot\SysWOW64\WindowsPowerShell\v1.0\powershell.exe"
$out32 = & $p32 -NoProfile -Command {
    "32-bit PS: Is64BitProcess=" + [Environment]::Is64BitProcess + " / HKLM Software subkeys=" + (Get-ChildItem HKLM:\SOFTWARE).Count
}
$out32
```

<a id="ch39-screen-verify-34-12" name="ch39-screen-verify-34-12"></a>

![画面39-9 64bit PowerShell と SysWOW64 32bit PowerShell での HKLM:\SOFTWARE サブキー数差](../images/captures/VERIFY-39-12.png)

**画面39-9**　64bit PowerShell と SysWOW64 32bit PowerShell での HKLM:\SOFTWARE サブキー数差

[画面39-9](#ch39-screen-verify-34-12)では、64ビットプロセス（`Is64BitProcess=True`）の `HKLM:\SOFTWARE` サブキー数が `17` であるのに対し、32ビットプロセス（`Is64BitProcess=False`）からは `7` となっており、WOW64 リダイレクトによって `HKLM:\SOFTWARE\Wow6432Node` 側のビューが開かれていることが分かります。32ビットアプリのレジストリ権限エラーを調査する際は、64ビットの管理ツールで見たキーと実際にアプリが開くビューが一致しているかを確かめてください。

実機で確かめる：[4.7.1 検証用レジストリキー DemoAppKey の ACL](#ch39-screen-verify-34-05-a-section)

<a id="ch39-service-permissions" name="ch39-service-permissions"></a>

### 3.2 Windows サービスの許可

前提：[2.2 要求マスクと型固有の権利](#ch39-object-rights)、[2.3 ACE の順序と実効アクセス](#ch39-effective-access)

SCM と各サービスオブジェクトは、それぞれ別のセキュリティ記述子を持ち、`OpenSCManager` と `OpenService` のときにそれぞれ確かめられます[[14]](#ch39-ref-14)。サービスオブジェクトの DACL は Query Config、Change Config、Query Status、Start、Stop、Pause/Continue、Interrogate、User-defined Control などを制御します。Delete、Write DAC、Write Owner といった標準アクセス権も同じ DACL に含まれます。SCM へ接続する権利と、個別サービスを開始する権利は別です。既定では、ローカルで認証されたユーザーはサービスの構成と状態の照会など（`SERVICE_QUERY_CONFIG`、`SERVICE_QUERY_STATUS`、`SERVICE_INTERROGATE` など）ができますが、開始と停止はできません。Administrators はすべての操作ができます[[1]](#ch39-ref-1)[[14]](#ch39-ref-14)。SCM と個別サービスを開く順序と、それぞれの段階で参照される記述子を[図39-12](#figure-39-permissions-10)に示します。

<a id="figure-39-permissions-10" name="figure-39-permissions-10"></a>

![図39-12 SCM とサービスの二段階の確認](../images/39-permissions-10.png)

**図39-12**　SCM とサービスの二段階の確認

[図39-12](#figure-39-permissions-10)のように、呼び出し側はまず SCM を開き、次に個別のサービス `DemoSvc` を開くという二段階を踏みます。最初の段階では SCM のセキュリティ記述子の DACL で接続の権利を、次の段階ではサービス自身のセキュリティ記述子の DACL で指定した操作の権利を確認します。2つの記述子は独立しているため、SCM へ接続できても、個別のサービスを開始できるとは限りません。

「Restart を任せたい」という要件なら Start と Stop の許可、対象サービス、状態待ち、依存サービスを定義します。Change Config は、システムが実行するファイルを変える権利を与えるので、管理者だけに与えるべきとされ、Start/Stop より強いです。信頼できない利用者に `SERVICE_CHANGE_CONFIG` や `SERVICE_STOP` を与えると、サービスの実行を妨げたり、LocalSystem のもとでアプリケーションを動かせたりします[[14]](#ch39-ref-14)。SYSTEM で動くサービスの構成を変更できる主体や、その実行ファイルと関連 DLL を書き換えられる主体は、サービスアカウントの能力を間接的に使えてしまいます。

セキュリティ記述子定義言語（SDDL）の権利の文字と、サービスでの意味の対応は次のとおりです。

| SDDL の文字 | サービスでの権利 | ビット |
| --- | --- | --- |
| CC | SERVICE_QUERY_CONFIG | 0x1 |
| DC | SERVICE_CHANGE_CONFIG | 0x2 |
| LC | SERVICE_QUERY_STATUS | 0x4 |
| SW | SERVICE_ENUMERATE_DEPENDENTS | 0x8 |
| RP | SERVICE_START | 0x10 |
| WP | SERVICE_STOP | 0x20 |
| DT | SERVICE_PAUSE_CONTINUE | 0x40 |
| LO | SERVICE_INTERROGATE | 0x80 |
| CR | SERVICE_USER_DEFINED_CONTROL | 0x100 |
| RC / SD / WD / WO | READ_CONTROL / DELETE / WRITE_DAC / WRITE_OWNER（標準の権利） | なし |

SDDL の2文字の権利の名前は、ディレクトリサービスの権利の名前（CC は Create Child など）として定義されていますが、サービスではビットの位置で上の表の意味になります[[14]](#ch39-ref-14)[[15]](#ch39-ref-15)。同じビットでも対象の型ごとに意味が違うという、[2.2節](#ch39-object-rights)の実例です。また SCM の記述子は個別サービスとは別であり、同じ `CC` が SCM では `SC_MANAGER_CONNECT`（接続）を意味します[[14]](#ch39-ref-14)。既定では `AU`（Authenticated Users）に接続だけが許されているため、SCM への接続の権利と個別サービスの開始・構成変更の権利は別であることが分かります（実機の確認は[4.8.1節](#ch39-screen-verify-34-06-a-section)で示します）。

サービスオブジェクトの DACL、実行ファイルの NTFS DACL、構成レジストリの DACL、サービスログオンアカウント、ログオン権、依存サービスは、それぞれ別の管理対象です。サービスの実行内容は、バイナリ、構成のレジストリ、ログオンアカウントで決まります。どれかを書き換えられればサービスの権限を使えるので、サービスオブジェクトだけ正しくしても、バイナリが利用者書き込み可能なら安全とはいえません。どれも別々に守ってください。広いローカルの Administrators を与えるより、[Just Enough Administration](../GLOSSARY.md#term-jea)（JEA、PowerShell で許可したコマンドだけを実行させる仕組み）のエンドポイントで対象操作だけ実行させる設計も検討します（[第60章 2.3節](60-privileged-access.md#ch60-jit-jea)）。

<a id="ch39-observe-service-reg-binary-sd" name="ch39-observe-service-reg-binary-sd"></a>

#### 3.2.1 サービスの3つの独立したセキュリティ記述子の表示

Windows サービスの安全性は、サービス本体の SDDL、構成レジストリキーの ACL、実行ファイルの NTFS ACL という3つの独立した記述子で決まります。メンバーサーバー上の昇格した PowerShell で `Spooler` サービスの3箇所を並べると、それぞれ異なる所有者と許可が設定されていることが表示されます。

```powershell
'=== Service SD ==='
sc.exe sdshow Spooler
'=== Registry Owner ==='
(Get-Acl 'HKLM:\SYSTEM\CurrentControlSet\Services\Spooler').Owner
'=== Binary Owner ==='
(Get-Acl 'C:\Windows\System32\spoolsv.exe').Owner
```

<a id="ch39-screen-verify-34-18" name="ch39-screen-verify-34-18"></a>

![画面39-10 Spooler サービスの sc sdshow、サービスレジストリ所有者、spoolsv.exe 所有者の比較](../images/captures/VERIFY-39-18.png)

**画面39-10**　Spooler サービスの sc sdshow、サービスレジストリ所有者、spoolsv.exe 所有者の比較

[画面39-10](#ch39-screen-verify-34-18)では、`Spooler` サービス本体の SDDL が `AU`（Authenticated Users）に照会系のみ、`BA`（Administrators）に管理操作、`SY`（SYSTEM）に開始・停止を含む操作を許可しているのに加え、構成レジストリキーの `Owner` は `NT AUTHORITY\SYSTEM`、実行ファイル `spoolsv.exe` の `Owner` は `NT SERVICE\TrustedInstaller` とそれぞれ独立して管理されています。サービスの再起動だけを委任する場合、サービス本体の Start/Stop だけを許可し、構成レジストリキーと実行ファイルへの書き込み権限を与えないことで、権限昇格を防げます。

実機で確かめる：[4.8.1 DemoSvc と SCM のセキュリティ記述子（SDDL）](#ch39-screen-verify-34-06-a-section)

<a id="ch39-version-history" name="ch39-version-history"></a>

### 3.3 Windows Server 2025 での状態と歴史的背景

前提：[2.3 ACE の順序と実効アクセス](#ch39-effective-access)、[2.5 SMB 共有と NTFS の二層の許可](#ch39-smb-ntfs-access)

Windows Server 2025 でも、要求した権利を対象の ACL と照合するという基本は変わりません。実際の結果は、MIC や Owner Rights などの保護機能に加え、クライアント、アプリケーションの API、更新やポリシーによって変わります。

SMB 接続の既定のセキュリティ要件は、OS の世代で強化されています。Windows Server 2025 では送信側（SMB クライアント）の SMB 署名が既定で必須になります[[31]](#ch39-ref-31)。ドメインコントローラーは、接続してくる相手に SMB 署名を要求します[[33]](#ch39-ref-33)。Windows Server 2025 で `Get-SmbServerConfiguration` と `Get-SmbClientConfiguration` の `RequireSecuritySignature` を確かめると、ドメインコントローラーはサーバー側（受信）もクライアント側（送信）も `True`、メンバー サーバーはサーバー側が `False`、クライアント側が `True` になります。ドメインコントローラーのサーバー側の `True` は、Default Domain Controllers Policy が既定で「Microsoft network server: Digitally sign communications (always)」（`LanManServer\Parameters\RequireSecuritySignature`）を有効にしていることによるものです。メンバー サーバーの値は、Windows Server 2025 は送信側の署名だけを必須とする smb-signing の記述[[31]](#ch39-ref-31)と一致します。一方、SMB security hardening[[32]](#ch39-ref-32)には受信側も既定で必須になったと読める記述があり、メンバー サーバーの値とは異なります。Windows 11 version 24H2（Enterprise・Pro・Education）では送受信とも SMB 署名が既定で必須です[[31]](#ch39-ref-31)。SMB 署名が必須の環境では、非認証のゲストアクセスも無効になります[[31]](#ch39-ref-31)。さらに認証のレート制限も既定で有効になり、NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）またはローカルの[キー配布センター](../GLOSSARY.md#term-kdc)（KDC）による Kerberos ベースの認証が失敗するたびに既定で2秒の遅延が入ります[[32]](#ch39-ref-32)。あわせて SMB での NTLM ブロックも構成できます[[32]](#ch39-ref-32)。SMB 接続がセキュリティ要件を満たさずに拒否された場合は、共有や NTFS のアクセス許可を広げる前に、接続と認証の段階（署名、ゲスト拒否、NTLM ブロック、認証のレート制限）を確かめてください（[第32章 3.5節](32-ntlm-authentication.md#ch32-restrict-ntlm)、[第62章 3.3節](62-security-attacks-defense-tier-model.md#ch62-ntlm-protection)）。

既存の ACL は、Windows Server 2025 を導入しても、[ドメイン機能レベル](../GLOSSARY.md#term-dfl)（DFL）や[フォレスト機能レベル](../GLOSSARY.md#term-ffl)（FFL）を上げても、自動では最小権限になりません。[Windows Local Administrator Password Solution](../GLOSSARY.md#term-windows-laps)（LAPS）はローカル管理者の秘密を、[Protected Users](../GLOSSARY.md#term-protected-users) は認証の資格情報を保護する機能であり、ファイル、OU、サービスへのアクセスは、これまでどおりそれぞれの DACL で決まります。

一方、OS の世代更新に伴う `adprep /domainprep`（ドメイン全体の更新）は、新機能を動かすための既定 ACE をドメイン NC ルートなどに追加します[[30]](#ch39-ref-30)。主な世代ごとの既定 ACE の追加は次のとおりです。

- **Windows Server 2012**（操作 78〜81）：操作 81 により、すべての子孫オブジェクトで `Principal Self`（`PS`）に `msDS-AllowedToActOnBehalfOfOtherIdentity` の読み書きを許す継承 ACE が追加されます（コンピューターやサービスアカウント自身が、リソースベースの制約付き委任（RBCD）の許可リストを構成できるのは、この ACE による）[[30]](#ch39-ref-30)。
- **Windows Server 2016 以降**（操作 82〜89）：Windows Server 2016（操作 82〜88）では操作 82〜85 で `CN=Keys` コンテナーが作成され、`Key Admins` と `Enterprise Key Admins` に `msDS-KeyCredentialLink` 属性の読み書きを許す ACE が構成されます。操作 86 で子孫の `computer` オブジェクトの `CREATOR OWNER` と `Principal Self` に `DS-Validated-Write-Computer` が付与されます[[30]](#ch39-ref-30)。非ルートドメインの `Enterprise Key Admins` の SID 不整合は操作 87 で、過剰な Full Control の絞り込みは Semi-Annual Channel 以降の操作 89 で修正されます[[30]](#ch39-ref-30)。

<a id="ch39-settings-limits" name="ch39-settings-limits"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.4 NTFS のファイルとフォルダー](#ch39-ntfs-permissions)、[2.6 AD DS のオブジェクトと属性のアクセス許可](#ch39-ad-permissions)、[3.1 レジストリの許可](#ch39-registry-permissions)

リソースの種類ごとの既定動作、特権と所有者の評価条件、および共有・レジストリ・サービスの設定値は次のとおりです。

| 項目・設定場所 | 既定値・仕様 | 意味・影響 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| `SeChangeNotifyPrivilege`（Bypass traverse checking） | 既定で `Everyone`／`Users` などに付与・`Enabled` | 途中フォルダーの `FILE_TRAVERSE` 検査を省略して既知パスの対象へ直接到達できる [[13]](#ch39-ref-13)[[29]](#ch39-ref-29) | [2.4.1節](#ch39-ntfs-permissions-fed564e) | [2.4.5節](#ch39-observe-bypass-traverse-checking) |
| NTFS／AD DS における子オブジェクト削除判定 | 子自身の `DELETE` **または** 親の `DELETE_CHILD` | 親コンテナーで `DELETE_CHILD` が許可されていると、子に `DELETE` がなくても（子自身に `DELETE` の明示拒否があっても）削除できる [[1]](#ch39-ref-1)[[21]](#ch39-ref-21) | [2.4.2節](#ch39-ntfs-permissions-46b06bf)、[2.6.2節](#ch39-ad-permissions-df08d73) | [4.3.1節](#ch39-screen-verify-34-02-a-section)、[2.6.5節](#ch39-observe-ou-deletechild-aces) |
| SMB 共有（TCP `445`）と NTFS の二重評価 | 共有 DACL と NTFS DACL の**双方で許可**が必要 | ローカルパス経由は NTFS のみ、SMB 経由はより厳しい側で制限される [[1]](#ch39-ref-1) | [2.5節](#ch39-smb-ntfs-access) | [4.4.1節](#ch39-screen-verify-34-03-a-section)、[4.4.2節](#ch39-observe-share-vs-ntfs-acl) |
| ネットワークログオン時の UAC リモート制限 | ローカル アカウントはフィルター適用、ローカルの Administrators に所属するドメイン アカウントは完全トークン | `LocalAccountTokenFilterPolicy` 未設定（`0`）時、`BUILTIN\Administrators` 所属のドメインアカウントは SMB で管理者権限を維持する [[17]](#ch39-ref-17) | [2.5節](#ch39-smb-ntfs-access) | [4.4.1節](#ch39-screen-verify-34-03-a-section) |
| `adprep /domainprep` の主要既定 ACE | Windows Server 2012 で操作 81（`PS` に RBCD 属性読み書き）、2016 で操作 82〜86（`Key Admins` や `DS-Validated-Write-Computer`）など | OS 更新の `domainprep` によりドメイン NC ルートなどへ既定の委任 ACE が追加される [[30]](#ch39-ref-30) | [2.6.4節](#ch39-ad-permissions-871094b)、[3.3節](#ch39-version-history) | —（`dsacls` による AD ACL 確認の基本は[4.5.1節](#ch39-screen-verify-34-04-a-section)） |
| `dSHeuristics` 第28・29文字（`AttributeAuthorizationOnLDAPAdd`／`BlockOwnerImplicitRights`） | 未設定時 `0`（監査モード：イベント `3047`〜`3049`）、`1`＝強制（拒否時に警告イベント `3044`〜`3046`）、`2`＝無効 | `1`（強制）にすると Domain Admins／Enterprise Admins 以外による `computer` 派生オブジェクトの追加・変更で追加認可と所有者の暗黙の権利（`READ_CONTROL`／`WRITE_DAC`）の除去を強制する（第10文字を `1`、第20文字を `2` に保つ必要がある）[[7]](#ch39-ref-7)[[8]](#ch39-ref-8) | [2.3節](#ch39-effective-access)、[第38章 3.3節](38-security-descriptors-acls.md#ch38-version-history) | [第38章 2.3.4節](38-security-descriptors-acls.md#ch38-observe-dsheuristics-owner) |
| 64ビット Windows のレジストリビュー | 64ビットは `HKLM\SOFTWARE`、32ビットは `Wow6432Node` | 32ビットプロセスは既定で別ビューを開くため、ACL 調査時は対象プロセスのビット数（`KEY_WOW64_64KEY`／`32KEY`）を揃える [[16]](#ch39-ref-16) | [3.1節](#ch39-registry-permissions) | [3.1.1節](#ch39-observe-wow64-registry-view) |
| 標準サービスの既定セキュリティ記述子 | `BA`（Administrators）にすべての操作（構成変更を含む）、`SY`（SYSTEM）に構成と状態の照会・開始・停止など（構成変更と削除は含まない）、`IU`（対話型ユーザー）／`SU`（サービス）は照会のみ | サービス本体（`sc.exe sdshow`）・構成レジストリキー・実行ファイルは別々の記述子で保護される [[1]](#ch39-ref-1)[[14]](#ch39-ref-14) | [3.2節](#ch39-service-permissions) | [4.8.1節](#ch39-screen-verify-34-06-a-section)、[3.2.1節](#ch39-observe-service-reg-binary-sd) |
| Effective Access タブの共有＋NTFS 統合評価 | Windows Server 2012 R2 以降（[LSASS](../GLOSSARY.md#term-lsass) の Authz リモート プロシージャ コール（[RPC](../GLOSSARY.md#term-rpc)）インターフェイス追加。UNC パス指定時） | マップ済みドライブ文字ではなく UNC パスで開いたときに、ファイルシステムと共有の両方のアクセス許可を評価して制限要因を表示する[[26]](#ch39-ref-26) | [2.5節](#ch39-smb-ntfs-access) | [4.2.1節](#ch39-screen-verify-34-01-a-section)、[4.9節](#ch39-access-verification) |

<a id="ch39-hands-on" name="ch39-hands-on"></a>

## 4. 実機で確かめる：アクセス許可と実効アクセスの動作

<a id="ch39-ho-tools" name="ch39-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

第4部の確認の対象は、NTFS、SMB 共有、AD DS、レジストリ、サービス、特権の許可と実効アクセスです。操作する機械は、ドメインコントローラー、メンバーサーバー、クライアント端末です。

確認に使う主な道具は、`icacls`、`dsacls`、`sc.exe`、`robocopy`、`whoami`、`Get-Acl`、`New-SmbShare`、PowerShell の ActiveDirectory モジュール、および Windows の `Effective Access`（有効なアクセス）タブです。AD オブジェクトの作成・委任には Domain Admins 相当の権限が、SMB 共有・レジストリキー・サービスの作成には対象コンピューターのローカル Administrators 権限が必要です。

AD 上に試験オブジェクトを作る節（[4.2.1節](#ch39-screen-verify-34-01-a-section)・[4.5.1節](#ch39-screen-verify-34-04-a-section)・[4.5.2節](#ch39-observe-single-attr-delegation)・[4.5.3節](#ch39-observe-propset-delegation)）は、試験用 OU `OU=Tests,DC=ad,DC=example,DC=com` と検証用ユーザー `alice`・`user01` を共通の前提として使います。第4部を始める前にドメインコントローラーで作成し、すべての確認を終えた後に削除してください。

```powershell
# 第4部で使う共通の試験用 OU と検証用ユーザー alice・user01 を DC 上で作成する
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'Tests' -Path 'DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false
foreach ($u in 'alice', 'user01') {
    $pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
    New-ADUser -Name $u -SamAccountName $u -Path $ou -AccountPassword $pw -Enabled $true
}
```

[4.3.1節](#ch39-screen-verify-34-02-a-section)と[4.9.1節](#ch39-access-verification-793e36a)では UAC の昇格前後を同じアカウントで比較するため、クライアント端末上で一時的に `Add-LocalGroupMember -Group 'Administrators' -Member 'AD\user01'` を実行してサインインし直し、確認後は `Remove-LocalGroupMember -Group 'Administrators' -Member 'AD\user01'` で元に戻してください。

```powershell
# 第4部の確認をすべて終えたら、試験用 OU（alice・user01 を含む）を削除する
Remove-ADOrganizationalUnit -Identity 'OU=Tests,DC=ad,DC=example,DC=com' -Recursive -Confirm:$false
```

第4部で作成・削除する主な試験用オブジェクトの一覧は次のとおりです。各節の末尾で後片付けまで行うため、必要な節だけ単独で試せます。

| オブジェクト名 | 種類 | 作成・使用する節 | 片付ける節 |
| --- | --- | --- | --- |
| `OU=Tests`・`alice`・`user01` | 試験用親 OU・検証用ユーザー | 本節（以降の AD 試験オブジェクトの格納先および検証主体） | 本節（第4部完了後に `OU=Tests` ごと再帰削除） |
| `Editors`・`$env:TEMP\Shared` | AD グループ・一時フォルダー | [4.2.1節](#ch39-screen-verify-34-01-a-section)（既存ユーザー `alice` のグループ所属前後の有効アクセス） | [4.2.1節](#ch39-screen-verify-34-01-a-section)の末尾 |
| `$env:TEMP\DelTest` | 一時フォルダー・ファイル | [4.3.1節](#ch39-screen-verify-34-02-a-section)（親の `Delete Child` 検証） | [4.3.1節](#ch39-screen-verify-34-02-a-section)の末尾 |
| `ComboR`・`ComboC`・`C:\Temp\Combo` | 一時 SMB 共有・フォルダー | [4.4.1節](#ch39-screen-verify-34-03-a-section)（共有と NTFS の二重評価） | [4.4.1節](#ch39-screen-verify-34-03-a-section)の末尾 |
| `ReadOnlyShare`・`$env:TEMP\ShareCheck` | 一時 SMB 共有・フォルダー | [4.4.2節](#ch39-observe-share-vs-ntfs-acl)（共有 Read と NTFS ACL 対比） | [4.4.2節](#ch39-observe-share-vs-ntfs-acl)の末尾 |
| `HelpDesk`・`target01` | AD グループ・AD ユーザー | [4.5.1節](#ch39-screen-verify-34-04-a-section)（`Reset Password` と `telephoneNumber` 委任確認） | [4.5.1節](#ch39-screen-verify-34-04-a-section)の末尾 |
| `OU=SingleAttrTest`・`AttrDelegate`・`TargetUser02` | 子 OU・AD ユーザー | [4.5.2節](#ch39-observe-single-attr-delegation)（単一属性委任） | [4.5.2節](#ch39-observe-single-attr-delegation)の末尾 |
| `OU=PropSetTest`・`PropDelegate`・`TargetUser01` | 子 OU・AD ユーザー | [4.5.3節](#ch39-observe-propset-delegation)（プロパティセット委任） | [4.5.3節](#ch39-observe-propset-delegation)の末尾 |
| `$env:TEMP\Priv`・`$env:TEMP\PrivCopy` | 一時フォルダー | [4.6.1節](#ch39-screen-verify-34-07-a-section)（`robocopy /B` と特権） | [4.6.1節](#ch39-screen-verify-34-07-a-section)の末尾 |
| `C:\Temp\trav-test`・検証用標準ユーザー `u-trav` | 一時フォルダー・ファイル・ローカル標準ユーザー | [4.6.2節](#ch39-observe-traverse-vs-deny)（トラバース特権と子ファイル明示拒否） | [4.6.2節](#ch39-observe-traverse-vs-deny)の末尾 |
| `HKLM:\SOFTWARE\DemoAppKey` | 検証用レジストリキー | [4.7.1節](#ch39-screen-verify-34-05-a-section)（キー ACL と値の読み書き） | [4.7.1節](#ch39-screen-verify-34-05-a-section)の末尾 |
| `DemoSvc` | 検証用ダミーサービス | [4.8.1節](#ch39-screen-verify-34-06-a-section)（SCM とサービスの SDDL） | [4.8.1節](#ch39-screen-verify-34-06-a-section)の末尾 |
| `$env:TEMP\Handle` | 一時フォルダー・ファイル | [4.9.1節](#ch39-access-verification-793e36a)（開いたハンドルと ACE 削除） | [4.9.1節](#ch39-access-verification-793e36a)の末尾 |

状態を変える操作ごとの影響と戻し方は、次の表のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 継承を変更する ACL とファイル・共有の作成・削除（[4.2節](#ch39-observe-object-rights)〜[4.4節](#ch39-observe-smb-ntfs-access)・[4.6節](#ch39-observe-privileges)・[4.9.1節](#ch39-access-verification-793e36a)） | 親の ACL 変更は配下へ伝わり、一時 SMB 共有や拒否 ACE が作られる | 検証専用の一時フォルダーと検証共有だけで試し、拒否 ACE・SMB 共有を外したうえでフォルダーごと削除する |
| AD 委任と試験用ユーザー・グループ・子 OU の作成（[4.2.1節](#ch39-screen-verify-34-01-a-section)・[4.5.1節](#ch39-screen-verify-34-04-a-section)・[4.5.2節](#ch39-observe-single-attr-delegation)・[4.5.3節](#ch39-observe-propset-delegation)） | 試験用 OU 配下にオブジェクトや委任 ACE が追加される | 各節の末尾で試験ユーザー・グループ・子 OU を削除し、第4部完了後に `OU=Tests` を削除する |
| 検証用レジストリキー・ダミーサービスの作成（[4.7.1節](#ch39-screen-verify-34-05-a-section)・[4.8.1節](#ch39-screen-verify-34-06-a-section)） | `HKLM:\SOFTWARE` 配下の検証キーおよびダミーサービスが登録される | 確認後に `Remove-Item -Recurse -Force` でキーを削除し、`sc.exe delete` でサービスを削除する |

<a id="ch39-observe-object-rights" name="ch39-observe-object-rights"></a>

### 4.2 グループ所属による有効なアクセスの違いを確認する

ファイルの［Effective Access］タブを使って、グループ所属による許可の変化を比べます（[2.2節](#ch39-object-rights)）。利用者がグループに加わると、許可される操作の一覧が変わります。

<a id="ch39-screen-verify-34-01-a-section" name="ch39-screen-verify-34-01-a-section"></a>

#### 4.2.1 グループ追加前後の有効なアクセス（Effective Access）を比較する

> [!WARNING]
> 検証用ユーザーをグループに追加し、テスト用フォルダーのアクセス許可を設定します（Domain Admins または対象グループ・フォルダーの管理権限が必要です）。確認後は `Remove-ADGroupMember` でグループ所属を外し、テスト用フォルダーを削除してください。

ドメインコントローラーで `Editors` グループを作成し、`alice` を追加する前後で［Effective Access］（有効なアクセス）タブの結果を比較します。対象フォルダーにはあらかじめ `Editors` へ `(M)`、`alice` へ `(RX)` を設定します（[2.2節](#ch39-object-rights)、[2.4.1節](#ch39-ntfs-permissions-fed564e)）。

```powershell
# 1. ドメイン コントローラー（dc01）上でテスト用グループを作成する
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADGroup -Name 'Editors' -GroupScope Global -Path $ou

# 2. クライアント端末（client01）上の昇格した PowerShell でテスト用フォルダーを作成する
$d = "$env:TEMP\Shared"
New-Item -ItemType Directory -Force $d | Out-Null
icacls $d /inheritance:r /grant 'BUILTIN\Administrators:(OI)(CI)(F)' /grant 'AD\Editors:(OI)(CI)(M)' /grant 'AD\alice:(OI)(CI)(RX)'
icacls $d

# 3. 所属前の Effective Access 確認後、ドメイン コントローラー（dc01）上で alice を Editors へ追加する
Add-ADGroupMember -Identity 'Editors' -Members 'alice'

# 4. 確認後に DC 側でグループ所属を外してグループを削除し、クライアント端末側で一時フォルダーを削除する
Remove-ADGroupMember -Identity 'Editors' -Members 'alice' -Confirm:$false
Remove-ADGroup -Identity 'Editors' -Confirm:$false
# （クライアント端末側）Remove-Item "$env:TEMP\Shared" -Recurse -Force
```

<a id="ch39-screen-verify-34-01-a" name="ch39-screen-verify-34-01-a"></a>

![画面39-11a Editors に入る前の有効なアクセス（alice）](../images/captures/VERIFY-39-01-a.png)

**画面39-11a**　Editors に入る前の有効なアクセス（alice）

<a id="ch39-screen-verify-34-01-b" name="ch39-screen-verify-34-01-b"></a>

![画面39-11b Editors に追加した後の有効なアクセス（alice）](../images/captures/VERIFY-39-01-b.png)

**画面39-11b**　Editors に追加した後の有効なアクセス（alice）

フォルダー（`Administrators` に `(OI)(CI)(F)`、`Editors` に `(OI)(CI)(M)`、`alice` に `(OI)(CI)(RX)` を付与）のプロパティで［Security］（［セキュリティ］）→［Advanced］（［詳細設定］）→［Effective Access］タブを開き、`alice` を指定して［View effective access］を押すと、[画面39-11a](#ch39-screen-verify-34-01-a)・[画面39-11b](#ch39-screen-verify-34-01-b)のように変化します。

- [画面39-11a](#ch39-screen-verify-34-01-a)（`Editors` 所属前）：`Traverse folder / execute file`、`List folder / read data`、`Read attributes`、`Read extended attributes`、`Read permissions` が許可です。`Create files / write data`、`Create folders / append data`、`Write attributes`、`Write extended attributes`、`Delete`、`Full control`、`Delete subfolders and files`、`Change permissions`、`Take ownership` は拒否（×）で、制限要因（`Access limited by`）は `File Permissions` と表示されます。
- [画面39-11b](#ch39-screen-verify-34-01-b)（`Editors` 追加後）：書き込み系の5項目が許可へ変わる一方、`Full control`、`Delete subfolders and files`、`Change permissions`、`Take ownership` は拒否のままです。Modify（`(M)`）には子の削除、アクセス許可の変更、所有権の変更が含まれないため、2.4.1節で述べた「Modify は Full Control と違う」の実例になります。

`Access limited by` の列は、どの層がアクセスを制限しているかを示します（ここでは NTFS のアクセス許可です）[[26]](#ch39-ref-26)。なお、このタブは指定したユーザーの現在のグループ所属から計算した結果であり、`alice` の既存セッションのトークンを読むものではありません。実際の操作の成否は、その時点で `alice` が使っているトークンで決まります（[第37章 画面37-10a](37-access-tokens.md#ch37-screen-verify-32-03-a)、[第34章 4.8.1節](34-security-principals.md#ch34-screen-verify-34-19)）。

<a id="ch39-observe-ntfs-permissions" name="ch39-observe-ntfs-permissions"></a>

### 4.3 NTFS の許可を確認する

[NTFS の削除の判定](#ch39-ntfs-permissions)には、対象ファイル自身の許可だけでなく、親フォルダーの許可も関わります。両方の ACL と操作の結果を比べます。

<a id="ch39-screen-verify-34-02-a-section" name="ch39-screen-verify-34-02-a-section"></a>

#### 4.3.1 親フォルダーの Delete Child 有無による子ファイル削除の成否を確認する

> [!WARNING]
> テスト用フォルダーとファイルを作成し、`Delete Child`（`DC`）権限の付与とファイル削除を試します。専用の検証用フォルダー（例：`$env:TEMP\DelTest`）を作成して実施し、確認後はテスト用フォルダーを削除してください。

クライアント端末上で、子ファイル自身に `DELETE` がない状態（さらに明示の拒否 `(DENY)(D)` がある状態）でも、親フォルダーに `Delete Child`（`DC`）を付与すると削除が成功することを確かめます（仕組みは[2.4.2節](#ch39-ntfs-permissions-46b06bf)）。

```powershell
# 1. ローカル Administrators に所属する利用者（例：AD\user01）の「昇格した PowerShell」でテスト用フォルダーとファイルを用意する
$d = "$env:TEMP\DelTest"
New-Item -ItemType Directory -Force $d | Out-Null
icacls $d /inheritance:r /grant 'BUILTIN\Administrators:(OI)(CI)(F)' /grant 'AD\user01:(OI)(CI)(RX)'
Set-Content "$d\f1.txt" 'x'
icacls "$d\f1.txt"

# 2. 同じ利用者（AD\user01）の「昇格していない PowerShell」で親に (DC) がない状態の削除を試す（拒否）
$d = "$env:TEMP\DelTest"
Remove-Item "$d\f1.txt"

# 3. 「昇格した PowerShell」に戻り、親に (DC) を付け、子 f2.txt には明示拒否 (D) を付ける
icacls $d /grant 'AD\user01:(DC)'
Set-Content "$d\f2.txt" 'y'
icacls "$d\f2.txt" /deny 'AD\user01:(D)'

# 4. 「昇格していない PowerShell」（AD\user01）で f1.txt と f2.txt の削除を試す（どちらも成功）
Remove-Item "$d\f1.txt"
Remove-Item "$d\f2.txt"

# 5. 確認後に「昇格した PowerShell」で検証用フォルダーを削除する
Remove-Item $d -Recurse -Force
```

<a id="ch39-screen-verify-34-02-a" name="ch39-screen-verify-34-02-a"></a>

![画面39-12a DELETE を持たない子ファイル f1.txt の ACL](../images/captures/VERIFY-39-02-a.png)

**画面39-12a**　DELETE を持たない子ファイル f1.txt の ACL

検証用フォルダー `$env:TEMP\DelTest` とファイル `f1.txt` を作り（操作する利用者には `(OI)(CI)(RX)` を付けます）、その利用者の昇格していない PowerShell から `Remove-Item` で削除を試すと、親フォルダーに Delete Child（`DC`）を付ける前と後で、[画面39-12a](#ch39-screen-verify-34-02-a)〜[画面39-12d](#ch39-screen-verify-34-02-d)のように結果が変わります。[画面39-12a](#ch39-screen-verify-34-02-a)は、昇格した PowerShell で作った `f1.txt` の `icacls` の出力です。利用者の `(I)(RX)` と `BUILTIN\Administrators:(I)(F)` があり、`D`（DELETE）を含みません。

<a id="ch39-screen-verify-34-02-b" name="ch39-screen-verify-34-02-b"></a>

![画面39-12b 親に Delete Child がないときの削除（拒否）](../images/captures/VERIFY-39-02-b.png)

**画面39-12b**　親に Delete Child がないときの削除（拒否）

[画面39-12b](#ch39-screen-verify-34-02-b)では、昇格していない PowerShell の `Remove-Item "$d\f1.txt"` が `Access to the path ... is denied.` で失敗します。`BUILTIN\Administrators:(I)(F)` があるのに拒否されるのは、昇格していないトークンでは Administrators が拒否専用で、許可 ACE が適用されないためです（[第37章 2.7節](37-access-tokens.md#ch37-uac)と[画面37-12a](37-access-tokens.md#ch37-screen-verify-32-04-a)）[[18]](#ch39-ref-18)。適用されるのは利用者の `(RX)` だけで、これは DELETE を含みません。

<a id="ch39-screen-verify-34-02-c" name="ch39-screen-verify-34-02-c"></a>

![画面39-12c 親に Delete Child を付けた後の ACL](../images/captures/VERIFY-39-02-c.png)

**画面39-12c**　親に Delete Child を付けた後の ACL

[画面39-12c](#ch39-screen-verify-34-02-c)は、昇格した PowerShell で利用者に `(DC)` を付けた後のフォルダーの ACL です。先頭に利用者の `(DC)` と `BUILTIN\Administrators:(F)` が加わっています。続けて作った `f2.txt` には利用者への `(DENY)(D)` を付けてあります。

<a id="ch39-screen-verify-34-02-d" name="ch39-screen-verify-34-02-d"></a>

![画面39-12d 親の Delete Child による削除（成功）](../images/captures/VERIFY-39-02-d.png)

**画面39-12d**　親の Delete Child による削除（成功）

[画面39-12d](#ch39-screen-verify-34-02-d)では、昇格していない PowerShell の `Remove-Item` が `f1.txt` と `f2.txt` の両方に成功し（無出力）、`Get-ChildItem $d` は何も返しません。子に DELETE がなくても、子に明示の拒否 `(DENY)(D)` があっても、親に `(DC)` があれば削除できるため、削除できるかどうかは子の DACL だけでなく親の Delete Child でも決まることが分かります。AD でも同じ考え方で、オブジェクトへの DELETE の拒否は、親の DELETE_CHILD を持つ利用者には適用されません（[2.6.2節](#ch39-ad-permissions-df08d73)）[[21]](#ch39-ref-21)。

親フォルダーの `Delete Child` の有無と子ファイルの削除成否をまとめると次のとおりです（確認後は `Remove-Item "$env:TEMP\DelTest" -Recurse -Force` で削除します）。

| 親フォルダーの `Delete Child`（`DC`） | 子ファイル自身の DACL | `Remove-Item` の実行結果 |
| --- | --- | --- |
| **なし（オフ）** | `(RX)` のみ（`DELETE` なし） | **拒否（`Access is denied.`）**（[画面39-12b](#ch39-screen-verify-34-02-b)） |
| **あり（オン：`/grant 'AD\user01:(DC)'`）** | `(RX)` のみ（`DELETE` なし） | **成功**（[画面39-12d](#ch39-screen-verify-34-02-d)） |
| **あり（オン）** | 明示拒否 `(DENY)(D)` 付き（`f2.txt`） | **成功**（親の `Delete Child` で削除が許可される） |

<a id="ch39-observe-smb-ntfs-access" name="ch39-observe-smb-ntfs-access"></a>

### 4.4 SMB 共有と NTFS の重なりを確認する

同じファイルに異なる経路から書き込んだ例で、[SMB 共有と NTFS](#ch39-smb-ntfs-access) のどちらの許可が結果に関わるかを確かめます。

<a id="ch39-screen-verify-34-03-a-section" name="ch39-screen-verify-34-03-a-section"></a>

#### 4.4.1 共有 Read・共有 Change・ローカルパスの3経路で書き込み結果を比較する

> [!WARNING]
> メンバーサーバー上に検証用フォルダーと2つの一時 SMB 共有（`ComboR`・`ComboC`）を作成します（ローカル Administrators 権限が必要です）。確認後は `Remove-SmbShare` で両共有を削除し、検証用フォルダーを削除してください。

メンバーサーバー上で、同じ NTFS フォルダー（利用者へ `(M)` を付与）に対して共有許可が `Read` の共有と `Change` の共有を作成し、2つの UNC パスとローカルパスの計3経路で書き込みを比較します（仕組みは[2.5節](#ch39-smb-ntfs-access)）。

```powershell
# 1. srv01 上の昇格した PowerShell（ローカル Administrators）で検証用フォルダーと 2 つの一時共有を作成する
$d = 'C:\Temp\Combo'
New-Item -ItemType Directory -Force $d | Out-Null
icacls $d /inheritance:r /grant 'BUILTIN\Administrators:(OI)(CI)(F)' /grant 'AD\user01:(OI)(CI)(M)'
New-SmbShare -Name 'ComboR' -Path $d -ReadAccess 'AD\user01' | Out-Null
New-SmbShare -Name 'ComboC' -Path $d -ChangeAccess 'AD\user01' | Out-Null
Get-SmbShareAccess -Name 'ComboR', 'ComboC'
icacls $d

# 2. AD\user01 でサインインした PowerShell（srv01 上、Get-SmbConnection で別資格情報の既存 SMB 接続がない状態）で 3 経路の書き込みを試す
Set-Content '\\srv01\ComboR\n.txt' 'x'
Set-Content '\\srv01\ComboC\n.txt' 'x'
Set-Content 'C:\Temp\Combo\l.txt' 'x'
Get-ChildItem 'C:\Temp\Combo'

# 3. 確認後に昇格した PowerShell で一時共有と検証用フォルダーを削除する
Remove-SmbShare -Name 'ComboR' -Force
Remove-SmbShare -Name 'ComboC' -Force
Remove-Item 'C:\Temp\Combo' -Recurse -Force
```

<a id="ch39-screen-verify-34-03-a" name="ch39-screen-verify-34-03-a"></a>

![画面39-13a 共有 Read・共有 Change と NTFS のアクセス許可](../images/captures/VERIFY-39-03-a.png)

**画面39-13a**　共有 Read・共有 Change と NTFS のアクセス許可

<a id="ch39-screen-verify-34-03-b" name="ch39-screen-verify-34-03-b"></a>

![画面39-13b 経路ごとの書き込みの結果](../images/captures/VERIFY-39-03-b.png)

**画面39-13b**　経路ごとの書き込みの結果

同じフォルダー `C:\Temp\Combo` を、共有のアクセス許可が Read の `ComboR` と Change の `ComboC` の2つの名前で共有し、メンバーサーバー上から共有の UNC パスとローカルのパスの3通りで書き込むと、[画面39-13a](#ch39-screen-verify-34-03-a)・[画面39-13b](#ch39-screen-verify-34-03-b)のようになります。

- [画面39-13a](#ch39-screen-verify-34-03-a)：`Get-SmbShareAccess` が `ComboR` では利用者に `Read`、`ComboC` では `Change` の `Allow` を返します。NTFS の `icacls` は `BUILTIN\Administrators:(F)`、利用者の `(OI)(CI)(M)`、`BUILTIN\Administrators:(OI)(CI)(F)` を示します。共有の許可に `Administrators` の行を置いていないのは、置くと `ComboR` でも書き込めてしまうためです。SMB のネットワークログオンでは、ローカルの `Administrators` に属するドメインアカウントは管理者として評価されます[[17]](#ch39-ref-17)。
- [画面39-13b](#ch39-screen-verify-34-03-b)：`Set-Content \\srv01\ComboR\n.txt x` は `Access to the path '\\srv01\ComboR\n.txt' is denied.` で失敗します。`\\srv01\ComboC\n.txt` とローカルの `l.txt` は無出力で成功し、`Get-ChildItem` に `n.txt` と `l.txt` が並びます。

同じフォルダーと同じ NTFS の許可でも、共有が Read の経路では書き込みが拒否され、共有が Change の経路とローカルのパスでは成功します。SMB 経由では共有と NTFS の両方を満たす必要があり、ローカルでは共有が関与しません。

| アクセス経路 | 共有アクセス許可 | NTFS アクセス許可 | ファイル書き込み（`Set-Content`）の結果 |
| --- | --- | --- | --- |
| **SMB 共有 `\\srv01\ComboR`** | `Read` | `Modify`（`M`） | **拒否（`Access is denied.`）**（共有層で止まる） |
| **SMB 共有 `\\srv01\ComboC`** | `Change` | `Modify`（`M`） | **成功**（共有・NTFS の両層を通過） |
| **ローカルパス `C:\Temp\Combo`** | 適用されない | `Modify`（`M`） | **成功**（NTFS だけで判定） |

<a id="ch39-observe-share-vs-ntfs-acl" name="ch39-observe-share-vs-ntfs-acl"></a>

#### 4.4.2 SMB 共有のアクセス許可と NTFS フォルダー ACL の重なりを確認する

> [!WARNING]
> メンバーサーバー上に一時フォルダーと読み取り専用の SMB 共有を作成した後、共有とフォルダーを削除します（ローカル Administrators 権限が必要です）。既存の業務共有名と衝突しない検証用共有名を使って実施してください。

メンバーサーバー上で一時フォルダーに対して読み取り専用の SMB 共有（`-ReadAccess 'Everyone'`）を作成し、共有層のアクセス許可（`Get-SmbShareAccess`）と背後にある NTFS フォルダーの ACL（`icacls`）を並べて比較します（仕組みは[2.5節](#ch39-smb-ntfs-access)）。

```powershell
$d = "$env:TEMP\ShareCheck"
New-Item -ItemType Directory -Force $d | Out-Null
Set-Content "$d\test.txt" 'hello'
New-SmbShare -Name 'ReadOnlyShare' -Path $d -ReadAccess 'Everyone' | Out-Null
Get-SmbShareAccess -Name 'ReadOnlyShare' |
    Format-Table Name, AccountName, AccessRight, AccessControlType -AutoSize
icacls $d | Select-Object -First 6
Remove-SmbShare -Name 'ReadOnlyShare' -Force
Remove-Item $d -Recurse -Force
"Cleaned share & folder"
```

<a id="ch39-screen-verify-34-14" name="ch39-screen-verify-34-14"></a>

![画面39-14 一時 SMB 共有（ReadAccess）の共有許可と NTFS ACL の対比および削除復旧](../images/captures/VERIFY-39-14.png)

**画面39-14**　一時 SMB 共有（ReadAccess）の共有許可と NTFS ACL の対比および削除復旧

[画面39-14](#ch39-screen-verify-34-14)では、`Get-SmbShareAccess` の `AccessRight` が `Everyone` に対して `Read`（`Allow`）のみである一方、同じパスの `icacls` 出力には `BUILTIN\Users:(I)(OI)(CI)(RX)` に加えて `(I)(CI)(AD)`（データの追加／サブフォルダー作成）と `(I)(CI)(WD)`（データの書き込み／ファイル作成）が継承されています。NTFS 側だけで見れば一般ユーザーによるファイル作成が許可されていますが、SMB 経由では共有層の `Read` が書き込みを止めます。末尾の `Cleaned share & folder` で一時共有とフォルダーの削除を確認しています。

<a id="ch39-observe-ad-permissions" name="ch39-observe-ad-permissions"></a>

### 4.5 AD DS で委任した属性と操作を確認する

[AD DS の属性と拡張権利](#ch39-ad-permissions)は別々に委任できます。OU に付いた ACE と、その配下の利用者に対する［Effective Access］を比べます。

<a id="ch39-screen-verify-34-04-a-section" name="ch39-screen-verify-34-04-a-section"></a>

#### 4.5.1 HelpDesk への委任（dsacls で付けた2つの ACE）

> [!WARNING]
> テスト用 OU に `dsacls` で委任 ACE を追加します（Domain Admins または対象 OU の `WRITE_DAC` 権限が必要です）。検証用の OU で実施し、確認後は追加した ACE またはテスト用 OU を削除します。

ドメインコントローラー上で、テスト用 OU に `Reset Password` と `telephoneNumber` 書き込みの2つの ACE を設定し、`dsacls`、［Effective Access］タブ、および `Get-Acl` の GUID 解決結果を突き合わせます（仕組みは[2.6.1節](#ch39-ad-permissions-2183290)）。

```powershell
Import-Module ActiveDirectory
$ou = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADGroup -Name 'HelpDesk' -GroupScope Global -GroupCategory Security -Path $ou
Add-ADGroupMember -Identity 'HelpDesk' -Members 'alice'
New-ADUser -Name 'target01' -SamAccountName 'target01' -Path $ou
try {
    dsacls $ou /I:S /G 'AD\HelpDesk:CA;Reset Password;user' | Out-Null
    dsacls $ou /I:S /G 'AD\HelpDesk:WP;telephoneNumber;user' | Out-Null
    dsacls $ou | Select-String 'HelpDesk'

    # target01 に継承された HelpDesk の ACE（GUID 表記と名前解決表）を確認する（この間 dsa.msc の Effective Access タブでも確認可能）
    $uDn = (Get-ADUser 'target01').DistinguishedName
    (Get-Acl "AD:\$uDn").Access | Where-Object IdentityReference -like '*HelpDesk' |
        Format-Table IdentityReference, ActiveDirectoryRights, ObjectType, InheritedObjectType, IsInherited -AutoSize
    $root = Get-ADRootDSE
    $names = @{}
    Get-ADObject -SearchBase $root.schemaNamingContext -LDAPFilter '(schemaIDGUID=*)' -Properties schemaIDGUID, lDAPDisplayName |
        ForEach-Object { $names[[guid]$_.schemaIDGUID] = $_.lDAPDisplayName }
    Get-ADObject -SearchBase $root.configurationNamingContext -LDAPFilter '(&(objectClass=controlAccessRight)(rightsGuid=*))' -Properties rightsGuid, displayName |
        ForEach-Object { $names[[guid]$_.rightsGuid] = $_.displayName }
    (Get-Acl "AD:\$uDn").Access | Where-Object IdentityReference -like '*HelpDesk' |
        Format-Table IdentityReference, ActiveDirectoryRights, @{n='ObjectType';e={$names[$_.ObjectType]}}, @{n='InheritedObjectType';e={$names[$_.InheritedObjectType]}}, IsInherited -AutoSize
} finally {
    dsacls $ou /R 'AD\HelpDesk' | Out-Null
    Remove-ADUser -Identity 'target01' -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADGroup -Identity 'HelpDesk' -Confirm:$false -ErrorAction SilentlyContinue
}
```

<a id="ch39-screen-verify-34-04-a" name="ch39-screen-verify-34-04-a"></a>

![画面39-15a HelpDesk への委任（dsacls で付けた 2つの ACE）](../images/captures/VERIFY-39-04-a.png)

**画面39-15a**　HelpDesk への委任（dsacls で付けた 2つの ACE）

<a id="ch39-screen-verify-34-04-b" name="ch39-screen-verify-34-04-b"></a>

![画面39-15b target01 に対する alice の有効なアクセス](../images/captures/VERIFY-39-04-b.png)

**画面39-15b**　target01 に対する alice の有効なアクセス

<a id="ch39-screen-verify-34-04-c" name="ch39-screen-verify-34-04-c"></a>

![画面39-15c 委任の ACE の ObjectType と InheritedObjectType を GUID と名前で表示](../images/captures/VERIFY-39-04-c.png)

**画面39-15c**　委任の ACE の ObjectType と InheritedObjectType を GUID と名前で表示

`HelpDesk` に Reset Password と `telephoneNumber` の書き込みを委任した OU にユーザー `target01` を作り、`HelpDesk` のメンバーである `alice` の権限を調べると、[画面39-15a](#ch39-screen-verify-34-04-a)〜[画面39-15c](#ch39-screen-verify-34-04-c)のようになります。

- [画面39-15a](#ch39-screen-verify-34-04-a)：OU へ `/I:S`（子孫だけに継承）で `CA`（control access）の `Reset Password` と `WP`（Write Property）の `telephoneNumber` を付与し、`dsacls $ou` から `HelpDesk` の行を抜き出した結果です。
- [画面39-15b](#ch39-screen-verify-34-04-b)：`target01` の［Effective Access］タブで `alice` を指定したときの一覧です。`Read all properties`、`Read permissions`、`Change password`、`Reset password` が許可、`Full control`、`Write all properties`、`Delete`、`Modify permissions`、`Modify owner`、`All validated writes`、`All extended rights`、`Send as` が拒否です（`Access limited by` は `Object permissions`）。`Read` 系と `Change password` が許可なのは既定の ACE（Authenticated Users や Everyone）によるもので、`Change password` は現在のパスワードを知っている本人の変更であり `Reset password` とは別の権利です[[24]](#ch39-ref-24)。個別の属性は一覧の下に続くので、委任の中身は `target01` の ACL を直接読んで確かめてください。
- [画面39-15c](#ch39-screen-verify-34-04-c)：`target01` の ACL から `HelpDesk` の ACE を取り出した2つの表です（1つ目が生の GUID、2つ目が[スキーマ](../GLOSSARY.md#term-schema)の `schemaIDGUID` と構成パーティションの `rightsGuid` で名前解決した表）。1行目の `ExtendedRight` は `00299570-…`（`Reset Password` の `rightsGuid`）、2行目の `WriteProperty` は `bf967a49-…`（`telephoneNumber` の `schemaIDGUID`）で、どちらも `InheritedObjectType` は `user` クラスの `schemaIDGUID`（`bf967aba-…`）、`IsInherited` は `True` です。

委任は「Reset Password の制御アクセス権」と「`telephoneNumber` への Write Property」の2つの ACE だけで表され、ほかの属性の書き込み、アクセス許可の変更、所有者の変更には及びません。[画面39-15b](#ch39-screen-verify-34-04-b)でそれらが拒否のままなのはこのためです。実際に `HelpDesk` 相当の委任先アカウントで操作したときに、`user` への `Reset Password` だけが成功し、`computer` や他属性の書き込み、さらに SDProp 実行後の保護アカウントへのリセットが拒否される動作は、[第41章](41-administrative-delegation.md#ch41-screen-verify-41-16)の実機画面で確認できます。

<a id="ch39-observe-single-attr-delegation" name="ch39-observe-single-attr-delegation"></a>

#### 4.5.2 単一属性（description）のみの委任で許可属性成功・他属性拒否を確認する

> [!WARNING]
> 検証用の子 OU と2つのテスト用ユーザーを作成して `description` 属性の書き込み権限を委任した後、検証用子 OU を再帰削除します（Domain Admins 権限が必要です）。必ず `OU=Tests` 配下の専用検証 OU で実施してください。

ドメインコントローラー上で、[4.5.3節](#ch39-observe-propset-delegation)のプロパティセット委任と対比するため、単一の属性（`description`）だけの `WP` を委任し、許可した `Description` の更新成功と未委任の `Title` の更新拒否を確認します（仕組みは[2.6.1節](#ch39-ad-permissions-2183290)）。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'SingleAttrTest' -Path $base -ProtectedFromAccidentalDeletion:$false
$ou = "OU=SingleAttrTest,$base"
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'AttrDelegate' -SamAccountName 'AttrDelegate' -Path $ou -AccountPassword $pw -Enabled $true
New-ADUser -Name 'TargetUser02' -SamAccountName 'TargetUser02' -Path $ou

dsacls $ou /I:S /G 'AD\AttrDelegate:WP;description;user' | Select-String 'completed'
$cred = New-Object System.Management.Automation.PSCredential('AD\AttrDelegate', $pw)
Set-ADUser 'TargetUser02' -Description 'DelegatedOK' -Credential $cred
"Description updated: $((Get-ADUser 'TargetUser02' -Properties Description).Description)"
try {
    Set-ADUser 'TargetUser02' -Title 'DeniedTitle' -Credential $cred
} catch {
    '[Non-delegated Title rejected] ' + $_.Exception.Message
}
Remove-ADUser -Identity 'AttrDelegate' -Confirm:$false
Remove-ADUser -Identity 'TargetUser02' -Confirm:$false
Remove-ADOrganizationalUnit $ou -Recursive -Confirm:$false
```

<a id="ch39-screen-verify-34-11" name="ch39-screen-verify-34-11"></a>

![画面39-16 description のみ WP 委任したユーザーによる更新成功と Title 更新拒否](../images/captures/VERIFY-39-11.png)

**画面39-16**　description のみ WP 委任したユーザーによる更新成功と Title 更新拒否

[画面39-16](#ch39-screen-verify-34-11)では、`dsacls` の `The command completed successfully` に続き、`Set-ADUser -Description 'DelegatedOK'` が成功して `Description updated: DelegatedOK` と表示される一方、同じユーザーに対する `-Title 'DeniedTitle'` は `Insufficient access rights to perform the operation` で拒否されています。`ObjectType` に属性固有の `schemaIDGUID` を指定すれば、その1属性だけに書き込み範囲を絞れることが分かります。

<a id="ch39-observe-propset-delegation" name="ch39-observe-propset-delegation"></a>

#### 4.5.3 Personal Information プロパティセット委任による複数属性更新と範囲外拒否を確認する

> [!WARNING]
> 検証用の子 OU と2つのテスト用ユーザーを作成してプロパティセットの書き込み権限を委任した後、検証用子 OU を再帰削除します（Domain Admins 権限が必要です）。必ず `OU=Tests` などの検証用 OU 配下だけで実施してください。

ドメインコントローラー上で、検証用 OU の委任先ユーザー（`PropDelegate`）へ `Personal Information` プロパティセットの書き込み権限（`WP`）を付与し、セットに含まれる複数属性の更新とセット外属性の拒否を確認します（仕組みは[2.6.1節](#ch39-ad-permissions-2183290)）。

```powershell
$base = 'OU=Tests,DC=ad,DC=example,DC=com'
New-ADOrganizationalUnit -Name 'PropSetTest' -Path $base -ProtectedFromAccidentalDeletion:$false
$ou = "OU=PropSetTest,$base"
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-ADUser -Name 'PropDelegate' -SamAccountName 'PropDelegate' -Path $ou -AccountPassword $pw -Enabled $true
New-ADUser -Name 'TargetUser01' -SamAccountName 'TargetUser01' -Path $ou

dsacls $ou /I:S /G 'AD\PropDelegate:WP;Personal Information;user' | Select-String 'completed'
$cred = New-Object System.Management.Automation.PSCredential('AD\PropDelegate', $pw)
Set-ADUser 'TargetUser01' -Replace @{ telephoneNumber = '03-1111-2222'; homePhone = '03-3333-4444' } -Credential $cred
Get-ADUser 'TargetUser01' -Properties telephoneNumber, homePhone | Format-List SamAccountName, telephoneNumber, homePhone
try {
    Set-ADUser 'TargetUser01' -Replace @{ department = 'OutsidePropSet' } -Credential $cred
} catch {
    '[Outside property set rejected] ' + $_.Exception.Message
}
Remove-ADUser -Identity 'PropDelegate' -Confirm:$false
Remove-ADUser -Identity 'TargetUser01' -Confirm:$false
Remove-ADOrganizationalUnit $ou -Recursive -Confirm:$false
```

<a id="ch39-screen-verify-34-09" name="ch39-screen-verify-34-09"></a>

![画面39-17 Personal Information 委任後の telephoneNumber/homePhone 更新成功と department 拒否](../images/captures/VERIFY-39-09.png)

**画面39-17**　Personal Information 委任後の telephoneNumber/homePhone 更新成功と department 拒否

[画面39-17](#ch39-screen-verify-34-09)では、`dsacls` が `The command completed successfully` を返した後、委任先ユーザーの資格情報で `telephoneNumber`（`03-1111-2222`）と `homePhone`（`03-3333-4444`）の2属性が同時に更新されています。一方、`Personal Information` プロパティセットに属さない `department` 属性の更新は `Insufficient access rights to perform the operation` で拒否されています。[図39-9](#figure-39-permissions-08)で示したとおり、プロパティセット GUID による `WP` 委任はセット内の全属性への書き込みを一括で許す一方、セット外の属性には及ばないことが確認できます。スキーマで `attributeSecurityGUID` が Personal-Information の GUID（`77b5b886-944a-11d1-aebd-0000f80367c1`）の属性を数えると、Windows Server 2025（スキーマの `objectVersion` は 91）では71属性でした。Learn の Personal-Information のページ（最新の欄は Windows Server 2012）が挙げるメンバーは50属性で、数が異なります。

<a id="ch39-observe-privileges" name="ch39-observe-privileges"></a>

### 4.6 特権とアクセス許可の違いを確認する

拒否 ACE が付いたファイルは、通常の読み取りでは開けませんが、バックアップ モードの複製（`robocopy /B`）では読み取れます。この違いが、[特権](#ch39-privileges)が ACL を越えて働く条件を示します。

<a id="ch39-screen-verify-34-07-a-section" name="ch39-screen-verify-34-07-a-section"></a>

#### 4.6.1 Deny ACE で読めないファイルを robocopy /B で複製する（昇格あり）

> [!WARNING]
> テスト用ファイルに `Administrators` への読み取り拒否 ACE を設定し、`robocopy /B`（バックアップモード）で別フォルダーへ複製します。専用の検証用フォルダー（例：`$env:TEMP\Priv` と `$env:TEMP\PrivCopy`）だけで実施し、確認後は拒否 ACE と両フォルダーを削除します。

クライアント端末上で、`Administrators:(RD)` の拒否 ACE を付けたファイルに対し、昇格した PowerShell での通常読み取り（`Get-Content`）と `robocopy /B`、および昇格していない PowerShell での `robocopy /B` を比較します（仕組みは[2.7節](#ch39-privileges)）。

```powershell
# 昇格した PowerShell で拒否 ACE 付きファイルを作成し、Get-Content と robocopy /B を比べる
$d = "$env:TEMP\Priv"; $dst = "$env:TEMP\PrivCopy"
New-Item -ItemType Directory -Force $d, $dst | Out-Null
Set-Content "$d\secret.txt" 'confidential'
icacls "$d\secret.txt" /deny 'BUILTIN\Administrators:(RD)'
Get-Content "$d\secret.txt"
robocopy $d $dst secret.txt /B
Get-Content "$dst\secret.txt"

# 昇格していない PowerShell で同じ robocopy /B を試す
robocopy "$env:TEMP\Priv" "$env:TEMP\PrivCopy" secret.txt /B

# 確認後に昇格した PowerShell で拒否 ACE を外し、検証用フォルダーを削除する
icacls "$d\secret.txt" /remove:d 'BUILTIN\Administrators' | Out-Null
Remove-Item $d, $dst -Recurse -Force
```

<a id="ch39-screen-verify-34-07-a" name="ch39-screen-verify-34-07-a"></a>

![画面39-18a Deny ACE で読めないファイルを robocopy /B で複製する（昇格あり）](../images/captures/VERIFY-39-07-a.png)

**画面39-18a**　Deny ACE で読めないファイルを robocopy /B で複製する（昇格あり）

<a id="ch39-screen-verify-34-07-b" name="ch39-screen-verify-34-07-b"></a>

![画面39-18b 複製先のファイルを読む（昇格あり）](../images/captures/VERIFY-39-07-b.png)

**画面39-18b**　複製先のファイルを読む（昇格あり）

<a id="ch39-screen-verify-34-07-c" name="ch39-screen-verify-34-07-c"></a>

![画面39-18c 昇格していない robocopy /B は実行されない](../images/captures/VERIFY-39-07-c.png)

**画面39-18c**　昇格していない robocopy /B は実行されない

ファイル `secret.txt`（内容 `confidential`）に `icacls ... /deny 'Administrators:(RD)'` で読み取りの拒否を付け、昇格した PowerShell と昇格していない PowerShell から、通常の読み取りと `robocopy ... /B`（バックアップモードの複製）を比べると、[画面39-18a](#ch39-screen-verify-34-07-a)〜[画面39-18c](#ch39-screen-verify-34-07-c)のようになります。

- [画面39-18a](#ch39-screen-verify-34-07-a)・[画面39-18b](#ch39-screen-verify-34-07-b)（昇格した PowerShell）：`Get-Content` は `Access to the path ... is denied.` で拒否されます（昇格したトークンでは Administrators が有効なため拒否 ACE が適用されます）。一方、`robocopy $d $dst secret.txt /B` は `New File 14 secret.txt`、`Copied 1`、`FAILED 0` で成功し、コピー先の `Get-Content` は `confidential` を返します。昇格したトークンの `SeBackupPrivilege` により、バックアップモードの読み取りが ACL にかかわらず許されるためです[[19]](#ch39-ref-19)[[20]](#ch39-ref-20)。
- コピー先の ACL：[画面39-18a](#ch39-screen-verify-34-07-a)の `Options` 行は `/DCOPY:DA /COPY:DAT /B` であり、既定の `/COPY:DAT`（データ、属性、タイムスタンプ）は ACL を複製しません[[20]](#ch39-ref-20)。コピー先には拒否 ACE が付かず、コピー先フォルダーの継承 ACL が付くため通常の読み取りで開けます。2.7節でバックアップの運用主体に高い信頼が要ると述べたのはこのためです。
- [画面39-18c](#ch39-screen-verify-34-07-c)（昇格していない PowerShell）：宛先を変えて同じオプションの `robocopy ... /B` を実行すると `ERROR : You do not have the Backup and Restore Files user rights.` と `You need these to perform Backup copies (/B or /ZB).` を出して止まります。昇格していないトークンには `SeBackupPrivilege` がないためです（[[18]](#ch39-ref-18)、[第37章 画面37-12a](37-access-tokens.md#ch37-screen-verify-32-04-a)）。

<a id="ch39-observe-traverse-vs-deny" name="ch39-observe-traverse-vs-deny"></a>

#### 4.6.2 トラバースチェックのバイパス（SeChangeNotifyPrivilege）と子ファイルの明示拒否を確認する

> [!WARNING]
> メンバーサーバー上で検証用のローカル標準ユーザーと一時フォルダー（`C:\Temp\trav-test`）を作成し、親フォルダーのアクセス許可を外したうえで子ファイルへ許可・明示拒否を設定します。ローカル管理者権限の PowerShell を使い、確認後は一時フォルダーと検証用ユーザーを削除してください。

[2.4.1節](#ch39-ntfs-permissions-fed564e)と[2.4.5節](#ch39-observe-bypass-traverse-checking)で述べた `SeChangeNotifyPrivilege`（`Bypass traverse checking`）は、標準ユーザーにも既定で `Enabled` になっています。親フォルダーに一切のアクセス許可がない状態でも、子ファイル自身に読み取り許可があればフルパス指定で開けること、そして子ファイルへ明示の拒否 ACE を追加すると直ちに拒否へ転じることを実機で確かめます。

```powershell
# 1. 管理者 PowerShell で親フォルダー（Administrators/SYSTEM のみ）と子ファイル（u-trav に Read）を作る
$pw = ConvertTo-SecureString ([guid]::NewGuid().ToString('N') + 'Aa1!') -AsPlainText -Force
New-LocalUser -Name 'u-trav' -Password $pw | Out-Null
$root = 'C:\Temp\trav-test'
New-Item -ItemType Directory -Force "$root\sub" | Out-Null
Set-Content "$root\sub\target.txt" 'traverse payload'
icacls $root /inheritance:r /grant 'NT AUTHORITY\SYSTEM:(OI)(CI)(F)' /grant 'BUILTIN\Administrators:(OI)(CI)(F)'
icacls "$root\sub\target.txt" /grant 'u-trav:(R)'
icacls $root
icacls "$root\sub\target.txt"

# 2. 標準ユーザー u-trav のセッションで特権・親フォルダー列挙・子ファイル読み取りを確認する
whoami; whoami /priv | Select-String 'SeChangeNotifyPrivilege'
Get-ChildItem $root
Get-Content "$root\sub\target.txt"

# 3. 管理者 PowerShell で子ファイルへ明示の Deny Read を追加し、u-trav で再度読み取りを試す
icacls "$root\sub\target.txt" /deny 'u-trav:(R)'
# （u-trav 側で実行）Get-Content "$root\sub\target.txt"

# 4. 確認後に管理者 PowerShell で一時フォルダーと検証用ユーザーを削除する
# Remove-Item 'C:\Temp\trav-test' -Recurse -Force
# Remove-LocalUser -Name 'u-trav'
```

<a id="ch39-screen-verify-39-23" name="ch39-screen-verify-39-23"></a>

![画面39-19 親フォルダーへの権限がない標準ユーザーによる子ファイル読み取り成功と明示拒否 ACE による遮断](../images/captures/VERIFY-39-23.png)

**画面39-19**　親フォルダーへの権限がない標準ユーザーによる子ファイル読み取り成功と明示拒否 ACE による遮断

[画面39-19](#ch39-screen-verify-39-23)では、親フォルダーが `NT AUTHORITY\SYSTEM:(F)` と `BUILTIN\Administrators:(OI)(CI)(F)` のみ、子ファイル `target.txt` が標準ユーザーへの直接許可 `:(R)` を持つ状態で、操作ごとに結果が次のように分かれます。

| 実行した操作 | 結果 | 理由 |
| --- | --- | --- |
| `whoami /priv`（`SeChangeNotifyPrivilege`） | `Bypass traverse checking` が `Enabled` | 標準ユーザーにも既定で有効な特権であり、途中フォルダーの `FILE_TRAVERSE` 検査を省略する[[13]](#ch39-ref-13)[[29]](#ch39-ref-29) |
| `Get-ChildItem C:\Temp\trav-test` | `Access to the path '...' is denied.` | 親フォルダー自身の一覧取得（List Folder）はバイパス対象ではなく、親の DACL で拒否される |
| `Get-Content C:\Temp\trav-test\sub\target.txt`（拒否 ACE 追加前） | `traverse payload`（成功） | 途中経路の通過検査が省略され、最終対象 `target.txt` の DACL にある `:(R)` で許可される |
| `icacls ... /deny "u-trav:(R)"` 後の `Get-Content` | `Get-Content: Access is denied` | `SeChangeNotifyPrivilege` は途中経路の通過だけを省略し、最終対象自身の明示拒否 `(DENY)(R)` はバイパスしない |

親フォルダーから標準ユーザーの許可を外しただけでは、配下のファイルのフルパスを知る利用者の読み取りを止められません。機密ファイルは親フォルダーの隠蔽ではなく、最終対象自身の DACL（継承の整理と適切な許可・拒否設計）で保護する必要があります。

<a id="ch39-observe-registry-permissions" name="ch39-observe-registry-permissions"></a>

### 4.7 レジストリキーの ACL を確認する

同じレジストリキーの ACL を、PowerShell とレジストリエディターで表示します（[3.1節](#ch39-registry-permissions)）。

<a id="ch39-screen-verify-34-05-a-section" name="ch39-screen-verify-34-05-a-section"></a>

#### 4.7.1 検証用レジストリキー DemoAppKey の ACL

> [!WARNING]
> 昇格した PowerShell で検証用レジストリキー `HKLM:\SOFTWARE\DemoAppKey` を作成します（ローカル Administrators 権限が必要です）。既存の OS・製品のキーは変更せず、確認後は `Remove-Item 'HKLM:\SOFTWARE\DemoAppKey' -Recurse -Force` で削除してください。

クライアント端末上で、検証用レジストリキーと値を作成し、PowerShell の `Get-Acl`、`regedit.exe` の右クリックメニュー、および昇格していない PowerShell からの読み書き結果を比較します（仕組みは[3.1節](#ch39-registry-permissions)）。

```powershell
# 昇格した PowerShell で検証用キーと値を作成し、ACL を表示する
New-Item -Path 'HKLM:\SOFTWARE\DemoAppKey' -Force | Out-Null
New-ItemProperty -Path 'HKLM:\SOFTWARE\DemoAppKey' -Name 'Setting1' -Value 1 -PropertyType DWord -Force | Out-Null
(Get-Acl 'HKLM:\SOFTWARE\DemoAppKey').Access |
    Format-Table IdentityReference, RegistryRights, AccessControlType, IsInherited -AutoSize

# 昇格していない PowerShell で値の読み取りと更新を試す
Get-ItemProperty -Path 'HKLM:\SOFTWARE\DemoAppKey' -Name 'Setting1'
Set-ItemProperty -Path 'HKLM:\SOFTWARE\DemoAppKey' -Name 'Setting1' -Value 2

# 確認後に昇格した PowerShell で検証用レジストリ キーを削除する
Remove-Item -Path 'HKLM:\SOFTWARE\DemoAppKey' -Recurse -Force
```

<a id="ch39-screen-verify-34-05-a" name="ch39-screen-verify-34-05-a"></a>

![画面39-20a 検証用レジストリキーの ACL](../images/captures/VERIFY-39-05-a.png)

**画面39-20a**　検証用レジストリキーの ACL

<a id="ch39-screen-verify-34-05-b" name="ch39-screen-verify-34-05-b"></a>

![画面39-20b キーの右クリック メニュー（Permissions がある）](../images/captures/VERIFY-39-05-b.png)

**画面39-20b**　キーの右クリック メニュー（Permissions がある）

昇格した PowerShell で検証用レジストリキー `HKLM:\SOFTWARE\DemoAppKey` と値 `Setting1` を作り、ACL 表示、`regedit.exe` のメニュー、昇格していない PowerShell からの操作を比べると、[画面39-20a](#ch39-screen-verify-34-05-a)〜[画面39-20d](#ch39-screen-verify-34-05-d)のようになります。

- [画面39-20a](#ch39-screen-verify-34-05-a)（`Get-Acl` の `.Access` を表形式で表示）：`BUILTIN\Users` が `ReadKey`、`BUILTIN\Administrators`・`NT AUTHORITY\SYSTEM`・`CREATOR OWNER` が `FullControl`、`APPLICATION PACKAGE AUTHORITY\ALL APPLICATION PACKAGES` と AppContainer の SID（`S-1-15-3-1024-…`）が `ReadKey` で、すべて `Allow`、`IsInherited` は `True`（親の `SOFTWARE` から継承）です。
- [画面39-20b](#ch39-screen-verify-34-05-b)：regedit で検証用キーを右クリックしたメニューには `Permissions...` があります。

<a id="ch39-screen-verify-34-05-c" name="ch39-screen-verify-34-05-c"></a>

![画面39-20c 値の右クリック メニュー（Permissions がない）](../images/captures/VERIFY-39-05-c.png)

**画面39-20c**　値の右クリック メニュー（Permissions がない）

[画面39-20c](#ch39-screen-verify-34-05-c)は、右ペインの値 `Setting1` を右クリックしたメニューです。項目は `Modify...`、`Modify Binary Data...`、`Delete`、`Rename` だけで、`Permissions` はありません。アクセス許可の対象はキーで、値にはアクセス許可の項目がないことが分かります。

<a id="ch39-screen-verify-34-05-d" name="ch39-screen-verify-34-05-d"></a>

![画面39-20d 値の読み取りは成功し、設定は拒否される](../images/captures/VERIFY-39-05-d.png)

**画面39-20d**　値の読み取りは成功し、設定は拒否される

[画面39-20d](#ch39-screen-verify-34-05-d)は昇格していない PowerShell で、`Get-ItemProperty` は `Setting1 : 1` を返しますが、`Set-ItemProperty` で値 `Setting1` に `2` を設定する操作は `Requested registry access is not allowed.`（`SecurityException`）で失敗します。操作した利用者は Administrators のメンバーですが、昇格していないトークンでは Administrators が拒否専用なので、適用されるのは `BUILTIN\Users` の `ReadKey` だけです。`ReadKey` には値の設定（`KEY_SET_VALUE`）が含まれないため、値は読み取れますが設定できません[[16]](#ch39-ref-16)[[18]](#ch39-ref-18)。

<a id="ch39-observe-service-permissions" name="ch39-observe-service-permissions"></a>

### 4.8 サービスと SCM のセキュリティ記述子を確認する

[SCM と個々のサービス](#ch39-service-permissions)は別のオブジェクトです。セキュリティ記述子をそれぞれ表示して比べます。

<a id="ch39-screen-verify-34-06-a-section" name="ch39-screen-verify-34-06-a-section"></a>

#### 4.8.1 DemoSvc と SCM のセキュリティ記述子（SDDL）

> [!WARNING]
> 検証用のダミーサービス `DemoSvc` を作成して SDDL を変更します（ローカル Administrators 権限が必要です）。既存の OS・業務サービスの SDDL は書き換えず、確認後は昇格した PowerShell で `sc.exe delete DemoSvc` を実行して削除してください。

メンバーサーバー上で、検証用サービス `DemoSvc` と `scmanager`（SCM）のセキュリティ記述子を `sc.exe sdshow` で確認し、利用者に状態の照会・開始・停止のみを許可して構成照会（`CC`）・変更（`DC`）を外したときの `sc.exe` 各サブコマンドの結果を比べます（仕組みは[3.2節](#ch39-service-permissions)）。

```powershell
# 昇格した PowerShell で検証用サービスを作成し、既定の SDDL と SCM の SDDL を表示する
sc.exe create DemoSvc binPath= "$env:TEMP\none.exe"
sc.exe sdshow DemoSvc

# 対象利用者に LC・RP・WP・LO・RC だけを与え、IU・SU の ACE を外した SDDL へ変更する
$sid = ([System.Security.Principal.NTAccount]'AD\user01').Translate([System.Security.Principal.SecurityIdentifier]).Value
sc.exe sdset DemoSvc ('D:(A;;CCDCLCSWRPWPDTLOCRSDRCWDWO;;;BA)(A;;CCLCSWRPWPDTLOCRSDRCWDWO;;;SY)(A;;LCRPWPLORC;;;' + $sid + ')')
sc.exe sdshow DemoSvc
sc.exe sdshow scmanager

# 昇格していない PowerShell（AD\user01）で状態照会・開始・停止・構成照会を試す
sc.exe query DemoSvc
sc.exe start DemoSvc
sc.exe stop DemoSvc
sc.exe qc DemoSvc
sc.exe config DemoSvc start= demand

# 確認後に昇格した PowerShell で検証用サービスを削除する
sc.exe delete DemoSvc
```

<a id="ch39-screen-verify-34-06-a" name="ch39-screen-verify-34-06-a"></a>

![画面39-21a DemoSvc と SCM のセキュリティ記述子（SDDL）](../images/captures/VERIFY-39-06-a.png)

**画面39-21a**　DemoSvc と SCM のセキュリティ記述子（SDDL）

<a id="ch39-screen-verify-34-06-b" name="ch39-screen-verify-34-06-b"></a>

![画面39-21b 権限を絞った後の sc.exe の結果](../images/captures/VERIFY-39-06-b.png)

**画面39-21b**　権限を絞った後の sc.exe の結果

昇格した PowerShell で `sc.exe create DemoSvc binPath= "$env:TEMP\none.exe"` によりサービスを作り、`sc.exe sdshow` と `sc.exe sdset` でセキュリティ記述子を表示・変更してから、昇格していない PowerShell で `sc.exe` を実行すると、[画面39-21a](#ch39-screen-verify-34-06-a)・[画面39-21b](#ch39-screen-verify-34-06-b)のようになります。

- [画面39-21a](#ch39-screen-verify-34-06-a)（記述子の確認と変更）：既定の `sdshow` は `D:(A;;CCLCSWRPWPDTLOCRRC;;;SY)(A;;CCDCLCSWRPWPDTLOCRSDRCWDWO;;;BA)(A;;CCLCSWLOCRRC;;;IU)(A;;CCLCSWLOCRRC;;;SU)S:(AU;FA;CCDCLCSWRPWPDTLOCRSDRCWDWO;;;WD)` です。`sdset` で `BA` と `SY` に加えて利用者に `LCRPWPLORC` だけを与えると、末尾が `-1479` の SID の行へ置き換わります。続く `sdshow scmanager` は `D:(A;;CC;;;AU)(A;;CCLCRPRC;;;IU)…` で始まる SCM の別の記述子です。
- [画面39-21b](#ch39-screen-verify-34-06-b)（昇格していない PowerShell での実行結果）：`query` は `STOPPED`（`WIN32_EXIT_CODE : 1077`）、`start` は `StartService FAILED 2`（`The system cannot find the file specified.`）、`stop` は `ControlService FAILED 1062`（`The service has not been started.`）、`config` と `qc` は `OpenService FAILED 5`（`Access is denied.`）になります。

昇格していないトークンでは `BA` の ACE は適用されず、利用者自身の ACE（`LCRPWPLORC`：状態照会 `LC`・開始 `RP`・停止 `WP`・問い合わせ `LO`・記述子読み取り `RC`）だけが適用されます[[14]](#ch39-ref-14)[[15]](#ch39-ref-15)。構成照会（`CC`）と構成変更（`DC`）を含まないうえ `IU` の ACE も外したため、`start` と `stop` はアクセスチェックで許可されてサービス状態側のエラーになる一方、`qc` と `config` は `OpenService` の時点でアクセス拒否（エラー `5`）になります。

<a id="ch39-access-verification" name="ch39-access-verification"></a>

### 4.9 実効アクセスを検証する順序を確認する

実効アクセスは、主体のトークン、リソースの種類ごとの許可の層、要求したマスクの組み合わせで決まります（仕組みは[2.2節](#ch39-object-rights)と[2.3節](#ch39-effective-access)）。アクセスが期待と違うときは、次の順に1つずつ確かめてください。

1. **実際の主体の特定**：対話ユーザー、サービスアカウント、コンピューターアカウント、偽装ユーザー、別資格情報のどれで操作したかを調べます。
2. **実際のトークンの確認**：操作するプロセスと同じコンテキストで `whoami /all` を実行し、有効な SID と拒否専用の SID、グループ、特権、整合性レベルを調べます（リモートのログオン種別と主体はリソース側のログオン記録で確認します。[第37章 4.7節](37-access-tokens.md#ch37-token-diagnosis)）。
3. **対象と要求操作の記録**：ファイル、レジストリキー、サービス、識別名（[DN](../GLOSSARY.md#term-dn)）、対象サーバー／DC、マスク、GUID、API を記録します。
4. **前段の認証の確認**：Kerberos／NTLM、信頼境界、[選択的認証](../GLOSSARY.md#term-selective-authentication)、ログオン権を調べます。
5. **全認可層の確認**：共有、NTFS、MIC、AD 属性条件、サービス DACL、アプリケーションロールの各層を個別に調べます。
6. **正規順序と継承元の確認**：明示／継承の区別、祖先階層、保護フラグ、`ObjectType`／`InheritedObjectType` を確かめます。
7. **同一条件での正試験**：利用者、ロール、対象、操作、セッション更新条件、接続先 DC をそろえて許可対象の操作を試します。
8. **否定試験**：スコープ外の対象、無関係な属性、削除、DACL 変更、保護されたアカウントへの操作が拒否されることを確かめます。

［Effective Access］タブは、Windows Server 2012 R2 で LSASS へ追加された Authz RPC インターフェイスを通じて、リモートのリソースをマップ済みドライブ文字ではなく UNC パスで開いたときにファイルシステムと共有の両方のアクセス許可を評価し、どの部分がアクセスを制限しているかを表示します[[26]](#ch39-ref-26)。一方で、AD グループの計算、Windows トークンの実際の状態、条件付き ACE や中央アクセスポリシー（[第38章 3.5節](38-security-descriptors-acls.md#ch38-conditional-ace-cap)）、ネットワーク認証、既存のハンドル、暗号復号、アプリケーションロールまでを同一画面がすべて判断するとは限りません。GUI 結果と実操作が違うときは、計算対象のトークンと実行主体、要求マスク、認可層を比較します。再起動だけで済ませるとどの変更が結果を変えたのかの根拠が残らないため、変更前後で実効アクセスの条件を記録してください。

別名で接続しても認証される主体が同じか、別のログオンの種類でも想定したログオン条件になるかも、同じ手順で確かめてください。

ロールを外した後は、新しいトークンと新しいセッションで拒否されることを確認してください。既存のトークンはグループ変更後も残るため、古いセッションでどの操作が継続できるかも別に記録してください。「一度アクセス拒否が出た」だけでは他の許可経路がない証明になりません。

サービス再起動ロールなら、対象サービスの Start/Stop は成功しても、Change Config、実行ファイル書き込み、DACL 変更、他サービス操作は拒否されることを試してください。AD 属性担当なら、許可属性は更新できても、パスワードリセット、グループメンバー、証明書とアカウントの対応付け、Owner/DACL 変更、特権オブジェクトは拒否されることを確認してください。業務タスクの成功と、再委任や権限昇格をしないことを、同じ検証表に置きます。

<a id="ch39-access-verification-793e36a" name="ch39-access-verification-793e36a"></a>

#### 4.9.1 許可変更と既存のハンドル

> [!WARNING]
> テスト用フォルダーとファイルを作成し、開いたままのファイルストリームに対して ACE の削除と書き込みを試します。専用の検証用フォルダー（例：`$env:TEMP\Handle`）を作成して実施し、確認後はストリームを閉じてテスト用フォルダーを削除します。

多くの Windows のオブジェクトへのアクセスでは、対象を開く（open）ときのアクセスチェックで、許可されたアクセス権がハンドルに対応付けられます。その後 DACL が変わっても、すでに開いたハンドルの権利は、再評価されず、開いた時点のまま残ります。アプリケーションが各操作で独自に再認可する場合は、この限りではありません。権限撤回の要件が「今後の新しく開く操作を防ぐ」のか「現在のセッションも止める」のかを、先に決めてください。クライアント端末上でファイルを開いてから ACE を外し、既存ハンドルと新規オープンで結果が分かれる流れを[図39-13](#figure-39-permissions-12)に示します。

<a id="figure-39-permissions-12" name="figure-39-permissions-12"></a>

![図39-13 開いたハンドルは権利を保つ](../images/39-permissions-12.png)

**図39-13**　開いたハンドルは権利を保つ

[図39-13](#figure-39-permissions-12)から読み取れるように、プロセスがファイルを開いた時点で評価された権利はハンドルに対応付けられます。その後にファイルから ACE を外しても、すでに開いたハンドルの権利は即座には取り消されません。そのため、開いたままのハンドルによる書き込みは成功し続ける一方、あらためてファイルを開く操作は変更後の DACL で再評価されて拒否されます。

```powershell
# 0. ローカル Administrators に所属する AD\user01 の昇格した PowerShell でテスト用フォルダーとファイル h.txt を用意する
$d = "$env:TEMP\Handle"
New-Item -ItemType Directory -Force $d | Out-Null
Set-Content "$d\h.txt" 'start'
icacls $d /inheritance:r /grant 'BUILTIN\Administrators:(OI)(CI)(F)' /grant 'AD\user01:(OI)(CI)(M)' | Out-Null

# 1. 同じ利用者（AD\user01）の昇格していない PowerShell でファイルを開いたまま保持し、ACE 削除後に書き込みと再オープンを比べる
$d = "$env:TEMP\Handle"
$fs = [System.IO.File]::Open("$d\h.txt", 'Open', 'ReadWrite', 'ReadWrite')
# （手順 0 の昇格した PowerShell で icacls "$env:TEMP\Handle" /remove 'AD\user01' を実行）
$b = [System.Text.Encoding]::ASCII.GetBytes('ABC')
$fs.Write($b, 0, 3); $fs.Flush(); $fs.Close()
$fs2 = [System.IO.File]::Open("$d\h.txt", 'Open', 'ReadWrite', 'ReadWrite')
```

<a id="ch39-screen-verify-34-08-a" name="ch39-screen-verify-34-08-a"></a>

![画面39-22a ACE を外した後も開いたハンドルでの書き込みは成功する](../images/captures/VERIFY-39-08-a.png)

**画面39-22a**　ACE を外した後も開いたハンドルでの書き込みは成功する

[画面39-22b](#ch39-screen-verify-34-08-b)では、昇格した PowerShell でアクセス許可を変更した後の ACL とファイルの内容を表示しています。確認コマンドは次のとおりです。

```powershell
$d = "$env:TEMP\Handle"
icacls "$d\h.txt"
Get-Content "$d\h.txt"

# 確認後に昇格した PowerShell で検証用フォルダーを削除する
Remove-Item $d -Recurse -Force
```

<a id="ch39-screen-verify-34-08-b" name="ch39-screen-verify-34-08-b"></a>

![画面39-22b ACE を外した後の ACL とファイルの内容](../images/captures/VERIFY-39-08-b.png)

**画面39-22b**　ACE を外した後の ACL とファイルの内容

利用者の昇格していない PowerShell で、その利用者に `(M)` を付けたフォルダー `$env:TEMP\Handle` のファイル `h.txt` を開いたまま、そのフォルダーから利用者の ACE を外すと、[画面39-22a](#ch39-screen-verify-34-08-a)・[画面39-22b](#ch39-screen-verify-34-08-b)のようになります。

- [画面39-22a](#ch39-screen-verify-34-08-a)（開いたハンドルでの書き込みと再オープン）：`[System.IO.File]::Open("$d\h.txt",'Open','ReadWrite','ReadWrite')` で開いた `$fs` を閉じないまま `icacls "$env:TEMP\Handle" /remove` で利用者の ACE を外した後も、`$fs.Write($b,0,3); $fs.Flush()` はエラーなく成功します。一方、新しく開く `$fs2` は `Access to the path ... is denied.` で拒否されます（昇格していないトークンでは Administrators が拒否専用のため、ACE を外した後の利用者には適用される ACE がありません）。
- [画面39-22b](#ch39-screen-verify-34-08-b)（変更後の ACL とファイル内容）：昇格した PowerShell で確認すると、`icacls h.txt` は `BUILTIN\Administrators:(I)(F)` だけになり、`Get-Content` は `ABCrt` を返します（元の `start` の先頭3文字が `ABC` に置き換わっています）。

アクセスチェックはハンドルを開くときに行われ、許可されたアクセス権はハンドルに対応付けられます。そのため、ACE を外した後も、すでに開いたハンドルでの書き込みは続き、新しく開く操作だけが拒否されます。

グループ所属を変えても既存プロセスのトークンは変わらず、DACL を変えてもすでに開いたハンドルの権利は残り、ログオン権を変えても既存のログオンセッションは続きます。発行済みの Kerberos チケットも有効期間が切れるまで残ります。そのため、緊急の撤回では、対象のセッションやプロセスの停止、アカウント制限などを含むインシデント対応が必要になる場合があります。その影響は業務停止を伴うので、通常のロール棚卸しとは別に、正式なインシデント対応手順と承認を経て実施します。

SMB、LDAP、[Active Directory Web Services](../GLOSSARY.md#term-adws)（ADWS）などの通信の成否は、実効許可とは別に決まります。接続（TCP 445、LDAP、ADWS）に届くこと、認証が成功すること、要求したアクセスが許可されることは、別々の段階であり、それぞれ別に失敗し得ます。TLS や署名により接続が強化されても DACL のスコープは自動縮小されません。そのため、失敗を、接続、認証、要求マスク、アプリケーションロールの4つに分けて記録すると、どのスコープを直すべきかが明確になります。切り分けに使う4つの段階を[図39-14](#figure-39-permissions-14)に示します。

<a id="figure-39-permissions-14" name="figure-39-permissions-14"></a>

![図39-14 失敗を切り分ける4つの段階](../images/39-permissions-14.png)

**図39-14**　失敗を切り分ける4つの段階

[図39-14](#figure-39-permissions-14)の順に確認すれば、接続に届かない間は認証以降を調べる必要がなく、認証が通ってから要求マスク、アプリケーションのロールの順に調べられます。

<a id="ch39-summary" name="ch39-summary"></a>

## まとめ

実効アクセスは、主体のアクセストークン、リソースごとのアクセス許可と特権、要求マスク、およびアクセス経路上の許可の層をすべて満たすかどうかで決まります。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| アクセス許可、特権、ログオン権はどこに設定され、何を制御するか | アクセス許可は対象オブジェクトの DACL で個別操作を制御し、特権とログオン権は各コンピューターのローカルセキュリティポリシーでシステム操作やログオン可否を制御します | [2.1 認証と認可、許可と特権](#ch39-authentication-authorization) |
| 同じ「読み取り」や「書き込み」でもリソースごとに結果が違うのはなぜか | 汎用アクセス権が対象の型（ファイル、サービス、AD オブジェクトなど）ごとに異なる型固有ビットへ展開されるためです | [2.2 要求マスクと型固有の権利](#ch39-object-rights) |
| 許可と拒否の ACE が混在するとき、実効アクセスはどう決まるか | 正規順序（明示優先、同階層で Deny 先行）で要求ビットを順に評価し、全ビットが満たされるか拒否に当たった時点で決まります | [2.3 ACE の順序と実効アクセス](#ch39-effective-access) |
| 子ファイル自身に `DELETE` を拒否する ACE を付けても削除できることがあるのはなぜか | NTFS でも AD DS でも、親コンテナーに `Delete Child` があれば子自身の `DELETE` とは独立して削除が許可されるためです | [2.4 NTFS のファイルとフォルダー](#ch39-ntfs-permissions)、[2.6 AD DS のオブジェクトと属性のアクセス許可](#ch39-ad-permissions) |
| SMB 共有経由とローカルパス経由で同じファイルへの書き込み結果が変わるのはなぜか | ローカル経路は NTFS DACL のみで判定されるのに対し、SMB 経由では共有のアクセス許可と NTFS DACL の双方で要求ビットが許可される必要があるためです | [2.5 SMB 共有と NTFS の二層の許可](#ch39-smb-ntfs-access) |
| AD DS で単一属性の委任とプロパティセットの委任はどう違うか | 属性の `schemaIDGUID` はその1属性だけを対象にするのに対し、プロパティセットの `rightsGuid` は同じ `attributeSecurityGUID` を持つ複数属性すべてに適用されます | [2.6 AD DS のオブジェクトと属性のアクセス許可](#ch39-ad-permissions) |
| `SeBackupPrivilege` を持つ昇格プロセスでも通常の `Get-Content` が拒否され `robocopy /B` が成功するのはなぜか | 特権が ACL を越えて働くのは、トークンに特権があり、有効化され、さらにバックアップセマンティクスを使う API で開いたときに限られるためです | [2.7 特権とアクセス許可の関係](#ch39-privileges) |
| サービスの再起動だけを委任するときに分離すべき記述子はどれか | サービス本体の `Start`／`Stop` だけを許可し、構成変更（`SERVICE_CHANGE_CONFIG`）や SCM・構成レジストリ・実行ファイルの変更権限と分離します | [3.2 Windows サービスの許可](#ch39-service-permissions) |
| 許可を外した直後に開いたままのファイルへ書き込めるのはなぜか | アクセスチェックは対象を開く時点で行われ、許可された権利がハンドルに対応付けられるため、変更後に新しく開く操作だけが拒否されます | [4.9 実効アクセスを検証する順序を確認する](#ch39-access-verification) |

<a id="ch39-related" name="ch39-related"></a>

関係する章は次のとおりです。

- 認証した主体の SID と特権から作るアクセストークン：[第37章](37-access-tokens.md#ch37-overview)
- セキュリティ記述子、ACL、ACE の評価順序と継承：[第38章](38-security-descriptors-acls.md#ch38-overview)
- SMB の NTLM 制限と認証強化：[第32章 3.5節](32-ntlm-authentication.md#ch32-restrict-ntlm)、[第62章 3.3節](62-security-attacks-defense-tier-model.md#ch62-ntlm-protection)
- OU や対象オブジェクトに範囲を絞った管理権限の委任：[第41章](41-administrative-delegation.md#ch41-overview)
- JEA による管理操作の限定：[第60章 2.3節](60-privileged-access.md#ch60-jit-jea)
- 症状からの横断的な診断：[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)

[第40章](40-claims-compound-auth-dac.md#ch40-overview)では、ユーザーやデバイスの属性をクレームとしてチケットへ載せ、条件付き ACE や中央アクセスポリシーで認可を拡張する仕組みを説明します。

<a id="ch39-references" name="ch39-references"></a>

## 参考資料

- [1] <a id="ch39-ref-1" name="ch39-ref-1"></a>How Permissions Work（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc783530(v=ws.10)
- [2] <a id="ch39-ref-2" name="ch39-ref-2"></a>Order of ACEs in a DACL。https://learn.microsoft.com/en-us/windows/win32/secauthz/order-of-aces-in-a-dacl
- [3] <a id="ch39-ref-3" name="ch39-ref-3"></a>Special Identity Groups（Owner Rights、Everyone、Authenticated Users など）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-special-identities-groups
- [4] <a id="ch39-ref-4" name="ch39-ref-4"></a>Mandatory Integrity Control。https://learn.microsoft.com/en-us/windows/win32/secauthz/mandatory-integrity-control
- [5] <a id="ch39-ref-5" name="ch39-ref-5"></a>Delegation of Control in AD DS（業務 task と OU の scope）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/delegation-control-wizard
- [6] <a id="ch39-ref-6" name="ch39-ref-6"></a>Appendix C: Protected Accounts and Groups。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/appendix-c--protected-accounts-and-groups-in-active-directory
- [7] <a id="ch39-ref-7" name="ch39-ref-7"></a>MS-ADTS: Blocking Implicit Owner Rights。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/fb7c101d-ec8b-4fbf-bca8-7d7c2d747d0c
- [8] <a id="ch39-ref-8" name="ch39-ref-8"></a>KB5008383: Active Directory permissions updates（第29文字の監査/強制条件）。https://support.microsoft.com/en-us/servicing/os/windows-server/2021/11/kb5008383-active-directory-permissions-updates-cve-2021-42291
- [9] <a id="ch39-ref-9" name="ch39-ref-9"></a>Standard access rights。https://learn.microsoft.com/windows/win32/secauthz/standard-access-rights
- [10] <a id="ch39-ref-10" name="ch39-ref-10"></a>ACCESS_MASK。https://learn.microsoft.com/windows/win32/secauthz/access-mask
- [11] <a id="ch39-ref-11" name="ch39-ref-11"></a>Requesting Access Rights to an Object。https://learn.microsoft.com/windows/win32/secauthz/requesting-access-rights-to-an-object
- [12] <a id="ch39-ref-12" name="ch39-ref-12"></a>Generic access rights。https://learn.microsoft.com/windows/win32/secauthz/generic-access-rights
- [13] <a id="ch39-ref-13" name="ch39-ref-13"></a>File security and access rights。https://learn.microsoft.com/windows/win32/fileio/file-security-and-access-rights
- [14] <a id="ch39-ref-14" name="ch39-ref-14"></a>Service Security and Access Rights。https://learn.microsoft.com/windows/win32/services/service-security-and-access-rights
- [15] <a id="ch39-ref-15" name="ch39-ref-15"></a>ACE Strings。https://learn.microsoft.com/windows/win32/secauthz/ace-strings
- [16] <a id="ch39-ref-16" name="ch39-ref-16"></a>Registry Key Security and Access Rights。https://learn.microsoft.com/windows/win32/sysinfo/registry-key-security-and-access-rights
- [17] <a id="ch39-ref-17" name="ch39-ref-17"></a>Description of User Account Control and remote restrictions in Windows Vista。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/user-account-control-and-remote-restriction
- [18] <a id="ch39-ref-18" name="ch39-ref-18"></a>How User Account Control works。https://learn.microsoft.com/windows/security/application-security/application-control/user-account-control/how-it-works
- [19] <a id="ch39-ref-19" name="ch39-ref-19"></a>4672(S): Special privileges assigned to new logon。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4672
- [20] <a id="ch39-ref-20" name="ch39-ref-20"></a>robocopy。https://learn.microsoft.com/windows-server/administration/windows-commands/robocopy
- [21] <a id="ch39-ref-21" name="ch39-ref-21"></a>Access Control and Object Deletion。https://learn.microsoft.com/windows/win32/ad/access-control-and-object-deletion
- [22] <a id="ch39-ref-22" name="ch39-ref-22"></a>Personal-Information property set。https://learn.microsoft.com/windows/win32/adschema/r-personal-information
- [23] <a id="ch39-ref-23" name="ch39-ref-23"></a>Control Access Rights (AD DS)。https://learn.microsoft.com/windows/win32/ad/control-access-rights
- [24] <a id="ch39-ref-24" name="ch39-ref-24"></a>Change a Windows Active Directory and LDS user password through LDAP。https://learn.microsoft.com/troubleshoot/windows-server/active-directory/change-windows-active-directory-user-password
- [25] <a id="ch39-ref-25" name="ch39-ref-25"></a>Reducing the Active Directory Attack Surface。https://learn.microsoft.com/windows-server/identity/ad-ds/plan/security-best-practices/reducing-the-active-directory-attack-surface
- [26] <a id="ch39-ref-26" name="ch39-ref-26"></a>How to evaluate effective permissions for resources on remote computers。https://learn.microsoft.com/troubleshoot/windows-server/windows-security/access-checks-windows-apis-return-incorrect-results
- [27] <a id="ch39-ref-27" name="ch39-ref-27"></a>Pwd-Last-Set attribute。https://learn.microsoft.com/windows/win32/adschema/a-pwdlastset
- [28] <a id="ch39-ref-28" name="ch39-ref-28"></a>Owner of a New Object。https://learn.microsoft.com/windows/win32/secauthz/owner-of-a-new-object
- [29] <a id="ch39-ref-29" name="ch39-ref-29"></a>Checking for Traverse Privilege on IRP_MJ_CREATE。https://learn.microsoft.com/windows-hardware/drivers/ifs/checking-for-traverse-privilege-on-irp-mj-create
- [30] <a id="ch39-ref-30" name="ch39-ref-30"></a>Domain-wide updates（`adprep /domainprep` による既定 ACE の追加）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/domain-wide-updates
- [31] <a id="ch39-ref-31" name="ch39-ref-31"></a>Control SMB signing behavior（Windows Server 2025・Windows 11 24H2 の既定 SMB 署名要件とゲスト無効化）。https://learn.microsoft.com/en-us/windows-server/storage/file-server/smb-signing
- [32] <a id="ch39-ref-32" name="ch39-ref-32"></a>SMB security hardening in Windows Server and Windows Client（SMB 署名の既定、認証レート制限と NTLM ブロック）。https://learn.microsoft.com/en-us/windows-server/storage/file-server/smb-security-hardening
- [33] <a id="ch39-ref-33" name="ch39-ref-33"></a>What is Server Message Block signing?（ドメインコントローラーの SMB 署名要求）。https://learn.microsoft.com/en-us/windows-server/storage/file-server/smb-signing-overview

[前の章：第38章](38-security-descriptors-acls.md)｜[目次](../README.md#章一覧)｜[次の章：第40章](40-claims-compound-auth-dac.md)
