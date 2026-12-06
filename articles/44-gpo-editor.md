# グループポリシー編集の仕組み

[前の章：第43章](43-gpmc.md)｜[目次](../README.md#章一覧)｜[次の章：第45章](45-rsop.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象: Windows Server 2025、Windows の Group Policy Management Editor と Local Group Policy Editor。

<a id="ch44-key-points" name="ch44-key-points"></a>

**この章のキーポイント**

- [グループポリシー](../GLOSSARY.md#term-group-policy)編集では、入力画面を提供する管理側の編集拡張と、端末上で設定を適用する[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）が分離しています。これにより、管理端末と対象端末の OS バージョン差があっても多様な設定分野を扱えます。
- エディターで値を変更すると、設定の種類に応じたファイルと形式で[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）に保存されます。端末の設定が変わるのは、CSE がその内容を取得して処理した後です。
- [管理用テンプレート](../GLOSSARY.md#term-admx-adml)の ADMX と ADML はエディターの項目や表示を定め、端末へ配るレジストリ設定は [`Registry.pol`](../GLOSSARY.md#term-registry-pol) に保存されます。定義ファイルと設定の実際の値は別です。
- 設定を外した後に端末へ何が残るかは拡張ごとに異なります。未構成に戻したり GPO のリンクを外したりしても、端末の状態が元に戻るとは限りません。

**目次**

- [1. 概要：グループポリシー編集とは何か](#ch44-overview)
  - [1.1 グループポリシー編集とは何か](#ch44-overview-6f184e3)
  - [1.2 編集画面の拡張と設定値の保存を分けるメリット](#ch44-overview-934eab4)
  - [1.3 全体像](#ch44-overview-64e9e2f)
- [2. 基本：グループポリシー編集を成り立たせる仕組み](#ch44-basics)
  - [2.1 GPO の設定を編集するツール](#ch44-editor-purpose)
  - [2.2 編集側と適用側の拡張](#ch44-editor-client-extensions)
  - [2.3 ドメイン GPO とローカル GPO](#ch44-domain-local-gpo)
  - [2.4 入力 UI から保存ファイルへ](#ch44-editor-save-flow)
  - [2.5 Administrative Templates の定義](#ch44-template-definitions)
  - [2.6 編集権限とセキュリティ](#ch44-editor-rights)
  - [2.7 同時編集、バックアップ、設定の解除](#ch44-edit-lifecycle)
  - [2.8 状態の確認に使う値とコマンド](#ch44-observations)
- [3. 詳細：編集拡張の保存仕様とパラメータ](#ch44-details)
  - [3.1 そのほかの編集拡張](#ch44-extension-payloads)
  - [3.2 Windows Server 2025 での状態と歴史的背景](#ch44-version-history)
  - [3.3 設定値・既定値・上限の一覧](#ch44-settings-limits)
- [4. 実機で確かめる：GPO の編集と保存先の動作](#ch44-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch44-ho-tools)
  - [4.2 ドメイン GPO とローカル GPO のエディターの違いを確認する](#ch44-observe-editor-purpose)
  - [4.3 ローカル GPO の保存ファイルと適用状態を確認する](#ch44-observe-domain-local-gpo)
  - [4.4 編集前後の GPC と GPT を確認する](#ch44-observe-editor-save-flow)
  - [4.5 管理用テンプレートの定義と未定義設定を確認する](#ch44-observe-template-definitions)
  - [4.6 基本設定の入力項目と保存された XML を確認する](#ch44-observe-extension-payloads)
  - [4.7 GPO の編集が失敗した段階を確認する](#ch44-editor-diagnosis)
- [まとめ](#ch44-summary)
- [参考資料](#ch44-references)

<a id="ch44-overview" name="ch44-overview"></a>

## 1. 概要：グループポリシー編集とは何か

<a id="ch44-overview-6f184e3" name="ch44-overview-6f184e3"></a>

### 1.1 グループポリシー編集とは何か

[グループポリシー管理エディター](../GLOSSARY.md#term-gpo-editor)は、GPO 内部の個々の設定項目を入力・保存するツールです[[1]](#ch44-ref-1)[[2]](#ch44-ref-2)。[第43章](43-gpmc.md#ch43-overview)の[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）から GPO を開くと起動します。端末単体向けには、Local Group Policy Editor があります。エディターは各設定分野に対応する編集拡張を通じて、[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）の[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC）と [SYSVOL](../GLOSSARY.md#term-sysvol) の[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT）へ設定を書き込みます。対象端末では対応する CSE がその保存内容を読み取り、機能へ反映します[[2]](#ch44-ref-2)[[3]](#ch44-ref-3)。

グループポリシー編集には、次の4つの特徴があります[[1]](#ch44-ref-1)[[2]](#ch44-ref-2)[[5]](#ch44-ref-5)。

| 特徴 | 内容 |
| --- | --- |
| 編集拡張と適用拡張（CSE）の分離 | 管理端末側の編集拡張が入力 UI と保存形式を扱い、対象端末側の CSE が保存データを解釈して適用する |
| 拡張ごとの独立した保存形式 | 管理用テンプレートは `Registry.pol`、基本設定（Preferences）は XML、セキュリティ設定やスクリプトはそれぞれの専用ファイルへ保存する |
| 表示定義（ADMX／ADML）と設定の実際の値の分離 | 管理用テンプレートの画面表示は ADMX／ADML（[Central Store](../GLOSSARY.md#term-central-store) またはローカル）が決め、端末が処理する設定値は `Registry.pol` に独立して保持する |
| ドメイン GPO とローカル GPO の二系統 | ドメイン GPO は AD DS の GPC と SYSVOL の GPT に保存されて複製されるが、ローカル GPO は端末のローカルフォルダーだけに保存される |

編集操作で確定するのは GPO への保存までであり、複製や端末への反映、設定解除後の自動復元までは保証されません[[2]](#ch44-ref-2)[[5]](#ch44-ref-5)[[13]](#ch44-ref-13)。

| 保証すること | 保証しないこと |
| --- | --- |
| 設定ダイアログで `OK` または `Apply` を押した時点で、対応する設定ファイルと GPO の世代番号・拡張情報が保存されること | 保存した瞬間に全[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）へ複製され、対象端末へ設定が即時反映されること |
| 対応する ADMX／ADML が管理端末から失われても、`Registry.pol` に保存済みの値が消えずに端末での適用が継続すること | 複数の管理者が同じ GPO の別項目を同時に編集したとき、項目単位で自動マージされること |
| 管理用テンプレートのポリシー専用の領域（`Software\Policies` 配下）に書いた設定が、範囲外になった際に原則除去されること | Preferences やセキュリティ設定、スクリプトによる変更まで、リンク解除や未構成化だけで自動的に元へ戻ること |

グループポリシー編集の仕組みは、次の作業で必要になります。

- **運用**：ローカル GPO とドメイン GPO を取り違えない、Central Store の更新漏れや `Extra Registry Settings` の原因を切り分ける
- **セキュリティ**：編集権限とリンク権限を分けて委任する、スクリプトや Preferences に埋め込まれた設定が範囲外解除後も残る影響を見積もる
- **移行と構成変更**：新しい OS や製品向けの ADMX を Central Store へ導入する、同時編集による上書き事故を防ぐ運用手順を整える

<a id="ch44-overview-934eab4" name="ch44-overview-934eab4"></a>

### 1.2 編集画面の拡張と設定値の保存を分けるメリット

編集拡張のプラグイン化と、表示定義を設定の実際の値から分けたことにより、グループポリシーの編集基盤は次の要件を満たします[[2]](#ch44-ref-2)[[5]](#ch44-ref-5)。

- OS のバージョンや製品が増えるたびに、エディター本体を作り直さずに新しい設定分野や設定項目を追加できること
- 管理端末から編集する際の表示名・多言語説明と、対象端末が高速に読み取って適用する設定データを両立させること
- ネットワーク経由で DC のデータを書き換えるドメイン GPO と、スタンドアロン端末向けのローカル GPO を共通の操作モデルで扱えること

すべての設定形式を単一の固定スキーマへまとめたり、管理側の表示定義（ADMX／ADML）を毎回 GPO ごとに対象端末へ配布したりすると、新しい設定分野の追加や多言語化、SYSVOL の容量・複製負荷が成り立たなくなります[[2]](#ch44-ref-2)[[5]](#ch44-ref-5)。実際、旧来の ADM 方式ではテンプレートファイルを GPO ごとに SYSVOL へ複製したため、容量増大と複製負荷が課題になりました[[5]](#ch44-ref-5)。

現行の仕組みでは、設定分野ごとに編集拡張と CSE がプラグインとして分離されています。管理用テンプレートでは表示定義を言語中立の ADMX と言語別の ADML へ分けてドメイン共通の Central Store へ集約し、各 GPO には設定値だけのバイナリ（`Registry.pol`）が保存されます[[2]](#ch44-ref-2)[[5]](#ch44-ref-5)[[11]](#ch44-ref-11)。

ローカル GPO は AD DS 上の GPC や Preferences ノードを持たず、端末の `gpt.ini` とローカルファイルだけで完結します[[2]](#ch44-ref-2)[[15]](#ch44-ref-15)。また、Central Store があるドメインでも、編集端末に `EnableLocalStoreOverride` を設定すれば例外的にローカル定義を優先できます[[5]](#ch44-ref-5)[[14]](#ch44-ref-14)。

この設計では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 編集拡張と適用拡張（CSE）の対応付け | 管理端末で保存した設定を、対象端末で対応する CSE に確実に渡す[[2]](#ch44-ref-2)[[3]](#ch44-ref-3) | GPC の拡張グローバル一意識別子（GUID）一覧と端末の `GPExtensions` 登録・適用履歴 |
| ドメイン GPO とローカル GPO の区別 | 見た目が似たエディターで編集先と保存先・機能差を取り違えない[[1]](#ch44-ref-1)[[2]](#ch44-ref-2)[[15]](#ch44-ref-15) | ルート表記の違い、GPC／GPT と `System32\GroupPolicy` の保存構造、ローカル編集の制約 |
| 入力から保存・複製・反映までの段階管理 | 有効・無効・未構成の意味を正確に保存し、保存後の伝播段階を追えるようにする[[2]](#ch44-ref-2)[[4]](#ch44-ref-4) | 3状態の記録、`OK`／`Apply` 時の GPC／GPT 世代更新、保存から反映までの 5段階 |
| 表示定義と設定の実際の値を分けた管理 | 複数管理端末で同じ項目を表示し、定義欠落時にも設定の実際の値を壊さない[[5]](#ch44-ref-5)[[11]](#ch44-ref-11)[[14]](#ch44-ref-14) | Central Store とローカル定義の選択、`Registry.pol` 形式、`Extra Registry Settings` の扱い |
| 編集権限とリンク権限の分離 | GPO の中身を変える権限と適用範囲を変える権限を安全に委任する[[1]](#ch44-ref-1)[[16]](#ch44-ref-16) | GPO の[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）と管理範囲（SOM）の権限分離、AD と SYSVOL の権限整合 |
| 同時編集の衝突回避と解除時の残存制御 | 排他ロックがない前提で上書きを防ぎ、解除後に残る設定を把握する[[2]](#ch44-ref-2)[[9]](#ch44-ref-9)[[13]](#ch44-ref-13) | ファイル単位の上書き挙動、バックアップの活用、拡張ごとの範囲外解除規則 |

<a id="ch44-overview-64e9e2f" name="ch44-overview-64e9e2f"></a>

### 1.3 全体像

管理端末上の編集拡張が設定を GPO へ保存し、対象端末上の CSE がそれを読み取って機能へ反映する分担を[図44-1](#figure-44-gpo-editor-01)に示します。

<a id="figure-44-gpo-editor-01" name="figure-44-gpo-editor-01"></a>

![図44-1 編集側の拡張と適用側の CSE](../images/44-gpo-editor-01.png)

**図44-1**　編集側の拡張と適用側の CSE

[図44-1](#figure-44-gpo-editor-01)のとおり、管理端末ではエディターから呼び出された編集拡張が入力画面を提供し、設定の種類に応じた形式で DC 上にある GPO（GPC と GPT）へ保存します。対象端末では、グループポリシー基盤が GPO を取得し、対応する CSE が各機能へ設定を反映します。ローカル GPO の場合は対象端末上に保存され、DC を介さずに CSE が直接処理します。エディターに表示されるのは GPO に保存された内容であり、対象端末の実効状態は端末側で別に確かめます。

<a id="ch44-basics" name="ch44-basics"></a>

## 2. 基本：グループポリシー編集を成り立たせる仕組み

<a id="ch44-editor-purpose" name="ch44-editor-purpose"></a>

### 2.1 GPO の設定を編集するツール

Group Policy Management Editor は、GPO 内部の設定を編集する Microsoft 管理コンソール（MMC）ベースのツールです。GPMC が GPO の作成・リンク・委任・バックアップ・結果などを管理するのに対し、エディターは「その GPO に何を保存するか」を扱います。エディターで設定を有効にしても、対象[組織単位](../GLOSSARY.md#term-ou)（OU）へ自動的にリンクされるわけではありません。たとえば、[画面44-10c](#ch44-screen-verify-38-04-c)のレポートに写る GPO は、Links が `None` で、どこにもリンクされていません。[[1]](#ch44-ref-1)

ドメイン GPO は GPMC で対象 GPO を選び、Edit から Group Policy Management Editor を開きます。通常 `gpedit.msc` として起動する Local Group Policy Editor は、そのコンピューターのローカル GPO を編集します。2つは見た目が似ていますが、手元の gpedit で変更した内容はそのコンピューターのローカル GPO に保存され、ドメイン GPO には入りません。[[1]](#ch44-ref-1)[[2]](#ch44-ref-2)

編集者が見た「有効」という表示、対象端末のクライアント側拡張（CSE）が構成した値、アプリケーションが実際に使った値は、別々の状態です。エディターで「有効」と表示されていても、その GPO がどこにもリンクされていなければ端末には届きません。端末の CSE が値を書いても、アプリケーションがその値を読むのは再起動の後かもしれません。

ドメイン GPO の実体は、AD DS の GPC と SYSVOL の GPT に分かれて保存され、管理端末が DC の両保存先へ書き込み、対象端末が参照先 DC から読み取ります（[第42章 図42-2](42-core-group-policy.md#figure-42-core-group-policy-01)）。

編集用端末の OS と ADMX が新しくても、対象端末の OS やアプリケーションが対応するとは限りません。表示名が似た GPO や、同じ名前の別ドメインの GPO があり得るので、GPO 名、GPO 識別子、ドメイン、使用 DC、ローカルかドメインかを最初に確定します。ドメイン GPO なら、エディターのルート（[画面44-7](#ch44-screen-verify-38-01)）や GPO の ID で、どれを編集しているかを先に確かめます。

さらに詳しく：[3.2 Windows Server 2025 での状態と歴史的背景](#ch44-version-history)

実機で確かめる：[4.2.1 ドメイン GPO とローカル GPO のエディター比較](#ch44-screen-verify-38-01-section)

<a id="ch44-editor-client-extensions" name="ch44-editor-client-extensions"></a>

### 2.2 編集側と適用側の拡張

編集拡張は管理端末で設定を保存し、CSE は対象端末でその設定を処理します（[図44-1](#figure-44-gpo-editor-01)）。

<a id="ch44-editor-client-extensions-b9befa7" name="ch44-editor-client-extensions-b9befa7"></a>

#### 2.2.1 編集拡張は管理端末上にある

エディターの各ノードは拡張可能な UI です。Administrative Templates、Scripts、Security Settings、Software Installation、[Folder Redirection](../GLOSSARY.md#term-folder-redirection) などは、設定分野を扱う編集拡張を持ちます。編集拡張は管理端末で動き、DC 上で動くとは限りません。旧来は「サーバー側拡張」と呼ばれていた部品です。[[2]](#ch44-ref-2)

エディターは GPO を読み、各拡張は固有の入力 UI と保存形式を扱います。ADMX（管理用テンプレートの定義ファイル。[2.5節](#ch44-template-definitions)）を利用する管理用テンプレートは、レジストリ設定の UI を定義します。セキュリティ拡張はセキュリティテンプレートなどを扱い、スクリプト拡張は実行ファイル名・引数・イベントと順序を扱います。同じエディターの下にあっても、保存されるファイルは拡張ごとに違います。同じ「レジストリ」の設定でも、管理用テンプレートで作ったものは `Registry.pol` に、Preferences の Registry で作ったものは `Preferences\Registry\Registry.xml` に保存されます（[画面44-12d](#ch44-screen-verify-38-05-d)）。このため、同じ保存ファイルを前提にしてはなりません。

<a id="ch44-editor-client-extensions-dda4b4b" name="ch44-editor-client-extensions-dda4b4b"></a>

#### 2.2.2 CSE は対象端末上で動く

対象端末の Group Policy サービスは対象 GPO 一覧を構築し、GPC の拡張情報などを用いて必要な CSE を呼びます。GPC の `gPCMachineExtensionNames` と `gPCUserExtensionNames` には、データを持つ CSE のグローバル一意識別子（GUID）が並びます（具体例は[画面44-9a](#ch44-screen-verify-38-03-a)）。CSE は設定を読み、端末のレジストリやセキュリティ、ファイル・アプリケーションなどへ反映します。CSE が動くのは、対象端末がグループポリシーを処理するときです。エディターを閉じても、対象端末の CSE が直接呼び出されることはありません。[[3]](#ch44-ref-3)[[4]](#ch44-ref-4)

編集拡張と CSE は論理的に対応しても、同一 DLL、同一プロセスとは限らず、同じ OS のバージョンで提供されるとも限りません。第三者製品の場合は、管理端末へ編集拡張、対象端末へ対応 CSE、設定を使う製品を正しく配置する必要があります。GPO をコピーしても第三者 CSE の導入は完了しません。

<a id="ch44-observe-gp-history-cse-keys" name="ch44-observe-gp-history-cse-keys"></a>

#### 2.2.3 Group Policy\History 配下の CSE GUID 別適用履歴キーの表示

対象端末で処理された CSE ごとの適用履歴は、`HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\History` 配下の CSE GUID 別サブキーに記録されます（範囲外解除の仕組みは[2.7.3節](#ch44-edit-lifecycle-6b06954)）。

```powershell
Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\History' -ErrorAction SilentlyContinue |
    Select-Object -First 10 PSChildName |
    Format-Table -AutoSize
```

<a id="ch44-screen-verify-38-11" name="ch44-screen-verify-38-11"></a>

![画面44-1 クライアント端末の Group Policy\History 配下 CSE GUID 一覧](../images/captures/VERIFY-44-11.png)

**画面44-1**　クライアント端末の Group Policy\History 配下 CSE GUID 一覧

[画面44-1](#ch44-screen-verify-38-11)には、これまでにこの端末で処理された6つの CSE の GUID が並んでいます。具体的には `{35378EAC-…}`（管理用テンプレート Registry）、`{42B5FAAE-…}`（Scripts）、`{827D319E-…}`（Security）、`{B087BE9D-…}`（Preferences Registry）、`{c6dc5466-…}`（Software Installation）、`{F3CCC681-…}`（Audit Policy Configuration）です。Group Policy サービス（GPSvc）はこの `History` 配下に前回適用した GPO 一覧を CSE ごとに記録し、次回更新時に範囲外となった GPO を判定して各 CSE へ通知します。

<a id="ch44-editor-client-extensions-9f8dbce" name="ch44-editor-client-extensions-9f8dbce"></a>

#### 2.2.4 基盤が扱う範囲

グループポリシー基盤は適用対象、順序、変更、実行条件を管理します。拡張固有のファイルの中身を解釈するのはそれぞれの CSE であり、別の拡張の処理に依存する設定の整合は管理者側で設計します。エディターは書式の上で正しい設定を保存できますが、外部共有の到達性、アプリケーションの導入有無、スクリプト内部の実行エラーなどは、端末で実際に処理した段階で初めて判明します。[[3]](#ch44-ref-3)

さらに詳しく：[3.1 そのほかの編集拡張](#ch44-extension-payloads)

<a id="ch44-domain-local-gpo" name="ch44-domain-local-gpo"></a>

### 2.3 ドメイン GPO とローカル GPO

ドメイン GPO とローカル GPO はエディターの見た目が似ていても、保存先、複製、編集の開始方法、扱える範囲が違います。これら4点の違いを[図44-2](#figure-44-gpo-editor-02)に示します。

<a id="figure-44-gpo-editor-02" name="figure-44-gpo-editor-02"></a>

![図44-2 ドメイン GPO とローカル GPO の違い](../images/44-gpo-editor-02.png)

**図44-2**　ドメイン GPO とローカル GPO の違い

[図44-2](#figure-44-gpo-editor-02)のとおり、ドメイン GPO とローカル GPO では保存先も複製の仕組みも異なります。ドメイン GPO は GPC を AD DS に、GPT を SYSVOL に配置し、GPC は [AD DS の複製](../GLOSSARY.md#term-ad-replication)で、GPT は分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）で他の DC へ届きます。一方、ローカル GPO には AD DS 上の GPC がなく、端末の `%SystemRoot%\System32\GroupPolicy` を基本の保存先として管理情報と設定を保持するため、DC 間で複製されず端末ごとに独立して存在します。開いている対象がどちらかを見分けるには、エディターのルート表記を確認します。

<a id="ch44-domain-local-gpo-bdde382" name="ch44-domain-local-gpo-bdde382"></a>

#### 2.3.1 ドメイン GPO

GPC はドメインの System\Policies にあり、GPT は SYSVOL の Policies\{GPO 識別子} にあります。GPMC で Edit を選ぶと、その GPO を対象としてエディターが開きます。リンク経由で同じ GPO を開いても、リンクごとの設定のコピーを編集しているのではなく、1つの GPO に保存された設定本体を編集します。[[1]](#ch44-ref-1)

たとえば同じ GPO が3つの OU へリンクされている場合、1つの OU から開いて編集しても3つの OU すべてに影響します。編集を始める前に GPMC の `Scope` タブで他のリンク先を確認し、特定の OU だけ設定を変えたい場合は新しい GPO を作ってリンクを分けてください。

GPO に Computer Configuration と User Configuration があり、保存先も Machine と User へ分かれます。コンピューターだけを含む OU へリンクした GPO の User Configuration は、通常、ユーザーの所在に基づく一覧には入りません。ループバックなど明示した設計が必要です。エディターにユーザー設定が表示できることは、そのリンクからユーザーへ届く証拠ではありません。[[4]](#ch44-ref-4)

<a id="ch44-domain-local-gpo-f450629" name="ch44-domain-local-gpo-f450629"></a>

#### 2.3.2 ローカル GPO

ローカル GPO には AD DS 上の GPC がなく、ローカルファイルに管理情報と設定を保存します。基本の保存先は `%SystemRoot%\System32\GroupPolicy` です。ドメイン GPO と違って DC 間では複製されず、端末ごとに別々のローカル GPO があります。[[2]](#ch44-ref-2)

Windows には、ローカルコンピューターポリシーに加え、管理者・非管理者やユーザー別のローカルユーザーポリシーを扱える構成があります。どのローカル GPO が存在し、どれが適用されるかは OS とエディションで異なります。MMC スナップインでは、設定を編集する前に対象のユーザーやコンピューターを確かめます。

ローカルポリシーは通常、AD のコンテナーにリンクされた GPO より前に処理され、同じ設定をドメイン側が定義すれば、ドメイン側の設定がローカルの設定を上書きします。[[4]](#ch44-ref-4) ただしドメイン側の GPO が定義していない設定は、ローカルの値が残り得ます。ドメイン GPO の設定画面を空にしたことだけで、その端末のローカル設定が無くなるわけではありません。ローカル GPO の処理そのものを止める設定として「Turn off Local Group Policy Objects processing」があります。この設定は、ドメインに参加したコンピューターではドメインの GPO でだけ構成することが強く推奨され、ワークグループのコンピューターでは無視されます。[[12]](#ch44-ref-12)

実機で確かめる：[4.3.1 設定前のローカル GPO のフォルダー](#ch44-screen-verify-38-02-a-section)

<a id="ch44-observe-local-vs-domain-gpo" name="ch44-observe-local-vs-domain-gpo"></a>

#### 2.3.3 ローカル GPO の Registry.pol とドメイン GPO の適用一覧の表示

ローカル GPO 用 `Machine\Registry.pol` の有無と、ドメイン GPO・ローカル GPO の適用一覧は、ファイル確認と `gpresult /scope computer /r` の出力に表れます（診断時の見方は[4.7.4節](#ch44-editor-diagnosis-ac8b9da)）。

```powershell
Get-Item 'C:\Windows\System32\GroupPolicy\Machine\Registry.pol' -ErrorAction SilentlyContinue |
    Select-Object FullName,Length,LastWriteTime |
    Format-List
# 英語版 OS の見出しで抽出（日本語版 OS では '適用されたグループ ポリシー|ローカル グループ ポリシー|GPO:' などに読み替える）
gpresult /scope computer /r |
    Select-String 'Applied Group Policy Objects|Local Group Policy|Default Domain' -Context 0,4 |
    Select-Object -First 15
```

<a id="ch44-screen-verify-38-08" name="ch44-screen-verify-38-08"></a>

![画面44-2 ローカル Machine\Registry.pol と gpresult /scope computer /r の適用 GPO 一覧](../images/captures/VERIFY-44-08.png)

**画面44-2**　ローカル Machine\Registry.pol と gpresult /scope computer /r の適用 GPO 一覧

[画面44-2](#ch44-screen-verify-38-08)では、1行目の `Get-Item` が何も出力しておらず、ローカルコンピューター側の `Machine\Registry.pol` が未作成であることが分かります。これに対応して、下段の `gpresult /scope computer /r` でも `Applied Group Policy Objects` には `Default Domain Policy` を含むドメイン GPO 3件が並び、`Local Group Policy` は `filtered out` 側に `Filtering: Not Applied (Empty)` として分類されています。

<a id="ch44-observe-local-gpo-folders" name="ch44-observe-local-gpo-folders"></a>

#### 2.3.4 ローカル GPO の保存先（GroupPolicy および GroupPolicyUsers）構成の表示

クライアント端末には、標準のローカル GPO 保存先（`C:\Windows\System32\GroupPolicy`）と、管理者・非管理者・個別ユーザー用の保存先（`C:\Windows\System32\GroupPolicyUsers`）が用意されています（一覧は[3.3節](#ch44-settings-limits)）。

```powershell
@('C:\Windows\System32\GroupPolicy','C:\Windows\System32\GroupPolicyUsers') | ForEach-Object {
    [pscustomobject]@{
        Path = $_
        Exists = (Test-Path $_)
        Items = ((Get-ChildItem $_ -Force -ErrorAction SilentlyContinue).Name -join ', ')
    }
} | Format-List
```

<a id="ch44-screen-verify-38-10" name="ch44-screen-verify-38-10"></a>

![画面44-3 C:\Windows\System32\GroupPolicy と GroupPolicyUsers の存在・内容一覧](../images/captures/VERIFY-44-10.png)

**画面44-3**　C:\Windows\System32\GroupPolicy と GroupPolicyUsers の存在・内容一覧

[画面44-3](#ch44-screen-verify-38-10)では、`GroupPolicy` 配下に `DataStore, Machine, User, gpt.ini` が存在する一方、`GroupPolicyUsers` はフォルダーだけが存在し（`Exists : True`）、`Items` は空欄になっています。MMC でユーザー別や Administrators／Non-Administrators 別のローカル GPO スナップインを構成した端末では、`GroupPolicyUsers` 配下に、[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）を名前とするサブフォルダーが作られるため、ローカル側の設定残存を疑うときは両方のフォルダーを確認します。

<a id="ch44-observe-gp-state-gpo-list" name="ch44-observe-gp-state-gpo-list"></a>

#### 2.3.5 Group Policy\State\Machine\GPO-List\0の DisplayName・Version・DSPath の表示

クライアント端末の `HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\State\Machine\GPO-List\0` には、ローカル・サイト・ドメイン・OU（LSDOU）順の先頭に当たるローカル GPO のエントリが `DSPath` 空欄で記録されます（一覧は[3.3節](#ch44-settings-limits)）。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\State\Machine\GPO-List\0' -ErrorAction SilentlyContinue |
    Select-Object DisplayName,Version,DSPath |
    Format-List
```

<a id="ch44-screen-verify-38-12" name="ch44-screen-verify-38-12"></a>

![画面44-4 クライアント端末の GPO-List\0 エントリ（DisplayName・Version・DSPath）](../images/captures/VERIFY-44-12.png)

**画面44-4**　クライアント端末の GPO-List\0 エントリ（DisplayName・Version・DSPath）

[画面44-4](#ch44-screen-verify-38-12)では、LSDOU 順の先頭に当たる `GPO-List\0` の `DisplayName` が `Local Group Policy`、`Version` が `0`、`DSPath` が空欄になっています。ローカル GPO は AD DS 上の GPC オブジェクトを持たないため `DSPath` が空欄になるのに対し、`1` 番以降のサブキーに並ぶドメイン GPO には `CN={GUID},CN=Policies,CN=System,...` の `DSPath` と処理時点の合成 `Version` が記録されます。

<a id="ch44-domain-local-gpo-38e9da6" name="ch44-domain-local-gpo-38e9da6"></a>

#### 2.3.6 ローカル編集の制約

ローカル GPO のエディターには、ドメイン GPO の機能の一部だけが表示されます。[[2]](#ch44-ref-2)[[15]](#ch44-ref-15) [画面44-7](#ch44-screen-verify-38-01)に Preferences がないのもそのためです。Software Installation と Folder Redirection のポリシーは AD DS に保存された GPO にだけ設定でき、ローカル GPO には設定できません。[[12]](#ch44-ref-12) Security Settings も、ローカル GPO とドメイン GPO で管理範囲が異なります。使える項目は対象 OS のエディターで確認します。

GPMC は各端末のローカル GPO をまとめて管理する機能を持ちません。別のコンピューターの GPO を開くプログラム インターフェイスとして、COM の `IGroupPolicyObject::OpenRemoteMachineGPO` があります。`\\ComputerName` の形で指定したコンピューターの既定の GPO（そのコンピューターのローカル GPO）を開きます。[[20]](#ch44-ref-20) ローカルの状態を収集・比較・展開する必要がある場合は、Security Compliance Toolkit（SCT）に含まれるローカル GPO 管理ツール（`LGPO.exe`）など、別のツールを使ってください。ツールを導入しても、ドメイン GPO とローカル GPO で同じ設定が競合したときの結果は、[2.3.2節](#ch44-domain-local-gpo-f450629)の処理順で決まります。[[6]](#ch44-ref-6)

さらに詳しく：[3.3 設定値・既定値・上限の一覧](#ch44-settings-limits)

実機で確かめる：[4.3 ローカル GPO の保存ファイルと適用状態を確認する](#ch44-observe-domain-local-gpo)

<a id="ch44-editor-save-flow" name="ch44-editor-save-flow"></a>

### 2.4 入力 UI から保存ファイルへ

<a id="ch44-editor-save-flow-0bea6c7" name="ch44-editor-save-flow-0bea6c7"></a>

#### 2.4.1 エディターが GPO を開く

エディターは対象 GPO の識別、接続先、権限を確認し、設定ごとの保存情報を読み込みます。管理用テンプレートでは定義ファイルを使って Registry.pol の設定を名称と入力 UI に対応付けます。対応する定義がない値は、エディターの一覧に出ません（[画面44-10b](#ch44-screen-verify-38-04-b)）。Scripts ではイベントごとの実行情報、Security Settings では対応するテンプレートや設定情報を確認します。

エディターが読むのは GPO に保存された内容だけで、対象端末の現在の値は読みません。対象端末で値を手で変えても、エディターの表示は変わりません。端末の値を調べるには Results、レジストリや機能の診断、セキュリティ解析などを使います。

<a id="ch44-editor-save-flow-50c5267" name="ch44-editor-save-flow-50c5267"></a>

#### 2.4.2 編集状態の意味

管理用テンプレートの有効・無効・未構成は、設定定義に従う3状態です。有効は機能の許可を意味するとは限りません。「機能を禁止する」ポリシーを有効にすると機能は禁止されます。無効は有効の単純な逆とは限らず、設定定義の disabledValue や要素の規則に従って別の値を保存します。

未構成はその GPO で当該設定を定義しない意味であり（[画面44-8d](#ch44-screen-verify-38-02-d)のように、未構成へ戻すと Registry.pol の項目が消えます）、先に処理される GPO の同じ設定を拒否する操作ではありません。以前の GPO 設定を未構成へ戻した際の CSE の解除処理、先に処理される GPO の設定の再適用、製品の通常設定への復帰は、保存とは別の段階で起こります。何が起こるかは拡張と機能で異なります（[2.7.3節](#ch44-edit-lifecycle-6b06954)）。Security Settings やスクリプトには3状態と異なる入力モデルもあります。

<a id="ch44-editor-save-flow-dcb7b04" name="ch44-editor-save-flow-dcb7b04"></a>

#### 2.4.3 保存する

編集拡張は固有の設定ペイロードを GPT や AD DS へ保存し、GPC/GPT の関連する世代や拡張情報を更新します。各設定画面の OK や Apply が、実際の保存の契機になります。保存後にウィンドウを閉じても、保存済みの変更は残ります。[[1]](#ch44-ref-1) 1回の保存操作でどの領域が更新されるかを[図44-3](#figure-44-gpo-editor-03)に示します。

<a id="figure-44-gpo-editor-03" name="figure-44-gpo-editor-03"></a>

![図44-3 1回の保存で更新される場所](../images/44-gpo-editor-03.png)

**図44-3**　1回の保存で更新される場所

[図44-3](#figure-44-gpo-editor-03)のとおり、エディターと編集拡張が設定を保存すると、SYSVOL 側の GPT と AD DS 側の GPC の双方が更新されます。GPT には設定の中身である `Registry.pol` と `GPT.INI` の `Version` が書き込まれ、GPC には拡張の一覧（`gPCUserExtensionNames` と `gPCMachineExtensionNames`）とバージョン番号が書き込まれて、GPC と `GPT.INI` のバージョンがそろいます。ローカル GPO には GPC がないため、同じ内容が `gpt.ini` と `Machine`・`User` のフォルダーへ保存されます。[4.4.1節](#ch44-screen-verify-38-03-a-section)の[画面44-9a](#ch44-screen-verify-38-03-a)では、1回の保存の前後で GPC と GPT の両方が更新される様子を確認します。ただし時刻の表示が一致しても、両者が不可分なトランザクションとして更新されることまでは保証されません。

編集拡張は、GPO を変更するたびに `IGPEInformation::PolicyChanged` を呼び、変更の内容をエディターへ知らせます。知らせる内容は、変更がコンピューター側かユーザー側か、追加か削除か（削除として知らせるのは、その拡張の最後の設定を消したときです）、設定を処理する拡張の GUID、呼び出した編集拡張の GUID です。[[21]](#ch44-ref-21)

GPC の拡張の一覧は、設定の追加と削除に合わせて変わります。Windows Server 2025 の DC で、どこにもリンクしていない新しい GPO に `Set-GPRegistryValue` と `Remove-GPRegistryValue` でコンピューター側の管理用テンプレートの値を足し引きすると、GPC は次のように変わります。

| 操作 | `gPCMachineExtensionNames` | `versionNumber` |
| --- | --- | --- |
| 作成した直後 | 空 | 0 |
| 値を 1つ足す | `[{35378EAC-683F-11D2-A89A-00C04FBBCFA2}{D02B1F72-3407-48AE-BA88-E8213C6761F1}]` | 1 |
| 同じキーに値をもう 1つ足す | 変わらない | 2 |
| 2つの値を取り除いた後 | 空 | 4 |

拡張の組は最初の設定で加わり、2つ目以降の設定では変わりません。2つの値を取り除くと組は空になり、`versionNumber` は 2つ上がって 4 になります。

GPC のユーザー側・コンピューター側の拡張情報は、対象 CSE にデータがあることを基盤へ知らせます。端末は、この拡張の一覧でどの CSE を呼ぶかを決め、バージョンで変更があったかを判断します（[第42章 3.2.2節](42-core-group-policy.md#ch42-gpt-versions-beb40b1)）。そのため、データファイルだけを手動コピーしても、拡張の一覧とバージョンが整合しないと、端末はその CSE を呼ばない、または変更なしと判断して、適切に再処理されない可能性があります。エディターまたは対応する管理用 API を使う理由は、GPC と GPT の両方を整合した状態で更新するためです。

実機で確かめる：[4.4.1 編集の前（上）と後（下）の GPC と GPT](#ch44-screen-verify-38-03-a-section)

<a id="ch44-editor-save-flow-47366b5" name="ch44-editor-save-flow-47366b5"></a>

#### 2.4.4 全 DC・全端末への反映

管理 DC で保存した後は、GPC は AD DS 複製、GPT は DFSR で別々に届きます（[第42章 2.7節](42-core-group-policy.md#ch42-gpo-replication)）。対象端末は適切な契機で一覧や世代を読み、必要な CSE を呼びます。これらは別々の段階であり、前の段階が成功しても次の段階の成功は保証されません。たとえば編集が成功しても、複製が未到達の DC を参照する端末には古い内容が届きます。そのため、編集成功、複製成功、端末の対象選択、CSE の成功、機能の反映を順に区別して確かめ、止まっている段階を特定します。[[3]](#ch44-ref-3)[[4]](#ch44-ref-4) 5つの段階と、それぞれの段階で処理が止まる主な原因を[図44-4](#figure-44-gpo-editor-04)に示します。

<a id="figure-44-gpo-editor-04" name="figure-44-gpo-editor-04"></a>

![図44-4 保存から機能への反映までの五段階](../images/44-gpo-editor-04.png)

**図44-4**　保存から機能への反映までの五段階

[図44-4](#figure-44-gpo-editor-04)のとおり、編集の成功から機能の反映までは5つの段階に分かれており、段階ごとに処理が止まる原因が異なります。たとえば編集自体が成功していても、端末が参照する DC に複製が届いていなければ古い内容が適用されます。端末上で古い値が見えるときは、編集・複製・選択・CSE・機能反映という順でどこに問題があるかを切り分けます。

エディターで新しい値が見えるのに端末で古い場合、GPO が未リンク、参照 DC に未複製、フィルターで除外、対象側無効、CSE 変更検出の条件、同期フォアグラウンド待ち、機能の再起動待ちなどを調べます。画面で保存に成功しても、全端末へ即時に反映されるとは限りません。

さらに詳しく：[3.1 そのほかの編集拡張](#ch44-extension-payloads)、[3.3 設定値・既定値・上限の一覧](#ch44-settings-limits)

実機で確かめる：[4.4 編集前後の GPC と GPT を確認する](#ch44-observe-editor-save-flow)、[4.7 GPO の編集が失敗した段階を確認する](#ch44-editor-diagnosis)

<a id="ch44-template-definitions" name="ch44-template-definitions"></a>

### 2.5 Administrative Templates の定義

<a id="ch44-template-definitions-1e0557b" name="ch44-template-definitions-1e0557b"></a>

#### 2.5.1 定義とペイロード

ADMX は言語中立のポリシー定義、ADML は言語別の表示文字列・説明・入力リソースを持ちます。定義は「どこへどの値を保存するか」「どの OS を対象とするか」「どんな入力 UI を出すか」を表し、管理者が画面で選択した値は編集拡張によって `Registry.pol` などに保存されます。対象端末は通常その設定ペイロードを読むため、各端末へ編集用 ADMX をコピーすることは配信の必要条件ではありません。[[5]](#ch44-ref-5)

`Registry.pol` は、`[MS-GPREG]` で定められたバイナリ形式のファイルです[[11]](#ch44-ref-11)（物理形式の詳細は[第46章 3.2節](46-administrative-templates.md#ch46-registry-pol)）。無効にしたときなど値を削除する指示も、同じファイルに特殊な値名のレコードとして書き込まれ、すべての設定を未構成に戻すと 8バイトのヘッダーだけが残ります（[画面44-8c](#ch44-screen-verify-38-02-c)・[画面44-8d](#ch44-screen-verify-38-02-d)）。

GPO に存在するレジストリ設定に対応する ADMX がない場合、エディターが分かりやすい名称や入力 UI を表示できないことがあります。そのような設定は「Extra Registry Settings」として表示され（[画面44-10d](#ch44-screen-verify-38-04-d)）、エディターでは編集できませんが、`Set-GPRegistryValue` と `Remove-GPRegistryValue` で更新・削除できます。[[14]](#ch44-ref-14) ADMX を消しても消えるのは管理画面上の表示だけであり、`Registry.pol` の値は残って CSE がそれを適用し続けます。[[5]](#ch44-ref-5)[[14]](#ch44-ref-14) そのため、定義ファイルを削除しても設定は解除されません。定義のない値がどう表示されるかは、[4.5.1節](#ch44-screen-verify-38-04-a-section)の[画面44-10a](#ch44-screen-verify-38-04-a)〜[画面44-10d](#ch44-screen-verify-38-04-d)で確認します。ADMX に定義がある値とない値とで、エディターとレポートの表示がどう異なるかを[図44-5](#figure-44-gpo-editor-05)で比較します。

<a id="figure-44-gpo-editor-05" name="figure-44-gpo-editor-05"></a>

![図44-5 定義と保存された値の対応](../images/44-gpo-editor-05.png)

**図44-5**　定義と保存された値の対応

[図44-5](#figure-44-gpo-editor-05)が示すように、`User` フォルダーの `Registry.pol` に同じように保存されている値であっても、ADMX に定義がある場合はエディターとレポートの両方に設定名と状態が表示されます。一方、ADMX に定義がない値はエディターの一覧には現れず、GPMC のレポートの「Extra Registry Settings」にだけ表示されます。どちらの値も `Registry.pol` に残って CSE が適用し続けるため、ADMX を削除して変わるのは管理画面上の表示だけです。

実機で確かめる：[4.5.1 Set-GPRegistryValue で ADMX にない値を書く](#ch44-screen-verify-38-04-a-section)、[4.5.2 ADMX 未定義のレジストリ値を Set-GPRegistryValue で登録し Remove-GPRegistryValue で削除する](#ch44-observe-gp-registry-set-remove)

<a id="ch44-template-definitions-438913f" name="ch44-template-definitions-438913f"></a>

#### 2.5.2 Central Store の選択

ドメインの Central Store は `\\<ドメイン名>\SYSVOL\<ドメイン名>\Policies\PolicyDefinitions` にあり、`.admx` ファイルをその直下へ、言語別の `.adml` ファイルを `ja-JP` や `en-US` などの言語サブフォルダー配下へ配置します。ドメイン GPO の編集ツールはこの共有定義集合を既定で参照し、Central Store が存在しない場合だけ管理端末のローカル `%SystemRoot%\PolicyDefinitions` を使います。ローカル GPO 編集とドメイン GPO 編集では参照先が異なるため、同じ管理端末で開いても、Central Store にだけ置いた定義がローカル GPO の編集画面には出ないことがあります。[[5]](#ch44-ref-5)

Central Store の中身は、管理者が置いたファイルだけです。管理者が ADMX/ADML の整合したセットを配置し、SYSVOL の複製で他 DC へ届けます。管理端末を新しい OS へ更新しても、Central Store の定義は古いまま残るので、更新するには管理者が新しいセットを置き直します。

Central Store があるとき、管理端末がローカルに持つ製品の ADMX が、中央に足りない分を自動で補うことはありません。共同編集者の間で同じ定義集合を使う利点がある反面、中央の不足・不整合は広い範囲の管理者に影響します。Central Store を使わずローカル定義でドメイン GPO を編集する例外（`EnableLocalStoreOverride`）は、[第46章 2.3.4節](46-administrative-templates.md#ch46-central-store-874956f)に示します。[[5]](#ch44-ref-5)[[14]](#ch44-ref-14)

<a id="ch44-observe-local-vs-central-admx" name="ch44-observe-local-vs-central-admx"></a>

#### 2.5.3 ローカル PolicyDefinitions と SYSVOL Central Store の ADMX 配置差の表示

ローカル GPO のエディターが参照する `C:\Windows\PolicyDefinitions` と、ドメイン GPO のエディターが参照する SYSVOL の Central Store（`PolicyDefinitions`）では、配置されている `.admx` ファイル数に差が生じることがあります（仕様の一覧は[3.3節](#ch44-settings-limits)）。

```powershell
$local = @(Get-ChildItem 'C:\Windows\PolicyDefinitions' -Filter *.admx -ErrorAction SilentlyContinue).Count
$central = @(Get-ChildItem '\\ad.example.com\SYSVOL\ad.example.com\Policies\PolicyDefinitions' -Filter *.admx -ErrorAction SilentlyContinue).Count
[pscustomobject]@{ Store='Local (Local GPO)'; Path='C:\Windows\PolicyDefinitions'; AdmxCount=$local },
[pscustomobject]@{ Store='Central Store (Domain GPO)'; Path='\\ad.example.com\SYSVOL\...\PolicyDefinitions'; AdmxCount=$central } |
    Format-Table -AutoSize
```

<a id="ch44-screen-verify-38-06" name="ch44-screen-verify-38-06"></a>

![画面44-5 ローカル PolicyDefinitions と SYSVOL Central Store の ADMX ファイル数比較](../images/captures/VERIFY-44-06.png)

**画面44-5**　ローカル PolicyDefinitions と SYSVOL Central Store の ADMX ファイル数比較

[画面44-5](#ch44-screen-verify-38-06)では、管理端末ローカルの `C:\Windows\PolicyDefinitions` が `AdmxCount : 224` であるのに対し、SYSVOL 上の Central Store は `AdmxCount : 226` になっています。同じ比較を Windows Server 2025 の DC で行うと、Central Store だけにあったのは Microsoft Edge 用の `msedge.admx` と `msedgeupdate.admx` の 2ファイルでした。この2つの ADMX ファイルは Central Store 側だけにあるため、これらが定義する項目は、ドメイン GPO の編集画面には表示されても、ローカルの `gpedit.msc` には現れません。逆に、追加製品の ADMX をローカルだけに導入して Central Store へコピーし忘れると、ドメイン GPO の編集画面ではその項目が欠落します。

Central Store の有無によって、ドメイン GPO 編集時の定義参照元がどう変わるかをまとめます。

| Central Store の状態 | ドメイン GPO エディターの参照元 | 編集画面の表示と運用への影響 |
| --- | --- | --- |
| なし（`SYSVOL\...\PolicyDefinitions` 未作成） | 編集端末のローカル `C:\Windows\PolicyDefinitions` | 管理端末ごとに OS ビルドや追加 ADMX が違うと、開く端末によって見える設定項目がばらつく |
| あり（作成済み・既定） | SYSVOL の `PolicyDefinitions` のみ（ローカルと自動合算されない） | どの管理端末から開いても同じ項目が表示される。新しい OS・製品用 ADMX は管理者が手動で追加する |
| あり＋編集端末で `EnableLocalStoreOverride=1` | 例外的に編集端末のローカル `C:\Windows\PolicyDefinitions` | 一時検証用にローカル定義を優先したいときに切り替え、検証後は値を `0` または削除して戻す |

<a id="ch44-template-definitions-6814193" name="ch44-template-definitions-6814193"></a>

#### 2.5.4 定義のバージョンと対象 OS

新しい定義の Supported on に書かれた条件は定義上の宣言であり、対象端末での実際の対応確認ではありません。Windows Server 2025 向けの機能、Windows クライアントだけの機能、製品の別のバージョン向けの機能は、設定ごとに対象を確かめます。区別しないと、対象外の端末に設定を配り、反映されないまま気づかないことになります。GPO の格納 DC が 2025 でも、全設定がクライアントで動くとは限りません。

ADMX と ADML の世代を混在させると、文字列参照の欠落や重複名前空間などのエラーになります。英語では開けるが日本語で失敗する場合、ADML の不足とバージョン一致を確認します。OS 標準定義を編集して企業独自設定を足すより、固有の名前空間とファイルでカスタム定義を管理します。

実機で確かめる：[4.5 管理用テンプレートの定義と未定義設定を確認する](#ch44-observe-template-definitions)

<a id="ch44-editor-rights" name="ch44-editor-rights"></a>

### 2.6 編集権限とセキュリティ

ドメイン GPO の編集には GPC と GPT の両方への書き込み権限が必要で、GPMC の `Delegation`（委任）タブで設定すると両方の権限がそろえられます。SYSVOL 側と AD 側の許可がずれたときの GPMC の警告と同期は、[第43章 3.1.3節](43-gpmc.md#ch43-management-paths-d969b61)に示します。[[16]](#ch44-ref-16)

リンクの管理には、GPO のリンク先である Scope of Management（SOM：サイト、ドメイン、OU）側の権限が必要です。この権限を持つ管理者は、その場所でリンクの追加、リンク順序の変更、継承のブロックができます。[[1]](#ch44-ref-1) GPMC で Edit settings を委任した者が、OU リンクも操作できるとは限りません。編集の権限とリンクの権限が別の画面に現れる実例は、[第41章](41-administrative-delegation.md#ch41-observe-gpo-delegation)の[画面41-12a](41-administrative-delegation.md#ch41-screen-verify-35-03-a)にあります。

未リンク GPO を準備する編集担当と、本番リンクを管理する展開担当を分ける設計ができます。編集権限とリンク権限の保存先や役割の違いを[図44-6](#figure-44-gpo-editor-07)に示します。

<a id="figure-44-gpo-editor-07" name="figure-44-gpo-editor-07"></a>

![図44-6 編集の権限とリンクの権限](../images/44-gpo-editor-07.png)

**図44-6**　編集の権限とリンクの権限

[図44-6](#figure-44-gpo-editor-07)のように、GPO の編集権限は GPC と GPT の両方への書き込みを必要とし、GPMC の `Delegation`（委任）タブで両側をそろえて設定します。これに対してリンク権限は SOM 側に置かれる別の権限であり、GPO の編集権限とは独立して与えられます。2つを別の担当に割り当てれば、編集担当が未リンクの GPO を準備し、展開担当が本番へのリンクを管理する分担が可能です。

GPO を編集できる者は、その GPO が適用される端末に大きな影響を与えます。GPO が DC、特権管理端末、重要サーバーへ適用される場合、編集者はその端末のセキュリティ設定や実行内容へ影響できます。GPO の編集者、GPT の書き込み者、外部スクリプトの書き込み者、Central Store の管理者を、それぞれ一覧にして把握してください。Central Store の編集は即座に端末コード実行を意味しませんが、管理者が将来保存する設定の解釈を変え得ます。

編集に使う端末を通常の業務端末と共用すると、管理者の資格情報、管理ツール、取得する定義や拡張が、業務の操作の影響を受けます。編集端末は業務端末と分けます。第三者の MMC 拡張は管理者権限のプロセスへ読み込まれる可能性があるため、配布元と署名、対応 OS を確認します。

GPO 内や SYSVOL は対象端末から読める必要があります。スクリプトや設定に秘密を埋め込むと、一般の読み取り権限を持つ対象へ露出する可能性があります。パスワード、秘密鍵、API トークンを設定ペイロードへ埋め込まず、必要なら適切な資格情報管理機構を使います。

ユーザー限定 GPO から Authenticated Users を削除するときは、MS16-072 以降のコンピューター Read 要件を確認します。編集者が GPO を開けることと、ログオン先コンピューターが取得できることは違います。[[8]](#ch44-ref-8)

さらに詳しく：[第43章 2.4 操作ごとに必要な権限](43-gpmc.md#ch43-management-rights)、[3.1.2 Scripts](#ch44-extension-payloads-8d0e6b4)

<a id="ch44-edit-lifecycle" name="ch44-edit-lifecycle"></a>

### 2.7 同時編集、バックアップ、設定の解除

<a id="ch44-edit-lifecycle-1b9d5e0" name="ch44-edit-lifecycle-1b9d5e0"></a>

#### 2.7.1 変更単位

GPO には、複数の管理者が同時に編集した内容を設定項目の単位で自動的にマージする仕組みがありません。異なる設定を変更しても Registry.pol など同じファイルが書き換わる場合があります。[画面44-12d](#ch44-screen-verify-38-05-d)の `Registry.pol` には、エディターで有効にした設定と `Set-GPRegistryValue` で書いた値の2つが入っており、2人が別々の設定を変えても、同じファイルを書き換えることになります。さらに別々の DC に接続して編集すると、GPC 属性の AD DS 複製と GPT ファイルの DFSR 競合解決（最終書き込み優先で敗者が `ConflictAndDeleted` へ退避）が独立に動くため、世代番号とファイル内容の整合まで崩れ得ます。[[2]](#ch44-ref-2)[[3]](#ch44-ref-3) 2人の管理者が同じ GPO を同時に編集したときに上書きが起きる流れを[図44-7](#figure-44-gpo-editor-08)に示します。

<a id="figure-44-gpo-editor-08" name="figure-44-gpo-editor-08"></a>

![図44-7 二人が同じ GPO を編集した場合](../images/44-gpo-editor-08.png)

**図44-7**　二人が同じ GPO を編集した場合

[図44-7](#figure-44-gpo-editor-08)から分かるとおり、管理者 A と管理者 B が同じ GPO を同時に開き、A が設定 X を変更して保存した後に、B が設定 Y を変更して保存すると競合が起きます。B は A が変更する前の内容を読み込んだ状態から保存するため、`Registry.pol` が B の内容で置き換わり、A の変更が残らないことがあります。

エディターを開いただけでは、GPO 全体が排他的にチェックアウトされるわけではありません。そのため、同じ DC に接続していても2人が同じ GPO を並行して編集すると、後から保存したほうのメモリー上の内容でファイル全体が上書きされ、先の編集が失われ得ます。複製に成功しただけでは、両編集者の意図が統合されたとは限りません。したがって、GPO 単位の責任者、変更時間帯、既定の接続先であるプライマリドメインコントローラー（PDC）エミュレーター、変更前のバックアップ、変更後レポートの差分確認をそろえます。

<a id="ch44-edit-lifecycle-3e59a21" name="ch44-edit-lifecycle-3e59a21"></a>

#### 2.7.2 バックアップの使い方

GPMC Backup は GPO に保存された設定を保護します。Restore は元ドメイン・元識別子へ戻し、Import は既存宛先の設定を置き換え、Copy は新しい未リンク GPO を作ります。Copy はコピー元と同じ状態を別の GPO として作るだけで、元の GPO が壊れたときに戻すための退避にはなりません。エディターを閉じてから Copy しても、バックアップと同じ保護にはなりません。[[9]](#ch44-ref-9)

SOM リンク、Windows Management Instrumentation（WMI）フィルター本体、Central Store、外部スクリプトや共有資産は別に保護します。エディターで保存した内容のレポートだけでは、すべての拡張の復元データを代替できません。

<a id="ch44-edit-lifecycle-6b06954" name="ch44-edit-lifecycle-6b06954"></a>

#### 2.7.3 設定を解除したときに残るもの

管理者が設定を未構成へ戻して保存すると、エディターはその GPO から該当項目の設定レコードを取り除きます（[画面44-8d](#ch44-screen-verify-38-02-d)のように、その GPO の `Registry.pol` から項目が消えます）。端末で何が残るかは、CSE と、設定を使う機能によって異なります。管理用レジストリ値が除去されて先に処理される GPO や通常の設定へ戻る場合でも、ファイルアクセス制御リスト（ACL）、サービス設定、スクリプトが行った変更などは残ることがあります。[[7]](#ch44-ref-7) Preferences の値も、既定では GPO が適用されなくなっても残ります。[[13]](#ch44-ref-13)

解除の検証には範囲外になる GPO の情報、CSE の履歴、先に処理される GPO、ローカル GPO、別のモバイルデバイス管理（MDM）・OSConfig・スクリプトなど、グループポリシー以外の管理手段を含めます。元の値を知らず「GPO を切れば戻る」とする設計は、運用上の回復策になりません。

さらに詳しく：[3.1.4 Preferences](#ch44-extension-payloads-66962f7)、[3.3 設定値・既定値・上限の一覧](#ch44-settings-limits)

<a id="ch44-observations" name="ch44-observations"></a>

### 2.8 状態の確認に使う値とコマンド

編集した GPO が正しく保存され、対象端末へ届いているかを確かめる際は、編集対象の特定、表示定義の有無、保存内容、端末での適用一覧の 4つを分けて確認します。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| 編集対象と接続先 DC | ローカルのエディターとドメイン GPO のエディターを区別し、ドメイン側で編集している対象を特定できます。| エディターのルート（[画面44-7](#ch44-screen-verify-38-01)）、`Get-GPO` | [4.2.1節](#ch44-screen-verify-38-01-section)、[4.7.1節](#ch44-editor-diagnosis-dff245d) |
| Extra Registry Settings | 現在読み込まれている ADMX／ADML 定義に対応付けられない値が `Registry.pol` に保存されていることを示します。| GPMC の `Settings` レポート（[画面44-10d](#ch44-screen-verify-38-04-d)）、`Get-GPRegistryValue` | [2.5.1節](#ch44-template-definitions-1e0557b)、[4.7.2節](#ch44-editor-diagnosis-9d09b15) |
| GPO に保存された設定 | 端末での適用結果ではなく、GPO 自体に保存されている内容です。| `Get-GPOReport` | [2.4.3節](#ch44-editor-save-flow-dcb7b04)、[4.7.4節](#ch44-editor-diagnosis-ac8b9da) |
| コンピューター側で選ばれた GPO | 対象端末でどの GPO がコンピューター側の処理に使われたかを確認できます。| `gpresult /scope computer /r` | [2.3.3節](#ch44-observe-local-vs-domain-gpo)、[4.7.4節](#ch44-editor-diagnosis-ac8b9da) |

実機で確かめる：[4.7 GPO の編集が失敗した段階を確認する](#ch44-editor-diagnosis)

<a id="ch44-details" name="ch44-details"></a>

## 3. 詳細：編集拡張の保存仕様とパラメータ

<a id="ch44-extension-payloads" name="ch44-extension-payloads"></a>

### 3.1 そのほかの編集拡張

前提：[2.2 編集側と適用側の拡張](#ch44-editor-client-extensions)、[2.4 入力 UI から保存ファイルへ](#ch44-editor-save-flow)、[2.7 同時編集、バックアップ、設定の解除](#ch44-edit-lifecycle)

編集拡張によって設定の保存先が違い、設定を解除したあとに端末へ残るものも違います。管理用テンプレート（[2.5節](#ch44-template-definitions)）と、この節で扱う Preferences、Security Settings、Scripts の違いを[図44-8](#figure-44-gpo-editor-06)に示します。

<a id="figure-44-gpo-editor-06" name="figure-44-gpo-editor-06"></a>

![図44-8 編集拡張ごとの保存と解除](../images/44-gpo-editor-06.png)

**図44-8**　編集拡張ごとの保存と解除

[図44-8](#figure-44-gpo-editor-06)のとおり、編集拡張ごとに設定の保存先と解除後の挙動が異なります。管理用テンプレートは未構成に戻すとその GPO の `Registry.pol` から項目が消えますが、Preferences は既定では GPO が適用されなくなっても端末の値が残り、「Remove this item when it is no longer applied」を選んだときだけ削除されます。Security Settings のファイル ACL も元に戻るとは限らず、Scripts が行った変更もそのまま残る場合があります。また、Software Installation や Folder Redirection では、インストール元や移行先の共有といった外部依存も別途検証します。

<a id="ch44-extension-payloads-170ded2" name="ch44-extension-payloads-170ded2"></a>

#### 3.1.1 Security Settings

Security Settings にはアカウントポリシー、ユーザー権利、Security Options、Restricted Groups、サービス、ファイル・レジストリのセキュリティなどがあります。さらに[高度な監査](../GLOSSARY.md#term-advanced-audit-policy)と公開鍵ポリシーは、固有の編集拡張と CSE を持ちます。ファイアウォールは編集拡張が別ですが、設定はレジストリに保存されます。反映は、管理用テンプレートの CSE（`{35378EAC-683F-11D2-A89A-00C04FBBCFA2}`）が行うレジストリポリシーの処理に従い、その挙動は `Configure registry policy processing` の設定で変わります。[[22]](#ch44-ref-22) ツリーのノードが共通でも、処理する CSE は機能ごとに違い、すべてをセキュリティ設定の CSE（Scecli）が1つの INF から処理するのではありません。[[7]](#ch44-ref-7)

ユーザー権利の一覧は、その設定項目全体のメンバーを定義する場合があります。先に処理される GPO の一覧へ自動的に追加されると期待すると、サービスのログオン権利などを失わせる可能性があります。ファイル ACL を設定すると、GPO を解除しただけでは元の ACL へ戻らないため、適用前の ACL の控えや元の状態へ戻すためのテンプレートを編集時にあわせて用意しておく必要があります。

<a id="ch44-extension-payloads-8d0e6b4" name="ch44-extension-payloads-8d0e6b4"></a>

#### 3.1.2 Scripts

スクリプトノードは、起動・シャットダウン・ログオン・ログオフ時の実行情報を記録します。設定時は、実行契機と実行コンテキスト、スクリプトのパスと引数、実行順序、同期・待機の設定に加えて、対象端末に必要なランタイム（PowerShell など）が導入されているかを確かめてください。ログオンスクリプトはユーザーの権限で実行されますが、そのスクリプトを含むユーザーの GPO を取得するのはコンピューターの資格情報です。MS16-072 以降、ユーザーの GPO の取得にはコンピューターの Read 権限が必要です（[2.6節](#ch44-editor-rights)の最後の段落、[[8]](#ch44-ref-8)）。この2つは別の条件です。

スクリプト本体は、Show Files の領域に置く方式と、外部の Universal Naming Convention（UNC）パスを参照する方式があります。外部パスを登録しても GPO バックアップが本体を保護するとは限りません。編集者以外に外部共有の書き込み権限がある場合、その者が実行内容を変更できます。

<a id="ch44-extension-payloads-75f0b13" name="ch44-extension-payloads-75f0b13"></a>

#### 3.1.3 ソフトウェアとフォルダーを配布する拡張

Software Installation や Folder Redirection では、対象 OS の対応だけでなく、インストール元や移行先共有、アクセス権、起動・ログオン時処理、既存データと解除時の動作を検証します。これらは端末が実際に処理を始めたときに初めて働く条件であり、編集画面の保存では確かめられません。保存時に UNC が受理されたことは対象端末から読める証拠ではありません。

Internet Explorer Maintenance（IEM）の設定は IE10 以降では機能せず、現行のブラウザー管理は Edge 用の ADMX を使います（[第54章 2.1節](54-browser-policy.md#ch54-browser-management)）。Remote Installation Services は以前の展開機能であり、現行のネットワーク展開は [Windows Deployment Services](../GLOSSARY.md#term-wds) などの役割で行います（[第55章 2.1節](55-network-deployment.md#ch55-deployment-roles)）。

<a id="ch44-extension-payloads-66962f7" name="ch44-extension-payloads-66962f7"></a>

#### 3.1.4 Preferences

Preferences は Policies とは別の設定モデルであり、項目ごとの Create／Update／Replace／Delete、Item-level targeting、Apply once、範囲外の除去などの動作を持ちます。Administrative Templates の有効・無効・未構成とは解除モデルも異なります。[[13]](#ch44-ref-13)

Preferences は利用者の変更を禁止せず、グループポリシーの更新のたびに再適用されるので、利用者が変えた値は次の更新で管理者の値に戻ります（Apply once を選べば 1回だけ適用されます）。

既定では、GPO が適用されなくなっても設定は消えず、「Remove this item when it is no longer applied」を選んだときだけ消えます（このとき Action は Replace になります）。[[13]](#ch44-ref-13)

項目は上から順に処理されます。「Stop processing items in this extension if an error occurs」を選んだ項目が失敗すると、同じ GPO・同じ拡張の後続の項目が処理されなくなるため、項目順とエラー時の中止条件は編集時に記録します。[[4]](#ch44-ref-4)[[13]](#ch44-ref-13)

利用者が設定値を書き換えられるかどうかは対象のレジストリキーやファイルの ACL で決まり、GPO 解除後に値が残るかどうかも項目のオプションで変わります。「Policies 配下だから利用者は絶対に変更できない」「Preferences だから必ず変更が残る」とは限らないため、項目の Common オプション、対象リソースの ACL、再適用周期、機能が値を読むタイミングをあわせて確認してください。[[13]](#ch44-ref-13)

実機で確かめる：[4.6.1 Preferences の Registry 項目を確認する](#ch44-screen-verify-38-05-a-section)

<a id="ch44-observe-gpp-registry-cse" name="ch44-observe-gpp-registry-cse"></a>

#### 3.1.5 Group Policy Preferences（GPP）レジストリ CSE（{B087BE9D-...}）の登録の表示

基本設定（Preferences）のレジストリ項目を処理する CSE（`{B087BE9D-ED37-454f-AF9C-04291E351182}`）は、管理用テンプレートの CSE とは別の GUID と実装 DLL（`gpprefcl.dll`）で端末に登録されています（CSE の呼び出しは[2.2.2節](#ch44-editor-client-extensions-dda4b4b)）。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{B087BE9D-ED37-454f-AF9C-04291E351182}' -ErrorAction SilentlyContinue |
    Select-Object '(default)',DllName |
    Format-List
```

<a id="ch44-screen-verify-38-13" name="ch44-screen-verify-38-13"></a>

![画面44-6 Winlogon\GPExtensions 配下の GPP Registry CSE 登録情報](../images/captures/VERIFY-44-13.png)

**画面44-6**　Winlogon\GPExtensions 配下の GPP Registry CSE 登録情報

[画面44-6](#ch44-screen-verify-38-13)では、この GUID が表示名 `Group Policy Registry`、実装 DLL `C:\Windows\System32\gpprefcl.dll` として登録されています。管理用テンプレート（`Registry.pol`）を処理する `{35378EAC-…}` とは GUID も DLL も保存ファイル（`Registry.xml`）も別であり、Policies と Preferences では処理する CSE が別です。同じレジストリ値に対する設定であっても、競合解決・再適用・範囲外解除の挙動は別々です。[[13]](#ch44-ref-13)

<a id="ch44-version-history" name="ch44-version-history"></a>

### 3.2 Windows Server 2025 での状態と歴史的背景

前提：[2.3 ドメイン GPO とローカル GPO](#ch44-domain-local-gpo)、[2.5 Administrative Templates の定義](#ch44-template-definitions)

現行のエディターは ADMX/ADML を使い、管理者が Central Store を明示的に管理します。ADM の自動コピーは旧エディターの動作で、現行のエディターでは行われません。現行の拡張は、拡張ごとに別の形式で保存します（[2.4節](#ch44-editor-save-flow)）。ドメイン GPO は GPMC の Edit から編集を始め、ローカル編集は gpedit または MMC で適切なローカル対象を選ぶことを基本とします。[[1]](#ch44-ref-1)[[5]](#ch44-ref-5)

旧 ADM は言語依存のテキスト定義であり、GPO ごとの Adm フォルダーへ保存する方式がありました。旧エディターは、管理端末の ADM と SYSVOL 側の ADM のタイムスタンプを比べ、新しい定義をコピーすることがありました。[[2]](#ch44-ref-2)

この自動コピーは ADM の仕組みであり、現行の ADMX/ADML の定義の保存先（[2.5.2節](#ch44-template-definitions-438913f)の Central Store か、ローカルの PolicyDefinitions）とは別の話です。既存のカスタム ADM が残る場合は、旧定義で作られた Registry.pol 設定と現行製品の対応を確認し、必要に応じて ADMX へ移します。定義を移行しても、設定の意味や解除規則が一致するかは別途検証します。

Windows Server 2016/2019/2022/2025 と Windows クライアントの混在では、管理端末の定義、対象 OS、アプリケーションのバージョン、CSE のバージョンを記録します。新しい定義を見せることと対象機能の導入・更新は別工程です。管理端末で新しい項目が表示されても、対象端末にその機能がなければ設定は適用されません。Windows Server 2025 のセキュリティベースラインも、DC 用とメンバー用、SCT の GPO 版と OSConfig 版で対象が異なります。

さらに詳しく：[第46章 2.1 設定の定義としての管理用テンプレート](46-administrative-templates.md#ch46-template-purpose)

<a id="ch44-settings-limits" name="ch44-settings-limits"></a>

### 3.3 設定値・既定値・上限の一覧

前提：[2.3 ドメイン GPO とローカル GPO](#ch44-domain-local-gpo)、[2.4 入力 UI から保存ファイルへ](#ch44-editor-save-flow)、[2.5 Administrative Templates の定義](#ch44-template-definitions)、[2.7 同時編集、バックアップ、設定の解除](#ch44-edit-lifecycle)、[3.1 そのほかの編集拡張](#ch44-extension-payloads)

本章で扱う GPO エディターの保存パス、ファイル形式、拡張 GUID、競合・解除の仕様を次の表にまとめます。[[2]](#ch44-ref-2)[[5]](#ch44-ref-5)[[11]](#ch44-ref-11)[[12]](#ch44-ref-12)[[13]](#ch44-ref-13)[[14]](#ch44-ref-14)[[17]](#ch44-ref-17)[[18]](#ch44-ref-18)[[19]](#ch44-ref-19)

| 項目・設定 | 保存先・識別子・構文 | 既定値・仕様・制約 | 詳しい節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| ドメイン GPO の保存先 | GPC：`CN={GPO ID},CN=Policies,CN=System,<ドメインDN>`、GPT：`\\<ドメイン名>\SYSVOL\<ドメイン名>\Policies\{GPO ID}` | 各設定ダイアログの `OK`／`Apply` 時点で対応ファイルと GPC/GPT の世代・拡張一覧を更新（排他チェックアウトロックなし）[[1]](#ch44-ref-1)[[2]](#ch44-ref-2) | [2.3.1 ドメイン GPO](#ch44-domain-local-gpo-bdde382)、[2.4.3 保存する](#ch44-editor-save-flow-dcb7b04)、[2.7.1 変更単位](#ch44-edit-lifecycle-1b9d5e0) | [4.4節](#ch44-observe-editor-save-flow) |
| ローカル GPO の保存先 | 標準：`%SystemRoot%\System32\GroupPolicy`（`gpt.ini`・`Machine\`・`User\`）、複数ローカル GPO：`%SystemRoot%\System32\GroupPolicyUsers` | GPC を持たず `gpt.ini` に `Version` と `gPCMachineExtensionNames` / `gPCUserExtensionNames` を記録。ドメイン GPO より先に評価され競合時はドメイン側が優先[[2]](#ch44-ref-2)[[4]](#ch44-ref-4) | [2.3.2 ローカル GPO](#ch44-domain-local-gpo-f450629) | [4.3節](#ch44-observe-domain-local-gpo)、[2.3.3節](#ch44-observe-local-vs-domain-gpo)、[2.3.4節](#ch44-observe-local-gpo-folders) |
| ADMX Central Store とローカル定義 | Central Store：`\\<ドメイン名>\SYSVOL\<ドメイン名>\Policies\PolicyDefinitions`（直下に `.admx`、`ja-JP` / `en-US` などに `.adml`）、ローカル：`%SystemRoot%\PolicyDefinitions` | Central Store 存在時はドメイン GPO 編集で Central Store のみを参照（ローカルとの自動補完なし）。手動更新が必要[[5]](#ch44-ref-5) | [2.5.2 Central Store の選択](#ch44-template-definitions-438913f) | [2.5.3節](#ch44-observe-local-vs-central-admx) |
| ローカル定義の強制優先設定 | `HKLM\SOFTWARE\Policies\Microsoft\Windows\Group Policy` の `EnableLocalStoreOverride`（`REG_DWORD`） | 既定（未設定または `0`）：Central Store を優先。`1`：Central Store が存在しても編集端末ローカルの `PolicyDefinitions` を参照[[5]](#ch44-ref-5)[[14]](#ch44-ref-14) | [2.5.2 Central Store の選択](#ch44-template-definitions-438913f) | [2.5.3節](#ch44-observe-local-vs-central-admx) |
| `Registry.pol` バイナリ構造（`[MS-GPREG]`） | `Machine\Registry.pol` / `User\Registry.pol` | 先頭 8バイト：署名 `PReg`（`0x67655250`）＋バージョン `1`（`0x00000001`）。本体は UTF-16LE 区切りの `[key\0;value\0;type;size;data]`。値削除指示は `**Del.<値名>` / `**DelVals.`（大文字小文字は区別しません）[[23]](#ch44-ref-23)。全項目未構成時は 8バイトのヘッダーのみ残存[[11]](#ch44-ref-11) | [2.5.1 定義とペイロード](#ch44-template-definitions-1e0557b) | [4.3.1節](#ch44-screen-verify-38-02-a-section) |
| ポリシー専用のレジストリ領域 | `Software\Policies` および `Software\Microsoft\Windows\CurrentVersion\Policies`（`HKLM` / `HKCU`） | 一般利用者による書き換えが ACL で抑止され、GPO が適用範囲外になると原則除去される管理領域（この外に書く設定は、GPO の適用が外れても値が残る「タトゥーイング」を起こし得る）[[12]](#ch44-ref-12) | [2.7.3 設定を解除したときに残るもの](#ch44-edit-lifecycle-6b06954) | [4.3.1節](#ch44-screen-verify-38-02-a-section) |
| Extra Registry Settings の操作 | `Set-GPRegistryValue` / `Remove-GPRegistryValue` / `Get-GPRegistryValue` | 対応 ADMX が欠落した `Registry.pol` エントリはエディター一覧に出ずレポートの `Extra Registry Settings` に表示される（適用は継続。ファイル丸ごと削除は厳禁）[[5]](#ch44-ref-5)[[14]](#ch44-ref-14) | [2.5.1 定義とペイロード](#ch44-template-definitions-1e0557b) | [4.5節](#ch44-observe-template-definitions)、[4.5.2節](#ch44-observe-gp-registry-set-remove) |
| 管理用テンプレートと [GPP](../GLOSSARY.md#term-gpp) レジストリの拡張 GUID | 管理用テンプレート CSE：`{35378EAC-683F-11D2-A89A-00C04FBBCFA2}`（編集側 Machine `{D02B1F72-...}` / User `{D02B1F73-...}`）、GPP Registry CSE：`{B087BE9D-ED37-454f-AF9C-04291E351182}`（`gpprefcl.dll`） | 管理用テンプレートは `Registry.pol`、GPP Registry は `Preferences\Registry\Registry.xml`（`changed` 属性は UTC）へ別保存[[12]](#ch44-ref-12)[[13]](#ch44-ref-13)[[17]](#ch44-ref-17)[[18]](#ch44-ref-18)[[19]](#ch44-ref-19) | [2.2節](#ch44-editor-client-extensions) | [4.4節](#ch44-observe-editor-save-flow)、[4.6節](#ch44-observe-extension-payloads)、[3.1.5節](#ch44-observe-gpp-registry-cse) |
| Group Policy Preferences の動作と解除既定 | `Action`（`Create` / `Update` / `Replace` / `Delete`）と `Common` タブの 5オプション | 既定は範囲外になっても値が端末に残存（「Remove this item when it is no longer applied」選択時のみ範囲外で削除され `Action` が `Replace` に設定）[[13]](#ch44-ref-13) | [3.1.4 Preferences](#ch44-extension-payloads-66962f7) | [4.6.1節](#ch44-screen-verify-38-05-a-section) |
| 端末側の適用履歴・GPO 一覧キー | `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\History\<CSE GUID>` および `Group Policy\State\Machine\GPO-List\<N>` | `GPO-List\0` はローカル GPO（`DSPath` 空欄）、`1` 以降にドメイン GPO の `DisplayName`・`Version`・`DSPath` を記録 | [2.3節](#ch44-domain-local-gpo) | [2.2.3節](#ch44-observe-gp-history-cse-keys)、[2.3.5節](#ch44-observe-gp-state-gpo-list) |

<a id="ch44-hands-on" name="ch44-hands-on"></a>

## 4. 実機で確かめる：GPO の編集と保存先の動作

<a id="ch44-ho-tools" name="ch44-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、GPMC（`gpmc.msc`）、Group Policy Management Editor、ローカルグループポリシーエディター（`gpedit.msc`）、`gpresult`、PowerShell の GroupPolicy モジュールです。ドメイン GPO の作成・編集には Domain Admins 相当の権限、ローカル GPO の編集には対象端末のローカル Administrators 権限が必要です。複数の機能にまたがる症状は、グループポリシーの切り分けの順序（[第70章 3.7節](70-troubleshooting-diagnostics.md#ch70-group-policy-triage)）で、処理の段階ごとに調べます。

試験用オブジェクトと、状態を変える操作の影響・戻し方を次の表にまとめます。

| 試験用オブジェクト | 種類 | 作成・使用する節 | 片付ける節 |
|---|---|---|---|
| `TestGpo-ExtraReg` | 未リンクの試験用 GPO | [4.5.2節](#ch44-observe-gp-registry-set-remove)（`New-GPO` で作成、`Set-GPRegistryValue` で書き込み） | 4.5.2節（`finally` ブロックの `Remove-GPO` で削除） |
| 空の例示 GPO | 未リンクの試験用 GPO | [4.4節](#ch44-observe-editor-save-flow)〜[4.6節](#ch44-observe-extension-payloads)（GPMC で作成し、設定を保存） | 4.6節の後に GPMC で GPO を削除 |
| ローカル GPO の「Remove Recycle Bin icon from desktop」 | ローカル管理用テンプレート設定 | [4.3.1節](#ch44-screen-verify-38-02-a-section)（Enabled へ設定） | 4.3.1節（Not Configured へ戻す） |

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| ローカル GPO の管理用テンプレート変更（4.3.1節） | クライアント端末の `C:\Windows\System32\GroupPolicy\User\Registry.pol` と `gpt.ini` が更新されます。| 同じ項目を「未構成（Not Configured）」に戻して保存し、`Registry.pol` が 8バイトのヘッダーのみになったことを確認してください。|
| ドメイン GPO のレジストリ設定の追加・削除（[4.4節](#ch44-observe-editor-save-flow)〜[4.6節](#ch44-observe-extension-payloads)） | AD の GPC と SYSVOL の GPT が更新されます。リンク済みの GPO を変えると、クライアントが取り込むまで設定が端末によって異なります。| 未リンクの試験用 GPO を対象にし、試験後に追加した値（`Remove-GPRegistryValue`）または試験用 GPO 自体（`Remove-GPO`）を削除してください。リンク済み GPO を触った場合は変更前の値と設定元を控え、GPC と GPT の版および対象端末の値を確認してください。|

<a id="ch44-observe-editor-purpose" name="ch44-observe-editor-purpose"></a>

### 4.2 ドメイン GPO とローカル GPO のエディターの違いを確認する

2つのエディター（[2.1節](#ch44-editor-purpose)）を開くと、ルートに表示される名前とノードの構成が異なります。GPO の名前と接続先の DC が表示されているかで、ドメイン側とローカル側を見分けます。

<a id="ch44-screen-verify-38-01-section" name="ch44-screen-verify-38-01-section"></a>

#### 4.2.1 ドメイン GPO とローカル GPO のエディター比較

<a id="ch44-screen-verify-38-01" name="ch44-screen-verify-38-01"></a>

![画面44-7 ドメイン GPO とローカル GPO のエディター比較](../images/captures/VERIFY-44-01.png)

**画面44-7**　ドメイン GPO とローカル GPO のエディター比較

GPMC で GPO を右クリックして `Edit`（編集）を選ぶとグループポリシー管理エディターが、クライアントで `gpedit.msc` を実行するとローカルグループポリシーエディターが開きます。[画面44-7](#ch44-screen-verify-38-01)は、左に未リンクの空の例示 GPO を開いたグループポリシー管理エディター、右に Windows 11 のクライアントで開いたローカルグループポリシーエディターを比較した画面です。

- 左（ドメイン GPO）：ルートは接続先 DC の完全修飾ドメイン名（FQDN）を含む `<GPO名> [<接続先DCのFQDN>] Policy`（たとえば `TestGpo [DC01.AD.EXAMPLE.COM] Policy`）の形式で、編集対象の GPO 名と接続している DC が表示されます（どの DC に保存するかは[第43章 2.3節](43-gpmc.md#ch43-dc-selection)）。［Computer Configuration］と［User Configuration］の直下は `Policies` と `Preferences` に分かれます。
- 右（ローカル GPO）：ルートは `Local Computer Policy` のみが表示され、GPO 名や DC 名は付きません。［Computer Configuration］と［User Configuration］の直下には `Software Settings`、`Windows Settings`、`Administrative Templates` が並び、`Preferences` のノードはありません。

ローカル GPO は AD の GPO の機能の一部だけを扱うため、ノードの構成も異なります。[[15]](#ch44-ref-15) ルートの表記を見れば、いま開いているのがドメイン GPO かローカル GPO かを見分けられます。なお、この例示 GPO は未リンクのため、編集しても端末には適用されません。

<a id="ch44-observe-domain-local-gpo" name="ch44-observe-domain-local-gpo"></a>

### 4.3 ローカル GPO の保存ファイルと適用状態を確認する

ローカル GPO（[2.3節](#ch44-domain-local-gpo)）のフォルダーを、設定の保存前後で比べます。フォルダーの有無だけでは、管理用テンプレートの設定があるかは分かりません。

<a id="ch44-screen-verify-38-02-a-section" name="ch44-screen-verify-38-02-a-section"></a>

#### 4.3.1 設定前のローカル GPO のフォルダー

クライアント端末でローカル GPO の保存先（[2.3.2節](#ch44-domain-local-gpo-f450629)）を調べます。[画面44-8a](#ch44-screen-verify-38-02-a)と[画面44-8b](#ch44-screen-verify-38-02-b)では、設定の保存前後でファイルを比べています。

確認するコマンドの例：

```powershell
Test-Path 'C:\Windows\System32\GroupPolicy'
Get-ChildItem -LiteralPath 'C:\Windows\System32\GroupPolicy' -Recurse -Force
```

<a id="ch44-screen-verify-38-02-a" name="ch44-screen-verify-38-02-a"></a>

![画面44-8a 設定前のローカル GPO のフォルダー](../images/captures/VERIFY-44-02-a.png)

**画面44-8a**　設定前のローカル GPO のフォルダー

<a id="ch44-screen-verify-38-02-b" name="ch44-screen-verify-38-02-b"></a>

![画面44-8b 設定を保存した後のファイルと gpt.ini](../images/captures/VERIFY-44-02-b.png)

**画面44-8b**　設定を保存した後のファイルと gpt.ini

ユーザー側に保存された `Registry.pol` を文字列表示とバイト列で表示します。

確認するコマンドの例：

```powershell
(Get-Content -LiteralPath 'C:\Windows\System32\GroupPolicy\User\Registry.pol' -Raw) -replace "`0", ''
Format-Hex -Path 'C:\Windows\System32\GroupPolicy\User\Registry.pol'
```

<a id="ch44-screen-verify-38-02-c" name="ch44-screen-verify-38-02-c"></a>

![画面44-8c User\Registry.pol の中身（文字列表示とバイト列）](../images/captures/VERIFY-44-02-c.png)

**画面44-8c**　User\Registry.pol の中身（文字列表示とバイト列）

設定を「未構成」に戻した後、クライアントでローカル GPO のファイル、`Registry.pol`、拡張一覧とバージョンを確認します。

```powershell
Get-ChildItem -LiteralPath 'C:\Windows\System32\GroupPolicy' -Recurse -Force
Format-Hex -Path 'C:\Windows\System32\GroupPolicy\User\Registry.pol'
Get-Content -LiteralPath 'C:\Windows\System32\GroupPolicy\gpt.ini'
```

<a id="ch44-screen-verify-38-02-d" name="ch44-screen-verify-38-02-d"></a>

![画面44-8d 未構成に戻した後のファイルと gpt.ini](../images/captures/VERIFY-44-02-d.png)

**画面44-8d**　未構成に戻した後のファイルと gpt.ini

クライアントの管理者の PowerShell で、ローカル GPO の保存先 `C:\WINDOWS\System32\GroupPolicy` の下を `Get-ChildItem -Recurse -Force` で一覧し、`gpedit.msc` で設定を1つ保存する前後を比べると、[画面44-8a](#ch44-screen-verify-38-02-a)から[画面44-8d](#ch44-screen-verify-38-02-d)のようになります。

- [画面44-8a](#ch44-screen-verify-38-02-a)（設定前）：`Test-Path` が `True` を返し、`Machine` と `User` のフォルダーと 11バイトの `gpt.ini` がありますが、`Registry.pol` はありません。管理用テンプレートの設定の有無は、`Registry.pol` の有無で判断します。設定前の状態でもフォルダーと `gpt.ini` はあるので、フォルダーの存在だけでは設定がある根拠になりません。
- [画面44-8b](#ch44-screen-verify-38-02-b)（設定保存後）：［User Configuration］>［Administrative Templates］>［Desktop］の「Remove Recycle Bin icon from desktop」を Enabled にして OK を押した後です。`gpt.ini` が 128バイト、`User\comment.cmtx` が 553バイト、`User\Registry.pol` が 228バイトになり、更新日時が保存時刻に変わっています（`comment.cmtx` はコメント未入力でも作成されます。[画面44-10b](#ch44-screen-verify-38-04-b)の Comment 列は `No`）。

ローカル GPO には GPC がないため、ドメイン GPO なら GPC の属性に入る拡張の一覧（[画面44-9a](#ch44-screen-verify-38-03-a)）とバージョンが `gpt.ini` に書かれます。`gpt.ini` は `[General]` の下に `gPCUserExtensionNames=[{35378EAC-683F-11D2-A89A-00C04FBBCFA2}{D02B1F73-3407-48AE-BA88-E8213C6761F1}]` と `Version=65536` を持ちます。コンピューター側の管理用テンプレートを保存した Windows 11（ビルド 26300）のローカル GPO でも、`gpt.ini` の `[General]` の下は `gPCMachineExtensionNames` と `Version` の 2行だけで、`Options` の行はありませんでした。拡張の一覧は、括弧の最初が CSE の GUID、続くのがデータを保存した管理側の拡張の GUID です。[[17]](#ch44-ref-17) `{35378EAC-…}` はレジストリのポリシーを処理する CSE で、管理用テンプレートの設定を端末で処理します。[[12]](#ch44-ref-12) `Version` は上位 16ビットがユーザー側、下位 16ビットがコンピューター側のバージョンで（[第42章 3.2.2節](42-core-group-policy.md#ch42-gpt-versions-beb40b1)）、`65536` はユーザー側 1、コンピューター側 0 を表します。

[画面44-8c](#ch44-screen-verify-38-02-c)は `User\Registry.pol` を読んだ画面です。`Get-Content -Raw` の出力からヌル文字を除いて表示すると、`PReg[Software\Microsoft\Windows\CurrentVersion\Policies\NonEnum;{645FF040-5081-101B-9F08-00AA002F954E};;;]` と確認できます。続けて `Format-Hex` でバイト列を表示すると、先頭の 8バイトが `50 52 65 67`（`PReg`）と `01 00 00 00`（バージョン 1）で、その後ろが `5B 00`（`[`）から始まる項目です。

`Registry.pol` は、署名 `PReg` とバージョン（どちらも 32ビット）のヘッダーに、`[キー;値の名前;型;サイズ;データ]` の項目が続く形式です。[[11]](#ch44-ref-11) キーと値の名前は UTF-16LE の文字列（1文字が `xx 00` の 2バイト）なので文字として読み取れますが、型・サイズ・データは数値なので、文字列表示では `;;;` の間が空に見えます。

バイト列では、値の名前の末尾の `7D 00 00 00`（`}` とヌル文字）の後に、`3B 00`（`;`）、型の `04 00 00 00`（REG_DWORD）、`3B 00`、サイズの `04 00 00 00`（4バイト）、`3B 00`、データの `01 00 00 00`（値 1）が並び、最後が `5D 00`（`]`）です。この例では項目が1つで、全体は 228バイトになります。

キーに HKCU は含まれませんが、User フォルダーのファイルなので、HKCU の下として扱われます。[[11]](#ch44-ref-11) 「Remove Recycle Bin icon from desktop」の設定は、`Software\Microsoft\Windows\CurrentVersion\Policies\NonEnum` キーの下に、GUID を名前とする値として保存されます。このキーは、ポリシー専用の領域である2つの場所の1つにあります[[12]](#ch44-ref-12)。Preferences の値は、この領域の外に書かれます（[3.1.4節](#ch44-extension-payloads-66962f7)）。

[画面44-8d](#ch44-screen-verify-38-02-d)は、設定を Not Configured に戻して保存した後です。`Registry.pol` は 8バイト（`Format-Hex` の出力が `50 52 65 67 01 00 00 00` の 1行だけでヘッダーのみ）になり、`gpt.ini` の `gPCUserExtensionNames=` は空になっています。ファイルは消えず、項目だけが消えます。Not Configured は「その GPO でその設定を定義しない」ことだからです（[2.4.2節](#ch44-editor-save-flow-50c5267)）。戻す操作も 1回の変更なので、`Version` は 0 に戻らず進み（[画面44-8d](#ch44-screen-verify-38-02-d)では `262144` でユーザー側は 4）、端末はバージョン変化から変更を検出して処理し直せます（第42章 3.2.2節）。

管理用テンプレートの設定状態を「有効」「無効」「未構成」で切り替えたときの `Registry.pol` と端末動作の違いは次のとおりです。

| エディターの設定状態 | `Registry.pol` に書かれる内容 | 端末での適用結果 |
| --- | --- | --- |
| 有効（Enabled） | `[キー;値名;型;サイズ;有効時の値]` のレコードを追加 | 端末のポリシーレジストリへ指定値が書き込まれる |
| 無効（Disabled） | 値削除指示（`**Del.<値名>`[[23]](#ch44-ref-23)）または無効時の値レコードを書き込む | 先に処理される GPO の有効設定を打ち消し、端末側の値を削除・無効化する |
| 未構成（Not Configured） | その項目のレコードを取り除く（全項目未構成なら 8バイトの `PReg` ヘッダーのみ残る） | 先に処理される GPO の定義をそのまま残す。以前この GPO で書いていたポリシー専用キーの値は除去される |

<a id="ch44-observe-editor-save-flow" name="ch44-observe-editor-save-flow"></a>

### 4.4 編集前後の GPC と GPT を確認する

編集した値の保存先（[2.4節](#ch44-editor-save-flow)）は設定の種類で決まります。GPC と GPT の世代とファイルを、エディターの表示と照合します。

<a id="ch44-screen-verify-38-03-a-section" name="ch44-screen-verify-38-03-a-section"></a>

#### 4.4.1 編集の前（上）と後（下）の GPC と GPT

<a id="ch44-screen-verify-38-03-a" name="ch44-screen-verify-38-03-a"></a>

![画面44-9a 編集の前（上）と後（下）の GPC と GPT](../images/captures/VERIFY-44-03-a.png)

**画面44-9a**　編集の前（上）と後（下）の GPC と GPT

ドメイン GPO の GPC を `Get-ADObject` で、GPT を `Get-ChildItem` で読み、GPMC の `Edit`（編集）で設定を1つ保存する前と後（[2.4.3節](#ch44-editor-save-flow-dcb7b04)）を比べると、[画面44-9a](#ch44-screen-verify-38-03-a)のようになります（上が保存前、下が保存後）。設定は[画面44-8b](#ch44-screen-verify-38-02-b)と同じ「Remove Recycle Bin icon from desktop」を Enabled にしたものです。保存前は、`whenChanged` が `2026/11/11 9:14:43` で、`gPCUserExtensionNames` と `gPCMachineExtensionNames` は出力されず（属性が空）、GPT の下は59バイトの `GPT.INI` だけで `Registry.pol` はありません。保存後は、`whenChanged` が `9:39:53` になり、`gPCUserExtensionNames` が `[{35378EAC-683F-11D2-A89A-00C04FBBCFA2}{D02B1F73-3407-48AE-BA88-E8213C6761F1}]` になります（`gPCMachineExtensionNames` は出ません）。GPT の下は63バイトの `GPT.INI`、553バイトの `User\comment.cmtx`、228バイトの `User\Registry.pol` になり、GPC の `whenChanged` と3つのファイルの更新時刻は、どれも 9:39:53 で同じです。

<a id="ch44-screen-verify-38-03-b" name="ch44-screen-verify-38-03-b"></a>

![画面44-9b 保存後のエディター（State が Enabled）](../images/captures/VERIFY-44-03-b.png)

**画面44-9b**　保存後のエディター（State が Enabled）

[画面44-9b](#ch44-screen-verify-38-03-b)は保存後のエディターで、State 列が `Enabled` になっています。1回の OK で、設定の中身（`Registry.pol`）は SYSVOL の GPT に、どの CSE にデータがあるかを示す拡張の一覧は AD の GPC に書かれます。拡張の一覧の値はローカル GPO の `gpt.ini`（[画面44-8b](#ch44-screen-verify-38-02-b)）と同一で、違いは保存先だけです。`Registry.pol` も同じ228バイトで、同じ設定は同じ形式で保存されます。ユーザー側の設定なので増えるのは `gPCUserExtensionNames` だけで、コンピューター側は空のままです。`GPT.INI` のバージョンも上がり（[第42章 3.2.2節](42-core-group-policy.md#ch42-gpt-versions-beb40b1)）、この GPC と GPT は別々の経路で他の DC へ複製されます（[2.4.4節](#ch44-editor-save-flow-47366b5)）。

保存対象が Registry.pol なら同じファイルを複数設定で共有します。[画面44-12d](#ch44-screen-verify-38-05-d)の `Registry.pol`（352バイト）には、[画面44-9a](#ch44-screen-verify-38-03-a)で有効にした設定と、[画面44-10a](#ch44-screen-verify-38-04-a)で書いた値の2つが入っています。スクリプト設定なら実行情報とスクリプトファイルの配置は別の操作になる場合があります。外部 UNC を入力しただけで、その共有へスクリプト本体が自動配布されるわけではありません。

<a id="ch44-observe-template-definitions" name="ch44-observe-template-definitions"></a>

### 4.5 管理用テンプレートの定義と未定義設定を確認する

管理用テンプレートの定義（[2.5節](#ch44-template-definitions)）にない値も GPO に保存できます。編集画面に出ない値を、Settings レポートの `Extra Registry Settings` で確かめます。

<a id="ch44-screen-verify-38-04-a-section" name="ch44-screen-verify-38-04-a-section"></a>

#### 4.5.1 Set-GPRegistryValue で ADMX にない値を書く

<a id="ch44-screen-verify-38-04-a" name="ch44-screen-verify-38-04-a"></a>

![画面44-10a Set-GPRegistryValue で ADMX にない値を書く](../images/captures/VERIFY-44-04-a.png)

**画面44-10a**　Set-GPRegistryValue で ADMX にない値を書く

<a id="ch44-screen-verify-38-04-b" name="ch44-screen-verify-38-04-b"></a>

![画面44-10b エディターの All Settings（ADMX にない値は出ない）](../images/captures/VERIFY-44-04-b.png)

**画面44-10b**　エディターの All Settings（ADMX にない値は出ない）

<a id="ch44-screen-verify-38-04-c" name="ch44-screen-verify-38-04-c"></a>

![画面44-10c GPMC の Settings レポートの概要](../images/captures/VERIFY-44-04-c.png)

**画面44-10c**　GPMC の Settings レポートの概要

<a id="ch44-screen-verify-38-04-d" name="ch44-screen-verify-38-04-d"></a>

![画面44-10d Settings レポートの Extra Registry Settings](../images/captures/VERIFY-44-04-d.png)

**画面44-10d**　Settings レポートの Extra Registry Settings

[画面44-9a](#ch44-screen-verify-38-03-a)と同じ空の例示 GPO に、ADMX 未定義のレジストリ値を `Set-GPRegistryValue` で書き（[2.5.1節](#ch44-template-definitions-1e0557b)）、エディターと GPMC のレポートで見え方を比べると、[画面44-10a](#ch44-screen-verify-38-04-a)から[画面44-10d](#ch44-screen-verify-38-04-d)のようになります。[画面44-10a](#ch44-screen-verify-38-04-a)は、`Set-GPRegistryValue -Name '<GPO名>' -Domain 'ad.example.com' -Key 'HKCU\Software\Policies\Contoso\Editor' -ValueName 'SampleSetting' -Type DWord -Value 1` 相当を実行した出力です。出力では `GpoStatus` が `AllSettingsEnabled`、`UserVersion` が `AD Version: 2, SysVol Version: 2`、`ComputerVersion` が `0, 0` になっています。`UserVersion` が AD と SysVol のどちらも2なのは、[画面44-9a](#ch44-screen-verify-38-03-a)のエディターでの保存（1）に続き、このコマンドも同じ `Registry.pol` に書いてバージョンを1つ上げたためです。AD は GPC のバージョン、SysVol は GPT.INI のバージョンで（[第42章](42-core-group-policy.md#ch42-observe-gpt-versions)の[画面42-19a](42-core-group-policy.md#ch42-screen-verify-36-04-a)と同じ読み方）、2つがそろっています。

[画面44-10b](#ch44-screen-verify-38-04-b)は、エディターの `All Settings`（すべての設定、この画面では 1,817件）を State 列で並べた画面です。先頭は Enabled の「Remove Recycle Bin icon from desktop」1件だけ、残りはすべて「Not configured」であり、`SampleSetting` や `Contoso` に当たる項目は表示されません。エディターは ADMX の定義に沿って一覧を作るため、`All Settings` に現れるのは定義済みの項目だけです。一覧に見当たらない場合でも、設定の有無は GPMC のレポートやコマンドで確かめます。

[画面44-10c](#ch44-screen-verify-38-04-c)と[画面44-10d](#ch44-screen-verify-38-04-d)は、GPMC で同じ GPO の `Settings` タブを開いたレポートです。[画面44-10c](#ch44-screen-verify-38-04-c)の概要では、`User Revisions` が `4 (AD), 4 (SYSVOL)`、`Computer Revisions` が `0 (AD), 0 (SYSVOL)`、Links が `None`、Security Filtering が `NT AUTHORITY\Authenticated Users` です。この GPO には管理用テンプレートの 2項目と、[4.6.1節](#ch44-screen-verify-38-05-a-section)で扱う Preferences の項目が保存されており、ユーザー側の `User Revisions` は `4 (AD), 4 (SYSVOL)` です。変更のたびにユーザー側のバージョンが上がる点を確認できます。Links が `None` なので、この GPO はまだどの端末にも届きません（[2.1節](#ch44-editor-purpose)）。

[画面44-10d](#ch44-screen-verify-38-04-d)の User Configuration のポリシーには、「Policy definitions (ADMX files) retrieved from the central store.」の行と、Desktop の「Remove Recycle Bin icon from desktop」の `Enabled` が並びます。その下の「Extra Registry Settings」には、「Display names for some settings cannot be found. You might be able to resolve this issue by updating the .ADM files used by Group Policy Management.」というメッセージが表示されます。それに続いて、Setting が `Software\Policies\Contoso\Editor\SampleSetting`、State が `1` の 1行が出ます。ADMX に定義のある設定は名前と状態で表示されるのに対し、定義のない値はキー・値名・データだけで表示されます[[14]](#ch44-ref-14)。メッセージは `.ADM` ファイルの更新を勧める古い文言ですが、この GPO の定義は 1行上のとおり Central Store の ADMX から読まれています（[第46章 2.3節](46-administrative-templates.md#ch46-central-store)）。該当の ADMX に定義がないため、この値は「Extra Registry Settings」に表示されます。レポートの下には、Preferences > Windows Settings > Registry の `PrefValue (Order: 1)` が続きます。

定義を入れ替えた後にこの表示へ変わった場合は、GPO の GUID と GPMC の接続先をそろえたうえで、レポートのキー名・値名・データを以前のレポートと比較します。同じ値が残っていれば、まず定義と表示の問題を調べます[[14]](#ch44-ref-14)。値が存在するかどうかは、`Registry.pol` を上書きしたり GPO を削除したりしなくても確かめられます。設定を端末が使っているかは、[第46章 4.6.2節](46-administrative-templates.md#ch46-template-diagnosis-77c01d9)で調べます。

<a id="ch44-observe-gp-registry-set-remove" name="ch44-observe-gp-registry-set-remove"></a>

#### 4.5.2 ADMX 未定義のレジストリ値を Set-GPRegistryValue で登録し Remove-GPRegistryValue で削除する

ドメインコントローラーまたは管理端末の PowerShell で未リンクの試験用 GPO を作成し、ADMX 未定義のレジストリ値（[2.5.1節](#ch44-template-definitions-1e0557b)）を `Set-GPRegistryValue` で書き込んで `Get-GPRegistryValue` で読み取り、続けて `Remove-GPRegistryValue` でその値だけを取り除けることを確認します（[4.7.2節](#ch44-editor-diagnosis-9d09b15)の切り分けにも対応します）。

> [!WARNING]
> 試験用 GPO を新規作成して SYSVOL の `Registry.pol` を更新・削除するため、ドメインでの GPO 作成権限が必要です。どこにもリンクしない試験用 GPO を対象にします。サンプルでは、`finally` ブロックの `Remove-GPO` が、途中で失敗しても試験用 GPO を必ず削除します。コードを改変するときは、この `finally` を残してください。

```powershell
$g = 'TestGpo-ExtraReg'
New-GPO -Name $g | Out-Null
try {
    Set-GPRegistryValue -Name $g -Key 'HKLM\Software\Policies\Contoso\Test' -ValueName 'CustomFlag' -Type DWord -Value 1 | Out-Null
    '=== After Set ==='
    Get-GPRegistryValue -Name $g -Key 'HKLM\Software\Policies\Contoso\Test' |
        Format-Table FullKeyPath,ValueName,Value -AutoSize
    Remove-GPRegistryValue -Name $g -Key 'HKLM\Software\Policies\Contoso\Test' -ValueName 'CustomFlag' | Out-Null
    'Removed CustomFlag and cleaning up GPO.'
} finally {
    Remove-GPO -Name $g -ErrorAction SilentlyContinue
}
```

<a id="ch44-screen-verify-38-09" name="ch44-screen-verify-38-09"></a>

![画面44-11 試験用 GPO への未定義レジストリ値書き込み・確認・Remove-GPRegistryValue による削除](../images/captures/VERIFY-44-09.png)

**画面44-11**　試験用 GPO への未定義レジストリ値書き込み・確認・Remove-GPRegistryValue による削除

上のコードはポリシー用の領域の中のキー（`HKLM\Software\Policies\Contoso\Test`）に書き込みますが、画面は同じ手順を `Policies` の外のキー（`HKLM\Software\B16LabTest`）で実行したものです。[画面44-11](#ch44-screen-verify-38-09)では、対応する `.admx` ファイルが存在しない独自キーに対しても `Set-GPRegistryValue` で `CustomFlag = 1` が `Registry.pol` に登録され、`Get-GPRegistryValue` で `FullKeyPath`・`ValueName`・`Value` を取得できています。さらに `Remove-GPRegistryValue` を使うと、`Extra Registry Settings` の該当項目を取り除けます。[[14]](#ch44-ref-14) `Set-GPRegistryValue` はポリシー用の領域（`Software\Policies` 配下）の外のキーにも書き込めます。ポリシー用の領域に書いた値は GPO のリンク解除や未構成化で端末から自動削除されるのに対し、`Policies` の外のキーへ書いた値は解除後も端末に残ります（実機での比較は[第46章](46-administrative-templates.md#ch46-screen-verify-46-21)）。

<a id="ch44-observe-extension-payloads" name="ch44-observe-extension-payloads"></a>

### 4.6 基本設定の入力項目と保存された XML を確認する

基本設定の編集拡張（[3.1節](#ch44-extension-payloads)）で入力したキーと値、共通オプションを、SYSVOL の `Registry.xml` と照合します。

<a id="ch44-screen-verify-38-05-a-section" name="ch44-screen-verify-38-05-a-section"></a>

#### 4.6.1 Preferences の Registry 項目を確認する

<a id="ch44-screen-verify-38-05-a" name="ch44-screen-verify-38-05-a"></a>

![画面44-12a Preferences の Registry 項目の一覧](../images/captures/VERIFY-44-05-a.png)

**画面44-12a**　Preferences の Registry 項目の一覧

<a id="ch44-screen-verify-38-05-b" name="ch44-screen-verify-38-05-b"></a>

![画面44-12b New Registry Properties の入力](../images/captures/VERIFY-44-05-b.png)

**画面44-12b**　New Registry Properties の入力

<a id="ch44-screen-verify-38-05-c" name="ch44-screen-verify-38-05-c"></a>

![画面44-12c Common タブのオプション](../images/captures/VERIFY-44-05-c.png)

**画面44-12c**　Common タブのオプション

ドメインコントローラーまたは管理端末の PowerShell で GPT のユーザー側にあるファイルを一覧し、基本設定の拡張が保存した `Registry.xml` を表示します。`{GPOのGUID}` は調べる GPO の値に置き換えます。

確認するコマンドの例：

```powershell
$userPath = '\\dc01.ad.example.com\SYSVOL\ad.example.com\Policies\{GPOのGUID}\User'
Get-ChildItem -LiteralPath $userPath -Recurse -Force
Get-Content -LiteralPath (Join-Path $userPath 'Preferences\Registry\Registry.xml')
```

<a id="ch44-screen-verify-38-05-d" name="ch44-screen-verify-38-05-d"></a>

![画面44-12d SYSVOL の User フォルダーと Registry.xml](../images/captures/VERIFY-44-05-d.png)

**画面44-12d**　SYSVOL の User フォルダーと Registry.xml

グループポリシー管理エディターで［User Configuration］>［Preferences］>［Windows Settings］>［Registry］にレジストリの項目を作ります（[3.1.4節](#ch44-extension-payloads-66962f7)）。SYSVOL に保存されたファイルを確認すると、[画面44-12a](#ch44-screen-verify-38-05-a)から[画面44-12d](#ch44-screen-verify-38-05-d)のようになります（対象は[画面44-9a](#ch44-screen-verify-38-03-a)・[画面44-10a](#ch44-screen-verify-38-04-a)と同じ例示 GPO です）。

- [画面44-12a](#ch44-screen-verify-38-05-a)：エディターの一覧に、`PrefValue`（Order `1`、Action `Update`、Hive `HKEY_CURRENT_USER`、Key `Software\Contoso\Pref`、Value Name `PrefValue`、Type `REG_DWORD`、Value Data `00000001`）が 1行表示されます。
- [画面44-12b](#ch44-screen-verify-38-05-b)：入力ダイアログ「New Registry Properties」で、Action に `Update`、Hive に `HKEY_CURRENT_USER`、Key Path に `Software\Contoso\Pref`、Value name に `PrefValue`、Value type に `REG_DWORD`、Value data に `1`（Hexadecimal）を入れています。画面上は日本語フォントの仕様で区切りが `¥` と表示されますが、実際の区切り文字はバックスラッシュ（`\`）です。
- [画面44-12c](#ch44-screen-verify-38-05-c)：［Common］タブには5つのチェックボックスがあります。「Stop processing items in this extension if an error occurs」「Run in logged-on user's security context (user policy option)」「Remove this item when it is no longer applied」「Apply once and do not reapply」「Item-level targeting」はいずれも未チェックです。

管理用テンプレートには有効・無効・未構成の3状態がありますが、Preferences の項目にはそれがなく、動作は Action と Common のオプションで決まります。オプションがすべて未チェックなので、この項目は SYSTEM で処理され、更新のたびに再適用され、GPO が適用されなくなっても値は消えません。[[13]](#ch44-ref-13)

[画面44-12d](#ch44-screen-verify-38-05-d)は、SYSVOL 上の GPO の `User` フォルダーの下を `Get-ChildItem` と `Get-Content` で読んだ画面です。`comment.cmtx`（553バイト）、`Registry.pol`（352バイト）、`Preferences\Registry\Registry.xml`（480バイト）が別のファイルとして並び、Preferences の項目は拡張ごとの XML ファイル（`Registry.xml`）に入ります。

`Registry.xml` には、`<Registry … name="PrefValue" … changed="2026-11-11 01:58:34" …>` の下に `<Properties action="U" … hive="HKEY_CURRENT_USER" key="Software\Contoso\Pref" name="PrefValue" type="REG_DWORD" value="00000001"/>` が記録されています。`action="U"` は Update を表し、`changed` は UTC で保存されるため、GPMC レポートの Modified（10:58:34）とは時刻帯の分（画面では 9時間）ずれます。

`Registry.pol` が[画面44-9a](#ch44-screen-verify-38-03-a)の 228バイトから 352バイトに増えたのは[画面44-10a](#ch44-screen-verify-38-04-a)で書いた `SampleSetting` が入ったためで、Preferences の項目は `Registry.pol` には入りません。キーの場所も違い、`SampleSetting` はポリシー専用の領域である `Software\Policies` の下にあり、`PrefValue` はその外の `Software\Contoso\Pref` にあります。[[12]](#ch44-ref-12) Preferences の値は、Remove のオプションを選ばない限り、GPO が適用されなくなっても端末に残ります。[[13]](#ch44-ref-13) `Create` と `Update` の動作の違いや、「適用されなくなったら項目を削除」（`Remove this item when it is no longer applied`）の有無による GPO リンク解除後の実機での挙動比較は、[第56章 4.2.4節](56-group-policy-preferences.md#ch56-screen-verify-56-11)で確認できます。

<a id="ch44-editor-diagnosis" name="ch44-editor-diagnosis"></a>

### 4.7 GPO の編集が失敗した段階を確認する

編集した設定が端末で動かないときは、最初に編集先を確かめ、次に設定の表示、保存、対象 GPO の選択の順に調べます。この切り分けの順序を[図44-9](#figure-44-gpo-editor-09)に示します。

<a id="figure-44-gpo-editor-09" name="figure-44-gpo-editor-09"></a>

![図44-9 編集した設定が動かないときの調べ方](../images/44-gpo-editor-09.png)

**図44-9**　編集した設定が動かないときの調べ方

[図44-9](#figure-44-gpo-editor-09)の手順では、まずエディターのルート表記から編集先がローカルかドメインかを確認します（[4.7.1節](#ch44-editor-diagnosis-dff245d)）。そこから順に、設定がエディターに表示されない場合は定義の不足（[4.7.2節](#ch44-editor-diagnosis-9d09b15)）、保存に失敗する場合は権限・DC・SYSVOL の到達性（[4.7.3節](#ch44-editor-diagnosis-1e579d1)）、対象 GPO が選ばれない場合はリンクやフィルターなどの選択条件（[4.7.4節](#ch44-editor-diagnosis-ac8b9da)）を調べます。ここまでの条件をすべて満たしているのに反映されない場合は、CSE の処理と機能側の状態を調べます。

実際の出力は対象 GPO の内容によって変わります。対象 GPO を Read できる管理端末と `GroupPolicy` モジュールが前提です。

```powershell
# 例示の GPO 名は確認対象の名前（既定 GPO で試すなら 'Default Domain Policy'）に置き換える
Get-GPO -Name 'Server-Baseline' -Domain 'ad.example.com' -Server 'dc01.ad.example.com'
Get-GPOReport -Name 'Server-Baseline' -Domain 'ad.example.com' -ReportType Xml
Get-GPPermission -Name 'Server-Baseline' -Domain 'ad.example.com' -All
```

対象端末側の要約は次で確認できます。コンピューター側の結果を取得するときは、適切な昇格と権限を確認します。

```text
gpresult /scope computer /r
gpresult /scope user /r
```

`Get-GPOReport` は保存内容、`gpresult` は対象端末の[ポリシーの結果セット](../GLOSSARY.md#term-rsop)（RSoP）情報であり、同じレポートではありません。両者を比べるときは、出力の時刻、対象ユーザー、使用 DC をそろえてください。`gpupdate` は設定を実際に再処理する変更操作で、確認のためのコマンドではありません。

<a id="ch44-editor-diagnosis-dff245d" name="ch44-editor-diagnosis-dff245d"></a>

#### 4.7.1 どこを編集したか

最初にエディターの対象がローカルかドメインかを確認します。エディターのルートには GPO 名と接続している DC が出る（[画面44-7](#ch44-screen-verify-38-01)）ので、まずそこを確認します。ドメインなら GPO ID、表示名、ドメイン、使用 DC を確かめます。OU 配下から Edit した場合は、同じ GPO の他リンクを調べます。似た名前のテスト GPO、本番 GPO、同名の別ドメインの GPO は、取り違えやすい対象です。上の確認例では、`Get-GPO` の `Id`、`DisplayName`、`DomainName` で編集対象の GPO を特定します。

<a id="ch44-editor-diagnosis-9d09b15" name="ch44-editor-diagnosis-9d09b15"></a>

#### 4.7.2 表示できない設定

Settings の Extra Registry Settings、ADMX 読み込みエラー、言語リソースエラーは、定義不足・不整合を疑います。定義のない設定は「Extra Registry Settings」として表示され、`Set-GPRegistryValue` や `Remove-GPRegistryValue` なら扱えます（[画面44-10d](#ch44-screen-verify-38-04-d)）。[[14]](#ch44-ref-14) Central Store とローカル定義のどちらが使用されているか、ADMX/ADML が同じバージョンか、製品定義があるかを確認します。`Registry.pol` には、その GPO の該当する側（コンピューター側かユーザー側）の管理用テンプレートの設定がまとめて入っています（[画面44-12d](#ch44-screen-verify-38-05-d)）。消すと、表示できない設定だけでなく、すべての設定が消えるので、修復のために Registry.pol を削除してはいけません。[[5]](#ch44-ref-5) 上の確認例では、`Get-GPOReport` の出力で設定値自体が GPO に保存されているかを確かめます。

<a id="ch44-editor-diagnosis-1e579d1" name="ch44-editor-diagnosis-1e579d1"></a>

#### 4.7.3 保存できない設定

GPC/GPT の Write、使用 DC の可用性、SYSVOL の到達性、[読み取り専用 DC](../GLOSSARY.md#term-rodc) を不適切に管理対象としていないかを確認します。保存後の世代と設定レポートを再取得し、画面だけが未更新なのか、実際の保存に失敗したのかを分けます。すべてのエラーが ADMX の問題とは限りません。定義の問題は表示の問題であり（[4.7.2節](#ch44-editor-diagnosis-9d09b15)）、保存の失敗は権限、DC、SYSVOL の到達性の問題であることが多いからです。上の確認例では、`Get-GPPermission` で編集者の書き込み権限を、`Get-GPO` の `ModificationTime` とバージョンで保存が反映されたかを確かめます。

<a id="ch44-editor-diagnosis-ac8b9da" name="ch44-editor-diagnosis-ac8b9da"></a>

#### 4.7.4 保存したが対象で動かない

対象側の有効状態、リンク、Security Filtering、WMI、ループバック、GPC/GPT 複製、CSE 対応、フォアグラウンド条件、機能の再読み込みを確認します。これらのどれかが満たされていないと、GPO は保存されていても端末では処理されないか、処理されても機能に届きません。まず上の `gpresult` や GPMC Results で対象 GPO が選ばれているかを確かめ、選ばれていなければ対象の選択条件を、選ばれていれば CSE と機能側を調べます。Operational の ActivityID で1回の処理を追うと、どの段階で止まったかが分かります。[[10]](#ch44-ref-10)

<a id="ch44-summary" name="ch44-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 管理端末の編集拡張で設定を保存したのに、対象端末で機能が変わらないことがあるのはなぜか | 編集拡張は管理端末で設定を GPO へ書くだけであり、対象端末に対応する CSE や OS 機能がない場合、またはリンク・フィルター・複製・再起動などの条件を満たさない場合は反映されないからです。| [2.2節](#ch44-editor-client-extensions)、[4.7.4節](#ch44-editor-diagnosis-ac8b9da) |
| ドメイン GPO のエディターとローカル GPO のエディター（`gpedit.msc`）は何が違うか | ドメイン GPO はルートに GPO 名と接続先 DC が表示され GPC／GPT へ保存されますが、ローカル GPO は `Local Computer Policy` と表示され端末のローカルフォルダーだけに保存され `Preferences` ノードも持ちません。| [2.3節](#ch44-domain-local-gpo)、[4.2節](#ch44-observe-editor-purpose)、[4.3節](#ch44-observe-domain-local-gpo) |
| 保存から対象端末の機能が変わるまでは、どの段階に分かれ、止まる原因はどう違うか | 編集の成功、複製の成功、端末の対象選択、CSE の成功、機能の反映の5段階に分かれ、前の段階が成功しても次の段階の成功は保証されず、段階ごとに止まる原因が異なります。| [2.4節](#ch44-editor-save-flow)、[4.7節](#ch44-editor-diagnosis) |
| Central Store から ADMX ファイルを削除すると、すでに GPO に保存されていた設定の適用はどうなるか | エディターの一覧からは消えて GPMC レポートで `Extra Registry Settings` 表示になりますが、`Registry.pol` の値は残るため端末での適用は継続します。| [2.5節](#ch44-template-definitions)、[4.5節](#ch44-observe-template-definitions) |
| GPO を編集できるのに OU へリンクできない、またはリンクできても編集できないことがあるのはなぜか | 編集権限は GPO 本体の ACL（GPC／GPT）にあり、リンク権限はサイト・ドメイン・OU 側の属性（`gPLink`）に対する権限として別々に管理されているからです。| [2.6節](#ch44-editor-rights) |
| 2人の管理者が同じ GPO の別項目を同時に開いて保存した場合と、設定を解除した場合に何が起きるか | 排他ロックや項目単位のマージがないため後からの保存で同一ファイルが上書きされ得ます。また解除後の挙動は拡張ごとに異なり、管理用テンプレートは原則除去されますが、Preferences は専用オプションを選ばない限り値が残ります。| [2.7節](#ch44-edit-lifecycle)、[3.1.4節](#ch44-extension-payloads-66962f7)、[4.6節](#ch44-observe-extension-payloads) |

ほかに、設定を戻したときの `Registry.pol` と世代番号、編集した設定が反映されないときの切り分けの順は、次の表のとおりです。

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| 管理用テンプレートの設定を「未構成」に戻したとき、`Registry.pol` と世代番号はどう変わるか | `Registry.pol` からは該当レコードが削除され（全項目未構成なら 8バイトの `PReg` ヘッダーだけになり）、端末へ変更を伝えるため世代番号は 0 に戻らず加算されます。| [2.4節](#ch44-editor-save-flow)、[4.3.1節](#ch44-screen-verify-38-02-a-section)、[4.4節](#ch44-observe-editor-save-flow) |
| 編集した設定が表示されない・保存できない・反映されないとき、どの順に切り分けるか | 編集対象（ローカルかドメインか・接続先 DC）を特定したうえで、表示定義（ADMX／ADML）、保存権限と SYSVOL 到達性、端末での選択と CSE 処理の順に切り分けます。| [2.8節](#ch44-observations)、[4.7節](#ch44-editor-diagnosis) |

<a id="ch44-related" name="ch44-related"></a>

関係する章は次のとおりです。グループポリシーの取得・優先順位・適用の基盤は[第42章](42-core-group-policy.md#ch42-overview)、GPMC による GPO・リンク・委任の管理は[第43章](43-gpmc.md#ch43-overview)、RSoP による適用結果の確認は[第45章](45-rsop.md#ch45-overview)、ADMX／ADML と `Registry.pol` の詳細は[第46章](46-administrative-templates.md#ch46-overview)、症状からの横断切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-overview)で扱っています。

<a id="ch44-references" name="ch44-references"></a>

## 参考資料

- [1] <a id="ch44-ref-1" name="ch44-ref-1"></a>Microsoft Learn, Group Policy Management Console。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-management-console
- [2] <a id="ch44-ref-2" name="ch44-ref-2"></a>How Group Policy Object Editor Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc782876(v=ws.10)
- [3] <a id="ch44-ref-3" name="ch44-ref-3"></a>Microsoft Learn, Group Policy overview。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-overview
- [4] <a id="ch44-ref-4" name="ch44-ref-4"></a>Microsoft Learn, Group Policy processing。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-processing
- [5] <a id="ch44-ref-5" name="ch44-ref-5"></a>Microsoft Learn, Central Store の作成と管理、KB3087759。https://learn.microsoft.com/en-us/troubleshoot/windows-client/group-policy/create-and-manage-central-store
- [6] <a id="ch44-ref-6" name="ch44-ref-6"></a>Microsoft Learn, Security Compliance Toolkit。https://learn.microsoft.com/en-us/windows/security/operating-system-security/device-management/windows-security-configuration-framework/security-compliance-toolkit-10
- [7] <a id="ch44-ref-7" name="ch44-ref-7"></a>Microsoft Learn, Security policy settings（Windows 10世代の機構資料。現行の役割・拡張を追加して解釈）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/security-policy-settings/security-policy-settings
- [8] <a id="ch44-ref-8" name="ch44-ref-8"></a>Microsoft Learn, ユーザー GPO 取得のコンピューター Read 要件。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/cannot-apply-user-gpo-when-computer-objects-dont-have-read-permissions
- [9] <a id="ch44-ref-9" name="ch44-ref-9"></a>Microsoft Learn, GPO のバックアップ・復元・移行・コピー。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-backup-restore
- [10] <a id="ch44-ref-10" name="ch44-ref-10"></a>Microsoft Learn, Applying Group Policy troubleshooting guidance。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/applying-group-policy-troubleshooting-guidance
- [11] <a id="ch44-ref-11" name="ch44-ref-11"></a>[MS-GPREG] 2.2.1 Registry Policy Message Syntax。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpreg/5c092c22-bf6b-4e7f-b180-b20743d368f5
- [12] <a id="ch44-ref-12" name="ch44-ref-12"></a>Microsoft Learn, Policy CSP - ADMX_GroupPolicy。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy
- [13] <a id="ch44-ref-13" name="ch44-ref-13"></a>Microsoft Learn, Group Policy preferences。https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/group-policy/group-policy-preferences
- [14] <a id="ch44-ref-14" name="ch44-ref-14"></a>Microsoft Learn, Group Policy settings show as Extra Registry Settings and can't be edited。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/group-policy-settings-show-as-extra-registry-settings
- [15] <a id="ch44-ref-15" name="ch44-ref-15"></a>Microsoft Learn, Some Group Policy areas are missing from the Group Policy Editor。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/group-policy-areas-missing
- [16] <a id="ch44-ref-16" name="ch44-ref-16"></a>Microsoft Learn, "Permissions for this GPO in the SYSVOL folder are inconsistent with those in Active Directory" message when you run GPMC。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/permissions-this-gpo-inconsistent
- [17] <a id="ch44-ref-17" name="ch44-ref-17"></a>Microsoft Learn, GROUP_POLICY_OBJECTW structure (userenv.h)。https://learn.microsoft.com/en-us/windows/win32/api/userenv/ns-userenv-group_policy_objectw
- [18] <a id="ch44-ref-18" name="ch44-ref-18"></a>[MS-GPREG]: Standards Assignments。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpreg/f0dba6b8-704f-45d5-999f-1a0a694a6df9
- [19] <a id="ch44-ref-19" name="ch44-ref-19"></a>[MS-GPPREF]: Standards Assignments。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gppref/a00e597a-cd21-4a97-9277-f53fae251acf
- [20] <a id="ch44-ref-20" name="ch44-ref-20"></a>Microsoft Learn, IGroupPolicyObject::OpenRemoteMachineGPO method (gpedit.h)。https://learn.microsoft.com/en-us/windows/win32/api/gpedit/nf-gpedit-igrouppolicyobject-openremotemachinegpo
- [21] <a id="ch44-ref-21" name="ch44-ref-21"></a>Microsoft Learn, IGPEInformation::PolicyChanged method (gpedit.h)。https://learn.microsoft.com/en-us/windows/win32/api/gpedit/nf-gpedit-igpeinformation-policychanged
- [22] <a id="ch44-ref-22" name="ch44-ref-22"></a>Microsoft Learn, Windows Firewall tools。https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/tools
- [23] <a id="ch44-ref-23" name="ch44-ref-23"></a>[MS-GPREG] 3.2.5.1.2 New or Changed GPO List Processing。https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-gpreg/57226664-ce00-4487-994e-a6b3820f3e49

[前の章：第43章](43-gpmc.md)｜[目次](../README.md#章一覧)｜[次の章：第45章](45-rsop.md)
