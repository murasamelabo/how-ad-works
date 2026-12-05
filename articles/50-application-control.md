# ソフトウェア制限と現行アプリケーション制御の仕組み

[前の章：第49章](49-software-installation.md)｜[目次](../README.md#章一覧)｜[次の章：第51章](51-folder-redirection.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 とサポート対象の Windows クライアントです。

<a id="ch50-key-points" name="ch50-key-points"></a>

**この章のキーポイント**

- 現行の Windows は、デバイス全体のカーネル・ユーザーモードを強制する [App Control for Business](../GLOSSARY.md#term-app-control) と、ユーザー・グループ単位で補完する [AppLocker](../GLOSSARY.md#term-applocker) の二層でアプリケーション制御を行い、配布済みのファイルや持ち込みコードを含めた未承認の実行を制御します。
- 発行元、ファイルのハッシュ、パスでは許可する範囲と更新時の耐性が異なります。頻繁に更新されるコードには署名条件、未署名の固定コードにはハッシュ条件を使い分けます。
- 監査モードのイベント（AppLocker の `8003`、App Control の `3076`）から強制時に止まるコードを見極め、回復手段を試験したうえで段階的に強制へ広げます。
- 非推奨となったソフトウェア制限ポリシー（SRP）のハッシュや規則はそのまま移せないため、現在守っている業務要件を読み解いて後継の強制点で表し直します。

**目次**

- [1. 概要：ソフトウェア制限とアプリケーション制御とは何か、2層設計のメリット](#ch50-overview)
  - [1.1 ソフトウェア制限とアプリケーション制御とは何か](#ch50-overview-24344cb)
  - [1.2 App Control と AppLocker を組み合わせる2層設計のメリット](#ch50-overview-62d261f)
  - [1.3 全体像](#ch50-overview-2e5e33f)
- [2. 基本：アプリケーション制御を成り立たせる仕組み](#ch50-basics)
  - [2.1 実行を制御する仕組みと配布との違い](#ch50-execution-control)
  - [2.2 App Control と AppLocker の対象と強制点](#ch50-enforcement-points)
  - [2.3 AppLocker の規則の評価と合成](#ch50-applocker-rules)
  - [2.4 署名を使う許可リストの設計](#ch50-signer-rules)
  - [2.5 監査から強制への移行](#ch50-audit-to-enforce)
  - [2.6 SRP から後継への移行](#ch50-srp-migration)
  - [2.7 状態の確認に使う値とコマンド](#ch50-observations)
- [3. 詳細：アプリケーション制御を支える旧仕様・プラットフォーム要件・ポリシー合成](#ch50-details)
  - [3.1 旧 SRP のアーキテクチャ](#ch50-srp-architecture)
  - [3.2 OS・エディション・配布方式の要件](#ch50-platform-requirements)
  - [3.3 基本ポリシー、補助ポリシー、信頼の拡張](#ch50-base-supplemental)
  - [3.4 スクリプトとインストーラーの強制点](#ch50-script-msi-control)
  - [3.5 設定値・既定値・上限の一覧](#ch50-values)
- [4. 実機で確かめる：アプリケーション制御の動作と設定による違い](#ch50-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch50-ho-tools)
  - [4.2 AppLocker の規則コレクションと強制モードを確認する](#ch50-observe-enforcement-points)
  - [4.3 合成後の AppLocker の規則と判定を確認する](#ch50-observe-applocker-rules)
  - [4.4 監査イベントでアプリケーションの互換性を確認する](#ch50-audit-to-enforce-1cdf0d1)
  - [4.5 旧 SRP の設定の到達と実行時の結果を確認する](#ch50-observe-srp-architecture)
  - [4.6 App Control のポリシーの配布先と有効状態を確認する](#ch50-observe-platform-requirements)
  - [4.7 実行制御の観測箇所とイベントを確認する](#ch50-control-events)
- [まとめ](#ch50-summary)
- [参考資料](#ch50-references)

<a id="ch50-overview" name="ch50-overview"></a>

## 1. 概要：ソフトウェア制限とアプリケーション制御とは何か、2層設計のメリット

<a id="ch50-overview-24344cb" name="ch50-overview-24344cb"></a>

### 1.1 ソフトウェア制限とアプリケーション制御とは何か

アプリケーション制御は、端末上にあるコードのうち、どれを実行してよいかを判定する仕組みです[[2]](#ch50-ref-2)。[第37章](37-access-tokens.md#ch37-token-fields)のトークン、[第39章](39-permissions.md#ch39-ntfs-permissions)の NTFS 権限、[第42章](42-core-group-policy.md#ch42-overview)の[グループポリシー](../GLOSSARY.md#term-group-policy)基盤、[第49章](49-software-installation.md#ch49-overview)のソフトウェア配布を前提とします。

現行のアプリケーション制御には、次の4つの特徴があります[[2]](#ch50-ref-2)[[4]](#ch50-ref-4)[[8]](#ch50-ref-8)。

| 特徴 | 内容 |
| --- | --- |
| ソフトウェア配布との役割分離 | 導入済みファイルでも、実行時にポリシー条件を満たすコードだけを許可する |
| App Control と AppLocker の二層分担 | App Control for Business がデバイス全体のカーネル・ユーザーモードを制御し、AppLocker がユーザー・グループ単位で補完する |
| 署名・ハッシュ・パスの条件選択 | コード署名の発行元・製品・バージョン範囲、Authenticode ハッシュ、パス条件を用途と更新頻度に応じて組み合わせる |
| 監査モードからの段階的強制 | 監査イベントで強制時に止まるコードを事前に洗い出し、回復手順を確かめてから強制へ切り替える |

アプリケーション制御の保護範囲と制約は次のとおりです[[1]](#ch50-ref-1)[[2]](#ch50-ref-2)[[4]](#ch50-ref-4)[[8]](#ch50-ref-8)。

| 保証すること | 保証しないこと |
| --- | --- |
| App Control が強制するデバイス全体の境界により、未許可のドライバーや実行ファイルの読み込みを OS 側のコード完全性評価で阻止すること | 許可されたコードに脆弱性や悪意ある動作がないことや、実行許可だけでファイルアクセス・ネットワーク権限まで満たされること |
| AppLocker で規則を構成したコレクションについて、対象ユーザー・グループの実行を拒否優先で評価し、監査・阻止イベントを記録すること | 非推奨の SRP のレジストリ値が端末に届いただけで現行 OS でも実行が阻止されることや、AppLocker で App Control の不許可を覆せること |
| 監査モードで記録されたイベント（`8003`・`3076`）から、強制時に影響を受ける候補を事前に観測できること | 短い監査期間に記録されなかった月次更新・保守ツールが強制後も動き続けること |

アプリケーション制御の仕組みは、運用、セキュリティ、移行の3つの作業で必要になります。運用では、ポリシー適用後に業務アプリやパッケージアプリ、更新プログラムが止まった原因を、App Control・AppLocker・旧 SRP のログに分けて特定します。セキュリティでは、ユーザー書き込み可能パスや広い発行元規則、明示拒否の誤設計を避け、最小の許可リストを設計します。移行では、非推奨となった旧 SRP の要件を棚卸しし、App Control for Business や AppLocker へ安全に置き換えます。

<a id="ch50-overview-62d261f" name="ch50-overview-62d261f"></a>

### 1.2 App Control と AppLocker を組み合わせる2層設計のメリット

App Control for Business と AppLocker を組み合わせた2層構成は、3つの要件を満たします[[1]](#ch50-ref-1)[[2]](#ch50-ref-2)[[4]](#ch50-ref-4)。1つ目は、実行ファイルだけでなくカーネルドライバーや DLL、スクリプト、インストーラーまで含め、OS の強制境界として未承認コードを遮断することです。2つ目は、共有端末や Remote Desktop Services（RDS）のように利用者ごとに許可したいアプリが異なる環境でも、柔軟に制限を補完できることです。3つ目は、業務停止や起動不能を防ぎながら、大規模環境でポリシーの更新・分割管理・段階的な強制導入を続けられることです。

従来の SRP は、プログラムを実行する側が Safer API を呼び出してレジストリの規則を照会する設計であり、Safer を呼ばない経路やカーネルドライバーを制御できませんでした[[1]](#ch50-ref-1)[[3]](#ch50-ref-3)。また、環境変数を含むパス規則の回避や、ハッシュ規則の更新負担、拒否リスト中心の運用では高保証の境界を維持しにくい課題がありました[[3]](#ch50-ref-3)。

これに対し現行の Windows では、OS のコード完全性評価によってデバイス全体を守る App Control for Business を中心とし、ユーザー・グループ単位の細かな制限を `AppIDSvc` ベースの AppLocker で補完する2層構成が用意されています[[2]](#ch50-ref-2)[[4]](#ch50-ref-4)。App Control for Business は、Microsoft Security Response Center（MSRC）のセキュリティ機能基準の対象です[[16]](#ch50-ref-16)。

App Control の配布と規則には、3つの条件があります。1つ目は、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）による配布が単一ポリシー形式（`SIPolicy.p7b`）に限られることです。複数ポリシーや補助ポリシーを使う場合は `CiTool.exe` やモバイルデバイス管理（MDM）を用います[[10]](#ch50-ref-10)[[12]](#ch50-ref-12)[[14]](#ch50-ref-14)。2つ目は、署名規則が 4096ビット以下の RSA 署名に限られることです[[4]](#ch50-ref-4)[[15]](#ch50-ref-15)。3つ目は、パス規則が既定で実行時書き込み保護を検査することです[[4]](#ch50-ref-4)[[15]](#ch50-ref-15)。

この 2 層構成では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| デバイス全体とユーザー・グループ別の強制点の使い分け | App Control と AppLocker の対象ファイル種別、併用時の絞り込み、`AppIDSvc` 要件を正しく組み合わせる | App Control のカーネル／ユーザーモード強制、AppLocker の 5コレクションと `AppIDSvc` |
| 規則有無・GPO マージ・拒否優先と例外の制御 | 規則 0件の許可、未構成モードの既定強制、GPO 合成と `-Merge` の差、`Everyone` 拒否の落とし穴を防ぐ | コレクション単位の評価、リンク優先順位 1位のモード採用、許可規則の例外と拒否優先 |
| 発行元・バージョン・ハッシュの粒度と署名暗号制約 | 更新耐性と安全性のバランスをとり、RSA 鍵長制約や未署名ファイルの扱いを設計する | 発行元 4要素（Publisher／Product／Binary／Version）、Authenticode ハッシュ規則 |
| 端末役割別の棚卸し・監査観測・復旧試験・段階強制 | 業務停止や起動不能を起こさずに、監査イベントから強制リングへ段階移行する | 役割別設計、監査モード（`8003`／`3076`）、起動保護オプション（`9`・`10`）と復旧試験 |
| 旧 SRP の要件再表現と安全な段階撤去 | ハッシュ形式や強制点の異なる旧 SRP を機械移行せず、後継の動作確認後に撤去する | 要件の再表現、旧 SRP と AppLocker の別 GPO 分離、実動作の 3段階確認 |

<a id="ch50-overview-2e5e33f" name="ch50-overview-2e5e33f"></a>

### 1.3 全体像

配布されたコードが実行制御の判定、アクセス制御など（ファイル、ネットワーク、ライセンス、実行ユーザーの権限）を順に満たして業務に使えるようになるまでの全体像を[図50-1](#figure-50-application-control-04)に示します。

<a id="figure-50-application-control-04" name="figure-50-application-control-04"></a>

![図50-1 配布されたコードが業務に使われるまで](../images/50-application-control-04.png)

**図50-1**　配布されたコードが業務に使われるまで

[図50-1](#figure-50-application-control-04)では、配布されたコードが実行制御やアクセス制御などの条件を順に満たして初めて業務として成立する流れを示しています。実行制御のポリシーに一致しなければ配布済みでも実行できず、逆に実行を許可されてもファイルアクセス・ネットワーク・ライセンス・実行ユーザーの権限のいずれかが足りなければ業務は失敗します。マルウェア検出はこれらの条件とは別に用意する防御機構です。

<a id="ch50-basics" name="ch50-basics"></a>

## 2. 基本：アプリケーション制御を成り立たせる仕組み

<a id="ch50-execution-control" name="ch50-execution-control"></a>

### 2.1 実行を制御する仕組みと配布との違い

アプリケーション制御が決定するのは、端末上に存在するコードのうち何を実行させるかという点であり、端末へソフトウェアを配布する役割とは分かれています。配布済みのアプリケーションであっても実行制御ポリシーの条件を満たしたコードだけが起動し、実行が許可された後も、ファイルアクセス、ネットワーク、ライセンス、実行ユーザーの権限がそろって初めて業務が成立します。このため、ソフトウェア配布、実行制御、アクセス制御、マルウェア検出は、それぞれ別の機構として用意し、組み合わせて使います。配布されたコードが業務に使われるまでに満たす条件は[図50-1](#figure-50-application-control-04)のとおりです。

SRP（Software Restriction Policies）は、Safer API を中心とする旧来のソフトウェア識別・制限機能です（Safer API の詳細は[3.1.1節](#ch50-srp-architecture-525b0b3)にあります）。Microsoft は Windows 10 build 1803 以降、Windows Server 2019 以降について SRP を非推奨とし、後継のアプリケーション制御を利用するよう案内しています。非推奨になっても OS から一斉に削除されたわけではなく、現行の[グループポリシー管理エディター](../GLOSSARY.md#term-gpo-editor)にも Security Settings 配下に Software Restriction Policies のノードが残り、設定すれば GPO で配布されてレジストリに入ります（[4.5.1節](#ch50-screen-verify-44-01-a-section)）。既存環境の調査で SRP の設定が見つかったら、どの端末で実際に適用されているかを調べてから、後継へ移してください。[[1]](#ch50-ref-1)

App Control for Business は、旧 Windows Defender Application Control（WDAC）や Configurable Code Integrity などの名称で呼ばれていた技術の現行名称です。もともと Device Guard の一部として提供されたため、グループポリシーで配布する設定は、いまも[管理用テンプレート](../GLOSSARY.md#term-admx-adml)の System > Device Guard 配下にあります（[4.6.1節](#ch50-screen-verify-44-03-a-section)）。AppLocker は別の技術であり、App Control の旧名ではありません。App Control はデバイス全体を対象にカーネルモードとユーザーモードのコードを制御でき、AppLocker はユーザー・グループごとのアプリケーション許可に適しています。[[2]](#ch50-ref-2) 旧 SRP、AppLocker、App Control の仕組みの違いを[図50-2](#figure-50-application-control-05)に示します。

<a id="figure-50-application-control-05" name="figure-50-application-control-05"></a>

![図50-2 SRP・AppLocker・App Control の比較](../images/50-application-control-05.png)

**図50-2**　SRP・AppLocker・App Control の比較

[図50-2](#figure-50-application-control-05)のとおり、3つの技術は、評価する仕組みと適用範囲が異なります。旧 SRP は実行する側が Safer を呼び出したときに働き、AppLocker は Application Identity サービスがコレクションごとの規則をユーザーやグループ単位で評価します。これに対し、App Control は OS 側のコード完全性評価によってデバイス全体のコードを制御します。3つの仕組みの切り分けと失敗時の観測は、コードの種類とログチャネルに分けて確認します（[4.7節](#ch50-control-events)）。

本章は、署名と信頼チェーン（[第57章](57-certificate-services.md#ch57-chain-of-trust)）、NTFS 書き込み権限（[第39章](39-permissions.md#ch39-ntfs-permissions)）、[アクセストークン](../GLOSSARY.md#term-access-token)のユーザーとグループ（[第37章](37-access-tokens.md#ch37-token-fields)）、GPO スコープ（[第42章](42-core-group-policy.md#ch42-gpo-selection)）を前提とします。

コード署名が正しいことは、そのコードを許可する理由の1つになりますが、コードが安全であることや、脆弱性がないことまでは示しません。

さらに詳しく：[3.1 旧 SRP のアーキテクチャ](#ch50-srp-architecture)、[3.2 OS・エディション・配布方式の要件](#ch50-platform-requirements)

<a id="ch50-enforcement-points" name="ch50-enforcement-points"></a>

### 2.2 App Control と AppLocker の対象と強制点

旧 SRP に代わる現行の機能が、App Control for Business と AppLocker です。2つは同じ許可リストの仕組みに見えますが、適用する単位と強制する場所が違います。2つを併用したときに、許可の範囲がどう絞り込まれるかを[図50-3](#figure-50-application-control-01)に示します。

<a id="figure-50-application-control-01" name="figure-50-application-control-01"></a>

![図50-3 デバイス全体の強制とユーザー別制御](../images/50-application-control-01.png)

**図50-3**　デバイス全体の強制とユーザー別制御

[図50-3](#figure-50-application-control-01)が示すように、併用時は App Control が許可した範囲の中で AppLocker がさらに実行対象を絞り込みます。App Control はデバイス全体を対象とし、AppLocker はユーザーやグループ単位で評価します。どちらかの条件を満たさないコードは強制モードで阻止され、監査モードでは記録だけが残ります。App Control で許可されないコードを、AppLocker の許可規則で許可することはできません。この関係を踏まえ、デバイス全体の許可範囲を App Control で厳格に狭めつつ、共有端末のユーザーごとの差を AppLocker で細かく調整する構成が推奨です。[[2]](#ch50-ref-2)

<a id="ch50-enforcement-points-53a1359" name="ch50-enforcement-points-53a1359"></a>

#### 2.2.1 App Control for Business

App Control はデバイス全体へ適用します。カーネルモードのドライバーと、ポリシーの設定によってユーザーモードの実行ファイル、DLL、Windows Installer、対応するスクリプトホスト、パッケージアプリを制御します。強制の対象にできるファイルの種類は、ドライバー（.sys）、実行ファイル（.exe、.com）、DLL（.dll、.rll、.ocx）、Windows Installer（.msi、.mst、.msp）、スクリプト（.ps1、.vbs、.js）、パッケージアプリ（.appx）です。.bat と .cmd は対象に含まれません（[3.4節](#ch50-script-msi-control)）。[[4]](#ch50-ref-4) コード完全性の評価を基盤にするため、SRP の Safer API に協力するアプリケーションだけを制御するモデルより、OS 側の強制に重点があります。

Microsoft は App Control を MSRC のセキュリティ機能のサービス基準に従う機能として位置づけています。一方、AppLocker は、エンドユーザーが未承認アプリケーションを実行することを防ぐ用途には有用ですが、同じ基準のセキュリティ機能ではありません。したがって、両者は「同じ強さで UI だけが違う許可リスト」ではありません。[[2]](#ch50-ref-2)

App Control の規則にはコード署名、署名されたファイルの属性、ハッシュ、対応する OS でのパス、Managed Installer、Intelligent Security Graph などがあります。署名された Original Filename や製品のバージョンを使えば、発行元全体から業務で必要な範囲へ信頼を狭められます。ただし、この粒度を使えるのは、その値が実際の署名情報に含まれているファイルだけです。ファイル名を変更しても署名メタデータの内容は変わらないため、Original Filename の条件は、名前を変えたファイルにも同じように一致します。[[15]](#ch50-ref-15)

パス規則は、Windows 10 1903 以降、Windows 11、Windows Server 2022 以降の App Control で使えます。App Control のパス規則は例外を指定できず、実行時にそのパスがユーザーに書き込み可能かどうかを既定で検査して、管理者だけが書けるパスに限ります。AppLocker のパス規則は例外を指定でき、書き込み可能性の検査はしません。[[4]](#ch50-ref-4) そのため、両方で同じ文字列を使っても、同じセキュリティ判断になるとは限りません。規則オプション 18（`Disabled:Runtime FilePath Rule Protection`）[[15]](#ch50-ref-15)でこの検査を無効にすると、一般ユーザーが書き込めるパスも許可の対象にできるため、信頼境界が広がります。互換性の調整としてではなく、信頼境界を変える設定として扱ってください。Windows 10 と Windows Server 2022 以前では、MSI ファイルは常にユーザー書き込み可能と判定されるので、パス規則で MSI を許可するにはオプション 18 が必要です。Windows 11 以外では、パス規則のワイルドカードは 1 つだけで、パスの先頭か末尾に置きます。

<a id="ch50-observe-wdac-script-hosts" name="ch50-observe-wdac-script-hosts"></a>

#### 2.2.2 DeviceGuard のコード完全性状態とスクリプトホストの配置の表示

クライアント端末のカーネルモードおよびユーザーモードのコード完全性（App Control）の強制状態は `Win32_DeviceGuard` Windows Management Instrumentation（WMI）クラスで、標準スクリプトホスト（`wscript.exe`・`cscript.exe`・`mshta.exe`・`cmd.exe`）の配置パスは `Get-Command` で表示できます（スクリプト制御の仕組みは[3.4節](#ch50-script-msi-control)）。

```powershell
$dg = Get-CimInstance -ClassName Win32_DeviceGuard -Namespace root\Microsoft\Windows\DeviceGuard
[pscustomobject]@{
    UserModeCI = $dg.UsermodeCodeIntegrityPolicyEnforcementStatus
    KernelCI   = $dg.CodeIntegrityPolicyEnforcementStatus
} | Format-List
Get-Command wscript.exe,cscript.exe,mshta.exe,cmd.exe | Select-Object Name,Source | Format-Table -AutoSize
```

<a id="ch50-screen-verify-44-11" name="ch50-screen-verify-44-11"></a>

![画面50-1 Win32_DeviceGuard のコード完全性強制状態とスクリプトホストの配置](../images/captures/VERIFY-50-11.png)

**画面50-1**　Win32_DeviceGuard のコード完全性強制状態とスクリプトホストの配置

[画面50-1](#ch50-screen-verify-44-11)の `Win32_DeviceGuard` 出力では、`UserModeCI : 1`（監査モード。[4.6.1節](#ch50-screen-verify-44-03-a-section)のような UMCI 監査ポリシーが有効な端末での表示であり、未構成の初期端末では `0` が返ります）、`KernelCI : 2`（強制モード。OS 組み込みのドライバーポリシーなどによる強制）が表示されており、`0`（無効）・`1`（監査）・`2`（強制）の数値で端末全体のコード完全性状態を即座に判別できます。続く `Get-Command` の結果では `wscript.exe`・`cscript.exe`・`mshta.exe`・`cmd.exe` のすべてが `C:\WINDOWS\system32` 配下に正規の OS バイナリとして存在するため、Windows フォルダーや Microsoft 署名を広く許可するだけではこれらのホスト自体の起動は止まらず、3.4節で説明したスクリプト制御の仕組みが必要になることが確認できます。

<a id="ch50-enforcement-points-c993d4b" name="ch50-enforcement-points-c993d4b"></a>

#### 2.2.3 AppLocker

AppLocker には、実行ファイル、Windows Installer、スクリプト（.ps1、.bat、.cmd、.vbs、.js）、DLL、パッケージアプリ（.msix など）の5つの規則コレクションがあります。DLL のコレクションは、性能と互換性への影響があるため、既定では無効になっています。[[7]](#ch50-ref-7)[[8]](#ch50-ref-8) 各規則は許可または拒否、対象ユーザーまたはグループ、発行元・パス・ハッシュなどの条件を持ち、例外で条件の範囲を狭められます。管理者はコレクションごとに監査または強制のモードを管理します。AppLocker はセキュリティの修正を受けますが、新機能は加わりません。[[2]](#ch50-ref-2)

AppLocker の評価には、Application Identity サービス（`AppIDSvc`）とカーネル側の `appid.sys` が関わります。両者はユーザーモードのサービスとカーネルドライバーという別の構成要素であり、規則を強制するには Application Identity サービスが稼働している必要があります。[[16]](#ch50-ref-16)[[17]](#ch50-ref-17)

グループポリシーで配布する場合は、規則を適用する GPO の少なくとも1つで、このサービスを自動起動にします（Security Settings > System Services。[第47章のサービス](47-security-settings.md#ch47-resource-security-061256e)）。Windows 10 以降ではサービスの管理スナップインから起動種別を `Automatic` へ変更できないため、GPO などで構成します。[[16]](#ch50-ref-16) 規則を GPO で作成した後は、対象端末でサービスが動作し、意図した強制モードが実効になっているかまで確かめます。

評価のとき、EXE と DLL の実効方針はキャッシュされ、ほかの種類のコードでは SaferIdentifyLevel の呼び出しのたびに方針が読まれます。[[17]](#ch50-ref-17) Safer の経路（詳細は[3.1.1節](#ch50-srp-architecture-525b0b3)で説明します）は、AppLocker でも引き続き使われています。

規則コレクションは種類ごとに独立して評価されるため、規則のないコレクションのコードはそのまま実行が許可されます。[[8]](#ch50-ref-8) EXE コレクションに規則を置いても DLL やスクリプトには及ばないので、制御対象ごとにコレクションを構成します。Application Identity サービスと各規則コレクションの関係を[図50-4](#figure-50-application-control-08)に示します。

<a id="figure-50-application-control-08" name="figure-50-application-control-08"></a>

![図50-4 AppLocker が規則を評価する仕組み](../images/50-application-control-08.png)

**図50-4**　AppLocker が規則を評価する仕組み

[図50-4](#figure-50-application-control-08)のとおり、プログラムを実行しようとすると Application Identity サービスへ評価が要求され、サービスは5つの規則コレクションのうちコードの種類に一致するコレクションの規則を評価します。Application Identity サービスが動作していなければ規則があっても強制されず、規則が定義されていないコレクションのコードも制限されません。なお、DLL コレクションは既定では無効になっています。

実行ファイルの既定規則（Create Default Rules）は、`BUILTIN\Administrators` にはすべてを、`Everyone` には `Windows` フォルダーと `Program Files` フォルダーを許可する初期の規則であり、そのままでは高保証の業務許可リストになりません[[8]](#ch50-ref-8)（設定画面は[4.2.1節](#ch50-screen-verify-44-02-a-section)で確認できます）。

ユーザー・グループの規則は、共有端末や RDS（Remote Desktop Services。複数の利用者が同じサーバーに同時にサインインして使う仕組み）の利用者ごとに実行範囲を分ける時に有用です。一方、カーネルドライバーを AppLocker で許可リスト化することはできません。[[4]](#ch50-ref-4) 署名付きの脆弱なドライバーを悪用する攻撃は、AppLocker では防げません。この対策は、App Control、OS のドライバー保護、更新、管理者権限の分離で別に設計します。

<a id="ch50-observe-applocker-appidsvc" name="ch50-observe-applocker-appidsvc"></a>
<a id="ch50-observe-srpv2-and-appidsvc" name="ch50-observe-srpv2-and-appidsvc"></a>
<a id="ch50-observe-appidsvc-stopped-vs-applocker" name="ch50-observe-appidsvc-stopped-vs-applocker"></a>

#### 2.2.4 AppIDSvc の既定状態と SrpV2 ポリシー格納キーの表示

AppLocker の動作基盤である `AppIDSvc`（Application Identity）サービスの起動種別と状態、ポリシー格納先 `HKLM:\SOFTWARE\Policies\Microsoft\Windows\SrpV2` キー、実効規則コレクション、および `AppLocker/EXE and DLL` ログの適用履歴は、クライアント端末や未構成の[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）／サーバーで次のコマンドを実行して表示できます。

```powershell
Get-Service AppIDSvc | Format-Table Name,Status,StartType -AutoSize
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\SrpV2' -ErrorAction SilentlyContinue | Format-List
$p = Get-AppLockerPolicy -Effective
$p.RuleCollections | ForEach-Object {
    [pscustomobject]@{ Type=$_.RuleCollectionType; Enforcement=$_.EnforcementMode; Rules=$_.Count }
} | Format-Table -AutoSize
Get-WinEvent -LogName 'Microsoft-Windows-AppLocker/EXE and DLL' -MaxEvents 8 -ErrorAction SilentlyContinue |
    Select-Object TimeCreated, Id, LevelDisplayName, @{n='Summary';e={($_.Message -split "`r?`n" | Select-Object -First 1)}} |
    Format-Table -AutoSize
```

[画面50-2](#ch50-screen-verify-44-10)（クライアント端末）と[画面50-3](#ch50-screen-verify-44-17)（DC／既定サーバー）では `AppIDSvc` と `SrpV2` キーの状態を、[画面50-4a](#ch50-screen-verify-44-14)では `Microsoft-Windows-AppLocker/EXE and DLL` チャネルに記録されたポリシー適用完了イベント `8001` の履歴一覧を確認できます。

<a id="ch50-screen-verify-44-10" name="ch50-screen-verify-44-10"></a>

![画面50-2 クライアント端末の AppIDSvc 状態・SrpV2 キー・実効 AppLocker 規則の確認](../images/captures/VERIFY-50-10.png)

**画面50-2**　クライアント端末の AppIDSvc 状態・SrpV2 キー・実効 AppLocker 規則の確認

<a id="ch50-screen-verify-44-17" name="ch50-screen-verify-44-17"></a>

![画面50-3 DC（未構成サーバー）の AppIDSvc 停止状態・SrpV2 キー・実効 AppLocker 規則の確認](../images/captures/VERIFY-50-17.png)

**画面50-3**　DC（未構成サーバー）の AppIDSvc 停止状態・SrpV2 キー・実効 AppLocker 規則の確認

<a id="ch50-screen-verify-44-14" name="ch50-screen-verify-44-14"></a>

![画面50-4a イベントビューアーで見た AppLocker EXE and DLL チャネルのイベント 8001 適用履歴一覧](../images/captures/VERIFY-50-14.png)

**画面50-4a**　イベントビューアーで見た AppLocker EXE and DLL チャネルのイベント 8001 適用履歴一覧

<a id="ch50-screen-verify-44-14-prop" name="ch50-screen-verify-44-14-prop"></a>

![画面50-4b イベントビューアーで見た AppLocker イベント 8001 のプロパティ（全般タブ）](../images/captures/VERIFY-50-14-prop.png)

**画面50-4b**　イベントビューアーで見た AppLocker イベント 8001 のプロパティ（全般タブ）

イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` の両方でイベント `8001`（ポリシー適用完了）を絞り込む XPath 1.0 式は次のとおりです。［XML］タブでは、この式を `<Select>` の中に入れます（[付録A 4.3.10節](appendix-a-ntds-diagnostics.md#appA-results-xpath-filter)）。

```xml
*[System[(EventID=8001)]]
```

| 項目・状態 | `AppIDSvc` 停止・未構成（既定サーバー／DC：[画面50-3](#ch50-screen-verify-44-17)） | クライアント端末／AppLocker 適用後（[画面50-2](#ch50-screen-verify-44-10)・[画面50-4a](#ch50-screen-verify-44-14)・[画面50-4b](#ch50-screen-verify-44-14-prop)） |
|---|---|---|
| `AppIDSvc` の状態 | `StartType: Manual`、`Status: Stopped` | クライアント既定ではトリガー起動で `Manual / Running`、GPO 構成後は `Automatic / Running` |
| `SrpV2` キーと実効規則 | 空（0件） | 未構成クライアント（[画面50-2](#ch50-screen-verify-44-10)）は空（0件）。AppLocker GPO 適用後は規則コレクションが登録される |
| `EXE and DLL` ログ | 未適用時は記録なし | ポリシー適用ごとにイベント `8001`（`The AppLocker policy was applied successfully to this computer.`）が履歴として記録され、判定に応じて `8002`〜`8004` が出力される |

Windows クライアント端末ではトリガー起動条件により `StartType : Manual` のまま `Running` になっている場合がありますが、サーバーやクライアントを問わず GPO で AppLocker を確実に働かせるには、[4.4節](#ch50-audit-to-enforce-1cdf0d1)のとおり GPO の `System Services` で `AppIDSvc` を `Automatic` に構成します[[16]](#ch50-ref-16)。

<a id="ch50-observe-applocker-event-channels" name="ch50-observe-applocker-event-channels"></a>

#### 2.2.5 AppLocker の 4つの専用イベントログチャネルの表示

AppLocker の規則コレクションと App Control のスクリプト・MSI 制御（[3.4節](#ch50-script-msi-control)）に対応するログ基盤として、`Microsoft-Windows-AppLocker/*` には 4つの専用イベントログチャネルが既定で有効になっています。

イベントビューアー（`eventvwr.msc`）で `Applications and Services Logs` → `Microsoft` → `Windows` → `AppLocker`（アプリケーションとサービス ログ → Microsoft → Windows → AppLocker）を展開すると、4つのチャネルがすべて既定で有効（`IsEnabled : True`）になっています。PowerShell で各チャネルの有効状態、記録件数、最大サイズを一覧するコマンドは次のとおりです。

```powershell
Get-WinEvent -ListLog 'Microsoft-Windows-AppLocker/*' |
    Select-Object LogName, IsEnabled, RecordCount, MaximumSizeInBytes | Format-Table -AutoSize
```

<a id="ch50-screen-verify-44-19" name="ch50-screen-verify-44-19"></a>

![画面50-5 Microsoft-Windows-AppLocker/* の 4つのイベントログチャネル一覧](../images/captures/VERIFY-50-19.png)

**画面50-5**　Microsoft-Windows-AppLocker/* の 4つのイベントログチャネル一覧

| チャネル名（`Microsoft-Windows-AppLocker/` 配下） | 既定の有効状態（[画面50-5](#ch50-screen-verify-44-19)） | 主な記録対象と代表イベント ID |
|---|---|---|
| `EXE and DLL` | 有効（`True`、画面例 79件） | AppLocker のポリシー適用（`8001`）・EXE/DLL の許可（`8002`）・監査（`8003`）・阻止（`8004`）、および App Control の Managed Installer 許可（`8002`） |
| `MSI and Script` | 有効（`True`、画面例 10件） | AppLocker の MSI/スクリプト判定（`8005`〜`8007`）、および App Control のスクリプト・MSI・COM 評価（`8028`・`8029`・`8036`・`8037`・`8038`） |
| `Packaged app-Deployment` | 有効（`True`、画面例 0件） | パッケージアプリのインストール・展開時の許可／監査／阻止（`8023`〜`8025`） |
| `Packaged app-Execution` | 有効（`True`、画面例 0件） | パッケージアプリ実行時の許可／監査／阻止（`8020`〜`8022`、規則欠落時の全阻止は `8027`） |

`MSI and Script` チャネルには AppLocker だけでなく App Control のスクリプト・MSI・COM 評価イベントも出力されるため[[6]](#ch50-ref-6)、セキュリティ情報イベント管理（SIEM）への収集を設計する際は `CodeIntegrity/Operational` とあわせてこれら 4チャネルを対象に含めます。

さらに詳しく：[3.2 OS・エディション・配布方式の要件](#ch50-platform-requirements)、[3.3 基本ポリシー、補助ポリシー、信頼の拡張](#ch50-base-supplemental)、[3.4 スクリプトとインストーラーの強制点](#ch50-script-msi-control)

実機で確かめる：[4.2.1 規則を作る前の AppLocker の概要](#ch50-screen-verify-44-02-a-section)

<a id="ch50-applocker-rules" name="ch50-applocker-rules"></a>

### 2.3 AppLocker の規則の評価と合成

[2.2.3節](#ch50-enforcement-points-c993d4b)で説明した AppLocker の規則は、コレクションに規則があるかどうか、どの GPO から来たか、許可か拒否か例外かによって、実効の判定が変わります。この判定の仕組みを取り違えると、意図しないファイルや利用者まで止めたり、強制したつもりのコレクションが監査のままになったりします。

<a id="ch50-applocker-rules-90b70fa" name="ch50-applocker-rules-90b70fa"></a>

#### 2.3.1 規則の有無と強制モードの「未構成」

AppLocker の各コレクションに1つも規則がなければ、そのコレクションが扱うファイルは許可されます。一方、規則が存在するコレクションでは、対象ファイルとユーザーに一致する許可が必要となり、一致する拒否があれば実行できません。拒否規則を1件だけ追加して「その製品だけ止めた」つもりになると、必要な許可規則のないほかのファイルも暗黙に拒否されます。[[8]](#ch50-ref-8)[[9]](#ch50-ref-9)

強制モードが Not configured のコレクションでも、規則が 1件以上あれば強制（Enforce rules）として働き、優先される GPO が Audit only などを指定している場合だけそちらに従います。意図しない強制を防ぐため、Not configured のままにせず Enforce rules または Audit only を明示してください。管理コンソールは、規則が 0件のコレクションに `Enforcement not configured: Rules are enforced` と表示します。AppLocker の「未構成」は、管理用テンプレートの「未構成」（管理値なし）と異なり、規則があれば強制として扱われます[[8]](#ch50-ref-8)。

運用では Enforce rules と Audit only を明示し、規則があるか、どのコレクションか、どのモードが実効かを別々に確認します。監査用 GPO のリンクを外しても、規則がすべて無効になるとは限りません。ほかの GPO やローカル方針に規則が残り、実効モードが変わる可能性を調べます。

PE（Portable Executable。Windows の実行ファイルや DLL に共通するバイナリ形式）のファイルは、拡張子にかかわらず実行ファイルとして起動される際に EXE 規則の対象になります[[8]](#ch50-ref-8)。そのため、`.exe` 以外の名前に変えても規則を回避できません。拡張子の一覧で対象を決める旧 SRP の Designated File Types とは、この点が異なります。

EXE コレクションを強制する規則があるとき、パッケージアプリ用コレクションの規則も作らなければ、すべてのパッケージアプリが阻止されます[[8]](#ch50-ref-8)。このときのイベントが 8027 で、「No packaged apps can be executed while Exe rules are being enforced and no Packaged app rules have been configured.」というメッセージが出ます[[18]](#ch50-ref-18)。パッケージアプリ用コレクションを変更していなくても影響を受けるため、実際の OS とアプリケーションの起動・導入を試験してください。EXE の強制規則を作る際は、Packaged app の既定規則も併せて構成します。

<a id="ch50-observe-applocker-packaged-8027" name="ch50-observe-applocker-packaged-8027"></a>

#### 2.3.2 Packaged app-Execution ログのイベント 8027 と実効規則コレクションの表示

EXE 規則コレクションだけを強制して Packaged app 規則コレクションを未構成にした場合、`Microsoft-Windows-AppLocker/Packaged app-Execution` ログにイベント `8027` が記録されます。実効規則コレクションとイベントの有無は次のコマンドで並べて表示できます。イベントビューアー（`eventvwr.msc`）では `Applications and Services Logs` → `Microsoft` → `Windows` → `AppLocker` → `Packaged app-Execution`（アプリケーションとサービス ログ → Microsoft → Windows → AppLocker → Packaged app-Execution）でイベント ID `8027` をフィルターします。

```powershell
Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-AppLocker/Packaged app-Execution'; Id=8027} -MaxEvents 5 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated,Id,LevelDisplayName -AutoSize
Get-AppLockerPolicy -Effective | Select-Object -ExpandProperty RuleCollections |
    Select-Object RuleCollectionType,EnforcementMode | Format-Table -AutoSize
```

<a id="ch50-screen-verify-44-13" name="ch50-screen-verify-44-13"></a>

![画面50-6 Packaged app-Execution ログ 8027 検索と Get-AppLockerPolicy -Effective](../images/captures/VERIFY-50-13.png)

**画面50-6**　Packaged app-Execution ログ 8027 検索と Get-AppLockerPolicy -Effective

| Packaged app（Appx）規則コレクションの状態（EXE 強制中） | 標準パッケージアプリ・スタートメニューの動作 | `Packaged app-Execution` ログ |
|---|---|---|
| 未構成（規則 0件） | **すべての Packaged app が阻止される** | イベント **`8027`** が記録される |
| 既定規則を作成（署名済みパッケージアプリを許可） | 署名済みの標準アプリが正常に起動する | `8027` は出ない（許可 `8020` など） |

[画面50-6](#ch50-screen-verify-44-13)では実効規則コレクションが空であるためイベント `8027` も 0件で正常です。EXE 規則を導入した後にスタートメニューや標準パッケージアプリが起動しなくなった場合は、`Packaged app-Execution` チャネルにイベント `8027` が出ていないかと、`Appx` 規則コレクションが欠落していないかを最初に確かめてください[[8]](#ch50-ref-8)[[18]](#ch50-ref-18)。

<a id="ch50-applocker-rules-f0f2060" name="ch50-applocker-rules-f0f2060"></a>

#### 2.3.3 GPO マージとローカルマージの違い

複数の AppLocker ポリシーを合成するとき、規則は実効方針へ追加され、コレクションごとに1つの強制モードが決まります。GPO から来る複数方針では、モードの選択は GPO の優先度に従います。一方、`Set-AppLockerPolicy` の `-Merge` でローカルの方針に合成する場合、既存と追加のより制限的なモードが選ばれます。2つのマージは別の仕組みです。[[8]](#ch50-ref-8)

規則の集合とモードは別に合成されるので、優先される GPO に監査を指定しても、下位 GPO の追加規則は消えません。旧 SRP でも追加規則のマージがありましたが、SRP のユーザー・コンピューターの既定レベル合成を AppLocker へ移すことはできません。2つの GPO から実効ポリシーが組み立てられる過程を[図50-5](#figure-50-application-control-09)で比較します。

<a id="figure-50-application-control-09" name="figure-50-application-control-09"></a>

![図50-5 2つの GPO から決まる実効ポリシー](../images/50-application-control-09.png)

**図50-5**　2つの GPO から決まる実効ポリシー

[図50-5](#figure-50-application-control-09)で監査の GPO をリンク順 1 にした場合と、強制の GPO をリンク順 1 にした場合を比べると、実効ポリシーのモードには常にリンク順1（優先される側）の GPO のモードが採用されます。一方、規則自体は2つの GPO からコレクションごとに加算されるため、Exe の規則（監査 GPO の1件＋強制 GPO の既定3件）はいずれの場合も同じ4件となり、違いはモードだけに現れます。実機で確かめた結果は[4.3.1節](#ch50-screen-verify-44-08-a-section)（[画面50-12a](#ch50-screen-verify-44-08-a)〜[画面50-12d](#ch50-screen-verify-44-08-d)）で確認できます。

実機で確かめる：[4.3.1 監査の GPO が優先のときの実効ポリシーの保存](#ch50-screen-verify-44-08-a-section)

<a id="ch50-observe-set-applocker-merge-param" name="ch50-observe-set-applocker-merge-param"></a>

#### 2.3.4 Set-AppLockerPolicy のマージ関連パラメーターの表示

ローカルポリシーや AD 上の GPO に対して AppLocker 規則を書き込む `Set-AppLockerPolicy` コマンドレットのパラメーター定義と構文は、次のコマンドで表示できます。

```powershell
(Get-Command Set-AppLockerPolicy).Parameters.Keys |
    Where-Object { $_ -in 'XmlPolicy','PolicyObject','Merge','Ldap' } | Sort-Object
Get-Command Set-AppLockerPolicy -Syntax
```

<a id="ch50-screen-verify-44-15" name="ch50-screen-verify-44-15"></a>

![画面50-7 Set-AppLockerPolicy のマージ関連パラメーターと構文定義](../images/captures/VERIFY-50-15.png)

**画面50-7**　Set-AppLockerPolicy のマージ関連パラメーターと構文定義

| 項目 | 値・内容（[画面50-7](#ch50-screen-verify-44-15)） | 読み方 |
|---|---|---|
| 対象指定パラメーター | `-XmlPolicy`・`-PolicyObject`・`-Ldap`（[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）による GPO パス指定） | XML ファイルまたはポリシーオブジェクトをローカルまたは指定 GPO へ書き込む |
| マージ制御スイッチ | `-Merge`（省略可能スイッチ） | `-Merge` なしは既存規則を置換し、`-Merge` ありは既存規則へ加算統合する |
| 適用確認の安全性 | `-WhatIf`・`-Confirm` | 本番適用前の影響確認に利用できる |

`-Merge` を付けてローカルまたは指定先へ統合すると規則が置換ではなく加算され、強制モードはより制限的な側が選ばれる一方、複数の GPO がクライアント上で自動合成される場合はリンク優先度 1位の GPO の強制モードが採用されるという違いがあります[[8]](#ch50-ref-8)。

<a id="ch50-applocker-rules-cc8d17d" name="ch50-applocker-rules-cc8d17d"></a>

#### 2.3.5 許可の例外と明示的な拒否

許可規則の例外はその1つの許可規則に一致する範囲から対象を除きます。別の許可規則がその対象とユーザーを許可することはできます。一方、明示的な拒否が対象とユーザーに一致したら、別の許可を加えても拒否は覆りません。この違いは業務ユーザー全般には特定ツールを使わせず、Help Desk だけ利用させる設計に影響します[[8]](#ch50-ref-8)[[9]](#ch50-ref-9)。規則のあるコレクションで、1つのファイルが判定される順序を[図50-6](#figure-50-application-control-10)に示します。

<a id="figure-50-application-control-10" name="figure-50-application-control-10"></a>

![図50-6 AppLocker が1つのファイルを判定する順序](../images/50-application-control-10.png)

**図50-6**　AppLocker が1つのファイルを判定する順序

[図50-6](#figure-50-application-control-10)のとおり、該当するコレクションに規則が1件もなければ実行は許可されます。規則が存在する場合は、まず拒否規則に一致したコードは `Denied` と判定され、別の許可規則があっても覆りません。拒否規則に一致しなくても、どの許可規則にも一致しなければ `DeniedByDefault` です。許可規則に一致し、かつその規則の例外にも該当しない場合だけ `Allowed` になります。そのため、`Denied` は拒否規則の見直し、`DeniedByDefault` は不足している許可規則の見直しという切り分けの手がかりになります。

例として、一般利用者向けの Windows フォルダー許可規則に管理ツールの例外を設け、Help Desk 向けにそのツールの許可規則を別に作る構成を考えます[[8]](#ch50-ref-8)。同じ要件を Everyone への明示的な拒否で表すと、Help Desk も Everyone に含まれるため、後から Help Desk 許可を足しても動きません。GPO の優先順位ではこの拒否を覆せません。2つの設計と、2人の利用者に対する判定結果の違いを[図50-7](#figure-50-application-control-11)に示します。

<a id="figure-50-application-control-11" name="figure-50-application-control-11"></a>

![図50-7 Help Desk だけに許可する2つの設計](../images/50-application-control-11.png)

**図50-7**　Help Desk だけに許可する2つの設計

[図50-7](#figure-50-application-control-11)から分かるとおり、2つの設計を `Test-AppLockerPolicy` で判定すると結果が明確に分かれます。設計 X では Everyone への明示的な拒否が優先して一致するため、Help Desk の `helpdesk01` も一般利用者の `user01` もともに `Denied` になります。これに対し、設計 Y では Help Desk 向けの許可規則だけが一致するため、`helpdesk01` は `Allowed`、`user01` はどの許可規則にも一致せず `DeniedByDefault` になります。実機の出力は[4.3.2節](#ch50-screen-verify-44-09-a-section)（[画面50-13a](#ch50-screen-verify-44-09-a)〜[画面50-13c](#ch50-screen-verify-44-09-c)）で確認します。

発行元規則の Exactly、And above、And below も、互換性と保護が異なります（Exactly の生成例は[2.4.1節](#ch50-screen-verify-44-04-a-section)にあります）。Exactly は更新後に不一致になり、And above は新しいバージョンへ対応しやすい反面、将来のすべてのバージョンまで信頼する範囲になります。And below は古い脆弱なバージョンを含み得ます。ベンダーの署名だけでなく、許可する製品・ファイル・バージョンの境界をレビューします。[[8]](#ch50-ref-8)

規則を更新した後は、旧バージョンのコードがまだ許されるか、新バージョンが必要な DLL も含めて許されるかを比較します。広い発行元規則を残したまま旧バージョンを禁止したつもりになる場合、許可と拒否の実効関係を確認します。コード制御は更新していない脆弱な正規コードを自動的にすべて排除するサービスではありません。

AppLocker のパス変数は、Windows の環境変数と同じ名前に見えても、専用の既知パスを表します。`%WINDIR%`、`%SYSTEM32%`（System32 と SysWOW64）、`%OSDRIVE%`、`%PROGRAMFILES%`（2つの Program Files）、`%REMOVABLE%`、`%HOT%` があります。旧 SRP では、利用者が環境変数を変えるとパス規則を回避できましたが、AppLocker のパス変数はユーザーが変更できる一般の環境変数とは別のものです。ただし、展開先に標準ユーザーが書き込めるなら、そこに置かれたファイルがパス条件に一致するため、そのような場所のパス条件は避けます。[[8]](#ch50-ref-8)

さらに詳しく：[3.3 基本ポリシー、補助ポリシー、信頼の拡張](#ch50-base-supplemental)、[3.5 設定値・既定値・上限の一覧](#ch50-values)

実機で確かめる：[4.3.2 設計 X（Everyone への拒否）の評価](#ch50-screen-verify-44-09-a-section)

<a id="ch50-signer-rules" name="ch50-signer-rules"></a>

### 2.4 署名を使う許可リストの設計

署名に基づく信頼はコード内容の完全性と署名者の識別を利用します。コードが署名された後に変更されれば、その署名検証は失敗します。しかし、署名者が悪意あるコードに署名した場合、または正規製品が危険な機能を持つ場合、署名が正しくても許可すべきとは限りません。信頼する範囲は、発行元全体にするか、製品とファイル属性に狭めるか、バージョンまで制限するかで広さが変わります。

Microsoft の署名を広く許可すると、業務端末に不要な管理ツールやコード実行の手段まで含まれることがあります。許可されたホストへ不適切な引数を渡す問題は、EXE の署名検証だけでは解決しません。署名が正しい正規のホストが、渡された内容をそのまま実行してしまうためです。App Control でのスクリプト制御、ホストの制約、追加の AppLocker 規則、アプリケーション自身の安全性、最小権限を組み合わせます。

ハッシュ許可は許可の対象を 1 ファイルに絞れますが、更新で規則が一致しなくなりやすいです。AppLocker のハッシュは Authenticode のハッシュで、ファイルが更新されるたびに、規則を手作業で直す必要があります[[8]](#ch50-ref-8)。毎月更新されるコードをハッシュだけで管理すると、新しい版を先に配布して規則の更新が後になった場合に、業務が止まります。署名規則で安全に表現できる対象は署名を使い、未署名の固定コードなどはハッシュを利用する混合設計が現実的です。

AppLocker の発行元条件は「発行元（Publisher）\製品名（ProductName）\ファイル名（BinaryName）,バージョン」の4つの要素で構成され、署名がなければ発行元条件は作れずハッシュ規則で表すことになります[[8]](#ch50-ref-8)（実際の出力は[2.4.1節](#ch50-screen-verify-44-04-a-section)にあります）。発行元条件の4つの要素と、署名のないファイルの扱いを[図50-8](#figure-50-application-control-16)に示します。

<a id="figure-50-application-control-16" name="figure-50-application-control-16"></a>

![図50-8 発行元条件の4つの要素とハッシュ条件](../images/50-application-control-16.png)

**図50-8**　発行元条件の4つの要素とハッシュ条件

[図50-8](#figure-50-application-control-16)のとおり、デジタル署名のある `whoami.exe` は発行元・製品名・ファイル名・バージョンの4要素で発行元条件を構成でき、後ろの要素まで指定するほど信頼する範囲が狭まります。バージョンまで固定する `Exactly` を選べば、その1点だけに一致します。一方、署名のない `hello.exe` は発行元条件を作れないため、ハッシュ規則で表すことになります。

ルート証明書、コード署名証明書、TLS サーバー証明書は、それぞれ保証する対象が違います。コード制御が評価するのは、コード署名の意味とポリシーの規則です。ブラウザーが Web サイトの TLS 証明書を信頼することと、そのサイトから取得した実行ファイルが App Control で許可されることは別です。

App Control の署名ベース規則が扱える暗号方式は、鍵長 4096ビット以下の RSA 署名に限られます[[15]](#ch50-ref-15)。ECDSA などの楕円曲線暗号（ECC）による署名はサポートされず、ECC 署名だけで署名規則を作るとイベント `3089` に `VerificationError = 23` が記録されて一致しないため、社内認証局（[CA](../GLOSSARY.md#term-ca)）でコード署名証明書を発行するときは RSA（4096ビット以下）を使うか、ハッシュ規則・ファイル属性規則を併用します[[15]](#ch50-ref-15)。

署名チェーンの更新、証明書期限、ベンダーによる署名者変更、タイムスタンプ、カタログ署名などは、更新時の実行判断へ影響します。証明書を更新しても全端末で直るとは限らないので、ポリシーがどの識別条件を信頼しているか、署名がどの形で格納されているか、失敗時にどの評価結果が記録されたかを確認します。失敗時の評価結果は、[4.7.2節](#ch50-control-events-c706192)のコード完全性イベントで確認できます。失効した証明書の扱いは評価方式や規則オプションによって異なるため、使う方式ごとに確かめます。

<a id="ch50-observe-signer-rules" name="ch50-observe-signer-rules"></a>

<a id="ch50-screen-verify-44-04-a-section" name="ch50-screen-verify-44-04-a-section"></a>

#### 2.4.1 Get-AppLockerFileInformation による発行元とハッシュの表示

OS 標準の署名済みファイル（`whoami.exe`）と任意の署名なし実行ファイル（画面では試験用の `C:\Apps\hello.exe`）を対象に、`Get-AppLockerFileInformation` で `Publisher` と `Hash` を取得して `New-AppLockerPolicy -RuleType Publisher, Hash -Xml` を実行すると、署名済みファイルには発行元規則、未署名ファイルにはハッシュ規則が生成されます。

```powershell
# 2 つ目は任意の未署名実行ファイル（画面では試験用の C:\Apps\hello.exe）を指定
$info = Get-AppLockerFileInformation -Path "$env:windir\System32\whoami.exe",'C:\Apps\hello.exe'
$info | Format-List Path,Publisher,Hash
$info | New-AppLockerPolicy -RuleType Publisher,Hash -User Everyone -Xml
```

<a id="ch50-screen-verify-44-04-a" name="ch50-screen-verify-44-04-a"></a>

![画面50-8a Get-AppLockerFileInformation と New-AppLockerPolicy による発行元規則・ハッシュ規則の生成](../images/captures/VERIFY-50-04-a.png)

**画面50-8a**　Get-AppLockerFileInformation と New-AppLockerPolicy による発行元規則・ハッシュ規則の生成

| 対象ファイル | `Publisher` 欄（[画面50-8a](#ch50-screen-verify-44-04-a)） | 生成される規則種別 | 読み方 |
|---|---|---|---|
| `%SYSTEM32%\WHOAMI.EXE`（署名あり） | `O=MICROSOFT CORPORATION, ... \WHOAMI.EXE,10.0.26100.1882` | `FilePublisherRule`（`BinaryVersionRange` が `10.0.26100.1882` の 1点固定） | 署名情報（発行元・製品名・バイナリ名・バージョン）から発行元規則が生成される |
| `hello.exe`（未署名ファイル） | 空欄（SHA256 ハッシュのみ取得） | `FileHashRule`（`Type="SHA256"`） | 署名がないバイナリには発行元規則が作れず、ハッシュ規則へフォールバックする |

<a id="ch50-screen-verify-44-04-b" name="ch50-screen-verify-44-04-b"></a>

![画面50-8b 生成された発行元規則とハッシュ規則](../images/captures/VERIFY-50-04-b.png)

**画面50-8b**　生成された発行元規則とハッシュ規則

`Get-AppLockerFileInformation` で調べると、署名のある `whoami.exe` は `Path: %SYSTEM32%\WHOAMI.EXE`、`Publisher: O=MICROSOFT CORPORATION, L=REDMOND, S=WASHINGTON, C=US\MICROSOFT® WINDOWS® OPERATING SYSTEM\WHOAMI.EXE,10.0.26100.1882`（発行元・製品名・ファイル名・バージョンの 4要素）および SHA256 ハッシュを持ちます。一方、未署名の `hello.exe` は `Publisher` が空となり、ハッシュだけが返ります。[画面50-8b](#ch50-screen-verify-44-04-b)のとおり、`New-AppLockerPolicy -RuleType Publisher, Hash` を実行すると、署名のある `whoami.exe` には `FilePublisherRule`（`BinaryVersionRange` が `10.0.26100.1882` の 1点固定＝`Exactly`）、未署名の `hello.exe` には `FileHashRule`（`Type="SHA256"`・実行ファイル自身のバイト長、画面例では `SourceFileLength="3584"`）が生成されます。

発行元条件の絞り込み方（オン／オフや範囲指定）を変えると、許可される範囲と更新後の動きは次のように変わります。

| 条件の絞り込み段階 | 許可される対象の範囲 | アプリ更新・パッチ適用後の動作 |
|---|---|---|
| 発行元（Publisher）のみ（絞り込み緩い） | その発行元が署名した全製品・全バイナリを許可 | 更新後も動き続けるが、不要な管理ツールなども許可対象に入る |
| 発行元＋製品名＋ファイル名（バージョン不問：`*`） | 指定した製品・実行ファイルの全バージョンを許可 | 通常の更新に追従しやすいが、古い脆弱な版も通り得る |
| バージョンを `And above` に限定 | 指定バージョン以上のみ許可 | セキュリティ更新へ追従しつつ旧版を遮断できる |
| バージョンを `Exactly` で 1点固定（絞り込み最も厳格） | 指定した単一バージョンのみ許可 | **更新でバージョンが 1つ上がると不一致になり起動が止まる** |
| ハッシュ規則（未署名ファイル向け） | バイト内容が完全一致する単一ファイルのみ許可 | 1バイトでも更新されると一致しなくなり、規則の作り直しが必要 |

さらに詳しく：[3.3 基本ポリシー、補助ポリシー、信頼の拡張](#ch50-base-supplemental)、[第57章「Active Directory Certificate Services の仕組み」](57-certificate-services.md#ch57-chain-of-trust)

<a id="ch50-audit-to-enforce" name="ch50-audit-to-enforce"></a>

### 2.5 監査から強制への移行

実際の端末に許可リストを強制するときは、監査モードから始め、影響を見極めて適用範囲を段階的に広げます。その段階的な進め方を[図50-9](#figure-50-application-control-02)に示します。

<a id="figure-50-application-control-02" name="figure-50-application-control-02"></a>

![図50-9 監査から強制への切り替え条件](../images/50-application-control-02.png)

**図50-9**　監査から強制への切り替え条件

[図50-9](#figure-50-application-control-02)のように、許可リストの導入は棚卸し、監査、承認と狭い規則の設計を済ませたうえで、更新・復旧試験を経て限定的な強制から段階的に適用範囲を広げます。前の段階が終われば自動的に次へ進めるのではなく、監査の観測結果・業務責任者の承認・復旧試験の結果を判定条件として確認しながら強制範囲を拡大します。監査モードでも、オプション 19（.NET の Dynamic Code Security）は UMCI ポリシーのどれかが有効にしていれば、一部のバージョンの Windows と Windows Server で常に強制されます[[13]](#ch50-ref-13)。また、監査モードのポリシーは拡張属性によるキャッシュを使わないため、強制ポリシーだけの端末と性能が異なる場合があります[[13]](#ch50-ref-13)。

<a id="ch50-audit-to-enforce-6e47c78" name="ch50-audit-to-enforce-6e47c78"></a>

#### 2.5.1 端末の役割ごとに必要なコードを決める

最初に、対象端末の役割と必要なコードの集合を定義します。固定用途のサーバーでは許可範囲を狭めやすいものの、開発端末や共有端末はコード生成、プラグイン、ユーザー差が多いです。許可リストはデバイスの役割を基本単位にします。

固定用途のサーバーでは OS、役割のサービス、バックアップ、監視、更新と回復に必要なコードを基本許可にします。業務の管理ツールを部署ごとに許すより、サーバー役割と作業経路を中心に許可を設計し、常駐ドライバーの更新も試験します。

共有端末ではデバイス全体で許せるコードを App Control の基本範囲にし、部署または利用者グループごとの不要アプリケーションを AppLocker で追加制限します。ユーザー A が許可されるアプリケーションも、App Control でデバイス全体に許されていなければ実行できません。

開発端末では、コンパイラーが新しい未署名のバイナリを生成するため、固定ハッシュだけでは運用が難しいです。だからといってユーザープロファイル全体を無条件に許可すれば、生成コード以外も同じ場所から実行できます。署名、開発用途の分離、対応する管理機構、監査、対象端末の限定など、個別許可の境界を設計します。

どの役割でも、許可リストに入ることと、管理者権限が与えられることは別です。許可されたコードは通常の実行ユーザーとトークンで動作し、必要な特権がなければ失敗します。実行制御を通過しても、ファイルやネットワークなどのアクセス制御は別に評価されます。

<a id="ch50-audit-to-enforce-0ca73f5" name="ch50-audit-to-enforce-0ca73f5"></a>

#### 2.5.2 許可規則と個別の許可を作る

許可規則を作成する際は、必要なものを最も狭い安定した条件で表します。未署名の内部ツールを広いユーザーフォルダーで許可するより、署名を整備するか固定ハッシュで個別に許可するほうが境界を明確にできます。個別の許可には所有者、対象端末、用途、期限、更新時の確認方法を持たせます。

個別の許可に期限と更新責任者を定めるのは、業務上の理由がなくなった後も許可が残り、許可リストが恒久的に広がるのを防ぐためです。

<a id="ch50-audit-to-enforce-7c0747a" name="ch50-audit-to-enforce-7c0747a"></a>

#### 2.5.3 強制への移行と拡大

強制への移行前には、管理通信、ポリシー更新サービス、ログ収集、リモート保守、回復環境からの復旧が許可されているかを試します。強制ポリシーが自身の更新経路を止めると、正常な新ポリシーが用意できても端末へ到達できません。特にドライバーを制御する場合は起動不可のリスクがあるため、署名付きポリシーの回復試験を先に済ませます。最初に強制する少数の端末（強制リング）のポリシーには、起動前のメニューで1回の起動だけ強制を外せるオプション 9 と、起動に必要なドライバーが阻止されたら監査に切り替えるオプション 10 を使ってください。[[22]](#ch50-ref-22)

最後に、小さい強制リングから本番へ拡大します。障害が起きた時は、コードの署名やハッシュ、実効ポリシー ID、強制コレクション、実行主体、更新前後の時刻を照合します。サービスを無効にする、ユーザーが書き込める領域をすべて許可する、制御機構を全面解除するといった回避では、原因を消せても境界を失います。承認された最小の個別許可とポリシー更新で対処します。

さらに詳しく：[3.3 基本ポリシー、補助ポリシー、信頼の拡張](#ch50-base-supplemental)、[3.4 スクリプトとインストーラーの強制点](#ch50-script-msi-control)

実機で確かめる：[4.4 監査イベントでアプリケーションの互換性を確認する](#ch50-audit-to-enforce-1cdf0d1)、[4.7.2 コード完全性イベントの意味](#ch50-control-events-c706192)

<a id="ch50-srp-migration" name="ch50-srp-migration"></a>

### 2.6 SRP から後継への移行

SRP のハッシュは、AppLocker や App Control へそのまま移せません。SRP のハッシュは MD5または SHA-1 とファイル長の形式[[3]](#ch50-ref-3)であるのに対し、AppLocker のハッシュは Authenticode ハッシュ[[8]](#ch50-ref-8)で、実機で生成した規則は SHA-256（`Type="SHA256"`、[画面50-8b](#ch50-screen-verify-44-04-b)）だからです。旧 SRP の規則は、アルゴリズム、対象ファイルタイプ、DLL 除外、ユーザー・コンピューターの合成、ゾーン分類も後継と異なります。まず旧実効方針がどの業務要件を表しているかを読み解き、現行の強制点で同じ要件を再表現します。

移行時には、旧 SRP が実際に阻止したもの、許可していたもの、検査しなかったものを分類します。検査していなかった DLL やドライバーを新しく制御する場合は、既存の規則を置き換えるだけでなく保護範囲が広がるため、監査と業務試験の対象も広げる必要があります。

SRP の旧指定ファイルタイプにはショートカット、MMC、HTML Application、Control Panel、Windows Installer のパッチなど、見かけが単純な EXE ではないファイル形式も含まれました。[[3]](#ch50-ref-3) ただし一覧に追加したことだけで、そのデータを直接解釈する全アプリケーションの内側まで検査されるわけではありません。後継への移行ではファイルの拡張子一覧を機械的に移すより、実際の起動ホストとロードされるコードを対応付けます。

ショートカットの検査点は、旧 SRP の指定ファイルの種類に `.lnk` があるかどうかで変わります。ショートカットなどの起動経路を SRP で制限していた環境を後継へ移すときは、AppLocker の EXE コレクションだけに置き換えず、リンク先の実行ファイルと、それが読み込むコードまで検査点を対応付けます（[3.1.1節](#ch50-srp-architecture-525b0b3)）。

旧 SRP と後継を一時的に併用する場合は、どちらが実行を阻止したかを特定できるようにしてください。

SRP と AppLocker を同じ GPO に置くと Windows 7および Windows Server 2008 R2 以降では AppLocker が優先されるため、別の GPO に分けるのが推奨構成です[[20]](#ch50-ref-20)。どちらが止めたかは、SRP なら SRP のイベント（資料[[20]](#ch50-ref-20)では System ログ、Windows 10 の実機では Application ログ。[4.5.1節](#ch50-screen-verify-44-01-a-section)）、AppLocker なら AppLocker のログで見分けます。

両方に広い個別の許可を作ると、後継へ移したはずの境界が旧設定に左右されます。

旧設定は、後継の配布と強制を確かめてから撤去してください。非推奨だからといってすぐに削除すると、その環境を実際に守っている最後の規則を失うおそれがあります。

さらに詳しく：[3.1 旧 SRP のアーキテクチャ](#ch50-srp-architecture)、[3.2 OS・エディション・配布方式の要件](#ch50-platform-requirements)

実機で確かめる：[4.5 旧 SRP の設定の到達と実行時の結果を確認する](#ch50-observe-srp-architecture)

<a id="ch50-observations" name="ch50-observations"></a>

### 2.7 状態の確認に使う値とコマンド

調査では、ポリシーの読み込み、実効規則の合成結果、監査・阻止イベント、署名情報を、それぞれ別の値とコマンドで確かめます。主な値とコマンドは次のとおりです。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| RuleCollection ごとの EnforcementMode | 複数の GPO が端末上で合成された AppLocker の、コレクションごとのモードを示します。| Get-AppLockerPolicy -Effective -Xml | [2.3.3 GPO マージとローカルマージの違い](#ch50-applocker-rules-f0f2060)、[4.3.1 監査の GPO が優先のときの実効ポリシーの保存](#ch50-screen-verify-44-08-a-section) |
| 8003 と 8004 | 8003 は監査モードで記録される、強制なら阻止される実行です。8004 は強制モードで実際に阻止された実行です。2つを区別できます。| AppLocker の EXE and DLL ログ | [4.4 監査イベントでアプリケーションの互換性を確認する](#ch50-audit-to-enforce-1cdf0d1) |
| 3076／3077 と同じ ActivityID の 3089 | App Control の監査または阻止の判定と、対応する署名情報を結び付けられます。| CodeIntegrity Operational ログ | [4.7.2 コード完全性イベントの意味](#ch50-control-events-c706192)、[4.7 実行制御の観測箇所とイベントを確認する](#ch50-control-events) |
| 3099 | App Control のポリシーが読み込まれた記録です。個々の実行の成否を示すものではありません。| CodeIntegrity Operational ログ（[画面50-17c](#ch50-screen-verify-44-06-c)） | [4.7.2 コード完全性イベントの意味](#ch50-control-events-c706192)、[4.7 実行制御の観測箇所とイベントを確認する](#ch50-control-events) |

<a id="ch50-details" name="ch50-details"></a>

## 3. 詳細：アプリケーション制御を支える旧仕様・プラットフォーム要件・ポリシー合成

<a id="ch50-srp-architecture" name="ch50-srp-architecture"></a>

### 3.1 旧 SRP のアーキテクチャ

前提：[2.1 実行を制御する仕組みと配布との違い](#ch50-execution-control)、[2.6 SRP から後継への移行](#ch50-srp-migration)

SRP は非推奨ですが、既存の GPO に設定が残っていることがあります。SRP の規則は GPO からレジストリへ配られ、プログラムを実行する側が Safer を呼び出した時点で評価されます。

<a id="ch50-srp-architecture-525b0b3" name="ch50-srp-architecture-525b0b3"></a>

#### 3.1.1 ポリシー配布と実行時照会

SRP の規則は、GPO の Software Restriction Policies ノードなどで設定し、レジストリ用のポリシーとして保存します。専用の[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）はなく、通常のグループポリシーの処理で [Registry.pol](../GLOSSARY.md#term-registry-pol) から、コンピューター用の値は HKLM、ユーザー用の値は HKCU に反映されます（配布の仕組みは[第46章](46-administrative-templates.md#ch46-definition-to-feature)）。Safer は両方の設定を使います。設定が届く段階と、プログラムを実行する側が Safer の API を呼んで規則を評価する段階は別です。[[3]](#ch50-ref-3) この2つの流れの分離を[図50-10](#figure-50-application-control-03)に示します。

<a id="figure-50-application-control-03" name="figure-50-application-control-03"></a>

![図50-10 旧 SRP の設定配布と実行時の評価](../images/50-application-control-03.png)

**図50-10**　旧 SRP の設定配布と実行時の評価

[図50-10](#figure-50-application-control-03)のとおり、管理者が編集した GPO の値がグループポリシー経由で端末のレジストリへ届く段階と、プログラムを実行する側が Safer を呼び出してレジストリの規則からレベルを判定する段階は分かれています。2つの処理はレジストリを接点に交わりますが、動作する時点は異なり、SRP がすべての実行を常時監視するわけではありません。また、現行の App Control の評価経路とも別系統です。

Windows Server 2003 の SRP では、CreateProcess は PE ファイルについて、ShellExecute は「指定ファイルの種類」に登録されたファイルについて、SaferIdentifyLevel を呼び出しました。Windows Script Host、Windows Installer、Office のマクロ、DLL ローダー、COM にも SRP の評価を呼び出す経路がありました。[[3]](#ch50-ref-3) SaferIdentifyLevel は対象を識別して規則を評価し、SaferComputeTokenFromLevel などが制限された実行コンテキストに関わります。スクリプトエンジンによって評価の経路が異なるため、「指定ファイルの種類」に拡張子を加えただけでは、その言語のすべての実行経路を保護できません。

ショートカットをクリックする場合の検査も、指定ファイルの種類に `.lnk` があるかどうかで変わります。`.lnk` が一覧にあれば、`ShellExecute` が `.lnk` そのものに SRP を適用します。なければ、リンク先が `CreateProcess` で検査されます。さらに、リンク先が一覧にない `.doc` なら、適用されるのは WinWord であり、文書には適用されません。[[3]](#ch50-ref-3) このように、ショートカットそのもの、リンク先の実行ファイル、リンク先アプリケーションがさらに読み込む文書・スクリプト・DLL には異なる検査点があります。ショートカットを開くときの検査点の分岐を[図50-11](#figure-50-application-control-18)に示します。

<a id="figure-50-application-control-18" name="figure-50-application-control-18"></a>

![図50-11 ショートカットを開くときの SRP の検査点](../images/50-application-control-18.png)

**図50-11**　ショートカットを開くときの SRP の検査点

[図50-11](#figure-50-application-control-18)では、指定ファイルの種類に `.lnk` が含まれていれば `.lnk` そのものが検査され、含まれていなければリンク先が検査される分岐を示しています。リンク先が指定ファイルの種類にない `.doc` であれば、SRP が適用されるのは文書ではなく起動される WinWord です。さらに、ショートカット経由で起動したアプリケーションが後から読み込む文書・スクリプト・DLL にもそれぞれ別の検査点が存在します。

たとえば当時の Perl では、起動時に指定したスクリプトだけが検査の対象でした。[[3]](#ch50-ref-3) ［Designated File Types］（指定ファイルの種類）の設定だけでは、アプリケーションが後から読み込むデータまで検査の対象になるとは限りません。移行先を選ぶときは、制御したいコードの種類に加え、コードを読み込む機能も確認します。

SRP の設定は、HKLM または HKCU の Policies 配下にある `Safer\CodeIdentifiers` などに格納されます。主な値は次のとおりです[[3]](#ch50-ref-3)。

- `DefaultLevel`：既定のセキュリティレベル。`0x40000`（262144）が Unrestricted、`0` が Disallowed
- `TransparentEnabled`：`1` が DLL を除く、`2` が全ファイルを検査
- `PolicyScope`：`0` が全員、`1` が管理者を除く利用者に適用
- `AuthenticodeEnabled`：`0` なら証明書規則を使わない
- 個々の規則：レベルを表すサブキー（`0` が Disallowed、`262144` が Unrestricted）の下に `{GUID}` ごとのキーとして置かれ、`ItemData`（規則の対象）、`SaferFlags`（常に `0`）、`LastModified` を持つ

証明書の規則と信頼される発行元は、`…\Policies\Microsoft\SystemCertificates` 側の状態とも関係します。適用後の SRP の設定を保存する `Safer` 配下のキー（`CodeIdentifiers` など）は、[ACL](../GLOSSARY.md#term-acl) により Administrators と SYSTEM だけが変更できます[[3]](#ch50-ref-3)。

SRP が実際に動作しているかは、次の3段階を、段階ごとに別の道具で確かめます。

- (1) GPO が端末に届いたか（`gpresult`。[第45章の Logging（実績）の仕組み](45-rsop.md#ch45-rsop-logging)）
- (2) 値がレジストリにあるか（`reg query`）
- (3) 実行時にどう判断されたか（実際の起動とイベントログの記録）

SRP は非推奨であり[[1]](#ch50-ref-1)、レジストリへの到達だけでは保護が働いている前提を置かず、対象ビルドでの実際の起動まで確かめます（[4.5.1節](#ch50-screen-verify-44-01-a-section)）。

実機で確かめる：[4.5.1 GPO の到達とレジストリの SRP の値（Windows 10）](#ch50-screen-verify-44-01-a-section)

<a id="ch50-observe-srp-codeidentifiers-reg" name="ch50-observe-srp-codeidentifiers-reg"></a>

#### 3.1.2 旧 SRP（Safer\CodeIdentifiers）のレジストリ未構成状態の表示

旧 SRP を設定していないクライアント端末では、`HKLM:\SOFTWARE\Policies\Microsoft\Windows\Safer\CodeIdentifiers` キーが存在しません（移行前棚卸しの考え方は[2.6節](#ch50-srp-migration)）。次のコマンドで有無を表示できます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Safer\CodeIdentifiers' -ErrorAction SilentlyContinue |
    Select-Object DefaultLevel,PolicyScope,TransparentEnabled | Format-List
```

<a id="ch50-screen-verify-44-12" name="ch50-screen-verify-44-12"></a>

![画面50-9 Policies\Microsoft\Windows\Safer\CodeIdentifiers の照会結果](../images/captures/VERIFY-50-12.png)

**画面50-9**　Policies\Microsoft\Windows\Safer\CodeIdentifiers の照会結果

[画面50-9](#ch50-screen-verify-44-12)では何も出力されず、この端末には旧 SRP のポリシー キーが存在しないことが分かります（SRP が配布されている場合は[画面50-15a](#ch50-screen-verify-44-01-a)のように `DefaultLevel` などが表示されます）。既存環境から App Control や AppLocker へ移行する際は、このキー（HKLM および HKCU）に残存する旧設定がないかを事前に棚卸しします。

<a id="ch50-srp-architecture-20c7d19" name="ch50-srp-architecture-20c7d19"></a>

#### 3.1.3 既定レベルと追加規則

SRP の基本モデルは既定の実行レベルと、既定を置き換える追加規則からなります。Unrestricted を既定にすると、規則に一致しないソフトウェアは原則として実行でき、禁止する対象を列挙する拒否リストとなります。Disallowed を既定にすると、一致する許可規則のないソフトウェアを止める許可リストになります。

拒否リストは既知の不適切なソフトウェアを止めやすい反面、未知のコードを許します。許可リストは未知のコードを止めますが、OS、業務アプリケーション、更新、補助プログラム、スクリプト、プラグイン、保守ツールを網羅する必要があります。OS に必要な場所を許可するため、SRP の作成時には既定のレジストリパス規則が自動で作られます。現行のグループポリシー管理エディターでは、`SystemRoot` と `ProgramFilesDir` を指す2件が `262144\Paths` 配下に作られます（[4.5.1節](#ch50-screen-verify-44-01-a-section)）。Windows Server 2003 の資料[[3]](#ch50-ref-3)には4件と書かれています。それでも、業務で使うコード一式は管理者が列挙するしかありません。アプリケーションの名前だけを列挙しても、起動に必要なコード一式の許可リストにはなりません。

<a id="ch50-srp-architecture-402351e" name="ch50-srp-architecture-402351e"></a>

#### 3.1.4 規則の識別の粒度

ハッシュ規則はファイルの内容を基準にします。同じ内容なら名前や保存先が変わっても一致し、更新で内容が変われば一致しません。Windows Server 2003 の SRP では「ハッシュ値:ファイル長:アルゴリズム ID」の形式で記録され、ID 32771 は MD5 を表しました。未署名のファイルには MD5 が使われていました。[[3]](#ch50-ref-3) この形式は旧 SRP の規則を識別する手がかりであり、現在のコード制御に推奨する方式ではありません。

証明書規則はコード署名の発行元を基準にします。複数のバージョンを1つの規則で扱いやすい一方、その発行元が署名するすべてのコードを許可すると、必要のない管理ツールや古い脆弱な製品も対象になり得ます。署名の有無のほかに、発行元、製品、ファイル識別、バージョンの制約がどこまで設定できるかを後継機能でも確認します。

パス規則はローカルまたは UNC の保存先を基準にします。パスによる許可の強さは、そのパスへ誰がファイルを作成・変更できるかで決まります。一般利用者が書ける場所を許可すると、利用者または侵害されたプロセスが別のコードをそこへ置いて実行できます。単にフォルダー名が Program Files に似ていることや、隠し共有であることは保護になりません。

旧 SRP は環境変数、ワイルドカード、レジストリ参照によるパス規則を持ちました。環境変数はプロセスごとに変更され得ます。例えば、利用者は自分の環境変数を変えて、`%WINDIR%` を自分のフォルダーに向けられます。そのため、環境変数を使ったパス規則は、信頼できる固定パスの代わりになりません。レジストリ参照によるパス規則は、この回避を防ぐために使われます[[3]](#ch50-ref-3)。ただし、レジストリ参照を使っても、参照先の値やその値が指すフォルダーが利用者に書き込み可能なら安全になりません。文字列の展開、値のアクセス制御リスト（ACL）、展開後フォルダーの ACL をそれぞれ評価する必要があります。

SRP のゾーン規則は、旧 Internet Explorer のゾーン分類を使って Windows Installer パッケージを制約する仕組みでした。[[3]](#ch50-ref-3) Web から取得したすべてのコードに適用されるわけではありません。現在のブラウザーや SmartScreen、App Control の評判情報は、判断に使う情報がそれぞれ異なります。

<a id="ch50-srp-architecture-0d454fe" name="ch50-srp-architecture-0d454fe"></a>

#### 3.1.5 優先順位とポリシーのマージ

旧 SRP ではハッシュ、証明書、パス、ゾーン、既定規則の順に、より特定的な識別が評価上優先されます。パス規則同士でもより特定的なパスが優先され、同じ対象へ異なるレベルの規則が一致する場合には制限的な判断になります。[[3]](#ch50-ref-3) AppLocker や App Control は評価の仕組みが別なので、この優先順位はそのままでは当てはまりません。規則の種類と優先順位を、それぞれの注意点とあわせて[図50-12](#figure-50-application-control-07)に示します。

<a id="figure-50-application-control-07" name="figure-50-application-control-07"></a>

![図50-12 旧 SRP の規則の種類と優先順位](../images/50-application-control-07.png)

**図50-12**　旧 SRP の規則の種類と優先順位

[図50-12](#figure-50-application-control-07)が表すように、旧 SRP ではハッシュ規則がもっとも特定的で優先順位が高く、証明書、パス、ゾーンと続き、どの規則にも一致しない対象に既定レベルが適用されます。各規則が判定の基準にする情報と運用上の注意点は、[3.1.3節](#ch50-srp-architecture-20c7d19)と[3.1.4節](#ch50-srp-architecture-402351e)で解説したとおりです。

複数 GPO の SRP では、既定レベル、指定ファイルタイプ、管理者除外、DLL 検査などの設定は GPO の優先度に従い、追加規則はマージされます。ユーザーとコンピューターの方針を併用すると、既定レベルのより制限的な側、コンピューター側の指定ファイルタイプや管理者除外、どちらかで有効な DLL 検査、双方の追加規則といった旧 SRP 独自の合成が生じます。[[3]](#ch50-ref-3)

旧 SRP の合成では、最後の GPO だけを見ても実効方針は分かりません。ほかの機能は合成のしかたが違います。AppLocker は規則を加算し、強制モードは GPO の優先順位で1つに決まります（[2.3.3節](#ch50-applocker-rules-f0f2060)）。App Control は、強制中の基本ポリシーが複数あれば共通部分になります（[3.3節](#ch50-base-supplemental)）。このため、実効ポリシーは機能ごとに確認します。

<a id="ch50-srp-architecture-4735ba9" name="ch50-srp-architecture-4735ba9"></a>

#### 3.1.6 DLL、管理者、発行元の制約

旧 SRP では DLL 検査を含めるかどうかを選択でき、既定では DLL を検査しません。EXE だけを許可しても、その EXE がユーザー書き込み可能な場所から DLL をロードするなら、DLL を経由した実行が残ります。一方、DLL 検査を有効にすると、評価の回数が増えます。たとえば、DLL を20個使うプログラムが10個あると、評価は210回になります[[3]](#ch50-ref-3)。DLL 検査を増やすと、規則の網羅性、ロード回数、性能、更新時の互換性が問題になります。最高の保証が要る環境では、DLL の検査が勧められています[[3]](#ch50-ref-3)。DLL を検査しない旧既定は、現在の高保証設計には勧められません。

ローカル管理者を除外する設定（All users except local administrators、`PolicyScope` が 1）も存在しました。ただし、この除外設定と、GPO の対象から特定ユーザーを外す操作は仕組みが異なります。コンピューターの構成の GPO はコンピューターアカウントでセキュリティフィルターや WMI フィルターが評価されるため（[第42章 2.3節](42-core-group-policy.md#ch42-security-wmi-filtering)）、利用者のグループで GPO を絞って管理者だけを対象外にすることはできません。さらに、SRP のレジストリキーは Administrators が変更できるため[[3]](#ch50-ref-3)、管理者が OS やポリシーを変更できる環境では、SRP 以外の権限分離で境界を保つ必要があります。

信頼される発行元や証明書失効確認は、Authenticode の評価と起動時の接続性にも影響します。Trusted Publishers を制限すると、証明書がストアにないものは Authenticode の検証が失敗し、Windows Update の自己検証も失敗します[[3]](#ch50-ref-3)。証明書規則は[証明書失効リスト](../GLOSSARY.md#term-crl)（CRL）を確かめるので、起動が遅くなることがあります。CRL や署名チェーンが取得できない状態を「規則がない」と同一視せず、何が検査され、失効確認の結果がどう判断に影響したかを記録します。

<a id="ch50-platform-requirements" name="ch50-platform-requirements"></a>

### 3.2 OS・エディション・配布方式の要件

前提：[2.2 App Control と AppLocker の対象と強制点](#ch50-enforcement-points)

App Control のポリシーは、Windows 10/11 のすべてのクライアントエディション、Windows Server 2016 以降で作成・適用できます[[2]](#ch50-ref-2)。ただし Home では、作成用の PowerShell コマンドレットが使えないなど、ポリシーを強制できるエディションと、管理ツールを使えるエディションは一致しません（ポリシー自体は全エディションで適用されます）[[4]](#ch50-ref-4)。[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）のドメインへの参加、GPO の利用、モバイルデバイス管理（MDM）への登録は、それぞれ別のエディション・運用要件を持ちます。具体的には、GPO で配布できる App Control のポリシーは単一ポリシー形式だけで[[12]](#ch50-ref-12)、AppLocker は古いバージョンで GPO と MDM のエディション要件が異なります[[5]](#ch50-ref-5)。

App Control と AppLocker の主な機能対応は、OS のバージョンによって次のように分かれます[[2]](#ch50-ref-2)[[4]](#ch50-ref-4)[[5]](#ch50-ref-5)[[10]](#ch50-ref-10)[[14]](#ch50-ref-14)[[15]](#ch50-ref-15)[[19]](#ch50-ref-19)。Windows Server 2016 との互換性を保つポリシーと、Windows Server 2022・2025 の機能を使うポリシーは分けて作成します。Windows 10 1903 より前と Windows Server 2016・2019 は複数ポリシー形式に対応しないため[[10]](#ch50-ref-10)、これらの端末へ配るポリシーは単一ポリシー形式（`SiPolicy.p7b`）にする必要があります。

| 機能・項目 | Windows Server 2016 | Windows Server 2019 | Windows Server 2022 | Windows Server 2025 | Windows 10 / 11 クライアント |
| --- | --- | --- | --- | --- | --- |
| App Control 単一ポリシー（`SIPolicy.p7b`・GPO 配布） | 対応 | 対応 | 対応 | 対応 | 対応 |
| App Control 複数ポリシー・補助ポリシー（オプション `17`） | 非対応 | 非対応 | 対応 | 対応 | Windows 10 1903 以降・Windows 11 |
| Managed Installer・ISG・COM 許可・パッケージアプリ規則 | 非対応 | 対応 | 対応 | 対応 | Windows 10・Windows 11 |
| スクリプト強制の無効化（オプション `11`）・再起動なし更新（オプション `16`） | 非対応（`11` は使用不可） | 対応 | 対応 | 対応 | Windows 10（`11` は 1607 LTSB 除く、`16` は 1709 以降）・Windows 11 |
| App Control パス規則（実行時書き込み保護つき） | 非対応 | 非対応 | 対応 | 対応 | Windows 10 1903 以降・Windows 11 |
| `CiTool.exe` の OS 同梱 | なし | なし | なし | 同梱 | Windows 11 22H2 以降に同梱 |
| AppLocker（GPO／MDM） | 対応 | 対応 | 対応（[[4]](#ch50-ref-4) は Windows 8 以降対応、[[5]](#ch50-ref-5) の個別表には 2022・2025 の行なし） | 同左（[[4]](#ch50-ref-4) は Windows 8 以降対応、[[5]](#ch50-ref-5) の個別表には 2022・2025 の行なし） | KB5024351 適用済みの Windows 10 2004 以降と全 Windows 11 は全エディション対応 |

グループポリシーによる App Control の配布は、単一ポリシー形式（Windows 10 1903 より前のスキーマ）だけを扱います。Windows 10 1903 以降と Windows 11 には、複数ポリシー形式（`CiTool.exe` や Microsoft Intune の MDM チャネルなど）が推奨されています。[[12]](#ch50-ref-12) 設定は、Computer Configuration > Administrative Templates > System > Device Guard の「Deploy App Control for Business」で、ローカルまたは UNC のパスを指定します。クライアントでは、元のファイル名にかかわらず `SIPolicy.p7b` として置かれ、再起動で更新されます。[[12]](#ch50-ref-12) この形式は、Server 2016・2019 で動く単一ポリシー形式に当たります。[[2]](#ch50-ref-2) 現行 OS が複数ポリシーを扱えることは、旧 GPO 設定がそのまま複数ポリシーを配布できることを意味しません。Intune、Configuration Manager、対応するスクリプトや `CiTool.exe`（Windows 11 22H2 以降・Windows Server 2025 に同梱[[14]](#ch50-ref-14)）などを選ぶ際は、配布対象 OS、ポリシー形式、更新・削除の方法を含めて確認します。[[2]](#ch50-ref-2) 2つのポリシー形式と配布経路の違いを[図50-13](#figure-50-application-control-12)で比較します。

<a id="figure-50-application-control-12" name="figure-50-application-control-12"></a>

![図50-13 App Control のポリシー形式と配布の経路](../images/50-application-control-12.png)

**図50-13**　App Control のポリシー形式と配布の経路

[図50-13](#figure-50-application-control-12)に示すとおり、単一ポリシー形式と複数ポリシー形式はいずれもポリシーの XML を元にしながら、対象 OS・配布手段・端末上の配置先が異なります。グループポリシーで配布できるのは単一ポリシー形式だけであり、Windows 10 1903 より前と Windows Server 2016・2019 ではこの形式を使います。一方、複数ポリシー形式は Windows 10 1903 以降・Windows 11・Windows Server 2022 以降で使われ、`C:\Windows\System32\CodeIntegrity\CiPolicies\Active` 配下に `{PolicyId}.cip` として配置されます[[13]](#ch50-ref-13)（`ConvertFrom-CIPolicy` と `CiTool.exe` による展開は[4.6.1節](#ch50-screen-verify-44-03-a-section)で確認します）。

AppLocker は、KB5024351 を適用した Windows 10 バージョン 2004 以降と、すべての Windows 11 で、強制に特定のエディションを必要としません[[5]](#ch50-ref-5)。一方、2004 より前のバージョン（Windows Server 2019 を含む）では、GPO による配布は Enterprise と Server のエディションだけが対象で、MDM による配布は全エディションが対象になります[[5]](#ch50-ref-5)。このように GPO 配布と MDM 配布で要件が異なるため、KB5024351 によるエディション要件の緩和は、2004 より前のバージョンには及びません。

AppLocker の要件一覧[[5]](#ch50-ref-5)に挙がるバージョンは Windows 10・11、Windows Server 2019・2016・2012 R2、Windows 8.1 であり、Windows Server 2022 と 2025 の行はありません。一方、機能の比較表[[4]](#ch50-ref-4)では AppLocker の対応 OS が「Windows 8 or later」と記載されています。Windows Server で AppLocker をユーザー別制御の補助に使うときは、対象のバージョンと更新を適用した端末で、強制とイベントを確かめてください。

OS 機能の対応とライセンス契約も別です。Intune や Configuration Manager の管理機能を使う場合、それぞれのサービスと管理対象のライセンスが必要になることがあります。App Control という OS 機能が実行できることだけで、選んだ管理サービスの利用権まで付与されるわけではありません。

実機で確かめる：[4.6.1 ポリシーの XML の PolicyID と規則オプション](#ch50-screen-verify-44-03-a-section)

<a id="ch50-observe-codeintegrity-folder-files" name="ch50-observe-codeintegrity-folder-files"></a>
<a id="ch50-observe-cipolicies-active-and-sipolicy" name="ch50-observe-cipolicies-active-and-sipolicy"></a>

#### 3.2.1 System32\CodeIntegrity 配下の複数ポリシーと単一ポリシー配置の表示

App Control の配布形式の違いは、`C:\Windows\System32\CodeIntegrity` 直下、複数ポリシー形式の `CiPolicies\Active` フォルダー、および GPO 配布時の単一ポリシー形式 `SIPolicy.p7b` の配置に表れます。次のコマンドで一覧を表示できます。

```powershell
Get-ChildItem 'C:\Windows\System32\CodeIntegrity' -ErrorAction SilentlyContinue | Select-Object -First 10 Name,Length | Format-Table -AutoSize
Get-ChildItem 'C:\Windows\System32\CodeIntegrity\CiPolicies\Active' -ErrorAction SilentlyContinue | Select-Object Name,Length,LastWriteTime | Format-Table -AutoSize
Test-Path 'C:\Windows\System32\CodeIntegrity\SIPolicy.p7b'
```

<a id="ch50-screen-verify-44-16" name="ch50-screen-verify-44-16"></a>
<a id="ch50-screen-verify-44-18" name="ch50-screen-verify-44-18"></a>

![画面50-10 System32\CodeIntegrity 直下、CiPolicies\Active 配下、および SIPolicy.p7b の確認](../images/captures/VERIFY-50-18.png)

**画面50-10**　System32\CodeIntegrity 直下、CiPolicies\Active 配下、および SIPolicy.p7b の確認

| 配置先 | 確認できる内容（[画面50-10](#ch50-screen-verify-44-18)） | 読み方 |
|---|---|---|
| `C:\Windows\System32\CodeIntegrity` 直下 | `CIPolicies`・`driversipolicy.p7b`・`VbsSiPolicy.p7b` など | OS 組み込みのドライバー向けおよび仮想化ベースのセキュリティ（VBS）向けのコード完全性ファイルと、複数ポリシー用フォルダーが並ぶ |
| `C:\Windows\System32\CodeIntegrity\CiPolicies\Active` | `{PolicyId}.cip`（複数ポリシー形式。OS 標準ポリシーなどを含む） | `CiTool` や MDM で複数ポリシー形式が展開されている状態 |
| `C:\Windows\System32\CodeIntegrity\SIPolicy.p7b` | `False`（未配置）または `True`（配置済み） | GPO の `Deploy App Control for Business` による単一ポリシー配布の有無 |

GPO で配布したか、`CiTool` や MDM で複数ポリシー形式を展開したかは、この2つの配置場所の照合でおおむね判断できます。署名付きのポリシーは EFI システムパーティション（`Microsoft\Boot\CiPolicies\Active`）にも置かれ、単一ポリシー形式の GUID `{A244370E-44C9-4C06-B551-F6016E563076}` を持つ `.cip` もあるため、確定には `CiTool.exe --list-policies` の結果も使います[[12]](#ch50-ref-12)[[13]](#ch50-ref-13)。

<a id="ch50-base-supplemental" name="ch50-base-supplemental"></a>

### 3.3 基本ポリシー、補助ポリシー、信頼の拡張

前提：[2.2.1 App Control for Business](#ch50-enforcement-points-53a1359)、[2.3 AppLocker の規則の評価と合成](#ch50-applocker-rules)、[2.4 署名を使う許可リストの設計](#ch50-signer-rules)

複数ポリシーの合成のしかたは、機能ごとに異なります。旧 SRP、AppLocker、App Control の合成規則を比較すると次のとおりです。

| 機能 | 規則の合成 | 強制モード・既定の決定 |
| --- | --- | --- |
| 旧 SRP（[3.1.5節](#ch50-srp-architecture-0d454fe)） | 複数 GPO・コンピューター／ユーザーの追加規則をマージ | GPO 優先度に従い、コンピューターとユーザー併用時は既定レベルのより制限的な側 |
| AppLocker（[2.3.3節](#ch50-applocker-rules-f0f2060)） | コレクションごとに規則を加算（拒否が許可に優先、許可の例外はその許可規則のみから除外） | GPO 合成ではリンク優先度 1位の GPO のモード、`Set-AppLockerPolicy -Merge` ではより制限的なモード |
| App Control（本節） | 強制中の基本ポリシーどうしは共通部分、各基本ポリシーと紐づく補助ポリシーは和集合 | 基本ポリシーごとの監査／強制オプション（監査モードの基本だけでは実行を阻止しない） |

App Control の複数ポリシー形式（Windows 10 1903 と Windows Server 2022 以降）では、基本ポリシーと、対応する基本ポリシーの信頼範囲を広げる補助ポリシーを分けて管理できます。補助ポリシーが広げられるのは1つの基本ポリシーだけですが、1つの基本ポリシーを複数の補助ポリシーで広げることはできます。基本側で補助ポリシーを許可する設定は、規則オプション17（`Enabled:Allow Supplemental Policies`。[画面50-16a](#ch50-screen-verify-44-03-a)）です。[[10]](#ch50-ref-10)[[15]](#ch50-ref-15) 有効にできるポリシー数は、2024年4月9日以降の更新を適用した環境では上限がありません。この更新を適用していない環境と、Windows 11 21H2 では 32 です。[[10]](#ch50-ref-10) 補助ポリシーは、関連付けた基本ポリシーの許可条件と、署名・更新の規則に従います。任意の基本ポリシーに追加できるわけではありません。

このモデルは全社の基本信頼範囲と、部署・アプリケーションの追加許可を別のライフサイクルで管理するのに有用です。合成規則は強制中の複数の基本ポリシー間では共通部分、各基本ポリシーとそれに正しく関連付けられた有効な補助ポリシーの許可範囲では和集合になります。したがって、コードはすべての強制基本ポリシーの判断を満たす必要があります。その判断ごとに、基本ポリシー自身またはその基本へ関連付けられた補助ポリシーの許可を使えます。[[10]](#ch50-ref-10)

たとえば基本 A と基本 B がともに強制中で、補助 A1 が基本 A へだけ関連付けられている場合、補助 A1 が広げるのは基本 A の許可範囲だけです。各強制基本ポリシーは独立に評価されるため、補助 A1 が許可するコードでも基本 B の許可条件を満たさなければ阻止されます。一方、既存の強制基本ポリシーを維持したまま新しい基本ポリシーを監査モードで並べて検証する構成では、監査側の基本ポリシーは条件未達をイベント 3076 に記録するだけで実行は止めません[[10]](#ch50-ref-10)。この構成では、3076（監査）と3077（強制による阻止）を別々に集計します。基本ポリシーと補助ポリシーの合成を[図50-14](#figure-50-application-control-13)に示します。

<a id="figure-50-application-control-13" name="figure-50-application-control-13"></a>

![図50-14 基本ポリシーと補助ポリシーの合成](../images/50-application-control-13.png)

**図50-14**　基本ポリシーと補助ポリシーの合成

[図50-14](#figure-50-application-control-13)のとおり、複数の強制中基本ポリシーがあるとき、基本 A に関連付けた補助 A1 は基本 A の許可範囲だけを拡張し、基本 B の判断は基本 B 自身の許可だけで決まります。最終的に実行できるのは、強制中のすべての基本ポリシーの判断を満たしたコードだけです。そのため、補助 A1 で許可されたコードであっても、基本 A では許可される一方、基本 B で不許可となるため実行できません。

補助による拡張には基本側で補助を許可する設定と、署名付き基本の場合は許可された補助署名者などの条件が必要になります。関連付けのない補助ポリシーや、受け入れ条件を満たさない補助ポリシーは、許可の範囲に加わりません。基本と補助の関係、明示的な拒否、各ポリシーの監査・強制、署名と有効化状態を含めて実効動作を検証します。[[10]](#ch50-ref-10)

署名付きポリシーは更新や削除に承認された署名者を必要とする設計にできます。その代わり、誤った強制ポリシーで起動に必要なコードを止めた時、管理者がファイルを削除すれば直るとは限りません。署名付きの基本ポリシーを外すには、まず同じ PolicyId で、同じかより大きいバージョンの置き換えポリシーを作り、オプション6（`Unsigned System Integrity Policy`）を含めます。次に、元の `<UpdatePolicySigners>` の証明書で署名して配布し、再起動して UEFI の保護を解きます。この手順を踏まないと、起動に失敗します。また、配布の方法を先に止めないと、外したポリシーが再び配られます。[[21]](#ch50-ref-21) 署名者の秘密鍵管理、復旧用ポリシー、回復環境、許可された更新経路を本番展開前に試験します。

ポリシーに署名しても、ポリシーで許可したコードの内容が安全になるわけではありません。署名されたポリシーが広過ぎれば、広い信頼を改ざんしにくく固定しただけになります。ポリシーの署名は「誰がポリシーを変えられるか」を決め、許可規則は「何を許可したか」を決めるので、確認する対象が違います。このため、署名・更新権限と許可規則のレビューを別の承認として維持します。

Managed Installer（MI）は、管理されたインストーラーによって配置されたファイルを追加の信頼根拠として扱う機能で、アプリの導入を始めたプロセスの識別による規則として定義されます。MI は AppLocker の仕組みも使います。[[2]](#ch50-ref-2) MI による許可は、明示的な拒否にも明示的な許可にも一致しなかったファイルにだけ働き、明示的な拒否を覆しません。[[13]](#ch50-ref-13) MI は、インストーラーの EXE を許可する設定とは別の機能です。[GPSI](../GLOSSARY.md#term-gpsi)（グループポリシーのソフトウェアインストール。[第49章](49-software-installation.md#ch49-distribution-purpose)）で導入したファイルがすべて信頼されるわけでもありません。 どのプロセスを MI として扱うか、そのプロセスがどの入力を受け付けるか、配置後のコード変更と更新がどう追跡されるかが境界になります。

Intelligent Security Graph（ISG）を利用する信頼は、Microsoft の評判情報を使って管理負担を下げます。明示的な規則や MI で判断できなかったファイルについて、評判が安全と判断されれば実行を許可し、そのファイルに拡張属性（EA）を書きます。[[13]](#ch50-ref-13) ただし、インターネットへの到達性、キャッシュ、未知のファイル、評判の更新によって、判断が変わります。閉域のサーバーや厳密な固定許可リストの要件では、評判だけに依存できない場合があります。署名やハッシュで表せる基礎の許可は固定的ですが、評判による許可はインターネット到達性や評判の更新で変わります。このため、両者は別の層として管理します。[[2]](#ch50-ref-2)[[4]](#ch50-ref-4)

実機で確かめる：[4.6.1 ポリシーの XML の PolicyID と規則オプション](#ch50-screen-verify-44-03-a-section)、[4.7.2 コード完全性イベントの意味](#ch50-control-events-c706192)

<a id="ch50-script-msi-control" name="ch50-script-msi-control"></a>

### 3.4 スクリプトとインストーラーの強制点

前提：[2.2 App Control と AppLocker の対象と強制点](#ch50-enforcement-points)、[2.4 署名を使う許可リストの設計](#ch50-signer-rules)

スクリプトはファイルの存在だけでは実行にならず、ホスト（スクリプトを解釈するプログラム）が内容を解釈して初めて実行されます。App Control のスクリプト制御も、対応するホストとその統合に依存します。PowerShell では、許可されないスクリプトも制約された言語モード（CLM。PowerShell で使える機能を制限するモード）で実行されます。UMCI の強制ポリシーのどれかがスクリプトの強制を有効にしていれば、監査モードでも対話型の PowerShell は CLM になります。[[19]](#ch50-ref-19) PowerShell の実行ポリシーとの関係は[第48章の実行ポリシーとコードの信頼](48-scripts.md#ch48-script-trust)も参照します。ファイルの実行を許可・拒否することと、ホスト内で何を実行できるかは、別に決まります。

同じ「スクリプト」でも、機能ごとに強制点が違います。AppLocker のスクリプトコレクションと EXE コレクションは別で、スクリプトコレクションには .ps1、.vbs、.js のほか .bat、.cmd も入ります。[[8]](#ch50-ref-8) 一方、App Control は wscript と cscript を許可がなければ阻止し、MSHTA と MSXML はスクリプトの強制があれば（監査でも）すべて阻止します。cmd.exe の .bat・.cmd は直接は制御せず、バッチが実行するものを対象にします。[[19]](#ch50-ref-19) PowerShell.exe の起動を許可しても、スクリプトがすべて許可されるわけでも、すべて阻止されるわけでもありません。BAT/CMD、VBS/JS、PowerShell、別の言語処理系、Office の実行可能コンテンツを棚卸しし、それぞれにどの強制点があるかを確認します。スクリプトホストごとの強制点の違いを[図50-15](#figure-50-application-control-14)で比較します。

<a id="figure-50-application-control-14" name="figure-50-application-control-14"></a>

![図50-15 スクリプトのホストごとの強制点](../images/50-application-control-14.png)

**図50-15**　スクリプトのホストごとの強制点

[図50-15](#figure-50-application-control-14)から読み取れるように、App Control の扱いはスクリプトホストごとに大きく異なります。`wscript`・`cscript` や `MSHTA`・`MSXML` は阻止の対象になる一方、`cmd.exe` は直接は制御されずバッチが起動する先が評価対象になります。また、PowerShell の言語モードや統合されない他社のホストでは、ファイルの実行許可とは別に実行能力が制御されます。これに対し、AppLocker は `.bat` や `.cmd` も含むスクリプトコレクションを EXE コレクションとは独立して持ちます。

Windows Installer コレクションまたは App Control の MSI 制御は、インストールを許すかどうかに関係しますが、導入された EXE と DLL の将来の実行許可は別に必要です。インストーラーが成功しても製品本体が許可されていない場合、配布は完了したのに利用できない状態となります。逆に本体を許可しても、更新 MSI やサービスのカスタムアクションを許可しなければ保守ができません。

このためアプリケーションを試験する際は、初回導入、初回起動、通常起動、機能追加、自己修復、更新、削除、再起動後のサービス起動、管理ツールの起動を含めてください。EXE を一度ダブルクリックして成功しただけでは、運用の全経路を許可した試験にはなりません。

実機で確かめる：[4.7.3 スクリプトのイベントとホストの実行能力](#ch50-control-events-71465c2)

<a id="ch50-values" name="ch50-values"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.2 App Control と AppLocker の対象と強制点](#ch50-enforcement-points)、[2.3 AppLocker の規則の評価と合成](#ch50-applocker-rules)、[3.1 旧 SRP のアーキテクチャ](#ch50-srp-architecture)、[3.3 基本ポリシー、補助ポリシー、信頼の拡張](#ch50-base-supplemental)

本章で扱う主な構成ファイル、レジストリ値、オプション番号、上限、イベント ID を次の表にまとめます。[[3]](#ch50-ref-3)[[6]](#ch50-ref-6)[[8]](#ch50-ref-8)[[10]](#ch50-ref-10)[[15]](#ch50-ref-15)[[16]](#ch50-ref-16)[[18]](#ch50-ref-18)

| 項目 | 保存先・識別子 | 既定値・仕様 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| App Control 複数ポリシー配置先 | `%SystemRoot%\System32\CodeIntegrity\CiPolicies\Active\{PolicyId}.cip` | Windows 10 1903 以降・Windows 11・Windows Server 2022 以降。2024-04-09 更新以降は有効数上限なし（未更新環境および Windows 11 21H2 は最大 32件） | [3.2節](#ch50-platform-requirements)、[3.3節](#ch50-base-supplemental) | [4.6.1節](#ch50-screen-verify-44-03-a-section)、[3.2.1節](#ch50-observe-cipolicies-active-and-sipolicy) |
| App Control 単一ポリシー配置先（GPO） | `%SystemRoot%\System32\CodeIntegrity\SIPolicy.p7b` | GPO（`Deploy App Control for Business`）配布時の保存名。再起動で反映 | [3.2節](#ch50-platform-requirements) | [4.6.1節](#ch50-screen-verify-44-03-a-section)、[3.2.1節](#ch50-observe-cipolicies-active-and-sipolicy) |
| App Control 主な規則オプション | XML の `<Rules><Rule><Option>` | `0`：UMCI 有効、`3`：Audit Mode（削除で強制）、`6`：Unsigned Policy、`9`：Advanced Boot Options Menu、`10`：Boot Audit on Failure、`11`：Disabled:Script Enforcement（Server 2016 非対応）、`13`：Managed Installer、`14`：ISG、`16`：Update Policy No Reboot、`17`：Allow Supplemental Policies、`18`：Disabled:Runtime FilePath Rule Protection、`20`：Revoked Expired As Unsigned | [2.2.1節](#ch50-enforcement-points-53a1359)、[3.2節](#ch50-platform-requirements)、[3.3節](#ch50-base-supplemental) | [4.6.1節](#ch50-screen-verify-44-03-a-section)、[4.7.2節](#ch50-control-events-c706192) |
| App Control 署名規則の対応暗号 | コード署名証明書の公開鍵アルゴリズム | `RSA`（最大 4096ビット）のみ対応。ECC（ECDSA など）は非対応（`3089` の `VerificationError = 23`）[[15]](#ch50-ref-15) | [2.4節](#ch50-signer-rules) | [4.7.2節](#ch50-control-events-c706192) |
| `Win32_DeviceGuard` コード完全性状態 | `root\Microsoft\Windows\DeviceGuard` の `CodeIntegrityPolicyEnforcementStatus` / `UsermodeCodeIntegrityPolicyEnforcementStatus` | `0`：無効、`1`：Audit（監査）、`2`：Enforced（強制） | [2.2.1節](#ch50-enforcement-points-53a1359) | [2.2.2節](#ch50-observe-wdac-script-hosts) |
| AppLocker サービスと格納先 | `AppIDSvc`（`appid.sys`）、`HKLM\SOFTWARE\Policies\Microsoft\Windows\SrpV2` | 既定の起動種別は `Manual`（GPO 展開時は `System Services` で `Automatic` に構成）。DLL 規則コレクションは既定で無効 | [2.2.3節](#ch50-enforcement-points-c993d4b) | [4.2.1節](#ch50-screen-verify-44-02-a-section)、[2.2.4節](#ch50-observe-appidsvc-stopped-vs-applocker) |
| AppLocker の規則評価と合成 | `Get-AppLockerPolicy -Effective` / `Set-AppLockerPolicy -Merge` | 規則 0件のコレクションは許可。規則がある場合は拒否優先（`Denied`）＞許可（`Allowed`）＞暗黙拒否（`DeniedByDefault`）。GPO 合成は規則加算・リンク優先度 1位のモード採用、`-Merge` はより制限的なモードを採用 | [2.3節](#ch50-applocker-rules)、[3.3節](#ch50-base-supplemental) | [4.3節](#ch50-observe-applocker-rules)、[2.3.4節](#ch50-observe-set-applocker-merge-param) |
| 旧 SRP レジストリ値（非推奨） | `HKLM` / `HKCU` の `SOFTWARE\Policies\Microsoft\Windows\Safer\CodeIdentifiers` | `DefaultLevel`：`0x40000`（262144、Unrestricted）／`0`（Disallowed）。`TransparentEnabled`：`1`（DLL 除外）／`2`（DLL 含む）。`PolicyScope`：`0`（全員）／`1`（ローカル管理者除外） | [3.1.1節](#ch50-srp-architecture-525b0b3) | [4.5.1節](#ch50-screen-verify-44-01-a-section)、[3.1.2節](#ch50-observe-srp-codeidentifiers-reg) |
| App Control 主なイベント ID | `Microsoft-Windows-CodeIntegrity/Operational`・`AppLocker/MSI and Script` | `3076`（バイナリ監査）・`3077`（バイナリ阻止）・`3089`（署名情報）・`3099`（ポリシー読込）・`8028`（スクリプト／MSI 監査）・`8029`（同強制）・`8038`（スクリプト署名情報） | [3.4節](#ch50-script-msi-control) | [4.7.2節](#ch50-control-events-c706192)、[4.7.3節](#ch50-control-events-71465c2) |
| AppLocker 主なイベント ID | `Microsoft-Windows-AppLocker/*`（4チャネル） | `8002`（EXE/DLL 許可）・`8003`（EXE/DLL 監査）・`8004`（EXE/DLL 阻止）・`8027`（EXE 強制時に Packaged app 規則未構成で全阻止） | [2.3.1節](#ch50-applocker-rules-90b70fa) | [4.4節](#ch50-audit-to-enforce-1cdf0d1)、[2.3.2節](#ch50-observe-applocker-packaged-8027)、[2.2.5節](#ch50-observe-applocker-event-channels) |
| MI／ISG 成功診断イベント出力 | `HKLM\SYSTEM\CurrentControlSet\Control\CI` の `TestFlags`（`REG_DWORD`） | 既定：未設定（成功イベント `3090` 非出力）。既存値に `0x300` を論理和（`-bor`）で加えて再起動すると `3090` を記録 | [4.7.4節](#ch50-control-events-d5cb0d4) | [4.7.4節](#ch50-control-events-d5cb0d4) |

<a id="ch50-hands-on" name="ch50-hands-on"></a>

## 4. 実機で確かめる：アプリケーション制御の動作と設定による違い

<a id="ch50-ho-tools" name="ch50-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（`gpmc.msc`）、`CiTool.exe`、PowerShell の AppLocker・GroupPolicy モジュールです。旧 SRP の阻止（イベント `866`）と App Control 強制下の CLM 動作（イベント `8029`）の比較には、Windows 10 Enterprise LTSC クライアントも使います。GPO の作成・リンクには Domain Admins 相当の権限、端末での AppLocker・App Control ポリシー展開や `AppIDSvc` の設定にはローカル Administrators 権限が必要です。複数の機能にまたがる症状は、[第70章の切り分け](70-troubleshooting-diagnostics.md#ch70-layered-triage)から確認できます。

検証用オブジェクト・ファイルの作成と片付けの対応は次のとおりです。

| 試験用オブジェクト・ファイル | 種類 | 作成・使用する節 | 片付ける節 |
|---|---|---|---|
| `C:\Apps\hello.exe`、`C:\Apps\test.ps1` | 既定の許可フォルダー外に置いた未署名実行ファイル・スクリプト | 本節で作成し、[4.4節](#ch50-audit-to-enforce-1cdf0d1)・[4.5節](#ch50-observe-srp-architecture)・[4.7節](#ch50-control-events)で使用 | 本節の片付けコマンドで `C:\Apps` を削除 |
| `AD\HelpDesk`、`AD\helpdesk01`、`AD\user01`、`$env:TEMP\DesignX.xml`・`DesignY.xml` | AppLocker の拒否と例外を比較する試験アカウント・ポリシー XML | [4.3.2節](#ch50-screen-verify-44-09-a-section)（手元の既存テスト用グループ・アカウントの[セキュリティ識別子](../GLOSSARY.md#term-sid)（SID）に読み替え可） | [4.3.2節](#ch50-screen-verify-44-09-a-section)で一時 XML を削除 |
| `C:\Apps\Audit.xml` および `{PolicyID}.cip` | App Control 監査ポリシーの XML とバイナリ | [4.6.1節](#ch50-screen-verify-44-03-a-section)で `DefaultWindows_Audit.xml` から複製・変換・展開 | [4.6.1節](#ch50-screen-verify-44-03-a-section)（[4.7.2節](#ch50-control-events-c706192)確認後に `CiTool.exe --remove-policy` で除去） |
| `AppLocker-EmptyTest` | 新規 GPO の AppLocker 初期状態を確認する未リンク一時 GPO | [4.2.1節](#ch50-screen-verify-44-02-a-section) | [4.2.1節](#ch50-screen-verify-44-02-a-section)（`finally` で自動削除） |
| `C:\Temp\hello.exe` とローカル AppLocker ポリシー | 規則 0件と許可規則 1件の暗黙拒否を比較する試験用実行ファイルと一時ポリシー | [4.2.1節](#ch50-screen-verify-44-02-a-section)で作成・適用 | [4.2.1節](#ch50-screen-verify-44-02-a-section)末尾で空のポリシーへ戻し、実行ファイルを削除 |

クライアント端末で第4部の手順を始める前に、検証用の未署名実行ファイル（`C:\Apps\hello.exe`）と未署名スクリプト（`C:\Apps\test.ps1`）を作成してください。すべての確認を終えたら `C:\Apps` を削除してください。

```powershell
# クライアント端末：検証用の未署名実行ファイル（C:\Apps\hello.exe）と未署名スクリプト（C:\Apps\test.ps1）の準備
New-Item -ItemType Directory -Path 'C:\Apps' -Force | Out-Null
Add-Type -OutputAssembly 'C:\Apps\hello.exe' -OutputType ConsoleApplication `
    -TypeDefinition 'public class Program { public static void Main() { System.Console.WriteLine("Hello"); } }'
Set-Content -LiteralPath 'C:\Apps\test.ps1' -Value '$ExecutionContext.SessionState.LanguageMode; Get-Date' -Encoding utf8

# 第4部の確認をすべて終えた後の片付け
# Remove-Item -LiteralPath 'C:\Apps' -Recurse -Force -ErrorAction SilentlyContinue
```

状態を変える操作ごとの影響と戻し方は、次の表のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| App Control ポリシー（`.cip` / `SIPolicy.p7b`）の展開と強制化 | 許可規則や強制モードを変えると、未許可の業務アプリ・ドライバー・管理ツールが阻止され、署名付きポリシーでは誤設定時に起動障害を起こし得ます。| 検証端末で監査モード（オプション 3）から始め、強制に切り替えるときは起動失敗時監査（オプション 10）を併用し、現在の PolicyID を控えてください。未署名 `.cip` を外すときは、自分で展開したポリシーの PolicyID を確かめて `CiTool.exe --remove-policy {PolicyID}` を実行してください。`IsSystemPolicy` が `true` のポリシーは Windows が管理するので除きます。CiTool がない環境では `CiPolicies\Active` の該当ファイルだけを削除して再起動し、`CiTool.exe --list-policies` で確認してください[[21]](#ch50-ref-21)。|
| AppLocker GPO のリンク・優先順位変更・`AppIDSvc` 自動起動化 | 規則を作成したコレクションでは明示許可のないファイルが暗黙拒否され、EXE のみ強制すると Packaged app もイベント 8027 で止まります。| 試験用[組織単位](../GLOSSARY.md#term-ou)（OU）に限定し、切り戻し時は強制モードを `AuditOnly` に戻すか GPO リンクを解除して `gpupdate /force` を実行し、`Get-AppLockerPolicy -Effective -Xml` で実効ポリシーを確認してください。|
| 一時的な空 GPO（`AppLocker-EmptyTest`）の作成・確認・削除（[4.2.1節](#ch50-screen-verify-44-02-a-section)） | ドメインに未リンクの検証用 GPO が一時的に作成されます（OU へリンクしないため端末の動作には影響しません）。| 同節の `finally` ブロックで `Remove-GPO -Name 'AppLocker-EmptyTest'` を実行して削除し、`Get-GPO -Name 'AppLocker-EmptyTest' -ErrorAction SilentlyContinue` で残存がないことを確認してください。|
| ローカル AppLocker ポリシーへの許可規則 1件の一時適用（[4.2.1節](#ch50-screen-verify-44-02-a-section)） | Executable コレクションに `%WINDIR%\*` の許可規則を 1件だけ `Enabled` で適用した時点で、許可規則外の実行ファイルが暗黙拒否されイベント `8004` が記録されます。| 確認直後に空の XML（`<AppLockerPolicy Version="1" />`）を `Set-AppLockerPolicy -XmlPolicy` で適用し、`(Get-AppLockerPolicy -Local -Xml)`、レジストリの `SrpV2` キー不在、および `C:\Temp\hello.exe` の削除を確認してください。|

<a id="ch50-observe-enforcement-points" name="ch50-observe-enforcement-points"></a>

### 4.2 AppLocker の規則コレクションと強制モードを確認する

[AppLocker](#ch50-enforcement-points) では、ファイルの種類ごとに規則を持ちます。PowerShell と管理画面で、初期状態の規則コレクション、既定規則、強制モード、および DLL 規則コレクションの設定を別々に確かめます。

<a id="ch50-screen-verify-44-02-a-section" name="ch50-screen-verify-44-02-a-section"></a>

#### 4.2.1 規則を作る前の AppLocker の概要

前提：[2.2.3 AppLocker](#ch50-enforcement-points-c993d4b)

新規 GPO の AppLocker 初期状態を PowerShell で確認したうえで、グループポリシー管理エディター（`gpmc.msc` から対象 GPO を編集）で AppLocker のノードを開き、初期状態の規則コレクション、Create Default Rules で生成される既定規則 3件、Enforcement タブ、および Advanced タブの DLL 規則コレクション設定を確かめます。

```powershell
# 新規 GPO の AppLocker 初期状態（規則コレクション 0 件）を PowerShell で確認する例
$g = New-GPO -Name 'AppLocker-EmptyTest'
try {
    $ldap = "LDAP://CN={$($g.Id)},CN=Policies,CN=System,$((Get-ADDomain).DistinguishedName)"
    $pol = Get-AppLockerPolicy -Domain -Ldap $ldap
    "GPO=$($g.DisplayName) RuleCollections=$($pol.RuleCollections.Count)"
    $pol | Select-Object Version, RuleCollections | Format-List
} finally {
    Remove-GPO -Name 'AppLocker-EmptyTest' -ErrorAction SilentlyContinue
}

# 管理端末からGPMCを開き、対象GPOのAppLockerノードを確認する
gpmc.msc
```

<a id="ch50-screen-verify-44-02-a" name="ch50-screen-verify-44-02-a"></a>

![画面50-11a 新規 GPO に対する Get-AppLockerPolicy -Domain の初期状態（RuleCollections=0）](../images/captures/VERIFY-50-02-a.png)

**画面50-11a**　新規 GPO に対する Get-AppLockerPolicy -Domain の初期状態（RuleCollections=0）

[画面50-11a](#ch50-screen-verify-44-02-a)に示された新規 GPO の AppLocker 初期状態は次のとおりです。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| `RuleCollections` | `{}`（`0` 件） | 規則を作成する前の GPO には AppLocker の規則コレクションがまだ定義されていない |
| `Version` | `1` | AppLocker ポリシー XML のスキーマ版 |
| GPMC 上の表示 | 4コレクションが `Rules: 0`・`Enforcement not configured` | 規則を 1件でも作ると、未構成の既定では強制（`Enforce rules`）として扱われる |

<a id="ch50-screen-verify-44-02-c" name="ch50-screen-verify-44-02-c"></a>

![画面50-11b Executable Rules に作った既定規則 3件](../images/captures/VERIFY-50-02-c.png)

**画面50-11b**　Executable Rules に作った既定規則 3件

<a id="ch50-screen-verify-44-02-d" name="ch50-screen-verify-44-02-d"></a>

![画面50-11c Enforcement タブ（どのコレクションも未構成）](../images/captures/VERIFY-50-02-d.png)

**画面50-11c**　Enforcement タブ（どのコレクションも未構成）

<a id="ch50-screen-verify-44-02-e" name="ch50-screen-verify-44-02-e"></a>

![画面50-11d Advanced タブの DLL 規則コレクション](../images/captures/VERIFY-50-02-e.png)

**画面50-11d**　Advanced タブの DLL 規則コレクション

Computer Configuration > Policies > Windows Settings > Security Settings > Application Control Policies > AppLocker を開くと、Executable、Windows Installer、Script、Packaged app の 4つの規則コレクションが並びます。初期状態ではいずれも `Rules: 0`・`Enforcement not configured: Rules are enforced` と表示され、既定で無効な DLL コレクションは一覧に出ません[[7]](#ch50-ref-7)。画面の説明文にも、Application Identity サービスが動いている必要があることと、強制を構成しなければ規則は既定で強制として扱われることが示されています。Executable Rules で Create Default Rules を実行すると、[画面50-11b](#ch50-screen-verify-44-02-c)のように Allow の Path 規則が 3件（`Everyone` に対する `Program Files` と `Windows` フォルダー、`BUILTIN\Administrators` に対するすべてのファイル）作られます（初期状態では[画面50-11a](#ch50-screen-verify-44-02-a)のように `RuleCollections` は空です）[[8]](#ch50-ref-8)。

[画面50-11c](#ch50-screen-verify-44-02-d)は AppLocker プロパティの Enforcement タブで、4つのコレクションの `Configured` はいずれもオフであり、下の `Enforce rules` と `Audit only` は灰色になっています。[画面50-11d](#ch50-screen-verify-44-02-e)は Advanced タブで、「DLL rules can affect system performance」の注意書きとオフの `Enable the DLL rule collection` が表示されており、DLL 規則コレクションは明示的に有効化したときだけ評価対象になることが確認できます[[7]](#ch50-ref-7)[[8]](#ch50-ref-8)。

規則を 1件でも作るとコレクションの既定動作が許可から暗黙拒否へ切り替わる仕組み（[2.3節](#ch50-applocker-rules)）は、クライアント端末でローカルの AppLocker ポリシーを切り替えて確かめられます。規則が 0件の状態（State 1）では許可パス外の実行ファイル（`C:\Temp\hello.exe`）が正常に動作するのに対し、拒否規則を 1件も入れず `%WINDIR%\*` への許可規則だけを 1件 `Enabled` で適用した状態（State 2）では直ちに実行が阻止され、`Microsoft-Windows-AppLocker/EXE and DLL` ログにイベント `8004` が記録されます。確認後は空のポリシー XML（`<AppLockerPolicy Version="1" />`）を再適用してローカルポリシーを初期化し、試験用実行ファイルを削除して元の状態へ戻します。

```powershell
# クライアント端末（管理者 PowerShell）：AppIDSvc の初期状態確認と試験用実行ファイルの準備
Get-Service AppIDSvc | Select-Object Status, StartType
New-Item -ItemType Directory -Path 'C:\Temp' -Force | Out-Null
Copy-Item -Path "$env:WINDIR\System32\whoami.exe" -Destination 'C:\Temp\hello.exe' -Force

# State 1：Executable 規則 0 件の状態で実行
(Get-AppLockerPolicy -Local -Xml)
Get-AppLockerPolicy -Local | ForEach-Object { $_.RuleCollections.Count }
C:\Temp\hello.exe

# State 2：Everyone へ %WINDIR%\* のみを許可する Allow 規則を 1 件だけ適用（Deny 規則は 0 件）
@'
<AppLockerPolicy Version="1">
  <RuleCollection Type="Exe" EnforcementMode="Enabled">
    <FilePathRule Id="921cc481-6e17-4653-8f75-050b80acca20" Name="Allow Windows" Description="" UserOrGroupSid="S-1-1-0" Action="Allow">
      <Conditions><FilePathCondition Path="%WINDIR%\*" /></Conditions>
    </FilePathRule>
  </RuleCollection>
</AppLockerPolicy>
'@ | Set-Content -LiteralPath "$env:TEMP\allow-windir.xml" -Encoding utf8
Set-AppLockerPolicy -XmlPolicy "$env:TEMP\allow-windir.xml"

(Get-AppLockerPolicy -Local).RuleCollections |
    Select-Object @{n='Type';e={$_.RuleCollectionType}}, @{n='Enforcement';e={$_.EnforcementMode}},
                  @{n='Rules';e={$_.Count}}, @{n='PathCondition';e={$_.Conditions[0].Path}},
                  @{n='Action';e={$_.Action}} | Format-Table -AutoSize
C:\Temp\hello.exe
Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-AppLocker/EXE and DLL'; Id=8002,8003,8004}

# Restore：空のポリシー XML を適用して初期化し、試験用ファイルと一時 XML を削除
'<AppLockerPolicy Version="1" />' | Set-Content -LiteralPath "$env:TEMP\empty.xml" -Encoding utf8
Set-AppLockerPolicy -XmlPolicy "$env:TEMP\empty.xml"
Remove-Item -LiteralPath 'C:\Temp\hello.exe', "$env:TEMP\allow-windir.xml", "$env:TEMP\empty.xml" -Force -ErrorAction SilentlyContinue
(Get-AppLockerPolicy -Local -Xml)
Get-Service AppIDSvc | Select-Object Status, StartType
Test-Path 'C:\Temp\hello.exe'
Test-Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\SrpV2'
```

<a id="ch50-screen-verify-50-20" name="ch50-screen-verify-50-20"></a>

![画面50-11e 規則 0件（許可）から許可規則 1件（暗黙拒否・イベント 8004）への切り替わりと復旧](../images/captures/VERIFY-50-20.png)

**画面50-11e**　規則 0件（許可）から許可規則 1件（暗黙拒否・イベント 8004）への切り替わりと復旧

[画面50-11e](#ch50-screen-verify-50-20)は、`AppIDSvc` が稼働中（`Running / Manual`）で `SrpV2` キーが存在しない初期状態から、許可規則を 1件だけ適用したときの挙動変化と復旧結果を示しています。拒否規則が 0件でも、Executable コレクションに規則が 1件入った時点で、条件に合致しない実行ファイルは暗黙拒否で遮断されます。

| 状態 | 赤枠・画面上の出力 | 読み方 |
|---|---|---|
| `State 1`（規則 0件） | `<AppLockerPolicy Version="1" />`、`RuleCollections.Count` が `0`、`C:\Temp\hello.exe` で実行ユーザーのアカウント名を出力 | `AppIDSvc` が動いていても規則コレクションが空なら AppLocker は実行を遮断せず、既定パス外の実行ファイルがそのまま動く |
| `State 2`（許可規則 1件・拒否規則 0件） | `Type=Exe`、`Enforcement=Enabled`、`Rules=1`、`PathCondition=%WINDIR%\*`、`Action=Allow` | `%WINDIR%\*` のみを許可する規則 1件で構成され、拒否規則は含まれない |
| `State 2`（実行結果） | `Error: Program 'hello.exe' failed to run: This program is blocked by group policy. For more information, contact your system administrator.` | `%WINDIR%\*` に一致しない `C:\Temp\hello.exe` は、明示的な拒否規則がなくても暗黙拒否で即座に阻止される |
| `State 2`（イベントログ） | `Microsoft-Windows-AppLocker/EXE and DLL` に `Id=8004`、`%OSDRIVE%\TEMP\HELLO.EXE was prevented from running.` を記録 | 強制モードでの実行阻止はイベント `8004` として記録され、どの実行ファイルがどのパスで止まったかを特定できる |
| `Restore`（復旧後） | `<AppLockerPolicy Version="1" />`、`AppIDSvc = Running / Manual`、`hello.exe present: False`、`SrpV2 key present: False` | 空のポリシー適用とファイル削除により、試験前の初期状態へ戻っている |

<a id="ch50-observe-applocker-rules" name="ch50-observe-applocker-rules"></a>

### 4.3 合成後の AppLocker の規則と判定を確認する

> [!WARNING]
> この手順は試験用 OU に AppLocker の監査 GPO と強制 GPO をリンクしてリンク順を切り替えます。GPO リンク権限とクライアント端末のローカル管理者権限を使い、検証用 OU で実行したうえで、確認後は両方のリンクを解除し `gpupdate /force` で `<AppLockerPolicy Version="1" />` に戻ったことを確認してください。

[AppLocker の規則を合成](#ch50-applocker-rules)した後は、規則の一覧とコレクションの強制モードを分けて確かめます。

<a id="ch50-screen-verify-44-08-a-section" name="ch50-screen-verify-44-08-a-section"></a>

#### 4.3.1 監査の GPO が優先のときの実効ポリシーの保存

前提：[2.3.3 GPO マージとローカルマージの違い](#ch50-applocker-rules-f0f2060)

監査モードの GPO と強制モードの GPO のリンク順を入れ替えて `gpupdate /force` を実行し、対象端末で合成された実効ポリシーを XML として確認します（GPO リンクを伴うため試験用 OU に限定し、確認後は両方のリンクを外して `<AppLockerPolicy Version="1" />` に戻ったことを確認してください）。

```powershell
# 1回目（監査GPOがリンク順1）：クライアント端末の管理者PowerShellで実効XMLを保存
gpupdate /force
Get-AppLockerPolicy -Effective -Xml | Set-Content -LiteralPath "$env:TEMP\effective1.xml" -Encoding utf8

# 2回目（GPMCで強制GPOをリンク順1へ入れ替えた後）：実効XMLを保存して強制モードと規則を比較
gpupdate /force
Get-AppLockerPolicy -Effective -Xml | Set-Content -LiteralPath "$env:TEMP\effective2.xml" -Encoding utf8
foreach ($f in 'effective1','effective2') {
    "== $f"
    ([xml](Get-Content -LiteralPath "$env:TEMP\$f.xml")).AppLockerPolicy.RuleCollection | ForEach-Object {
        '{0} EnforcementMode={1}' -f $_.Type, $_.EnforcementMode
        @($_.FilePathRule) + @($_.FilePublisherRule) | Where-Object { $null -ne $_ } |
            ForEach-Object { "  $($_.LocalName)  $($_.Name)" }
    }
}

# 確認後：両方のGPOリンクを解除してgpupdate /forceを実行し、初期状態への復帰を確認して一時XMLを削除
Get-AppLockerPolicy -Effective -Xml
gpresult /r /scope computer
Remove-Item -LiteralPath "$env:TEMP\effective1.xml","$env:TEMP\effective2.xml" -Force -ErrorAction SilentlyContinue
```

<a id="ch50-screen-verify-44-08-a" name="ch50-screen-verify-44-08-a"></a>

![画面50-12a 監査の GPO が優先のときの実効ポリシーの保存](../images/captures/VERIFY-50-08-a.png)

**画面50-12a**　監査の GPO が優先のときの実効ポリシーの保存

<a id="ch50-screen-verify-44-08-b" name="ch50-screen-verify-44-08-b"></a>

![画面50-12b リンク順を入れ替えた前後の比較](../images/captures/VERIFY-50-08-b.png)

**画面50-12b**　リンク順を入れ替えた前後の比較

<a id="ch50-screen-verify-44-08-c" name="ch50-screen-verify-44-08-c"></a>

![画面50-12c Exe コレクションの強制モードだけを抜き出した結果](../images/captures/VERIFY-50-08-c.png)

**画面50-12c**　Exe コレクションの強制モードだけを抜き出した結果

<a id="ch50-screen-verify-44-08-d" name="ch50-screen-verify-44-08-d"></a>

![画面50-12d 両方のリンクを外した後](../images/captures/VERIFY-50-08-d.png)

**画面50-12d**　両方のリンクを外した後

クライアントの OU に、監査の GPO（Executable rules が Audit only、試験用フォルダー全体を Everyone に許可するパス規則 1件）と、強制の GPO（Enforce rules、Executable の既定規則 3件と Packaged app の既定規則 1件）の2つをリンクします。監査の GPO をリンク順 1 にして `gpupdate /force` を実行し、`Get-AppLockerPolicy -Effective -Xml` の出力を保存した結果が[画面50-12a](#ch50-screen-verify-44-08-a)（1,884バイト）です。リンク順を入れ替えて比べると（[画面50-12b](#ch50-screen-verify-44-08-b)・[画面50-12c](#ch50-screen-verify-44-08-c)）、`Exe` の `EnforcementMode` は1回目が `AuditOnly`、2回目が `Enabled`（Enforce rules）に変わり、`Appx` はどちらも `NotConfigured` です。一方、`Exe` の `FilePathRule` はどちらも同じ4件（既定規則3件と試験用フォルダーの許可規則1件）になっています（`Appx` コレクションの既定規則は `<FilePathRule>` ではなく発行元条件の `<FilePublisherRule>` を持つため、[画面50-12b](#ch50-screen-verify-44-08-b)のように `FilePathRule` プロパティだけを参照すると規則名は表示されません[[8]](#ch50-ref-8)）。

両方の GPO のリンクを外して `gpupdate /force` を実行した後の[画面50-12d](#ch50-screen-verify-44-08-d)では、実効ポリシーが `<AppLockerPolicy Version="1" />` に戻り、`gpresult` の Applied Group Policy Objects は `Default Domain Policy` だけになります。[画面50-12a](#ch50-screen-verify-44-08-a)〜[画面50-12c](#ch50-screen-verify-44-08-c)から、強制モードはリンク順 1 の GPO のものが採用され、規則は両方の GPO のものが加算されることが確認できます。

<a id="ch50-screen-verify-44-09-a-section" name="ch50-screen-verify-44-09-a-section"></a>

#### 4.3.2 設計 X（Everyone への拒否）の評価

未リンクのポリシー XML に対して `Test-AppLockerPolicy` を実行し、`Everyone` への明示的な拒否を使った設計 X と、許可規則の例外を使った設計 Y の判定差を端末へ適用せずに比べます（[2.3.5節](#ch50-applocker-rules-cc8d17d)）。事前に評価用の XML を `$env:TEMP` に書き出し、比較後は一時 XML を削除します（手元の環境で `HelpDesk` グループ・`AD\helpdesk01`・`AD\user01` がない場合は、既存のテスト用グループとアカウントに置き換えて実行します）。

```powershell
# 評価用グループ（HelpDesk）の SID を取得し、DesignX.xml / DesignY.xml を生成
$hdSid = (Get-ADGroup 'HelpDesk').SID.Value
@"
<AppLockerPolicy Version="1">
  <RuleCollection Type="Exe" EnforcementMode="Enabled">
    <FilePathRule Id="$(New-Guid)" Name="Allow Windows (Everyone)" Description="" UserOrGroupSid="S-1-1-0" Action="Allow">
      <Conditions><FilePathCondition Path="%WINDIR%\*" /></Conditions>
    </FilePathRule>
    <FilePathRule Id="$(New-Guid)" Name="Deny whoami.exe (Everyone)" Description="" UserOrGroupSid="S-1-1-0" Action="Deny">
      <Conditions><FilePathCondition Path="%WINDIR%\System32\whoami.exe" /></Conditions>
    </FilePathRule>
    <FilePathRule Id="$(New-Guid)" Name="Allow whoami.exe (HelpDesk)" Description="" UserOrGroupSid="$hdSid" Action="Allow">
      <Conditions><FilePathCondition Path="%WINDIR%\System32\whoami.exe" /></Conditions>
    </FilePathRule>
  </RuleCollection>
</AppLockerPolicy>
"@ | Set-Content -LiteralPath "$env:TEMP\DesignX.xml" -Encoding utf8

@"
<AppLockerPolicy Version="1">
  <RuleCollection Type="Exe" EnforcementMode="Enabled">
    <FilePathRule Id="$(New-Guid)" Name="Allow Windows except whoami (Everyone)" Description="" UserOrGroupSid="S-1-1-0" Action="Allow">
      <Conditions><FilePathCondition Path="%WINDIR%\*" /></Conditions>
      <Exceptions><FilePathCondition Path="%WINDIR%\System32\whoami.exe" /></Exceptions>
    </FilePathRule>
    <FilePathRule Id="$(New-Guid)" Name="Allow whoami.exe (HelpDesk)" Description="" UserOrGroupSid="$hdSid" Action="Allow">
      <Conditions><FilePathCondition Path="%WINDIR%\System32\whoami.exe" /></Conditions>
    </FilePathRule>
  </RuleCollection>
</AppLockerPolicy>
"@ | Set-Content -LiteralPath "$env:TEMP\DesignY.xml" -Encoding utf8

try {
    Test-AppLockerPolicy -XmlPolicy "$env:TEMP\DesignX.xml" -Path 'C:\Windows\System32\whoami.exe' -User 'AD\helpdesk01'
    Test-AppLockerPolicy -XmlPolicy "$env:TEMP\DesignX.xml" -Path 'C:\Windows\System32\whoami.exe' -User 'AD\user01'
    Test-AppLockerPolicy -XmlPolicy "$env:TEMP\DesignY.xml" -Path 'C:\Windows\System32\whoami.exe' -User 'AD\helpdesk01'
    Test-AppLockerPolicy -XmlPolicy "$env:TEMP\DesignY.xml" -Path 'C:\Windows\System32\whoami.exe' -User 'AD\user01'
} finally {
    Remove-Item -LiteralPath "$env:TEMP\DesignX.xml","$env:TEMP\DesignY.xml" -Force -ErrorAction SilentlyContinue
}
```

<a id="ch50-screen-verify-44-09-a" name="ch50-screen-verify-44-09-a"></a>

![画面50-13a 設計 X（Everyone への拒否）の評価](../images/captures/VERIFY-50-09-a.png)

**画面50-13a**　設計 X（Everyone への拒否）の評価

<a id="ch50-screen-verify-44-09-b" name="ch50-screen-verify-44-09-b"></a>

![画面50-13b 設計 Y（許可規則の例外）の評価](../images/captures/VERIFY-50-09-b.png)

**画面50-13b**　設計 Y（許可規則の例外）の評価

<a id="ch50-screen-verify-44-09-c" name="ch50-screen-verify-44-09-c"></a>

![画面50-13c 2つの設計の規則の XML](../images/captures/VERIFY-50-09-c.png)

**画面50-13c**　2つの設計の規則の XML

`Test-AppLockerPolicy` に `C:\Windows\System32\whoami.exe` と利用者（グループ `HelpDesk` のメンバーであるアカウントと、メンバーでない一般ユーザー）を指定して評価すると、[画面50-13a](#ch50-screen-verify-44-09-a)と[画面50-13b](#ch50-screen-verify-44-09-b)のようになります。[画面50-13a](#ch50-screen-verify-44-09-a)の設計 X（`%WINDIR%\*` を Everyone に許可、`whoami.exe` を Everyone に拒否、`whoami.exe` を HelpDesk に許可）では、どちらのアカウントも `PolicyDecision : Denied`・`MatchingRule : Deny whoami.exe (Everyone)` となり、HelpDesk への許可は拒否を覆しません。[画面50-13b](#ch50-screen-verify-44-09-b)の設計 Y（Deny 規則を除き、`%WINDIR%\*` の許可に例外 `%WINDIR%\System32\whoami.exe` を付け、HelpDesk への許可を残す）では、HelpDesk メンバーは `Allowed`（`MatchingRule : Allow whoami.exe (HelpDesk)`）、一般ユーザーは `DeniedByDefault`（`MatchingRule` は空）になります。

[画面50-13c](#ch50-screen-verify-44-09-c)は2つの設計の規則の XML で、設計 X は `FilePathRule` が3つ、設計 Y は2つで1つ目の `%WINDIR%\*` の許可に `<Exceptions>` が入っています。`Denied`（拒否規則に一致）と `DeniedByDefault`（どの許可規則にも不一致）では対処が異なるため、`MatchingRule` と併せて確認します。

<a id="ch50-audit-to-enforce-1cdf0d1" name="ch50-audit-to-enforce-1cdf0d1"></a>

### 4.4 監査イベントでアプリケーションの互換性を確認する

> [!WARNING]
> この手順は AppLocker の強制モードを `Audit only` と `Enforce rules` で切り替えます。GPO 編集権限と検証用 OU を使い、確認後は `Audit only` に戻すかリンクを解除して元へ戻してください。

前提：[2.5 監査から強制への移行](#ch50-audit-to-enforce)

監査ポリシーを検証用の代表端末へ適用し、強制モードへ切り替える前後で一般ユーザーによる未許可アプリの起動結果と、イベントビューアーの `Microsoft-Windows-AppLocker/EXE and DLL` ログにあるイベント `8003`・`8004` を照合します（GPO 変更を伴うため試験用 OU に限定し、確認後は `AuditOnly` に戻すかリンクを解除してください）。監査イベントに出たコードを審査せずにすべて許可規則へ変換すると未承認ツールも取り込むため、業務上の必要性を確かめてから規則化します。

イベントビューアー（`eventvwr.msc`）を開き、左ペインで `Applications and Services Logs` → `Microsoft` → `Windows` → `AppLocker` → `EXE and DLL`（アプリケーションとサービス ログ → Microsoft → Windows → AppLocker → EXE and DLL）を選びます。右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に `8003, 8004` を指定すると、監査時の警告（`8003`）と強制時のエラー（`8004`）を時系列で対比できます。

```powershell
whoami
Get-Service -Name AppIDSvc | Format-List Name, Status, StartType
& 'C:\Apps\hello.exe'
Start-Process -FilePath 'C:\Apps\hello.exe' -Wait
```

<a id="ch50-screen-verify-44-05-a" name="ch50-screen-verify-44-05-a"></a>

![画面50-14a Audit only での実行（実行できる）](../images/captures/VERIFY-50-05-a.png)

**画面50-14a**　Audit only での実行（実行できる）

<a id="ch50-screen-verify-44-05-b" name="ch50-screen-verify-44-05-b"></a>

![画面50-14b Enforce rules での実行（阻止される）](../images/captures/VERIFY-50-05-b.png)

**画面50-14b**　Enforce rules での実行（阻止される）

<a id="ch50-screen-verify-44-05-d" name="ch50-screen-verify-44-05-d"></a>

![画面50-14c イベントビューアーで見た AppLocker EXE and DLL ログ（監査イベント 8003 のプロパティ）](../images/captures/VERIFY-50-05-d.png)

**画面50-14c**　イベントビューアーで見た AppLocker EXE and DLL ログ（監査イベント 8003 のプロパティ）

[画面50-14c](#ch50-screen-verify-44-05-d)の監査イベント `8003`（画面では既定規則外の `%OSDRIVE%\PROGRAMDATA\...` 配下で動いた Defender コンポーネントが記録されている例）と、強制切替後に未許可バイナリを実行した際のイベント `8004` の内容を整理すると、次のようになります。

| イベント ID | ログ名 / ソース | レベル | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `8003` | `Microsoft-Windows-AppLocker/EXE and DLL` / `AppLocker` | `Warning` | `<ファイルパス> was allowed to run but would have been prevented from running if the AppLocker policy were enforced.`（[画面50-14c](#ch50-screen-verify-44-05-d)では `ProgramData` 配下の `DEFENDERAIPLATFORMHOST.EXE`） | **監査モード**：実行は許可しつつ、強制なら阻止される対象（バックグラウンドの常駐プロセスを含む）を一覧化できる |
| `8004` | `Microsoft-Windows-AppLocker/EXE and DLL` / `AppLocker` | `Error` | `%OSDRIVE%\APPS\HELLO.EXE was prevented from running.` | **強制モード**：未許可バイナリの実行が実際に遮断された記録 |

<a id="ch50-screen-verify-44-05-e" name="ch50-screen-verify-44-05-e"></a>

![画面50-14d イベント ID ごとの件数](../images/captures/VERIFY-50-05-e.png)

**画面50-14d**　イベント ID ごとの件数

クライアントの OU にリンクした AppLocker の GPO で、Application Identity サービスを自動起動にし（[[16]](#ch50-ref-16)、[第47章のサービス](47-security-settings.md#ch47-resource-security-061256e)）、Executable rules に[画面50-11b](#ch50-screen-verify-44-02-c)と同じ既定規則を入れ、強制モードを `Audit only` → `Enforce rules` → `Audit only` の順に切り替えながら、既定規則外のフォルダーに置いた `hello.exe` を一般ユーザーで実行すると、動作とログは次のように変わります。

| AppLocker 強制モード | 再起動の要否 | 未許可アプリ（`hello.exe`）の起動結果 | `EXE and DLL` ログのイベント |
|---|---|---|---|
| `Audit only`（監査モード） | 不要（`gpupdate /force` で反映） | **実行できる**（[画面50-14a](#ch50-screen-verify-44-05-a)） | **`8003`**（`Warning`）が記録される |
| `Enforce rules`（強制モード） | 不要（`gpupdate /force` で即切替） | **阻止される**（`This program is blocked by group policy.`、[画面50-14b](#ch50-screen-verify-44-05-b)） | **`8004`**（`Error`）が記録される |
| `Audit only` へ戻す（切り戻し） | 不要（`gpupdate /force` で復帰） | 再び **実行できる** | 再び **`8003`**（`Warning`）へ戻る |

[画面50-14d](#ch50-screen-verify-44-05-e)の集計（`8003` が 4件、`8004` が 4件）のとおり、17:00:37 の直接実行 1回に対して `8004` が 3件出ているため、イベント件数が試行回数と 1対1 になるとは限らない点にも注意します。監査と強制それぞれで記録されるイベントの対応を[図50-16](#figure-50-application-control-15)で比較します。

<a id="figure-50-application-control-15" name="figure-50-application-control-15"></a>

![図50-16 監査と強制で記録されるイベント](../images/50-application-control-15.png)

**図50-16**　監査と強制で記録されるイベント

[図50-16](#figure-50-application-control-15)のとおり、監査モードではコード自体は実行されたうえで AppLocker が 8003、App Control が 3076 を記録します。一方、強制モードでは実行が阻止され、AppLocker が 8004、App Control が 3077 を記録します。3076 と 3077 をまとめてブロック件数として集計すると、監査中の保護状況を実際より強く見積もってしまいます（[4.7.2節](#ch50-control-events-c706192)）。

観測対象には月次更新、再起動、バックアップ、監視、障害対応、季節業務、オフライン状態、証明書更新を含めます。監査期間が短いと、その期間に動かなかったコードはイベントに現れません。業務一覧と運用手順から代表的な経路を選び、意図的に実行してください。

<a id="ch50-observe-srp-architecture" name="ch50-observe-srp-architecture"></a>

### 4.5 旧 SRP の設定の到達と実行時の結果を確認する

> [!WARNING]
> この手順は非推奨の旧 SRP GPO を試験用 OU へリンクして再起動します。検証用 OU に限定して実施し、確認後は GPO のリンクを解除して元に戻してください。

[旧 SRP](#ch50-srp-architecture) は、GPO が選ばれ、レジストリに値が届いても、実行時に規則どおり判断されるとは限りません。Windows 10 LTSC（ビルド 19044）と Windows 11 Enterprise 26H2（ビルド 26300）に同じ GPO を適用した次の例で、この違いが現れます。

<a id="ch50-screen-verify-44-01-a-section" name="ch50-screen-verify-44-01-a-section"></a>

#### 4.5.1 GPO の到達とレジストリの SRP の値（Windows 10）

前提：[3.1.1 ポリシー配布と実行時照会](#ch50-srp-architecture-525b0b3)、[3.1.3 既定レベルと追加規則](#ch50-srp-architecture-20c7d19)

対象端末で、(1) コンピューター側の GPO 適用結果、(2) 実際に届いた SRP のレジストリ値、(3) 禁止対象ファイルの起動結果と Application ログのイベント 866 を順に確認します（GPO のリンクを伴う変更操作は試験用 OU に限定し、確認後はリンクを解除します）。

```powershell
gpresult /r /scope computer
reg query HKLM\SOFTWARE\Policies\Microsoft\Windows\Safer\CodeIdentifiers /s
whoami
& 'C:\Apps\hello.exe'
cmd.exe /c 'C:\Apps\hello.exe'
Get-WinEvent -FilterHashtable @{
    LogName      = 'Application'
    ProviderName = 'Microsoft-Windows-SoftwareRestrictionPolicies'
    Id           = 866
} -MaxEvents 5 | Format-List TimeCreated,Id,Message
```

<a id="ch50-screen-verify-44-01-a" name="ch50-screen-verify-44-01-a"></a>

![画面50-15a GPO の到達とレジストリの SRP の値（Windows 10）](../images/captures/VERIFY-50-01-a.png)

**画面50-15a**　GPO の到達とレジストリの SRP の値（Windows 10）

<a id="ch50-screen-verify-44-01-b" name="ch50-screen-verify-44-01-b"></a>

![画面50-15b Windows 10 では hello.exe が阻止され、イベント 866 が記録される](../images/captures/VERIFY-50-01-b.png)

**画面50-15b**　Windows 10 では hello.exe が阻止され、イベント 866 が記録される

<a id="ch50-screen-verify-44-01-b-ev" name="ch50-screen-verify-44-01-b-ev"></a>

![画面50-15c イベントビューアーで見た SRP 阻止イベント 866 のプロパティ（全般タブ）](../images/captures/VERIFY-50-01-b-ev.png)

**画面50-15c**　イベントビューアーで見た SRP 阻止イベント 866 のプロパティ（全般タブ）

<a id="ch50-screen-verify-44-01-c" name="ch50-screen-verify-44-01-c"></a>

![画面50-15d 同じ規則を受けた Windows 11 ビルド 26300 では hello.exe が実行される](../images/captures/VERIFY-50-01-c.png)

**画面50-15d**　同じ規則を受けた Windows 11 ビルド 26300 では hello.exe が実行される

SRP の例として、既定のセキュリティレベルを Unrestricted のまま、`C:\Apps\hello.exe` を Disallowed にするパス規則を1つ置いた GPO（`Workstation Software Restriction`）を、クライアントの OU にリンクして再起動します。この GPO を受けたクライアントは、長期サービスチャネル（Long-Term Servicing Channel、LTSC）である Windows 10 Enterprise LTSC ビルド 19044 です。Windows 10 の一般向けのエディションは 2025年10月にサポートが終了しており、有償の拡張セキュリティ更新プログラム（ESU）の対象だけが更新を受けます。LTSC は別のサポート期間で更新されます。

このクライアントで、`gpresult /r /scope computer` と `reg query HKLM\SOFTWARE\Policies\Microsoft\Windows\Safer\CodeIdentifiers /s` を実行すると、[画面50-15a](#ch50-screen-verify-44-01-a)のようになります。1段階目の「GPO が端末に届いたか」は、Applied Group Policy Objects に `Workstation Software Restriction` が並ぶことで確認できます。

2段階目の「値がレジストリにあるか」は、`CodeIdentifiers` 直下の `DefaultLevel` が `0x40000`、`TransparentEnabled` が `0x1`、`PolicyScope` が `0x0` で、サブキー `0\Paths\{GUID}` の下に `C:\Apps\hello.exe` を値とする `ItemData` があることでわかります（既定は許可、DLL は対象外、管理者を含む全員が対象で、`hello.exe` だけを止める拒否リストです）。なお `262144\Paths` にある2件（`SystemRoot` と `ProgramFilesDir`）は、現行のグループポリシー管理エディターが SRP 作成時に既定で置く許可パス規則です（Windows Server 2003 の資料[[3]](#ch50-ref-3)にある4件とは作成数が異なります）。

3段階目の「実行時にどう判断されたか」を同じ Windows 10（ビルド 19044）で確かめると、[画面50-15b](#ch50-screen-verify-44-01-b)のように、直接起動も `cmd /c` 経由も「This program is blocked by group policy.」となって実行されません。Application ログには、ソース `Microsoft-Windows-SoftwareRestrictionPolicies` のイベント 866（規則のグローバル一意識別子（GUID）と対象パスを含む）が記録されます（[画面50-15c](#ch50-screen-verify-44-01-b-ev)）。イベントビューアーの XML フィルターおよび `Get-WinEvent -FilterXPath` で使える XPath 1.0 式は次のとおりです。

```xml
*[System[Provider[@Name='Microsoft-Windows-SoftwareRestrictionPolicies'] and (EventID=866)]]
```

資料[[20]](#ch50-ref-20)では System ログのソース「Software Restriction Policy」と説明されていますが、Windows 10 Enterprise LTSC ビルド 19044 では Application ログに記録されます。一方、同じ GPO を受けた Windows 11 Enterprise 26H2（ビルド 26300）のクライアントでは、[画面50-15d](#ch50-screen-verify-44-01-c)のとおり、`reg query` の値は[画面50-15a](#ch50-screen-verify-44-01-a)と同一であるにもかかわらず、`hello.exe` は直接も `cmd /c` 経由もそのまま実行され、SRP のイベントは0件となっています。三段階の確認と2つの OS ビルドでの結果の違いを[図50-17](#figure-50-application-control-06)で比較します。

<a id="figure-50-application-control-06" name="figure-50-application-control-06"></a>

![図50-17 SRP の確認の三段階と OS ごとの結果](../images/50-application-control-06.png)

**図50-17**　SRP の確認の三段階と OS ごとの結果

[図50-17](#figure-50-application-control-06)で同じ GPO を受け取った Windows 10（LTSC ビルド 19044）と Windows 11 Enterprise 26H2（ビルド 26300）を三段階で比べると、GPO の到達とレジストリ値までは両者で同じですが、三段階目の実行時に違いが現れます。

> **資料と実機の違い**
>
> SRP の資料は、SRP が Windows 10 バージョン 1803 から非推奨になったと書いていますが、新しい Windows で規則が適用されなくなるとは書いていません[[1]](#ch50-ref-1)。Windows 11 Enterprise 26H2（ビルド 26300）では、GPO とレジストリ値が Windows 10 と同じでも、`Disallowed` のパス規則が実行時に適用されず、イベント 866 も記録されません。Windows 10 LTSC（ビルド 19044）では、同じ規則が実行を阻止し、資料の説明と一致します。

Windows 11 で実行を制御するには、App Control for Business か AppLocker を使います。SRP を残している環境では、レジストリ値の到達だけで判断せず、対象のビルドでの実行結果まで確かめてください。

| SRP 規則の状態と対象 OS | レジストリ（`Safer\CodeIdentifiers`） | `hello.exe` の起動結果 | `Application` ログ（イベント `866`） |
|---|---|---|---|
| 適用前（OFF：未構成） | キーなし | 実行できる | 0件 |
| 適用後（ON：Windows 10 LTSC 19044） | `DefaultLevel = 0x40000`・`0\Paths` に規則あり | **阻止される**（直接・`cmd /c` とも失敗） | `866` が記録される |
| 適用後（ON：Windows 11 ビルド 26300） | 同上（同一の値が到達） | **実行される（阻止されない）** | 0件（このビルドでは記録されず、実行も阻止されない） |

<a id="ch50-observe-platform-requirements" name="ch50-observe-platform-requirements"></a>

### 4.6 App Control のポリシーの配布先と有効状態を確認する

> [!WARNING]
> この手順は検証端末へ App Control 監査ポリシー（`.cip`）を展開します。ローカル管理者権限を使い、検証端末で実施したうえで、確認後は `CiTool.exe --remove-policy` でポリシーと一時ファイルを削除して元に戻してください。

配布されたポリシーが端末に読み込まれていることと、強制モードで働いていることは別です。読み込みの状態は有効なポリシー一覧で、強制か監査かはポリシーの規則オプションで確かめます（[3.2節](#ch50-platform-requirements)）。

<a id="ch50-screen-verify-44-03-a-section" name="ch50-screen-verify-44-03-a-section"></a>

#### 4.6.1 ポリシーの XML の PolicyID と規則オプション

前提：[3.2 OS・エディション・配布方式の要件](#ch50-platform-requirements)

Windows 付属のひな型 `DefaultWindows_Audit.xml` を `C:\Apps\Audit.xml` へ複製して `PolicyID` を再採番し、規則オプションを確認します。次に `ConvertFrom-CIPolicy` で `.cip` バイナリに変換して `CiTool.exe --update-policy` で展開し、有効なポリシー一覧と GPO 側の設定画面を照合します。監査モードのポリシー展開も端末のコード完全性構成を変更するため検証端末で実施し、確認後は `CiTool.exe --remove-policy {PolicyID} -json` で削除してください。

```powershell
New-Item -ItemType Directory -Path 'C:\Apps' -Force | Out-Null
Copy-Item 'C:\Windows\schemas\CodeIntegrity\ExamplePolicies\DefaultWindows_Audit.xml' 'C:\Apps\Audit.xml' -Force
Set-CIPolicyIdInfo -FilePath 'C:\Apps\Audit.xml' -PolicyName 'Example Audit Policy' -ResetPolicyID
Set-RuleOption -FilePath 'C:\Apps\Audit.xml' -Option 6 # Enabled:Unsigned System Integrity Policy
Select-String -Path 'C:\Apps\Audit.xml' -Pattern 'PolicyID>|BasePolicyID>|Option>'
[xml]$p = Get-Content 'C:\Apps\Audit.xml'
$cip = "C:\Apps\$($p.SiPolicy.PolicyID).cip"
ConvertFrom-CIPolicy -XmlFilePath 'C:\Apps\Audit.xml' -BinaryFilePath $cip
CiTool.exe --update-policy $cip -json
(CiTool.exe --list-policies -json | ConvertFrom-Json).Policies |
    Select-Object PolicyID, FriendlyName, IsEnforced | Format-Table -AutoSize
```

確認を終えたら（[4.7.2節](#ch50-control-events-c706192)の監査イベント確認も続けて行う場合はその終了後に）、展開した監査ポリシーと一時ファイルを削除して元へ戻してください。

```powershell
# 確認後のポリシー除去と一時ファイル削除
[xml]$p = Get-Content 'C:\Apps\Audit.xml'
CiTool.exe --remove-policy $p.SiPolicy.PolicyID -json
Remove-Item -LiteralPath 'C:\Apps\Audit.xml', "C:\Apps\$($p.SiPolicy.PolicyID).cip" -Force -ErrorAction SilentlyContinue
```

<a id="ch50-screen-verify-44-03-a" name="ch50-screen-verify-44-03-a"></a>

![画面50-16a ポリシーの XML の PolicyID と規則オプション](../images/captures/VERIFY-50-03-a.png)

**画面50-16a**　ポリシーの XML の PolicyID と規則オプション

<a id="ch50-screen-verify-44-03-b" name="ch50-screen-verify-44-03-b"></a>

![画面50-16b バイナリへの変換、CiTool での展開（-json）と、ポリシーの一覧](../images/captures/VERIFY-50-03-b.png)

**画面50-16b**　バイナリへの変換、CiTool での展開（-json）と、ポリシーの一覧

<a id="ch50-screen-verify-44-03-f" name="ch50-screen-verify-44-03-f"></a>

![画面50-16c Device Guard の下の 2つの設定](../images/captures/VERIFY-50-03-f.png)

**画面50-16c**　Device Guard の下の 2つの設定

<a id="ch50-screen-verify-44-03-g" name="ch50-screen-verify-44-03-g"></a>

![画面50-16d Deploy App Control for Business のダイアログ](../images/captures/VERIFY-50-03-g.png)

**画面50-16d**　Deploy App Control for Business のダイアログ

[画面50-16a](#ch50-screen-verify-44-03-a)では、`<PolicyID>` と `<BasePolicyID>` が同じ `{B01717AB-340C-4616-B072-B4554518463E}` となっており、自分自身を基本とする基本ポリシーであることが確認できます。`<Option>` には `Enabled:Unsigned System Integrity Policy`（未署名で展開可能）、`Enabled:Audit Mode`（監査モード）、`Enabled:UMCI`（ユーザーモードの実行ファイル・スクリプトも対象）、`Enabled:Update Policy No Reboot`（再起動不要で更新反映）、`Enabled:Allow Supplemental Policies`（補助ポリシーによる拡張を許可）などが含まれます[[15]](#ch50-ref-15)。

[画面50-16b](#ch50-screen-verify-44-03-b)では、`ConvertFrom-CIPolicy` で `{B01717AB-...}.cip`（2,748バイト）を生成し、`CiTool.exe --update-policy ... -json` で展開すると `{"OperationResult":0}` が返り、キー入力待ちにならず即座に有効化されます。続く `CiTool.exe --list-policies -json` の一覧では、OS 標準ポリシーと並んで `Example Audit Policy`（`b01717ab-...`）が `IsEnforced : True`（有効に読み込まれた状態。監査か強制かはポリシー内部の `Audit Mode` オプションに従います）として表示され、`C:\Windows\System32\CodeIntegrity\CiPolicies\Active` に `.cip` ファイルが配置されます[[13]](#ch50-ref-13)[[14]](#ch50-ref-14)。一方、[画面50-16c](#ch50-screen-verify-44-03-f)と[画面50-16d](#ch50-screen-verify-44-03-g)のグループポリシー管理エディター（Administrative Templates > System > Device Guard > Deploy App Control for Business）では、入力欄が `Code Integrity Policy file path:` の1つだけであり、GPO 配布は単一ポリシー形式（`SIPolicy.p7b`）に限られることが確認できます[[12]](#ch50-ref-12)。

<a id="ch50-control-events" name="ch50-control-events"></a>

### 4.7 実行制御の観測箇所とイベントを確認する

[2.5節](#ch50-audit-to-enforce)の監査と強制の結果は、機能とコードの種類ごとに別のログに記録されます。障害を調べるときは、どのログのどのイベントを見るかを先に決めます。

<a id="ch50-control-events-f2652ce" name="ch50-control-events-f2652ce"></a>

#### 4.7.1 観測点と障害の分類

App Control では CodeIntegrity - Operational ログが、ポリシーの有効化と、実行ファイル・DLL・ドライバーのコード完全性判断を観測する主要経路です。AppLocker には EXE and DLL、MSI and Script、Packaged app-Deployment、Packaged app-Execution の4つのログがあり、コード種別に応じて調べます。App Control で制御したスクリプト、MSI、COM のイベントは AppLocker - MSI and Script ログに記録されます（[4.7.3節](#ch50-control-events-71465c2)）。MI による許可の 8002 は、AppLocker - EXE and DLL ログに出ます（[4.7.4節](#ch50-control-events-d5cb0d4)）。このため、どのログを見るかは製品名だけでは決まりません。[[6]](#ch50-ref-6) ログごとの主なイベント ID の振り分けを[図50-18](#figure-50-application-control-17)に示します。

<a id="figure-50-application-control-17" name="figure-50-application-control-17"></a>

![図50-18 ログごとの主なイベント ID](../images/50-application-control-17.png)

**図50-18**　ログごとの主なイベント ID

[図50-18](#figure-50-application-control-17)のとおり、主なイベントは `CodeIntegrity - Operational` と、AppLocker の `EXE and DLL`・`MSI and Script` の3つのログに記録されます。AppLocker のログは全部で4つあり、残りの2つはパッケージアプリ用です。App Control のイベントであっても一部は AppLocker の2つのログに出力されます。たとえば AppLocker - EXE and DLL ログには AppLocker 自身の 8003・8004だけでなく App Control 由来のイベントも入り、AppLocker - MSI and Script ログにも App Control の関連イベントが記録されます。また、3089 と 8038 は署名情報を示すイベントであり、同じ ActivityID を持つ 3076・3077 や 8028・8029 と組にして確認します。

GPO 適用結果は配布経路の確認に使います。実行を止めた原因の確認には、実際の実効方針と実行イベントが必要です。「GPO 適用済みなのに起動できる」場合は、次の原因を調べます。

- 監査モードである
- 対象コレクションに規則がない
- サービスが動いていない
- 対象外の経路（スクリプトホスト、COM、`rundll32` など）で実行された
- 規則が広すぎる
- トークンに `SANDBOX_INERT` が付いたプロセスのため、AppLocker の規則が評価されない（[第37章のトークンの論理構造](37-access-tokens.md#ch37-token-fields)）
- 後継機能と旧 SRP を取り違えている（[2.6節](#ch50-srp-migration)、[[20]](#ch50-ref-20)）

「更新後に起動できない」は、ハッシュ変更、署名者変更、バージョンの制約、DLL 追加、インストーラー変更、プラグイン増加のどれで判断が変わったかを確認します。インストールが失敗したのか、導入後の実行が阻止されたのか、ユーザー権限の問題なのかも切り分けます。同じユーザー操作でも、原因の強制点は異なります。

「管理者では動くが標準ユーザーでは動かない」場合は、AppLocker の対象グループの差だけでなく、ファイル ACL、アプリケーションの権限要求、ユーザーアカウント制御（UAC）、SRP の管理者除外なども候補になります。実行主体とポリシーのスコープを揃えて比較します。管理者の手動試験だけでは、業務ユーザーで動く証明になりません。

コードのハッシュや署名情報、フルパス、親プロセス、引数、ユーザー SID、端末の役割を記録すると、同じ表示名でも別ファイルであることを見分けられます。`Test-AppLockerPolicy` を使えば、利用者を指定して AppLocker の判定を、端末に適用せずに評価できます（[4.3.2節](#ch50-screen-verify-44-09-a-section)）。ログ自体にも内部パスや利用者情報が含まれるため、収集範囲、保存期間、閲覧者を限定します。対象端末で観測に使う 5つのチャネルが有効かどうかは、次のコマンドで一覧できます。

```powershell
Get-WinEvent -ListLog 'Microsoft-Windows-CodeIntegrity/Operational','Microsoft-Windows-AppLocker/*' |
    Select-Object LogName, IsEnabled, RecordCount | Format-Table -AutoSize
```

<a id="ch50-control-events-c706192" name="ch50-control-events-c706192"></a>

#### 4.7.2 コード完全性イベントの意味

App Control の主要な監査イベントは CodeIntegrity Operational の 3076 で、強制なら阻止されたファイルが監査のため実行されたことを示します。3077 は強制で実際に阻止されたことを示します。2つを同じ「ブロック件数」として集計すると、監査中の保護を実際より強く報告します。[[6]](#ch50-ref-6)

3089 は署名ごとに 1件出るので、複数署名のファイルでは、同じ実行に対して 3089 が複数並びます。3089 の件数は、阻止された回数ではありません。未署名のファイルでは通常 `TotalSignatureCount` が `0` の 3089 が 1件記録されますが[[6]](#ch50-ref-6)、Windows 11 Enterprise 26H2（ビルド 26300）では詳細タブの `TotalSignatureCount` が `1` になる場合があります。そのため、件数の欄だけで署名の有無を判断せず、`SignatureType`、`PublisherName`、`VerificationError`[[11]](#ch50-ref-11)などの欄と合わせて確認します。3089 は、イベントの System 部分にある `Correlation ActivityID` によって、3076 や 3077 のイベントと対応させます[[6]](#ch50-ref-6)。

3033 は、多くの場合、失効した署名や、Lifetime Signing EKU（拡張キー使用法の1つ）を持つ署名の期限切れに関係し、App Control のポリシーがない状態でも出ることがあります。App Control が原因の場合は、3077 と一緒に出ます。Code Integrity Guard（CIG）でビルドされたコードが、要件を満たさないコードを読み込むときにも出ます。3033だけを見て GPO の許可規則が不足したと断定せず、関連する 3077 と実効ポリシーを確認します。[[6]](#ch50-ref-6)

期限切れの署名のうち、App Control が阻止するのは、Lifetime Signing EKU を持つ署名だけです[[6]](#ch50-ref-6)。対処は、規則オプション20（Revoked Expired As Unsigned。失効した署名や、Lifetime Signing EKU 付きで期限切れの署名を未署名として扱う）[[15]](#ch50-ref-15)と、その証明書に頼らない規則です。コード署名の検証は、タイムスタンプ、信頼条件、失効を含み、TLS サーバー証明書の期限だけで決まるものではありません。

3099 はポリシーが読み込まれたことを示し、ポリシーの設定を確認する材料になります。更新や再読み取りには、3095（再起動が必要）、3096（すでに最新）、3097（更新できない）、3100（有効化に失敗）、3101・3102（更新の開始・終了）、3103（無視）、3105（更新を試みている）などの別のイベントがあります。[[6]](#ch50-ref-6) 配布ファイルが端末にあっても、活動中のポリシーが更新されたとは限りません。

イベントビューアー（`eventvwr.msc`）で `Applications and Services Logs` → `Microsoft` → `Windows` → `CodeIntegrity` → `Operational`（アプリケーションとサービス ログ → Microsoft → Windows → CodeIntegrity → Operational）を開き、右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に `3076, 3077, 3089, 3099` を指定すると、監査の判定（`3076`）、強制の阻止（`3077`）、署名情報（`3089`）、ポリシー読み込み（`3099`）を一覧できます。イベント詳細の `Details`（詳細）タブ（XML ビュー）にある `Correlation ActivityID` を照合すると、`3076`・`3077` と対応する `3089` を正確に結び付けられます。

```powershell
$ciEvents = Get-WinEvent -FilterHashtable @{
    LogName = 'Microsoft-Windows-CodeIntegrity/Operational'
    Id      = 3076, 3077, 3089, 3099
} -MaxEvents 50 -ErrorAction SilentlyContinue
$target = $ciEvents | Where-Object { $_.Id -in 3076, 3077 } | Select-Object -First 1
if ($target) {
    $ciEvents | Where-Object { $_.ActivityId -eq $target.ActivityId } | ForEach-Object {
        $xml = [xml]$_.ToXml()
        $data = @{}
        foreach ($d in $xml.Event.EventData.Data) { $data[$d.Name] = $d.'#text' }
        [pscustomobject]@{
            TimeCreated       = $_.TimeCreated
            Id                = $_.Id
            ActivityId        = $_.ActivityId
            FileOrPolicy      = if ($data['File Name']) { $data['File Name'] } else { $data['PolicyID'] }
            SignatureType     = $data['SignatureType']
            PublisherName     = $data['PublisherName']
            VerificationError = $data['VerificationError']
        }
    } | Format-List
}
```

<a id="ch50-screen-verify-44-06-a" name="ch50-screen-verify-44-06-a"></a>

![画面50-17a イベントビューアーで見た CodeIntegrity/Operational ログ（監査イベント 3076）](../images/captures/VERIFY-50-06-a.png)

**画面50-17a**　イベントビューアーで見た CodeIntegrity/Operational ログ（監査イベント 3076）

<a id="ch50-screen-verify-44-06-e" name="ch50-screen-verify-44-06-e"></a>
<a id="ch50-screen-verify-44-06-b" name="ch50-screen-verify-44-06-b"></a>

![画面50-17b イベントビューアーで見た CodeIntegrity/Operational ログ（署名情報イベント 3089 の「全般」タブ）](../images/captures/VERIFY-50-06-b.png)

**画面50-17b**　イベントビューアーで見た CodeIntegrity/Operational ログ（署名情報イベント 3089 の「全般」タブ）

<a id="ch50-screen-verify-44-06-c" name="ch50-screen-verify-44-06-c"></a>

![画面50-17c イベントビューアーで見た CodeIntegrity/Operational ログ（ポリシー読み込み 3099）](../images/captures/VERIFY-50-06-c.png)

**画面50-17c**　イベントビューアーで見た CodeIntegrity/Operational ログ（ポリシー読み込み 3099）

[画面50-17a](#ch50-screen-verify-44-06-a)〜[画面50-17c](#ch50-screen-verify-44-06-c)に記録された主なイベントを整理すると、次のようになります。

| イベント ID | ログ名 / ソース | レベル | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `3076` | `Microsoft-Windows-CodeIntegrity/Operational` / `CodeIntegrity` | `Information` | 対象プロセスと読み込みファイル、`Policy ID`、「監査ポリシーのため許可した」旨の記録 | **監査モード**：強制に切り替えたら阻止される実行ファイル・DLL の候補 |
| `3089` | 同上 | `Information` | `Signature information for another event. Match using the Correlation Id.`（詳細タブに `SignatureType`・`PublisherName`・`VerificationError`） | 同じ `ActivityID` の `3076`・`3077` に対する署名情報（未署名なら `SignatureType = 0`・`PublisherName = Unknown`） |
| `3099` | 同上 | `Information` | `Refreshed and activated Code Integrity policy {PolicyID} ... Status 0x0` | 対象ポリシーがエラーなく読み込まれたこと（有効化されたポリシーごとに 1件ずつ記録） |

[4.6.1節](#ch50-screen-verify-44-03-a-section)の手順で監査ポリシーを有効にしたクライアントでは、[画面50-17a](#ch50-screen-verify-44-06-a)のように `3076` の本文に親プロセス・ファイルパス・`Policy ID`・監査により許可された旨が記録されます。ポリシー名はイベント本文に出ないため、[画面50-16b](#ch50-screen-verify-44-03-b)の `CiTool.exe --list-policies` と突き合わせます。対応する[画面50-17b](#ch50-screen-verify-44-06-b)の `3089` は、「全般」タブに `Signature information for another event. Match using the Correlation Id.` とだけ表示されるため、「詳細」タブの XML ビューを開いて `SignatureType`・`PublisherName`・`VerificationError` を確認します。未署名ファイルがポリシー不一致になった場合は `SignatureType = 0`・`PublisherName = Unknown`・`VerificationError = 21` になります[[11]](#ch50-ref-11)。[画面50-17c](#ch50-screen-verify-44-06-c)の `3099` は有効化されたポリシーごとに記録され、監査モード中は阻止が起きないため `3077` は記録されません。

<a id="ch50-screen-verify-44-06-f" name="ch50-screen-verify-44-06-f"></a>
<a id="ch50-screen-verify-44-06-g" name="ch50-screen-verify-44-06-g"></a>

規則オプション `3`（`Enabled:Audit Mode`）を残すと、ポリシーは監査モードで動きます。`Set-RuleOption -Option 3 -Delete` で削除すると強制モードになります（起動失敗時監査のオプション `10` を併用）。2つのモードの動作の違いは次の表のとおりです。元に戻すには、自分で展開したポリシーを `CiTool.exe --remove-policy {PolicyID}` で外して再起動します（CiTool がない環境では配置した `.cip` を削除します）[[10]](#ch50-ref-10)[[15]](#ch50-ref-15)[[21]](#ch50-ref-21)[[22]](#ch50-ref-22)。

| App Control のモード（Option `3`: Audit Mode） | 未許可アプリ（`hello.exe`）の起動結果 | `CodeIntegrity/Operational` のイベント | 署名・補足イベント（同一 `ActivityID`） |
|---|---|---|---|
| 監査モード（Option `3` オン） | **実行できる** | **`3076`**（監査により許可） | `3089`（署名情報） |
| 強制モード（Option `3` 削除＝オフ） | **阻止される**（`Your organization used Device Guard to block this app.`） | **`3077`**（実行阻止） | `3089`（複数出る場合あり）・`3033`。阻止件数は `3077` で数える |

<a id="ch50-control-events-71465c2" name="ch50-control-events-71465c2"></a>

#### 4.7.3 スクリプトのイベントとホストの実行能力

AppLocker MSI and Script ログの 8028 は、App Control が監査モードのとき、ホストが問い合わせたスクリプトや MSI が、強制なら許可条件を満たさないことを示します。8029 は対応する強制側の結果です。ただし、PowerShell では許可されないスクリプトも CLM で実行される場合があるため[[19]](#ch50-ref-19)、8029 の文面だけでファイルの全行が一切実行されなかったとは判断せず、ホストの言語モードと実行結果を併せて確かめます。8038 はスクリプトの署名情報で、8028/8029 と ActivityID で対応します。[[6]](#ch50-ref-6)

イベントビューアー（`eventvwr.msc`）で `Applications and Services Logs` → `Microsoft` → `Windows` → `AppLocker` → `MSI and Script`（アプリケーションとサービス ログ → Microsoft → Windows → AppLocker → MSI and Script）を開き、App Control で許可された MSI のイベント `8037` と、未署名のスクリプト `test.ps1` を実行したときのイベント `8028`・`8029`・`8038` を確かめます。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File 'C:\Apps\test.ps1'
$ev = Get-WinEvent -LogName 'Microsoft-Windows-AppLocker/MSI and Script' -MaxEvents 200
$t  = $ev | Where-Object { $_.Id -in 8028, 8029 -and $_.Message -match 'test\.ps1' } | Select-Object -First 1
$ev | Where-Object { $_.ActivityId -eq $t.ActivityId } | Format-List TimeCreated, Id, ActivityId, Message
```

<a id="ch50-screen-verify-44-07" name="ch50-screen-verify-44-07"></a>

![画面50-18 イベントビューアーで見た AppLocker MSI and Script ログ（許可イベント 8037）](../images/captures/VERIFY-50-07.png)

**画面50-18**　イベントビューアーで見た AppLocker MSI and Script ログ（許可イベント 8037）

[画面50-18](#ch50-screen-verify-44-07)に示したイベント 8037 を含め、`MSI and Script` ログに記録される主なイベントを整理すると、次のようになります。

| イベント ID | レベル | 主な記録内容 | ここから分かること |
|---|---|---|---|
| `8028` | `Warning` | `...test.ps1 was allowed to run but would have been prevented if the Config CI policy were enforced.` | App Control 監査モードで未許可スクリプトが実行された記録 |
| `8038` | `Information` | `Subject: Unknown Issuer: Unknown Signature index 0 (1 total)` | 同一 `ActivityID` のスクリプト・MSI の署名情報 |
| `8037` | `Information` | `...vc_runtimeMinimum_x64.msi passed Config CI policy and was allowed to run.` | Config CI（App Control）の条件を満たして許可された MSI・スクリプト |

監査ポリシーの下で `test.ps1`（内容は `Get-Date`）を `-ExecutionPolicy Bypass` 付きで実行すると、同じ `ActivityID` で `8041`・`8038`・`8028` が記録され、実行ポリシーを `Bypass` にしても App Control の判定は独立して働くことが分かります（[第48章](48-scripts.md#ch48-script-trust)）。`8041` は Learn のイベント一覧に記載がなく[[6]](#ch50-ref-6)、意味を資料で確認できません。そのため、`8041` の有無や件数では判断せず、`8028`・`8029`・`8038` を基準にします。なお Server Core には AppLocker - MSI and Script ログのイベントが含まれず[[6]](#ch50-ref-6)、App Control と統合しない他社製スクリプトホストはホスト自体の許可に従うため[[6]](#ch50-ref-6)[[19]](#ch50-ref-19)、OS 構成とホスト種別を分けて評価します。

<a id="ch50-screen-verify-44-07-b" name="ch50-screen-verify-44-07-b"></a>

![画面50-19a 強制のポリシーの下での test.ps1 の実行と、8029（Windows 10）](../images/captures/VERIFY-50-07-b.png)

**画面50-19a**　強制のポリシーの下での test.ps1 の実行と、8029（Windows 10）

<a id="ch50-screen-verify-44-07-b-ev" name="ch50-screen-verify-44-07-b-ev"></a>

![画面50-19b イベントビューアーで見た AppLocker/MSI and Script イベント 8029 のプロパティ（全般タブ）](../images/captures/VERIFY-50-07-b-ev.png)

**画面50-19b**　イベントビューアーで見た AppLocker/MSI and Script イベント 8029 のプロパティ（全般タブ）

強制ポリシーの下（Windows 10ビルド 19044）で、`$ExecutionContext.SessionState.LanguageMode` を出力する `test.ps1` を実行した[画面50-19a](#ch50-screen-verify-44-07-b)では、2行目に `ConstrainedLanguage` と出力され、同じ `ActivityId` に 8038 と 8029（`C:\Apps\test.ps1 was prevented from running due to Config CI policy.`）が記録されています（イベントビューアーでイベント `8029` の［全般］タブを開いた画面が[画面50-19b](#ch50-screen-verify-44-07-b-ev)です）。`Microsoft-Windows-AppLocker/MSI and Script` チャネルでイベント `8029` を絞り込む XPath 1.0 式（イベントビューアーの XML フィルターと `Get-WinEvent -FilterXPath` 共通）は次のとおりです。

```xml
*[System[(EventID=8029)]]
```

8038 は、`Get-WinEvent` の整形文では `%4` などのプレースホルダーのまま出るビルドがあるため、実際の値はイベントの XML／詳細タブで確認します。8029 のメッセージには「prevented from running」と出ますが、PowerShell ではプロセス起動自体が拒否されるのではなく `ConstrainedLanguage` モードで制限実行されていることが確認できます。

<a id="ch50-control-events-d5cb0d4" name="ch50-control-events-d5cb0d4"></a>

#### 4.7.4 Managed Installer と ISG の診断

3090/3091/3092 は Managed Installer または ISG の信頼に関係する診断で、ポリシーごとに生成され得ます。3090 は、ISG または MI を有効にしたポリシーの評価が成功したことを示し、`TestFlags` を設定したときだけ記録されます。3091 は監査モードのポリシーで、3092 は強制モードのポリシーで、評価が失敗したことを示します。いずれも単体では最終的な阻止を意味せず、3090 だけでは ISG や MI が許可の理由だったとは決まりません。どのログに出るかはバージョンにより、Operational または Verbose になります。3091 や 3092 が単独で出ても重大な障害とは限らないので、3076/3077、ポリシーのモード、ほかの許可根拠と突き合わせてください。[[6]](#ch50-ref-6)

診断には ManagedInstallerEnabled、PassesManagedInstaller、SmartlockerEnabled、PassesSmartlocker、AuditEnabled、PolicyName などの項目があり、信頼機能が有効か、そのファイルがその根拠を満たしたかを分けます。MI が有効でも、すべてのファイルが MI 由来ではありません。ISG が有効でも、未知のファイルすべてに肯定的な評判があるわけではありません。

App Control は、許可したバイナリについてはイベントを出しません。[[6]](#ch50-ref-6) MI・ISG を有効にしたポリシーの成功イベント 3090 は、レジストリ `HKLM\SYSTEM\CurrentControlSet\Control\CI` の DWORD 値 `TestFlags` に、既存の値へ `0x300` をビット論理和（`-bor 0x300`）で加えて設定し、再起動すると記録されます。[[6]](#ch50-ref-6) 追加診断を有効にすれば情報量が増えるため、収集容量と Log Analytics などの費用に注意が必要です。[[6]](#ch50-ref-6) 許可したファイルにはイベントが残らないので、ログが無いことを失敗とも成功とも決めず、必要な観測を設計します。

MI は AppLocker の仕組みを使う[[2]](#ch50-ref-2)ため、Managed Installer 由来の許可は AppLocker - EXE and DLL ログの 8002 に出ます。このとき `PolicyName=MANAGEDINSTALLER` が手掛かりになります。`PolicyName=EXE` または `DLL` の通常の AppLocker 情報は、App Control の MI とは関係がないので、同じ証拠として集計しません。ログの ID だけでなく詳細の意味を確認します。[[6]](#ch50-ref-6) 対象端末で `TestFlags` の設定状態と MI・ISG 関連のイベントを確認するコマンドの例は次のとおりです。

```powershell
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\CI' -Name TestFlags -ErrorAction SilentlyContinue
# 3090（および旧 OS の 3091/3092）は Operational、更新済み OS の 3091/3092 は Verbose（要有効化）を確認
Get-WinEvent -FilterHashtable @{
    LogName = 'Microsoft-Windows-CodeIntegrity/Operational'
    Id      = 3090, 3091, 3092
} -MaxEvents 10 -ErrorAction SilentlyContinue | Format-Table TimeCreated, Id, Message -Wrap
Get-WinEvent -FilterHashtable @{
    LogName = 'Microsoft-Windows-CodeIntegrity/Verbose'
    Id      = 3088, 3091, 3092
} -MaxEvents 10 -ErrorAction SilentlyContinue | Format-Table TimeCreated, Id, Message -Wrap
# 8002 は XML の PolicyName が MANAGEDINSTALLER のものだけを抽出してから件数を絞る
Get-WinEvent -FilterHashtable @{
    LogName = 'Microsoft-Windows-AppLocker/EXE and DLL'
    Id      = 8002
} -ErrorAction SilentlyContinue |
    Where-Object { ([xml]$_.ToXml()).Event.UserData.RuleAndFileData.PolicyName -eq 'MANAGEDINSTALLER' } |
    Select-Object -First 10 TimeCreated, Id, Message | Format-Table -AutoSize -Wrap
```

<a id="ch50-summary" name="ch50-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| App Control for Business と AppLocker では、制御の対象とセキュリティ境界はどう違うか | App Control はデバイス全体でカーネルモードドライバーとユーザーモードコードを制御するセキュリティ境界であるのに対し、AppLocker は `AppIDSvc` を通じてユーザー・グループ別に実行を制御する補助機構です。併用時は App Control の許可範囲の中で AppLocker がさらに絞り込みます。| [2.2 App Control と AppLocker の対象と強制点](#ch50-enforcement-points)、[4.2 AppLocker の規則コレクションと強制モードを確認する](#ch50-observe-enforcement-points) |
| AppLocker で複数 GPO を合成したときのモード決定と、`Everyone` への明示的拒否の扱いはどうなるか | 複数 GPO の合成では規則が加算され、強制モードはリンク優先度 1位の GPO が採用されます。明示的な拒否は別の許可規則で覆らないため、特定グループだけに許可したい場合は広い許可規則に例外を設けて別規則で許可します。| [2.3 AppLocker の規則の評価と合成](#ch50-applocker-rules)、[4.3 合成後の AppLocker の規則と判定を確認する](#ch50-observe-applocker-rules) |
| 署名を使う発行元規則とハッシュ規則はどう使い分け、どのような制約に注意するか | 更新されるコードは発行元・製品・ファイル・バージョン範囲の署名規則で許可し、未署名の固定コードはハッシュ規則にします。App Control の署名規則は 4096ビット以下の RSA 署名に限られ、ECC 署名は非対応です。| [2.4 署名を使う許可リストの設計](#ch50-signer-rules)、[2.4.1 Get-AppLockerFileInformation による発行元とハッシュの表示](#ch50-observe-signer-rules) |
| 監査モードから強制モードへ移行するとき、どのような手順と安全弁が必要か | 端末の役割ごとに監査モードでイベント（AppLocker `8003`、App Control `3076`）を収集し、更新や復旧経路を含めて検証します。最初の強制リングではオプション `9`・`10` を有効にして回復試験を行ってから広げます。| [2.5 監査から強制への移行](#ch50-audit-to-enforce)、[4.4 監査イベントでアプリケーションの互換性を確認する](#ch50-audit-to-enforce-1cdf0d1) |
| 非推奨となった旧 SRP から後継のアプリケーション制御へはどう移行するか | ハッシュ形式や強制点が異なるため機械移行せず、旧 SRP が守っていた業務要件を後継の規則で表し直します。現行 OS ビルドでの実動作を確認したうえで、後継の強制を検証してから旧 SRP を撤去します。| [2.6 SRP から後継への移行](#ch50-srp-migration)、[4.5 旧 SRP の設定の到達と実行時の結果を確認する](#ch50-observe-srp-architecture) |
| App Control の基本・補助ポリシーの合成と、スクリプト強制下の PowerShell はどう動くか | 強制中の複数基本ポリシーは共通部分で評価され、補助ポリシーは関連付けられた基本ポリシーの許可範囲だけを広げます。スクリプト強制下の未署名 PowerShell スクリプトは制約された言語モード（CLM）で制限実行されます。| [3.3 基本ポリシー、補助ポリシー、信頼の拡張](#ch50-base-supplemental)、[3.4 スクリプトとインストーラーの強制点](#ch50-script-msi-control) |

<a id="ch50-related" name="ch50-related"></a>

| 章 | 本章との関係 |
| --- | --- |
| [第37章](37-access-tokens.md#ch37-token-fields) | 実行主体のトークンと SID |
| [第39章](39-permissions.md#ch39-ntfs-permissions) | パス規則の前提となる NTFS アクセス許可 |
| [第42章](42-core-group-policy.md#ch42-overview) | GPO のスコープとフィルター |
| [第48章](48-scripts.md#ch48-script-trust) | PowerShell の実行ポリシー。App Control の判定とは独立して働く |
| [第49章](49-software-installation.md#ch49-overview) | ソフトウェアの配布。本章の実行制御とは別の機構 |
| [第57章](57-certificate-services.md#ch57-chain-of-trust) | コード署名の証明書チェーンと失効確認 |
| [第70章](70-troubleshooting-diagnostics.md#ch70-overview) | 複数機能にまたがる症状の切り分け |

<a id="ch50-references" name="ch50-references"></a>

## 参考資料

- [1] <a id="ch50-ref-1" name="ch50-ref-1"></a>Software Restriction Policies。https://learn.microsoft.com/en-us/windows-server/identity/software-restriction-policies/software-restriction-policies
- [2] <a id="ch50-ref-2" name="ch50-ref-2"></a>App Control for Business and AppLocker Overview。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/appcontrol-and-applocker-overview
- [3] <a id="ch50-ref-3" name="ch50-ref-3"></a>How Software Restriction Policies Work（Windows Server 2003）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc786941(v=ws.10)
- [4] <a id="ch50-ref-4" name="ch50-ref-4"></a>App Control for Business and AppLocker feature availability。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/feature-availability
- [5] <a id="ch50-ref-5" name="ch50-ref-5"></a>Requirements to use AppLocker。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/applocker/requirements-to-use-applocker
- [6] <a id="ch50-ref-6" name="ch50-ref-6"></a>Understanding App Control events。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/operations/event-id-explanations
- [7] <a id="ch50-ref-7" name="ch50-ref-7"></a>Understanding AppLocker rule collections。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/applocker/understanding-applocker-rule-collections
- [8] <a id="ch50-ref-8" name="ch50-ref-8"></a>Working with AppLocker rules。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/applocker/working-with-applocker-rules
- [9] <a id="ch50-ref-9" name="ch50-ref-9"></a>Understanding AppLocker allow and deny actions on rules。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/applocker/understanding-applocker-allow-and-deny-actions-on-rules
- [10] <a id="ch50-ref-10" name="ch50-ref-10"></a>Use multiple App Control for Business Policies。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/design/deploy-multiple-appcontrol-policies
- [11] <a id="ch50-ref-11" name="ch50-ref-11"></a>Understanding App Control event tags。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/operations/event-tag-explanations
- [12] <a id="ch50-ref-12" name="ch50-ref-12"></a>Deploy App Control for Business policies by using Group Policy。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/deployment/deploy-appcontrol-policies-using-group-policy
- [13] <a id="ch50-ref-13" name="ch50-ref-13"></a>App Control Admin Tips & Known Issues。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/operations/known-issues
- [14] <a id="ch50-ref-14" name="ch50-ref-14"></a>CiTool technical reference。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/operations/citool-commands
- [15] <a id="ch50-ref-15" name="ch50-ref-15"></a>Understand App Control for Business policy rules and file rules。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/design/select-types-of-rules-to-create
- [16] <a id="ch50-ref-16" name="ch50-ref-16"></a>Configure the Application Identity service。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/applocker/configure-the-application-identity-service
- [17] <a id="ch50-ref-17" name="ch50-ref-17"></a>AppLocker processes and interactions。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/applocker/applocker-processes-and-interactions
- [18] <a id="ch50-ref-18" name="ch50-ref-18"></a>Using Event Viewer with AppLocker。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/applocker/using-event-viewer-with-applocker
- [19] <a id="ch50-ref-19" name="ch50-ref-19"></a>Script enforcement with App Control for Business。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/design/script-enforcement
- [20] <a id="ch50-ref-20" name="ch50-ref-20"></a>Troubleshoot software restriction policies。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/troubleshoot-software-restriction-policies
- [21] <a id="ch50-ref-21" name="ch50-ref-21"></a>Remove App Control for Business policies。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/deployment/disable-appcontrol-policies
- [22] <a id="ch50-ref-22" name="ch50-ref-22"></a>Enforce App Control for Business policies。https://learn.microsoft.com/en-us/windows/security/application-security/application-control/app-control-for-business/deployment/enforce-appcontrol-policies

[前の章：第49章](49-software-installation.md)｜[目次](../README.md#章一覧)｜[次の章：第51章](51-folder-redirection.md)
