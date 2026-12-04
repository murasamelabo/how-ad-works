# フォルダーリダイレクトの仕組み

[前の章：第50章](50-application-control.md)｜[目次](../README.md#章一覧)｜[次の章：第52章](52-ipsec-policy.md)

> [!NOTE]
> 画面とコマンドの出力は、例として構築した Active Directory の環境で取得したもので、画面に表示される名前は本文の例と一部異なります。名前の違いと画面の見方についての注意は[本書の画面について](../README.md#本書の画面について)に、手元で試すときの注意は[実機で試すときの注意](../README.md#実機で試すときの注意)にまとめてあります。

適用日: **2026-12-01**。対象は Windows Server 2025 を含むファイル サーバーと Active Directory Domain Services（AD DS）、およびサポート中の Windows クライアントです。

<a id="ch51-key-points" name="ch51-key-points"></a>

**この章のキーポイント**

- [フォルダーリダイレクト](../GLOSSARY.md#term-folder-redirection)は、利用者データを端末ローカルから切り離す機能です。[グループポリシーオブジェクト](../GLOSSARY.md#term-gpo)（GPO）で保存先の方針だけを配り、サインイン時の同期フォアグラウンド処理で保存先を切り替えます。作業中のセッションの途中で保存先が変わることはありません。
- パスを切り替えても、保存先を使えるかは共有と NTFS のアクセス許可で決まります。[Offline Files](../GLOSSARY.md#term-offline-files) を使う場合は、共有上の実体と端末キャッシュから返る内容も区別します。
- 適用対象から外れたときにどちらの場所を使うかは、ポリシー削除時の設定で決まります。GPO を外すだけで、データが元の場所へ戻るとは限りません。
- 主コンピューター限定や OneDrive Known Folder Move（KFM）を併用する場合は、対象フォルダーの範囲と削除時の動作を事前にそろえる必要があります。

**目次**

- [1. 概要：フォルダーリダイレクトとは何か、その方式のメリット](#ch51-overview)
  - [1.1 フォルダーリダイレクトとは何か](#ch51-overview-7b9c054)
  - [1.2 GPO で方針を配りサインイン時に切り替えるメリット](#ch51-overview-ad435f2)
  - [1.3 全体像](#ch51-overview-1f8960b)
- [2. 基本：フォルダーリダイレクトを成り立たせる仕組み](#ch51-basics)
  - [2.1 フォルダーの場所を変える仕組み](#ch51-known-folders)
  - [2.2 構成要素とそれぞれが持つ状態](#ch51-components)
  - [2.3 基本と詳細の設定、対象のフォルダー](#ch51-target-selection)
  - [2.4 ログオン時に何が起きるか](#ch51-logon-processing)
  - [2.5 共有 ACL と NTFS ACL をどう組み合わせるか](#ch51-share-ntfs-permissions)
  - [2.6 データの移動とポリシーの削除](#ch51-move-and-removal)
  - [2.7 Offline Files のキャッシュと同期](#ch51-offline-sync)
  - [2.8 状態の確認に使う値とコマンド](#ch51-observations)
- [3. 詳細：フォルダーリダイレクトを支える内部の構造と動作](#ch51-details)
  - [3.1 アプリケーションがパスを知る方法とパスの展開](#ch51-folder-path-api)
  - [3.2 DFS とクラスターの制約](#ch51-dfs-clustering)
  - [3.3 主コンピューターと移動プロファイル](#ch51-primary-computers)
  - [3.4 OneDrive Known Folder Move との違いと移行](#ch51-onedrive-kfm)
  - [3.5 設定値・既定値・上限の一覧](#ch51-values)
- [4. 実機で確かめる：フォルダーリダイレクトの動作と設定による違い](#ch51-hands-on)
  - [4.1 道具、権限、状態を変える操作の注意](#ch51-ho-tools)
  - [4.2 Documents の実際の保存先を確認する](#ch51-observe-known-folders)
  - [4.3 リダイレクト先の設定を確認する](#ch51-observe-target-selection)
  - [4.4 保存先が切り替わったサインインを確認する](#ch51-observe-logon-processing)
  - [4.5 共有と NTFS のアクセス許可を確認する](#ch51-observe-share-ntfs-permissions)
  - [4.6 切り替え後とポリシー削除後のファイルを確認する](#ch51-observe-move-and-removal)
  - [4.7 Offline Files のキャッシュと同期の結果を確認する](#ch51-observe-offline-sync)
  - [4.8 主コンピューターの割り当てを確認する](#ch51-observe-primary-computers)
  - [4.9 利用者ごとの移行結果を確認する](#ch51-migration-acceptance)
  - [4.10 リダイレクトが止まった段階を確認する](#ch51-redirection-diagnostics)
- [まとめ](#ch51-summary)
- [参考資料](#ch51-references)

<a id="ch51-overview" name="ch51-overview"></a>

## 1. 概要：フォルダーリダイレクトとは何か、その方式のメリット

<a id="ch51-overview-7b9c054" name="ch51-overview-7b9c054"></a>

### 1.1 フォルダーリダイレクトとは何か

[第50章](50-application-control.md#ch50-overview)ではコードの実行可否を制御する仕組みを扱いましたが、業務アプリケーションが読み書きする利用者データの保存先も[グループポリシー](../GLOSSARY.md#term-group-policy)で制御できます（前提：[第37章](37-access-tokens.md#ch37-logon-token)、[第39章](39-permissions.md#ch39-smb-ntfs-access)、[第42章](42-core-group-policy.md#ch42-processing-triggers)）。Documents や Desktop などの既知フォルダーについて、Windows シェルがアプリケーションへ返す保存先をファイルサーバーの共有などへ向ける機能がフォルダーリダイレクトです[[1]](#ch51-ref-1)。

フォルダーリダイレクトには、次の 4つの特徴があります[[1]](#ch51-ref-1)[[2]](#ch51-ref-2)[[3]](#ch51-ref-3)[[6]](#ch51-ref-6)。

| 特徴 | 内容 |
| --- | --- |
| 既知フォルダー単位のパス切り替え | ユーザープロファイル全体ではなく、Documents や Desktop など最大 13種類の既知フォルダーの保存先を個別にネットワーク共有などへ向ける |
| パス方針とデータ本体の分離 | GPO に格納するのは保存先・移動・削除時の方針だけであり、ファイル本体はファイルサーバーの共有に保存される |
| サインイン時の同期フォアグラウンド処理 | 切り替えはバックグラウンド更新では行わず、サインイン時のフォアグラウンド処理で[クライアント側拡張](../GLOSSARY.md#term-cse)（CSE）が実行する |
| Offline Files との役割分離 | 切断中の継続利用と再接続後の同期は端末側の Offline Files キャッシュが行い、フォルダーリダイレクトのパス方針とは別の状態を持つ |

フォルダーリダイレクトで切り替わるのは既知フォルダー API 経由の参照先であり、固定パスを使うアプリや GPO 削除後のファイル削除までは対象外です[[1]](#ch51-ref-1)[[2]](#ch51-ref-2)[[3]](#ch51-ref-3)[[6]](#ch51-ref-6)[[7]](#ch51-ref-7)。

| 保証すること | 保証しないこと |
| --- | --- |
| 既知フォルダー API を使うアプリケーションに対し、利用者の操作を変えずに共有上のフォルダーを保存先として提示すること | ユーザープロファイルから固定文字列でパスを組み立てるアプリケーションの保存先まで自動で切り替えること |
| 共有ルートに適切な権限を構成し排他的アクセスを有効にすれば、CSE が利用者専用のフォルダーを作成して他者から分離すること | GPO を取得した直後の1回のサインインで必ず切り替わること（既定のサインインの最適化では、[2.4節](#ch51-logon-processing)の例外を除いて次回へ延期される） |
| 適用対象から外れたとき、あらかじめ指定した削除時の設定に従って共有に残すかローカルへ戻すこと | GPO を外すだけで共有上のファイルが削除されること、または自動的にローカルへ戻ること |

フォルダーリダイレクトの仕組みは、次の場面で必要になります。

- 運用：GPO が適用一覧に入ったのに Documents が切り替わらない原因を、サインインの最適化による延期、共有・NTFS 権限、所有者の不一致に分けて切り分ける
- セキュリティ：共有ルートの作成権限が子フォルダーへ継承されて他人のデータが読める事故や、共用端末にオフラインキャッシュが残るリスクを防ぐ
- 移行と保守：ファイルサーバーの刷新や OneDrive KFM への移行で、既存データのコピー、旧ポリシーの削除、キャッシュ同期の順序を計画する

<a id="ch51-overview-ad435f2" name="ch51-overview-ad435f2"></a>

### 1.2 GPO で方針を配りサインイン時に切り替えるメリット

フォルダーリダイレクトは、GPO で方針だけを配りサインイン時の同期処理で保存先を切り替える構成により、次の要件を満たします[[1]](#ch51-ref-1)[[2]](#ch51-ref-2)[[3]](#ch51-ref-3)。

- 利用者の業務データを端末ローカルのディスクから分離し、複数端末での利用とファイルサーバー側での一元バックアップを可能にすること
- サインイン・サインアウトのたびにプロファイル全体を丸ごとコピーする負荷を避け、必要なフォルダーだけを共有上の実体として扱うこと
- アプリケーションがファイルを開いている作業中に保存先が突然変わって破損や失敗を起こさないようにすること

利用者データを移動ユーザープロファイルだけで扱う方式では、大容量の Documents を持つ利用者ほどサインインとサインアウトに長い時間がかかります[[1]](#ch51-ref-1)。また、バックグラウンドのグループポリシー更新のたびにパスを書き換える方式では、起動中のアプリケーションが開いているファイルハンドルやキャッシュと矛盾します[[3]](#ch51-ref-3)。さらに、共有ルートに全利用者のフルコントロールを継承させる権限構成では、同じ共有を使う別利用者のファイルへ自由にアクセスできてしまいます[[2]](#ch51-ref-2)。

これに対しフォルダーリダイレクトでは、GPO にパスと移動・削除の方針だけを置き、Folder Redirection CSE がサインイン時の同期フォアグラウンド処理で検証・移動・パス切り替えを行います[[3]](#ch51-ref-3)[[7]](#ch51-ref-7)。共有ルートでは対象グループに「このフォルダーのみ」の作成権限を与え、配下の個人フォルダーは `CREATOR OWNER` と排他的アクセス制御で分離します[[2]](#ch51-ref-2)[[3]](#ch51-ref-3)。例外として、ARM プロセッサ搭載 PC はクライアント非サポートであり、Windows Server 2025 はファイルサーバーとしては対象でもクライアント対応 OS の一覧には含まれません[[2]](#ch51-ref-2)。また、リモートデスクトップサービス（RDS）を同居させるサーバーでは事前作成と明示的な[アクセス制御リスト](../GLOSSARY.md#term-acl)（ACL）が必要であり、OneDrive KFM の移行対象は限られます（[3.4節](#ch51-onedrive-kfm)）[[4]](#ch51-ref-4)。

パス方針・権限・データ移動・オフラインキャッシュを分離する設計のため、フォルダーリダイレクトには次の課題があります。

| 課題 | 求められること | 主な仕組み |
| --- | --- | --- |
| 構成要素と状態の分離 | シェルのパス、ファイルサーバー上の実体、端末キャッシュ、CSE の履歴のずれを防ぐ | Folder Redirection CSE（`fdeploy.dll`）、ローカル保存状態、ファイルサーバー、Offline Files |
| 対象フォルダーと保存先の選択 | 最大 13種の既知フォルダーごとに、全利用者共通ルートとグループ別保存先を使い分ける | Basic／Advanced リダイレクト、4つのパス指定方式、セキュリティグループ判定 |
| サインイン時の同期処理と延期制御 | 作業中の競合を避けつつ、サインインの最適化による 2〜3回のサインイン遅延を管理する | 5段階の CSE 処理、`SyncForegroundPolicy`、イベント `510`／`501`・`6035`／`8016` |
| 共有 ACL と NTFS ACL による利用者分離 | ルートでの作成を許しながら、他人のフォルダー閲覧や事前作成時の所有者不一致を防ぐ | 共有 ACL と非継承ルート NTFS ACL、`CREATOR OWNER`、排他的アクセス権、アクセスベースの列挙（ABE） |
| 切り替え時とポリシー削除時のデータ制御 | 初回移動の負荷やサーバー移行時の再コピー、方針削除後のデータ残存を制御する | 既存内容の移動設定、キャッシュ最適化移動、`Leave`／`Redirect back` の削除時動作 |
| オフライン利用時のキャッシュと競合解決 | 切断中の継続利用と、再接続後のキャッシュ応答・両側更新の競合を安全に扱う | Offline Files（`CscService`）、Always Offline、低速リンクしきい値、同期センターの競合解決 |

<a id="ch51-overview-1f8960b" name="ch51-overview-1f8960b"></a>

### 1.3 全体像

フォルダーリダイレクトが適用された端末で、アプリケーションが Documents の場所をシェルへ問い合わせ、共有上のファイルを開くまでの経路と確認すべき観測点を[図51-1](#figure-51-folder-redirection-03)に示します。

<a id="figure-51-folder-redirection-03" name="figure-51-folder-redirection-03"></a>

![図51-1 アプリが共有のファイルを開くまでの経路](../images/51-folder-redirection-03.png)

**図51-1**　アプリが共有のファイルを開くまでの経路

[図51-1](#figure-51-folder-redirection-03)に示す3つの観測点からは、それぞれ異なる層の状態を確認できます。観測点 A（シェルが返す Universal Naming Convention（UNC、`\\サーバー\共有` 形式）パス）からは既知フォルダーの参照先が共有へ切り替わったかが分かり、観測点 B（Server Message Block（SMB）セッション）からはクライアントとファイルサーバー間のセッション成立が分かります。さらに観測点 C（サーバー側で開かれているファイル）を照合することで、オフラインキャッシュではなく共有上の実体へ読み書きが届いていることまで判別できます。

<a id="ch51-basics" name="ch51-basics"></a>

## 2. 基本：フォルダーリダイレクトを成り立たせる仕組み

<a id="ch51-known-folders" name="ch51-known-folders"></a>

### 2.1 フォルダーの場所を変える仕組み

フォルダーリダイレクトは、Documents、Desktop などの既知フォルダー（Windows がグローバル一意識別子（GUID）で識別する標準のフォルダー）について、Windows が返す保存先を別の場所へ向ける機能です。アプリケーションは API を通じて既知フォルダーの場所を問い合わせ、Windows は多くのフォルダーについて、その場所をネットワーク上へリダイレクトできます [[13]](#ch51-ref-13)。新しい場所はローカルの別フォルダーでも、ネットワーク上の共有でもかまいません。アプリケーションが Windows の既知フォルダーを参照するなら、ユーザーは使い慣れた Documents などを開きながら、実際には共有上のファイルを扱います。[[1]](#ch51-ref-1)

シェルがアプリケーションへ返すパス（Location タブや `[Environment]::GetFolderPath('MyDocuments')`）、ファイルサーバーの SMB セッション（`Get-SmbSession`）、サーバー側で現在開かれているファイルハンドル（`Get-SmbOpenFile`）は、それぞれ別の観測点です（実機の画面と突き合わせる手順は[4.2.1節](#ch51-screen-verify-45-01-b-section)で確認します）。パスの表示だけでは、読み書きがその瞬間にサーバーへ届いたかまではわかりません。

この仕組みが決めるのはフォルダーのパスだけです。ユーザープロファイル全体の移動は移動ユーザープロファイルが、ファイルのキャッシュは Offline Files が行います [[1]](#ch51-ref-1)。

| 観点 | フォルダーリダイレクト | 移動ユーザープロファイル |
| --- | --- | --- |
| 共有へ向けるもの | Documents などの既知フォルダーの保存先 | ユーザープロファイル全体 |
| 共有とのやり取り | パスが共有を指すので、ファイルは共有（Offline Files を使う場合はキャッシュ）から開く | サインインでサーバーのプロファイルをローカルのプロファイルへ統合し、サインアウトでローカルのコピーをサーバーのコピーへ統合する |
| 主コンピューターで限定する設定 | `Redirect folders on primary computers only` | `Download roaming profiles on primary computers only` |

Offline Files は、共有のファイルをクライアント側にキャッシュします。フォルダーリダイレクト、移動ユーザープロファイル、Offline Files は、組み合わせて使ってもそれぞれが別の状態と失敗の条件を持ちます。たとえばリダイレクトが適用されなければ Documents はローカルのままで（[4.4.1節](#ch51-screen-verify-45-03-g-section)）、Offline Files がオフラインなら共有ではなくキャッシュの内容が返ります（[4.7.1節](#ch51-screen-verify-45-07-d-section)）。

共有へリダイレクトした Documents をアプリケーションが開くとき、ネットワークが利用できれば SMB を介したサーバーアクセスになり、Offline Files が有効ならキャッシュ経由のアクセスにもなり得ます。オフラインと扱われている間は、UNC パスを直接指定してもキャッシュの内容が返るため、リダイレクト先のパス表示と、その瞬間の I/O の到達先は必ずしも一致しません。「共有パスが表示されているからサーバーへ保存できた」とだけ判断するのは不十分です。

本章の前提は、[AD DS](../GLOSSARY.md#term-ad-ds) へのドメイン参加、ユーザー用の GPO、SMB 共有、NTFS ACL、Known Folder の概念です。リダイレクト先のファイルサーバーには Windows Server 2016 以降（Windows Server 2025 を含む）を使います [[2]](#ch51-ref-2)。一方、リダイレクトを適用するクライアントは、管理対象のドメインに参加した x64 または x86 プロセッサ搭載の端末（ARM プロセッサ搭載 PC は非サポート）で、対応 OS は Windows 11・10 と Windows Server 2022・2019・2016 です [[2]](#ch51-ref-2)。Windows Server 2025 は、ファイルサーバー側では対象ですが、クライアントの対応 OS の一覧には載っていません。

さらに詳しく：[3.1 アプリケーションがパスを知る方法とパスの展開](#ch51-folder-path-api)、[3.5 設定値・既定値・上限の一覧](#ch51-values)

実機で確かめる：[4.2.1 Documents のプロパティの Location タブ](#ch51-screen-verify-45-01-b-section)

<a id="ch51-components" name="ch51-components"></a>

### 2.2 構成要素とそれぞれが持つ状態

前節で説明したとおり、シェルが返すパス、共有上のファイル、端末のキャッシュは別々の観測点です。これらの状態は、それぞれ別の構成要素が持っています。構成要素の関係を[図51-2](#figure-51-folder-redirection-01)に示します。

<a id="figure-51-folder-redirection-01" name="figure-51-folder-redirection-01"></a>

![図51-2 パス方針とファイル・キャッシュの分離](../images/51-folder-redirection-01.png)

**図51-2**　パス方針とファイル・キャッシュの分離

[図51-2](#figure-51-folder-redirection-01)のとおり、GPO が配るパス方針とユーザーファイル本体の経路は分離されています。[ドメインコントローラー](../GLOSSARY.md#term-dc)（DC）の GPO には保存先・移動・削除時の方針だけが置かれ、端末の Folder Redirection がその方針を読み取って既知フォルダーのパスを更新し、共有へのアクセスを確認したうえで既存内容を移します。ファイル本体はファイルサーバーの共有に保存され、オフライン用のコピーは端末のキャッシュに保持されて Offline Files が同期します。DC の [SYSVOL](../GLOSSARY.md#term-sysvol) へユーザーの Documents 本体を保存する仕組みではなく、ユーザーファイルの保管とバックアップは専用のファイルサーバー側で行います。

Group Policy エンジンは、対象ユーザーへ適用する GPO の集合を計算し、Folder Redirection CSE（[第42章](42-core-group-policy.md#ch42-cse-processing)）に、まだ当てはまる方針と削除された方針の2つの一覧を渡します [[3]](#ch51-ref-3)。CSE は、その方針を読み、現在のフォルダー位置、以前の適用状態、新しい対象位置を比べます。シェルは利用者とアプリケーションへ既知フォルダーの位置を提供し、CSE による位置の更新を受け取ります。Offline Files は共有のファイルのローカルコピーと同期状態を持ちます。

ファイルサーバーは共有アクセスと NTFS アクセスを検査し、ユーザーごとのフォルダーとファイルを保存します。AD DS は GPO の対象、ユーザー、コンピューター、セキュリティグループを管理します。名前空間、[Domain Name System](../GLOSSARY.md#term-dns)（DNS）、[Kerberos](../GLOSSARY.md#term-kerberos)、SMB も成立条件です。どれかが欠けると、次のようになります。

- DFS の名前空間のパスが解決できなければ、共有に届きません。
- DNS で名前を解決できなければ、サーバーに接続できません。
- Kerberos による認証ができなければ、共有に接続できない場合があります。
- SMB が使えなければ、ファイルを読み書きできません。

これらは、1つがそろっただけではリダイレクトの成功を意味せず、すべてそろって成立します。

Folder Redirection CSE の実体は現行の Windows でも `fdeploy.dll`（CSE GUID `{25537ba6-77a8-11d2-9b6c-0000f8080861}`。[2.2.1節](#ch51-observe-folder-redirection-cse)）として登録されています。CSE は、今の GPO の一覧に加えて「以前どこへ向けたか」の状態を持ち、この2つを比べて、新規適用、保存先や[ユーザープリンシパル名](../GLOSSARY.md#term-upn)（UPN）の変更、適用条件の変更、ポリシーの削除を区別します。以前の GPO で設定された削除時の動作はローカルの Folder Redirection 設定に保存され、主コンピューターでない端末でリダイレクトを外すときに使われます（[3.3節](#ch51-primary-computers)）[[1]](#ch51-ref-1)。

さらに詳しく：[3.3 主コンピューターと移動プロファイル](#ch51-primary-computers)、[3.5 設定値・既定値・上限の一覧](#ch51-values)

<a id="ch51-observe-folder-redirection-cse" name="ch51-observe-folder-redirection-cse"></a>

#### 2.2.1 Folder Redirection CSE の GPExtensions 登録の表示

Folder Redirection CSE の実体は `HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{25537ba6-77a8-11d2-9b6c-0000f8080861}` に登録されており、担当 DLL とエントリーポイント関数は次のコマンドで表示できます。

```powershell
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{25537ba6-77a8-11d2-9b6c-0000f8080861}' |
    Select-Object '(default)',DllName,ProcessGroupPolicyEx | Format-List
```

<a id="ch51-screen-verify-45-14" name="ch51-screen-verify-45-14"></a>

![画面51-1 Winlogon\GPExtensions 配下の Folder Redirection CSE 登録詳細](../images/captures/VERIFY-51-14.png)

**画面51-1**　Winlogon\GPExtensions 配下の Folder Redirection CSE 登録詳細

[画面51-1](#ch51-screen-verify-45-14)では、`(default)` が `Folder Redirection`、`DllName` が `fdeploy.dll`、`ProcessGroupPolicyEx` が登録されています。ユーザー GPO の `gPCUserExtensionNames` に GUID `{25537BA6-77A8-11D2-9B6C-0000F8080861}` が含まれるとき、Group Policy Client サービス（GPSvc）はフォアグラウンドのサインイン処理でこの `fdeploy.dll` を呼び出します。

<a id="ch51-target-selection" name="ch51-target-selection"></a>

### 2.3 基本と詳細の設定、対象のフォルダー

GPO では、対象の既知フォルダーごとに、保存先の決め方を基本と詳細のどちらかから選びます。

[グループポリシー管理コンソール](../GLOSSARY.md#term-gpmc)（GPMC）の `User Configuration > Policies > Windows Settings > Folder Redirection` でリダイレクトできる既知フォルダーは、`AppData (Roaming)`、`Contacts`、`Desktop`、`Documents`、`Downloads`、`Favorites`、`Links`、`Music`、`Pictures`、`Saved Games`、`Searches`、`Start Menu`、`Videos` の 13種類です [[6]](#ch51-ref-6)。このうち OneDrive KFM が移行対象とするのは `Desktop`・`Documents`・`Pictures` と関連画像フォルダーで、`Music`・`Videos`・`AppData (Roaming)` などは対象外です（[3.4節](#ch51-onedrive-kfm)）[[4]](#ch51-ref-4)[[6]](#ch51-ref-6)。

基本リダイレクト（Basic）は、対象ユーザーのフォルダーを共通のルート配下などへ向けます。たとえば、共有ルートの下にユーザー別フォルダーを作り、その下へ Documents を保存します。「Create a folder for each user under the root path」を選ぶと、`\\server\share\User Account Name\Folder Name` の形のパスができます [[6]](#ch51-ref-6)。「Redirect to the following location」のように固定のパスを指定すると全員が同じパスになりうるので、資料は環境変数で分けるよう勧めます [[6]](#ch51-ref-6)。ユーザー別の分離は、パスと ACL で作る必要があります。

詳細リダイレクト（Advanced）では、セキュリティグループごとに保存先を選びます [[6]](#ch51-ref-6)。部署別にファイルサーバーを分ける場合などに利用します。ユーザーが複数のグループに所属すると複数の行に当たることがあるため、重複しないようにグループを分けるか、事前に試験環境で優先結果を確認します。確認するときは、グループの表示名のほかに、トークンに反映された所属、[SID](../GLOSSARY.md#term-sid)、GPO の実効対象も調べます。所属はサインインのときにトークンに入るため（[第37章](37-access-tokens.md#ch37-logon-token-2269378)）、AD の所属を変更した直後に、既存セッションのトークンが同時に更新されるとは限りません。

トークンの更新とは別に、サインインの最適化による適用の持ち越しがあるため、所属で場所を決める詳細リダイレクトでグループへの追加を伴う構成では、3回のサインインを要する場合があります（[2.4節](#ch51-logon-processing)、[4.4.1節](#ch51-screen-verify-45-03-g-section)）。

パスの指定には、ホームディレクトリへのリダイレクト、ルート配下にユーザー別フォルダーを作る方式、特定の位置を直接指定する方式、ローカルのユーザープロファイルの位置へのリダイレクトの4つの選択肢があります。どの方式でも、展開後の具体的なパスが想定どおりで、ユーザーが必要な権限を持つことが必要です。なお、「Not configured」はその GPO の方針の削除として扱われ、選んだ削除時の動作に従います [[6]](#ch51-ref-6)。「Setting」で選べる3つの方式の違いを[図51-3](#figure-51-folder-redirection-04)に示します。

<a id="figure-51-folder-redirection-04" name="figure-51-folder-redirection-04"></a>

![図51-3 保存先の決め方の3つの選択](../images/51-folder-redirection-04.png)

**図51-3**　保存先の決め方の3つの選択

[図51-3](#figure-51-folder-redirection-04)のとおり、Basic はすべての利用者に同じ行き先の指定方法を適用しますが、共通ルート配下に利用者別のフォルダーを作る指定もできるため、全員が同じ実フォルダーを共有するとは限りません。Advanced はセキュリティグループごとに行き先を分けられ、Not configured はその GPO によるリダイレクト方針を外す設定になります。Basic と Advanced の設定画面は[4.3.1節](#ch51-screen-verify-45-02-b-section)（[画面51-9a](#ch51-screen-verify-45-02-b)〜[画面51-9d](#ch51-screen-verify-45-02-f)）で確認できます。

既知フォルダーを参照せず、アプリケーションが固定のローカルパスを直接使う場合、フォルダーリダイレクトだけではそのアプリケーションを移せません。`SHGetKnownFolderPath` で問い合わせるアプリケーションはリダイレクト先を使いますが、パスの文字列を自分で組み立てるアプリケーションは移りません [[13]](#ch51-ref-13)（[3.1節](#ch51-folder-path-api)）。そのため、アプリケーションのサポート、データベースファイル、長時間開くファイル、プラグインなどは導入前に検証します。AppData を含めて広く移せることと、すべてのアプリケーションがネットワーク上の保存に対応することは別です。

Desktop を移せば、ショートカットとそこに保存された文書は対象になりますが、アプリケーションのインストール状態や Start メニュー全体が同じになるわけではありません。Documents を移せば文書の場所は共通化できますが、OS とアプリケーションの設定すべてを共有できるわけでもありません。フォルダーごとに、共通になるもの（そのフォルダーのファイル）とならないもの（インストール状態、Start メニュー、設定）が決まるので、この境界を業務設計へ反映します。

利用者は既定で、Documents や Music などのフォルダーのプロパティにある Location タブに新しいパスを入力して、自分で場所を変えられます。`User Configuration > Policies > Administrative Templates > Desktop` の「Prohibit User from manually redirecting Profile Folders」を有効にすると、Target の欄に新しい場所を入力できなくなります。値は HKCU の `Software\Microsoft\Windows\CurrentVersion\Policies\Explorer` の `DisablePersonalDirChange` です。[[20]](#ch51-ref-20)

さらに詳しく：[3.4 OneDrive Known Folder Move との違いと移行](#ch51-onedrive-kfm)、[3.1 アプリケーションがパスを知る方法とパスの展開](#ch51-folder-path-api)

実機で確かめる：[4.3.1 Basic の Target タブ（場所の 4つの選択肢）](#ch51-screen-verify-45-02-b-section)

<a id="ch51-logon-processing" name="ch51-logon-processing"></a>

### 2.4 ログオン時に何が起きるか

GPO で選んだ保存先が実際に使われ始めるのは、ユーザーのフォアグラウンドのサインイン処理のときです。アプリケーションが多くのファイルを開いているセッションの途中で、通常のバックグラウンドの GPO 更新のたびに全データの位置を変える仕組みにはなっていません。同期処理が必要なため、サインインの最適化（高速ログオン最適化）が有効な環境では適用が次のサインインへ持ち越されます [[3]](#ch51-ref-3)[[7]](#ch51-ref-7)。クライアントは既定でネットワークの準備を待たず、グループポリシーをサインイン後のバックグラウンドで適用します。そのため、Folder Redirection や Software Installation のように利用者が使い始める前のフォアグラウンド処理を必要とする設定は、GPO をリンクした後、変更が反映されるまでに2回のサインインが必要です。1回目で変更を検出して延期し、2回目で反映します（リンク前の初回サインインから数えると3回目です）。例外として、移動プロファイル、ホームディレクトリ、ログオンスクリプトを持つ利用者と、そのコンピューターに初めてサインインする利用者では、コンピューターがネットワークを待って同期で処理します [[7]](#ch51-ref-7)。1回で確実に適用するには、「Always wait for the network at computer startup and logon」を有効にします（[第42章](42-core-group-policy.md#ch42-processing-triggers-566072b)）。なお、詳細リダイレクトで対象グループへの追加を伴う構成では、3回目で反映された例があります（[4.4.1節](#ch51-screen-verify-45-03-g-section)）。

処理はまず、方針と以前の状態の変化から対象のフォルダーを決めます。次に、新しい場所を決めて UNC の解決、共有へのアクセス、対象フォルダーの存在を確かめます。フォルダーがなければ作って ACL を設定し、あれば権限と所有者を確かめたうえで、設定に従って既存の内容を移す5段階で進みます [[3]](#ch51-ref-3)。ユーザーへ排他的アクセスを与える設定では、存在するフォルダーの所有者や作成時の ACL が成否を左右します（[2.5節](#ch51-share-ntfs-permissions)）。

対象フォルダーを使えると判定した後、設定に従って既存内容を移動します。コピーした後は元を消すのが基本ですが、例外があります（[2.6節](#ch51-move-and-removal)）。最後に、シェルへ新しい位置を知らせます（[3.1節](#ch51-folder-path-api)）。これは「レジストリの値を1回書けば完了」という処理ではありません。フォルダー作成、ACL、データ転送、パス切り替えがそれぞれ失敗し得ます。CSE が受け取る情報と処理を進める5つの段階を[図51-4](#figure-51-folder-redirection-05)に示します。

<a id="figure-51-folder-redirection-05" name="figure-51-folder-redirection-05"></a>

![図51-4 CSE が方針を処理する5つの段階](../images/51-folder-redirection-05.png)

**図51-4**　CSE が方針を処理する5つの段階

[図51-4](#figure-51-folder-redirection-05)のように、Folder Redirection CSE はグループポリシーエンジンから渡された一覧とローカル・新旧の保存先に関する3つの情報を突き合わせたうえで、5つの段階を順に実行します。このうち既存内容を移す段階は移動を有効にしている場合に限られ、コピー完了後に元のファイルを削除する動作にも例外があります（[2.6節](#ch51-move-and-removal)）。

以前の設定がなくなった場合には、エンジンが渡す「削除された方針」の一覧を以前の状態と突き合わせ、ポリシー削除時の動作を処理します [[3]](#ch51-ref-3)。「Not configured」に戻すことも、その GPO の方針の削除として扱われ、選んだ削除時の動作に従います [[6]](#ch51-ref-6)。GPO を対象から外したことだけではフォルダーが戻る先は決まらず、以前の設定で選んだ削除時の動作によって決まります。「新しい場所に残す」を選んでいれば、方針がなくなってもデータはその共有へ残ります（[4.6.2節](#ch51-screen-verify-45-06-a-section)）。

低速リンク、ネットワーク準備、ユーザーの資格情報、同期ポリシーが関係するため、「GPO が届いた時刻」と「既知フォルダーの切り替え時刻」は一致しない場合があります。サインインの最適化が有効な環境では、GPO をリンクした後の2回目のサインインで反映されるのが通常です。対象グループへの追加を伴う詳細リダイレクトの実機では、リンクとグループ追加の後の1回目は 4016・5016 だけで 510 は記録されず、2回目に 510、3回目に 501 が記録されて、3回で反映されました（[4.4.1節](#ch51-screen-verify-45-03-g-section)）。この3回のサインインにわたる経過を[図51-5](#figure-51-folder-redirection-06)に示します。

<a id="figure-51-folder-redirection-06" name="figure-51-folder-redirection-06"></a>

![図51-5 切り替わるまでの3回のサインイン](../images/51-folder-redirection-06.png)

**図51-5**　切り替わるまでの3回のサインイン

[図51-5](#figure-51-folder-redirection-06)のとおり、詳細リダイレクトの例では、GPO の設定後の1回目・2回目・3回目のサインインごとに処理内容と Documents の位置、記録されるイベントが段階的に変化します。1回目は GPO の取得だけで終わり、2回目に変化を検出して同期フォアグラウンド処理を要求・延期し（イベント 510）、3回目に共有フォルダーの作成と適用完了（イベント 501）に至ります。リンクを外した後も最初のサインインでは同様に延期されます（[4.6.2節](#ch51-screen-verify-45-06-a-section)）。低速リンク判定時は既定で Folder Redirection CSE の処理がスキップされます（[第42章](42-core-group-policy.md#ch42-processing-triggers-e537014)）。

さらに詳しく：[3.3 主コンピューターと移動プロファイル](#ch51-primary-computers)、[3.5 設定値・既定値・上限の一覧](#ch51-values)

<a id="ch51-observe-shell-folders-reg" name="ch51-observe-shell-folders-reg"></a>
<a id="ch51-observe-user-shell-folders-sync" name="ch51-observe-user-shell-folders-sync"></a>
<a id="ch51-observe-user-shell-folders-paths" name="ch51-observe-user-shell-folders-paths"></a>

#### 2.4.1 User Shell Folders・Shell Folders と SyncForegroundPolicy の表示

既知フォルダーの現在の保存先は `HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders`（`Personal`・`Desktop`・Downloads の GUID `{374DE290-123F-4565-9164-39C4925E467B}`）と `Shell Folders` に記録され、同期フォアグラウンド処理の有効化は `SyncForegroundPolicy` で制御されます（パスの展開は[3.1節](#ch51-folder-path-api)）。未適用状態のクライアント端末では、次のコマンドで初期値と非標準の Status キー不在を表示できます。

```powershell
# 画面51-2：User Shell Folders・Shell Folders と非標準の Status キー不在の確認
Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders' |
    Select-Object Personal,Desktop,'{374DE290-123F-4565-9164-39C4925E467B}' | Format-List
Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders' |
    Select-Object Personal,Desktop | Format-List
$fdeploy = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Group Policy\Status\{25537BA6-77A8-11D2-9B6C-0000F8080861}'
"Folder Redirection status key exists: $(Test-Path $fdeploy)"

# 画面51-3：SyncForegroundPolicy と User Shell Folders の確認
Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows NT\CurrentVersion\Winlogon' -ErrorAction SilentlyContinue |
    Select-Object SyncForegroundPolicy | Format-List
Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders' |
    Select-Object Personal,Desktop | Format-List
```

<a id="ch51-screen-verify-45-11" name="ch51-screen-verify-45-11"></a>
<a id="ch51-screen-verify-45-16" name="ch51-screen-verify-45-16"></a>

![画面51-2 HKCU の User Shell Folders と Shell Folders のローカルパス](../images/captures/VERIFY-51-11.png)

**画面51-2**　HKCU の User Shell Folders と Shell Folders のローカルパス

<a id="ch51-screen-verify-45-17" name="ch51-screen-verify-45-17"></a>

![画面51-3 クライアント端末の SyncForegroundPolicy と User Shell Folders 設定](../images/captures/VERIFY-51-17.png)

**画面51-3**　クライアント端末の SyncForegroundPolicy と User Shell Folders 設定

[画面51-2](#ch51-screen-verify-45-11)では、`User Shell Folders` と `Shell Folders` の `Personal`（Documents）・`Desktop`・Downloads GUID がすべてローカルプロファイル配下（`C:\Users\<利用者名>\...`）を指しており、リダイレクトが適用されていない初期状態であることがわかります（[画面51-2](#ch51-screen-verify-45-11)末尾の `Group Policy\Status\{25537BA6-...}` は標準の CSE 状態格納先ではないため `False` です。GPO 適用実績は `gpresult` やイベント 501／510 で確認します）。また[画面51-3](#ch51-screen-verify-45-17)では `SyncForegroundPolicy` が空（未構成）であり、この端末に後からフォルダーリダイレクト GPO をリンクした場合は既定のサインインの最適化により初回サインインでイベント `510` の延期が発生する条件にあることが判断できます [[7]](#ch51-ref-7)。

実機で確かめる：[4.4.1 3回目のサインインで作られた共有側のフォルダー](#ch51-screen-verify-45-03-g-section)、[4.10 リダイレクトが止まった段階を確認する](#ch51-redirection-diagnostics)

<a id="ch51-share-ntfs-permissions" name="ch51-share-ntfs-permissions"></a>

### 2.5 共有 ACL と NTFS ACL をどう組み合わせるか

リダイレクト先のセキュリティには、ルートで各ユーザーが自分のフォルダーを作れることと、作成後に他人のフォルダーへ入れないことの両方が必要です。共有ルートに全利用者のフルコントロールを再帰的に与える方法は、この分離を崩します。共有 ACL と NTFS ACL の両方が[実効アクセス](../GLOSSARY.md#term-effective-access)に作用し、SMB 経由では両方を満たす必要があり、限定的なほうが結果を決めるため（[第39章](39-permissions.md#ch39-smb-ntfs-access)）、一方だけ正しくても十分ではありません。共有 ACL を Full にしたうえで、次の表に示すとおり対象ユーザーグループの NTFS 権限をルートフォルダーだけに限定する構成が一般的です。

別置きのファイルサーバーに共有を置く場合は、次の表の NTFS 権限を構成します [[2]](#ch51-ref-2)。設定前に継承を無効にして継承済みの権限を明示の[アクセス制御エントリ](../GLOSSARY.md#term-ace)（ACE）へ変換し、表に挙げた以外の ACE を削除するのが手順の基本です。右端の列は `icacls` での表示例です（実機の出力は[4.5.1節](#ch51-screen-verify-45-04-a-section)で確認します。略号の定義は [[15]](#ch51-ref-15)。RC＝アクセス許可の読み取り、RD＝データの読み取り・一覧、AD＝データの追加・フォルダーの作成、REA＝拡張属性の読み取り、X＝実行・走査、RA＝属性の読み取り、F＝フル）。

| アカウント | 権限 | 適用先 | `icacls` の表示例 |
| --- | --- | --- | --- |
| System | フルコントロール | このフォルダー、サブフォルダー、ファイル | `NT AUTHORITY\SYSTEM:(OI)(CI)(F)` |
| Administrators | フルコントロール | このフォルダーのみ | `BUILTIN\Administrators:(F)` |
| Creator/Owner | フルコントロール | サブフォルダーとファイルのみ | `CREATOR OWNER:(OI)(CI)(IO)(F)` |
| 対象のユーザーグループ | 一覧とデータの読み取り、フォルダーの作成とデータの追加、属性の読み取り、拡張属性の読み取り、アクセス許可の読み取り、走査とファイルの実行 | このフォルダーのみ | `AD\FR-Users:(Rc,RD,AD,REA,X,RA)` |

ここでは、対象ユーザーグループの権限をルートフォルダーだけに限定することが条件です。対象ユーザーグループのルート作成権限をすべての子へ継承させると、他人のデータへのアクセスにつながります。CREATOR OWNER は、作成者に対応するアクセスを子へ展開するための仕組みです。子で有効になる継承の ACE では、CREATOR OWNER のような汎用の SID が作成者の具体的な SID に置き換わり、継承専用の ACE では置き換えられずに残ります [[16]](#ch51-ref-16)（[第38章](38-security-descriptors-acls.md#ch38-ace-inheritance)）。そのため、利用者がルートの下に利用者別の親フォルダーを作ると、その親フォルダーは所有者の SID の ACE（そのフォルダーで有効な `(I)(F)`）と、さらに下へ渡す継承専用の `CREATOR OWNER:(I)(OI)(CI)(IO)(F)` の 2つを受け取ります。共有名にユーザー名を含めただけで同じ隔離が得られるわけではありません。正しい継承構成と誤った継承構成の違いを[図51-6](#figure-51-folder-redirection-07)で比較します。

<a id="figure-51-folder-redirection-07" name="figure-51-folder-redirection-07"></a>

![図51-6 共有ルートの権限と継承](../images/51-folder-redirection-07.png)

**図51-6**　共有ルートの権限と継承

[図51-6](#figure-51-folder-redirection-07)では、隔離が成り立つかどうかの分かれ目が、FR-Users の権限を共有ルートだけに限定するか、配下の子フォルダーへ継承させてしまうかにあることが分かります。子へ継承させると他人のフォルダーにも同じ権限が降りてしまい隔離が崩れます。実際の ACL とアクセス結果は[4.5.1節](#ch51-screen-verify-45-04-a-section)（[画面51-11a](#ch51-screen-verify-45-04-a)〜[画面51-11d](#ch51-screen-verify-45-04-d)）で確かめます。

ファイルサーバーが RDS を同時にホストする構成では、別の ACL 構成とフォルダーの事前作成が必要です [[2]](#ch51-ref-2)。この構成ではリダイレクト用のユーザーグループは作らず、共有ルートには `System` と `Administrators` に「このフォルダー、サブフォルダー、ファイル」のフルコントロール、`Creator/Owner` に「サブフォルダーとファイルのみ」のフルコントロールだけを残します。そのうえで各ユーザーのフォルダーを事前に作成して所有者が `Administrators` グループであることを確かめ、`System`・`Administrators`・対象ユーザーの 3つに「このフォルダー、サブフォルダー、ファイル」のフルコントロール、`Creator/Owner` に「サブフォルダーとファイルのみ」のフルコントロールを設定し、他の ACE は削除します [[2]](#ch51-ref-2)。管理者が事前に作ったフォルダーに利用者の ACE がないとリダイレクトはイベント 502 で失敗するため（[4.10節](#ch51-redirection-diagnostics)）、事前作成時に利用者へ明示的な権限を付与します。別置き構成の「ユーザーがルートに作成する」権限設計は、RDS 兼用サーバーにはそのまま使えません。

排他的アクセスを有効にする設定（「Grant the user exclusive rights to Documents」、既定でオン）は、リダイレクト対象のフォルダー本体（たとえば `\\srv01\Folders$\<利用者名>\Documents`）に対して次のように働きます [[3]](#ch51-ref-3)。既存のフォルダーがあれば利用者が所有者かを確かめ、違えば失敗します。フォルダーがなければ作成し、親からの継承を外して利用者と `NT AUTHORITY\SYSTEM` だけに `(OI)(CI)(F)`（フルコントロール）を与え、所有者を利用者に設定します（利用者がサーバーの Administrators のメンバーであっても Administrators グループではなく利用者自身が所有者になります）。親にあたる利用者別フォルダー（`\\srv01\Folders$\<利用者名>`）は、ルートの `CREATOR OWNER` から継承した ACL を持ちます。一方、その下に CSE が作る `Documents` フォルダーには、継承しない排他的 ACL が付きます（[4.10節](#ch51-redirection-diagnostics)）。この ACL に `Administrators` は含まれないので、管理者が通常の権限で中を読もうとすると拒否されます。バックアップソフトも、`SYSTEM` かバックアップ特権（`SeBackupPrivilege`）で読む必要があります。排他的アクセスを無効にする場合は、代わりに管理された事前作成と ACL を用意します。所有権の検査を回避しても、共有の機密性が保たれるとは限りません。

ABE は、利用者に権限のないフォルダーを一覧で見せないための機能で、必要に応じて有効にします [[2]](#ch51-ref-2)。一覧に出さないだけなので、アクセスを許すかどうかを決めるのは ACL であり、ABE は ACL そのものの代わりではありません。また末尾に `$` を付けた隠し共有は、何気なく一覧を見る利用者から見えにくくするだけで、名前を知るユーザーのアクセスを禁止しません [[2]](#ch51-ref-2)。

SMB 暗号化（設定項目名「Encrypt data access」。必要に応じて有効にします [[2]](#ch51-ref-2)）は共有アクセスの通信の機密性を高め、SMB 署名は改ざん対策に関係します。しかし、正当なユーザーが取得したファイルを端末内へキャッシュした後の保護は別です。オフラインの間は端末キャッシュの内容が使われるので、通信が暗号化されていても、端末のディスクに残るコピーは通信の暗号化では守られません。共有の暗号化、端末ディスクの保護、Offline Files のキャッシュ保護、ユーザーセッションをそれぞれ設計します。

さらに詳しく：[3.2 DFS とクラスターの制約](#ch51-dfs-clustering)、[第39章「アクセス許可と実効アクセスの仕組み」](39-permissions.md#ch39-smb-ntfs-access)

<a id="ch51-observe-smb-folder-enumeration-mode" name="ch51-observe-smb-folder-enumeration-mode"></a>

#### 2.5.1 SMB 共有のアクセスベースの列挙（FolderEnumerationMode）の表示

SMB 共有の ABE の状態は `FolderEnumerationMode` プロパティに保持されます。ファイルサーバー上の各共有の設定値は次のコマンドで表示できます。

```powershell
Get-SmbShare | Select-Object -First 10 Name,Path,FolderEnumerationMode | Format-Table -AutoSize
```

<a id="ch51-screen-verify-45-15" name="ch51-screen-verify-45-15"></a>

![画面51-4 Get-SmbShare による FolderEnumerationMode 一覧](../images/captures/VERIFY-51-15.png)

**画面51-4**　Get-SmbShare による FolderEnumerationMode 一覧

[画面51-4](#ch51-screen-verify-45-15)では、既定の共有がいずれも `FolderEnumerationMode : Unrestricted` になっています。ABE（`FolderEnumerationMode`）のオフとオンの違いは次のとおりです。

| `FolderEnumerationMode` の設定 | 共有ルートを開いたときの見え方 | アクセス制御の役割 |
|---|---|---|
| `Unrestricted`（オフ：既定） | アクセス権のない他人のフォルダー名も一覧に表示される（開こうとすると拒否） | NTFS ACL がアクセスそのものを遮断する |
| `AccessBased`（オン：`Set-SmbShare -FolderEnumerationMode AccessBased`） | 読み取り権限のない他人のフォルダーが一覧から隠れる | 一覧表示のフィルターであり、NTFS ACL の代替にはならない（必ず NTFS ACL を先に整える [[2]](#ch51-ref-2)） |

実機で確かめる：[4.5.1 共有の ACL とルートの NTFS の ACL](#ch51-screen-verify-45-04-a-section)、[4.10 リダイレクトが止まった段階を確認する](#ch51-redirection-diagnostics)

<a id="ch51-move-and-removal" name="ch51-move-and-removal"></a>

### 2.6 データの移動とポリシーの削除

保存先の ACL が正しくても、保存先を変えたり方針を外したりしたときに、既存のデータがどこへ移り、どこに残るかは、別の設定で決まります。保存先の変更と方針の削除で、データの動きがどう違うかを[図51-7](#figure-51-folder-redirection-02)で比較します。

<a id="figure-51-folder-redirection-02" name="figure-51-folder-redirection-02"></a>

![図51-7 移動と方針削除のデータの動き](../images/51-folder-redirection-02.png)

**図51-7**　移動と方針削除のデータの動き

[図51-7](#figure-51-folder-redirection-02)にまとめたように、保存先を変更するときと方針が対象外になるときでは、データの動きが異なります。方針が外れた場合は、あらかじめ選んでおいた削除時の設定に従って共有にデータを残すかローカルへ戻します。旧保存先・新保存先・端末キャッシュのどれが最新の基準データなのかを確認せずに切り替えると、空の Desktop や古い Documents を利用者に提示してしまうおそれがあります。

「Move the contents of Documents to the new location」（既定でオン）は、パス変更に伴って既存データを新しい場所へ移す設定で、単に場所だけを変える設定とは違います。内容をコピーした後に元を消すため [[3]](#ch51-ref-3)、大量のデータがある端末では初回のサインインが長くなり、容量不足、開いているファイル、権限、回線の切断により、移動が完了しないことがあります。切り替え前にバックアップを取り、ファイルの総量、最大のファイル、同時に切り替える台数を確認してください。総量はサインインにかかる時間に、最大のファイルと開いたままのファイルは移動の失敗に、同時の台数はサーバーと回線の負荷に影響するためです。

保存先を別のサーバーへ変更する場合、クライアントが旧共有から新共有へ全データを運ぶ方式と、サーバー側で事前に移行した後でパスだけを切り替える方式は異なります。前者では、クライアントが全部を新しい場所へコピーして古い場所から消すので、サインインが遅れ、WAN の往復も発生し得ます。これに対し、ポリシー「Enable optimized move of contents in Offline Files cache on Folder Redirection server path change」を有効にすると、共有を移して GPO のパスを変えたとき、Offline Files のキャッシュの中身は名前の変更だけで済みます。無効または未構成のままだと、クライアントが全部を新しい場所へコピーして古い場所から消します [[8]](#ch51-ref-8)。この最適化を使うときは、サーバー側でタイムスタンプを保つ方法でコピーし（資料の例は `Robocopy /B <Source> <Destination> /Copyall /MIR /EFSRAW`）、利用者は各コンピューターに 1回はサインインする必要があります。使用中のファイルや状態が保たれないと、性能の低下、同期の競合、データの損失が起き得ます [[8]](#ch51-ref-8)。最適化の移動を使う場合、GPO のパスを変えるだけではサーバー上のファイルは移らないので、サーバー側の移行を先に別に行います。

削除時にローカルプロファイルへ戻す設定（「Redirect the folder back to the local userprofile location when policy is removed.」）は、共有上のデータを端末へコピーするため、端末の空き容量と機密データの残存に影響します（ローカルへコピーした後も、別端末から参照できるよう共有側のファイル自体は消えません [[3]](#ch51-ref-3)。[4.6.2節](#ch51-screen-verify-45-06-a-section)）。共有端末や一時利用端末へ大量の私的データを戻さない設計が必要です。一方、「新しい場所に残す」設定（「Leave the folder in the new location when policy is removed.」）は移行時に便利ですが、GPO が無くなった後も共有とその ACL を維持する運用を必要とします。配備の資料 [[2]](#ch51-ref-2) は、戻す設定を必要に応じて選ぶものとし、選ぶと動作を予測しやすくなると説明しています。主コンピューターを後から有効にする場合は、戻す設定でないと、有効にする前にリダイレクトされていたフォルダーがリダイレクトされたまま残ります [[5]](#ch51-ref-5)（[3.3節](#ch51-primary-computers)）。また削除の反映にもサインインの最適化による延期（イベント 510）が入るため、リンクを外しても直後の 1回目のサインインでは切り替わりません（実機のイベント 514・512 とファイル状態は[4.6.2節](#ch51-screen-verify-45-06-a-section)で確認します）。

ユーザー名を変更しても、SID が同じならアクセス制御の本人は変わりません。しかし、ユーザー名をパスの一部に使う設定（`%USERNAME%` など）では、新しい文字列が別のフォルダーを指します。表示名、サインイン名、ホームパス、SID のどれが変わったかで、アクセス制御の扱いも、パスの変わり方も異なります。

部署異動では、セキュリティグループ、GPO の対象、トークン、保存先の ACL、移動方針が変わります。グループの所属が変わると、詳細リダイレクトでは別の場所が選ばれ得ます [[3]](#ch51-ref-3)。変化の検出と適用には、[2.4節](#ch51-logon-processing)のようにサインインが複数回かかることもあります。新部署の共有へアクセスできる前に旧共有を拒否すると、データを移動できません。逆に旧共有への権限を無期限に残すと、異動後のアクセス分離が崩れます。データ移行の期間と恒久的なアクセス権を分けて計画します。

さらに詳しく：[3.3 主コンピューターと移動プロファイル](#ch51-primary-computers)、[3.4 OneDrive Known Folder Move との違いと移行](#ch51-onedrive-kfm)

実機で確かめる：[4.6.1 リダイレクトの前のローカルの Documents](#ch51-screen-verify-45-05-a-section)、[4.6.2 削除時に新しい場所へ残す設定（既定）](#ch51-screen-verify-45-06-a-section)

<a id="ch51-offline-sync" name="ch51-offline-sync"></a>

### 2.7 Offline Files のキャッシュと同期

Offline Files はネットワーク共有のファイルを端末側へキャッシュし、接続がないときもそのローカルコピーを使えるようにします。リダイレクトされた場所のキャッシュを有効にすれば、モバイル利用者はオフラインでも作業できます（エクスプローラーのステータスバーに「State: Online」と表示される状態が、Offline Files がそのフォルダーを扱っている目印になります）。共有を自動ではオフライン用にしない設定もあります [[6]](#ch51-ref-6)。ただし、キャッシュにないファイルは、パスが見えていても、オフラインでは開けません。

ネットワーク切断中にクライアント側でキャッシュ上のファイルを編集し、同時にサーバー側でも同じファイルが別内容に更新された場合、疎通が回復した直後であっても Offline Files がオフライン状態（`Offline (not connected)` や `Offline (need to sync)`）にある間は、UNC パスを直接指定しても端末キャッシュ側の内容が返ります。その後、同期センターで同期が行われた時点で競合として検出され、解決操作が必要になります（実機の手順と画面は[4.7節](#ch51-observe-offline-sync)で確認します）。オフラインでの編集から同期と競合の解決に至る流れを[図51-8](#figure-51-folder-redirection-08)に示します。

<a id="figure-51-folder-redirection-08" name="figure-51-folder-redirection-08"></a>

![図51-8 オフライン編集から競合の解決まで](../images/51-folder-redirection-08.png)

**図51-8**　オフライン編集から競合の解決まで

[図51-8](#figure-51-folder-redirection-08)のとおり、切断中、再接続後、同期と解決という各局面で、端末キャッシュ・Offline Files の状態・サーバーの共有の内容がずれながら推移します。再接続直後もオフライン状態のままだと端末キャッシュ側が返り続け、同期を実行した時点で初めて競合が検出されて解決操作が必要になります。実際の状態変化は[4.7.1節](#ch51-screen-verify-45-07-d-section)〜[4.7.4節](#ch51-screen-verify-45-07-p-section)（[画面51-14a](#ch51-screen-verify-45-07-d)〜[画面51-14l](#ch51-screen-verify-45-07-r)）で確認します。

リダイレクトされたフォルダーに対する Offline Files は、Windows クライアントでは既定で有効、Windows Server では既定で無効です [[2]](#ch51-ref-2)（ポリシー「Allow or disallow use of the Offline Files feature」。[2.7.1節](#ch51-observe-offline-files)）。フォルダーごとの無効化、Always Offline、バックグラウンド同期 [[9]](#ch51-ref-9) などは追加の設定です。サーバーでは既定で無効なので、サーバー上のユーザーセッションや RDS 端末では、ノート PC と同じキャッシュ戦略を前提にできません。

Always Offline は、回線が速くても常にキャッシュ経由で作業し、バックグラウンドで同期する運用に用いられます。「Configure slow-link mode」（Computer Configuration の Network > Offline Files）で Latency を 1 ms にすると Online に戻らず、既定で 120分ごとにバックグラウンドで同期します（「Configure Background Sync」で変更できます）[[9]](#ch51-ref-9)。速い回線へ戻ったときも、サーバーの内容は最大でその間隔だけ遅れうるので、全変更が即座に同期したと考えず、同期状態、競合、エラーを観測します。低速リンクの判定は 2種類あり、役割が違います。GP の低速リンク（既定 500 kbps、[第42章](42-core-group-policy.md#ch42-processing-triggers-e537014)）は CSE を処理するかを決め、Offline Files の低速リンクのモード（未構成の遅延のしきい値は Windows 8・Server 2012 以降で 35 ms）は、ファイルの要求をキャッシュで処理するかを決めます [[10]](#ch51-ref-10)。

端末を紛失すると、共有サーバーを厳格に保護していても、キャッシュ済みのデータが端末に残ります。端末のディスク暗号化、ログオン保護、管理された消去、キャッシュの対象と量を設計します。多人数が使う端末で利用者データをキャッシュすることは、端末容量だけでなくプライバシーの問題にもなります。

キャッシュを初期化すれば不整合が解消する場合があるとしても、オフライン中に書き換えた未同期の変更は端末キャッシュにしか存在しないため、そのまま初期化すると唯一の変更データを失うおそれがあります。フォルダーリダイレクトが失敗したとき、最初にすることは、Offline Files キャッシュの全面削除ではなく、サーバー側・キャッシュ側・別端末側の内容の保全です。

さらに詳しく：[3.2 DFS とクラスターの制約](#ch51-dfs-clustering)、[3.5 設定値・既定値・上限の一覧](#ch51-values)

<a id="ch51-observe-offline-files" name="ch51-observe-offline-files"></a>

#### 2.7.1 クライアントとサーバーにおける Offline Files の既定状態の表示

Offline Files の既定状態は Windows クライアント端末（有効）と Windows Server のメンバーサーバー（無効）で異なります。Windows Management Instrumentation（WMI）の `Win32_OfflineFilesCache` クラスと `CscService`（Offline Files サービス）の状態は次のコマンドで表示できます。

```powershell
Get-CimInstance -Namespace root\cimv2 -ClassName Win32_OfflineFilesCache -ErrorAction SilentlyContinue | Format-List Enabled,Active,Location
Get-Service CscService -ErrorAction SilentlyContinue | Format-Table Name,Status,StartType -AutoSize
```

イベントビューアー（`eventvwr.msc`）では「アプリケーションとサービスログ」＞「Microsoft」＞「Windows」＞「OfflineFiles」＞「Operational」を開くと、オフラインへの切り替え（オンライン／オフライン切替）や同期結果の履歴を確認できます。

<a id="ch51-screen-verify-45-10-a" name="ch51-screen-verify-45-10-a"></a>

![画面51-5a クライアントで有効・稼働中の Offline Files と CscService](../images/captures/VERIFY-51-10-a.png)

**画面51-5a**　クライアントで有効・稼働中の Offline Files と CscService

<a id="ch51-screen-verify-45-10-b" name="ch51-screen-verify-45-10-b"></a>

![画面51-5b メンバーサーバーで無効・停止中の Offline Files と CscService](../images/captures/VERIFY-51-10-b.png)

**画面51-5b**　メンバーサーバーで無効・停止中の Offline Files と CscService

[画面51-5a](#ch51-screen-verify-45-10-a)のクライアント端末では `Enabled : True`・`Active : True`（キャッシュ配置先 `C:\WINDOWS\CSC`）で `CscService` も `Running / Automatic` となっているのに対し、[画面51-5b](#ch51-screen-verify-45-10-b)のメンバーサーバーでは `Enabled : False`・`Active : False` で `CscService` が `Stopped / Disabled` となっています [[2]](#ch51-ref-2)。オフラインファイルのオン／オフによる動作の違いをまとめます。

| Offline Files の状態 | `CscService` / `Win32_OfflineFilesCache` | ネットワーク切断時の動作 | 再接続時・運用上の注意 |
|---|---|---|---|
| オン（クライアント既定） | `Running / Automatic`、`Enabled: True`（`C:\WINDOWS\CSC`） | キャッシュ済みファイルはオフラインでも読み書き可能（[画面51-14a](#ch51-screen-verify-45-07-d)） | 疎通回復後も同期完了まではキャッシュを返し、両側更新時は同期センターに競合が出る |
| オフ（機能が無効。サーバー既定） | `Stopped / Disabled` | キャッシュが作られないため、ネットワーク切断中は共有上のファイルを開けない | 端末ディスクへ業務データのキャッシュコピーを残さない（RDS ホスト・共用端末向き） |
| 自動オフライン化の抑止（「Do not automatically make all redirected folders available offline」オン） | 機能は動作したまま | 自動ではキャッシュの対象にならない。利用者が指定したファイルや、共有側が自動キャッシュのファイルは端末に残り、キャッシュ済みのものは切断中も開ける | 端末へのキャッシュコピーを完全には防げない。サーバーが使えないときにファイルが必要な環境では有効にしない |

> [!NOTE]
> リダイレクト先の自動オフライン化だけをオフにして比べる場合は、試験用[組織単位](../GLOSSARY.md#term-ou)（OU）の GPO で「User Configuration > Policies > Administrative Templates > System > Folder Redirection > Do not automatically make all redirected folders available offline」を有効にして再サインインしてください。特定の既知フォルダーだけを対象にする場合は「Do not automatically make specific redirected folders available offline」を使います。確認後は「未構成」に戻してください。

実機で確かめる：[4.7.1 ネットワークを切断して sync-test.txt を v2 に書き換える](#ch51-screen-verify-45-07-d-section)、[4.7.2 ネットワークを切断して budget.txt を v2 に書き換える](#ch51-screen-verify-45-07-m-section)、[4.7.3 同期センターの Conflicts に並んだ競合](#ch51-screen-verify-45-07-t-section)、[4.7.4 クライアントで読んだ共有 Reports の内容](#ch51-screen-verify-45-07-p-section)

<a id="ch51-observations" name="ch51-observations"></a>

### 2.8 状態の確認に使う値とコマンド

フォルダーリダイレクトの適用状態や失敗原因を切り分ける際は、シェルが返すパス、レジストリ値、イベントログ、SMB セッションを組み合わせて確認します。主な値と確認手段は次のとおりです。

| 値・状態 | 意味 | 確認方法・コマンド | 関連する節 |
| --- | --- | --- | --- |
| Documents の Location | 既知フォルダーが実際に指しているローカルまたは共有のパス | Documents のプロパティ > Location、`[Environment]::GetFolderPath('MyDocuments')`（[画面51-8a](#ch51-screen-verify-45-01-b)） | [2.1節](#ch51-known-folders)、[4.2.1節](#ch51-screen-verify-45-01-b-section) |
| Folder Redirection CSE 登録 | `fdeploy.dll` とエントリーポイント `ProcessGroupPolicyEx` の登録状態 | `Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{25537ba6-77a8-11d2-9b6c-0000f8080861}'` | [2.2.1節](#ch51-observe-folder-redirection-cse) |
| `User Shell Folders` と `SyncForegroundPolicy` | 既知フォルダーの保存先パスと同期ログオン設定の有無 | `HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders`、`SyncForegroundPolicy` | [2.4.1節](#ch51-observe-user-shell-folders-paths) |
| イベント 510 | サインインの最適化により、処理が次のサインインまで延期された | Application ログの `Microsoft-Windows-Folder Redirection`（[画面51-10b](#ch51-screen-verify-45-03-h)） | [2.4節](#ch51-logon-processing)、[4.10節](#ch51-redirection-diagnostics) |
| イベント 501／502 | リダイレクトの適用成功（501）またはフォルダー作成・権限不足、またはドライブ文字のパスが見えないことによる失敗（502） | Application ログの `Microsoft-Windows-Folder Redirection`（[画面51-16c](#ch51-screen-verify-45-09-d)） | [2.5節](#ch51-share-ntfs-permissions)、[4.10節](#ch51-redirection-diagnostics) |
| イベント 512／514 | 適用終了時にローカルへ戻ったか（512）、場所を維持したか（514）を区別する | Application ログの `Microsoft-Windows-Folder Redirection`（[4.6.2節](#ch51-screen-verify-45-06-a-section)） | [2.6節](#ch51-move-and-removal)、[4.10節](#ch51-redirection-diagnostics) |
| Folder Redirection の操作ログ | Application ログとは別の専用ログ。Windows 11 Enterprise（ビルド 26300）では `Microsoft-Windows-Folder Redirection/Operational` が有効（`IsEnabled = True`）で、プロバイダー `Microsoft-Windows-Folder Redirection` の出力先として Application とこのログの 2つが登録されている。この章で扱うイベント（Application ログ）と、このログの内容との対応は示していない | `Get-WinEvent -ListLog *Folder*`、`Get-WinEvent -ListProvider *Folder*Redirection*` | [4.10節](#ch51-redirection-diagnostics) |
| Offline Files と `CscService` | キャッシュの有効状態とオフライン時の応答元 | `Win32_OfflineFilesCache`、`Get-Service CscService`、同期センター | [2.7.1節](#ch51-observe-offline-files)、[4.7節](#ch51-observe-offline-sync) |

<a id="ch51-details" name="ch51-details"></a>

## 3. 詳細：フォルダーリダイレクトを支える内部の構造と動作

<a id="ch51-folder-path-api" name="ch51-folder-path-api"></a>

### 3.1 アプリケーションがパスを知る方法とパスの展開

前提：[2.1 フォルダーの場所を変える仕組み](#ch51-known-folders)、[2.3 基本と詳細の設定、対象のフォルダー](#ch51-target-selection)

フォルダーリダイレクトは、アプリケーションが既知フォルダーの場所を Windows に問い合わせることを前提にしています。問い合わせに使う API、パスに書ける環境変数、ドライブ文字には、それぞれ制約があります。

Windows Vista 以降では、標準のフォルダーを Known Folder ID（KNOWNFOLDERID の GUID）で識別し、アプリケーションは `SHGetKnownFolderPath` で現在のパスを取得できます。`SHGetFolderPath` と定数識別子一覧（CSIDL）は非推奨です [[13]](#ch51-ref-13)。Documents の FOLDERID_Documents には、以前の CSIDL_MYDOCUMENTS と CSIDL_PERSONAL が対応します [[14]](#ch51-ref-14)。`User Shell Folders` にある値 `Personal` も Documents の場所を表します。既知フォルダー API に問い合わせるアプリケーションはリダイレクト先を受け取りますが、ユーザープロファイルから固定の文字列でパスを組み立てるアプリケーションはリダイレクトに追従しません（[3.1.1節](#ch51-observe-knownfolder-api)）。パス取得方法による追従可否の違いを[図51-9](#figure-51-folder-redirection-14)で比較します。

<a id="figure-51-folder-redirection-14" name="figure-51-folder-redirection-14"></a>

![図51-9 アプリがパスを得る2つの方法](../images/51-folder-redirection-14.png)

**図51-9**　アプリがパスを得る2つの方法

[図51-9](#figure-51-folder-redirection-14)で比べると、既知フォルダーの API でシェルへ問い合わせるアプリケーションはシェルが返す現在の位置、すなわちリダイレクト先を正しく参照します。これに対し、ユーザープロファイルのパスから固定文字列でパスを組み立てるアプリケーションはリダイレクト先を認識できず、ローカルの Documents を使い続けます。

パスに使う環境変数は、サインインの早い段階ではまだ定義されていないことがあります。[画面51-9d](#ch51-screen-verify-45-02-f)の `%USERNAME%` は、利用者ごとにパスを分けるための例です[[6]](#ch51-ref-6)。変数を使う場合は、管理画面に入力できたことだけで判断せず、対象端末でポリシーを適用し、利用者のフォルダーがどのパスに展開されたかを確かめます（[画面51-9b](#ch51-screen-verify-45-02-c)）。

ログオンスクリプトで後から作るドライブ文字は、リダイレクトの処理時点にはまだ存在しません。ログオンスクリプトのドライブを指定するとリダイレクトは失敗します [[3]](#ch51-ref-3)。サインイン完了後にユーザーがそのドライブを開けることは、CSE が早い段階で同じパスへアクセスできた証拠にはなりません。安定した完全な UNC で構成し、無線や VPN のネットワーク準備も処理時点と一致させます（[第48章](48-scripts.md#ch48-script-timing)）。

利用者が管理者の場合、ホームドライブ（例：`H:`）のように割り当て済みのドライブ文字で `H:\Documents` と指定すると、リダイレクトがイベント 502 で失敗するとされています。このときのメッセージは、権限不足ではなく「The system cannot find the path specified.」（パスが見つからない）です。管理者がサインインすると、ローカル セキュリティ機関（[LSA](../GLOSSARY.md#term-lsa)）は管理者の権限を除いた標準のトークンと管理者のトークンを別々のログオンセッションで作ります。ドライブは標準のトークンで割り当てられる一方、ポリシーは管理者のトークンで処理されるので、そのドライブが見えません。ホームドライブへ向けたいときは、ドライブ文字ではなく UNC パスか「Redirect to the user's home directory」を使います。この動作を記述した資料の対象は Windows 7 Service Pack 1 で、標準のトークンと管理者のトークンが分かれる構成で当てはまります [[21]](#ch51-ref-21)。

アプリケーションがパスをプロセスの開始時に保存している場合、設定を変えた後も、既存のプロセスは古い場所を使い続けることがあります。GPO が適用されたか、シェルが新しい場所を返しているか、アプリケーションが古い値を持ったままでないかを、それぞれ確認してください。更新直後に1つのアプリケーションだけが古い位置へ書く場合は、共有の複製障害とは限りません。

<a id="ch51-observe-knownfolder-api" name="ch51-observe-knownfolder-api"></a>

#### 3.1.1 既知フォルダー API と固定文字列結合の取得結果の表示

`[Environment]::GetFolderPath`（既知フォルダー API 経由）と `$env:USERPROFILE` への固定文字列結合は、リダイレクト未適用時は同じパスを返しますが、適用後に結果が分かれます（[2.3節](#ch51-target-selection)）。現在のセッションで両者が返す値は次のコマンドで表示できます。

```powershell
[pscustomobject]@{
    KnownFolder_MyDocuments   = [Environment]::GetFolderPath('MyDocuments')
    KnownFolder_Desktop       = [Environment]::GetFolderPath('Desktop')
    Fixed_UserProfile_Docs    = Join-Path $env:USERPROFILE 'Documents'
    Fixed_UserProfile_Desktop = Join-Path $env:USERPROFILE 'Desktop'
} | Format-List
```

<a id="ch51-screen-verify-45-12" name="ch51-screen-verify-45-12"></a>

![画面51-6 Environment.GetFolderPath による取得結果と USERPROFILE 固定結合の比較](../images/captures/VERIFY-51-12.png)

**画面51-6**　Environment.GetFolderPath による取得結果と USERPROFILE 固定結合の比較

[画面51-6](#ch51-screen-verify-45-12)のリダイレクト未適用状態では、`KnownFolder_*` と `Fixed_UserProfile_*` の双方が同じ `C:\Users\<利用者名>\Documents`（および `Desktop`）を返しています。しかしフォルダーリダイレクト適用後は、`KnownFolder_MyDocuments` が `\\srv01\Folders$\<利用者名>\Documents` に切り替わる一方（[4.2.1節](#ch51-screen-verify-45-01-b-section)）、`$env:USERPROFILE` に固定文字列を連結する実装はローカルパスを返し続けるため、未適用時のテストでは気づけなかった保存先の乖離がリダイレクト適用後に表面化します [[13]](#ch51-ref-13)。

実機で確かめる：[4.2.1 Documents のプロパティの Location タブ](#ch51-screen-verify-45-01-b-section)

<a id="ch51-dfs-clustering" name="ch51-dfs-clustering"></a>

### 3.2 DFS とクラスターの制約

前提：[2.5 共有 ACL と NTFS ACL をどう組み合わせるか](#ch51-share-ntfs-permissions)、[2.7 Offline Files のキャッシュと同期](#ch51-offline-sync)

Offline Files は端末の側にもう1つのコピーを持ちます。共有の側を冗長にしようとすると、サーバーの側にもコピーができ、競合の起きる場所が増えます。

DFS Namespaces は安定した論理パスを提供できますが、複数ターゲットのユーザーデータを自動で強整合にするわけではありません。DFS 名前空間のリンクを使う場合はアクティブなターゲットを 1つに絞り、分散ファイルシステム複製（[DFSR](../GLOSSARY.md#term-dfsr)）でデータを複製する場合も利用者がアクセスできるサーバーは元の 1台だけに限定します [[2]](#ch51-ref-2)。食い違う編集を防ぐためです（[第13章](13-sysvol-dfsr.md#ch13-replication-limits)）。

食い違う編集が起きるのは、DFSR が分散ロックや文書のマージを提供しないからです。各サーバーは自分のロックしか知らず、競合は最後に書いたほうが勝ち、負けたコピーは ConflictAndDeleted へ退避されます [[12]](#ch51-ref-12)（[第13章](13-sysvol-dfsr.md#ch13-file-replication-flow-5736985)）。また、サポートポリシー [[11]](#ch51-ref-11) では、利用者のデータを DFSR で複製し、名前空間のフォルダーに複数のターゲットを置く構成は非サポートです。複製が遅れて最新でないことがある、トランザクションではない、優先するサーバーが使えるときでも一時的な乱れで別のターゲットへ切り替わることがある、というのがその理由です。Offline Files はさらに端末側のオフラインコピーを持つため、複数ターゲットの切り替えを安易に使うと、共有側とキャッシュ側の両方で競合を作ります。ターゲットを 1つに絞った場合と複数にした場合の挙動の違いを[図51-10](#figure-51-folder-redirection-09)で比較します。

<a id="figure-51-folder-redirection-09" name="figure-51-folder-redirection-09"></a>

![図51-10 DFS のターゲットが1つの場合と複数の場合](../images/51-folder-redirection-09.png)

**図51-10**　DFS のターゲットが1つの場合と複数の場合

[図51-10](#figure-51-folder-redirection-09)では、アクティブなターゲットを 1台に固定した場合と複数を有効にした場合の違いを対比しています。ターゲットを 1台に固定していれば利用者が書き込む先は常に 1台のサーバーに限られ、DFSR の複製先は利用者の書き込み先になりません。一方、複数のターゲットを有効にすると、サーバー間の DFSR 複製と端末側のキャッシュ同期の両方で競合が発生し得ます。

名前空間の冗長化とデータターゲットの冗長化は別です。名前空間サーバーを複数用意しても、同じ 1台のデータターゲットへ案内する構成なら、データが複数の場所で同時に編集されることはありません。高可用性が必要なら、同じ共有データを提供するクラスター構成などと、Offline Files との互換性を検討します。

クラスター共有の Continuous Availability（フェールオーバーの間も SMB の接続を保つ機能）は、一般的な業務ファイルの可用性には有用でも、Folder Redirection と Offline Files を使う共有では無効にします [[2]](#ch51-ref-2)。接続を失ってから Offline Files がオフラインへ切り替わるまでに 3〜6分かかり、Always Offline を使っていない利用者をその間待たせるためです。

<a id="ch51-primary-computers" name="ch51-primary-computers"></a>

### 3.3 主コンピューターと移動プロファイル

前提：[2.4 ログオン時に何が起きるか](#ch51-logon-processing)、[2.6 データの移動とポリシーの削除](#ch51-move-and-removal)

主コンピューター機能は、ユーザーの `msDS-PrimaryComputer` 属性（識別名（[DN](../GLOSSARY.md#term-dn)）の多値属性。コンピューター側にはバックリンク `msDS-IsPrimaryComputerFor` が現れます [[17]](#ch51-ref-17)）と、[管理用テンプレート](../GLOSSARY.md#term-admx-adml)の「Redirect folders on primary computers only」ポリシーの 2つを組み合わせて動作します [[1]](#ch51-ref-1)[[5]](#ch51-ref-5)。このポリシーは Computer Configuration と User Configuration の両方にあり、それぞれ `HKLM` と `HKCU` の `SOFTWARE\Policies\Microsoft\Windows\System\Fdeploy` 配下の値 `PrimaryComputerEnabledFR` に保存されます（両方を有効にした場合はコンピューター側の構成が優先されます [[18]](#ch51-ref-18)。実機の確認は[4.8.1節](#ch51-screen-verify-45-08-b-section)と[3.3.1節](#ch51-observe-primary-computer-attr)）。属性を設定しただけではポリシーが未構成のままなので、すべてのコンピューターでリダイレクトされ、ポリシーを有効にして初めて主コンピューターだけに限定されます [[5]](#ch51-ref-5)。

サインイン時、Windows は関連するポリシーを調べて属性を使うかを決め、[スキーマ](../GLOSSARY.md#term-schema)が対応しているかを確かめます [[1]](#ch51-ref-1)。対象端末がそのユーザーの主コンピューターなら、リダイレクトと移動プロファイルを用います。そうでなければ、ローカルプロファイルを読み込み（なければ作り）、以前の GPO で設定された削除時の動作に従って、以前のリダイレクトを外します。この削除時の動作は、ローカルの Folder Redirection の設定に保存されています [[1]](#ch51-ref-1)（[2.6節](#ch51-move-and-removal)）。主コンピューター機能は、主コンピューター以外の端末にデータが残らないことを保証するものではありません。以前のキャッシュやローカルファイルが残る場合も想定します。AD DS の属性とポリシーを組み合わせた判定の流れを[図51-11](#figure-51-folder-redirection-10)に示します。

<a id="figure-51-folder-redirection-10" name="figure-51-folder-redirection-10"></a>

![図51-11 主コンピューターの判定](../images/51-folder-redirection-10.png)

**図51-11**　主コンピューターの判定

[図51-11](#figure-51-folder-redirection-10)のとおり、AD DS で利用者の `msDS-PrimaryComputer` が対象コンピューターの DN を指し、コンピューター側の `msDS-IsPrimaryComputerFor` がそのバックリンクとして対になります。サインイン時はまず「主コンピューターのみにリダイレクトする」ポリシーが有効かどうかが評価されるため、属性だけを設定してポリシーを有効にしていない場合は主コンピューター判定が働かず、どのコンピューターでもリダイレクトが適用されます。

この機能には、共有の会議室の端末などへ機密データが広がることを抑えられる利点があります。一時的なサインイン先にデータを残さず、主コンピューター以外の端末での最初のサインインも速くなります [[1]](#ch51-ref-1)。一方で、主コンピューターの指定を誤ると、データの見え方が大きく変わります。属性の更新、GPO の適用、旧場所、削除方針、端末の既存プロファイルを一緒に確認します。主コンピューターに指定しなかったために、ローカルの空の Desktop が見えても、共有上のデータが消えたとは限りません。主コンピューターのポリシーは、Folder Redirection の GPO を有効にする前に設定します。GPO を有効にした後では、主コンピューター以外の端末へデータがコピーされるのを防げません [[5]](#ch51-ref-5)。また、主コンピューターのポリシーを有効にする前にリダイレクトされていたフォルダーは、削除時の設定が「Redirect the folder back to the local userprofile location when policy is removed.」でなければ、リダイレクトされたまま残ります [[5]](#ch51-ref-5)。

<a id="ch51-observe-primary-computer-attr" name="ch51-observe-primary-computer-attr"></a>

#### 3.3.1 msDS-PrimaryComputer スキーマ定義と PrimaryComputerEnabledFR の表示

主コンピューター判定の基盤となる `msDS-PrimaryComputer` 属性のスキーマ定義と、`SOFTWARE\Policies\Microsoft\Windows\System\Fdeploy`（HKLM および HKCU）配下の `PrimaryComputerEnabledFR` の値は、次のコマンドで表示できます。

```powershell
Import-Module ActiveDirectory
Get-ADObject -SearchBase (Get-ADRootDSE).schemaNamingContext -LDAPFilter '(lDAPDisplayName=msDS-PrimaryComputer)' `
    -Properties lDAPDisplayName,attributeID,isSingleValued,linkID |
    Format-List Name,lDAPDisplayName,attributeID,isSingleValued,linkID

@('HKLM:\SOFTWARE\Policies\Microsoft\Windows\System\Fdeploy','HKCU:\Software\Policies\Microsoft\Windows\System\Fdeploy') |
    ForEach-Object {
        $p = Get-ItemProperty $_ -ErrorAction SilentlyContinue
        [pscustomobject]@{
            Key = $_
            PrimaryComputerEnabledFR = if ($null -ne $p.PrimaryComputerEnabledFR) { $p.PrimaryComputerEnabledFR } else { '(not configured)' }
        }
    } | Format-Table -AutoSize
```

<a id="ch51-screen-verify-45-13" name="ch51-screen-verify-45-13"></a>

![画面51-7 スキーマ上の msDS-PrimaryComputer 定義と Fdeploy キーの PrimaryComputerEnabledFR 設定](../images/captures/VERIFY-51-13.png)

**画面51-7**　スキーマ上の msDS-PrimaryComputer 定義と Fdeploy キーの PrimaryComputerEnabledFR 設定

[画面51-7](#ch51-screen-verify-45-13)のスキーマ定義の出力では、`Name` が `ms-DS-Primary-Computer`、`lDAPDisplayName` が `msDS-PrimaryComputer`、`isSingleValued : False`（複数端末の指定が可能）、`linkID : 2186`（偶数＝順方向リンク属性であり、`linkID : 2187` の `msDS-IsPrimaryComputerFor` と対をなします）であることが確認できます。続くレジストリの出力では、`HKLM` と `HKCU` の `SOFTWARE\Policies\Microsoft\Windows\System\Fdeploy` キーの双方で `PrimaryComputerEnabledFR` が `(not configured)` となっています。このポリシーにはコンピューター構成（HKLM）とユーザー構成（HKCU）の両方があり、両方を有効にしたときはコンピューター構成が優先されるため [[18]](#ch51-ref-18)、トラブルシューティング時は両方のハイブの `Fdeploy` キーを確認します。

実機で確かめる：[4.8.1 ユーザーの主コンピューターの指定とコンピューター側のバックリンク](#ch51-screen-verify-45-08-b-section)

<a id="ch51-onedrive-kfm" name="ch51-onedrive-kfm"></a>

### 3.4 OneDrive Known Folder Move との違いと移行

前提：[2.1 フォルダーの場所を変える仕組み](#ch51-known-folders)、[2.6 データの移動とポリシーの削除](#ch51-move-and-removal)

ここまでの仕組みは、社内のファイルサーバーへの保存を前提にしています。Microsoft 365 の環境では、既知フォルダーを OneDrive へ移す別の仕組みがあります。

OneDrive の KFM は、対応する Windows の既知フォルダーを OneDrive の管理された場所へ移し、OneDrive 同期アプリを用いてクラウドへ同期します。対象となるのは Desktop、Documents、Pictures、および Pictures に関連する Screenshots や Camera Roll などです [[4]](#ch51-ref-4)。Windows の Folder Redirection が扱うすべてのフォルダーを、同じように KFM へ移せるわけではありません。

特に Music と Videos は KFM ポリシーの対象外であり、従来の Windows のフォルダーリダイレクトを継続して利用できます [[4]](#ch51-ref-4)。OneDrive の同期対象を拡大するために Windows の Folder Redirection を使うこともサポートされません。OneDrive KFM の対象フォルダー（Desktop、Documents、Pictures、Screenshots、Camera Roll [[4]](#ch51-ref-4)）に Windows フォルダーリダイレクトの `AppData/Roaming` [[6]](#ch51-ref-6) は含まれないため、AppData をネットワーク上に置く用途を KFM で置き換えることはできません。

KFM の保存先は OneDrive のローカル同期ルートとクラウドサービスです。SMB 共有と Offline Files のキャッシュがそのまま OneDrive へ接続されるモデルではありません。Microsoft 365 のユーザー、テナント、OneDrive 容量、同期アプリ、Files On-Demand、ネットワーク接続、データ保護方針を別に設計します。

既に Documents、Pictures、Desktop を OneDrive 以外へ GPO でリダイレクトしている場合、KFM の GPO を重ねるだけでは移行できません。ネットワーク共有から移行する場合は、次の順序で進めます [[4]](#ch51-ref-4)。まず Migration Manager などで共有の内容を、ユーザーの OneDrive の既存の Documents、Pictures、Desktop へコピーします（Migration Manager がフォルダーを作る場合は「Preserve file share permissions」を選びません）。次に Folder Redirection の GPO を無効にして、内容は共有に残します。最後に KFM を有効にすると、コピー済みのフォルダーとまとめられます。この移行手順の順序を[図51-12](#figure-51-folder-redirection-11)に示します。

<a id="figure-51-folder-redirection-11" name="figure-51-folder-redirection-11"></a>

![図51-12 共有から OneDrive の KFM へ移す順序](../images/51-folder-redirection-11.png)

**図51-12**　共有から OneDrive の KFM へ移す順序

[図51-12](#figure-51-folder-redirection-11)が表す順序で、共有から OneDrive へのコピー、Folder Redirection GPO の無効化、OneDrive KFM の有効化を順に実施します。前の段階が完了したことを確かめてから次の工程に移ってください。

旧共有から OneDrive へのコピーは、移行ツールで先に行う別工程です。「共有に残す」を選んでも、内容は OneDrive へ自動ではコピーされません。[画面51-13a](#ch51-screen-verify-45-06-a)の「残す」設定も、Folder Redirection の方針を外しても Documents を共有に置いたままにするだけで、OneDrive へは何もコピーしません。コピー後から切り替えまでに利用者が旧共有を編集した場合の最終差分、端末の未同期変更、フォルダーの統合、同名ファイル、テナントの確認を移行計画に含めます。

別の組織の OneDrive へ既に向いているフォルダーを自組織へ向けると、新しいフォルダーができ、空の Desktop などが見える場合があります。データは別テナントに残っていることがあり、利用者が手で移すなど、適切な移行が必要になります。そのため、先に別の組織へのリダイレクトを外してから自組織向けの設定へ切り替えます [[4]](#ch51-ref-4)。ユーザーのサインイン先とフォルダーの所在を確認せず、単にポリシーを再適用しても内容は揃いません。

<a id="ch51-values" name="ch51-values"></a>

### 3.5 設定値・既定値・上限の一覧

前提：[2.4 ログオン時に何が起きるか](#ch51-logon-processing)、[2.6 データの移動とポリシーの削除](#ch51-move-and-removal)、[2.7 Offline Files のキャッシュと同期](#ch51-offline-sync)、[3.2 DFS とクラスターの制約](#ch51-dfs-clustering)、[3.3 主コンピューターと移動プロファイル](#ch51-primary-computers)

本章で扱う主な識別子、ポリシー既定値、しきい値、タイマー、イベント ID を次の表にまとめます。[[2]](#ch51-ref-2)[[5]](#ch51-ref-5)[[6]](#ch51-ref-6)[[7]](#ch51-ref-7)[[9]](#ch51-ref-9)[[10]](#ch51-ref-10)[[18]](#ch51-ref-18)

| 項目 | 保存先・識別子 | 既定値・仕様 | 説明節 | 実機で確かめる節 |
| --- | --- | --- | --- | --- |
| Folder Redirection CSE | `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\GPExtensions\{25537ba6-77a8-11d2-9b6c-0000f8080861}` | `DllName = fdeploy.dll`、`ProcessGroupPolicyEx` | [2.2節](#ch51-components) | [2.2.1節](#ch51-observe-folder-redirection-cse) |
| リダイレクト対象の既知フォルダー（13種）と対応クライアント | GPMC の `User Configuration > Policies > Windows Settings > Folder Redirection` | 対象 13種：`AppData (Roaming)`・`Contacts`・`Desktop`・`Documents`・`Downloads`・`Favorites`・`Links`・`Music`・`Pictures`・`Saved Games`・`Searches`・`Start Menu`・`Videos` [[6]](#ch51-ref-6)。クライアントはドメイン参加の x64／x86 端末（ARM 非サポート）[[2]](#ch51-ref-2) | [2.1節](#ch51-known-folders)、[2.3節](#ch51-target-selection) | [4.3.1節](#ch51-screen-verify-45-02-b-section) |
| 変更の適用に要するサインイン回数 | `SyncForegroundPolicy`（`HKLM\SOFTWARE\Policies\Microsoft\Windows NT\CurrentVersion\Winlogon`） | GPO のリンク後、クライアント既定（非同期）では 2回（グループ所属追加を伴う詳細リダイレクトでは 3回の例あり。例外は 2.4節）。`SyncForegroundPolicy = 1` で 1回 | [2.4節](#ch51-logon-processing) | [4.4.1節](#ch51-screen-verify-45-03-g-section)、[2.4.1節](#ch51-observe-user-shell-folders-paths) |
| 排他的アクセスと既存内容の移動 | GPO の Settings タブ（`Grant the user exclusive rights`・`Move the contents`） | いずれも既定でオン | [2.5節](#ch51-share-ntfs-permissions)、[2.6節](#ch51-move-and-removal) | [4.5.1節](#ch51-screen-verify-45-04-a-section)、[4.6.1節](#ch51-screen-verify-45-05-a-section) |
| ポリシー削除時の動作 | GPO の Settings タブ（`Policy Removal`） | 既定は `Leave the folder in the new location when policy is removed`（共有に残す）。ローカルへ戻す設定でも共有側のデータは削除しない | [2.6節](#ch51-move-and-removal) | [4.6.2節](#ch51-screen-verify-45-06-a-section) |
| 主コンピューター限定ポリシー | `HKLM` / `HKCU` の `SOFTWARE\Policies\Microsoft\Windows\System\Fdeploy` の `PrimaryComputerEnabledFR` | 未構成・`0`：全コンピューターでリダイレクト。`1`：`msDS-PrimaryComputer` に一致する端末のみ（両方有効時は HKLM が優先） | [3.3節](#ch51-primary-computers) | [4.8.1節](#ch51-screen-verify-45-08-b-section)、[3.3.1節](#ch51-observe-primary-computer-attr) |
| Offline Files の既定状態 | `CscService` / `Win32_OfflineFilesCache`（`%SystemRoot%\CSC`） | Windows クライアントは既定で有効（`Automatic`）、Windows Server は既定で無効（`Disabled`） | [2.7節](#ch51-offline-sync) | [2.7.1節](#ch51-observe-offline-files) |
| 低速リンク検出しきい値（2種類） | Group Policy 低速リンク／Offline Files 低速リンクモード | GP 側：既定 500 kbps（CSE 実行可否）。Offline Files 側：既定遅延 35 ms（キャッシュ処理への切替） | [2.7節](#ch51-offline-sync) | [4.7.1節](#ch51-screen-verify-45-07-d-section) |
| Always Offline とバックグラウンド同期 | `Configure slow-link mode` / `Configure Background Sync` | Latency = `1` ms で常時オフライン動作。バックグラウンド同期の既定間隔は 120分 | [2.7節](#ch51-offline-sync) | [4.7.1節](#ch51-screen-verify-45-07-d-section) |
| クラスター共有の Continuous Availability 切替時間 | SMB Continuous Availability | 接続断から Offline Files がオフラインへ切り替わるまで 3〜6分かかるため、Folder Redirection 共有では無効化を推奨 | [3.2節](#ch51-dfs-clustering) | — |
| 既知フォルダーパスのレジストリ格納先 | `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders`（`Personal`・`Desktop`・`{374DE290-...}` など） | 未適用時は `%USERPROFILE%\Documents` などのローカルパス、適用後は共有の UNC パスを保持 | [3.1節](#ch51-folder-path-api) | [2.4.1節](#ch51-observe-user-shell-folders-paths) |
| 利用者による場所の変更の禁止 | `Prohibit User from manually redirecting Profile Folders`（`HKCU\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer` の `DisablePersonalDirChange`） | 未構成：利用者が Location タブで場所を変更できる。有効：Target の欄に新しい場所を入力できない [[20]](#ch51-ref-20) | [2.3節](#ch51-target-selection) | — |
| 共有のアクセスベースの列挙（ABE） | SMB 共有の `FolderEnumerationMode` | 既定：`Unrestricted`（権限のない他者フォルダー名も一覧表示）。`AccessBased` で権限のないフォルダーを非表示化（NTFS ACL の代替にはならない） | [2.5節](#ch51-share-ntfs-permissions) | [2.5.1節](#ch51-observe-smb-folder-enumeration-mode) |
| サーバー移行時のキャッシュ最適化移動／自動オフライン抑止 | `Enable optimized move of contents in Offline Files cache on Folder Redirection server path change`／`Do not automatically make all redirected folders available offline` | いずれも既定は未構成（無効）。最適化移動を有効化し `Robocopy /B ... /Copyall /MIR /EFSRAW` などで事前移行するとキャッシュ再転送を省略可能 | [2.6節](#ch51-move-and-removal)、[2.7節](#ch51-offline-sync) | [2.7.1節](#ch51-observe-offline-files)、[4.8.1節](#ch51-screen-verify-45-08-b-section) |
| Folder Redirection 主なイベント ID | `Application` ログ（`Microsoft-Windows-Folder Redirection`） | `501`（適用成功）・`502`（適用失敗 [[19]](#ch51-ref-19)）・`510`（サインインの最適化により次回へ延期）・`512`（削除に伴いローカルへ復帰）・`514`（削除に伴い場所を維持） | [2.4節](#ch51-logon-processing)、[2.6節](#ch51-move-and-removal) | [4.4.1節](#ch51-screen-verify-45-03-g-section)、[4.6.2節](#ch51-screen-verify-45-06-a-section)、[4.10節](#ch51-redirection-diagnostics) |

<a id="ch51-hands-on" name="ch51-hands-on"></a>

## 4. 実機で確かめる：フォルダーリダイレクトの動作と設定による違い

<a id="ch51-ho-tools" name="ch51-ho-tools"></a>

### 4.1 道具、権限、状態を変える操作の注意

確認に使う主な道具は、GPMC（`gpmc.msc`）、同期センター、`icacls`、PowerShell の ActiveDirectory・GroupPolicy・SmbShare・NetAdapter モジュールです。フォルダーリダイレクト GPO の設定や `msDS-PrimaryComputer` 属性の編集には Domain Admins 相当の権限、ファイルサーバー（`srv01`）での共有・NTFS ACL 作成には `srv01` の管理者権限、端末でのネットワークアダプター操作にはローカル Administrators 権限が必要です。本章では、試験用ユーザー `AD\user01`、詳細リダイレクトの対象セキュリティグループ `AD\FR-Users`、主コンピューター属性の試験に使う `sales01`・`WS-SALES01` を例にします。複数の機能にまたがる症状は、[第70章](70-troubleshooting-diagnostics.md#ch70-layered-triage)の層別切り分けから確認できます。

試験用オブジェクトを作成して確認する手順では、次のオブジェクトを使い、各節の末尾で片付けます。

| 試験用オブジェクト | 種類 | 作成・使用する節 | 片付ける節・方法 |
|---|---|---|---|
| `Folders$`（`C:\Shares\Folders`）、`Reports`（`C:\Data\Reports`） | リダイレクト先および比較用 SMB 共有 | 本節で準備し、[4.2節](#ch51-observe-known-folders)〜[4.10節](#ch51-redirection-diagnostics)で使用 | 本節の最終片付けコマンドで共有とフォルダーを削除 |
| `OU=FolderRedirection,OU=Tests,DC=ad,DC=example,DC=com` | 試験用 [OU](../GLOSSARY.md#term-ou)（利用者 `user01` を置き、フォルダーリダイレクト GPO をリンクする） | 本節で準備し、[4.4節](#ch51-observe-logon-processing)〜[4.10節](#ch51-redirection-diagnostics)で使用（[4.8.1節](#ch51-screen-verify-45-08-b-section)だけを実行する場合は、その節で未作成のときだけ作成） | 本節の最終片付けコマンドで中身ごと削除（親の `OU=Tests` は、本節で作ったときだけ、空であることを確かめてから削除。[4.8.1節](#ch51-screen-verify-45-08-b-section)で作成した場合は、その節の末尾で削除） |
| `user01` | 試験用ユーザー（クライアント端末へ対話型でサインインする利用者） | 本節で準備し、[4.2節](#ch51-observe-known-folders)〜[4.10節](#ch51-redirection-diagnostics)で使用 | 本節の最終片付けコマンドで OU ごと削除 |
| `FR-Users` | 詳細リダイレクトの対象と、共有・NTFS の許可に使う試験用のセキュリティグループ | 本節で準備し、[4.3節](#ch51-observe-target-selection)〜[4.5節](#ch51-observe-share-ntfs-permissions)で使用 | 本節の最終片付けコマンドで OU ごと削除 |
| `sales01`、`WS-SALES01` | ユーザー／コンピューター | [4.8.1節](#ch51-screen-verify-45-08-b-section) | [4.8.1節](#ch51-screen-verify-45-08-b-section)末尾で属性解除・削除 |
| `bad-root` | 検証用サブフォルダー | [4.5.1節](#ch51-screen-verify-45-04-a-section) | [4.5.1節](#ch51-screen-verify-45-04-a-section)完了後に `Remove-Item -Recurse -Force` で削除 |
| `sync-test.txt`、`budget.txt` | 検証用テキストファイル | [4.7.1節](#ch51-screen-verify-45-07-d-section)〜[4.7.4節](#ch51-screen-verify-45-07-p-section) | 競合解決後に削除 |

第4部の手順を始める前に、ドメインコントローラーで試験用 OU、利用者 `user01`、対象グループ `FR-Users` を作成し、続いてファイルサーバー（`srv01`）でリダイレクト先共有 `Folders$`（[2.5節](#ch51-share-ntfs-permissions)の NTFS ACL）と Offline Files 比較用共有 `Reports` を準備してください。`user01` はクライアント端末へ対話型でサインインするので、パスワードは画面に表示せずに入力します。すべての確認と GPO 解除を終えたら、末尾の片付けコマンドで共有、フォルダー、試験用 OU を削除してください。

```powershell
# ドメイン コントローラー（dc01）：試験用 OU、利用者 user01、対象グループ FR-Users を作成する（未作成の場合のみ）
$domainDn = (Get-ADRootDSE).defaultNamingContext
$testsOu  = "OU=Tests,$domainDn"
$testOu   = "OU=FolderRedirection,$testsOu"
$stateFile = "$env:TEMP\fr-handson-state.xml"
$createdTestsOu = $false
if (-not (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$testsOu'")) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $domainDn -ProtectedFromAccidentalDeletion $false
    $createdTestsOu = $true
}
# PowerShell を開き直しても片付けで判断できるように、OU=Tests を作ったかどうかをファイルに残す
if (-not (Test-Path $stateFile)) { @{ CreatedTestsOu = $createdTestsOu } | Export-Clixml $stateFile }
if (-not (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$testOu'")) {
    New-ADOrganizationalUnit -Name 'FolderRedirection' -Path $testsOu -ProtectedFromAccidentalDeletion $false
}
if (-not (Get-ADGroup -Filter "SamAccountName -eq 'FR-Users'")) {
    New-ADGroup -Name 'FR-Users' -SamAccountName 'FR-Users' -GroupScope Global -GroupCategory Security -Path $testOu
}
if (-not (Get-ADUser -Filter "SamAccountName -eq 'user01'")) {
    $pw = Read-Host -AsSecureString 'user01 の初期パスワード（英大文字・小文字・数字・記号を含む値）'
    New-ADUser -Name 'user01' -SamAccountName 'user01' -UserPrincipalName 'user01@ad.example.com' `
        -Path $testOu -AccountPassword $pw -Enabled $true
}
```

```powershell
# ファイル サーバー（srv01）：リダイレクト先共有 Folders$（2.5節のNTFS ACL）と Offline Files 比較用共有 Reports の準備
New-Item -ItemType Directory -Path 'C:\Shares\Folders','C:\Data\Reports' -Force | Out-Null
icacls 'C:\Shares\Folders' /inheritance:r
icacls 'C:\Shares\Folders' /grant:r 'NT AUTHORITY\SYSTEM:(OI)(CI)(F)' 'BUILTIN\Administrators:(F)' 'CREATOR OWNER:(OI)(CI)(IO)(F)' 'AD\FR-Users:(Rc,RD,AD,REA,X,RA)'
New-SmbShare -Name 'Folders$' -Path 'C:\Shares\Folders' -FullAccess 'AD\FR-Users','BUILTIN\Administrators' -FolderEnumerationMode AccessBased
New-SmbShare -Name 'Reports' -Path 'C:\Data\Reports' -ChangeAccess 'AD\FR-Users' -FullAccess 'BUILTIN\Administrators'
```

第4部のすべての確認と GPO 解除を終えたら、次のコマンドで片付けます。

```powershell
# ファイル サーバー（srv01）：共有とフォルダーを削除する
Remove-SmbShare -Name 'Folders$','Reports' -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath 'C:\Shares\Folders','C:\Data\Reports' -Recurse -Force -ErrorAction SilentlyContinue

# ドメイン コントローラー（dc01）：試験用 OU を、中の user01・FR-Users ごと削除する
Remove-ADOrganizationalUnit -Identity 'OU=FolderRedirection,OU=Tests,DC=ad,DC=example,DC=com' -Recursive -Confirm:$false

# ドメイン コントローラー（dc01）：OU=Tests は、4.1節の準備で新しく作り、しかも空の場合だけ削除する
$stateFile = "$env:TEMP\fr-handson-state.xml"
$testsOu   = "OU=Tests,$((Get-ADRootDSE).defaultNamingContext)"
if ((Test-Path $stateFile) -and (Import-Clixml $stateFile).CreatedTestsOu -and
    -not (Get-ADObject -SearchBase $testsOu -SearchScope OneLevel -Filter *)) {
    Remove-ADOrganizationalUnit -Identity $testsOu -Confirm:$false
}
Remove-Item $stateFile -ErrorAction SilentlyContinue
```

状態を変える操作ごとの影響と戻し方は、次の表のとおりです。

| 操作 | 変わること | 戻し方と確認 |
|---|---|---|
| フォルダーリダイレクト GPO のリンク・解除と対象グループ（`FR-Users`）への追加 | 対象利用者の既知フォルダーのパスと既存ファイルの保存場所がサインイン時に移動・変更されます。 | 試験用 OU と試験用ユーザーに限定し、事前にデータの控えを取ってください。確認後は GPO リンクの解除とグループからの除外を実施し、複数回サインインして `GetFolderPath` とイベント 512／514 を確認してください。 |
| `Set-ADUser -Add` による `msDS-PrimaryComputer` 属性の設定 | 主コンピューター限定ポリシーが有効な環境では、指定外の端末でリダイレクトや移動プロファイルが外れます。 | 試験用ユーザーで実施し、確認後は `Set-ADUser -Remove @{'msDS-PrimaryComputer' = $wsDn}` で追加した値のみを解除して元に戻ったことを確認してください。 |
| 継承誤設定の検証用フォルダー（`bad-root`）や事前作成フォルダーの作成・削除 | 継承する許可 ACE を付けると配下のファイルを別利用者が閲覧可能になり、フォルダー削除は中のデータを消去します。 | 本番共有とは分離した空の試験用サブフォルダーだけで実施し、確認後は `Remove-Item` で試験用フォルダーごと削除してください。 |
| ネットワークアダプターの無効化とクライアント・サーバー双方でのテストファイル書き換え | 切断中は同期が止まり、双方で同じファイルを書き換えると再接続・同期時に競合が発生します。 | 遠隔管理に使わない試験端末で実施し、`Enable-NetAdapter` で復旧させた後、同期センターで競合を解決してから試験ファイルを削除してください。 |

<a id="ch51-observe-known-folders" name="ch51-observe-known-folders"></a>

### 4.2 Documents の実際の保存先を確認する

Documents の Location タブで、端末が示す保存先を確認します。ファイルサーバー側のセッションと開いているファイルを照合すると、アプリケーションが共有を使ったことを確かめられます（[2.1節](#ch51-known-folders)）。

<a id="ch51-screen-verify-45-01-b-section" name="ch51-screen-verify-45-01-b-section"></a>

#### 4.2.1 Documents のプロパティの Location タブ

関連する説明：[2.1節](#ch51-known-folders)

クライアント端末で既知フォルダー API が返す Documents のパスを確認し、メモ帳で `memo.txt` を保存・閲覧している間にファイルサーバー側で対象利用者の SMB セッションとオープンファイルを調べます（[4.4.1節](#ch51-screen-verify-45-03-g-section)の手順で Documents のリダイレクトが完了している状態、または既存の適用済み端末で確認します。未適用の初期状態から順に追う場合は先に [4.3.1節](#ch51-screen-verify-45-02-b-section)・[4.4.1節](#ch51-screen-verify-45-03-g-section)を実施してください）。

```powershell
# クライアント端末（利用者のセッション）
[Environment]::GetFolderPath('MyDocuments')

# ファイル サーバー（srv01、管理者セッション）
Get-SmbSession | Where-Object ClientUserName -eq 'AD\user01' | Select-Object ClientComputerName, ClientUserName, Dialect, NumOpens
Get-SmbOpenFile | Where-Object ClientUserName -eq 'AD\user01' | Select-Object ClientComputerName, Path
```

<a id="ch51-screen-verify-45-01-b" name="ch51-screen-verify-45-01-b"></a>

![画面51-8a Documents のプロパティの Location タブ](../images/captures/VERIFY-51-01-b.png)

**画面51-8a**　Documents のプロパティの Location タブ

<a id="ch51-screen-verify-45-01-g" name="ch51-screen-verify-45-01-g"></a>

![画面51-8b メモ帳で Documents に保存した memo.txt](../images/captures/VERIFY-51-01-g.png)

**画面51-8b**　メモ帳で Documents に保存した memo.txt

<a id="ch51-screen-verify-45-01-h" name="ch51-screen-verify-45-01-h"></a>

![画面51-8c ファイル サーバーで見たセッションと開いているファイル（memo.txt を保存した後）](../images/captures/VERIFY-51-01-h.png)

**画面51-8c**　ファイル サーバーで見たセッションと開いているファイル（memo.txt を保存した後）

<a id="ch51-screen-verify-45-01-e" name="ch51-screen-verify-45-01-e"></a>

![画面51-8d memo.txt を開いている間のセッションと開いているファイル](../images/captures/VERIFY-51-01-e.png)

**画面51-8d**　memo.txt を開いている間のセッションと開いているファイル

Documents をリダイレクトする GPO が適用されたクライアントに一般ユーザーでサインインし、エクスプローラーで Documents のプロパティの Location タブを開くと、[画面51-8a](#ch51-screen-verify-45-01-b)のように共有 `\\srv01\Folders$` 配下の利用者別フォルダーの `Documents` が表示されます（日本語フォントでは `\` が `¥` と表示されます）。`[Environment]::GetFolderPath('MyDocuments')` も同じ UNC パスを返し、シェルがアプリケーションへ返す場所が共有に切り替わっていることが確認できます [[2]](#ch51-ref-2)。

[画面51-8b](#ch51-screen-verify-45-01-g)は、メモ帳で Documents に `memo.txt` を保存したところです。背後のエクスプローラーのステータスバーに「State: Online」と出ており、Offline Files がこのフォルダーを扱っていることがわかります（クライアントでは既定で有効 [[2]](#ch51-ref-2)。[2.7節](#ch51-offline-sync)）。ファイルサーバー側で対象利用者に絞って `Get-SmbSession` と `Get-SmbOpenFile` を実行した[画面51-8c](#ch51-screen-verify-45-01-h)では、クライアント端末からの利用者資格情報による SMB `3.1.1` セッションが確立され、サーバーローカルの `C:\Shares\Folders\<利用者名>\Documents` が開かれています（保存完了直後のため閉じた `memo.txt` の行はありません）。続いて `memo.txt` を読み取りハンドルで開いたまま照会した[画面51-8d](#ch51-screen-verify-45-01-e)では、`…\Documents\memo.txt` のオープンハンドルが現れ、I/O が実際にファイルサーバー側へ届いていることが確かめられます。

<a id="ch51-observe-target-selection" name="ch51-observe-target-selection"></a>

### 4.3 リダイレクト先の設定を確認する

Documents の Target タブでは、全利用者に共通のルートを使う設定と、グループごとにパスを選ぶ設定を比較できます。[2.3節](#ch51-target-selection)に沿って、選択した方式で利用者ごとの保存先がどう決まるかを確認します。

<a id="ch51-screen-verify-45-02-b-section" name="ch51-screen-verify-45-02-b-section"></a>

#### 4.3.1 Basic の Target タブ（場所の 4つの選択肢）

関連する説明：[2.3節](#ch51-target-selection)

[グループポリシー管理エディター](../GLOSSARY.md#term-gpo-editor)で対象 GPO を開き、Documents のプロパティの Target タブで Basic と Advanced の設定項目と展開後パスのプレビューを確認します。

```powershell
# 管理端末からGPMCを起動して対象GPOを開く
gpmc.msc
```

<a id="ch51-screen-verify-45-02-b" name="ch51-screen-verify-45-02-b"></a>

![画面51-9a Basic の Target タブ（場所の 4つの選択肢）](../images/captures/VERIFY-51-02-b.png)

**画面51-9a**　Basic の Target タブ（場所の 4つの選択肢）

<a id="ch51-screen-verify-45-02-c" name="ch51-screen-verify-45-02-c"></a>

![画面51-9b ルート パスを入れたときの展開後のパスの例](../images/captures/VERIFY-51-02-c.png)

**画面51-9b**　ルート パスを入れたときの展開後のパスの例

<a id="ch51-screen-verify-45-02-e" name="ch51-screen-verify-45-02-e"></a>

![画面51-9c Advanced でグループと場所を指定するダイアログ](../images/captures/VERIFY-51-02-e.png)

**画面51-9c**　Advanced でグループと場所を指定するダイアログ

<a id="ch51-screen-verify-45-02-f" name="ch51-screen-verify-45-02-f"></a>

![画面51-9d Advanced のグループの一覧](../images/captures/VERIFY-51-02-f.png)

**画面51-9d**　Advanced のグループの一覧

「User Configuration」→「Policies」→「Windows Settings」→「Folder Redirection」→「Documents」のプロパティを開くと、「Target」タブは[画面51-9a](#ch51-screen-verify-45-02-b)のようになります。「Setting」の選択肢は「Basic - Redirect everyone's folder to the same location」、「Advanced - Specify locations for various user groups」、「Not configured」の 3つです。「Basic」では、「Target folder location」の一覧に「Redirect to the user's home directory」、「Create a folder for each user under the root path」、「Redirect to the following location」、「Redirect to the local userprofile location」の 4つが並びます。既定の選択は「Create a folder for each user under the root path」です。Root Path に `\\srv01\Folders$` を入れた[画面51-9b](#ch51-screen-verify-45-02-c)には、「For user Clair, this folder will be redirected to: `\\srv01\Folders$\Clair\Documents`」と展開後のパスが表示されます。`Clair` はダイアログが例として使う名前です。

「Advanced」にして「Add...」を押すと、[画面51-9c](#ch51-screen-verify-45-02-e)のとおり「Security Group Membership」（対象グループ `FR-Users`）と「Target Folder Location」を指定する画面になり、ここでも同じ展開後のパスの行が出ます。OK を押すと、グループの一覧は[画面51-9d](#ch51-screen-verify-45-02-f)のとおり対象グループと `\\srv01\Folders$\%USERNAME%\Docu...` の組になります。基本は 1つのルートパス、詳細はグループごとの場所を指定しますが、どちらもユーザー別のフォルダーは `%USERNAME%` で作られるため、ユーザー名の変更（[2.6節](#ch51-move-and-removal)）やパスの変数（[3.1節](#ch51-folder-path-api)）が関係します [[2]](#ch51-ref-2)[[6]](#ch51-ref-6)。

<a id="ch51-observe-logon-processing" name="ch51-observe-logon-processing"></a>

### 4.4 保存先が切り替わったサインインを確認する

GPO が届いた時点と、共有側のフォルダーが作られた時点は、一致しないことがあります。[2.4節](#ch51-logon-processing)と照らし合わせると、リダイレクトが延期された場合に、どのサインインで処理が完了したかが分かります。

<a id="ch51-screen-verify-45-03-g-section" name="ch51-screen-verify-45-03-g-section"></a>

#### 4.4.1 3回目のサインインで作られた共有側のフォルダー

関連する説明：[2.4節](#ch51-logon-processing)

利用者の OU に詳細リダイレクトの GPO をリンクし、利用者を対象グループ `FR-Users` に追加してから複数回サインインし直します。共有フォルダーの作成時刻、Application ログのイベント（510・501）、および `GroupPolicy/Operational` ログのイベント（4016・5016・6035・8016）を突き合わせます。GPO リンクとグループ追加を伴うため、試験用 OU の利用者で実施します。利用者の追加は、次のコマンドで行います。

```powershell
# ドメイン コントローラー（dc01）：利用者を対象グループに追加する（追加済みでもエラーにならない）
Add-ADGroupMember -Identity 'FR-Users' -Members 'user01'
```

```powershell
# ファイル サーバー（srv01）で作成された利用者フォルダーの作成時刻を確認
Get-ChildItem 'C:\Shares\Folders' | Select-Object Name,CreationTime

# クライアント端末（利用者セッション）でグループ所属・現在のパス・Applicationログを確認
whoami /groups | Select-String 'FR-Users'
[Environment]::GetFolderPath('MyDocuments')
Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Microsoft-Windows-Folder Redirection'} -MaxEvents 10 |
    Format-List TimeCreated,Id,Message

# クライアント端末（管理者セッション）でGroupPolicy Operationalログを確認
Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-GroupPolicy/Operational'; Id=4016,5016,6016,6035,8016} -MaxEvents 200 |
    Where-Object Message -match 'Folder Redirection|25537BA6' | Select-Object -First 15 | Sort-Object TimeCreated | Format-Table TimeCreated,Id,Message -AutoSize
```

<a id="ch51-screen-verify-45-03-g" name="ch51-screen-verify-45-03-g"></a>

![画面51-10a 3回目のサインインで作られた共有側のフォルダー](../images/captures/VERIFY-51-03-g.png)

**画面51-10a**　3回目のサインインで作られた共有側のフォルダー

<a id="ch51-screen-verify-45-03-h" name="ch51-screen-verify-45-03-h"></a>

![画面51-10b Application ログの 510 と 501](../images/captures/VERIFY-51-03-h.png)

**画面51-10b**　Application ログの 510 と 501

<a id="ch51-screen-verify-45-03-i" name="ch51-screen-verify-45-03-i"></a>

![画面51-10c GroupPolicy の Operational ログの Folder Redirection の処理](../images/captures/VERIFY-51-03-i.png)

**画面51-10c**　GroupPolicy の Operational ログの Folder Redirection の処理

GPO のリンクとグループ追加の後の1回目のサインインでは、`gpresult /r /scope user` の `Applied Group Policy Objects` に GPO が現れても Documents はローカルのままで、2回目のサインインでもローカルのままです。3回目のサインインで `GetFolderPath` と `User Shell Folders` の `Personal` が共有の Documents に切り替わっています。[画面51-10a](#ch51-screen-verify-45-03-g)のファイルサーバー側 `C:\Shares\Folders` の一覧でも、利用者フォルダーの `CreationTime` が 3回目のサインイン時刻（19:48:43）と一致しています。

[画面51-10b](#ch51-screen-verify-45-03-h)の Application ログでは、2回目の 19:43:28 にイベント `510`（Warning。サインインの最適化により次のサインインまで延期）、3回目の 19:48:49 にイベント `501`（`Successfully applied policy and redirected folder "Documents" to …`、`Redirection options=0x1219`）が記録されています。[画面51-10c](#ch51-screen-verify-45-03-i)の `GroupPolicy/Operational` ログでも、1回目（19:39:23〜24）に 4016・5016、2回目（19:43:26〜28）に 4016・6016・6035（`…deferred processing until next synchronous foreground.`）・8016（同期モード要求）、3回目（19:48:43〜49）に 4016・5016（6,344ミリ秒）が記録され、時刻が対応しています（[第42章](42-core-group-policy.md#ch42-observe-processing-triggers)）。

イベントビューアー（`eventvwr.msc`）では、次のようにフィルターすると、延期から適用完了までの流れを GUI で追えます。「Windows ログ」＞「Application」ではソース `Microsoft-Windows-Folder Redirection` の ID `501, 502, 510, 512, 514` を、「アプリケーションとサービスログ」＞「Microsoft」＞「Windows」＞「GroupPolicy」＞「Operational」では ID `4016, 5016, 6016, 6035, 8016` を指定します。

| ログ名 / ソース | イベント ID | レベル | 主な記録内容 | ここから分かること |
|---|---|---|---|---|
| `Application` / `Microsoft-Windows-Folder Redirection` | `510` | `Warning` | サインインの最適化により次回のサインインまで処理を延期 | GPO は届いたが、このサインインではまだ切り替わっていない |
| 同上 | `501` | `Information` | `Successfully applied policy and redirected folder "Documents" to ...`（`Redirection options=0x1219`） | 既知フォルダーの切り替えと移動が正常に完了した |
| `Microsoft-Windows-GroupPolicy/Operational` | `6035` / `8016` | `Warning` / `Information` | 次回の同期フォアグラウンド処理へ延期・同期モードを要求 | Folder Redirection CSE が次回サインインの同期実行を予約した |
| 同上 | `4016` / `5016` | `Information` | 拡張処理の開始と完了（所要時間つき） | 1回目にも記録される。3回目は処理時間が 6,344 ミリ秒で、501 と同じ時刻に完了する |

GPO の到達だけで判断せず、510 と 501 の有無で完了を見分けます [[7]](#ch51-ref-7)。

<a id="ch51-observe-share-ntfs-permissions" name="ch51-observe-share-ntfs-permissions"></a>

### 4.5 共有と NTFS のアクセス許可を確認する

フォルダーを作成できるか、作成済みのフォルダーを利用できるかは、[2.5節](#ch51-share-ntfs-permissions)で決まります。ファイルサーバーの画面で、共有とフォルダーそれぞれの許可を確認します。

<a id="ch51-screen-verify-45-04-a-section" name="ch51-screen-verify-45-04-a-section"></a>

#### 4.5.1 共有の ACL とルートの NTFS の ACL

関連する説明：[2.5節](#ch51-share-ntfs-permissions)

ファイルサーバーで共有 ACL とルート NTFS ACL を確認し、別利用者からのアクセス拒否を確かめます。あわせて、試験用サブフォルダー `bad-root` に継承付きの許可 ACE を付与した場合の危険な挙動を比較します（`bad-root` の作成と継承 ACE 付与は隔離を崩す検証操作であるため、空の試験用フォルダーに限定して実施し、確認後は直ちに削除してください）。

```powershell
# ファイル サーバー（srv01）で共有ACLとルートNTFS ACLを確認
Get-SmbShareAccess -Name 'Folders$'
icacls 'C:\Shares\Folders'

# 別利用者のセッションから他人のDocumentsを開けないことを確認
Get-ChildItem '\\srv01.ad.example.com\Folders$\user01\Documents'

# 誤った継承構成の比較（試験用bad-rootのみ。別利用者から読めることを確認した直後に削除）
$badRoot = 'C:\Shares\Folders\bad-root'
try {
    New-Item -ItemType Directory -Path (Join-Path $badRoot 'bad-u01') -Force | Out-Null
    icacls $badRoot /grant 'AD\FR-Users:(OI)(CI)(M)'
    Set-Content -LiteralPath (Join-Path $badRoot 'bad-u01\secret.txt') -Value 'test-secret'
    icacls (Join-Path $badRoot 'bad-u01')
    # 別利用者のセッションから Get-Content '\\srv01.ad.example.com\Folders$\bad-root\bad-u01\secret.txt' で読めることを確認する
    Read-Host '別利用者での確認を終えたら Enter を押して bad-root を削除します'
} finally {
    Remove-Item -LiteralPath $badRoot -Recurse -Force -ErrorAction SilentlyContinue
}
```

<a id="ch51-screen-verify-45-04-a" name="ch51-screen-verify-45-04-a"></a>

![画面51-11a 共有の ACL とルートの NTFS の ACL](../images/captures/VERIFY-51-04-a.png)

**画面51-11a**　共有の ACL とルートの NTFS の ACL

<a id="ch51-screen-verify-45-04-c" name="ch51-screen-verify-45-04-c"></a>

![画面51-11b 別の利用者が他人のフォルダーを開こうとしたとき](../images/captures/VERIFY-51-04-c.png)

**画面51-11b**　別の利用者が他人のフォルダーを開こうとしたとき

<a id="ch51-screen-verify-45-04-b" name="ch51-screen-verify-45-04-b"></a>

![画面51-11c グループの権限を子へ継承させた誤った構成](../images/captures/VERIFY-51-04-b.png)

**画面51-11c**　グループの権限を子へ継承させた誤った構成

<a id="ch51-screen-verify-45-04-d" name="ch51-screen-verify-45-04-d"></a>

![画面51-11d 誤った構成で他人のファイルが読める](../images/captures/VERIFY-51-04-d.png)

**画面51-11d**　誤った構成で他人のファイルが読める

ファイルサーバーの管理者の PowerShell で `Get-SmbShareAccess -Name 'Folders$'` と `icacls C:\Shares\Folders` を実行すると、[画面51-11a](#ch51-screen-verify-45-04-a)のようになります。共有 ACL は対象グループと `BUILTIN\Administrators` に `Allow`・`Full`、NTFS ACL は対象グループに `(Rc,RD,AD,REA,X,RA)`（継承フラグ `(OI)`・`(CI)` なし）、`BUILTIN\Administrators:(F)`、`NT AUTHORITY\SYSTEM:(OI)(CI)(F)`、`CREATOR OWNER:(OI)(CI)(IO)(F)` となっており、[2.5節](#ch51-share-ntfs-permissions)の表と一致します。

[画面51-11b](#ch51-screen-verify-45-04-c)は、同じグループに属する別の利用者が他人の Documents を `Get-ChildItem` で開こうとした結果で、`Access is denied.`（`UnauthorizedAccessException`）になります。ルートで持つのは自分のフォルダーを作る権限だけなので、他人のフォルダーには入れません。一方、誤った構成の例として試験用の `bad-root` に継承付きの `(OI)(CI)(M)` を与えた[画面51-11c](#ch51-screen-verify-45-04-b)・[画面51-11d](#ch51-screen-verify-45-04-d)では、配下の `bad-u01` に継承 ACE `(I)(OI)(CI)(M)` が付き、別の利用者が `bad-root\bad-u01\secret.txt` の内容を読み取れてしまうことが分かります。

あわせて GPO の Settings タブにある「Grant the user exclusive rights to Documents」（利用者に排他的アクセス権を与える）のオン／オフでも、作成された個人フォルダーの NTFS ACL が変わります。

| 排他的アクセス権の設定（Settings タブ） | 作成された `Documents` の NTFS ACL と継承 | 管理者や別グループからの閲覧可否 |
|---|---|---|
| オン（既定） | 親からの継承を遮断し、**利用者本人と `SYSTEM` のみの明示 `(OI)(CI)(F)`** を設定 | `Administrators` でも既定では直接開けない（隔離が最も強い） |
| オフ | 親フォルダーの継承 ACE がそのまま残る | 親の継承に管理者グループやバックアップ用グループを含めれば閲覧できるが、誤って一般グループを継承させると他人のファイルが見える（[画面51-11d](#ch51-screen-verify-45-04-d)） |

<a id="ch51-observe-move-and-removal" name="ch51-observe-move-and-removal"></a>

### 4.6 切り替え後とポリシー削除後のファイルを確認する

パスが切り替わる前後で、ローカルと共有のどちらにファイルがあるかを比較します。適用を終了した後のパスは、[2.6節](#ch51-move-and-removal)によって異なります。

<a id="ch51-screen-verify-45-05-a-section" name="ch51-screen-verify-45-05-a-section"></a>

#### 4.6.1 リダイレクトの前のローカルの Documents

関連する説明：[2.6節](#ch51-move-and-removal)

リダイレクト適用前、GPO リンク後の1回目のサインイン後（延期中）、2回目のサインイン後（切り替え完了）のそれぞれで、既知フォルダーのパスとローカル・共有双方のファイル有無を比較します（データ移動を伴うため試験用ユーザーで実施します）。

```powershell
[Environment]::GetFolderPath('MyDocuments')
Get-ChildItem "$env:USERPROFILE\Documents" -ErrorAction Continue | Select-Object Name,Length
Get-ChildItem '\\srv01.ad.example.com\Folders$\user01\Documents' -ErrorAction Continue | Select-Object Name,Length
```

<a id="ch51-screen-verify-45-05-a" name="ch51-screen-verify-45-05-a"></a>

![画面51-12a リダイレクトの前のローカルの Documents](../images/captures/VERIFY-51-05-a.png)

**画面51-12a**　リダイレクトの前のローカルの Documents

<a id="ch51-screen-verify-45-05-b" name="ch51-screen-verify-45-05-b"></a>

![画面51-12b GPO リンク後1回目のサインインの後（通算2回目。まだ切り替わっていない）](../images/captures/VERIFY-51-05-b.png)

**画面51-12b**　GPO リンク後1回目のサインインの後（通算2回目。まだ切り替わっていない）

<a id="ch51-screen-verify-45-05-c" name="ch51-screen-verify-45-05-c"></a>

![画面51-12c GPO リンク後2回目のサインインの後（通算3回目。共有に移り、ローカルは消える）](../images/captures/VERIFY-51-05-c.png)

**画面51-12c**　GPO リンク後2回目のサインインの後（通算3回目。共有に移り、ローカルは消える）

リダイレクトの前に利用者のローカルの Documents に `local-a.txt` を作っておくと、[画面51-12a](#ch51-screen-verify-45-05-a)のようにローカルの一覧は `WindowsPowerShell` と `local-a.txt`（3バイト）で、`GetFolderPath` はローカルのプロファイルの Documents を返します（この状態が GPO リンク前の初回サインインです）。その後、Documents をリダイレクトする GPO（「Move the contents of Documents to the new location」は既定のオン）をリンクした後の1回目のサインイン（通算2回目）を終えた[画面51-12b](#ch51-screen-verify-45-05-b)では、ローカルの一覧は変わらず、共有側の Documents はまだ存在しません。

GPO リンク後2回目（通算3回目）のサインインの後の[画面51-12c](#ch51-screen-verify-45-05-c)では、共有側に `WindowsPowerShell` と `local-a.txt`（3バイト）が現れ、元のローカルの Documents フォルダー自体は消去されて `Cannot find path … because it does not exist.` になります（コピー後に元を消す仕様 [[3]](#ch51-ref-3) と一致します）。

| 段階（フォルダーリダイレクト適用前後） | `GetFolderPath('MyDocuments')` | ローカル（`%USERPROFILE%\Documents`） | 共有（`\\srv01\Folders$\user01\Documents`） |
|---|---|---|---|
| 適用前（GPO リンク前・初回サインイン） | `C:\Users\user01\Documents` | `local-a.txt` あり | まだ存在しない |
| GPO リンク後1回目（通算2回目、イベント `510` で延期中） | `C:\Users\user01\Documents` | `local-a.txt` あり | まだ存在しない |
| GPO リンク後2回目（通算3回目、ON：イベント `501` 完了） | **`\\srv01\Folders$\user01\Documents`** | **消去される**（存在しない） | **`local-a.txt` が移動済み** |

<a id="ch51-screen-verify-45-06-a-section" name="ch51-screen-verify-45-06-a-section"></a>

#### 4.6.2 削除時に新しい場所へ残す設定（既定）

関連する説明：[2.6節](#ch51-move-and-removal)

Settings タブの Policy Removal で次の 2つを選んだ場合に、GPO リンク解除後のパス・ファイル所在・イベント（514 と 512）を比較します。「Leave the folder in the new location when policy is removed」（既定）と「Redirect the folder back to the local userprofile location when policy is removed」です。GPO リンク解除を伴うため、試験用 OU で実施します。

```powershell
Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders' | Select-Object Personal
Test-Path "$env:USERPROFILE\Documents"
Get-ChildItem "$env:USERPROFILE\Documents" -ErrorAction SilentlyContinue | Select-Object Name,Length
Get-ChildItem '\\srv01.ad.example.com\Folders$\user01\Documents' | Select-Object Name,Length
Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Microsoft-Windows-Folder Redirection'} -MaxEvents 3 |
    Format-List TimeCreated,Id,Message
```

<a id="ch51-screen-verify-45-06-a" name="ch51-screen-verify-45-06-a"></a>

![画面51-13a 削除時に新しい場所へ残す設定（既定）](../images/captures/VERIFY-51-06-a.png)

**画面51-13a**　削除時に新しい場所へ残す設定（既定）

<a id="ch51-screen-verify-45-06-e" name="ch51-screen-verify-45-06-e"></a>

![画面51-13b 削除時にローカルへ戻す設定](../images/captures/VERIFY-51-06-e.png)

**画面51-13b**　削除時にローカルへ戻す設定

<a id="ch51-screen-verify-45-06-c" name="ch51-screen-verify-45-06-c"></a>

![画面51-13c 残す設定でポリシーを削除した後](../images/captures/VERIFY-51-06-c.png)

**画面51-13c**　残す設定でポリシーを削除した後

<a id="ch51-screen-verify-45-06-g" name="ch51-screen-verify-45-06-g"></a>

![画面51-13d 戻す設定でポリシーを削除した後](../images/captures/VERIFY-51-06-g.png)

**画面51-13d**　戻す設定でポリシーを削除した後

[画面51-13a](#ch51-screen-verify-45-06-a)は既定の「Leave the folder in the new location when policy is removed.」を選んだ状態（排他的アクセスと内容の移動はオン）、[画面51-13b](#ch51-screen-verify-45-06-e)は「Redirect the folder back to the local userprofile location when policy is removed.」に切り替えた状態です。

「残す」設定で GPO のリンクを外すと、リンクを外した後の1回目のサインインではイベント `510` で延期され、次のサインインでイベント `514`（`Successfully removed policy for folder "Documents".`、`Removal options=0x20001211`）が記録されます。[画面51-13c](#ch51-screen-verify-45-06-c)はこの時点の状態で、`Personal` は共有の Documents を指したままであり、ローカルの Documents は存在せず（`Test-Path` が `False`）、共有側に 3項目が残っています。

一方、「戻す」設定（適用時の `Redirection options=0x1231`）の GPO のリンクを外すと、リンクを外した後の1回目のサインインでのイベント `510` の後、次のサインインでイベント `512`（`Successfully removed policy and redirected folder "Documents" to …`、`Removal options=0x20001231`）が記録されます。[画面51-13d](#ch51-screen-verify-45-06-g)では `Personal` がローカルプロファイルの Documents に戻り、ローカルに 3項目がコピーされる一方、共有側にも同じ 3項目が消去されずに残っています [[3]](#ch51-ref-3)。イベントビューアーの「Windows ログ」＞「Application」（ソース `Microsoft-Windows-Folder Redirection`）で確認できる違いを次の表にまとめます。

| ポリシー削除時の設定（Policy Removal） | 記録イベント（Application ログ） | 解除後の参照先（`Personal`） | ローカルの Documents | 共有側のファイル |
|---|---|---|---|---|
| 新しい場所へ残す（既定：`Leave...`） | `510`（延期）→ **`514`**（`Removal options=0x20001211`） | 共有のまま | 作成されない（`False`） | そのまま残る |
| ローカルへ戻す（`Redirect back...`） | `510`（延期）→ **`512`**（`Removal options=0x20001231`） | ローカルへ復帰 | 共有からコピーされる | 消去されず共有にも残る |

<a id="ch51-observe-offline-sync" name="ch51-observe-offline-sync"></a>

### 4.7 Offline Files のキャッシュと同期の結果を確認する

切断中に端末が開くファイルと、再接続後に共有へ反映されるファイルを比べます。同期センターの競合の表示を、[2.7節](#ch51-offline-sync)に照らして確認します。

<a id="ch51-screen-verify-45-07-d-section" name="ch51-screen-verify-45-07-d-section"></a>

#### 4.7.1 ネットワークを切断して sync-test.txt を v2 に書き換える

関連する説明：[2.7節](#ch51-offline-sync)

クライアントのネットワークアダプターを一時無効化してリダイレクト先 Documents 内の `sync-test.txt` を `v2` に書き換え、同じ間にサーバー側で `v3-server` に書き換えたうえで、再接続直後の見え方を比較します（[4.6.2節](#ch51-screen-verify-45-06-a-section)で「ローカルへ戻す」を試した後は、再度 Documents リダイレクト GPO を適用した状態で実施してください。ネットワーク切断を伴うため遠隔管理経路とは別の試験端末で実施し、確認後は `Enable-NetAdapter` で戻してください）。

```powershell
# 手順 1：クライアント端末（オンライン状態で初期ファイル v1 を作成）
$docFile = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'sync-test.txt'
Set-Content -LiteralPath $docFile -Value 'v1'

# 手順 2：クライアント端末（アダプターを無効化してオフラインで v2 に書き換え：画面51-14a）
Disable-NetAdapter -Name 'Ethernet' -Confirm:$false
Test-Connection srv01.ad.example.com -Count 1 -Quiet
Set-Content -LiteralPath $docFile -Value 'v2'
Get-Content -LiteralPath $docFile

# 手順 3：ファイル サーバー（srv01、クライアント切断中に別内容 v3-server へ更新）
Set-Content -LiteralPath 'C:\Shares\Folders\user01\Documents\sync-test.txt' -Value 'v3-server'
Get-Content -LiteralPath 'C:\Shares\Folders\user01\Documents\sync-test.txt'

# 手順 4：クライアント端末（再接続直後、同期完了前の見え方を確認：画面51-14d）
Enable-NetAdapter -Name 'Ethernet' -Confirm:$false
Test-Connection srv01.ad.example.com -Count 1 -Quiet
Get-Content -LiteralPath '\\srv01.ad.example.com\Folders$\user01\Documents\sync-test.txt'
```

<a id="ch51-screen-verify-45-07-d" name="ch51-screen-verify-45-07-d"></a>

![画面51-14a ネットワークを切断して sync-test.txt を v2 に書き換える](../images/captures/VERIFY-51-07-d.png)

**画面51-14a**　ネットワークを切断して sync-test.txt を v2 に書き換える

<a id="ch51-screen-verify-45-07-e" name="ch51-screen-verify-45-07-e"></a>

![画面51-14b エクスプローラーのステータス バーの State](../images/captures/VERIFY-51-07-e.png)

**画面51-14b**　エクスプローラーのステータス バーの State

<a id="ch51-screen-verify-45-07-i" name="ch51-screen-verify-45-07-i"></a>

![画面51-14c 同期センターの Conflicts（まだ競合はない）](../images/captures/VERIFY-51-07-i.png)

**画面51-14c**　同期センターの Conflicts（まだ競合はない）

<a id="ch51-screen-verify-45-07-k" name="ch51-screen-verify-45-07-k"></a>

![画面51-14d 疎通が戻ってもオフラインのまま（キャッシュの v2 が返る）](../images/captures/VERIFY-51-07-k.png)

**画面51-14d**　疎通が戻ってもオフラインのまま（キャッシュの v2 が返る）

ネットワーク切断中に `sync-test.txt` を `v2` に書き換えると、[画面51-14a](#ch51-screen-verify-45-07-d)では `Get-Content` が `v2` を返し、エクスプローラーの Offline status 列（`Shell.Application` の `GetDetailsOf`）は `Offline (not connected)`、[画面51-14b](#ch51-screen-verify-45-07-e)のステータスバーも「State: Offline (not connected)」になります。この間にサーバー側で `v3-server` に更新しても、同期実行前の[画面51-14c](#ch51-screen-verify-45-07-i)では同期センターの Conflicts は空（「There are currently no sync conflicts.」）のままです。ネットワークを復旧させた後の[画面51-14d](#ch51-screen-verify-45-07-k)では、`Test-Connection srv01` が `True` であっても Offline status が `Offline (need to sync)` の間は、`GetFolderPath` 経由でも UNC 直接指定でも端末キャッシュの `v2` が返り、ネットワーク疎通の回復とオンライン同期完了が別であることが確認できます。

<a id="ch51-screen-verify-45-07-m-section" name="ch51-screen-verify-45-07-m-section"></a>

#### 4.7.2 ネットワークを切断して budget.txt を v2 に書き換える

関連する説明：[2.7節](#ch51-offline-sync)

「Always available offline」を指定した共有ファイル `\\srv01\Reports\budget.txt` についても、切断中のクライアント更新（`v2`）とサーバー更新（`v3-server`）および再接続直後の状態を比較します（確認後に競合解決と試験ファイル削除を行います）。

```powershell
# 手順 1：クライアント端末（オンライン状態で共有 Reports に初期ファイル v1 を作成し、
#         エクスプローラーの右クリックメニューから「Always available offline」を有効化）
$reportFile = '\\srv01.ad.example.com\Reports\budget.txt'
Set-Content -LiteralPath $reportFile -Value 'v1'

# 手順 2：クライアント端末（アダプターを無効化してオフラインで v2 に書き換え：画面51-14e）
Disable-NetAdapter -Name 'Ethernet' -Confirm:$false
Set-Content -LiteralPath $reportFile -Value 'v2'
Get-Content -LiteralPath $reportFile

# 手順 3：ファイル サーバー（srv01、クライアント切断中に別内容 v3-server へ更新：画面51-14f）
Set-Content -LiteralPath 'C:\Data\Reports\budget.txt' -Value 'v3-server'
Get-Content -LiteralPath 'C:\Data\Reports\budget.txt'

# 手順 4：クライアント端末（再接続直後、同期完了前の見え方を確認：画面51-14g）
Enable-NetAdapter -Name 'Ethernet' -Confirm:$false
Test-Connection srv01.ad.example.com -Count 1 -Quiet
Get-Content -LiteralPath $reportFile
```

<a id="ch51-screen-verify-45-07-m" name="ch51-screen-verify-45-07-m"></a>

![画面51-14e ネットワークを切断して budget.txt を v2 に書き換える](../images/captures/VERIFY-51-07-m.png)

**画面51-14e**　ネットワークを切断して budget.txt を v2 に書き換える

<a id="ch51-screen-verify-45-07-n" name="ch51-screen-verify-45-07-n"></a>

![画面51-14f サーバー側で budget.txt を v3-server に書き換える](../images/captures/VERIFY-51-07-n.png)

**画面51-14f**　サーバー側で budget.txt を v3-server に書き換える

<a id="ch51-screen-verify-45-07-o" name="ch51-screen-verify-45-07-o"></a>

![画面51-14g ネットワークを戻した後の budget.txt（Offline (need to sync)）](../images/captures/VERIFY-51-07-o.png)

**画面51-14g**　ネットワークを戻した後の budget.txt（Offline (need to sync)）

[画面51-14e](#ch51-screen-verify-45-07-m)は切断中にクライアントで `budget.txt` を `v2` に書き換えた状態（`Offline (not connected)`）、[画面51-14f](#ch51-screen-verify-45-07-n)はサーバー側で同じファイルを `v3-server` に書き換えた状態です。ネットワークを復旧して約 40秒後の[画面51-14g](#ch51-screen-verify-45-07-o)では、`Test-Connection` が `True` となり Offline status は `Offline (need to sync)` に切り替わっていますが、`Get-Content` は依然としてキャッシュ側の `v2` を返しています。

<a id="ch51-screen-verify-45-07-t-section" name="ch51-screen-verify-45-07-t-section"></a>

#### 4.7.3 同期センターの Conflicts に並んだ競合

関連する説明：[2.7節](#ch51-offline-sync)

同期センターを開いて手動で「Sync All」を実行し、検出された競合と解決ダイアログの選択肢を確認します。

```powershell
control.exe /name Microsoft.SyncCenter
```

<a id="ch51-screen-verify-45-07-t" name="ch51-screen-verify-45-07-t"></a>

![画面51-14h 同期センターの Conflicts に並んだ競合](../images/captures/VERIFY-51-07-t.png)

**画面51-14h**　同期センターの Conflicts に並んだ競合

<a id="ch51-screen-verify-45-07-l" name="ch51-screen-verify-45-07-l"></a>

![画面51-14i Resolve Conflict ダイアログ](../images/captures/VERIFY-51-07-l.png)

**画面51-14i**　Resolve Conflict ダイアログ

[画面51-14h](#ch51-screen-verify-45-07-t)は、同期センター（`control /name Microsoft.SyncCenter`）の「View sync partnerships」で「Sync All」を実行し、「View sync conflicts」を開いたところです。「These items are in conflict and did not sync」の下に、Offline Files の `budget` と `sync-test` の 2件が並び、双方で変更されたことが示されます。`budget` を選んで「Resolve」を押すと、[画面51-14i](#ch51-screen-verify-45-07-l)の「Resolve Conflict」が開き、「On this computer」の `budget.txt`（4 bytes）とサーバー共有側の `budget.txt`（11 bytes、newer）が並びます。選択肢には片方だけを残す 2つの「Keep this version」と、両方を残す「Keep both versions」（クライアント側の版を `budget (<アカウントまたは端末識別名> v1).txt` のような別名にして残す方式）が提示されます。

<a id="ch51-screen-verify-45-07-p-section" name="ch51-screen-verify-45-07-p-section"></a>

#### 4.7.4 クライアントで読んだ共有 Reports の内容

関連する説明：[2.7節](#ch51-offline-sync)

「Keep both versions」で競合を解決した後、クライアントとサーバーの双方で共有フォルダー内のファイル一覧と内容を比較します。

```powershell
# クライアント端末
Get-ChildItem '\\srv01.ad.example.com\Reports' | ForEach-Object { "$($_.Name): $(Get-Content $_.FullName)" }

# ファイル サーバー（srv01）
Get-ChildItem 'C:\Data\Reports' | ForEach-Object { "$($_.Name): $(Get-Content $_.FullName)" }
```

<a id="ch51-screen-verify-45-07-p" name="ch51-screen-verify-45-07-p"></a>

![画面51-14j クライアントで読んだ共有 Reports の内容](../images/captures/VERIFY-51-07-p.png)

**画面51-14j**　クライアントで読んだ共有 Reports の内容

<a id="ch51-screen-verify-45-07-q" name="ch51-screen-verify-45-07-q"></a>

![画面51-14k サーバーで読んだ共有 Reports の内容](../images/captures/VERIFY-51-07-q.png)

**画面51-14k**　サーバーで読んだ共有 Reports の内容

<a id="ch51-screen-verify-45-07-r" name="ch51-screen-verify-45-07-r"></a>

![画面51-14l 解決後のエクスプローラー](../images/captures/VERIFY-51-07-r.png)

**画面51-14l**　解決後のエクスプローラー

「Keep both versions」を選ぶと競合一覧から `budget` が消え、クライアント側（[画面51-14j](#ch51-screen-verify-45-07-p)）とサーバー側（[画面51-14k](#ch51-screen-verify-45-07-q)）の双方で、元の `budget.txt` にサーバー版の `v3-server`、別名保存された `budget (… v1).txt` にクライアント版の `v2` が格納され、エクスプローラー（[画面51-14l](#ch51-screen-verify-45-07-r)）にも 2つのファイルが並びます。「Keep this version」は選ばなかった側の変更を破棄するため、解決前に両者の内容を比較してください。`sync-test` の競合も同様に同期センターで解決してください。確認が終わったら、試験用ファイルを削除してください。

```powershell
# 競合解決の確認を終えた後の試験ファイル削除（クライアント端末）
Remove-Item -Path (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'sync-test*.txt') -Force -ErrorAction SilentlyContinue
Remove-Item -Path '\\srv01.ad.example.com\Reports\budget*.txt' -Force -ErrorAction SilentlyContinue
```

<a id="ch51-observe-primary-computers" name="ch51-observe-primary-computers"></a>

### 4.8 主コンピューターの割り当てを確認する

利用者に割り当てた主コンピューターと、そのコンピューターに表示されるバックリンクを比較します（[3.3節](#ch51-primary-computers)）。

<a id="ch51-screen-verify-45-08-b-section" name="ch51-screen-verify-45-08-b-section"></a>

#### 4.8.1 ユーザーの主コンピューターの指定とコンピューター側のバックリンク

関連する説明：[3.3節](#ch51-primary-computers)

試験用ユーザーの `msDS-PrimaryComputer` 属性にワークステーションの DN を追加します（ドメインコントローラーまたはリモートサーバー管理ツール（RSAT）を導入した管理端末で実行します）。続いて、コンピューター側のバックリンク属性 `msDS-IsPrimaryComputerFor`（[第2章](02-schema.md#ch02-attribute-definitions-9b0072c)）と、管理用テンプレートの設定画面を確認します。属性変更は試験用ユーザーで行い、確認後は `Set-ADUser sales01 -Remove @{'msDS-PrimaryComputer' = $wsDn}` で追加した値のみを解除して元へ戻してください。資料 [[1]](#ch51-ref-1) は `msDS-Primary-Computer` と表記していますが、スキーマ上の共通名（CN）は `ms-DS-Primary-Computer`、[Lightweight Directory Access Protocol](../GLOSSARY.md#term-ldap)（LDAP）の表示名（`lDAPDisplayName`）は `msDS-PrimaryComputer` です（[画面51-7](#ch51-screen-verify-45-13)）。

```powershell
# ドメイン コントローラー（dc01）または RSAT 管理端末：試験用OU・ユーザー・ワークステーションの準備（未作成の場合のみ作成）
$domainDn = (Get-ADRootDSE).defaultNamingContext
$testsOu  = "OU=Tests,$domainDn"
$testOu   = "OU=FolderRedirection,$testsOu"
$createdTestsOu = $false
$createdTestOu  = $false
$createdUser    = $false
$createdComp    = $false

if (-not (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$testsOu'")) {
    New-ADOrganizationalUnit -Name 'Tests' -Path $domainDn -ProtectedFromAccidentalDeletion $false
    $createdTestsOu = $true
}
if (-not (Get-ADOrganizationalUnit -Filter "DistinguishedName -eq '$testOu'")) {
    New-ADOrganizationalUnit -Name 'FolderRedirection' -Path $testsOu -ProtectedFromAccidentalDeletion $false
    $createdTestOu = $true
}
if (-not (Get-ADUser -Filter "SamAccountName -eq 'sales01'")) {
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $bytes = New-Object byte[] 24
    $rng.GetBytes($bytes)
    $pw = ConvertTo-SecureString ([Convert]::ToBase64String($bytes) + 'Aa1!') -AsPlainText -Force
    New-ADUser -Name 'sales01' -SamAccountName 'sales01' -Path $testOu -AccountPassword $pw -Enabled $true
    $createdUser = $true
}
if (-not (Get-ADComputer -Filter "Name -eq 'WS-SALES01'")) {
    New-ADComputer -Name 'WS-SALES01' -SamAccountName 'WS-SALES01$' -Path $testOu
    $createdComp = $true
}

# 主コンピューターの割り当て
$wsDn = (Get-ADComputer WS-SALES01).DistinguishedName
Set-ADUser sales01 -Add @{'msDS-PrimaryComputer' = $wsDn}

# ユーザー側属性とコンピューター側バックリンクの確認
Get-ADUser sales01 -Properties msDS-PrimaryComputer | Select-Object SamAccountName, msDS-PrimaryComputer
Get-ADComputer WS-SALES01 -Properties msDS-IsPrimaryComputerFor | Select-Object Name, msDS-IsPrimaryComputerFor

# 後片付け（追加した値のみ解除し、この節で作成した試験用オブジェクト・OUを削除）
Set-ADUser sales01 -Remove @{'msDS-PrimaryComputer' = $wsDn}
if ($createdUser) { Remove-ADUser -Identity 'sales01' -Confirm:$false }
if ($createdComp) { Remove-ADComputer -Identity 'WS-SALES01' -Confirm:$false }
if ($createdTestOu) { Remove-ADOrganizationalUnit -Identity $testOu -Confirm:$false }
if ($createdTestsOu) { Remove-ADOrganizationalUnit -Identity $testsOu -Confirm:$false }
```

<a id="ch51-screen-verify-45-08-b" name="ch51-screen-verify-45-08-b"></a>

![画面51-15a ユーザーの主コンピューターの指定と、コンピューター側のバックリンク](../images/captures/VERIFY-51-08-b.png)

**画面51-15a**　ユーザーの主コンピューターの指定と、コンピューター側のバックリンク

<a id="ch51-screen-verify-45-08-c" name="ch51-screen-verify-45-08-c"></a>

![画面51-15b Redirect folders on primary computers only（未構成）](../images/captures/VERIFY-51-08-c.png)

**画面51-15b**　Redirect folders on primary computers only（未構成）

<a id="ch51-screen-verify-45-08-d" name="ch51-screen-verify-45-08-d"></a>

![画面51-15c 同じ設定を Enabled にしたところ](../images/captures/VERIFY-51-08-d.png)

**画面51-15c**　同じ設定を Enabled にしたところ

<a id="ch51-screen-verify-45-08-f" name="ch51-screen-verify-45-08-f"></a>

![画面51-15d 管理用テンプレートの Folder Redirection の 5つの設定](../images/captures/VERIFY-51-08-f.png)

**画面51-15d**　管理用テンプレートの Folder Redirection の 5つの設定

[画面51-15a](#ch51-screen-verify-45-08-b)では、ユーザー `sales01` の `msDS-PrimaryComputer` にワークステーションの DN（`CN=WS-SALES01,OU=Workstations,…`）が入り、`Get-ADComputer` でコンピューターの `msDS-IsPrimaryComputerFor` を照会するとユーザーの DN（`CN=sales01,OU=Users,…`）がバックリンクとして返っています（画面内の OU パスは配置の一例です）[[17]](#ch51-ref-17)。[画面51-15b](#ch51-screen-verify-45-08-c)と[画面51-15c](#ch51-screen-verify-45-08-d)は、グループポリシー管理エディターの Administrative Templates > System > Folder Redirection にある「Redirect folders on primary computers only」を未構成から Enabled に切り替えた画面です。この設定は Computer Configuration と User Configuration の両方にあり、移動プロファイルと併用するときは移動プロファイル側のポリシーも併せて有効にします [[5]](#ch51-ref-5)。[画面51-15d](#ch51-screen-verify-45-08-f)は同じノードに並ぶ 5つのポリシー設定の一覧で、サーバーパス変更時のキャッシュ最適化移動 [[8]](#ch51-ref-8) やオフライン自動有効化の抑止設定もここで構成できます。

主コンピューター限定ポリシー（`Redirect folders on primary computers only`）のオン／オフによって、同じ利用者が複数端末へサインインしたときの動作は次のように変わります。

| ポリシーの状態（`PrimaryComputerEnabledFR`） | `msDS-PrimaryComputer` に登録された主コンピューター | 主コンピューター以外のコンピューター（共有端末・会議室端末など） |
|---|---|---|
| 未構成／オフ（既定） | フォルダーリダイレクトが適用される | **すべての端末でリダイレクトが適用される**（属性を入れても制限されない） |
| 有効（オン：`1`） | フォルダーリダイレクトが適用される | **リダイレクトされずローカルプロファイルを使う**（既存リダイレクトは削除時設定に従う） |

<a id="ch51-migration-acceptance" name="ch51-migration-acceptance"></a>

### 4.9 利用者ごとの移行結果を確認する

移行の成功は、新しい UNC が表示されたことだけでは判断できません。パスが切り替わっても、アプリケーションが書けない、他人のデータが読める、オフラインで使えないといった問題が残りうるからです。そこで、対象ユーザーがサインインし、代表的なアプリケーションが新しい場所で読み書きでき、別のユーザーがそのデータを読めず、オフライン利用と再接続後の同期が期待どおりであることを、利用者単位で確認します。

移行の前後で、ファイル数、容量、権限、所有者、重要なファイルの内容、未同期の変更を比べます。ファイル数や容量が合わなければ、コピーの途中で失敗したファイルを見落としています。未同期の変更を確認しないまま共有側だけを移すと、後から端末キャッシュの古い変更が同期されて、新しい共有先の内容を古い内容で上書きする可能性があります。そのため、切替期間の編集制御と最終差分を計画します。

主コンピューター以外の端末や一時利用端末では、移行後に残ったローカルコピーも受入れ条件に含めます。共有へのアクセスを撤去しても、以前のキャッシュと利用者が作ったコピーは、自動的に全消去されるわけではありません。確認しないと、共有の ACL が正しくても、端末側に機密データが残ったままになります。機密性の受入れは、正しい共有 ACL だけでなく、端末側の残存とその保護を確認して行います。

利用者が作成した文書と、アプリケーションのインストールファイルを、同じリダイレクト先に混在させません。利用者が書ける場所から管理者がプログラムを配布すると、配布したプログラムの中身を利用者が置き換えられます（[第49章](49-software-installation.md#ch49-source-access-0d9c5c7)）。ユーザーデータの書き込み権限を管理コードの配布元へ与える設計は、別のセキュリティ問題を作ります。

ポリシー削除の試験は、共有に残す場合とローカルへ戻す場合を別に行います（[画面51-13a](#ch51-screen-verify-45-06-a)・[画面51-13b](#ch51-screen-verify-45-06-e)）。後から主コンピューターを有効にする場合も、削除時の設定が戻す設定でなければ、有効にする前にリダイレクトされていたフォルダーはリダイレクトされたまま残ります [[5]](#ch51-ref-5)。通常の主コンピューター、主コンピューター以外の端末、新規プロファイル、以前から使う端末でも結果が異なり得ます。OneDrive への移行では、共有のコピー、旧方針の削除、KFM、クラウド同期完了を、別の確認段階として記録します。利用者セッションで切り替え後のパス、ファイル数・合計サイズ、適用イベントをまとめて確認するコマンドの例は次のとおりです。

```powershell
$docs = [Environment]::GetFolderPath('MyDocuments')
[pscustomobject]@{
    MyDocuments = $docs
    FileCount   = (Get-ChildItem $docs -File -Recurse -ErrorAction SilentlyContinue).Count
    TotalBytes  = ((Get-ChildItem $docs -File -Recurse -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum)
} | Format-List
Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Microsoft-Windows-Folder Redirection'} -MaxEvents 5 -ErrorAction SilentlyContinue |
    Format-Table TimeCreated, Id, Message -Wrap
```

<a id="ch51-redirection-diagnostics" name="ch51-redirection-diagnostics"></a>

### 4.10 リダイレクトが止まった段階を確認する

障害の切り分けは、GPO の対象と実際の既知フォルダー位置を調べることから始めます。GPO の一覧に名前があるかだけでなく、ユーザースコープで実効か、Folder Redirection のフォアグラウンド処理が完了したか、Location 表示がどこを指すかを確認します。処理が終わっていなければ、Documents はローカルのままになります（[4.4.1節](#ch51-screen-verify-45-03-g-section)）。観測点は次のとおりです。

- `gpresult`：GPO が適用されているか
- `GetFolderPath('MyDocuments')` と `User Shell Folders` の `Personal`：現在の位置
- Documents のプロパティの Location タブ：共有を指すか
- `Microsoft-Windows-GroupPolicy/Operational` ログの 4016・5016・6035・8016
- Application ログのソース `Microsoft-Windows-Folder Redirection` のイベント。専用の `Microsoft-Windows-Folder Redirection/Operational` ログもプロバイダーの出力先に登録されていますが、記録されるイベントはここでは扱いません（[2.8節](#ch51-observations)）
- ファイルサーバーの `Get-SmbOpenFile`

これらを同じ時刻で比較すると、GPO が届いた時点、処理が延期された時点、切り替わった時点を分けて確認できます。リダイレクトが進む各段階と対応する観測点を[図51-13](#figure-51-folder-redirection-12)に示します。

<a id="figure-51-folder-redirection-12" name="figure-51-folder-redirection-12"></a>

![図51-13 リダイレクトの各段階と観測点](../images/51-folder-redirection-12.png)

**図51-13**　リダイレクトの各段階と観測点

[図51-13](#figure-51-folder-redirection-12)に示すとおり、リダイレクトが成立するまでの 5つの段階にはそれぞれ対応する確認手段があり、GPO の適用から共有上のファイル操作まで順に突き合わせることで、どの段階で止まったのかを切り分けられます。

Application ログの主なイベントは次のとおりです。ID と文の要旨から、リダイレクトが成功したか、延期されたか、方針の削除がどう処理されたかを区別できます。

| ID | 画面の文の要旨 | 出た画面 |
| --- | --- | --- |
| 501 | ポリシーを適用し、フォルダーをリダイレクトした | [画面51-10b](#ch51-screen-verify-45-03-h)、[画面51-16d](#ch51-screen-verify-45-09-f) |
| 502 | ポリシーを適用できず、フォルダーを作れなかった（アクセス拒否）。ドライブ文字のパスが見えない場合は「パスが見つからない」 | [画面51-16c](#ch51-screen-verify-45-09-d)、[画面51-16d](#ch51-screen-verify-45-09-f) |
| 510 | サインインの最適化のため、次のサインインまで延期した | [画面51-10b](#ch51-screen-verify-45-03-h)、[画面51-16c](#ch51-screen-verify-45-09-d)、[画面51-16d](#ch51-screen-verify-45-09-f) |
| 512 | ポリシーを削除し、フォルダーをローカルへ戻した | [画面51-13d](#ch51-screen-verify-45-06-g)（[4.6.2節](#ch51-screen-verify-45-06-a-section)） |
| 514 | ポリシーを削除した（場所はそのまま） | [画面51-13c](#ch51-screen-verify-45-06-c)（[4.6.2節](#ch51-screen-verify-45-06-a-section)） |

MS16-072 以降は、ユーザー設定の GPO を取得するときに、コンピューターの読み取りが必要です（[第42章](42-core-group-policy.md#ch42-security-wmi-filtering)）。適用対象を絞るために Security Filtering から Authenticated Users を外す場合でも、委任（Delegation）でコンピューター側へ Read を残す必要があります [[2]](#ch51-ref-2)。Read まで失うと GPO が取得できなくなります。すでに適用されていた端末では、[2.6節](#ch51-move-and-removal)の削除時の選択によってはリダイレクトが解除され、ローカルに戻ります。Read を残すことと、すべてのユーザーに Apply Group Policy を許すことは別です。

フォルダーの参照先を切り替えられても、元にあったファイルがすべて移動・同期されたことまでは分かりません。移行の受け入れでは、同じ利用者で参照先を調べたうえで、移動すべきファイルが新しい場所にそろったこと、オフラインファイルに未同期の変更や競合がないことを別々に確かめます。旧共有は、その確認が終わってから削除します。

「アクセス拒否」が出たときは、共有 ACL、NTFS ACL、所有者、既存フォルダーの継承、排他的アクセス、コンピューターによる GPO 取得を分けて確認します。ルートで作成権限があるだけでは、作成済みフォルダーを利用できる保証になりません。既存フォルダーを管理者が事前に作った場合（利用者の ACE を付け忘れた状態）と、CSE がユーザーのために作った場合で、所有者と ACL がどう異なるかを[図51-14](#figure-51-folder-redirection-13)で比較します。

<a id="figure-51-folder-redirection-13" name="figure-51-folder-redirection-13"></a>

![図51-14 管理者が作ったフォルダーと CSE が作ったフォルダー](../images/51-folder-redirection-13.png)

**図51-14**　管理者が作ったフォルダーと CSE が作ったフォルダー

[図51-14](#figure-51-folder-redirection-13)のとおり、管理者が事前に作ったフォルダーでは所有者が管理者側になり利用者の ACE が欠けやすく、CSE が利用者のために作成したフォルダーとは所有者と ACL の構成が異なります。次のコマンドで、共有上の利用者親フォルダーおよび `Documents` フォルダーの ACL・所有者と Application ログのイベント（502・501）を突き合わせます（まだ共有フォルダーが作られていない未使用の試験用ユーザー、または[4.6.2節](#ch51-screen-verify-45-06-a-section)でローカルへ戻した後に共有上の空フォルダーを退避した状態で実施してください）。管理者が事前作成した空フォルダーを削除して再試行する操作は、内部にデータがないことを確認した試験用フォルダーでのみ実行してください。

```powershell
# ファイル サーバー（srv01、管理者セッション）：親フォルダーを事前作成し、ACL・所有者を確認（画面51-16a）
New-Item -ItemType Directory -Path 'C:\Shares\Folders\user01' | Out-Null
icacls 'C:\Shares\Folders\user01'
(Get-Acl 'C:\Shares\Folders\user01').Owner

# クライアント端末（利用者セッション）：事前作成フォルダーでの失敗（イベント502）を確認（画面51-16c）
Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Microsoft-Windows-Folder Redirection'; Id=501,502,510} -MaxEvents 5 |
    Format-List TimeCreated,Id,Message

# ファイル サーバー（srv01、管理者セッション）：空の事前作成フォルダーを削除（この後、利用者で再サインイン）
Remove-Item -LiteralPath 'C:\Shares\Folders\user01' -Force

# クライアント端末（利用者セッション）：CSE作成後の親フォルダー・DocumentsのACL・所有者とイベント501を確認（画面51-16b・51-16d）
icacls '\\srv01.ad.example.com\Folders$\user01'
(Get-Acl '\\srv01.ad.example.com\Folders$\user01').Owner
icacls '\\srv01.ad.example.com\Folders$\user01\Documents'
(Get-Acl '\\srv01.ad.example.com\Folders$\user01\Documents').Owner
Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Microsoft-Windows-Folder Redirection'; Id=501,502,510} -MaxEvents 5 |
    Format-List TimeCreated,Id,Message
```

<a id="ch51-screen-verify-45-09-a" name="ch51-screen-verify-45-09-a"></a>

![画面51-16a 管理者が作ったフォルダーの ACL と所有者](../images/captures/VERIFY-51-09-a.png)

**画面51-16a**　管理者が作ったフォルダーの ACL と所有者

<a id="ch51-screen-verify-45-09-b" name="ch51-screen-verify-45-09-b"></a>

![画面51-16b CSE が作ったフォルダーの ACL と所有者](../images/captures/VERIFY-51-09-b.png)

**画面51-16b**　CSE が作ったフォルダーの ACL と所有者

<a id="ch51-screen-verify-45-09-d" name="ch51-screen-verify-45-09-d"></a>

![画面51-16c 管理者が作ったフォルダーへのリダイレクトの失敗（502）](../images/captures/VERIFY-51-09-d.png)

**画面51-16c**　管理者が作ったフォルダーへのリダイレクトの失敗（502）

<a id="ch51-screen-verify-45-09-f" name="ch51-screen-verify-45-09-f"></a>

![画面51-16d 管理者が作ったフォルダーを削除した後に、CSE が作ったフォルダーでの成功（501）](../images/captures/VERIFY-51-09-f.png)

**画面51-16d**　管理者が作ったフォルダーを削除した後に、CSE が作ったフォルダーでの成功（501）

ファイルサーバーの管理者が `New-Item -ItemType Directory` で `C:\Shares\Folders` の下に利用者の親フォルダーを先に作ると、`icacls` と所有者は[画面51-16a](#ch51-screen-verify-45-09-a)のように `NT AUTHORITY\SYSTEM:(I)(OI)(CI)(F)`・`BUILTIN\Administrators:(I)(F)`・`CREATOR OWNER:(I)(OI)(CI)(IO)(F)`、所有者 `BUILTIN\Administrators` となり、利用者自身の ACE がありません。一方、CSE が利用者の権限で作った親フォルダーの[画面51-16b](#ch51-screen-verify-45-09-b)には、`CREATOR OWNER` の継承展開によって利用者自身の `(I)(F)` ACE が付き、所有者も利用者になっています [[16]](#ch51-ref-16)。管理者が作っただけで利用者の ACE がない状態では、サインイン時に CSE が `Documents` サブフォルダーを作成できません。[画面51-16c](#ch51-screen-verify-45-09-d)のようにイベント `502` が記録されてローカルのまま留まり、本文には `Failed to apply policy and redirect folder "Documents" to …`、`Can't create folder …`、`Error details: "Access is denied."` と出力されます。

管理者が作った空の親フォルダーを削除してから再度サインインした[画面51-16d](#ch51-screen-verify-45-09-f)では、CSE が利用者の権限で親フォルダーと `Documents` フォルダーを作成し、イベント `501`（`Redirection options=0x1211`）で共有へ切り替わります。このとき作成された `Documents` フォルダー本体を利用者セッションから `icacls` と `Get-Acl` で確認すると、排他的アクセス設定（[2.5節](#ch51-share-ntfs-permissions)）に従い、継承のない明示 ACE として利用者の `(OI)(CI)(F)` と `NT AUTHORITY\SYSTEM:(OI)(CI)(F)` のみが設定され、所有者も利用者本人です。フォルダーを事前作成する運用（RDS 兼用サーバーなど）では、対象利用者に明示的な権限を与えておきます [[2]](#ch51-ref-2)。イベントビューアーの「Windows ログ」＞「Application」（ソース `Microsoft-Windows-Folder Redirection`）で比較できるイベントの違いは次のとおりです。

| 親フォルダーの事前状態 | 所有者・ACE | `Application` ログのイベント | リダイレクト結果 |
|---|---|---|---|
| 管理者が事前作成（利用者の ACE なし） | 所有者 `Administrators`、利用者 ACE なし | **`502`**（`Error`、`Can't create folder ... Access is denied.`） | 失敗し、Documents はローカルのまま残る |
| CSE が利用者権限で自動作成（既定） | 所有者＝利用者本人、排他的アクセス権なら利用者＋`SYSTEM` のみ | **`501`**（`Information`、`Successfully applied policy...`） | 共有へ正常に切り替わる |

「サインインが遅い」場合は、初回のデータ移動、回線、ファイル数、ファイルサーバーの容量、ウイルス対策、同期処理の待機を調べます。また「別端末で古い内容が見える」場合は、同じ UNC を指すか、Offline Files がオンラインか（[画面51-14d](#ch51-screen-verify-45-07-k)のようにオフライン扱いの間は疎通があってもキャッシュの内容が返ります）、DFS ターゲットが同じか、未同期変更や競合があるかを順に切り分けます。

<a id="ch51-summary" name="ch51-summary"></a>

## まとめ

| 問い | 答え | 詳しい節 |
| --- | --- | --- |
| GPO で保存先を指定したのに、パス表示とサーバー上のファイル実体やキャッシュの状態が食い違うのはなぜか | GPO のパス方針、Folder Redirection CSE（`fdeploy.dll`）のローカル状態、ファイルサーバー上の共有実体、Offline Files の端末キャッシュがそれぞれ独立した状態を持つためです。 | [2.2節](#ch51-components) |
| Basic リダイレクトと Advanced リダイレクトはどのように使い分けるか | 全利用者を共通ルールで振り分けるときは Basic、セキュリティグループごとに保存先サーバーやパスを分けるときは Advanced を選びます。Advanced で複数グループに所属すると優先結果が変わるため、重複を避けるか事前検証が必要です。 | [2.3節](#ch51-target-selection) |
| Windows クライアントで GPO が適用一覧に入った直後のサインインでも、Documents がローカルのまま残ることがあるのはなぜか | クライアント既定のサインインの最適化（非同期処理）では変更検出時に同期フォアグラウンド処理を次回サインインへ延期する（イベント 510）ため、切り替わるまでに 2回以上のサインインを要します（例外は 2.4節）。 | [2.4節](#ch51-logon-processing) |
| 共有ルートで利用者グループに与える作成権限をサブフォルダーへ継承させてはならないのはなぜか | サブフォルダーまで継承させると他の利用者のフォルダー内も読み書きできてしまうため、グループ権限は「このフォルダーのみ」に限定し、配下は `CREATOR OWNER` と排他的アクセス ACL で本人と `SYSTEM` だけに分離します。 | [2.5節](#ch51-share-ntfs-permissions) |
| ポリシー削除時の設定で「共有に残す」と「ローカルへ戻す」を選んだとき、共有サーバー上のデータはどう扱われるか | どちらを選んでも共有サーバー上のファイル自体は削除されません。「共有に残す」では参照先が共有のまま維持され、「ローカルへ戻す」ではローカルプロファイルへコピーしたうえで参照先をローカルへ戻します。 | [2.6節](#ch51-move-and-removal) |
| ネットワーク再接続後にサーバーへの疎通が回復していても、UNC パスの読み取りで古い内容が返ることがあるのはなぜか | Offline Files がオフライン状態（`Offline (not connected)` や `Offline (need to sync)`）にある間は、UNC 直接指定のアクセスであってもサーバー実体ではなく端末のローカルキャッシュから応答するためです。 | [2.7節](#ch51-offline-sync) |
| すべての業務アプリケーションでフォルダーリダイレクトが機能するとは限らないのはなぜか | 既知フォルダー API（`SHGetKnownFolderPath`）で場所を問い合わせるアプリケーションは共有へ切り替わりますが、ユーザープロファイルから固定文字列でパスを組み立てるアプリケーションはローカルを使い続けるためです。 | [2.3節](#ch51-target-selection)、[3.1節](#ch51-folder-path-api) |
| DFS 名前空間の複数ターゲットや OneDrive KFM への移行で、ポリシー設定だけでは安全に切り替えられないのはなぜか | DFSR には分散ロックがなく複数ターゲットの同時更新で競合が生じるためアクティブターゲットを 1台に絞る必要があり、OneDrive KFM への移行も共有からの事前コピー、旧 GPO の撤去、KFM 有効化の順序を守る必要があるためです。 | [3.2節](#ch51-dfs-clustering)、[3.4節](#ch51-onedrive-kfm) |

<a id="ch51-related" name="ch51-related"></a>

関係する章は次のとおりです。

- [第13章](13-sysvol-dfsr.md#ch13-replication-limits)：DFSR と分散ファイルシステム（DFS）名前空間の競合解決と制限
- [第37章](37-access-tokens.md#ch37-logon-token)：サインイン時のトークンへのグループ所属の反映と詳細リダイレクトの判定
- [第38章](38-security-descriptors-acls.md#ch38-ace-inheritance)：`CREATOR OWNER` と ACE の継承展開規則
- [第39章](39-permissions.md#ch39-smb-ntfs-access)：SMB 共有と NTFS のアクセス許可・継承・所有者の判定
- [第42章](42-core-group-policy.md#ch42-processing-triggers)：グループポリシーの取得、優先順位、同期フォアグラウンド処理
- [第48章](48-scripts.md#ch48-script-timing)：ログオンスクリプトとフォルダーリダイレクトの実行時期の違い
- [第70章](70-troubleshooting-diagnostics.md#ch70-layered-triage)：複数機能にまたがる症状を層別に切り分ける順序

フォルダーリダイレクトはデータの保存先を切り替える設定で、そのデータがネットワークを流れるときに相手を認証して保護するかどうかは別の設定で決まります（[IPsec](../GLOSSARY.md#term-ipsec) ポリシーと接続セキュリティ規則：[第52章](52-ipsec-policy.md#ch52-overview)）。

<a id="ch51-references" name="ch51-references"></a>

## 参考資料

- [1] <a id="ch51-ref-1" name="ch51-ref-1"></a>Folder Redirection and Roaming User Profiles in Windows and Windows Server。https://learn.microsoft.com/en-us/windows-server/storage/folder-redirection/folder-redirection-rup-overview
- [2] <a id="ch51-ref-2" name="ch51-ref-2"></a>Deploy Folder Redirection with Offline Files。https://learn.microsoft.com/en-us/windows-server/storage/folder-redirection/deploy-folder-redirection
- [3] <a id="ch51-ref-3" name="ch51-ref-3"></a>How Folder Redirection Extension Works（Windows Server 2003）。https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-server-2003/cc787939(v=ws.10)
- [4] <a id="ch51-ref-4" name="ch51-ref-4"></a>Redirect and move Windows known folders to OneDrive。https://learn.microsoft.com/en-us/sharepoint/redirect-known-folders
- [5] <a id="ch51-ref-5" name="ch51-ref-5"></a>Deploy primary computers for Folder Redirection and Roaming User Profiles。https://learn.microsoft.com/en-us/windows-server/storage/folder-redirection/deploy-primary-computers
- [6] <a id="ch51-ref-6" name="ch51-ref-6"></a>Configure Folder Redirection using Group Policy。https://learn.microsoft.com/en-us/windows-server/storage/folder-redirection/folder-redirection-using-group-policy
- [7] <a id="ch51-ref-7" name="ch51-ref-7"></a>Policy CSP - ADMX_Logon。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-logon
- [8] <a id="ch51-ref-8" name="ch51-ref-8"></a>Enable optimized moves of redirected folders。https://learn.microsoft.com/en-us/windows-server/storage/folder-redirection/enable-optimized-moving
- [9] <a id="ch51-ref-9" name="ch51-ref-9"></a>Enable Always Offline mode for faster access to files。https://learn.microsoft.com/en-us/windows-server/storage/folder-redirection/enable-always-offline
- [10] <a id="ch51-ref-10" name="ch51-ref-10"></a>Policy CSP - ADMX_OfflineFiles。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-offlinefiles
- [11] <a id="ch51-ref-11" name="ch51-ref-11"></a>Information about Microsoft support policy for a DFS-R and DFS-N deployment scenario。https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/support-policy-for-dfsr-dfsn-deployment
- [12] <a id="ch51-ref-12" name="ch51-ref-12"></a>Understanding (the Lack of) Distributed File Locking in DFSR。https://learn.microsoft.com/en-us/windows-server/troubleshoot/understanding-the-lack-of-distributed-file-locking-in-dfsr
- [13] <a id="ch51-ref-13" name="ch51-ref-13"></a>Known Folders。https://learn.microsoft.com/en-us/windows/win32/shell/known-folders
- [14] <a id="ch51-ref-14" name="ch51-ref-14"></a>KNOWNFOLDERID。https://learn.microsoft.com/en-us/windows/win32/shell/knownfolderid
- [15] <a id="ch51-ref-15" name="ch51-ref-15"></a>icacls。https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/icacls
- [16] <a id="ch51-ref-16" name="ch51-ref-16"></a>ACE Inheritance Rules。https://learn.microsoft.com/en-us/windows/win32/secauthz/ace-inheritance-rules
- [17] <a id="ch51-ref-17" name="ch51-ref-17"></a>ms-DS-Is-Primary-Computer-For attribute。https://learn.microsoft.com/en-us/windows/win32/adschema/a-msds-isprimarycomputerfor
- [18] <a id="ch51-ref-18" name="ch51-ref-18"></a>Policy CSP - ADMX_FolderRedirection。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-admx-folderredirection
- [19] <a id="ch51-ref-19" name="ch51-ref-19"></a>Folder Redirection fails with the error ERROR_SEM_TIMEOUT or the semaphore timeout period has expired（Application ログの Folder Redirection イベント 502 の記述）。https://learn.microsoft.com/en-us/troubleshoot/windows-server/user-profiles-and-logon/error-sem-timeout-folder-redirection
- [20] <a id="ch51-ref-20" name="ch51-ref-20"></a>Policy CSP - Desktop（PreventUserRedirectionOfProfileFolders。ADMX の名前と設定の対応の確認に使用）。https://learn.microsoft.com/en-us/windows/client-management/mdm/policy-csp-desktop
- [21] <a id="ch51-ref-21" name="ch51-ref-21"></a>Folder Redirection fails to apply when redirected to mapped drive letter, instead of UNC path（KB2859465。対象は Windows 7 Service Pack 1）。https://learn.microsoft.com/en-us/troubleshoot/windows-client/networking/cannot-redirect-folder-use-drive-map-letter

[前の章：第50章](50-application-control.md)｜[目次](../README.md#章一覧)｜[次の章：第52章](52-ipsec-policy.md)
