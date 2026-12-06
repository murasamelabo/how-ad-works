# セキュリティ設定拡張の仕組み

[前の章：第46章](46-administrative-templates.md)｜[目次](../README.md#章一覧)｜[次の章：第48章](48-scripts.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象: Windows Server 2025 のドメインコントローラー（DC）・メンバーサーバー、2016/2019/2022、サポート対象の Windows クライアント。

<a id="ch47-key-points" name="ch47-key-points"></a>

**この章のキーポイント**

- セキュリティ設定拡張は、レジストリ値だけでは表せないアカウント、特権、サービス、ファイルやレジストリのアクセス許可を[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）内の設定ファイル（`GptTmpl.inf` など）に保存します。端末側では[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）とセキュリティエンジンがその内容を読み取り、システムの API を通じて実効状態を構成します。
- [DC](../GLOSSARY.md#term-dc) は、アカウントポリシー（パスワード・アカウントロックアウト・[Kerberos](../GLOSSARY.md#term-kerberos)）と、Administrator・Guest アカウントの有効・無効（2つ）と名前の変更（2つ）、ログオン時間外の強制ログオフ（1つ）の5つのセキュリティオプションを、ドメインのルートにリンクした GPO から取得します。メンバーコンピューターの[組織単位](../GLOSSARY.md#term-ou)（OU）にリンクした設定は、その端末のローカルアカウントにだけ適用されます。
- [高度な監査ポリシー](../GLOSSARY.md#term-advanced-audit-policy)は基本監査とは別のファイル（`audit.csv`）に保存され、別の拡張（Audit CSE）で処理されます。監査の設定が意図どおりかは、端末の実効設定（`auditpol`）と実際のイベントを照合して確かめます。
- ファイルやレジストリの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）や Restricted Groups のメンバー変更などは、GPO を未構成に戻したりリンクを外したりするだけでは元の状態へ戻らないため、適用前に現状を記録し回復手順を用意します。

**目次**

- [1. 概要：セキュリティ設定拡張とは何か](#ch47-overview)
  - [1.1 セキュリティ設定拡張とは何か](#ch47-overview-e38dbed)
  - [1.2 セキュリティ設定を端末のデータベースへ反映するメリット](#ch47-overview-2ca3521)
  - [1.3 全体像](#ch47-overview-2295c44)
- [2. 基本：セキュリティ設定拡張を成り立たせる仕組み](#ch47-basics)
  - [2.1 セキュリティ設定拡張の役割と範囲](#ch47-security-settings-purpose)
  - [2.2 構成要素と役割の分担](#ch47-security-components)
  - [2.3 処理の順序と競合](#ch47-security-processing)
  - [2.4 アカウントポリシーが適用される範囲](#ch47-account-policy)
  - [2.5 ユーザー権利とログオン制御](#ch47-user-rights)
  - [2.6 Restricted Groups](#ch47-restricted-groups)
  - [2.7 サービス、ファイル、レジストリのセキュリティ](#ch47-resource-security)
  - [2.8 基本監査と高度な監査](#ch47-audit-policy)
  - [2.9 永続性と「未構成」](#ch47-settings-persistence)
  - [2.10 セキュリティオプション](#ch47-security-options)
  - [2.11 状態の確認に使う値とコマンド](#ch47-observations)
- [3. 詳細：セキュリティ設定拡張を支える内部の構造とベースライン](#ch47-details)
  - [3.1 保存構造と設定の種類](#ch47-security-payloads)
  - [3.2 移行とバックアップ](#ch47-security-migration)
  - [3.3 Windows Server 2025 のベースライン](#ch47-role-baselines)
  - [3.4 設定値・既定値・上限の一覧](#ch47-settings-limits)
- [4. 実機で確かめる：セキュリティ設定と監査の動作](#ch47-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch47-ho-tools)
  - [4.2 secedit.sdb の配置と secedit /analyze による非破壊分析を確認する](#ch47-observe-secedit-analyze)
  - [4.3 ローカルとドメインのパスワード ポリシーを確認する](#ch47-observe-account-policy)
  - [4.4 書き出したユーザー権利の範囲を確認する](#ch47-observe-user-rights)
  - [4.5 Restricted Groups の適用前後のメンバーを確認する](#ch47-observe-restricted-groups)
  - [4.6 端末で有効な監査サブカテゴリを確認する](#ch47-audit-policy-cfc3a86)
  - [4.7 セキュリティ設定の適用結果と展開の影響を確認する](#ch47-security-diagnosis)
- [まとめ](#ch47-summary)
- [参考資料](#ch47-references)

<a id="ch47-overview" name="ch47-overview"></a>

## 1. 概要：セキュリティ設定拡張とは何か

<a id="ch47-overview-e38dbed" name="ch47-overview-e38dbed"></a>

### 1.1 セキュリティ設定拡張とは何か

[第42章](42-core-group-policy.md#ch42-overview)の[グループポリシー](../GLOSSARY.md#term-group-policy)基盤と[第46章](46-administrative-templates.md#ch46-overview)の[管理用テンプレート](../GLOSSARY.md#term-admx-adml)は、主にレジストリ値を端末へ配布します。これに対し、本章で扱うセキュリティ設定拡張（Security Settings Extension）は、アカウントポリシー、ユーザー権利、Restricted Groups、サービス、ファイルやレジストリの ACL、監査ポリシーといった OS のセキュリティ状態を GPO から構成する仕組みです[[1]](#ch47-ref-1)[[11]](#ch47-ref-11)。

セキュリティ設定拡張には、次の4つの特徴があります[[1]](#ch47-ref-1)[[7]](#ch47-ref-7)[[12]](#ch47-ref-12)。

| 特徴 | 内容 |
| --- | --- |
| 宣言的テンプレートとエンジンによる構成 | 編集拡張が設定テンプレート（`GptTmpl.inf` など）を GPO へ保存し、端末側の CSE と Security Configuration Engine（SCE）がシステム API を呼んで実効状態を構成する |
| 設定分野と適用先の境界 | アカウントポリシーはドメインルートにリンクした GPO がドメインアカウントへ、OU の GPO がメンバー端末のローカルアカウントへ適用される |
| 分野別の保存形式と拡張 | 伝統的なセキュリティ設定は `GptTmpl.inf` を Security CSE が処理し、高度な監査は `audit.csv` を専用の Audit CSE が処理する |
| 定期再適用と永続性 | Security CSE は既定で16時間ごとに未変更でも再適用する一方、ACL や履歴のない項目は GPO を解除しても自動では元に戻らない |

セキュリティ設定拡張の動作範囲と制約は次のとおりです[[1]](#ch47-ref-1)[[6]](#ch47-ref-6)[[11]](#ch47-ref-11)[[12]](#ch47-ref-12)。

| 保証すること | 保証しないこと |
| --- | --- |
| 適用対象の端末で Security CSE や Audit CSE が実行されると、GPO に保存された設定に従ってローカルセキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）、セキュリティアカウントマネージャー（[SAM](../GLOSSARY.md#term-sam)）、サービス、ACL、監査が構成されること | エディターの画面に設定が表示されるだけで、対象端末の実効状態が一致していることや、稼働中のプロセス・既存セッションへ即座に反映されること |
| Security CSE が既定で16時間ごとに再適用を行い、ローカルで変更された一部設定をポリシー値へ戻すこと | GPO のリンク解除や未構成化によって、ファイルやレジストリの ACL、Restricted Groups、高度な監査が適用前の状態へ自動で戻ること |
| ドメインルートにリンクした GPO のアカウントポリシーが DC のドメインアカウント既定値に反映されること | メンバー端末の OU にリンクした GPO でドメインアカウントのパスワードポリシーが上書きされること |

セキュリティ設定拡張の仕組みは、次の作業で必要になります。

- 運用：パスワードポリシーやログオン権利、監査設定が意図どおりに反映されない原因を、GPO に保存された設定・CSE の処理・端末の実効状態に分けて切り分ける
- セキュリティ：ログオン拒否権利や Restricted Groups による管理経路の喪失、ACL 置換によるシステム保護の破壊を防ぐ
- 移行とベースライン：Windows Server 2025 の Security Compliance Toolkit（SCT）ベースラインや OSConfig を、DC とメンバーサーバーに分けて競合なく展開する

<a id="ch47-overview-2ca3521" name="ch47-overview-2ca3521"></a>

### 1.2 セキュリティ設定を端末のデータベースへ反映するメリット

宣言テンプレートと専用 CSE・ローカルデータベースによる構成は、次の要件を満たします[[1]](#ch47-ref-1)[[11]](#ch47-ref-11)[[16]](#ch47-ref-16)。

- レジストリ値だけでは表現できない LSA のログオン権利・特権、SAM のアカウント規則、サービスの起動種別と ACL、NTFS のセキュリティ記述子を GPO で宣言的に配布すること
- GPO が変更されていない期間でも、端末側で手動変更されたセキュリティ設定のドリフトを定期的に是正すること
- 監査の粒度をカテゴリ単位からサブカテゴリ単位へ拡張しても、既存のセキュリティテンプレート構造を壊さずに共存させること

すべてのセキュリティ設定を管理用テンプレートの [`Registry.pol`](../GLOSSARY.md#term-registry-pol) へ直接書き込む方式では、LSA・SAM・サービスコントロールマネージャー（SCM）・ファイルシステムの内部整合性や[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）の解決、変更前の値の追跡を保証できません[[1]](#ch47-ref-1)[[11]](#ch47-ref-11)。また、仮にログオンや起動スクリプトで毎回コマンドを実行する方式では、優先順位の統合や非破壊の差分分析（`secedit /analyze`）を統一的に扱えません。

これに対し、[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT）の `GptTmpl.inf` に宣言を保存し、端末側の Security CSE（`scecli.dll`）と SCE（`scesrv.dll`）がローカルのセキュリティデータベース（`secedit.sdb`）へ履歴を記録しながら各システム API で構成する仕組みでは、システム内部の整合性を保ちつつ非破壊の差分分析まで統一的に行えます[[1]](#ch47-ref-1)[[11]](#ch47-ref-11)。さらに Security CSE は16時間ごとに未変更でも再適用を行います[[28]](#ch47-ref-28)。高度な監査のサブカテゴリは Windows Vista 以降で導入され、Windows Server 2008 R2／Windows 7 以降の GPO では `audit.csv` と専用の Audit CSE（`auditcse.dll`）へ分離されています[[7]](#ch47-ref-7)[[16]](#ch47-ref-16)。Windows Firewall と公開鍵ポリシーも独自の拡張で処理されます[[1]](#ch47-ref-1)。ドメイン内のユーザー群ごとにパスワード要件を変える用途には、GPO ではなく Fine-Grained Password Policy（FGPP）の Password Settings Object（PSO）を使います（[2.4.3節](#ch47-account-policy-88a0b2a)）[[4]](#ch47-ref-4)。

この設計では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 複数 GPO の統合と一覧置換・定期再適用 | 複数 GPO の競合規則と一覧置換の挙動、16時間再適用と反映タイミングを制御する | 適用対象選択、一覧置換による統合、`MaxNoGPOListChangesInterval`（960分） |
| ドメインとローカルのアカウントポリシー分離 | ドメインアカウント既定値、ユーザー群別要件、端末ローカルアカウント、Kerberos の適用範囲を分ける | ドメインルート GPO 参照、FGPP（PSO）、ローカル SAM 適用 |
| ログオン権利の許可・拒否優先と起動時反映 | 許可と拒否の優先関係、次回起動・次回ログオンでの反映、別ドメイン移行時の SID 変換を扱う | 5つの `SeDeny*` 優先規則、Migration Table |
| ローカルグループのメンバー置換と包含制御 | 既存メンバーを宣言一覧へ置き換えるか所属だけを確保するかを明確に分ける | Restricted Groups の `Members`（組込み Administrator 保護）と `Member Of` |
| サービス・ACL・イベントログの安全な構成 | 起動種別と稼働状態、ACL 継承と置換、ログ容量と保持方式の境界を保つ | System Services、File System／Registry ACL、Event Log 構成 |
| 基本監査と高度な監査の分離と実効値の確認 | カテゴリ監査とサブカテゴリ監査の競合を防ぎ、端末の実効設定と[システムアクセス制御リスト](../GLOSSARY.md#term-sacl)（SACL）を正確に把握する | `SCENoApplyLegacyAuditPolicy`、`audit.csv` と Audit CSE、`auditpol`、Global Object Access Auditing |
| 解除後も残る設定への回復設計 | GPO 解除時に自動復元されない設定を見極め、変更前の状態へ戻せるようにする | `secedit.sdb` の履歴境界、`secedit /export` と `auditpol /backup` による回復計画 |
| 端末の認証・ログオン動作を制御するレジストリ系オプション | [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）署名や NT LAN Manager（[NTLM](../GLOSSARY.md#term-ntlm)）、Microsoft アカウント制限などを役割別に構成する | Security Options（`GptTmpl.inf` の `[Registry Values]`） |

<a id="ch47-overview-2295c44" name="ch47-overview-2295c44"></a>

### 1.3 全体像

対象端末が GPO のテンプレートを取得してから、Security CSE と SCE を経てローカルデータベースへの記録と各システム API による実効状態の構成へ至る全体の流れを[図47-1](#figure-47-security-settings-01)に示します。

<a id="figure-47-security-settings-01" name="figure-47-security-settings-01"></a>

![図47-1 テンプレートの取得から実効状態の構成まで](../images/47-security-settings-01.png)

**図47-1**　テンプレートの取得から実効状態の構成まで

[図47-1](#figure-47-security-settings-01)のとおり、端末のグループポリシーサービス（GPSvc）は[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC）と GPT のテンプレートを取得して Security CSE を呼び出し、統合された設定を SCE へ渡します。SCE はローカルのセキュリティデータベース（`secedit.sdb`）に設定と以前の値の履歴を記録しながら、LSA・SAM・SCM にはシステム API で、ファイルやレジストリのキーにはオブジェクトのセキュリティ記述子として構成を適用します。高度な監査など別の CSE が処理する分野は、この Security CSE の経路ではなく専用の拡張で処理されます。

<a id="ch47-basics" name="ch47-basics"></a>

## 2. 基本：セキュリティ設定拡張を成り立たせる仕組み

<a id="ch47-security-settings-purpose" name="ch47-security-settings-purpose"></a>

### 2.1 セキュリティ設定拡張の役割と範囲

Security Settings は、GPO を通してアカウントポリシー、ユーザー権利、セキュリティオプション、グループ、サービス、ファイルやレジストリのセキュリティなどを構成する仕組みです。この仕組みは2つの部分に分かれます。1つは設定を保存したテンプレートファイルを GPO に書き込む編集拡張で、もう1つは、設定の種類ごとに端末側で GPO のテンプレートを読み込んで実際の状態を変える CSE（[第42章 2.6節](42-core-group-policy.md#ch42-cse-processing)）とセキュリティエンジンです。両者は別の場所・別の時点で動くので、エディターに表示される値と端末の実際の状態が一致するとは限りません。[[1]](#ch47-ref-1)[[2]](#ch47-ref-2)

2つの部分が動く場所と順序を[図47-2](#figure-47-security-settings-04)に示します。

<a id="figure-47-security-settings-04" name="figure-47-security-settings-04"></a>

![図47-2 編集拡張と CSE の分担](../images/47-security-settings-04.png)

**図47-2**　編集拡張と CSE の分担

[図47-2](#figure-47-security-settings-04)のとおり、管理者が編集拡張で GPO へテンプレートを保存してから、対象端末へ反映されるまでの処理は2段階に分かれています。対象端末では Security CSE がテンプレートを取得して Security Configuration Engine（SCE）へ引き渡し、SCE がシステムの API を呼び出して各設定を構成します。

エディターの `Windows Settings\Security Settings` のツリーには、複数の拡張で処理される設定が並びます。高度な監査、Windows Firewall、公開鍵・証明書などは、独自の拡張、データ形式、反映の契機、確かめる場所（ログやコマンド）を持ちます。たとえば高度な監査は、別のファイル（`audit.csv`）に保存され、専用の CSE が処理します（[2.8.3節](#ch47-audit-policy-2f45be9)）。INF のテンプレートを SCE が処理するのは、そのうちの伝統的なセキュリティ設定です。

混同しやすい境界が2つあります。ドメインアカウントのパスワードポリシーは DC が適用し、ドメインのルートにリンクした GPO からだけ取得されます。Administrator・Guest アカウントの有効・無効（2つ）と名前の変更（2つ）、ログオン時間外の強制ログオフ（1つ）の5つのセキュリティオプションも同じです（[2.4.1節](#ch47-account-policy-75e23ec)）。[[12]](#ch47-ref-12)メンバー端末のローカルアカウントのポリシーは、その端末の SAM にあるアカウントにだけ適用されます（[2.4節](#ch47-account-policy)）。また、ファイルのアクセス許可はログオン後にファイルの[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）で決まり、ログオンの権利は、その種類のログオンを LSA が許すかどうかを決めます（[2.5節](#ch47-user-rights)）。

Windows Server 2025 の設定は、Security Compliance Toolkit（SCT）の 2025 用ベースラインや役割別構成を基準にします。Windows Server 2003 に付属したセキュリティテンプレートの Compatws.inf や Hisecdc.inf（[3.3.6節](#ch47-role-baselines-66e9945)）は、現在の OS にそのまま導入するものではありません。[[3]](#ch47-ref-3)[[11]](#ch47-ref-11)

さらに詳しく：[3.1 保存構造と設定の種類](#ch47-security-payloads)、[3.3 Windows Server 2025 のベースライン](#ch47-role-baselines)

<a id="ch47-security-components" name="ch47-security-components"></a>

### 2.2 構成要素と役割の分担

管理側では編集拡張が設定を INF テンプレートなどの設定ファイルとして保存し、端末側では CSE とセキュリティエンジンがそのテンプレートをローカルのセキュリティデータベースへ取り込んだうえで、LSA・SAM・サービス・ファイルシステムなどの実効状態を構成します。

<a id="ch47-security-components-81f21c2" name="ch47-security-components-81f21c2"></a>

#### 2.2.1 管理側

[Group Policy Management Editor](../GLOSSARY.md#term-gpo-editor) の Security Settings 拡張は、セキュリティ設定の入力、テンプレートの取り込み、保存を行います。ドメイン GPO は[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）の Edit から開きます。ドメイン未参加端末やローカル構成では Local Security Policy（secpol.msc）やローカル GPO を使います。Local Security Policy が編集するのはその端末のローカル GPO であり[[16]](#ch47-ref-16)、ドメイン GPO の設定とは別のものなので、変更がドメイン GPO へ自動的に反映されることはありません。[[1]](#ch47-ref-1)

セキュリティ設定は、設定を編集する側、クライアント側の呼び出し口、構成と分析を行う側の3つに分かれます。編集側を `Wsecedit.dll`、クライアント側拡張の呼び出し口を `Scecli.dll`、構成と分析のエンジン側を `Scesrv.dll` が実装しています[[1]](#ch47-ref-1)。設定が届かない場合は DLL の有無だけで判断せず、GPO に保存された設定、イベントログ、適用後の値を照合します。

<a id="ch47-observe-sec-audit-cse" name="ch47-observe-sec-audit-cse"></a>

#### 2.2.2 GPC の拡張情報と Security・Audit CSE の登録および再適用間隔の表示

`Default Domain Policy` の `gPCMachineExtensionNames`、DC 上の関連 DLL、およびクライアント側の Security CSE（`{827D319E-...}`）と Audit Policy Configuration CSE（`{F3CCC681-...}`）の登録値は、次のコマンドで並べて表示できます（再適用間隔の仕組みは[2.3.6節](#ch47-security-processing-77ecfd0)、値の定義は[3.4節](#ch47-settings-limits)）。

```powershell
# DC側
Get-ADObject -Identity 'CN={31B2F340-016D-11D2-945F-00C04FB984F9},CN=Policies,CN=System,DC=ad,DC=example,DC=com' `
    -Properties gPCMachineExtensionNames,versionNumber |
    Format-List Name,gPCMachineExtensionNames,versionNumber
Get-Item C:\Windows\System32\wsecedit.dll,C:\Windows\System32\scecli.dll,C:\Windows\System32\scesrv.dll |
    Select-Object Name,@{n='FileVersion';e={$_.VersionInfo.FileVersion}} |
    Format-Table -AutoSize

# クライアント側
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{827D319E-6EAC-11D2-A4EA-00C04F79F83A}' |
    Select-Object '(default)',DllName,MaxNoGPOListChangesInterval,NoUserPolicy |
    Format-List
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{F3CCC681-B74C-4060-9F26-CD84525DCA2A}' |
    Select-Object '(default)',DllName,NoUserPolicy,NoGPOListChanges |
    Format-List
```

<a id="ch47-screen-verify-41-06-a" name="ch47-screen-verify-41-06-a"></a>

![画面47-1a Default Domain Policy の gPCMachineExtensionNames とセキュリティ設定 DLL](../images/captures/VERIFY-47-06-a.png)

**画面47-1a**　Default Domain Policy の gPCMachineExtensionNames とセキュリティ設定 DLL

<a id="ch47-screen-verify-41-06-b" name="ch47-screen-verify-41-06-b"></a>

![画面47-1b クライアントの Security CSE（960分再適用）と Audit Policy Configuration CSE](../images/captures/VERIFY-47-06-b.png)

**画面47-1b**　クライアントの Security CSE（960分再適用）と Audit Policy Configuration CSE

[画面47-1a](#ch47-screen-verify-41-06-a)では、`Default Domain Policy` の `gPCMachineExtensionNames` に Security CSE のグローバル一意識別子（GUID）`{827D319E-6EAC-11D2-A4EA-00C04F79F83A}` と管理側スナップイン GUID `{803E14A0-B4FB-11D0-A0D0-00A0C90F574B}` の組が含まれ、続けて編集側 `wsecedit.dll`、CSE `scecli.dll`、エンジン `scesrv.dll` の3つの DLL が確認できます。[画面47-1b](#ch47-screen-verify-41-06-b)のクライアント側では、Security CSE（`scecli.dll`）に `MaxNoGPOListChangesInterval : 960`（960分＝16時間ごとの再適用）と `NoUserPolicy : 1` が登録されているのに対し、Audit Policy Configuration CSE（`auditcse.dll`）は別 GUID で登録されており 960分の再適用値を持たないことが比較できます。

管理用テンプレート「Configure security policy processing」（`HKLM\SOFTWARE\Policies\Microsoft\Windows\Group Policy\{827D319E-6EAC-11D2-A4EA-00C04F79F83A}` 配下の `NoBackgroundPolicy`）の有効・無効によって、バックグラウンド再適用の動きは次のように変わります。

| 設定の状態（`Configure security policy processing`） | バックグラウンド更新での動作 | 確認できる結果・イベント |
|---|---|---|
| 未構成／無効（既定：`NoBackgroundPolicy` なし、`MaxNoGPOListChangesInterval = 960`） | GPO に変更がなくても 16時間ごとに Security CSE が再実行され、ローカルの手動変更がポリシー値へ戻る | `GroupPolicy/Operational` にイベント `5016`、`Application` ログに `SceCli` イベント `1704` が約 16時間間隔で記録される |
| 「バックグラウンド更新時に適用しない」を有効（`NoBackgroundPolicy = 1`） | 定期バックグラウンド更新ではセキュリティ設定が処理されず、ローカルで変えた値が次のログオンまたは再起動まで残る | バックグラウンド更新で `SceCli` イベント `1704` が進まず、再起動またはフォアグラウンド適用まで反映されない |

> [!NOTE]
> 本番から切り離した試験用 OU でバックグラウンド再適用の違いを確かめるときは、試験用 GPO で「Computer Configuration > Policies > Administrative Templates > System > Group Policy > Configure security policy processing」の「Do not apply during periodic background processing」を有効にして `gpupdate /force` を実行し、レジストリ値 `NoBackgroundPolicy = 1` と `Application` ログの `SceCli` `1704` 出力の変化を比較してください。確認後はポリシーを「未構成」に戻して `gpupdate /force` を実行すると、元の 16時間再適用に戻ります。

<a id="ch47-security-components-39d7a5c" name="ch47-security-components-39d7a5c"></a>

#### 2.2.3 SCE と CSE

Scecli は Group Policy 側の入力をセキュリティエンジンにつなぐ役割を持ち、Scesrv は取り込み、構成、分析、伝播などを扱います。Windows Server 2025 の DC とメンバーサーバーでポリシーの処理をしていないときに読み込まれているモジュールを調べると、`scecli.dll` は [`lsass.exe`](../GLOSSARY.md#term-lsass) に読み込まれていますが、`tasklist /m scesrv.dll` に該当するプロセスはありません。エンジンは LSA、SAM、サービス管理、レジストリ、ファイルシステムなど対応するシステム API を用いて実際の状態を構成します。Group Policy 基盤が INF の各設定を直接解釈してファイル ACL を書き換えるわけではありません。[[1]](#ch47-ref-1)

セキュリティエンジンの操作には、次のようなモードがあります。import はテンプレートをデータベースに取り込み、analyze はデータベースの基準と現在の設定を比べて結果をデータベースの別の領域に保存し、configure はデータベースの設定でシステムを構成し、export は設定を書き出します。[[19]](#ch47-ref-19) analyze と export はシステムの設定を変えませんが、configure は変えます。secedit や Microsoft 管理コンソール（MMC）の Security Configuration and Analysis スナップインでモードを取り違えると、調べるつもりで端末の設定を書き換えてしまいます。Server Core では MMC とこのスナップインは使えません。[[19]](#ch47-ref-19)

4つのモードそれぞれで設定が流れる向きを[図47-3](#figure-47-security-settings-05)に示します。

<a id="figure-47-security-settings-05" name="figure-47-security-settings-05"></a>

![図47-3 セキュリティエンジンの4つのモード](../images/47-security-settings-05.png)

**図47-3**　セキュリティエンジンの4つのモード

[図47-3](#figure-47-security-settings-05)のとおり、import と export は INF ファイルとデータベースの間で設定を受け渡し、analyze は端末の現在の設定を読み取って基準と比較した結果をデータベースの別領域に記録します。実際にデータベースの設定で端末の構成を書き換えるのは configure だけです。

<a id="ch47-security-components-fcb295c" name="ch47-security-components-fcb295c"></a>

#### 2.2.4 データベースとテンプレート

セキュリティテンプレートは宣言的な設定を持つ INF ファイルです。構成・分析エンジンは設定をデータベースへ取り込み、複数 GPO の結果を構成するために使用します。secedit.sdb はシステムのデータベースで、管理者が分析用に作る別のデータベースとは役割が異なります。システムのデータベースは、既定では `%windir%\security\database` にあります。[[1]](#ch47-ref-1)[[10]](#ch47-ref-10)

データベースには、これまでに適用した値の記録があり、GPO が設定を定義しなくなったときに以前の値へ戻すために使われます（[2.9節](#ch47-settings-persistence)）。障害の最初の対処としてこれを無差別に削除して作り直すと、この記録が失われ、GPO を外しても値が戻らなくなることがあります。障害の証拠も失います。また、データベースがあるからといって、すべての設定が現在の GPO 設定と一致しているとは限らないので、実際の状態と突き合わせる必要があります（確かめ方は[4.7.4節](#ch47-security-diagnosis-dabf8f0)）。

実機で確かめる：[4.2 secedit.sdb の配置と secedit /analyze による非破壊分析を確認する](#ch47-observe-secedit-analyze)

<a id="ch47-security-components-d56630b" name="ch47-security-components-d56630b"></a>

#### 2.2.5 実効状態

実効状態は LSA のログオン権利・特権、SAM のアカウント設定、サービスの構成と ACL、ファイル・レジストリのセキュリティ、監査設定などに分散します。1つのレジストリ一覧で全状態を表せるわけではありません。設定を使う側（LSA、SAM、サービスコントロールマネージャー（SCM）など）によって、反映される時点と現在値の読み方が異なります。特権はログオン時にトークンへ入り、ログオン権はその種類のログオンを許可・拒否する条件として評価されます（[第37章 2.3節](37-access-tokens.md#ch37-token-fields)）。サービスの起動方式は次の起動から反映され、監査の設定は CSE の処理の後に auditpol で見えます。

端末がテンプレートを取得してから LSA・SAM・SCM・ファイルやレジストリのキーへ構成する全体の流れは[図47-1](#figure-47-security-settings-01)のとおりです。この処理は全項目が一括で成否を共にするものではなく、失敗した項目だけが構成されないこともあれば、処理が途中で中止されることもあります（[2.3.4節](#ch47-security-processing-5930ac8)）。高度な監査のように別の CSE が処理する設定は、この経路を通りません（[2.8.3節](#ch47-audit-policy-2f45be9)）。

さらに詳しく：[3.1 保存構造と設定の種類](#ch47-security-payloads)、[3.4 設定値・既定値・上限の一覧](#ch47-settings-limits)

<a id="ch47-security-processing" name="ch47-security-processing"></a>

### 2.3 処理の順序と競合

GPO に保存された設定は、端末で適用する GPO の選択、設定の取得と統合、実際の構成という順に処理されます。複数の GPO が同じ項目を定義したときの結果は、統合の段階で決まります。

<a id="ch47-security-processing-dada2d7" name="ch47-security-processing-dada2d7"></a>

#### 2.3.1 適用対象の選択

コンピューター側の Group Policy 基盤が、サイト・ドメイン・OU、リンク、継承、GPO 状態、セキュリティフィルター、Windows Management Instrumentation（WMI）フィルターなどで対象一覧を作ります。Security Settings の多くはコンピューターの構成なので、適用されるかどうかはコンピューターオブジェクトが置かれた OU で決まります。ユーザー OU だけを起点にして、LSA やローカルサービスの設定を変更するものではありません。[[2]](#ch47-ref-2)

対象コンピューターには、GPO の Read と Apply Group Policy の権限と、GPT ファイルの読み取りが必要です。ユーザーの構成を含む GPO も、MS16-072 以降はコンピューターのセキュリティコンテキストで取得されるので、コンピューターに Read が必要になります（[第42章 2.3.2節](42-core-group-policy.md#ch42-security-wmi-filtering-5f81b20)）。Enforced は、GPO どうしの優先順位と継承のブロックの扱いを変えるだけで、Read と Apply Group Policy を与えるものではありません。コンピューターに Apply Group Policy がなければ、Enforced のリンクでも適用されません。

<a id="ch47-security-processing-25443e2" name="ch47-security-processing-25443e2"></a>

#### 2.3.2 取得と統合

Group Policy 基盤が関連する CSE を呼び、拡張は適用する設定を取得し、優先順位に従って統合します。異なる項目は共存できます。同じ項目を複数 GPO が定義すると優先度の高い GPO の値が使われますが、すべてのリストや ACL を和集合としてマージするわけではありません。[[1]](#ch47-ref-1)[[2]](#ch47-ref-2)

たとえば親 OU でサービスログオン権利をグループ A へ、子 OU で同じ権利をグループ B だけへ定義した場合、A が自動的に残ると期待するのは危険です。ユーザー権利は「権利を持つ主体の一覧」なので、優先度の高い子 OU の GPO の一覧が親の一覧を丸ごと置き換え、結果は B だけになります。A は「サービスとしてログオン」の権利を失い、A のアカウントで動くサービスは、次の起動のログオンで失敗します。そのため、必要な主体はすべて、勝つ側の GPO の一覧に入れます。

この例の処理の流れは[図47-4](#figure-47-security-settings-03)のとおりです。

<a id="figure-47-security-settings-03" name="figure-47-security-settings-03"></a>

![図47-4 GPO の競合で一覧が置き換わる例](../images/47-security-settings-03.png)

**図47-4**　GPO の競合で一覧が置き換わる例

[図47-4](#figure-47-security-settings-03)の例は通常の継承順に基づくものであり、上位 GPO に Enforced が付いている場合や子 OU で継承のブロック（Block Inheritance）が有効な場合は勝つ側の GPO が変わります。また、ユーザー権利では許可（`SeServiceLogonRight` など）と拒否（`SeDenyServiceLogonRight` など）が別の項目として管理されるため、子 OU 側で一覧を定義するときは必要な主体をすべて含める必要があります。なお、ほかの種類の設定が必ずしも一覧の置き換えと同じ方法で統合されるとは限りません。

ファイルの ACL を設定する File System の設定は、パスに付けるセキュリティ記述子と、それを子へ継承できる許可として伝えるか、置き換えるかの選択を持ちます。置き換えを選ぶと、子にあった明示的な[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）が失われることがあります。GPO の順序は、どの GPO の設定が勝つかを決めるだけで、ACE を足し合わせることはありません。そのため、「ファイル以下の全 ACL に親の設定が単純に追加される」とは考えず、対象リソースの現在のセキュリティ記述子と、編集拡張の設定方法を確かめます。

<a id="ch47-observe-gpttmpl-privilege-rights" name="ch47-observe-gpttmpl-privilege-rights"></a>

#### 2.3.3 GPO の GptTmpl.inf に記述されたユーザー権利割り当ての表示

`GptTmpl.inf` の `[Privilege Rights]` セクションでは、各ユーザー権利が 1行のカンマ区切り SID 一覧として記録されます（全体構造は[3.1.2節](#ch47-observe-security-payloads)、INF 構文は[3.1.4節](#ch47-security-payloads-19a08e6)）。メンバーサーバーまたは管理端末では次のコマンドで `Default Domain Controllers Policy` の定義を表示できます。

```powershell
$p = '\\ad.example.com\SYSVOL\ad.example.com\Policies\{6AC1786C-016F-11D2-945F-00C04fB984F9}\MACHINE\Microsoft\Windows NT\SecEdit\GptTmpl.inf'
Select-String -Path $p -Pattern 'Privilege Rights|SeInteractiveLogonRight|SeNetworkLogonRight|SeBatchLogonRight' -Context 0,1 |
    Select-Object -First 15
```

<a id="ch47-screen-verify-41-11" name="ch47-screen-verify-41-11"></a>

![画面47-2 Default Domain Controllers Policy の GptTmpl.inf 内 [Privilege Rights] 定義](../images/captures/VERIFY-47-11.png)

**画面47-2**　Default Domain Controllers Policy の GptTmpl.inf 内 [Privilege Rights] 定義

[画面47-2](#ch47-screen-verify-41-11)では、11行目の `[Privilege Rights]` の下に `SeBatchLogonRight = *S-1-5-32-559,*S-1-5-32-551,*S-1-5-32-544`、`SeInteractiveLogonRight = *S-1-5-9,*S-1-5-32-550,*S-1-5-32-549,*S-1-5-32-548,*S-1-5-32-551,*S-1-5-32-544`、`SeNetworkLogonRight = *S-1-5-32-554,*S-1-5-9,*S-1-5-11,*S-1-5-32-544,*S-1-1-0` が記録されています。各権利は 1行のカンマ区切り SID 一覧として書かれるため、優先度の高い別 GPO で同じ権利名を定義すると既存一覧への追記ではなく行単位の置換が起こります。DC 向けのカスタム GPO で `SeNetworkLogonRight` などを再定義する際は、`*S-1-5-9`（Enterprise Domain Controllers）や `*S-1-5-11`（Authenticated Users）を落とさないよう注意します。

<a id="ch47-security-processing-5930ac8" name="ch47-security-processing-5930ac8"></a>

#### 2.3.4 実際の構成

統合した設定はシステムの適切な API へ渡され、LSA、SAM、SCM、レジストリ、ファイルシステムなどの実効状態を構成します。一覧の SID の未解決、対象パスの不在、対象サービスの欠如、アクセス拒否、依存関係の不足などが起きると、該当項目だけが失敗してほかの項目は構成されることがあります。全 GPO が1つの不可分なトランザクションとして適用されるわけではなく、失敗しても全体が元に戻るとは限りません。

ただし、項目単位の失敗で済まない場合もあります。Learn には、セキュリティ設定の処理が2段階であることが書かれています。第1段階で各 GPO の設定をセキュリティデータベースへ取り込み、第2段階でデータベースの内容を端末へ適用します。最後に処理する GPO 以外で、取り込みの段階のエラーが起きると、Group Policy サービスはそれを致命的な問題として扱い、セキュリティ設定の処理を中止します。このとき第2段階の適用は行われません。資料が挙げる例は、端末にない環境変数を含むファイルシステムの設定で、`Microsoft-Windows-GroupPolicy/Operational` にイベント `7016`、`Application` に `SceCli` のイベント `1202` が残ります[[35]](#ch47-ref-35)。最後の GPO で同じエラーが起きた場合は、SCECLI がエラーを無視して第2段階を実行します[[35]](#ch47-ref-35)。

一部失敗でも他項目は構成された場合があるため、Group Policy 基盤の終了だけで判断せず、セキュリティ拡張の結果と対象機能を検査します。GPO を再適用しても、設定が参照する SID、パス、サービスなどが見つからなければ同じ項目が失敗し得ます。

<a id="ch47-observe-cse-5016-winlogon" name="ch47-observe-cse-5016-winlogon"></a>

#### 2.3.5 GroupPolicy/Operational のイベント 5016と winlogon.log の配置の表示

クライアント端末で Security CSE の処理が完了すると、`Microsoft-Windows-GroupPolicy/Operational` ログにイベント `5016` が記録されます（切り分けでの位置づけは[4.7.3節](#ch47-security-diagnosis-90148ad)、ログの配置は[3.4節](#ch47-settings-limits)）。

イベントビューアー（`eventvwr.msc`）を起動し、左ペインで `Applications and Services Logs`（アプリケーションとサービス ログ）→ `Microsoft` → `Windows` → `GroupPolicy` → `Operational` を開きます。右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に `5016` を指定すると、各 CSE の処理完了と所要時間を時系列で追えます。`winlogon.log` の有無は PowerShell の `Get-Item 'C:\Windows\security\logs\winlogon.log' -ErrorAction SilentlyContinue` で確認できます。

<a id="ch47-screen-verify-41-08" name="ch47-screen-verify-41-08"></a>

![画面47-3 GroupPolicy/Operational ログのイベント 5016（Security Extension Processing 完了）](../images/captures/VERIFY-47-08.png)

**画面47-3**　GroupPolicy/Operational ログのイベント 5016（Security Extension Processing 完了）

[画面47-3](#ch47-screen-verify-41-08)の Event Properties に記録された項目を整理すると、次のようになります（一覧画面では同じイベント ID 5016 で Registry Extension Processing など他の CSE の完了も並びます）。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 | `Microsoft-Windows-GroupPolicy/Operational` | グループポリシーの処理開始・完了・エラーを記録する運用ログ |
| ソース | `Microsoft-Windows-GroupPolicy` | 端末のグループポリシーサービス（GPSvc）からの記録 |
| イベント ID / レベル | `5016` / `Information` | 各 CSE の処理が正常に終わったことを示す |
| 実行ユーザー | `SYSTEM` | コンピューター構成の処理が LocalSystem で実行された記録 |
| メッセージ | `Completed Security Extension Processing in 297 milliseconds.` | セキュリティ設定拡張がエラーなく完了したことと所要時間（ミリ秒） |

`Security Extension Processing` の完了イベント時刻と、[4.2節](#ch47-observe-secedit-analyze)で見た `secedit.sdb` の `LastWriteTime` を同じ端末上で突き合わせると、Security CSE の実行に伴ってシステムデータベースが更新されたことを裏付けられます。なお `C:\Windows\security\logs\winlogon.log` は既定では詳細ログが無効なため作成されません。普段の確認では、まずイベントビューアーで Operational ログの `5016`（成功）・`7016`（失敗）と `Application` ログの `SceCli` イベントを見ます。

<a id="ch47-security-processing-77ecfd0" name="ch47-security-processing-77ecfd0"></a>

#### 2.3.6 更新と反映の契機

一般的なメンバー端末の Group Policy 確認は既定90分に最大30分のランダムなオフセット、DC のコンピューター確認は既定5分です。[[2]](#ch47-ref-2) セキュリティの設定（Security CSE：`{827D319E-6EAC-11D2-A4EA-00C04F79F83A}`）は、`Winlogon\GPExtensions` 登録の `MaxNoGPOListChangesInterval` の既定値（`960` 分）により、GPO が変わっていなくても既定で16時間ごとにバックグラウンドで再適用されます。[[1]](#ch47-ref-1)[[28]](#ch47-ref-28) この動作は管理用テンプレート「Configure security policy processing」（`HKLM\SOFTWARE\Policies\Microsoft\Windows\Group Policy\{827D319E-6EAC-11D2-A4EA-00C04F79F83A}` の `NoBackgroundPolicy` や `NoGPOListChanges`）で変更でき、`NoBackgroundPolicy` を有効（`1`）にすると定期バックグラウンド更新ではセキュリティ設定が適用されなくなります。[[28]](#ch47-ref-28) また、16時間ごとの再適用は Security CSE 固有の動作であり、高度な監査など独立した拡張には同じ周期を当てはめられません。

再適用によって手動変更が戻る場合もありますが、機能に反映される時点は設定ごとに決まります。特権はログオン時にトークンへ組み込まれる（[第37章 2.3節](37-access-tokens.md#ch37-token-fields)）ため次回ログオンから有効になり、ログオン権の変更も新規ログオンの許可・拒否から反映されて既存セッションは維持されます。サービスの起動方式の変更も次回起動から反映され、稼働中のプロセスはそのまま動き続けます。そのため、設定ごとに次回ログオン、サービスの再起動、OS の再起動のどれで反映されるかを確かめてから試します。

<a id="ch47-observe-scecli-application-events" name="ch47-observe-scecli-application-events"></a>

#### 2.3.7 Application ログの SceCli（セキュリティ設定 CSE）適用イベントの表示

16時間ごとのバックグラウンド再適用が動作している端末では、`Application` ログに `SceCli` プロバイダーのイベント `1704` が約 16時間間隔で記録されます（値の定義は[3.4節](#ch47-settings-limits)）。イベントビューアーでは `Windows Logs` → `Application`（Windows ログ → Application）で `Filter Current Log`（現在のログをフィルター）を開き、次の XPath 1.0 式（`Get-WinEvent -FilterXPath` と共通）でソース `SceCli`・イベント ID `1704` を絞り込みます。

```xml
*[System[Provider[@Name='SceCli'] and (EventID=1704)]]
```

```powershell
Get-WinEvent -LogName 'Application' -FilterXPath "*[System[Provider[@Name='SceCli'] and (EventID=1704)]]" -MaxEvents 8 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated,Id,LevelDisplayName -AutoSize
```

<a id="ch47-screen-verify-41-13" name="ch47-screen-verify-41-13"></a>

![画面47-4a Application ログにおける SceCli プロバイダーの適用イベント（1704）一覧（イベントビューアー）](../images/captures/VERIFY-47-13.png)

**画面47-4a**　Application ログにおける SceCli プロバイダーの適用イベント（1704）一覧（イベントビューアー）

<a id="ch47-screen-verify-41-13-prop" name="ch47-screen-verify-41-13-prop"></a>

![画面47-4b イベントビューアーで見た SceCli イベント 1704 のプロパティ（全般タブ）](../images/captures/VERIFY-47-13-prop.png)

**画面47-4b**　イベントビューアーで見た SceCli イベント 1704 のプロパティ（全般タブ）

[画面47-4a](#ch47-screen-verify-41-13)はイベントビューアーで `SceCli` のイベント `1704` を絞り込んだ一覧で、日時列を見ると `2026/11/30 0:09:05` → `16:19:05` → `2026/12/01 8:29:05` → `2026/12/02 0:39:05` と、約 16時間（960分＋定期更新周期）ごとに規則正しく記録されています。個別のイベントを開いた［イベントのプロパティ］（［全般］タブ）が[画面47-4b](#ch47-screen-verify-41-13-prop)であり、`Security policy in the Group policy objects has been applied successfully.` の正常適用完了メッセージを確認できます。

| ログ名 | ソース | イベント ID | レベル | 主な記録内容 | ここから分かること |
|---|---|---|---|---|---|
| `Application`（[画面47-4a](#ch47-screen-verify-41-13)・[画面47-4b](#ch47-screen-verify-41-13-prop)） | `SceCli` | `1704` | `Information` | `Security policy in the Group policy objects has been applied successfully.` | GPO 未変更時でも約 16時間（960分）間隔で再適用が動いていること |

GPO を編集していない期間でも、[2.2.2節](#ch47-observe-sec-audit-cse)で確かめた `MaxNoGPOListChangesInterval = 960` によって 16時間ごとにセキュリティ設定が再適用されることが、イベントの時刻から確かめられます。この再適用が、ローカルで一時的に変えた設定を元のポリシー値へ戻す場合があります（2.3.6節）。

さらに詳しく：[3.1.4 INF の宣言](#ch47-security-payloads-19a08e6)、[3.4 設定値・既定値・上限の一覧](#ch47-settings-limits)

<a id="ch47-account-policy" name="ch47-account-policy"></a>

### 2.4 アカウントポリシーが適用される範囲

アカウントポリシーは、どの GPO に書いたかによって、ドメインのアカウントに適用されるか、端末のローカルアカウントに適用されるかが変わります。

<a id="ch47-account-policy-75e23ec" name="ch47-account-policy-75e23ec"></a>

#### 2.4.1 ドメインアカウント

DC は Account Policies（パスワード、ロックアウト、Kerberos のポリシーのすべて）を、ドメインのルートにリンクした GPO からだけ取得します[[12]](#ch47-ref-12)。通常は Default Domain Policy で、ルートに別の GPO をより高い優先度でリンクすれば、その値になります。OU にリンクした GPO のアカウントポリシーは、その OU にあるコンピューターのローカルアカウントにだけ適用されます。ドメインルートにリンクする既定ポリシーと、メンバー端末の OU で管理するローカルアカウントポリシーを混同すると、期待したユーザーに設定が反映されません[[1]](#ch47-ref-1)。

DC はドメインのアカウントデータベースを共有しているので、ドメインのメンバーがどの DC にログオンしても同じ結果になるよう、一部のセキュリティ設定はすべての DC でそろっている必要があります。そのため、Account Policies に加えて、`Local Policies\Security Options` の次の5つの設定も、ドメインのルートにリンクした GPO からだけ DC に適用されます。Domain Controllers OU にリンクした GPO でこれらを構成しても、DC には効きません。DC は Domain Controllers OU からほかの OU へ移されることもあるので、所在の OU によらずドメインのルートの GPO を使う仕組みになっています。[[12]](#ch47-ref-12)

| 設定 | 構成する内容 |
| --- | --- |
| Accounts: Administrator account status | 組み込みの Administrator アカウントの有効・無効 |
| Accounts: Guest account status | 組み込みの Guest アカウントの有効・無効 |
| Accounts: Rename administrator account | 組み込みの Administrator アカウントの名前の変更 |
| Accounts: Rename guest account | 組み込みの Guest アカウントの名前の変更 |
| Network security: Force logoff when logon hours expire | ログオン時間外になった利用者の Server Message Block（SMB）サーバーとのセッションを強制的に切断するか（アカウントポリシーとして振る舞う設定[[17]](#ch47-ref-17)） |

ルートに複数の GPO がリンクされているときは、優先度の高い GPO の値が使われます。[[12]](#ch47-ref-12)

Windows Server 2025 の DC で `secedit /export /mergedpolicy /areas SECURITYPOLICY /cfg <ファイル>` の出力を Default Domain Policy の `GptTmpl.inf` と比べると、`[System Access]` の `ForceLogoffWhenHourExpire = 0`、`MinimumPasswordLength = 7`、`LockoutBadCount = 0` などの値は一致します。Default Domain Controllers Policy の `GptTmpl.inf` には `[System Access]` の節がありません。`NewAdministratorName` と `EnableGuestAccount` は、Default Domain Policy で定義していないため、どちらの出力にも現れません。

ドメインアカウントのパスワードの変更と検証は DC で行われ、DC はドメインのポリシーを使います。そのため、ユーザーを特定の OU へ移して、その OU にパスワードポリシーの GPO をリンクしても、ドメインユーザーごとの別のパスワード要件にはなりません。ユーザーのログオン先がメンバー端末でも同じです。ユーザーやグループごとに要件を変えるには、Password Settings Object（PSO）を使います（[2.4.3節](#ch47-account-policy-88a0b2a)）。

どの GPO に置いたアカウントポリシーが、どのアカウントに適用されるかを[図47-5](#figure-47-security-settings-07)に示します。

<a id="figure-47-security-settings-07" name="figure-47-security-settings-07"></a>

![図47-5 アカウントポリシーが効く範囲](../images/47-security-settings-07.png)

**図47-5**　アカウントポリシーが効く範囲

[図47-5](#figure-47-security-settings-07)のとおり、DC はドメインのルートにリンクした GPO だけからアカウントポリシーを取得し、ドメインアカウントのパスワード・ロックアウト・Kerberos のポリシーとして適用します。一方、OU にリンクした GPO のアカウントポリシーは、その OU にあるメンバー端末のローカルアカウントにだけ適用され、ドメインアカウントには届きません。ローカルアカウントには Kerberos のポリシーは適用されません。

実機で確かめる：[4.3.1 適用前の net accounts（ローカルとドメイン）](#ch47-screen-verify-41-02-a-section)

<a id="ch47-observe-domain-root-gplink-order" name="ch47-observe-domain-root-gplink-order"></a>

#### 2.4.2 ドメインルートオブジェクトの gPLink 属性の表示

ドメインアカウントポリシーの決定元となるドメインルートのリンク構成は、ドメイン[名前付けコンテキスト](../GLOSSARY.md#term-nc)のルートオブジェクト（`DC=ad,DC=example,DC=com`）の `gPLink` 属性に記録されています。次のコマンドで内容を表示できます。

```powershell
Import-Module ActiveDirectory
Get-ADObject 'DC=ad,DC=example,DC=com' -Properties gPLink |
    Format-List Name,gPLink
```

<a id="ch47-screen-verify-41-15" name="ch47-screen-verify-41-15"></a>

![画面47-5 ドメイン名前付けコンテキスト（NC）ルートの gPLink 属性値](../images/captures/VERIFY-47-15.png)

**画面47-5**　ドメイン名前付けコンテキスト（NC）ルートの gPLink 属性値

[画面47-5](#ch47-screen-verify-41-15)では、ドメインルートオブジェクトの `gPLink` に `[LDAP://CN={31B2F340-016D-11D2-945F-00C04FB984F9},CN=Policies,CN=System,...;0]` が設定されています。GUID `{31B2F340-016D-11D2-945F-00C04FB984F9}` は既定の `Default Domain Policy`、末尾の `;0` はリンクが有効かつ Enforced なしであることを表します（リンク無効は `;1`、強制＝Enforced オンは `;2`、両方オンは `;3`）。DC がドメインアカウントのパスワード・ロックアウト・Kerberos ポリシーを採用するのはこのドメインルートにリンクされた GPO だけであり、ここに複数の GPO が並ぶ場合は、`gPLink` の文字列の末尾にあるリンク（GPMC では、リンク順序が 1 で、一覧の最上段にあるもの）の設定が優先されます。

<a id="ch47-account-policy-88a0b2a" name="ch47-account-policy-88a0b2a"></a>

#### 2.4.3 Fine-Grained Password Policy

ドメイン内でユーザー群ごとに異なるパスワードとロックアウト規則が必要なら、Fine-Grained Password Policy（FGPP）の PSO を使います。PSO はディレクトリ内のオブジェクトとしてユーザーまたはグローバルセキュリティグループに直接関連付けて適用する仕組みであり、OU にリンクする GPO としては保存しません。[[4]](#ch47-ref-4) PSO は Active Directory Administrative Center（ADAC）の System の下にある Password Settings Container に作ります。[[15]](#ch47-ref-15) 既定では Domain Admins だけが設定でき、委任もできます。[[4]](#ch47-ref-4)

ユーザーに実際に適用される PSO は1つで、`msDS-ResultantPSO` が示します[[14]](#ch47-ref-14)。決め方は次のとおりです。直接適用した PSO があればそれが優先され、直接適用した PSO が複数あるときは `msDS-PasswordSettingsPrecedence` が最小のものになります（AD のイベントログに警告が出ます）。直接適用がなければ、ユーザーが属するグローバルセキュリティグループに適用された PSO のうち、`msDS-PasswordSettingsPrecedence` が最小のものになります[[14]](#ch47-ref-14)。結果は `Get-ADUserResultantPasswordPolicy`[[14]](#ch47-ref-14) か、ADAC の「View Resultant Password Settings」[[4]](#ch47-ref-4)で確かめます。PSO は GPO ではないので、GPMC の[ポリシーの結果セット](../GLOSSARY.md#term-rsop)（RSoP）には出ません（[第45章 2.1節](45-rsop.md#ch45-rsop-purpose)）。また、PSO のプロパティの「Directly Associated Password Settings」にはグループ経由の割り当てが出ない[[15]](#ch47-ref-15)ので、グループで割り当てたときは結果の表示で確かめます。複数 PSO の評価順序とドメイン既定ポリシーとの関係は[第30章](30-passwords-secrets.md#ch30-fgpp-resultant)の規則に従います。

ユーザーに適用される PSO が決まる条件分岐を[図47-6](#figure-47-security-settings-08)に示します。

<a id="figure-47-security-settings-08" name="figure-47-security-settings-08"></a>

![図47-6 ユーザーに効く PSO の決まり方](../images/47-security-settings-08.png)

**図47-6**　ユーザーに効く PSO の決まり方

[図47-6](#figure-47-security-settings-08)のとおり、ユーザーに直接適用した PSO があればそれが優先され、なければ所属するグローバルセキュリティグループに適用した PSO が使われます。いずれの段階でも候補が複数あるときは、`msDS-PasswordSettingsPrecedence` が最小のものが選ばれます。どの PSO も当てはまらない場合に限ってドメインの既定ポリシーが適用されます。実際に適用された結果は `msDS-ResultantPSO` などで確認します。

ADAC で PSO を管理するには、ドメインの機能レベルが Windows Server 2012 以上で、Domain Admins のメンバーが、ADAC または AD の PowerShell モジュールを使う必要があります[[4]](#ch47-ref-4)。FGPP 自体は Windows Server 2008 で導入され、GUI での管理は 2012 からです。[[15]](#ch47-ref-15) Windows Server 2025 の DC があるドメインは機能レベルが2016以上なので（[第23章 2.2節](23-functional-levels.md#ch23-dc-compatibility)）、この条件は満たされます。

<a id="ch47-account-policy-3fedf77" name="ch47-account-policy-3fedf77"></a>

#### 2.4.4 ローカルアカウント

パスワードポリシーはドメインアカウントにもローカルアカウントにも使われます。[[13]](#ch47-ref-13) メンバー端末のローカルアカウントには、そのコンピューターのローカル SAM に関わる規則があります。メンバーサーバー用のセキュリティベースラインがローカルアカウントのパスワードの長さやロックアウトを変更しても、変わるのはローカル SAM の規則だけで、ドメインユーザーが同じ規則へ自動的に変わるわけではありません。

DC には、通常のメンバーサーバーと同じ独立したローカルアカウントの運用を当てはめられません。DC では [Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）のインストール後にローカルユーザーを作れず、ローカルグループに当たるのはドメインの Builtin コンテナーのグループで、すべての DC が共有します（[第34章 2.1.5節](34-security-principals.md#ch34-principal-authorities-2d18ca2)）。DC だけの特別なアカウントは[ディレクトリサービス復元モード](../GLOSSARY.md#term-dsrm)（DSRM）の管理者です。さらに、DC はアカウントポリシーと5つのセキュリティオプションを、ドメインのルートの GPO からだけ取得します（[2.4.1節](#ch47-account-policy-75e23ec)）[[12]](#ch47-ref-12)。そのため、DC 用の GPO とメンバーサーバー用の GPO は分けます。

<a id="ch47-account-policy-43c19a0" name="ch47-account-policy-43c19a0"></a>

#### 2.4.5 Kerberos

Kerberos ポリシーはローカルのアカウントデータベースには適用されません。ローカルアカウントの認証に Kerberos を使わないためです。ドメインのルートにリンクした GPO（通常は Default Domain Policy）で構成し、ドメインのログオンに作用します。[[12]](#ch47-ref-12)[[13]](#ch47-ref-13) 既定の Default Domain Policy では、ユーザーのチケットの最長有効期間が10時間、更新できる期間が7日、[サービスチケット](../GLOSSARY.md#term-service-ticket)の最長有効期間が600分、許容する時刻のずれが5分です[[13]](#ch47-ref-13)。有効期間は発行時にチケットに書かれるので、ポリシーを変えても発行済みのチケットは期限か更新まで元のまま使われ、変更は徐々に反映されます。チケット有効期間と更新の詳細は[第31章 2.6節](31-kerberos.md#ch31-ticket-lifetime-basics)の仕様に基づきます。

ドメインアカウントに対する3つのポリシー（パスワード、ロックアウト、Kerberos）は DC が適用します。OU にリンクした GPO のパスワードとロックアウトの設定は端末のローカルアカウントに適用されますが、Kerberos の設定はローカルアカウントには適用されません。認証の障害を調べるときは、どの DC が答えたか、どのアカウントか、エラーの内容、ドメインのルートのどの GPO がその値を定義しているかを順に調べます。

さらに詳しく：[3.4 設定値・既定値・上限の一覧](#ch47-settings-limits)、[第30章（FGPP の適用結果）](30-passwords-secrets.md#ch30-fgpp-resultant)

実機で確かめる：[4.3 ローカルとドメインのパスワード ポリシーを確認する](#ch47-observe-account-policy)

<a id="ch47-user-rights" name="ch47-user-rights"></a>

### 2.5 ユーザー権利とログオン制御

ユーザー権利の割り当てはローカルシステムでのログオンの可否や特権を定めます。サービスとしてログオン、バッチとしてログオン、ローカルログオン、リモート対話ログオンなどは別の権利です。ログオンの権利は、ファイルのアクセス許可とは別に評価されます。ファイルの Read を持っていても、ログオン権利がなければ対応する種類のログオンは失敗します。

許可と拒否のログオン権利を組み合わせる場合、ネットワークからのアクセス拒否、バッチジョブとしてのログオン拒否、サービスとしてのログオン拒否、ローカルログオンの拒否、リモートデスクトップサービスを使ったログオンの拒否の 5つの権利は、いずれも両方の対象になったアカウントについて対応する許可の権利より優先します[[20]](#ch47-ref-20)[[22]](#ch47-ref-22)[[31]](#ch47-ref-31)。そのため、広いグループを拒否に入れると、そのメンバーである管理者やサービスアカウントもログオンできなくなります。なお、GPO の Security Filtering の Deny と、LSA の「ログオン拒否」という設定は別の概念です。前者は GPO が対象になるかどうかに、後者は構成された端末でのログオンの可否に関係します。

サービスが今動いていることは、次の起動でサービスのログオンが成功する証拠にはなりません。サービスのログオンは起動のときに行われるので、権利を外しても動いているサービスは止まらず、更新後の再起動などで初めて失敗が表に出ます。そのため、権利を変更した後は、サービスの再起動や OS の再起動まで試し、失敗しても管理できる経路を先に用意します。

権利の一覧を別のドメインへ移すときは、SID の意味を確認します。別のドメインにある同じ名前のグループは、SID が違うからです。Migration Table を使って対応する主体へ変換できる場合がありますが、ほかの文字列まで自動で置換されるわけではありません（[第43章 2.7節](43-gpmc.md#ch43-migration-table)）。[[5]](#ch47-ref-5)

ドメイン参加端末のサインイン経路には、ユーザー権利のほかに Security Options や管理用テンプレートで制御する設定もあります。個人用の Microsoft アカウントの制限は Security Options（[2.10節](#ch47-security-options)）、Windows Update による再起動後の Winlogon 自動再起動サインオン（ARSO）は対話型ログオン設定（[第33章 3.4節](33-interactive-logon.md#ch33-arso)）で制御します。

<a id="ch47-observe-deny-vs-allow-logon-rights" name="ch47-observe-deny-vs-allow-logon-rights"></a>

#### 2.5.1 Default Domain Controllers Policy の GptTmpl.inf におけるログオン許可・拒否権利の表示

既定の `Default Domain Controllers Policy` の `GptTmpl.inf` には許可のログオン権利だけが記述され、未構成の拒否権利（`SeDeny*`）は出力されません。メンバーサーバーまたは管理端末では次のコマンドで記述の有無を表示できます。

```powershell
$p = '\\ad.example.com\SYSVOL\ad.example.com\Policies\{6AC1786C-016F-11D2-945F-00C04fB984F9}\MACHINE\Microsoft\Windows NT\SecEdit\GptTmpl.inf'
Select-String -Path $p -Pattern 'SeDeny|SeInteractive|SeNetwork' |
    Select-Object -First 14
```

<a id="ch47-screen-verify-41-12" name="ch47-screen-verify-41-12"></a>

![画面47-6 GptTmpl.inf 内の SeInteractive・SeNetwork・SeDeny ログオン権利設定](../images/captures/VERIFY-47-12.png)

**画面47-6**　GptTmpl.inf 内の SeInteractive・SeNetwork・SeDeny ログオン権利設定

[画面47-6](#ch47-screen-verify-41-12)では、`SeInteractiveLogonRight`（21行目）と `SeNetworkLogonRight`（24行目）の 2行だけが一致し、`SeDeny*`（`SeDenyNetworkLogonRight` や `SeDenyInteractiveLogonRight` など）は 1件も含まれていません。未構成の権利は `GptTmpl.inf` に出力されないため、既定の `Default Domain Controllers Policy` は拒否権利を設定していないことが分かります。

| 拒否権利（`SeDeny*`）の状態 | 許可一覧と重なるアカウントがログオンしたときの動作 | 確認できる結果 |
|---|---|---|
| 未設定（OFF：既定） | 許可権利（`SeInteractiveLogonRight` や `SeNetworkLogonRight`）に含まれるアカウントはログオンできる | 通常の対話ログオン・ネットワークログオンが成功する |
| 対象グループを追加（ON） | 許可一覧に含まれていても拒否側が優先され、該当する種類のログオンが遮断される | 対話・ネットワークログオンが失敗し、`Security` ログに失敗イベント `4625` が残る |

さらに詳しく：[3.1.4 INF の宣言](#ch47-security-payloads-19a08e6)、[3.2 移行とバックアップ](#ch47-security-migration)

実機で確かめる：[4.4.1 secedit /export /mergedpolicy を確認する](#ch47-screen-verify-41-03-a-section)

<a id="ch47-restricted-groups" name="ch47-restricted-groups"></a>

### 2.6 Restricted Groups

Restricted Groups は、端末のローカルグループのメンバーを GPO で決める設定です。Members と Member Of の2つの指定は、既存のメンバーの扱いが違います。

<a id="ch47-restricted-groups-1044a4c" name="ch47-restricted-groups-1044a4c"></a>

#### 2.6.1 Members

Restricted Groups の Members は、対象のローカルグループに含めるメンバーを宣言します。現在いるが一覧にないメンバーは除去され、一覧にあって現在いないメンバーは追加されます。単なる「このメンバーも追加する」設定ではありません。ただし、Administrators グループの組込み Administrator は、一覧になくても除去されません。[[6]](#ch47-ref-6)

メンバーサーバーのローカル Administrators を管理する場合、緊急管理者、管理用グループ、運用アカウントなど必要な主体を、結果の一覧として設計します。Administrators のメンバーから管理用のグループを落とすと、次の更新でその管理者が権限を失い、遠隔から直せなくなります。空の一覧では、Administrator 以外がすべて除かれます。[[6]](#ch47-ref-6)

実機で確かめる：[4.5.1 適用前の Remote Desktop Users のメンバー](#ch47-screen-verify-41-04-a-section)

<a id="ch47-observe-builtin-admin-in-administrators" name="ch47-observe-builtin-admin-in-administrators"></a>

#### 2.6.2 ローカル Administrators グループの組み込み Administrator 保持の表示

メンバーサーバーのローカル `Administrators` グループには、Restricted Groups の `Members` でも除去されない組込みのローカル `Administrator` とドメイン側の管理主体が含まれます（規則は[3.4節](#ch47-settings-limits)）。次のコマンドで現在のメンバーを表示できます。

```powershell
Get-LocalGroupMember -Group Administrators |
    Format-Table Name,ObjectClass,PrincipalSource -AutoSize
```

<a id="ch47-screen-verify-41-17" name="ch47-screen-verify-41-17"></a>

![画面47-7 メンバーサーバーの Get-LocalGroupMember Administrators 一覧](../images/captures/VERIFY-47-17.png)

**画面47-7**　メンバーサーバーの Get-LocalGroupMember Administrators 一覧

[画面47-7](#ch47-screen-verify-41-17)では、`PrincipalSource` が `Local` である組込みの `<サーバー名>\Administrator`（[相対識別子](../GLOSSARY.md#term-rid)（RID）`500`）と、`ActiveDirectory` である `Domain Admins` などが `Administrators` のメンバーとして表示されています。Restricted Groups の `Members` で `Administrators` を管理した場合、一覧から漏れた `Domain Admins` などのグループは次回適用で外れて遠隔管理経路を失いますが、組込みの `Administrator` だけは仕様により外れずに残ります。ローカル管理パスワードは Local Administrator Password Solution（[Windows LAPS](../GLOSSARY.md#term-windows-laps)）で保護しつつ、GPO の `Members` 一覧に必要なドメイン管理グループを漏れなく含めます。

<a id="ch47-restricted-groups-442588f" name="ch47-restricted-groups-442588f"></a>

#### 2.6.3 Member Of

Member Of は、指定したグループへの所属を確保するだけで、ほかのグループからの除去はしません[[6]](#ch47-ref-6)。一覧にないメンバーを除去する Members とは、この点が違います。

同じ「グループ A をローカル Administrators に入れる」目的でも、書き方で結果が異なります。Administrators の項目の Members に A を書くと、一覧が置き換わり、A だけが残ります（組込み Administrator を除きます）。A の項目の Member Of に Administrators を書くと、A の所属だけが確保され、Administrators のほかのメンバーは残ります。[[6]](#ch47-ref-6) 編集するときは、どちら側を構成しているかを確かめます。

2つの指定方法による適用結果の違いを[図47-7](#figure-47-security-settings-09)で比較します。

<a id="figure-47-security-settings-09" name="figure-47-security-settings-09"></a>

![図47-7 Restricted Groups の Members と Member Of](../images/47-security-settings-09.png)

**図47-7**　Restricted Groups の Members と Member Of

[図47-7](#figure-47-security-settings-09)のように、Administrators グループに対して Members を使うか Member Of を使うかで適用後のメンバー構成は大きく変わります。Members は宣言した一覧そのものに置き換えるため、一覧にないグループ B は除かれてグループ A が加わります（組込みの Administrator は除かれません）。一方、Member Of ではグループ A の所属が確保されるだけで、既存のほかのメンバーはそのまま残ります。

<a id="ch47-restricted-groups-d92fcf2" name="ch47-restricted-groups-d92fcf2"></a>

#### 2.6.4 ドメイングループには使えない

Restricted Groups はクライアント構成としてローカルグループ向けに設計されており、ドメイングループのメンバー管理はサポート対象外です。[[6]](#ch47-ref-6) ドメイングループのメンバーは AD の管理ツールと適切な委任で管理します。

DC の Administrators などは、Builtin コンテナーのグループで、すべての DC が共有します（[第34章 2.1.5節](34-security-principals.md#ch34-principal-authorities-2d18ca2)）。メンバーサーバー用のローカルグループの設定を DC にそのまま適用すると、1台ではなく、ドメイン全体の組み込みグループに作用します。Windows LAPS などの管理手法も、アカウント・グループ・資格情報の役割を分けて設計します（[第61章 2.1節](61-windows-laps.md#ch61-laps-platform)）。

<a id="ch47-observe-local-group-members" name="ch47-observe-local-group-members"></a>

#### 2.6.5 サーバーのローカル Remote Desktop Users および Administrators 構成の表示

メンバーサーバーのローカルグループ `Remote Desktop Users` と `Administrators` には、`PrincipalSource` が `Local` の主体と `ActiveDirectory` の主体が混在します（実効状態の確認手順は[4.7.4節](#ch47-security-diagnosis-dabf8f0)）。次のコマンドで両グループのメンバー一覧を表示できます。

```powershell
Get-LocalGroupMember 'Remote Desktop Users' -ErrorAction SilentlyContinue |
    Format-Table Name,ObjectClass,PrincipalSource -AutoSize
Get-LocalGroupMember 'Administrators' |
    Format-Table Name,ObjectClass,PrincipalSource -AutoSize
```

<a id="ch47-screen-verify-41-10" name="ch47-screen-verify-41-10"></a>

![画面47-8 メンバーサーバーの Remote Desktop Users および Administrators メンバー一覧](../images/captures/VERIFY-47-10.png)

**画面47-8**　メンバーサーバーの Remote Desktop Users および Administrators メンバー一覧

[画面47-8](#ch47-screen-verify-41-10)では、1つ目の `Remote Desktop Users` がメンバー 0件のため空で返り、2つ目の `Administrators` には `PrincipalSource` が `ActiveDirectory` であるドメイン側の `Domain Admins` グループと、`PrincipalSource` が `Local` であるローカル SAM の組込み `Administrator` が並んでいます。Restricted Groups でローカルグループを管理する際は、このように `Local` 主体と `ActiveDirectory` 主体が混在している実態を確認したうえで、`Members`（一覧置換）と `Member Of`（包含追加）のどちらを使うかを決めます。

さらに詳しく：[3.1.4 INF の宣言](#ch47-security-payloads-19a08e6)、[3.4 設定値・既定値・上限の一覧](#ch47-settings-limits)

実機で確かめる：[4.5 Restricted Groups の適用前後のメンバーを確認する](#ch47-observe-restricted-groups)

<a id="ch47-resource-security" name="ch47-resource-security"></a>

### 2.7 サービス、ファイル、レジストリのセキュリティ

[2.3節](#ch47-security-processing)で見た取得・統合・構成の流れは、サービス、ファイル、レジストリ、イベントログの設定にも共通します。高度な監査だけは、別の拡張で処理されます（[2.8節](#ch47-audit-policy)）。この節の設定は、サービス、ファイル、レジストリのキー、イベントログのアクセス制御を変えます。

<a id="ch47-resource-security-061256e" name="ch47-resource-security-061256e"></a>

#### 2.7.1 サービス

サービス設定には起動方式とサービスオブジェクトのアクセス制御などが関係します。起動方式を Disabled にしても、動いているプロセスは止まらず、次の起動から反映されます。サービスの開始と停止の権限は、サービスオブジェクトの ACL で別に決まります。この3つ（起動方式の変更、稼働中のプロセスの終了、開始・停止権限の付与）を同じものとして扱うと、止めたつもりのサービスが動き続けたり、依存サービスや更新・保守ソフトが予期せず影響を受けたりします。依存サービス、次回起動、更新・保守ソフトへの影響を確認します。

サービスの ACL を誤ると、一般利用者が重要サービスを変更できる、逆に管理ツールが制御できないなどの問題が起きます。サービスが実行するファイルの ACL とサービスオブジェクト自身の ACL も別です。実行ファイルの ACL が緩いと、サービスの ACL が正しくても実行ファイルを差し替えられるため、両方を検査します。

<a id="ch47-observe-disabled-services-status" name="ch47-observe-disabled-services-status"></a>

#### 2.7.2 StartType が Disabled に設定されたサービス一覧の表示

サービスの起動種別（`StartType`）と現在の実行状態（`Status`）は独立した属性として管理されます（切り分けの確認点は[4.7.4節](#ch47-security-diagnosis-dabf8f0)）。クライアント端末では次のコマンドで `StartType` が `Disabled` のサービス一覧を表示できます。

```powershell
Get-Service |
    Where-Object { $_.StartType -eq 'Disabled' } |
    Select-Object -First 10 Name,Status,StartType |
    Format-Table -AutoSize
```

<a id="ch47-screen-verify-41-19" name="ch47-screen-verify-41-19"></a>

![画面47-9 クライアント端末の StartType=Disabled サービス一覧（Name・Status・StartType）](../images/captures/VERIFY-47-19.png)

**画面47-9**　クライアント端末の StartType=Disabled サービス一覧（Name・Status・StartType）

[画面47-9](#ch47-screen-verify-41-19)では、`RemoteRegistry` や `RemoteAccess`、`ssh-agent` など `StartType` が `Disabled` になっている 10個のサービスすべてで `Status` も `Stopped` になっていることが分かります。

| サービス起動種別の状態（System Services GPO） | `StartType`（構成） | 稼働中の `Status` | 次回起動時の動作 |
|---|---|---|---|
| `Automatic`（有効） | `Automatic` | `Running` | OS 起動時に自動開始される |
| `Disabled` へ変更した直後（再起動前） | `Disabled` | **`Running` のまま残る場合あり** | 現在のプロセスは自動停止しない |
| `Disabled` 適用後（再起動または手動停止後） | `Disabled` | `Stopped` | 次回以降も起動せず、手動開始も拒否される |

<a id="ch47-resource-security-55b15dc" name="ch47-resource-security-55b15dc"></a>

#### 2.7.3 ファイルシステム

File System 設定はファイル・ディレクトリのセキュリティ記述子と、子への伝播・継承に関係します。ファイル内容を更新する[グループポリシー基本設定](../GLOSSARY.md#term-gpp)（GPP）やスクリプトとは別物です。対象パスの存在、OS や製品のバージョンによる場所の違い、既存の明示 ACE、継承保護を確かめます。対象のパスがなければその項目は失敗し、既存の明示 ACE や継承保護があると、期待した結果にならないことがあります。

Rootsec.inf（[3.3.6節](#ch47-role-baselines-66e9945)）のような、ドライブのルートの ACL を戻すテンプレートを、現在の全ドライブへ適用すると、OS、アプリケーション、サービス、更新基盤が必要とする ACL を壊すおそれがあります。現在の状態と必要な変更範囲を比べ、最小の対象で試験してから適用します。

<a id="ch47-observe-filesystem-acl-and-service" name="ch47-observe-filesystem-acl-and-service"></a>

#### 2.7.4 保護されたシステムディレクトリーの ACL 保護状態とサービス起動種別の表示

重要なシステムディレクトリー（`C:\Windows\System32\config`）は親フォルダーからの継承を遮断した明示 ACL で保護されており、代表サービス（`Spooler`）の実行状態と起動種別も別々に保持されます（サービスの仕組みは[2.7.1節](#ch47-resource-security-061256e)）。メンバーサーバーでは次のコマンドで両方を表示できます。

```powershell
Get-Acl 'C:\Windows\System32\config' |
    Select-Object Path,Owner,AreAccessRulesProtected |
    Format-List
Get-Service Spooler |
    Format-Table Name,Status,StartType -AutoSize
```

<a id="ch47-screen-verify-41-16" name="ch47-screen-verify-41-16"></a>

![画面47-10 System32\config の AreAccessRulesProtected と Spooler サービス起動種別](../images/captures/VERIFY-47-16.png)

**画面47-10**　System32\config の AreAccessRulesProtected と Spooler サービス起動種別

[画面47-10](#ch47-screen-verify-41-16)の ACL 出力では、`C:\Windows\System32\config` の所有者が `NT AUTHORITY\SYSTEM` であり、`AreAccessRulesProtected : True`（親フォルダーからの ACL 継承を遮断して明示 ACE で保護）となっています。File System セキュリティ設定で上位パスから不用意に ACL 置換を伝播させると、このようなシステム保護構造を壊すおそれがあります。続くサービス確認では `Spooler` サービスの現在の実行状態（`Status : Running`）と起動種別（`StartType : Automatic`）が別々の列として表示されており、GPO で起動種別を変える操作と稼働中プロセスの停止を分けて確かめる必要があると分かります。

<a id="ch47-resource-security-c441842" name="ch47-resource-security-c441842"></a>

#### 2.7.5 レジストリ

Registry のセキュリティ設定はキーの ACL などを扱います。Administrative Templates（[第46章 2.5.4節](46-administrative-templates.md#ch46-policy-states-f9aac1b)）で設定する通常のレジストリ値とは異なります。管理用テンプレートはキーの下の値を設定し、ここで扱うのはキーそのものの ACL です（[3.1.4節](#ch47-security-payloads-19a08e6)と同じ区別）。値が正しくても、サービスのアカウントがキーを読めない ACL になれば機能は失敗します。

親キーの ACL を継承として伝播させる設定では継承を遮断した子キーの ACL は変わらず、逆に子キーまで置き換える設定を選ぶと子キーに付けた明示的な ACE が失われます（[2.3.2節](#ch47-security-processing-25443e2)）。また、GPO の解除後に以前のキー ACL が自動で復元される保証はないため（[2.9節](#ch47-settings-persistence)）、変更前のセキュリティ記述子と意図する権限を控えて回復手順を用意してください。

<a id="ch47-resource-security-7b2294f" name="ch47-resource-security-7b2294f"></a>

#### 2.7.6 イベントログ

ログサイズ、保持、アクセス、監査成功・失敗の設定は関連しますが、同じではありません。監査を増やしてもログがすぐ循環して必要な証拠を失えば運用要件を満たしません。容量、転送、保持、閲覧権限、機密情報の扱いを同時に設計します。

イベントログの一部の設定は、管理用テンプレートなど別の経路でも管理できます。最大サイズの場合、管理用テンプレートの Event Log Service ポリシーを有効にするとそのポリシー値が使われ、無効または未構成のときはローカル構成値が使われます。[[24]](#ch47-ref-24) 別のレジストリキーに値を書く2つの経路を、単に「最後に処理された CSE が勝つ」とは扱いません。両方の設定元と保存先、単位（KB とバイト）、`wevtutil gl` などの機能側の構成を確かめます。

<a id="ch47-observe-eventlog-maxsize-logmode" name="ch47-observe-eventlog-maxsize-logmode"></a>

#### 2.7.7 Security・Application・System 各イベントログの最大サイズと LogMode の表示

主要 3ログ（`Security`・`Application`・`System`）の最大サイズと保持方式（`LogMode`）は、DC やメンバーサーバーの PowerShell で `Get-WinEvent -ListLog` を使って一覧表示できます（GUI ではイベントビューアーの `Windows Logs`（Windows ログ）で各ログの `Properties`（プロパティ）を開きます）。

```powershell
Get-WinEvent -ListLog Security,Application,System |
    Select-Object LogName,MaximumSizeInBytes,LogMode |
    Format-Table -AutoSize
```

<a id="ch47-screen-verify-41-18" name="ch47-screen-verify-41-18"></a>

![画面47-11 Get-WinEvent -ListLog による主要 3ログの最大サイズと LogMode 一覧](../images/captures/VERIFY-47-18.png)

**画面47-11**　Get-WinEvent -ListLog による主要 3ログの最大サイズと LogMode 一覧

[画面47-11](#ch47-screen-verify-41-18)では、`Security`・`Application`・`System` の 3ログすべてで `MaximumSizeInBytes` が `20971520`（20 MB＝`20480` KB）、`LogMode` が `Circular`（上限到達時に古いイベントから上書き）となっています。出力項目の読み方を整理すると次のとおりです。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| `LogName` | `Security`・`Application`・`System` | 監査・適用結果・サービス稼働を記録する主要 3ログ |
| `MaximumSizeInBytes` | `20971520`（20 MB＝`20480` KB） | 既定の最大ログサイズ。監査サブカテゴリを増やす場合は発生量に合わせて拡張する |
| `LogMode` | `Circular`（必要に応じて古いイベントから上書き） | 上限に達すると古い記録から順に消えるため、容量拡張や、セキュリティ情報イベント管理（SIEM）への転送と組にして運用する |

イベントログの保持方式（`LogMode`）によって、上限に達したときの動きが変わります。

| ログ保持方式の設定 | 上限到達時の動作 | 運用上の影響 |
|---|---|---|
| 必要に応じて上書き（`Circular`：既定） | 古いイベントから順に上書きして記録を続ける | 20 MB のままだと監査を増やした際に短時間で証跡が消える |
| 満杯時にアーカイブ（`AutoBackup`） | 現在のログを別ファイルへ退避して新しいログを始める | ディスク容量を監視しないと空き容量を圧迫する |
| イベントを上書きしない（`Retain`） | 手動で消去するまで新規イベントを記録しない | `CrashOnAuditFail` 併用時はシステム停止につながるおそれがある |

さらに詳しく：[3.1.5 設定の種類](#ch47-security-payloads-287307d)、[3.3 Windows Server 2025 のベースライン](#ch47-role-baselines)

<a id="ch47-audit-policy" name="ch47-audit-policy"></a>

### 2.8 基本監査と高度な監査

監査には、Security Settings の中に2つの設定の系統があります。両者は保存されるファイルも処理する拡張も違うので、同じ端末に両方を設定すると結果の読み方が変わります。

<a id="ch47-audit-policy-0d26460" name="ch47-audit-policy-0d26460"></a>

#### 2.8.1 2つの粒度

基本 Audit Policy は広いカテゴリを構成します。Advanced Audit Policy Configuration はサブカテゴリでより細かく成功・失敗を制御します。現行の Windows では後者を基準に監査を設計します。カテゴリ単位の設定は、「Force audit policy subcategory settings」を無効にすると、サブカテゴリの設定を上書きします[[17]](#ch47-ref-17)。そのため、両方を混ぜると、細かく決めたサブカテゴリの設定が崩れることがあります[[1]](#ch47-ref-1)。

「Audit: Force audit policy subcategory settings (Windows Vista or later) to override audit policy category settings」というセキュリティオプション（`SCENoApplyLegacyAuditPolicy`）を有効（`1`）にすると、グループポリシーとローカルセキュリティポリシーのツールからのカテゴリ単位（基本監査）の設定は適用されなくなります。端末・メンバーサーバー・DC の実効既定は Enabled である一方、Default Domain Policy と Default Domain Controllers Policy での定義は Not defined です[[25]](#ch47-ref-25)。そのため、既定の GPO のままの端末ではレジストリ値自体が未設定（`(not set)`）になっていることがあります。高度な監査を使う環境では、基本監査による上書きを確実に防ぐため、このオプションを明示的に有効（`1`）へ構成したうえで端末の実効値も確認してください[[1]](#ch47-ref-1)[[29]](#ch47-ref-29)[[30]](#ch47-ref-30)。

このオプションが有効（`1`）の端末では、高度な監査を定義した端末に別の GPO で基本監査を足しても適用されません。GPO のレポートには基本監査の値が出ますが、`auditpol` の実効の設定とは合いません。無効（`0`）にすると、逆に基本監査がサブカテゴリを上書きします。そのため、監査の定義方法は1つにそろえ、実効状態を `auditpol` で確認します[[1]](#ch47-ref-1)[[16]](#ch47-ref-16)。

2つの監査の保存先・処理する拡張・実効設定に至る経路の違いを[図47-8](#figure-47-security-settings-10)に示します。

<a id="figure-47-security-settings-10" name="figure-47-security-settings-10"></a>

![図47-8 基本監査と高度な監査の処理の違い](../images/47-security-settings-10.png)

**図47-8**　基本監査と高度な監査の処理の違い

[図47-8](#figure-47-security-settings-10)で対比したとおり、基本監査は GptTmpl.inf の `[Event Audit]` を Security CSE が読み込んでカテゴリ単位で構成するのに対し、高度な監査は `audit.csv` を Audit CSE が読み込んでサブカテゴリ単位で適用します。ここで「Force audit policy subcategory settings」のセキュリティオプション（`SCENoApplyLegacyAuditPolicy`）が有効（既定）になっていると、基本監査は適用されません。GPO のレポートに基本監査の値が表示されていても、実効の監査設定は `auditpol` で確認します。

<a id="ch47-observe-sce-no-legacy-audit" name="ch47-observe-sce-no-legacy-audit"></a>

#### 2.8.2 SCENoApplyLegacyAuditPolicy レジストリ値と高度な監査サブカテゴリの表示

古い基本監査ポリシーが高度な監査サブカテゴリを上書きするかどうかは、クライアント端末の `HKLM:\SYSTEM\CurrentControlSet\Control\Lsa` にある `SCENoApplyLegacyAuditPolicy` レジストリ値で切り替わります（値の定義は[3.4節](#ch47-settings-limits)）。次のコマンドでレジストリ値の有無と `Logon/Logoff` サブカテゴリの実効設定を並べて表示できます。

```powershell
$v = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Lsa' -Name SCENoApplyLegacyAuditPolicy -ErrorAction SilentlyContinue).SCENoApplyLegacyAuditPolicy
"SCENoApplyLegacyAuditPolicy: $(if($null -ne $v){$v}else{'(not set)'})"
auditpol /get /category:'{69979849-797A-11D9-BED3-505054503030}' | Select-Object -First 12 # Logon/Logoff
```

<a id="ch47-screen-verify-41-09" name="ch47-screen-verify-41-09"></a>

![画面47-12 Lsa\SCENoApplyLegacyAuditPolicy の値と auditpol Logon/Logoff サブカテゴリ設定](../images/captures/VERIFY-47-09.png)

**画面47-12**　Lsa\SCENoApplyLegacyAuditPolicy の値と auditpol Logon/Logoff サブカテゴリ設定

[画面47-12](#ch47-screen-verify-41-09)では、`SCENoApplyLegacyAuditPolicy` が `(not set)`（既定 GPO 上は未定義でレジストリ値なし）であり、続く `auditpol /get` では `Logon` が `Success and Failure`、`Logoff` と `Account Lockout` が `Success`、`IPsec Main Mode` が `No Auditing` とサブカテゴリごとに異なる粒度で動いています。

| 設定の状態（`SCENoApplyLegacyAuditPolicy`） | 基本監査 GPO を追加したときの動作 | `auditpol` で確認できる結果 |
|---|---|---|
| 未設定（`(not set)`：既定 GPO 上は未定義、[画面47-12](#ch47-screen-verify-41-09)） | 実効の既定は有効（`1` と同じ）とされ、基本監査のカテゴリ設定は抑止される。ただし既定の GPO は値を定義しない[[29]](#ch47-ref-29)[[30]](#ch47-ref-30) | 高度な監査のサブカテゴリの値が残る（有効（`1`）の行と同じ） |
| 有効（`1`） | 基本監査カテゴリ設定は抑止され、高度な監査サブカテゴリが維持される | 高度な監査で設定したサブカテゴリごとの値がそのまま残る |
| 無効（`0`） | 基本監査のカテゴリ設定が適用され、該当カテゴリ内のサブカテゴリ設定を上書きする | 意図せずサブカテゴリの監査が広範囲に有効・無効へ書き換わる |

公開仕様（MS-GPSB・MS-GPAC）は、高度な監査を使う端末では、基本監査による上書きを確実に防ぐため `1` を明示的に構成することを推奨しています[[29]](#ch47-ref-29)[[30]](#ch47-ref-30)。

> [!NOTE]
> 本番から切り離した試験用 OU で動きを比べるときは、事前に `auditpol /backup` で設定を退避したうえで、試験用 GPO の「Local Policies > Security Options > Audit: Force audit policy subcategory settings (Windows Vista or later) to override audit policy category settings」を「有効（`1`）」または「無効（`0`）」に切り替えて `gpupdate /force` を実行し、`auditpol /get /category:'{69979849-797A-11D9-BED3-505054503030}'` の変化を比較してください。確認後は試験用 GPO のリンクを外し、`auditpol /restore` で元の監査設定を復元してください。

<a id="ch47-audit-policy-2f45be9" name="ch47-audit-policy-2f45be9"></a>

#### 2.8.3 Audit CSE の固有の処理

高度な監査は、GPT の `Machine\Microsoft\Windows NT\Audit\audit.csv`（ローカル GPO では `%SYSTEMROOT%\system32\GroupPolicy\Machine\Microsoft\Windows NT\Audit\Audit.csv`）に保存され、監査の CSE（Auditcse.dll）が読んで適用します。[[7]](#ch47-ref-7)[[16]](#ch47-ref-16) この拡張は専用のログ（Applications and Services Logs > Microsoft > Windows > Security-Audit-Configuration-Client > Operational）を持ちます。Group Policy Operational のイベント 5016 で戻り値 `-2147483638`（E_PENDING）が出ても、監査の CSE では設計どおりです。この値はエンジンが監査の拡張を処理する非同期のスレッドを開始したことを示し、設定が適用されていても記録されます。[[7]](#ch47-ref-7) したがって、5016 の戻り値だけで失敗と判断せず、`Microsoft-Windows-Security-Audit-Configuration-Client/Operational` ログと、auditpol の実効の値を確認します。

高度な監査について、secpol.msc が表示するのはローカル GPO の設定であり、AuditPol で直接設定したサブカテゴリと統合した実効表示にはなりません。[[16]](#ch47-ref-16) この制約は高度な監査固有のものです。GPO のレポートに監査の設定が出ることは GPO 側の定義の存在を示すにとどまり、実効の設定は `auditpol /get /category:*` で確認します。このように、Security Settings というツリーの下でも、拡張ごとに処理方式が異なります。

実機で確かめる：[4.6 端末で有効な監査サブカテゴリを確認する](#ch47-audit-policy-cfc3a86)

<a id="ch47-audit-policy-6e22486" name="ch47-audit-policy-6e22486"></a>

#### 2.8.4 監査が記録する範囲

File System の監査は、一致する SACL（監査の ACE の一覧。[第38章 2.3節](38-security-descriptors-acls.md#ch38-dacl-sacl)）を持つオブジェクトだけが対象で、Handle Manipulation も SACL を構成したオブジェクトだけが対象です。[[18]](#ch47-ref-18) そのため、サブカテゴリを有効にしても、SACL のないファイルではイベントが出ません。コンピューター全体を監査したいときは、Global Object Access Auditing で、ファイルシステムまたはレジストリのコンピューター全体の SACL を定義できます。これは個々の SACL と組み合わせて評価され、どちらかに一致すればイベントになります。[[18]](#ch47-ref-18) SACL があるのにイベントが出ないときは、サブカテゴリの成功・失敗の指定、対象主体、アクセスの種類、ログの保持を順に確かめます。

プロセス起動時の監査では、`Detailed Tracking` カテゴリのサブカテゴリ「Audit Process Creation」を有効にするとイベント `4688` が記録されます。さらに管理用テンプレート `System\Audit Process Creation` の「Include command line in process creation events」（既定は未構成）を有効にすると、`4688` にプロセスのコマンドライン文字列が平文で含まれます[[27]](#ch47-ref-27)。調査情報が増える一方、コマンドライン引数に渡したパスワードなどの秘密が Security ログを読める主体に露出するおそれがあるため、Security ログの閲覧権限を制限し、アプリケーションやスクリプトで引数に秘密を渡さない扱いを徹底します[[27]](#ch47-ref-27)。

<a id="ch47-observe-global-object-access-auditing" name="ch47-observe-global-object-access-auditing"></a>

#### 2.8.5 auditpol /resourceSACL による Global Object Access Auditing と File System 監査の表示

コンピューター全体のファイル監査 SACL（Global Object Access Auditing）の有無と `File System` サブカテゴリの実効設定は、DC や端末で次のコマンドを実行して並べて表示できます。

```powershell
auditpol /resourceSACL /type:File /view | Select-Object -First 12
auditpol /get /subcategory:'{0CCE921D-69AE-11D9-BED3-505054503030}' # File System
```

<a id="ch47-screen-verify-41-14" name="ch47-screen-verify-41-14"></a>

![画面47-13 auditpol /resourceSACL /type:File および File System サブカテゴリ設定](../images/captures/VERIFY-47-14.png)

**画面47-13**　auditpol /resourceSACL /type:File および File System サブカテゴリ設定

[画面47-13](#ch47-screen-verify-41-14)のグローバル SACL 確認では、`auditpol /resourceSACL /type:File /view` が `Currently, there is no global SACL for this resource type.` を返し、グローバル SACL が未設定であることが分かります。一方、続く `Object Access` カテゴリ配下の `File System` サブカテゴリは `Success and Failure`（有効）になっています。

| Global Object Access Auditing（File System）の状態 | 個別 SACL のないファイルへアクセスしたときの動作 | `Security` ログ（イベント `4663` など） |
|---|---|---|
| 未設定（既定） | 個別 SACL が付いたファイルだけが監査される | 一般ファイルへのアクセスは記録されない |
| グローバル SACL を定義 | 端末全体のファイルに対してグローバル SACL と個別 SACL の両方が評価される | 条件に一致するファイルアクセスが広範囲に記録され、ログ量が増える |

<a id="ch47-ad-directory-audit" name="ch47-ad-directory-audit"></a>

#### 2.8.6 DC で記録する操作とログの量

AD DS の監査を設計するときは、何をしたかと誰が実行したかを追えるように、DC の監査サブカテゴリと、オブジェクトに付ける[監査用の SACL](38-security-descriptors-acls.md#ch38-dacl-sacl) を組み合わせます。オブジェクトへのアクセス（4662）と変更（5136・5137・5141）は、サブカテゴリが有効なことと、対象オブジェクトに一致する SACL があることの両方がそろったときだけ記録されます（[第67章 2.5節](67-security-audit-logs.md#ch67-ds-access-changes)）。`DS Access` のうち複製に関わる2つのサブカテゴリは、対象と記録量が異なります[[18]](#ch47-ref-18)[[23]](#ch47-ref-23)。

| サブカテゴリ | 主に確認できること | 設計上の注意 |
|---|---|---|
| Directory Service Replication | NC の同期の開始・終了。代表例は 4932・4933 です。| オブジェクトを更新した利用者の監査とは別です。NC、相手 DC、時刻を複製の診断と照合します。|
| Detailed Directory Service Replication | 複製された属性や複製のエラーなど、より細かい記録です。| DC で大量のイベントが発生し得るため、複製障害の調査など目的と期間を定めて使います。|

コンピューターアカウントの作成・変更・削除を追う 4741・4742・4743 は `Computer Account Management` に属します。資格情報の検証やチケットの発行は `Account Logon` に属するので、`DS Access` だけを有効にしても集まりません[[18]](#ch47-ref-18)。各 DC で実効の監査設定と発生件数を確認し、必要な期間の Security ログが保持され、収集先にも届くように容量と転送を見積もります。ログがないときは「操作がなかった」と結論する前に、SACL、サブカテゴリ、記録した DC、保持期間を確かめます。

さらに詳しく：[3.1.5 設定の種類](#ch47-security-payloads-287307d)、[3.4 設定値・既定値・上限の一覧](#ch47-settings-limits)

<a id="ch47-settings-persistence" name="ch47-settings-persistence"></a>

### 2.9 永続性と「未構成」

Security Settings では、GPO のリンクを外したり項目を未構成に戻したりしても、設定の種類や履歴の有無によって端末上に構成値が残ることがあります。

<a id="ch47-settings-persistence-81f375c" name="ch47-settings-persistence-81f375c"></a>

#### 2.9.1 元の状態へ自動では戻らない設定

ファイルやレジストリの ACL、および適用前の値が存在しない設定は、GPO が対象外になったり未定義に戻ったりした後も自動では元の状態へ復帰しません。以前の値がデータベースに記録されていれば、GPO が設定を定義しなくなったときにその値へ戻り、記録がなければ構成された値がそのまま残ります。後者のように設定が端末へ残る現象を tattooing と呼びます。[[1]](#ch47-ref-1)[[11]](#ch47-ref-11) 管理用テンプレートでは、ポリシー キー（`Software\Policies` 配下）に書かれた値は GPO のリンク解除で自動削除されますが、それ以外の領域への書き込みは、ここでも端末に残ります（両者の実機比較は[第46章](46-administrative-templates.md#ch46-screen-verify-46-21)）。

解除後に値が残る設定も、元へ戻る設定もあり、結果は設定の種類、対象 OS、以前の構成、上位 GPO、別の管理ソースによって決まります。GPO の設定を解除しても、端末が変更前の状態に完全に戻るとは限りません。

GPO が外れたあとに設定値が元に戻るかどうかが分かれる条件を[図47-9](#figure-47-security-settings-11)に示します。

<a id="figure-47-security-settings-11" name="figure-47-security-settings-11"></a>

![図47-9 GPO が外れたあとに残る設定](../images/47-security-settings-11.png)

**図47-9**　GPO が外れたあとに残る設定

[図47-9](#figure-47-security-settings-11)のとおり、Security CSE が処理する設定で GPO が外れたときに元の値へ戻るかどうかは、セキュリティデータベース（`secedit.sdb`）に以前の値の記録があるかで決まります。記録があれば以前の値へ戻り、ファイルやレジストリの ACL など記録がない項目では構成された値がそのまま端末に残ります。一方、Audit CSE が `audit.csv` で処理する高度な監査は、`secedit.sdb` の履歴による復元の対象と同じには扱えません。試験では、GPO のリンクを外して更新すると、その GPO が定義していたサブカテゴリは `No Auditing` になり、適用前の値には戻りませんでした（[4.6節](#ch47-audit-policy-cfc3a86)）。なお、セキュリティデータベースを削除すると以前の値の記録が失われ、GPO を外しても以前の値へ戻せなくなります。

<a id="ch47-settings-persistence-23375b8" name="ch47-settings-persistence-23375b8"></a>

#### 2.9.2 履歴と元の値

構成エンジンが持つ既存値・履歴は、解除時の動作に関係します。以前の値が記録されていれば戻せる場合がありますが、記録がない、ACL を変更した、別の管理ソースが同じ項目を管理する場合は一般化できません。データベースを削除すると、戻すための記録が失われ、かえって GPO を外しても値が戻らなくなることがあるので、初期状態へ戻す手段としては使いません（[2.2.4節](#ch47-security-components-fcb295c)）。

GPO を復元しても、対象端末のファイルや LSA をバックアップ時の完全な状態へ巻き戻すものではありません。スクリプトが変更した状態、別ソースの値、アプリケーションのデータは別です。[[5]](#ch47-ref-5)

<a id="ch47-settings-persistence-a749e01" name="ch47-settings-persistence-a749e01"></a>

#### 2.9.3 回復計画

適用前に現状の設定と ACL、必要なログオン・サービス アカウントを記録します。記録の例として、ユーザー権利などは `secedit /export`（[3.2節](#ch47-security-migration)）で、監査は `auditpol /backup`[[21]](#ch47-ref-21) で書き出せます。セキュリティテンプレートを `secedit /configure` で端末に直接適用するときは、適用前に `secedit /generaterollback` で、そのテンプレートに対する戻し用のテンプレート（ロールバックテンプレート）を作れます。戻し用のテンプレートが既にあれば上書きされ、指定したテンプレートと現在の構成との違いは `scesrv.log` に記録されます。[[32]](#ch47-ref-32) ただし、戻し用のテンプレートに入らない節があります。Windows Server 2025 のメンバーサーバーで、次の表の 8つの節を持つテンプレート（`[Registry Keys]` と `[File Security]` には、端末にないキーとフォルダーを指定）を指定して `secedit /generaterollback /db <データベース> /cfg <テンプレート> /rbk <出力> /log <ログ> /quiet` を実行すると、出力は次のようになります。

| 指定したテンプレートの節 | 戻し用のテンプレートへの出力 |
| --- | --- |
| `[System Access]` | 現在の値で出力（例：`MinimumPasswordLength = 7`） |
| `[Event Audit]` | 現在の値で出力 |
| `[Privilege Rights]` | 現在の値で出力（割り当てのない権利は空の値） |
| `[Registry Values]` | 現在の値で出力 |
| `[Service General Setting]` | 現在の起動の種類で出力（例：自動起動を表す `"Spooler",2,""`） |
| `[Group Membership]` | 現在のメンバーで出力 |
| `[Registry Keys]` | 出力されない |
| `[File Security]` | 出力されない |

`[Registry Keys]` と `[File Security]` に、端末に存在するキーとフォルダー（`MACHINE\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon` と `%SystemRoot%\Temp`）を、モード `2` で指定した場合も、戻し用のテンプレートにこの 2つの節は出ませんでした。確かめたのはこの指定だけなので、キーとファイルの ACL の戻しを戻し用のテンプレートに期待せず、`icacls` などで別に記録します。

解除時に期待する結果を項目ごとに定め、逆の設定を明示する必要があるか検討します。遠隔管理が失われる変更には、コンソールや別の回復経路を用意します。

「リンク解除」「GPO 未構成」「GPO Restore」「元の ACL への復帰」「サービス再起動」「OSConfig 管理解除」は、それぞれ別の操作で、戻るものが違います。GPO を削除しても、端末に残った値や変更された ACL は戻りません。

さらに詳しく：[3.2 移行とバックアップ](#ch47-security-migration)、[3.3.5 ベースラインの解除](#ch47-role-baselines-fc167af)

実機で確かめる：[4.6 端末で有効な監査サブカテゴリを確認する](#ch47-audit-policy-cfc3a86)、[4.7 セキュリティ設定の適用結果と展開の影響を確認する](#ch47-security-diagnosis)

<a id="ch47-security-options" name="ch47-security-options"></a>

### 2.10 セキュリティオプション

Security Options は、`Local Policies` の配下で端末の動作を決めるレジストリ値を `GptTmpl.inf` の `[Registry Values]` に保存して構成する設定です。ドメインコントローラー、メンバーサーバー、クライアントのどこに適用するかで、適用される設定が異なります。Active Directory の運用では、[LDAP 署名](../GLOSSARY.md#term-ldap-signing)や NTLM 認証レベル、対話型ログオンの制御などが代表的な項目です。

| 設定 | 適用される範囲 | 詳しい説明の章 |
| --- | --- | --- |
| Domain controller: LDAP server signing requirements | DC の LDAP サーバー署名要件 | [第18章 3.1節](18-ldap-security.md#ch18-server-defaults) |
| Network security: LAN Manager authentication level | クライアントとサーバーの NTLM 応答 | [第32章 2.6節](32-ntlm-authentication.md#ch32-lm-levels) |
| Interactive logon の各設定 | 端末の対話型ログオンの動作 | [第33章 3.5節](33-interactive-logon.md#ch33-values-and-limits) |

このほか、個人用の Microsoft アカウントがドメイン参加端末へ追加されたり、ドメインアカウントに関連付けられたりするのを防ぐには、`Local Policies\Security Options` の「Accounts: Block Microsoft accounts」（既定は未構成）を使います。Microsoft アカウントの追加だけを禁止するか、追加とサインインの両方を禁止するかを選べます。アプリ認証での利用も止めるには、管理用テンプレート `Windows Components\Microsoft account` の「Block all consumer Microsoft account user authentication」（資料によっては「Apps and services: Block Microsoft account user authentication」と書かれています）を併用します[[26]](#ch47-ref-26)。また、基本監査と高度な監査の優先順位を制御する「Audit: Force audit policy subcategory settings (Windows Vista or later) to override audit policy category settings」（`SCENoApplyLegacyAuditPolicy`）も Security Options の設定です（[2.8.1節](#ch47-audit-policy-0d26460)）。

Security Options のうち、組み込みの Administrator・Guest アカウントの有効・無効と名前の変更、ログオン時間外の強制ログオフの5つは、DC にはドメインのルートにリンクした GPO からだけ適用されます。DC の Administrator の名前を変える、DC で Guest を無効にする、といった設定を Domain Controllers OU の GPO に入れても DC には効かないので、ドメインのルートにリンクした GPO で構成します（[2.4.1節](#ch47-account-policy-75e23ec)）。[[12]](#ch47-ref-12)

さらに詳しく：[3.1.4 INF の宣言](#ch47-security-payloads-19a08e6)

<a id="ch47-observations" name="ch47-observations"></a>

### 2.11 状態の確認に使う値とコマンド

セキュリティ設定拡張の調査では、GPO に保存された設定内容と、対象端末で実際に有効になっている状態を分けて確認します。確認に使う主な値とコマンドは次のとおりです。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| MinPasswordLength | DC が保持するドメインの既定の最小パスワード長です。メンバーのローカル値とは別です。| Get-ADDefaultDomainPasswordPolicy | [2.4.1 ドメインアカウント](#ch47-account-policy-75e23ec)、[4.3.1 適用前の net accounts（ローカルとドメイン）](#ch47-screen-verify-41-02-a-section) |
| Restricted Groups の適用前後のメンバー | GPO に定義した一覧と、対象端末に実際に残ったメンバーを比較できます。| [画面47-19a](#ch47-screen-verify-41-04-a)、[画面47-19b](#ch47-screen-verify-41-04-b)「Remote Desktop Users のメンバー」 | [2.6 Restricted Groups](#ch47-restricted-groups)、[4.5 Restricted Groups の適用前後のメンバーを確認する](#ch47-observe-restricted-groups) |
| 監査サブカテゴリごとの成功／失敗の設定 | 対象端末で有効になっている監査の範囲を示します。| auditpol /get /category:* | [4.6 端末で有効な監査サブカテゴリを確認する](#ch47-audit-policy-cfc3a86) |
| CSE 開始・終了・エラー | 適用対象の選択後に、どの拡張の処理で失敗したかを絞る材料になります。| Microsoft-Windows-GroupPolicy/Operational ログ | [4.7.3 拡張は成功したか](#ch47-security-diagnosis-90148ad)、[4.7 セキュリティ設定の適用結果と展開の影響を確認する](#ch47-security-diagnosis) |

<a id="ch47-details" name="ch47-details"></a>

## 3. 詳細：セキュリティ設定拡張を支える内部の構造とベースライン

<a id="ch47-security-payloads" name="ch47-security-payloads"></a>

### 3.1 保存構造と設定の種類

前提：[2.1 セキュリティ設定拡張の役割と範囲](#ch47-security-settings-purpose)、[2.2 構成要素と役割の分担](#ch47-security-components)

編集拡張が書き込んだ設定は、ほかの GPO の設定と同じく、AD の GPC と [SYSVOL](../GLOSSARY.md#term-sysvol) の GPT に分かれて保存されます。セキュリティ設定の多くは GPT の中の INF 形式のテンプレートに入ります。

<a id="ch47-security-payloads-60b7153" name="ch47-security-payloads-60b7153"></a>

#### 3.1.1 GPC と GPT

GPC はドメインの System\Policies 配下で、識別子、世代、拡張情報、GPT への参照、セキュリティ記述子などを持ちます。GPT は SYSVOL の Policies\{GPO 識別子}にあり、伝統的なセキュリティテンプレートは Machine\Microsoft\Windows NT\SecEdit\GptTmpl.inf に置かれます。[[1]](#ch47-ref-1)[[11]](#ch47-ref-11)

GPC と GPT は別々の経路で複製されます。GPC は [AD の複製](../GLOSSARY.md#term-ad-replication)で、GPT は SYSVOL の分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）で届くので、DC によってはしばらく片方だけが新しい状態になります（第42章の[図42-2](42-core-group-policy.md#figure-42-core-group-policy-01)および[2.7節](42-core-group-policy.md#ch42-gpo-replication)）。また、GPT にテンプレートがあっても、GPC の拡張情報（端末がどの CSE を呼ぶかの一覧）に Security の CSE がなければ CSE は呼ばれず、バージョン、リンク、Read と Apply Group Policy の権限がそろわなければ適用されません。

なお、旧 SYSVOL 複製方式のファイル複製サービス（[FRS](../GLOSSARY.md#term-frs)）をサポートする最後の Windows Server は 2016 で、Windows Server 2019 以降の DC を導入するドメインは、SYSVOL の複製に DFSR を使っている必要があります（[第13章 2.7節](13-sysvol-dfsr.md#ch13-frs-migration)）。

<a id="ch47-observe-security-payloads" name="ch47-observe-security-payloads"></a>

<a id="ch47-screen-verify-41-01-a-section" name="ch47-screen-verify-41-01-a-section"></a>

#### 3.1.2 Default Domain Policy と Default Domain Controllers Policy の GptTmpl.inf の表示

DC の SYSVOL にある GPT の `GptTmpl.inf` には、`[System Access]`・`[Kerberos Policy]`・`[Registry Values]`・`[Privilege Rights]` の各節が記録されます。既定の2つの GPO（`Default Domain Policy` と `Default Domain Controllers Policy`）の固定 GUID を指定して次のコマンドを実行すると、中身を比較できます。

確認するコマンドの例：

```powershell
foreach ($id in '{31B2F340-016D-11D2-945F-00C04FB984F9}','{6AC1786C-016F-11D2-945F-00C04FB984F9}') {
    Get-Content -LiteralPath "\\dc01.ad.example.com\SYSVOL\ad.example.com\Policies\$id\Machine\Microsoft\Windows NT\SecEdit\GptTmpl.inf"
}
```

<a id="ch47-screen-verify-41-01-a" name="ch47-screen-verify-41-01-a"></a>

![画面47-14a Default Domain Policy の GptTmpl.inf](../images/captures/VERIFY-47-01-a.png)

**画面47-14a**　Default Domain Policy の GptTmpl.inf

<a id="ch47-screen-verify-41-01-b" name="ch47-screen-verify-41-01-b"></a>

![画面47-14b Default Domain Controllers Policy の GptTmpl.inf](../images/captures/VERIFY-47-01-b.png)

**画面47-14b**　Default Domain Controllers Policy の GptTmpl.inf

DC で、Default Domain Policy の GPT にある `GptTmpl.inf` を `Get-Content` で表示すると、[画面47-14a](#ch47-screen-verify-41-01-a)のようになります。`[System Access]` には `MinimumPasswordAge = 1`、`MaximumPasswordAge = 42`、`MinimumPasswordLength = 7`、`PasswordComplexity = 1`、`PasswordHistorySize = 24`、`LockoutBadCount = 0` が、`[Kerberos Policy]` には `MaxTicketAge = 10`、`MaxRenewAge = 7`、`MaxServiceAge = 600`、`MaxClockSkew = 5`、`TicketValidateClient = 1` が並びます。単位は、パスワードの期間が日、`MaxTicketAge` が時間、`MaxRenewAge` が日、`MaxServiceAge` と `MaxClockSkew` が分で、`LockoutBadCount = 0` はロックアウトしないことを表します。この GPO はドメインのルートにリンクされるので、ここの値がドメインのアカウントポリシーになります（[2.4.1節](#ch47-account-policy-75e23ec)）。[[12]](#ch47-ref-12) Security Options は `[Registry Values]` にレジストリ値として書かれ、`NoLMHash=4,1` の `4` は値の型（REG_DWORD）、`1` が値です。

同じように Default Domain Controllers Policy の `GptTmpl.inf` を表示すると、[画面47-14b](#ch47-screen-verify-41-01-b)のようになります。`[Registry Values]` には `LDAPServerIntegrity=4,1`、[Netlogon](../GLOSSARY.md#term-netlogon) の `RequireSignOrSeal=4,1`、LanManServer の `RequireSecuritySignature=4,1` と `EnableSecuritySignature=4,1` があり、`[Privilege Rights]` には権利ごとに `*S-1-5-32-544` などの SID が並びます。この INF に `[Event Audit]` の節はありません。権利は SID で書かれ、ここにはドメイン固有ではない既知の SID だけが出るので、どのドメインでも同じ意味になります。一方、ドメイン固有の SID を書いた設定は、別のドメインへそのまま移せません（[3.2節](#ch47-security-migration)）。`LDAPServerIntegrity=4,1` の 1 は署名のレベルとしては None に当たりますが、Windows Server 2025 の新規展開では署名を強制するポリシーの既定が優先するので、署名は要求されます（[第18章 2.3.1節](18-ldap-security.md#ch18-protection-layers-5bdb7e3)）。この内容は Windows Server 2025 で新しく作ったドメインのもので、OS のバージョンや後からの変更で異なることがあります。

<a id="ch47-observe-default-domain-gpttmpl" name="ch47-observe-default-domain-gpttmpl"></a>

#### 3.1.3 Default Domain Policy の GptTmpl.inf ベースライン設定の表示

メンバーサーバーから Server Message Block（SMB）経由で SYSVOL 上の `Default Domain Policy` の `GptTmpl.inf` 先頭 20行を読み取ると、[3.1.2節](#ch47-screen-verify-41-01-a-section)のパスワード・Kerberos 設定に加えて `[System Access]` 内のログオン・匿名参照関連のベースライン項目が表示されます（SCT の比較手順は[3.3.1節](#ch47-role-baselines-1c296a1)、値の定義は[3.4節](#ch47-settings-limits)）。

```powershell
$p = '\\ad.example.com\SYSVOL\ad.example.com\Policies\{31B2F340-016D-11D2-945F-00C04FB984F9}\MACHINE\Microsoft\Windows NT\SecEdit\GptTmpl.inf'
Get-Content $p | Select-Object -First 20
```

<a id="ch47-screen-verify-41-20" name="ch47-screen-verify-41-20"></a>

![画面47-15 SYSVOL 内 Default Domain Policy の GptTmpl.inf 先頭定義](../images/captures/VERIFY-47-20.png)

**画面47-15**　SYSVOL 内 Default Domain Policy の GptTmpl.inf 先頭定義

[画面47-15](#ch47-screen-verify-41-20)では、先頭の `[Unicode]`（`Unicode=yes`）に続く `[System Access]` セクションに、パスワード期間・長さ・複雑性・履歴・ロックアウトしきい値（`LockoutBadCount = 0`）のほか、`RequireLogonToChangePassword = 0`、`ForceLogoffWhenHourExpire = 0`、`ClearTextPassword = 0`（可逆暗号化によるパスワード保存を無効化）、`LSAAnonymousNameLookup = 0`（匿名の SID／名前変換を不許可）が並び、その下に `[Kerberos Policy]` の 5項目と `[Registry Values]` の見出しが続いています。SCT ベースラインや独自 GPO との差分を比較する際は、このようにドメイン全体の基準となる既定値を先に把握しておきます。

<a id="ch47-security-payloads-19a08e6" name="ch47-security-payloads-19a08e6"></a>

#### 3.1.4 INF の宣言

INF は、`[System Access]`（パスワードとロックアウト）、`[Kerberos Policy]`、`[Event Audit]`（基本監査）、`[Privilege Rights]`（ユーザー権利）、`[Group Membership]`（Restricted Groups）、`[Registry Values]`（Security Options などのレジストリ値）といった節で設定を表現します。このほかに、ファイルやレジストリのセキュリティ、サービスなどの領域も扱えます。主体は `*` を付けた SID で書かれるため、SID で書かれた設定は、表示名が同じでも別ドメインへそのまま移せるとは限りません。また、`[Registry Values]` は値（データ）を設定し、レジストリキーのセキュリティはキーのセキュリティ記述子を設定します。同じレジストリでも別の設定です。

テンプレートはテキスト形式で開けますが、そのことは、手動編集やコピーで本番 GPO を安全に更新できることを意味しません。エディターで保存すると、GPC と GPT のバージョンと拡張情報も更新されます。テキストだけを書き換えるとバージョンが変わらないので、端末が変更のない GPO として扱うことがあり、拡張情報に Security の CSE がなければ CSE は呼ばれません（[第42章 2.6.1節](42-core-group-policy.md#ch42-cse-processing-a9b063c)、[3.2.2節](42-core-group-policy.md#ch42-gpt-versions-beb40b1)）。また、テンプレートは先頭に `[Unicode]`（`Unicode=yes`）を持つ Unicode の INF であり、設定ごとの形式もあります。そのため、更新にはエディターまたは対応する管理ツールを使います。

<a id="ch47-security-payloads-287307d" name="ch47-security-payloads-287307d"></a>

#### 3.1.5 設定の種類

Account Policies はパスワード、ロックアウト、Kerberos などを扱います。Local Policies は基本監査、ユーザー権利、Security Options（値は `[Registry Values]` に入ります）を扱います。Restricted Groups はメンバーシップを宣言します。System Services、Registry、File System は対象リソースの起動・セキュリティを扱います。[[1]](#ch47-ref-1)

一方、高度な監査ポリシーは audit.csv に保存され、専用の CSE（Auditcse.dll）が処理します。[[7]](#ch47-ref-7)[[16]](#ch47-ref-16) Windows Firewall と公開鍵ポリシーも別の拡張で処理されます。[2.3.6節](#ch47-security-processing-77ecfd0)の16時間ごとの再適用[[1]](#ch47-ref-1)は Security の拡張の動作であり、これらにも同じことが起きるとは言えません。エディターの共通カテゴリだけを見て、INF の形式や Security CSE の16時間ごとの再適用を、すべての設定に当てはめることはできません。

エディターの Security Settings に並ぶ設定が、どの形式で保存され、どの拡張で処理されるかを[図47-10](#figure-47-security-settings-06)に示します。

<a id="figure-47-security-settings-06" name="figure-47-security-settings-06"></a>

![図47-10 Security Settings の分野と処理する拡張](../images/47-security-settings-06.png)

**図47-10**　Security Settings の分野と処理する拡張

[図47-10](#figure-47-security-settings-06)のとおり、Security Settings 配下の設定は分野によって保存形式と処理する拡張が異なります。アカウントポリシーやローカルポリシーなどの主要分野は GptTmpl.inf の節に記録され、Security CSE が共通の経路で処理します。一方、高度な監査は `audit.csv` に保存されて Audit CSE が処理し、Windows Firewall と公開キーポリシーはそれぞれ独自のデータ形式と拡張を持ちます。16時間ごとの再適用は Security CSE の動作であるため、別の拡張で処理される設定には当てはまりません。

<a id="ch47-security-migration" name="ch47-security-migration"></a>

### 3.2 移行とバックアップ

前提：[2.2.3 SCE と CSE](#ch47-security-components-39d7a5c)、[2.5 ユーザー権利とログオン制御](#ch47-user-rights)、[2.9 永続性と「未構成」](#ch47-settings-persistence)

GPMC Backup は GPO に保存された設定を保護します。Restore は同じドメイン・識別子へ戻します。Import は既存宛先の設定を置き換え、宛先 DACL とリンクを保持します。Copy は新しい未リンク GPO を作り、DACL の保持・移行を選びます。これらの違いはセキュリティフィルターの結果に直接関係します（[第43章 2.6節](43-gpmc.md#ch43-restore-import-copy)）。[[5]](#ch47-ref-5) Default Domain Policy などの既定の GPO に加えた変更を残したいときは、`dcgpofix` ではなく、この GPMC のバックアップから戻します。

ユーザー権利、Restricted Groups、サービス、ファイル・レジストリのセキュリティにはドメイン固有 SID が含まれ得ます。Migration Table（[第43章 2.7節](43-gpmc.md#ch43-migration-table)）で対応できる参照は変換しますが、スクリプト本文や任意の設定文字列を完全に置換する機能ではありません。宛先主体の存在、型、メンバー、実効権限を確認します。

`dcgpofix` は、Default Domain Policy と Default Domain Controllers Policy の 2 つを既定の状態に作り直します。復元するのはこの 2 つの GPO のポリシー設定だけで、管理者が作ったほかの GPO は復元しません。既定の GPO の障害復旧が目的のコマンドです。[[34]](#ch47-ref-34) GPO バックアップだけでは端末の現在の ACL やサービス状態を保護できません。`secedit /export` などの出力は、比較と回復計画の材料になりますが、GPO Backup のように設定ごと元へ戻せるものではありません。高度な監査、Windows Firewall、証明書、OSConfig の設定は、それぞれ別の手段で書き出して記録します。

secedit には export、analyze、configure など別のモードがあります。export と analyze は設定を適用しませんが、出力ファイルや分析用のデータベース、ログを作ります。analyze の結果はデータベースの別の領域に保存され、configure はデータベースの設定でシステムを構成します。[[19]](#ch47-ref-19) 読み取りのつもりで configure を実行すると、端末の設定が変わるので、読み取りの診断には使いません。[[10]](#ch47-ref-10)

実機で確かめる：[4.2 secedit.sdb の配置と secedit /analyze による非破壊分析を確認する](#ch47-observe-secedit-analyze)

<a id="ch47-role-baselines" name="ch47-role-baselines"></a>

### 3.3 Windows Server 2025 のベースライン

前提：[2.1 セキュリティ設定拡張の役割と範囲](#ch47-security-settings-purpose)、[2.4 アカウントポリシーが適用される範囲](#ch47-account-policy)、[2.9 永続性と「未構成」](#ch47-settings-persistence)

個々の設定を1つずつ決める代わりに、Microsoft が推奨する設定の一式（ベースライン）を基準にする方法があります。Windows Server 2025 では、GPO で配る SCT のベースラインと、OSConfig による役割別のベースラインの2つが使えます。DC 用セキュリティベースラインの具体的な設定内容、Kerberos のイベント `4769` をはじめとする監査の注意点、および段階的なハーデニングの進め方は、[Active Directory のハーデニング](63-ad-hardening.md#ch63-details)（第63章）で扱います。

<a id="ch47-role-baselines-1c296a1" name="ch47-role-baselines-1c296a1"></a>

#### 3.3.1 SCT

SCT は、Microsoft 推奨のベースラインを取得・比較・試験・編集・保管するツール群です。Windows Server 2025、2022、2019、2016 など対象のバージョンごとのベースラインがあります。Policy Analyzer は GPO 集合の重複・不整合・差分を比較し、LGPO はローカルポリシーの取り込み・出力や Registry.pol、高度な監査などを扱います。[[3]](#ch47-ref-3)

ベースラインは1つの旧 INF をそのまま配布するモデルではありません。複数 GPO と設定分野の集合、比較資料、導入情報などを確認します。ダウンロードしたバージョン、公開日、対象 OS、役割、独自変更を記録します。ベースラインはバージョンごとに内容が変わるので、「SCT 最新」というラベルだけでは同じ構成を作り直せず、差分の原因も追えなくなります。

<a id="ch47-role-baselines-e7e1526" name="ch47-role-baselines-e7e1526"></a>

#### 3.3.2 DC とメンバーサーバー

DC は認証・ディレクトリ・複製を処理し、メンバーサーバーはアプリケーションやファイル共有などの機能を提供します。必要なログオン主体、監査、サービス、ネットワーク、アカウントの意味が異なります。Windows Server 2025 の DC 用ベースラインとメンバーサーバー用ベースラインは分け、DC の OU へメンバーサーバー向けの設定をそのままリンクしないでください。

役割別 GPO を分けることは、同じ設定の競合を管理しやすくします。共通設定と役割差分を設計し、ベースラインの組合せと独自 GPO を Policy Analyzer などで比較します。ツールの比較は対象端末の通信や機能の実測を代替しません。

<a id="ch47-role-baselines-fc66e8c" name="ch47-role-baselines-fc66e8c"></a>

#### 3.3.3 OSConfig による管理

Windows Server 2025 では OSConfig による役割別ベースラインとドリフト制御もあり、DomainController、MemberServer、WorkgroupMember のシナリオが用意されています。OSConfig は 2025 より前の Windows Server を対象としません。[[9]](#ch47-ref-9)

SCT の GPO ベースラインと OSConfig のシナリオは同じ OS（たとえば Windows Server 2025）を対象としていても、同一の設定集合・更新履歴・管理方式であるとは限りません。OSConfig は導入したモジュール内のバージョンとシナリオを使います。GPO の AD/SYSVOL 世代とは別のバージョン管理を持ちます。

<a id="ch47-role-baselines-fedf760" name="ch47-role-baselines-fedf760"></a>

#### 3.3.4 複数管理ソースの競合

OSConfig のドリフト制御と GPO が同じ設定に違う値を設定すると、互いに戻し合う状態になる可能性があります。GPO のローカル・サイト・ドメイン・OU（LSDOU）順は GPO 間の処理規則であり、OSConfig との一般的な勝者を決める規則ではないため、同じ設定を異なる方法で管理すると競合が生じます。[[9]](#ch47-ref-9)

モバイルデバイス管理（MDM）、セキュリティ製品、スクリプト、手動操作にも同じ原則が当てはまります。設定ごとの管理ソースを1つに整理するか、値と責任を明示的に一致させます。単に GPO を Enforced にしても、別の管理ソースの書き込みは止められません。Enforced はグループポリシーのなかで GPO どうしの優先順位を決めるだけで、OSConfig や MDM、スクリプトは処理の外で値を書くからです。

<a id="ch47-role-baselines-fc167af" name="ch47-role-baselines-fc167af"></a>

#### 3.3.5 ベースラインの解除

OSConfig も、管理解除後にすべての値が導入前へ復帰する保証はなく[[9]](#ch47-ref-9)、GPO のセキュリティ設定の永続性と同様に項目ごとの回復計画が必要です。ただし OSConfig の解除と SCE の履歴・未構成処理は異なる実装であり、同じ操作としては扱いません。

GPO、OSConfig、そのほかの管理ソースと、実効状態の確かめ方を[図47-11](#figure-47-security-settings-02)に示します。

<a id="figure-47-security-settings-02" name="figure-47-security-settings-02"></a>

![図47-11 GPO と OSConfig が同じ設定を管理する場合](../images/47-security-settings-02.png)

**図47-11**　GPO と OSConfig が同じ設定を管理する場合

[図47-11](#figure-47-security-settings-02)のように、GPO と OSConfig、そのほかの管理ソースが同じ設定へ値を書き込む構成では、GPO と OSConfig が互いに設定を戻し合うことがあります。GPO のリンク順序や Enforced が解決するのは GPO どうしの優先順位だけであり、別の管理ソースとの競合は制御できません。そのため、実効の監査設定は Audit CSE のログと `auditpol` で確かめ、解除後に ACL などが残らないかも項目ごとに試験して確認します。

<a id="ch47-role-baselines-66e9945" name="ch47-role-baselines-66e9945"></a>

#### 3.3.6 旧セキュリティテンプレートの歴史的背景

Windows Server 2003 に付属した Compatws.inf・Hisecdc.inf などのセキュリティテンプレートや、ドライブのルートの ACL を戻す Rootsec.inf は、現在の全サーバーへ配る一般的なベースラインではありません[[11]](#ch47-ref-11)。Windows Server 2025 のメンバーサーバーの `%windir%\inf` には、`defltbase.inf`、`defltsv.inf`、`defltdc.inf`、`dcfirst.inf`、`dcup5.inf` があります（`defltwk.inf` はありません）。旧テンプレートの値を現在の安全な値の基準にせず、基準は Windows Server 2025 用の SCT ベースラインと各機能の仕様にします（[3.3節](#ch47-role-baselines)）。

旧テンプレートが扱っていた課題は、互換性と安全性の両立、認証の最低要件、ローカルとドメインの区別、設定の永続性でした。現在は、これらを現行のベースライン、役割別の試験、監査、特権管理で扱います。DC のアカウントやセキュリティ設定についても、SAM や LSA の管理 API で変更する代わりに、どの GPO が値を定義しているかと DC の実効値を別々に確かめます（解除時の永続性は[2.9節](#ch47-settings-persistence)）。

<a id="ch47-security-diagnosis-d0b4577" name="ch47-security-diagnosis-d0b4577"></a>

#### 3.3.7 役割別の展開の検証

ベースラインを展開する際は、DC 用、メンバーサーバー用、クライアント用の OU と GPO を分け、本番へ取り込む前に Policy Analyzer で SCT ベースラインと既存 GPO 集合の重複・差分を比較します[[3]](#ch47-ref-3)。OSConfig を併用する Windows Server 2025 端末では、導入モジュールとシナリオのバージョン、同じ設定を管理する GPO、独自変更を記録し、短時間の確認だけで済ませずドリフト制御と GPO 定期更新の複数周期を通して競合がないことを確かめます（Windows Server 2022 以前の端末には、2025 用 OSConfig の検証結果をそのまま当てはめないでください）[[9]](#ch47-ref-9)。

役割別の試験端末では、イベント、ユーザー権利・サービスの再起動、高度な監査の実効値、およびリンク解除・復元後に残る設定まで合わせて確認します（確認手順は[4.7節](#ch47-security-diagnosis)）。

<a id="ch47-settings-limits" name="ch47-settings-limits"></a>

### 3.4 設定値・既定値・上限の一覧

前提：[2.2 構成要素と役割の分担](#ch47-security-components)、[2.4 アカウントポリシーが適用される範囲](#ch47-account-policy)、[2.8 基本監査と高度な監査](#ch47-audit-policy)、[3.1 保存構造と設定の種類](#ch47-security-payloads)

セキュリティ設定拡張の保存ファイル、ローカルデータベース、CSE の再適用周期、アカウントポリシーと監査の主な設定値は次のとおりです[[1]](#ch47-ref-1)[[6]](#ch47-ref-6)[[7]](#ch47-ref-7)[[10]](#ch47-ref-10)[[12]](#ch47-ref-12)[[13]](#ch47-ref-13)[[25]](#ch47-ref-25)[[27]](#ch47-ref-27)[[28]](#ch47-ref-28)[[29]](#ch47-ref-29)[[30]](#ch47-ref-30)。

| 項目・設定 | 値・設定先と適用条件 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| セキュリティテンプレート（`GptTmpl.inf`） | GPT 配下 `Machine\Microsoft\Windows NT\SecEdit\GptTmpl.inf`（Unicode INF。`[System Access]`、`[Kerberos Policy]`、`[Privilege Rights]`、`[Group Membership]`、`[Registry Values]` など）[[1]](#ch47-ref-1)[[11]](#ch47-ref-11) | [3.1.1 GPC と GPT](#ch47-security-payloads-60b7153)、[3.1.4 INF の宣言](#ch47-security-payloads-19a08e6) | [3.1.2節](#ch47-observe-security-payloads)、[2.3.3節](#ch47-observe-gpttmpl-privilege-rights)、[3.1.3節](#ch47-observe-default-domain-gpttmpl) |
| ローカルセキュリティ DB と処理ログ | システム DB は `%windir%\security\database\secedit.sdb`、ログは `%windir%\security\logs\winlogon.log`、Application ログの `SceCli` イベント `1704`（適用成功）[[1]](#ch47-ref-1)[[10]](#ch47-ref-10) | [2.2.4 データベースとテンプレート](#ch47-security-components-fcb295c) | [4.2 secedit.sdb の配置と secedit /analyze による非破壊分析を確認する](#ch47-observe-secedit-analyze)、[2.3.5節](#ch47-observe-cse-5016-winlogon)、[2.3.7節](#ch47-observe-scecli-application-events) |
| Security CSE の登録と 16時間再適用 | `Winlogon\GPExtensions\{827D319E-6EAC-11D2-A4EA-00C04F79F83A}`（`scecli.dll`、`NoUserPolicy = 1`）。`MaxNoGPOListChangesInterval = 960`（960分＝16時間ごとに未変更でも再適用）。ポリシー制御は `Policies\Microsoft\Windows\Group Policy\{827D319E-...}` の `NoBackgroundPolicy`・`NoGPOListChanges`[[1]](#ch47-ref-1)[[28]](#ch47-ref-28) | [2.3.6 更新と反映の契機](#ch47-security-processing-77ecfd0) | [2.2.2 GPC の拡張情報と Security・Audit CSE の登録および再適用間隔の表示](#ch47-observe-sec-audit-cse) |
| Default Domain Policy の既定アカウント・Kerberos 値 | パスワード期間 `1`〜`42` 日、最小長 `7` 文字、履歴 `24` 世代、複雑性 `1`、ロックアウトしきい値 `0`（無効）。Kerberos チケット付与チケット（[TGT](../GLOSSARY.md#term-tgt)）最長 `10` 時間、更新 `7` 日、サービスチケット `600` 分、許容時刻差 `5` 分（DC はドメインルートの GPO のみ参照）[[12]](#ch47-ref-12)[[13]](#ch47-ref-13) | [2.4.1 ドメインアカウント](#ch47-account-policy-75e23ec)、[2.4.5 Kerberos](#ch47-account-policy-43c19a0) | [3.1.2節](#ch47-screen-verify-41-01-a-section)、[4.3 ローカルとドメインのパスワード ポリシーを確認する](#ch47-observe-account-policy)、[2.4.2節](#ch47-observe-domain-root-gplink-order) |
| Restricted Groups の INF 記法と保護規則 | `<グループSID>__Members`（指定一覧で置換。ただし `Administrators` の組込み `Administrator` は除去されない）、`<グループSID>__Memberof`（包含のみ確保）。ドメイングループの管理は非サポート[[6]](#ch47-ref-6) | [2.6 Restricted Groups](#ch47-restricted-groups) | [4.5 Restricted Groups の適用前後のメンバーを確認する](#ch47-observe-restricted-groups)、[2.6.5節](#ch47-observe-local-group-members)、[2.6.2節](#ch47-observe-builtin-admin-in-administrators) |
| 高度な監査ポリシー（`audit.csv`）と Audit CSE | GPT 配下 `Machine\Microsoft\Windows NT\Audit\audit.csv`、CSE の GUID `{F3CCC681-B74C-4060-9F26-CD84525DCA2A}`（`auditcse.dll`）。イベント `5016` の戻り値 `-2147483638`（`E_PENDING`）は非同期開始の正常値[[7]](#ch47-ref-7)[[16]](#ch47-ref-16) | [2.8.3 Audit CSE の固有の処理](#ch47-audit-policy-2f45be9) | [4.6 端末で有効な監査サブカテゴリを確認する](#ch47-audit-policy-cfc3a86)、[2.2.2節](#ch47-observe-sec-audit-cse) |
| サブカテゴリ監査の優先（`SCENoApplyLegacyAuditPolicy`） | `HKLM\SYSTEM\CurrentControlSet\Control\Lsa` の `SCENoApplyLegacyAuditPolicy`（`REG_DWORD`）。OS の実効既定は有効（基本監査を抑止）、既定 GPO 上は未定義（高度な監査を使う環境では明示的に `1` を設定して上書きを防止）[[1]](#ch47-ref-1)[[25]](#ch47-ref-25)[[29]](#ch47-ref-29)[[30]](#ch47-ref-30) | [2.8.1 2つの粒度](#ch47-audit-policy-0d26460) | [2.8.2 SCENoApplyLegacyAuditPolicy レジストリ値と高度な監査サブカテゴリの表示](#ch47-observe-sce-no-legacy-audit) |
| プロセスコマンドライン記録 | `Audit Process Creation`（イベント `4688`）＋`Include command line in process creation events`（既定は未構成）[[27]](#ch47-ref-27) | [2.8.4 監査が記録する範囲](#ch47-audit-policy-6e22486) | — |
| ユーザー権利の INF 記法と拒否優先 | `GptTmpl.inf` の `[Privilege Rights]` に `<権利定数> = *<SID>,...` で記録（勝つ GPO の一覧で丸ごと置換）。5つの `SeDeny*` ログオン権利は対応する許可権利より優先[[1]](#ch47-ref-1)[[20]](#ch47-ref-20)[[22]](#ch47-ref-22)[[31]](#ch47-ref-31) | [2.3.2 取得と統合](#ch47-security-processing-25443e2)、[2.5 ユーザー権利とログオン制御](#ch47-user-rights) | [4.4節](#ch47-observe-user-rights)、[2.3.3節](#ch47-observe-gpttmpl-privilege-rights)、[2.5.1節](#ch47-observe-deny-vs-allow-logon-rights) |
| イベントログの既定最大サイズと保持方式 | `Security`・`Application`・`System` とも既定 `20971520` バイト（20 MB）、`Circular`（上限到達時に古い記録から上書き）。ADMX Event Log Service 有効時はポリシー値が優先[[24]](#ch47-ref-24) | [2.7.6 イベントログ](#ch47-resource-security-7b2294f) | [2.7.7 Security・Application・System 各イベントログの最大サイズと LogMode の表示](#ch47-observe-eventlog-maxsize-logmode) |
| Global Object Access Auditing | `auditpol /resourceSACL`（既定はグローバル SACL なし。個別 SACL と論理和で評価）[[18]](#ch47-ref-18) | [2.8.4 監査が記録する範囲](#ch47-audit-policy-6e22486) | [2.8.5 auditpol /resourceSACL による Global Object Access Auditing と File System 監査の表示](#ch47-observe-global-object-access-auditing) |
| OSConfig セキュリティベースライン | Windows Server 2025 以降のみ対応（`DomainController`・`MemberServer`・`WorkgroupMember` シナリオ。GPO と同一項目を管理するとドリフト制御と競合）[[9]](#ch47-ref-9) | [3.3.3 OSConfig による管理](#ch47-role-baselines-fc66e8c)、[3.3.4 複数管理ソースの競合](#ch47-role-baselines-fedf760) | — |

<a id="ch47-hands-on" name="ch47-hands-on"></a>

## 4. 実機で確かめる：セキュリティ設定と監査の動作

<a id="ch47-ho-tools" name="ch47-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、`secedit`、`net accounts`、`auditpol`、PowerShell の ActiveDirectory・GroupPolicy・LocalAccounts モジュール（`Get-ADDefaultDomainPasswordPolicy`、`Get-LocalGroupMember` など）です。試験用 GPO の作成・リンクには Domain Admins 相当の権限、クライアント端末での `secedit` や `auditpol` の実行にはローカル Administrators 権限が必要です。複数の機能にまたがる症状は、[第70章 3.7節](70-troubleshooting-diagnostics.md#ch70-group-policy-triage)から切り分けられます。

一時ファイル、試験用オブジェクト、状態を変える操作の影響・戻し方を次の表にまとめます。

| 一時ファイル・作業フォルダー | 種類 | 作成・使用する節 | 片付ける節 |
|---|---|---|---|
| `$env:TEMP\rights.inf`・`$env:TEMP\rights-local.inf` | `secedit /export` の一時出力ファイル | [4.4.1節](#ch47-screen-verify-41-03-a-section) | [4.4.1節](#ch47-screen-verify-41-03-a-section)（`finally` ブロックで削除） |
| `$env:TEMP\audit-before.csv` | `auditpol /backup` の退避ファイル | [4.6節](#ch47-audit-policy-cfc3a86) | [4.6節](#ch47-audit-policy-cfc3a86)（復元確認後に削除） |
| `C:\Temp\SecAnalyze`（`current.inf`・`test.sdb`・`analyze.log`） | `secedit /analyze` 用の一時フォルダー | [4.2節](#ch47-observe-secedit-analyze)（`try` ブロック内で作成・分析） | [4.2節](#ch47-observe-secedit-analyze)（`finally` ブロックで `Remove-Item -Recurse -Force` により削除） |

| 試験用オブジェクト | 種類 | 作成・使用する節 | 片付ける節 |
|---|---|---|---|
| `SecSettings-PasswordLength`（リンク先 `OU=Tests,DC=ad,DC=example,DC=com`。クライアント端末を置いた試験用 OU） | 試験用 GPO | [4.3.1節](#ch47-screen-verify-41-02-a-section)（ローカルパスワード最小長 14 の確認） | [4.3.1節](#ch47-screen-verify-41-02-a-section)の末尾でリンク解除・`Remove-GPO` で削除 |
| `Remote Desktop Vendors`・`Remote Desktop Operators`・Restricted Groups 確認用 GPO | グループ・試験用 GPO | [4.5.1節](#ch47-screen-verify-41-04-a-section)（`Members` による置換確認） | 確認後にリンク解除・`Remove-GPO` で削除し、端末メンバーを復元 |
| `SecSettings-AuditLogon`（`Audit Logon: Failure`） | 試験用 GPO | [4.6節](#ch47-audit-policy-cfc3a86)（高度な監査の適用・解除・復元確認） | [4.6節](#ch47-audit-policy-cfc3a86)でリンク解除・`Remove-GPO` で削除し、`auditpol /restore` で復元 |

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| セキュリティポリシーの適用（[4.3節](#ch47-observe-account-policy)、[4.5節](#ch47-observe-restricted-groups)、[4.6節](#ch47-audit-policy-cfc3a86)） | アカウントや監査、ログオン権利、ローカルグループなどの有効値が変わります。GPO を外すだけで各端末の値が戻るとは限りません。| 設定元と変更前の値を記録し（監査は `auditpol /backup`）、元の値を明示して再適用（または `auditpol /restore`・`Add-LocalGroupMember`）します。GPO の結果に加え、対象機能の有効値も確かめます。|
| `secedit /export`・`secedit /analyze` の実行（[4.2節](#ch47-observe-secedit-analyze)、[4.4節](#ch47-observe-user-rights)） | 一時ファイル・一時データベースを作成しますが、`/configure` ではないためシステム構成は変更しません。| 確認後に一時フォルダー・出力 INF ファイルを削除します。|

<a id="ch47-observe-secedit-analyze" name="ch47-observe-secedit-analyze"></a>

### 4.2 secedit.sdb の配置と secedit /analyze による非破壊分析を確認する

クライアント端末（管理者として昇格した PowerShell）で、[2.2.4節](#ch47-security-components-fcb295c)のシステムデータベース（`C:\Windows\security\database\secedit.sdb`）の存在と更新日時を確認し、作業用の一時フォルダーへ書き出したテンプレートと一時データベース（`test.sdb`）を使って `secedit /analyze` による非破壊分析を実行します（[2.2.3節](#ch47-security-components-39d7a5c)、モードの違いは[3.2節](#ch47-security-migration)）。実行にはローカル Administrators 権限が必要です。`/configure` ではなく `/analyze` と、別ファイルの `/db` を指定するので、システムのデータベースは変わりません。確認後は `finally` ブロックで一時フォルダーを削除します。

```powershell
Get-Item 'C:\Windows\security\database\secedit.sdb' |
    Select-Object FullName,Length,LastWriteTime |
    Format-List
$work = 'C:\Temp\SecAnalyze'
try {
    New-Item -ItemType Directory -Force $work | Out-Null
    secedit /export /cfg "$work\current.inf" /quiet
    secedit /analyze /db "$work\test.sdb" /cfg "$work\current.inf" /log "$work\analyze.log" /quiet
    Get-Content "$work\analyze.log" | Select-Object -First 12
} finally {
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
    "Cleaned ${work}: $(-not (Test-Path $work))"
}
```

<a id="ch47-screen-verify-41-07" name="ch47-screen-verify-41-07"></a>

![画面47-16 secedit.sdb の確認と一時 DB を使った secedit /analyze の実行・片付け](../images/captures/VERIFY-47-07.png)

**画面47-16**　secedit.sdb の確認と一時 DB を使った secedit /analyze の実行・片付け

[画面47-16](#ch47-screen-verify-41-07)の最初の出力では、システムの `C:\Windows\security\database\secedit.sdb`（サイズ `1048576` バイト）の `LastWriteTime` が記録されています。続く出力では、エクスポートした `current.inf` を基準に別データベース `test.sdb` で `secedit /analyze` を実行したログ（`Process Privilege Rights area` などの各セキュリティ領域の比較進行状況）が出力され、末尾で一時フォルダーの削除完了（`True`）が確認できます。システムの状態を損なわずにテンプレートとの差分だけを調べる際は、このようにシステムの `secedit.sdb` とは別の `/db` パスと `/analyze` を使います。

<a id="ch47-observe-account-policy" name="ch47-observe-account-policy"></a>

### 4.3 ローカルとドメインのパスワード ポリシーを確認する

> [!WARNING]
> この手順は試験用 OU にパスワード最小長 GPO をリンクして対象端末のローカルアカウントポリシーを変更します。Domain Admins などの GPO 作成・リンク権限とクライアント側のローカル管理者権限を使い、試験用 OU で実行したうえで、確認後に GPO のリンクを外して削除し `gpupdate /target:computer /force` で元に戻してください。

[アカウント ポリシーの適用範囲](#ch47-account-policy)を、メンバー端末のローカル値と DC が保持するドメインの既定値で比べます。

<a id="ch47-screen-verify-41-02-a-section" name="ch47-screen-verify-41-02-a-section"></a>

#### 4.3.1 適用前の net accounts（ローカルとドメイン）

メンバー端末で次を実行し、[ドメイン アカウントの既定値](#ch47-account-policy-75e23ec)と端末のローカル値の違いを比べます。`/domain` の有無で、どちらのアカウントポリシーが表示されるかが変わります。

```text
net accounts
net accounts /domain
```

適用後の値は、次の手順で試験用 GPO を作ってリンクしてから、同じ2つのコマンドで確かめます。試験用 OU（例では `OU=Tests`）には、クライアント端末のコンピューター アカウントを置いておきます。

1. ドメイン コントローラーで、試験用 GPO を作成して試験用 OU にリンクします。

   ```powershell
   # ドメイン コントローラー：試験用 GPO を作成し、クライアント端末のある試験用 OU にリンクする
   New-GPO -Name 'SecSettings-PasswordLength' -Domain 'ad.example.com' |
       New-GPLink -Target 'OU=Tests,DC=ad,DC=example,DC=com' -Domain 'ad.example.com' | Out-Null
   ```

2. GPMC で `SecSettings-PasswordLength` を右クリックし、`Edit` を選んで Group Policy Management Editor を開きます。
3. Computer Configuration > Policies > Windows Settings > Security Settings > Account Policies > Password Policy を開きます。
4. `Minimum password length` を開き、`Define this policy setting` をオンにして `14` を入力し、`OK` を選びます。
5. クライアント端末の管理者の PowerShell で `gpupdate /target:computer /force` を実行し、`net accounts` と `net accounts /domain` をもう一度実行します。

<a id="ch47-screen-verify-41-02-a" name="ch47-screen-verify-41-02-a"></a>

![画面47-17a 適用前の net accounts（ローカルとドメイン）](../images/captures/VERIFY-47-02-a.png)

**画面47-17a**　適用前の net accounts（ローカルとドメイン）

<a id="ch47-screen-verify-41-02-b" name="ch47-screen-verify-41-02-b"></a>

![画面47-17b OU の GPO を適用した後の net accounts](../images/captures/VERIFY-47-02-b.png)

**画面47-17b**　OU の GPO を適用した後の net accounts

DC では、ドメインの既定の最小パスワード長を次のように確認できます。

```powershell
Get-ADDefaultDomainPasswordPolicy | Select-Object MinPasswordLength
```

<a id="ch47-screen-verify-41-02-c" name="ch47-screen-verify-41-02-c"></a>

![画面47-17c ドメインの既定のパスワード ポリシー](../images/captures/VERIFY-47-02-c.png)

**画面47-17c**　ドメインの既定のパスワード ポリシー

OU に、パスワードの最小長を 14 にする GPO をリンクし、その OU にあるクライアントの管理者の PowerShell で `net accounts`（端末のローカルアカウントのポリシー）と `net accounts /domain`（ドメインのポリシー）を比べると、[画面47-17a](#ch47-screen-verify-41-02-a)から[画面47-17c](#ch47-screen-verify-41-02-c)のようになります。[画面47-17a](#ch47-screen-verify-41-02-a)は、GPO を適用する前の2つの出力で、Minimum password length はどちらも 7 です。Computer role の行は、ローカルでは WORKSTATION、`/domain` では BACKUP と表示されます。`/domain` の出力の1行目に「The request will be processed at a domain controller for domain …」と出るので、後者は DC が答えた値です。ローカルの 7 は、ドメインのルートの Default Domain Policy の値（[画面47-14a](#ch47-screen-verify-41-01-a)）が端末にも適用された結果と確認できます。

[画面47-17b](#ch47-screen-verify-41-02-b)は、`gpupdate /target:computer /force` の後の同じ2つの出力で、ローカルの Minimum password length だけが 14 になり、`/domain` は 7 のままです。[画面47-17c](#ch47-screen-verify-41-02-c)は、DC で `Get-ADDefaultDomainPasswordPolicy | Select-Object MinPasswordLength` を実行した結果で、ここも 7 のままです。

| GPO の状態（メンバー OU へ最小長 14文字を設定） | メンバー端末のローカル値（`net accounts`） | ドメインの既定値（`net accounts /domain`・DC） |
|---|---|---|
| 適用前（OFF：Default Domain Policy のみ） | 7文字 | 7文字 |
| 適用後（ON：メンバー OU に最小長 14文字 GPO をリンク） | **14文字に変化**（端末ローカルアカウントへ反映） | **7文字のまま**（ドメインアカウントは不変） |
| 元に戻す（GPO リンク解除後に `gpupdate /target:computer /force`） | Default Domain Policy の 7文字へ復帰 | 7文字のまま |

確認後は、ドメイン コントローラーで試験用 GPO のリンクを外して削除し、クライアント端末で `gpupdate /target:computer /force` を実行してください。

```powershell
# ドメイン コントローラー：試験用 GPO のリンクを外して削除する
Remove-GPLink -Name 'SecSettings-PasswordLength' -Target 'OU=Tests,DC=ad,DC=example,DC=com' -Domain 'ad.example.com' | Out-Null
Remove-GPO -Name 'SecSettings-PasswordLength' -Domain 'ad.example.com'
```

<a id="ch47-observe-user-rights" name="ch47-observe-user-rights"></a>

### 4.4 書き出したユーザー権利の範囲を確認する

`secedit /export` で[ユーザー権利の割り当て](#ch47-user-rights)を書き出すと、`/mergedpolicy` を付けた場合はドメインとローカルのポリシーで明示定義された設定だけが出力され、付けない場合はシステムのデータベース（`secedit.sdb`）から既定の権利を含む構成が出力されます。両者を書き出すと、出力範囲の違いを確かめられます。

<a id="ch47-screen-verify-41-03-a-section" name="ch47-screen-verify-41-03-a-section"></a>

#### 4.4.1 secedit /export /mergedpolicy を確認する

クライアント端末の管理者権限の PowerShell で `secedit /export` に `/areas user_rights` を付けてユーザー権利だけを INF に書き出し、`/mergedpolicy` の有無による違いを比べます。一時ファイルは確認後に `finally` ブロックで削除します。

```powershell
$mergedInf = Join-Path $env:TEMP 'rights.inf'
$localInf  = Join-Path $env:TEMP 'rights-local.inf'
try {
    secedit /export /mergedpolicy /cfg "$mergedInf" /areas user_rights
    Get-Content -LiteralPath $mergedInf
    Select-String -Path $mergedInf -Pattern 'LogonRight'

    secedit /export /cfg "$localInf" /areas user_rights
    Select-String -Path $localInf -Pattern 'LogonRight'
    ([Security.Principal.SecurityIdentifier]'S-1-5-32-544').Translate([Security.Principal.NTAccount]).Value
} finally {
    Remove-Item -LiteralPath $mergedInf, $localInf -Force -ErrorAction SilentlyContinue
}
```

<a id="ch47-screen-verify-41-03-a" name="ch47-screen-verify-41-03-a"></a>

![画面47-18a secedit /export /mergedpolicy の出力](../images/captures/VERIFY-47-03-a.png)

**画面47-18a**　secedit /export /mergedpolicy の出力

<a id="ch47-screen-verify-41-03-b" name="ch47-screen-verify-41-03-b"></a>

![画面47-18b secedit /export で書き出したユーザー権利](../images/captures/VERIFY-47-03-b.png)

**画面47-18b**　secedit /export で書き出したユーザー権利

管理者権限の PowerShell で `secedit /export` に `/areas user_rights` を付けると、ユーザー権利だけを INF に書き出せます。[[10]](#ch47-ref-10) `/mergedpolicy` の有無で比べると、[画面47-18a](#ch47-screen-verify-41-03-a)と[画面47-18b](#ch47-screen-verify-41-03-b)のようになります。[画面47-18a](#ch47-screen-verify-41-03-a)は `secedit /export /mergedpolicy /cfg .\rights.inf /areas user_rights` の結果で、完了のメッセージは出ますが、書き出された `rights.inf` は `[Unicode]`、`[Version]`、`[Profile Description]` だけで `[Privilege Rights]` がなく、`Select-String -Pattern 'LogonRight'` は何も返しません。`/mergedpolicy` は、ドメインとローカルのポリシーとして定義された設定をまとめて書き出すオプションであり[[10]](#ch47-ref-10)、端末で現在有効な権利の一覧そのものを書き出すものではありません。

[画面47-18b](#ch47-screen-verify-41-03-b)は、`/mergedpolicy` を付けない `secedit /export /cfg .\rights-local.inf /areas user_rights` の結果です。`/db` を省いているので、システムのデータベースから書き出されます[[10]](#ch47-ref-10)。`/areas user_rights` の出力には、権利ごとに次の行が並びます。

| 権利 | 値 |
| --- | --- |
| `SeNetworkLogonRight` | `*S-1-1-0`・`*S-1-5-32-544`・`*S-1-5-32-545`・`*S-1-5-32-551` |
| `SeServiceLogonRight` | `*S-1-5-80-0`・`*S-1-5-99-0` |
| `SeInteractiveLogonRight` | `Guest`・`*S-1-5-32-544`・`*S-1-5-32-545`・`*S-1-5-32-551` |
| `SeDenyNetworkLogonRight` | `Guest` |
| `SeDenyInteractiveLogonRight` | `Guest` |
| `SeRemoteInteractiveLogonRight` | `*S-1-5-32-544`・`*S-1-5-32-555` |

`*` で始まる項目は SID で、`Guest` のように名前で書かれた項目もあります。`([Security.Principal.SecurityIdentifier]'S-1-5-32-544').Translate([Security.Principal.NTAccount])` は `BUILTIN\Administrators` を返します。`S-1-1-0` は Everyone、`S-1-5-32-544` は `BUILTIN\Administrators`、`S-1-5-32-545` は Users、`S-1-5-32-551` は Backup Operators、`S-1-5-32-555` は Remote Desktop Users、`S-1-5-80-0` はすべてのサービスを表します。ネットワーク、サービス、対話、リモート対話のログオンは別々の権利で、許可と拒否（`SeDeny…`）も別の一覧になっています。この例の Windows 11 では、拒否の 2つに `Guest` が入っています。行に出る SID はすべて既知の SID で、ドメイン固有の SID は出ていません。`SeDenyNetworkLogonRight` を付与したアカウントは `IPC$` 接続が `System error 1385` とイベント `4625`（`Status: 0xc000015b`）で拒否され、権利やグループの変更は新しいログオン境界から反映されます（[第64章](64-tier-model.md#ch64-screen-verify-62-14)）。

<a id="ch47-observe-restricted-groups" name="ch47-observe-restricted-groups"></a>

### 4.5 Restricted Groups の適用前後のメンバーを確認する

> [!WARNING]
> Restricted Groups の `Members` は対象ローカルグループの既存メンバーを一覧で置換し、リンク解除だけでは元に戻りません。GPO 作成・リンク権限と端末のローカル管理者権限を使い、試験用 OU で実行したうえで、確認後に GPO を解除・削除し `Add-LocalGroupMember` などで元のメンバー構成へ戻してください。

[Restricted Groups](#ch47-restricted-groups)（制限付きグループ）の `Members` 設定を適用した前後で、対象コンピューターのローカルグループから既存メンバーがどう置き換わるか、また `Member Of` と何が違うかを確かめます。

<a id="ch47-screen-verify-41-04-a-section" name="ch47-screen-verify-41-04-a-section"></a>

#### 4.5.1 適用前の Remote Desktop Users のメンバー

対象端末で現在のメンバーを表示し、`Members` による置換（[2.6.1節](#ch47-restricted-groups-1044a4c)）と `Member Of` による包含（[2.6.3節](#ch47-restricted-groups-442588f)）の違いを確かめます。[画面47-19a](#ch47-screen-verify-41-04-a)と[画面47-19b](#ch47-screen-verify-41-04-b)は、ポリシーの適用前後で同じローカルグループを比べたものです。

```powershell
Get-LocalGroupMember -Group 'Remote Desktop Users'
```

<a id="ch47-screen-verify-41-04-a" name="ch47-screen-verify-41-04-a"></a>

![画面47-19a 適用前の Remote Desktop Users のメンバー](../images/captures/VERIFY-47-04-a.png)

**画面47-19a**　適用前の Remote Desktop Users のメンバー

<a id="ch47-screen-verify-41-04-b" name="ch47-screen-verify-41-04-b"></a>

![画面47-19b Restricted Groups を適用した後のメンバー](../images/captures/VERIFY-47-04-b.png)

**画面47-19b**　Restricted Groups を適用した後のメンバー

<a id="ch47-screen-verify-41-04-c" name="ch47-screen-verify-41-04-c"></a>

![画面47-19c GptTmpl.inf の [Group Membership]](../images/captures/VERIFY-47-04-c.png)

**画面47-19c**　GptTmpl.inf の [Group Membership]

Restricted Groups で Remote Desktop Users（`S-1-5-32-555`）の `Members` に `Remote Desktop Operators` グループだけを指定した GPO を OU にリンクし、その OU にあるクライアントで適用前後のメンバーを比べると、[画面47-19a](#ch47-screen-verify-41-04-a)から[画面47-19c](#ch47-screen-verify-41-04-c)のようになります。適用前の Remote Desktop Users には `Remote Desktop Vendors` グループが入っています。[画面47-19a](#ch47-screen-verify-41-04-a)では、`Get-LocalGroupMember -Group 'Remote Desktop Users'` が返すメンバーは `Remote Desktop Vendors` グループだけです（`ObjectClass` は `Group`、`PrincipalSource` は `ActiveDirectory`）。

[画面47-19b](#ch47-screen-verify-41-04-b)は、`gpupdate /target:computer /force` を実行した後の結果です。メンバーは `Remote Desktop Operators` グループだけに変わり、宣言にない `Remote Desktop Vendors` が取り除かれました。

[画面47-19c](#ch47-screen-verify-41-04-c)は、Group Policy Management Editor（Computer Configuration > Policies > Windows Settings > Security Settings > Restricted Groups）で設定した GPO の `GptTmpl.inf` を、SYSVOL から表示したところです。`[Unicode]`、`Unicode=yes`、`[Version]`、`signature="$CHICAGO$"`、`Revision=1`、`[Group Membership]`、`*S-1-5-32-555__Memberof =`、`*S-1-5-32-555__Members = *S-1-5-21-…-1304` が並びます。宣言はグループの SID に `__Members` または `__Memberof` を付けた行で書かれます。右辺の SID 末尾にある `-1304` は、ドメイン内でオブジェクトを区別する RID であり、`Remote Desktop Operators` を表します（[第36章 2.2節](36-security-identifiers.md#ch36-rid-allocation)）。`Member Of` を使っていないため、`__Memberof =` の行は空になっています。このように、`Members` は「追加」ではなく、指定した一覧で既存メンバーを丸ごと置き換える設定です[[6]](#ch47-ref-6)。

| 設定の状態・指定方法 | 適用前のメンバー | 適用後のメンバー | 既存メンバー（`Remote Desktop Vendors`）の扱い |
|---|---|---|---|
| 未適用（OFF） | `Remote Desktop Vendors` | `Remote Desktop Vendors` | そのまま残る |
| `Members` に `Remote Desktop Operators` を指定（ON） | `Remote Desktop Vendors` | **`Remote Desktop Operators` のみ** | **除去される（一覧で置換）** |
| `Member Of` 側で `Remote Desktop Operators` を `Remote Desktop Users` に所属させる（ON） | `Remote Desktop Vendors` | `Remote Desktop Vendors` と `Remote Desktop Operators` | **そのまま残る（包含のみ確保）** |

> [!NOTE]
> Restricted Groups はリンク解除だけでは元のメンバーへ自動復帰しません。試験用 OU で試したあとに元へ戻すときは、試験用 GPO のリンクを外して `gpupdate /target:computer /force` を実行したうえで、必要に応じて `Add-LocalGroupMember`／`Remove-LocalGroupMember` で変更前のメンバー構成へ戻してください。

<a id="ch47-audit-policy-cfc3a86" name="ch47-audit-policy-cfc3a86"></a>

### 4.6 端末で有効な監査サブカテゴリを確認する

> [!WARNING]
> 高度な監査の GPO を適用すると、GPO で未定義のサブカテゴリも含めて実効監査設定が書き換わります。この例では、リンクを外しても元に戻りませんでした。`SeSecurityPrivilege` を持つ管理者権限と GPO 作成・リンク権限を使い、必ず実行前に `auditpol /backup` で退避したうえで、確認後に GPO を解除し `auditpol /restore` で復元してください。

クライアント端末（監査情報を Read できる権限、または「Manage auditing and security log」（`SeSecurityPrivilege`）を持つ管理者権限のシェル）で、現在の監査サブカテゴリを読み取る確認コマンドの例です。`/set` は監査の設定を書き換えてしまうので、現在の構成を確認するには `/get` を使います。[[8]](#ch47-ref-8)

```text
auditpol /get /category:*
auditpol /get /category:* /r
gpresult /scope computer /r
```

監査 GPO は、リンクしない状態で先に作って設定しておきます。

1. ドメイン コントローラーで `New-GPO -Name 'SecSettings-AuditLogon' -Domain 'ad.example.com'` を実行し、リンクしない試験用 GPO を作成します。
2. GPMC で `SecSettings-AuditLogon` を右クリックし、`Edit` を選んで Group Policy Management Editor を開きます。
3. Computer Configuration > Policies > Windows Settings > Security Settings > Advanced Audit Policy Configuration > Audit Policies > Logon/Logoff を開きます。
4. `Audit Logon` を開き、`Configure the following audit events` と `Failure` だけをオンにして、`OK` を選びます。

監査 GPO の適用試験を行う前に、必ず現在の監査設定をバックアップファイルへ保存します。カテゴリ名は OS の表示言語で変わるため、言語に依存しないカテゴリ GUID（`System`：`{69979848-797A-11D9-BED3-505054503030}`、`Logon/Logoff`：`{69979849-797A-11D9-BED3-505054503030}`。英語版 OS では `/category:"System","Logon/Logoff"` と同じ）を指定します。[画面47-20a](#ch47-screen-verify-41-05-a)〜[画面47-20d](#ch47-screen-verify-41-05-d)では、実効設定のうちこの 2 カテゴリに絞って適用前・適用後・リンク解除後・復元後を並べています。

```powershell
# 1. 変更前の監査ポリシーを退避し、適用前の状態を確認（画面47-20a）
$backupCsv = Join-Path $env:TEMP 'audit-before.csv'
auditpol /backup /file:"$backupCsv"
auditpol /get /category:"{69979848-797A-11D9-BED3-505054503030}","{69979849-797A-11D9-BED3-505054503030}"

# 2. ドメイン コントローラーで監査 GPO を試験用 OU にリンクした後、更新して確認（画面47-20b）
gpupdate /target:computer /force
auditpol /get /category:"{69979848-797A-11D9-BED3-505054503030}","{69979849-797A-11D9-BED3-505054503030}"

# 3. ドメイン コントローラーで監査 GPO のリンクを外した後、更新して確認（画面47-20c）
gpupdate /target:computer /force
auditpol /get /category:"{69979848-797A-11D9-BED3-505054503030}","{69979849-797A-11D9-BED3-505054503030}"

# 4. 退避した設定を復元して元に戻ったことを確認し、一時ファイルを削除（画面47-20d）
auditpol /restore /file:"$backupCsv"
auditpol /get /category:"{69979848-797A-11D9-BED3-505054503030}","{69979849-797A-11D9-BED3-505054503030}"
Remove-Item -LiteralPath $backupCsv -Force -ErrorAction SilentlyContinue
```

ドメイン コントローラーでは、クライアント端末の手順に合わせて、次のコマンドを1行ずつ実行します。

```powershell
# ドメイン コントローラー：クライアント端末の手順 1 の後に、監査 GPO を試験用 OU にリンクする
New-GPLink -Name 'SecSettings-AuditLogon' -Target 'OU=Tests,DC=ad,DC=example,DC=com' -Domain 'ad.example.com' | Out-Null
# ドメイン コントローラー：クライアント端末の手順 2 の後に、リンクを外す
Remove-GPLink -Name 'SecSettings-AuditLogon' -Target 'OU=Tests,DC=ad,DC=example,DC=com' -Domain 'ad.example.com' | Out-Null
# ドメイン コントローラー：クライアント端末の手順 4 の後に、試験用 GPO を削除する
Remove-GPO -Name 'SecSettings-AuditLogon' -Domain 'ad.example.com'
```

<a id="ch47-screen-verify-41-05-a" name="ch47-screen-verify-41-05-a"></a>

![画面47-20a GPO を適用する前の auditpol の出力（System と Logon/Logoff）](../images/captures/VERIFY-47-05-a.png)

**画面47-20a**　GPO を適用する前の auditpol の出力（System と Logon/Logoff）

<a id="ch47-screen-verify-41-05-b" name="ch47-screen-verify-41-05-b"></a>

![画面47-20b Audit Logon を Failure だけに定義した GPO の適用後](../images/captures/VERIFY-47-05-b.png)

**画面47-20b**　Audit Logon を Failure だけに定義した GPO の適用後

<a id="ch47-screen-verify-41-05-c" name="ch47-screen-verify-41-05-c"></a>

![画面47-20c GPO のリンクを外して更新した後](../images/captures/VERIFY-47-05-c.png)

**画面47-20c**　GPO のリンクを外して更新した後

<a id="ch47-screen-verify-41-05-d" name="ch47-screen-verify-41-05-d"></a>

![画面47-20d auditpol /restore で戻した後](../images/captures/VERIFY-47-05-d.png)

**画面47-20d**　auditpol /restore で戻した後

Advanced Audit Policy Configuration で Audit Logon を Failure だけに定義した GPO を OU にリンクし、その OU にあるクライアントで、適用の前後に `auditpol /get` を実行すると、[画面47-20a](#ch47-screen-verify-41-05-a)から[画面47-20c](#ch47-screen-verify-41-05-c)のようになります（出力が1画面に収まるよう、2つのカテゴリに絞っています）。[画面47-20a](#ch47-screen-verify-41-05-a)は適用前の状態です。`System` カテゴリでは `System Integrity` と `Other System Events` が `Success and Failure`、`Security State Change` が `Success` になっており、`Logon/Logoff` カテゴリでは `Logon` と [Network Policy Server](../GLOSSARY.md#term-nps) が `Success and Failure`、`Logoff`・`Account Lockout`・`Special Logon` が `Success`、残りのサブカテゴリは `No Auditing` です。

[画面47-20b](#ch47-screen-verify-41-05-b)は、GPO をリンクして `gpupdate /target:computer /force` を実行した後です。Logon は GPO で定義したとおり `Failure` になり、GPO の値が実効の監査に反映されたことがわかります。同時に、GPO で定義していない System Integrity、Other System Events、Security State Change、Logoff、Account Lockout、Special Logon、Network Policy Server が、すべて `No Auditing` に変わっています。この例では、1つのサブカテゴリだけを定義した GPO を適用すると、定義していないサブカテゴリの監査も止まります。そのため、GPO で配るときは必要なサブカテゴリをすべて定義し、適用の前後で `auditpol` の出力を全体で比べます。[画面47-20c](#ch47-screen-verify-41-05-c)は、GPO のリンクを外して再び `gpupdate /target:computer /force` を実行した後で、Logon も含めてすべて `No Auditing` です。[画面47-20a](#ch47-screen-verify-41-05-a)の値には戻っておらず、この例では、リンクを外しても GPO が変えた監査の設定は適用前の状態へ自動では戻りませんでした（[2.9節](#ch47-settings-persistence)）。

[画面47-20d](#ch47-screen-verify-41-05-d)は、適用前に `auditpol /backup` で保存したファイルを `auditpol /restore` で書き戻した後です。[[21]](#ch47-ref-21) System Integrity なども含めて、[画面47-20a](#ch47-screen-verify-41-05-a)と同じ値に戻っています。適用前の状態をファイルに残しておくと、GPO が書き換えた監査の設定を戻すのに役立ちます（[2.9.3節](#ch47-settings-persistence-a749e01)）。

カテゴリ名とサブカテゴリ名は表示言語で変わるので、名前で比べるスクリプトは、別の言語の端末では一致しません。`/subcategory` は GUID でも指定でき、`/r` の CSV にはサブカテゴリの GUID の列がある[[8]](#ch47-ref-8)ので、GUID で比べます（例：Logon は `{0CCE9215-69AE-11D9-BED3-505054503030}`）。照合するときは、GPO に保存された高度な監査と基本監査、優先の設定、Audit CSE のログ、auditpol の実効の結果を並べます。GPO の設定と実効が食い違うときは、その間にある CSE の処理や上書きの設定を疑います。

**調査例：監査 GPO のリンクを外しても元の監査設定に戻らない**

| 調べる順序 | 画面で確認できること |
|---|---|
| 1. GPO 適用の前後を比較する | [画面47-20a](#ch47-screen-verify-41-05-a)と[画面47-20b](#ch47-screen-verify-41-05-b)で、`Logon` だけでなく、GPO で指定していないサブカテゴリも変わったことを確認します。|
| 2. リンク解除と実効値を別に確認する | [画面47-20c](#ch47-screen-verify-41-05-c)では、リンク解除後の `Logon` は `No Auditing` で、変更前の `Success and Failure` には戻っていません。コンソールにリンクがないことだけでは判定できません。|
| 3. 変更前の記録と復元後を照合する | バックアップを戻した後の[画面47-20d](#ch47-screen-verify-41-05-d)を変更前と比べ、同じサブカテゴリが同じ設定になっていることを確認します。|

<a id="ch47-security-diagnosis" name="ch47-security-diagnosis"></a>

### 4.7 セキュリティ設定の適用結果と展開の影響を確認する

設定が反映されないときは、[2.3節](#ch47-security-processing)の処理の順序に沿って、適用の対象、GPO 設定の取得、拡張の処理、実効状態の順に前から確かめます。この切り分けの順序を[図47-12](#figure-47-security-settings-12)に示します。

<a id="figure-47-security-settings-12" name="figure-47-security-settings-12"></a>

![図47-12 設定が効かないときの切り分けの順序](../images/47-security-settings-12.png)

**図47-12**　設定が効かないときの切り分けの順序

[図47-12](#figure-47-security-settings-12)のとおり、前段の条件が満たされていない状態で後段だけを調整しても症状は解消しません。各段階の確認にはそれぞれ固有のコマンドやイベントログ（[4.7.1節](#ch47-security-diagnosis-47905f1)〜[4.7.4節](#ch47-security-diagnosis-dabf8f0)）を用い、本番へ反映する前には適用だけでなく解除と回復の挙動も試験 OU で確かめます。

<a id="ch47-security-diagnosis-47905f1" name="ch47-security-diagnosis-47905f1"></a>

#### 4.7.1 適用の対象に入っているか

最初に、対象の端末が GPO の適用対象に入っているかを確かめます。GPO のコンピューター側が有効で、対象 OU やドメインへリンクされ、フィルターが適切かを調べます。DC 用とメンバー用の GPO を取り違えていないか、GPO ID と保存内容も確認します。Settings に表示されるのは GPO に保存された内容であり、端末に届くかどうかはリンク、フィルター、権限で決まります。そのため、Settings にあることだけでは対象端末への適用は証明できません。

<a id="ch47-security-diagnosis-2e8b443" name="ch47-security-diagnosis-2e8b443"></a>

#### 4.7.2 GPC/GPT を取得できるか

次に、端末が GPC と GPT を取得できるかを確かめます。LDAP と SMB、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）と認証、世代、該当 INF や他拡張ファイルの存在・Read 権限を見ます。GPC は AD DS、GPT は DFSR で別々に複製され、所要時間はサイトの構成やスケジュールで変わります（[3.1.1節](#ch47-security-payloads-60b7153)、[第13章 2.4節](13-sysvol-dfsr.md#ch13-file-replication-flow)）。そのため、一定の待ち時間だけを判断基準にせず（バックグラウンド更新の既定間隔も DC は 5分、メンバーコンピューターは 90〜120分と異なります）、端末が使う DC で GPC と GPT のバージョンを比べます。バージョン番号は変更を端末に知らせるだけで、届いていないファイルを運ぶわけではないので、バージョンだけを合わせても GPT の中身は直りません。

<a id="ch47-security-diagnosis-90148ad" name="ch47-security-diagnosis-90148ad"></a>

#### 4.7.3 拡張は成功したか

次に、拡張が成功したかを確認します。System、Application、`Microsoft-Windows-GroupPolicy/Operational` を ActivityID（1回の処理ごとの識別子）で突き合わせ、関連する CSE の開始・終了とエラーを確認します。SID 解決、対象オブジェクト不存在、セキュリティデータベース、サービス、監査 CSE など失敗箇所を分けます。Audit CSE のイベント `5016` に出る戻り値 `-2147483638`（`E_PENDING`）は非同期スレッドの開始を示す設計どおりの値であり、成否は専用ログ（`Security-Audit-Configuration-Client/Operational`）と `auditpol` の実効設定で判断します（[2.8.3節](#ch47-audit-policy-2f45be9)）[[7]](#ch47-ref-7)。

SCE のエラーがある場合も、すべてが同じ原因ではありません。特定の権利の SID が未解決ならその参照先を調べ、ファイル ACL のエラーなら対象パス・アクセス・継承を確認します。データベース削除や全 ACL 置換は証拠と現状を損なうため避けます。

セキュリティ設定の適用に失敗すると、`SceCli` のイベント `1202` が記録され、説明に Win32 のエラーコードが入ります。代表的なコードは次のとおりです。[[33]](#ch47-ref-33)

| エラーコード | 意味 | 主な原因 | `winlogon.log` で探す文字列 |
| --- | --- | --- | --- |
| `0x534` | アカウント名を SID に変換できない | 名前の誤り、設定に追加した後に削除されたアカウント、[信頼関係](../GLOSSARY.md#term-ad-trust)の切断。User Rights と Restricted Groups で多い | `cannot find`（解決できなかった名前が出る） |
| `0x2` | 指定されたファイルが見つからない | 解決できないアカウント名。Restricted Groups で多い | `cannot find`（解決できなかった名前が出る） |
| `0x5` | アクセス拒否 | サービスのアクセス許可を定義したときに、System アカウントにフルコントロールを与えていない | `error opening`（対象のサービスが出る） |
| `0x4b8` | 拡張エラー | 汎用のエラーで、原因は多岐にわたる | 資料に決まった文字列はない |

原因の項目は、Security CSE の詳細ログで探します。[[33]](#ch47-ref-33)

1. `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{827D319E-6EAC-11D2-A4EA-00C04F79F83A}` に `ExtensionDebugLevel`（`REG_DWORD`、`2`）を作ります。
2. `gpupdate /target:computer /force` を実行すると、`%SystemRoot%\security\logs\winlogon.log` に詳細が出ます。
3. `winlogon.log` を、上の表の文字列で検索します。`0x534` と `0x2` では `cannot find` の行に解決できなかった名前が、`0x5` では `error opening` の行に対象のサービスが出ます。
4. 手順 3 で見つけた名前（`0x5` ではサービス名）を、`%SystemRoot%\security\templates\policies` の `gpt*.*` ファイルで検索します。端末は、受け取った GPO ごとのセキュリティテンプレートをこのフォルダーにキャッシュしているので、どの設定（`SeInteractiveLogonRight` などの権利定数）に含まれているかが分かります。
5. 同じファイルの `GPOPath=` の行（例：`GPOPath={31B2F340-016D-11D2-945F-00C04FB984F9}\MACHINE`）にある GUID を `Get-GPO -Guid` に渡すと、元の GPO の表示名が分かります。
6. 調査を終えたら、`ExtensionDebugLevel` の値は削除して元に戻します。

コンピューター側に適用されるドメインの GPO 3つのうち `GptTmpl.inf` を持つのが Default Domain Policy だけのクライアント端末では、手順 4 のフォルダーに `gpt00000.dom` と `tmpgptfl.inf` の 2つがありました。手順 5 の `GPOPath=` の行を持つのは `gpt00000.dom` だけでした。`tmpgptfl.inf` は `gpt*.*` に当たらない名前で、中身は Default Domain Policy の `GptTmpl.inf` と同じでした。

<a id="ch47-security-diagnosis-dabf8f0" name="ch47-security-diagnosis-dabf8f0"></a>

#### 4.7.4 実効状態は一致するか

最後に、実効状態が GPO の設定と一致するかを確かめます。ユーザー権利とログオン・サービス再起動、ローカルグループの現在メンバー、サービスの起動方式と ACL、ファイル・キーのセキュリティ、auditpol の実効監査を確認します。値が構成されても、既存プロセスのトークンや実行状態が変化していない場合があります。

<a id="ch47-security-diagnosis-5f3b74d" name="ch47-security-diagnosis-5f3b74d"></a>

#### 4.7.5 解除と回復を確かめたか

試験 OU で適用に加えて、リンク解除・未構成・復元後も確認します。永続 ACL、別管理ソース、以前の値の有無、範囲外処理を検査します。緊急管理経路を使った回復が必要になる構成は、投入前に試験します。

<a id="ch47-summary" name="ch47-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 複数の GPO が同じユーザー権利を定義したときや、GPO に変更がない期間の再適用はどう動くか | ユーザー権利は勝つ GPO の一覧で丸ごと置き換わり、和集合にはなりません。Security CSE は既定で 960分（16時間）ごとに未変更でも再適用しますが、サービス起動種別や特権は次回起動・次回ログオンで反映されます。| [2.3 処理の順序と競合](#ch47-security-processing)、[2.2.2 GPC の拡張情報と Security・Audit CSE の登録および再適用間隔の表示](#ch47-observe-sec-audit-cse) |
| OU にリンクした GPO でパスワードポリシーを設定してもドメインアカウントに適用されないのはなぜか | ドメインアカウントの既定パスワード・ロックアウト・Kerberos ポリシーはドメインルートにリンクした GPO から DC が読むためで、メンバー OU の設定は各端末のローカルアカウントに適用されます。ユーザー群別の要件には FGPP（PSO）を使います。| [2.4 アカウントポリシーが適用される範囲](#ch47-account-policy)、[4.3 ローカルとドメインのパスワード ポリシーを確認する](#ch47-observe-account-policy) |
| ユーザー権利の許可と拒否が重なったときや、サービスアカウントの権利を外したときはどうなるか | 5つの拒否ログオン権利（`SeDeny*`）は対応する許可権利より優先します。サービスログオン権利は次回起動時のログオンで評価されるため、変更後は再起動まで含めて確認します。| [2.5 ユーザー権利とログオン制御](#ch47-user-rights)、[4.4 書き出したユーザー権利の範囲を確認する](#ch47-observe-user-rights) |
| Restricted Groups の `Members` と `Member Of` は既存メンバーの扱いがどう違うか | `Members` は対象ローカルグループの一覧を定義内容で置き換え（`Administrators` の組込み `Administrator` を除く既存メンバーを除外）、`Member Of` は所属だけを確保して既存メンバーを消しません。| [2.6 Restricted Groups](#ch47-restricted-groups)、[4.5 Restricted Groups の適用前後のメンバーを確認する](#ch47-observe-restricted-groups) |
| サービス起動種別、ファイル・レジストリの ACL、イベントログの構成で注意すべき境界は何か | サービスの `Disabled` は稼働中プロセスを止めず、ファイル・レジストリの ACL 置換は子オブジェクトの明示 ACE を失うおそれがあります。イベントログはサイズ・保持方式・ADMX 側ポリシーとの優先関係を合わせて確認します。| [2.7 サービス、ファイル、レジストリのセキュリティ](#ch47-resource-security) |
| 基本監査と高度な監査を併用すると設定が食い違うのはなぜか | 基本監査（`GptTmpl.inf`・Security CSE）と高度な監査（`audit.csv`・Audit CSE）は別ファイル・別拡張で処理され、`SCENoApplyLegacyAuditPolicy` の状態によって基本監査が抑止されるためです。実効設定は `auditpol` で確認します。| [2.8 基本監査と高度な監査](#ch47-audit-policy)、[4.6 端末で有効な監査サブカテゴリを確認する](#ch47-audit-policy-cfc3a86) |
| セキュリティ設定を未構成に戻したり GPO を外したりしても元の状態へ戻らないことがあるのはなぜか | ファイルやレジストリの ACL、`secedit.sdb` に以前の値がない設定、Restricted Groups によるメンバー変更は自動復元されず、この例では高度な監査もリンク解除で `No Auditing` になり、変更前の記録と明示的な回復手順が要ります。| [2.9 永続性と「未構成」](#ch47-settings-persistence)、[4.7 セキュリティ設定の適用結果と展開の影響を確認する](#ch47-security-diagnosis) |
| Security Options はどの保存先で管理され、どのような設定が該当するか | `GptTmpl.inf` の `[Registry Values]` に保存され、LDAP 署名、NTLM 認証レベル、対話型ログオン、Microsoft アカウント制限、`SCENoApplyLegacyAuditPolicy` などを役割別に構成します。| [2.10 セキュリティオプション](#ch47-security-options)、[3.1 保存構造と設定の種類](#ch47-security-payloads) |

<a id="ch47-related" name="ch47-related"></a>

グループポリシーの取得、優先順位、処理順の前提は[第42章](42-core-group-policy.md#ch42-overview)、GPO のバックアップ・移行と Migration Table は[第43章](43-gpmc.md#ch43-overview)、RSoP による適用結果の確認は[第45章](45-rsop.md#ch45-overview)、管理用テンプレートによるレジストリ値の配布は[第46章](46-administrative-templates.md#ch46-overview)、FGPP の詳細な評価順序は[第30章](30-passwords-secrets.md#ch30-fgpp-resultant)、複数機能にまたがる障害切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-overview)で扱います。

次の[第48章](48-scripts.md#ch48-overview)は、本章のような宣言的な設定値とは別に、端末の起動・シャットダウンや利用者のログオン・ログオフを契機に任意のコードを実行する、グループポリシースクリプト（Scripts 拡張）を扱います。

<a id="ch47-references" name="ch47-references"></a>

## 参考資料

- [1] <a id="ch47-ref-1" name="ch47-ref-1"></a>Microsoft Learn, Security policy settings。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/security-policy-settings
- [2] <a id="ch47-ref-2" name="ch47-ref-2"></a>Microsoft Learn, Group Policy processing。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-processing
- [3] <a id="ch47-ref-3" name="ch47-ref-3"></a>Microsoft Learn, Microsoft Security Compliance Toolkit。https://learn.microsoft.com/en-us/windows/security/operating-system-security/device-management/windows-security-configuration-framework/security-compliance-toolkit-10
- [4] <a id="ch47-ref-4" name="ch47-ref-4"></a>Microsoft Learn, Configure fine grained password policies。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/adac/fine-grained-password-policies
- [5] <a id="ch47-ref-5" name="ch47-ref-5"></a>Microsoft Learn, GPO のバックアップ・復元・移行・コピー。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-backup-restore
- [6] <a id="ch47-ref-6" name="ch47-ref-6"></a>Microsoft Learn, Description of group policy restricted groups, KB279301。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/description-of-group-policy-restricted-groups
- [7] <a id="ch47-ref-7" name="ch47-ref-7"></a>Microsoft Learn, Applying Group Policy troubleshooting guidance。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/applying-group-policy-troubleshooting-guidance
- [8] <a id="ch47-ref-8" name="ch47-ref-8"></a>Microsoft Learn, auditpol get。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/auditpol-get
- [9] <a id="ch47-ref-9" name="ch47-ref-9"></a>Microsoft Learn, Configure Security Baselines for Windows Server 2025、OSConfig。https://learn.microsoft.com/en-us/windows-server/security/osconfig/osconfig-how-to-configure-security-baselines
- [10] <a id="ch47-ref-10" name="ch47-ref-10"></a>Microsoft Learn, secedit export。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/secedit-export
- [11] <a id="ch47-ref-11" name="ch47-ref-11"></a>Microsoft Learn, How Security Settings Extension Works（Windows Server 2003）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc785052(v=ws.10)
- [12] <a id="ch47-ref-12" name="ch47-ref-12"></a>Microsoft Learn, Group Policy application rules for domain controllers（KB259576）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/group-policy-application-rules-for-domain-controller
- [13] <a id="ch47-ref-13" name="ch47-ref-13"></a>Microsoft Learn, Group Policy Settings Used in Windows Authentication。https://learn.microsoft.com/en-us/windows-server/security/windows-authentication/group-policy-settings-used-in-windows-authentication
- [14] <a id="ch47-ref-14" name="ch47-ref-14"></a>Microsoft Learn, Get-ADUserResultantPasswordPolicy。https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-aduserresultantpasswordpolicy?view=windowsserver2025-ps
- [15] <a id="ch47-ref-15" name="ch47-ref-15"></a>Microsoft Learn, Advanced AD DS Management using Active Directory Administrative Center (Level 200)。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/get-started/adac/advanced-ad-ds-management-using-active-directory-administrative-center--level-200-
- [16] <a id="ch47-ref-16" name="ch47-ref-16"></a>Microsoft Learn, AuditPol and Local Security Policy results may differ（KB2573113）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/auditpol-local-security-policy-results-differ
- [17] <a id="ch47-ref-17" name="ch47-ref-17"></a>Microsoft Learn, Policy CSP - LocalPoliciesSecurityOptions。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-localpoliciessecurityoptions
- [18] <a id="ch47-ref-18" name="ch47-ref-18"></a>Microsoft Learn, Advanced Audit Policy Configuration。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/advanced-audit-policy-configuration
- [19] <a id="ch47-ref-19" name="ch47-ref-19"></a>Microsoft Learn, secedit。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/secedit
- [20] <a id="ch47-ref-20" name="ch47-ref-20"></a>Microsoft Learn, Policy CSP - UserRights。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-userrights
- [21] <a id="ch47-ref-21" name="ch47-ref-21"></a>Microsoft Learn, auditpol restore。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/auditpol-restore
- [22] <a id="ch47-ref-22" name="ch47-ref-22"></a>Microsoft Learn, Deny log on locally。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/deny-log-on-locally
- [23] <a id="ch47-ref-23" name="ch47-ref-23"></a>Microsoft Learn, System Audit Policy recommendations。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/plan/security-best-practices/audit-policy-recommendations
- [24] <a id="ch47-ref-24" name="ch47-ref-24"></a>Microsoft Learn, Policy CSP - EventLogService。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-eventlogservice
- [25] <a id="ch47-ref-25" name="ch47-ref-25"></a>Microsoft Learn, Audit: Force audit policy subcategory settings (Windows Vista or later) to override audit policy category settings。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/audit-force-audit-policy-subcategory-settings-to-override
- [26] <a id="ch47-ref-26" name="ch47-ref-26"></a>Microsoft Learn, Microsoft accounts（Accounts: Block Microsoft accounts）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-microsoft-accounts
- [27] <a id="ch47-ref-27" name="ch47-ref-27"></a>Microsoft Learn, Command line process auditing（Event ID 4688）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/component-updates/command-line-process-auditing
- [28] <a id="ch47-ref-28" name="ch47-ref-28"></a>Microsoft Learn, Policy CSP - ADMX_GroupPolicy（Configure security policy processing）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy
- [29] <a id="ch47-ref-29" name="ch47-ref-29"></a>[MS-GPSB] 3.2.5.6 Event Audit Policies。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpsb/506f97dd-00f9-49dc-b3ba-bb041328cafb
- [30] <a id="ch47-ref-30" name="ch47-ref-30"></a>[MS-GPAC] 5 Security Considerations for Implementers。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpac/e8edc8e2-4b91-433f-b1a2-672d4647e12f
- [31] <a id="ch47-ref-31" name="ch47-ref-31"></a>Microsoft Learn, Deny log on through Remote Desktop Services。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/deny-log-on-through-remote-desktop-services
- [32] <a id="ch47-ref-32" name="ch47-ref-32"></a>Microsoft Learn, secedit /generaterollback。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/secedit-generaterollback
- [33] <a id="ch47-ref-33" name="ch47-ref-33"></a>Microsoft Learn, Troubleshoot SCECLI 1202 events（KB324383）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/scecli-1202-events
- [34] <a id="ch47-ref-34" name="ch47-ref-34"></a>Microsoft Learn, dcgpofix。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/dcgpofix
- [35] <a id="ch47-ref-35" name="ch47-ref-35"></a>Microsoft Learn, Group Policy error events logged when unknown environment variable is used。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/group-policy-error-7016-1091-1202

[前の章：第46章](46-administrative-templates.md)｜[目次](../README.md#章一覧)｜[次の章：第48章](48-scripts.md)
