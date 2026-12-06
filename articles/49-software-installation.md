# グループポリシーによるソフトウェア配布の仕組み

[前の章：第48章](48-scripts.md)｜[目次](../README.md#章一覧)｜[次の章：第50章](50-application-control.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。主対象は Windows Server 2025 の Active Directory Domain Services（AD DS）ドメインと、サポート対象の Windows クライアントです。

<a id="ch49-key-points" name="ch49-key-points"></a>

**この章のキーポイント**

- [Group Policy Software Installation](../GLOSSARY.md#term-gpsi)（GPSI）は、[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）に登録情報だけを保存し、Windows Installer パッケージ（MSI）本体は外部の配布元共有から起動・サインイン時に導入します。大容量のアプリケーション本体で [AD DS](../GLOSSARY.md#term-ad-ds) や [SYSVOL](../GLOSSARY.md#term-sysvol) の複製を圧迫せず、業務中の強制インストールを避けられます。
- コンピューターに割り当てた製品は起動時に導入されます。ユーザーに割り当てた製品は設定に応じてサインイン時か初回起動時に導入され、公開した製品は利用者の操作で導入が始まります。
- 配布元の共有は初回導入だけでなく、導入後の自己修復、機能追加、アンインストールでも参照されます。製品が端末に残る間は、元の MSI と変換ファイル（MST）を維持する必要があります。
- MsiInstaller のイベント `1040`・`1042` は失敗時にも記録されるため、導入成否は GroupPolicy Operational ログの `5016`／`7016`、Installer の詳細ログ、端末上の製品有無を突き合わせて判断します。

**目次**

- [1. 概要：グループポリシーによるソフトウェア配布とは何か、その構成のメリット](#ch49-overview)
  - [1.1 グループポリシーによるソフトウェア配布とは何か](#ch49-overview-a8ac6a5)
  - [1.2 MSI 本体を外部共有に置き、起動・ログオン時に導入するメリット](#ch49-overview-0f6e1e7)
  - [1.3 全体像](#ch49-overview-03fbf1c)
- [2. 基本：グループポリシーによるソフトウェア配布を成り立たせる仕組み](#ch49-basics)
  - [2.1 配布機能が解決する問題と適用範囲](#ch49-distribution-purpose)
  - [2.2 割り当て、公開、アドバタイズの違い](#ch49-assignment-publication)
  - [2.3 登録情報とアプリケーション本体の2つの経路](#ch49-registration-source)
  - [2.4 導入コンテキストと GPO の対象単位](#ch49-install-context)
  - [2.5 配布元の UNC、権限、ソースの保持](#ch49-source-access)
  - [2.6 起動・サインイン時の処理とバックグラウンド更新](#ch49-foreground-install)
  - [2.7 配布の計画、検証、記録](#ch49-distribution-plan)
  - [2.8 状態の確認に使う値とコマンド](#ch49-observations)
- [3. 詳細：ソフトウェア配布を支える Windows Installer の内部構造と設定値](#ch49-details)
  - [3.1 Windows Installer のデータ構造と処理](#ch49-installer-internals)
  - [3.2 設定値・既定値・上限の一覧](#ch49-values)
- [4. 実機で確かめる：ソフトウェア配布と自己修復の動作](#ch49-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch49-ho-tools)
  - [4.2 割り当てと公開で利用者に見える状態を確認する](#ch49-observe-assignment-publication)
  - [4.3 AD DS と SYSVOL に保存された登録を確認する](#ch49-observe-registration-source)
  - [4.4 配布元へのアクセスと導入後の参照先を確認する](#ch49-observe-source-access)
  - [4.5 バックグラウンド更新と起動時の導入を確認する](#ch49-observe-foreground-install)
  - [4.6 MSI の識別子と、ファイルやショートカットの定義を確認する](#ch49-observe-installer-internals)
  - [4.7 ソフトウェアの配布が失敗した段階を確認する](#ch49-install-diagnosis)
- [まとめ](#ch49-summary)
- [参考資料](#ch49-references)

<a id="ch49-overview" name="ch49-overview"></a>

## 1. 概要：グループポリシーによるソフトウェア配布とは何か、その構成のメリット

<a id="ch49-overview-a8ac6a5" name="ch49-overview-a8ac6a5"></a>

### 1.1 グループポリシーによるソフトウェア配布とは何か

[第39章](39-permissions.md#ch39-smb-ntfs-access)の共有・NTFS 権限と[第42章](42-core-group-policy.md#ch42-overview)の[グループポリシー](../GLOSSARY.md#term-group-policy)基盤を前提とし、[第48章](48-scripts.md#ch48-overview)のスクリプトとは別に、GPO を通じて MSI パッケージをドメイン参加端末へ割り当て・公開する仕組みがグループポリシーによるソフトウェア配布（GPSI）です[[1]](#ch49-ref-1)[[2]](#ch49-ref-2)。

GPSI には、次の4つの特徴があります[[1]](#ch49-ref-1)[[2]](#ch49-ref-2)[[10]](#ch49-ref-10)[[15]](#ch49-ref-15)。

| 特徴 | 内容 |
| --- | --- |
| 登録情報と MSI 本体の分離 | GPO に保存するのはパッケージの登録情報だけであり、MSI 本体は外部の Universal Naming Convention（UNC）共有に置いて Windows Installer が Server Message Block（SMB）で取得する |
| 割り当て・公開・アドバタイズの使い分け | コンピューター割り当ては起動時に導入し、ユーザー割り当てはアドバタイズされたショートカットの初回起動時またはサインイン時に導入、公開は利用者の選択や拡張子起動で導入する |
| 同期フォアグラウンド処理での導入 | 定期のバックグラウンド更新では変更検出のみ行い、実際の導入は次回の起動またはサインイン時の同期フォアグラウンド処理へ先送りする |
| 配布元と SourceList による保守 | 導入後の端末に配布元 UNC が `SourceList` として残り、自己修復や機能追加、アンインストール時にも再利用される |

GPSI の動作範囲と制約は次のとおりです[[1]](#ch49-ref-1)[[2]](#ch49-ref-2)[[6]](#ch49-ref-6)[[15]](#ch49-ref-15)。

| 保証すること | 保証しないこと |
| --- | --- |
| GPSI の要件を満たす MSI を、標準ユーザーでも昇格した Windows Installer 権限で導入・自己修復できること | ローカル GPO で GPSI を構成できることや、対話操作が必要なインストーラー・非 MSI 形式を管理インストールとして無人展開できること |
| バックグラウンド更新中に作業中のセッションへ割り込んで導入せず、次回同期フォアグラウンド処理で導入すること | 既定の非同期クライアントで GPO 変更後の1回の起動・サインインだけで導入が完了することや、配布元共有を削除した後も自己修復が成功すること |
| コンピューター割り当てでは起動時にコンピューターアカウントで、ユーザー向け配布では利用者のアカウントで配布元を読み取ること | 管理者が自分のアカウントで共有上の MSI を開けただけで、起動時のコンピューターアカウントも読み取れること |

GPSI の仕組みは、運用、セキュリティ、保守と移行の作業で必要になります。運用では、GPO が適用されているのにソフトが入らない原因を、フォアグラウンド待機、共有権限、Windows Installer のエラーに分けて切り分けるときに使います。セキュリティでは、配布元共有の読み取り権限と書き込み権限を厳格に分け、`AlwaysInstallElevated` のような危険な権限昇格設定を避ける判断の根拠になります。保守と移行では、既存端末が修復で参照する古い MSI・MST・配布元共有を、製品のライフサイクル全体で管理するために必要です。

<a id="ch49-overview-0f6e1e7" name="ch49-overview-0f6e1e7"></a>

### 1.2 MSI 本体を外部共有に置き、起動・ログオン時に導入するメリット

GPSI は、MSI 本体を外部共有へ分離し、起動・サインイン時に導入する構成により、次の3点を満たします[[1]](#ch49-ref-1)[[2]](#ch49-ref-2)[[15]](#ch49-ref-15)。一般利用者にローカル管理者権限を与えずに、承認済みアプリケーションを多数のドメイン参加端末へ一貫して展開・修復できます。大容量のインストーラー本体で AD DS データベースや SYSVOL の複製帯域・ディスク容量を圧迫しません。利用者が作業中のファイルと競合しないように、起動やサインインの時点で導入・削除を実行します。

たとえば MSI 本体を GPO の一部として SYSVOL へ直接保存する方式では、すべての[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）間で大容量バイナリが複製され、SYSVOL の複製遅延や容量枯渇が生じます。また、バックグラウンド更新のたびに導入を実行する方式では、利用中のアプリケーションが突然終了したりファイルロックで失敗したりすることが考えられます。Software Installation などの拡張は、ユーザーがログオンしていない状態で処理する必要があるとされています[[15]](#ch49-ref-15)。

これに対し GPSI では、[グループポリシーコンテナー](../GLOSSARY.md#term-gpc)（GPC）の `packageRegistration` オブジェクトと[グループポリシーテンプレート](../GLOSSARY.md#term-gpt)（GPT）の `.aas` ファイルに登録情報だけを格納し、MSI 本体は外部共有から端末の Windows Installer が取得します[[2]](#ch49-ref-2)[[10]](#ch49-ref-10)[[11]](#ch49-ref-11)。実際の導入は[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）が変更検出時に次回同期フォアグラウンド処理へ先送りし、起動やサインイン時に実行します[[15]](#ch49-ref-15)。ローカル GPO では GPSI を利用できず、従来の `.zap` ファイルは Windows Installer の管理権限や自己修復を持ちません[[2]](#ch49-ref-2)[[16]](#ch49-ref-16)。先送りの例外として、Windows Server 2008 以降のサーバーは起動時に、移動プロファイルを持つ利用者などはログオン時に、既定でも同期処理されます[[15]](#ch49-ref-15)。

この設計では、次の課題が生じます。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 配布対象ごとの導入タイミングと削除・再展開の制御 | コンピューター割り当て、ユーザー割り当て（アドバタイズ／サインイン時導入）、公開の違いと解除・再展開の影響を管理する | Assigned／Published、アドバタイズ（Advertisement）、範囲外アンインストール設定 |
| GPC・GPT・配布元共有の3箇所の整合と複製 | [AD 複製](../GLOSSARY.md#term-ad-replication)、分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）、ファイルサーバー配置の3系統のずれを防ぐ | `packageRegistration`、`.aas`、Software Installation CSE と `AppMgmt` サービス |
| per-machine／per-user と 32/64ビット配置の境界 | GPO の対象単位と MSI の `ALLUSERS`・フォルダープロパティの違いを混同せずに設計する | 導入コンテキストの分離、`ProgramFilesFolder`／`ProgramFiles64Folder` |
| 実行主体別の共有権限と導入後の保守ソース維持 | 起動時のコンピューターアカウントとユーザー別の読み取り権限、導入後の修復用ソースを保つ | 完全 UNC 登録、共有・NTFS 権限分離、`SourceList`、DFS 名前空間の冗長設計 |
| バックグラウンド延期と同期フォアグラウンド・低速リンク制御 | クライアント既定の2回ログオン要件、起動時待機、低速リンク除外を運用に合わせる | イベント `6035`／`8016`（変更検出と次回同期予約）、`SyncForegroundPolicy`、低速リンクしきい値 |
| 検証・記録・ライフサイクル全体の保守 | 導入前の無人試験、更新・削除の検証、`ProductCode`・`PackageCode`・MST の記録を徹底する | 試験用[組織単位](../GLOSSARY.md#term-ou)（OU）での検証手順、識別子とソースの記録 |

<a id="ch49-overview-03fbf1c" name="ch49-overview-03fbf1c"></a>

### 1.3 全体像

GPO に登録されたパッケージ情報が AD DS と SYSVOL 経由で端末の Software Installation CSE に届き、実際の MSI 本体を Windows Installer が配布元共有から SMB で取得するまでの全体の流れを[図49-1](#figure-49-software-installation-01)に示します。

<a id="figure-49-software-installation-01" name="figure-49-software-installation-01"></a>

![図49-1 GPO の登録情報と MSI の配布元の分離](../images/49-software-installation-01.png)

**図49-1**　GPO の登録情報と MSI の配布元の分離

[図49-1](#figure-49-software-installation-01)のとおり、管理者が GPO に登録した情報は DC の AD DS（`packageRegistration`）と SYSVOL（`.aas`）を通じて配信され、端末の Software Installation CSE が取得して Windows Installer へ導入を要求します。一方、MSI 本体と関連ファイルは外部の配布元共有に置かれ、Windows Installer が SMB で直接取得して導入や自己修復を実行するため、登録情報の読み取り権限と共有の読み取り権限は独立して評価されます。

<a id="ch49-basics" name="ch49-basics"></a>

## 2. 基本：グループポリシーによるソフトウェア配布を成り立たせる仕組み

<a id="ch49-distribution-purpose" name="ch49-distribution-purpose"></a>

### 2.1 配布機能が解決する問題と適用範囲

GPSI は、GPO の対象となるユーザーまたはコンピューターに、Windows Installer パッケージを関連付ける機能です。管理者が GPO にパッケージを登録すると、クライアントは対象かどうかを判定し、必要な時点で Windows Installer に処理を依頼します。AD DS がアプリケーション本体を配信するわけでも、DC がクライアントへインストールを直接実行させるわけでもありません。DC は配布方針と登録情報を提供し、実際のファイルは配布ポイントからクライアントが取得します。

GPSI は、Windows Server 2025 でも使えます。Microsoft のサポート記事[[1]](#ch49-ref-1)も、手順の対象を「Windows Server のサポートされる全バージョン」としています。現行の Windows では、[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）で GPO を編集し、[グループポリシー管理エディター](../GLOSSARY.md#term-gpo-editor)の Computer Configuration（または User Configuration）> Policies > Software Settings > Software installation でパッケージを登録します。[[1]](#ch49-ref-1)

GPSI に向くのは、ドメイン到達性があり、安定した UNC の配布元を利用でき、ベンダーが管理インストールに対応した MSI を提供する環境です。依存関係の複雑なアプリケーション、頻繁なバージョン更新、インターネットだけで運用する端末、多数の検出条件や配信期限を必要とする運用では、Configuration Manager などの配布基盤のほうが適します。GPSI は GPO という管理範囲を使う仕組みであって、コンテンツ配信基盤、ライセンス管理、アプリケーション脆弱性管理の仕組みではありません。また、ソフトウェアインストールのポリシーは AD DS に保存した GPO にだけ設定でき、ローカルの GPO には設定できません。[[16]](#ch49-ref-16)

GPO は、AD 側の GPC と、SYSVOL 側の GPT からなります（[第42章の GPC とリンク](42-core-group-policy.md#ch42-gpc-links)・[GPT の物理構造](42-core-group-policy.md#ch42-gpt-versions)）。ユーザーとコンピューターのスコープは[第42章のコンピューター側とユーザー側](42-core-group-policy.md#ch42-gpo-selection-26f4135)、SMB 共有と NTFS のアクセス許可は[第39章 2.5節](39-permissions.md#ch39-smb-ntfs-access)で扱っています。導入を実行する Windows Installer サービスは LocalSystem で動くため、サインインしている対話ユーザーとは別の主体になります。

OU にリンクされた GPO を読めることと、MSI を保存する共有を読めることは、別の権限検査です。

| 読むもの | 評価される[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL） |
| --- | --- |
| OU にリンクされた GPO | GPO（AD と SYSVOL）の ACL |
| MSI を保存する共有 | ファイルサーバーの共有と NTFS の ACL |

どちらも、読み取りを行うアカウントで評価されます。コンピューターへの割り当てなら、そのアカウントは起動時のコンピューターアカウントです。別のサーバーにある別の ACL なので、片方だけ読めることがあります（[4.4.1節](#ch49-screen-verify-43-05-e-section)の実機では、配布元共有から `Domain Computers` の読み取り許可だけを外すと起動時の導入が失敗し、戻すと成功します）。

<a id="ch49-observe-local-gpo-no-si" name="ch49-observe-local-gpo-no-si"></a>

#### 2.1.1 ローカル GPO フォルダーの構成と Applications フォルダーの不在の表示

ローカル GPO フォルダー（`C:\Windows\System32\GroupPolicy`）には Software Installation の構成領域が用意されず、GPSI は AD DS 上のドメイン GPO でのみ構成できます。クライアント端末では次のコマンドでディレクトリ構成と `Machine\Applications` の有無を表示できます。

```powershell
Get-ChildItem C:\Windows\System32\GroupPolicy -Force -ErrorAction SilentlyContinue | Select-Object Mode,Name | Format-Table -AutoSize
"Local GPO Software Installation folder (Applications) exists: $(Test-Path C:\Windows\System32\GroupPolicy\Machine\Applications)"
```

<a id="ch49-screen-verify-43-11" name="ch49-screen-verify-43-11"></a>

![画面49-1 C:\Windows\System32\GroupPolicy 配下の一覧と Applications フォルダー不在](../images/captures/VERIFY-49-11.png)

**画面49-1**　C:\Windows\System32\GroupPolicy 配下の一覧と Applications フォルダー不在

[画面49-1](#ch49-screen-verify-43-11)のとおり、`C:\Windows\System32\GroupPolicy` 配下には `DataStore`・`Machine`・`User`・`gpt.ini` があり、`Machine\Applications` は存在しません（`False`）。ただし、ドメイン GPO でもパッケージ未登録の間は `Applications` フォルダーは作られないため、フォルダー不在だけではローカル GPO 非対応の証明にはなりません。ローカル GPO で GPSI を構成できない根拠は、ソフトウェアのインストールのポリシーが AD DS に保存された GPO にだけ設定でき、ローカル GPO には設定できないという仕様にあります[[16]](#ch49-ref-16)。

さらに詳しく：[3.1 Windows Installer のデータ構造と処理](#ch49-installer-internals)、[3.2 設定値・既定値・上限の一覧](#ch49-values)

<a id="ch49-assignment-publication" name="ch49-assignment-publication"></a>

### 2.2 割り当て、公開、アドバタイズの違い

GPO にパッケージを登録するときは、割り当て（Assigned）か公開（Published）かを選びます。この選択と、GPO のコンピューターの構成とユーザーの構成のどちらに登録するかによって、製品の本体がいつ導入されるか、だれの操作で導入が始まるかが変わります。

<a id="ch49-assignment-publication-4cf8446" name="ch49-assignment-publication-4cf8446"></a>

#### 2.2.1 コンピューターへの割り当て

コンピューターへの割り当ては、その端末を管理単位とします。通常、コンピューター起動時のフォアグラウンドポリシー処理で製品本体がインストールされ（[4.5.1節](#ch49-screen-verify-43-07-a-section)）、端末にサインインするユーザーがアプリケーションを利用できます。この導入は、利用者がサインインする前の起動時に済みます[[1]](#ch49-ref-1)。Software Installation の処理は、利用者がログオンしていない状態で、使い始める前にフォアグラウンドで実行する必要があるからです[[15]](#ch49-ref-15)。導入には、昇格した権限の Windows Installer が使われます。管理者が配布した管理されたアプリケーションだからです[[7]](#ch49-ref-7)。標準ユーザーに一度だけ管理者権限が付与されるのではなく、コンピューターの起動処理とサービスの権限が、インストールの実行主体になります。

起動時に製品本体の導入が終わっても、利用者ごとのアプリケーション固有の初期設定やオンデマンド機能の構成は、各利用者が最初にアプリケーションを実行したときに完了します[[1]](#ch49-ref-1)。そのため、「利用できる」状態は、すべての利用者が初回起動を済ませてすぐ使える状態とは限りません。

<a id="ch49-observe-msiserver-service-status" name="ch49-observe-msiserver-service-status"></a>

#### 2.2.2 Windows Installer サービス（msiserver）の要求時起動設定の表示

MSI の導入・修復・更新・削除を実行する `msiserver`（Windows Installer）サービス（内部処理は[3.1節](#ch49-installer-internals)）は要求時起動（`Manual`）で構成されています。クライアント端末では次のコマンドで起動種別と待機時の状態を表示できます。

```powershell
Get-Service msiserver | Format-Table Name,Status,StartType,DisplayName -AutoSize
```

<a id="ch49-screen-verify-43-20" name="ch49-screen-verify-43-20"></a>

![画面49-2 クライアント端末の msiserver サービス状態（Manual 要求時起動）](../images/captures/VERIFY-49-20.png)

**画面49-2**　クライアント端末の msiserver サービス状態（Manual 要求時起動）

[画面49-2](#ch49-screen-verify-43-20)では、`msiserver` の `StartType` が `Manual`、平常時の `Status` が `Stopped` となっています。Windows Installer サービスは常駐サービスではなく、GPSI CSE からのインストール要求、アドバタイズされたショートカットからの初回導入・自己修復、再展開・アップグレード・アンインストールなど、Installer の処理が発生するたびに要求時起動（オンデマンド起動）されるため、待機中に `Stopped` であるのは正常です。`StartType` が `Disabled` に変更されていると、Installer の処理を要求してもサービスが起動できないので、導入が失敗します。

<a id="ch49-assignment-publication-78e7e0d" name="ch49-assignment-publication-78e7e0d"></a>

#### 2.2.3 ユーザーへの割り当て

ユーザーへの割り当てではサインイン時にアプリケーションのアドバタイズ情報を登録し、ショートカットやファイル関連付けなどの起動経路を用意する形が基本となります。アドバタイズは「バナーを表示すること」ではありません。Windows Installer に対して、この製品・機能がこのユーザーに利用可能であると登録することです。ユーザーがアドバタイズされたショートカットなどを起動すると、その時点で必要な製品本体または機能のインストールが始まり、利用者が初めて実行したときに導入が完了します[[1]](#ch49-ref-1)。

パッケージの Deployment タブにある「Install this application at logon」を選ぶと、ユーザーサインイン時に製品全体をインストールする方式も選べます。この選択肢は、ユーザーへの割り当てでのみ選べます。アドバタイズだけにする方式は初回配布の負荷を抑えられる一方、ユーザーが初めて業務機能を使う瞬間に配布元へアクセスするため、ネットワーク不通がそのまま利用不能になります。完全インストール方式はサインイン時間を長くしますが、最初の業務実行をネットワーク取得から切り離せます。どちらが適切かは、端末容量だけでなく、移動利用と配布元到達性によって決まります。[[1]](#ch49-ref-1)[[2]](#ch49-ref-2)

実機で確かめる：[4.2.1 サインイン直後の状態（未導入で、ショートカットだけがある）](#ch49-screen-verify-43-01-a-section)

<a id="ch49-assignment-publication-eef752c" name="ch49-assignment-publication-eef752c"></a>

#### 2.2.4 ユーザーへの公開

Deploy Software で選択できる構成と Deployment タブの選択肢の関係を[図49-2](#figure-49-software-installation-04)に示します。

<a id="figure-49-software-installation-04" name="figure-49-software-installation-04"></a>

![図49-2 Deploy Software で選べる項目](../images/49-software-installation-04.png)

**図49-2**　Deploy Software で選べる項目

[図49-2](#figure-49-software-installation-04)では、登録時の構成の選び方によって Deployment タブで操作できる項目が変わる関係を整理しています。コンピューターの構成で選べるのは Assigned だけで、拡張子による自動導入は常に有効となり、サインイン時の製品全体のインストールは使えません。ユーザーの構成で Published を選ぶと拡張子による自動導入を切り替えられ、サインイン時の製品全体のインストールは選択できなくなります。一方、Assigned に切り替えると拡張子による自動導入は常に有効となり、サインイン時の製品全体のインストールを操作できます。

Deployment タブの選択肢の違いは、[画面49-15c](#ch49-screen-verify-43-02-d)（Published）と[画面49-15d](#ch49-screen-verify-43-02-e)（Assigned）に写っています。

公開したアプリケーションは、現行の Windows ではコントロールパネルの Programs にある「Get Programs」ページ（Install a program from the network）に一覧表示され、利用者がそこから導入できます。このページはポリシーで非表示にできますが、隠してもほかの方法での導入は妨げられず、割り当てたプログラムも使えます[[9]](#ch49-ref-9)。GPSI で公開したアプリケーションは、Company Portal や Microsoft Store には掲載されません。

公開アプリケーションに登録する問い合わせ先やサポート URL は、利用者に導入や利用の支援窓口を示すメタデータです。[[2]](#ch49-ref-2) インストール元の UNC や署名を検証するための情報ではありません。公開した製品の対象、提供者、支援先を明示すると、利用者が似た名前の未承認製品を別のサイトから取得する混乱を減らせます。

3つの配り方それぞれで導入が始まるタイミングを[図49-3](#figure-49-software-installation-03)に示します。

<a id="figure-49-software-installation-03" name="figure-49-software-installation-03"></a>

![図49-3 ソフトウェアの割り当てと公開で導入が始まる時点](../images/49-software-installation-03.png)

**図49-3**　ソフトウェアの割り当てと公開で導入が始まる時点

[図49-3](#figure-49-software-installation-03)のとおり、ソフトウェアの導入が始まる時点は配布方法によって異なります。通常のコンピューター割り当てでは端末の起動時に導入され、アドバタイズを使うユーザー割り当てでは利用者が初めて起動したときに、ユーザー公開では利用者が選ぶか関連付けで操作したときに導入が始まります。なお、サインイン時に製品全体をインストールするオプションはユーザー割り当て専用の別の設定であり、公開では使えません。

実機で確かめる：[4.2.2 コンピューターの構成の Deploy Software ダイアログ](#ch49-screen-verify-43-02-a-section)

<a id="ch49-assignment-publication-a602881" name="ch49-assignment-publication-a602881"></a>

#### 2.2.5 アンインストールと再アドバタイズ

割り当ては「常に必要」という管理上の関連付けです。ユーザー割り当てのアプリケーションを利用者が削除しても、割り当てが継続していれば次の適切なポリシー処理でアドバタイズが再作成され、次回の使用時に再インストールされ得ます。一方、公開は利用者の選択を基本とするので、公開が残っていれば削除後に利用者が再導入できます。なお、Learn の資料は、公開パッケージが GPO から削除した後も表示される場合について、利用者が導入したものの使っていないときに起こり、最初に起動すると導入が完了して、グループポリシーがプログラムを削除すると説明しています。「導入した」状態がアドバタイズだけの段階か導入の途中かは、この資料では区別されていません。[[1]](#ch49-ref-1)

コンピューター割り当てで導入した製品を標準ユーザーが通常の操作で削除できないこと[[2]](#ch49-ref-2)は、製品が改ざんから保護されることを意味しません。ローカル管理者による削除、MSI の破損、製品独自のアンインストーラーの動作まで防ぐ仕組みではありません。

配布をやめる操作には、GPO のリンクを外す、パッケージを削除する、対象外となった時にアンインストールする、の3つがあり、端末に製品が残るかどうかは選んだ操作で決まります。パッケージを削除するときは、「Immediately uninstall the software from users and computers」（利用者とコンピューターから直ちにアンインストールする）と「Allow users to continue to use the software but prevent new installations」（利用を続けさせたまま、新規の導入だけを止める）の二択です[[1]](#ch49-ref-1)。対象外となった時のアンインストールは、Deployment タブの「Uninstall this application when it falls out of the scope of management」で決めます。いずれも、その変更がクライアントに到達して適切な処理時点を迎えなければ反映されません。[2.6節](#ch49-foreground-install)で説明するように、その処理時点は既定で2回のログオンを要することがあります。[[15]](#ch49-ref-15)

配布済みのパッケージを更新する操作には、同じパッケージを入れ直す再展開と、別のパッケージへ置き換えるアップグレード関係の2つがあります。再展開は、すでに導入されているすべての端末に再インストールを要求します。管理画面にも「Redeploying this application will reinstall the application everywhere it is already installed.」という確認が出ます[[1]](#ch49-ref-1)。一方、管理者が GPO で別のパッケージとの置換関係を定義するアップグレード関係は、ベンダーの MSI が持つ Upgrade テーブルとは別の仕組みです（[3.1.5節](#ch49-installer-internals-6e0ba9c)）。

アップグレード関係には、旧版をアンインストールしてから新しいパッケージに置き換える関係と、旧版の上から新しいパッケージを導入する関係の2種類があります。端末の[ポリシーの結果セット](../GLOSSARY.md#term-rsop)（RSoP）には、前者の対象が `ReplaceableApplications`、後者の対象が `UpgradeableApplications` に分けて記録され、導入済みの旧版を強制的にアップグレードするかどうかが `UpgradeSettingsMandatory` に記録されます（[2.8節](#ch49-observations)）。[[22]](#ch49-ref-22) AD の登録の `packageFlags` には、`0x00004000`（旧版をこの版へアップグレードさせる）と `0x00040000`（このパッケージにアップグレードがある）のビットが定義されています（[4.3.1節](#ch49-screen-verify-43-03-a-section)）。[[23]](#ch49-ref-23)

さらに詳しく：[3.1.2 自己修復と KeyPath の検出](#ch49-installer-internals-4394667)、[3.1.5 MSP、更新、再展開](#ch49-installer-internals-6e0ba9c)

実機で確かめる：[4.2 割り当てと公開で利用者に見える状態を確認する](#ch49-observe-assignment-publication)

<a id="ch49-registration-source" name="ch49-registration-source"></a>

### 2.3 登録情報とアプリケーション本体の2つの経路

[2.2節](#ch49-assignment-publication)のどの配り方を選んでも、GPO に登録されるのはパッケージの情報だけで、MSI の本体は別の場所から端末へ届きます（全体像は[図49-1](#figure-49-software-installation-01)）。GPO の登録情報を読む主体と、MSI 本体を読む主体は別です。管理者の端末で共有上の MSI を開けても、それは管理者のアカウントで評価された結果であり、コンピューター起動時に端末のコンピューターアカウントで同じ共有を読み取れることの証明にはなりません。

管理者は GPO の Software installation ノードで MSI を UNC パスで指定します。CSE は MSI からアドバタイズ情報を取り出します。保存する管理データにはパッケージ名と配布元、割り当てか公開かを示す値に加え、関連付けと変換情報が含まれます。[[2]](#ch49-ref-2) GPO の [AD DS 側（GPC）](42-core-group-policy.md#ch42-gpc-links)では、`CN=Machine` または `CN=User` の下の `CN=Class Store` にある `CN=Packages` に、登録ごとの `packageRegistration` オブジェクトが作られます。クラスストアはユーザーとコンピューターに配布方針を提供し、アクセスはコンテナーの ACL で決まります。[[10]](#ch49-ref-10) [SYSVOL 側（GPT）](42-core-group-policy.md#ch42-gpt-versions)には、`msiScriptPath` 属性が指す Application Advertisement Script（拡張子 `.aas`）を `Machine\Applications` または `User\Applications` の下に保存します。[[11]](#ch49-ref-11) Windows Server 2025 の DC でコンピューター側だけを登録したときの `packageRegistration` と `.aas` は、[画面49-16a](#ch49-screen-verify-43-03-a)に写っています（[4.3.1節](#ch49-screen-verify-43-03-a-section)）。

登録情報と MSI 本体がどこに保存され、どの経路で届くのかを[図49-4](#figure-49-software-installation-05)に示します。

<a id="figure-49-software-installation-05" name="figure-49-software-installation-05"></a>

![図49-4 登録情報の保存場所](../images/49-software-installation-05.png)

**図49-4**　登録情報の保存場所

[図49-4](#figure-49-software-installation-05)のとおり、関連データは3つの場所に分かれて保存されます。AD DS の GPC では Class Store 配下に登録ごとに1件の `packageRegistration` が作られて AD の複製で伝わり、SYSVOL の GPT では `msiScriptPath` が指す `.aas` ファイルが `Machine\Applications` または `User\Applications` 配下に保存されて SYSVOL の DFSR で届きます。これに対し、MSI 本体と外部のキャビネットファイル（CAB）や変換ファイル（MST）は配布元のファイルサーバーに置かれ、AD や SYSVOL とは別の手段で配置・管理されます。

`packageRegistration` の属性は割り当てと公開を区別し、アプリケーションを特定する情報を持ちます。識別には COM のクラスを表す名前（ProgID）や GUID（CLSID）、ファイル拡張子が使われます。[[2]](#ch49-ref-2) これらは配布方針やインストール開始の契機を表す情報で、MSI 本体は AD のオブジェクトに入りません。MSI が参照する外部 CAB やファイルツリーも配布元に置きます。

COM のクラスやファイルの関連付けから公開アプリケーションを特定する場合は、製品名ではなく、識別子に対応する登録を使います。アドバタイズされた COM クラスのインスタンスの作成や、ファイルの関連付けから導入が始まるのは、アプリケーションと OS が、その経路でインストールを要求できる組み合わせに限られます。[[2]](#ch49-ref-2) COM を呼び出したり文書を開いたりする操作が、すべて自動導入につながるわけではありません。パッケージが持つファイル拡張子とその優先度の一覧は、`packageRegistration` の `fileExtPriority` 属性に記録されます。[[24]](#ch49-ref-24)

クライアントでは、グループポリシーが適用する GPO を決め、Software Installation の[クライアント側拡張（CSE）](42-core-group-policy.md#ch42-cse-processing)が、新規・変更・削除された割り当てを既存の状態と比較します。拡張の識別子は `{c6dc5466-785a-11d2-84d0-00c04fb169f7}` です[[16]](#ch49-ref-16)。配布した製品の導入、削除、列挙の要求は、Application Management（AppMgmt）サービスが処理し、拡張とサービスの双方が `appmgmts.dll` を参照します（[2.3.1節](#ch49-observe-swi-cse-slowlink-flags)）。サービスが無効な場合、利用者はそれらの操作を行えません[[12]](#ch49-ref-12)。配布が成功したかは DLL の有無ではなく、拡張のイベントと、端末に実際に導入された製品の記録で確認します。

GPC と GPT は異なる複製系で DC 間に到達します。`packageRegistration` を含む GPC は AD の複製で、`.aas` を含む GPT は SYSVOL の DFSR（[第13章](13-sysvol-dfsr.md#ch13-sysvol-role)、[第42章の2つの独立した転送](42-core-group-policy.md#ch42-gpo-replication-cdb355a)）で届きます。したがって、ある DC で新しい登録が見えても、その DC の SYSVOL に `.aas` が届いているとは限りません。MSI と CAB は、さらに別の手段で配布元に置かれます。そのため、GPO の新しいバージョンが AD DS にあるが `.aas` が取得先 DC へ到達していない、またはアドバタイズは取得できるが配布元の CAB が不足する、といった不整合が起こります。配布は、管理メタデータ、アドバタイズ ファイル、アプリケーションコンテンツ、クライアントのインストール状態が整合する必要のあるプロセスです。

現行の Windows クライアントおよびサーバーでは、端末側の管理状態はレジストリの `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\AppMgmt` キーなどで追跡されます（2.3.1節）。`%SystemRoot%\AppMgmt\AppMgmt.ini` は作成されません。運用時はファイル有無ではなく、適用された GPO、拡張のイベント、インストール済みの製品を照合します。

<a id="ch49-observe-appmgmt" name="ch49-observe-appmgmt"></a>
<a id="ch49-observe-swi-cse-registration" name="ch49-observe-swi-cse-registration"></a>
<a id="ch49-observe-appmgmt-client-state" name="ch49-observe-appmgmt-client-state"></a>
<a id="ch49-observe-swi-cse-slowlink-flags" name="ch49-observe-swi-cse-slowlink-flags"></a>

#### 2.3.1 Software Installation CSE・AppMgmt サービス・端末側管理キーの表示

Software Installation CSE（`{c6dc5466-785a-11d2-84d0-00c04fb169f7}`）の `Winlogon\GPExtensions` 登録、`AppMgmt` サービスの構成、現行クライアントでの `%SystemRoot%\AppMgmt` フォルダー不在、および端末側の `Group Policy\AppMgmt` キーは、次のコマンドでまとめて表示できます（低速リンクとバックグラウンド処理の動作は[2.6節](#ch49-foreground-install)）。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{c6dc5466-785a-11d2-84d0-00c04fb169f7}' |
    Format-List '(default)',DllName,ProcessGroupPolicyEx,NoSlowLink,NoBackgroundPolicy
Get-CimInstance Win32_Service -Filter "Name='AppMgmt'" | Format-List Name,DisplayName,StartMode,State,StartName
Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Services\AppMgmt\Parameters' | Format-List ServiceDll
"%SystemRoot%\AppMgmt exists: $(Test-Path "$env:SystemRoot\AppMgmt")"
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\AppMgmt' -ErrorAction SilentlyContinue | Format-List
```

<a id="ch49-screen-verify-43-13" name="ch49-screen-verify-43-13"></a>
<a id="ch49-screen-verify-43-10" name="ch49-screen-verify-43-10"></a>

![画面49-3 Software Installation CSE・AppMgmt サービス・AppMgmt フォルダー有無](../images/captures/VERIFY-49-10.png)

**画面49-3**　Software Installation CSE・AppMgmt サービス・AppMgmt フォルダー有無

<a id="ch49-screen-verify-43-14" name="ch49-screen-verify-43-14"></a>

![画面49-4 クライアント端末の Group Policy\AppMgmt レジストリキー](../images/captures/VERIFY-49-14.png)

**画面49-4**　クライアント端末の Group Policy\AppMgmt レジストリキー

<a id="ch49-screen-verify-43-17" name="ch49-screen-verify-43-17"></a>

![画面49-5 GPExtensions\{c6dc5466-...}の NoSlowLink・NoBackgroundPolicy 設定](../images/captures/VERIFY-49-17.png)

**画面49-5**　GPExtensions\{c6dc5466-...}の NoSlowLink・NoBackgroundPolicy 設定

[画面49-3](#ch49-screen-verify-43-10)では、Software Installation CSE と `AppMgmt` サービス（`StartMode: Manual`・`State: Stopped`・`StartName: LocalSystem`）の双方が `C:\WINDOWS\System32\appmgmts.dll` を参照しており、`%SystemRoot%\AppMgmt` フォルダーは `False`（存在しない）ことが確認できます。[画面49-4](#ch49-screen-verify-43-14)では、クライアント端末の `Group Policy\AppMgmt` キーにソフトウェア配布 GPO の識別子（`GPOs`）とアーキテクチャ・言語情報（`LastArchLang`）が記録されており、端末側の管理状態がレジストリで保持されていることがわかります。[画面49-5](#ch49-screen-verify-43-17)では `NoSlowLink : 1`（既定で低速リンク時は処理しない）と `NoBackgroundPolicy : 0`（バックグラウンド更新でも変更検出のため CSE は呼ばれ、実際の導入は次回同期フォアグラウンドへ延期する）が設定されており、2.6節の動作と一致します。

さらに詳しく：[3.1.1 製品、機能、コンポーネント](#ch49-installer-internals-48d6d96)、[3.2 設定値・既定値・上限の一覧](#ch49-values)

実機で確かめる：[4.3 AD DS と SYSVOL に保存された登録を確認する](#ch49-observe-registration-source)

<a id="ch49-install-context" name="ch49-install-context"></a>

### 2.4 導入コンテキストと GPO の対象単位

MSI がコンピューター全体に導入されるか、特定の利用者にだけ導入されるかは、GPO をコンピューターの構成とユーザーの構成のどちらに登録したかだけでは決まりません。パッケージのプロパティと、それに応じて Installer が選ぶ保存先のフォルダーも関わります。

<a id="ch49-install-context-a5c9540" name="ch49-install-context-a5c9540"></a>

#### 2.4.1 per-machine と per-user の導入

Windows Installer には per-machine と per-user の導入コンテキストがあります。per-machine はコンピューター全体、per-user は特定利用者の登録と位置を使います。この区別は、GPSI の GPO がコンピューター側かユーザー側かという対象単位と関連しますが、同じ意味の単語ではありません。一般には、MSI 自身の設計と ALLUSERS、対応する MSIINSTALLPERUSER などのプロパティが、実際のコンテキストを決めます[[3]](#ch49-ref-3)。そのうえで、ユーザーのグループポリシーで配布したアプリケーションは、そのコンピューターのほかの利用者には見えません[[8]](#ch49-ref-8)。たとえば `ALLUSERS=1`（per-machine 指定）のパッケージをユーザーの構成で割り当てた場合、アドバタイズされたショートカットは利用者のプロファイル配下に作られる一方、導入後の実行ファイルは `C:\Program Files` 配下に配置されます。資料は per-machine のショートカットが All Users のプロファイルに置かれると説明しますが[[3]](#ch49-ref-3)、ユーザーの構成でアドバタイズした場合の動作は、この画面のとおり利用者のプロファイルです（[4.2.1節](#ch49-screen-verify-43-01-a-section)）。`msiexec` で直接導入した per-machine の製品は、共通の Start メニューに置かれます（[4.6.2節](#ch49-screen-verify-43-09-a-section)）。したがって、GPO の対象単位と MSI のプロパティは、どちらも結果に関わりますが、同じものではありません。

per-machine の導入は全ユーザー向けのショートカット、HKLM のクラス登録、コンピューター全体の製品登録へ作用します。per-user の導入はその利用者のプロファイルと HKCU などへ作用します。そのため、ユーザー A が導入した製品がユーザー B の画面に見えないというだけで製品が存在しないとは判断できません。インベントリや保守も導入コンテキストを区別する必要があります。

公開した MSI をユーザーが選ぶ方式でも、パッケージが per-machine の導入を要求し、その導入が管理される条件を満たすかどうかを確認します。ユーザーに公開したから必ずユーザープロファイル内へだけインストールされる、という推論はできません。逆にコンピューターに割り当てた MSI でも、利用者が最初に実行したときに利用者ごとの構成が完了するため[[1]](#ch49-ref-1)、初回起動時にユーザー固有の登録や設定が発生します。

さらに詳しく：[3.1.1 製品、機能、コンポーネント](#ch49-installer-internals-48d6d96)

<a id="ch49-observe-hklm-hkcu-uninstall" name="ch49-observe-hklm-hkcu-uninstall"></a>

#### 2.4.2 HKLM と HKCU の Uninstall キーによる導入コンテキストの境界の表示

per-machine と per-user の導入コンテキストの違いは、コンピューター全体の `HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall` と、サインイン中ユーザー固有の `HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall` の登録件数に表れます。次のコマンドで双方の件数を表示できます。

```powershell
"HKLM Uninstall entries (per-machine): $((Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall').Count)"
"HKCU Uninstall entries (per-user)   : $((Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue).Count)"
```

<a id="ch49-screen-verify-43-12" name="ch49-screen-verify-43-12"></a>

![画面49-6 HKLM および HKCU の Uninstall 登録件数比較](../images/captures/VERIFY-49-12.png)

**画面49-6**　HKLM および HKCU の Uninstall 登録件数比較

[画面49-6](#ch49-screen-verify-43-12)では、per-machine 側の `HKLM` に 21件のアンインストール登録がある一方、現在のセッションユーザーの `HKCU` 側は 0件となっています（64ビット OS 上で 32ビット MSI が per-machine 導入された場合は `HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall` にも登録されます）。導入済み製品の棚卸しを行うときは、per-machine（64ビット／32ビット）と対象ユーザーの `HKCU` のどちらのコンテキストに導入されたかを分けて照会します。

<a id="ch49-install-context-c33af06" name="ch49-install-context-c33af06"></a>

#### 2.4.3 保存先のフォルダーと32ビット・64ビットのパッケージ

パッケージは32ビットか64ビットのどちらかに決まっており、MSI のファイル名からは見分けられません。64ビット OS の Installer は両方を導入できる一方、32ビット OS が扱えるのは32ビットのパッケージに限られます[[19]](#ch49-ref-19)。そのため、ファイル名に頼らずパッケージの対象アーキテクチャ、コンポーネントの属性、レジストリビュー、カスタムアクション、ドライバーのアーキテクチャを調べる必要があります。Windows Server 2025 は64ビット OS なので、Installer は32ビットのパッケージも導入対象にできます。ただし、OS がそのアプリケーションを実行できるか（互換性）と、パッケージがその OS へ導入できるかは別の条件であるため、旧32ビット製品については両方を個別に確かめます。配布の登録には、32ビット用のパッケージを64ビットの端末へ配布するかどうかに関わる情報があります。AD の `packageFlags` には `0x00010000`（Windows XP Professional x64 Edition と64ビット版の Windows Server 2003 では実行しない、32ビット版の Windows 用のパッケージ）が定義されています[[23]](#ch49-ref-23)。RSoP の `AllowX86OnIA64` は、x86 専用のアプリケーションを64ビットのプロセッサーの端末に配布できるかを示し、`TRUE` なら配布できます[[22]](#ch49-ref-22)。

Installer はコンテキストに応じてフォルダープロパティと登録の位置を扱います。DesktopFolder、ProgramMenuFolder、ProgramFilesFolder などの論理的なプロパティと、対象端末上の具体的なパスは同じではありません。たとえば、64ビットの Windows で per-machine として導入するとき、ProgramFilesFolder は `C:\Program Files (x86)`、ProgramFiles64Folder は `C:\Program Files` を指します[[3]](#ch49-ref-3)。インストール先を `ProgramFiles64Folder` 配下に定義する 64ビットパッケージであれば `C:\Program Files` に入ります（実機の Directory テーブルでも、`INSTALLDIR` は `ProgramFiles64Folder` の下の `DemoApp` と定義されています。[4.6.2節](#ch49-screen-verify-43-09-a-section)）。このため、ファイル名だけでは、ビット数も保存先も決まりません。

ユーザーが Documents などをリダイレクトしている場合（[第51章](51-folder-redirection.md#ch51-known-folders)）、MSI やカスタムアクションがその既知フォルダーを使うとネットワーク保存先が関係します。サービスとして実行するカスタムアクションは、対話ユーザーの環境で動いていないので、対話ユーザーの場所を前提にしていると、想定どおりのパスが得られないことがあります。どの主体のどのフォルダーを使うのかは、パッケージの作成時に決めてください。

さらに詳しく：[3.1.1 製品、機能、コンポーネント](#ch49-installer-internals-48d6d96)

<a id="ch49-source-access" name="ch49-source-access"></a>

### 2.5 配布元の UNC、権限、ソースの保持

MSI の本体を置く配布元の共有は、初回導入のときに読まれるだけでなく、導入の後も修復、機能の追加、削除のときに使われることがあります。

<a id="ch49-source-access-0d9c5c7" name="ch49-source-access-0d9c5c7"></a>

#### 2.5.1 完全な UNC と共有の権限

MSI 登録には安定した完全 UNC を用います。管理者のローカルドライブやマップドドライブは、起動中のクライアントに同じ意味で存在しません。例えば管理者のドライブ文字が共有へ割り当てられていても、LocalSystem の起動処理にはそのユーザーセッションのマッピングがありません。管理者が GPMC で登録するときも、Browse ボタンを使わず、完全な UNC パスを入力します[[1]](#ch49-ref-1)。UNC を登録するのは、インストール要求を実行する主体が配布元を一意に解決できるようにするためです。[[1]](#ch49-ref-1)

コンピューター割り当てのネットワークアクセスでは、ドメイン参加端末のコンピューターアカウントに読み取りを許可する必要があります。Domain Computers などの必要なコンピューター群へ共有と NTFS の読み取りを与え、フォルダーの一覧、パスの走査、MSI、CAB、MST の取得まで確認します。ユーザーに読み取りがあっても、コンピューターアカウントに無ければ起動時導入は失敗します。ユーザーへの割り当てと公開では、受け取る利用者が .msi の場所にアクセスできる必要があります[[8]](#ch49-ref-8)。対象が利用者なら、利用者のグループに読み取りを与えます。

コンピューター割り当ての GPO で製品を配るとき、配布元の共有から `Domain Computers` の読み取り許可だけを外した場合と、読み取り許可を戻した場合の起動結果の違いを[図49-5](#figure-49-software-installation-09)で比較します。実機では、許可を外すと起動時の導入が失敗し、戻すと成功します（[4.4.1節](#ch49-screen-verify-43-05-e-section)）。

<a id="figure-49-software-installation-09" name="figure-49-software-installation-09"></a>

![図49-5 共有の Read を外した起動と戻した起動](../images/49-software-installation-09.png)

**図49-5**　共有の Read を外した起動と戻した起動

[図49-5](#figure-49-software-installation-09)のとおり、配布元共有から読み取り許可を外した起動では Installer の詳細ログに `2203` と `0x80030005`（アクセス拒否）、CSE の完了にイベント `7016` が記録されて製品は導入されません。一方、読み取り許可を戻した起動では詳細ログが `Return value 1`、CSE の完了がイベント `5016` となり製品が導入されます。なお、MsiInstaller のイベント `1040` と `1042` は成功・失敗の両方で記録されるため、導入成否の判断材料には使えません。

一方、配布コンテンツを書き換える権限は、配布管理者などに限定してください。管理インストールとして実行される MSI を一般利用者が置換できる共有は、権限昇格に悪用される経路になります。読めることと書けることを一括で「アクセス権あり」と扱わず、配布対象へは読み取り、パッケージ管理者へは変更という役割に分けてください。利用者にインストールさせる目的で `AlwaysInstallElevated` を有効にしても GPSI の代替にならず、不要な権限昇格を生みます（[3.1.7節](#ch49-installer-policies)）。

実機で確かめる：[4.4.1 Read を外した後の起動（未導入のまま）](#ch49-screen-verify-43-05-e-section)

<a id="ch49-source-access-129847e" name="ch49-source-access-129847e"></a>

#### 2.5.2 導入の後も使われる配布元と Source List

標準の探索では最後に利用したソースを確認した後、ネットワーク、メディア、URL の候補を順に探します。ユーザー側のポリシー `SearchOrder`（`HKCU\Software\Policies\Microsoft\Windows\Installer`、n＝ネットワーク、m＝メディア、u＝URL）に値がなければ、この順になります[[20]](#ch49-ref-20)。探索の途中で利用者に Browse ダイアログを提示できる場合もありますが、UI を表示しない設定（UI レベル None）ではそのダイアログを出せません。対話的な手動修復なら利用者がソースを選んで成功する製品も、起動時の無人処理では同じ回復ができません。[[6]](#ch49-ref-6)

導入後に端末へ残るソース情報と、修復・保守時の探索順序を[図49-6](#figure-49-software-installation-10)に示します。

<a id="figure-49-software-installation-10" name="figure-49-software-installation-10"></a>

![図49-6 導入のあとに残る配布元の情報](../images/49-software-installation-10.png)

**図49-6**　導入のあとに残る配布元の情報

[図49-6](#figure-49-software-installation-10)のとおり、製品が導入された端末にはローカルキャッシュとは別に SourceList が登録され、配布元の場所が保持されます。修復や保守が必要になると、Windows Installer はこの SourceList を手がかりに配布元の共有を探します。探索は既定で「最後に使ったソース」「ネットワーク」「メディア」「URL」の順に進みますが、UI レベル None の無人処理では Browse ダイアログを表示できないため、配布元へ到達できない場合はそのまま失敗します。

このため、ソース障害の試験では、管理者が別の共有を選んで修復できたかどうかでは足りません。サービスの実行主体が、登録済みの候補から必要な MSI と関連ファイルを追加の操作なしで取得できるかを確かめてください。SourceList に登録があっても、別の名前で置いたパッケージが、互換性のある保守ソースとして使えるとは限りません。

実機で確かめる：[4.4.2 Installer の製品の登録と SourceList](#ch49-screen-verify-43-06-a-section)

<a id="ch49-observe-installer-products-sourcelist" name="ch49-observe-installer-products-sourcelist"></a>
<a id="ch49-observe-installer-location-managed" name="ch49-observe-installer-location-managed"></a>

#### 2.5.3 Installer\Products の製品 GUID 登録と Managed キーの表示

Windows Installer は製品ごとの保守情報と `SourceList` を `HKLM:\SOFTWARE\Classes\Installer\Products` に、システム全体の管理領域を `HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Installer` に保持します（導入コンテキストの境界は[2.4.1節](#ch49-install-context-a5c9540)）。次のコマンドで登録状況を表示できます。

```powershell
Get-ChildItem 'HKLM:\SOFTWARE\Classes\Installer\Products' -ErrorAction SilentlyContinue | Select-Object -First 6 PSChildName | Format-Table -AutoSize
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Installer' -ErrorAction SilentlyContinue | Select-Object InstallerLocation,Managed | Format-List
```

<a id="ch49-screen-verify-43-16" name="ch49-screen-verify-43-16"></a>

![画面49-7 Installer\Products 配下の製品登録 GUID キー一覧](../images/captures/VERIFY-49-16.png)

**画面49-7**　Installer\Products 配下の製品登録 GUID キー一覧

<a id="ch49-screen-verify-43-19" name="ch49-screen-verify-43-19"></a>

![画面49-8 CurrentVersion\Installer の InstallerLocation・Managed 設定](../images/captures/VERIFY-49-19.png)

**画面49-8**　CurrentVersion\Installer の InstallerLocation・Managed 設定

[画面49-7](#ch49-screen-verify-43-16)には、導入済みの MSI 製品が 32文字の圧縮 GUID（packed GUID）キー名（`25EDCC16...` など）で並んでおり、各キーの直下に `SourceList` サブキーが保持されます（[4.4.2節](#ch49-screen-verify-43-06-a-section)）。[画面49-8](#ch49-screen-verify-43-19)では `InstallerLocation` が `C:\Windows\System32\` を指しており、利用者別の管理対象製品が登録された場合は、`CurrentVersion\Installer` の下の `UserData\<SID>\Products` や `Managed\<SID>` サブキーに管理情報が格納されます（`Managed` はサブキーの名前で、この画面では値として表示されません）。

実機で確かめる：[4.4.2 Installer の製品の登録と SourceList](#ch49-screen-verify-43-06-a-section)

<a id="ch49-source-access-59e9b2c" name="ch49-source-access-59e9b2c"></a>

#### 2.5.4 DFS 名前空間とソースの冗長化

分散ファイルシステム（DFS）の名前空間（DFS Namespaces）を使えば、物理サーバー名の変更を論理 UNC から切り離し、サイトに応じた参照を提供できます。しかし DFS 名前空間そのものはコンテンツを複製しません。複数ターゲットを用意するなら、どのターゲットへ参照されても同じバージョンの MSI と関連ファイルが取得できるように、別途複製と公開順序を設計します。ファイルをコピーし始めた途中で新しい GPO を配布すると、一部ターゲットだけ CAB が無い状態になります。そのターゲットに参照された端末では、導入や修復が失敗します。

ソースの冗長性を設計する時は、DFS 参照のターゲット、Installer のソース候補、同一パッケージのバージョン、ソースを参照するコンピューターとユーザーの権限を揃えてください。故障した共有を一覧から削除しただけでは、既存製品のソース状態が同じ瞬間に更新されるとは限りません。保守を含むライフサイクル全体でソースの識別と保持を管理してください。

さらに詳しく：[3.1.4 MST による変換](#ch49-installer-internals-8d6a9ec)、[3.2 設定値・既定値・上限の一覧](#ch49-values)

実機で確かめる：[4.4 配布元へのアクセスと導入後の参照先を確認する](#ch49-observe-source-access)

<a id="ch49-foreground-install" name="ch49-foreground-install"></a>

### 2.6 起動・サインイン時の処理とバックグラウンド更新

配布元を読める状態にしても、導入はいつでも始まるわけではありません。GPO の変更を見つける時点と、本体を導入する時点が分かれているからです。この2つの時点の分担を[図49-7](#figure-49-software-installation-02)に示します。

<a id="figure-49-software-installation-02" name="figure-49-software-installation-02"></a>

![図49-7 バックグラウンド更新とフォアグラウンドでの導入](../images/49-software-installation-02.png)

**図49-7**　バックグラウンド更新とフォアグラウンドでの導入

[図49-7](#figure-49-software-installation-02)のとおり、通常の周期的なバックグラウンド更新では GPSI CSE が変更を検出して処理を先送りするだけで、アプリケーション本体は導入されません。[[2]](#ch49-ref-2) 実際の導入は、次の起動またはサインイン時のフォアグラウンド処理で実行され、処理の開始、Windows Installer による導入、CSE の完了という順に完了します。

Software Installation は、利用者がログオンしていない状態で、使い始める前にフォアグラウンドで処理する必要があります。GPO の変更をバックグラウンド更新で認識しても、業務セッションを中断してインストールが始まることはなく、処理は次の同期フォアグラウンド処理まで先送りされます（`GroupPolicy/Operational` のイベント 6035・8016）。

Windows 10/11 のクライアントは、既定では処理を同期にせず、ネットワークが使えるようになってからバックグラウンドで適用します。そのため、Software Installation と [Folder Redirection](../GLOSSARY.md#term-folder-redirection) は、変更の適用に 2回のログオンを要します[[15]](#ch49-ref-15)。1回で確実に適用するには、ポリシー「Always wait for the network at computer startup and logon」（Computer Configuration > Administrative Templates > System > Logon）を有効にして、同期で適用させます[[15]](#ch49-ref-15)。

ただし、次の利用者がログオンするときは、クライアントでも常にネットワークを待ちます。この例外はユーザーのログオン時の処理（ユーザーに割り当てた製品やフォルダーのリダイレクトなど）に当たります。コンピューターに割り当てた製品が起動時に1回で導入されるかどうかは、起動時の処理が同期かどうか（「Always wait」を有効にした端末、Windows Server 2008 以降のサーバー）で見ます。

- 移動プロファイル、ホームディレクトリ、ユーザーオブジェクトのログオンスクリプトを持つ利用者
- 一度もサインインしていない利用者

Windows Server 2008 以降のサーバーは、起動時に同期で処理します[[15]](#ch49-ref-15)。必要なログオンの回数は、既定と例外で変わるので、対象の端末の設定で確かめます（[第42章の同期が必要な設定](42-core-group-policy.md#ch42-processing-triggers-566072b)）。

変更が適用されるまでに必要なログオン回数が決まる条件を[図49-8](#figure-49-software-installation-11)に示します。

<a id="figure-49-software-installation-11" name="figure-49-software-installation-11"></a>

![図49-8 変更の適用に必要なログオンの回数](../images/49-software-installation-11.png)

**図49-8**　変更の適用に必要なログオンの回数

[図49-8](#figure-49-software-installation-11)から分かるとおり、必要なログオン回数は処理が同期か非同期かで分かれます。Windows Server 2008 以降のサーバーは起動時に同期処理を行い、「Always wait for the network」を有効にした端末も同期で処理されます。ユーザーのログオン時の処理では、例外の利用者のログオンも常にネットワークを待ちます。これらのいずれかに該当する処理の変更は1回で適用されますが、どれにも当たらないクライアントは既定の非同期処理となるため、変更が反映されるまでに2回のログオンが必要です。

コンピューター割り当てで「サインアウトしたがインストールされない」という事象は、ユーザーとコンピューターの異なる処理時点を見落としていることがあります。ユーザーセッションを終えるだけでは、コンピューター起動時のフォアグラウンド処理は始まりません。OS のシャットダウンと再起動では動作が違うことがあるので、検証では、管理された再起動を使って処理の開始点をそろえます。再起動なら、コンピューターの起動時の処理が必ず実行されるからです。

同期処理は、ネットワークと DC および配布元が準備できるまで待つことに意味があります。起動時にネットワークの使用可能の通知を待つ時間は、ポリシー「Specify startup policy processing wait time」（Computer Configuration > Administrative Templates > System > Group Policy）で決まり、未構成の場合の既定の待ち時間は 30 秒と説明されています[[16]](#ch49-ref-16)。2023年8〜9月の更新より前の版では、未構成のとき `HKLM\Software\Microsoft\Windows\CurrentVersion\Group Policy\History` の `AvgWaitTimeoutAtStartup` と `CurrentWaitAtStartup` から待ち時間を取得するため、算出が誤って 30 秒待たないことがありました[[25]](#ch49-ref-25)。待ち時間を固定するには、このポリシーを構成します。この設定が待つのはネットワーク使用可能の通知までです。無線のコンピューター認証の失敗、ユーザーサインイン後にしか張られない VPN、配布元での SMB アクセス拒否といった問題は、待ち時間を延ばしても解決しません。起動時のフォアグラウンド処理に必要な通信経路は、無線（[第53章](53-wireless-policy.md#ch53-machine-user-auth)）、[IPsec](../GLOSSARY.md#term-ipsec)（[第52章](52-ipsec-policy.md#ch52-request-and-require)）、名前解決（[第5章](05-dns-ad.md#ch05-dc-locator)）、GPO 基盤（[第42章](42-core-group-policy.md#ch42-processing-triggers)）で扱っています。

低速リンクと認識された場合に拡張が処理されるかどうかは、設定で決まります。低速リンクの判定は「Configure Group Policy slow link detection」で決まり、既定のしきい値は 500 kbps で、0 にするとすべて高速とみなします[[16]](#ch49-ref-16)（[第42章の低速リンク](42-core-group-policy.md#ch42-processing-triggers-e537014)も参照します）。

ソフトウェアインストールのポリシーで選べるのは、「Allow processing across a slow network connection」（低速でも処理する）と「Process even if the Group Policy objects haven't changed」（GPO が変わっていなくても処理する）の2つです。「Do not apply during periodic background processing」の選択肢はありません[[16]](#ch49-ref-16)。

「Change Group Policy processing to run asynchronously when a slow network connection is detected」を有効にすると、低速の接続では常に非同期で処理し、Software Installation、Folder Redirection、Drive Maps は適用されません。例外は、ドメイン参加後の最初の起動と、Always wait for the network を有効にした場合です[[16]](#ch49-ref-16)。

低速でも処理させる変更は、WAN 越しの大容量 MSI を多数端末が起動時に読み取ることを許可する変更です。対象の回線容量、台数、パッケージのオンデマンド取得、帯域の集中を測定してから採用してください。GPO が小さくても、MSI の配信が小さいとは限りません。

<a id="ch49-observe-swi-sync-foreground-policy" name="ch49-observe-swi-sync-foreground-policy"></a>

#### 2.6.1 同期フォアグラウンド処理を制御する SyncForegroundPolicy の表示

「Always wait for the network at computer startup and logon」に対応するレジストリ値 `SyncForegroundPolicy` の有無によって、ソフトウェア配布の変更が 1回の起動・サインインで適用されるか 2回必要になるかが決まります。クライアント端末では次のコマンドで現在値を表示できます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows NT\CurrentVersion\Winlogon' -ErrorAction SilentlyContinue | Select-Object SyncForegroundPolicy | Format-List
```

<a id="ch49-screen-verify-43-18" name="ch49-screen-verify-43-18"></a>

![画面49-9 Policies\Windows NT\CurrentVersion\Winlogon の SyncForegroundPolicy](../images/captures/VERIFY-49-18.png)

**画面49-9**　Policies\Windows NT\CurrentVersion\Winlogon の SyncForegroundPolicy

[画面49-9](#ch49-screen-verify-43-18)では出力が空欄となっており、`SyncForegroundPolicy` が未構成であることが分かります。

| `SyncForegroundPolicy` の状態 | ソフトウェア配布変更後の適用回数（Windows クライアント） | 起動・サインイン時の動き |
|---|---|---|
| 未構成／無効（既定） | **2回の起動／サインインが必要** | 1回目は非同期で変更検出のみ（イベント `6035`・`8016`）、2回目の同期フォアグラウンドで導入 |
| 有効（`1`：Always wait for the network を有効化） | **1回で適用** | 起動・サインイン時にネットワーク確立を待ってから同期で導入を実行 |

> [!NOTE]
> 手元の試験環境で違いを確かめる場合は、試験用 OU の GPO で「Computer Configuration > Policies > Administrative Templates > System > Logon > Always wait for the network at computer startup and logon」を有効にして `gpupdate /force` を実行し、`SyncForegroundPolicy = 1` が書き込まれた状態でパッケージ配布を試してください。確認後は「未構成」に戻して `gpupdate /force` を実行してください。

さらに詳しく：[3.2 設定値・既定値・上限の一覧](#ch49-values)

実機で確かめる：[4.5 バックグラウンド更新と起動時の導入を確認する](#ch49-observe-foreground-install)

<a id="ch49-distribution-plan" name="ch49-distribution-plan"></a>

### 2.7 配布の計画、検証、記録

1つのパッケージを配る計画は、配る前の検証と、配った後の記録に分かれます。検証で確かめた内容と記録は、[4.7節](#ch49-install-diagnosis)の調査をたどる手がかりになります。

<a id="ch49-distribution-plan-5c5dc3b" name="ch49-distribution-plan-5c5dc3b"></a>

#### 2.7.1 一件のパッケージで配布計画を検証する

次のような例で考えます。管理用エージェントの MSI をコンピューターへ割り当てる場合は、まずベンダーが無人インストールに対応し、必要な外部 CAB と変換ファイルを提供していることを確認してください。起動時の導入は利用者の操作なしに実行されるので、対話を要求するインストーラーでは成立しないからです。次に、そのバージョンのファイルを検証済みの UNC 配布元へそろえ、対象のコンピューターアカウントが読み取れるようにしてください。

展開時はまず GPO を検証用 OU へ限定し、対象コンピューターが GPO を取得した後に起動時のフォアグラウンド処理と Installer の完了を確かめてください。利用者が手動で MSI を実行して成功した結果は、管理者などが対話で実行したもので実行主体も条件も違うため、GPSI の試験の代わりにはなりません。端末の再起動後にエージェントサービスが期待どおり動くか、標準ユーザーで利用できるか、管理サーバーへ接続できるかも確認してください。

更新では、旧製品を持つ端末と新規端末を分けて検証してください。新規端末が新 MSI で成功しても、旧 ProductCode からの更新、旧 MST、元ソース、保守処理の互換性が確認されたとは限りません。旧製品の保守には旧 MST と元のソースが必要になります（[3.1.4節](#ch49-installer-internals-8d6a9ec)、[2.5.2節](#ch49-source-access-129847e)）。ベンダーが定義した更新関係と、GPO のアップグレード関係を両方確認します。

削除では対象から外す条件とアンインストール方針を決め、ユーザーデータを残すか、エージェント登録を解除するか、再起動が必要かを検証してください。GPO で「利用を続けさせたまま、新規の導入だけを止める」を選んでも、既存の製品は端末に残ります。そのため、これは全端末から製品を削除したことにはなりません。

ネットワーク不通のモバイル端末は、ドメインの対象方針が変わっても直ちにその変更を知れません。将来接続した時の適用、起動時に利用できる経路、旧ソースの保持を含めて運用を決めてください。期限付きの配布やインターネット端末の検出・再試行を厳密に管理したい場合、GPSI の範囲を超える配布基盤を検討します。

<a id="ch49-distribution-plan-75f802a" name="ch49-distribution-plan-75f802a"></a>

#### 2.7.2 配布の記録と製品状態の証拠

パッケージごとの記録には GPO GUID、割り当て・公開の種別、対象スコープ、MSI のバージョンと製品識別、UNC、変換、対応 OS、配布元 ACL、削除方針、更新関係を含めます。端末の証拠には適用 GPO、フォアグラウンド処理時刻、Installer ログ、製品コンテキスト、再起動と動作確認を含めます。障害のときに、どの登録と端末の状態が食い違うかをたどるためです。

配布の一覧は利用者向けの支援情報と管理者向けの技術識別を両方持つとよいです。表示名とサポート URL だけでは、旧ソースや変換を必要とする保守障害を再現できません。MSI 本体、関連ファイル、管理登録、適用結果を結び付けることで、公開から撤去まで同じ製品状態を追跡できます。

運用の成功条件には新規導入だけでなく、旧バージョンを保持する端末の修復とアンインストールも含めます。新しい配布元へ移す時は、登録された UNC、DFS 参照、元パッケージ識別、MST、外部 CAB を照合してください。内容が似た別パッケージを置いても、既存端末の保守ソースとして一致する保証はありません。配布元の UNC、MST、CAB は、製品が端末に残る間は保持してください。

同じ表示名のアプリケーションでも、ProductCode や PackageCode が異なれば保守が違うことがあります。同じ UNC でも内容を上書きしていたら、過去に配ったバージョンを再現できません。表示名だけの一覧にせず、`ProductCode`、`PackageCode`、UNC、MST を記録してください。

さらに詳しく：[3.1.4 MST による変換](#ch49-installer-internals-8d6a9ec)、[3.1.5 MSP、更新、再展開](#ch49-installer-internals-6e0ba9c)

実機で確かめる：[4.7 ソフトウェアの配布が失敗した段階を確認する](#ch49-install-diagnosis)

<a id="ch49-observations" name="ch49-observations"></a>

### 2.8 状態の確認に使う値とコマンド

ソフトウェア配布の調査では、GPO の登録、CSE の処理、Windows Installer のトランザクションと導入結果を分けて確認します。確認に使う主な値とコマンドは次のとおりです。

| 値・状態 | 意味 | 確認方法・表示 | 関連する節 |
| --- | --- | --- | --- |
| 適用された GPO | 配布を登録した GPO が対象の処理で選ばれたかを確認できます。| gpresult | [4.7.1 調べる順序と実行主体](#ch49-install-diagnosis-3dc2013)、[4.7 ソフトウェアの配布が失敗した段階を確認する](#ch49-install-diagnosis) |
| Software Installation CSE の 4016 と 5016 | CSE が処理を開始し、完了した時刻を Installer 側の記録と突き合わせられます。| GroupPolicy Operational ログ（[画面49-22a](#ch49-screen-verify-43-08-b)） | [4.7.2 確認する記録と突き合わせ方](#ch49-install-diagnosis-7921dfb)、[4.7 ソフトウェアの配布が失敗した段階を確認する](#ch49-install-diagnosis) |
| MsiInstaller の 1040 と 1042 | Installer のトランザクションの開始と終了です。この組だけでは導入成功を示しません。| Application ログ（[画面49-22b](#ch49-screen-verify-43-08-c)） | [4.7.2 確認する記録と突き合わせ方](#ch49-install-diagnosis-7921dfb)、[4.7 ソフトウェアの配布が失敗した段階を確認する](#ch49-install-diagnosis) |
| 配布した製品の有無 | 対象端末で導入が確認できるかを、拡張や Installer のログと照合できます。| Get-Package（[画面49-17a](#ch49-screen-verify-43-05-e)、[画面49-17c](#ch49-screen-verify-43-05-i)） | [2.5.1 完全な UNC と共有の権限](#ch49-source-access-0d9c5c7)、[4.4.1 Read を外した後の起動（未導入のまま）](#ch49-screen-verify-43-05-e-section) |
| RSoP の配布の記録 | 配布したアプリケーションごとに、適用・削除の別と、その契機や理由を確認できます。| Windows Management Instrumentation（WMI）の `RSOP_ApplicationManagementPolicySetting`（コンピューター側は `root\rsop\computer`、ユーザー側は `root\rsop\user` の下の利用者ごとの名前空間） | [2.2.5 アンインストールと再アドバタイズ](#ch49-assignment-publication-a602881)、[第45章 2.3.2節](45-rsop.md#ch45-observe-rsop-wmi) |

RSoP のログ記録モードでは、Software Installation CSE が処理したアプリケーションが `RSOP_ApplicationManagementPolicySetting` クラスのインスタンスとして記録されます。適用されたアプリケーションの導入の契機、削除されたアプリケーションの削除の契機と形、優先の判定の理由は、次のプロパティで読めます。[[22]](#ch49-ref-22)

| プロパティ | 記録される内容 | 値 |
| --- | --- | --- |
| `EntryType` | インスタンスの種類 | `1` 適用、`2` 削除、`3` コントロールパネルのプログラムの一覧の項目 |
| `DeploymentType`・`AssignmentType` | 割り当てか公開か、割り当てならアドバタイズか完全導入か | `DeploymentType`：`1` 割り当て、`2` 公開。`AssignmentType`：`1` 割り当てではない、`2` アドバタイズ、`3` サインイン時に完全導入 |
| `ApplyCause` | 導入の契機（`EntryType` が適用のときだけ） | `1` 割り当て、`2` 利用者がコントロールパネルから導入、`3` ユーザープロファイルへの導入、`4` 拡張子による起動、`5` CLSID による起動、`6` サインイン時の強制アップグレード、`7` ProgID による起動、`8` 再展開 |
| `RemovalCause` | 削除の契機 | `1` 削除されていない、`2` アップグレード、`3` 管理者による削除、`4` 利用者による削除、`5` 管理の範囲外、`6` 変換ファイルの競合、`7` 製品の競合、`8` 移動プロファイルを使う別の端末で削除 |
| `RemovalType` | 適用されなくなった形 | `1` 削除されていない、`2` アップグレード、`3` アンインストール、`4` 管理外 |
| `LossOfScopeAction` | 管理の範囲外になったときの動作 | `1` アンインストール、`2` 管理外にする |
| `PrecedenceReason` | ほかのアプリケーションとの優先の判定の理由 | `1` 言語、`2` 製品コードの競合、`3` 時刻（資料に説明なし）、`4` アップグレード、`5` 最優先、`6` 任意のアップグレード |
| `LanguageMatch`・`IgnoreLanguage` | パッケージの言語と端末の言語の一致の仕方 | `LanguageMatch`：`1` システムの言語、`2` 英語、`3` 言語を無視（`IgnoreLanguage` が `TRUE`）、`4` 言語に依存しない、`5` 一致しない |
| `OnDemandFileExtension`・`OnDemandClsid`・`OnDemandProgId` | オンデマンド導入の契機になった拡張子、CLSID、ProgID | 文字列 |
| `ScriptFile` | アドバタイズ スクリプト（`.aas`）の完全なパス | 文字列 |
| `RedeployCount` | 再展開の回数 | 整数 |

さらに詳しく：[3.2 設定値・既定値・上限の一覧](#ch49-values)

<a id="ch49-details" name="ch49-details"></a>

## 3. 詳細：ソフトウェア配布を支える Windows Installer の内部構造と設定値

<a id="ch49-installer-internals" name="ch49-installer-internals"></a>

### 3.1 Windows Installer のデータ構造と処理

前提：[2.2 割り当て、公開、アドバタイズの違い](#ch49-assignment-publication)、[2.3 登録情報とアプリケーション本体の2つの経路](#ch49-registration-source)、[2.4 導入コンテキストと GPO の対象単位](#ch49-install-context)

[2.3節](#ch49-registration-source)で説明したように、GPSI が行うのは登録と導入の要求までで、実際に製品を導入するのは Windows Installer です。配布の結果は、MSI の中の識別子や、修復、ロールバック、変換、パッチの動きに左右されます。

<a id="ch49-installer-internals-48d6d96" name="ch49-installer-internals-48d6d96"></a>

#### 3.1.1 製品、機能、コンポーネント

MSI はインストール命令を格納するデータベースです。製品はユーザーに見える導入単位、機能は管理者または利用者が選択できる構成単位、コンポーネントはファイル、レジストリ、ショートカットなどを管理する基本単位です。機能とコンポーネントは同義ではありません。複数の機能が同じコンポーネントを参照することもあり、Windows Installer は共有される要素の状態を管理します。

ProductCode は製品を識別し、PackageCode は特定のパッケージを識別します。UpgradeCode や Upgrade テーブルは製品系列と更新対象の判定に使われます。導入済みの製品は、Uninstall キーの名前としても ProductCode で登録されます（[画面49-20b](#ch49-screen-verify-43-04-b)）。ファイル名を同じにして中身だけ入れ替えても、これらの識別子が意図する更新関係は自動的には成立しません。既存端末の保守が旧パッケージを必要とする状態で配布元を置換すると、新規導入は成功しても修復や削除だけが失敗する運用を作ってしまいます。

MSI 内部の階層構造と各層を識別する GUID の対応を[図49-9](#figure-49-software-installation-06)に示します。

<a id="figure-49-software-installation-06" name="figure-49-software-installation-06"></a>

![図49-9 MSI の階層と識別子](../images/49-software-installation-06.png)

**図49-9**　MSI の階層と識別子

[図49-9](#figure-49-software-installation-06)のとおり、MSI の内部は MSI ファイル、製品、機能、コンポーネントの順に細かい単位へ分かれています。それぞれの単位には固有の識別子があり、PackageCode はパッケージ、ProductCode と UpgradeCode は製品、ComponentId はコンポーネントを識別します（ProductCode、UpgradeCode、PackageCode はそれぞれ別の GUID です）。また、KeyPath はコンポーネントの存在を判定する基準となるリソースであり、[3.1.2節](#ch49-installer-internals-4394667)の修復処理で使われます。

実機で確かめる：[4.6.1 Property テーブルと PackageCode](#ch49-screen-verify-43-04-a-section)

<a id="ch49-installer-internals-4394667" name="ch49-installer-internals-4394667"></a>

#### 3.1.2 自己修復と KeyPath の検出

Windows Installer の自己修復が検出するのは、パッケージの Component テーブルにある KeyPath のリソースだけです。機能のアドバタイズされたショートカットが呼ばれたとき、必要なコンポーネントのファイルまたはレジストリキーが欠けていれば、Installer は修復または再導入を要求します[[5]](#ch49-ref-5)。

この検出が働くのは、アドバタイズされたショートカットのように Installer に対応した起動経路から呼ばれたときです。何を検出できるかは、パッケージの設計で決まります。不足が見つかったときの修復は、Installer が登録されたコンポーネントの状態を使って、パッケージが登録したリソースを戻す操作です。アプリケーションが独自の方法で保存するデータは MSI の自己修復の対象外であるため[[2]](#ch49-ref-2)、利用者が作成した文書や外部データベースが壊れても MSI の修復では元に戻りません。業務データや外部データベースの保護には、パッケージの自己修復とは別にバックアップを用意してください。

ショートカットをクリックするたびに MSI が起動する場合、「GPO が同じアプリケーションを毎回新規配布している」という原因とは限りません。KeyPath の指定が誤っている、導入先で KeyPath を作成できない、別の処理がそのリソースを削除する、ソース内の対象リソースが破損している、といった場合にも繰り返し検出が失敗します。GPO の対象判定の問題か、Installer の状態検出の問題かを分けて調べる必要があります。

Windows のイベントは、アドバタイズされたショートカットが要求したコンポーネントと、実際に検出に失敗したコンポーネントを区別して記録します[[5]](#ch49-ref-5)。1つ目のメッセージ（「… failed during request for component …」）には導入しようとしていたコンポーネント（Shortcut テーブルの `Component_` 列のもの）が、2つ目（「…, component … failed」）には、KeyPath が欠けたか壊れて検出に失敗したコンポーネントが出ます。この2つが異なる場合、起動元のファイルだけを修復しても原因リソースは残ります。製品、機能、要求コンポーネント、失敗コンポーネント、KeyPath を対応付けて、どのリソースが欠けるのかを確認します。[[5]](#ch49-ref-5)

アドバタイズされたショートカットの起動から自動修復が実行されるまでの流れを[図49-10](#figure-49-software-installation-07)に示します。

<a id="figure-49-software-installation-07" name="figure-49-software-installation-07"></a>

![図49-10 アドバタイズされたショートカットから修復まで](../images/49-software-installation-07.png)

**図49-10**　アドバタイズされたショートカットから修復まで

[図49-10](#figure-49-software-installation-07)のとおり、アドバタイズされたショートカットからアプリを起動すると Windows Installer が KeyPath のリソースを確認し、揃っていればそのまま起動します。欠けている場合は修復を要求し、リソースが戻ったあとに起動します。修復の経過は Application ログに記録され、イベント ID 1001 が修復を要求したコンポーネント、イベント ID 1004 が失敗したコンポーネントと欠けたリソースを示します。実際の記録は[画面49-21a](#ch49-screen-verify-43-09-a)〜[画面49-21d](#ch49-screen-verify-43-09-d)で確認できます。

実機で確かめる：[4.6.2 Shortcut・Component・File などのテーブル](#ch49-screen-verify-43-09-a-section)

<a id="ch49-installer-internals-4fb1b2b" name="ch49-installer-internals-4fb1b2b"></a>

#### 3.1.3 インストールのトランザクションとロールバック

Windows Installer は、パッケージと既存状態を評価し、必要な処理を実行し、成功時に導入状態を確定します。失敗時には、ロールバックで変更を戻します。ただし、ここでいう「トランザクション」が元に戻せるのは Installer の管理下にある変更までで、アプリケーションが起こした外部操作はロールバックでは戻らないので、失敗後に不整合が残ることがあります。

具体的には、Installer は実行用インストールスクリプトを処理する時、対応するロールバックスクリプトを生成し、削除するファイルを保存します。成功時には回復用の一時内容を片付け、失敗時にはロールバックを実行して元の状態へ戻します。既定は失敗したインストールの自動ロールバックです。[[4]](#ch49-ref-4)

この説明でいうスクリプトは、管理者が GPO のログオンスクリプトへ書く PowerShell や BAT と同じものではありません。Installer が製品の導入作業を実行・回復する内部の処理列を意味します。インストールログで失敗したアクションが見える場合、その前に何を変え、どの回復処理が実行されたかを調べます。

とくに、カスタムアクション（Installer の標準の処理では足りないときに、パッケージの作成者が組み込む独自の処理）がネットワーク上のデータを変更したり、別のインストーラーを実行したり、独自サービスで処理を進めたりすると、MSI の標準ロールバックだけでは元に戻らない場合があります。ベンダーがロールバックのカスタムアクションを適切に作成しているか、再試行時に同じ操作が安全か、再起動後に導入が継続できるかをパッケージ評価で確かめます。そうしないと、失敗した端末に外部の変更だけが残ります。

ロールバックそのものは、`DisableRollback` ポリシーで無効にすることもできます（[3.1.7節](#ch49-installer-policies)）。既定は有効です。

Windows Installer のトランザクション処理とロールバックの限界を[図49-11](#figure-49-software-installation-08)に示します。

<a id="figure-49-software-installation-08" name="figure-49-software-installation-08"></a>

![図49-11 トランザクションとロールバック](../images/49-software-installation-08.png)

**図49-11**　トランザクションとロールバック

[図49-11](#figure-49-software-installation-08)のように、導入処理は評価、実行用スクリプトの処理、成功の判定という段階で進みます。成功すれば導入状態を確定して一時内容を片付け、失敗すればロールバックを実行して元の状態へ戻します。既定では自動ロールバックが有効で、`DisableRollback` を 1 にした場合だけ無効になります。ただし、カスタムアクションが行った外部への操作まではロールバックで元に戻りません。

失敗後に同じ MSI を再試行する時、前の外部操作が残っていれば二重処理や状態の混在が起きることがあります。検証では成功した新規導入に加えて、途中失敗、回線切断、再起動要求、再試行、ロールバック後の再導入も含めます。これは GPSI が何度も再適用できることと、パッケージの再試行が安全であることを分けるためです。

GPSI の「インストールを要求した」という事実と、MSI の「トランザクションが成功して製品が導入された」という事実は別です。GPSI がするのは、登録の読み取りと Installer への要求までです。[画面49-17d](#ch49-screen-verify-43-05-j)では、導入に失敗した起動でも、MsiInstaller の 1040 と 1042 のイベントが出ています。そのため、GPO の結果にパッケージが表示されるだけでは、アプリケーションの導入成功は証明されません。製品が実際にあるか、GroupPolicy Operational ログ上で CSE の完了が成功を示す 5016か失敗を示す 7016か、Installer のログで失敗した処理はどれかを順に調べ、最後に実際の起動を確認します（[4.7節](#ch49-install-diagnosis)）。

<a id="ch49-installer-internals-8d6a9ec" name="ch49-installer-internals-8d6a9ec"></a>

#### 3.1.4 MST による変換

MST は基本 MSI へ適用するデータベース変更の集合です。部署ごとの機能選択、既定値、組織用設定を別の変換として持つことで、基本 MSI を不用意に編集せずに配布を分けられます。MST はインストール後の GPO レジストリ設定とは異なり、インストールの解釈時に作用します。

Installer は、導入のときに、その製品が必要とする変換の一覧を登録し[[13]](#ch49-ref-13)、導入、アドバタイズ、オンデマンド導入、保守のたびに、一覧の変換をすべて適用します。導入後は一覧を変えられず、外すにはアンインストールするしかありません[[14]](#ch49-ref-14)。1つのパッケージに適用できる変換は255個までです[[14]](#ch49-ref-14)。一覧の変換が手に入らず、回復もできなければ、処理は失敗します[[13]](#ch49-ref-13)。したがって、配布元の MST を差し替えても、導入済みの端末がその内容へ自動で変わるわけではありません。修復や機能の追加は、配布元の元の MST がなくても、導入のときに保存された変換を取得できれば進みます。per-machine の導入では、変換は `%WINDOWS%\Installer\{ProductCode}` に、per-user の導入では利用者のプロファイルの `Microsoft\Installer\{ProductCode GUID}` に保存されます[[3]](#ch49-ref-3)。保存された変換からも回復できなければ失敗します。

変換の選択と順序は、配布登録の一部として管理します。MST は MSI と同じ期間保ち、基本 MSI と合わせてバージョン管理して、ベンダーの更新方式に従います。MST にもカスタムアクションやセキュリティに影響するプロパティが入り得るため、配布元の書き込み権限は MSI と同じように厳格にします。

<a id="ch49-installer-internals-6e0ba9c" name="ch49-installer-internals-6e0ba9c"></a>

#### 3.1.5 MSP、更新、再展開

MSP は既存製品へのパッチで、元製品との対応、適用順序、製品およびパッケージの識別子、保守のためのキャッシュが関わります。小さな更新を配信できる利点がありますが、GPSI は MSP を自動で配る更新サービスではないので、GPSI での再展開、管理インストール元の更新、ベンダーが提供する適用手順は、それぞれ別に検討します。

GPO の再展開は導入済みの全対象に影響する変更であり、障害が起きた端末一台を調べるための操作ではありません[[1]](#ch49-ref-1)。単一端末の MSI ログから原因を確定する前に全体を再展開すると、配布ポイント、起動時間、業務端末へ大きな負荷を加えます。

GPSI のアップグレード関係と MSI の Upgrade テーブルも同じものではありません。ベンダーの MSI が旧製品を認識して更新する場合と、管理者が GPO で別パッケージとの置換関係を定義する場合があります。前者は製品のパッケージ設計、後者は配布方針です。異なる製品の置換を GPO で指定できても、ユーザーデータやプラグインの互換性が自動的に保証されるわけではありません。

<a id="ch49-installer-internals-459b12d" name="ch49-installer-internals-459b12d"></a>

#### 3.1.6 旧来のパッケージ方式（.zap とリパッケージ）

`.zap` は既存の Setup.exe を指定してユーザーに公開する従来の形式です。MSI に変換するわけではないので、Windows Installer の管理権限やコンポーネントの修復、標準的なロールバック、MST による構成は利用できません。[[2]](#ch49-ref-2) `.zap` はユーザーへの公開にだけ使え、割り当てには使えません[[8]](#ch49-ref-8)。 インストーラーが管理者権限を必要とする場合、権限のないユーザーが `.zap` を選んでもインストールできません。その制約を解消するためにユーザーへ管理者権限を与える設計は避けます。

リパッケージは、インストール前後のファイルとレジストリの差分から MSI を作る方式です。しかし差分には、その時点の OS や別プロセスによる変更が混入し得ます。ベンダーのコンポーネント識別、修復、アップグレード、アンインストールの意味まで復元できるわけではありません。ベンダー提供の MSI とサポートされる管理導入方法を優先します。

<a id="ch49-installer-policies" name="ch49-installer-policies"></a>

#### 3.1.7 Windows Installer のポリシー

Windows Installer の動作を変えるシステムポリシーのうち、ロールバック、ログ出力、常時昇格の3つは運用とセキュリティに直接関わります。

- `DisableRollback`（`HKLM` はコンピューター単位導入用、`HKCU` はユーザー単位導入用の `SOFTWARE\Policies\Microsoft\Windows\Installer`）：`1` にするとロールバック用のファイルを保存せず、自動ロールバックを無効にします。既定は有効であり、どうしても必要なとき以外は使わないよう勧められています[[20]](#ch49-ref-20)[[21]](#ch49-ref-21)。
- `Logging`（`HKLM\SOFTWARE\Policies\Microsoft\Windows\Installer` の `REG_SZ`）：`voicewarmupx` などを指定すると、コマンドラインでログを指定していないすべてのインストールで `%SystemRoot%\SystemTemp\MSI*.LOG`（SYSTEM 実行時）へ詳細ログを書き出します[[18]](#ch49-ref-18)[[21]](#ch49-ref-21)。性能とディスクに負荷がかかるため、障害調査の間だけ有効にし、調査後は元に戻します。
- `AlwaysInstallElevated`（`HKLM` と `HKCU` の両方の `SOFTWARE\Policies\Microsoft\Windows\Installer`）：両方を `1` にすると、すべての MSI が常に `SYSTEM` 権限で実行されます。一般利用者に完全な管理者権限を与えるのと同等であり、コンピューター側を有効にするとどの利用者もユーザー側の値を設定できるため、Microsoft は強く非推奨としています[[7]](#ch49-ref-7)[[20]](#ch49-ref-20)[[21]](#ch49-ref-21)。

<a id="ch49-observe-installer-disable-rollback" name="ch49-observe-installer-disable-rollback"></a>

#### 3.1.8 Windows Installer ポリシーの DisableRollback・AlwaysInstallElevated・Logging の表示

`HKLM:\SOFTWARE\Policies\Microsoft\Windows\Installer` キーに構成される `DisableRollback`・`AlwaysInstallElevated`・`Logging` の各ポリシー値は、クライアント端末で次のコマンドを実行して表示できます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Installer' -ErrorAction SilentlyContinue |
    Select-Object DisableRollback,AlwaysInstallElevated,Logging | Format-List
```

<a id="ch49-screen-verify-43-15" name="ch49-screen-verify-43-15"></a>

![画面49-10 Policies\Microsoft\Windows\Installer の DisableRollback などの設定](../images/captures/VERIFY-49-15.png)

**画面49-10**　Policies\Microsoft\Windows\Installer の DisableRollback などの設定

[画面49-10](#ch49-screen-verify-43-15)では出力が空（キーまたは値が未構成）となっています。それぞれの設定の未構成／無効（既定）と有効にしたときの違いをまとめます。

| ポリシー値 | 未構成／無効（平常時の推奨） | 有効にしたときの動作・影響 |
|---|---|---|
| `DisableRollback` | 途中失敗時に自動ロールバックして端末を元の状態へ戻す | ロールバックが止まり、失敗後に中途半端なファイルやレジストリが残る |
| `AlwaysInstallElevated` | 一般利用者の MSI は利用者権限のまま実行される | HKLM・HKCU 両方が `1` だと全 MSI が `SYSTEM` 権限で動き、権限昇格経路になる（非推奨） |
| `Logging` | 通常は詳細ログを書き出さない | 導入のたびに `%SystemRoot%\SystemTemp\MSI*.LOG` へ詳細記録を出力する（調査後は元の値に戻すか削除する） |

<a id="ch49-values" name="ch49-values"></a>

### 3.2 設定値・既定値・上限の一覧

前提：[2.3 登録情報とアプリケーション本体の2つの経路](#ch49-registration-source)、[2.5 配布元の UNC、権限、ソースの保持](#ch49-source-access)、[2.6 起動・サインイン時の処理とバックグラウンド更新](#ch49-foreground-install)、[3.1 Windows Installer のデータ構造と処理](#ch49-installer-internals)

本章で扱う主な識別子、レジストリ設定、タイマー、イベント ID を次の表にまとめます。[[4]](#ch49-ref-4)[[5]](#ch49-ref-5)[[7]](#ch49-ref-7)[[15]](#ch49-ref-15)[[16]](#ch49-ref-16)[[18]](#ch49-ref-18)[[20]](#ch49-ref-20)[[21]](#ch49-ref-21)

| 項目 | 保存先・識別子 | 既定値・仕様 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| Software Installation CSE | `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{c6dc5466-785a-11d2-84d0-00c04fb169f7}` | `DllName = appmgmts.dll`、`NoSlowLink = 1`（既定で低速リンク時は処理除外）、`NoBackgroundPolicy = 0`（変更検出のみ行い導入は次回同期へ延期） | [2.3節](#ch49-registration-source) | [2.3.1節](#ch49-observe-swi-cse-slowlink-flags) |
| Application Management サービス | `AppMgmt`（`ServiceDll = %SystemRoot%\System32\appmgmts.dll`） | `Manual`（`LocalSystem`）。無効化すると配布製品の導入・削除・列挙が失敗 | [2.3節](#ch49-registration-source) | [2.3.1節](#ch49-observe-swi-cse-slowlink-flags) |
| Windows Installer サービス | `msiserver` | `Manual`（要求時起動）。MSI の導入・修復・更新・削除の要求時に起動 | [2.2.1節](#ch49-assignment-publication-4cf8446)、[3.1節](#ch49-installer-internals) | [2.2.2節](#ch49-observe-msiserver-service-status) |
| 変更の適用に必要なログオン回数 | `HKLM\SOFTWARE\Policies\Microsoft\Windows NT\CurrentVersion\Winlogon` の `SyncForegroundPolicy` | Windows クライアントの既定は非同期（2回）。`SyncForegroundPolicy = 1` またはサーバー OS（起動時）では 1回。移動プロファイルなどの例外の利用者は、ログオン時の処理が常に同期 | [2.6節](#ch49-foreground-install) | [2.6.1節](#ch49-observe-swi-sync-foreground-policy) |
| 起動時ネットワーク待機上限 | `Specify startup policy processing wait time` | 資料上の既定：30秒（2023年8〜9月の更新より前の版では、算出した値が使われることがある） | [2.6節](#ch49-foreground-install) | — |
| 低速リンク検出しきい値 | `Configure Group Policy slow link detection` | 既定：500 kbps（`0` 指定ですべて高速リンク扱い） | [2.6節](#ch49-foreground-install) | — |
| Source List の探索順序 | `HKCU\Software\Policies\Microsoft\Windows\Installer` の `SearchOrder`（`REG_SZ`、ユーザー単位ポリシー） | 未構成時の既定：最後に使ったソースの後に `n`（ネットワーク）→ `m`（メディア）→ `u`（URL） | [2.5.2節](#ch49-source-access-129847e) | [4.4.2節](#ch49-screen-verify-43-06-a-section)、[2.5.3節](#ch49-observe-installer-location-managed) |
| 自動ロールバック制御 | `HKLM`（コンピューター単位）および `HKCU`（ユーザー単位）の `SOFTWARE\Policies\Microsoft\Windows\Installer` の `DisableRollback` | 未構成・`0`：自動ロールバック有効（推奨）。`1`：ロールバック無効 | [3.1.3節](#ch49-installer-internals-4fb1b2b)、[3.1.7節](#ch49-installer-policies) | [3.1.8節](#ch49-observe-installer-disable-rollback) |
| 常時昇格インストール | `HKLM` と `HKCU` 両方の `SOFTWARE\Policies\Microsoft\Windows\Installer` の `AlwaysInstallElevated` | 未構成・`0`：無効。両方を `1` にすると一般利用者が SYSTEM 権限を得られるため非推奨 | [3.1.7節](#ch49-installer-policies) | [3.1.8節](#ch49-observe-installer-disable-rollback) |
| Windows Installer 詳細ログ | `HKLM\SOFTWARE\Policies\Microsoft\Windows\Installer` の `Logging`（`REG_SZ`） | 未構成：無効。`voicewarmupx` などを設定すると SYSTEM 実行時は `%SystemRoot%\SystemTemp\MSI*.LOG` に出力 | [3.1.7節](#ch49-installer-policies) | [4.7.2節](#ch49-install-diagnosis-7921dfb)、[3.1.8節](#ch49-observe-installer-disable-rollback) |
| GPO 登録情報の格納先 | AD DS：`CN=Packages,CN=Class Store,CN=Machine`（または `CN=User`）`,CN={GPO GUID},CN=Policies,CN=System,<ドメインDN>`（`packageRegistration`）、SYSVOL：`Machine\Applications\{GUID}.aas`（または `User\Applications\{GUID}.aas`） | MSI 本体は含まず、配布元 UNC・`productCode`・`packageFlags`・`.aas` パスのみ保持 | [2.3節](#ch49-registration-source) | [4.3.1節](#ch49-screen-verify-43-03-a-section) |
| 管理範囲外での自動削除 | Deployment タブの `Uninstall this application when it falls out of the scope of management` | 既定：オフ（GPO リンク解除後も製品は残る）。オン：対象外になった後の次回同期処理でアンインストール | [2.2.5節](#ch49-assignment-publication-a602881) | [4.2.2節](#ch49-screen-verify-43-02-a-section) |
| 主な診断イベント ID | `GroupPolicy/Operational`：`4016`・`5016`・`6035`・`7016`・`8016`、`Application`（`MsiInstaller`）：`1040`・`1042`・`1001`・`1004` | `6035`/`8016` は変更検出と次回同期フォアグラウンド予約時に記録、`5016` は成功、`7016` は失敗。`1040`/`1042` はトランザクション境界のみ。`1001`/`1004` は KeyPath 欠損検出 | [3.1.2節](#ch49-installer-internals-4394667) | [4.5.1節](#ch49-screen-verify-43-07-a-section)、[4.7.2節](#ch49-install-diagnosis-7921dfb) |

<a id="ch49-hands-on" name="ch49-hands-on"></a>

## 4. 実機で確かめる：ソフトウェア配布と自己修復の動作

<a id="ch49-ho-tools" name="ch49-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、GPMC（`gpmc.msc`）、`msiexec.exe`、`reg query`、PowerShell の GroupPolicy・SmbShare・PackageManagement モジュールです。ソフトウェア配布 GPO の作成・編集には Domain Admins 相当の権限、配布元共有 `\\srv01.ad.example.com\Software` の作成・権限変更には `srv01` の管理者権限、端末での MSI 操作やレジストリ変更にはローカル Administrators 権限が必要です。複数の機能にまたがる症状は、[第70章の切り分け](70-troubleshooting-diagnostics.md#ch70-layered-triage)から確認できます。

試験用オブジェクト・パッケージと、状態を変える操作の影響・戻し方を次の表にまとめます。

| 試験用オブジェクト・パッケージ | 種類 | 作成・使用する節 | 片付ける節 |
|---|---|---|---|
| `DemoApp.msi`（導入先 `C:\Program Files\DemoApp\DemoApp.cmd`） | 試験用 MSI パッケージ | [4.2節](#ch49-observe-assignment-publication)〜[4.6節](#ch49-observe-installer-internals)（配布元 `\\srv01.ad.example.com\Software` から導入・自己修復を確認） | [4.6.2節](#ch49-screen-verify-43-09-a-section)は `msiexec.exe /x` でアンインストール。GPO 配布分は試験後に GPO リンク解除またはパッケージ削除し、残存していれば端末からアンインストール |
| 試験用共有 `\\srv01.ad.example.com\Software` の `Domain Computers` Read 権限 | SMB 共有アクセス許可 | [4.4.1節](#ch49-screen-verify-43-05-e-section)（一時剥奪して起動失敗を確認） | [4.4.1節](#ch49-screen-verify-43-05-e-section)（`Grant-SmbShareAccess` で `Read` を復元） |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\Installer` の `Logging` 値 | Windows Installer 詳細ログ設定 | [4.7.2節](#ch49-install-diagnosis-7921dfb)（既存値を退避して一時有効化） | [4.7.2節](#ch49-install-diagnosis-7921dfb)（元の値に戻すか削除） |

第4部の確認を始める前に、ファイルサーバー（`srv01`）で配布元共有 `Software` を作成して `Domain Users` と `Domain Computers` に読み取り権限を与え、検証用の軽量な per-machine MSI パッケージ（本章の例では `ALLUSERS=1`・導入先 `C:\Program Files\DemoApp\DemoApp.cmd`・アドバタイズされたショートカットを持つ `DemoApp.msi`）を配置します。サイレント導入 `/qn` に対応した検証用の MSI であれば、別のパッケージに読み替えられますが、[4.2.1節](#ch49-screen-verify-43-01-a-section)と[4.6.2節](#ch49-screen-verify-43-09-a-section)のオンデマンド導入・自己修復にはアドバタイズされたショートカットを含む MSI が必要です。

```powershell
# ファイル サーバー（srv01）：配布元フォルダーと SMB 共有の準備
New-Item -ItemType Directory -Path 'C:\Shares\Software' -Force | Out-Null
New-SmbShare -Name 'Software' -Path 'C:\Shares\Software' `
    -FullAccess 'BUILTIN\Administrators' `
    -ReadAccess 'AD\Domain Users','AD\Domain Computers'
```

```powershell
# 第4部のすべての確認とアンインストールを終えた後の片付け（srv01）
Remove-SmbShare -Name 'Software' -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath 'C:\Shares\Software' -Recurse -Force -ErrorAction SilentlyContinue
```

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| ソフトウェア配布 GPO の作成・パッケージ登録・適用 | 設定次第で対象端末に製品のインストールやアンインストールが実行され、再起動が必要になる場合があります。| 試験用 OU と試験用パッケージ（`DemoApp.msi`）に限定してください。確認後は GPO リンクの解除またはパッケージ削除を実施し、対象端末のインストール状態を `Get-Package` で確認してください。|
| 配布元共有（`Software`）の `Domain Computers` 読み取り許可の剥奪・再付与 | 剥奪中はコンピューター割り当ての起動時インストールが `0x80030005`（アクセス拒否）で失敗します。| 試験用の共有に限定し、確認後は `Grant-SmbShareAccess` で `Read` を戻して `Get-SmbShareAccess` で復元を確認してください。|
| KeyPath ファイルの削除による自己修復の確認 | 対象コンポーネントのファイルが一時的に失われ、アドバタイズされたショートカット起動時に Installer の修復処理が実行されます。| 試験用製品（`DemoApp`）のファイルに限定し、修復完了後に `Test-Path` が `True` に戻ったことを確認してください。単体試験後は `msiexec.exe /x` でアンインストールしてください。|
| Windows Installer 詳細ログ（`Logging`）の設定 | インストールのたびに `%SystemRoot%\SystemTemp` などへ詳細ログが書き出され、ディスクと性能に負荷がかかります。| 調査完了後に退避しておいた元の値へ戻すか値を削除し、`reg query` で残っていないことを確認してください。|

<a id="ch49-observe-assignment-publication" name="ch49-observe-assignment-publication"></a>

### 4.2 割り当てと公開で利用者に見える状態を確認する

> [!WARNING]
> この手順は試験用 GPO をユーザー OU にリンクし、クライアント端末へ `DemoApp.msi` を導入します。GPO 作成・リンク権限と検証用 OU を使い、確認後は GPO のリンクを外して削除し、導入した製品をアンインストールしてください。

[ユーザーへの割り当て](#ch49-assignment-publication)では、サインイン直後にはスタートメニューのアドバタイズされたショートカットだけが作られ、初回起動の時点で製品本体が導入されます。本節では初回起動前後の `Get-Package` とインストール先フォルダーの変化、およびグループポリシー管理エディターで割り当てと公開を選ぶ画面を確認します。

<a id="ch49-screen-verify-43-01-a-section" name="ch49-screen-verify-43-01-a-section"></a>

#### 4.2.1 サインイン直後の状態（未導入で、ショートカットだけがある）

端末で[ユーザーへの割り当て](#ch49-assignment-publication-78e7e0d)による製品の登録とインストール先の有無を確かめ、ユーザー側の適用結果と照合してください（GPO のリンクと初回起動による導入を伴うため、試験用 OU の端末で実施してください）。ショートカットが表示されていても、導入されたとは限りません。導入の有無は `Get-Package` で判断してください。

```powershell
Get-Package -Name 'DemoApp*' -ErrorAction SilentlyContinue
Test-Path 'C:\Program Files\DemoApp'
Get-ChildItem "$env:APPDATA\Microsoft\Windows\Start Menu\Programs" -Filter 'DemoApp*'
gpresult /r /scope user
```

<a id="ch49-screen-verify-43-01-a" name="ch49-screen-verify-43-01-a"></a>

![画面49-11 サインイン直後の状態（未導入で、ショートカットだけがある）](../images/captures/VERIFY-49-01-a.png)

**画面49-11**　サインイン直後の状態（未導入で、ショートカットだけがある）

<a id="ch49-screen-verify-43-01-start" name="ch49-screen-verify-43-01-start"></a>

![画面49-12 Start メニューに現れた DemoApp](../images/captures/VERIFY-49-01-start.png)

**画面49-12**　Start メニューに現れた DemoApp

<a id="ch49-screen-verify-43-01-launch" name="ch49-screen-verify-43-01-launch"></a>

![画面49-13 初回起動で表示される構成中のダイアログ](../images/captures/VERIFY-49-01-launch.png)

**画面49-13**　初回起動で表示される構成中のダイアログ

<a id="ch49-screen-verify-43-01-c" name="ch49-screen-verify-43-01-c"></a>

![画面49-14 初回起動の前後の比較](../images/captures/VERIFY-49-01-c.png)

**画面49-14**　初回起動の前後の比較

試験用パッケージ `DemoApp.msi`（小さなコマンドファイル `DemoApp.cmd` 1つとアドバタイズされたショートカットだけを持つパッケージ）を配布元 `\\srv01.ad.example.com\Software` に置き、利用者の OU にリンクした GPO のユーザーの構成で Assigned として登録します（Install this application at logon はチェックなし）。対象ユーザーで Windows 11 のクライアントにサインインし、直後に状態を調べると、[画面49-11](#ch49-screen-verify-43-01-a)のようになります。`Get-Package -Name 'DemoApp*'` は何も返さず、`Test-Path 'C:\Program Files\DemoApp'` は False で、製品はまだ導入されていません。それでも、利用者のプロファイルの `$env:APPDATA\Microsoft\Windows\Start Menu\Programs` には `DemoApp.lnk` があり（20:41:08）、共通の `C:\ProgramData\Microsoft\Windows\Start Menu\Programs` にはありません。`gpresult /r /scope user` では、その直前（20:41:02）に GPO が適用され、Applied Group Policy Objects に `User Software` が並んでいることがわかります。つまり、サインイン時の処理でアドバタイズ（起動経路の登録）だけが行われています。ショートカットが利用者のプロファイルにあるので、このアドバタイズはほかの利用者には見えません[[8]](#ch49-ref-8)。[画面49-12](#ch49-screen-verify-43-01-start)〜[画面49-14](#ch49-screen-verify-43-01-c)は、同じ GPO が適用される一般ユーザー（ローカル管理者ではないアカウント）の画面です。Start メニューの Recommended にも `DemoApp`（Recently added）が現れています（[画面49-12](#ch49-screen-verify-43-01-start)）。

この一般ユーザーが、自分のプロファイルにある `DemoApp.lnk` を起動すると、[画面49-13](#ch49-screen-verify-43-01-launch)のように「Please wait while Windows configures ...」というメッセージと進行バー、Cancel ボタンを持つダイアログが出て、数秒で消えます。[画面49-14](#ch49-screen-verify-43-01-c)は、同じ一般ユーザーのウィンドウで起動の前後を比べたもので、起動前は `Get-Package` が空で `Test-Path` が False、起動後は `DemoApp 1.0.0`（`msi`）が現れて `Test-Path` が True になっています。したがって、製品本体は最初の起動で Installer が配布元から導入したことがわかります。ローカルの管理者ではない一般ユーザーが `C:\Program Files` の下へ導入できたのは、管理されたアプリケーションを Installer が昇格した権限で導入するためです[[7]](#ch49-ref-7)。Install this application at logon にチェックを入れると、アドバタイズだけでなく、サインイン時に製品全体をインストールします。

<a id="ch49-screen-verify-43-02-a-section" name="ch49-screen-verify-43-02-a-section"></a>

#### 4.2.2 コンピューターの構成の Deploy Software ダイアログ

[ユーザーへの公開](#ch49-assignment-publication-eef752c)はそのアプリケーションを利用可能な候補として提示します。対象はユーザーであり、コンピューターへの公開という GPSI のモードはありません。公開だけでは通常、起動時に製品本体は導入されません。ユーザーが公開されたアプリケーションを選択する、または登録された文書関連付けからオンデマンド導入を要求する（Deployment タブの「Auto-install this application by file extension activation」）ことでインストールが始まります。公開と割り当てで選べる項目の違いを、[画面49-15a](#ch49-screen-verify-43-02-a)〜[画面49-15d](#ch49-screen-verify-43-02-e)で確認します。

```powershell
# 管理端末からGPMCを起動して対象GPOを編集画面で開く
gpmc.msc
```

<a id="ch49-screen-verify-43-02-a" name="ch49-screen-verify-43-02-a"></a>

![画面49-15a コンピューターの構成の Deploy Software ダイアログ](../images/captures/VERIFY-49-02-a.png)

**画面49-15a**　コンピューターの構成の Deploy Software ダイアログ

<a id="ch49-screen-verify-43-02-c" name="ch49-screen-verify-43-02-c"></a>

![画面49-15b ユーザーの構成の Deploy Software ダイアログ](../images/captures/VERIFY-49-02-c.png)

**画面49-15b**　ユーザーの構成の Deploy Software ダイアログ

<a id="ch49-screen-verify-43-02-d" name="ch49-screen-verify-43-02-d"></a>

![画面49-15c ユーザー側の Published の Deployment タブ](../images/captures/VERIFY-49-02-d.png)

**画面49-15c**　ユーザー側の Published の Deployment タブ

<a id="ch49-screen-verify-43-02-e" name="ch49-screen-verify-43-02-e"></a>

![画面49-15d Deployment type を Assigned に切り替えたとき](../images/captures/VERIFY-49-02-e.png)

**画面49-15d**　Deployment type を Assigned に切り替えたとき

グループポリシー管理エディターで Software installation を右クリックし、New > Package で `\\srv01.ad.example.com\Software\DemoApp.msi` を指定すると[[1]](#ch49-ref-1)、Deploy Software ダイアログが表示されます。コンピューターの構成では[画面49-15a](#ch49-screen-verify-43-02-a)、ユーザーの構成では[画面49-15b](#ch49-screen-verify-43-02-c)のようになります。コンピューター側では Published が灰色で選べず、Assigned が選ばれていて、Advanced は選べます。ユーザー側では Published、Assigned、Advanced のすべてが選べ、既定では Published が選ばれています。したがって、コンピューターに配る場合に使えるのは、割り当てだけです。

ユーザー側で Published として登録したパッケージのプロパティの Deployment タブ（[画面49-15c](#ch49-screen-verify-43-02-d)）では、`Auto-install this application by file extension activation` がチェック済みで操作でき、`Install this application at logon` は灰色です。Deployment type を Assigned に切り替えると（[画面49-15d](#ch49-screen-verify-43-02-e)）、`Install this application at logon` が操作できるようになり（チェックなしのまま）、`Auto-install this application by file extension activation` は灰色のチェック済みに変わります。公開では拡張子による自動導入を選べますが、割り当てでは常に有効であり、サインイン時に製品全体をインストールする方式は、ユーザーへの割り当てでのみ選べます。

配布方式（割り当てと公開）とオプションの組み合わせによって、端末での動作は次のように変わります。

| 構成・オプション | 導入されるタイミング | 利用者への見え方・特徴 |
|---|---|---|
| コンピューターへの割り当て（`Assigned`） | 端末の起動時（同期フォアグラウンド処理） | 利用者の操作を待たず自動で導入され、全利用者で使える |
| ユーザーへの割り当て（`Assigned`・既定） | アドバタイズされたショートカットまたは関連拡張子の初回起動時 | サインイン直後は未導入でショートカットのみ現れ、初回起動で本体を導入する |
| ユーザーへの割り当て（`Install this application at logon` チェックあり） | サインイン時（同期フォアグラウンド処理） | 初回起動を待たずサインイン時に本体まで導入する |
| ユーザーへの公開（`Published`） | 利用者がコントロールパネルなどから選択、または関連拡張子を開いたとき | ショートカットは作られず、利用者の要求で導入が始まる |

同じ Deployment タブにある削除オプション「Uninstall this application when it falls out of the scope of management」（管理範囲から外れたときにこのアプリケーションをアンインストールする）のチェックの有無によって、GPO のリンク解除や OU 移動後の動作が変わります。

| 削除オプションの状態 | GPO リンク解除・OU 移動時の動作 | 確認できる結果（`Get-Package`・インストール先） |
|---|---|---|
| チェックなし（既定） | 導入済みの製品はアンインストールされず端末に残る | 次回起動・サインイン後も `Get-Package` に製品が残り、実行できる |
| チェックあり | 次回の起動（コンピューター側）またはサインイン（ユーザー側）時に自動アンインストールされる | `Get-Package` から製品が消え、`C:\Program Files\DemoApp` も削除される |

> [!NOTE]
> 手元の試験環境で削除オプションのチェックの有無を比べる場合は、試験用 GPO のパッケージのプロパティ＞Deployment タブでチェックを切り替えたうえで試験用 OU からリンクを外し、クライアントを再起動（または再サインイン）して `Get-Package` の違いを確かめてください。確認後は試験用 GPO を削除し、端末に残った製品があれば手動でアンインストールしてください。

<a id="ch49-observe-registration-source" name="ch49-observe-registration-source"></a>

### 4.3 AD DS と SYSVOL に保存された登録を確認する

[配布の登録情報](#ch49-registration-source)が、コンピューター側とユーザー側のそれぞれでどこに作られるかを確認します。AD DS のオブジェクトと SYSVOL のファイルを照合します。

<a id="ch49-screen-verify-43-03-a-section" name="ch49-screen-verify-43-03-a-section"></a>

#### 4.3.1 コンピューター側だけを登録したときの packageRegistration

GPO にパッケージを登録したときに [AD DS の `CN=Policies,CN=System` 配下に作られる `packageRegistration` オブジェクトと、SYSVOL の `Applications` フォルダーに作られる `.aas` ファイル](#ch49-registration-source)を読み取ります。

```powershell
$domainDn = (Get-ADRootDSE).defaultNamingContext
Get-ADObject -SearchBase "CN=Policies,CN=System,$domainDn" -LDAPFilter '(objectClass=packageRegistration)' `
    -Properties displayName,msiScriptPath,msiFileList,packageFlags,productCode |
    Select-Object DistinguishedName,displayName,msiScriptPath,packageFlags,
        @{N='ProductCodeGuid';E={([guid][byte[]]$_.productCode).Guid}},
        @{N='FlagsHex';E={'0x{0:X8}' -f $_.packageFlags}}

# 上の出力の DistinguishedName に含まれる CN={GUID} または Get-GPO で対象 GPO の GUID を取得
$gpoId = (Get-GPO -Name '<試験用GPO名>').Id.ToString('B')
Get-ChildItem "\\ad.example.com\SysVol\ad.example.com\Policies\$gpoId" -Recurse -Filter '*.aas' |
    Select-Object FullName,Length
```

<a id="ch49-screen-verify-43-03-a" name="ch49-screen-verify-43-03-a"></a>

![画面49-16a コンピューター側だけを登録したときの packageRegistration](../images/captures/VERIFY-49-03-a.png)

**画面49-16a**　コンピューター側だけを登録したときの packageRegistration

<a id="ch49-screen-verify-43-03-c" name="ch49-screen-verify-43-03-c"></a>

![画面49-16b ユーザー側にも登録した後の 2件](../images/captures/VERIFY-49-03-c.png)

**画面49-16b**　ユーザー側にも登録した後の 2件

<a id="ch49-screen-verify-43-03-d" name="ch49-screen-verify-43-03-d"></a>

![画面49-16c Machine と User の Applications フォルダーの .aas](../images/captures/VERIFY-49-03-d.png)

**画面49-16c**　Machine と User の Applications フォルダーの .aas

<a id="ch49-screen-verify-43-03-e" name="ch49-screen-verify-43-03-e"></a>

![画面49-16d productCode と packageFlags を読みやすく変換した結果](../images/captures/VERIFY-49-03-e.png)

**画面49-16d**　productCode と packageFlags を読みやすく変換した結果

クライアントの OU にリンクした GPO のコンピューターの構成に `DemoApp.msi` を Assigned で登録し、`Get-ADObject` で `CN=Policies,CN=System` の下の `(objectClass=packageRegistration)` を確認すると、[画面49-16a](#ch49-screen-verify-43-03-a)のようになります。`packageRegistration` は1件で、`DistinguishedName` はドメイン[名前付けコンテキスト](../GLOSSARY.md#term-nc)（NC）配下の `CN=<GUID>,CN=Packages,CN=Class Store,CN=Machine,CN={<GPOのID>},CN=Policies,CN=System,…` の形、`msiScriptPath` はドメインの `SysVol` 共有配下にある `Policies\{<GPOのID>}\Machine\Applications\{<GUID>}.aas`、`packageFlags` は `-1610593168` です。[画面49-16b](#ch49-screen-verify-43-03-c)は、同じ GPO のユーザーの構成にも同じ MSI を Published で登録した後の結果で、`CN=Machine` と `CN=User` の下に1件ずつ作られています（`CN` の GUID は別々で、GPO の ID は同じです）。`packageFlags` は、Machine が `-1610593168`、User が `-1610610568` です。つまり、登録はスコープごとに別のオブジェクトになります。

[画面49-16c](#ch49-screen-verify-43-03-d)は、`Machine\Applications` と `User\Applications` の下に `.aas` が1つずつ（どちらも820バイト）あることを示します。SYSVOL に MSI 本体はありません。[画面49-16d](#ch49-screen-verify-43-03-e)は、`Get-ADObject` では16個の10進のバイト列（`{75, 33, 37, 254, ...}`）で返る `productCode` を `[guid][byte[]]` で GUID に変換し、`packageFlags` を16進で表示したものです。2件とも `fe25214b-…-3605` で、[画面49-20a](#ch49-screen-verify-43-04-a)の ProductCode と一致します。`packageFlags` は16進で `0xA0004C70`（Machine）と `0xA0000878`（User）で、[画面49-16b](#ch49-screen-verify-43-03-c)の負の値と同じ値が符号付き整数として表示されたものです。`packageRegistration` の `CN` は ProductCode ではなく、登録ごとの別の GUID です。AD の登録は製品の識別子を持ちますが、MSI のファイル自体は持たず、MSI 本体は配布元の UNC に置かれたままになっています。

`packageFlags` は、配布の状態を表すビットの組み合わせです。[[23]](#ch49-ref-23) 主なビットと、[画面49-16d](#ch49-screen-verify-43-03-e)の2つの値の内訳を次の表に示します（○はビットが立っていることを示します）。

| ビット | 意味 | Machine（`0xA0004C70`） | User（`0xA0000878`） |
| --- | --- | --- | --- |
| `0x00000008` | 公開したアプリケーション | — | ○ |
| `0x00000010` | Windows 2000 の Beta 3 より後に配置したパッケージ | ○ | ○ |
| `0x00000020` | コントロールパネル（Get Programs）から導入できる | ○ | ○ |
| `0x00000040` | 要求時に自動導入できる | ○ | ○ |
| `0x00000400` | 割り当てたアプリケーション（利用者が削除しても再アドバタイズされる） | ○ | — |
| `0x00000800` | 配布のポリシーを削除すると管理外になり、導入済みの製品は動き続ける | ○ | ○ |
| `0x00001000` | 配布のポリシーを削除するとアンインストールされる | — | — |
| `0x00002000` | ユーザーへの割り当てを完全導入する | — | — |
| `0x00004000` | 旧版をこの版へアップグレードさせる | ○ | — |
| `0x00010000` | Windows XP Professional x64 Edition と64ビット版の Windows Server 2003 では実行しない、32ビット版の Windows 用のパッケージ | — | — |
| `0x00020000` | どの言語にも適する | — | — |
| `0x00040000` | このパッケージにアップグレードがある | — | — |
| `0xA0000000` の部分 | 属性の定義に記載がない | ○ | ○ |

Machine の登録は割り当て（`0x400`）、User の登録は公開（`0x8`）で、どちらもポリシーを削除したときに管理外として残す `0x800` が立ち、アンインストールする `0x1000` は立っていません。アップグレード関係を設定していない単独の割り当てでも、Machine には `0x4000` が立っています。

<a id="ch49-observe-source-access" name="ch49-observe-source-access"></a>

### 4.4 配布元へのアクセスと導入後の参照先を確認する

> [!WARNING]
> この手順はファイルサーバーの共有 `Software` から `Domain Computers` の読み取り権限を一時剥奪し、クライアント端末を再起動します。ファイルサーバーの管理者権限と検証用共有を使い、確認後は `Grant-SmbShareAccess` で読み取り権限を必ず復元してください。

[配布元](#ch49-source-access)の読み取りが許可される場合とされない場合で、起動時の導入結果を比べます。導入後は、製品が参照するソースの記録も確認します。

<a id="ch49-screen-verify-43-05-e-section" name="ch49-screen-verify-43-05-e-section"></a>

#### 4.4.1 Read を外した後の起動（未導入のまま）

配布元のファイルサーバーで[共有 `Software` の権限](#ch49-source-access-0d9c5c7)（`Domain Computers` の `Read` 許可）を一時的に外してクライアントを再起動し、その後 `Grant-SmbShareAccess` で `Read` 許可を戻して再起動した結果を比較します（共有権限の変更を伴うため試験用共有に限定し、確認後は `Get-SmbShareAccess` で `Domain Computers` の `Read` が復元されていることを確認してください）。

事前準備として、[4.2.1節](#ch49-screen-verify-43-01-a-section)でクライアント端末に `DemoApp` を導入していた場合はユーザー割り当て GPO のリンクを外して `msiexec.exe /x '\\srv01.ad.example.com\Software\DemoApp.msi' /qn` でアンインストールしてください。そのうえでクライアントの OU にコンピューター割り当て GPO（`Workstation Software`）をリンクし、クライアント端末の管理者 PowerShell で一度 `gpupdate /force` を実行して再起動確認に `N` と答え、変更検出と次回起動時の同期フォアグラウンド要求（イベント `6035`・`8016`）を記録させてから手順 1 へ進んでください。

手順 1 では配布元サーバー（`srv01`）で `Domain Computers` の `Read` 許可を外します。

```powershell
# 手順 1：配布元サーバー（srv01）で現在の共有権限を確認し、Domain Computers の Read を剥奪
Get-SmbShareAccess -Name Software | Format-Table AccountName, AccessControlType, AccessRight -AutoSize
Revoke-SmbShareAccess -Name Software -AccountName 'AD\Domain Computers' -Force
```

手順 2 ではクライアント端末を再起動し、未導入状態とイベント `7016` を確認します。

```powershell
# 手順 2：クライアント端末で再起動後に製品有無とイベントを確認
Get-ChildItem '\\srv01.ad.example.com\Software' | Select-Object Name, Length
Get-Package -Name 'DemoApp*' -ErrorAction SilentlyContinue
Test-Path 'C:\Program Files\DemoApp'
Get-WinEvent -FilterHashtable @{
    LogName = 'Microsoft-Windows-GroupPolicy/Operational'
    Id = 4016,5016,6035,7016,8016
} -MaxEvents 50 | Sort-Object TimeCreated
$boot = (Get-CimInstance Win32_OperatingSystem).LastBootUpTime
Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='MsiInstaller'; StartTime=$boot} -Oldest |
    Format-List TimeCreated, ProviderName, Id, Message
```

手順 3 では配布元サーバー（`srv01`）で `Read` 許可を復元し、クライアント端末を再び再起動して導入完了とイベント `5016` を確認します。

```powershell
# 手順 3：配布元サーバー（srv01）で Domain Computers の Read 許可を復元して確認
Grant-SmbShareAccess -Name Software -AccountName 'AD\Domain Computers' -AccessRight Read -Force
Get-SmbShareAccess -Name Software | Format-Table AccountName, AccessControlType, AccessRight -AutoSize

# クライアント端末を再起動（Restart-Computer）した後、管理者 PowerShell で導入完了とイベント 5016 を確認
Get-Package -Name 'DemoApp*' -ErrorAction SilentlyContinue
Test-Path 'C:\Program Files\DemoApp'
Get-WinEvent -FilterHashtable @{
    LogName = 'Microsoft-Windows-GroupPolicy/Operational'
    Id = 4016,5016,6035,7016,8016
} -MaxEvents 10 | Sort-Object TimeCreated | Format-Table TimeCreated, Id, Message -Wrap
```

<a id="ch49-screen-verify-43-05-e" name="ch49-screen-verify-43-05-e"></a>

![画面49-17a Read を外した後の起動（未導入のまま）](../images/captures/VERIFY-49-05-e.png)

**画面49-17a**　Read を外した後の起動（未導入のまま）

<a id="ch49-screen-verify-43-05-f" name="ch49-screen-verify-43-05-f"></a>

![画面49-17b GroupPolicy Operational の 3回分のイベント](../images/captures/VERIFY-49-05-f.png)

**画面49-17b**　GroupPolicy Operational の 3回分のイベント

<a id="ch49-screen-verify-43-05-i" name="ch49-screen-verify-43-05-i"></a>

![画面49-17c Read を戻した後の起動（導入済み）](../images/captures/VERIFY-49-05-i.png)

**画面49-17c**　Read を戻した後の起動（導入済み）

<a id="ch49-screen-verify-43-05-j" name="ch49-screen-verify-43-05-j"></a>

![画面49-17d Application ログの MsiInstaller のイベント](../images/captures/VERIFY-49-05-j.png)

**画面49-17d**　Application ログの MsiInstaller のイベント

`Domain Computers` の Read を外した状態で再起動した後の確認結果が、[画面49-17a](#ch49-screen-verify-43-05-e)です（共有自体は `Domain Users` に `Read` があるため、サインインした利用者が `Get-ChildItem '\\srv01.ad.example.com\Software'` を実行すれば `DemoApp.msi` を一覧できます）。[画面49-17a](#ch49-screen-verify-43-05-e)では `Get-Package` が空、`Test-Path 'C:\Program Files\DemoApp'` が `False` のままであり、コンピューターアカウントで配布元へアクセスする起動時の導入が失敗したことが分かります。

[画面49-17b](#ch49-screen-verify-43-05-f)は、GroupPolicy Operational ログの Software Installation CSE のイベント（4016、5016、6035、7016、8016）を、`Workstation Software` を登録した時刻以降で時刻順に並べたものです（4016、5016、7016 の意味は[第45章の前処理・CSE 処理・後処理](45-rsop.md#ch45-activity-id-9800c2e)で扱います）。

- 20:22:02 の `gpupdate /force`（再起動を求められて `N` と答えた時点）：4016（`Changes were detected.`。適用対象の GPO として `Workstation Software` が並びます）、6035（「…deferred processing until next synchronous foreground.」）、8016（`{c6dc5466-…}` が同期モードの処理を要求）が出ています。変更を検出しただけで、処理を次の同期のフォアグラウンドに回しています。
- Read を外した後の起動：20:23:52 の 4016 の後、20:23:53 に 7016（1688ミリ秒）ともう一度 8016 が記録されています。エラーで終わったうえで、次の起動でも同期処理を要求する挙動です。
- Read を戻した後の起動：20:30:04 の 4016 に続いて、20:30:07 に 5016（3547ミリ秒）が記録されています。

[画面49-17c](#ch49-screen-verify-43-05-i)は、Read を戻した後の起動の結果で、`DemoApp 1.0.0`（`msi`）が現れ、`Test-Path` は True です。[画面49-17d](#ch49-screen-verify-43-05-j)は、20:20 以降の Application ログについて、プロバイダーごとの件数を出し、続けて MsiInstaller のイベントを時刻順に並べたものです。MsiInstaller の 1040 と 1042 は、失敗した起動（20:23:52 と 20:23:53 の2組）にも、成功した起動（20:30:05 から 20:30:07 の1組）にも同じように出ており、これらのログには失敗の理由を示す文がありません。違いが出たのは、製品の有無と、CSE の完了イベント（失敗が 7016、成功が 5016）です。したがって、1040 と 1042 が出ていることだけで導入できたとは判断せず、失敗の理由は[4.7.2節](#ch49-install-diagnosis-7921dfb)の Installer 詳細ログで確かめます（[画面49-22c](#ch49-screen-verify-43-08-d)）。

| 配布元共有（`Software`）の `Domain Computers` 読み取り権限 | 起動時の導入結果 | `GroupPolicy/Operational` | `Application`（`MsiInstaller`） | Installer 詳細ログ |
|---|---|---|---|---|
| 剥奪（OFF） | 未導入（`Get-Package` 空） | `4016` → **`7016`（エラー）** → `8016` | `1040`・`1042` が出力される | `2203`・`-2147287035`（`0x80030005` アクセス拒否） |
| 許可（ON：`Read`） | **導入済み（`DemoApp 1.0.0`）** | `4016` → **`5016`（成功）** | `1040`・`1042` が出力される | `INSTALL. Return value 1.`（成功） |

<a id="ch49-screen-verify-43-06-a-section" name="ch49-screen-verify-43-06-a-section"></a>

#### 4.4.2 Installer の製品の登録と SourceList

[配布元と SourceList](#ch49-source-access-129847e) は初回導入が終われば消してよいとは限りません。Windows Installer のローカルキャッシュと元の導入ソースには異なる役割があり、機能追加、修復、パッチ、削除で元のソースが必要になることがあります。クライアントが導入元とローカルキャッシュをどう記録しているかを確かめてください。

```powershell
$prod = Get-ChildItem 'HKLM:\SOFTWARE\Classes\Installer\Products' |
    Where-Object { (Get-ItemProperty $_.PSPath).ProductName -eq 'DemoApp' }
Get-ItemProperty $prod.PSPath | Select-Object ProductName,PackageCode
Get-ItemProperty "$($prod.PSPath)\SourceList" | Select-Object PackageName,LastUsedSource
Get-ItemProperty "$($prod.PSPath)\SourceList\Net"
Get-ChildItem 'C:\Windows\Installer\*.msi' | Select-Object Name,Length,LastWriteTime
```

<a id="ch49-screen-verify-43-06-a" name="ch49-screen-verify-43-06-a"></a>

![画面49-18a Installer の製品の登録と SourceList](../images/captures/VERIFY-49-06-a.png)

**画面49-18a**　Installer の製品の登録と SourceList

コンピューター割り当てで `DemoApp` を導入したクライアントで、管理者の PowerShell から Installer の製品の登録（`HKLM:\SOFTWARE\Classes\Installer\Products`）とキャッシュを確認すると、[画面49-18a](#ch49-screen-verify-43-06-a)と[画面49-18b](#ch49-screen-verify-43-06-b)のようになります。[画面49-18a](#ch49-screen-verify-43-06-a)では、製品のキーの名前が ProductCode そのものではなく、先頭8文字が `B41252EF` の圧縮 GUID 形式になっています（ProductCode の先頭8桁 `FE25214B` を1桁（4ビット）単位で逆順に並べた形式です）。このキーは `ProductName: DemoApp` などの値を持ちます。その下の `SourceList` には、`PackageName`（`DemoApp.msi`、ファイル名だけ）と `LastUsedSource`（`n;1;\\srv01\Software\`）があり、`SourceList\Net` には `1` として `\\srv01\Software\`、`SourceList\Media` には `1` として `;` があります。GPO に登録した UNC が製品のネットワークのソースとして記録されており、修復や保守のとき、Installer はここから探します。

<a id="ch49-screen-verify-43-06-b" name="ch49-screen-verify-43-06-b"></a>

![画面49-18b C:\Windows\Installer のキャッシュと配布元の MSI](../images/captures/VERIFY-49-06-b.png)

**画面49-18b**　C:\Windows\Installer のキャッシュと配布元の MSI

[画面49-18b](#ch49-screen-verify-43-06-b)は `C:\Windows\Installer` の `.msi`3件で、配布元の `DemoApp.msi`（20,480バイト）と大きさが一致するのは `7949.msi`（20,480バイト）です。ローカルのキャッシュは別名のコピーで、元のソースの場所は `SourceList` に残ります。

Installer の Source List は、必要なパッケージをどこから取得するかを保持する仕組みです。Installer は、最後に成功したソース、ネットワーク、メディア、URL の候補を探索します。探索順は `SearchOrder` ポリシーで決まります。GPSI で登録した UNC は、[画面49-18a](#ch49-screen-verify-43-06-a)のように製品の Source List の `Net` に入ります。ただし、保守のときに Installer が行うソースの探索は、この UNC だけでなく、Source List にあるほかの候補も対象にし、探索の方針に従います。[[6]](#ch49-ref-6)

<a id="ch49-observe-foreground-install" name="ch49-observe-foreground-install"></a>

### 4.5 バックグラウンド更新と起動時の導入を確認する

コンピューターへの割り当てでは、`gpupdate /force` による[バックグラウンド更新](#ch49-foreground-install)の時点では変更検出と次回同期処理の予約（イベント `6035`・`8016`）だけが行われ、再起動後のフォアグラウンド処理で製品本体が導入されます。ここでは、`gpupdate /force` 実行直後の未導入状態と再起動促しメッセージ、および `GroupPolicy/Operational` ログに出力される CSE 開始・完了イベント（`4016`・`5016`）の形式を照合します。

<a id="ch49-screen-verify-43-07-a-section" name="ch49-screen-verify-43-07-a-section"></a>

#### 4.5.1 登録した後、再起動の前（gpupdate /force の前後とも未導入）

ソフトウェア配布 GPO を登録した直後に `gpupdate /force` を実行して再起動確認に `N` と答えた状態の未導入確認（[画面49-19a](#ch49-screen-verify-43-07-a)）と、変更がない通常の `gpupdate /force` における Security・Registry CSE のイベント `4016`・`5016` の出力形式（[画面49-19b](#ch49-screen-verify-43-07-c)）を確かめます。再起動後に `DemoApp 1.0.0` が導入されて Software Installation の `4016`・`5016` が記録される結果は、[画面49-17c](#ch49-screen-verify-43-05-i)と[画面49-22a](#ch49-screen-verify-43-08-b)にあります。

イベントビューアー（`eventvwr.msc`）で `Applications and Services Logs`（アプリケーションとサービスログ）→ `Microsoft` → `Windows` → `GroupPolicy` → `Operational` を開き、右ペインの `Filter Current Log`（現在のログをフィルター）でイベント ID に `4016, 5016, 6035, 8016`（CSE 処理開始だけを追う場合は `4016`）を指定すると、変更検出から次回同期フォアグラウンド処理までの流れを一覧できます。

```powershell
Get-Package -Name 'DemoApp*' -ErrorAction SilentlyContinue
Test-Path 'C:\Program Files\DemoApp'
gpupdate /force
# 直近の CSE 開始・完了・延期イベントを確認（画面49-19b は変更なし時の例）
# ソフトウェア配布拡張のみに絞る場合は Where-Object { $_.ToXml() -match 'c6dc5466-785a-11d2-84d0-00c04fb169f7' } を挟む
Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-GroupPolicy/Operational'; Id=4016,5016,6035,8016} -MaxEvents 6 |
    Select-Object TimeCreated, Id, @{n='Summary';e={($_.Message -split "`r?`n" | Select-Object -First 1)}} |
    Format-Table -AutoSize
```

<a id="ch49-screen-verify-43-07-a" name="ch49-screen-verify-43-07-a"></a>

![画面49-19a 登録した後、再起動の前（gpupdate /force の前後とも未導入）](../images/captures/VERIFY-49-07-a.png)

**画面49-19a**　登録した後、再起動の前（gpupdate /force の前後とも未導入）

<a id="ch49-screen-verify-43-07-c" name="ch49-screen-verify-43-07-c"></a>

![画面49-19b gpupdate /force 実行と GroupPolicy/Operational ログ（4016・5016）](../images/captures/VERIFY-49-07-c.png)

**画面49-19b**　gpupdate /force 実行と GroupPolicy/Operational ログ（4016・5016）

[画面49-19b](#ch49-screen-verify-43-07-c)の確認結果と、ソフトウェア配布の更新・再起動時に記録される一連のイベントは次のとおりです。

| イベント ID | ログ名 / ソース | 主な記録内容 | ここから分かること |
|---|---|---|---|
| `4016`・`5016`（[画面49-19b](#ch49-screen-verify-43-07-c)） | `Microsoft-Windows-GroupPolicy/Operational` / `Microsoft-Windows-GroupPolicy` | `gpupdate /force` 実行直後に `Starting <拡張名> Extension Processing.`（`4016`）と完了（`5016`）が対で記録される（[画面49-19b](#ch49-screen-verify-43-07-c)は変更がない状態での `Security`・`Registry` CSE の例。ソフトウェア配布の変更検出時は `Starting Software Installation Extension Processing.` が出力される） | 拡張ごとの処理開始・完了と所要時間、および未導入状態の確認 |
| `6035` / `8016` | 同上 | 次の同期フォアグラウンド処理まで延期し、同期モードを要求 | バックグラウンド更新（`gpupdate /force`）では本体を導入せず次回起動へ先送りしたこと |
| `5016`（再起動後） | 同上 | 拡張処理の完了と所要時間（例：[画面49-17b](#ch49-screen-verify-43-05-f)の `3547` ミリ秒） | 再起動後のフォアグラウンド処理で導入が正常終了したこと |

コンピューター割り当ての GPO に `DemoApp` を登録した後、クライアントの管理者 PowerShell で導入状態の確認と `gpupdate /force` を実行します。[画面49-19a](#ch49-screen-verify-43-07-a)のとおり、`gpupdate /force` は「The Group Policy Client Side Extension Software Installation was unable to apply one or more settings because the changes must be processed before system startup or user logon.」という警告を表示して再起動（`Y/N`）を促します。`N` と答えて同じ確認をしても、`Get-Package` は空、`Test-Path` は `False` のままです。再起動後に再び確認すると、`DemoApp 1.0.0`（`msi`）が現れて `Test-Path` は `True` に変わり（[画面49-17c](#ch49-screen-verify-43-05-i)）、`GroupPolicy/Operational` ログにも Software Installation の `4016` に続いて `5016` が記録されます（[画面49-22a](#ch49-screen-verify-43-08-b)）。`gpupdate` は変更を認識しても本体を導入せず、実際の導入は次の起動のフォアグラウンドで行われることが分かります。

<a id="ch49-observe-installer-internals" name="ch49-observe-installer-internals"></a>

### 4.6 MSI の識別子と、ファイルやショートカットの定義を確認する

[MSI の各テーブル](#ch49-installer-internals)で、パッケージと製品を区別する識別子や、どのコンポーネントにファイルとショートカットが属するかを確認します。

<a id="ch49-screen-verify-43-04-a-section" name="ch49-screen-verify-43-04-a-section"></a>

#### 4.6.1 Property テーブルと PackageCode

`DemoApp` 導入済みのクライアント端末の管理者 PowerShell で、Windows Installer の COM オブジェクト（`WindowsInstaller.Installer`）を使って MSI データベースを読み取りモード（`0`）で開き、[製品・機能・コンポーネント](#ch49-installer-internals-48d6d96)のテーブルと概要情報の `PackageCode`、および `Uninstall` キーを照合します。

```powershell
function Show-MsiQuery {
    param([object]$Database, [string]$Sql, [string[]]$Columns)
    $view = $Database.GetType().InvokeMember('OpenView', 'InvokeMethod', $null, $Database, @($Sql))
    $null = $view.GetType().InvokeMember('Execute', 'InvokeMethod', $null, $view, $null)
    while ($rec = $view.GetType().InvokeMember('Fetch', 'InvokeMethod', $null, $view, $null)) {
        $row = [ordered]@{}
        for ($i = 0; $i -lt $Columns.Count; $i++) {
            $row[$Columns[$i]] = $rec.GetType().InvokeMember('StringData', 'GetProperty', $null, $rec, @($i + 1))
        }
        [pscustomobject]$row
    }
}

$wi = New-Object -ComObject WindowsInstaller.Installer
$db = $wi.GetType().InvokeMember('OpenDatabase', 'InvokeMethod', $null, $wi, @('\\srv01.ad.example.com\Software\DemoApp.msi', 0))
Show-MsiQuery -Database $db -Sql 'SELECT Property, Value FROM Property' -Columns 'Property','Value' | Format-Table -AutoSize
$si = $db.GetType().InvokeMember('SummaryInformation', 'GetProperty', $null, $db, @(0))
"Revision Number (PackageCode): $($si.GetType().InvokeMember('Property', 'GetProperty', $null, $si, @(9)))"
Show-MsiQuery -Database $db -Sql 'SELECT Feature, Title, Level FROM Feature' -Columns 'Feature','Title','Level' | Format-Table -AutoSize
Show-MsiQuery -Database $db -Sql 'SELECT Component, ComponentId, KeyPath FROM Component' -Columns 'Component','ComponentId','KeyPath' | Format-Table -AutoSize
Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall' |
    Get-ItemProperty | Where-Object DisplayName -eq 'DemoApp' | Select-Object PSChildName,DisplayName,DisplayVersion
```

<a id="ch49-screen-verify-43-04-a" name="ch49-screen-verify-43-04-a"></a>

![画面49-20a Property テーブルと PackageCode](../images/captures/VERIFY-49-04-a.png)

**画面49-20a**　Property テーブルと PackageCode

<a id="ch49-screen-verify-43-04-b" name="ch49-screen-verify-43-04-b"></a>

![画面49-20b Feature・Component テーブルと Uninstall キー](../images/captures/VERIFY-49-04-b.png)

**画面49-20b**　Feature・Component テーブルと Uninstall キー

Windows Installer の COM オブジェクト（`WindowsInstaller.Installer`）で `DemoApp.msi` を読み取り専用で開き（`OpenDatabase` の第2引数を 0 にします）、`OpenView` の SQL でテーブルを、`SummaryInformation` で概要情報を表示すると、[画面49-20a](#ch49-screen-verify-43-04-a)のようになります（Windows SDK の Orca などでも同じテーブルを確認できます）。Property テーブルには、`ProductCode {FE25214B-…-3605}`、`ProductName DemoApp`、`ProductVersion 1.0.0`、`ProductLanguage 1033`、`UpgradeCode {E49BD262-…-EF0D}`、`ALLUSERS 1`、`ARPNOMODIFY 1` があります。PackageCode は概要情報の `Revision Number` にあり、`{6429E2BA-…-ED86}` です。ProductCode、UpgradeCode、PackageCode の3つの GUID はすべて異なり、先に述べた3つの識別子が別のものであることがわかります。`ALLUSERS 1` は per-machine の指定です[[3]](#ch49-ref-3)（[2.4.1節](#ch49-install-context-a5c9540)）。

[画面49-20b](#ch49-screen-verify-43-04-b)は、同じ方法で表示した Feature テーブルと Component テーブルと、導入済みのクライアントの Uninstall キーです。Feature は `DemoAppFeature | DemoApp | 1`（Feature、Title、Level）、Component は `DemoAppMain | {4D089348-…-C7F4} | DemoApp.cmd`（Component、ComponentId、KeyPath）です。KeyPath は File テーブルのキーで、コンポーネントの存在を判定する基準のリソースを指します（[3.1.2節](#ch49-installer-internals-4394667)）。Uninstall キーには、キー名 `{FE25214B-…-3605}`（`DisplayName` は `DemoApp`）があり、ProductCode と一致します。

<a id="ch49-screen-verify-43-09-a-section" name="ch49-screen-verify-43-09-a-section"></a>

#### 4.6.2 Shortcut・Component・File などのテーブル

> [!WARNING]
> この手順は検証用パッケージ `DemoApp.msi` を導入して KeyPath ファイルを削除し、自己修復後にアンインストールします。クライアント端末のローカル管理者権限を使い、検証用パッケージに限定して実行し、`finally` ブロックの `msiexec.exe /x` で片付けてください。

配布 GPO をリンクしていないクライアント端末の管理者 PowerShell で、前節の `Show-MsiQuery` 関数を使って試験用パッケージ `DemoApp.msi` の Shortcut・Component・File・Directory テーブルを確認したうえで、KeyPath のファイルを削除してアドバタイズされたショートカットを起動し、[自己修復による復元](#ch49-installer-internals-4394667)とイベント `1001`・`1004` を確かめます（別端末で実行する場合は、4.6.1節の `function Show-MsiQuery { ... }` を先に同じ PowerShell セッションへ定義してください）。ファイルを削除する操作を含むため試験用パッケージに限定し、修復完了後にファイルが戻ったことを `Test-Path` で確かめたあと、単体試験で導入した製品を `msiexec.exe /x` でアンインストールして片付けてください。

```powershell
$msiPath = '\\srv01.ad.example.com\Software\DemoApp.msi'
$keyPath = Join-Path $env:ProgramFiles 'DemoApp\DemoApp.cmd'
$wi = New-Object -ComObject WindowsInstaller.Installer
$db = $wi.GetType().InvokeMember('OpenDatabase', 'InvokeMethod', $null, $wi, @($msiPath, 0))
Show-MsiQuery -Database $db -Sql 'SELECT Shortcut, Directory_, Component_, Target FROM Shortcut' -Columns 'Shortcut','Directory_','Component_','Target' | Format-Table -AutoSize
Show-MsiQuery -Database $db -Sql 'SELECT Component, Directory_, KeyPath FROM Component' -Columns 'Component','Directory_','KeyPath' | Format-Table -AutoSize
Show-MsiQuery -Database $db -Sql 'SELECT File, Component_, FileName FROM File' -Columns 'File','Component_','FileName' | Format-Table -AutoSize
Show-MsiQuery -Database $db -Sql 'SELECT Directory, Directory_Parent, DefaultDir FROM Directory' -Columns 'Directory','Directory_Parent','DefaultDir' | Format-Table -AutoSize
Start-Process msiexec.exe -ArgumentList "/i `"$msiPath`" /qn" -Wait
try {
    Remove-Item -LiteralPath $keyPath -Force
    Test-Path -LiteralPath $keyPath
    Start-Process "$env:ProgramData\Microsoft\Windows\Start Menu\Programs\DemoApp.lnk"
    Start-Sleep -Seconds 20
    Test-Path -LiteralPath $keyPath
    Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='MsiInstaller'; Id=1001,1004} -MaxEvents 4 |
        Format-List TimeCreated,Id,Message
} finally {
    Start-Process msiexec.exe -ArgumentList "/x `"$msiPath`" /qn" -Wait
}
```

<a id="ch49-screen-verify-43-09-a" name="ch49-screen-verify-43-09-a"></a>

![画面49-21a Shortcut・Component・File などのテーブル](../images/captures/VERIFY-49-09-a.png)

**画面49-21a**　Shortcut・Component・File などのテーブル

<a id="ch49-screen-verify-43-09-b" name="ch49-screen-verify-43-09-b"></a>

![画面49-21b KeyPath のファイルを消してから起動すると戻る](../images/captures/VERIFY-49-09-b.png)

**画面49-21b**　KeyPath のファイルを消してから起動すると戻る

<a id="ch49-screen-verify-43-09-c" name="ch49-screen-verify-43-09-c"></a>

![画面49-21c Detection of product の 2つのイベント](../images/captures/VERIFY-49-09-c.png)

**画面49-21c**　Detection of product の 2つのイベント

<a id="ch49-screen-verify-43-09-d" name="ch49-screen-verify-43-09-d"></a>

![画面49-21d もう一度起動しても件数が増えない](../images/captures/VERIFY-49-09-d.png)

**画面49-21d**　もう一度起動しても件数が増えない

試験用パッケージをクライアントで `msiexec /i DemoApp.msi /qn` により導入し、[画面49-20a](#ch49-screen-verify-43-04-a)と同じ方法でテーブルを表示すると、[画面49-21a](#ch49-screen-verify-43-09-a)のようになります。Shortcut テーブルの `DemoAppShortcut` の `Target` は `DemoAppFeature` で、ファイルではなく機能を指すアドバタイズされたショートカットです。Component`DemoAppMain` の KeyPath は `DemoApp.cmd`、File テーブルにも `DemoApp.cmd` があり、`INSTALLDIR` は `ProgramFiles64Folder` の下の `DemoApp` です。この状態で `C:\Program Files\DemoApp\DemoApp.cmd` を消し（`Test-Path` が `False`）、Start メニューの `DemoApp.lnk` を起動すると、[画面49-21b](#ch49-screen-verify-43-09-b)のように、20秒後には `True` に戻ります。アドバタイズされたショートカットの起動で Installer が KeyPath を調べ、欠けていたので修復したためです。

このとき、Application ログには、[画面49-21c](#ch49-screen-verify-43-09-c)のように `Detection of product` で始まる2つのイベントが同じ 9:01:34 に記録されます。Id 1001 は `feature 'LabAppFeature' failed during request for component ''` で、Id 1004 は `feature 'LabAppFeature'` とコンポーネントの GUID を示し、`The resource 'C:\Program Files\LabApp\LabApp.cmd' does not exist.` と欠けたリソースのパスを示します。画面の製品名 `LabApp` は、本文の例の `DemoApp` に当たります。コンポーネントは名前ではなく ComponentId の GUID で表示されます（[画面49-20b](#ch49-screen-verify-43-04-b)）。[[5]](#ch49-ref-5)の2つ目のメッセージに当たる 1004 が、原因のリソースを示しています。[画面49-21d](#ch49-screen-verify-43-09-d)は、ショートカットをもう一度起動して20秒待った結果で、`Detection of product` の件数は 8 のまま増えません。修復で KeyPath が戻ったため、検出に失敗しなくなっています。

<a id="ch49-install-diagnosis" name="ch49-install-diagnosis"></a>

### 4.7 ソフトウェアの配布が失敗した段階を確認する

配布が成り立つには、GPO の適用、起動やサインインのフォアグラウンド処理、配布元の読み取り、Installer による導入が、この順にそろう必要があります。障害も、この順にたどって調べます。切り分けの順序と各段階で確認する記録を[図49-12](#figure-49-software-installation-12)に示します。

<a id="figure-49-software-installation-12" name="figure-49-software-installation-12"></a>

![図49-12 障害を調べる順序と各段の記録](../images/49-software-installation-12.png)

**図49-12**　障害を調べる順序と各段の記録

[図49-12](#figure-49-software-installation-12)のとおり、まず `gpresult` で GPO の適用を確認し、次に GroupPolicy Operational ログのイベント 4016 で CSE の開始を、MsiInstaller のイベント 1040 で Windows Installer への引き渡しを確かめます。最後に Installer の詳細ログと製品の有無を見て導入の成否を判断します。なお、イベント 1040 と 1042 自体は成否を示さないため、成功の確定はイベント 5016 と製品の有無で行います。

<a id="ch49-install-diagnosis-3dc2013" name="ch49-install-diagnosis-3dc2013"></a>

#### 4.7.1 調べる順序と実行主体

最初に、対象ユーザーまたはコンピューターへ GPO が適用されているかを確かめます。OU、リンク、セキュリティフィルター、Windows Management Instrumentation（WMI）フィルター、無効になったスコープ、ループバック処理などの結果を調べます。ユーザーの構成でソフトウェアを配る GPO でも、MS16-072 以降は、GPO がコンピューターのセキュリティコンテキストで取得されるので、GPO にコンピューターの Read が必要です（[第42章の MS16-072 以降のユーザー GPO の取得](42-core-group-policy.md#ch42-security-wmi-filtering-5f81b20)）。セキュリティフィルターで利用者のグループだけに絞り、Authenticated Users を外すと、GPO そのものが取得されません。次に、SYSVOL 上の登録情報が読めるか、クライアントがフォアグラウンド処理を実行したか、インストール要求が Windows Installer へ渡ったかを確かめます。順に、`gpresult` で GPO の適用、GroupPolicy Operational の 4016 で CSE の開始、MsiInstaller の 1040 で Installer への引き渡しがわかります。

調べながら、どの段階まで成功し、どこから失敗したかを記録します。止まった段階によって、次に調べる対象が変わるからです。GPO を取得できていなければ対象の設定と通信を、登録を取得した後ならフォアグラウンド処理を、Installer が始まった後ならソースとパッケージを、導入が成功した後ならアプリケーションの動作を調べます。どの失敗にも同じように GPO の再展開で対処するのは避けます。再展開は導入済みの対象にも再インストールを要求し（[3.1.5節](#ch49-installer-internals-6e0ba9c)）、原因が配布元の権限や欠けたリソースなら、それでは解決しないからです。

配布元へのアクセスは失敗した処理と同じ主体で評価します。管理者のエクスプローラーで MSI を開けたという試験は、コンピューターアカウントの読み取り試験になりません。SMB の認証、共有 ACL、NTFS ACL、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）、DFS 参照、経路上のファイアウォールを一段ずつ調べます。インストールソースを IP アドレスで登録し直すことは、名前解決の根本原因や [Kerberos](../GLOSSARY.md#term-kerberos) の問題を隠す可能性があります。

再現は検証用端末と検証用 OU に限定し、同じパッケージのバージョン、同じ配布元、同じ変換、同じ権限で行います。パッケージを手動実行して成功する場合でも、対話 UI を要求していたり、別ユーザーの資格情報やマップドドライブを使っていたりすれば、GPSI の無人実行条件を満たしていません。成功した試験の実行主体と環境を必ず記録します。

対象端末で上流から順に適用 GPO・CSE 開始イベント・Installer 開始イベントを照合するコマンドの例は次のとおりです。

```powershell
gpresult /r /scope computer
Get-WinEvent -FilterHashtable @{
    LogName = 'Microsoft-Windows-GroupPolicy/Operational'
    Id      = 4016, 5016, 6035, 7016, 8016
} -MaxEvents 10 -ErrorAction SilentlyContinue | Format-Table TimeCreated, Id, Message -Wrap
Get-WinEvent -FilterHashtable @{
    LogName      = 'Application'
    ProviderName = 'MsiInstaller'
    Id           = 1040, 1042
} -MaxEvents 10 -ErrorAction SilentlyContinue | Format-Table TimeCreated, Id, Message -Wrap
```

<a id="ch49-install-diagnosis-7921dfb" name="ch49-install-diagnosis-7921dfb"></a>

#### 4.7.2 確認する記録と突き合わせ方

> [!WARNING]
> `Logging` ポリシーを有効にするとすべてのインストールで詳細ログが書き出され、ディスクと性能に負荷がかかります。クライアント端末の管理者権限を使い、調査終了後は必ず退避した元の値へ戻すか値を削除してください。

確認する記録は4つありますが、現行の Windows で使えるのは3つです。

- GroupPolicy Operational ログ：方針と拡張処理を記録します（4016、5016、7016。[第45章の前処理・CSE 処理・後処理](45-rsop.md#ch45-activity-id-9800c2e)）。
- Application ログの MsiInstaller：製品のトランザクションの開始（1040）と終了（1042）を記録します。
- Windows Installer の詳細ログ：レジストリ `HKLM\Software\Policies\Microsoft\Windows\Installer` の REG_SZ 値 `Logging`（GPO では Computer Configuration > Administrative Templates > Windows Components > Windows Installer の「Logging」）で有効にすると、Temp フォルダーに `Msi` で始まるランダムな名前の `.log` が作られます[[18]](#ch49-ref-18)。性能とディスクに影響するので、調査の間だけ有効にし、完了後に元へ戻します。
- 歴史的な GPSI デバッグログ（`HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Diagnostics` の DWORD 値 `AppMgmtDebugLevel`＝`0x4b`）：Windows 8 と Windows Server 2012 以降では動作しません[[17]](#ch49-ref-17)。現行の Windows クライアントでも、`%SystemRoot%\Debug\UserMode\Appmgmt.log` は生成されません。

現行環境では、上の3つの記録を同じ時間帯で突き合わせます。エラーコードの一部だけで「権限不足」と決めず、失敗したアクション、ソース取得、カスタムアクション、再起動要求を確認します。

イベントビューアー（`eventvwr.msc`）では、`Windows Logs` → `Application`（Windows ログ → Application）でソース `MsiInstaller`（イベント ID `1040, 1042`）を、`Applications and Services Logs` → `Microsoft` → `Windows` → `GroupPolicy` → `Operational`（アプリケーションとサービス ログ → Microsoft → Windows → GroupPolicy → Operational）でイベント ID `4016, 5016, 7016` をそれぞれフィルターして同じ時間帯の記録を突き合わせます。

```powershell
# 調査用ログ設定の現在値確認
reg query HKLM\SOFTWARE\Policies\Microsoft\Windows\Installer /v Logging
reg query "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Diagnostics" /v AppMgmtDebugLevel

# 詳細ログの一覧確認
Get-ChildItem 'C:\Windows\SystemTemp\MSI*.LOG' | Sort-Object LastWriteTime
```

[画面49-22b](#ch49-screen-verify-43-08-c)に表示された `MsiInstaller` イベントと、突合に使う主要イベントは次のとおりです。

| 項目 | 値・内容 | 読み方 |
|---|---|---|
| ログ名 / ソース | `Application` / `MsiInstaller` | Windows Installer のトランザクション境界を記録するログ |
| イベント ID / レベル | `1040`（開始）・`1042`（終了） / `Information` | Installer 処理の開始と終了時刻を示す（成否そのものは表さない） |
| 実行ユーザー | `SYSTEM` | コンピューター側からの管理インストールは `LocalSystem` コンテキストで実行される |
| 主な記録内容（[画面49-22b](#ch49-screen-verify-43-08-c)） | `Beginning a Windows Installer transaction: {製品コード}. Client Process Id: <PID>.` | 対象製品の識別子や MSI パスとクライアントプロセス ID |

<a id="ch49-screen-verify-43-08-a" name="ch49-screen-verify-43-08-a"></a>
<a id="ch49-screen-verify-43-08-b" name="ch49-screen-verify-43-08-b"></a>

![画面49-22a GroupPolicy Operational の 4016 と 5016](../images/captures/VERIFY-49-08-b.png)

**画面49-22a**　GroupPolicy Operational の 4016 と 5016

<a id="ch49-screen-verify-43-08-c" name="ch49-screen-verify-43-08-c"></a>

![画面49-22b Application ログの 1040 と 1042](../images/captures/VERIFY-49-08-c.png)

**画面49-22b**　Application ログの 1040 と 1042

<a id="ch49-screen-verify-43-08-d" name="ch49-screen-verify-43-08-d"></a>

![画面49-22c Installer の詳細ログ（失敗した起動と成功した起動の要点）](../images/captures/VERIFY-49-08-d.png)

**画面49-22c**　Installer の詳細ログ（失敗した起動と成功した起動の要点）

詳細ログを有効にするには、管理者の PowerShell で変更前の `Logging` 値を控えたうえで `voicewarmupx` を設定します（`Logging` は GPO の「Logging」ポリシーと同じ値です[[18]](#ch49-ref-18)）。`Installer` キーが既にあるときは作り直しません。`New-Item` に `-Force` を付けてレジストリキーを作ると、キーが既にある場合は、キーとすべての値が空のキーで上書きされるためです[[26]](#ch49-ref-26)。調査が終わったら、`Logging` を元の値へ戻し、スクリプトで `Installer` キーを作ったときだけ、そのキーを削除します。後始末のブロックは、調査の途中で失敗しても必ず実行してください。

```powershell
# 変更前の Logging 値を退避して詳細ログを有効化
$instPol = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Installer'
$prevLogging = (Get-ItemProperty -Path $instPol -Name Logging -ErrorAction SilentlyContinue).Logging
$createdKey = -not (Test-Path -Path $instPol)
if ($createdKey) { New-Item -Path $instPol | Out-Null }
Set-ItemProperty -Path $instPol -Name Logging -Value 'voicewarmupx' -Type String

# --- 再現試験と C:\Windows\SystemTemp\MSI*.LOG の確認後に元の状態へ戻す ---
if ($null -ne $prevLogging) {
    Set-ItemProperty -Path $instPol -Name Logging -Value $prevLogging -Type String
} else {
    Remove-ItemProperty -Path $instPol -Name Logging -ErrorAction SilentlyContinue
}
if ($createdKey) { Remove-Item -Path $instPol }
```

[4.4.1節](#ch49-screen-verify-43-05-e-section)の手順で、配布元のアクセス許可を外した起動と戻した起動のイベントを並べると、[画面49-22a](#ch49-screen-verify-43-08-b)と[画面49-22b](#ch49-screen-verify-43-08-c)のようになります。

[画面49-22a](#ch49-screen-verify-43-08-b)は GroupPolicy Operational ログの Software Installation CSE のイベントで、20:30:04 の 4016（`Changes were detected.`）と、20:30:07 の 5016（3547ミリ秒）です。[画面49-22b](#ch49-screen-verify-43-08-c)は Application ログの MsiInstaller のイベントで、20:30:05 の 1040（Beginning a Windows Installer transaction）と、20:30:07 の 1042（Ending a Windows Installer transaction）です。時刻順は 4016、1040、1042、5016 で、CSE の処理の中で Installer のトランザクションが実行されていることがわかります。1040 と 1042 は開始と終了を示すだけで、成否は示しません（[画面49-17d](#ch49-screen-verify-43-05-j)の失敗した起動にも出ています）。成功したかどうかは、5016 と製品の有無で判断します。

[画面49-22c](#ch49-screen-verify-43-08-d)は、`Logging` を設定した端末の `C:\Windows\SystemTemp` にある `MSI` で始まる名前の `.LOG` の一覧と、そこから要点の行だけを取り出した結果です。SYSTEM で動く GPSI の導入処理のログは、Windows 11 と Windows Server 2025 では `C:\Windows\Temp` ではなく `C:\Windows\SystemTemp` に作られます。資料は出力先を temp ディレクトリとだけ説明しています[[21]](#ch49-ref-21)。失敗した起動（20:23:53）のログ `MSI3991.LOG` には、`Note: 1: 2203 2: \\srv01\Software\DemoApp.msi 3: -2147287035` が記録されています。2203 は Installer がデータベースファイルを開けなかったことを示すエラーで、最後の値 `-2147287035` は `0x80030005`（アクセス拒否）です。成功した起動（20:30:07）のログ `MSI3a7a.LOG` には、`Action ended 20:30:07: INSTALL. Return value 1.`（1 は成功）が記録されています。配布元のアクセス拒否は、イベントログからは分からず、詳細ログから直接特定できます。

<a id="ch49-summary" name="ch49-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| コンピューターへの割り当て、ユーザーへの割り当て（アドバタイズ）、ユーザーへの公開では、本体が導入される時点はどう違うか | コンピューターへの割り当ては端末の起動時、アドバタイズを使うユーザーへの割り当ては初回起動時（オプション有効時はサインイン時）、公開は利用者が選択または関連付けファイルを開いた時点です。| [2.2 割り当て、公開、アドバタイズの違い](#ch49-assignment-publication)、[4.2 割り当てと公開で利用者に見える状態を確認する](#ch49-observe-assignment-publication) |
| GPO の登録情報と MSI 本体はどこに保存され、どの経路で端末へ届くか | AD DS（GPC）の `packageRegistration` と SYSVOL（GPT）の `.aas` はそれぞれ AD 複製と DFSR で届き、MSI 本体は外部の配布元共有から Windows Installer が SMB で直接取得します。| [2.3 登録情報とアプリケーション本体の2つの経路](#ch49-registration-source)、[4.3 AD DS と SYSVOL に保存された登録を確認する](#ch49-observe-registration-source) |
| GPO の対象単位（Computer／User）と MSI の導入コンテキスト（per-machine／per-user）はどう関係するか | 両者は関連しますが別軸です。導入先のフォルダーは 32/64ビットの定義（`ProgramFilesFolder`／`ProgramFiles64Folder`）で決まり、登録の場所（HKLM／HKCU）は `ALLUSERS` などの導入コンテキストで決まります。GPO の対象単位は、導入コンテキストとの組み合わせで実際の導入先に関わりますが、登録の場所を直接は決めません。| [2.4 導入コンテキストと GPO の対象単位](#ch49-install-context) |
| 配布元の共有を読み取るアカウントと、初回導入後も配布元・MST を残すべき理由は何か | コンピューター割り当てはコンピューターアカウント、ユーザー向け配布は利用者が共有を読みます。導入後も自己修復・機能追加・削除で `SourceList` の配布元と登録済み MST が再び参照されるため、製品が残る間は保持します。| [2.5 配布元の UNC、権限、ソースの保持](#ch49-source-access)、[4.4 配布元へのアクセスと導入後の参照先を確認する](#ch49-observe-source-access) |
| Windows クライアントで配布 GPO を変更したとき、既定で適用までに 2回のサインインや起動が必要になるのはなぜか | クライアントの既定は非同期ポリシー処理であり、1回目で変更を検出して次回同期フォアグラウンド処理を予約し（`GroupPolicy/Operational` ログにイベント `6035`・`8016` が記録されます）、2回目の同期処理で導入を実行するためです。| [2.6 起動・サインイン時の処理とバックグラウンド更新](#ch49-foreground-install)、[4.5 バックグラウンド更新と起動時の導入を確認する](#ch49-observe-foreground-install) |
| 配布の検証・記録と、失敗時の切り分けでは何を確認するか | 試験 OU で無人導入・更新・解除を検証し、`ProductCode`・`PackageCode`・UNC・MST を記録します。障害時は `gpresult`、Operational ログ（`5016`／`7016`）、Installer 詳細ログ、端末上の製品有無を順に突き合わせます。| [2.7 配布の計画、検証、記録](#ch49-distribution-plan)、[4.7 ソフトウェアの配布が失敗した段階を確認する](#ch49-install-diagnosis) |

<a id="ch49-related" name="ch49-related"></a>

関係する章は次のとおりです。配布元の共有と NTFS 権限の前提は[第39章](39-permissions.md#ch39-smb-ntfs-access)、グループポリシーの取得と処理の時点の前提は[第42章](42-core-group-policy.md#ch42-overview)、`.aas` を運ぶ SYSVOL の DFSR 複製は[第13章](13-sysvol-dfsr.md#ch13-sysvol-role)、ポリシーの結果セット（RSoP）と CSE イベントの読み方は[第45章](45-rsop.md#ch45-overview)、スクリプト配布との使い分けは[第48章](48-scripts.md#ch48-overview)、複数機能にまたがる障害切り分けは[第70章](70-troubleshooting-diagnostics.md#ch70-overview)で扱います。

<a id="ch49-references" name="ch49-references"></a>

## 参考資料

- [1] <a id="ch49-ref-1" name="ch49-ref-1"></a>Microsoft Support, Use Group Policy to remotely install software。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/use-group-policy-to-install-software
- [2] <a id="ch49-ref-2" name="ch49-ref-2"></a>How Group Policy Software Installation Extension Works（Windows Server 2003）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc782152(v=ws.10)
- [3] <a id="ch49-ref-3" name="ch49-ref-3"></a>Windows Installer Installation Context。https://learn.microsoft.com/en-us/windows/win32/msi/installation-context
- [4] <a id="ch49-ref-4" name="ch49-ref-4"></a>Windows Installer Rollback Installation。https://learn.microsoft.com/en-us/windows/win32/msi/rollback-installation
- [5] <a id="ch49-ref-5" name="ch49-ref-5"></a>Searching for a Broken Feature or Component。https://learn.microsoft.com/en-us/windows/win32/msi/searching-for-a-broken-feature-or-component
- [6] <a id="ch49-ref-6" name="ch49-ref-6"></a>Source Resiliency。https://learn.microsoft.com/en-us/windows/win32/msi/source-resiliency
- [7] <a id="ch49-ref-7" name="ch49-ref-7"></a>AlwaysInstallElevated (Windows Installer)。https://learn.microsoft.com/en-us/windows/win32/msi/alwaysinstallelevated
- [8] <a id="ch49-ref-8" name="ch49-ref-8"></a>InstallApplication function (appmgmt.h)。https://learn.microsoft.com/en-us/windows/win32/api/appmgmt/nf-appmgmt-installapplication
- [9] <a id="ch49-ref-9" name="ch49-ref-9"></a>Policy CSP - ADMX_Programs。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-programs
- [10] <a id="ch49-ref-10" name="ch49-ref-10"></a>Class-Store class。https://learn.microsoft.com/en-us/windows/win32/adschema/c-classstore
- [11] <a id="ch49-ref-11" name="ch49-ref-11"></a>Msi-Script-Path attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-msiscriptpath
- [12] <a id="ch49-ref-12" name="ch49-ref-12"></a>Guidance on disabling system services on Windows Server 2016 with Desktop Experience。https://learn.microsoft.com/en-us/windows-server/security/windows-services/security-guidelines-for-disabling-system-services-in-windows-server
- [13] <a id="ch49-ref-13" name="ch49-ref-13"></a>About Transforms。https://learn.microsoft.com/en-us/windows/win32/msi/about-transforms
- [14] <a id="ch49-ref-14" name="ch49-ref-14"></a>Applying Transforms。https://learn.microsoft.com/en-us/windows/win32/msi/applying-transforms
- [15] <a id="ch49-ref-15" name="ch49-ref-15"></a>Policy CSP - ADMX_Logon。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-logon
- [16] <a id="ch49-ref-16" name="ch49-ref-16"></a>Policy CSP - ADMX_GroupPolicy。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-grouppolicy
- [17] <a id="ch49-ref-17" name="ch49-ref-17"></a>How to troubleshoot software installations by using Windows application management debug logging (KB249621)。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/troubleshoot-software-installations-debug-logging
- [18] <a id="ch49-ref-18" name="ch49-ref-18"></a>Enable Windows Installer logging (KB223300)。https://learn.microsoft.com/en-us/troubleshoot/windows-client/application-management/enable-windows-installer-logging
- [19] <a id="ch49-ref-19" name="ch49-ref-19"></a>About Windows Installer on 64-Bit Operating Systems。https://learn.microsoft.com/en-us/windows/win32/msi/about-windows-installer-on-64-bit-operating-systems
- [20] <a id="ch49-ref-20" name="ch49-ref-20"></a>User Policies (Windows Installer)。https://learn.microsoft.com/en-us/windows/win32/msi/user-policies
- [21] <a id="ch49-ref-21" name="ch49-ref-21"></a>Machine Policies (Windows Installer)。https://learn.microsoft.com/en-us/windows/win32/msi/machine-policies
- [22] <a id="ch49-ref-22" name="ch49-ref-22"></a>RSOP_ApplicationManagementPolicySetting class。https://learn.microsoft.com/en-us/previous-versions/windows/desktop/policy/rsop-applicationmanagementpolicysetting
- [23] <a id="ch49-ref-23" name="ch49-ref-23"></a>Package-Flags attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-packageflags
- [24] <a id="ch49-ref-24" name="ch49-ref-24"></a>File-Ext-Priority attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-fileextpriority
- [25] <a id="ch49-ref-25" name="ch49-ref-25"></a>Group Policy fails to apply if default value of "Specify startup policy processing wait time" isn't honored。https://learn.microsoft.com/en-us/troubleshoot/windows-server/group-policy/specify-startup-policy-processing-wait-time-default-value-not-honored
- [26] <a id="ch49-ref-26" name="ch49-ref-26"></a>New-Item (Microsoft.PowerShell.Management)。https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/new-item

[前の章：第48章](48-scripts.md)｜[目次](../README.md#章一覧)｜[次の章：第50章](50-application-control.md)
