# 旧 RIS と現行ネットワーク展開の仕組み

[前の章：第54章](54-browser-policy.md)｜[目次](../README.md#章一覧)｜[次の章：第56章](56-group-policy-preferences.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 です。Windows Deployment Services（WDS）サーバーと展開先の OS の組み合わせによる違いも扱います。

<a id="ch55-key-points" name="ch55-key-points"></a>

**この章のキーポイント**

- ネットワークからの OS 展開は、起動前のネットワークブート（[Preboot Execution Environment](../GLOSSARY.md#term-pxe)、PXE）から Windows Preinstallation Environment（WinPE）での OS イメージ展開、導入後のドメイン参加と設定適用まで、独立した工程に分かれます。
- Windows Server 2025 の [WDS](../GLOSSARY.md#term-wds) はカスタムブートイメージの PXE 起動に使えますが、インストールメディアの `boot.wim` はサポート対象外であり、2026年4月更新以降、ネイティブ hands-free 展開は既定で無効です。
- Configuration Manager の OS 展開（OSD）は OS イメージを適用し、WDS に依存しない PXE responder も提供します。Windows Autopilot は導入済みクライアントのセットアップを行います。
- PXE は認証済みの展開プロトコルではないため、端末の識別・承認制御・応答ファイルの秘密保護は展開基盤の側で設計します。

**目次**

- [1. 概要：旧 RIS と現行ネットワーク展開とは何か、工程分離が解決する課題](#ch55-overview)
  - [1.1 旧 RIS と現行ネットワーク展開とは何か](#ch55-overview-757b09f)
  - [1.2 OS 展開の工程を分離する構成が解決する課題](#ch55-overview-68c161b)
  - [1.3 全体像](#ch55-overview-2303545)
- [2. 基本：ネットワーク OS 展開を成り立たせる仕組み](#ch55-basics)
  - [2.1 RIS から現在のネットワーク展開へ](#ch55-deployment-roles)
  - [2.2 現在のネットワーク OS 展開の段階](#ch55-pxe-winpe-flow)
  - [2.3 Configuration Manager OSD と WDS に依存しない PXE](#ch55-configuration-manager-osd)
  - [2.4 Autopilot の役割とサーバーの展開](#ch55-autopilot-scope)
  - [2.5 ネットワークとセキュリティの前提](#ch55-deployment-network)
  - [2.6 WDS 依存の発見と移行の受入れ条件](#ch55-wds-dependencies)
  - [2.7 状態の確認に使う値とコマンド](#ch55-observations)
- [3. 詳細：ネットワーク展開を支える内部の構造と動作](#ch55-details)
  - [3.1 歴史的背景：RIS の仕組み](#ch55-legacy-ris)
  - [3.2 WDS のサポートの範囲と2026年の変更](#ch55-wds-support)
  - [3.3 設定値・既定値・上限の一覧](#ch55-settings-reference)
- [4. 実機で確かめる：WDS とネットワーク展開の動作・設定による違い](#ch55-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch55-ho-tools)
  - [4.2 ブート イメージとインストール イメージを確認する](#ch55-observe-pxe-winpe-flow)
  - [4.3 PXE 起動の通信と応答条件を確認する](#ch55-observe-deployment-network)
  - [4.4 WDS のイメージ登録と無人展開の設定を確認する](#ch55-observe-wds-support)
  - [4.5 ネットワーク展開が止まった段階を確認する](#ch55-deployment-diagnostics)
- [まとめ](#ch55-summary)
- [参考資料](#ch55-references)

<a id="ch55-overview" name="ch55-overview"></a>

## 1. 概要：旧 RIS と現行ネットワーク展開とは何か、工程分離が解決する課題

<a id="ch55-overview-757b09f" name="ch55-overview-757b09f"></a>

### 1.1 旧 RIS と現行ネットワーク展開とは何か

[第54章](54-browser-policy.md#ch54-overview)までの[グループポリシー](../GLOSSARY.md#term-group-policy)が稼働中の端末を管理するのに対し、OS が入っていない端末をネットワークから起動して OS を導入し、運用可能な状態へ整える基盤がネットワーク展開です（前提：[第42章](42-core-group-policy.md#ch42-gpo-selection)）[[1]](#ch55-ref-1)[[2]](#ch55-ref-2)。旧 Remote Installation Services（RIS）が1つで行っていた機能は、WDS を経て、現在ではイメージの適用を Configuration Manager OSD が、導入後のセットアップを Windows Autopilot が分担しています[[2]](#ch55-ref-2)[[6]](#ch55-ref-6)。

現行のネットワーク OS 展開には、次の4つの特徴があります[[2]](#ch55-ref-2)[[6]](#ch55-ref-6)[[7]](#ch55-ref-7)。

| 特徴 | 内容 |
| --- | --- |
| PXE・WinPE・OS 適用の段階分離 | Dynamic Host Configuration Protocol（DHCP）と PXE で起動プログラムを取得し、WinPE 上から OS イメージとドライバーを適用する |
| ブートとインストールの2系統イメージ | 展開環境を起動するブートイメージ（アーキテクチャ別）と、適用対象 OS を収めるインストールイメージを分けて管理する |
| WDS 非依存 PXE と工程別の役割分担 | Configuration Manager OSD は WDS を使わない PXE responder を提供し、Autopilot は導入済みクライアントの初期構成を行う |
| 展開基盤側での認証と承認の補完 | PXE 自体は認証を持たないため、事前登録・管理者承認・タスクシーケンス対象制御で誤展開と秘密漏えいを防ぐ |

ネットワーク OS 展開では経路とブートイメージがそろえば WinPE を起動できますが、メディアの `boot.wim` のサポートや空ディスクへのサーバー展開までは、それだけでは得られません[[2]](#ch55-ref-2)[[3]](#ch55-ref-3)[[4]](#ch55-ref-4)[[6]](#ch55-ref-6)。

| 成り立つこと | 成り立たないこと |
| --- | --- |
| DHCP・PXE・Trivial File Transfer Protocol（TFTP）の経路と対象アーキテクチャのブートイメージがそろえば、OS 未導入端末から WinPE を起動できること | WDS にブートイメージを登録できただけで、メディアの `boot.wim` による Windows Setup の WDS モードがサポートされること |
| 既知端末限定や未知端末の管理者承認を有効にすれば、未承認の端末へ自動で OS 展開が進むのを止められること | Windows Autopilot で空ディスクのサーバーに対するベアメタル OS 展開を置き換えられること |
| WDS に依存しない Configuration Manager の PXE responder を使えば、WDS ロールなしで PXE 起動を提供できること | PXE 応答の移行だけで WDS 依存がすべて解消すること（カスタム WinPE からの WDS API やマルチキャスト依存は別確認が必要） |

ネットワーク展開の仕組みは、運用、セキュリティ、移行と保守の場面で必要になります。運用では、PXE 起動が止まった原因を、DHCP による IP 取得、proxyDHCP 応答、TFTP 転送、WinPE ドライバー、タスクシーケンス判定に分けて切り分けます。セキュリティでは、認証を持たない PXE 応答や TFTP 読み取り範囲（`ReadFilter`）、および 2026年4月更新で既定無効化されたネイティブ WDS の hands-free 応答ファイル露出に対応します。移行と保守では、2026年の Microsoft Deployment Toolkit（MDT）退役、WDS メディア `boot.wim` 非サポート、次期 Windows Server での WDS ロール非推奨化に向けた移行計画を立てます。

<a id="ch55-overview-68c161b" name="ch55-overview-68c161b"></a>

### 1.2 OS 展開の工程を分離する構成が解決する課題

PXE・WinPE・OSD・Autopilot へ工程を分離する構成は、3つの要件に対応します[[1]](#ch55-ref-1)[[2]](#ch55-ref-2)[[4]](#ch55-ref-4)[[6]](#ch55-ref-6)。1つ目は、UEFI と BIOS、x64 と ARM64 といった多様なハードウェアに対し、起動環境（WinPE）と展開対象 OS イメージを独立に更新できるようにすることです。2つ目は、認証を持たない PXE／TFTP 経路に平文の応答ファイルや資格情報を流す危険を避けるため、端末識別と承認を展開基盤側で制御することです。3つ目は、ベアメタル OS 適用が必要なサーバーや再イメージ対象と、OS 導入済みで出荷されるクライアントの初期構成を別々の最適化された仕組みで扱うことです。

旧 RIS は OSChooser・OSChooser Markup Language（OSCML）・Setup Information File（SIF）・Boot Information Negotiation Layer（BINL）・Single Instance Store（SIS）を組み合わせ、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）のサーバー側拡張で選択画面を絞る構造でした[[1]](#ch55-ref-1)。後継の WDS は Windows Imaging Format（WIM）ベースのイメージ管理へ進化しましたが、インストールメディアの `boot.wim` を使う WDS モードは現行 OS の展開要件と整合しません[[2]](#ch55-ref-2)。さらにネイティブ WDS の hands-free 展開は、未認証経路で応答ファイルを取得され得る脆弱性（CVE-2026-0386）を伴いました[[4]](#ch55-ref-4)。

現行の展開基盤では、WDS サーバー上のカスタムブートイメージ起動とメディア `boot.wim` のサポート範囲が分かれ、ベアメタル展開は Configuration Manager OSD の WDS 非依存 PXE responder、クライアントの初期構成は Windows Autopilot が分担します[[2]](#ch55-ref-2)[[3]](#ch55-ref-3)[[6]](#ch55-ref-6)。ただし、Windows Server 2025 上で動作する WDS はカスタムブートイメージの PXE 起動に利用できますが、配布する OS の種類にかかわらずインストールメディアの `boot.wim` はサポートされません[[2]](#ch55-ref-2)[[3]](#ch55-ref-3)。また 2026年には、MDT の退役、hands-free 展開の既定無効化、WDS ロールの非推奨化の告知がありました。日付と対象は[3.2.4節](#ch55-wds-support-523b340)にまとめています。

起動・イメージ適用・初期構成を工程ごとに分離したため、ネットワーク展開には次の課題があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 起動環境と OS イメージの段階管理 | PXE 起動・WinPE・OS 適用・導入後設定を分け、アーキテクチャ別のブートと OS イメージを整合させる | ブートイメージ（`boot.wim`）、インストールイメージ（`install.wim`）、UEFI／BIOS 起動ファイル |
| WDS 非依存 PXE と誤再イメージの防止 | WDS を使わない PXE 応答へ移行しつつ、端末識別・承認・展開バージョンで意図しない再展開を防ぐ | Configuration Manager OSD の PXE responder、事前登録、展開承認、システムレコード管理 |
| クライアント初期構成とサーバー展開の分担 | MDT 退役後、クライアントのセットアップとサーバーのベアメタル展開を適切な基盤へ振り分ける | Windows Autopilot（クライアント）、Configuration Manager OSD など（ベアメタル／サーバー） |
| ポート競合・TFTP・未認証 PXE の制御 | DHCP 同居時の UDP 67 競合、TFTP 読み取り制限、ブロックサイズと承認待ちポリシーを設計する | `UseDhcpPorts`／`DhcpOption60`、UDP `67`/`69`/`4011`、`WDSTFTP\ReadFilter`、Pending Devices |
| 間接的な WDS 依存の棚卸しと移行受入れ | PXE 応答だけでなく WinPE の WDS API やマルチキャスト依存を洗い出し、段階ごとに移行完了を検証する | WDS 依存の棚卸し、OS 起動後の管理登録・ドメイン参加までの受入れ確認 |

<a id="ch55-overview-2303545" name="ch55-overview-2303545"></a>

### 1.3 全体像

旧 RIS と現行のネットワーク展開には、起動前の端末へ起動コードを渡す段階と起動後の環境で展開方針を取得する段階が共通する一方、旧 RIS 固有の部品は引き継がれません。両者の対応関係を[図55-1](#figure-55-network-deployment-04)に示します。

<a id="figure-55-network-deployment-04" name="figure-55-network-deployment-04"></a>

![図55-1 旧 RIS から現在へ受け継ぐ段階](../images/55-network-deployment-04.png)

**図55-1**　旧 RIS から現在へ受け継ぐ段階

[図55-1](#figure-55-network-deployment-04)のとおり、旧 RIS と現在のネットワーク展開では、起動前の端末へネットワーク情報と起動コードを渡す段階（PXE 起動／PXE 応答）と、起動後の環境が展開方針とコンテンツを取得する段階（OSChooser／WinPE）の二段階構造が受け継がれています。一方、旧 RIS 固有の OSChooser、OSCML、SIF、BINL、SIS は現行の手順には引き継がれません（各部品の役割は[3.1節](#ch55-legacy-ris)）。

<a id="ch55-basics" name="ch55-basics"></a>

## 2. 基本：ネットワーク OS 展開を成り立たせる仕組み

<a id="ch55-deployment-roles" name="ch55-deployment-roles"></a>

### 2.1 RIS から現在のネットワーク展開へ

RIS はまだ OS を持たない、または再導入するクライアントをネットワークから起動し、認証とメニュー選択を経て Windows を導入する旧サービスでした。GPO の RIS 拡張は利用者に提示する導入選択肢を制御するサーバー側拡張であり、RIS 専用のクライアント側 GPO 拡張が未導入端末へ実行されるモデルではありません。[[1]](#ch55-ref-1)

旧 RIS の OSChooser、OSCML、SIF、BINL、SIS は現在の OS 展開を説明するための歴史的構成要素です。そのため、Windows Server 2025 でこれらの旧ファイルと UI を再現しても現行の展開手順の確認にはなりません（[3.1節](#ch55-legacy-ris)）。一方、ブート前の端末へネットワーク情報と起動コードを渡し、その後に展開ポリシーとコンテンツを取得する二段階の構造は、現在の PXE と WinPE にも引き継がれています。なお、WDS は RIS を改訂したもので、Windows Server 2008 と Windows Server 2003 SP2 から RIS に代わる標準の部品になりました[[8]](#ch55-ref-8)。

WDS は、Windows Server 2025 を含め、現在もサポート中の Windows Server リリースで利用できます。[[3]](#ch55-ref-3) ただし「WDS というロールが存在する」ことと「インストールメディアの boot.wim を使う従来の WDS モードで任意の現行 OS を導入できる」ことは違います。サポートは、配る Windows のバージョンと boot.wim の出どころの組み合わせで決まります。さらに、Windows Server 2025 で動く WDS では、メディアの boot.wim を使うこと自体がサポートされません（[3.2.2節](#ch55-wds-support-b4ebbc2)）。[[2]](#ch55-ref-2)

2026年には、ネイティブ WDS の hands-free 展開の既定無効化と、次期 Windows Server での WDS ロールと PXE の非推奨化という、対象も発効条件も別の2つの変更があります。Windows Server 2025 から WDS が削除されたわけではありません（[3.2.4節](#ch55-wds-support-523b340)）。

さらに詳しく：[3.1 歴史的背景：RIS の仕組み](#ch55-legacy-ris)、[3.2 WDS のサポートの範囲と2026年の変更](#ch55-wds-support)

<a id="ch55-observe-deployment-roles" name="ch55-observe-deployment-roles"></a>

<a id="ch55-screen-verify-49-01-a-section" name="ch55-screen-verify-49-01-a-section"></a>

#### 2.1.1 WDS サーバーの OS・役割と構成の表示

WDS サーバーの OS バージョン、WDS ロールのインストール状態、サーバー構成、およびインストールメディアの `install.wim` の版数は、次のコマンドで表示できます（展開先との依存関係は[2.6節](#ch55-wds-dependencies)）。

```powershell
Get-ComputerInfo
Get-WindowsFeature -Name WDS*
```

<a id="ch55-screen-verify-49-01-a" name="ch55-screen-verify-49-01-a"></a>

![画面55-1a WDS サーバーの OS のバージョンと WDS のロール](../images/captures/VERIFY-55-01-a.png)

**画面55-1a**　WDS サーバーの OS のバージョンと WDS のロール

WDS サーバー上で、現在の WDS の構成を表示するコマンド例です。

```powershell
wdsutil /Get-Server /Show:Config
```

<a id="ch55-screen-verify-49-01-b" name="ch55-screen-verify-49-01-b"></a>

![画面55-1b WDS サーバーの構成（wdsutil /Get-Server /Show:Config）](../images/captures/VERIFY-55-01-b.png)

**画面55-1b**　WDS サーバーの構成（wdsutil /Get-Server /Show:Config）

マウントしたインストールメディア（例：`E:`）上の `install.wim` のバージョン情報を確認するコマンド例です。

```powershell
Get-ComputerInfo -Property OsName,OsVersion,OsBuildNumber
dism /Get-WimInfo /WimFile:E:\sources\install.wim /Index:1
```

<a id="ch55-screen-verify-49-01-c" name="ch55-screen-verify-49-01-c"></a>

![画面55-1c 配る予定のイメージのバージョン（dism /Get-WimInfo）](../images/captures/VERIFY-55-01-c.png)

**画面55-1c**　配る予定のイメージのバージョン（dism /Get-WimInfo）

WDS のロールを入れたサーバー（WDS サーバー）で `Get-ComputerInfo` と `Get-WindowsFeature -Name WDS*` を実行すると、[画面55-1a](#ch55-screen-verify-49-01-a)のようになります。`OsName` が `Microsoft Windows Server 2025 Datacenter`、`OsVersion` が `10.0.26100`、`OsBuildNumber` が `26100` であり、`WDS`、`WDS-Deployment`、`WDS-Transport`、`WDS-AdminPack` がすべて `Installed` です。

`wdsutil /Get-Server /Show:Config` を実行すると、[画面55-1b](#ch55-screen-verify-49-01-b)のように先頭部分が表示されます。`Version 10.0.26100.1150`、`WDS operational mode: Native`、`Standalone configuration: Yes`、`RemoteInstall location: C:\RemoteInstall` と表示され、`Boot files installed` の `x86`、`x64`、`arm64`、`arm`、`x86uefi`、`x64uefi` がすべて `Yes` です。`Standalone configuration: Yes` は AD と統合しない構成であることを示し（[2.5節](#ch55-deployment-network)）、DHCP での承認状態を表す `Authorization state` はスタンドアロン構成では使わないため `<Unavailable in standalone configuration>` と表示されます。[[7]](#ch55-ref-7) `Answer clients: No` は PXE 要求に応答しない状態であり、応答方針の設定方法は[4.3.2節](#ch55-screen-verify-49-07-a-section)（[画面55-7a](#ch55-screen-verify-49-07-a)〜[画面55-7d](#ch55-screen-verify-49-07-d)）で確認します。

Windows Server 2025 のメディア（`E:`）の `install.wim` を `dism /Get-WimInfo /WimFile:E:\sources\install.wim /Index:1` で確認すると、[画面55-1c](#ch55-screen-verify-49-01-c)のようになります。`Name : Windows Server 2025 Standard`、`Version : 10.0.26100`、`Edition : ServerStandard`、`Installation : Server Core` と表示され、WDS サーバーの OS と配る予定のイメージはどちらも `10.0.26100` です。これらの画面は、Windows Server 2025上で WDS のロールと管理ツールが稼働することを示すものです。メディアの `boot.wim` のサポートの扱いは[3.2.2節](#ch55-wds-support-b4ebbc2)の表のとおりで、検証の記録には展開元の WDS サーバーと展開先 OS の両方のバージョンを残します（[2.6節](#ch55-wds-dependencies)）。

<a id="ch55-pxe-winpe-flow" name="ch55-pxe-winpe-flow"></a>

### 2.2 現在のネットワーク OS 展開の段階

現在のネットワーク OS 展開は、ファームウェアの起動から OS の起動後までの段階に分かれ、端末が段階ごとに異なるサーバーと通信して起動ファイルや構成を受け取ります（[図55-2](#figure-55-network-deployment-01)）。

<a id="figure-55-network-deployment-01" name="figure-55-network-deployment-01"></a>

![図55-2 ネットワークブートと OS 展開](../images/55-network-deployment-01.png)

**図55-2**　ネットワークブートと OS 展開

[図55-2](#figure-55-network-deployment-01)の流れでは、展開対象の端末は前半（①〜③）でネットワーク起動の基盤とやり取りして WinPE を起動し、後半（④〜⑥）で展開の配布元から OS イメージや構成を取得します。ブート要求に応答があって起動環境まで到達できても、それだけで OS イメージを正しく選んで展開できたことにはなりません。

最初にファームウェアがネットワークブートを要求します。DHCP と PXE 応答によって、IP 情報と起動プログラムが決まります（実際の通信の例は[4.3.1節](#ch55-screen-verify-49-06-a-section)で確認します）。起動プログラムは WinPE などのブートイメージを取得し、メモリー上の展開環境を起動します。その後、その環境が管理ポイントや配布ポイントへ接続し、対象端末の識別と許可された展開方針を取得します。

OS 展開では対象ディスクの選択・初期化、パーティション、OS イメージの適用、ブート構成、ドライバー、応答ファイル、管理エージェントなどを扱います。この工程は既存データを破壊し得ます。接続の確認だけが目的でも、本番端末では OS 展開を実行しないでください。

OS が起動した後には、ドメイン参加または別の管理登録、アプリケーション、セキュリティ設定、更新、利用者の準備があります。これらを1つのタスクシーケンスで連携できても、初期の PXE の通信が後続の工程までを認証するわけではありません。

ブートイメージと OS イメージは別です。`boot.wim` は WinPE やセットアップ用の起動環境で、`install.wim` などは導入する OS の内容を持ちます。OS イメージだけが新しくても、ブート環境のネットワーク・ストレージドライバーが古ければディスクやネットワークが見えません。OS イメージだけでなく、OS、ADK（Windows Assessment and Deployment Kit、展開用のツール群）、WinPE、展開製品の対応する組み合わせを確認します。2つのイメージの役割と違いを[図55-3](#figure-55-network-deployment-06)で比較します。

<a id="figure-55-network-deployment-06" name="figure-55-network-deployment-06"></a>

![図55-3 ブートイメージとインストールイメージの違い](../images/55-network-deployment-06.png)

**図55-3**　ブートイメージとインストールイメージの違い

[図55-3](#figure-55-network-deployment-06)のとおり、ブートイメージ（boot.wim）は端末が起動して最初に動かす環境であり、WDS ではアーキテクチャごとの保存先に分けて管理します。これに対してインストールイメージ（install.wim）は実際に導入する OS の本体であり、イメージグループに登録します。ブートイメージを起動してから、その環境でインストールイメージを適用します。

WDS の管理コンソール（`wdsmgmt.msc`）や `wdsutil` でも、2種類のイメージは別のノード、別の保存先で管理されます。ブートイメージはアーキテクチャ別のストア（`x86`、`x64`、`arm64`、`arm`）に分かれ、インストールイメージはイメージグループ単位で格納されて `Filters` や `User Permissions` の設定を持ちます。ブートイメージのバージョンとインストールイメージのバージョンは独立して決まるため、それぞれのバージョンとサポートされる組み合わせを個別に確かめます。

さらに詳しく：[3.2.2 メディアの boot.wim と Windows Setup の WDS モード](#ch55-wds-support-b4ebbc2)、[3.3 設定値・既定値・上限の一覧](#ch55-settings-reference)

<a id="ch55-observe-wds-service-bootimage" name="ch55-observe-wds-service-bootimage"></a>

#### 2.2.1 WDS サービスの起動種別とブート イメージ照会の表示

`WDSServer` サービスの実行状態・自動起動設定（`StartType`）と、PowerShell の `WDS` モジュール（`Get-WdsBootImage`）によるブートイメージの登録有無（切り分け手順は[4.5節](#ch55-deployment-diagnostics)）は、次のコマンドで表示できます。

```powershell
Get-Service WDSServer | Format-Table Name,Status,StartType -AutoSize
Get-WdsBootImage -ErrorAction SilentlyContinue | Select-Object -First 6 ImageName,Architecture,Status | Format-Table -AutoSize
```

<a id="ch55-screen-verify-49-10" name="ch55-screen-verify-49-10"></a>

![画面55-2 WDSServer サービス状態と Get-WdsBootImage の照会結果](../images/captures/VERIFY-55-10.png)

**画面55-2**　WDSServer サービス状態と Get-WdsBootImage の照会結果

[画面55-2](#ch55-screen-verify-49-10)では、`WDSServer` の `Status` が `Running`、`StartType` が `Automatic` であり、サーバー再起動後も自動で立ち上がる構成になっています。一方、続く `Get-WdsBootImage` の出力は空であり、ブートイメージが1件も登録されていない状態を示しています。`WDSServer` サービスが稼働してポートを待ち受けていても、クライアントのアーキテクチャに対応する `Online` 状態のブートイメージが登録されていなければ WinPE の起動へ進めないため、サービスの稼働確認とあわせて `Get-WdsBootImage` または `wdsutil /Get-AllImages /Show:Boot`（[4.2.1節](#ch55-screen-verify-49-03-a-section)）で対象アーキテクチャのイメージ有無を確かめます。

実機で確かめる：[4.2.1 WDS 管理コンソールと wdsutil によるイメージの確認](#ch55-screen-verify-49-03-a-section)

<a id="ch55-configuration-manager-osd" name="ch55-configuration-manager-osd"></a>

### 2.3 Configuration Manager OSD と WDS に依存しない PXE

空のディスクへ OS イメージを展開するのは Configuration Manager の OS 展開（OSD）で、OS 導入済みクライアントの初期構成を行う Windows Autopilot とは役割が分かれます（MDT の退役通知が案内する移行先は[2.4節](#ch55-autopilot-scope)）。Configuration Manager OSD によるネットワーク展開では、PXE 応答の方式に加え、ブートイメージと配布コンテンツのバージョン整合、および意図しない端末を再イメージしないための識別と承認の設計が欠かせません。

<a id="ch55-configuration-manager-osd-5458bcc" name="ch55-configuration-manager-osd-5458bcc"></a>

#### 2.3.1 OSD の構成と PXE responder

Configuration Manager OSD（Operating System Deployment、OS 展開）は、対象コレクション、タスクシーケンス、ブートイメージ、OS イメージ、配布ポイント、管理ポイントを使って展開を管理します。KB5129631 は、Configuration Manager の OS 展開は非推奨ではないと明記しており、WDS を使う PXE やマルチキャストからの移行を始めるよう求めています。[[3]](#ch55-ref-3) Configuration Manager の OSD は現在もサポートされており、MDT の退役の対象ではありません。[[5]](#ch55-ref-5)

配布ポイントは PXE 要求へ応答し、クライアントの MAC や SMBIOS（ファームウェアが持つ機種名やシリアル番号などのハードウェア情報）などから対象のシステムレコードを探し、配布されたタスクシーケンスと適合するブートイメージを選びます。未知のコンピューターを対象にする方針では、識別できない端末にも展開が始まり得るため、意図しない端末へ展開するリスクがあります。そこで、利用可能（Available）と必須（Required）の展開の使い分け、確認操作、対象の除外を設計します。[[6]](#ch55-ref-6)

Configuration Manager の PXE responder without WDS は、WDS を利用せず PXE 応答を提供できます。WDS 依存の PXE の、現在の移行先です。ただしこの responder が扱うのはユニキャストで、WDS 依存のマルチキャストをそのまま引き継ぐ機能ではありません。[[3]](#ch55-ref-3)

マルチキャストからユニキャストへ移る場合、端末数に比例して配布ポイントとネットワークの送信負荷が増えます。評価する項目は、イメージサイズ、同時台数、サイト間の回線、展開時間、配布ポイントのディスクと NIC、小さな展開ウェーブの規模です。PXE 応答を置き換えても、容量要件が同じになるとは限りません。2つの PXE 方式の違いを[図55-4](#figure-55-network-deployment-09)で比較します。

<a id="figure-55-network-deployment-09" name="figure-55-network-deployment-09"></a>

![図55-4 WDS を使う PXE と WDS を使わない PXE](../images/55-network-deployment-09.png)

**図55-4**　WDS を使う PXE と WDS を使わない PXE

[図55-4](#figure-55-network-deployment-09)では、WDS を使う PXE から WDS を使わない PXE responder へ移行すると、PXE 応答の処理元が WDS から配布ポイントの responder へ変わり、配布方式もマルチキャストからユニキャストへ切り替わることが分かります。WDS ロール、PXE、マルチキャストは次期 Windows Server で非推奨になる予定であるため、移行時にはユニキャスト化で増えるネットワークや配布ポイントの負荷と評価項目をあわせて見直します。

ブートイメージを更新したら、配布ポイントへ再配布する必要があります。サイトサーバーの内容と PXE 配布ポイントの内容が異なると、新しいドライバーを追加したつもりでも端末は古い WinPE で起動します。OS イメージ、タスクシーケンス、ブートイメージのそれぞれのバージョンと配布状態を確認します。[[6]](#ch55-ref-6)

UEFI クライアントは自身のアーキテクチャと一致するブートイメージ（x64 UEFI なら x64、Arm64 UEFI なら Arm64）だけを必要としますが、Configuration Manager で x64 BIOS クライアントを対象にする展開では配布ポイント上に x64 と x86 の両方のブートイメージが必要です[[6]](#ch55-ref-6)。一方で、Windows 11 バージョン 22H2 以降の ADK 用 Windows PE アドオンには 32ビット版の WinPE が含まれなくなり（32ビット版 WinPE の最終サポート版は Windows 10 バージョン 2004 用アドオン）[[6]](#ch55-ref-6)[[11]](#ch55-ref-11)、旧 RIS 時代の `startrom.com` のような 32ビット専用起動手順とも前提が異なります。

<a id="ch55-configuration-manager-osd-466dfd1" name="ch55-configuration-manager-osd-466dfd1"></a>

#### 2.3.2 コンテンツと展開方針のバージョン

展開で管理するバージョンは、導入する OS に加え、ブートイメージ、ADK/WinPE、NIC とストレージのドライバー、タスクシーケンス、応答ファイル、管理エージェント、配布ポイント上のコンテンツに及びます。これらはそれぞれ別に更新されるため、相互の対応を結び付けて管理します。サイトサーバー側が最新であっても、PXE 要求が参照する配布ポイントのコンテンツ更新が追いついているかは別に確かめる必要があります。[[6]](#ch55-ref-6)

ブートイメージへ NIC ドライバーを追加した場合は、そのイメージを更新し、配布ポイントへ再配布してから代表的なハードウェアで試します。OS 導入前の WinPE は導入済みの OS とは別にドライバーを持つので、導入済み OS の NIC ドライバーを更新しても、WinPE がネットワークへ接続できるようにはならないからです。どの段階でどのドライバーが使われるかを、あらかじめ明確にしておきます。

タスクシーケンスが参照する OS イメージを更新した場合は、既存端末へ配布した方針、新規端末の識別、ブートイメージの選択、配布状態を確認します。異なるサイトや配布ポイントでバージョンが混在すると、同じタスク名でも端末によって違う内容が展開され、結果が変わることがあるためです。

応答ファイルは画面を省略するだけの UI 設定ではありません。ディスクや OS、アカウント、ネットワークなどの構成に関わり、秘密が含まれる場合もあります。そのため、配布経路、取得主体、必要な資格情報、ログへ残る範囲を確認します。KB5074952（[3.2.3節](#ch55-wds-support-a8481fb)）は、RemoteInstall の共有にある Unattend.xml を取得する機構そのものを対象にしています。[[4]](#ch55-ref-4) そのため、ファイル名だけ変えて同じ安全でない取得を残しても、リスクは解決しません。

<a id="ch55-configuration-manager-osd-22cf903" name="ch55-configuration-manager-osd-22cf903"></a>

#### 2.3.3 誤った再イメージを避ける識別と承認

Configuration Manager は MAC や SMBIOS に基づいてシステムレコードを識別し、対象に配布されたタスクを探します。共有ドックや USB NIC を複数端末で使う場合、同じ MAC が別の端末に見えます。SMBIOS に重複がある場合も、別端末を同一の対象と認識する可能性があります。[[6]](#ch55-ref-6)

重複するハードウェア識別子（duplicate hardware identifiers）の管理と PXE 除外リストは、別の機能です。重複するハードウェア識別子の管理は、タスクシーケンスのポリシーを探すときに、登録した MAC アドレスを使わなくする設定です。SMBIOS の ID が一致する場合や、未知のコンピューター向けのポリシーがある場合は、その端末は起動します。一方、PXE 除外リストに載せた MAC の端末には、どの場合も PXE を応答しません。[[6]](#ch55-ref-6)

利用可能（Available）の展開は利用者の確認がある経路、必須（Required）の展開は利用者の介入なしに進み得る経路として区別します。端末の起動順をネットワーク優先にした状態で Required を広く配布すると、通常の再起動で OS を再導入する事故が起き得ます。PXE が正常に動くことは、意図した端末への展開が承認されたことを意味しません。

再配布のために PXE の履歴をクリアする操作は、次回の必須展開をもう一度走らせ、端末の既存データを消去する結果につながり得ます。障害調査ではまずログやレコードの読み取りだけで状況を確かめ、対象端末のデータ保全と業務所有者の承認が済む前に、単なる再試行として PXE 履歴のクリアや再配布を実行しないでください。

さらに詳しく：[3.2.3 ネイティブ WDS の hands-free 展開](#ch55-wds-support-a8481fb)、[3.2.4 2026年の変更の時系列](#ch55-wds-support-523b340)

<a id="ch55-autopilot-scope" name="ch55-autopilot-scope"></a>

### 2.4 Autopilot の役割とサーバーの展開

Windows Autopilot は、Windows クライアントの管理されたセットアップとプロビジョニングを簡素化する仕組みです。MDT 退役通知は、Autopilot と Configuration Manager OSD への移行を案内します。[[5]](#ch55-ref-5) ただし Autopilot の要件が対象に挙げるのは Windows 11、Windows 10、HoloLens で、Windows Server は含まれていません。[[16]](#ch55-ref-16) そのため、Windows Server の OS イメージを PXE でディスクへ適用する工程は、Autopilot の対象として扱いません。

OS を持つクライアントの初期セットアップ、管理登録、アプリケーションとポリシーの適用と、空ディスクへ Server OS を導入するベアメタル展開は異なります。既存 MDT の全手順を Autopilot へそのままインポートするインプレース移行はないという通知も、この違いを反映します。

サーバーの展開ではハードウェア、ファームウェア、RAID、ストレージ、ネットワーク、OS イメージ、応答ファイル、管理登録、役割の構成を組み合わせる別の設計が必要になります。クライアント中心のクラウド導入を選ぶときでも、サーバー用途として残る展開基盤を個別に評価します。

HTTP(S) Boot は別のファームウェアと展開の機能です。対応する端末、ネットワーク、展開製品では選択肢になり得ますが、KB5129631 は、Configuration Manager の PXE ベースの OS 展開の置き換えとして示すべきではないと明記しています。[[3]](#ch55-ref-3) 移行先を工程ごとに整理すると[図55-5](#figure-55-network-deployment-10)のようになります。

<a id="figure-55-network-deployment-10" name="figure-55-network-deployment-10"></a>

![図55-5 MDT 退役後の移行先は工程ごとに選ぶ](../images/55-network-deployment-10.png)

**図55-5**　MDT 退役後の移行先は工程ごとに選ぶ

[図55-5](#figure-55-network-deployment-10)に整理した移行先では、退役した MDT の役割を単一の製品で置き換えるのではなく工程ごとに分けます。空のディスクへ OS イメージを展開する工程は Configuration Manager OSD、クライアントのセットアップと管理登録の工程は Windows Autopilot が移行先になります。一方、Autopilot の要件に Windows Server は含まれないため、サーバーのベアメタル展開は別の構成を組み合わせて設計します。なお、HTTP(S) Boot は PXE ベースの OS 展開の置き換えとしては位置付けられていません。

さらに詳しく：[3.2.4 2026年の変更の時系列](#ch55-wds-support-523b340)

<a id="ch55-deployment-network" name="ch55-deployment-network"></a>

### 2.5 ネットワークとセキュリティの前提

ネットワークブートでは、DHCP が UDP 67/68、TFTP が UDP 69、PXE／BINL などの応答が UDP 4011 を使います。WDS サーバーのファイアウォールでは UDP 67、69、4011 を許可します。[[9]](#ch55-ref-9) TFTP は UDP 69 で要求を受けますが、データは動的に割り当てた高いポートから送るため、69 を開けるだけでは足りません。[[10]](#ch55-ref-10) TFTP は認証を持ちません。Windows Server 2025 の WDS では、読み取りを許す範囲（`ReadFilter`）が既定で `boot` と `tmp` の配下に限られています（[画面55-4](#ch55-screen-verify-49-11)）。転送するブロックの大きさ（`MaximumBlockSize`）は既定では未設定で、クライアントと交渉して決まります（同画面）。

後続の展開では Server Message Block（SMB）や HTTP(S)、管理製品の固有通信を使います。起動前、WinPE、導入後で通信の主体と必要なポートが変わるので、全工程を 1つのポート一覧では表せません。PXE 起動で端末とサーバーが交わす通信の順序は、[図55-6](#figure-55-network-deployment-11)に示します。

<a id="figure-55-network-deployment-11" name="figure-55-network-deployment-11"></a>

![図55-6 PXE 起動で端末が交わす通信](../images/55-network-deployment-11.png)

**図55-6**　PXE 起動で端末が交わす通信

[図55-6](#figure-55-network-deployment-11)のとおり、PXE クライアントはまず DHCP Discover で PXE クライアントであることを知らせ（①）、DHCP サーバーから Offer と ACK で IP アドレスを受け取ります（②）。DHCP サーバーと別筐体で動く WDS サーバーも既定（`UseDhcpPorts = 1`）では UDP 67 で待ち受けており、ブロードキャストの Discover に対して起動プログラム名を含まない Offer（`PXEClient` の通知）を返して PXE サーバーの存在を知らせます。IP アドレスを得た後、端末は WDS サーバーの UDP 4011 へ proxyDHCP 要求を送り（③）、アーキテクチャに対応する起動プログラム名を proxyDHCP 応答の ACK で受け取ります（④）。最後に端末は TFTP（UDP 69 での要求受付と動的ポートでのデータ転送）で起動プログラムを取得します（⑤⑥）。ここまでが起動プログラムの取得であり、その後に WinPE が起動したかどうかは別段階です。

WDS サービス（`svchost.exe` 上の `WDSServer`）は、既定では TFTP（UDP 69）と PXE（UDP 4011）に加えて DHCP のポート（UDP 67）にもバインドします。同じサーバー上で DHCP サーバーロールも稼働させるときの設定は、[2.5.1節](#ch55-observe-wds-dhcp-ports)の表にまとめています。[[7]](#ch55-ref-7)

クライアントは最初の DHCP Discover に、PXE クライアントであることを示す Option 60（`PXEClient:...`）とアーキテクチャを示す Option 93 を入れて送信します。WDS サーバーは、IP 取得後に届く UDP 4011 の proxyDHCP 要求に対し、Option 93 に応じたネットワークブートプログラム（NBP）のパスを proxyDHCP ACK で返します。たとえば x86 BIOS（Option 93 が `0`）の端末には `boot\x86\wdsnbp.com`、x64 UEFI（Option 93 が `7`）の端末には `boot\x64\wdsmgfw.efi` を案内し、端末はそのファイルを TFTP で取得します。この通信は[図55-2](#figure-55-network-deployment-01)の①のブート要求と②の IP・起動コードの応答に当たり、③のブートイメージの取得より前の段階です。

複数のサブネットへ Configuration Manager の PXE を提供する場合、DHCP オプションで PXE サーバーを案内する方法はサポートされません。ルーターの IP helper（DHCP の要求を別のサブネットのサーバーへ中継する機能）で、PXE 要求を PXE 対応の配布ポイントへ転送します。DHCP サービスと、WDS を使わない PXE responder を同じサーバーに置く場合は、レジストリ `HKLM\Software\Microsoft\SMS\DP` の `DoNotListenOnDhcpPort`（DWORD）を `1` にし、DHCP オプション 60 を `PXEClient` に設定して、SCCMPXE サービスと DHCP サービスを再起動します。[[6]](#ch55-ref-6)

WDS は、[Active Directory Domain Services](../GLOSSARY.md#term-ad-ds)（AD DS）と統合する構成と、統合しないスタンドアロン構成で動かせます。AD DS に事前登録（prestage）したコンピューターオブジェクトは「既知のコンピューター」と呼ばれ、MAC アドレスまたは Universally Unique Identifier（UUID）で PXE 要求元の端末と結び付けられます。[[12]](#ch55-ref-12) WDS の応答方針（`AnswerClients`）は、既知のコンピューターだけに応答するか、未知のコンピューターにも応答して管理者の承認を求めるかを決めます。PXE 要求は端末の識別子を伝えるだけで認証を行わないので、この方針が、意図しない端末への展開を止める最初の条件になります（[4.3.2節](#ch55-screen-verify-49-07-a-section)）。

AD DS と統合する構成では、WDS は PXE 要求元の端末を AD DS のコンピューターアカウントと照合し、未知の端末にはインストールの中でコンピューターアカウントを作れます。[[7]](#ch55-ref-7) ほとんどの場面では、AD DS と統合する構成が推奨されています。[[13]](#ch55-ref-13) 照合とアカウント作成の動作は、`wdsutil /Set-Server` の次の設定で決まります。[[7]](#ch55-ref-7)

| 設定（`wdsutil /Set-Server`） | 決めること |
| --- | --- |
| `/PrestageUsingMAC` | AD DS にコンピューターアカウントを作るときに端末を識別する値。`Yes` ではグローバル一意識別子（GUID）/UUID の代わりに MAC アドレスを使う |
| `/BannedGuidPolicy` | 識別に使わない GUID の一覧。一覧にある GUID の端末は MAC アドレスで識別する |
| `/DomainSearchOrder` | AD DS でコンピューターアカウントを探す相手。`GCOnly`（[グローバルカタログ](../GLOSSARY.md#term-gc)）か `DCFirst`（[DC](../GLOSSARY.md#term-dc)）を選ぶ |
| `/PreferredDC`、`/PreferredGC` | WDS が使う DC とグローバルカタログサーバー |
| `/NewMachineNamingPolicy` | 未知の端末に付けるコンピューター名の形式（例：`%61Username%#`） |
| `/NewMachineOU /type` | 新しいコンピューターアカウントを作る場所。`Serverdomain`（WDS サーバーのドメイン）、`Userdomain`（インストールを行う利用者のドメイン）、`UserOU`（その利用者の[組織単位](../GLOSSARY.md#term-ou)（OU））、`Custom`（`/OU` で指定した OU） |
| `/NewMachineDomainJoin` | 事前登録されていない端末を、インストール中にドメインへ参加させるか。既定は `Yes` |

事前登録は `wdsutil /Add-Device` で行い、`/ID` に GUID/UUID か MAC アドレスを指定します。同じコマンドで、次の項目を設定します。

| 設定 | 内容 |
| --- | --- |
| `/ReferralServer` | 端末が起動プログラムとブートイメージを TFTP で取得する WDS サーバー |
| `/BootProgram` | 端末が取得する起動プログラム（`RemoteInstall` からの相対パス） |
| `/WdsClientUnattend` | WDS クライアントに渡す応答ファイル（同上） |
| `/OU` | アカウントを作る OU。既定は既定のコンピューターコンテナー |
| `/User`、`/JoinRights` | ドメインへ参加させる利用者と、その権限 |

`/JoinRights:JoinOnly` では、利用者が端末をドメインに参加させる前に、管理者がアカウントをリセットする必要があります。`/JoinRights:Full` は、ドメインへの参加を含むフルアクセスを利用者に与えます。[[12]](#ch55-ref-12) 事前登録したコンピューターは `wdsutil /Get-Device` で、名前、MAC アドレス、UUID から探せます。探す範囲の既定はローカルのドメインで、`/forest:Yes` を付けると[フォレスト](../GLOSSARY.md#term-forest)全体を探します。[[14]](#ch55-ref-14) コンピューターアカウントの作成と参加の権限は、[第25章 2.2節](25-domain-join-secure-channel.md#ch25-join-delegation)の参加権限の委任と同じ考え方で絞ります。

PXE 起動を始める条件も、WDS 側で絞れます。`/PxePromptPolicy` は、既知のコンピューター（`/Known`）と新しいコンピューター（`/New`）のそれぞれについて、キーを押したときだけ PXE 起動する `OptIn`、常に PXE 起動する `NoPrompt`、Esc キーを押さない限り PXE 起動する `OptOut` のどれかを選びます。`OptIn` でキーを押さなければ、端末は次の起動デバイスへ進みます。`/Responsedelay` は、起動するクライアントに応答するまでの待ち時間（秒）で、事前登録したコンピューターには適用されません。[[7]](#ch55-ref-7) wdsutil set-server のリファレンスは、`/PxePromptPolicy` を Windows Server 2008 R2 だけに適用される設定として記載しています。[[7]](#ch55-ref-7) Windows Server 2025 の WDS（スタンドアロン構成で `/AnswerClients` を変えていない状態）で `wdsutil /Get-Server /Show:Config` を実行すると、`Boot Program Policy` に `Known client PXE prompt policy: OptIn` と `New client PXE prompt policy: OptIn` が表示されます。値は `HKLM\SYSTEM\CurrentControlSet\Services\WDSServer\Providers\WDSPXE\Providers\BINLSVC` の `KnownClientPxePromptPolicy` と `NewClientPxePromptPolicy`（どちらも `1`）に保存されています。

UEFI Secure Boot はブートコードの信頼確認に関係しますが、誤った正規イメージを誤った端末へ適用する運用ミスまで防ぐものではありません。承認されたタスクシーケンスでも対象コレクションが広すぎれば、既存端末を破壊します。起動コードの信頼と、展開の対象・権限は別に管理します。

`Unattend.xml` には、構成によって資格情報や機密設定が入ることがあります（[3.2.3節](#ch55-wds-support-a8481fb)の KB5074952 も、この応答ファイルの取得経路が対象です）。アクセスを限定し、必要な秘密を長期間配布共有へ置かず、展開時の資格情報を最小権限にします。管理者アカウントやドメイン全体の高権限資格情報を応答ファイルに埋め込む設計は避けます。

さらに詳しく：[3.2.3 ネイティブ WDS の hands-free 展開](#ch55-wds-support-a8481fb)、[3.3 設定値・既定値・上限の一覧](#ch55-settings-reference)

<a id="ch55-observe-wds-dhcp-ports" name="ch55-observe-wds-dhcp-ports"></a>

#### 2.5.1 DHCP 同居の有無と WDS 待ち受けポート・UseDhcpPorts の表示

WDS サーバー上での DHCP サーバーロールの同居有無、UDP 67／68／69／4011 の待ち受け状態、および `WDSPXE` プロバイダーの `UseDhcpPorts` レジストリ値（仕様は[3.3節](#ch55-settings-reference)）は、次のコマンドで表示できます。

```powershell
Get-WindowsFeature WDS,DHCP | Format-Table Name,InstallState -AutoSize
Get-NetUDPEndpoint | Where-Object LocalPort -in 67,68,69,4011 | Select-Object LocalAddress,LocalPort,@{n='Process';e={(Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).Name}} | Format-Table -AutoSize
$opt = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\WDSServer\Providers\WDSPXE' -ErrorAction SilentlyContinue; "WDSPXE UseDhcpPorts: $(if($opt){$opt.UseDhcpPorts}else{'(WDS not configured)'})"
```

<a id="ch55-screen-verify-49-09" name="ch55-screen-verify-49-09"></a>

![画面55-3 WDS/DHCP 機能状態、UDP 67/68/69/4011 待ち受け、WDSPXE UseDhcpPorts](../images/captures/VERIFY-55-09.png)

**画面55-3**　WDS/DHCP 機能状態、UDP 67/68/69/4011 待ち受け、WDSPXE UseDhcpPorts

[画面55-3](#ch55-screen-verify-49-09)の役割一覧では `DHCP` が `Available`（未導入）、`WDS` が `Installed` であり、このサーバーには DHCP サーバーロールが同居していないことが分かります。続く UDP エンドポイント一覧では、DHCP クライアント用の UDP 68 の待ち受けはなく、`svchost`（`WDSServer` サービス）が WDS サーバーの IPv4 アドレスの UDP 67・69・4011、および IPv6 ループバック／リンクローカルの UDP 69・4011 で待ち受けています。あわせて出力された `WDSPXE UseDhcpPorts: 1` が示すとおり、DHCP と別筐体の既定構成では WDS が UDP 67 にもバインドするため、[4.3.1節](#ch55-screen-verify-49-06-a-section)で確認したように `DHCP Discover` へ PXE 検出用の Offer を返せます。

| `UseDhcpPorts` の設定 | WDS が待ち受けるポート | 適する構成と動作の違い |
| --- | --- | --- |
| `1`（オン・既定：`/UseDhcpPorts:Yes`） | UDP `67`・`69`・`4011` | DHCP 別筐体の構成向け。WDS 自身が UDP 67 で `PXEClient` 通知の Offer を返す（DHCP 同居時は UDP 67 が競合） |
| `0`（オフ：`/UseDhcpPorts:No`＋`/DhcpOption60:Yes`） | UDP `69`・`4011` のみ（UDP 67 は DHCP サーバーが占有） | DHCP 同居構成向け。DHCP 側が Option 60 を返し、WDS は UDP 4011 の proxyDHCP で起動ファイルを案内する |

`/UseDhcpPorts` が切り替えるのは、PXE サーバーが DHCP のポート 67 へバインドするかどうかです。[画面55-3](#ch55-screen-verify-49-09)のとおり、WDS がバインドするのは UDP 67 で、DHCP も UDP 67/68 を使います。wdsutil set-server のリファレンスはこのポートを「TCP port 67」と記載しています。[[7]](#ch55-ref-7)

<a id="ch55-observe-wds-tftp-udp-endpoints" name="ch55-observe-wds-tftp-udp-endpoints"></a>

#### 2.5.2 WDSTFTP の読み取り許可パスと最大ブロックサイズ設定の表示

WDS サーバーの TFTP／PXE 待ち受けプロセス（`OwningProcess`）と、`WDSTFTP` プロバイダーの読み取り許可フィルター（`ReadFilter`）および最大ブロックサイズ（`MaximumBlockSize`）の設定値は、次のコマンドで表示できます。

```powershell
Get-NetUDPEndpoint -LocalPort 67,69,4011 -ErrorAction SilentlyContinue | Select-Object LocalAddress,LocalPort,OwningProcess | Format-Table -AutoSize
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\WDSServer\Providers\WDSTFTP' -ErrorAction SilentlyContinue | Select-Object ReadFilter,MaximumBlockSize | Format-List
```

<a id="ch55-screen-verify-49-11" name="ch55-screen-verify-49-11"></a>

![画面55-4 Get-NetUDPEndpoint（67/69/4011）と WDSTFTP レジストリ設定](../images/captures/VERIFY-55-11.png)

**画面55-4**　Get-NetUDPEndpoint（67/69/4011）と WDSTFTP レジストリ設定

[画面55-4](#ch55-screen-verify-49-11)の UDP エンドポイント出力では、UDP 67・69・4011 のすべてが同一のプロセス ID（`3940`、`WDSServer` をホストする `svchost.exe`）によって保持されています。続く `WDSTFTP` キーでは、`ReadFilter` が既定の `{\boot\*, \tmp\*, boot\*, tmp\*}` となっており、認証を持たない TFTP による読み取りが起動用フォルダーと一時フォルダー配下だけに制限され、`RemoteInstall` 上の他の共有ファイルが任意に取得されないようになっています。また `MaximumBlockSize` は空（未設定）であり、既定の上限のもとでクライアントと `blksize` オプション（[画面55-6a](#ch55-screen-verify-49-06-a)では `1432`）を交渉する動作になります。経路上の VPN やファイアウォールで断片化パケットが破棄されて WinPE 転送が途中で止まる場合は、このブロックサイズ設定も調査対象に含めます（[4.5節](#ch55-deployment-diagnostics)）。

実機で確かめる：[4.3.1 BIOS のクライアントの PXE 起動（DHCP・4011・TFTP）](#ch55-screen-verify-49-06-a-section)、[4.3.2 PXE Response タブと wdsutil による応答条件の確認](#ch55-screen-verify-49-07-a-section)

<a id="ch55-wds-dependencies" name="ch55-wds-dependencies"></a>

### 2.6 WDS 依存の発見と移行の受入れ条件

WDS ロールがインストールされたサーバーだけを棚卸ししても、依存の全体は見えません。カスタム WinPE 内の WDS クライアント API、`WinPE-WDS-Tools`、`wdsutil`、スクリプト、マルチキャスト、Configuration Manager の WDS ベース PXE といった間接依存まで洗い出してください。[[3]](#ch55-ref-3)

BitLocker の Network Unlock も WDS に依存します。Network Unlock は、WDS のロールが入り `WDSServer` サービスが動いているサーバーと、WDS サーバーとは別の DHCP サーバーを要件とします。WDS 自体の構成は要りません。クライアントは UEFI の DHCP ドライバーで IPv4 アドレスを得ます。その後、ネットワーク鍵を含むベンダー固有の DHCP 要求をブロードキャストします。WDS サーバー上の Network Unlock のプロバイダーは、この要求を復号して応答します。プロバイダーが使えないと、BitLocker は次のキー保護機能へ切り替わり、通常は Trusted Platform Module（TPM）と PIN を使うロック解除画面が出ます。[[15]](#ch55-ref-15) PXE 展開に WDS を使っていなくても、`BitLocker-NetworkUnlock` の機能が入ったサーバーは棚卸しの対象に入れます。

PXE responder without WDS へ移る場合は、PXE 要求、複数サブネット、UEFI/BIOS、ブートイメージ、OS コンテンツ、管理ポイント、対象識別、ユニキャスト容量、失敗時の再試行を検証します。WDS を無効にして一台で PXE が成功しても、既存の全サイトと大量展開が同じ条件で成立するとは限らないためです。

MDT からの移行では、タスクと依存するスクリプトを業務要件に分解し、その用途を Configuration Manager OSD とクライアントの Autopilot のどちらが支えるかを判断します。[2.4節](#ch55-autopilot-scope)のとおり、Server のベアメタル展開は、クライアントのプロビジョニングに自動的には置き換えられません。

移行の受入れ条件には、正しい端末だけを展開すること、正しい OS とドライバーを適用すること、秘密を安全でない方法で配布しないこと、必要な管理と更新が導入後に成立すること、障害時の記録とデータ保全が可能であることを含めます。確かめるときは、起動環境の提供、OS 適用、管理登録、業務準備の4つを別々に検証します。どれか1つが成功しても、ほかが成功しているとは限らないためです。

Server 2025 で WDS を維持する期間を決めるため、その OS のライフサイクル、適用する更新、現在使っている個別シナリオのサポートを記録します。移行の間はサポート中のバージョンの WDS を使い続けられますが、そのバージョンのライフサイクルと WDS のセキュリティの指針に従う必要があります。[[3]](#ch55-ref-3) WDS のロールが使えても、非サポートのメディアの boot.wim やネイティブ hands-free が継続して使えるわけではありません。一方、将来の非推奨化の通知は、サポート中の移行用基盤が、通知の時点で削除されることを意味しません。

移行完了の判定では、WDS を呼び出す間接依存が残っていないことも確認します。PXE 応答だけを移して、カスタム WinPE の WDS API やマルチキャストを残す場合、次期 Windows Server での WDS 非推奨化の計画に対して、依存はまだ解消していません。

検証の記録には、展開元 Server のバージョンと、導入する OS のバージョンの両方を残します。[画面55-1a](#ch55-screen-verify-49-01-a)のように、Server 2025上で WDS ロールが動くことは、Server 2025 のメディア boot.wim 展開がサポートされる根拠になりません。

さらに詳しく：[3.2 WDS のサポートの範囲と2026年の変更](#ch55-wds-support)、[3.3 設定値・既定値・上限の一覧](#ch55-settings-reference)

実機で確かめる：[4.5 ネットワーク展開が止まった段階を確認する](#ch55-deployment-diagnostics)

<a id="ch55-observations" name="ch55-observations"></a>

### 2.7 状態の確認に使う値とコマンド

ネットワーク OS 展開の稼働状態や停止段階を切り分ける際は、WDS サーバーの構成・サービス状態、待ち受けポートと DHCP 同居設定、登録済みイメージ、クライアント側の PXE 応答を組み合わせて確認します。主な値と確認手段は次のとおりです。

| 値・状態 | 意味 | 確認方法・コマンド | 関連する節 |
| --- | --- | --- | --- |
| WDS サーバーの OS・構成と `WDSServer` の状態 | WDS ロールの導入状態、応答方針（`Answer clients`）、サービス稼働状態 | `wdsutil /Get-Server /Show:Config`、`Get-Service WDSServer` | [2.1.1節](#ch55-screen-verify-49-01-a-section)、[2.2.1節](#ch55-observe-wds-service-bootimage) |
| ブートイメージとインストールイメージ | 登録済み起動用イメージ（アーキテクチャ別）と OS イメージグループ | `wdsutil /Get-AllImages /Show:Boot`、`Get-WdsBootImage` | [2.2.1節](#ch55-observe-wds-service-bootimage)、[4.2.1節](#ch55-screen-verify-49-03-a-section) |
| UDP 67／69／4011 と `UseDhcpPorts`・`ReadFilter` | DHCP 同居時のポート分離と TFTP 読み取り許可範囲・ブロックサイズ | `Get-NetUDPEndpoint`、`WDSPXE\UseDhcpPorts`、`WDSTFTP\ReadFilter` | [2.5.1節](#ch55-observe-wds-dhcp-ports)、[2.5.2節](#ch55-observe-wds-tftp-udp-endpoints) |
| DHCP による IP 取得と PXE 応答 | IP アドレス取得と起動サーバー・起動ファイル名の案内受信を分けて判別する | PXE 起動画面、`pktmon`／`tshark`（[画面55-6a](#ch55-screen-verify-49-06-a)） | [4.3.1節](#ch55-screen-verify-49-06-a-section)、[4.5節](#ch55-deployment-diagnostics) |
| `AllowHandsFreeFunctionality` と Diagnostics/Debug ログ | 2026年4月更新以降のネイティブ hands-free 展開の無効化状態と拒否記録 | `WdsImgSrv\Unattend` レジストリ、`Microsoft-Windows-Deployment-Services-Diagnostics/Debug` | [3.2.3節](#ch55-wds-support-a8481fb)、[4.4.2節](#ch55-screen-verify-49-05-section) |

<a id="ch55-details" name="ch55-details"></a>

## 3. 詳細：ネットワーク展開を支える内部の構造と動作

<a id="ch55-legacy-ris" name="ch55-legacy-ris"></a>

### 3.1 歴史的背景：RIS の仕組み

前提：[2.1 RIS から現在のネットワーク展開へ](#ch55-deployment-roles)

旧環境の GPO と [SYSVOL](../GLOSSARY.md#term-sysvol) には、Remote Installation Services（RIS）の設定やファイルが残っていることがあります。現行環境の起動と OS 適用は、現在のネットワーク展開の構成に沿って判断します（[2.1節](#ch55-deployment-roles)）。

<a id="ch55-legacy-ris-c8fd92c" name="ch55-legacy-ris-c8fd92c"></a>

#### 3.1.1 RIS のアーキテクチャ

旧 RIS では、PXE ファームウェアが DHCP を使って IP アドレスと起動サーバーを探し、TFTP で起動コードを取得しました。BINL がクライアント要求と認証・設定確認を処理し、OSChooser の Client Installation Wizard が利用者へ認証とインストールの選択肢を提示しました。クライアントは GUID または MAC アドレスを RIS サーバーへ送り、サーバーがそれを記録しました。[[1]](#ch55-ref-1)

Group Policy Object Editor の RIS サーバー側拡張は、利用者へ Automatic Setup、Custom Setup、Restart、Maintenance and Troubleshooting などの選択肢を見せるかどうかを GPO へ保存しました。RIS サーバーは利用者に対応する方針を読み、メニューの選択肢を絞り込みました。このうち Custom Setup は、コンピューター名と、ディレクトリのどこにコンピューターアカウントを作るかを利用者が決める選択肢です。[[1]](#ch55-ref-1) OS を持たない端末自身が通常の Windows Group Policy エンジンでユーザーポリシーを処理していたわけではありません。この拡張の実体は `rigpsnap.dll` でした。[[1]](#ch55-ref-1) Windows Server 2025 の DC には `%windir%\System32\rigpsnap.dll` がなく、MMC のスナップインの登録にも Remote Installation Services の拡張がありません。現行の[グループポリシー管理エディター](../GLOSSARY.md#term-gpo-editor)には RIS の選択肢を編集する拡張が登録されておらず、旧 GPO に残った設定は SYSVOL の `oscfilter.ini`（[3.1.2節](#ch55-legacy-ris-efeb913)）で確認します。

Active Directory Domain Services（AD DS）は認証主体、コンピューターオブジェクト、利用者の対象 GPO と設定を管理します。SYSVOL は RIS の選択フィルターを含む GPO ファイルを提供します。RIS サーバーは起動コード、画面、インストールファイルを持ちます。AD DS、SYSVOL、RIS サーバーの役割を区別すると、AD に認証できるがイメージを取得できない、メニューが想定と違うが OS ファイルは正しい、という事象を分けて考えられます。これら3つの役割と、端末が最初に通る経路を[図55-7](#figure-55-network-deployment-05)に示します。

<a id="figure-55-network-deployment-05" name="figure-55-network-deployment-05"></a>

![図55-7 旧 RIS で AD DS・SYSVOL・RIS サーバーが持つもの](../images/55-network-deployment-05.png)

**図55-7**　旧 RIS で AD DS・SYSVOL・RIS サーバーが持つもの

[図55-7](#figure-55-network-deployment-05)が示すように、端末はまず DHCP サーバーから起動サーバーを知り（①）、RIS サーバーの TFTP で起動コードを取得します（②）。RIS サーバーの内部では、BINL の認証と設定の確認にドメインコントローラー（DC）内の AD DS 情報が使われ（③）、OSChooser が SYSVOL の GPO を読んで選択肢を絞ります（④）。そのため、AD に認証できるのにイメージを取得できないときは認証側ではなく RIS サーバーのインストールファイル側を疑い、メニューが想定と違うのに OS ファイルが正しいときは GPO と画面ファイルの側として切り分けられます。

Single Instance Store（SIS）は、同一内容のファイルを検出し、リンクのような構造を使って格納効率を改善する旧仕組みでした。SIS Groveler とフィルタードライバーを使いました。現在の WIM の単一インスタンス格納や Data Deduplication と同じ内部実装ではありません。旧 RIS での省容量機構は、現行の WinPE の要件ではありません。

<a id="ch55-legacy-ris-efeb913" name="ch55-legacy-ris-efeb913"></a>

#### 3.1.2 OSC、SIF、GPO の物理構造

OSChooser は `.osc` ファイルを画面として読み、OSCML でメニューなどを記述しました。Welcome、Choice、OSChoice などの画面と、SIF（Setup Information File、`.sif`）の導入条件が連携します。

GPO 側の `oscfilter.ini` は、GPO の SYSVOL 側のフォルダー（[第42章 3.2節](42-core-group-policy.md#ch42-gpt-versions)）にある `User\Microsoft\RemoteInstall` などに置かれ、Choice 画面にある選択肢を提示するかどうかを記録しました。`[Choice]` セクションの `OSAUTO`、`CUSTOM`、`RESTART`、`TOOLS` の 4つのキーが、Automatic Setup、Custom Setup、Restart、Maintenance and Troubleshooting に当たります。GPO で未構成ならそのキーを外し、有効なら `1`、無効なら `0` を書きます。RIS 拡張は `Choice.osc` を書き換えず、変わるのは `oscfilter.ini` だけです。[[1]](#ch55-ref-1)

旧環境の GPO に RIS の設定が残っているかは、SYSVOL の `Policies` フォルダーから `oscfilter.ini` を探すと分かります（例：`Get-ChildItem \\<ドメイン名>\SYSVOL\<ドメイン名>\Policies -Recurse -Filter oscfilter.ini`）。見つかったファイルのパスにある GUID が、その設定を持つ GPO です。

画面（`.osc`）とポリシーによる許可（`oscfilter.ini`）は別々に保存されます。画面ファイルを編集して選択肢を追加しても、利用者に適用される GPO フィルターによって表示されない場合があります。

旧 RIS の起動経路は `startrom.com`、OSChooser 用のローダー、SIF 取得、メニュー選択を経てセットアップローダーへ制御を渡しました。現在の UEFI 起動と WinPE では同じバイナリ名や旧 x86 の引数形式は使われませんが、起動コードから展開環境へ制御を渡す段階は現在の構成にも残っています。

管理者が GPO で選択を許しても、RIS サーバーに画面とセットアップに必要なファイルがあるとは限りません。画面、許可、セットアップの情報の保存先と、OSChooser がそれらを参照する順序を[図55-8](#figure-55-network-deployment-03)に示します。なお、この構成を現在の WinPE や WDS のファイル構成として扱うことはできません。

<a id="figure-55-network-deployment-03" name="figure-55-network-deployment-03"></a>

![図55-8 旧 RIS の選択画面・ポリシー・セットアップ](../images/55-network-deployment-03.png)

**図55-8**　旧 RIS の選択画面・ポリシー・セットアップ

[図55-8](#figure-55-network-deployment-03)では、旧 RIS で画面を決める情報と選択を許可する情報が別々の場所に置かれる構成を示しています。許可は DC の SYSVOL にある oscfilter.ini に、画面は RIS サーバーの .osc ファイルに、セットアップの情報は同じく RIS サーバーの SIF に保存されます。OSChooser は画面の内容と GPO の許可を照合して選択肢を提示し、選ばれた項目に対応する SIF に従って旧セットアップを進めます。

<a id="ch55-wds-support" name="ch55-wds-support"></a>

### 3.2 WDS のサポートの範囲と2026年の変更

前提：[2.1 RIS から現在のネットワーク展開へ](#ch55-deployment-roles)、[2.2 現在のネットワーク OS 展開の段階](#ch55-pxe-winpe-flow)

[2.2節](#ch55-pxe-winpe-flow)の段階のうち、PXE の応答とブートイメージの配布を行う代表例が WDS です。WDS のサポートは、ロールそのもの、メディアの boot.wim を使う Windows Setup、ネイティブの hands-free 展開で扱いが違い、2026年の変更もそれぞれ別の対象に及びます。

<a id="ch55-wds-support-c3f51b2" name="ch55-wds-support-c3f51b2"></a>

#### 3.2.1 ロールとカスタム PXE

WDS は、サポート中の Windows Server 2025 以前で利用できます。カスタムブートイメージを PXE で起動する用途は引き続き利用でき、メディアの `boot.wim` にかかる制約の対象外です。Windows 11 のメディアの `boot.wim` を使うエンドツーエンド展開は WDS では非サポートですが、カスタム WinPE の起動自体は継続できます。[[2]](#ch55-ref-2)

ただし2026年9月の通知では、次期 Server で WDS ロール、サービス、管理ツール、API、WDS 提供の PXE、マルチキャスト、関連する WinPE-WDS-Tools の非推奨化が予定されています（[3.2.4節](#ch55-wds-support-523b340)）。[[3]](#ch55-ref-3) カスタム起動が現在動いても、WDS への依存を新しく増やすと後で移行する量が増えるため、新規の依存は避けます。

<a id="ch55-wds-support-b4ebbc2" name="ch55-wds-support-b4ebbc2"></a>

#### 3.2.2 メディアの boot.wim と Windows Setup の WDS モード

インストールメディアの `boot.wim` を使う Windows Setup の WDS モードがサポートされるかは、**配布する OS**と **WDS サーバーの OS**の 2軸で決まります[[2]](#ch55-ref-2)。

| 配布する OS | WDS サーバーが Windows Server 2022 以前 | WDS サーバーが Windows Server 2025 |
| --- | --- | --- |
| Windows 11 | 非サポート・ブロック（古い Windows 10／Server の `boot.wim` を使う回避も非サポート） | 非サポート（「A media driver your computer needs is missing」エラーが発生し得る） |
| Windows Server 2025 | 非サポート・ブロック（どの版のメディア `boot.wim` でも不可） | 非サポート |
| Windows Server 2022 | Windows 10／Server 2016・2019・2022 の `boot.wim` は非推奨（警告付き、ブロックなし）。Windows 11 の `boot.wim` は非サポート | 非サポート（サーバー側の条件としてメディア `boot.wim` 自体が非サポート） |
| Windows Server 2016・2019 | 対応する `boot.wim` の組み合わせあり（OS ライフサイクルと併せて確認） | 非サポート |

このように、配る OS ごとの対応表に加えて、Windows Server 2025 上の WDS ではサーバー側の条件としてメディアの `boot.wim` 自体が非サポートになるため、配る OS と WDS サーバーの OS の両方を確かめます[[2]](#ch55-ref-2)。

表のとおり、インストールメディアの boot.wim を使う場合は配る OS ごとに「非サポート（ブロック）」「非サポート」「非推奨（警告付き）」と扱いが分かれますが、カスタム boot.wim はこの制限の影響を受けません。Windows Server 2022 を配る場合でも、Windows 11 の boot.wim を使うと非サポートになります。これとは別に、WDS サーバー自身が Windows Server 2025 の場合もサーバー側の OS 条件としてメディアの boot.wim が非サポートになる点に注意が必要です。なお、Windows Server 2016 と 2019 を展開する場合は、対応する boot.wim の組み合わせを OS のライフサイクルとあわせて個別に確かめます [[2]](#ch55-ref-2)。

管理ツールや `wdsutil` 上では、Windows Server 2025 の WDS サーバーに Windows Server 2022 などのインストールメディアに含まれるイメージを登録すること自体は成功します（[4.4.1節](#ch55-screen-verify-49-04-a-section)）。しかし、WDS にイメージを追加できることと展開がサポートされることは別で、扱いは上の表のとおりです。[[2]](#ch55-ref-2)

カスタム `boot.wim` のワークフロー（例として MDT や Configuration Manager）とネットワーク共有からの Windows Setup は、メディアの `boot.wim` の制限を受けず動作します。[[2]](#ch55-ref-2) ただし MDT 自体は退役しているため、後継基盤への移行が必要です（[3.2.4節](#ch55-wds-support-523b340)）。

実機で確かめる：[4.4.1 Windows Server 2022 のメディアのブート イメージを WDS に追加する](#ch55-screen-verify-49-04-a-section)

<a id="ch55-wds-support-a8481fb" name="ch55-wds-support-a8481fb"></a>

#### 3.2.3 ネイティブ WDS の hands-free 展開

KB5074952 は 2026-01-13 公開、2026-04-14 のフェーズ2更新を含みます。対象は、ネイティブ WDS が RemoteInstall 上の Unattend.xml を利用する hands-free 展開です。応答ファイルが、認証されない安全でないリモートプロシージャコール（[RPC](../GLOSSARY.md#term-rpc)）経路で取得されると、同じネットワーク上の攻撃者がこのファイルを傍受できます。その結果、資格情報や機密設定が公開され、資格情報窃取やコード実行のリスクが生じます。[[4]](#ch55-ref-4) この漏えいの経路を[図55-9](#figure-55-network-deployment-08)に示します。

<a id="figure-55-network-deployment-08" name="figure-55-network-deployment-08"></a>

![図55-9 hands-free 展開の応答ファイルが漏れる経路](../images/55-network-deployment-08.png)

**図55-9**　hands-free 展開の応答ファイルが漏れる経路

[図55-9](#figure-55-network-deployment-08)のように、WDS サーバー上の Unattend.xml が認証されない RPC 経路を通って展開中の端末へ渡る際（①②）、同じネットワーク上の攻撃者が通信を傍受して資格情報や機密設定を入手できてしまいます（③④）。このリスクへの対策は、次の段落のとおりです。

2026-04-14 以降の Windows 更新を導入した環境では、この hands-free シナリオは既定で無効となり、サポート対象外になります[[4]](#ch55-ref-4)。レジストリ変更などで動作を再有効化してもサポートは戻らず、認証されない RPC 経路からの資格情報漏えいリスクが残るため、再有効化ではなく Configuration Manager OSD や別方式への移行を選びます。

KB5074952 による警告とエラーは、イベントログの `Microsoft-Windows-Deployment-Services-Diagnostics/Debug` チャネルに記録されます。[[4]](#ch55-ref-4) この Debug ログは既定では無効（`IsEnabled` が `False`）であるため、無効のままではブロックや警告の記録を確認できません。hands-free 展開への依存や失敗の有無を調査するときは、あらかじめこのログを有効にしておきます（既定状態の確認は[4.4.2節](#ch55-screen-verify-49-05-section)）。

この脆弱性と変更は Configuration Manager の OSD 全体へ同じ形で適用されるわけではありません。Configuration Manager が WDS を boot.wim と NBP（ネットワークブートプログラム）の提供に使う構成は、ネイティブ WDS のこの Unattend.xml 配布機構に依存しないためです[[4]](#ch55-ref-4)。ただし WDS に依存する PXE やマルチキャストは、次期 Windows Server の非推奨化計画では別途移行対象となります。

実機で確かめる：[4.4.2 hands-free の設定値と Debug ログの状態](#ch55-screen-verify-49-05-section)

<a id="ch55-wds-support-523b340" name="ch55-wds-support-523b340"></a>

#### 3.2.4 2026年の変更の時系列

MDT の退役、ネイティブ WDS の hands-free 展開の無効化、WDS ロールと PXE の非推奨化は、日付と対象が別の出来事です。これらを時系列で整理したものが[図55-10](#figure-55-network-deployment-02)です。

<a id="figure-55-network-deployment-02" name="figure-55-network-deployment-02"></a>

![図55-10 2026年の異なる変更](../images/55-network-deployment-02.png)

**図55-10**　2026年の異なる変更

[図55-10](#figure-55-network-deployment-02)から読み取れるように、2026年の変更と告知は、対象と性質がそれぞれ異なります。実際に使えなくなる変更（MDT の退役と hands-free 展開のフェーズ 2）と、準備のための更新や将来予定（フェーズ 1 や WDS ロール・PXE の非推奨化）は区別して捉える必要があります。Windows Server 2025 以前では WDS ロール自体は引き続き利用でき、ただちに削除されるわけではありません。

2026-01-06更新の Microsoft 通知は MDT の即時退役を明示しており、更新、修正、サポート、将来の Windows 互換更新の提供は終了しています。既存の MDT 環境がその日に突然起動不能になるわけではありませんが、新規設計の後継基盤としては Configuration Manager OSD や Windows Autopilot を選びます。[[5]](#ch55-ref-5)

2026-01-13 の KB5074952 フェーズ1 では、hands-free のリスクを記録するイベントと、安全な挙動を選ぶ仕組みが導入されました。2026-04-14 以降の更新では安全な既定が適用され、この hands-free 展開が無効・非サポートとなりました。既定が変わるのは、2026-04-14 になったときではなく、その日以降に公開された更新を入れたときです。[[4]](#ch55-ref-4)

2026-09-21 公開の KB5129631 は、次期 Windows Server から、WDS ロールと PXE 機能を非推奨にする計画の事前通知です。サポート中の Server 2025 以前での WDS の利用可能性とライフサイクルは、その通知で直ちに変更されません。具体的な将来リリースと削除の時期は、通知では示されていません。[[3]](#ch55-ref-3)

非推奨と削除は同義ではありません。非推奨は、新規設計の推奨ではなくなりますが、対象製品のサポート期間内は製品のライフサイクルに従って使えてサポートもされる段階です。削除は機能が製品からなくなる段階で、将来の OS のバージョンで起こり、次の LTSC（Long-Term Servicing Channel、長期サービスチャネル）のこともあれば数リリース先のこともあります。[[3]](#ch55-ref-3) WDS の機能に関する次の3つの変更は、対象も時期もそれぞれ別です。[[3]](#ch55-ref-3)[[4]](#ch55-ref-4) 1つ目は 2021年に Windows 11 以降でメディアの `boot.wim` を WDS モードで使う Windows Setup が非推奨になったこと、2つ目は 2026年4月以降の更新でネイティブ hands-free 展開が非サポートになったこと、3つ目は次期 Windows Server で WDS ロール自体が非推奨になる予定であることです。これら3つをまとめて「WDS 廃止」と呼べる1つの変更はありません。

<a id="ch55-settings-reference" name="ch55-settings-reference"></a>

### 3.3 設定値・既定値・上限の一覧

前提：[2.2 現在のネットワーク OS 展開の段階](#ch55-pxe-winpe-flow)、[2.5節](#ch55-deployment-network)、[3.2 WDS のサポートの範囲と2026年の変更](#ch55-wds-support)

本章で扱うネットワーク起動のポート、DHCP オプション、WDS の設定値・既定値、およびサポート境界を次の表にまとめます。

| 項目・設定名 | 場所・プロトコル | 既定値・仕様・動作条件 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| `UDP 67`／`UDP 68` | DHCP サーバー待ち受け（67）・クライアント受信（68） | IP アドレスの割り当てに使います。WDS が UDP 67 にバインドする条件は `UseDhcpPorts` の行を参照します。 | [2.5節](#ch55-deployment-network) | [4.3.1節](#ch55-screen-verify-49-06-a-section)、[2.5.1節](#ch55-observe-wds-dhcp-ports) |
| `UDP 4011` | PXE／proxyDHCP（BINL）待ち受け | IP 取得後のクライアントからの proxyDHCP 要求に対し、アーキテクチャ別の起動プログラム名（`boot\x86\wdsnbp.com`、`boot\x64\wdsmgfw.efi` など）を返します。 | [2.5節](#ch55-deployment-network) | [4.3.1節](#ch55-screen-verify-49-06-a-section) |
| `UDP 69` および動的ポート | TFTP 要求受付（69）・データ転送（動的ポート） | UDP 69 で Read Request を受け、実際のブロック転送には動的に割り当てた高い UDP ポートを使います。 | [2.5節](#ch55-deployment-network) | [2.5.2節](#ch55-observe-wds-tftp-udp-endpoints) |
| DHCP `Option 60`／`Option 93` | DHCP Discover・Offer・ACK | `Option 60` は `PXEClient` 識別子、`Option 93` はクライアントのアーキテクチャ（`0`＝IA x86 BIOS、`7`＝EFI x64 など）を通知します。 | [2.5節](#ch55-deployment-network) | [4.3.1節](#ch55-screen-verify-49-06-a-section) |
| `UseDhcpPorts`／`DhcpOption60` | `HKLM\...\Services\WDSServer\Providers\WDSPXE`（`wdsutil /Set-Server`） | `UseDhcpPorts` の既定は `1`（`Yes`：UDP 67 にバインド）。DHCP 同居時の設定は[2.5.1節](#ch55-observe-wds-dhcp-ports)の表を参照します。 | [2.5節](#ch55-deployment-network) | [2.5.1節](#ch55-observe-wds-dhcp-ports) |
| `RpcPort` | `HKLM\SYSTEM\CurrentControlSet\Services\WDSServer\Parameters`（`wdsutil /Set-Server /RpcPort`） | クライアント要求を受ける TCP ポート [[7]](#ch55-ref-7)。Windows Server 2025 の WDS では `wdsutil /Get-Server /Show:Config` の `PXE Bind Policy` に `RPC port: 5040` と表示され（レジストリは `0x13b0`）、`WDSServer` サービスの `svchost.exe` が TCP 5040 で待ち受けます | [2.5節](#ch55-deployment-network) | — |
| `DoNotListenOnDhcpPort` | `HKLM\Software\Microsoft\SMS\DP`（`REG_DWORD`） | Configuration Manager の WDS なし PXE responder を DHCP と同居させるときに `1` を設定し、DHCP Option 60 に `PXEClient` を指定して両サービスを再起動します [[6]](#ch55-ref-6)。 | [2.5節](#ch55-deployment-network) | — |
| `AnswerClients`／`Pending Device Policy` | WDS サーバー構成（`wdsutil /Set-Server`） | 初期構成前は `Answer clients: No`、`Policy: Disabled`。未知端末に管理者承認を求めると、承認されるまで NBP が待機し上限回数超過でタイムアウトします。 | [2.5節](#ch55-deployment-network) | [2.1.1節](#ch55-screen-verify-49-01-a-section)、[4.3.2節](#ch55-screen-verify-49-07-a-section) |
| `PxePromptPolicy`／`Responsedelay` | WDS サーバー構成（`wdsutil /Set-Server`） | `PxePromptPolicy` は既知と新しいクライアントのそれぞれに `OptIn`（キーを押したときだけ）、`NoPrompt`（常に）、`OptOut`（Esc キーを押さない限り）を設定します。リファレンスは `PxePromptPolicy` を Windows Server 2008 R2 だけに適用される設定として記載していますが、Windows Server 2025 の WDS にも設定があり、既定値は既知・新規とも `OptIn` と表示されます（`BINLSVC` の `KnownClientPxePromptPolicy`・`NewClientPxePromptPolicy` が `1`）。`Responsedelay` は応答までの待ち秒数で、事前登録したコンピューターには適用されません（[画面55-7a](#ch55-screen-verify-49-07-a)では `0`）。 | [2.5節](#ch55-deployment-network) | [4.3.2節](#ch55-screen-verify-49-07-a-section) |
| `PrestageUsingMAC`／`DomainSearchOrder`／`NewMachineOU`／`NewMachineDomainJoin` | WDS サーバー構成（`wdsutil /Set-Server`）、AD DS と統合する構成 | 端末の識別（GUID/UUID か MAC）、コンピューターアカウントを探す相手（`GCOnly` か `DCFirst`）、新しいアカウントの作成先を決めます。`NewMachineDomainJoin` の既定は `Yes` です。 | [2.5節](#ch55-deployment-network) | — |
| イメージの `Priority` | ブートイメージ／インストールイメージ | 既定は `500000`。ブートイメージは 4つのアーキテクチャ別ストア（`x86`、`x64`、`arm64`、`arm`）、インストールイメージはイメージグループ単位で管理します。 | [2.2節](#ch55-pxe-winpe-flow) | [4.2.1節](#ch55-screen-verify-49-03-a-section) |
| `ReadFilter`／`MaximumBlockSize` | `HKLM\...\Services\WDSServer\Providers\WDSTFTP` | `ReadFilter` の既定は `{\boot\*, \tmp\*, boot\*, tmp\*}`（TFTP 読み取り許可範囲）。`MaximumBlockSize` 未設定時は既定の上限でクライアントと `blksize` を交渉します。 | [2.5節](#ch55-deployment-network) | [4.5節](#ch55-deployment-diagnostics)、[2.5.2節](#ch55-observe-wds-tftp-udp-endpoints) |
| `AllowHandsFreeFunctionality` | `HKLM\...\Services\WdsServer\Providers\WdsImgSrv\Unattend` | 未設定時は適用済み更新の既定に従い、2026-04-14 以降の更新適用後はネイティブ WDS の hands-free 展開が既定で無効かつ非サポートになります。 | [3.2.3節](#ch55-wds-support-a8481fb) | [4.4.2節](#ch55-screen-verify-49-05-section) |
| `Microsoft-Windows-Deployment-Services-Diagnostics/Debug` | Windows イベントログ | 既定は `IsEnabled: False`（無効）。KB5074952 による hands-free 関連の警告・エラーを確認する際は事前の有効化が必要です。 | [3.2.3節](#ch55-wds-support-a8481fb) | [4.4.2節](#ch55-screen-verify-49-05-section) |

<a id="ch55-hands-on" name="ch55-hands-on"></a>

## 4. 実機で確かめる：WDS とネットワーク展開の動作・設定による違い

<a id="ch55-ho-tools" name="ch55-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

本章の実機確認では、WDS サーバー（例：`srv01.ad.example.com`）上で次の道具を使います。

| 種類 | 道具 |
| --- | --- |
| 管理コンソール | `wdsmgmt.msc`（WDS 管理コンソール） |
| コマンド | `wdsutil`、`dism`、`reg query` |
| PowerShell | `ServerManager`・`WDS`・`NetTCPIP` モジュール、`Get-WinEvent` |
| パケット記録と解析 | `pktmon`、`tshark` |

これらのコマンドや管理コンソールの実行には WDS サーバーのローカル Administrators 権限が必要です（AD 統合モードでサーバー構成や DHCP 承認を変更する場合は、ドメイン側の対応する管理権限も必要です）。

コマンド例で使う主な表記と役割は次のとおりです。

| 表記の例 | 役割 |
|---|---|
| `srv01.ad.example.com` | WDS ロール（`WDSServer`）を稼働させる展開サーバー |
| `E:\sources\boot.wim`、`E:\sources\install.wim` | WDS サーバーにマウントした Windows Server インストールメディア内のイメージ |
| `WS2022`、`WS2022boot.wim` | イメージ登録挙動の検証用に作成し、確認後に削除する試験用グループ名・ファイル名 |
| `$env:TEMP\pxe.etl`、`$env:TEMP\pxe.pcapng` | PXE 起動パケット確認のために一時作成し、確認後に削除するキャプチャファイル |

複数の機能にまたがる症状は、[第70章 1.3節](70-troubleshooting-diagnostics.md#ch70-symptom-reference)の症状から切り分けます。

次の表に、本章の確認で状態を変える操作と戻し方をまとめます。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| `wdsutil /Add-ImageGroup`・`wdsutil /Add-Image` によるイメージの追加 | `RemoteInstall` 配下にイメージが格納され、PXE 起動した端末の起動・展開候補が増えます。 | 試験用のグループ名・ファイル名を控え、他の配布や進行中の展開が参照していないことを確認したうえで [4.4.1節](#ch55-screen-verify-49-04-a-section)末尾の `wdsutil /Remove-Image`（イメージ名・種別・アーキテクチャ・ファイル名を指定）と `wdsutil /Remove-ImageGroup /ImageGroup:WS2022` で削除してください。 |
| PXE Response 設定の変更（`wdsmgmt.msc` または `wdsutil /Set-Server /AnswerClients`・`/AutoaddPolicy`） | 既知・未知のクライアントに対する PXE 応答の可否と管理者承認待ちの動作が変わります。 | 変更前の `wdsutil /Get-Server /Show:Config` の表示を控え、確認後に元の応答設定へ戻して再度 `/Show:Config` で照合してください。 |
| `Stop-Service WDSServer`／`Start-Service WDSServer` によるサービス停止・再開 | 停止中は同じ WDS サーバーを使うすべての PXE 応答・TFTP 転送・管理操作が止まります。 | 進行中の展開がないことを確かめてから実施し、確認後はただちに `Start-Service WDSServer` を実行して `Status` が `Running` に戻ったことを確認してください。 |
| `pktmon` によるパケット記録の開始と停止 | キャプチャ中はパケット記録が有効になり ETL ファイルが生成されます。 | 確認後は必ず `pktmon stop` で記録を停止し、不要になったキャプチャファイルを削除してください。 |

<a id="ch55-observe-pxe-winpe-flow" name="ch55-observe-pxe-winpe-flow"></a>

### 4.2 ブート イメージとインストール イメージを確認する

WDS の管理コンソールと `wdsutil` を使い、WinPE の起動と OS の適用に使う二種類のイメージが別々に管理されていることを確かめます（[2.2節](#ch55-pxe-winpe-flow)）。

<a id="ch55-screen-verify-49-03-a-section" name="ch55-screen-verify-49-03-a-section"></a>

#### 4.2.1 WDS 管理コンソールと wdsutil によるイメージの確認

関連する説明：[2.2節](#ch55-pxe-winpe-flow)

WDS 管理コンソールを開き、あわせてコマンドからブートイメージとインストールイメージの登録内容を参照するコマンド例です。

```powershell
wdsmgmt.msc
wdsutil /Get-AllImages /Show:Boot
wdsutil /Get-AllImages /Show:Install
```

<a id="ch55-screen-verify-49-03-a" name="ch55-screen-verify-49-03-a"></a>

![画面55-5a WDS 管理コンソールの Boot Images](../images/captures/VERIFY-55-03-a.png)

**画面55-5a**　WDS 管理コンソールの Boot Images

<a id="ch55-screen-verify-49-03-b" name="ch55-screen-verify-49-03-b"></a>

![画面55-5b ブート イメージのプロパティ（General）](../images/captures/VERIFY-55-03-b.png)

**画面55-5b**　ブート イメージのプロパティ（General）

<a id="ch55-screen-verify-49-03-c" name="ch55-screen-verify-49-03-c"></a>

![画面55-5c Install Images のイメージ グループ](../images/captures/VERIFY-55-03-c.png)

**画面55-5c**　Install Images のイメージ グループ

<a id="ch55-screen-verify-49-03-d" name="ch55-screen-verify-49-03-d"></a>

![画面55-5d インストール イメージのプロパティ（General）](../images/captures/VERIFY-55-03-d.png)

**画面55-5d**　インストール イメージのプロパティ（General）

WDS の管理コンソール（`wdsmgmt.msc`）でサーバーの `Boot Images` と `Install Images` を開くと、[画面55-5a](#ch55-screen-verify-49-03-a)〜[画面55-5d](#ch55-screen-verify-49-03-d)のようになります（例として Windows Server 2025 のメディアのイメージを登録した状態です）。[画面55-5a](#ch55-screen-verify-49-03-a)は `Boot Images` で、`x64` に `Microsoft Windows Setup (amd64)` の1件があり、Status は `Online`、Expanded Size は `2429 MB`、OS Version は `10.0.26100`、Priority は既定値の `500000` です。[画面55-5b](#ch55-screen-verify-49-03-b)はそのプロパティの `General` タブで、Image type が `Boot Image`、Architecture が `x64`、File name が `boot.wim` であり、タブは `General` と `Version` の2つです。

[画面55-5c](#ch55-screen-verify-49-03-c)は `Install Images` 配下のイメージグループ `ImageGroup1` で、`Windows Server 2025 SERVERSTANDARD` が `x64`、`24872 MB`、`10.0.26100` として登録されています。[画面55-5d](#ch55-screen-verify-49-03-d)のプロパティでは Image type が `Install Image`、Image group が `ImageGroup1`、File name が `install.wim` となり、タブは `General`、`Version`、`Filters`、`User Permissions` の4つです。`wdsutil /Get-AllImages /Show:Boot` と `/Show:Install` でも同様に、ブートイメージは 4つのアーキテクチャ別ストア（`x86`、`x64`、`arm64`、`arm`）に分かれ、インストールイメージはイメージグループとセキュリティ記述子定義言語（SDDL）形式のセキュリティ記述子付きで出力されます。これにより、2種類のイメージが独立した構造と権限で管理されていることを確認できます。

<a id="ch55-observe-deployment-network" name="ch55-observe-deployment-network"></a>

### 4.3 PXE 起動の通信と応答条件を確認する

PXE 起動のパケット記録から、DHCP で IP アドレスを取得する段階と、UDP 4011 の応答で起動ファイル名が案内される段階をそれぞれ確認します。あわせて、WDS が応答する端末の範囲を[2.5節](#ch55-deployment-network)と PXE Response タブの設定で照合します。

<a id="ch55-screen-verify-49-06-a-section" name="ch55-screen-verify-49-06-a-section"></a>

#### 4.3.1 BIOS のクライアントの PXE 起動（DHCP・4011・TFTP）

関連する説明：[2.5節](#ch55-deployment-network)

この確認は、[4.3.2節](#ch55-screen-verify-49-07-a-section)で説明する応答方針の操作（`wdsutil /Set-Server /AnswerClients`）を先に使います。試験用の WDS サーバーで、下のコードの `/AnswerClients:All` で PXE 応答を一時的に有効にしてから、`pktmon` で PXE 起動時のパケットを取得して PCAPNG 形式へ変換し、`tshark` で DHCP・UDP 4011（proxyDHCP）・TFTP の通信を表示します。応答設定を変えると同じサーバーを参照する端末の PXE 起動に影響するため、変更前の表示を控え、確認が終わったら控えた値へ戻し（変更前が `Answer clients: No` なら末尾の `/AnswerClients:None`）、一時ファイルを削除してください。

```powershell
# 検証中のみ PXE 応答を有効化する（変更前の状態は wdsutil /Get-Server /Show:Config で控えておく）
$tshark = 'C:\Program Files\Wireshark\tshark.exe'
$etl    = Join-Path $env:TEMP 'pxe.etl'
$pcap   = Join-Path $env:TEMP 'pxe.pcapng'
wdsutil /Set-Server /AnswerClients:All
pktmon start --capture --pkt-size 0 --file-name $etl
# 試験端末をネットワーク起動した後、記録を停止して変換・表示する
pktmon stop
pktmon etl2pcap $etl --out $pcap
& $tshark -r $pcap -Y 'frame.number <= 54 && (dhcp || tftp || udp.port == 4011)'
& $tshark -r $pcap -Y 'dhcp.option.dhcp == 1' -c 1 -V -O dhcp |
    Select-String 'Option: \(60\)|Option: \(93\)|Option: \(97\)|Vendor class|Client System|Client Identifier|Client UUID|Message Type|Class Identifier|Architecture|GUID|Machine Identifier|Option: \(77\)|User Class' -Context 0,2
& $tshark -r $pcap -Y 'frame.number <= 54 && (udp.srcport == 4011 || (dhcp && udp.srcport == 67))' -V -O dhcp |
    Select-String 'Message type|Your .client. IP|Next server|Boot file name|Server host name|Option: \(60\)|Option: \(43\)|Option: \(54\)|Source Port'

# 確認後の片付け（変更前が Answer clients: No の場合。ほかの値だったときは控えた値へ戻す。一時キャプチャファイルを削除する）
wdsutil /Set-Server /AnswerClients:None
Remove-Item -LiteralPath $etl, $pcap -Force -ErrorAction SilentlyContinue
```

<a id="ch55-screen-verify-49-06-a" name="ch55-screen-verify-49-06-a"></a>

![画面55-6a BIOS のクライアントの PXE 起動（DHCP・4011・TFTP）](../images/captures/VERIFY-55-06-a.png)

**画面55-6a**　BIOS のクライアントの PXE 起動（DHCP・4011・TFTP）

<a id="ch55-screen-verify-49-06-b" name="ch55-screen-verify-49-06-b"></a>

![画面55-6b 最初の Discover のオプション（x86 BIOS）](../images/captures/VERIFY-55-06-b.png)

**画面55-6b**　最初の Discover のオプション（x86 BIOS）

<a id="ch55-screen-verify-49-06-c" name="ch55-screen-verify-49-06-c"></a>

![画面55-6c WDS サーバーの応答（Next server と Boot file name）](../images/captures/VERIFY-55-06-c.png)

**画面55-6c**　WDS サーバーの応答（Next server と Boot file name）

DHCP サーバーと別筐体の WDS サーバーで PXE 起動の通信を記録し、先頭 54 フレームのうち `dhcp || tftp || udp.port == 4011` に当たるものを表示した結果が[画面55-6a](#ch55-screen-verify-49-06-a)です。`frame.number <= 54` は、起動プログラムの転送が終わる `Data`（Block 22）のフレームまでに表示を絞る条件です。クライアントからのブロードキャストの `DHCP Discover`（`0.0.0.0` → `255.255.255.255`）に対し、UDP 67 で待ち受ける WDS サーバーが `Offer` を返し、クライアントはブロードキャストで `DHCP Request` を送ります（別筐体の DHCP サーバーがユニキャストでクライアントへ返した応答は、WDS サーバー上のキャプチャには現れません。ブロードキャストになるかユニキャストになるかはクライアントのブロードキャストフラグにも依存します）。DHCP サーバーから IP アドレスを得た後、クライアントは WDS サーバーの UDP 4011 へユニキャストの `proxyDHCP Request` を送り、`proxyDHCP ACK` を受け取ります。続いて `TFTP Read Request`（`boot\x86\wdsnbp.com`、`blksize=1432`、`tsize=0`）、`Option Acknowledgement`（`tsize=30832`）、および `Data`（Block 1〜22）で起動プログラム本体が転送されます。

[画面55-6b](#ch55-screen-verify-49-06-b)は最初の `DHCP Discover` のオプションで、Option 93（Client System Architecture）が `IA x86 PC (0)`、Option 60（Vendor class identifier）が `PXEClient:Arch:00000:UNDI:002001` となっています（Option 77 の `User Class` には起動に使ったネットワークブート ROM の識別子が入ります）。[画面55-6c](#ch55-screen-verify-49-06-c)は WDS サーバーが返した2つの応答の比較で、`Next server` に WDS サーバーの IP アドレス、`Server host name` に WDS サーバーの FQDN が入っていますが、UDP 67 に対する最初の `Offer` では `Boot file name not given`（起動ファイル名なし）であり、UDP 4011 の `proxyDHCP ACK` で初めて `boot\x86\wdsnbp.com` が案内されています。これで[図55-6](#figure-55-network-deployment-11)で示した「UDP 67 の Offer は PXE サーバーの存在通知にとどまり、起動ファイル名は IP 取得後の UDP 4011 の proxyDHCP 応答で渡される」という順序をパケット上で確認できます。

| 画面 | 見る項目 | 写っている値 | 読み方 |
| --- | --- | --- | --- |
| [画面55-6a](#ch55-screen-verify-49-06-a) | フレーム 8 | `proxyDHCP ACK` | IP 取得後に UDP 4011 で返る応答 |
| [画面55-6a](#ch55-screen-verify-49-06-a) | フレーム 9、10 | `Read Request`（`boot\x86\wdsnbp.com`、`blksize=1432`）、`Option Acknowledgement`（`tsize=30832`） | TFTP で起動プログラムを要求し、転送サイズと交渉した値が決まる |
| [画面55-6a](#ch55-screen-verify-49-06-a) | フレーム 54 | `Data Packet, Block: 22 (last)` | 起動プログラムの転送の最後 |
| [画面55-6b](#ch55-screen-verify-49-06-b) | Option 93、Option 60 | `IA x86 PC (0)`、`PXEClient:Arch:00000:UNDI:002001` | BIOS の x86 クライアントであることを知らせる |
| [画面55-6c](#ch55-screen-verify-49-06-c) | 最初の応答 | `Next server IP address: 10.10.10.163`、`Boot file name not given` | UDP 67 の Offer は起動ファイル名を持たない |
| [画面55-6c](#ch55-screen-verify-49-06-c) | 2 つ目の応答 | `Boot file name: boot\x86\wdsnbp.com` | proxyDHCP ACK で起動ファイル名が渡る |

<a id="ch55-screen-verify-49-07-a-section" name="ch55-screen-verify-49-07-a-section"></a>

#### 4.3.2 PXE Response タブと wdsutil による応答条件の確認

関連する説明：[2.5節](#ch55-deployment-network)

PXE 自体は安全な認証済みの展開プロトコルではなく、MAC や SMBIOS は識別の手掛かりにすぎません。WDS では、[画面55-7a](#ch55-screen-verify-49-07-a)〜[画面55-7d](#ch55-screen-verify-49-07-d)のように、PXE に応答する相手を方針で限定できます。[[6]](#ch55-ref-6)[[7]](#ch55-ref-7) 応答設定を変更すると同じサーバーを参照する端末の PXE 起動に影響するため、確認後は元の応答方針へ戻します。

```powershell
wdsmgmt.msc
wdsutil /Get-Server /Show:Config | Select-String 'Answer clients|Answer only known|Pending Device Policy' -Context 0,1 | ForEach-Object { $_.Line; $_.Context.PostContext }
(Get-WdsBootImage | Measure-Object).Count
```

<a id="ch55-screen-verify-49-07-a" name="ch55-screen-verify-49-07-a"></a>

![画面55-7a PXE Response タブ（どのクライアントにも応答しない）](../images/captures/VERIFY-55-07-a.png)

**画面55-7a**　PXE Response タブ（どのクライアントにも応答しない）

<a id="ch55-screen-verify-49-07-b" name="ch55-screen-verify-49-07-b"></a>

![画面55-7b 既知と未知の端末に応答し、未知の端末に承認を求める設定](../images/captures/VERIFY-55-07-b.png)

**画面55-7b**　既知と未知の端末に応答し、未知の端末に承認を求める設定

<a id="ch55-screen-verify-49-07-c" name="ch55-screen-verify-49-07-c"></a>

![画面55-7c Pending Devices（承認待ちの端末）の一覧](../images/captures/VERIFY-55-07-c.png)

**画面55-7c**　Pending Devices（承認待ちの端末）の一覧

<a id="ch55-screen-verify-49-07-d" name="ch55-screen-verify-49-07-d"></a>

![画面55-7d 同じ方針を wdsutil で読む](../images/captures/VERIFY-55-07-d.png)

**画面55-7d**　同じ方針を wdsutil で読む

WDS の管理コンソールでサーバーのプロパティを開き、`PXE Response` タブを選ぶと、[画面55-7a](#ch55-screen-verify-49-07-a)のようになります。3つの方針（応答停止、既知のクライアント限定、既知と未知の両方へ応答）のうち `Do not respond to any client computers` が選ばれており、この状態では `Require administrator approval for unknown computers` は灰色で無効表示になります。既知のクライアントとは、事前登録（prestage）されたコンピューターです。[[7]](#ch55-ref-7) 下の `PXE Response Delay` は `/Responsedelay` に当たる応答の待ち秒数で、ここでは `0` です。[画面55-7b](#ch55-screen-verify-49-07-b)は `Respond to all client computers (known and unknown)` を選び、承認を要求するチェックを入れた状態です。この設定では、未知のコンピューターは保留の一覧に入り、管理者が要求ごとに承認または拒否します。クライアントのネットワークブートプログラムは承認を待つ間サーバーへの問い合わせを続け、決められた回数を超えるとタイムアウトするため、管理者が承認した端末だけが起動処理を続行します。[[7]](#ch55-ref-7) [画面55-7c](#ch55-screen-verify-49-07-c)は `Pending Devices` のノードで、この時点では一覧は空です。

同じ方針は `wdsutil /Get-Server /Show:Config` の出力からも確認できます。[画面55-7d](#ch55-screen-verify-49-07-d)は `Answer clients`・`Answer only known`・`Pending Device Policy` に当たる行と、その次の 1 行を抽出した出力の一部です。`Answer clients` の次の行が `Answer only known` にも一致するため、`Answer only known clients: No` は 2 回表示されます。`Answer clients: No`、`Answer only known clients: No`、`Pending Device Policy` の `Policy: Disabled` と表示され、[画面55-7a](#ch55-screen-verify-49-07-a)の状態（応答しない、承認を求めない）に当たります。最後の行の `0` は、`Get-WdsBootImage` で数えた登録済みブートイメージの数です（[2.2.1節](#ch55-observe-wds-service-bootimage)と同じ状態）。`wdsutil` では `/AnswerClients` と `/AutoaddPolicy` で設定します。[[7]](#ch55-ref-7) PXE 要求は MAC や SMBIOS で端末を識別するだけで認証は行わないため、未知の端末への応答を承認制にすると、意図しない端末への展開を管理者の操作で止められます。

| WDS の PXE 応答設定（`wdsutil /Set-Server` の指定） | 既知の端末（事前登録済み） | 未知の端末（未登録） | 起動時の挙動と切り替え例 |
| --- | --- | --- | --- |
| 応答しない（オフ：`/AnswerClients:None`、[画面55-7a](#ch55-screen-verify-49-07-a)） | 応答しない | 応答しない | DHCP の IP 取得後に起動サーバー案内が届かずタイムアウト |
| 既知の端末のみ応答（オン：`/AnswerClients:Known`） | proxyDHCP で NBP を案内して起動 | 応答しない | 事前登録のない端末からの PXE 起動を遮断 |
| 全端末に応答＋未知は承認待ち（オン：`/AnswerClients:All /AutoaddPolicy /Policy:AdminApproval`、[画面55-7b](#ch55-screen-verify-49-07-b)） | そのまま NBP を案内して起動 | `Pending Devices` に入り管理者承認まで待機 | 承認された端末だけ WinPE へ進み、未承認は上限超過でタイムアウト |

応答がオンの状態で案内される起動ファイルは、端末のファームウェア（DHCP Option 93）によって切り替わります。BIOS（Option 93 = `0`）では `boot\x86\wdsnbp.com`、x64 UEFI（Option 93 = `7`）では `boot\x64\wdsmgfw.efi` が返されるため、UEFI 端末の検証では x64 ブートイメージと UEFI 起動ファイルの両方がそろっているかを確認します。検証で設定を変えた後は、`wdsutil /Set-Server /AnswerClients:None` など元の応答方針へ戻して `/Show:Config` で照合してください。

<a id="ch55-observe-wds-support" name="ch55-observe-wds-support"></a>

### 4.4 WDS のイメージ登録と無人展開の設定を確認する

メディアのイメージ登録の挙動と、hands-free 展開に関わるレジストリおよび診断ログの状態を確認します。イメージの登録に成功しても、その組み合わせでの展開がサポートされるとは限りません（[3.2節](#ch55-wds-support)）。

<a id="ch55-screen-verify-49-04-a-section" name="ch55-screen-verify-49-04-a-section"></a>

#### 4.4.1 Windows Server 2022 のメディアのブート イメージを WDS に追加する

関連する説明：[3.2.2節](#ch55-wds-support-b4ebbc2)

> [!WARNING]
> 以下の手順は WDS サーバーにイメージグループとイメージを追加して状態を変更します。確認後は末尾の片付けコマンドで試験用のブートイメージとイメージグループ `WS2022` を削除してください。

マウントした Windows Server 2022 メディア（`E:`）からブートイメージを追加し、イメージグループ作成の前後でインストールイメージ追加の成否を比較するコマンドです。

```powershell
(Get-CimInstance Win32_OperatingSystem).Caption
Get-Item E:\sources\boot.wim, E:\sources\install.wim | Select-Object FullName, Length | Format-Table -AutoSize
wdsutil /Get-AllImages /Show:Boot | Select-String 'Total number'
wdsutil /Add-Image /ImageFile:E:\sources\boot.wim /ImageType:Boot /Filename:WS2022boot.wim
wdsutil /Add-Image /ImageFile:E:\sources\install.wim /ImageType:Install /ImageGroup:WS2022
```

<a id="ch55-screen-verify-49-04-a" name="ch55-screen-verify-49-04-a"></a>

![画面55-8a Windows Server 2022 のメディアのブート イメージを WDS に追加する](../images/captures/VERIFY-55-04-a.png)

**画面55-8a**　Windows Server 2022 のメディアのブート イメージを WDS に追加する

追加後のブートイメージ一覧を確認し、続けてイメージグループ `WS2022` を作成してからインストールイメージを追加・確認するコマンドです。

```powershell
wdsutil /Get-AllImages /Show:Boot
wdsutil /Add-ImageGroup /ImageGroup:WS2022
wdsutil /Add-Image /ImageFile:E:\sources\install.wim /ImageType:Install /ImageGroup:WS2022
wdsutil /Get-AllImages /Show:Install
```

<a id="ch55-screen-verify-49-04-b" name="ch55-screen-verify-49-04-b"></a>

![画面55-8b 追加されたブート イメージ（/Show:Boot）](../images/captures/VERIFY-55-04-b.png)

**画面55-8b**　追加されたブート イメージ（/Show:Boot）

<a id="ch55-screen-verify-49-04-c" name="ch55-screen-verify-49-04-c"></a>

![画面55-8c イメージ グループを作ってインストール イメージを追加する](../images/captures/VERIFY-55-04-c.png)

**画面55-8c**　イメージ グループを作ってインストール イメージを追加する

<a id="ch55-screen-verify-49-04-d" name="ch55-screen-verify-49-04-d"></a>

![画面55-8d 追加されたインストール イメージ（4つのエディション）](../images/captures/VERIFY-55-04-d.png)

**画面55-8d**　追加されたインストール イメージ（4つのエディション）

Windows Server 2025 で動く WDS サーバーに、Windows Server 2022 のメディア（`E:`）の `boot.wim` と `install.wim` を `wdsutil` で追加すると、[画面55-8a](#ch55-screen-verify-49-04-a)〜[画面55-8d](#ch55-screen-verify-49-04-d)のようになります。[画面55-8a](#ch55-screen-verify-49-04-a)は、`E:\sources\boot.wim`（414,658,108バイト）と `E:\sources\install.wim`（4,340,202,461バイト）を確認し、追加前は `Total number of boot images: 0` であることを示しています。続く `wdsutil /Add-Image /ImageFile:E:\sources\boot.wim /ImageType:Boot /Filename:WS2022boot.wim` は `The command completed successfully.` となります。一方、`wdsutil /Add-Image /ImageFile:E:\sources\install.wim /ImageType:Install /ImageGroup:WS2022` は、指定したイメージグループ `WS2022` がまだ存在しないため `Error Code: 0xC102020C`（`Group not found.`）で失敗します。[画面55-8b](#ch55-screen-verify-49-04-b)の `/Show:Boot` では、追加されたブートイメージが `x64` の `Microsoft Windows Setup (amd64)`（File name `WS2022boot.wim`、Priority `500000 (Default)`）1件であることが分かります。

[画面55-8c](#ch55-screen-verify-49-04-c)のように先に `wdsutil /Add-ImageGroup /ImageGroup:WS2022` でグループを作ってから同じ `install.wim` を追加すると成功し、[画面55-8d](#ch55-screen-verify-49-04-d)の `/Show:Install` にはグループ `WS2022` 配下に `SERVERSTANDARD`、`SERVERDATACENTERCORE`、`SERVERDATACENTER`、`SERVERSTANDARDCORE` の4エディションが登録されます。このようにツール上はメディアの `boot.wim` も登録できますが、3.2.2節で説明したとおり Windows Server 2025 上の WDS でメディアの `boot.wim` を使う展開は非サポートです。[[2]](#ch55-ref-2)

確認が終わったら、追加した試験用ブートイメージとイメージグループ（配下のインストールイメージを含む）を削除します。

```powershell
wdsutil /Remove-Image /Image:"Microsoft Windows Setup (amd64)" /ImageType:Boot /Architecture:x64 /Filename:WS2022boot.wim
wdsutil /Remove-ImageGroup /ImageGroup:WS2022
```

| 画面 | 見る項目 | 写っている値 | 読み方 |
| --- | --- | --- | --- |
| [画面55-8a](#ch55-screen-verify-49-04-a) | `Total number of boot images` | `0`（追加前） | 追加前のブートイメージは 0 件 |
| [画面55-8a](#ch55-screen-verify-49-04-a) | `boot.wim` の追加 | `The command completed successfully.` | ブートイメージは登録できる |
| [画面55-8a](#ch55-screen-verify-49-04-a) | `install.wim` の追加（グループなし） | `Error Code: 0xC102020C`、`Group not found.` | イメージグループがないと追加できない |
| [画面55-8b](#ch55-screen-verify-49-04-b) | `Boot Images for x64` | `Microsoft Windows Setup (amd64)`、`File name: WS2022boot.wim`、`Priority: 500000 (Default)` | 追加したブートイメージが x64 に 1 件ある |
| [画面55-8c](#ch55-screen-verify-49-04-c) | `Add-ImageGroup`、`Add-Image` | どちらも `The command completed successfully.` | グループを作ると `install.wim` を追加できる |
| [画面55-8d](#ch55-screen-verify-49-04-d) | `Image Group WS2022` | `Image count: 4`、`Windows Server 2022 SERVERSTANDARD`、`SERVERDATACENTERCORE` | グループ配下にイメージが並ぶ（画面には先頭の 2 件が写る） |

<a id="ch55-screen-verify-49-05-section" name="ch55-screen-verify-49-05-section"></a>

#### 4.4.2 hands-free の設定値と Debug ログの状態

関連する説明：[3.2.3節](#ch55-wds-support-a8481fb)

KB5074952 に関わる `Unattend` レジストリキーの値と、`Microsoft-Windows-Deployment-Services-Diagnostics/Debug` チャネルの有効状態を確かめます。

イベントビューアー（`eventvwr.msc`）で `Debug` ログを開くには、メニューの `View` → `Show Analytic and Debug Logs`（表示 → 分析およびデバッグログの表示）にチェックを入れます。続けて左ペインの `Applications and Services Logs`（アプリケーションとサービスログ）→ `Microsoft` → `Windows` → `Deployment-Services-Diagnostics` → `Debug` を開きます（同じ階層の `Admin` と `Operational` には、WDS クライアントのログを有効にしたときのエラーと情報が記録されます。`wdsutil /Set-Server /WdsClientLogging /Enabled:Yes` で有効にし、既定のログレベルは `None` です）[[17]](#ch55-ref-17)。`Debug` ログは既定で無効になっているため、調査時は右クリックして `Enable Log`（ログの有効化）を選び、確認が終わったら `Disable Log`（ログの無効化）で元に戻してください。レジストリ値とログの有効状態をコマンドでまとめて調べる場合は、次を実行します。

```powershell
reg query HKLM\SYSTEM\CurrentControlSet\Services\WdsServer\Providers\WdsImgSrv\Unattend /v AllowHandsFreeFunctionality
reg query HKLM\SYSTEM\CurrentControlSet\Services\WdsServer\Providers\WdsImgSrv\Unattend
Get-WinEvent -ListLog 'Microsoft-Windows-Deployment-Services-Diagnostics/Debug' | Format-List LogName,IsEnabled,RecordCount
```

<a id="ch55-screen-verify-49-05" name="ch55-screen-verify-49-05"></a>

![画面55-9 hands-free の設定値と Debug ログの状態](../images/captures/VERIFY-55-05.png)

**画面55-9**　hands-free の設定値と Debug ログの状態

WDS サーバーで、KB5074952 が hands-free の動作を切り替える値として示す `AllowHandsFreeFunctionality` を `reg query` で確認すると、[画面55-9](#ch55-screen-verify-49-05)のとおり `ERROR: The system was unable to find the specified registry key or value.` となり、値は存在しません。[[4]](#ch55-ref-4) `Unattend` キー全体の一覧には `CommandLineUnattendPrecedence` と `Enabled` があり、どちらも `0x0` で、その下に `arm`、`arm64`、`x64`、`x86` のサブキーが並びます。`AllowHandsFreeFunctionality` が未設定のため動作は適用済み更新の既定に従い、2026-04-14 以降の更新が入っていれば hands-free は既定で無効かつ非サポートになります。[[4]](#ch55-ref-4) さらに `Get-WinEvent -ListLog` の出力では、`Microsoft-Windows-Deployment-Services-Diagnostics/Debug` の `IsEnabled` が `False` となっています。KB5074952 の警告とエラーはこの Debug ログに記録されるため、hands-free 要求の有無を切り分ける際は事前にログを有効化しておく必要があります。[[4]](#ch55-ref-4)

| ログ名（イベントビューアー上の場所） | ソース | 主な記録内容 | ここから分かること |
| --- | --- | --- | --- |
| `Deployment-Services-Diagnostics/Debug`（既定は無効・要有効化） | `Microsoft-Windows-Deployment-Services-Diagnostics` | KB5074952 に基づく安全でない RPC 経由の `Unattend.xml` 要求に対する警告・ブロック記録 | ネイティブ WDS の hands-free 展開が更新後の既定無効化で止められたか |
| `Deployment-Services-Diagnostics/Admin` | `Microsoft-Windows-Deployment-Services-Diagnostics` | WDS クライアントのエラー（`wdsutil /Set-Server /WdsClientLogging` で有効にしたとき）[[17]](#ch55-ref-17) | 展開中のクライアントのエラー |
| `Deployment-Services-Diagnostics/Operational` | `Microsoft-Windows-Deployment-Services-Diagnostics` | WDS クライアントの情報メッセージ（同上）[[17]](#ch55-ref-17) | 展開中のクライアントの情報メッセージ |

<a id="ch55-deployment-diagnostics" name="ch55-deployment-diagnostics"></a>

### 4.5 ネットワーク展開が止まった段階を確認する

障害は、端末がどの段階で止まったかによって、調べる場所が変わります。起動の段階ごとの症状と確認項目を[図55-11](#figure-55-network-deployment-12)に示します。

<a id="figure-55-network-deployment-12" name="figure-55-network-deployment-12"></a>

![図55-11 ネットワーク展開の障害を段階で切り分ける](../images/55-network-deployment-12.png)

**図55-11**　ネットワーク展開の障害を段階で切り分ける

[図55-11](#figure-55-network-deployment-12)のように、ネットワーク展開の切り分けは「① ブート要求」から「⑥ OS 導入後」まで起動の順に進めます。処理が止まった位置と現れる症状から該当の段階を特定し、その段階に対応する確認項目から原因を絞り込みます。

ブート要求への応答がない場合、物理ネットワーク、ファームウェアの起動方式、DHCP、IP helper、PXE responder、除外リスト、対象識別を調べます。WinPE がまだ起動していない段階の障害は、OS イメージのドライバーやドメインの GPO を変更しても解消しません。原因が別の層にあるためです。

逆に、WinPE まで起動した後に止まったなら、試験端末のファームウェア方式、WDS サーバーの OS、実際に配ったブートイメージの種類、配布先の OS を記録します。PXE に応答できたことは、Windows Setup の WDS モードがその組み合わせでサポートされる根拠にはなりません。ドライバーを追加する前に、[3.2節](#ch55-wds-support)のサポート範囲と照合します。

> [!WARNING]
> 以下の比較では `Stop-Service WDSServer` により WDS サービスを一時停止します。停止中は同じサーバーを使うすべての PXE 起動と TFTP 転送が止まるため、他の展開が動いていないことを確認のうえ実行し、確認後はただちに `Start-Service WDSServer` で `Running` に戻してください。本番の一次切り分けではサービスを止めず、`Get-Service WDSServer` の読み取りだけを実行してください。

```powershell
Get-Service WDSServer
Stop-Service WDSServer
Get-Service WDSServer
# クライアントの起動表示を比較した後、サービスを再開する
Start-Service WDSServer
Get-Service WDSServer
```

<a id="ch55-screen-verify-49-08-a" name="ch55-screen-verify-49-08-a"></a>

![画面55-10a WDS のサービスを止める](../images/captures/VERIFY-55-08-a.png)

**画面55-10a**　WDS のサービスを止める

<a id="ch55-screen-verify-49-08-b" name="ch55-screen-verify-49-08-b"></a>

![画面55-10b WDS を止めたときのクライアントの表示](../images/captures/VERIFY-55-08-b.png)

**画面55-10b**　WDS を止めたときのクライアントの表示

<a id="ch55-screen-verify-49-08-c" name="ch55-screen-verify-49-08-c"></a>

![画面55-10c WDS が動いているときのクライアントの表示](../images/captures/VERIFY-55-08-c.png)

**画面55-10c**　WDS が動いているときのクライアントの表示

<a id="ch55-screen-verify-49-08-d" name="ch55-screen-verify-49-08-d"></a>

![画面55-10d WDS のサービスを戻す](../images/captures/VERIFY-55-08-d.png)

**画面55-10d**　WDS のサービスを戻す

WDS サーバーで `WDSServer` サービスを停止し（[画面55-10a](#ch55-screen-verify-49-08-a)：`Running` から `Stop-Service WDSServer` 後に `Stopped`）、試験クライアントをネットワーク起動すると、[画面55-10b](#ch55-screen-verify-49-08-b)のようになります。起動画面の具体的な文言は端末の UEFI／BIOS やネットワークブート ROM の実装によって異なりますが、この画面の例（iPXE ROM の表示）では `net0` への IP アドレスとゲートウェイの割り当て（DHCP による IP 取得）までは成功している一方、起動サーバーと起動ファイル名の案内が届かず `Nothing to boot` で停止しています。

これに対して `WDSServer` が稼働している状態（[画面55-10c](#ch55-screen-verify-49-08-c)）では、同じ IP 取得に続いて起動サーバーのアドレスと起動ファイル名（`boot\x86\wdsnbp.com`）の案内を受け取り、TFTP で30,832バイト（[画面55-6a](#ch55-screen-verify-49-06-a)の `tsize` と一致）の NBP をダウンロードする段階まで進みます。[画面55-10d](#ch55-screen-verify-49-08-d)は `Start-Service WDSServer` でサービスを `Running` に戻した確認です。どの PXE ファームウェアであっても、ネットワーク起動が失敗したときは「DHCP で IP アドレスを得たか」と「PXE 応答で起動サーバーと起動ファイル名の案内を受けたか」の2段階を切り分けて確認します。

| `WDSServer` サービスの状態 | DHCP の IP 取得 | PXE 応答・NBP の TFTP 転送 | クライアント画面の表示 |
| --- | --- | --- | --- |
| 停止中（オフ・[画面55-10a](#ch55-screen-verify-49-08-a)） | 成功（IP アドレスを取得） | 応答なし（UDP 67/4011 待ち受け停止） | `Nothing to boot` で停止（[画面55-10b](#ch55-screen-verify-49-08-b)） |
| 稼働中（オン・[画面55-10d](#ch55-screen-verify-49-08-d)） | 成功（IP アドレスを取得） | 起動サーバーと NBP 名を受信し TFTP 転送完了 | NBP（30,832バイト）取得後に起動処理へ進む（[画面55-10c](#ch55-screen-verify-49-08-c)） |

起動コードは取得できるものの WinPE 転送で止まる場合は、TFTP のブロックサイズ、ウィンドウサイズ、ファイアウォール、パケット損失、NIC ファームウェア、ブートイメージのバージョンを調べます。大きいブロックへ設定すれば常に速くなるわけではなく、環境に応じた試験で最適な値を確かめます。[[6]](#ch55-ref-6)

WinPE は起動するもののディスクまたはネットワークが見えない場合は、その WinPE に必要なドライバーとアーキテクチャを確認します。OS イメージにドライバーが入っていることと、イメージを適用する前の WinPE でドライバーが使えることは別であり、前者があっても、適用前の WinPE がディスクやネットワークを認識できるとは限りません。

展開メニューにタスクシーケンスが出ない場合、端末識別、対象コレクション、管理ポイント、配布設定、サイト、ブートイメージの対応を確認します。現在の Configuration Manager は、システムレコードと展開の対象で出す方針を決めるため、旧 RIS の `oscfilter.ini` を探しても方針判定の診断にはなりません。

OS イメージ適用後に起動しない場合は、まず UEFI／BIOS と、GUID パーティションテーブル（GPT）／マスターブートレコード（MBR）の組み合わせを確認します。あわせてブート構成、ストレージドライバー、選択したディスク、イメージとハードウェアの適合も調べます。イメージの転送が成功しても適用後に起動できるとは限らないため、転送の完了だけで導入成功と判断せず、OS の起動後に管理登録、ドメイン参加、アプリケーション、更新、業務準備まで確かめてください。

2026年4月更新後にネイティブ hands-free だけ失敗する場合は、KB5074952 の安全な既定と該当ログを確認します。該当ログは `Microsoft-Windows-Deployment-Services-Diagnostics/Debug` で、安全でない接続での Unattend ファイルの要求を止めたという警告が記録されます。[[4]](#ch55-ref-4) このログは無効のままだと記録されないため、事前に有効にしておきます（[画面55-9](#ch55-screen-verify-49-05)）。この依存が見つかったら、サポートされる展開方式へ移します。既定の変更を避けるために安全でない動作を再有効化しても、サポートは戻りません。2026年9月の通知だけでは、現在動いている WDS ロールを本番環境から削除する理由にはなりません。

次期 Windows Server での具体的な非推奨・削除の時期は公表されておらず、[[3]](#ch55-ref-3) 第三者の PXE 製品のサポート、個別ハードウェアと ADK の互換性は、製品ごとに確かめる必要があります。

<a id="ch55-summary" name="ch55-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| PXE 起動、WinPE、OS イメージ展開、Autopilot はどの工程を分担するか | PXE は起動プログラムの取得、WinPE はディスクと NIC を認識できる最小限の展開環境、Configuration Manager OSD などは空ディスクへの OS 適用を処理し、Autopilot は導入済みクライアントのセットアップと管理登録を行います。 | [2.2節](#ch55-pxe-winpe-flow)、[2.4節](#ch55-autopilot-scope) |
| WDS に依存しない PXE 展開や誤った再イメージの防止はどの仕組みで実現するか | Configuration Manager OSD の PXE responder により WDS ロールなしで PXE 応答を提供でき、端末識別・事前登録・展開承認・対象コレクション管理によって意図しない再展開を防ぎます。 | [2.3節](#ch55-configuration-manager-osd) |
| MDT 退役後、クライアントの初期構成とサーバーのベアメタル展開はなぜ同じ仕組みで置き換えられないのか | Autopilot は Windows を起動できるクライアントのセットアップを行うため、空ディスクへ OS を導入するサーバーのベアメタル展開には Configuration Manager OSD などの別方式が必要になります。 | [2.4節](#ch55-autopilot-scope) |
| DHCP と別筐体の WDS サーバーが UDP 67 と UDP 4011 の両方で応答するのはなぜか | 既定（`UseDhcpPorts = 1`）の WDS は DHCP Discover に対して PXE サーバーの存在を知らせる起動ファイル名なしの Offer を UDP 67 で返し、IP 取得後の proxyDHCP 要求に対して UDP 4011 で起動プログラム名を返すためです。 | [2.5節](#ch55-deployment-network)、[4.3.1節](#ch55-screen-verify-49-06-a-section) |
| PXE responder へ移行したあと、WDS を撤去する前に確認すべき間接依存は何か | PXE 応答だけでなく、カスタム WinPE からの WDS API 呼び出し、`WinPE-WDS-Tools`、マルチキャスト配信、BitLocker の Network Unlock サーバー（`BitLocker-NetworkUnlock`）への依存を棚卸しし、OS 起動後の管理登録・ドメイン参加まで受入れを確認します。 | [2.6節](#ch55-wds-dependencies) |
| Windows Server 2025 上の WDS でメディアの `boot.wim` を使えない理由と、2026年の3つの出来事の違いは何か | Windows Server 2025 の WDS ではメディアの `boot.wim` の使用が非サポートです。2026年の出来事は MDT 即時退役（1月）、ネイティブ WDS の hands-free 既定無効化（4月）、次期 Windows Server での WDS ロール非推奨化通知（9月）の3つに分かれます。 | [3.2.2節](#ch55-wds-support-b4ebbc2)、[3.2.4節](#ch55-wds-support-523b340) |

<a id="ch55-related" name="ch55-related"></a>

関係する章は次のとおりです。

- [第42章](42-core-group-policy.md#ch42-gpo-selection)：GPO の保存構造と、OS 導入後に始まる端末管理の範囲
- [第54章](54-browser-policy.md#ch54-overview)：旧グループポリシー拡張から現行管理方式への置き換え
- [第70章](70-troubleshooting-diagnostics.md#ch70-symptom-reference)：複数機能にまたがる症状を切り分ける順序

[第56章](56-group-policy-preferences.md#ch56-overview)では、OS のポリシー専用領域を使わない通常設定を配る[グループポリシーの基本設定](../GLOSSARY.md#term-gpp)（GPP）とモバイルデバイス管理（MDM）の併用を扱います。

<a id="ch55-references" name="ch55-references"></a>

## 参考資料

- [1] <a id="ch55-ref-1" name="ch55-ref-1"></a>How Remote Installation Services Extension Works（Windows Server 2003、歴史的資料）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc787256(v=ws.10)
- [2] <a id="ch55-ref-2" name="ch55-ref-2"></a>Windows Deployment Services (WDS) boot.wim support。https://learn.microsoft.com/en-us/windows/deployment/wds-boot-support
- [3] <a id="ch55-ref-3" name="ch55-ref-3"></a>KB5129631: Windows Deployment Services (WDS) deprecation in the next Windows Server release（2026-09-21）。https://support.microsoft.com/en-us/servicing/os/windows/docs/2026/09/windows-deployment-services-deprecation-in-the-next-windows-server-release
- [4] <a id="ch55-ref-4" name="ch55-ref-4"></a>KB5074952: Windows Deployment Services (WDS) Hands-Free Deployment Hardening Guidance related to CVE-2026-0386。https://support.microsoft.com/en-us/servicing/os/windows/2025/12/windows-deployment-services-wds-hands-free-deployment-hardening-guidance-related-to-cve-2026-0386
- [5] <a id="ch55-ref-5" name="ch55-ref-5"></a>Microsoft Deployment Toolkit immediate retirement notice、2026-01-06。https://learn.microsoft.com/en-us/troubleshoot/mem/configmgr/mdt/mdt-retirement
- [6] <a id="ch55-ref-6" name="ch55-ref-6"></a>Use PXE to deploy Windows over the network with Configuration Manager。https://learn.microsoft.com/en-us/intune/configmgr/osd/deploy-use/use-pxe-to-deploy-windows-over-the-network
- [7] <a id="ch55-ref-7" name="ch55-ref-7"></a>wdsutil set-server。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/wdsutil-set-server
- [8] <a id="ch55-ref-8" name="ch55-ref-8"></a>Using the Windows Deployment Services Server API。https://learn.microsoft.com/en-us/windows/win32/wds/using-the-windows-deployment-services-server-api
- [9] <a id="ch55-ref-9" name="ch55-ref-9"></a>Infrastructure requirements for OS deployment in Configuration Manager。https://learn.microsoft.com/en-us/intune/configmgr/osd/plan-design/infrastructure-requirements-for-operating-system-deployment
- [10] <a id="ch55-ref-10" name="ch55-ref-10"></a>Service overview and network port requirements for Windows。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/service-overview-and-network-port-requirements
- [11] <a id="ch55-ref-11" name="ch55-ref-11"></a>Download and Install the Windows ADK。https://learn.microsoft.com/en-us/windows-hardware/get-started/adk-install
- [12] <a id="ch55-ref-12" name="ch55-ref-12"></a>wdsutil add-device。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/wdsutil-add-device
- [13] <a id="ch55-ref-13" name="ch55-ref-13"></a>Windows deployment scenarios and tools。https://learn.microsoft.com/en-us/windows/deployment/windows-deployment-scenarios-and-tools
- [14] <a id="ch55-ref-14" name="ch55-ref-14"></a>wdsutil get-device。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/wdsutil-get-device
- [15] <a id="ch55-ref-15" name="ch55-ref-15"></a>Network Unlock（BitLocker）。https://learn.microsoft.com/en-us/windows/security/operating-system-security/data-protection/bitlocker/network-unlock
- [16] <a id="ch55-ref-16" name="ch55-ref-16"></a>Windows Autopilot requirements。https://learn.microsoft.com/en-us/autopilot/requirements
- [17] <a id="ch55-ref-17" name="ch55-ref-17"></a>How to enable logging in WDS in Windows。https://learn.microsoft.com/en-us/troubleshoot/windows-server/setup-upgrade-and-drivers/enable-logging-windows-deployment-service

[前の章：第54章](54-browser-policy.md)｜[目次](../README.md#章一覧)｜[次の章：第56章](56-group-policy-preferences.md)
