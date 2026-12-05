# 管理用テンプレートの仕組み

[前の章：第45章](45-rsop.md)｜[目次](../README.md#章一覧)｜[次の章：第47章](47-security-settings.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象: Windows Server 2025、Windows Server 2016/2019/2022、現行 Windows クライアント、Administrative Template XML（ADMX）／Administrative Template Language（ADML）。

<a id="ch46-key-points" name="ch46-key-points"></a>

**この章のキーポイント**

- [管理用テンプレート](../GLOSSARY.md#term-admx-adml)では、言語中立の ADMX と言語別の ADML で編集画面を組み立て、管理者が選んだ値だけを[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）の [Registry.pol](../GLOSSARY.md#term-registry-pol) に保存します。これにより、管理画面の多言語対応や定義更新と、端末への設定配布が切り離されます。
- ドメインに [Central Store](../GLOSSARY.md#term-central-store) がある場合、エディターは既定で [SYSVOL](../GLOSSARY.md#term-sysvol) 上の定義を参照します。管理端末のローカルの定義を更新しても、Central Store の内容は自動で入れ替わりません。
- エディターから設定の定義を外しても、保存済みの値は消えません。値が `Extra Registry Settings` に表示されるときは、編集側の定義と GPO に保存された内容を分けて調べます。
- 「無効」は定義に応じた別の値または削除指示を保存して上位 GPO を上書きできますが、「未構成」はその GPO から項目を除くだけであり、ポリシー キーの外へ書かれた値は解除後も端末に残ります。

**目次**

- [1. 概要：管理用テンプレートとは何か](#ch46-overview)
  - [1.1 管理用テンプレートとは何か](#ch46-overview-899b979)
  - [1.2 テンプレートと設定値を分けて置くメリット](#ch46-overview-c8ea98a)
  - [1.3 全体像](#ch46-overview-c0f883b)
- [2. 基本：管理用テンプレートを成り立たせる仕組み](#ch46-basics)
  - [2.1 設定の定義としての管理用テンプレート](#ch46-template-purpose)
  - [2.2 定義から機能までの4つの段階](#ch46-definition-to-feature)
  - [2.3 Central Store とローカル定義](#ch46-central-store)
  - [2.4 適用と競合の処理](#ch46-registry-processing)
  - [2.5 有効・無効・未構成と解除](#ch46-policy-states)
  - [2.6 混在環境と定義の保守](#ch46-template-maintenance)
  - [2.7 状態の確認に使う値とコマンド](#ch46-observations)
- [3. 詳細：管理用テンプレートを支える内部の構造と仕様](#ch46-details)
  - [3.1 ADMX と ADML の論理構造](#ch46-admx-adml)
  - [3.2 Registry.pol の物理形式](#ch46-registry-pol)
  - [3.3 専用の拡張が処理する設定](#ch46-dedicated-extensions)
  - [3.4 セキュリティと通信](#ch46-template-security)
  - [3.5 Windows Server 2025 での状態](#ch46-server-version)
  - [3.6 設定値・既定値・上限の一覧](#ch46-settings-limits)
- [4. 実機で確かめる：管理用テンプレートの定義と適用の動作](#ch46-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch46-ho-tools)
  - [4.2 エディターが参照する定義の場所を確認する](#ch46-observe-central-store)
  - [4.3 親子 OU の GPO リンクにおける継承の優先順位を確認する](#ch46-observe-parent-child-gpo-override)
  - [4.4 有効・無効・未構成で保存される内容を確認する](#ch46-observe-policy-states)
  - [4.5 Registry.pol のヘッダーと保存された値を確認する](#ch46-observe-registry-pol)
  - [4.6 管理用テンプレートの表示と適用が失敗する箇所を確認する](#ch46-template-diagnosis)
- [まとめ](#ch46-summary)
- [参考資料](#ch46-references)

<a id="ch46-overview" name="ch46-overview"></a>

## 1. 概要：管理用テンプレートとは何か

<a id="ch46-overview-899b979" name="ch46-overview-899b979"></a>

### 1.1 管理用テンプレートとは何か

[グループポリシー](../GLOSSARY.md#term-group-policy)の取得・優先順位・処理順は[第42章](42-core-group-policy.md#ch42-overview)、端末に適用された結果の照会は[第45章](45-rsop.md#ch45-overview)の[ポリシーの結果セット](../GLOSSARY.md#term-rsop)（RSoP）で説明しました。本章で扱う管理用テンプレート（Administrative Templates）は、グループポリシーでレジストリベースの設定を定義・編集し、対象端末へ配布する仕組みです[[1]](#ch46-ref-1)[[16]](#ch46-ref-16)。

管理用テンプレートには、次の4つの特徴があります[[1]](#ch46-ref-1)[[7]](#ch46-ref-7)[[11]](#ch46-ref-11)。

| 特徴 | 内容 |
| --- | --- |
| 定義とペイロードの分離 | エディターの表示に使う定義（ADMX／ADML）と、端末へ配る設定値（GPO の `Registry.pol`）を別々に保存する |
| 言語中立の定義と言語別の表示リソース | ポリシーのキー・値名・型は ADMX に1つだけ持ち、表示名や説明は言語別の ADML に分ける |
| Central Store による中央共有 | SYSVOL 上の `PolicyDefinitions` に定義一式を置き、複数管理端末から同じ定義で編集できる |
| ポリシー キーでの解除追跡 | `Software\Policies` などのポリシー キーに GPO が書いた値は、GPO の解除時に[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）が自動で削除する |

管理用テンプレートは、編集時の定義と端末への適用値を分離して扱います[[1]](#ch46-ref-1)[[2]](#ch46-ref-2)[[7]](#ch46-ref-7)[[11]](#ch46-ref-11)。

| 保証すること | 保証しないこと |
| --- | --- |
| ADMX／ADML が対象端末になくても、GPO の `Registry.pol` に保存された設定値が Registry CSE によって端末へ適用されること | ADMX／ADML の更新や削除によって、既存 GPO の `Registry.pol` や端末上のレジストリ値が自動で書き換わること |
| GPO がポリシー キーに書いた値が、GPO の未構成化やリンク解除後の更新で端末から取り除かれること | ポリシー キーの外（通常設定の領域）へ書かれた値が解除時に自動で消えることや、対象 OS が未対応の機能が動作すること |
| Central Store があるドメインで、既定の参照設定の管理端末が同じ定義集合を使って GPO を編集できること | [ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）の昇格や OS 更新によって、SYSVOL 上の Central Store が自動で作成・更新されること |

管理用テンプレートの仕組みは、次の作業で必要になります。

- 運用：エディターに目的の設定項目が表示されない原因と、端末に値が反映されない・解除しても残る原因を切り分ける
- セキュリティ：Central Store の書き込み権限と GPO の編集権限を分け、ポリシー キーのアクセス制御を確認する
- 移行と保守：新しい Windows OS や製品の ADMX を導入する際、既存の GPO 設定や `Extra Registry Settings` の影響を評価する

<a id="ch46-overview-c8ea98a" name="ch46-overview-c8ea98a"></a>

### 1.2 テンプレートと設定値を分けて置くメリット

ADMX・ADML の中央共有と GPO への `Registry.pol` 保存という構造は、次の要件を満たします[[1]](#ch46-ref-1)[[8]](#ch46-ref-8)[[16]](#ch46-ref-16)。

- 多言語の管理端末から同じ GPO を編集しても、保存される設定値が言語に依存せず一致すること
- 多数の GPO を運用する大規模ドメインで、SYSVOL の複製量とディスク消費を抑えること
- OS やアプリケーションの追加設定を、端末側の Registry CSE を毎回作り替えずに配布できること

ADM 形式は ADMX／ADML に置き換えられており、GPO ごとの `.adm` ファイルの写しは作られません[[1]](#ch46-ref-1)。

Windows Vista 以降の管理用テンプレートでは、言語中立の ADMX と言語別の ADML に分割して SYSVOL の Central Store で1か所に共有し、各 GPO にはバイナリ形式の `Registry.pol` だけを保存することで、複製量の抑制と多言語管理を両立しています[[1]](#ch46-ref-1)[[7]](#ch46-ref-7)[[10]](#ch46-ref-10)。なお、管理端末で一時的にローカル定義を参照したい場合の `EnableLocalStoreOverride=1` や、管理用テンプレートのツリーに並びながら専用 CSE が処理する Disk Quotas、ポリシー キーの外へ書き込む設定は例外として扱われます[[1]](#ch46-ref-1)[[2]](#ch46-ref-2)[[8]](#ch46-ref-8)[[11]](#ch46-ref-11)[[14]](#ch46-ref-14)。

この設計では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 定義・保存・適用・機能採用の分離 | 定義の表示、GPO への保存、CSE の適用、機能側の採用を独立した段階として成立させる | 4段階の処理経路（管理端末、GPO の `Registry.pol`、Registry CSE、機能） |
| 複数管理端末での定義の統一と更新 | 管理端末ごとの定義差や上書きによる名前空間重複・ADML 不整合を防ぐ | Central Store、参照先の選択規則、新規フォルダー組み立てによる切り替え |
| 複数 GPO の競合・ハイブ分離・変更検出 | 複数 GPO の優先順位、HKLM／HKCU の分離、未変更時の処理省略と再適用を制御する | LSDOU による競合解決、ハイブ分離、[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC）／[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT）バージョンによる変更検出 |
| 状態の違いと解除後の残留防止 | 有効・無効・未構成の差を `Registry.pol` で表現し、解除時の残留（タトゥーイング）を防ぐ | `Set`／`Delete`（`**Del.`）と項目なし、ポリシー キーの値の自動削除 |
| 混在環境での定義の版差の保守 | 最新定義から消えた旧設定や独自設定を壊さずに確認・保守する | `Extra Registry Settings` の識別、`EnableLocalStoreOverride` による旧定義編集、カスタム ADMX |

<a id="ch46-overview-c0f883b" name="ch46-overview-c0f883b"></a>

### 1.3 全体像

管理端末での定義の読み込みから、GPO への保存、対象端末での Registry CSE による適用、機能による参照までの全体の流れを[図46-1](#figure-46-administrative-templates-01)に示します。

<a id="figure-46-administrative-templates-01" name="figure-46-administrative-templates-01"></a>

![図46-1 定義と設定ペイロードの分離](../images/46-administrative-templates-01.png)

**図46-1**　定義と設定ペイロードの分離

[図46-1](#figure-46-administrative-templates-01)のとおり、管理端末は Central Store またはローカルの ADMX／ADML を読み込んで設定画面を組み立て、選択した値をドメインコントローラー上にある GPO の `Registry.pol` に保存します。対象端末では Registry CSE が `Registry.pol` を取得してポリシー キーのレジストリ値を書き込み、OS やアプリケーションが必要な時点でその値を読み取ります。定義を読む経路と設定値を届ける経路は分離されており、GPO の配布で ADMX／ADML が対象端末へ渡されることはありません（OS 標準の定義は、各端末に最初から入っています）。

<a id="ch46-basics" name="ch46-basics"></a>

## 2. 基本：管理用テンプレートを成り立たせる仕組み

<a id="ch46-template-purpose" name="ch46-template-purpose"></a>

### 2.1 設定の定義としての管理用テンプレート

Administrative Templates は、グループポリシーでレジストリベースの設定を編集するための仕組みです。ADMX はポリシーと保存先などの言語中立な定義、ADML は言語別の名称・説明・入力表示を提供します。管理者が選んだ値は GPO の `Registry.pol` に保存され、対象端末の Registry CSE（[第42章 2.6節](42-core-group-policy.md#ch42-cse-processing)）が処理します。このように GPO に保存されて端末に届く設定の中身を、本章ではペイロードと呼びます。ADMX/ADML 自体が対象端末へ適用する値の一式ではありません。[[1]](#ch46-ref-1)[[16]](#ch46-ref-16)

端末の CSE が読むのは GPO の Registry.pol です。ADMX と ADML を読むのは、設定を表示して保存するエディターや、設定の名前を表示する [GPMC](../GLOSSARY.md#term-gpmc) のレポートなど、管理側のツールです。したがって、ADMX の変化と Registry.pol・端末の値の関係は次のようになります。

| ADMX の変化 | Registry.pol と端末の値 |
| --- | --- |
| 新しい ADMX を Central Store へ入れる | 既存の GPO の中身は変わりません。全 GPO が自動的に新しい設定へ変わるわけではありません。 |
| ADMX から設定の定義が消える | 既存の Registry.pol に保存された設定は消えず、端末に届き続けます。Windows 10 1607 の WindowsDefender.admx では、削除された設定が展開済みの GPO に残り、エディターで変更できなくなった例があります。[[12]](#ch46-ref-12) 現在の管理では、保存先を確認して対応する管理用の API やコマンドレットで値を更新・削除する方法もあります（[2.6.2節](#ch46-template-maintenance-f380727)）。独自 ADMX の作成か GPO 全体の削除だけが解除方法とは限りません。 |
| 対象端末に ADMX がない | ドメイン GPO のレジストリ設定は適用されます。 |

定義ファイルを更新したとき、実際に変わる対象と変わらない対象を[図46-2](#figure-46-administrative-templates-03)に示します。

<a id="figure-46-administrative-templates-03" name="figure-46-administrative-templates-03"></a>

![図46-2 定義を更新したときに変わるものと変わらないもの](../images/46-administrative-templates-03.png)

**図46-2**　定義を更新したときに変わるものと変わらないもの

[図46-2](#figure-46-administrative-templates-03)が示すように、定義ファイルを更新して変わるのはエディター上の表示と、これから保存する設定値だけです。GPO に保存済みの Registry.pol や、すでに対象端末へ適用されたレジストリ値・機能の動作までは変わりません。CSE が読み込むのはあくまで Registry.pol であるため、対象端末に ADMX が存在しなくてもドメイン GPO の設定は問題なく適用されます。

管理用テンプレートは、編集定義、Registry.pol、CSE、レジストリの値を読み取る機能の4つの段階で成り立ちます。どの GPO を適用するかはリンク、継承、フィルターで決まり（[第42章 2.2節](42-core-group-policy.md#ch42-gpo-selection)・[2.3節](42-core-group-policy.md#ch42-security-wmi-filtering)）、設定の編集と保存はエディターが担います（[第44章 2.4節](44-gpo-editor.md#ch44-editor-save-flow)・[2.5節](44-gpo-editor.md#ch44-template-definitions)）。Windows Server 2025 で新しいテンプレートを使う場合も、対象 OS や製品バージョンの対応を確認します。DC の OS、管理端末の OS、Central Store のバージョン、対象端末の OS は、それぞれ別の条件だからです。エディターが表示する定義は Central Store（なければ管理端末のローカル）から来るので、DC の OS が新しくても定義が新しいとは限りません。逆に定義が新しくても、端末の OS がその機能を持つとは限りません。

現在の管理用テンプレートは、ADMX／ADML で設定を定義し、グループポリシーサービスとクライアント側拡張が端末で設定を処理します。[[8]](#ch46-ref-8) `Registry.pol` のキー名と値の名前は UTF-16LE の文字列ですが、ヘッダー、型、サイズは 32ビットの数値で、データはバイト列です。[[10]](#ch46-ref-10) テキストエディターでは一部の文字列だけが表示され（[画面46-19b](#ch46-screen-verify-40-04-b)）、保存するとファイルを壊すおそれがあります。設定はこのファイルを直接編集せず、対応する管理ツールで変更します。[[7]](#ch46-ref-7)

<a id="ch46-observe-eventlog-admx-and-policy-key" name="ch46-observe-eventlog-admx-and-policy-key"></a>

#### 2.1.1 EventLog 関連 ADMX 定義と Policies\Microsoft\Windows\EventLog キーの表示

端末上に `EventLog*.admx` などの定義ファイルが存在していても、適用される GPO の `Registry.pol` に設定がなければ、端末側のポリシー用キー `HKLM:\SOFTWARE\Policies\Microsoft\Windows\EventLog\Security` は作成されません。クライアント端末またはメンバーサーバーでは、次のコマンドで定義ファイルの配置と適用先キーの有無を照合できます。

```powershell
Get-ChildItem 'C:\Windows\PolicyDefinitions' -Filter 'EventLog*.admx' |
    Select-Object Name,Length,LastWriteTime |
    Format-Table -AutoSize
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\EventLog\Security' -ErrorAction SilentlyContinue |
    Format-List
```

<a id="ch46-screen-verify-40-13" name="ch46-screen-verify-40-13"></a>

![画面46-1 EventLog*.admx の配置と EventLog\Security ポリシー キー確認](../images/captures/VERIFY-46-13.png)

**画面46-1**　EventLog*.admx の配置と EventLog\Security ポリシー キー確認

[画面46-1](#ch46-screen-verify-40-13)の値は次のとおりです。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `EventLog.admx` | `15905` バイト、更新日時 `2024/04/01 16:00:24` | 定義ファイルが `PolicyDefinitions` にある |
| `EventLogging.admx` | `1708` バイト、更新日時 `2024/04/01 16:00:24` | 同上 |
| `HKLM:\SOFTWARE\Policies\Microsoft\Windows\EventLog\Security` の照会 | 出力なし | ポリシー用のキーは作られていない |

定義ファイル（ADMX）が端末上に存在していても、適用される GPO の `Registry.pol` でその設定が有効化されていなければポリシー キーは作られず、定義の存在と設定の適用が独立していることを示しています。

さらに詳しく：[3.1 ADMX と ADML の論理構造](#ch46-admx-adml)、[3.2 Registry.pol の物理形式](#ch46-registry-pol)

<a id="ch46-definition-to-feature" name="ch46-definition-to-feature"></a>

### 2.2 定義から機能までの4つの段階

管理用テンプレートの設定を管理画面の定義と端末の処理に切り分けるため、設定は定義を読む管理端末、値を保存する GPO、値を処理する CSE、値を使う機能という4つの段階を順に通ります（全体像は[図46-1](#figure-46-administrative-templates-01)）。

<a id="ch46-definition-to-feature-b9913e7" name="ch46-definition-to-feature-b9913e7"></a>

#### 2.2.1 定義を読む管理端末

グループポリシー管理コンソール（GPMC）[[5]](#ch46-ref-5)から開く [Group Policy Management Editor](../GLOSSARY.md#term-gpo-editor) は、選択した定義集合を読み、ポリシーのカテゴリ、名称、説明、Supported on、入力欄などを表示します。ローカル GPO なら Local Group Policy Editor が同様の役割を持ちます。定義には、対象レジストリキー、値名、値の型、状態に応じて保存する値、追加要素などが含まれます。GPMC 自体は、起動時に ADMX をメモリに読み込みます。開いている間にテンプレートを変更しても、レポートを更新しても表示は変わらず、GPMC を閉じて開き直すと PolicyDefinitions の新しい ADMX を読み込みます。[[12]](#ch46-ref-12)

Registry.pol に保存されるのは、キー、値の名前、型、データだけです。「有効」「無効」といった状態は保存されません。[[7]](#ch46-ref-7) エディターが表示する状態は、保存された値を、そのとき読み込んだ定義で読み替えた結果です。したがって、定義が変わると同じ GPO の表示が変わることがあります。たとえば Windows 10 1607 の WindowsDefender.admx では、「Suppress all notifications」の enabledValue と disabledValue が 0 と 1 から 1 と 0 に変わりました。この設定を構成していて PolicyDefinitions を更新すると、設定は以前と逆の状態になりました。[[12]](#ch46-ref-12) Registry.pol の値が書き換わったのではなく、値の読み替えが変わったのです。

エディターは対象端末のレジストリを自動的に読んで、現在の値を設定画面に反映することはしません。GPO の保存状態と端末上の実際の状態は別の診断です。

<a id="ch46-definition-to-feature-036460d" name="ch46-definition-to-feature-036460d"></a>

#### 2.2.2 ペイロードを保存する GPO

ドメイン GPO では Machine\Registry.pol にコンピューター設定、User\Registry.pol にユーザー設定を保存します。GPC は GPO 識別子、バージョン、拡張情報などを持ちます。端末は GPC と GPT のバージョン番号を見て GPO が変わったかを判断します（[第42章 3.2.2節](42-core-group-policy.md#ch42-gpt-versions-beb40b1)）。そのため、Registry.pol の変更と、GPC/GPT の世代・拡張情報は整合している必要があります。エディターや `Set-GPRegistryValue` で保存すると、Registry.pol の更新と同時にバージョンが上がります（[画面46-19a](#ch46-screen-verify-40-04-a)では `ComputerVersion` が 0 から 1 に上がります）。[[7]](#ch46-ref-7)

Central Store はドメインの SYSVOL で共有する定義集合であり、GPO ごとの GPT ではありません。Policies\PolicyDefinitions と Policies\{GPO 識別子}\Machine\Registry.pol は役割が違います。一方がエディターの表示のための入力、他方が端末への設定の入力です。両方が `Policies` の直下に並びます（[画面46-16c](#ch46-screen-verify-40-03-c)）。2つの保存先の役割分担を[図46-3](#figure-46-administrative-templates-04)に示します。

<a id="figure-46-administrative-templates-04" name="figure-46-administrative-templates-04"></a>

![図46-3 定義の置き場所と設定の置き場所](../images/46-administrative-templates-04.png)

**図46-3**　定義の置き場所と設定の置き場所

[図46-3](#figure-46-administrative-templates-04)のとおり、SYSVOL の `Policies` フォルダー配下には役割の異なる2つの保存先が存在します。`PolicyDefinitions`（Central Store）には言語に依存しない `*.admx` と言語ごとの `ja-JP\*.adml`・`en-US\*.adml` が置かれ、管理端末のエディターが参照します。一方、GPO ごとのフォルダーには Machine と User の `Registry.pol` が置かれ、対象端末の CSE が参照します。

実機で確かめる：[4.5 Registry.pol のヘッダーと保存された値を確認する](#ch46-observe-registry-pol)

<a id="ch46-observe-local-machine-registry-pol" name="ch46-observe-local-machine-registry-pol"></a>

#### 2.2.3 ローカル GPO の Machine フォルダー配下の表示

ローカル GPO のコンピューター側 `Registry.pol` は、隠しフォルダー `C:\Windows\System32\GroupPolicy\Machine` に保存されます（保存先一覧は[3.6節](#ch46-settings-limits)、ローカル GPO の構造は[第44章 2.3.2節](44-gpo-editor.md#ch44-domain-local-gpo-f450629)）。管理者として昇格した PowerShell では、次のコマンドで構成ファイルと更新日時を表示できます。

```powershell
Get-ChildItem 'C:\Windows\System32\GroupPolicy\Machine' -Force -ErrorAction SilentlyContinue |
    Select-Object Name,Length,LastWriteTime |
    Format-Table -AutoSize
```

<a id="ch46-screen-verify-40-17" name="ch46-screen-verify-40-17"></a>

![画面46-2 C:\Windows\System32\GroupPolicy\Machine 配下のファイル一覧](../images/captures/VERIFY-46-17.png)

**画面46-2**　C:\Windows\System32\GroupPolicy\Machine 配下のファイル一覧

[画面46-2](#ch46-screen-verify-40-17)では、`C:\Windows\System32\GroupPolicy\Machine` の照会結果が空で返っており、このメンバーサーバーではローカル GPO のコンピューター側管理用テンプレートが一度も保存されていないことが分かります。ローカル GPO の `Registry.pol` は `gpedit.msc` や `LGPO.exe` でローカル設定を保存した時点で作成されるため、ドメイン GPO を解除したのに端末に値が残る事象を切り分ける際は、このフォルダーにローカルの `Registry.pol` が存在していないかを確かめます。

<a id="ch46-definition-to-feature-b2f310a" name="ch46-definition-to-feature-b2f310a"></a>

#### 2.2.4 ペイロードを処理する CSE

Group Policy サービスは適用一覧、変更一覧、範囲外一覧、ユーザーまたはコンピューターのコンテキストを準備し、Registry CSE を呼びます。CSE は適切な Registry.pol を処理してローカルレジストリへ設定します。CSE の呼び出しと変更検出は Group Policy 基盤の処理条件に従い、すべての GPO が毎回無条件に再適用されるわけではありません。[[3]](#ch46-ref-3) 1回の処理でどの順に CSE が呼ばれたかは、GroupPolicy/Operational ログの 4016 で確かめられます。Windows 11（ビルド 26300）では、コンピューター側の更新で Registry CSE が Security の CSE より先に呼ばれます（[第42章 2.6.3節](42-core-group-policy.md#ch42-cse-processing-f1b73bd)）。管理用テンプレートの設定を処理する時期は、「Configure registry policy processing」で変えられます。既定では、多くの設定は GPO が変わったときだけ更新されます。「Process even if the Group Policy objects haven't changed」を選ぶと、変わっていなくても適用し直します。利用者が変えた値を戻したいときに使います。「Do not apply during periodic background processing」を選ぶと、変更は次のログオンか再起動まで反映されません。[[11]](#ch46-ref-11)

Windows ファイアウォールはポリシーの格納先のレジストリを監視していて、そこに書き込みや削除があると、構成が実際に変わったかどうかに関係なく、すべての規則と設定を読み直して Windows Filtering Platform（WFP）のフィルターを入れ替え、その間 [IPsec](../GLOSSARY.md#term-ipsec) の接続を切ります。「Process even if the Group Policy objects haven't changed」を有効にした端末では、この入れ替えがバックグラウンドの更新のたびに GPO の数だけ起こるため、このオプションには注意が要ります。処理の途中でエラーが起きると、設定が不完全なまま残ることがあります。その結果、グループポリシーで許可した通信が遮断される、ローカルのファイアウォール設定が適用される、IPsec の接続が失敗する、といった症状が出ることがあります。[[21]](#ch46-ref-21) この問題を避けるには、「Configure registry policy processing」を既定の未構成（構成済みなら無効）にしておきます。値の削除と書き直しをどうしても強制するときは、「Do not apply during periodic background processing」も選び、定期のバックグラウンド更新での処理を止めてください。[[21]](#ch46-ref-21)

CSE は Registry.pol の値をレジストリに書くだけで、その値に意味を与えるのは値を読む OS やアプリケーションです。そのため対象端末は、通常 ADMX の説明文を読んで動作を決めません。ADMX に Unsupported と書かれた機能は、CSE がレジストリ値を書けたからといって、対応機能とは言えません。OS やアプリケーションがそのキーと値を理解していなければ、値は読まれないままになります。

<a id="ch46-observe-registry-cse-registration" name="ch46-observe-registry-cse-registration"></a>

#### 2.2.5 Registry CSE（{35378EAC-...}）の登録の表示

`Registry.pol` を処理する Registry CSE（`{35378EAC-683F-11D2-A89A-00C04FBBCFA2}`、[3.6節](#ch46-settings-limits)）は、`Winlogon\GPExtensions` 配下に登録されています。クライアント端末またはメンバーサーバーでは、次のコマンドでサブキーの状態を表示できます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{35378EAC-683F-11D2-A89A-00C04FBBCFA2}' |
    Select-Object '(default)',DllName,NoGPOListChanges |
    Format-List
```

<a id="ch46-screen-verify-40-15" name="ch46-screen-verify-40-15"></a>

![画面46-3 Winlogon\GPExtensions 配下の Registry CSE サブキーの確認](../images/captures/VERIFY-46-15.png)

**画面46-3**　Winlogon\GPExtensions 配下の Registry CSE サブキーの確認

[画面46-3](#ch46-screen-verify-40-15)では、`{35378EAC-683F-11D2-A89A-00C04FBBCFA2}` キーに対する `Get-ItemProperty` がエラーを出さずに空でプロンプトへ戻っています。サブキー自体は存在しますが、[3.3.1節](#ch46-observe-disk-quota-cse-registration)の Disk Quota CSE（`dskquota.dll`）のような `DllName` 値を持たず、値数 0 の空キーとして登録されています。`DllName` がないことから、管理用テンプレートの `Registry.pol` 処理は、外部 DLL ではなく Group Policy Client サービス（`gpsvc`）の内部で行われると考えられます。

<a id="ch46-definition-to-feature-65ac79f" name="ch46-definition-to-feature-65ac79f"></a>

#### 2.2.6 値を使う機能

値を読む OS またはアプリケーションが、ポリシー用レジストリを読んで機能の動作を決めます。通常の設定よりポリシーを優先するか、値をいつ再読み込みするか、無効のときに何をするかは、値を読む側が実装しています。CSE が値を書いたことと、すでに動作中のプロセスが変更を反映したことは同じではありません。

さらに詳しく：[3.2 Registry.pol の物理形式](#ch46-registry-pol)、[3.3 専用の拡張が処理する設定](#ch46-dedicated-extensions)

実機で確かめる：[4.6.3 値はあるが機能が変わらない](#ch46-template-diagnosis-3502601)

<a id="ch46-central-store" name="ch46-central-store"></a>

### 2.3 Central Store とローカル定義

エディターに表示される設定は、管理端末がどこから ADMX と ADML を読むかで変わります。ドメインの管理者どうしで定義をそろえるための保存先が Central Store です。

<a id="ch46-central-store-50df57b" name="ch46-central-store-50df57b"></a>

#### 2.3.1 Central Store の場所

Central Store は、ドメインの SYSVOL の `Policies` フォルダーの下に、管理者が `PolicyDefinitions` という名前のフォルダーを作り、元のコンピューターの PolicyDefinitions のすべてのファイルをコピーして作ります。元になるのは、Windows 10/11 のクライアントの `C:\Windows\PolicyDefinitions` か、別に入手したテンプレートの `C:\Program Files (x86)\Microsoft Group Policy\<バージョン>\PolicyDefinitions` です。コピーの前に、元のファイルに最新の更新が入っていることを確かめます。模式的な場所は次のとおりです。[[1]](#ch46-ref-1)

```text
\\ad.example.com\SYSVOL\ad.example.com\Policies\PolicyDefinitions\
  *.admx
  ja-JP\*.adml
  en-US\*.adml
```

上の `ad.example.com` はドメイン名の例で、実際には自分のドメイン名になります。この例が示すのは、フォルダーの階層です。.adml は言語ごとのフォルダー（`en-US`、`ko-KR` など）に置き、使う言語のフォルダーをコピーします。[[1]](#ch46-ref-1) 全 ADMX と必要言語の ADML を、対応するセットとして管理します。ファイル名が同じというだけで、同じバージョンの組合せであるとは限りません。[3.1.4節](#ch46-admx-adml-e55e16c)の SearchOCR の例のように、名前が同じでもバージョンが違えば組み合わせられません。[[1]](#ch46-ref-1)

<a id="ch46-central-store-9015ad4" name="ch46-central-store-9015ad4"></a>

#### 2.3.2 Central Store の作成と更新は管理者が行う

Central Store は、管理者がファイルを配置したときに初めて作成・更新され、SYSVOL 複製によって他の DC へ届きます。DC を新しい OS で昇格したり、管理端末やローカルの .admx/.adml を更新したり、最新版 ADMX をダウンロードして GPO を編集したりしただけでは、SYSVOL 上の Central Store は切り替わりません。Vista 以降のこの仕様により、ネットワークの負荷とディスクの使用が抑えられ、異なる場所での変更による .admx と .adml の食い違いを防げます。[[1]](#ch46-ref-1)

GPO ごとの ADM フォルダーや `.adm` の写しは作られず、DC はそれらを保存も複製もしません。[[1]](#ch46-ref-1) Central Store があるとエディターはそちらの定義を使います（[2.3.4節](#ch46-central-store-874956f)）。そのため、管理端末のローカルにだけある製品の ADMX は、ドメインの GPO の編集では使われません。必要な OS・Office・Edge・第三者製品の定義は、中央の整合した集合へ追加します。Office などのアプリケーションの ADMX/ADML は、手元に保管しておくとよいです。[[1]](#ch46-ref-1)

<a id="ch46-observe-central-vs-local-admx" name="ch46-observe-central-vs-local-admx"></a>

#### 2.3.3 SYSVOL Central Store とローカル PolicyDefinitions の ADMX 配置の表示

SYSVOL 上の Central Store（`PolicyDefinitions`）と管理側ローカルの `C:\Windows\PolicyDefinitions` は別々に保守されるため、追加製品のテンプレートを配置すると `.admx` ファイルの件数に差が生じます。次のコマンドで双方の件数とローカルの代表一覧を表示できます。

```powershell
$cs = '\\ad.example.com\SYSVOL\ad.example.com\Policies\PolicyDefinitions'
[pscustomobject]@{
    CentralStoreExists = (Test-Path $cs)
    AdmxCount          = (Get-ChildItem $cs -Filter '*.admx' -ErrorAction SilentlyContinue).Count
    LocalAdmxCount     = (Get-ChildItem 'C:\Windows\PolicyDefinitions' -Filter '*.admx').Count
} | Format-List
Get-ChildItem 'C:\Windows\PolicyDefinitions' -Filter '*.admx' |
    Select-Object -First 8 Name,Length |
    Format-Table -AutoSize
```

<a id="ch46-screen-verify-40-11" name="ch46-screen-verify-40-11"></a>

![画面46-4 SYSVOL PolicyDefinitions の存在確認とローカル ADMX ファイル件数・一覧](../images/captures/VERIFY-46-11.png)

**画面46-4**　SYSVOL PolicyDefinitions の存在確認とローカル ADMX ファイル件数・一覧

[画面46-4](#ch46-screen-verify-40-11)の値は次のとおりです。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `CentralStoreExists` | `True` | Central Store の `PolicyDefinitions` がある |
| `AdmxCount` | `226` | Central Store の `.admx` の件数 |
| `LocalAdmxCount` | `224` | DC ローカルの `.admx` の件数 |
| 件数の差 | 2 件（226 − 224） | Central Store にだけある `.admx` の数 |
| ローカルの先頭 8 件 | `AccountNotifications.admx`（`1405`）から `appv.admx`（`34844`）まで | 機能単位に分かれた ADMX ファイルと、そのサイズ（`Length`） |

Central Store に Microsoft Edge 用のテンプレート（`msedge.admx` と `msedgeupdate.admx` の2件）が加えられ、ローカル定義と件数差が生じています。Central Store がある環境ではローカル側の 224件ではなく Central Store 側の 226件が使われるため、追加テンプレートは Central Store 側で一元保守します。

<a id="ch46-central-store-874956f" name="ch46-central-store-874956f"></a>

#### 2.3.4 参照先の選択

ドメイン GPO の編集ツールは Central Store がある場合、既定で中央の定義を使います。Central Store がない場合は管理端末のローカル PolicyDefinitions を使います。ローカル GPO の編集はその端末の定義を基準にするため、ドメイン編集と同じ集合になっているとは限りません。[[1]](#ch46-ref-1)[[2]](#ch46-ref-2)

管理端末のレジストリ `HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Microsoft\Windows\Group Policy` の `EnableLocalStoreOverride`（REG_DWORD）で、ドメイン GPO の編集でもローカルの定義を使えます。0（既定）なら、SYSVOL の PolicyDefinitions があればそれを使い、1ならいつもローカルの PolicyDefinitions を使います。[[2]](#ch46-ref-2) この設定は更新（KB2917033）で使えるようになりました。[[1]](#ch46-ref-1) 用途は、組み立てた新しい定義の集合を Central Store に入れる前に管理端末で試すことと、最新の Central Store にない古い設定（古いバージョンの Office の設定など）を古い定義で編集することです。[[1]](#ch46-ref-1) これはその管理端末の参照先を変えるだけで、Central Store は更新しません。通常の共同編集では同じ定義集合を使うことが重要なので、例外を使う場合は目的、使用するバージョン、対象 GPO を記録します。[[2]](#ch46-ref-2)

同じ GPO を違う定義で編集すると、[2.2.1節](#ch46-definition-to-feature-b9913e7)の例のように、同じ値が別の状態に見えたり、入力欄や解除のときに消す値が違ったりします。どの定義で保存したかが分からないと、後から設定の意味を判断できません。そのため、同じ GPO を編集する管理端末では、同じ定義の集合を使います。

エディターがどの場所の定義を参照するかは、一定の判断順序で決まります（[図46-4](#figure-46-administrative-templates-06)）。

<a id="figure-46-administrative-templates-06" name="figure-46-administrative-templates-06"></a>

![図46-4 エディターが使う定義の参照先](../images/46-administrative-templates-06.png)

**図46-4**　エディターが使う定義の参照先

[図46-4](#figure-46-administrative-templates-06)のとおり、ローカル GPO を編集するときは編集端末のローカル定義が使われます。ドメイン GPO を編集する場合は、まず `EnableLocalStoreOverride` が 1 であればローカル定義を優先し、そうでなければ Central Store の有無を確認します。Central Store があれば中央の定義を使い、存在しない場合だけ管理端末のローカル定義へフォールバックします。

実機で確かめる：[4.2.1 Central Store を作る前（Test-Path が False）](#ch46-screen-verify-40-03-a-section)

<a id="ch46-observe-local-store-override" name="ch46-observe-local-store-override"></a>

#### 2.3.5 EnableLocalStoreOverride 設定と Central Store の存在の表示

エディターの参照先は、リモートサーバー管理ツール（RSAT）を導入したクライアント端末や DC などの管理端末にある `EnableLocalStoreOverride` レジストリ値（[3.6節](#ch46-settings-limits)）と SYSVOL 上の Central Store の有無で決まります。次のコマンドで両方の状態を並べて表示できます。

```powershell
$p = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Group Policy'
$v = Get-ItemProperty $p -Name EnableLocalStoreOverride -ErrorAction SilentlyContinue
"EnableLocalStoreOverride: $(if($v){$v.EnableLocalStoreOverride}else{'(not set -> uses Central Store when present)'})"
"Central Store exists: $(Test-Path '\\ad.example.com\SYSVOL\ad.example.com\Policies\PolicyDefinitions')"
```

<a id="ch46-screen-verify-40-10" name="ch46-screen-verify-40-10"></a>

![画面46-5 EnableLocalStoreOverride 未設定状態と SYSVOL Central Store の存在確認](../images/captures/VERIFY-46-10.png)

**画面46-5**　EnableLocalStoreOverride 未設定状態と SYSVOL Central Store の存在確認

[画面46-5](#ch46-screen-verify-40-10)では、`EnableLocalStoreOverride` が未設定（`(not set -> uses Central Store when present)`）であり、続く SYSVOL 上の `PolicyDefinitions` に対する `Test-Path` が `True` を返しています。[図46-4](#figure-46-administrative-templates-06)の判定順序のとおり、`EnableLocalStoreOverride` が未設定または `0` のときは SYSVOL の Central Store が、`1` のときは編集端末の `C:\Windows\PolicyDefinitions` が参照されます。一時的に `1` を設定して試験した場合は、確認後に値を削除するか `0` に戻します。

<a id="ch46-central-store-4100649" name="ch46-central-store-4100649"></a>

#### 2.3.6 配布元と更新方針

ADMX のダウンロードパッケージは Central Store 向けであり、`C:\Windows\PolicyDefinitions` のファイルをパッケージで置き換えることはサポートされません。[[1]](#ch46-ref-1) ダウンロードしたパッケージは Central Store の組み立てに使い、OS 標準のフォルダーには手を入れません。

中央の更新では、現用のフォルダーへバージョンの異なるファイルを順番に上書きしていくより、新しいフォルダーを組み立てて切り替えるほうがよいです。上書きで足していくと、[3.1.1節](#ch46-admx-adml-b2bcd12)・[3.1.4節](#ch46-admx-adml-e55e16c)のエラー（重複した名前空間、ADML と ADMX の食い違い）が起きます。まっさらなフォルダーから組み立てれば、これを避けられます。[[1]](#ch46-ref-1) 具体的な手順は次のとおりです。

1. バージョンを表す名前の新しいフォルダー（例：`PolicyDefinitions-24H2`）を作り、OS の基本のリリースのファイルをコピーします。
2. OS の拡張やアプリケーションの ADMX/ADML を加えます。
3. 現在の `PolicyDefinitions` を前のバージョンの名前（例：`PolicyDefinitions-23H2`）に変え、新しいフォルダーを `PolicyDefinitions` に変えます。

この手順なら、重大な問題が起きたときに古いフォルダーへ戻せます。上書きで足していく方法と、組み立て直す方法の違いを[図46-5](#figure-46-administrative-templates-07)で比べます。

<a id="figure-46-administrative-templates-07" name="figure-46-administrative-templates-07"></a>

![図46-5 定義の更新方法：上書きと組み立て直し](../images/46-administrative-templates-07.png)

**図46-5**　定義の更新方法：上書きと組み立て直し

[図46-5](#figure-46-administrative-templates-07)のとおり、現用のフォルダーへ新しいファイルを直接上書きする方法では、バージョンの異なるファイルが混在し、重複した名前空間や ADMX と ADML の食い違いによってエディターでエラーが起きやすくなります。一方、新しいフォルダーに整合した一式を組み立ててからフォルダー名を入れ替える方法なら、問題が起きたときも前のバージョン名のフォルダーへ戻して切り戻せます。

<a id="ch46-central-store-143b938" name="ch46-central-store-143b938"></a>

#### 2.3.7 複製と切り戻し

Central Store も SYSVOL のファイルであり、分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）で他 DC へ複製されます（[第13章 2.1節](13-sysvol-dfsr.md#ch13-sysvol-role)）。複製には時間がかかるため、切り替えの直後は、DC ごとに新旧の定義が違うことがあり、別の DC につないだエディターでは違う定義が見えます。そこで、ADMX と ADML のすべてが必要な DC へ届いたことと、各言語でエディターが開けることを確かめてから使います。

古い集合を保管すると、名称が消えた既存設定を調べる際に役立ちます。しかし切り戻しは定義の切り戻しであり、更新後に作成した GPO ペイロードを自動で巻き戻すわけではありません。定義と Registry.pol は別のものだからです。定義の保護と GPO Backup は別々に行います。新しい集合で問題がなくなったら、古いフォルダーを SYSVOL の外のアーカイブに移します。SYSVOL に置いたままにすると複製の対象になり続け、複製の量と管理の負荷が増えるからです。[[1]](#ch46-ref-1) Central Store を更新する主体と、エディターが定義を読む先の関係を[図46-6](#figure-46-administrative-templates-02)に示します。

<a id="figure-46-administrative-templates-02" name="figure-46-administrative-templates-02"></a>

![図46-6 Central Store の管理境界](../images/46-administrative-templates-02.png)

**図46-6**　Central Store の管理境界

[図46-6](#figure-46-administrative-templates-02)から分かるとおり、Central Store は OS や製品の更新によって自動で差し替わることはなく、管理者が整合した定義一式を配置して更新します。エディターは既定で Central Store を参照し、中央の定義が存在しないときだけ管理端末のローカル定義を使います。なお、エディターが保存する設定値は別の Registry.pol に入るため、Central Store の定義を更新しても既存の保存値は変わりません。運用では、Central Store フォルダーの[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）と全 DC 間の複製一致もあわせて確かめてください。

<a id="ch46-observe-central-store-sync" name="ch46-observe-central-store-sync"></a>

#### 2.3.8 Central Store の ACL と全 DC 間の ADMX/ADML 内容一致の表示

SYSVOL 上の `PolicyDefinitions`（Central Store）の NTFS ACL と、書き込み可能な 4台の DC 間での `.admx`・`.adml` ファイルの複製一致は、次のコマンドでまとめて表示できます（権限の考え方は[3.4節](#ch46-template-security)）。

```powershell
icacls '\\dc01.ad.example.com\SYSVOL\ad.example.com\Policies\PolicyDefinitions' |
    Select-Object -First 12
$dcs = 'dc01','dc02','dc03','dc04'
$rows = foreach ($dc in $dcs) {
    $root = "\\$dc.ad.example.com\SYSVOL\ad.example.com\Policies\PolicyDefinitions"
    if (Test-Path $root) {
        $files = Get-ChildItem $root -Recurse -File |
            Where-Object { $_.Extension -in '.admx','.adml' } |
            Sort-Object FullName
        $concat = ($files | ForEach-Object {
            $rel = $_.FullName.Substring($root.Length)
            "$rel|$($_.Length)|$((Get-FileHash $_.FullName -Algorithm SHA256).Hash)"
        }) -join "`n"
        $sha = [BitConverter]::ToString(
            [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($concat))
        ).Replace('-','').Substring(0,16)
        [pscustomobject]@{ DC=$dc; Files=$files.Count; TreeHash16=$sha; Status='OK' }
    } else {
        [pscustomobject]@{ DC=$dc; Files=0; TreeHash16=''; Status='Unreachable' }
    }
}
$rows | Format-Table -AutoSize
```

<a id="ch46-screen-verify-40-07" name="ch46-screen-verify-40-07"></a>

![画面46-6 Central Store の ACL と書き込み可能な 4台の DC の ADMX/ADML 454件のハッシュ一致](../images/captures/VERIFY-46-07.png)

**画面46-6**　Central Store の ACL と書き込み可能な 4台の DC の ADMX/ADML 454件のハッシュ一致

[画面46-6](#ch46-screen-verify-40-07)の値は次のとおりです。

| 項目 | 画面の値 | 読み方 |
| --- | --- | --- |
| `Authenticated Users`（ACL） | `(I)(RX)` | 読み取りと実行が継承で付与されている |
| `Administrators`、`SYSTEM`（ACL） | `(I)(F)` | フルコントロールが継承で付与されている |
| `Group Policy Creator Owners`（ACL） | `(I)(RX,W)` | 読み取り・実行と書き込みが継承で付与されている |
| ハッシュ比較の `Files` | `454`（4台とも） | `.admx` と `.adml` の合計ファイル数が一致している |
| ハッシュ比較の `TreeHash16` | `7127525D766D2827`（4台とも） | 相対パス・サイズ・SHA-256 を結合した集約ハッシュが一致している |
| ハッシュ比較の `Status` | `OK`（4台とも） | 各 DC の `PolicyDefinitions` に到達できた |

NTFS ACL では、親の `Policies` フォルダーからの継承のままでは GPO 作成権限を持つ `Group Policy Creator Owners` にも Central Store への書き込みが許されるため、定義の更新主体をドメイン管理者だけに限定する運用では、`PolicyDefinitions` の継承を切って `Group Policy Creator Owners` を読み取り専用にします（3.4節）。ハッシュが書き込み可能な4台の DC すべてで一致しているため、DFSR による Central Store の複製は完了しています。[読み取り専用ドメインコントローラー](../GLOSSARY.md#term-rodc)（RODC）を配置している環境では RODC も SYSVOL の読み取り専用[レプリカ](../GLOSSARY.md#term-replica)を持つため、全 DC の一致を確かめる際は `$dcs` に `rodc01` も加えて照合します。

さらに詳しく：[3.1 ADMX と ADML の論理構造](#ch46-admx-adml)、[3.4 セキュリティと通信](#ch46-template-security)

実機で確かめる：[4.2 エディターが参照する定義の場所を確認する](#ch46-observe-central-store)

<a id="ch46-registry-processing" name="ch46-registry-processing"></a>

### 2.4 適用と競合の処理

Registry.pol に保存された値は、端末の Group Policy サービスが適用する GPO を選び、Registry CSE が処理して初めてレジストリに書かれます。複数の GPO が同じ値を書くときの結果も、この段階で決まります。

<a id="ch46-registry-processing-21f59f9" name="ch46-registry-processing-21f59f9"></a>

#### 2.4.1 GPO の取得

Group Policy 基盤は、ローカル、サイト、ドメイン、[組織単位](../GLOSSARY.md#term-ou)（OU）の順に GPO を処理する LSDOU の規則に従って適用順を組み立てます。さらにリンク順序、Enforced、継承ブロック、セキュリティフィルター、Windows Management Instrumentation（WMI）フィルターを評価して対象 GPO の一覧を作ります（[第42章 2.2節](42-core-group-policy.md#ch42-gpo-selection)、[2.3節](42-core-group-policy.md#ch42-security-wmi-filtering)）。その後 Registry CSE へ関連する GPO 情報を渡します。CSE がレジストリの全キーを [Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）検索して取得するわけではなく、GPC と GPT の役割は分かれています。[[3]](#ch46-ref-3)

コンピューター設定は HKLM に、ユーザー設定はユーザーの HKCU に書き込みます。MS16-072（[第42章 2.3.2節](42-core-group-policy.md#ch42-security-wmi-filtering-5f81b20)）以降はユーザー GPO の取得にコンピューターのセキュリティコンテキストを用いるため、対象ユーザーの Read/Apply に加え、ログオン先コンピューターの Read も必要です。取得主体がコンピューターだから User 設定が HKLM へ書かれるわけではありません。[[6]](#ch46-ref-6)

<a id="ch46-observe-hkcu-vs-hklm-policies" name="ch46-observe-hkcu-vs-hklm-policies"></a>

#### 2.4.2 HKCU\Software\Policies と HKLM\SOFTWARE\Policies の分離構造の表示

クライアント端末では、ユーザー構成の適用先（`HKCU:\Software\Policies`）とコンピューター構成の適用先（`HKLM:\SOFTWARE\Policies`）が独立したサブキーとして構成されます（ポリシー キーの構造は[2.5.4節](#ch46-policy-states-f9aac1b)）。次のコマンドで双方のサブキー一覧を表示できます。

```powershell
Get-ChildItem 'HKCU:\Software\Policies\Microsoft\Windows' -ErrorAction SilentlyContinue |
    Select-Object -First 10 PSChildName |
    Format-Table -AutoSize
Get-ChildItem 'HKLM:\SOFTWARE\Policies\Microsoft' -ErrorAction SilentlyContinue |
    Select-Object -First 10 PSChildName |
    Format-Table -AutoSize
```

<a id="ch46-screen-verify-40-20" name="ch46-screen-verify-40-20"></a>

![画面46-7 クライアント端末における HKCU・HKLM 双方の Policies サブキー一覧](../images/captures/VERIFY-46-20.png)

**画面46-7**　クライアント端末における HKCU・HKLM 双方の Policies サブキー一覧

[画面46-7](#ch46-screen-verify-40-20)の上段では `HKCU:\Software\Policies\Microsoft\Windows` 配下にユーザー単位の `CloudContent`・`CurrentVersion`・`DataCollection` が並び、下段では `HKLM:\SOFTWARE\Policies\Microsoft` 配下に端末全体の `SystemCertificates`・`TPM`・`Windows`・`Windows Defender`・`Windows NT`・`WindowsFirewall` などが並んでいます。同じ `DataCollection` のようなサブキー名でも `User\Registry.pol` 由来は `HKCU`、`Machine\Registry.pol` 由来は `HKLM` に独立して書かれるため、調査時はどちらの構成クラスで設定したかに合わせて確認先のハイブを選びます。

<a id="ch46-registry-processing-7e009f4" name="ch46-registry-processing-7e009f4"></a>

#### 2.4.3 同じ値に対する競合

同じ対象ハイブ・キー・値名に対して複数 GPO が異なる値を定義した場合、通常は優先度の高い適用可能 GPO の値が結果となります。互いに別の値名なら共存できます。GPO を1つ適用したら他 GPO の全レジストリ設定が消えるというモデルではありません。

Computer と User の同名設定を両方定義した場合、最終的に機能がどちらを採用するかは製品の仕様によって決まります。CSE は HKLM と HKCU にそれぞれ値を書くだけで、どちらを使うかは値を読むプログラムが決めるからです。HKLM と HKCU の値を CSE が汎用的に1つへマージするわけではありません。仕様は多くの場合、その設定の説明（Help）に書かれています。たとえば「Download missing COM components」はコンピューターの構成とユーザーの構成の両方にあり、両方を構成すると Computer Configuration の設定が優先すると説明されています。[[13]](#ch46-ref-13) 同じ設定が複数の場所に現れたときに端末へどう反映されるかを[図46-7](#figure-46-administrative-templates-09)で比較します。

<a id="figure-46-administrative-templates-09" name="figure-46-administrative-templates-09"></a>

![図46-7 同じ設定が複数の場所に現れたときの結果](../images/46-administrative-templates-09.png)

**図46-7**　同じ設定が複数の場所に現れたときの結果

[図46-7](#figure-46-administrative-templates-09)では3つの場合を比較しています。同じ値の名前が複数の GPO にある場合は優先度の高い GPO B の値が残り、別の値の名前であればどちらの値も端末に届きます。Computer と User に同名の設定がある場合は、CSE が HKLM と HKCU へ別々に書き込むため、どちらを採用するかは値を読む機能側の仕様（多くは設定の Help に記載）次第です。たとえば「Download missing COM components」を両方構成した場合は、Computer Configuration が優先されます。

実機で確かめる：[4.3 親子 OU の GPO リンクにおける継承の優先順位を確認する](#ch46-observe-parent-child-gpo-override)

<a id="ch46-registry-processing-054067a" name="ch46-registry-processing-054067a"></a>

#### 2.4.4 リストと複数値

リストを持つ設定は、複数のレジストリ値やサブキーを生成する場合があります。そのため、優先度の低い GPO が書いたリストの一部が、優先度の高い GPO の主値だけの変更では消えずに残ることがあります。一方で、定義が古い値を消す規則を持つ場合もあり、結果は定義ごとに異なります。したがって、個々の定義と、製品がそのリストをどう読むかを確認します。「LSDOU だからリストは常に和集合」または「常に全置換」と一律に断定しません。

<a id="ch46-registry-processing-44cfd04" name="ch46-registry-processing-44cfd04"></a>

#### 2.4.5 変更検出

Group Policy 基盤は GPO 一覧と世代、拡張の処理履歴、明示した再処理条件などを使います。通常は変更がなければ処理を省略しますが、[2.2.4節](#ch46-definition-to-feature-b2f310a)で見たように、変更がなくても再処理する設定もあります。[[3]](#ch46-ref-3)[[11]](#ch46-ref-11) 端末は GPC と GPT のバージョンで GPO の変更を判断します（[第42章 3.2.2節](42-core-group-policy.md#ch42-gpt-versions-beb40b1)）。そのため、Registry.pol を直接編集して世代・拡張情報を更新しなければ、バージョンが上がらず、端末は変わっていないと判断して処理を省くことがあります。

gpupdate は処理の要求であり、ADMX ファイルを端末へインストールする操作ではありません。`/force` は再処理を要求しますが、製品が値を即座に再読み込みする保証はありません。値がレジストリに書かれたことと、機能の動作が変わったことは別の事実です。そのため、まず現在の値と機能の動作を読み取りで確かめ、設定を変えた後に、もう一度、値と機能の動作を別々に確かめます。

<a id="ch46-observe-registry-cse-reprocess-policy" name="ch46-observe-registry-cse-reprocess-policy"></a>

#### 2.4.6 Registry CSE の NoGPOListChanges ポリシー キーの表示

GPO に変更がない更新時でも `Registry.pol` を再適用するか、定期バックグラウンド更新を抑止するかは、クライアント端末またはメンバーサーバーの `HKLM:\SOFTWARE\Policies\Microsoft\Windows\Group Policy\{35378EAC-683F-11D2-A89A-00C04FBBCFA2}` で制御されます（既定と値の定義は[2.2.4節](#ch46-definition-to-feature-b2f310a)と[3.6節](#ch46-settings-limits)）。現在の構成は次のコマンドで表示できます。

確認コマンドの例：

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Group Policy\{35378EAC-683F-11D2-A89A-00C04FBBCFA2}' -ErrorAction SilentlyContinue |
    Select-Object NoGPOListChanges,NoBackgroundPolicy |
    Format-List
```

<a id="ch46-screen-verify-40-16" name="ch46-screen-verify-40-16"></a>

![画面46-8 Policies\Microsoft\Windows\Group Policy\{35378EAC-...}の制御値](../images/captures/VERIFY-46-16.png)

**画面46-8**　Policies\Microsoft\Windows\Group Policy\{35378EAC-...}の制御値

[画面46-8](#ch46-screen-verify-40-16)では、対象キーが存在せず出力が空で戻っており、「Configure registry policy processing」ポリシーが未構成の既定状態であることを示しています。管理用テンプレートは低速リンク時も常に適用されるため、「Configure registry policy processing」には `NoSlowLink` のチェックボックスはありません。各制御値（`NoGPOListChanges`・`NoBackgroundPolicy`）の意味は3.6節にまとめています。試験後に元の状態へ戻すときは、「Configure registry policy processing」を「未構成」に戻して `gpupdate /force` を実行してください。

さらに詳しく：[3.3 専用の拡張が処理する設定](#ch46-dedicated-extensions)、[3.6 設定値・既定値・上限の一覧](#ch46-settings-limits)

<a id="ch46-policy-states" name="ch46-policy-states"></a>

### 2.5 有効・無効・未構成と解除

エディターで選ぶ有効・無効・未構成は、それぞれ Registry.pol に保存される内容が違います。その違いが、設定を解除したときに端末に何が残るかを決めます。3つの状態の違いを[図46-8](#figure-46-administrative-templates-10)で比べます。

<a id="figure-46-administrative-templates-10" name="figure-46-administrative-templates-10"></a>

![図46-8 有効・無効・未構成で保存される内容](../images/46-administrative-templates-10.png)

**図46-8**　有効・無効・未構成で保存される内容

[図46-8](#figure-46-administrative-templates-10)のとおり、「Remove Run menu from Start Menu」の例では、状態ごとに Registry.pol の保存内容と端末への反映結果が明確に分かれます（`Get-GPRegistryValue` の読み取り結果は[画面46-18a](#ch46-screen-verify-40-05-a)から[画面46-18c](#ch46-screen-verify-40-05-c)で確認できます）。有効にすると値（`NoRun` の 1）が保存されて `PolicyState` は `Set` になります。無効にすると定義に従って値を消す指示か別の値が保存され、この例では削除指示として `PolicyState` が `Delete` になります。未構成ではその GPO に項目自体がなく、`Get-GPRegistryValue` でも設定は見つかりません。

<a id="ch46-policy-states-3ac909b" name="ch46-policy-states-3ac909b"></a>

#### 2.5.1 有効

有効は ADMX の有効時の定義に従うペイロードを保存します。たとえば「Remove Run menu from Start Menu」は「禁止する」型のポリシーで、有効にすると `NoRun` に 1 が保存され（[画面46-18a](#ch46-screen-verify-40-05-a)）、ファイル名を指定して実行する機能は使えなくなります。このように、エディターで「有効」を選ぶことは、機能が有効になることと同じではありません。「有効」が機能に何をするかは、ADMX の定義、追加要素、範囲、依存する設定で決まります。

<a id="ch46-policy-states-383bbb5" name="ch46-policy-states-383bbb5"></a>

#### 2.5.2 無効

無効は、ADMX の無効時の定義（`disabledValue` など）に従う別の値、または削除操作を `Registry.pol` に保存します。無効時の値が定義されていないポリシーでは、値を削除する特殊レコード（`**Del.<値名>`。[3.2.2節](#ch46-registry-pol-c765e70)）が保存され、`Get-GPRegistryValue` では `PolicyState` が `Delete` として返ります（[画面46-18b](#ch46-screen-verify-40-05-b)）[[7]](#ch46-ref-7)[[9]](#ch46-ref-9)。一方、0 などの明示的な無効値を書く定義もあり、[2.2.1節](#ch46-definition-to-feature-b9913e7)の WindowsDefender の例では無効のときに書く値が定義のバージョンで変わりました。[[12]](#ch46-ref-12) 無効は未構成とは違います。下位の GPO で無効を定義すれば上位 GPO の有効定義を競合で上書きできますが、未構成ではその GPO で項目を定義しないため上位の有効が残ります。

実機で確かめる：[4.4 有効・無効・未構成で保存される内容を確認する](#ch46-observe-policy-states)

<a id="ch46-policy-states-e9b4d2d" name="ch46-policy-states-e9b4d2d"></a>

#### 2.5.3 未構成

未構成はその GPO から当該設定を定義しない状態です。未構成にすると、その GPO の Registry.pol から項目がなくなります（[画面46-18c](#ch46-screen-verify-40-05-c)）。以前保存した値がペイロードから除去された後、対象端末で何が残るかは、ほかの GPO がその値を定義しているか、その値がポリシー キーにあるか（[2.5.4節](#ch46-policy-states-f9aac1b)）、製品が通常の設定をどう持っているかで決まります。したがって、未構成にしても、利用者の元の設定が必ず完全に戻るとは限りません。

<a id="ch46-policy-states-f9aac1b" name="ch46-policy-states-f9aac1b"></a>

#### 2.5.4 ポリシー キーと通常設定

典型的なポリシー キーは `HKLM`／`HKCU` の `Software\Policies` や `Software\Microsoft\Windows\CurrentVersion\Policies` です。グループポリシーが完全にサポートする設定は、この 2つのレジストリのキーを使う必要があります。ほかのキー（通常設定の領域）を使うものは preferences と呼ばれ、完全にはサポートされません。[[11]](#ch46-ref-11) 対応機能はこのポリシーを通常の利用者設定より優先して読むことが多いです。Windows Server 2025 の端末では、GPO から値を取り除いて端末で処理すると、ポリシー キーの値は端末からも消え、ほかに値のなかったキーも消えます（[画面46-21d](#ch46-screen-verify-40-06-d)）。ポリシーがなくなれば機能が通常設定を使う設計もありますが、その通常設定値を CSE が以前の完全なスナップショットとして復元するとは限りません。[[8]](#ch46-ref-8)

端末には、コンピューター側で適用したポリシーの値の一覧が別のファイルに残っています。Windows 11（ビルド 26300）の `C:\ProgramData\ntuser.pol`（隠し・システム・読み取り専用の属性）は、先頭が `Registry.pol` と同じ `PReg` の形式です。中には、適用されている GPO ごとに、注釈の項目と値の項目が並びます。注釈の項目は、キーが `Software\Policies\Microsoft\Windows\Group Policy Objects\{GPO の GUID}` で、`**Comment:GPO Name: <GPO名>` の形で GPO の名前を持ちます。その後に、その GPO が書いた値の項目（例：`Software\Policies\Microsoft\Windows NT\Terminal Services` の `fDenyTSConnections`）が続きます。ローカル GPO の項目も含まれ、その注釈の項目のキーは `...\Group Policy Objects\Local Group Policy` です。`gpupdate /target:computer /force` を実行すると、更新時刻が最後に実行した処理の時刻に変わります。利用者のプロファイルのフォルダーには `ntuser.pol` がなく、`C:\ProgramData\Microsoft\Group Policy\History` のフォルダーもありません。

書き込み先がポリシー キーか、通常設定の領域かによって、GPO を未構成に戻したときやリンクを外したときの端末の状態は大きく変わります。

| 書き込み先のレジストリ領域 | 例 | GPO 解除・未構成後の端末の状態 | 確認と元に戻す手順 |
| --- | --- | --- | --- |
| ポリシー キー | `HKLM\SOFTWARE\Policies\...`、`HKCU\Software\Microsoft\Windows\CurrentVersion\Policies\...` | GPO 解除後の `gpupdate` で、GPO が書いた**値が削除される**（Windows Server 2025 の端末での結果。[画面46-21d](#ch46-screen-verify-40-06-d)） | `reg query` でキー／値が消えたことを確かめる |
| 通常設定の領域（タトゥーイング） | 上記以外の独自キーやアプリ既定キー（例：`HKLM\SOFTWARE\Contoso\...`） | GPO を未構成に戻したりリンクを外したりしても**値が端末に残り続ける**（[画面46-20](#ch46-screen-verify-46-21)） | 値を消すには GPO で明示的に無効化・削除指定を行うか、端末側で手動またはスクリプトで削除する |

削除されるのは、GPO が書いた値です。Windows Server 2025 では、どの GPO も書いていない値を `HKLM\SOFTWARE\Policies` の下に手で作ると、その値は `gpupdate /target:computer /force` の後も残ります。

「Policies」という名前のキーであっても、すべてのサブキーで利用者の書き込みが拒否されるとは限りません。利用者が変更できるかは実際のセキュリティ記述子と機能の実装を確認します。

<a id="ch46-observe-policies-acl" name="ch46-observe-policies-acl"></a>

#### 2.5.5 HKCU および HKLM の Policies レジストリキーの ACL の表示

ポリシー キーである `HKCU:\Software\Policies` と `HKLM:\SOFTWARE\Policies`（[3.6節](#ch46-settings-limits)）は、一般利用者や `Authenticated Users` による書き換えを防ぐ ACL で保護されています。クライアント端末では次のコマンドで ACL を表示できます。

```powershell
"=== HKCU:\Software\Policies ==="
(Get-Acl 'HKCU:\Software\Policies').Access |
    Format-Table IdentityReference,RegistryRights,AccessControlType,IsInherited -AutoSize
"=== HKLM:\SOFTWARE\Policies ==="
(Get-Acl 'HKLM:\SOFTWARE\Policies').Access |
    Select-Object -First 8 |
    Format-Table IdentityReference,RegistryRights,AccessControlType,IsInherited -AutoSize
```

<a id="ch46-screen-verify-40-08-a" name="ch46-screen-verify-40-08-a"></a>

![画面46-9a HKCU:\Software\Policies の ACL（前半）](../images/captures/VERIFY-46-08-a.png)

**画面46-9a**　HKCU:\Software\Policies の ACL（前半）

<a id="ch46-screen-verify-40-08-b" name="ch46-screen-verify-40-08-b"></a>

![画面46-9b HKLM:\SOFTWARE\Policies の ACL（後半）](../images/captures/VERIFY-46-08-b.png)

**画面46-9b**　HKLM:\SOFTWARE\Policies の ACL（後半）

[画面46-9a](#ch46-screen-verify-40-08-a)では、ユーザー自身のハイブにある `HKCU:\Software\Policies` であってもサインイン中の一般利用者アカウントには `ReadKey` のみが許可され、`FullControl` を持つのは `NT AUTHORITY\SYSTEM` と `BUILTIN\Administrators` に限られています。[画面46-9a](#ch46-screen-verify-40-08-a)の `HKLM:\SOFTWARE\Policies` の部分でも同様に `Authenticated Users` は `ReadKey`（読み取り専用）であり、一般利用者がポリシー キーの値を手元で書き換えて制限を回避できない構造になっていることが確認できます。[画面46-9b](#ch46-screen-verify-40-08-b)は `HKLM:\SOFTWARE\Policies` の続きで、`NT AUTHORITY\SYSTEM`、`BUILTIN\Administrators`、`ALL APPLICATION PACKAGES` の行が並びます。

<a id="ch46-observe-hklm-policies-windows-keys" name="ch46-observe-hklm-policies-windows-keys"></a>

#### 2.5.6 HKLM\SOFTWARE\Policies\Microsoft\Windows 配下の適用済みポリシー キーの表示

管理用テンプレートなどによってクライアント端末に作成された `HKLM:\SOFTWARE\Policies\Microsoft\Windows` 配下のサブキーは、エディター上のカテゴリ階層ではなく各 ADMX 定義の `key` 属性に従って並びます（カテゴリの仕組みは[3.1.1節](#ch46-admx-adml-b2bcd12)）。次のコマンドでサブキー一覧を表示できます。

```powershell
Get-ChildItem 'HKLM:\SOFTWARE\Policies\Microsoft\Windows' -ErrorAction SilentlyContinue |
    Select-Object -First 12 PSChildName |
    Format-Table -AutoSize
```

<a id="ch46-screen-verify-40-19" name="ch46-screen-verify-40-19"></a>

![画面46-10 クライアント端末の HKLM\SOFTWARE\Policies\Microsoft\Windows サブキー一覧](../images/captures/VERIFY-46-19.png)

**画面46-10**　クライアント端末の HKLM\SOFTWARE\Policies\Microsoft\Windows サブキー一覧

[画面46-10](#ch46-screen-verify-40-19)では、`Policies\Microsoft\Windows` の直下に `Appx`、`BITS`、`Bowser`、`CurrentVersion`、`DataCollection`、`EnhancedStorageDevices`、`IPSec`、`Network Connections`、`NetworkProvider`、`Sudo` などのコンポーネント別サブキーが並んでいます。エディター上のカテゴリ階層（`System` や `Windows Components` など）がそのままレジストリ階層になるのではなく、各 ADMX ポリシー定義の `key` 属性で指定されたコンポーネント名ごとにサブキーが作られることが確認できます。

<a id="ch46-policy-states-ec3f119" name="ch46-policy-states-ec3f119"></a>

#### 2.5.7 永続設定と Preferences の違い

旧 ADM では、ポリシー キーの外へ書かれた値がポリシー除去後も残る挙動を preference や tattooing と説明しました。この歴史的用語は、現在の[グループポリシー基本設定](../GLOSSARY.md#term-gpp)（GPP）とは別のものです。GPP は項目の Action、Apply once、範囲外の削除などを持つ別の処理モデルです（[第44章 3.1.4節](44-gpo-editor.md#ch44-extension-payloads-66962f7)、[第56章 2.1節](56-group-policy-preferences.md#ch56-policy-vs-preferences)・[2.2節](56-group-policy-preferences.md#ch56-preference-actions-targeting)）。[[3]](#ch46-ref-3)[[8]](#ch46-ref-8)

管理用テンプレート（Registry CSE）、GPP（Group Policy Registry CSE）、スクリプトは別々の仕組みであり、同じレジストリ値を書くと、後から書いたものが残ります。GPO のリンク順序は GPO どうしの優先を決めますが、別の仕組みが同じ値を書いたときにどれが残るかまでは決めません。したがって、値ごとにどの仕組みで管理するかを決めておきます。

さらに詳しく：[3.2.2 レコードの内容](#ch46-registry-pol-c765e70)、[3.6 設定値・既定値・上限の一覧](#ch46-settings-limits)

実機で確かめる：[4.6.4 解除したが値が残る](#ch46-template-diagnosis-5e10a84)、[4.6.5 GPO の設定と端末の値を比べる例](#ch46-template-diagnosis-7e27ce4)

<a id="ch46-template-maintenance" name="ch46-template-maintenance"></a>

### 2.6 混在環境と定義の保守

定義は OS や製品のバージョンごとに変わります。新旧のバージョンが混在する環境では、定義と保存済みの値が対応しなくなることがあり、その扱いが保守の中心になります。

<a id="ch46-template-maintenance-d0b18de" name="ch46-template-maintenance-d0b18de"></a>

#### 2.6.1 最新の定義に含まれない旧設定

新しい OS の ADMX は多くの既存設定を含みますが、すべての旧 OS・旧製品の定義が漏れなく入っているとは限りません。たとえば Windows 10 1607 の WindowsDefender.admx では一部の設定が削除され、展開済みの GPO には残るものの、エディターでは、独自の ADMX を使うか GPO 全体を削除しない限り変更できなくなりました。[[12]](#ch46-ref-12) また、古い設定が中央定義に含まれなくなると、エディターでは Extra Registry Settings として表示されます。[[2]](#ch46-ref-2) 同名ファイルの別のバージョンを単に同じフォルダーへ並べても両方は使えません。同じフォルダーには同じ名前のファイルを1つしか置けず、名前を変えて並べると同じ名前空間が2つになってエラーになるからです（[3.1.1節](#ch46-admx-adml-b2bcd12)）。

OS 系定義と Office、Edge、第三者製品などの定義の依存・バージョン・言語を管理します。古い設定を編集する必要があるときは、古い PolicyDefinitions を管理端末に置き、`EnableLocalStoreOverride` でローカルの定義を使って編集します（[2.3.4節](#ch46-central-store-874956f)）。[[1]](#ch46-ref-1) 未確認の手動 XML 修正を本番の中央定義へ入れると、他の管理者の編集結果にも影響するので避けます。

<a id="ch46-template-maintenance-f380727" name="ch46-template-maintenance-f380727"></a>

#### 2.6.2 Extra Registry Settings

PolicyDefinitions に正しいバージョンの ADMX/ADML がない設定は、エディターで Extra Registry Settings として表示され、エディターでは編集できません。[[2]](#ch46-ref-2) この表示は、ペイロードが存在しますが、現在の定義集合ではわかりやすい名前と入力画面に対応付けできないことを示します（[第44章 2.5.1節](44-gpo-editor.md#ch44-template-definitions-1e0557b)および[4.5.1節](44-gpo-editor.md#ch44-screen-verify-38-04-a-section)を参照）。GPO 適用が止まった証拠ではありません。キー、値名、型、データ、元の製品のバージョンを調べ、正しい ADMX/ADML で意味を確認します。[[2]](#ch46-ref-2)

Set-GPRegistryValue や Remove-GPRegistryValue で更新・除去する方法もありますが、これらは変更操作です。値が複数あると、一部だけを変えて他が残り、不完全な設定になるおそれがあります。そのため、値の意味と複数値の依存、影響範囲、バックアップ、解除後の動作を確認してから使ってください。

<a id="ch46-template-maintenance-1534b8e" name="ch46-template-maintenance-1534b8e"></a>

#### 2.6.3 カスタム定義

企業独自 ADMX は、対象アプリケーションが読むレジストリの契約を UI へ表したものです。アプリケーションが存在しないキーを独自 ADMX で作っても、Windows の新しい機能が生成されるわけではありません。そのため、設計では機能の実装、保存する型、有効・無効・解除のときの値、Supported on、表示言語を決めます。

独自定義は標準 ADMX と別ファイル・別名前空間で管理し、既存製品の定義を直接改変しません。標準のファイルに加えた変更は、[2.3.6節](#ch46-central-store-4100649)の手順で OS の基本のリリースから組み立て直すと消えます。また、他の管理端末の定義と意味が食い違ったり、署名や配布元の根拠が失われたりします。Registry.pol の値は、その GPO を適用されるコンピューターやユーザーが読み取れるので（[3.4節](#ch46-template-security)）、対象キーに秘密を保存する設計は避けます。

<a id="ch46-template-maintenance-c2a4304" name="ch46-template-maintenance-c2a4304"></a>

#### 2.6.4 定義を更新するときの試験

新しい定義で既存 GPO を開けるか、未構成から有効・無効にした際に期待するペイロードが生成されるか、旧定義で作成した複数要素を失わないかを試験します。定義の更新には、表示の文字列だけが変わるものと、有効・無効で書く値（レジストリの契約）が変わるものがあります。後者の例が[2.2.1節](#ch46-definition-to-feature-b9913e7)の WindowsDefender の「Suppress all notifications」です。[[12]](#ch46-ref-12)

未リンクの GPO で保存した内容を比べれば、端末に影響を与えずに、定義の更新でペイロードが変わるかを確かめられます。そのうえで、対象 OS 別の試験 OU で CSE と機能の動作を確認します。解除、OS 更新、アプリケーション更新後にも挙動を検査します。カスタム定義の成功は XML の構文検査だけではありません。

さらに詳しく：[3.1 ADMX と ADML の論理構造](#ch46-admx-adml)、[3.5 Windows Server 2025 での状態](#ch46-server-version)

実機で確かめる：[4.6 管理用テンプレートの表示と適用が失敗する箇所を確認する](#ch46-template-diagnosis)、[4.6.5 GPO の設定と端末の値を比べる例](#ch46-template-diagnosis-7e27ce4)

<a id="ch46-observations" name="ch46-observations"></a>

### 2.7 状態の確認に使う値とコマンド

管理用テンプレートの調査では、GPO に保存された設定の内容と、対象端末に届いたレジストリ値を分けて確認します。確認に使う主な値とコマンドは次のとおりです。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| PolicyState が Set／Delete、または項目なし | 値を保存している状態、削除を指示する状態、その GPO では指定しない状態を区別できます。| Get-GPRegistryValue（[画面46-18a](#ch46-screen-verify-40-05-a)〜[画面46-18c](#ch46-screen-verify-40-05-c)） | [2.5.2 無効](#ch46-policy-states-383bbb5)、[4.4.1 Enabled のとき（PolicyState は Set）](#ch46-screen-verify-40-05-a-section) |
| 定義エラーのファイル名と行・列 | 名前空間の重複などが報告された定義の箇所を特定する手がかりになります。| エディターの定義読み込みエラー | [4.6.1 定義を読み込めない](#ch46-template-diagnosis-c41cfcb)、[4.6 管理用テンプレートの表示と適用が失敗する箇所を確認する](#ch46-template-diagnosis) |
| 端末のキー、値の型とデータ | GPO に保存された値ではなく、その時点で対象端末のレジストリにある値です。| reg query（[画面46-21b](#ch46-screen-verify-40-06-b)、[画面46-21d](#ch46-screen-verify-40-06-d)） | [4.6.5 GPO の設定と端末の値を比べる例](#ch46-template-diagnosis-7e27ce4)、[4.6 管理用テンプレートの表示と適用が失敗する箇所を確認する](#ch46-template-diagnosis) |

<a id="ch46-details" name="ch46-details"></a>

## 3. 詳細：管理用テンプレートを支える内部の構造と仕様

<a id="ch46-admx-adml" name="ch46-admx-adml"></a>

### 3.1 ADMX と ADML の論理構造

前提：[2.1 設定の定義としての管理用テンプレート](#ch46-template-purpose)、[2.2 定義から機能までの4つの段階](#ch46-definition-to-feature)

4つの段階の最初でエディターが読み込む定義は、ポリシーの構造と保存先を定める ADMX と、言語ごとの表示文字列を持つ ADML の2種類の XML ファイルで構成されます。

<a id="ch46-admx-adml-b2bcd12" name="ch46-admx-adml-b2bcd12"></a>

#### 3.1.1 名前空間とカテゴリ

ADMX は XML 形式で、ポリシーの名前空間、他定義への参照、カテゴリ、サポート条件、ポリシー本体、要素などを表します。名前空間は製品や企業独自定義の識別と参照のために使います。同じ名前空間を複数ファイルで重複定義したり、参照先ファイルを欠いたりすると、エディターで読み込みに失敗する場合があります。たとえば Windows 10 の .admx を既存の Central Store へ上書きでコピーすると、`Namespace 'Microsoft.Policies.Sensors.WindowsLocationProvider' is already defined as the target namespace for another file in the store.` というエラーになることがあります。同じ名前空間を定義するファイルが2つ残ったためで、OS の基本のリリースからまっさらなフォルダーを組み立てれば避けられます（[2.3.6節](#ch46-central-store-4100649)）。エラーにはファイルのパスと行・列が出ます（[4.6.1節](#ch46-template-diagnosis-c41cfcb)）。[[1]](#ch46-ref-1)

カテゴリは編集ツリーを整理する情報であり、レジストリの物理的な親子構造と必ず一致するわけではありません。たとえば「Remove Recycle Bin icon from desktop」は、ツリーでは User Configuration > Administrative Templates > Desktop の下にあります（[画面46-13a](#ch46-screen-verify-40-02-a)）が、保存先のキーは `Software\Microsoft\Windows\CurrentVersion\Policies\NonEnum` です（[画面46-11b](#ch46-screen-verify-40-01-b)）。ツリーの System や Network という名称からは保存先が分からないので、実際のキーと値は各ポリシー定義で確かめます。

<a id="ch46-admx-adml-32e5b7e" name="ch46-admx-adml-32e5b7e"></a>

#### 3.1.2 ポリシー本体

ポリシー定義は識別名、ユーザー用・コンピューター用・両方という適用クラス、親カテゴリ、表示名と説明への参照、Supported on、レジストリキーと値名、有効・無効時の値などを持ちます。両方用の場合も、HKLM と HKCU の対象側は処理のコンテキストで決まります。[画面46-11b](#ch46-screen-verify-40-01-b)の `NoRecycleBinIcon` は `class="User"` で、ユーザー側の設定です。

識別名（`name`）は翻訳された表示名と同じである必要はありません。[画面46-11b](#ch46-screen-verify-40-01-b)では、識別名 `NoRecycleBinIcon` に対し、表示名は `displayName="$(string.NoRecycleBinIcon)"` で ADML の文字列を指します。表示名が更新されても、既存のキーと値が同じならペイロードとしては同じ設定である場合があります。逆に同じような日本語名でも別キー・別製品の設定かもしれないため、差分比較はキー・値・型・状態まで確認します。

<a id="ch46-admx-adml-f192f1e" name="ch46-admx-adml-f192f1e"></a>

#### 3.1.3 入力要素

単一の有効・無効だけでなく、文字列、数値、列挙値、リスト、複数要素などを持つ設定があります。有効にしてから追加要素を入力する場合、必須要素と範囲、保存する型を確認します。たとえば「Specify the maximum log file size (KB)」は Enabled を選ぶと Options に数値の入力欄「Maximum Log Size (KB)」が出ます。初期値は 1024 で、Help は1メガバイト（1024キロバイト）から2テラバイト（2147483647キロバイト）までの範囲を説明しています（[画面46-13c](#ch46-screen-verify-40-02-c)）。一方、「Remove Recycle Bin icon from desktop」には入力欄がありません（[画面46-13b](#ch46-screen-verify-40-02-b)）。入力欄の既定表示はその GPO に保存済みの値とは限りません。[画面46-13c](#ch46-screen-verify-40-02-c)の 1024 はまだ何も保存していない状態で定義が出す初期値だからです。

1つのポリシーが複数レジストリ値を扱うこともあります。主値だけを手動変更すると、要素やリストに対応する値が残り、不完全な設定になる可能性があります。ポリシーを変更・解除するときは、定義全体がどの値を生成・削除するかを確認します。

<a id="ch46-admx-adml-e55e16c" name="ch46-admx-adml-e55e16c"></a>

#### 3.1.4 ADML リソース

ADML は言語別の文字列と表示リソースを提供します。たとえば ja-JP と en-US の ADML を配置すれば、異なる表示言語の管理端末で同じ ADMX 定義を確認できます。ただし言語別リソースが同じバージョンの ADMX に対応していなければ、文字列 ID や presentation の参照でエラーになります。たとえば Windows 10 1803 の更新された ADMX/ADML には SearchOCR.ADML だけが含まれ、Central Store に残る古い SearchOCR.ADMX と組み合わせると、`Resource '$(string ID=Win7Only)' referenced in attribute displayName could not be found` というエラーになります。ADMX が参照する文字列の ID が、組み合わせた ADML にないためです。[[1]](#ch46-ref-1)

ADML は表示文字列の定義であり、設定値そのものは含みません。Registry.pol に保存されるのは設定値のみで、日本語で編集した GPO と英語で編集した GPO は同じ Registry.pol を共有します。[[7]](#ch46-ref-7) 表示言語の違いと保存値の違いは区別して確認します。ADMX のポリシー定義、ADML の文字列、Registry.pol の項目の対応は[図46-9](#figure-46-administrative-templates-05)のとおりです。

<a id="figure-46-administrative-templates-05" name="figure-46-administrative-templates-05"></a>

![図46-9 ポリシー定義と Registry.pol の対応](../images/46-administrative-templates-05.png)

**図46-9**　ポリシー定義と Registry.pol の対応

[図46-9](#figure-46-administrative-templates-05)で[画面46-11b](#ch46-screen-verify-40-01-b)の `NoRecycleBinIcon` を例に見ると、3つのファイルの対応関係がはっきり分かります。ADMX のポリシー定義にある `displayName` は文字列 ID で ADML を参照しており、ADML 側には `en-US` や `ja-JP` の表示名といった言語ごとの文字列だけが入ります。一方、ADMX の `key` と `valueName` は `User\Registry.pol` に保存される項目のキーと値の名前に対応しており、`class` が `User` であるため User 側の `Registry.pol` へ記録されます。

<a id="ch46-observe-admx-adml" name="ch46-observe-admx-adml"></a>

<a id="ch46-screen-verify-40-01-a-section" name="ch46-screen-verify-40-01-a-section"></a>

#### 3.1.5 言語フォルダーと日本語・英語 ADML の対応の表示

ローカルの定義フォルダー（`C:\Windows\PolicyDefinitions`）では、言語中立の `.admx` の下に言語別サブフォルダーが置かれ、同じ文字列 ID に対応する日本語・英語の表示文字列が別々の `.adml` に納められます。日本語の言語パックを導入した端末では次のコマンドで対応を表示できます（英語のみの環境では `.\ja-JP\Desktop.adml` を省いてください）。

確認するコマンドの例：

```powershell
Set-Location -LiteralPath 'C:\Windows\PolicyDefinitions'
Get-ChildItem -Directory
Get-ChildItem -Path '.\Desktop.admx','.\ja-JP\Desktop.adml','.\en-US\Desktop.adml' | Select-Object FullName,Length
Select-String -Path '.\ja-JP\Desktop.adml','.\en-US\Desktop.adml' -Pattern 'id="NoRecycleBinIcon"'
```

<a id="ch46-screen-verify-40-01-a" name="ch46-screen-verify-40-01-a"></a>

![画面46-11a 言語フォルダーと、同じ ID の日本語と英語の文字列](../images/captures/VERIFY-46-01-a.png)

**画面46-11a**　言語フォルダーと、同じ ID の日本語と英語の文字列

[画面46-11a](#ch46-screen-verify-40-01-a)は、日本語の言語パックを入れた Windows 11 の端末で、`C:\Windows\PolicyDefinitions` へ移ってから3つのコマンドを実行した結果です。1つ目の `Get-ChildItem -Directory` では、言語フォルダーの `en-US` と `ja-JP` が並びます。2つ目では、`Desktop.admx` が1つ（14,304バイト）で、`Desktop.adml` は言語フォルダーごとに1つずつ（`ja-JP` が33,678バイト、`en-US` が23,526バイト）あることが分かります。3つ目の `Select-String` は、`id="NoRecycleBinIcon"` を含む行を両方の ADML から探した結果で、`ja-JP` の194行目は「デスクトップから [ごみ箱] アイコンを削除する」、`en-US` の193行目は `Remove Recycle Bin icon from desktop` です。同じ ID に、言語ごとの表示名が対応しています。ADMX は言語によらず1つなので、ADML の言語を増やしても、ポリシーの定義や保存先は増えません。

<a id="ch46-screen-verify-40-01-b-section" name="ch46-screen-verify-40-01-b-section"></a>

#### 3.1.6 ADML の文字列と ADMX のポリシー定義（NoRecycleBinIcon）の表示

ADMX のポリシー定義は `$(string.<ID>)` で ADML の表示文字列を参照し、保存先のレジストリキーと値の名前は ADMX 側に保持します。管理端末またはクライアント端末では次のコマンドで `NoRecycleBinIcon` の定義と文字列の対応を表示できます。

```powershell
Set-Location -LiteralPath 'C:\Windows\PolicyDefinitions'
Select-String -Path '.\en-US\Desktop.adml','.\Desktop.admx' -Pattern 'NoRecycleBinIcon'
```

<a id="ch46-screen-verify-40-01-b" name="ch46-screen-verify-40-01-b"></a>

![画面46-11b ADML の文字列と ADMX のポリシー定義（NoRecycleBinIcon）](../images/captures/VERIFY-46-01-b.png)

**画面46-11b**　ADML の文字列と ADMX のポリシー定義（NoRecycleBinIcon）

Windows の `C:\Windows\PolicyDefinitions` で、`NoRecycleBinIcon` を英語の ADML と ADMX から `Select-String` で探すと、[画面46-11b](#ch46-screen-verify-40-01-b)のように表示されます。`en-US` の `Desktop.adml` の193行目に `<string id="NoRecycleBinIcon">Remove Recycle Bin icon from desktop</string>` があり、`Desktop.admx` に `<policy name="NoRecycleBinIcon" class="User" displayName="$(string.NoRecycleBinIcon)" explainText="$(string.NoRecycleBinIcon_Help)" key="Software\Microsoft\Windows\CurrentVersion\Policies\NonEnum" valueName="{645FF040-5081-101B-9F08-00AA002F954E}">` があります。ADMX の `displayName` は文字列を直接持たず、`$(string.NoRecycleBinIcon)` という ID で ADML の同じ ID の文字列を指します。保存先のキーと値の名前は ADMX 側にあり、`valueName` はポリシーの名前ではなく、ごみ箱のクラス識別子（CLSID）である `{645FF040-5081-101B-9F08-00AA002F954E}` です。したがって、表示の言語を変えるときは ADML だけを差し替えればよく、保存先は変わりません。

<a id="ch46-observe-policydefinitions-adml-files" name="ch46-observe-policydefinitions-adml-files"></a>

#### 3.1.7 C:\Windows\PolicyDefinitions\en-US 配下の ADML 言語リソースファイル一覧の表示

各 ADMX ファイルに対応する言語リソースは、`C:\Windows\PolicyDefinitions\en-US` などの言語フォルダーに同じベース名の `.adml` として配置されます（パスの定義は[3.6節](#ch46-settings-limits)）。次のコマンドで一覧とファイルサイズを表示できます。

```powershell
Get-ChildItem 'C:\Windows\PolicyDefinitions\en-US' -Filter '*.adml' |
    Select-Object -First 10 Name,Length |
    Format-Table -AutoSize
```

<a id="ch46-screen-verify-40-12" name="ch46-screen-verify-40-12"></a>

![画面46-12 PolicyDefinitions\en-US 配下の ADML ファイル一覧](../images/captures/VERIFY-46-12.png)

**画面46-12**　PolicyDefinitions\en-US 配下の ADML ファイル一覧

[画面46-12](#ch46-screen-verify-40-12)では、`en-US` サブフォルダーの直下に `AccountNotifications.adml`（`1522` バイト）、`ActiveXInstallService.adml`（`5601` バイト）、`AddRemovePrograms.adml`（`10736` バイト）など、[画面46-4](#ch46-screen-verify-40-11)の `.admx` と同じベース名を持つ言語リソースファイルが並んでいます。説明文（Help）を多く含む ADML は対応する ADMX よりファイルサイズが大きくなることが多く、ADMX を更新する際は使用する全言語フォルダーで同バージョンの `.adml` を組にして配置します。

<a id="ch46-admx-adml-9b9bd40" name="ch46-admx-adml-9b9bd40"></a>

#### 3.1.8 Supported on が示す範囲

Supported on は対象機能の適用可能性を理解するための定義情報です。エディターが対象端末すべてへ問い合わせて、その OS や製品のバージョンが対応していると保証する仕組みではありません。サーバー専用、クライアント専用、特定更新以降、特定エディション、製品のバージョンに依存する条件は、設定ごとに製品資料で確認してください。

[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）機能レベルが決めるのは、DC が使える機能です（[第23章 2.2節](23-functional-levels.md#ch23-dc-compatibility)）。端末で値を読む OS やアプリケーションは、機能レベルとは関係なく、それぞれの更新で変わります。したがって、機能レベルを上げても対象端末の値を読む側は更新されません。管理用テンプレート（定義）を新しくすること、OS を更新すること、製品を更新すること、GPO を設定することは、それぞれ別の作業として計画します。

<a id="ch46-screen-verify-40-02-a-section" name="ch46-screen-verify-40-02-a-section"></a>

#### 3.1.9 設定の一覧に出る Requirements と Description の表示

管理用テンプレートの設定ダイアログに表示される `Requirements`（`Supported on`）、`Description`（`Help`）、`Options` の入力欄は、管理端末が読み込んだ ADMX／ADML の定義によって構成されます。

<a id="ch46-screen-verify-40-02-a" name="ch46-screen-verify-40-02-a"></a>

![画面46-13a 設定の一覧に出る Requirements と Description（Desktop）](../images/captures/VERIFY-46-02-a.png)

**画面46-13a**　設定の一覧に出る Requirements と Description（Desktop）

<a id="ch46-screen-verify-40-02-b" name="ch46-screen-verify-40-02-b"></a>

![画面46-13b 入力欄のない設定のダイアログ（Remove Recycle Bin icon from desktop）](../images/captures/VERIFY-46-02-b.png)

**画面46-13b**　入力欄のない設定のダイアログ（Remove Recycle Bin icon from desktop）

<a id="ch46-screen-verify-40-02-c" name="ch46-screen-verify-40-02-c"></a>

![画面46-13c 数値の入力欄がある設定のダイアログ（Specify the maximum log file size）](../images/captures/VERIFY-46-02-c.png)

**画面46-13c**　数値の入力欄がある設定のダイアログ（Specify the maximum log file size）

<a id="ch46-screen-verify-40-02-d" name="ch46-screen-verify-40-02-d"></a>

![画面46-13d Event Log Service > Application の設定の一覧](../images/captures/VERIFY-46-02-d.png)

**画面46-13d**　Event Log Service > Application の設定の一覧

GPMC でどこにもリンクしていない例の GPO を `Edit`（編集）で開き、管理用テンプレートの 2つの設定の説明と `Supported on`（サポートされるバージョン）を確認した結果が[画面46-13a](#ch46-screen-verify-40-02-a)から[画面46-13d](#ch46-screen-verify-40-02-d)です（ダイアログの `Options` は日本語版の「オプション」、`Help` は「ヘルプ」に相当します）。[画面46-13a](#ch46-screen-verify-40-02-a)は、User Configuration > Administrative Templates > Desktop で「Remove Recycle Bin icon from desktop」を選んだ状態で、State は Not configured です。左ペインには Requirements（`At least Windows Server 2003 operating systems or Windows XP Professional`）と Description（`Removes most occurrences of the Recycle Bin icon.` など）が出ます。[画面46-13b](#ch46-screen-verify-40-02-b)はその設定のダイアログで、Not Configured、Enabled、Disabled の選択、Comment、`Supported on: At least Windows Server 2003 operating systems or Windows XP Professional`、Help があり、Options の欄は空です。

[画面46-13c](#ch46-screen-verify-40-02-c)は「Specify the maximum log file size (KB)」のダイアログで、Enabled を選ぶと Options に「Maximum Log Size (KB)」の数値の入力欄（初期値 1024）が出ます。`Supported on` は `At least Windows Vista` で、Help は1024キロバイトから2147483647キロバイトまでの範囲を説明しています。[画面46-13d](#ch46-screen-verify-40-02-d)は Windows Components > Event Log Service > Application の設定の一覧で、6つの設定の State はすべて Not configured、左には同じ Requirements（`At least Windows Vista`）が出ます。Supported on、Help、Options の有無は、エディターを開いた管理側が読み込んだ ADMX と ADML が与える文字列であり、対象の端末が実際に対応しているかを調べた結果ではありません。

<a id="ch46-observe-os-build-and-policy-system" name="ch46-observe-os-build-and-policy-system"></a>

#### 3.1.10 OS ビルド情報と Policies\Microsoft\Windows\System の適用値の表示

ADMX の `Supported on` は対象端末の対応を保証しないため、機能が動作しない場合は対象端末の OS エディション・ビルド番号とポリシー キーの適用値を並べて照合します（切り分け手順は[4.6.3節](#ch46-template-diagnosis-3502601)）。メンバーサーバーでは次のコマンドで両方を表示できます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System' -ErrorAction SilentlyContinue |
    Format-List
(Get-CimInstance Win32_OperatingSystem) |
    Select-Object Caption,Version,BuildNumber |
    Format-List
```

<a id="ch46-screen-verify-40-18" name="ch46-screen-verify-40-18"></a>

![画面46-14 メンバーサーバーの Win32_OperatingSystem 版数と Policies\Windows\System 設定値](../images/captures/VERIFY-46-18.png)

**画面46-14**　メンバーサーバーの Win32_OperatingSystem 版数と Policies\Windows\System 設定値

[画面46-14](#ch46-screen-verify-40-18)では、1つ目の `Policies\Microsoft\Windows\System` の照会が空（このキー配下のシステムポリシーは未適用）で返り、2つ目の `Win32_OperatingSystem` で `Caption : Microsoft Windows Server 2025 Datacenter`、`Version : 10.0.26100`、`BuildNumber : 26100` が表示されています。ADMX の `Supported on` は編集画面の説明にすぎず、古い OS にもレジストリ値自体は書き込めるため、機能が動かないときはこのように対象端末の実ビルド番号・エディション（Server か Client か）とポリシー キーの値を組で確認します。

<a id="ch46-registry-pol" name="ch46-registry-pol"></a>

### 3.2 Registry.pol の物理形式

前提：[2.2 定義から機能までの4つの段階](#ch46-definition-to-feature)、[2.5 有効・無効・未構成と解除](#ch46-policy-states)

4つの段階の二番目は、管理者が選んだ値を保存する GPO です。その値は GPO の中の Registry.pol という専用の形式のファイルに入ります。

<a id="ch46-registry-pol-8430ca5" name="ch46-registry-pol-8430ca5"></a>

#### 3.2.1 テキストとして編集できない理由

Registry.pol はレジストリポリシーの専用形式で、ヘッダーに2つの DWORD、本文にキー・値名・型・サイズ・データのレコードを持ちます。[[10]](#ch46-ref-10) キーと値の名前は UTF-16LE の文字列ですが、ヘッダー、型、サイズは32ビットの数値で、データもバイト列です。そのため、一般的な INI や CSV のようにテキストエディターで編集するファイルではありません。テキストエディターでは文字と数値が混ざって見え、保存すると数値の部分を壊すおそれがあります。文字列と、数値の型・長さを持つ専用形式として扱います。[[7]](#ch46-ref-7) ファイル内部の構造を[図46-10](#figure-46-administrative-templates-08)に示します。

<a id="figure-46-administrative-templates-08" name="figure-46-administrative-templates-08"></a>

![図46-10 Registry.pol のファイル構造](../images/46-administrative-templates-08.png)

**図46-10**　Registry.pol のファイル構造

[図46-10](#figure-46-administrative-templates-08)のとおり、Registry.pol の先頭には署名 `PReg` と形式バージョン 1 から成るヘッダーが置かれ、その後に `[キー ; 値の名前 ; 型 ; サイズ ; データ]` というレコードが連続します。各レコードの中でキーと値の名前は UTF-16LE の文字列ですが、ヘッダー・型・サイズは32ビットの数値、データはバイト列として格納されます。

実機で確かめる：[4.5.1 Registry.pol の先頭のバイト（Format-Hex）](#ch46-screen-verify-40-04-a-section)

<a id="ch46-registry-pol-c765e70" name="ch46-registry-pol-c765e70"></a>

#### 3.2.2 レコードの内容

各レコードは、`[` と `;` と `]`（いずれも UTF-16LE 文字）で区切られたキー、値名、型、バイト単位のデータサイズ、データの5つの要素で構成されます[[7]](#ch46-ref-7)[[10]](#ch46-ref-10)。`[MS-GPREG]` 2.2.1 の構文定義では、キーと値名（`Value`）は NUL 終端の UTF-16LE 文字列で、値名は NUL 終端を除き 1〜259文字（`1*259ValueCharacter`）、データサイズ（`Size`）は 32ビットリトルエンディアン表現で 0〜65,535バイトと定められています[[10]](#ch46-ref-10)。キーに HKLM／HKCU そのものを含めず、Machine か User のどちらのファイルにあるかで対象ハイブが決まります[[10]](#ch46-ref-10)。

値の型には REG_DWORD、REG_SZ、REG_EXPAND_SZ、REG_MULTI_SZ、REG_BINARY などがあります。REG_QWORD もあります。[[7]](#ch46-ref-7) 数字のように見える文字列と DWORD は同じではありません。CSE は Registry.pol の型のとおりにレジストリへ書き、値を読む側はその型を前提にしているので、見た目が数字でも型を変えると読めなくなることがあります。そのため、ADMX の要素が指定する型を尊重し、既存値を見た目だけで別型へ変換しません。

削除操作やキーのセキュリティに関する特殊な値名も公開されています。これらはポリシーファイル内で削除などを指示する意味を持ちます。主なものは次のとおりです。[[7]](#ch46-ref-7)[[17]](#ch46-ref-17)

| 特殊な値名 | 意味 |
|---|---|
| `**DeleteValues` | 消す値の名前の一覧 |
| `**Del.<値名>` | 1つの値を消す |
| `**DelVals.`（旧資料[[7]](#ch46-ref-7)の表記は `**DelVals`） | キーのすべての値を消す |
| `**DeleteKeys` | 直下のサブキーのうち、消すものの一覧 |
| `**SecureKey` | `1` でキーを保護し、管理者とシステムにフルコントロール、利用者に読み取りだけを与える。`0` など他の値で `HKLM`／`HKCU` ルートの設定に戻す |
| `**soft.<値名>` | その値がまだ存在しないときだけ作成する[[17]](#ch46-ref-17) |

設定を無効にして値を消す指示を保存すると、`Get-GPRegistryValue` はそれを PolicyState が Delete の項目として返します（[画面46-18b](#ch46-screen-verify-40-05-b)）。[[9]](#ch46-ref-9) 形式を理解しないまま特殊レコードを手動で挿入すると、他の設定や世代の整合性を壊すおそれがあります。特殊レコードは、エディターか、対応する管理ツールで書き込みます。

<a id="ch46-registry-pol-bf9bd43" name="ch46-registry-pol-bf9bd43"></a>

#### 3.2.3 ファイルの検査

GPO のレジストリ設定は GPMC Settings、Get-GPOReport、Get-GPRegistryValue など対応するツールで確認します。ローカルファイルの詳細解析では Security Compliance Toolkit（SCT）の `LGPO.exe` が `Registry.pol` と LGPO テキスト形式の変換・表示を扱えます。解析には GPT のファイルの写しを使い、本番の GPT を直接開きません。ツールにはインポートのように書き込むモードもあり、誤って本番のファイルを書き換えるおそれがあるからです。実行する前に、そのモードが読み取りなのかインポートなのかを確認します。[[4]](#ch46-ref-4)

Registry.pol が存在することだけで正常な内容とは限りません。形式破損、アクセス拒否、対象側間違い、別 GPO のファイル、世代不一致を検査します。Machine と User を取り違えてコピーすると、同じキーの文字列でも書かれるハイブが違います（[3.2.2節](#ch46-registry-pol-c765e70)）。また、バージョンを上げずにファイルだけを置き換えると、端末は変更に気づきません（[2.4.5節](#ch46-registry-processing-44cfd04)）。

読めない・壊れた Registry.pol の扱いは、`[MS-GPREG]` が次のように定めています。端末は、新規または変更のあった GPO ごとに `<GPO のパス>\Machine\registry.pol`（ユーザー側は `User\registry.pol`）を共有読み取りで開き、全体を読みます。1 つの GPO でもファイルを開けない、または読み取りでエラーが起きると、そこでレジストリ拡張の処理のシーケンスを打ち切り、その回の処理では残りの GPO の Registry.pol も読まないとされています。署名の検査に失敗したファイルは無効として飛ばします。ローカルのレジストリ（仕様の語ではデータベース）への書き込みエラーは無視され、Windows は処理を続けます。無視されたエラーはほかのプロトコルに伝わらないため、グループポリシーの処理全体の結果には現れません。[[17]](#ch46-ref-17)[[20]](#ch46-ref-20) ファイルの中の命令は先頭から順に処理されるので、同じ値に `1` を書く命令と `0` を書く命令があれば、後の命令の値が残ります。[[17]](#ch46-ref-17)

<a id="ch46-dedicated-extensions" name="ch46-dedicated-extensions"></a>

### 3.3 専用の拡張が処理する設定

前提：[2.2.4 ペイロードを処理する CSE](#ch46-definition-to-feature-b2f310a)、[2.4 適用と競合の処理](#ch46-registry-processing)

管理用テンプレートに表示される設定でも、レジストリ拡張だけで処理が完結するとは限りません。[[8]](#ch46-ref-8) たとえば `Computer Configuration\Administrative Templates\System\Disk Quotas` の設定は、ディスククォータ用の拡張が処理します。処理する時期は［Disk Quota policy processing］で別に指定します。[[11]](#ch46-ref-11) 編集ツリー上の位置だけで判断せず、対象端末でどの拡張と機能が設定を処理するかを確かめます。

ディスククォータの［Specify default quota limit and warning level］は、そのボリュームでクォータ管理が有効な場合に適用されます。強制されていなければ、利用者は制限を超えて書き込めます。［Enable disk quotas］は管理を有効にする設定で、特定の制限を設定したり強制したりするものではありません。[[14]](#ch46-ref-14) QoS Packet Scheduler もネットワーク側の構成に依存するため、レジストリに値があることだけでは機能の動作を判断できません。Windows Server 2025 の DC と Windows 11（ビルド 26300）には、`QoS Packet Scheduler` という名前の CSE（`{426031c0-0b47-4852-b0ca-ac3d37bfcb39}`、`DllName` は `gptext.dll`、呼び出す関数は `ProcessPSCHEDPolicy`）が登録されていて、`NoUserPolicy` は 1（コンピューターの構成だけを処理する）、`NoGPOListChanges` は 1 です。

Group Policy 基盤は、設定ごとに、関連する CSE の登録、GPC の拡張情報、処理条件を使って処理を進めます。管理用テンプレートに分類される設定でも、ほかの拡張の処理が先に終わるとは限らず、すべての設定がログオンなしですぐ反映されるとも限りません。

<a id="ch46-observe-disk-quota-cse-registration" name="ch46-observe-disk-quota-cse-registration"></a>

#### 3.3.1 Disk Quotas 専用 CSE（{3610eda5-...}）の Winlogon\GPExtensions 登録の表示

管理用テンプレートのツリーに表示される Disk Quotas は、通常の Registry CSE ではなく専用拡張（`{3610eda5-77ef-11d2-8dc5-00c04fa31a66}`、[3.6節](#ch46-settings-limits)）として `Winlogon\GPExtensions` に登録されています。クライアント端末またはメンバーサーバーでは次のコマンドで登録情報を表示できます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{3610eda5-77ef-11d2-8dc5-00c04fa31a66}' -ErrorAction SilentlyContinue |
    Select-Object '(default)',DllName |
    Format-List
```

<a id="ch46-screen-verify-40-14" name="ch46-screen-verify-40-14"></a>

![画面46-15 Disk Quota CSE（{3610eda5-77ef-11d2-8dc5-00c04fa31a66}）の登録情報](../images/captures/VERIFY-46-14.png)

**画面46-15**　Disk Quota CSE（{3610eda5-77ef-11d2-8dc5-00c04fa31a66}）の登録情報

[画面46-15](#ch46-screen-verify-40-14)では、`Winlogon\GPExtensions\{3610eda5-77ef-11d2-8dc5-00c04fa31a66}` に表示名 `(default) : Microsoft Disk Quota` と実装 DLL `DllName : C:\WINDOWS\System32\dskquota.dll` が登録されています。エディター上では `Administrative Templates\System\Disk Quotas` の下に並んでいても、端末側ではレジストリ値の書き込みだけで完結せず、この `dskquota.dll` がボリュームのクォータ設定へ反映させる処理を行います。

<a id="ch46-template-security" name="ch46-template-security"></a>

### 3.4 セキュリティと通信

前提：[2.3 Central Store とローカル定義](#ch46-central-store)、[2.4.1 GPO の取得](#ch46-registry-processing-21f59f9)

管理者は GPO の GPC と GPT への必要な書き込み権限を持ちます。定義（ADMX）は、エディターで管理者が保存したときにどのキーと値に書くかを決めます。そのため、Central Store を書き換えられる者は、ほかの管理者が今後保存する設定の保存先や値を変えられます。Central Store の書き込み権限は定義の管理権限で、GPO の編集権限とは別に管理します。定義は、配布元を確かめ、検証してから置き、変更履歴を残します。

対象端末は LDAP で GPC とリンク情報、Server Message Block（SMB）で GPT と Registry.pol を取得します。代表的なポートは LDAP の TCP 389、SMB の TCP 445 であり、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）と [Kerberos](../GLOSSARY.md#term-kerberos) など認証・探索の前提もあります。エディターが読む ADMX が Central Store にあるなら、管理端末も SYSVOL を SMB で読みます。対象端末の読み取り通信と、管理端末の編集・書き込み通信は、使うアカウントも必要な権限も異なります。[[3]](#ch46-ref-3)[[8]](#ch46-ref-8)

ユーザー GPO を取得できないときは、ログオン先コンピューターの Read、対象ユーザーの Read/Apply、GPT の Read を確認します。管理者がエクスプローラーでファイルを読めるだけでは、端末の処理主体が読める証拠になりません。処理するのは端末のコンピューターやユーザーのアカウントであり、管理者のアカウントではないからです。[[6]](#ch46-ref-6)

GPO の GPT は、その GPO を適用されるコンピューターやユーザーが読めるので、Registry.pol に書いたパスワードなどの秘密情報は、それらのアカウントで読み取れます。ADMX の入力欄がパスワード用の見た目でも、保存される値は暗号学的には保護されません。CSE が値を適用した後のアクセス権と、設定の消費者によるログ出力にも注意します。

<a id="ch46-server-version" name="ch46-server-version"></a>

### 3.5 Windows Server 2025 での状態

前提：[2.1 設定の定義としての管理用テンプレート](#ch46-template-purpose)、[2.3 Central Store とローカル定義](#ch46-central-store)、[2.6 混在環境と定義の保守](#ch46-template-maintenance)

Windows Server 2025 でも、管理用テンプレートは ADMX／ADML と Central Store を基準にしており、`Registry.pol` のバイナリ形式（`PReg` バージョン 1）や組み込みの Registry CSE のグローバル一意識別子（GUID）である `{35378EAC-683F-11D2-A89A-00C04FBBCFA2}` は変更なく維持されています。[[1]](#ch46-ref-1)[[10]](#ch46-ref-10)[[16]](#ch46-ref-16) Windows Server 2025 の DC を追加しても SYSVOL の Central Store は自動では作成・更新されないため、管理者が対象 OS のリリースに合わせた定義一式を配置して管理します。[[1]](#ch46-ref-1)

| OS | ローカル定義と ADMX パッケージの入手元 | Central Store での扱い |
| --- | --- | --- |
| Windows Server 2016／2019／2022 | OS 同梱の `%SystemRoot%\PolicyDefinitions`、または対応する OS 版の ADMX パッケージ | サーバー更新で自動更新されない。混在環境では最新リリースを基準に組み直す |
| Windows Server 2025 | OS 同梱の `%SystemRoot%\PolicyDefinitions`、および Microsoft ダウンロードセンターの Windows Server 2025 向け ADMX パッケージ[[19]](#ch46-ref-19) | 既存 Central Store への自動上書きは行われない。追加ポリシーを使うには管理者が手動で整備する |
| Windows 11（24H2／25H2） | OS 同梱の `%SystemRoot%\PolicyDefinitions`、および Microsoft ダウンロードセンターの Windows 11 24H2／25H2 向け ADMX パッケージ[[1]](#ch46-ref-1) | ダウンロードパッケージは Central Store 向けであり、`C:\Windows\PolicyDefinitions` の直接上書きはサポートされない[[1]](#ch46-ref-1) |

新しい ADMX の項目が対象の OS・更新・製品で使えるかどうかは、項目ごとの `Supported on` と対象端末の実ビルドで決まります（[3.1.10節](#ch46-observe-os-build-and-policy-system)）。Extra Registry Settings が表示されたときは、定義と保存済みの値が対応していないことを疑い、キー、値名、型、データを調べます。[[2]](#ch46-ref-2)

<a id="ch46-settings-limits" name="ch46-settings-limits"></a>

### 3.6 設定値・既定値・上限の一覧

前提：[2.3 Central Store とローカル定義](#ch46-central-store)、[3.1 ADMX と ADML の論理構造](#ch46-admx-adml)、[3.2 Registry.pol の物理形式](#ch46-registry-pol)

管理用テンプレートの定義パス、Central Store、Registry.pol の物理形式、ポリシー キー、CSE の制御値を次の表にまとめます[[1]](#ch46-ref-1)[[2]](#ch46-ref-2)[[7]](#ch46-ref-7)[[8]](#ch46-ref-8)[[10]](#ch46-ref-10)[[11]](#ch46-ref-11)[[14]](#ch46-ref-14)[[16]](#ch46-ref-16)[[17]](#ch46-ref-17)[[18]](#ch46-ref-18)[[20]](#ch46-ref-20)。

| 項目・設定 | 値・設定先と適用条件 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- |
| ローカル定義フォルダー | `%SystemRoot%\PolicyDefinitions`（言語中立の `*.admx` と、言語別サブフォルダー `<言語-国>\*.adml`）[[1]](#ch46-ref-1) | [2.3.1 Central Store の場所](#ch46-central-store-50df57b) | [3.1.5 言語フォルダーと日本語・英語 ADML の対応の表示](#ch46-observe-admx-adml)、[3.1.7 C:\Windows\PolicyDefinitions\en-US 配下の ADML 言語リソースファイル一覧の表示](#ch46-observe-policydefinitions-adml-files) |
| Central Store の配置先 | `\\<ドメインFQDN>\SYSVOL\<ドメインFQDN>\Policies\PolicyDefinitions`（DC 昇格や OS 更新では自動作成・自動更新されず、管理者が整備）[[1]](#ch46-ref-1)[[16]](#ch46-ref-16) | [2.3.1 Central Store の場所](#ch46-central-store-50df57b)、[2.3.2 Central Store の作成と更新は管理者が行う](#ch46-central-store-9015ad4) | [2.3.3 SYSVOL Central Store とローカル PolicyDefinitions の ADMX 配置の表示](#ch46-observe-central-vs-local-admx)、[2.3.8 Central Store の ACL と全 DC 間の ADMX/ADML 内容一致の表示](#ch46-observe-central-store-sync)、[4.2 エディターが参照する定義の場所を確認する](#ch46-observe-central-store) |
| ローカル定義の強制参照（`EnableLocalStoreOverride`） | 管理端末の `HKLM\SOFTWARE\Policies\Microsoft\Windows\Group Policy` の `EnableLocalStoreOverride`（`REG_DWORD`）。`0` または未設定で Central Store 優先、`1` でローカル定義を参照[[1]](#ch46-ref-1)[[2]](#ch46-ref-2) | [2.3.4 参照先の選択](#ch46-central-store-874956f) | [2.3.5 EnableLocalStoreOverride 設定と Central Store の存在の表示](#ch46-observe-local-store-override) |
| ペイロードの保存ファイル（`Registry.pol`） | ドメイン GPO は GPT 配下の `Machine\Registry.pol`・`User\Registry.pol`、ローカル GPO は `%SystemRoot%\System32\GroupPolicy\Machine\Registry.pol`・`User\Registry.pol`[[7]](#ch46-ref-7)[[8]](#ch46-ref-8) | [2.2.2 ペイロードを保存する GPO](#ch46-definition-to-feature-036460d) | [2.2.3 ローカル GPO の Machine フォルダー配下の表示](#ch46-observe-local-machine-registry-pol) |
| `Registry.pol` のヘッダー定数 | 先頭 4バイト署名 `0x67655250`（ASCII `PReg`、リトルエンディアンで `50 52 65 67`）、続く 4バイト形式バージョン `0x00000001`[[7]](#ch46-ref-7)[[10]](#ch46-ref-10) | [3.2.1 テキストとして編集できない理由](#ch46-registry-pol-8430ca5) | [4.5.1 Registry.pol の先頭のバイト（Format-Hex）](#ch46-screen-verify-40-04-a-section) |
| `Registry.pol` レコードの上限 | `[MS-GPREG]` 2.2.1：値名（`Value`）は NUL 終端を除き `1`〜`259` 文字（NUL 終端 UTF-16LE）。1命令あたりのデータ長（`Size`）は `0`〜`65,535` バイト（32ビットリトルエンディアン格納）[[10]](#ch46-ref-10) | [3.2.2 レコードの内容](#ch46-registry-pol-c765e70) | [4.5.1 Registry.pol の先頭のバイト（Format-Hex）](#ch46-screen-verify-40-04-a-section) |
| `Registry.pol` の特殊値名（削除・保護・条件付き作成） | `**Del.<値名>`（単一値の削除）、`**DeleteValues`（複数値削除）、`**DelVals.`（キー内の全値削除。旧資料[[7]](#ch46-ref-7)の表記は `**DelVals`）、`**DeleteKeys`（サブキー削除）、`**SecureKey`（`1`＝キー ACL 保護、`0` など他の値＝`HKLM`／`HKCU` ルートの設定に戻す）、`**soft.<値名>`（未存在時のみ作成）[[7]](#ch46-ref-7)[[17]](#ch46-ref-17) | [2.5.2 無効](#ch46-policy-states-383bbb5)、[3.2.2 レコードの内容](#ch46-registry-pol-c765e70) | [4.4.1 Enabled のとき（PolicyState は Set）](#ch46-screen-verify-40-05-a-section) |
| ポリシー キー | `HKLM`／`HKCU` の `Software\Policies`（推奨）および `Software\Microsoft\Windows\CurrentVersion\Policies`。一般利用者は読み取り専用（[画面46-9a](#ch46-screen-verify-40-08-a)・[画面46-9b](#ch46-screen-verify-40-08-b)。`HKLM` の `CurrentVersion\Policies` も同じ）。GPO 解除時に、GPO が書いた値を自動削除。ポリシー キーの外（通常設定の領域）への書き込みは解除後も残る（タトゥーイング）[[8]](#ch46-ref-8)[[11]](#ch46-ref-11) | [2.5.4 ポリシー キーと通常設定](#ch46-policy-states-f9aac1b)、[2.5.7 永続設定と Preferences の違い](#ch46-policy-states-ec3f119) | [2.4.2 HKCU\Software\Policies と HKLM\SOFTWARE\Policies の分離構造の表示](#ch46-observe-hkcu-vs-hklm-policies)、[2.5.5 HKCU および HKLM の Policies レジストリキーの ACL の表示](#ch46-observe-policies-acl)、[2.5.6 HKLM\SOFTWARE\Policies\Microsoft\Windows 配下の適用済みポリシー キーの表示](#ch46-observe-hklm-policies-windows-keys) |
| Registry CSE のグローバル一意識別子（GUID）と再処理制御 | CSE GUID `{35378EAC-683F-11D2-A89A-00C04FBBCFA2}`（エンジン内蔵、低速リンク時も常時適用）。制御キー `HKLM\SOFTWARE\Policies\Microsoft\Windows\Group Policy\{35378EAC-683F-11D2-A89A-00C04FBBCFA2}` の `NoGPOListChanges`（`0`＝変更なしでも再処理、`1`＝変更時のみ）、`NoBackgroundPolicy`（`1`＝定期バックグラウンド更新を抑止、`0`＝抑止しない）[[11]](#ch46-ref-11)[[18]](#ch46-ref-18) | [2.2.4 ペイロードを処理する CSE](#ch46-definition-to-feature-b2f310a)、[2.4.5 変更検出](#ch46-registry-processing-44cfd04) | [2.2.5 Registry CSE（{35378EAC-...}）の登録の表示](#ch46-observe-registry-cse-registration)、[2.4.6 Registry CSE の NoGPOListChanges ポリシー キーの表示](#ch46-observe-registry-cse-reprocess-policy) |
| 専用 CSE が処理する管理用テンプレートの例 | Disk Quotas：CSE GUID `{3610eda5-77ef-11d2-8dc5-00c04fa31a66}`（`dskquota.dll`）[[8]](#ch46-ref-8)[[14]](#ch46-ref-14) | [3.3 専用の拡張が処理する設定](#ch46-dedicated-extensions) | [3.3.1 Disk Quotas 専用 CSE（{3610eda5-...}）の Winlogon\GPExtensions 登録の表示](#ch46-observe-disk-quota-cse-registration) |

<a id="ch46-hands-on" name="ch46-hands-on"></a>

## 4. 実機で確かめる：管理用テンプレートの定義と適用の動作

<a id="ch46-ho-tools" name="ch46-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、GPMC（`gpmc.msc`）、Group Policy Management Editor、`gpupdate`、`reg query`、PowerShell の ActiveDirectory・GroupPolicy モジュールです。SYSVOL Central Store の操作や GPO・試験用 OU の作成には Domain Admins 相当の権限、端末での `gpupdate` や `HKLM:` 配下の確認・削除にはローカル Administrators 権限が必要です。症状が複数の機能にまたがるときは、第70章の症状別の確認先（[1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)）と、グループポリシーが適用されない原因の段階的な特定（[3.7節](70-troubleshooting-diagnostics.md#ch70-group-policy-triage)）に従います。

試験用オブジェクト・一時ファイルと、状態を変える操作の影響・戻し方は次のとおりです。

| 試験用オブジェクト・一時ファイル | 種類 | 作成・使用する節 | 片付ける節 |
|---|---|---|---|
| `OU=Tests`（親ベース OU） | 試験用ベース OU | [4.3節](#ch46-observe-parent-child-gpo-override)（未作成の場合はスクリプト内で作成） | [4.3節](#ch46-observe-parent-child-gpo-override)（この節で新規作成した場合は `finally` で自動削除。既存の場合は残す） |
| `ParentOU`／`ChildOU` | 親子 2段の試験用 OU | [4.3節](#ch46-observe-parent-child-gpo-override)（`try` ブロック内で作成・リンク） | [4.3節](#ch46-observe-parent-child-gpo-override)（`finally` ブロックで `ChildOU` → `ParentOU` の順に削除） |
| `TestGpo-Parent`／`TestGpo-Child` | 試験用 GPO | [4.3節](#ch46-observe-parent-child-gpo-override)（`try` ブロック内で作成・設定・リンク） | [4.3節](#ch46-observe-parent-child-gpo-override)（`finally` ブロックで `Remove-GPO` により削除） |
| `Admx-State-Test` | 未リンクの一時 GPO | [4.4.1節](#ch46-screen-verify-40-05-a-section)（`try` ブロック内で作成・確認） | [4.4.1節](#ch46-screen-verify-40-05-a-section)（`finally` ブロックで `Remove-GPO` により削除） |
| `Admx-Pol-Test`・`$env:TEMP\Registry.pol` | 未リンクの一時 GPO・一時ファイル | [4.5.1節](#ch46-screen-verify-40-04-a-section)（`try` ブロック内で作成・確認） | [4.5.1節](#ch46-screen-verify-40-04-a-section)（`finally` ブロックで削除） |
| `OU=Tattoo`・`GPO-Tattoo`・`HKLM:\SOFTWARE\ContosoTattoo` | 試験用 OU・検証用 GPO・ポリシー キーの外のレジストリ キー | [4.6.4節](#ch46-template-diagnosis-5e10a84)（リンク適用・標準ユーザー書き換え拒否・リンク解除後の残留比較） | [4.6.4節](#ch46-template-diagnosis-5e10a84)（リンク解除・`Remove-GPO`・クライアント端末で `HKLM:\SOFTWARE\ContosoTattoo` を `Remove-Item` 削除し、端末を元の OU へ戻す） |
| `Client Baseline` | 試験用 OU にリンクする検証用 GPO | [4.6.5節](#ch46-template-diagnosis-7e27ce4)（設定追加・端末確認・設定削除） | [4.6.5節](#ch46-template-diagnosis-7e27ce4)（確認後にリンク解除・`Remove-GPO` で削除） |

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| 管理用テンプレートと配布する値の変更（[4.2節](#ch46-observe-central-store)・[4.4節](#ch46-observe-policy-states)・[4.5節](#ch46-observe-registry-pol)・[4.6.4節](#ch46-template-diagnosis-5e10a84)・[4.6.5節](#ch46-template-diagnosis-7e27ce4)） | テンプレートの変更は管理画面に影響し、GPO の値を変更するとクライアントの構成が変わります。ポリシー キーの外へ書き込んだ値は GPO のリンク解除だけでは消えません。| テンプレートの版と設定値を別々に記録します。定義を前の版に戻すだけでは、配布済みの設定は戻りません。変更前の設定値も復元してクライアントで確認し、ポリシー キーの外に残留したキーは明示的に削除します。|
| 試験用 OU と GPO の作成・リンク（[4.3節](#ch46-observe-parent-child-gpo-override)） | 試験用ベース OU 配下に一時 OU 2つと GPO 2つが作成されます（本番端末を含まない範囲に限定）。| 同じ節の `finally` ブロックで試験用 GPO と `ChildOU`・`ParentOU` を削除します。|

<a id="ch46-observe-central-store" name="ch46-observe-central-store"></a>

### 4.2 エディターが参照する定義の場所を確認する

> [!WARNING]
> SYSVOL に Central Store を新規作成するとドメイン全体のエディター参照先が切り替わります。Domain Admins などの SYSVOL 書き込み権限を用い、検証環境で実行したうえで不要な場合は確認後に `PolicyDefinitions` を削除して元に戻してください。

[Central Store](#ch46-central-store) のフォルダーの有無と、エディターに表示される定義の取得元を照合します。

<a id="ch46-screen-verify-40-03-a-section" name="ch46-screen-verify-40-03-a-section"></a>

#### 4.2.1 Central Store を作る前（Test-Path が False）

ドメインコントローラーまたは管理端末で SYSVOL の `PolicyDefinitions` の有無を確認し、[エディターの参照先の選択](#ch46-central-store-874956f)を確かめます（すでに Central Store を運用している環境では `True` が返るため、本番の `PolicyDefinitions` は削除せず[画面46-16a](#ch46-screen-verify-40-03-a)〜[画面46-16d](#ch46-screen-verify-40-03-d)で作成前後の違いを確認します。未作成の試験環境で新規作成して試す場合は `Copy-Item -Path 'C:\Windows\PolicyDefinitions' -Destination $cs -Recurse` で作成し、不要なら確認後に `Remove-Item -LiteralPath $cs -Recurse -Force` で削除してください）。

確認するコマンドの例：

```powershell
$cs = '\\ad.example.com\SYSVOL\ad.example.com\Policies\PolicyDefinitions'
Test-Path -LiteralPath $cs
```

<a id="ch46-screen-verify-40-03-a" name="ch46-screen-verify-40-03-a"></a>

![画面46-16a Central Store を作る前（Test-Path が False）](../images/captures/VERIFY-46-03-a.png)

**画面46-16a**　Central Store を作る前（Test-Path が False）

<a id="ch46-screen-verify-40-03-b" name="ch46-screen-verify-40-03-b"></a>

![画面46-16b 作る前のエディター（定義はローカル コンピューターから）](../images/captures/VERIFY-46-03-b.png)

**画面46-16b**　作る前のエディター（定義はローカル コンピューターから）

<a id="ch46-screen-verify-40-03-c" name="ch46-screen-verify-40-03-c"></a>

![画面46-16c Central Store を作った後の Policies フォルダー](../images/captures/VERIFY-46-03-c.png)

**画面46-16c**　Central Store を作った後の Policies フォルダー

<a id="ch46-screen-verify-40-03-d" name="ch46-screen-verify-40-03-d"></a>

![画面46-16d 作った後のエディター（定義は Central Store から）](../images/captures/VERIFY-46-03-d.png)

**画面46-16d**　作った後のエディター（定義は Central Store から）

Central Store を作る前と後で、同じ GPO をエディターで開き、定義の取得元を比べると、[画面46-16a](#ch46-screen-verify-40-03-a)から[画面46-16d](#ch46-screen-verify-40-03-d)のようになります。[画面46-16a](#ch46-screen-verify-40-03-a)は作る前で、ドメインの `SYSVOL` 配下の `Policies\PolicyDefinitions` パス（`$cs`）に対する `Test-Path` が `False` です。このときのエディター（[画面46-16b](#ch46-screen-verify-40-03-b)）は、「Administrative Templates」のノードに「Policy definitions (ADMX files) retrieved from the local computer.」と表示します。

[画面46-16c](#ch46-screen-verify-40-03-c)は、DC の `C:\Windows\PolicyDefinitions` を `Copy-Item -Recurse` で `$cs` へコピーして Central Store を作った後で、`Policies` の直下には `PolicyDefinitions` と、GPO の ID を名前に持つフォルダーが並びます。一覧の最後の行の `en-US` は、2つ目のコマンド（`PolicyDefinitions` の中のフォルダーの一覧）の出力です。ファイルは `.admx` が 224、`.adml` が 224 あります。コピーした直後なので、ローカル定義と同じ数です。[2.3節](#ch46-central-store)の 226 は、この後で Microsoft Edge のテンプレート 2 件を加えた後の数です。[画面46-16d](#ch46-screen-verify-40-03-d)は作った後に開き直したエディターで、同じノードが「Policy definitions (ADMX files) retrieved from the central store.」に変わります。この画面で分かるのは、エディターの定義の取得元が切り替わったことと、ファイルの数です。個々の定義の内容が同じかどうかは、相対パスとハッシュで比べます（[2.3.8節](#ch46-observe-central-store-sync)）。全 DC への複製は、各 DC で確かめます。

Central Store があると、エディターは既定でそちらの定義を参照します。`Policies` の直下には、エディターの表示に使う定義（`PolicyDefinitions`）と、端末に届く設定（GPO の ID のフォルダー）が並びます。Central Store は SYSVOL の一部なので、作ると他の DC にも複製されます。[[1]](#ch46-ref-1)

<a id="ch46-observe-parent-child-gpo-override" name="ch46-observe-parent-child-gpo-override"></a>

### 4.3 親子 OU の GPO リンクにおける継承の優先順位を確認する

> [!WARNING]
> この手順は一時 OU と一時 GPO を作成・リンクします。Domain Admins など OU・GPO の作成権限とリンク権限を使い、本番端末を含まない検証用 OU で実行したうえで、スクリプト末尾の `finally` ブロックで必ず削除して元に戻してください。

検証用の `OU=Tests` 配下に親子 2段の一時 OU と 2つの一時 GPO を作成してリンクし、`Get-GPInheritance` の `InheritedGpoLinks` で[同じ値に対する競合](#ch46-registry-processing-7e009f4)や[下位 GPO による上書き](#ch46-policy-states-383bbb5)の前提となる継承の優先順位を確認します。OU・GPO を作成してリンクを変更するため、テスト用 OU への作成・リンク権限および GPO 作成権限（Domain Admins など）が必要であり、本番のコンピューターやユーザーを含まない検証用 OU で実行します。`OU=Tests` が未作成の場合はスクリプト内で作成し、`finally` ブロックで一時 GPO と一時 OU（新規作成した場合は `OU=Tests` も含む）を削除して元の状態に戻します。

```powershell
$domainDn = 'DC=ad,DC=example,DC=com'
$base = "OU=Tests,$domainDn"
$createdBase = $false
if (-not (Get-ADOrganizationalUnit -LDAPFilter '(ou=Tests)' -SearchBase $domainDn -SearchScope OneLevel -ErrorAction SilentlyContinue)) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $domainDn -ProtectedFromAccidentalDeletion:$false
    $createdBase = $true
}
$p = "OU=ParentOU,$base"
$c = "OU=ChildOU,$p"
try {
    New-ADOrganizationalUnit -Name 'ParentOU' -Path $base -ProtectedFromAccidentalDeletion:$false
    New-ADOrganizationalUnit -Name 'ChildOU' -Path $p -ProtectedFromAccidentalDeletion:$false
    New-GPO -Name 'TestGpo-Parent' | Out-Null
    New-GPO -Name 'TestGpo-Child' | Out-Null
    Start-Sleep 2
    Set-GPRegistryValue -Name 'TestGpo-Parent' -Key 'HKLM\Software\Policies\Contoso\Test' -ValueName 'Flag' -Type DWord -Value 1 | Out-Null
    Set-GPRegistryValue -Name 'TestGpo-Child' -Key 'HKLM\Software\Policies\Contoso\Test' -ValueName 'Flag' -Type DWord -Value 0 | Out-Null
    New-GPLink -Name 'TestGpo-Parent' -Target $p | Out-Null
    New-GPLink -Name 'TestGpo-Child' -Target $c | Out-Null
    (Get-GPInheritance -Target $c).InheritedGpoLinks |
        Select-Object DisplayName,Order,Target |
        Format-Table -AutoSize
} finally {
    Remove-GPO -Name 'TestGpo-Child' -ErrorAction SilentlyContinue
    Remove-GPO -Name 'TestGpo-Parent' -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $c -Confirm:$false -ErrorAction SilentlyContinue
    Remove-ADOrganizationalUnit -Identity $p -Confirm:$false -ErrorAction SilentlyContinue
    if ($createdBase) {
        Remove-ADOrganizationalUnit -Identity $base -Confirm:$false -ErrorAction SilentlyContinue
    }
}
```

<a id="ch46-screen-verify-40-09" name="ch46-screen-verify-40-09"></a>

![画面46-17 親 OU と子 OU の GPO リンク継承優先順位の確認と一時オブジェクトの削除](../images/captures/VERIFY-46-09.png)

**画面46-17**　親 OU と子 OU の GPO リンク継承優先順位の確認と一時オブジェクトの削除

[画面46-17](#ch46-screen-verify-40-09)では、子 OU に対する `InheritedGpoLinks` の一覧において、子 OU 直下のリンクが先頭行（優先度第1位）、親 OU のリンクが 2行目、ドメインルートの `Default Domain Policy` が 3行目に並んでいます。LSDOU の処理順ではドメインルート→親 OU→子 OU の順に後から適用されるため、Enforced がない限り、最後に処理される子 OU の GPO が `InheritedGpoLinks` の最上位（最も高い優先度）に位置し、同じキー・値名の設定を上書きします。なお、この出力はディレクトリ上のリンク継承順を示すものであり、端末上で実際に値が上書きされたかまでは[4.6.5節](#ch46-template-diagnosis-7e27ce4)の `reg query` や `gpresult` で別途確認します。

<a id="ch46-observe-policy-states" name="ch46-observe-policy-states"></a>

### 4.4 有効・無効・未構成で保存される内容を確認する

> [!WARNING]
> この手順は未リンクの一時 GPO を作成して設定状態を切り替えます。GPO 作成権限（Domain Admins や Group Policy Creator Owners など）を使い、確認後はスクリプト末尾の `finally` ブロックで一時 GPO を削除して元に戻してください。

[設定の状態](#ch46-policy-states)を変えたとき、GPO に値が入る場合、削除の指定が入る場合、項目がなくなる場合を比べます。

<a id="ch46-screen-verify-40-05-a-section" name="ch46-screen-verify-40-05-a-section"></a>

#### 4.4.1 Enabled のとき（PolicyState は Set）

ドメインコントローラーまたは管理端末で未リンクの一時 GPO を作成し、`NoRun` を有効・無効・未構成に切り替えたときの `Get-GPRegistryValue` の出力を比較して、[有効](#ch46-policy-states-3ac909b)・[無効](#ch46-policy-states-383bbb5)・未構成の違いを確かめます。

確認コマンドの例：

```powershell
# ドメインコントローラーまたは管理端末：未リンクの一時 GPO で有効（Set）・無効（Delete）・未構成（項目なし）を順に確認する
$gpoName = 'Admx-State-Test'
$key = 'HKCU\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer'
try {
    New-GPO -Name $gpoName -Domain 'ad.example.com' | Out-Null
    # 1. 有効相当（NoRun = 1 を保存 → PolicyState: Set）
    Set-GPRegistryValue -Name $gpoName -Domain 'ad.example.com' -Key $key -ValueName 'NoRun' -Type DWord -Value 1 | Out-Null
    Get-GPRegistryValue -Name $gpoName -Domain 'ad.example.com' -Key $key -ValueName 'NoRun'
    # 2. 無効相当（削除指示 **Del.NoRun を保存 → PolicyState: Delete）
    Set-GPRegistryValue -Name $gpoName -Domain 'ad.example.com' -Key $key -ValueName 'NoRun' -Disable | Out-Null
    Get-GPRegistryValue -Name $gpoName -Domain 'ad.example.com' -Key $key -ValueName 'NoRun'
    # 3. 未構成相当（項目を除去 → 設定が見つからないエラー）
    Remove-GPRegistryValue -Name $gpoName -Domain 'ad.example.com' -Key $key -ValueName 'NoRun' | Out-Null
    Get-GPRegistryValue -Name $gpoName -Domain 'ad.example.com' -Key $key -ValueName 'NoRun'
} finally {
    Remove-GPO -Name $gpoName -Domain 'ad.example.com' -ErrorAction SilentlyContinue
}
```

<a id="ch46-screen-verify-40-05-a" name="ch46-screen-verify-40-05-a"></a>

![画面46-18a Enabled のとき（PolicyState は Set）](../images/captures/VERIFY-46-05-a.png)

**画面46-18a**　Enabled のとき（PolicyState は Set）

<a id="ch46-screen-verify-40-05-b" name="ch46-screen-verify-40-05-b"></a>

![画面46-18b Disabled のとき（PolicyState は Delete）](../images/captures/VERIFY-46-05-b.png)

**画面46-18b**　Disabled のとき（PolicyState は Delete）

<a id="ch46-screen-verify-40-05-c" name="ch46-screen-verify-40-05-c"></a>

![画面46-18c Not Configured のとき（設定が見つからない）](../images/captures/VERIFY-46-05-c.png)

**画面46-18c**　Not Configured のとき（設定が見つからない）

どこにもリンクしていない GPO で「Remove Run menu from Start Menu」を GPMC のエディターで Enabled、Disabled、Not Configured に切り替えると、GPO の Registry.pol には、値の保存、値を消す指示の保存、項目なしの3つの状態ができます。上のコードは、同じ3つの状態を `Set-GPRegistryValue`（値の保存）、`Set-GPRegistryValue -Disable`（`**Del.` の項目の保存）、`Remove-GPRegistryValue`（項目の除去）で作り、そのたびに `Get-GPRegistryValue` で確かめます。エディターとコマンドレットのどちらで状態を作っても、`Get-GPRegistryValue -Name '<GPO名>' -Key 'HKCU\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer' -ValueName 'NoRun'` の出力は[画面46-18a](#ch46-screen-verify-40-05-a)から[画面46-18c](#ch46-screen-verify-40-05-c)のようになります。`-Domain` を省くと、現在のセッションのドメインが使われます。[[9]](#ch46-ref-9) 各画面の値は次のとおりです。

| 画面 | 画面の値 | 読み方 |
| --- | --- | --- |
| [画面46-18a](#ch46-screen-verify-40-05-a)（Enabled） | `PolicyState` が `Set`、`Value` が `1`、`Type` が `DWord`、`ValueName` が `NoRun`、`HasValue` が `True` | 値が保存されている |
| [画面46-18b](#ch46-screen-verify-40-05-b)（Disabled） | `PolicyState` が `Delete`、`Value` は空、`Type` は `String`、`HasValue` は `True` | この定義は無効のときに書く値を持たず、値を消す指示が保存されている。Registry.pol の中では、1つの値を消す指示は `**Del.<値名>` の形の項目として表される[[7]](#ch46-ref-7) |
| [画面46-18c](#ch46-screen-verify-40-05-c)（Not Configured） | `The following Group Policy registry setting was not found: "HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer NoRun".`（`UnableToRetrievePolicyRegistryItem`） | その GPO に当該の値の項目がない |

`Get-GPRegistryValue` は、無効にした設定を PolicyState が Delete として返します。[[9]](#ch46-ref-9) このように、有効は値の保存（`Set`）、無効は値を消す指示（`Delete`）、未構成は項目なしであり、無効は有効の単なる逆でも、未構成と同じでもありません。

<a id="ch46-observe-registry-pol" name="ch46-observe-registry-pol"></a>

### 4.5 Registry.pol のヘッダーと保存された値を確認する

> [!WARNING]
> この手順は未リンクの一時 GPO とローカル一時ファイルを作成します。GPO 作成権限を使い、確認後は `finally` ブロックで一時 GPO と写しを削除して元に戻してください。

[Registry.pol の形式](#ch46-registry-pol)を、先頭のバイト列とレコードの表示で照合します。文字列としての表示だけでは、数値で保存された項目は読み取れません。

<a id="ch46-screen-verify-40-04-a-section" name="ch46-screen-verify-40-04-a-section"></a>

#### 4.5.1 Registry.pol の先頭のバイト（Format-Hex）

[テキストとして編集できない専用バイナリ形式](#ch46-registry-pol-8430ca5)である `Registry.pol` のヘッダー署名は `0x67655250`、形式のバージョンは初期値 1 として公開されています。これは GPO 全体の versionNumber とは別です。[画面46-19a](#ch46-screen-verify-40-04-a)でも、ファイルのヘッダーのバージョンは 1 のままですが、同じ操作で GPO の `ComputerVersion` は 0 から 1 に上がります。Registry.pol の形式のバージョン、GPO ユーザー/コンピューター世代、ADMX の製品のバージョン、OS ビルドを同じ「Version」として比較しません。

ドメインコントローラーまたは GroupPolicy モジュールを入れた管理端末で、どこにもリンクしない一時 GPO を作成して `MaxSize`（`20480`）を書き込みます。生成された `Machine\Registry.pol` の写しの先頭 8バイトを確認した後に一時 GPO と写しを削除します（メモ帳や `LGPO.exe` で写しの中身も確認する場合は、`finally` で削除する前に実行します）。

確認するコマンドの例：

```powershell
$gpoName = 'Admx-Pol-Test'
$polCopy = Join-Path $env:TEMP 'Registry.pol'
try {
    $gpo = New-GPO -Name $gpoName -Domain 'ad.example.com'
    Set-GPRegistryValue -Name $gpoName -Domain 'ad.example.com' `
        -Key 'HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application' `
        -ValueName 'MaxSize' -Type DWord -Value 20480
    $src = "\\ad.example.com\SYSVOL\ad.example.com\Policies\{$($gpo.Id)}\Machine\Registry.pol"
    Copy-Item -LiteralPath $src -Destination $polCopy -Force
    Format-Hex -Path $polCopy | Select-Object -First 8
} finally {
    Remove-GPO -Name $gpoName -Domain 'ad.example.com' -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $polCopy -Force -ErrorAction SilentlyContinue
}
```

<a id="ch46-screen-verify-40-04-a" name="ch46-screen-verify-40-04-a"></a>

![画面46-19a Registry.pol の先頭のバイト（Format-Hex）](../images/captures/VERIFY-46-04-a.png)

**画面46-19a**　Registry.pol の先頭のバイト（Format-Hex）

<a id="ch46-screen-verify-40-04-b" name="ch46-screen-verify-40-04-b"></a>

![画面46-19b 同じファイルをメモ帳で開いたところ](../images/captures/VERIFY-46-04-b.png)

**画面46-19b**　同じファイルをメモ帳で開いたところ

<a id="ch46-screen-verify-40-04-c" name="ch46-screen-verify-40-04-c"></a>

![画面46-19c LGPO で読んだ Registry.pol の中身](../images/captures/VERIFY-46-04-c.png)

**画面46-19c**　LGPO で読んだ Registry.pol の中身

空の GPO を新しく作り、`Set-GPRegistryValue` で `HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application` の `MaxSize` を DWord の 20480 にしてから、GPT の `Machine\Registry.pol` の写しを3通りの方法で確認すると、[画面46-19a](#ch46-screen-verify-40-04-a)から[画面46-19c](#ch46-screen-verify-40-04-c)のようになります。[画面46-19a](#ch46-screen-verify-40-04-a)では、`ComputerVersion` が `AD Version: 0, SysVol Version: 0` から `AD Version: 1, SysVol Version: 1` に上がっています。`Format-Hex` で見た先頭の8バイトは `50 52 65 67 01 00 00 00`（右端の ASCII は `PReg....`）で、前の4バイトが署名0x67655250 を下位のバイトから並べたもの（ASCII で `PReg`）、後の4バイトがバージョンの 1 です。[[7]](#ch46-ref-7) 続く `5B 00 53 00 4F 00 46 00 ...` は、項目の始まりの `[` と、UTF-16LE のキーの名前 `SOFTWARE\Policies\Microsoft\Windows\EventLog\Application` で、右端には1文字おきに点を挟んだ `.S.O.F.T.W.A.R.E...` と出ます。`[` が項目の始まりであることは、[[7]](#ch46-ref-7)の `[key;value;type;size;data]` の形と対応します。

[画面46-19b](#ch46-screen-verify-40-04-b)は同じ写しをメモ帳で開いたところで、先頭に `PReg` が見え、続く文字は1文字ずつ空きを置いて並び、`Application` は途中で切れます。数値の部分は文字として読めません。[画面46-19c](#ch46-screen-verify-40-04-c)は `.\LGPO.exe /parse /m .\Registry.pol` の出力で、`Computer`、`SOFTWARE\Policies\Microsoft\Windows\EventLog\Application`、`MaxSize`、`DWORD:20480` が1行ずつ確認できます。`LGPO.exe`（Version 3.0.2004.13001）は Microsoft Security Compliance Toolkit に含まれるツールで、[[4]](#ch46-ref-4)最後の行のとおり署名者は `CN=Microsoft Corporation` です。Registry.pol は文字列と数値が混ざった専用の形式なので、読むには LGPO のような対応したツールを使います。

<a id="ch46-template-diagnosis" name="ch46-template-diagnosis"></a>

### 4.6 管理用テンプレートの表示と適用が失敗する箇所を確認する

障害の起きた所によって、確かめる場所が4つに分かれます。切り分けの判断の流れを[図46-11](#figure-46-administrative-templates-11)に示します。

<a id="figure-46-administrative-templates-11" name="figure-46-administrative-templates-11"></a>

![図46-11 管理用テンプレートの障害を調べる順序](../images/46-administrative-templates-11.png)

**図46-11**　管理用テンプレートの障害を調べる順序

[図46-11](#figure-46-administrative-templates-11)のとおり、確認先は、定義の読み込み（[4.6.1節](#ch46-template-diagnosis-c41cfcb)）、値の保存と適用（[4.6.2節](#ch46-template-diagnosis-77c01d9)）、機能による採用（[4.6.3節](#ch46-template-diagnosis-3502601)）、解除後の残留（[4.6.4節](#ch46-template-diagnosis-5e10a84)）です。表示の異常は定義ファイル側の問題で、端末への設定適用とは独立しています。端末側のレジストリ値を直接書き換える前に、この順に原因を特定します。

<a id="ch46-template-diagnosis-c41cfcb" name="ch46-template-diagnosis-c41cfcb"></a>

#### 4.6.1 定義を読み込めない

エディターが定義を読み込めないときは、Central Store の存在、参照した DC、ADMX/ADML の組、言語フォルダー、参照先名前空間、重複定義を確認します。代表的なエラーは、[3.1.1節](#ch46-admx-adml-b2bcd12)の名前空間の重複と、[3.1.4節](#ch46-admx-adml-e55e16c)の ADML にない文字列の ID です。名前空間の重複のエラーにはファイルのパスと行・列（`line 5, column 110` など）が出るので、どのファイルが原因かが分かります。[[1]](#ch46-ref-1) 定義の読み込みのエラーはエディターの表示の問題であり、端末への適用には影響しません（[2.1節](#ch46-template-purpose)）。そのため、定義の障害と Registry.pol 適用の障害は分けて調べます。[[1]](#ch46-ref-1)[[2]](#ch46-ref-2)

管理端末 1台だけで表示が違う場合は、先にその端末の `EnableLocalStoreOverride` と表示言語を調べます。たとえば値が `1` なら、同じドメイン GPO を開いてもその端末はローカルの定義を読みます[[2]](#ch46-ref-2)。複数の拠点の管理者だけで表示が違う場合は、参照先の DC ごとに Central Store の ADMX と該当言語の ADML を組で比べます。

Central Store を以前の版に戻しても、すでに保存した GPO のレジストリ設定まで元に戻るわけではありません。

<a id="ch46-template-diagnosis-77c01d9" name="ch46-template-diagnosis-77c01d9"></a>

#### 4.6.2 レジストリ値が設定されない

値が設定されないときは、保存されているか、対象か、届いたか、CSE が成功したか、の順に前の段階から調べます。まず GPO の Settings レポートを見て、Machine/User の対象側、GPO 状態、リンク・フィルターを確かめます。次に GPC/GPT 世代、ファイル Read、CSE の処理結果を確認します（イベントの読み方は[第45章 4.6節](45-rsop.md#ch45-activity-id)）。GPT のファイルを手動で上書きして直そうとすると、バージョンが合わなくなり、原因の手がかりも消えます。そのため、上書きの前に、変更検出と権限の根拠を調べます。

<a id="ch46-template-diagnosis-3502601" name="ch46-template-diagnosis-3502601"></a>

#### 4.6.3 値はあるが機能が変わらない

レジストリに値が届いていても、読む側の機能が変わらないことがあります。値を書くのは CSE ですが、それを採用するのは機能の側だからです。まず、対応 OS・製品のバージョン、値の型、正しいキーを確認します。次に、コンピューター側・ユーザー側の優先関係（[2.4.3節](#ch46-registry-processing-7e009f4)）と、再読み込み・再起動の要件（[2.2.4節](#ch46-definition-to-feature-b2f310a)）を調べます。ADMX の Supported on と説明、製品ドキュメントを確認します。レジストリの値が存在することだけでは、未対応の OS で機能が動作することを証明できません。

<a id="ch46-template-diagnosis-5e10a84" name="ch46-template-diagnosis-5e10a84"></a>

#### 4.6.4 解除したが値が残る

解除したのに値が残るのは、別のところで同じ値が書かれているか、解除しても消えない領域に値があるためであることが多いです（[2.5.3節](#ch46-policy-states-e9b4d2d)〜[2.5.7節](#ch46-policy-states-ec3f119)）。まず、上位 GPO、ローカル GPO、GPP、スクリプト、モバイルデバイス管理（MDM）、OSConfig（Windows Server 2025 のセキュリティ構成ツール）[[15]](#ch46-ref-15)などが同じ値を書いていないかを確認してください。次に、ポリシー キーの外（通常設定の領域）にある永続値、未構成時の定義、CSE の履歴と範囲外処理、機能の通常設定を調べます。履歴やキャッシュを無差別に削除すると解除に必要な証拠も失うため、先に保存します。

ポリシー キー（`HKLM:\SOFTWARE\Policies\ContosoTattoo` の `ManagedVal`）と通常設定の領域（`HKLM:\SOFTWARE\ContosoTattoo` の `TattooVal`）を同じ GPO（`GPO-Tattoo`）で同時に設定し、非昇格の標準ユーザーに対する ACL 保護（[2.5.5節](#ch46-observe-policies-acl)）と `Remove-GPLink` によるリンク解除後の残留差（[2.5.4節](#ch46-policy-states-f9aac1b)）を比較します。

> [!WARNING]
> この手順では試験用 OU（`OU=Tattoo`）と検証用 GPO（`GPO-Tattoo`）を作成し、検証用クライアント端末のレジストリへポリシー キーの内と外の双方に値を書き込みます。GPO 作成・リンク権限およびクライアント端末の管理者権限を使い、検証用 OU に限定して実行してください。確認後は GPO のリンク解除と `Remove-GPO` に加え、クライアント端末に残留した `HKLM:\SOFTWARE\ContosoTattoo` を管理者権限の PowerShell で `Remove-Item` により削除し、端末を元の OU へ戻してください。

```powershell
# 管理端末または DC：試験用 OU に GPO-Tattoo をリンクし、Policies 内外の 2 キーを設定
$ou = 'OU=Tattoo,DC=ad,DC=example,DC=com'
New-GPO -Name 'GPO-Tattoo' -Domain 'ad.example.com' |
    New-GPLink -Target $ou | Out-Null
Set-GPRegistryValue -Name 'GPO-Tattoo' -Domain 'ad.example.com' `
    -Key 'HKLM\SOFTWARE\Policies\ContosoTattoo' -ValueName 'ManagedVal' -Type DWord -Value 1 | Out-Null
Set-GPRegistryValue -Name 'GPO-Tattoo' -Domain 'ad.example.com' `
    -Key 'HKLM\SOFTWARE\ContosoTattoo' -ValueName 'TattooVal' -Type DWord -Value 1 | Out-Null

# クライアント端末：適用直後に両方の値が書かれたことを確認
gpupdate /target:computer /force
gpresult /scope computer /r
Get-ItemProperty HKLM:\SOFTWARE\Policies\ContosoTattoo | Format-List
Get-ItemProperty HKLM:\SOFTWARE\ContosoTattoo | Format-List

# クライアント端末（非昇格の標準ユーザー）：Policies 配下の書き換え・削除が拒否されることを確認
whoami; whoami /groups | Select-String 'Mandatory Level'
Set-ItemProperty HKLM:\SOFTWARE\Policies\ContosoTattoo -Name ManagedVal -Value 0
Remove-Item HKLM:\SOFTWARE\Policies\ContosoTattoo
(Get-ItemProperty HKLM:\SOFTWARE\Policies\ContosoTattoo).ManagedVal

# 管理端末または DC：GPO のリンクを解除
Remove-GPLink -Name 'GPO-Tattoo' -Target $ou -Domain 'ad.example.com'

# クライアント端末：再更新後に Policies 配下だけ消え、ポリシー キーの外の値が残ることを確認
gpupdate /target:computer /force
gpresult /scope computer /r
Get-ItemProperty HKLM:\SOFTWARE\Policies\ContosoTattoo | Format-List
Get-ItemProperty HKLM:\SOFTWARE\ContosoTattoo | Format-List

# 後片付け（管理端末または DC で GPO を削除し、クライアント端末の管理者権限で残留キーを削除）
Remove-GPO -Name 'GPO-Tattoo' -Domain 'ad.example.com'
Remove-Item -LiteralPath 'HKLM:\SOFTWARE\ContosoTattoo' -Recurse -Force
```

<a id="ch46-screen-verify-46-21" name="ch46-screen-verify-46-21"></a>

![画面46-20 ポリシー キーの値の自動削除・標準ユーザー保護とポリシー キーの外のキーの残留（タトゥーイング）](../images/captures/VERIFY-46-21.png)

**画面46-20**　ポリシー キーの値の自動削除・標準ユーザー保護とポリシー キーの外のキーの残留（タトゥーイング）

[画面46-20](#ch46-screen-verify-46-21)では、同じ GPO から書き込んだ 2つの値が、標準ユーザーによる変更とリンク解除の双方でどう振る舞うかを 3段階で追っています。

| 確認段階 | ポリシー キー（`HKLM:\SOFTWARE\Policies\ContosoTattoo`） | 通常設定の領域（`HKLM:\SOFTWARE\ContosoTattoo`） | 読み取れる仕組み |
|---|---|---|---|
| 1. `GPO-Tattoo` 適用直後 | `ManagedVal : 1` が作成される | `TattooVal : 1` が作成される | `gpresult /scope computer /r` の `Applied Group Policy Objects` に `GPO-Tattoo` が入り、両方のキーへ値が届く |
| 2. 非昇格の標準ユーザーによる変更試行 | `Set-ItemProperty`・`Remove-Item` とも `Requested registry access is not allowed.` で拒否され、`ManagedVal` は `1` のまま | — | `Mandatory Label\Medium Mandatory Level`（`S-1-16-8192`）の標準トークンではポリシー キーを書き換え・削除できない |
| 3. `Remove-GPLink` と再更新の後 | `Cannot find path 'HKLM:\SOFTWARE\Policies\ContosoTattoo' because it does not exist.` となり、キーごと自動削除される | `TattooVal : 1` がそのまま残る | `Applied Group Policy Objects` から `GPO-Tattoo` が外れると、GPO がポリシー キーに書いた値だけが Registry CSE により回収され、ポリシー キーの外の値はタトゥーイングとして残留する |

リンクを外した直後の `gpresult /scope computer /r` で対象 GPO が一覧から消えているのに値が残っている場合は、このように書き込み先がポリシー キーの外にあるか、別の管理手段が値を維持しています。ポリシー キーの外に残留した値は GPO の削除だけでは戻らないため、明示的な削除または上書きで回復します。

<a id="ch46-template-diagnosis-7e27ce4" name="ch46-template-diagnosis-7e27ce4"></a>

#### 4.6.5 GPO の設定と端末の値を比べる例

> [!WARNING]
> この手順は検証用 GPO を試験用 OU へリンクし、対象クライアントのレジストリ値を変更します。GPO 作成・リンク権限とクライアント端末での管理者権限を使い、検証用 OU で実行したうえで、末尾の `Remove-GPO` で削除しクライアント側の値が消えたことを確認してください。

管理端末または DC（GroupPolicy モジュールと GPO 作成・リンク権限が必要）で、検証用クライアント端末を配置した試験用 OU に検証用 GPO `Client Baseline` を作成・リンクして `MaxSize`（`20480`）を設定し、GPO に保存された値を上位キーから順に読み取ります。

確認するコマンドの例：

```powershell
# 管理端末または DC：検証用クライアントを置いた試験用 OU へ GPO を作成・リンクして値を設定（末尾の手順で削除）
$targetOu = 'OU=TestClients,DC=ad,DC=example,DC=com' # 検証用クライアント端末を配置した試験用 OU の DN
New-GPO -Name 'Client Baseline' -Domain 'ad.example.com' |
    New-GPLink -Target $targetOu | Out-Null
Set-GPRegistryValue -Name 'Client Baseline' -Domain 'ad.example.com' `
    -Key 'HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application' `
    -ValueName 'MaxSize' -Type DWord -Value 20480 | Out-Null

# GPO 全体の XML レポートと、Policies 直下の第 1 階層サブキーを確認
Get-GPOReport -Name 'Client Baseline' -Domain 'ad.example.com' -ReportType Xml
Get-GPRegistryValue -Name 'Client Baseline' -Domain 'ad.example.com' -Key 'HKLM\Software\Policies'
```

最後の行のようにキーだけを指定すると、`Get-GPRegistryValue` はそのキーの直下の値の設定と、設定を持つ第1階層のサブキーを返します。[[9]](#ch46-ref-9) `HKLM\Software\Policies` の直下に値がなければ、サブキー（たとえば `Software\Policies\Microsoft`）だけが返ります。返ったサブキーをたどって値のあるキーまで指定すると、[画面46-21a](#ch46-screen-verify-40-06-a)のように設定値を確認できます。

確認するコマンドの例：

```powershell
Get-GPRegistryValue -Name 'Client Baseline' -Domain 'ad.example.com' `
    -Key 'HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application'
```

<a id="ch46-screen-verify-40-06-a" name="ch46-screen-verify-40-06-a"></a>

![画面46-21a GPO に保存された値（Get-GPRegistryValue）](../images/captures/VERIFY-46-06-a.png)

**画面46-21a**　GPO に保存された値（Get-GPRegistryValue）

次に、対象端末でポリシーを更新して `MaxSize` を確認し、管理側で値を取り除いた後にもう一度端末で確認してから検証用 GPO を削除します。

確認するコマンドの例：

```powershell
# クライアント端末：ポリシー更新後のレジストリ値を確認（画面46-21b）
gpupdate /target:computer /force
reg query HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application /v MaxSize

# 管理端末または DC：GPO から値を取り除き、原本に項目がないことを確認（画面46-21c）
Remove-GPRegistryValue -Name 'Client Baseline' -Domain 'ad.example.com' `
    -Key 'HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application' -ValueName 'MaxSize'
Get-GPRegistryValue -Name 'Client Baseline' -Domain 'ad.example.com' -Key 'HKLM\Software\Policies'

# クライアント端末：再更新後に値とキーが消えたことを確認（画面46-21d）
gpupdate /target:computer /force
reg query HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application /v MaxSize

# 管理端末または DC：確認後に検証用 GPO を削除
Remove-GPO -Name 'Client Baseline' -Domain 'ad.example.com'
```

<a id="ch46-screen-verify-40-06-b" name="ch46-screen-verify-40-06-b"></a>

![画面46-21b 端末のレジストリの値（reg query）](../images/captures/VERIFY-46-06-b.png)

**画面46-21b**　端末のレジストリの値（reg query）

<a id="ch46-screen-verify-40-06-c" name="ch46-screen-verify-40-06-c"></a>

![画面46-21c GPO から値を取り除いた後（バージョンが上がり、設定がなくなる）](../images/captures/VERIFY-46-06-c.png)

**画面46-21c**　GPO から値を取り除いた後（バージョンが上がり、設定がなくなる）

<a id="ch46-screen-verify-40-06-d" name="ch46-screen-verify-40-06-d"></a>

![画面46-21d 端末で処理した後（値とキーが消える）](../images/captures/VERIFY-46-06-d.png)

**画面46-21d**　端末で処理した後（値とキーが消える）

クライアントを置いた OU にリンクした GPO に、`Set-GPRegistryValue` で Application の `MaxSize` を 20480 に設定し、GPO に保存された値と端末の実際のレジストリを比べると、[画面46-21a](#ch46-screen-verify-40-06-a)と[画面46-21b](#ch46-screen-verify-40-06-b)のようになります。その後、GPO から値を取り除くと、[画面46-21c](#ch46-screen-verify-40-06-c)と[画面46-21d](#ch46-screen-verify-40-06-d)のようになります。各画面の値は次のとおりです。

| 画面 | 画面の値 | 読み方 |
| --- | --- | --- |
| [画面46-21a](#ch46-screen-verify-40-06-a) | `KeyPath` が `SOFTWARE\Policies\Microsoft\Windows\EventLog\Application`、`Hive` が `LocalMachine`、`PolicyState` が `Set`、`Value` が 20480、`Type` が `DWord`、`ValueName` が `MaxSize` | 管理側で実行した `Get-GPRegistryValue … -Key 'HKLM\SOFTWARE\Policies\Microsoft\Windows\EventLog\Application'` の出力。値のあるキーまで指定しており、GPO に保存された値を示す |
| [画面46-21b](#ch46-screen-verify-40-06-b) | `MaxSize    REG_DWORD    0x5000` | 端末で `gpupdate /target:computer /force` の後に実行した `reg query` の出力。`0x5000` は 16進で 20480 で、端末の実際の値を示す |
| [画面46-21c](#ch46-screen-verify-40-06-c) | `ComputerVersion` が `AD Version: 2, SysVol Version: 2`。続く `Get-GPRegistryValue` による親のキー `HKLM\Software\Policies` の確認は `The following Group Policy registry setting was not found` で失敗する | `Remove-GPRegistryValue` で値を取り除いた直後。GPO のバージョンが上がり、コンピューター側にこのキーの下の設定がなくなった[[9]](#ch46-ref-9) |
| [画面46-21d](#ch46-screen-verify-40-06-d) | `reg query` が `ERROR: The system was unable to find the specified registry key or value.` を返す | 端末で `gpupdate /target:computer /force` を実行した後。値だけでなく `Application` のキーも消えている。このキーにほかの値がなかったため |

GPO 側の出力は保存された設定、端末の `reg query` は実際の状態であり、別々に読んで比べます。`Remove-GPRegistryValue` の説明（例 1、キーは `HKCU\Software\Policies\...`）には、設定を GPO から取り除いても端末のレジストリ値は消えず、消すには `Set-GPRegistryValue` で設定を無効にする必要がある、と書かれています。[[22]](#ch46-ref-22) 一方、この手順（`Software\Policies` の下、Windows Server 2025 の端末）では、[画面46-21d](#ch46-screen-verify-40-06-d)のとおり、取り除いたあとの更新で値もキーも消えます。この節の手順と説明は、実機の結果を前提にしています。解除後に値が残る場合の見分け方は[2.5.4節](#ch46-policy-states-f9aac1b)のとおりです。

出力は GPO に保存された設定であり、対象端末の現在の全レジストリ状態ではありません。対象端末では gpresult と Group Policy Operational を照合し（[第45章 4.4節](45-rsop.md#ch45-gpresult)）、必要なキーを製品仕様に従って読み取ります。レポートやキー値には機密構成が含まれ得るため保管先を制限します。

<a id="ch46-summary" name="ch46-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| ADMX／ADML の定義と `Registry.pol` のペイロードはどう分かれて機能まで届くか | 管理端末のエディターが ADMX／ADML を読んで設定画面を表示し、選んだ値を GPO の `Registry.pol` に保存します。対象端末では Registry CSE が `Registry.pol` をレジストリへ書き込み、OS やアプリケーションがその値を採用します。| [2.2 定義から機能までの4つの段階](#ch46-definition-to-feature)、[3.2 Registry.pol の物理形式](#ch46-registry-pol) |
| Central Store があるドメインでローカルの ADMX を更新しても編集画面が変わらないのはなぜか | ドメインに Central Store がある場合、エディターは既定で SYSVOL 側の定義を参照し、管理端末ローカルの `PolicyDefinitions` を使わないためです。更新時は新フォルダーで一式を組み立てて切り替えます。| [2.3 Central Store とローカル定義](#ch46-central-store)、[4.2 エディターが参照する定義の場所を確認する](#ch46-observe-central-store) |
| 複数 GPO の同じ値や Computer／User の同名設定、変更なしの更新はどう処理されるか | 同じハイブ・キー・値名は優先度の高い GPO が残り、Computer は HKLM、User は HKCU へ独立して書かれます。既定では GPC／GPT のバージョン変化時のみ再処理され、未変更時の再適用はポリシーで制御します。| [2.4 適用と競合の処理](#ch46-registry-processing)、[4.3 親子 OU の GPO リンクにおける継承の優先順位を確認する](#ch46-observe-parent-child-gpo-override) |
| 「有効」「無効」「未構成」の違いと、解除後に値が残る条件は何か | 「有効」は定義の値を保存し、「無効」は別の値または削除指示を保存して上位を上書きできます。「未構成」は項目を除きますが、ポリシー キーの外へ書かれた値や別手段で書かれた値は自動削除されず残ります。| [2.5 有効・無効・未構成と解除](#ch46-policy-states)、[4.4 有効・無効・未構成で保存される内容を確認する](#ch46-observe-policy-states) |
| 新しい定義に含まれない旧設定が `Extra Registry Settings` に出たらどう扱うか | GPO 内の設定値が消えたわけではなく、現在の定義集合に対応項目がない状態です。キー・値名・型・データを確認し、必要に応じて旧定義と `EnableLocalStoreOverride` またはコマンドレットで保守します。| [2.6 混在環境と定義の保守](#ch46-template-maintenance)、[4.6 管理用テンプレートの表示と適用が失敗する箇所を確認する](#ch46-template-diagnosis) |

<a id="ch46-related" name="ch46-related"></a>

関係する章は次のとおりです。グループポリシーの取得、優先順位、処理順の前提は[第42章](42-core-group-policy.md#ch42-overview)、エディターによる編集と保存の流れは[第44章](44-gpo-editor.md#ch44-overview)、適用結果の照会は[第45章](45-rsop.md#ch45-overview)、任意のレジストリ値などを配る基本設定（GPP）の処理モデルは[第56章](56-group-policy-preferences.md#ch56-overview)、複数機能にまたがる障害の切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-overview)で扱います。

<a id="ch46-references" name="ch46-references"></a>

## 参考資料

- [1] <a id="ch46-ref-1" name="ch46-ref-1"></a>Microsoft Learn, Central Store の作成と管理、KB3087759。https://learn.microsoft.com/en-us/troubleshoot/windows-client/group-policy/create-and-manage-central-store
- [2] <a id="ch46-ref-2" name="ch46-ref-2"></a>Microsoft Learn, Group Policy settings show as Extra Registry Settings and can't be edited。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/group-policy-settings-show-as-extra-registry-settings
- [3] <a id="ch46-ref-3" name="ch46-ref-3"></a>Microsoft Learn, Group Policy processing。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-processing
- [4] <a id="ch46-ref-4" name="ch46-ref-4"></a>Microsoft Learn, Security Compliance Toolkit、LGPO。https://learn.microsoft.com/en-us/windows/security/operating-system-security/device-management/windows-security-configuration-framework/security-compliance-toolkit-10
- [5] <a id="ch46-ref-5" name="ch46-ref-5"></a>Microsoft Learn, Group Policy Management Console。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-management-console
- [6] <a id="ch46-ref-6" name="ch46-ref-6"></a>Microsoft Learn, ユーザー GPO 取得のコンピューター Read 要件。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/cannot-apply-user-gpo-when-computer-objects-dont-have-read-permissions
- [7] <a id="ch46-ref-7" name="ch46-ref-7"></a>Microsoft Learn, Registry Policy File Format（公開形式資料）。https://learn.microsoft.com/en-us/previous-versions/windows/desktop/policy/registry-policy-file-format
- [8] <a id="ch46-ref-8" name="ch46-ref-8"></a>How Administrative Templates Extension Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc758189(v=ws.10)
- [9] <a id="ch46-ref-9" name="ch46-ref-9"></a>Microsoft Learn, GroupPolicy コマンド参照。
  https://learn.microsoft.com/en-us/powershell/module/grouppolicy/get-gpregistryvalue?view=windowsserver2025-ps
  https://learn.microsoft.com/en-us/powershell/module/grouppolicy/get-gporeport?view=windowsserver2025-ps
- [10] <a id="ch46-ref-10" name="ch46-ref-10"></a>[MS-GPREG] 2.2.1 Registry Policy Message Syntax。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpreg/5c092c22-bf6b-4e7f-b180-b20743d368f5
- [11] <a id="ch46-ref-11" name="ch46-ref-11"></a>Policy CSP - ADMX_GroupPolicy。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy
- [12] <a id="ch46-ref-12" name="ch46-ref-12"></a>Known issues managing a Windows 10 Group Policy client in Windows Server 2012 R2。https://learn.microsoft.com/en-us/troubleshoot/windows-client/active-directory/known-issues-for-group-policy-clients
- [13] <a id="ch46-ref-13" name="ch46-ref-13"></a>Policy CSP - ADMX_COM。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-com
- [14] <a id="ch46-ref-14" name="ch46-ref-14"></a>Policy CSP - ADMX_DiskQuota。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-diskquota
- [15] <a id="ch46-ref-15" name="ch46-ref-15"></a>Microsoft Learn, OSConfig security configuration for Windows Server。https://learn.microsoft.com/en-us/windows-server/security/osconfig/osconfig-overview
- [16] <a id="ch46-ref-16" name="ch46-ref-16"></a>Microsoft Learn, Group Policy overview for Windows Server。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-overview
- [17] <a id="ch46-ref-17" name="ch46-ref-17"></a>[MS-GPREG] 3.2.5.1.2 New or Changed GPO List Processing。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpreg/57226664-ce00-4487-994e-a6b3820f3e49
- [18] <a id="ch46-ref-18" name="ch46-ref-18"></a>Microsoft Learn, Creating a Policy Callback Function（GPExtensions および CSE ポリシー制御値）。https://learn.microsoft.com/en-us/previous-versions/windows/desktop/policy/creating-a-policy-callback-function
- [19] <a id="ch46-ref-19" name="ch46-ref-19"></a>Microsoft Download Center, Administrative Templates (.admx) for Windows Server 2025。https://www.microsoft.com/en-us/download/details.aspx?id=108594
- [20] <a id="ch46-ref-20" name="ch46-ref-20"></a>[MS-GPREG] 6 Appendix A: Product Behavior。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpreg/f8b00609-d190-4d6c-91a8-a3c41fb6882b
- [21] <a id="ch46-ref-21" name="ch46-ref-21"></a>Microsoft Learn, Windows Firewall tools（Group policy processing considerations）。https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/tools#group-policy-processing-considerations
- [22] <a id="ch46-ref-22" name="ch46-ref-22"></a>Microsoft Learn, Remove-GPRegistryValue。https://learn.microsoft.com/en-us/powershell/module/grouppolicy/remove-gpregistryvalue?view=windowsserver2025-ps

[前の章：第45章](45-rsop.md)｜[目次](../README.md#章一覧)｜[次の章：第47章](47-security-settings.md)
