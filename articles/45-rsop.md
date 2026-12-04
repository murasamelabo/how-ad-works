# ポリシー結果セット RSoP の仕組み

[前の章：第44章](44-gpo-editor.md)｜[目次](../README.md#章一覧)｜[次の章：第46章](46-administrative-templates.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象: Windows Server 2025 のグループポリシー管理コンソール（GPMC）、Windows の gpresult、ポリシーの結果セット（RSoP）と Group Policy イベント。

<a id="ch45-key-points" name="ch45-key-points"></a>

**この章のキーポイント**

- [RSoP](../GLOSSARY.md#term-rsop) は、端末の実績を読む Logging（Results）と、[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）上で仮定の条件から試算する Planning（Modeling）の 2つのモードを持ちます。複数の[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）が重なる環境で、本番端末へ変更を加えない事前評価と、端末で実際に起きた適用結果の説明の両方に使えます。
- [Group Policy](../GLOSSARY.md#term-group-policy) Results は端末に記録された処理結果を読み、Modeling は仮定の条件で結果を計算します。実績と予測は別の情報です。
- 設定の優先順位でどの GPO が勝ったかは `Winning GPO` の欄で分かります。その設定を機能が実際に使っているかは、端末の状態も見て確かめます。
- 1回のポリシー処理を追うときは、GroupPolicy の Operational ログを `ActivityID` で絞ります。同じ処理に属するイベントをまとめて確認できます。

**目次**

- [1. 概要：ポリシー結果セット（RSoP）とは何か](#ch45-overview)
  - [1.1 ポリシー結果セット（RSoP）とは何か](#ch45-overview-ca990a1)
  - [1.2 適用実績の記録と事前試算を分けるメリット](#ch45-overview-acf6cf0)
  - [1.3 全体像](#ch45-overview-be4ebe8)
- [2. 基本：RSoP を成り立たせる仕組み](#ch45-basics)
  - [2.1 RSoP が説明するもの](#ch45-rsop-purpose)
  - [2.2 情報の種類とそれぞれで分かること](#ch45-evidence-types)
  - [2.3 Logging（実績）の仕組み](#ch45-rsop-logging)
  - [2.4 Planning（予測）と Group Policy Modeling](#ch45-rsop-modeling)
  - [2.5 展開前の試験と回帰の確認](#ch45-deployment-checks)
  - [2.6 状態の確認に使う値とコマンド](#ch45-observations)
- [3. 詳細：RSoP の権限・通信・設定値](#ch45-details)
  - [3.1 権限とプロトコル](#ch45-rsop-access)
  - [3.2 Windows Server 2025 での状態と歴史的背景](#ch45-version-history)
  - [3.3 設定値・既定値・上限の一覧](#ch45-settings-limits)
- [4. 実機で確かめる：RSoP レポートとイベントの動作](#ch45-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch45-ho-tools)
  - [4.2 rsop.msc と gpresult の表示範囲を確認する](#ch45-observe-rsop-purpose)
  - [4.3 OU の変更を仮定した結果と端末の実績を確認する](#ch45-observe-rsop-modeling)
  - [4.4 gpresult の出力と対象範囲を確認する](#ch45-gpresult)
  - [4.5 GPMC のレポートで適用結果を確認する](#ch45-gpmc-reports)
  - [4.6 ActivityID で同じ処理のイベントを確認する](#ch45-activity-id)
  - [4.7 適用結果が食い違った箇所を確認する](#ch45-result-mismatches)
- [まとめ](#ch45-summary)
- [参考資料](#ch45-references)

<a id="ch45-overview" name="ch45-overview"></a>

## 1. 概要：ポリシー結果セット（RSoP）とは何か

<a id="ch45-overview-ca990a1" name="ch45-overview-ca990a1"></a>

### 1.1 ポリシー結果セット（RSoP）とは何か

[第42章](42-core-group-policy.md#ch42-overview)から[第44章](44-gpo-editor.md#ch44-overview)で扱ったグループポリシーの配布・管理・編集に対し、複数の GPO が重なった結果として特定の端末やユーザーにどの設定が適用されるか（または適用されたか）を説明する仕組みが RSoP です[[1]](#ch45-ref-1)[[6]](#ch45-ref-6)。RSoP には2つのモードがあります。対象端末に記録された処理実績を読み取る Logging（[GPMC](../GLOSSARY.md#term-gpmc) では Group Policy Results、コマンドでは `gpresult`）と、DC 上で仮定の条件から計算する Planning（GPMC では Group Policy Modeling）です[[1]](#ch45-ref-1)[[4]](#ch45-ref-4)[[6]](#ch45-ref-6)。

RSoP には、次の4つの特徴があります[[1]](#ch45-ref-1)[[6]](#ch45-ref-6)[[9]](#ch45-ref-9)。

| 特徴 | 内容 |
| --- | --- |
| Logging（実績）と Planning（予測）の分離 | 端末の処理実績を読む Logging と、DC 上で[組織単位](../GLOSSARY.md#term-ou)（OU）や所属変更を仮定して計算する Planning を別モードとして提供する |
| Windows Management Instrumentation（WMI）リポジトリへの実績記録 | 端末のポリシー処理時に WMI の `root\rsop` 名前空間へ適用・除外・優先順位を記録する[[11]](#ch45-ref-11)[[15]](#ch45-ref-15) |
| 競合の勝者（`Winning GPO`）の明示 | 複数 GPO が同じ項目を定義したとき、どの GPO が優先されたか（および詳細出力では負けた GPO）を特定できる[[1]](#ch45-ref-1)[[4]](#ch45-ref-4) |
| 処理イベントとの連携 | `GroupPolicy/Operational` ログの `ActivityID` と組み合わせることで、選択結果だけでなく処理経過やエラー要因まで追跡できる[[9]](#ch45-ref-9) |

RSoP の各モードで得られる結果には範囲と制約があります[[1]](#ch45-ref-1)[[2]](#ch45-ref-2)[[6]](#ch45-ref-6)。

| 保証すること | 保証しないこと |
| --- | --- |
| Logging で、対象端末の直近のポリシー処理における適用 GPO・除外理由・優先順位（`Winning GPO`）を再現して示すこと | レポートに「適用済み」と出た設定が、現在の端末のアプリケーションやサービスで実際に採用・再読み込み済みであること |
| Planning（Modeling）で、対象端末や AD の実構成を一切変更せずに、仮定した OU・グループ・WMI 条件での適用結果を試算できること | Modeling の結果に、ローカル GPO、端末の通信障害、過去の適用で残った設定値、[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）の実行エラーが含まれること（Modeling はこれらを評価しません） |
| `gpresult /h` や GPMC Results により、`rsop.msc` が非対応の拡張を含む構成のレポートを出力できること | `rsop.msc` の画面に Windows Vista SP1 以降のすべての拡張（[Group Policy Preferences](../GLOSSARY.md#term-gpp)（GPP）など）が表示されること[[2]](#ch45-ref-2) |

RSoP の仕組みは、運用、セキュリティ、移行と変更管理の作業で必要になります。運用では、設定が反映されないときに「GPO に保存された設定」「適用対象一覧」「Winning GPO」「端末の実効値」のどこで食い違っているかを切り分けます。セキュリティでは、遠隔 Results 取得と Modeling の拡張権利を最小権限で委任し、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）や構成情報を含む出力レポートを適切に管理します。移行と変更管理では、OU 移動や新 GPO 展開の前に Modeling で競合を試算し、展開後は試験端末の Results とイベントで回帰を確かめます。

<a id="ch45-overview-acf6cf0" name="ch45-overview-acf6cf0"></a>

### 1.2 適用実績の記録と事前試算を分けるメリット

大規模な AD 環境では、サイト・ドメイン・多階層の OU に多数の GPO がリンクされ、Enforced、Block Inheritance、セキュリティフィルター、WMI フィルター、ループバック処理が組み合わさります[[3]](#ch45-ref-3)。RSoP は、こうした環境で次の要件を満たします[[1]](#ch45-ref-1)[[6]](#ch45-ref-6)。

- 特定のユーザーとコンピューターの組み合わせで、どの GPO が選ばれ、競合した設定のどれが勝ったかを一目で説明できること
- 展開前の影響確認を、本番端末の設定を書き換えずに安全に行えること
- 遠隔の端末から実績を取得する際は、端末が処理時に記録したデータを読み取ること[[6]](#ch45-ref-6)

複数の GPO が重なる環境では、どの GPO が選ばれ、どの設定が勝ったかを、GPMC の Results と Modeling が `Winning GPO` の欄で示します[[1]](#ch45-ref-1)。一方で、変更前の影響確認を本番端末への試験適用で行う方式は、誤設定による業務影響を招くおそれがあります。また、端末が処理時点の結果を記録しない方式では、問い合わせ時点の状態で再評価することになり、処理時点の結果と一致する保証がありません。

これに対し RSoP では、端末がポリシー処理を実行した時点で WMI リポジトリ（`root\rsop`）へ実績を書き込む Logging モードと、DC のサービスが指定条件から計算する Planning モード（Modeling）が分離されています[[1]](#ch45-ref-1)[[6]](#ch45-ref-6)[[15]](#ch45-ref-15)。さらに、WMI リポジトリだけでは追えない通信失敗や CSE の実行エラーは、`ActivityID` で1回分を束ねる `GroupPolicy/Operational` ログと `System` ログで補う構造になっています[[9]](#ch45-ref-9)。

従来の `rsop.msc` スナップインは Vista SP1 以降、GPP などの一部拡張を含め、すべての設定を表示せず[[2]](#ch45-ref-2)、Modeling はローカル GPO や端末の通信状態を評価しません[[1]](#ch45-ref-1)。また、リモートデスクトップサービス（RDS）ホストなど WMI リポジトリの肥大化が問題になる環境では、`Turn off Resultant Set of Policy logging`（`RSoPLogging=0`）で Logging 記録自体を停止する例外も用意されています[[11]](#ch45-ref-11)。

この分離により、次の 4 点を取り違えないことが求められます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 保存設定・結果・イベント・実効状態の区別 | 「保存されている」「選ばれた」「処理された」「機能が使っている」を取り違えない[[1]](#ch45-ref-1)[[3]](#ch45-ref-3) | 4段階の観測の分離、適用・除外一覧、`Winning GPO` と優先順位（`precedence`） |
| 端末での実際の処理結果と経過の追跡 | 処理時点の実績をローカル GPO 込みで記録し、1回分の実行経過をたどる[[4]](#ch45-ref-4)[[9]](#ch45-ref-9)[[15]](#ch45-ref-15) | WMI `root\rsop` への Logging、`gpresult`／GPMC Results、`ActivityID` による Operational ログ追跡 |
| 本番端末を変えない事前影響の予測 | OU 移動や所属変更の影響を DC 上で安全に試算し、実機との差を見誤らない[[1]](#ch45-ref-1)[[6]](#ch45-ref-6) | Planning モード（Group Policy Modeling）、Query 条件の明示、Modeling が評価しない項目の範囲を確認する仕組み |
| 展開前の試験と回帰の確認 | 予測と実測を突き合わせ、変更後の意図しない波及や解除後の残存を防ぐ[[1]](#ch45-ref-1)[[9]](#ch45-ref-9) | 試験端末での前後比較、GPO 設定レポートと Results の突合、食い違いパターンの切り分け |

<a id="ch45-overview-be4ebe8" name="ch45-overview-be4ebe8"></a>

### 1.3 全体像

Logging による実績の取得と、Planning による予測の計算の違いを[図45-1](#figure-45-rsop-01)に示します。

<a id="figure-45-rsop-01" name="figure-45-rsop-01"></a>

![図45-1 Logging の実績と Planning の予測](../images/45-rsop-01.png)

**図45-1**　Logging の実績と Planning の予測

[図45-1](#figure-45-rsop-01)のとおり、Logging では対象端末のポリシー処理が端末自身の WMI リポジトリ（RSoP 情報）に実績を記録し、GPMC の Results や `gpresult` がその記録を読み取って表示します。これに対して Planning では、管理者が指定した仮定の条件を DC の Modeling サービスが受け取り、[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）の情報から予測レポートを計算します。Planning から対象端末へ設定を書き込む経路はなく、実績と予測は生成場所も反映する条件も異なります。

<a id="ch45-basics" name="ch45-basics"></a>

## 2. 基本：RSoP を成り立たせる仕組み

<a id="ch45-rsop-purpose" name="ch45-rsop-purpose"></a>

### 2.1 RSoP が説明するもの

Resultant Set of Policy（RSoP）は、複数 GPO が対象ユーザー・コンピューターに与える結果を説明するための基盤です。GPO に保存されている設定を表示するだけのレポートと、対象端末で処理された結果を表示するレポートは異なります。GPMC で GPO を選んだときの Settings タブは1つの GPO に保存された設定内容を説明し、Group Policy Results は特定のユーザーとコンピューターで処理された結果を説明します。[[1]](#ch45-ref-1)

RSoP には実際の適用記録を扱う Logging と、条件を仮定して計算する Planning の2つのモードがあります。GPMC では前者を Group Policy Results、後者を Group Policy Modeling と呼びます。Results は実際に処理された記録、Modeling は DC が仮定の条件で計算した予測なので、同じ形のレポートでも、示しているのが「起きたこと」か「起きるはずのこと」かが違います。[[1]](#ch45-ref-1)[[6]](#ch45-ref-6) 2つの情報がどの経路で作られるかを[図45-1](#figure-45-rsop-01)に示します。

「GPO がある」「適用一覧にある」「CSE（[第42章](42-core-group-policy.md#ch42-cse-processing)）が成功した」「アプリケーションが値を使った」は別々の段階であり、前の段階が成り立っても次の段階が成り立つとは限りません。たとえば GPO が適用一覧にあっても、その中の1つの CSE が失敗していることがあります。

さらに詳しく：[3.2 Windows Server 2025 での状態と歴史的背景](#ch45-version-history)

実機で確かめる：[4.2 rsop.msc と gpresult の表示範囲を確認する](#ch45-observe-rsop-purpose)、[4.2.1 端末のレジストリに届いた 2つの値（reg query）](#ch45-screen-verify-39-01-a-section)

<a id="ch45-evidence-types" name="ch45-evidence-types"></a>

### 2.2 情報の種類とそれぞれで分かること

RSoP の調査で使う情報は、GPO に保存された設定、RSoP の結果、処理イベント、実際の機能状態の4つです。それぞれの観測がどの段階を示すかを[図45-2](#figure-45-rsop-02)に示します。

<a id="figure-45-rsop-02" name="figure-45-rsop-02"></a>

![図45-2 4つの観測の見比べ](../images/45-rsop-02.png)

**図45-2**　4つの観測の見比べ

[図45-2](#figure-45-rsop-02)のとおり、GPO の内容が保存され、対象に選ばれ、CSE が実行し、機能が設定を使うという流れに沿って4つの観測とその確認先が対応します。GPO に保存された設定は定義内容、RSoP の結果は選択と由来、処理イベントは実行経路、機能状態は現在の挙動をそれぞれ示します。1つの観測だけで4段階すべてを証明することはできないため、対象・時刻・使用 DC・ActivityID をそろえて照合します。

<a id="ch45-evidence-types-9b02c6b" name="ch45-evidence-types-9b02c6b"></a>

#### 2.2.1 GPO の設定レポート

GPO の設定レポートは現在その GPO に保存されている設定、構成側の有効・無効、スコープ、委任などを確認するために使います。Get-GPOReport などが出力する内容は対象端末の処理履歴ではありません。未リンクの GPO でも Settings レポートは生成できます（[画面45-16a](#ch45-screen-verify-39-04-a)）。

GPO の設定レポートは、GPO に保存された内容だけから作られ、どの端末がどの条件で処理したかの情報を持ちません。そのため、セキュリティフィルターで除外された端末、WMI フィルターが偽になる端末、まだ新しい[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT）を読んでいない端末、その CSE を持たない端末を見分けられません。このレポートで確かめられるのは、AD DS と GPO に設定が保存されていることまでです。

実機で確かめる：[4.4.3 PowerShell での結果と GPO 設定レポート](#ch45-gpresult-92d960e)

<a id="ch45-observe-wmi-filter-ad" name="ch45-observe-wmi-filter-ad"></a>

#### 2.2.2 AD DS の CN=WMIPolicy 配下に格納された WMI フィルター定義の表示

Modeling では WMI フィルターの真偽を管理者が仮定しますが、実機では AD DS の `CN=SOM,CN=WMIPolicy,CN=System` にある `msWMI-Som` のクエリ（`msWMI-Parm2`）を端末自身が評価します（基本構造は[第42章 4.6.5節](42-core-group-policy.md#ch42-screen-verify-36-07-a-section)、仮定条件との差は[2.4.4節](#ch45-rsop-modeling-2c0797c)）。表示名（`msWMI-Name`）とクエリ本体（`msWMI-Parm2`）は次のコマンドで取得できます。

```powershell
$dn = (Get-ADDomain).DistinguishedName
Get-ADObject -SearchBase "CN=SOM,CN=WMIPolicy,CN=System,$dn" -LDAPFilter '(objectClass=msWMI-Som)' -Properties msWMI-Name,msWMI-Parm2 |
    Select-Object @{n='WmiFilter';e={$_.'msWMI-Name'}},@{n='Query';e={$_.'msWMI-Parm2'}} |
    Format-List
```

<a id="ch45-screen-verify-39-11" name="ch45-screen-verify-39-11"></a>

![画面45-1 CN=SOM,CN=WMIPolicy 配下の msWMI-Som オブジェクトと WMI クエリ定義](../images/captures/VERIFY-45-11.png)

**画面45-1**　CN=SOM,CN=WMIPolicy 配下の msWMI-Som オブジェクトと WMI クエリ定義

[画面45-1](#ch45-screen-verify-39-11)では、`msWMI-Som` オブジェクトの `WmiFilter`（`msWMI-Name`）にフィルターの表示名、`Query`（`msWMI-Parm2`）に `1;3;10;57;WQL;root\CIMv2;SELECT * FROM Win32_OperatingSystem WHERE ProductType = 1;` が格納されています。`msWMI-Parm2` にはクエリ言語（`WQL`）、評価対象の名前空間（`root\CIMv2`）、クエリ文字列（クライアント OS を表す `ProductType = 1` の判定）がセミコロン区切りで保持されます。Modeling では管理者が WMI フィルターの真偽を仮定できますが、実機では対象端末自身の WMI プロバイダーがこの WQL を実行して真偽を判定します。

<a id="ch45-evidence-types-855f6f6" name="ch45-evidence-types-855f6f6"></a>

#### 2.2.3 適用対象の一覧

対象端末の処理基盤は、対象ユーザーまたはコンピューターに適用する GPO 一覧と、対象から外れた GPO や拒否された GPO に関する情報を扱います。[画面45-15a](#ch45-screen-verify-39-03-a)のように、RSoP では適用された GPO の一覧と、外された GPO とその理由（`Denied (Security)` など）が見えます。適用済みか、拒否の理由は何か、セキュリティ・WMI 条件はどうかといったことは、この範囲で確かめられます。ただし GPO 一覧は個々の設定の最終値をすべて証明するものではありません。[[3]](#ch45-ref-3)

1つの GPO の中の設定は、種類ごとにグローバル一意識別子（GUID）で識別される別の CSE が処理します。たとえば[管理用テンプレート](../GLOSSARY.md#term-admx-adml)は Registry、セキュリティ設定は Security が処理します。CSE ごとに成否が分かれるため、1つの CSE が成功し別の CSE が失敗することもあり、GPO 名が「適用済み」側にあることだけで、その GPO 内の全設定が成功したとは言えません。GPMC の Results の Summary には CSE ごとの状態（Component Status）が出ます（[画面45-17a](#ch45-screen-verify-39-05-a)）。拒否理由はその処理が行われた時点の条件を説明するため、グループ所属を変更した後は新しいトークンで処理されたレポートで確かめます。ADMX／ADML の不足や RSoP に対応しない拡張により、`rsop.msc` やレポートに表示されない項目が残ることもあります。[[2]](#ch45-ref-2)[[8]](#ch45-ref-8)

レポートに出るグループ所属（`gpresult /r` のグループ一覧など）は、グループポリシーサービスが WMI に保存した情報で、どの GPO を適用するかの判断には使われません。この情報は、バックグラウンドの処理（定期の更新や `gpupdate /force`）と、DC に接続できずにキャッシュから処理したときには更新されません。[[23]](#ch45-ref-23)

実機で確かめる：[4.4.1 出力を選ぶ](#ch45-gpresult-0931e84)、[4.5.1 生成条件](#ch45-gpmc-reports-a614b46)

<a id="ch45-observe-multi-cse-gpo" name="ch45-observe-multi-cse-gpo"></a>

#### 2.2.4 1つの GPO に複数 CSE GUID が登録される構成の表示

1つの GPO が複数のクライアント側拡張を呼び出す構成では、`CN=Policies,CN=System` 配下の各 GPO（[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC））の `gPCMachineExtensionNames` 属性に複数の CSE GUID ペアが記録されます。

```powershell
$dn = (Get-ADDomain).DistinguishedName
Get-ADObject -SearchBase "CN=Policies,CN=System,$dn" -SearchScope OneLevel -LDAPFilter '(gPCMachineExtensionNames=*)' -Properties displayName,gPCMachineExtensionNames |
    Select-Object -First 6 displayName,@{n='CSECount';e={([regex]::Matches($_.gPCMachineExtensionNames,'\[')).Count}} |
    Format-Table -AutoSize
```

<a id="ch45-screen-verify-39-12" name="ch45-screen-verify-39-12"></a>

![画面45-2 CN=Policies 配下 GPO の gPCMachineExtensionNames に含まれる CSE 登録数](../images/captures/VERIFY-45-12.png)

**画面45-2**　CN=Policies 配下 GPO の gPCMachineExtensionNames に含まれる CSE 登録数

[画面45-2](#ch45-screen-verify-39-12)では、`gPCMachineExtensionNames` 内の `[` で囲まれた GUID 組の個数（`CSECount`）が集計されており、`Default Domain Policy` やサーバー用のベースライン GPO では `CSECount` が `3`、単一用途の GPO では `1` となっています。このように1つの GPO が複数の CSE（たとえば Registry と Security など）を呼び出す場合、GPO 自体が `Applied GPOs` に入っていても一部の CSE だけが失敗することがあるため、Results の `Component Status` やイベント `4016`・`5016`・`7016` で拡張ごとの成否を個別に確かめる必要があります。

<a id="ch45-evidence-types-29782ef" name="ch45-evidence-types-29782ef"></a>

#### 2.2.5 設定の Winning GPO

競合する設定について、どの GPO の値が最終結果として採用されたかを Winning GPO で確かめます。下位 OU の GPO が通常優先していても、Enforced やリンク順序、適用条件によって結果は変わります。レポート上の GPO の並び順は優先順位を表すとは限らず、たとえば上位のリンクを Enforced にすると上位の GPO が勝ちます（[画面45-18b](#ch45-screen-verify-39-06-b)。[第42章 2.2.3節](42-core-group-policy.md#ch42-gpo-selection-94f0d5a)）。画面の最も下にある GPO が勝者とは限りません。勝者は、Winning GPO の欄で確かめます。[[1]](#ch45-ref-1)

ただし各設定の結合規則は CSE によって異なります。レジストリの単一値、ユーザー権利の一覧、ファイアウォール規則の集合などでは「勝つ」の意味が異なる場合があります。複数の GPO の項目が結合される設定では、各項目の出どころが複数の GPO にまたがります。Winning GPO の欄が示す 1つの GPO だけでは、集合全体の由来は分かりません。また、Winning GPO は勝った GPO だけを示します。設定しようとして負けた GPO を見るには、GPMC の Modeling・Results のクエリで詳細表示（Advanced View。RSoP スナップインの Precedence タブ）を使うか [[1]](#ch45-ref-1)、`gpresult /z`（優先順位1以上の設定も表示する）を使います。[[4]](#ch45-ref-4)

実機で確かめる：[4.5.3 Winning GPO と競合](#ch45-gpmc-reports-b6ef141)

<a id="ch45-observe-gpresult-z-precedence" name="ch45-observe-gpresult-z-precedence"></a>

#### 2.2.6 gpresult /scope computer /z による GPO 設定の適用元と優先順位詳細の表示

`gpresult /scope computer /z` は、[4.4.1節](#ch45-gpresult-0931e84)の `/r`（要約）と異なり、各設定項目に紐づく適用元 GPO（`GPO:` 行）と設定識別子（`Policy:`・`Folder Id:`）を、競合で負けた設定も含めて展開します。

```powershell
# 英語版 OS の見出しで抽出（日本語版 OS では '適用されたグループ ポリシー|ローカル グループ ポリシー|GPO:' などに読み替える）
gpresult /scope computer /z |
    Select-String -Pattern 'GPO:|Precedence|Winning|Applied Group Policy' -Context 0,1 |
    Select-Object -First 20
```

<a id="ch45-screen-verify-39-14-a" name="ch45-screen-verify-39-14-a"></a>

![画面45-3a gpresult /scope computer /z による GPO 優先順位・詳細出力（前半）](../images/captures/VERIFY-45-14-a.png)

**画面45-3a**　gpresult /scope computer /z による GPO 優先順位・詳細出力（前半）

<a id="ch45-screen-verify-39-14-b" name="ch45-screen-verify-39-14-b"></a>

![画面45-3b gpresult /scope computer /z による GPO 優先順位・詳細出力（後半）](../images/captures/VERIFY-45-14-b.png)

**画面45-3b**　gpresult /scope computer /z による GPO 優先順位・詳細出力（後半）

[画面45-3a](#ch45-screen-verify-39-14-a)では、`Applied Group Policy Objects` の見出しに続き、個々の設定ごとに適用元 GPO と設定名が対になって出力されます。セキュリティ設定では `GPO: Default Domain Policy` の直下に `Policy: MaximumPasswordAge`・`MinimumPasswordAge`・`LockoutBadCount` などが並び、管理用テンプレートでは `Folder Id: Software\Microsoft\Windows\CurrentVersion\Policies\LAPS\...` や `Software\Policies\Microsoft\...` の項目が出力されます。[画面45-3b](#ch45-screen-verify-39-14-b)は同じ出力の後半です。複数の GPO が同じレジストリ値やポリシー項目を定義して競合している場合、`-Context` を広げて `/z` の全文を確認すると、勝った設定だけでなく下位優先度になった設定の `GPO:` 行も並べて比較できます。

<a id="ch45-observe-rsop-registry-policy-setting" name="ch45-observe-rsop-registry-policy-setting"></a>

#### 2.2.7 WMI root\rsop\computer の RSOP_RegistryPolicySetting の表示

管理用テンプレート（Registry CSE）が RSoP リポジトリに記録したレジストリ設定と優先順位（`precedence`）は、クライアント端末の WMI `root\rsop\computer` 名前空間にある `RSOP_RegistryPolicySetting` クラスに格納されています（記録の仕組みは[2.3.1節](#ch45-rsop-logging-a661d43)）。

```powershell
Get-CimInstance -Namespace root\rsop\computer -ClassName RSOP_RegistryPolicySetting -ErrorAction SilentlyContinue |
    Select-Object -First 8 registryKey,valueName,precedence |
    Format-Table -AutoSize
```

<a id="ch45-screen-verify-39-16" name="ch45-screen-verify-39-16"></a>

![画面45-4 RSOP_RegistryPolicySetting の registryKey・valueName・precedence 一覧](../images/captures/VERIFY-45-16.png)

**画面45-4**　RSOP_RegistryPolicySetting の registryKey・valueName・precedence 一覧

[画面45-4](#ch45-screen-verify-39-16)では、`RSOP_RegistryPolicySetting` の各インスタンスに `registryKey` と `valueName` が記録されています。確認できるキーの例は、`Software\Microsoft\Windows\CurrentVersion\Policies\LAPS`、`Software\Policies\Microsoft\Windows NT\Terminal Services`、`Software\Policies\Microsoft\WindowsFirewall\FirewallRules` などです。`precedence` プロパティは `1` が最終的に採用された設定（Winning GPO の値）を表し、同じキー・値名に対して競合で負けた GPO の設定がある場合は `2` 以上の数値で同じクラス内に残ります。`gpresult /z` や GPMC の Precedence 表示は、この `precedence` の値を基に競合履歴を組み立てています。

<a id="ch45-evidence-types-06a4d21" name="ch45-evidence-types-06a4d21"></a>

#### 2.2.8 実際の機能状態

端末の現在のレジストリ、auditpol、サービス設定、ファイル[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）、アプリケーションの状態は、RSoP の説明と照合する最終の確認先です。RSoP が処理時の設定を説明しても、その後にモバイルデバイス管理（MDM）やスクリプトなど、グループポリシー以外の管理手段が値を変更した、サービスがまだ再読み込みしていない、またはスクリプト内部で処理が失敗した場合は、機能状態が異なります。

したがって、RSoP だけでは、端末の現在の状態は分かりません。一方、現在の値だけを見てもどの GPO が設定したかは分かりません。GPO の保存設定・適用記録・機能状態を組み合わせると、設定の出所と現状を説明できます。

さらに詳しく：[3.3 設定値・既定値・上限の一覧](#ch45-settings-limits)

実機で確かめる：[4.2.1 端末のレジストリに届いた 2つの値（reg query）](#ch45-screen-verify-39-01-a-section)、[4.7.2 Results は GPO 適用、設定は不変](#ch45-result-mismatches-f234b4a)

<a id="ch45-rsop-logging" name="ch45-rsop-logging"></a>

### 2.3 Logging（実績）の仕組み

Logging で情報が書き込まれる場所と、ローカルおよび遠隔から読み取る経路を[図45-3](#figure-45-rsop-03)に示します。書き込むのは対象端末のポリシーの処理で、読むのは端末上のツールと、管理端末から遠隔で動くツールです。

<a id="figure-45-rsop-03" name="figure-45-rsop-03"></a>

![図45-3 Logging の情報の書き込みと読み取り](../images/45-rsop-03.png)

**図45-3**　Logging の情報の書き込みと読み取り

[図45-3](#figure-45-rsop-03)のとおり、対象端末上のポリシー処理が WMI リポジトリへ記録を書き込み、端末上では `rsop.msc` や `gpresult` がそれを読み取ります。リポジトリにはコンピューター用の `root\RSOP\Computer` とユーザー用の `root\RSOP\User` があります。管理端末の GPMC Results や `gpresult /s` も同じ WMI リポジトリを遠隔で読み取ります。端末上で直接 `gpresult` を実行する場合は遠隔の WMI 接続は不要ですが、管理端末から遠隔取得する場合は Distributed Component Object Model（DCOM）とリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）、ファイアウォールの例外、および権限が必要です。

<a id="ch45-rsop-logging-a661d43" name="ch45-rsop-logging-a661d43"></a>

#### 2.3.1 処理時に情報を作る

実際の Group Policy 処理では、Group Policy サービス（GPSvc）が対象 GPO 一覧とコンテキストを準備し、CSE が設定を適用します。対応する CSE は処理結果に関する情報を RSoP の記録へ提供します。ログ記録モードの RSoP の情報は、ポリシーの処理のときに WMI を通じて Common Information Model Object Manager（CIMOM）データベース（WMI リポジトリ、`%windir%\System32\Wbem\Repository`）に書かれ、RSoP はそこから適用された設定を報告します。[[11]](#ch45-ref-11) ただし、そこに書かれた情報をどのツールがどこまで表示するかは別の問題で、`rsop.msc` はすべての設定を表示するわけではありません（[画面45-13a](#ch45-screen-verify-39-01-a)〜[画面45-13d](#ch45-screen-verify-39-01-d)）。[[2]](#ch45-ref-2)

ユーザー側の記録は、SID などでユーザーごとに分かれています。そのため、複数の利用者がいる端末で、管理者自身がサインインして取得した結果は、目的の利用者の結果ではありません。RDS のセッションホストのように同じ端末で複数利用者の処理が並行する環境では、SID・セッション・処理時刻をそろえて対象を特定します。[[9]](#ch45-ref-9)

名前空間があっても、それが今回の処理の記録とは限りません。前回の処理の記録が残っているだけのこともあるため、記録の対象、時刻、該当処理、CSE の情報提供能力を確かめます。WMI 情報が壊れている可能性もありますが、最初から WMI リポジトリを削除・再構築するのは避けます。RSoP の記録はそのリポジトリにあるので [[11]](#ch45-ref-11)、消すと調べたい処理の記録も失われるからです。先に、ポリシー処理のエラー（[4.6節](#ch45-activity-id)）や権限・接続の問題を調べます。

ログ記録は、グループポリシーの設定「Turn off Resultant Set of Policy logging」（Computer Configuration\Administrative Templates\System\Group Policy）で止められ、止めた端末では `rsop.msc` が動きません。[[11]](#ch45-ref-11) 結果が取れない端末では、この設定も疑います。

<a id="ch45-observe-rsop-wmi" name="ch45-observe-rsop-wmi"></a>

#### 2.3.2 root\rsop の WMI 名前空間と Logging の記録の表示

ポリシー処理時に WMI へ記録される実績は、クライアント端末の `root\rsop` 名前空間（`Computer`・`User` およびユーザー SID ごとのサブ名前空間）と `RSOP_GPO`・`RSOP_RegistryPolicySetting` クラスに格納されます（一覧は[3.3節](#ch45-settings-limits)）。

```powershell
Get-CimInstance -Namespace root\rsop -ClassName __NAMESPACE |
    Select-Object Name |
    Format-Table -AutoSize
Get-CimInstance -Namespace root\rsop\user -ClassName __NAMESPACE |
    Select-Object Name |
    Format-Table -AutoSize
Get-CimInstance -Namespace root\rsop\computer -ClassName RSOP_GPO |
    Select-Object name,guidName,accessDenied,filterAllowed |
    Select-Object -First 8 |
    Format-Table -AutoSize
Get-CimInstance -Namespace root\rsop\computer -ClassName RSOP_RegistryPolicySetting |
    Select-Object registryKey,valueName,precedence |
    Select-Object -First 6 |
    Format-Table -AutoSize
```

<a id="ch45-screen-verify-39-08-a" name="ch45-screen-verify-39-08-a"></a>

![画面45-5a root\rsop および root\rsop\user の WMI 名前空間と RSOP_GPO（前半）](../images/captures/VERIFY-45-08-a.png)

**画面45-5a**　root\rsop および root\rsop\user の WMI 名前空間と RSOP_GPO（前半）

<a id="ch45-screen-verify-39-08-b" name="ch45-screen-verify-39-08-b"></a>

![画面45-5b RSOP_RegistryPolicySetting に記録された設定項目（後半）](../images/captures/VERIFY-45-08-b.png)

**画面45-5b**　RSOP_RegistryPolicySetting に記録された設定項目（後半）

[画面45-5a](#ch45-screen-verify-39-08-a)の上段では、`root\rsop` の直下に恒久的な `Computer`・`User` と、レポート取得時に作られた一時スナップショット用名前空間（`NS...`）が並んでいます。中段の `root\rsop\user` 配下にはロケール用の名前空間に加えてサインイン済みユーザーの SID（ハイフンを `_` に置換した `S_1_5_21_..._1223`、`S_1_5_21_..._1194`）ごとのサブ名前空間が作られており、端末に一度もサインインしていない利用者の記録が存在しない理由を構造から確認できます。下段の `RSOP_GPO` には、適用候補になった各 GPO について、`accessDenied`（セキュリティフィルターなどによるアクセス拒否の有無）と `filterAllowed`（WMI フィルター通過の有無）が記録されます。セキュリティフィルターで除外された末尾の行は `accessDenied : True` で、後段のフィルター評価に進まないため、`filterAllowed` も `False` です。[画面45-5b](#ch45-screen-verify-39-08-b)では、`RSOP_RegistryPolicySetting` に適用済みのレジストリ設定のキー（`Software\Microsoft\Windows\CurrentVersion\Policies\LAPS` など）と値名が格納されていることが分かります。

<a id="ch45-observe-rsop-logging-wmi" name="ch45-observe-rsop-logging-wmi"></a>

#### 2.3.3 RSoPLogging 設定と root\rsop\computer 名前空間の RSOP_GPO 記録の表示

RSoP ログ記録を止める設定（`RSoPLogging`、[3.3節](#ch45-settings-limits)）が未構成の既定状態では、ポリシー処理のたびに WMI `root\rsop\computer` 名前空間へ `RSOP_GPO` インスタンスが記録されます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System' -ErrorAction SilentlyContinue |
    Select-Object RSoPLogging |
    Format-List
Get-CimInstance -Namespace root\rsop\computer -ClassName RSOP_GPO -ErrorAction SilentlyContinue |
    Select-Object -First 8 name,filterAllowed,accessDenied |
    Format-Table -AutoSize
```

<a id="ch45-screen-verify-39-15" name="ch45-screen-verify-39-15"></a>

![画面45-6 Policies\Windows\System の RSoPLogging と root\rsop\computer\RSOP_GPO 一覧](../images/captures/VERIFY-45-15.png)

**画面45-6**　Policies\Windows\System の RSoPLogging と root\rsop\computer\RSOP_GPO 一覧

[画面45-6](#ch45-screen-verify-39-15)では、1つ目のコマンド（`RSoPLogging` の照会）が空で返っており、「Turn off Resultant Set of Policy logging」が未構成で、RSoP の記録が行われる既定状態にあることが分かります。続く2つ目のコマンドでは `root\rsop\computer` の `RSOP_GPO` が返り、`Local Group Policy` を含む適用 GPO では `filterAllowed : True`・`accessDenied : False`、セキュリティフィルターで除外された末尾の GPO では `accessDenied : True`（未評価のため `filterAllowed` も `False`）が記録されています。

| 「Turn off Resultant Set of Policy logging」の状態 | `RSoPLogging` の値 | `gpresult`・GPMC Results・`rsop.msc` の動作 |
| --- | --- | --- |
| 未構成／無効（既定・記録 ON） | 値なし（または `1`） | ポリシー更新のたびに `root\rsop` へ記録され、`gpresult` や GPMC Results で実績を取得できる |
| このポリシーを有効にした状態（記録を停止） | `0` | WMI への RSoP 記録が止まり、`gpresult` や `rsop.msc` で新しい処理実績を取得できなくなる |

<a id="ch45-rsop-logging-be402e7" name="ch45-rsop-logging-be402e7"></a>

#### 2.3.4 結果を取得する

GPMC Results は、対象端末の WMI から RSoP 情報を読み出し、HTML 形式などで表示します。そのため、名前解決、WMI の接続（WMI は DCOM と RPC を使う）、対象側のファイアウォールの WMI の例外 [[10]](#ch45-ref-10)、権限（[3.1.1節](#ch45-rsop-access-299eb16)）が必要です。対象端末から取得できない場合、Results はレポートを作れません。管理 DC に保存された GPO の設定を代わりに表示することはありません。[[1]](#ch45-ref-1) `Get-GPResultantSetOfPolicy` の出力では、`Namespace` が `\<コンピューター>\Root\Rsop\NS…` の形になります。[[5]](#ch45-ref-5)

Windows 11（ビルド 26300）で `gpresult /scope computer /h <ファイル> /f` を実行すると、`root\rsop` の下に `NS…` の名前空間が作られ、gpresult が終わるとき（約 19秒後）に消えます。gpresult を途中で強制終了すると、作られた `NS…` は消えずに残ります。取得が途中で終わると名前空間が残ることがあるので、`root\rsop` の下に並ぶ `NS…` が今回の取得のものとは限りません。残った名前空間は、その下の `Computer` と `User` の `RSOP_Session` クラスの `creationTime` で作られた時刻が分かります。

`rsop.msc` のレポートの元になるのは、端末の記録そのものではなく、取得のときに作る写し（スナップショット）です。`rsop.msc` は対象端末の Logging 用のプロバイダー（`RsopLoggingModeProvider`）の `RsopCreateSession` メソッドを呼び、記録を動的に作った一時名前空間の `root\rsop\<一時名前空間>\Computer` と `root\rsop\<一時名前空間>\User` に写してから読みます。端末の記録はポリシーの更新のたびに上書きされるので、写しを取ることで、更新で書き換わる前のデータを表示できます。写しは、不要になると `RsopDeleteSession` メソッドで消されます。記録のあるユーザーの一覧は、同じプロバイダーの `RsopEnumerateUsers` メソッドで取得します。[[17]](#ch45-ref-17) [画面45-5a](#ch45-screen-verify-39-08-a)の `NS...` と、`Get-GPResultantSetOfPolicy` の `Namespace` に出る `Root\Rsop\NS…` も、一時的に作られる名前空間の名前です。

gpresult はローカルまたはリモートの対象について RSoP 情報を出力できます。対象の端末上で gpresult を実行すれば、遠隔の WMI 接続は要りません。端末上では結果が出るのに遠隔からの取得だけが失敗するなら、ポリシーの処理は動いていて、問題は結果を取得する経路（ファイアウォール、WMI、権限）にあると判断できます。

`gpresult` では出力オプション（`/r`：要約、`/v`：優先順位1の詳細、`/z`：優先順位1以上＝競合で負けた設定を含む全詳細、`/h`：HTML 保存、`/x`：XML 保存）から1つを選んで指定します。`/h` と `/x` は同時に指定できません。既存のファイルを上書きするときは `/f` を付けます[[4]](#ch45-ref-4)。対象範囲は `/scope computer`・`/scope user`、遠隔対象は `/s`・`/user` で指定でき、`/h`・`/x` は `/u`・`/p`・`/r`・`/v`・`/z` と併用できません[[4]](#ch45-ref-4)。

実機で確かめる：[4.4 gpresult の出力と対象範囲を確認する](#ch45-gpresult)

<a id="ch45-rsop-logging-b0538ef" name="ch45-rsop-logging-b0538ef"></a>

#### 2.3.5 ローカル GPO を含む実績

実際の端末処理にはローカル GPO（ローカルコンピューターポリシーのほか、メンバー端末の管理者・非管理者向けやユーザー別のローカル GPO を含む）が関与します。ローカル GPO は AD リンク GPO より前（ローカル、サイト、ドメイン、OU の順に処理する LSDOU の L。[第42章 2.2.2節](42-core-group-policy.md#ch42-gpo-selection-3ab2f9e)）に処理されるため、ドメイン側に同じ設定がない場合などにローカル設定が結果へ残り得ます。Modeling は Local GPO を評価しないという制約があるため、Results との差を説明する際にローカル GPO が重要になります。[[1]](#ch45-ref-1)

MDM、OSConfig、アプリケーション独自の構成は、グループポリシーとは別の仕組みで設定を書き、それぞれが競合の規則を持ちます。RSoP が示すのはグループポリシーの処理の結果だけなので、ほかの仕組みが同じ値を変えていれば、RSoP と端末の状態は食い違います。グループポリシー以外の管理手段との競合の結果は RSoP に出ないため、確認する範囲を管理手段ごとに分けて読みます。端末の設定値を書き換える仕組みのうち、RSoP に記録される範囲と記録されない範囲を[図45-4](#figure-45-rsop-04)に示します。

<a id="figure-45-rsop-04" name="figure-45-rsop-04"></a>

![図45-4 端末の値を書く仕組みと RSoP が示す範囲](../images/45-rsop-04.png)

**図45-4**　端末の値を書く仕組みと RSoP が示す範囲

[図45-4](#figure-45-rsop-04)が示すように、グループポリシー以外の仕組みも含めて複数の経路が最終的に同じ端末の設定値へ書き込みます。しかし RSoP に記録されるのはドメイン GPO とローカル GPO の処理結果だけなので、MDM、OSConfig、アプリケーション独自の構成、スクリプトや手動変更が同じ値を書き換えていると、RSoP の表示と端末の実際の状態が食い違います。

<a id="ch45-observe-local-gpo-in-gpresult" name="ch45-observe-local-gpo-in-gpresult"></a>

#### 2.3.6 gpresult /v の適用結果に含まれる Local Group Policy の表示

実績を出力する `gpresult /scope computer /v` には、ドメイン GPO だけでなく `Local Group Policy` も含まれます。Modeling はローカル GPO を評価しないため（[2.4.5節](#ch45-rsop-modeling-2474aa9)）、Results と Modeling の差分を切り分ける際の基準になります。

```powershell
# 英語版 OS の見出しで抽出（日本語版 OS では '適用されたグループ ポリシー|ローカル グループ ポリシー|GPO:' などに読み替える）
gpresult /scope computer /v |
    Select-String 'Local Group Policy|GPO:' |
    Select-Object -First 14
```

<a id="ch45-screen-verify-39-13" name="ch45-screen-verify-39-13"></a>

![画面45-7 gpresult /scope computer /v における Local Group Policy とドメイン GPO の表示](../images/captures/VERIFY-45-13.png)

**画面45-7**　gpresult /scope computer /v における Local Group Policy とドメイン GPO の表示

[画面45-7](#ch45-screen-verify-39-13)では、`gpresult /scope computer /v` の抽出結果の先頭に `Local Group Policy` が現れ、その下に各設定項目の適用元を示す `GPO: Default Domain Policy` や OU リンクの GPO 名が並んでいます。実績を表す `gpresult`（Logging）は端末上のローカル GPO を評価対象に含めるため、ドメイン GPO が未構成の項目で端末の挙動が Modeling の予測と食い違うときは、`/v` や `/z` で `GPO: Local Group Policy` 由来の設定が残っていないかを確かめます。

<a id="ch45-rsop-logging-activityid" name="ch45-rsop-logging-activityid"></a>

#### 2.3.7 処理のイベントを ActivityID で追う

Group Policy サービスは、起動、ログオン、定期更新、手動更新といった 1回のポリシー処理ごとに GUID 形式の `ActivityID` を割り当てます。同じ端末上でコンピューター側とユーザー側の処理が前後して走ったり、RDS の複数セッションが並行したりしても、`Microsoft-Windows-GroupPolicy/Operational` ログを `ActivityID` で絞ることで、1回分の処理に属するイベントだけを取り出せます。[[9]](#ch45-ref-9)

1回の処理は、前処理（開始 `4000`〜`4007`、DC 探索 `5326`、ループバック判定 `5311`、適用／除外 GPO 一覧 `5312`／`5313`）、拡張ごとの CSE 処理（開始 `4016`、正常終了 `5016`、エラー終了 `7016`）、後処理（完了 `8000`〜`8007`）の順に記録されます。`5016` の監査 CSE で戻り値 `E_PENDING`（`0x8000000a`）が出るのは非同期処理を開始した仕様上の記録であり、エラーではありません。[[9]](#ch45-ref-9)[[12]](#ch45-ref-12)

取得段階で失敗した場合は、`System` ログにも原因別のイベントが記録されます。代表的な失敗イベントは次の3種類です[[9]](#ch45-ref-9)[[13]](#ch45-ref-13)。

| イベント | 失敗の内容 | エラーコード・補足 |
| --- | --- | --- |
| `1058` | GPT の `gpt.ini` を読めない | `3`＝パスなし、`5`＝アクセス拒否、`53`＝ネットワークパス不可 |
| `1006` | [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）バインドの失敗 | `5`＝アクセス拒否、`49`＝資格情報無効、`258`＝タイムアウト |
| `1129` | DC へのネットワーク接続がない | TCP 389 だけを遮断した確認で記録されたのは、`1129` ではなく DC 名取得失敗の `1054` でした |

`System` ログの失敗イベントから `ActivityID` を控えて `Operational` ログへたどると、どの段階で止まったかを切り分けられます。

<a id="ch45-observe-system-1058-1030-events" name="ch45-observe-system-1058-1030-events"></a>

#### 2.3.8 System ログの GPO 取得失敗イベント（1058・1030・1055）の表示

GPT ファイル読み取り失敗（`1058`）、GPO 設定取得失敗（`1030`）、コンピューター名解決失敗（`1055`。起動時のネットワーク未初期化でも発生し、DC 名の取得失敗は `1054`）は、クライアント端末の `System` ログに記録されます（一覧は[3.3節](#ch45-settings-limits)、代表的な失敗の読み方は[4.6.3節](#ch45-activity-id-46aba3a)、`1006`・`1058`・`1129` の確認は[第42章 3.3.1節](42-core-group-policy.md#ch42-observe-gp-1006-1058-1129-events)）。

イベントビューアー（`eventvwr.msc`）では、`Windows Logs` → `System`（Windows ログ → システム）を開き、右ペインの `Filter Current Log`（現在のログをフィルター）で Event sources（イベントソース）に `GroupPolicy`、イベント ID に `1058, 1030, 1055` を指定します。PowerShell で件数と日時を一覧したい場合は次のコマンドも併用できます。

```powershell
Get-WinEvent -FilterHashtable @{
    LogName      = 'System'
    ProviderName = 'Microsoft-Windows-GroupPolicy'
    Id           = 1058, 1030, 1055
} -MaxEvents 6 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, ProviderName -AutoSize
```

<a id="ch45-screen-verify-39-19" name="ch45-screen-verify-39-19"></a>

![画面45-8 クライアント端末の System ログにおける 1058・1030・1055 検索結果](../images/captures/VERIFY-45-19.png)

**画面45-8**　クライアント端末の System ログにおける 1058・1030・1055 検索結果

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `1058` | `System` | `Microsoft-Windows-GroupPolicy` | [SYSVOL](../GLOSSARY.md#term-sysvol) の `gpt.ini` 読み取り失敗（`ErrorCode` `3`／`5`／`53` など） | Server Message Block（SMB）通信、分散ファイルシステム（DFS）の参照、SYSVOL 共有／NTFS 権限の問題 |
| `1030` | `System` | `Microsoft-Windows-GroupPolicy` | 適用対象 GPO 設定の取得失敗 | AD DS 側の LDAP 照会・認証・接続の問題 |
| `1055` | `System` | `Microsoft-Windows-GroupPolicy` | コンピューター名の解決失敗（起動時のネットワーク未初期化を含む） | [Domain Name System](../GLOSSARY.md#term-dns)（DNS）やネットワーク接続構成の問題 |

[画面45-8](#ch45-screen-verify-39-19)では、`Id=1058,1030,1055` の検索結果が 0件で、この端末の `System` ログ保存期間内では SYSVOL 上の `gpt.ini` 読み取り失敗や AD 側の GPO 設定取得失敗が発生していない正常状態を示しています。実運用では、ほかのプロバイダーの同じ ID を除外するため、上のコード例のように `FilterHashtable` へ `ProviderName = 'Microsoft-Windows-GroupPolicy'` もあわせて指定します。もし `1058` などが返った場合は、そのイベントの XML 詳細から `ErrorCode`（`3`・`5`・`53` など）と `Correlation` の `ActivityID` を控え、[4.6.1節](#ch45-activity-id-83293d9)の手順で `GroupPolicy/Operational` ログの該当処理回と突き合わせます。

さらに詳しく：[3.1 権限とプロトコル](#ch45-rsop-access)、[3.3 設定値・既定値・上限の一覧](#ch45-settings-limits)

実機で確かめる：[4.6 ActivityID で同じ処理のイベントを確認する](#ch45-activity-id)、[4.6.5 GroupPolicy/Operational ログの ActivityId による一連の処理追跡を確認する](#ch45-observe-gp-activityid)

<a id="ch45-rsop-modeling" name="ch45-rsop-modeling"></a>

### 2.4 Planning（予測）と Group Policy Modeling

<a id="ch45-rsop-modeling-d53dfb2" name="ch45-rsop-modeling-d53dfb2"></a>

#### 2.4.1 DC 上で計算する

Modeling は DC 上のサービスが、指定したユーザー・コンピューター・管理範囲（Scope of Management：SOM、サイト・ドメイン・OU など GPO をリンクする場所）・仮定条件に基づいて GPO の結果を計算します。どの DC で計算するかは、ウィザードで「Any available domain controller running Windows 2003 or later」（最寄りの DC）か「This domain controller」（指定した DC）から選びます。対象端末へポリシーを実際に適用しません。ユーザーやコンピューターを本当に OU 移動する必要もなく、移動後の範囲を仮定できます。[[1]](#ch45-ref-1)

計算の実体は、選んだ DC の WMI にある Planning 用のプロバイダー（`RsopPlanningModeProvider`）です。管理ツールがこのプロバイダーの `RsopCreateSession` メソッドを呼ぶと、プロバイダーは指定された所在・グループ所属・WMI フィルターの真偽・サイト・低速リンク・ループバックの条件で GPO の処理を模擬します。結果は、DC の `Root\Rsop` の下に作った一時名前空間（`NS…`）の `Computer` と `User` に書き込まれます。管理ツールはその名前空間を読んでレポートを作り、不要になったデータを `RsopDeleteSession` で消します。[[17]](#ch45-ref-17)[[19]](#ch45-ref-19) Planning を実行できるのは Windows Server だけです。[[19]](#ch45-ref-19) Windows Server 2016 のサービス一覧には `RSoPProv`（表示名 Resultant Set of Policy Provider、スタートアップの種類は手動）があります。グループポリシーの適用を模擬して RSoP を計算する要求を処理するサービスです。[[20]](#ch45-ref-20)

Windows Server 2025 の DC とメンバーサーバーにも `RSoPProv`（`C:\Windows\system32\RSoPProv.exe`、スタートアップの種類は手動）があり、ふだんは停止しています。Windows 11（ビルド 26300）には、このサービスも実行ファイルもありません。DC で GPMC の COM インターフェイス（`GPMgmt.GPM` の `GetRSOP` を Planning のモードで呼び、`CreateQueryResults` で計算）から Modeling を実行すると、次の表の動作になります。

| 時点 | `RSoPProv` | DC の `root\rsop` の下 |
| --- | --- | --- |
| 実行の前 | 停止 | 今回の実行で作られる `NS…` はまだない |
| `CreateQueryResults` の直後 | 実行中（停止から開始した） | `NS…` の名前空間が作られる |
| レポートを作って `ReleaseQueryResults` を呼んだ後 | 実行中 | 作られた `NS…` が消える |
| しばらく後 | 停止 | ― |

`adprep /domainprep /gpprep` は、Windows Server 2003 SP1 以降の DC を展開する準備としてすでに実行してあるドメインでは、再実行する必要がありません。未実行のドメインでは、AD DS のインストールとは別に実行して SYSVOL 上の既存 GPO へのアクセス許可を設定します。[[14]](#ch45-ref-14) `/gpprep` は既存の GPO のファイルシステムと AD DS のアクセス許可を更新するコマンドで、未実行のドメインでは、ドメインをまたぐ Planning を使えません。[DC の昇格](../GLOSSARY.md#term-dc-promotion)時に自動で実行される adprep は、`/gpprep` を実行しません。適切な独自のアクセス許可がすでに設定されたドメインで `/gpprep` を実行すると、SYSVOL の内容がすべての DC で再複製されるためです。`/gpprep` はドメインごとに 1 回だけ実行すれば足り、OS を更新するたびに実行するものではありません。[[21]](#ch45-ref-21)

実機で確かめる：[4.3.1 Modeling の Query タブ（計算した DC と仮定した条件）](#ch45-screen-verify-39-02-a-section)

<a id="ch45-observe-replsummary-and-gpo-modtime" name="ch45-observe-replsummary-and-gpo-modtime"></a>

#### 2.4.2 repadmin /replsummary と Get-GPO の ModificationTime による DC 間複製状態の表示

DC 上で計算する Group Policy Modeling の結果や端末の実績を評価する際は、DC 間の [AD 複製](../GLOSSARY.md#term-ad-replication)状態（`repadmin /replsummary`）と各 GPO の最終更新日時（`Get-GPO` の `ModificationTime`）が前提になります（食い違いの切り分けは[4.7.1節](#ch45-result-mismatches-9647d85)、複数 DC の `GPT.INI` 比較は[第42章 2.7.2節](42-core-group-policy.md#ch42-observe-gpt-ini-across-dcs)）。

```powershell
repadmin /replsummary | Select-Object -First 14
Get-GPO -All |
    Select-Object -First 5 DisplayName,ModificationTime |
    Format-Table -AutoSize
```

<a id="ch45-screen-verify-39-18" name="ch45-screen-verify-39-18"></a>

![画面45-9 repadmin /replsummary と GPO 変更日時一覧の確認](../images/captures/VERIFY-45-18.png)

**画面45-9**　repadmin /replsummary と GPO 変更日時一覧の確認

[画面45-9](#ch45-screen-verify-39-18)の上段では `repadmin /replsummary` の集計開始時刻と `Source DSA` 表の見出しが出力され、下段の `Get-GPO -All` では各 GPO の `DisplayName` と `ModificationTime` が一覧表示されています（実運用で `Source DSA` の各行まで表示するには `Select-Object -First` を外します）。GPO を編集した直後に別の DC で Modeling を実行したり別サイトの端末で Results を取得したりすると、複製遅延により古い版で計算・処理されることがあります。レポートの収集時刻と `ModificationTime`、および `repadmin /replsummary` の `fails/total` や `largest delta` を照合することで、複製途中の過渡的な不一致を見分けられます。

<a id="ch45-rsop-modeling-538312a" name="ch45-rsop-modeling-538312a"></a>

#### 2.4.3 入力する条件

入力は、実在するユーザーとコンピューター、またはその配置先のコンテナー（OU など）です。ユーザーとコンピューターの所在は別々に指定できます。さらに、低速リンク、ループバックの Merge/Replace、サイト、ユーザーとコンピューターそれぞれのグループ所属の追加・削除、WMI フィルター条件を仮定します。[[1]](#ch45-ref-1)

これにより「ユーザーは営業 OU のまま、共有端末へログオンする」「コンピューターをサーバー OU から隔離 OU へ移す」「特定の適用グループを追加する」といった設計上の変更を計算できます。仮定した条件はレポートの Query タブに記録される（[画面45-14a](#ch45-screen-verify-39-02-a)）ので、Save Report でレポートを保存しておけば、後でどの条件の計算だったかが分かります。[[1]](#ch45-ref-1)

<a id="ch45-rsop-modeling-2c0797c" name="ch45-rsop-modeling-2c0797c"></a>

#### 2.4.4 仮定した条件と実機の違い

Modeling で指定したグループ所属・WMI 条件・低速リンクは、DC 上の計算入力として仮定される値であり、実機の状態を変更したり測定したりするものではありません。グループ所属を仮定しても実際のログオントークンは変わらず、WMI 条件や低速リンクも端末のプロバイダーや VPN・無線回線で実測した結果とは別物として扱います。

Modeling は、DC にあるディレクトリと GPO の情報から計算します。そのため、端末やネットワークで起きること、つまり SMB で GPT を読めるか、端末に CSE があるか、スクリプトが動くか、アプリケーションが互換かといった点は入力に含まれず、完全には再現されません。GPT のファイルの破損や、スクリプト本体で起きる個々のエラーも同様です。このような差は、計算の誤りから生じるのではなく、計算の入力と Modeling が計算に使う範囲から生じます。Modeling の計算に含まれる入力と、含まれない要素の違いを[図45-5](#figure-45-rsop-05)に示します。

<a id="figure-45-rsop-05" name="figure-45-rsop-05"></a>

![図45-5 Modeling の計算に使うものと使わないもの](../images/45-rsop-05.png)

**図45-5**　Modeling の計算に使うものと使わないもの

[図45-5](#figure-45-rsop-05)のとおり、Modeling は管理者が指定した仮定の条件を選択した DC へ渡し、その DC が持つディレクトリと GPO の情報から予測レポートを計算します。一方、ローカル GPO、SMB による GPT の読み取り、端末上の CSE、スクリプトの実行結果、実機の過去の状態、アプリケーションの互換性といった端末・ネットワーク側の要素はこの計算に含まれないため、予測には反映されません。

<a id="ch45-rsop-modeling-2474aa9" name="ch45-rsop-modeling-2474aa9"></a>

#### 2.4.5 Modeling が評価しないローカル GPO

Group Policy Modeling は Local GPO を評価しません。[[1]](#ch45-ref-1) ローカルに残るセキュリティ設定やレジストリ設定が実機結果へ影響する場合、モデルと Results に差が出ます。

ローカル GPO はドメインの GPO より前に処理され、ドメインの GPO が同じ設定を定義しない限り、その値が残ります。Modeling は Local GPO を評価しない [[1]](#ch45-ref-1) ので、ローカル GPO を長く使ってきた端末ほど、Modeling と Results が食い違いやすいです。ドメイン GPO が定義していない項目や、解除後も端末に残る設定は、端末の過去の状態に左右されます。そのため、テスト用の新規端末と、長く稼働した本番端末とでは、同じ GPO でも結果が違うことがあります。ローカル設定が、上位の GPO にすべて上書きされるとは限りません。

<a id="ch45-rsop-modeling-f384fcd" name="ch45-rsop-modeling-f384fcd"></a>

#### 2.4.6 対応しない拡張と設定

Planning が結果を計算するには、各拡張がシミュレーション情報を提供する必要があります。Planning のデータは、Group Policy Data Access Service（GPDAS）が CSE の読み込みを模擬したあとに呼ぶ、各 CSE のコールバック関数 `GenerateGroupPolicy` が作ります。CSE はこの関数を、`HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\<CSE の GUID>` の値 `GenerateGroupPolicy`（`REG_SZ`、関数名）として登録します。[[18]](#ch45-ref-18) この関数は CSE が必要に応じて実装するもので、実装のない CSE の設定分野は、Planning のデータが得られない場合があります。

`GenerateGroupPolicy` を持つ CSE の数は、Windows Server 2025 の DC と Windows 11（ビルド 26300）で同じ 31 個でした。`GPExtensions` に載っている CSE の総数は、DC が 58 個、Windows 11 が 57 個です。[Folder Redirection](../GLOSSARY.md#term-folder-redirection)、Software Installation、Scripts、Security、Wireless Group Policy、802.3 Group Policy、Preferences の各 CSE は `GenerateGroupPolicy` を持ちます。持たない CSE には、Microsoft Disk Quota、QoS Packet Scheduler、Microsoft [Offline Files](../GLOSSARY.md#term-offline-files)、Work Folders などがあります。Windows Search、Delivery Optimization、Start Layout の CSE も持ちません。DC にだけある Quick Machine Recovery の CSE も持ちません。Registry の CSE（`{35378EAC-…}`）のサブキーには値が 1つもありません（[第42章 2.6.2節](42-core-group-policy.md#ch42-observe-cse-gpsvc)）。

第三者 CSE や新しい設定分野が、必ず完全なモデルを提供するとは限りません。そのため、Modeling の結果に空欄や項目不足があっても、未構成と決めつけず、その拡張が RSoP に対応しているかを確かめます。また、計算できた設定でも、実機で反映されるタイミングは計算からは分からないので、別に検証します。

さらに詳しく：[3.1 権限とプロトコル](#ch45-rsop-access)、[3.2 Windows Server 2025 での状態と歴史的背景](#ch45-version-history)

実機で確かめる：[4.3 OU の変更を仮定した結果と端末の実績を確認する](#ch45-observe-rsop-modeling)

<a id="ch45-deployment-checks" name="ch45-deployment-checks"></a>

### 2.5 展開前の試験と回帰の確認

展開前には、代表的なユーザー OU とコンピューター OU、OS、サイト、グループ、低速リンク、ループバックの組合せを Modeling で確かめます。GPO 数や同名設定の有無だけでなく、Winning GPO、除外される GPO、Modeling が評価しない拡張も見ます。Modeling の仮定は Query タブに残るため、レポートを保存すればそのまま試験記録になります（[2.4.3節](#ch45-rsop-modeling-538312a)）。

Modeling は実機の過去状態や接続を反映しないので、次に試験 OU で実機の Results を取得します。新規端末と既存端末、一般利用者と特権管理者、オンラインと VPN など、過去状態と接続条件の差があるケースを検査します。セキュリティ設定やスクリプトは、GPO を解除した後も状態が残ることがあるため、解除後の状態も試験します。

結果の比較には、レポートの対象と時刻をそろえます。ずれていると、差の原因が設定の変更なのか、比べ方のずれなのかを区別できないからです。差の原因は、GPO 設定の変更、リンク・フィルターの変更、端末側の処理、機能状態の4種類に分けます。HTML の表示名や順序が変わっただけでは、機能の差とは言えません。ADMX を更新すると設定の表示名や並びが変わることがありますが、端末に届く値は [Registry.pol](../GLOSSARY.md#term-registry-pol) の中身で決まる（[第46章 2.1節](46-administrative-templates.md#ch46-template-purpose)）ので、ADMX 更新に伴う名前の変化と、Registry.pol の値の変化を別に扱います。

回帰試験では、対象の端末で GPO が拒否されていないことに加えて、対象外の利用者や端末に適用されていないことも確かめます。ユーザー限定 GPO の Read を回復するとき、誤って広い Apply を与えると、意図しない利用者にも適用されてしまいます。そのため、GPMC の Delegation タブと Security Filtering で、与えた権限を確かめます。

さらに詳しく：[3.1 権限とプロトコル](#ch45-rsop-access)、[第43章 2.4 操作ごとに必要な権限](43-gpmc.md#ch43-management-rights)、[第43章 2.8 Results と Modeling の使い分け](43-gpmc.md#ch43-results-modeling)

実機で確かめる：[4.5 GPMC のレポートで適用結果を確認する](#ch45-gpmc-reports)、[4.7 適用結果が食い違った箇所を確認する](#ch45-result-mismatches)

<a id="ch45-observations" name="ch45-observations"></a>

### 2.6 状態の確認に使う値とコマンド

RSoP と処理イベントを組み合わせて原因を切り分ける際は、適用・除外の一覧、処理時刻と CSE 状態、`Winning GPO`、`ActivityID` の 4つを対応するレポートやログで確認します。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| Applied GPOs／Denied GPOs と Reason Denied | 対象の処理で選ばれた GPO と除外理由を確認できます。| `gpresult` の HTML レポート（[画面45-15c](#ch45-screen-verify-39-03-c)）、`RSOP_GPO` | [2.2.3節](#ch45-evidence-types-855f6f6)、[4.4.1節](#ch45-gpresult-0931e84) |
| 前回の処理時刻と CSE ごとの状態 | いつ、どの拡張を処理した記録かを、端末上の現象と照合できます。| GPMC の Group Policy Results の `Summary` タブ（[画面45-17a](#ch45-screen-verify-39-05-a)） | [4.5.1節](#ch45-gpmc-reports-a614b46)、[4.5節](#ch45-gpmc-reports) |
| Winning GPO | 同じ項目に複数の設定があるとき、設定の優先順位で選ばれた GPO を示します。| GPMC の Results レポート、`gpresult /z`、`RSOP_RegistryPolicySetting` | [2.2.5節](#ch45-evidence-types-29782ef)、[4.5.3節](#ch45-gpmc-reports-b6ef141) |
| ActivityID | 前処理から拡張の処理終了まで、同じ実行回に属するイベントを絞り込めます。| `GroupPolicy/Operational` ログ（[画面45-19c](#ch45-screen-verify-39-07-a)、[画面45-19a](#ch45-screen-verify-39-07-b)） | [2.3.7節](#ch45-rsop-logging-activityid)、[4.6.1節](#ch45-activity-id-83293d9) |

<a id="ch45-details" name="ch45-details"></a>

## 3. 詳細：RSoP の権限・通信・設定値

<a id="ch45-rsop-access" name="ch45-rsop-access"></a>

### 3.1 権限とプロトコル

前提：[2.3 Logging（実績）の仕組み](#ch45-rsop-logging)、[2.4 Planning（予測）と Group Policy Modeling](#ch45-rsop-modeling)

RSoP の遠隔取得と Modeling は、通常の GPO 適用とは別の拡張権利と WMI／RPC／DCOM 経路を必要とします。

<a id="ch45-rsop-access-299eb16" name="ch45-rsop-access-299eb16"></a>

#### 3.1.1 読み取りの前提

GPO に保存された設定の読み取り、ディレクトリ階層の参照、対象端末の Results、DC 側の Modeling は異なる権限です。GPO を編集できても全端末の RSoP を参照できるとは限らず、RSoP を参照できても GPO 編集権限を得るわけではありません。[[1]](#ch45-ref-1)

Modeling には、対象のオブジェクトを含むドメインまたは OU に対する Perform Group Policy Modeling analyses の権限が必要です。Results を遠隔で取得するには、ユーザーまたはコンピューターを含むドメインや OU に対する `Remotely access Group Policy Results data` 権限（GPMC の Delegation タブで付与）があるか、対象コンピューターのローカル `Administrators` のメンバーである必要があります。いずれの場合も、対象コンピューターへのネットワーク接続に加えて、ディレクトリと GPO の読み取り権限（Read）が前提になります。[[1]](#ch45-ref-1) どの処理で拒否されたかによって、足すべき権限は変わります。足す権限は、構成[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）に定義された `Generate-RSoP-Planning` または `Generate-RSoP-Logging` の拡張権利です[[16]](#ch45-ref-16)。権限を広く与えると、ほかの OU の利用者の記録まで読めてしまいます。そのため、権限を広げる前に、どの処理段階の拒否かを確かめます。

<a id="ch45-observe-rsop-extended-rights" name="ch45-observe-rsop-extended-rights"></a>

#### 3.1.2 構成 NC の Generate-RSoP-Planning および Generate-RSoP-Logging 拡張権利の表示

Group Policy Modeling と Group Policy Results の委任に必要な2つの拡張権利（`Generate-RSoP-Planning`・`Generate-RSoP-Logging`、[3.3節](#ch45-settings-limits)）は、構成名前付けコンテキストの `CN=Extended-Rights` 配下に別々の `rightsGuid` として定義されています。

```powershell
Import-Module ActiveDirectory
Get-ADObject -SearchBase "CN=Extended-Rights,$((Get-ADRootDSE).configurationNamingContext)" `
    -LDAPFilter '(|(name=Generate-RSoP-Planning)(name=Generate-RSoP-Logging))' `
    -Properties displayName,rightsGuid |
    Format-Table Name,displayName,rightsGuid -AutoSize
```

<a id="ch45-screen-verify-39-17" name="ch45-screen-verify-39-17"></a>

![画面45-10 CN=Extended-Rights 配下の RSoP 計画・ログ読み取り拡張権利 GUID](../images/captures/VERIFY-45-17.png)

**画面45-10**　CN=Extended-Rights 配下の RSoP 計画・ログ読み取り拡張権利 GUID

[画面45-10](#ch45-screen-verify-39-17)では、2つの拡張権利が別々に定義されていることを確認できます。Results 用は `Generate-RSoP-Logging`（表示名 `Generate Resultant Set of Policy (Logging)`、`rightsGuid : b7b1b3de-ab09-4242-9e30-9980e5d322f7`）です。Modeling 用は `Generate-RSoP-Planning`（表示名 `Generate Resultant Set of Policy (Planning)`、`rightsGuid : b7b1b3dd-ab09-4242-9e30-9980e5d322f7`）です。GPMC でドメインや OU の Delegation タブから「Remotely access Group Policy Results data」や「Perform Group Policy Modeling analyses」を委任できます。委任を行うと、対象の[随意アクセス制御リスト](../GLOSSARY.md#term-dacl)（DACL）にこれらの `rightsGuid` を持つ[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）が付きます。2つの権利が独立しているため、予測計算だけを許可して端末の実績読み取りは許可しないといった最小権限の委任が可能です。

<a id="ch45-rsop-access-09c08c9" name="ch45-rsop-access-09c08c9"></a>

#### 3.1.3 通信を分ける

GPO 適用では LDAP による GPC とリンクの参照、SMB による GPT の読み取りが主な経路です。リモート RSoP 取得・Modeling では WMI/RPC/DCOM が関与します。WMI は DCOM と RPC を使うため、対象側のファイアウォールに WMI の例外（規則のグループ「Windows Management Instrumentation (WMI)」）が必要で [[10]](#ch45-ref-10)、gpresult で遠隔の対象を調べるときも、ファイアウォールの受信の規則が要ります。[[4]](#ch45-ref-4) TCP 135 は RPC の[エンドポイントマッパー](../GLOSSARY.md#term-endpoint-mapper)（EPM）で、実際の通信は動的ポートで行われます（[第8章 2.2節](08-rpc.md#ch08-endpoint-binding)、[2.7節](08-rpc.md#ch08-firewall-ports)）。LDAP 389 と SMB 445 が通っていても、WMI の通信が通らなければ、遠隔の Results は取得できません。[[10]](#ch45-ref-10)[[4]](#ch45-ref-4) 管理端末、対象端末、DC の三者の間で使われる通信プロトコルを[図45-6](#figure-45-rsop-06)に示します。

<a id="figure-45-rsop-06" name="figure-45-rsop-06"></a>

![図45-6 RSoP の取得に使う通信の経路](../images/45-rsop-06.png)

**図45-6**　RSoP の取得に使う通信の経路

[図45-6](#figure-45-rsop-06)のように、対象端末は DC から GPC とリンクを LDAP で、GPT を SMB で読み取って GPO を適用します。一方、管理端末が対象端末から Results を取得するときと、DC の Modeling を使うときには WMI が関与します。WMI は DCOM と RPC を使用し、TCP 135 の RPC エンドポイントマッパーを経由したうえで実際の通信を動的ポートで行います。

名前解決と認証も必要です。対象端末の完全修飾ドメイン名（FQDN）、管理 DC、使用資格情報、ファイアウォールのプロファイルを確かめてください。結果取得のために全 RPC 範囲をインターネットへ公開すると攻撃面が広がるので、管理ネットワークを使い、適切な制限をかけます。

<a id="ch45-observe-wmi-firewall-rules" name="ch45-observe-wmi-firewall-rules"></a>

#### 3.1.4 遠隔 WMI／RSoP 取得に必要な Windows Management Instrumentation ファイアウォール規則の表示

管理端末から `gpresult /s` や GPMC の Group Policy Results で遠隔取得される側の端末では、`Windows Management Instrumentation (WMI)` グループの受信ファイアウォール規則が既定で無効になっています（遠隔取得の手順は[2.3.4節](#ch45-rsop-logging-be402e7)、一覧は[3.3節](#ch45-settings-limits)）。

```powershell
Get-NetFirewallRule -DisplayGroup '*Windows Management Instrumentation*' -ErrorAction SilentlyContinue |
    Select-Object Name,DisplayName,Enabled,Direction |
    Format-Table -AutoSize
```

<a id="ch45-screen-verify-39-21" name="ch45-screen-verify-39-21"></a>

![画面45-11 Get-NetFirewallRule による WMI 関連受信・送信ファイアウォール規則一覧](../images/captures/VERIFY-45-21.png)

**画面45-11**　Get-NetFirewallRule による WMI 関連受信・送信ファイアウォール規則一覧

[画面45-11](#ch45-screen-verify-39-21)では、WMI グループに属する受信規則（`WMI-ASYNC-In-TCP`、`WMI-WINMGMT-In-TCP`、`WMI-RPCSS-In-TCP`）と送信規則（`WMI-WINMGMT-Out-TCP`）のすべてで `Enabled` 列が `False`（既定の無効状態）になっています。この規則の OFF／ON による動作差は次のとおりです。

| WMI 受信ファイアウォール規則の状態 | ローカル実行（端末上で `gpresult /r`） | 管理端末からの遠隔取得（`gpresult /s` / GPMC Results） |
| --- | --- | --- |
| 無効（`Enabled : False`・既定） | 正常に取得できる | `RPC server is unavailable` などで**失敗する** |
| 有効（`Enabled : True`・管理ネットワーク向け許可） | 正常に取得できる | DCOM/RPC 経由で対象端末の `root\rsop` を**遠隔取得できる** |

試験環境で遠隔取得を試すときは、対象のドメインプロファイルに限定して WMI 受信規則を有効化し、確認後は無効へ戻してください。

<a id="ch45-rsop-access-cc88e1a" name="ch45-rsop-access-cc88e1a"></a>

#### 3.1.5 情報の機密性

RSoP にはユーザー SID、グループ、OU、共有パス、ポリシー名、設定詳細、対象端末情報などが含まれ得ます。HTML や XML は、一般公開の共有へ保存してはいけません。利用者の処理記録は個人と構成の両方の情報になるため、取得目的、アクセス権、保存期間を定めます。

`/p` 引数にパスワードを直接書く書式もありますが、運用では使いません。コマンドラインに書いたパスワードは、履歴、プロセスの監査、収集ログに残るおそれがあるためです。`/p` を省略すると gpresult がパスワードを尋ねます。[[4]](#ch45-ref-4) 既存の認証コンテキストと適切な委任、必要な昇格を使います。なお `/u`・`/p` は `/h`・`/x` と組み合わせられません。[[4]](#ch45-ref-4)

<a id="ch45-version-history" name="ch45-version-history"></a>

### 3.2 Windows Server 2025 での状態と歴史的背景

前提：[2.1 RSoP が説明するもの](#ch45-rsop-purpose)、[2.3 Logging（実績）の仕組み](#ch45-rsop-logging)、[2.4 Planning（予測）と Group Policy Modeling](#ch45-rsop-modeling)

RSoP は GPO の競合や適用の理由を調べる手がかりです。[[1]](#ch45-ref-1) Windows Vista SP1 以降の `rsop.msc` は、すべての設定を表示するわけではありません（[2.1節](#ch45-rsop-purpose)）。[[2]](#ch45-ref-2) Windows Server 2025 でも、`gpresult` や GPMC の Results で処理結果を取得し、拡張のログと端末の実効状態を照合します。Operational ログだけで切り分けられない場合は、`HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Diagnostics` の `GPSvcDebugLevel`（`REG_DWORD`）に `0x30002` を設定します。これにより `%windir%\debug\usermode\gpsvc.log` に Group Policy Client サービスの詳細トレースを記録できます[[9]](#ch45-ref-9)。この詳細ログは、旧 OS の `Userenv.log` に代わるものです。採取後は値とログを削除します。

Planning は実際に適用せず、Local GPO もモデル化しません。スクリプトの中のコードが行う処理、第三者 CSE、グループポリシー以外の管理手段との競合も、計算には入りません。Windows Server 2025 の新しい機能の設定は、どの CSE が処理し RSoP に情報を出すかが機能ごとに違います。RSoP に出ない設定は、その機能の状態やログで確かめます。

Windows Server 2016/2019/2022/2025 と Windows クライアントの差を評価する際は、OS のバージョンと更新、管理定義、CSE、接続条件、処理契機のどれか 1つが違うだけで、同じ GPO の結果が変わることがあります。[高度な監査](../GLOSSARY.md#term-advanced-audit-policy)の結果は、`Microsoft-Windows-Security-Audit-Configuration-Client/Operational` ログと `auditpol` で確かめます。スクリプトは、実行のイベントと、スクリプト内部の結果で確かめます。

<a id="ch45-observe-gpsvc-debug-level-log" name="ch45-observe-gpsvc-debug-level-log"></a>

#### 3.2.1 GPSvcDebugLevel 設定と C:\Windows\debug\usermode\gpsvc.log の有無の表示

Group Policy Client サービスの詳細デバッグログ（[4.6.4節](#ch45-activity-id-3d1a869)）を有効化する `GPSvcDebugLevel` レジストリ値と `C:\Windows\debug\usermode\gpsvc.log` は、既定ではどちらも存在しません（一覧は[3.3節](#ch45-settings-limits)）。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Diagnostics' -ErrorAction SilentlyContinue |
    Select-Object GPSvcDebugLevel |
    Format-List
Test-Path 'C:\Windows\debug\usermode\gpsvc.log'
```

<a id="ch45-screen-verify-39-20" name="ch45-screen-verify-39-20"></a>

![画面45-12 Diagnostics\GPSvcDebugLevel と gpsvc.log ファイル存在確認](../images/captures/VERIFY-45-20.png)

**画面45-12**　Diagnostics\GPSvcDebugLevel と gpsvc.log ファイル存在確認

[画面45-12](#ch45-screen-verify-39-20)では、`Diagnostics` キーの照会結果が空（`GPSvcDebugLevel` 未設定）であり、`gpsvc.log` に対する `Test-Path` も `False` となっています。`GPSvcDebugLevel` の OFF／ON による違いは次のとおりです。

| `GPSvcDebugLevel` の状態 | `gpsvc.log` の出力 | 運用上の扱い |
| --- | --- | --- |
| 未設定（既定・OFF） | 出力されない（`Test-Path` は `False`） | 通常運用はこちらを維持し、`GroupPolicy/Operational` ログで調査する |
| `0x30002`（詳細ログ ON） | `%windir%\debug\usermode\gpsvc.log` に詳細トレースが出力される | 高度な切り分け時のみ一時有効化し、採取後はレジストリ値とログファイルを削除して戻す |

<a id="ch45-settings-limits" name="ch45-settings-limits"></a>

### 3.3 設定値・既定値・上限の一覧

前提：[2.3 Logging（実績）の仕組み](#ch45-rsop-logging)、[3.1 権限とプロトコル](#ch45-rsop-access)

RSoP の記録先、構成 NC に定義された遠隔取得の権限と通信条件、コマンド引数、主要イベント ID を次の表にまとめます[[1]](#ch45-ref-1)[[4]](#ch45-ref-4)[[9]](#ch45-ref-9)[[10]](#ch45-ref-10)[[11]](#ch45-ref-11)[[12]](#ch45-ref-12)[[13]](#ch45-ref-13)[[15]](#ch45-ref-15)[[16]](#ch45-ref-16)[[22]](#ch45-ref-22)。

| 項目・設定 | 値・設定先と適用条件 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| RSoP（Logging）の WMI 名前空間 | コンピューター側は `root\rsop\computer`、ユーザー側は `root\rsop\user\<ハイフンを _ に置換したユーザーSID>`（例：`S_1_5_21_...`。WMI リポジトリ `%windir%\System32\Wbem\Repository`）[[5]](#ch45-ref-5)[[11]](#ch45-ref-11) | [2.3.1 処理時に情報を作る](#ch45-rsop-logging-a661d43) | [2.3.2節](#ch45-observe-rsop-wmi) |
| RSoP ログ記録の停止（`RSoPLogging`） | `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` の `RSoPLogging`（`REG_DWORD`）。コンピューターの構成（`GroupPolicy.admx` の System\Group Policy）だけにある設定[[22]](#ch45-ref-22)。`Turn off Resultant Set of Policy logging`（資料[[11]](#ch45-ref-11)の表記は `Turn off RSoP logging`）有効時は `0` で記録停止、無効時は `1`、未構成時は値なしで記録有効[[11]](#ch45-ref-11)[[15]](#ch45-ref-15) | [2.3.1 処理時に情報を作る](#ch45-rsop-logging-a661d43) | [2.3.3節](#ch45-observe-rsop-logging-wmi) |
| RSoP の委任に使う拡張権利 | Results 遠隔読み取りは `Generate-RSoP-Logging`（`b7b1b3de-ab09-4242-9e30-9980e5d322f7`）、Modeling 実行は `Generate-RSoP-Planning`（`b7b1b3dd-ab09-4242-9e30-9980e5d322f7`）[[1]](#ch45-ref-1)[[16]](#ch45-ref-16) | [3.1.1 読み取りの前提](#ch45-rsop-access-299eb16) | [3.1.2節](#ch45-observe-rsop-extended-rights) |
| 遠隔 RSoP 取得・Modeling の通信ポートと規則 | RPC EPM（TCP `135`）＋動的 RPC ポート（既定 `49152–65535`）。対象側の受信ファイアウォール規則グループ `Windows Management Instrumentation (WMI)` の有効化が必要[[4]](#ch45-ref-4)[[10]](#ch45-ref-10) | [3.1.3 通信を分ける](#ch45-rsop-access-09c08c9) | [3.1.4節](#ch45-observe-wmi-firewall-rules) |
| `gpresult` の詳細度と排他条件 | 出力オプション（`/r`：要約、`/v`：優先順位1の詳細、`/z`：競合で負けた設定を含む全詳細、`/h`：HTML 保存、`/x`：XML 保存）は1つだけ指定（`/h` と `/x` も排他）。`/h`・`/x`（既存ファイル上書きは `/f`）は `/u`・`/p`・`/r`・`/v`・`/z` と併用不可（`/s`・`/user`・`/scope` は指定可）[[4]](#ch45-ref-4) | [2.3.4 結果を取得する](#ch45-rsop-logging-be402e7)、[3.1.5 情報の機密性](#ch45-rsop-access-cc88e1a) | [4.4.1節](#ch45-gpresult-0931e84)、[2.2.6節](#ch45-observe-gpresult-z-precedence) |
| `GroupPolicy/Operational` の主要イベント ID | `4000`〜`4007`（処理開始。手動更新は `4004`）、`5312`／`5313`（適用／除外一覧）、`4016`／`5016`／`7016`（CSE 開始／正常終了／失敗。Audit CSE の `0x8000000a`＝`E_PENDING` は非同期開始の正常値）、`8000`〜`8007`（処理完了。手動更新は `8004`）[[9]](#ch45-ref-9)[[12]](#ch45-ref-12) | [2.3.7 処理のイベントを ActivityID で追う](#ch45-rsop-logging-activityid) | [4.6.1節](#ch45-activity-id-83293d9)、[4.6.2節](#ch45-activity-id-9800c2e)、[4.6.5節](#ch45-observe-gp-activityid) |
| `System` ログの代表的な GPO 取得失敗イベント | `1058`（`gpt.ini` 読み取り失敗：エラーコード `3`＝パスなし、`5`＝アクセス拒否、`53`＝ネットワークパス不可）、`1006`（[LDAP バインド](../GLOSSARY.md#term-ldap-bind)失敗：`5`＝拒否、`49`＝資格情報無効、`258`＝タイムアウト）、`1129`（DC へのネットワーク接続不可）。ほか `1030`（GPO 設定取得失敗）、`1054`（DC 名取得失敗）、`1055`（コンピューター名解決・起動時ネットワーク未初期化による失敗）[[9]](#ch45-ref-9)[[13]](#ch45-ref-13) | [2.3.7 処理のイベントを ActivityID で追う](#ch45-rsop-logging-activityid) | [4.6.3節](#ch45-activity-id-46aba3a)、[2.3.8節](#ch45-observe-system-1058-1030-events) |
| GPSvc 詳細デバッグログ | `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Diagnostics` の `GPSvcDebugLevel`（`REG_DWORD`、診断有効化時は `0x30002`）。出力先は `%windir%\debug\usermode\gpsvc.log`（調査後は削除）[[9]](#ch45-ref-9) | [3.2 Windows Server 2025 での状態と歴史的背景](#ch45-version-history) | [4.6.4節](#ch45-activity-id-3d1a869)、[3.2.1節](#ch45-observe-gpsvc-debug-level-log) |

<a id="ch45-hands-on" name="ch45-hands-on"></a>

## 4. 実機で確かめる：RSoP レポートとイベントの動作

<a id="ch45-ho-tools" name="ch45-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、GPMC（`gpmc.msc`）、`rsop.msc`、`gpresult`、イベントビューアー、PowerShell の GroupPolicy モジュールです。GPO リンク・継承・フィルターの変更には Domain Admins 相当の権限、GPMC の Modeling には Modeling の委任を受けた権限（または Domain Admins 相当の権限）、端末での `gpresult /scope computer` や `GPSvcDebugLevel` の変更にはローカル Administrators 権限が必要です。複数の機能にまたがる症状は、[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)および[第70章 3.7節](70-troubleshooting-diagnostics.md#ch70-group-policy-triage)で、症状から確認先を引けます。

試験用オブジェクト・一時ファイルと、状態を変える操作の影響・戻し方を次の表にまとめます。

| 試験用オブジェクト・一時ファイル | 種類 | 作成・使用する節 | 片付ける節 |
|---|---|---|---|
| `Pilot Settings`・`Client Baseline`・`Server Baseline`・`Tokyo Event Log`・`Workstation Event Log` | 例示・試験用 GPO（画面確認用） | [4.2節](#ch45-observe-rsop-purpose)〜[4.5節](#ch45-gpmc-reports) | 各確認後にリンク解除・`Remove-GPO` で削除 |
| `OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com` とその下の `OU=Tokyo`、`OU=Workstations,OU=Tokyo` | 試験用 OU（GPO のリンク先。試験用クライアント端末の移動先） | 4.1節 | 4.7節の終わりで端末を元の OU へ戻してから、OU ごと削除 |
| `OU=Servers,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com` | 試験用 OU（`Server Baseline` のリンク先） | [4.3節](#ch45-observe-rsop-modeling) | 4.3節の確認後に誤削除の保護を外して `Remove-ADOrganizationalUnit` で削除 |
| `.\gpresult.html`・`.\result.html`・`.\result.xml`・`.\gpo-source.html` | 一時レポートファイル | [4.4.1節](#ch45-gpresult-0931e84)・[4.4.3節](#ch45-gpresult-92d960e)・[4.5.4節](#ch45-gpmc-reports-398edfe)・[4.7.1節](#ch45-result-mismatches-9647d85) | 各確認後に `Remove-Item` で削除 |

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 適用権限・GPO リンク・強制（Enforced）・継承ブロックの変更（[4.4節](#ch45-gpresult)〜[4.5節](#ch45-gpmc-reports)） | 対象ユーザーやコンピューターが変わり、意図しない設定も適用されることがあります。| 変更前のフィルター、各リンク、強制と順序を記録します。試験後に `Set-GPInheritance -IsBlocked No`・`Set-GPLink -Enforced No`・試験用 GPO リンク解除で元へ戻し、`gpresult` で適用・拒否の理由を確認します。|
| `GPSvcDebugLevel` の変更（[4.6.4節](#ch45-activity-id-3d1a869)） | 対象端末の詳細デバッグログの出力先（`gpsvc.log`）が有効になります。| 調査後に `GPSvcDebugLevel` の値と `gpsvc.log` を削除してください。|
| `gpresult /h`・`Get-GPResultantSetOfPolicy -Path` によるレポート出力（[4.4節](#ch45-gpresult)） | 指定先に HTML／XML ファイルが作成されます（利用者の SID やポリシー情報を含みます）。| 確認が終わったら不要なレポートファイルを削除します。|

試験用の OU は、`OU=Tests` の下の `OU=RSoP-Test` にまとめて作ります。以降の `OU=Tokyo`、`OU=Workstations,OU=Tokyo`、`OU=Servers,OU=Tokyo` は、すべて `OU=RSoP-Test,OU=Tests` の下の OU です。コード中の `DC=ad,DC=example,DC=com` と `ad.example.com` は例示で、実際は自分のドメインの [DN](../GLOSSARY.md#term-dn)（`<ドメインの DN>`）と DNS 名に置き換えます。GPO のリンク先は、この試験用の OU だけにします。試験用 GPO は、使う節の直前で作ってリンクし、その節の終わりでリンクを外して削除します。

```powershell
# ドメインコントローラーまたは管理端末：試験用 OU を作成し、試験用クライアント端末を移動する例
$dn = 'DC=ad,DC=example,DC=com'   # <ドメインの DN> に置き換える
if (-not (Get-ADOrganizationalUnit -SearchBase $dn -SearchScope OneLevel -Filter "Name -eq 'Tests'")) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $dn -ProtectedFromAccidentalDeletion $false
}
New-ADOrganizationalUnit -Name 'RSoP-Test' -Path "OU=Tests,$dn" -ProtectedFromAccidentalDeletion $false
New-ADOrganizationalUnit -Name 'Tokyo' -Path "OU=RSoP-Test,OU=Tests,$dn" -ProtectedFromAccidentalDeletion $false
New-ADOrganizationalUnit -Name 'Workstations' -Path "OU=Tokyo,OU=RSoP-Test,OU=Tests,$dn" -ProtectedFromAccidentalDeletion $false

# 移動前の OU の DN を控えてから、試験用クライアント端末を移動する
(Get-ADComputer client01).DistinguishedName
Get-ADComputer client01 | Move-ADObject -TargetPath "OU=Workstations,OU=Tokyo,OU=RSoP-Test,OU=Tests,$dn"
```

試験用 OU は、4.7節の終わりで、端末を元の OU へ戻してから OU ごと削除します。

<a id="ch45-observe-rsop-purpose" name="ch45-observe-rsop-purpose"></a>

### 4.2 rsop.msc と gpresult の表示範囲を確認する

端末では値が設定されていても、`rsop.msc` に表示されない項目があります。RSoP の表示範囲（[2.1節](#ch45-rsop-purpose)）を、端末のレジストリと `gpresult` のレポートを使って確かめます。

<a id="ch45-screen-verify-39-01-a-section" name="ch45-screen-verify-39-01-a-section"></a>

#### 4.2.1 端末のレジストリに届いた 2つの値（reg query）

Microsoft 管理コンソール（MMC）の RSoP スナップイン（`rsop.msc`）には制約があります。Windows Vista SP1 以降、`rsop.msc` はすべてのグループポリシー設定を表示するわけではなく、適用された設定を漏れなく確かめるには `gpresult` を使う必要があります。[[2]](#ch45-ref-2) この点は Windows Server 2025 でも同じで、`rsop.msc` に項目が見えないことは、その設定が適用されていない証拠になりません（[画面45-13a](#ch45-screen-verify-39-01-a)〜[画面45-13d](#ch45-screen-verify-39-01-d)）。`rsop.msc` だけで判断せず、gpresult または GPMC の Results、`Microsoft-Windows-GroupPolicy/Operational` のログ、その機能自身の状態を併用します。

ドメインコントローラーまたは管理端末で、試験用クライアント端末を置いた試験用 OU（例：`OU=Workstations,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com`）に試験用 GPO `Client Baseline` を作成・リンクし、管理用テンプレートの `MaxSize`（`20480`）と基本設定のレジストリ項目 `Flag`（`1`）を設定します。

```powershell
# ドメインコントローラーまたは管理端末：試験用 GPO に管理用テンプレートと基本設定の 2 項目を構成してリンクする例
$targetOu = 'OU=Workstations,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com'
New-GPO -Name 'Client Baseline' -Domain 'ad.example.com' | New-GPLink -Target $targetOu | Out-Null
Set-GPRegistryValue -Name 'Client Baseline' -Domain 'ad.example.com' `
    -Key 'HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application' -ValueName 'MaxSize' -Type DWord -Value 20480 | Out-Null
Set-GPPrefRegistryValue -Name 'Client Baseline' -Domain 'ad.example.com' -Context Computer -Action Update `
    -Key 'HKLM\SOFTWARE\Example\App' -ValueName 'Flag' -Type DWord -Value 1 | Out-Null
```

次にクライアント端末（管理者として昇格したコマンドプロンプトまたは PowerShell）でポリシーを更新し、管理用テンプレートで設定した `MaxSize` と基本設定で設定した `Flag` がレジストリに届いていることを確認します。

確認コマンドの例：

```text
gpupdate /target:computer /force
reg query HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application /v MaxSize
reg query HKLM\SOFTWARE\Example\App /v Flag
```

<a id="ch45-screen-verify-39-01-a" name="ch45-screen-verify-39-01-a"></a>

![画面45-13a 端末のレジストリに届いた 2つの値（reg query）](../images/captures/VERIFY-45-01-a.png)

**画面45-13a**　端末のレジストリに届いた 2つの値（reg query）

<a id="ch45-screen-verify-39-01-b" name="ch45-screen-verify-39-01-b"></a>

![画面45-13b rsop.msc に出る管理用テンプレートの設定](../images/captures/VERIFY-45-01-b.png)

**画面45-13b**　rsop.msc に出る管理用テンプレートの設定

<a id="ch45-screen-verify-39-01-c" name="ch45-screen-verify-39-01-c"></a>

![画面45-13c rsop.msc のツリーには Preferences がない](../images/captures/VERIFY-45-01-c.png)

**画面45-13c**　rsop.msc のツリーには Preferences がない

<a id="ch45-screen-verify-39-01-d" name="ch45-screen-verify-39-01-d"></a>

![画面45-13d gpresult の HTML には基本設定も出る](../images/captures/VERIFY-45-01-d.png)

**画面45-13d**　gpresult の HTML には基本設定も出る

管理用テンプレートの設定と基本設定（Preferences）のレジストリ項目を1つずつ持つ GPO を、クライアント端末の OU にリンクして比べます。GPO の設定は、管理用テンプレートの「Specify the maximum log file size (KB)」（Application ログの `MaxSize` = `20480`）と、基本設定のレジストリ項目（Action は `Update`、`HKLM\SOFTWARE\Example\App` の `Flag` = `1`、`REG_DWORD`）の2つです。

[画面45-13a](#ch45-screen-verify-39-01-a)は、`gpupdate /target:computer /force` の後に `reg query` を実行した結果です。`MaxSize` が `0x5000`（`20480`）、`Flag` が `0x1` であり、2つの値とも端末に届いています。

[画面45-13b](#ch45-screen-verify-39-01-b)は、`rsop.msc` の Computer Configuration > Administrative Templates > Windows Components > Event Log Service > Application を開いた画面です。「Specify the maximum log file size (KB)」は `State` が `Enabled`、`GPO Name` が例の GPO として表示されます。

[画面45-13c](#ch45-screen-verify-39-01-c)は、同じ `rsop.msc` のツリーです。Computer Configuration の下には Software Settings、Windows Settings、Administrative Templates があり、User Configuration の下には Software Settings と Windows Settings だけが並びます。いずれの構成にも Preferences のノードがありません。Windows Settings の下も Security Settings だけなので、基本設定のレジストリ項目は `rsop.msc` に現れません。

[画面45-13d](#ch45-screen-verify-39-01-d)は、`gpresult /scope computer /h` で作成した HTML レポートです。管理用テンプレートの設定（`Enabled`、Winning GPO は例の GPO、`Maximum Log Size (KB)` は `20480`）に続き、「Preferences > Windows Settings > Registry」の `Flag` 項目が `Result: Success` で載ります。このように、同じ端末に届いた設定でも `rsop.msc` は管理用テンプレートだけを表示し、`gpresult` は基本設定まで表示します。[画面45-13a](#ch45-screen-verify-39-01-a)のとおり値は端末へ届いているため、`rsop.msc` に見えないことを未適用の根拠にはできません。GPMC の Group Policy Results も基本設定を表示します（[4.5.1節](#ch45-gpmc-reports-a614b46)）。4.4節の観察ではリンクしていない状態を使うため、ここで `Client Baseline` のリンクを外します。GPO そのものは残し、4.4.3節で改めてリンクします。

```powershell
# ドメインコントローラーまたは管理端末：Client Baseline のリンクだけを外す（GPO は残す）
$targetOu = 'OU=Workstations,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com'
Remove-GPLink -Name 'Client Baseline' -Domain 'ad.example.com' -Target $targetOu | Out-Null
```

<a id="ch45-observe-rsop-modeling" name="ch45-observe-rsop-modeling"></a>

### 4.3 OU の変更を仮定した結果と端末の実績を確認する

Group Policy Modeling（[2.4節](#ch45-rsop-modeling)）では、コンピューターの所属先を変えずに移動後の結果を計算できます。予測に指定した OU と、実際に処理した端末の記録を比べます。

準備として、`Tokyo` OU の下に `Servers` OU を作り、Application ログの最大サイズを `20480` KB にする GPO `Server Baseline` をリンクします。DC か、ActiveDirectory と GroupPolicy のモジュールを入れた管理端末で、Domain Admins の権限で実行します。

```powershell
New-ADOrganizationalUnit -Name 'Servers' -Path 'OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com'
New-GPO -Name 'Server Baseline' | New-GPLink -Target 'OU=Servers,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com'
Set-GPRegistryValue -Name 'Server Baseline' -Key 'HKLM\Software\Policies\Microsoft\Windows\EventLog\Application' `
    -ValueName 'MaxSize' -Type DWord -Value 20480
```

続いて、GPMC で [Group Policy Modeling] を右クリックして [Group Policy Modeling Wizard] を開き、ユーザーに `sales01`、コンピューターのコンテナーに `OU=Servers,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com` を指定し、残りは既定のまま完了します。

<a id="ch45-screen-verify-39-02-a-section" name="ch45-screen-verify-39-02-a-section"></a>

#### 4.3.1 Modeling の Query タブ（計算した DC と仮定した条件）

<a id="ch45-screen-verify-39-02-a" name="ch45-screen-verify-39-02-a"></a>

![画面45-14a Modeling の Query タブ（計算した DC と仮定した条件）](../images/captures/VERIFY-45-02-a.png)

**画面45-14a**　Modeling の Query タブ（計算した DC と仮定した条件）

<a id="ch45-screen-verify-39-02-b" name="ch45-screen-verify-39-02-b"></a>

![画面45-14b Modeling の Details タブ（サーバー用の OU の GPO が勝つ）](../images/captures/VERIFY-45-02-b.png)

**画面45-14b**　Modeling の Details タブ（サーバー用の OU の GPO が勝つ）

[画面45-14c](#ch45-screen-verify-39-02-c)は、移動を仮定した予測ではなく、対象端末で処理したコンピューター側の結果です。

```text
gpresult /scope computer /r
```

<a id="ch45-screen-verify-39-02-c" name="ch45-screen-verify-39-02-c"></a>

![画面45-14c クライアント端末の実際の結果（gpresult /r）](../images/captures/VERIFY-45-02-c.png)

**画面45-14c**　クライアント端末の実際の結果（gpresult /r）

次に、ドメインコントローラー（または ActiveDirectory モジュールを導入した管理端末）で AD DS 上にあるコンピューターの `DistinguishedName` を確認します。

```powershell
Get-ADComputer client01
```

<a id="ch45-screen-verify-39-02-d" name="ch45-screen-verify-39-02-d"></a>

![画面45-14d クライアント端末は移動していない（Get-ADComputer）](../images/captures/VERIFY-45-02-d.png)

**画面45-14d**　クライアント端末は移動していない（Get-ADComputer）

クライアント端末の実際の配置は `OU=Workstations,OU=Tokyo` のままで、Modeling では、`Server Baseline` をリンクした `Servers` OU に置いたと仮定しています。

[画面45-14a](#ch45-screen-verify-39-02-a)はレポートの Query タブです。`Domain controller on which the simulation was run` に計算を実行した DC（`dc01`）の FQDN、User settings に対象ユーザー（`sales01`）、Computer settings に仮定した `Servers` OU が表示されます。仮定条件は Site が `None specified`、Slowlink processing と Loopback processing が `No`、代替の場所は指定なし、セキュリティグループは変更なし、WMI フィルターはすべて true です。計算した DC は Summary タブではなく Query タブに出ます。

[画面45-14b](#ch45-screen-verify-39-02-b)は同じ結果の Details タブです。Administrative Templates で「Specify the maximum log file size (KB)」が `Enabled`、Winning GPO が `Server Baseline`、Maximum Log Size (KB) が `20480` になっており、Computer container は `…/Tokyo/Servers`、Site は `(None)` です。

[画面45-14c](#ch45-screen-verify-39-02-c)は、クライアント端末で `gpupdate /target:computer /force` の後に `gpresult /scope computer /r` を実行した結果です。コンピューターの識別名（DN）は `CN=CLIENT01,OU=Workstations,OU=Tokyo,…`、Site Name は `Default-First-Site-Name`、Applied Group Policy Objects は `Default Domain Policy` だけで、`Server Baseline` は現れません。外された一覧にあるのは `Local Group Policy`（`Not Applied (Empty)`）だけです。

[画面45-14d](#ch45-screen-verify-39-02-d)は `Get-ADComputer client01` の結果で、DN は `OU=Workstations,OU=Tokyo` のままです。このように、Modeling はコンピューターを動かさずに移動後の結果を計算できます。同じ形のレポートでも、Modeling は仮定した場所での予測、Results は実際の処理の結果です。

計算は、選択した DC が持つディレクトリと GPO の内容で行われます。別の DC で行った変更がまだその DC に複製されていなければ、結果に反映されない場合があります。そのため、計算した DC（Query タブに出ます。[画面45-14a](#ch45-screen-verify-39-02-a)）と時刻をレポートと一緒に記録します。複製の途中で得た予測は、全 DC での最終的な展開の予測とは限りません。

確認が終わったら、作った GPO と OU を削除します。OU は誤削除の保護を外してから削除します。

```powershell
Remove-GPO -Name 'Server Baseline'
Set-ADOrganizationalUnit -Identity 'OU=Servers,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com' -ProtectedFromAccidentalDeletion $false
Remove-ADOrganizationalUnit -Identity 'OU=Servers,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com' -Confirm:$false
```

<a id="ch45-gpresult" name="ch45-gpresult"></a>

### 4.4 gpresult の出力と対象範囲を確認する

<a id="ch45-gpresult-0931e84" name="ch45-gpresult-0931e84"></a>

#### 4.4.1 出力を選ぶ

gpresult は、`/r` で要約、`/v` で優先順位1の（勝った）設定を含む詳細、`/z` で優先順位1以上の（負けたものも含む）設定を含むすべての情報、`/h` で HTML、`/x` で XML を出力します。`/z` は設定の競合を調べるときに使えます。`/scope computer` または `/scope user` で対象側を分け、省略するとユーザーとコンピューターの両方を出力します。`/s` はリモートコンピューターを指定します。コマンドを実行する資格情報を指定するのが `/u`、結果を見たいユーザーを指定するのが `/user` で、別の引数です。[[4]](#ch45-ref-4)

出力オプション（`/r`、`/v`、`/z`、`/h`、`/x`）は排他で1つだけ指定します。`/h` と `/x` の併用や、`/h`・`/x` と `/u`・`/p`・`/r`・`/v`・`/z` の併用はできません（`/s`・`/user`・`/scope` は `/h`・`/x` と併用可能）[[4]](#ch45-ref-4)。ファイル出力は書き込み可能な調査領域で行い、同じ名前のファイルを上書きするには `/f` を付けます[[4]](#ch45-ref-4)。ARM64 環境では `/h` 出力に `SysWow64` 側の `gpresult` を使う必要があるため[[4]](#ch45-ref-4)、対象 OS のアーキテクチャも確認します。目的別に整理した `gpresult` の引数は次の表のとおりです。

| 目的 | 引数 | 内容 |
| --- | --- | --- |
| 画面に出す | `/r` | 要約を出す |
| 画面に出す | `/v` | 勝った設定（優先順位1。競合する設定のうち最終的に採用された設定）を含む詳細を出す |
| 画面に出す | `/z` | 負けた設定も含むすべての情報を出す |
| ファイルに出す | `/h` | HTML に出す |
| ファイルに出す | `/x` | XML に出す |
| ファイルに出す | `/f` | 同じ名前のファイルを上書きする |
| 対象を指定する | `/scope` | `computer` か `user` で対象側を分ける |
| 対象を指定する | `/s` | リモートのコンピューターを指定する |
| 対象を指定する | `/user` | 結果を見たいユーザーを指定する（`/u` はコマンドを実行する資格情報で、別の引数） |

表のとおり、`gpresult` の引数は「画面表示」「ファイル出力」「対象指定」の3つの目的で使い分けます。画面表示では `/r`、`/v`、`/z` の順に情報量が増え、設定の競合を調べるときは負けた設定も含めて確認できる `/z` を使います。ファイル出力には `/h` または `/x` のどちらか一方を選び、これらは `/u`、`/p`、`/r`、`/v`、`/z` とは組み合わせられません[[4]](#ch45-ref-4)。

クライアント端末でのローカル確認（1〜3行目。`/scope computer` を含める場合は対象ユーザーのセッションまたは昇格した PowerShell で実行）と、管理端末からの遠隔確認（4行目。対象クライアント端末側で[3.1.4節](#ch45-observe-wmi-firewall-rules)の WMI 受信規則と[3.1.1節](#ch45-rsop-access-299eb16)の権限が必要）のコマンド例です。

```powershell
# クライアント端末（ローカル確認）
gpresult /scope computer /r
gpresult /scope user /r
gpresult /h .\gpresult.html

# 管理端末（遠隔確認：対象端末で WMI 受信規則が有効であること）
gpresult /s client01.ad.example.com /user AD\user01 /scope user /r

# 確認後に一時 HTML ファイルを削除する
Remove-Item '.\gpresult.html' -Force -ErrorAction SilentlyContinue
```

<a id="ch45-screen-verify-39-03-a" name="ch45-screen-verify-39-03-a"></a>

![画面45-15a コンピューター側の要約（/scope computer /r）](../images/captures/VERIFY-45-03-a.png)

**画面45-15a**　コンピューター側の要約（/scope computer /r）

画面で表示に使ったコマンドです。

```powershell
gpresult /scope user /r
```

<a id="ch45-screen-verify-39-03-b" name="ch45-screen-verify-39-03-b"></a>

![画面45-15b ユーザー側の要約（/scope user /r）](../images/captures/VERIFY-45-03-b.png)

**画面45-15b**　ユーザー側の要約（/scope user /r）

<a id="ch45-screen-verify-39-03-c" name="ch45-screen-verify-39-03-c"></a>

![画面45-15c HTML の Applied GPOs と Denied GPOs（/h。Pilot Settings の Reason Denied）](../images/captures/VERIFY-45-03-c.png)

**画面45-15c**　HTML の Applied GPOs と Denied GPOs（/h。Pilot Settings の Reason Denied）

<a id="ch45-screen-verify-39-03-d" name="ch45-screen-verify-39-03-d"></a>

![画面45-15d 遠隔の端末とユーザーを指定した要約（/s と /user）](../images/captures/VERIFY-45-03-d.png)

**画面45-15d**　遠隔の端末とユーザーを指定した要約（/s と /user）

`Pilot Settings` を作成してリンクします。設定は「Specify the maximum log file size (KB)」（Application ログの `MaxSize`）で、`Authenticated Users` を Read だけにして、セキュリティフィルターで除外される GPO にします。

```powershell
# ドメインコントローラーまたは管理端末：Pilot Settings を作成してリンクし、Apply Group Policy を外す
$domain = 'ad.example.com'
$workstations = 'OU=Workstations,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com'
$key = 'HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application'
New-GPO -Name 'Pilot Settings' -Domain $domain | New-GPLink -Target $workstations | Out-Null
Set-GPRegistryValue -Name 'Pilot Settings' -Domain $domain -Key $key -ValueName 'MaxSize' -Type DWord -Value 20480 | Out-Null
Set-GPPermission -Name 'Pilot Settings' -Domain $domain -TargetName 'Authenticated Users' -TargetType Group -PermissionLevel GpoRead -Replace | Out-Null
```

GPMC で作る場合は、対象の OU を右クリックして `Create a GPO in this domain, and Link it here...` を選びます。`Group Policy Management Editor` では、`Computer Configuration`、`Policies`、`Administrative Templates`、`Windows Components`、`Event Log Service`、`Application` の順に開き、「Specify the maximum log file size (KB)」を `Enabled` にして値を入力します。`Pilot Settings` は、GPO の `Scope` タブの `Security Filtering` から `Authenticated Users` を外し、`Delegation` タブで `Authenticated Users` に Read だけを与えます。

クライアント端末を置いた `OU=Workstations,OU=Tokyo` に、`Authenticated Users` へ Read だけを与えた `Pilot Settings`（設定は Application の `MaxSize` = `20480`）をリンクして確認します。`Set-GPPermission -TargetName 'Authenticated Users' -PermissionLevel GpoRead -Replace` で Apply Group Policy を外しているため、この GPO はセキュリティフィルターで除外されます。

[画面45-15a](#ch45-screen-verify-39-03-a)は、`gpupdate /target:computer /force` の直後に実行した `gpresult /scope computer /r` です。Applied Group Policy Objects は `Default Domain Policy` だけで、外された一覧に `Pilot Settings`（`Filtering: Denied (Security)`）と `Local Group Policy`（`Filtering: Not Applied (Empty)`）が並びます。

[画面45-15b](#ch45-screen-verify-39-03-b)は `/scope user /r` の結果です。ユーザー側の Applied Group Policy Objects は `N/A`、外された一覧は `Local Group Policy`（`Not Applied (Empty)`）だけであり、コンピューター側とは別の一覧になります。

[画面45-15c](#ch45-screen-verify-39-03-c)は、`gpresult /h` で作成した HTML の「Group Policy Objects」の節です。「Applied GPOs」に `Default Domain Policy`、「Denied GPOs」に `Local Group Policy` と `Pilot Settings` が載ります。`Pilot Settings` を開くと Link Location は `…/Tokyo/Workstations`、Security Filters は空、Reason Denied は `Access Denied (Security Filtering)` です。`/r` の `Denied (Security)` と HTML の `Access Denied (Security Filtering)` は表記が違うだけで同じ理由を表します。

[画面45-15d](#ch45-screen-verify-39-03-d)は、`/s` で対象クライアント端末の FQDN、`/user` でその端末の利用者を指定し、`/scope user /r` で出した要約です。先頭の行は対象利用者のクライアント端末での RSoP データ（`Logging Mode`）を示し、Site Name と Applied Group Policy Objects は `N/A` です。遠隔の端末を対象にするには、対象側のファイアウォールで受信（WMI）を許可しておく必要があります。[[4]](#ch45-ref-4)[[10]](#ch45-ref-10)

遠隔の例には、WMI/RPC 接続の前提があります。

<a id="ch45-gpresult-93a0f52" name="ch45-gpresult-93a0f52"></a>

#### 4.4.2 対象ユーザーの記録

ログ記録モードのユーザー側データは、その端末にサインインした利用者の SID ごとに作成されます（仕組みは[2.3.1節](#ch45-rsop-logging-a661d43)）。GPMC の Results ウィザードでも対象ユーザーは「そのコンピューターにログオンしたことのあるユーザーの一覧」から選ぶため[[1]](#ch45-ref-1)、端末上に記録がある SID 名前空間を先に確認したうえで `/user` に対象利用者を指定します。RDS セッションホストでは、SID・セッション・適用時刻をそろえて対象を特定します。[[9]](#ch45-ref-9)

```powershell
# 対象端末：ユーザー側の RSoP 記録がある SID 名前空間を一覧し、対象ユーザーを指定して結果を取得する
Get-CimInstance -Namespace root\rsop\user -ClassName __NAMESPACE |
    Where-Object { $_.Name -like 'S_1_5_*' } |
    Select-Object Name
gpresult /user AD\user01 /scope user /r
```

<a id="ch45-gpresult-92d960e" name="ch45-gpresult-92d960e"></a>

#### 4.4.3 PowerShell での結果と GPO 設定レポート

Get-GPResultantSetOfPolicy は Logging の RSoP レポートだけを生成し、Modeling の結果は出しません（Modeling は GPMC で行います）。`-Computer`・`-User` を省略すると、ローカルコンピューターと現在のセッションのユーザーが対象になり、`-ReportType` と `-Path` は必須です。`Get-GPOReport` は GPO に保存された設定のレポートを、`Get-GPResultantSetOfPolicy` は端末での適用結果のレポートを出すので、収集するときは、どちらのレポートかを分けて保存します。[[5]](#ch45-ref-5)

```powershell
# 'Client Baseline' は確認対象の GPO 名（既定 GPO で試すなら 'Default Domain Policy'）に置き換える
Get-GPResultantSetOfPolicy -ReportType Html -Path '.\result.html'
Get-GPOReport -Name 'Client Baseline' -Domain 'ad.example.com' -ReportType Html -Path '.\gpo-source.html'

# レポートを確認し終えたら一時 HTML ファイルを削除する
Remove-Item '.\result.html', '.\gpo-source.html' -Force -ErrorAction SilentlyContinue
```

<a id="ch45-screen-verify-39-04-a" name="ch45-screen-verify-39-04-a"></a>

![画面45-16a GPO 設定のレポート（Get-GPOReport。リンク前の Client Baseline）](../images/captures/VERIFY-45-04-a.png)

**画面45-16a**　GPO 設定のレポート（Get-GPOReport。リンク前の Client Baseline）

管理用テンプレートの Application の `MaxSize`（`20480`）と、基本設定のレジストリ項目（`HKLM\SOFTWARE\Example\App` の `Flag`）を持つ GPO `Client Baseline` を使い、リンク前とリンク後で GPO 設定レポートと結果レポートを比べます。

[画面45-16a](#ch45-screen-verify-39-04-a)は、まだどこにもリンクしていない `Client Baseline` について `Get-GPOReport` で作った HTML です。Computer Configuration (Enabled) > Policies > Administrative Templates の配下には、Windows Components/Event Log Service/Application のノードが並びます。その中に「Specify the maximum log file size (KB)」（Enabled、`20480`）が載っています。Preferences > Windows Settings > Registry には `Flag` の項目があり、User Configuration (Enabled) は「No settings defined.」です。リンクしていない GPO でも GPO 設定レポートは作れます。

<a id="ch45-screen-verify-39-04-b" name="ch45-screen-verify-39-04-b"></a>

![画面45-16b 結果のレポート（リンク前。Client Baseline は出ない）](../images/captures/VERIFY-45-04-b.png)

**画面45-16b**　結果のレポート（リンク前。Client Baseline は出ない）

[画面45-16b](#ch45-screen-verify-39-04-b)は、端末で `Get-GPResultantSetOfPolicy -ReportType Html` を実行して作った結果のレポート（利用者とクライアント端末の組）の Group Policy Objects の節です。Applied GPOs は `Default Domain Policy`、Denied GPOs は[画面45-15a](#ch45-screen-verify-39-03-a)の `Pilot Settings`（`Access Denied (Security Filtering)`）と `Local Group Policy` で、`Client Baseline` はまだ出ません。

<a id="ch45-screen-verify-39-04-c" name="ch45-screen-verify-39-04-c"></a>

![画面45-16c 結果のレポート（リンク後。Winning GPO が Client Baseline）](../images/captures/VERIFY-45-04-c.png)

**画面45-16c**　結果のレポート（リンク後。Winning GPO が Client Baseline）

`Client Baseline` を `OU=Workstations,OU=Tokyo` にリンクし直します。

```powershell
# ドメインコントローラーまたは管理端末：Client Baseline をクライアント端末の OU にリンクする
$targetOu = 'OU=Workstations,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com'
New-GPLink -Name 'Client Baseline' -Domain 'ad.example.com' -Target $targetOu | Out-Null
```

[画面45-16c](#ch45-screen-verify-39-04-c)は、`New-GPLink` で `OU=Workstations,OU=Tokyo` にリンクし、`gpupdate /target:computer /force` の後に取り直した結果です。「Specify the maximum log file size (KB)」が `Enabled`、Winning GPO が `Client Baseline`、値が `20480` になり、Registry の項目（`HKEY_LOCAL_MACHINE\SOFTWARE\Example\App` の `Flag`）も載ります。GPO 設定レポートは GPO に何が保存されているか、結果レポートはその対象に何が選ばれたかを示すので、GPO に設定があることを適用の証拠にはできません。

実際の出力は対象ドメインの構成によって変わります。これらのコマンドを実行するには GroupPolicy モジュール、対象情報への権限、出力先への Write が必要です。

<a id="ch45-gpmc-reports" name="ch45-gpmc-reports"></a>

### 4.5 GPMC のレポートで適用結果を確認する

<a id="ch45-gpmc-reports-a614b46" name="ch45-gpmc-reports-a614b46"></a>

#### 4.5.1 生成条件

対象や条件が出る場所は、レポートの種類によって違います。Results の Summary タブには、対象のユーザーとコンピューター、レポートを作った時刻（Data collected on）、最後のコンピューター側・ユーザー側の処理の時刻、コンピューターのサイトと OU、CSE ごとの状態が出ます（[画面45-17a](#ch45-screen-verify-39-05-a)）。Modeling では、計算した DC と仮定した条件（サイト、低速リンク、ループバック、グループ、WMI フィルター）が Query タブに出ます（[画面45-14a](#ch45-screen-verify-39-02-a)）。問い合わせノード名やレポートファイル名は利用者が任意に付けられ、名前だけでは対象を取り違えるため、レポートの中の対象の情報で確かめます。

<a id="ch45-screen-verify-39-05-a" name="ch45-screen-verify-39-05-a"></a>

![画面45-17a Results の Summary タブ（処理の時刻と CSE ごとの状態）](../images/captures/VERIFY-45-05-a.png)

**画面45-17a**　Results の Summary タブ（処理の時刻と CSE ごとの状態）

<a id="ch45-screen-verify-39-05-b" name="ch45-screen-verify-39-05-b"></a>

![画面45-17b Results の Group Policy Objects（適用と拒否、Reason Denied）](../images/captures/VERIFY-45-05-b.png)

**画面45-17b**　Results の Group Policy Objects（適用と拒否、Reason Denied）

`Denied GPOs` にある `Pilot Settings` の `Reason Denied` は、`Access Denied (Security Filtering)` です。リンク先の OU を確認した後、この欄で、GPO に読み取り権限があっても適用が許可されていない場合を切り分けられます。

<a id="ch45-screen-verify-39-05-c" name="ch45-screen-verify-39-05-c"></a>

![画面45-17c Results の Policy Events タブ](../images/captures/VERIFY-45-05-c.png)

**画面45-17c**　Results の Policy Events タブ

GPMC の Group Policy Results のウィザードで、コンピューターに「Another computer」でクライアント端末を指定し、ユーザーに「Select a specific user」でその端末の利用者を選びます。この端末の `OU=Workstations,OU=Tokyo` には、`Client Baseline`（管理用テンプレートと基本設定のレジストリ項目）と、Read だけを与えた `Pilot Settings`（`MaxSize` を1つ）がリンクされています。遠隔の端末の結果を取るには、[3.1.1節](#ch45-rsop-access-299eb16)の権限と[3.1.3節](#ch45-rsop-access-09c08c9)のファイアウォールの許可が必要です。

[画面45-17a](#ch45-screen-verify-39-05-a)は Summary タブの上部です。利用者とクライアント端末の組の見出し、`Data collected on: 2026/11/14 12:40:27`、「During last computer policy refresh on 2026/11/14 12:26:15」、「During last user policy refresh on 2026/11/14 11:15:00」が表示されます。Computer Details の General には対象端末名、Site の `Default-First-Site-Name`、Organizational Unit の `…/Tokyo/Workstations` が載ります。Component Status の Group Policy Infrastructure、Group Policy Registry、Registry、Security はすべて `Success` です。レポートを作った時刻（12:40）と最後に処理した時刻（12:26）は別で、レポートが示すのは最後の処理の記録であり、その時点の端末の状態ではありません。Component Status は CSE ごとの成否を示します（[2.2.3節](#ch45-evidence-types-855f6f6)）。

[画面45-17b](#ch45-screen-verify-39-05-b)は Group Policy Objects の節です。Applied GPOs は `Client Baseline`（Security Filters は `NT AUTHORITY\Authenticated Users`）と `Default Domain Policy`、Denied GPOs は `Local Group Policy`（Reason Denied は `Empty`）と `Pilot Settings`（Security Filters は空、Reason Denied は `Access Denied (Security Filtering)`）です。同じ Summary タブの Computer Configuration > Preferences > Windows Settings > Registry には `Flag` の項目（`SOFTWARE\Example\App`、`REG_DWORD`、`0x1`、Winning GPO は `Client Baseline`、Result は `Success`）も出ています。このように、GPMC の Results は `rsop.msc` と違って基本設定も表示することが分かります（[画面45-13c](#ch45-screen-verify-39-01-c)）。

[画面45-17c](#ch45-screen-verify-39-05-c)は Policy Events タブです。Type が `Information`、Source が `SceCli` で Event ID が `1704` の行と、Source が `GroupPolicy` で Event ID が `1500`、`1501`、`1502` の行が処理のたびに並びます。処理の流れを 1回ずつ追うには、[4.6節](#ch45-activity-id)の Operational ログを確認します。

<a id="ch45-gpmc-reports-294bd62" name="ch45-gpmc-reports-294bd62"></a>

#### 4.5.2 適用と拒否

目的の GPO が適用一覧にない場合は、Security Filtering、WMI フィルター、リンク、継承、GPO 状態、対象側の無効、ユーザーとコンピューターの所在を切り分けます。ユーザー限定 GPO が取得できない場合は、ユーザーの Apply だけでなくコンピューターの Read（MS16-072 以降、ユーザー向け GPO はコンピューターアカウントの資格情報で取得されるため。[第42章 2.3.2節](42-core-group-policy.md#ch42-security-wmi-filtering-5f81b20)）も確かめます。[[7]](#ch45-ref-7) 拒否理由は処理時点のトークン条件に基づきます（[2.2.3節](#ch45-evidence-types-855f6f6)）。コンピューター側は `root\rsop\computer` の `RSOP_GPO` と `gpresult /scope computer /r` のグループ一覧（バックグラウンド処理では更新されません。[2.2.3節](#ch45-evidence-types-855f6f6)）を照合し、ユーザー側は `root\rsop\user\<ユーザーSID>` の `RSOP_GPO` とそのユーザーセッションの `whoami /groups` を照合します。グループを変更した後は、再起動や再ログオンを経て取ったレポートで判断します。

```powershell
# 対象端末（昇格した PowerShell）：コンピューター側の RSOP_GPO と、WMI に保存されたグループ所属（バックグラウンド処理では更新されない）を確認する
Get-CimInstance -Namespace root\rsop\computer -ClassName RSOP_GPO |
    Select-Object name, accessDenied, filterAllowed |
    Format-Table -AutoSize
gpresult /scope computer /r

# 対象端末（対象ユーザーでサインインしたセッション）：ユーザー側の RSOP_GPO と現在のユーザートークンのグループ所属を確認する
$userSidNs = ([System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value) -replace '-', '_'
Get-CimInstance -Namespace "root\rsop\user\$userSidNs" -ClassName RSOP_GPO -ErrorAction SilentlyContinue |
    Select-Object name, accessDenied, filterAllowed |
    Format-Table -AutoSize
whoami /groups
```

`Pilot Settings` と `Client Baseline` は、ここまでで使い終わります。リンクを外して削除します。

```powershell
# ドメインコントローラーまたは管理端末：Pilot Settings と Client Baseline のリンク解除と削除
$domain = 'ad.example.com'
$workstations = 'OU=Workstations,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com'
'Pilot Settings', 'Client Baseline' | ForEach-Object {
    Remove-GPLink -Name $_ -Domain $domain -Target $workstations | Out-Null
    Remove-GPO -Name $_ -Domain $domain
}
```

<a id="ch45-gpmc-reports-b6ef141" name="ch45-gpmc-reports-b6ef141"></a>

#### 4.5.3 Winning GPO と競合

目的の設定の Winning GPO を確認し、GPO 設定レポートと照合します。上位で有効、下位で未構成の場合は上位が残ります。上位 Enforced は下位の競合設定を抑制します。ループバック Merge ならコンピューターの場所から選ばれるユーザー設定が追加され、Replace なら通常のユーザー一覧が使われません（[第42章 2.4節](42-core-group-policy.md#ch42-loopback)）。[[1]](#ch45-ref-1)[[3]](#ch45-ref-3) Enforced の有無によって Winning GPO が入れ替わる例を[図45-7](#figure-45-rsop-08)に示します。

<a id="figure-45-rsop-08" name="figure-45-rsop-08"></a>

![図45-7 Enforced の有無で Winning GPO が入れ替わる](../images/45-rsop-08.png)

**図45-7**　Enforced の有無で Winning GPO が入れ替わる

[図45-7](#figure-45-rsop-08)から分かるとおり、上位 OU と下位 OU の GPO が同じ設定に異なる値を定めている場合、通常は下位 OU の GPO が優先されて Winning GPO になります。これに対して上位のリンクを Enforced にすると、競合の勝者が入れ替わり上位の GPO が勝ちます。ただし、どちらの場合も Applied GPOs 自体の一覧や並びは同じです。

<a id="ch45-screen-verify-39-06-a" name="ch45-screen-verify-39-06-a"></a>

![画面45-18a Enforced なし（下位の OU の GPO が勝つ）](../images/captures/VERIFY-45-06-a.png)

**画面45-18a**　Enforced なし（下位の OU の GPO が勝つ）

`Tokyo Event Log` と `Workstation Event Log` を作成してリンクします。設定は `Pilot Settings` と同じ「Specify the maximum log file size (KB)」で、値だけが違います。GPMC で作る場合も、`Pilot Settings` と同じ手順です。

```powershell
# ドメインコントローラーまたは管理端末：親の OU に Tokyo Event Log、子の OU に Workstation Event Log を作成してリンクする
$domain = 'ad.example.com'
$tokyo = 'OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com'
$workstations = 'OU=Workstations,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com'
$key = 'HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application'
New-GPO -Name 'Tokyo Event Log' -Domain $domain | New-GPLink -Target $tokyo | Out-Null
Set-GPRegistryValue -Name 'Tokyo Event Log' -Domain $domain -Key $key -ValueName 'MaxSize' -Type DWord -Value 20480 | Out-Null
New-GPO -Name 'Workstation Event Log' -Domain $domain | New-GPLink -Target $workstations | Out-Null
Set-GPRegistryValue -Name 'Workstation Event Log' -Domain $domain -Key $key -ValueName 'MaxSize' -Type DWord -Value 30720 | Out-Null
```

親の `OU=Tokyo` に `Tokyo Event Log`（`MaxSize` = `20480`）、子の `OU=Workstations` に `Workstation Event Log`（`MaxSize` = `30720`）をリンクし、どちらも同じ「Specify the maximum log file size (KB)」を設定してあります。上位リンクの Enforced を `Set-GPLink -Name 'Tokyo Event Log' -Target 'OU=Tokyo,…' -Enforced Yes` で切り替え、そのたびに `gpupdate /target:computer /force` と `gpresult /scope computer /h` を実行して比べます。[画面45-18a](#ch45-screen-verify-39-06-a)は Enforced なしで、Enabled、Winning GPO は `Workstation Event Log`、Maximum Log Size (KB) は `30720` です。

<a id="ch45-screen-verify-39-06-b" name="ch45-screen-verify-39-06-b"></a>

![画面45-18b 上位のリンクを Enforced にした後（上位の OU の GPO が勝つ）](../images/captures/VERIFY-45-06-b.png)

**画面45-18b**　上位のリンクを Enforced にした後（上位の OU の GPO が勝つ）

[画面45-18b](#ch45-screen-verify-39-06-b)は上位のリンクを Enforced にした後で、Winning GPO は `Tokyo Event Log`、値は 20480 に入れ替わります。どちらの画面でも、Applied GPOs の並びは `Default Domain Policy`、`Tokyo Event Log`、`Workstation Event Log` の順で変わらず、勝者は並びからは分かりません。Winning GPO の欄で確かめます。通常は端末に近い下位の OU の GPO が勝ち、上位のリンクが Enforced なら上位が勝ちます。

親 OU の GPO に対して、子 OU の「継承のブロック（Block Inheritance）」と親リンクの「強制（Enforced）」を 3段階で切り替えたときの、継承一覧（`Get-GPInheritance`）と端末の RSoP（`gpresult` / GPMC Results）の変化は、次の表のとおりです。

| 段階 | 子 OU の継承ブロック | 親 GPO リンクの強制（Enforced） | 継承一覧と RSoP（`Applied GPOs` / `Winning GPO`）の変化 |
| --- | --- | --- | --- |
| 段階 1（既定） | OFF | OFF | 親 OU の GPO が継承一覧と `Applied GPOs` に**含まれる**。同じ設定が子 OU にもあれば子 OU 側が `Winning GPO` になる（[画面45-18a](#ch45-screen-verify-39-06-a)） |
| 段階 2 | ON（`Block Inheritance`） | OFF | 親 OU の通常リンクが継承一覧と `Applied GPOs` から**消える（適用除外）** |
| 段階 3 | ON（`Block Inheritance`） | ON（`Enforced`） | 親 OU の GPO が継承ブロックを越えて**再び現れ**、競合時は親 OU 側が `Winning GPO` に切り替わる（[画面45-18b](#ch45-screen-verify-39-06-b)） |

試験後に元の状態へ戻すときは、`Set-GPInheritance -IsBlocked No` および `Set-GPLink -Enforced No` を実行し、`gpupdate /target:computer /force` の後に `gpresult` で元の `Winning GPO` へ戻ったことを確かめてください。

Winning GPO の値が期待どおりでも、機能が動くことまでは示しません。たとえば、レジストリ値が構成されても製品が未対応、監査サブカテゴリが構成されてもログの容量が不足、スクリプトが登録されても実行イベントがまだ起きていない、という状態があり得ます。

**調査例：適用済み GPO の一覧は同じなのに値が変わった**

| 調べる順序 | 画面で確認できること |
|---|---|
| 1. 対象の設定を特定する | [画面45-18a](#ch45-screen-verify-39-06-a)では、下位 OU の GPO が `Winning GPO` で、上限は 30720 KB です。|
| 2. リンクの強制と結果を照合する | [画面45-18b](#ch45-screen-verify-39-06-b)では適用済み一覧の並びが同じでも、上位 OU のリンクの強制により `Winning GPO` が変わり、上限が 20480 KB になります。|
| 3. 設定が反映されたかは端末側で確認する | この2つの画面が示すのはグループポリシーの計算結果です。実際のログサイズに問題が残る場合は、端末のイベントログの構成も別に確認します。|

確認が終わったら、`Tokyo Event Log` と `Workstation Event Log` のリンクを外して削除します。

```powershell
# ドメインコントローラーまたは管理端末：Tokyo Event Log と Workstation Event Log のリンク解除と削除
$domain = 'ad.example.com'
$tokyo = 'OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com'
$workstations = 'OU=Workstations,OU=Tokyo,OU=RSoP-Test,OU=Tests,DC=ad,DC=example,DC=com'
Remove-GPLink -Name 'Tokyo Event Log' -Domain $domain -Target $tokyo | Out-Null
Remove-GPLink -Name 'Workstation Event Log' -Domain $domain -Target $workstations | Out-Null
'Tokyo Event Log', 'Workstation Event Log' | ForEach-Object { Remove-GPO -Name $_ -Domain $domain }
```

<a id="ch45-gpmc-reports-398edfe" name="ch45-gpmc-reports-398edfe"></a>

#### 4.5.4 画面に表示されない項目

ADMX／ADML が不足して設定名が解釈できない項目は、レポート上に `Extra Registry Settings` として現れます（[第46章 2.6.2節](46-administrative-templates.md#ch46-template-maintenance-f380727)、[第44章 2.5.1節](44-gpo-editor.md#ch44-template-definitions-1e0557b)）。また、第三者 CSE、Preferences の実行詳細、スクリプト内部が行う変更、MDM や OSConfig などグループポリシー以外の管理手段は、RSoP の画面だけでは全状態を説明できません（[2.2.3節](#ch45-evidence-types-855f6f6)、[2.3.5節](#ch45-rsop-logging-b0538ef)）。[[2]](#ch45-ref-2)[[8]](#ch45-ref-8) 画面に見えない項目を確かめるときは、XML 形式の RSoP レポートにどの拡張データが出ているかを抽出し、対象機能の設定値やほかの管理手段の適用状況と突き合わせます。

```powershell
# 対象端末：RSoP の XML レポートに含まれる拡張名とポリシー項目を抽出し、表示漏れを切り分ける
Get-GPResultantSetOfPolicy -ReportType Xml -Path '.\result.xml'
Select-String -Path '.\result.xml' -Pattern '<Extension |<q\d+:Name>' | Select-Object -First 20
Remove-Item '.\result.xml' -Force -ErrorAction SilentlyContinue
```

<a id="ch45-activity-id" name="ch45-activity-id"></a>

### 4.6 ActivityID で同じ処理のイベントを確認する

<a id="ch45-activity-id-83293d9" name="ch45-activity-id-83293d9"></a>

#### 4.6.1 処理インスタンスを特定する

Group Policy サービスは、1回の処理ごとに GUID 形式の ActivityID を付けます。起動、ログオン、コンピューターやユーザーの定期更新は、それぞれ別の処理です（契機の分類は[第42章 2.5節](42-core-group-policy.md#ch42-processing-triggers)）。

イベントビューアー（`eventvwr.msc`）での開き方と絞り込み方は次のとおりです。

1. 左ペインの `Applications and Services Logs`（アプリケーションとサービス ログ）→ `Microsoft` → `Windows` → `GroupPolicy` → `Operational` を開きます（エラーを起点にする場合は、先に `Windows Logs` → `System`（Windows ログ → システム）の GroupPolicy エラーの `Details`（詳細）タブにある `Correlation` → `ActivityID` を控えます）。
2. 右ペインの `Filter Current Log`（現在のログをフィルター）から、見たいイベント ID（たとえば CSE の処理開始を追うなら `4016`、適用／除外 GPO の一覧を見るなら `5312, 5313`）を指定します。
3. 同じ 1回の処理に属するイベントだけを一覧したい場合は、`Filter Current Log`（現在のログをフィルター）の `XML` タブで `Edit query manually`（クエリを手動で編集する）にチェックを入れ、次の XPath 1.0 式（`<QueryList><Query Id="0" Path="Microsoft-Windows-GroupPolicy/Operational"><Select Path="Microsoft-Windows-GroupPolicy/Operational">...</Select></Query></QueryList>` 内）を指定するか、同じ式を `Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' -FilterXPath` に渡して絞り込みます[[9]](#ch45-ref-9)。

```xml
*[System[Correlation[@ActivityID='{<控えたGUID>}']]]
```

<a id="ch45-screen-verify-39-07-b" name="ch45-screen-verify-39-07-b"></a>

![画面45-19a イベントビューアーで見たイベント 5320 の詳細（サービス構成の初期化）](../images/captures/VERIFY-45-07-b.png)

**画面45-19a**　イベントビューアーで見たイベント 5320 の詳細（サービス構成の初期化）

<a id="ch45-screen-verify-39-07-c" name="ch45-screen-verify-39-07-c"></a>

![画面45-19b イベントビューアーで見たイベント 4016 のプロパティ（CSE 処理開始の記録）](../images/captures/VERIFY-45-07-c.png)

**画面45-19b**　イベントビューアーで見たイベント 4016 のプロパティ（CSE 処理開始の記録）

<a id="ch45-screen-verify-39-07-a" name="ch45-screen-verify-39-07-a"></a>

![画面45-19c gpupdate 実行後の同一 ActivityID による Operational ログの時系列一覧（4004〜5216）](../images/captures/VERIFY-45-07-a.png)

**画面45-19c**　gpupdate 実行後の同一 ActivityID による Operational ログの時系列一覧（4004〜5216）

個別イベントのプロパティをイベントビューアーで確認したものが[画面45-19a](#ch45-screen-verify-39-07-b)（`5320`）と[画面45-19b](#ch45-screen-verify-39-07-c)（`4016`）です。続けて、`gpupdate /target:computer /force` の実行直後に最新イベントの `ActivityId` を取得し、同じ `ActivityId` を持つ `Microsoft-Windows-GroupPolicy/Operational` のイベントを PowerShell で時刻順に並べたものが[画面45-19c](#ch45-screen-verify-39-07-a)です。先頭の `4004`（コンピューターの手動ポリシー処理開始）から、`5340`（`Background`）、`4326`・`5326`（DC を 79 ms で発見）、`5311`（`No loopback mode`）、`4126`、`4257`・`5314`（`fast link`）・`5257`（ポリシーのダウンロード）、`4216`・`5216`（ローカルデータストアへの保存）までが1つの `ActivityId` に連なっています。GroupPolicy/Operational ログで確認できる主なイベントは、次の表のとおりです。

| イベント ID | ログ名 | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- | --- |
| `4004`〜`5216` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | 手動処理開始（`4004`）、DC 探索（`4326`/`5326`）、ループバック判定（`5311`）、帯域・低速リンク判定（`5314`）、ポリシー取得・保存（`4257`/`5257`/`4216`/`5216`） | 1つの `ActivityId` で前処理の成否と所要時間を時系列に追える |
| `5320` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | 処理段階ごとの情報（アカウント情報の取得、DC 情報の取得、サービス状態の初期化など。文言は記録ごとに異なる） | 同じ ID でも文言が違うため、ID だけでなく `Message` も読む |
| `5117` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | `Group policy session completed successfully.` | グループポリシーのセッション単位の正常終了 |
| `5312` / `5313` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | 適用対象に選ばれた GPO 一覧（`5312`）と、選ばれた後で除外された GPO 一覧（`5313`） | リンク・フィルター・継承の切り替え前後で対象 GPO がどう変わったか |
| `4016` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | `Starting Security Extension Processing.`（`(No changes were detected.)`）や `Starting Registry Extension Processing.`（`(Changes were detected.)`） | CSE ごとの処理開始、変更検出の有無、適用対象の GPO 名 |
| `5016` / `8004` | `Microsoft-Windows-GroupPolicy/Operational` | `Microsoft-Windows-GroupPolicy` | 各 CSE の完了時間（`5016`）と手動処理全体の完了（`8004`） | CSE の成否と 1回の更新にかかった時間 |

GPO を対象 OU にリンク・有効化する前後、またはセキュリティフィルターや継承ブロックを切り替える前後で、`gpresult /r` とイベントビューアーの `5312`／`5313` を照合すると、RSoP の変化を確実に追えます。

| 状態の切り替え | `gpresult /r` の表示 | イベントビューアー（`5312` / `5313`）の記録 |
| --- | --- | --- |
| 適用前（未リンク） | `Applied GPOs` にも、除外された GPO の一覧にも出ない | `5312` にも `5313` にも出ない |
| 適用前（フィルター除外） | `Applied GPOs` に出ず、`The following GPOs were not applied because they were filtered out` に理由付きで出る | `5312`（適用一覧）には載らず、`5313` に理由付きで記録される |
| 適用後（有効リンク＋Read/Apply あり＋WMI 一致） | `Applied Group Policy Objects` に入り、`Winning GPO` へ反映される | `5312`（適用一覧）に対象 GPO 名が追加され、対応する CSE の `4016`（`(Changes were detected.)`）が記録される |

同じ `ActivityID` のイベントを PowerShell で記録順に抜き出したい場合は、補助的に次のコマンドを使います。

```powershell
$activityId = ([guid]'<対象のActivityID>').ToString('B')
Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' -FilterXPath "*[System[Correlation[@ActivityID='$activityId']]]" |
  Sort-Object RecordId
```

処理のたびに別の `ActivityID` が割り当てられるため、`ActivityID` で絞ると、時刻が近いだけの別処理（ユーザー処理とコンピューター処理、複数 RDS 利用者、別タイミングの更新要求）を混ぜずに、1回分の流れだけを追えます。[[9]](#ch45-ref-9)

<a id="ch45-activity-id-9800c2e" name="ch45-activity-id-9800c2e"></a>

#### 4.6.2 前処理・CSE 処理・後処理

Operational ログを段階ごとに読むときは、前処理のイベントで DC 探索・対象情報・ネットワーク・GPO 選択を、CSE 処理のイベントで拡張ごとの開始と終了・所要時間・戻り値を、後処理のイベントで全体結果と次回処理の要否をそれぞれ確かめてください。GPSvc 自体の失敗と CSE 内の失敗を分けると、調べる通信・ファイル・機能が明確になります。[[9]](#ch45-ref-9) 1回のポリシー処理で記録される主なイベントの順序を[図45-8](#figure-45-rsop-09)に示します。

<a id="figure-45-rsop-09" name="figure-45-rsop-09"></a>

![図45-8 ActivityID で追う1回のポリシー処理](../images/45-rsop-09.png)

**図45-8**　ActivityID で追う1回のポリシー処理

[図45-8](#figure-45-rsop-09)にあるとおり、[画面45-19c](#ch45-screen-verify-39-07-a)や[画面45-19b](#ch45-screen-verify-39-07-c)のイベントを含む 1回の処理は前処理・拡張ごとの処理・後処理の順にイベントが並びます。前処理では処理の開始（4004）、DC の発見（5326）、ループバックの判定（5311）、GPO の一覧（5312・5313）が記録されます。続く拡張ごとの処理では開始が 4016、正常終了が 5016、エラー終了が 7016 として記録され、最後に後処理で全体の終了（8004）が記録されます。

`4016`・`5016`・`7016` の意味と、監査 CSE の `5016` で戻り値 `E_PENDING`（`0x8000000a`）が出る理由は[2.3.7節](#ch45-rsop-logging-activityid)のとおりです。監査設定の実際の処理結果は `Microsoft-Windows-Security-Audit-Configuration-Client/Operational` で確認し、CSE がエラーで終わった場合は `7016`（レベルは Error）の `ErrorCode` と `CSEExtensionName` から失敗した拡張を特定します。[[12]](#ch45-ref-12)

```powershell
# クライアント端末：コンピューターの手動更新を実行し、完了イベント（8004）の ActivityId で一連のイベントを抽出する
gpupdate /target:computer /force | Out-Null
$e = Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-GroupPolicy/Operational'; Id=8004} -MaxEvents 1 -ErrorAction Stop
$aid = $e.ActivityId.ToString('B')
Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' -FilterXPath "*[System[Correlation[@ActivityID='$aid']]]" |
    Where-Object { $_.Id -in 4004,5326,5311,5312,5313,4016,5016,7016,8004 } |
    Sort-Object RecordId |
    Format-Table TimeCreated, Id, LevelDisplayName -AutoSize
```

<a id="ch45-activity-id-46aba3a" name="ch45-activity-id-46aba3a"></a>

#### 4.6.3 代表的な失敗

`1058`・`1006`・`1129` の基本的な意味とエラーコードの対応は[2.3.7節](#ch45-rsop-logging-activityid)のとおりです。`1058` で `53`（`ERROR_BAD_NETPATH`）が出た場合でも、それだけでは名前解決の失敗とは決まらないため、DNS、接続、DFS 参照などを分けて調べます[[13]](#ch45-ref-13)。

`1006` でタイムアウト（エラーコード `258`）が出たときは、DNS の構成や DC への到達性を優先して疑います。

出典[[9]](#ch45-ref-9)は LDAP ポート 389 の遮断の例に `1129` を挙げています。しかし、TCP 389 だけを遮断した確認で記録されたのは、`1129` ではなく DC 名の取得失敗を示す `1054` でした。DC の探索に使う UDP 389 は、TCP だけを対象にした規則では止まりません（[第42章 4.10.4節](42-core-group-policy.md#ch42-gp-diagnosis-332c94b)）。ほかにも、System ログには GPO 設定の取得失敗を示す `1030` や、コンピューター名の解決失敗・起動時のネットワーク未初期化による失敗を示す `1055` が記録される場合があります（[2.3.8節](#ch45-observe-system-1058-1030-events)）。

`1058` の古い文言にファイル複製サービス（[FRS](../GLOSSARY.md#term-frs)）が残っていても、現在の SYSVOL は分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）で複製されます（[第13章 2.1節](13-sysvol-dfsr.md#ch13-sysvol-role)）。文言だけでは、現在の複製方式は分かりません。[[9]](#ch45-ref-9)

代表的な失敗イベントは、Details 欄のエラーコードや項目を組み合わせて原因を絞り込みます。`1058` と `1006` はエラーコードの値によってパス不存在・アクセス拒否・タイムアウトなどの原因が分かれます（[2.3.7節](#ch45-rsop-logging-activityid)の表）。`1058` の User 欄が `SYSTEM` ならコンピューター側の処理、ユーザー名ならユーザー側の処理です。また `7016` では、`ErrorCode` と `CSEExtensionName` から失敗した CSE を特定できる場合があります。

ユーザー GPO 取得で Read が足りないときは、管理者の資格情報で同じ Universal Naming Convention（UNC）パスが読めても、原因の切り分けにはなりません。MS16-072 のセキュリティ更新以降は、ユーザー GPO もコンピューターのコンテキストで取得されるため、コンピューターアカウントでの GPC と GPT へのアクセスを確認します。[[7]](#ch45-ref-7)

```powershell
# 対象端末：System ログの代表的な失敗（1058・1006・1129・1054）と Operational ログの CSE 失敗（7016）を確認する
Get-WinEvent -FilterHashtable @{LogName='System'; ProviderName='Microsoft-Windows-GroupPolicy'; Id=1058,1006,1129,1054} -MaxEvents 10 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, ActivityId, Message -Wrap
Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-GroupPolicy/Operational'; Id=7016} -MaxEvents 10 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, ActivityId, Message -Wrap
```

<a id="ch45-activity-id-3d1a869" name="ch45-activity-id-3d1a869"></a>

#### 4.6.4 詳細ログの扱い

グループポリシーサービス（GPSvc）の詳細ログは、`HKLM\Software\Microsoft\Windows NT\CurrentVersion\Diagnostics` に DWORD の `GPSvcDebugLevel` を `0x30002` で作ると、`%windir%\debug\usermode\gpsvc.log` に出力されます（`usermode` フォルダーがなければ作成します）。[[9]](#ch45-ref-9) 現行 OS の主な情報源は Operational ログと `gpsvc.log` で、`Userenv.log` は古い OS のログです。WMI リポジトリやポリシー履歴の削除は調べたい記録を失わせるため、最初の操作にはしません（[2.3.1節](#ch45-rsop-logging-a661d43)）。

> [!WARNING]
> 詳細ログの有効化はレジストリを変更し、性能やディスク容量、ログの機密性に影響します。通常の Operational ログで切り分けられない高度な調査時だけ一時的に有効化し、採取後はレジストリ値と `gpsvc.log` を削除して元に戻してください。

```powershell
# クライアント端末（昇格した PowerShell）：既存の GPSvcDebugLevel を退避して詳細ログを一時有効化し、採取後に元の状態へ戻す
$diagKey = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Diagnostics'
$hadValue = $false
if (Test-Path $diagKey) {
    $cur = Get-ItemProperty -Path $diagKey -Name 'GPSvcDebugLevel' -ErrorAction SilentlyContinue
    if ($null -ne $cur) { $hadValue = $true; $prevLevel = $cur.GPSvcDebugLevel }
} else {
    New-Item -Path $diagKey -Force | Out-Null
}
New-Item -Path "$env:SystemRoot\debug\usermode" -ItemType Directory -Force | Out-Null
Set-ItemProperty -Path $diagKey -Name 'GPSvcDebugLevel' -Type DWord -Value 0x30002
gpupdate /target:computer /force | Out-Null
Test-Path "$env:SystemRoot\debug\usermode\gpsvc.log"

# ログを確認し終えたら元の設定値へ戻し、不要な gpsvc.log を削除する
if ($hadValue) {
    Set-ItemProperty -Path $diagKey -Name 'GPSvcDebugLevel' -Type DWord -Value $prevLevel
} else {
    Remove-ItemProperty -Path $diagKey -Name 'GPSvcDebugLevel' -ErrorAction SilentlyContinue
}
Remove-Item -Path "$env:SystemRoot\debug\usermode\gpsvc.log" -Force -ErrorAction SilentlyContinue
```

<a id="ch45-observe-gp-activityid" name="ch45-observe-gp-activityid"></a>

#### 4.6.5 GroupPolicy/Operational ログの ActivityId による一連の処理追跡を確認する

イベントビューアー（`eventvwr.msc`）で手動更新の完了イベント `8004` を絞り込み、最新の完了イベントを起点に同じ ActivityID に属する一連のイベント（主要イベントの一覧は[3.3節](#ch45-settings-limits)）を追う手順を確認します。

イベントビューアーでは、`Applications and Services Logs`（アプリケーションとサービス ログ）→ `Microsoft` → `Windows` → `GroupPolicy` → `Operational` を開き、`Filter Current Log`（現在のログをフィルター）でイベント ID に `8004` を指定します。対象の行を選んで `Details`（詳細）タブを開き、`System` → `Correlation` の `ActivityID` を控えることで、その手動更新に属する前処理・CSE 処理・完了イベントだけを追跡できます。

<a id="ch45-screen-verify-39-09" name="ch45-screen-verify-39-09"></a>

![画面45-20 イベントビューアーで見たイベント 8004（手動ポリシー処理完了）のプロパティ](../images/captures/VERIFY-45-09.png)

**画面45-20**　イベントビューアーで見たイベント 8004（手動ポリシー処理完了）のプロパティ

[画面45-20](#ch45-screen-verify-39-09)に表示されたイベント `8004` の主な項目は、次の表のとおりです。

| 項目 | 値・内容 | 読み方 |
| --- | --- | --- |
| ログ名 | `Microsoft-Windows-GroupPolicy/Operational` | グループポリシー処理の運用ログ |
| ソース | `Microsoft-Windows-GroupPolicy` | Group Policy Client サービス（GPSvc）からの記録 |
| イベント ID / レベル | `8004` / `Information`（開始は `4004`） | コンピューター側手動ポリシー処理の完了を示す正常イベント |
| 主な記録内容 | `Completed manual processing of policy for computer <ドメイン>\<端末名>$ in 0 seconds.` | 対象コンピューターアカウントと 1回の手動処理にかかった秒数 |
| 追跡の起点 | `Details`（詳細）タブの `Correlation` → `ActivityID` | 同じ `ActivityID` で絞ることで、開始 `4004`・一覧 `5312`/`5313`・拡張 `4016`/`5016` を 1回分だけ抽出できる |

最新のイベント `8004` から `ActivityId` を自動で取得し、同じ実行回のイベントを PowerShell で一覧したい場合は、次のコマンドを補助的に使います。

```powershell
gpupdate /target:computer /force | Out-Null
$e = Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-GroupPolicy/Operational'; Id=8004} -MaxEvents 1 -ErrorAction Stop
$aid = $e.ActivityId.ToString('B')
"Selected ActivityId: $aid"
Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' -FilterXPath "*[System[Correlation[@ActivityID='$aid']]]" -ErrorAction SilentlyContinue |
    Sort-Object RecordId |
    Select-Object -First 12 TimeCreated, Id, LevelDisplayName |
    Format-Table -AutoSize
```

`-FilterXPath` で `Correlation[@ActivityID='...']` を直接指定すると、ログ件数が多い環境でも開始イベント（`4004`）から完了イベント（`8004`）までを漏れなく記録順（`RecordId` 順）に取得できます。[画面45-19c](#ch45-screen-verify-39-07-a)に写っているのは、`4004`（手動処理開始）から `5216`（ローカルデータストアへの保存）までの前処理のイベントです。拡張ごとの処理開始（`4016`）と `8004` は、この画面には写っていません。

<a id="ch45-result-mismatches" name="ch45-result-mismatches"></a>

### 4.7 適用結果が食い違った箇所を確認する

<a id="ch45-result-mismatches-9647d85" name="ch45-result-mismatches-9647d85"></a>

#### 4.7.1 Modeling では適用されるのに、Results では適用されない

Modeling で適用される結果になっても、実機の Results では拒否されることがあります。Modeling は DC の情報からの計算であり、端末のコンピューターアカウントが GPO を読めるか（MS16-072）や通信の状態を測らない（[2.4.4節](#ch45-rsop-modeling-2c0797c)）ためです。まず、Modeling の Query タブ（[画面45-14a](#ch45-screen-verify-39-02-a)）で仮定したグループ所属・WMI 条件・サイトと、実機の結果を比べます。次に、計算した DC と端末が参照した DC で GPC/GPT の複製状態に差がないかを確認し、最後に実機の System ログ（`1058` など）で Read や通信が妨げられていないかを調べます。

```powershell
# 管理端末：対象端末の実績（Results）を取得し、Modeling の Query 条件と見比べる
Get-GPResultantSetOfPolicy -Computer 'client01.ad.example.com' -ReportType Html -Path '.\result.html'
Remove-Item '.\result.html' -Force -ErrorAction SilentlyContinue

# クライアント端末：取得失敗イベント（1058・1030・1055）を確認する
Get-WinEvent -FilterHashtable @{
    LogName      = 'System'
    ProviderName = 'Microsoft-Windows-GroupPolicy'
    Id           = 1058, 1030, 1055
} -MaxEvents 6 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, Message -Wrap
```

<a id="ch45-result-mismatches-f234b4a" name="ch45-result-mismatches-f234b4a"></a>

#### 4.7.2 Results は GPO 適用、設定は不変

Results に GPO が適用されたと出ても、端末の設定が変わらないことがあります。GPO の適用一覧は、その CSE の処理が成功して値が反映されたことまでは示さないからです。まず、目的の CSE にデータがあるか、対象側が有効か、CSE 処理が成功したか（`5016`・`7016`）を確かめます。次に、端末上の実際の設定値と、同期フォアグラウンド（[第42章 2.5.3節](42-core-group-policy.md#ch42-processing-triggers-566072b)）、ログオン・起動イベント、サービス再起動などの条件を調べます。GPO の適用一覧だけでは、スクリプトの処理が成功したかどうかは分かりません。

```powershell
# クライアント端末：CSE 完了（5016）と失敗（7016）を確認し、端末上の設定値と見比べる
Get-WinEvent -FilterHashtable @{
    LogName = 'Microsoft-Windows-GroupPolicy/Operational'
    Id      = 5016, 7016
} -MaxEvents 10 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, LevelDisplayName -AutoSize
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application' -ErrorAction SilentlyContinue
```

<a id="ch45-result-mismatches-d9e9baa" name="ch45-result-mismatches-d9e9baa"></a>

#### 4.7.3 GPO の設定は未構成、端末には値が残る

GPO に保存された設定を未構成に戻しても、端末に値が残ることがあります。端末の値は、上位 GPO、Local GPO、別 GPO、MDM、OSConfig、手動変更、スクリプトの永続変更など、ほかの出所からも来るためです。セキュリティ設定やファイル ACL は解除後も残る場合があります（[第47章 2.9節](47-security-settings.md#ch47-settings-persistence)）。管理用テンプレートでは、`Software\Policies` 配下の値はリンク解除や未構成化で自動削除されるのに対し、ポリシー専用領域の外へ書き込まれた値はタトゥーイングとして端末に残ります（実機での比較は[第46章](46-administrative-templates.md#ch46-screen-verify-46-21)）。GPO の設定を未構成へ戻したことと、端末の元の値への復帰は別であり、次のコマンドで適用中の GPO 一覧と `RSOP_RegistryPolicySetting` の `precedence`・ローカル GPO の有無を確認します。

```powershell
# クライアント端末：残っている適用元（Local Group Policy を含む）と優先順位を確認する
# 英語版 OS の見出しで抽出（日本語版 OS では '適用されたグループ ポリシー|ローカル グループ ポリシー|GPO:' などに読み替える）
gpresult /scope computer /v | Select-String 'Local Group Policy|GPO:' | Select-Object -First 14
Get-CimInstance -Namespace root\rsop\computer -ClassName RSOP_RegistryPolicySetting -ErrorAction SilentlyContinue |
    Select-Object registryKey, valueName, precedence |
    Select-Object -First 10 |
    Format-Table -AutoSize
```

<a id="ch45-result-mismatches-d66496a" name="ch45-result-mismatches-d66496a"></a>

#### 4.7.4 同じユーザーなのに端末で違う

同じユーザーでも、端末によって結果が違うことがあります。ユーザー設定の結果は、ユーザーの OU だけでなく、ログオン先のコンピューターの条件にも左右されるためです。コンピューターの OU、サイト、ループバック、WMI、ローカル設定、OS/CSE のバージョン、参照 DC、ログオン時刻、通信条件を端末ごとに比べます。コンピューターの Read 不足が一部の端末だけで起きる場合もあります。

```powershell
# 各端末または管理端末：2 台の端末で同じユーザーの結果とコンピューターの所属 OU を比べる
gpresult /s client01.ad.example.com /user AD\user01 /scope user /r
Get-ADComputer -Identity 'client01' -Properties DistinguishedName | Select-Object Name, DistinguishedName
```

<a id="ch45-result-mismatches-be72472" name="ch45-result-mismatches-be72472"></a>

#### 4.7.5 同じ端末なのにユーザーで違う

同じ端末でも、ユーザーによって結果が違うことがあります。ユーザーの OU、グループ、SID、Security Filtering、過去の処理記録、プロファイル、ユーザー別 Local GPO などが、ユーザーごとに違うためです。管理者として取得した自分の結果と利用者の結果が違っても、矛盾ではありません（[4.4.2節](#ch45-gpresult-93a0f52)）。ループバックがある場合も、対象利用者の SID 名前空間と適用条件をユーザーごとに確認します。

```powershell
# 対象端末：記録のあるユーザー SID 名前空間を一覧し、対象利用者を指定して結果を確認する
Get-CimInstance -Namespace root\rsop\user -ClassName __NAMESPACE | Select-Object Name
gpresult /user AD\user01 /scope user /r
```

<a id="ch45-result-mismatches-58c08cd" name="ch45-result-mismatches-58c08cd"></a>

#### 4.7.6 直後は違うが後で一致

直後は結果が違い、後で一致することがあります。複製、定期更新、認証情報、次回同期、CSE 再試行、機能の再読み込みのいずれかが遅れて反映された可能性があるので、開始（`4004`）と完了（`8004`）の時刻を時系列でたどります。結果が後で一致したことは、最初の障害原因が完全に除去された証拠とは限りません。回復までの遅延とその原因を運用要件に含めます。

```powershell
# クライアント端末：手動更新の開始（4004）と完了（8004）の時刻を並べて遅延を確認する
Get-WinEvent -FilterHashtable @{
    LogName = 'Microsoft-Windows-GroupPolicy/Operational'
    Id      = 4004, 8004
} -MaxEvents 10 -ErrorAction SilentlyContinue |
    Sort-Object RecordId |
    Format-Table TimeCreated, Id, ActivityId -AutoSize
```

確認がすべて終わったら、試験用クライアント端末を 4.1節で控えた元の OU へ戻してから、試験用 OU を OU ごと削除します。端末を戻す前に削除すると、OU の中のコンピューターオブジェクトも一緒に削除されます。

```powershell
# ドメインコントローラーまたは管理端末：端末を元の OU へ戻し、試験用 OU を削除する
$dn = 'DC=ad,DC=example,DC=com'   # <ドメインの DN> に置き換える
Get-ADComputer client01 | Move-ADObject -TargetPath '<控えた元の OU の DN>'
Remove-ADOrganizationalUnit -Identity "OU=RSoP-Test,OU=Tests,$dn" -Recursive -Confirm:$false
```

`OU=Tests` を今回の確認で初めて作った場合は、中が空であることを確かめてから `Remove-ADOrganizationalUnit -Identity "OU=Tests,$dn" -Confirm:$false` で削除します。

<a id="ch45-summary" name="ch45-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| GPO が適用一覧にあるのに端末の設定や動作が変わらないとき、どの観測を照合するか | GPO に保存された設定、RSoP の適用結果（`Winning GPO` と優先順位）、CSE の処理イベント、端末上の実際の機能状態の4段階を分けて照合します。| [2.2節](#ch45-evidence-types)、[4.5.3節](#ch45-gpmc-reports-b6ef141)、[4.7.2節](#ch45-result-mismatches-f234b4a) |
| Logging（Results）と 1回のポリシー処理の経過は、どのように記録・追跡されるか | 端末の処理時に WMI の `root\rsop` 名前空間へローカル GPO を含む実績が書き込まれ、`gpresult` や GPMC Results で取得できます。実行経過は `GroupPolicy/Operational` ログを `ActivityID` で絞って追います。| [2.3節](#ch45-rsop-logging)、[4.4節](#ch45-gpresult)、[4.6節](#ch45-activity-id) |
| Planning（Group Policy Modeling）で適用される結果になったのに、実機の Results で拒否・不一致になるのはなぜか | Modeling は DC 上で仮定の条件から計算するため、ローカル GPO、MS16-072 のコンピューター Read や通信状態、過去の残存値、CSE 実行エラーを反映しないからです。| [2.4節](#ch45-rsop-modeling)、[4.3節](#ch45-observe-rsop-modeling)、[4.7.1節](#ch45-result-mismatches-9647d85) |
| 新しい GPO や OU 変更を展開する前後で、意図しない影響を防ぐにはどう確認するか | 展開前に Modeling で競合を試算し、展開後は試験端末の Results・`gpresult`・実効値で適用と解除後の残存を確かめます。| [2.5節](#ch45-deployment-checks)、[4.7節](#ch45-result-mismatches) |
| `rsop.msc` に表示されない設定があるときや、遠隔 Results が失敗するときは何を確認するか | `rsop.msc` は GPP など一部拡張に非対応なため `gpresult /h` や GPMC Results を使います。遠隔取得の失敗では `Generate-RSoP-Logging` 権限と WMI 受信ファイアウォール規則を確認します。| [2.1節](#ch45-rsop-purpose)、[3.1節](#ch45-rsop-access)、[4.2節](#ch45-observe-rsop-purpose) |

<a id="ch45-related" name="ch45-related"></a>

| 章 | 扱う内容 |
| --- | --- |
| [第42章](42-core-group-policy.md#ch42-overview) | グループポリシーの取得・優先順位・適用の基盤 |
| [第43章](43-gpmc.md#ch43-overview) | GPMC の Results と Modeling の操作 |
| [第44章](44-gpo-editor.md#ch44-overview) | エディターの設定と CSE の関係 |
| [第46章](46-administrative-templates.md#ch46-overview) | 管理用テンプレートの定義と `Registry.pol` の仕組み |
| [第70章](70-troubleshooting-diagnostics.md#ch70-overview) | 症状からの横断切り分け |

<a id="ch45-references" name="ch45-references"></a>

## 参考資料

- [1] <a id="ch45-ref-1" name="ch45-ref-1"></a>Microsoft Learn, Group Policy Modeling and Group Policy Results。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-modeling-results
- [2] <a id="ch45-ref-2" name="ch45-ref-2"></a>Microsoft Learn, Use Resultant Set of Policy logging, KB312321、Vista SP1以降の表示制約。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/use-resultant-set-of-policy-logging
- [3] <a id="ch45-ref-3" name="ch45-ref-3"></a>Microsoft Learn, Group Policy processing。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-processing
- [4] <a id="ch45-ref-4" name="ch45-ref-4"></a>Microsoft Learn, gpresult。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/gpresult
- [5] <a id="ch45-ref-5" name="ch45-ref-5"></a>Microsoft Learn, Get-GPResultantSetOfPolicy、Get-GPOReport。
  https://learn.microsoft.com/en-us/powershell/module/grouppolicy/get-gpresultantsetofpolicy?view=windowsserver2025-ps
  https://learn.microsoft.com/en-us/powershell/module/grouppolicy/get-gporeport?view=windowsserver2025-ps
- [6] <a id="ch45-ref-6" name="ch45-ref-6"></a>How Resultant Set of Policy Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc783273(v=ws.10)
- [7] <a id="ch45-ref-7" name="ch45-ref-7"></a>Microsoft Learn, ユーザー GPO 取得のコンピューター Read 要件。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/cannot-apply-user-gpo-when-computer-objects-dont-have-read-permissions
- [8] <a id="ch45-ref-8" name="ch45-ref-8"></a>Microsoft Learn, Central Store の作成と管理。https://learn.microsoft.com/en-us/troubleshoot/windows-client/group-policy/create-and-manage-central-store
- [9] <a id="ch45-ref-9" name="ch45-ref-9"></a>Microsoft Learn, Applying Group Policy troubleshooting guidance。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/applying-group-policy-troubleshooting-guidance
- [10] <a id="ch45-ref-10" name="ch45-ref-10"></a>Microsoft Learn, Scenario guide: Troubleshoot WMI connectivity and access issues。https://learn.microsoft.com/en-us/troubleshoot/windows-server/system-management-components/scenario-guide-troubleshoot-wmi-connectivity-access-issues
- [11] <a id="ch45-ref-11" name="ch45-ref-11"></a>Microsoft Learn, Unexpectedly slow logon caused by large WMI repository in Windows or Windows Server。https://learn.microsoft.com/en-us/troubleshoot/windows-server/performance/large-wmi-repository-cause-slow-logon
- [12] <a id="ch45-ref-12" name="ch45-ref-12"></a>Microsoft Learn, Group Policy error events logged when unknown environment variable is used（KB2003730）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/group-policy-error-7016-1091-1202
- [13] <a id="ch45-ref-13" name="ch45-ref-13"></a>Microsoft Learn, System Error Codes (0–499)。https://learn.microsoft.com/en-us/windows/win32/debug/system-error-codes--0-499-
- [14] <a id="ch45-ref-14" name="ch45-ref-14"></a>Microsoft Learn, What's New in Active Directory Domain Services Installation and Removal（Adprep /domainprep /gpprep）。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/what-s-new-in-active-directory-domain-services-installation-and-removal
- [15] <a id="ch45-ref-15" name="ch45-ref-15"></a>Microsoft Learn, Developing an RSoP Management Tool。https://learn.microsoft.com/en-us/previous-versions/windows/desktop/Policy/developing-an-rsop-management-tool
- [16] <a id="ch45-ref-16" name="ch45-ref-16"></a>Microsoft Open Specifications, [MS-ADTS] 5.1.3.2.1 Control Access Rights。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-adts/1522b774-6464-41a3-87a5-1e5633c3fbbb
- [17] <a id="ch45-ref-17" name="ch45-ref-17"></a>Microsoft Learn, About the RSoP WMI Method Provider。https://learn.microsoft.com/en-us/previous-versions/windows/desktop/Policy/about-the-rsop-wmi-method-provider
- [18] <a id="ch45-ref-18" name="ch45-ref-18"></a>Microsoft Learn, Supporting RSoP Planning Mode。https://learn.microsoft.com/en-us/previous-versions/windows/desktop/Policy/supporting-rsop-planning-mode
- [19] <a id="ch45-ref-19" name="ch45-ref-19"></a>Microsoft Learn, RsopCreateSession method（RsopPlanningModeProvider）。https://learn.microsoft.com/en-us/previous-versions/windows/desktop/Policy/rsopplanningmodeprovider-rsopcreatesession
- [20] <a id="ch45-ref-20" name="ch45-ref-20"></a>Microsoft Learn, Guidance on disabling system services on Windows Server 2016 with Desktop Experience（Resultant Set of Policy Provider）。https://learn.microsoft.com/en-us/windows-server/security/windows-services/security-guidelines-for-disabling-system-services-in-windows-server
- [21] <a id="ch45-ref-21" name="ch45-ref-21"></a>Microsoft Learn, Troubleshoot domain controller deployment（Automated forest and domain preparation doesn't run GPPREP）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/active-directory/troubleshoot-domain-controller-deployment
- [22] <a id="ch45-ref-22" name="ch45-ref-22"></a>Microsoft Learn, Policy CSP - ADMX_GroupPolicy（RSoPLogging）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy#rsoplogging
- [23] <a id="ch45-ref-23" name="ch45-ref-23"></a>Microsoft Learn, Group membership changes don't update over some VPN connections。https://learn.microsoft.com/en-us/troubleshoot/windows-client/group-policy/group-membership-changes-not-updating-over-some-vpn-connections

[前の章：第44章](44-gpo-editor.md)｜[目次](../README.md#章一覧)｜[次の章：第46章](46-administrative-templates.md)
